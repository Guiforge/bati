import { z } from "zod";

import { type Band, bandsOf, byBand, weights } from "./band";
import { sheetRules, sheetShape } from "./sheet";

const id = z.string().regex(/^[a-z][a-z0-9_]*$/);
const frame = z.int().min(0);
const HORIZON = 14_000; // the wave horizon, ms

const pose = z.strictObject({
  id,
  weight: z.number().positive(),
  duration: z.tuple([z.int().positive().max(HORIZON), z.int().positive().max(HORIZON)]),
  frames: z.array(frame).min(1),
  next: z.array(id).min(1),
  opens: z.boolean(),
  rare: z.boolean(),
  walk: z.boolean(),
});

const bandEntry = z.strictObject({ poses: weights.optional(), movers: z.int().min(0).optional() });

type Pose = z.infer<typeof pose>;

/** The `byBand` rules of a life file: movers within perWave.max, weights on poses it has. */
function lifeBands(
  l: { perWave: { max: number }; byBand?: Partial<Record<Band, z.infer<typeof bandEntry>>> },
  ids: ReadonlySet<string>,
  issue: (path: PropertyKey[], message: string) => void,
) {
  for (const [band, e] of bandsOf(l.byBand)) {
    if (e.movers !== undefined && e.movers > l.perWave.max)
      issue(["byBand", band, "movers"], "at most perWave.max");
    for (const k of Object.keys(e.poses ?? {}))
      if (!ids.has(k)) issue(["byBand", band, "poses"], `a pose of poses, not ${k}`);
  }
}

/** One animal of the village's life (SPEC.md, Actors: three systems, three formats). */
export const life = z
  .strictObject({
    id,
    system: z.literal("life"),
    home: z
      .string()
      .regex(/^(building|place):[A-Za-z][A-Za-z0-9_]*$|^perches$/, "a ref or perches"),
    stage: z.enum(["rough", "solid", "grand", "legendary", "mythic"]).nullable(),
    light: z.enum(["day", "night", "any"]),
    /** Shown only for this hero crest (`<animal>.<stage>`), or with no crest at all (`none`); absent, always. */
    crest: z
      .string()
      .regex(/^none$|^[a-z]+\.(young|adult|venerable|legendary)$/, "none or <animal>.<stage>")
      .optional(),
    /** Keeps its cell and pose while the map is on screen, as a guardian does (life.ts isGuardian): the eyes before it arrives. */
    pinned: z.literal(true).optional(),
    /** A percher's share of waves it crosses the sky in (behaviour/mood.ts crossesThisWave, tripled on a bird day); absent, every wave. */
    flights: z.number().gt(0).max(1).optional(),
    count: z.int().min(1),
    perWave: z.strictObject({ max: z.int().min(1), more: z.number().min(0).max(1) }),
    presence: z.number().gt(0).max(1),
    /** Breathes on the map: a slow scale about its feet (Actor.tsx breathOf), for still poses; absent, only its frames move. */
    breath: z.boolean().optional(),
    sheet: z
      .strictObject({
        id,
        frames: z.int().min(1),
        fps: z.number().positive(),
        ...sheetShape,
        /** Map size over painting size, against the 12 px per dp figures are painted at: 4/3 for a sheet stored at 9 px per dp (a density-4 phone decodes up to 8.8). Absent, 1. */
        scale: z.number().positive().optional(),
      })
      .superRefine(sheetRules),
    rest: z.array(frame).min(1),
    rare: z.strictObject({ chance: z.number().gt(0).lt(1), window: z.int().min(1) }),
    walk: z.strictObject({ speed: z.number().positive(), reach: z.number().positive() }),
    poses: z.array(pose).min(1),
    byBand: byBand(bandEntry).optional(),
  })
  .superRefine((l, ctx) => {
    const issue = (path: PropertyKey[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    // The refinement runs over fields already off their schema: a rule only reads values that are on it.
    if (l.count >= 1 && l.perWave.max > l.count) issue(["perWave", "max"], "at most count");
    const frameOff = (f: number) => l.sheet.frames >= 1 && f >= l.sheet.frames;
    l.rest.forEach((f, i) => {
      if (frameOff(f)) issue(["rest", i], "a frame under sheet.frames");
    });
    const ids = new Set(l.poses.map((p) => p.id));
    if (ids.size !== l.poses.length) issue(["poses"], "no duplicate pose id");
    const rares = l.poses.filter((p) => p.rare);
    if (rares.length !== 1) issue(["poses"], "exactly one rare act");
    const walks = l.poses.filter((p) => p.walk).length;
    if (walks !== 1) issue(["poses"], "exactly one walk pose");
    if (!l.poses.some((p) => p.opens)) issue(["poses"], "at least one pose that opens a wave");
    lifeBands(l, ids, issue);
    const rareAct = (p: Pose, i: number) => {
      if (p.rare && rares.length === 1) {
        if (p.opens) issue(["poses", i, "opens"], "a rare act that never opens a wave");
        if (!l.poses.some((q) => q !== p && q.next.includes(p.id)))
          issue(["poses", i, "rare"], "a rare act some other pose leads to");
      }
    };
    const walkAct = (p: Pose, i: number) => {
      if (p.walk) {
        if (p.rare) issue(["poses", i, "walk"], "a walk that is not the rare act");
        else if (
          walks === 1 &&
          l.walk.speed > 0 &&
          // each leg is drawn at 0.9 to 1.1 times the speed (marcheurs.ts): the slowest walk must fit
          p.duration[0] < (2000 * l.walk.reach) / (0.9 * l.walk.speed)
        )
          issue(["poses", i, "duration"], "a shortest walk that holds both legs");
      }
    };
    l.poses.forEach((p, i) => {
      p.duration[0] > p.duration[1] && issue(["poses", i, "duration"], "min at most max");
      p.frames.forEach((f, j) => {
        if (frameOff(f)) issue(["poses", i, "frames", j], "a frame under sheet.frames");
      });
      p.next.forEach((n, j) => {
        if (n === p.id || !ids.has(n)) issue(["poses", i, "next", j], "another pose of poses");
      });
      rareAct(p, i);
      walkAct(p, i);
    });
  });
