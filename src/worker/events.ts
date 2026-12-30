import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { Hono } from "hono";
import { playbookEvents, user } from "../../drizzle/schema";
import type { Person, PlaybookEvent, PlaybookEventsResponse } from "../shared/api";
import {
  EVENT_RETENTION_MS,
  EVENTS_PAGE_SIZE,
  type EventAction,
  type StoredEventSubject,
} from "../shared/events";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { apiError } from "./request";
import type { SignedInEnv } from "./session";

type RecordedEvent = {
  readonly playbookId: string;
  /** The coach who did it. */
  readonly actorId: string;
  readonly action: EventAction;
  readonly subject?: StoredEventSubject;
  readonly at?: number;
};

/**
 * Adds a line to the record of a playbook. Returned unawaited so that a route can put it in the
 * batch of the write it tells of: the two then happen together or not at all.
 */
export function recordEvent(
  db: Db,
  { playbookId, actorId, action, subject = {}, at = Date.now() }: RecordedEvent,
) {
  return db
    .insert(playbookEvents)
    .values({ id: crypto.randomUUID(), playbookId, actorId, action, subject, createdAt: at });
}

/** Removes the events that are older than they are kept. Run once a day by the scheduled handler. */
export async function removeExpiredEvents(db: Db, now: number): Promise<void> {
  await db.delete(playbookEvents).where(lt(playbookEvents.createdAt, now - EVENT_RETENTION_MS));
}

// The time a request names as `before`. Number() would also read "" as 0 and "1e3" as 1000.
function parseBefore(text: string | undefined): number | undefined {
  if (text === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(text)) throw apiError(400, "invalid_body");
  return Number(text);
}

// /api/playbooks/<id>/events: the record of a playbook, for its owner. Nested under playbookRoutes
// (playbooks.ts), whose requireSession and requireProfile cover it.
export const eventRoutes = new Hono<SignedInEnv>();

eventRoutes.get("/:id/events", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "read-record" });
  const before = parseBefore(c.req.query("before"));

  // One more than a page, to know whether there are earlier ones without counting them. The
  // cutoff is applied here as well as by the scheduled removal, which runs once a day.
  const rows = await db
    .select()
    .from(playbookEvents)
    .where(
      and(
        eq(playbookEvents.playbookId, playbookId),
        gte(playbookEvents.createdAt, Date.now() - EVENT_RETENTION_MS),
        before === undefined ? undefined : lt(playbookEvents.createdAt, before),
      ),
    )
    .orderBy(desc(playbookEvents.createdAt), desc(playbookEvents.id))
    .limit(EVENTS_PAGE_SIZE + 1);
  const page = rows.slice(0, EVENTS_PAGE_SIZE);

  // The names are read now and not kept in the rows: a coach who deleted their account is in no
  // record by name.
  const userIds = new Set<string>();
  for (const row of page) {
    if (row.actorId !== null) userIds.add(row.actorId);
    if (row.subject.userId !== undefined) userIds.add(row.subject.userId);
  }
  const people = new Map<string, Person>();
  if (userIds.size > 0) {
    const users = await db
      .select({ id: user.id, name: user.name, handle: user.handle })
      .from(user)
      .where(inArray(user.id, [...userIds]));
    for (const { id, name, handle } of users) people.set(id, { name, handle });
  }

  const events = page.map((row): PlaybookEvent => {
    const { userId, ...subject } = row.subject;
    return {
      id: row.id,
      action: row.action,
      at: row.createdAt,
      actor: row.actorId === null ? null : (people.get(row.actorId) ?? null),
      ...subject,
      ...(userId === undefined ? {} : { member: people.get(userId) ?? null }),
    };
  });
  const last = page.at(-1);

  return c.json<PlaybookEventsResponse>({
    events,
    earlier: rows.length > EVENTS_PAGE_SIZE && last !== undefined ? last.createdAt : null,
  });
});
