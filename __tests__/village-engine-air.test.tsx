// G6-32: the air actors (birds by day, fireflies by night) and the door glows of a night wave, drawn from the WavePlan.
// The map runs under the dev bridge (the clock moves by hand), as in village-engine-render-audit.
import { PARKED } from "@/src/engine/scene/parked";
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as content from "@/components/village/engine/content";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { gestureOf, gestureTransform } from "@/src/engine/behaviour/gestures";
import { pointAt, type WavePlan, type WaveSegment } from "@/src/engine/behaviour/plan";
import type { Scene } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const IMAGE = "ViewManagerAdapter_ExpoImage";
const AREA = { w: 411, h: 914 };
type Host = { type: string; props: Record<string, unknown>; children: (Host | string)[] | null };
const hostsUnder = (n: Host | string | null, out: Host[] = []): Host[] => {
  if (n === null || typeof n === "string") return out;
  out.push(n);
  for (const c of n.children ?? []) hostsUnder(c, out);
  return out;
};
const treeHosts = (): Host[] => {
  const j = screen.toJSON();
  return ((Array.isArray(j) ? j : [j]) as Host[]).flatMap((r) => hostsUnder(r));
};

// The wave of the second boundary starts at 15000 on the clock; the clock stands at 16000 after the set-up.
const CLOCK_AFTER_SETUP = 16000;
type Live = { plan: WavePlan; scene: Scene; clock: { now: number } };
let bridge: ReturnType<typeof installBridge> | undefined;

async function mountLive(n: number, light: "day" | "night"): Promise<Live> {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  bridge = installBridge();
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  await render(
    <GestureHandlerRootView>
      <VillageMap
        input={villageInput(n, light, null, "rich", 1)}
        life={{ focused: true, reducedMotion: false, fige: false, e2e: false, paused: false }}
      />
    </GestureHandlerRootView>,
  );
  await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: AREA.w, height: AREA.h } },
  });
  const images = screen.root?.queryAll((x) => x.type === IMAGE, { includeSelf: true }) ?? [];
  for (const h of images) await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await act(async () => {});
  await act(async () => {
    await bridge?.advanceTime(CLOCK_AFTER_SETUP);
  });
  await act(() => {
    jest.advanceTimersByTime(450);
  });
  const { wave, scene } = (bridge as NonNullable<typeof bridge>).state();
  assert(wave);
  return { plan: wave, scene, clock: { now: CLOCK_AFTER_SETUP } };
}
const goTo = async (m: Live, abs: number) => {
  assert(abs >= m.clock.now);
  await act(async () => {
    await bridge?.advanceTime(abs - m.clock.now);
  });
  m.clock.now = abs;
};
const unmountLive = () => {
  uninstallBridge();
  bridge = undefined;
  jest.useRealTimers();
};

const hostsWithId = (id: string) => treeHosts().filter((h) => h.props.testID === id);
const airOf = (m: Live) => m.plan.actors.filter((a) => a.kind === "air");

describe("level 12 day, the birds", () => {
  // the crossing still exists, parked for the owner (parked.ts PARKED.life): un-park it for these tests
  beforeAll(() => PARKED.life.delete("birds"));
  afterAll(() => PARKED.life.add("birds"));
  let m: Live;
  beforeEach(async () => {
    m = await mountLive(12, "day");
  });
  afterEach(unmountLive);

  test("every air actor of the wave is exactly one host and they are birds", () => {
    const air = airOf(m);
    expect(air.length).toBeGreaterThan(0);
    expect([...new Set(air.map((a) => a.configId))]).toEqual(["birds"]);
    expect(air.map((a) => hostsWithId(a.id).length)).toEqual(air.map(() => 1));
  });

  test("a trader actor host holds its shadow and its body image only, gestures add no host", () => {
    const traders = m.plan.actors.filter((a) => a.kind === "trader");
    expect(traders.length).toBeGreaterThan(0);
    for (const a of traders) {
      const hosts = hostsWithId(a.id);
      expect(hosts).toHaveLength(1);
      expect(
        (hosts[0]?.children ?? []).map((c) => (typeof c === "string" ? c : c.props.testID)),
      ).toEqual([`${a.id}/shadow`, `${a.id}/body`]);
    }
  });

  const transformOf = (id: string) => {
    const style = hostsWithId(id)[0]?.props.jestAnimatedStyle as
      | { value: { transform?: Record<string, number | string>[] } }
      | undefined;
    assert(style);
    return style.value.transform ?? [];
  };

  // the bird sheet is painted facing right: a crossing going left is mirrored, going right is not
  test("a crossing bird is mirrored exactly when it flies left", async () => {
    const bird = airOf(m)[0];
    assert(bird);
    const seg = bird.segments[0];
    assert(seg);
    await goTo(m, m.plan.startMs + Math.max(seg.t0 + 100, m.clock.now - m.plan.startMs + 50));
    const scaleX = Object.assign({}, ...transformOf(bird.id)).scaleX;
    expect(scaleX).toBe(seg.to[0] < seg.from[0] ? -1 : 1);
  });

  // G8L-19c, WOW-CHECKLIST rule 5: a work gesture tilted the whole painted figure; a trader at work stands still
  // until painted work poses exist (G6-33's gestures still drive a step)
  test("a trader's worklet keeps a figure at work still: no gesture inside a work act", async () => {
    const picks = m.plan.actors
      .filter((a) => a.kind === "trader")
      .flatMap((actor) =>
        actor.segments
          .filter((s) => s.state === "act" && s.work && s.durationMs > 1000)
          .map((seg) => ({
            actor,
            seg,
            at: Math.max(seg.t0 + 500, m.clock.now - m.plan.startMs + 50),
          }))
          .filter((p) => p.at < p.seg.t0 + p.seg.durationMs - 300)
          .filter((p) => {
            const g = gestureTransform(gestureOf(content, p.actor.configId), p.seg, p.at);
            return g.rotate !== 0 || g.scale !== 1 || g.translateY !== 0;
          }),
      )
      .sort((a, b) => a.at - b.at);
    const pick = picks[0];
    assert(pick);
    const want = gestureTransform(gestureOf(content, pick.actor.configId), pick.seg, pick.at);
    expect(want.rotate !== 0 || want.scale !== 1 || want.translateY !== 0).toBe(true);
    await goTo(m, m.plan.startMs + pick.at);
    const tr = transformOf(pick.actor.id);
    const point = pointAt(pick.actor, pick.at);
    expect(tr).toHaveLength(6);
    expect(tr[1]?.translateY).toBeCloseTo(point[1], 3);
    expect(tr[2]).toEqual({ rotate: "0deg" });
    expect(tr[3]).toEqual({ scale: 1 });
  });
});

describe("level 12 night, the fireflies", () => {
  let m: Live;
  beforeEach(async () => {
    m = await mountLive(12, "night");
  });
  afterEach(unmountLive);

  // G8L-19c, WOW-CHECKLIST rule 2: a flier with no night painting was a code-drawn dot; the night has none
  test("the night has no air actor: fireflies were dots", () => {
    expect(airOf(m)).toEqual([]);
  });
});

describe("by night, the door glows", () => {
  let m: Live;
  afterEach(unmountLive);

  const doorSegs = (): { door: string; seg: WaveSegment }[] =>
    m.plan.actors.flatMap((a) =>
      a.segments.flatMap((seg) => (seg.door ? [{ door: String(seg.door), seg }] : [])),
    );
  const buildingHost = (configId: string) => {
    const e = m.scene.layers.objects.find((x) => x.kind === "building" && x.configId === configId);
    assert(e);
    const host = hostsWithId(e.id)[0];
    assert(host);
    return { id: e.id, host };
  };
  const scaleOf = (id: string): number => {
    const style = hostsWithId(`${id}/door`)[0]?.props.jestAnimatedStyle as
      | { value: { transform?: Record<string, number>[] } }
      | undefined;
    assert(style);
    return Object.assign({}, ...(style.value.transform ?? [])).scale as number;
  };
  const absOf = (s: WaveSegment): [number, number] => [
    m.plan.startMs + s.t0,
    m.plan.startMs + s.t0 + s.durationMs,
  ];

  test("a building with a door stop mounts its glow as its last child for the whole wave", async () => {
    m = await mountLive(12, "night");
    const doors = [...new Set(doorSegs().map((d) => d.door))];
    expect(doors.length).toBeGreaterThan(0);
    const lastIs = () => {
      for (const d of doors) {
        const { id, host } = buildingHost(d);
        const last = host.children?.at(-1);
        expect(typeof last === "string" ? last : last?.props.testID).toBe(`${id}/door`);
      }
    };
    lastIs();
    // the wave's last millisecond: still mounted, whether or not a stop is running
    await goTo(m, m.plan.startMs + 14999);
    lastIs();
  });

  test("a building with no door stop in the wave has no glow host", async () => {
    m = await mountLive(12, "night");
    expect(doorSegs().length).toBeGreaterThan(0);
    const lit = new Set(doorSegs().map((d) => d.door));
    const others = m.scene.layers.objects.filter(
      (e) => e.kind === "building" && !lit.has(e.configId),
    );
    expect(others.length).toBeGreaterThan(0);
    for (const e of others) expect(hostsWithId(`${e.id}/door`)).toHaveLength(0);
  });

  test("the glow's scale is 1 inside a door stop of its building and 0 outside", async () => {
    // level 6: since the walks were slowed (2026-12-27) nobody reaches or leaves a door in this wave at level 12
    m = await mountLive(6, "night");
    const segs = doorSegs();
    expect(segs.length).toBeGreaterThan(0);
    const inStop = (door: string, t: number) =>
      segs.some((d) => d.door === door && absOf(d.seg)[0] <= t && t < absOf(d.seg)[1]);
    // a stop still ahead of the clock, with a moment before it that no stop of the building covers
    const pick = segs
      .map((d) => ({
        ...d,
        inside: (absOf(d.seg)[0] + absOf(d.seg)[1]) / 2,
        out: absOf(d.seg)[0] - 1,
      }))
      .filter((d) => d.out >= m.clock.now && !inStop(d.door, d.out))
      .sort((a, b) => a.inside - b.inside)[0];
    assert(pick);
    const { id } = buildingHost(pick.door);
    await goTo(m, pick.out);
    expect(scaleOf(id)).toBe(0);
    await goTo(m, pick.inside);
    expect(scaleOf(id)).toBe(1);
  });
});
