---
title: Screen Specs — Index
type: screen
status: active
updated: 2026-07-18
related: [../README.md, ../product/user-guide.md, ../meta/wiki-protocol.md]
---

# Bati — Screen Specs

One spec per screen: **what it's for**, its features, and where it leads. Companion to
[user-guide.md](../product/user-guide.md) (navigation map) and the system docs (mechanics).
Maintained per the [wiki protocol](../meta/wiki-protocol.md).

## Screen map (by flow)

**Entry**

- [onboarding.md](onboarding.md) — first screen, then the Sage on the village
- [home.md](home.md) — the village, with the sessions at its foot, and the three tabs

**Quests (quick workout)**

- [quests.md](quests.md) — browse workouts → Quest Details
- [quest-details.md](quest-details.md) — review + choose difficulty → Session
- [exercises.md](exercises.md) — the catalogue: every movement, filtered → Exercise Details
- [exercise-details.md](exercise-details.md) — read exercise instructions/details
- [session.md](session.md) — do the workout → rewards
- [journal.md](journal.md) — training history + stats
- [session-details.md](session-details.md) — post-workout report

**Adventures (campaign)**

- [adventures.md](adventures.md) — browse campaigns → Adventure Details
- [adventure-details.md](adventure-details.md) — steps + progress → Quest Details
- [adventure-editor.md](adventure-editor.md) — write, edit or retire an adventure of one's own

**Making things**

- [forge.md](forge.md) — what the hero made, the doors to make more, the one import door
- [boss-editor.md](boss-editor.md) — create or edit a hero boss: name, pictures per form, weakness, lines

**Progression & rewards**

- [village.md](village.md) — visual reward layer (village growth)

**Planning (deferred)**

- [goals.md](goals.md) — ⚠️ deferred, replaced by the Oath and the Home stage
- [schedule.md](schedule.md) — ⚠️ deferred, replaced by the Oath and the Home stage

**Preferences**

- [settings.md](settings.md) — app preferences → Credits
- [credits.md](credits.md) — attributions

## Conventions

Each page carries frontmatter (`type: screen`, `route`, `related`, `sources`). `sources`
points at the Expo Router file(s) in `app/` that implement the screen.

The route-level screen specs now cover every user-facing Expo Router screen in `app/`.
