import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { colourOf } from "@/components/village/engine/colour";
import * as content from "@/components/village/engine/content";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { ambiance } from "@/src/engine/lighting/ambiance";
import { composeScene } from "@/src/engine/scene/compose";
import { AMBIANCE_VIEW_COSTS, DIMMED_COSTS, MAP_FRAME_COST } from "@/src/engine/scene/costs";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import { innerWorld } from "@/src/engine/scene/world";
import { villageInput } from "@/tools/engine/scene-cmd";

type Node = NonNullable<typeof screen.root>;
type Light = "day" | "night";
const input = (n: number, light: Light): SceneInput => villageInput(n, light, null, "standard", 1);
const compose = (i: SceneInput): Scene =>
  composeScene(i, content, { shadows: content.shadowsOf, order: content.staticOrder() });
const byId = (id: string) => screen.getByTestId(id, { hidden: true });
const idOf = (n: Node) => n.props.testID as string | undefined;
const hostChildren = (host: Node) => host.children.filter((c): c is Node => typeof c !== "string");
const styleOf = (n: Node) => StyleSheet.flatten(n.props.style);
const ownIds = (host: Node) =>
  host.queryAll((n) => n.type === "View" && !!idOf(n)).map((n) => idOf(n) as string);

const CASES = [1, 3, 6, 9, 12].flatMap((n) =>
  (["day", "night"] as const).map((l) => [n, l] as const),
);

describe("VillageMap covers its mount", () => {
  test.each(CASES)(
    "level %i %s: layer-world starts with a world-floor View of the ground area in the forest ground colour",
    async (n, light) => {
      const i = input(n, light);
      const area = content.groundAt(n).area;
      expect(area).toEqual(compose(i).bounds);
      await render(<VillageMap input={i} />);
      const first = hostChildren(byId("layer-world"))[0];
      assert(first);
      expect(first.type).toBe("View");
      expect(idOf(first)).toBe("world-floor");
      expect(styleOf(first)).toMatchObject({
        position: "absolute",
        left: area.x,
        top: area.y,
        width: area.w,
        height: area.h,
        backgroundColor: colourOf(
          content.mapAt(n).ambiances.biomes.default.world.colours.forestGround,
        ),
      });
    },
  );

  test.each(CASES)(
    "level %i %s: layer-ambiance is one ambiance-clip of the inner world holding every ambiance host, positioned relative to it",
    async (n, light) => {
      const i = input(n, light);
      const scene = compose(i);
      // the camera's whole view stays in the inner world (owner's phone audit 2026-11-30), so the veil covers it
      const b = innerWorld(content, n);
      const es = scene.layers.ambiance;
      await render(<VillageMap input={i} />);
      const layer = byId("layer-ambiance");
      const idsBefore = ownIds(layer);
      // 77950a409: the stream's glints and foam (StreamGlints) mount in this layer too, beside the clip
      const kids = hostChildren(layer).filter((k) => !String(idOf(k)).startsWith("stream-"));
      expect(kids.map(idOf)).toEqual(["ambiance-clip"]);
      const clip = kids[0];
      assert(clip);
      expect(clip.type).toBe("View");
      expect(styleOf(clip)).toMatchObject({
        position: "absolute",
        left: b.x,
        top: b.y,
        width: b.w,
        height: b.h,
        overflow: "hidden",
      });
      const expected = [
        ...es.filter((e) => e.configId === "veil").map((e) => e.id),
        "ambiance-vignette",
        ...(light === "day" ? ["ambiance-wash"] : []),
      ];
      // the stream's hosts sit beside the clip (77950a409), every other host of the layer inside it
      const streamHost = (id: string | undefined) =>
        String(id).startsWith("stream-") || String(id).startsWith("ground:water.ribbon");
      const wanted = [...expected, ...idsBefore].filter(
        (id) => id !== "ambiance-clip" && !streamHost(id),
      );
      expect(ownIds(clip)).toEqual(expect.arrayContaining(wanted));
      expect(idsBefore).toContain("ambiance-vignette");

      // G8L-06: the veil is the day's alone; the night's pools are baked into the skirts, no ambiance host
      const veils = es.filter((e) => e.configId === "veil");
      expect(veils.length).toBe(light === "day" ? 1 : 0);
      expect(es.length).toBe(veils.length);
      for (const veil of veils)
        expect(styleOf(byId(veil.id))).toMatchObject({ left: 0, top: 0, width: b.w, height: b.h });

      // DECISIONS 2026-11-17, ruling 3: the light rays went, no band is drawn by day or night
      expect(ownIds(clip).filter((id) => /\/band\d+$/.test(id))).toEqual([]);
      expect(es.filter((e: Entity) => e.configId === "pool" || e.configId === "hearth")).toEqual(
        [],
      );
    },
  );

  const BEYOND = [1, 6, 12].flatMap((n) => (["day", "night"] as const).map((l) => [n, l] as const));
  const FILL = { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 };

  test.each(BEYOND)(
    "level %i %s: the map root is forest floor and draws veil, wash and vignette edge past the bounds before the camera",
    async (n, light) => {
      const i = input(n, light);
      const view = ambiance(content.mapAt(n).ambiances, light, i.biome, i.band);
      await render(<VillageMap input={i} />);
      const root = byId("village-map");
      expect(styleOf(root)?.backgroundColor).toBe(
        colourOf(content.mapAt(n).ambiances.biomes.default.world.colours.forestGround),
      );
      const kids = hostChildren(root);
      const expected = [
        "beyond-veil",
        ...(light === "day" ? ["beyond-wash"] : []),
        "beyond-vignette",
        "village-camera",
      ];
      expect(kids.map(idOf).slice(0, expected.length)).toEqual(expected);
      for (const k of kids.slice(0, expected.length - 1)) {
        expect(styleOf(k)).toMatchObject(FILL);
        expect(k.props.pointerEvents).toBe("none");
      }
      expect(styleOf(byId("beyond-veil"))?.backgroundColor).toBe(colourOf(view.veil));
      expect(styleOf(byId("beyond-vignette"))?.backgroundColor).toBe(colourOf(view.vignette.edge));
      expect(kids.map(idOf).includes("beyond-wash")).toBe(light === "day");
      for (const w of light === "day" && view.wash ? [view.wash] : []) {
        expect(styleOf(byId("beyond-wash"))).toMatchObject({
          backgroundColor: colourOf(w.colour),
          opacity: w.opacity,
        });
      }
    },
  );

  test("the vignette and wash cost two host views each, and the dimmed wash two views", () => {
    expect(AMBIANCE_VIEW_COSTS.vignette.hostViews).toBe(2);
    expect(AMBIANCE_VIEW_COSTS.wash.hostViews).toBe(2);
    expect(DIMMED_COSTS.wash.views).toBe(2);
  });

  test("the map frame has fourteen host views and one animated host", () => {
    expect(MAP_FRAME_COST).toMatchObject({ hostViews: 14, animatedHosts: 1 });
  });
});
