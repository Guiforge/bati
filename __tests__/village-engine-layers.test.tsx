import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { colourOf } from "@/components/village/engine/colour";
import * as content from "@/components/village/engine/content";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { rawColors } from "@/constants/rawColors";
import { ambiance } from "@/src/engine/lighting/ambiance";
import { composeScene } from "@/src/engine/scene/compose";
import * as costs from "@/src/engine/scene/costs";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Scene, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

// The map composes over this module. The two forest tests below are about painted forest masses, which exist only once the forest art is production: true (G5-36 drops the rest), so they run with that flag on.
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

type Node = NonNullable<typeof screen.root>;
type Light = "day" | "night";
const SVG = "RNSVGSvgView";
const input = (n: number, light: Light = "day", quality: SceneInput["quality"] = "standard") =>
  villageInput(n, light, null, quality, 1);
const compose = (i: SceneInput): Scene =>
  composeScene(i, content, { shadows: content.shadowsOf, order: content.staticOrder() });
const all = (pred: (n: Node) => boolean) => {
  assert(screen.root);
  return screen.root.queryAll(pred, { includeSelf: true });
};
// the map hides its descendants from accessibility, so every query opts in to them
const byId = (id: string) => screen.getByTestId(id, { hidden: true });
const views = () => all((n) => n.type === "View");
const idOf = (n: Node) => n.props.testID as string | undefined;
const ids = (host: Node) =>
  host.queryAll((n) => n.type === "View" && !!idOf(n)).map((n) => idOf(n) as string);
// G8L-01: a lone image (a forest tree) is its own host under `<id>/body`, in tree order with the Views
const IMAGE = "ViewManagerAdapter_ExpoImage";
const entityIds = (host: Node) =>
  host
    .queryAll((n) => (n.type === "View" || n.type === IMAGE) && !!idOf(n))
    .map((n) => (idOf(n) as string).replace(/\/body$/, ""))
    .filter((id, k, all) => all.indexOf(id) === k);
const entityHost = (id: string) => screen.queryByTestId(id, { hidden: true }) ?? byId(`${id}/body`);
const svgsIn = (host: Node) => host.queryAll((n) => n.type === SVG, { includeSelf: true });
const hostChildren = (host: Node) => host.children.filter((c): c is Node => typeof c !== "string");

const POOL_NIGHT = 12;
const ambianceOf = (n: number, light: Light) => compose(input(n, light)).layers.ambiance;
describe("VillageMap layers", () => {
  afterEach(() => {
    mockProduction.on = false;
  });

  test("the camera holds the eight layer hosts in LAYERS order", async () => {
    await render(<VillageMap input={input(6)} />);
    const camera = byId("village-camera");
    expect(camera.parent && idOf(camera.parent as Node)).toBe("village-map");
    const kids = hostChildren(camera);
    expect(kids.map(idOf)).toEqual(LAYERS.map((l) => `layer-${l}`));
    expect(kids.every((k) => k.type === "View")).toBe(true);
    expect(LAYERS).toEqual([
      "world",
      "ground",
      "paintedForest",
      "ambiance",
      "objects",
      "air",
      "cloudShadows",
      "overlay",
    ]);
  });

  // DECISIONS 2026-11-17, ruling 3: the light rays went
  test("by day the ambiance layer holds veil, wash, vignette, in that order, and no ray band", async () => {
    const es = compose(input(6)).layers.ambiance;
    const veil = es.find((e) => e.configId === "veil");
    assert(veil);
    await render(<VillageMap input={input(6)} />);
    expect(ids(byId("layer-ambiance"))).toEqual([
      "ambiance-clip",
      veil.id,
      "ambiance-wash",
      "ambiance-vignette",
    ]);
  });

  // G8L-06: no veil and no code pool by night, the pools are baked into the buildings' skirts
  test("at night the layer holds the vignette alone: no veil, no wash, no pool", async () => {
    expect(ambianceOf(POOL_NIGHT, "night")).toEqual([]);
    await render(<VillageMap input={input(POOL_NIGHT, "night")} />);
    expect(ids(byId("layer-ambiance"))).toEqual(["ambiance-clip", "ambiance-vignette"]);
  });

  test("vignette and wash are plain Views without any Svg, the wash takes its colour and opacity from the day ambiance", async () => {
    await render(<VillageMap input={input(6)} />);
    const wash = byId("ambiance-wash");
    const vignette = byId("ambiance-vignette");
    for (const h of [wash, vignette]) {
      expect(h.type).toBe("View");
      expect(svgsIn(h)).toEqual([]);
    }
    const view = ambiance(content.mapAt(12).ambiances, "day", input(6).biome);
    assert(view.wash);
    const colours = rawColors as Record<string, string>;
    const style = StyleSheet.flatten(wash.props.style);
    expect(style?.backgroundColor).toBe(colours[view.wash.colour]);
    expect(style?.opacity).toBe(view.wash.opacity);
  });

  test("the in-bounds vignette reaches its edge colour on every side, so it meets beyond-vignette", async () => {
    await render(<VillageMap input={input(6)} />);
    const view = ambiance(content.mapAt(12).ambiances, "day", input(6).biome);
    const image = StyleSheet.flatten(byId("ambiance-vignette").props.style)?.backgroundImage;
    expect(image).toMatch(/^radial-gradient\(closest-side, /);
    expect(image).toContain(colourOf(view.vignette.edge));
  });

  test("no ambiance Svg is drawn at night: the pools are baked rasters in the skirts", async () => {
    await render(<VillageMap input={input(POOL_NIGHT, "night")} />);
    expect(svgsIn(byId("layer-ambiance"))).toEqual([]);
  });

  test.each(["day", "night"] as const)(
    "%s: every ambiance host sits before layer-objects and before every sprite",
    async (light) => {
      const n = light === "day" ? 6 : POOL_NIGHT;
      await render(<VillageMap input={input(n, light)} />);
      // G8-04: a skirt piece is an image host under its id, in the same tree order as the Views
      // G8L-01: a lone image is under `<id>/body`; any other entity's View comes before its body, so indexOf still finds the host
      const order = all((x) => x.type === "View" || x.type === IMAGE).map((x) =>
        idOf(x)?.replace(/\/body$/, ""),
      );
      const objects = order.indexOf("layer-objects");
      const lastAmbiance = Math.max(...ids(byId("layer-ambiance")).map((id) => order.indexOf(id)));
      expect(objects).toBeGreaterThan(-1);
      expect(lastAmbiance).toBeGreaterThan(-1);
      expect(lastAmbiance).toBeLessThan(objects);
      const sprites = compose(input(n, light)).layers.objects.map((e) => order.indexOf(e.id));
      expect(sprites.length).toBeGreaterThan(0);
      for (const s of sprites) expect(s).toBeGreaterThan(lastAmbiance);
    },
  );

  test("the painted forest mounts only with its flag, the layer host always mounts", async () => {
    mockProduction.on = true;
    const on = input(12);
    const forest = compose(on).layers.paintedForest;
    expect(forest.length).toBeGreaterThan(0);
    await render(<VillageMap input={on} />);
    expect(entityIds(byId("layer-paintedForest"))).toEqual(forest.map((e) => e.id));
    await screen.unmount();
    const off = { ...on, layers: { ...on.layers, paintedForest: false } };
    await render(<VillageMap input={off} />);
    expect(entityIds(byId("layer-paintedForest"))).toEqual([]);
  });

  test("a forest tree once mounted stays mounted as the village level rises", async () => {
    mockProduction.on = true;
    const { rerender } = await render(<VillageMap input={input(1)} />);
    const seen = new Set(entityIds(byId("layer-paintedForest")));
    let dropped = 0;
    for (let n = 2; n <= 12; n++) {
      const now = new Set(compose(input(n)).layers.paintedForest.map((e) => e.id));
      for (const id of seen) if (!now.has(id)) dropped++;
      await rerender(<VillageMap input={input(n)} />);
      const mountedIds = entityIds(byId("layer-paintedForest"));
      for (const id of seen) {
        expect(mountedIds).toContain(id);
        // a dropped tree stops drawing; a current one draws
        const display = StyleSheet.flatten(entityHost(id).props.style)?.display;
        expect(display === "none").toBe(!now.has(id));
      }
      for (const id of now) seen.add(id);
    }
    // the scene does drop trees between levels, so this test proves the layer holds them
    expect(dropped).toBeGreaterThan(0);
  });

  test("cloud shadows mount by day at rich quality and not at night", async () => {
    expect(content.mapMeta.quality.rich.cloudShadows).toBe(true);
    const day = input(6, "day", "rich");
    const clouds = compose(day).layers.cloudShadows;
    expect(clouds.length).toBeGreaterThan(0);
    const { rerender } = await render(<VillageMap input={day} />);
    expect(ids(byId("layer-cloudShadows"))).toEqual(clouds.map((e) => e.id));
    const night = input(6, "night", "rich");
    expect(compose(night).layers.cloudShadows).toEqual([]);
    await rerender(<VillageMap input={night} />);
    expect(ids(byId("layer-cloudShadows"))).toEqual([]);
  });

  test("layer-air and layer-overlay have no children", async () => {
    await render(<VillageMap input={input(6)} />);
    expect(byId("layer-air").children).toEqual([]);
    expect(byId("layer-overlay").children).toEqual([]);
  });

  test("the vignette and wash cost two host views each (in the bounds and beyond), no band is drawn and no rays row is left", async () => {
    const two = {
      hostViews: 2,
      animatedHosts: 0,
      fabricProps: 0,
      svgs: [],
      images: 0,
      paths: 0,
      groups: 0,
    };
    expect(costs.AMBIANCE_VIEW_COSTS).toEqual({ vignette: two, wash: two });
    expect(Object.keys(costs.AMBIANCE_COSTS)).toEqual(["veil", "pool", "hearth"]);
    await render(<VillageMap input={input(6)} />);
    expect(ids(byId("layer-ambiance")).filter((id) => /\/band\d+$/.test(id))).toEqual([]);
  });
});
