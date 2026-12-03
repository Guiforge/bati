/** @jest-environment node */
// G8L-33 quiet village: every parked name is something content still has (a typo would park nothing), and the
// composed village of every level draws none of it, one banner at most and one resting figure per building.
import * as content from "@/content/village/generated/index.node";
import { hostOf, PARKED, restingHosts } from "@/src/engine/scene/parked";
import { DISTRICT_GENRES, DISTRICT_WALL_GENRE, maxLevel } from "@/src/engine/scene/square";
import { appWave } from "@/tools/engine/png/lights";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

const map = content.mapAt(maxLevel(content));
const levels = Array.from({ length: maxLevel(content) }, (_, i) => i + 1);

describe("the parked list names what content has", () => {
  test("props are decor.json rows, never the monument", () => {
    const ids = new Set(map.decor.props.map((p) => p.id));
    for (const id of PARKED.props) expect(ids.has(id) ? id : `missing ${id}`).toBe(id);
    expect([...PARKED.props].filter((id) => id.includes("piece_monument"))).toEqual([]);
  });
  test("districts, yard props, presets and terrain stamps exist", () => {
    const genres = new Set<string>([...DISTRICT_GENRES, DISTRICT_WALL_GENRE]);
    expect([...PARKED.districts].filter((g) => !genres.has(g))).toEqual([]);
    const pieces = new Set(Object.values(map.dressing.kits).flatMap((k) => k.pieces));
    expect([...PARKED.yardProps].filter((p) => !pieces.has(p))).toEqual([]);
    const presets = content.effectsConfig() as Record<string, { kind: string }>;
    expect([...PARKED.effects].filter((e) => !presets[e])).toEqual([]);
    // a glow, a painted particle, a sail or a rig is never parked
    expect([...PARKED.effects].filter((e) => presets[e]?.kind === "glow")).toEqual([]);
    const stamps = new Set(map.layout.terrain.flatMap((t) => (t.variants ?? []).map((v) => v.art)));
    expect([...PARKED.terrain].filter((t) => !stamps.has(t))).toEqual([]);
  });
});

describe.each(levels)("level %i", (n) => {
  for (const light of ["day", "night"] as const) {
    // the scene appWave plans on (50b1e1f2d: a max hero's bases, as dev-iso), so the resting figures are the plan's
    const scene = sceneOf({ n, light, quality: "standard", day: 1, bases: maxBases(n) });
    const all = Object.values(scene.layers).flat();
    const objects = scene.layers.objects;

    test(`${light}: nothing parked is drawn`, () => {
      const parked = (e: (typeof all)[number]) =>
        PARKED.props.has(e.id) ||
        e.kind === "skirtPiece" ||
        e.configId.startsWith("district.") ||
        PARKED.terrain.has(e.slot[0]?.visual ?? "");
      expect(all.filter(parked).map((e) => e.id)).toEqual([]);
      const effects = all.flatMap((e) => e.traits.effects ?? []);
      expect(effects.filter((f) => PARKED.effects.has(f.use)).map((f) => f.id)).toEqual([]);
    });

    test(`${light}: one banner at most, on the newest building`, () => {
      const steps = map.layout.steps as Record<string, number>;
      const buildings = objects.filter((e) => e.kind === "building");
      const newest = Math.max(...buildings.map((e) => steps[e.configId] ?? 0));
      const flying = buildings.filter((e) => e.slot.some((p) => p.visual === "banner"));
      expect(flying.length).toBeLessThanOrEqual(1);
      for (const e of flying) expect(steps[e.configId]).toBe(newest);
    });

    test(`${light}: one resting figure per building`, () => {
      const residents = objects.filter((e) => e.kind === "inhabitant" && e.slot.length > 0);
      const hosts = residents.map((e) =>
        hostOf([e.pose.x + e.pose.w / 2, e.pose.y + e.pose.h], objects),
      );
      expect(new Set(hosts).size).toBe(hosts.length);
      const plan = appWave(n, light);
      const rested = restingHosts(objects, objects);
      const idle = plan.actors.filter((a) => a.kind === "trader" && !plan.walkers.includes(a.id));
      const traderHosts = idle.map((a) => hostOf(a.segments[0]?.from ?? [0, 0], objects));
      expect(new Set(traderHosts).size).toBe(traderHosts.length);
      expect(traderHosts.filter((h) => rested.has(h))).toEqual([]);
    });
  }
});
