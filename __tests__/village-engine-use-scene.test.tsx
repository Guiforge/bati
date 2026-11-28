import { renderHook } from "@testing-library/react-native";
import * as content from "@/components/village/engine/content";
import { useScene } from "@/components/village/engine/runtime/useScene";
import { composeScene } from "@/src/engine/scene/compose";
import { GROUND_RASTER } from "@/src/engine/scene/ground";
import type { SceneInput } from "@/src/engine/scene/types";
import { sceneOf, villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/src/engine/scene/compose", () => {
  const actual = jest.requireActual("@/src/engine/scene/compose");
  return { ...actual, composeScene: jest.fn(actual.composeScene) };
});

const night = () => villageInput(6, "night", null, "standard", 1);

describe("useScene", () => {
  test("returns the scene the CLI composes, shadows and static order included", async () => {
    const expected = sceneOf({ n: 6, light: "night", quality: "standard", day: 1 });
    const { result } = await renderHook(() => useScene(night()));
    expect(result.current).toEqual(expected);
    const building = result.current.layers.objects.find((e) => e.kind === "building");
    expect(building?.traits.shadow?.length).toBeGreaterThan(0);
  });

  test("level 6 holds road entities, one per generated piece", async () => {
    const { result } = await renderHook(() => useScene(night()));
    const roads = result.current.layers.ground.filter((e) => e.kind === "road");
    expect(roads.length).toBeGreaterThan(0);
    expect(roads.map((e) => e.id)).toEqual(
      sceneOf({ n: 6, light: "night", quality: "standard", day: 1 })
        .layers.ground.filter((e) => e.kind === "road")
        .map((e) => e.id),
    );
  });

  // the roads are inside the baked tile images: the ground layer starts with the tiles and the road entities stay after them
  test("level 6 holds the baked tile entities first, in both lights, then the road entities", async () => {
    for (const light of ["day", "night"] as const) {
      const { result } = await renderHook(() =>
        useScene(villageInput(6, light, null, "standard", 1)),
      );
      const ground = result.current.layers.ground;
      const { tiles } = content.groundRasterAt(6, light);
      expect(tiles.length).toBe(15);
      expect(
        ground.slice(0, tiles.length).map((e) => [e.id, e.configId, e.slot[0]?.visual]),
      ).toEqual(tiles.map((t, i) => [`ground:ground.raster@${i},0`, GROUND_RASTER, t.key]));
      expect(ground.slice(tiles.length).some((e) => e.kind === "road")).toBe(true);
      expect(ground.slice(tiles.length).some((e) => e.configId === GROUND_RASTER)).toBe(false);
    }
  });

  test("composes once per input hash: an equal new input does not recompose", async () => {
    const compose = jest.mocked(composeScene);
    const { result, rerender } = await renderHook(
      ({ input }: { input: SceneInput }) => useScene(input),
      {
        initialProps: { input: night() },
      },
    );
    const first = result.current;
    compose.mockClear();
    await rerender({ input: night() });
    expect(compose).not.toHaveBeenCalled();
    expect(result.current).toBe(first);
  });

  test("composes again when the quality changes", async () => {
    const compose = jest.mocked(composeScene);
    const { result, rerender } = await renderHook(
      ({ input }: { input: SceneInput }) => useScene(input),
      {
        initialProps: { input: night() },
      },
    );
    const first = result.current;
    compose.mockClear();
    await rerender({ input: villageInput(6, "night", null, "lite", 1) });
    expect(compose).toHaveBeenCalledTimes(1);
    expect(result.current).not.toBe(first);
  });
});
