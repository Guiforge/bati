import { z } from "zod";

// One kit per ground kind: the trodden earth under a building and the pieces scattered along its contact polygon (G7-14).
const kit = z.strictObject({
  earth: z.strictObject({
    look: z.string().min(1),
    /** How far the patch reaches past the contact polygon, in grid units. */
    margin: z.number().nonnegative(),
    /** Each vertex's reach varies by this share of the margin, either way. */
    jitter: z.number().min(0).max(1),
  }),
  /** Decor art names (map/art.json decor), sized and anchored like a decor prop. */
  pieces: z.array(z.string()),
  /** Pieces per grid unit of the contact polygon's perimeter. */
  density: z.number().positive(),
});

export const dressing = z.strictObject({ kits: z.record(z.string(), kit) });
