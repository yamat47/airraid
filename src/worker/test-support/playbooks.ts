import { env } from "cloudflare:test";
import type { PlaybookResponse, StoredSnapshotItem } from "../../shared/api";
import type { AssignableRole, Role } from "../../shared/roles";
import type { TagColor } from "../../shared/tags";
import { callApi } from "./api";
import type { TestUser } from "./users";

type SeedPlaybookOptions = {
  readonly ownerId: string;
  readonly title?: string;
  /** Users who joined as editors. */
  readonly editorIds?: readonly string[];
  /** Users who are in the playbook as viewers. */
  readonly viewerIds?: readonly string[];
  /** Omitted, the playbook has no code, like one written before the column. */
  readonly code?: string;
};

type SeedInviteLinkOptions = {
  readonly playbookId: string;
  readonly revoked?: boolean;
  /** What a coach who joins through it becomes. */
  readonly role?: AssignableRole;
  /** When the link stops working. Omitted, it works for a day more. */
  readonly expiresAt?: number;
};

type SeedPlayOptions = {
  readonly playbookId: string;
  readonly position: number;
  readonly title?: string;
  readonly version?: number;
  readonly hidden?: boolean;
  /** When the play was deleted. Omitted, the play is in the playbook. */
  readonly deletedAt?: number;
};

// Writes the rows the way the API leaves them: the owner has a membership row like an editor.
export async function seedPlaybook({
  ownerId,
  title = "Untitled",
  editorIds = [],
  viewerIds = [],
  code,
}: SeedPlaybookOptions): Promise<string> {
  const id = crypto.randomUUID();
  const now = Date.now();
  const membership = (userId: string, role: Role) =>
    env.DB.prepare(
      "insert into memberships (playbook_id, user_id, role, created_at) values (?, ?, ?, ?)",
    ).bind(id, userId, role, now);

  await env.DB.batch([
    env.DB.prepare(
      "insert into playbooks (id, owner_id, title, created_at, updated_at, code) values (?, ?, ?, ?, ?, ?)",
    ).bind(id, ownerId, title, now, now, code ?? null),
    membership(ownerId, "owner"),
    ...editorIds.map((editorId) => membership(editorId, "editor")),
    ...viewerIds.map((viewerId) => membership(viewerId, "viewer")),
  ]);

  return id;
}

export async function seedPlay({
  playbookId,
  position,
  title = "Play",
  version = 1,
  hidden = false,
  deletedAt,
}: SeedPlayOptions): Promise<string> {
  const id = crypto.randomUUID();

  await env.DB.prepare(
    "insert into plays (id, playbook_id, position, title, notes, data, version, updated_at, hidden, deleted_at) values (?, ?, ?, ?, '', '{}', ?, ?, ?, ?)",
  )
    .bind(id, playbookId, position, title, version, Date.now(), hidden ? 1 : 0, deletedAt ?? null)
    .run();

  return id;
}

/** The playbook as the API answers it to that member. */
export async function readPlaybook(playbookId: string, as: TestUser): Promise<PlaybookResponse> {
  const response = await callApi(`/playbooks/${playbookId}`, { as });
  return response.json<PlaybookResponse>();
}

// A time long before any test runs, so that a write that moves the playbook's time is told apart
// from the seed, which writes "now".
export const LONG_AGO = 1_000;

export async function setUpdatedAt(playbookId: string, updatedAt: number): Promise<void> {
  await env.DB.prepare("update playbooks set updated_at = ? where id = ?")
    .bind(updatedAt, playbookId)
    .run();
}

/** Deletes the playbook as its owner would have at that time. */
export async function setDeletedAt(playbookId: string, deletedAt: number): Promise<void> {
  await env.DB.prepare("update playbooks set deleted_at = ? where id = ?")
    .bind(deletedAt, playbookId)
    .run();
}

export async function readUpdatedAt(playbookId: string): Promise<number | undefined> {
  const row = await env.DB.prepare("select updated_at from playbooks where id = ?")
    .bind(playbookId)
    .first<{ updated_at: number }>();
  return row?.updated_at;
}

type SeedTemplateOptions = {
  readonly playbookId: string;
  readonly title?: string;
  /** The diagram, as the JSON the row holds. */
  readonly data?: string;
  readonly version?: number;
  readonly createdAt?: number;
};

export async function seedTemplate({
  playbookId,
  title = "Template",
  data = "{}",
  version = 1,
  createdAt = Date.now(),
}: SeedTemplateOptions): Promise<string> {
  const id = crypto.randomUUID();

  await env.DB.prepare(
    "insert into play_templates (id, playbook_id, title, data, version, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(id, playbookId, title, data, version, createdAt, createdAt)
    .run();

  return id;
}

export async function seedInviteLink({
  playbookId,
  revoked = false,
  role = "editor",
  expiresAt = Date.now() + 24 * 60 * 60 * 1000,
}: SeedInviteLinkOptions): Promise<string> {
  const token = crypto.randomUUID();

  await env.DB.prepare(
    "insert into invite_links (id, playbook_id, token, role, expires_at, revoked_at) values (?, ?, ?, ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), playbookId, token, role, expiresAt, revoked ? Date.now() : null)
    .run();

  return token;
}

type SeedTagOptions = {
  readonly playbookId: string;
  readonly name: string;
  readonly color?: TagColor;
  /** The plays that carry the tag. */
  readonly playIds?: readonly string[];
  readonly createdAt?: number;
};

export async function seedTag({
  playbookId,
  name,
  color = "gray",
  playIds = [],
  createdAt = Date.now(),
}: SeedTagOptions): Promise<string> {
  const id = crypto.randomUUID();

  await env.DB.batch([
    env.DB.prepare(
      "insert into tags (id, playbook_id, name, color, created_at) values (?, ?, ?, ?, ?)",
    ).bind(id, playbookId, name, color, createdAt),
    ...playIds.map((playId) =>
      env.DB.prepare("insert into play_tags (play_id, tag_id) values (?, ?)").bind(playId, id),
    ),
  ]);

  return id;
}

// A PNG signature followed by three bytes that are no image: enough for the Worker, which checks
// the signature only, and for a test to recognise its own upload.
export const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

type SeedSnapshotOptions = {
  readonly playbookId: string;
  /** As stored: an item may lack `tags`, as the ones published before tags existed do. */
  readonly items: readonly StoredSnapshotItem[];
};

// Writes a snapshot row and the image behind every item, as a publish would have left them.
export async function seedSnapshot({ playbookId, items }: SeedSnapshotOptions): Promise<void> {
  await Promise.all(
    items.map((item) =>
      env.SNAPSHOTS.put(item.imageKey, PNG_BYTES, { httpMetadata: { contentType: "image/png" } }),
    ),
  );
  await env.DB.prepare(
    "insert into snapshots (id, playbook_id, published_at, items) values (?, ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), playbookId, Date.now(), JSON.stringify(items))
    .run();
}

/** The key the Worker gives the image of a play at a version. */
export function imageKeyOf(playbookId: string, playId: string, version: number): string {
  return `snapshots/${playbookId}/${playId}/${version}.png`;
}
