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

INSERT INTO `quests` (`enTitle`, `frTitle`, `enDescription`, `frDescription`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `rounds`, `restSeconds`, `archetype`, `imagePath`, `createdAt`, `updatedAt`)
VALUES
    ('The High Branch', 'La Branche haute',
     'The best apples grow where no ladder stands. Pull, push, and go back for the next one.',
     'Les plus belles pommes poussent là où aucune échelle ne tient. Tire, pousse, et retourne chercher la suivante.',
     'Der hohe Ast', 'La rama alta', 'Высокая ветка', '高枝',
     'Die schönsten Äpfel wachsen, wo keine Leiter hält. Zieh, drück, und hol dir den nächsten.',
     'Las mejores manzanas crecen donde ninguna escalera se sostiene. Tira, empuja y vuelve a por la siguiente.',
     'Лучшие яблоки растут там, куда не приставишь лестницу. Тяни, толкай и возвращайся за следующим.',
     '最好的苹果长在梯子够不着的地方。拉一把，推一把，再去摘下一个。',
     'Admin', 4, 90, 'strength', 'assets/images/quests/high_branch.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Well Rope', 'La Corde du puits',
     'The bucket is full and the pulley is stuck. The arms pull, the legs carry the water home.',
     'Le seau est plein et la poulie est coincée. Les bras tirent, les jambes rapportent l''eau.',
     'Das Brunnenseil', 'La cuerda del pozo', 'Колодезная верёвка', '井绳',
     'Der Eimer ist voll und die Rolle klemmt. Die Arme ziehen, die Beine tragen das Wasser heim.',
     'El cubo está lleno y la polea se ha atascado. Los brazos tiran, las piernas llevan el agua a casa.',
     'Ведро полное, а блок заело. Руки тянут, ноги несут воду домой.',
     '水桶满了，滑轮却卡住了。手臂往上拉，双腿把水送回家。',
     'Admin', 3, 75, 'hypertrophy', 'assets/images/quests/well_rope.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
    ('The Barn Beam', 'La Poutre de la grange',
     'The beam holds the roof, and tonight it holds you. Keep the body straight from the hands to the feet.',
     'La poutre tient le toit, et ce soir elle te tient aussi. Garde le corps droit, des mains aux pieds.',
     'Der Scheunenbalken', 'La viga del granero', 'Балка амбара', '谷仓横梁',
     'Der Balken trägt das Dach, und heute Abend trägt er auch dich. Halte den Körper gerade, von den Händen bis zu den Füßen.',
     'La viga sostiene el tejado, y esta noche también te sostiene a ti. Mantén el cuerpo recto, de las manos a los pies.',
     'Балка держит крышу, а сегодня вечером держит и тебя. Тело прямое, от рук до стоп.',
     '横梁撑着屋顶，今晚也撑着你。身体绷直，从手到脚一条线。',
     'Admin', 3, 90, 'strength', 'assets/images/quests/barn_beam.jpg', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000);
--> statement-breakpoint
WITH slots(quest, movement, position, unit, low, high) AS (VALUES
    ('The High Branch', 'Pull-ups', 0, 'reps', 4, 6),
    ('The High Branch', 'Push-ups', 1, 'reps', 8, 12),
    ('The High Branch', 'Superman', 2, 'time', 20, 30),
    ('The Well Rope', 'Pull-ups', 0, 'reps', 4, 6),
    ('The Well Rope', 'Squat', 1, 'reps', 12, 15),
    ('The Well Rope', 'Glute Bridge', 2, 'reps', 15, 20),
    ('The Barn Beam', 'Pull-ups', 0, 'reps', 4, 6),
    ('The Barn Beam', 'Hollow Body Hold', 1, 'time', 20, 30),
    ('The Barn Beam', 'Lunge', 2, 'reps', 10, 12),
    ('The Barn Beam', 'Superman W', 3, 'reps', 10, 12)
)
INSERT INTO `quest_exercises` (`questId`, `exerciseId`, `sortOrder`, `targetType`, `targetMin`, `targetMax`)
SELECT qu.`id`, ex.`id`, s.position, s.unit, s.low, s.high
FROM slots s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `exercises` ex ON ex.`enName` = s.movement AND ex.`creator` = 'Admin';
--> statement-breakpoint
INSERT INTO `adventures` (`questId`, `enTitle`, `frTitle`, `enDescription`, `frDescription`, `deTitle`, `esTitle`, `ruTitle`, `zhTitle`, `deDescription`, `esDescription`, `ruDescription`, `zhDescription`, `author`, `sortOrder`, `kind`, `isActive`, `imagePath`, `bossImagePath`, `bossTotalHp`, `bossWeaknessMuscle`, `bossResistanceMuscle`, `createdAt`, `updatedAt`)
SELECT qu.`id`,
    'The Highest Branch', 'La Plus Haute Branche',
    'Towards your first pull-up, chapter I. Get a grip on the bar and climb one rung after another.',
    'Vers ta première traction, chapitre I. Accroche-toi à la barre et monte un palier après l''autre.',
    'Der höchste Ast', 'La rama más alta', 'Самая высокая ветка', '最高的枝头',
    'Auf dem Weg zu deinem ersten Klimmzug, Kapitel I. Häng dich an die Stange und steig Stufe um Stufe höher.',
    'Hacia tu primera dominada, capítulo I. Agárrate a la barra y sube un peldaño tras otro.',
    'К твоему первому подтягиванию, глава I. Возьмись за перекладину и поднимайся ступень за ступенью.',
    '迈向你的第一个引体向上，第一章。抓住单杠，一级一级往上爬。',
    'Admin', 8, 'boss', 1,
    'assets/images/adventures/highest_branch.jpg', 'assets/images/bosses/forest_titan.jpg',
    1230, 'back', 'abs',
    strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM `quests` qu
WHERE qu.`enTitle` = 'The High Branch' AND qu.`author` = 'Admin';
--> statement-breakpoint
WITH steps(position, quest, en, fr, de, es, ru, zh) AS (VALUES
    (0, 'The High Branch', 'The apple tree is bending. A root has lifted the cobbles under it, and the best fruit hangs out of reach.', 'Le pommier penche. Une racine a soulevé les pavés dessous, et les plus beaux fruits sont hors de portée.',
     'Der Apfelbaum neigt sich. Eine Wurzel hat das Pflaster darunter angehoben, und die schönsten Früchte hängen zu hoch.',
     'El manzano se inclina. Una raíz ha levantado los adoquines de debajo, y los mejores frutos quedan fuera de alcance.',
     'Яблоня кренится. Корень приподнял под ней мостовую, а лучшие яблоки висят слишком высоко.',
     '苹果树歪了。一条根顶起了树下的铺路石，最好的果子够不着。'),
    (1, 'The Well Rope', 'The root has moved the well by a hand. The rope rubs, so you pull harder.', 'La racine a décalé le puits d''une main. La corde frotte, alors tu tires plus fort.',
     'Die Wurzel hat den Brunnen eine Handbreit verschoben. Das Seil reibt, also ziehst du fester.',
     'La raíz ha movido el pozo un palmo. La cuerda roza, así que tiras más fuerte.',
     'Корень сдвинул колодец на ладонь. Верёвка трётся, и тянуть приходится сильнее.',
     '那条根把水井挤偏了一掌宽。绳子磨着井沿，你得更用力拉。'),
    (2, 'The Barn Beam', 'The barn creaks. Hang from the beam, and you will know if it holds.', 'La grange craque. Suspends-toi à la poutre, tu sauras si elle tient.',
     'Die Scheune knarrt. Häng dich an den Balken, dann weißt du, ob er hält.',
     'El granero cruje. Cuélgate de la viga y sabrás si aguanta.',
     'Амбар скрипит. Повисни на балке, и узнаешь, выдержит ли она.',
     '谷仓吱嘎作响。挂到横梁上，你就知道它结不结实。'),
    (3, 'The High Branch', 'Back under the tree. The lowest apples are gone, the next ones are higher.', 'Retour sous l''arbre. Les pommes du bas sont cueillies, les suivantes sont plus haut.',
     'Zurück unter den Baum. Die unteren Äpfel sind gepflückt, die nächsten hängen höher.',
     'De vuelta bajo el árbol. Las manzanas de abajo ya están cogidas, las siguientes están más arriba.',
     'Снова под деревом. Нижние яблоки собраны, следующие висят выше.',
     '回到树下。低处的苹果摘完了，接下来的更高。'),
    (4, 'The Well Rope', 'The whole village wants water today, and you know the rope by now.', 'Tout le village veut de l''eau aujourd''hui, et tu connais la corde, maintenant.',
     'Das ganze Dorf will heute Wasser, und inzwischen kennst du das Seil.',
     'Hoy todo el pueblo quiere agua, y a estas alturas ya conoces la cuerda.',
     'Сегодня вся деревня просит воды, а верёвка тебе уже знакома.',
     '今天全村都要水，这根绳子你已经熟了。'),
    (5, 'The Barn Beam', 'A voice like an old floor asks you to shift over a bit. Nobody is in the barn.', 'Une voix de vieux plancher te demande de te pousser un peu. Il n''y a personne dans la grange.',
     'Eine Stimme wie alte Dielen bittet dich, ein Stück zu rücken. In der Scheune ist niemand.',
     'Una voz de suelo viejo te pide que te hagas a un lado. No hay nadie en el granero.',
     'Голос, похожий на скрип старых половиц, просит тебя подвинуться. В амбаре никого нет.',
     '一个像老地板一样的声音请你让一让。谷仓里一个人也没有。'),
    (6, 'The High Branch', 'The voice came from the tree. Rootfather is there, and he finds the branch well kept.', 'La voix venait de l''arbre. Le Père des Racines est là, et il trouve la branche bien tenue.',
     'Die Stimme kam aus dem Baum. Wurzelvater ist da, und er findet den Ast gut gepflegt.',
     'La voz venía del árbol. Padre Raíz está ahí, y la rama le parece bien cuidada.',
     'Голос шёл из дерева. Корнеотец здесь, и ветка, по его мнению, хорошо ухожена.',
     '声音是从树里来的。根父就在那儿，他觉得这根枝照料得很好。'),
    (7, 'The Well Rope', 'He has wrapped a root around the bucket. It weighs twice as much, he says it is a joke.', 'Il a enroulé une racine autour du seau. Il pèse deux fois plus lourd, et il dit que c''est une blague.',
     'Er hat eine Wurzel um den Eimer gewickelt. Der wiegt jetzt doppelt so viel, und er nennt das einen Scherz.',
     'Ha enrollado una raíz en el cubo. Ahora pesa el doble, y dice que es una broma.',
     'Он обмотал ведро корнем. Теперь оно вдвое тяжелее, а он говорит, что это шутка.',
     '他用一条根缠住了水桶。桶重了一倍，他说这是开玩笑。'),
    (8, 'The Barn Beam', 'He counts how long you hang. He has held the same pose for three hundred years.', 'Il compte combien de temps tu tiens. Lui garde la même pose depuis trois cents ans.',
     'Er zählt, wie lange du hängst. Er selbst hält dieselbe Pose seit dreihundert Jahren.',
     'Cuenta cuánto aguantas colgando. Él lleva trescientos años en la misma postura.',
     'Он считает, сколько ты провисишь. Сам он стоит в одной позе уже триста лет.',
     '他在数你能挂多久。他自己这个姿势已经保持了三百年。'),
    (9, 'The Druid''s Path', 'Light day. Even a tree rests before it grows.', 'Journée légère. Même un arbre se repose avant de pousser.',
     'Ein leichter Tag. Auch ein Baum ruht, bevor er wächst.',
     'Día ligero. Hasta un árbol descansa antes de crecer.',
     'Лёгкий день. Даже дерево отдыхает, прежде чем расти.',
     '轻松的一天。树也要先歇一歇，才往上长。'),
    (10, 'The Well Rope', 'One last haul at the well. His roots are already slipping back.', 'Une dernière corvée au puits. Ses racines reculent déjà.',
     'Ein letztes Mal Wasser holen. Seine Wurzeln ziehen sich schon zurück.',
     'Un último viaje al pozo. Sus raíces ya empiezan a retirarse.',
     'Последняя ходка к колодцу. Его корни уже отступают.',
     '最后一趟打水。他的根已经在往回缩了。'),
    (11, 'The High Branch', 'The same branch as on the first day. Show him how high you reach now.', 'La même branche que le premier jour. Montre-lui jusqu''où tu montes, maintenant.',
     'Derselbe Ast wie am ersten Tag. Zeig ihm, wie hoch du jetzt kommst.',
     'La misma rama que el primer día. Enséñale hasta dónde llegas ahora.',
     'Та же ветка, что и в первый день. Покажи ему, как высоко ты достаёшь теперь.',
     '还是第一天的那根枝。让他看看，你现在能够到多高。')
)
INSERT INTO `adventure_steps` (`adventureId`, `stepIndex`, `questId`, `enNarrative`, `frNarrative`, `deNarrative`, `esNarrative`, `ruNarrative`, `zhNarrative`, `imagePath`, `createdAt`, `updatedAt`)
SELECT ad.`id`, s.position, qu.`id`, s.en, s.fr, s.de, s.es, s.ru, s.zh, qu.`imagePath`, strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000
FROM steps s
    JOIN `quests` qu ON qu.`enTitle` = s.quest AND qu.`author` = 'Admin'
    JOIN `adventures` ad ON ad.`enTitle` = 'The Highest Branch' AND ad.`author` = 'Admin';
