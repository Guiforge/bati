import { z } from "zod";

const ids = z.array(z.string().min(1));

export const families = z
  .strictObject({
    families: ids,
    seats: z.int().positive(),
    always: ids,
    rotation: ids.min(1, "at least one family"),
    growth: z.string().min(1),
  })
  .superRefine((f, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    const unique = [...new Set(f.families)].sort();
    if (unique.length !== f.families.length) issue("families", "no duplicate family");
    const parts = [...f.always, ...f.rotation, f.growth].sort();
    if (JSON.stringify(parts) !== JSON.stringify(unique))
      issue("families", "always, rotation and growth partition families");
    if (f.always.length + 1 !== f.seats) issue("seats", "always.length + 1");
  });
