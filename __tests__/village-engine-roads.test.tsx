import { render, screen } from "@testing-library/react-native";
import { Image, processColor } from "react-native";
import * as content from "@/components/village/engine/content";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { rawColors } from "@/constants/rawColors";
import type { RoadPiece } from "@/content/village/generated/types";
import roadKinds from "@/content/village/map/roads.json";
import { ROAD_LOOKS, type RoadPaint, roadPaints } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { GROUND_RASTER } from "@/src/engine/scene/ground";
import { villageInput } from "@/tools/engine/scene-cmd";

type Node = NonNullable<typeof screen.root>;
type Light = "day" | "night";
const colours = rawColors as Record<string, string>;
const argb = (name: string) => (processColor(colours[name]) as number) >>> 0;
const payload = (c: { payload?: number } | null | undefined) => (c?.payload ?? 0) >>> 0;
const piece = (kind: RoadPiece["kind"], look: string, d: string, extra = {}): RoadPiece => ({
  kind,
  look,
  footprint: { corner: [0, 0], size: [1, 1] },
  pose: { x: 0, y: 0, w: 1, h: 1 },
  d,
  ...extra,
});

describe("ROAD_LOOKS and roadPaints", () => {
  test("ROAD_LOOKS has a row for every look of roads.json kinds", () => {
    const looks = Object.values(roadKinds.kinds).map((k) => k.look);
    expect(Object.keys(ROAD_LOOKS)).toEqual(expect.arrayContaining(looks));
    expect(ROAD_LOOKS.road_earth?.fill).toEqual({ day: "isoChemin", night: "isoCheminNuit" });
    expect(ROAD_LOOKS.road_stones?.fill).toEqual({
      day: "isoRueEmpierree",
      night: "isoRueEmpierreeNuit",
    });
    expect(ROAD_LOOKS.road_paving?.fill).toEqual({ day: "isoRuePave", night: "isoRuePaveNuit" });
  });

  test("one paint per look in ROAD_LOOKS order, d joined in input order, day tokens", () => {
    const ps = [
      piece("paving", "road_paving", "P1"),
      piece("earth", "road_earth", "E1"),
      piece("earth", "road_earth", "E2"),
      piece("stones", "road_stones", "S1"),
    ];
    expect(roadPaints(ps, "day")).toEqual([
      { key: "road_earth", d: "E1E2", fill: "isoChemin", fillOpacity: 1 },
      { key: "road_stones", d: "S1", fill: "isoRueEmpierree", fillOpacity: 1 },
      { key: "road_paving", d: "P1", fill: "isoRuePave", fillOpacity: 1 },
    ] satisfies RoadPaint[]);
  });

  test("night tokens", () => {
    const ps = [
      piece("earth", "road_earth", "E"),
      piece("stones", "road_stones", "S"),
      piece("paving", "road_paving", "P"),
    ];
    expect(roadPaints(ps, "night").map((p) => p.fill)).toEqual([
      "isoCheminNuit",
      "isoRueEmpierreeNuit",
      "isoRuePaveNuit",
    ]);
  });

  test("a look with no piece gives no paint", () => {
    expect(roadPaints([piece("stones", "road_stones", "S")], "day")).toEqual([
      { key: "road_stones", d: "S", fill: "isoRueEmpierree", fillOpacity: 1 },
    ]);
    expect(roadPaints([], "day")).toEqual([]);
  });

  test("pavingStones add dark, light and joints paints clipped to the paving paint d", () => {
    const ps = [
      piece("paving", "road_paving", "PV"),
      piece("pavingStones", "road_paving", "J1", { dark: "D1", light: "L1" }),
      piece("pavingStones", "road_paving", "J2", { dark: "D2", light: "L2" }),
    ];
    expect(roadPaints(ps, "day")).toEqual([
      { key: "road_paving", d: "PV", fill: "isoRuePave", fillOpacity: 1 },
      { key: "road_paving:dark", d: "D1D2", fill: "isoPaveSombre", fillOpacity: 0.3, clip: "PV" },
      { key: "road_paving:light", d: "L1L2", fill: "isoPaveClair", fillOpacity: 0.26, clip: "PV" },
      {
        key: "road_paving:joints",
        d: "J1J2",
        fill: "none",
        fillOpacity: 1,
        stroke: { colour: "isoInk", width: 0.7, opacity: 0.3 },
        clip: "PV",
      },
    ]);
    expect(roadPaints(ps, "night").map((p) => p.fill)).toEqual([
      "isoRuePaveNuit",
      "isoPaveSombreNuit",
      "isoPaveClairNuit",
      "none",
    ]);
    expect(roadPaints(ps, "night")[3]?.stroke).toEqual({
      colour: "isoInk",
      width: 0.7,
      opacity: 0.3,
    });
  });

  test("pavingStones without a paving band add no stones paint", () => {
    const ps = [
      piece("earth", "road_earth", "E"),
      piece("pavingStones", "road_paving", "J", { dark: "D", light: "L" }),
    ];
    expect(roadPaints(ps, "day")).toEqual([
      { key: "road_earth", d: "E", fill: "isoChemin", fillOpacity: 1 },
    ]);
  });

  test("an unknown look throws", () => {
    expect(() => roadPaints([piece("earth", "road_lava", "X")], "day")).toThrow(
      "unknown road look: road_lava",
    );
  });
});

const compose = (n: number, light: Light) =>
  composeScene(villageInput(n, light, null, "standard", 1), content, {
    roads: content.roadsAt,
    shadows: content.shadowsOf,
    order: content.staticOrder(),
  });
const IMAGE = "ViewManagerAdapter_ExpoImage";
const TILE = "ground:ground.raster@";
const meets = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
const layerGround = () => screen.getByTestId("layer-ground", { hidden: true });
const pathsIn = (host: Node) => host.queryAll((n) => n.type === "RNSVGPath");
const tileImages = () =>
  layerGround().queryAll((n) => n.type === IMAGE && String(n.props.testID).startsWith(TILE));

// The roads are inside the baked tile images (G7-05): Ground mounts no road path, fill or stroke.
describe("Ground draws the roads through the baked tiles", () => {
  test.each([
    [6, "day"],
    [6, "night"],
    [12, "day"],
    [12, "night"],
  ] as const)(
    "level %i %s: every road entity lies under a mounted tile image, and none of its paints is a Path",
    async (n, light) => {
      const input = villageInput(n, light, null, "standard", 1);
      const scene = compose(n, light);
      await render(<VillageMap input={input} />);
      const pieces = content.roadsAt(n);
      const roads = scene.layers.ground.filter((e) => e.kind === "road");
      expect(roads.length).toBeGreaterThan(0);
      const mounted = new Set(tileImages().map((h) => String(h.props.testID)));
      const tiles = scene.layers.ground.filter((e) => e.configId === GROUND_RASTER);
      expect(tiles.length).toBe(15);
      expect(mounted).toEqual(new Set(tiles.map((e) => e.id)));
      // every road entity is under at least one tile that is mounted
      const bare = roads.filter(
        (r) => !tiles.some((t) => meets(t.pose, r.pose) && mounted.has(t.id)),
      );
      expect(bare.map((r) => r.id)).toEqual([]);
      // no road paint's string, fill colour or clip is drawn as a Path
      const here = roads.flatMap((e) => (pieces[e.id] ? [pieces[e.id] as RoadPiece] : []));
      const want = roadPaints(here, light);
      expect(want.length).toBeGreaterThan(0);
      const paths = pathsIn(layerGround());
      const ds = new Set(paths.map((p) => p.props.d as string));
      const strings = want.flatMap((w) => [w.d, ...(w.clip ? [w.clip] : [])]);
      expect(strings.filter((d) => ds.has(d))).toEqual([]);
      const fills = new Set(paths.map((p) => payload(p.props.fill)));
      const roadFills = want.filter((w) => w.fill !== "none").map((w) => argb(w.fill));
      expect(roadFills.filter((c) => fills.has(c))).toEqual([]);
    },
  );
});

describe("Ground strokes no road joint", () => {
  // G8L-10: the square is the painted cobbles of its band; no level lays code stones or joints over it
  test("no mounted Path is stroked, and no road piece carries stones", async () => {
    const input = villageInput(6, "day", null, "standard", 1);
    await render(<VillageMap input={input} />);
    for (let level = 1; level <= 12; level++) {
      const pieces = Object.values(content.roadsAt(level));
      expect([level, pieces.filter((p) => p.kind === "pavingStones").map((p) => p.kind)]).toEqual([
        level,
        [],
      ]);
      expect([level, roadPaints(pieces, "day").filter((w) => w.stroke)]).toEqual([level, []]);
    }
    const paths = pathsIn(layerGround());
    expect(paths.filter((p) => payload(p.props.stroke) !== 0)).toEqual([]);
  });
});

describe("The tile images keep their identity", () => {
  // Rendering rules, Mounting 2 and Images 4: a light change or a grown level updates an image, never remounts it
  test("the same image hosts survive a light change and a grown level, and swap their source", async () => {
    const hostsOf = () => tileImages();
    const uris = () => hostsOf().map((h) => (h.props.source as { uri: string }[])[0]?.uri);
    const { rerender } = await render(
      <VillageMap input={villageInput(6, "day", null, "standard", 1)} />,
    );
    const before = hostsOf();
    const dayUris = uris();
    expect(before.length).toBe(15);
    await rerender(<VillageMap input={villageInput(6, "night", null, "standard", 1)} />);
    const night = hostsOf();
    expect(night.map((h) => h.props.testID)).toEqual(before.map((h) => h.props.testID));
    expect(night.map((h, i) => h === before[i])).toEqual(before.map(() => true));
    expect(uris()).not.toEqual(dayUris);
    await rerender(<VillageMap input={villageInput(12, "night", null, "standard", 1)} />);
    const grown = hostsOf();
    expect(grown.map((h) => h.props.testID)).toEqual(before.map((h) => h.props.testID));
    expect(grown.map((h, i) => h === before[i])).toEqual(before.map(() => true));
    // the uri of the level-12 night tile, drawn from the level's own raster
    const want = content.groundRasterAt(12, "night").tiles.map((t) => {
      const r = Image.resolveAssetSource(t.source) as { uri?: string; testUri?: string } | null;
      return r?.uri ?? r?.testUri;
    });
    expect(uris()).toEqual(want);
  });
});
