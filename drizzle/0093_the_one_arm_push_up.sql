-- The summit of the push-up ladder: Archer Push-Up -> One-Arm Push-Up.
--
-- The ladder itself is old (`0022`, `0032`, `0033`): the chain, the three-clean-sessions
-- unlock (`PROGRESSION_SESSIONS_REQUIRED`, `db/progress.ts`) and the named path
-- (`PATH_NAMES`, `db/paths.ts`) all exist. What did not exist was the last rung of the
-- example the ladder is taught with — push-up -> diamond -> archer -> one-arm. The chain
-- ended at Archer Push-Up, and there was no one-arm push-up anywhere in the catalogue.
--
-- So this adds the one movement the ladder was missing, and the one quest that holds it
-- (a seed movement with no quest is an orphan: `content-invariants`).
-- keeps its name ("Path of the Archer"): the key follows the route, not the movement, the
-- way the pull path is still the Path of the Pull with the muscle-up above the pull-up
-- (`db/paths.ts`) — so the `paths` block in `locales/*.json` moves its key from
-- "Archer Push-Up" to "One-Arm Push-Up" with the value untouched.
--
-- Art: none yet, as in `0032`. `getExerciseAsset()` falls back to `placeholder.webp`, so the
-- app is correct meanwhile.

-- ============================================================
-- PUSH: Archer Push-Up -> One-Arm Push-Up
-- ============================================================
INSERT INTO `exercises` (
        `enName`, `frName`, `deName`, `esName`, `ruName`, `zhName`,
        `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`,
        `creator`, `difficulty`, `equipment`, `style`, `pattern`, `measure`, `secondsPerRep`,
        `imagePath`, `prerequisiteExerciseId`, `createdAt`, `updatedAt`
    )
SELECT 'One-Arm Push-Up',
    'Pompe à un bras',
    'Einarmiger Liegestütz',
    'Flexión a un brazo',
    'Отжимание на одной руке',
    '单臂俯卧撑',
    'With one hand behind your back, lower the chest to the floor on a single arm and press back up, keeping the hips square and the feet wide for balance.',
    'Une main dans le dos, descends la poitrine au sol sur un seul bras puis repousse, hanches alignées et pieds écartés pour l''équilibre.',
    'Eine Hand auf dem Rücken, senk die Brust auf einem Arm bis zum Boden und drück dich hoch, die Hüften gerade und die Füße breit für die Balance.',
    'Con una mano en la espalda, baja el pecho al suelo con un solo brazo y sube, con las caderas alineadas y los pies separados para mantener el equilibrio.',
    'Одна рука за спиной: опускай грудь к полу на одной руке и выжимайся обратно, держа таз ровно, а ноги широко для равновесия.',
    '一只手背在身后，单臂将胸口降至地面再推起，保持髋部正对地面、双脚分开以维持平衡。',
    'Admin', 'hard', 'none', 'calisthenics', 'push_horizontal', 'reps', 3,
    'assets/images/exercises/one_arm_pushup.webp',
    e.`id`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `exercises` e
WHERE e.`enName` = 'Archer Push-Up' AND e.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT e.id, 'arms' FROM `exercises` e WHERE e.`enName` = 'One-Arm Push-Up' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id, 'chest' FROM `exercises` e WHERE e.`enName` = 'One-Arm Push-Up' AND e.`creator` = 'Admin'
UNION ALL
SELECT e.id, 'shoulder' FROM `exercises` e WHERE e.`enName` = 'One-Arm Push-Up' AND e.`creator` = 'Admin';
--> statement-breakpoint

-- ============================================================
-- THE QUEST THAT HOLDS IT
-- ============================================================
--
-- A seed movement with no quest is an orphan (`content-invariants`), so the summit gets its
-- own, the way `0033` gave each summit a quest rather than bolting it onto one that already
-- had its shape. Skill, like the other summit quests, three hard movements at 120 s rest:
-- the one-arm push-up first, then the pistol squat, then the dragon flag — no consecutive
-- pattern repeat, no muscle over 12 sets, ~18 min, and no equipment at all, so a hero with
-- nothing can use it. The cover reuses the Summit Trial's:
-- same summit theme, an existing file rather than a new one (`0091`).
INSERT INTO `quests` (
        `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`,
        `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`,
        `author`, `rounds`, `restSeconds`, `archetype`, `imagePath`, `createdAt`, `updatedAt`
    )
VALUES (
        'The One-Arm Trial',
        'L''Épreuve du Bras Unique',
        'Die Einarm-Prüfung',
        'La Prueba de un Solo Brazo',
        'Испытание одной руки',
        '单臂试炼',
        'One arm, the whole body behind it. Three summits, no bar, no wall: the floor decides what you have actually climbed.',
        'Un seul bras, tout le corps derrière. Trois sommets, ni barre ni mur : c''est le sol qui dit ce que tu as vraiment gravi.',
        'Ein Arm, der ganze Körper dahinter. Drei Gipfel, keine Stange, keine Wand: Der Boden entscheidet, was du wirklich erklommen hast.',
        'Un solo brazo, todo el cuerpo detrás. Tres cumbres, sin barra ni muro: el suelo decide lo que has escalado de verdad.',
        'Одна рука, а за ней всё тело. Три вершины, ни турника, ни стены: только пол покажет, что ты на самом деле покорил.',
        '一只手臂，承载整个身体。三个顶点，没有单杠，没有墙壁：地面会告诉你真正征服了什么。',
        'Admin', 3, 120, 'skill',
        'assets/images/quests/summit_trial.webp',
        strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
    );
--> statement-breakpoint
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`, `imagesJson`)
SELECT q.`id`, e.`id`, 0, 'reps', 1, 3, '[]'
FROM `quests` q JOIN `exercises` e ON e.`enName` = 'One-Arm Push-Up' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'The One-Arm Trial' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`, `imagesJson`)
SELECT q.`id`, e.`id`, 1, 'reps', 3, 6, '[]'
FROM `quests` q JOIN `exercises` e ON e.`enName` = 'Pistol Squat' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'The One-Arm Trial' AND q.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`, `imagesJson`)
SELECT q.`id`, e.`id`, 2, 'reps', 3, 6, '[]'
FROM `quests` q JOIN `exercises` e ON e.`enName` = 'Dragon Flag' AND e.`creator` = 'Admin'
WHERE q.`enTitle` = 'The One-Arm Trial' AND q.`author` = 'Admin';
