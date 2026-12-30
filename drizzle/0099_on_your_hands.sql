-- The handstand series: On Your Hands, then Head Down, on the recipe of 0097. Twelve steps, three
-- quests that come back, the first quest again at the end, and one light day.
--
-- Four rungs are added, all holds. None is a root: a movement with nothing under it opens a seventh
-- tree on the Paths screen, which has six paintings.
--   Reverse Crunch   > Frog Stand > Planche Lean > Tuck Planche (moved, it stood above the L-Sit)
--   Wall Handstand   > Free Handstand
--   Hollow Body Hold > Heels-Down L-Sit > Tuck L-Sit
-- The frog stands on the core tree's second rung and not on Dead Bug, or a beginner would be served
-- Dead Bug twice in one session. No session and no record moves with the Tuck Planche.
--
-- The third quest of each chapter rests the wrists: one handstand, then legs and the back.
-- Both monsters are weak on legs, the one muscle that does not work in every session. Their health is
-- what the last step alone can finish at the three levels (`content-invariants`).
--
-- The Handstand Push-Up card is rewritten: a hero reaches it from a hold, which says nothing of their
-- pressing strength, and it named no cushion, no way out and no reason to stop.
--
-- Movements are read under `creator = 'Admin'`, quests and adventures under `author = 'Admin'`: a hero
-- may have given theirs the same names.

INSERT INTO `exercises` (`enName`, `frName`, `deName`, `esName`, `ruName`, `zhName`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `creator`, `difficulty`, `equipment`, `style`, `pattern`, `measure`, `secondsPerRep`, `imagePath`, `prerequisiteExerciseId`, `createdAt`, `updatedAt`)
SELECT 'Frog Stand', 'Grenouille', 'Froschstand', 'Postura de la rana', 'Стойка лягушки', '蛙立',
    'Put a cushion on the floor in front of your head. Crouch, hands flat at shoulder width, fingers spread, elbows bent, and rest your knees on the backs of your upper arms, just above the elbows. Look ahead and lean forward slowly until your feet leave the floor. Don''t jump into it. If you tip, put your feet back down. Stop if your wrists hurt.',
    'Pose un coussin au sol, là où ta tête arriverait si tu basculais. Accroupis-toi, mains à plat à largeur d''épaules, doigts écartés, coudes pliés, et pose les genoux sur l''arrière des bras, juste au-dessus des coudes. Regarde devant toi et penche-toi doucement jusqu''à ce que les pieds décollent. Ne saute pas. Si tu bascules, repose les pieds. Arrête si tes poignets font mal.',
    'Leg ein Kissen vor deinen Kopf auf den Boden. Geh in die Hocke, Hände schulterbreit flach, Finger gespreizt, Ellbogen gebeugt, und leg die Knie hinten auf die Oberarme, knapp über den Ellbogen. Schau nach vorn und lehn dich langsam vor, bis die Füße abheben. Spring nicht hinein. Wenn du kippst, setz die Füße wieder ab. Hör auf, wenn die Handgelenke wehtun.',
    'Pon un cojín en el suelo delante de la cabeza. En cuclillas, apoya las manos planas a la anchura de los hombros, con los dedos separados y los codos doblados, y coloca las rodillas sobre la parte de atrás de los brazos, justo encima de los codos. Mira al frente e inclínate despacio hasta que los pies se despeguen. No saltes. Si te vas hacia delante, baja los pies. Para si te duelen las muñecas.',
    'Положи подушку на пол перед головой. Присядь, ладони плоско на ширине плеч, пальцы расставлены, локти согнуты, и поставь колени на заднюю поверхность рук, чуть выше локтей. Смотри вперёд и медленно наклоняйся, пока стопы не оторвутся от пола. Не прыгай. Если заваливаешься, верни стопы на пол. Остановись, если болят запястья.',
    '在头前方的地上放一个垫子。蹲下，双手平放、与肩同宽，手指张开，肘部弯曲，把膝盖搭在上臂后侧、手肘稍上方。眼睛看前方，慢慢前倾，直到双脚离地。不要跳起来。快倒时把脚放回地面。手腕疼就停下。',
    'Admin', 'medium', 'none', 'calisthenics', 'push_horizontal', 'time', 1,
    'assets/images/exercises/frog_stand.jpg',
    ex.`id`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `exercises` ex
WHERE ex.`enName` = 'Reverse Crunch' AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `exercises` (`enName`, `frName`, `deName`, `esName`, `ruName`, `zhName`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `creator`, `difficulty`, `equipment`, `style`, `pattern`, `measure`, `secondsPerRep`, `imagePath`, `prerequisiteExerciseId`, `createdAt`, `updatedAt`)
SELECT 'Planche Lean', 'Planche inclinée', 'Vorgelehnte Planche', 'Planche inclinada', 'Планш с наклоном', '前倾俄式支撑',
    'Start at the top of a push-up, arms straight. Push the floor away and move your shoulders forward, past your wrists, a little at a time. Keep one straight line from head to heels: if your hips rise or sag, come back a little. Your elbows never bend. To finish, move your shoulders back slowly. Stop if your wrists or elbows hurt.',
    'Pars en haut d''une pompe, bras tendus. Pousse le sol et avance les épaules devant les poignets, petit à petit. Garde une ligne droite de la tête aux talons : si les fesses montent ou descendent, recule un peu. Les coudes ne plient jamais. Pour finir, recule doucement les épaules. Arrête si tes poignets ou tes coudes font mal.',
    'Beginne oben im Liegestütz, Arme gestreckt. Drück den Boden weg und schieb die Schultern Stück für Stück vor die Handgelenke. Halte eine gerade Linie vom Kopf bis zu den Fersen: Wenn die Hüfte steigt oder absinkt, geh etwas zurück. Die Ellbogen beugen sich nie. Zum Schluss schieb die Schultern langsam zurück. Hör auf, wenn Handgelenke oder Ellbogen wehtun.',
    'Empieza en lo alto de una flexión, con los brazos estirados. Empuja el suelo y adelanta los hombros por delante de las muñecas, poco a poco. Mantén una línea recta de la cabeza a los talones: si la cadera sube o se hunde, retrocede un poco. Los codos no se doblan nunca. Para acabar, lleva los hombros atrás despacio. Para si te duelen las muñecas o los codos.',
    'Начни с верхней точки отжимания, руки прямые. Толкай пол и понемногу выводи плечи вперёд, за линию запястий. Держи прямую линию от головы до пяток: если таз поднимается или провисает, немного вернись назад. Локти не сгибаются. В конце медленно отведи плечи назад. Остановись, если болят запястья или локти.',
    '从俯卧撑的最高点开始，手臂伸直。用力推地，让肩膀一点点前移，超过手腕。从头到脚跟保持一条直线：臀部抬高或下沉时，就往回收一点。肘部始终不弯。结束时慢慢把肩膀收回。手腕或肘部疼就停下。',
    'Admin', 'medium', 'none', 'calisthenics', 'push_horizontal', 'time', 1,
    'assets/images/exercises/planche_lean.jpg',
    ex.`id`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `exercises` ex
WHERE ex.`enName` = 'Frog Stand' AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `exercises` (`enName`, `frName`, `deName`, `esName`, `ruName`, `zhName`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `creator`, `difficulty`, `equipment`, `style`, `pattern`, `measure`, `secondsPerRep`, `imagePath`, `prerequisiteExerciseId`, `createdAt`, `updatedAt`)
SELECT 'Free Handstand', 'ATR libre', 'Freier Handstand', 'Pino libre', 'Свободная стойка на руках', '自由倒立',
    'Learn the way out first: clear 2 m all around and kick up gently. When you tip past your hands, step one hand forward, turn your hips and bring your feet down to the side, one after the other. Practise it five times. Then try to hold: arms straight, eyes between your hands, fingers digging into the floor so you don''t tip over. A few seconds count: watch your record go up. Stop if your wrists hurt.',
    'Apprends d''abord à sortir : garde 2 m libres autour de toi et monte doucement. Quand tu bascules au-delà des mains, avance une main, tourne les hanches et pose les pieds sur le côté, l''un après l''autre. Entraîne-toi cinq fois. Ensuite, cherche à tenir : bras tendus, regard entre les mains, doigts qui agrippent le sol pour ne pas basculer. Quelques secondes comptent : regarde ton record monter. Arrête si tes poignets font mal.',
    'Lern zuerst den Ausstieg: Halte rundherum 2 m frei und schwing sanft hoch. Wenn du über die Hände hinauskippst, setz eine Hand nach vorn, dreh die Hüfte und setz die Füße nacheinander seitlich ab. Üb das fünfmal. Dann versuch zu halten: Arme gestreckt, Blick zwischen die Hände, die Finger krallen sich in den Boden, damit du nicht überkippst. Ein paar Sekunden zählen: Sieh zu, wie dein Rekord steigt. Hör auf, wenn die Handgelenke wehtun.',
    'Aprende primero a salir: deja 2 m libres a tu alrededor y sube con suavidad. Cuando te pases de las manos, adelanta una mano, gira la cadera y baja los pies hacia un lado, uno tras otro. Practícalo cinco veces. Después intenta aguantar: brazos estirados, mirada entre las manos y dedos que se clavan en el suelo para no volcar. Unos segundos cuentan: mira cómo sube tu récord. Para si te duelen las muñecas.',
    'Сначала научись выходить: оставь вокруг себя 2 м и поднимайся мягко. Когда тебя переваливает за ладони, переставь одну руку вперёд, поверни таз и опусти ноги вбок, одну за другой. Потренируй это пять раз. Потом пробуй держать: руки прямые, взгляд между ладонями, пальцы впиваются в пол, чтобы не перевалиться. Несколько секунд уже считаются: смотри, как растёт рекорд. Остановись, если болят запястья.',
    '先学会怎么下来：四周留出 2 米空地，轻轻蹬起。当身体倒过双手时，一只手向前挪一步，转动髋部，双脚先后落向侧面。先练五次。然后再试着停住：手臂伸直，目光看双手之间，手指用力抓地，别翻过去。几秒也算数，看着纪录慢慢变长。手腕疼就停下。',
    'Admin', 'hard', 'none', 'calisthenics', 'push_vertical', 'time', 1,
    'assets/images/exercises/free_handstand.jpg',
    ex.`id`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `exercises` ex
WHERE ex.`enName` = 'Wall Handstand' AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `exercises` (`enName`, `frName`, `deName`, `esName`, `ruName`, `zhName`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `creator`, `difficulty`, `equipment`, `style`, `pattern`, `measure`, `secondsPerRep`, `imagePath`, `prerequisiteExerciseId`, `createdAt`, `updatedAt`)
SELECT 'Heels-Down L-Sit', 'L-Sit talons au sol', 'L-Sitz mit Fersen am Boden', 'L-sit con talones en el suelo', 'Уголок с опорой на пятки', '脚跟着地直角支撑',
    'Sit with your legs straight in front of you and your hands flat beside your hips. Push down with straight arms until your seat leaves the floor, and leave your heels on it. Push your shoulders down, away from your ears: that is what lifts you. If the backs of your legs pull, bend your knees a little. Stop if your wrists hurt.',
    'Assieds-toi jambes tendues devant toi, mains à plat à côté des hanches. Pousse, bras tendus, jusqu''à décoller les fesses, et laisse les talons au sol. Pousse les épaules vers le bas, loin des oreilles : c''est ce qui te soulève. Si l''arrière des jambes tire, plie un peu les genoux. Arrête si tes poignets font mal.',
    'Setz dich mit gestreckten Beinen hin, die Hände flach neben der Hüfte. Drück mit geraden Armen, bis das Gesäß abhebt, und lass die Fersen am Boden. Drück die Schultern nach unten, weg von den Ohren: Das hebt dich an. Wenn es hinten in den Beinen zieht, beug die Knie ein wenig. Hör auf, wenn die Handgelenke wehtun.',
    'Siéntate con las piernas estiradas y las manos planas junto a la cadera. Empuja con los brazos estirados hasta despegar el trasero y deja los talones en el suelo. Empuja los hombros hacia abajo, lejos de las orejas: eso es lo que te levanta. Si te tira la parte de atrás de las piernas, dobla un poco las rodillas. Para si te duelen las muñecas.',
    'Сядь, ноги прямо перед собой, ладони плоско рядом с бёдрами. Толкай пол прямыми руками, пока таз не оторвётся, а пятки оставь на полу. Опускай плечи вниз, подальше от ушей: именно это тебя поднимает. Если тянет заднюю поверхность бедра, слегка согни ноги. Остановись, если болят запястья.',
    '双腿向前伸直坐好，双手平放在髋部两侧。手臂伸直往下推，直到臀部离地，脚跟留在地上。肩膀往下压，远离耳朵：把你撑起来的就是这个动作。大腿后侧拉得紧，就稍微弯一点膝盖。手腕疼就停下。',
    'Admin', 'medium', 'none', 'calisthenics', 'core', 'time', 1,
    'assets/images/exercises/heels_l_sit.jpg',
    ex.`id`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `exercises` ex
WHERE ex.`enName` = 'Hollow Body Hold' AND ex.`creator` = 'Admin';
--> statement-breakpoint
WITH worked(movement, position, muscle) AS (VALUES
    ('Frog Stand', 0, 'shoulder'),
    ('Frog Stand', 1, 'arms'),
    ('Frog Stand', 2, 'abs'),
    ('Planche Lean', 0, 'shoulder'),
    ('Planche Lean', 1, 'abs'),
    ('Planche Lean', 2, 'arms'),
    ('Free Handstand', 0, 'shoulder'),
    ('Free Handstand', 1, 'arms'),
    ('Heels-Down L-Sit', 0, 'abs'),
    ('Heels-Down L-Sit', 1, 'arms')
)
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT ex.`id`, w.muscle
FROM worked w
    JOIN `exercises` ex ON ex.`enName` = w.movement AND ex.`creator` = 'Admin'
ORDER BY ex.`id`, w.position;
--> statement-breakpoint
UPDATE `exercises`
SET `prerequisiteExerciseId` = (SELECT `id` FROM `exercises` WHERE `enName` = 'Planche Lean' AND `creator` = 'Admin')
WHERE `enName` = 'Tuck Planche' AND `creator` = 'Admin';
--> statement-breakpoint
UPDATE `exercises`
SET `prerequisiteExerciseId` = (SELECT `id` FROM `exercises` WHERE `enName` = 'Heels-Down L-Sit' AND `creator` = 'Admin')
WHERE `enName` = 'Tuck L-Sit' AND `creator` = 'Admin';
--> statement-breakpoint
UPDATE `exercises` SET
    `enDescription` = 'Put a cushion under your head. Kick up into a handstand against a wall, then bend your elbows and go down slowly, only as far as you can push back up: a few centimetres are enough at first. With practice, your head lightly touches the cushion. If your arms give way, bring one foot down, then the other. Stop if your neck, wrists or shoulders hurt.',
    `frDescription` = 'Pose un coussin sous ta tête. Monte en équilibre contre un mur, puis plie les coudes et descends lentement, seulement jusqu''où tu peux remonter : quelques centimètres suffisent au début. Avec le temps, la tête effleure le coussin. Si tes bras lâchent, repose un pied, puis l''autre. Arrête si ta nuque, tes poignets ou tes épaules font mal.',
    `deDescription` = 'Leg ein Kissen unter deinen Kopf. Schwing dich an einer Wand in den Handstand, beug die Ellbogen und senk dich langsam ab, nur so weit, wie du dich wieder hochdrücken kannst: Am Anfang reichen ein paar Zentimeter. Mit der Zeit berührt der Kopf leicht das Kissen. Wenn die Arme nachgeben, setz erst einen Fuß ab, dann den anderen. Hör auf, wenn Nacken, Handgelenke oder Schultern wehtun.',
    `esDescription` = 'Pon un cojín debajo de la cabeza. Sube al pino contra una pared, dobla los codos y baja despacio, solo hasta donde puedas volver a subir: al principio bastan unos centímetros. Con el tiempo, la cabeza roza el cojín. Si los brazos ceden, baja un pie y luego el otro. Para si te duelen el cuello, las muñecas o los hombros.',
    `ruDescription` = 'Положи под голову подушку. Встань на руки у стены, согни локти и медленно опускайся, но только настолько, чтобы суметь подняться: сначала хватит нескольких сантиметров. Со временем голова слегка коснётся подушки. Если руки слабеют, опусти одну ногу, потом другую. Остановись, если болят шея, запястья или плечи.',
    `zhDescription` = '在头下方放一个垫子。靠墙倒立，屈肘慢慢下放，只降到你还能推起来的位置：刚开始几厘米就够。练久了，头会轻触垫子。手臂撑不住时，先放下一只脚，再放下另一只。脖子、手腕或肩膀疼就停下。',
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `enName` = 'Handstand Push-Up' AND `creator` = 'Admin';
--> statement-breakpoint
-- The French name is a gymnast's word, and nothing in the app said what it stands for.
UPDATE `exercises`
SET `frDescription` = 'ATR veut dire « appui tendu renversé » : l''équilibre sur les mains. ' || `frDescription`,
    `updatedAt` = strftime('%s', 'now') * 1000
WHERE `enName` = 'Wall Handstand' AND `creator` = 'Admin';
--> statement-breakpoint
-- The locked arms carry it, as on the rungs on either side.
INSERT INTO `exercise_muscles` (`exerciseId`, `muscle`)
SELECT ex.`id`, 'arms' FROM `exercises` ex WHERE ex.`enName` = 'Tuck L-Sit' AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `quests` (`enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `rounds`, `restSeconds`, `archetype`, `imagePath`, `createdAt`, `updatedAt`)
VALUES
    ('The Mill Wall', 'Le Mur du moulin', 'Die Mühlenwand', 'El muro del molino', 'Стена мельницы', '磨坊的墙',
     'The mill wall is smooth and solid. Stand on your hands against it, then come back to the floor.',
     'Le mur du moulin est lisse et solide. Monte sur les mains contre lui, puis reviens au sol.',
     'Die Mühlenwand ist glatt und fest. Geh an ihr in den Handstand, dann arbeite am Boden weiter.',
     'El muro del molino es liso y firme. Haz el pino contra él y luego vuelve al suelo.',
     'Стена мельницы гладкая и крепкая. Встань у неё на руки, потом вернись на пол.',
     '磨坊的墙又平又结实。靠着它倒立，再回到地面。',
     'Admin', 3, 90, 'skill', 'assets/images/quests/mill_wall.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Windy Jetty', 'Le Ponton', 'Der Steg im Wind', 'El embarcadero', 'Причал на ветру', '风中的栈桥',
     'The jetty rocks in the wind. Arms straight, lean forward without letting anything bend.',
     'Le ponton bouge avec le vent. Bras tendus, penche-toi en avant sans rien plier.',
     'Der Steg schwankt im Wind. Arme gestreckt, lehn dich vor, ohne etwas zu beugen.',
     'El embarcadero se mueve con el viento. Con los brazos estirados, inclínate sin doblar nada.',
     'Причал качается на ветру. Руки прямые, наклоняйся вперёд и ничего не сгибай.',
     '栈桥在风里摇晃。手臂伸直，身体前倾，哪里都别弯。',
     'Admin', 3, 90, 'skill', 'assets/images/quests/windy_jetty.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Mill Steps', 'L''Escalier du moulin', 'Die Mühlentreppe', 'La escalera del molino', 'Лестница мельницы', '磨坊的楼梯',
     'The flour sacks go upstairs: find your balance first, then work your legs and your back.',
     'Les sacs de farine montent à l''étage : trouve d''abord l''équilibre, puis fais travailler les jambes et le dos.',
     'Die Mehlsäcke müssen nach oben. Finde zuerst dein Gleichgewicht, dann arbeiten Beine und Rücken.',
     'Los sacos de harina van arriba. Busca primero el equilibrio y luego trabaja las piernas y la espalda.',
     'Мешки с мукой нужно поднять наверх. Сначала поймай равновесие, потом поработай ногами и спиной.',
     '面粉袋要搬上楼。先找到平衡，再练腿和背。',
     'Admin', 3, 90, 'strength', 'assets/images/quests/mill_steps.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Night Porch', 'Le Porche', 'Die Veranda bei Nacht', 'El porche de noche', 'Ночное крыльцо', '夜里的门廊',
     'There is room in front of the porch. Look for your balance there, then keep your arms straight.',
     'Il y a de la place devant le porche. Cherche l''équilibre, puis garde les bras tendus.',
     'Vor der Veranda ist Platz. Finde dort dein Gleichgewicht, dann halte die Arme gestreckt.',
     'Hay sitio delante del porche. Busca allí el equilibrio y luego mantén los brazos estirados.',
     'Перед крыльцом есть место. Поймай там равновесие, потом держи руки прямыми.',
     '门廊前面很宽敞。在那里找到平衡，然后一直伸直手臂。',
     'Admin', 3, 90, 'skill', 'assets/images/quests/night_porch.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Low Beam', 'La Poutre basse', 'Der niedrige Balken', 'La viga baja', 'Низкая балка', '矮横梁',
     'The cellar beam is very low. Lift your feet off the floor and stay small.',
     'La poutre de la cave est très basse. Décolle les pieds du sol et reste tout petit.',
     'Der Balken im Keller ist sehr niedrig. Heb die Füße vom Boden und mach dich klein.',
     'La viga de la bodega está muy baja. Levanta los pies del suelo y hazte una bola.',
     'Балка в подвале совсем низкая. Оторви стопы от пола и сгруппируйся.',
     '地窖的横梁很矮。双脚离地，把身体缩小。',
     'Admin', 3, 90, 'skill', 'assets/images/quests/low_beam.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Upside-Down Attic', 'Le Grenier à l''envers', 'Der verkehrte Dachboden', 'El desván del revés', 'Чердак вверх дном', '颠倒的阁楼',
     'Find your balance under the chairs on the ceiling, then work your legs and your back.',
     'Trouve l''équilibre sous les chaises du plafond, puis fais travailler les jambes et le dos.',
     'Auf diesem Dachboden stehen die Stühle an der Decke. Finde dein Gleichgewicht, dann arbeiten Beine und Rücken.',
     'En este desván, las sillas están en el techo. Busca el equilibrio y luego trabaja las piernas y la espalda.',
     'На этом чердаке стулья стоят на потолке. Поймай равновесие, потом поработай ногами и спиной.',
     '这间阁楼的椅子都立在天花板上。先找到平衡，再练腿和背。',
     'Admin', 3, 90, 'strength', 'assets/images/quests/ceiling_attic.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000);
--> statement-breakpoint
WITH slots(quest, movement, position, unit, low, high) AS (VALUES
    ('The Mill Wall', 'Wall Handstand', 0, 'time', 20, 30),
    ('The Mill Wall', 'Frog Stand', 1, 'time', 5, 10),
    ('The Mill Wall', 'Tuck L-Sit', 2, 'time', 10, 20),
    ('The Windy Jetty', 'Planche Lean', 0, 'time', 20, 30),
    ('The Windy Jetty', 'Wall Handstand', 1, 'time', 20, 30),
    ('The Windy Jetty', 'Heels-Down L-Sit', 2, 'time', 10, 20),
    ('The Mill Steps', 'Wall Handstand', 0, 'time', 20, 30),
    ('The Mill Steps', 'Bulgarian Split Squat', 1, 'reps', 8, 10),
    ('The Mill Steps', 'Superman W', 2, 'reps', 10, 15),
    ('The Night Porch', 'Free Handstand', 0, 'time', 5, 5),
    ('The Night Porch', 'L-Sit', 1, 'time', 10, 20),
    ('The Night Porch', 'Planche Lean', 2, 'time', 20, 30),
    ('The Low Beam', 'Tuck Planche', 0, 'time', 5, 10),
    ('The Low Beam', 'Handstand Push-Up', 1, 'reps', 1, 1),
    ('The Low Beam', 'L-Sit', 2, 'time', 10, 20),
    ('The Upside-Down Attic', 'Free Handstand', 0, 'time', 5, 5),
    ('The Upside-Down Attic', 'Pistol Squat', 1, 'reps', 4, 6),
    ('The Upside-Down Attic', 'Superman W', 2, 'reps', 10, 12)
)
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`)
SELECT qu.`id`, ex.`id`, s.position, s.unit, s.low, s.high
FROM slots s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `exercises` ex ON ex.`enName` = s.movement AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'On Your Hands', 'Sur les mains', 'Auf den Händen', 'Sobre las manos', 'На руках', '双手撑起',
    'Learn to hold yourself on your hands, against a wall. New to training? You will start with push-ups, so play The Last Nail first. Keep a rest day between two sessions.',
    'Apprends à tenir sur les mains, contre un mur. Si tu débutes, tu commenceras par des pompes : fais d''abord l''aventure « Le Dernier Clou ». Garde un jour de repos entre deux séances.',
    'Lerne, dich an einer Wand auf den Händen zu halten. Du fängst gerade erst an? Dann beginnst du mit Liegestützen: Spiel zuerst „Der letzte Nagel“. Lass einen Ruhetag zwischen zwei Einheiten.',
    'Aprende a sostenerte sobre las manos, contra una pared. Si empiezas de cero, harás flexiones al principio: juega antes «El último clavo». Deja un día de descanso entre dos sesiones.',
    'Научись стоять на руках у стены. Если это твои первые тренировки, начнёшь с отжиманий: сначала пройди «Последний гвоздь». Оставляй день отдыха между тренировками.',
    '学会靠墙用双手撑住身体。如果刚开始训练，你会先做俯卧撑：建议先玩“最后一颗钉子”。两次训练之间休息一天。',
    'Admin', 13, 'boss', 1,
    'assets/images/adventures/on_your_hands.jpg', 'assets/images/bosses/wind_wraith.jpg',
    920, 'legs', 'abs', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The Mill Wall' AND qu.`author` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `enDescription`, `frDescription`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'Head Down', 'La tête en bas', 'Kopfüber', 'Cabeza abajo', 'Вниз головой', '头朝下',
    'From the wall to a handstand without it. No equipment, but keep room around you. Keep a rest day between two sessions: The Evening Lanterns loosens you up on those days.',
    'Passe de l''équilibre contre un mur à l''équilibre sans le mur. Sans matériel, mais il te faut de la place autour de toi. Garde un jour de repos entre deux séances : « Les Lanternes du soir » t''assouplissent ces jours-là.',
    'Von der Wand zum freien Handstand. Ohne Geräte, aber du brauchst Platz um dich herum. Lass einen Ruhetag zwischen zwei Einheiten: „Die Abendlaternen“ machen dich an diesen Tagen beweglicher.',
    'De la pared al pino sin pared. Sin material, pero necesitas espacio a tu alrededor. Deja un día de descanso entre dos sesiones: «Los faroles del anochecer» te ayudan a soltarte esos días.',
    'От стойки у стены к стойке без стены. Без инвентаря, но нужно место вокруг. Оставляй день отдыха между тренировками: в такие дни хороши «Вечерние фонари».',
    '从靠墙倒立到不靠墙的倒立。不需要器材，但四周要有空地。两次训练之间休息一天：休息日可以玩“傍晚的灯笼”放松身体。',
    'Admin', 14, 'boss', 1,
    'assets/images/adventures/upside_down.jpg', 'assets/images/bosses/upside_marquis.jpg',
    650, 'legs', 'abs', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The Night Porch' AND qu.`author` = 'Admin';
--> statement-breakpoint
WITH steps(adventure, position, quest, en, fr, de, es, ru, zh) AS (VALUES
    ('On Your Hands', 0, 'The Mill Wall',
     'The mill has stopped, and nobody knows why. Its wall is smooth and solid, just right for learning to stand on your hands.',
     'Le moulin s''est arrêté, et personne ne sait pourquoi. Son mur est lisse et solide, parfait pour apprendre à tenir sur les mains.',
     'Die Mühle steht still, und niemand weiß, warum. Ihre Wand ist glatt und fest, genau richtig, um den Handstand zu lernen.',
     'El molino se ha parado y nadie sabe por qué. Su muro es liso y firme, perfecto para aprender a hacer el pino.',
     'Мельница остановилась, и никто не знает почему. Стена у неё гладкая и крепкая: самое то, чтобы учиться стоять на руках.',
     '磨坊停了，谁也不知道为什么。它的墙又平又结实，正好用来学倒立。'),
    ('On Your Hands', 1, 'The Windy Jetty',
     'At the mill there is no wind. On the jetty there is far too much. Lean into it, arms straight.',
     'Au moulin, il n''y a plus de vent. Sur le ponton, il y en a beaucoup trop. Penche-toi en avant, bras tendus.',
     'An der Mühle weht kein Wind. Auf dem Steg weht viel zu viel. Lehn dich vor, mit gestreckten Armen.',
     'En el molino ya no hay viento. En el embarcadero hay demasiado. Inclínate hacia delante, con los brazos estirados.',
     'У мельницы ветра нет совсем. На причале его слишком много. Наклонись вперёд, руки прямые.',
     '磨坊那边没有风，栈桥这边风却太大。手臂伸直，身体前倾。'),
    ('On Your Hands', 2, 'The Mill Steps',
     'The mill no longer lifts the sacks by itself. The miller is counting on you for the stairs.',
     'Le moulin ne monte plus les sacs tout seul. Le meunier compte sur toi pour l''escalier.',
     'Die Mühle hebt die Säcke nicht mehr von allein. Für die Treppe zählt der Müller auf dich.',
     'El molino ya no sube los sacos solo. El molinero cuenta contigo para la escalera.',
     'Мельница больше не поднимает мешки сама. Мельник надеется, что по лестнице их поднимешь ты.',
     '磨坊不会自己吊面粉袋了。楼梯这一段，磨坊主就靠你了。'),
    ('On Your Hands', 3, 'The Mill Wall',
     'The sails make one turn, then stop. Someone is playing with the wind.',
     'Les ailes font un tour, puis s''arrêtent. Quelqu''un joue avec le vent.',
     'Die Flügel drehen sich einmal und bleiben stehen. Jemand spielt mit dem Wind.',
     'Las aspas dan una vuelta y se paran. Alguien está jugando con el viento.',
     'Крылья делают один оборот и замирают. Кто-то играет с ветром.',
     '风车转了一圈，又停下来。有谁在拿风闹着玩。'),
    ('On Your Hands', 4, 'The Windy Jetty',
     'A straw hat floats past the jetty, the third one this week.',
     'Un chapeau de paille flotte près du ponton, le troisième de la semaine.',
     'Ein Strohhut treibt am Steg vorbei. Es ist schon der dritte in dieser Woche.',
     'Un sombrero de paja flota junto al embarcadero. Es el tercero de esta semana.',
     'Мимо причала плывёт соломенная шляпа. Уже третья за неделю.',
     '一顶草帽从栈桥边漂过。这已经是本周第三顶了。'),
    ('On Your Hands', 5, 'The Mill Steps',
     'At the top of the stairs, somebody blows on the flour. You are white from head to toe, and the stairs are empty.',
     'En haut de l''escalier, quelqu''un souffle sur la farine. Elle te couvre de la tête aux pieds, et l''escalier est vide.',
     'Oben an der Treppe pustet jemand in das Mehl. Du bist von Kopf bis Fuß weiß, und die Treppe ist leer.',
     'En lo alto de la escalera, alguien sopla sobre la harina. Todo queda blanco, tú también, y no hay nadie.',
     'Наверху кто-то дует на муку. Теперь всё белое, и ты тоже, а на лестнице никого.',
     '楼梯顶上有谁朝面粉吹了一口气。你从头白到脚，楼梯上却没有人。'),
    ('On Your Hands', 6, 'The Mill Wall',
     'The Gale Wraith comes out from behind the mill. He took the wind back, because he says it is his.',
     'Le Spectre des Bourrasques sort de derrière le moulin. Il a repris le vent, parce qu''il dit que c''est le sien.',
     'Der Böengeist kommt hinter der Mühle hervor. Er hat den Wind zurückgeholt, denn er sagt, es sei seiner.',
     'El Espectro de las Ráfagas sale de detrás del molino. Se ha llevado el viento porque dice que es suyo.',
     'Из-за мельницы выходит Призрак Шквала. Он забрал ветер обратно: говорит, это его ветер.',
     '狂风怨灵从磨坊后面钻出来。他把风收走了，说那本来就是他的。'),
    ('On Your Hands', 7, 'The Windy Jetty',
     'He blows as hard as he can to make you move. Keep your arms straight and stay where you are.',
     'Il souffle de toutes ses forces pour te faire bouger. Garde les bras tendus et reste en place.',
     'Er pustet mit aller Kraft, damit du dich bewegst. Halte die Arme gestreckt und bleib, wo du bist.',
     'Sopla con todas sus fuerzas para que te muevas. Mantén los brazos estirados y quédate en tu sitio.',
     'Он дует изо всех сил, чтобы сдвинуть тебя. Держи руки прямыми и оставайся на месте.',
     '他使劲吹，想把你吹动。手臂伸直，待在原地。'),
    ('On Your Hands', 8, 'The Mill Steps',
     'He tries to lift a sack of flour with a gust. It does not move, so he says he never wanted it.',
     'Il essaie de soulever un sac de farine d''un coup de vent. Le sac ne bouge pas, alors il dit qu''il n''en voulait pas.',
     'Er will einen Mehlsack mit einer Böe anheben. Der Sack rührt sich nicht, also sagt er, er habe ihn nie gewollt.',
     'Intenta levantar un saco de harina con una ráfaga. El saco no se mueve, así que dice que no lo quería.',
     'Он пробует поднять мешок муки порывом ветра. Мешок ни с места, и он говорит, что не очень-то и хотел.',
     '他想用一阵风卷起一袋面粉。袋子纹丝不动，他就说自己根本不想要。'),
    ('On Your Hands', 9, 'The Mill Wall',
     'He blows on the mill wall for an hour. The wall is still there, and so are you.',
     'Il souffle une heure sur le mur du moulin. Le mur est toujours là, et toi aussi.',
     'Er pustet eine Stunde lang gegen die Mühlenwand. Die Wand steht noch, und du auch.',
     'Sopla una hora contra el muro del molino. El muro sigue ahí, y tú también.',
     'Он целый час дует на стену мельницы. Стена на месте, и ты тоже.',
     '他对着磨坊的墙吹了一个小时。墙还在，你也还在。'),
    ('On Your Hands', 10, 'The Handler''s Vigil',
     'Light day. The wind has dropped: he is resting too.',
     'Journée légère. Le vent est tombé : lui aussi se repose.',
     'Ein leichter Tag. Der Wind hat sich gelegt: Auch er ruht sich aus.',
     'Día ligero. El viento ha amainado: él también descansa.',
     'Лёгкий день. Ветер стих: он тоже отдыхает.',
     '轻松的一天。风停了：他也在休息。'),
    ('On Your Hands', 11, 'The Mill Wall',
     'The same wall as on the first day. Stand on your hands, and hold on for longer than his wind.',
     'Le même mur que le premier jour. Monte sur les mains, et tiens plus longtemps que son vent.',
     'Dieselbe Wand wie am ersten Tag. Geh in den Handstand und halte länger durch als sein Wind.',
     'El mismo muro que el primer día. Haz el pino y aguanta más que su viento.',
     'Та же стена, что и в первый день. Встань на руки и продержись дольше, чем его ветер.',
     '还是第一天那面墙。倒立起来，撑得比他的风更久。'),
    ('Head Down', 0, 'The Night Porch',
     'There are claw marks on the porch beam this morning. They are on the underside.',
     'Ce matin, il y a des griffures sur la poutre du porche. Elles sont en dessous.',
     'Am Balken der Veranda sind heute Morgen Kratzspuren. Sie sind an der Unterseite.',
     'Esta mañana hay arañazos en la viga del porche. Están por debajo.',
     'Утром на балке крыльца появились следы когтей. Они снизу.',
     '今天早上，门廊的横梁上多了几道爪痕。它们都在横梁底下。'),
    ('Head Down', 1, 'The Low Beam',
     'In the cellar, someone has hung the hams the wrong way round. Slip under the beam and have a look.',
     'À la cave, quelqu''un a raccroché les jambons à l''envers. Passe sous la poutre pour aller voir.',
     'Im Keller hat jemand die Schinken verkehrt herum aufgehängt. Schlüpf unter dem Balken durch und sieh nach.',
     'En la bodega, alguien ha colgado los jamones del revés. Pasa por debajo de la viga y ve a mirar.',
     'В подвале кто-то перевесил окорока вверх ногами. Пролезь под балкой и посмотри.',
     '地窖里，有谁把火腿全都倒着挂了起来。从横梁下钻过去看看。'),
    ('Head Down', 2, 'The Upside-Down Attic',
     'At night there are footsteps in the attic, and they come from the ceiling.',
     'La nuit, on entend des pas dans le grenier, et ils viennent du plafond.',
     'Nachts hört man Schritte auf dem Dachboden. Sie kommen von der Decke.',
     'Por la noche se oyen pasos en el desván. Vienen del techo.',
     'По ночам на чердаке слышны шаги. Они идут с потолка.',
     '夜里，阁楼上传来脚步声。声音是从天花板上来的。'),
    ('Head Down', 3, 'The Night Porch',
     'A white curl is caught on the porch lantern. Nobody in the village wears a wig.',
     'Une boucle blanche est accrochée à la lanterne du porche. Personne au village ne porte de perruque.',
     'An der Laterne der Veranda hängt eine weiße Locke. Niemand im Dorf trägt eine Perücke.',
     'Hay un rizo blanco enganchado en el farol del porche. Nadie en la aldea lleva peluca.',
     'На фонаре у крыльца висит белый локон. В деревне никто не носит парик.',
     '门廊的灯笼上挂着一缕白色鬈发。村里可没人戴假发。'),
    ('Head Down', 4, 'The Low Beam',
     'At the tavern, every painting has been turned upside down. Somebody finds them better that way.',
     'À la taverne, tous les tableaux ont été retournés. Quelqu''un les trouve mieux comme ça.',
     'In der Taverne hängen alle Bilder auf dem Kopf. Jemand findet sie so schöner.',
     'En la taberna, todos los cuadros están del revés. Alguien los prefiere así.',
     'В таверне все картины перевёрнуты. Кому-то так больше нравится.',
     '酒馆里所有的画都被倒了过来。有谁觉得这样更好看。'),
    ('Head Down', 5, 'The Upside-Down Attic',
     'The attic chairs are on the ceiling, and one of them is still warm.',
     'Les chaises du grenier sont au plafond, et l''une d''elles est encore chaude.',
     'Die Stühle vom Dachboden stehen an der Decke, und einer ist noch warm.',
     'Las sillas del desván están en el techo, y una todavía está caliente.',
     'Стулья на чердаке стоят на потолке, и один ещё тёплый.',
     '阁楼的椅子全在天花板上，有一把还是热的。'),
    ('Head Down', 6, 'The Night Porch',
     'A giant bat in a lace collar is hanging from your porch. The Upside-Down Marquis is moving in.',
     'Une chauve-souris géante en col de dentelle est pendue à ton porche. Le Marquis à l''Envers s''installe.',
     'Eine riesige Fledermaus mit Spitzenkragen hängt an deiner Veranda. Der Verkehrte Marquis zieht ein.',
     'Un murciélago gigante con cuello de encaje cuelga de tu porche. El Marqués del Revés se instala.',
     'На твоём крыльце висит гигантская летучая мышь в кружевном воротнике. Маркиз Наоборот переезжает к тебе.',
     '一只戴着蕾丝领的巨大蝙蝠倒挂在你的门廊上。颠倒侯爵打算住下了。'),
    ('Head Down', 7, 'The Low Beam',
     'He says the whole village is upside down, and that he is the only one the right way up.',
     'Il dit que tout le village est à l''envers, et qu''il est le seul à l''endroit.',
     'Er sagt, das ganze Dorf stehe auf dem Kopf und nur er sei richtig herum.',
     'Dice que toda la aldea está del revés y que él es el único que está del derecho.',
     'Он говорит, что вся деревня вверх ногами, а правильно висит только он.',
     '他说整个村子都是颠倒的，只有他自己是正的。'),
    ('Head Down', 8, 'The Upside-Down Attic',
     'He invites you to tea on the ceiling. The tea falls on the floor.',
     'Il t''invite à prendre le thé au plafond. Le thé tombe par terre.',
     'Er lädt dich zum Tee an der Decke ein. Der Tee fällt auf den Boden.',
     'Te invita a tomar el té en el techo. El té cae al suelo.',
     'Он приглашает тебя на чай на потолке. Чай падает на пол.',
     '他请你到天花板上喝茶。茶全洒到了地上。'),
    ('Head Down', 9, 'The Night Porch',
     'You stand on your hands, and for once he sees you the right way up. It makes him dizzy.',
     'Tu montes sur les mains, et pour une fois il te voit à l''endroit. Ça lui donne le tournis.',
     'Du gehst in den Handstand, und endlich sieht er dich richtig herum. Davon wird ihm schwindlig.',
     'Haces el pino, y por una vez te ve del derecho. Eso lo marea.',
     'Ты встаёшь на руки, и он впервые видит тебя правильно. От этого у него кружится голова.',
     '你倒立起来，他头一回看见正着的你。这让他头晕。'),
    ('Head Down', 10, 'The Handler''s Vigil',
     'Light day. The Marquis is asleep, wrapped in his wings.',
     'Journée légère. Le Marquis dort, enroulé dans ses ailes.',
     'Ein leichter Tag. Der Marquis schläft, in seine Flügel gewickelt.',
     'Día ligero. El Marqués duerme, envuelto en sus alas.',
     'Лёгкий день. Маркиз спит, завернувшись в крылья.',
     '轻松的一天。侯爵裹着翅膀睡着了。'),
    ('Head Down', 11, 'The Night Porch',
     'The same porch as on the first day. Stand on your hands once more: his head is already spinning.',
     'Le même porche que le premier jour. Monte encore une fois sur les mains : il a déjà la tête qui tourne.',
     'Dieselbe Veranda wie am ersten Tag. Geh noch einmal in den Handstand: Ihm dreht sich schon alles.',
     'El mismo porche que el primer día. Haz el pino una vez más: a él ya le da vueltas la cabeza.',
     'То же крыльцо, что и в первый день. Встань на руки ещё раз: у него уже всё кружится.',
     '还是第一天那个门廊。再倒立一次：他已经头昏眼花了。')
)
INSERT INTO `adventure_steps` (`adventureId`, `stepIndex`, `questId`, `enNarrative`, `frNarrative`, `deNarrative`, `esNarrative`, `ruNarrative`, `zhNarrative`, `imagePath`, `createdAt`, `updatedAt`)
SELECT ad.`id`, s.position, qu.`id`, s.en, s.fr, s.de, s.es, s.ru, s.zh, qu.`imagePath`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM steps s
    JOIN `adventures` ad ON ad.`enTitle` = s.adventure AND ad.`author` = 'Admin'
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin';
--> statement-breakpoint
UPDATE `adventure_steps` SET
    `enOutroNarrative` = 'The Gale Wraith has left as a small breeze, and the mill is turning again. Twelve sessions, and you know your way around on your hands. You can play this chapter again: it starts from your level.',
    `frOutroNarrative` = 'Le Spectre des Bourrasques est reparti en petite brise, et le moulin tourne de nouveau. Douze séances, et tes mains savent te porter. Tu peux refaire ce chapitre : il repart de ton niveau.',
    `deOutroNarrative` = 'Der Böengeist ist als leise Brise davongezogen, und die Mühle dreht sich wieder. Zwölf Einheiten, und deine Hände können dich tragen. Du kannst dieses Kapitel noch einmal spielen: Es beginnt auf deinem Niveau.',
    `esOutroNarrative` = 'El Espectro de las Ráfagas se ha ido convertido en brisa, y el molino vuelve a girar. Doce sesiones, y tus manos saben sostenerte. Puedes repetir este capítulo: parte de tu nivel.',
    `ruOutroNarrative` = 'Призрак Шквала улетел лёгким ветерком, и мельница снова крутится. Двенадцать тренировок, и руки умеют тебя держать. Эту главу можно пройти ещё раз: она начнётся с твоего уровня.',
    `zhOutroNarrative` = '狂风怨灵化作一阵微风走了，磨坊又转了起来。十二次训练，你的双手学会了撑住你。这一章可以重来：它会从你现在的水平开始。'
WHERE `stepIndex` = 11
  AND `adventureId` IN (SELECT `id` FROM `adventures` WHERE `enTitle` = 'On Your Hands' AND `author` = 'Admin');
--> statement-breakpoint
UPDATE `adventure_steps` SET
    `enOutroNarrative` = 'The Upside-Down Marquis has walked home on his own two feet, and he hated it. Twelve sessions, and the porch is yours again. You can play this chapter again: it starts from your level.',
    `frOutroNarrative` = 'Le Marquis à l''Envers est rentré chez lui sur ses deux pattes, et il a trouvé ça affreux. Douze séances, et le porche est de nouveau à toi. Tu peux refaire ce chapitre : il repart de ton niveau.',
    `deOutroNarrative` = 'Der Verkehrte Marquis ist auf eigenen Füßen nach Hause gegangen, und er fand es furchtbar. Zwölf Einheiten, und die Veranda gehört wieder dir. Du kannst dieses Kapitel noch einmal spielen: Es beginnt auf deinem Niveau.',
    `esOutroNarrative` = 'El Marqués del Revés ha vuelto a casa a pie, y le ha parecido horrible. Doce sesiones, y el porche vuelve a ser tuyo. Puedes repetir este capítulo: parte de tu nivel.',
    `ruOutroNarrative` = 'Маркиз Наоборот ушёл домой пешком, и ему это ужасно не понравилось. Двенадцать тренировок, и крыльцо снова твоё. Эту главу можно пройти ещё раз: она начнётся с твоего уровня.',
    `zhOutroNarrative` = '颠倒侯爵用自己的两只脚走回了家，他觉得糟透了。十二次训练，门廊又归你了。这一章可以重来：它会从你现在的水平开始。'
WHERE `stepIndex` = 11
  AND `adventureId` IN (SELECT `id` FROM `adventures` WHERE `enTitle` = 'Head Down' AND `author` = 'Admin');
