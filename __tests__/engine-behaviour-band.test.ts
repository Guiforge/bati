/** @jest-environment node */
// G8L-28: the walker mechanism, on the walking fixture (the shipped content walks nobody, engine-shipped-walkers)
jest.mock("@/content/village/generated/index.node", () =>
  require("./helpers/walkingContent").walkingContent(),
);

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { same } from "@/components/village/engine/runtime/useWave";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import type { VisualStage } from "@/src/engine/behaviour/life";
import { planWave, type WaveInput, type WavePlan, waveInputFor } from "@/src/engine/behaviour/plan";
import { placeCells } from "@/src/engine/behaviour/trade";
import { cellKey } from "@/src/engine/core/grid";
import { rngFromKey } from "@/src/engine/core/rng";
import { composeScene } from "@/src/engine/scene/compose";
import type { BuildingId, DayBand, Scene, SceneInput } from "@/src/engine/scene/types";
import { runScene, villageInput } from "@/tools/engine/scene-cmd";
import { validateContent } from "@/tools/engine/validate";
import { runWave } from "@/tools/engine/wave-cmd";

const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const maxed: SceneInput = read(join(__dirname, "fixtures/engine/scene/every-building-max.json"));
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const SEEDS = 1000;
const LEVELS = [1, 3, 6, 9, 12];
const BANDS = ["day", "dusk"] as const;

/** A SceneInput with its band set. */
const withBand = <T extends object>(x: T, band: DayBand): T => ({ ...x, band });
const json = (x: unknown) => JSON.stringify(x);

const ranksAt = (level: number) =>
  Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
const sceneInput = (level: number, light: "day" | "night"): SceneInput => ({
  ...maxed,
  drawn: ranksAt(level),
  light,
  village: { ...maxed.village, villageLevel: level, buildings: ranksAt(level) },
});

type Content = typeof content;
const sceneCache = new Map<string, Scene>();
const sceneAt = (level: number, light: "day" | "night"): Scene => {
  const k = `${level}:${light}`;
  let s = sceneCache.get(k);
  if (!s) {
    s = composeScene(sceneInput(level, light), content);
    sceneCache.set(k, s);
  }
  return s;
};
const standingOf = (scene: Scene): BuildingId[] =>
  scene.layers.objects.filter((e) => e.kind === "building").map((e) => e.configId as BuildingId);

const waveTrial = (seed: number, band: DayBand, c: Content = content): WaveInput => {
  const rng = rngFromKey(`band-${seed}`);
  const level = LEVELS[Math.floor(rng() * LEVELS.length)] as number;
  const light = rng() < 0.5 ? "day" : "night";
  const scene = sceneAt(level, light);
  return {
    scene,
    content: c,
    day: Math.floor(rng() * 400),
    waveNumber: Math.floor(rng() * 20),
    waveSinceMount: Math.floor(rng() * 20),
    start: {},
    party: false,
    favoured: null,
    startMs: 0,
    villageLevel: level,
    light,
    quality: "rich",
    band,
    stages: Object.fromEntries(standingOf(scene).map((id) => [id, "solid" satisfies VisualStage])),
  };
};
const memo = new Map<string, WavePlan[]>();
/** The first n plans of a band; the default content's are planned once, as far as the largest ask. */
const plansOf = (band: DayBand, n: number, c: Content = content): WavePlan[] => {
  const key = `${band}:${c === content ? "plain" : "own"}`;
  const have = c === content ? (memo.get(key) ?? []) : [];
  for (let i = have.length; i < n; i++) have.push(planWave(waveTrial(i, band, c)));
  if (c === content) memo.set(key, have);
  return have.slice(0, n);
};

const sceneWith = (day: number, level: number, band: DayBand, c: Content = content) =>
  composeScene(withBand(villageInput(level, "day", null, "standard", day), band), c, {
    roads: roadsAt,
    shadows: shadowsOf,
    order: staticOrder(),
    masks: maskOf,
  });

type Actors = Record<string, { places: string[]; [k: string]: unknown }>;
const actors = content.actorsConfig() as unknown as Actors;
// every trader's second place weighs 1000 at dusk
const placed = {
  ...content,
  actorsConfig: () =>
    Object.fromEntries(
      Object.entries(actors).map(([id, a]) => [
        id,
        { ...a, byBand: { dusk: { places: { [a.places[1] as string]: 1000 } } } },
      ]),
    ),
} as unknown as Content;
const capped = {
  ...content,
  tradeConfig: () => ({ ...content.tradeConfig(), byBand: { dusk: { movers: 1 } } }),
} as unknown as Content;

const posed = {
  ...content,
  inhabitantsConfig: () => ({
    ...content.inhabitantsConfig(),
    byBand: { dusk: { poses: { basket: 1000 } } },
  }),
} as unknown as Content;

describe("today's content ignores the band", () => {
  test("composeScene gives byte-identical scenes at day and at dusk over 1000 seeds", () => {
    for (let i = 0; i < SEEDS; i++) {
      const level = 1 + (i % 12);
      expect(json(sceneWith(i, level, "dusk"))).toBe(json(sceneWith(i, level, "day")));
    }
    // witness: the band is read, so a weighted fixture does tell dusk from day
    // (day 1 alone no longer shows it since the plaza was re-laid: some day of the first twenty must)
    const differs = Array.from({ length: 20 }, (_, i) => i + 1).some(
      (d) => json(sceneWith(d, 12, "dusk", posed)) !== json(sceneWith(d, 12, "day", posed)),
    );
    expect(differs).toBe(true);
  });

  test("planWave gives byte-identical plans at day and at dusk over 1000 seeds", () => {
    const [day, dusk] = [plansOf("day", SEEDS), plansOf("dusk", SEEDS)];
    expect(day.some((p) => p.actors.length > 0)).toBe(true);
    expect(dusk.map(json)).toEqual(day.map(json));
    // witness: the band is read, so a weighted fixture does tell dusk from day
    expect(plansOf("dusk", 60, placed).map(json)).not.toEqual(plansOf("day", 60, placed).map(json));
  });
});

describe("the band reaches the wave", () => {
  test("waveInputFor carries the scene input's band", () => {
    const input = withBand(sceneInput(12, "day"), "dusk");
    const wave = waveInputFor({
      content,
      input,
      scene: sceneAt(12, "day"),
      startMs: 0,
      waveSinceMount: 0,
      start: {},
      party: false,
      favoured: null,
    });
    expect(wave.band).toBe("dusk");
  });

  test("useWave's same() tells two held inputs apart by band alone", () => {
    const day = withBand(sceneInput(12, "day"), "day");
    expect(same(day, withBand(day, "day"))).toBe(true);
    expect(same(day, withBand(day, "dusk"))).toBe(false);
  });
});

describe("a weighted fixture changes dusk and leaves the day alone", () => {
  /** How many traders end the wave on the cells of their second place. */
  const onSecond = (inputs: WaveInput[], plans: WavePlan[]) =>
    plans.reduce((n, plan, i) => {
      const input = inputs[i] as WaveInput;
      const standing = standingOf(input.scene);
      return (
        n +
        plan.actors
          .filter((a) => a.kind === "trader")
          .filter((a) => {
            const end = plan.ends[a.id];
            const second = actors[a.configId]?.places[1];
            if (!end || !second) return false;
            const cells = placeCells(content, input.villageLevel, standing, second);
            return cells.some((c) => cellKey(c) === cellKey(end));
          }).length
      );
    }, 0);
  const N = 100;
  const inputs = (band: DayBand, c: Content) =>
    Array.from({ length: N }, (_, i) => waveTrial(i, band, c));

  test("trade places at dusk pull traders to the heavy place, more than unweighted", () => {
    const [plain, weighted] = [inputs("dusk", content), inputs("dusk", placed)];
    const base = onSecond(plain, plain.map(planWave));
    const pulled = onSecond(weighted, weighted.map(planWave));
    expect(base).toBeGreaterThan(0);
    expect(pulled).toBeGreaterThan(base);
    // by day the same weights change nothing
    const [dayPlain, dayWeighted] = [plansOf("day", N), plansOf("day", N, placed)];
    expect(dayWeighted.map(json)).toEqual(dayPlain.map(json));
  });

  test("trade movers at dusk are capped to the band's number and never above it", () => {
    const [plain, cut] = [plansOf("dusk", N), plansOf("dusk", N, capped)];
    expect(Math.max(...plain.map((p) => p.walkers.length))).toBeGreaterThan(1);
    expect(Math.max(...cut.map((p) => p.walkers.length))).toBe(1);
    expect(cut.reduce((n, p) => n + p.walkers.length, 0)).toBeLessThan(
      plain.reduce((n, p) => n + p.walkers.length, 0),
    );
    // by day the cap changes nothing
    expect(plansOf("day", N, capped).map(json)).toEqual(plansOf("day", N).map(json));
  });

  const baskets = (band: DayBand, c: Content) => {
    let n = 0;
    for (let day = 1; day <= 12; day++)
      for (const e of sceneWith(day, 12, band, c).layers.objects)
        if (e.kind === "inhabitant") n += e.slot.filter((s) => s.visual.endsWith(".basket")).length;
    return n;
  };

  test("inhabitants at dusk take the heavy pose more than unweighted", () => {
    expect(baskets("dusk", posed)).toBeGreaterThan(baskets("dusk", content));
    // by day the same weights change nothing
    for (let day = 1; day <= 12; day++)
      expect(json(sceneWith(day, 12, "day", posed))).toBe(json(sceneWith(day, 12, "day")));
  });
});

describe("a weighted band where idle outweighs every pose", () => {
  const ids = content.inhabitantsConfig().poses.map((p: { id: string }) => p.id);
  const lazy = {
    ...content,
    inhabitantsConfig: () => ({
      ...content.inhabitantsConfig(),
      byBand: {
        dusk: {
          poses: Object.fromEntries(ids.map((id: string) => [id, id === "basket" ? 0.001 : 0.002])),
        },
      },
    }),
  } as unknown as Content;
  const posedFigures = (band: DayBand, c: Content) => {
    let n = 0;
    for (let day = 1; day <= 12; day++)
      for (const e of sceneWith(day, 12, band, c).layers.objects)
        if (e.kind === "inhabitant")
          n += e.slot.filter((s) => ids.some((id: string) => s.visual.endsWith(`.${id}`))).length;
    return n;
  };

  test("dusk figures go idle more often than unweighted, day is untouched", () => {
    expect(posedFigures("dusk", lazy)).toBeLessThan(posedFigures("dusk", content));
    for (let day = 1; day <= 12; day++)
      expect(json(sceneWith(day, 12, "day", lazy))).toBe(json(sceneWith(day, 12, "day")));
  });

  test("pose weights read against idle's 1: every pose at 1000 leaves fewer figures idle", () => {
    const busy = {
      ...content,
      inhabitantsConfig: () => ({
        ...content.inhabitantsConfig(),
        byBand: { dusk: { poses: Object.fromEntries(ids.map((id: string) => [id, 1000])) } },
      }),
    } as unknown as Content;
    expect(posedFigures("dusk", busy)).toBeGreaterThan(posedFigures("dusk", content));
  });
});

describe("byBand in the schemas", () => {
  const errs = (kind: string, data: unknown) => validateContent(kind, data);
  const smith = () => read("content/village/actors/smith.json");
  const trade = () => read("content/village/behaviours/trade.json");
  const inhabitants = () => read("content/village/placements/inhabitants.json");
  const hen = () => read("__tests__/fixtures/engine/content/life/hen.json");
  const [first, second] = smith().places as string[];

  test("a file with byBand weights is valid, for each of the four kinds", () => {
    const band = { dawn: {}, night: {} };
    expect([
      errs("actor", {
        ...smith(),
        byBand: { ...band, dusk: { places: { [second as string]: 2.5 } } },
      }),
      errs("trade", { ...trade(), byBand: { ...band, dusk: { movers: 2 } } }),
      errs("placements", {
        ...inhabitants(),
        byBand: { ...band, dusk: { groups: { "place:square": 3 }, poses: { basket: 2 } } },
      }),
      errs("life", { ...hen(), byBand: { ...band, dusk: { poses: { peck: 2 }, movers: 1 } } }),
    ]).toEqual([[], [], [], []]);
  });

  test("an unknown band key is reported at the byBand block, naming the key", () => {
    const e = errs("trade", { ...trade(), byBand: { evening: { movers: 1 } } });
    expect(e.map((x) => x.path)).toEqual(["trade.byBand"]);
    expect(e[0]?.expected).toMatch(/evening/);
  });

  test("a zero or negative weight is reported at its own path", () => {
    expect(
      errs("actor", { ...smith(), byBand: { dusk: { places: { [first as string]: 0 } } } }).map(
        (x) => x.path,
      ),
    ).toEqual([`actor.byBand.dusk.places.${first}`]);
    expect(
      errs("life", { ...hen(), byBand: { night: { poses: { peck: -1 } } } }).map((x) => x.path),
    ).toEqual(["life.byBand.night.poses.peck"]);
  });

  test("an actor weight on a place it does not have is an error naming the ref", () => {
    const e = errs("actor", { ...smith(), byBand: { dusk: { places: { "place:nowhere": 2 } } } });
    expect(e).toHaveLength(1);
    expect(e[0]?.path).toBe("actor.byBand.dusk.places");
    expect(e[0]?.expected).toMatch(/place:nowhere/);
  });

  test("trade movers over maxMovers or below 0 are reported at the movers path", () => {
    const over = errs("trade", { ...trade(), byBand: { dusk: { movers: trade().maxMovers + 1 } } });
    expect(over.map((x) => x.path)).toEqual(["trade.byBand.dusk.movers"]);
    expect(over[0]?.expected).toMatch(/maxMovers/);
    expect(
      errs("trade", { ...trade(), byBand: { dusk: { movers: -1 } } }).map((x) => x.path),
    ).toEqual(["trade.byBand.dusk.movers"]);
  });

  test("life movers over perWave.max, and a pose it does not have, are reported", () => {
    const h = hen();
    const over = errs("life", { ...h, byBand: { dusk: { movers: h.perWave.max + 1 } } });
    expect(over.map((x) => x.path)).toEqual(["life.byBand.dusk.movers"]);
    expect(over[0]?.expected).toMatch(/perWave/);
    const unknown = errs("life", { ...h, byBand: { dusk: { poses: { dance: 2 } } } });
    expect(unknown.map((x) => x.path)).toEqual(["life.byBand.dusk.poses"]);
    expect(unknown[0]?.expected).toMatch(/dance/);
  });

  test("inhabitants weights on a group or pose it does not have are reported", () => {
    const g = errs("placements", {
      ...inhabitants(),
      byBand: { dusk: { groups: { "place:nowhere": 2 } } },
    });
    expect(g.map((x) => x.path)).toEqual(["placements.byBand.dusk.groups"]);
    expect(g[0]?.expected).toMatch(/place:nowhere/);
    const p = errs("placements", { ...inhabitants(), byBand: { dusk: { poses: { dance: 2 } } } });
    expect(p.map((x) => x.path)).toEqual(["placements.byBand.dusk.poses"]);
    expect(p[0]?.expected).toMatch(/dance/);
  });
});

describe("byBand weights shared places, life poses and movers, and inhabitant groups", () => {
  const N = 60;
  const inputsOf = (band: DayBand, c: Content) =>
    Array.from({ length: N }, (_, i) => waveTrial(i, band, c));
  const SQUARE = "place:square";

  // the smith is weighted to the square, a shared place: "at the forge in the morning, on the square at dusk"
  const squared = {
    ...content,
    actorsConfig: () => ({
      ...actors,
      smith: { ...actors.smith, byBand: { dusk: { places: { [SQUARE]: 1000 } } } },
    }),
  } as unknown as Content;
  const smithsOnSquare = (inputs: WaveInput[]) =>
    inputs.reduce((n, input) => {
      const plan = planWave(input);
      const cells = placeCells(content, input.villageLevel, standingOf(input.scene), SQUARE);
      return (
        n +
        plan.actors.filter((a) => {
          const end = plan.ends[a.id];
          return a.configId === "smith" && end && cells.some((c) => cellKey(c) === cellKey(end));
        }).length
      );
    }, 0);

  test("a trader weighted to a shared place ends on it at dusk, and not by day", () => {
    const base = smithsOnSquare(inputsOf("dusk", content));
    expect(smithsOnSquare(inputsOf("dusk", squared))).toBeGreaterThan(base);
    expect(plansOf("day", N, squared).map(json)).toEqual(plansOf("day", N).map(json));
  });

  test("a trader that lowers its own places does not promote the shared places its band leaves unnamed", () => {
    const lowered = {
      ...content,
      actorsConfig: () => ({
        ...actors,
        smith: {
          ...actors.smith,
          byBand: {
            dusk: {
              places: Object.fromEntries((actors.smith?.places ?? []).map((p) => [p, 0.5])),
            },
          },
        },
      }),
    } as unknown as Content;
    expect(smithsOnSquare(inputsOf("dusk", lowered))).toBe(
      smithsOnSquare(inputsOf("dusk", content)),
    );
  });

  test("an actor's byBand may weight a shared place of trade.json, and still nothing else", () => {
    const shared = read("content/village/behaviours/trade.json").sharedPlaces as string[];
    expect(shared).toContain(SQUARE);
    const smith = read("content/village/actors/smith.json");
    expect(smith.places).not.toContain(SQUARE);
    expect(
      validateContent("actor", { ...smith, byBand: { dusk: { places: { [SQUARE]: 1000 } } } }),
    ).toEqual([]);
    const e = validateContent("actor", {
      ...smith,
      byBand: { dusk: { places: { "place:nowhere": 2 } } },
    });
    expect(e.map((x) => x.path)).toEqual(["actor.byBand.dusk.places"]);
    expect(e[0]?.expected).toMatch(/place:nowhere/);
  });

  // life: the cat at dusk washes more and walks less. It was the hen until a4ace0d8d hid the hens (light night, no
  // painted sheet, so placeSpots never spawns them); the cat is the animal with art the other suites moved to.
  type Life = ReturnType<Content["lifeConfig"]>;
  const lifeOf = (band: object): Content =>
    ({
      ...content,
      lifeConfig: () => {
        const l = content.lifeConfig() as unknown as Record<string, object>;
        return { ...l, cat: { ...l.cat, byBand: band } } as unknown as Life;
      },
    }) as unknown as Content;
  const cats = (plans: WavePlan[]) =>
    plans.flatMap((p) => p.actors.filter((a) => a.configId === "cat"));
  const washShare = (plans: WavePlan[]) => {
    const steps = cats(plans).flatMap((a) => a.steps);
    return steps.filter((s) => s.pose === "wash").length / steps.length;
  };
  // any ground animal that walks: the cat alone may sit through 60 dusks
  const walking = (p: WavePlan) =>
    p.actors.filter((a) => a.kind === "animal" && a.steps.some((s) => s.walk)).length;
  const heavy = lifeOf({ dusk: { poses: { wash: 1000 }, movers: 1 } });
  // every life entry with zero movers at dusk
  const asleep = {
    ...content,
    lifeConfig: () =>
      Object.fromEntries(
        Object.entries(content.lifeConfig() as unknown as Record<string, object>).map(([k, v]) => [
          k,
          { ...v, byBand: { dusk: { movers: 0 } } },
        ]),
      ) as unknown as Life,
  } as unknown as Content;

  test("life at dusk takes the heavy pose more, and is unchanged by day", () => {
    const [plain, weighted] = [plansOf("dusk", N), plansOf("dusk", N, heavy)];
    expect(cats(plain).length).toBeGreaterThan(0);
    expect(washShare(weighted)).toBeGreaterThan(washShare(plain));
    expect(plansOf("day", N, heavy).map(json)).toEqual(plansOf("day", N).map(json));
  });

  test("a life band with zero movers has no walking animals, and day is unchanged", () => {
    const sleeping = plansOf("dusk", N, asleep);
    expect(cats(sleeping).length).toBeGreaterThan(0);
    expect(sleeping.map(walking)).toEqual(sleeping.map(() => 0));
    expect(plansOf("dusk", N).some((p) => walking(p) > 0)).toBe(true);
    expect(plansOf("day", N, asleep).map(json)).toEqual(plansOf("day", N).map(json));
  });

  test("trade with zero movers in a band has no trade walkers, and day is unchanged", () => {
    const none = {
      ...content,
      tradeConfig: () => ({ ...content.tradeConfig(), byBand: { dusk: { movers: 0 } } }),
    } as unknown as Content;
    expect(plansOf("dusk", N, none).map((p) => p.walkers)).toEqual(
      plansOf("dusk", N, none).map(() => []),
    );
    expect(plansOf("dusk", N).some((p) => p.walkers.length > 0)).toBe(true);
    expect(plansOf("day", N, none).map(json)).toEqual(plansOf("day", N).map(json));
  });

  test("the trade and life schemas accept zero movers", () => {
    const hen = read("__tests__/fixtures/engine/content/life/hen.json");
    expect(
      validateContent("trade", {
        ...read("content/village/behaviours/trade.json"),
        byBand: { night: { movers: 0 } },
      }),
    ).toEqual([]);
    expect(validateContent("life", { ...hen, byBand: { night: { movers: 0 } } })).toEqual([]);
  });

  // inhabitants: group weights are proportions, not an order
  // figures standing on a standing building's cells, the anyBuilding group
  const GROUP = "anyBuilding";
  const grouped = (w: number) =>
    ({
      ...content,
      inhabitantsConfig: () => ({
        ...content.inhabitantsConfig(),
        byBand: { dusk: { groups: { [GROUP]: w } } },
      }),
    }) as unknown as Content;
  const onBuildings = (band: DayBand, c: Content) => {
    let n = 0;
    for (let day = 1; day <= 40; day++) {
      const scene = sceneWith(day, 12, band, c);
      const cells = new Set(
        standingOf(scene)
          .flatMap((id) => placeCells(content, 12, standingOf(scene), `building:${id}`))
          .map(cellKey),
      );
      n += scene.layers.objects.filter(
        (e) => e.kind === "inhabitant" && cells.has(cellKey(e.footprint.corner)),
      ).length;
    }
    return n;
  };

  test("a group weight of 1000 puts more figures there than 1.01, which puts more than none, and day is unchanged", () => {
    const [none, near, far] = [
      onBuildings("dusk", content),
      onBuildings("dusk", grouped(1.01)),
      onBuildings("dusk", grouped(1000)),
    ];
    expect(far).toBeGreaterThan(near);
    expect(near).toBeGreaterThan(none);
    expect(far).toBeGreaterThan(none);
    for (let day = 1; day <= 10; day++)
      expect(json(sceneWith(day, 12, "day", grouped(1000)))).toBe(json(sceneWith(day, 12, "day")));
  });
});

describe("equal weights behave as today, whatever their value (poses: weights of 1)", () => {
  const all = (ids: readonly string[], w: number) => Object.fromEntries(ids.map((k) => [k, w]));
  const posed = (g: number, p: number) =>
    ({
      ...content,
      inhabitantsConfig: () => {
        const c = content.inhabitantsConfig();
        const poses = all(
          c.poses.map((x: { id: string }) => x.id),
          p,
        );
        return { ...c, byBand: { dusk: { groups: all(c.groups, g), poses } } };
      },
    }) as unknown as Content;
  test.each([1, 2, 0.5, 3, 1.1])(
    "inhabitant group weights all %p, pose weights all 1, give byte-identical scenes at dusk",
    (w) => {
      const even = posed(w, 1);
      for (let day = 1; day <= 20; day++)
        expect(json(sceneWith(day, 12, "dusk", even))).toBe(json(sceneWith(day, 12, "dusk")));
    },
  );

  test.each([1, 2, 0.5, 3, 1.1])(
    "trade place weights (own and shared) and life pose weights all %p give byte-identical plans at dusk",
    (w) => {
      const shared = content.tradeConfig().sharedPlaces as readonly string[];
      const lives = content.lifeConfig() as unknown as Record<
        string,
        { poses: { id: string }[]; [k: string]: unknown }
      >;
      const even = {
        ...content,
        actorsConfig: () =>
          Object.fromEntries(
            Object.entries(actors).map(([id, a]) => [
              id,
              { ...a, byBand: { dusk: { places: all([...a.places, ...shared], w) } } },
            ]),
          ),
        lifeConfig: () =>
          Object.fromEntries(
            Object.entries(lives).map(([id, c]) => [
              id,
              {
                ...c,
                byBand: {
                  dusk: {
                    poses: all(
                      c.poses.map((p) => p.id),
                      w,
                    ),
                  },
                },
              },
            ]),
          ),
      } as unknown as Content;
      const N = 60;
      expect(plansOf("dusk", N, even).map(json)).toEqual(plansOf("dusk", N).map(json));
    },
  );
});

describe("the CLI takes a band", () => {
  test("scene and wave take --band dawn|day|dusk|night, refuse any other, and today's content ignores it", () => {
    const sceneJson = (band: string) => runScene(["--json", "--level", "6", "--band", band]);
    expect(sceneJson("dusk")).toEqual(sceneJson("day"));
    expect(sceneJson("dusk").code).toBe(0);
    expect(sceneJson("noon").code).not.toBe(0);
    expect(runScene(["--json", "--light", "night", "--band", "dusk"]).code).not.toBe(0);
    expect(runScene(["--json", "--light", "day", "--band", "night"]).code).not.toBe(0);
    expect(runScene(["--json", "--light", "night", "--band", "night"]).code).toBe(0);
    // --band night alone gives the night light, never the night band under day light
    expect(runScene(["--json", "--band", "night"])).toEqual(
      runScene(["--json", "--light", "night"]),
    );
    expect(json(sceneJson("noon"))).toMatch(/dawn \| day \| dusk \| night/);
    const wave = (band: string) => runWave(["--json", "--band", band]);
    expect(wave("dawn")).toEqual(wave("day"));
    expect(wave("dawn").code).toBe(0);
    expect(wave("noon").code).not.toBe(0);
  });

  test("the scene's band reaches its input: villageInput takes it, and defaults to the light's", () => {
    expect(villageInput(6, "day", null, "standard", 1, "dusk").band).toBe("dusk");
    expect(villageInput(6, "night", null, "standard", 1).band).toBe("night");
    expect(villageInput(6, "day", null, "standard", 1).band).toBe("day");
  });
});
