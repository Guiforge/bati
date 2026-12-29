---
title: Adventures Gallery
type: screen
route: /adventures
status: active
updated: 2026-12-24
related: [adventure-details.md, ../gameplay/adventures.md]
sources: [constants/adventureShelves.ts, app/(tabs)/adventures/index.tsx, app/(tabs)/adventures/edit.tsx]
---

# Adventures Gallery (`/adventures`)

## Purpose

Adventures are **story campaigns**: a sequence of quests chained together with narrative.

The Adventures gallery is where you browse and choose a campaign to follow over multiple sessions.

## Main features on this page

- **One big card**: the run under way (the newest), else, for a new hero (nothing under way, nothing
  finished, fewer than 3 sessions in the journal), a programme to begin with, one that needs no kit. It says "Session 5" "of 12", a
  continuous bar with the boss's face at its end, and one button, "Continue · ≈ 16 min", which opens
  the session itself (the same door as the page's button, `useStartAdventure`). Today's session done:
  "5 of 12 sessions done", the same line as the page, and an outline button naming the next one.
- **For a new hero that card is small** (painting, goal, weeks, button), so the goals show on the first
  screen.
- **"Pick your goal"** (decided 2026-12-28): one poster per theme (push-ups, yoga, handstand, pull-ups), two
  to a row, with the painting of its last chapter, the number of chapters and the weeks added up. What
  needs a bar comes last. A poster opens `/adventures/series`, which shows the chapters in order, each
  with its goal and its boss; none is locked or greyed. A theme with one chapter opens its page directly.
  A goal with milestones ([`constants/goals.ts`](../../constants/goals.ts), the handstand today) opens
  `GoalView` instead, one question at a time (2026-12-29: a hero who had answered landed on a session of one
  movement, with no idea a programme had been picked):
  1. **"Tap the hardest thing you can already do"**, once, and never when the journal already answers.
     "See the path" under it opens the tree of these movements. The gallery itself does not show the paths
     (decided 2026-12-29): it asks one thing, which programme.
  2. **The offer**: the programme and its description (the advice to a beginner, the room it takes), where the hero is and the next goal (`goalAim`), and the turn its
     sessions take, by what each is for (`GOAL_SESSIONS`), never by movement. "I accept" starts the run
     (`useStartAdventure().accept`) and opens the programme's own page, the road of its sessions. The
     run is what says it was accepted: from then on the poster opens that page too, which carries
     "Change my starting point". A screen in between, with the session of the day, was tried the same
     day and lost the hero. A programme accepted but never walked does not hold them: a new starting
     point may pick another. The poster of such a goal counts steps, not chapters.
  3. **What keeps a hero on it** (`RhythmLines`, on every programme under way): one line to the reminder
     (which days), one to the oath (how many a week, which is what the flame asks for). Unset, each opens
     a sheet and comes back to the page; set, it shows what is really in force and opens its own screen.
     The oath offered follows the days but stays within `WEEKLY_TARGETS`: seven days of reminders must
     never swear seven sessions. Neither belongs to the programme, so neither stops with it, and no
     session carries a date.
  Two rows, then numbered steps in the list, were tried first: heroes did not see how chapters worked.
- **Every other adventure is a row**, once: painting, goal, kit, the number of sessions. Other runs come before
  the posters; the short ones, the hero's own and the finished ones after. The rules are pure,
  in `components/adventures/galleryRules.ts`.
- **The goal leads**: every adventure of the game names what it is for ("Vise ta première traction"),
  from `ADVENTURE_GOALS`; its story's name is on its page. A line says what the hero works towards,
  never a result.
- **Words on the painting** only for the covers with a calm top-left corner (`COVERS.onArt`), on a
  screen 360 dp wide or more below a 120 % font; otherwise under it. Crops are focal points in
  `constants/adventureShelves.ts`, never new files.
- **Filter by goal** (strength, full body, cardio, yoga), one at a time, or **Finished** (shown once
  something is finished, and then alone). A goal never hides what is under way; a hero's own
  adventures show only under "All", since the app cannot tell their goal.
- **Your adventures**: the ones the hero wrote sit under their own header, newest first, each marked
  "Écrite par toi". Writing one starts from the header's **Create**, which opens the **[Forge](forge.md)**; the gallery no longer opens on a write button above the game's posters (an empty gallery keeps its direct one). A hero adventure whose first step lost its quest stays
  and says so. One retired on another device stays while a run of it is under way here. Every adventure
  under way sorts first.

## Visual rules

- The screen and its page say "programme" for every adventure. A road not begun says "≈ 4" big with
  "weeks" beside it. A row stacks its session count under 360 dp or from a 120 % font.
  Under 340 dp of font-scaled width, "Create" is its hammer alone (`compactCreate`).
- No card has a border, side bar or coloured outline. Gold only for what is earned (the bar, stars).
- The title and the card's button are the loudest elements.

## Typical user actions

- Pick a new adventure.
- Write one: **Create** opens the **[Forge](forge.md)**, whose "Write an adventure" opens **[the editor](adventure-editor.md)**.
- Return to an in-progress adventure.

## What happens next

Selecting an adventure opens **[Adventure Details](adventure-details.md)**.
