// The effect kinds. What each one mounts is scene/costs.ts's (EFFECT_RENDER_COSTS, effectCost): a preset carries no cost
// of its own since G8L-28, the per-kind node count it copied was read by nothing.
export const EFFECT_KINDS = [
  "sheet",
  "particles",
  "glow",
  "rotate",
  "sway",
  "shimmer",
  "magic",
  "rig",
] as const;

/** The motions a rig part can play (G8L-25, G8L-25b), `<loop>.<role>`, each a curve of the clock in motion.ts
 * (`RIG_CURVES`, typed on this list). */
export const RIG_MOTIONS = [
  "strike.tool",
  "strike.body",
  "drill.tool",
  "drill.body",
  "elder.body",
  "elder.head",
  "elder.tool",
  "haul.body",
  "haul.tool",
  "stir.body",
  "stir.tool",
  "poke.body",
  "poke.tool",
  "wrestle.body",
  "mow.body",
  "mow.tool",
  "spar.tool",
  "spar.body",
  "spar.target",
] as const;
export type RigMotion = (typeof RIG_MOTIONS)[number];

export type EffectKind = (typeof EFFECT_KINDS)[number];
