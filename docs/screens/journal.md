---
title: Journal
type: screen
route: /journal
status: active
updated: 2026-10-18
related: [session-details.md, session.md, ../gameplay/statistics-progress.md, ../design/audits/2026-09-10-stats.md]
sources: ["app/(tabs)/journal/index.tsx", "app/(tabs)/journal/_layout.tsx", components/journal/stats/StatsView.tsx, components/journal/nocturne.tsx, db/journal.ts]
---

# Journal (`/journal`)

## Purpose

The Journal answers, in this order: what is there to beat tonight, is the flame holding, what did
this month do against the last one, where did the work go, how far is the next level. Everything
else is one tap away.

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

## The stats page

| Block | Says | Source |
| --- | --- | --- |
| The sentence | "9 days trained in September, and 2 outings." plus the latest record in gold. A rest day, a first day and a veteran whose records have aged each get their own sentence. | `StatsView`, with `getLatestRecord` and `getOldestSessionAt` (a first day is a hero with no oldest session) |
| The month's picture | The first seven days of a month, for the one before: a quiet card above the paths, none in December and January. | `monthToOpen` |
| Your paths | A card under the sentence: the painting of the tree worked last, its step in progress and its pips (none in a light week or on a step set aside). A tap opens that tree. Unread or unreadable, it is a plain door to the screen. | `PathCard`, with `getPathTrees`, on its own `useReloadOnChange`: the Journal's version does not move when a movement is set aside |
| To beat tonight | The four movements trained last, each with its record, the day it fell, the last result, and the number that beats it (record + 1 in the movement's own unit). The row opens the movement; the record's date opens the session that set it. A first day shows the first quest's movements with no number to beat, under "your first try is the record". | `getRecordWall` (`recordSessionId`), `getStarterWall` |
| Flame | Days lit, the last seven days as dots, sessions in seven days against the quota, the rule, and the best run with the day it ended. Before the flame is lit, the count is left out and the note says how many more light it: "0 days lit" beside today's gold dot read as nothing counting. | `getFlameDetail` |
| This month so far | Quests, reps, time in quests, ground, XP, records, each against the same number of days of last month; then the month as a frieze. | `getPeriodFigures`, `monthWindows`, `getActivityDays` |
| Where the work went | The thirty days' muscle shares as one stacked bar, a verdict, a link to the balance page. | `getMuscleBalance`, `periodReps` |
| Level and shelf | The level bar (an `InkGauge`, gold on `$gold800`, its XP caption gold), the XP to the next level at this week's pace, the shelf count and the next achievement with how far it is. | `getUserLevelInfo`, `getWeekXpPerSession`, `nextOnShelf` |
| Buttons | Lifetime, Achievements n/27, Bosses n. | routes below |

The record's date is not stored: it is the first row that reached the standing best, which is
exactly when `checkForNewRecords` (a strict `>`) wrote it. That row's session is the one the date
links to. The date is a link inside the line rather than a second gesture on the row, because the
row already opens the movement and a long press would be found by nobody. A record older than a
year is written as its date with the year: "2 years ago" floored two years and eleven months.

Every hold and count on the Journal goes through `formatTargetValue` / `formatTarget` in
`db/targets.ts`, the same rule as the session, the quest screen and the exercise sheet: a hold under
a minute in seconds ("45s", "45 s" outside English), a clock from 60 s ("1:00"), and counts, reps
and XP alike, with the language's thousands separator (`formatCount`: "1,000", "1 000", "1.000").
The flame's day count is one of those counts, here, in the village and on the widget. A
key that pluralises on it gets the number twice, `count` to pick the form and `days` to print.
A session's or an outing's length is `formatDuration` ("12 min 17s", "12 min 17 s").

The page is read in one pass (`useJournalStats`) and, on focus, only when `getJournalVersion` says
something changed: sessions (count, last id, XP, record flags), the oath, the unlocks, or the day.
Pull-to-refresh always reads. Returning from a session used to re-run the whole read, 42 queries
on the JS thread during the back animation.

## Pages pushed from it

- **Lifetime** (`/journal/lifetime`): every figure over all time and over thirty days, side by side,
  with how it is counted, then the three session records (longest quest, most XP, most reps).
- **Achievements** (`/journal/achievements`): the full shelf with its filters, one Nocturne block
  per achievement, the earned ones in the accent and the rest with how far they are.
- **Balance** (`/journal/balance`): the stats page's own verdict sentence (`workVerdict`, one source
  for both pages), every muscle's share as a bar against the biggest, the pull deficit, and the
  quests for what is behind as plain lines. No badge and no second message: the old card said the
  same thing three ways, and with its drop shadow the page measured 24 ms a frame against
  Lifetime's 16 (re-measure after this change, on the same bench).
- **Bosses felled** (`/journal/bosses`): every boss campaign won, each opening its kill report. Under
  them, the ones still standing, each opening its campaign: a boss the hero has met (its fight exists)
  shows its painting and name, one never met an empty disc and "?", the met ones first (R135 in
  [data rules](../testing/data-rules.md)). The kill report's last line names the next boss only once met.
- **A session** (`/journal/[id]`): the quest log, or the kill report. See
  [session-details.md](session-details.md).

## History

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
include entries, the flame's window and the outings.
An empty history is "An empty page", never a button that sends the hero elsewhere.

## What left the page

The old stats tab stacked ten cards over five screens. Your Progress (two histograms whose badges
compared something other than the bars) is gone, and the sentence carries the month's gap in words.
The Total Workouts / Minutes / Avg Duration tiles became Lifetime. Your bests became the wall. The
6x7 calendar became the frieze. Achievements, the bosses, and the balance with its suggested quests
each became a page. The Next rung card moved into the quest log, where it names the rung the
session's movements are climbing.
