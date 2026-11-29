// G7-15: the skirt of a building is an image in the ground layer that mounts with its building: an unbuilt plot has
// no patch, a drawn building has its own at its pose, and with production decor the pieces are images too.
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Image, PixelRatio, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as content from "@/components/village/engine/content";
import { resetVillageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { frameScene, openingBox, zoomLevelOf } from "@/src/engine/core/camera";
import { bodyVisualOf } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { decodeSize } from "@/src/engine/scene/decode";
import { PARKED } from "@/src/engine/scene/parked";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

// Decor art is production: false today, so composeScene drops the pieces: the pieces case turns it on, as the audit does.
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
type Host = { type: string; props: Record<string, unknown>; children: (Host | string)[] | null };
type Img = { src: number; w: number; h: number };
type Art = {
  skirts: Record<string, { day: Img; night: Img } | undefined>;
  decor: Record<string, { day: Img } | undefined>;
};
// the generated tables are typed on literal keys: read through a cast to index them by an entity id
const art = content.art as unknown as Art;

const hostsUnder = (n: Host | string | null, out: Host[] = []): Host[] => {
  if (n === null || typeof n === "string") return out;
  out.push(n);
  for (const c of n.children ?? []) hostsUnder(c, out);
  return out;
};
const uriOf = (src: number) => {
  const r = Image.resolveAssetSource(src) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri ?? "";
};

async function measure(n: number): Promise<{ scene: Scene; hosts: Host[]; level: number }> {
  const input = villageInput(n, "day", null, "rich", 1);
  resetVillageRuntime();
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  try {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    await render(
      <GestureHandlerRootView>
        <VillageMap input={input} />
      </GestureHandlerRootView>,
    );
    await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: AREA.w, height: AREA.h } },
    });
    const tiles =
      screen.root?.queryAll(
        (x) => x.type === IMAGE && String(x.props.testID).startsWith("ground:ground.raster@"),
        { includeSelf: true },
      ) ?? [];
    for (const h of tiles) await fireEvent(h, "load", { nativeEvent: { source: {} } });
    await act(() => {
      jest.advanceTimersByTime(450);
    });
    const json = screen.toJSON();
    const map = (Array.isArray(json) ? json : [json])
      .flatMap((r) => hostsUnder(r as Host | null))
      .find((h) => h.props.testID === "village-map");
    assert(map);
    const scene = composeScene(input, content, {
      shadows: content.shadowsOf,
      roads: content.roadsAt,
      masks: content.maskOf,
      order: content.staticOrder(),
    });
    const level = zoomLevelOf(
      frameScene(openingBox(scene), AREA, content.mapMeta.zoom).zoom,
      -1,
      content.mapMeta.zoom,
    );
    return { scene, hosts: hostsUnder(map), level };
  } finally {
    jest.useRealTimers();
  }
}

const imagesOf = (hosts: Host[], id: string) =>
  hosts.filter((h) => h.type === IMAGE && h.props.testID === id);
const decoded = (e: Entity, a: Img, level: number) =>
  decodeSize(
    { w: e.pose.w, h: e.pose.h },
    a,
    PixelRatio.get(),
    null,
    content.mapMeta.zoom.decode[level] ?? 1,
  );
const wanted = (e: Entity, a: Img, level: number) => {
  const d = decoded(e, a, level);
  return { uri: uriOf(a.src), width: d.w, height: d.h };
};
const absolute = (e: Entity) => ({
  position: "absolute",
  left: e.pose.x,
  top: e.pose.y,
  width: e.pose.w,
  height: e.pose.h,
});

describe("skirt patches in the ground layer, level 1 day", () => {
  let m: Awaited<ReturnType<typeof measure>>;
  let all: string[];
  beforeAll(async () => {
    all = [...new Set(composeAt12().map((e) => e.id))];
    m = await measure(1);
  });

  test("a building not drawn at level 1 has no skirt host and each of the 5 drawn ones has exactly one", () => {
    const drawn = m.scene.layers.ground.filter((e) => e.kind === "skirt").map((e) => e.id);
    expect(drawn.length).toBe(5);
    // 21 trophies, and the keep and the monument (G8L-48, G8L-68) lay a yard too
    expect(all.length).toBe(23);
    const present = all.filter((id) => imagesOf(m.hosts, id).length > 0);
    expect(present.sort()).toEqual([...drawn].sort());
    for (const id of drawn) expect(imagesOf(m.hosts, id).length).toBe(1);
  });

  test("each skirt host is { uri, width, height } at its decode size, contain, absolute at its pose", () => {
    const skirts = m.scene.layers.ground.filter((e) => e.kind === "skirt");
    expect(skirts.length).toBe(5);
    for (const e of skirts) {
      // G8L-41: one image per stage, keyed by the visual `<id>#<stage>`
      const day = art.skirts[bodyVisualOf(e) ?? e.id]?.day;
      assert(day, `no art for ${e.id}`);
      const [h] = imagesOf(m.hosts, e.id);
      assert(h);
      expect(h.props.source).toEqual([wanted(e, day, m.level)]);
      expect(h.props.contentFit).toBe("contain");
      expect(StyleSheet.flatten(h.props.style as never)).toMatchObject(absolute(e));
    }
  });

  test("the skirts come after every ground tile image and before any Svg of the ground layer", () => {
    const order = m.hosts.map((h) => String(h.props.testID));
    const lastTile = order.findLastIndex((id) => id.startsWith("ground:ground.raster@"));
    const skirtAt = order.flatMap((id, i) => (id.startsWith("skirt:") ? [i] : []));
    expect(skirtAt.length).toBe(5);
    expect(Math.min(...skirtAt)).toBeGreaterThan(lastTile);
    const svgBetween = m.hosts
      .slice(lastTile, Math.max(...skirtAt))
      .filter((h) => h.type === "RNSVGSvgView");
    expect(svgBetween).toEqual([]);
  });
});

function composeAt12(): Entity[] {
  const input = villageInput(12, "day", null, "rich", 1);
  return composeScene(input, content, {
    shadows: content.shadowsOf,
    order: content.staticOrder(),
  }).layers.ground.filter((e) => e.kind === "skirt");
}

describe("skirt pieces, level 12 day, decor art flagged production: true", () => {
  let m: Awaited<ReturnType<typeof measure>>;
  // the kit's yard props are parked (parked.ts, G8L-33) while the village is quiet: the mounting of a piece is held with
  // them unparked
  const parkedYard = [...PARKED.yardProps];
  beforeAll(async () => {
    mockProduction.on = true;
    PARKED.yardProps.clear();
    m = await measure(12);
  });
  afterAll(() => {
    mockProduction.on = false;
    for (const p of parkedYard) PARKED.yardProps.add(p);
  });

  test("every piece is one image host at its pose, decoded at its decode size, contain", () => {
    const pieces = m.scene.layers.objects.filter((e) => e.kind === "skirtPiece");
    expect(pieces.length).toBeGreaterThan(0);
    for (const e of pieces) {
      const piece = art.decor[String(e.traits.piece)]?.day;
      assert(piece, `no decor art for ${e.id}`);
      const hosts = imagesOf(m.hosts, e.id);
      expect(hosts.length).toBe(1);
      expect(hosts[0]?.props.source).toEqual([wanted(e, piece, m.level)]);
      expect(hosts[0]?.props.contentFit).toBe("contain");
      expect(StyleSheet.flatten(hosts[0]?.props.style as never)).toMatchObject(absolute(e));
    }
  });

  test("a piece that the scene orders after its building has its host after the building's, and one does", () => {
    const objs = m.scene.layers.objects;
    const order = m.hosts.map((h) => String(h.props.testID));
    const after = objs.filter(
      (e) =>
        e.kind === "skirtPiece" &&
        objs.findIndex((b) => b.id === e.owner) >= 0 &&
        objs.findIndex((b) => b.id === e.owner) < objs.indexOf(e),
    );
    expect(after.length).toBeGreaterThan(0);
    for (const e of after) {
      const body = order.indexOf(String(e.owner));
      expect(body).toBeGreaterThanOrEqual(0);
      expect(order.indexOf(e.id)).toBeGreaterThan(body);
    }
  });
});

// the patch stays mounted when a lower input drops its building (hidden), and a building new at a higher input gets one
describe("skirt patches across a rerender of the same map", () => {
  const input = (n: number) => villageInput(n, "day", null, "rich", 1);
  const skirtIdsAt = (n: number) =>
    composeScene(input(n), content, { shadows: content.shadowsOf, order: content.staticOrder() })
      .layers.ground.filter((e) => e.kind === "skirt")
      .map((e) => e.id);
  const hostsNow = () => {
    const json = screen.toJSON();
    return (Array.isArray(json) ? json : [json]).flatMap((r) => hostsUnder(r as Host | null));
  };
  const hiddenNow = (id: string) =>
    imagesOf(hostsNow(), id).map(
      (h) => StyleSheet.flatten(h.props.style as never)?.display === "none",
    );

  async function mountAt(n: number) {
    resetVillageRuntime();
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    const tree = (level: number) => (
      <GestureHandlerRootView>
        <VillageMap input={input(level)} />
      </GestureHandlerRootView>
    );
    const view = await render(tree(n));
    await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: AREA.w, height: AREA.h } },
    });
    return async (level: number) => {
      await view.rerender(tree(level));
    };
  }

  test("3 to 1 to 3: every level 3 skirt keeps one host, hidden at 1 when not composed there", async () => {
    const [at3, at1] = [skirtIdsAt(3), skirtIdsAt(1)];
    const dropped = at3.filter((id) => !at1.includes(id));
    expect(dropped.length).toBeGreaterThan(0);
    const to = await mountAt(3);
    expect(at3.map((id) => hiddenNow(id))).toEqual(at3.map(() => [false]));
    await to(1);
    expect(at3.map((id) => hiddenNow(id).length)).toEqual(at3.map(() => 1));
    expect(dropped.map((id) => hiddenNow(id))).toEqual(dropped.map(() => [true]));
    expect(at1.map((id) => hiddenNow(id))).toEqual(at1.map(() => [false]));
    await to(3);
    expect(at3.map((id) => hiddenNow(id))).toEqual(at3.map(() => [false]));
  });

  test("1 to 3: a building new at 3 gets its skirt host after the rerender, absent before", async () => {
    const added = skirtIdsAt(3).filter((id) => !skirtIdsAt(1).includes(id));
    expect(added.length).toBeGreaterThan(0);
    const to = await mountAt(1);
    expect(added.map((id) => hiddenNow(id))).toEqual(added.map(() => []));
    await to(3);
    expect(added.map((id) => hiddenNow(id))).toEqual(added.map(() => [false]));
  });
});
