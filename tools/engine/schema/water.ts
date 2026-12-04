import { z } from "zod";
import { anchoredEntry as entry } from "./art";

const cell = z.tuple([z.int(), z.int()]);
const fraction = z.number().gt(0).max(1);

const cells = z.array(cell).superRefine((list, ctx) => {
  const seen = new Set<string>();
  list.forEach((c, i) => {
    const key = c.join(",");
    if (seen.has(key)) ctx.addIssue({ code: "custom", path: [i], message: "unique cell" });
    seen.add(key);
  });
});

const byLight = <T extends z.ZodType>(t: T) => z.strictObject({ day: t, night: t });

export const water = z.strictObject({
  bank: z.array(z.strictObject({ step: z.number().positive(), opacity: z.number().min(0).max(1) })),
  bridges: cells,
  core: z.number().positive(),
  onStream: z.array(z.string()),
  pieces: z.strictObject({
    bridge: entry,
    waterfall: z.strictObject({ edge: entry, fall: entry }),
  }),
  reflections: z.strictObject({
    course: fraction,
    delays: z.int().positive(),
    guard: z.number().min(0).max(1),
    length: fraction,
    margin: fraction,
  }),
  ribbon: z.strictObject({
    amplitude: z.number().positive(),
    fade: z.number().positive(),
    half: z.number().positive(),
    paintedHalf: z.number().positive(),
    period: z.number().positive(),
    seed: z.int(),
    waver: z.number().nonnegative(),
    waverPeriod: z.number().positive(),
  }),
  step: z.int().positive(),
  stream: z.strictObject({
    band: byLight(z.string()),
    bank: byLight(z.string()),
    core: byLight(z.string()),
    coreOpacity: byLight(z.number().min(0).max(1)),
  }),
  water: cells,
  waterfalls: cells,
});
