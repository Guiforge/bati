import { z } from "zod";

const cell = z.tuple([z.int(), z.int()]);
const point = z.tuple([z.number(), z.number()]);
const place = z.strictObject({
  cells: z.array(cell),
  from: z.int().min(1).max(12),
  /** The last village level the place is open at; absent, every level from `from` on. */
  until: z.int().min(1).max(12).optional(),
  walkTarget: z.boolean(),
});

const slot = z.strictObject({
  cells: z.array(cell),
  from: z.int().min(1).max(12),
  kind: z.enum(["trophy", "monument"]),
});

export const places = z.strictObject({
  cells: z.record(z.string(), place),
  earnedSlots: z.strictObject({
    ages: slot,
    bossStatues: slot,
    rampartStones: slot,
    seasonBanners: slot,
    trophies: slot,
  }),
  frameAnchor: z.string().regex(/^building:[a-z][a-z0-9_]*$/),
  roadEnds: z.array(cell).length(3),
  roadRank: cell,
  seats: z.record(z.string(), z.array(cell)).optional(),
  southRoad: z.array(point).length(12),
  statue: cell,
  terrain: z.strictObject({
    x: z.number(),
    y: z.number(),
    w: z.number().positive(),
    h: z.number().positive(),
  }),
});
