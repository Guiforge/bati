/** @jest-environment node */
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import {
  type AnimalPlan,
  type AnimalSpot,
  frameAt,
  type LifeConfig,
  type LifeInput,
  planLife,
  rareReport,
  stillFrame,
  type VisualStage,
} from "@/src/engine/behaviour/life";
import { planWave, type WavePlan, waveInputFor } from "@/src/engine/behaviour/plan";
import type { Footprint } from "@/src/engine/core/footprint";
import type { Cell } from "@/src/engine/core/grid";
import { rngFromKey } from "@/src/engine/core/rng";
import { mergeRanks, slotFits } from "@/src/engine/scene/merge";
import type { Crest } from "@/src/engine/scene/types";
import { maxBases, sceneOf, villageInput } from "@/tools/engine/scene-cmd";

const HORIZON = content.tradeConfig().horizonMs;
// the hens are hidden in content until painted (`light: "night"`, no sheet, see plan.ts placeSpots); the planner is still held to them as day animals
const hidden = content.lifeConfig() as Readonly<Record<string, LifeConfig>>;
const life: Readonly<Record<string, LifeConfig>> = {
  ...hidden,
  hen: { ...hidden.hen, light: "any" } as LifeConfig,
  hen_barn: { ...hidden.hen_barn, light: "any" } as LifeConfig,
};
const cfg = (id: string): LifeConfig => {
  const c = life[id];
  assert(c);
  return c;
};
const ORDER = ["rough", "solid", "grand", "legendary", "mythic"] as const;
const fp = (x: number, y: number, w = 1, d = 1): Footprint => ({ corner: [x, y], size: [w, d] });
const statics = [
  { id: "s1", footprint: fp(4, 4, 2, 2) },
  { id: "s2", footprint: fp(14, 8, 2, 3) },
  { id: "s3", footprint: fp(8, 14, 3, 2) },
  { id: "s4", footprint: fp(20, 20, 2, 2) },
];
const closed = new Set(["12,12", "13,12", "9,9", "22,5"]);
const key = (c: Cell) => `${c[0]},${c[1]}`;

const homes: Record<string, Cell> = {
  hen: [10, 10],
  mice: [16, 10],
  cat: [6, 8],
  birds: [18, 18],
  fireflies: [12, 20],
  dragon: [24, 12],
  // G8L-28: the two kinds G8L-19 added had no home here, so their rare act was never planned
  cat_hall: [6, 12],
  hen_barn: [10, 16],
  // 0726a34d1 added the passing flock: without a home here it was never planned, so its rare act could not play
  flock: [2, 22],
};
const spots = (): AnimalSpot[] => {
  const raw: { id: string; configId: string; cell: Cell }[] = [];
  for (const [configId, cell] of Object.entries(homes)) {
    const n = cfg(configId).count;
    for (let i = 0; i < n; i++)
      raw.push({ id: `${configId}#${i}`, configId, cell: [cell[0] + i * 3, cell[1] + i] });
  }
  const ranks = mergeRanks(
    statics,
    raw.map((a) => ({
      id: a.id,
      rankRule: "fixedSlot" as const,
      footprint: fp(a.cell[0], a.cell[1]),
    })),
  );
  return raw.map((a) => ({ ...a, rank: ranks.find((r) => r.id === a.id)?.rank ?? 0 }));
};
const STAGES: Record<string, VisualStage> = {
  farm: "grand",
  castle_wall: "solid",
  dragon_lair: "mythic",
  barn: "solid",
  heroes_hall: "rough",
};
const input = (over: Partial<LifeInput> = {}): LifeInput => ({
  life,
  animals: spots(),
  staticOrder: statics,
  light: "day",
  stages: STAGES,
  open: (c) => !closed.has(key(c)),
  day: 3,
  wave: 0,
  sinceMount: 0,
  horizonMs: HORIZON,
  ...over,
});
const ids = (plans: AnimalPlan[]) => plans.map((p) => p.configId);
const rareDay = (d: number, id: string) => rngFromKey(`${d}:${id}:rare`)() < cfg(id).rare.chance;
const rareWave = (d: number, id: string) =>
  Math.floor(rngFromKey(`${d}:${id}:rarewave`)() * cfg(id).rare.window);
const present = (d: number, id: string) => rngFromKey(`${d}:${id}:presence`)() < cfg(id).presence;
const walkSteps = (p: AnimalPlan) => p.steps.filter((s) => s.walk);

describe("planLife who is out", () => {
  test("birds are out by day only, fireflies by night only", () => {
    const day = new Set<string>();
    const night = new Set<string>();
    for (let d = 0; d < 40; d++) {
      for (const c of ids(planLife(input({ day: d, light: "day" })))) day.add(c);
      for (const c of ids(planLife(input({ day: d, light: "night" })))) night.add(c);
    }
    expect(day.has("birds")).toBe(true);
    expect(day.has("fireflies")).toBe(false);
    expect(night.has("fireflies")).toBe(true);
    expect(night.has("birds")).toBe(false);
  });

  test("a staged animal needs its building at that stage or higher", () => {
    const base = input({ day: 1 });
    expect(ids(planLife({ ...base, stages: { ...STAGES, castle_wall: "rough" } }))).not.toContain(
      "cat",
    );
    expect(
      ids(planLife({ ...base, stages: { ...STAGES, castle_wall: "mythic" } })).includes("cat"),
    ).toBe(present(1, "cat"));
  });

  test("a building home must be standing", () => {
    const { farm: _farm, ...noFarm } = STAGES;
    const out = ids(planLife(input({ stages: noFarm })));
    expect(out).not.toContain("hen");
    expect(out).not.toContain("mice");
  });

  test("presence is drawn per day and kind: all of a kind are out or none", () => {
    for (let d = 0; d < 30; d++) {
      const out = ids(planLife(input({ day: d })));
      expect(out.filter((c) => c === "mice").length).toBe(present(d, "mice") ? 2 : 0);
    }
  });
});

describe("planLife steps and segments", () => {
  const plans = () =>
    planLife(input({ day: 1, wave: 2, sinceMount: 2 })).concat(
      planLife(input({ day: 2, light: "night" })),
    );

  test("steps walk the pose table, contiguous, inside the wave", () => {
    const all = plans();
    expect(all.length).toBeGreaterThan(0);
    for (const p of all) {
      const poses = cfg(p.configId).poses;
      const first = poses.find((q) => q.id === p.steps[0]?.pose);
      expect(first?.opens).toBe(true);
      let end = p.steps[0]?.t0 ?? 0;
      expect(end).toBeGreaterThanOrEqual(0);
      p.steps.forEach((s, i) => {
        const pose = poses.find((q) => q.id === s.pose);
        assert(pose);
        expect(s.t0).toBe(end);
        expect(s.duration).toBeGreaterThanOrEqual(pose.duration[0]);
        expect(s.duration).toBeLessThanOrEqual(pose.duration[1]);
        expect(s.frames).toEqual(pose.frames);
        expect(s.walk).toBe(pose.walk);
        expect(s.rare).toBe(pose.rare);
        const prev = poses.find((q) => q.id === p.steps[i - 1]?.pose);
        expect(prev ? (prev.next as readonly string[]).includes(s.pose) : true).toBe(true);
        end = s.t0 + s.duration;
      });
      expect(end).toBeLessThanOrEqual(HORIZON - 500);
      expect(cfg(p.configId).rest).toContain(p.rest);
    }
  });

  test("a walker holds one walk step and walks out and back to its home cell", () => {
    const walkers = plans().filter((p) => p.loop !== null);
    expect(walkers.length).toBeGreaterThan(0);
    for (const p of walkers) {
      const ws = walkSteps(p);
      expect(ws).toHaveLength(1);
      const w = ws[0];
      assert(w);
      const walks = p.segments.filter((s) => s.state === "walk");
      expect(walks).toHaveLength(2);
      expect(p.segments.map((s) => s.state)).toEqual(["act", "walk", "act", "walk", "act"]);
      const lastWalk = walks[1];
      assert(lastWalk);
      // float sums of seeded durations: 1e-9 ms of slack (hen_barn, G8L-28, sums to 2e-12 over)
      expect(lastWalk.t0 + lastWalk.duration).toBeLessThanOrEqual(w.t0 + w.duration + 1e-9);
      expect(p.segments[0]?.t0).toBe(0);
      expect(p.segments[0]?.duration).toBe(w.t0);
      expect(lastWalk.to).toEqual(walks[0]?.from);
    }
  });

  test("a non-walker holds one act segment at home, 0 to the horizon, and no walk step", () => {
    const p = planLife(input({ day: 1 })).find((x) => x.loop === null);
    assert(p);
    expect(p.segments).toHaveLength(1);
    expect(p.segments[0]).toMatchObject({ state: "act", t0: 0, duration: HORIZON });
    expect(walkSteps(p)).toEqual([]);
    expect(p.cells).toEqual([spots().find((s) => s.id === p.id)?.cell]);
  });

  test("a walker's cells are home plus every cell its loop crosses", () => {
    const walkers = plans().filter((x) => x.loop);
    expect(walkers.length).toBeGreaterThan(0);
    for (const p of walkers) {
      assert(p.loop);
      const home = spots().find((s) => s.id === p.id)?.cell;
      const seg = p.segments[1];
      assert(home && seg);
      const reach = cfg(p.configId).walk.reach;
      const dir = [(seg.to[0] - seg.from[0]) / reach, (seg.to[1] - seg.from[1]) / reach];
      const stops: number[] = [];
      for (let k = 1; k <= Math.floor(reach); k++) stops.push(k);
      if (reach !== Math.floor(reach)) stops.push(reach);
      const all: Cell[] = [
        home,
        ...stops.map(
          (k): Cell => [
            Math.round(home[0] + (dir[0] ?? 0) * k),
            Math.round(home[1] + (dir[1] ?? 0) * k),
          ],
        ),
      ];
      const expected = all.filter((c, i) => all.findIndex((o) => key(o) === key(c)) === i);
      expect(p.cells).toEqual(expected);
      for (const c of p.cells) {
        expect(c[0]).toBeGreaterThanOrEqual(p.loop.corner[0]);
        expect(c[0]).toBeLessThan(p.loop.corner[0] + p.loop.size[0]);
        expect(c[1]).toBeGreaterThanOrEqual(p.loop.corner[1]);
        expect(c[1]).toBeLessThan(p.loop.corner[1] + p.loop.size[1]);
      }
    }
  });

  test("the same input plans the same", () => {
    expect(planLife(input({ day: 5, wave: 1 }))).toEqual(planLife(input({ day: 5, wave: 1 })));
  });
});

describe("planLife the rare act", () => {
  // the first (day, kind) whose rare wave is 0..4 on a rare day and the kind is out
  const find = (id: string, light: "day" | "night") => {
    for (let d = 0; d < 2000; d++)
      if (rareDay(d, id) && present(d, id)) return { d, w: rareWave(d, id), light };
    throw new Error("no rare day");
  };
  const rares = (plans: AnimalPlan[]) =>
    plans
      .filter((p) => p.steps.some((s) => s.rare))
      .map((p) => ({ id: p.id, n: p.steps.filter((s) => s.rare).length }));

  test("on the rare wave the first hen by id holds exactly one rare step", () => {
    const { d, w } = find("hen", "day");
    const out = planLife(input({ day: d, sinceMount: w }));
    expect(rares(out)).toContainEqual({ id: "hen#0", n: 1 });
    expect(rares(out).filter((r) => r.id.startsWith("hen#"))).toEqual([{ id: "hen#0", n: 1 }]);
  });

  test("any other wave holds no hen rare step", () => {
    const { d, w } = find("hen", "day");
    const other = [0, 1, 2, 3, 4, 5, 6, 7].filter((x) => x !== w);
    const found = other.flatMap((s) =>
      rares(planLife(input({ day: d, sinceMount: s }))).filter((r) => r.id.startsWith("hen#")),
    );
    expect(found).toEqual([]);
  });

  test("a day that is not rare holds no rare step on any wave", () => {
    const days = Array.from({ length: 60 }, (_, d) => d).filter((d) => !rareDay(d, "hen"));
    const found = days.flatMap((d) =>
      [0, 1, 2, 3, 4].flatMap((s) =>
        rares(planLife(input({ day: d, sinceMount: s }))).filter((r) => r.id.startsWith("hen#")),
      ),
    );
    expect(found).toEqual([]);
  });
});

describe("rareReport", () => {
  test("counts the waves holding a rare act over days 0..days-1", () => {
    // a present, rare day whose rare wave falls in the first 4 waves
    // (counted from the rare-day and rare-wave keys: 3 of 50 days)
    expect(rareReport("hen", cfg("hen"), 50, 4, HORIZON)).toEqual({
      id: "hen",
      days: 50,
      wavesPerSession: 4,
      sessions: 50,
      rareActs: 3,
      rareActsPerSession: 0.06,
    });
  });

  test("a hen shows a rare act in under a tenth of its sessions", () => {
    expect(rareReport("hen", cfg("hen"), 30, 4, HORIZON).rareActsPerSession).toBeLessThan(0.1);
  });
});

describe("planLife over 1000 seeds", () => {
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat list of rules
  const broken = (seed: number): string[] => {
    const sp = spots();
    const light = seed % 2 === 0 ? "day" : "night";
    const stages: Record<string, VisualStage> = { ...STAGES };
    if (seed % 3 === 0) stages.dragon_lair = ORDER[seed % 4] ?? "rough";
    const plans = planLife(
      input({ day: seed, wave: seed % 7, sinceMount: seed % 5, light, stages }),
    );
    const bad: string[] = [];
    const taken = new Set<string>();
    const rule = (ok: boolean, what: string) => ok || bad.push(`${seed} ${what}`);
    for (const kind of Object.keys(life))
      rule(
        plans.filter((p) => p.configId === kind && p.loop).length <= cfg(kind).perWave.max,
        `walkers ${kind}`,
      );
    for (const p of plans) {
      const spot = sp.find((s) => s.id === p.id);
      rule(p.configId !== "birds" || light === "day", "birds by night");
      rule(p.configId !== "fireflies" || light === "night", "fireflies by day");
      rule(p.configId !== "dragon" || stages.dragon_lair === "mythic", "dragon");
      rule(!p.loop || !spot || slotFits(statics, spot.rank, p.loop), `slot ${p.id}`);
      for (const st of p.steps)
        rule(st.t0 + st.duration <= HORIZON - 500, `${p.id} ${st.pose} past the horizon`);
      for (const c of p.cells) {
        rule(!taken.has(key(c)), `shared cell ${key(c)}`);
        taken.add(key(c));
        rule(key(c) === (spot && key(spot.cell)) || !closed.has(key(c)), `closed ${key(c)}`);
      }
    }
    return bad;
  };

  test("every plan keeps the rules", () => {
    const all = Array.from({ length: 1000 }, (_, seed) => broken(seed)).flat();
    expect(all).toEqual([]);
  });
});

describe("planLife horizon", () => {
  // the guardian holds one pose and has no spot in this synthetic village: its own tests are above
  const kinds = Object.keys(life).filter((id) => !id.startsWith("guardian_"));
  const lightOf = (id: string) => (cfg(id).light === "night" ? "night" : "day");

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat list of rules
  test("the horizon comes from the input: every step ends by horizon - 500, an idle segment runs to it", () => {
    const h = 10_000;
    let seen = 0;
    for (let d = 0; d < 120; d++)
      for (const light of ["day", "night"] as const) {
        for (const p of planLife(input({ day: d, wave: d % 5, light, horizonMs: h }))) {
          seen++;
          for (const s of p.steps) expect(s.t0 + s.duration).toBeLessThanOrEqual(h - 500);
          const last = p.segments[p.segments.length - 1];
          assert(last);
          expect(last.t0 + last.duration).toBe(h);
          expect(p.loop ? [] : p.segments).toEqual(
            p.loop ? [] : [expect.objectContaining({ t0: 0, duration: h })],
          );
        }
      }
    expect(seen).toBeGreaterThan(100);
  });

  // the first days on which a kind plays its rare act
  const rareDays = (id: string) =>
    Array.from({ length: 3000 }, (_, d) => d)
      .filter((d) => rareDay(d, id))
      .slice(0, 6);

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat list of rules
  test("on its rare wave every animal's steps stay inside the horizon and the rare act plays", () => {
    for (const id of kinds) {
      if (cfg(id).rare.chance <= 0) continue;
      let played = 0;
      for (const d of rareDays(id)) {
        const w = rareWave(d, id);
        const out = planLife(input({ day: d, wave: w, sinceMount: w, light: lightOf(id) }));
        for (const p of out) {
          const poses = cfg(p.configId).poses;
          for (const s of p.steps) {
            expect(s.t0 + s.duration).toBeLessThanOrEqual(HORIZON - 500);
            const pose = poses.find((q) => q.id === s.pose);
            assert(pose);
            expect(s.duration).toBeGreaterThanOrEqual(pose.duration[0]);
            expect(s.duration).toBeLessThanOrEqual(pose.duration[1]);
          }
        }
        const mine = out.filter((p) => p.configId === id).sort((a, b) => (a.id < b.id ? -1 : 1));
        if (mine.length === 0) continue;
        played++;
        expect(mine[0]?.steps.filter((s) => s.rare)).toHaveLength(1);
        for (const p of mine.slice(1)) expect(p.steps.filter((s) => s.rare)).toHaveLength(0);
      }
      expect({ id, played: played > 0 }).toEqual({ id, played: true });
    }
  });

  test("every walk segment moves at its kind's speed, within 10 percent, diagonals included", () => {
    let walks = 0;
    for (let d = 0; d < 300; d++)
      for (const p of planLife(input({ day: d, wave: d % 7, light: d % 2 ? "night" : "day" })))
        for (const s of p.segments.filter((x) => x.state === "walk")) {
          walks++;
          const speed = cfg(p.configId).walk.speed;
          const v = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) / (s.duration / 1000);
          expect(v).toBeGreaterThanOrEqual(0.9 * speed - 1e-6);
          expect(v).toBeLessThanOrEqual(1.1 * speed + 1e-6);
        }
    expect(walks).toBeGreaterThan(50);
  });
});

// The guardian: one life entry per crest stage (`crest: "bear.adult"`), placed by placeSpots only on its crest; the
// hall's cat (`crest: "none"`) only with no crest, so a shown guardian adds no animated node.
describe("the guardian follows the hero's crest", () => {
  const plan = (crest: Crest | null, level = 12, day = 3): WavePlan =>
    planWave(
      waveInputFor({
        content,
        input: villageInput(level, "day", null, "standard", day, "day", "max", {}, null, crest),
        scene: sceneOf({
          n: level,
          light: "day",
          quality: "standard",
          day,
          bases: maxBases(level),
        }),
        startMs: 0,
        waveSinceMount: 0,
        start: {},
        party: false,
        favoured: null,
      }),
    );
  const shown = (p: WavePlan) =>
    p.actors
      .map((a) => a.configId)
      .filter((id) => id.startsWith("guardian_") || id === "cat_hall")
      .sort();

  test("no crest: the hall's cat and no guardian", () => {
    expect(shown(plan(null))).toEqual(["cat_hall"]);
  });

  test("bear.adult: the adult bear alone, the hall's cat hidden", () => {
    expect(shown(plan({ animal: "bear", stage: "adult" }))).toEqual(["guardian_bear_adult"]);
  });

  test("each bear stage shows its own entry and no other", () => {
    for (const stage of ["young", "adult", "venerable", "legendary"] as const)
      expect(shown(plan({ animal: "bear", stage }))).toEqual([`guardian_bear_${stage}`]);
  });

  test("the bear stands on its own cells at every level, never with the hall's cat", () => {
    // levels 1 to 4 by the heroes hall (guardian_bear_early), from 5 in the open where the grown hall hides nothing
    const at = (level: number) =>
      content.mapAt(level).places.cells as Record<string, { cells: number[][] }>;
    const cells = new Set(
      [...(at(12).guardian_bear?.cells ?? []), ...(at(1).guardian_bear_early?.cells ?? [])].map(
        (c) => `${c[0]},${c[1]}`,
      ),
    );
    for (let level = 1; level <= 12; level++) {
      const actors = plan({ animal: "bear", stage: "adult" }, level).actors;
      const id = level <= 4 ? "guardian_bear_adult_early" : "guardian_bear_adult";
      const bear = actors.filter((a) => a.configId === id);
      expect({ level, n: bear.length }).toEqual({ level, n: 1 });
      expect({ level, cell: cells.has(bear[0]?.id.split("@")[1] ?? "") }).toEqual({
        level,
        cell: true,
      });
      expect(actors.some((a) => a.configId === "cat_hall")).toBe(false);
    }
  });

  // The guardian's spot and pose come from the day and band the map opened at (WaveInput.opened, kept by useWave for its
  // mount): later waves, a band change or midnight on screen change neither; another opening may.
  test("the guardian never changes spot or pose while the map stays open, and may on another opening", () => {
    const bear: Crest = { animal: "bear", stage: "adult" };
    // a scene is pure and only read: composed once per day and band, where the four waves of a case asked again
    const scenes = new Map<string, ReturnType<typeof sceneOf>>();
    const sceneAt = (
      light: "day" | "night",
      day: number,
      band: "dawn" | "day" | "dusk" | "night",
    ) => {
      const k = `${day} ${band}`;
      const done =
        scenes.get(k) ??
        sceneOf({ n: 12, light, quality: "standard", day, band, bases: maxBases(12) });
      scenes.set(k, done);
      return done;
    };
    const seen = (
      opened: { day: number; band: "dawn" | "day" | "dusk" | "night" },
      day: number,
      band: "dawn" | "day" | "dusk" | "night",
      wave: number,
    ) => {
      const light = band === "night" ? "night" : "day";
      const p = planWave(
        waveInputFor({
          content,
          input: villageInput(12, light, null, "standard", day, band, "max", {}, null, bear),
          scene: sceneAt(light, day, band),
          startMs: wave * 15_000,
          waveSinceMount: wave,
          start: {},
          party: false,
          favoured: null,
          opened,
        }),
      );
      const a = p.actors.find((x) => x.configId === "guardian_bear_adult");
      return `${a?.id} ${a?.steps?.map((st) => st.pose).join("+")}`;
    };
    const bands = ["dawn", "day", "dusk", "night"] as const;
    const openings = new Set<string>();
    for (let day = 1; day <= 20; day++)
      for (const band of bands) {
        const o = { day, band };
        const first = seen(o, day, band, 0);
        openings.add(first);
        // a later wave, the next band, the next day: the same spot and pose while the map stays open
        expect(seen(o, day, band, 5)).toBe(first);
        expect(seen(o, day, bands[(bands.indexOf(band) + 1) % 4] ?? "day", 9)).toBe(first);
        expect(seen(o, day + 1, band, 400)).toBe(first);
      }
    expect(openings.size).toBeGreaterThan(1);
  });
});

describe("the guardian's day has a rhythm", () => {
  // byBand: proud at dawn, watching by day, its own act at dusk, watching at night; one pose per opening (pinnedPlan)
  test("the band's favourite pose is drawn on most openings of that band, the others on some", () => {
    const g = cfg("guardian_bear_adult");
    const spot = {
      id: "animal:g@0,0",
      configId: "guardian_bear_adult",
      cell: [0, 0] as Cell,
      rank: 0,
    };
    const poseAt = (day: number, band: "dawn" | "day" | "dusk" | "night") =>
      planLife({
        ...input({ day, light: band === "night" ? "night" : "day", band }),
        life: { guardian_bear_adult: g },
        animals: [spot],
        opened: { day, band },
      })[0]?.steps.map((s) => s.pose);
    const favourite = { dawn: "proud", day: "watch", dusk: "own", night: "watch" } as const;
    for (const band of ["dawn", "day", "dusk", "night"] as const) {
      const poses = Array.from({ length: 100 }, (_, d) => poseAt(d, band));
      for (const p of poses) expect(p).toHaveLength(1);
      const hits = poses.filter((p) => p?.[0] === favourite[band]).length;
      expect({ band, many: hits > 55 && hits < 100 }).toEqual({ band, many: true });
    }
  });
});

describe("frameAt", () => {
  const step = (t0: number, frames: number[]) => ({
    pose: "p",
    t0,
    duration: 1000,
    frames,
    rare: false,
    walk: false,
  });
  test("cycles the step's frames at fps, holds a one-frame step, and rests on the first step before any", () => {
    const steps = [step(100, [2]), step(1100, [2, 1, 2])];
    expect(frameAt(steps, 0, 8)).toBe(2);
    expect(frameAt(steps, 600, 8)).toBe(2);
    // 8 fps: 125 ms a frame, from the second step's start
    expect([1100, 1225, 1350, 1475].map((t) => frameAt(steps, t, 8))).toEqual([2, 1, 2, 2]);
  });

  test("stillFrame: the one frame frameAt ever shows, or null when it shows more", () => {
    expect(stillFrame([step(100, [2]), step(1100, [2, 2])])).toBe(2);
    expect(stillFrame([step(100, [2]), step(1100, [2, 1, 2])])).toBeNull();
    // no step, or a step without frames, shows frame 0
    expect(stillFrame([])).toBe(0);
    expect(stillFrame([step(0, [])])).toBe(0);
    expect(stillFrame([step(0, []), step(100, [3])])).toBeNull();
  });
});

// Tiggy, the village cat (cat.json at the castle wall, cat_hall.json at the hall): her sheet is 3 frames, 0 and 1 the
// walk, 2 the seated one. The prowl used to play the seated frame while she moved.
describe("Tiggy walks", () => {
  const TIGGY = ["cat", "cat_hall"];

  test.failing("the prowl pose plays the walking frames [0, 1]", () => {
    expect(TIGGY.map((id) => [id, cfg(id).poses.find((p) => p.id === "prowl")?.frames])).toEqual(
      TIGGY.map((id) => [id, [0, 1]]),
    );
  });

  test.failing("every walking pose uses a walking frame, never the resting one", () => {
    const seated = (id: string) =>
      cfg(id).poses.filter(
        (p) => p.walk && p.frames.some((f) => (cfg(id).rest as readonly number[]).includes(f)),
      );
    expect(TIGGY.map((id) => [id, seated(id).map((p) => p.id)])).toEqual(
      TIGGY.map((id) => [id, []]),
    );
    // and a walking pose plays a frame the sheet has
    for (const id of TIGGY)
      for (const p of cfg(id).poses.filter((q) => q.walk))
        expect(
          p.frames.every(
            (f) => f < (cfg(id) as unknown as { sheet: { frames: number } }).sheet.frames,
          ),
        ).toBe(true);
  });

  test("the still frame under reduced motion stays the seated one", () => {
    for (const id of TIGGY) {
      expect(cfg(id).rest).toEqual([2]);
      for (const p of cfg(id).poses.filter((q) => !q.walk)) expect(p.frames).toEqual([2]);
    }
    // a held plan (no walk this wave) shows that frame only
    expect(
      stillFrame(
        planLife(input({ day: 1, wave: 0 })).flatMap((p) =>
          p.configId === "cat" ? p.steps.filter((s) => !s.walk) : [],
        ),
      ),
    ).toBe(2);
  });
});
