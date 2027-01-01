import { and, desc, eq, getTableColumns, gte, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import {
  memberships,
  playbooks,
  plays,
  playTags,
  playTemplates,
  snapshots,
  tags,
  user,
} from "../../drizzle/schema";
import {
  CreatePlaybookRequest,
  CreatePlayRequest,
  copyTitleOf,
  DELETED_PLAY_RETENTION_MS,
  type DuplicatePlaybookResponse,
  PLAYBOOK_TITLE_MAX_LENGTH,
  type PlaybookListResponse,
  type PlaybookResponse,
  type PlayResponse,
  type PlaysResponse,
  RenamePlaybookRequest,
  type RenamePlaybookResponse,
  ReorderPlaysRequest,
  type RestorePlaybookResponse,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb } from "./db";
import { deletePlaybook, isRestorable } from "./delete-playbook";
import { eventRoutes, recordEvent } from "./events";
import { membershipRoutes } from "./members";
import { playLinkRoutes } from "./play-links";
import { withNewPlaybookCode } from "./playbook-code";
import { findPlays } from "./plays";
import { publishingRoutes } from "./publishing";
import { apiError, parseJsonBody } from "./request";
import { requireProfile, requireSession, type SignedInEnv } from "./session";
import { areTagsOf, findPlayTagIds, findTags, playbookTagRoutes } from "./tags";
import { findTemplates, playbookTemplateRoutes } from "./templates";
import { touchPlaybook } from "./touch-playbook";
import { viewLinkRoutes } from "./view-links";

// /api/playbooks: the playbooks of the signed-in user, and the plays inside one playbook. A single play
// is addressed through /api/plays (plays.ts).
export const playbookRoutes = new Hono<SignedInEnv>();

playbookRoutes.use(requireSession, requireProfile);
playbookRoutes.route("/", membershipRoutes);
playbookRoutes.route("/", viewLinkRoutes);
playbookRoutes.route("/", playLinkRoutes);
playbookRoutes.route("/", publishingRoutes);
playbookRoutes.route("/", playbookTagRoutes);
playbookRoutes.route("/", playbookTemplateRoutes);
playbookRoutes.route("/", eventRoutes);

// The owner is a membership row like an editor, so one query on memberships lists both kinds.
// The playbooks the caller deleted and can still restore come with them, for the foot of the list.
playbookRoutes.get("/", async (c) => {
  const db = createDb(c.env.DB);

  const [rows, deletedPlaybooks] = await db.batch([
    db
      .select({
        ...getTableColumns(playbooks),
        role: memberships.role,
        ownerName: user.name,
        ownerHandle: user.handle,
        playCount: sql<number>`(select count(*) from ${plays} where ${plays.playbookId} = ${playbooks.id} and ${plays.deletedAt} is null)`,
        publishedAt: sql<
          number | null
        >`(select max(${snapshots.publishedAt}) from ${snapshots} where ${snapshots.playbookId} = ${playbooks.id})`,
      })
      .from(memberships)
      .innerJoin(playbooks, eq(memberships.playbookId, playbooks.id))
      .innerJoin(user, eq(playbooks.ownerId, user.id))
      .where(and(eq(memberships.userId, c.var.user.id), isNull(playbooks.deletedAt)))
      .orderBy(desc(playbooks.updatedAt)),
    db
      .select({
        id: playbooks.id,
        title: playbooks.title,
        deletedAt: sql<number>`${playbooks.deletedAt}`,
      })
      .from(playbooks)
      .where(and(eq(playbooks.ownerId, c.var.user.id), isRestorable(Date.now())))
      .orderBy(desc(playbooks.deletedAt)),
  ]);

  return c.json<PlaybookListResponse>({
    playbooks: rows.map(({ ownerName, ownerHandle, ...playbook }) => ({
      ...playbook,
      owner: { name: ownerName, handle: ownerHandle },
    })),
    deletedPlaybooks,
  });
});

// The playbook and what it starts with are one batch: the templates, the tags, and the plays a
// request names are there with the playbook or the playbook is not there at all, so a page that
// goes away while it waits leaves no playbook with half of them. The plays stand in the order of
// the request. The templates and the tags are listed by when they were made, so each list ends now
// and the ones before it are a millisecond apart. The record says that the playbook was created
// and nothing of what was in it.
playbookRoutes.post("/", async (c) => {
  const body = await parseJsonBody(c, CreatePlaybookRequest);
  const db = createDb(c.env.DB);
  const now = Date.now();
  const caller = c.var.user;
  const draft = {
    id: crypto.randomUUID(),
    ownerId: caller.id,
    title: body.title,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    suspendedAt: null,
  };
  const madeAt = (index: number, count: number) => now - (count - 1 - index);
  const templateRows = body.templates.map(({ title, data }, index) => ({
    id: crypto.randomUUID(),
    playbookId: draft.id,
    title,
    data,
    version: 1,
    createdAt: madeAt(index, body.templates.length),
    updatedAt: madeAt(index, body.templates.length),
  }));
  const tagRows = body.tags.map(({ name, color }, index) => ({
    id: crypto.randomUUID(),
    playbookId: draft.id,
    name,
    color,
    createdAt: madeAt(index, body.tags.length),
  }));
  const playRows = body.plays.map(({ title, notes, data, hidden }, position) => ({
    id: crypto.randomUUID(),
    playbookId: draft.id,
    position,
    title,
    notes,
    data,
    version: 1,
    updatedAt: now,
    updatedBy: caller.id,
    hidden,
    deletedAt: null,
  }));
  // The tags each play carries, in the playbook's order, as every answer lists them. A play
  // without tags has no entry.
  const playTagIds = Object.fromEntries(
    body.plays.flatMap(({ tags: names }, position) => {
      const play = playRows[position];
      const tagIds = tagRows.filter((tag) => names.includes(tag.name)).map((tag) => tag.id);
      return play === undefined || tagIds.length === 0 ? [] : [[play.id, tagIds] as const];
    }),
  );

  const playbook = await withNewPlaybookCode(db, async (code) => {
    await db.batch([
      db.insert(playbooks).values({ ...draft, code }),
      db.insert(memberships).values({
        playbookId: draft.id,
        userId: caller.id,
        role: "owner",
        createdAt: now,
      }),
      ...templateRows.map((row) => db.insert(playTemplates).values(row)),
      ...tagRows.map((row) => db.insert(tags).values(row)),
      ...playRows.map((row) => db.insert(plays).values(row)),
      // One statement per play: D1 binds at most 100 values to a statement, a row here is two,
      // and a play carries at most PLAY_TAGS_MAX tags.
      ...Object.entries(playTagIds).map(([playId, tagIds]) =>
        db.insert(playTags).values(tagIds.map((tagId) => ({ playId, tagId }))),
      ),
      recordEvent(db, {
        playbookId: draft.id,
        actorId: caller.id,
        action: "playbook.created",
        subject: { title: draft.title },
        at: now,
      }),
    ]);
    return { ...draft, code };
  });

  return c.json<PlaybookResponse>(
    {
      playbook,
      role: "owner",
      plays: playRows,
      deletedPlays: [],
      tags: tagRows,
      playTagIds,
      templates: templateRows,
      people:
        playRows.length === 0
          ? {}
          : { [caller.id]: { name: caller.name, handle: caller.handle ?? null } },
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
  const [playRows, tagRows, playTagIds, templates, deletedPlays, savers] = await Promise.all([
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
    // The users the plays name, one row each however many plays they saved.
    db
      .selectDistinct({ id: user.id, name: user.name, handle: user.handle })
      .from(plays)
      .innerJoin(user, eq(plays.updatedBy, user.id))
      .where(and(eq(plays.playbookId, playbookId), isNull(plays.deletedAt))),
  ]);

  return c.json<PlaybookResponse>({
    playbook,
    role,
    plays: playRows,
    deletedPlays,
    tags: tagRows,
    playTagIds,
    templates,
    people: Object.fromEntries(savers.map(({ id, name, handle }) => [id, { name, handle }])),
  });
});

// The title is not part of a snapshot: the view page reads it from this row, so viewers see the new
// title at once, without a publish. A title is a label on the playbook, not a draft of its plays.
playbookRoutes.patch("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "rename-playbook" });
  const body = await parseJsonBody(c, RenamePlaybookRequest);

  const now = Date.now();
  const [[playbook]] = await db.batch([
    db
      .update(playbooks)
      .set({ title: body.title, updatedAt: now })
      .where(eq(playbooks.id, playbookId))
      .returning(),
    recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "playbook.renamed",
      subject: { title: body.title },
      at: now,
    }),
  ]);
  if (playbook === undefined) throw apiError(404, "not_found");

  return c.json<RenamePlaybookResponse>({ playbook });
});

// Deleting takes the playbook out of use and keeps everything of it, so the owner can restore it
// for DELETED_PLAYBOOK_RETENTION_MS. Until then it answers 404 to its members (authorize), and its
// links read as gone.
playbookRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "delete-playbook" });

  const now = Date.now();
  await db.batch([
    db
      .update(playbooks)
      .set({ deletedAt: now })
      .where(and(eq(playbooks.id, playbookId), isNull(playbooks.deletedAt))),
    recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "playbook.deleted",
      at: now,
    }),
  ]);

  return c.body(null, 204);
});

// /api/deleted-playbooks: one playbook that its owner deleted and can still restore. `authorize`
// answers 404 for a deleted playbook, so these routes decide by the row: the caller owns it, and
// it is deleted and within its retention.
export const deletedPlaybookRoutes = new Hono<SignedInEnv>();

deletedPlaybookRoutes.use(requireSession, requireProfile);

function isDeletedPlaybookOf(playbookId: string, userId: string) {
  return and(eq(playbooks.id, playbookId), eq(playbooks.ownerId, userId), isRestorable(Date.now()));
}

// Back in use as it was: the members are in it again and the links work again.
deletedPlaybookRoutes.post("/:id/restore", async (c) => {
  const db = createDb(c.env.DB);

  const [playbook] = await db
    .update(playbooks)
    .set({ deletedAt: null })
    .where(isDeletedPlaybookOf(c.req.param("id"), c.var.user.id))
    .returning();
  if (playbook === undefined) throw apiError(404, "not_found");
  await recordEvent(db, {
    playbookId: playbook.id,
    actorId: c.var.user.id,
    action: "playbook.restored",
  });

  return c.json<RestorePlaybookResponse>({ playbook });
});

// For good. Only a deleted playbook can be removed this way, so a request that names a playbook
// in use by mistake removes nothing.
deletedPlaybookRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");

  const [playbook] = await db
    .select({ id: playbooks.id })
    .from(playbooks)
    .where(isDeletedPlaybookOf(playbookId, c.var.user.id));
  if (playbook === undefined) throw apiError(404, "not_found");
  await deletePlaybook(db, c.env.SNAPSHOTS, playbookId);

  return c.body(null, 204);
});

// A copy of the playbook that is the caller's own: the plays that are in it, the hidden ones too,
// with the tags and the templates. Who the original is shared with stays with the original: the
// copy has no other member, no link, and nothing published.
playbookRoutes.post("/:id/duplicate", async (c) => {
  const db = createDb(c.env.DB);
  const sourceId = c.req.param("id");
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: sourceId,
    action: "duplicate-playbook",
  });

  const [source, playRows, tagRows, templateRows] = await Promise.all([
    db.query.playbooks.findFirst({ columns: { title: true }, where: eq(playbooks.id, sourceId) }),
    db
      .select({ id: plays.id })
      .from(plays)
      .where(and(eq(plays.playbookId, sourceId), isNull(plays.deletedAt))),
    db.select({ id: tags.id }).from(tags).where(eq(tags.playbookId, sourceId)),
    db
      .select({ id: playTemplates.id })
      .from(playTemplates)
      .where(eq(playTemplates.playbookId, sourceId)),
  ]);
  if (source === undefined) throw apiError(404, "not_found");

  const now = Date.now();
  const draft = {
    id: crypto.randomUUID(),
    ownerId: c.var.user.id,
    title: copyTitleOf(source.title, PLAYBOOK_TITLE_MAX_LENGTH),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    suspendedAt: null,
  };
  // The rows are copied inside D1 and never read into the Worker, whose CPU time for a request
  // would otherwise go into parsing and writing every diagram, up to PLAY_DATA_MAX_LENGTH of JSON
  // each. What the Worker adds is the id each copy gets, as a JSON object from the id of the
  // original, which is also how a copied play finds the copies of its tags.
  const newIds = (rows: readonly { readonly id: string }[]) =>
    JSON.stringify(Object.fromEntries(rows.map((row) => [row.id, crypto.randomUUID()])));
  const playIds = sql`json_each(${newIds(playRows)}) as play`;
  const tagIds = sql`json_each(${newIds(tagRows)}) as tag`;
  const templateIds = sql`json_each(${newIds(templateRows)}) as template`;
  const playbookId = sql<string>`${draft.id}`.as("playbook_id");
  const firstVersion = sql<number>`1`.as("version");
  const updatedAt = sql<number>`${now}`.as("updated_at");

  // The statements are one batch, so a code that turned out to be taken left nothing behind, and
  // the same copy is written again under the next one.
  const playbook = await withNewPlaybookCode(db, async (code) => {
    await db.batch([
      db.insert(playbooks).values({ ...draft, code }),
      db.insert(memberships).values({
        playbookId: draft.id,
        userId: c.var.user.id,
        role: "owner",
        createdAt: now,
      }),
      db.insert(plays).select(
        db
          .select({
            id: sql<string>`play.value`.as("id"),
            playbookId,
            position: plays.position,
            title: plays.title,
            notes: plays.notes,
            data: plays.data,
            version: firstVersion,
            updatedAt,
            // The copies are the caller's doing, whoever drew the originals.
            updatedBy: sql<string>`${c.var.user.id}`.as("updated_by"),
            hidden: plays.hidden,
            deletedAt: sql<null>`null`.as("deleted_at"),
          })
          .from(plays)
          .innerJoin(playIds, sql`play.key = ${plays.id}`),
      ),
      // The tags and the templates keep the time they were made at, which is the order they are
      // listed in.
      db.insert(tags).select(
        db
          .select({
            id: sql<string>`tag.value`.as("id"),
            playbookId,
            name: tags.name,
            color: tags.color,
            createdAt: tags.createdAt,
          })
          .from(tags)
          .innerJoin(tagIds, sql`tag.key = ${tags.id}`),
      ),
      db.insert(playTags).select(
        db
          .select({
            playId: sql<string>`play.value`.as("play_id"),
            tagId: sql<string>`tag.value`.as("tag_id"),
          })
          .from(playTags)
          .innerJoin(playIds, sql`play.key = ${playTags.playId}`)
          .innerJoin(tagIds, sql`tag.key = ${playTags.tagId}`),
      ),
      db.insert(playTemplates).select(
        db
          .select({
            id: sql<string>`template.value`.as("id"),
            playbookId,
            title: playTemplates.title,
            data: playTemplates.data,
            version: firstVersion,
            createdAt: playTemplates.createdAt,
            updatedAt,
          })
          .from(playTemplates)
          .innerJoin(templateIds, sql`template.key = ${playTemplates.id}`),
      ),
      // In the record of both: the owner of the original learns that a copy was taken.
      recordEvent(db, {
        playbookId: sourceId,
        actorId: c.var.user.id,
        action: "playbook.duplicated",
        at: now,
      }),
      recordEvent(db, {
        playbookId: draft.id,
        actorId: c.var.user.id,
        action: "playbook.created",
        subject: { title: draft.title },
        at: now,
      }),
    ]);
    return { ...draft, code };
  });

  return c.json<DuplicatePlaybookResponse>({ playbook }, 201);
});

playbookRoutes.post("/:id/plays", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "edit-plays" });
  const body = await parseJsonBody(c, CreatePlayRequest);
  if (!(await areTagsOf(db, playbookId, body.tagIds))) throw apiError(400, "unknown_tag");

  // The position is worked out by the insert itself. Read first and written after, two plays added
  // at the same moment both took the place after the last one.
  const id = crypto.randomUUID();
  const updatedAt = Date.now();
  const [inserted] = await db.batch([
    db
      .insert(plays)
      .values({
        id,
        playbookId,
        position: sql`(select coalesce(max(${plays.position}), -1) + 1 from ${plays} where ${plays.playbookId} = ${playbookId})`,
        title: body.title,
        notes: body.notes,
        data: body.data,
        version: 1,
        updatedAt,
        updatedBy: c.var.user.id,
        hidden: body.hidden,
      })
      .returning(),
    ...body.tagIds.map((tagId) => db.insert(playTags).values({ playId: id, tagId })),
    touchPlaybook(db, playbookId, updatedAt),
    recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "play.created",
      subject: { title: body.title },
      at: updatedAt,
    }),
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
