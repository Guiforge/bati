-- The first programme: an adventure with one goal, the pull-up (chapter I).
--
-- Three quests come back over twelve steps, about four weeks at three sessions a week, with a light
-- one before the end. Each of them has exactly one slot on the pull ladder, written 'Pull-ups', and
-- that is the whole design: `currentRungFor` serves every hero their own rung there, so a beginner
-- rows under a table while a hero who owns the pull-up does pull-ups. Two slots of the same ladder
-- in one quest would hand a beginner the same movement twice a round (Table Row for a Negative
-- Pull-Up and for a Dead Hang alike). The companions follow the same rule: one movement per ladder.
--
-- The pull slot has the same band in the three quests on purpose. `clampToBand` lifts a target to
-- the floor of tonight's quest, so different bands would move the hero's number without them.
--
-- The first and the last step are the same quest, so what changed between them is the hero.
--
-- The monster is one the game already paints (Rootfather). The adventure comes after the eight
-- others (sortOrder 8): `listMonsters` reads a monster's weakness off its first adventure, and
-- the Forge must keep the one it has always offered.
--
-- Additive only. `exercises` is read by name under `creator = 'Admin'`, quests and adventures under
-- `author = 'Admin'`: a hero may have given theirs the same names.

INSERT INTO `quests` (`enTitle`, `frTitle`, `enDescription`, `frDescription`, `author`, `rounds`, `restSeconds`, `archetype`, `imagePath`, `createdAt`, `updatedAt`)
VALUES
    ('The High Branch', 'La Branche haute',
     'The best apples grow where no ladder stands. Pull, push, and go back for the next one.',
     'Les plus belles pommes poussent là où aucune échelle ne tient. Tire, pousse, et retourne chercher la suivante.',
     'Admin', 4, 90, 'strength', 'assets/images/quests/high_branch.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Well Rope', 'La Corde du puits',
     'The bucket is full and the pulley is stuck. The arms pull, the legs carry the water home.',
     'Le seau est plein et la poulie est coincée. Les bras tirent, les jambes rapportent l''eau.',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/well_rope.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Barn Beam', 'La Poutre de la grange',
     'The beam holds the roof, and tonight it holds you. Keep the body straight from the hands to the feet.',
     'La poutre tient le toit, et ce soir elle te tient aussi. Garde le corps droit, des mains aux pieds.',
     'Admin', 3, 90, 'strength', 'assets/images/quests/barn_beam.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000);
--> statement-breakpoint
WITH slots(quest, movement, position, unit, low, high) AS (VALUES
    ('The High Branch', 'Pull-ups', 0, 'reps', 4, 6),
    ('The High Branch', 'Push-ups', 1, 'reps', 8, 12),
    ('The High Branch', 'Superman W', 2, 'reps', 10, 12),
    ('The Well Rope', 'Pull-ups', 0, 'reps', 4, 6),
    ('The Well Rope', 'Squat', 1, 'reps', 12, 15),
    ('The Well Rope', 'Glute Bridge', 2, 'reps', 15, 20),
    ('The Barn Beam', 'Pull-ups', 0, 'reps', 4, 6),
    ('The Barn Beam', 'Hollow Body Hold', 1, 'time', 20, 30),
    ('The Barn Beam', 'Lunge', 2, 'reps', 10, 12),
    ('The Barn Beam', 'Superman', 3, 'time', 20, 30)
)
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`)
SELECT qu.`id`, ex.`id`, s.position, s.unit, s.low, s.high
FROM slots s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `exercises` ex ON ex.`enName` = s.movement AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `enDescription`, `frDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'The Highest Branch', 'La Plus Haute Branche',
    'Towards your first pull-up, chapter I. Get a grip on the bar and climb one rung after another.',
    'Vers ta première traction, chapitre I. Accroche-toi à la barre et monte un palier après l''autre.',
    'Admin', 8, 'boss', 1,
    'assets/images/adventures/highest_branch.jpg', 'assets/images/bosses/forest_titan.jpg',
    1230, 'back', 'abs',
    strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The High Branch' AND qu.`author` = 'Admin';
--> statement-breakpoint
WITH steps(position, quest, en, fr) AS (VALUES
    (0, 'The High Branch', 'The apple tree is bending. A root has lifted the cobbles under it, and the best fruit hangs out of reach.', 'Le pommier penche. Une racine a soulevé les pavés dessous, et les plus beaux fruits sont hors de portée.'),
    (1, 'The Well Rope', 'The root has moved the well by a hand. The rope rubs, so you pull harder.', 'La racine a décalé le puits d''une main. La corde frotte, alors tu tires plus fort.'),
    (2, 'The Barn Beam', 'The barn creaks. Hang from the beam, and you will know if it holds.', 'La grange craque. Suspends-toi à la poutre, tu sauras si elle tient.'),
    (3, 'The High Branch', 'Back under the tree. The lowest apples are gone, the next ones are higher.', 'Retour sous l''arbre. Les pommes du bas sont cueillies, les suivantes sont plus haut.'),
    (4, 'The Well Rope', 'The whole village wants water today, and you know the rope by now.', 'Tout le village veut de l''eau aujourd''hui, et tu connais la corde, maintenant.'),
    (5, 'The Barn Beam', 'A voice like an old floor asks you to shift over a bit. Nobody is in the barn.', 'Une voix de vieux plancher te demande de te pousser un peu. Il n''y a personne dans la grange.'),
    (6, 'The High Branch', 'The voice came from the tree. Rootfather is there, and he finds the branch well kept.', 'La voix venait de l''arbre. Le Père des Racines est là, et il trouve la branche bien tenue.'),
    (7, 'The Well Rope', 'He has wrapped a root around the bucket. It weighs twice as much, he says it is a joke.', 'Il a enroulé une racine autour du seau. Il pèse deux fois plus lourd, et il dit que c''est une blague.'),
    (8, 'The Barn Beam', 'He counts how long you hang. He has held the same pose for three hundred years.', 'Il compte combien de temps tu tiens. Lui garde la même pose depuis trois cents ans.'),
    (9, 'The Druid''s Path', 'Light day. Even a tree rests before it grows.', 'Journée légère. Même un arbre se repose avant de pousser.'),
    (10, 'The Well Rope', 'One last haul at the well. His roots are already slipping back.', 'Une dernière corvée au puits. Ses racines reculent déjà.'),
    (11, 'The High Branch', 'The same branch as on the first day. Show him how high you reach now.', 'La même branche que le premier jour. Montre-lui jusqu''où tu montes, maintenant.')
)
INSERT INTO `adventure_steps` (`adventureId`, `stepIndex`, `questId`, `enNarrative`, `frNarrative`, `imagePath`, `createdAt`, `updatedAt`)
SELECT ad.`id`, s.position, qu.`id`, s.en, s.fr, qu.`imagePath`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM steps s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `adventures` ad ON ad.`enTitle` = 'The Highest Branch' AND ad.`author` = 'Admin';
