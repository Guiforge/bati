import { z } from "zod";
import { ANIMALS, type CrestStage, PRACTICES } from "../../../db/crestRules";
import { STAGES } from "../stages";
import { colour } from "./ambiances";
import { anchoredEntry as entry } from "./art";

const keyed = <T extends z.ZodType>(keys: readonly string[], v: T) =>
  z.strictObject(Object.fromEntries(keys.map((k) => [k, v])) as Record<string, T>);
const CREST: readonly CrestStage[] = ["young", "adult", "venerable", "legendary"];
const name = z.string().min(1);
const point = z.tuple([z.number(), z.number()]);
const cell = z.tuple([z.int(), z.int()]);
const size = z.strictObject({ w: z.number().positive(), h: z.number().positive() });
const pieceSet = keyed(
  ["corner", "end", "end_mgx", "end_mgy", "end_pgy", "run_gx", "run_gy"],
  entry,
);
const fills = keyed(["dark", "earth", "light", "stone", "wood"], colour);

export const square = z.strictObject({
  rampart: z.strictObject({
    owner: z.string().regex(/^building:[a-z][a-z0-9_]*$/),
    pieces: keyed(["rough", "solid", "high"], pieceSet),
    stretches: keyed(STAGES, z.enum(["rough", "solid", "high"])), // G8L-54: high, the towered wall of legendary and mythic
  }),
  statue: z.strictObject({
    animals: keyed(ANIMALS, entry),
    empty: size,
    materials: keyed(
      CREST,
      z.strictObject({ drawing: z.number().gt(0).max(1), tint: colour.nullable() }),
    ),
    plinth: keyed(CREST, z.number().min(1).max(1.3)),
  }),
  vocation: z.strictObject({
    banners: z.strictObject({
      cloth: size,
      feet: z.array(point).length(2),
      pole: z.number().positive(),
    }),
    fills: z.strictObject({ day: fills, night: fills }),
    ground: z.strictObject({ radius: z.number().positive() }),
    objects: z.strictObject({
      box: z.strictObject({
        bottom: z.number(),
        left: z.number(),
        right: z.number(),
        top: z.number(),
      }),
      cells: z.array(cell).length(2),
    }),
    practices: keyed(
      PRACTICES,
      z.strictObject({
        cloth: colour,
        dashed: z.boolean(),
        emblem: name,
        ground: name,
        objects: z.array(name).length(2),
      }),
    ),
  }),
});
