---
title: Session Details
type: screen
route: /journal/[id]
status: active
updated: 2026-12-28
related: [journal.md, session.md, ../gameplay/statistics-progress.md, ../gameplay/boss-fights.md]
sources: ["app/(tabs)/journal/[id].tsx", components/journal/QuestLog.tsx, components/journal/KillReport.tsx, db/journal.ts]
---

# Session Details (`/journal/[id]`)

One route, two pages: the **quest log** for any session, and the **kill report** when the session
is the one that felled a boss (the last step of a finished boss campaign). The history row and the
Bosses felled page open the same page for the same kill.

Both follow the Journal's design (see [journal.md](journal.md)), from the design project "Journal
Bati", option 3b drawn on the 3c colours. Neither starts anything: every button opens the quest or
the adventure, and the hero starts it there.

## The quest log

1. **The plate**: the painting of the quest (4:3 of `min(width, 520)`, 150 dp tall when the quest
   has none) fading into the ground, a gold date kicker ("YESTERDAY AT 11:58", in Noto Sans, upper case), the
   title in a Récitatif, then "Hard · 3 rounds · 10 min". Without a painting the plate is a
   framed `$surface` panel (1 px `borderStrong`) with breathing room above the kicker.
2. **A record fell**, when one did: the one raised panel of the page, with the value, what it
   beat, and the number that beats it next time (`getFallenRecords`). On a first attempt it says
   "A first record", since nothing fell.
3. **Where it sits**: this run's place among every run of the quest, by reps, or among every
   outing, by ground, with all the runs drawn as bars (`getQuestStanding`), the best with its date,
   and, below the best, how far under it this run is. Absent on a first run.
4. **What it worked**: the quest screen's knight, lit by the movements really done (`sessionMuscles`),
   one skipped lights nothing. Absent on an outing.
5. **What it moved**: the XP (in gold, with the gold `InkGauge` level bar, on the latest session only, since the level is
   today's), the reps sent to the village (with the hold rule, "holds at 1 per 3 s", when the
   session had a hold), the muscle whose thirty-day share moved most
   (`getMuscleShift`), and the rung its movements are climbing (`getSessionRung`). Once that rung is earned and it
   forks, the line names the other movements it opens too, in the exercise page's words ("The same
   rung also leads to Pike Push-Up, Diamond Push-Up."). An outing says
   what ground pays for instead.
6. **The rounds**, one line per movement: the sets in order, the target, gold when every set cleared
   it and a quiet number for the set that missed. Each line opens the movement. An outing shows its
   trace, moving time, climb and pace instead, and opens the map.
7. Notes, then "Take this quest again". "Remove from the journal" is an outline button with a red
   edge (the raw red: the Journal theme remaps `$error`). The XP figure is gold.

### A session the hero wrote down

Titled by its name, with "saisie à la main" under the title; the figures are the duration, the
distance when there is one, and the XP, in place of the pace, the records, the sets and the boss.
"Corriger" (outline, above "Remove from the journal") reopens the form on the entry, every field
corrected but the XP; removing it says the XP leaves with it and that it stops counting for the
flame and the oath. An outing nothing witnessed gets "Ajouter la distance", then "Corriger la
distance" and "Retirer la distance" once typed; the pace is hidden beside a typed distance.

## The kill report

1. **The defeated painting**, "Felled · September 15, 2026", the boss, and "An adventure of 4
   quests, over 9 days".
2. **Its health**, drawn at zero.
3. **The last blow**: the movement, its value and round, and the health it took. Read from the
   damage log, which records every hit with its session and movement; the round is recorded since
   `0061`. A hit logged before that names the movement without its set, and the campaign's own
   closing blow (`finishBossFight`) is named as the end of the campaign.
4. **What hurt it**: damage per movement over the whole campaign, with the note that weak spots
   and critical hits change what a rep is worth.
5. **What it left**, then "Face it again".

`getKillReport` scopes the damage log to the campaign run the session belongs to, because a rematch
reuses the same fight row.
