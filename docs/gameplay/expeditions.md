# Expeditions

> Walking, running and riding: the only things that take the hero out of the walls.

## What one is

An expedition is a quest whose every movement carries the `expedition` style: walking, running or
riding, measured by GPS rather than counted in reps. The three seeded ones are each one movement,
one round (The Warden's Round on foot at 45 minutes, Word Must Travel at a run at 30, The Long
Reach on a mount at 45), and a hero can write their own in the editor. Those durations are a
suggestion the hero edits, held to a 20-to-60 minute window because it is shipped content; a hero
may set themselves up to twelve hours. Home's "Head out" band lists every quest whose every slot
is an expedition; the gallery's "Outside" chip lists any quest with one.

## The goal

On the quest screen the hero sets either a **duration** or a **distance**. The session shows no
countdown: the phone is in a pocket. When the goal is met, the phone buzzes once (if haptics are
on) and the ongoing notification says "Goal reached". Walking past it costs nothing and earns
normally.

A duration is measured in *moving* seconds, the same witness XP is paid in. A distance is the
reducer's credited ground (`src/gps/track.ts`), never a raw sum of fixes.

## What it pays

- **XP**, on moving seconds, at a rate per way out rather than a movement's difficulty weight:
  **walk ¼ · ride ¼ · run ½** of a minute of effort, so an hour on foot is 300 XP. No target
  ceiling and no level multiplier — a walk is neither easy nor hard. The first hour of the day
  pays in full, the second half, the rest a quarter, and that decay is measured over the day so
  cutting one walk into six changes nothing. See
  [progression.md](progression.md#ground-is-priced-by-the-way-out-not-by-the-movement).
- **Leagues** (one per kilometre), written once on `completed_sessions.leaguesM`. They drive the
  High Road in the village, the "Ground covered" total and "Longest outing" record in the
  Journal, and an oath sworn in leagues. They never convert to reps, damage or village volume.
- **A place on the High Road**, when the outing crosses its threshold: ten of them, at 1, 5, 15, 30,
  55, 90, 140, 200, 300 and 500 leagues (`constants/roadPlaces.ts`, names in
  [lore.md](../product/lore.md)). The victory card shows the painting, the name and one line, or else
  the next place and the ground left to it. Nothing is stored: the position is the leagues total, and
  an arrival is that total compared with itself minus this session (`roadStep`, `db/gps.ts`). So a
  hero with a past starts where they really stand, two places at once show the furthest, a distance
  typed later from the Journal opens a place without a word, and deleting an outing can close one.
  The panel never mentions the next place during the outing: it would push past the goal.
- **A trace**, on the phone only, drawn on the recap map and exportable as GPX.

Its moving seconds are written beside the ground, on `completed_sessions.movingSeconds` (0046).
Both columns are decided once by the reducer at save, and the recap prints them rather than
folding the fixes again: a failed flush drops up to thirty of them, which the distance already
contains and a replay never would. An outing saved before that column says nothing about its pace.

The climb follows the same rule on `completed_sessions.ascentM` (0052), and the live panel shows
it as it grows. On a phone with a barometer the height is the barometer's, and a rise counts once
it passes `RULES.baroClimbThresholdM` (3 m); without one it is GPS altitude, which is noisy, at
`RULES.climbThresholdM` (10 m). Either way only on a fix that proved movement, with the reference
following the sensor while the hero stands. Descents are not subtracted. A receiver that never
reported an altitude leaves the column null, and every screen then shows no climb rather than
"0 m". Neither threshold is tuned against a real walk yet, and weather drift on the barometer
during a long walk is not corrected.

## How long an outing lasted

**What its trace can prove**: from the tap on start to the last fix (the wait for the sky counts, D-58), capped by moving seconds plus twenty minutes of
stops. Not the session's own wall clock, which cannot answer for a walk the OS killed — recovery banks
every second of the downtime as pause, so a walk killed at 45 minutes and resumed for ten more
read ten. The duration on the victory screen, the one in the journal and the effort the XP ceiling
is bounded by all read that one definition (`sessionClock`, `stores/session.ts`).

## Going out without GPS

"GPS : oui / non" on the outing's goal sheet (`outing_gps`, local to the phone) prefills every start;
the Home door and the quest screen read it. With it off, `begin()` asks for no position and no
notification, starts no service and measures nothing: the panel is a clock and a "Sans GPS" badge
(text, never colour alone), the recap shows the duration alone with "Ajouter la distance", and no
distance of zero is ever drawn. The choice is part of the session state (`SessionState.gps`, in
`SavedSessionState`): a resume after the OS killed the app keeps it whatever the setting says now,
and counts the dead time as time out (nothing was measuring, so nothing says it was a pause).

What it earns, the rule shown behind "Ce que ça rapporte": the duration, so the flame and the XP,
but no leagues until the distance is added. The XP is paid on the time and does not change when the
distance is typed. The paid time nothing witnessed is capped at two hours a day
([progression.md](progression.md#ground-is-priced-by-the-way-out-not-by-the-movement)). The
distance, typed from the recap or from the session's detail, is stored in `leaguesM` with
`byHand = 'distance'`, feeds the road and the leagues oath, and is marked "saisie à la main"
everywhere; it gives no pace and is not a record (`isMeasured`). The same gesture exists for an
outing whose GPS never got a fix.

## Standing still

Nothing is credited while the hero is stopped, and stopping costs nothing either. Ground is the
straight line from one anchor to the next, ten metres or more apart, so the receiver's zig-zag is
not paid as distance. The line so far is credited as each fix lands so the panel can move every
second, but what has been credited under an anchor the hero never cleared is taken back when the
window closes (`RULES.pauseAfterMs`, `src/gps/track.ts`). Two known limits: a stop shorter than the window cannot be told from walking
at the floor pace, and below that floor — 0.25 m/s, 0.9 km/h — nothing is credited at all.

## It is not a workout, and it is still a session

`completed_sessions.outing` says which kind a logged session was, written at save from the strict
predicate: every slot outdoors. A mixed quest is null, because it holds real work.

Everything that means *training* filters on it — the journal's average duration, the calendar
dots, the weekly trends, the longest-session and most-XP records, the two "60+ minute workout"
badges, the overtraining warning. Everything that means *showing up* counts a walk of ten moving
minutes: the flame, and both oath metrics. Two badges are a walk's own, since it can take none of
the others.

`leaguesM` is not that marker and never was: a walk whose service never started has no ground and
is still a walk, a mixed quest has ground and is still a workout. It answers a third and smaller
question — whether to *show* a distance — as `hasGround` in `db/expeditions.ts`.

## Where the rules live

- Predicates: `db/expeditions.ts`. Goal and reducer: `src/gps/track.ts`, `stores/expedition.ts`.
- Economy: `db/workUnits.ts` (`NON_REP_STYLE` converts to zero), `db/xp.ts` (`LOCOMOTION_RATE`,
  `creditedOutingSeconds`). What the hero reads: `app/xp.tsx`.
- Which kind a session was: `completed_sessions.outing` (`0049`), `isWorkout` /
  `countsAsSession` / `isMeasured` in `db/completed.ts`. What the hero typed:
  `completed_sessions.byHand` (`0078`), `db/handEntries.ts`, `db/handEntryRules.ts`.
- Road floors: `db/village.ts` (`ROAD_FLOORS`). Scale: `db/gps.ts` (`METRES_PER_LEAGUE`).
- Design: [`../designs/expeditions.md`](../designs/expeditions.md),
  [`../designs/gps-without-google.md`](../designs/gps-without-google.md).
