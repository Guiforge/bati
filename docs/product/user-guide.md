---
title: Product Guide
type: product
status: active
updated: 2026-10-18
related: [vision.md, feature-overview.md, ../screens/README.md, ../gameplay/progression.md]
sources: [app/_layout.tsx, app/(tabs)/index.tsx, app/(tabs)/village.tsx]
---

# Bati — Product Guide (Non‑Technical)

> Train like a hero, build like a king.

This document explains **what Bati does** and **what each page is for**, using plain language. It avoids implementation details (no code, no tech stack).

---

## What Bati is

**Bati** is a mobile fitness app that turns workouts into a light fantasy RPG journey.

- You complete short, structured workouts called **Quests**.
- You earn **rewards** after each workout.
- Those rewards automatically grow your **Village** (no complex management).
- You can follow multi‑workout storylines called **Adventures**, sometimes ending with a **Boss**.

---

## Core loop (the experience in one line)

Pick a Quest → Train → Earn XP → Your village reacts → Repeat

---

## Key concepts (terminology)

- **Quest**: A workout template (a sequence of exercises). One quest = one workout session.
- **Session**: The moment you’re actively doing a quest (the “workout run”).
- **Adventure**: A story campaign made of several quests chained together.
- **Boss**: A special kind of adventure that feels like a finale.
- **XP & Level**: Progress earned by training. XP increases your level, which grows the village.
- **Village**: Your “fitness fingerprint” shown as one growing fantasy scene — no resources, no buildings to manage.
- **Journal**: Your training history, stats, and progress.
- **Tonight's quest**: Home picks one thing to offer — the quest that advances your Oath, or one covering a lagging muscle — and starts it in one tap.
- **Oath (Serment)**: The single objective you choose to work toward (a streak, a number of sessions, an exercise record).

---

## What you earn (rewards)

After workouts, Bati rewards you with:

- **XP**: makes your hero level up, which grows the village.
- **A village reaction**: your training also shows up as overlays on the village (streak flame, dominant sport, boss banners) — see [progression.md](../gameplay/progression.md).

**Important design rule:** village growth is automatic. You don’t “manage” a town—your training decides.

---

## Main features (what the app lets you do)

### 1) Do structured workouts (Quests)

- Browse quests.
- See what a quest contains (exercises, rounds, estimated time).
- Choose a difficulty.
- Start the workout and record completion.

### 2) Follow story campaigns (Adventures)

- Browse adventures.
- Start an adventure run.
- Complete quests step‑by‑step.
- Continue where you left off.

### 3) Track progress (Journal)

- View recent workouts.
- Review detailed results of a past session.
- See progress summaries like levels and training balance.

### 4) See your village (Village)

- A visual representation of your progress and rewards.

### 5) Be told what to train tonight

- Home offers one quest: the one that advances your Oath, or one covering a lagging muscle.
- Tapping it starts the session. No second screen to confirm on.
- If you have been training hard for days, a quiet line suggests an easier day. It never blocks you.

### 6) Set an objective (Oath)

- Swear one objective at a time — a ready-made challenge or a custom target.
- Track its progress on Home; fulfilling it is celebrated with a bonus on the victory screen.

### 7) Go outside (Expeditions)

- Tap a tile in the Quick actions row on Home: a walk, a run or a ride. It starts at once.
- The goal is written on the tile. Tap it, or long-press the tile, to pick a duration or a
  distance. The phone buzzes once when you reach it.
- Come back to the ground covered, your pace, the route drawn on screen, and leagues on the High Road.
- Ten places wait along the High Road, from one league to five hundred. Reach one and the victory
  screen shows it; find them again in the village, on the High Road.
- The map behind the route is a switch in Settings, off by default: the app makes no network
  request until you turn it on, and the route is drawn on a plain background without it. On, the
  map host learns roughly where you went, and the privacy policy spells out exactly what that means.

### 7b) Write down a session Bati did not see, and go out without GPS

- **Journal > History > "Ajouter une séance passée"**, or the reminder's first button. Pick the
  type (workout, walk, run, ride), the day (up to seven days back, one per day), when you finished
  and how long (20, 30, 45, 60, 90 minutes or your own). It keeps the flame, counts for the oath,
  pays the XP of 15 minutes (75) and never touches the boss, the records or the progression. It is
  marked "saisie à la main" wherever it shows, and it can be corrected or removed from its page.
  Five soft refusals say what to change: too far back, one already that day, under 10 minutes or over
  4 hours, overlapping a session Bati measured, or a distance too fast for the type.
- **"GPS : oui / non"** on an outing's goal sheet. With it off Bati asks for no position, times the
  outing by the clock and shows a "Sans GPS" badge; the recap offers "Ajouter la distance". The time
  counts (flame, XP, up to two hours a day), the leagues only once you type the distance. Holding
  the finish button opens "Terminer la sortie ?", where you can take off the minutes the timer ran
  too long, never add any. That length is the one the journal, the XP and Health Connect read, and
  it is settled once the outing is finished.

### 8) Be reminded on your days (Reminder)

- Settings > Reminder: choose your days and one hour. Bati reminds you once on those days, unless
  your session is done or it advises rest. Off until you turn it on; the notification permission
  is asked then, never at launch.
- On the notification: **Fait ailleurs ?** (opens the Journal's form for that day; only once a
  first session is done in Bati, since the journal starts there), **In 1 hour** (once) and
  **Pause 7 days**. A tap opens Home.
- Home offers it once after your first session, and asks after three reminders went by untouched
  whether they land well. Nothing else, and never a count of days missed.
- Two known limits:
  - **Phone and tablet:** a session done on one device reaches the other at the next sync, so the
    other may still ring. Keep the reminder on one device.
  - **Force-stop, battery savers** (some Xiaomi, Huawei, Samsung): Android drops the alarms until
    the app is opened again. Settings says so when a reminder that should have rung is missing, and
    links to the app's settings and dontkillmyapp.com.

---

## Pages & navigation guide (what each page is for)

Below is a practical “map” of the app, written for non‑technical readers.

### Navigation map (with links)

Start here:

- [Onboarding](../screens/onboarding.md) → [Home](../screens/home.md)

Daily training paths:

- [Home](../screens/home.md) → [Quests Gallery](../screens/quests.md) → [Quest Details](../screens/quest-details.md) → [Session](../screens/session.md) → [Journal](../screens/journal.md)
- [Home](../screens/home.md) → [Adventures Gallery](../screens/adventures.md) → [Adventure Details](../screens/adventure-details.md) → [Quest Details](../screens/quest-details.md) → [Session](../screens/session.md)

Progress & rewards:

- [Home](../screens/home.md) → [Village](../screens/village.md)
- [Journal](../screens/journal.md) → [Session Details](../screens/session-details.md)

Preferences:

- [Home](../screens/home.md) → [Settings](../screens/settings.md)

### Features by page (quick reference)

- **[Onboarding](../screens/onboarding.md)** → first-time setup: language, avatar, village name.
- **[Home](../screens/home.md)** → continue adventure, quick links, progress snapshot.
- **[Quests Gallery](../screens/quests.md)** → browse workouts, narrow choices, pick a quest.
- **[Quest Details](../screens/quest-details.md)** → understand the workout, choose difficulty, start.
- **Expedition (session)** → live distance, moving time, pace; buzzes at the goal; recap map after.
- **[Adventures Gallery](../screens/adventures.md)** → browse campaigns (route/boss/event).
- **[Adventure Details](../screens/adventure-details.md)** → see steps, progress, start/continue next quest.
- **[Adventure Editor](../screens/adventure-editor.md)** → write, edit or retire an adventure of your own.
- **[Session](../screens/session.md)** → do the workout, rest/pause, finish and earn rewards.
- **[Journal](../screens/journal.md)** → stats + history, open past sessions.
- **[Session Details](../screens/session-details.md)** → per-session report (your “receipt”).
- **[Village](../screens/village.md)** → visual progress from training.
- **[Settings](../screens/settings.md)** → language and preferences.
- **[Credits](../screens/credits.md)** → acknowledgements.

### Onboarding

**Purpose:** help first‑time users set up quickly.

- **Welcome / Start** (`/onboarding`)
  - Introduces the app and begins setup.
- **Presentation** (`/onboarding/presentation`)
  - Explains the vibe and how the app works at a high level.
- **Choose Avatar** (`/onboarding/choose-avatar`)
  - Pick your character identity.
- **Village Name** (`/onboarding/village-name`)
  - Name your village (your “kingdom” / profile flavor).

### Home

**Purpose:** the dashboard to jump back into training.

- **Home** (`/`)
  - One strip at the top: your level, XP, and the village's crest (tap it to visit).
  - The one session on offer tonight, full screen: one tap on Start, or Details to look first.
  - Your Oath along the foot of the scene, with the rung of the ladder you are on.
  - Quick actions under it: a walk, a run or a ride with its goal on the tile, and your last
    quest again. Lifetime stats live in the Journal.

### Quests (workouts)

**Purpose:** browse and start individual workouts.

- **Quests Gallery** (`/quests`)
  - Lists available quests.
  - Helps you find workouts that match your needs.
- **Quest Details** (`/quests/[id]`)
  - Explains what the quest contains.
  - Lets you choose difficulty and start the session.

### Adventures (campaigns)

**Purpose:** do a multi‑quest storyline.

- **Adventures Gallery** (`/adventures`)
  - Lists adventures and highlights what kind they are (standard route / boss / event).
- **Adventure Details** (`/adventures/[id]`)
  - Shows the steps of the campaign.
  - Lets you start or continue your run.
  - Guides you to the next quest step.

### Session (active workout)

**Purpose:** execute the workout.

- **Session** (`/session`)
  - Runs the quest exercise‑by‑exercise.
  - Supports rests and pausing.
  - Ends with a completion moment that records results and rewards.

### Journal (history + stats)

**Purpose:** understand your consistency and progress.

- **Journal** (`/journal`)
  - **Stats**: summaries of your progress (level, balance, suggestions).
  - **History**: a timeline of completed sessions.
- **Session Details** (`/journal/[id]`)
  - A detailed report of one completed session.
  - Useful for checking what you did, how long it took, and results per exercise/round.

### Village

**Purpose:** see the “RPG reward layer” of your training.

- **Village** (`/village`)
  - Visualizes your progress as a growing village.
  - Reinforces the “train → earn → build” loop.

### What Home offers next

**Purpose:** one thing to do right now, on Home.

- An adventure in progress, else the quest that advances your Oath, else one for a lagging muscle,
  else the gallery.
- The button starts the session; the scene above it shows what you are about to train.
- A rest suggestion, when one applies, is a line under it — advice, never a gate.
- Your chosen objective lives in the oath strip. Home serves it; it does not replace it.

### Settings

**Purpose:** personalize the experience.

- **Settings** (`/settings`)
  - Adjust preferences (for example language).
  - The reminder: switch, days, hour, pause, and a preview of the next and the last one.

### Credits

**Purpose:** acknowledgements.

- **Credits** (`/credits`)
- **Open source licences** (`/licenses`), reached from Credits: every library with its licence.

### Dev tools (internal)

**Purpose:** development/debug utilities.

- **Dev** (`/dev`)
  - Not intended for normal users.

---

## Why no calories? (Pourquoi pas de calories ?)

Bati shows no calorie count, no meal log and no weight goal. A calorie number is the mechanic most
likely to hurt someone who has a difficult relationship with food, and it is a poor measure of a
bodyweight session anyway. Bati counts what you did (reps, time, distance) and what it earned you.
The roadmap refuses it on purpose, see the body-image guardrail.

*Pourquoi pas de calories ? Bati n'affiche ni calories, ni repas, ni objectif de poids : ce chiffre
fait du mal à ceux qui ont un rapport difficile à la nourriture, et il dit peu d'une séance au
poids du corps. Bati compte ce que tu as fait.*

---

## What’s “core” vs “extra” (how to explain Bati in 15 seconds)

If you need a simple pitch:

- **Core:** Bati is a workout app with structured sessions (quests) and progress tracking.
- **Motivation layer:** it wraps the routine in a fantasy journey (adventures + village growth) so you want to come back.
- **Simplicity rule:** no complicated choices—your effort automatically turns into progress.

---

## Supported languages

Bati supports **English** and **French**.
