---
title: Le lore de Bati
type: concept
status: draft
updated: 2026-12-04
related: [writing.md, glossary.md, ../gameplay/villagers.md, ../gameplay/boss-fights.md, ../gameplay/progression.md, ../gameplay/oaths.md]
---

# Bati : l'histoire du village

**Statut :** v5, validée par Guillaume le 04/12/2026. Seule source du lore dans le dépôt. Écrite depuis le lore v4 (02/12) et le plan v5 (04/12), qui fait foi pour les lots et la release ; la v4 venait du lore v3 (01/12), de l'arbitrage v1, des audits A (faits et image), B (copie et voix), C (personas) et des décisions de Guillaume du 02/12. Lue contre `main` (`8d56f7e87`, v2.17.0) et le moteur iso (`feat/village-engine-clean`, `759335c64`, PR #260), qui part avec le lore dans la même release, **v3.0.0**.

Les chemins `content/village/**`, `src/engine/**` et `src/village/**` cités plus bas arrivent avec le moteur iso (PR #260) ; ils n'existent pas encore sur `main`.

**La Flamme (§ 6.1) suit l'option A, tranchée le 02/12 après l'audit motivation** (audit E) : la Flamme vivante, sans mot d'absence.

## Ce qui change de la v4 à la v5

1. Une seule release. Le moteur iso (PR #260) et tout le lore partent ensemble en **v3.0.0**, dans les six langues à la fois (fr, en, de, es, ru, zh), décision de Guillaume du 04/12. Plus de v2.18 à v2.22, plus de « fr et en d'abord ».
2. Deux étiquettes au lieu de trois : **Dans l'app (v3.0)** et **Plus tard**. Les faits du moteur sont des faits de l'app ; quand il faut dire qu'un fait vient de la carte iso, le texte dit « sur la carte ».
3. Les lots sont ceux du plan v5 : L0, V1, V2 (blocs b1 à b5), M, LM, T et L6. La correspondance avec ceux du plan v4 est en tête de l'annexe B.
4. Entrent dans v3.0 : les répliques d'arrivée et de départ des 6 boss, la ligne de boss sous le résultat, les lignes de palier 1 à 4, les lignes de Flamme et de Serment tenus, les lignes d'ambiance et de repos, le Feu de camp qui suit la flamme. Restent Plus tard : les lignes de palier 5 à 8 (v3.1), les lignes de changement de palier et de revanche, les fiches des bâtiments, les objets laissés, la statue peinte, le partage de l'arrivée, les 18 visiteurs venus de loin, la Chronique-livre, les chantiers, le duo.
5. Faits du moteur relus sur la branche le 04/12. Tiennent : cinq stades sauf l'Antre, la Salle et l'Arène ; statue du gardien ni dessinée ni tapable ; lumières du Feu de camp qui ne suivent encore que ses rangs ; monument (épée au niveau 10, voile au 11, héros de bronze au 12) ; os et squelettes de l'Antre encore peints ; `beat` « round belly » du Feu de camp. Corrigés : le gardien vit sur la carte, avec les deux yeux avant lui (§ 3) ; les sept villageois qui parlent marchent sur la carte et parlent quand on les touche, les autres marchent sans ligne (§ 3) ; le Forgeron vit à la Forge, la Fermière à la Ferme ; les gags sont une suite par bâtiment, pas un par rang (§ 4) ; le Donjon, oublié (§ 4) ; la Fontaine pétrifie des bottes (§ 4) ; le `beat` de la Fontaine est déjà réécrit (§ 12).
6. Deux points ouverts trouvés en relisant : le titre de niveau 15 « Donjon » / *Keep* portait le nom d'un bâtiment de la carte (§ 8.4, devenu « Phare » le 04/12), et `village.summit` dit « sueur » (§ 11.4).
7. § 8.2 corrigé : les lignes de palier 1 à 4 ont un emplacement, la légende `village.iso.legende`.
8. Audits K (voix, tics d'écriture) et L (faits contre le code) appliqués le 04/12 ; l'anglais des lignes de v3.0 qui n'étaient qu'en fr est écrit.

## Ce qui change de la v3 à la v4

1. Le document est coupé en deux, partout : **Dans l'app** (vrai aujourd'hui, avec son fichier) et **Plus tard** (idées gardées, rien de construit).
2. Plus de nom de joueur inventé : « tu », « ton village », ou `{{village}}`, le nom que l'app connaît. « Tu » partout, visiteurs compris.
3. La Guetteuse et la Fermière. Les 9 villageois sans visage sont racontés et ne parlent pas. Le gardien est décrit tel que l'app le fait vivre (§ 3) : il arrive à la 8e séance qui a une pratique, l'app l'appelle « ton gardien » à partir de v3.0.0 (« ton animal » jusque-là), et sa statue n'est pas dessinée.
4. La Flamme reste vivante (option A) : le palier et le chiffre suivent la flamme du moment, la puce n'est jamais vide, le feu couve sans jamais être noir.
5. Le Serment est celui de l'app : un objectif à la fois, la forme hebdo à 2, 3 ou 4 séances. Le +10 % n'existe pas.
6. « Boss » et « PV » à l'écran, « visiteur » dans les récits. Titre de victoire : « {{boss}} a craqué ». La séance arrêtée dit « Tu as bien fait de t'arrêter ».
7. Les 6 boss du pays sont décrits tels que peints, leurs provocations entrent dans le lore et suivent les protections. Seules les lignes de rage gardent un « ! ».
8. Les 20 titres de niveau sur le fil de bâtisseur, mêmes seuils, l'ancien nom en regard.
9. Le moule « constat. chute. » est cassé (mesures en annexe A). Les lignes de palier, de repos et d'ambiance suivent ce qui est peint et la forme de chaque voix.
10. La section « Copie à réécrire » cite les vraies clés de `locales/fr.json`, avec l'après en fr et en, et renvoie chaque point à son lot (annexe B).
11. Le gardien est le compagnon du joueur, pas le visage de l'app (§ 3, « Le visage de Bati », arbitrage du 02/12). L'icône et le village restent le visage de tous. Aucun de ses états ne suit la flamme du moment ; seule sa robe rare lit ta meilleure flamme, un record.
12. « Ton gardien » à l'écran (décision du 02/12, v3.0.0) : le mot du récit devient celui de l'app, qui nomme toujours l'espèce là où elle la connaît. L'avatar « Gardien » devient « Sentinelle », pour que le mot ne désigne qu'une chose (§ 11.8).

## Comment lire ce document

**Dans l'app (v3.0)** : ce qui est vrai dans v3.0.0, avec le fichier qui le prouve : sur `main` aujourd'hui, sur la branche du moteur iso (fusionnée avant le tag, lot M), ou écrit par un lot du plan v5. Le lore y décrit, il n'invente pas. « Sur la carte » marque un fait de la carte iso : cinq stades, gags, animaux, marcheurs, Donjon, monument, gardien sur la carte, Feu de camp qui suit la flamme, lignes de palier. La carte s'allume par une PR à part juste avant le tag, si Guillaume la juge prête à la date D (plan v5 § 6) ; sinon v3.0.0 part avec le village peint d'aujourd'hui (trois états de bâtiment, `rough`, `solid`, `grand`, `constants/buildingLevels.ts`), ces faits passent en v3.1 et le lore ne change pas.
**Lots** : ceux du plan v5. L0 (ce document et le cliquet) ; V1 (protections et Flamme, côté code) ; V2, la copie, en cinq blocs : b1 protections, b2 Flamme, b3 vocabulaire et renforts, b4 onboarding et sauvegarde, b5 voix seedées et migration ; M (fusion du moteur) ; LM (le lore dans le moteur) ; T (de, es, ru, zh) ; L6 (image). Chaque PR pose ses clés dans les six langues.
**Plus tard** : ce que le plan v5 laisse hors de v3.0, idées gardées, pas construites. Rien de ces parties n'apparaît dans l'app, dans le glossaire livré ni sur la fiche du store tant qu'elles ne sont pas faites.

### Conventions

Une ligne de jeu est écrite entre guillemets « » après une étiquette (`Fiche :`, `Arrivée :`, `Départ :`, `Ligne de boss :`, `Revanche :`) ou dans une liste. Limites : 90 caractères (ligne d'ambiance, réplique, ligne de boss), 70 pour une ligne de repos, 16 pour un titre de niveau. Les `{{…}}` sont les variables de l'app. Une ligne marquée ⟲ ne voyage pas telle quelle : chaque langue la réinvente. Ce document écrit des espaces simples ; en copiant dans `fr.json`, mettre une espace insécable (U+00A0) devant « ? », « ! », « : », « ; » et à l'intérieur des « », comme le reste du fichier (`writing.md` § 2).

Règles mesurées le 04/12/2026 contre `main` (annexe A) :

- aucun « ! », sauf dans les lignes de rage d'un visiteur (`bosses.*.enrage`) ;
- aucun tiret cadratin, nulle part ;
- aucun mot refusé (liste en § 11.0) ;
- « tu » partout, jamais « vous » ;
- dans une même réserve, jamais plus de 75 % de lignes en deux phrases.

### Qui parle

- **Les villageois à visage** (7) : dans l'app, ils parlent dans les guides d'onglets, au village (sur la carte, quand on les touche), dans les menus, au repos, à la victoire contre un boss et après les sorties (`constants/villagers.ts`). Une ligne à la fois, puis ils s'en vont.
- **Les visiteurs** : dans l'app, ils provoquent pendant la séance (`idle`, `crit`, `resist`, `enrage`, `BossTauntOverlay`). En v3.0, les 6 du pays disent aussi leur arrivée et leur départ (V2 b5). Plus tard, leur revanche.
- **Le chroniqueur** : écrit les fiches, les lignes de boss et la Chronique. Il n'a pas encore d'écran à lui (Plus tard, § 9).
- **Le maire** : jamais à l'écran. Les autres le rapportent.
- **Le gardien** : ne parle jamais.
- **Personne** ne parle de Bati+. Ni un habitant, ni un visiteur, ni le chroniqueur.

### Les protections, en une liste

Elles passent avant tout le reste du document, et avant le rire.

1. Personne ne meurt, personne n'a mal. Un visiteur craque, il repart.
2. Aucun mot sur le corps du joueur. Le soin a une seule voix, l'Herboriste, qui donne des conseils généraux et ne commente jamais ce corps-là.
3. Aucun mot d'absence dans une voix ou une notification : ni « ça fait un moment », ni « te revoilà », ni « en veille », ni date d'extinction. Un fait du journal (« dernière fois il y a 9 jours » sur une quête) n'est pas une voix et reste.
4. Le village ne risque rien. Un visiteur dérange, encombre, réclame. Il ne menace pas.
5. Le repos est toujours sûr. Aucune ligne ne punit une pause ni ne s'en moque.
6. Jamais de culpabilité. Aucune copie ne dit « tu vas perdre ».
7. Le joueur n'est pas un héros. Les héros sont les vantards qui viennent.
8. Rien ne se vend dans le lore.

---

## 1. L'histoire du village

*Texte de fond. Dans l'app (v3.0) : rien de ce texte n'est affiché tel quel ; il fixe le ton. Plus tard : première page de la Chronique.*

Le monde est vieux. Les légendes y ont tout fait, tout gagné, tout raconté. Maintenant elles s'ennuient, et une légende qui s'ennuie, c'est long.

Ici, il n'y avait rien. Une pierre posée dans l'herbe, bien droite. Personne ne sait qui l'a posée. J'ai demandé. On m'a répondu de noter autre chose.

Tu as posé la deuxième. Sans discours. Le maire a fait le discours à ta place, et il n'a pas fini.

On a allumé un feu. Le maire a voulu une majuscule : c'est la Flamme. Elle ne s'éteint pas pour un oubli, elle somnole sous la cendre et elle attend qu'on remette une bûche.

Le village a poussé. Une tente, un moulin qui tourne trop bien. Au bout de quelques séances, un animal est venu se tenir près des pierres, comme s'il les connaissait. On l'appelle le gardien. Il aurait pu repartir. Il est resté. Je lui ai demandé pourquoi, il a regardé ailleurs.

Ça fait du bruit, un village qui pousse, et le bruit voyage. Des bêtes du pays sont venues réclamer des choses. Elles finissent toutes par craquer, et elles repartent. Certaines reviennent, vexées. Elles repartent aussi.

Moi, je note tout. J'y étais ~~au premier rang~~ pas loin. Je ne suis jamais parti d'ici, et ce n'est pas le sujet.

Le maire dit que tout était prévu. Il dit aussi qu'il n'y a rien dans sa cave.

---

## 2. Le pays autour

*Dans l'app (v3.0) : le pays même, d'où viennent les 6 boss. Plus tard : les contrées, d'où viendront les 18 autres visiteurs.*

On ne montre jamais l'ailleurs. On voit ce qui en revient, et on écoute ce qui se dit à la taverne. Voici ce que le village croit savoir.

### Dans l'app (v3.0)

**Le pays même.** Juste autour du village. Des collines, de vieilles carrières, une fonderie froide que personne n'a rallumée, une forêt plus âgée que les cartes, une côte d'où vient le vent. Ce qui en sort n'est pas célèbre et n'a pas besoin de l'être : un vieux dragon rouge qui cherche le sommeil, deux colosses, une ombre, un courant d'air et un très vieil arbre. Ils n'ont pas fait le voyage, ils étaient là. Ils trouvent seulement que le village fait du bruit.

**Les lieux du Grand Chemin.** Dix endroits du pays même, que les sorties du joueur atteignent l'un après l'autre. Noms, phrases et images validés par Guillaume le 22/12/2026. Dans l'app : `constants/roadPlaces.ts`.

| Lieues | Lieu | Phrase |
|---|---|---|
| 1 | **La Haie aux merles** | Les merles se taisent quand tu passes, puis ils reprennent de plus belle. |
| 5 | **Le Verger oublié** | Personne ne taille plus ces pommiers. Ils donnent quand même. |
| 15 | **Les Collines rases** | De là-haut, on voit fumer toutes les cheminées du village. |
| 30 | **Les Carrières noyées** | La pluie a rempli les vieux trous. On y pêche, paraît-il. |
| 55 | **La Fonderie froide** | Les fours sont éteints depuis longtemps. Une chouette a pris le plus grand. |
| 90 | **L'Orée de la vieille forêt** | Les cartes s'arrêtent ici. La forêt était là avant elles. |
| 140 | **La Clairière aux fougères** | Les fougères ont caché le panneau. Quelqu'un l'a redressé pour toi. |
| 200 | **Le Col du vent** | Le vent passe ici avant d'aller secouer le moulin. |
| 300 | **Les Falaises grises** | Des mouettes nichent dans la pierre. On entend la mer avant de la voir. |
| 500 | **La Plage aux barques** | Le chemin arrive sur le sable. Un pêcheur connaît déjà ton village. |

### Plus tard

- **L'Armorique.** La plus proche. Des landes, des pierres levées, et Brocéliande, où les chevaliers se perdent exprès pour avoir quelque chose à raconter. Il en revient de la brume et des bonnets rouges trop petits. ⟲ (le lecteur français reconnaît, les autres ont le glossaire)
- **Les campagnes de France.** Derrière les collines. Des marais, des fontaines et des géants qui sèment des cailloux comme d'autres sèment des radis.
- **La Grèce.** Loin au sud, d'après les colonnes qui arrivent en morceaux. Chaque berger y a un cousin demi-dieu, et les héros parlent d'eux à la troisième personne.
- **Rome.** Tout y est droit : les routes, les ponts, les gens. Les oies y montent la garde et le font savoir.
- **L'Égypte.** Du sable, paraît-il, des énigmes et des jeux de plateau.
- **Les terres du Nord.** Froides, d'après la fourrure de ceux qui en descendent. On y raconte la même bataille chaque soir, en plus long.

Règle d'ordre : les premiers visiteurs qu'un joueur rencontre viennent du pays même, de Grèce ou du Nord, les contrées que tout le monde connaît. La Bretagne vient après.

---

## 3. Les habitants

### Les trois figures

*Dans l'app (v3.0) : aucune des trois n'a d'écran. Elles vivent dans les récits et dans les lignes des villageois.*

**Le maire.** Une idée par jour, une excuse par idée. Chaque victoire du village est la sienne, il a les affiches pour le prouver. On ne le voit jamais : on voit son balcon, trop grand. Il ne parle pas à l'écran, les autres le rapportent.

- Tic : il inaugure. Tout. Même ce qui est déjà inauguré.
- Lieux racontés, jamais peints : la mairie, son balcon, et sa cave, dont il ne parle pas.
- Sa statue n'existe pas encore. C'est un chantier (Plus tard, § 7), et il en parle comme si elle était faite.

**Le chroniqueur.** Il tient la Chronique, donc le dernier mot. Un peu lâche, un peu vantard, toujours à l'abri quand un visiteur arrive, toujours au premier rang quand il le raconte. Il n'a jamais quitté le village et change de sujet quand on le lui fait remarquer.

- Tic : il rature dès qu'il exagère. Il rature beaucoup.
- Lieu raconté : une fenêtre éclairée au-dessus de la taverne. C'est là que la lunette de l'Observatoire s'arrête, d'ailleurs.
- Il ment sur lui-même, jamais sur toi ni sur les chiffres.

**Le gardien.** L'animal du blason. « Gardien » est le mot du chroniqueur, de ce document et, à partir de v3.0.0, de l'écran : l'app dit « ton gardien » (`settings.crest_animal`, `village.crest_pick_title` et les clés du § 11.8, décision du 02/12) là où elle disait « ton animal », et nomme toujours l'espèce là où elle la connaît (`{{animal}}`, `village.crest_the_<a>`). L'avatar qui s'appelait « Gardien » (`avatars.guardian`) devient « Sentinelle » dans le même bloc (V2 b3), pour que le mot ne désigne qu'une chose ; ce nom attend la confirmation de Guillaume (plan v5 § 5).

- *Dans l'app (v3.0)* (`db/crestRules.ts`, `db/crest.ts`, `db/crestEvents.ts`) :
  - **Avant lui.** Deux yeux couleur os dans le coin du titre du village, et une ligne : « Quelque chose observe {{place}}. » (`village.crest_line_glow`, `components/village/crestLine.ts:27` ; les yeux dans `components/village/VillageScene.tsx`). Une image fixe. Rien ne compte les séances qui restent, rien n'approche.
  - **Son arrivée.** À la **8e séance qui a une pratique** (`REVEAL_AT`) : une sortie trop courte ne compte pas, une séance sans exercice comptable non plus. C'est une fête plein écran en trois temps (`components/session/BigFeastView.tsx`) : deux yeux et « Quelque chose bouge dans la forêt. », puis le portrait peint qui monte (« Un ours sort de la forêt. », une variante par espèce), puis le blason qui se pose, avec le compte qui l'explique (« 4 de tes 8 séances étaient de la force. »). Une fois par téléphone. Animations réduites : la dernière image seule. Si l'épilogue d'une campagne tombe le même soir, l'arrivée devient une carte de « Ce soir ».
  - **Lequel.** Tes huit premières séances décident, et pour de bon : la pratique qui en fait au moins 4 sur 8 (la plus récente si deux y arrivent), sinon le sanglier, qui porte en quartiers tes deux pratiques de tête. Ours pour la force, hermine pour le poids du corps, saumon pour le yoga, cerf pour la course, la marche et le cardio, cheval pour les sorties à vélo.
  - **Le choisir.** Dès qu'il est là, tu peux en prendre un autre parmi les six, dans les Réglages (« Ton gardien ») ou dans la feuille du blason. Un losange d'encre marque un choix fait à la main.
  - **Un second animal** rejoint le blason quand une autre pratique atteint 20 séances et 30 % du total. Ce n'est jamais le sanglier. Il se pose en bordure de l'écu et il y reste, sauf si tu choisis à la main le sanglier, qui prend alors tout l'écu.
  - **Il vieillit** avec les séances de la pratique qui l'a fait venir : adulte à 40, vénérable à 200, légendaire à 500. Pour le sanglier, toutes les séances comptent. L'animal que tu as choisi à la main porte le même âge. Tout est relu depuis ton journal : supprimer ou fusionner des séances peut le faire changer. Rien d'autre ne le fait reculer, ni une pause, ni une semaine vide, ni la Flamme.
  - **Ses robes.** Une robe d'hiver selon le mois et l'hémisphère, à partir d'adulte et jamais pour l'hermine. Une robe rare à partir d'adulte, quand ta meilleure flamme a atteint Soleil et que sa peinture existe ; tu peux la ranger. Elles se gagnent ou elles viennent avec la saison. Elles ne s'achètent pas.
  - **Où on le voit.** Dans le titre du village, sur le blason, avec sa ligne : « {{animal}} veille sur {{place}}. » (`village.crest_line_one`, et ses formes `_pair`, `_boar`, `_t`, `components/village/crestLine.ts`). Dans la feuille du blason, à sa fête d'arrivée, dans « Ce soir » et dans les Réglages. Sur la carte, vivant (plus bas). Nulle part ailleurs : ni à l'accueil, ni pendant la séance, ni dans l'onboarding, ni dans une notification, ni sur le widget, ni sur les cartes de partage.
  - **Deux dessins, un cadre.** Le blason dessiné (`components/village/Crest.tsx`) et le portrait peint (53 images, `constants/animalPortraits.ts`). L'écu est ce que les six ont en commun : là où le portrait est montré, le blason l'est aussi.
- *Dans l'app (v3.0), sur la carte* : le gardien vit sur la carte, peint pour les six espèces et leurs quatre âges (`content/village/life/guardian_*.json`), à une place à lui qui change avec le niveau du village. Il veille, regarde, fait quelques pas ; rien de ce qu'il fait ne lit la flamme. Avant son arrivée, aux niveaux 1 à 4 du village, deux yeux guettent depuis un couvert, avec un coup d'œil de temps en temps (`guardian_eyes.json`). Sa statue existe comme entité, mais elle n'est ni dessinée ni tapable (G8L-71, `src/engine/scene/square.ts`) : son libellé `village.iso.statue` existe dans les six fichiers et aucun toucher ne l'atteint. Aucun blason, aucun emblème de pratique, aucun animal du blason sur un bâtiment ou une bannière : le blason vit dans le titre du village.
- *Plus tard* (rien de construit) : son portrait sur la carte de partage d'une victoire ou d'une sortie, et une carte pour son arrivée ; une chose qu'il ramène, posée sur la place après un fait sportif ; une statue, hors des bâtiments, si une peinture tient pour les six.
- Il ne parle pas. Il se tient là, il regarde, il ramène des choses. Tout le village pense le comprendre, et personne n'a la même traduction. Personne ne sait pourquoi il est resté, et personne ne le saura.
- Quand un second animal le rejoint, le village n'explique rien. Le maire dit qu'il l'a invité.

Règles d'écriture :

- Une phrase sur le gardien marche pour les six. Il se tient, il veille, il regarde, il ramène. Il ne s'assoit pas, ne se couche pas, n'aboie pas. Dans une ligne de jeu où `{{animal}}` nomme l'espèce, pas de pronom ni d'accord : « il » est faux pour l'hermine. « Il » reste juste quand il renvoie à « ton gardien », le mot de l'écran comme du récit : « gardien » est masculin, pour l'hermine aussi.
- À l'écran, « ton gardien » nomme le rôle (le titre des Réglages et du choix, la fête d'arrivée, l'explication du blason). Une ligne de jeu qui raconte ce qu'il fait nomme l'espèce là où l'app la connaît (`{{animal}}`, `village.crest_the_<a>`) : « {{animal}} veille sur {{place}}. » reste telle quelle. Toute ligne qui le nomme a sa variante sans lui, pour les séances d'avant son arrivée.
- Il n'attend personne. Aucun de ses états ne suit la flamme du moment : ni sa place, ni son regard, ni sa robe, ni sa pose sur la carte, ni une ligne. Le feu a son chien (§ 6.1).
- Son arrivée ne se promet pas : jamais « débloque », jamais de compte à rebours, jamais « plus que 3 séances ». Hors de l'app, on dit « après quelques séances ».
- Il vieillit, il ne se muscle pas. Les mots de ses stades sont des âges (jeune, adulte, vénérable, légendaire), jamais une carrure.

Les six gardiens, une phrase chacun, pour la Chronique et pour le pinceau :

- **L'ours.** Il s'installe au milieu de la place, et personne n'ose lui demander de bouger.
- **Le cerf.** Il lève la tête, et on voit ses grands bois de tout le village.
- **Le cheval.** Il part au galop, et il est déjà au bout du chemin.
- **Le saumon.** Il remonte le ruisseau à contre-courant, sans jamais s'arrêter.
- **L'hermine.** On la voit quand elle le décide.
- **Le sanglier.** Il fonce tout droit et passe à travers les haies.

Le chien de la Tente reste un chien. La chèvre, la poule, la cigogne restent des animaux du décor. Aucun n'est le gardien, et Tiggy non plus.

### Tiggy

Tiggy est la minette du village : une écaille de tortue, noire fondue de brun, une tache crème au-dessus d'un œil, le menton clair. C'est elle, le chat de la Grange, celui de l'escalier de la Tour et celui de la Salle des héros. On la voit dormir aux trois endroits le même soir, et personne n'a réussi à compter les chats.

- **Farceuse.** Elle cache tout ce qui brille, puis elle dort dessus. On retrouve toujours ce qu'elle a pris, elle ne casse rien et ne fait perdre rien à personne.
- **Un peu magique, sans preuve.** On s'étonne, on n'explique pas. Elle n'a aucun pouvoir sur le jeu : pas d'XP en cadeau, pas de bonus, pas de rang.
- **Elle ne parle pas.** Les autres parlent d'elle. Si le joueur la rencontre pour la première fois, la phrase dit qui elle est : « Tiggy, la minette du village ».
- **Elle n'excuse pas une erreur.** Quand Bati s'est trompé, la phrase le dit aussi (« de l'XP oublié », la carte du rattrapage, `xp_repair`).

Dans l'app : la carte du rattrapage d'XP et une ligne de semaine tenue (`tonight_week_kept_4`). Sur la carte, c'est elle qui marche sur le rempart et qu'on voit près de la Salle des héros (`cat_bande.webp`). Environ un jour sur cinq, elle tire aussi sur les saucisses du cuisinier, chaque fois à un autre endroit : une surprise que rien n'annonce (`sausage_thief`).

### Le visage de Bati

Bati a deux visages, et ils ne se mélangent pas.

- **Pour tout le monde, dès le premier jour** (*Dans l'app (v3.0)*) : l'icône (un B dont la hampe est une tour, la porte éclairée par un feu, `assets/icon.png`) et le village. On n'y touche pas. L'icône, le lanceur et le widget n'ont pas d'animal : il serait faux pour cinq joueurs sur six. Sur le store, le gardien n'apparaît que comme un fait de l'app, dans les captures (`2-village.jpg`, `4-victory.jpg`) et sa puce.
- **Pour toi, après quelques séances** (*Dans l'app (v3.0)*) : le gardien. Il est à toi, il vieillit avec toi, il se tait. C'est le compagnon, pas le logo.

Pas de mascotte, pas de « Bâtisseur » avec un corps et un nom (le bâtisseur, c'est toi), pas d'esprit du feu qui parle.

Sur la fiche du store, le gardien est un fait de l'app, une ligne parmi les autres (v3.0.0, V2 b3 en fr et en, T pour les quatre autres ; en de et es, une coupe mesurée d'une autre puce d'abord, plan v5 § 3) :

- fr : « • Un gardien : il rejoint ton village après quelques séances » (60 caractères)
- en : « • A guardian: after a few sessions, it joins your village » (57 caractères)

### Toi

Pas un héros : les héros sont les vantards qui viennent. Les textes disent tu, toi, ton village, et quand un nom propre est nécessaire, celui du village (`{{village}}`). L'app ne te demande pas ton nom et le lore n'en invente pas. Ton portrait reste un portrait : il n'est jamais peint dans le village et la Chronique ne le décrit pas. Une séance bâtit le village, c'est tout le nom du jeu.

### Les villageois qui parlent (Dans l'app (v3.0))

Sept, avec un visage peint, cinq poses, une forme de phrase et des réserves de lignes (`constants/villagers.ts`, `locales/*.json` sous `villagers.*`, noms sous `villagers.names`). Ils ne parlent jamais d'une absence, jamais du corps de qui que ce soit (l'Herboriste donne des conseils généraux, c'est tout), jamais de Bati+.

| Voix | Où elle vit | Quand elle parle | Sa forme |
|---|---|---|---|
| **Le Forgeron** | la Forge, où il accueille | menus, repos, guide des quêtes, accueil de la Forge (`forge.smith_greeting`) ; pas aux records, qui ne sont pas annoncés | sec, court, parfois sans verbe |
| **La Guetteuse** | Tour de guet | menus, victoire contre un boss, sorties, guide des aventures | rapport : la première proposition n'a pas de verbe |
| **Le Sage** | Observatoire | menus, repos, guide de l'accueil, accueil après la première séance (§ 8.5) | une seule longue respiration, portée par une subordonnée |
| **La Championne** | Arène des champions | victoire contre un boss, seulement | un verdict, nominal, deux ou trois mots |
| **L'Herboriste** | Bosquet druidique | village, repos, guide du Journal, arrêt sur douleur | un impératif, puis la raison |
| **Le Ménestrel** | Feu de camp | village, repos, accueil après la première séance (§ 8.5) | il se donne en spectacle : questions, ruptures, longueurs folles |
| **La Fermière** | Ferme | village, repos, guide du village | une seule coulée en « et… alors… », sans s'arrêter |

Sur la carte, chacun marche autour de son bâtiment (`content/village/actors/*.json`, `home`) et, quand on le touche, dit une ligne de sa réserve (`villagers.<voix>`).

**Le Forgeron.** Il redresse, il rive, il vérifie deux fois. Il a forgé toutes les barres du village et les essaie lui-même, en cachette. Il parle peu et soupire avec précision. C'est dans son atelier qu'on forge les quêtes nouvelles.

- Tic : il met en vitrine tout ce que les visiteurs laissent.

**La Guetteuse.** Elle voit très loin et comprend un peu plus tard. Elle a sonné la corne pour un nuage, un mouton et le maire. Une cigogne s'est installée au-dessus d'elle et la juge d'un œil.

- Tic : elle compte les toits chaque matin, pour être sûre.
- C'est elle qui voit venir les visiteurs et qui les voit repartir. Elle tient le registre de la route.

**Le Sage.** Il sait tout sur ce qui est très loin et rien sur ce qui est devant lui. Il jure qu'il étudie le ciel. Sa lunette, elle, pointe vers la taverne.

- Tic : il s'endort sous les étoiles et se réveille pour les comètes, en glissant de son tabouret.

**La Championne.** La seule personne du village à porter ce titre. Elle a gagné l'unique tournoi jamais tenu ici, l'année où elle était la seule inscrite. Depuis, elle arbitre : la chèvre contre le garde, le lièvre contre la tortue. Elle n'a perdu qu'une fois, contre la poule, et le sujet est clos. Ce titre est le sien, aucun texte ne le donne au joueur. Elle est peinte en athlète : c'est une villageoise, pas un modèle pour toi.

- Tic : elle donne des points. À tout.

**L'Herboriste.** Elle regarde par terre pendant que le Sage regarde le ciel. Elle connaît chaque herbe du talus et leur a donné des noms, certains polis. Elle a une tisane pour chaque occasion. C'est la même tisane.

- Tic : elle étiquette. Les plantes, les pots, et parfois ce qui a eu le tort de rester immobile.
- Elle est la voix du soin : « bois », « dors », « assieds-toi si tu veux ». Jamais un mot sur ton corps à toi. Sa consigne de sécurité (« Une douleur vive, ce n'est pas de l'effort ») est exemptée de toutes les règles de mots.

**Le Ménestrel.** Il chante les victoires du village, de préférence avant qu'elles arrivent, pour être le premier. Il tient le chroniqueur pour un rival : l'un a les ratures, l'autre a les rimes. Il fait rimer « maire » avec beaucoup trop de choses ⟲, et le maire a fini par s'en rendre compte.

- Tic : il note tout pour la chanson. La chanson n'est jamais finie, mais elle est courte.

**La Fermière.** Levée avant le coq, d'accord avec personne. Elle a porté un veau sur ses épaules un matin, pour traverser le gué, et elle a continué par habitude. Le veau a beaucoup grandi. Elle n'en parle pas.

- Tic : elle dit « ça fera l'affaire » devant du marbre.

### Les villageois racontés (Dans l'app (v3.0) : muets)

Ils n'ont ni visage ni ligne. Les autres parlent d'eux, la Chronique les raconte, et sur la carte certains passent en marcheurs, sans bulle et sans toucher (`lines: null`) : l'apprenti à l'Armurerie, le meunier au Moulin, le garde aux Remparts, le carrier à la Carrière. Cinq autres marcheurs n'ont pas d'histoire ici (`gleaner` à la Grange, `squire` à l'Arène, `pilgrim` au Grand Chemin, `acolyte` au Bosquet, `porter` à la Fontaine). Décision du 02/12 (Q6) : ils restent muets tant qu'on ne les peint pas.

- **L'apprenti du forgeron.** Plein de bonne volonté, ce qui inquiète tout le monde. Il se bat avec le soufflet depuis le premier jour et le soufflet mène encore. Sa première épée est tordue, il la trouve « souple ».
- **Le meunier.** Son moulin tourne sans vent et il a décidé de ne pas chercher. Il parle au moulin. Il baisse la voix quand le moulin répond.
- **Le druide.** Il prédit le temps avec une assurance totale et deux réponses possibles. Il connaît les pierres du bosquet par leur prénom. Il fait l'arbre chaque matin, face à une chèvre qui le fait mieux. Il cherche sa faucille, que le gardien lui emprunte.
- **Le garde.** Consciencieux, casque à l'envers. Il salue tout ce qui se tient droit, murs compris. Il poursuit une chèvre sur les remparts depuis le premier rondin. Elle mène la ronde, maintenant.
- **Le carrier.** Il regarde partir les pierres comme des enfants qui quittent la maison. Il tapote les murs en passant.
- **L'instructeur du Champ de tir.** Patient, par nécessité. Il dit « presque » d'un ton égal, quelle que soit la distance.
- **Le pêcheur.** Il pêche dans la Fontaine, où il n'y a pas de poisson, avec une confiance entière.
- **La tavernière.** Elle a entendu toutes les histoires et n'en croit qu'une sur dix. Elle ne dit pas laquelle.
- **Le mage.** Il a enchanté un balai pour gagner du temps. Maintenant il y en a plusieurs, ils portent des seaux, et il affirme que c'était voulu, d'une voix qui monte.

---

## 4. Les bâtiments

### Dans l'app (v3.0)

21 bâtiments, noms de `village.buildings.*`, en cinq familles (`docs/screens/village.md`) :

- **les trois fondations** (Feu de camp, Tente, Mannequin de bois) montent avec ton niveau ;
- **les six métiers** (Champ de tir, Carrière, Forge, Puits, Moulin, Ferme), un bâtiment par muscle, montent avec le travail de ce muscle ;
- **les deux écoles** (Tour du mage, Bosquet druidique) montent avec ta façon de t'entraîner ;
- **les six agrandissements** (Tour de guet, Remparts, Armurerie, Fontaine, Observatoire, Grange) s'arrêtent au rang 3 ;
- **les quatre hauts faits** (Antre du dragon, Salle des héros, Arène des champions, Grand Chemin) comptent ce que tu as fait dehors et contre les visiteurs.

Un bâtiment a des rangs jusqu'à 10, sauf les agrandissements (3) et l'Antre, la Salle et l'Arène (5). Dans le village peint (`main`, et v3.0 si la carte reste éteinte), il a trois peintures (`rough`, `solid`, `grand`) ; au-delà du rang 5, la peinture reste `grand`, et aucun gag, aucun animal, aucun personnage n'y est peint. Les rangs gagnés ne baissent jamais. Les Remparts gardent aussi une pierre par niveau à partir du 21e, posée en rangs décalés.

### Dans l'app (v3.0), sur la carte

Cinq stades (`rough` à `mythic`), sauf l'Antre, la Salle et l'Arène, qui n'ont pas de `legendary` (`content/village/buildings/*/building.json`). Une suite de gags par bâtiment, de 3 à 7 selon le bâtiment, qui change avec les rangs, peinte sans personne (`gag`). Des animaux de décor (chat, poules, oiseaux, souris, lucioles, un dragon, `content/village/life/`), le gardien (§ 3, sa statue n'est pas dessinée), les villageois qui parlent et des marcheurs muets (§ 3).

Deux ouvrages sans rang suivent le niveau du village et ouvrent le panneau du village au toucher :

- **le Donjon** (`keep`, `village.buildings.keep`), du niveau 7 au 12 : un socle de pierre sous une plate-forme de bois, puis une tour couverte d'ardoise, le donjon entier, une galerie de bois et une tourelle, et au 12 un donjon doré, un étendard uni et un fanal ;
- **le monument**, du niveau 10 au 12 : un socle blanc et une épée plantée, puis un voile rouge, puis un héros de bronze.

Au niveau 10 à 12 du village, le Feu de camp devient aussi un grand feu (plus bas). Tout cela part avec la carte : en v3.0 si elle s'allume, sinon en v3.1.

### Plus tard : les fiches

Une phrase par bâtiment, le texte permanent du bâtiment. C'est le premier morceau du lore à livrer, dans la feuille du bâtiment. Chaque fiche décrit ce qui est peint ou ce qui est raconté, jamais un dessin qui n'existe pas.

### Les six métiers

**Le Champ de tir**
Fiche : « Des cibles de paille, et une clôture derrière pour les flèches qui passent à côté. »
Sur la carte : au rang 9, une flèche fendue en deux par une autre. L'instructeur dit « presque ».

**La Carrière**
Fiche : « Toutes les pierres du village sortent d'ici, taillées une à une. »
Chaque mur commence ici. Les pierres posées gardent parfois une empreinte de main, et le carrier ne les lave jamais.

**La Forge**
Fiche : « Le Forgeron bat le fer ici, et c'est ici que tu forges tes quêtes neuves. »
  en : "Every bar in the village comes out of here, and the new quests too, still warm."
Les quêtes neuves sont la page qu'ouvre ce bâtiment dans l'app. Sur la carte : la forge à fanion au palier `legendary`, et une épée tordue en gag, celle de l'apprenti. L'épée plantée, elle, est au monument.

**Le Puits**
Fiche : « Le puits du village. On y tire de l'eau fraîche du matin au soir. »
Sur la carte : une planche sur deux pierres, puis une dalle givrée avec une bande fondue. Au palier `mythic`, un coffre, dont personne n'a la clé.

**Le Moulin**
Fiche : « Il tourne même sans vent. Le meunier préfère ne pas savoir pourquoi. »
Sur la carte : une galerie au palier `grand`, que le maire appelle son balcon. Un sac, un chapeau, une ancre que personne n'explique. Le Spectre des Bourrasques l'accuse de lui prendre son vent.

**La Ferme**
Fiche : « La Fermière y élève ses poules et sa vache. »
Sur la carte : un veau, puis un jeune taureau, puis un taureau, avec un joug rembourré. À la fin, le joug est sur son propre dos. Il a l'air content. Le pommier, lui, a réglé une affaire à lui seul (§ 5, le Père des Racines).

### Les deux écoles

**La Tour du mage**
Fiche : « Les balais y travaillent seuls. Le mage assure que c'était prévu. »
Sur la carte : un balai, des seaux, une flaque qui sort par la porte, puis les balais pendus à la barre pour sécher.

**Le Bosquet druidique**
Fiche : « Des pierres levées autour d'un vieux chêne, plus vieilles que le village. »
Le druide dit qu'elles sont en avance. L'Herboriste y a son jardin et ses pots étiquetés. La nuit, des petites lumières y font la ronde, et le druide assure que ce sont des lucioles.

### Les six agrandissements

**La Tour de guet**
Fiche : « La Guetteuse y monte la garde et note au registre tout ce qui arrive par la route. »
  en : "The Watcher sees everything coming and logs it, sheep included."
Sur la carte : la cigogne, son nid, un balai, un seau. Elle monte à chaque rang pour voir venir de plus loin des visiteurs qu'on entend de toute façon.

**Les Remparts**
Fiche : « Le garde surveille le mur. La chèvre surveille le garde, d'en haut. »
Dans l'app (v3.0) : une pierre par niveau à partir du 21e. Sur la carte : une porte crénelée au palier `grand`, les tourelles au `mythic`, la chèvre sur le mur. Rien n'y est jamais entré de force, sauf la chèvre, qui n'a pas forcé. Les visiteurs s'installent devant et réclament : c'est tout ce qui leur arrive.

**L'Armurerie**
Fiche : « Les armures y sont bien rangées. L'une d'elles se promène la nuit. »
Sur la carte : des pièces posées, un pied-de-biche, des mannequins d'armure. Un chevalier est resté coincé dans une armure, on l'a sorti, l'armure a continué sans lui. C'est l'atelier du Forgeron quand il ne forge pas.

**La Fontaine**
Fiche : « La fontaine de la place. On s'y retrouve pour bavarder en remplissant les seaux. »
Un bassin, puis des étages, des arcs d'eau. Sur la carte : une paire de bottes posée à sécher au bord, que l'eau change en pierre rang après rang, puis un chapeau et un maillet, pétrifiés à leur tour. Le pêcheur jure qu'il les a sorties de l'eau.

**L'Observatoire**
Fiche : « Le Sage y pointe sa lunette vers les étoiles, et souvent vers la taverne. »
Sur la carte : une coupole, une grande lunette, un arbre qui a poussé à côté sans demander. Le Sage y dort plus qu'il n'y regarde.

**La Grange**
Fiche : « Le foin monte un peu plus haut à chaque saison, et le chat dort tout en haut. »
Sur la carte : le chat au sommet, les poules en bas. La Fermière y range tout ce qui ne rentre pas à la Ferme.

### Les quatre hauts faits

**L'Antre du dragon**
Fiche : « La grotte du dragon. Même de loin, on sent l'odeur de fumée. »
Dans l'app (v3.0) : il compte les boss différents qui ont craqué au moins une fois, rangs à 1, 2, 3, 4 et 6. Sa feuille montre une bannière par boss. Écaille-de-Feu dit que c'est sa chambre (§ 5). Il l'a réclamée, il a craqué, il est reparti. Plus tard, il revient y dormir en invité.
Sur la carte : au palier `mythic`, un dragon dort dans la grotte sur le tas, et un autre est sculpté au sommet. Le tas est un tas : le lore ne dit pas de quoi. Les os et les squelettes des stades `solid` et `grand` sont encore peints (vu le 04/12) : à repeindre avant l'allumage, sinon l'Antre reste éteint (`BLD_PEINTS.dragon_lair`, § 12).

**La Salle des héros**
Fiche : « On y grave le nom de chaque route menée jusqu'au bout, et le chat y fait ses griffes. »
Dans l'app (v3.0) : elle compte les **routes** finies, les aventures sans boss, rejouées comprises (« La route du bûcheron », « Le Chemin de l'Écuyer »), rangs à 1, 2, 4, 7 et 10. Les routes sont deux aujourd'hui, et le village les refait volontiers.
Sur la carte : Tiggy s'est installée dedans, deux statues de guerriers de pierre gardent la porte au `mythic`. Le héros de bronze du monument, sur la place, est un héros si ancien que son socle est illisible. Il serait vexé de le savoir.

**L'Arène des champions**
Fiche : « Les vantards y reviennent pour leur revanche. La Championne compte les points. »
Dans l'app (v3.0) : elle compte les **revanches**, les aventures de boss finies une nouvelle fois après la première victoire, rangs à 1, 3, 6, 10 et 15. Elle n'accueille rien : la revanche se joue en rejouant l'aventure (§ 5).
Sur la carte : de la craie, des gantelets, un gantelet géant.
Plus tard : la poule. Dans les récits, l'arène est à elle entre deux revanches, et la Championne la note avec sévérité. Elle n'est pas encore peinte.

**Le Grand Chemin**
Fiche : « Le Grand Chemin, la route que bâtissent tes sorties. Plus tu sors, plus elle va loin. »
Dans l'app (v3.0) : il monte avec les **lieues** parcourues dehors, rangs de 1 à 5 500 lieues. Sur la carte : une passerelle, puis un pont de pierre fortifié ; la tortue dort sur la borne au rang 9. C'est par là que les visiteurs arrivent, et par là qu'ils repartent, plus vite.

### Les trois fondations

**Le Feu de camp**
Fiche : « Tout le village s'y assoit, et le chien y a la meilleure place. »
Sur la carte : un cercle pavé, une marmite, des bancs au palier `solid` ; un chien roulé en boule sur un sac plié. Aux niveaux 10 à 12 du village, il devient un grand feu : une vasque de bronze sur trois piliers, puis une arcade, puis un soleil doré. C'est le cœur de la place et le foyer de la Flamme (§ 6.1). Le Ménestrel y chante, souvent trop tôt.

**La Tente**
Fiche : « Une lanterne, des outils rangés, et un gros chien qui ronfle sous la tente voisine. »
Sur la carte : un coffre et un râtelier au palier `grand`, un fanion, un coffre encore au `mythic`. Personne ne sait qui a planté le premier piquet. À côté, une petite tente a fini par tenir debout, et un gros chien y dort.

**Le Mannequin de bois**
Fiche : « Il ne bouge pas, sauf quand on le frappe : alors, il répond. »
Sur la carte : une quintaine au repos, un casque posé dans le sable. Le seul habitant que les vantards arrivent à provoquer, et il leur rend la politesse.

### Les lieux du décor

Racontés, jamais peints à ce jour. Ni fiche, ni rang.

- **La taverne.** Là où les histoires prennent du volume. La tavernière y essuie la même chope.
- **La mairie et son balcon.** Un balcon plus grand que le bureau, des affiches à la gloire du maire, une petite porte de cave derrière le lierre.
- **La place.** Autour du Feu de camp. Sur la carte : le monument.
- **Le ruisseau.** Il passe sous le pont.

Plus tard : **la Maison du Mécène**, une belle maison pour le plaisir des yeux. Ni fiche, ni rang, et aucun lien avec ce que le village a gagné.

---

## 5. Le bestiaire

### Dans l'app (v3.0)

Six boss en v3.0, tous du pays même, et deux de plus avec les chapitres 2 (`bosses.*`, `assets/images/bosses/`, `docs/gameplay/boss-fights.md`). Chacun a un nom, un nom de revanche, quatre peintures (normal, blessé, vaincu, légendaire) et quatre réserves de provocations dites pendant la séance (`idle`, `crit`, `resist`, `enrage`). En v3.0, chacun gagne une réplique d'arrivée et une réplique de départ (V2 b5), et une ligne de boss sous le résultat (V2 b3), avec le titre « {{boss}} a craqué » : elle dit que c'est ta séance qui l'a fait craquer.

### Plus tard

Dix-huit visiteurs de plus, 8 héros et 10 créatures venues de loin. Les répliques de revanche. Les objets laissés au village.

### Les mots du combat

**À l'écran : « boss » et « PV ».** Dans les récits : « visiteur », son « ego » (un héros) ou son « obstination » (une créature). Jamais les deux registres sur le même écran.

| Dans l'app | Dans l'histoire |
|---|---|
| Boss | un visiteur |
| PV d'un héros | son ego |
| PV d'une créature | son obstination |
| Un coup | ce qu'une série fait à la barre |
| Critique | un coup qui porte là où ça vexe |
| Faiblesse (×1,5 si l'exercice touche ce muscle) | le sujet qui le fâche |
| Résistance (×0,5) | le sujet qui l'ennuie |
| Rage, sous 25 % des PV | il hausse le ton |
| Chromatique (1 chance sur 20) | il s'est mis sur son trente-et-un, on ne sait pas pour qui |
| Triomphe (+100 XP) | il a craqué sous tes coups à toi, sans personne d'autre |
| Forme légendaire | le même, revenu plus pompeux pour sa revanche |
| Rang de menace | à quel point il est têtu, jamais ce que le village risque |
| PV à zéro | il craque, il est reparti |
| « Vaincu » (compteurs, journal, trophées) | accepté hors des récits : c'est un résultat |

Mots refusés pour un visiteur, partout : « tombé », « abattu », « à terre », « mort », « tué ».

### Les règles du combat

- **Une aventure, un visiteur au bout.** Il arrive, il s'installe devant le village, il réclame ou il défie.
- **Chaque séance de l'aventure fait descendre sa barre.** Le calcul est celui de l'app (`db/bossFights.ts`), le lore n'y touche pas.
- **Le Critique** : 15 % de chance quand une série dépasse le prescrit d'une répétition, au plus une, et le coup compte double. Jamais pour la vitesse, jamais pour un échec, jamais pour un volume sans fin.
- **À zéro, il craque et il repart.** Le héros trouve une excuse et repart vexé. La créature lâche ce qu'elle réclamait et repart la queue basse.
- **Personne ne meurt, personne n'a mal.** Les peintures « blessé » montrent des fissures de lumière, sans sang : il craque, c'est tout. Les peintures « vaincu » montrent un visiteur assis, à genoux, roulé sur lui-même, vivant.
- **Le village ne risque rien.** Un visiteur ne menace jamais de casser quoi que ce soit, ni toi, ni le village.
- **Rien ne dépend du temps.** Un visiteur ne regagne rien, ne hausse pas le ton parce qu'on n'est pas venu, ne s'en va pas. Une aventure laissée garde ses PV. Il campe devant la porte, c'est un têtu.
- **Ta séance est ce qui le fait craquer.** La ligne de boss le dit, avec toi ou ta séance pour sujet ; le gag (le maire, la chèvre, le linge) vient après. Les lignes des 18 visiteurs venus de loin, plus bas, sont à reprendre sur cette règle avant d'être livrées.

### Les provocations (Dans l'app (v3.0))

Le visiteur parle pendant la séance, une ligne à la fois (`BossTauntOverlay`, `bosses.*.{idle,crit,resist,enrage}`). Il te tutoie. Il parle de lui, de ce qu'il réclame, du village à la troisième personne. Les protections s'appliquent à chaque ligne :

- rien sur ton corps, ton souffle, ta sueur, tes jambes ;
- aucune mort, aucune blessure, aucun « je t'enterre » ;
- aucune menace contre toi ni contre le village ;
- rien qui punisse le repos (« repose-toi, c'est là que je travaille » est refusé) ;
- pas de « héros » en vocatif : tu n'en es pas un ;
- seules les lignes de rage (`enrage`) portent un « ! ». La rage, c'est lui qui hausse le ton.

Les lignes à réécrire, à index constant, sont au § 11.6.

### Les 6 créatures du pays (Dans l'app (v3.0))

Elles n'ont pas fait le voyage : elles étaient là, et elles trouvent que le village fait du bruit. Leur barre est leur obstination. Les deux colosses, de pierre et de fer, sont ceux que le village appelle « les golems » : c'est le surnom qui a donné son titre à l'aventure « Le golem ». Les titres seedés ne changent pas (`enTitle` est la clé des sauvegardes).

Dans chaque fiche, `Arrivée`, `Départ` et `Ligne de boss` sont dans l'app en v3.0 ; `Revanche` et ce qu'il laisse sont Plus tard.

#### Écaille-de-Feu

Dans l'app (v3.0) : `bosses.fire_dragon`, revanche « Écaille-de-Feu le Couronné » (Firescale the Crowned).

- **Ce que c'est :** un vieux dragon rouge, couvert d'écailles, qui crache des étincelles quand il est contrarié. La peinture le met dans une caverne de braise, c'est là qu'il dormait.
- **Ce qu'il réclame :** sa grotte, qui était sa chambre bien avant la première pierre, et du silence.
- **Comment il craque :** il s'installe à l'entrée et refuse de bouger. Le village continue autour de lui, et ta séance finit de le lasser : il rend la grotte et part dormir sur un volcan.
- Arrivée : « Cette grotte est ma chambre, et ton village m'a réveillé. »
  en : "This cave is my bedroom, and your village woke me up."
- Départ : « Garde ta grotte. Je vais dormir sur un volcan, c'est plus calme. »
  en : "Keep your cave. I'll sleep on a volcano, it's quieter."
- Ligne de boss : « Après ta séance, Écaille-de-Feu a rendu la grotte en crachant des étincelles. »
  en : "After your session, Firescale gave the cave back, spitting sparks."
- Revanche : « Me revoilà avec une couronne, et je veux toujours ma grotte. »
  en : "I'm back with a crown, and I still want my cave."
- Plus tard, ce qu'il laisse : une écaille tiède, sous le coffre de la Tente. La Tente n'a plus jamais froid.
- Plus tard, et après : le jour où l'Antre est assez grand, il revient y dormir, en invité.

#### Le Roi des Carrières

Dans l'app (v3.0) : `bosses.stone_golem`, revanche « Le Grand Roi des Carrières » (The Great Quarry King).

- **Ce que c'est :** un colosse de rochers, fendu d'une lumière orange, le poing levé.
- **Ce qu'il réclame :** les pierres de ton mur, qui viennent de sa carrière.
- **Comment il craque :** il tire sur les pierres, mais ton mur tient. Après ta séance, il les laisse où elles sont et repart.
- Arrivée : « Les pierres de ton mur viennent de ma carrière. Je viens les reprendre. »
  en : "The stones in your wall came from my quarry. I've come to take them back."
- Départ : « Garde-les. Elles se tiennent mieux chez toi, les ingrates. »
  en : "Keep them. They behave better at your place, the ungrateful lot."
- Ligne de boss : « Après ta séance, le Roi des Carrières a laissé ses pierres dans ton mur et il est reparti. »
  en : "After your session, the Quarry King left his stones in your wall and went home."
- Revanche : « Je reviens plus gros, avec de nouvelles pierres. Cette fois, je reprends tout ton mur. »
  en : "I'm back and bigger, with new stones. This time I'm taking your whole wall."
- Plus tard, ce qu'il laisse : un éclat de roche encore tiède, qui cale la grande roue de la Carrière.

#### Le Baron de Fer

Dans l'app (v3.0) : `bosses.iron_golem`, revanche « Le Baron d'Acier » (The Steel Baron).

- **Ce que c'est :** un colosse de fer qui se fait appeler Baron, et qui y tient. Il parle de haut à tout le monde.
- **Ce qu'il réclame :** tout le fer du village, qui lui revient de droit, d'après lui.
- **Comment il craque :** il réclame, il exige son titre, il se vexe que ton fer brille plus que son armure. Après ta séance, il repart sans un morceau de fer, en faisant comme s'il n'en voulait pas.
- Arrivée : « Je suis le Baron de Fer. Tout le fer de ton village me revient de droit. »
  en : "I am the Iron Baron. Every scrap of iron in your village is mine by right."
- Départ : « Garde ton fer. Un baron ne court pas après des fers à cheval. »
  en : "Keep your iron. A baron doesn't go chasing horseshoes."
- Ligne de boss : « Après ta séance, le Baron de Fer est reparti sans un morceau de ton fer. »
  en : "After your session, the Iron Baron left without a scrap of your iron."
- Revanche : « Me revoilà en acier. Cette fois, ton fer repart avec moi. »
  en : "I'm back in steel. This time your iron leaves with me."
- Plus tard, ce qu'il laisse : un gantelet oublié sur l'enclume. Le Forgeron l'a mis en vitrine à l'Armurerie.

#### Ombre-Lovée

Dans l'app (v3.0) : `bosses.shadow_serpent`, revanche « Ombre-Lovée la Gigantesque » (Nightcoil the Colossal).

- **Ce que c'est :** un serpent d'ombre, long, sans épaisseur, qu'on voit surtout du coin de l'œil.
- **Ce qu'elle réclame :** la nuit. Elle veut qu'on éteigne les lanternes.
- **Comment elle craque :** elle se cache dans les coins sombres. Le village allume ses lanternes une à une, et ta séance allume la dernière : elle n'a plus où se mettre.
- Arrivée : « Ton village a trop de lanternes. Je viens les éteindre et garder la nuit pour moi. »
  en : "Your village has too many lanterns. I've come to put them out and keep the night for myself."
- Départ : « Avec toutes ces lanternes, je vais finir ma nuit ailleurs. »
  en : "With all these lanterns about, I'll finish my night somewhere else."
- Ligne de boss : « Ta séance a allumé la dernière lanterne. Ombre-Lovée n'avait plus où se mettre. »
  en : "Your session lit the last lantern. Nightcoil had nowhere left to go."
- Revanche : « J'ai grandi dans le noir. Il va falloir éteindre des lanternes. »
  en : "I've grown in the dark. Some of those lanterns will have to go out."
- Plus tard, ce qu'elle laisse : un anneau d'ombre par terre, dans la Salle des héros. Le soleil ne le déplace pas, et le chat s'y met au frais.

#### Le Spectre des Bourrasques

Dans l'app (v3.0) : `bosses.wind_wraith`, revanche « Le Spectre des Tempêtes » (The Storm Wraith).

- **Ce que c'est :** un grand courant d'air avec des manières, une cape de brume et une voix qui fait claquer les volets.
- **Ce qu'il réclame :** son vent, qui fait tourner ton moulin.
- **Comment il craque :** il souffle sur le village pour reprendre son vent. Les ailes tournent pareil et le linge sèche plus vite. Ta séance dure plus longtemps que son souffle, et il repart en petite brise.
- Arrivée : « Pardon pour les volets, mais le vent qui fait tourner ton moulin est à moi. »
  en : "Sorry about the shutters, but the wind turning your mill belongs to me."
- Départ : « Ton moulin tourne sans moi. Très bien, je vais souffler ailleurs. »
  en : "Your mill turns without me. Fine, I'll go and blow somewhere else."
- Ligne de boss : « Tu as tenu plus longtemps que son vent. Le Spectre est reparti en petite brise. »
  en : "You outlasted his wind. The Wraith left as a gentle breeze."
- Revanche : « Je reviens en soufflant plus fort. Ton moulin tourne avec mon vent, je le reprends. »
  en : "I'm back and blowing harder. Your mill turns on my wind, and I want it back."
- Plus tard, ce qu'il laisse : un lambeau de cape pris dans la girouette de la Grange.

#### Le Père des Racines

Dans l'app (v3.0) : `bosses.forest_titan`, revanche « Le Grand-Père des Racines » (Grandfather Root).

- **Ce que c'est :** un titan de bois, haut comme trois granges, barbe de mousse, voix de plancher.
- **Ce qu'il réclame :** la place. Ses racines passaient là avant les murs, et il demande au village de se pousser un peu, poliment.
- **Comment il craque :** il avance ses racines vers les pavés, à son rythme. Le village bâtit plus vite qu'il ne pousse, et il trouve le pommier de la Ferme bien tenu. Après ta séance, il retire ses racines.
- Arrivée : « Pousse-toi un peu, mes racines passaient ici avant tes murs. »
  en : "Shift over a bit, my roots ran through here before your walls."
- Départ : « Je repasserai voir ton pommier au printemps, il est bien tenu. »
  en : "I'll be back in spring to see your apple tree, it's well kept."
- Ligne de boss : « Après ta séance, le Père des Racines a retiré ses racines de tes pavés. »
  en : "After your session, Rootfather pulled his roots out from under your cobbles."
- Revanche : « J'ai grandi d'une branche ou deux. Pousse-toi encore un peu. »
  en : "I've grown a branch or two. Shift over a bit more."
- Plus tard, ce qu'il laisse : une souche noueuse au Bosquet druidique. Elle fait une feuille par an.

### Les 2 visiteurs des chapitres 2 (Dans l'app, migration `0097`)

Deux grosses bêtes du pays, choisies sur croquis par Guillaume le 20/12/2026. Chacune suit le visiteur du
chapitre 1 : l'arbre pour les tractions, le fer et les têtus pour les pompes. Les répliques sont dans
`locales/*.json`.

#### La Grande-Duchesse

`bosses.high_duchess`, revanche « L'Archiduchesse » (The Archduchess). Le nom joue sur le hibou grand-duc.

- **Ce que c'est :** une chouette géante, rousse et crème, vexée d'avance. On dit « elle ».
- **Ce qu'elle réclame :** ta barre de traction, comme perchoir.
- **Comment elle craque :** elle essaie tout ce qui est plus haut ou plus large, revient toujours à ta barre, et finit par se pousser. Vaincue, elle tourne la tête.

#### Tête-d'Acier

`bosses.steel_ram`, revanche « Tête-d'Or » (Goldhorn). Steelhorn en anglais, Stahlschädel en allemand (un *Dickschädel* est un têtu).

- **Ce que c'est :** un bélier géant aux cornes d'acier rivetées, un sourcil levé. On dit « il ».
- **Ce qu'il réclame :** la route, toute droite, sans faire le tour de rien.
- **Comment il craque :** il pousse, tu pousses, il s'ennuie le premier. Il fait demi-tour, et il tient à la différence avec reculer.

### Le visiteur de la série des ATR (Dans l'app, migration `0099`)

Le chapitre 1, « Sur les mains », reprend le Spectre des Bourrasques : on y tient plus longtemps que son vent.
Le chapitre 2, « La tête en bas », a un visiteur neuf, choisi sur images par Guillaume le 27/12/2026.

#### Le Marquis à l'Envers

`bosses.upside_marquis`, revanche « Le Grand Marquis à l'Envers ». The Upside-Down Marquis en anglais.

- **Ce que c'est :** une chauve-souris géante en perruque et col de dentelle, pendue par les pattes. On dit « il ».
- **Ce qu'il réclame :** ton porche, pour s'y pendre. À ses yeux, c'est tout le village qui est à l'envers.
- **Comment il craque :** tu montes sur les mains, il te voit enfin à l'endroit, et ça lui donne le tournis. Il rentre chez lui sur ses deux pattes, très vexé.

#### L'horlogère (chapitre 3, migration `0101`)

« Sur une main » n'a pas de visiteur. L'horlogère du village refait le petit acrobate en laiton qui se tenait sur une main
en haut de l'horloge, et tu lui sers de modèle. Le premier a deux mains gauches, le deuxième tient quatre secondes, le
troisième tient. À la fin, il remonte sur l'horloge, et il te ressemble.

### La revanche (Dans l'app (v3.0))

Un visiteur reparti peut revenir, si tu le veux. Il a ruminé, il a répété devant une glace, il revient **plus pompeux** : c'est sa forme légendaire, avec un nom à la hauteur de son ego.

Les règles, telles que l'app les fait (`db/adventures.ts`, `db/bossFights.ts`) :

- **Tu rejoues l'aventure.** Rien n'est automatique, aucune lettre, aucun rappel. Personne ne te le demande.
- **Même séance.** La quête ne s'allonge pas, l'objectif ne monte pas. Seule sa réserve grossit : ×1,25 par rang de revanche, ×2 au plus. Le coup final reste garanti.
- **Ce qui a été gagné reste.** La bannière, les rangs déjà pris, le succès ne bougent pas. Une revanche ne retire rien, finie ou non.
- **L'Arène des champions compte les revanches** et monte à 1, 3, 6, 10 et 15. La Championne note.
- **Le visiteur ne menace toujours rien.** Il veut avoir raison, c'est tout.

---

### Plus tard : les 18 visiteurs venus de loin

Ils n'existent pas dans l'app. Le glossaire livré ne les nomme pas, la fiche du store non plus. Règles d'arrivée : jamais l'Ankou dans les premières aventures, et les premiers venus sont de Grèce ou du Nord. Chacun a une arrivée, une ligne de boss, une revanche et une entrée de Chronique ; l'objet laissé n'apparaît qu'après la fusion du moteur, à côté d'un bâtiment, jamais comme une variante de bâtiment.

#### Les 8 héros

Leur barre est leur ego. Ils craquent, trouvent une excuse, repartent vexés et envoient une statue de leur personne, forcément plus grande que nature.

**Héraclès (Grèce).** Il a fini ses douze travaux et ne sait plus quoi faire de ses après-midi. Il veut sortir plus de pierres de la Carrière que le village. Le village les pose une à une, et le mur est fini avant son tas.

- Arrivée : « Douze travaux, c'est fait. Montre-moi le treizième, que je rentre dîner. »
- Ligne de boss : « Le mur a été fini avant son tas, et Héraclès dit que douze, c'était très bien. »
- Revanche : « Treize est un très beau chiffre, finalement, et j'ai apporté mes propres pierres. »
- Laisse : sa statue, bras levés ; sa massue, qui sert de banc au Feu de camp.

**Ulysse (Grèce).** Il laisse un grand cheval de bois devant les Remparts et attend dedans. Le village, occupé à ses quêtes, n'ouvre pas. Le garde salue le cheval chaque matin. La chèvre monte dessus.

- Arrivée : « Ce cheval est un cadeau. Je ne suis pas dedans. Personne n'est dedans. »
- Ligne de boss : « Personne n'a ouvert la porte, et le cheval a fini par sortir d'Ulysse. Ou l'inverse. »
- Revanche : « Voici un cheval plus grand : cette fois, il y a une sonnette. »
- Laisse : les planches du cheval, numérotées, à la Grange.

**Atalante (Grèce).** Elle défie le village à la course sur le Grand Chemin. Elle part très vite, puis s'arrête trois fois sous le pommier, parce qu'une pomme par terre, elle n'a jamais su passer devant. Le village arrive à son pas.

- Arrivée : « On court jusqu'à la borne. Je te laisse choisir le jour de ma victoire. »
- Ligne de boss : « Le village est arrivé à son pas, comme la tortue : Atalante parle de pommes semées. »
- Revanche : « Même course. J'exige qu'on ramasse les pommes avant le départ. »
- Laisse : son arc, porte-manteau de l'instructeur au Champ de tir.

**Yvain, le Chevalier au Lion (Armorique).** Il verse de l'eau sur la margelle pour déclencher un orage. L'orage vient, pour lui seul : un petit nuage, bien centré. Son lion va se poster près du gardien et refuse de choisir un camp.

- Arrivée : « Écarte-toi de la fontaine. Je vais te montrer un orage, un vrai. »
- Ligne de boss : « La Fontaine est restée calme. Il a plu sur Yvain, et sur lui seul. »
- Revanche : « J'ai changé d'eau. Celle-ci vient de très loin. Elle est vexée aussi. »
- Laisse : son écu, au bord de la Fontaine, bain des moineaux.

**Gargantua (campagnes de France).** Poser des pierres, c'est lui. Il lance ses palets de loin, n'importe où, et aucun ne tient debout. Le village pose les siennes une par une, d'aplomb.

- Arrivée : « Tu poses des pierres, à ce qu'on dit. Regarde bien, je te montre. »
- Ligne de boss : « Ta séance a posé la dernière pierre d'aplomb. Gargantua l'a trouvée trop petite pour s'y asseoir, et il est reparti. »
  en : "Your session set the last stone plumb. Gargantua found it too small to sit on and went home."
- Revanche : « J'ai pris de plus grosses pierres. Et un fil à plomb, au cas où. »
- Laisse : un socle seul, qui dépasse la mairie ; ses palets, bancs du Bosquet.

**Horatius (Rome).** Il a tenu un pont seul contre une armée et le raconte à chaque pont. Il se plante au milieu du nôtre. Le village passe par le gué, juste à côté, avec ses pierres.

- Arrivée : « Ce pont est tenu. Nul ne passera. Je l'ai fait à Rome, renseigne-toi. »
- Ligne de boss : « Le village est passé par le gué pendant qu'Horatius tenait le pont, par principe. »
- Revanche : « J'ai fait garder le gué. Maintenant, on va voir qui passe. »
- Laisse : sa lance, entre deux poteaux, près du Mannequin.

**Setni, le prince magicien (Égypte).** Il a entendu parler d'un livre où tout le village est écrit. Il le joue au senet et perd une partie contre le meunier, une contre la tavernière, une contre l'apprenti, qui ne connaissait pas les règles.

- Arrivée : « Tu as un livre. J'ai un plateau de jeu. Nous allons nous entendre. »
- Ligne de boss : « Trois parties, trois défaites, la dernière contre l'apprenti. Setni repart sans livre. »
- Revanche : « Nouveau plateau, nouvelles règles. Cette fois, c'est moi qui les explique. »
- Laisse : son plateau, table de la taverne ; son coffre de voyage, abreuvoir de la Ferme.

**Beowulf (terres du Nord).** Aucun monstre ce jour-là. Faute de mieux, il défie le Mannequin de bois. La quintaine fait un tour complet et lui rend la politesse. Il se retrouve assis dans l'herbe, très étonné, sans une égratignure.

- Arrivée : « On m'a promis un monstre. Où est-il, et où sont les témoins ? »
- Ligne de boss : « Le Mannequin a tenu bon. Beowulf s'est assis dans l'herbe, les yeux ronds. »
  en : "The Dummy held firm. Beowulf sat down in the grass, wide-eyed."
- Revanche : « J'ai relu mes notes. Le mannequin a triché. Qu'on me le présente. »
- Laisse : son bouclier rond, heurtoir de la porte des Remparts.

#### Les 10 créatures venues de loin

Leur barre est leur obstination. Elles réclament quelque chose, finissent par lâcher et laissent un trophée.

**L'Ankou (Armorique).** Il fait sa tournée de nuit sur une charrette qui grince. Il ne s'arrête que si on lui fait signe. Personne ne fait signe, le village a des murs à monter. Il repart à l'aube, la charrette vide et les essieux bien graissés par la Fermière, qui ne supportait plus le bruit. Jamais dans les premières aventures.

- Arrivée : « Bonsoir. Je fais ma tournée. Je ne m'arrête que si on me fait signe. »
- Ligne de boss : « Personne n'a levé la main, tout le monde était au mur. L'Ankou a continué sa route. »
- Revanche : « Je refais ma tournée avec une lanterne, des fois que ce soit ça. »
  en : "Same round again, with a lantern this time, in case that was it."
- Laisse : une roue de rechange, poulie du Puits. Elle ne grince plus.

**Les Korrigans (Armorique).** Ils réclament une ronde : qui entre dans leur danse y reste jusqu'au matin, c'est la règle. Le village danse l'an dro autour du Feu de camp, fait sa part, et va se coucher. Les Korrigans n'avaient jamais vu personne partir dormir de bon cœur.

- Arrivée : « Entre dans la ronde. On s'arrête au matin, c'est promis, c'est la règle. »
- Ligne de boss : « Le village a dansé sa part, puis il est allé dormir. Les Korrigans n'en reviennent pas. »
- Revanche : « Nouvelle règle : on s'arrête quand tu veux. On voulait juste revoir ta ronde. »
- Laisse : un bonnet rouge minuscule, au bout d'une aile du Moulin.

**La Vouivre (campagnes de France).** Elle pose sa gemme sur la margelle pour se baigner et réclame qu'on ne s'approche pas du Puits. Du tout. Quête après quête, les seaux passent quand même. Vexée, elle s'envole et oublie sa pierre.

- Arrivée : « Je me baigne. Personne n'approche du puits. Personne ne regarde ma pierre. »
- Ligne de boss : « Les seaux sont passés quand même. La Vouivre est repartie sans son escarboucle. »
- Revanche : « J'ai une autre pierre, plus rouge. Et j'ai fermé le puits à clé. »
- Laisse : l'escarboucle, en vitrine à la Forge. Le Forgeron ne la prête pas.

**Le Basilic (campagnes de France).** Il se dit roi des serpents et réclame le perchoir du haut du poulailler. Il fixe tout le monde d'un regard qui fige. Le village regarde ailleurs et continue son mur. Puis le coq chante.

- Arrivée : « Je suis le roi des serpents. Le perchoir du haut me revient de droit. »
- Ligne de boss : « Le village n'a pas levé les yeux du mur, et le coq a chanté par-dessus. Réglé. »
- Revanche : « J'ai apporté des bouchons d'oreilles. Pour moi. Où est ce coq ? »
- Laisse : sa coquille, grande comme une bassine, bac à poussière des poules.

**Le Minotaure (Grèce).** Il réclame qu'on lui construise des couloirs, avec des impasses. Le village construit droit. Il tourne trois fois autour du Feu de camp, cherche le piège, et finit par suivre le panneau.

- Arrivée : « Tes rues vont tout droit. C'est une honte. Je veux des impasses. »
- Ligne de boss : « Le Minotaure a cherché le piège trois fois autour du feu, puis il a suivi le panneau. »
  en : "The Minotaur looked for the trap three times round the fire, then followed the sign."
- Revanche : « J'ai dessiné des plans. Avec des impasses. Tu n'as qu'à signer. »
- Laisse : une corne, accrochée trop bas à la porte de la taverne.

**Méduse (Grèce).** Elle réclame qu'on la regarde, une fois. Le village a les yeux sur ses pierres et ses cordes, pas sur elle. Elle voit les statues de la place, toutes en pose, et croit que le travail a été fait par une autre.

- Arrivée : « Regarde-moi. Une seule fois. Je ne demande pas grand-chose. »
- Ligne de boss : « Personne n'a levé la tête du chantier. Méduse est repartie, froissée. »
- Revanche : « Cette fois, j'ai un miroir. Tu ne pourras pas dire que tu n'as pas vu. »
- Laisse : une écaille de bronze, à l'Armurerie, tournée vers le mur.

**Les Oies du Capitole (Rome).** Elles réclament la Tour de guet et jugent la Guetteuse lente. Elles donnent l'alerte pour tout : un seau, une pierre posée, le Moulin. Une alerte que personne n'écoute, c'est un métier perdu.

- Arrivée : « Alerte. Alerte. Ta guetteuse est lente. Nous prenons la tour. Alerte. »
- Ligne de boss : « Chaque pierre a été posée sous les cris, et plus personne ne se retournait. »
- Revanche : « Alerte. Nous sommes revenues. C'était l'alerte. »
- Laisse : une plume grande comme une rame, plantée dans le toit de la Tour de guet.

**Le Sphinx (Égypte).** Il pose son énigme devant la porte des Remparts et ne laisse passer personne avant. Le maire répond onze fois, faux, avec conviction. Le village passe par où passe la chèvre et finit son mur.

- Arrivée : « Personne ne passe sans répondre. J'ai une seule question, et tout mon temps. »
- Ligne de boss : « Le mur a été fini par le chemin de la chèvre. Le Sphinx a repris la route, digne. »
- Revanche : « Nouvelle énigme. Le maire n'a pas le droit de répondre. »
  en : "New riddle. The mayor is not allowed to answer."
- Laisse : sa barbiche de pierre, qui cale la porte de l'Observatoire.

**Le Serpopard (Égypte).** Une bête tachetée, au cou si long qu'on ne le suit pas jusqu'au bout. Il passe la tête par-dessus chaque mur. Le village en monte un de plus, puis un autre, et à force de tout regarder il fait un nœud avec lui-même autour de la Tour de guet.

- Arrivée : « Ne te dérange pas. Je regarde juste par-dessus le mur. Tous les murs. »
- Ligne de boss : « Un mur de plus, puis un autre, et le Serpopard s'est noué tout seul. »
- Revanche : « J'ai fait des étirements. Pour le cou. Montre-moi les nouveaux murs. »
- Laisse : sa mue, longue comme une rue, corde à grimper de la Tour du mage.

**Le Troll (terres du Nord).** Il s'installe sous le pont et réclame une chèvre par passage. Le village passe, pierre après pierre, et paie en chèvres promises. Le jour des comptes, on lui montre la seule chèvre du village, tout en haut des Remparts. Elle le regarde monter.

- Arrivée : « Joli pont. C'est une chèvre le passage. Je note tout. »
- Ligne de boss : « Quarante passages, une seule chèvre, et elle ne descend pas. Le Troll a rendu son carnet. »
- Revanche : « Une demi-chèvre le passage. Avoue que c'est raisonnable. »
  en : "Half a goat per crossing. You have to admit that's reasonable."
- Laisse : une dent grosse comme un pavé, premier pavé du Grand Chemin.

---

## 6. La Flamme, le Serment, la Forge et le duo

### 6.1 La Flamme

> Statut : tranché le 02/12, option A de l'audit motivation (« la Flamme vivante »). Aucun calcul ne change (`db/streaks.ts`, `constants/flame.ts`, `docs/gameplay/progression.md` § Flame). Ce qui change, c'est ce que l'écran dit quand le feu baisse : jamais une puce vide, jamais un mot d'absence.

**Dans l'app (v3.0).** C'est le feu du village, celui du Feu de camp. Elle compte des **jours de constance**, pas des jours d'entraînement : un jour est allumé quand les sept derniers jours tiennent ton quota de séances, ou quand la semaine d'avant le tenait. Le repos ne coûte rien, et une semaine vide est pardonnée.

- **Elle grandit par paliers** (`village.flame_*`) : Étincelle à 3 jours, Braise à 7, Brasier à 14, Fournaise à 30, Soleil à 100. Le palier et le chiffre affichés sont ceux de la flamme du moment (`current`), jamais un total ni le record.
- **Elle dort plutôt que de s'éteindre.** Après deux semaines sous le quota, le feu baisse et le compte est gardé, sans retomber à zéro. Une séance qui compte relance tout : au quota, la flamme reprend au jour d'après, au même palier qu'avant. Le compte ne part qu'après 56 jours sans aucune séance, et les jours du trou ne sont jamais comptés.
- **Une pause** (Réglages, « Pause et zone ménagée ») est un jour qui n'existe pas pour la Flamme : elle reprend exactement où elle était.
- **Une zone ménagée** ne change rien à la Flamme : les autres séances la nourrissent.
- **Le quota est ta promesse** : 2 séances par semaine sans serment, 2, 3 ou 4 si tu en as juré un (§ 6.2).
- **Ta meilleure flamme** est un record, sans date : au Journal, dans les succès et le serment `streak` (lus sur `best`, inchangés), et sur le blason, qui en porte la bande.

**La puce de la Flamme** (village et widget) a trois états, et elle n'est **jamais vide** :

| État | Quand | fr | en |
|---|---|---|---|
| allumée | palier 1 ou plus (`getFlameLevel(current) ≥ 1`) | Brasier · 23 j | Blaze · 23 d |
| le feu couve | `dormant > 0`, ou `current` de 1 à 2 jours | Le feu couve · 45 j | Banked · 45 d |
| compte effacé | `current` et `dormant` à 0, `litDays > 0` | 128 jours de flamme en tout | 128 flame days in all |

Avant le premier jour allumé (`litDays` à 0), la puce dit « Le feu couve », sans chiffre.

Le mot gardé est **« Le feu couve »** (en : *Banked*). Il décrit le feu, pas toi, sans durée ni date. Pas « Braise » : c'est le palier 2. Pas « au chaud », qui dit la même chose moins bien et se lit comme une attente. Le total n'apparaît que là où il n'y a rien d'autre à dire, jamais à la place du compte.

**Le Feu de camp** change d'aspect avec la flamme du moment, avec un **plancher** : le plus bas, c'est un feu qui couve, des braises rouges, le chien à côté. Jamais un foyer noir, jamais de cendre froide. La descente n'a qu'une marche (allumé, puis couve), sans animation, sans mot, sans notification. La remontée se fait d'un coup, au palier d'avant, et c'est elle qu'on fête. Sur la carte (v3.0, LM), le Feu de camp suit la flamme par ses lumières : au palier 0, un feu bas et chaud ; aux paliers 1 et 2, le feu ; à 3 et plus, le brasier. La lumière d'abord ; un calque peint seulement si le juge ne lit pas « il couve » (plan v5, LM). Aucune autre entité ne lit la flamme. Fait sur la branche (LM) : `flame` sur les lumières de `campfire/building.json`, nourrie par `SceneInput.flame` ; au palier 0 une lueur chaude fixe (le genre `window`, jamais noir), aux paliers 1 et 2 le feu, à partir de 3 le feu et la lumière large de la vasque (`light.hearth`, ajoutée une fois par stade, le palier 0 n'a pas celle de la vasque) ; le brasier peint (`blaze`) est cuit dans le sol de nuit et ne peut pas suivre la flamme. Dans le village peint, la peinture ne suit pas la flamme et la puce porte l'intensité. Pour un joueur neuf, le feu qui couve est l'état des trois premiers jours (`scene.flame` vaut 0) : c'est un feu qui démarre, à montrer comme tel, pas comme une descente.

**Ce que le lore en dit.** Une flamme vit : elle prend, elle monte, elle couve sous la cendre, elle repart. Personne au village ne l'a vue noire, et le chroniqueur ne tient pas la liste des soirs où elle couvait. Le chien du Feu de camp la garde sans le savoir.

**Règles d'écriture.**

- Aucun mot d'absence dans une copie affichée : ni « en veille », ni « éteinte », ni date d'extinction, ni « ça fait un moment », ni « te revoilà ».
- Jamais de culpabilité : la Flamme ne réclame rien, ne compte pas les jours manqués, ne prévient pas qu'elle va baisser.
- « Couve », « braise », « cendre », « somnole » sont des mots de récit ; à l'écran, seul « le feu couve » sert, pour l'état gardé.
- « Pas de suite de jours » : on ne dit jamais « série » pour la Flamme, c'est le mot des répétitions (`writing.md` § 7).

Lignes de la Flamme (v3.0, V2 b3) : une quand le quota de la semaine est atteint, une au rallumage. Ni l'une ni l'autre ne dit pourquoi le feu était bas.

Quota de la semaine tenu (six lignes, la rotation d'un événement hebdomadaire ; tenir le quota ne change pas le palier, aucune ligne ne le prétend) :

1. « Tes séances de la semaine sont faites, et ta flamme brûle toujours. »
   en : "The Flame holds. The dog has moved its end of the bench closer."
2. « Quota de la semaine tenu : le Ménestrel en fait déjà une chanson. »
   en : "Weekly quota met: the Minstrel is already making a song of it."
3. « Toutes tes séances prévues cette semaine sont faites. Ta flamme tient bon. »
   en : "The mayor watched the Flame hold all week and calls it a personal tribute."
4. « Semaine tenue. Le Forgeron a hoché la tête, ce qui compte double chez lui. »
   en : "Week kept. The Smith nodded, which from him counts twice."
5. « Le feu de camp tient bon, et Tiggy, la minette du village, est descendue de la Grange pour s'y chauffer. »
   en : "The square smells of dry wood, and the cat has come down from the barn."
6. « Quota de la semaine tenu. La Guetteuse l'a souligné deux fois dans son registre. »
   en : "The count is right this week. The Watcher underlined it in the road register."

Rallumage (famille de pluriel sur `{{count}}`, chiffre affiché par `{{days}}`, comme `journal.flame_best_ended`) :

7. « Le feu repart, et ta flamme retrouve ses {{days}} jours. »
   en : "The fire catches again, and your flame is back to {{days}} days."
8. « À {{days}} jours, le feu repart si fort que le Ménestrel a reculé son tabouret. »
   en : "At {{days}} days the fire roars back so hard the Minstrel pulls his stool back."

Changement de palier (Plus tard, aucun emplacement) :

9. « Braise. Le chien a choisi son côté du feu. »

### 6.2 Le Serment

**Dans l'app (v3.0)** (`db/oaths.ts`, `docs/gameplay/oaths.md`). Un serment à la fois, un objectif que tu choisis parmi six formes : un record, un volume, un nombre de séances, une flamme, un nombre de séances par semaine, ou des lieues parcourues dehors. Seule la forme hebdo, à **2, 3 ou 4 séances**, fixe le quota de la Flamme. Pendant une pause, le serment est gelé. Une zone ménagée gèle le serment dont l'exercice la travaille. L'abandonner arrête son compteur, qui repart de zéro au suivant ; tes séances restent au journal.

**Ce que le lore en dit.** Tu fais une promesse au gardien. Tant qu'il n'est pas venu, tu la fais à la pierre du milieu, qui écoute aussi bien. Le gardien ne répond pas et ne tient pas de comptes. Un serment tenu nourrit la Flamme. Le maire a proposé de signer les serments à la place de tout le monde. On a dit non.

Le lore n'écrit pas « ne coûte rien » : abandonner remet le compteur du serment à zéro. Il écrit ce qui est vrai : rien d'autre ne bouge.

Lignes du Serment tenu (v3.0, V2 b3). L'animal n'arrive qu'à la 8e séance qui a une pratique (`REVEAL_AT`) et un serment peut être tenu avant : la ligne 1 ne sort que s'il est là, les autres marchent toujours. Elle nomme l'espèce (`{{animal}}` = `village.crest_the_<a>`, celui que le blason montre), comme toute ligne qui raconte ce qu'il fait, et se passe de pronom.

1. « Tu as atteint l'objectif de ton serment, et {{animal}} te félicite. »
   en : "You hit your oath's goal, and {{animal}} congratulates you."
2. « Serment tenu. Le Ménestrel l'a déjà mis dans sa chanson, au refrain. »
   en : "The guard saluted the middle stone, which heard the whole oath."
3. « Promesse tenue. La Championne a sorti sa craie pour marquer un point. »
   en : "Promise kept. The mayor wanted to sign it, and he's too late."

### 6.3 La Forge (création)

**Dans l'app (v3.0)** (`app/forge.tsx`, `docs/screens/forge.md`). La Forge ouvre l'atelier où tu forges des quêtes, des exercices, des aventures et des boss. Le Forgeron y accueille (`forge.smith_greeting`). Un boss que tu forges n'entre jamais dans le bestiaire ni dans le village.

**Ce que le lore en dit.** Ce qui sort de la Forge et reste chez toi est un outil. Ce qui en sort et se partage (`.bati.json`, paquets) devient une **histoire de taverne** : un récit apporté par d'autres, peut-être vrai. Deux histoires de taverne peuvent se contredire, et aucune ne change l'histoire du village. Leurs textes suivent les mêmes protections que le reste. La tavernière en croit une sur dix.

Plus tard, ligne de la Forge : « Une quête neuve sort de la forge. L'apprenti précise qu'il tenait le soufflet. »

### 6.4 Le duo (Plus tard)

Derrière un drapeau éteint en release (`src/multiplayer/flag.ts`). Deux villages tiennent leur semaine ensemble ; **le boss de la semaine**, tiré parmi les six du pays, n'a pas de barre, et il repart quand les deux tiennent leur objectif. Il ne fuit pas, il ne revient pas faute de séance : le lundi, un autre prend sa place. Chaque chroniqueur jure qu'il y était.

Ligne du duo : « Deux villages ont tenu leur semaine, et le visiteur cherche encore à qui se plaindre. »
  en : "Two villages kept their week, and the visitor is still looking for someone to complain to."

---

## 7. Les chantiers (Plus tard)

L'app n'a pas de chantiers. Ce sont des aventures sans visiteur, nées d'une idée du maire ; le village la rend possible quête après quête, une trace reste dans le décor (jamais un bâtiment à rangs), et le maire inaugure. À ne pas confondre avec les **routes**, qui existent et font monter la Salle des héros.

- **La fête des lanternes.** L'idée du maire : une fête en son honneur. Le village a retenu la fête. Il en reste des cordes tendues de la taverne au Feu de camp, avec des lanternes que le mage a colorées, pas dans les couleurs prévues.
  Inauguration : « Les lanternes sont allumées. Le maire a soufflé la première par erreur. »
- **La statue du maire.** Il en parle comme si elle existait déjà ; elle n'existe pas encore. « Modeste, mais visible de Rome. » Sculptée dans ce qui restait à la Carrière, elle arrive à hauteur de genou du héros de bronze.
  Inauguration : « Il faut se pencher un peu pour saluer la statue du maire. Il trouve ça respectueux. »
- **La cloche.** Pour annoncer ses discours. Elle sonne juste, fort, et couvre très bien les discours.
  Inauguration : « La cloche sonne, le maire parle en même temps, et personne ne s'en plaint. »
- **Le balcon.** Agrandi « pour que le village voie mieux le village ». Plus large que la mairie, tenu par des étais que le Forgeron vérifie chaque matin.
  Inauguration : « Balcon agrandi. Le maire y tient. Ses idées, presque. »
- **La tribune.** Pour parler de plus haut. Les plans étaient tenus à l'envers, et c'est devenu un long banc devant la taverne.
  Inauguration : « La tribune du maire est finie. C'est un banc, et tout le village est assis dessus. »

Le pont n'est pas un chantier : il existe, au bout du Grand Chemin.

---

## 8. Les lignes

Tout ce qui suit va dans des réserves qui existent déjà (`villagers.<voix>.<moment>`) ou attend un emplacement (Plus tard). Une ligne d'ambiance ne cite aucun chiffre, ne nomme pas de muscle, ne dit rien de la séance. Elle ne fait pas dire « le maire » à tout le monde : le maire est un sujet parmi d'autres.

### 8.1 Ambiance : au village et dans les menus (v3.0, V2 b5)

Ces lignes rejoignent les réserves `village_visit` (Fermière, Ménestrel, Herboriste) et `menu_visit` (Forgeron, Sage, Guetteuse). Aucune n'est déclenchée par un retour après une absence. Chaque voix garde sa forme.

**La Fermière** (`farmer.village_visit`) :

1. « Le veau a encore grandi, alors on a changé de barrière et personne n'en parle. »
   en : "The calf has grown again, so we changed the gate and nobody mentions it."
2. « J'ai ouvert la barrière et les poules sont sorties voir, alors je les laisse voir. »
   en : "I opened the gate and the hens came out to look, so I let them look."
3. « J'ai compté les moutons, je me suis endormie au milieu, alors ils y sont tous. »
   en : "I counted the sheep and fell asleep halfway, so they're all there."
4. « Les poules ont pondu dans le foin de la Grange. Je cherche les œufs depuis ce matin. »
   en : "The hens laid on the mayor's balcony and he's calling it sabotage, so I'm collecting."

**Le Ménestrel** (`minstrel.village_visit`) :

1. « On m'a commandé une ballade. J'ai fini le titre. Le reste attendra. »
   en : "The mayor ordered a ballad. I've finished the title. The rest can wait."
2. « Chut. Je tiens un refrain. Ah, non. C'était le moulin. »
   en : "Shh. I've got a chorus. Ah, no. That was the mill."
3. « Qui chante ? Ah. La poule. Elle tient la note plus longtemps que moi, et sans luth. »
   en : "Who's singing? Ah. The hen. She holds the note longer than I do, and without a lute."
4. « Nouveau couplet : la chèvre est sur le mur, et le garde n'arrive pas à la descendre. »
   en : "New verse: the mayor signs the wall, the wall says nothing, and… no, wait."

**L'Herboriste** (`herbalist.village_visit`) :

1. « Ne touche pas au pot bleu. Je l'ai étiqueté, je ne l'ai pas encore compris. »
   en : "Don't touch the blue pot. I've labelled it, I haven't worked it out yet."
2. « Regarde où tu marches : chaque herbe du talus a un nom, et certaines sont susceptibles. »
   en : "Watch where you step: every weed on the bank has a name, and some are touchy."
3. « Prends une tisane, c'est la même que d'habitude, je n'en fais qu'une. »
   en : "Have some tea, it's the same as always, I only ever make the one."

**Le Forgeron** (`smith.menu_visit`) :

1. « Prends ton temps pour choisir. Moi, je fais chauffer la forge. »
   en : "A bar straightened. Checked twice."
2. « Une quête courte compte aussi. Un clou, c'est déjà du travail de forge. »
   en : "A short quest counts too. A nail is still forge work."
3. « Choisis ta quête. S'il lui faut du matériel, ma forge l'a déjà prêt. »
   en : "Someone polished the pull-up bar. Not me."

**Le Sage** (`sage.menu_visit`) :

1. « Prends le temps de lire, il y a toujours une quête qui donne envie. »
   en : "When the mayor measures his balcony, an idea is on its way, and a large one."
2. « Choisir prend du temps, et pendant ce temps je regarde passer les nuages. »
   en : "If the telescope stops on the tavern so often, something must be going on in there."
3. « Ton journal garde chaque séance à sa date, comme je note chaque étoile à sa place. »
   en : "Ever since I found a star, the mayor keeps asking whether it pays rent."

**La Guetteuse** (`watcher.menu_visit`) :

1. « Toits : tous là. Comptés deux fois, pour être sûre. »
   en : "Roofs: all present. Counted twice, then by the stork."
2. « Horizon calme. Un mouton au loin, et j'ai failli sonner l'alerte. »
   en : "Horizon quiet. One sheep, which I nearly sounded the horn for."
3. « Route de l'est, rien. Route du nord, la chèvre. Rapport clos. »
   en : "East road, nothing. North road, the goat. Report closed."
4. « Brouillard ce matin. Je ne vois même pas le bout de la rue. »
   en : "Fog up to the ramparts. Turned back at the goat."

### 8.2 Lignes de palier (1 à 4 dans l'app (v3.0), 5 à 8 Plus tard)

Chacune décrit ce qui est peint à ce stade, sur la carte. Les lignes 1 à 4 (`solid`, `grand`) prennent la place de la légende existante `village.iso.legende.<bâtiment>.<stade>`, affichée au moment de croissance (`src/village/growth.ts`), ×6 (LM). Les lignes 5 à 8 (`legendary`, `mythic`) n'ont pas d'emplacement : les légendes ne couvrent que `rough`, `solid` et `grand` (`CAPTIONED`, `tools/engine/building-check.ts:78`). Plus tard, en v3.1.

1. **Feu de camp, `solid`** (cercle pavé, marmite, bancs) : « Des bancs autour du feu. Le chien a déjà choisi le sien. »
   en : "Benches round the fire. The mayor picked his own, facing everyone else."
2. **Tente, `grand`** (coffre, râtelier) : « Sous la tente, un coffre que l'apprenti a essayé d'ouvrir avec trois clés et une cuillère. »
   en : "Under the tent, a chest the apprentice has tried to open with three keys and a spoon."
3. **Moulin, `grand`** (galerie) : « Le moulin a une galerie, et le meunier y prend l'air entre deux sacs de farine. »
   en : "The mill has a gallery, which the mayor already calls his balcony."
4. **Remparts, `grand`** (porte crénelée) : « Une porte dans le mur. La chèvre passe toujours par-dessus. »
   en : "A gate in the wall. The goat still goes over the top."
5. **Forge, `legendary`** (fanion) : « Un fanion sur la forge ? Le Forgeron dit que c'est pour le vent. Il n'y a pas de vent. »
6. **Observatoire, `mythic`** (coupole, lunette, arbre) : « Coupole, grande lunette, et un arbre qui a poussé là pendant que le Sage dormait. »
7. **Antre du dragon, `mythic`** (dragon endormi) : « Écaille-de-Feu dort dans sa grotte. Il est revenu en invité. »
8. **Grand Chemin, `mythic`** (pont fortifié) : « Un pont de pierre au bout du chemin. Les visiteurs repartiront plus vite. »

### 8.3 Lignes de repos (v3.0, V2 b5)

Dites par l'une des cinq voix du repos (Forgeron, Sage, Herboriste, Ménestrel, Fermière), dans la réserve `rest`. 70 caractères au plus. Elles **s'ajoutent** aux lignes de soutien de l'app (« Repars quand tu veux », « Assieds-toi si tu veux »), qui restent dans le tirage : une réserve peut dépasser 12. Les lignes qui parlent du corps du joueur, de mort, ou se moquent de lui sortent (§ 11.7). Le repos parle du village ou soutient la pause, jamais de la séance ni de qui la fait.

1. Le Forgeron : « Je pose le marteau aussi. On reprend ensemble. »
   en : "I'm putting my hammer down too. We start again together."
2. Le Forgeron : « Une série de plus, et bien faite. »
   en : "One more bar. Straight."
3. Le Sage : « Le ciel est clair, alors je profite de ta pause pour trouver une étoile de plus. »
   en : "While the druid can't choose between rain and sun, it stays fine."
4. Le Sage : « Je profite de ta pause pour nettoyer mon télescope. On reprend quand tu veux. »
   en : "I'm using your break to clean my telescope. We start again whenever you like."
5. L'Herboriste : « Assieds-toi si tu veux, mais à gauche, le banc de droite penche. »
   en : "Sit if you like, but on the left, the right-hand bench leans."
6. L'Herboriste : « Bois un peu. La série suivante peut attendre. »
   en : "Have a sip. The next set can wait."
7. Le Ménestrel : « Je fredonne en attendant. Reprends quand tu veux, je garde le rythme. »
   en : "A rhyme for mayor? I've got too many, that's the trouble." ⟲
8. Le Ménestrel : « Couplet trois. Ou quatre ? J'ai perdu le compte en accordant le luth. »
   en : "Verse three. Or four? The lute has lost count."
9. Le Ménestrel : « Écoute. Non, rien. C'était la pause, je la trouvais très réussie. »
   en : "Listen. No, nothing. That was the rest, I thought it went beautifully."
10. La Fermière : « Le chien a pris ma place sur le banc, alors je m'assois par terre. »
   en : "The dog took my spot on the bench, so I'm sitting on the ground."
11. La Fermière : « Le veau a mangé le portillon et on en fera un autre, voilà tout. »
   en : "The calf ate the little gate and we'll make another, that's all."
12. La Fermière : « La pluie arrive et le foin est rentré, alors on s'assoit. »
   en : "Rain's coming and the hay's in, so we sit down."

### 8.4 Titres de niveau (v3.0, V2 b3)

Vingt titres, un par niveau, mêmes seuils (`db/userLevel.ts`) ; au-delà du 20, le 20e reste. Un fil de bâtisseur, de l'outil au monument. Aucun ne s'accorde : ce sont des noms d'outils, de pièces et d'ouvrages, épicènes. Aucun « héros », « champion », « dieu ». 16 caractères au plus en fr et en en. Aucun ne reprend un nom de bâtiment ni de palier du village (pas de « Citadelle », pas de « Remparts »). L'ancien nom va à côté du nouveau dans la release GitHub de v3.0.0 et dans `docs/product/` ; les notes n'en disent qu'une phrase (plan v5 § 8).

| Niv. | Ancien (fr / en) | Nouveau fr | Nouveau en | Ce qu'il dit |
|---|---|---|---|---|
| 1 | Apprenti / Apprentice | Première pierre | First Stone | La deuxième, en fait. La première était déjà là. |
| 2 | Novice / Novice | Truelle | Trowel | On te l'a confiée. Elle est revenue propre. |
| 3 | Recrue / Trainee | Manœuvre | Hod Carrier | Tu portes, tu poses, tu sais où sont les outils. |
| 4 | Écuyer / Squire | Fil à plomb ⟲ | Plumb Line | Tes murs montent droit. |
| 5 | Guerrier / Warrior | Équerre | Set Square | Tout tombe juste, à angle droit. |
| 6 | Combattant / Fighter | Charpente | Timber Frame | Ce qui tient les toits, sans se montrer. |
| 7 | Vétéran / Veteran | Pierre d'angle | Cornerstone | Celle sur laquelle on aligne le reste. |
| 8 | Champion / Champion | Linteau | Lintel | Au-dessus de la porte, tout le monde passe dessous. |
| 9 | Élite / Elite | Contrefort | Buttress | Il ne bouge pas, et le mur tient grâce à lui. |
| 10 | Maître / Master | Architecte | Architect | Tu vois le bâtiment avant qu'il existe. |
| 11 | Grand Maître / Grandmaster | Pilier | Pillar | On donne rendez-vous près de toi. |
| 12 | Légende / Legend | Arc-boutant | Flying Buttress | Il porte de loin, et avec élégance. |
| 13 | Mythique / Mythic | Clé de voûte ⟲ | Keystone | La pierre du haut, posée en dernier. |
| 14 | Titan / Titan | Beffroi | Belfry | On l'entend de toute la vallée. |
| 15 | Demi-dieu / Demigod | Phare | Lighthouse | Le dernier debout, le premier qu'on voit. |
| 16 | Héros / Hero | Cathédrale | Cathedral | Plusieurs générations de chantier. |
| 17 | Parangon / Paragon | Merveille | Wonder | On fait le voyage pour la voir. |
| 18 | Ascendant / Ascended | Grand Œuvre | Great Work | Ce qu'on ne finit jamais tout à fait. |
| 19 | Immortel / Immortal | Mur des siècles | Wall of Ages | Il était là avant, il sera là après. |
| 20 | Divin / Divine | Voûte céleste | Vault of Heaven | Le ciel lui-même, bâti pierre à pierre. |

**Tranché (04/12)** : le titre 15 était « Donjon » / *Keep*, le nom d'un bâtiment de la carte (`village.buildings.keep`). Guillaume a choisi « Phare » / *Lighthouse*, qui garde la même phrase.

Les mesures de longueur, y compris une ébauche en de et ru, sont en annexe A. Les titres marqués ⟲ sont à réinventer par langue si le mot de métier n'existe pas.

### 8.5 Accueil après la première séance (v3.0, V1 pour le code, V2 b1 pour les lignes)

Le moment `comeback` change de déclencheur : il ne part plus à l'ouverture de Home après 7 jours, il part sur l'écran de victoire de la **première séance finie après le trou**. C'est l'effort qui est salué, pas le retour. Les lignes parlent du feu, du village et de la séance qui vient d'être faite ; aucune ne dit où tu étais, ni depuis quand, ni « de retour », ni « encore ». Elles remplacent les 16 lignes actuelles à index constant (`villagers.sage.comeback[0..7]`, `villagers.minstrel.comeback[0..7]`), dans les six langues, comme tout en v3.0. Plafond d'un événement : 140 caractères.

**Le Sage** (`sage.comeback`), lent et sentencieux, mais pas sur un seul moule (le test refuse plus de 75 % d'une même longueur dans une réserve de 8) :

1. « Ce soir, j'ai regardé ta séance plutôt que le ciel, et je l'ai suivie jusqu'au bout. »
   en : "My telescope left the tavern for the campfire while I was measuring the moon, and I'm letting it look, since it seems to know."
2. « Pendant que tu faisais ta séance, j'ai trouvé une nouvelle étoile, et je crois que je vais lui donner le nom de ton village. »
   en : "If the stars kept count of stones, this one would be in their book."
3. « Séance finie, et chaque séance comme celle-ci aide le village à grandir un peu plus. »
   en : "Session done, and every session like this one helps the village grow a little more."
4. « J'ai vu la fumée du feu de camp monter plus haut quand tu as fini. Le village fêtait ta séance, je crois. »
   en : "I saw the campfire smoke rise higher when you finished. The village was celebrating your session, I think."
5. « Tant que quelqu'un pose une pierre, le village grandit, et ce soir quelqu'un l'a fait. »
   en : "As long as someone lays a stone the village grows, and tonight someone did."
6. « Séance finie, et bien finie. Je la note tout de suite dans mon carnet. »
   en : "The stork, who never cares about stars, turned toward the campfire before I did… which I will not be writing down."
7. « Il paraît que les grandes choses se font lentement, ce qui m'arrange, vu ma vitesse. »
   en : "Great things are said to happen slowly, which suits me, given my pace."
8. « Le mur a pris une pierre de plus. Je l'ai notée, entre deux étoiles. »
   en : "The wall took one more stone. I noted it, between two stars."

**Le Ménestrel** (`minstrel.comeback`), en spectacle :

1. « Une séance ? Une séance. J'ai un couplet pour ça, attends… voilà. »
   en : "A session? A session. I have a verse for that, hold on… there."
2. « Le feu crépite. Je prends ça pour des applaudissements. »
   en : "The fire crackles. I'm taking that as applause."
3. « Tu entends ? Tout le village chante. Bon, surtout moi, mais très fort. »
   en : "Hear that? The lute tuned itself. Nothing to do with me."
4. « Titre de la chanson : « La pierre du jour ». Je trouverai la suite. »
   en : "Song title: “Today's Stone”. I'll find the rest."
5. « Une bûche au feu, et je n'ai même pas eu le temps de prévenir le public. Le public, c'est la poule. »
   en : "A log on the fire, and I didn't even get to warn the audience. The audience is the hen."
6. « Ta séance est finie, alors je chante, et fort, parce que le village aime le bruit. »
   en : "Your session's done, so I'm singing, and loud, because the village loves a bit of noise."
7. « Séance finie ? J'ai une chanson toute prête pour ça, et ce soir je la chante en entier. »
   en : "Session done? I've got a song ready for exactly this, and tonight I'm singing all of it."
8. « J'ai couru à la taverne pour annoncer ta séance. Ils trinquaient déjà. »
   en : "I woke the tavern to tell it. It already knew."

---

## 9. La Chronique

### Dans l'app (v3.0) : la Chronique de l'année

`app/chronicle.tsx`, `db/chronicle.ts`, clés `chronicle.*`. On l'ouvre soi-même, en décembre et en janvier. Elle garde ses compteurs : séances, records, boss vaincus, plus longue flamme. Ce sont des faits, recopiés par le chroniqueur, qui pour une fois n'exagère pas. Le ton ne culpabilise pas et ne compare jamais une année à une autre.

Elle se tourne case par case (`components/chronicle/`, clés `chronicle.panels.*`). Le chroniqueur dit une phrase par case, au « je », et n'a au plus qu'une rature : `~~mot barré~~` dans la copie, que TalkBack ne lit pas. Tiggy ne parle pas : elle s'assoit sur la plus haute tour et dort sur la planche finale.

Le mois fini tient en une seule case (clés `chronicle.month.*`), les sept premiers jours du mois suivant, hors décembre et janvier. Le chroniqueur a trois phrases par fait, qui tournent de mois en mois.

Elle est ouverte en ce moment : ses clés ne bougent qu'en février (`chronicle.village` en « ton village » ; la plus longue flamme **reste**, c'est un record), et son titre le jour où le livre existe.

### Plus tard : le livre

Le livre du village s'appelle la Chronique. Le chroniqueur l'écrit. La Chronique de l'année en devient un chapitre. Aucun texte de l'app ne parle du livre avant qu'il existe.

**Une entrée.**

- **Support :** une page de parchemin, écriture penchée, taches d'encre. Aucun texte dans les images : le texte est du vrai texte, lu par TalkBack.
- **Titre :** le fait, tout sec. Le nom du visiteur, du bâtiment et de son rang, de la route finie.
- **La ligne :** pour un boss, la ligne de boss reprise en tête, telle quelle.
- **Le récit :** 2 à 4 lignes, au « je » du chroniqueur. Il raconte comme s'il y était. Il n'y était pas. Il te dit « tu », et ton rôle est toujours le bon : c'est toi qui poses les pierres.
- **Les ratures :** une par entrée, deux au plus. Le mot barré est la version vantarde, le mot qui suit est la vérité. La phrase se comprend sans le mot barré, puisque TalkBack ne lit que le texte final. Le barré se voit sans couleur : trait de 2 px au moins, mot barré plus pâle, contraste de 3:1 au moins avec le fond.
- **Le maire :** jamais cité directement. « Le maire dit que », « le maire a noté ».
- **Ce qui n'y est jamais :** une case vide, une date de pause, une date de flamme qui dort, un mystère résolu, un chiffre de séance.
- **Mots tapables :** les noms propres ouvrent leur phrase de glossaire.

**États vides**, une phrase chacun, sans case vide :

- Chronique sans entrée : « Rien d'écrit pour l'instant. J'ai taillé ma plume, ça compte. »
- Antre au jour 1 : « La grotte est vide. Le dragon dit qu'elle est à lui quand même. »
- Arène sans revanche : « Les gradins attendent un vantard. La Championne a sorti la craie. »

**Les entrées des six du pays.**

> **Écaille-de-Feu**
> *Après ta séance, Écaille-de-Feu a rendu la grotte en crachant des étincelles.*
> Il a réclamé la grotte. Je lui ai ~~tenu tête~~ laissé un mot sous une pierre, de loin. Il s'est mis devant l'entrée et n'a plus bougé. Après ta séance, il est parti dormir sur un volcan.
>
> **Le Roi des Carrières**
> Il est venu reprendre ses pierres. J'ai ~~plaidé notre cause~~ regardé par la fenêtre. Il a tiré sur le mur, et le mur a tenu.
>
> **Le Baron de Fer**
> Il a réclamé tout notre fer. Je lui ai ~~opposé un refus net~~ caché ma plume en fer. Il a exigé qu'on l'appelle Monsieur le Baron. Il est reparti les mains vides, en disant qu'il n'en voulait pas.
>
> **Ombre-Lovée**
> Elle a pris l'ombre des remparts. Je l'ai ~~chassée à la torche~~ aperçue, je crois, sous mon bureau. Tu as allumé, le village aussi. Elle a fini par partir, il n'y avait plus un coin sombre.
>
> **Le Spectre des Bourrasques**
> Il a soufflé sur le village. J'ai ~~fait face~~ tenu mes pages à deux mains, sous la table. Le moulin a tourné quand même, et le linge n'a jamais séché aussi vite.
>
> **Le Père des Racines**
> Il a demandé au village de se pousser. Je lui ai ~~répondu point par point~~ fait oui de la tête, d'assez loin. Il a mis trois jours à traverser la place, pendant que tu finissais un mur. Il est reparti voir le pommier.

**En-têtes possibles de la Chronique de l'année**, une au hasard :

1. « Voici l'année du village, telle que je l'ai vue : de ma fenêtre, donc de très près. »
2. « Tout y est vrai. J'ai laissé les ratures pour le prouver. »
3. « Une année : ce qui s'est construit, et ce que le maire a noté à côté. »
4. « Ce qui suit a eu lieu, et j'y étais, à quelques murs près. »
5. « Le maire voulait une préface. Elle n'a pas tenu sur la page. »
6. « Les chiffres sont justes. Je les ai recopiés, pour une fois sans rien ajouter. »

---

## 10. Les clins d'œil

Peints, cachés, jamais en texte à l'écran, jamais reliés au joueur, et personne n'a jamais mal. Références du domaine public seulement, et **aucun trait d'une adaptation récente** (l'apprenti sorcier et Héraclès sont libres, pas leurs versions de studio). Chacun peut avoir son entrée de Chronique, sans nommer la référence.

### Dans l'app (v3.0), sur la carte (peints)

1. **La flèche fendue** (Champ de tir, rang 9). Une flèche plantée au centre, fendue par une autre.
2. **L'épée plantée** (monument, niveau 10). Une épée simple dans la pierre, sans lueur.
3. **Le veau qui grandit** (Ferme). Veau, jeune taureau, taureau, et à la fin le joug sur son propre dos. Le gag vise un animal, pas un corps : aucun texte ne parle de charge ni de progrès.
4. **Les balais enchantés** (Tour du mage). Un balai, des seaux, une flaque, des balais qui sèchent.
5. **Le lièvre et la tortue** (Grand Chemin, rang 9). La tortue dort sur la borne. Aucune fiche ne donne la morale.
6. **Le chat de la Salle des héros.** Il signe à sa façon.

### Idées (non peintes)

La genouillère et sa flèche, le saut dans le foin, la lance du chevalier au Moulin, la grenouille couronnée du Puits, la main qui tient l'épée au fond de la Fontaine, la poule de l'Arène. Elles ne passent au pinceau que si elles font mieux rire que ce qui est déjà peint.

---

## 11. Copie de l'app à réécrire

**Texte final des répliques (04/12/2026) :** le texte final de chaque réplique est celui de `locales/fr.json` et `locales/en.json`, validé par Guillaume ligne par ligne après la passe de clarté ; ce document en garde l'intention. Noms retenus : Écaille-de-Feu (revanche : le Couronné), Le Baron de Fer (revanche : Le Baron d'Acier), Ombre-Lovée la Gigantesque, Le Grand Roi des Carrières, Le Spectre des Tempêtes, Le Grand-Père des Racines.

Clés réelles de `locales/fr.json` et `locales/en.json` au commit `8d56f7e87`. « Actuel » est le texte exact. « Après » est écrit en fr et en en, avec les mêmes variables `{{…}}` sauf mention. Tout part dans les **six langues**, en v3.0.0 (décision du 04/12) : chaque PR pose la clé ×6, fr et en validés, de, es, ru, zh en valeur provisoire relue au lot T ; le gel refuse une valeur provisoire (plan v5 § 3, § 4 et § 6). Une **suppression** se fait dans les six langues, dans la même PR. Le lot de chaque ligne est dans la colonne « Lot » et dans l'annexe B.

### 11.0 Les règles de `locale-style` (lot L0, en cliquet)

Ajoutées en cliquet, avec la liste figée des clés fautives d'aujourd'hui, qui ne fait que rétrécir :

1. **Aucun « ! »** dans les chaînes de jeu, sauf `bosses.*.enrage`. Les surfaces techniques (`credits.*`, `vault.doneTitle`) sont listées à part.
2. **Mots refusés**, avec bornes de mot : corps, poids, sueur, poumon(s), jambe(s), douleur, blessé, blessure, fatigue, brûle, cible, mort, meurt, tue, abattu, « ton héros », revoilà, « ça fait un moment ». Exemptés : `safety.*`, `privacy.*`, `*pain_*`, `onboarding.safety_line`, `rest_messages.*`, `villagers.herbalist.rest[5]`, le mot « endurance » (nom de pratique), les étiquettes de muscles (`muscles.*`, `village.feeds_muscle_*`, `village.detail_unlock_muscle_*`).
3. **« champion »** seulement dans « Arène des champions » et « la Championne ».
4. **« tombé », « à terre »** refusés sous `boss.`, `bosses.`, `duo.`, `villagers.*.boss_defeated` ; **« en veille », « éteinte »** refusés dans les clés de la Flamme (`journal.flame_*`, `journal.lead_rest_dormant_*`, `village.flame_*`). Par préfixe, jamais par mot : « La nuit est tombée » reste.
5. Un test refuse « Bati+ » dans `villagers.*` et `bosses.*`.

Par langue, le cliquet suit le plan v5 § 4.2 et § 4.3 : « ¡ » en es et « ！ » en zh comptent comme « ! », chaque langue a sa liste courte de mots refusés, et le tiret cadratin reste permis dans `locales/ru.json` seulement (grammaire russe), jamais dans la fiche ni les notes ru-RU.

### 11.1 Protections, côté code (V1 et V2 b1)

| Clé | Actuel (fr) | Après fr | Après en | Lot |
|---|---|---|---|---|
| `reminders.boss.0` | {{boss}} vacille. {{hp}} PV, pas un de plus. | **gardée** telle quelle | gardée ({{boss}} staggers. {{hp}} HP left.) | aucun ; la famille `boss` reste, c'est un fait de progression |
| `reminders.boss.1` | {{boss}} t'attend. {{hp}} PV à prendre. | {{boss}} : {{hp}} PV à prendre. | {{boss}}: {{hp}} HP to take. | V2 b1 ; `{{boss}}` peut être un boss forgé, d'où aucun lieu |
| `reminders.stale_quest.0` | {{quest}} t'attend depuis un moment. Ton jour. | {{quest}}, quand tu veux. | {{quest}}, whenever you like. | V2 b1 |
| `reminders.stale_quest.1` | Reprends {{quest}}, ça fait un moment. | Ton jour. {{quest}}, si le cœur t'en dit. | Your day. {{quest}}, if you feel like it. | V2 b1 |
| `villagers.sage.comeback[0..7]`, `villagers.minstrel.comeback[0..7]` | 16 lignes, dont « Te voilà. Le village n'a pas bougé, et il n'avait pas à bouger. » | moment **déplacé** : il part de Home et passe sur l'écran de victoire de la première séance finie après le trou ; les 16 lignes sont remplacées à index constant par celles du § 8.5 | voir § 8.5 | V1 (code) et V2 b1 (lignes) ; `comebackGreetedAfter` gardé, il ne sert plus qu'à ne pas rejouer l'accueil si l'écran de victoire se remonte (le dire dans son commentaire) |
| icône du rang de menace | des crânes (`BossPanel.tsx`, `adventures/index.tsx`, `journal/bosses.tsx`, `KillReport.tsx`) | une autre icône, via `components/icons.ts` | même | V1 |

**Flamme (option A, tranchée) : code en V1, copie en V2 b2.** Aucun calcul ne change. Les mots d'absence partent, la puce gagne son troisième état. Toutes ces clés partent ensemble, dans les six langues, en v3.0.0, jamais séparées. La puce du widget s'écrit tout de suite ; celle du village attend la fusion du moteur (M), codée dans les deux arbres de `VillageScene.tsx` (carte et village peint), et les clés `village.flame_*` ne s'ajoutent qu'après M (plan v5 § 3 bis).

| Clé | Actuel (fr) | Après fr | Après en | Lot |
|---|---|---|---|---|
| `journal.lead_rest_dormant_one` / `_many` / `_other` | Rien aujourd'hui. Ta flamme de {{days}} jours est en veille. | Rien aujourd'hui. Le feu couve, ta flamme garde ses {{days}} jours. | Nothing today. The fire is banked, your flame keeps its {{days}} days. | V2 b2 |
| `journal.flame_dormant` | en veille | le feu couve | banked | V2 b2 |
| `journal.flame_dormant_note` | Chaque séance ou sortie la garde en veille. | Chaque séance ou sortie garde le feu qui couve. | Every session or outing keeps the banked fire going. | V2 b2 |
| `journal.flame_best_ended_one` / `_many` / `_other` | Meilleure flamme : {{days}} jours (éteinte le {{date}}). | Meilleure flamme : {{days}} jours. | Best flame: {{days}} days. | V2 b2 ; `{{date}}` part exprès |
| `src/widget.tsx`, `STRINGS.*.dormant` (hors locales) | en veille | couve | banked | V1 et V2 b2 |
| nouvelle clé, puce du village, état gardé (`VillageScene.tsx`, condition `scene.flame > 0` à élargir) | (puce absente) | Le feu couve · {{days}} j | Banked · {{days}} d | V1 et V2 b2, fait (puce à trois états dans `VillageScene.tsx`) |
| nouvelle famille, puce, compte effacé (`_one` / `_other`) | (puce absente) | {{count}} jours de flamme en tout | {{count}} flame days in all | V1 et V2 b2, fait (`VillageScene.tsx`) |
| nouvelles réserves, lignes de Flamme (quota tenu, rallumage) | (aucune) | § 6.1, lignes 1 à 8 ; le rallumage porte `{{count}}` et `{{days}}` | § 6.1, sous chaque ligne | V2 b3 |
| nouvelle réserve, lignes du Serment tenu | (aucune) | § 6.2 | § 6.2, sous chaque ligne | V2 b3 |

Abandonnés avec l'option A : le total `litDays` à la place du compte (F2), le palier lu sur `best` (F3), les succès `streak_*` sur `litDays` (F9). Les succès ne changent pas.

Gardés tels quels : `home.break_offer` (c'est toi qui annonces une pause, et elle protège la Flamme), `village.crest_why_flame` (un record n'est pas une absence), `session.below_last_comeback` et `db/progress.ts` (baisse de charge de sécurité après 14 jours, intouchable).

### 11.2 Victoire et combat (V2 b1 et b3)

| Clé | Actuel (fr) | Après fr | Après en | Lot |
|---|---|---|---|---|
| `boss.victory_title` | Boss vaincu ! | {{boss}} a craqué | {{boss}} cracked | V2 b1 (même carte que `final_blow` et `triumph_*`) ; **variable ajoutée** : l'appel `t("boss.victory_title")` de `TonightList.tsx` passe `boss` |
| `boss.victory_subtitle` | La bête est tombée ! | Il a repris la route. | It's off down the road. | V2 b1 |
| `boss.final_blow` | Abattu par ton coup final ! | Ton dernier coup a porté. Il a craqué. | Your last blow landed. It cracked. | V2 b1 |
| `boss.triumph_subtitle` | Triomphe ! Il tombe sous tes coups. +{{xp}} XP | Triomphe. Il a craqué sous tes coups. +{{xp}} XP | Triumph. It cracked under your own blows. +{{xp}} XP | V2 b1 |
| `boss.triumph_own` | Triomphe ! Il tombe sous tes coups. | Triomphe. Il a craqué sous tes coups. | Triumph. It cracked under your own blows. | V2 b1 |
| `session.boss_down` | {{boss}} est à terre. Le reste de la séance est à toi. | {{boss}} a craqué. Le reste de la séance est à toi. | {{boss}} cracked. The rest of this session is yours. | V2 b1 |
| `boss.defeated` | VAINCU ! | VAINCU | DEFEATED | V2 b3 |
| `boss.enraged` | ENRAGÉ ! | ENRAGÉ | ENRAGED | V2 b3 |
| `common.crit` | CRIT ! | CRIT | CRIT | V2 b3 |
| `session.victory_title` | Quête accomplie ! | Quête accomplie | Quest Complete | V2 b3 |
| `adventures.editor_boss_lines_defeat` | Quand il tombe | Quand il craque | When it cracks | V2 b3 |
| `boss.fight_intro` | Un ennemi puissant te barre la route. | Un boss se dresse au bout de l'aventure. Il réclame quelque chose. | A boss stands at the end of this adventure. It wants something. | V2 b5 |

`adventures.editor_boss_art_wounded` (« Blessé ») et `editor_boss_art_defeated` (« Vaincu ») restent : ce sont des noms d'images, et « vaincu » est un résultat.

Les autres « ! » des chaînes de jeu hors des tableaux (`session.countdown_letsgo`, `session.target_reached`, et `duo.victory_fell_one` / `_many` / `_other`) suivent en V2 b3, dans les six langues, sans autre changement de mot.

### 11.3 La séance arrêtée (V2 b1)

| Clé | Actuel (fr) | Après fr | Après en | Lot |
|---|---|---|---|---|
| `session.pain_stop_line` | Bien joué d'avoir écouté ton corps, rien n'est perdu | Tu as bien fait de t'arrêter. Ce qui est fait reste fait. | You were right to stop. What's done stays done. | V2 b1 |

### 11.4 Village, repos, serment, rappels (V2 b1 et b3)

| Clé | Actuel (fr) | Après fr | Après en | Lot |
|---|---|---|---|---|
| `village.flavour[4]` | Les lanternes faiblissent le long de la route. Le village attend. | Les lanternes de la route sont allumées. Le village est calme. | The lanterns along the road are lit. The village is quiet. | V2 b1 |
| `village.detail_tier_driver` | Grandit avec ton héros, niveau {{level}} | Grandit avec toi, niveau {{level}} | Grows with you, level {{level}} | V2 b3 |
| `village.tier_next_line_one` / `_many` / `_other` | Le village change d'allure au niveau {{level}} de ton héros, dans {{count}} niveaux. | Le village change d'allure à ton niveau {{level}}, dans {{count}} niveaux. | The village changes its look at your level {{level}}, {{count}} levels away. | V2 b3 |
| `village.next_tier` | Monte quand ton héros atteint le niveau {{target}} | Monte quand tu atteins le niveau {{target}} | Rises when you reach level {{target}} | V2 b3 |
| `village.feeds_tier` | Grandit avec ton héros | Grandit avec toi | Grows with you | V2 b3 |
| `village.family_starter_feeds` | grandissent avec ton héros | grandissent avec toi | grow with you | V2 b3 |
| `rest_messages.consecutive_days[0].line_*` | Pas un jour de repos depuis {{count}} jours ! Prends-en un pour éviter le surentraînement. | Pas un jour de repos depuis {{count}} jours. Prends-en un pour éviter le surentraînement. | You've trained {{count}} days in a row. Take a rest day to prevent overtraining. | V2 b3 |
| `rest_messages.consecutive_days[1].line_*` | {{count}} jours d'affilée sans pause. Même les héros en ont besoin. | {{count}} jours d'affilée sans pause. Même le Forgeron pose son marteau. | {{count}} days in a row without a break. Even the Smith puts his hammer down. | V2 b3 |
| `rest_messages.high_volume[0].line_*` | Tu as fait {{count}} entraînements cette semaine ! Ton corps a besoin de temps pour récupérer et devenir plus fort. | Tu as fait {{count}} entraînements cette semaine. Ton corps a besoin de temps pour récupérer et devenir plus fort. | You've completed {{count}} workouts this week. Your body needs time to recover and grow stronger. | V2 b3 (conseil de santé, « corps » exempté) |
| `oath.abandon_body` | Sa progression sera perdue. | Le serment s'arrête là. Tes séances restent au journal. | The oath stops here. Your sessions stay in the journal. | V2 b3 |
| `oath.replace_body` | Le serment en cours et sa progression seront abandonnés. | Le serment en cours s'arrête là. Tes séances restent au journal. | The current oath stops here. Your sessions stay in the journal. | V2 b3 |
| `reminders.weak_muscles.1` | Ton jour. {{quest}} rattrape ce qui traîne : {{muscles}}. | Ton jour. {{quest}} s'occupe de : {{muscles}}. | Your day. {{quest}} works on: {{muscles}}. | V2 b3 |
| `achievements.badges.sessions_25.title` | Dévoué | Premier rang de pierres | First Course | V2 b3, ancien nom à la release GitHub |
| `achievements.badges.sessions_250.title` | Champion | Mur d'enceinte | Curtain Wall | V2 b3, ancien nom à la release GitHub |
| `level_titles.1` à `.20` | Apprenti … Divin | voir § 8.4 | voir § 8.4 | V2 b3, ancien nom à la release GitHub |
| `village.summit` (carte) | Le sommet, gagné à la sueur de ton front | à réécrire : « sueur » est un mot refusé et parle du corps du joueur (protection 2) ; hors préfixe de voix, le cliquet ne la voit pas | à écrire avec le fr | LM, après M |

Gardés : les badges « Guerrier des Cent », « Centurion », « Inarrêtable », « Guerrier Hebdo » (trophées déjà gagnés sous ce nom), `onboarding.village_name_hint` (« un bâtiment par muscle » est la règle du jeu), « endurance » comme nom de pratique.

### 11.5 Onboarding et sauvegarde (V2 b4)

| Clé | Actuel (fr) | Après fr | Après en | Lot |
|---|---|---|---|---|
| `onboarding.presentation_title` | Ton corps est\nta forteresse. | Tout village commence\npar une pierre. | Every village starts\nwith a stone. | V2 b4 |
| `onboarding.presentation_description` | Chaque séance construit ton village. Commence ton aventure aujourd'hui. | Ici, il n'y avait rien. Tes séances posent les pierres. | There was nothing here. Your sessions lay the stones. | V2 b4 |
| `onboarding.restore_title` | Où est ton héros ? | Ton village existe déjà ? | Already have a village? | V2 b4 |
| `onboarding.restore_cta` | Retrouver mon héros | Retrouver mon village | Restore my village | V2 b4 |
| `sync.handoff.onceOnboarding` | … Puis ici, appuie sur « Retrouver mon héros », puis « Dans un fichier », et saisis ton mot de passe Bati. | même phrase, avec « Retrouver mon village » | same sentence, with "Restore my village" | V2 b4, avec `restore_cta` ; `{{service}}` gardé |

Dans la même PR : toutes les clés `sync.*`, `vault.*`, `backup.*`, `shelter.*` où « héros » désigne la sauvegarde deviennent « ton village », et la ligne « un seul héros sur plusieurs téléphones » de la fiche Play aussi. `onboarding.finish` et `onboarding.first_session_title` restent : `first_session_title` sert aussi à l'accueil (`components/home/useSmartAction.ts:81`), `finish` à deux écrans de l'onboarding.

**Fiche Play** (`fastlane/metadata/android/{fr-FR,en-US}/full_description.txt`, V2 b3 et b4, décision Q5 ; de, es, ru, zh en T) : trois phrases bougent, « dark-fantasy » et « combats de boss » restent.

- « Entraîne-toi comme un héros, bâtis comme un roi. » → « Entraîne-toi pour de vrai, bâtis ton village. »
- « Des serments : fixe un objectif et laisse l'app t'y tenir » → « Des serments : un objectif que tu choisis, gelé pendant tes pauses »
- « Une synchro : un seul héros sur plusieurs téléphones » → « Une synchro : un seul village sur plusieurs téléphones » (V2 b4)

### 11.6 Provocations des boss (V2 b1 et b3)

Règle de la réserve (plan v4, arbitrage B1 n° 1) : **aucune suppression**. Tout se réécrit à index constant, dans les six langues. Un combat dure 6 à 8 séances, la variété compte. Plancher = tailles d'aujourd'hui, identiques pour les 6 boss : `idle` 5, `crit` 3, `resist` 2, `enrage` 3.

| Clé | Actuel (fr) | Action | Après fr | Après en | Lot |
|---|---|---|---|---|---|
| `bosses.fire_dragon.idle[0]` | La forge a mis plus de temps à me briser. | réécrire | La forge fait trop de bruit. Je dormais, moi. | The forge is far too loud. I was asleep. | V2 b1 |
| `bosses.fire_dragon.idle[1]` | Tu brûles lentement, héros. | réécrire | Prends ton temps. Je fais briller mes écailles en attendant. | Take your time. I'll polish my scales while I wait. | V2 b1 |
| `bosses.fire_dragon.idle[2]` | Cendres. Tout n'est que cendres. | réécrire | Je pourrais dormir mille ans de plus, si ton village se taisait. | I could sleep another thousand years if your village kept quiet. | V2 b1 |
| `bosses.fire_dragon.idle[3]` | Ton petit village ferait d'excellentes brindilles. | réécrire | Ton village fait du bruit dès le matin. C'est voulu ? | Your village is loud from dawn. Is that on purpose? | V2 b1 |
| `bosses.fire_dragon.idle[4]` | J'ai dévoré des chevaliers mieux entraînés. | réécrire | Tu fais une pause ? Moi, je réchauffe ma grotte. | Taking a break? I'll keep my cave warm. | V2 b1 |
| `bosses.fire_dragon.crit[2]` | Prudence, héros. Tu commences à m'impressionner. | réécrire | Prudence. Tu commences à m'impressionner. | Careful. You are starting to impress me. | V2 b3 |
| `bosses.fire_dragon.enrage[0]` | Alors nous brûlerons tous les deux ! | réécrire | Assez ! Je veux ma grotte, et en silence ! | Enough! I want my cave, and quiet! | V2 b1 |
| `bosses.fire_dragon.enrage[1]` | J'emporterai le ciel avec moi ! | réécrire | Je crache du feu, moi ! Un peu de respect ! | I breathe fire, you know! Show some respect! | V2 b1 |
| `bosses.fire_dragon.enrage[2]` | Viens donc ! Le feu se souvient de toi ! | réécrire | Qui a allumé un feu dans ma grotte ! C'est mon travail ! | Who lit a fire in my cave! That's my job! | V2 b1 |
| `bosses.stone_golem.enrage[0]` | Je m'écroulerai sur toi ! | réécrire | J'ai recompté ! Il manque un mur entier ! | I counted again! A whole wall is missing! | V2 b1 |
| `bosses.stone_golem.enrage[1]` | Même les ruines ont du poids ! | réécrire | Chaque pierre de ce village est à moi ! | Every stone in this village is mine! | V2 b1 |
| `bosses.stone_golem.enrage[2]` | La carrière sera ta tombe ! | réécrire | Rends-moi mes cailloux ! Même les petits ! | Give me back my stones! Even the little ones! | V2 b1 |
| `bosses.shadow_serpent.idle[0]` | Je suis déjà derrière toi. | réécrire | Éteins les lanternes, veux-tu. | Put the lanterns out, would you. | V2 b1 |
| `bosses.shadow_serpent.idle[1]` | Respire. Je peux attendre. | réécrire | J'attends la nuit. La nuit, tout le village est dans l'ombre. | I'm waiting for nightfall. At night, the whole village is in shadow. | V2 b1 |
| `bosses.shadow_serpent.idle[3]` | Repose-toi. C'est là que je travaille le mieux. | réécrire | Plus ton village grandit, plus il a de coins sombres pour moi. | The bigger your village grows, the more dark corners it has for me. | V2 b1 |
| `bosses.shadow_serpent.idle[4]` | À chaque répétition, je me love un peu plus près. | réécrire | Une ombre bien fraîche, sous ton mur. Je m'y installe. | A nice cool shadow under your wall. I'm moving in. | V2 b1 |
| `bosses.shadow_serpent.crit[2]` | Celui-là m'a transpercée. Comment ? | réécrire | Celui-là a éclairé un coin. Je n'aime pas ça. | That one lit up a corner. I don't like it. | V2 b1 |
| `bosses.shadow_serpent.resist[1]` | Les anneaux ne se brisent pas, héros. | réécrire | Je me suis glissée dans l'ombre. Ton coup n'a touché que la moitié de moi. | I slipped into the shadow. Your hit only caught half of me. | V2 b3 |
| `bosses.shadow_serpent.enrage[0]` | Alors les ténèbres viendront avec des crocs ! | réécrire | Éteins ces lanternes ! Toutes ! | Put out those lanterns! All of them! | V2 b1 |
| `bosses.shadow_serpent.enrage[2]` | Je porterai ton ombre comme une couronne ! | réécrire | Encore une lanterne allumée ! Ça suffit ! | Another lantern lit! That's enough! | V2 b1 |
| `bosses.forest_titan.idle[0]` | J'ai survécu à de meilleurs que toi. | réécrire | Une feuille par an. Pourquoi me presserais-je ? | One leaf a year. Why would I hurry? | V2 b1 |
| `bosses.forest_titan.idle[1]` | Des saisons, héros. Je compte en saisons. | réécrire | Je compte le temps en saisons. Ta pause, pour moi, ça ne dure rien. | I count time in seasons. Your break is over in a blink for me. | V2 b3 |
| `bosses.forest_titan.idle[2]` | Grandis, ou deviens terreau. | réécrire | Ces pavés me chatouillent, et je suis trop poli pour le dire. | These cobbles tickle, and I'm far too polite to say so. | V2 b1 |
| `bosses.forest_titan.idle[3]` | La forêt garde ceux qui abandonnent. | réécrire | Un oiseau fait son nid dans mes branches. Ne fais pas trop de bruit. | A bird is nesting in my branches. Try not to make too much noise. | V2 b1 |
| `bosses.forest_titan.idle[4]` | Ta sueur arrose mes racines. Continue. | réécrire | Mes racines vont plus vite quand personne ne regarde. | My roots move faster when nobody's looking. | V2 b1 |
| `bosses.forest_titan.crit[1]` | Tu coupes profond. Bien. | réécrire | Celui-là a remonté jusqu'aux feuilles. | That one reached all the way to my leaves. | V2 b1 |
| `bosses.forest_titan.resist[0]` | De l'écorce, héros. Rien que de l'écorce. | réécrire | De l'écorce. Rien que de l'écorce. | Bark. Only bark. | V2 b3 |
| `bosses.forest_titan.enrage[1]` | Des racines jusqu'à l'os ! | réécrire | Pousse ton village un peu plus loin ! Juste un peu ! | Move your village back a bit! Just a little! | V2 b1 |
| `bosses.forest_titan.enrage[2]` | J'ai enterré des héros plus forts que toi ! | réécrire | J'ai des racines sous tous tes pavés ! Tous ! | My roots are under every one of your cobbles! Every one! | V2 b1 |
| `bosses.wind_wraith.idle[2]` | Je suis l'air que tu respires. | réécrire | Tu as vu ce chapeau s'envoler ? C'était moi. | Did you see that hat fly off? That was me. | V2 b1 |
| `bosses.wind_wraith.idle[3]` | Tes poumons sont à moi. | réécrire | Je souffle sur ton linge pour l'emporter, et il sèche. Ce n'était pas le but. | I blow to carry your washing off, and it just dries. That wasn't the plan. | V2 b1 |
| `bosses.wind_wraith.idle[4]` | Souffle plus fort, petit soufflet. | réécrire | Les volets qui claquent, c'est moi. | Those banging shutters are me. | V2 b1 |
| `bosses.wind_wraith.crit[0]` | Tu as frappé le vent ! | réécrire | Tu as frappé le vent. | You struck the wind. | V2 b3 |
| `bosses.wind_wraith.resist[1]` | On ne meurtrit pas une rafale. | réécrire | On ne retient pas une rafale. | You cannot hold a gust. | V2 b1 |
| `bosses.wind_wraith.enrage[1]` | Je disperserai ton village ! | réécrire | Je disperserai ton linge, jusqu'au dernier drap ! | I will scatter your washing, down to the last sheet! | V2 b1 |
| `bosses.wind_wraith.enrage[2]` | Respire tant que tu le peux encore ! | réécrire | Tout le vent d'ici est à moi ! | All the wind here is mine! | V2 b1 |
| `bosses.iron_golem.idle[1]` | On m'a construit pour travailler plus que toi. | réécrire | Ton Forgeron me regarde de travers. Il a peur pour son fer. | Your Smith keeps glaring at me. He's worried about his iron. | V2 b1 |
| `bosses.iron_golem.idle[2]` | La rouille est patiente, héros. | réécrire | Entre deux séries aussi, on m'appelle Monsieur le Baron. | Even between sets, you'll address me as Baron. | V2 b3 |
| `bosses.iron_golem.idle[3]` | Des quotas, héros. Le mien, c'est ta défaite. | réécrire | Un baron a besoin de fer. Le tien fera l'affaire. | A baron needs iron. Yours will do nicely. | V2 b1 |
| `bosses.iron_golem.idle[4]` | J'ai pressé plus lourd que tout ce que tu soulèveras. | réécrire | Ton fer brille plus que mon armure. C'est inacceptable. | Your iron shines brighter than my armour. Unacceptable. | V2 b1 |
| `bosses.iron_golem.resist[0]` | Le fer ne se meurtrit pas. | réécrire | Le fer ne plie pas pour si peu. | It takes more than that to bend iron. | V2 b1 |
| `bosses.iron_golem.enrage[1]` | Je fondrai avant de plier ! | réécrire | Un baron ne recule devant personne ! Surtout pas devant un village ! | A baron backs down for nobody! Least of all a village! | V2 b1 |
| `bosses.iron_golem.enrage[2]` | Toute la fonderie meurt avec moi ! | réécrire | Tout ce fer est à moi ! Jusqu'au dernier clou ! | All this iron is mine! Down to the last nail! | V2 b1 |

Réserves après le lot (idle / crit / resist / enrage) : 5/3/2/3 pour les six boss, comme aujourd'hui.

### 11.7 Villageois (V2 b1 et b3)

Les réserves sont au plancher : on **remplace à index constant**, on ne supprime pas. Chaque ligne suit la forme de sa voix (§ 3), et aucune ne double une ligne du § 8.

| Clé | Actuel (fr) | Après fr | Après en | Lot |
|---|---|---|---|---|
| `villagers.minstrel.rest[0]` | Ne bouge pas ! Je cherche une rime. C'est plus dur que ce que tu viens de faire. | Pas un geste. Une rime pour « quatorze »… Non. Personne n'en a. | Don't move. A rhyme for 'orange'… No. Nobody has one. | V2 b1 |
| `villagers.minstrel.rest[5]` | Tu veux la version où tu souffles, ou la version où tu ne souffles pas ? | Tu veux la version lente, ou la très lente ? J'ai les deux. | Do you want the slow version, or the very slow one? I have both. | V2 b1 |
| `villagers.minstrel.rest[10]` | Il me faut un mot pour le bruit que tu fais. « Râle » ? Non. « Souffle » ? Mou. | Une pause ? Parfait, j'en profite pour accorder mon luth. | A break? Perfect, I'll use it to tune my lute. | V2 b1 |
| `villagers.smith.rest[1]` | Tu souffles. Bon signe. | Tu reprends ton souffle. Bien. La série d'après sera plus propre. | Getting your breath back. Good. The next set will be cleaner. | V2 b1 |
| `villagers.smith.rest[5]` | Un bras qui tremble, c'est un bras qui a servi. | Je pose le marteau et je souffle aussi. | I'm putting the hammer down and getting my breath too. | V2 b1 |
| `villagers.smith.rest[10]` | Ce que tu viens de faire, ça se voit d'abord dans les mains. | Forge au repos. L'apprenti dort sur le soufflet. | Forge at rest. The apprentice is asleep on the bellows. | V2 b1 |
| `villagers.farmer.rest[0]` | J'ai porté des sacs toute la matinée, alors on s'assoit et personne n'en meurt. | J'ai porté des sacs toute la matinée, alors on s'assoit et le moulin attendra. | I carried sacks all morning, so we sit down and the mill can wait. | V2 b1 |
| `villagers.farmer.rest[1]` | Un champ qui ne se repose pas donne moins l'année suivante, et toi tu es un champ. | Le champ du bas dort cette année, alors je le laisse, il a l'air bien. | The bottom field is sleeping this year, so I let it, it looks happy. | V2 b1 |
| `villagers.farmer.rest[11]` | Un corps, c'est bête et appliqué, alors ça s'habitue à tout ce qu'on répète. | La poule couve un caillou depuis mardi, alors on la laisse faire. | The hen has been sitting on a pebble since Tuesday, so we let her. | V2 b1 |
| `villagers.herbalist.rest[6]` | J'ai vu des gens bien plus costauds tomber faute de savoir s'arrêter. | Arrête-toi quand tu veux. Même la chèvre fait des pauses, et elle est têtue. | Stop whenever you like. Even the goat takes breaks, and she's stubborn. | V2 b1 |
| `villagers.herbalist.rest[8]` | Tu transpires. Le corps fait son travail. | Mets-toi à l'ombre si tu veux, sous le vieux chêne du bosquet. | Get in the shade if you like, under the old oak in the grove. | V2 b1 |
| `villagers.watcher.boss_defeated[6]` | C'était celle dont on ne revient pas. À ce compte-là, tu as triché. | Du haut de ma tour, j'ai regardé le boss partir jusqu'à ce qu'il disparaisse. | From my tower I watched the boss leave until it was out of sight. | V2 b1 |
| `villagers.champion.boss_defeated[0]` | C'est fini. Assieds-toi avant que tes jambes s'en aperçoivent. | Boss parti. Victoire pour le village. | Boss gone. A win for the village. | V2 b1 |
| `villagers.champion.boss_defeated[1]` | Des plus grosses sont tombées. Pas beaucoup. | Craqué. Et avec style. | Cracked. And in style. | V2 b3 |
| `villagers.watcher.boss_defeated[0]` | C'est tombé. Peu importe ce que c'était. | Boss reparti. La route est libre. | Boss gone. The road is clear. | V2 b3 |
| `villagers.watcher.boss_defeated[4]` | J'ai fait rompre la garde. Elle peut dormir. Ça n'arrive pas souvent. | Tour : rien à signaler. Le garde a enfin retiré son casque. | Tower: nothing to report. The guard has finally taken his helmet off. | V2 b3 |
| `villagers.minstrel.rest[3]` | Dans les chansons, les héros ne s'arrêtent jamais. Tu sais comment ça finit ? | Repose-toi, je te joue un petit air pendant que tu souffles. | Rest up, I'll play you a little tune while you catch your breath. | V2 b3 |
| `villagers.minstrel.rest[4]` | J'ai déjà le titre ! | Ma chanson sur ta séance avance, j'ai déjà le premier couplet. | My song about your session is coming along, I've already got the first verse. | V2 b3 |
| `villagers.minstrel.rest[6]` | Personne ne chante les pauses. Personne ! Tu vas voir ce que j'en fais. | Personne ne chante les pauses. Personne. Tu vas voir ce que j'en fais. | Nobody sings about the pauses. Nobody. Watch what I do with that. | V2 b3 |
| `villagers.minstrel.rest[9]` | Reprends quand tu veux ! Moi, je suis payé au vers. | Reprends quand tu veux. Moi, je suis payé au vers. | Pick it up whenever you like. Me, I'm paid by the verse. | V2 b3 |
| `villagers.minstrel.village_visit[5]` | Les voyageurs demandent qui a bâti tout ça. Devine qui répond ! | Les voyageurs demandent qui a bâti tout ça. Devine qui répond ? | Travellers ask who built all this. Guess who answers? | V2 b3 |
| `villagers.smith.rest[2]` | J'ai vu des enclumes tenir moins longtemps que toi. | Rien ne presse. L'enclume non plus. | No rush. The anvil isn't going anywhere either. | V2 b3 |
| `villagers.watcher.first_outing[5]` | Hors des murs, sur tes propres jambes, et retour. C'est comme ça que se trace la première lieue de n'importe quelle route. | Ta première sortie hors du village, et te voilà de retour. Bien joué. | Your first outing beyond the village, and here you are, back again. Well done. | V2 b3 |
| `villagers.herbalist.village_visit[2]` | On tombe moins malade dans un village bien bâti, et c'est vérifiable. | Ne cueille pas la menthe du talus, je l'ai comptée ce matin et je recompte ce soir. | Don't pick the mint on the bank, I counted it this morning and I'm counting again tonight. | V2 b3 |
| `villagers.herbalist.village_visit[10]` | J'ai vu des villages disparaître. Celui-là tiendra. | Compte les toits si tu veux. Il y en a plus qu'au début. | Count the roofs if you like. There are more than at the start. | V2 b3 |

Gardés : les conseils généraux de l'Herboriste (`rest[0]`, `rest[1]`, `rest[3]`, `rest[7]`, `rest[9]`, `rest[11]`) et sa consigne de sécurité (`rest[5]`), qui ne parlent pas du corps du joueur en particulier ; les lignes de soutien du repos.

Aucune de ces lignes ne double une ligne du § 8 (contrôle des doublons en annexe A).

---

### 11.8 Le gardien à l'écran (V2 b3)

Décision du 02/12 : l'app dit « ton gardien » là où elle disait « ton animal ». Seules les valeurs changent, aucune clé n'est renommée. Les lignes qui nomment l'espèce par `{{animal}}` (`village.crest_line_*`, `village.crest_one`, `session.tonight_stage_*`, `session.tonight_coat_rare`, `village.crest_why_chosen`, `village.crest_pick_auto`) restent telles quelles : « gardien » est masculin et « Celui de tes séances » s'accorde avec lui, hermine comprise. Les mots des stades (jeune, adulte, vénérable, légendaire) sont épicènes.

| Clé | Actuel (fr) | Actuel (en) | Après fr | Après en | Lot |
|---|---|---|---|---|---|
| `settings.crest_animal` | Ton animal | Your animal | Ton gardien | Your guardian | V2 b3 |
| `village.crest_pick_title` | Ton animal | Your animal | Ton gardien | Your guardian | V2 b3 |
| `village.crest_pick_stage` | Quel que soit ton choix, ton animal est {{stage}}. | Whichever you choose, your animal keeps its stage: {{stage}}. | Quel que soit ton choix, ton gardien est {{stage}}. | Whichever you choose, your guardian keeps its stage: {{stage}}. | V2 b3 |
| `village.crest_why_intro` | L'animal vient de ce que tu fais le plus souvent, d'après tes séances faites dans Bati. | The animal comes from what you do most often, going by the sessions you did in Bati. | Ton gardien vient de ce que tu fais le plus souvent, d'après tes séances faites dans Bati. | Your guardian comes from what you do most often, going by the sessions you did in Bati. | V2 b3 |
| `village.crest_why_pick` | Choisir un autre animal | Choose another animal | Choisir un autre gardien | Choose another guardian | V2 b3 |
| `village.crest_why_reset` | Reprendre l'animal de tes séances | Go back to your sessions' animal | Reprendre le gardien de tes séances | Go back to your sessions' guardian | V2 b3 |
| `session.feast_reveal_kicker` | {{name}} a un animal | {{name}} has an animal | {{name}} a un gardien | {{name}} has a guardian | V2 b3 |
| `session.feast_reveal_kicker_unnamed` | Ton village a un animal | Your village has an animal | Ton village a un gardien | Your village has a guardian | V2 b3 |
| `avatars.guardian` | Gardien | Guardian | Sentinelle | Sentinel | V2 b3 |
| `village.iso.statue` (carte) | Statue de l'animal ({{animal}}, {{matiere}}) : ouvre ton blason | (à relire) | à écrire avec « gardien » | à écrire avec le fr | V2 b3, après M |

En de, es, ru, zh, les mêmes valeurs dans la même PR (valeur provisoire, relue en T), avec un nom d'avatar qui ne double pas le mot choisi pour le gardien : proposés de « Schildwache », es « Centinela », ru « Часовой », zh « 哨兵 ». Les clés restant les mêmes, le test des clés i18n reste vert à chaque PR. « Sentinelle » attend la confirmation de Guillaume (plan v5 § 5, point 3).

L'avatar garde son id (`guardian`, `constants/avatars.ts`, la préférence enregistrée en dépend) et son image. « Sentinelle » est épicène, ne nomme aucun bâtiment et n'apparaît nulle part ailleurs dans `locales/fr.json` ni `locales/en.json` (vérifié le 02/12). Il est voisin de la Guetteuse par le sens, sans la doubler : elle est un métier du village, l'avatar est ton portrait. La réplique de villageois « My animals breathe too » (en) parle des bêtes de la ferme et reste.

### 11.9 Le « Quoi de neuf » (V1 pour la carte et l'écran, V2 b1 pour la copie)

Règle : les mots du lore, pas sa voix. Simple passe avant lore.

- **La carte de l'accueil** (`components/home/WhatsNewCard.tsx`, `whats_new.card_title`) : le nom du village remplace celui de l'app. Le numéro de version reste sur l'écran (`whats_new.title`).
  - fr : « Du nouveau à {{village}} » ; sans nom de village (`villageName` vide, `stores/user.ts`) : « Du nouveau au village »
  - en : "News from {{village}}" ; sans nom : "News from the village"
- **L'écran** (`app/whats-new.tsx`) : une ligne fixe en tête, dite par la Guetteuse, à sa forme (la première proposition sans verbe). Écrite une fois, jamais par version.
  - fr : « Du neuf au village, rapporté de la tour. Le détail est ci-dessous. »
  - en : "News in the village, reported from the tower. Details below."
- **Les notes de version** (`fastlane/metadata/android/<langue>/changelogs/<versionCode>.txt`, 500 caractères) restent des puces factuelles : elles servent aussi Play et F-Droid. Elles prennent le vocabulaire du lore (un boss « craque et repart », la flamme « couve », « ton gardien »), jamais une voix, jamais une rature du chroniqueur, jamais un « ! ».
- Pour v3.0.0 : `changelogs/30000.txt` dans les six langues, en deux versions selon que la carte s'allume ou non (plan v5 § 8).
- Écartés : un mot du chroniqueur à chaque version (à réécrire ×6 à chaque release, dans 500 caractères déjà pris), une mise en scène (parchemin, crieur).

## 12. Image et catalogue (lot L6)

Ce que l'art doit corriger pour que le lore ne mente pas. Les neuf autres peintures blessé et vaincu sont conformes : fissures de lumière sans sang, vaincus encore vivants.

| Où | Problème | Correction | Lot |
|---|---|---|---|
| `assets/images/bosses/wind_wraith_defeated.webp` | une tête de mort, sert de trophée et de carte de partage | repeindre : le Spectre en brise qui s'effiloche, vivant | L6 |
| `iron_golem_defeated.webp`, `stone_golem_defeated.webp` | couchés sur le dos | assis ou à genoux, à la même passe | L6 |
| `scripts/generate-bosses.py`, `WOUNDED`, `DEFEATED`, « burial cloth » | le texte des prompts dit entailles, yeux éteints, linceul | réécrire : fissures de lumière, assis et boudeur, cape de brume | L6 |
| carte, `dragon_lair/{solid,grand}.{jour,nuit}.webp` | un os à l'entrée, deux squelettes de dragon (encore là le 04/12) | repeindre avant l'allumage, replacer les points de main ; sinon `BLD_PEINTS.dragon_lair` reste éteint | L6 |
| carte, `dragon_lair/mythic` | un tas d'or | en option : un tas de souvenirs (boucliers cabossés, sandales, bagages) | L6, option |
| carte, `campfire/building.json` gag_9 | le champ `beat` dit « round belly » (encore le 04/12) ; l'image est saine | réécrire le `beat` : chien roulé en boule sur un sac plié | L6 |
| carte, `fountain/building.json` gag_10 | le `beat` décrivait une tablette d'abdos | **fait** sur la branche : une plaque de calcaire fendue en six carreaux, « with no body anywhere » ; à relire contre l'image | L6 |
| crânes du rang de menace | un crâne dit la mort | autre icône (§ 11.1) | V1 |

Règles du pinceau :

- personne n'a mal, rien de mort, pas de squelette, pas de sang ;
- le joueur n'est jamais peint, et aucun gag ne le vise ;
- pas d'or ni de trésor dans un bâtiment (un coffre fermé passe) ;
- un objet de visiteur est posé à côté d'un bâtiment, visible une fois le visiteur reparti, jamais une variante de bâtiment ;
- aucun trait d'une adaptation récente, aucun texte peint ;
- les marcheurs de la carte restent (vie animée, hors des dessins de bâtiments) ; les villageois ne sont pas peints dans les bâtiments.
- l'animal du blason : six espèces seulement (ours, hermine, saumon, cerf, cheval, sanglier), aucun emblème inventé, jamais sur un bâtiment ni une bannière (« Aucun animal ni emblème, tissu uni », brief G8L-95) ; les soleils dorés des étendards du grand feu, de la Tente `mythic` et du pont `mythic` du Grand Chemin ne sont pas des emblèmes de pratique et restent ;
- ses portraits : des yeux d'animal, rien ne luit (« nothing glows », `scripts/generate-animals.py`), aucune marque ajoutée. Les 53 portraits livrés le font grandir en stature d'un stade à l'autre et ne sont pas repeints ; tout portrait neuf le fait vieillir (pelage, bois, port de tête) sans ajouter de muscle, et les mots de ses stades restent des âges.

Plus tard : la poule de l'Arène (un sprite de vie), les objets des six du pays. Le libellé de l'avatar « Gardien » (`avatars.guardian`) n'attend plus : il devient « Sentinelle » en V2 b3, avec le mot « gardien » à l'écran (§ 11.8), sous réserve de la confirmation de Guillaume.

---

## 13. Glossaire

### Livré (Dans l'app (v3.0))

Une phrase par nom, celle qui s'ouvrira au tap. Seulement ce qui existe.

**Les mots du jeu**

- **Bati :** le nom du jeu, et un village qui se construit pour de bon.
- **Quête :** une séance, du début à la fin.
- **Aventure :** une suite de quêtes sur plusieurs jours, qui finit par un boss ou par une route.
- **Route :** une aventure sans boss ; la Salle des héros les compte.
- **Boss :** le visiteur qui attend au bout d'une aventure ; dans les récits, on dit visiteur.
- **Revanche :** une aventure de boss rejouée ; le boss revient plus pompeux, l'Arène compte.
- **Critique :** un coup qui porte là où ça vexe le boss.
- **Ton gardien :** l'animal du blason, venu de tes premières séances, qui veille sur le village sans dire un mot. L'app nomme son espèce : l'ours, l'hermine, le saumon, le cerf, le cheval ou le sanglier.
- **Blason :** l'emblème du village, avec ton gardien dessus.
- **Flamme :** le feu du village : il grandit par paliers avec ta constance, il peut couver, jamais s'éteindre pour un oubli, et il ne compte jamais les jours manqués.
- **Serment :** l'objectif que tu choisis ; sa forme hebdo fixe le quota de la Flamme.
- **Lieue :** l'unité du chemin parcouru dehors ; le Grand Chemin monte avec elles.
- **Histoire de taverne :** une création de la Forge partagée par d'autres, peut-être vraie.

**Les bâtiments**

- **Feu de camp :** le premier feu du village, au cœur de la place.
- **Tente :** la tente à la lanterne, près du Feu de camp.
- **Mannequin de bois :** un poteau de bois et de paille, qui répond quand on le frappe.
- **Champ de tir :** le pré où le village apprend à viser la paille.
- **Carrière :** le trou d'où sortent toutes les pierres du village.
- **Forge :** l'atelier où l'on forge des quêtes neuves.
- **Puits :** le puits du village, avec sa planche en travers.
- **Moulin :** le moulin du meunier, qui tourne même sans vent.
- **Ferme :** la ferme de la Fermière, et son veau qui grandit.
- **Tour du mage :** la tour où les balais travaillent seuls.
- **Bosquet druidique :** des pierres levées autour d'un vieux chêne.
- **Tour de guet :** la tour de la Guetteuse, et de sa cigogne.
- **Remparts :** les murs du village, une pierre par niveau quand le village a de la bouteille.
- **Armurerie :** la salle où le Forgeron range les armures.
- **Fontaine :** la fontaine où le pêcheur tente sa chance.
- **Observatoire :** la coupole d'où le Sage regarde le ciel, et la taverne.
- **Grange :** la réserve de foin, et le domaine de Tiggy.
- **Antre du dragon :** une grotte en forme de mâchoire, où le village range ce que les visiteurs oublient.
- **Salle des héros :** la salle où l'on grave les routes finies.
- **Arène des champions :** les gradins des revanches, où la Championne compte les points.
- **Grand Chemin :** la route qui relie le village au reste du monde.

Le Donjon et le monument de la carte n'ont pas encore de phrase : à écrire s'ils partent avec elle.

**Les habitants**

- **Forgeron, Guetteuse, Sage, Championne, Herboriste, Ménestrel, Fermière :** les sept villageois qui parlent.

**Les boss**

- **Écaille-de-Feu :** un vieux dragon rouge qui réclame sa grotte.
- **Roi des Carrières :** un colosse de rochers qui veut reprendre les pierres de ton mur.
- **Baron de Fer :** un colosse de fer qui réclame tout le fer du village.
- **Ombre-Lovée :** un serpent d'ombre qui veut qu'on éteigne les lanternes.
- **Spectre des Bourrasques :** un grand courant d'air, très attaché à son vent.
- **Père des Racines :** un titan de bois qui demande au village de se pousser un peu.
- **Golem :** le surnom que le village donne aux deux colosses.

### Plus tard

Le maire, le chroniqueur, la Chronique, l'ego, l'obstination, les chantiers, les contrées, les 18 visiteurs venus de loin, le duo, la Maison du Mécène, et les mots de passage (Sisyphe, an dro, quintaine, paillon, escarboucle, senet, gué). Ils entrent au glossaire le jour où ils entrent dans l'app.

---

## Annexe A. Mesures

Mesuré le 04/12/2026 contre `main`, sur ce document (sections 1 à 10 pour les lignes de jeu, § 11 pour la copie de l'app, § 8.4 pour les titres). Mesures de la v4, non relancées sur tout le document. Les audits K et L (04/12) ont repris des lignes et écrit l'anglais des § 5, 6.1, 6.2, 8.1, 8.2 et 8.3 : chaque ligne reprise a été mesurée à part (plafonds, « ! », tiret cadratin, part de deux phrases par réserve).

### Longueurs

- Lignes de jeu mesurées : **184**, dont 12 lignes de repos.
- Plus longue ligne de jeu : **89** caractères (plafond 90).
- Plus longue ligne de repos : **64** caractères (plafond 70).
- Lignes au-dessus de leur plafond : **0**.

### Ponctuation et mots

- « ! » dans les lignes de jeu : **0**.
- Tiret cadratin dans tout le document : **0**.
- Lignes de jeu avec un mot refusé (liste du § 11.0, plus « vous », « héros », « champion », « [NOM] », « Bâtisseur ») : **0**.
- « [NOM] » dans le document : **0** ; « Bâtisseur » : **0**.

### Le moule « constat. chute. »

- Lignes en exactement deux phrases : **104 sur 184** (56 %). Lore v3 : 162 sur 191 (85 %).
- Lignes en deux phrases dont la seconde commence par « Le maire » : **6**.
- Formes : deux phrases 94, une phrase 35, trois phrases ou plus 26, deux-points ou liste 16, question 13 (une ligne compte dans une seule forme, la question d'abord).
- Cette part de deux phrases est une mesure du moule sur tout le document, pas celle du test : le test compte la longueur la plus fréquente, réserve par réserve (plus bas).

### Copie de l'app (§ 11)

- Lignes « Après » : **109** clés réécrites (plus les suppressions).
- « ! » hors `enrage` : **0**.
- Mots refusés dans l'« Après fr » (hors conseils et sécurité exemptés) : **0**.
- Variables différentes entre fr et en : **0**.
- Plus long « Après fr » : 114 caractères (``rest_messages.high_volume[0].line_*``, plafond d'un guide : 200).

### Titres de niveau (§ 8.4)

- 20 titres. Plus long en fr : **15** ; en en : **15** ; ébauche de : 16 ; ébauche ru : 15 (plafond 16).
- Au-dessus de 16 : fr 0, en 0, de 0, ru 0.
- Doublons : 0. Titres contenant « héros », « champion », « dieu », « divin » : 0.
- Ébauches de et ru, pour la mesure seulement (à écrire par l'écrivain de la langue au lot T ; en de, « Architekt » s'accorde, d'où « Bauplan » (le plan), à revoir) :

| Niv. | fr | en | de | ru |
|---|---|---|---|---|
| 1 | Première pierre (15) | First Stone (11) | Erster Stein (12) | Первый камень (13) |
| 2 | Truelle (7) | Trowel (6) | Kelle (5) | Мастерок (8) |
| 3 | Manœuvre (8) | Hod Carrier (11) | Handlanger (10) | Подсобник (9) |
| 4 | Fil à plomb (11) | Plumb Line (10) | Lot (3) | Отвес (5) |
| 5 | Équerre (7) | Set Square (10) | Winkel (6) | Наугольник (10) |
| 6 | Charpente (9) | Timber Frame (12) | Dachstuhl (9) | Стропила (8) |
| 7 | Pierre d'angle (14) | Cornerstone (11) | Eckstein (8) | Угловой камень (14) |
| 8 | Linteau (7) | Lintel (6) | Sturz (5) | Перемычка (9) |
| 9 | Contrefort (10) | Buttress (8) | Strebepfeiler (13) | Контрфорс (9) |
| 10 | Architecte (10) | Architect (9) | Bauplan (7) | Зодчество (9) |
| 11 | Pilier (6) | Pillar (6) | Pfeiler (7) | Опора (5) |
| 12 | Arc-boutant (11) | Flying Buttress (15) | Strebebogen (11) | Аркбутан (8) |
| 13 | Clé de voûte (12) | Keystone (8) | Schlussstein (12) | Замковый камень (15) |
| 14 | Beffroi (7) | Belfry (6) | Glockenturm (11) | Колокольня (10) |
| 15 | Phare (5) | Lighthouse (10) | à traduire (T) | à traduire (T) |
| 16 | Cathédrale (10) | Cathedral (9) | Kathedrale (10) | Собор (5) |
| 17 | Merveille (9) | Wonder (6) | Weltwunder (10) | Чудо света (10) |
| 18 | Grand Œuvre (11) | Great Work (10) | Großes Werk (11) | Великий труд (12) |
| 19 | Mur des siècles (15) | Wall of Ages (12) | Mauer der Zeiten (16) | Стена веков (11) |
| 20 | Voûte céleste (13) | Vault of Heaven (15) | Himmelsgewölbe (14) | Небесный свод (13) |

Le rendu à 130 % de taille de police sur 360 dp reste à vérifier sur appareil (non fait ici).

### Le test de forme des villageois (`villagers.test.ts:129-153`)

Logique du test reprise telle quelle : réserves de 8 lignes ou plus, phrases coupées après « . ! ? … », la longueur la plus fréquente ne dépasse pas 75 % de la réserve, en fr et en en. Mesuré sur les réserves de `main`, puis après tous les remplacements du § 11.7, les accueils du § 8.5 et les ajouts des § 8.1 et 8.3 (33 lignes ajoutées ; mesure faite avant l'écriture de leur anglais, le 04/12, et non relancée).

- `main` aujourd'hui : 36 réserves testées, au-dessus de 75 % : **0** ; la plus haute : 67 % (fr `watcher.menu_visit`).
- Après le lore v4 : 36 réserves testées, au-dessus de 75 % : **0**.
- Pile à 75 %, à surveiller : **0**.
- `sage.comeback` fr : 8 lignes, forme la plus fréquente 4 sur 8 (50 %).
- `sage.comeback` en : 8 lignes, forme la plus fréquente 4 sur 8 (50 %).
- `minstrel.comeback` fr : 8 lignes, forme la plus fréquente 3 sur 8 (38 %).
- `minstrel.comeback` en : 8 lignes, forme la plus fréquente 3 sur 8 (38 %).
- `herbalist.rest` fr : 14 lignes, forme la plus fréquente 9 sur 14 (64 %).
- `herbalist.rest` en : 14 lignes, forme la plus fréquente 8 sur 14 (57 %).

### Doublons

- Lignes identiques entre les lignes de jeu et la copie du § 11 : **0**.

Pour comparaison, lore v3 : 12 « [NOM] », 28 mots au vouvoiement.

---

## Annexe B. Lien avec les lots de migration

Une PR par lot et par bloc, auto-merge, chaque clé dans les six langues. Les lots sont ceux du plan v5 (§ 3), qui garde les arbitrages B1 du plan v4. « Id » renvoie au tableau de l'arbitrage (§ 1).

Correspondance avec le plan v4 : L1a et la part code de Lf vont en V1 ; L1b en V2 b1 ; la copie de Lf en V2 b2 ; L2 en V2 b3 ; L3 en V2 b4 ; L4 en V2 b5 ; « moteur, après la fusion » en M puis LM ; Ldx en T, dans v3.0 ; L6 garde son nom ; L5 est vide.

| Correction d'app | Ici | Id | Lot |
|---|---|---|---|
| `docs/product/lore.md` (ce document), lien depuis `writing.md` | tout | K5 | L0 |
| `locale-style` : 4 règles en cliquet, test « pas de Bati+ » | § 11.0 | C14, H14 | L0 |
| Rappel `boss` : `.0` gardée, `.1` sans « t'attend » ; `stale_quest` sans état du feu | § 11.1 | P2, P3 | V2 b1 |
| Moment `comeback` déplacé sur la première séance finie après le trou, 16 lignes remplacées (×6, code, tests) | § 8.5, § 11.1 | P1 | V1 et V2 b1 |
| Crânes du rang de menace | § 11.1, § 12 | I1 | V1 |
| Flamme : toutes les clés (`journal.lead_rest_dormant_*`, `journal.flame_dormant*`, `journal.flame_best_ended_*`, widget, puce à trois états jamais vide) | § 6.1, § 11.1 | F4, F5, F6 | V1 (code) et V2 b2 (copie), v3.0.0, jamais séparées ; puce du village après M |
| Flamme : total `litDays` à la place du compte, palier lu sur `best` | § 6.1 | F2, F3 | **abandonné** (option A) |
| Feu de camp qui couve, une marche de descente, plancher chaud | § 6.1 | (audit E) | LM, v3.0 si la carte s'allume |
| Lignes de Flamme (quota tenu, rallumage) et du Serment tenu | § 6.1, § 6.2 | F17 | V2 b3 |
| Ligne de boss sous le résultat, pour les 6 du pays, et le test « une seule ligne d'histoire à la victoire » | § 5 | V13 (en partie), V16 | V2 b3 |
| Flamme : `writing.md` § 7, `glossary.md`, changelog | § 6.1 | F14, F16 | V2 b2 |
| Victoire : titre « {{boss}} a craqué », sous-titre, coup final, triomphe, `session.boss_down` | § 11.2 | V2, V3 | V2 b1 |
| Séance arrêtée | § 11.3 | C12 | V2 b1 |
| `village.flavour[4]` | § 11.4 | P8 | V2 b1 |
| Provocations : réécritures à index constant, aucune suppression, planchers 5/3/2/3 | § 11.6 | V6, V12 | V2 b1 |
| Villageois : corps, mort, moquerie | § 11.7 | H6, V12 | V2 b1 |
| « ! » des chaînes de jeu (hors rage) ×6 | § 11.2 | V5, C13 | V2 b3 |
| Vocatif « héros » des provocations | § 11.6 | V7 | V2 b3 |
| Libellé de l'éditeur de boss | § 11.2 | V25 | V2 b3 |
| « tombé » chez les villageois, « ! » et « héros » du Ménestrel | § 11.7 | H9, H10 | V2 b3 |
| Fondations : « ton héros » devient « toi » (7 clés) | § 11.4 | G4, C2 | V2 b3 |
| `rest_messages` : « ! » et « héros » | § 11.4 | C11 | V2 b3 |
| Serment : abandon et remplacement | § 11.4 | S2 | V2 b3 |
| `reminders.weak_muscles.1` | § 11.4 | P7 | V2 b3 |
| 20 titres de niveau | § 8.4 | C4, C15 | V2 b3 |
| Badges `sessions_25`, `sessions_250` | § 11.4 | C5 | V2 b3 |
| Fiche Play : deux phrases (héros, serment) | § 11.5 | K1, S3 | V2 b3 |
| Onboarding : titre et description | § 11.5 | C7, C8 | V2 b4 |
| « héros » = la sauvegarde (`restore_*`, `sync.*`, `vault.*`, `backup.*`, `shelter.*`) et la ligne « synchro » de la fiche | § 11.5 | C3, K1 | V2 b4 |
| Arrivée et départ des 6 du pays, `boss.fight_intro` | § 5, § 11.2 | V13, V14 | V2 b5 |
| Lignes d'ambiance et de repos ajoutées aux réserves | § 8.1, § 8.3 | P9, H3, H5 | V2 b5 |
| Description seedée `0055`, titre fr de l'aventure 3 si `db/backup.ts:507` le permet | (contenu seedé) | V22, V23 | V2 b5 |
| Succès `streak_*` sur `litDays` | § 6.1 | F9 | **abandonné** : succès inchangés |
| Peintures de boss, prompts, Antre de la carte, champs `beat` | § 12 | I2, I3, I5, I6, I7, I8 | L6 |
| de, es, ru, zh : toutes les valeurs de V2 et LM, les fiches Play, les notes `30000.txt` ; titres de niveau à mesurer à 130 % | § 8.4, § 11 | K8 | T, dans v3.0 |
| `chronicle.village` (la plus longue flamme reste) | § 9 | K4 | Plus tard (février) |
| Serment tenu : ligne 1 avec `{{animal}}` ; puce « Un gardien » de la fiche ; « ton gardien » à l'écran (8 clés) et avatar « Sentinelle » ×2 | § 6.2, § 3, § 11.8 | arbitrage gardien, décision du 02/12 | V2 b3 ×6, relu en T ; `village.iso.statue` après M ; « Sentinelle » à confirmer |
| Objets des visiteurs, poule de l'Arène | § 12 | I15, I18 | Plus tard |
| Partage de l'arrivée, portrait sur les cartes, objets ramenés, statue | § 3, § 12 | H13, arbitrage gardien | Plus tard (sans date) |
| `duo.*` | § 6.4 | V24 | Plus tard (rallumage du duo) |
| 18 visiteurs, Chronique-livre, chantiers, fiches, lignes de palier 5 à 8 (v3.1), lignes de changement de palier et de revanche | § 4, 5, 6, 7, 8.2, 9 | V26, K3, G13, F17 | Plus tard |
| Fusion du moteur, drapeaux à `BUILD_LOCAL`, cliquet passé sur la branche avant | § 3, § 4, § 10 | (plan v5) | M |
| Feu de camp qui suit la flamme, lignes de palier 1 à 4 dans `village.iso.legende`, `beat` des gags, captures `2-village.jpg` et `4-victory.jpg` | § 6.1, § 8.2, § 12 | (plan v5) | LM |
| `village.summit` (« sueur ») | § 11.4 | (relecture du 04/12) | LM, à écrire |
| Titre 15 « Donjon » / *Keep*, homonyme du bâtiment de la carte | § 8.4 | (relecture du 04/12) | tranché le 04/12 : « Phare » / *Lighthouse* |
