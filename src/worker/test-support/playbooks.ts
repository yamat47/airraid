import { env } from "cloudflare:test";
import type { Role } from "../../shared/roles";

type SeedPlaybookOptions = {
  readonly ownerId: string;
  readonly title?: string;
  /** Users who joined as editors. */
  readonly editorIds?: readonly string[];
};

type SeedInviteLinkOptions = {
  readonly playbookId: string;
  readonly revoked?: boolean;
};

type SeedPlayOptions = {
  readonly playbookId: string;
  readonly position: number;
  readonly title?: string;
  readonly version?: number;
};

// Writes the rows the way the API leaves them: the owner has a membership row like an editor.
export async function seedPlaybook({
  ownerId,
  title = "Untitled",
  editorIds = [],
}: SeedPlaybookOptions): Promise<string> {
  const id = crypto.randomUUID();
  const now = Date.now();
  const membership = (userId: string, role: Role) =>
    env.DB.prepare(
      "insert into memberships (playbook_id, user_id, role, created_at) values (?, ?, ?, ?)",
    ).bind(id, userId, role, now);

  await env.DB.batch([
    env.DB.prepare(
      "insert into playbooks (id, owner_id, title, created_at, updated_at) values (?, ?, ?, ?, ?)",
    ).bind(id, ownerId, title, now, now),
    membership(ownerId, "owner"),
    ...editorIds.map((editorId) => membership(editorId, "editor")),
  ]);

  return id;
}

export async function seedPlay({
  playbookId,
  position,
  title = "Play",
  version = 1,
}: SeedPlayOptions): Promise<string> {
  const id = crypto.randomUUID();

  await env.DB.prepare(
    "insert into plays (id, playbook_id, position, title, notes, data, version, updated_at) values (?, ?, ?, ?, '', '{}', ?, ?)",
  )
    .bind(id, playbookId, position, title, version, Date.now())
    .run();

  return id;
}

export async function seedInviteLink({
  playbookId,
  revoked = false,
}: SeedInviteLinkOptions): Promise<string> {
  const token = crypto.randomUUID();

  await env.DB.prepare(
    "insert into invite_links (id, playbook_id, token, revoked_at) values (?, ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), playbookId, token, revoked ? Date.now() : null)
    .run();

  return token;
}
