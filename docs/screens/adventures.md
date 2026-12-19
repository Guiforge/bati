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

- **Browse campaigns by goal**: under way on top, then the game's adventures left to do under five
  shelves (getting started, learn a movement, build muscle, work up a sweat, core and mobility), then the
  hero's own, then **Past adventures**: finished ones, with their stars and their rematch, never folded or
  hidden. A shelf with nothing left to do is not drawn. The shelf of each adventure is in
  `constants/adventureShelves.ts`, by English title; a seeded adventure without one fails a test.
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
