-- A hit now counts every muscle of the exercise against the boss's weakness, where it read the first
-- one only. The Highest Branch is weak to the back, so pull-ups started landing for half as much
-- again, and at `easy` a hero who only does pull-ups felled it at the eighth step of twelve
-- (__tests__/programmes.test.ts). 1273 is the smallest pool that lasts past it; 1320 adds a margin.
--
-- multi-migration-ok: one seed figure, on a row that 0099 never touches.
--
-- Only the seed row moves. A running fight keeps the pool stored in `boss_fights.totalHp`; the next
-- fight or rematch reads this one. `author = 'Admin'`: a hero may have given theirs the same name.
UPDATE `adventures` SET
    `bossTotalHp` = 1320,
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `enTitle` = 'The Highest Branch' AND `author` = 'Admin';
