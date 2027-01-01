import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { playLinks, plays, snapshots, user } from "../../drizzle/schema";
import {
  CreateSnapshotRequest,
  PlayVersionText,
  type PublishedSnapshot,
  type PublishPlanResponse,
  SNAPSHOT_IMAGE_MAX_BYTES,
  type SnapshotImageResponse,
  type SnapshotItem,
  type SnapshotResponse,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { recordEvent } from "./events";
import { apiError, parseJsonBody } from "./request";
import type { SignedInEnv, StorageBindings } from "./session";
import { findPublishedTags } from "./tags";

// /api/playbooks/<id>/publish-plan, snapshot-images, snapshots, snapshot: the publish flow of
// "Publishing" in docs/design.md, driven by the browser of the owner or editor who presses Publish.
// Nested under playbookRoutes (playbooks.ts), whose requireSession covers these routes.
export const publishingRoutes = new Hono<SignedInEnv>();

// The R2 key of a play's image. The version is part of it because a play's version only grows
// (PATCH increments it under the optimistic lock), so a newer image never overwrites the one a
// published snapshot still points at, and the playbook id lets the snapshot route check that a key
// belongs to the playbook without reading the object.
export function snapshotImageKey(playbookId: string, playId: string, version: number): string {
  return `${snapshotImagePrefix(playbookId)}${playId}/${version}.png`;
}

/**
 * The R2 key of the card of a play link ("Play links" in docs/design.md), beside the image it is
 * drawn from: it is of the same play and version, and goes when that image goes.
 */
export function playCardKey(playbookId: string, playId: string, version: number): string {
  return `${snapshotImagePrefix(playbookId)}${playId}/${version}-card.png`;
}

function snapshotImagePrefix(playbookId: string): string {
  return `snapshots/${playbookId}/`;
}

/** Deletes every image of the playbook, page by page: a list answers at most 1,000 keys. */
export async function deleteSnapshotImages(bucket: R2Bucket, playbookId: string): Promise<void> {
  const prefix = snapshotImagePrefix(playbookId);
  let page = await bucket.list({ prefix });
  while (true) {
    if (page.objects.length > 0) await bucket.delete(page.objects.map((object) => object.key));
    if (!page.truncated) return;
    page = await bucket.list({ prefix, cursor: page.cursor });
  }
}

/**
 * The snapshot viewers see, or undefined when nothing was published. An item published before
 * plays had tags holds none, and is read as carrying no tag.
 */
export async function findCurrentSnapshot(db: Db, playbookId: string) {
  const snapshot = await db.query.snapshots.findFirst({
    where: eq(snapshots.playbookId, playbookId),
    orderBy: desc(snapshots.publishedAt),
  });
  if (snapshot === undefined) return undefined;
  const items: SnapshotItem[] = snapshot.items.map((item) => ({ ...item, tags: item.tags ?? [] }));
  return { ...snapshot, items };
}

/**
 * The snapshot as a page reads it: every item without the key of its image. The fields are named
 * one by one, because the viewers' route answers this without a session: a field added to a
 * snapshot item reaches them only once it is added here.
 */
export function toPublished(snapshot: {
  publishedAt: number;
  items: readonly SnapshotItem[];
}): PublishedSnapshot {
  return {
    publishedAt: snapshot.publishedAt,
    items: snapshot.items.map(({ playId, title, notes, version, tags }) => ({
      playId,
      title,
      notes,
      version,
      tags,
    })),
  };
}

const IMAGE_MAX_AGE_S = 365 * 24 * 60 * 60;

/** Who may keep a copy of an image: the reader's browser alone, or anything on the way too. */
type ImageAudience = "private" | "public";

// An image under an address that names one picture for good, which is what lets a browser keep it.
function answerImage(object: R2ObjectBody, audience: ImageAudience): Response {
  return new Response(object.body, {
    headers: {
      "content-type": "image/png",
      "cache-control": `${audience}, max-age=${IMAGE_MAX_AGE_S}, immutable`,
      etag: object.httpEtag,
    },
  });
}

/** The item of the playbook's current snapshot for the play, when it is at this version. */
export async function findPublishedItem(
  db: Db,
  {
    playbookId,
    playId,
    version,
  }: { playbookId: string; playId: string; version: string | undefined },
): Promise<SnapshotItem | undefined> {
  const snapshot = await findCurrentSnapshot(db, playbookId);
  const parsedVersion = PlayVersionText.safeParse(version);
  return snapshot?.items.find(
    (candidate) =>
      candidate.playId === playId &&
      parsedVersion.success &&
      candidate.version === parsedVersion.data,
  );
}

/**
 * Streams the image of a play in the playbook's current snapshot, for a caller the route has let
 * in already. The version has to be the one the snapshot holds for the play, and any other answers
 * 404: the URL then names one picture for good, which is what lets a browser keep it, and a
 * republished play gets a new URL instead of the cached picture of the old one. With `card`, the
 * image is the card of the play's link and not the diagram.
 */
export async function serveSnapshotImage(
  env: StorageBindings,
  {
    playbookId,
    playId,
    version,
    audience = "private",
    card = false,
  }: {
    playbookId: string;
    playId: string;
    version: string | undefined;
    audience?: ImageAudience;
    card?: boolean;
  },
): Promise<Response> {
  const item = await findPublishedItem(createDb(env.DB), { playbookId, playId, version });
  if (item === undefined) throw apiError(404, "not_found");
  const key = card ? playCardKey(playbookId, playId, item.version) : item.imageKey;
  const object = await env.SNAPSHOTS.get(key);
  if (object === null) throw apiError(404, "not_found");

  return answerImage(object, audience);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

// The body up to `limit` bytes, or undefined once it holds more. It stops reading there: a body
// sent without a Content-Length would otherwise be held in memory whole before its size is known.
async function readBodyUpTo(
  body: ReadableStream<Uint8Array> | null,
  limit: number,
): Promise<Uint8Array | undefined> {
  if (body === null) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    length += read.value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(read.value);
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * The PNG a request carries, up to SNAPSHOT_IMAGE_MAX_BYTES. Anything else is refused: 415 for
 * what is no PNG, 413 for one that is too large.
 */
export async function readPngBody(c: Context): Promise<Uint8Array> {
  if (c.req.header("content-type") !== "image/png") throw apiError(415, "unsupported_media_type");
  // A declared length over the limit is refused before anything is read. The length can also be
  // absent or understated, so the read itself stops at the limit.
  const declaredLength = Number(c.req.header("content-length"));
  if (declaredLength > SNAPSHOT_IMAGE_MAX_BYTES) throw apiError(413, "payload_too_large");
  const bytes = await readBodyUpTo(c.req.raw.body, SNAPSHOT_IMAGE_MAX_BYTES);
  if (bytes === undefined) throw apiError(413, "payload_too_large");
  if (!isPng(bytes)) throw apiError(415, "unsupported_media_type");
  return bytes;
}

publishingRoutes.get("/:id/publish-plan", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "publish" });

  // What gets published: the plays of the playbook that are not hidden. A hidden play is in the
  // playbook for its members only, and a deleted one is not in it.
  const [playRows, snapshot, publishedTags, links] = await Promise.all([
    db.query.plays.findMany({
      where: and(
        eq(plays.playbookId, playbookId),
        isNull(plays.deletedAt),
        eq(plays.hidden, false),
      ),
      orderBy: asc(plays.position),
    }),
    findCurrentSnapshot(db, playbookId),
    findPublishedTags(db, playbookId),
    db
      .select({ playId: playLinks.playId })
      .from(playLinks)
      .where(and(eq(playLinks.playbookId, playbookId), isNull(playLinks.revokedAt))),
  ]);
  const published = new Map(snapshot?.items.map((item) => [item.playId, item]));
  const linked = new Set(links.map((link) => link.playId));

  // The image shows the diagram and nothing else, so it is rendered again only when the play was
  // saved since: a play whose tags or place changed keeps the image it has.
  return c.json<PublishPlanResponse>({
    plays: playRows.map((play) => {
      const item = published.get(play.id);
      const tags = publishedTags.get(play.id) ?? [];
      const hasPlayLink = linked.has(play.id);
      if (item !== undefined && item.version === play.version) {
        return { play, imageKey: item.imageKey, needsImage: false, tags, hasPlayLink };
      }
      return {
        play,
        imageKey: snapshotImageKey(playbookId, play.id, play.version),
        needsImage: true,
        tags,
        hasPlayLink,
      };
    }),
  });
});

// The image of one play, rendered by the browser from the version in the query. The version names
// the row the browser rendered, and it has to be the row's current one: another editor may have
// saved between the plan and the upload, and then the image is of a version nobody can publish
// (409, and the publish starts over from a new plan). It also keeps the key of an image a published
// snapshot points at out of reach, since a play's version only grows.
publishingRoutes.put("/:id/snapshot-images/:playId", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const playId = c.req.param("playId");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "publish" });

  const parsedVersion = PlayVersionText.safeParse(c.req.query("version"));
  if (!parsedVersion.success) throw apiError(400, "invalid_version");
  const version = parsedVersion.data;
  const play = await db.query.plays.findFirst({
    columns: { id: true, version: true },
    where: and(eq(plays.id, playId), eq(plays.playbookId, playbookId), isNull(plays.deletedAt)),
  });
  if (play === undefined) throw apiError(404, "not_found");
  if (play.version !== version) throw apiError(409, "version_conflict");

  const bytes = await readPngBody(c);

  const imageKey = snapshotImageKey(playbookId, playId, version);
  await c.env.SNAPSHOTS.put(imageKey, bytes, { httpMetadata: { contentType: "image/png" } });

  return c.json<SnapshotImageResponse>({ imageKey });
});

// Replaces the snapshot. Every key must be the one this playbook's image of that play and version
// would have, and the object must exist, so a snapshot never points outside the playbook or at an
// upload that failed. Every play must still be one a plan would name: hiding a play is how a user
// keeps it from the viewers, and a play hidden or deleted while another editor's images rendered
// must not be published by the plan that user's browser still holds (409, and the publish starts
// over from a new plan). The previous row is deleted in the same batch: viewers see one snapshot,
// and a history is out of scope (PRD 5). The images only the previous snapshot used go with it.
publishingRoutes.post("/:id/snapshots", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "publish" });
  const body = await parseJsonBody(c, CreateSnapshotRequest);

  const hasForeignKey = body.items.some(
    (item) => item.imageKey !== snapshotImageKey(playbookId, item.playId, item.version),
  );
  if (hasForeignKey) throw apiError(400, "invalid_image_key");
  const [previous, heads, publishable] = await Promise.all([
    findCurrentSnapshot(db, playbookId),
    Promise.all(body.items.map((item) => c.env.SNAPSHOTS.head(item.imageKey))),
    db.query.plays.findMany({
      columns: { id: true },
      where: and(
        eq(plays.playbookId, playbookId),
        isNull(plays.deletedAt),
        eq(plays.hidden, false),
      ),
    }),
  ]);
  if (heads.some((head) => head === null)) throw apiError(400, "unknown_image_key");
  const publishableIds = new Set(publishable.map((play) => play.id));
  if (body.items.some((item) => !publishableIds.has(item.playId))) {
    throw apiError(409, "play_unavailable");
  }

  const snapshot = {
    id: crypto.randomUUID(),
    playbookId,
    publishedAt: Date.now(),
    publishedBy: c.var.user.id,
    items: body.items,
  };
  await db.batch([
    db.delete(snapshots).where(eq(snapshots.playbookId, playbookId)),
    db.insert(snapshots).values(snapshot),
    recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "playbook.published",
      subject: { playCount: body.items.length },
      at: snapshot.publishedAt,
    }),
  ]);

  // The card of a play link lies beside the image it was drawn from and goes with it. Most plays
  // have none, and deleting a key that is not there does nothing.
  const published = new Set(body.items.map((item) => item.imageKey));
  const superseded = (previous?.items ?? [])
    .filter((item) => !published.has(item.imageKey))
    .flatMap((item) => [item.imageKey, playCardKey(playbookId, item.playId, item.version)]);
  if (superseded.length > 0) {
    // The snapshot is already replaced, so a failure here must not read as a failed publish. The
    // images it leaves behind go when the playbook is deleted.
    await c.env.SNAPSHOTS.delete(superseded).catch((error: unknown) => {
      console.error("could not delete the images of the previous snapshot", error);
    });
  }

  return c.json<SnapshotResponse>(
    {
      snapshot: toPublished(snapshot),
      publishedBy: { name: c.var.user.name, handle: c.var.user.handle ?? null },
    },
    201,
  );
});

publishingRoutes.get("/:id/snapshot", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "view-playbook" });

  const snapshot = await findCurrentSnapshot(db, playbookId);
  const publisherId = snapshot?.publishedBy ?? null;
  const publishedBy =
    publisherId === null
      ? undefined
      : await db.query.user.findFirst({
          columns: { name: true, handle: true },
          where: eq(user.id, publisherId),
        });

  return c.json<SnapshotResponse>({
    snapshot: snapshot === undefined ? null : toPublished(snapshot),
    publishedBy: publishedBy ?? null,
  });
});

// The image of a published play, for the members of the playbook: View shows them the published
// version without a view link, and the membership is what lets them in.
publishingRoutes.get("/:id/snapshot-images/:playId", async (c) => {
  const playbookId = c.req.param("id");
  await authorize(createDb(c.env.DB), {
    userId: c.var.user.id,
    playbookId,
    action: "view-playbook",
  });

  return serveSnapshotImage(c.env, {
    playbookId,
    playId: c.req.param("playId"),
    version: c.req.query("v"),
  });
});
