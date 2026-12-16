CREATE TABLE `unlock_attempts` (
	`token` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`window_started_at` integer NOT NULL
);
