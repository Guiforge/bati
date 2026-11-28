import { z } from "zod";

const PATH =
  /^(assets\/images\/village\/iso|content\/village)\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.webp$/;
const path = z
  .string()
  .refine(
    (p) => PATH.test(p) && !p.split("/").includes(".."),
    "an iso or content/village .webp path without ..",
  );

// What every sheet carries: its day and night images (both null for a life drawn by code), its ground point in px.
export const sheetShape = {
  day: path.nullable(),
  night: path.nullable(),
  anchor: z.tuple([z.number(), z.number()]),
  production: z.boolean(),
};

export const sheetRules = (
  s: { day: string | null; night: string | null; production: boolean },
  ctx: z.RefinementCtx,
) => {
  const issue = (p: string, message: string) =>
    ctx.addIssue({ code: "custom", path: [p], message });
  if ((s.day === null) !== (s.night === null))
    issue("night", "day and night both null or both paths");
  else if (s.day === null && s.production) issue("production", "false without images");
  if (s.production && [s.day, s.night].some((p) => p?.includes("/blockout/")))
    issue("production", "false under blockout");
};

const frames = z.int().min(1);
const fps = z.number().positive();

/** One strip of `frames` frames side by side (an actor's or an animal's sheet). */
export const stripSheet = z.strictObject({ frames, fps, ...sheetShape }).superRefine(sheetRules);
