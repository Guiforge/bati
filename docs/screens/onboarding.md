---
title: Onboarding
type: screen
route: /onboarding
status: active
updated: 2026-12-30
related: [home.md, ../design/audits/2026-10-11-onboarding.md]
sources: [app/onboarding/index.tsx, app/onboarding/presentation.tsx, components/onboarding/VillageTour.tsx, components/settings/CloudRestoreLink.tsx, constants/onboarding.ts, stores/user.ts]
---

# Onboarding

## What it is for

The first launch: one screen, then the village itself, where the Sage says the one thing to know.
No account, no permission request, no payment. It teaches by standing in the place, not by
describing it: features wait for the day they are useful.

## Steps

| Step | Where | What it says or asks | Way out |
|---|---|---|---|
| 1 | `/onboarding/presentation` | One sentence, one button, and "Retrouver mon héros" | Forward, or restore |
| 2 | `/`, `VillageTour` | "Voici ton village": its name, 3 to 20 characters, already drawn from `VILLAGE_NAMES` | Forward |
| 3 | `/`, `VillageTour` | The rule: each session builds the village. Push-ups *build* the Forge: on day one it is not there yet | Forward |
| 4 | `/`, `VillageTour` | Whether the hero already trains and what the answer is for, with one safety line that opens the safety page | An answer |
| 5 | `/`, `VillageTour`, `FirstSession` | What a session is, on a real one: its card, picked with the answer just given, and the button that starts it | The session starts, or "Passer" to the village |

Every step of the tour shows four dots, how long this is, and "Passer", which goes to the last question (it holds the safety line and saves the
name), then out: no level is written.

A hero who skips finds the sessions at the foot of the village, and the Sage's guide (`guide_home`)
points at them, only while no session is done. The first quest is the recommended card.

**Nothing is locked.** The tab bar is there during the tour: a hero who leaves for another tab
finds the Sage where they left him.

## What each step writes

- **Leaving step 1** (`startTour`): a drawn village name, `villageTour` and
  `hasFinishedOnboarding`. The app is the hero's from there: a kill during the tour resumes it, and never
  brings the first screen back.
- **Village name**: `setVillageName`, editable in Settings.
- **Starting point** (step 4): `preferences.setTrainingLevel`, editable in Settings. It sets where a
  quest never played starts, by the one rule in
  [progression.md](../gameplay/progression.md#where-a-quest-starts), which quests are offered
  (`getEligibleQuestIds`), and whether the warm-up may jump (`startsGently`). For the dose, no
  answer is treated like the gentler one while the journal holds fewer than three sessions
  (`isStartingOut`).
- **The end** (`endTour`): `villageTour` goes off.

The home renders nothing until `hasFinishedOnboarding` is read true. Expo Router mounts the opening tab
behind the splash before the root layout can redirect, and a guide said there is spent unread.

## Coming back to a hero

"Retrouver mon héros" sits on the first screen on purpose: a restore replaces the name and the
level the next screens would ask for. It opens one choice, "Où est ton héros ?":

- **A backup file** (`useBackup().runImport`): the system file picker, then, for an encrypted
  backup, its password or its 12 words (accents optional), then an offer to keep that password
  for the next backups. Lands on Home.
- **The cloud** (`CloudRestoreLink`): Nextcloud, a WebDAV server or a synced folder. Connecting
  and giving the backup password is all it asks; the sync that follows finds the other device
  ahead and `SyncPrompt` offers its version. A server with nothing on it is refused and
  disconnected again.

A phone with a system backup (Google's, Seedvault) may bring the database back by itself; a
phone without one has only these two ways.

## What comes after, and when

- After the first session: the level and XP in the strip, the village's drawer, the last-session
  card, the programmes' door, the village guide, and one card that says what a programme is
  (`ProgrammeCard`, `src/programmeOffer.ts`): once, until it is followed or closed, never past five
  sessions nor to a hero who began a programme.
- Session or programme is never a lesson: the head of the Train tab says what each is, side by side
  (`TrainSwitch`). A guide on the village waits for a touch, it no longer leaves by the clock.
- The flame is explained to who touches it (`village.flame_why`).
- The reminder offer appears once a first session exists. Android's notification permission is
  asked from Settings, never during onboarding.
- Location is asked when a first outing starts.
- "Mon héros à l'abri" (the backup nudge) waits for five sessions.

## Visual rules

- The tour is the villagers' own bubble at the foot of the living map, never a page over it.
- One filled button per step; the two answers of step 4 are equal, so neither is filled.
- Every step fits 360x640 dp at a 130 % font scale, and the name keeps its field and button above a
  soft keyboard.
