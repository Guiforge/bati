/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { validateContent } from "@/tools/engine/validate";

const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const FIX = "__tests__/fixtures/engine/content";
type Pose = { id: string; next: string[]; frames: number[]; [k: string]: unknown };
const hen = () => read(`${FIX}/life/hen.json`);
const errs = (data: unknown) => validateContent("life", data);
const pathsOf = (data: unknown) => errs(data).map((e) => e.path);
/** The hen with pose i replaced by its patch. */
const withPose = (i: number, patch: Record<string, unknown>) => {
  const h = hen();
  h.poses[i] = { ...h.poses[i], ...patch };
  return h;
};
const real = (n: string) => read(`content/village/life/${n}.json`);

describe("life schema", () => {
  test("the hen fixture is on its schema", () => {
    expect(errs(hen())).toEqual([]);
  });

  test("each of the six real life files is on its schema", () => {
    for (const n of ["hen", "mice", "cat", "birds", "fireflies", "dragon"])
      expect({ n, e: errs(real(n)) }).toEqual({ n, e: [] });
  });

  test("the real hen keeps its legacy figures and five poses with flap the rare act", () => {
    const h = real("hen");
    expect(h.perWave).toEqual({ max: 2, more: 0.35 });
    expect(h.rare).toEqual({ chance: 0.1, window: 5 });
    expect(h.walk).toEqual({ speed: 0.75, reach: 1 });
    // VIES.poule of vieAnimaux.ts, behaviour for behaviour
    expect(h.poses).toEqual([
      {
        id: "peck",
        weight: 45,
        duration: [2000, 4500],
        frames: [1, 0, 1, 0],
        next: ["scratch", "walk", "startle", "flap"],
        opens: true,
        rare: false,
        walk: false,
      },
      {
        id: "scratch",
        weight: 25,
        duration: [1800, 3500],
        frames: [2, 0, 2, 0],
        next: ["peck", "walk", "startle"],
        opens: true,
        rare: false,
        walk: false,
      },
      {
        id: "walk",
        weight: 20,
        duration: [4500, 6500],
        frames: [1, 2],
        next: ["peck", "scratch"],
        opens: false,
        rare: false,
        walk: true,
      },
      {
        id: "startle",
        weight: 6,
        duration: [800, 1500],
        frames: [2],
        next: ["peck", "scratch", "walk"],
        opens: false,
        rare: false,
        walk: false,
      },
      {
        id: "flap",
        weight: 20,
        duration: [1500, 2500],
        frames: [2, 1, 2, 1],
        next: ["peck", "walk"],
        opens: false,
        rare: true,
        walk: false,
      },
    ]);
    expect(h.rest).toEqual([0]);
    expect(h.poses.filter((p: { rare: boolean }) => p.rare).map((p: Pose) => p.id)).toEqual([
      "flap",
    ]);
  });

  test("cat, birds, fireflies, dragon and mice hold their homes, stages and lights", () => {
    const pick = (n: string) => {
      const { home, stage, light, presence, count } = real(n);
      return { home, stage, light, presence, count };
    };
    expect(pick("cat")).toMatchObject({
      home: "building:castle_wall",
      stage: "solid",
      presence: 0.8,
    });
    expect(pick("birds")).toMatchObject({ home: "perches", light: "day" });
    expect(pick("fireflies")).toMatchObject({
      home: "place:forestEdge",
      light: "night",
      count: 10,
    });
    expect(pick("dragon")).toMatchObject({ home: "building:dragon_lair", stage: "mythic" });
    expect(pick("mice").home).toBe("building:farm");
  });

  test("the planted bad-rare-act fixture fails at life.poses.4.rare", () => {
    expect(errs(read(`${FIX}/life.bad-rare-act.json`))).toEqual([
      { path: "life.poses.4.rare", expected: "a rare act some other pose leads to", found: "true" },
    ]);
  });

  test("a duration with min over max fails at its duration", () => {
    expect(pathsOf(withPose(1, { duration: [3500, 1800] }))).toEqual(["life.poses.1.duration"]);
  });

  test("a duration over the 14000 ms horizon, or not positive, fails", () => {
    expect(pathsOf(withPose(1, { duration: [1800, 14001] }))).toEqual(["life.poses.1.duration.1"]);
    expect(pathsOf(withPose(1, { duration: [0, 1800] }))).toEqual(["life.poses.1.duration.0"]);
  });

  test("a duplicate pose id fails at life.poses", () => {
    const h = hen();
    expect(pathsOf({ ...h, poses: [...h.poses, h.poses[0]] })).toEqual(["life.poses"]);
  });

  test("a next naming no pose, or the pose itself, fails at its next entry", () => {
    expect(pathsOf(withPose(1, { next: ["peck", "nosuch"] }))).toEqual(["life.poses.1.next.1"]);
    expect(pathsOf(withPose(1, { next: ["scratch", "walk"] }))).toEqual(["life.poses.1.next.0"]);
  });

  test("a sheet of no frame fails once, at sheet.frames, with no frame rule after it", () => {
    expect(pathsOf({ ...hen(), sheet: { ...hen().sheet, frames: 0 } })).toEqual([
      "life.sheet.frames",
    ]);
  });

  const withSheet = (patch: object) => ({ ...hen(), sheet: { ...hen().sheet, ...patch } });

  test("a sheet path off the roots or with .. fails at sheet.day", () => {
    expect(pathsOf(withSheet({ day: "content/village/../x.webp" }))).toEqual(["life.sheet.day"]);
    expect(pathsOf(withSheet({ day: "other/x.webp" }))).toEqual(["life.sheet.day"]);
  });

  test("production true under blockout fails at sheet.production, false under blockout", () => {
    expect(errs(withSheet({ production: true }))).toEqual([
      expect.objectContaining({
        path: "life.sheet.production",
        expected: "false under blockout",
      }),
    ]);
  });

  test("one null image fails, both null need production false, fps must be positive", () => {
    expect(pathsOf(withSheet({ night: null }))).toHaveLength(1);
    expect(pathsOf(withSheet({ day: null, night: null, production: true }))).toEqual([
      "life.sheet.production",
    ]);
    expect(errs(withSheet({ day: null, night: null }))).toEqual([]);
    expect(pathsOf(withSheet({ fps: 0 }))).toEqual(["life.sheet.fps"]);
  });

  test("a frame at or past sheet.frames fails in a pose and in rest", () => {
    expect(pathsOf(withPose(0, { frames: [1, 0, 3, 0] }))).toEqual(["life.poses.0.frames.2"]);
    expect(pathsOf({ ...hen(), rest: [0, 3] })).toEqual(["life.rest.1"]);
  });

  test("no rare pose, or two, fails at life.poses", () => {
    expect(pathsOf(withPose(4, { rare: false, next: ["peck", "walk"] }))).toEqual(["life.poses"]);
    expect(pathsOf(withPose(3, { rare: true }))).toEqual(["life.poses"]);
  });

  test("a rare pose that opens fails at its opens", () => {
    expect(pathsOf(withPose(4, { opens: true }))).toEqual(["life.poses.4.opens"]);
  });

  test("no walk pose, or two, fails at life.poses", () => {
    expect(pathsOf(withPose(2, { walk: false }))).toEqual(["life.poses"]);
    expect(pathsOf(withPose(3, { walk: true }))).toEqual(["life.poses"]);
  });

  test("a walk pose that is also the rare act fails at its walk", () => {
    const h = hen();
    h.poses[2] = { ...h.poses[2], rare: true };
    h.poses[4] = { ...h.poses[4], rare: false };
    expect(pathsOf(h)).toEqual(["life.poses.2.walk"]);
  });

  test("a walk shorter than both legs fails with its expected text", () => {
    // reach 1 at 0.75 cells/s, each leg drawn down to 0.9 times it: 2 * 1 / (0.9 * 0.75) = 2.963 s
    expect(errs(withPose(2, { duration: [2963, 6500] }))).toEqual([]);
    expect(pathsOf(withPose(2, { duration: [2800, 6500] }))).toEqual(["life.poses.2.duration"]);
    expect(errs(withPose(2, { duration: [2000, 6500] }))).toEqual([
      {
        path: "life.poses.2.duration",
        expected: "a shortest walk that holds both legs",
        found: "[2000,6500]",
      },
    ]);
  });

  test("no opener fails at life.poses", () => {
    const h = withPose(0, { opens: false });
    h.poses[1] = { ...h.poses[1], opens: false };
    expect(pathsOf(h)).toEqual(["life.poses"]);
  });

  test("perWave.max over count fails at life.perWave.max", () => {
    expect(pathsOf({ ...hen(), count: 1 })).toEqual(["life.perWave.max"]);
  });

  test("field ranges: presence, chance, more, frames and an unknown key", () => {
    expect(pathsOf({ ...hen(), presence: 0 })).toEqual(["life.presence"]);
    expect(pathsOf({ ...hen(), presence: 1.1 })).toEqual(["life.presence"]);
    expect(pathsOf({ ...hen(), rare: { chance: 1, window: 5 } })).toEqual(["life.rare.chance"]);
    expect(pathsOf({ ...hen(), perWave: { max: 2, more: 1.5 } })).toEqual(["life.perWave.more"]);
    expect(pathsOf({ ...hen(), walk: { speed: 0, reach: 1 } })).toEqual(["life.walk.speed"]);
    expect(pathsOf({ ...hen(), rest: [] })).toEqual(["life.rest"]);
    expect(pathsOf({ ...hen(), extra: 1 })).toEqual(["life"]);
  });

  test("a bad home, stage or light fails at its field", () => {
    expect(pathsOf({ ...hen(), home: "farm" })).toEqual(["life.home"]);
    expect(pathsOf({ ...hen(), stage: "huge" })).toEqual(["life.stage"]);
    expect(pathsOf({ ...hen(), light: "dusk" })).toEqual(["life.light"]);
  });

  test("breath is an optional boolean: the guardians breathe on the map, the pond does not", () => {
    expect(errs({ ...hen(), breath: true })).toEqual([]);
    expect(pathsOf({ ...hen(), breath: "yes" })).toEqual(["life.breath"]);
    expect(real("guardian_bear_adult").breath).toBe(true);
    expect(real("guardian_salmon_adult").breath).toBeUndefined();
  });

  test("crest is optional, none or <animal>.<stage>, anything else fails at life.crest", () => {
    expect(errs({ ...hen(), crest: "none" })).toEqual([]);
    expect(errs({ ...hen(), crest: "bear.legendary" })).toEqual([]);
    for (const crest of ["bear", "bear.old", "Bear.adult", "", 1])
      expect({ crest, p: pathsOf({ ...hen(), crest }) }).toEqual({ crest, p: ["life.crest"] });
  });

  test("the hall's cat shows with no crest, each guardian on its own crest", () => {
    expect(real("cat_hall").crest).toBe("none");
    expect(real("cat").crest).toBeUndefined();
    for (const stage of ["young", "adult", "venerable", "legendary"]) {
      const g = real(`guardian_bear_${stage}`);
      expect({ stage, e: errs(g) }).toEqual({ stage, e: [] });
      expect(g).toMatchObject({
        crest: `bear.${stage}`,
        home: "place:guardian_bear",
        light: "any",
        count: 1,
        presence: 1,
      });
    }
  });
});
