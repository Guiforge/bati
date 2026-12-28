---
title: Journal
type: screen
route: /journal
status: active
updated: 2026-12-28
related: [session-details.md, session.md, ../gameplay/statistics-progress.md, ../design/audits/2026-09-10-stats.md]
sources: ["app/(tabs)/journal/index.tsx", "app/(tabs)/journal/_layout.tsx", components/journal/stats/SummaryView.tsx, components/journal/stats/MonthCalendar.tsx, components/journal/stats/MonthCompare.tsx, components/journal/stats/Charts.tsx, components/journal/stats/PracticeCard.tsx, components/journal/CooperLine.tsx, components/journal/nocturne.tsx, db/journal.ts, db/runs.ts, src/gps/trace.ts]
---

# Journal (`/journal`)

## Purpose

The Journal answers, in this order: is the flame holding, what have I gained, what is there to
beat, how the month compares, how far is the next level, and for who wants them, the charts. Everything else is one tap
away.

## Design

Redrawn on 2026-09-15 from the design project "Journal Bati", option **3c**: the structure of the
Nocturne design system on Bati's own colours. What Nocturne brings is everything that is not a
colour: Inter (500 for titles and numbers), a 0.7x spacing scale, radii 4/8/14, surfaces without
borders, outlined buttons, rules that fade at both ends, paintings blended into the ground
(`mix-blend-mode: lighten`), and **one accent**. The accent is `resourceGold`, stepped by a gold
ramp (`gold100` to `gold900` in `constants/rawColors.ts`), so "done", "new" and "still coming" are
steps of one colour plus a word, never a green and a red.

The design turn **3a** drew the same markup in Nocturne's own violet. It was set aside by the
designer's own recommendation: the Journal is a tab beside a Village and 24 boss paintings made for
navy and gold, and the gold is the colour of the loot.

The stack is wrapped in the `dark_journal` Tamagui theme (`app/(tabs)/journal/_layout.tsx`), which
remaps the app's keys (`$surface`, `$primary`, `$borderStrong`) so a shared component mounted here
(the achievements list, the balance card, a history row) takes the same ground and accent. The
Journal's own pieces are in `components/journal/nocturne.tsx`, one per Nocturne class.

Three tabs: **Summary** (opens first), **Stats** (the charts, for every kind of hero) and **History**.
The charts used to be folded at the foot of the first one, then called Stats: nobody found them.

## The summary

| Block | Says | Source |
| --- | --- | --- |
| Flame | "1,092 days of flame" (or banked, or the total), and a dot for each of the last seven days with a session. A tap unfolds the rule: sessions in the window against the quota, since when, until when, the best run. | `getFlameWithSpan`, `flameChip`, `FlameLine` |
| The month's picture | The first seven days of a month, for the one before; none in December and January. | `monthToOpen` |
| Welcome back | After `COMEBACK_GAP_DAYS` (14) or more without a session or an outing: sessions and outings ever (outings alone for a walker, never a zero), beside the last quest's painting. | `getSinceLast` |
| You have progressed | Up to three movements: the best of the first three sessions, then the second best of the 90 days ending at the last **strength** session (a break or a walk lowers nothing). Six sessions at least, a tenth and two reps or five seconds at least, no outing, yoga or mobility. Holds stay in seconds. No gain, no card. A beginner (under 12 sessions, no movement with six): "You have started", with the first results. | `gainsSinceStart`, `ProgressCard` |
| The week's armour | The quest screen's knight, one plate per muscle group worked on the flame's seven days (a stretch forges nothing): bone is forged, a dashed hole is missing. All six: "Full armour". Hidden on a week with no tagged movement, so a runner never reads an empty suit. | `getForgedMuscles`, `ArmourCard` |
| To beat | Three movements trained last, those shown as gains left out, each with the last result, the season's best when the record is old, the record and the date it was **last** reached, and the number that beats it (`toBeat`). The row opens the movement, the date opens that session. A light week sets no target. After a break: "Where you were", last results only, and no first-day movements for a walker. With every row shown as a gain, the door to all records stays. Hidden for a beginner. A first day shows the first quest's movements. | `getRecordWall`, `getStarterWall` |
| Level and shelf | Level, XP in it, the gauge, achievements earned and the next one. Opens the shelf. | `getUserLevelInfo`, `nextOnShelf` |
| The month in pictures | A calendar, Monday first: each day wears the painting of its last quest (the thumbnail, never the full image; a training icon when the quest has none), a map for an outing, a pencil for a session typed by hand, a light disc for today. A tap opens the day's last quest, else its last session. The header counts sessions and outings. Two arrows walk back month by month to the first session's (`journal-calendar-back`, `-next`). After a break: the last four weeks, no grid when they are empty; for a beginner: two, counted; the first step back shows this month whole. Hidden on a first day. | `getActivityDays`, `MonthCalendar` |
| This month and the last | Sessions, reps and time against the same days of the month before, and both months' reps added up day by day (from the 4th). Plain line this month, dashed the one before, no word on a drop. Hidden for a beginner, after a break, and when last month's days hold nothing. | `getPeriodFigures`, `monthWindows`, `repsBySession`, `MonthCompare` |
| Links | The balance page, Lifetime, next moves (`/paths`), the oath, bosses once one fell, the year in a picture when it is open. | `chronicleToOpen` |

The record's last date is not stored: it is the latest row that reached the standing best. Its age
(`isOldRecord`) still counts from the first, which is when `checkForNewRecords` (a strict `>`)
wrote it.

Every hold and count on the Journal goes through `formatTargetValue` / `formatTarget` in
`db/targets.ts`, the same rule as the session, the quest screen and the exercise sheet: a hold under
a minute in seconds ("45s", "45 s" outside English), a clock from 60 s ("1:00"), and counts, reps
and XP alike, with the language's thousands separator (`formatCount`: "1,000", "1 000", "1.000").
The flame's day count is one of those counts, here, in the village and on the widget. A
key that pluralises on it gets the number twice, `count` to pick the form and `days` to print.
A session's or an outing's length is `formatDuration` ("12 min 17s", "12 min 17 s").

The page is read in one pass (`useJournalStats`) and, on focus, only when `getJournalVersion` says
something changed: sessions (count, last id, XP, record flags), a quest's cover or title, the oath,
the unlocks, or the day.
Pull-to-refresh always reads. Returning from a session used to re-run the whole read, 42 queries
on the JS thread during the back animation.

## Stats

One practice at a time: sessions, running, walking, cycling. Buttons switch between those the history
holds, and the page opens on the one done most over the last 30 rows (`Charts`, `mainKind`). Everything
comes from one read, `getPractice`: what was typed by hand counts in the totals, never in a pace.

One choice sets the period of every card below it: **All**, where the page opens, or one of the years the
practice holds (`Charts`). With a single year there is nothing to choose, and it is read by month. No 7, 30
or 180 days: the summary's calendar shows the recent days, a year's bars the rest. Two cards keep their own
window: hard sets per week, and muscles worked, whose thirty days say what to train next.

**Every practice** (`PracticeCard`):

- The period: ground and time (time alone for sessions and outings without GPS), how many, and the pace
  or speed the hero chose (`useRateKind`).
- The pace or speed of each measured outing, a curve from three on, the quickest at the top.
  Since the start, one point per month.
- Month by month, or year by year since the start: ground, or time when nothing there has a distance.
- "See in History" opens History on that practice.

**Sessions** add reps per month, or per year since the start (`RepsChart`; running one hatched, a mark where last
month stood on the same day, no bar before the first session), hard sets per week over twelve windows of
seven days for push, pull, legs and core, and each muscle's share (the card of the Muscles worked page).
Every bar carries its label: colour never says it alone (`chart…` in `constants/rawColors.ts`).

**Running** adds:

- **Best times** over 1, 5 and 10 km (`bestEfforts`): the quickest window inside one unbroken run of
  the trace, **elapsed** time, so a stop counts and it starts anywhere. The recap's kilometre is
  aligned and timed in moving time, so the two can differ. Kept by uuid in the `runBests`
  preference (local, a cache): only runs not in it are read, one at a time, after the block is on
  screen, until the page loses focus. Nothing is shown until all are read.
- **VO2max floor**: the most ground in 12 elapsed minutes among the year's runs, the last year's since the start (`RunBests.twelve`),
  through the same formula as the test, said "at least" since an ordinary run is not flat
  out, under one line saying what the figure means. Gone once a test is confirmed.
- **The 12 minute test** (Cooper): proposed to a hero who is not starting out, has three runs
  (`getOutingHabit("run").usual`) and ran 12 minutes this month (`canTakeCooperTest`). The door shows
  its warning and the how-to first (run until the goal, then count it from the run's page), sets the
  run quest's goal to 12 min in place of its goal (it stays set), turns GPS on, saying so when it
  was off, and opens the quest. Time and distance count from the moment the GPS came good, like the
  goal. It is never recognised on its own: the run's page (`CooperLine`) offers "Count as a test",
  and takes it back. Distance = most ground in 12 elapsed minutes of one unbroken run; a hole (30 s
  of silence or a 200 m jump) or a trace under 12 minutes gives no result, and so does under 1 km.
  VO2max = 22.351 x km - 11.288, rounded, always "estimated". Confirmed tests are the `cooperTests`
  preference (`MERGED_PREFERENCES`, so two phones confirming before a sync keep the last writer).

## Pages pushed from it

- **Lifetime** (`/journal/lifetime`): every figure over all time and over thirty days, side by side,
  with how it is counted, then the three session records (longest quest, most XP, most reps).
- **Achievements** (`/journal/achievements`): the full shelf with its filters, one Nocturne block
  per achievement, the earned ones in the accent and the rest with how far they are.
- **Muscles worked** (`/journal/balance`, "Équilibre" until 2026-12-24): every muscle's share as a
  bar against the biggest, under the knight wearing what was worked, over 30 days, 90, or everything.
  Bars and plates share their tones (`toneOf`), set against the most worked muscle: red from three quarters
  of its share, bone from a third, dull bone under. A legend beside the knight names the tones on screen.
  On thirty days a muscle behind (`behindMuscles`) is a dashed hole in the armour and an empty, outlined bar. The verdict (`workVerdict`) and the pull
  deficit are said over thirty days only, like the quests for what is behind, as plain lines. No badge and no second message: the old card said the
  same thing three ways, and with its drop shadow the page measured 24 ms a frame against
  Lifetime's 16 (re-measure after this change, on the same bench).
- **Bosses felled** (`/journal/bosses`): every boss campaign won, each opening its kill report. Under
  them, the ones still standing, each opening its campaign: a boss the hero has met (its fight exists)
  shows its painting and name, one never met an empty disc and "?", the met ones first (R135 in
  [data rules](../testing/data-rules.md)). The kill report's last line names the next boss only once met.
- **A session** (`/journal/[id]`): the quest log, or the kill report. See
  [session-details.md](session-details.md).

## History

Once it holds two kinds, a row of buttons narrows it: everything, the sessions, the runs, the walks,
the rides (`listCompletedSessions(…, kind)`, `historyKinds`). Paging works inside the kind shown.

The segmented control's second half: the sessions a hundred at a time, newest first, each opening
the quest log. It follows the same version check as the stats page, and when it does re-read, it
reads back everything already scrolled through, so a return from a session keeps the hero's place.
Nothing is read before the tab is first shown. A row is the cover, the title with its record in a gold kicker (no filled
plate), the date, and one line of details (duration or ground, XP in gold, difficulty): the icon and three tags it
had cost the emulator's GPU enough to scroll History at 26 ms a frame.
The list opens on one quiet row, "+ Ajouter une séance passée" (44 dp, in the voice of the empty
state), which opens `PastSessionSheet`: the header and the Stats keep the shape they had. A session
written down shows the name the hero gave it (else "Séance ailleurs"), an empty square for a cover,
no difficulty and no record, and "saisie à la main" on its own line under the details (the details
line is one line and would cut it). The reminder's link `bati:///journal?add=past&day=yyyy-MM-dd`
opens History and the sheet on that day, once (`src/pastSessionLink.ts`), unless a session is
running; `day` is read strictly, and `plugins/withAndroidStaleFileIntent.js` drops the link when
the task is restored from recents. The Stats say "(1 saisie à la main)" after the two counts that
include entries, the flame's window and the outings, and the calendar puts a pencil on the day.
An empty history is "An empty page", never a button that sends the hero elsewhere.

## What left the page

The sentence at the top, the villager's line, the paths card and the oath strip left the page (the
last two are links at its foot). The old stats tab stacked ten cards over five screens. Your Progress (two histograms whose badges
compared something other than the bars) is gone, and the sentence carries the month's gap in words.
The Total Workouts / Minutes / Avg Duration tiles became Lifetime. Your bests became the wall. The
6x7 calendar became a frieze of squares, then in December 2026 the calendar of pictures: the month's
XP, distance and records left the page with it, as did the hard sets line per pattern. Achievements, the bosses, and the balance with its suggested quests
each became a page. The Next rung card moved into the quest log, where it names the rung the
session's movements are climbing.
