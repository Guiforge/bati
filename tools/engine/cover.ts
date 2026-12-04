// How much of each building's painted pixels later-drawn sprites hide (G8L-14): a trophy must stay visible.

import * as content from "@/content/village/generated/index.node";
import type { Entity } from "@/src/engine/scene/types";
import { at0 } from "./at0";
import { contain, type Raster, type SheetInfo } from "./png/draw";
import { decodeArt } from "./png/index";
import { bodyKey, bodySheet, partRefs } from "./png/resolve";
import { sceneOf } from "./scene-cmd";

export type Cover = { configId: string; px: number; hidden: number; by: Record<string, number> };

/** A building, or a landmark decor (`zoom.landmarks`, G8L-26: the monument): what the cover counts. */
const isTrophy = (e: Entity) =>
  e.kind === "building" || (content.mapMeta.zoom.landmarks ?? []).includes(e.configId);

type Img = { raster: Raster; box: { x: number; y: number; w: number; h: number } };

/** Writes entity `i` into `top` wherever the image (a sheet's rest or first frame) is opaque at the pixel centre, and returns those pixels. */
function paint(top: Int32Array, w: number, h: number, i: number, { raster, box }: Img): number[] {
  const s: SheetInfo | undefined = raster.sheet;
  const [fw, fh] = s ? s.frame : [raster.w, raster.h];
  const f = s ? (s.rest ?? 0) : 0;
  const [cx, cy] = s ? [(f % s.columns) * fw, Math.floor(f / s.columns) * fh] : [0, 0];
  const b = contain(box, fw, fh);
  const out: number[] = [];
  for (let py = Math.max(0, Math.ceil(b.y - 0.5)); py < Math.min(h, b.y + b.h - 0.5); py++)
    for (let px = Math.max(0, Math.ceil(b.x - 0.5)); px < Math.min(w, b.x + b.w - 0.5); px++) {
      const sx = cx + Math.min(fw - 1, Math.floor(((px + 0.5 - b.x) * fw) / b.w));
      const sy = cy + Math.min(fh - 1, Math.floor(((py + 0.5 - b.y) * fh) / b.h));
      if (at0(raster.data, (sy * raster.w + sx) * 4 + 3) < 128) continue;
      top[py * w + px] = i;
      out.push(py * w + px);
    }
  return out;
}

/**
 * Per building and landmark (`zoom.landmarks`, G8L-26) of the level's default village (every standing building at
 * rank = level, as `png` draws it; or the `village` state and claimed bases given), by day: its opaque pixels at 1 px per dp, and the share of them a later object or air sprite paints over. Villagers walk,
 * so inhabitants are left out; a building's own parts and owned pieces never hide it.
 */
export function coverAt(
  level: number,
  village: Pick<Parameters<typeof sceneOf>[0], "state" | "bases" | "crest"> = {},
): Record<string, Cover> {
  const scene = sceneOf({ n: level, light: "day", quality: "standard", day: 1, ...village });
  const es = [...scene.layers.objects, ...scene.layers.air].filter((e) => e.kind !== "inhabitant");
  const sheetOf = (e: Entity) => bodySheet(e, "day", content);
  const keyOf = (e: Entity) => sheetOf(e)?.key ?? bodyKey(e, "day", content);
  const keys = new Set<string>();
  for (const e of es) {
    const k = keyOf(e);
    if (k) keys.add(k);
    for (const r of partRefs(e, "day", content)) keys.add(r.key);
  }
  const rasters = decodeArt(keys);
  const { bounds } = scene;
  const [w, h] = [Math.ceil(bounds.w), Math.ceil(bounds.h)];
  const top = new Int32Array(w * h).fill(-1);
  const local = (b: Img["box"]) => ({ x: b.x - bounds.x, y: b.y - bounds.y, w: b.w, h: b.h });
  const owned = new Map<number, Set<number>>();
  es.forEach((e, i) => {
    const imgs: Img[] = [];
    const body = rasters.get(keyOf(e) ?? "");
    if (body) imgs.push({ raster: { ...body, sheet: sheetOf(e)?.sheet }, box: local(e.pose) });
    for (const r of partRefs(e, "day", content)) {
      const raster = rasters.get(r.key);
      if (raster) imgs.push({ raster: { ...raster, sheet: r.sheet }, box: local(r.box) });
    }
    const px = imgs.flatMap((img) => paint(top, w, h, i, img));
    if (isTrophy(e)) owned.set(i, new Set(px));
  });
  const out: Record<string, Cover> = {};
  for (const [i, px] of owned) {
    const e = es[i] as Entity;
    const by: Record<string, number> = {};
    for (const p of px) {
      const j = top[p] ?? -1;
      // its own pieces (the wall stretches of castle_wall) are the building too
      if (j !== i && es[j]?.owner !== e.id) {
        const id = es[j]?.id ?? "?";
        by[id] = (by[id] ?? 0) + 1;
      }
    }
    const hiddenPx = Object.values(by).reduce((a, n) => a + n, 0);
    const share = (n: number) => Math.round((n / Math.max(px.size, 1)) * 1000) / 1000;
    out[e.id] = {
      configId: e.configId,
      px: px.size,
      hidden: share(hiddenPx),
      by: Object.fromEntries(
        Object.entries(by)
          .filter(([, n]) => n / px.size >= 0.01)
          .map(([id, n]) => [id, share(n)]),
      ),
    };
  }
  return out;
}
