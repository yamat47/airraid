import { and, eq, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { playbooks, playLinks, plays } from "../../drizzle/schema";
import {
  type PlayLinkResponse,
  type PlayLinksResponse,
  PlayVersionText,
  type PublicPlayResponse,
  type SnapshotItem,
} from "../shared/api";
import { isRoleAllowed } from "../shared/roles";
import { authorize } from "./authorize";
import { randomBytes, toBase64Url } from "./base64url";
import { createDb, type Db } from "./db";
import { recordEvent } from "./events";
import { redirectToPublicAddress } from "./public-address";
import { findCurrentSnapshot, playCardKey, readPngBody, serveSnapshotImage } from "./publishing";
import { apiError } from "./request";
import type { SignedInEnv } from "./session";

// A play link shows one play to anyone who has it ("Play links" in docs/design.md): the play as it
// is published, and nothing else of the playbook. This file has both ends of it: the owner's
// routes under /api/playbooks/<id>, and what the page of the link reads under /p/<token>.

// 12 random bytes, 16 characters in base64url. The link is meant to be posted, so its token keeps
// nothing secret; it only has to be one that cannot be guessed from another.
const TOKEN_BYTES = 12;

function newToken(): string {
  return toBase64Url(randomBytes(TOKEN_BYTES));
}

// /api/playbooks/<id>/play-links and play-cards. Nested under playbookRoutes (playbooks.ts), whose
// requireSession covers these routes.
export const playLinkRoutes = new Hono<SignedInEnv>();

playLinkRoutes.get("/:id/play-links", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-play-links" });

  const links = await db
    .select({ playId: playLinks.playId, token: playLinks.token })
    .from(playLinks)
    .where(and(eq(playLinks.playbookId, playbookId), isNull(playLinks.revokedAt)))
    .orderBy(playLinks.createdAt);

  return c.json<PlayLinksResponse>({ playLinks: links });
});

// Turns the link of a play on. The link is of the published play, so a play nobody outside the
// playbook can see yet (a draft, a hidden play) has none: 409 `play_unavailable`. A second call
// answers the link that is there, and two calls at once are decided by the unique index, as for
// the view link.
playLinkRoutes.put("/:id/play-links/:playId", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const playId = c.req.param("playId");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-play-links" });

  const snapshot = await findCurrentSnapshot(db, playbookId);
  const item = snapshot?.items.find((candidate) => candidate.playId === playId);
  if (item === undefined) {
    const play = await db.query.plays.findFirst({
      columns: { id: true },
      where: and(eq(plays.id, playId), eq(plays.playbookId, playbookId), isNull(plays.deletedAt)),
    });
    throw play === undefined ? apiError(404, "not_found") : apiError(409, "play_unavailable");
  }

  const token = newToken();
  const [active] = await db
    .insert(playLinks)
    .values({ id: crypto.randomUUID(), playbookId, playId, token, createdAt: Date.now() })
    .onConflictDoUpdate({
      target: playLinks.playId,
      targetWhere: isNull(playLinks.revokedAt),
      // Changes nothing: DO UPDATE, unlike DO NOTHING, lets RETURNING answer the row already there.
      set: { playId: sql`excluded.play_id` },
    })
    .returning({ playId: playLinks.playId, token: playLinks.token });
  if (active === undefined) throw new Error("the play link was neither created nor found");
  const isNew = active.token === token;
  if (isNew) {
    await recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "play_link.created",
      subject: { title: item.title },
    });
  }

  return c.json<PlayLinkResponse>({ playLink: active }, isNew ? 201 : 200);
});

// The row stays with revoked_at set, so the token cannot come back: a link that was posted and
// then turned off stays off, and turning the play's link on again makes another.
playLinkRoutes.delete("/:id/play-links/:playId", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const playId = c.req.param("playId");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-play-links" });

  const revoked = await db
    .update(playLinks)
    .set({ revokedAt: Date.now() })
    .where(
      and(
        eq(playLinks.playbookId, playbookId),
        eq(playLinks.playId, playId),
        isNull(playLinks.revokedAt),
      ),
    )
    .returning({ id: playLinks.id });
  if (revoked.length > 0) {
    const play = await db.query.plays.findFirst({
      columns: { title: true },
      where: eq(plays.id, playId),
    });
    await recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "play_link.revoked",
      subject: play === undefined ? {} : { title: play.title },
    });
  }

  return c.body(null, 204);
});

// The card of a play at one version: the picture a chat or a timeline shows for the play's link,
// drawn by the browser from the published diagram, since the Worker draws nothing ("Publishing"
// in docs/design.md). It comes from whoever publishes a play that has a link, for the version
// about to be published, and from the owner's dialog, for the version that is. So an editor, who
// publishes, sends the card of a version nobody sees yet, and the card of the published one is
// the owner's to send, like the link itself: what the link shows now changes by a publish, which
// is recorded, or by its owner.
playLinkRoutes.put("/:id/play-cards/:playId", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const playId = c.req.param("playId");
  const role = await authorize(db, { userId: c.var.user.id, playbookId, action: "publish" });

  const parsedVersion = PlayVersionText.safeParse(c.req.query("version"));
  if (!parsedVersion.success) throw apiError(400, "invalid_version");
  const version = parsedVersion.data;
  const [play, snapshot] = await Promise.all([
    db.query.plays.findFirst({
      columns: { version: true },
      where: and(eq(plays.id, playId), eq(plays.playbookId, playbookId), isNull(plays.deletedAt)),
    }),
    findCurrentSnapshot(db, playbookId),
  ]);
  if (play === undefined) throw apiError(404, "not_found");
  const published = snapshot?.items.find((item) => item.playId === playId);
  if (version === published?.version) {
    if (!isRoleAllowed(role, "manage-play-links")) throw apiError(403, "forbidden");
  } else if (version !== play.version) {
    throw apiError(409, "version_conflict");
  }

  const bytes = await readPngBody(c);
  await c.env.SNAPSHOTS.put(playCardKey(playbookId, playId, version), bytes, {
    httpMetadata: { contentType: "image/png" },
  });

  return c.body(null, 204);
});

type LinkedPlay = {
  readonly playbookId: string;
  readonly item: SnapshotItem;
};

// The published play behind a token. An unknown token, a link that was turned off, a play that is
// no longer published (hidden, deleted, or left out of the last publish), and a playbook that is
// deleted or suspended all read the same: there is no play here.
async function findLinkedPlay(db: Db, token: string): Promise<LinkedPlay | undefined> {
  const [link] = await db
    .select({ playbookId: playLinks.playbookId, playId: playLinks.playId })
    .from(playLinks)
    .innerJoin(playbooks, eq(playLinks.playbookId, playbooks.id))
    .where(
      and(
        eq(playLinks.token, token),
        isNull(playLinks.revokedAt),
        isNull(playbooks.deletedAt),
        isNull(playbooks.suspendedAt),
      ),
    );
  if (link === undefined) return undefined;
  const snapshot = await findCurrentSnapshot(db, link.playbookId);
  const item = snapshot?.items.find((candidate) => candidate.playId === link.playId);
  return item === undefined ? undefined : { playbookId: link.playbookId, item };
}

async function requireLinkedPlay(db: Db, token: string): Promise<LinkedPlay> {
  const linked = await findLinkedPlay(db, token);
  if (linked === undefined) throw apiError(404, "not_found");
  return linked;
}

// /p/<token>...: the page of a play link and what it reads, without a session. Mounted at /p by
// app.ts.
export const playPageRoutes = new Hono<{ Bindings: Env }>();

// A play link is unlisted: the play is for whoever was given the address, not for a search engine
// to find. The page says so in its HTML, and the header says it for what has no HTML to say it
// in, the pictures above all, which an image search would otherwise list by themselves.
playPageRoutes.use(async (c, next) => {
  await next();
  c.res.headers.set("X-Robots-Tag", "noindex");
});

playPageRoutes.get("/:token/play.json", async (c) => {
  const { item } = await requireLinkedPlay(createDb(c.env.DB), c.req.param("token"));

  c.header("cache-control", "no-store");
  return c.json<PublicPlayResponse>({
    title: item.title,
    notes: item.notes,
    tags: item.tags,
    version: item.version,
  });
});

playPageRoutes.get("/:token/diagram.png", async (c) => {
  const { playbookId, item } = await requireLinkedPlay(createDb(c.env.DB), c.req.param("token"));

  return serveSnapshotImage(c.env, {
    playbookId,
    playId: item.playId,
    version: c.req.query("v"),
    audience: "public",
  });
});

playPageRoutes.get("/:token/card.png", async (c) => {
  const { playbookId, item } = await requireLinkedPlay(createDb(c.env.DB), c.req.param("token"));

  return serveSnapshotImage(c.env, {
    playbookId,
    playId: item.playId,
    version: c.req.query("v"),
    audience: "public",
    card: true,
  });
});

const DESCRIPTION_MAX_LENGTH = 160;
const DESCRIPTION_WITHOUT_NOTES = "A football play drawn with AirRaid.";

// The note of the play as one line, for a preview.
function describeNotes(notes: string): string {
  const line = notes.replace(/\s+/g, " ").trim();
  if (line === "") return DESCRIPTION_WITHOUT_NOTES;
  return line.length <= DESCRIPTION_MAX_LENGTH
    ? line
    : `${line.slice(0, DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;
}

type PlayPage = {
  /** Where the page is, at the public address. */
  readonly url: string;
  readonly title: string;
  readonly notes: string;
  readonly version: number;
  /** Whether the card of this version was sent. Without it the preview is the diagram as it is. */
  readonly hasCard: boolean;
};

/**
 * The entry of the play page with the play written into its head. The services that draw the
 * preview of a link run no script, so the title, the description, and the picture have to be in
 * the HTML ("Outside the page" in docs/design.md).
 */
export function writePlayIntoPage(page: Response, play: PlayPage): Response {
  const description = describeNotes(play.notes);
  const image = `${play.url}/${play.hasCard ? "card" : "diagram"}.png?v=${play.version}`;
  const content: Readonly<Record<string, string>> = {
    description,
    "og:title": play.title,
    "og:description": description,
    "og:url": play.url,
    "og:image": image,
    "og:image:alt": `Diagram of ${play.title}`,
  };

  const headers = new Headers({ "cache-control": "no-cache" });
  const contentType = page.headers.get("content-type");
  if (contentType !== null) headers.set("content-type", contentType);

  return new HTMLRewriter()
    .on("title", {
      element(element) {
        element.setInnerContent(`${play.title} - AirRaid`);
      },
    })
    .on("meta", {
      element(element) {
        const name = element.getAttribute("property") ?? element.getAttribute("name") ?? "";
        // The size in the entry is the card's. The diagram's depends on where the ball is.
        if (!play.hasCard && (name === "og:image:width" || name === "og:image:height")) {
          element.remove();
          return;
        }
        const value = content[name];
        if (value !== undefined) element.setAttribute("content", value);
      },
    })
    .transform(new Response(page.body, { status: 200, headers }));
}

// The page itself. The entry (p.html) is the same for every link; the Worker writes the play into
// its head. A token that leads to no play gets the entry as it is, with 404, and the page says
// that the link does not work.
playPageRoutes.get("/:token", redirectToPublicAddress, async (c) => {
  const token = c.req.param("token");
  // Not the visitor's own request: one that says what the browser already has would be answered
  // with 304 and no page to write into.
  const page = await c.env.ASSETS.fetch(new URL("/p.html", c.req.url));
  const linked = await findLinkedPlay(createDb(c.env.DB), token);
  if (linked === undefined) return new Response(page.body, { status: 404, headers: page.headers });

  const { playbookId, item } = linked;
  const card = await c.env.SNAPSHOTS.head(playCardKey(playbookId, item.playId, item.version));
  return writePlayIntoPage(page, {
    url: new URL(`/p/${token}`, c.env.BETTER_AUTH_URL).toString(),
    title: item.title,
    notes: item.notes,
    version: item.version,
    hasCard: card !== null,
  });
});
