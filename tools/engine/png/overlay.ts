// Scene to PNG: debug layers (ids, footprints, ranks, grid, budget) and their legend.

import { HAUTEUR_BARRE } from "@/components/village/iso/bulle";
import { HAUTEUR_BANDEAU } from "@/components/village/iso/disposition";
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { project, unproject } from "@/src/engine/core/projection";
import { budget, type CostSum } from "@/src/engine/scene/budget";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Entity, LayerId, Rect, Scene } from "@/src/engine/scene/types";
import { fillToken, type Pt, type Raster, strokeMask } from "./draw";
import { drawText } from "./font";
import { APP_BAND, APP_SCREEN } from "./resolve";

export const OVERLAY_NAMES = ["ids", "footprints", "ranks", "grid", "budget"] as const;
export type OverlayName = (typeof OVERLAY_NAMES)[number];
/** Legend number ("1".."N") to the entity it labels. */
export type Legend = Record<string, { id: string; layer: LayerId; rank: number; cost: CostSum }>;

/** The cost of an entity alone: the budget of a scene holding only it. */
function costOf(scene: Scene, layer: LayerId, e: Entity): CostSum {
  const only = { ...scene, layers: { ...scene.layers } };
  for (const l of LAYERS) only.layers[l] = [];
  only.layers[layer] = [e];
  const { bounds } = scene;
  const env = { density: 1, viewport: bounds, zoomLevel: 1, zone: bounds };
  return budget(only, null, "standard", env, content).total;
}

/** Text with a 1 px dark outline, so a digit reads on any art. */
function label(r: Raster, x: number, y: number, text: string, colour: string): void {
  for (const [dx, dy] of [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j] as const))) {
    if (dx || dy) drawText(r, x + dx, y + dy, text, "black");
  }
  drawText(r, x, y, text, colour);
}

const diamond = (corner: Pt, w: number, h: number): Pt[] =>
  [
    corner,
    [corner[0] + w, corner[1]],
    [corner[0] + w, corner[1] + h],
    [corner[0], corner[1] + h],
  ].map((c) => project(c as Pt) as Pt);

/** Do two rectangles overlap? */
const meets = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Every integer cell as a faint diamond, every fifth line stronger, and (at scale 1 or more) its `gx,gy` at its centre. */
function gridLayer(r: Raster, bounds: Rect, px: (p: Pt) => Pt, k: number): void {
  const corners = [0, 1].flatMap((i) =>
    [0, 1].map((j) => unproject([bounds.x + i * bounds.w, bounds.y + j * bounds.h])),
  );
  const span = (a: 0 | 1) => corners.map((c) => c[a]);
  const [g0, g1] = [Math.min(...span(0)), Math.max(...span(0))];
  const [h0, h1] = [Math.min(...span(1)), Math.max(...span(1))];
  const [cells, majors, names]: [Pt[][], Pt[][], [string, Pt][]] = [[], [], []];
  const fifth = (g: number) => ((g % 5) + 5) % 5 === 0;
  // only the map's own cells are named: one beyond it is never a place `engine move` takes
  const { origin, size } = content.mapAt(1).layout;
  const onMap = (g: number) => g >= origin && g < origin + size;
  for (let gx = Math.floor(g0); gx < g1; gx++) {
    for (let gy = Math.floor(h0); gy < h1; gy++) {
      cells.push(diamond([gx, gy], 1, 1).map(px));
      // A fifth line is the cell's own two edges at gx and gy, so the next cell does not double it.
      const line = (a: Pt, b: Pt) => majors.push([a, b].map((c) => px(project(c) as Pt)));
      if (fifth(gx)) line([gx, gy], [gx, gy + 1]);
      if (fifth(gy)) line([gx, gy], [gx + 1, gy]);
      // shortcut: labels need room for ~"-12,-12" per cell, so a zoomed-out render is lines only.
      if (k >= 1 && onMap(gx) && onMap(gy))
        names.push([`${gx},${gy}`, px(project([gx + 0.5, gy + 0.5]) as Pt)]);
    }
  }
  fillToken(r, strokeMask(r.w, r.h, cells, 1), "white", 0.3);
  fillToken(r, strokeMask(r.w, r.h, majors, 1), "white", 0.4);
  for (const [text, [cx, cy]] of names)
    label(r, Math.round(cx - (text.length * 6 - 1) / 2), Math.round(cy - 3), text, "white");
}

/** Draws the overlays onto `r` and returns the legend. */
export function overlay(
  r: Raster,
  scene: Scene,
  names: readonly OverlayName[],
  /** `within`: only the entities whose pose meets this rectangle are labelled and listed. */
  options: { scale: number; within?: Rect },
): Legend {
  const { bounds } = scene;
  const { scale: k, within } = options;
  const px = ([x, y]: Pt): Pt => [(x - bounds.x) * k, (y - bounds.y) * k];
  const legend: Legend = {};
  const listed = LAYERS.flatMap((layer) =>
    scene.layers[layer].map((e, rank) => ({ e, layer, rank })),
  ).filter(
    ({ e }) => e.kind !== "world" && e.kind !== "ground" && (!within || meets(e.pose, within)),
  );
  listed.forEach(({ e, layer, rank }, i) => {
    legend[String(i + 1)] = { id: e.id, layer, rank, cost: costOf(scene, layer, e) };
  });
  const has = (n: OverlayName) => names.includes(n);
  if (has("grid")) gridLayer(r, bounds, px, k);
  if (has("footprints")) {
    const outlines = listed.map(({ e }) =>
      diamond(e.footprint.corner as Pt, e.footprint.size[0], e.footprint.size[1]).map(px),
    );
    fillToken(r, strokeMask(r.w, r.h, outlines, 1), "gold300");
  }
  listed.forEach(({ e, rank }, i) => {
    const [x, y] = px([e.pose.x, e.pose.y]);
    const [w, h] = [e.pose.w * k, e.pose.h * k];
    const at = (text: string, ax: number, ay: number, colour: string) =>
      label(r, Math.round(ax), Math.round(ay), text, colour);
    const n = String(i + 1);
    if (has("ids")) at(n, x + w / 2 - (n.length * 6 - 1) / 2, y + h / 2 - 3, "white");
    if (has("ranks")) at(String(rank), x + 2, y + 2, "gold300");
    if (has("budget")) at(String(legend[n]?.cost.hostViews), x + 2, y + h - 9, "gold100");
  });
  return legend;
}

const rgba = (raw: string): [number, number, number, number] => {
  const [r = 0, g = 0, b = 0, a = 1] = Array.from(raw.matchAll(/[\d.]+/g), (m) => Number(m[0]));
  return [r, g, b, a];
};
const hex = (raw: string): [number, number, number, number] => [
  ...([1, 3, 5].map((i) => Number.parseInt(raw.slice(i, i + 2), 16)) as [number, number, number]),
  1,
];

/** The app's interface over the map box (VillageScene.tsx `heroLayers`), drawn on a copy of `map` and returned taller: the top scrim (status inset + 48 dp, bgOverlaySoft to clear), the bottom scrim over the title block (TITLE_BLOCK + 24 dp, clear, bgOverlay at 80 %, bgDark), then flat bands for the drawer strip and the tab bar with the gesture inset. `px` is one screen dp in pixels (scale over the camera's zoom). */
export function scrims(map: Raster, px: number, band = APP_BAND): Raster {
  const dp = (n: number) => Math.round(n * px);
  const [barH, stripH] = [dp(HAUTEUR_BARRE + APP_SCREEN.insetBottom), dp(HAUTEUR_BANDEAU)];
  const out: Raster = {
    w: map.w,
    h: map.h + stripH + barH,
    data: new Uint8Array(map.w * (map.h + stripH + barH) * 4),
  };
  out.data.set(map.data);
  const over = (y: number, [r, g, b, a]: [number, number, number, number]) => {
    for (let x = 0; x < out.w; x++) {
      const i = (y * out.w + x) * 4;
      for (const [k, c] of [r, g, b].entries()) {
        out.data[i + k] = Math.round(c * a + (out.data[i + k] ?? 0) * (1 - a));
      }
      out.data[i + 3] = 255;
    }
  };
  const soft = rgba(rawColors.bgOverlaySoft);
  const top = dp(band.top);
  for (let y = 0; y < top; y++) over(y, [soft[0], soft[1], soft[2], soft[3] * (1 - y / (top - 1))]);
  const [strong, solid] = [rgba(rawColors.bgOverlay), hex(rawColors.bgDark)];
  const bottom = dp(band.bottom);
  for (let j = 0; j < bottom; j++) {
    const t = j / (bottom - 1);
    const [c, a0, a1, t0, t1] =
      t < 0.8 ? [strong, 0, strong[3], 0, 0.8] : [solid, strong[3], 1, 0.8, 1];
    over(map.h - bottom + j, [c[0], c[1], c[2], a0 + ((a1 - a0) * (t - t0)) / (t1 - t0)]);
  }
  for (let y = map.h; y < out.h; y++) {
    over(y, hex(y < map.h + stripH ? rawColors.surface2 : rawColors.surface));
  }
  return out;
}
