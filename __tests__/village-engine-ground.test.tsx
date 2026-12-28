import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { Dimensions, Image, PixelRatio, StyleSheet, View } from "react-native";
import * as content from "@/components/village/engine/content";
import { Ground } from "@/components/village/engine/layers/Ground";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { frameScene, openingBox } from "@/src/engine/core/camera";
import { grown, intersects, viewRect } from "@/src/engine/core/reach";
import { composeScene } from "@/src/engine/scene/compose";
import { decodeSize } from "@/src/engine/scene/decode";
import { bled, GROUND_RASTER } from "@/src/engine/scene/ground";
import type { Scene, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

type Node = NonNullable<typeof screen.root>;
type Light = "day" | "night";
const IMAGE = "ViewManagerAdapter_ExpoImage";
const input = (n: number, light: Light = "day") => villageInput(n, light, null, "standard", 1);
const compose = (i: SceneInput): Scene =>
  composeScene(i, content, { shadows: content.shadowsOf, order: content.staticOrder() });
const byId = (id: string) => screen.getByTestId(id, { hidden: true });
const svgsIn = (host: Node) => host.queryAll((n) => n.type === "RNSVGSvgView");
const pathsIn = (host: Node) => host.queryAll((n) => n.type === "RNSVGPath");
const imagesIn = (host: Node) => host.queryAll((n) => n.type === IMAGE);
// layer-ground mounts the baked tiles, then each drawn building's skirt patch (G7-15)
const tileImagesIn = (host: Node) =>
  imagesIn(host).filter((h) => String(h.props.testID).startsWith("ground:"));
const skirtIdsOf = (scene: Scene) =>
  scene.layers.ground.filter((e) => e.kind === "skirt").map((e) => e.id);
const rasterAt = (n: number, light: Light) => content.groundRasterAt(n, light);
const tileIdsOf = (scene: Scene) =>
  scene.layers.ground.filter((e) => e.configId === GROUND_RASTER).map((e) => e.id);
// jest-expo resolves an asset to { testUri } and no uri; a device gives { uri }.
const uriOf = (src: unknown): string | undefined => {
  const r = Image.resolveAssetSource(src as number) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri;
};
type Src = { uri: string; width: number; height: number };
const sourceOf = (host: Node): Src => {
  const s = (host.props.source as Src[] | undefined)?.[0];
  assert(s);
  return s;
};
// An unmeasured map rests on the level its first layout will pick, read on the window (08ab8017e,
// perf DECISIONS row 17): jest's 750x1334 window is level 2. It was 1 when the placeholder was a constant.
const REST = 2;

describe("Ground and World layers", () => {
  test("VillageMap mounts one ExpoImage per baked tile in layer-ground, in tile order, and no world Svg", async () => {
    const i = input(8);
    await render(<VillageMap input={i} />);
    const { tiles } = rasterAt(8, "day");
    expect(tiles.length).toBe(15);
    expect(imagesIn(byId("layer-ground")).map((h) => h.props.testID)).toEqual([
      ...tileIdsOf(compose(i)),
      ...skirtIdsOf(compose(i)),
    ]);
    expect(tileIdsOf(compose(i))).toEqual(tiles.map((_t, k) => `ground:ground.raster@${k},0`));
    expect(svgsIn(byId("layer-world"))).toEqual([]);
    // the painted terrain (world art in production since G8-04): one image per world entity
    const terrain = compose(i).layers.world.map((e) => e.id);
    expect(terrain).toHaveLength(12);
    expect(imagesIn(byId("layer-world")).map((h) => h.props.testID)).toEqual(terrain);
  });

  test.each([1, 12])(
    "level %i: every tile image is { uri, width, height } at the decode size of its pose, contain",
    async (n) => {
      const i = input(n);
      await render(<VillageMap input={i} />);
      const { tiles } = rasterAt(n, "day");
      const hosts = tileImagesIn(byId("layer-ground"));
      expect(hosts.length).toBe(tiles.length);
      // DECISIONS row 13 (e89402d12): at rest level 2+, a tile outside the rest view grown by an eighth
      // decodes at level 1; the unmeasured map's view is the window's (VillageMap openingOn)
      const win = Dimensions.get("window");
      const on = { w: win.width, h: win.height };
      const view = grown(
        viewRect(frameScene(openingBox(compose(i)), on, content.mapMeta.zoom), on),
        0.125,
      );
      hosts.forEach((h, k) => {
        const t = tiles[k];
        assert(t);
        const far = REST >= 2 && !intersects(t.rect, view);
        const want = decodeSize(
          { w: t.rect.w, h: t.rect.h },
          { w: t.size[0], h: t.size[1] },
          PixelRatio.get(),
          null,
          content.mapMeta.zoom.decode[far ? 1 : REST] ?? 1,
        );
        expect(sourceOf(h)).toEqual({ uri: uriOf(t.source), width: want.w, height: want.h });
        expect(sourceOf(h).uri.endsWith(`/${t.key}`)).toBe(true);
        expect(h.props.contentFit).toBe("contain");
        // the reload contract: expo-image hands native the variables as strings, at the decoded level so a host leaving the far set reloads
        expect(h.props.svgVariables).toEqual({ "--detail": String(far ? 1 : REST) });
        const style = StyleSheet.flatten(h.props.style) as Record<string, unknown>;
        expect(style).toMatchObject({
          position: "absolute",
          left: bled(t.rect).x,
          top: bled(t.rect).y,
          width: bled(t.rect).w,
          height: bled(t.rect).h,
        });
      });
    },
  );

  // V01: the flat shadow Svgs drew a violet polygon over the shadow each building's skirt already bakes
  test.each([
    [1, "day"],
    [6, "night"],
    [12, "day"],
    [12, "night"],
  ] as const)(
    "level %i %s: the ground and world layers mount no Svg and no path, every shadowed building has its skirt image",
    async (n, light) => {
      const i = input(n, light);
      await render(<VillageMap input={i} />);
      const casters = compose(i).layers.objects.filter((e) => e.traits.shadow);
      expect(casters.length).toBeGreaterThan(0);
      const skirts = compose(i).layers.ground.filter((e) => e.kind === "skirt");
      const mounted = imagesIn(byId("layer-ground")).map((h) => h.props.testID);
      for (const c of casters)
        expect(mounted).toContain(skirts.find((s) => s.owner === c.id)?.id ?? `${c.id} skirt`);
      for (const layer of ["layer-world", "layer-ground"])
        expect([...svgsIn(byId(layer)), ...pathsIn(byId(layer))]).toEqual([]);
    },
  );

  test.each(["day", "night"] as const)(
    "%s: the tile images name this light's keys",
    async (light) => {
      const i = input(12, light);
      await render(<VillageMap input={i} />);
      const mine = rasterAt(12, light).tiles;
      const other = rasterAt(12, light === "day" ? "night" : "day").tiles;
      const hosts = tileImagesIn(byId("layer-ground"));
      expect(hosts.length).toBe(mine.length);
      hosts.forEach((h, k) => {
        expect(sourceOf(h).uri).toBe(uriOf(mine[k]?.source));
      });
      expect(hosts.map((h) => sourceOf(h).uri)).not.toEqual(other.map((t) => uriOf(t.source)));
    },
  );

  test.each(Array.from({ length: 12 }, (_, k) => k + 1))(
    "level %i: each tile's paints and world strings are unique, they are React keys",
    (n) => {
      for (const t of content.groundAt(n).tiles) {
        for (const list of [t.paints, t.world]) {
          const ds = list.map((p) => p.d);
          expect(new Set(ds).size).toBe(ds.length);
        }
      }
    },
  );

  test.each(Array.from({ length: 12 }, (_, k) => k + 1))(
    "level %i: the tile entity ids are unique, they are React keys, and the same at every level",
    (n) => {
      const ids = tileIdsOf(compose(input(n)));
      expect(ids.length).toBe(15);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toEqual(tileIdsOf(compose(input(1))));
    },
  );

  test("Ground draws its tile and skirt images from a cloned scene, identity does not matter", async () => {
    const i = input(12);
    const scene = structuredClone(compose(i));
    await render(
      <View>
        <Ground scene={scene} input={i} light="day" />
      </View>,
    );
    expect(
      screen.root
        ?.queryAll((n) => n.type === IMAGE, { includeSelf: true })
        .map((h) => h.props.testID),
    ).toEqual([...tileIdsOf(scene), ...skirtIdsOf(scene)]);
  });

  test("a higher level mounts as many tile images, never fewer", async () => {
    const tilesAt = () => tileImagesIn(byId("layer-ground")).map((h) => String(h.props.testID));
    const { rerender } = await render(<VillageMap input={input(3)} />);
    const t3 = tilesAt();
    expect(t3.length).toBe(15);
    await rerender(<VillageMap input={input(8)} />);
    const t8 = tilesAt();
    expect(t8.length).toBeGreaterThanOrEqual(t3.length);
    for (const id of t3) expect(t8).toContain(id);
    // the world layer never held anything
    expect(svgsIn(byId("layer-world"))).toEqual([]);
  });
});
