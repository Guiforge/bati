-- Where a hero's creation comes from, noted once at its birth: `created` by hand, `received` in a file
-- or a link, filed from an `outing`, or an `adventure`'s quest made from inside the adventure editor.
-- A later limit on what is created by hand (src/plus.ts) must not count what was received, and
-- nothing else on the row tells the two apart.
--
-- NULL on seeded rows and on everything a hero made before 0098: nobody can say any more, so it is
-- never counted against them. An edit never changes it (db/schema.ts, `creationOrigins`).
--
-- `adapted`: the movement stands in for one the hero's body does not allow. 0 until the editor asks.
ALTER TABLE `exercises` ADD `origin` text;
--> statement-breakpoint
ALTER TABLE `exercises` ADD `adapted` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `quests` ADD `origin` text;
--> statement-breakpoint
ALTER TABLE `adventures` ADD `origin` text;
--> statement-breakpoint
ALTER TABLE `hero_bosses` ADD `origin` text;
