// G8L-35: the monument's visible share in the opening frame, as png draws it (figures and effects included).
//   cp visible.ts.txt visible.ts; npx tsx visible.ts [max|player]   (from the repo root)
// The frame is drawn twice at the opening clock (the app's wave 0 start), with and without the campfire's entity:
// a pixel that differs is one of the monument's showing. The share is that count over the opaque pixels (alpha 128
// or more) of its painting at the same scale, and only pixels over those count. Removing it also removes its two flames, so a flame over its own
// painting counts as shown: "only its own braziers in front". Also prints its painted box on screen in dp.
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { coverOf, frameScene, openingBox } from "@/src/engine/core/camera";
import { decodeArt, pngFrames } from "@/tools/engine/png/index";
import { appWave } from "@/tools/engine/png/lights";
import { APP_BAND, bodyKey, PHONE_AREA } from "@/tools/engine/png/resolve";
import { sceneOf } from "@/tools/engine/scene-cmd";

const state = (process.argv[2] ?? "max") as "max" | "player";
const SCALE = 2;
for (const n of [10, 11, 12]) {
  const scene0 = sceneOf({ n, light: "day", quality: "standard", day: 1, state });
  const frame = frameScene(openingBox(scene0), PHONE_AREA, content.mapMeta.zoom, APP_BAND);
  const k = SCALE * frame.zoom;
  const c = coverOf(frame, PHONE_AREA, scene0.bounds);
  const [x0, y0] = [Math.floor(c.x * k), Math.floor(c.y * k)];
  const bounds = { x: x0 / k, y: y0 / k, w: Math.ceil(c.w * k) / k, h: Math.ceil(c.h * k) / k };
  const veil = (s: typeof scene0) => ({
    ...s,
    bounds,
    layers: {
      ...s.layers,
      ambiance: s.layers.ambiance.map((e) => (e.configId === "veil" ? { ...e, pose: bounds } : e)),
    },
  });
  const mon = scene0.layers.objects.find((e) => e.id === "building:campfire");
  if (!mon) throw new Error("no campfire");
  const without = {
    ...scene0,
    layers: { ...scene0.layers, objects: scene0.layers.objects.filter((e) => e !== mon) },
  };
  const plan = appWave(n, "day");
  const draw = (s: typeof scene0) =>
    pngFrames(
      {
        light: "day",
        ground: [],
        stream: [],
        roads: [],
        level: n,
        plan,
        scene: veil(s),
        scale: k,
        t: plan.startMs,
      } as never,
      [plan.startMs],
    )[0];
  const [a, b] = [draw(scene0), draw(without)];
  if (!a || !b) throw new Error("no frame");
  const key = bodyKey(mon, "day", content);
  const art = key ? decodeArt(new Set([key])).get(key) : undefined;
  if (!art) throw new Error("no art");
  // a pixel counts only over the painting's own opaque pixels: its flames' glow and light around it do not
  const mine = (x: number, y: number) => {
    const ax = Math.floor(((x + 0.5) / k + bounds.x - mon.pose.x) * (art.w / mon.pose.w));
    const ay = Math.floor(((y + 0.5) / k + bounds.y - mon.pose.y) * (art.w / mon.pose.w));
    return (
      ax >= 0 &&
      ay >= 0 &&
      ax < art.w &&
      ay < art.h &&
      (art.data[(ay * art.w + ax) * 4 + 3] ?? 0) >= 128
    );
  };
  let shown = 0;
  // only the band the scrims leave clear counts as seen
  const top = Math.ceil(
    (APP_BAND.top / frame.zoom - (bounds.y - (frame.y - PHONE_AREA.h / 2 / frame.zoom))) * k,
  );
  const foot = Math.floor(
    ((PHONE_AREA.h - APP_BAND.bottom) / frame.zoom -
      (bounds.y - (frame.y - PHONE_AREA.h / 2 / frame.zoom))) *
      k,
  );
  for (let y = Math.max(0, top); y < Math.min(a.h, foot); y++)
    for (let x = 0; x < a.w; x++) {
      if (!mine(x, y)) continue;
      const i = (y * a.w + x) * 4;
      if (
        Math.abs((a.data[i] ?? 0) - (b.data[i] ?? 0)) +
          Math.abs((a.data[i + 1] ?? 0) - (b.data[i + 1] ?? 0)) +
          Math.abs((a.data[i + 2] ?? 0) - (b.data[i + 2] ?? 0)) >
        6
      )
        shown++;
    }
  let opaque = 0;
  for (let i = 3; i < art.data.length; i += 4) if ((art.data[i] ?? 0) >= 128) opaque++;
  const px = opaque * ((mon.pose.w * k) / art.w) ** 2;
  const m = maskOf("campfire")[mon.slot[0]?.visual ?? ""];
  let [c0, r0, c1, r1] = [Infinity, Infinity, -1, -1];
  m?.bits.forEach((bit, i) => {
    if (bit !== 1 || !m) return;
    const [cc, rr] = [i % m.w, Math.floor(i / m.w)];
    [c0, c1, r0, r1] = [Math.min(c0, cc), Math.max(c1, cc), Math.min(r0, rr), Math.max(r1, rr)];
  });
  const u = m ? mon.pose.w / m.w : 0;
  process.stdout.write(
    `${JSON.stringify({
      level: n,
      state,
      visual: mon.slot[0]?.visual,
      visible: Math.round((1000 * shown) / px) / 10,
      boxDp: [
        Math.round((c1 - c0 + 1) * u * frame.zoom),
        Math.round((r1 - r0 + 1) * u * frame.zoom),
      ],
      zoom: frame.zoom,
    })}\n`,
  );
}
