-- Two creates at once could leave a playbook with more than one link that is not revoked. The
-- oldest one stays, since it is the one the owner's dialog has been showing and the one a password
-- was set on, and the others are revoked, so that the indexes below can be created.
UPDATE `invite_links` SET `revoked_at` = cast(unixepoch('subsecond') * 1000 as integer)
WHERE `revoked_at` IS NULL
  AND `rowid` NOT IN (SELECT min(`rowid`) FROM `invite_links` WHERE `revoked_at` IS NULL GROUP BY `playbook_id`);--> statement-breakpoint
UPDATE `view_links` SET `revoked_at` = cast(unixepoch('subsecond') * 1000 as integer)
WHERE `revoked_at` IS NULL
  AND `rowid` NOT IN (SELECT min(`rowid`) FROM `view_links` WHERE `revoked_at` IS NULL GROUP BY `playbook_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `invite_links_active_playbook_id_unique` ON `invite_links` (`playbook_id`) WHERE "invite_links"."revoked_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `view_links_active_playbook_id_unique` ON `view_links` (`playbook_id`) WHERE "view_links"."revoked_at" is null;