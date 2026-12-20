import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as Reanimated from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import {
  bridgeDrew,
  installBridge,
  overlaysOf,
  uninstallBridge,
} from "@/components/village/engine/dev/bridge";
import { LoadReportContext, loadGate } from "@/components/village/engine/dev/loads";
import { paintingOf } from "@/components/village/engine/kinds/art";
import { EntityView } from "@/components/village/engine/kinds/EntityView";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { planWave, type WavePlan, waveInputFor } from "@/src/engine/behaviour/plan";
import { cloudDrift, cycleMs } from "@/src/engine/core/time";
import { composeScene } from "@/src/engine/scene/compose";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Scene, SceneInput } from "@/src/engine/scene/types";
import * as reportErrorModule from "@/src/reportError";
import { villageInput } from "@/tools/engine/scene-cmd";

type Node = NonNullable<typeof screen.root>;
const IMAGE = "ViewManagerAdapter_ExpoImage";
const SVG = "RNSVGSvgView";
// expo-image decorates event.nativeEvent, so every event carries one.
const loaded = () => ({ nativeEvent: { source: {} } });
const LAYOUT = { nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 100 } } };
const input = (quality: SceneInput["quality"] = "standard") =>
  villageInput(6, "day", null, quality, 1);
const compose = (i: SceneInput): Scene =>
  composeScene(i, content, {
    shadows: content.shadowsOf,
    masks: content.maskOf,
    order: content.staticOrder(),
    roads: content.roadsAt,
  });
const all = (pred: (n: Node) => boolean) => {
  assert(screen.root);
  return screen.root.queryAll(pred, { includeSelf: true });
};
// the scene's art hosts have a { uri } source; the rank coins and laurel (G8L-93) are bundled assets (a { testUri } under jest) with no load gate
const imageHosts = () =>
  all(
    (n) =>
      n.type === IMAGE &&
      (n.props.source as { uri?: string }[] | undefined)?.[0]?.uri !== undefined,
  );
const flush = () => act(async () => {});
const track = (p: Promise<void>) => {
  const s = { done: false, error: undefined as unknown };
  p.then(() => {
    s.done = true;
  }).catch((e) => {
    s.error = e;
  });
  return s;
};
const getAnimatedStyle = Reanimated.getAnimatedStyle as unknown as (component: {
  props: Record<string, unknown>;
}) => { transform?: Record<string, number>[] };
const driftOf = () => {
  const [cloud] =
    screen.root?.queryAll((n) => n.type === "View" && n.props.nativeID === "cloud-drift") ?? [];
  assert(cloud);
  return getAnimatedStyle(cloud as never).transform?.find((x) => "translateX" in x)?.translateX;
};

/** Lay out every tile and load all image hosts but the last, which is returned. */
const settleAllButLast = async () => {
  await flush();
  const hosts = imageHosts();
  const last = hosts.at(-1);
  assert(last);
  for (const h of hosts.slice(0, -1)) await fireEvent(h, "load", loaded());
  await flush();
  return last;
};

afterEach(() => {
  uninstallBridge();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("the load gate", () => {
  test("settles once every host registered before the seal loaded", async () => {
    const scene = compose(input());
    const entities = scene.layers.objects
      .filter((e) => {
        const body = e.slot.find((s) => s.part === "body");
        return body && paintingOf(e, body.visual, "day");
      })
      .slice(0, 3);
    expect(entities).toHaveLength(3);
    const gate = loadGate();
    await render(
      <LoadReportContext.Provider value={gate.report}>
        {/* one root, so screen.root reaches all three hosts */}
        <View>
          {entities.map((e) => (
            <EntityView key={e.id} entity={e} light="day" hidden={false} />
          ))}
        </View>
      </LoadReportContext.Provider>,
    );
    gate.seal();
    const state = track(gate.settled);
    const hosts = imageHosts();
    expect(hosts.length).toBeGreaterThanOrEqual(3);
    for (const h of hosts.slice(0, 2)) await fireEvent(h, "load", loaded());
    await flush();
    expect(state.done).toBe(false);
    for (const h of hosts.slice(2)) await fireEvent(h, "load", loaded());
    await flush();
    expect(state.done).toBe(true);
  });
});

describe("the bridge ready()", () => {
  test("is pending until the last image host loaded", async () => {
    const bridge = installBridge();
    await render(<VillageMap input={input()} />);
    const state = track(bridge.ready());
    const last = await settleAllButLast();
    expect(state.done).toBe(false);
    await fireEvent(last, "load", loaded());
    await flush();
    expect(state.done).toBe(true);
  });

  test("counts an image error as settled and reports it", async () => {
    const report = jest.spyOn(reportErrorModule, "reportError").mockImplementation(() => {});
    const bridge = installBridge();
    await render(<VillageMap input={input()} />);
    const state = track(bridge.ready());
    const last = await settleAllButLast();
    expect(state.done).toBe(false);
    await fireEvent(last, "error", { nativeEvent: { error: "boom" } });
    await flush();
    expect(state.done).toBe(true);
    expect(report).toHaveBeenCalledWith(expect.any(String), expect.anything());
  });
});

describe("the bridge clock", () => {
  test("advanceTime moves t by exactly ms and nothing else does", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
    villageRuntime.t = 0;
    const bridge = installBridge();
    const life = { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false };
    await render(<VillageMap input={villageInput(6, "day", null, "rich", 1)} life={life} />);
    await flush();
    await act(() => jest.advanceTimersByTime(10000));
    expect(driftOf()).toBeCloseTo(cloudDrift(0), 3);
    await act(async () => {
      await bridge.advanceTime(2500);
    });
    await act(() => jest.advanceTimersByTime(16));
    expect(driftOf()).toBeGreaterThan(0);
    expect(driftOf()).toBeCloseTo(cloudDrift(2500), 3);
  });
});

describe("the bridge state", () => {
  test("state() is the scene drawn, and follows setDay and setQuality", async () => {
    const base = input();
    const bridge = installBridge();
    await render(<VillageMap input={base} />);
    expect(bridge.state().scene).toEqual(compose(base));
    expect(bridge.state().wave).toBeNull();
    await act(() => {
      bridge.setDay(3);
      bridge.setQuality("lite");
    });
    expect(bridge.state().quality).toBe("lite");
    expect(bridge.state().scene).toEqual(compose({ ...base, day: 3, quality: "lite" }));
  });

  test("state().area is the mount the map measured, {0,0} before layout", async () => {
    const bridge = installBridge();
    await render(
      <GestureHandlerRootView>
        <VillageMap input={input()} />
      </GestureHandlerRootView>,
    );
    expect(bridge.state().area).toEqual({ w: 0, h: 0 });
    await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 411.43, height: 914.29 } },
    });
    expect(bridge.state().area).toEqual({ w: 411.43, h: 914.29 });
  });

  test("show() mounts only the named layers, nothing for the others", async () => {
    const bridge = installBridge();
    await render(<VillageMap input={input()} />);
    const wanted = LAYERS.filter((l) => l !== "ground" && l !== "air");
    await act(() => bridge.show(wanted));
    const mounted = LAYERS.filter(
      (id) => screen.queryByTestId(`layer-${id}`, { hidden: true }) !== null,
    );
    expect(mounted).toEqual(wanted);
  });
});

describe("the perf marks", () => {
  test("are written in order once the loads settle", async () => {
    const bridge = installBridge();
    await render(<VillageMap input={input()} />);
    const last = await settleAllButLast();
    await fireEvent(last, "load", loaded());
    await act(async () => {
      await bridge.ready();
    });
    expect(bridge.marks.map((m) => m.name)).toEqual([
      "mount",
      "content",
      "compose",
      "first commit",
      "ground loaded",
      "ready",
      "plan",
    ]);
    const ts = bridge.marks.map((m) => m.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
  });

  test("mark() writes no console.error outside a .perf build", () => {
    const err = jest.spyOn(console, "error").mockImplementation(() => {});
    // A fresh module: the shared one already holds this file's open, where a second mount only restores the marks.
    jest.isolateModules(() => {
      (
        require("@/components/village/engine/dev/perfMarks") as typeof import("@/components/village/engine/dev/perfMarks")
      ).mark("mount");
    });
    expect(err).not.toHaveBeenCalled();
  });
});

describe("the overlays", () => {
  const present = (name: string) =>
    screen.queryByTestId(`overlay-${name}`, { hidden: true }) !== null;

  test("draw only the named ones, inside the overlay layer", async () => {
    installBridge("?overlay=ranks");
    await render(<VillageMap input={input()} />);
    expect(present("ranks")).toBe(true);
    expect(present("footprints")).toBe(false);
    expect(present("budget")).toBe(false);
    const layer = screen.getByTestId("layer-overlay", { hidden: true });
    expect(layer.queryAll((n) => n.props.testID === "overlay-ranks")).not.toHaveLength(0);
  });

  test("draw nothing with no name, or with no bridge", async () => {
    installBridge("");
    const { unmount } = await render(<VillageMap input={input()} />);
    expect(["footprints", "ranks", "budget"].filter(present)).toEqual([]);
    await unmount();
    uninstallBridge();
    await render(<VillageMap input={input()} />);
    expect(["footprints", "ranks", "budget"].filter(present)).toEqual([]);
  });

  test("overlaysOf parses the query and drops unknown names", () => {
    expect(overlaysOf("?overlay=footprints,ranks")).toEqual(["footprints", "ranks"]);
    expect(overlaysOf("?overlay=budget,nope,ranks")).toEqual(["budget", "ranks"]);
    expect(overlaysOf("")).toEqual([]);
  });
});

describe("the atelier bridge, audit round 1", () => {
  const settleImages = async () => {
    await flush();
    for (const h of imageHosts()) await fireEvent(h, "load", loaded());
    await flush();
  };
  const entitiesWithArt = (n: number) =>
    compose(input())
      .layers.objects.filter((e) => {
        const body = e.slot.find((s) => s.part === "body");
        return body && paintingOf(e, body.visual, "day");
      })
      .slice(0, n);

  test("ready() resolves once every image loaded, with no tile ever laid out", async () => {
    const bridge = installBridge();
    await render(<VillageMap input={input()} />);
    const state = track(bridge.ready());
    await flush();
    expect(state.done).toBe(false);
    await settleImages();
    expect(state.done).toBe(true);
  });

  test("a ready() called before the map mounts resolves once the map has settled", async () => {
    const bridge = installBridge();
    const state = track(bridge.ready());
    await render(<VillageMap input={input()} />);
    await flush();
    expect(state.done).toBe(false);
    await settleImages();
    expect(state.done).toBe(true);
  });

  test("a second installBridge returns the first bridge", () => {
    const first = installBridge();
    expect(installBridge()).toBe(first);
  });

  test("a new map under the same bridge makes ready() pending and restarts the marks", async () => {
    const bridge = installBridge();
    const first = await render(<VillageMap input={input()} />);
    await settleImages();
    await bridge.ready();
    await first.unmount();
    await render(<VillageMap input={input()} />);
    const state = track(bridge.ready());
    await flush();
    expect(state.done).toBe(false);
    expect(bridge.marks.map((m) => m.name)[0]).toBe("mount");
    await settleImages();
    expect(state.done).toBe(true);
    expect(bridge.marks.map((m) => m.name)).toEqual([
      "mount",
      "content",
      "compose",
      "first commit",
      "ground loaded",
      "ready",
      "plan",
    ]);
  });

  test("a host that unmounts before it loaded counts as settled", async () => {
    const [a, b, c] = entitiesWithArt(3);
    assert(a && b && c);
    const gate = loadGate();
    const tree = (es: (typeof a)[]) => (
      <LoadReportContext.Provider value={gate.report}>
        <View>
          {es.map((e) => (
            <EntityView key={e.id} entity={e} light="day" hidden={false} />
          ))}
        </View>
      </LoadReportContext.Provider>
    );
    const { rerender } = await render(tree([a, b, c]));
    gate.seal();
    const state = track(gate.settled);
    await rerender(tree([a, b]));
    await flush();
    expect(state.done).toBe(false);
    for (const h of imageHosts()) await fireEvent(h, "load", loaded());
    await flush();
    expect(state.done).toBe(true);
  });

  test("a gate with no key resolves at seal", async () => {
    const gate = loadGate();
    gate.seal();
    const state = track(gate.settled);
    await flush();
    expect(state.done).toBe(true);
  });

  test("a key registered after the seal is ignored", async () => {
    const gate = loadGate();
    gate.report.register("early");
    gate.seal();
    gate.report.register("late");
    const state = track(gate.settled);
    gate.report.settle("early");
    await flush();
    expect(state.done).toBe(true);
  });

  test("settling one key twice does not count for another", async () => {
    const gate = loadGate();
    gate.report.register("a");
    gate.report.register("b");
    gate.seal();
    const state = track(gate.settled);
    gate.report.settle("a");
    gate.report.settle("a");
    await flush();
    expect(state.done).toBe(false);
    gate.report.settle("b");
    await flush();
    expect(state.done).toBe(true);
  });

  test("advanceTime rejects when no map is mounted", async () => {
    const bridge = installBridge();
    await expect(Promise.resolve().then(() => bridge.advanceTime(10))).rejects.toThrow();
  });

  test("all three overlays draw, and the budget shows a number", async () => {
    installBridge("?overlay=footprints,ranks,budget");
    await render(<VillageMap input={input()} />);
    for (const n of ["footprints", "ranks", "budget"]) {
      expect(screen.queryByTestId(`overlay-${n}`, { hidden: true })).not.toBeNull();
    }
    const budget = screen.getByTestId("overlay-budget", { hidden: true });
    const numbers = budget
      .queryAll((n) => (n.type as unknown) === "Text")
      .filter((n) => /^\d+$/.test(String(n.props.children)));
    expect(numbers.length).toBeGreaterThan(0);
  });

  describe("the .perf branch of mark()", () => {
    const dev = globalThis as unknown as { __DEV__: boolean };
    const wasDev = dev.__DEV__;
    afterEach(() => {
      dev.__DEV__ = wasDev;
      jest.dontMock("@/constants/isoPoc");
    });
    const markWith = (poc: boolean) => {
      const err = jest.spyOn(console, "error").mockImplementation(() => {});
      dev.__DEV__ = false;
      jest.doMock("@/constants/isoPoc", () => ({ ISO_POC: poc }));
      jest.isolateModules(() => {
        const fresh =
          require("@/components/village/engine/dev/perfMarks") as typeof import("@/components/village/engine/dev/perfMarks");
        fresh.mark("mount");
      });
      return err;
    };

    test("writes one [bati-perf] line to console.error when ISO_POC is true", () => {
      const err = markWith(true);
      expect(err).toHaveBeenCalledTimes(1);
      expect(String(err.mock.calls[0]?.[0]).startsWith("[bati-perf] mount")).toBe(true);
    });

    test("writes nothing when ISO_POC is false", () => {
      const err = markWith(false);
      expect(err).not.toHaveBeenCalled();
      // a call that did write would prove the mock reached the module
      const on = markWith(true);
      expect(on).toHaveBeenCalledTimes(1);
    });
  });
});

describe("the bridge wave", () => {
  const life = { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false };
  const base = villageInput(6, "day", null, "rich", 1);
  const step = (bridge: ReturnType<typeof installBridge>, ms: number) =>
    act(async () => {
      await bridge.advanceTime(ms);
    });
  const settled = async () => {
    const last = await settleAllButLast();
    await fireEvent(last, "load", loaded());
    await flush();
  };
  const mounted = async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
    Object.assign(villageRuntime, {
      t: 0,
      ends: {},
      waveSinceMount: 0,
      plan: null,
      drawnInput: null,
    });
    const bridge = installBridge();
    await render(<VillageMap input={base} life={life} />);
    return bridge;
  };
  const waveOf = (bridge: ReturnType<typeof installBridge>) => {
    const { wave } = bridge.state();
    assert(wave);
    return wave;
  };
  // The planner's own plan of the wave that starts at `startMs`, from the parts the map holds.
  const expected = (
    bridge: ReturnType<typeof installBridge>,
    i: SceneInput,
    startMs: number,
    previous: WavePlan,
  ) =>
    planWave(
      waveInputFor({
        content,
        input: i,
        scene: bridge.state().scene,
        startMs,
        waveSinceMount: villageRuntime.waveSinceMount - 1,
        start: previous.ends,
        party: false,
        favoured: null,
      }),
    );

  test("state().wave is null before the first plan and the first wave once ready", async () => {
    const bridge = await mounted();
    await flush();
    expect(bridge.state().wave).toBeNull();
    await settled();
    expect(waveOf(bridge).startMs).toBe(0);
    expect(waveOf(bridge).wave).toBe(0);
  });

  test("the chain: each wave starts at waveTarget of the last, with no end", async () => {
    const bridge = await mounted();
    await settled();
    const starts: number[] = [waveOf(bridge).startMs];
    await step(bridge, 14000);
    starts.push(waveOf(bridge).startMs);
    for (let k = 0; k < 5; k++) {
      await step(bridge, k === 0 ? 1000 : 15000);
      starts.push(waveOf(bridge).startMs);
    }
    // 75000 is past the clock's 60 s life: under the bridge nothing ends the chain
    expect(starts).toEqual([0, 0, 15000, 30000, 45000, 60000, 75000]);
    expect(waveOf(bridge).wave).toBe(75000 / cycleMs());
  });

  test("a boundary's plan is the planner's plan of that boundary's input", async () => {
    const bridge = await mounted();
    await settled();
    const first = waveOf(bridge);
    await step(bridge, 15000);
    const second = waveOf(bridge);
    expect(second.startMs).toBe(15000);
    expect(second.wave).toBe(Math.floor(15000 / cycleMs()));
    expect(second.party).toBe(false);
    expect(villageRuntime.waveSinceMount).toBe(2);
    expect(second).toEqual(expected(bridge, base, 15000, first));
    expect(villageRuntime.ends).toEqual(second.ends);
    expect(villageRuntime.plan).toEqual(second);
  });

  test("setDay then the next boundary plans that day, and the plan differs", async () => {
    const bridge = await mounted();
    await settled();
    const first = waveOf(bridge);
    await act(() => bridge.setDay(2));
    await step(bridge, 15000);
    const second = waveOf(bridge);
    const day2 = { ...base, day: 2 };
    expect(second).toEqual(expected(bridge, day2, 15000, first));
    const sameDay = planWave(
      waveInputFor({
        content,
        input: base,
        scene: compose(base),
        startMs: 15000,
        waveSinceMount: 1,
        start: first.ends,
        party: false,
        favoured: null,
      }),
    );
    expect(second).not.toEqual(sameDay);
  });
});

describe("bridge.boxes measures each part from its element, in map dp", () => {
  type Rect = { left: number; top: number; width: number; height: number };
  type Fake = {
    tagName: string;
    rect: Rect;
    natural?: [number, number];
    fit?: string;
    position?: string;
    transform?: string;
    img?: Fake;
    childElementCount: number;
    getBoundingClientRect(): Rect;
    querySelector(sel: string): Fake | null;
    querySelectorAll(sel: string): Fake[];
  };
  const rect = (left: number, top: number, width: number, height: number): Rect => ({
    left,
    top,
    width,
    height,
  });
  const img = (r: Rect, natural: [number, number], fit = "contain", position = "50% 50%"): Fake =>
    node("IMG", r, { natural, fit, position });
  const node = (tagName: string, r: Rect, extra: Partial<Fake> = {}): Fake => {
    const f: Fake = {
      tagName,
      rect: r,
      childElementCount: 1,
      getBoundingClientRect: () => r,
      querySelector: (sel) => (sel === "img" ? (f.img ?? null) : null),
      querySelectorAll: (sel) => (sel === "img" && f.img ? [f.img] : []),
      ...extra,
    };
    return f;
  };
  // a part element holding an img, or (no img) alone
  const part = (r: Rect, image?: Fake): Fake => node("DIV", r, { img: image });
  const host = (r: Rect) => node("DIV", r);

  const KEYS = ["document", "getComputedStyle", "DOMMatrix", "CSS"];
  const saved: Record<string, PropertyDescriptor | undefined> = {};
  const install = (byId: Record<string, Fake[]>, zoom = 1) => {
    for (const k of KEYS) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    const camera = node("DIV", rect(10, 20, 400, 800), {
      transform: `matrix(${zoom}, 0, 0, ${zoom}, 0, 0)`,
    });
    const ids = (sel: string) => /^\[data-testid="(.*)"\]$/.exec(sel)?.[1] ?? "";
    const all = { "village-camera": [camera], ...byId } as Record<string, Fake[]>;
    Object.defineProperties(globalThis, {
      document: {
        value: {
          querySelector: (sel: string) => all[ids(sel)]?.[0] ?? null,
          querySelectorAll: (sel: string) => all[ids(sel)] ?? [],
        },
        configurable: true,
        writable: true,
      },
      CSS: { value: { escape: (s: string) => s }, configurable: true, writable: true },
      DOMMatrix: {
        value: class {
          a: number;
          constructor(s: string) {
            this.a = Number(/matrix\(([-\d.]+)/.exec(s)?.[1]);
          }
        },
        configurable: true,
        writable: true,
      },
      getComputedStyle: {
        value: (e: Fake) => ({
          transform: e.transform ?? "none",
          backgroundColor: "rgba(0, 0, 0, 1)",
          objectFit: e.fit ?? "",
          objectPosition: e.position ?? "",
        }),
        configurable: true,
        writable: true,
      },
    });
    // naturalWidth/naturalHeight live on the element
    for (const f of Object.values(all)
      .flat()
      .flatMap((x) => [x, ...(x.img ? [x.img] : [])]))
      if (f.natural) Object.assign(f, { naturalWidth: f.natural[0], naturalHeight: f.natural[1] });
  };
  afterEach(() => {
    for (const k of KEYS) {
      const d = saved[k];
      if (d) Object.defineProperty(globalThis, k, d);
      else delete (globalThis as Record<string, unknown>)[k];
      delete saved[k];
    }
  });

  /** Boxes of one entity `e` whose slot is body then these part names, with `els` by testid. */
  const measure = (
    parts: string[],
    els: Record<string, Fake[]>,
    zoom = 1,
    effects: unknown[] = [],
  ) => {
    install({ e: [host(rect(10, 20, 100, 50))], ...els }, zoom);
    const b = installBridge();
    bridgeDrew({
      scene: {
        layers: {
          world: [],
          ground: [],
          paintedForest: [],
          ambiance: [],
          objects: [
            {
              id: "e",
              slot: [
                { part: "body", visual: "v" },
                ...parts.map((p) => ({ part: p, visual: "v" })),
              ],
              traits: { effects },
            },
          ],
          air: [],
          cloudShadows: [],
          overlay: [],
        },
      } as unknown as Scene,
      quality: "standard",
      area: { w: 400, h: 800 },
    });
    return b.boxes();
  };

  test("a contain image is its content rect, centred: a 100x50 element of a 10x10 image is 50x50 at +25", () => {
    const boxes = measure(["body"], {
      "e/body": [part(rect(110, 70, 100, 50), img(rect(110, 70, 100, 50), [10, 10]))],
    });
    expect(boxes["e/body"]).toEqual({ x: 125, y: 50, w: 50, h: 50 });
  });

  test("a contain image is placed by objectPosition: 0% 100% in a 50x100 element puts the 50x50 content at the bottom", () => {
    const boxes = measure(["body"], {
      "e/body": [
        part(rect(10, 20, 50, 100), img(rect(10, 20, 50, 100), [10, 10], "contain", "0% 100%")),
      ],
    });
    expect(boxes["e/body"]).toEqual({ x: 0, y: 50, w: 50, h: 50 });
  });

  test("a fill image is its own rect", () => {
    const boxes = measure(["body"], {
      "e/body": [part(rect(30, 60, 40, 30), img(rect(30, 60, 40, 30), [10, 10], "fill"))],
    });
    expect(boxes["e/body"]).toEqual({ x: 20, y: 40, w: 40, h: 30 });
  });

  test("the img is the element itself when the element is an IMG", () => {
    const boxes = measure(["body"], { "e/body": [img(rect(110, 70, 100, 50), [10, 10])] });
    expect(boxes["e/body"]).toEqual({ x: 125, y: 50, w: 50, h: 50 });
  });

  test("two front parts are e/front and e/front#1, in DOM order, and the :old copy is ignored", () => {
    const a = part(rect(10, 20, 20, 20), img(rect(10, 20, 20, 20), [10, 10]));
    const b = part(rect(50, 60, 10, 10), img(rect(50, 60, 10, 10), [10, 10]));
    const boxes = measure(["front", "front"], {
      "e/front": [a, b],
      "e/front:old": [part(rect(0, 0, 99, 99))],
    });
    expect(boxes["e/front"]).toEqual({ x: 0, y: 0, w: 20, h: 20 });
    expect(boxes["e/front#1"]).toEqual({ x: 40, y: 40, w: 10, h: 10 });
    expect(Object.keys(boxes).filter((k) => k.startsWith("e/"))).toEqual(["e/front", "e/front#1"]);
  });

  test("an element with no img (the vector site) is its own rect", () => {
    const boxes = measure(["site"], { "e/site": [part(rect(40, 30, 16, 12))] });
    expect(boxes["e/site"]).toEqual({ x: 30, y: 10, w: 16, h: 12 });
  });

  test("any other objectFit throws: cover", () => {
    expect(() =>
      measure(["body"], {
        "e/body": [part(rect(10, 20, 50, 100), img(rect(10, 20, 50, 100), [10, 10], "cover"))],
      }),
    ).toThrow(/cover/);
  });

  test("a camera zoom of 2 halves the box: the 50x50 content measured at 100x100 screen px", () => {
    const boxes = measure(
      ["body"],
      { "e/body": [part(rect(110, 70, 200, 100), img(rect(110, 70, 200, 100), [10, 10]))] },
      2,
    );
    expect(boxes["e/body"]).toEqual({ x: 75, y: 25, w: 50, h: 50 });
  });

  test("an image with no natural size yet throws, never a NaN box", () => {
    expect(() =>
      measure(["body"], {
        "e/body": [part(rect(10, 20, 50, 100), img(rect(10, 20, 50, 100), [0, 0]))],
      }),
    ).toThrow(/natural size/);
  });

  test("an objectPosition that is not two percentages throws", () => {
    expect(() =>
      measure(["body"], {
        "e/body": [
          part(rect(10, 20, 50, 100), img(rect(10, 20, 50, 100), [10, 10], "contain", "10px 5px")),
        ],
      }),
    ).toThrow(/objectPosition/);
  });

  test("a zero-size part element is absent, and does not shift the #n of the next", () => {
    // a hidden element has no natural size either: it must be dropped before it is measured
    const hidden = part(rect(0, 0, 0, 0), img(rect(0, 0, 0, 0), [0, 0]));
    const shown = part(rect(50, 60, 10, 10), img(rect(50, 60, 10, 10), [10, 10]));
    const boxes = measure(["front", "front"], { "e/front": [hidden, shown] });
    expect(boxes["e/front"]).toEqual({ x: 40, y: 40, w: 10, h: 10 });
    expect(boxes["e/front#1"]).toBeUndefined();
  });

  test("an effect candidate of kind sheet is measured as e/<use>; a candidate of another kind is not", () => {
    const boxes = measure(
      [],
      {
        "e/burst.reveal": [part(rect(30, 40, 20, 20), img(rect(30, 40, 20, 20), [10, 10]))],
        "e/glow": [part(rect(0, 0, 9, 9))],
      },
      1,
      [
        { use: "burst.reveal", kind: "sheet" },
        { use: "glow", kind: "overlay" },
      ],
    );
    expect(boxes["e/burst.reveal"]).toEqual({ x: 20, y: 20, w: 20, h: 20 });
    expect(boxes["e/glow"]).toBeUndefined();
  });

  test("the host box keeps its behaviour: the entity element's rect over the camera's", () => {
    const boxes = measure([], {});
    expect(boxes.e).toEqual({ x: 0, y: 0, w: 100, h: 50 });
  });

  // G7-23: the plan's actors are hosts of their own, found by actor id (kinds/Actor.tsx testID, layers/Air.tsx)
  // The fixture is a hand-made plan: __tests__/fixtures/engine/png/wave-plan-day.json
  test("boxes() holds each drawn wave actor's host box by its id, and leaves out a zero-size host", () => {
    const wave = JSON.parse(
      fs.readFileSync(path.join(__dirname, "fixtures/engine/png/wave-plan-day.json"), "utf8"),
    ) as WavePlan;
    // the camera is at (10, 20) at zoom 2: a host at (30, 60) of 100 x 200 is {10, 20, 50, 100} in map dp
    install(
      {
        "trader:smith": [host(rect(30, 60, 100, 200))],
        "air:birds@0,0": [host(rect(50, 40, 20, 10))],
        "animal:dragon@2,2": [host(rect(0, 0, 0, 0))],
      },
      2,
    );
    const b = installBridge();
    bridgeDrew({
      scene: {
        layers: Object.fromEntries(LAYERS.map((l) => [l, []])),
      } as unknown as Scene,
      quality: "standard",
      area: { w: 400, h: 800 },
      wave,
    });
    expect(b.boxes()).toEqual({
      "trader:smith": { x: 10, y: 20, w: 50, h: 100 },
      "air:birds@0,0": { x: 20, y: 10, w: 10, h: 5 },
    });
  });
});
