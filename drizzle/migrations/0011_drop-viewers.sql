-- A member could be a viewer, who signed in and read what was published and nothing else. Now
-- everyone who is in a playbook edits it, and reading is by the view link. A viewer was never given
-- the draft, so their membership ends here instead of becoming an editor's, and an invite link that
-- made viewers is revoked instead of making editors of whoever still holds it.
UPDATE `invite_links` SET `revoked_at` = unixepoch() * 1000 WHERE `role` = 'viewer' AND `revoked_at` IS NULL;--> statement-breakpoint
DELETE FROM `memberships` WHERE `role` = 'viewer';--> statement-breakpoint
ALTER TABLE `invite_links` DROP COLUMN `role`;
