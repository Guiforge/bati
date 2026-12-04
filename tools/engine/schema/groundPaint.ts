import { z } from "zod";

// content/village/map/ground-paint.json (G8L-02): the painted image layers the ground bake lays over the code fills.
// The README beside the JSON (ground-paint.md) says how to refill it.

const level = z.int().min(1);
const layer = z
  .strictObject({
    /**
     * interior: cut through the level's island alpha (the lawn the code draws), opaque inside it.
     * rim: drawn as painted, alpha and all, never cut: the island's edge, one per island extent.
     * road: drawn only inside the road bands of `looks`, stream excluded; the bands stay the engine's.
     * stream: drawn only inside the stream (band and banks), the water painted over the engine's flat fills (G8L-36).
     * dressing: drawn as painted, alpha and all, like a rim: flat things lying on the ground.
     */
    kind: z.enum(["interior", "rim", "road", "stream", "dressing"]),
    /** A webp under content/village/paint/ground/, RGB or RGBA, straight alpha. */
    source: z.string().regex(/^[a-z0-9][a-z0-9_-]*\.webp$/),
    /** Where the image lies, in map dp: it is stretched to this box. */
    box: z.strictObject({
      x: z.number(),
      y: z.number(),
      w: z.number().positive(),
      h: z.number().positive(),
    }),
    /** The first and last village level the layer is drawn at, both included. */
    from: level,
    until: level,
    /** The road looks (src/engine/scene/art.ts ROAD_LOOKS) a road layer paints; only for kind road. */
    looks: z
      .array(z.string().regex(/^road_[a-z]+$/))
      .min(1)
      .optional(),
  })
  .refine((l) => l.from <= l.until, { message: "from at most until", path: ["until"] })
  .refine((l) => (l.kind === "road") === (l.looks !== undefined), {
    message: "looks on a road layer and only there",
    path: ["looks"],
  });

/** G8L-83: a lamp painted into the ground or the countryside (no sprite): its small warm pool by night, as a street
 * lamp prop's (night-light.ts LAMP). */
const lamp = z
  .strictObject({
    /** The ground under the lamp, in map dp: the pool's centre. */
    at: z.tuple([z.number(), z.number()]),
    from: level,
    until: level,
    /** What the lamp is, for the reader. */
    note: z.string().min(1),
  })
  .refine((l) => l.from <= l.until, { message: "from at most until", path: ["until"] });

/** Layers by light, drawn in this order: interior, rim, road, dressing; within a kind, in list order. */
export const groundPaint = z.strictObject({
  day: z.array(layer),
  night: z.array(layer),
  lamps: z.array(lamp).optional(),
});
