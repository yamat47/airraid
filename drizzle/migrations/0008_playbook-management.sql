CREATE TABLE `playbook_events` (
	`id` text PRIMARY KEY NOT NULL,
	`playbook_id` text NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`subject` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`playbook_id`) REFERENCES `playbooks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `playbook_events_playbook_id_created_at_idx` ON `playbook_events` (`playbook_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `invite_links` ADD `role` text DEFAULT 'editor' NOT NULL;--> statement-breakpoint
ALTER TABLE `invite_links` ADD `expires_at` integer;--> statement-breakpoint
-- drizzle-kit writes none of the lines in this file that follow a comment. The links that are on
-- get the time a new link gets (INVITE_LINK_LIFETIME_MS, seven days), counted from this migration:
-- the owners who sent them out had no way to know that links would expire.
UPDATE `invite_links` SET `expires_at` = cast(unixepoch('subsecond') * 1000 as integer) + 604800000
WHERE `revoked_at` IS NULL;--> statement-breakpoint
ALTER TABLE `playbooks` ADD `deleted_at` integer;--> statement-breakpoint
-- drizzle-kit leaves the action of the schema out of a column it adds. Without it, deleting an
-- account that saved a play or published would be refused.
ALTER TABLE `plays` ADD `updated_by` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `snapshots` ADD `published_by` text REFERENCES user(id) ON DELETE set null;