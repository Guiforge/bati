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
-- nothing to gain, so these three open at 20. Cat-Cow opens each of them: the back moves before it
-- is held.
--
-- Both monsters are already painted, and both adventures come after the others (sortOrder): the
-- Forge reads a monster's weakness off its first adventure. The Golem resists a
-- muscle no quest of its programme leads with. The serpent is weak to Cat-Cow, which opens every
-- session, and resists the back: holds grow so much here that, weak to the back, it fell at the
-- eighth step of twelve.
--
-- Last, the pull-up programme of 0092: it stops calling itself a first chapter, since no second one
-- is planned, and The Well Rope gains a push, so that the chest works twice a week and not once.
-- The High Branch gives a round back and The Barn Beam fifteen seconds of rest (the type of
-- The Well Rope, which rests the same), so that no session runs past 25 minutes. The health of its
-- monster follows.
--
-- multi-migration-ok: 0092 and 0093 ship in the same version, and none of the three reads another's rows
-- except the description and the quest below, which 0092 wrote.
--
-- Additive otherwise. Movements are read under `creator = 'Admin'`, quests and adventures under
-- `author = 'Admin'`: a hero may have given theirs the same names.

INSERT INTO `quests` (`enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `rounds`, `restSeconds`, `archetype`, `imagePath`, `createdAt`, `updatedAt`)
VALUES
    ('The Forge Door', 'La Porte de la forge', 'Die Schmiedetür', 'La puerta de la forja', 'Дверь кузницы', '铁匠铺的门',
     'The door is heavy and the coal is waiting outside. Push, pull, and keep your back straight.',
     'La porte est lourde et le charbon attend dehors. Pousse, tire, et garde le dos droit.',
     'Die Tür ist schwer, und die Kohle wartet draußen. Drück, zieh, und halt den Rücken gerade.',
     'La puerta pesa y el carbón espera fuera. Empuja, tira y mantén la espalda recta.',
     'Дверь тяжёлая, а уголь ждёт снаружи. Толкай, тяни и держи спину прямо.',
     '门很沉，煤还在外面等着。推一把，拉一把，背要挺直。',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/forge_door.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Great Bellows', 'Le Grand Soufflet', 'Der große Blasebalg', 'El gran fuelle', 'Большие мехи', '大风箱',
     'The fire is low, so lean on the bellows with your whole upper body and hold it shut.',
     'Le feu baisse, alors appuie sur le soufflet de tout le haut du corps et tiens-le fermé.',
     'Das Feuer wird schwach, also stemm dich mit dem ganzen Oberkörper auf den Blasebalg und halt ihn zugedrückt.',
     'El fuego baja, así que apóyate en el fuelle con toda la parte de arriba del cuerpo y mantenlo cerrado.',
     'Огонь слабеет, так что навались на мехи всем корпусом и держи их сжатыми.',
     '火势小了，用整个上半身压住风箱，别让它弹开。',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/great_bellows.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Smith''s Anvil', 'L''Enclume du Forgeron', 'Der Amboss des Schmieds', 'El yunque del Herrero', 'Наковальня Кузнеца', '铁匠的铁砧',
     'The hammer wants your hands close together. Strike short, and breathe between two blows.',
     'Le marteau se tient les mains serrées. Frappe court, et souffle entre deux coups.',
     'Den Hammer hältst du mit beiden Händen dicht beieinander. Schlag kurz, und atme zwischen zwei Schlägen aus.',
     'El martillo se agarra con las manos bien juntas. Golpea corto, y suelta el aire entre golpe y golpe.',
     'Молот держат, сдвинув руки вплотную. Бей коротко и выдыхай между ударами.',
     '握锤时两只手要靠紧。短促地敲，两锤之间吐口气。',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/smiths_anvil.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Wick', 'La Mèche', 'Der Docht', 'La mecha', 'Фитиль', '灯芯',
     'A straight wick burns a long time, so stand tall and take the time to breathe.',
     'Une mèche droite brûle longtemps, alors redresse-toi et prends le temps de souffler.',
     'Ein gerader Docht brennt lange, also richte dich auf und nimm dir Zeit zum Durchatmen.',
     'Una mecha recta arde mucho tiempo, así que enderézate y respira con calma.',
     'Прямой фитиль горит долго, так что выпрямись и дыши не торопясь.',
     '灯芯直，才烧得久。站直身子，慢慢呼吸。',
     'Admin', 2, 30, 'mobility', 'assets/images/quests/the_wick.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The High Lantern', 'La Haute Lanterne', 'Die hohe Laterne', 'El farol alto', 'Высокий фонарь', '高处的灯笼',
     'It hangs at the very top of the porch. Stretch up to it, one side, then the other.',
     'Elle pend tout en haut du porche. Étire-toi jusqu''à elle, un côté, puis l''autre.',
     'Sie hängt ganz oben unter dem Vordach. Streck dich zu ihr hinauf, erst die eine Seite, dann die andere.',
     'Cuelga en lo más alto del porche. Estírate hasta él, primero un lado y luego el otro.',
     'Он висит под самой крышей крыльца. Тянись к нему одним боком, потом другим.',
     '它挂在门廊的最高处。伸展身体去够它，先一侧，再换另一侧。',
     'Admin', 2, 30, 'mobility', 'assets/images/quests/high_lantern.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Threshold Lantern', 'La Lanterne du seuil', 'Die Laterne an der Schwelle', 'El farol del umbral', 'Фонарь у порога', '门槛边的灯笼',
     'Get down close to the ground and light the step that everybody crosses.',
     'Descends près du sol et éclaire la marche que tout le monde franchit.',
     'Geh tief hinunter, nah an den Boden, und beleuchte die Stufe, über die alle gehen.',
     'Baja cerca del suelo e ilumina el escalón que pisa todo el mundo.',
     'Опустись к самой земле и освети ступеньку, по которой ходят все.',
     '俯身贴近地面，照亮那级人人都要踩的台阶。',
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
    ('The Wick', 'Cat-Cow', 0, 'time', 20, 35),
    ('The Wick', 'Warrior Pose', 1, 'time', 20, 35),
    ('The Wick', 'Standing Forward Fold', 2, 'time', 20, 35),
    ('The Wick', 'Cobra Stretch', 3, 'time', 20, 35),
    ('The High Lantern', 'Cat-Cow', 0, 'time', 20, 35),
    ('The High Lantern', 'World''s Greatest Stretch', 1, 'time', 20, 35),
    ('The High Lantern', 'Downward Dog', 2, 'time', 20, 35),
    ('The High Lantern', 'Thread the Needle', 3, 'time', 20, 35),
    ('The Threshold Lantern', 'Cat-Cow', 0, 'time', 20, 35),
    ('The Threshold Lantern', 'Warrior Pose', 1, 'time', 20, 35),
    ('The Threshold Lantern', 'Pigeon Pose', 2, 'time', 20, 35),
    ('The Threshold Lantern', 'Standing Forward Fold', 3, 'time', 20, 35)
)
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`)
SELECT qu.`id`, ex.`id`, s.position, s.unit, s.low, s.high
FROM slots s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `exercises` ex ON ex.`enName` = s.movement AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'The Last Nail', 'Le Dernier Clou', 'Der letzte Nagel', 'El último clavo', 'Последний гвоздь', '最后一颗钉子',
    'On the way from the wall to a real push-up, with a back to match. A sturdy table is all you need.',
    'Du mur vers la vraie pompe, et un dos qui suit. Une table solide suffit.',
    'Von der Wand zum richtigen Liegestütz, und der Rücken zieht mit. Ein stabiler Tisch genügt.',
    'De la pared a la flexión de verdad, y la espalda no se queda atrás. Basta con una mesa firme.',
    'От стены к настоящим отжиманиям, и спина не отстаёт. Хватит крепкого стола.',
    '从推墙练到真正的俯卧撑，背部也跟着练。有一张结实的桌子就够了。',
    'Admin', 9, 'boss', 1,
    'assets/images/adventures/last_nail.jpg', 'assets/images/bosses/iron_golem.jpg',
    1098, 'chest', 'legs', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The Forge Door' AND qu.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'The Evening Lanterns', 'Les Lanternes du soir', 'Die Abendlaternen', 'Los faroles del anochecer', 'Вечерние фонари', '傍晚的灯笼',
    'Hold each pose a little longer. Short sessions, no equipment.',
    'Tiens chaque posture un peu plus longtemps. Des séances courtes, sans matériel.',
    'Bleib in jeder Haltung etwas länger. Kurze Einheiten, ohne Geräte.',
    'Mantén cada postura un poco más. Sesiones cortas, sin material.',
    'Держи каждую позу чуть дольше. Короткие тренировки, без инвентаря.',
    '每个姿势多保持一会儿。训练很短，不需要器材。',
    'Admin', 10, 'boss', 1,
    'assets/images/adventures/evening_lanterns.jpg', 'assets/images/bosses/shadow_serpent.jpg',
    1265, 'abs', 'back', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The Wick' AND qu.`author` = 'Admin';
--> statement-breakpoint
WITH steps(adventure, position, quest, en, fr, de, es, ru, zh) AS (VALUES
    ('The Last Nail', 0, 'The Forge Door',
     'The Smith is counting his nails. A handful is missing, and the forge door was left open.',
     'Le Forgeron compte ses clous. Il en manque une poignée, et la porte de la forge est restée ouverte.',
     'Der Schmied zählt seine Nägel. Eine Handvoll fehlt, und die Tür der Schmiede stand offen.',
     'El Herrero cuenta sus clavos. Falta un puñado, y la puerta de la forja se quedó abierta.',
     'Кузнец считает гвозди. Горсти не хватает, а дверь кузницы осталась открытой.',
     '铁匠在数钉子。钉子少了一小把，铺子的门还敞着。'),
    ('The Last Nail', 1, 'The Great Bellows',
     'The fire went low overnight, and the Smith hands you the bellows.',
     'Le feu a baissé pendant la nuit, et le Forgeron te confie le soufflet.',
     'Das Feuer ist über Nacht heruntergebrannt, und der Schmied vertraut dir den Blasebalg an.',
     'El fuego ha bajado durante la noche, y el Herrero te confía el fuelle.',
     'За ночь огонь ослаб, и Кузнец доверяет тебе мехи.',
     '夜里火势弱了下去，铁匠把风箱交给了你。'),
    ('The Last Nail', 2, 'The Smith''s Anvil',
     'The Smith lends you his anvil to make the missing nails again.',
     'Le Forgeron te prête son enclume pour refaire les clous disparus.',
     'Der Schmied leiht dir seinen Amboss, damit du die verschwundenen Nägel neu schmiedest.',
     'El Herrero te presta su yunque para que vuelvas a hacer los clavos que faltan.',
     'Кузнец даёт тебе свою наковальню: пропавшие гвозди надо выковать заново.',
     '铁匠把铁砧借给你，好把丢了的钉子重新打出来。'),
    ('The Last Nail', 3, 'The Forge Door',
     'This time a hinge is gone. The door hangs crooked, and somebody has to hold it up.',
     'Cette fois, il manque une charnière. La porte pend de travers, il faut la soutenir.',
     'Diesmal fehlt ein Scharnier. Die Tür hängt schief, jemand muss sie stützen.',
     'Esta vez falta una bisagra. La puerta cuelga torcida y hay que sujetarla.',
     'На этот раз пропала петля. Дверь перекосило, её нужно придержать.',
     '这回少了一个铰链。门歪歪地挂着，得有人扶住它。'),
    ('The Last Nail', 4, 'The Great Bellows',
     'You know the rhythm by now. So does the fire.',
     'Tu connais le rythme, maintenant. Le feu aussi.',
     'Den Rhythmus kennst du inzwischen. Das Feuer auch.',
     'Ya conoces el ritmo. El fuego también.',
     'Ритм тебе уже знаком. Огню тоже.',
     '节奏你已经熟了，火也熟了。'),
    ('The Last Nail', 5, 'The Smith''s Anvil',
     'Somebody left a tin visiting card on the anvil, signed by a Baron.',
     'Quelqu''un a laissé sur l''enclume une carte de visite en tôle, signée d''un Baron.',
     'Jemand hat auf dem Amboss eine Visitenkarte aus Blech liegen lassen, unterschrieben von einem Baron.',
     'Alguien ha dejado en el yunque una tarjeta de visita de hojalata, firmada por un barón.',
     'Кто-то оставил на наковальне жестяную визитку с подписью какого-то барона.',
     '有人在铁砧上留了一张铁皮名片，落款是一位男爵。'),
    ('The Last Nail', 6, 'The Forge Door',
     'The Iron Baron is at the door. He wants all the iron in the village, and somewhere to put his coat.',
     'Le Baron de Fer est à la porte. Il réclame tout le fer du village, et un endroit où poser son manteau.',
     'Der Eisenbaron steht vor der Tür. Er verlangt alles Eisen im Dorf und einen Platz für seinen Mantel.',
     'El Barón de Hierro está en la puerta. Exige todo el hierro de la aldea, y un sitio donde dejar el abrigo.',
     'Железный Барон у дверей. Он требует всё железо деревни и место, куда повесить плащ.',
     '铁甲男爵到了门口。他要村里所有的铁，还要个放大衣的地方。'),
    ('The Last Nail', 7, 'The Great Bellows',
     'He finds the fire a bit small, so blow harder and let him sweat in his armour.',
     'Il trouve le feu un peu petit, alors souffle plus fort, qu''il ait chaud dans son armure.',
     'Er findet das Feuer etwas klein, also pump kräftiger, damit ihm in seiner Rüstung warm wird.',
     'El fuego le parece algo pequeño, así que dale más fuerte al fuelle y que pase calor en su armadura.',
     'Огонь, по его мнению, маловат, так что раздувай сильнее, пусть попарится в своих доспехах.',
     '他嫌火小了点。那就再加把劲鼓风，让他在盔甲里出出汗。'),
    ('The Last Nail', 8, 'The Smith''s Anvil',
     'He counts your nails out loud. Keep striking, he will lose his place.',
     'Il compte tes clous à voix haute. Continue de frapper, il va perdre le fil.',
     'Er zählt laut deine Nägel. Schlag weiter, er wird sich schon verzählen.',
     'Cuenta tus clavos en voz alta. Sigue golpeando, que acabará perdiendo la cuenta.',
     'Он вслух считает твои гвозди. Продолжай бить, он собьётся со счёта.',
     '他大声数着你的钉子。你只管接着敲，他会数乱的。'),
    ('The Last Nail', 9, 'The Handler''s Vigil',
     'Light day. Iron cools down too before it is used again.',
     'Journée légère. Le fer aussi refroidit avant de resservir.',
     'Ein leichter Tag. Auch Eisen kühlt ab, bevor es wieder gebraucht wird.',
     'Día ligero. El hierro también se enfría antes de volver a usarse.',
     'Лёгкий день. Железо тоже остывает, прежде чем снова пойти в дело.',
     '轻松的一天。铁也要先凉一凉，才好再用。'),
    ('The Last Nail', 10, 'The Great Bellows',
     'One last heat. The Baron steps back, his armour is starting to pinch.',
     'Dernière chauffe. Le Baron recule, son armure commence à le serrer.',
     'Ein letztes Mal einheizen. Der Baron weicht zurück, seine Rüstung wird ihm langsam eng.',
     'Aviva el fuego por última vez. El Barón retrocede, la armadura empieza a apretarle.',
     'Раздуй огонь в последний раз. Барон пятится, доспехи начинают ему жать.',
     '最后再烧旺一次。男爵往后退，盔甲开始勒得他难受。'),
    ('The Last Nail', 11, 'The Forge Door',
     'The same door as on the first day. Close it on him, there is one nail left to drive in.',
     'La même porte que le premier jour. Ferme-la devant lui, il reste un clou à planter.',
     'Dieselbe Tür wie am ersten Tag. Mach sie ihm vor der Nase zu, ein Nagel muss noch rein.',
     'La misma puerta que el primer día. Ciérrasela en las narices, queda un clavo por clavar.',
     'Та же дверь, что и в первый день. Закрой её у него перед носом, осталось забить один гвоздь.',
     '还是第一天那扇门。当着他的面关上，还剩一颗钉子要钉。'),
    ('The Evening Lanterns', 0, 'The Wick',
     'Night is falling earlier than usual, and the first lantern is yours to light.',
     'La nuit tombe plus tôt que d''habitude, et c''est toi qui allumes la première lanterne.',
     'Es wird früher dunkel als sonst, und die erste Laterne zündest du an.',
     'Anochece antes que de costumbre, y el primer farol lo enciendes tú.',
     'Темнеет раньше обычного, и первый фонарь зажигаешь ты.',
     '天黑得比平时早，第一盏灯笼由你来点。'),
    ('The Evening Lanterns', 1, 'The High Lantern',
     'The porch lantern went out without a breath of wind. Stretch up and light it again.',
     'La lanterne du porche s''est éteinte sans un souffle de vent. Étire-toi pour la rallumer.',
     'Die Laterne am Vordach ist ohne einen Windhauch ausgegangen. Streck dich und zünde sie wieder an.',
     'El farol del porche se ha apagado sin un soplo de viento. Estírate para volver a encenderlo.',
     'Фонарь на крыльце погас, хотя ветра не было. Потянись и зажги его снова.',
     '一丝风也没有，门廊的灯笼却灭了。伸展身体，把它重新点上。'),
    ('The Evening Lanterns', 2, 'The Threshold Lantern',
     'At the door, the shadow is longer than the house. Get down low and light the step.',
     'Devant la porte, l''ombre est plus longue que la maison. Descends près du sol et éclaire le seuil.',
     'Vor der Tür ist der Schatten länger als das Haus. Geh tief hinunter und beleuchte die Schwelle.',
     'Ante la puerta, la sombra es más larga que la casa. Baja cerca del suelo e ilumina el umbral.',
     'Тень у двери длиннее самого дома. Опустись к земле и освети порог.',
     '门前的影子比房子还长。俯身贴近地面，照亮门槛。'),
    ('The Evening Lanterns', 3, 'The Wick',
     'You light it again, and this time the wick holds better, like you.',
     'Tu rallumes, et cette fois la mèche tient mieux, comme toi.',
     'Die Laterne brennt wieder, und diesmal hält der Docht besser, so wie du.',
     'Enciendes otra vez el farol, y ahora la mecha aguanta mejor, como tú.',
     'Ты снова зажигаешь фонарь, и на этот раз фитиль держится лучше, как и ты.',
     '你又点上灯笼，这次灯芯撑得更久了，和你一样。'),
    ('The Evening Lanterns', 4, 'The High Lantern',
     'Something slid under the porch. Lift the lantern higher to see what it was.',
     'Quelque chose a glissé sous le porche. Lève la lanterne plus haut pour y voir clair.',
     'Unter dem Vordach ist etwas vorbeigeglitten. Heb die Laterne höher, dann siehst du mehr.',
     'Algo se ha deslizado bajo el porche. Levanta más el farol para ver bien.',
     'Что-то скользнуло под крыльцо. Подними фонарь выше, чтобы рассмотреть.',
     '有什么东西溜进了门廊底下。把灯笼举高些，好看个清楚。'),
    ('The Evening Lanterns', 5, 'The Threshold Lantern',
     'Your own shadow politely asks you to put the light out.',
     'Ton ombre te demande poliment d''éteindre la lumière.',
     'Dein eigener Schatten bittet dich höflich, das Licht auszumachen.',
     'Tu propia sombra te pide con educación que apagues la luz.',
     'Твоя собственная тень вежливо просит погасить свет.',
     '你自己的影子客气地请你把灯灭掉。'),
    ('The Evening Lanterns', 6, 'The Wick',
     'Nightcoil has moved in under your wall. She finds it far too bright.',
     'Ombre-Lovée s''est installée sous ton mur. Elle trouve qu''il fait beaucoup trop clair.',
     'Nachtschlinge ist unter deiner Mauer eingezogen. Sie findet es dort viel zu hell.',
     'Sombra Enroscada se ha instalado bajo tu muro. Le parece que hay demasiada luz.',
     'Ночная Змея поселилась под твоей стеной. По её мнению, здесь слишком светло.',
     '夜蟒搬到了你的墙根下。她嫌这里太亮了。'),
    ('The Evening Lanterns', 7, 'The High Lantern',
     'She stretches when you do. She is much longer, and she points it out.',
     'Elle s''étire en même temps que toi. Elle est bien plus longue, et elle te le fait remarquer.',
     'Sie streckt sich, wenn du dich streckst. Sie ist viel länger, und darauf weist sie dich auch hin.',
     'Se estira a la vez que tú. Es mucho más larga, y te lo hace notar.',
     'Она тянется вместе с тобой. Она куда длиннее и не забывает об этом напомнить.',
     '你伸展，她也跟着伸展。她的身子比你长多了，还特意说给你听。'),
    ('The Evening Lanterns', 8, 'The Threshold Lantern',
     'She is waiting for you to get up. Stay down there, she will be bored before you are.',
     'Elle attend que tu te relèves. Reste en bas, elle s''ennuiera avant toi.',
     'Sie wartet darauf, dass du aufstehst. Bleib unten, ihr wird eher langweilig als dir.',
     'Está esperando a que te levantes. Quédate abajo, se aburrirá antes que tú.',
     'Она ждёт, когда ты поднимешься. Оставайся внизу, ей надоест раньше, чем тебе.',
     '她在等你起身。你就待在下面，她会比你先觉得无聊。'),
    ('The Evening Lanterns', 9, 'The High Lantern',
     'The whole porch is lit, and she has one corner left, behind the barrel.',
     'Tout le porche est éclairé, et il lui reste un coin, derrière le tonneau.',
     'Unter dem Vordach ist alles hell, und ihr bleibt nur noch eine Ecke, hinter dem Fass.',
     'Todo el porche está iluminado, y solo le queda un rincón, detrás del barril.',
     'Всё крыльцо освещено, и ей остался один угол, за бочкой.',
     '整个门廊都亮了，她只剩一个角落，就在木桶后面。'),
    ('The Evening Lanterns', 10, 'The Threshold Lantern',
     'You light the step, and she has to come out. Breathe, there is no hurry.',
     'Tu éclaires le seuil, et elle doit sortir. Respire, rien ne presse.',
     'Du beleuchtest die Schwelle, und sie muss heraus. Atme durch, es eilt nicht.',
     'Iluminas el umbral, y a ella no le queda otra que salir. Respira, no hay prisa.',
     'Ты освещаешь порог, и ей приходится выползти. Дыши, спешить некуда.',
     '你照亮了门槛，她只好出来。喘口气，不着急。'),
    ('The Evening Lanterns', 11, 'The Wick',
     'The same wick as on the first evening. The flame holds still, and the shadow has nowhere left to go.',
     'La même mèche que le premier soir. La flamme ne bouge plus, et l''ombre n''a plus de place.',
     'Derselbe Docht wie am ersten Abend. Die Flamme steht still, und für den Schatten ist kein Platz mehr.',
     'La misma mecha que la primera noche. La llama ya no se mueve, y a la sombra no le queda sitio.',
     'Тот же фитиль, что и в первый вечер. Пламя больше не дрожит, и тени не осталось места.',
     '还是第一晚那根灯芯。火苗不再晃动，影子也没地方待了。')
)
INSERT INTO `adventure_steps` (`adventureId`, `stepIndex`, `questId`, `enNarrative`, `frNarrative`, `deNarrative`, `esNarrative`, `ruNarrative`, `zhNarrative`, `imagePath`, `createdAt`, `updatedAt`)
SELECT ad.`id`, s.position, qu.`id`, s.en, s.fr, s.de, s.es, s.ru, s.zh, qu.`imagePath`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM steps s
    JOIN `adventures` ad ON ad.`enTitle` = s.adventure AND ad.`author` = 'Admin'
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin';
--> statement-breakpoint
UPDATE `adventures` SET
    `bossTotalHp` = 1260,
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
--> statement-breakpoint
UPDATE `quests` SET `rounds` = 3 WHERE `enTitle` = 'The High Branch' AND `author` = 'Admin';
--> statement-breakpoint
UPDATE `quests` SET `restSeconds` = 75, `archetype` = 'hypertrophy' WHERE `enTitle` = 'The Barn Beam' AND `author` = 'Admin';
