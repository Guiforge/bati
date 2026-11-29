// G6-25: walkers and animals drawn from the WavePlan. The map runs under the dev bridge (the clock moves by hand, exactly
// what advanceTime says), which is the path that gives a real plan in jest; the life-clock path is used where the test
// is about timers (a re-render only at a segment change).
import "./helpers/gestureRuntime";

import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { type ComponentType, useLayoutEffect } from "react";
import { AccessibilityInfo, Image, StyleSheet, View } from "react-native";
import { makeMutable, type SharedValue } from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import { PlanActor } from "@/components/village/engine/kinds/Actor";
import { Objects } from "@/components/village/engine/layers/Objects";
import { faceActor, villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { gestureOf, gestureY } from "@/src/engine/behaviour/gestures";
import { pointAt, type WaveActor, type WavePlan } from "@/src/engine/behaviour/plan";
import { cycleMs, waveTarget } from "@/src/engine/core/time";
import { figureScale } from "@/src/engine/scene/art";
import { entityId } from "@/src/engine/scene/ids";
import { artPose } from "@/src/engine/scene/poses";
import type { Scene } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

// Wraps the real layer: records the props it is given and counts the commits under it.
const mockSeen: { props: unknown[]; commits: number } = { props: [], commits: 0 };
jest.mock("@/components/village/engine/layers/Objects", () => {
  const actual = jest.requireActual("@/components/village/engine/layers/Objects");
  const { Profiler: Prof } = jest.requireActual("react");
  const { jsx } = jest.requireActual("react/jsx-runtime");
  return {
    ...actual,
    Objects: (props: unknown) => {
      mockSeen.props.push(props);
      return jsx(Prof, {
        id: "objects",
        onRender: () => {
          mockSeen.commits += 1;
        },
        children: jsx(actual.Objects, props as object),
      });
    },
  };
});

// Production content: art is swapped for index.app's (no blockout) while mockApp.on.
const mockApp = { on: false };
// G8L-19c: these rules hold for walkers; the shipped content walks nobody, so the map runs on the walking content
jest.mock("@/components/village/engine/content", () => {
  const actual = require("./helpers/walkingContent").walkingContent(
    jest.requireActual("@/components/village/engine/content"),
  );
  const app = jest.requireActual("@/content/village/generated/index.app");
  // The shipped villagers wear one painting for all their sheets (walk, walkBack, idle), so a sheet swap has nothing to
  // swap: each role's walkBack takes the next role's painting here, which is what the mechanism is tested on.
  type MockArt = { actorSheets: Record<string, Record<string, { day: unknown; night: unknown }>> };
  const swapped = new WeakMap<object, MockArt>();
  const distinct = (art: MockArt): MockArt => {
    const known = swapped.get(art);
    if (known) return known;
    const roles = Object.keys(art.actorSheets);
    const actorSheets = Object.fromEntries(
      roles.map((role, i) => {
        const sheets = art.actorSheets[role] ?? {};
        const other = art.actorSheets[roles[(i + 1) % roles.length] ?? role]?.idle;
        return [
          role,
          sheets.walkBack && other
            ? { ...sheets, walkBack: { ...sheets.walkBack, day: other.day, night: other.night } }
            : sheets,
        ];
      }),
    );
    const out = { ...art, actorSheets };
    swapped.set(art, out);
    return out;
  };
  return Object.defineProperty({ ...actual }, "art", {
    enumerable: true,
    get: () => distinct(mockApp.on ? app.art : actual.art),
  });
});

type LayerProps = { plan?: WavePlan | null; t?: SharedValue<number> };
const Layer = Objects as unknown as ComponentType<
  LayerProps & { scene: Scene; light: "day" | "night" }
>;
const lastProps = () => {
  const p = mockSeen.props.at(-1) as LayerProps | undefined;
  assert(p);
  return p;
};

const IMAGE = "ViewManagerAdapter_ExpoImage";
const SVG = "RNSVGSvgView";
const on = { focused: true, reducedMotion: false, fige: false, e2e: false };
const LEVEL = 12;
const input = () => villageInput(LEVEL, "day", null, "rich", 1);
const flush = () => act(async () => {});
// A parent's layout effect runs after VillageMap's: it records whether `id` still has a facing then, which a passive clear would leave.
const layoutSeen: boolean[] = [];
// biome-ignore lint/style/useComponentExportOnlyModules: a test file exports nothing
function LayoutProbe({ day, id }: { day: number; id: string }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `day` is the trigger, one record per day change
  useLayoutEffect(() => {
    layoutSeen.push(id in villageRuntime.facing);
  }, [day]);
  return <VillageMap input={{ ...input(), day }} life={on} />;
}

const uriOf = (src: number) => {
  const r = Image.resolveAssetSource(src) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri ?? "";
};
type Sheet = Record<"day" | "night", { src: number }>;
const sheetUri = (role: string, sheet: "walk" | "walkBack" | "idle") => {
  const sheets = content.art.actorSheets as unknown as Record<string, Record<string, Sheet>>;
  const found = sheets[role]?.[sheet];
  assert(found);
  return uriOf(found.day.src);
};

// Lays out the ground and loads every image: the map is ready and plans its first wave.
const settle = async () => {
  await flush();
  const root = screen.root;
  assert(root);
  for (const h of root.queryAll((n) => n.type === IMAGE, { includeSelf: true }))
    await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await flush();
};
const srcOf = (h: { props: Record<string, unknown> } | undefined) =>
  (h?.props.source as { uri: string }[] | undefined)?.[0]?.uri;
const hostOf = (id: string) => screen.queryAllByTestId(id, { hidden: true });
const walking = (a: WaveActor) => a.segments.filter((s) => s.state === "walk");
const drawnIds = (p: WavePlan) => p.actors.filter((a) => a.kind !== "air");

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
  mockSeen.props = [];
  mockSeen.commits = 0;
  mockApp.on = false;
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => {
  uninstallBridge();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// The map under the bridge, past its first wave boundary (the plan of the wave starting at 15000).
async function live() {
  const bridge = installBridge();
  const view = await render(<VillageMap input={input()} life={on} />);
  // before ready: no wave is planned yet
  const beforeFirst = mockSeen.props.map((p) => (p as LayerProps).plan);
  await settle();
  // ready plans the first wave, at clock 0 (village-engine-bridge: the first plan arrives at ready)
  const first = lastProps().plan;
  await act(async () => {
    await bridge.advanceTime(16000);
  });
  const { wave, scene } = bridge.state();
  assert(wave);
  return { bridge, view, wave, scene, beforeFirst, first };
}

describe("the plan reaches the objects layer", () => {
  test("Objects gets null before the first wave, then the plan useWave published and the clock", async () => {
    const { bridge, wave, beforeFirst, first } = await live();
    expect(beforeFirst.length).toBeGreaterThan(0);
    expect(beforeFirst.every((p) => p === null)).toBe(true);
    expect(first?.startMs).toBe(0);
    expect(wave.startMs).toBe(15000);
    expect(lastProps().plan).toEqual(bridge.state().wave);
    expect(lastProps().t?.get()).toBe(16000);
  });
});

describe("hosts of the plan's actors", () => {
  test("each trader and animal actor mounts exactly one host under its id, each air actor mounts exactly one host", async () => {
    const { wave } = await live();
    const ids = (k: (a: WaveActor) => boolean) => wave.actors.filter(k).map((a) => a.id);
    expect(wave.walkers.length).toBeGreaterThan(0);
    for (const id of wave.walkers) expect(hostOf(id)).toHaveLength(1);
    const drawn = ids((a) => a.kind !== "air");
    expect(drawn.map((id) => hostOf(id).length)).toEqual(drawn.map(() => 1));
    expect(ids((a) => a.kind === "animal").length).toBeGreaterThan(0);
    const air = ids((a) => a.kind === "air");
    expect(air.map((id) => hostOf(id).length)).toEqual(air.map(() => 1));
  });

  // SPEC Characters: the 7 trades are the walkers; each trader of the wave draws its shadow for that wave, walking or not.
  test("every trader and every animal of the wave has one shadow host", async () => {
    const { bridge, wave } = await live();
    const traders = (p: WavePlan) =>
      p.actors
        .filter((a) => a.kind === "trader" || a.kind === "animal")
        .map((a) => a.id)
        .sort();
    const shadows = (p: WavePlan) =>
      p.actors
        .filter((a) => hostOf(`${a.id}/shadow`).length > 0)
        .map((a) => a.id)
        .sort();
    expect(shadows(wave)).toEqual(traders(wave));
    expect(wave.actors.some((a) => a.kind === "trader" && !wave.walkers.includes(a.id))).toBe(true);
    for (const id of traders(wave)) expect(hostOf(`${id}/shadow`)).toHaveLength(1);
    await act(async () => {
      await bridge.advanceTime(15000);
    });
    const next = bridge.state().wave;
    assert(next);
    expect(next.startMs).toBe(30000);
    expect(shadows(next)).toEqual(traders(next));
  });

  // R-24: an animal's feet sit on its frame's bottom edge (cat, mice): its shadow must not be clipped with its sheet.
  test("no animal's shadow has a clipping ancestor up to its host; its sheet is clipped by its own wrapper", async () => {
    const { wave } = await live();
    const animals = wave.actors.filter((a) => a.kind === "animal");
    expect(animals.length).toBeGreaterThan(0);
    // up to the actor's own host, included: the map above it clips on purpose
    type Node = ReturnType<typeof hostOf>[number];
    const clipped = (n: Node | null, host: string): boolean =>
      n !== null &&
      (StyleSheet.flatten(n.props.style)?.overflow === "hidden" ||
        (n.props.testID !== host && clipped(n.parent, host)));
    const [shadows, clips] = [
      animals.map((a) => hostOf(`${a.id}/shadow`)[0] ?? null),
      animals.map((a) => hostOf(`${a.id}/clip`)[0] ?? null),
    ];
    expect(shadows.map((n, i) => n !== null && !clipped(n.parent, animals[i]?.id ?? ""))).toEqual(
      animals.map(() => true),
    );
    expect(
      clips.map((n) => n !== null && StyleSheet.flatten(n.props.style)?.overflow === "hidden"),
    ).toEqual(animals.map(() => true));
  });

  // An animal whose sheet content has not shipped (the dragon today) draws no image, as a slot part without art (G5-15 questions item 2).
  test("every animal of the wave with art draws its sheet's painting in its slot, one without draws none", async () => {
    const { wave } = await live();
    const sheets = content.art.animalSheets as Record<string, { day: { src: number } | null }>;
    const animals = wave.actors.filter((a) => a.kind === "animal");
    const painted = animals.filter((a) => sheets[a.configId]?.day);
    expect(painted.length).toBeGreaterThan(0);
    for (const a of animals.filter((x) => !sheets[x.configId]?.day))
      expect(hostOf(`${a.id}/body`)).toHaveLength(0);
    for (const a of painted) {
      const src = sheets[a.configId]?.day?.src;
      assert(src !== undefined);
      const body = hostOf(`${a.id}/body`);
      expect(body).toHaveLength(1);
      expect((body[0]?.props.source as { uri: string }[] | undefined)?.[0]?.uri).toBe(uriOf(src));
    }
  });

  test("an actor present in two waves keeps its host instance, never remounted", async () => {
    const { bridge, wave } = await live();
    const traders = wave.actors.filter((a) => a.kind === "trader").map((a) => a.id);
    const before = traders.map((id) => hostOf(id)[0]?.unstable_fiber?.stateNode);
    expect(before.every((i) => i !== undefined)).toBe(true);
    await act(async () => {
      await bridge.advanceTime(15000);
    });
    const next = bridge.state().wave;
    assert(next);
    expect(next).not.toBe(wave);
    const after = traders.map((id) => hostOf(id)[0]?.unstable_fiber?.stateNode);
    // G8L-33: a resting trader keeps out of a building another figure rests by, so one may not be in the next wave
    const kept = traders.flatMap((id, k) => (next.actors.some((a) => a.id === id) ? [k] : []));
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.map((k) => after[k] === before[k])).toEqual(kept.map(() => true));
  });
});

// One plan from the live map, then the layer alone with a clock this test owns.
async function layerAt(local: number) {
  const { wave, scene, view } = await live();
  await view.unmount();
  const t = makeMutable(wave.startMs + local);
  const at = (l: number) => {
    t.set(wave.startMs + l);
    return render(
      <View testID="layer-objects">
        <Layer scene={scene} light="day" plan={wave} t={t} />
      </View>,
    );
  };
  return { wave, scene, at };
}
const translation = (id: string) => {
  const style = hostOf(id)[0]?.props.jestAnimatedStyle as
    | { value: { transform?: Record<string, number>[] } & Record<string, unknown> }
    | undefined;
  assert(style);
  const flat = Object.assign({}, ...(style.value.transform ?? []));
  return {
    keys: Object.keys(style.value),
    x: flat.translateX as number,
    y: flat.translateY as number,
  };
};

describe("a walker moves by transform from the clock", () => {
  test("its animated style holds only transform and opacity and moves by the pointAt delta inside one segment", async () => {
    const { wave, at } = await layerAt(0);
    const a = wave.actors.find((x) => wave.walkers.includes(x.id) && walking(x).length > 0);
    assert(a);
    const s = walking(a)[0];
    assert(s);
    const [l1, l2] = [s.t0 + 0.2 * s.durationMs, s.t0 + 0.7 * s.durationMs];
    const first = await at(l1);
    const one = translation(a.id);
    await first.unmount();
    await at(l2);
    const two = translation(a.id);
    const [p1, p2] = [pointAt(a, l1), pointAt(a, l2)];
    // transform and opacity only: the opacity is the veil's and the wave's fade (veilAlpha, G8L-36)
    expect(one.keys.sort()).toEqual(["opacity", "transform"]);
    expect(two.keys.sort()).toEqual(["opacity", "transform"]);
    expect(two.x - one.x).toBeCloseTo(p2[0] - p1[0], 4);
    // the host's translateY is the position plus G6-33's walk bob
    const bob = (l: number) => gestureY(gestureOf(content, a.configId), s, l);
    expect(two.y - one.y).toBeCloseTo(p2[1] + bob(l2) - (p1[1] + bob(l1)), 4);
    expect(Math.abs(p2[0] - p1[0]) + Math.abs(p2[1] - p1[1])).toBeGreaterThan(0);
  });
});

describe("the sheet a walker draws", () => {
  const bodies = (id: string) =>
    (
      hostOf(id)[0]?.queryAll(
        (n) => n.type === IMAGE && !String(n.props.testID).endsWith(":old"),
      ) ?? []
    ).map((n) => (n.props.source as { uri: string }[])[0]?.uri);

  test("going away draws walkBack, toward the viewer walk, standing idle", async () => {
    const { wave, at } = await layerAt(0);
    const find = (f: (s: WaveActor["segments"][number]) => boolean) => {
      for (const a of wave.actors) {
        const s = a.kind === "trader" ? a.segments.find(f) : undefined;
        if (s) return { a, s };
      }
      throw new Error("no such segment in the plan");
    };
    const away = find((s) => s.state === "walk" && s.to[1] < s.from[1]);
    const toward = find((s) => s.state === "walk" && s.to[1] > s.from[1]);
    const rest = find((s) => s.state === "act" && !s.work);
    for (const [{ a, s }, sheet] of [
      [away, "walkBack"],
      [toward, "walk"],
      [rest, "idle"],
    ] as const) {
      const view = await at(s.t0 + s.durationMs / 2);
      expect(bodies(a.id)).toEqual([sheetUri(a.configId, sheet)]);
      await view.unmount();
    }
    expect(sheetUri(away.a.configId, "walkBack")).not.toBe(sheetUri(away.a.configId, "walk"));
  });
});

describe("depth", () => {
  test("an actor sits after as many static hosts as the rank of its current segment", async () => {
    const { wave, scene, at } = await layerAt(0);
    const stat = new Set(
      scene.layers.objects.filter((e) => e.rankRule === "static").map((e) => e.id),
    );
    const rankAt = (a: WaveActor, l: number) => {
      const live = a.segments.filter((s) => s.rankFrom <= l);
      return (live.at(-1) ?? a.segments[0])?.rank ?? 0;
    };
    // two instants at which the walker with the most distinct ranks stands under different ranks
    const a = [...wave.actors]
      .filter((x) => x.kind === "trader")
      .sort(
        (x, y) =>
          new Set(y.segments.map((s) => s.rank)).size - new Set(x.segments.map((s) => s.rank)).size,
      )[0];
    assert(a);
    const first = a.segments[0];
    const other = a.segments.find((s) => s.rank !== first?.rank);
    assert(first && other);
    for (const s of [first, other]) {
      const l = s.t0 + s.durationMs / 2;
      const view = await at(l);
      const layer = screen.toJSON() as { children: { props: { testID?: string } }[] };
      // G8L-01: a painted lone image is its own host under `<id>/body`
      const order = layer.children.map((c) => (c.props.testID ?? "").replace(/\/body$/, ""));
      const found: Record<string, number> = {};
      for (const x of drawnIds(wave)) {
        const index = order.indexOf(x.id);
        found[x.id] = order.slice(0, index).filter((id) => stat.has(id)).length;
      }
      expect(found).toEqual(
        Object.fromEntries(drawnIds(wave).map((x) => [x.id, Math.min(rankAt(x, l), stat.size)])),
      );
      await view.unmount();
    }
  });
});

describe("re-rendering", () => {
  test("the layer commits nothing while t stays inside one segment and commits at a segment change", async () => {
    const view = await render(<VillageMap input={input()} life={on} />);
    await settle();
    const { plan, t } = lastProps();
    assert(plan && t);
    const times = [
      ...new Set(drawnIds(plan).flatMap((a) => a.segments.flatMap((s) => [s.t0, s.rankFrom]))),
    ]
      .filter((x) => x > 0 && x < 13000)
      .sort((x, y) => x - y);
    const local = () => t.get() - plan.startMs;
    const gaps = times
      .slice(1)
      .map((b, i) => ({ a: times[i] as number, b }))
      .filter((g) => g.b - g.a >= 400 && g.a > local() + 100);
    const gap = gaps[0];
    assert(gap);
    await act(() => jest.advanceTimersByTime(gap.a + 100 - local()));
    mockSeen.commits = 0;
    await act(() => jest.advanceTimersByTime(gap.b - gap.a - 300));
    expect(mockSeen.commits).toBe(0);
    await act(() => jest.advanceTimersByTime(400));
    expect(mockSeen.commits).toBeGreaterThan(0);
    await view.unmount();
  });
});

const LIFE = content.mapMeta.quality.rich.lifeAfterTouchMs;
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

describe("a clock that stops mid-wave", () => {
  test("a focus loss between segment changes leaves no commit of the layer and no timer", async () => {
    const view = await render(<VillageMap input={input()} life={on} />);
    await settle();
    await advance(3000);
    await view.rerender(<VillageMap input={input()} life={{ ...on, focused: false }} />);
    await flush();
    // 200 ms lets the one-shot timers of the stop itself run; a layer that re-arms a timer at every read keeps one, and is checked before the long advance
    await advance(200);
    expect(jest.getTimerCount()).toBe(0);
    const { plan, t } = lastProps();
    assert(plan && t);
    // the premise: the clock rests with segment changes still ahead of it in the wave
    const now = t.get() - plan.startMs;
    expect(drawnIds(plan).some((a) => a.segments.some((s) => s.t0 > now || s.rankFrom > now))).toBe(
      true,
    );
    mockSeen.commits = 0;
    await advance(30000);
    expect(mockSeen.commits).toBe(0);
  });

  test("a life extended by a touch ends off a wave boundary and leaves no commit and no timer", async () => {
    await render(<VillageMap input={input()} life={on} />);
    await settle();
    await advance(7300);
    await fireEvent(screen.getByTestId("village-map", { hidden: true }), "touchStart");
    // the life ends on the first rest pose LIFE after the touch (lifeTarget): one cycle past it is enough, and each
    // simulated second of frames costs (G8L-29: 2 * LIFE was 360 s of frames at rich and crossed the 60 s timeout)
    await advance(LIFE + cycleMs());
    // the premise: the life ended inside the last wave, not on a wave boundary
    const last = lastProps().plan;
    assert(last);
    expect(villageRuntime.t).toBeGreaterThan(last.startMs);
    expect(villageRuntime.t).toBeLessThan(waveTarget(last.startMs));
    await advance(200);
    expect(jest.getTimerCount()).toBe(0);
    mockSeen.commits = 0;
    await advance(60000);
    expect(mockSeen.commits).toBe(0);
    // 60 s: jest's reanimated mock walks every animated style per frame (isAnimated is 50% of the profile), and the air and door hosts add to them
  }, 60000);
});

describe("the sheets of production content", () => {
  type Sheets = Record<string, Record<string, Record<string, { src: number } | undefined>>>;
  const app = jest.requireActual("@/content/village/generated/index.app") as {
    art: { actorSheets: Sheets };
  };
  const roles = Object.keys(app.art.actorSheets).filter((r) => app.art.actorSheets[r]?.walk);
  // read through the mocked content once mockApp is on: it holds the production art with the distinct walkBack paintings
  const sheetsNow = () => content.art.actorSheets as unknown as Sheets;
  // walkBack falls back to walk, night to day
  const expectedUri = (role: string, sheet: string, light: "day" | "night") => {
    const sheets = sheetsNow();
    const s = sheets[role]?.[sheet] ?? (sheet === "walkBack" ? sheets[role]?.walk : undefined);
    const p = s?.[light] ?? s?.day;
    return p ? uriOf(p.src) : "none";
  };
  const seg = (state: "walk" | "act", dy: number) => ({
    state,
    from: [0, 0] as [number, number],
    to: [0, dy] as [number, number],
    t0: 0,
    durationMs: 1000,
    rank: 0,
    rankFrom: 0,
  });
  const SHEETS = [
    ["walk", seg("walk", 50)],
    ["walkBack", seg("walk", -50)],
    ["idle", seg("act", 0)],
  ] as const;

  test("every trader role with a walk sheet draws walk, walkBack and idle in day and night, falling back to walk and day", async () => {
    mockApp.on = true;
    expect(roles.length).toBeGreaterThan(0);
    const found: string[] = [];
    const want: string[] = [];
    for (const role of roles)
      for (const [sheet, segment] of SHEETS)
        for (const light of ["day", "night"] as const) {
          const actor: WaveActor = {
            id: `trader:${role}`,
            kind: "trader",
            configId: role,
            segments: [segment],
            steps: [],
          };
          const view = await render(
            <PlanActor actor={actor} seg={0} startMs={0} t={makeMutable(0)} light={light} />,
          );
          const body = hostOf(`trader:${role}/body`);
          found.push(
            `${role} ${sheet} ${light} ${(body[0]?.props.source as { uri: string }[] | undefined)?.[0]?.uri ?? "undefined"}`,
          );
          want.push(`${role} ${sheet} ${light} ${expectedUri(role, sheet, light)}`);
          await view.unmount();
        }
    expect(found).toEqual(want);
  });
});

describe("a sheet swap", () => {
  const sheetAt = (s: WaveActor["segments"][number]) =>
    s.state === "walk" ? (s.to[1] < s.from[1] ? "walkBack" : "walk") : "idle";
  const mid = (s: WaveActor["segments"][number]) => s.t0 + s.durationMs / 2;

  test("keeps the body host instance, never mounts a :old host, and draws the new sheet", async () => {
    const { bridge, wave } = await live();
    // the clock stands at local 1000
    let pick:
      | { a: WaveActor; s: WaveActor["segments"][number]; n: WaveActor["segments"][number] }
      | undefined;
    for (const a of wave.actors.filter((x) => x.kind === "trader"))
      a.segments.slice(0, -1).forEach((s, k) => {
        const n = a.segments[k + 1];
        if (
          !pick &&
          n &&
          mid(s) >= 1100 &&
          sheetUri(a.configId, sheetAt(s)) !== sheetUri(a.configId, sheetAt(n))
        )
          pick = { a, s, n };
      });
    assert(pick);
    const { a, s, n } = pick;
    await act(async () => {
      await bridge.advanceTime(mid(s) - 1000);
    });
    const body = () => hostOf(`${a.id}/body`);
    expect(body()).toHaveLength(1);
    const before = body()[0]?.unstable_fiber?.stateNode;
    expect(srcOf(body()[0])).toBe(sheetUri(a.configId, sheetAt(s)));
    await act(async () => {
      await bridge.advanceTime(mid(n) - mid(s));
    });
    expect(body()).toHaveLength(1);
    expect(body()[0]?.unstable_fiber?.stateNode).toBe(before);
    expect(srcOf(body()[0])).toBe(sheetUri(a.configId, sheetAt(n)));
    expect(hostOf(`${a.id}/body:old`)).toHaveLength(0);
  });
});

describe("a walker's absolute position", () => {
  test("left + translateX and top + translateY equal pointAt plus the pose offset of its sheet", async () => {
    const { wave, at } = await layerAt(0);
    const sheets = content.art.actorSheets as unknown as Record<
      string,
      Record<string, { day: { w: number; h: number }; anchor: [number, number]; frames: number }>
    >;
    let found:
      | { a: WaveActor; s: WaveActor["segments"][number]; sheet: "walk" | "walkBack" }
      | undefined;
    for (const a of wave.actors.filter((x) => wave.walkers.includes(x.id)))
      for (const s of walking(a)) {
        const sheet = s.to[1] < s.from[1] ? "walkBack" : "walk";
        if (!found && sheets[a.configId]?.[sheet]?.frames === 1) found = { a, s, sheet };
      }
    assert(found);
    const { a, s, sheet } = found;
    const l = s.t0 + 0.4 * s.durationMs;
    await at(l);
    const sh = sheets[a.configId]?.[sheet];
    assert(sh);
    const layer = { ...sh.day, key: "" };
    const pose = artPose(
      { anchor: sh.anchor, day: layer, night: layer } as unknown as Parameters<typeof artPose>[0],
      [0, 0],
      "day",
      figureScale(a.kind),
    );
    const point = pointAt(a, l);
    const style = StyleSheet.flatten(hostOf(a.id)[0]?.props.style as never) as {
      left: number;
      top: number;
    };
    const move = translation(a.id);
    expect(style.left + move.x).toBeCloseTo(point[0] + pose.x, 3);
    const bob = gestureY(gestureOf(content, a.configId), s, l);
    expect(style.top + move.y).toBeCloseTo(point[1] + bob + pose.y, 3);
  });
});

describe("two actors at one rank", () => {
  const act1 = (
    id: string,
    role: string,
    from: [number, number],
    to: [number, number],
    state: "walk" | "act",
  ): WaveActor => ({
    id,
    kind: "trader",
    configId: role,
    segments: [{ state, from, to, t0: 0, durationMs: 14000, rank: 5, rankFrom: 0 }],
    steps: [],
  });
  // each order() mounts the whole VillageMap and composes its scene: over 5 s under a loaded machine (R-24 attempt 1)
  const order = async (actors: WaveActor[]) => {
    const { wave, scene } = await live();
    const t = makeMutable(wave.startMs + 1000);
    const view = await render(
      <View testID="layer-objects">
        <Layer scene={scene} light="day" plan={{ ...wave, actors, walkers: [] }} t={t} />
      </View>,
    );
    const tree = screen.toJSON() as { children: { props: { testID?: string } }[] };
    const ids = tree.children.map((c) => c.props.testID ?? "");
    await view.unmount();
    return ids.filter((id) => actors.some((a) => a.id === id));
  };

  test("the nearer one by screen y is listed later, whatever the ids", async () => {
    // champion is nearer (y 200) than smith (y 100): ids alone would list champion first
    expect(
      await order([
        act1("trader:champion", "champion", [0, 200], [0, 200], "act"),
        act1("trader:smith", "smith", [0, 100], [0, 100], "act"),
      ]),
    ).toEqual(["trader:smith", "trader:champion"]);
    expect(
      await order([
        act1("trader:champion", "champion", [0, 100], [0, 100], "act"),
        act1("trader:smith", "smith", [0, 200], [0, 200], "act"),
      ]),
    ).toEqual(["trader:champion", "trader:smith"]);
  }, 30_000);

  test("a walking segment counts at max(from y, to y)", async () => {
    // smith walks 100 -> 300 (nearest end 300), champion stands at 250: smith is later
    expect(
      await order([
        act1("trader:smith", "smith", [0, 100], [0, 300], "walk"),
        act1("trader:champion", "champion", [0, 250], [0, 250], "act"),
      ]),
    ).toEqual(["trader:champion", "trader:smith"]);
  }, 30_000);
});

describe("a facing is released", () => {
  test("a tapped trader resting before a walk loses its turn node and entry when the walk starts", async () => {
    await render(<VillageMap input={input()} life={on} />);
    await settle();
    const { plan, t } = lastProps();
    assert(plan && t);
    const local = () => t.get() - plan.startMs;
    // a trader resting now, with a walk of the plan still ahead of it
    const pick = plan.actors
      .filter((a) => a.kind === "trader")
      .flatMap((actor) => {
        const rest = actor.segments.find((s) => s.t0 <= local() && s.t0 + s.durationMs > local());
        const next = actor.segments.find((s) => s.state === "walk" && s.t0 > local() + 100);
        return rest?.state === "act" && next && next.t0 < 12000 ? [{ actor, next }] : [];
      })[0];
    assert(pick);
    const id = pick.actor.id;
    const until = plan.startMs + pick.next.t0;
    await act(() => faceActor(id, -1, t.get(), until));
    expect(id in villageRuntime.facing).toBe(true);
    expect(hostOf(`${id}/turn`)).toHaveLength(1);
    await advance(pick.next.t0 - local() + 300);
    expect(id in villageRuntime.facing).toBe(false);
    expect(hostOf(`${id}/turn`)).toHaveLength(0);
  });

  // Ids nothing draws: these tests read the clear's filter in the store, the drawn inhabitant has its own test below.
  const STRANGER = entityId("inhabitant", "stranger");
  const SMITH = entityId("trader", "smith", [3, 4]);
  const turnThen = async (next: ReturnType<typeof input>, who = STRANGER) => {
    const bridge = installBridge();
    const view = await render(<VillageMap input={input()} life={on} />);
    await settle();
    await act(() => faceActor(who, -1, 0, Infinity));
    await act(() => faceActor(SMITH, -1, 0, Infinity));
    await view.rerender(<VillageMap input={next} life={on} />);
    await flush();
    // a changed input waits for a rest pose: the next wave boundary
    await act(async () => {
      await bridge.advanceTime(16000);
    });
    await advance(100);
  };

  test("a new day clears the inhabitants' facings and leaves a trader's", async () => {
    await turnThen({ ...input(), day: 2 });
    expect(STRANGER in villageRuntime.facing).toBe(false);
    expect(villageRuntime.facing[SMITH]).toEqual({ sens: -1, at: 0, until: Infinity });
  });

  test("a new village level clears the inhabitants' facings and leaves a trader's", async () => {
    const next = input();
    await turnThen({ ...next, village: { ...next.village, villageLevel: LEVEL - 1 } });
    expect(STRANGER in villageRuntime.facing).toBe(false);
    expect(villageRuntime.facing[SMITH]).toEqual({ sens: -1, at: 0, until: Infinity });
  });

  test("a same day and level keeps the inhabitants' facings", async () => {
    await turnThen(input());
    expect(villageRuntime.facing[STRANGER]).toEqual({ sens: -1, at: 0, until: Infinity });
    expect(villageRuntime.facing[SMITH]).toEqual({ sens: -1, at: 0, until: Infinity });
  });

  test("a new day takes a drawn inhabitant out from under its mirror wrapper", async () => {
    const drawn = () => {
      const scene = (mockSeen.props.at(-1) as { scene: Scene }).scene;
      const e = scene.layers.objects.find((o) => o.kind === "inhabitant");
      assert(e);
      return e.id;
    };
    const bridge = installBridge();
    const view = await render(<VillageMap input={input()} life={on} />);
    await settle();
    const id = drawn();
    await act(() => faceActor(id, -1, 0, Infinity));
    const mirrored = () => hostOf(`${id}/turn`).length === 1;
    expect(mirrored()).toBe(true);
    await view.rerender(<VillageMap input={{ ...input(), day: 2 }} life={on} />);
    await flush();
    await act(async () => {
      await bridge.advanceTime(16000);
    });
    await advance(100);
    expect(id in villageRuntime.facing).toBe(false);
    expect(hostOf(id)).toHaveLength(1);
    expect(mirrored()).toBe(false);
  });

  test("the clear has run when the commit that draws the new day reaches its layout phase, before paint", async () => {
    layoutSeen.length = 0;
    const view = await render(<LayoutProbe day={1} id={STRANGER} />);
    await settle();
    await act(() => faceActor(STRANGER, -1, 0, Infinity));
    layoutSeen.length = 0;
    await view.rerender(<LayoutProbe day={2} id={STRANGER} />);
    expect(layoutSeen).toEqual([false]);
  });

  test("a map that unmounts releases its inhabitants' facings, so a remount draws nobody turned", async () => {
    const view = await render(<VillageMap input={input()} life={on} />);
    await settle();
    await act(() => faceActor(STRANGER, -1, 0, Infinity));
    await view.unmount();
    expect(STRANGER in villageRuntime.facing).toBe(false);
  });
});
