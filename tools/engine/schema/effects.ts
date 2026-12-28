import { z } from "zod";
import { type EffectKind, RIG_MOTIONS } from "../../../src/engine/effects/registry";
import { sheetRules, sheetShape } from "./sheet";

const text = z.string().min(1);
const num = z.number();
const pos = z.number().positive();
const count = z.int().positive("a positive integer");

// Satisfies Record<EffectKind, ...>: a kind added to the registry without a shape does not compile.
const SHAPES = {
  sheet: {
    sheet: text,
    ...sheetShape,
    columns: count,
    rows: count,
    fps: pos,
    holds: z.array(z.int().nonnegative()),
    rest: z.int().nonnegative(),
  },
  // `art`: an effect sheet (a `sheet` preset) whose painted cells the particles draw instead of soft discs; `pole`: a
  // flame's post under it, dp (a standing torch), G8L-19c; `post`: that post's painting, an effect sheet of one cell
  particles: {
    particle: text,
    count,
    size: pos,
    art: text.optional(),
    pole: pos.optional(),
    post: text.optional(),
  },
  glow: { light: text.optional(), breath: num.optional() },
  // `art`: the image a building turns about the entry's hand point, a key of its images (a windmill's sails, G8L-27);
  // shortcut: the turn itself is motion.ts sailTurn, turnsPerCycle and restShare state it and nothing reads them; read
  // them there when a second turning thing needs another speed
  // `squash`, `skewDeg`: the plane the disc turns in when it is not the wall's (motion.ts SAIL_SQUASH, SAIL_SKEW_DEG),
  // for sails painted facing the viewer
  rotate: {
    turnsPerCycle: num,
    restShare: num,
    art: text.optional(),
    squash: pos.optional(),
    skewDeg: num.optional(),
  },
  sway: {},
  shimmer: { count, radius: pos },
  magic: { params: text },
  // G8L-25, a villager at work as a cut-out: painted parts (`fx.rig.*` sheets, a square centred on its joint) placed at
  // `at` (figure px from the feet, ART_CELL_PX scale like an actor), each still or moved by a named motion of the clock;
  // `burst`: sparks and a flash thrown at the motion's impact, at that figure px; `flip`: mirrored, facing left
  rig: {
    parts: z
      .array(
        z.strictObject({
          art: text,
          at: z.tuple([num, num]),
          px: pos,
          motion: z.enum(["still", ...RIG_MOTIONS]),
          // G8L-25b: the part it hangs on (an earlier part): it moves with it, about its own joint
          parent: z.number().int().nonnegative().optional(),
        }),
      )
      .min(1),
    burst: z.tuple([num, num]).optional(),
    flip: z.boolean().optional(),
    // G8L-25b: drawn this many times an actor's size; G8L-36: each rig's body at the map's one human scale (about 20 dp,
    // a resident's at FIGURE_SCALE), measured by tracks/g8l-36/rig-bodies.ts, so a worker is no giant beside the others
    scale: z.number().min(0.4).max(2.5).optional(),
  },
} satisfies Record<EffectKind, z.ZodRawShape>;

const preset = <K extends EffectKind>(kind: K) =>
  z.strictObject({ kind: z.literal(kind), family: text, ...SHAPES[kind] });

export const effects = z.record(
  z.string(),
  z.discriminatedUnion("kind", [
    preset("sheet").superRefine((s, ctx) => {
      sheetRules(s, ctx);
      const frames = s.columns * s.rows;
      const bad = (path: string, ok: boolean) =>
        ok || ctx.addIssue({ code: "custom", path: [path], message: "a frame of the sheet" });
      bad(
        "holds",
        s.holds.every((h) => h < frames),
      );
      bad("rest", s.rest < frames);
    }),
    preset("particles"),
    preset("glow"),
    preset("rotate"),
    preset("sway"),
    preset("shimmer"),
    preset("magic"),
    preset("rig"),
  ]),
);
