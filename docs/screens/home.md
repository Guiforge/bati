---
title: Home
type: screen
route: /
status: active
updated: 2026-12-30
related: [onboarding.md, village.md, quests.md, adventures.md, journal.md, ../gameplay/coach-planning.md]
sources:
  [
    app/(tabs)/index.tsx,
    app/(tabs)/_layout.tsx,
    components/village/VillageScene.tsx,
    components/home/VillageHud.tsx,
    components/home/HomeDock.tsx,
    components/home/SessionShelf.tsx,
    components/home/QuickActions.tsx,
    components/home/RestNote.tsx,
    components/home/useSmartAction.ts,
    components/home/useStartQuest.ts,
    db/homeShelf.ts,
    hooks/useReloadOnChange.ts,
    db/changeVersion.ts,
  ]
---

# Home (`/`)

## Purpose

**The village is the home.** The app opens on the map the hero's training built, and the ways to
train lie at its foot. User tests in December 2026 showed newcomers lost on the page before this
one: a wall of text, one quest, one big button, quests and adventures side by side in the tab bar.
Home now says one thing (this is your village) and offers one gesture (pick a session).

**Home carries the action, the Journal carries the explanations.**

## The three tabs

| Tab | Route | What it holds |
| --- | --- | --- |
| Train | `/adventures`, `/quests` | Both galleries, behind one switch at their head (`TrainSwitch`: Programmes, "Vers un but"; Sessions, "À l'unité"). It opens on the programmes, which carry a goal |
| **Village**, in the middle | `/` | This page |
| Journal | `/journal` | What was done |

`/quests` has no button of its own (`href: null`); Train stays lit on it. Back from any tab
returns to the village (`backBehavior="initialRoute"`).

## Layout

| Block | Component | Answers |
| --- | --- | --- |
| Status strip, over the map | `VillageHud` | avatar → settings; village name, level and XP bar → the village's drawer; the flame, only when lit, says what it is when touched; the crest |
| The map | `VillageScene` | what my training built; a tap on a building opens its panel |
| Notice | `NoticeSlot` | *conditional*: one at a time, the first of `NOTICE_ORDER` |
| Rest note | `RestNote` | *conditional*: one quiet line, never a gate |
| Sessions | `SessionShelf` | what I can do now: a recommended card, then others to swipe to |
| Outings | `QuickActions` | walk, run, ride, each with its goal |

The last four are the **dock** (`HomeDock`). It steps aside while a building's panel or a growth is
the subject, and while the hero pinches in to look at the village (`onWalk`): only the status strip
stays then, with one round button (`DockReturn`) that brings the opening view and the dock back. It
stays mounted, so it comes back where it was. On a phone in landscape it keeps the sessions, and the
card of an interrupted one. Over the victory screen ("See your village") it is not shown: a session
started there would take the victory's place. While that
second village is up, the home under it takes its own map down (`stores/pushedVillage.ts`) and draws
it again when the hero is back on it: one map in memory at a time. Before the first session the strip shows the name alone.

## The shelf

- **The first card is the recommendation**, and the only filled button of the page. Which one is
  decided by [the waterfall](../gameplay/coach-planning.md): the adventure under way, the oath, a
  lagging muscle, or the first quest on day one.
- **The next ones are other sessions** (`homeShelf`): up to two for the hero's oath when it is on a
  movement (any rung of its ladder), the last one done, a favourite, then one per type of training the
  hero can do, never the recommended one twice. A big step up waits behind the rest, and equals take
  turns by the day, so a session left aside does not stand there for ever.
- **A card names the building it raises most** (`mainBuilding`), by the muscle tags the levels are
  counted on: the rule of the game, said where it applies. A recommendation gives its reason instead.
- **A tap on a card opens its page; the round button starts it.** A quest that reads the position
  opens its page either way: the location notice lives there.
- **Once a session is done today** the first card says so and recommends nothing.
- **The last two cards are doors**: all the sessions, and following a programme, once a first
  session exists. A programme is not offered to someone who has done nothing yet.

## Outings

One tap starts a way out at `medium`, with the goal written on its tile. The tile's right-hand
cell, or a long press, opens `OutingGoalSheet`, which saves through `withOutingGoal`, the writer the quest screen
uses too. The sheet says what a goal does before it is set: the phone buzzes and the outing goes on.

## Coming back to Home

Every block reads on focus, and only when something changed: each one goes through
`useReloadOnChange`, which compares `getChangeVersion()` (SQLite's `total_changes()` and the day)
with the version its last successful read saw. A return from Quests with nothing written costs one
query instead of 51 (perf audit, 2026-09-15). A session saved, an oath sworn, a quest configured, a
goal set, an adventure step, the language, or midnight each move it, so no block can stay stale
after an action taken on another screen. A failed read is retried on the next focus. The village
itself follows the same rule (`VillageScene`): its reads walk the whole journal.

The outing tiles price their goal off the cached template and the saved config
(`previewOutingGoal`), not off `loadConfiguredQuest`, which reads the movement's whole history.
`__tests__/db-change-version.test.ts` holds both: Home's reads do not move the version, and the
chip says the goal the tap runs.

## Visual rules

- One filled button on the screen: the recommended card's. A session's other cards are outlined.
- Gold is for what progresses (XP bar, flame). Advice is grey.
- The dock reserves its height, so the map never jumps as data lands. Skeletons, never spinners.
- A card holds a title and two short lines. What needs a sentence goes on the quest's page.
- The Village button always brings the map back to the village, wherever a drag had left it.
- No swipe between tabs: a horizontal drag moves the map, and it moves the shelf.

## What success looks like

Someone who has never seen the app can say, on this page, whose village it is, what makes it grow,
and where to press.

## History

- **2026-12-23**: the village becomes the home. The old page's scene, its kickers, its day label,
  the "Tonight: at least N" line and the replay tile are gone; the oath strip lives at the head of
  the village's drawer and in the Journal. The `/village` route is gone, `bati://village` opens `/`.
- **2026-09-15**: Home re-reads only when the database or the day changed (`useReloadOnChange`),
  and the way-out tiles no longer load their quest to show a goal. `status` is read at the tap,
  not subscribed to, so Home no longer re-renders twice a set under a running session.
- **2026-09-11**: redesign from the "Bati Home Redesign" design, direction 2d. One 52 dp strip
  absorbs the header and the village (a crest and its tier); the village band and the lifetime
  stats line are gone, the stats being the Journal's. The scene is full bleed. Start starts the
  quest again, with Details beside it. The oath card became a strip at the foot of the scene. The
  "Head out" band became Quick actions: the goal on the tile, a sheet to change it, and a Replay
  tile. The "Set up" toggle is gone.
- **2026-07-31**: the oath now drives the stage ahead of the weak-area rule; the button starts the
  session instead of pushing a second screen with a synonymous button; the scene shows the quest;
  the recovery banner and the rest suggestion were mounted for the first time.
- Earlier revisions of this page described a floating navbar, a "Coach card" and a resource strip.
  None of them exist.
