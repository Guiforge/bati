import { z } from "zod";

const int = z.int();
const pair = z.tuple([z.number(), z.number()]);
const cell = z.tuple([int, int]);
const text = z.string().min(1);
const stage = z.enum(["rough", "solid", "grand", "legendary", "mythic"]);
const at = z.string().regex(/^hand:[A-Za-z][A-Za-z0-9_]*$/);
const gate = z.strictObject({ base: int.min(0).optional(), rank: int.min(0) });
// ponytail: nightSprites, guardian and site carry no position yet (no building fills them); add the
// position keys with the first building that does, and its reader in slots.ts withBoxes.
const gated = { from: gate, until: gate.optional(), visual: text };
const effect = z.strictObject({
  at,
  count: int.positive().optional(),
  from: gate.optional(),
  // the flame tier (0 to 5) the effect shows from: the hearth's wide light stays out of a tier-0 fire (LM)
  fromFlame: int.min(0).max(5).optional(),
  // the painting of a standing torch's post (an effect sheet), in place of its preset's own
  post: text.optional(),
  until: gate.optional(),
  use: text,
});
// The flame's kinds (the hero's flame tier, constants/flame.ts FlameLevel): `low` stands in for the light's kind at tier 0,
// `high`, when given, is drawn in addition from tier 3 (one light per stage carries it). Only the campfire sets it; the baked consumers keep reading `kind`.
const flameKinds = z.strictObject({
  low: z.enum(["window", "fire"]),
  high: z.enum(["hearth", "fire"]).optional(),
});
const light = z.strictObject({
  at,
  cycles: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  flame: flameKinds.optional(),
  from: gate,
  kind: z.enum(["fire", "crystal", "beam", "window", "glyph", "pool", "blaze"]),
  until: gate.optional(),
  byDay: z.boolean().optional(),
});
const stageKeys = <T extends z.ZodType>(v: T) =>
  z.strictObject(
    Object.fromEntries(stage.options.map((k) => [k, v.optional()])) as Record<
      (typeof stage.options)[number],
      z.ZodOptional<T>
    >,
  );

// The smallest valid building is id, footprint and stages: every other field defaults here, and a
// building.json states only what differs (SPEC, Building).
const definition = z
  .strictObject({
    addOns: z
      .array(
        z.strictObject({
          animation: z.string().nullable(),
          from: gate,
          layer: z.enum(["behind", "underSails", "front"]),
          offset: at,
          until: gate.optional(),
          visual: text,
        }),
      )
      .default([]),
    anchors: z
      .array(
        z.strictObject({
          from: gate,
          kind: z.enum(["smoke", "window", "banner", "sail", "water", "magic"]),
          at,
        }),
      )
      .default([]),
    banner: z.boolean().default(true),
    // Ranks lot: the rank coin's shift from the plot's front corner, in cells (gx, gy), for a painting whose
    // front corner is its centre (the high road's arches)
    coin: z.tuple([z.number(), z.number()]).optional(),
    clanMark: z
      .strictObject({ at, forms: z.record(text, text) })
      .nullable()
      .default(null),
    district: z.enum(["crafts", "training", "calm"]).nullable().default(null),
    // G8L-35: a body worn from a village level on, whatever the rank, or with none (G8L-48: the monument's three stages):
    // its painting (a visual of the folder, at `scale`, standing on `anchor`) and its own effects and lights, which
    // replace the ladder's; the last crown whose `from` the level reaches is drawn, until the next one.
    crowns: z
      .array(
        z.strictObject({
          anchor: pair,
          effects: z.array(effect).default([]),
          from: int.min(1),
          lights: z.array(light).default([]),
          scale: z.number().positive(),
          visual: text,
        }),
      )
      .default([]),
    effects: z.array(effect).default([]),
    footprint: z.tuple([int.positive(), int.positive()]),
    gag: z
      .strictObject({
        beats: z.array(z.strictObject({ beat: text, from: gate, visual: text })),
        slot: at.nullable(),
      })
      .default({ beats: [], slot: null }),
    guardian: z
      .strictObject({ ...gated, visuals: stageKeys(text).optional() })
      .nullable()
      .default(null),
    id: z.string().regex(/^[a-z][a-z0-9_]*$/),
    lights: z.array(light).default([]),
    magic: z.strictObject({ from: gate }).nullable().default(null),
    nightSprites: z.array(z.strictObject(gated)).default([]),
    passable: z.array(cell).default([]),
    perch: z.boolean().default(false),
    sails: z.array(z.strictObject({ ...gated, pivot: pair })).default([]),
    scale: z.number().positive().default(1),
    seasonDecor: z.strictObject({ roofMask: text.nullable() }).default({ roofMask: null }),
    site: stageKeys(z.strictObject({ scaffold: text })).default({}),
    sounds: z
      .array(
        z.strictObject({
          byZoom: z.boolean(),
          loop: text,
          maxVolume: z.number().positive().max(1),
        }),
      )
      .default([]),
    stages: z.record(
      z.string().refine((k) => stage.safeParse(k).success, "one of the five stages"),
      z.strictObject({
        anchor: pair,
        production: z.boolean(),
        status: z.enum(["judged", "draft"]),
        visual: stage,
      }),
    ),
    teasers: z
      .array(z.strictObject({ from: gate, offset: at, until: gate.optional(), visual: text }))
      .default([]),
  })
  .superRefine((b, ctx) => {
    // G8L-48: a building with no player rank (the monument) stands on its crowns alone
    if (Object.keys(b.stages).length === 0 && b.crowns.length === 0)
      ctx.addIssue({ code: "custom", path: ["stages"], message: "at least one stage" });
    b.passable.forEach(([x, y], i) => {
      if (x < 0 || x >= b.footprint[0] || y < 0 || y >= b.footprint[1])
        ctx.addIssue({
          code: "custom",
          path: ["passable", i],
          message: "a cell inside the footprint",
        });
    });
  });

export const building = definition;

/** Every field's default, as `schema building` shows it; building-check spreads a file over them, valid or not. */
export const buildingDefaults: Readonly<Record<string, unknown>> = Object.fromEntries(
  Object.entries(definition.shape).flatMap(([k, v]) =>
    v instanceof z.ZodDefault ? [[k, v.def.defaultValue]] : [],
  ),
);
