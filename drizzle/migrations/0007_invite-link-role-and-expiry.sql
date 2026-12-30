ALTER TABLE `invite_links` ADD `role` text DEFAULT 'editor' NOT NULL;--> statement-breakpoint
ALTER TABLE `invite_links` ADD `expires_at` integer;--> statement-breakpoint
-- The links that are on get the time a new link gets (INVITE_LINK_LIFETIME_MS, seven days), counted
-- from this migration: the owners who sent them out had no way to know that links would expire.
UPDATE `invite_links` SET `expires_at` = cast(unixepoch('subsecond') * 1000 as integer) + 604800000
WHERE `revoked_at` IS NULL;
