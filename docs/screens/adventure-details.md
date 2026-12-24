---
title: Adventure Details
type: screen
route: /adventures/[id]
status: active
updated: 2026-12-24
related: [adventures.md, quest-details.md, ../gameplay/adventures.md, ../gameplay/boss-fights.md]
sources: ["app/(tabs)/adventures/[id].tsx", "components/adventures/ShareAdventureButton.tsx"]
---

# Adventure Details (`/adventures/[id]`)

## Purpose

Adventure Details is the campaign hub. It shows:

- the **storyline**,
- the **ordered steps**,
- your **current progress**,
- and the **next quest** to complete.

## Main features on this page

- **Steps list**: see the journey broken into parts. A step draws its own art when it has some; else its quest's cover (`getStepArt`), so a hero's adventure shows the pictures of its quests, a photo included, and nothing is stored per step. A quest with no cover of its own draws nothing.
- **One word, "session"**: the hero never reads "step". The list is headed "Your 12 sessions" with the
  rhythm under it, theirs when they chose reminder days, else three a week (`SESSIONS_PER_WEEK`).
- **What each session trains**: a folded row names its muscles (`trainingFocus` of its one quest), and
  its screen-reader label says it too. Only the next session names its movements: further on, the rung
  may have moved.
- **Progress tracking**: completed vs current vs locked steps.
- **Start / Continue**: resume exactly where you left off.
- **Kit**: on the meta line, each piece of equipment the steps ask for, as written (`kitOf`). When the hero said
  they do not own one, **Start** first asks, and lets them go on: a hint, never a gate. A hero who never
  answered the equipment question is not asked.
- **What the last run changed** (`RunGains`, finished adventures with no run under way, and the final
  victory): the number of sessions, then up to three lines. The rung climbed comes first; a figure only
  compares two sessions of the same quest at the same level, outside a light week. A drop is never
  shown. Read back from the sessions of the run (`db/runGains.ts`), nothing is stored.
- **Suggested difficulty** (conceptually): help choose an appropriate challenge based on recent training.

## Visual rules

- The page opens on the gallery's big card (`ProgrammePoster`): title, "Session 5 of 12", bar and boss.
  Not begun, a programme's card says its weeks and sessions, as the gallery's does.
  A hero's own adventure keeps its title, share and pencil below the painting.
- Sessions are rows: marker or number, painting, title, muscles and length. The next one is on a
  lighter ground, with its movements at the hero's own rung (swaps included), its length and XP.
  During a run the walked sessions fold into one line ("Sessions 1 to 4 done", `adventure-done-steps`).
- The pinned button says the length: "Continue · ≈ 16 min". "See all programmes" sits under it only
  on a page opened from Home or the Journal, where the back arrow leads elsewhere.
- A session of this playthrough done today (`stepDoneToday`): "Done for today. The next one waits for
  you tomorrow." stands above the button, which turns to an outline. Nothing is blocked. The session's
  own quest screen, where the victory's "Continue" lands, says the same.
- A programme says under its heading that the same sessions come back and the hero is what changes.
- During a run the boss panel sits after the sessions, where the road ends.
- The boss panel boasts until it is hit, then says what the hero has taken from it. Each painting is
  framed on its face (`focusOf`).
- The last step of a boss adventure wears the BOSS tag.
- Finished, the page leads with the fallen monster, the gains, then "Restart"; the pinned button is
  "Choose my next goal" (`adventure-choose-next`).
- The step list should read like progression, not a second dashboard.
- The primary continue/start action should remain visually dominant.
- The difficulty text takes its colour from `DIFFICULTY_TEXT_TOKENS` (the chip stays neutral) and
  the "+N XP" figure is gold.
- A `StatusBand` (ink, status-bar height, never touchable) keeps scrolled steps from showing
  through under the clock.
- The step's narrative opens as a full-page panel: art on top, its title in a Récitatif, the story on
  ink, the seal to confirm.

## Typical user actions

- Start a new adventure.
- Continue the next step of an existing run.
- Review what’s coming next in the campaign.
- Stop the programme under way ("Arrêter ce programme"): an outline button (`adventure-leave`)
  after the last step, and "…" beside Continue on the gallery's big card (`adventures-leave`), both
  through `useLeaveAdventure`, shown only with an active run, behind a confirmation dialog that is not
  destructive. Nothing is shown as failed; the page goes back to its no-run state and the hero can
  start again from the first session.

## What happens next

Continuing an adventure sends you to the next **[Quest Details](quest-details.md)** page for that step, then into the **[Session](session.md)**.

Tapping the current step in the list does exactly what the Continue button does. A session only
advances the campaign when it carries the run step's id, and the row used to open the quest
without it: the quest could be finished forever while the step stayed current.

## Adventures the hero wrote

A share icon and a pencil sit in the header. The pencil opens the editor (`/adventures/edit?id=`). The
share icon (`adventure-share`, also on a retired or frozen adventure, since sharing reads and never
writes) always opens a dialog first, with what the file holds: `share_photos_*` (or `share_no_photo`),
then `share_steps_left_*` for steps that stay out, then `share_photos_left_*` for pictures that do not
fit; Share then opens the system share sheet with `<title>.bati.json`. Fewer than two steps
that can travel is a toast (`share_too_few`). The game's adventures have neither icon. When a step has lost its quest and
no run is under way, **Start** is replaced by one line (`adventures.missing_quest_own`, or
`adventures.missing_quest` for a game adventure). A hero quest step that would work the zone the hero is
sparing wears `adventures.zone_step` under its row.

## Boss adventures

Boss adventures are still made of steps like any other adventure, but the last steps are framed as a bigger climax.

## Implementation note

The details hub now uses tokenized dark surfaces and calmer row separators so the narrative, progress, and start action stay easy to parse.
