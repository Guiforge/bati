// G5-33: on web react-native-svg renders DOM tags and spreads every prop it does not consume onto them, so an
// on* prop React DOM does not know (onLayout) warns "Unknown event handler property". This renders the real web
// build of react-native-svg and reads the DOM hosts under the map.
import "./helpers/gestureRuntime";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as content from "@/components/village/engine/content";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { composeScene } from "@/src/engine/scene/compose";
import { villageInput } from "@/tools/engine/scene-cmd";

// react-native-web's unstable_createElement, which the web build calls, is a plain createElement here: the
// tags stay as host types with their raw props, as React DOM would receive them.
jest.mock("react-native-svg", () => {
  const rn = jest.requireActual("react-native");
  rn.unstable_createElement = (tag: string, props: object) =>
    require("react").createElement(tag, props);
  return jest.requireActual("react-native-svg/src/elements.web.ts");
});

type Host = { type: string; props: Record<string, unknown>; children: (Host | string)[] | null };

// The on* props React DOM knows that a web svg may get.
const DOM_ON = ["onClick"];

const hostsUnder = (n: Host | string | null, out: Host[] = []): Host[] => {
  if (n === null || typeof n === "string") return out;
  out.push(n);
  for (const c of n.children ?? []) hostsUnder(c, out);
  return out;
};

// The tile image is the expo-image host, which keeps its native type under jest whatever Platform.OS says.
const IMAGE = "ViewManagerAdapter_ExpoImage";

test.each([1, 12])(
  "on web, one image per baked tile and no DOM svg host under the map carries an unknown on* prop, level %i",
  async (n) => {
    jest.replaceProperty(Platform, "OS", "web");
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
    try {
      await render(
        <GestureHandlerRootView>
          <VillageMap input={villageInput(n, "day", null, "rich", 1)} />
        </GestureHandlerRootView>,
      );
      await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 411, height: 914 } },
      });
      await act(() => {
        jest.advanceTimersByTime(450);
      });
      const json = screen.toJSON();
      const all = (Array.isArray(json) ? json : [json]).flatMap((r) => hostsUnder(r as Host));
      const map = all.find((h) => h.props.testID === "village-map");
      expect(map).toBeDefined();
      const dom = hostsUnder(map ?? null).filter((h) => /^[a-z]/.test(h.type) && h.type !== "div");
      const { tiles } = content.groundRasterAt(n, "day");
      expect(tiles.length).toBe(15);
      const images = hostsUnder(map ?? null).filter(
        (h) => h.type === IMAGE && String(h.props.testID).startsWith("ground:ground.raster@"),
      );
      expect(images.map((h) => h.props.testID)).toEqual(
        tiles.map((_t, k) => `ground:ground.raster@${k},0`),
      );
      // an Svg stays only where a cast shadow falls: one per baked tile that has a shadow path
      const scene = composeScene(villageInput(n, "day", null, "rich", 1), content, {
        shadows: content.shadowsOf,
        order: content.staticOrder(),
      });
      // Answer 3: the tiles the shipped shadows list, by baked-tile id
      const listed = new Set(
        Object.values(scene.layers)
          .flat()
          .flatMap((e) =>
            e.traits?.shadow && e.traits.shadowStage !== undefined
              ? (content.shadowsOf(e.configId)[e.traits.shadowStage]?.tiles ?? [])
              : [],
          ),
      );
      const shadowed = tiles.filter((_t, k) => listed.has(`ground:ground.raster@${k},0`));
      expect(shadowed.length).toBeGreaterThan(0);
      // the other DOM svgs under the map are the rich cloud shadows, not the ground
      const ground = dom.filter(
        (h) =>
          h.type === "svg" &&
          String(h.props["data-testid"] ?? h.props.testID ?? "").startsWith("shadow:ground:"),
      );
      expect(ground.length).toBe(shadowed.length);
      const offenders = dom.flatMap((h) =>
        Object.keys(h.props)
          .filter((p) => /^on[A-Z]/.test(p) && !DOM_ON.includes(p))
          .map((p) => `${h.type}.${p}`),
      );
      expect([...new Set(offenders)]).toEqual([]);
    } finally {
      jest.useRealTimers();
      jest.restoreAllMocks();
    }
  },
);
