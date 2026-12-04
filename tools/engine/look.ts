// The look gate: the rows of the style bible's §13 measured over RGBA, and the verdict against a reference.
import type { Scene } from "@/src/engine/scene/types";

export type Rgba = { w: number; h: number; data: Uint8Array | Uint8ClampedArray };

export type Row =
  | "valueRange"
  | "nearBlack"
  | "warmAccent"
  | "largestFlat"
  | "villageWidth"
  | "cornersClosed"
  | "skirt"
  | "floating";

type NumericRow = Exclude<Row, "skirt" | "floating">;
export const TOLERANCE = 0.01;
const day = {
  valueRange: [0.25, 1],
  nearBlack: [0.12, 0.2],
  warmAccent: [0.05, 0.15],
  largestFlat: [0, 0.1],
  villageWidth: [0.6, 1],
  cornersClosed: [2, 4],
  skirt: true,
  floating: 0,
} as const;
// Night keeps at least 3 % warm (§13 row 12).
export const TARGETS = { day, night: { ...day, warmAccent: [0.03, 0.15] } } as const;

type Box = { x: number; y: number; w: number; h: number };
const poses = (scene: Scene, kinds: readonly string[]) =>
  (Object.values(scene.layers) as readonly (readonly { kind: string; pose: Box }[])[])
    .flat()
    .filter((e) => kinds.includes(e.kind))
    .map((e) => e.pose);

/** §13 row 2: share of the frame's width covered by buildings (union of their x-intervals). */
export const villageWidth = (scene: Scene): number => {
  const { x, y, w, h } = scene.bounds;
  const spans = poses(scene, ["building"])
    .filter((p) => p.x < x + w && p.x + p.w > x && p.y < y + h && p.y + p.h > y)
    .map((p) => [Math.max(p.x, x), Math.min(p.x + p.w, x + w)] as const)
    .sort((a, b) => a[0] - b[0]);
  let covered = 0;
  let end = x;
  for (const [from, to] of spans) {
    covered += Math.max(0, to - Math.max(from, end));
    end = Math.max(end, to);
  }
  return round3(covered / w);
};
/** §13 row 10: how many of the frame's four corner squares (a tenth of it) a decor, forest, world or building overlaps. */
export const cornersClosed = (scene: Scene): number => {
  const { x, y, w, h } = scene.bounds;
  const hit = poses(scene, ["decor", "forest", "world", "building"]);
  return [0, 1]
    .flatMap((i) => [0, 1].map((j) => [x + i * 0.9 * w, y + j * 0.9 * h] as const))
    .filter(([cx, cy]) =>
      hit.some((p) => p.x < cx + w / 10 && p.x + p.w > cx && p.y < cy + h / 10 && p.y + p.h > cy),
    ).length;
};

const round3 = (n: number) => Math.round(n * 1e3) / 1e3;
/** Each opaque pixel (alpha 0 is ignored) as [r, g, b]. */
const opaque = ({ data }: Rgba): [number, number, number][] => {
  const out: [number, number, number][] = [];
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] !== 0) out.push([...data.subarray(i, i + 3)] as [number, number, number]);
  return out;
};
const luma = ([r, g, b]: readonly [number, number, number]) =>
  (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const share = (px: readonly unknown[], n: number) => (px.length === 0 ? 0 : round3(n / px.length));

// §13 row 3: p90 - p10 of luma (nearest rank).
export const valueRange = (img: Rgba): number => {
  const ys = opaque(img)
    .map(luma)
    .sort((a, b) => a - b);
  const at = (p: number) => ys[Math.ceil(p * ys.length) - 1] as number;
  return ys.length === 0 ? 0 : round3(at(0.9) - at(0.1));
};
// §13 row 4: share of pixels with luma under 0.1.
export const nearBlack = (img: Rgba): number => {
  const px = opaque(img);
  return share(px, px.filter((p) => luma(p) < 0.1).length);
};
// §13 row 5: share of saturated warm pixels; its "80 % of saturated pixels warm" clause is not measured (HSV S >= 0.4, V >= 0.25, hue under 60 or from 330 degrees).
export const warmAccent = (img: Rgba): number => {
  const px = opaque(img);
  const warm = px.filter(([r, g, b]) => {
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (max === 0 || d / max < 0.4 || max / 255 < 0.25) return false;
    // red is the top channel and 60 * (g - b) / d lies in [-30, 60): hue in [330, 60)
    return max === r && (g - b) / d >= -0.5 && (g - b) / d < 1;
  });
  return share(px, warm.length);
};
// §13 row 1: share of the most common colour at 4 bits a channel.
export const largestFlat = (img: Rgba): number => {
  const px = opaque(img);
  const counts = new Map<number, number>();
  for (const [r, g, b] of px) {
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return share(px, Math.max(0, ...counts.values()));
};
/** How far `value` of a numeric `row` lies outside the light's band. */
export const distance = (row: Row, value: number, light: "day" | "night"): number => {
  const [lo, hi] = TARGETS[light][row as NumericRow];
  return Math.max(lo - value, value - hi, 0);
};
/** True when `found` is worse than `reference` for `row`, beyond TOLERANCE. */
export const worse = (
  row: Row,
  found: number | boolean,
  reference: number | boolean,
  light: "day" | "night",
): boolean => {
  if (row === "skirt") return reference === true && found === false;
  if (row === "floating") return Number(found) > Number(reference);
  return distance(row, Number(found), light) > distance(row, Number(reference), light) + TOLERANCE;
};
