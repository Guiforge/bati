import { z } from "zod";
import { ground } from "./layout";

const kindName = z.enum(["earth", "stones", "paving"]); // the ranked kinds, not the footpath
const kind = z.strictObject({ width: z.number().positive(), look: z.string() });
const cost = z.number().positive().nullable();

export const roads = z
  .strictObject({
    camp: z.strictObject({
      maxCells: z.int().positive(),
      kind: kindName,
      squareKind: kindName,
    }),
    closed: z.array(z.enum(["plots", "rampart", "offIsland"])),
    costs: z.strictObject(
      Object.fromEntries(ground.options.map((g) => [g, cost])) as Record<
        (typeof ground.options)[number],
        typeof cost
      >,
    ),
    exits: z.strictObject({
      reach: z.number().positive(),
      fork: z.number().positive(),
      mapMargin: z.number().nonnegative(),
      samples: z.int().positive(),
    }),
    footpaths: z.strictObject({ from: z.string(), to: z.string() }),
    kinds: z.strictObject({ earth: kind, stones: kind, paving: kind, footpath: kind }),
    /** Width by traffic (network.ts trafficOf): trips a way off the island counts, trips that make a lane, and each class's width in cells. */
    traffic: z.strictObject({
      through: z.int().positive(),
      lane: z.int().positive(),
      widths: z.strictObject({
        main: z.number().positive(),
        lane: z.number().positive(),
        track: z.number().positive(),
      }),
    }),
    rank: z.strictObject({
      anchor: z.string().regex(/^place:[a-zA-Z]+$/),
      metric: z.literal("chebyshev"),
      steps: z.array(z.tuple([z.number(), kindName])),
      else: kindName,
      edge: z.literal("max"),
    }),
    square: z.strictObject({
      radius: z.number().positive(),
      salt: z.int(),
      seed: z.int(),
      knots: z.int().positive(),
    }),
    wander: z.strictObject({
      nodeJitter: z.number().nonnegative(),
      sway: z.number().nonnegative(),
      period: z.number().positive(),
      seed: z.int(),
    }),
  })
  .superRefine((r, ctx) => {
    const limits = r.rank.steps.map(([limit]) => limit);
    if (limits.some((l, i) => i > 0 && l <= (limits[i - 1] ?? Number.NaN)))
      ctx.addIssue({
        code: "custom",
        path: ["rank", "steps"],
        message: "strictly increasing limits",
        params: { found: JSON.stringify(r.rank.steps) },
      });
  });
