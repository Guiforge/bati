-- A hero who already trains with Bati keeps the beeps they know.
--
-- multi-migration-ok: one INSERT OR IGNORE of a preference, independent of the content 0092 seeds.
--
-- This release brings three sound packs, and a new install starts on `wood` (constants/soundPacks.ts).
-- A hero who finished the welcome before it learned the old beeps by ear, so their app starts on
-- `beeps`: the same notes, with a sound of its own for the end of an effort.
--
-- A migration and not a check in the code: after the first launch nothing tells the two apart. A fresh
-- install runs this with no welcome finished, writes nothing, and reads the default. A backup from
-- before this release runs it too and keeps its beeps. A pack already chosen is never overwritten.
INSERT OR IGNORE INTO `user_preferences` (`key`, `value`)
SELECT 'soundPack', 'beeps'
WHERE EXISTS (
  SELECT 1 FROM `user_preferences` WHERE `key` = 'hasFinishedOnboarding' AND `value` = 'true'
);
