import { z } from "zod";

const provider = z.strictObject({
  licence: z.literal("CC BY-SA 4.0"),
  match: z.string().min(1),
});

export const licences = z.strictObject({
  providers: z
    .record(z.string().regex(/^[a-z][a-z0-9-]*$/), provider)
    .refine((p) => Object.keys(p).length > 0, "at least one provider"),
});
