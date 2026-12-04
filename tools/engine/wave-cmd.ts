// `wave --day D --wave N [--band B] [--json]`: the wave plan of the CLI's default village.
// Wave n is the n-th wave since mount, chained from wave 0 at 0 ms, no party and no favoured actor;
// at rich quality, in the light of `--band` (night is night, every other band is day), so animals and birds are planned too (standard has them as well, lite has none).

import * as content from "@/content/village/generated/index.node";
import type { VisualStage } from "@/src/engine/behaviour/life";
import { planWave, type WavePlan } from "@/src/engine/behaviour/plan";
import { waveTarget } from "@/src/engine/core/time";
import { drawnStage } from "@/src/engine/scene/buildings";
import { standingAt } from "@/src/engine/scene/ground";
import { maxLevel } from "@/src/engine/scene/square";
import { lightOf } from "@/src/village/light";
import { bad, bandOf, flagError, flagsOf, line, type Result, sceneOf } from "./scene-cmd";
import { BANDS } from "./schema/band";

export function runWave(argv: readonly string[]): Result {
  const json = argv.includes("--json");
  const flags = flagsOf(argv, ["--day", "--wave", "--band"]);
  const failed = flagError(flags, json, "--json | --day | --wave | --band", "wave");
  if (failed) return failed;
  const rawDay = flags.values.get("--day") ?? "1";
  if (!/^\d+$/.test(rawDay)) return bad("day", "a non-negative integer", rawDay, json);
  const rawWave = flags.values.get("--wave") ?? "0";
  if (!/^\d+$/.test(rawWave)) return bad("wave", "a non-negative integer", rawWave, json);
  const rawBand = flags.values.get("--band") ?? "day";
  const band = bandOf(rawBand);
  if (!band) return bad("band", BANDS.join(" | "), rawBand, json);
  const light = lightOf(band);
  const day = Number(rawDay);
  const last = Number(rawWave);
  const n = maxLevel(content);
  const scene = sceneOf({ n, light, quality: "rich", day, band });
  const stages: Record<string, VisualStage> = Object.fromEntries(
    standingAt(content, n).flatMap((id) => {
      const found = drawnStage(content.buildingOf(id), n, 0, light);
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  const waveAt = (k: number, prev: WavePlan | null) =>
    planWave({
      scene,
      content,
      day,
      waveNumber: k,
      waveSinceMount: k,
      start: prev?.ends ?? {},
      party: false,
      favoured: null,
      startMs: prev ? waveTarget(prev.startMs) : 0,
      villageLevel: n,
      light,
      band,
      quality: "rich",
      stages,
    });
  let p = waveAt(0, null);
  for (let k = 1; k <= last; k++) p = waveAt(k, p);
  const segments = p.actors.flatMap((a) => a.segments.map((s) => ({ actor: a.id, ...s })));
  const shaped = {
    wave: p.wave,
    startMs: p.startMs,
    party: p.party,
    walkers: p.walkers,
    actors: p.actors.map(({ id, kind, configId, steps }) => ({ id, kind, configId, steps })),
    segments,
    ends: p.ends,
    effectsOn: p.effectsOn,
  };
  const text = `wave ${p.wave}: ${p.actors.length} actors, ${segments.length} segments, ${p.walkers.length} walkers\n`;
  return { code: 0, stdout: json ? line(shaped) : text, stderr: "" };
}
