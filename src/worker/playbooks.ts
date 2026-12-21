import { and, desc, eq, getTableColumns, gte, sql } from "drizzle-orm";
import { Hono } from "hono";
import { memberships, playbooks, plays } from "../../drizzle/schema";
import {
  CreatePlaybookRequest,
  CreatePlayRequest,
  DELETED_PLAY_RETENTION_MS,
  type PlaybookListResponse,
  type PlaybookResponse,
  type PlayResponse,
  type PlaysResponse,
  RenamePlaybookRequest,
  type RenamePlaybookResponse,
  ReorderPlaysRequest,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb } from "./db";
import { membershipRoutes } from "./members";
import { findPlays } from "./plays";
import { deleteSnapshotImages, publishingRoutes } from "./publishing";
import { apiError, parseJsonBody } from "./request";
import { requireProfile, requireSession, type SignedInEnv } from "./session";
import { findPlayTagIds, findTags, playbookTagRoutes } from "./tags";
import { findTemplates, playbookTemplateRoutes } from "./templates";
import { touchPlaybook } from "./touch-playbook";
import { viewLinkRoutes } from "./view-links";

// /api/playbooks: the playbooks of the signed-in user, and the plays inside one playbook. A single play
// is addressed through /api/plays (plays.ts).
export const playbookRoutes = new Hono<SignedInEnv>();

playbookRoutes.use(requireSession, requireProfile);
playbookRoutes.route("/", membershipRoutes);
playbookRoutes.route("/", viewLinkRoutes);
playbookRoutes.route("/", publishingRoutes);
playbookRoutes.route("/", playbookTagRoutes);
playbookRoutes.route("/", playbookTemplateRoutes);

// The owner is a membership row like an editor, so one query on memberships lists both kinds.
playbookRoutes.get("/", async (c) => {
  const db = createDb(c.env.DB);

  const rows = await db
    .select({ ...getTableColumns(playbooks), role: memberships.role })
    .from(memberships)
    .innerJoin(playbooks, eq(memberships.playbookId, playbooks.id))
    .where(eq(memberships.userId, c.var.user.id))
    .orderBy(desc(playbooks.updatedAt));

  return c.json<PlaybookListResponse>({ playbooks: rows });
});

playbookRoutes.post("/", async (c) => {
  const body = await parseJsonBody(c, CreatePlaybookRequest);
  const db = createDb(c.env.DB);
  const now = Date.now();
  const playbook = {
    id: crypto.randomUUID(),
    ownerId: c.var.user.id,
    title: body.title,
    createdAt: now,
    updatedAt: now,
  };

  await db.batch([
    db.insert(playbooks).values(playbook),
    db.insert(memberships).values({
      playbookId: playbook.id,
      userId: c.var.user.id,
      role: "owner",
      createdAt: now,
    }),
  ]);

  return c.json<PlaybookResponse>(
    {
      playbook,
      role: "owner",
      plays: [],
      deletedPlays: [],
      tags: [],
      playTagIds: {},
      templates: [],
    },
    201,
  );
});

playbookRoutes.get("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const role = await authorize(db, {
    userId: c.var.user.id,
    playbookId,
    action: "view-playbook",
  });

  const playbook = await db.query.playbooks.findFirst({ where: eq(playbooks.id, playbookId) });
  if (playbook === undefined) throw apiError(404, "not_found");
  const [playRows, tagRows, playTagIds, templates, deletedPlays] = await Promise.all([
    findPlays(db, playbookId),
    findTags(db, playbookId),
    findPlayTagIds(db, playbookId),
    findTemplates(db, playbookId),
    // The cutoff is applied here as well as by the scheduled removal, which runs once a day: a
    // play is gone from the list the moment its retention is over.
    db
      .select({ id: plays.id, title: plays.title, deletedAt: sql<number>`${plays.deletedAt}` })
      .from(plays)
      .where(
        and(
          eq(plays.playbookId, playbookId),
          gte(plays.deletedAt, Date.now() - DELETED_PLAY_RETENTION_MS),
        ),
      )
      .orderBy(desc(plays.deletedAt)),
  ]);

  return c.json<PlaybookResponse>({
    playbook,
    role,
    plays: playRows,
    deletedPlays,
    tags: tagRows,
    playTagIds,
    templates,
  });
});

// The title is not part of a snapshot: the view page reads it from this row, so players see the new
// title at once, without a publish. A title is a label on the playbook, not a draft of its plays.
playbookRoutes.patch("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "rename-playbook" });
  const body = await parseJsonBody(c, RenamePlaybookRequest);

  const [playbook] = await db
    .update(playbooks)
    .set({ title: body.title, updatedAt: Date.now() })
    .where(eq(playbooks.id, playbookId))
    .returning();
  if (playbook === undefined) throw apiError(404, "not_found");

  return c.json<RenamePlaybookResponse>({ playbook });
});

// The foreign keys cascade, so the plays, templates, memberships, links, and snapshots go with the playbook.
playbookRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "delete-playbook" });

  // The images go first: the rows are what finds them, so a failure after the rows were gone would
  // leave objects nothing points at, while a failure here leaves a playbook the owner can delete again.
  await deleteSnapshotImages(c.env.SNAPSHOTS, playbookId);
  await db.delete(playbooks).where(eq(playbooks.id, playbookId));
  // Once more: an upload that was let in before the rows went can have written its image after
  // the first sweep, and with the playbook gone nothing would ever delete it.
  await deleteSnapshotImages(c.env.SNAPSHOTS, playbookId);

  return c.body(null, 204);
});

playbookRoutes.post("/:id/plays", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "edit-plays" });
  const body = await parseJsonBody(c, CreatePlayRequest);

  // The position is worked out by the insert itself. Read first and written after, two plays added
  // at the same moment both took the place after the last one.
  const updatedAt = Date.now();
  const [inserted] = await db.batch([
    db
      .insert(plays)
      .values({
        id: crypto.randomUUID(),
        playbookId,
        position: sql`(select coalesce(max(${plays.position}), -1) + 1 from ${plays} where ${plays.playbookId} = ${playbookId})`,
        title: body.title,
        notes: body.notes,
        data: body.data,
        version: 1,
        updatedAt,
      })
      .returning(),
    touchPlaybook(db, playbookId, updatedAt),
  ]);
  const [play] = inserted;
  if (play === undefined) throw new Error("the insert returned no play");

  return c.json<PlayResponse>({ play }, 201);
});

// Replaces the order of every play in the playbook. The ids have to be exactly the playbook's plays,
// so that a client holding a stale list cannot drop a play another editor added. A deleted play is
// not one of them: it keeps the position it had, for a restore to find its place by.
playbookRoutes.put("/:id/play-order", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "edit-plays" });
  const body = await parseJsonBody(c, ReorderPlaysRequest);

  const current = await findPlays(db, playbookId);
  const currentIds = new Set(current.map((row) => row.id));
  const requestedIds = new Set(body.playIds);
  const isSameSet =
    body.playIds.length === currentIds.size &&
    requestedIds.size === currentIds.size &&
    body.playIds.every((id) => currentIds.has(id));
  if (!isSameSet) throw apiError(400, "play_ids_mismatch");

  await db.batch([
    touchPlaybook(db, playbookId, Date.now()),
    ...body.playIds.map((id, position) =>
      db.update(plays).set({ position }).where(eq(plays.id, id)),
    ),
  ]);

  return c.json<PlaysResponse>({ plays: await findPlays(db, playbookId) });
});
