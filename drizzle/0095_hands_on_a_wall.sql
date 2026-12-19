-- The pitch of The Last Nail said "from the wall to a real push-up", and its first reader asked what
-- the wall was for. It now says it: a beginner's first push-up is done standing, hands on a wall.
-- The goal left the pitch for the card (`ADVENTURE_GOALS`), so the pitch can say how it starts.
--
-- multi-migration-ok: text only, on the row 0094 wrote in the same version.
UPDATE `adventures` SET
    `enDescription` = 'Start with push-ups standing up, hands on a wall, then work down to the real push-up. Your back works too, under a sturdy table.',
    `frDescription` = 'Commence par des pompes debout, mains contre un mur, puis descends vers la vraie pompe. Le dos travaille aussi, sous une table solide.',
    `deDescription` = 'Beginne mit Liegestützen im Stehen, die Hände an der Wand, und arbeite dich zum richtigen Liegestütz vor. Dein Rücken arbeitet auch, unter einem stabilen Tisch.',
    `esDescription` = 'Empieza con flexiones de pie, con las manos en la pared, y baja hasta la flexión completa. La espalda también trabaja, bajo una mesa firme.',
    `ruDescription` = 'Начни с отжиманий стоя, руки на стене, и двигайся к настоящему отжиманию. Спина тоже работает, под крепким столом.',
    `zhDescription` = '先站着做俯卧撑，双手扶墙，再一步步练到标准俯卧撑。背部也会练到，需要一张结实的桌子。'
WHERE `enTitle` = 'The Last Nail' AND `author` = 'Admin';
