import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react-native";
import { processColor, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as Reanimated from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import {
  ECHANGE_MS,
  LUMIERES_MS,
  type MomentKind,
  type MomentPose,
  momentMs,
  pose,
  RANG_MS,
  STADE_MS,
  swapAt,
} from "@/components/village/engine/runtime/moment";
import type { ClockModes } from "@/components/village/engine/runtime/useClock";
import { useGrowth } from "@/components/village/engine/runtime/useGrowth";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { rawColors } from "@/constants/rawColors";
import { project } from "@/src/engine/core/projection";
import { MOMENT_COSTS } from "@/src/engine/scene/costs";
import type { BuildingId, SceneInput } from "@/src/engine/scene/types";
import type { VillageEvent } from "@/src/village/events";
import { sceneOf, villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/src/sounds", () => ({ playHit: jest.fn(), setVillage: jest.fn() }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

type Animated = { opacity?: number; transform?: Record<string, number>[] };
const animatedStyle = Reanimated.getAnimatedStyle as unknown as (c: {
  props: Record<string, unknown>;
}) => Animated;

const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

// ---- the fixture: the forge at village level 6. Rank 2 -> 3 crosses a stage (rough -> solid); rank 3 -> 4 stays in solid.
const ID: BuildingId = "forge";
const ENTITY = `building:${ID}`;
const BASE = villageInput(6, "day", null, "standard", 1);
const inputAt = (
  drawn: Partial<Record<BuildingId, number>>,
  levels: Partial<Record<BuildingId, number>> = drawn,
): SceneInput => ({
  ...BASE,
  drawn: { ...BASE.drawn, ...drawn },
  village: { ...BASE.village, buildings: { ...BASE.village.buildings, ...levels } },
});
const STAGE_OLD = inputAt({ forge: 2 }, { forge: 3 });
const STAGE_NEW = inputAt({ forge: 3 });
const RANK_OLD = inputAt({ forge: 3 }, { forge: 4 });
const RANK_NEW = inputAt({ forge: 4 });
const stageClaim = (ids: readonly BuildingId[] = [ID], stages = ids): Claim => ({
  type: "claimRequested",
  ids,
  via: "map",
  stages,
});
type Claim = Extract<VillageEvent, { type: "claimRequested" }>;
const RANK_CLAIM = stageClaim([ID], []);

// The camera glide (120) and the site (580) come first: the moment step starts 700 ms after the claim.
const MOMENT_AT = 700;
// Reanimated's jest timing steps in ~16 ms frames: a sample may sit one or two frames off its nominal time.
const FRAME = 34;

const onClaim = jest.fn();
const OFF: ClockModes = {
  focused: false,
  reducedMotion: false,
  fige: false,
  e2e: false,
  paused: false,
};
const tree = (
  input: SceneInput,
  request: Claim | undefined,
  extra: { moment?: boolean; life?: ClockModes } = {},
) => (
  <GestureHandlerRootView>
    <VillageMap
      input={input}
      growth={request && { request, onClaim }}
      moment={extra.moment}
      life={extra.life}
    />
  </GestureHandlerRootView>
);

let elapsed = 0;
/** Mounts the map and starts the claim; time 0 is the claim. */
async function mountMap(
  input: SceneInput,
  request: Claim,
  extra: { moment?: boolean; life?: ClockModes } = { moment: true },
) {
  elapsed = 0;
  const r = await render(tree(input, request, extra));
  return { ...r, input, request, extra };
}
/** Advances to this many ms after the moment step starts. */
async function atMoment(ms: number) {
  const target = MOMENT_AT + ms;
  await advance(target - elapsed);
  elapsed = target;
}

const el = (id: string) => screen.getByTestId(id, { hidden: true });
const momentIds = () =>
  screen
    .queryAllByTestId(/^moment\//, { hidden: true })
    .map((n) => n.props.testID as string)
    .sort();
const uriOfBody = (entity: string) => {
  const src = el(`${entity}/body`).props.source as { uri: string }[];
  return src[0]?.uri;
};
const bodyUri = () => uriOfBody(ENTITY);
/** The body uri an input draws, on a map with no growth. */
async function drawnUri(input: SceneInput, entity = ENTITY) {
  const r = await render(tree(input, undefined));
  const uri = uriOfBody(entity);
  await r.unmount();
  return uri;
}
const scaleOf = (s: Animated) => s.transform?.find((x) => "scale" in x)?.scale ?? 1;
const sampled = (t: number) => {
  const out: number[] = [];
  for (let u = Math.max(0, t - FRAME); u <= t + FRAME; u += 4) out.push(u);
  return [...out, t];
};
/** The value is what the pose has within a frame or two of `t`. */
function expectNearPose(
  actual: number,
  kind: MomentKind,
  t: number,
  pick: (p: MomentPose) => number,
) {
  const values = sampled(t).map((u) => pick(pose(u, kind)));
  expect(actual).toBeGreaterThanOrEqual(Math.min(...values) - 1e-6);
  expect(actual).toBeLessThanOrEqual(Math.max(...values) + 1e-6);
}
type Instance = ReturnType<typeof el>;
const isImage = (n: Instance) => n.props.source !== undefined && n.props.contentFit !== undefined;
/** Every expo-image under a host, in tree order. */
const imagesIn = (host: Instance): Instance[] =>
  host.children.flatMap((c) =>
    typeof c === "string" ? [] : [...(isImage(c) ? [c] : []), ...imagesIn(c)],
  );
// The ink silhouette pops from the foot and never below 1, so it always covers the colour body (questions/G6-30.md).
const inkScale = (p: MomentPose) => (p.old ? 1 : Math.max(1, p.scale));

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  jest.clearAllMocks();
  villageRuntime.camera = undefined;
});
afterEach(() => {
  jest.useRealTimers();
});

describe("the fixture", () => {
  test("the forge's body changes with the stage (rank 2 to 3) and not inside it (rank 3 to 4)", async () => {
    const uris = [];
    for (const input of [STAGE_OLD, STAGE_NEW, RANK_OLD, RANK_NEW])
      uris.push(await drawnUri(input));
    expect(uris[0]).toEqual(expect.stringContaining("rough"));
    expect(uris[1]).toEqual(expect.stringContaining("solid"));
    expect(uris[0]).not.toEqual(uris[1]);
    expect(uris[2]).toEqual(uris[3]);
  });
});

describe("the moment's clock and pose", () => {
  test("the durations and the swap instants", () => {
    expect([STADE_MS, RANG_MS, ECHANGE_MS, LUMIERES_MS]).toEqual([1000, 450, 270, 450]);
    expect([momentMs("stage"), momentMs("rank")]).toEqual([1000, 450]);
    expect([swapAt("stage"), swapAt("rank")]).toEqual([270, 0]);
  });

  const E = {
    light: 0,
    lightScale: 1,
    ink: 0,
    old: false,
    scale: 1,
    lights: 1,
    dust: 0,
    dustScale: 1,
  };
  const stage: [number, Partial<MomentPose>][] = [
    [0, { lightScale: 0.6, old: true, scale: 0, lights: 0, dustScale: 1.25 }],
    [100, { light: 1, lightScale: 0.8, ink: 1, old: true, scale: 0, lights: 0, dustScale: 1.25 }],
    [270, { light: 1, ink: 1, scale: 0.88, lights: 0, dust: 1 }],
    [410, { light: 1, ink: 1, scale: 1.06, lights: 0, dust: 1 }],
    [490, { light: 1, ink: 1, scale: 1, lights: 0.5, dust: 1 }],
    [600, { light: 1 - 100 / 260, ink: 1 - 100 / 260, lights: 1, dust: 1 }],
    [760, { dust: 1 }],
    [860, { dust: 0.5, dustScale: 1.125 }],
    [960, { dustScale: 1.25 }],
    [1000, { dustScale: 1.25 }],
    [1500, { dustScale: 1.25 }],
  ];
  test.each(stage)("stage pose at %i ms", (t, want) => {
    const got = pose(t, "stage");
    const full = { ...E, ...want };
    expect(got.old).toBe(full.old);
    for (const k of [
      "light",
      "lightScale",
      "ink",
      "scale",
      "lights",
      "dust",
      "dustScale",
    ] as const) {
      expect([k, got[k]]).toEqual([k, expect.closeTo(full[k], 6)]);
    }
  });

  const rank: [number, Partial<MomentPose>][] = [
    [0, { ink: 1, scale: 0 }],
    [50, { light: 0.5, ink: 1, scale: 0 }],
    [150, { light: 1, ink: 1, scale: 0.55 }],
    [250, { light: 1, ink: 1, scale: 1.05 }],
    [350, { light: 2 / 3, ink: 2 / 3 }],
    [450, {}],
    [900, {}],
  ];
  test.each(rank)("rank pose at %i ms", (t, want) => {
    const got = pose(t, "rank");
    const full = { ...E, ...want };
    expect(got.old).toBe(false);
    for (const k of [
      "light",
      "lightScale",
      "ink",
      "scale",
      "lights",
      "dust",
      "dustScale",
    ] as const) {
      expect([k, got[k]]).toEqual([k, expect.closeTo(full[k], 6)]);
    }
  });
});

describe("useGrowth moment", () => {
  const drawn = { campfire: 2 } as SceneInput["drawn"];
  const levels = { campfire: 3 } as SceneInput["village"]["buildings"];
  const claim: Claim = {
    type: "claimRequested",
    ids: ["campfire"],
    via: "map",
    stages: ["campfire"],
  };
  const mount = (moment?: boolean) =>
    renderHook(() =>
      useGrowth({ ctx: {}, moment, drawn, levels, onClaim, focus: jest.fn(), shake: jest.fn() }),
    );
  const play = async (moment?: boolean) => {
    const h = await mount(moment);
    await act(() => h.result.current.dispatch(claim));
    return h;
  };

  test("the moment is null before its step, items and a clock run 0 to 1000 during it, null after", async () => {
    const h = await play(true);
    await advance(650);
    expect(h.result.current.moment).toBeNull();
    await advance(100); // 50 ms into the moment
    const m = h.result.current.moment;
    expect(m?.items).toEqual([{ id: "campfire", kind: "stage" }]);
    expect(m?.t.get()).toBeGreaterThanOrEqual(0);
    expect(m?.t.get()).toBeLessThanOrEqual(50 + FRAME);
    await advance(450); // 500 ms in
    expect(Math.abs((h.result.current.moment?.t.get() ?? -1000) - 500)).toBeLessThanOrEqual(FRAME);
    await advance(450); // 950 ms in
    expect(h.result.current.moment?.t.get()).toBeGreaterThan(900);
    expect(h.result.current.moment?.t.get()).toBeLessThanOrEqual(1000);
    await advance(100);
    expect(h.result.current.moment).toBeNull();
  });

  test("a rank claim runs a 450 ms clock", async () => {
    const h = await mount(true);
    await act(() => h.result.current.dispatch({ ...claim, stages: [] }));
    await advance(MOMENT_AT + 200);
    expect(h.result.current.moment?.items).toEqual([{ id: "campfire", kind: "rank" }]);
    expect(Math.abs((h.result.current.moment?.t.get() ?? -1000) - 200)).toBeLessThanOrEqual(FRAME);
    await advance(300);
    expect(h.result.current.moment).toBeNull();
  });

  test("the played building is drawn at its new level and loses its scaffold at the swap", async () => {
    const h = await play(true);
    await advance(MOMENT_AT + 100);
    expect(h.result.current.drawn?.campfire).toBe(2);
    expect(h.result.current.view?.sites).toEqual(["campfire"]);
    await advance(ECHANGE_MS - 100 + FRAME);
    expect(h.result.current.drawn?.campfire).toBe(3);
    expect(h.result.current.view?.sites).toEqual([]);
  });

  test("a skip before the swap draws the new level at once and clears the scaffold", async () => {
    const h = await play(true);
    await advance(MOMENT_AT + 100);
    await act(() => h.result.current.dispatch({ type: "skip" }));
    expect(h.result.current.moment).toBeNull();
    expect(h.result.current.drawn?.campfire).toBe(3);
    expect(h.result.current.view?.sites).toEqual([]);
  });

  test("a skip during the site step, before any moment, still draws the new level and clears the scaffold", async () => {
    const h = await play(true);
    await advance(300);
    await act(() => h.result.current.dispatch({ type: "skip" }));
    expect(h.result.current.moment).toBeNull();
    expect(h.result.current.drawn?.campfire).toBe(3);
    expect(h.result.current.view?.sites ?? []).toEqual([]);
  });

  test.each([undefined, false])(
    "moment %s: the moment is null at every step of the growth",
    async (flag) => {
      const h = await play(flag);
      for (let i = 0; i < 40; i++) {
        await advance(100);
        expect(h.result.current.moment).toBeNull();
      }
    },
  );
});

describe("VillageMap stage moment", () => {
  const TIMES = [0, 100, 270, 410, 490, 600, 760, 960];

  test("the hosts mount with the moment step and carry the pose of the moment clock", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await advance(MOMENT_AT - 50);
    elapsed = MOMENT_AT - 50;
    expect(momentIds()).toEqual([]);
    for (const t of TIMES) {
      await atMoment(t);
      const light = animatedStyle(el(`moment/${ENTITY}/light`) as never);
      expectNearPose(light.opacity ?? Number.NaN, "stage", t, (p) => p.light);
      expectNearPose(scaleOf(light), "stage", t, (p) => p.lightScale);
      const ink = animatedStyle(el(`moment/${ENTITY}/ink`) as never);
      expectNearPose(ink.opacity ?? Number.NaN, "stage", t, (p) => p.ink);
      expectNearPose(scaleOf(ink), "stage", t, inkScale);
      const lit = animatedStyle(el(`moment/${ENTITY}/lights`) as never);
      expectNearPose(lit.opacity ?? Number.NaN, "stage", t, (p) => p.lights * p.ink);
    }
  });

  test("the ink overshoots after the swap: scale above 1 near 410 ms, back to 1 by 490", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(ECHANGE_MS + 20);
    expect(scaleOf(animatedStyle(el(`moment/${ENTITY}/ink`) as never))).toBe(1);
    expect(StyleSheet.flatten(el(`moment/${ENTITY}/ink`).props.style).transformOrigin).toBe(
      "50% 100%",
    );
    await atMoment(410);
    const s = scaleOf(animatedStyle(el(`moment/${ENTITY}/ink`) as never));
    expect(s).toBeGreaterThan(1.02);
    expect(s).toBeLessThanOrEqual(1.06 + 1e-6);
    await atMoment(520);
    expect(scaleOf(animatedStyle(el(`moment/${ENTITY}/ink`) as never))).toBeCloseTo(1, 2);
  });

  test("the old body and its scaffold stand before the swap, the new body and no scaffold after", async () => {
    const old = await drawnUri(STAGE_OLD);
    const fresh = await drawnUri(STAGE_NEW);
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(150);
    expect(bodyUri()).toEqual(old);
    expect(screen.queryByTestId(`${ENTITY}/site`, { hidden: true })).not.toBeNull();
    await atMoment(ECHANGE_MS + 80);
    expect(bodyUri()).toEqual(fresh);
    expect(bodyUri()).not.toEqual(old);
    expect(screen.queryByTestId(`${ENTITY}/site`, { hidden: true })).toBeNull();
  });

  test("the light is a sibling before the entity's host, the ink and the lights are inside it", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(100);
    const host = el(ENTITY);
    expect(within(host).queryByTestId(`moment/${ENTITY}/ink`, { hidden: true })).not.toBeNull();
    expect(within(host).queryByTestId(`moment/${ENTITY}/lights`, { hidden: true })).not.toBeNull();
    expect(within(host).queryByTestId(`moment/${ENTITY}/light`, { hidden: true })).toBeNull();
    // Outside the host and drawn earlier in the tree: behind the body.
    const json = JSON.stringify(screen.toJSON());
    const at = (id: string) => json.indexOf(`"testID":"${id}"`);
    expect(at(`moment/${ENTITY}/light`)).toBeGreaterThan(0);
    expect(at(`moment/${ENTITY}/light`)).toBeLessThan(at(ENTITY));
  });

  test("the ink host holds an ink-tinted copy of every painted part, the site included", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(100);
    const ink = el(`moment/${ENTITY}/ink`);
    const copies = imagesIn(ink);
    const painted = imagesIn(el(ENTITY)).filter(
      (i) => !copies.includes(i) && !String(i.props.testID).endsWith(":old"),
    );
    expect(painted.length).toBeGreaterThanOrEqual(2);
    expect(copies.length).toBe(painted.length);
    expect(copies.map((i) => i.props.tintColor)).toEqual(
      copies.map(() => processColor(rawColors.isoInk)),
    );
  });

  test("three dust hosts sit centred on the footprint's left, front and right corners, in the overlay layer", async () => {
    const scene = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 });
    const e = Object.values(scene.layers)
      .flat()
      .find((x) => x.kind === "building" && x.configId === ID);
    expect(e).toBeDefined();
    const [c0, c1] = e?.footprint.corner ?? [0, 0];
    const [w, d] = e?.footprint.size ?? [0, 0];
    const want = {
      left: project([c0, c1 + d]),
      front: project([c0 + w, c1 + d]),
      right: project([c0 + w, c1]),
    };
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(300);
    const overlay = within(el("layer-overlay"));
    const got: Record<string, [number, number]> = {};
    for (const corner of ["left", "front", "right"]) {
      const s = StyleSheet.flatten(
        overlay.getByTestId(`moment/${ENTITY}/dust/${corner}`, { hidden: true }).props.style,
      ) as { left: number; top: number; width: number; height: number };
      got[corner] = [s.left + s.width / 2, s.top + s.height / 2];
    }
    expect(got).toEqual({
      left: [expect.closeTo(want.left[0], 3), expect.closeTo(want.left[1], 3)],
      front: [expect.closeTo(want.front[0], 3), expect.closeTo(want.front[1], 3)],
      right: [expect.closeTo(want.right[0], 3), expect.closeTo(want.right[1], 3)],
    });
  });

  test("the dust follows the pose: opacity and scale at 300, 860 and 960 ms", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(300);
    expect(momentIds().filter((i) => i.includes("/dust/")).length).toBe(3);
    for (const t of [300, 860, 960]) {
      await atMoment(t);
      for (const corner of ["left", "front", "right"]) {
        const s = animatedStyle(el(`moment/${ENTITY}/dust/${corner}`) as never);
        expectNearPose(s.opacity ?? Number.NaN, "stage", t, (p) => p.dust);
        expectNearPose(scaleOf(s), "stage", t, (p) => p.dustScale);
      }
    }
  });

  test("no moment host remains once the moment step is over, and the new stage stays", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(500);
    expect(momentIds().length).toBeGreaterThan(0);
    await atMoment(STADE_MS + 100);
    expect(momentIds()).toEqual([]);
    expect(screen.queryByTestId(`${ENTITY}/site`, { hidden: true })).toBeNull();
  });

  test("the hosts match MOMENT_COSTS: one light, one ink, one lights, three dust", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(300);
    const count = (re: RegExp) => momentIds().filter((i) => re.test(i)).length;
    const counts = {
      light: count(/\/light$/),
      ink: count(/\/ink$/),
      lights: count(/\/lights$/),
      dust: count(/\/dust\/(left|front|right)$/),
    };
    expect(counts).toEqual({ light: 1, ink: 1, lights: 1, dust: 3 });
    expect(momentIds().length).toBe(6);
    for (const row of ["light", "ink", "lights", "dust"] as const) {
      expect([row, MOMENT_COSTS[row].hostViews, MOMENT_COSTS[row].animatedHosts]).toEqual([
        row,
        1,
        1,
      ]);
    }
    // The ink row counts its host; its images are counted per painted part, so the row itself holds none.
    expect(MOMENT_COSTS.ink.images).toBe(0);
  });
});

describe("VillageMap rank beat", () => {
  const TIMES = [0, 50, 150, 250, 350, 420];

  test("the hosts carry the rank pose, no scale other than 1 anywhere, no dust, body still", async () => {
    await mountMap(RANK_OLD, RANK_CLAIM);
    await advance(MOMENT_AT - 50);
    elapsed = MOMENT_AT - 50;
    let uri: string | undefined;
    for (const t of TIMES) {
      await atMoment(t);
      uri ??= bodyUri();
      expect(bodyUri()).toEqual(uri);
      expect(momentIds()).toEqual([`moment/${ENTITY}/ink`, `moment/${ENTITY}/light`].sort());
      const light = animatedStyle(el(`moment/${ENTITY}/light`) as never);
      expectNearPose(light.opacity ?? Number.NaN, "rank", t, (p) => p.light);
      const ink = animatedStyle(el(`moment/${ENTITY}/ink`) as never);
      expectNearPose(ink.opacity ?? Number.NaN, "rank", t, (p) => p.ink);
      expect(scaleOf(ink)).toBe(1);
      expect(StyleSheet.flatten(el(ENTITY).props.style).transform).toBeUndefined();
    }
  });

  test("the ink copies the non-body painted parts only", async () => {
    await mountMap(RANK_OLD, RANK_CLAIM);
    await atMoment(100);
    const copies = imagesIn(el(`moment/${ENTITY}/ink`));
    const painted = imagesIn(el(ENTITY)).filter(
      (i) =>
        !copies.includes(i) &&
        !String(i.props.testID).endsWith(":old") &&
        !String(i.props.testID).endsWith("/body"),
    );
    expect(painted.length).toBeGreaterThanOrEqual(1);
    expect(copies.length).toBe(painted.length);
    expect(copies.map((i) => i.props.tintColor)).toEqual(
      copies.map(() => processColor(rawColors.isoInk)),
    );
  });

  test("a rank inks only the parts it adds or changes: the gag that stays keeps its colour", async () => {
    // rank 8 -> 9: the r8 teaser leaves, gag_8 stays (gag_10 waits for rank 10 since the village repair moved its
    // gate 9 -> 10; before, gag_10 replaced gag_8 here and was the one part inked). What changes is inked: the 3 -> 4 test.
    await mountMap(inputAt({ forge: 8 }, { forge: 9 }), RANK_CLAIM);
    await atMoment(100);
    const copies = imagesIn(el(`moment/${ENTITY}/ink`));
    const painted = imagesIn(el(ENTITY)).filter(
      (i) =>
        !copies.includes(i) &&
        !String(i.props.testID).endsWith(":old") &&
        !String(i.props.testID).endsWith("/body"),
    );
    // the stage changes at rank 9 (G8L-77b): one part stays painted, gag_8, and nothing is added, so nothing is inked
    expect(painted.map((i) => JSON.stringify(i.props.source))).toEqual([
      expect.stringContaining("elements/gag_8."),
    ]);
    expect(copies.length).toBe(0);
  });

  test("the beat is over after 450 ms: no moment host, no scaffold", async () => {
    await mountMap(RANK_OLD, RANK_CLAIM);
    await atMoment(200);
    expect(momentIds().length).toBe(2);
    await atMoment(RANG_MS + 100);
    expect(momentIds()).toEqual([]);
  });
});

describe("VillageMap without a moment", () => {
  const seen = async (input: SceneInput, claim: Claim, extra: Parameters<typeof mountMap>[2]) => {
    const r = await mountMap(input, claim, extra);
    const all: string[] = [];
    for (let t = 0; t < 4000; t += 100) {
      await advance(100);
      all.push(...momentIds());
      if (onClaim.mock.calls.length > 0 && t >= 1000) break;
    }
    return { r, all };
  };

  /** What the map showed: moment hosts seen, the claims written, and the body and scaffold once the claim landed. */
  const cleanSwap = async (extra: Parameters<typeof mountMap>[2]) => {
    const old = await drawnUri(STAGE_OLD);
    const fresh = await drawnUri(STAGE_NEW);
    const { r, all } = await seen(STAGE_OLD, stageClaim(), extra);
    const claims = onClaim.mock.calls;
    await r.rerender(tree(STAGE_NEW, r.request, extra));
    await advance(16);
    return {
      all,
      claims,
      body: bodyUri() === fresh && bodyUri() !== old,
      siteGone: screen.queryByTestId(`${ENTITY}/site`, { hidden: true }) === null,
    };
  };
  const CLEAN = { all: [], claims: [[[{ id: ID, moment: "stage" }]]], body: true, siteGone: true };
  const NAME = "a clean swap, no moment host at any sample, the new stage on the first frame";

  test(`moment omitted: ${NAME}`, async () => {
    expect(await cleanSwap({ life: OFF })).toEqual(CLEAN);
  });
  test(`moment false: ${NAME}`, async () => {
    expect(await cleanSwap({ moment: false, life: OFF })).toEqual(CLEAN);
  });
  // Reduced motion already skips the moment in the reducer: a regression guard, green today.
  test(`reduced motion: ${NAME}`, async () => {
    const life = { focused: true, reducedMotion: true, fige: false, e2e: false, paused: false };
    expect(await cleanSwap({ moment: true, life })).toEqual(CLEAN);
  });

  test("the third id of a three-id claim has no host, and its new stage shows once the claim lands", async () => {
    const THREE: BuildingId[] = ["forge", "tent", "well"];
    const old = inputAt({ forge: 2, tent: 2, well: 2 }, { forge: 3, tent: 3, well: 3 });
    const next = inputAt({ forge: 3, tent: 3, well: 3 });
    const oldUri = await drawnUri(old, "building:well");
    const claim = stageClaim(THREE);
    const r = await mountMap(old, claim);
    const all: string[] = [];
    for (let t = 0; t < 8000 && onClaim.mock.calls.length === 0; t += 50) {
      await advance(50);
      all.push(...momentIds());
    }
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((i) => i.includes("building:well"))).toEqual([]);
    expect(onClaim.mock.calls[0]?.[0]).toEqual([
      { id: "forge", moment: "stage" },
      { id: "tent", moment: "stage" },
      { id: "well", moment: "swap" },
    ]);
    await r.rerender(tree(next, claim, { moment: true }));
    await advance(16);
    expect(uriOfBody("building:well")).not.toEqual(oldUri);
  });
});

describe("VillageMap touch during the moment", () => {
  test("a touch ends the growth: no moment host, the new stage drawn, no scaffold", async () => {
    await mountMap(STAGE_OLD, stageClaim());
    await atMoment(100);
    expect(momentIds().length).toBeGreaterThan(0);
    const old = bodyUri();
    await act(() => fireEvent(el("village-map"), "touchStart"));
    await advance(16);
    expect(momentIds()).toEqual([]);
    expect(bodyUri()).not.toEqual(old);
    expect(screen.queryByTestId(`${ENTITY}/site`, { hidden: true })).toBeNull();
    expect(onClaim.mock.calls).toEqual([[[{ id: ID, moment: "stage" }]]]);
  });
});

describe("the scene hands the flag down", () => {
  test("VillageScene passes moment={MOMENT_CONTRE_JOUR || RITUEL} and the ritual to the map", () => {
    const src = readFileSync("components/village/VillageScene.tsx", "utf8");
    expect(src).toContain("moment={MOMENT_CONTRE_JOUR || RITUEL}");
    expect(src).toContain("ritual={RITUEL}");
    expect(content.buildingIds).toContain(ID);
  });
});

describe("MOMENT_COSTS against what the moment mounts", () => {
  const entity = Object.values(sceneOf({ n: 6, light: "day", quality: "standard", day: 1 }).layers)
    .flat()
    .find((x) => x.kind === "building" && x.configId === ID);
  const svgsOf = (host: Instance) =>
    host.queryAll((n) => n.type === "RNSVGSvgView").map((n) => [n.props.width, n.props.height]);

  test("each row's Svg scale, box shadow, dimmed host and dimmed images are what the hosts draw at ECHANGE_MS", async () => {
    assert(entity);
    await mountMap(STAGE_OLD, stageClaim());
    await advance(MOMENT_AT - 50);
    elapsed = MOMENT_AT - 50;
    const hosts = {
      light: [`moment/${ENTITY}/light`],
      ink: [`moment/${ENTITY}/ink`],
      lights: [`moment/${ENTITY}/lights`],
      dust: ["left", "front", "right"].map((c) => `moment/${ENTITY}/dust/${c}`),
    } as const;
    type Row = keyof typeof hosts;
    const shadowed = (id: string) => Number("boxShadow" in StyleSheet.flatten(el(id).props.style));
    // lowest opacity each host reaches at the sampled instants of the moment
    const low: Record<string, number> = {};
    const read = (row: Row) => ({
      svgs: hosts[row].flatMap((id) => svgsOf(el(id))),
      shadows: hosts[row].map(shadowed),
      images: hosts[row].reduce((n, id) => n + imagesIn(el(id)).length, 0),
    });
    const snapshot = () => {
      const copies = imagesIn(el(hosts.ink[0]));
      return {
        rows: {
          light: read("light"),
          ink: read("ink"),
          lights: read("lights"),
          dust: read("dust"),
        },
        painted: imagesIn(el(ENTITY)).filter(
          (i) => !copies.includes(i) && !String(i.props.testID).endsWith(":old"),
        ).length,
      };
    };
    const sample = () => {
      for (const id of Object.values(hosts).flat()) {
        low[id] = Math.min(low[id] ?? 1, animatedStyle(el(id) as never).opacity ?? 1);
      }
    };
    let shot: ReturnType<typeof snapshot> | null = null;
    for (const t of [0, 100, ECHANGE_MS, 410, 490, 600, 760, 960]) {
      await atMoment(t);
      sample();
      if (t === ECHANGE_MS) shot = snapshot();
    }
    assert(shot);
    const { rows: at, painted } = shot;
    const R = MOMENT_COSTS;
    const pose = (k: number) => (k === 0 ? [] : [[entity.pose.w * k, entity.pose.h * k]]);
    for (const row of ["light", "lights", "dust"] as const) {
      expect([row, at[row].svgs]).toEqual([row, hosts[row].flatMap(() => pose(R[row].svgScale))]);
    }
    // svgScale 0 on the ink: none of its Svgs is pose-sized (the site copy is costed by SITE_COSTS).
    expect(R.ink.svgScale).toBe(0);
    expect(at.ink.svgs).not.toContainEqual([entity.pose.w, entity.pose.h]);
    for (const row of ["light", "ink", "lights", "dust"] as const) {
      expect([row, at[row].shadows]).toEqual([row, hosts[row].map(() => R[row].boxShadows)]);
      expect([row, hosts[row].map((id) => Number((low[id] ?? 1) < 1))]).toEqual([
        row,
        hosts[row].map(() => R[row].dimmed),
      ]);
      expect([row, at[row].images]).toEqual([row, R[row].dimmedImages === "perPart" ? painted : 0]);
    }
    expect(painted).toBeGreaterThan(0);
  });

  test("a rank's light is drawn at the flare row's scale", async () => {
    await mountMap(RANK_OLD, RANK_CLAIM);
    await advance(MOMENT_AT - 50);
    elapsed = MOMENT_AT - 50;
    await atMoment(100);
    const host = StyleSheet.flatten(el(ENTITY).props.style) as { width: number; height: number };
    const k = MOMENT_COSTS.flare.svgScale;
    expect(svgsOf(el(`moment/${ENTITY}/light`))).toEqual([
      [expect.closeTo(host.width * k, 6), expect.closeTo(host.height * k, 6)],
    ]);
  });
});

describe("the stage swap follows the moment clock, not a JS timeout", () => {
  const drawn = { campfire: 2 } as SceneInput["drawn"];
  const levels = { campfire: 3 } as SceneInput["village"]["buildings"];
  const claim: Claim = {
    type: "claimRequested",
    ids: ["campfire"],
    via: "map",
    stages: ["campfire"],
  };

  // ponytail: the reanimated jest build does not run a worklet reaction on `.set` for sure, so the swap is read on useGrowth's next 50 ms tick after the clock is set, not on a 270 ms timeout.
  test("a clock set past the swap instant swaps the body within one tick, with the ink pop under way", async () => {
    const h = await renderHook(() =>
      useGrowth({
        ctx: {},
        moment: true,
        drawn,
        levels,
        onClaim,
        focus: jest.fn(),
        shake: jest.fn(),
      }),
    );
    await act(() => h.result.current.dispatch(claim));
    await advance(MOMENT_AT + 50);
    expect(h.result.current.drawn?.campfire).toBe(2);
    const m = h.result.current.moment;
    assert(m);
    await act(() => m.t.set(ECHANGE_MS + 140));
    await advance(50); // one tick: the 270 ms of a timeout have not passed
    expect(h.result.current.drawn?.campfire).toBe(3);
    expect(h.result.current.view?.sites).toEqual([]);
    expect(inkScale(pose(m.t.get(), "stage"))).toBeGreaterThan(1);
  });
});
