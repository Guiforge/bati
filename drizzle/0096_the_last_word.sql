-- The three programmes end with a word. The victory screen already reads the outro of a step, full
-- screen before the gains, and the last session of a programme had none: twelve sessions closed like
-- any evening. It comes up under the name of the last quest, so it says what the twelve were for.
--
-- multi-migration-ok: text only, on the rows 0092 and 0094 wrote in the same version.
UPDATE `adventure_steps` SET
    `enOutroNarrative` = 'The root lets go and the apple tree stands straight again. Twelve sessions brought your arms this far. The best apple is yours.',
    `frOutroNarrative` = 'La racine lâche prise et le pommier se redresse. Douze séances ont porté tes bras jusqu''ici. La plus belle pomme est pour toi.',
    `deOutroNarrative` = 'Die Wurzel lässt los und der Apfelbaum richtet sich auf. Zwölf Einheiten haben deine Arme so weit gebracht. Der schönste Apfel gehört dir.',
    `esOutroNarrative` = 'La raíz se suelta y el manzano se endereza. Doce sesiones han traído tus brazos hasta aquí. La mejor manzana es para ti.',
    `ruOutroNarrative` = 'Корень отпускает, и яблоня выпрямляется. Двенадцать тренировок привели твои руки сюда. Лучшее яблоко твоё.',
    `zhOutroNarrative` = '树根松开了，苹果树又站直了。十二次训练，让你的双臂走到了这里。最好的苹果归你。'
WHERE `stepIndex` = 11
  AND `adventureId` IN (SELECT `id` FROM `adventures` WHERE `enTitle` = 'The Highest Branch' AND `author` = 'Admin');
--> statement-breakpoint
UPDATE `adventure_steps` SET
    `enOutroNarrative` = 'The last nail is in and the door holds. The Baron is left outside, with his coat. Twelve sessions forged those arms, and the Smith can tell.',
    `frOutroNarrative` = 'Le dernier clou est planté et la porte tient. Le Baron est resté dehors, avec son manteau. Douze séances ont forgé ces bras, le Forgeron les reconnaît.',
    `deOutroNarrative` = 'Der letzte Nagel sitzt und die Tür hält. Der Baron steht draußen, mit seinem Mantel. Zwölf Einheiten haben diese Arme geschmiedet, der Schmied sieht es.',
    `esOutroNarrative` = 'El último clavo está puesto y la puerta aguanta. El Barón se ha quedado fuera, con su abrigo. Doce sesiones han forjado esos brazos, y el Herrero lo nota.',
    `ruOutroNarrative` = 'Последний гвоздь забит, дверь держится. Барон остался снаружи, вместе со своим пальто. Двенадцать тренировок выковали эти руки, и Кузнец это видит.',
    `zhOutroNarrative` = '最后一颗钉子钉好了，门稳稳的。男爵被关在外面，还抱着他的大衣。十二次训练锻出了这双手臂，铁匠看得出来。'
WHERE `stepIndex` = 11
  AND `adventureId` IN (SELECT `id` FROM `adventures` WHERE `enTitle` = 'The Last Nail' AND `author` = 'Admin');
--> statement-breakpoint
UPDATE `adventure_steps` SET
    `enOutroNarrative` = 'Every lantern is burning and the shadow has left the village. Twelve sessions of holding a little longer. Tonight, somebody else will put them out.',
    `frOutroNarrative` = 'Toutes les lanternes brûlent et l''ombre a quitté le village. Douze séances à tenir un peu plus longtemps. Ce soir, quelqu''un d''autre les éteindra.',
    `deOutroNarrative` = 'Alle Laternen brennen und der Schatten hat das Dorf verlassen. Zwölf Einheiten lang hast du ein wenig länger gehalten. Heute Abend löscht sie jemand anders.',
    `esOutroNarrative` = 'Todos los faroles arden y la sombra ha dejado el pueblo. Doce sesiones aguantando un poco más. Esta noche los apagará otra persona.',
    `ruOutroNarrative` = 'Все фонари горят, и тень ушла из деревни. Двенадцать тренировок, и каждый раз чуть дольше. Сегодня их погасит кто-то другой.',
    `zhOutroNarrative` = '所有灯笼都亮着，影子离开了村子。十二次训练，每次都多坚持一会儿。今晚，熄灯的事交给别人。'
WHERE `stepIndex` = 11
  AND `adventureId` IN (SELECT `id` FROM `adventures` WHERE `enTitle` = 'The Evening Lanterns' AND `author` = 'Admin');
