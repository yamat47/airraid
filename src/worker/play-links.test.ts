import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  PlayLinkResponse,
  PlayLinksResponse,
  PublicPlayResponse,
} from "../shared/api";
import { writePlayIntoPage } from "./play-links";
import { callApi } from "./test-support/api";
import { signInUnlockedOperator } from "./test-support/operator";
import { callPlayPage, cardKeyOf, createPlayLink, uploadPlayCard } from "./test-support/play-links";
import {
  imageKeyOf,
  PNG_BYTES,
  seedPlay,
  seedPlaybook,
  seedSnapshot,
  setDeletedAt,
} from "./test-support/playbooks";
import { signInUser, type TestUser } from "./test-support/users";

const CARD_BYTES = Uint8Array.from([...PNG_BYTES, 4, 5, 6]);

type Published = {
  readonly owner: TestUser;
  readonly playbookId: string;
  readonly playId: string;
};

// A playbook with one play, "Mesh", published at version 2 with a note.
async function seedPublishedPlay(editorIds: readonly string[] = []): Promise<Published> {
  const owner = await signInUser("Owner");
  const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds });
  const playId = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 2 });
  await seedSnapshot({
    playbookId,
    items: [
      {
        playId,
        title: "Mesh",
        notes: "X: shallow at 6",
        version: 2,
        imageKey: imageKeyOf(playbookId, playId, 2),
        tags: [{ name: "3rd down", color: "blue" }],
      },
    ],
  });
  return { owner, playbookId, playId };
}

async function readPlayLinks(playId: string) {
  const rows = await env.DB.prepare(
    "select token, revoked_at is not null as is_revoked from play_links where play_id = ? order by rowid",
  )
    .bind(playId)
    .all<{ token: string; is_revoked: number }>();
  return rows.results;
}

async function readRecorded(playbookId: string) {
  const rows = await env.DB.prepare(
    "select action, subject from playbook_events where playbook_id = ? order by rowid",
  )
    .bind(playbookId)
    .all<{ action: string; subject: string }>();
  return rows.results.map(({ action, subject }) => ({ action, subject: JSON.parse(subject) }));
}

describe("the play link routes", () => {
  it.each([
    ["GET", ""],
    ["PUT", "/play"],
    ["DELETE", "/play"],
  ] as const)("answer 403 to an editor on %s /play-links%s", async (method, path) => {
    const editor = await signInUser("Editor");
    const { owner, playbookId, playId } = await seedPublishedPlay([editor.id]);
    const { token } = await createPlayLink(owner, playbookId, playId);

    const response = await callApi(
      `/playbooks/${playbookId}/play-links${path.replace("/play", `/${playId}`)}`,
      { as: editor, method },
    );

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
    expect(await readPlayLinks(playId)).toEqual([{ token, is_revoked: 0 }]);
  });
});

describe("PUT /api/playbooks/:id/play-links/:playId", () => {
  it("turns the link of a published play on and records it under the play's title", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();

    const response = await callApi(`/playbooks/${playbookId}/play-links/${playId}`, {
      as: owner,
      method: "PUT",
    });

    expect(response.status).toBe(201);
    const { playLink } = await response.json<PlayLinkResponse>();
    expect(playLink).toEqual({ playId, token: expect.stringMatching(/^[A-Za-z0-9_-]{16}$/) });
    expect(await readPlayLinks(playId)).toEqual([{ token: playLink.token, is_revoked: 0 }]);
    expect(await readRecorded(playbookId)).toEqual([
      { action: "play_link.created", subject: { title: "Mesh" } },
    ]);
  });

  it("answers the link that is on, and records nothing, when the play has one", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const first = await createPlayLink(owner, playbookId, playId);

    const response = await callApi(`/playbooks/${playbookId}/play-links/${playId}`, {
      as: owner,
      method: "PUT",
    });

    expect(response.status).toBe(200);
    expect(await response.json<PlayLinkResponse>()).toEqual({ playLink: first });
    expect(await readPlayLinks(playId)).toHaveLength(1);
    expect(await readRecorded(playbookId)).toHaveLength(1);
  });

  it("answers 409 for a play that is not published and makes no link", async () => {
    const { owner, playbookId } = await seedPublishedPlay();
    const draftId = await seedPlay({ playbookId, position: 1, title: "Draft" });

    const response = await callApi(`/playbooks/${playbookId}/play-links/${draftId}`, {
      as: owner,
      method: "PUT",
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "play_unavailable" });
    expect(await readPlayLinks(draftId)).toEqual([]);
  });

  it("answers 404 for a play of another playbook", async () => {
    const { owner, playbookId } = await seedPublishedPlay();
    const other = await seedPublishedPlay();

    const response = await callApi(`/playbooks/${playbookId}/play-links/${other.playId}`, {
      as: owner,
      method: "PUT",
    });

    expect(response.status).toBe(404);
    expect(await readPlayLinks(other.playId)).toEqual([]);
  });

  it("answers 403 in a suspended playbook", async () => {
    const operator = await signInUnlockedOperator();
    const { owner, playbookId, playId } = await seedPublishedPlay();
    await callApi(`/admin/playbooks/${playbookId}/suspend`, {
      as: operator,
      method: "POST",
      body: { reason: "Reported" },
    });

    const response = await callApi(`/playbooks/${playbookId}/play-links/${playId}`, {
      as: owner,
      method: "PUT",
    });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "playbook_suspended" });
  });
});

describe("DELETE /api/playbooks/:id/play-links/:playId", () => {
  it("turns the link off for good: the page is gone and turning it on again makes another link", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const first = await createPlayLink(owner, playbookId, playId);

    const response = await callApi(`/playbooks/${playbookId}/play-links/${playId}`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect((await callPlayPage(`/${first.token}/play.json`)).status).toBe(404);
    const second = await createPlayLink(owner, playbookId, playId);
    expect(second.token).not.toBe(first.token);
    expect((await callPlayPage(`/${first.token}/play.json`)).status).toBe(404);
    expect((await readRecorded(playbookId)).map(({ action }) => action)).toEqual([
      "play_link.created",
      "play_link.revoked",
      "play_link.created",
    ]);
  });
});

describe("GET /api/playbooks/:id/play-links", () => {
  it("lists the links that are on, each with its play", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const revoked = await createPlayLink(owner, playbookId, playId);
    await callApi(`/playbooks/${playbookId}/play-links/${playId}`, { as: owner, method: "DELETE" });
    const active = await createPlayLink(owner, playbookId, playId);

    const response = await callApi(`/playbooks/${playbookId}/play-links`, { as: owner });

    expect(response.status).toBe(200);
    const { playLinks } = await response.json<PlayLinksResponse>();
    expect(playLinks).toEqual([active]);
    expect(playLinks).not.toContainEqual(revoked);
  });
});

describe("PUT /api/playbooks/:id/play-cards/:playId", () => {
  it("stores the card of the published version, sent by the owner", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();

    const response = await uploadPlayCard(playbookId, playId, 2, CARD_BYTES, { as: owner });

    expect(response.status).toBe(204);
    const stored = await env.SNAPSHOTS.get(cardKeyOf(playbookId, playId, 2));
    expect(new Uint8Array((await stored?.arrayBuffer()) ?? [])).toEqual(CARD_BYTES);
  });

  it("stores the card of the version about to be published, sent by an editor", async () => {
    const editor = await signInUser("Editor");
    const { playbookId, playId } = await seedPublishedPlay([editor.id]);
    await env.DB.prepare("update plays set version = 3 where id = ?").bind(playId).run();

    const response = await uploadPlayCard(playbookId, playId, 3, CARD_BYTES, { as: editor });

    expect(response.status).toBe(204);
    expect(await env.SNAPSHOTS.head(cardKeyOf(playbookId, playId, 3))).not.toBeNull();
  });

  it("answers 403 to an editor for the card of the published version, which a link shows now", async () => {
    const editor = await signInUser("Editor");
    const { owner, playbookId, playId } = await seedPublishedPlay([editor.id]);
    await uploadPlayCard(playbookId, playId, 2, CARD_BYTES, { as: owner });

    const response = await uploadPlayCard(playbookId, playId, 2, PNG_BYTES, { as: editor });

    expect(response.status).toBe(403);
    const stored = await env.SNAPSHOTS.get(cardKeyOf(playbookId, playId, 2));
    expect(new Uint8Array((await stored?.arrayBuffer()) ?? [])).toEqual(CARD_BYTES);
  });

  it("answers 409 for a version that is neither published nor the play's current one", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();

    const response = await uploadPlayCard(playbookId, playId, 1, CARD_BYTES, { as: owner });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "version_conflict" });
    expect(await env.SNAPSHOTS.head(cardKeyOf(playbookId, playId, 1))).toBeNull();
  });

  it("answers 404 to a signed-in user who is not a member and stores nothing", async () => {
    const stranger = await signInUser("Stranger");
    const { playbookId, playId } = await seedPublishedPlay();

    const response = await uploadPlayCard(playbookId, playId, 2, CARD_BYTES, { as: stranger });

    expect(response.status).toBe(404);
    expect(await env.SNAPSHOTS.head(cardKeyOf(playbookId, playId, 2))).toBeNull();
  });
});

describe("GET /p/:token/play.json", () => {
  it("answers the published play, and nothing of its playbook, without a session", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);

    const response = await callPlayPage(`/${token}/play.json`);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json<PublicPlayResponse>()).toEqual({
      title: "Mesh",
      notes: "X: shallow at 6",
      tags: [{ name: "3rd down", color: "blue" }],
      version: 2,
    });
  });

  it("asks search engines to leave the address out: the link is for whoever was given it", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);

    const play = await callPlayPage(`/${token}/play.json`);
    const diagram = await callPlayPage(`/${token}/diagram.png?v=2`);
    const unknown = await callPlayPage("/no-such-token/play.json");

    expect(play.headers.get("x-robots-tag")).toBe("noindex");
    expect(diagram.headers.get("x-robots-tag")).toBe("noindex");
    expect(unknown.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("answers what is published, not what was saved since", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);
    await env.DB.prepare("update plays set title = 'Mesh, reworked', version = 3 where id = ?")
      .bind(playId)
      .run();

    const response = await callPlayPage(`/${token}/play.json`);

    expect(await response.json<PublicPlayResponse>()).toMatchObject({ title: "Mesh", version: 2 });
  });

  it("answers 404 once a publish leaves the play out", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);
    await seedSnapshot({ playbookId, items: [] });

    const response = await callPlayPage(`/${token}/play.json`);

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });

  it("answers 404 while the playbook is deleted", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);
    await setDeletedAt(playbookId, Date.now());

    const response = await callPlayPage(`/${token}/play.json`);

    expect(response.status).toBe(404);
  });

  it("answers 404 while the playbook is suspended, and the play again once that is lifted", async () => {
    const operator = await signInUnlockedOperator();
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);
    const act = (action: "suspend" | "unsuspend") =>
      callApi(`/admin/playbooks/${playbookId}/${action}`, {
        as: operator,
        method: "POST",
        body: { reason: "Reported for what its link shows" },
      });

    await act("suspend");

    expect((await callPlayPage(`/${token}/play.json`)).status).toBe(404);

    await act("unsuspend");

    expect((await callPlayPage(`/${token}/play.json`)).status).toBe(200);
  });
});

describe("GET /p/:token/diagram.png", () => {
  it("streams the published diagram as a PNG anything on the way may keep", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);

    const response = await callPlayPage(`/${token}/diagram.png?v=2`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("answers 404 for a version that is not the published one, so its URL is never served another picture", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);
    await env.SNAPSHOTS.put(imageKeyOf(playbookId, playId, 1), PNG_BYTES);

    const response = await callPlayPage(`/${token}/diagram.png?v=1`);

    expect(response.status).toBe(404);
  });
});

describe("GET /p/:token/card.png", () => {
  it("streams the card that was sent for the published version", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);
    await uploadPlayCard(playbookId, playId, 2, CARD_BYTES, { as: owner });

    const response = await callPlayPage(`/${token}/card.png?v=2`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(CARD_BYTES);
  });

  it("answers 404 while no card was sent, and does not fall back to the diagram", async () => {
    const { owner, playbookId, playId } = await seedPublishedPlay();
    const { token } = await createPlayLink(owner, playbookId, playId);

    const response = await callPlayPage(`/${token}/card.png?v=2`);

    expect(response.status).toBe(404);
  });
});

// The page itself is the entry of the build with the play written into it, and the tests have no
// build to read the entry from (no ASSETS binding). What the Worker writes is checked here on an
// entry like the real one, and the Playwright flow opens the page the Worker answers.
describe("writePlayIntoPage", () => {
  const ENTRY = `<!doctype html><html><head>
<title>AirRaid</title>
<meta name="description" content="" />
<meta property="og:title" content="AirRaid" />
<meta property="og:description" content="" />
<meta property="og:url" content="" />
<meta property="og:image" content="" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="" />
<meta name="twitter:card" content="summary_large_image" />
</head><body><div id="root"></div></body></html>`;
  const PLAY = {
    url: "https://airraid.test/p/a-token",
    title: "Mesh",
    notes: "X: shallow at 6",
    version: 2,
    hasCard: true,
  };

  async function write(play: typeof PLAY): Promise<string> {
    const entry = new Response(ENTRY, { headers: { "content-type": "text/html; charset=utf-8" } });
    return writePlayIntoPage(entry, play).text();
  }

  it("names the play, its note, its address, and its card where a preview reads them", async () => {
    const html = await write(PLAY);

    expect(html).toContain("<title>Mesh - AirRaid</title>");
    expect(html).toContain('<meta name="description" content="X: shallow at 6" />');
    expect(html).toContain('<meta property="og:title" content="Mesh" />');
    expect(html).toContain('<meta property="og:description" content="X: shallow at 6" />');
    expect(html).toContain('<meta property="og:url" content="https://airraid.test/p/a-token" />');
    expect(html).toContain(
      '<meta property="og:image" content="https://airraid.test/p/a-token/card.png?v=2" />',
    );
    expect(html).toContain('<meta property="og:image:width" content="1200" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it("points the preview at the diagram, without the card's size, while no card was sent", async () => {
    const html = await write({ ...PLAY, hasCard: false });

    expect(html).toContain(
      '<meta property="og:image" content="https://airraid.test/p/a-token/diagram.png?v=2" />',
    );
    expect(html).not.toContain("og:image:width");
    expect(html).not.toContain("og:image:height");
  });

  it("writes a title and a note that hold markup as text", async () => {
    const html = await write({ ...PLAY, title: '</title><script>"Go"', notes: 'Say "go" <b>' });

    expect(html).toContain('<title>&lt;/title&gt;&lt;script&gt;"Go" - AirRaid</title>');
    expect(html).toContain('<meta property="og:title" content="</title><script>&quot;Go&quot;" />');
    expect(html).toContain('<meta name="description" content="Say &quot;go&quot; <b>" />');
  });

  it("puts a long note on one line, cut to what a preview shows", async () => {
    const html = await write({ ...PLAY, notes: `QB: read the Mike\n\n${"x".repeat(200)}` });

    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(description).toHaveLength(160);
    expect(description.startsWith("QB: read the Mike xxx")).toBe(true);
    expect(description.endsWith("x…")).toBe(true);
  });

  it("says what the page is when the play has no note", async () => {
    const html = await write({ ...PLAY, notes: "  \n" });

    expect(html).toContain(
      '<meta name="description" content="A football play drawn with AirRaid." />',
    );
  });
});
