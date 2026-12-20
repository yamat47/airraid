ALTER TABLE `user` ADD `handle` text;--> statement-breakpoint
CREATE UNIQUE INDEX `user_handle_unique` ON `user` (`handle`);