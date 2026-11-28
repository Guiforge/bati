// Lights: the constants of the day and night overlays, a building's baked night pool (G8L-06) and the night glows both renderers draw.
import type { WaveActor } from "../behaviour/plan";
import { project, unproject } from "../core/projection";
import { rngFromKey } from "../core/rng";

// From vivant.ts NUAGES: y is a fraction of the height, r* are dp.
export const CLOUDS: readonly { y: number; rx: number; ry: number; offset: number }[] = [
  { y: 0.36, rx: 300, ry: 120, offset: 0.15 },
  { y: 0.62, rx: 230, ry: 95, offset: 0.65 },
];
/**
 * A building's pool (G8L-06, reshaped by G8L-15): the ground a trophy owns, lit by night and a plinth by day, baked into
 * its skirt so it follows the buildings the player owns and decor never gets one. In grid space it is a rounded square
 * around the footprint, `margin` cells past it and pushed `front` cells toward the viewer, its edge broken by two slow
 * waves of up to `wobble` seeded by the skirt id; a bigger footprint makes a bigger, stronger pool (`strength`).
 * The weight is 1 out to `plateau` cells past the footprint and falls smoothly to 0 at the broken edge.
 */
export const NIGHT_POOL = {
  margin: 0.7,
  front: 0.25,
  round: 3,
  wobble: 0.14,
  plateau: 0.1,
} as const;

/** 0.85 for one cell, 0.9 for a 2x1, 1 from four cells up: a trophy's light grows with its ground. */
const strengthOf = (size: readonly [number, number]) => Math.min(1, 0.8 + 0.05 * size[0] * size[1]);

type Footprint = { corner: readonly [number, number]; size: readonly [number, number] };
// a pool depends on its footprint and key alone; the scene composes the same 21 every frame, so its edge trace is kept
const pools = new Map<string, ReturnType<typeof tracePool>>();

export function poolOf(footprint: Footprint, key = "") {
  const id = JSON.stringify([footprint.corner, footprint.size, key]);
  const seen = pools.get(id);
  if (seen) return seen;
  const made = tracePool(footprint, key);
  pools.set(id, made);
  return made;
}

function tracePool(footprint: Footprint, key: string) {
  const { corner, size } = footprint;
  const c: [number, number] = [
    corner[0] + size[0] / 2 + NIGHT_POOL.front,
    corner[1] + size[1] / 2 + NIGHT_POOL.front,
  ];
  const a: [number, number] = [size[0] / 2 + NIGHT_POOL.margin, size[1] / 2 + NIGHT_POOL.margin];
  const rng = rngFromKey(`pool:${key}`);
  const phase = [rng() * 2 * Math.PI, rng() * 2 * Math.PI];
  const half = Math.max(size[0], size[1]) / 2;
  const plateau = (half + NIGHT_POOL.plateau) / (half + NIGHT_POOL.margin);
  const p = NIGHT_POOL.round;
  const edgeAt = (t: number) =>
    1 +
    NIGHT_POOL.wobble *
      (0.6 * Math.sin(3 * t + (phase[0] ?? 0)) + 0.4 * Math.sin(5 * t + (phase[1] ?? 0)));
  // the map dp box of the painted shape: its broken edge traced at every half degree, so no transparent margin is baked
  const pts = Array.from({ length: 720 }, (_, i) => {
    const t = (i / 720) * 2 * Math.PI;
    const n = (Math.abs(Math.cos(t)) ** p + Math.abs(Math.sin(t)) ** p) ** (1 / p);
    const r = edgeAt(t) / n;
    return project([c[0] + Math.cos(t) * r * a[0], c[1] + Math.sin(t) * r * a[1]]);
  });
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const box = {
    x: Math.min(...xs) - 0.5,
    y: Math.min(...ys) - 0.5,
    w: Math.max(...xs) - Math.min(...xs) + 1,
    h: Math.max(...ys) - Math.min(...ys) + 1,
  };
  /** The pool's weight, 0 to 1, at a map dp point. */
  const weight = (x: number, y: number) => {
    const [gx, gy] = unproject([x, y]);
    const u = (gx - c[0]) / a[0];
    const v = (gy - c[1]) / a[1];
    const d = (Math.abs(u) ** p + Math.abs(v) ** p) ** (1 / p);
    const q = (d / edgeAt(Math.atan2(v, u)) - plateau) / (1 - plateau);
    if (q <= 0) return 1;
    if (q >= 1) return 0;
    return 1 - q * q * (3 - 2 * q);
  };
  /** Cells past the footprint at a map dp point, on the clean rounded square (no wobble): the day plinth's ruler. */
  const past = (x: number, y: number) => {
    const [gx, gy] = unproject([x, y]);
    const u = (gx - c[0]) / a[0];
    const v = (gy - c[1]) / a[1];
    return (Math.abs(u) ** p + Math.abs(v) ** p) ** (1 / p) * (half + NIGHT_POOL.margin) - half;
  };
  return { centre: project(c), box, strength: strengthOf(size), weight, past };
}

/** A door glow and a firefly dot, in dp: the disc's size, then the box shadow's blur and spread around it. The door glow is
 * the lantern a trader holds at a door by night: small, at hand height beside the feet (`at`, dp from the stop's point), never
 * a disc under the feet (G8L-19 judge, A6: it read as a selection marker). */
export const DOOR_GLOW = { size: 4, blur: 8, spread: 2, at: [5, -11] } as const;
// G8L-06: a firefly is a speck, not an orb (the two "orange orbs" over the grove at levels 6 and 12 were these).
export const FIREFLY_DOT = { size: 3, blur: 4, spread: 1 } as const;
/** A growth moment's light, the same shape: read by the app alone, png draws no moments. */
export const MOMENT_LIGHT = { size: 14, blur: 8, spread: 4 } as const;
/** A rawColors key (constants/rawColors.ts); the engine holds the name, the layers read the colour. */
export const LIGHT_TOKEN = "isoLueur";

/** An air actor with no art in this light is a firefly. */
export function isFirefly(
  actor: Pick<WaveActor, "kind" | "configId">,
  light: "day" | "night",
  hasArt: (configId: string, light: "day" | "night") => boolean,
): boolean {
  return actor.kind === "air" && !hasArt(actor.configId, light);
}
