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
