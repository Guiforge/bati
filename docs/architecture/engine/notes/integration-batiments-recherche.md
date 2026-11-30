# Intégrer les bâtiments peints au sol : ce que font les jeux

Recherche du 2026-11-30, pour le socle ocre de la carrière qui fait « collé ».

## La réponse en une phrase

Les jeux ne cachent pas la jonction avec un halo : ils coupent le sprite en **base** et **corps**, font tomber
l'ombre et le contact **sur la base** (dessinée au niveau du sol) et laissent le décor du sol déborder **devant**
elle ; le reste (teinte commune, ombre teintée comme le décor) est de l'étalonnage.

## Techniques, coût et limites

Colonne « échoue » : ce que dit la source quand elle le dit, sinon mon inférence (marquée *inf.*).

| Technique | Comment | Coût | Quand elle échoue | Source |
|---|---|---|---|---|
| Base et corps séparés | « Tout grand objet, arbre, bâtiment ou rocher, est coupé en deux composants, base et haut, sur des couches Z différentes. » Guide d'un kit qui reconstruit le style Clash of Clans | bake : une découpe ; exécution : une image de plus par bâtiment | *inf.* ligne de coupe visible si elle traverse une forme peinte | kit 2D Graphics Manual |
| Ombre en sprite teinté | Ombre = sprite tourné, aplati, teinte noire, alpha bas ; les grandes ombres sont recréées, pas stockées | exécution : une image de plus | objets étirés (clôtures) mal rendus (Graveyard Keeper) ; chaque ombre réglée à la main | kit 2D Graphics Manual ; Graveyard Keeper |
| Une seule ombre, teinte du décor | Pillars of Eternity colore l'ombre dynamique à la couleur (souvent bleutée) de l'ombre peinte ; une image basse résolution dit quelle part de soleil reçoit un personnage et pilote l'ombre dynamique pour que les deux ne se cumulent pas | bake : une carte ; exécution : un échantillon | ombre peinte et ombre ajoutée se doublent si rien ne les coordonne | Obsidian Update 79 |
| Couleur ambiante prise au sol | Le personnage prend la couleur échantillonnée sous ses pieds (vert dans la jungle) | exécution : un échantillon par objet ; gratuit au bake pour un objet fixe | *inf.* rien de connu pour un objet fixe | Obsidian Update 79 |
| Étalonnage commun (LUT) | Graveyard Keeper passe la scène dans 10 LUT selon l'heure ; les lumières bleuissent à la tombée de la nuit | une passe plein écran, ou rien si cuit par niveau | *inf.* sprites et sol étalonnés séparément divergent | Graveyard Keeper |
| Décalque au sol qui déborde | 0 A.D. : un décalque est un rectangle texturé qui suit le terrain ; proposé sous les bâtiments, il **dépasse** l'empreinte aplatie pour fondre le bâtiment dans le terrain | une image sous le bâtiment, ou cuit dans le sol | *inf.* invisible si le sprite pose un socle opaque par-dessus (le cas Bati) | forum Wildfire Games |
| Le décor déborde devant la base | Ombre en ellipse au pied, d'un mélange de noir et de couleur de l'herbe, puis des pointes d'herbe le long du pied « puisque l'herbe n'est pas plate » ; ailleurs, objets autorisés à déborder du bord de leur tuile et rivages dentelés pour casser la ligne | quelques petites images en exécution | *inf.* répétition visible ; une touffe qui coupe une forme (vu au niveau 1 sur les bûches) | tutoriel itch.io Zelda ; devlog Overworld |
| Lumière portée par le décor peint | Disco Elysium : rendu neutre repeint + multiplicateur ombre/lumière en alpha + carte de direction de lumière, couleurs soleil/ombre globales par heure | shaders par pixel | hors de portée sans shader en exécution | devblog Disco Elysium |

Bord à alpha qui s'efface : je n'ai pas ouvert de source qui le décrive pour une base de bâtiment. Bati a sa propre
mesure : un fondu long de brun sur l'herbe se lit comme un aérographe gris, d'où un bord court et irrégulier
(`YARD_LAY.paint`, G8L-63, `LIGHT-KNOBS.md`).

Contour : **aucune source trouvée** qui tranche « contour ou pas » pour des bâtiments peints. AoE II DE dit
seulement que la lisibilité compte parce que bâtiments et unités sont petits au zoom normal. Rien à conclure ici.

Lisibilité et tap : aucune source ne traite le bâtiment-trophée tapable. Indirectement, la séparation base/corps
garde le corps comme un objet à part, net, ancré par un pivot au pied (kit) : la base peut se fondre sans toucher
à ce qu'on tape.

## Ce que ça implique pour Bati

Contraintes : pas de repeinte des sources, effets réglables et désactivables, une étape de bake qui traite les
images (`tools/engine/trophy-light.ts`, `tools/engine/generate-skirts.ts`), pas de shader en exécution (l'appli garde
ses vues), mémoire et frame budget serrés, sols cuits par niveau.

Bati a déjà le décalque : la **jupe** (`skirt`), cour peinte (`content/village/paint/yards/quarry.webp`) plus
ombre portée et contact, cuite une fois par bâtiment et posée dans la couche du sol. Il ne manque donc pas de
décalque : c'est le cas que Pillars évite, une ombre peinte et une ombre ajoutée qui ne se parlent pas, ici
parce que le socle opaque recouvre la seule chose qui l'ancre. Bati a aussi déjà le geste du pied assombri :
`WALL_FOOT` / `wallFoot()` pour le rempart.

Recommandation, dans l'ordre :

1. **Faire tomber l'ombre sur le socle, au bake.** Dans la copie cuite du bâtiment (celle que `litImages`
   désigne), multiplier les pixels du socle par l'ombre portée et le contact de sa jupe, à la même pose et à la
   même teinte (`shadow.mul`), plus un pied assombri type `wallFoot` au bas du corps. Coût en exécution : nul.
   Échoue si la pose de la jupe et celle du sprite divergent : l'ombre décroche du socle.
2. **Ronger le bord du socle, au bake.** Sur l'anneau du socle seulement (défini par l'empreinte, pas par la
   silhouette), faire tomber l'alpha sur un bord court et **irrégulier** (bruit, ou la forme de la cour), après
   avoir teinté cet anneau vers la couleur de la cour (couleur prise au sol, comme Pillars). La cour de la jupe
   prend le relais dessous. Coût en exécution : nul. Garder le masque de tap (`content/village/generated/masks/`)
   calculé sur l'alpha **d'avant** le rongement, sinon la zone tapable rétrécit. Échoue si la cour n'a pas la
   teinte du socle : deux bords au lieu d'un.
3. **Le décor devant le socle**, seulement si 1 et 2 ne suffisent pas : deux ou trois touffes par bâtiment sur
   le bord avant du losange, dans la couche décor. Coût : quelques petites images et vues. Échoue en répétition.

Séparer base et corps en deux images reste la technique de référence, mais elle ajoute une image par stade et
par lumière ; 1 et 2 en donnent l'effet visible sans rien ajouter en exécution, donc à essayer d'abord.

Chaque étape est un réglage nommé à côté de `WALL_FOOT` (largeur, force, bruit), avec une valeur neutre qui
rend l'image d'origine, pour pouvoir la couper.

### Premier essai : la carrière

Carrière seule, au plus haut stade, jour et nuit : étape 1 seule, capture en jeu ; puis 1 + 2 avec un rongement
de 4 à 8 dp ; comparer les captures côte à côte sur le téléphone de référence, jamais hors contexte. Passer à 3
seulement si le bord avant du losange se lit encore.

## Limites

- Aucune source primaire de Supercell, Anno, Banished, Northgard, They Are Billions, Kingdom Rush, Townscaper,
  Hades, Frostpunk ou Diablo II trouvée sur ce point ; le « base et haut » vient d'un guide tiers, pas de Supercell.
- Le fil 0 A.D. propose le décalque débordant, il ne confirme pas ce qui a été livré.
- Non lus (403 ou connexion coupée), donc non cités pour un fait : Polycount sur les ombres de Clash,
  gamedev.net sur le rendu des arbres et les transitions herbeuses, InnoGames sur la végétation sous l'empreinte.
- Les coûts sont estimés d'après le code de Bati, pas mesurés.

## Sources

- 2D Graphics Manual, City Building Kit : https://city-building-kit-with-pvp-battles.readme.io/v6.0/docs/2d-graphics-manual
- Update #79: Graphics and Rendering, Pillars of Eternity (Obsidian) : https://eternity.obsidian.net/news/update--79-graphics-and-rendering-
- Graveyard Keeper: how the graphics effects are made (Game Developer) : https://www.gamedeveloper.com/programming/graveyard-keeper-how-the-graphics-effects-are-made
- Shedding light, devblog Disco Elysium : https://discoelysium.com/devblog/2016/02/02/shedding-light
- Terrain decals, forum Wildfire Games (0 A.D.) : https://wildfiregames.com/forum/topic/14530-terrain-decals
- Pixel tutorial: Zelda style mockup part 2, tree (itch.io) : https://itch.io/t/2758406/pixel-tutorial-zelda-style-mockup-part-2-tree
- Tricks for tile-based terrain, devlog Overworld (itch.io) : https://zahni.itch.io/overworld/devlog/809069/tricks-for-tile-based-terrain
- From concept to final polish: the art of The Last Chieftains (Age of Empires) : https://www.ageofempires.com/news/from-concept-to-final-polish-the-art-of-the-last-chieftains/
