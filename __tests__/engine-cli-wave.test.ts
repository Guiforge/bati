/** @jest-environment node */
import * as content from "@/content/village/generated/index.node";
import type { VisualStage } from "@/src/engine/behaviour/life";
import { planWave, type WavePlan } from "@/src/engine/behaviour/plan";
import { waveTarget } from "@/src/engine/core/time";
import { drawnStage } from "@/src/engine/scene/buildings";
import { standingAt } from "@/src/engine/scene/ground";
import { maxLevel } from "@/src/engine/scene/square";
import { run } from "@/tools/engine/run";
import { sceneOf } from "@/tools/engine/scene-cmd";

const n = maxLevel(content);

// The plan the CLI must print, built here from the planner itself: wave k chains from wave k-1.
const planOf = (day: number, wave: number): WavePlan => {
  const scene = sceneOf({ n, light: "day", quality: "rich", day });
  const stages: Record<string, VisualStage> = Object.fromEntries(
    standingAt(content, n).flatMap((id) => {
      const found = drawnStage(content.buildingOf(id), n, 0, "day");
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  let plan: WavePlan | null = null;
  for (let k = 0; k <= wave; k++)
    plan = planWave({
      scene,
      content,
      day,
      waveNumber: k,
      waveSinceMount: k,
      start: plan?.ends ?? {},
      party: false,
      favoured: null,
      startMs: plan ? waveTarget(plan.startMs) : 0,
      villageLevel: n,
      light: "day",
      band: "day",
      quality: "rich",
      stages,
    });
  return plan as WavePlan;
};
const shaped = (p: WavePlan) => ({
  wave: p.wave,
  startMs: p.startMs,
  party: p.party,
  walkers: p.walkers,
  actors: p.actors.map(({ id, kind, configId, steps }) => ({ id, kind, configId, steps })),
  segments: p.actors.flatMap((a) => a.segments.map((s) => ({ actor: a.id, ...s }))),
  ends: p.ends,
  effectsOn: p.effectsOn,
});
const json = (args: string[]) => JSON.parse(run(["wave", ...args, "--json"]).stdout);

const err = (path: string, expected: string, found: string | null) => ({
  path,
  expected,
  found,
});

describe("engine wave command", () => {
  test("wave --day 3 --wave 0 --json is the planner's own wave 0 of the default village", () => {
    const r = run(["wave", "--day", "3", "--wave", "0", "--json"]);
    expect(r.code).toBe(0);
    expect(r.stdout.trimEnd().split("\n")).toHaveLength(1);
    expect(JSON.parse(r.stdout)).toEqual(JSON.parse(JSON.stringify(shaped(planOf(3, 0)))));
  });

  test("every segment names an actor of the plan, and there are segments", () => {
    const out = json(["--day", "3"]);
    const ids = out.actors.map((a: { id: string }) => a.id);
    expect(out.segments.length).toBeGreaterThan(0);
    expect(out.segments.every((s: { actor: string }) => ids.includes(s.actor))).toBe(true);
    expect(out.actors.every((a: object) => !("segments" in a))).toBe(true);
  });

  test("--wave 2 chains three plans: startMs is waveTarget twice from 0", () => {
    const out = json(["--day", "3", "--wave", "2"]);
    expect(out.wave).toBe(2);
    expect(out.startMs).toBe(waveTarget(waveTarget(0)));
    expect(out).toEqual(JSON.parse(JSON.stringify(shaped(planOf(3, 2)))));
  });

  test("the output is byte-identical across two runs", () => {
    const a = run(["wave", "--day", "2", "--wave", "1", "--json"]);
    expect(a.code).toBe(0);
    expect(run(["wave", "--day", "2", "--wave", "1", "--json"])).toEqual(a);
  });

  test("default flags are --day 1 --wave 0", () => {
    const d = run(["wave", "--json"]);
    expect(d.code).toBe(0);
    expect(d).toEqual(run(["wave", "--day", "1", "--wave", "0", "--json"]));
  });

  test("without --json stdout is one text line", () => {
    const p = shaped(planOf(1, 0));
    expect(run(["wave"])).toEqual({
      code: 0,
      stdout: `wave 0: ${p.actors.length} actors, ${p.segments.length} segments, ${p.walkers.length} walkers\n`,
      stderr: "",
    });
  });

  test("--day x is exit 2 naming day", () => {
    expect(run(["wave", "--day", "x", "--json"])).toEqual({
      code: 2,
      stdout: `${JSON.stringify({ ok: false, errors: [err("day", "a non-negative integer", "x")] })}\n`,
      stderr: "",
    });
  });

  test("--day x without --json is the error line on stderr", () => {
    expect(run(["wave", "--day", "x"])).toEqual({
      code: 2,
      stdout: "",
      stderr: `${JSON.stringify(err("day", "a non-negative integer", "x"))}\n`,
    });
  });

  test.each(["-1", "1.5"])("--wave %s is exit 2 naming wave", (v) => {
    expect(run(["wave", "--wave", v, "--json"])).toEqual({
      code: 2,
      stdout: `${JSON.stringify({ ok: false, errors: [err("wave", "a non-negative integer", v)] })}\n`,
      stderr: "",
    });
  });

  test("--wave with no value is exit 2 expecting a value", () => {
    const r = run(["wave", "--wave"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors).toEqual([err("wave", "a value", null)]);
  });

  test("an unknown flag is exit 2 listing the flags", () => {
    const r = run(["wave", "--level", "3"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors).toEqual([
      err("flag", "--json | --day | --wave | --band", "--level"),
    ]);
  });

  test("an extra positional is exit 2, on stderr without --json", () => {
    expect(run(["wave", "foo"])).toEqual({
      code: 2,
      stdout: "",
      stderr: `${JSON.stringify(err("argument", "no argument after wave", "foo"))}\n`,
    });
    expect(run(["wave", "foo", "--json"])).toEqual({
      code: 2,
      stdout: `${JSON.stringify({ ok: false, errors: [err("argument", "no argument after wave", "foo")] })}\n`,
      stderr: "",
    });
  });
});
