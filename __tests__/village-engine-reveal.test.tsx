// The opening reveal: the map's camera stays clear until its first view painted (the ground tiles and the
// gate's hosts), then fades in once; a cap reveals it anyway, and nothing later hides it again.
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import * as Reanimated from "react-native-reanimated";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { villageInput } from "@/tools/engine/scene-cmd";

type Node = NonNullable<typeof screen.root>;
const IMAGE = "ViewManagerAdapter_ExpoImage";
const TILE = "ground:ground.raster@";
const FADE_MS = 220;
const WAIT_MS = 4500;
const SLOW_MS = 1000;
const LIFE = { focused: false, fige: false, e2e: false, paused: false };
const input = (n = 6) => villageInput(n, "day", null, "standard", 1);
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const opacity = () =>
  (
    Reanimated.getAnimatedStyle as unknown as (c: { props: Record<string, unknown> }) => {
      opacity?: number;
    }
  )(screen.getByTestId("village-camera", { hidden: true }) as never).opacity;
// every image host with a uri: the ground tiles (outside the gate) and the art hosts (in it)
const hosts = () => {
  assert(screen.root);
  return screen.root.queryAll(
    (n) =>
      n.type === IMAGE &&
      (n.props.source as { uri?: string }[] | undefined)?.[0]?.uri !== undefined,
    { includeSelf: true },
  );
};
const isTile = (h: Node) => String(h.props.testID).startsWith(TILE);
const load = (list: readonly Node[]) =>
  act(async () => {
    for (const h of list) await fireEvent(h, "load", { nativeEvent: { source: {} } });
  });
const map = (n = 6, reducedMotion = false) => (
  <VillageMap
    input={input(n)}
    life={reducedMotion ? { ...LIFE, reducedMotion } : undefined}
    waiting={<Text testID="flame">flame</Text>}
  />
);
const flame = () => screen.queryByTestId("flame", { hidden: true });

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  villageRuntime.t = 0;
  villageRuntime.camera = undefined;
});
afterEach(() => {
  jest.useRealTimers();
});

describe("VillageMap opening reveal", () => {
  test("onReady fires once, when the map is revealed, and never again", async () => {
    const onReady = jest.fn();
    await render(<VillageMap input={input()} onReady={onReady} />);
    await advance(WAIT_MS - 1);
    expect(onReady).not.toHaveBeenCalled();
    await advance(1);
    expect(onReady).toHaveBeenCalledTimes(1);
    await advance(20000);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  test("the ground laid alone keeps the map clear; the gate's hosts loading fade it in over 220 ms", async () => {
    await render(map());
    const tiles = hosts().filter(isTile);
    const art = hosts().filter((h) => !isTile(h));
    expect(tiles.length).toBeGreaterThan(1);
    expect(art.length).toBeGreaterThan(1);
    await load(tiles);
    await advance(FADE_MS * 2);
    expect(opacity()).toBe(0);
    await load(art);
    await advance(FADE_MS / 2);
    const mid = opacity() ?? 0;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    await advance(FADE_MS / 2);
    expect(opacity()).toBe(1);
  });

  test("the gate's hosts loaded but the ground not: still clear (the tiles are not in the gate)", async () => {
    await render(map());
    await load(hosts().filter((h) => !isTile(h)));
    await advance(FADE_MS * 2);
    expect(opacity()).toBe(0);
    await load(hosts().filter(isTile));
    await advance(FADE_MS);
    expect(opacity()).toBe(1);
  });

  test("nothing ever loading, the cap reveals the map at 4.5 s", async () => {
    await render(map());
    await advance(WAIT_MS - 1);
    expect(opacity()).toBe(0);
    await advance(1 + FADE_MS);
    expect(opacity()).toBe(1);
  });

  test("once revealed, a new level's scene (new tiles, new hosts not loaded) never hides it again", async () => {
    await render(map(6));
    await load(hosts());
    await advance(FADE_MS);
    expect(opacity()).toBe(1);
    await screen.rerender(map(7));
    expect(opacity()).toBe(1);
    await advance(WAIT_MS + FADE_MS);
    expect(opacity()).toBe(1);
  });

  test("with reduced motion the map shows whole, no fade, the moment it painted", async () => {
    await render(map(6, true));
    await load(hosts().filter(isTile));
    await advance(100);
    expect(opacity()).toBe(0);
    await load(hosts().filter((h) => !isTile(h)));
    expect(opacity()).toBe(1);
  });

  test("with reduced motion and nothing loading, the cap shows it whole at 4.5 s", async () => {
    await render(map(6, true));
    await advance(WAIT_MS - 1);
    expect(opacity()).toBe(0);
    await advance(1);
    expect(opacity()).toBe(1);
  });

  test("a slow opening shows the host's waiting node from 1 s, under the map until it has faded in, then drops it", async () => {
    await render(map());
    await advance(SLOW_MS - 1);
    expect(flame()).toBeNull();
    await advance(1);
    expect(flame()).not.toBeNull();
    await load(hosts());
    // PR1 R8: no frame of bare floor between the two
    await advance(FADE_MS - 1);
    expect(opacity() ?? 1).toBeLessThan(1);
    expect(flame()).not.toBeNull();
    const order = screen.root
      ?.queryAll((n) => ["village-waiting", "village-camera"].includes(String(n.props.testID)))
      .map((n) => n.props.testID);
    expect([...new Set(order)]).toEqual(["village-waiting", "village-camera"]);
    await advance(20);
    expect(opacity()).toBe(1);
    expect(flame()).toBeNull();
  });

  test("with reduced motion the waiting node goes the moment the map shows", async () => {
    await render(map(6, true));
    await advance(SLOW_MS);
    expect(flame()).not.toBeNull();
    await load(hosts());
    await advance(0);
    expect(opacity()).toBe(1);
    expect(flame()).toBeNull();
  });

  test("nothing loading, the waiting node stays until the 4.5 s cap, then goes", async () => {
    await render(map());
    await advance(WAIT_MS - 1);
    expect(flame()).not.toBeNull();
    await advance(1 + FADE_MS);
    expect(flame()).toBeNull();
  });

  test("painted before 1 s, the waiting node never mounts (the same map unpainted shows it)", async () => {
    const fast = await render(map());
    await load(hosts());
    await advance(WAIT_MS * 2);
    expect(flame()).toBeNull();
    await fast.unmount();
    villageRuntime.camera = undefined;
    await render(map());
    await advance(SLOW_MS);
    expect(flame()).not.toBeNull();
  });
});
