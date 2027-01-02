// The JSON API under /api and the answers of the view routes under /v, shared by the Worker that
// serves them and the pages that call them: the request schemas, which the Worker parses at the
// boundary, and the response shapes, which the pages read.

import { z } from "zod";
import type { EventAction, PastRole } from "./events";
import type { Role } from "./roles";
import { TAG_COLORS, type TagColor } from "./tags";

export type HealthResponse = {
  readonly status: "ok";
};

// Every code an error answer carries, with its status in "API" of docs/design.md. The Worker can
// throw no other, and a page that compares against one is checked against this list.
export const API_ERROR_CODES = [
  "unauthorized",
  "forbidden",
  "profile_required",
  "not_found",
  "invalid_json",
  "invalid_body",
  "play_ids_mismatch",
  "playbooks_changed",
  "owner_not_removable",
  "already_member",
  "unknown_handle",
  "account_suspended",
  "playbook_suspended",
  "invalid_version",
  "invalid_image_key",
  "unknown_image_key",
  "unsupported_media_type",
  "payload_too_large",
  "version_conflict",
  "play_unavailable",
  "handle_taken",
  "handle_not_changeable",
  "terms_changed",
  "tag_name_taken",
  "unknown_tag",
  "wrong_password",
  "too_many_attempts",
  "internal_error",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return (API_ERROR_CODES as readonly unknown[]).includes(value);
}

// Every error answer has this shape; `error` is a stable code, not a sentence.
export type ApiErrorResponse = {
  readonly error: ApiErrorCode;
};

export const USER_NAME_MAX_LENGTH = 100;

// `handle` is the user ID, of the shape the IDs of GET /api/me/handle-suggestions have. It comes
// with the name from a user who has none yet, and is left out afterwards: a user ID is chosen once.
export const UpdateProfileRequest = z.object({
  handle: z.string().optional(),
  name: z.string().trim().min(1).max(USER_NAME_MAX_LENGTH),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequest>;

// The user IDs a user without one can choose from, none of them held by another user.
export type HandleSuggestionsResponse = {
  readonly handles: readonly string[];
};

// The version of the terms and the privacy policy the page showed the user, who ticked the box
// under it. The Worker records the agreement only to the version it serves (`TERMS_VERSION`).
export const AgreeToTermsRequest = z.object({
  version: z.string(),
});
export type AgreeToTermsRequest = z.infer<typeof AgreeToTermsRequest>;

/**
 * Whether the user agreed to the terms and the privacy policy: to the version in force
 * (`current`), only to one before it (`earlier`), or to none (`none`), as an account from before
 * the agreement was asked for.
 */
export type TermsAgreement = "current" | "earlier" | "none";

// The signed-in user as only they see it. `handle` is null until they have chosen one, right after
// the first sign-in. `email` and `providers` say how they sign in and are shown to nobody else.
export type Profile = {
  readonly id: string;
  readonly handle: string | null;
  readonly name: string;
  readonly email: string;
  readonly providers: readonly string[];
  readonly termsAgreement: TermsAgreement;
};

export type ProfileResponse = {
  readonly profile: Profile;
};

// The playbooks the caller owns, which go with their account, each with the other members in it,
// who lose it too.
export type OwnedPlaybook = {
  readonly id: string;
  readonly title: string;
  readonly members: readonly Pick<Member, "userId" | "name" | "handle">[];
};

export type OwnedPlaybooksResponse = {
  readonly playbooks: readonly OwnedPlaybook[];
};

const UserId = z.string().min(1);

// Every playbook the caller owns, with the members they were shown in it. The list has to be
// complete, so that nothing is deleted, and no member loses a playbook, without the caller having
// seen it.
export const DeleteAccountRequest = z.object({
  playbooks: z.array(z.object({ id: z.uuid(), memberIds: z.array(UserId) })),
});
export type DeleteAccountRequest = z.infer<typeof DeleteAccountRequest>;

export const TransferPlaybookRequest = z.object({ userId: UserId });

export type TransferPlaybookRequest = z.infer<typeof TransferPlaybookRequest>;

export const PLAYBOOK_TITLE_MAX_LENGTH = 200;
export const PLAY_TITLE_MAX_LENGTH = 200;
export const PLAY_NOTES_MAX_LENGTH = 10_000;
// The length of the JSON text. A D1 row holds 2,000,000 bytes, and a play the library emits is a few kilobytes.
export const PLAY_DATA_MAX_LENGTH = 500_000;

/** The title a copy gets, cut so that it fits where the original's does. */
export function copyTitleOf(title: string, maxLength: number): string {
  const suffix = " (copy)";
  return `${title.slice(0, maxLength - suffix.length)}${suffix}`;
}

const PlaybookTitle = z.string().trim().min(1).max(PLAYBOOK_TITLE_MAX_LENGTH);
const PlayTitle = z.string().trim().min(1).max(PLAY_TITLE_MAX_LENGTH);
const PlayNotes = z.string().max(PLAY_NOTES_MAX_LENGTH);

// The PlayData the library emitted. Only the library knows its shape and validates it on load
// (restorePlayData), so the API accepts any JSON value that fits the row and stores it as is. The type
// is `unknown` rather than the schema's JSON type: that type has an index signature, which the
// library's PlayData interface does not satisfy, and the only reader of the value is the library.
export type StoredPlayData = unknown;
// `null` is JSON too, but the column is NOT NULL and Drizzle stores a null value as SQL NULL.
export const StoredPlayData: z.ZodType<StoredPlayData> = z
  .json()
  .refine((data) => data !== null && JSON.stringify(data).length <= PLAY_DATA_MAX_LENGTH);

// A play carries a handful of tags; the cap only keeps a request from naming thousands.
export const PLAY_TAGS_MAX = 20;
const PlayTagIds = z
  .array(z.uuid())
  .max(PLAY_TAGS_MAX)
  .refine((tagIds) => new Set(tagIds).size === tagIds.length);

// `CreatePlaybookRequest` is declared under the tags, which a playbook can be created with.

export const RenamePlaybookRequest = z.object({ title: PlaybookTitle });
export type RenamePlaybookRequest = z.infer<typeof RenamePlaybookRequest>;

// `hidden` and `tagIds` are what a copy of a play starts with. A new play has neither, so the type
// is the one a page sends, where a field with a default can be left out.
export const CreatePlayRequest = z.object({
  title: PlayTitle,
  notes: PlayNotes.default(""),
  data: StoredPlayData,
  hidden: z.boolean().default(false),
  tagIds: PlayTagIds.default([]),
});
export type CreatePlayRequest = z.input<typeof CreatePlayRequest>;

// `version` is the version the client last saw. The Worker applies the change only when the row still
// has it ("Editing" in docs/design.md) and answers 409 with the current row otherwise.
export const PatchPlayRequest = z.object({
  version: z.int().positive(),
  title: PlayTitle.optional(),
  notes: PlayNotes.optional(),
  data: StoredPlayData.optional(),
});
export type PatchPlayRequest = z.infer<typeof PatchPlayRequest>;

// A template is a title and a diagram: what a new play starts from ("Templates" in docs/design.md).
export const CreateTemplateRequest = z.object({ title: PlayTitle, data: StoredPlayData });
export type CreateTemplateRequest = z.infer<typeof CreateTemplateRequest>;

// Saved like a play: `version` is the version the client last saw, and a miss answers 409.
export const PatchTemplateRequest = z.object({
  version: z.int().positive(),
  title: PlayTitle.optional(),
  data: StoredPlayData.optional(),
});
export type PatchTemplateRequest = z.infer<typeof PatchTemplateRequest>;

// The version of a play as a query parameter carries it. Number() would also read "1e0", "0x1",
// and " 1" as 1, and each would then be one more address for the same image.
export const PlayVersionText = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number);

export const TAG_NAME_MAX_LENGTH = 30;

const TagName = z.string().trim().min(1).max(TAG_NAME_MAX_LENGTH);
const TagColorName = z.enum(TAG_COLORS);

export const CreateTagRequest = z.object({ name: TagName, color: TagColorName });
export type CreateTagRequest = z.infer<typeof CreateTagRequest>;

// A playbook starts with a handful of each; the caps only keep a request from carrying thousands.
export const STARTING_TEMPLATES_MAX = 20;
export const STARTING_TAGS_MAX = 20;
export const STARTING_PLAYS_MAX = 50;

// A play a playbook is created with. Its tags have no ids yet, so it names them as `tags` of the
// same request spells them.
const StartingPlay = z.object({
  title: PlayTitle,
  notes: PlayNotes.default(""),
  data: StoredPlayData,
  hidden: z.boolean().default(false),
  tags: z
    .array(TagName)
    .max(PLAY_TAGS_MAX)
    .refine((names) => new Set(names).size === names.length)
    .default([]),
});

// A tag name as the unique index compares it: SQLite lowercases ASCII letters only.
const tagNameKey = (name: string) => name.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

// What a playbook holds from the start goes with the request that creates it, and is written with
// it or not at all: the templates, the tags, and the plays, each in the order they are listed in.
// The page has them, since the Worker has no notion of a diagram. A new playbook takes the
// templates, and the sample playbook all three ("The editor page" in docs/design.md).
export const CreatePlaybookRequest = z
  .object({
    title: PlaybookTitle,
    templates: z.array(CreateTemplateRequest).max(STARTING_TEMPLATES_MAX).default([]),
    tags: z.array(CreateTagRequest).max(STARTING_TAGS_MAX).default([]),
    plays: z.array(StartingPlay).max(STARTING_PLAYS_MAX).default([]),
  })
  .refine(({ tags, plays }) => {
    const names = new Set(tags.map(({ name }) => name));
    const isEachNameTakenOnce =
      new Set(tags.map(({ name }) => tagNameKey(name))).size === tags.length;
    return isEachNameTakenOnce && plays.every((play) => play.tags.every((name) => names.has(name)));
  });
// The type a page sends, where a field with a default can be left out.
export type CreatePlaybookRequest = z.input<typeof CreatePlaybookRequest>;

// A new name, a new color, or both.
export const UpdateTagRequest = z
  .object({ name: TagName.optional(), color: TagColorName.optional() })
  .refine((body) => body.name !== undefined || body.color !== undefined);
export type UpdateTagRequest = z.infer<typeof UpdateTagRequest>;

// Every tag the play carries from now on; one that is left out is taken off it.
export const SetPlayTagsRequest = z.object({ tagIds: PlayTagIds });
export type SetPlayTagsRequest = z.infer<typeof SetPlayTagsRequest>;

// Whether the play is left out of what is published.
export const SetPlayHiddenRequest = z.object({ hidden: z.boolean() });
export type SetPlayHiddenRequest = z.infer<typeof SetPlayHiddenRequest>;

// How long a deleted play can still be restored. After it the play is removed for good.
export const DELETED_PLAY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// Every play of the playbook that is not deleted, in the new order.
export const ReorderPlaysRequest = z.object({ playIds: z.array(z.uuid()).min(1) });
export type ReorderPlaysRequest = z.infer<typeof ReorderPlaysRequest>;

export type Playbook = {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  /** When the playbook was deleted; null for one that is in use, which is all a route but the list of deleted ones answers. */
  readonly deletedAt: number | null;
  /** When the operator suspended the playbook; null for one that is not. Its members read a suspended playbook and change nothing. */
  readonly suspendedAt: number | null;
  /**
   * Six letters that name the playbook to the operator, who is not shown its title. Null for at
   * most a day, on a playbook that was created while a deploy was under way.
   */
  readonly code: string | null;
};

export type Play = {
  readonly id: string;
  readonly playbookId: string;
  readonly position: number;
  readonly title: string;
  readonly notes: string;
  readonly data: StoredPlayData;
  readonly version: number;
  readonly updatedAt: number;
  /** The id of the user who made the play or saved it last, where that is known. */
  readonly updatedBy: string | null;
  /** Left out of the published snapshot, and so of the view page and the PDF. */
  readonly hidden: boolean;
  /** When the play was deleted; null for a play that is in the playbook. */
  readonly deletedAt: number | null;
};

// A deleted play as the list of deleted plays shows it: enough to recognize it and to tell how
// long it can still be restored.
export type DeletedPlay = {
  readonly id: string;
  readonly title: string;
  readonly deletedAt: number;
};

// A template of a playbook: a diagram under a title, which a new play takes a copy of. It is not
// published and is no play of the playbook.
export type PlayTemplate = {
  readonly id: string;
  readonly playbookId: string;
  readonly title: string;
  readonly data: StoredPlayData;
  readonly version: number;
  readonly createdAt: number;
  readonly updatedAt: number;
};

export type TemplateResponse = {
  readonly template: PlayTemplate;
};

export type TemplateConflictResponse = {
  readonly error: "version_conflict";
  readonly template: PlayTemplate;
};

// A tag of a playbook: a name and one of TAG_COLORS, shared by the members of the playbook.
export type Tag = {
  readonly id: string;
  readonly playbookId: string;
  readonly name: string;
  readonly color: TagColor;
  readonly createdAt: number;
};

export type TagResponse = {
  readonly tag: Tag;
};

export type PlayTagsResponse = {
  readonly tagIds: readonly string[];
};

// A playbook as the list shows it: enough to tell one from another and whose it is. What else there
// is to know of a playbook is read inside it.
export type PlaybookListItem = Playbook & {
  readonly role: Role;
  /** The owner as the other members see them: the name and the user ID, never the email. */
  readonly owner: { readonly name: string; readonly handle: string | null };
  /** The plays that are in the playbook, the hidden ones too. Deleted plays are not counted. */
  readonly playCount: number;
  /** When the version the viewers read was published; null while there is none. */
  readonly publishedAt: number | null;
};

// How long a deleted playbook can still be restored. After it the playbook is removed for good.
export const DELETED_PLAYBOOK_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// A deleted playbook as its owner's list shows it: enough to recognize it and to tell how long it
// can still be restored.
export type DeletedPlaybook = {
  readonly id: string;
  readonly title: string;
  readonly deletedAt: number;
};

export type PlaybookListResponse = {
  readonly playbooks: readonly PlaybookListItem[];
  /** The playbooks the caller owns and deleted within DELETED_PLAYBOOK_RETENTION_MS, the last deleted first. */
  readonly deletedPlaybooks: readonly DeletedPlaybook[];
};

// The playbook as the editor works on it.
export type PlaybookResponse = {
  readonly playbook: Playbook;
  readonly role: Role;
  /** The plays in the playbook, in position order. Deleted plays are not among them. */
  readonly plays: readonly Play[];
  /** The plays deleted within DELETED_PLAY_RETENTION_MS, the last deleted first. */
  readonly deletedPlays: readonly DeletedPlay[];
  /** The playbook's tags, in the order they were made. */
  readonly tags: readonly Tag[];
  /** The tags each play carries, by play id, in the order of `tags`. A play without tags has no entry. */
  readonly playTagIds: Readonly<Record<string, readonly string[]>>;
  /** The playbook's templates, in the order they were made. */
  readonly templates: readonly PlayTemplate[];
  /** The users the plays name as the one who saved them last, by user id. */
  readonly people: Readonly<Record<string, Person>>;
};

export type RenamePlaybookResponse = {
  readonly playbook: Playbook;
};

export type RestorePlaybookResponse = {
  readonly playbook: Playbook;
};

export type DuplicatePlaybookResponse = {
  readonly playbook: Playbook;
};

export type PlayResponse = {
  readonly play: Play;
};

export type PlaysResponse = {
  readonly plays: readonly Play[];
};

export type PlayConflictResponse = {
  readonly error: "version_conflict";
  readonly play: Play;
};

// A user as the others see them: the name and the user ID they chose, never the email.
export type Person = {
  readonly name: string;
  readonly handle: string | null;
};

// A member as the other members see them: the name and the user ID they chose, never the email.
// `handle` is null for a member from before user IDs who has not signed in since to choose one.
export type Member = {
  readonly userId: string;
  readonly name: string;
  readonly handle: string | null;
  readonly role: Role;
  readonly joinedAt: number;
};

export type MembersResponse = {
  readonly members: readonly Member[];
};

// How long an invite link works. A link that was sent to a staff is used within days; one that
// is found months later in a chat should not let anybody in.
export const INVITE_LINK_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

// The page builds the URL (/join/<token>) from the token, so the Worker does not need to know its origin.
export type InviteLink = {
  readonly token: string;
  readonly expiresAt: number;
};

// What the page behind an invite link shows before the caller joins: which playbook and whose.
// Whoever joins becomes an editor. `membership` is the role the caller already has in it, if any.
export type InvitationResponse = {
  readonly playbook: Pick<Playbook, "id" | "title">;
  readonly owner: { readonly name: string; readonly handle: string | null };
  readonly membership: Role | null;
};

export type InviteLinkResponse = {
  readonly inviteLink: InviteLink | null;
};

export type JoinResponse = {
  readonly playbookId: string;
  readonly role: Role;
};

// A view link as the owner sees it: the token, from which the page builds /v/<token>, and whether a
// password guards it. The password itself never comes back.
export type ViewLink = {
  readonly token: string;
  readonly hasPassword: boolean;
};

export type ViewLinkResponse = {
  readonly viewLink: ViewLink | null;
};

export const VIEW_PASSWORD_MIN_LENGTH = 4;
export const VIEW_PASSWORD_MAX_LENGTH = 100;
const ViewPassword = z.string().min(VIEW_PASSWORD_MIN_LENGTH).max(VIEW_PASSWORD_MAX_LENGTH);

export const CreateViewLinkRequest = z.object({ password: ViewPassword.optional() });
export type CreateViewLinkRequest = z.infer<typeof CreateViewLinkRequest>;

// `null` clears the password.
export const UpdateViewLinkRequest = z.object({ password: ViewPassword.nullable() });
export type UpdateViewLinkRequest = z.infer<typeof UpdateViewLinkRequest>;

// The link of one play as the owner sees it: the token, from which the page builds /p/<token>.
export type PlayLink = {
  readonly playId: string;
  readonly token: string;
};

export type PlayLinkResponse = {
  readonly playLink: PlayLink;
};

export type PlayLinksResponse = {
  readonly playLinks: readonly PlayLink[];
};

// The card of a play link, the picture a chat or a timeline draws for it, is a PNG of this size.
export const PLAY_CARD_WIDTH = 1200;
export const PLAY_CARD_HEIGHT = 630;

// A tag as a snapshot holds it: the name and the color at publish time, not a reference to the
// row, so renaming or deleting the tag afterwards does not change what viewers see.
export const PublishedTag = z.object({ name: TagName, color: TagColorName });
export type PublishedTag = z.infer<typeof PublishedTag>;

// One entry of snapshots.items: a copy of the play at publish time, not a reference to the row
// ("Data" in docs/design.md). `version` is the play's version the image was rendered from; the
// publish plan compares it with the row to decide whether the image is rendered again.
export const SnapshotItem = z.object({
  // A UUID like every id the Worker makes. Anything longer would only fail later, as an R2 key
  playId: z.uuid(),
  title: PlayTitle,
  notes: PlayNotes,
  version: z.int().positive(),
  imageKey: z.string().min(1),
  tags: z.array(PublishedTag).max(PLAY_TAGS_MAX).default([]),
});
export type SnapshotItem = z.infer<typeof SnapshotItem>;
// An item as a row of `snapshots` can hold it: the snapshots published before plays had tags
// carry none, and the Worker reads those as an empty list (findCurrentSnapshot).
export type StoredSnapshotItem = z.input<typeof SnapshotItem>;

export const SNAPSHOT_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

export const CreateSnapshotRequest = z.object({
  items: z
    .array(SnapshotItem)
    .refine((items) => new Set(items.map((item) => item.playId)).size === items.length),
});
export type CreateSnapshotRequest = z.infer<typeof CreateSnapshotRequest>;

// What publishing needs per play: the row to render, the key its image has or will have, and
// whether the image must be rendered (no snapshot item for the play, or its version differs).
export type PublishPlanPlay = {
  readonly play: Play;
  readonly imageKey: string;
  readonly needsImage: boolean;
  /** The tags the play carries now, which the snapshot item takes as they are. */
  readonly tags: readonly PublishedTag[];
  /** The play has a play link, so a new image of it needs a new card too. */
  readonly hasPlayLink: boolean;
};

export type PublishPlanResponse = {
  readonly plays: readonly PublishPlanPlay[];
};

export type SnapshotImageResponse = {
  readonly imageKey: string;
};

// A published play as a page reads it. The key of its image stays on the Worker: a page loads the
// image by play id and version, and the version changes when the play is published again, so a
// cached image is never the one of an earlier publish.
export type PublishedItem = Readonly<Omit<SnapshotItem, "imageKey">>;

// What is published of a playbook: the plays as they were at that moment, in order.
export type PublishedSnapshot = {
  readonly publishedAt: number;
  readonly items: readonly PublishedItem[];
};

// The published version as a member of the playbook reads it, at /api/playbooks/<id>/snapshot: what
// the viewers see, shown in View, and what the "Unpublished changes" rule compares the plays with.
export type SnapshotResponse = {
  readonly snapshot: PublishedSnapshot | null;
  /** The user who published it, where that is known. The viewers are not told. */
  readonly publishedBy: Person | null;
};

// One line of the record of a playbook, as its owner reads it. A user who deleted their account
// since is null.
export type PlaybookEvent = {
  readonly id: string;
  readonly action: EventAction;
  readonly at: number;
  readonly actor: Person | null;
  /** The title the play, the template, or the playbook had at that moment. */
  readonly title?: string;
  /** The user the event is about, where that is not the actor. */
  readonly member?: Person | null;
  /** The role a member or an invite link was given, in an event from when a member could be a viewer. */
  readonly role?: PastRole;
  /** How many plays were published. */
  readonly playCount?: number;
};

export type PlaybookEventsResponse = {
  /** The newest first. */
  readonly events: readonly PlaybookEvent[];
  /** What to send as `before` for the events before these; null when there are none. */
  readonly earlier: number | null;
};

// The password a viewer types. The limits above are for setting one; here a length outside them is
// just a wrong password. The cap is only on what a route without a session hashes: past it the
// request is refused as invalid, without counting as an attempt.
export const UNLOCK_PASSWORD_MAX_LENGTH = 1000;
export const UnlockViewRequest = z.object({
  password: z.string().max(UNLOCK_PASSWORD_MAX_LENGTH),
});
export type UnlockViewRequest = z.infer<typeof UnlockViewRequest>;

// What the view page reads at /v/<token>/snapshot.json: the published version, and the title,
// which is the playbook's own and not part of a snapshot.
export type ViewSnapshotResponse = {
  readonly title: string;
  readonly snapshot: PublishedSnapshot | null;
};

// What the page of a play link reads at /p/<token>/play.json: the play as it is published, and
// nothing of the playbook it is in. The diagram is loaded by the token and this version.
export type PublicPlayResponse = Pick<PublishedItem, "title" | "notes" | "tags" | "version">;
