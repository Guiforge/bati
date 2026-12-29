---
title: Adventures
type: system
status: active
updated: 2026-12-21
related: [boss-fights.md, quests.md, session-flow.md, progression.md]
sources: [db/adventures.ts, db/chapters.ts, db/heroAdventures.ts, db/adventures-narrative.ts, "app/(tabs)/adventures/index.tsx", "app/(tabs)/adventures/[id].tsx"]
---

# Adventures (Campaigns)

## Overview

An **Adventure** is a **multi-step campaign** made of several quest sessions chained together with narrative elements. Adventures are the main progression system in Bati.

> In this app: **Adventure = Campaign** (a story-driven sequence of quests)

---

## ✍️ Adventures the hero writes

The hero writes their own from the gallery ("Écrire une aventure"): a cover among the bundled ones, a
name, an introduction, **2 to 8 steps** (any quest, the hero's own first in the picker) each with the
words before it and, optionally, on the way back, and an end: a route, a painted boss (the first two, then the ones the hero has beaten), or a boss the hero made (a creation of its own: see [boss-fights.md](boss-fights.md#the-heros-boss-a-creation-of-its-own)).
Everything is free: no quota, no Bati+ lock, no offer (`db/heroAdventures.ts` is the one writer).

- **A victory on a hero adventure pays only its sessions.** No Triumph XP, no Lair, Arena or Hall level,
  not counted in "bosses vaincus", the Journal or the Chronicle (`DEED_ADVENTURE`), never a standing
  boss; the card still says "finie N fois", and the victory says why once. The farm is closed: writing
  a two-step adventure and finishing it ten times earns nothing a session would not.
- **Editing.** The title, introduction, cover and the words may change at any time. With a playthrough
  under way the steps and the end are frozen until it is finished or left. The monster can be changed
  between two playthroughs and the next fight has the new monster's weakness; a fight kept after a left
  playthrough keeps the pool of the old steps (PARK-1, `ponytail:` in `updateHeroAdventure`).
- **Retiring** is an edit, never a delete: the adventure leaves the gallery, its sessions stay in the
  Journal. It stays listed while a run of it is under way here (retired on another device).
- **A step whose quest is gone** (a content migration removed it, or the hero deleted it) makes the
  adventure unplayable: the page says so and the editor repairs it. A quest an active adventure names
  cannot be deleted; the quest editor says which adventure.
- **Home.** The oath comes before a hero adventure under way; a game adventure under way keeps its
  place before the oath, even when a newer run of the hero's own is active.
- **The gallery.** The newest run takes the big card; every other one keeps its own "Session x of y"
  row: a game adventure and one of the hero's own can both be going.
- **The zone.** A hero quest used as a step that would work the zone being spared wears a line on the
  detail screen. The game's quests substitute their slots and are never flagged.

### Sharing

A hero adventure is sent as a file from the share icon on its page, through the phone's share sheet, and
imported from the new-adventure editor or by tapping the file. A dialog first says how many photos leave
(the file holds the adventure, its quests, the movements the hero made for them and their photos, covers
included, and nothing else: no name, no history) and what stays behind. The receiver sees the adventure and
each step, already on the phone, arriving with it, or unknown to their version and left out. Importing
updates the same adventure if they have it (or keeps both), writes it beside the one in progress if a
playthrough is under way, and never rewrites a quest they already have. Free: no quota, no network.

---

## 🗺️ What is an Adventure?

Think of adventures as storylines in an RPG:

- A series of connected quests (3-8 typically)
- Narrative text between steps
- Progressive difficulty
- Often ends with a Boss fight
- XP, progress, and story payoff upon completion

---

## 📋 Adventure Structure

### Core Properties

| Property | Type | Description |
| -------- | ---- | ----------- |
| `id` | number | Unique identifier |
| `questId` | number | Cover quest (preview image) |
| `enTitle` / `frTitle` | string | Localized title |
| `enDescription` / `frDescription` | string | Localized description |
| `author` | string | Content creator ("Admin" for built-in) |
| `kind` | string | 'route', 'boss', or 'event' |
| `sortOrder` | number | Display order in gallery |
| `isActive` | boolean | Visibility flag |

### Adventure Steps

Each adventure contains ordered steps:

| Property | Type | Description |
| -------- | ---- | ----------- |
| `adventureId` | number | Parent adventure |
| `stepIndex` | number | Order (0-based) |
| `questId` | number | Quest for this step |
| `enNarrative` / `frNarrative` | string | Story text before quest |

---

## 🎮 Adventure Types

### Route Adventures (Standard)

Regular multi-quest campaigns:

- 4-6 quests chained together
- Progressive difficulty
- Thematic connection
- Standard rewards

### Boss Adventures

Campaigns that end with a boss fight:

- Build up to the boss
- Final step is boss encounter
- Special loot on completion
- See [BOSS.md](boss-fights.md) for details

### Programmes (one goal)

A programme is an adventure with one training goal, nearly always with a boss at the end, said in its description: twelve sessions,
about four weeks at three a week. There are eight: **The Highest Branch** (pull-up, migration
`0092`), **The Last Nail** (upper body) and **The Evening Lanterns** (yoga), both in `0094`, two
second chapters (`0097`, see *Chapters* below), and the handstand series, **On Your Hands** and **Head
Down** (`0099`), then **On One Hand** (`0101`), which has no monster.

- **Three quests that come back**, not twelve different ones. The first and the last step are the same
  quest, so what changed between them is the hero.
- **One movement per ladder in each quest.** The slot says "Pull-ups" and `currentRungFor` serves each
  hero their own rung: a table row for a beginner, a pull-up for a hero who owns it. Two slots of one
  ladder in a quest would serve a beginner the same movement twice a round.
- **The same band for the main movement everywhere**, or the target would jump between quests.
- **Never promise a result in weeks.** A hero who meets every target climbs three rungs in a chapter,
  so a beginner ends it hanging from the bar, not doing pull-ups.
- **No session past 25 minutes**, even for a hero who meets every target at `hard`.
- **The monster, when there is one, lives past the eighth step** for a hero who meets every target. Targets grow at each
  session, so pick a weakness the programme does not lead with everywhere.
- **A yoga quest opens on Cat-Cow**: the back moves before a stretch is held. It is the one exception
  to "the hardest movement first" (`content-invariants`).
- **A first Dead Hang is 20 s** at `medium`, not the 30 s of the other holds served in a rep slot
  (`retargetForMovement`, `db/targets.ts`): it carries the whole body.
- **A figure served as its easier rung has a dose of its own** (`EASIER_RUNG_BAND`, `db/targets.ts`): a
  Free Handstand slot asks 5 s, and the wall handstand served in its place asks 20 to 30 s.
- **Straight-arm holds stop climbing at 20 s**, 30 s for the L-Sit and the Planche Lean (`STRAIGHT_ARM_CAP`,
  `db/progress.ts`): elbows and wrists adapt more slowly than muscles.
- **The handstand chapters rest the wrists every third session**: one handstand, then legs and a pull.
  The first upside-down movement asks about health, once a session until the hero continues (`components/session/UpsideDownNotice.tsx`).
- **The Workshop** is one movement for six rounds, short tries with a full rest (*The Clockmaker's
  Workshop*, `0101`): a balance is learned by coming back to it fresh. Ten rounds were written first: a hero
  who holds 45 s would have spent eight minutes upside down. It is a quest like the others, with no
  new kind of session, and it is the one skill quest allowed a single pattern (`content-invariants`): the
  programme alternates it with a day for legs and back.
- **It ends with a word**: the outro of its last step, in every language (`0096`). The victory screen
  shows it full screen, under the last quest's name, before the gains.

`__tests__/programmes.test.ts` plays the twelve sessions for the heroes each programme is for, at three levels.

### Under way, and the others

An adventure under way never hides the rest. It leads the tab under "Under way", every other adventure
stays below it and can be started too, and its page carries "See all adventures" beside "Continue": from
Home the back arrow returns Home, so the page needs its own way to the list.

### Chapters (a series)

A programme can be followed by a **chapter 2** on the same goal, in the same corner of the story, with
a monster of its own: the hero hits the same one at every session of a chapter, so a monster that
came back would last eight weeks.

| Series | Chapter 1 | Chapter 2 | Opened by the journal |
| --- | --- | --- | --- |
| Pull-ups | The Highest Branch, Rootfather | **Above the Branch**, the Grand Duchess | 3 × 20 s of Dead Hang |
| Push-ups | The Last Nail, the Iron Baron | **More Stubborn Than Steel**, Steelhorn | 3 × 8 Push-ups |
| Handstand | On Your Hands, the Gale Wraith | **Head Down**, the Upside-Down Marquis | 3 × 30 s of Wall Handstand |

The handstand has a **chapter 3**, *On One Hand*, opened by 3 × 30 s of Free Handstand. It is a `route`: the hero
is the model of a clockmaker, and nothing is fought.

`SERIES` ([`constants/adventureShelves.ts`](../../constants/adventureShelves.ts)) holds the order and
the threshold, `listChapters()` ([`db/chapters.ts`](../../db/chapters.ts)) reads where each one
stands. The only thing stored is where the hero says they start. A chapter stops waiting as soon as one of these is true:

- the chapter before is finished on this phone;
- the hero said they can already do what opens it ([paths.md](paths.md#tap-the-hardest-thing-you-can-already-do)),
  even with the chapter before under way;
- it has a run of its own, even one left;
- the journal shows the threshold in one session, or one clean session on a rung above, and the
  chapter before is not under way. The threshold falls around its seventh session of twelve, and a
  hero finishes what they started.

**The order is advice, never a lock.** A waiting chapter says "After chapter 1", never shows a
padlock, its page leads there, and "Start anyway" starts it. Every quest serves the hero their own rung, so a
chapter started early is never harder than written. Runs stay on their phone, so a second one opens
a chapter by the journal or by that button.

**A series in the gallery** (redrawn 2026-12-24): each chapter is one row or the big card, never a
card holding the others. Under the big card, the chapter that follows is one line ("Next: …"). Rows
say "Chapter 2 of 2", or "After chapter 1" while waiting, and stay in chapter order. A programme's
big card and page show the monster at the end as its painting's face at the end of the progress
bar, unnamed until the fight (`components/adventures/BossMedallion.tsx`).

Two more rules on top of a programme's: no Table Row in a later chapter (Superman W pulls instead,
decided 2026-12-20), and three rounds everywhere a pull-up is written, since negatives are new to the
elbows. A strong hero with an empty journal is placed by the sessions themselves ("Too easy?", [paths.md](paths.md)):
the trial once planned was dropped.

A seeded adventure or quest is never renamed or deleted: hero adventures and shared files find the
game's quests by title.

### Event Adventures (Seasonal)

Limited-time themed content:

- Holiday themes (Halloween, Christmas)
- Special rewards only during event
- May return annually

---

## 🔄 Adventure Runs

When you start an adventure, the app creates an **Adventure Run** to track progress:

### Run Table

```sql
CREATE TABLE adventure_runs (
  id INTEGER PRIMARY KEY,
  adventureId INTEGER REFERENCES adventures(id),
  status TEXT NOT NULL,        -- 'active' | 'finished' | 'left'
  difficultyOverride TEXT,     -- Pins the campaign. Null in practice since the feedback link
                               -- shipped: each step re-reads the suggestion instead.
  startedAt INTEGER,
  finishedAt INTEGER,
  createdAt INTEGER
);
```

### Run Steps

```sql
CREATE TABLE adventure_run_steps (
  id INTEGER PRIMARY KEY,
  runId INTEGER REFERENCES adventure_runs(id),
  stepIndex INTEGER NOT NULL,
  status TEXT NOT NULL,        -- 'locked' | 'active' | 'completed'
  completedSessionId INTEGER,  -- Link to completed quest
  completedAt INTEGER
);
```

### Status Flow

```text
Step 1: [active]   → Complete quest → [completed]
Step 2: [locked]   → Previous done  → [active] → Complete → [completed]
Step 3: [locked]   → Previous done  → [active] → Complete → [completed]
Step 4: [locked]   → Previous done  → [active] → Complete → [completed]
                                                            ↓
Adventure: [active] ────────────────────────────────► [finished]
              │
              └── "Arrêter ce programme" ──► [left]   (counted nowhere, offered nowhere)
```

---

## �� Database Schema

```sql
-- Adventure campaigns
CREATE TABLE adventures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  questId INTEGER NOT NULL REFERENCES quests(id),  -- Cover quest
  enTitle TEXT NOT NULL DEFAULT '',
  frTitle TEXT NOT NULL DEFAULT '',
  enDescription TEXT NOT NULL DEFAULT '',
  frDescription TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT 'Admin',
  sortOrder INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'route',
  isActive INTEGER NOT NULL DEFAULT 1,
  createdAt INTEGER,
  updatedAt INTEGER
);

-- Steps within adventures
CREATE TABLE adventure_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  adventureId INTEGER NOT NULL REFERENCES adventures(id),
  stepIndex INTEGER NOT NULL,
  questId INTEGER NOT NULL REFERENCES quests(id),
  narrative TEXT NOT NULL DEFAULT '',    -- Legacy (deprecated)
  enNarrative TEXT NOT NULL DEFAULT '',
  frNarrative TEXT NOT NULL DEFAULT '',
  createdAt INTEGER,
  updatedAt INTEGER
);

-- Indexes
CREATE INDEX adventure_steps_adv_idx ON adventure_steps(adventureId);
CREATE UNIQUE INDEX adventure_steps_unique ON adventure_steps(adventureId, stepIndex);
```

---

## 📱 UI Integration

### Adventures Gallery

```text
┌─────────────────────────────────────────────┐
│              🗺️ ADVENTURES                  │
├─────────────────────────────────────────────┤
│                                             │
│  ┌─────────────────────────────────────┐    │
│  │ [🖼️ Cover Image]                    │    │
│  │                                     │    │
│  │ ⚔️ THE WARRIOR'S PATH               │    │
│  │ "Forge your strength through..."    │    │
│  │                                     │    │
│  │ 6 quests • ~2 hours • 👹 Boss       │    │
│  │                                     │    │
│  │ ████░░░░░░ 2/6 completed            │    │
│  └─────────────────────────────────────┘    │
│                                             │
│  ┌─────────────────────────────────────┐    │
│  │ [🖼️ Cover Image]                    │    │
│  │ 🛡️ DEFENDER'S TRIAL                 │    │
│  │ Not started                         │    │
│  └─────────────────────────────────────┘    │
│                                             │
└─────────────────────────────────────────────┘
```

### Adventure Detail Screen

```text
┌─────────────────────────────────────────────┐
│              ← Back                         │
├─────────────────────────────────────────────┤
│                                             │
│           [🖼️ Hero Image]                   │
│                                             │
│         ⚔️ THE WARRIOR'S PATH               │
│                                             │
│   "Journey through the ancient training     │
│    grounds to become a true warrior."       │
│                                             │
├─────────────────────────────────────────────┤
│   PROGRESS: 2/6 steps                       │
│   ████████░░░░░░░░░░░░                      │
│                                             │
├─────────────────────────────────────────────┤
│   STEPS                                     │
│                                             │
│   ✅ 1. The First Trial                     │
│        "Your journey begins..."             │
│                                             │
│   ✅ 2. Strength Training                   │
│        "The master awaits..."               │
│                                             │
│   ▶️ 3. The Mountain Path  ← CURRENT        │
│        "Climb higher, grow stronger..."     │
│                                             │
│   🔒 4. Valley of Shadows                   │
│   🔒 5. The Final Test                      │
│   🔒 6. �� The Iron Golem                   │
│                                             │
├─────────────────────────────────────────────┤
│          [CONTINUE ADVENTURE]               │
└─────────────────────────────────────────────┘
```

### Home: Continue Adventure Card

When an adventure is in progress:

```text
┌─────────────────────────────────────────────┐
│   🗺️ CONTINUE YOUR ADVENTURE               │
│                                             │
│   ⚔️ The Warrior's Path                     │
│   Step 3/6: The Mountain Path               │
│                                             │
│   [Continue →]                              │
└─────────────────────────────────────────────┘
```

---

## 🔧 API Functions

### Fetching Adventures

```typescript
// db/adventures.ts

// Get all active adventures
export async function getAdventures(): Promise<Adventure[]>

// Get adventure with all steps
export async function getAdventureById(id: number): Promise<Adventure | null>

// Get user's active adventure run
export async function getActiveAdventureRun(): Promise<AdventureRun | null>
```

### Managing Runs

```typescript
// Start a new adventure
export async function startAdventure(adventureId: number): Promise<AdventureRun>

// Complete current step
export async function completeAdventureStep(
  runId: number,
  completedSessionId: number
): Promise<void>

// Check if adventure is finished
export async function checkAdventureComplete(runId: number): Promise<boolean>
```

---

## 🎯 Narrative System

### Between Steps

Before each quest, display narrative text:

```text
┌─────────────────────────────────────────────┐
│                                             │
│   [🖼️ Atmospheric Image]                    │
│                                             │
│   STEP 3: THE MOUNTAIN PATH                 │
│                                             │
│   "The path grows steeper. Each step        │
│    higher tests your resolve. But the       │
│    view from the summit awaits those        │
│    who persevere."                          │
│                                             │
│   "Today, you climb."                       │
│                                             │
├─────────────────────────────────────────────┤
│          [BEGIN QUEST]                      │
└─────────────────────────────────────────────┘
```

### After Completion

Story continues after finishing:

```text
┌─────────────────────────────────────────────┐
│                                             │
│           🎆 STEP COMPLETE! 🎆              │
│                                             │
│   "You stand atop the mountain, the         │
│    valley spread before you. But your       │
│    journey is not yet over..."              │
│                                             │
│   NEXT: Valley of Shadows                   │
│                                             │
├─────────────────────────────────────────────┤
│   [Continue]  [Return to Village]           │
└─────────────────────────────────────────────┘
```

---

## 🏆 Rewards

### Per-Step Rewards

Same as quest completion: XP based on duration/difficulty.

### Adventure Completion Bonus

Extra rewards for finishing entire adventure:

- Bonus XP (20% of total)
- A village visual milestone for special adventures

Do not make Gold, shops, resources, or manual building upgrades part of adventure rewards
— see [progression.md](progression.md).

### Boss Completion

See [BOSS.md](boss-fights.md) for boss-specific rewards.

---

## 🎮 Design Philosophy

### Why Adventures?

1. **Structured Progression**: Clear path forward
2. **Story Engagement**: Narrative adds meaning
3. **Commitment**: Multi-session goals
4. **Variety**: Different quests in sequence

### Adventure Design Guidelines

- 4-8 steps is ideal length
- Build difficulty gradually
- Include rest/recovery quests
- End with climactic challenge (boss)
- Narrative should motivate, not distract
