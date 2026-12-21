/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fieldsAt } from "@/content/village/generated/fields";
import { groundAt } from "@/content/village/generated/ground";
import * as content from "@/content/village/generated/index.node";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import type { EffectsContent } from "@/content/village/generated/types";
import type { VisualStage } from "@/src/engine/behaviour/life";
import {
  type ActorKind,
  planWave,
  type WaveActor,
  type WavePlan,
  type WaveSegment,
} from "@/src/engine/behaviour/plan";
import { seatEffects } from "@/src/engine/effects/seats";
import {
  actorCost,
  type BudgetLine,
  type BudgetReport,
  budget,
  type RenderEnv,
} from "@/src/engine/scene/budget";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import {
  coinCost,
  DOOR_GLOW_COST,
  EFFECT_RENDER_COSTS,
  effectCost,
  KIND_COSTS,
  MOMENT_COSTS,
  OVERLAY_COSTS,
  SITE_COSTS,
  streamCost,
} from "@/src/engine/scene/costs";
import { GROUND_RASTER, standingAt } from "@/src/engine/scene/ground";
import { entityId } from "@/src/engine/scene/ids";
import type { EntityKind } from "@/src/engine/scene/kinds";
import type { BuildingId, Entity, QualityLevel, Scene, SceneInput } from "@/src/engine/scene/types";
import { streamGlints } from "@/src/engine/scene/water";
import { sceneOf } from "@/tools/engine/scene-cmd";
import { WALKERS, walkingContent } from "./helpers/walkingContent";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const ranksAt = (level: number) =>
  Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
const inputAt = (level: number, over: Partial<SceneInput> = {}, v = {}): SceneInput => ({
  ...maxed,
  drawn: ranksAt(level),
  ...over,
  village: { ...maxed.village, villageLevel: level, buildings: ranksAt(level), ...v },
});

const LEVELS = [1, 3, 6, 9, 12];
const LIGHTS = ["day", "night"] as const;
const QUALITIES = ["rich", "standard", "lite"] as const;
const all = (scene: Scene): Entity[] => Object.values(scene.layers).flat();
const compose = (level: number, light: "day" | "night", quality: QualityLevel) =>
  composeScene(inputAt(level, { light, quality }), content);
const fairphone = (scene: Scene): RenderEnv => ({
  density: 2.625,
  viewport: { w: 425, h: 946 },
  zoomLevel: 1,
  zone: scene.bounds,
});
const run = (scene: Scene, quality: QualityLevel, plan: WavePlan | null = null) =>
  budget(scene, plan, quality, fairphone(scene), content);
const SCREEN_PX = 425 * 946 * 2.625 ** 2;

// A hand-made scene: the level 1 scene plus extra entities in the objects layer.
const base = (quality: QualityLevel) => compose(1, "day", quality);
// the stream's reflection groups (StreamGlints.tsx): animated hosts mounted plan or none, active under a plan
const streamHosts = (s: Scene) =>
  streamCost(streamGlints(s, content.waterConfig()), "day").cost.animatedHosts;
const template = (scene: Scene): Entity => {
  const e = all(scene).find((x) => x.kind === "building");
  assert(e);
  return e;
};
const make = (
  scene: Scene,
  kind: EntityKind,
  id: string,
  pose = { x: 0, y: 0, w: 10, h: 10 },
): Entity => ({ ...template(scene), id, kind, slot: [], traits: {}, pose, configId: id });
const plus = (scene: Scene, ...extra: Entity[]): Scene => ({
  ...scene,
  layers: { ...scene.layers, objects: [...scene.layers.objects, ...extra] },
});
// A plan actor carries no segment here: the budget reads its kind only.
const actor = (id: string, kind: ActorKind = "trader"): WaveActor => ({
  id,
  kind,
  configId: id,
  segments: [],
  // an animal or bird flaps between two frames, so its sheet slides (a held one is actorCost's other case)
  steps:
    kind === "trader"
      ? []
      : [{ pose: "p", t0: 0, duration: 1000, frames: [0, 1], rare: false, walk: false }],
});
const planOf = (over: Partial<WavePlan> = {}): WavePlan => ({
  wave: 0,
  startMs: 0,
  party: false,
  actors: [],
  walkers: [],
  ends: {},
  effectsOn: [],
  ...over,
});
// The worst plan a quality allows: its walkers (trader actors, not in the scene) and its families (glow, no svg).
const worstPlan = (base: Scene, q: QualityLevel): { scene: Scene; plan: WavePlan } => {
  const json = content.mapMeta.quality[q];
  const owner = all(base).find((e) => e.kind === "building");
  assert(owner);
  const walkers = Array.from({ length: json.walkersPerWave }, (_, i) => actor(`walker${i}`));
  const scene = base;
  const plan: WavePlan = {
    ...planOf({ actors: walkers, walkers: walkers.map((e) => e.id) }),
    effectsOn: Array.from({ length: json.familiesAtOnce }, (_, i) => ({
      owner: owner.id,
      kind: "glow" as const,
      family: `fam${i}`,
    })),
  };
  return { scene, plan };
};
// The claim overlay at rest, counted by hand from what Overlay.tsx mounts (G8L-93): a plaque is an animated host (its
// opacity follows the camera) over a shadow Svg, and a coin with its ladder's ticks (`of`) adds a View with its own
// animated opacity and an Svg of two paths; a medal is an animated host with a stem. By night a coin adds its rim, an
// Svg of one path. A pin is an animated host and an Svg of four paths, a ring or a column the same with eight, a glow one
// animated host and an Svg without a path of its own.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one tally of the overlay rows, read against Overlay.tsx row by row
const overlayByHand = (scene: Scene, light: "day" | "night") => {
  const sum = { animated: 0, svgs: 0, paths: 0 };
  for (const e of scene.layers.overlay) {
    const v = e.slot[0]?.visual;
    const ticks = e.traits.mark?.of !== undefined;
    const rim = light === "night";
    sum.animated += v === "plaque" && ticks ? 2 : 1;
    if (v === "plaque") {
      sum.svgs += 1 + (ticks ? 1 : 0) + (rim ? 1 : 0);
      sum.paths += (ticks ? 2 : 0) + (rim ? 1 : 0);
    } else if (v === "medal") {
      sum.svgs += (ticks ? 1 : 0) + (rim ? 1 : 0);
      sum.paths += (ticks ? 2 : 0) + (rim ? 1 : 0);
    } else sum.svgs += 1;
    sum.paths += { hammer: 4, ring: 8, column: 8 }[v as "hammer" | "ring" | "column"] ?? 0;
  }
  return { ...sum, pathViews: sum.paths + sum.svgs };
};
const failed = (r: BudgetReport) =>
  Object.entries(r.lines)
    .filter(([, l]) => !l.ok)
    .map(([k]) => k);

describe("budget, the five fixture levels stay inside every quality", () => {
  const cases = LEVELS.flatMap((l) =>
    LIGHTS.flatMap((light) => QUALITIES.map((q) => [l, light, q] as const)),
  );
  test.each(cases)("level %i, %s, %s: ok, with the ceilings of quality.json", (l, light, q) => {
    const r = run(compose(l, light, q), q);
    const json = content.mapMeta.quality[q];
    expect(r.ok).toBe(true);
    expect(failed(r)).toEqual([]);
    const ceilings = Object.fromEntries(
      Object.entries(r.lines)
        .filter(([k]) => k !== "decodedMb")
        .map(([k, v]) => [k, v.ceiling]),
    );
    const want = (k: keyof typeof json) => json[k];
    expect(ceilings).toEqual({
      activeAnimatedHosts: want("activeAnimatedHosts"),
      mountedAnimatedHosts: want("mountedAnimatedHosts"),
      walkersPerWave: want("walkersPerWave"),
      familiesAtOnce: want("familiesAtOnce"),
      animalsAndBirds: json.animalsAndBirds ? Number.POSITIVE_INFINITY : 0,
      cloudShadows: json.cloudShadows ? Number.POSITIVE_INFINITY : 0,
      svgCount: want("svgCount"),
      largestSvgScreens: want("largestSvgScreens"),
      totalSvgBitmapScreens: want("totalSvgBitmapScreens"),
      pathViews: want("pathViews"),
      svgDrawnScreens: want("svgDrawnScreens"),
      animatedSvgChildren: want("animatedSvgChildren"),
      animatedSvgMaxDp: want("animatedSvgMaxDp"),
      commitAnimatedProps: want("commitAnimatedProps"),
      distinctDecodePairs: want("distinctDecodePairs"),
      dimmedImageHosts: want("dimmedImageHosts"),
      dimmedGround: 0,
    });
  });

  test.each(cases)(
    "level %i, %s, %s: a plan at the quality's own ceilings is ok",
    (l, light, q) => {
      const worst = worstPlan(compose(l, light, q), q);
      const r = run(worst.scene, q, worst.plan);
      expect(failed(r)).toEqual([]);
      expect(r.ok).toBe(true);
      expect(r.lines.walkersPerWave.value).toBe(content.mapMeta.quality[q].walkersPerWave);
      expect(r.lines.familiesAtOnce.value).toBe(content.mapMeta.quality[q].familiesAtOnce);
    },
  );
});

describe("budget, exact values", () => {
  // a turning sail (a slot part with a pivot) is one mounted animated host: the golden mill's since PR4
  const sailHosts = (s: Scene) =>
    all(s)
      .filter((e) => e.kind === "building")
      .flatMap((e) => e.slot)
      .filter((p) => p.pivot).length;
  test("level 12 day rich at rest: two cloud shadows, only the overlay's coins and the mill's sails mounted animated, nothing active", () => {
    const scene = compose(12, "day", "rich");
    const r = run(scene, "rich");
    expect(r.quality).toBe("rich");
    expect(r.lines.cloudShadows.value).toBe(2);
    expect(overlayByHand(scene, "day").animated).toBeGreaterThan(0);
    expect(r.lines.mountedAnimatedHosts.value).toBe(
      overlayByHand(scene, "day").animated + streamHosts(scene) + sailHosts(scene),
    );
    expect(sailHosts(scene)).toBe(1);
    expect(r.lines.activeAnimatedHosts.value).toBe(0);
    expect(r.lines.walkersPerWave.value).toBe(0);
    expect(r.perKind.cloudShadow).toEqual({
      hostViews: 2,
      animatedHosts: 0,
      fabricProps: 0,
      paths: 0,
      groups: 2,
      svgs: 2,
      images: 0,
    });
  });

  // An ambiance entity costs its role alone: its body part is a colour token, not an image.
  const ambianceCost = (scene: Scene) => {
    const amb = all(scene).filter((e) => e.kind === "ambiance");
    const role = (id: string) => amb.filter((e) => e.configId === id).length;
    return {
      amb,
      rays: role("rays"),
      expected: {
        hostViews: role("veil") + role("pool") + role("hearth"),
        animatedHosts: 0,
        fabricProps: 0,
        paths: 0,
        groups: role("pool") + role("hearth"),
        svgs: role("pool") + role("hearth"),
        images: 0,
      },
    };
  };
  // svgs counted by hand: cloud shadows, pools, hearths. A socle is a painted image, not an Svg; the tile Svgs are map rows,
  // the hedge mounts no Svg and the lit windows are painted in the body.
  const svgsByHand = (scene: Scene, light: "day" | "night") => {
    const es = all(scene);
    const n = (k: EntityKind) => es.filter((e) => e.kind === k).length;
    const { expected } = ambianceCost(scene);
    return n("cloudShadow") + expected.svgs + overlayByHand(scene, light).svgs;
  };

  // G8L-06: the night has no veil and no code pool, so its ambiance costs no svg at all
  test("level 12 night rich: no ambiance entity and no ambiance svg, svgs counted by hand", () => {
    const scene = compose(12, "night", "rich");
    const { amb, rays, expected } = ambianceCost(scene);
    const r = budget(scene, null, "rich", { ...fairphone(scene), light: "night" }, content);
    expect(amb).toEqual([]);
    expect(expected.svgs).toBe(0);
    expect(rays).toBe(0);
    expect(r.perKind.ambiance).toBeUndefined();
    expect(r.total.svgs).toBe(svgsByHand(scene, "night"));
    expect(r.lines.svgCount.value).toBe(svgsByHand(scene, "night"));
  });

  // DECISIONS 2026-11-17, ruling 3: the rays went, the day's ambiance is the veil's one view
  test("level 12 day rich: no rays entity, ambiance is the veil's one view, no svg, no image", () => {
    const scene = compose(12, "day", "rich");
    const { rays } = ambianceCost(scene);
    expect(rays).toBe(0);
    expect(run(scene, "rich").perKind.ambiance).toEqual({
      hostViews: 1,
      animatedHosts: 0,
      fabricProps: 0,
      paths: 0,
      groups: 0,
      svgs: 0,
      images: 0,
    });
  });

  // G8L-06: no composed building carries code window lights any more; the budget rule is kept for one that would
  test("a lit building adds no svg and no view over the same scene without lights", () => {
    const stripped = compose(12, "night", "rich");
    expect(all(stripped).filter((e) => e.traits.lights?.length)).toEqual([]);
    const window0 = [{ kind: "window", at: "hand:light0" }];
    const scene: Scene = {
      ...stripped,
      layers: Object.fromEntries(
        Object.entries(stripped.layers).map(([k, v]) => [
          k,
          v.map((e) =>
            e.kind === "building" ? { ...e, traits: { ...e.traits, lights: window0 } } : e,
          ),
        ]),
      ) as unknown as Scene["layers"],
    };
    expect(all(scene).filter((e) => e.traits.lights?.length).length).toBeGreaterThan(0);
    const [a, b] = [run(scene, "rich"), run(stripped, "rich")];
    const [ba, bb] = [a.perKind.building, b.perKind.building];
    assert(ba && bb);
    expect(ba.svgs - bb.svgs).toBe(0);
    expect(ba.hostViews - bb.hostViews).toBe(0);
    expect(ba.animatedHosts).toBe(bb.animatedHosts);
  });
});

describe("budget, failures", () => {
  // G8L-28: the walker line, on the walking fixture's ceilings (the shipped ones are all 0, engine-shipped-walkers)
  const N = WALKERS.lite + 1;
  const withWalkers = (q: QualityLevel) => {
    const s = base(q);
    const walkers = Array.from({ length: N }, (_, i) => actor(`w-${i}`));
    return {
      scene: s,
      plan: planOf({ actors: walkers, walkers: walkers.map((e) => e.id) }),
    };
  };
  const walkingRun = (scene: Scene, q: QualityLevel, plan: WavePlan) =>
    budget(scene, plan, q, fairphone(scene), walkingContent(content));

  test("one walker over lite's walkers pass at standard and fail at lite", () => {
    const sd = withWalkers("standard");
    const std = walkingRun(sd.scene, "standard", sd.plan);
    expect(std.lines.walkersPerWave).toEqual({ value: N, ceiling: WALKERS.standard, ok: true });
    expect(std.ok).toBe(true);
    const lt = withWalkers("lite");
    const lite = walkingRun(lt.scene, "lite", lt.plan);
    expect(lite.lines.walkersPerWave).toEqual({ value: N, ceiling: WALKERS.lite, ok: false });
    expect(lite.ok).toBe(false);
  });

  test("cloud shadows fail at lite", () => {
    const s = plus(
      base("lite"),
      make(base("lite"), "cloudShadow", "c1"),
      make(base("lite"), "cloudShadow", "c2"),
    );
    const r = run(s, "lite");
    expect(r.lines.cloudShadows).toEqual({ value: 2, ceiling: 0, ok: false });
    expect(r.ok).toBe(false);
  });

  test("an animal fails at lite and passes at rich", () => {
    const lite = run(plus(base("lite"), make(base("lite"), "animal", "a1")), "lite");
    expect(lite.lines.animalsAndBirds).toEqual({ value: 1, ceiling: 0, ok: false });
    const rich = run(plus(base("rich"), make(base("rich"), "animal", "a1")), "rich");
    expect(rich.lines.animalsAndBirds).toEqual({
      value: 1,
      ceiling: Number.POSITIVE_INFINITY,
      ok: true,
    });
  });

  test("101 cloud shadows fail svgCount", () => {
    const s = base("rich");
    const clouds = Array.from({ length: 101 }, (_, i) => make(s, "cloudShadow", `c${i}`));
    const r = run(plus(s, ...clouds), "rich");
    expect(r.lines.svgCount.value).toBe(budgetSvgs(s) + 101);
    expect(r.lines.svgCount.ok).toBe(false);
    expect(r.ok).toBe(false);
  });

  test("one cloud shadow larger than the screen fails largestSvgScreens", () => {
    const s = base("rich");
    const big = make(s, "cloudShadow", "big", { x: 0, y: 0, w: 1000, h: 1000 });
    const r = run(plus(s, big), "rich");
    expect(r.lines.largestSvgScreens.value).toBeCloseTo((1000 * 1000 * 2.625 ** 2) / SCREEN_PX, 6);
    expect(r.lines.largestSvgScreens.ok).toBe(false);
  });

  test("a magic effect on a 300 x 100 building fails animatedSvgMaxDp at rich", () => {
    const s = base("rich");
    const b = make(s, "building", "mb", { x: 0, y: 0, w: 300, h: 100 });
    const p = planOf({ effectsOn: [{ owner: "mb", kind: "magic", family: "f1" }] });
    const r = run(plus(s, b), "rich", p);
    expect(r.lines.animatedSvgMaxDp).toEqual({ value: 300, ceiling: 256, ok: false });
    expect(r.lines.animatedSvgChildren).toEqual({ value: 1, ceiling: 2, ok: true });
  });

  test("a magic effect fails animatedSvgChildren at lite (ceiling 0)", () => {
    const s = base("lite");
    const b = make(s, "building", "mb", { x: 0, y: 0, w: 300, h: 100 });
    const p = planOf({ effectsOn: [{ owner: "mb", kind: "magic", family: "f1" }] });
    const r = run(plus(s, b), "lite", p);
    expect(r.lines.animatedSvgChildren).toEqual({ value: 1, ceiling: 0, ok: false });
    expect(r.ok).toBe(false);
  });

  test("7 distinct families fail familiesAtOnce at standard (6)", () => {
    const s = plus(base("standard"), make(base("standard"), "building", "gb"));
    const p = planOf({
      effectsOn: Array.from({ length: 7 }, (_, i) => ({
        owner: "gb",
        kind: "glow" as const,
        family: `fam${i}`,
      })),
    });
    const r = run(s, "standard", p);
    expect(r.lines.familiesAtOnce).toEqual({ value: 7, ceiling: 6, ok: false });
    expect(r.ok).toBe(false);
  });
});

describe("budget, waves and mounts", () => {
  const onBuilding = (s: Scene) => {
    const b = all(s).find((e) => e.kind === "building");
    assert(b);
    return b.id;
  };

  test("a wave plan adds its walkers and effects to the active hosts, and its actors and effects to the mounted ones", () => {
    const s = compose(1, "day", "rich");
    const walkers = [actor("t1"), actor("t2")];
    const owner = onBuilding(s);
    const effectsOn: WavePlan["effectsOn"] = [
      { owner, kind: "glow", family: "a" },
      { owner, kind: "magic", family: "b" },
    ];
    const r = run(s, "rich", planOf({ actors: walkers, walkers: ["t1", "t2"], effectsOn }));
    // Recomputed by hand: the 2 walkers are plan actors now (KIND_COSTS.trader, 1 host each), not scene
    // inhabitants, so the totals are unchanged: 2 + glow 1 + magic 2 (a cloud shadow has no animated host of its own).
    expect(KIND_COSTS.trader.animatedHosts).toBe(1);
    // and the stream's reflection groups, which run with any plan
    expect(streamHosts(s)).toBe(3);
    expect(r.lines.activeAnimatedHosts.value).toBe(5 + streamHosts(s));
    // the plan's 5, and the overlay's coins that stand at level 1 at rest
    expect(r.lines.mountedAnimatedHosts.value).toBe(
      5 + overlayByHand(s, "day").animated + streamHosts(s),
    );
  });

  // G8L-28: one over the ceiling, read from quality.json (re-based on the measure: 94 at lite, 126 mounted at rich)
  test("one glow effect over lite's activeAnimatedHosts fails it", () => {
    const s = base("lite");
    const owner = onBuilding(s);
    const cap = content.mapMeta.quality.lite.activeAnimatedHosts;
    // the stream's groups are active under any plan
    const effectsOn = Array.from({ length: cap + 1 - streamHosts(s) }, () => ({
      owner,
      kind: "glow" as const,
      family: "a",
    }));
    const r = run(s, "lite", planOf({ effectsOn }));
    expect(r.lines.activeAnimatedHosts).toEqual({ value: cap + 1, ceiling: cap, ok: false });
    expect(r.ok).toBe(false);
  });

  test("one animal over rich's mountedAnimatedHosts fails it", () => {
    const s = base("rich");
    const n = content.mapMeta.quality.rich.mountedAnimatedHosts + 1;
    const animals = Array.from({ length: n }, (_, i) => actor(`an${i}`, "animal"));
    const r = run(s, "rich", planOf({ actors: animals }));
    // the plan actors; the cloud shadows have no animated host of their own
    // an animal mounts two animated hosts: its host and its sheet image, slid to the step's frame
    expect(r.lines.mountedAnimatedHosts.value).toBe(
      2 * n + overlayByHand(s, "day").animated + streamHosts(s),
    );
    expect(r.lines.mountedAnimatedHosts.ok).toBe(false);
  });

  test("an animal whose sheet holds one frame all wave mounts one animated host, not two (Actor.tsx HeldSheet)", () => {
    const held = { ...actor("held", "animal"), steps: [] };
    expect(actorCost(actor("a", "animal")).animatedHosts).toBe(2);
    expect(actorCost(held)).toStrictEqual({ ...KIND_COSTS.animal, animatedHosts: 1 });
    expect(actorCost({ ...actor("t"), steps: [] })).toBe(KIND_COSTS.trader);
    const s = base("rich");
    const [a, b] = [planOf({ actors: [actor("a", "animal")] }), planOf({ actors: [held] })];
    expect(run(s, "rich", a).lines.activeAnimatedHosts.value).toBe(
      run(s, "rich", b).lines.activeAnimatedHosts.value + 1,
    );
  });

  test("6 cloud shadows of 3/8 screen pass largestSvgScreens and fail totalSvgBitmapScreens", () => {
    const s = base("rich");
    const clouds = [0, 1, 2, 3, 4, 5].map((i) =>
      make(s, "cloudShadow", `sc${i}`, { x: 0, y: 0, w: 212.5, h: 709.5 }),
    );
    const r = run(plus(s, ...clouds), "rich");
    expect(r.lines.largestSvgScreens.ok).toBe(true);
    expect(r.lines.totalSvgBitmapScreens.value).toBeGreaterThan(2);
    expect(r.lines.totalSvgBitmapScreens.ok).toBe(false);
  });

  test("an effect whose owner is not in the scene makes budget throw", () => {
    const effectsOn: WavePlan["effectsOn"] = [{ owner: "nobody", kind: "glow", family: "a" }];
    expect(() => run(base("rich"), "rich", planOf({ effectsOn }))).toThrow(
      "unknown effect owner: nobody",
    );
  });

  test("a walker id the plan names but does not carry still throws unknown walker", () => {
    expect(() => run(base("rich"), "rich", planOf({ walkers: ["nobody"] }))).toThrow(
      "unknown walker: nobody",
    );
  });

  test("a plan with an animal and an air actor counts both in animalsAndBirds, none in the scene", () => {
    const s = base("rich");
    const sceneBirds = all(s).filter((e) => e.kind === "animal" || e.kind === "air").length;
    const plan = planOf({ actors: [actor("a1", "animal"), actor("b1", "air")] });
    const r = run(s, "rich", plan);
    expect(r.lines.animalsAndBirds.value).toBe(sceneBirds + 2);
    // an air actor is an active host too (KIND_COSTS.air), a walker-free plan still counts animals
    // the animal's two animated hosts and the air actor's two (fix7: its sheet slides to the wing beat)
    expect(r.lines.activeAnimatedHosts.value).toBe(4 + streamHosts(s));
  });

  test("plan actors add their KIND_COSTS rows to total and perKind", () => {
    const s = base("rich");
    const before = run(s, "rich");
    const plan = planOf({
      actors: [actor("t1"), actor("t2"), actor("a1", "animal")],
      walkers: ["t1", "t2"],
    });
    const r = run(s, "rich", plan);
    expect(r.perKind.trader).toEqual({
      hostViews: 4,
      animatedHosts: 2,
      fabricProps: 0,
      paths: 0,
      groups: 0,
      svgs: 0,
      images: 2,
    });
    expect(r.perKind.animal).toEqual({
      hostViews: 3,
      animatedHosts: 2,
      fabricProps: 0,
      paths: 0,
      groups: 0,
      svgs: 0,
      images: 1,
    });
    expect(r.total.hostViews).toBe(before.total.hostViews + 7);
    expect(r.total.animatedHosts).toBe(before.total.animatedHosts + 4);
    expect(r.total.images).toBe(before.total.images + 3);
  });

  const realPlan = (party: boolean) => {
    const scene = compose(12, "day", "rich");
    const stages = Object.fromEntries(
      all(scene)
        .filter((e) => e.kind === "building")
        .map((e) => [e.configId, "solid" as const]),
    );
    const plan = planWave({
      scene,
      content,
      day: 1,
      waveNumber: 0,
      waveSinceMount: 0,
      start: {},
      party,
      favoured: null,
      startMs: 0,
      villageLevel: 12,
      light: "day",
      band: "day",
      quality: "rich",
      stages,
    });
    return { scene, plan, r: run(scene, "rich", plan) };
  };

  // Figures read by running the code once, then hard-coded. G8L-28: 16 shown trades, none walks, 15 at work (active);
  // 9 animal and air actors (G8L-19's barn hens and hall cat); 46 seated effects whose rigs and layers are counted as
  // mounted (effectCost): active 78, mounted 79.
  test("the budget of a real planWave plan at level 12 day rich is ok", () => {
    const { scene, plan, r } = realPlan(false);
    expect(plan.party).toBe(false);
    expect(failed(r)).toEqual([]);
    expect(r.ok).toBe(true);
    // G8L-49: the walkers are back, at most quality.json's rich 4 (engine-shipped-walkers). The counts are the plan's
    // own (they moved with every layout and life lot: 9 animals, then 5 with the hens hidden, 3 since the flock and the
    // guardians); what is pinned is the contract: each line reads the plan, and stays under rich's ceilings.
    const rich = content.mapMeta.quality.rich;
    expect(r.lines.walkersPerWave).toEqual({
      value: plan.walkers.length,
      ceiling: rich.walkersPerWave,
      ok: true,
    });
    expect(plan.walkers.length).toBeGreaterThan(0);
    expect(r.lines.animalsAndBirds.value).toBe(
      all(scene).filter((e) => e.kind === "animal" || e.kind === "air").length +
        plan.actors.filter((a) => a.kind !== "trader" && !a.still).length,
    );
    for (const k of ["activeAnimatedHosts", "mountedAnimatedHosts"] as const) {
      expect(r.lines[k].ceiling).toBe(rich[k]);
      expect(r.lines[k].value).toBeGreaterThan(0);
    }
    expect(r.lines.activeAnimatedHosts.value).toBeLessThanOrEqual(
      r.lines.mountedAnimatedHosts.value,
    );
  });

  // G8L-28: the party lifts the walkers cap, so it is the one wave that may go above it after a session. How many walk
  // depends on the free square cells (5 on G8L-28's layout, 1 at HEAD where the square already holds its figures): the
  // contract is that the walkers line is the only one that can fail, and fails only above the cap.
  test("the party plan at level 12 may go above the walkers cap, every other line ok", () => {
    const { plan, r } = realPlan(true);
    expect(plan.party).toBe(true);
    expect(r.lines.walkersPerWave.value).toBe(plan.walkers.length);
    expect(r.lines.walkersPerWave.ok).toBe(plan.walkers.length <= r.lines.walkersPerWave.ceiling);
    expect(failed(r).filter((l) => l !== "walkersPerWave")).toEqual([]);
  });

  test("a trader with only a work act is an active host, one with a plain act is not", () => {
    const seg = (work: boolean): WaveActor["segments"] => [
      {
        state: "act",
        from: [0, 0],
        to: [0, 0],
        t0: 0,
        durationMs: 1000,
        rank: 0,
        rankFrom: 0,
        ...(work ? { work: true as const } : {}),
      },
    ];
    const s = base("rich");
    const worker = { ...actor("worker"), segments: seg(true) };
    const idler = { ...actor("idler"), segments: seg(false) };
    // past the stream's reflection groups, active under any plan
    expect(run(s, "rich", planOf({ actors: [idler] })).lines.activeAnimatedHosts.value).toBe(
      streamHosts(s),
    );
    expect(
      run(s, "rich", planOf({ actors: [worker, idler] })).lines.activeAnimatedHosts.value,
    ).toBe(KIND_COSTS.trader.animatedHosts + streamHosts(s));
  });

  test("an ambiance entity with an unknown role makes budget throw", () => {
    const s = base("rich");
    const lantern = make(s, "ambiance", "lamp");
    lantern.configId = "lantern";
    expect(() => run(plus(s, lantern), "rich")).toThrow("unknown ambiance role: lantern");
  });
});

// svg count of the level 1 day scene, read from a clean report so the hedge test adds to it
const budgetSvgs = (s: Scene) => run(s, "rich").total.svgs;

describe("budget, the rest", () => {
  test("notCounted is the sorted quality.json keys that have no line", () => {
    const r = run(base("rich"), "rich");
    expect(r.notCounted).toEqual([
      "growthCommitMs",
      "growthCommitProps",
      "lifeAfterTouchMs",
      "reactionsPerFrame",
      "sheetFps",
    ]);
    const keys = Object.keys(content.mapMeta.quality.rich).sort();
    // decodeCapPxPerDp is a parameter of the decode lines, and dimmedGround's ceiling is the spec's 0, not a key.
    const lines = Object.keys(r.lines).filter((k) => k !== "dimmedGround");
    expect([...lines, ...r.notCounted, "decodeCapPxPerDp"].sort()).toEqual(keys);
  });

  test("budget does not mutate the scene", () => {
    const scene = compose(12, "night", "rich");
    const before = structuredClone(scene);
    run(scene, "rich", planOf({ actors: [actor("t1")], walkers: ["t1"] }));
    expect(scene).toEqual(before);
  });
});

describe("budget, door glows", () => {
  const stop = (door?: string): WaveSegment => ({
    state: "act",
    from: [0, 0],
    to: [0, 0],
    t0: 0,
    durationMs: 500,
    rank: 1,
    rankFrom: 0,
    ...(door ? { door: door as BuildingId } : {}),
  });
  const trader = (doors: (string | undefined)[]): WaveActor => ({
    ...actor("t1"),
    segments: doors.map(stop),
  });
  const total = (doors: (string | undefined)[]) => {
    const r = run(base("rich"), "rich", planOf({ actors: [trader(doors)] }));
    return { total: r.total, active: r.lines.activeAnimatedHosts.value };
  };

  test("a glow row is one view and one animated host, no image, no svg", () => {
    expect(DOOR_GLOW_COST).toEqual({
      hostViews: 1,
      animatedHosts: 1,
      fabricProps: 0,
      paths: 0,
      groups: 0,
      svgs: [],
      images: 0,
    });
  });

  test("two stops on one building and one on another add two glows, to the total and the active hosts", () => {
    const [with_, without] = [total(["a", "a", "b"]), total([undefined, undefined, undefined])];
    expect(with_.total.hostViews - without.total.hostViews).toBe(2 * DOOR_GLOW_COST.hostViews);
    expect(with_.total.animatedHosts - without.total.animatedHosts).toBe(
      2 * DOOR_GLOW_COST.animatedHosts,
    );
    expect(with_.total.images).toBe(without.total.images);
    expect(with_.total.svgs).toBe(without.total.svgs);
    expect(with_.active - without.active).toBe(2 * DOOR_GLOW_COST.animatedHosts);
  });

  test("an air actor costs two animated hosts: its flight and its sheet slid to the wing beat", () => {
    expect(KIND_COSTS.air).toEqual({
      hostViews: 1,
      animatedHosts: 2,
      fabricProps: 0,
      paths: 0,
      groups: 0,
      svgs: [],
      images: 1,
    });
  });
});

describe("MOMENT_COSTS: what each growth host draws, declared per row", () => {
  const row = ({
    svgScale,
    boxShadows,
    dimmed,
    dimmedImages,
  }: {
    svgScale: number;
    boxShadows: number;
    dimmed: number;
    dimmedImages: string;
  }) => ({
    svgScale,
    boxShadows,
    dimmed,
    dimmedImages,
  });
  // svgScale: an Svg's side against the entity's pose (a row with no pose-sized Svg says 0: the ink's only Svg is the site copy, sized by the footprint and costed by SITE_COSTS).
  // dimmed: hosts of the row whose opacity goes below 1 during the moment; dimmedImages: the ink host fades one image per painted part.
  test("every row declares its Svg scale, its box shadows and its dimmed hosts and images", () => {
    expect(Object.fromEntries(Object.entries(MOMENT_COSTS).map(([k, c]) => [k, row(c)]))).toEqual({
      light: { svgScale: 1.6, boxShadows: 0, dimmed: 1, dimmedImages: "none" },
      ink: { svgScale: 0, boxShadows: 0, dimmed: 1, dimmedImages: "perPart" },
      lights: { svgScale: 0, boxShadows: 0, dimmed: 1, dimmedImages: "none" },
      dust: { svgScale: 0, boxShadows: 0, dimmed: 1, dimmedImages: "none" },
      flare: { svgScale: 0.9, boxShadows: 0, dimmed: 1, dimmedImages: "none" },
    });
  });
});

// ---- G7-01, G7-05: path views and the Svg area drawn, counted from the baked tiles and the cast shadows

describe("budget, path views and Svg drawn area", () => {
  // budget() reads the baked tiles from the content it is given (groundRasterAt) and the shipped shadows (shadowsOf).
  const withGround = { ...content, groundAt, fieldsAt, roadsAt, shadowsOf };
  const sceneAt = (level: number, light: "day" | "night") =>
    sceneOf({ n: level, light, quality: "rich", day: 1 });
  const envAt = (scene: Scene, level: number, light: "day" | "night"): RenderEnv => ({
    ...fairphone(scene),
    light,
    villageLevel: level,
  });
  const tilesAt = (level: number, light: "day" | "night") =>
    content.groundRasterAt(level, light).tiles;

  // the distinct shipped shadow paths cast into one baked tile: the tiles each shipped shadow lists, by baked tile id
  const shadowPathsIn = (i: number, scene: Scene) => {
    const out = new Set<string>();
    for (const e of all(scene)) {
      if (!e.traits.shadow || e.traits.shadowStage === undefined) continue;
      const s = shadowsOf(e.configId)[e.traits.shadowStage];
      assert(s);
      if (s.tiles.includes(entityId("ground", GROUND_RASTER, [i, 0]))) out.add(s.path);
    }
    return out;
  };
  // what Ground.tsx mounts per shadowed tile: one Svg, its root group and the clipped G (2 groups), the shadow paths and the fill (n + 1 paths)
  const handGround = (scene: Scene, level: number, light: "day" | "night") => {
    const shadowed = tilesAt(level, light)
      .map((t, i) => ({ rect: t.rect, n: shadowPathsIn(i, scene).size }))
      .filter((t) => t.n > 0);
    return {
      shadowed,
      paths: shadowed.reduce((n, t) => n + t.n + 1, 0),
      groups: shadowed.length * 2,
    };
  };
  const without = (scene: Scene, level: number, light: "day" | "night") => ({
    ...budget(scene, null, "rich", envAt(scene, level, light), withGround),
    ground: budget(
      scene,
      null,
      "rich",
      { ...envAt(scene, level, light), villageLevel: undefined },
      withGround,
    ),
  });
  const staticViews = (scene: Scene) =>
    all(scene).reduce((n, e) => {
      const v = e.slot.map((p) => p.visual);
      const site = (["heap", "scaffold"] as const).filter((k) =>
        e.slot.some((p) => p.part === "site" && p.visual === k),
      );
      const rows = [
        ...site.map((k) => SITE_COSTS[k]),
        // every other Svg an entity mounts is one root G: a cloud shadow, an ambiance pool or hearth
        ...(e.kind === "cloudShadow" ? [{ paths: 0, groups: 1 }] : []),
        ...(e.kind === "ambiance" && ["pool", "hearth"].includes(e.configId)
          ? [{ paths: 0, groups: 1 }]
          : []),
      ];
      return n + rows.reduce((a, r) => a + r.paths + r.groups, 0);
    }, 0);

  test("static rows: a heap is six paths, a scaffold one, a pin four (rim, body, two chevrons)", () => {
    expect(SITE_COSTS.heap).toMatchObject({ paths: 6, groups: 1 });
    expect(SITE_COSTS.scaffold).toMatchObject({ paths: 1, groups: 1 });
    expect(OVERLAY_COSTS.hammer).toMatchObject({ paths: 4, groups: 1 });
    expect(OVERLAY_COSTS.ring).toMatchObject({ paths: 8, groups: 1 });
    expect(OVERLAY_COSTS.column).toMatchObject({ paths: 8, groups: 1 });
    // the coin (Overlay.tsx Coin): two engraved Views and the painted disc; a laurel image at the top rank; a rim Svg of
    // one path by night; on a short ladder (G8L-93) the ticks' View with an Svg of two paths, under a plaque one animated
    // style a coin whatever its tick count (the ticks' opacity), under a medal none
    const row = (c: ReturnType<typeof coinCost>) => ({
      views: c.hostViews,
      animated: c.animatedHosts,
      svgs: c.svgs.length,
      images: c.images,
      paths: c.paths,
      groups: c.groups,
    });
    expect(row(coinCost({}, "day", true))).toEqual({
      views: 2,
      animated: 0,
      svgs: 0,
      images: 1,
      paths: 0,
      groups: 0,
    });
    expect(row(coinCost({ top: true }, "day", true))).toMatchObject({ images: 2 });
    expect(row(coinCost({}, "night", true))).toMatchObject({ svgs: 1, paths: 1, groups: 1 });
    expect(row(coinCost({ of: 5 }, "day", true))).toEqual({
      views: 3,
      animated: 1,
      svgs: 1,
      images: 1,
      paths: 2,
      groups: 1,
    });
    expect(row(coinCost({ of: 3 }, "day", false))).toMatchObject({
      views: 3,
      animated: 0,
      svgs: 1,
      paths: 2,
    });
    expect(row(coinCost({ of: 3, top: true }, "night", true))).toEqual({
      views: 3,
      animated: 1,
      svgs: 2,
      images: 2,
      paths: 3,
      groups: 2,
    });
    expect(OVERLAY_COSTS.glow).toMatchObject({ paths: 0, groups: 1 }); // its Svg's root G
    expect(KIND_COSTS.forest).toMatchObject({ paths: 0, groups: 0 });
  });

  test.each(LIGHTS)(
    "level 12 %s: the ground rows are, per baked tile with a cast shadow, n + 1 paths and 2 groups, and nothing for the others",
    (light) => {
      const scene = sceneAt(12, light);
      const h = handGround(scene, 12, light);
      expect(tilesAt(12, light).length).toBe(15);
      expect(h.shadowed.length).toBeGreaterThan(0);
      expect(h.shadowed.length).toBeLessThan(15);
      const r = without(scene, 12, light);
      expect({
        paths: r.total.paths - r.ground.total.paths,
        groups: r.total.groups - r.ground.total.groups,
      }).toEqual({ paths: h.paths, groups: h.groups });
      // a baked tile adds no host view; a shadowed one adds its one Svg, counted as the tree mounts it (G7-10)
      expect(r.total.hostViews).toBe(r.ground.total.hostViews);
      expect(r.total.svgs).toBe(r.ground.total.svgs + h.shadowed.length);
    },
  );

  test.each(LIGHTS)(
    "level 12 %s: every baked tile is one image of the scene, counted once, with its decode MB",
    (light) => {
      const scene = sceneAt(12, light);
      const tiles = all(scene).filter((e) => e.configId === GROUND_RASTER);
      expect(tiles.length).toBe(15);
      const bare: Scene = {
        ...scene,
        layers: {
          ...scene.layers,
          ground: scene.layers.ground.filter((e) => e.configId !== GROUND_RASTER),
        },
      };
      const [a, b] = [bare, scene].map((sc) =>
        budget(sc, null, "rich", envAt(sc, 12, light), withGround),
      );
      assert(a && b);
      expect(b.total.images - a.total.images).toBe(15);
      expect(b.total.hostViews).toBe(a.total.hostViews);
      expect(b.decode.mb["2.625"].every((mb, i) => mb > (a.decode.mb["2.625"][i] ?? 0))).toBe(true);
    },
  );

  // literal counts, not a copy of the formula: the shadowed tiles' paths and groups and the static rows
  test.each([
    // G8L-26: 20 -> 18, 18 -> 16, 51 -> 55, 49 -> 53, 55 -> 59, 53 -> 57, the final layout's tile shadows
    // G8L-93 and the coin's tick arc (9de541b41): the coins and the medals at rest are Svgs too (overlayByHand), 7, 21,
    // 34, 72, 47 and 93 more than the tiles' shadows (18, 16, 55, 53, 59, 57) alone
    [1, "day", 25],
    [1, "night", 37],
    // 2026-12-01/02, rich level 12 night 150 -> 145 through 4a575f40a (the campfire's slab gone), 9cc0a1d7e, df510d78d
    // (the high road onto the stream), 1d1020845 (lot S) and e9546cec6 (the ranks lot): the bakes moved which tiles
    // hold a cast shadow and how many paths each holds; level 6 and level 12 by day moved with them
    [6, "day", 86],
    [6, "night", 122],
    [12, "day", 101],
    [12, "night", 145],
  ] as const)("level %i %s: pathViews is %i, as the mounted tree", (level, light, want) => {
    const scene = sceneAt(level, light);
    expect(
      budget(scene, null, "rich", envAt(scene, level, light), withGround).lines.pathViews.value,
    ).toBe(want);
  });

  test("a village level without the shadows throws rather than budget no tile", () => {
    const scene = sceneAt(12, "day");
    expect(() => budget(scene, null, "rich", envAt(scene, 12, "day"), content)).toThrow(
      "budget: villageLevel given without shadowsOf",
    );
  });

  test.each(LIGHTS)(
    "level 12 %s: lines.pathViews is the hand sum of the shadowed tiles and the static rows",
    (light) => {
      const scene = sceneAt(12, light);
      const h = handGround(scene, 12, light);
      const want = h.paths + h.groups + staticViews(scene) + overlayByHand(scene, light).pathViews;
      const r = budget(scene, null, "rich", envAt(scene, 12, light), withGround);
      expect(want).toBeGreaterThan(0);
      expect(r.lines.pathViews.value).toBe(want);
      expect(r.lines.pathViews.value).toBe(r.total.paths + r.total.groups);
    },
  );

  test("a level with more shadowed tiles has more pathViews: level 12 above level 1", () => {
    const at = (level: number) => {
      const scene = sceneAt(level, "day");
      return budget(scene, null, "rich", envAt(scene, level, "day"), withGround).lines.pathViews
        .value;
    };
    const shadowedAt = (level: number) =>
      handGround(sceneAt(level, "day"), level, "day").shadowed.length;
    expect(tilesAt(12, "day").length).toBe(tilesAt(1, "day").length);
    expect(shadowedAt(12)).toBeGreaterThan(shadowedAt(1));
    expect(at(1)).toBeGreaterThan(0);
    expect(at(12)).toBeGreaterThan(at(1));
  });

  test("svgDrawnScreens and totalSvgBitmapScreens are the entity Svg area plus one Svg per baked tile with a cast shadow", () => {
    const scene = sceneAt(12, "day");
    const env = envAt(scene, 12, "day");
    const screen = env.viewport.w * env.viewport.h * env.density ** 2;
    const h = handGround(scene, 12, "day");
    const tileScreens =
      h.shadowed.reduce((n, t) => n + t.rect.w * t.rect.h * env.density ** 2, 0) / screen;
    const r = budget(scene, null, "rich", env, withGround);
    expect(tileScreens).toBeGreaterThan(0);
    // 8 of the 15 baked tiles: no world Svg, no Svg for a tile nothing shades (G8L-18b: 9 before)
    expect(h.shadowed.length).toBe(8);
    const entityOnly = budget(scene, null, "rich", { ...env, villageLevel: undefined }, withGround);
    expect(r.lines.svgDrawnScreens.value).toBeCloseTo(
      entityOnly.lines.totalSvgBitmapScreens.value + tileScreens,
      9,
    );
    // G7-10: every mounted Svg is in each Svg line, the tile ones included
    expect(r.lines.totalSvgBitmapScreens.value).toBe(r.lines.svgDrawnScreens.value);
    expect(r.lines.svgCount.value).toBe(entityOnly.lines.svgCount.value + h.shadowed.length);
    expect(r.lines.svgCount.value).toBe(r.total.svgs);
  });

  test.each(QUALITIES)("%s: the pathViews and svgDrawnScreens ceilings are quality.json's", (q) => {
    const scene = sceneAt(12, "day");
    const r = budget(scene, null, q, envAt(scene, 12, "day"), withGround);
    const json = content.mapMeta.quality[q];
    expect(Number.isInteger(json.pathViews)).toBe(true);
    expect(json.pathViews).toBe(160); // phase 4: 63 -> 165, level 12 night plain 150 x 1.10; 2026-12-04: 160, the measure 145 x 1.10 (the coins and their tick arcs are Svgs)
    expect(json.pathViews).toBeLessThan(100_000);
    expect(r.lines.pathViews.ceiling).toBe(json.pathViews);
    expect(r.lines.svgDrawnScreens.ceiling).toBe(json.svgDrawnScreens);
    expect(r.lines.pathViews.ok).toBe(r.lines.pathViews.value <= json.pathViews);
    expect(json.svgDrawnScreens).toBeGreaterThan(1);
    expect(json.svgDrawnScreens).toBeLessThan(100);
  });

  test("pathViews is one ceiling for the three qualities, the lowest level 12 value plus 10 %; standard and lite share a svgDrawnScreens ceiling under rich's, each the level 12 value plus 10 %", () => {
    const [r, s, l] = QUALITIES.map((q) => content.mapMeta.quality[q]);
    assert(r && s && l);
    expect([s.pathViews, l.pathViews]).toEqual([r.pathViews, r.pathViews]);
    // G7-10: standard and lite draw less Svg than rich (no cloud shadows), so their own ceiling is lower
    expect(l.svgDrawnScreens).toBe(s.svgDrawnScreens);
    expect(s.svgDrawnScreens).toBeLessThan(r.svgDrawnScreens);
    const worstAt = (q: QualityLevel) =>
      LIGHTS.map((light) => {
        const sc = sceneOf({ n: 12, light, quality: q, day: 1 });
        return budget(sc, null, q, { ...envAt(sc, 12, light), density: 3.0 }, withGround).lines;
      });
    const worst = worstAt("rich");
    const plain = worstAt("standard");
    // phase 4: the coins' tick Svgs moved the measure to 1.32 (1.27 before): the ceiling stays 1.4, the old one, which is
    // above it and under measure x 1.10 (1.45), a ceiling never raised to pass
    const plainMax = Math.max(...plain.map((w) => w.svgDrawnScreens.value));
    expect(s.svgDrawnScreens).toBeGreaterThanOrEqual(plainMax);
    expect(s.svgDrawnScreens).toBeLessThanOrEqual(Math.ceil(plainMax * 1.1 * 100) / 100);
    expect(s.svgDrawnScreens).toBe(1.4);
    // G8L-06: one shared pathViews ceiling, so the lowest of the qualities' level 12 worst plus 10 %: standard's
    const capOf = (ws: typeof worst) =>
      Math.ceil(Math.max(...ws.map((w) => w.pathViews.value)) * 1.1);
    expect(r.pathViews).toBe(Math.min(capOf(worst), capOf(plain)));
    expect(r.pathViews).toBe(160); // 2026-12-04 shrunk to the measure: min(ceil(145 x 1.1), ...), the coins counted (was 63: 59 and 57 x 1.1)
    const richMax = Math.max(...worst.map((w) => w.svgDrawnScreens.value));
    expect(r.svgDrawnScreens).toBeGreaterThanOrEqual(richMax);
    expect(r.svgDrawnScreens).toBeLessThanOrEqual(Math.ceil(richMax * 1.1 * 100) / 100);
  });
});

// G7-10: decoded MB is a budget line, at any density, over the first wave's plan.
const QUALITY_JSON = JSON.parse(
  readFileSync(join(__dirname, "../content/village/map/quality.json"), "utf8"),
) as Record<QualityLevel, { decodedMb?: number[] }>;
const decodedLine = (r: BudgetReport) =>
  (r.lines as Record<string, BudgetLine | undefined>).decodedMb;

// The first wave of the CLI's village (wave 0, day 1), planned the way tools/engine/wave-cmd.ts does at this quality.
const firstWave = (level: number, light: "day" | "night", quality: QualityLevel) => {
  const scene = sceneOf({ n: level, light, quality, day: 1 });
  const stages: Record<string, VisualStage> = Object.fromEntries(
    standingAt(content, level).flatMap((id) => {
      const found = drawnStage(content.buildingOf(id), level, 0, light);
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  const plan = planWave({
    scene,
    content,
    day: 1,
    waveNumber: 0,
    waveSinceMount: 0,
    start: {},
    party: false,
    favoured: null,
    startMs: 0,
    villageLevel: level,
    light,
    band: light === "night" ? "night" : "day",
    quality,
    stages,
  });
  return { scene, plan };
};

describe("budget, decodedMb at densities 2.0, 2.625 and 3.0 with the first wave's plan", () => {
  const cases = LEVELS.flatMap((l) =>
    LIGHTS.flatMap((light) => QUALITIES.map((q) => [l, light, q] as const)),
  );
  test.each(cases)(
    "level %i, %s, %s: ok at every density and zoom level, decodedMb ceiling from quality.json",
    (l, light, q) => {
      const { scene, plan } = firstWave(l, light, q);
      const { steps, hysteresis } = content.mapMeta.zoom;
      const top = steps.length - 1;
      const span = (steps[top - 1] ?? 1) * (1 - hysteresis);
      const viewport = { w: 425, h: 946 };
      const [w, h] = [(1.25 * viewport.w) / span, (1.25 * viewport.h) / span];
      const zone = {
        x: scene.bounds.x + scene.bounds.w / 2 - w / 2,
        y: scene.bounds.y + scene.bounds.h / 2 - h / 2,
        w,
        h,
      };
      const ceilings = QUALITY_JSON[q].decodedMb;
      assert(ceilings);
      expect(ceilings).toHaveLength(steps.length);
      for (const density of [2, 2.625, 3])
        for (let zoomLevel = 0; zoomLevel <= top; zoomLevel++) {
          const r = budget(
            scene,
            plan,
            q,
            { light, density, viewport, zoomLevel, zone, villageLevel: l },
            { ...content, shadowsOf },
          );
          const line = decodedLine(r);
          assert(line);
          expect(line.ceiling).toBe(ceilings[zoomLevel]);
          expect(line.value).toBeGreaterThan(0);
          expect(failed(r)).toEqual([]);
          expect(r.ok).toBe(true);
        }
    },
  );
});

describe("budget, effects seated per quality level", () => {
  const seatsAt = (scene: Scene, q: QualityLevel) => {
    const candidates = all(scene).flatMap((e) => e.traits.effects ?? []);
    return seatEffects(candidates, content.familiesConfig(), content.mapMeta.quality[q], {
      day: 1,
      wave: 0,
    });
  };

  test.each(QUALITIES)(
    "level 12 night %s: the seats of a wave add their render costs and stay ok",
    (q) => {
      const scene = compose(12, "night", q);
      const seats = seatsAt(scene, q);
      expect(seats.length).toBeGreaterThan(0);
      const effectsOn = seats;
      // the effects are costed in the scene's own light, as the app mounts them
      const at = (plan: WavePlan) =>
        budget(scene, plan, q, { ...fairphone(scene), light: "night" }, content);
      const quiet = at(planOf());
      const r = at(planOf({ effectsOn }));
      const byId = new Map(
        all(scene).flatMap((e) => (e.traits.effects ?? []).map((c) => [c.id, c] as const)),
      );
      // a shimmer seat shares one host per preset; every other seat is what BuildingEffects mounts (G8L-28: effectCost):
      // a rig (G8L-25) an animated host per moving part and its burst, a glow only where its preset lights, a particle
      // only where it has a look at night
      const presets = content.effectsConfig() as Record<string, EffectsContent | undefined>;
      const sheets = content.effectSheetsConfig() as Record<
        string,
        Partial<Record<"day" | "night", unknown>> | undefined
      >;
      const keys = new Map(
        seats.map(
          (x) => [x.kind === "shimmer" ? `s:${byId.get(x.id ?? "")?.use}` : x.id, x] as const,
        ),
      );
      const hosts = [...keys.values()].reduce((n, x) => {
        const c = byId.get(x.id ?? "");
        assert(c);
        const preset = presets[c.use];
        const art = preset?.kind === "particles" ? preset.art : undefined;
        return (
          n +
          effectCost(c, preset, "night", art !== undefined && !!sheets[art]?.night).animatedHosts
        );
      }, 0);
      expect(hosts).toBeGreaterThan(0);
      expect(
        seats.every((x) => x.kind === "rig" || EFFECT_RENDER_COSTS[x.kind].animatedHosts === 1),
      ).toBe(true);
      // a1d97a983: the stream's glints are seated again, on the painted water (one shared host per shimmer preset,
      // counted above); the buildings' own seats are there too
      expect(seats.filter((x) => x.family !== "water").length).toBeGreaterThan(2);
      const distinct = new Set(seats.map((x) => x.family)).size;
      expect(r.lines.familiesAtOnce.value).toBe(distinct);
      expect(distinct).toBeLessThanOrEqual(content.mapMeta.quality[q].familiesAtOnce);
      expect(r.lines.activeAnimatedHosts.value).toBe(quiet.lines.activeAnimatedHosts.value + hosts);
      expect(r.lines.mountedAnimatedHosts.value).toBe(
        quiet.lines.mountedAnimatedHosts.value + hosts,
      );
      expect(failed(r)).toEqual([]);
      expect(r.ok).toBe(true);
    },
  );

  test.each(["glow", "particles", "magic", "sheet"] as const)(
    "one seat of kind %s adds EFFECT_RENDER_COSTS to total",
    (kind) => {
      const s = base("rich");
      const owner = all(s).find((e) => e.kind === "building");
      assert(owner);
      const before = run(s, "rich");
      const [seat] = seatEffects(
        [
          {
            id: `${owner.id}/fx_x_0`,
            use: "x",
            kind,
            family: "water",
            at: [0, 0],
          },
        ],
        content.familiesConfig(),
        content.mapMeta.quality.rich,
        { day: 1, wave: 0 },
      );
      assert(seat);
      const r = run(s, "rich", planOf({ effectsOn: [seat] }));
      const c = EFFECT_RENDER_COSTS[kind];
      expect(r.total.hostViews - before.total.hostViews).toBe(c.hostViews);
      expect(r.total.animatedHosts - before.total.animatedHosts).toBe(c.animatedHosts);
    },
  );

  test("every water shimmer seat of one preset shares one host; two presets make two", () => {
    const s = base("rich");
    const [a, b] = s.layers.objects.filter((e) => e.kind === "building");
    assert(a && b);
    const cand = (o: Entity, use: string) => ({
      id: `${o.id}/fx0_0`,
      use,
      kind: "shimmer" as const,
      family: "water",
      at: [0, 0] as [number, number],
    });
    const withFx = (fx: Record<string, string>): Scene => ({
      ...s,
      layers: {
        ...s.layers,
        objects: s.layers.objects.map((e) => {
          const use = fx[e.id];
          return use
            ? { ...e, traits: { ...e.traits, effects: use.split("+").map((u) => cand(e, u)) } }
            : e;
        }),
      },
    });
    const on = [a, b].map((o) => ({ owner: o.id, kind: "shimmer" as const, family: "water" }));
    const before = run(s, "rich", planOf());
    const one = run(
      withFx({ [a.id]: "shimmer.ford", [b.id]: "shimmer.ford" }),
      "rich",
      planOf({ effectsOn: on }),
    );
    const two = run(
      withFx({ [a.id]: "shimmer.ford", [b.id]: "shimmer.basin" }),
      "rich",
      planOf({ effectsOn: on }),
    );
    expect(one.lines.activeAnimatedHosts.value - before.lines.activeAnimatedHosts.value).toBe(1);
    expect(one.lines.mountedAnimatedHosts.value - before.lines.mountedAnimatedHosts.value).toBe(1);
    expect(two.lines.activeAnimatedHosts.value - before.lines.activeAnimatedHosts.value).toBe(2);
    expect(() => run(s, "rich", planOf({ effectsOn: on }))).toThrow("0 shimmer presets");
    // effectsOn names no preset: an owner holding two cannot be counted, so it throws
    expect(() =>
      run(
        withFx({ [a.id]: "shimmer.ford+shimmer.basin" }),
        "rich",
        planOf({ effectsOn: on.slice(0, 1) }),
      ),
    ).toThrow("2 shimmer presets");
  });
});
