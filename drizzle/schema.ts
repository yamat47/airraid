import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { ADMIN_ACTIONS } from "../src/shared/admin";
import type { StoredPlayData, StoredSnapshotItem } from "../src/shared/api";
import { EVENT_ACTIONS, type StoredEventSubject } from "../src/shared/events";
import { ROLES } from "../src/shared/roles";
import { TAG_COLORS } from "../src/shared/tags";

// Better Auth's tables, as its Drizzle generator writes them for sqlite (better-auth 1.7). The property
// names are the field names Better Auth reads through its adapter, so they stay as generated; the column
// names are snake_case like the rest of the schema. Only Google sign-in is enabled, so `account.password`
// stays empty, and `verification` holds only the OAuth state of a sign-in that is under way.
// `user.handle` is AirRaid's own column, which Better Auth knows as an additional field (src/worker/auth.ts).
const unixMillis = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
  image: text("image"),
  // The user ID a user chooses after the first sign-in ("Accounts" in docs/design.md). Null until
  // then: Better Auth creates the row at the Google callback, before anything was chosen.
  handle: text("handle").unique(),
  // When the operator suspended the account ("Suspension" in docs/design.md). The session carries
  // it, so every request of a suspended account is refused without another query.
  suspendedAt: integer("suspended_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(unixMillis).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(unixMillis)
    .$onUpdate(() => new Date())
    .notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(unixMillis).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(unixMillis).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(unixMillis).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(unixMillis)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// AirRaid's own tables ("Data" in docs/design.md). Ids are UUIDs the Worker generates, and timestamps
// are Unix milliseconds, so a row goes to the API as it is read.

// That a user agreed to the terms of use and the privacy policy, and to which version of them
// (`TERMS_VERSION` in src/shared/terms.ts): one row per version, written once and never changed,
// so the agreement to an earlier version is still on record after the next one. The rows go with
// the user.
export const termsAgreements = sqliteTable(
  "terms_agreements",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    agreedAt: integer("agreed_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.version] })],
);

export const playbooks = sqliteTable("playbooks", {
  id: text("id").primaryKey(),
  // No cascade, unlike every other reference: a playbook disappears only when its owner deletes it
  // (PRD 4), so deleting a user who still owns one is refused.
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id),
  title: text("title").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  // When the owner deleted the playbook. It stays for DELETED_PLAYBOOK_RETENTION_MS, to be
  // restored, and reads as gone to everybody but its owner meanwhile ("Deleted playbooks" in
  // docs/design.md).
  deletedAt: integer("deleted_at"),
  // When the operator suspended the playbook. Its members read it and change nothing, and its
  // links read as gone, until the operator lifts it ("Suspension" in docs/design.md).
  suspendedAt: integer("suspended_at"),
  // Six letters a user can read out, and the name the operator knows the playbook by, who is
  // never shown its title ("The operator's pages" in docs/design.md). Nullable, because SQLite
  // adds no NOT NULL column to a table that has rows: a row written without one gets its code
  // from the scheduled handler.
  code: text("code").unique(),
});

export const plays = sqliteTable(
  "plays",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    notes: text("notes").notNull(),
    data: text("data", { mode: "json" }).$type<StoredPlayData>().notNull(),
    version: integer("version").notNull(),
    updatedAt: integer("updated_at").notNull(),
    // Who made the play or saved it last. Null for a play from before this was kept, and once
    // that user deleted their account.
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    // Left out of the published snapshot while set, and so of the view page and the PDF.
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    // When the play was deleted. A deleted play stays for DELETED_PLAY_RETENTION_MS, to be
    // restored, and is removed after that ("Deleted plays" in docs/design.md).
    deletedAt: integer("deleted_at"),
  },
  (table) => [index("plays_playbook_id_idx").on(table.playbookId)],
);

// The templates of a playbook ("Templates" in docs/design.md): a diagram a new play starts from, as
// a copy. A template is not a play: it has no place in the order, no notes and no tags, and it is
// never published. It has a table of its own so that no route that lists, orders, or publishes
// the plays has to leave it out.
export const playTemplates = sqliteTable(
  "play_templates",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    data: text("data", { mode: "json" }).$type<StoredPlayData>().notNull(),
    version: integer("version").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("play_templates_playbook_id_idx").on(table.playbookId)],
);

// The tags of a playbook, which its members share, and which play carries which tag. A name is
// taken once per playbook, whatever its case: "Trips" and "trips" would be one tag to a user who
// reads them, so the index is on the lowercased name (SQLite lowercases ASCII letters only). Both
// tables go with the playbook, and a tag's rows in play_tags go with the tag or with the play.
export const tags = sqliteTable(
  "tags",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color", { enum: TAG_COLORS }).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("tags_playbook_id_name_unique").on(table.playbookId, sql`lower(${table.name})`),
  ],
);

export const playTags = sqliteTable(
  "play_tags",
  {
    playId: text("play_id")
      .notNull()
      .references(() => plays.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.playId, table.tagId] }),
    index("play_tags_tag_id_idx").on(table.tagId),
  ],
);

export const memberships = sqliteTable(
  "memberships",
  {
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ROLES }).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.playbookId, table.userId] }),
    index("memberships_user_id_idx").on(table.userId),
  ],
);

// A playbook has at most one invite link and one view link that are not revoked. The partial
// unique indexes keep that rule against two creates at once, which a lookup before the insert
// cannot; the routes that create a link rely on them (ON CONFLICT).
export const inviteLinks = sqliteTable(
  "invite_links",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    // When the link stops working by itself (INVITE_LINK_LIFETIME_MS after it was made). Null only
    // on a link that was revoked before links expired, and read as expired.
    expiresAt: integer("expires_at"),
    revokedAt: integer("revoked_at"),
  },
  (table) => [
    uniqueIndex("invite_links_active_playbook_id_unique")
      .on(table.playbookId)
      .where(sql`${table.revokedAt} is null`),
  ],
);

export const viewLinks = sqliteTable(
  "view_links",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    passwordHash: text("password_hash"),
    revokedAt: integer("revoked_at"),
  },
  (table) => [
    uniqueIndex("view_links_active_playbook_id_unique")
      .on(table.playbookId)
      .where(sql`${table.revokedAt} is null`),
  ],
);

// The link of one play, open to anyone ("Play links" in docs/design.md). A play has at most one
// that is not revoked, by the same partial unique index as the two links of a playbook. The row
// goes with the play and with the playbook.
export const playLinks = sqliteTable(
  "play_links",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    playId: text("play_id")
      .notNull()
      .references(() => plays.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at").notNull(),
    revokedAt: integer("revoked_at"),
  },
  (table) => [
    uniqueIndex("play_links_active_play_id_unique")
      .on(table.playId)
      .where(sql`${table.revokedAt} is null`),
    index("play_links_playbook_id_idx").on(table.playbookId),
  ],
);

export const snapshots = sqliteTable(
  "snapshots",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    publishedAt: integer("published_at").notNull(),
    // Who published. Null for a snapshot from before this was kept, and once that user deleted
    // their account.
    publishedBy: text("published_by").references(() => user.id, { onDelete: "set null" }),
    items: text("items", { mode: "json" }).$type<readonly StoredSnapshotItem[]>().notNull(),
  },
  (table) => [index("snapshots_playbook_id_idx").on(table.playbookId)],
);

// The record of a playbook ("The record of a playbook" in docs/design.md): one row per thing that
// was done to it, written once and never changed. It goes with the playbook, and the scheduled
// handler removes a row after EVENT_RETENTION_MS. The actor is null once that user deleted their
// account.
export const playbookEvents = sqliteTable(
  "playbook_events",
  {
    id: text("id").primaryKey(),
    playbookId: text("playbook_id")
      .notNull()
      .references(() => playbooks.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action", { enum: EVENT_ACTIONS }).notNull(),
    subject: text("subject", { mode: "json" }).$type<StoredEventSubject>().notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("playbook_events_playbook_id_created_at_idx").on(table.playbookId, table.createdAt),
  ],
);

// Failed password attempts per view link token ("The view page" in docs/design.md). One row per token:
// the count inside the current window and when the window started. Rows of revoked tokens stay;
// they are a few bytes and nothing reads them again. The operator's passphrase is counted here
// too, under "operator:<user id>", which no token can be: a token has no colon.
export const unlockAttempts = sqliteTable("unlock_attempts", {
  token: text("token").primaryKey(),
  count: integer("count").notNull(),
  windowStartedAt: integer("window_started_at").notNull(),
});

// What the operator did, and why ("The operator's pages" in docs/design.md). The ids are not
// foreign keys: a line outlives the account or the playbook it is about, and the operator's own
// account. `account_id` is the account the action was about, `playbook_id` the playbook, and
// `playbook_code` the code it had, which is how a deleted playbook is still named. No name, email
// address, or title is copied here, so a deletion leaves none behind.
export const operatorActions = sqliteTable(
  "operator_actions",
  {
    id: text("id").primaryKey(),
    createdAt: integer("created_at").notNull(),
    operatorId: text("operator_id").notNull(),
    action: text("action", { enum: ADMIN_ACTIONS }).notNull(),
    accountId: text("account_id"),
    playbookId: text("playbook_id"),
    playbookCode: text("playbook_code"),
    reason: text("reason").notNull(),
  },
  (table) => [
    index("operator_actions_created_at_idx").on(table.createdAt),
    index("operator_actions_account_id_idx").on(table.accountId),
    index("operator_actions_playbook_id_idx").on(table.playbookId),
  ],
);
