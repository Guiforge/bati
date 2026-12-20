---
title: Adventures Gallery
type: screen
route: /adventures
status: active
updated: 2026-12-19
related: [adventure-details.md, ../gameplay/adventures.md]
sources: [constants/adventureShelves.ts, app/(tabs)/adventures/index.tsx, app/(tabs)/adventures/edit.tsx]
---

# Adventures Gallery (`/adventures`)

## Purpose

Adventures are **story campaigns**: a sequence of quests chained together with narrative.

The Adventures gallery is where you browse and choose a campaign to follow over multiple sessions.

## Main features on this page

- **Choose a goal first**: under way on top, then the **programmes** (twelve sessions for one goal) as
  posters, then one quiet line naming the goals to come, then the **short adventures** as rows, then the
  hero's own, then **Past adventures** as rows, with their stars and their rematch. Nothing is folded or
  hidden: an adventure of the game that is not listed as a programme is a short one. The programmes and the
  goals to come are in `constants/adventureShelves.ts`; a goal leaves that line when its programme ships.
- **The goal leads, the story follows**: every adventure of the game names what it is for
  ("Vise ta première traction") on the art, with the story's name under it. The lines and the filter
  each one answers are `ADVENTURE_GOALS`. A line says what the hero works towards, never a result.
- **The art shows the exercise**: on a programme's poster a hero does it inside the story's scene (a
  push-up in front of the forge, a pull-up on the apple branch, a yoga pose between the lanterns). An
  empty scene told nobody what the adventure trains.
- **The goal follows the hero**: the same line leads on Home, on the adventure's page under way and on
  the quest screen a session opens ("Session 5 of 12", the goal under it, `getRunStepPlace`).
- **Filter by goal** (strength, full body, cardio, yoga), one at a time. What is under way always
  stays; a hero's own adventures show only under "All", since the app cannot tell their goal.
- **Kit**: the card's last line ends with the equipment the steps ask for, nothing when the body is enough.
- **Recognize the type**:
  - standard adventure (route)
  - boss adventure (finale vibe)
  - event adventure (seasonal)
- **Get a quick preview**: what kind of journey it is and roughly what it involves.
- **Your adventures**: the ones the hero wrote sit under their own header, newest first, each marked
  "Écrite par toi". Writing one starts from the header's **Create**, which opens the **[Forge](forge.md)**; the gallery no longer opens on a write button above the game's posters (an empty gallery keeps its direct one). A hero adventure whose first step lost its quest stays, with no duration or XP,
  and says so. One retired on another device stays while a run of it is under way here. Every adventure
  under way sorts first.

## Visual rules

- The title and next action should be the loudest elements.
- Gallery cards should use subtle tokenized borders, not thick frames.
- Story text should be separated from utility chips so the page scans quickly.

## Typical user actions

- Pick a new adventure.
- Write one: **Create** opens the **[Forge](forge.md)**, whose "Write an adventure" opens **[the editor](adventure-editor.md)**.
- Return to an in-progress adventure.

## What happens next

Selecting an adventure opens **[Adventure Details](adventure-details.md)**.

## Implementation note

The gallery now uses calmer text and image treatments so the campaign choice reads as one coherent path instead of a wall of metadata.
