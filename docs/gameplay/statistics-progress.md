---
title: Statistics & Progress
type: system
status: active
updated: 2026-10-15
related: [progression.md, coach-planning.md, expeditions.md, ../planning/roadmap.md]
sources: [db/xp.ts, db/streaks.ts, db/completed.ts, db/journal.ts]
---

# Statistics & Progress

## Summary

Everything on the stats screen is **derived** from the session journal
(`completed_sessions` / `completed_exercises`) — no separate aggregate tables, no cached
records. Four views cover the "see your progress" need without turning stats into its own
subsystem.

## The four views

### 1. Muscle balance (last 30 days)

Bar per muscle group, share of total training volume. Powers the coach's weak-area nudge
([coach-planning.md](coach-planning.md)).

```text
Arms     ████████████████░░░░  32%
Back     ████████████░░░░░░░░  24%
Chest    ████████░░░░░░░░░░░░  16%
Abs      ██████░░░░░░░░░░░░░░  12%
Shoulder ████░░░░░░░░░░░░░░░░   8%
Legs     ████░░░░░░░░░░░░░░░░   8%
```

### 2. Personal records

Best reps/hold per exercise, longest session, best streak — computed by scanning the
journal, not stored as a separate table.

**Where a record is announced.** Three places, and the earliest one is the one that matters. The
session screen's ghost line already names what there is to beat (`ExerciseGhost`, keyed per
movement *and* per unit by `ghostKey`), and the moment the value about to be logged passes that
best, the line becomes a gold stamp reading "Past your best" — mid-set, in the space the number it
beat was occupying, with a haptic on the crossing. Not "new record": the number is what the set
*would* log, a hero who taps the reps back down has set nothing, and the word is worth more if the
victory screen is the only place that spends it. `NewRecordsBadge` then lists the records that
really fell, and the journal's history badge names the movement afterwards.

**When nothing falls.** A record is rare by construction — the curve flattens and every session
after that pays nothing — so a session that broke none of its bests is asked the weaker question
instead: *where does this sit*. `getSessionStanding()` ranks each movement's best set of the night
against every past session's best on the same movement and unit, and the victory screen prints the
strongest placing it found ("2nd best in 12 sessions"). It is derived, like everything else here,
and it obeys four gates: nothing at all on a night that set a record, never rank 1 (that is a
record), never a placing the hero did not earn by beating at least one past session, and a tie
ranks behind the session that got there first.

**Correcting a logged set.** A set on a past session's page can be corrected (a hold left running
and logged as 362 s). `correctLoggedSet()` rewrites the one `completed_exercises` row, clamped to
the session's own range, and re-decides that movement's entry in the session's `records_json`
through `checkForNewRecords(id, { earlierOnly: true })`, and does the same for every later
session whose best on that movement lies between the old value and the new one (the only ones
whose verdict can have moved). Records, the wall, "to beat", work units and balance are derived,
so they follow. XP and boss damage were earned at the time and are not re-priced. An outing's sets
are not editable: their value comes from the trace. The correction stamps the session's
`setsEditedAt` (0072), which device sync compares: the other device takes the corrected sets and
decides its own records again (`docs/testing/data-rules.md` R14).

### 3. Sessions per week

The number the weekly-goal coach rule compares against
([coach-planning.md](coach-planning.md)).

```text
Mon ██  Tue ████  Wed  Thu ██████  Fri ████  Sat  Sun ████████
Total: 5 sessions this week
```

### 4. Training calendar

The month as a frieze of squares on the Journal's stats page: filled for a quest, hollow for an
outing, ringed for today, dark for the days still to come (`getActivityDays`, `db/journal.ts`).
Outings are marked since 2026-09-15: an outing of ten minutes keeps the flame lit, and a calendar
that left it out disagreed with the flame line right above it.

## Outings are counted apart

A walk and a set of push-ups are both sessions, and averaging them together makes the training
numbers say something nobody did: three 20 min workouts and one hour-long Sunday walk read as a
usual workout of 77 min, which is how a tester found this. So the training tiles (sessions,
minutes, average duration) and the difficulty split count workouts alone, and the outings get
their own figures: how many, and the ground covered (`getPeriodFigures`, `db/journal.ts`, which
every period on the stats page and in Lifetime reads, so no two tiles can count differently).
Ground is counted from any session, walked or run, and says so under its label.

An outing's own minutes are its **moving** ones, which is what its trace can prove and what its XP
was paid on. Standing at a crossing is not time on the road.

### What tells them apart

`completed_sessions.outing` (`0049`), never `leaguesM`. The column is written once at save from
`isOutingQuest` — every slot outdoors — and read as a plain `WHERE` by everything that means
*training*: quests and time in quests, the longest-quest and most-XP records, the two "60+ minute
workout" badges, the overtraining warning.

`leaguesM` was the nearest thing before that column and it is wrong twice. A walk whose service
never started covered no ground and is still a walk. A "walk five minutes then do push-ups in the
yard" covered ground and is still a workout — it holds real work, so its minutes belong in the
training average and its reps are priced the way reps always were.

Two questions, two predicates, both in `db/completed.ts`: `isWorkout()` for the numbers above, and
`countsAsSession()` for the flame and the oaths, which a walk of ten moving minutes passes.
`hasGround()` in `db/expeditions.ts` is a third and smaller one, and it is about ground rather than
kind: whether to *show* a distance on a row.

## Streak

See [progression.md](progression.md#flame-consistency-streak) — the flame is the visual layer on
top of the same count shown here. It measures days of consistency, so a rest day never reduces
it; the calendar grid above is the "did I show up" view, the flame is the "am I holding my
rhythm" one.

## The year's chronicle

Roadmap C-01, shipped for December 2026: the year told one panel at a time, each a picture to send,
down to a final one that holds the whole year. Free and offline. The figures are `db/chronicle.ts`
and `db/chroniclePanels.ts`, their list `chronicleStats` in `components/share/shareStats.ts`, the
panels `components/chronicle/`.

- **The window** is the calendar year. December shows the year so far and prints the day it stops
  at; January shows the year just finished, whole. Any other month has none (`chronicleWindow`).
  The Journal's door opens only on a year that holds a session (`chronicleToOpen`).
- **Sessions, time, ground and records** are `getPeriodFigures` over the window, the Journal's own
  read, so the card and the month view cannot count differently. Time is written in hours as the
  Journal writes it. Sessions count every logged row, walks included, as the Journal does.
- **Bosses** are boss runs won inside the window, rematches included, each dated by the session
  that finished it (a session is dated by its start), so a fight begun at 23:40 on the 31st is the
  old year's, boss and all. A run with no finishing session falls back to when it was saved.
- **The longest flame** is the flame the hero saw, cut at the first of January: it is walked from
  the sessions of the two weeks before the year onwards (`longestFlameSince`), so a flame lit in
  late December is lit on the 1st, and only days from the 1st are counted. Like every flame, it
  reads only what `countsAsSession` keeps and the hero's own weekly quota.
- **The village** is the tier reached by all the XP earned up to the end of the window, not today's:
  January's sessions belong to next year's chronicle.
- **A pile of cards** (`Deck`): a swipe, the Next button or a dot turns one, the next shows under it,
  and the pile nudges once on opening. The towers rise before Tiggy lands on hers, and the send waits
  for both. Reduced motion draws everything in place.
- **The panels** each tell one fact, under one line of the village's chronicler, and a panel with
  nothing to say is not there (`panelsOf`). Under three of them, the final picture opens alone.
  - *The village*: the hero's own, drawn by the map's engine from the journal as it stood when the
    window closed, with the one it opened on in a corner when the tier changed
    (`getVillageBuildings(upTo)`, `VillagePictures`). The map is mounted out of sight, captured and
    let go. A phone Android calls low on memory, or a map that fails, gets the tier's painting.
    It is always the second panel: drawing it took five to six seconds on a Fairphone 6, and the
    first one is read meanwhile. Reached sooner, it is blurred under "Building your village…".
  - *The months*: a tower per month and a stone per session, from the hero's first month. An empty
    month keeps its place and says nothing. Gold only on a single best month; Tiggy sits on the
    latest of the highest. Their sum is the sessions figure. Under three months with a session there is no panel.
  - *The exercise*: the one that gained the most steps of progression (a rep, or five seconds),
    from at least six measured workouts. It starts at the best of its first three sessions, so a
    target lowered to 1 is not a start, and ends at a height reached twice, so a stopwatch left
    running is not an end. Both ends are written, never a percentage. An exercise done often has
    more chances to win, which is accepted.
  - *The bosses*: a portrait each, rematches counted on it, six at most and then "+N".
  - *The feat*: a path of three rungs or more whose summit was earned in the window, else the
    longest measured outing when there are at least two. Distance and date, never the trace.
- **One final picture for everyone.** Sessions, time and the village always stand; ground, records,
  bosses and the flame are left out at zero, as on a session card. A hero who arrived during the
  year sees "from" their first session instead of the first of January.

### The month's picture

A single panel for the month just finished, on the same screen (`/chronicle?span=month`). It was
first turned down, since a recap offered every month stops being an event; it came back smaller
than the year on purpose: one picture, a quiet card in Stats (`MonthCard`), no notification.

- **When**: the first seven days of the next month (`monthToOpen`), from three sessions up. Below
  that nothing is offered and nothing says so. While the year's chronicle is open, in December and
  January, there is none, so November and December have no picture and January's comes in February.
- **What**: the first of these the month has (`monthPanelOf`): a boss felled, a path climbed, the
  exercise that gained the most, the village that changed tier, else a tower with a stone per
  session. Same rules as the year's panels. The village is drawn only when it is the fact told.
- **The line** turns between three per fact, by month (`monthWords`).

## What was removed, and why

The previous version of this page specified 3 dedicated tables (`personal_records`,
`streak_data`, `daily_stats`), rep-level charts, and a full stats dashboard. All of it is
recomputable from the journal on read; dedicated tables are an implementation optimization
(cache), not a product concept, so they don't belong in this design doc.

## Related

- [progression.md](progression.md) — XP, level, village, flame
- [coach-planning.md](coach-planning.md) — uses muscle balance + sessions/week
- [session-flow.md](session-flow.md) — where a session is journaled
