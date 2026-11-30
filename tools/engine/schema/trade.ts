import { z } from "zod";
import { ref } from "./actor";
import { bandsOf, byBand } from "./band";

export const trade = z
  .strictObject({
    maxMovers: z.int().positive(),
    horizonMs: z.int().positive(),
    favourScale: z.number().positive().max(1),
    maxLegs: z.int().positive(),
    nudge: z.number().min(0),
    speedJitter: z.number().min(0).lt(1),
    headStartMs: z.int().min(0),
    rankLeadMs: z.int().min(0),
    longWalkCells: z.int().positive(),
    partyHeadStartMs: z.int().min(0),
    sharedPlaces: z.array(ref).min(1),
    // only the fire: moving another place's stop changes the host it rests by, and the wave's one-figure-per-host rule seats fewer
    offVeilPlaces: z.array(ref).optional(),
    costs: z.strictObject({
      road: z.number().positive(),
      bridge: z.number().positive(),
      grass: z.number().positive(),
    }),
    byBand: byBand(z.strictObject({ movers: z.int().min(0).optional() })).optional(),
  })
  .superRefine((t, ctx) => {
    for (const [band, e] of bandsOf(t.byBand))
      if (e.movers !== undefined && e.movers > t.maxMovers)
        ctx.addIssue({
          code: "custom",
          path: ["byBand", band, "movers"],
          message: "at most maxMovers",
        });
  });
