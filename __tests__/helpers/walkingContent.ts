// G8L-19c, WOW-CHECKLIST rule 5: the shipped content walks nobody (walkersPerWave 0) until a painted walk cycle
// convinces. The planner keeps its walking rules; the suites that hold them run on the content with G8L-19b's walker
// counts put back:
//   jest.mock("@/content/village/generated/index.node", () => require("./helpers/walkingContent").walkingContent());
// The shipped choice itself is pinned once, in engine-shipped-walkers.test.ts.
import type * as Content from "@/content/village/generated/index.node";
import type { QualityLevel } from "@/src/engine/scene/types";

export const WALKERS: Record<QualityLevel, number> = { lite: 3, standard: 6, rich: 8 };

type Qualities = ReturnType<typeof Content.mapAt>["quality"];
const walking = (quality: Qualities): Qualities =>
  Object.fromEntries(
    Object.entries(quality).map(([q, v]) => [
      q,
      { ...v, walkersPerWave: WALKERS[q as QualityLevel] },
    ]),
  ) as Qualities;

/** The generated content with every quality walking WALKERS a wave: each level's (the planner's) and mapMeta's (the budget's). */
export function walkingContent(
  actual: typeof Content = jest.requireActual("@/content/village/generated/index.node"),
): typeof Content {
  return {
    ...actual,
    mapMeta: { ...actual.mapMeta, quality: walking(actual.mapMeta.quality) },
    mapAt: (n: number) => {
      const m = actual.mapAt(n);
      return { ...m, quality: walking(m.quality) };
    },
  } as unknown as typeof Content;
}

type SheetArt = { actorSheets: Record<string, Record<string, { day: unknown; night: unknown }>> };
const distinct = new WeakMap<object, SheetArt>();
/**
 * The shipped villagers walk on one strip that holds their rest too (gait.ts WALK), so no sheet ever swaps: each role goes
 * back to still paintings here, its idle for the walk and the next role's idle for walkBack, which is what the swap guards
 * and the bob of a still walk are exercised on.
 */
export function distinctSheets<T extends SheetArt>(art: T): T {
  const known = distinct.get(art);
  if (known) return known as T;
  const roles = Object.keys(art.actorSheets);
  const actorSheets = Object.fromEntries(
    roles.map((role, i) => {
      const sheets = art.actorSheets[role] ?? {};
      const other = art.actorSheets[roles[(i + 1) % roles.length] ?? role]?.idle;
      const { idle, walkBack } = sheets;
      return [
        role,
        walkBack && idle && other
          ? { ...sheets, walk: idle, walkBack: { ...idle, day: other.day, night: other.night } }
          : sheets,
      ];
    }),
  );
  const out = { ...art, actorSheets };
  distinct.set(art, out);
  return out;
}
