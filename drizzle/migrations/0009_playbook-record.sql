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
-- drizzle-kit leaves the action of the schema out of a column it adds. Without it, deleting an
-- account that saved a play or published would be refused.
ALTER TABLE `plays` ADD `updated_by` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `snapshots` ADD `published_by` text REFERENCES user(id) ON DELETE set null;