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
};

/**
 * The goals announced as coming, by their `adventures.soon_*` key. Only what the next versions are
 * really meant to bring: the app is offline and an old install keeps showing the line. Remove a
 * goal when its programme ships (`__tests__/adventure-shelves.test.ts`).
 */
export const SOON = ["cardio", "calisthenics"] as const;
