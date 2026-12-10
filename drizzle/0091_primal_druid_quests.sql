-- Primal / druid workout quests (issue #250): four animal movements and a three-step
-- druid quest line built from them.
--
-- What already existed, and why it is not duplicated here:
--   * "Bear Crawl" is already a seeded movement (0010, locomotion, cardio, measured in
--     time) and "Mountain Climber" likewise (0006, renamed 0023). Both are reused as slots.
--   * "The Druid's Path" already exists (0014) as a mobility quest of yoga poses. This line
--     is the other half of the druid theme: beast-work, not stretching.
--   * The druid grove is a village building, not a quest line; nothing here touches it.
--
-- New movements (all bodyweight, equipment 'none', creator 'Admin'):
--   * Crab Walk: locomotion, medium, reps. Ape Walk: locomotion, hard, reps.
--     Frog Jump: squat, hard, reps, impact (both feet leave the floor, 0070).
--     Inchworm: hinge, medium, reps.
--   Every slot below agrees with the movement's `measure` (0039), and every movement
--   carries a pattern (content-invariants: "every exercise declares a movement pattern").
--
-- New quests (all archetype-declared, hardest exercise first, no consecutive pattern
-- repeat, 8-25 min estimated duration, rest inside the archetype range):
--   * Run with the Pack: circuit, 3 rounds, rest 45 s, ~15 min.
--   * Leap of the Frog: metabolic, 3 rounds, rest 30 s, ~13 min.
--   * The Wild Hunt: circuit, 4 rounds, rest 45 s, ~21 min.
--   No quest puts more than 12 sets on one muscle.
--
-- The quest line itself is one route adventure, "The Druid's Hunt", with the three quests
-- as steps 0-2 (adventures need at least two steps; a route has no boss fields).
--
-- Art status: no art file is invented by this migration:
--   * Exercise `imagePath` is the conventional future path
--     (`assets/images/exercises/<name>.webp`). No file exists yet, so `getExerciseThumb`
--     falls back to `assets/placeholder.webp` until the art is generated through the
--     provenance system (docs/content/image-style-prompt.md). When it lands, the movement
--     shows it with no code change.
--   * Quest covers reuse the existing `assets/images/quests/druid_path.webp`: same forest
--     path, same druid theme, an existing file rather than a new one.
--   * The adventure cover is the conventional future path
--     (`assets/images/adventures/druid_hunt.webp`). Nothing exists there yet, so
--     `getAdventureCover` falls back to the placeholder until the cover is painted.
--
-- Guard scoping (0035, 0076): every statement that reaches `exercises` by `enName` carries
-- `creator = 'Admin'`, and every statement that reaches `adventures` by `enTitle` carries
-- `author = 'Admin'`. Quest lookups carry `author = 'Admin'` for the same reason. Nothing
-- is updated or deleted: only inserts, so no `-- destructive-ok:` is needed, and this is
-- the only migration in the release, so no `-- multi-migration-ok:` is needed either.
--> statement-breakpoint
-- Exercise 1: Crab Walk
INSERT INTO `exercises` (
        `enName`,
        `frName`,
        `deName`,
        `esName`,
        `ruName`,
        `zhName`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `imagePath`,
        `creator`,
        `difficulty`,
        `equipment`,
        `style`,
        `pattern`,
        `measure`,
        `impact`,
        `secondsPerRep`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        'Crab Walk',
        'Marche du Crabe',
        'Krabbengang',
        'Marcha del Cangrejo',
        'Ходьба крабом',
        '蟹行',
        'Sit with your hands behind you and your hips lifted, belly up. Walk on hands and feet, keeping the hips high and the chest open.',
        'Assieds-toi, mains derrière toi, hanches levées, ventre vers le ciel. Marche sur les mains et les pieds en gardant les hanches hautes et la poitrine ouverte.',
        'Setz dich hin, Hände hinter dir, Hüfte angehoben, Bauch nach oben. Lauf auf Händen und Füßen, Hüfte hoch, Brust offen.',
        'Siéntate con las manos detrás de ti y la cadera levantada, boca arriba. Camina sobre manos y pies, con la cadera alta y el pecho abierto.',
        'Сядь, опираясь на руки за спиной, подними таз, животом вверх. Иди на руках и ногах, держа таз высоко, а грудь раскрытой.',
        '双手撑在身后，抬起臀部，腹部朝上。用手脚行走，保持臀部抬高、胸部打开。',
        'assets/images/exercises/crab_walk.webp',
        'Admin',
        'medium',
        'none',
        'cardio',
        'locomotion',
        'reps',
        0,
        3,
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT e.id,
    'arms'
FROM `exercises` e
WHERE e.`enName` = 'Crab Walk' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id,
    'shoulder'
FROM `exercises` e
WHERE e.`enName` = 'Crab Walk' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id,
    'legs'
FROM `exercises` e
WHERE e.`enName` = 'Crab Walk' AND e.`creator` = 'Admin';
--> statement-breakpoint
-- Exercise 2: Frog Jump
INSERT INTO `exercises` (
        `enName`,
        `frName`,
        `deName`,
        `esName`,
        `ruName`,
        `zhName`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `imagePath`,
        `creator`,
        `difficulty`,
        `equipment`,
        `style`,
        `pattern`,
        `measure`,
        `impact`,
        `secondsPerRep`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        'Frog Jump',
        'Saut de Grenouille',
        'Froschsprung',
        'Salto de Rana',
        'Прыжок лягушки',
        '蛙跳',
        'Drop into a deep squat and touch the floor, then explode up and forward into a jump. Land soft back in a squat and go again.',
        'Descends en squat profond et touche le sol, puis explose vers le haut et vers l''avant en sautant. Atterris en douceur en squat et recommence.',
        'Geh in eine tiefe Hocke, berühre den Boden, dann spring explosiv nach oben und vorne. Lande weich wieder in der Hocke und weiter.',
        'Baja a una sentadilla profunda y toca el suelo, luego explota hacia arriba y adelante en un salto. Aterriza suave en sentadilla y repite.',
        'Присядь глубоко и коснись пола, затем взрывным движением прыгни вверх и вперёд. Мягко приземлись обратно в присед и повтори.',
        '深蹲触地，然后向上向前爆发跳起。轻柔落地回到深蹲，再继续。',
        'assets/images/exercises/frog_jump.webp',
        'Admin',
        'hard',
        'none',
        'cardio',
        'squat',
        'reps',
        1,
        3,
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT e.id,
    'legs'
FROM `exercises` e
WHERE e.`enName` = 'Frog Jump' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id,
    'abs'
FROM `exercises` e
WHERE e.`enName` = 'Frog Jump' AND e.`creator` = 'Admin';
--> statement-breakpoint
-- Exercise 3: Ape Walk
INSERT INTO `exercises` (
        `enName`,
        `frName`,
        `deName`,
        `esName`,
        `ruName`,
        `zhName`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `imagePath`,
        `creator`,
        `difficulty`,
        `equipment`,
        `style`,
        `pattern`,
        `measure`,
        `impact`,
        `secondsPerRep`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        'Ape Walk',
        'Marche du Singe',
        'Affengang',
        'Marcha del Simio',
        'Походка обезьяны',
        '猿行',
        'Crouch low with your hands on the floor and shuffle forward on hands and feet, knees bent and chest up, like an ape on the move.',
        'Accroupis-toi, mains au sol, et avance en te dandinant sur les mains et les pieds, genoux fléchis et poitrine haute, comme un singe en marche.',
        'Hock dich tief, Hände auf dem Boden, und watschel auf Händen und Füßen vorwärts, Knie gebeugt, Brust aufrecht, wie ein Affe in Bewegung.',
        'Agáchate con las manos en el suelo y avanza sobre manos y pies, rodillas flexionadas y pecho erguido, como un simio en marcha.',
        'Присядь низко, опираясь на руки, и двигайся вперёд на руках и ногах, с согнутыми коленями и поднятой грудью, как идущая обезьяна.',
        '低蹲，双手撑地，手脚并用向前移动，膝盖弯曲、挺胸，像行走的猿猴。',
        'assets/images/exercises/ape_walk.webp',
        'Admin',
        'hard',
        'none',
        'cardio',
        'locomotion',
        'reps',
        0,
        3,
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT e.id,
    'arms'
FROM `exercises` e
WHERE e.`enName` = 'Ape Walk' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id,
    'shoulder'
FROM `exercises` e
WHERE e.`enName` = 'Ape Walk' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id,
    'legs'
FROM `exercises` e
WHERE e.`enName` = 'Ape Walk' AND e.`creator` = 'Admin';
--> statement-breakpoint
-- Exercise 4: Inchworm
INSERT INTO `exercises` (
        `enName`,
        `frName`,
        `deName`,
        `esName`,
        `ruName`,
        `zhName`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `imagePath`,
        `creator`,
        `difficulty`,
        `equipment`,
        `style`,
        `pattern`,
        `measure`,
        `impact`,
        `secondsPerRep`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        'Inchworm',
        'Marche de la Chenille',
        'Raupe',
        'Oruga',
        'Гусеница',
        '尺蠖爬行',
        'Stand tall, fold forward and walk your hands out to a plank. Hold a breath, then walk your feet up to your hands. Stand and repeat.',
        'Tiens-toi droit, penche-toi en avant et marche avec tes mains jusqu''en planche. Tiens un souffle, puis ramène tes pieds vers tes mains. Redresse-toi et recommence.',
        'Steh aufrecht, beug dich nach vorn und lauf mit den Händen in den Stütz. Halte einen Atemzug, dann lauf mit den Füßen zu den Händen. Steh auf und wiederhol.',
        'Ponte de pie, inclínate hacia adelante y camina con las manos hasta la plancha. Aguanta una respiración y luego acerca los pies a las manos. Levántate y repite.',
        'Встань прямо, наклонись вперёд и пройди руками до планки. Задержи дыхание, затем подойди ногами к рукам. Встань и повтори.',
        '站直，向前弯腰，双手向前爬至平板支撑。屏息片刻，再用双脚走向双手。站起，重复。',
        'assets/images/exercises/inchworm.webp',
        'Admin',
        'medium',
        'none',
        'calisthenics',
        'hinge',
        'reps',
        0,
        4,
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT e.id,
    'arms'
FROM `exercises` e
WHERE e.`enName` = 'Inchworm' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id,
    'shoulder'
FROM `exercises` e
WHERE e.`enName` = 'Inchworm' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id,
    'abs'
FROM `exercises` e
WHERE e.`enName` = 'Inchworm' AND e.`creator` = 'Admin';
--> statement-breakpoint
-- Quest 1: Run with the Pack: circuit, 3 rounds, rest 45 s, ~15 min
INSERT INTO `quests` (
        `enTitle`,
        `frTitle`,
        `deTitle`,
        `esTitle`,
        `ruTitle`,
        `zhTitle`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `author`,
        `rounds`,
        `restSeconds`,
        `archetype`,
        `imagePath`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        'Run with the Pack',
        'Courir avec la Meute',
        'Lauf mit dem Rudel',
        'Corre con la Manada',
        'Бег со стаей',
        '与兽群同奔',
        'No roads, no walls, only the trail. Keep up with the pack through crawl, leap and climb. The slow are left behind.',
        'Ni routes, ni murs, seulement le sentier. Tiens le rythme de la meute entre reptation, saut et grimpe. Les lents restent derrière.',
        'Keine Straßen, keine Mauern, nur der Pfad. Halt mit dem Rudel Schritt: krabbeln, springen, klettern. Wer langsam ist, bleibt zurück.',
        'Sin caminos ni muros, solo el sendero. Sigue el ritmo de la manada entre arrastre, salto y trepa: los lentos quedan atrás.',
        'Ни дорог, ни стен, только тропа. Не отставай от стаи: ползи, прыгай, карабкайся. Медлительных оставляют позади.',
        '没有道路，没有围墙，只有小径。跟上兽群的步伐，爬行、跳跃、攀爬，落后者将被抛下。',
        'Admin',
        3,
        45,
        'circuit',
        'assets/images/quests/druid_path.webp',
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    0,
    'reps',
    10,
    14,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Ape Walk' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Run with the Pack' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    1,
    'reps',
    8,
    12,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Frog Jump' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Run with the Pack' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    2,
    'reps',
    8,
    12,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Inchworm' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Run with the Pack' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    3,
    'reps',
    10,
    14,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Crab Walk' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Run with the Pack' AND q.`author` = 'Admin';
--> statement-breakpoint
-- Quest 2: Leap of the Frog: metabolic, 3 rounds, rest 30 s, ~13 min
INSERT INTO `quests` (
        `enTitle`,
        `frTitle`,
        `deTitle`,
        `esTitle`,
        `ruTitle`,
        `zhTitle`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `author`,
        `rounds`,
        `restSeconds`,
        `archetype`,
        `imagePath`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        'Leap of the Frog',
        'Saut de la Grenouille',
        'Sprung des Froschs',
        'Salto de la Rana',
        'Прыжок лягушки',
        '蛙之跃',
        'The pond is behind you and the forest is ahead. Leap, crawl and creep until your legs burn and the trail goes quiet.',
        'L''étang est derrière toi, la forêt devant. Saute, rampe et glisse jusqu''à ce que tes jambes brûlent et que le sentier se taise.',
        'Der Teich liegt hinter dir, der Wald vor dir. Spring, krabbel und kriech, bis die Beine brennen und der Pfad still wird.',
        'El estanque queda atrás y el bosque delante. Salta, arrástrate y deslízate hasta que te ardan las piernas y el sendero calle.',
        'Пруд позади, лес впереди. Прыгай, ползи и крадись, пока ноги не загорятся, а тропа не стихнет.',
        '池塘在身后，森林在前方。跳跃、爬行、潜行，直到双腿灼热、小径归于寂静。',
        'Admin',
        3,
        30,
        'metabolic',
        'assets/images/quests/druid_path.webp',
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    0,
    'reps',
    8,
    12,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Frog Jump' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Leap of the Frog' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    1,
    'time',
    30,
    40,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Bear Crawl' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Leap of the Frog' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    2,
    'reps',
    8,
    12,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Inchworm' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Leap of the Frog' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    3,
    'reps',
    10,
    14,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Crab Walk' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'Leap of the Frog' AND q.`author` = 'Admin';
--> statement-breakpoint
-- Quest 3: The Wild Hunt: circuit, 4 rounds, rest 45 s, ~21 min
INSERT INTO `quests` (
        `enTitle`,
        `frTitle`,
        `deTitle`,
        `esTitle`,
        `ruTitle`,
        `zhTitle`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `author`,
        `rounds`,
        `restSeconds`,
        `archetype`,
        `imagePath`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        'The Wild Hunt',
        'La Chasse Sauvage',
        'Die Wilde Jagd',
        'La Caza Salvaje',
        'Дикая Охота',
        '野性狩猎',
        'The pack runs at dusk and the forest runs with it. Move like the beasts: crawl, leap, and hunt on hands and feet until the trail ends.',
        'La meute court au crépuscule et la forêt court avec elle. Bouge comme les bêtes : rampe, saute et chasse à quatre pattes jusqu''au bout du sentier.',
        'Das Rudel läuft in der Dämmerung, und der Wald läuft mit. Beweg dich wie die Tiere: krabbel, spring und jag auf Händen und Füßen bis zum Ende des Pfads.',
        'La manada corre al atardecer y el bosque corre con ella. Muévete como las bestias: arrástrate, salta y caza a cuatro patas hasta el final del sendero.',
        'Стая бежит в сумерках, и лес бежит вместе с ней. Двигайся, как звери: ползи, прыгай и охоться на четвереньках до конца тропы.',
        '兽群在暮色中奔跑，森林随之奔跑。像野兽一样行动：爬行、跳跃，用手脚狩猎，直到小径尽头。',
        'Admin',
        4,
        45,
        'circuit',
        'assets/images/quests/druid_path.webp',
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    0,
    'reps',
    8,
    12,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Frog Jump' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'The Wild Hunt' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    1,
    'time',
    30,
    45,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Mountain Climber' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'The Wild Hunt' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    2,
    'reps',
    8,
    12,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Inchworm' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'The Wild Hunt' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (
        `questId`,
        `exerciseId`,
        `sortOrder`,
        `targetType`,
        `targetMin`,
        `targetMax`,
        `imagesJson`
    )
SELECT q.`id`,
    e.`id`,
    3,
    'reps',
    10,
    14,
    '[]'
FROM `quests` q
    JOIN `exercises` e ON e.`enName` = 'Crab Walk' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'The Wild Hunt' AND q.`author` = 'Admin';
--> statement-breakpoint
-- Adventure: The Druid's Hunt: route, three steps, one per quest above. `questId` is the
-- first step's quest, as The Monk's Enlightenment points at The Druid's Path (0017).
-- `sortOrder` goes after every adventure that already exists rather than claiming a
-- number the next content migration would have to renumber.
INSERT INTO `adventures` (
        `questId`,
        `enTitle`,
        `frTitle`,
        `deTitle`,
        `esTitle`,
        `ruTitle`,
        `zhTitle`,
        `enDescription`,
        `frDescription`,
        `deDescription`,
        `esDescription`,
        `ruDescription`,
        `zhDescription`,
        `author`,
        `sortOrder`,
        `kind`,
        `isActive`,
        `imagePath`,
        `createdAt`,
        `updatedAt`
    )
VALUES (
        (
            SELECT `id`
            FROM `quests`
            WHERE `enTitle` = 'Run with the Pack' AND `author` = 'Admin'
        ),
        'The Druid''s Hunt',
        'La Chasse du Druide',
        'Die Jagd des Druiden',
        'La Caza del Druida',
        'Охота друида',
        '德鲁伊的狩猎',
        'The grove tests those who walk it. Three trials of beast-work, from the frog''s leap to the ape''s stride. Finish, and the forest knows your name.',
        'Le bosquet éprouve ceux qui le traversent. Trois épreuves de bête, du saut de la grenouille à la foulée du singe. Termine, et la forêt connaîtra ton nom.',
        'Der Hain prüft, wer ihn durchquert. Drei Prüfungen der Bestie, vom Sprung des Froschs bis zum Schritt des Affen. Besteh sie, und der Wald kennt deinen Namen.',
        'El bosque pone a prueba a quien lo cruza. Tres pruebas de bestia, del salto de la rana al paso del simio: termínalas y el bosque conocerá tu nombre.',
        'Роща испытывает тех, кто идёт через неё. Три испытания зверя: от прыжка лягушки до шага обезьяны. Пройди их, и лес узнает твоё имя.',
        '树林考验着每一个穿行者。三场野兽试炼，从蛙跃到猿步，完成它们，森林便会记住你的名字。',
        'Admin',
        (SELECT COALESCE(MAX(`sortOrder`), 0) + 1 FROM `adventures`),
        'route',
        1,
        'assets/images/adventures/druid_hunt.webp',
        strftime('%s', 'now') * 1000,
        strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `adventure_steps` (
        `adventureId`,
        `stepIndex`,
        `questId`,
        `enNarrative`,
        `frNarrative`,
        `deNarrative`,
        `esNarrative`,
        `ruNarrative`,
        `zhNarrative`,
        `enOutroNarrative`,
        `frOutroNarrative`,
        `deOutroNarrative`,
        `esOutroNarrative`,
        `ruOutroNarrative`,
        `zhOutroNarrative`,
        `imagePath`,
        `createdAt`,
        `updatedAt`
    )
SELECT ad.`id`,
    0,
    qu.`id`,
    'The druid points at the tree line. The pack is already moving. Keep up, or walk the forest alone.',
    'Le druide désigne la lisière. La meute est déjà en route. Tiens le rythme, ou traverse la forêt seul.',
    'Der Druide zeigt auf den Waldrand. Das Rudel ist schon unterwegs. Halt Schritt, oder geh allein durch den Wald.',
    'El druida señala el lindero. La manada ya está en marcha: sigue el ritmo o cruza el bosque solo.',
    'Друид указывает на опушку. Стая уже движется. Не отставай, или иди через лес один.',
    '德鲁伊指向林缘。兽群已经出发，跟上，否则独自穿越森林。',
    '',
    '',
    '',
    '',
    '',
    '',
    qu.`imagePath`,
    strftime('%s', 'now') * 1000,
    strftime('%s', 'now') * 1000
FROM `adventures` ad
    JOIN `quests` qu ON qu.`enTitle` = 'Run with the Pack' AND qu.`author` = 'Admin'
WHERE ad.`enTitle` = 'The Druid''s Hunt' AND ad.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventure_steps` (
        `adventureId`,
        `stepIndex`,
        `questId`,
        `enNarrative`,
        `frNarrative`,
        `deNarrative`,
        `esNarrative`,
        `ruNarrative`,
        `zhNarrative`,
        `enOutroNarrative`,
        `frOutroNarrative`,
        `deOutroNarrative`,
        `esOutroNarrative`,
        `ruOutroNarrative`,
        `zhOutroNarrative`,
        `imagePath`,
        `createdAt`,
        `updatedAt`
    )
SELECT ad.`id`,
    1,
    qu.`id`,
    'A frog watches from the pond''s edge, unimpressed. Show it what a leap is for.',
    'Une grenouille te regarde depuis le bord de l''étang, peu impressionnée. Montre-lui à quoi sert un saut.',
    'Ein Frosch beobachtet dich vom Teichrand, wenig beeindruckt. Zeig ihm, wozu ein Sprung gut ist.',
    'Una rana te mira desde la orilla del estanque, poco impresionada. Muéstrale para qué sirve un salto.',
    'Лягушка смотрит с края пруда, без впечатления. Покажи ей, для чего нужен прыжок.',
    '一只青蛙在池塘边看着你，不以为然。让它见识跳跃的意义。',
    '',
    '',
    '',
    '',
    '',
    '',
    qu.`imagePath`,
    strftime('%s', 'now') * 1000,
    strftime('%s', 'now') * 1000
FROM `adventures` ad
    JOIN `quests` qu ON qu.`enTitle` = 'Leap of the Frog' AND qu.`author` = 'Admin'
WHERE ad.`enTitle` = 'The Druid''s Hunt' AND ad.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventure_steps` (
        `adventureId`,
        `stepIndex`,
        `questId`,
        `enNarrative`,
        `frNarrative`,
        `deNarrative`,
        `esNarrative`,
        `ruNarrative`,
        `zhNarrative`,
        `enOutroNarrative`,
        `frOutroNarrative`,
        `deOutroNarrative`,
        `esOutroNarrative`,
        `ruOutroNarrative`,
        `zhOutroNarrative`,
        `imagePath`,
        `createdAt`,
        `updatedAt`
    )
SELECT ad.`id`,
    2,
    qu.`id`,
    'Dusk falls and the trail narrows. Four rounds, no mercy. Hunt until the forest lets you go.',
    'Le crépuscule tombe et le sentier se resserre. Quatre tours, sans pitié. Chasse jusqu''à ce que la forêt te laisse partir.',
    'Die Dämmerung fällt, der Pfad wird eng. Vier Runden, keine Gnade. Jag, bis der Wald dich gehen lässt.',
    'Cae el atardecer y el sendero se estrecha. Cuatro rondas, sin piedad: caza hasta que el bosque te deje ir.',
    'Сумерки падают, тропа сужается. Четыре круга, без пощады. Охоться, пока лес тебя не отпустит.',
    '暮色降临，小径收窄。四轮，毫不留情。一直狩猎，直到森林放你离开。',
    '',
    '',
    '',
    '',
    '',
    '',
    qu.`imagePath`,
    strftime('%s', 'now') * 1000,
    strftime('%s', 'now') * 1000
FROM `adventures` ad
    JOIN `quests` qu ON qu.`enTitle` = 'The Wild Hunt' AND qu.`author` = 'Admin'
WHERE ad.`enTitle` = 'The Druid''s Hunt' AND ad.`author` = 'Admin';
