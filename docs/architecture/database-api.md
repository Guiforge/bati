---
title: Database API Reference
type: technical
status: active
updated: 2026-10-11
related: [technical-architecture.md, ../gameplay/progression.md]
sources: [db/index.ts, db/schema.ts, db/preferences.ts, db/resources.ts, db/crest.ts, db/crestRules.ts, db/milestone.ts, db/backup.ts]
---

# Database API Reference

> Complete reference for the Bati database layer (`db/` module).

---

## Table of Contents

1. [Overview](#overview)
2. [Achievements](#achievements)
3. [Adventures](#adventures)
4. [Boss Fights](#boss-fights)
5. [Buildings (Village)](#buildings-village)
6. [Completed Sessions](#completed-sessions)
7. [Exercises](#exercises)
8. [Goals](#goals)
9. [Plans](#plans)
10. [Preferences](#preferences)
11. [Quests](#quests)
12. [Resources](#resources--removed)
13. [Rest Suggestions](#rest-suggestions)
14. [Scheduling](#scheduling)
15. [Streaks](#streaks)
16. [User Level & XP](#user-level--xp)
17. [Utilities](#utilities)

---

## Overview

All database functions are exported from `db/index.ts`. Import like this:

```typescript
import { createCompletedSession, getQuestById, listExercises } from "@/db";
```

The database uses **Drizzle ORM** with **SQLite** (via expo-sqlite).

---

## Achievements

Track user milestones and unlock rewards.

### Types

```typescript
type AchievementCode =
  | "first_quest" | "streak_3" | "streak_7" | "streak_30"
  | "xp_1000" | "xp_10000" | "sessions_10" | "sessions_50"
  | "boss_slayer" | "village_builder";

interface AchievementProgress {
  code: AchievementCode;
  name: string;
  description: string;
  icon: string;
  progress: number;      // Current value
  target: number;        // Goal value
  percentage: number;    // 0-100
  isUnlocked: boolean;
  unlockedAt?: Date;
}
```

### Functions

| Function | Description |
|----------|-------------|
| `getUnlockedAchievements()` | Returns array of unlocked achievements |
| `getAllAchievementsWithProgress()` | Returns all achievements with progress info |
| `checkForNewAchievements()` | Checks and unlocks any new achievements |
| `unlockAchievement(code)` | Manually unlock an achievement |

---

## Adventures

Multi-quest campaigns with narrative and boss fights.

### Types

```typescript
type AdventureKind = "route" | "boss" | "event";

interface Adventure {
  id: number;
  name: string;
  kind: AdventureKind;
  difficultyCode: DifficultyCode;
  // ... more fields
}

interface AdventureRun {
  id: number;
  adventureId: number;
  status: "active" | "completed" | "abandoned";
  currentStep: number;
  totalSteps: number;
}
```

### Functions

| Function | Description |
|----------|-------------|
| `listAdventures()` | Get all available adventures |
| `getAdventureDetails(id)` | Get adventure with all steps |
| `startAdventureRun(adventureId)` | Start a new adventure run |
| `leaveAdventureRun(adventureId)` | Leave the active run (`left`); the boss keeps its HP |
| `getActiveAdventureRun(adventureId)` | Get active run for adventure |
| `getAnyActiveAdventureRun()` | Get the newest active adventure run (Home reads it, once per owner) |
| `activeRunProgress()` | Progress of every adventure with a run under way, newest first, one entry per adventure: what the gallery draws on each poster |
| `completeAdventureRunStep({ runStepId, completedSessionId, questId })` | Mark step complete. Refuses, writing nothing and returning the ordinary-training result, when the run is not active, the step's quest is not `questId`, or the step's status is not `"active"` |
| `setAdventureRunDifficultyOverride(runId, level)` | Set difficulty override |

---

## Boss Fights

Epic workout challenges with HP mechanics.

### Types

```typescript
interface BossFight {
  id: number;
  adventureRunId: number;
  bossName: string;
  totalHp: number;
  currentHp: number;
  weaknessMuscle: MuscleCode | null;
  resistanceMuscle: MuscleCode | null;
  isEnraged: boolean;
  isDefeated: boolean;
}

interface DamageResult {
  damage: number;
  isCritical: boolean;
  isWeakness: boolean;
  isResistance: boolean;
  currentHp: number;
  isDefeated: boolean;
  bossTokensEarned: number;  // 1 token per 100 HP
}
```

### Functions

| Function | Description |
|----------|-------------|
| `createBossFight(adventureRunId, quest)` | Create boss fight from quest |
| `getBossFight(adventureRunId)` | Get boss fight state |
| `checkEnrageState(adventureRunId)` | Check if boss should enrage |

---

## Buildings (Village)

Fantasy buildings that level up as you train.

### Types

```typescript
type BuildingType =
  | "campfire" | "tent" | "training_dummy"  // Tier 1
  | "archery_range" | "quarry" | "forge"    // Tier 2
  | "watchtower" | "castle_wall" | "armory" // Tier 3
  | "dragon_lair" | "heros_hall";           // Tier 4

interface VillageBuilding {
  type: BuildingType;
  level: number;
  xp: number;
  isUnlocked: boolean;
  tier: 1 | 2 | 3 | 4;
  associatedMuscle: MuscleCode;
}
```

### Functions

> **None of the write API this section used to list exists.** `addBuildingXp()`,
> `unlockBuilding()`, `processSessionBuildings()` and `getVillageStats()` were removed with the
> economy (roadmap §7, "decided — do not re-open"). The `village_buildings` and `village_stats`
> tables survive in the SQLite database, no longer in `db/schema.ts`, and nothing reads them, which is why the dev screen's "max out
> village" button was deleted: it wrote to both and changed nothing on screen.

The village is derived, so it is all reads. See [db/village.ts](../../db/village.ts):

| Function | Description |
|----------|-------------|
| `getVillageScene()` | Everything the screen needs, in one call |
| `getVillageBuildings()` | All 20 buildings, levels computed from the session journal |
| `getBuildingProgress(building)` | 0-100 toward the next level, or null when nothing counts |
| `getVillageTier(level)` | Which of the 12 illustrated tiers the hero's level lands in |
| `getTrophies(banners)` | Achievements and defeated bosses on one rack |

### Crest and milestone

Derived from the session journal like the rest of the village, all reads
([db/crest.ts](../../db/crest.ts), [db/crestRules.ts](../../db/crestRules.ts),
[db/milestone.ts](../../db/milestone.ts)):

| Function | Description |
|----------|-------------|
| `getCrest(now?)` | The hero's crest: first and second animal, stage, longest flame, rings, the evidence of the first eight sessions; null before the 8th session that counts |
| `crestAnimals(sessions, ...)` | The pure replay behind it (chronological, integer thresholds); the same result on both sides of a merge |
| `portraitOf(crest, animal, stage, now?)` | The portrait slug an animal on the crest wears: the rare coat (`longestFlame` Eternal), the `crestCoat` choice, the calendar and the device region, read once and handed to `portraitSlug`. The one reader of `crestCoat` |
| `portraitSlug(animal, stage, rareCoat, crestCoat, now, regionCode, delivered?)` | The pure rule of [db/crestCoat.ts](../../db/crestCoat.ts): young keeps its base, the rare beats winter under `auto`, `usual` cuts the rare and not winter, the ermine has no winter, a coat not in `DELIVERED_COATS` falls back on the base of the same stage |
| `rareCoatNews(after, shown, delivered?)` | The rare coat's card for "Tonight" (`coat:rare` in `bigFeastsShown`): won, adult or more at the centre, its portrait ships, not shown yet. Pure |
| `preferences.getCrestCoat()` / `setCrestCoat(choice)` | `auto` or `usual`; nothing written by default, an unknown value reads as `auto` |
| `nextMilestone(building, feeds)` | Sessions or outings until the building's next rank, from the mean of the last `MILESTONE_WINDOW` (5) that fed it |
| `pickSessionMilestone(buildings, feeds, fed)` | The building this session fed that rises soonest (the victory line) |
| `deedBarStart(building)` / `deedProgress(building)` | A deed bar's left end (the rung, never above the tally) and its 0-100 fill |

The stages are young, adult (`ADULT_AT` 40), venerable (`VENERABLE_AT` 200) and legendary
(`LEGENDARY_AT` 500). The preferences `crestAnimal` and `crestCoat` merge between devices
(`MERGED_PREFERENCES`); `bigFeastsShown` stays local.

---

## Completed Sessions

Track workout history and trends.

### Types

```typescript
interface CompletedSessionListItem {
  id: number;
  questId: number;
  questName: string;
  performedAt: Date;
  durationSeconds: number;
  xpEarned: number;
  hasNewRecords: boolean;
}

interface WeeklyTrend {
  weekKey: string;        // "2024-W01"
  weekStart: Date;
  sessionCount: number;
  totalMinutes: number;
  totalXp: number;
}

interface MonthlyTrend {
  monthKey: string;       // "2024-01"
  monthStart: Date;
  sessionCount: number;
  totalMinutes: number;
  totalXp: number;
}

interface TrendAnalysis {
  direction: "up" | "down" | "stable";
  percentChange: number;
}
```

### Functions

| Function | Description |
|----------|-------------|
| `createCompletedSession(data)` | Save a completed session |
| `listCompletedSessions(limit?)` | Get recent sessions |
| `getCompletedSessionById(id)` | Get session with exercises |
| `getRecentSessionHistory(limit?)` | Most recent sessions, all quests, oldest-first |
| `getQuestSessionHistory(questId, limit?)` | Most recent sessions for one quest, oldest-first |
| `markSessionWithNewRecords(id)` | Mark session has PRs |
| `deleteSession(id)` | Remove a session and undo what it stored (sets, trace, boss HP, campaign step); `"locked"` when its campaign has moved past it. XP and everything derived follow on their own. The app calls it through `forgetSession` (`stores/session.ts`), which also refreshes streak, quests and widgets |

---

## Exercises

Exercise catalog with muscles and equipment.

### Types

```typescript
interface Exercise {
  id: number;
  enName: string;
  frName: string;
  equipment: EquipmentCode;
  targetType: "reps" | "timed";
  baseTarget: number;
  muscles: MuscleCode[];
}
```

### Functions

| Function | Description |
|----------|-------------|
| `listExercises()` | Get all exercises |
| `getExerciseById(id)` | Get single exercise |
| `getExerciseHistory(ids)` | One `ExerciseGhost` per (movement, unit): `last`, `best`, `at`, `bestAt`, `seasonBest` and `recent` (the newest three sessions as `SessionMark`, hero-quest sessions left out) |
| `getExerciseSessionBests(id, type)` | Every session of one movement in one unit, oldest first, with its best set |
| `getMovementSheet(id, now)` (`db/movementSheet.ts`) | The movement page: one `MovementUnit` per unit, every point, record, start, recent, last three sessions. `chartWindow` cuts a range after reading the record staircase |
| `getPractice` (everything done, one row each), `measuredOf`, `totalOf`, `byMonth`, `byYear`, `yearsOf`, `fillRunBests`, `getCooperTests` / `setCooperTest`, `canTakeCooperTest`, `readCooperCandidate`, `prepareCooperRun` (`db/runs.ts`) | The Journal's running block and the 12 minute test, see [journal.md](../screens/journal.md#stats) |
| `getLastHits(records)` | The last set that reached each record: the date the wall, the records page and the sheet write |
| `progressiveTarget(input)` | `db/progress.ts`. The one birthplace of the target the app asks for (see `gameplay/progression.md`, "What a slot asks tonight") |
| `checkCapOffers(questId, slots, level)` | `db/capOffer.ts`. Slots that held the cap for 3 sessions, with the rung above |

---

## Goals

User fitness goals with weekly targets.

### Types

```typescript
type GoalType = "sessions_per_week" | "minutes_per_week" | "streak_days";

interface Goal {
  id: number;
  type: GoalType;
  targetValue: number;
  status: "active" | "completed" | "paused";
  createdAt: Date;
}

interface GoalProgress {
  goalId: number;
  weekKey: string;      // "2024-W01"
  currentValue: number;
  targetValue: number;
  isCompleted: boolean;
}
```

### Functions

| Function | Description |
|----------|-------------|
| `createGoal(input)` | Create new goal |
| `getActiveGoal()` | Get current active goal |
| `getAllGoals()` | Get all goals |
| `getGoalById(id)` | Get specific goal |
| `updateGoal(id, updates)` | Update goal |
| `updateGoalStatus(id, status)` | Change goal status |
| `getOrCreateWeekProgress(goalId)` | Get/create week progress |
| `getCurrentWeekCompletion(goalId)` | Get completion percentage |
| `recordSessionForGoal(goalId, minutes)` | Record session toward goal |
| `getGoalProgressHistory(goalId)` | Get all weekly progress |
| `goalTypeInfo` | Object with goal type metadata |

---

## Plans

Workout planning based on goals.

### Types

```typescript
interface PlannedSession {
  dayOfWeek: number;    // 0-6 (Sun-Sat)
  questId: number;
  questName: string;
  estimatedMinutes: number;
}
```

### Functions

| Function | Description |
|----------|-------------|
| `generatePlanForGoal(goalId)` | Create and schedule sessions |
| `previewPlanForGoal(goalId)` | Preview plan without saving |

---

## Preferences

User settings persistence.

### Available Preferences

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `villageName` | `string` | `""` | Onboarding village/profile name |
| `hasFinishedOnboarding` | `boolean` | `false` | Onboarding completion flag |
| `villageTour` | `boolean` | `false` | The Sage's tour of the village is under way; a kill resumes it |
| `language` | `"en" \| "fr"` | device language, fallback `"en"` | UI language |
| `avatarId` | `string` | first configured avatar (`guardian`) | Selected avatar |
| `customAvatar` | data URI \| `""` | absent | Photo the hero picked instead of an avatar, 256 px JPEG (`src/customAvatar.ts`); `""` once a preset replaced it, so the preset wins a merge. Synced and backed up |
| `customAvatarUri` | `string` | absent | Pre-`customAvatar` image picker cache path, device-local; converted at launch, then deleted |
| `trainingLevel` | `TrainingLevel \| null` | `null` | Answer from onboarding, used to size quests |
| `ownedEquipment` | JSON array \| `null` | `null` | `null` means never answered, which is not `[]` |
| `goalStarts` | JSON map, theme to a count | `{}` | Milestones the hero said they can already do ([paths.md](../gameplay/paths.md#tap-the-hardest-thing-you-can-already-do)) |
| `hapticsEnabled` | `boolean` | `true` | Haptic feedback |
| `soundEnabled` | `boolean` | `true` | The session sounds and the village's |
| `soundPack` | `"wood" \| "soft" \| "beeps"` | `"wood"` | Which voice the session sounds have (`constants/soundPacks.ts`). Carried by the backup, never merged. Migration 0093 wrote `"beeps"` for every hero already onboarded |
| `villagersEnabled` | `boolean` | `true` | Villager cameos, which carry the first-visit guides |
| `warmupEnabled` | `boolean` | `true` | Warm-up steps before the first exercise |
| `guidesSeen` | JSON array | `[]` | Which first-visit guides have been shown |
| `recentCameoLines` | JSON array | `[]` | Ring buffer, so the next cameo can avoid a repeat |
| `comebackGreetedAfter` | `string \| null` | `null` | Last gap already greeted, so it is greeted once |
| `backupFolderUri` | `string \| null` | `null` | SAF tree the hero granted for auto-backup |
| `savedSession` | serialized JSON | `null` | Crash/session recovery payload |

There is no column per setting: `user_preferences` is a key/value table, so adding one is a
helper pair here and a store field — never a migration. The store's default and the helper's
fallback have to agree, or the value visibly changes a beat after every cold start.

### Functions

| Function | Description |
|----------|-------------|
| `getPreference(key)` | Get preference value |
| `setPreference(key, value)` | Set preference value |
| `getAllPreferences()` | Get all preferences as object |

The `preferences` helper object in `db/preferences.ts` provides wrappers around these string values.
Defaults above follow current code, not old roadmap intent.

---

## Quests

Workout templates with exercises.

### Types

```typescript
type DifficultyCode = "easy" | "medium" | "hard";
type QuestTargetType = "reps" | "timed";

interface Quest {
  id: number;
  enName: string;
  frName: string;
  difficultyCode: DifficultyCode;
  rounds: number;
  restSeconds: number;
  exerciseRestSeconds: number;
  exercises: QuestExercise[];
}
```

### Functions

| Function | Description |
|----------|-------------|
| `listQuestTemplates(filters?)` | List quests with optional filters |
| `getQuestById(id)` | Get quest with exercises |
| `getQuestTemplateById(id)` | Get quest template only |
| `createQuestTemplate(data)` | Create new quest |
| `updateQuestMeta(id, updates)` | Update quest metadata |
| `setQuestExercises(questId, exercises)` | Set quest exercises |
| `deleteQuest(id)` | Delete a quest (a hero quest leaves a `deleted_content` tombstone, 0074) |
| `generateTarget(exercise, difficulty)` | Generate rep/time target |

---

## Resources — removed

This section documented `getResourceInventory`, `addResources`, `spendResources`,
`calculateSessionResources` and `getDifficultyMultiplier`. **None of those functions exist**, and
none ever shipped: `grep getDifficultyMultiplier` returns nothing. The `resource_inventory` and
`resource_transactions` tables are still in the SQLite database, no longer in `db/schema.ts`, and are read by no code at all.

Resources, Gold and boss tokens are a closed decision — see
[roadmap.md](../planning/roadmap.md) §7 and
[progression.md](../gameplay/progression.md)'s "What was removed, and why". The village is a pure
function of the session journal; XP is the only currency.

## Rest Suggestions

Smart rest day recommendations.

### Types

```typescript
interface RestSuggestion {
  shouldRest: boolean;
  reason: string;
  confidence: "high" | "medium" | "low";
  overtrainedMuscles: MuscleCode[];
  daysActiveStreak: number;
}
```

### Functions

| Function | Description |
|----------|-------------|
| `getRestSuggestion()` | Get detailed rest analysis |

---

## Scheduling

Planned workout sessions.

### Types

```typescript
type ScheduledSessionStatus = "pending" | "completed" | "skipped" | "missed";

interface ScheduledSession {
  id: number;
  questId: number;
  goalId: number | null;
  scheduledFor: Date;
  status: ScheduledSessionStatus;
}

interface ScheduledSessionWithQuest extends ScheduledSession {
  questName: string;
  questDifficulty: DifficultyCode;
  estimatedMinutes: number;
}
```

### Functions

| Function | Description |
|----------|-------------|
| `createScheduledSession(input)` | Create scheduled session |
| `getTodaysScheduledSessions()` | Get today's sessions |
| `getPendingScheduledSessions()` | Get all pending sessions |
| `getScheduledSessionsForWeek(weekStart)` | Get week's sessions |
| `getScheduledSessionsInRange(start, end)` | Get range of sessions |
| `markScheduledSessionCompleted(id, completedId)` | Mark completed |
| `skipScheduledSession(id)` | Skip a session |
| `rescheduleSession(id, newDate)` | Reschedule session |
| `deleteScheduledSession(id)` | Delete session |
| `markMissedSessions()` | Auto-mark past sessions as missed |
| `scheduleWeekFromGoal(goalId, weekStart)` | Schedule week from goal |

---

## Streaks

Consistency tracking. `current` counts **days the flame stayed lit**, not days trained: a day
counts while the trailing 7-day window holds the hero's weekly quota of sessions, or the week
before it did. See [gameplay/progression.md](../gameplay/progression.md#flame-consistency-streak).

### Types

```typescript
interface StreakInfo {
  current: number;   // days lit, rest days included
  best: number;      // longest run ever held
  isActive: boolean; // === current > 0
  lastWorkoutDate: string | null; // ISO date, "YYYY-MM-DD"
}

const DEFAULT_WEEKLY_QUOTA = 2; // WHO baseline; a weekly_sessions oath overrides it
// Lives in constants/weeklyTargets.ts, next to WEEKLY_TARGETS, so screens can read it without SQLite.
```

### Functions

| Function | Description |
|----------|-------------|
| `getStreakInfo()` | Current flame, from cache when it is still valid |
| `getCachedStreak()` | Cached value, or `null` if written on another day or under another quota |
| `calculateAndCacheStreak()` | Recalculate from the journal and cache |
| `updateStreakAfterSession()` | Recalculate after a workout |
| `calculateStreakFromSessions(dates, quota, now?)` | Pure core, injectable clock — what the tests drive |

---

## User Level & XP

Experience and leveling system.

### Types

```typescript
interface UserLevelInfo {
  level: number;
  title: { en: string; fr: string };  // localised, one per level
  totalXp: number;
  currentLevelXp: number;
  xpToNextLevel: number;
  xpProgress: number;                 // 0-100
}
```

### Level Titles

**One title per level, not a band.** `db/userLevel.ts` keys 1→20 individually — Apprentice,
Novice, Trainee, Squire, Warrior, Fighter, Veteran, Champion, Elite, Master, Grandmaster, Legend,
Mythic, Titan, Demigod, Hero, Paragon, Ascended, Immortal, Divine — and everything past 20 stays
`Divine`, without the number: every surface shows the level beside the title, and "Level 44 · Divine
44" said it twice. This page previously showed bands ("1-4 Novice", "30+ Immortal") that never matched
the code.

### The curve

Cumulative thresholds `50·n·(n−1)` up to level 20 (19 000 XP), then a flat 2 000 XP a level with
no cap. At the ~300 XP an honest session pays (see
[progression.md](../gameplay/progression.md)), level 20 is roughly 63 sessions.

### Functions

| Function | Description |
|----------|-------------|
| `getUserLevelInfo()` | Get complete level info |
| `getTotalXp()` | Get total XP earned |
| `getTotalStats()` | Get sessions, minutes, XP |
| `getLevelTitle(level)` | Get title for level |
| `getXpForLevel(level)` | Get XP required for level |
| `calculateUserLevelFromXp(xp)` | Calculate level from XP |

---

## Utilities

### Muscle Balance

```typescript
import { getMuscleBalance, getMuscleStats } from "@/db/muscleBalance";

// Get balance for time period
const balance = await getMuscleBalance("30d");
// Returns: { muscle: MuscleCode, percentage: number, volume: number }[]

// Get weak areas
const weak = await getWeakMuscles("30d");
// Returns muscles below 15% of volume
```

### Personal Records

```typescript
import { checkForNewRecords, getMovementRecords } from "@/db/personalRecords";
import { getRecordWall, getSessionBests } from "@/db/journal";

// Check for new PRs after session
const records = await checkForNewRecords(completedSessionId);

// The Journal's wall: recent movements, each with its record, the day it fell and the last result
const wall = await getRecordWall(4);

// Longest quest, most XP and most reps in one session (the Lifetime page)
const bests = await getSessionBests();
```

### Duration Estimation

```typescript
import { estimateQuestSeconds, formatDuration } from "@/db";

// Estimate quest duration
const seconds = estimateQuestSeconds(quest);

// Format for display
const display = formatDuration(seconds, language); // "15 min", "12 min 17s" ("12 min 17 s" in French)
```

---

## Database Schema

The database uses these main tables:

| Table | Purpose |
|-------|---------|
| `exercises` | Exercise catalog |
| `exercise_muscles` | Exercise → muscle mapping |
| `quests` | Quest definitions |
| `quest_exercises` | Quest → exercise mapping |
| `adventures` | Adventure campaigns |
| `adventure_steps` | Adventure quest sequence |
| `adventure_runs` | Active adventure progress |
| `boss_fights` | Boss fight state |
| `completed_quest` | Completed session records |
| `completed_exercises` | Per-exercise results |
| `user_preferences` | User settings |
| `village_buildings` | Building progress |
| `resource_inventory` | Resource amounts |
| `achievements` | Achievement progress |
| `goals` | User fitness goals |
| `goal_progress` | Weekly goal progress |
| `scheduled_sessions` | Planned workouts |

---

*For more details, see the source files in `db/` directory.*
