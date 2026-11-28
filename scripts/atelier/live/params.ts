// The live page's knobs: each writes, in place, a value the map reads at run time. The app's own objects stay the
// one source; only this page, bundled into the atelier and nowhere else, writes into them, and a reload undoes it.
import * as content from "@/components/village/engine/content";
import { rawColors } from "@/constants/rawColors";
import { LIGHT_LOOKS, LIGHT_RHYTHMS, PARTICLE_LOOKS } from "@/src/engine/effects/motion";
import { BIRD_SHADOW } from "@/src/engine/scene/art";

export type Knob = {
  group: string;
  name: string;
  source: string;
  min: number;
  max: number;
  step: number;
  get(): number;
  set(v: number): void;
};

type Bag = Record<string, unknown>;
const bag = (o: unknown) => o as Bag;
const num = (o: unknown, k: string | number) => Number(bag(o)[k]);

/** A number field of one object. */
function field(
  group: string,
  name: string,
  source: string,
  o: unknown,
  k: string | number,
  [min, max, step]: [number, number, number],
): Knob {
  return {
    group,
    name,
    source,
    min,
    max,
    step,
    get: () => num(o, k),
    set: (v) => {
      bag(o)[k] = v;
    },
  };
}

/** The same field in several objects that must agree (mapMeta and mapAt hold two copies of the layout and quality). */
function fields(
  group: string,
  name: string,
  source: string,
  os: unknown[],
  k: string | number,
  range: [number, number, number],
): Knob {
  const one = field(group, name, source, os[0], k, range);
  return {
    ...one,
    set: (v) => {
      for (const o of os) bag(o)[k] = v;
    },
  };
}

/** The alpha of an `rgba(r, g, b, a)` colour token. */
function alphaOf(group: string, name: string, token: keyof typeof rawColors): Knob {
  const c = rawColors as unknown as Record<string, string>;
  const parts = () => /^rgba\(([^)]*),\s*([\d.]+)\)$/.exec(c[token] ?? "");
  return {
    group,
    name,
    source: `constants/rawColors.ts ${token}`,
    min: 0,
    max: 1,
    step: 0.01,
    get: () => Number(parts()?.[2] ?? 0),
    set: (v) => {
      const p = parts();
      if (p) c[token] = `rgba(${p[1]}, ${v})`;
    },
  };
}

const MOTION = "src/engine/effects/motion.ts";
const PRESETS = "content/village/effects/presets.json";

export function knobs(): Knob[] {
  const fx = bag(content.effectsConfig());
  const map = content.mapAt(1);
  const zooms = [content.mapMeta.zoom, map.layout.zoom];
  const rigs = Object.keys(fx).filter((k) => k.startsWith("rig."));
  const rigScale: Knob = {
    group: "Workers",
    name: "rig scale (every rig.*, together)",
    source: `${PRESETS} rig.*.scale`,
    min: 0.5,
    max: 2.5,
    step: 0.05,
    get: () => num(fx[rigs[0] ?? ""], "scale"),
    set: (v) => {
      // the rigs differ (1.2 to 1.5): the knob moves them all by the same ratio to the first
      const r = v / num(fx[rigs[0] ?? ""], "scale");
      for (const k of rigs) bag(fx[k]).scale = Math.round(num(fx[k], "scale") * r * 1000) / 1000;
    },
  };
  const size = (k: string, label: string, max: number): Knob =>
    field("Flames and smoke", `${label} size`, `${PRESETS} ${k}.size`, fx[k], "size", [
      1,
      max,
      0.5,
    ]);
  const qualities = (["lite", "standard", "rich"] as const).map((q) =>
    fields(
      "Clock",
      `life after a touch, ${q} (ms)`,
      "content/village/map/quality.json lifeAfterTouchMs",
      [content.mapMeta.quality[q], map.quality[q]],
      "lifeAfterTouchMs",
      [5000, 300000, 5000],
    ),
  );
  const w = LIGHT_RHYTHMS.window.waves;
  const f = LIGHT_RHYTHMS.fire.waves;
  return [
    rigScale,
    field(
      "Lights",
      "window breathing, rest",
      `${MOTION} LIGHT_RHYTHMS.window.rest`,
      LIGHT_RHYTHMS.window,
      "rest",
      [0, 1, 0.01],
    ),
    field(
      "Lights",
      "window breathing, depth",
      `${MOTION} LIGHT_RHYTHMS.window.waves[0][0]`,
      w[0],
      0,
      [0, 0.5, 0.01],
    ),
    field(
      "Lights",
      "window breathing, period (ms)",
      `${MOTION} LIGHT_RHYTHMS.window.waves[0][1]`,
      w[0],
      1,
      [500, 20000, 100],
    ),
    field(
      "Lights",
      "fire flicker, rest",
      `${MOTION} LIGHT_RHYTHMS.fire.rest`,
      LIGHT_RHYTHMS.fire,
      "rest",
      [0, 1, 0.01],
    ),
    field(
      "Lights",
      "fire flicker, depth",
      `${MOTION} LIGHT_RHYTHMS.fire.waves[0][0]`,
      f[0],
      0,
      [0, 0.5, 0.01],
    ),
    field(
      "Lights",
      "fire flicker, period (ms)",
      `${MOTION} LIGHT_RHYTHMS.fire.waves[0][1]`,
      f[0],
      1,
      [50, 3000, 10],
    ),
    field(
      "Lights",
      "window glow size",
      `${MOTION} LIGHT_LOOKS.window.size`,
      LIGHT_LOOKS.window,
      "size",
      [0.5, 10, 0.1],
    ),
    field(
      "Lights",
      "window glow blur",
      `${MOTION} LIGHT_LOOKS.window.blur`,
      LIGHT_LOOKS.window,
      "blur",
      [0, 30, 0.5],
    ),
    field(
      "Firelight",
      "ground pool radius (blur)",
      `${MOTION} LIGHT_LOOKS.pool.blur`,
      LIGHT_LOOKS.pool,
      "blur",
      [0, 80, 1],
    ),
    field(
      "Firelight",
      "ground pool spread",
      `${MOTION} LIGHT_LOOKS.pool.spread`,
      LIGHT_LOOKS.pool,
      "spread",
      [0, 60, 1],
    ),
    field(
      "Firelight",
      "ground pool flatness",
      `${MOTION} LIGHT_LOOKS.pool.flat`,
      LIGHT_LOOKS.pool,
      "flat",
      [0.1, 1, 0.01],
    ),
    field(
      "Firelight",
      "fire glow blur",
      `${MOTION} LIGHT_LOOKS.fire.blur`,
      LIGHT_LOOKS.fire,
      "blur",
      [0, 40, 0.5],
    ),
    field(
      "Firelight",
      "blaze radius (blur)",
      `${MOTION} LIGHT_LOOKS.blaze.blur`,
      LIGHT_LOOKS.blaze,
      "blur",
      [0, 120, 1],
    ),
    size("torch", "torch", 30),
    size("torch.post", "post torch", 30),
    size("brazier", "brazier", 40),
    size("brazier.small", "small brazier", 30),
    size("smoke.chimney", "chimney smoke", 50),
    size("smoke.forge", "forge smoke", 50),
    field(
      "Flames and smoke",
      "smoke count per chimney",
      `${PRESETS} smoke.chimney.count`,
      fx["smoke.chimney"],
      "count",
      [0, 6, 1],
    ),
    field(
      "Flames and smoke",
      "smoke loop (ms, speed)",
      `${MOTION} PARTICLE_LOOKS.smoke.periodMs`,
      PARTICLE_LOOKS.smoke,
      "periodMs",
      [1000, 15000, 100],
    ),
    field(
      "Flames and smoke",
      "smoke rise",
      `${MOTION} PARTICLE_LOOKS.smoke.rise`,
      PARTICLE_LOOKS.smoke,
      "rise",
      [0, 120, 1],
    ),
    field(
      "Flames and smoke",
      "smoke drift",
      `${MOTION} PARTICLE_LOOKS.smoke.drift`,
      PARTICLE_LOOKS.smoke,
      "drift",
      [-40, 40, 1],
    ),
    field(
      "Flames and smoke",
      "smoke density by day (alpha)",
      `${MOTION} PARTICLE_LOOKS.smoke.alpha`,
      PARTICLE_LOOKS.smoke,
      "alpha",
      [0, 1, 0.01],
    ),
    field(
      "Flames and smoke",
      "smoke density by night (alpha)",
      `${MOTION} PARTICLE_LOOKS.smoke.byNight.alpha`,
      PARTICLE_LOOKS.smoke.byNight,
      "alpha",
      [0, 1, 0.01],
    ),
    field(
      "Flames and smoke",
      "sparks loop (ms)",
      `${MOTION} PARTICLE_LOOKS.sparks.periodMs`,
      PARTICLE_LOOKS.sparks,
      "periodMs",
      [200, 5000, 50],
    ),
    field(
      "Flames and smoke",
      "sparks rise",
      `${MOTION} PARTICLE_LOOKS.sparks.rise`,
      PARTICLE_LOOKS.sparks,
      "rise",
      [0, 60, 1],
    ),
    alphaOf("Night and day", "night vignette strength", "isoNuitVignette"),
    alphaOf("Night and day", "day veil strength", "isoJourVoile"),
    alphaOf("Night and day", "day vignette strength", "isoJourVignette"),
    field(
      "Night and day",
      "day wash opacity",
      "content/village/map/ambiances.json day.washOpacity",
      map.ambiances.day,
      "washOpacity",
      [0, 0.6, 0.01],
    ),
    field(
      "Birds",
      "bird shadow opacity",
      "src/engine/scene/art.ts BIRD_SHADOW.alpha",
      BIRD_SHADOW,
      "alpha",
      [0, 1, 0.01],
    ),
    fields(
      "Camera",
      "opening margin (opening zoom)",
      "content/village/map/layout.json zoom.frameMargin",
      zooms,
      "frameMargin",
      [0.4, 1.6, 0.01],
    ),
    fields(
      "Camera",
      "zoom min step",
      "content/village/map/layout.json zoom.steps[0]",
      zooms.map((z) => z.steps),
      0,
      [0.2, 1, 0.05],
    ),
    fields(
      "Camera",
      "zoom max step",
      "content/village/map/layout.json zoom.steps[3]",
      zooms.map((z) => z.steps),
      3,
      [1.5, 5, 0.05],
    ),
    ...qualities,
  ];
}

/** Read and written in the content step: a slider cannot reach them, the command rebuilds them. */
export const BAKED: readonly { name: string; source: string; command: string }[] = [
  {
    name: "yards (painted ground round a building)",
    source: "tools/engine/generate-skirts.ts, content/village/map/ground-paint.json",
    command: "ENGINE_CACHE=.cache/engine npm run content",
  },
  {
    name: "trophy cast light, pool warmth per building",
    source: "tools/engine/generate-skirts.ts CAST_LIGHT, POOL_LIGHT",
    command: "ENGINE_CACHE=.cache/engine npm run content",
  },
  {
    name: "night grade of the ground and sprites",
    source: "tools/engine/ground-night.ts NIGHT_GRADE",
    command: "ENGINE_CACHE=.cache/engine npm run content",
  },
  {
    name: "decor recede, decor window glow",
    source: "tools/engine/decor-recede.ts",
    command: "ENGINE_CACHE=.cache/engine npm run content",
  },
  {
    name: "ground raster and ground paint",
    source: "content/village/map/ground-paint.json",
    command: "ENGINE_CACHE=.cache/engine npm run content",
  },
  {
    name: "standing figures' sheet scale",
    source: "constants/isoSpec.json canvases.villager.pxScale (tools/engine/generate.ts)",
    command: "ENGINE_CACHE=.cache/engine npm run content",
  },
  {
    name: "opening span per level",
    source: "content/village/map/layout.json zoom.openingSpan (read when the scene is composed)",
    command: "none: live after a remount, but per level, not exposed",
  },
];

/** Code constants a slider cannot reach without a code change: plain numbers, not fields of an object. */
export const CODE_ONLY: readonly { name: string; source: string }[] = [
  {
    name: "night figure brightness 0.5",
    source: "src/engine/scene/art.ts NIGHT_FIGURE_BRIGHTNESS",
  },
  {
    name: "cloud shadow opacity 0.13",
    source: "components/village/engine/layers/CloudShadows.tsx",
  },
  {
    name: "rig dp per figure px, rig loops",
    source: "src/engine/effects/motion.ts RIG_K, RIG_LOOPS",
  },
  {
    name: "flame frame time, lift",
    source: "src/engine/effects/motion.ts FLAME_FRAME_MS, FLAME_LIFT",
  },
  { name: "clock cycle 5000 ms", source: "src/engine/core/time.ts" },
  { name: "pan glide, shake", source: "components/village/engine/runtime/useCamera.ts" },
];
