import { z } from "zod";
import { ref } from "./actor";
import { type Band, bandsOf, byBand, weights } from "./band";

const id = z.string().regex(/^[a-z][a-z0-9_]*$/);
const placeRef = z.string().regex(/^place:[A-Za-z][A-Za-z0-9_]*$/, "a place: ref");
const buildingRef = z.string().regex(/^building:[A-Za-z][A-Za-z0-9_]*$/, "a building: ref");
const level = z.int().min(1).max(12);
const unique = <T extends z.ZodType>(item: T) =>
  z
    .array(item)
    .min(1)
    .refine((xs) => new Set(xs).size === xs.length, "no duplicate entry");

const pose = z.strictObject({
  id,
  at: z.array(z.union([ref, z.literal("anyBuilding")])).min(1),
  from: level,
  needs: z.enum(["wall", "neighbour"]).nullable(),
  image: z.string().min(1),
  // behaviour/facing.ts: false keeps the painting as drawn (two talkers, a lit well block); the side it looks at, right unless said
  mirror: z.literal(false).optional(),
  faces: z.enum(["left", "right"]).optional(),
  // effects/motion.ts tugLean: the painting leans back and forth about its feet; absent, a still figure only breathes
  motion: z.literal("tug").optional(),
});

const story = z.strictObject({
  id,
  when: buildingRef.nullable(),
  at: z.union([ref, z.literal("newestBuilding")]),
  pose: id,
  figures: z.union([z.literal(1), z.literal(2)]),
  mirror: z.boolean().nullable(),
  // an easter egg: one drawn day of every this many, before the day's other stories, at its next seat each time
  oneDayIn: z.int().min(2).optional(),
});

/** The `byBand` rules: weights only on groups and poses the file has. */
function placementBands(
  p: { groups: string[]; byBand?: Partial<Record<Band, { groups?: unknown; poses?: unknown }>> },
  poses: ReadonlyMap<string, unknown>,
  issue: (path: PropertyKey[], message: string) => void,
) {
  for (const [band, e] of bandsOf(p.byBand))
    for (const [field, known] of [
      ["groups", new Set<string>(p.groups)],
      ["poses", new Set(poses.keys())],
    ] as const)
      for (const k of Object.keys((e[field] ?? {}) as object))
        if (!known.has(k))
          issue(["byBand", band, field], `a ${field.replace(/s$/, "")} of ${field}, not ${k}`);
}

/** The inhabitants' daily placement (SPEC.md, Actors: three systems, three formats). */
export const placements = z
  .strictObject({
    countByLevel: z.array(z.int().min(1)).length(12),
    groups: unique(z.union([placeRef, z.literal("anyBuilding")])),
    roles: unique(id),
    tradeOfBuilding: z.record(buildingRef, id),
    groundPlaces: unique(placeRef),
    vocation: z.strictObject({
      near: buildingRef,
      within: z.int().positive(),
      every: z.int().positive(),
    }),
    lineMoments: z.record(id, z.enum(["rest", "menu_visit", "boss_defeated"])),
    cover: z.strictObject({
      max: z.number().min(0).lt(1),
      box: z.strictObject({ w: z.number().positive(), h: z.number().positive() }),
      samples: z.tuple([z.int().min(2), z.int().min(2)]),
    }),
    poses: z.array(pose).min(1),
    stories: z.array(story),
    // the most of the day's count stories may take (floor of count x share): the rest are the trades' own figures,
    // and the day's shuffle picks which stories play; absent, stories take what room is left
    storyShare: z.number().gt(0).max(1).optional(),
    // the most story scenes a day shows, whatever the level (owner, 2026-12-02: a few gags, never all at once)
    storyMax: z.int().min(0).optional(),
    // pose weights are read against idle's fixed 1: {all: 2} makes figures busier, only weights of 1 leave the draw as it is
    byBand: byBand(
      z.strictObject({ groups: weights.optional(), poses: weights.optional() }),
    ).optional(),
  })
  .superRefine((p, ctx) => {
    const issue = (path: PropertyKey[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    if (p.countByLevel.some((n, i) => i > 0 && n < (p.countByLevel[i - 1] ?? 0)))
      issue(["countByLevel"], "a count that never falls as the village level rises");
    const spoken = new Set(Object.keys(p.lineMoments));
    p.roles.forEach((r, i) => {
      if (!spoken.has(r)) issue(["roles", i], "a trade of lineMoments");
    });
    for (const [b, t] of Object.entries(p.tradeOfBuilding))
      if (!spoken.has(t)) issue(["tradeOfBuilding", b], "a trade of lineMoments");
    const poses = new Map(p.poses.map((x) => [x.id, x]));
    if (poses.size !== p.poses.length) issue(["poses"], "no duplicate pose id");
    if (new Set(p.stories.map((s) => s.id)).size !== p.stories.length)
      issue(["stories"], "no duplicate story id");
    placementBands(p, poses, issue);
    p.stories.forEach((s, i) => {
      const needs = poses.get(s.pose)?.needs;
      if (needs === undefined) issue(["stories", i, "pose"], "a pose of poses");
      else if ((needs === "neighbour") !== (s.figures === 2))
        issue(["stories", i, "figures"], "2 exactly when the pose needs a neighbour");
    });
  });
