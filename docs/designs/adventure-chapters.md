---
title: Les chapitres d'aventure (Traction 2 et Pompes 2)
type: design
status: active
updated: 2026-12-21
related: [../gameplay/adventures.md, ../gameplay/paths.md, ../gameplay/progression.md, ../content/workout-best-practices.md, ../raw/bodyweight-app-research.md]
---

# Les chapitres d'aventure

Version 4, après deux tours d'audit (coach sportif et joueurs, relecteurs neufs au second). Validé par
Guillaume le 20/12/2026 et codé dans `0097`, sauf l'épreuve. Ce qui est dans l'app fait foi dans
[adventures.md](../gameplay/adventures.md) § Chapters, cette page garde les raisons.

## L'idée

Une aventure est seule, ou elle est un **chapitre** d'une série sur un thème. Le chapitre 2 vient après
le chapitre 1. Il s'ouvre de trois façons, une seule suffit :

1. **Déjà acquis** : le journal montre une fois le seuil. Ouvert sans rien faire.
2. **Le chapitre d'avant est fini** sur ce téléphone.
3. **Il a déjà une partie**, même laissée.

L'épreuve prévue d'abord est abandonnée (voir plus bas).

Un lien discret, « Commencer quand même », reste toujours là, comme pour le matériel manquant
(`adventures.kit_confirm`). L'ordre est donc un conseil, pas un verrou : chaque quête sert déjà au héros
son propre échelon, jamais plus dur que ce qui est écrit. Cela garde la règle « Nothing is locked »
(`paths.md`).

Un chapitre commencé ne se referme jamais : toute partie du chapitre 2, même laissée, suffit à l'ouvrir.

Tant que le chapitre 1 est en cours, l'app n'annonce pas le 2 : les deux seuils tombent à sa 7e séance
sur 12, et il faut finir ce qu'on a commencé. Il reste une simple ligne.

## Où on en est

| Série | Chapitre 1 (publié) | Un nouveau héros qui réussit tout finit à |
| --- | --- | --- |
| Traction | La Plus Haute Branche, 12 séances | traction scapulaire, 6 répétitions |
| Pompes | Le Dernier Clou, 12 séances | pompes, 11 répétitions |

## Les objectifs

- **Traction 2, « Au-dessus de la branche »** : de la barre à la traction complète, puis en
  enchaîner plusieurs. « Enchaîne les tractions » (le chapitre 1 dit déjà « Vise ta première
  traction »).
- **Pompes 2, « Plus têtu que lui »** : des pompes plus solides, puis plus dures (diamant, piquée).
  « Vise 3 × 12 pompes diamant » : c'est là qu'arrive le héros régulier, et c'est la porte de l'archer
  (recherche §4).

Pas d'archer dans Pompes 2 : c'est pour un chapitre 3. Aucun texte ne promet un résultat ni une date.

## Le seuil et l'épreuve

Un seul seuil par série, vu une fois au journal : **3 × 20 s de suspension à la barre** pour Traction 2,
**3 × 8 pompes** pour Pompes 2. Sur un échelon plus haut, une séance réussie suffit (`ladderPosition`).

L'épreuve demande le même seuil, en 3 séries, sans maximum, avec « Arrête-toi avant de lâcher ». Pas
réussie, elle ne coûte rien : « Séance enregistrée. Repose-toi un jour, l'épreuve t'attend. »

**Abandonnée le 21/12/2026.** Le moteur ne savait pas la jouer, et il aurait fallu quatre exceptions :

1. servir le mouvement et le nombre écrits (`getQuestById` sert l'échelon du héros, au nombre du niveau) ;
2. la rendre neutre si elle est ratée (`ladderNeutralSets` ne neutralise qu'un objectif baissé ou un
   mouvement laissé) ;
3. garder ses 3 séries pendant une semaine légère (`lightenRounds` en enlève une) ;
4. la cacher de la galerie, de la forge et du partage (`listQuestTemplates` n'a pas de drapeau).

Son seul apport était de placer d'un coup un sportif déjà fort dont le journal est vide. Deux audits
(coach, personas) ont préféré **« Trop facile ? »** en séance ([paths.md](../gameplay/paths.md)
§ « Too easy? ») : après une première série avec des répétitions en trop, la séance propose l'échelon
juste au-dessus. Cela marche pour toutes les voies, pas seulement pour deux, sans quête cachée ni
exception. Et une séance propre un échelon plus haut ouvre déjà le chapitre 2.

Un test de max a aussi été écarté : la recherche dose en répétitions en réserve, jamais à l'échec
(`bodyweight-app-research.md` §4), et un max le premier jour se paie en courbatures et en tendons.

## Les séances

Trois quêtes qui reviennent, trois séances par semaine, quatre semaines environ. Ordre : quêtes 1, 2, 3
trois fois, puis quête 1, La Veille du Porteur (légère), quête 1. La première quête revient donc à la
fin, pour que le héros voie le chemin. Une phrase conseille un jour de repos entre deux séances.

**Traction 2** (barre de traction)

| Quête | Contenu | Tours | Repos |
| --- | --- | --- | --- |
| 1. La Cime | Tractions 4-6, Pompes 8-12, Soulevé de terre à une jambe 8-10 | 3 | 90 s |
| 2. Le Puits profond | Tractions 4-6, Fente 10-12, Hollow body 20-30 s | 3 | 75 s |
| 3. La Charpente | Tractions 4-6, Pompe piquée 6-10, Superman 20-30 s | 3 | 75 s |

**Pompes 2** (sans matériel)

| Quête | Contenu | Tours | Repos |
| --- | --- | --- | --- |
| 1. La Grille | Pompe diamant 6-10, Squat 12-15, Superman en W 10-12 | 3 | 75 s |
| 2. La Cheminée | Pompe piquée 6-10, Soulevé de terre à une jambe 8-10, Superman 20-30 s | 3 | 75 s |
| 3. Le Marteau | Pompes 10-15, Hollow body 20-30 s, Superman en W 10-12 | 4 | 75 s |

Traction 2 reste à 3 tours partout : les tractions négatives sont nouvelles pour les coudes.

La Charpente finit par un superman tenu et non en W : trois exercices à répétitions courtes promettaient plus
d'XP qu'un héros rapide n'en recevait (`xp-honest-pay.test.ts`).

Pas de rowing sous la table dans Pompes 2 (choix de Guillaume, 20/12/2026). Le superman en W est le seul
autre tirage sans matériel du catalogue : il travaille le haut du dos, mais pas les bras.

Mot de fin des deux chapitres : « Tu es plus fort qu'au premier jour. Tu peux refaire ce chapitre : il
repart de ton niveau. »

## Entre deux chapitres

La fin du chapitre 1 montre les gains, comme aujourd'hui, puis une ligne : « La suite est ouverte : Plus
têtu que lui. Tu peux y aller, ou souffler une semaine d'abord. » C'est une phrase,
sans bouton : la semaine légère gèle les échelons pendant 7 jours. Rien ne démarre tout seul, aucune notification.

## À l'écran

- **Galerie** : le chapitre 2 pas encore ouvert est une ligne sous l'affiche du chapitre 1. Ouvert, il a
  son affiche, avec « Chapitre 2 » devant son nom. S'il y a plus de chapitres, on ne montre que le
  prochain.

  > Vise 3 × 12 pompes diamant
  > Chapitre 2 · Plus têtu que lui
  > Vient après : Le Dernier Clou

- **Page du chapitre pas encore ouvert** : une phrase, un bouton, un lien.

  > Ce chapitre vient après Le Dernier Clou.

  Bouton « Voir le chapitre 1 », et « Commencer quand même » dessous. Si
  la barre manque aussi, une seule question pour les deux. Ni cadenas ni « Verrouillé ». Dessous :
  « Déjà à l'aise ? Commence quand même : si une série est trop facile, la séance te propose de monter
  d'un cran. »

- **Ouvert par le journal** : « Ouvert : d'après ton journal, tu as déjà le niveau. » (une séance sur un
  échelon plus haut suffit, donc la phrase ne cite pas de nombre)

## L'histoire et le monstre

Une série garde un monde, chaque chapitre a son propre monstre : le héros frappe le même à chaque séance,
environ 4 semaines, donc le reprendre au chapitre 2 ferait 8 semaines. La forme légendaire reste celle des
revanches. Choisis sur croquis :

- **Traction, le grand arbre** : le Père des Racines en bas, puis **la Grande-Duchesse**, une chouette
  grand-duc au sommet. Elle réclame la barre de traction comme perchoir. Retenue par Guillaume
  (20/12/2026).
- **Pompes, le métal et les têtus** : le Baron de Fer, puis **Tête-d'Acier**, un bélier géant aux cornes
  d'acier. Il pousse, tu pousses. Retenu le 20/12/2026, avec le titre de chapitre « Plus têtu que lui ».

Écartée : la porte vivante, l'image ne se comprend pas. Gardées pour plus tard : la chauve-souris et le
scarabée.

Chacun demande 4 peintures (normale, blessée, vaincue, légendaire), un bloc `bosses` en 6 langues, et une
vérification de l'Antre du dragon, dont le dernier rang demande 6 boss.

## Ce qui ne change pas

- Les aventures publiées restent ouvertes. Qui a déjà fini un chapitre 1 a le 2 dès la mise à jour.
- Les parties d'aventure ne passent pas d'un appareil à l'autre. Sur le 2e téléphone, le seuil au
  journal ou « Commencer quand même » ouvrent le chapitre.
- Un chapitre 1 laissé en route n'ouvre pas la porte 2, mais ses séances comptent pour le seuil.
- Les aventures écrites par un héros et les fichiers partagés n'ont pas de chapitres.

## La règle des échelons (PR à part, avant les chapitres)

Aujourd'hui, un échelon est acquis après 3 séances réussies **d'affilée**. Proposé : **3 réussites sur les
5 dernières séances** de ce mouvement.

- Qui réussit tout monte exactement comme aujourd'hui : rien ne s'accélère pour les tendons.
- Qui rate une séance sur trois monte enfin.
- Qui rate deux séances sur trois reste où il est, et c'est juste.
- La séance de reprise après 14 jours d'arrêt ne devrait pas compter (pas encore simulé).

Un échelon acquis le reste. Cela touche toute l'app, chapitres 1 compris : des héros gagneront un échelon
à la mise à jour.

## Ce que le moteur donne vraiment

Chapitres 1 et 2 enchaînés, joués par le vrai code de l'app. Ce sont les nombres **demandés** à la dernière
séance, pas une promesse. Aucune séance ne dépasse 25 min, même en difficile.

| Héros | Traction 2 | Pompes 2 |
| --- | --- | --- |
| Nouveau, réussit tout | Tractions 3 × 8 | Diamant 3 × 12 |
| Entre avec le seuil seulement | Traction supination 3 × 7 | Diamant 3 × 11 |
| 2 séances par semaine, 3 semaines d'arrêt | Tractions 3 × 8 | Diamant 3 × 9 |
| Rate 1 séance sur 3, règle d'aujourd'hui | Rowing sous la table 3 × 19 | Pompe au mur 3 × 20 |
| Rate 1 séance sur 3, règle « 3 sur 5 » | Traction négative 3 × 7 | Diamant 3 × 11 |
| Rate au hasard, règle d'aujourd'hui | Traction scapulaire 3 × 6 | Diamant 3 × 9 |
| Rate au hasard, règle « 3 sur 5 » | Traction supination 3 × 5 | Diamant 3 × 11 |

## L'ordre de construction

1. PR à part : la règle des échelons.
2. Migration de contenu, sans nouvelle colonne : 6 quêtes, 2 aventures, 24 étapes, 6 langues.
3. `constants/adventureShelves.ts` : les deux programmes, et une table `SERIES` (chapitre d'avant,
   mouvement, seuil).
4. Une fonction de lecture « ouvert ? », rien de stocké.
5. Galerie, page et fin du chapitre 1.
6. 2 affiches et 6 couvertures.
7. ~~Second lot : l'épreuve.~~ Remplacée par « Trop facile ? ».

## Tranché le 20/12/2026

1. Conseil avec « Commencer quand même », pas de verrou.
2. L'épreuve vient dans un second lot. Puis, le 21/12/2026 : pas d'épreuve, « Trop facile ? » à la place.
