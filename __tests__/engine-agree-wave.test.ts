/** @jest-environment node */
// G7-23: agree compares the actors' boxes, by actor id, with the ones the bridge reads from the app.
import * as content from "@/content/village/generated/index.node";
import { AGREE_LEVELS, type AgreeDeps, compareBoxes, runAgree } from "@/tools/engine/agree";
import { actorBoxes } from "@/tools/engine/png/actors";
import { appWave } from "@/tools/engine/png/lights";
import { type Box, drawnBoxes, partBoxes } from "@/tools/engine/png/resolve";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

const AREA = { w: 1080 / 2.625, h: 2400 / 2.625 };
const B: Box = { x: 10, y: 20, w: 30, h: 40 };
// the hens are hidden until painted (plan.ts placeSpots), so none is listed here
// day wave 0 of level 12 at t 0: every actor with art (the dragon has none, the hens' and cats' sheets do)
// G8L-10c: the farm's place cell (-3,11) no longer holds a farmer inhabitant since the G8L-10/14 places, so a hen stands there
// wave 6 (G8L-19 to 25b): the hall's cat, the barn's hens and the painted extras stand at level 12 by day; the watcher
// does not (he stood there before)
// 2026-11-30: the crossing birds are parked (parked.ts PARKED.life): air:birds@-2,2, @12,7 and @13,7 before
const DRAWN = [
  // 2026-12-04, re-pinned as measured: the flock has art since 88dc9d36a (its 4-frame flap sheet), the cat stands at
  // 17,12 (10,16 before) and the traders follow the seating lots (engine-trade-veil-seating: 6ed44e655, a82cca3da)
  "air:flock@-1,2",
  "animal:cat@17,12",
  // G8L-29: an animal never takes a cell whose feet a painting in front covers (veilOf 1 or 2). 10,6 is under the
  // forge's veil (the cat stood there hidden all wave), and every barn cell is covered at 12: -4,0 by the barn's veil
  // (that hen was hidden too), -4,-1 and -4,-2 on its top edge. No barn hen stands at 12 until the barn has a free cell.
  // 2026-12-04: the hall's cat and the apprentice leave at 12 since the dropped resting figures move instead of
  // vanishing (placements.ts relocate): two more buildings have a resident, which a trader and an animal keep off
  // 2026-12-28: farmer, porter, smith and squire before, moved by the shared places and seats of the movement lot
  // (trade.json sharedPlaces, trade.ts): every trade still comes round over the days
  "trader:acolyte",
  "trader:apprentice",
  "trader:champion",
  "trader:guard",
  "trader:herbalist",
  "trader:mason",
];
// the trader the edit tests move or delete: one the wave at 12 seats
const PICKED = "trader:champion";

describe("compareBoxes on actor ids", () => {
  test("an actor missing on one side, or off by more than 1 px, is a disagreement", () => {
    const got = compareBoxes(
      { "trader:smith": B, "animal:hen@1,9": B, "trader:sage": B },
      { "trader:smith": { ...B, x: 12 }, "animal:hen@1,9": { ...B, y: 21 }, "air:birds@0,0": B },
    );
    expect(got.disagreements).toEqual([
      { id: "air:birds@0,0", png: null, app: B, deltaPx: null },
      { id: "trader:sage", png: B, app: null, deltaPx: null },
      { id: "trader:smith", png: B, app: { ...B, x: 12 }, deltaPx: 2 },
    ]);
    expect([got.entities, got.maxDeltaPx]).toEqual([4, 2]);
  });
});

describe("runAgree with the actors", () => {
  // 50b1e1f2d: the max hero's bases appWave plans on
  const scene12 = sceneOf({
    n: 12,
    light: "day",
    quality: "standard",
    day: 1,
    bases: maxBases(12),
  });
  const actors = () => actorBoxes(appWave(12, "day"), "day", 0);
  // the app side of every level: png's own scene boxes, plus what the bridge reads of the actors
  const appOf = (level: number, edit: (b: Record<string, Box>) => void = () => undefined) => {
    const scene = sceneOf({
      n: level,
      light: "day",
      quality: "standard",
      day: 1,
      bases: maxBases(level),
    });
    const boxes = {
      ...drawnBoxes(scene, "day", content, level),
      ...partBoxes(scene, "day", content),
      ...actorBoxes(appWave(level, "day"), "day", 0),
    };
    if (level === 12) edit(boxes);
    return boxes;
  };
  const depsWith = (edit?: (b: Record<string, Box>) => void): AgreeDeps => ({
    draw: (level) => `/tmp/level-${level}.png`,
    appBoxes: (levels) => ({
      code: 0,
      scenes: Object.fromEntries(
        levels.map((n) => [String(n), { boxes: appOf(n, edit), area: AREA }]),
      ),
    }),
    lights: () => ({ lights: 0, missing: [] }),
  });
  const level12 = (r: { stdout: string }) =>
    JSON.parse(r.stdout).scenes[AGREE_LEVELS.indexOf(12)] as {
      entities: number;
      maxDeltaPx: number;
      disagreements: unknown[];
    };

  test("png's actor boxes at level 12 are the traders, animals and birds with art, by id", () => {
    expect(Object.keys(actors()).sort()).toEqual(DRAWN);
    expect(scene12.layers.objects.length).toBeGreaterThan(0);
  });

  test("runAgree counts the actor boxes among the entities, and none disagree when both sides hold the same boxes", () => {
    const r = runAgree(["--json"], depsWith());
    expect(r.code).toBe(0);
    const s = level12(r);
    expect([s.maxDeltaPx, s.disagreements]).toEqual([0, []]);
    expect(s.entities).toBe(Object.keys(appOf(12)).length);
  });

  test("an actor the app does not draw is a disagreement with app null", () => {
    const r = runAgree(
      ["--json"],
      depsWith((b) => delete b[PICKED]),
    );
    expect(r.code).toBe(1);
    expect(level12(r).disagreements).toEqual([
      { id: PICKED, png: actors()[PICKED], app: null, deltaPx: null },
    ]);
  });

  test("an actor the app draws and png does not is a disagreement with png null", () => {
    const r = runAgree(
      ["--json"],
      depsWith((b) => {
        b["trader:ghost"] = B;
      }),
    );
    expect(r.code).toBe(1);
    expect(level12(r).disagreements).toEqual([
      { id: "trader:ghost", png: null, app: B, deltaPx: null },
    ]);
  });

  test("an actor 2 px off is a disagreement of 2 px, 1 px off is within the tolerance", () => {
    const mason = actors()[PICKED];
    expect(mason).toBeDefined();
    const shift = (dx: number) =>
      runAgree(
        ["--json"],
        depsWith((b) => {
          b[PICKED] = { ...(mason ?? B), x: (mason?.x ?? 0) + dx };
        }),
      );
    expect(shift(1).code).toBe(0);
    const r = shift(2);
    expect(r.code).toBe(1);
    expect(level12(r).disagreements).toEqual([
      { id: PICKED, png: mason, app: { ...mason, x: (mason?.x ?? 0) + 2 }, deltaPx: 2 },
    ]);
  });
});
