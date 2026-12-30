import { and, asc, eq, gte, isNotNull, isNull, lt } from "drizzle-orm";
import { Hono } from "hono";
import { plays, playTags } from "../../drizzle/schema";
import {
  DELETED_PLAY_RETENTION_MS,
  PatchPlayRequest,
  type PlayConflictResponse,
  type PlayResponse,
  type PlaysResponse,
  type PlayTagsResponse,
  SetPlayHiddenRequest,
  SetPlayTagsRequest,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { recordEvent } from "./events";
import { apiError, parseJsonBody } from "./request";
import { requireProfile, requireSession, type SignedInEnv } from "./session";
import { areTagsOf, findPlayTagIds } from "./tags";
import { touchPlaybook } from "./touch-playbook";

// /api/plays: one play of a playbook. /api/deleted-plays: one play that was deleted and can still
// be restored. The play's playbook decides who may touch it.
export const playRoutes = new Hono<SignedInEnv>();
export const deletedPlayRoutes = new Hono<SignedInEnv>();

playRoutes.use(requireSession, requireProfile);
deletedPlayRoutes.use(requireSession, requireProfile);

/** The plays that are in the playbook, which leaves the deleted ones out, in position order. */
export function findPlays(db: Db, playbookId: string) {
  return db.query.plays.findMany({
    where: and(eq(plays.playbookId, playbookId), isNull(plays.deletedAt)),
    orderBy: asc(plays.position),
  });
}

// A deleted play answers 404 here like one that never existed: to the editor it is not a play of
// the playbook any more, and a save that arrives after the delete must not write to it.
async function requirePlay(db: Db, playId: string) {
  const play = await db.query.plays.findFirst({
    where: and(eq(plays.id, playId), isNull(plays.deletedAt)),
  });
  if (play === undefined) throw apiError(404, "not_found");
  return play;
}

// The play as long as it can be restored. Past the retention it reads as gone, whether or not the
// scheduled removal has reached it yet.
async function requireDeletedPlay(db: Db, playId: string) {
  const play = await db.query.plays.findFirst({
    where: and(eq(plays.id, playId), gte(plays.deletedAt, Date.now() - DELETED_PLAY_RETENTION_MS)),
  });
  if (play === undefined) throw apiError(404, "not_found");
  return play;
}

/** Removes the plays whose retention is over. Run once a day by the Worker's scheduled handler. */
export async function removeExpiredDeletedPlays(db: Db, now: number): Promise<void> {
  await db
    .delete(plays)
    .where(and(isNotNull(plays.deletedAt), lt(plays.deletedAt, now - DELETED_PLAY_RETENTION_MS)));
}

// Optimistic locking ("Editing" in docs/design.md): the update applies only to the version the client
// sent, and a miss means another editor saved first, so the client gets the current row to resolve it.
playRoutes.patch("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requirePlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });
  const body = await parseJsonBody(c, PatchPlayRequest);

  const [updated] = await db
    .update(plays)
    .set({
      title: body.title,
      notes: body.notes,
      data: body.data,
      version: body.version + 1,
      updatedAt: Date.now(),
      updatedBy: c.var.user.id,
    })
    .where(and(eq(plays.id, play.id), eq(plays.version, body.version), isNull(plays.deletedAt)))
    .returning();
  if (updated !== undefined) {
    // After the write and only when it applied: a save that lost to another editor changed nothing.
    await touchPlaybook(db, updated.playbookId, updated.updatedAt);
    return c.json<PlayResponse>({ play: updated });
  }

  const current = await requirePlay(db, play.id);
  return c.json<PlayConflictResponse>({ error: "version_conflict", play: current }, 409);
});

// Hiding is not a save of the play: the version stays, so it neither conflicts with an editor who
// is drawing the play nor has its image rendered again. What is published changes with it, which
// the publish plan and the editor's indicator read from the column.
playRoutes.put("/:id/hidden", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requirePlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });
  const body = await parseJsonBody(c, SetPlayHiddenRequest);

  const [[updated]] = await db.batch([
    db
      .update(plays)
      .set({ hidden: body.hidden })
      .where(and(eq(plays.id, play.id), isNull(plays.deletedAt)))
      .returning(),
    touchPlaybook(db, play.playbookId, Date.now()),
    recordEvent(db, {
      playbookId: play.playbookId,
      actorId: c.var.user.id,
      action: body.hidden ? "play.hidden" : "play.shown",
      subject: { title: play.title },
    }),
  ]);
  if (updated === undefined) throw apiError(404, "not_found");

  return c.json<PlayResponse>({ play: updated });
});

// The tags the play carries, replaced as a whole. Like hiding, it is not a save of the play: the
// version stays. Every id has to be a tag of the play's playbook.
playRoutes.put("/:id/tags", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requirePlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });
  const body = await parseJsonBody(c, SetPlayTagsRequest);
  if (!(await areTagsOf(db, play.playbookId, body.tagIds))) throw apiError(400, "unknown_tag");

  await db.batch([
    db.delete(playTags).where(eq(playTags.playId, play.id)),
    ...body.tagIds.map((tagId) => db.insert(playTags).values({ playId: play.id, tagId })),
    touchPlaybook(db, play.playbookId, Date.now()),
  ]);

  // Read back, so the answer has the tags in the playbook's order whatever order the request had.
  const playTagIds = await findPlayTagIds(db, play.playbookId);
  return c.json<PlayTagsResponse>({ tagIds: playTagIds[play.id] ?? [] });
});

// Deleting moves the play out of the playbook and keeps the row, so it can be restored for
// DELETED_PLAY_RETENTION_MS. The position stays with it: that is where a restore puts it back.
playRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requirePlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });

  const now = Date.now();
  await db.batch([
    db.update(plays).set({ deletedAt: now }).where(eq(plays.id, play.id)),
    touchPlaybook(db, play.playbookId, now),
    recordEvent(db, {
      playbookId: play.playbookId,
      actorId: c.var.user.id,
      action: "play.deleted",
      subject: { title: play.title },
      at: now,
    }),
  ]);

  return c.body(null, 204);
});

// Back into the playbook, after as many plays as have a lower position than the one it kept: where
// it stood while the others kept their order, and about there once they were reordered, since a
// reorder renumbers the positions. Every position is written again.
deletedPlayRoutes.post("/:id/restore", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requireDeletedPlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });

  const current = await findPlays(db, play.playbookId);
  const index = current.filter((other) => other.position < play.position).length;
  const playIds = current.map((other) => other.id);
  playIds.splice(index, 0, play.id);
  await db.batch([
    db.update(plays).set({ deletedAt: null }).where(eq(plays.id, play.id)),
    touchPlaybook(db, play.playbookId, Date.now()),
    recordEvent(db, {
      playbookId: play.playbookId,
      actorId: c.var.user.id,
      action: "play.restored",
      subject: { title: play.title },
    }),
    ...playIds.map((id, position) => db.update(plays).set({ position }).where(eq(plays.id, id))),
  ]);

  return c.json<PlaysResponse>({ plays: await findPlays(db, play.playbookId) });
});

// For good. Only a deleted play can be removed this way, so a request that names a play of the
// playbook by mistake removes nothing.
deletedPlayRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requireDeletedPlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });

  await db.batch([
    db.delete(plays).where(and(eq(plays.id, play.id), isNotNull(plays.deletedAt))),
    recordEvent(db, {
      playbookId: play.playbookId,
      actorId: c.var.user.id,
      action: "play.removed",
      subject: { title: play.title },
    }),
  ]);

  return c.body(null, 204);
});
