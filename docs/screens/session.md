---
title: Session (Active Workout)
type: screen
route: /session
status: active
updated: 2026-12-08
related: [quest-details.md, session-details.md, journal.md, ../SESSION.md]
sources:
  [
    app/session.tsx,
    components/session/ActiveExerciseView.tsx,
    components/session/RestView.tsx,
    components/session/PlateCalculatorSheet.tsx,
    components/session/WarmupCalculatorSheet.tsx,
    src/plates.ts,
    src/warmupSets.ts,
    components/session/ExerciseHero.tsx,
    components/session/BossArena.tsx,
    components/session/sessionArt.ts,
    components/session/TonightList.tsx,
    components/session/feasts.ts,
    components/session/BigFeastView.tsx,
    components/session/bigFeastText.ts,
  ]
---

# Session (Active Workout) (`/session`)

## Purpose

The Session is where you **do the workout**.

It guides you exercise-by-exercise, tracks your results, and ends with a clear completion moment.

## Main features on this page

- **Exercise guidance loop**: move through the quest step-by-step.
- **Reps or timer completion**: different exercise types, same simple flow—do it, confirm it.
- **Rest moments**: recover between exercises/rounds when the quest includes rest.
- **Plate calculator**: during a rest, a sheet works out what goes on the bar for a target load (kg or lb, standard plates, closest load the plates can make). Type the reps as well and it estimates the one-rep max (Epley, `src/oneRepMax.ts`): a single rep is the max itself. Calculator only: Bati records reps and seconds, never a load, so nothing it shows is saved, and there is no progression graph of the max over past sessions to draw, because a series would need a load per session.
- **Warm-up calculator**: beside the plates, a sheet ramps to the working weight at 40% x 8, 60% x 5, 80% x 3, each share rounded to the nearest load the plates can make. Calculator only, like the plates.
- **Interval modes**: a rest can turn into a block — EMOM (5 rounds of a minute), AMRAP (5 minutes, rounds counted by the hero), Tabata (8 rounds of 20 s work and 10 s rest) — by re-clocking the rest to the block's total (`src/intervalTimer.ts`, `startIntervalMode` in `stores/session.ts`). The block ending is what starts the next movement; the +10s/+30s buttons hide while one runs, and the cues follow the slice (3-2-1 before each switch) rather than the block. An interval is a rest-screen choice, not session state: it is not saved, and a resumed session comes back as a plain rest.
- **Focus mode**: the eye beside the pause button strips the running and rest screens to the timer, the current set and the next exercise (`components/session/FocusView.tsx`, `focusMode` in `stores/session.ts`). Done still finishes the set — a hold at the clock, a counted set at its target — and skipping and pausing still work, so the mode never traps the hero in it. Like the interval mode it is a view choice, not session state: a resumed session comes back with the whole screen, and a new session starts unfocused.
- **Pause**: take a break without losing the session.
- **Finish + rewards**: after completion, you earn XP and loot and the session is saved.

## Visual rules

- **The artwork is the top of the screen.** The current movement runs full-bleed under the
  status bar with no border, no rounding and no inset — a picture you can read across a room,
  not a thumbnail in a frame. In a boss fight the arena takes that slot, taller (0.46 of the
  screen's height against the exercise's 0.34), and the exercise rides on the arena's own scrim: name, target muscle and a 36 px
  circular thumbnail over the art's base, so both images are on screen at once.
- **The boss owns the screen, including its colour.** During a fight the background comes from
  the boss's phase rather than the exercise's muscle — a fire dragon should not be fought on the
  "shoulders" pastel — and it darkens as the fight turns. Its health is a 10 dp gauge under the
  boss's name (framed track, phase-coloured fill, "422 / 425" beside it), the same
  `BossHpGauge` the campaign's boss panel draws.
- **The HUD floats over the art, on one line**: where you are (round, exercise), how far in
  (percentage plus a hairline bar), and the way out (pause). It carries no value the screen
  didn't already show — it just stopped printing the round twice.
- The timer / reps counter is still the loudest element on the screen. The bar under a running
  clock (rest, timed set, warm-up) steps once a second with the numeral and never eases: an
  animated bar held the JS thread at 40 % of a core for the whole clock
  ([performance](../architecture/performance.md), `TimerBar`).
- **Borders only where they mean something.** The counter is outlined in `$success` in overtime
  and bare otherwise; text on artwork is held by a gradient scrim, never by a box.
- Pause and victory states must feel like the same session system, not separate mini-apps.
- Celebration must respect reduced-motion preferences.

## Typical user actions

- Complete each exercise.
- Adjust results when needed (if you did a little more/less).
- Rest when prompted.
- Pause/resume if interrupted.

## What happens next

Completing the session leads to the post-workout result moment (victory/rewards). While the save
lands, the XP card keeps its height with an empty value and a hidden spacer holds the level card's
place: a loading reward asserts nothing and nothing below it moves. The level card is an `InkGauge`
in gold on a `$gold800` track that sweeps once from where the session found you to where it left
you (from empty when you crossed a level; instant under reduced motion). "Discard" is an outline
button with a red edge. A session under two minutes is held: the "That was a short one" block
(Keep it, Discard) takes the level card's slot above the fold and the whole stat row and the level
card are hidden until you keep it. The chart of past sessions fits its card, centres each date under
its bar and carries an easy / medium / hard legend. Beside the chart, the weekly volume card
(`WeeklyVolumeCard`, `getWeeklyVolume` in `db/completed.ts`) shows this week's work against last
week's, in rep-equivalents (a hold counts 3 s as 1 rep), with a line when this week beats last
week; it shows nothing when neither week has work, and never counts a session written down by
hand. The pause dialog's title is "Session paused" in
the title font and its actions are sentence case, "Quit quest" an outline with the red edge. Under the level bar come the feeling buttons ("Comment c'était ?", before Tonight, which arrives with the save and has no reserved height), then **Tonight** (`TonightList`, "Ce soir"): what this session
changed, as lines (small feasts, three shown then "et N autres" opens the rest), cards (medium: second animal, stage, the rare coat (`coat`), tier, boss, oath, new rung,
achievement) and, when the village grew, a "View your village" link (`handleViewVillage`, 44 dp
tall). The card body is `$textSecondary` throughout, XP lines included. One large feast per
session is only named there with an "after" badge: "Continue" opens it full screen
(`app/big-feast.tsx`, a reveal, an Age, the anniversary or a tier) and closing it replays the
victory's "Continue". The reveal shows the animal's portrait at 160 dp beside the 96 dp shield, a row of 268 dp that fits a
360 dp screen at 130 % text. The milestone line of the building this session fed (`victoryMilestoneLine`)
sits under the village block, and says nothing for a building more than 30 sessions away (`MILESTONE_QUIET_AFTER`). A legendary animal (500 sessions) is a large feast of its own, in the
same slot as the others ("after" badge, then full screen); one found past 500 (an update, a restore)
is not an event of tonight and is marked "late": the Tonight line says "is legendary" instead of
"is now legendary", and the body says "and counting" instead of naming 500. Every sentence is whole in four languages and held by
`village-copy-forbidden-words`, `village-copy-no-chores` and `feast-copy-words`.

Your progress becomes visible in:

- **[Journal](journal.md)** (history + stats)
- **[Village](village.md)** (growth)
- **[Adventures](adventures.md)** (step completion if you were in a campaign)

## Implementation note

The current session implementation uses tokenized dark surfaces and reduced-motion gating for confetti so the workout flow stays readable and predictable.

The full-bleed exercise art lives in [`components/session/ExerciseHero.tsx`](../../components/session/ExerciseHero.tsx). Its gradient fades into the screen colour, which means it needs that colour as a plain string: the screen is `$bgDark` (`rawColors.bgDark`) outside a boss fight, and in one `getPhaseLook()` returns the pair, token and raw string, so the fade cannot end on a different colour than the background it fades into.

### The height budget

`sessionArtHeight()` in [`components/session/sessionArt.ts`](../../components/session/sessionArt.ts) is `min(height × factor, width × 1.1)`, with a factor of 0.34 for an exercise and 0.46 for a boss: the monster is the screen's subject, so its cut is taller. It answers three consumers. The arena is `height={artHeight}` (the 0.46 cut, 294 px at 640 dp) and grows with `flexGrow`. The hero's floor is the top inset plus `HUD_HEIGHT` plus 0.6 of the exercise cut (`heroMinHeight` in `ActiveExerciseView`, about 211 px at 640 dp with a 24 dp inset), and `LiveMap` on an outing takes the same floor (about 211 px, like the hero). The pre-start countdown takes 0.5 of the cut. Both art slots grow into whatever the counter and the CTA leave, so the art's height is not a pure function of the window. `BossTauntOverlay` renders above every session view and cannot measure any of this, so it does not call `sessionArtHeight()`; it anchors its bubble to the *top* of the art, under the HUD (`HUD_HEIGHT`), or under the rest header (`REST_HEADER_HEIGHT`) while resting, and never to the arena's bottom, where the boss's name and HP gauge sit. The bubble is narrowed to 180 dp so it covers less of the painting.

Every pixel over the floor comes straight out of the ScrollView below it. On a 360×640 running screen the hero's floor is about 211 px and the arena's 294 px, so the arena's floor is larger than the hero's and the ScrollView has that much less. `RestView` does not render the arena: a rest looks the same whether or not a boss is being fought, and its flame header (`REST_HEADER_HEIGHT`) takes the slot, because printing the boss's art as well costs more than the timer can spare.

The CTA is the ScrollView's **sibling**, never inside it, in both `ActiveExerciseView` and `RestView`. Fixed-height siblings do not shrink in RN (`flexShrink` is 0), so before that fix tall content pushed "done" past the bottom edge — worst on a boss fight, on a small screen, with "how to" expanded. `BossArena`'s status line swaps content instead of adding a row, and every branch of it is pinned to the same height, so the arena's height does not change mid-workout. The arena is the elastic child of its column: its `sessionArtHeight()` cut is its floor, and any slack the counter and CTA leave goes into the painting rather than a void between them.
