-- Two more programmes, on the recipe of 0092: twelve steps, three quests that come back, and the
-- first quest again against the monster. The yoga one has no light session: all of them are.
--
-- The Last Nail (upper body). One push slot per quest, each on the ladder that starts at the wall:
-- a beginner is served their own rung, and meets the pike or the diamond push-up only once they own
-- the push-up. The pull is written 'Table Row' on purpose: the next rung needs a bar, and the
-- ladder does not read the equipment a hero declared.
--
-- The Evening Lanterns (yoga). No ladder there: a hold met gains five seconds up to sixty
-- (`progressiveTarget`). The mobility quests already seeded open at 40 to 50 seconds and leave
-- nothing to gain, so these three open at 20.
--
-- Both monsters are already painted, and both adventures come after the others (sortOrder): the
-- Forge reads a monster's weakness off its first adventure. The resistances are muscles no quest of
-- the programme leads with.
--
-- Last, the pull-up programme of 0092: it stops calling itself a first chapter, since no second one
-- is planned, and The Well Rope gains a push, so that the chest works twice a week and not once,
-- with the health of its monster moved along.
--
-- multi-migration-ok: 0092 and 0093 ship in the same version, and none of the three reads another's rows
-- except the description and the quest below, which 0092 wrote.
--
-- Additive otherwise. Movements are read under `creator = 'Admin'`, quests and adventures under
-- `author = 'Admin'`: a hero may have given theirs the same names.

INSERT INTO `quests` (`enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `rounds`, `restSeconds`, `archetype`, `imagePath`, `createdAt`, `updatedAt`)
VALUES
    ('The Forge Door', 'La Porte de la forge', '', '', '', '',
     'The door is heavy and the coal is waiting outside. Push, pull, and keep your back straight.',
     'La porte est lourde et le charbon attend dehors. Pousse, tire, et garde le dos droit.',
     '',
     '',
     '',
     '',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/forge_door.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Great Bellows', 'Le Grand Soufflet', '', '', '', '',
     'The fire is low, so lean on the bellows with your whole upper body and hold it shut.',
     'Le feu baisse, alors appuie sur le soufflet de tout le haut du corps et tiens-le fermé.',
     '',
     '',
     '',
     '',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/great_bellows.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Smith''s Anvil', 'L''Enclume du Forgeron', '', '', '', '',
     'The hammer wants your hands close together. Strike short, and breathe between two blows.',
     'Le marteau se tient les mains serrées. Frappe court, et souffle entre deux coups.',
     '',
     '',
     '',
     '',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/smiths_anvil.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Wick', 'La Mèche', '', '', '', '',
     'A straight wick burns a long time, so stand tall and take the time to breathe.',
     'Une mèche droite brûle longtemps, alors redresse-toi et prends le temps de souffler.',
     '',
     '',
     '',
     '',
     'Admin', 2, 30, 'mobility', 'assets/images/quests/the_wick.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The High Lantern', 'La Haute Lanterne', '', '', '', '',
     'It hangs at the very top of the porch. Stretch up to it, one side, then the other.',
     'Elle pend tout en haut du porche. Étire-toi jusqu''à elle, un côté, puis l''autre.',
     '',
     '',
     '',
     '',
     'Admin', 2, 30, 'mobility', 'assets/images/quests/high_lantern.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Threshold Lantern', 'La Lanterne du seuil', '', '', '', '',
     'Get down close to the ground and light the step that everybody crosses.',
     'Descends près du sol et éclaire la marche que tout le monde franchit.',
     '',
     '',
     '',
     '',
     'Admin', 2, 30, 'mobility', 'assets/images/quests/threshold_lantern.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000);
--> statement-breakpoint
WITH slots(quest, movement, position, unit, low, high) AS (VALUES
    ('The Forge Door', 'Push-ups', 0, 'reps', 6, 10),
    ('The Forge Door', 'Table Row', 1, 'reps', 8, 12),
    ('The Forge Door', 'Superman', 2, 'time', 20, 35),
    ('The Great Bellows', 'Pike Push-Up', 0, 'reps', 6, 10),
    ('The Great Bellows', 'Plank', 1, 'time', 30, 45),
    ('The Great Bellows', 'Table Row', 2, 'reps', 8, 12),
    ('The Smith''s Anvil', 'Diamond Push-Up', 0, 'reps', 6, 10),
    ('The Smith''s Anvil', 'Superman W', 1, 'reps', 8, 12),
    ('The Smith''s Anvil', 'Dead Bug', 2, 'reps', 8, 12),
    ('The Wick', 'Warrior Pose', 0, 'time', 20, 35),
    ('The Wick', 'Standing Forward Fold', 1, 'time', 20, 35),
    ('The Wick', 'Cat-Cow', 2, 'time', 20, 35),
    ('The Wick', 'Cobra Stretch', 3, 'time', 20, 35),
    ('The High Lantern', 'World''s Greatest Stretch', 0, 'time', 20, 35),
    ('The High Lantern', 'Downward Dog', 1, 'time', 20, 35),
    ('The High Lantern', 'Thread the Needle', 2, 'time', 20, 35),
    ('The High Lantern', 'Cat-Cow', 3, 'time', 20, 35),
    ('The Threshold Lantern', 'Warrior Pose', 0, 'time', 20, 35),
    ('The Threshold Lantern', 'Pigeon Pose', 1, 'time', 20, 35),
    ('The Threshold Lantern', 'Standing Forward Fold', 2, 'time', 20, 35),
    ('The Threshold Lantern', 'Cat-Cow', 3, 'time', 20, 35)
)
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`)
SELECT qu.`id`, ex.`id`, s.position, s.unit, s.low, s.high
FROM slots s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `exercises` ex ON ex.`enName` = s.movement AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'The Last Nail', 'Le Dernier Clou', '', '', '', '',
    'On the way from the wall to a real push-up, with a back to match. A sturdy table is all you need.',
    'Du mur vers la vraie pompe, et un dos qui suit. Une table solide suffit.',
    '',
    '',
    '',
    '',
    'Admin', 9, 'boss', 1,
    'assets/images/adventures/last_nail.jpg', 'assets/images/bosses/iron_golem.jpg',
    1098, 'chest', 'legs', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The Forge Door' AND qu.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'The Evening Lanterns', 'Les Lanternes du soir', '', '', '', '',
    'Hold each pose a little longer. Short sessions, no equipment.',
    'Tiens chaque posture un peu plus longtemps. Des séances courtes, sans matériel.',
    '',
    '',
    '',
    '',
    'Admin', 10, 'boss', 1,
    'assets/images/adventures/evening_lanterns.jpg', 'assets/images/bosses/shadow_serpent.jpg',
    1265, 'back', 'arms', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The Wick' AND qu.`author` = 'Admin';
--> statement-breakpoint
WITH steps(adventure, position, quest, en, fr, de, es, ru, zh) AS (VALUES
    ('The Last Nail', 0, 'The Forge Door',
     'The Smith is counting his nails. A handful is missing, and the forge door was left open.',
     'Le Forgeron compte ses clous. Il en manque une poignée, et la porte de la forge est restée ouverte.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 1, 'The Great Bellows',
     'The fire went low overnight, and the Smith hands you the bellows.',
     'Le feu a baissé pendant la nuit, et le Forgeron te confie le soufflet.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 2, 'The Smith''s Anvil',
     'The Smith lends you his anvil to make the missing nails again.',
     'Le Forgeron te prête son enclume pour refaire les clous disparus.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 3, 'The Forge Door',
     'This time a hinge is gone. The door hangs crooked, and somebody has to hold it up.',
     'Cette fois, il manque une charnière. La porte pend de travers, il faut la soutenir.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 4, 'The Great Bellows',
     'You know the rhythm by now. So does the fire.',
     'Tu connais le rythme, maintenant. Le feu aussi.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 5, 'The Smith''s Anvil',
     'Somebody left a tin visiting card on the anvil, signed by a Baron.',
     'Quelqu''un a laissé sur l''enclume une carte de visite en tôle, signée d''un Baron.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 6, 'The Forge Door',
     'The Iron Baron is at the door. He wants all the iron in the village, and somewhere to put his coat.',
     'Le Baron de Fer est à la porte. Il réclame tout le fer du village, et un endroit où poser son manteau.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 7, 'The Great Bellows',
     'He finds the fire a bit small, so blow harder and let him sweat in his armour.',
     'Il trouve le feu un peu petit, alors souffle plus fort, qu''il ait chaud dans son armure.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 8, 'The Smith''s Anvil',
     'He counts your nails out loud. Keep striking, he will lose his place.',
     'Il compte tes clous à voix haute. Continue de frapper, il va perdre le fil.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 9, 'The Handler''s Vigil',
     'Light day. Iron cools down too before it is used again.',
     'Journée légère. Le fer aussi refroidit avant de resservir.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 10, 'The Great Bellows',
     'One last heat. The Baron steps back, his armour is starting to pinch.',
     'Dernière chauffe. Le Baron recule, son armure commence à le serrer.',
     '',
     '',
     '',
     ''),
    ('The Last Nail', 11, 'The Forge Door',
     'The same door as on the first day. Close it on him, there is one nail left to drive in.',
     'La même porte que le premier jour. Ferme-la devant lui, il reste un clou à planter.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 0, 'The Wick',
     'Night is falling earlier than usual, and the first lantern is yours to light.',
     'La nuit tombe plus tôt que d''habitude, et c''est toi qui allumes la première lanterne.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 1, 'The High Lantern',
     'The porch lantern went out without a breath of wind. Stretch up and light it again.',
     'La lanterne du porche s''est éteinte sans un souffle de vent. Étire-toi pour la rallumer.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 2, 'The Threshold Lantern',
     'At the door, the shadow is longer than the house. Get down low and light the step.',
     'Devant la porte, l''ombre est plus longue que la maison. Descends près du sol et éclaire le seuil.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 3, 'The Wick',
     'You light it again, and this time the wick holds better, like you.',
     'Tu rallumes, et cette fois la mèche tient mieux, comme toi.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 4, 'The High Lantern',
     'Something slid under the porch. Lift the lantern higher to see what it was.',
     'Quelque chose a glissé sous le porche. Lève la lanterne plus haut pour y voir clair.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 5, 'The Threshold Lantern',
     'Your own shadow politely asks you to put the light out.',
     'Ton ombre te demande poliment d''éteindre la lumière.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 6, 'The Wick',
     'Nightcoil has moved in under your wall. She finds it far too bright.',
     'Ombre-Lovée s''est installée sous ton mur. Elle trouve qu''il fait beaucoup trop clair.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 7, 'The High Lantern',
     'She stretches when you do. She is much longer, and she points it out.',
     'Elle s''étire en même temps que toi. Elle est bien plus longue, et elle te le fait remarquer.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 8, 'The Threshold Lantern',
     'She is waiting for you to get up. Stay down there, she will be bored before you are.',
     'Elle attend que tu te relèves. Reste en bas, elle s''ennuiera avant toi.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 9, 'The High Lantern',
     'The whole porch is lit, and she has one corner left, behind the barrel.',
     'Tout le porche est éclairé, et il lui reste un coin, derrière le tonneau.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 10, 'The Threshold Lantern',
     'You light the step, and she has to come out. Breathe, there is no hurry.',
     'Tu éclaires le seuil, et elle doit sortir. Respire, rien ne presse.',
     '',
     '',
     '',
     ''),
    ('The Evening Lanterns', 11, 'The Wick',
     'The same wick as on the first evening. The flame holds still, and the shadow has nowhere left to go.',
     'La même mèche que le premier soir. La flamme ne bouge plus, et l''ombre n''a plus de place.',
     '',
     '',
     '',
     '')
)
INSERT INTO `adventure_steps` (`adventureId`, `stepIndex`, `questId`, `enNarrative`, `frNarrative`, `deNarrative`, `esNarrative`, `ruNarrative`, `zhNarrative`, `imagePath`, `createdAt`, `updatedAt`)
SELECT ad.`id`, s.position, qu.`id`, s.en, s.fr, s.de, s.es, s.ru, s.zh, qu.`imagePath`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM steps s
    JOIN `adventures` ad ON ad.`enTitle` = s.adventure AND ad.`author` = 'Admin'
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin';
--> statement-breakpoint
UPDATE `adventures` SET
    `bossTotalHp` = 1345,
    `enDescription` = 'Towards your first pull-up. A sturdy table to begin with, then the bar, and your legs work too.',
    `frDescription` = 'Vers ta première traction. Une table solide pour commencer, puis la barre, et les jambes travaillent aussi.',
    `deDescription` = 'Auf dem Weg zu deinem ersten Klimmzug. Zuerst ein stabiler Tisch, dann die Stange, und deine Beine arbeiten mit.',
    `esDescription` = 'Hacia tu primera dominada. Una mesa firme para empezar, luego la barra, y las piernas también trabajan.',
    `ruDescription` = 'К твоему первому подтягиванию. Сначала крепкий стол, потом перекладина, и ноги тоже работают.',
    `zhDescription` = '迈向你的第一个引体向上。先用一张结实的桌子，再上单杠，腿也会练到。'
WHERE `enTitle` = 'The Highest Branch' AND `author` = 'Admin';
--> statement-breakpoint
-- In two moves: (questId, sortOrder) is unique, and a single + 1 meets the next row.
UPDATE `quest_exercises` SET `sortOrder` = `sortOrder` + 10
WHERE `sortOrder` > 0 AND `questId` = (SELECT `id` FROM `quests` WHERE `enTitle` = 'The Well Rope' AND `author` = 'Admin');
--> statement-breakpoint
UPDATE `quest_exercises` SET `sortOrder` = `sortOrder` - 9
WHERE `sortOrder` > 9 AND `questId` = (SELECT `id` FROM `quests` WHERE `enTitle` = 'The Well Rope' AND `author` = 'Admin');
--> statement-breakpoint
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`)
SELECT qu.`id`, ex.`id`, 1, 'reps', 8, 12
FROM `quests` qu
    JOIN `exercises` ex ON ex.`enName` = 'Push-ups' AND ex.`creator` = 'Admin'
WHERE qu.`enTitle` = 'The Well Rope' AND qu.`author` = 'Admin';
