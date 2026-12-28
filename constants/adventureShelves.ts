import { ADMIN_CREATOR, type QuestTargetType } from "@/db/schema";

/**
 * The game's programmes: an adventure built for one training goal, twelve sessions long.
 *
 * Keyed by `enTitle`, like `PATH_NAMES` (db/paths.ts): ids are seeding order. The gallery gives a
 * programme its poster and draws every other adventure of the game as a short one, so a title
 * missing here is a smaller row, never an adventure that disappears. Display only: it touches
 * neither the sync nor the shared files.
 */
export const PROGRAMMES: Readonly<Record<string, string>> = {
  "The Highest Branch": "pull_up",
  "The Last Nail": "upper_body",
  "The Evening Lanterns": "yoga",
  "Above the Branch": "pull_up",
  "More Stubborn Than Steel": "upper_body",
  "On Your Hands": "calisthenics",
  "Head Down": "calisthenics",
  "On One Hand": "calisthenics",
};

/**
 * The chapters after the first: which adventure comes before, and the one thing in the journal that
 * opens it without having played that one (three sets of `movement` at `value` in a session, or a
 * clean session on a rung above, see `listChapters`). A chapter is advice about the order, not a
 * lock: every quest already serves the hero their own rung.
 */
export const SERIES = {
  "Above the Branch": {
    chapter: 2,
    after: "The Highest Branch",
    opens: { movement: "Dead Hang", type: "time", value: 20 },
  },
  "More Stubborn Than Steel": {
    chapter: 2,
    after: "The Last Nail",
    opens: { movement: "Push-ups", type: "reps", value: 8 },
  },
  "Head Down": {
    chapter: 2,
    after: "On Your Hands",
    opens: { movement: "Wall Handstand", type: "time", value: 30 },
  },
  "On One Hand": {
    chapter: 3,
    after: "Head Down",
    opens: { movement: "Free Handstand", type: "time", value: 30 },
  },
} as const satisfies Record<
  string,
  {
    chapter: number;
    after: string;
    opens: { movement: string; type: QuestTargetType; value: number };
  }
>;

/**
 * How a cover is drawn on the big card and in its row. Points of view on the shipped painting, no
 * new file. `onArt`: the painting has a calm, dark top-left corner the words can sit on. `frame`
 * zooms that card's image; `thumb` is where the square row thumbnail looks.
 */
export const COVERS: Readonly<
  Record<
    string,
    {
      onArt?: true;
      frame?: { width: `${number}%`; height: `${number}%`; left: `${number}%`; top: `${number}%` };
      thumb?: { left: `${number}%`; top: `${number}%` };
    }
  >
> = {
  "The Last Nail": { onArt: true, thumb: { left: "66%", top: "62%" } },
  // Zoomed, so the hero moves right of the words.
  "The Highest Branch": {
    onArt: true,
    frame: { width: "155%", height: "155%", left: "-6%", top: "-4%" },
    thumb: { left: "48%", top: "6%" },
  },
  "The Evening Lanterns": { thumb: { left: "50%", top: "45%" } },
  "More Stubborn Than Steel": { thumb: { left: "52%", top: "62%" } },
  "Above the Branch": { thumb: { left: "30%", top: "40%" } },
  "On Your Hands": { onArt: true, thumb: { left: "92%", top: "70%" } },
  "Head Down": { thumb: { left: "50%", top: "60%" } },
  "On One Hand": { thumb: { left: "80%", top: "60%" } },
  "The Squire's Path": { thumb: { left: "18%", top: "70%" } },
  "The Scout's Trial": { thumb: { left: "78%", top: "30%" } },
  "The Iron Lord's Conquest": { thumb: { left: "65%", top: "40%" } },
  "The Lumber Route": { thumb: { left: "70%", top: "62%" } },
};

/** Words on the painting only where they cover no one: a calm corner, a wide screen, a small font. */
export function posterTextOnArt(enTitle: string, width: number, fontScale: number): boolean {
  return COVERS[enTitle]?.onArt === true && width >= 360 && fontScale < 1.2;
}

/** What a hero may train for, in the order the gallery's filter shows. Keys of `adventures.filter_*`. */
export const GOAL_FILTERS = ["strength", "full_body", "cardio", "mobility"] as const;
export type GoalFilter = (typeof GOAL_FILTERS)[number];

/**
 * What each adventure of the game is for: its line (`adventures.goal_*`) and the filter it answers.
 * The goal leads on the card and the story's name comes second. A line says what the hero works
 * towards, never a result they will have.
 */
export const ADVENTURE_GOALS = {
  "The Highest Branch": { goal: "pull_up", filter: "strength" },
  "The Last Nail": { goal: "push_up", filter: "strength" },
  "The Evening Lanterns": { goal: "mobility", filter: "mobility" },
  "Above the Branch": { goal: "pull_up_sets", filter: "strength" },
  "More Stubborn Than Steel": { goal: "diamond", filter: "strength" },
  "On Your Hands": { goal: "handstand", filter: "strength" },
  "Head Down": { goal: "free_handstand", filter: "strength" },
  "On One Hand": { goal: "one_arm", filter: "strength" },
  "The Squire's Path": { goal: "start", filter: "full_body" },
  "The Lumber Route": { goal: "full_body", filter: "full_body" },
  "The Monk's Enlightenment": { goal: "calm", filter: "strength" },
  "The Scout's Trial": { goal: "breath", filter: "cardio" },
  "The Golem": { goal: "quick_test", filter: "full_body" },
  "The Ranger's Journey": { goal: "endurance", filter: "full_body" },
  "The Guardian's Oath": { goal: "core_back", filter: "strength" },
  "The Iron Lord's Conquest": { goal: "hard_strength", filter: "strength" },
} as const satisfies Record<string, { goal: string; filter: GoalFilter }>;

export type AdventureGoal = (typeof ADVENTURE_GOALS)[keyof typeof ADVENTURE_GOALS]["goal"];

/** Null for an adventure the hero wrote: it has no goal the app could name. */
export function goalOf(adventure: { author: string | null; enTitle: string }) {
  if (adventure.author !== ADMIN_CREATOR) return null;
  const goals: Partial<Record<string, (typeof ADVENTURE_GOALS)[keyof typeof ADVENTURE_GOALS]>> =
    ADVENTURE_GOALS;
  return goals[adventure.enTitle] ?? null;
}

/**
 * The goals announced as coming, by their `adventures.soon_*` key. Only what the next versions are
 * really meant to bring: the app is offline and an old install keeps showing the line. Remove a
 * goal when its programme ships (`__tests__/adventure-shelves.test.ts`).
 */
export const SOON = ["cardio"] as const;

/** A row's big session count joins its other lines on a narrow screen or at a large font. */
export const stacksRow = (width: number, fontScale: number) => width < 360 || fontScale >= 1.2;

/** No room for the word "Create" beside the two sides of the Train switch: its hammer alone. */
export const compactCreate = (width: number, fontScale: number) => width / fontScale < 340;
