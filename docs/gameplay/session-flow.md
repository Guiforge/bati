---
title: Session Flow (Active Workout)
type: system
status: active
updated: 2026-07-18
related: [progression.md, adventures.md, ../design/design-system.md]
sources: [app/session.tsx, stores/session.ts]
---

# Session Flow (Active Workout)

> Merged from the former `SESSION.md` (product-facing screen design) and
> `QUEST_SESSION_SPEC.md` (technical spec) — one canonical page, no duplicate source of
> truth for the workout screen.

## Summary

The Session is the core experience — where the actual workout happens. It must be
**sport-focused first**, with RPG elements enhancing (not distracting from) the workout.
Completion is always **manual** (the user taps "Done" / "I'm done"): there is no silent
auto-transition out of an exercise, even when a timer reaches zero. The principle is
real-friction input — 2 real taps, not a passive countdown — so that a logged set means someone
was there for it.

---

## 🎮 Session Lifecycle

```text
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│   1. PRE-START (Quest Preview)                                  │
│      ↓                                                          │
│   2. ACTIVE EXERCISE ("The Battle")                             │
│      ↓                                                          │
│   3. REST PERIOD ("The Campfire") [if configured]               │
│      ↓                                                          │
│   4. REPEAT (2-3) for all exercises × rounds                    │
│      ↓                                                          │
│   5. VICTORY ("The Loot")                                       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📱 Screen Designs

### 1. Pre-Start Screen

**Purpose**: Preview what's coming, get mentally ready

```text
┌─────────────────────────────────────────────┐
│              ← Back                         │
├─────────────────────────────────────────────┤
│                                             │
│           [🖼️ Quest Hero Image]             │
│                                             │
│         ⚔️ IRON ARMS CHALLENGE ⚔️           │
│                                             │
│   "Forge your arms like a blacksmith        │
│    forges legendary weapons"                │
│                                             │
├─────────────────────────────────────────────┤
│   📊 QUEST STATS                            │
│                                             │
│   Rounds: 3     Exercises: 5     ~20 min    │
│                                             │
├─────────────────────────────────────────────┤
│   📋 EXERCISES                              │
│   ┌─────────────────────────────────┐       │
│   │ 1. Push-ups          12-15 reps │       │
│   │ 2. Diamond Push-ups   8-10 reps │       │
│   │ 3. Tricep Dips       10-12 reps │       │
│   │ 4. Bicep Curls       12-15 reps │       │
│   │ 5. Hammer Curls      10-12 reps │       │
│   └─────────────────────────────────┘       │
│                                             │
├─────────────────────────────────────────────┤
│          [🚀 START QUEST]                   │
└─────────────────────────────────────────────┘
```

**Thumb Zone**: Start button at bottom (Green Zone)

---

### 2. Active Exercise Screen

**Purpose**: Focus on the current exercise, clear instructions

```text
┌─────────────────────────────────────────────┐
│  ⏸️                    Round 2/3            │
│  ━━━━━━━━━━━━━━━━━●━━━━━━━━━━━━━━━━        │
├─────────────────────────────────────────────┤
│                                             │
│                                             │
│           [🎬 Exercise Animation]           │
│              (Looping GIF/Video)            │
│                                             │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│              PUSH-UPS                       │
│                                             │
│                 12                          │
│               REPS                          │
│                                             │
│         [How to do it ▼]                   │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│         [✅ DONE!]                          │
│                                             │
│    [◀️ -1]  Adjust  [+1 ▶️]                 │
│                                             │
└─────────────────────────────────────────────┘
```

#### For Time-Based Exercises

```text
┌─────────────────────────────────────────────┐
│                                             │
│              PLANK HOLD                     │
│                                             │
│               0:45                          │
│              remaining                      │
│                                             │
│   ━━━━━━━━━━━━━━━━●━━━━━░░░░░░░░░          │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│         [⏹️ STOP EARLY]                     │
│                                             │
└─────────────────────────────────────────────┘
```

**Key Elements**:

- **Progress Bar**: Segmented by rounds, shows current position
- **Animation**: Large, clear demonstration
- **Target**: HUGE number, impossible to miss. For reps, a small "Objectif" label sits above it
  (it reads "Objectif 13" once the hero moved the count, so the target never leaves the screen).
- **Last time and to beat** (`GhostLine`): "la dernière fois 12" is always there, and "· à battre
  16" beside it only when it is *under* the objective: the objective is the coach's rule (double
  progression, light week, return after a pause) and "to beat" is never offered above it. The
  number is `toBeat`, the wall's rule. Passing it stamps "Past your best" in place
  of the "to beat" half only; past an aged record (over 60 days, not matched this season) the stamp
  says "Past your season best".
- **One sentence** under it when the objective is under what the hero did last time: after a
  comeback or at the start of a new step. A number the hero
  set has none.
- **+10s**, on the first side of a hold done one side at a time: a round button beside the figure
  that makes *both* sides ten seconds longer, five times at most. The slot's target does not move,
  so the next rounds, the boss and the XP allowance read the quest's own; the longer time goes to
  the journal and the records like any hold past its target, and the weaker side is what counts.
  The length is read off the clock (`sideLength` in `src/perSide.ts`), so a recovered session keeps it.
- **Kick up**: an upside-down hold gives five seconds before its clock starts (`kickUpSeconds`), counted
  down in the figure's place with 3-2-1 and "go". They are never part of the hold or its record; Done, +10s
  and "Next side" wait. A pause taken before five seconds are held gives them again, so does the health
  notice; later, the seconds held are kept. Every other hold starts at once.
- **Done Button**: Large, in thumb zone, satisfying to tap

---

### 3. Rest Screen

**Purpose**: Recover, preview next exercise, option to skip

```text
┌─────────────────────────────────────────────┐
│                 REST                        │
├─────────────────────────────────────────────┤
│                                             │
│           [🏕️ Campfire Animation]           │
│                                             │
│                                             │
│                 0:28                        │
│                                             │
│   ━━━━━━━━━━━━━━━━━━━━━━━━━━░░░░░          │
│                                             │
├─────────────────────────────────────────────┤
│   NEXT UP:                                  │
│   ┌─────────────────────────────────┐       │
│   │  [🖼️]  Diamond Push-ups         │       │
│   │        8-10 reps                │       │
│   └─────────────────────────────────┘       │
│                                             │
├─────────────────────────────────────────────┤
│   [+10s]              [READY! →]            │
└─────────────────────────────────────────────┘
```

**Features**:

- Relaxing visual (campfire/forest theme)
- Clear countdown
- Preview of next exercise
- Quick actions: add time or skip

**A hold left running**: when the set just logged is a hold past `isSuspiciousHold` (over three
targets and over target + 2 minutes), the Adjust card asks "Held 6:02?" with two answers, keep it or
log the target. If the rest ends unanswered (countdown, "I'm ready", "See the results") the target
is logged through `updateLastResult`, so records, work units and the set's boss damage read it.
A quest with no rest after that set has nowhere to ask, so `completeExercise` logs the target on
the spot. "Keep it" is part of the crash-recovery snapshot (`longHoldKept`).
Done is also ignored for 700 ms after a new exercise appears, so a late tap meant for GO or "I'm
ready" cannot log a set. At 0 HP the boss is announced down and the crit and weak-point lines go.

**After the last set**: the same screen, titled "Check your last set" / "Vérifie ta dernière série", so
the final count can be corrected like every other one before the victory screen saves it. No
up-next card, no +time, no countdown and no beeps (nothing is coming, so no clock is shown). The
way on is "See the results", which also settles an unanswered runaway hold. Its clock still runs,
unseen: `FINAL_REST_SECONDS` (5 min) and the summary opens on its own, because the summary is what
saves the session, and a hero who walked away must not rest until the recovery snapshot expires.
The adjust row names the set it corrects. It exists only when the quest has a `restSeconds` (none
when that is 0), is skipped after a skipped or outdoor set, and its seconds are taken off the
session's duration.

---

### 4. Pause Overlay

**Purpose**: Take a break, options to continue or quit

**Two doors into it.** The pause button, and opening a movement's how-to from the running screen
or the rest: reading what a movement is stops the clock and closing it starts it again, so nobody
pays for not knowing the movement. The mockup below predates both the sound toggle and the
movement's art and description that the overlay now draws.

```text
┌─────────────────────────────────────────────┐
│                                             │
│           ░░░░░░░░░░░░░░░░░░░░░░░           │
│           ░                     ░           │
│           ░   ⏸️ PAUSED         ░           │
│           ░                     ░           │
│           ░   Time: 12:34       ░           │
│           ░                     ░           │
│           ░   [▶️ RESUME]       ░           │
│           ░                     ░           │
│           ░   [🔄 Restart round]░           │
│           ░                     ░           │
│           ░   [🚪 Quit quest]   ░           │
│           ░       (red)         ░           │
│           ░                     ░           │
│           ░░░░░░░░░░░░░░░░░░░░░░░           │
│                                             │
└─────────────────────────────────────────────┘
```

**Quit Confirmation**:

- "Are you sure? Progress will be lost."
- [Cancel] [Quit Anyway]

---

### 5. Victory Screen

**Purpose**: Celebrate, show rewards, collect feedback

```text
┌─────────────────────────────────────────────┐
│                                             │
│           🎆 QUEST COMPLETE! 🎆             │
│                                             │
│           [✨ Victory Animation ✨]          │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│   ⏱️ Duration      📊 Exercises    Streak │
│      18:32            15            5 days │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│   ⭐ +180 XP   ████████████░░ Level 5      │
│                                             │
│   🏰 The village grows! (overlay revealed)  │
│                                             │
├─────────────────────────────────────────────┤
│   How was it?                               │
│   [😅 Easy]  [😊 Good]  [😤 Hard]           │
│                                             │
├─────────────────────────────────────────────┤
│          [🏠 RETURN HOME]                   │
└─────────────────────────────────────────────┘
```

**Feedback Impact**: the answer moves the level an **adventure** proposes, one rung, and the
adventure screen captions the tag when it did. It takes 3 of the last 5 sessions saying the same
thing (`analyzeDifficultyProgression`), so one bad night changes nothing, and a hero who never
answers is never moved — a missing answer counts as "good".

- Easy ×3 → the next adventure step proposes one rung harder
- Hard ×3 → one rung easier
- Good, or no answer → unchanged

A **quest** keeps the level the hero set on it: nothing here overrides a choice they made by
hand. `suggestDifficultyFromSessions` is the single writer of this rule
([`db/difficultySuggestion.ts`](../../db/difficultySuggestion.ts)).

---

## ⚡ Interactions & Feedback

### Haptics

| Event | Haptic |
|-------|--------|
| Tap "Done" | Heavy impact |
| Timer tick (last 5s) | Light tick |
| Quest Complete | Success pattern |
| Boss hit that is critical, or a mid-session kill | `success` ([`hooks/useBossHitHaptics.ts`](../../hooks/useBossHitHaptics.ts)), once per hit: a correction of the last set does not repeat it. The last set's blow is left to the victory screen's own `success` |
| Add/remove rep | Light tap |

### Audio

| Event | Cue |
|-------|-----|
| Last 3 seconds of a countdown | `tick`, one per second |
| An effort starts | `go` |
| A timed effort ends | `done` |
| Change sides | `switch` |
| The session is saved | `end`, except after a stop for pain |

The three packs and the rules around them: the `Audio` paragraph at the end of the save section below.

### Animations

- **Rep Counter**: Bounces on tap
- **Progress Bar**: Smooth fill
- **Done Button**: Pulse effect before tap
- **Victory**: Confetti + XP bar fill

---

## 🔧 Technical Implementation

### State Management (Zustand)

```typescript
type SessionStatus = 'idle' | 'running' | 'resting' | 'paused' | 'finished';

interface SessionState {
  // Quest Data
  quest: Quest | null;

  // Progress
  status: SessionStatus;
  currentRoundIndex: number;
  currentExerciseIndex: number;

  // Timing
  startTime: number | null;
  totalPausedTime: number;
  timerStartTimestamp: number | null;
  timerDuration: number;

  // Results (accumulated during session)
  exerciseResults: ExerciseResult[];

  // Actions
  startSession: (quest: Quest) => void;
  pauseSession: () => void;
  resumeSession: () => void;
  quitSession: () => void;
  completeExercise: (resultValue: number) => void;
  skipRest: () => void;
  addRestTime: (seconds: number) => void;
}
```

### Timer Accuracy

```typescript
// Problem: setInterval drifts and stops in background
// Solution: Calculate from timestamps

function useAccurateTimer(duration: number, startTimestamp: number) {
  const [remaining, setRemaining] = useState(duration);

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTimestamp) / 1000;
      const newRemaining = Math.max(0, duration - elapsed);
      setRemaining(newRemaining);

      if (newRemaining <= 0) {
        clearInterval(interval);
        onComplete();
      }
    }, 100); // 10 FPS for smooth countdown

    return () => clearInterval(interval);
  }, [duration, startTimestamp]);

  return remaining;
}
```

### Screen Wake Lock

```typescript
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

// In session start
await activateKeepAwakeAsync();

// In session end or quit
deactivateKeepAwake();
```

### Database Integration

On "Finish", the session is committed to SQLite:

**`completed_sessions`**

- `questId` — link to the original quest
- `performedAt` — timestamp
- `durationSeconds` — `(Date.now() - startTime) - totalPausedTime`
- `userLevel` — snapshot of the user's difficulty setting

**`completed_exercises`**

- One row per exercise performed: `exerciseId`, `roundIndex`, `resultValue` (reps or seconds held)

Audio: five cues through `modules/bati-beeps`: `tick` for 3-2-1, `go` when an effort starts (end of a
rest, of a wait, of a side switch), `done` when a timed one ends, `switch` to change sides, `end` once
the session is saved, but not after a stop for pain. A warm-up with no gap between movements says `go` at each end and `done` on the
last. The hero picks one of three packs in Settings (`soundPack`, `constants/soundPacks.ts`): `wood` on a
new install, `beeps` (the old sounds, with an end of their own) for a hero from before the packs, and `soft`. The
files come from `scripts/generate-sounds.py`. It is a SoundPool on the media stream: the cues mix under
the hero's music without taking audio focus or the headset buttons, and a phone on vibrate still plays
them. Switched off by `soundEnabled`.

---

## 📱 Edge Cases

### App Backgrounded

- Timer continues calculating from timestamps
- Optional: auto-pause after 30 seconds

### App Killed

- **MVP**: Accept state loss
- **V2**: Persist state with Zustand middleware

### Android Back Button

- Trigger pause, not exit
- Confirm before quitting

### Notification During Session

- Don't interrupt workout
- Queue notifications for after session

---

## 🎨 Color Coding

Exercise background color based on muscle group:

- Arms: Pastel Pink
- Back: Pastel Blue
- Chest: Pastel Yellow
- Abs: Pastel Green
- Shoulders: Pastel Purple
- Legs: Pastel Orange

This creates visual variety and helps users quickly identify exercise types.

## Related

- [progression.md](progression.md) — what the victory screen grants (XP + derived village reaction)
- [adventures.md](adventures.md) — "no session is wasted" rule when a day's quest is skipped
