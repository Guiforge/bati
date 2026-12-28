import assert from "node:assert/strict";
import { act, render, screen } from "@testing-library/react-native";
import { Image, StyleSheet } from "react-native";
import { makeMutable, useAnimatedStyle } from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import { Actor, PlanActor } from "@/components/village/engine/kinds/Actor";
import { type Doors, DoorsContext } from "@/components/village/engine/kinds/doors";
import { WALK, walkCell } from "@/src/engine/behaviour/gait";
import { TURN_MS, type WaveActor, type WaveSegment } from "@/src/engine/behaviour/plan";
import { composeScene } from "@/src/engine/scene/compose";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual("react-native-reanimated");
  return { ...actual, __esModule: true, useAnimatedStyle: jest.fn(actual.useAnimatedStyle) };
});

describe("Actor", () => {
  test("an inhabitant drawn as <role>.<pose> draws the pose sheet's painting and registers only its breath as animated style", async () => {
    const building = composeScene(villageInput(6, "day", null, "standard", 1), content, {
      shadows: content.shadowsOf,
      order: content.staticOrder(),
    }).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const sheets = content.art.actorSheets as Record<
      string,
      { idle: { frames: number }; sweeps: { day: { src: number } } }
    >;
    const role = Object.keys(sheets).find((r) => sheets[r]?.idle.frames === 1);
    assert(role);
    // G6-34 registered the rest poses as actor sheets: the pose draws its own painting, no longer the idle stand-in
    const pose = sheets[role]?.sweeps;
    assert(pose);
    const e = {
      ...building,
      id: "inhabitant:test",
      kind: "inhabitant" as const,
      slot: [{ part: "body" as const, visual: `${role}.sweeps` }],
    };
    await render(<Actor entity={e} light="day" hidden={false} />);
    const host = screen.getByTestId("inhabitant:test/body");
    const uri = (host.props.source as { uri: string }[])[0]?.uri;
    const r = Image.resolveAssetSource(pose.day.src) as { uri?: string; testUri?: string };
    expect(uri).toBe(r.uri ?? r.testUri);
    expect(useAnimatedStyle).toHaveBeenCalled();
  });

  test("the cook and Tiggy's pose leans as a tug of war, any other pose only breathes", async () => {
    const building = composeScene(villageInput(6, "day", null, "standard", 1), content, {
      shadows: content.shadowsOf,
      order: content.staticOrder(),
    }).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const role = Object.keys(content.art.actorSheets)[0];
    const moves = async (pose: string) => {
      const e = {
        ...building,
        id: `inhabitant:${pose}`,
        kind: "inhabitant" as const,
        slot: [{ part: "body" as const, visual: `${role}.${pose}` }],
      };
      jest.mocked(useAnimatedStyle).mockClear();
      await render(<Actor entity={e} light="day" hidden={false} />);
      return jest
        .mocked(useAnimatedStyle)
        .mock.calls.flatMap(([style]) => (style() as { transform?: object[] }).transform ?? [])
        .flatMap(Object.keys);
    };
    expect(await moves("dog_thief")).toContain("skewX");
    expect(await moves("sweeps")).not.toContain("skewX");
  });

  test("the tug of war holds the feet still: the shift undoes the lean at the painting's ground point", async () => {
    const building = composeScene(villageInput(6, "day", null, "standard", 1), content, {
      shadows: content.shadowsOf,
      order: content.staticOrder(),
    }).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const role = Object.keys(content.art.actorSheets)[0];
    const e = {
      ...building,
      id: "inhabitant:tug",
      kind: "inhabitant" as const,
      pose: { x: 0, y: 0, w: 96, h: 96 },
      slot: [{ part: "body" as const, visual: `${role}.dog_thief` }],
    };
    const doors = { t: { get: () => 3000 }, startMs: 0, stops: {}, effects: new Set() };
    jest.mocked(useAnimatedStyle).mockClear();
    await render(
      <DoorsContext.Provider value={doors as unknown as Doors}>
        <Actor entity={e} light="day" hidden={false} />
      </DoorsContext.Provider>,
    );
    const move = Object.assign(
      {},
      ...jest
        .mocked(useAnimatedStyle)
        .mock.calls.flatMap(([style]) => (style() as { transform?: object[] }).transform ?? []),
    ) as { translateX: number; skewX: string };
    const lean = Math.tan((Number.parseFloat(move.skewX) * Math.PI) / 180);
    expect(Math.abs(lean)).toBeGreaterThan(0.02);
    // the ground point, 600 of the painting's 768 px, lies 21 dp above the bottom edge the host pivots on
    expect(move.translateX - lean * 21).toBeCloseTo(0, 6);
  });

  const seg = (o: Partial<WaveSegment>): WaveSegment => ({
    state: "walk",
    from: [0, 0],
    to: [0, 0],
    t0: 0,
    durationMs: 1000,
    rank: 0,
    rankFrom: 0,
    ...o,
  });
  const smith = (segments: WaveSegment[]): WaveActor => ({
    id: "trader:smith",
    kind: "trader",
    configId: "smith",
    steps: [],
    segments,
  });
  /** The transforms the smith's host and its strip are given at `now`, flattened. */
  const drawnAt = async (segments: WaveSegment[], now: number) => {
    const t = { get: () => now } as Parameters<typeof PlanActor>[0]["t"];
    const { unmount } = await render(
      <PlanActor actor={smith(segments)} seg={0} startMs={0} t={t} light="day" />,
    );
    const styleOf = (id: string) => {
      const { style, jestAnimatedStyle } = screen.getByTestId(id, { hidden: true }).props as {
        style: unknown;
        jestAnimatedStyle?: { value: object };
      };
      const flat = { ...StyleSheet.flatten(style as never), ...jestAnimatedStyle?.value } as {
        transform?: object[];
        width: number;
        overflow?: string;
      };
      return {
        ...flat,
        ...(Object.assign({}, ...(flat.transform ?? [])) as Record<string, number>),
        animated: Object.keys(jestAnimatedStyle?.value ?? {}).length > 0,
      };
    };
    const out = {
      host: styleOf("trader:smith"),
      body: styleOf("trader:smith/body"),
    } as unknown as {
      host: Record<"scaleX" | "translateY" | "width", number> & {
        rotate: string;
        overflow: string;
        animated: boolean;
      };
      body: Record<"translateX" | "width", number> & { animated: boolean };
    };
    await unmount();
    return out;
  };

  test("a drawn walk cuts to its other side at once; a figure at a stop swings to it over TURN_MS", async () => {
    const back = [seg({ to: [24, 0] }), seg({ from: [24, 0], t0: 1000 })];
    expect((await drawnAt(back, 999)).host.scaleX).toBe(1);
    expect((await drawnAt(back, 1001)).host.scaleX).toBe(-1);
    // the stop looks the other way: the walk's end cuts to it too, then the resting figure turns at its ease
    const stop = [
      seg({ from: [24, 0] }),
      seg({ state: "act", t0: 1000 }),
      seg({ state: "act", t0: 2000, face: -1 }),
    ];
    expect((await drawnAt(stop, 999)).host.scaleX).toBe(-1);
    expect((await drawnAt(stop, 1001)).host.scaleX).toBe(1);
    expect((await drawnAt(stop, 2000 + TURN_MS / 4)).host.scaleX).toBeCloseTo(0.5, 6);
    expect((await drawnAt(stop, 2000 + TURN_MS)).host.scaleX).toBe(-1);
  });

  test("a walker slides its one strip to the pose of its ground, clipped to a cell, with no bob and no lean", async () => {
    const walk = [
      seg({ to: [34, 0], durationMs: 2000 }),
      seg({ state: "act", t0: 2000, from: [34, 0], to: [34, 0] }),
    ];
    for (const now of [0, 300, 700, 1100, 1999]) {
      const { host, body } = await drawnAt(walk, now);
      const cell = walkCell(walk[0], now);
      expect(cell).toBeGreaterThanOrEqual(WALK.front);
      expect(body.translateX).toBeCloseTo(-cell * host.width, 4);
      expect(body.width).toBeCloseTo(WALK.frames * host.width, 4);
      expect([host.translateY, host.rotate, host.overflow]).toEqual([0, "0deg", "hidden"]);
    }
    expect((await drawnAt(walk, 2500)).body.translateX).toBeCloseTo(-WALK.rest, 4);
  });

  test("a trader that neither walks nor works all wave has no animated style; a worker breathes, its strip still", async () => {
    const act = seg({ state: "act", to: [5, 7], from: [5, 7], face: -1 });
    const still = await drawnAt([act], 500);
    expect([still.host.animated, still.body.animated]).toEqual([false, false]);
    expect([still.host.scaleX, still.host.translateY]).toEqual([-1, 7]);
    const works = await drawnAt([{ ...act, work: true }], 500);
    expect([works.host.animated, works.body.animated]).toEqual([true, false]);
  });

  test("a trader that walked one wave and stands the next is drawn at rest where it stands, on the same hosts", async () => {
    const t = makeMutable(500);
    const at = (s: WaveSegment) => (
      <PlanActor actor={smith([s])} seg={0} startMs={0} t={t} light="day" />
    );
    const { rerender } = await render(at(seg({ to: [24, 0] })));
    // a plain style carries its own transform; an animated one leaves the last word to the worklet
    const plain = (id: string) =>
      (
        StyleSheet.flatten(screen.getByTestId(id, { hidden: true }).props.style as never) as {
          transform?: object[];
        }
      ).transform;
    const walking = ["trader:smith", "trader:smith/body"].map(plain);
    await rerender(at(seg({ state: "act", to: [5, 7], from: [5, 7], face: -1 })));
    // the worklet restarts on the new wave at the next frame
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    // the animated values are what the phone shows, over any plain style: they must be the wave's, not the walk's last
    const shown = (id: string) => {
      const { jestAnimatedStyle } = screen.getByTestId(id, { hidden: true }).props as {
        jestAnimatedStyle: { value: { transform: Record<string, number>[] } };
      };
      return Object.assign({}, ...jestAnimatedStyle.value.transform);
    };
    expect(shown("trader:smith")).toMatchObject({ translateX: 5, translateY: 7, scaleX: -1 });
    expect(shown("trader:smith/body").translateX).toBeCloseTo(-WALK.rest, 6);
    expect(["trader:smith", "trader:smith/body"].map(plain)).toEqual(walking);
  });
});
