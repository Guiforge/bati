/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { checkPlacements } from "@/tools/engine/schema/placements-check";
import { validateContent } from "@/tools/engine/validate";

const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const REAL = "content/village/placements/inhabitants.json";
const real = () => read(REAL);
const pathsOf = (data: unknown) => validateContent("placements", data).map((e) => e.path);

describe("placements schema", () => {
  test("the real inhabitants.json is on its schema", () => {
    expect(validateContent("placements", real())).toEqual([]);
  });

  // 2026-12-04: 9, 10, 10, 11, 12 from level 8 on -> 8. A figure the one-per-building rule dropped now moves instead,
  // so the crowd reaches this count; the drops had held level 12 to the 8 the owner accepted (G8L-33, "8 of 12 at
  // 12") and the views ratchet of village-engine-render-audit (733 at 12 night) was measured on that crowd
  test("the inhabitants count goes from 3 at village level 1 to 8 from level 7", () => {
    expect(real().countByLevel).toEqual([3, 4, 5, 5, 6, 7, 8, 8, 8, 8, 8, 8]);
  });

  test("the rules carried over from habitants.ts hold their values", () => {
    const p = real();
    expect(p.roles).toEqual(["smith", "farmer", "herbalist", "sage", "minstrel"]);
    expect(p.groups).toEqual(["place:square", "place:gate", "anyBuilding"]);
    expect(p.groundPlaces).toEqual([
      "place:square",
      "place:gate",
      "place:fire",
      "place:forestEdge",
    ]);
    expect(p.tradeOfBuilding).toEqual({
      "building:armory": "smith",
      "building:barn": "farmer",
      "building:campfire": "minstrel",
      "building:castle_wall": "watcher",
      "building:champion_arena": "champion",
      "building:druid_grove": "herbalist",
      "building:farm": "farmer",
      "building:forge": "smith",
      "building:heroes_hall": "champion",
      "building:observatory": "sage",
      "building:watchtower": "watcher",
      "building:windmill": "farmer",
      "building:wizard_tower": "sage",
    });
    expect(p.vocation).toEqual({ near: "building:heroes_hall", within: 8, every: 2 });
    expect(p.lineMoments).toEqual({
      champion: "boss_defeated",
      farmer: "rest",
      herbalist: "rest",
      minstrel: "rest",
      sage: "rest",
      smith: "rest",
      watcher: "menu_visit",
    });
    expect(p.cover).toEqual({ max: 0.3, box: { w: 0.5, h: 0.9 }, samples: [5, 9] });
  });

  test("nine rest poses and six gags with their first level and needs, eleven small stories, half the count at most", () => {
    const p = real();
    expect(
      p.poses.map((x: { id: string; from: number; needs: string | null }) => [
        x.id,
        x.from,
        x.needs,
      ]),
    ).toEqual([
      ["sweeps", 1, null],
      ["barrel_seat", 1, null],
      ["basket", 1, null],
      ["reads", 3, null],
      ["asleep", 5, "wall"],
      ["talking", 6, "neighbour"],
      ["stacks_crates", 7, null],
      ["draws_water", 8, null],
      ["looks_far", 9, null],
      ["pushups", 1, null],
      ["juggles", 1, null],
      ["dog_thief", 1, null],
      ["fishes", 1, null],
      ["drunk", 2, null],
      ["donkey", 5, null],
    ]);
    expect(
      p.stories.map((s: { id: string; pose: string; figures: number }) => [
        s.id,
        s.pose,
        s.figures,
      ]),
    ).toEqual([
      ["old_man_asleep", "asleep", 1],
      ["forge_quarrel", "talking", 2],
      ["apprentice_basket", "basket", 1],
      ["sentry_asleep", "asleep", 1],
      ["bridge_gazer", "looks_far", 1],
      ["hero_pushups", "pushups", 1],
      ["fire_juggler", "juggles", 1],
      ["sausage_thief", "dog_thief", 1],
      ["tiny_catch", "fishes", 1],
      ["fountain_drunk", "drunk", 1],
      ["stubborn_donkey", "donkey", 1],
    ]);
    expect(p.storyShare).toBe(0.5);
  });

  test("the planted bad-cover fixture fails at placements.cover.max", () => {
    expect(pathsOf(read("__tests__/fixtures/engine/content/placements.bad-cover.json"))).toEqual([
      "placements.cover.max",
    ]);
  });

  test("a cover of 1 or more, or under 0, fails", () => {
    for (const max of [1, -0.1])
      expect(pathsOf({ ...real(), cover: { ...real().cover, max } })).toEqual([
        "placements.cover.max",
      ]);
  });

  test("a count that falls fails at countByLevel", () => {
    const countByLevel = [3, 4, 5, 5, 6, 7, 8, 9, 10, 9, 11, 12];
    expect(pathsOf({ ...real(), countByLevel })).toEqual(["placements.countByLevel"]);
  });

  test("eleven counts fail", () => {
    expect(pathsOf({ ...real(), countByLevel: real().countByLevel.slice(1) })).toEqual([
      "placements.countByLevel",
    ]);
  });

  test("a role or a building trade with no line moment fails at its path", () => {
    expect(pathsOf({ ...real(), roles: ["smith", "nosuch"] })).toEqual(["placements.roles.1"]);
    expect(pathsOf({ ...real(), tradeOfBuilding: { "building:forge": "nosuch" } })).toEqual([
      "placements.tradeOfBuilding.building:forge",
    ]);
  });

  test("an unknown line moment fails", () => {
    expect(pathsOf({ ...real(), lineMoments: { ...real().lineMoments, smith: "nosuch" } })).toEqual(
      ["placements.lineMoments.smith"],
    );
  });

  test("a duplicate pose or story id fails", () => {
    const p = real();
    expect(pathsOf({ ...p, poses: [...p.poses, p.poses[0]] })).toEqual(["placements.poses"]);
    expect(pathsOf({ ...p, stories: [...p.stories, p.stories[0]] })).toEqual([
      "placements.stories",
    ]);
  });

  test("a story whose pose does not exist fails at its pose", () => {
    const p = real();
    const stories = [{ ...p.stories[0], pose: "nosuch" }];
    expect(pathsOf({ ...p, stories })).toEqual(["placements.stories.0.pose"]);
  });

  test("a pair story on a lone pose, or a lone story on the pair pose, fails at figures", () => {
    const p = real();
    expect(pathsOf({ ...p, stories: [{ ...p.stories[0], figures: 2 }] })).toEqual([
      "placements.stories.0.figures",
    ]);
    expect(pathsOf({ ...p, stories: [{ ...p.stories[1], figures: 1 }] })).toEqual([
      "placements.stories.0.figures",
    ]);
  });

  test("a duplicate role, group or ground place, or an empty level, fails", () => {
    const p = real();
    expect(pathsOf({ ...p, roles: ["smith", "smith"] })).toEqual(["placements.roles"]);
    expect(pathsOf({ ...p, groups: ["place:gate", "place:gate"] })).toEqual(["placements.groups"]);
    expect(pathsOf({ ...p, groundPlaces: ["place:fire", "place:fire"] })).toEqual([
      "placements.groundPlaces",
    ]);
    expect(pathsOf({ ...p, countByLevel: [0, ...p.countByLevel.slice(1)] })).toEqual([
      "placements.countByLevel.0",
    ]);
  });

  test("a bare building id as a tradeOfBuilding key fails", () => {
    expect(pathsOf({ ...real(), tradeOfBuilding: { forge: "smith" } })).toEqual([
      "placements.tradeOfBuilding.forge",
    ]);
  });

  test("an unknown key or a pose need outside wall and neighbour fails", () => {
    const p = real();
    expect(pathsOf({ ...p, extra: 1 })).toEqual(["placements"]);
    expect(pathsOf({ ...p, poses: [{ ...p.poses[0], needs: "cat" }] })).toEqual([
      "placements.poses.0.needs",
    ]);
  });
});

// G8L-27: an extra (an actor with lines: null) has no moment, and a moment given to one is an error
describe("placements and the silent extras", () => {
  test("the real file needs no moment for an extra and passes", () => {
    expect(real().lineMoments.guard).toBeUndefined();
    expect(checkPlacements(real())).toEqual([]);
  });

  test("a moment for an extra is reported, a moment missing for a villager still is", () => {
    const p = real();
    expect(
      checkPlacements({ ...p, lineMoments: { ...p.lineMoments, guard: "rest" } }).map(
        (e) => e.path,
      ),
    ).toEqual(["placements.lineMoments.guard"]);
    const { smith: _, ...rest } = p.lineMoments;
    expect(checkPlacements({ ...p, lineMoments: rest }).map((e) => e.found)).toEqual(['"smith"']);
  });
});
