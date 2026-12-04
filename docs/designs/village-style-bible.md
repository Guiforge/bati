# Bible de style du village iso

Mara, 31/10. Mise à jour de la DA existante (DESIGN.md, DECISIONS.md, FIN-CAR, AUDIT-DA tour 2, T41, FIN-BAT), pas un départ de zéro. (La grille de notes de la boucle visuelle est archivée hors du dépôt.)

**En une phrase : la carte de Thronebreaker, encrée par un dessinateur de BD belge.** Un monde peint, chaud, dense et vivant, avec le trait sombre et la gentillesse de Bati.

## 1. Le style cible en règles

1. **Peint, jamais plat.** On voit le pinceau sur le sol, les toits et le feuillage : touches visibles, bords cassés, deux ou trois valeurs dans chaque aplat. Aucune surface en couleur unie de plus d'un quart de case.
2. **Encré.** Bâtiments, décor solide et personnages ont un contour d'encre. Le sol, les routes et l'eau n'ont jamais de contour, mais leur intérieur porte de courtes marques d'encre de 4 px (touffes, pavés, fissures, rides), cuites dans le raster du sol. La brume et la lumière n'ont pas d'encre (décision du 17/11, §13 ligne 6).
3. **Une lumière, chaude, de gauche.** Les faces gauches et les toits prennent la lumière, les faces droites sont à l'ombre froide. Les ombres portées partent vers la droite de l'écran.
4. **Trapu et un peu exagéré.** Toits hauts (la moitié de la hauteur au moins), colombages, chaume ou tuiles rouille, socle de pierre visible. Une silhouette doit se reconnaître en noir plein.
5. **Plein.** Chaque case bâtie porte des accessoires. La place n'est jamais vide.
6. **Vivant.** Toujours au moins une chose qui bouge à l'écran : fumée, bannière, eau, oiseau, villageois.
7. **Le camp grandit.** Chaque palier ajoute des bâtiments, des accessoires et de la vie. Rien ne disparaît, rien ne recule.

## 2. Lumière

- **Direction** : azimut 225°, élévation 55° (`constants/isoSpec.json`, `moon`), vérifiée dans le code (`components/village/iso/ombres.ts`) et sur les sprites (forge, moulin : face gauche claire, face droite sombre). La lumière vient de la gauche de l'écran.
- **Lumière chaude** : `#F2E2B4` sur les faces éclairées (lavis), `#F0A848` pour les reflets dorés des bords de toit.
- **Ombre** : `#2E3552`, ardoise bleu à peine violet. L'ombre portée reste un aplat opaque calculé à l'avance, sans hachure, jamais une transparence (décision du 28/10) : ton du sol mêlé à 60 % de `#2E3552`, avec un cœur presque noir au pied, toujours plus sombre que le sol autour, la nuit aussi (décision du 17/11 ; 60 % est une valeur de départ à mesurer). Le noir taché du §13, ligne 4, est de la peinture sur les sprites.
- **Longueur** : 0,70 fois la hauteur, vers la droite. On ne l'allonge pas : la règle d'écart des ombres (`__tests__/iso-layout.test.ts`) interdit une élévation sous 55°. L'effet « longue ombre douce » s'obtient par un bord fondu en deux crans, pas par la longueur.
- **Ambiance de référence** : fin d'après-midi dorée (`jour`, prévue dans `isoSpec.json`). La nuit (§9) est la seconde ambiance, celle du « waouh ».

## 3. Palette (17 hex)

| Rôle | Hex | Origine |
| --- | --- | --- |
| Herbe au soleil (olive) | `#6A7442` | `isoPreSec` |
| Herbe mousse, mi-ton | `#435A36` | `isoPreMousse` |
| Herbe profonde, sous-bois | `#25402F` | `isoPreProfond` |
| Chemin de terre | `#7A5A38` | `isoTerre` |
| Ocre, terre au soleil, chaume éclairé | `#C2944E` | nouveau |
| Tuiles rouille | `#9A4E32` | nouveau, plus chaud que `tile` |
| Enduit des murs | `#C9B48C` | nouveau |
| Bois | `#6B4A2E` | nouveau, entre `wood` et `isoTronc` |
| Pierre chaude | `#8C7A66` | `isoPierreChaudeClair` |
| Pierre à l'ombre | `#584A3E` | `isoPierreChaudeSombre` |
| Eau bleu ardoise | `#4A6A7C` | nouveau |
| Feuillage | `#4C7A3E` | `isoHerbeHaute` |
| Lumière | `#F2E2B4` | `isoJourLavis` |
| Lueur chaude (fenêtres, lanternes, feux) | `#F0A848` | `isoLueur` |
| Ombre | `#2E3552` | nouveau |
| Encre | `#0F1518` | `isoInk` |
| Accent bannière | `#8A2432` | `isoBanniere` |

Les nouveaux hex vont dans `constants/rawColors.ts` et nulle part ailleurs. Les gris-bleus de nuit (`isoGrass`, `isoPath`, `thatch` bleu) ne servent plus au rendu de jour.

## 4. Règles de peinture (identiques partout)

- **Texture** : moyenne. Touches de pinceau lisibles à zoom 1, fondues à zoom 0,6. Pas de grain photo, pas de bruit.
- **Détail par case** (S = 384 px) : 3 à 6 petites formes lisibles (tuiles, pierres, planches, touffes). Au-delà, ça devient du bruit au téléphone.
- **Trait d'encre** : `#0F1518`, 8 px de contour extérieur à l'échelle S (`lineThicknessPx`), 4 px pour les lignes intérieures. Même épaisseur pour bâtiments, décor et personnages (les villageois rejoignent les bâtiments, lot 5).
- **Trois tons par matière** (dessus, éclairé, ombre), chauds côté lumière, froids côté ombre.
- **Pas de dalle** : le bâtiment pose sur un socle de pierre qui finit dans l'herbe, avec herbe qui déborde, galets, terre battue. La dalle carrée sombre des sprites actuels disparaît.

## 5. Atmosphère (en code)

| Couche | Comment | Outil |
| --- | --- | --- |
| Ombres de nuages | 2 ou 3 taches floues `#2E3552` à 18 %, qui traversent en 40 à 60 s | Svg + Reanimated `translateX` |
| Vignette | coins assombris à 25 % vers `#2E3552` | Svg fixe |
| Étalonnage | voile chaud `isoJourVoile` le jour, voile bleu nuit `isoNuitVoile` la nuit | existe |

Le cadre se ferme par le contenu (§13, ligne 10) : champs, haies, bosquets clairs et fumée coupés par les bords, jamais une forêt sombre (§12). La vignette soutient ce cadre, elle n'est jamais seule (décision du 17/11).

## 6. Vie

- Fumée des cheminées en colonnes qui penchent un peu à droite (existe, `isoFumee`).
- Bannières au vent (existent), une ondulation lente, jamais synchronisées.
- Oiseaux en vol le jour, corbeaux sur les toits (existent).
- Eau animée : rides et écume qui glissent sous le pont, roue du moulin qui tourne.
- Feuillage qui ondule : une légère oscillation des bosquets par groupes.
- Nuit : fenêtres et lanternes allumées, lucioles (existent).
- Villageois aux actions lisibles : forger, puiser, porter, balayer, lire, dormir (planches `repos_*` existantes).

## 7. Composition

- **Diorama** : le village au centre, le monde qui continue autour (champs, haies, bosquets), pas d'île sur l'eau (FIN-CAR).
- **Un bâtiment héros** : la salle des héros, la plus haute silhouette chaude, vers où les chemins convergent.
- **Chemins courbes** : aucune rue droite en croix. Les chemins sortent du village et serpentent.
- **Une rivière et un pont** : la rivière traverse en diagonale, un pont de bois encré, un moulin à eau.
- **Pas de grille visible** : on décale décor et accessoires hors des cases, l'herbe passe sur les bords.

## 8. Densité

**Accessoires** : clôtures, charrettes, tonneaux, caisses, bottes de foin, tentes, bannières, feux de camp, potagers, bosquets, tas de bois, lanternes sur poteau, puits, épouvantail, enclos, sacs de grain, échelles, linge qui sèche.

**Petites histoires** (peintes ou en planche, toutes visibles sans toucher) :

1. Un chat qui dort sur le toit de la grange.
2. Un pêcheur assis au bout du pont, ligne dans l'eau.
3. Deux villageois qui se disputent devant la forge, un fer à cheval à la main.
4. Un enfant qui court après une poule dans le potager.
5. Une charrette de foin avec une roue cassée, le charretier qui se gratte la tête.
6. Un vieux qui fait la sieste contre un tonneau près du feu de camp.
7. Un renard qui guette l'enclos depuis la lisière.
8. Un apprenti qui monte un seau d'eau sur l'échafaudage du prochain chantier.

## 9. La nuit, un « waouh »

Toutes les fenêtres chaudes `#F0A848`, flaques de lumière au sol (règle du 28/10), lanternes sur les chemins, feu de camp et forge qui palpitent, lucioles. Sol bleu nuit avec encore de la couleur (mousse, ocre assourdi). Jamais un marais vert sombre : si la capture de nuit se lit vert sur vert, l'étalonnage est raté (repère 3 de la grille).

## 10. La montée de stade, image par image

Elle part de la révélation v2 (`components/village/iso/revelation.ts`), déclenchée au toucher du joueur.

1. **0 à 120 ms, anticipation** : l'ancien stade se tasse de 4 % et monte de 6 px (existe).
2. **120 à 240 ms, silhouette** : il devient une ombre chaude plate (existe).
3. **Avant le toucher, échafaudage** : le chantier montre déjà des poutres et une échelle, le joueur sait qu'il y a quelque chose à réclamer.
4. **240 ms, impact** : arrêt de 80 ms, anneau doré et bouffée de poussière `isoPoussiere` (existent).
5. **320 ms, rebond** : le nouveau stade arrive 6 % trop grand et se pose en 250 ms (existe).
6. **Avec l'impact, étincelles** : 8 à 12 points `#F2E2B4` qui montent et retombent. **Nouveau.**
7. **Avec l'impact, petit coup de caméra** : secousse de 3 px sur 120 ms, puis la caméra glisse doucement vers le bâtiment. **Nouveau.**
8. **570 ms puis 900 ms** : fenêtres et bannière s'allument, l'onde dorée traverse le village, la phrase d'histoire s'affiche (existent).

## 11. Trait Thronebreaker vers Bati

| Trait | Comment on l'obtient | Code, peinture ou les deux |
| --- | --- | --- |
| Sol peint au pinceau | tuiles de sol repeintes par FLUX, raccords testés | peinture |
| Palette terreuse chaude | §3, tokens dans `rawColors.ts` | les deux |
| Lumière chaude de gauche | tons par matière dans la peinture, voile chaud en code | les deux |
| Ombres douces froides | aplats calculés, bord fondu en deux crans | code |
| Ombres de nuages, vignette | §5 | code |
| Bâtiments trapus, toits hauts | blockouts Blender puis peinture | peinture |
| Densité de décor | accessoires peints posés par la graine | les deux |
| Vie partout | Reanimated sur l'horloge unique | code |
| Points d'intérêt qui brillent | halo doux `#F0A848` qui respire sur le bâtiment prêt à monter | code |
| Camp qui grandit | données du journal, paliers | code |
| Trait d'encre BD | contour 8 px dans la peinture | peinture |
| Contenu Bati (gardien, blason, statues) | sprites existants | peinture |

## 12. À ne pas faire

- Vectoriel plat, aplats unis, formes géométriques nettes sans pinceau.
- Dégradés brillants, reflets de plastique, contours lumineux de jeu mobile.
- 3D réaliste, rendu Blender visible, arêtes low-poly.
- Épaisseurs de trait mélangées, ou un trait d'encre le long d'une route, d'une berge ou de l'eau.
- Place vide, case bâtie sans accessoire.
- Bâtiments posés sur leur dalle sombre.
- Petit village perdu dans une grande forêt sombre (repère 3 de la grille).
- Tout élément copié : composition, bâtiment, personnage, interface ou logo de Thronebreaker. Aucune image du jeu dans le dépôt ni envoyée à FLUX.
- Toute mécanique qui casse une promesse : monnaie, boutique, minuteur d'attente, retour en arrière, montée sans le toucher du joueur. Tout vient du journal d'entraînement.

## 13. Lignes mesurables

Ajoutées le 11/11 après étude d'images de référence et mesure de nos captures G5. Chaque ligne se vérifie sur une capture, par `engine check` ou par l'auditeur d'une tâche visuelle (SPEC.md, Look gate). Les seuils viennent de peu d'images : ce sont des points de départ, à resserrer. On reprend le contraste et le noir de la référence, pas sa noirceur : Bati reste chaleureux.

Où on en est (niveau 12, cadre du village) : plage de valeurs 0,15 le jour et 0,08 la nuit, 0 % de noir, 1 % de pixels saturés, un aplat qui couvre 22 % de l'image. La référence : plage 0,24 à 0,28, 16 à 28 % de noir, 6 à 14 % de saturé, tout en chaud, aucun aplat au-dessus de 9 %.

| # | Règle | Mesure |
| --- | --- | --- |
| 1 | **Plein cadre.** La peinture couvre toute l'image, et au moins deux éléments sont coupés par le bord. | Aucune couleur unie au-dessus de 10 % de l'image. |
| 2 | **Le village remplit le cadre.** Au cadrage d'ouverture, la zone bâtie occupe au moins 60 % de la largeur. | Boîte des bâtiments sur la largeur de l'image. |
| 3 | **Trois étages de valeur.** Les chemins sont les plus clairs, les bâtiments au milieu, la végétation et l'ombre les plus sombres. | Luminance moyenne : chemins > bâtiments > végétation ; écart entre le 10e et le 90e centile d'au moins 0,25. |
| 4 | **Le noir est une couleur.** Faces à l'ombre et dessous de toit sont tachés de noir, avec des hachures, jamais un lavis bleu transparent. | 12 à 20 % de pixels presque noirs dans le village. |
| 5 | **Une seule famille d'accent.** Tout est sourd, sauf une famille chaude : toits, feux, fenêtres. | 5 à 15 % de pixels saturés, dont 80 % au moins en chaud. |
| 6 | **Le sol est dessiné.** Pavés, touffes et fissures portent des marques d'encre à l'intérieur ; seul le contour extérieur manque. | 3 à 6 marques par case (§4). |
| 7 | **Aucun bord de matière n'est une ligne.** Du pavé à la terre puis à l'herbe, on passe par une bande de cailloux et de touffes, large de 0,3 à 0,5 case. | Aucune frontière droite de plus d'une case. |
| 8 | **Rien ne pose sur un socle visible.** Des accessoires ou des plantes passent devant le pied de chaque bâtiment (la jupe du moteur). | Deux recouvrements au moins par bâtiment, la moitié de la ligne de contact cachée. |
| 9 | **Densité.** Aucun vide de plus de 2 × 2 cases dans le village. | Plus grand rectangle sans accessoire dans la scène. |
| 10 | **Cadré par le contenu.** Les coins sont assombris par des arbres, des toits ou de la fumée, pas par un dégradé seul. | Un élément occultant dans deux coins au moins. |
| 11 | **Les sources de lumière sont plates, sans trait, et elles débordent.** Un feu ou une fenêtre est une forme claire sans encre, avec de la peinture chaude sur le sol et les murs à moins d'une case. | Chaque lumière a son débord ; la nuit, les débords sont les seuls pixels saturés. |
| 12 | **La nuit change de palette, elle ne pose pas un voile.** Elle garde les trois étages et les noirs. | Capture de nuit : plage d'au moins 0,25, au moins 3 % de saturé chaud. |
| 13 | **Les personnages sont petits et sombres sur un chemin clair.** Environ une porte de haut, un quart de maison, une couleur d'accent chacun, le même trait que les bâtiments. | Hauteur du sprite sur celle d'une porte ; luminance sous celle du chemin. |
| 14 | **La profondeur vient du recouvrement.** Trois changements de niveau au moins à l'écran : berge, mur, pont, terrasse. | Compte dans la scène. |
