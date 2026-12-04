import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, Image, PixelRatio, StyleSheet } from "react-native";
import * as Reanimated from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { frameScene, openingBox } from "@/src/engine/core/camera";
import { visibleSet } from "@/src/engine/core/reach";
import { artOf } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { decodeSize } from "@/src/engine/scene/decode";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

type Node = NonNullable<typeof screen.root>;
type Light = "day" | "night";
const IMAGE = "ViewManagerAdapter_ExpoImage";
const LEVELS = [1, 6, 12];
const input = (n: number, light: "day" | "night" = "day") =>
  villageInput(n, light, null, "standard", 1);
const compose = (i: SceneInput): Scene =>
  composeScene(i, content, { shadows: content.shadowsOf, order: content.staticOrder() });
const objectsOf = (n: number, light: "day" | "night" = "day") =>
  compose(input(n, light)).layers.objects;

type Src = { uri: string; width: number; height: number };
const all = (pred: (n: Node) => boolean) => {
  assert(screen.root);
  return screen.root.queryAll(pred, { includeSelf: true });
};
// the map hides its descendants from accessibility, so every query opts in to them
const byId = (id: string) => screen.getByTestId(id, { hidden: true });
// the scene's art hosts have a { uri } source; the rank coins and laurel (G8L-93) are bundled assets (a { testUri } under jest) with no load gate
const imageHosts = () =>
  all(
    (n) =>
      n.type === IMAGE &&
      (n.props.source as { uri?: string }[] | undefined)?.[0]?.uri !== undefined,
  );
const sourceOf = (host: Node): Src => {
  const s = (host.props.source as Src[] | undefined)?.[0];
  assert(s);
  return s;
};
// jest-expo resolves an asset to { testUri } and no uri; a device gives { uri }.
const uriOf = (src: unknown): string | undefined => {
  const r = Image.resolveAssetSource(src as number) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri;
};
/** Every uri the art tables hold under one light, at any depth, so any kind the map draws is covered. */
const lightUris = (node: unknown, l: Light, out = new Set<string>()): Set<string> => {
  if (!node || typeof node !== "object") return out;
  const lit = (node as Record<string, unknown>)[l] as { src?: unknown } | undefined;
  const uri = lit?.src === undefined ? undefined : uriOf(lit.src);
  if (uri) out.add(uri);
  for (const [k, v] of Object.entries(node)) if (k !== "day" && k !== "night") lightUris(v, l, out);
  return out;
};
/** The mounted entity roots, in tree order. */
const mounted = (entities: readonly Entity[]) => {
  const ids = new Set(entities.map((e) => e.id));
  const views = new Set(all((n) => n.type === "View").map((n) => String(n.props.testID)));
  // G8-04: a skirt piece is an image host under its id, not a View (its art is now on);
  // G8L-01: a painted lone image (costs.ts isLoneImage) is an image under `<id>/body` with no View of its id
  const rootId = (n: Node) => {
    const id = String(n.props.testID);
    if (n.type === "View") return ids.has(id) ? id : undefined;
    const lone = id.replace(/\/body$/, "");
    return ids.has(id) || (ids.has(lone) && !views.has(lone)) ? lone : undefined;
  };
  return all((n) => (n.type === "View" || n.type === IMAGE) && rootId(n) !== undefined).map(
    (n) => rootId(n) as string,
  );
};
const rootOf = (id: string) => screen.queryByTestId(id, { hidden: true }) ?? byId(`${id}/body`);
const isHidden = (id: string) => StyleSheet.flatten(rootOf(id).props.style)?.display === "none";

describe("VillageMap objects layer", () => {
  test.each(LEVELS)(
    "level %i mounts every objects entity once under its id, in scene order",
    async (n) => {
      const objects = objectsOf(n);
      await render(<VillageMap input={input(n)} />);
      expect(objects.length).toBeGreaterThan(0);
      expect(mounted(objects)).toEqual(objects.map((e) => e.id));
    },
  );

  test("the root is hidden from TalkBack and VoiceOver", async () => {
    await render(<VillageMap input={input(6)} />);
    const root = byId("village-map");
    expect(root.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(root.props.accessibilityElementsHidden).toBe(true);
  });

  test.each(LEVELS)(
    "level %i image sources are { uri, width, height } at the decode size, contain or cover",
    async (n) => {
      await render(<VillageMap input={input(n)} />);
      const hosts = imageHosts();
      expect(hosts.length).toBeGreaterThan(0);
      for (const h of hosts) {
        expect(Object.keys(sourceOf(h)).sort()).toEqual(["height", "uri", "width"]);
        expect(typeof sourceOf(h).uri).toBe("string");
        expect(["contain", "cover"]).toContain(h.props.contentFit);
      }
      // an unmeasured map frames the window: level 2 on the test window, hosts off that view at level 1
      const scene = compose(input(n));
      const { width: w, height: h } = Dimensions.get("window");
      const seen = visibleSet(
        scene,
        frameScene(openingBox(scene), { w, h }, content.mapMeta.zoom),
        { w, h },
        0.125,
      );
      let checked = 0;
      for (const e of objectsOf(n)) {
        const body = e.slot.find((s) => s.part === "body");
        const art = body && artOf(e, body.visual, content, "day");
        if (!art) continue;
        const size = decodeSize(
          { w: e.pose.w, h: e.pose.h },
          { w: art.w, h: art.h },
          PixelRatio.get(),
          null,
          content.mapMeta.zoom.decode[seen.has(e.id) ? 2 : 1] ?? 1,
        );
        const host = byId(`${e.id}/body`);
        // jest's testUri ends with the asset path, so this ties the drawn painting to artOf, the lookup the budget sizes from.
        const { uri, ...decoded } = sourceOf(host);
        expect(decoded).toEqual({ width: size.w, height: size.h });
        expect(uri.endsWith(`/${art.key}`)).toBe(true);
        checked++;
      }
      expect(checked).toBeGreaterThan(0);
    },
  );

  test("a stage change swaps the body source and keeps the same host", async () => {
    const base = input(6);
    // a building and a rank whose drawn body visual differs from its level 6 one
    const bodyOf = (i: SceneInput, id: string) =>
      compose(i)
        .layers.objects.find((e) => e.kind === "building" && e.configId === id)
        ?.slot.find((s) => s.part === "body")?.visual;
    let pick: { id: string; next: SceneInput } | undefined;
    for (const id of Object.keys(base.drawn)) {
      for (let r = 1; r <= 12 && !pick; r++) {
        const next = { ...base, drawn: { ...base.drawn, [id]: r } } as SceneInput;
        const was = bodyOf(base, id);
        const now = bodyOf(next, id);
        if (was && now && was !== now) pick = { id, next };
      }
      if (pick) break;
    }
    assert(pick);
    const entity = objectsOf(6).find((e) => e.kind === "building" && e.configId === pick?.id);
    assert(entity);
    const { rerender } = await render(<VillageMap input={base} />);
    const before = byId(`${entity.id}/body`);
    const uri = sourceOf(before).uri;
    await rerender(<VillageMap input={pick.next} />);
    const after = byId(`${entity.id}/body`);
    expect(sourceOf(after).uri).not.toBe(uri);
    expect(after).toBe(before);
  });

  test("each higher level (1, 6, 12) mounts every entity the lower one mounted", async () => {
    const { rerender } = await render(<VillageMap input={input(1)} />);
    const first = mounted([...objectsOf(1), ...objectsOf(6), ...objectsOf(12)]);
    await rerender(<VillageMap input={input(6)} />);
    const second = mounted([...objectsOf(1), ...objectsOf(6), ...objectsOf(12)]);
    await rerender(<VillageMap input={input(12)} />);
    const third = mounted([...objectsOf(1), ...objectsOf(6), ...objectsOf(12)]);
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(first.length);
    expect(third.length).toBeGreaterThan(second.length);
    for (const id of first) expect(second).toContain(id);
    for (const id of second) expect(third).toContain(id);
  });

  test("a lower input keeps the removed entities mounted and hidden", async () => {
    const high = objectsOf(12);
    const low = new Set(objectsOf(1).map((e) => e.id));
    const removed = high.filter((e) => !low.has(e.id));
    expect(removed.length).toBeGreaterThan(0);
    const { rerender } = await render(<VillageMap input={input(12)} />);
    await rerender(<VillageMap input={input(1)} />);
    for (const e of removed) expect(isHidden(e.id)).toBe(true);
    for (const e of objectsOf(1)) expect(isHidden(e.id)).toBe(false);
  });

  // the ground's baked tiles are images too: their uris belong to a light, like the art tables'
  test.each(["day", "night"] as const)("%s mounts only its own light set", async (light) => {
    const other = light === "day" ? "night" : "day";
    const tileUris = (l: Light) =>
      content.groundRasterAt(6, l).tiles.map((t) => uriOf(t.source) ?? "");
    const uris = (l: Light) => new Set([...lightUris(content.art, l), ...tileUris(l)]);
    const mine = uris(light);
    const theirs = [...uris(other)].filter((u) => !mine.has(u));
    expect(theirs.length).toBeGreaterThan(0);
    expect(tileUris(light).filter((u) => !tileUris(other).includes(u)).length).toBeGreaterThan(0);
    await render(<VillageMap input={input(6, light)} />);
    const mountedUris = imageHosts().map((h) => sourceOf(h).uri);
    expect(mountedUris.length).toBeGreaterThan(0);
    for (const u of mountedUris) expect(mine).toContain(u);
    for (const u of theirs) expect(mountedUris).not.toContain(u);
    // every baked tile of this light is mounted
    for (const u of tileUris(light)) expect(mountedUris).toContain(u);
  });
});

// ---- G7-05: the ground is ready when every baked tile image reported, not when ten vector tiles did

const FADE_MS = 220;
const WAIT_MS = 2500;
const TILE = "ground:ground.raster@";
const opacity = () =>
  (
    Reanimated.getAnimatedStyle as unknown as (c: { props: Record<string, unknown> }) => {
      opacity?: number;
    }
  )(byId("village-camera") as never).opacity;
const tileImages = () => imageHosts().filter((h) => String(h.props.testID).startsWith(TILE));
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const load = (hosts: readonly Node[]) =>
  act(async () => {
    for (const h of hosts) await fireEvent(h, "load", { nativeEvent: { source: {} } });
  });

describe("VillageMap ground readiness", () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test("level 12: as many tile images loaded as there were vector tiles keep the map clear until the 2.5 s cap", async () => {
    await render(<VillageMap input={input(12)} />);
    const tiles = tileImages();
    expect(tiles.length).toBe(content.groundRasterAt(12, "day").tiles.length);
    expect(tiles.length).toBe(15);
    expect(content.groundAt(12).tiles.length).toBeLessThan(tiles.length);
    await load(tiles.slice(0, content.groundAt(12).tiles.length));
    await advance(WAIT_MS - 1);
    expect(opacity()).toBe(0);
    await advance(1 + FADE_MS);
    expect(opacity()).toBe(1);
  });

  test("level 12: the art loaded, the last of the fifteen tile images loading shows the map, fading over 220 ms", async () => {
    await render(<VillageMap input={input(12)} />);
    const tiles = tileImages();
    expect(tiles.length).toBe(15);
    await load(imageHosts().filter((h) => !tiles.includes(h)));
    await load(tiles.slice(1));
    await advance(100);
    expect(opacity()).toBe(0);
    await load(tiles.slice(0, 1));
    await advance(FADE_MS / 2);
    const mid = opacity() ?? 0;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    await advance(FADE_MS / 2);
    expect(opacity()).toBe(1);
  });
});
