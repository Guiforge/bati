// Decode size: what each image host decodes to, and the decoded MB per zoom level (G4-13).
// Must not import ./budget (budget imports this).
import { artOf, bodyVisualOf } from "./art";
import { KIND_COSTS, partCost } from "./costs";
import type { Content, Entity, Rect, Scene } from "./types";

export type Size = { w: number; h: number };
export type ImageHost = {
  entity: string;
  asset: string | null;
  layout: Size;
  rect: Rect;
  source: Size | null;
  opacity: number;
  ground: boolean;
};
export type DecodeEnv = {
  density: number;
  decodeCap: number | null;
  zoomLevel: number;
  zone: Rect;
  viewport: Size;
};
export type DecodeMb = Record<"2" | "2.625" | "3", number[]>;
export type DecodeReport = {
  pairs: string[];
  assetPairs: string[];
  dimmed: number;
  dimmedGround: number;
  mb: DecodeMb;
  /** The MB at env.density and env.zoomLevel, any density. */
  mbHere: number;
};

const DENSITIES = ["2", "2.625", "3"] as const;
const GROUND_KINDS: readonly string[] = [
  "world",
  "ground",
  "forest",
  "decor",
  "skirt",
  "skirtPiece",
  "terrain",
];

/**
 * PLAN 1.2: the share of the decode a world tile (`terrain_<row><col>`) takes, linear: the outer ring (rows 0 and 3)
 * and the night take less than the inner day tiles, which sit about 1:1 on the phone at the opening zoom. 1 when
 * layout.json has no `zoom.worldDecode` (or the generated index predates it).
 */
export function worldScale(
  visual: string,
  light: "day" | "night",
  cfg: { outer: number; inner: number; innerNight: number } | undefined,
): number {
  const row = /^terrain_(\d)/.exec(visual)?.[1];
  if (!cfg || row === undefined) return 1;
  if (row === "0" || row === "3") return cfg.outer;
  return light === "night" ? cfg.innerNight : cfg.inner;
}

/** Decode px: layout dp x min(density, cap) x factor, both sides shrunk by one ratio to fit inside the source. */
export function decodeSize(
  layoutDp: Size,
  source: Size | null,
  density: number,
  cap: number | null,
  factor: number,
): Size {
  const f = Math.min(density, cap ?? density) * factor;
  const w = layoutDp.w * f;
  const h = layoutDp.h * f;
  const k = source ? Math.min(1, source.w / w, source.h / h) : 1;
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

const hostOf = (e: Entity, layer: ReturnType<typeof artOf>): ImageHost => ({
  entity: e.id,
  asset: layer?.key ?? null,
  layout: { w: e.pose.w, h: e.pose.h },
  rect: e.pose,
  source: layer ? { w: layer.w, h: layer.h } : null,
  // shortcut: a composed scene carries no opacity, so every host is opaque; G5's render audit holds the real host tree to it.
  opacity: 1,
  ground: GROUND_KINDS.includes(e.kind),
});

/**
 * One host per slot part with an image, plus one per kind with an image, as the budget counts them,
 * each drawn at the entity's pose.
 */
export function imageHosts(scene: Scene, content: Content, light: "day" | "night"): ImageHost[] {
  const out: ImageHost[] = [];
  // shortcut: only a body part is looked up (a building's other parts get a null source and decode uncapped, MB over-counted), and the kind's own image shows the body's painting; upgrade when G5 draws the parts at their own layout size.
  // shortcut: a sheet entity (actor, animal, effect), which png draws through bodySheet before bodyKey, gets no source here and decodes uncapped; upgrade when a composed scene carries a sheet entity.
  // a skirt's or skirt piece's image is found the way png's bodyKey finds it
  const body = (e: Entity) => {
    const v = bodyVisualOf(e);
    return v === undefined ? undefined : artOf(e, v, content, light);
  };
  for (const e of Object.values(scene.layers).flat()) {
    // an ambiance entity costs its role row alone (budget.ts), which has no image
    if (e.kind === "ambiance") continue;
    for (const p of e.slot)
      if (partCost(p).images > 0) out.push(hostOf(e, p.part === "body" ? body(e) : undefined));
    // shortcut: a kind with no painting in content (district pieces, water ribbon, hedge, field, statue) has a null source and decodes uncapped; upgrade when content paints them or G5 draws them.
    // shortcut: terrain (the world tiles) has images 0 in KIND_COSTS, so rung 0 neither counts them nor applies worldScale; upgrade at PLAN.md 1.7, when the budget counts what the phone counts.
    if (KIND_COSTS[e.kind].images > 0) out.push(hostOf(e, body(e)));
  }
  return out;
}

// The most px a zone of zw x zh can add: its left and top edges sit just inside some host's right and
// bottom edges (the best open cell always ends on one), and only the hosts of the x slab are scanned.
function worstGain(
  gainers: readonly { h: ImageHost; gain: number }[],
  zw: number,
  zh: number,
): number {
  let best = 0;
  for (const xr of new Set(gainers.map((g) => g.h.rect.x + g.h.rect.w))) {
    const slab = gainers.filter((g) => xr <= g.h.rect.x + g.h.rect.w && xr + zw > g.h.rect.x);
    // A host counts for yb when its top is under yb + zh and its bottom is not under yb; a bottom
    // under yb has its top under yb + zh too, so the sum is (tops under yb + zh) - (bottoms under yb),
    // swept on sorted edges. Gains are whole px, so the sums are exact in any order.
    const tops = slab.map((g) => [g.h.rect.y, g.gain] as const).sort((a, b) => a[0] - b[0]);
    const bottoms = slab
      .map((g) => [g.h.rect.y + g.h.rect.h, g.gain] as const)
      .sort((a, b) => a[0] - b[0]);
    let t = 0;
    let b = 0;
    let above = 0;
    let gone = 0;
    for (const [yb] of bottoms) {
      for (; t < tops.length && (tops[t]?.[0] ?? 0) < yb + zh; t++) above += tops[t]?.[1] ?? 0;
      for (; b < bottoms.length && (bottoms[b]?.[0] ?? 0) < yb; b++) gone += bottoms[b]?.[1] ?? 0;
      best = Math.max(best, above - gone);
    }
  }
  return best;
}

// the zoom level is validated on entry, so a missing figure is a bug, never a 0
const mbFound = (v: number | undefined, zoomLevel: number) => {
  if (v === undefined) throw new Error(`no decoded MB at zoom level ${zoomLevel}`);
  return v;
};

export function decodeReport(
  hosts: readonly ImageHost[],
  content: Content,
  env: DecodeEnv,
): DecodeReport {
  const { steps, decode, hysteresis } = content.mapMeta.zoom;
  const top = steps.length - 1;
  if (!Number.isInteger(env.zoomLevel) || env.zoomLevel < 0 || env.zoomLevel > top)
    throw new Error(`zoom level ${env.zoomLevel} outside 0..${top}`);
  const factorAt = (level: number) => {
    const f = decode[level];
    if (f === undefined) throw new Error(`no decode factor for level ${level}`);
    return f;
  };
  const px = (h: ImageHost, density: number, factor: number) => {
    const s = decodeSize(h.layout, h.source, density, env.decodeCap, factor);
    return s.w * s.h;
  };
  const below = steps[top - 1];
  if (below === undefined) throw new Error("zoom.steps needs two steps");
  // shortcut: the zone is 1.25 viewports (zoneDe in components/village/iso/detail.ts), widened by the hysteresis; move to layout.zoom when the camera (G5) reads them from content.
  const zoomLow = below * (1 - hysteresis);
  const zw = (1.25 * env.viewport.w) / zoomLow;
  const zh = (1.25 * env.viewport.h) / zoomLow;

  const z = env.zone;
  const inZone = (h: ImageHost) =>
    h.rect.x < z.x + z.w &&
    h.rect.x + h.rect.w > z.x &&
    h.rect.y < z.y + z.h &&
    h.rect.y + h.rect.h > z.y;
  const pairs = new Set<string>();
  const assetPairs = new Set<string>();
  for (const h of hosts) {
    // shortcut: a host outside the zone decodes at level 1 (palierPour in components/village/iso/detail.ts); move to layout.zoom when the camera (G5) reads it from content.
    const level = env.zoomLevel >= top && !inZone(h) ? 1 : env.zoomLevel;
    const s = decodeSize(h.layout, h.source, env.density, env.decodeCap, factorAt(level));
    pairs.add(`${s.w}x${s.h}`);
    assetPairs.add(`${h.asset ?? h.entity}@${s.w}x${s.h}`);
  }

  // The decoded MB per zoom level at one density.
  const mbAt = (d: number): number[] => {
    const toMb = (n: number) => (n * 4) / 2 ** 20;
    const out: number[] = [];
    for (let level = 0; level < top; level++) {
      out.push(toMb(hosts.reduce((n, h) => n + px(h, d, factorAt(level)), 0)));
    }
    // Top level: every host at level 1, plus the gain of the hosts the zone reaches. The best zone has
    // its left and top edges just inside some host's right and bottom edges, and only hosts that gain matter.
    const gainers = hosts
      .map((h) => ({ h, gain: px(h, d, factorAt(top)) - px(h, d, factorAt(1)) }))
      .filter((g) => g.gain > 0);
    const best = worstGain(gainers, zw, zh);
    out.push(toMb(hosts.reduce((n, h) => n + px(h, d, factorAt(1)), 0) + best));
    return out;
  };
  const mb = Object.fromEntries(DENSITIES.map((key) => [key, mbAt(Number(key))])) as DecodeMb;
  const dimmed = hosts.filter((h) => h.opacity < 1);
  // a density outside the three columns (png's 1, the device's own) is computed on its own
  const here =
    (mb as Record<string, number[] | undefined>)[String(env.density)] ?? mbAt(env.density);
  return {
    pairs: [...pairs],
    assetPairs: [...assetPairs],
    dimmed: dimmed.length,
    dimmedGround: dimmed.filter((h) => h.ground).length,
    mb,
    mbHere: mbFound(here[env.zoomLevel], env.zoomLevel),
  };
}
