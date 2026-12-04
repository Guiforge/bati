// G5-39: no non-finite number reaches an Svg (react-native-svg throws natively on a `d` holding NaN).
import "./helpers/gestureRuntime";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as content from "@/components/village/engine/content";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { composeScene } from "@/src/engine/scene/compose";
import { villageInput } from "@/tools/engine/scene-cmd";

const IMAGE = "ViewManagerAdapter_ExpoImage";
const TILE = "ground:ground.raster@";
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const BAD = /NaN|Infinity/;

type Host = { type: string; props: Record<string, unknown>; children: (Host | string)[] | null };

// Every number or string under `v`, as a path: the bad ones are named, the string `d` ones counted.
function scan(v: unknown, path: string, bad: string[], seen: { d: number; tiles: number }): void {
  if (typeof v === "number") {
    if (!Number.isFinite(v)) bad.push(`${path} = ${v}`);
  } else if (typeof v === "string") {
    if (BAD.test(v)) bad.push(`${path} = ${v.slice(0, 80)}`);
    if (/(^|\.)d$/.test(path)) seen.d++;
  } else if (Array.isArray(v))
    for (const [i, x] of v.entries()) scan(x, `${path}[${i}]`, bad, seen);
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) scan(x, `${path}.${k}`, bad, seen);
}

const PROPS = [
  "d",
  "points",
  "x",
  "y",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "viewBox",
  "transform",
  "style",
  // a tile image's decode size, in the source the host is handed
  "source",
] as const;

function walk(
  h: Host | string | null,
  path: string,
  bad: string[],
  seen: { d: number; tiles: number },
) {
  if (h === null || typeof h === "string") return;
  const here = `${path}/${h.type}${h.props.testID ? `#${String(h.props.testID)}` : ""}`;
  if (h.type === IMAGE && String(h.props.testID).startsWith(TILE)) seen.tiles++;
  for (const p of PROPS) if (p in h.props) scan(h.props[p], `${here}.${p}`, bad, seen);
  // the generated props of an Svg child sit under props, `d` among them
  (h.children ?? []).forEach((c) => {
    walk(c, here, bad, seen);
  });
}

async function renderedBad(n: number, light: "day" | "night") {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  try {
    await render(
      <GestureHandlerRootView>
        <VillageMap input={villageInput(n, light, null, "rich", 1)} />
      </GestureHandlerRootView>,
    );
    await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 411, height: 914 } },
    });
    // the ground is ready when every baked tile image has loaded
    for (const h of screen.root?.queryAll(
      (x) => x.type === IMAGE && String(x.props.testID).startsWith(TILE),
      { includeSelf: true },
    ) ?? [])
      await fireEvent(h, "load", { nativeEvent: { source: {} } });
    await act(() => {
      jest.advanceTimersByTime(450);
    });
    const roots = (Array.isArray(screen.toJSON()) ? screen.toJSON() : [screen.toJSON()]) as Host[];
    const bad: string[] = [];
    const seen = { d: 0, tiles: 0 };
    for (const r of roots) walk(r, "", bad, seen);
    return { bad, seen };
  } finally {
    jest.useRealTimers();
  }
}

describe("rendered VillageMap hosts", () => {
  for (const n of LEVELS)
    for (const light of ["day", "night"] as const)
      test(`village level ${n} ${light}: every Svg, tile image and style number is finite`, async () => {
        const { bad, seen } = await renderedBad(n, light);
        // the Svgs that remain are the cast shadows, and the 15 baked tile images are walked
        expect(seen.tiles).toBe(content.groundRasterAt(n, light).tiles.length);
        expect(seen.tiles).toBe(15);
        expect(seen.d).toBeGreaterThan(0);
        expect(bad).toEqual([]);
      });
});

describe("generated scene data", () => {
  for (const n of LEVELS) {
    test(`level ${n}: ground, streams, fields and shadows hold no NaN or Infinity`, () => {
      const bad: string[] = [];
      const seen = { d: 0, tiles: 0 };
      const ground = content.groundAt(n);
      scan(ground.tiles, "tiles", bad, seen); // island, paints[].d, world[].d
      scan(ground.stream, "stream", bad, seen); // both lights' paints
      scan(content.fieldsAt(n), "fields", bad, seen);
      for (const light of ["day", "night"] as const) {
        const raster = content.groundRasterAt(n, light);
        scan(raster.pxPerDp, `${light}:pxPerDp`, bad, seen);
        scan(
          raster.tiles.map((t) => ({ rect: t.rect, size: t.size })),
          `${light}:rasterTiles`,
          bad,
          seen,
        );
        expect(raster.tiles.length).toBe(15);
        const scene = composeScene(villageInput(n, light, null, "rich", 1), content, {
          shadows: content.shadowsOf,
          order: content.staticOrder(),
        });
        for (const e of Object.values(scene.layers).flat()) {
          scan(e.pose, `${light}:${e.id}.pose`, bad, seen);
          scan(e.traits.shadow, `${light}:${e.id}.shadow`, bad, seen);
          scan(content.shadowsOf(e.id), `shadowsOf(${e.id})`, bad, seen);
        }
      }
      expect(ground.tiles.length).toBeGreaterThan(0);
      expect(seen.d).toBeGreaterThan(0);
      expect(bad).toEqual([]);
    });
  }
});
