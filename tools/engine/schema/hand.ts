import { z } from "zod";

const pair = z.tuple([z.number(), z.number()]);
const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

// Positions picked on a painting (C3, item 2): `points` are canvas px, `offsets` are relative to the building's anchor.
export const hand = z.strictObject({
  offsets: z.record(name, pair),
  points: z.record(name, pair),
});
