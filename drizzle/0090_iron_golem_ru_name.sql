-- Lore v3: the iron golem is "Железный Барон" in Russian, no longer "Владыка Ржавчины".
--
-- 0080 wrote the old Russian name into the iron-golem adventure's title and description and into
-- two of its step narratives. The name now lives in `locales/ru.json` (`bosses.iron_golem.name`);
-- this brings the seeded rows in line, so the adventure list and the step intros name the same
-- boss as the fight does. Every other old name (fr, en and the rest) was scanned for in a database
-- built from all migrations and is not in any seeded row.
--
-- Seed rows only: `author = 'Admin'`. A hero's own adventure that happens to share the title is
-- not touched. `enTitle` is a backup key and is never renamed. Nothing is dropped or deleted: only
-- the text of rows that already exist changes, and a row without the old name is left as it was.
UPDATE `adventures` SET
    `ruTitle` = REPLACE(`ruTitle`, 'Владыки Ржавчины', 'Железного Барона'),
    `ruDescription` = REPLACE(`ruDescription`, 'Владыка Ржавчины', 'Железный Барон'),
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `enTitle` = 'The Iron Lord''s Conquest' AND `author` = 'Admin';
--> statement-breakpoint
UPDATE `adventure_steps` SET
    `ruNarrative` = REPLACE(REPLACE(`ruNarrative`, 'Владыки Ржавчины', 'Железного Барона'), 'Владыка Ржавчины', 'Железный Барон'),
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `adventureId` = (
    SELECT `id` FROM `adventures` WHERE `enTitle` = 'The Iron Lord''s Conquest' AND `author` = 'Admin'
) AND `ruNarrative` LIKE '%Ржавчины%';
