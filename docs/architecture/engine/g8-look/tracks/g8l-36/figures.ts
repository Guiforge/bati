// G8L-36: every figure's drawn height in dp, as png draws the app's opening frame (wave 0 start), state max.
//   cp figures.ts /repo/root/.cache/figures.ts && npx tsx .cache/figures.ts [levels...] [--light night]
// Each figure (a resident, a plan actor, a rig villager at work) is drawn alone: the frame around it with and without it,
// and the rows that differ give its height (head to the bottom of its contact shadow), in map dp.

import type { Entity } from "@/src/engine/scene/types";
import { actorBoxes } from "@/tools/engine/png/actors";
import { pngFrames } from "@/tools/engine/png/index";
import { appWave } from "@/tools/engine/png/lights";
import { sceneOf } from "@/tools/engine/scene-cmd";

const args = process.argv.slice(2);
const light = (args.includes("--light") ? args[args.indexOf("--light") + 1] : "day") as
  | "day"
  | "night";
const levels = args.filter((a) => /^\d+$/.test(a)).map(Number);
const K = 3;
for (const n of levels.length ? levels : [1, 6, 10, 11, 12]) {
  const scene = sceneOf({ n, light, quality: "standard", day: 1, state: "max" });
  const plan = appWave(n, light);
  const t = plan.startMs;
  type Box = { x: number; y: number; w: number; h: number };
  const pad = (b: Box, p = 24): Box => ({
    x: Math.floor(b.x - p),
    y: Math.floor(b.y - p),
    w: Math.ceil(b.w + 2 * p),
    h: Math.ceil(b.h + 2 * p),
  });
  const draw = (s: typeof scene, p: typeof plan, bounds: Box) => {
    const veiled = {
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
        light,
        ground: [],
        stream: [],
        roads: [],
        level: n,
        plan: p,
        scene: veiled,
        scale: K,
        t,
      } as never,
      [t],
    )[0];
  };
  const height = (a: ReturnType<typeof draw>, b: ReturnType<typeof draw>) => {
    if (!a || !b) return 0;
    let [top, bot] = [Infinity, -1];
    for (let y = 0; y < a.h; y++)
      for (let x = 0; x < a.w; x++) {
        const i = (y * a.w + x) * 4;
        const d =
          Math.abs((a.data[i] ?? 0) - (b.data[i] ?? 0)) +
          Math.abs((a.data[i + 1] ?? 0) - (b.data[i + 1] ?? 0)) +
          Math.abs((a.data[i + 2] ?? 0) - (b.data[i + 2] ?? 0));
        if (d > 40) [top, bot] = [Math.min(top, y), Math.max(bot, y)];
      }
    return bot < 0 ? 0 : Math.round(((bot - top + 1) / K) * 10) / 10;
  };
  const rows: { what: string; id: string; h: number; foot: [number, number] }[] = [];
  const objects = scene.layers.objects;
  for (const e of objects.filter((o: Entity) => o.kind === "inhabitant" && o.slot.length > 0)) {
    const bounds = pad(e.pose);
    const without = {
      ...scene,
      layers: { ...scene.layers, objects: objects.filter((o) => o !== e) },
    };
    rows.push({
      what: "resident",
      id: e.id,
      h: height(draw(scene, plan, bounds), draw(without, plan, bounds)),
      foot: [Math.round(e.pose.x + e.pose.w / 2), Math.round(e.pose.y + e.pose.h)],
    });
  }
  const boxes = actorBoxes(plan, light, t);
  for (const a of plan.actors.filter((x) => x.kind === "trader" || x.kind === "animal")) {
    const box = boxes[a.id];
    if (!box) continue;
    const bounds = pad(box);
    const p2 = { ...plan, actors: plan.actors.filter((x) => x !== a) };
    rows.push({
      what: a.kind,
      id: `${a.configId}`,
      h: height(draw(scene, plan, bounds), draw(scene, p2, bounds)),
      foot: [Math.round(box.x + box.w / 2), Math.round(box.y + box.h)],
    });
  }
  for (const f of plan.effectsOn.filter((x) => x.kind === "rig" && x.id)) {
    const host = objects.find((o) => o.id === f.owner);
    const c = host?.traits.effects?.find((x) => x.id === f.id);
    if (!c) continue;
    const bounds = pad({ x: c.at[0] - 40, y: c.at[1] - 80, w: 80, h: 90 }, 0);
    const p2 = { ...plan, effectsOn: plan.effectsOn.filter((x) => x !== f) };
    rows.push({
      what: "rig",
      id: `${f.use}@${host?.configId}`,
      h: height(draw(scene, plan, bounds), draw(scene, p2, bounds)),
      foot: [Math.round(c.at[0]), Math.round(c.at[1])],
    });
  }
  for (const r of rows) process.stdout.write(`${JSON.stringify({ level: n, light, ...r })}\n`);
}
