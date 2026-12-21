CREATE TABLE `play_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`playbook_id` text NOT NULL,
	`title` text NOT NULL,
	`data` text NOT NULL,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`playbook_id`) REFERENCES `playbooks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `play_templates_playbook_id_idx` ON `play_templates` (`playbook_id`);