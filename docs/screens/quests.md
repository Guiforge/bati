---
title: Quests Gallery
type: screen
route: /quests
status: active
updated: 2026-12-24
related: [quest-details.md, ../gameplay/quests.md]
sources: [app/(tabs)/quests/index.tsx, components/common/FilterRail.tsx, constants/questFilters.ts]
---

# Quests Gallery (`/quests`)

## Purpose

The Quests gallery is where you **browse workouts**.

A **Quest** is a workout template (one quest = one session when you run it).

## Main features on this page

- **Browse quests**: discover workouts by theme.
- **Find what fits today**: quickly locate a quest that matches your focus.
- **Create** (header, in the place the "+" had): opens the **[Forge](forge.md)**, where "New quest" and the file import live.
- **Filters** (conceptually): narrow down quests based on what you want to train or what equipment you have.

## Visual rules

- **Two tiles a row** (`galleryColumns`): one when the screen or the font size leaves no room for two
  (320 dp at 130 %, any screen at 200 %). No border, side bar or coloured outline.
- A tile says: painting, title, clock and length, type and muscles, the kit if any, three movement
  thumbnails and "+N". No XP and no level: both wait on the quest's page. The favourite star is bone,
  not gold: a pin is chosen, not earned.
- The movements are the ones this hero will run (their rung, their swaps: `previewQuests`), so a
  beginner sees table rows and not the pull-ups the quest is written with. The kit, and the Equipment
  filter, read the same movements. A quest of one movement keeps its story.
- The header count/filter area should stay lightweight so the quest cards remain the focus.
- **Filters are two lines, never three, and never shift sideways.** Line one is a pill per
  dimension (Duration · Level · Type · Muscles · Equipment) whose label never changes. Line two has one
  job at a time: the open dimension's options in a wrap, or — nothing open — the applied filters
  as removable chips plus "Clear". No filters, no second line. Duration is single-select and
  folds on pick. This replaced one horizontal strip of ~22 chips, where the hero saw three and
  could not know the other dimensions existed.
- **Muscles filter on the card's focus line, equipment on what the hero has.** A muscle chip
  matches the quests whose ranked focus (`trainingFocus`, the same list the card prints) names
  it — not every quest with one exercise that brushes it, which matched 28 of 34 seed quests
  for "back". An equipment chip means "I have this": every exercise must be doable with the
  selection, bodyweight always is, so "No equipment" is the 27 pure-bodyweight quests, not the
  33 that contain one bodyweight move.
- **Type is one per quest**, and hypertrophy is shown and filtered as Strength (`questType`).
- **The Level filter** (`questTrainingLevel`) is who the quest is written for, not the difficulty
  the hero sets on the quest screen.
- **Styles sit in the Type pill**, after the types, and the two are one dimension: Strength and Yoga
  together show both.
- **Style matches on one exercise.** A quest comes out for every style among its exercises, so a
  mixed quest answers to each. With a style on, the quests with the most exercises of it come first,
  under the pinned ones, and the quests the app would not suggest to this hero (`getEligibleQuestIds`:
  too hard, gear they lack) after the others (`rankQuests`). A type asked for puts the quests that
  suit the hero first the same way. Only Calisthenics and Yoga are offered
  (`QUEST_STYLES`), the two that raise a building: Strength and Cardio are also names of a type,
  and "Outside" asks for the outings. See [Style and type](../gameplay/quests.md#style-and-type).
- **The village opens this screen already filtered**: `?muscle=`, `?style=` or `?outside=1`, from
  `questLink` in `components/village/rows.ts`. A link replaces whatever filters were on, an unknown
  value is ignored, and the screen clears the params once applied so the same link works twice. The list
  reopens at its top.

## Typical user actions

- Scroll through quests.
- Pick a quest that matches the day’s goal (quick / standard / harder).
- Tap into a quest to see full details.

## What happens next

Selecting a quest takes you to **[Quest Details](quest-details.md)** to review and start.

## Quest editor (`/quests/edit`, `?id=` to edit, and `/quest-new`)

`QuestEditor` (`app/(tabs)/quests/edit.tsx`) is one screen by two doors. The tab door is the Forge's
and the gallery's; `/quest-new` (`app/quest-new.tsx`) is the adventure editor's "New quest" row. The
second passes `returnOnSave`: it creates only (`id` is ignored), goes back after saving instead of
opening the quest, and arms no tab-leave guard, so the adventure draft underneath keeps its own.

The movement picker has a "New exercise" row in its `header` slot, from this editor only (the quest
detail and the session swap do not pass one). It closes the sheet and opens `/exercises/new`, a root
route. On return the editor reloads the exercises, touching nothing else of the form, and adds the
movement only if exactly one live exercise of the hero's is new.

The order is set in its own mode. From two movements on, "Reorder" sits beside the "Exercises" heading
(`quest-reorder`); it folds every card to one line, `n. Name` with up and down 18 dp apart (their 8 dp hitSlops never meet), and no
remove, no reps or seconds, no target: nothing a slip can lose. "Done" brings the cards back. Each move
is said aloud (`quests.editor_moved`, "Push-ups, position 3 of 4"), since focus stays on a button that
now names another movement. The first version put up, down and remove on a row under every card: 57 dp
a card, and remove 3 dp from down with their touch areas overlapping (design audit of 2026-11-30). A
card in the normal view keeps one remove beside its name, labelled with its number.

The order on screen is the session's order: `setQuestExercises` writes `sortOrder` from the array, so a
move needs no migration. Saving already rebuilds the `quest_exercises` rows and resets the quest's
overrides to its level, so a reordered quest cannot carry a swap onto the wrong slot.

Deleting a quest is a red "Delete this quest" link at the end of the form (`quest-delete`), as in the
boss editor; the header no longer holds a bin beside the title. All four editors (movement, quest,
adventure, boss) say the same `common.save` on their save button.

## Receiving a file (`/quest-import`)

One screen for both kinds of file (`app/quest-import.tsx`). It reads the file once and looks at `kind`: a
quest file shows the quest preview (rename, tick the movements, update or keep both), an adventure file
shows `AdventureImport` (cover, text, end, each step as already here, arriving with it or unknown to this
version, update or keep both, and a forced copy while a run of it is under way). The header names what
was received, never the door that opened it; before the kind is known it reads "File received". The kind
also decides where a success lands: `/quests/{id}` or `/adventures/{id}`. Both editors offer the same
picker button.

Two things are said before the hero accepts, both read by `arrivals()` (`src/questFile.ts`) from the same
catalogue the import writes into:

- **What arrives** (adventure files, `ImportArrives`): a card with the counts of quests, exercises and
  photos the file adds to this phone (`quests.import_arrives_*`). A row at zero is left out, and the card
  is gone when everything is already here. An exercise counts once however many quests name it, and one
  the hero already has by uuid is not an arrival. A new adventure's own photo counts among the photos, as
  the sender's share dialog counts it.
- **A same-name exercise** (both kinds, `ImportClashes`): "You already have an exercise named X: both will
  stay." Identity is the uuid, never the name (a hero may name two exercises alike, 0036), so the file's
  exercise arrives as a second row beside the hero's own. The match ignores case and surrounding spaces
  and looks only at the hero's own exercises, never the seeded ones. Neutral, not a warning. In a quest
  file, an exercise the hero unticks does not arrive, so its line goes with it.
- **A name the game already uses** (both kinds, `ImportClashes`): an arriving exercise named like a game
  exercise, or a quest titled like a game quest, says so ("... The one in this file stays separate.",
  `quests.import_game_name`, `quests.import_game_quest`). The import finds a hero exercise by uuid only
  and the hero and game names are separate populations ([exercise ownership](../architecture/exercise-ownership.md)),
  so the two never merge. English names, case-insensitive; a name that is also a hero clash gets the
  clash line alone.

A quest file carrying the uuid of a quest whose session is under way (warm-up to paused, the same live
test as starting a session) is forced to a copy: the update and keep-both choices give way to one line,
`quests.import_running`, as an adventure under way does. The test is read again at the tap. Only this
door is guarded: the quest editor and the sync merge can rewrite the quest mid-session, harmlessly,
because the session keeps its own copy.

The adventure preview reads in the order of the decision: cover and title, the "already here" notice
(update or keep both), **What arrives**, the same-name exercise line, the steps, then the boss (its name,
picture, and its lines behind a fold, "What it will say (5)", closed: every moment is readable, the
closing line is not thrown at the hero). See [boss fights](../gameplay/boss-fights.md).
