// G5-27: the atelier page installs the engine's __BATI__ bridge and defines no legacy global.
import "react-native-gesture-handler/jestSetup";
import "@/i18n";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { BatiBridge } from "@/components/village/engine/dev/bridge";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";

jest.mock("react-native-worklets", () => ({
  ...jest.requireActual("react-native-worklets"),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
// scoperSvgIds patches the DOM with a MutationObserver, which jest's environment lacks.
jest.mock("@/scripts/atelier/web/scopeSvgIds", () => ({ scoperSvgIds: () => {} }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  usePathname: () => "/dev-iso",
  useLocalSearchParams: () => ({ palier: "1", nu: "1", fige: "1" }),
  Redirect: () => null,
}));

type Node = NonNullable<typeof screen.root>;
const IMAGE = "ViewManagerAdapter_ExpoImage";
const SVG = "RNSVGSvgView";
// expo-image decorates event.nativeEvent, so every event carries one.
const loaded = () => ({ nativeEvent: { source: {} } });
const LAYOUT = { nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 100 } } };
const g = globalThis as unknown as Record<string, unknown> & { __BATI__?: BatiBridge };
const LEGACY = ["__atelierStades", "__atelierAncres", "__atelierPiedProp"];
const flush = () => act(async () => {});
const all = (pred: (n: Node) => boolean) => {
  assert(screen.root);
  return screen.root.queryAll(pred, { includeSelf: true });
};
const track = (p: Promise<void>) => {
  const s = { done: false };
  p.then(() => {
    s.done = true;
  }).catch(() => {});
  return s;
};

afterEach(() => {
  uninstallBridge();
  for (const k of LEGACY) delete g[k];
});

test("importing the page installs __BATI__ and defines no legacy global", () => {
  jest.isolateModules(() => {
    require("@/scripts/atelier/web/index");
  });
  expect(Object.keys(g.__BATI__ ?? {})).toEqual(
    expect.arrayContaining(["ready", "state", "advanceTime"]),
  );
  expect(LEGACY.map((k) => g[k])).toEqual([undefined, undefined, undefined]);
});

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (label, h, m) => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 5, 21, h, m), advanceTimers: true });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test("the page's ready() pends until the last image host loaded, then the scene has objects", async () => {
    const Atelier = (require("@/scripts/atelier/web/index") as { default: () => React.JSX.Element })
      .default;
    // The page installs the bridge on its first import only, which the noon pass reads; afterEach
    // removed it, so the 23:30 pass installs it the way the page does (line 23 of its index).
    const bridge = label === "noon" ? g.__BATI__ : installBridge(globalThis.location?.search ?? "");
    assert(bridge);
    await render(<Atelier />);
    const state = track(bridge.ready());
    await flush();
    for (const t of all((n) => n.type === SVG && typeof n.props.onLayout === "function"))
      await fireEvent(t, "layout", LAYOUT);
    // the rank coins and laurel (G8L-93) are bundled assets with no load gate: the scene's hosts have a { uri } source
    const hosts = all(
      (n) =>
        n.type === IMAGE &&
        (n.props.source as { uri?: string }[] | undefined)?.[0]?.uri !== undefined,
    );
    const last = hosts.at(-1);
    assert(last);
    for (const h of hosts.slice(0, -1)) await fireEvent(h, "load", loaded());
    await flush();
    expect(state.done).toBe(false);
    await fireEvent(last, "load", loaded());
    await flush();
    expect(state.done).toBe(true);
    expect(bridge.state().scene.layers.objects.length).toBeGreaterThan(0);
  });
});
