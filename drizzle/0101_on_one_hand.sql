-- multi-migration-ok: 0099 and 0100 are seed content, unreleased too; this one moves none of their rows.
--
-- The third handstand programme, On One Hand, and the five movements it climbs.
--   Wall Handstand > Elevated Pike Push-Up > Negative Handstand Push-Up > Handstand Push-Up
--   Free Handstand > Weight-Shift Handstand > Fingertip Handstand > One-Arm Handstand
-- The two pressing rungs go between the wall and the push-up: a hero reached a handstand push-up from
-- a hold, which says nothing of what their shoulders can press. They stay above the wall, because a
-- negative starts with a kick up. Whoever owns the push-up keeps it, and no session or record moves.
-- What is above the Free Handstand waits for a 40 s hold (HOLD_FLOOR, db/progress.ts).
--
-- No monster: twelve sessions with the clockmaker. Its main quest is one movement for six rounds, short
-- tries with a full rest, the way a balance is learned. The Upside-Down Attic comes back as the
-- day for legs and back.
--
-- Movements are read under `creator = 'Admin'`, quests and adventures under `author = 'Admin'`: a hero
-- may have given theirs the same names.

WITH added(en, fr, de, es, ru, zh, enD, frD, deD, esD, ruD, zhD, level, unit, tempo, sides, image) AS (VALUES
    ('Elevated Pike Push-Up', 'Pompe piquée pieds surélevés', 'Pike-Liegestütz mit erhöhten Füßen', 'Flexión en pica con pies elevados', 'Отжимания горкой, ноги на опоре', '垫高脚折体俯卧撑',
     'Put your feet on a sturdy chair or a step that cannot slide, hands on the floor, hips high above your shoulders. Bend your elbows and bring the top of your head down just in front of your hands, then push back up. The higher the hips, the more your shoulders work. Too hard? Use a lower step. Stop if your neck, wrists or shoulders hurt.',
     'Pose les pieds sur une chaise solide ou une marche qui ne glisse pas, mains au sol, hanches hautes au-dessus des épaules. Plie les coudes pour descendre le haut de la tête juste devant les mains, puis repousse. Plus les hanches sont hautes, plus les épaules travaillent. Trop dur ? Prends une marche plus basse. Arrête si ta nuque, tes poignets ou tes épaules font mal.',
     'Stell die Füße auf einen stabilen Stuhl oder eine Stufe, die nicht wegrutscht, Hände am Boden, Hüfte hoch über den Schultern. Beug die Ellbogen, bis der Scheitel knapp vor die Hände sinkt, und drück dich wieder hoch. Je höher die Hüfte, desto mehr arbeiten die Schultern. Zu schwer? Nimm eine niedrigere Stufe. Hör auf, wenn Nacken, Handgelenke oder Schultern wehtun.',
     'Pon los pies en una silla firme o un escalón que no resbale, las manos en el suelo y la cadera alta, por encima de los hombros. Dobla los codos y baja la coronilla justo delante de las manos, luego empuja hacia arriba. Cuanto más alta la cadera, más trabajan los hombros. ¿Demasiado difícil? Usa un escalón más bajo. Para si te duelen el cuello, las muñecas o los hombros.',
     'Поставь стопы на крепкий стул или ступеньку, которая не скользит, ладони на пол, таз высоко над плечами. Согни локти и опусти макушку чуть впереди ладоней, потом выжми себя вверх. Чем выше таз, тем больше работают плечи. Слишком тяжело? Возьми опору пониже. Остановись, если болят шея, запястья или плечи.',
     '双脚放在稳固、不打滑的椅子或台阶上，双手撑地，臀部抬高到肩膀上方。屈肘，让头顶落在双手稍前方，再推起来。臀部越高，肩膀越用力。太难就换矮一点的台阶。脖子、手腕或肩膀疼就停下。',
     'medium', 'reps', 3, 0, 'elevated_pike_pushup'),
    ('Negative Handstand Push-Up', 'Descente lente en ATR', 'Langsames Ablassen im Handstand', 'Bajada lenta en pino', 'Медленный спуск в стойке на руках', '倒立慢速下放',
     'Put a cushion on the floor by the wall. Kick up into a handstand, heels on the wall. Bend your elbows and go down as slowly as you can, about five seconds, until your head lightly touches the cushion. Bring one foot down, then the other, and kick up again: you only train the way down. If you drop fast, you have done enough. Stop if your neck, wrists or shoulders hurt.',
     'Pose un coussin au sol près du mur. Monte en équilibre, talons contre le mur. Plie les coudes et descends le plus lentement possible, environ cinq secondes, jusqu''à ce que la tête effleure le coussin. Repose un pied, puis l''autre, et remonte : tu ne travailles que la descente. Si tu tombes vite, c''est assez pour aujourd''hui. Arrête si ta nuque, tes poignets ou tes épaules font mal.',
     'Leg ein Kissen nah an die Wand auf den Boden. Schwing dich in den Handstand, Fersen an der Wand. Beug die Ellbogen und senk dich so langsam wie möglich ab, etwa fünf Sekunden, bis der Kopf das Kissen leicht berührt. Setz erst einen Fuß ab, dann den anderen, und schwing wieder hoch: Du übst nur den Weg nach unten. Wenn du schnell absackst, reicht es für heute. Hör auf, wenn Nacken, Handgelenke oder Schultern wehtun.',
     'Pon un cojín en el suelo junto a la pared. Sube al pino con los talones en la pared. Dobla los codos y baja lo más despacio que puedas, unos cinco segundos, hasta que la cabeza roce el cojín. Baja un pie, luego el otro, y vuelve a subir: solo trabajas la bajada. Si caes rápido, ya basta por hoy. Para si te duelen el cuello, las muñecas o los hombros.',
     'Положи подушку на пол у стены. Встань на руки, пятки на стене. Согни локти и опускайся как можно медленнее, около пяти секунд, пока голова слегка не коснётся подушки. Опусти одну ногу, потом другую и снова встань на руки: ты работаешь только на спуске. Если падаешь быстро, на сегодня хватит. Остановись, если болят шея, запястья или плечи.',
     '在墙边地上放一个垫子。蹬起成倒立，脚跟靠墙。屈肘，尽量慢地下放，大约五秒，直到头轻触垫子。先放下一只脚，再放下另一只，然后重新倒立：你只练下放。如果一下子就掉下去，今天就练到这里。脖子、手腕或肩膀疼就停下。',
     'hard', 'reps', 6, 0, 'handstand_negative'),
    ('Weight-Shift Handstand', 'ATR, poids sur une main', 'Handstand, Gewicht auf einer Hand', 'Pino con el peso en una mano', 'Стойка на руках с весом на одной руке', '重心偏移倒立',
     'Clear 2 m all around. Hold a free handstand, open your legs wide, then slide your hips and shoulders over one hand. The other hand stays flat on the floor and carries less and less. Keep both arms straight and push the floor away. Come back to the middle before you come down. If you tip over, come out as you do from a free handstand. Stop if your wrist or shoulder hurts.',
     'Garde 2 m libres autour de toi. Tiens un ATR libre, ouvre grand les jambes, puis amène les hanches et les épaules au-dessus d''une main. L''autre main reste à plat au sol et porte de moins en moins. Garde les deux bras tendus et repousse le sol. Reviens au milieu avant de redescendre. Si tu bascules, sors comme sur l''ATR libre. Arrête si ton poignet ou ton épaule fait mal.',
     'Halte rundherum 2 m frei. Steh frei im Handstand, öffne die Beine weit und schieb Hüfte und Schultern über eine Hand. Die andere Hand bleibt flach am Boden und trägt immer weniger. Halte beide Arme gestreckt und drück den Boden weg. Komm in die Mitte zurück, bevor du herunterkommst. Wenn du kippst, steig aus wie beim freien Handstand. Hör auf, wenn Handgelenk oder Schulter wehtun.',
     'Deja 2 m libres a tu alrededor. Aguanta un pino libre, abre bien las piernas y lleva la cadera y los hombros encima de una mano. La otra mano sigue plana en el suelo y carga cada vez menos. Mantén los dos brazos estirados y empuja el suelo. Vuelve al centro antes de bajar. Si te vas, sal como en el pino libre. Para si te duelen la muñeca o el hombro.',
     'Оставь вокруг себя 2 м. Держи свободную стойку на руках, широко разведи ноги и перенеси таз и плечи над одной ладонью. Вторая ладонь лежит на полу и держит всё меньше. Обе руки прямые, толкай пол. Вернись в центр, прежде чем спускаться. Если заваливаешься, выходи так же, как из свободной стойки. Остановись, если болят запястье или плечо.',
     '四周留出 2 米空地。先稳住自由倒立，双腿大大分开，再把髋部和肩膀移到一只手的上方。另一只手平放在地上，承重越来越少。双臂都伸直，用力推地。下来之前先回到中间。快倒时，像自由倒立那样下来。手腕或肩膀疼就停下。',
     'hard', 'time', 1, 1, 'shifted_handstand'),
    ('Fingertip Handstand', 'ATR, une main sur les doigts', 'Handstand, eine Hand auf den Fingern', 'Pino con una mano apoyada en las yemas', 'Стойка на руках, одна рука на пальцах', '单手指尖辅助倒立',
     'Clear 2 m all around. Open your legs, bring your weight over one hand, then lift the palm of the other one until only its fingertips touch the floor. They help you balance, they do not carry you. Keep the supporting arm locked and its shoulder pushed up to your ear. If you tip over, put the palm back down, then come out as from a free handstand. Stop if your wrist, fingers or shoulder hurt.',
     'Garde 2 m libres autour de toi. Ouvre les jambes, amène le poids au-dessus d''une main, puis décolle la paume de l''autre jusqu''à ne garder que le bout des doigts au sol. Ils t''aident à trouver l''équilibre, ils ne te portent pas. Garde le bras d''appui bien tendu, l''épaule poussée vers l''oreille. Si tu bascules, repose la paume, puis sors comme sur l''ATR libre. Arrête si ton poignet, tes doigts ou ton épaule font mal.',
     'Halte rundherum 2 m frei. Öffne die Beine, bring das Gewicht über eine Hand und heb die andere Handfläche an, bis nur noch die Fingerspitzen den Boden berühren. Sie helfen beim Gleichgewicht, sie tragen dich nicht. Halte den Stützarm gestreckt und schieb die Schulter zum Ohr. Wenn du kippst, setz die Handfläche wieder ab und steig aus wie beim freien Handstand. Hör auf, wenn Handgelenk, Finger oder Schulter wehtun.',
     'Deja 2 m libres a tu alrededor. Abre las piernas, lleva el peso encima de una mano y levanta la palma de la otra hasta que solo toquen el suelo las yemas de los dedos. Te ayudan a equilibrarte, no te sostienen. Mantén estirado el brazo de apoyo y el hombro empujado hacia la oreja. Si te vas, apoya la palma y sal como en el pino libre. Para si te duelen la muñeca, los dedos o el hombro.',
     'Оставь вокруг себя 2 м. Разведи ноги, перенеси вес на одну ладонь и приподними другую, пока пола не будут касаться только кончики пальцев. Они помогают держать равновесие, но не держат тебя. Опорная рука прямая, плечо тянется к уху. Если заваливаешься, опусти ладонь и выйди так же, как из свободной стойки. Остановись, если болят запястье, пальцы или плечо.',
     '四周留出 2 米空地。双腿分开，把重心移到一只手上，再抬起另一只手的手掌，只留指尖着地。指尖只帮你找平衡，不承重。支撑臂伸直，肩膀推向耳朵。快倒时先把手掌放回去，再像自由倒立那样下来。手腕、手指或肩膀疼就停下。',
     'hard', 'time', 1, 1, 'fingertip_handstand'),
    ('One-Arm Handstand', 'ATR à un bras', 'Einarmiger Handstand', 'Pino a una mano', 'Стойка на одной руке', '单臂倒立',
     'Clear 2 m all around. Start like the fingertip handstand, then let the fingers leave the floor for one second, and put them back. Keep your legs wide, the supporting arm locked, and look at that hand. One second is already a win: add them one by one. If you tip over, put the free hand down, then come out as from a free handstand. Stop as soon as your wrist or shoulder hurts, and rest the next day.',
     'Garde 2 m libres autour de toi. Pars comme pour l''ATR sur les doigts, puis laisse-les quitter le sol une seconde, et repose-les. Garde les jambes bien ouvertes, le bras d''appui tendu, et regarde cette main. Une seconde, c''est déjà gagné : ajoute des secondes une par une. Si tu bascules, repose la main libre, puis sors comme sur l''ATR libre. Arrête dès que ton poignet ou ton épaule fait mal, et repose-toi le lendemain.',
     'Halte rundherum 2 m frei. Beginne wie beim Handstand auf den Fingern, lass sie eine Sekunde lang vom Boden abheben und setz sie wieder ab. Halte die Beine weit offen, den Stützarm gestreckt, und schau auf diese Hand. Eine Sekunde ist schon ein Erfolg: Nimm eine nach der anderen dazu. Wenn du kippst, setz die freie Hand auf und steig aus wie beim freien Handstand. Hör auf, sobald Handgelenk oder Schulter wehtun, und ruh dich am nächsten Tag aus.',
     'Deja 2 m libres a tu alrededor. Empieza como en el pino sobre los dedos, deja que se despeguen del suelo un segundo y vuelve a apoyarlos. Mantén las piernas bien abiertas, el brazo de apoyo estirado y mira esa mano. Un segundo ya es un logro: suma de uno en uno. Si te vas, apoya la mano libre y sal como en el pino libre. Para en cuanto te duelan la muñeca o el hombro, y descansa al día siguiente.',
     'Оставь вокруг себя 2 м. Начни как стойку на пальцах, потом оторви их от пола на секунду и верни обратно. Ноги широко, опорная рука прямая, взгляд на эту ладонь. Одна секунда уже победа: прибавляй по одной. Если заваливаешься, поставь свободную ладонь и выйди так же, как из свободной стойки. Остановись, как только заболит запястье или плечо, и на следующий день отдохни.',
     '四周留出 2 米空地。先做指尖辅助倒立，再让手指离地一秒，然后放回去。双腿大大分开，支撑臂伸直，眼睛看着这只手。坚持一秒就是胜利：一秒一秒往上加。快倒时先放下空着的手，再像自由倒立那样下来。手腕或肩膀一疼就停下，第二天休息。',
     'hard', 'time', 1, 1, 'one_arm_handstand')
)
INSERT INTO `exercises` (`enName`, `frName`, `deName`, `esName`, `ruName`, `zhName`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `creator`, `difficulty`, `equipment`, `style`, `pattern`, `measure`, `secondsPerRep`, `perSide`, `imagePath`, `createdAt`, `updatedAt`)
SELECT en, fr, de, es, ru, zh, enD, frD, deD, esD, ruD, zhD,
    'Admin', level, 'none', 'calisthenics', 'push_vertical', unit, tempo, sides,
    'assets/images/exercises/' || image || '.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM added;
--> statement-breakpoint
WITH ladder(movement, below) AS (VALUES
    ('Elevated Pike Push-Up', 'Wall Handstand'),
    ('Negative Handstand Push-Up', 'Elevated Pike Push-Up'),
    ('Handstand Push-Up', 'Negative Handstand Push-Up'),
    ('Weight-Shift Handstand', 'Free Handstand'),
    ('Fingertip Handstand', 'Weight-Shift Handstand'),
    ('One-Arm Handstand', 'Fingertip Handstand')
)
UPDATE `exercises`
SET `prerequisiteExerciseId` = (
    SELECT b.`id` FROM ladder l JOIN `exercises` b ON b.`enName` = l.below AND b.`creator` = 'Admin'
    WHERE l.movement = `exercises`.`enName`)
WHERE `creator` = 'Admin' AND `enName` IN (SELECT movement FROM ladder);
--> statement-breakpoint
WITH worked(movement, position, muscle) AS (VALUES
    ('Elevated Pike Push-Up', 0, 'shoulder'),
    ('Elevated Pike Push-Up', 1, 'arms'),
    ('Negative Handstand Push-Up', 0, 'shoulder'),
    ('Negative Handstand Push-Up', 1, 'arms'),
    ('Weight-Shift Handstand', 0, 'shoulder'),
    ('Weight-Shift Handstand', 1, 'arms'),
    ('Fingertip Handstand', 0, 'shoulder'),
    ('Fingertip Handstand', 1, 'arms'),
    ('One-Arm Handstand', 0, 'shoulder'),
    ('One-Arm Handstand', 1, 'arms')
)
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT ex.`id`, w.muscle
FROM worked w
    JOIN `exercises` ex ON ex.`enName` = w.movement AND ex.`creator` = 'Admin'
ORDER BY ex.`id`, w.position;
--> statement-breakpoint
INSERT INTO `quests` (`enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `rounds`, `restSeconds`, `archetype`, `imagePath`, `createdAt`, `updatedAt`)
VALUES
    ('The Clockmaker''s Workshop', 'L''Atelier de l''horlogère', 'Die Werkstatt der Uhrmacherin', 'El taller de la relojera', 'Мастерская часовщицы', '钟表匠的工坊',
     'One movement, six short tries, and a real rest after each. That is how a balance is learned.',
     'Un seul mouvement, six essais courts, et un vrai repos après chacun. C''est comme ça qu''on apprend l''équilibre.',
     'Eine einzige Übung, sechs kurze Versuche und nach jedem eine echte Pause. So lernt man Gleichgewicht.',
     'Un solo movimiento, seis intentos cortos y un descanso de verdad después de cada uno. Así se aprende el equilibrio.',
     'Одно движение, шесть коротких попыток и настоящий отдых после каждой. Так и учатся равновесию.',
     '只练一个动作，短短试六次，每次之后好好休息。平衡就是这样练出来的。',
     'Admin', 6, 90, 'skill', 'assets/images/quests/clock_workshop.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('Behind the Clock Face', 'Derrière le cadran', 'Hinter dem Zifferblatt', 'Detrás de la esfera', 'За циферблатом', '钟面背后',
     'Up here the floor shakes a little at every tick. Find your balance and hold it.',
     'Là-haut, le plancher tremble un peu à chaque tic-tac. Trouve ton équilibre et garde-le.',
     'Hier oben bebt der Boden bei jedem Ticken ein wenig. Finde dein Gleichgewicht und halte es.',
     'Aquí arriba el suelo tiembla un poco con cada tictac. Busca el equilibrio y no lo sueltes.',
     'Здесь наверху пол слегка дрожит от каждого «тик-так». Поймай равновесие и удержи его.',
     '楼上的地板随着每一声滴答微微颤动。找到平衡，然后稳住。',
     'Admin', 3, 90, 'skill', 'assets/images/quests/clock_loft.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000);
--> statement-breakpoint
WITH slots(quest, movement, position, unit, low, high) AS (VALUES
    ('The Clockmaker''s Workshop', 'Free Handstand', 0, 'time', 5, 5),
    ('Behind the Clock Face', 'One-Arm Handstand', 0, 'time', 5, 5),
    ('Behind the Clock Face', 'L-Sit', 1, 'time', 10, 20),
    ('Behind the Clock Face', 'Handstand Push-Up', 2, 'reps', 1, 1)
)
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`)
SELECT qu.`id`, ex.`id`, s.position, s.unit, s.low, s.high
FROM slots s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `exercises` ex ON ex.`enName` = s.movement AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'On One Hand', 'Sur une main', 'Auf einer Hand', 'Sobre una mano', 'На одной руке', '单手撑起',
    'Longer without the wall, then your weight on one hand. It takes months, and you can play it again. Clear 2 m around you, and keep a rest day between two sessions for your wrists.',
    'Tiens plus longtemps sans le mur, puis passe ton poids sur une main. Ça prend des mois, et tu peux le refaire. Garde 2 m libres autour de toi, et un jour de repos entre deux séances pour tes poignets.',
    'Länger ohne Wand stehen, dann das Gewicht auf eine Hand bringen. Das dauert Monate, und du kannst es wiederholen. Halte rundherum 2 m frei und gönn deinen Handgelenken einen Ruhetag zwischen zwei Einheiten.',
    'Aguanta más sin la pared y luego lleva el peso a una mano. Lleva meses, y puedes repetirlo. Deja 2 m libres a tu alrededor y un día de descanso entre dos sesiones para tus muñecas.',
    'Дольше без стены, а потом вес на одну руку. На это уходят месяцы, и программу можно повторять. Оставь вокруг себя 2 м и день отдыха между тренировками, чтобы запястья восстановились.',
    '先离开墙撑得更久，再把重心移到一只手上。这需要几个月，可以反复练。四周留出 2 米空地，两次训练之间休息一天，让手腕恢复。',
    'Admin', 15, 'route', 1, 'assets/images/adventures/on_one_hand.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The Clockmaker''s Workshop' AND qu.`author` = 'Admin';
--> statement-breakpoint
WITH steps(position, quest, en, fr, de, es, ru, zh) AS (VALUES
    (0, 'The Clockmaker''s Workshop',
     'A little brass acrobat used to stand on one hand on top of the village clock. He fell off. The clockmaker is making a new one, and she needs a model.',
     'Un petit acrobate en laiton se tenait sur une main, en haut de l''horloge du village. Il est tombé. L''horlogère en fabrique un autre, et il lui faut un modèle.',
     'Oben auf der Dorfuhr stand ein kleiner Akrobat aus Messing auf einer Hand. Er ist heruntergefallen. Die Uhrmacherin baut einen neuen und braucht ein Modell.',
     'Un pequeño acróbata de latón hacía el pino con una mano en lo alto del reloj de la aldea. Se cayó. La relojera está haciendo otro y necesita un modelo.',
     'На верхушке деревенских часов стоял на одной руке маленький латунный акробат. Он упал. Часовщица делает нового, и ей нужен образец.',
     '村里大钟的顶上，原本有个单手倒立的黄铜小人。它掉下来了。钟表匠正在做一个新的，需要有人给她当模特。'),
    (1, 'Behind the Clock Face',
     'She takes you up behind the clock face, where he used to stand. The spot is as wide as one hand.',
     'Elle t''emmène derrière le cadran, là où il se tenait. La place est large comme une main.',
     'Sie nimmt dich mit hinter das Zifferblatt, wo er stand. Der Platz ist so breit wie eine Hand.',
     'Te lleva detrás de la esfera, donde estaba él. El sitio es tan ancho como una mano.',
     'Она ведёт тебя за циферблат, туда, где он стоял. Места там ровно на одну ладонь.',
     '她带你爬到钟面背后，小人原来站的地方。那里只有一只手掌那么宽。'),
    (2, 'The Upside-Down Attic',
     'She keeps her brass in the attic. The chairs are still on the ceiling, and nobody dares to take them down.',
     'Elle range son laiton au grenier. Les chaises sont toujours au plafond, et personne n''ose les décrocher.',
     'Ihr Messing lagert auf dem Dachboden. Die Stühle hängen noch an der Decke, und niemand traut sich, sie abzunehmen.',
     'La relojera guarda el latón en el desván. Las sillas siguen en el techo, y nadie se atreve a bajarlas.',
     'Латунь она хранит на чердаке. Стулья всё ещё на потолке, и никто не решается их снять.',
     '她的黄铜都放在阁楼里。椅子还在天花板上，谁也不敢去拿下来。'),
    (3, 'The Clockmaker''s Workshop',
     'The first brass acrobat has two left hands. She melts him down and asks you to start again.',
     'Le premier acrobate a deux mains gauches. Elle le fait fondre et te demande de recommencer.',
     'Der erste Akrobat hat zwei linke Hände. Sie schmilzt ihn ein und bittet dich, noch einmal anzufangen.',
     'El primer acróbata tiene dos manos izquierdas. Ella lo funde y te pide que vuelvas a empezar.',
     'У первого акробата две левые руки. Она его переплавляет и просит тебя начать заново.',
     '第一个铜人的两只手全是左手。她把它熔了，请你再来一遍。'),
    (4, 'Behind the Clock Face',
     'She measures your shoulder with a piece of string. It has to be right above the hand, or everything falls.',
     'Elle mesure ton épaule avec une ficelle. Elle doit être juste au-dessus de la main, sinon tout tombe.',
     'Sie misst deine Schulter mit einer Schnur. Sie muss genau über der Hand stehen, sonst fällt alles um.',
     'Te mide el hombro con un cordel. Tiene que estar justo encima de la mano, o todo se cae.',
     'Она меряет твоё плечо верёвочкой. Оно должно быть точно над ладонью, иначе всё упадёт.',
     '她用一根细绳量你的肩膀。肩膀必须正好在手的上方，不然就会倒。'),
    (5, 'The Upside-Down Attic',
     'The brass is heavier than it looks, so you carry it down one box at a time.',
     'Le laiton est plus lourd qu''il n''en a l''air, alors tu le descends une caisse après l''autre.',
     'Das Messing ist schwerer, als es aussieht, also trägst du es Kiste für Kiste hinunter.',
     'El latón pesa más de lo que parece, así que lo bajas caja a caja.',
     'Латунь тяжелее, чем кажется, и ты спускаешь её вниз ящик за ящиком.',
     '黄铜比看上去重。你一箱一箱把它搬下来。'),
    (6, 'The Clockmaker''s Workshop',
     'The second one stands for four seconds, then tips over. She is delighted: the first one never stood at all.',
     'Le deuxième tient quatre secondes, puis bascule. Elle est ravie : le premier n''a jamais tenu.',
     'Der zweite steht vier Sekunden und kippt dann um. Sie freut sich: Der erste stand überhaupt nie.',
     'El segundo aguanta cuatro segundos y se cae. Está encantada: el primero nunca se tuvo en pie.',
     'Второй стоит четыре секунды и падает. Она в восторге: первый не стоял вовсе.',
     '第二个站了四秒才倒。她高兴极了：第一个根本没站住过。'),
    (7, 'Behind the Clock Face',
     'She notices that your fingers never stop moving. She adds tiny springs to his.',
     'Elle remarque que tes doigts bougent sans arrêt. Elle ajoute de tout petits ressorts aux doigts de l''acrobate.',
     'Ihr fällt auf, dass deine Finger sich ständig bewegen. Die Finger des Akrobaten bekommen winzige Federn.',
     'Se da cuenta de que tus dedos no paran de moverse. A los de él les pone muelles diminutos.',
     'Она замечает, что твои пальцы всё время в движении. Его пальцам она добавляет крошечные пружинки.',
     '她发现你的手指一直在动，于是给铜人的手指装上了小小的弹簧。'),
    (8, 'The Upside-Down Attic',
     'You bring one chair down from the ceiling, and the clockmaker sits on it and says it is about time.',
     'Tu décroches une chaise du plafond, et l''horlogère s''assied dessus en disant qu''il était temps.',
     'Du holst einen Stuhl von der Decke. Die Uhrmacherin setzt sich darauf und sagt, das wurde auch Zeit.',
     'Bajas una silla del techo. La relojera se sienta y dice que ya era hora.',
     'Ты снимаешь с потолка один стул. Часовщица садится на него и говорит, что давно пора.',
     '你从天花板上取下一把椅子。钟表匠一屁股坐上去，说早该这样了。'),
    (9, 'The Clockmaker''s Workshop',
     'The third one stands! She puts him by the window. People stop in the street to look.',
     'Le troisième tient ! Elle le pose à la fenêtre. Dans la rue, les gens s''arrêtent pour le regarder.',
     'Der dritte steht. Sie stellt ihn ans Fenster, und die Leute bleiben auf der Straße stehen.',
     'El tercero aguanta. Lo pone en la ventana, y la gente se para en la calle a mirarlo.',
     'Третий стоит. Она ставит его на окно, и люди на улице останавливаются посмотреть.',
     '第三个站住了。她把它摆在窗边，街上的人都停下来看。'),
    (10, 'The Handler''s Vigil',
     'A light day: she polishes the brass while your wrists rest.',
     'Journée légère : elle polit le laiton pendant que tes poignets se reposent.',
     'Ein leichter Tag. Sie poliert das Messing, und deine Handgelenke ruhen sich aus.',
     'Día ligero. Ella pule el latón y tus muñecas descansan.',
     'Лёгкий день. Она полирует латунь, а твои запястья отдыхают.',
     '轻松的一天。她在打磨黄铜，你的手腕也歇一歇。'),
    (11, 'The Clockmaker''s Workshop',
     'Tonight he goes back on top of the clock. She wants one last look at you, to get his fingers right.',
     'Ce soir, il remonte en haut de l''horloge. Elle veut te regarder une dernière fois, pour bien faire ses doigts.',
     'Heute Abend kommt er wieder auf die Uhr. Sie will dir ein letztes Mal zusehen, damit seine Finger stimmen.',
     'Esta noche vuelve a lo alto del reloj. Quiere mirarte una última vez para que los dedos le queden bien.',
     'Сегодня вечером он вернётся на часы. Она хочет взглянуть на тебя в последний раз, чтобы пальцы вышли как надо.',
     '今晚它就要回到大钟顶上了。她想最后再看你一次，好把手指做对。')
)
INSERT INTO `adventure_steps` (`adventureId`, `stepIndex`, `questId`, `enNarrative`, `frNarrative`, `deNarrative`, `esNarrative`, `ruNarrative`, `zhNarrative`, `imagePath`, `createdAt`, `updatedAt`)
SELECT ad.`id`, s.position, qu.`id`, s.en, s.fr, s.de, s.es, s.ru, s.zh, qu.`imagePath`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM steps s
    JOIN `adventures` ad ON ad.`enTitle` = 'On One Hand' AND ad.`author` = 'Admin'
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin';
--> statement-breakpoint
UPDATE `adventure_steps` SET
    `enOutroNarrative` = 'The brass acrobat is back on the clock, and he looks a lot like you. Twelve sessions, and your hands know more than on the first day. You can play this again: it starts from your level.',
    `frOutroNarrative` = 'Le petit acrobate est de retour sur l''horloge, et il te ressemble beaucoup. Douze séances, et tes mains en savent plus que le premier jour. Tu peux recommencer : ça repart de ton niveau.',
    `deOutroNarrative` = 'Der kleine Akrobat steht wieder auf der Uhr, und er sieht dir sehr ähnlich. Zwölf Einheiten, und deine Hände können mehr als am ersten Tag. Du kannst das noch einmal spielen: Es beginnt auf deinem Niveau.',
    `esOutroNarrative` = 'El pequeño acróbata ha vuelto al reloj, y se parece mucho a ti. Doce sesiones, y tus manos saben más que el primer día. Puedes repetirlo: parte de tu nivel.',
    `ruOutroNarrative` = 'Маленький акробат снова на часах, и он очень похож на тебя. Двенадцать тренировок, и руки умеют больше, чем в первый день. Можно пройти ещё раз: всё начнётся с твоего уровня.',
    `zhOutroNarrative` = '黄铜小人回到了大钟上，长得很像你。十二次训练，你的双手比第一天会得更多了。可以重来：它会从你现在的水平开始。'
WHERE `stepIndex` = 11
  AND `adventureId` IN (SELECT `id` FROM `adventures` WHERE `enTitle` = 'On One Hand' AND `author` = 'Admin');
