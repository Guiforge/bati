// G5-11: app/dev-iso.tsx (bati://dev-iso) mounts the engine's VillageMap on the CLI's default village.
import "react-native-gesture-handler/jestSetup";
import "@/i18n";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import DevIsoRoute, { type DevIsoParams, devSceneInput } from "@/app/dev-iso";
import * as content from "@/components/village/engine/content";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import type { ClockModes } from "@/components/village/engine/runtime/useClock";
import type { ALENTOURS } from "@/constants/isoPoc";
import { composeScene } from "@/src/engine/scene/compose";
import { standingAt } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("react-native-worklets", () => ({
  ...jest.requireActual("react-native-worklets"),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

let mockParams: DevIsoParams = {};
const mockRedirect = jest.fn((_: { href: string }) => null);
const mockMapProps: { input: SceneInput; life?: ClockModes }[] = [];
let mockFocused = true;
let mockReduced = false;
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => mockReduced }));
// Plain copies of the real modules, whose properties a test assigns (and beforeEach restores): the
// route reads them live through its import, with no second module registry (and no second React).
jest.mock("@/src/distribution", () => ({ ...jest.requireActual("@/src/distribution") }));
jest.mock("@/constants/isoPoc", () => ({ ...jest.requireActual("@/constants/isoPoc") }));
jest.mock("expo-router", () => ({
  useIsFocused: () => mockFocused,
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  usePathname: () => "/dev-iso",
  useLocalSearchParams: () => mockParams,
  Redirect: (props: { href: string }) => mockRedirect(props),
}));
jest.mock("@/components/village/engine/VillageMap", () => {
  const actual = jest.requireActual("@/components/village/engine/VillageMap");
  return {
    VillageMap: (props: { input: SceneInput; life?: ClockModes }) => {
      mockMapProps.push(props);
      return actual.VillageMap(props);
    },
  };
});

const iso = jest.requireMock("@/constants/isoPoc") as {
  ISO_POC: boolean;
  ALENTOURS: typeof ALENTOURS;
};
const dist = jest.requireMock("@/src/distribution") as { JOUR_SEUL: boolean };
const isoReal = { ...iso };
const distReal = { ...dist };
const NOON = new Date(2026, 10, 9, 12, 0);
const MIDNIGHT = new Date(2026, 10, 9, 23, 0);
const clock = (now = NOON, dayOnly = false) => ({ now, dayOnly });
const full = (n: number, light: "day" | "night" = "day") => ({
  ...villageInput(n, light, null, "rich", 1),
  // the dev route has no medals (its boxes are compared with png's, G8L-81): the ceilings only
  training: {
    best: [],
    muscle: {},
    ceiling: villageInput(n, light, null, "rich", 1).training?.ceiling,
  },
  // G8-04: the new map's painted layers are on unless `peint` names others
  layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
});
const buildingId = Object.keys(content.buildings)[0] ?? "";
const compose = (i: SceneInput) =>
  composeScene(i, content, {
    shadows: content.shadowsOf,
    masks: content.maskOf,
    order: content.staticOrder(),
    roads: content.roadsAt,
  });

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (_label, h, m) => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 5, 21, h, m), advanceTimers: true });
    mockParams = {};
    mockMapProps.length = 0;
    mockRedirect.mockClear();
    mockFocused = true;
    mockReduced = false;
    Object.assign(iso, isoReal);
    Object.assign(dist, distReal);
  });
  afterEach(() => {
    jest.useRealTimers();
    uninstallBridge();
    jest.restoreAllMocks();
  });

  async function open(params: DevIsoParams) {
    mockParams = params;
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <GestureHandlerRootView>
          <TamaguiProvider config={require("@/tamagui.config").default} defaultTheme="dark">
            <DevIsoRoute />
          </TamaguiProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>,
    );
    await act(async () => {});
  }
  const lastInput = () => mockMapProps.at(-1)?.input;
  const buildingsDrawn = () =>
    Object.values(installBridge().state().scene.layers)
      .flat()
      .filter((e) => e.kind === "building")
      .map((e) => e.configId)
      .sort();

  describe("devSceneInput", () => {
    test("palier 1..12 sets the village level and the standing buildings at that rank", () => {
      for (const n of [1, 3, 12]) {
        const got = devSceneInput({ palier: String(n) }, clock());
        expect(got.village.villageLevel).toBe(n);
        expect(got.mode).toBe("map");
        // G8L-81: every rank is clamped by its building's ceiling, as the CLI's max state is
        expect(got.drawn).toEqual(villageInput(n, "day", null, "rich", 1).drawn);
        expect(Object.keys(got.drawn).sort()).toEqual([...standingAt(content, n)].sort());
        expect(got.village.buildings).toEqual(got.drawn);
      }
    });

    test("a missing or invalid palier means 12", () => {
      for (const palier of [undefined, "0", "13", "abc", "3.5"])
        expect(devSceneInput({ palier }, clock())).toEqual(full(12));
    });

    test("matches the CLI's default village apart from layers", () => {
      expect(devSceneInput({ palier: "5" }, clock())).toEqual(full(5));
    });

    test("ambiance forces the light whatever the clock", () => {
      for (const a of ["jour", "day"])
        expect(devSceneInput({ ambiance: a }, clock(MIDNIGHT)).light).toBe("day");
      for (const a of ["nuit", "night"])
        expect(devSceneInput({ ambiance: a }, clock(NOON)).light).toBe("night");
    });

    test("without ambiance the light follows the clock, and jourseul pins day", () => {
      expect(devSceneInput({}, clock(MIDNIGHT)).light).toBe("night");
      expect(devSceneInput({}, clock(NOON)).light).toBe("day");
      expect(devSceneInput({}, clock(MIDNIGHT, true)).light).toBe("day");
      expect(devSceneInput({ jourseul: "1" }, clock(MIDNIGHT)).light).toBe("day");
    });

    test("quality is rich unless one of the three levels is named", () => {
      for (const q of ["rich", "standard", "lite"] as const)
        expect(devSceneInput({ quality: q }, clock()).quality).toBe(q);
      for (const q of [undefined, "ultra", ""])
        expect(devSceneInput({ quality: q }, clock()).quality).toBe("rich");
    });

    test("peint picks the painted layers, tout turns all on, absent turns all three on", () => {
      const layers = (peint?: string) => devSceneInput({ peint }, clock()).layers;
      expect(layers("sol,decor")).toEqual({
        paintedGround: true,
        paintedForest: false,
        paintedDecor: true,
      });
      expect(layers("foret")).toEqual({
        paintedGround: false,
        paintedForest: true,
        paintedDecor: false,
      });
      expect(layers("tout")).toEqual({
        paintedGround: true,
        paintedForest: true,
        paintedDecor: true,
      });
      expect(layers(undefined)).toEqual({
        paintedGround: true,
        paintedForest: true,
        paintedDecor: true,
      });
    });

    test("bld and rang draw one building alone", () => {
      const got = devSceneInput({ palier: "4", bld: buildingId, rang: "5" }, clock());
      expect(got.mode).toEqual({ single: buildingId });
      expect(got.drawn).toEqual({ [buildingId]: 5 });
      expect(got.village.buildings).toEqual({ [buildingId]: 5 });
      expect(got.village.villageLevel).toBe(4);
    });

    test("an unknown bld, a missing rang or a bad rang falls back to the map", () => {
      for (const p of [
        { bld: "nope", rang: "5" },
        { bld: buildingId },
        { bld: buildingId, rang: "-1" },
        { bld: buildingId, rang: "2.5" },
        { bld: buildingId, rang: "x" },
      ])
        expect(devSceneInput(p, clock())).toEqual(full(12));
    });

    test("crest=<animal>.<stage> gives the hero that crest, anything else none", () => {
      expect(devSceneInput({ crest: "bear.legendary" }, clock()).village.crest).toEqual({
        animal: "bear",
        stage: "legendary",
      });
      expect(devSceneInput({ crest: "salmon.young" }, clock()).village.crest).toEqual({
        animal: "salmon",
        stage: "young",
      });
      for (const crest of [undefined, "bear", "bear.old", "wyvern.adult", "bear.adult.x"])
        expect(devSceneInput({ crest }, clock()).village.crest).toBeNull();
    });

    test("bande forces the time band and its light, over ambiance and the clock", () => {
      expect(devSceneInput({ bande: "dusk" }, clock(MIDNIGHT))).toMatchObject({
        band: "dusk",
        light: "day",
      });
      expect(devSceneInput({ bande: "night", ambiance: "jour" }, clock(NOON))).toMatchObject({
        band: "night",
        light: "night",
      });
      expect(devSceneInput({ bande: "noon" }, clock(NOON)).band).toBe("day");
    });
  });

  describe("app/dev-iso.tsx", () => {
    test("draws the engine map on the standing buildings of the level, no legacy testID", async () => {
      installBridge();
      await open({ palier: "3" });
      expect(screen.getByTestId("village-map", { hidden: true })).toBeTruthy();
      for (const id of ["iso-carte", "iso-camera", "iso-aire"])
        expect(screen.queryByTestId(id, { hidden: true })).toBeNull();
      expect(buildingsDrawn()).toEqual([...standingAt(content, 3)].sort());
    });

    test("bld and rang through the real map draw that building only", async () => {
      installBridge();
      await open({ bld: buildingId, rang: "5" });
      expect(buildingsDrawn()).toEqual([buildingId]);
    });

    test("life carries focus, reduced motion and fige", async () => {
      await open({ fige: "1" });
      expect(mockMapProps.at(-1)?.life).toEqual({
        focused: true,
        reducedMotion: false,
        fige: true,
        e2e: false,
        paused: false,
      });
      mockMapProps.length = 0;
      await open({});
      expect(mockMapProps.at(-1)?.life?.fige).toBe(false);
    });

    test("the bar has the back button and twelve level buttons that redraw the map", async () => {
      installBridge();
      await open({ palier: "12" });
      expect(screen.getByTestId("dev-iso-barre")).toBeTruthy();
      for (let n = 1; n <= 12; n++) expect(screen.getByTestId(`dev-iso-palier-${n}`)).toBeTruthy();
      await fireEvent.press(screen.getByTestId("dev-iso-palier-2"));
      await act(async () => {});
      expect(lastInput()?.village.villageLevel).toBe(2);
      expect(buildingsDrawn()).toEqual([...standingAt(content, 2)].sort());
    });

    test("the guardian bar, folded at first, picks the species, the stage, the band and the next day", async () => {
      await open({ palier: "12", jour: "3" });
      expect(screen.queryByTestId("dev-iso-gardiens")).toBeNull();
      await fireEvent.press(screen.getByTestId("dev-iso-gardien"));
      expect(screen.getByTestId("dev-iso-gardiens")).toBeTruthy();
      await fireEvent.press(screen.getByTestId("dev-iso-gardien-stag"));
      await act(async () => {});
      expect(lastInput()?.village.crest).toEqual({ animal: "stag", stage: "adult" });
      await fireEvent.press(screen.getByTestId("dev-iso-stade-legendary"));
      await act(async () => {});
      expect(lastInput()?.village.crest).toEqual({ animal: "stag", stage: "legendary" });
      await fireEvent.press(screen.getByTestId("dev-iso-bande-dusk"));
      await act(async () => {});
      expect(lastInput()).toMatchObject({ band: "dusk", light: "day", day: 3 });
      await fireEvent.press(screen.getByTestId("dev-iso-jour-suivant"));
      await act(async () => {});
      expect(lastInput()?.day).toBe(4);
      await fireEvent.press(screen.getByTestId("dev-iso-gardien-aucun"));
      await act(async () => {});
      expect(lastInput()?.village.crest).toBeNull();
    });

    test("the guardian bar starts from the link's crest, and the light toggle drops a chosen band", async () => {
      await open({ palier: "12", crest: "horse.venerable", bande: "night" });
      await fireEvent.press(screen.getByTestId("dev-iso-gardien"));
      expect(screen.getByTestId("dev-iso-gardien-horse")).toBeTruthy();
      expect(lastInput()).toMatchObject({ band: "night", light: "night" });
      await fireEvent.press(screen.getByTestId("dev-iso-ambiance"));
      await act(async () => {});
      expect(lastInput()?.light).toBe("day");
      expect(lastInput()?.village.crest).toEqual({ animal: "horse", stage: "venerable" });
    });

    test("L4-T02: each higher level draws every building the level below drew, never fewer", async () => {
      installBridge();
      await open({ palier: "1" });
      let before = buildingsDrawn();
      expect(before.length).toBeGreaterThan(0);
      for (let n = 2; n <= 12; n++) {
        await fireEvent.press(screen.getByTestId(`dev-iso-palier-${n}`));
        await act(async () => {});
        const now = buildingsDrawn();
        expect(now).toEqual(expect.arrayContaining(before));
        before = now;
      }
      // the keep and the monument are crowns drawn as buildings from their level (G8L-35)
      expect(before).toEqual(expect.arrayContaining([...standingAt(content, 12)]));
      expect(before.filter((id) => !standingAt(content, 12).includes(id as never))).toEqual([
        "keep",
        "monument",
      ]);
    });

    test("hide=ground,air mounts exactly the layers but ground and air", async () => {
      await open({ hide: "ground,air" });
      const mounted = LAYERS.filter(
        (id) => screen.queryByTestId(`layer-${id}`, { hidden: true }) !== null,
      );
      expect(mounted).toEqual(LAYERS.filter((l) => l !== "ground" && l !== "air"));
    });

    test("nu=1 shows no controls", async () => {
      await open({ nu: "1" });
      expect(screen.queryByTestId("dev-iso-barre")).toBeNull();
      expect(screen.queryByTestId("dev-iso-palier-1")).toBeNull();
      expect(screen.getByTestId("village-map", { hidden: true })).toBeTruthy();
    });

    test("dump writes the composed scene as ISO_DUMP chunks, name cleaned", async () => {
      const err = jest.spyOn(console, "error").mockImplementation(() => {});
      await open({ palier: "2", dump: "a b/c.d-e" });
      const lines = err.mock.calls
        .map((c) => String(c[0]))
        .filter((l) => l.startsWith("ISO_DUMP "));
      expect(lines.length).toBeGreaterThan(0);
      const parts = lines.map((l) => /^ISO_DUMP (\S+) (\d+)\/(\d+) (.*)$/.exec(l));
      expect(parts.map((m) => m?.[1])).toEqual(lines.map(() => "abc.d-e"));
      const json = parts.map((m) => m?.[4]).join("");
      expect(JSON.parse(json)).toEqual(
        JSON.parse(JSON.stringify(compose(lastInput() as SceneInput))),
      );
    });

    test("an empty cleaned dump name writes nothing", async () => {
      const err = jest.spyOn(console, "error").mockImplementation(() => {});
      await open({ dump: "///" });
      expect(screen.getByTestId("village-map", { hidden: true })).toBeTruthy();
      expect(err.mock.calls.filter((c) => String(c[0]).startsWith("ISO_DUMP"))).toEqual([]);
    });

    test("redirects home and renders nothing when the guard is off", async () => {
      iso.ISO_POC = false;
      await render(<DevIsoRoute />);
      expect(mockRedirect).toHaveBeenCalledWith({ href: "/" });
      expect(screen.toJSON()).toBeNull();
    });

    test("life follows focus and reduced motion", async () => {
      mockFocused = false;
      mockReduced = true;
      await open({});
      expect(mockMapProps.at(-1)?.life).toEqual({
        focused: false,
        reducedMotion: true,
        fige: false,
        e2e: false,
        paused: false,
      });
    });

    test("the route reads the real clock: 23:00 is night, noon is day, JOUR_SEUL pins day", async () => {
      jest.useFakeTimers({ now: MIDNIGHT });
      await open({});
      expect(lastInput()?.light).toBe("night");
      dist.JOUR_SEUL = true;
      mockMapProps.length = 0;
      await open({});
      expect(lastInput()?.light).toBe("day");
      dist.JOUR_SEUL = false;
      jest.setSystemTime(NOON);
      mockMapProps.length = 0;
      await open({});
      expect(lastInput()?.light).toBe("day");
    });

    test("the dump is written once and equals the scene the map drew", async () => {
      const err = jest.spyOn(console, "error").mockImplementation(() => {});
      installBridge();
      await open({ palier: "2", dump: "once" });
      const dumped = () =>
        err.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("ISO_DUMP "));
      const parts = dumped().map((l) => /^ISO_DUMP (\S+) (\d+)\/(\d+) (.*)$/.exec(l));
      const n = Number(parts[0]?.[3]);
      expect(parts.map((m) => Number(m?.[2]))).toEqual(Array.from({ length: n }, (_, k) => k + 1));
      expect(JSON.parse(parts.map((m) => m?.[4]).join(""))).toEqual(
        JSON.parse(JSON.stringify(installBridge().state().scene)),
      );
      const before = dumped().length;
      await fireEvent.press(screen.getByTestId("dev-iso-palier-3"));
      await act(async () => {});
      expect(dumped()).toHaveLength(before);
    });

    test("absent peint ignores a mixed ALENTOURS: the legacy map's flags no longer reach the new map", () => {
      iso.ALENTOURS = { sol: true, foret: false, decor: true };
      expect(devSceneInput({}, clock()).layers).toEqual({
        paintedGround: true,
        paintedForest: true,
        paintedDecor: true,
      });
    });

    test("inherited keys are not buildings", () => {
      for (const bld of ["toString", "constructor"])
        expect(devSceneInput({ bld, rang: "3" }, clock())).toEqual(full(12));
    });

    test("an invalid palier marks button 12 as the selected one", async () => {
      await open({ palier: "abc" });
      const fill = (n: number) =>
        StyleSheet.flatten(screen.getByTestId(`dev-iso-palier-${n}`).props.style)?.backgroundColor;
      expect(fill(12)).not.toEqual(fill(11));
      expect(fill(11)).toEqual(fill(10));
    });
  });
});
