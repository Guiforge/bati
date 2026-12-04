// `agree`: png's entity boxes against the atelier's DOM boxes, five scenes.

import assert from "node:assert/strict";
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { doorStops, pointAt } from "@/src/engine/behaviour/plan";
import { DOOR_GLOW, isFirefly, LIGHT_TOKEN } from "@/src/engine/lighting/lights";
import { at0 } from "./at0";
import type { Scenes } from "./atelier";
import { actorBoxes } from "./png/actors";
import { drawScene } from "./png/draw";
import { appWave, nodeHasArt } from "./png/lights";
import { type Box, drawnBoxes, partBoxes } from "./png/resolve";
import { bad, line, maxBases, type Result, sceneOf } from "./scene-cmd";

export const AGREE_LEVELS = [1, 3, 6, 9, 12] as const;
export const AGREE_TOLERANCE_PX = 1;

export type Disagreement = { id: string; png: Box | null; app: Box | null; deltaPx: number | null };
export type AgreeDeps = {
  appBoxes: (
    levels: readonly number[],
    keep: boolean,
  ) => { code: 0; scenes: Scenes } | { code: 1 | 3; reason: string };
  draw: (level: number) => string | null;
  /** The night lights png fails to draw at a level; default `missingLights`. */
  lights?: (level: number) => { lights: number; missing: LightMiss[] };
};

const LUEUR = [1, 3, 5].map((i) => Number.parseInt(rawColors[LIGHT_TOKEN].slice(i, i + 2), 16));
export type LightMiss = { id: string; t: number; at: readonly [number, number] };

/** Every light the app mounts at `level` at night, drawn with `draw` on a 1 px scene: the missing ones. */
export function missingLights(
  level: number,
  draw: typeof drawScene = drawScene,
): { lights: number; missing: LightMiss[] } {
  const scene = sceneOf({
    n: level,
    light: "night",
    quality: "standard",
    day: 1,
    bases: maxBases(level),
  });
  const plan = appWave(level, "night");
  const probes: (LightMiss & { id: string })[] = [];
  // A light host is a building: a skirt carries its building's configId too.
  const entities = Object.values(scene.layers)
    .flat()
    .filter((e) => e.kind === "building");
  for (const [config, stops] of Object.entries(doorStops(plan)))
    for (const s of stops)
      for (const host of entities.filter((e) => e.configId === config)) {
        const t = s.t0 + s.durationMs / 2;
        const first = stops.find((x) => x.t0 <= t && t < x.t0 + x.durationMs);
        assert(first); // s itself holds its middle instant
        probes.push({
          id: `${host.id}/door`,
          t,
          at: [first.from[0] + DOOR_GLOW.at[0], first.from[1] + DOOR_GLOW.at[1]],
        });
      }
  for (const a of plan.actors)
    if (isFirefly(a, "night", nodeHasArt)) probes.push({ id: a.id, t: 0, at: pointAt(a, 0) });
  const missing = probes.filter((p) => {
    const bounds = { x: p.at[0] - 0.5, y: p.at[1] - 0.5, w: 1, h: 1 };
    const r = draw(
      { light: "night", ground: [], scene: { ...scene, bounds }, plan, ambiance: null, t: p.t },
      () => null,
    );
    const px = [0, 1, 2, 3].map((i) => at0(r.data, i));
    return !(px[3] === 255 && LUEUR.every((c, i) => Math.abs(at0(px, i) - c) <= 24));
  });
  return { lights: probes.length, missing: missing.map(({ id, t, at }) => ({ id, t, at })) };
}

/** The atelier link whose scene is the CLI's `villageInput(level, "day", null, "standard", 1)`. */
export function agreeQuery(level: number): string {
  return `palier=${level}&ambiance=day&nu=1&fige=1&quality=standard&peint=tout`;
}

const SKIPPED = "tools/render is not installed, run npm run render:setup";

const delta = (p: Box, a: Box) =>
  Math.max(Math.abs(p.x - a.x), Math.abs(p.y - a.y), Math.abs(p.w - a.w), Math.abs(p.h - a.h));

export function compareBoxes(
  png: Record<string, Box>,
  app: Record<string, Box>,
): { entities: number; maxDeltaPx: number; disagreements: Disagreement[] } {
  const ids = [...new Set([...Object.keys(png), ...Object.keys(app)])].sort();
  let maxDeltaPx = 0;
  const disagreements: Disagreement[] = [];
  for (const id of ids) {
    const [p, a] = [png[id] ?? null, app[id] ?? null];
    if (p === null || a === null || !Number.isFinite(delta(p, a))) {
      disagreements.push({ id, png: p, app: a, deltaPx: null });
      continue;
    }
    const deltaPx = delta(p, a);
    maxDeltaPx = Math.max(maxDeltaPx, deltaPx);
    if (deltaPx > AGREE_TOLERANCE_PX) disagreements.push({ id, png: p, app: a, deltaPx });
  }
  return { entities: ids.length, maxDeltaPx, disagreements };
}

/** `agree [--json] [--keep]`: png's boxes against the atelier's, at every AGREE_LEVELS scene. */
export function runAgree(argv: readonly string[], deps: AgreeDeps): Result {
  const flag = argv.find((a) => a !== "--json" && a !== "--keep");
  if (flag !== undefined) return bad("flag", "--json | --keep", flag, true);
  const files: string[] = [];
  for (const level of AGREE_LEVELS) {
    const file = deps.draw(level);
    if (file === null)
      return { code: 3, stdout: line({ ok: false, skipped: SKIPPED }), stderr: "" };
    files.push(file);
  }
  const app = deps.appBoxes(AGREE_LEVELS, argv.includes("--keep"));
  if (!("scenes" in app)) {
    const [code, key] = app.code === 3 ? [3, "skipped"] : [1, "error"];
    return { code, stdout: line({ ok: false, [key]: app.reason }), stderr: "" };
  }
  const scenes = AGREE_LEVELS.map((level, i) => {
    const there = app.scenes[String(level)];
    // the atelier draws dev-iso, which claims a max hero's bases (ce5b3d4ae), so png reads the same
    const scene = sceneOf({
      n: level,
      light: "day",
      quality: "standard",
      day: 1,
      bases: maxBases(level),
    });
    const night = (deps.lights ?? missingLights)(level);
    return {
      level,
      png: files[i],
      lights: night.lights,
      missingLights: night.missing,
      ...compareBoxes(
        {
          ...drawnBoxes(scene, "day", content, there ? level : undefined),
          ...partBoxes(scene, "day", content),
          // the atelier sits at t 0 of wave 0
          ...actorBoxes(appWave(level, "day"), "day", 0),
        },
        there?.boxes ?? {},
      ),
    };
  });
  const ok = scenes.every((s) => s.disagreements.length === 0 && s.missingLights.length === 0);
  const maxDeltaPx = Math.max(...scenes.map((s) => s.maxDeltaPx));
  return { code: ok ? 0 : 1, stdout: line({ ok, maxDeltaPx, scenes }), stderr: "" };
}
