import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import {
  type ApiErrorResponse,
  type PublishPlanResponse,
  SNAPSHOT_IMAGE_MAX_BYTES,
  type SnapshotImageResponse,
  type SnapshotResponse,
  type ViewSnapshotResponse,
} from "../shared/api";
import { callApi, callView, uploadSnapshotImage } from "./test-support/api";
import { cardKeyOf, createPlayLink, uploadPlayCard } from "./test-support/play-links";
import {
  imageKeyOf,
  PNG_BYTES,
  seedPlay,
  seedPlaybook,
  seedSnapshot,
  seedTag,
} from "./test-support/playbooks";
import { signInUser, type TestUser } from "./test-support/users";
import { createViewLink, unlockCookieOf } from "./test-support/view-links";

async function readSnapshots(playbookId: string) {
  const rows = await env.DB.prepare("select items from snapshots where playbook_id = ?")
    .bind(playbookId)
    .all<{ items: string }>();
  return rows.results.map((row) => JSON.parse(row.items) as unknown);
}

// The whole publish flow as the editor runs it: plan, upload every image the plan asks for, snapshot.
async function publish(as: TestUser, playbookId: string) {
  const planResponse = await callApi(`/playbooks/${playbookId}/publish-plan`, { as });
  const { plays } = await planResponse.json<PublishPlanResponse>();
  for (const { play, needsImage } of plays) {
    if (needsImage) await uploadSnapshotImage(playbookId, play.id, play.version, PNG_BYTES, { as });
  }
  return callApi(`/playbooks/${playbookId}/snapshots`, {
    as,
    method: "POST",
    body: {
      items: plays.map(({ play, imageKey, tags }) => ({
        playId: play.id,
        title: play.title,
        notes: play.notes,
        version: play.version,
        imageKey,
        tags,
      })),
    },
  });
}

describe("the publishing routes", () => {
  it.each([
    ["GET", "/publish-plan"],
    ["GET", "/snapshot"],
  ] as const)(
    "answer 404 to a signed-in user who is not a member on %s %s",
    async (method, path) => {
      const owner = await signInUser("Owner");
      const stranger = await signInUser("Stranger");
      const playbookId = await seedPlaybook({ ownerId: owner.id });
      await seedPlay({ playbookId, position: 0 });
      await publish(owner, playbookId);

      const response = await callApi(`/playbooks/${playbookId}${path}`, { as: stranger, method });

      expect(response.status).toBe(404);
      expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    },
  );

  it("answer 404 to a signed-in user who is not a member on an image upload, and store nothing", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });

    const response = await uploadSnapshotImage(playbookId, playId, 1, PNG_BYTES, { as: stranger });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await env.SNAPSHOTS.head(imageKeyOf(playbookId, playId, 1))).toBeNull();
  });

  it("answer 404 to a signed-in user who is not a member on a publish, and keep the snapshot", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await seedSnapshot({ playbookId, items: [] });
    // The image is there, so the membership is the only thing that can stop the publish.
    const imageKey = imageKeyOf(playbookId, playId, 1);
    await env.SNAPSHOTS.put(imageKey, PNG_BYTES);

    const response = await callApi(`/playbooks/${playbookId}/snapshots`, {
      as: stranger,
      method: "POST",
      body: { items: [{ playId, title: "Mesh", notes: "", version: 1, imageKey }] },
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await readSnapshots(playbookId)).toEqual([[]]);
  });
});

describe("GET /api/playbooks/:id/publish-plan", () => {
  it("asks for every image when nothing was published", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const first = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 3 });
    const second = await seedPlay({ playbookId, position: 1, title: "Smash" });

    const response = await callApi(`/playbooks/${playbookId}/publish-plan`, { as: editor });

    expect(response.status).toBe(200);
    const { plays } = await response.json<PublishPlanResponse>();
    expect(
      plays.map(({ play, imageKey, needsImage }) => [play.title, imageKey, needsImage]),
    ).toEqual([
      ["Mesh", imageKeyOf(playbookId, first, 3), true],
      ["Smash", imageKeyOf(playbookId, second, 1), true],
    ]);
  });

  it("keeps the image of a play whose tags changed and names the tags it has now", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await publish(owner, playbookId);
    await seedTag({ playbookId, name: "Trips", color: "blue", playIds: [playId] });

    const response = await callApi(`/playbooks/${playbookId}/publish-plan`, { as: owner });

    const { plays } = await response.json<PublishPlanResponse>();
    expect(plays.map(({ needsImage, tags }) => ({ needsImage, tags }))).toEqual([
      { needsImage: false, tags: [{ name: "Trips", color: "blue" }] },
    ]);
  });

  it("leaves out the plays that are hidden and the ones that are deleted", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedPlay({ playbookId, position: 0, title: "Hidden", hidden: true });
    await seedPlay({ playbookId, position: 1, title: "Published" });
    await seedPlay({ playbookId, position: 2, title: "Deleted", deletedAt: Date.now() });

    const response = await callApi(`/playbooks/${playbookId}/publish-plan`, { as: owner });

    const { plays } = await response.json<PublishPlanResponse>();
    expect(plays.map(({ play }) => play.title)).toEqual(["Published"]);
  });

  it("asks for the images of the plays saved since the snapshot and reuses the others", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const kept = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 2 });
    const edited = await seedPlay({ playbookId, position: 1, title: "Smash", version: 5 });
    const added = await seedPlay({ playbookId, position: 2, title: "Flood" });
    await seedSnapshot({
      playbookId,
      items: [
        {
          playId: kept,
          title: "Mesh",
          notes: "",
          version: 2,
          imageKey: imageKeyOf(playbookId, kept, 2),
        },
        {
          playId: edited,
          title: "Smash",
          notes: "",
          version: 4,
          imageKey: imageKeyOf(playbookId, edited, 4),
        },
      ],
    });

    const response = await callApi(`/playbooks/${playbookId}/publish-plan`, { as: owner });

    const { plays } = await response.json<PublishPlanResponse>();
    expect(plays.map(({ play, imageKey, needsImage }) => [play.id, imageKey, needsImage])).toEqual([
      [kept, imageKeyOf(playbookId, kept, 2), false],
      [edited, imageKeyOf(playbookId, edited, 5), true],
      [added, imageKeyOf(playbookId, added, 1), true],
    ]);
  });

  it("says which plays have a link, whose card a publish sends with the image", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const linked = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await seedPlay({ playbookId, position: 1, title: "Smash" });
    await publish(owner, playbookId);
    await createPlayLink(owner, playbookId, linked);

    const response = await callApi(`/playbooks/${playbookId}/publish-plan`, { as: owner });

    const { plays } = await response.json<PublishPlanResponse>();
    expect(plays.map(({ play, hasPlayLink }) => [play.title, hasPlayLink])).toEqual([
      ["Mesh", true],
      ["Smash", false],
    ]);
  });
});

describe("PUT /api/playbooks/:id/snapshot-images/:playId", () => {
  it("stores a PNG under the key of the play and version and answers the key", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, version: 7 });

    const response = await uploadSnapshotImage(playbookId, playId, 7, PNG_BYTES, { as: owner });

    expect(response.status).toBe(200);
    const imageKey = imageKeyOf(playbookId, playId, 7);
    expect(await response.json<SnapshotImageResponse>()).toEqual({ imageKey });
    const object = await env.SNAPSHOTS.get(imageKey);
    expect(object?.httpMetadata?.contentType).toBe("image/png");
    expect(new Uint8Array((await object?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(PNG_BYTES);
  });

  it.each(["0", "-1", "1.5", "one", ""])(
    "answers 400 invalid_version when the version in the query is %j",
    async (version) => {
      const owner = await signInUser("Owner");
      const playbookId = await seedPlaybook({ ownerId: owner.id });
      const playId = await seedPlay({ playbookId, position: 0 });

      const response = await callApi(
        `/playbooks/${playbookId}/snapshot-images/${playId}?version=${version}`,
        { as: owner, method: "PUT" },
      );

      expect(response.status).toBe(400);
      expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_version" });
    },
  );

  it("answers 415 to a content type other than image/png and stores nothing", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });

    const response = await uploadSnapshotImage(playbookId, playId, 1, PNG_BYTES, {
      as: owner,
      contentType: "image/jpeg",
    });

    expect(response.status).toBe(415);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unsupported_media_type" });
    expect(await env.SNAPSHOTS.head(imageKeyOf(playbookId, playId, 1))).toBeNull();
  });

  it("answers 415 to a body that says image/png and is not a PNG, and stores nothing", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const svg = new TextEncoder().encode("<svg/>");

    const response = await uploadSnapshotImage(playbookId, playId, 1, svg, { as: owner });

    expect(response.status).toBe(415);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unsupported_media_type" });
    expect(await env.SNAPSHOTS.head(imageKeyOf(playbookId, playId, 1))).toBeNull();
  });

  it("rejects an image over the size limit", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const oversize = new Uint8Array(SNAPSHOT_IMAGE_MAX_BYTES + 1);
    oversize.set(PNG_BYTES);

    const response = await uploadSnapshotImage(playbookId, playId, 1, oversize, { as: owner });

    expect(response.status).toBe(413);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "payload_too_large" });
    expect(await env.SNAPSHOTS.head(imageKeyOf(playbookId, playId, 1))).toBeNull();
  });

  it("answers 413 to a body that never ends and declares no length", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(64 * 1024));
      },
    });

    const response = await uploadSnapshotImage(playbookId, playId, 1, endless, { as: owner });

    expect(response.status).toBe(413);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "payload_too_large" });
    expect(await env.SNAPSHOTS.head(imageKeyOf(playbookId, playId, 1))).toBeNull();
  });

  it("answers 404 for a play of another playbook", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId: otherPlaybookId, position: 0 });

    const response = await uploadSnapshotImage(playbookId, playId, 1, PNG_BYTES, { as: owner });

    expect(response.status).toBe(404);
  });

  it("answers 409 for a version that is not the play's current one and leaves the published image alone", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, version: 3 });
    const publishedKey = imageKeyOf(playbookId, playId, 2);
    await seedSnapshot({
      playbookId,
      items: [{ playId, title: "Play", notes: "", version: 2, imageKey: publishedKey }],
    });
    const replacement = Uint8Array.from([...PNG_BYTES, 9]);

    const stale = await uploadSnapshotImage(playbookId, playId, 2, replacement, { as: owner });
    const ahead = await uploadSnapshotImage(playbookId, playId, 4, replacement, { as: owner });

    expect([stale.status, ahead.status]).toEqual([409, 409]);
    expect(await stale.json<ApiErrorResponse>()).toEqual({ error: "version_conflict" });
    const published = await env.SNAPSHOTS.get(publishedKey);
    expect(new Uint8Array((await published?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(
      PNG_BYTES,
    );
    expect(await env.SNAPSHOTS.head(imageKeyOf(playbookId, playId, 4))).toBeNull();
  });
});

describe("POST /api/playbooks/:id/snapshots", () => {
  it("publishes the plan's items, replacing the previous snapshot, for an editor", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await seedSnapshot({ playbookId, items: [] });

    const response = await publish(editor, playbookId);

    expect(response.status).toBe(201);
    expect(await response.json<SnapshotResponse>()).toEqual({
      snapshot: {
        publishedAt: expect.any(Number),
        items: [{ playId, title: "Mesh", notes: "", version: 1, tags: [] }],
      },
      publishedBy: { name: "Editor", handle: editor.handle },
    });
    expect(await readSnapshots(playbookId)).toEqual([
      [
        {
          playId,
          title: "Mesh",
          notes: "",
          version: 1,
          imageKey: imageKeyOf(playbookId, playId, 1),
          tags: [],
        },
      ],
    ]);
  });

  it("publishes each play with the names and colors of its tags, in the playbook's order", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await seedTag({ playbookId, name: "3rd down", color: "red", playIds: [playId], createdAt: 2 });
    await seedTag({ playbookId, name: "Trips", color: "blue", playIds: [playId], createdAt: 1 });
    await seedTag({ playbookId, name: "Not on this play", createdAt: 3 });
    const { token } = await createViewLink(owner, playbookId);

    await publish(owner, playbookId);

    const view = await callView(`/${token}/snapshot.json`);
    const { snapshot } = await view.json<ViewSnapshotResponse>();
    expect(snapshot?.items.map((item) => item.tags)).toEqual([
      [
        { name: "Trips", color: "blue" },
        { name: "3rd down", color: "red" },
      ],
    ]);
  });

  it("keeps the published tags when the tag is renamed or deleted afterwards", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const renamed = await seedTag({ playbookId, name: "Trips", color: "blue", playIds: [playId] });
    const deleted = await seedTag({
      playbookId,
      name: "Red zone",
      color: "red",
      playIds: [playId],
    });
    await publish(owner, playbookId);

    await callApi(`/tags/${renamed}`, { as: owner, method: "PATCH", body: { name: "Trips Rt" } });
    await callApi(`/tags/${deleted}`, { as: owner, method: "DELETE" });

    const response = await callApi(`/playbooks/${playbookId}/snapshot`, { as: owner });
    const { snapshot } = await response.json<SnapshotResponse>();
    expect(snapshot?.items[0]?.tags.map((tag) => tag.name).sort()).toEqual(["Red zone", "Trips"]);
  });

  it("deletes the images only the previous snapshot used and keeps the ones still published", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const kept = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 2 });
    const edited = await seedPlay({ playbookId, position: 1, title: "Smash", version: 5 });
    const deleted = crypto.randomUUID();
    const itemOf = (playId: string, version: number) => ({
      playId,
      title: "Play",
      notes: "",
      version,
      imageKey: imageKeyOf(playbookId, playId, version),
    });
    await seedSnapshot({
      playbookId,
      items: [itemOf(kept, 2), itemOf(edited, 4), itemOf(deleted, 1)],
    });

    const response = await publish(owner, playbookId);

    expect(response.status).toBe(201);
    const stored = await env.SNAPSHOTS.list({ prefix: `snapshots/${playbookId}/` });
    expect(stored.objects.map((object) => object.key).sort()).toEqual(
      [imageKeyOf(playbookId, kept, 2), imageKeyOf(playbookId, edited, 5)].sort(),
    );
  });

  it("deletes the card of a version with its image, and keeps the card of what is published", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 5 });
    await seedSnapshot({
      playbookId,
      items: [
        {
          playId,
          title: "Mesh",
          notes: "",
          version: 4,
          imageKey: imageKeyOf(playbookId, playId, 4),
        },
      ],
    });
    await uploadPlayCard(playbookId, playId, 4, PNG_BYTES, { as: owner });
    await uploadPlayCard(playbookId, playId, 5, PNG_BYTES, { as: owner });

    const response = await publish(owner, playbookId);

    expect(response.status).toBe(201);
    const stored = await env.SNAPSHOTS.list({ prefix: `snapshots/${playbookId}/` });
    expect(stored.objects.map((object) => object.key).sort()).toEqual(
      [imageKeyOf(playbookId, playId, 5), cardKeyOf(playbookId, playId, 5)].sort(),
    );
  });

  it("rejects an item whose image was never uploaded and keeps the previous snapshot", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await seedSnapshot({ playbookId, items: [] });

    const response = await callApi(`/playbooks/${playbookId}/snapshots`, {
      as: owner,
      method: "POST",
      body: {
        items: [
          {
            playId,
            title: "Mesh",
            notes: "",
            version: 1,
            imageKey: imageKeyOf(playbookId, playId, 1),
          },
        ],
      },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unknown_image_key" });
    expect(await readSnapshots(playbookId)).toEqual([[]]);
  });

  it.each([
    ["hidden", { hidden: true }],
    ["deleted", { deletedAt: Date.now() }],
  ])(
    "answers 409 for a play that was %s after its image was uploaded, and keeps the previous snapshot",
    async (_state, play) => {
      const owner = await signInUser("Owner");
      const playbookId = await seedPlaybook({ ownerId: owner.id });
      const playId = await seedPlay({ playbookId, position: 0, title: "Mesh", ...play });
      await env.SNAPSHOTS.put(imageKeyOf(playbookId, playId, 1), PNG_BYTES);
      await seedSnapshot({ playbookId, items: [] });

      const response = await callApi(`/playbooks/${playbookId}/snapshots`, {
        as: owner,
        method: "POST",
        body: {
          items: [
            {
              playId,
              title: "Mesh",
              notes: "",
              version: 1,
              imageKey: imageKeyOf(playbookId, playId, 1),
            },
          ],
        },
      });

      expect(response.status).toBe(409);
      expect(await response.json<ApiErrorResponse>()).toEqual({ error: "play_unavailable" });
      expect(await readSnapshots(playbookId)).toEqual([[]]);
    },
  );

  it("rejects a key that is not the one of this playbook's play and version", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    const otherPlayId = await seedPlay({ playbookId: otherPlaybookId, position: 0 });
    await uploadSnapshotImage(otherPlaybookId, otherPlayId, 1, PNG_BYTES, { as: owner });

    const response = await callApi(`/playbooks/${playbookId}/snapshots`, {
      as: owner,
      method: "POST",
      body: {
        items: [
          {
            playId,
            title: "Mesh",
            notes: "",
            version: 1,
            imageKey: imageKeyOf(otherPlaybookId, otherPlayId, 1),
          },
        ],
      },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_image_key" });
    expect(await readSnapshots(playbookId)).toEqual([]);
  });
});

describe("GET /api/playbooks/:id/snapshot", () => {
  it("answers null before the first publish", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedPlay({ playbookId, position: 0 });

    const response = await callApi(`/playbooks/${playbookId}/snapshot`, { as: owner });

    expect(response.status).toBe(200);
    expect(await response.json<SnapshotResponse>()).toEqual({
      snapshot: null,
      publishedBy: null,
    });
  });

  it("answers the published time, every item as the viewers see it, and who published, to an editor too", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 4 });
    await publish(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}/snapshot`, { as: editor });

    expect(await response.json<SnapshotResponse>()).toEqual({
      snapshot: {
        publishedAt: expect.any(Number),
        items: [{ playId, title: "Mesh", notes: "", version: 4, tags: [] }],
      },
      publishedBy: { name: "Owner", handle: owner.handle },
    });
  });

  it("reads a snapshot published before plays had tags as plays without tags", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    await seedSnapshot({
      playbookId,
      items: [
        {
          playId,
          title: "Mesh",
          notes: "",
          version: 1,
          imageKey: imageKeyOf(playbookId, playId, 1),
        },
      ],
    });

    const response = await callApi(`/playbooks/${playbookId}/snapshot`, { as: owner });

    expect(await response.json<SnapshotResponse>()).toEqual({
      snapshot: {
        publishedAt: expect.any(Number),
        items: [{ playId, title: "Mesh", notes: "", version: 1, tags: [] }],
      },
      publishedBy: null,
    });
  });
});

describe("GET /api/playbooks/:id/snapshot-images/:playId", () => {
  it("answers the published image of a play to a member of the playbook, to be kept for good", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0, version: 2 });
    await publish(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}/snapshot-images/${playId}?v=2`, {
      as: editor,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("answers 404 for a version that is not the published one", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, version: 2 });
    await publish(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}/snapshot-images/${playId}?v=1`, {
      as: owner,
    });

    expect(response.status).toBe(404);
  });

  it("answers 404 to a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    await publish(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}/snapshot-images/${playId}?v=1`, {
      as: stranger,
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});

describe("the published snapshot", () => {
  it("keeps what was published when the play is edited afterwards", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id, title: "Week 1" });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    const { token } = await createViewLink(owner, playbookId);
    await publish(owner, playbookId);
    await callApi(`/plays/${playId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 1, title: "Mesh Right", notes: "Changed after publishing" },
    });

    const view = await callView(`/${token}/snapshot.json`);

    expect(await view.json<ViewSnapshotResponse>()).toEqual({
      title: "Week 1",
      snapshot: {
        publishedAt: expect.any(Number),
        items: [{ playId, title: "Mesh", notes: "", version: 1, tags: [] }],
      },
    });
  });

  it("is behind the play once the play is edited, so the plan asks for its image again", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await publish(owner, playbookId);
    await callApi(`/plays/${playId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 1, notes: "Changed after publishing" },
    });

    const plan = await callApi(`/playbooks/${playbookId}/publish-plan`, { as: owner });

    const { plays } = await plan.json<PublishPlanResponse>();
    expect(plays.map(({ play, needsImage }) => [play.version, needsImage])).toEqual([[2, true]]);
  });
});

describe("GET /v/:token/img/:playId", () => {
  it("streams the image of a play in the snapshot as a private, cacheable PNG", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const { token } = await createViewLink(owner, playbookId);
    await publish(owner, playbookId);

    const response = await callView(`/${token}/img/${playId}?v=1`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("answers 404 for the version of an earlier publish, so its URL is never served a newer image", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const { token } = await createViewLink(owner, playbookId);
    await publish(owner, playbookId);
    await callApi(`/plays/${playId}`, { as: owner, method: "PATCH", body: { version: 1 } });
    await publish(owner, playbookId);

    const earlier = await callView(`/${token}/img/${playId}?v=1`);
    const current = await callView(`/${token}/img/${playId}?v=2`);
    const unversioned = await callView(`/${token}/img/${playId}`);

    expect([earlier.status, current.status, unversioned.status]).toEqual([404, 200, 404]);
  });

  it("answers 404 for a play that is not in the snapshot, even when its image exists", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const published = await seedPlay({ playbookId, position: 0 });
    const { token } = await createViewLink(owner, playbookId);
    await publish(owner, playbookId);
    const added = await seedPlay({ playbookId, position: 1 });
    await uploadSnapshotImage(playbookId, added, 1, PNG_BYTES, { as: owner });

    const response = await callView(`/${token}/img/${added}?v=1`);

    expect(response.status).toBe(404);
    expect((await callView(`/${token}/img/${published}?v=1`)).status).toBe(200);
  });

  it("answers 401 without the unlock cookie when the link has a password", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");
    await publish(owner, playbookId);

    const response = await callView(`/${token}/img/${playId}?v=1`);

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unauthorized" });
  });

  it("serves the image of a link that has a password to a request with the unlock cookie", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");
    await publish(owner, playbookId);
    const unlock = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "fourth-down" },
    });

    const response = await callView(`/${token}/img/${playId}?v=1`, {
      cookie: unlockCookieOf(unlock),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
  });

  it("answers 404 for the image once the link is revoked", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const { token } = await createViewLink(owner, playbookId);
    await publish(owner, playbookId);
    await callApi(`/playbooks/${playbookId}/view-link`, { as: owner, method: "DELETE" });

    const response = await callView(`/${token}/img/${playId}?v=1`);

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});
