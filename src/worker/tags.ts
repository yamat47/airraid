import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Hono } from "hono";
import { playTags, tags } from "../../drizzle/schema";
import {
  CreateTagRequest,
  type PublishedTag,
  type Tag,
  type TagResponse,
  UpdateTagRequest,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { apiError, parseJsonBody } from "./request";
import { requireProfile, requireSession, type SignedInEnv } from "./session";
import { touchPlaybook } from "./touch-playbook";

// The tags of a playbook ("Tags" in docs/design.md): made under /api/playbooks/<id>/tags, changed
// and deleted under /api/tags/<id>. Which play carries which tag is the play's (plays.ts). Every
// member of the playbook works with the same tags, so every route asks for "edit-plays".
export const playbookTagRoutes = new Hono<SignedInEnv>();
export const tagRoutes = new Hono<SignedInEnv>();

tagRoutes.use(requireSession, requireProfile);

/** The playbook's tags in the order they were made, which is the order they are shown in. */
export function findTags(db: Db, playbookId: string): Promise<Tag[]> {
  return db.query.tags.findMany({
    where: eq(tags.playbookId, playbookId),
    orderBy: [asc(tags.createdAt), asc(tags.id)],
  });
}

/** The tag ids of every play of the playbook that carries one, each list in the order of findTags. */
export async function findPlayTagIds(
  db: Db,
  playbookId: string,
): Promise<Record<string, string[]>> {
  const rows = await db
    .select({ playId: playTags.playId, tagId: playTags.tagId })
    .from(playTags)
    .innerJoin(tags, eq(playTags.tagId, tags.id))
    .where(eq(tags.playbookId, playbookId))
    .orderBy(asc(tags.createdAt), asc(tags.id));

  const byPlay: Record<string, string[]> = {};
  for (const { playId, tagId } of rows) {
    const tagIds = byPlay[playId] ?? [];
    tagIds.push(tagId);
    byPlay[playId] = tagIds;
  }
  return byPlay;
}

/** The tags each play carries as a snapshot holds them: the names and colors, by play id. */
export async function findPublishedTags(
  db: Db,
  playbookId: string,
): Promise<Map<string, PublishedTag[]>> {
  const [tagRows, playTagIds] = await Promise.all([
    findTags(db, playbookId),
    findPlayTagIds(db, playbookId),
  ]);
  const tagsById = new Map(tagRows.map((tag) => [tag.id, tag]));

  return new Map(
    Object.entries(playTagIds).map(([playId, tagIds]) => [
      playId,
      tagIds.flatMap((tagId) => {
        const tag = tagsById.get(tagId);
        return tag === undefined ? [] : [{ name: tag.name, color: tag.color }];
      }),
    ]),
  );
}

/** Whether every id is a tag of the playbook. */
export async function areTagsOf(
  db: Db,
  playbookId: string,
  tagIds: readonly string[],
): Promise<boolean> {
  if (tagIds.length === 0) return true;
  const found = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.playbookId, playbookId), inArray(tags.id, [...tagIds])));
  return found.length === tagIds.length;
}

// A name is taken once per playbook, whatever its case, which the unique index decides. D1 reports
// the failed statement as a plain error, so a lookup after it tells a taken name from any other
// failure.
async function rethrowTakenName(
  db: Db,
  error: unknown,
  { playbookId, name, exceptId }: { playbookId: string; name: string; exceptId?: string },
): Promise<never> {
  const holder = await db.query.tags.findFirst({
    columns: { id: true },
    where: and(eq(tags.playbookId, playbookId), sql`lower(${tags.name}) = lower(${name})`),
  });
  if (holder !== undefined && holder.id !== exceptId) throw apiError(409, "tag_name_taken");
  throw error;
}

playbookTagRoutes.post("/:id/tags", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "edit-plays" });
  const body = await parseJsonBody(c, CreateTagRequest);

  const now = Date.now();
  const tag = { id: crypto.randomUUID(), playbookId, ...body, createdAt: now };
  await db
    .batch([db.insert(tags).values(tag), touchPlaybook(db, playbookId, now)])
    .catch((error: unknown) => rethrowTakenName(db, error, { playbookId, name: body.name }));

  return c.json<TagResponse>({ tag }, 201);
});

async function requireTag(db: Db, tagId: string): Promise<Tag> {
  const tag = await db.query.tags.findFirst({ where: eq(tags.id, tagId) });
  if (tag === undefined) throw apiError(404, "not_found");
  return tag;
}

tagRoutes.patch("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const tag = await requireTag(db, c.req.param("id"));
  await authorize(db, { userId: c.var.user.id, playbookId: tag.playbookId, action: "edit-plays" });
  const body = await parseJsonBody(c, UpdateTagRequest);

  const [[updated]] = await db
    .batch([
      db
        .update(tags)
        .set({ name: body.name, color: body.color })
        .where(eq(tags.id, tag.id))
        .returning(),
      touchPlaybook(db, tag.playbookId, Date.now()),
    ])
    .catch((error: unknown) =>
      rethrowTakenName(db, error, {
        playbookId: tag.playbookId,
        name: body.name ?? tag.name,
        exceptId: tag.id,
      }),
    );
  if (updated === undefined) throw apiError(404, "not_found");

  return c.json<TagResponse>({ tag: updated });
});

// The plays that carried the tag lose it with the same statement: the foreign key cascades.
tagRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const tag = await requireTag(db, c.req.param("id"));
  await authorize(db, { userId: c.var.user.id, playbookId: tag.playbookId, action: "edit-plays" });

  await db.batch([
    db.delete(tags).where(eq(tags.id, tag.id)),
    touchPlaybook(db, tag.playbookId, Date.now()),
  ]);

  return c.body(null, 204);
});
