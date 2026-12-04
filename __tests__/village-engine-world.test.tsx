// G8-03: the painted terrain tiles, as the app draws them: one expo-image host each, under every ground host.
import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { Dimensions, Image, PixelRatio, StyleSheet } from "react-native";
import * as content from "@/components/village/engine/content";
import { openDecodeCap } from "@/components/village/engine/kinds/art";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { frameScene, openingBox } from "@/src/engine/core/camera";
import { visibleSet } from "@/src/engine/core/reach";
import { composeScene } from "@/src/engine/scene/compose";
import { decodeSize, worldScale } from "@/src/engine/scene/decode";
import { villageInput } from "@/tools/engine/scene-cmd";

// the world art group is production: true since G8-04; the off case flags it false
const mockWorld = { off: false };
jest.mock("@/components/village/engine/content", () => {
  const actual = jest.requireActual("@/components/village/engine/content");
  return {
    ...actual,
    worldConfig: () => {
      const t = actual.worldConfig() as Record<string, object>;
      return mockWorld.off
        ? Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { ...v, production: false }]))
        : t;
    },
  };
});

const IMAGE = "ViewManagerAdapter_ExpoImage";
const REST = 2; // an unmeasured map frames the window: level 2 on the test window
/** An unmeasured map decodes what the window frame shows at REST, the rest at level 1 (the far set). */
const levelOf = (scene: Parameters<typeof visibleSet>[0], id: string) => {
  const { width: w, height: h } = Dimensions.get("window");
  const frame = frameScene(openingBox(scene), { w, h }, content.mapMeta.zoom);
  return visibleSet(scene, frame, { w, h }, 0.125).has(id) ? REST : 1;
};
type Art = { src: number; w: number; h: number };
type Src = { uri: string; width: number; height: number };
// art.world holds the painting (src, w, h) the app resolves a uri from; worldConfig holds the keys only
const world = (content.art as unknown as { world: Record<string, { day: Art; night: Art }> }).world;
const uriOf = (src: unknown): string | undefined => {
  const r = Image.resolveAssetSource(src as number) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri;
};
const PLACES = [0, 1, 2, 3].flatMap((r) =>
  [0, 1, 2].map((c) => ({
    id: `terrain:terrain_${r}${c}@${c},${r}`,
    art: `terrain_${r}${c}`,
    pose: { left: -930 + 590 * c, top: -1850 + 998 * r, width: 591, height: 999 },
  })),
);
const images = () => screen.root?.queryAll((n) => n.type === IMAGE, { includeSelf: true }) ?? [];
const ids = (list: { props: Record<string, unknown> }[]) => list.map((h) => String(h.props.testID));

describe("terrain hosts in the app", () => {
  afterEach(() => {
    mockWorld.off = false;
  });

  test.each([
    [3, "day"],
    [4, "night"],
  ] as const)(
    "level %i, %s: 12 Image hosts, testID = entity id, decode-sized source, cover, under every ground host",
    async (n, light) => {
      const input = villageInput(n, light, null, "standard", 1);
      const scene = composeScene(input, content);
      await render(<VillageMap input={input} />);
      const all = images();
      const terrain = all.filter((h) => String(h.props.testID).startsWith("terrain:"));
      expect(ids(terrain)).toEqual(PLACES.map((p) => p.id));
      const lastTerrain = Math.max(...terrain.map((h) => all.indexOf(h)));
      const firstGround = all.findIndex((h) => String(h.props.testID).startsWith("ground:"));
      expect(firstGround).toBeGreaterThan(lastTerrain);
      terrain.forEach((h, k) => {
        const p = PLACES[k];
        assert(p);
        // the stage art the scene wears at this level (.t3, .t4, .t4-8, ...), engine-scene-world pins which
        const name = scene.layers.world.find((e) => e.id === p.id)?.slot[0]?.visual ?? p.art;
        const art = world[name]?.[light];
        assert(art);
        const want = decodeSize(
          { w: p.pose.width, h: p.pose.height },
          { w: art.w, h: art.h },
          PixelRatio.get(),
          openDecodeCap(),
          // the world tiles' own share (perf plan 1.2, zoom.worldDecode) on top of the rest level's factor
          (content.mapMeta.zoom.decode[levelOf(scene, p.id)] ?? 1) *
            worldScale(name, light, content.mapMeta.zoom.worldDecode),
        );
        const src = (h.props.source as Src[] | undefined)?.[0];
        expect(src?.uri).toBeTruthy();
        expect(src).toEqual({ uri: uriOf(art.src), width: want.w, height: want.h });
        expect(h.props.contentFit).toBe("cover");
        expect(h.props.svgVariables).toEqual({ "--detail": String(levelOf(scene, p.id)) });
        const style = StyleSheet.flatten(h.props.style) as Record<string, unknown>;
        expect(style).toMatchObject({ position: "absolute", ...p.pose });
      });
    },
  );

  test("the ids hold from level 3 to 4: the source swaps, the host never remounts", async () => {
    const view = await render(<VillageMap input={villageInput(3, "day", null, "standard", 1)} />);
    const at3 = ids(images().filter((h) => String(h.props.testID).startsWith("terrain:")));
    const at = (n: number, id: string) =>
      composeScene(villageInput(n, "day", null, "standard", 1), content).layers.world.find(
        (e) => e.id === id,
      )?.slot[0]?.visual ?? "";
    const before = screen.getByTestId("terrain:terrain_10@0,1", { hidden: true });
    const row0 = screen.getByTestId("terrain:terrain_00@0,0", { hidden: true });
    const uri = (h: typeof before) => (h.props.source as Src[] | undefined)?.[0]?.uri;
    const [u10, u00] = [uri(before), uri(row0)];
    expect(u10).toBe(uriOf(world[at(3, "terrain:terrain_10@0,1")]?.day.src));
    expect(u10).toBeTruthy();
    await view.rerender(<VillageMap input={villageInput(4, "day", null, "standard", 1)} />);
    const at4 = ids(images().filter((h) => String(h.props.testID).startsWith("terrain:")));
    expect(at3).toEqual(PLACES.map((p) => p.id));
    expect(at4).toEqual(at3);
    const after = screen.getByTestId("terrain:terrain_10@0,1", { hidden: true });
    expect(after).toBe(before);
    expect(uri(after)).toBe(uriOf(world[at(4, "terrain:terrain_10@0,1")]?.day.src));
    // 0edd36985's deduped indexes: terrain_10.t4's painting is byte-identical to terrain_10's, so both name one file and
    // the uri holds; the swap itself is read on row 0 below
    expect(uri(after)).toBe(u10);
    // G8L-11: row 0 has its band too, so every place swaps at 4
    const after00 = uri(screen.getByTestId("terrain:terrain_00@0,0", { hidden: true }));
    expect(after00).toBe(uriOf(world[at(4, "terrain:terrain_00@0,0")]?.day.src));
    expect(after00).not.toBe(u00);
  });

  test("with the world art off (production: false) no terrain host is mounted", async () => {
    mockWorld.off = true;
    await render(<VillageMap input={villageInput(4, "day", null, "standard", 1)} />);
    expect(ids(images().filter((h) => String(h.props.testID).startsWith("terrain:")))).toEqual([]);
  });
});
