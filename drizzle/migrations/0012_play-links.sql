CREATE TABLE `play_links` (
	`id` text PRIMARY KEY NOT NULL,
	`playbook_id` text NOT NULL,
	`play_id` text NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`playbook_id`) REFERENCES `playbooks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`play_id`) REFERENCES `plays`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `play_links_token_unique` ON `play_links` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `play_links_active_play_id_unique` ON `play_links` (`play_id`) WHERE "play_links"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX `play_links_playbook_id_idx` ON `play_links` (`playbook_id`);