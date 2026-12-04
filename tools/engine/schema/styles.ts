import { z } from "zod";

const style = z
  .strictObject({
    speed: z.number().positive(),
    pause: z.tuple([z.number().min(0), z.number().min(0)]),
    stop: z.number().min(0),
  })
  .superRefine((s, ctx) => {
    if (s.pause[0] > s.pause[1])
      ctx.addIssue({ code: "custom", path: ["pause"], message: "pause min at most max" });
  });

export const styles = z.strictObject({ styles: z.record(z.string().min(1), style) });
