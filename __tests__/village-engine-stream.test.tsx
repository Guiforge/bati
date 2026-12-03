import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import * as content from "@/components/village/engine/content";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { composeScene } from "@/src/engine/scene/compose";
import { bled, GROUND_BLEED, GROUND_RASTER } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import { buildStream } from "@/src/engine/scene/stream";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { groundPngInput, groundRaster } from "@/tools/engine/generate-ground-raster";
import { gradeNightGround } from "@/tools/engine/ground-night";
import { drawScene } from "@/tools/engine/png/draw";
import { png, renderInstalled } from "@/tools/engine/png/index";
import { sceneOf, villageInput } from "@/tools/engine/scene-cmd";

const IMAGE = "ViewManagerAdapter_ExpoImage";
type Light = "day" | "night";
const RIBBON = "water.ribbon";
// CI does not run `npm run render:setup`: these run wherever the renderer is installed and show as skipped elsewhere.
const withRender = renderInstalled() ? test : test.skip;
const contains = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const centre = (e: Entity) => ({ x: e.pose.x + e.pose.w / 2, y: e.pose.y + e.pose.h / 2 });
// The ribbon swings off its cells' centres, so a cell's water is sampled on the centre line: the point of the
// widest bank's mid line (left side and right side reversed) nearest the cell's centre.
const centreLine = (() => {
  const { points } = buildStream(content.waterConfig());
  const n = points.length / 2;
  return Array.from({ length: n }, (_, i) => {
    const l = points[i];
    const r = points[2 * n - 1 - i];
    assert(l && r);
    return { x: (l[0] + r[0]) / 2, y: (l[1] + r[1]) / 2 };
  });
})();
const onWater = (e: Entity) => {
  const c = centre(e);
  const near = centreLine.reduce((a, b) =>
    Math.hypot(b.x - c.x, b.y - c.y) < Math.hypot(a.x - c.x, a.y - c.y) ? b : a,
  );
  return near;
};
// the tile entity of the scene whose rect holds a ribbon cell's centre
const tileOver = (scene: Scene, ribbon: Entity) => {
  const c = centre(ribbon);
  return scene.layers.ground.find(
    (e) => e.configId === GROUND_RASTER && contains(e.pose, c.x, c.y),
  );
};

type Raster = { w: number; data: Uint8Array };
// where the source pixel (px, py) of a tile lands on png's canvas, which is the bled box at the same scale: the
// bleed is a fixed margin of GROUND_BLEED dp on every side, so the pixel moves by a whole number of pixels
const grow = (px: number, py: number): [number, number] => {
  const margin = GROUND_BLEED * content.mapMeta.zoom.groundPxPerDp;
  return [px + margin, py + margin];
};
// png's pixels of one tile entity alone, at the ground scale, over its own drawn (bled) rect
function drawnTile(scene: Scene, tile: Entity, light: Light): Raster {
  const empty = Object.fromEntries(LAYERS.map((l) => [l, []])) as unknown as Scene["layers"];
  let drawn: Raster | undefined;
  png(
    {
      light,
      ground: [],
      level: 1,
      scene: { ...scene, layers: { ...empty, ground: [tile] }, bounds: bled(tile.pose) },
      ambiance: null,
      plan: null,
      scale: content.mapMeta.zoom.groundPxPerDp,
    },
    { after: (out) => (drawn = out) },
  );
  assert(drawn);
  return drawn;
}

describe("Ground draws the stream band", () => {
  test("level 1: the tile image covering each stream cell is mounted, and no stream path is", async () => {
    const input = villageInput(1, "day", null, "standard", 1);
    await render(<VillageMap input={input} />);
    const scene = composeScene(input, content, {
      shadows: content.shadowsOf,
      order: content.staticOrder(),
    });
    const ribbons = scene.layers.ground.filter((e) => e.configId === RIBBON);
    expect(ribbons.length).toBeGreaterThan(0);
    const ground = screen.getByTestId("layer-ground", { hidden: true });
    const mounted = new Set(
      ground.queryAll((n) => n.type === IMAGE).map((h) => String(h.props.testID)),
    );
    const covering = ribbons.map((r) => tileOver(scene, r)?.id);
    expect(covering.filter((id) => id === undefined)).toEqual([]);
    for (const id of covering) expect(mounted.has(String(id))).toBe(true);
    // the stream's strings are in the tile images now, never mounted as paths
    const ds = ground.queryAll((n) => n.type === "RNSVGPath").map((p) => p.props.d as string);
    const { stream } = content.groundAt(1);
    for (const d of [...stream.banks, stream.band, stream.core]) expect(ds).not.toContain(d);
    const diamond = /^M[\d.-]+,[\d.-]+L[\d.-]+,[\d.-]+L[\d.-]+,[\d.-]+L[\d.-]+,[\d.-]+Z$/;
    const shadows = new Set(
      scene.layers.objects.flatMap((e) =>
        Object.values(content.shadowsOf(e.configId)).map((s) => s.path),
      ),
    );
    expect(ds.filter((d) => diamond.test(d) && !shadows.has(d))).toEqual([]);
  });

  describe.each(["day", "night"] as const)("png of level 1 %s", (light: Light) => {
    withRender(
      "the pixels of the tile entity at the stream's cells are the stream's, not the grass under it",
      () => {
        const scene = sceneOf({ n: 1, light, quality: "standard", day: 1 });
        const ribbons = scene.layers.ground.filter((e) => e.configId === RIBBON);
        expect(ribbons.length).toBeGreaterThan(0);
        // The reference is the bake itself (groundRaster): G8L-36 paints the water inside the stream's band and G8L-56
        // grades the day's land, so the vector stream's flat colour is no longer what a tile holds there. The stream-less
        // vector draw still shows the stream is what is there. G8L-06: a night tile is the day's vector ground graded.
        const baked = (rect: Entity["pose"]) => groundRaster(1, light, rect);
        const vector = (rect: Entity["pose"]) => {
          const input = groundPngInput(1, "day", rect);
          const r = drawScene({ ...input, stream: [] }, () => null);
          if (light === "night") gradeNightGround(r, input.scene.bounds, input.scale ?? 1, 1);
          return r;
        };
        const at = (r: { w: number; data: Uint8Array }, x: number, y: number) =>
          Array.from(r.data.subarray((y * r.w + x) * 4, (y * r.w + x) * 4 + 4));
        const cells = ribbons.map((ribbon) => {
          const tile = tileOver(scene, ribbon);
          assert(tile, `no tile entity covers ${ribbon.id}`);
          return { ribbon, tile };
        });
        const tiles = cells.filter((c, i, l) => l.findIndex((d) => d.tile.id === c.tile.id) === i);
        const pixels = tiles.flatMap(({ tile }, k) => {
          const drawn = drawnTile(scene, tile, light);
          const withStream = baked(tile.pose);
          // one stream-less draw is enough to show the stream changes the pixel; each costs seconds
          const without = k === 0 ? vector(tile.pose) : undefined;
          return cells
            .filter((c) => c.tile.id === tile.id)
            .map((c) => {
              const p = onWater(c.ribbon);
              const [px, py] = [(p.x - tile.pose.x) * 4, (p.y - tile.pose.y) * 4].map(
                Math.floor,
              ) as [number, number];
              return {
                got: at(drawn, ...grow(px, py)),
                want: at(withStream, px, py),
                plain: without && at(without, px, py),
              };
            });
        });
        // a painted level is baked lossy (G8L-02, PAINTED_QUALITY): its colours may move a few levels; the night is
        // the painted day graded (G8L-06), so lossy too. The committed tiles are the fresh bake's bytes (engine-ground-
        // raster: two bakes give the committed ones), so a gap here is the encoder's alone: measured 2026-12-03 at the
        // stream's sample points, 10 by day and 13 by night on the blue channel (WebP's 4:2:0 chroma at quality 85)
        const lossy = 16;
        // a pixel transparent in both has no colour to compare: the lossy encoder zeroes what alpha 0 hides
        const clear = (p: { got: number[]; want: number[] }) => p.got[3] === 0 && p.want[3] === 0;
        expect(
          pixels.filter(
            (p) => !clear(p) && p.got.some((v, i) => Math.abs(v - (p.want[i] ?? 0)) > lossy),
          ),
        ).toEqual([]);
        expect(pixels.map((p) => p.got.length)).toEqual(pixels.map((p) => p.want.length));
        // the stream is what is there: without it the pixel is another colour
        expect(pixels.filter((p) => p.plain).every((p) => String(p.got) !== String(p.plain))).toBe(
          true,
        );
        expect(pixels.filter((p) => p.plain).length).toBeGreaterThan(0);
        expect(pixels.length).toBe(ribbons.length);
      },
      300_000,
    );
    // no renderer needed: drawScene is pure, so CI proves the bleed moves pixels by a whole offset and changes none
    test("the bled draw of a tile holds the plain draw's pixels at the stream's cells, moved by the bleed", () => {
      const scene = sceneOf({ n: 1, light, quality: "standard", day: 1 });
      const ribbons = scene.layers.ground.filter((e) => e.configId === RIBBON);
      expect(ribbons.length).toBeGreaterThan(0);
      const drawn = new Map<string, { bled: Raster & { h: number }; plain: Raster }>();
      const both = (tile: Entity) => {
        const known = drawn.get(tile.id);
        if (known) return known;
        const draw = (rect: Entity["pose"]) =>
          drawScene(groundPngInput(1, light, rect), () => null);
        const made = { bled: draw(bled(tile.pose)), plain: draw(tile.pose) };
        drawn.set(tile.id, made);
        return made;
      };
      const at = (r: Raster, x: number, y: number) =>
        Array.from(r.data.subarray((y * r.w + x) * 4, (y * r.w + x) * 4 + 4));
      // a fixed margin on every side, whatever the tile's shape (a stretch would move the pixels by a fraction)
      for (const e of scene.layers.ground.filter((t) => t.configId === GROUND_RASTER))
        expect(bled(e.pose)).toEqual({
          x: e.pose.x - GROUND_BLEED,
          y: e.pose.y - GROUND_BLEED,
          w: e.pose.w + 2 * GROUND_BLEED,
          h: e.pose.h + 2 * GROUND_BLEED,
        });
      const got: number[][] = [];
      const want: number[][] = [];
      for (const ribbon of ribbons) {
        const tile = tileOver(scene, ribbon);
        assert(tile);
        const p = centre(ribbon);
        const [px, py] = [(p.x - tile.pose.x) * 4, (p.y - tile.pose.y) * 4].map(Math.floor) as [
          number,
          number,
        ];
        got.push(at(both(tile).bled, ...grow(px, py)));
        want.push(at(both(tile).plain, px, py));
      }
      expect(got).toEqual(want);
      // the bled canvas is the tile's plus the margin on every side, in whole pixels
      for (const tile of scene.layers.ground.filter((e) => drawn.has(e.id))) {
        const { bled: b } = both(tile);
        expect([b.w, b.h]).toEqual([(tile.pose.w + 1) * 4, (tile.pose.h + 1) * 4]);
      }
    }, 300_000);
  });
});
