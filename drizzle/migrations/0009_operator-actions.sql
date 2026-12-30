CREATE TABLE `operator_actions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`operator_id` text NOT NULL,
	`action` text NOT NULL,
	`account_id` text,
	`playbook_id` text,
	`playbook_code` text,
	`reason` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `operator_actions_created_at_idx` ON `operator_actions` (`created_at`);--> statement-breakpoint
CREATE INDEX `operator_actions_account_id_idx` ON `operator_actions` (`account_id`);--> statement-breakpoint
CREATE INDEX `operator_actions_playbook_id_idx` ON `operator_actions` (`playbook_id`);