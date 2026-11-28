/**
 * @jest-environment node
 */
// C3, O2: the caption rule checks rough, solid and grand. The legendary and mythic captions are
// missing today; this list is a ratchet like coverage: it can shrink (Guillaume writes the copy,
// no agent does), never grow. Sixteen buildings today: the forge and the fifteen with no legacy effect.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const LOCALES = ["de", "en", "es", "fr", "ru", "zh"] as const;
const CODES = [
  "forge",
  "archery_range",
  "armory",
  "barn",
  "campfire",
  "castle_wall",
  "champion_arena",
  "farm",
  "heroes_hall",
  "high_road",
  "quarry",
  "tent",
  "training_dummy",
  "watchtower",
  "well",
  "windmill",
] as const;
const key = (code: string, stage: string) => `village.iso.legende.${code}.${stage}`;

// Every code misses the same two stages in every locale; a line leaves the list when its copy is written.
const MISSING = (code: string) => [key(code, "legendary"), key(code, "mythic")];

const lookup = (tree: unknown, dotted: string): unknown =>
  dotted
    .split(".")
    .reduce<unknown>(
      (n, k) =>
        typeof n === "object" && n !== null ? (n as Record<string, unknown>)[k] : undefined,
      tree,
    );

describe.each(CODES)("%s captions", (code) => {
  for (const locale of LOCALES) {
    const tree: unknown = JSON.parse(
      readFileSync(join(__dirname, "..", "locales", `${locale}.json`), "utf8"),
    );

    test(`${locale}: rough, solid and grand exist`, () => {
      for (const stage of ["rough", "solid", "grand"])
        expect(typeof lookup(tree, key(code, stage))).toBe("string");
    });

    test(`${locale}: the missing legendary and mythic captions are the ratcheted list`, () => {
      const missing = ["legendary", "mythic"]
        .map((s) => key(code, s))
        .filter((k) => typeof lookup(tree, k) !== "string");
      // Grows: a caption was removed. Shrinks: write the copy, then change MISSING above.
      expect(missing).toEqual(MISSING(code));
    });
  }
});
