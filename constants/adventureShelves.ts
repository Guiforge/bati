/**
 * Where each of the game's adventures sits in the gallery: by what the hero comes for.
 *
 * Keyed by `enTitle`, like `PATH_NAMES` (db/paths.ts): ids are seeding order. Display only, so it
 * touches neither the sync nor the shared files. `__tests__/adventure-shelves.test.ts` refuses a
 * seeded adventure with no shelf.
 */
export const ADVENTURE_SHELVES = ["start", "movement", "muscle", "cardio", "core"] as const;
export type AdventureShelf = (typeof ADVENTURE_SHELVES)[number];

export const SHELF_OF: Readonly<Record<string, AdventureShelf>> = {
  "The Squire's Path": "start",
  "The Lumber Route": "start",
  "The Golem": "start",
  "The Highest Branch": "movement",
  "The Guardian's Oath": "muscle",
  "The Iron Lord's Conquest": "muscle",
  "The Scout's Trial": "cardio",
  "The Ranger's Journey": "cardio",
  "The Monk's Enlightenment": "core",
};
