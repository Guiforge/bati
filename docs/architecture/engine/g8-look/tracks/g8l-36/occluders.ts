// G8L-36: what hides the monument in the opening frame, one thing at a time. Same count as G8L-35's visible.ts (the
// monument's opaque painted pixels inside the band the scrims leave, drawn with and without it at the wave 0 start),
// redrawn without each entity or actor drawn over its box: the share it gives back is what it hides.
//   npx tsx occluders.ts [max|player] [levels...]      (from the repo root, ENGINE_CACHE set)

import * as content from "@/content/village/generated/index.node";
import { frameScene, openingBox } from "@/src/engine/core/camera";
import { actorBoxes } from "@/tools/engine/png/actors";
import { decodeArt, pngFrames } from "@/tools/engine/png/index";
import { appWave } from "@/tools/engine/png/lights";
import { APP_BAND, bodyKey, PHONE_AREA } from "@/tools/engine/png/resolve";
import { sceneOf } from "@/tools/engine/scene-cmd";

const args = process.argv.slice(2);
const state = (args[0] === "player" ? "player" : "max") as "max" | "player";
const levels = args.filter((a) => /^\d+$/.test(a)).map(Number);
const K = 2;
for (const n of levels.length ? levels : [10, 11, 12]) {
  const scene = sceneOf({ n, light: "day", quality: "standard", day: 1, state });
  const frame = frameScene(openingBox(scene), PHONE_AREA, content.mapMeta.zoom, APP_BAND);
  const top = frame.y - PHONE_AREA.h / 2 / frame.zoom;
  const band = {
    y0: top + APP_BAND.top / frame.zoom,
    y1: top + (PHONE_AREA.h - APP_BAND.bottom) / frame.zoom,
  };
  const mon = scene.layers.objects.find((e) => e.id === "building:campfire");
  if (!mon) throw new Error("no campfire");
  const y0 = Math.max(mon.pose.y, band.y0);
  const y1 = Math.min(mon.pose.y + mon.pose.h, band.y1);
  const bounds = {
    x: Math.floor(mon.pose.x),
    y: Math.floor(y0),
    w: Math.ceil(mon.pose.w) + 1,
    h: Math.ceil(y1 - y0),
  };
  const plan = appWave(n, "day");
  type S = typeof scene;
  type P = typeof plan;
  const draw = (s: S, p: P) => {
    const v = {
      ...s,
      bounds,
      layers: {
        ...s.layers,
        ambiance: s.layers.ambiance.map((e) =>
          e.configId === "veil" ? { ...e, pose: bounds } : e,
        ),
      },
    };
    return pngFrames(
      {
        light: "day",
        ground: [],
        stream: [],
        roads: [],
        level: n,
        plan: p,
        scene: v,
        scale: K,
        t: plan.startMs,
      } as never,
      [plan.startMs],
    )[0];
  };
  const drop = (s: S, f: (e: S["layers"]["objects"][number]) => boolean): S => ({
    ...s,
    layers: { ...s.layers, objects: s.layers.objects.filter((e) => !f(e)) },
  });
  const key = bodyKey(mon, "day", content);
  const art = key ? decodeArt(new Set([key])).get(key) : undefined;
  if (!art) throw new Error("no art");
  const mine: boolean[] = [];
  let opaque = 0;
  const W = Math.round(bounds.w * K);
  const H = Math.round(bounds.h * K);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const ax = Math.floor(((x + 0.5) / K + bounds.x - mon.pose.x) * (art.w / mon.pose.w));
      const ay = Math.floor(((y + 0.5) / K + bounds.y - mon.pose.y) * (art.w / mon.pose.w));
      const on =
        ax >= 0 &&
        ay >= 0 &&
        ax < art.w &&
        ay < art.h &&
        (art.data[(ay * art.w + ax) * 4 + 3] ?? 0) >= 128;
      mine.push(on);
      if (on) opaque++;
    }
  const differs = (a: { data: Uint8Array }, b: { data: Uint8Array }, i: number) =>
    Math.abs((a.data[i] ?? 0) - (b.data[i] ?? 0)) +
      Math.abs((a.data[i + 1] ?? 0) - (b.data[i + 1] ?? 0)) +
      Math.abs((a.data[i + 2] ?? 0) - (b.data[i + 2] ?? 0)) >
    6;
  const shown = (s: S, p: P) => {
    const [a, b] = [
      draw(s, p),
      draw(
        drop(s, (e) => e === mon),
        p,
      ),
    ];
    if (!a || !b) return 0;
    let c = 0;
    for (let y = 0; y < Math.min(a.h, H); y++)
      for (let x = 0; x < Math.min(a.w, W); x++)
        if (mine[y * W + x] && differs(a, b, (y * a.w + x) * 4)) c++;
    return c;
  };
  const pct = (c: number) => Math.round((1000 * c) / opaque) / 10;
  const base = shown(scene, plan);
  const out: Record<string, number> = { all: pct(base) };
  const meets = (b: { x: number; y: number; w: number; h: number }) =>
    b.x < bounds.x + bounds.w &&
    b.x + b.w > bounds.x &&
    b.y < bounds.y + bounds.h &&
    b.y + b.h > bounds.y;
  const idx = scene.layers.objects.indexOf(mon);
  for (const e of scene.layers.objects.slice(idx + 1).filter((o) => meets(o.pose))) {
    const g =
      pct(
        shown(
          drop(scene, (o) => o === e),
          plan,
        ),
      ) - pct(base);
    if (g > 0.05) out[e.id] = Math.round(g * 10) / 10;
  }
  const boxes = actorBoxes(plan, "day", plan.startMs);
  for (const a of plan.actors) {
    const b = boxes[a.id];
    if (!b || !meets(b)) continue;
    const g =
      pct(shown(scene, { ...plan, actors: plan.actors.filter((x) => x !== a) })) - pct(base);
    if (g > 0.05) out[`actor:${a.configId}:${a.id}`] = Math.round(g * 10) / 10;
  }
  out.noFigures = pct(
    shown(
      drop(scene, (e) => e.kind === "inhabitant"),
      { ...plan, actors: [] },
    ),
  );
  process.stdout.write(`${JSON.stringify({ level: n, state, ...out })}\n`);
}
