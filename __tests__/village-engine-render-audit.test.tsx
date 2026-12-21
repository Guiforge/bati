// The render audit (G5-15): the host tree of VillageMap against the costs of src/engine/scene/costs.ts.
// State audited: rich, the map laid out at 411 x 914 as on a phone (gesture host mounted), every ground
// tile and every image of the first frame loaded, the opening fade run to its end (opacity 1), nothing animated moved on.
import { bled, GROUND_RASTER } from "@/src/engine/scene/ground";
import { entityId } from "@/src/engine/scene/ids";
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Image, PixelRatio, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as content from "@/components/village/engine/content";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import { type Painting, paintingOf } from "@/components/village/engine/kinds/art";
import { resetVillageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { stillFrame } from "@/src/engine/behaviour/life";
import type { WavePlan } from "@/src/engine/behaviour/plan";
import { frameScene, openingBox, zoomLevelOf } from "@/src/engine/core/camera";
import { grown, intersects, viewRect } from "@/src/engine/core/reach";
import { ambiance } from "@/src/engine/lighting/ambiance";
import { bodyVisualOf } from "@/src/engine/scene/art";
import { budget } from "@/src/engine/scene/budget";
import { composeScene } from "@/src/engine/scene/compose";
import {
  AMBIANCE_COSTS,
  AMBIANCE_VIEW_COSTS,
  BUILDING_POP_COST,
  CLOUD_LAYER_COST,
  CONTACT_COST,
  DIMMED_COSTS,
  GROUND_TILE_COST,
  isLoneImage,
  KIND_COSTS,
  kindCost,
  LIT_WINDOWS_COST,
  MAP_FRAME_COST,
  overlayCost,
  PLAQUE_LAYER_COST,
  type RenderCost,
  SAILS_COST,
  SLOT_PART_COSTS,
  streamCost,
  svgBox,
} from "@/src/engine/scene/costs";
import { decodeSize } from "@/src/engine/scene/decode";
import { ticksShown } from "@/src/engine/scene/overlay";
import type { Entity, QualityLevel, Scene, SceneInput, SlotPart } from "@/src/engine/scene/types";
import { streamGlints } from "@/src/engine/scene/water";
import { innerWorld } from "@/src/engine/scene/world";
import { villageInput } from "@/tools/engine/scene-cmd";

// Decor and forest art is production: false today, so composeScene drops it: the flagged case below turns it on, as village-engine-layers does.
const mockProduction = { on: false };
jest.mock("@/components/village/engine/content", () => {
  const actual = jest.requireActual("@/components/village/engine/content");
  const flagged = jest.requireActual("./fixtures/engine/production").allProduction(actual);
  const pick = (name: string) => () => (mockProduction.on ? flagged : actual)[name]();
  return {
    ...actual,
    decorConfig: pick("decorConfig"),
    campConfig: pick("campConfig"),
    forestConfig: pick("forestConfig"),
  };
});

const IMAGE = "ViewManagerAdapter_ExpoImage";
const AREA = { w: 411, h: 914 };
const LEVELS = [1, 3, 6, 9, 12];
const LIGHTS = ["day", "night"] as const;
const CASES = LEVELS.flatMap((n) => LIGHTS.map((light) => [n, light] as const));
// A rendered host: what screen.toJSON() gives.
type Host = { type: string; props: Record<string, unknown>; children: (Host | string)[] | null };
type Measured = {
  input: SceneInput;
  scene: Scene;
  hosts: Host[];
  all: number;
  /** The plan the bridge reports: null in the plan-less measure. */
  plan: WavePlan | null;
};

const input = (n: number, light: "day" | "night", quality: QualityLevel = "rich") =>
  villageInput(n, light, null, quality, 1);
const hostsUnder = (n: Host | string | null, out: Host[] = []): Host[] => {
  if (n === null || typeof n === "string") return out;
  out.push(n);
  for (const c of n.children ?? []) hostsUnder(c, out);
  return out;
};
const rootsOf = (j: unknown): Host[] => (Array.isArray(j) ? j : [j]) as Host[];

const TILE = "ground:ground.raster@";
const isTile = (h: { props: Record<string, unknown> }) => String(h.props.testID).startsWith(TILE);
const loadTiles = async () => {
  const tiles =
    screen.root?.queryAll((x) => x.type === IMAGE && isTile(x), { includeSelf: true }) ?? [];
  for (const h of tiles) await fireEvent(h, "load", { nativeEvent: { source: {} } });
};

// live: life on under the dev bridge (the one path that gives a real plan in jest, the clock moves by hand), past the first wave boundary.
async function measure(
  n: number,
  light: "day" | "night",
  live = false,
  quality: QualityLevel = "rich",
): Promise<Measured> {
  const i = input(n, light, quality);
  // each case is a first mount: the camera an earlier level left in the store would set this one's decode level
  resetVillageRuntime();
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  const bridge = live ? installBridge() : undefined;
  let plan: WavePlan | null = null;
  try {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    await render(
      <GestureHandlerRootView>
        <VillageMap
          input={i}
          life={
            live
              ? { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false }
              : undefined
          }
        />
      </GestureHandlerRootView>,
    );
    await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: AREA.w, height: AREA.h } },
    });
    // the ground is ready when every baked tile image has loaded
    await loadTiles();
    // every image of the first frame loaded: the map is painted, so it reveals (VillageMap holds it clear until then)
    const images = screen.root?.queryAll((x) => x.type === IMAGE, { includeSelf: true }) ?? [];
    for (const h of images) await fireEvent(h, "load", { nativeEvent: { source: {} } });
    if (bridge) {
      // live: the map is ready and plans its first wave, then the boundary plans the second
      await act(async () => {});
      await act(async () => {
        await bridge.advanceTime(16000);
      });
      plan = bridge.state().wave;
    }
    // the map is painted, the fade ends 220 ms later
    await act(() => {
      jest.advanceTimersByTime(220);
    });
    const roots = rootsOf(screen.toJSON());
    const all = roots.flatMap((r) => hostsUnder(r));
    const map = all.find((h) => h.props.testID === "village-map");
    assert(map);
    const scene = composeScene(i, content, {
      shadows: content.shadowsOf,
      roads: content.roadsAt,
      masks: content.maskOf,
      order: content.staticOrder(),
    });
    return { input: i, scene, hosts: hostsUnder(map), all: all.length, plan };
  } finally {
    if (live) uninstallBridge();
    jest.useRealTimers();
  }
}

// The plan-less first mount of a level and light, measured once: four describes read the same mount, and each
// mount is a fresh one (resetVillageRuntime), so a second mount of the same case measures the same tree.
const mounted = new Map<string, Promise<Measured>>();
const measureOnce = (n: number, light: "day" | "night"): Promise<Measured> => {
  const k = `${n} ${light}`;
  let m = mounted.get(k);
  if (!m) {
    m = measure(n, light);
    mounted.set(k, m);
  }
  return m;
};

// ---- the declared side, from the tables of costs.ts only

const FIELDS = ["hostViews", "animatedHosts", "fabricProps", "images"] as const;
type Declared = Record<(typeof FIELDS)[number] | "dimmedViews" | "dimmedImages", number> & {
  svgs: string[];
};
const size = (w: number, h: number) => `${w}x${h}`;
const entities = (scene: Scene): Entity[] => Object.values(scene.layers).flat();

// G8L-01: whether the entity's first slot part has art, which makes a lone kind its own image host
const lonePainted = (e: Entity, light: "day" | "night") =>
  e.slot[0] !== undefined && paintingOf(e, e.slot[0].visual, light) !== undefined;
// An entity's rows: its kind row, the slot parts content paints (questions item 2), its lit windows.
function rowsOf(e: Entity, light: "day" | "night"): RenderCost[] {
  if (e.kind === "ambiance") {
    const row = (AMBIANCE_COSTS as Record<string, RenderCost>)[e.configId];
    if (!row) throw new Error(`no ambiance row for ${e.configId}`);
    return [row];
  }
  // an overlay entity is its OVERLAY_COSTS row and the coin a plaque or medal wears (Overlay.tsx)
  if (e.kind === "overlay") return [overlayCost(e, light)];
  return [
    kindCost(e, lonePainted(e, light)),
    // a terrain tile is painted by layers/World.tsx from the world art, which paintingOf does not read: its body is one image
    ...e.slot
      .filter((s) => e.kind === "terrain" || paintingOf(e, s.visual, light))
      // G8L-19: a part with a pivot (the windmill's sails) turns in a host of its own
      .map((s) => (s.pivot ? SAILS_COST : SLOT_PART_COSTS[s.part])),
    ...(e.traits.lights ? [LIT_WINDOWS_COST] : []),
    ...(e.traits.contact ? [CONTACT_COST] : []),
  ];
}

const bakedTiles = (m: Measured) =>
  content.groundRasterAt(m.input.village.villageLevel, m.input.light === "night" ? "night" : "day")
    .tiles;
// the shipped lists, not Ground.tsx's code: a tile is shadowed when a caster's shipped shadow names its baked tile id
const shadowedTiles = (m: Measured) => {
  const lists = entities(m.scene).flatMap((e) => {
    const stage = e.traits?.shadowStage;
    const s = e.traits?.shadow && stage ? content.shadowsOf(e.configId)[stage] : undefined;
    return s ? [s.tiles] : [];
  });
  return bakedTiles(m).filter((_t, i) =>
    lists.some((l) => l.includes(entityId("ground", GROUND_RASTER, [i, 0]))),
  );
};

const plaquesOf = (scene: Scene) =>
  scene.layers.overlay.filter((e) => e.slot[0]?.visual === "plaque");
// The hosts drawn at opacity below 1 besides the wash: the coins' host, the ticks of a coin drawn too small at the opening zoom, a contact shadow by night.
function dimmedRows(m: Measured, light: "day" | "night") {
  const rows = plaquesOf(m.scene).length > 0 ? [DIMMED_COSTS.plaques] : [];
  const zoom = frameScene(openingBox(m.scene), AREA, content.mapMeta.zoom).zoom;
  for (const e of plaquesOf(m.scene))
    if (e.traits.mark?.of !== undefined && !ticksShown(zoom * e.pose.w))
      rows.push(DIMMED_COSTS.ticks);
  if (light === "night")
    for (const e of entities(m.scene)) if (e.traits.contact) rows.push(DIMMED_COSTS.nightContact);
  return rows;
}

const streamOf = (m: Measured, light: "day" | "night") =>
  streamCost(streamGlints(m.scene, content.waterConfig()), light);

function declared(m: Measured): Declared {
  const light = m.input.light === "night" ? "night" : "day";
  const sum: Declared = {
    hostViews: 0,
    animatedHosts: 0,
    fabricProps: 0,
    images: 0,
    dimmedViews: 0,
    dimmedImages: 0,
    svgs: [],
  };
  const dimmed = (row: { views: number; images: number }) => {
    sum.dimmedViews += row.views;
    sum.dimmedImages += row.images;
  };
  const add = (row: RenderCost, w: number, h: number) => {
    for (const f of FIELDS) sum[f] += row[f];
    for (const k of row.svgs) {
      const b = svgBox(k, { w, h });
      sum.svgs.push(size(b.w, b.h));
    }
  };
  for (const e of entities(m.scene)) {
    for (const row of rowsOf(e, light)) add(row, e.pose.w, e.pose.h);
  }
  // every building's host is animated (its pop), which budget() leaves out
  for (const e of entities(m.scene)) if (e.kind === "building") add(BUILDING_POP_COST, 0, 0);
  // one animated host for every rank coin
  if (plaquesOf(m.scene).length > 0) add(PLAQUE_LAYER_COST, 0, 0);
  for (const row of dimmedRows(m, light)) dimmed(row);
  // the stream's reflections and foam, mounted from the scene (StreamGlints.tsx)
  const stream = streamOf(m, light);
  add(stream.cost, 0, 0);
  dimmed(stream.dimmed);
  // one drift wrapper for the whole cloud layer
  if (m.scene.layers.cloudShadows.length > 0) add(CLOUD_LAYER_COST, 0, 0);
  // a map-level row other than the tiles has no size to give its Svgs
  const mapRow = (row: RenderCost) => {
    if (row.svgs.length > 0) throw new Error("a map row other than GROUND_TILE_COST has svgs");
    add(row, 0, 0);
  };
  mapRow(MAP_FRAME_COST);
  // the ground: one body image per baked tile, and a tile Svg only for a tile a cast shadow falls on
  for (const t of bakedTiles(m)) add(SLOT_PART_COSTS.body, t.rect.w, t.rect.h);
  for (const t of shadowedTiles(m)) add(GROUND_TILE_COST, t.rect.w, t.rect.h);
  mapRow(AMBIANCE_VIEW_COSTS.vignette);
  const wash = ambiance(
    content.mapAt(m.input.village.villageLevel).ambiances,
    m.input.light,
    m.input.biome,
    m.input.band,
  ).wash;
  if (wash) {
    mapRow(AMBIANCE_VIEW_COSTS.wash);
    if (wash.opacity < 1) dimmed(DIMMED_COSTS.wash);
  }
  sum.svgs.sort();
  return sum;
}

// ---- the measured side

const ofType = (m: Measured, type: string) => m.hosts.filter((h) => h.type === type);
// Animated.View hosts carry the reanimated jest markers
const animated = (h: Host) => "jestAnimatedStyle" in h.props || "jestAnimatedProps" in h.props;
// every shipped host type under the map: View, the expo-image host, the Svg host and its virtual children
const HOST_TYPES = new Set([
  "View",
  "Text", // the rank coins' numerals
  IMAGE,
  "RNSVGSvgView",
  "RNSVGGroup",
  "RNSVGPath",
  "RNSVGDefs",
  "RNSVGClipPath",
  "RNSVGRadialGradient",
  "RNSVGEllipse",
  "RNSVGStop",
]);
// Ground.tsx: one clipped G per tile some entity casts into, and nothing else is clipped
function clipGroupsOf(m: Measured): number {
  return shadowedTiles(m).length;
}
const dim = (h: Host): boolean => {
  const animatedStyle = (h.props.jestAnimatedStyle as { value?: object } | undefined)?.value;
  const style = StyleSheet.flatten([h.props.style as never, animatedStyle as never]);
  return [style?.opacity, h.props.opacity].some((o) => typeof o === "number" && o < 1);
};
const svgSizes = (m: Measured) =>
  ofType(m, "RNSVGSvgView")
    .map((h) => size(h.props.width as number, h.props.height as number))
    .sort();
// a host's bitmap is width x height x density^2, as in budget.ts; the screen here is the laid-out AREA, not budget()'s viewport (425 x 946), so ratios read about 7 % above `engine budget`
const svgScreens = (m: Measured) => {
  const px = ofType(m, "RNSVGSvgView").map(
    (h) => (h.props.width as number) * (h.props.height as number) * PixelRatio.get() ** 2,
  );
  const screen = AREA.w * AREA.h * PixelRatio.get() ** 2;
  return { largest: Math.max(0, ...px) / screen, total: px.reduce((a, b) => a + b, 0) / screen };
};
// G7-05: the measured totals rounded up (0.01 of slack): the Svgs that remain are the cloud shadows, pools and the cast shadows of the tiles; each scene's total may not grow, nor hide a drop
// G8L-06: the night lost its code pools (one Svg each), so the night totals fell
const SVG_TOTAL_SCREENS: Record<string, number> = {
  "1 day": 1.13, // G8L-26: 1.31 -> 1.13, final layout moved shadows
  "1 night": 0.52, // G8L-26: 0.7 -> 0.51, final layout moved shadows; 2026-11-29: 0.52, the rank coins' shadow, ticks and night rim Svgs (0.519)
  "3 day": 1.82, // G8L-26: 1.47 -> 1.81, final layout moved shadows; 2026-11-29: 1.82, the coins' Svgs (1.811)
  "3 night": 1.21, // G8L-26: 0.86 -> 1.19, final layout moved shadows; 2026-11-29: 1.21, the coins' Svgs (1.210)
  // G8L-18b: the portrait layout (6: 1.64 and 1.02, 9 and 12: 2.07 and 1.45 before)
  // 2026-11-29: the rank coins' Svgs (shadow, ticks, night rim) add 0.01 to 0.03 of a screen; measured 6: 1.990 and 1.394, 9 and 12: 1.995 and 1.402
  "6 day": 1.99,
  "6 night": 1.4,
  "9 day": 2,
  "9 night": 1.41,
  "12 day": 2,
  "12 night": 1.41,
};

// the scenes whose total is within the rich ceiling (2): the daytime cloud shadows keep 9 and 12 day just above it
const FITS_RICH = new Set([
  "1 day",
  "1 night",
  "3 day",
  "3 night",
  "6 day",
  "6 night",
  // G8L-18b: levels 9 and 12 by day fit the rich ceiling now
  "9 day",
  "9 night",
  "12 day",
  "12 night",
]);

// G7-15: a skirt or skirt piece is its own image host (no View, no slot part), paired by testID = entity id
const SKIRT_KINDS = ["skirt", "skirtPiece"];
const skirtIds = (m: Measured) =>
  new Set(
    entities(m.scene)
      .filter((e) => SKIRT_KINDS.includes(e.kind))
      .map((e) => e.id),
  );
// G8-04: a terrain tile is its own image host (no View, no slot part), paired by testID = entity id and checked by village-engine-world
const terrainIds = (m: Measured) =>
  new Set(
    entities(m.scene)
      .filter((e) => e.kind === "terrain")
      .map((e) => e.id),
  );
const skirtArtOf = (e: Entity, light: "day" | "night") => {
  const art = content.art as unknown as Record<string, Record<string, Record<string, Painting>>>;
  const table =
    e.kind === "skirt"
      ? art.skirts?.[bodyVisualOf(e) ?? e.id]
      : art.decor?.[String(e.traits.piece)];
  return table?.[light];
};
// the pose box in map dp, as the ground and objects layers lay it out
const poseBox = (e: Entity) => ({
  position: "absolute",
  left: e.pose.x,
  top: e.pose.y,
  width: e.pose.w,
  height: e.pose.h,
});
const layerOf = (m: Measured, e: Entity) =>
  Object.entries(m.scene.layers).find(([, es]) => es.includes(e))?.[0];
// every skirt and piece of the scene is one image host at its pose, decoded at decodeSize(pose, art, ...), contain
function expectSkirtHosts(m: Measured, light: "day" | "night", kinds: string[], level: number) {
  const own = entities(m.scene).filter((e) => kinds.includes(e.kind));
  expect(own.length).toBeGreaterThan(0);
  for (const e of own) {
    const painting = skirtArtOf(e, light);
    assert(painting, `no art for ${e.id}`);
    const hosts = ofType(m, IMAGE).filter((h) => h.props.testID === e.id);
    expect(hosts.length).toBe(KIND_COSTS[e.kind].images);
    const want = decodeSize(
      { w: e.pose.w, h: e.pose.h },
      painting,
      PixelRatio.get(),
      null,
      content.mapMeta.zoom.decode[level] ?? 1,
    );
    expect(hosts.map((h) => h.props.source)).toEqual([
      [{ uri: uriOf(painting.src), width: want.w, height: want.h }],
    ]);
    expect(hosts[0]?.props.contentFit).toBe("contain");
    expect(StyleSheet.flatten(hosts[0]?.props.style as never)).toMatchObject(poseBox(e));
  }
}

// Each image host of the map, paired with its own slot part: hosts sharing a testID (several front parts) pair in tree order with the slot parts of that name that have art, in slot order. A `:old` host is the held previous source, not a part.
type Pair = { host: Host; e: Entity; part: SlotPart };
function pairImages(m: Measured, light: "day" | "night"): Pair[] {
  const byId = new Map<string, { e: Entity; part: SlotPart }[]>();
  for (const e of entities(m.scene))
    for (const part of e.slot) {
      if (!paintingOf(e, part.visual, light)) continue;
      const id = `${e.id}/${part.part}`;
      byId.set(id, [...(byId.get(id) ?? []), { e, part }]);
    }
  const taken = new Map<string, number>();
  const terrain = terrainIds(m);
  return ofType(m, IMAGE)
    .filter(
      (h) =>
        // the rank coins' art and laurel carry no testID: the images row sum counts them (overlayCost)
        h.props.testID !== undefined &&
        !String(h.props.testID).endsWith(":old") &&
        !isTile(h) &&
        !terrain.has(String(h.props.testID)) &&
        !skirtIds(m).has(String(h.props.testID)),
    )
    .map((host) => {
      const id = String(host.props.testID);
      const n = taken.get(id) ?? 0;
      taken.set(id, n + 1);
      const own = byId.get(id)?.[n];
      assert(own, `no slot part with art for image host ${id} number ${n}`);
      return { host, ...own };
    });
}
// the body fills its host, a lone image (G8L-01) is that host at the pose; any other part with a box sits at it, relative to the host
const layoutOf = ({ e, part }: Pair, light: "day" | "night") =>
  isLoneImage(e, lonePainted(e, light))
    ? poseBox(e)
    : part.part !== "body" && part.box
      ? {
          position: "absolute",
          left: part.box.x - e.pose.x,
          top: part.box.y - e.pose.y,
          width: part.box.w,
          height: part.box.h,
        }
      : StyleSheet.flatten(StyleSheet.absoluteFill);
// the decode size is of the box for a part that has one, of the pose otherwise
const decodedOf = ({ e, part }: Pair, art: { w: number; h: number }, level: number) => {
  const own = part.part !== "body" && part.box ? part.box : e.pose;
  return decodeSize(
    { w: own.w, h: own.h },
    art,
    PixelRatio.get(),
    null,
    content.mapMeta.zoom.decode[level] ?? 1,
  );
};

const restLevel = (m: Measured) =>
  zoomLevelOf(
    frameScene(openingBox(m.scene), AREA, content.mapMeta.zoom).zoom,
    -1,
    content.mapMeta.zoom,
  );
const uriOf = (src: number) => {
  const r = Image.resolveAssetSource(src) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri ?? "";
};

// a mount of the whole map: 5 s alone at load 1, past jest's 5 s default under a full run's load
const MOUNT_MS = 60_000;

describe.each(CASES)("render audit, level %i %s", (n, light) => {
  let m: Measured;
  beforeAll(async () => {
    m = await measureOnce(n, light);
  }, MOUNT_MS);

  test("every host type under the map is View, the image host, Svg or an RNSVG virtual type", () => {
    expect(m.hosts.map((h) => h.type).filter((t) => !HOST_TYPES.has(t))).toEqual([]);
  });

  test("the View hosts are the sum of the hostViews rows", () => {
    expect(ofType(m, "View").length).toBe(declared(m).hostViews);
  });

  test("the animated hosts are the sum of the animatedHosts rows", () => {
    expect(m.hosts.filter(animated).length).toBe(declared(m).animatedHosts);
  });

  test("the hosts animating props are the sum of the fabricProps rows", () => {
    // the camera carries an empty jestAnimatedProps: only a host with a prop in it animates one
    const props = (h: Host) => (h.props.jestAnimatedProps as { value?: object } | undefined)?.value;
    expect(m.hosts.filter((h) => Object.keys(props(h) ?? {}).length > 0).length).toBe(
      declared(m).fabricProps,
    );
  });

  test("every entity host sits at its pose and every image is laid out by its own part", () => {
    const poses = new Map(entities(m.scene).map((e) => [e.id, e.pose]));
    const hosts = ofType(m, "View").filter((h) => poses.has(String(h.props.testID)));
    expect(hosts.length).toBeGreaterThan(0);
    // ambiance hosts sit inside the ambiance-clip at the inner world, where the camera's whole view stays, so their
    // origin is its own (G5-37); a veil fills that clip, so wherever the camera goes it is veiled (phone audit 2026-11-30)
    const cover = innerWorld(content, n);
    const veils = new Set(
      m.scene.layers.ambiance.filter((e) => e.configId === "veil").map((e) => e.id),
    );
    const clipped = new Set(m.scene.layers.ambiance.map((e) => e.id));
    const expected = (id: string) => {
      if (veils.has(id)) return { left: 0, top: 0, width: cover.w, height: cover.h };
      const { x, y, w, h } = poses.get(id) ?? { x: 0, y: 0, w: 0, h: 0 };
      const o = clipped.has(id) ? cover : { x: 0, y: 0 };
      return { left: x - o.x, top: y - o.y, width: w, height: h };
    };
    for (const h of hosts) {
      const id = String(h.props.testID);
      expect(StyleSheet.flatten(h.props.style as never)).toMatchObject(expected(id));
    }
    // an image has no size of its own: the body fills its entity host, a part with a box sits at it
    const pairs = pairImages(m, light);
    expect(pairs.length).toBeGreaterThan(0);
    for (const p of pairs) {
      expect(StyleSheet.flatten(p.host.props.style as never)).toEqual(layoutOf(p, light));
      // and its parent host is the entity host itself, no wrapper between; a lone image's is its layer host;
      // G8L-19: turning sails have one, their turning host, itself a child of the entity host
      const up = (h: typeof p.host) => m.hosts.find((x) => x.children?.includes(h));
      const direct = up(p.host);
      const parent = p.part.pivot && direct ? up(direct) : direct;
      expect(parent?.props.testID).toBe(
        isLoneImage(p.e, true) ? `layer-${layerOf(m, p.e)}` : p.e.id,
      );
    }
  });

  // G8L-01: a painted lone image is its image alone at its pose; the same shape unpainted keeps its empty View under its id
  test("every painted lone entity is one image host at its pose and no View, an unpainted one an empty View", () => {
    const shaped = entities(m.scene).filter((e) => isLoneImage(e, true));
    const lone = shaped.filter((e) => lonePainted(e, light));
    expect(lone.length).toBeGreaterThan(0);
    const views = new Map(ofType(m, "View").map((h) => [h.props.testID, h]));
    for (const e of shaped) {
      const hosts = ofType(m, IMAGE).filter((h) => h.props.testID === `${e.id}/body`);
      expect({
        id: e.id,
        view: views.has(e.id) ? (views.get(e.id)?.children ?? []).length : null,
        styles: hosts.map((h) => StyleSheet.flatten(h.props.style as never)),
      }).toEqual(
        lone.includes(e)
          ? { id: e.id, view: null, styles: [poseBox(e)] }
          : { id: e.id, view: 0, styles: [] },
      );
    }
  });

  test("the skirt kind row is one image host and nothing else, and every skirt has that image host at its pose", () => {
    expect(KIND_COSTS.skirt).toEqual({
      hostViews: 0,
      animatedHosts: 0,
      fabricProps: 0,
      svgs: [],
      images: 1,
      paths: 0,
      groups: 0,
    });
    expectSkirtHosts(m, light, ["skirt"], restLevel(m));
  });

  test("the image hosts are the sum of the images rows", () => {
    expect(ofType(m, IMAGE).length).toBe(declared(m).images);
  });

  test("the Svg hosts are the declared multiset of (width, height)", () => {
    expect(svgSizes(m)).toEqual(declared(m).svgs);
  });

  test("the Views below opacity 1 are the declared DIMMED_COSTS views", () => {
    expect(ofType(m, "View").filter(dim).length).toBe(declared(m).dimmedViews);
  });

  test("the images below opacity 1 are the declared DIMMED_COSTS images", () => {
    expect(ofType(m, IMAGE).filter(dim).length).toBe(declared(m).dimmedImages);
  });

  test("no Svg or G is below opacity 1, a Path only by a shipped paint", () => {
    expect(ofType(m, "RNSVGSvgView").filter(dim).length).toBe(0);
    expect(ofType(m, "RNSVGGroup").filter(dim).length).toBe(0);
    // no tile paint is a Path any more: the only Paths are cast shadows, drawn at full opacity
    expect(ofType(m, "RNSVGPath").filter(dim).length).toBe(0);
    const known = new Set(["View", IMAGE, "RNSVGSvgView", "RNSVGGroup", "RNSVGPath"]);
    expect(m.hosts.filter((h) => !known.has(h.type) && dim(h)).map((h) => h.type)).toEqual([]);
  });

  test("every image host is { uri, width, height } at its decode size, contain or cover", () => {
    const pairs = pairImages(m, light);
    expect(pairs.length).toBeGreaterThan(0);
    for (const p of pairs) {
      const art = paintingOf(p.e, p.part.visual, light);
      assert(art);
      const want = decodedOf(p, art, restLevel(m));
      const sources = (p.host.props.source as object[] | undefined) ?? [];
      expect({
        id: p.host.props.testID,
        count: sources.length,
        source: sources[0],
        fit: ["contain", "cover"].includes(String(p.host.props.contentFit)),
      }).toEqual({
        id: p.host.props.testID,
        count: 1,
        source: { uri: uriOf(art.src), width: want.w, height: want.h },
        fit: true,
      });
    }
  });

  test("every baked tile is one image host, in tile order, { uri, width, height } at the decode size of its rect, contain", () => {
    const tiles = bakedTiles(m);
    expect(tiles.length).toBe(15);
    const hosts = ofType(m, IMAGE).filter(isTile);
    expect(hosts.map((h) => h.props.testID)).toEqual(
      tiles.map((_t, k) => `ground:ground.raster@${k},0`),
    );
    // DECISIONS row 13: at rest level 2 and up, a tile outside the rest view grown by an eighth decodes at level 1
    const level = restLevel(m);
    const view = grown(
      viewRect(frameScene(openingBox(m.scene), AREA, content.mapMeta.zoom), AREA),
      0.125,
    );
    hosts.forEach((h, k) => {
      const t = tiles[k];
      assert(t);
      const far = level >= 2 && !intersects(t.rect, view);
      const want = decodeSize(
        { w: t.rect.w, h: t.rect.h },
        { w: t.size[0], h: t.size[1] },
        PixelRatio.get(),
        null,
        content.mapMeta.zoom.decode[far ? 1 : level] ?? 1,
      );
      expect(h.props.source).toEqual([{ uri: uriOf(t.source), width: want.w, height: want.h }]);
      expect(h.props.contentFit).toBe("contain");
      expect(StyleSheet.flatten(h.props.style as never)).toMatchObject({
        position: "absolute",
        left: bled(t.rect).x,
        top: bled(t.rect).y,
        width: bled(t.rect).w,
        height: bled(t.rect).h,
      });
    });
  });

  // R-22: every part with a box and art is an image host, laid out at the box
  test("every non-body slot part with a box and art is an image host at its box, contain, decoded from the box", () => {
    // in slot order, but an entity's turning sails, which the map mounts last, over the lights (G8L-19, A4)
    const boxed = entities(m.scene).flatMap((e) => {
      const l = e.slot.filter((p) => p.part !== "body" && p.box && paintingOf(e, p.visual, light));
      return [...l.filter((p) => !p.pivot), ...l.filter((p) => p.pivot)];
    });
    expect(boxed.length).toBeGreaterThan(0);
    const hosts = pairImages(m, light).filter((p) => p.part.part !== "body" && p.part.box);
    expect(hosts.map((p) => p.part)).toEqual(boxed);
    for (const p of hosts) {
      expect(StyleSheet.flatten(p.host.props.style as never)).toEqual(layoutOf(p, light));
      expect(p.host.props.contentFit).toBe("contain");
    }
  });

  test("the Svg hosts stay within the rich svgCount and largestSvgScreens ceilings", () => {
    const { svgCount, largestSvgScreens } = content.mapMeta.quality.rich;
    const { largest } = svgScreens(m);
    expect(ofType(m, "RNSVGSvgView").length).toBeLessThanOrEqual(svgCount);
    expect(largest).toBeLessThanOrEqual(largestSvgScreens);
  });

  // known breach, questions/G5-15.md, except where the tiles now fit (G5-35: every tile cut to what it draws)
  test("the Svg bitmap total fits the rich ceiling only where it is listed, and is the measured one", () => {
    const { total } = svgScreens(m);
    const fits = total <= content.mapMeta.quality.rich.totalSvgBitmapScreens;
    expect(fits).toBe(FITS_RICH.has(`${n} ${light}`));
    const measured = SVG_TOTAL_SCREENS[`${n} ${light}`] ?? 0;
    expect(total).toBeLessThanOrEqual(measured);
    expect(total).toBeGreaterThan(measured - 0.02);
  });

  test("every clipped G has clipRule nonzero", () => {
    const clipped = ofType(m, "RNSVGGroup").filter((h) => h.props.clipPath !== undefined);
    // RNSVG host values: evenodd 0, nonzero 1
    expect(clipped.filter((h) => h.props.clipRule !== 1)).toEqual([]);
    expect(clipped.length).toBe(clipGroupsOf(m));
  });

  if (n === 12)
    test("all host nodes stay under the committed views ratchet", () => {
      const r = JSON.parse(
        readFileSync(join(__dirname, "../docs/architecture/engine/ratchets.json"), "utf8"),
      ) as { views: number; engineViews: number };
      // 2026-12-03, owner: engineViews 654 -> 733, level 12 night's real tree (day is 682), accepted after the phone
      // measure M13 (1.94 % of deadlines missed); the tree grew with the rank coins and the stream glints
      // 2026-12-04, owner: 733 -> 745, the four villagers placements now relocates instead of dropping (twelve at
      // level 12), accepted after the phone measure M15 (0.97 % of deadlines missed, M14 with eight: 0.86 %)
      // 2026-12-21, owner: 745 -> 747 (+2), the golden mill's turning sails (PR #346): one Animated.View host and its one
      // Image, the only new hosts (the a11y suite counts +1 image, the profile's level 12 views 231 -> 232)
      expect(m.all).toBeLessThanOrEqual(r.engineViews);
      expect(r.engineViews).toBeLessThan(r.views);
    });
});

describe("render audit, level 12 day, decor and forest art flagged production: true", () => {
  let m: Measured;
  beforeAll(async () => {
    mockProduction.on = true;
    m = await measure(12, "day");
  }, MOUNT_MS);
  afterAll(() => {
    mockProduction.on = false;
  });

  test("decor and forest hosts are in the tree and match their KIND_COSTS rows exactly", () => {
    // no painted forest at 12 (FOREST_FROM 13, README 2): the layer stays unmounted, so only decor has hosts to match
    expect(entities(m.scene).filter((e) => e.kind === "forest")).toEqual([]);
    for (const kind of ["decor"] as const) {
      const own = entities(m.scene).filter((e) => e.kind === kind);
      expect(own.length).toBeGreaterThan(0);
      const ids = new Set(own.map((e) => e.id));
      const views = ofType(m, "View").filter((h) => ids.has(String(h.props.testID)));
      const images = ofType(m, IMAGE).filter((h) =>
        ids.has(String(h.props.testID).split("/")[0] ?? ""),
      );
      expect(views.length).toBe(
        own.reduce((a, e) => a + kindCost(e, lonePainted(e, "day")).hostViews, 0),
      );
      const rows = own.flatMap((e) => rowsOf(e, "day"));
      expect(images.length).toBe(rows.reduce((a, r) => a + r.images, 0));
      expect(images.length).toBeGreaterThan(0);
    }
  });

  test("the skirtPiece row is one image host, and every piece has it at its pose", () => {
    expect(KIND_COSTS.skirtPiece).toEqual({
      hostViews: 0,
      animatedHosts: 0,
      fabricProps: 0,
      svgs: [],
      images: 1,
      paths: 0,
      groups: 0,
    });
    // the yard props are parked (parked.ts PARKED.yardProps): no piece is composed, so no host stands for one
    expect(entities(m.scene).filter((e) => e.kind === "skirtPiece")).toEqual([]);
  });

  test("the whole host tree still equals the sum of the declared rows", () => {
    const d = declared(m);
    expect(ofType(m, "View").length).toBe(d.hostViews);
    expect(ofType(m, IMAGE).length).toBe(d.images);
    expect(m.hosts.filter(animated).length).toBe(d.animatedHosts);
    expect(svgSizes(m)).toEqual(d.svgs);
  });
});

// ---- the tree against budget(): the map-level rows (frame, tiles, vignette, wash, cloud layer) stay added on top, as in declared()

const envOf = (m: Measured) => ({
  light: m.input.light === "night" ? ("night" as const) : ("day" as const),
  density: PixelRatio.get(),
  viewport: AREA,
  zoomLevel: restLevel(m),
  zone: m.scene.bounds,
  villageLevel: m.input.village.villageLevel,
});
const sumRows = (rows: RenderCost[], f: "hostViews" | "animatedHosts" | "images") =>
  rows.reduce((a, r) => a + r[f], 0);
// declared() minus its entity rows and the stream (which budget() counts too) is what budget() does not count
const mapLevel = (m: Measured) => {
  const light = m.input.light === "night" ? "night" : "day";
  const own = [...entities(m.scene).flatMap((e) => rowsOf(e, light)), streamOf(m, light).cost];
  const d = declared(m);
  return {
    hostViews: d.hostViews - sumRows(own, "hostViews"),
    animatedHosts: d.animatedHosts - sumRows(own, "animatedHosts"),
    images: d.images - sumRows(own, "images"),
  };
};
const budgeted = (m: Measured, plan: WavePlan | null) =>
  budget(m.scene, plan, m.input.quality, envOf(m), content).total;
// What the plan adds to the tree: budget() with it minus budget() without it, so the entity rows (which count a slot part whose art content has not shipped) cancel and only the plan's rows are read from costs.ts.
const planAdds = (m: Measured, plan: WavePlan) => {
  const [a, b] = [budgeted(m, plan), budgeted(m, null)];
  return {
    hostViews: a.hostViews - b.hostViews,
    // an animal without a sheet has no image to slide, so no second animated host
    animatedHosts: a.animatedHosts - b.animatedHosts - artlessAnimals(m, plan),
    // an animal or air actor whose sheet content has not shipped draws no image, as declared() counts a slot part only with art
    images: a.images - b.images - artless(m, plan),
    svgs: a.svgs - b.svgs,
  };
};
const artlessAnimals = (m: Measured, plan: WavePlan) => {
  const light = m.input.light === "night" ? "night" : "day";
  const sheets = content.art.animalSheets as Record<string, Record<string, unknown> | undefined>;
  // a held sheet (budget.ts actorCost) already counts no slide
  return plan.actors.filter(
    (a) => a.kind === "animal" && !sheets[a.configId]?.[light] && stillFrame(a.steps) === null,
  ).length;
};
const artless = (m: Measured, plan: WavePlan) => {
  const light = m.input.light === "night" ? "night" : "day";
  const sheets = content.art.animalSheets as Record<string, Record<string, unknown> | undefined>;
  return plan.actors
    .filter((a) => a.kind !== "trader" && !sheets[a.configId]?.[light])
    .reduce((n, a) => n + KIND_COSTS[a.kind].images, 0);
};

describe.each(CASES)(
  "render audit against budget(), level %i %s, before the first wave",
  (n, light) => {
    let m: Measured;
    beforeAll(async () => {
      m = await measureOnce(n, light);
    }, MOUNT_MS);

    // images: budget() counts a slot part whose art content has not shipped, the audit's declared() does not; the images case of the main audit covers them
    test("the View and animated hosts equal budget(scene, null) plus the map-level rows", () => {
      const b = budgeted(m, null);
      const extra = mapLevel(m);
      expect(m.plan).toBeNull();
      expect({
        hostViews: ofType(m, "View").length,
        animatedHosts: m.hosts.filter(animated).length,
      }).toEqual({
        hostViews: b.hostViews + extra.hostViews,
        animatedHosts: b.animatedHosts + extra.animatedHosts,
      });
    });
  },
);

// G8L-28: the plan's rows (effects, rigs, flames, actors) at every quality, since each seats its own families
const QUALITIES = ["rich", "standard", "lite"] as const;
const LIVE = CASES.flatMap(([n, light]) => QUALITIES.map((q) => [n, light, q] as const));
describe.each(LIVE)(
  "render audit against budget(), level %i %s %s, wave plan live",
  (n, light, q) => {
    let m: Measured;
    beforeAll(async () => {
      m = await measure(n, light, true, q);
    }, MOUNT_MS);

    test("the host tree equals the plan-less tree plus budget()'s rows for the plan, exactly", () => {
      assert(m.plan);
      const add = planAdds(m, m.plan);
      const d = declared(m);
      expect(m.plan.startMs).toBe(15000);
      expect({
        hostViews: ofType(m, "View").length,
        animatedHosts: m.hosts.filter(animated).length,
        images: ofType(m, IMAGE).length,
        svgs: ofType(m, "RNSVGSvgView").length,
      }).toEqual({
        hostViews: d.hostViews + add.hostViews,
        animatedHosts: d.animatedHosts + add.animatedHosts,
        images: d.images + add.images,
        svgs: d.svgs.length + add.svgs,
      });
    });

    if (n === 12 && light === "night" && q === "rich")
      // G8L-28 (owner, 2026-11-25, look first): 68 to 127, the measure (115, effect and rig hosts counted) x 1.10; 2026-11-29: 152, the measure 138 x 1.10, every building a pop host (G8L-53) and the coins' hosts counted
      test("the mounted animated hosts equal the budget and stay at most 152", () => {
        assert(m.plan);
        const actors = m.plan.actors;
        expect(actors.filter((a) => m.hosts.some((h) => h.props.testID === a.id)).length).toBe(
          actors.length,
        );
        const count = m.hosts.filter(animated).length;
        expect(count).toBe(declared(m).animatedHosts + planAdds(m, m.plan).animatedHosts);
        expect(count).toBeLessThanOrEqual(152);
      });
  },
);

// ---- G7-01: the path views and the Svg area the first frame pays, against budget()

describe.each(CASES)(
  "render audit, path views and Svg area against budget(), level %i %s",
  (n, light) => {
    let m: Measured;
    beforeAll(async () => {
      m = await measureOnce(n, light);
    }, MOUNT_MS);

    test("the mounted RNSVGPath and RNSVGGroup hosts equal budget's pathViews, split by type", () => {
      const r = budget(m.scene, null, "rich", envOf(m), content);
      const paths = ofType(m, "RNSVGPath").length;
      const groups = ofType(m, "RNSVGGroup").length;
      expect(paths + groups).toBe(r.lines.pathViews.value);
      expect({ paths, groups }).toEqual({ paths: r.total.paths, groups: r.total.groups });
    });

    test("the Svg area drawn over every RNSVGSvgView equals budget's svgDrawnScreens", () => {
      const r = budget(m.scene, null, "rich", envOf(m), content);
      expect(svgScreens(m).total).toBeCloseTo(r.lines.svgDrawnScreens.value, 6);
    });

    if (n === 12)
      test("at level 12 pathViews and svgDrawnScreens stay at or under the rich ceilings of quality.json", () => {
        const r = budget(m.scene, null, "rich", envOf(m), content);
        const q = content.mapMeta.quality.rich;
        expect(r.lines.pathViews.value).toBeGreaterThan(0);
        expect(r.lines.pathViews.ceiling).toBe(q.pathViews);
        expect(r.lines.pathViews.value).toBeLessThanOrEqual(q.pathViews);
        expect(r.lines.svgDrawnScreens.ceiling).toBe(q.svgDrawnScreens);
        expect(r.lines.svgDrawnScreens.value).toBeLessThanOrEqual(q.svgDrawnScreens);
      });
  },
);

// Perf plan 4.2 (DECISIONS row 17): which hosts make the map's views, by host type and by entity
// kind, so phase 4 can aim at the largest group without a phone dump. An expo-image host is three
// Android views (ExpoImageViewWrapper and its two inner image views). PRINT_HOSTS=1 writes the table.
describe("host breakdown", () => {
  test("level 12, night, rich: every host counted once, by type and by kind", async () => {
    const m = await measureOnce(12, "night");
    const kindOf = (h: Host) => {
      const id = typeof h.props.testID === "string" ? h.props.testID : "";
      const k = /^([a-zA-Z]+)[:-]/.exec(id)?.[1];
      return k ?? (id ? id : "(no testID)");
    };
    const count = (key: (h: Host) => string) => {
      const by = new Map<string, number>();
      for (const h of m.hosts) by.set(key(h), (by.get(key(h)) ?? 0) + 1);
      return [...by].sort((a, b) => b[1] - a[1]);
    };
    const byType = count((h) => h.type);
    const byKind = count(kindOf);
    expect(byType.reduce((s, [, n]) => s + n, 0)).toBe(m.hosts.length);
    expect(byKind.reduce((s, [, n]) => s + n, 0)).toBe(m.hosts.length);
    if (process.env.PRINT_HOSTS === "1") {
      const images = byType.find(([t]) => t === IMAGE)?.[1] ?? 0;
      const native = m.hosts.length + 2 * images;
      const rows = (r: [string, number][]) => r.map(([k, n]) => `| ${k} | ${n} |`).join("\n");
      process.stdout.write(
        `\n# Map hosts, level 12, night, rich (jest)\n\n${m.hosts.length} React hosts; with each expo-image host counted as 3 Android views, about ${native} native views (the phone counts 1 694 for the whole app).\n\n| type | hosts |\n| --- | --- |\n${rows(byType)}\n\n| kind (testID prefix) | hosts |\n| --- | --- |\n${rows(byKind.slice(0, 40))}\n`,
      );
    }
  });
});
