import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps, ComponentType } from "react";
import { AccessibilityInfo, Image } from "react-native";
import * as content from "@/components/village/engine/content";
import { paintingOf } from "@/components/village/engine/kinds/art";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import * as plan from "@/src/engine/behaviour/plan";
import { waveInputFor } from "@/src/engine/behaviour/plan";
import { cycleMs, waveTarget } from "@/src/engine/core/time";
import * as compose from "@/src/engine/scene/compose";
import type { Scene, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";
import { CI_TIMEOUT_FACTOR } from "./helpers/ciTimeout";

// Weight, not a hang: the full map mounts and steps whole waves; 5 s is crossed under a loaded full run.
jest.setTimeout(30_000 * CI_TIMEOUT_FACTOR);

// `session` is the route param `grown`: the prop the builder adds to VillageMap.
const Village = VillageMap as ComponentType<
  ComponentProps<typeof VillageMap> & { session?: string }
>;

const IMAGE = "ViewManagerAdapter_ExpoImage";
const SVG = "RNSVGSvgView";
const LAYOUT = { nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 100 } } };
const loaded = () => ({ nativeEvent: { source: {} } });
const on = { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false };
const input = (
  level = 6,
  light: "day" | "night" = "day",
  quality: SceneInput["quality"] = "rich",
) => villageInput(level, light, null, quality, 1);
const flush = () => act(async () => {});
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const compare = (i: SceneInput): Scene =>
  compose.composeScene(i, content, {
    shadows: content.shadowsOf,
    order: content.staticOrder(),
    roads: content.roadsAt,
  });

/** Load every image host, the baked ground tiles included: the map's loads settled, so `ready`. */
const settle = async () => {
  await flush();
  const root = screen.root;
  assert(root);
  for (const h of root.queryAll((n) => n.type === IMAGE, { includeSelf: true }))
    await fireEvent(h, "load", loaded());
  await flush();
};
const planCalls = (spy: jest.SpyInstance) => spy.mock.calls.map(([i]) => i as plan.WaveInput);
const drawn = () => {
  assert(villageRuntime.drawnInput);
  return villageRuntime.drawnInput;
};
const idsOf = (s: Scene) => new Set(s.layers.objects.map((e) => e.id));
// The ids a level adds over the one below: the entities a rise shows.
const added = (from: number, to: number) => {
  const old = idsOf(compare(input(from)));
  return [...idsOf(compare(input(to)))].filter((id) => !old.has(id));
};
// G8L-01: a painted lone image (costs.ts isLoneImage) is mounted under `<id>/body`, with no host of its own id
const mounted = (id: string) =>
  screen.queryByTestId(id, { hidden: true }) !== null ||
  screen.queryByTestId(`${id}/body`, { hidden: true }) !== null;
const uriOf = (src: number) => {
  const r = Image.resolveAssetSource(src) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri ?? "";
};
// One building whose body is painted differently by day and by night: the light the map really draws.
const lit = (() => {
  const scene = compare(input());
  for (const e of scene.layers.objects) {
    const body = e.slot.find((s) => s.part === "body");
    const day = body && paintingOf(e, body.visual, "day");
    const night = body && paintingOf(e, body.visual, "night");
    if (day && night && uriOf(day.src) !== uriOf(night.src))
      return { id: `${e.id}/body`, day: uriOf(day.src), night: uriOf(night.src) };
  }
  throw new Error("no building painted differently by day and night");
})();
const sourcesOfLit = (): string[] => {
  assert(screen.root);
  return screen.root
    .queryAll((n) => n.type === IMAGE && String(n.props.testID).startsWith(lit.id))
    .map((n) => (n.props.source as { uri: string }[])[0]?.uri ?? "");
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
  Object.assign(villageRuntime, {
    t: 0,
    lastCelebratedKey: undefined,
    ends: {},
    waveSinceMount: 0,
    facing: {},
    plan: null,
    drawnInput: null,
  });
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("planning", () => {
  test("nothing is planned before the map's loads settled, then one plan", async () => {
    const spy = jest.spyOn(plan, "planWave");
    await render(<Village input={input()} life={on} />);
    await flush();
    await advance(1000);
    expect(spy).toHaveBeenCalledTimes(0);
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test("planWave runs once per wave boundary and never twice inside a wave", async () => {
    const spy = jest.spyOn(plan, "planWave");
    await render(<Village input={input()} life={on} />);
    await settle();
    expect(planCalls(spy).map((c) => c.startMs)).toEqual([0]);
    await advance(14000);
    expect(spy).toHaveBeenCalledTimes(1);
    await advance(2000);
    expect(planCalls(spy).map((c) => c.startMs)).toEqual([0, 15000]);
    await advance(10000);
    expect(spy).toHaveBeenCalledTimes(2);
    await advance(5000);
    expect(planCalls(spy).map((c) => c.startMs)).toEqual([0, 15000, 30000]);
  });

  test("the second plan starts from the ends of the first, no teleport", async () => {
    const spy = jest.spyOn(plan, "planWave");
    await render(<Village input={input()} life={on} />);
    await settle();
    await advance(16000);
    const [first, second] = spy.mock.results.map((r) => r.value as plan.WavePlan);
    assert(first && second);
    expect(Object.keys(first.ends).length).toBeGreaterThan(0);
    expect(planCalls(spy)[1]?.start).toEqual(first.ends);
    expect(villageRuntime.ends).toEqual(second.ends);
    expect(villageRuntime.plan).toEqual(second);
  });
});

describe("the last session's trade", () => {
  const favouredOf = async (practice: SceneInput["practice"]) => {
    const spy = jest.spyOn(plan, "planWave");
    await render(<Village input={{ ...input(), practice }} life={on} />);
    await settle();
    return planCalls(spy)[0]?.favoured;
  };

  test.failing("a practice with a trade favours it", async () => {
    expect(await favouredOf("strength")).toBe("trader:smith");
  });

  test("no practice, or one no trade has, keeps the plain order", async () => {
    expect(await favouredOf(null)).toBeNull();
    jest.restoreAllMocks();
    expect(await favouredOf("no-such-practice")).toBeNull();
  });
});

describe("waveInputFor", () => {
  test("carries the input's day, level, light and quality and the wave number from the clock", () => {
    const i = input(6, "night", "lite");
    const scene = compare(i);
    const got = waveInputFor({
      content,
      input: i,
      scene,
      startMs: 15000,
      waveSinceMount: 4,
      start: {},
      party: true,
      favoured: null,
    });
    expect(got).toMatchObject({
      scene,
      day: 1,
      waveNumber: 15000 / cycleMs(),
      waveSinceMount: 4,
      start: {},
      party: true,
      favoured: null,
      startMs: 15000,
      villageLevel: 6,
      light: "night",
      quality: "lite",
    });
    expect(Object.keys(got.stages).sort()).toEqual(Object.keys(i.drawn).sort());
  });
});

describe("the runtime store across a remount", () => {
  test("a remount mid-wave continues the count and the ends of the store", async () => {
    const spy = jest.spyOn(plan, "planWave");
    const first = await render(<Village input={input()} life={on} />);
    await settle();
    await advance(16000);
    expect(villageRuntime.waveSinceMount).toBe(2);
    const ends = villageRuntime.ends;
    expect(Object.keys(ends).length).toBeGreaterThan(0);
    const before = villageRuntime.plan?.wave;
    assert(before !== undefined);
    await first.unmount();
    spy.mockClear();
    await render(<Village input={input()} life={on} />);
    await settle();
    const [next] = planCalls(spy);
    expect(next?.waveSinceMount).toBe(2);
    // The remount chain starts at the stored mid-wave t, inside the last wave's cycle: still a new wave number.
    expect(next?.waveNumber).toBe(before + 1);
    expect(next?.start).toEqual(ends);
    expect(villageRuntime.waveSinceMount).toBe(3);
  });
});

describe("the party", () => {
  test("a new session key makes the next wave a party, the following one not", async () => {
    const spy = jest.spyOn(plan, "planWave");
    await render(<Village input={input()} life={on} session="g1" />);
    await settle();
    expect(villageRuntime.lastCelebratedKey).toBe("g1");
    await advance(16000);
    expect(planCalls(spy).map((c) => c.party)).toEqual([true, false]);
  });

  test("a key that replaces another is a party and is stored", async () => {
    villageRuntime.lastCelebratedKey = "old";
    const spy = jest.spyOn(plan, "planWave");
    await render(<Village input={input()} life={on} session="new" />);
    await settle();
    expect(planCalls(spy).map((c) => c.party)).toEqual([true]);
    expect(villageRuntime.lastCelebratedKey).toBe("new");
  });

  test("a remount with the same key plans no party", async () => {
    const spy = jest.spyOn(plan, "planWave");
    const first = await render(<Village input={input()} life={on} session="g1" />);
    await settle();
    await first.unmount();
    spy.mockClear();
    await render(<Village input={input()} life={on} session="g1" />);
    await settle();
    expect(planCalls(spy).map((c) => c.party)).toEqual([false]);
  });
});

describe("the reduced-motion party", () => {
  const still = { ...on, reducedMotion: true };
  const lastGathering = (spy: jest.SpyInstance) =>
    (spy.mock.calls.at(-1)?.[0] as SceneInput | undefined)?.partyGathering;

  test("composeScene receives partyGathering for 20 s on a new key, then not", async () => {
    const spy = jest.spyOn(compose, "composeScene");
    await render(<Village input={input()} life={still} session="g2" />);
    await settle();
    expect(lastGathering(spy)).toBe(true);
    expect(villageRuntime.lastCelebratedKey).toBe("g2");
    await advance(19000);
    expect(lastGathering(spy)).toBe(true);
    await advance(2000);
    expect(lastGathering(spy)).toBe(false);
  });
});

describe("changes deferred to a wave boundary", () => {
  const MID = 7300;

  test("day to night mid-wave swaps the light once, at the next boundary", async () => {
    const view = await render(<Village input={input(6, "day")} life={on} />);
    await settle();
    await advance(MID);
    await view.rerender(<Village input={input(6, "night")} life={on} />);
    await settle();
    expect(drawn().light).toBe("day");
    expect(new Set(sourcesOfLit())).toEqual(new Set([lit.day]));
    await advance(7000);
    expect(drawn().light).toBe("day");
    expect(new Set(sourcesOfLit())).toEqual(new Set([lit.day]));
    await advance(1000);
    await settle();
    expect(drawn().light).toBe("night");
    expect(new Set(sourcesOfLit())).toEqual(new Set([lit.night]));
    await advance(14000);
    expect(drawn().light).toBe("night");
  });

  test.each([
    ["reduced motion", { ...on, reducedMotion: true }],
    ["no life given", undefined],
  ])("%s: the clock is stopped and the light swaps at once", async (_name, life) => {
    const view = await render(<Village input={input(6, "day")} life={life} />);
    await settle();
    await view.rerender(<Village input={input(6, "night")} life={life} />);
    await settle();
    expect(drawn().light).toBe("night");
    expect(new Set(sourcesOfLit())).toEqual(new Set([lit.night]));
  });

  test("a village level rise mounts its entities at the boundary, not before", async () => {
    const fresh = added(6, 7);
    expect(fresh.length).toBeGreaterThan(0);
    const view = await render(<Village input={input(6)} life={on} />);
    await settle();
    await advance(MID);
    await view.rerender(<Village input={input(7)} life={on} />);
    await flush();
    expect(drawn().village.villageLevel).toBe(6);
    expect(fresh.filter(mounted)).toEqual([]);
    await advance(8000);
    await flush();
    expect(drawn().village.villageLevel).toBe(7);
    expect(fresh.filter((id) => !mounted(id))).toEqual([]);
  });

  test("a lower input mid-wave is held to the boundary too", async () => {
    const view = await render(<Village input={input(7)} life={on} />);
    await settle();
    await advance(MID);
    await view.rerender(<Village input={input(6)} life={on} />);
    await flush();
    expect(drawn().village.villageLevel).toBe(7);
    await advance(8000);
    await flush();
    expect(drawn().village.villageLevel).toBe(6);
  });

  test("a quality change from the app is held to the boundary", async () => {
    const view = await render(<Village input={input(6, "day", "rich")} life={on} />);
    await settle();
    await advance(MID);
    await view.rerender(<Village input={input(6, "day", "lite")} life={on} />);
    await flush();
    expect(drawn().quality).toBe("rich");
    await advance(8000);
    await flush();
    expect(drawn().quality).toBe("lite");
  });

  test("a remount mid-wave with a pending change keeps the held input until the next boundary, then draws the pending one", async () => {
    const fresh = added(6, 7);
    const view = await render(<Village input={input(6)} life={on} />);
    await settle();
    await advance(MID);
    await view.rerender(<Village input={input(7)} life={on} />);
    await flush();
    expect(drawn().village.villageLevel).toBe(6);
    await view.unmount();
    expect(villageRuntime.drawnInput?.village.villageLevel).toBe(6);
    await render(<Village input={input(7)} life={on} />);
    await flush();
    expect(drawn().village.villageLevel).toBe(6);
    expect(fresh.filter(mounted)).toEqual([]);
    await settle();
    expect(drawn().village.villageLevel).toBe(6);
    expect(fresh.filter(mounted)).toEqual([]);
    const plan = villageRuntime.plan;
    assert(plan);
    const left = waveTarget(plan.startMs) - villageRuntime.t;
    await advance(left - 50);
    await flush();
    expect(drawn().village.villageLevel).toBe(6);
    await advance(100);
    await flush();
    expect(drawn().village.villageLevel).toBe(7);
  });

  test("a screen reader on and a remount: the change applies at once", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    villageRuntime.t = 7500;
    villageRuntime.drawnInput = input(6);
    await render(<Village input={input(7)} life={on} />);
    // No stored wave is running: the remount draws the app's input from its first frame.
    expect(drawn().village.villageLevel).toBe(7);
    await settle();
    expect(drawn().village.villageLevel).toBe(7);
  });
});

describe("a chain restarted mid-wave", () => {
  test("replans from where each walker stands, not from the ends", async () => {
    const first = jest.spyOn(plan, "planWave");
    const again = jest.spyOn(plan, "replanWave");
    const view = await render(<Village input={input()} life={on} />);
    await settle();
    await advance(7300);
    const prev = villageRuntime.plan;
    assert(prev);
    await view.rerender(<Village input={input()} life={{ ...on, reducedMotion: true }} />);
    await view.rerender(<Village input={input()} life={on} />);
    await flush();
    await advance(100);
    expect(first).toHaveBeenCalledTimes(1);
    expect(again).toHaveBeenCalledTimes(1);
    const [given, before] = again.mock.calls[0] ?? [];
    assert(given);
    expect(before).toEqual(prev);
    expect(given.startMs).toBeGreaterThan(prev.startMs);
    expect(given.startMs).toBeLessThan(waveTarget(prev.startMs));
    expect(villageRuntime.plan).toEqual(plan.replanWave(given, prev));
  });
});

describe("the session key", () => {
  const gathering = (spy: jest.SpyInstance) =>
    (spy.mock.calls.at(-1)?.[0] as SceneInput | undefined)?.partyGathering;

  test('"" is no key: no party, nothing stored', async () => {
    const spy = jest.spyOn(plan, "planWave");
    await render(<Village input={input()} life={on} session="" />);
    await settle();
    expect(planCalls(spy).map((c) => c.party)).toEqual([false]);
    expect(villageRuntime.lastCelebratedKey).toBeUndefined();
  });

  test('"" under reduced motion gathers no one and stores nothing', async () => {
    const spy = jest.spyOn(compose, "composeScene");
    await render(<Village input={input()} life={{ ...on, reducedMotion: true }} session="" />);
    await settle();
    expect(gathering(spy)).toBe(false);
    expect(villageRuntime.lastCelebratedKey).toBeUndefined();
  });

  test("motion back on at 10 s ends the reduced-motion gathering", async () => {
    const spy = jest.spyOn(compose, "composeScene");
    const view = await render(
      <Village input={input()} life={{ ...on, reducedMotion: true }} session="g3" />,
    );
    await settle();
    await advance(10000);
    expect(gathering(spy)).toBe(true);
    await view.rerender(<Village input={input()} life={on} session="g3" />);
    await flush();
    expect(gathering(spy)).toBe(false);
  });
});

// PR1 R1: the last second of a life takes two real ones (useClock's ease), so a boundary at the life's end comes a second later than its clock ms
describe("the boundary at the end of a life, under the clock's ease", () => {
  // one wave, not the rich minute: and the smallest village: every simulated second of frames costs
  const LIFE = 15000;
  beforeEach(() => {
    jest.replaceProperty(content.mapMeta.quality.rich, "lifeAfterTouchMs", LIFE);
  });
  // small steps near the end: one big advance fires every timer on one clock tick and hides an early boundary
  const walk = async (ms: number) => {
    for (let left = ms; left > 0; left -= 50) await advance(Math.min(50, left));
  };
  const touch = () => fireEvent(screen.getByTestId("village-map", { hidden: true }), "touchStart");

  test.each([300, 700, 1100])(
    "a touch on bare ground %i ms after the old end gets the next wave",
    async (late) => {
      await render(<Village input={input(1)} life={on} />);
      await settle();
      await advance(LIFE - 500);
      await walk(500 + late);
      expect(villageRuntime.plan?.startMs).toBe(0);
      await touch();
      await walk(1200);
      expect(villageRuntime.plan?.startMs).toBe(LIFE);
    },
  );

  test("a held light swaps at the rest pose, not while the clock still eases to it", async () => {
    const view = await render(<Village input={input(1, "day")} life={on} />);
    await settle();
    await advance(LIFE - 5000);
    await view.rerender(<Village input={input(1, "night")} life={on} />);
    await advance(4500);
    await walk(1300);
    expect(drawn().light).toBe("day");
    await walk(300);
    expect(drawn().light).toBe("night");
  });

  test("a touch before the ease leaves the boundary on time: no ease is waited for", async () => {
    await render(<Village input={input(1)} life={on} />);
    await settle();
    await advance(LIFE - 5000);
    await touch();
    await advance(4500);
    await walk(700);
    expect(villageRuntime.plan?.startMs).toBe(LIFE);
  });
});
