import { z } from "zod";

const PATH = /^assets\/images\/village\/iso\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.webp$/;
const path = z
  .string()
  .refine((p) => PATH.test(p) && !p.split("/").includes(".."), "an iso .webp path without ..");

const shape = { day: path, night: path, production: z.boolean() };
const noBlockout = (
  e: { day: string; night: string; production: boolean },
  ctx: z.RefinementCtx,
) => {
  if (e.production && (e.day.includes("/blockout/") || e.night.includes("/blockout/")))
    ctx.addIssue({ code: "custom", path: ["production"], message: "false under blockout" });
};

export const entry = z.strictObject(shape).superRefine(noBlockout);
// Square and water pieces also name the painting's ground point, in px.
export const anchoredEntry = z
  .strictObject({ anchor: z.tuple([z.number(), z.number()]), ...shape })
  .superRefine(noBlockout);

const group = z.record(z.string().min(1), entry);

export const art = z.strictObject({
  camp: group,
  decor: group,
  fields: group,
  forest: group,
  world: group,
});
