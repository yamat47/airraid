ALTER TABLE `playbooks` ADD `code` text;--> statement-breakpoint
-- The playbooks that exist get their code here, six letters drawn like the Worker draws them
-- (src/worker/playbook-code.ts). drizzle-kit does not write this statement.
UPDATE `playbooks` SET `code` =
  substr('BCDFGHJKMNPQRSTVWXYZ', (random() & 2147483647) % 20 + 1, 1)
  || substr('BCDFGHJKMNPQRSTVWXYZ', (random() & 2147483647) % 20 + 1, 1)
  || substr('BCDFGHJKMNPQRSTVWXYZ', (random() & 2147483647) % 20 + 1, 1)
  || substr('BCDFGHJKMNPQRSTVWXYZ', (random() & 2147483647) % 20 + 1, 1)
  || substr('BCDFGHJKMNPQRSTVWXYZ', (random() & 2147483647) % 20 + 1, 1)
  || substr('BCDFGHJKMNPQRSTVWXYZ', (random() & 2147483647) % 20 + 1, 1);--> statement-breakpoint
CREATE UNIQUE INDEX `playbooks_code_unique` ON `playbooks` (`code`);