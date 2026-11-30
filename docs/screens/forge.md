---
title: Forge
type: screen
route: /forge
status: active
updated: 2026-11-30
related: [boss-editor.md, quests.md, adventures.md, exercises.md, adventure-editor.md, village.md, ../product/glossary.md]
sources: [app/forge.tsx, app/pack-share.tsx, components/quests/PackImport.tsx, components/forge/ForgeButton.tsx, components/quests/QuestFileButtons.tsx, components/chorus/VillagerLine.tsx]
---

# Forge (`/forge`)

## Purpose

Where a hero makes things: quests, adventures, exercises and bosses of their own, and where a file someone
sent comes in. It adds no data. Each row opens the screen the galleries already open, each button
pushes the route they already push.

The page is the inside of the village's Forge building (the one a chest session raises). Its sheet
carries **Enter the forge** and lands here, so the word names one place and not two.

## Getting here

- **Create**, a small outline button with a hammer in the header of the Adventures gallery, the
  Quests gallery and the exercise catalogue. Same word, same place, in all three. It replaced the
  full-width "Write an adventure" row and the two `+` icons, which a hero could not decode or did
  not find. It sits where the `+` sat, so the title is still what gives way at 130 % text. Each
  gallery passes its own section (`/forge?section=quests|adventures|exercises`) and the Forge draws
  that section first, under the smith, the others after it in their usual order. Before, "Create" on
  the exercises landed on the quests (audit 2026-11-20, F4). Drawing it first rather than scrolling
  to it: a scroll would wait on the lists' layout, which arrives after the first frame.
- **Enter the forge** in the village Forge building's sheet, built or not.
- No tab (the bar is full) and nothing on Home.

An empty gallery keeps its own direct create button.

## Layout

The header says where the hero stands. On day one, nothing made, the smith speaks under the title in
his bubble (`VillagerSays`, the bubble the villager lines use, without the cue machinery) with one
fixed line, `forge.smith_greeting`, the one voice on the page. Once the hero has made something, he
is only his face beside the title (`VillagerMedallion`): a fixed line read on every visit was the
largest bright surface of the screen and outweighed what the hero made (design and persona audits of
2026-11-30). The building's 48 dp painting that sat beside the title is gone for the same audits: at
that size it read as a smudge, not as the village's Forge. There is no subtitle. A warm glow from `rawColors.primary` fades from the top
of the page before the lists. The header is sized so **New quest** stays above the fold at 130 %
text on 360x640.

Then one column, never a grid. Each row carries a 40 dp picture before its name, the same one the
pack-share list draws (`rowsOf` in `app/pack-share.tsx`): the quest's cover, the adventure's, the boss's
own photo or its monster, the movement's. A quest with no cover wears the placeholder medallion the
Quests gallery shows: `listQuestTemplates` hands it `assets/placeholder.jpg` and `getQuestAsset` draws
that, here and in pack-share. `getQuestThumb` read it as no cover, and the same quest had a picture in
the gallery and an empty box in the Forge. Each section is its label, "See all" beside it only when
there is more than the three shown, its rows, and its **New …** button. One button on the page is
filled: the first section's, the one the hero came for; the others are outlined. An empty section's
line is smaller than a row's name, so what is missing never outweighs what exists. Sections are 32 dp
apart. In this order, the most frequent first:

1. **Your quests**: the last three the hero wrote, "See all" (the Quests gallery, which already
   leads with the hero's own), and **New quest**.
2. **Your adventures**: the same, with **New adventure** (`adventures.editor_title_new`, a noun like its three neighbours; the gallery keeps its own "Write an adventure").
3. **Your bosses**: the last three, "See all" (`/bosses`), and **New boss** (`/bosses/edit`), the
   [boss editor](boss-editor.md). A boss only exists to end an adventure, so it follows them.
4. **Your exercises**: the same as quests; "See all" opens the catalogue on the hero's own (`?mine=1`).
Then **Exchanges**, one label over the two ways a file travels:

5. **Share my creations** (`forge-share`, only once the hero has made something): opens
   `/pack-share`, the list of everything they made and still use (adventures, quests, bosses,
   exercises), all ticked, with "All" and "None" per section. Share prepares one `.bati.json` file
   (`packToShare`), says in a dialog how many things it holds, how many photos go with it and how
   many stay, then opens the share sheet. What a ticked thing needs comes along unasked. See R131
   to R134 in [data rules](../testing/data-rules.md).
6. **Import a received file**: the one door for a quest, an adventure or a pack. The preview screen
   reads which it is (`/quest-import`). The editors no longer carry an import link. A pack opens on
   a list to tick (`PackImport`): what is new is ticked, what the hero already has is not (ticking
   it replaces theirs), a movement named like one of theirs lands on theirs unless they choose
   "Keep both", and what a ticked adventure or quest brings is ticked and locked. A boss is hidden
   behind "See the boss", in a pack and in the preview of a single adventure alike: the file's
   sender meant it as a surprise, and the hero can still look before filing a stranger's picture.

The page asserts nothing before it has read (the state is `null` until the four lists are in; the
buttons are there, the sentences are not), and a failed read is reported (`reportError("forge.load")`)
and says the generic error line, never "you have not made X". A section with nothing in it says one
line and keeps its button, unless the hero has made nothing at all: then there is no line, the smith is
the one voice. No counter, no XP, no achievement for a first creation.

## Not yet

A mark on an exercise with no image, instruction or main muscle. The smith says one line; a pool
that rotates would need a chorus moment of its own (`constants/villagers.ts`).
