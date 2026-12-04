import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { Dimensions, Image, PixelRatio, processColor, StyleSheet, View } from "react-native";
import * as content from "@/components/village/engine/content";
import { Ground } from "@/components/village/engine/layers/Ground";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { rawColors } from "@/constants/rawColors";
import { frameScene, openingBox } from "@/src/engine/core/camera";
import { grown, intersects, viewRect } from "@/src/engine/core/reach";
import { composeScene } from "@/src/engine/scene/compose";
import { decodeSize } from "@/src/engine/scene/decode";
import { bled, GROUND_RASTER } from "@/src/engine/scene/ground";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";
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
const colours = rawColors as Record<string, string>;
// react-native-svg exposes fill as { type: 0, payload: argb }, clipRule as 1 (nonzero) or 0 (evenodd), clipPath as the id
const colourPayload = (c: { payload?: number } | null | undefined) => (c?.payload ?? 0) >>> 0;
const argb = (name: string) => (processColor(colours[name]) as number) >>> 0;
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
// the Svg of a tile is absolute at the tile's rect, its width and height the rect's
const rectOf = (svg: Node) => {
  const st = StyleSheet.flatten(svg.props.style) as { left: number; top: number };
  return { x: st.left, y: st.top, w: svg.props.width as number, h: svg.props.height as number };
};
const rectKey = (r: { x: number; y: number }) => `${r.x},${r.y}`;
const ancestors = (n: Node) => {
  const out: Node[] = [];
  for (let a = n.parent; a; a = a.parent) out.push(a);
  return out;
};
const inShadowGroup = (p: Node) =>
  ancestors(p).some(
    (a) => a.type === "RNSVGClipPath" || (a.type === "RNSVGGroup" && a.props.clipPath),
  );
// the shadow paths of one tile Svg: the Paths of its ClipPath
const clipDs = (svg: Node) =>
  svg
    .queryAll((n) => n.type === "RNSVGClipPath")
    .flatMap((c) => pathsIn(c).map((p) => p.props.d as string));
// Answer 3: a tile's shadows are looked up by the baked-tile ids the shipped shadows list, no geometry.
const tileId = (i: number) => `ground:${GROUND_RASTER}@${i},0`;
const listsTile = (s: { tiles: readonly string[] }, i: number) => s.tiles.includes(tileId(i));
const shadowOf = (e: Entity) => {
  const name = e.traits?.shadowStage;
  return e.traits?.shadow && name !== undefined ? content.shadowsOf(e.configId)[name] : undefined;
};
const tileShadows = (tiles: readonly unknown[], scene: Scene) =>
  tiles.map((_t, i) => {
    const out: string[] = [];
    for (const e of Object.values(scene.layers).flat()) {
      const s = shadowOf(e);
      if (s && listsTile(s, i) && !out.includes(s.path)) out.push(s.path);
    }
    return out;
  });
const numbersOf = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const sorted = (xs: readonly string[]) => [...xs].sort();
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

  test.each([1, 12])(
    "level %i: each Svg that remains is a shadow tile, within 1024 px at density 3, one per baked tile that has a shadow",
    async (n) => {
      const i = input(n);
      await render(<VillageMap input={i} />);
      const scene = compose(i);
      const { tiles } = rasterAt(n, "day");
      const shadows = tileShadows(tiles, scene);
      const svgs = [...svgsIn(byId("layer-world")), ...svgsIn(byId("layer-ground"))];
      const shadowed = tiles.filter((_t, k) => (shadows[k]?.length ?? 0) > 0);
      expect(shadowed.length).toBeGreaterThan(0);
      expect(svgs.map((s) => rectOf(s))).toEqual(shadowed.map((t) => t.rect));
      for (const s of svgs) {
        expect(s.props.width * 3).toBeLessThanOrEqual(1024);
        expect(s.props.height * 3).toBeLessThanOrEqual(1024);
      }
    },
  );

  test("every clipped group uses the nonzero clip rule, one per shadowed tile, and level 12 has some", async () => {
    const i = input(12);
    await render(<VillageMap input={i} />);
    const { tiles } = rasterAt(12, "day");
    const shadows = tileShadows(tiles, compose(i));
    const groups = [byId("layer-world"), byId("layer-ground")]
      .flatMap((l) => l.queryAll((n) => n.type === "RNSVGGroup"))
      .filter((g) => g.props.clipPath);
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.length).toBe(shadows.filter((s) => s.length > 0).length);
    for (const g of groups) expect(g.props.clipRule).toBe(1);
  });

  test("the world and ground layers mount no RNSVGPath outside the cast-shadow groups", async () => {
    const i = input(12);
    await render(<VillageMap input={i} />);
    const paths = [byId("layer-world"), byId("layer-ground")].flatMap(pathsIn);
    // the shadow Paths exist: the check below is not vacuous
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((p) => !inShadowGroup(p))).toEqual([]);
    expect(pathsIn(byId("layer-world"))).toEqual([]);
  });

  test("the layers draw the shipped shadow strings and compute none, no ground paint is drawn as a path", async () => {
    const i = input(12);
    await render(<VillageMap input={i} />);
    const scene = compose(i);
    const { tiles } = rasterAt(12, "day");
    const shadows = tileShadows(tiles, scene);
    const stagePaths = new Set(
      scene.layers.objects.flatMap((e) =>
        Object.values(content.shadowsOf(e.configId)).map((s) => s.path),
      ),
    );
    const svgs = svgsIn(byId("layer-ground"));
    // each Svg's ClipPath holds exactly its tile's shadow paths, shipped strings
    expect(svgs.map(clipDs)).toEqual(shadows.filter((s) => s.length > 0).map((s) => [...s]));
    const allD = pathsIn(byId("layer-ground")).map((p) => p.props.d as string);
    for (const d of svgs.flatMap(clipDs)) expect(stagePaths.has(d)).toBe(true);
    // the one other Path of a tile is the shadow fill: the tile's rect, four corners
    svgs.forEach((svg) => {
      const r = rectOf(svg);
      const fills = svg
        .queryAll((n) => n.type === "RNSVGGroup" && Boolean(n.props.clipPath))
        .flatMap(pathsIn);
      expect(fills.length).toBe(1);
      expect(new Set(numbersOf(String(fills[0]?.props.d)))).toEqual(
        new Set([r.x, r.y, r.x + r.w, r.y + r.h]),
      );
    });
    // nothing of the vector ground survives: fields, roads, stream, island, tile paints and world paints
    const vector = content.groundAt(12);
    const gone = new Set([
      ...vector.tiles.flatMap((t) => [
        t.island,
        ...t.paints.map((p) => p.d),
        ...t.world.map((p) => p.d),
      ]),
      ...vector.stream.banks,
      vector.stream.band,
      vector.stream.core,
      ...Object.values(content.fieldsAt(12)).flatMap((f) => [f.fill, f.furrows, f.paleFurrows]),
      ...Object.values(content.roadsAt(12)).map((p) => p.d),
    ]);
    expect(allD.filter((d) => gone.has(d))).toEqual([]);
    expect(sorted(allD).length).toBeGreaterThan(0);
  });

  test.each([
    ["day", "isoOmbrePeinte"],
    ["night", "isoOmbrePeinte"],
  ] as const)(
    "%s: the tile images name this light's keys and the shadow fill is %s from rawColors",
    async (light, colour) => {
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
      const fills = svgsIn(byId("layer-ground")).flatMap((svg) =>
        svg
          .queryAll((n) => n.type === "RNSVGGroup" && Boolean(n.props.clipPath))
          .flatMap(pathsIn)
          .map((p) => colourPayload(p.props.fill)),
      );
      expect(fills.length).toBeGreaterThan(0);
      expect(new Set(fills)).toEqual(new Set([argb(colour)]));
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

  test("level 12: the shadow Svgs mounted are exactly the tiles the shipped shadows of the shadowed entities list", async () => {
    const i = input(12);
    await render(<VillageMap input={i} />);
    const scene = compose(i);
    const listed = new Set(
      Object.values(scene.layers)
        .flat()
        .flatMap((e) => shadowOf(e)?.tiles ?? []),
    );
    expect(listed.size).toBeGreaterThan(0);
    const { tiles } = rasterAt(12, "day");
    expect([...listed].every((id) => tileIdsOf(scene).includes(id))).toBe(true);
    const mounted = [...svgsIn(byId("layer-world")), ...svgsIn(byId("layer-ground"))].map((s) =>
      rectKey(rectOf(s)),
    );
    expect(mounted).toEqual(
      tiles.filter((_t, k) => listed.has(tileId(k))).map((t) => rectKey(t.rect)),
    );
  });

  test("a building's shadow path is drawn only in the tile Svgs its shipped shadow lists", async () => {
    const i = input(12);
    await render(<VillageMap input={i} />);
    const { tiles } = rasterAt(12, "day");
    const svgs = new Map(svgsIn(byId("layer-ground")).map((s) => [rectKey(rectOf(s)), clipDs(s)]));
    let checked = 0;
    for (const e of compose(i).layers.objects) {
      const name = e.traits?.shadowStage;
      // a crown (the keep, the monument) bakes its own cast shadow into its skirt: no shipped shadow lists it (G8L-48)
      if (!name || e.traits?.crown) continue;
      const stage = content.shadowsOf(e.configId)[name];
      assert(stage);
      const want = tiles.filter((_t, i) => listsTile(stage, i)).map((t) => rectKey(t.rect));
      const got = tiles
        .map((t) => rectKey(t.rect))
        .filter((k) => svgs.get(k)?.includes(stage.path));
      expect(got).toEqual(want);
      if (want.length > 0) checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  test("Ground draws its tile images and shadow paths from a cloned scene, identity does not matter", async () => {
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
    const { tiles } = rasterAt(12, "day");
    const got = new Map(
      screen.root
        ?.queryAll((n) => n.type === "RNSVGSvgView", { includeSelf: true })
        .map((s) => [rectKey(rectOf(s)), clipDs(s)]),
    );
    let checked = 0;
    for (const e of scene.layers.objects) {
      const name = e.traits?.shadowStage;
      // a crown (the keep, the monument) bakes its own cast shadow into its skirt: no shipped shadow lists it (G8L-48)
      if (!name || e.traits?.crown) continue;
      const stage = content.shadowsOf(e.configId)[name];
      assert(stage);
      const want = tiles.filter((_t, i) => listsTile(stage, i)).map((t) => rectKey(t.rect));
      expect(
        tiles.map((t) => rectKey(t.rect)).filter((k) => got.get(k)?.includes(stage.path)),
      ).toEqual(want);
      if (want.length > 0) checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  test.each([
    ["an unknown shadowStage", true],
    ["a missing shadowStage", false],
  ])("Ground throws when an entity has %s", async (_n, unknown) => {
    const i = input(12);
    const scene = structuredClone(compose(i));
    const e = scene.layers.objects.find((o) => o.traits?.shadow && o.traits.shadowStage);
    assert(e?.traits);
    if (unknown) e.traits.shadowStage = "nope";
    else delete e.traits.shadowStage;
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(
        render(
          <View>
            <Ground scene={scene} input={i} light="day" />
          </View>,
        ),
      ).rejects.toThrow(/no shipped shadow/);
    } finally {
      spy.mockRestore();
    }
  });

  test("a higher level mounts as many tile images, never fewer, and its shadow Svgs only grow", async () => {
    const tilesAt = () => tileImagesIn(byId("layer-ground")).map((h) => String(h.props.testID));
    const svgKeys = () => svgsIn(byId("layer-ground")).map((s) => rectKey(rectOf(s)));
    const { rerender } = await render(<VillageMap input={input(3)} />);
    const t3 = tilesAt();
    const s3 = svgKeys();
    expect(t3.length).toBe(15);
    expect(s3.length).toBeGreaterThan(0);
    await rerender(<VillageMap input={input(8)} />);
    const [t8, s8] = [tilesAt(), svgKeys()];
    expect(t8.length).toBeGreaterThanOrEqual(t3.length);
    for (const id of t3) expect(t8).toContain(id);
    expect(s8.length).toBeGreaterThanOrEqual(s3.length);
    for (const k of s3) expect(s8).toContain(k);
    // the world layer never held anything
    expect(svgsIn(byId("layer-world"))).toEqual([]);
  });
});
