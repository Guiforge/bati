-- Five movements whose price did not match the work.
--
-- XP is effort seconds times a weight for the grade (db/xp.ts), so a tempo or a grade that is off
-- is a wrong price. Read against the other sixty or so:
--
-- * Burpee: hard, and 5 s a rep, the tempo of a handstand push-up or a muscle-up. Four is the tempo
--   of Pull-ups, Dip and Pistol Squat, hard as well. Three, the catalogue's usual one, is twenty
--   burpees a minute, and paid a fast hero less than the bug this release fixes.
-- * Single-Leg Deadlift: hard, for a bodyweight hinge. Bulgarian Split Squat and Curtsy Squat, the
--   other single-leg strength work, are medium.
-- * Jump Squat and Scapular Pull-Up: 2 s a rep, so a rep was worth a third less than one of Squat
--   or Inverted Row, which come before them on their paths.
-- * Dead Hang: easy, for a hold at full bodyweight that comes after Inverted Row, which is medium.
--
-- Past sessions are not touched: their XP is a fact in the journal. `db/xpRepair.ts` reads the
-- prices as they were before this file, so the two can never be confused.
--
-- Seed rows only (rule 2 of 0035): a hero may have named a movement after one of these. Nothing
-- is dropped or deleted.
UPDATE `exercises` SET
    `secondsPerRep` = 4,
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `enName` = 'Burpee' AND `creator` = 'Admin';
--> statement-breakpoint
UPDATE `exercises` SET
    `secondsPerRep` = 3,
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `enName` IN ('Jump Squat', 'Scapular Pull-Up') AND `creator` = 'Admin';
--> statement-breakpoint
UPDATE `exercises` SET
    `difficulty` = 'medium',
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `enName` IN ('Single-Leg Deadlift', 'Dead Hang') AND `creator` = 'Admin';
