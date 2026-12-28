/** @jest-environment node */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { devSceneInput } from "@/app/dev-iso";
import {
  type BatiBridge,
  bridgeDrew,
  installBridge,
  uninstallBridge,
} from "@/components/village/engine/dev/bridge";
import * as content from "@/content/village/generated/index.node";
import { staticOrder } from "@/content/village/generated/order";
import { shadowsOf } from "@/content/village/generated/shadows";
import { composeScene } from "@/src/engine/scene/compose";
import type { Scene } from "@/src/engine/scene/types";
import { innerWorld } from "@/src/engine/scene/world";
import {
  AGREE_LEVELS,
  AGREE_TOLERANCE_PX,
  type AgreeDeps,
  agreeQuery,
  compareBoxes,
  missingLights,
  runAgree,
} from "@/tools/engine/agree";
import {
  atelierBoxes,
  type Browser,
  boxesIn,
  boxesMain,
  type Chromium,
  type Scenes,
} from "@/tools/engine/atelier";
import { actorBoxes } from "@/tools/engine/png/actors";
import { appWave } from "@/tools/engine/png/lights";
import { type Box, drawnBoxes, partBoxes } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";
import { maxBases, sceneOf, villageInput } from "@/tools/engine/scene-cmd";
import { allProduction } from "./fixtures/engine/production";

// `app/dev-iso` is read for its scene alone, and under node tamagui has no `styled`.
jest.mock("@/components/common/Text", () => ({ Text: () => null }));

// app/dev-iso is a screen: only its pure `devSceneInput` is read here, so the UI it imports is stubbed.
for (const m of [
  "expo-router",
  "react-native",
  "tamagui",
  "@/components/common/AppButton",
  "@/components/common/FlameFlicker",
  "@/components/common/ScreenBackButton",
  "@/components/village/engine/VillageMap",
  "@/hooks/useReducedMotion",
])
  jest.mock(m, () => ({}));

// A level's day scene and the app's side of it are pure and only read (a test that tweaks boxes copies them first):
// composed once per level, where runAgree's fakes asked for them on every call.
const memo = <T>(f: (n: number) => T) => {
  const done = new Map<number, T>();
  return (n: number): T => {
    const hit = done.get(n) ?? f(n);
    done.set(n, hit);
    return hit;
  };
};
const dayScene = memo((n: number) => sceneOf({ n, light: "day", quality: "standard", day: 1 }));
const boxesOf = (n: number) => drawnBoxes(dayScene(n), "day", content);
// decor, camp and forest art flagged production: false, the state before G8-04 switched the painted art on
const unflaggedBoxesOf = (n: number) => {
  const off = (t: object) =>
    Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { ...v, production: false }]));
  const clone = {
    ...content,
    decorConfig: () => off(content.decorConfig()),
    campConfig: () => off(content.campConfig()),
    forestConfig: () => off(content.forestConfig()),
  } as unknown as typeof content;
  return drawnBoxes(
    composeScene(villageInput(n, "day", null, "standard", 1), clone, {
      shadows: shadowsOf,
      order: staticOrder(),
    }),
    "day",
    clone,
  );
};
const flaggedBoxesOf = (n: number) => {
  const flagged = allProduction(content);
  return drawnBoxes(
    composeScene(villageInput(n, "day", null, "standard", 1), flagged, {
      shadows: shadowsOf,
      order: staticOrder(),
    }),
    "day",
    flagged,
  );
};
const countsOf = (ids: string[]) =>
  ["forest:", "decor:", "building:", "bridge", "wall", "ambiance:"].map(
    (prefix) => ids.filter((id) => id.startsWith(prefix)).length,
  );
const MAX = AGREE_LEVELS.length;
// a portrait phone's map mount, in dp: what the app reports beside its boxes
const AREA = { w: 1080 / 2.625, h: 2400 / 2.625 };
/** The boxes the app draws at a level: the pose of everything but the veil, which fills the inner world, and every part contained. */
// 50b1e1f2d: runAgree's png side claims a max hero's bases, as dev-iso does, so the app it is compared with does too
const agreeScene = memo((n: number) =>
  sceneOf({ n, light: "day", quality: "standard", day: 1, bases: maxBases(n) }),
);
const appSideOf = memo((n: number): Record<string, Box> => {
  const scene = agreeScene(n);
  return {
    ...drawnBoxes(scene, "day", content),
    ...partBoxes(scene, "day", content),
    ...actorBoxes(appWave(n, "day"), "day", 0), // G7-23: the atelier draws the plan's actors too
    "ambiance:veil": innerWorld(content, n),
  };
});

describe("drawnBoxes: the entities png draws, at their pose", () => {
  // wave 6: a smoking district house has no painting, but the app's Decor mounts its host for the smoke (G8L-19b); png
  // left it out, and agree read every one as drawn by the app alone
  test("a district house that smokes has a box, at its pose, at every level it smokes", () => {
    const counts = AGREE_LEVELS.map((n) => {
      const scene = dayScene(n);
      const smoking = Object.values(scene.layers)
        .flat()
        .filter((e) => e.kind === "decor" && (e.traits.effects?.length ?? 0) > 0);
      const boxes = drawnBoxes(scene, "day", content);
      for (const e of smoking) expect([e.id, boxes[e.id]]).toEqual([e.id, e.pose]);
      return smoking.length;
    });
    // 2026-11-29: the district houses are parked (G8L-33), no decor smokes: the rule is read on a decor given an effect
    expect(counts.at(-1)).toBe(0);
    const scene = dayScene(12);
    const decor = scene.layers.objects.find((e) => e.kind === "decor");
    assert(decor);
    const smoking = {
      ...decor,
      traits: { ...decor.traits, effects: [{ kind: "sheet", use: "smoke" }] },
    };
    const boxes = drawnBoxes(
      { ...scene, layers: { ...scene.layers, objects: [smoking as never] } },
      "day",
      content,
    );
    expect(boxes[decor.id]).toEqual(decor.pose);
  });

  test("a building maps to exactly its pose, a statue and the ground fields are absent", () => {
    const scene = dayScene(6);
    const boxes = drawnBoxes(scene, "day", content);
    const barn = scene.layers.objects.find((e) => e.id === "building:barn");
    expect(barn).toBeDefined();
    expect(boxes["building:barn"]).toEqual(barn?.pose);
    expect(boxes["statue:totem@13,12"]).toBeUndefined();
    expect(Object.keys(boxes).filter((id) => id.startsWith("field:"))).toEqual([]);
    expect(boxes["ambiance:veil"]).toEqual(
      scene.layers.ambiance.find((e) => e.id === "ambiance:veil")?.pose,
    );
    expect(boxes["ambiance:rays"]).toBeUndefined();
  });

  // since G8-04 the real scene draws its painted decor and forest (blockout pieces stay off, G5-36); the second talker of a pair draws nothing (G6-34): at level 12, and since the R-24 feet rule on day 1 at level 9 too
  // R-28: the old man asleep moved to [7,9], one fewer drawn at level 6 (44) and 115 entities
  // G7-15: png draws each drawn building's skirt patch; G8-04: and the painted decor, camp, forest and terrain (31, 45, 76, 87, 89 before); the 10 growth pieces at 12
  // G8L-10c: the G8L-10/14 layout (moved buildings, their skirt pieces, reseated districts and inhabitants): 153, 184, 211, 231, 239 before
  // G8L-18b: the portrait layout, and wave 4's woods in stands (G8L-11b): 152, 186, 211, 234, 242 before
  // G8L-21: the market stalls from 2 and 7, the street lanterns and the monument from 10: 130, 168, 203, 219, 223 before
  test("the number of drawn entities at levels 1, 3, 6, 9 and 12", () => {
    expect(AGREE_LEVELS.map((n) => Object.keys(boxesOf(n)).length)).toEqual([
      // wave 6: + the district houses that smoke (G8L-19b), hosts of their smoke with no painting
      // G8L-26: the final layout (131, 170, 206, 224, 234 before)
      // 2026-11-29: 46, 68, 107, 124, 142 (decor removed by G8L-82, no forest, districts parked G8L-33, lamps parked)
      // 2026-11-30: the rampart corner [17, 16] is open for the Grand Chemin gate, one wall fewer (107, 124, 142 before)
      // 2026-12-01: the high road on the stream (option A): the corner closed again (+1 wall from 6) and its bridge
      // stands for the stream's piece at (2, 10) (-1 bridge from 8); the same deltas measured outside jest
      // 2026-12-01/03, traced commit by commit (tsx, then this suite): the high road's bake df510d78d, the market
      // lanterns c6a45cd34, the plaza banners 4fb412002 and 21ff31561, the parked props c29901504, the stories and gags
      // 6f2e26f2c and 454f19515, the guardians 1838d19c2 to 96850887b, the coin rule a82cca3da and a4a397c6b: the
      // day's figures and props move these counts at every lot
      // 2026-12-04: 46, 67, 101, 123, 145 before the figures the one-per-building rule dropped moved instead (relocate)
      // 2026-12-27: 149 -> 148, the weapon rack at [14, 14] goes from 11 (V16: it stood black behind the keep's brazier)
      // 2026-12-28: 105 -> 106 at 6, the two talkers of a pair dropped by that rule move too (relocate)
      47, 69, 106, 126, 148,
    ]);
  });

  // G8L-18b, with G8L-11b's stands: 65 forest before; G8L-21: 40 decor before (two stalls, four lanterns, the monument)
  // 2026-12-01: 15 walls since df510d78d (e66cd2852 opened the south wall, the high road's corner closed); 28 decor with
  // the market lanterns (c6a45cd34) and the plaza banners (21ff31561)
  // 2026-12-27: 27, the weapon rack leaves at 11 (V16)
  test("level 12 is no forest, 27 decor, 23 buildings (the keep and the monument), 1 bridge, 15 walls and the veil", () => {
    expect(countsOf(Object.keys(boxesOf(12)))).toEqual([0, 27, 23, 1, 15, 1]); // wave 6: + 4 smoking district houses (47 before)
  });

  test("with the decor, camp and forest art out of production, level 12 is 23 buildings, 1 bridge, 15 walls and the veil, no forest and no decor (the smoking district houses are parked)", () => {
    expect(countsOf(Object.keys(unflaggedBoxesOf(12)))).toEqual([0, 0, 23, 1, 15, 1]); // wave 6: the 4 smoking houses host their smoke whatever their art (0 before)
  });

  // G7-15: the skirt patches, and the skirt pieces once decor art is in production; G8-04: + the 12 terrain tiles (142, 181, 230, 262, 262 before)
  test("with every decor, camp and forest art in production, the numbers of drawn entities at levels 1, 3, 6, 9 and 12", () => {
    // G8L-10c: 154, 193, 242, 274, 284 before the G8L-10/14 layout
    // G8L-18b, with G8L-11b's stands: 155, 195, 245, 278, 288 before
    // G8L-21: 133, 177, 237, 261, 270 before (its stalls, lanterns and monument)
    expect(AGREE_LEVELS.map((n) => Object.keys(flaggedBoxesOf(n)).length)).toEqual([
      // wave 6: + the district houses that smoke (133, 178, 238, 263, 277 before)
      // G8L-26: the final layout (134, 179, 240, 266, 281 before)
      44,
      66,
      118, // 2026-12-01: option A closes the corner again, + 1 wall (120 before); 9 and 12 trade the bridge piece for it;
      // 2026-12-03: 121 -> 118 and 165 -> 170 with the same lots as the unflagged count above
      142,
      169, // 2026-11-29 and 2026-12-27: the same causes as the unflagged count
    ]);
  });

  // G8L-10c: 67 decor before; the moved hall, range, windmill and high road reseed their skirt pieces, 3 more
  // G8L-18b, with G8L-11b's stands: 65 forest and 70 decor before (the edge redrawn by the lisiere rules round the moved plots)
  // G8L-21: 70 decor before, + its two stalls, four lanterns and the monument
  test("with every decor, camp and forest art in production, level 12 is no forest, 59 decor, 23 buildings, 1 bridge, 15 walls and the veil", () => {
    // 2026-12-03: 52 -> 60 decor and 18 -> 15 walls, the lots named above; 2026-12-27: 59, the rack
    expect(countsOf(Object.keys(flaggedBoxesOf(12)))).toEqual([0, 59, 23, 1, 15, 1]); // wave 6: + 4 smoking district houses (77 before); G8L-26: 81 -> 83
  });
});

// owner's phone audit 2026-11-30: the camera's whole view stays in the inner world, and the app's veil fills it
describe("drawnBoxes with the app's level: the veil is the inner world", () => {
  test.each([1, 3, 12])("at level %i the veil is innerWorld, whatever its pose", (n) => {
    expect(drawnBoxes(dayScene(n), "day", content, n)["ambiance:veil"]).toEqual(
      innerWorld(content, n),
    );
  });

  test("at level 1 the inner world is the terrain's middle rows, worked by hand from layout.json", () => {
    // rows 1 and 2: x -930 to 250 + 591, y -852 to 146 + 999
    expect(innerWorld(content, 1)).toEqual({ x: -930, y: -852, w: 1771, h: 1997 });
  });
});

describe("agreeQuery: the atelier link of one scene", () => {
  test("is the day, frozen, standard, fully painted village of the level", () => {
    expect(agreeQuery(6)).toBe("palier=6&ambiance=day&nu=1&fige=1&quality=standard&peint=tout");
  });

  test("the atelier composes the CLI's scene for every level", () => {
    for (const n of AGREE_LEVELS) {
      const params = Object.fromEntries(new URLSearchParams(agreeQuery(n)));
      const cli = villageInput(n, "day", null, "standard", 1);
      // the dev route shows no medals (agree compares boxes, and a medal is not one): the ceilings are the same
      expect(devSceneInput(params, { now: new Date(), dayOnly: false })).toEqual({
        ...cli,
        training: { ...cli.training, best: [], muscle: {} },
      });
    }
  });
});

describe("compareBoxes", () => {
  const b = (x: number, y = 0, w = 10, h = 10): Box => ({ x, y, w, h });

  test("1 px apart is agreement and 1.5 px is a disagreement", () => {
    expect(AGREE_TOLERANCE_PX).toBe(1);
    const png = { a: b(0), b: b(0), c: b(0, 0, 10, 10) };
    const app = { a: b(0), b: b(1), c: b(0, 1.5) };
    expect(compareBoxes(png, app)).toEqual({
      entities: 3,
      maxDeltaPx: 1.5,
      disagreements: [{ id: "c", png: b(0), app: b(0, 1.5), deltaPx: 1.5 }],
    });
  });

  test("the delta of an entity is the largest of x, y, w and h", () => {
    const r = compareBoxes({ a: b(0, 0, 10, 10) }, { a: { x: 0.5, y: -0.25, w: 12, h: 10.75 } });
    expect(r.maxDeltaPx).toBe(2);
    expect(r.disagreements).toEqual([
      { id: "a", png: b(0), app: { x: 0.5, y: -0.25, w: 12, h: 10.75 }, deltaPx: 2 },
    ]);
  });

  test("an id on one side only is a disagreement with a null delta, sorted by id", () => {
    const r = compareBoxes({ z: b(1), m: b(2) }, { a: b(3), m: b(2) });
    expect(r).toEqual({
      entities: 3,
      maxDeltaPx: 0,
      disagreements: [
        { id: "a", png: null, app: b(3), deltaPx: null },
        { id: "z", png: b(1), app: null, deltaPx: null },
      ],
    });
  });

  test("two empty lists agree on nothing, at 0", () => {
    expect(compareBoxes({}, {})).toEqual({ entities: 0, maxDeltaPx: 0, disagreements: [] });
  });
});

describe("runAgree", () => {
  const SKIPPED = "tools/render is not installed, run npm run render:setup";
  const png = (level: number) => `/tmp/agree-${level}.png`;
  const copy = (r: Record<string, Box>) => structuredClone(r);
  /** Fake deps whose atelier returns `tweak`'s edit of png's own boxes per level. */
  const deps = (tweak: (level: number, boxes: Record<string, Box>) => void = () => undefined) => {
    const calls = { draw: [] as number[], app: [] as [readonly number[], boolean][] };
    const fake: AgreeDeps = {
      draw: (level) => {
        calls.draw.push(level);
        return png(level);
      },
      appBoxes: (levels, keep) => {
        calls.app.push([levels, keep]);
        const scenes: Scenes = {};
        for (const n of levels) {
          const boxes = copy(appSideOf(n));
          tweak(n, boxes);
          scenes[String(n)] = { boxes, area: AREA };
        }
        return { code: 0, scenes };
      },
    };
    return { fake, calls };
  };
  /** An id whose shift by 1 and by 1.5 is exact in floating point. */
  const shiftable = (boxes: Record<string, Box>) => {
    const id = Object.keys(boxes).find((k) => {
      const x = boxes[k]?.x ?? 0;
      return x + 1 - x === 1 && x + 1.5 - x === 1.5;
    });
    if (id === undefined) throw new Error("no shiftable entity");
    return id;
  };
  const out = (r: { stdout: string }) => JSON.parse(r.stdout);

  test("agreeing scenes: ok, 0 px, five scenes in level order, one JSON line", () => {
    const { fake, calls } = deps();
    const r = runAgree(["--json"], fake);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout.endsWith("\n")).toBe(true);
    expect(r.stdout.trimEnd().includes("\n")).toBe(false);
    expect(out(r)).toEqual({
      ok: true,
      maxDeltaPx: 0,
      scenes: AGREE_LEVELS.map((level) => ({
        level,
        png: png(level),
        // the boxes compared: png's drawn hosts, parts and actors of the max hero's scene (50b1e1f2d); they move with
        // every lot (their history up to 2026-11-30 is in git log -S'entities: [58'), so they are read, not pinned
        entities: Object.keys(appSideOf(level)).length,
        maxDeltaPx: 0,
        disagreements: [],
        // the night door stops the app's own wave plans (missingLights), none missing; read for the same reason
        lights: missingLights(level).lights,
        missingLights: [],
      })),
    });
    expect(calls.draw).toEqual([...AGREE_LEVELS]);
    expect(calls.app).toEqual([[[...AGREE_LEVELS], false]]);
    expect(MAX).toBe(5);
  });

  test("an entity 1 px off is still agreement, reported as maxDeltaPx 1", () => {
    let id = "";
    const { fake } = deps((n, boxes) => {
      if (n !== 6) return;
      id = shiftable(boxes);
      const b = boxes[id];
      if (b) b.x += 1;
    });
    const r = runAgree(["--json"], fake);
    expect(r.code).toBe(0);
    expect(id).not.toBe("");
    expect(out(r).ok).toBe(true);
    expect(out(r).maxDeltaPx).toBe(1);
    expect(out(r).scenes[2]).toMatchObject({ level: 6, maxDeltaPx: 1, disagreements: [] });
  });

  test("an entity 1.5 px off fails its scene with exactly that disagreement", () => {
    let id = "";
    const { fake } = deps((n, boxes) => {
      if (n !== 6) return;
      id = shiftable(boxes);
      const b = boxes[id];
      if (b) b.x += 1.5;
    });
    const r = runAgree(["--json"], fake);
    const was = appSideOf(6)[id];
    expect(r.code).toBe(1);
    expect(out(r).ok).toBe(false);
    expect(out(r).maxDeltaPx).toBe(1.5);
    expect(out(r).scenes[2].disagreements).toEqual([
      { id, png: was, app: { ...was, x: (was?.x ?? 0) + 1.5 }, deltaPx: 1.5 },
    ]);
    expect(out(r).scenes[0].disagreements).toEqual([]);
  });

  test("a veil sized to the app's mount agrees: ok, 0 px, for the area each level reports", () => {
    const r = runAgree(["--json"], deps().fake);
    expect(r.code).toBe(0);
    expect(out(r).ok).toBe(true);
    expect(out(r).maxDeltaPx).toBe(0);
  });

  test("an app veil at its pose, not the mount's, disagrees on ambiance:veil only", () => {
    const { fake } = deps((n, boxes) => {
      const pose = boxesOf(n)["ambiance:veil"];
      if (pose) boxes["ambiance:veil"] = pose;
    });
    const r = runAgree(["--json"], fake);
    expect(r.code).toBe(1);
    const pose = boxesOf(1)["ambiance:veil"];
    const cover = appSideOf(1)["ambiance:veil"];
    expect(out(r).scenes[0].disagreements).toEqual([
      {
        id: "ambiance:veil",
        png: appSideOf(1)["ambiance:veil"],
        app: boxesOf(1)["ambiance:veil"],
        deltaPx: Math.max(
          Math.abs((pose?.x ?? 0) - (cover?.x ?? 0)),
          Math.abs((pose?.y ?? 0) - (cover?.y ?? 0)),
          Math.abs((pose?.w ?? 0) - (cover?.w ?? 0)),
          Math.abs((pose?.h ?? 0) - (cover?.h ?? 0)),
        ),
      },
    ]);
    for (const scene of out(r).scenes) {
      expect(scene.disagreements.map((d: { id: string }) => d.id)).toEqual(["ambiance:veil"]);
    }
  });

  test("an entity the atelier does not draw fails with a null app box", () => {
    let id = "";
    const { fake } = deps((n, boxes) => {
      if (n !== 3) return;
      id = Object.keys(boxes)[0] ?? "";
      delete boxes[id];
    });
    const r = runAgree(["--json"], fake);
    expect(r.code).toBe(1);
    expect(out(r).scenes[1]).toMatchObject({
      level: 3,
      entities: Object.keys(appSideOf(3)).length,
      maxDeltaPx: 0,
    });
    expect(out(r).scenes[1].disagreements).toEqual([
      { id, png: appSideOf(3)[id], app: null, deltaPx: null },
    ]);
  });

  test("no tools/render: skipped, exit 3, the atelier is never asked", () => {
    const { fake, calls } = deps();
    const r = runAgree(["--json"], { ...fake, draw: (level) => (level === 3 ? null : png(level)) });
    expect(r.code).toBe(3);
    expect(r.stdout).toBe(`${JSON.stringify({ ok: false, skipped: SKIPPED })}\n`);
    expect(calls.app).toEqual([]);
  });

  test("the atelier skipped is exit 3, failed is exit 1, with its reason", () => {
    const draw = (level: number) => png(level);
    const skipped = runAgree(["--json"], {
      draw,
      appBoxes: () => ({ code: 3, reason: "no Chromium at /x" }),
    });
    expect([skipped.code, skipped.stdout]).toEqual([
      3,
      `${JSON.stringify({ ok: false, skipped: "no Chromium at /x" })}\n`,
    ]);
    const failed = runAgree(["--json"], { draw, appBoxes: () => ({ code: 1, reason: "boom" }) });
    expect([failed.code, failed.stdout]).toEqual([
      1,
      `${JSON.stringify({ ok: false, error: "boom" })}\n`,
    ]);
  });

  test("an unknown flag is bad input, as every command says it", () => {
    const { fake, calls } = deps();
    const r = runAgree(["--bogus"], fake);
    expect(r).toEqual({
      code: 2,
      stdout: `${JSON.stringify({
        ok: false,
        errors: [{ path: "flag", expected: "--json | --keep", found: "--bogus" }],
      })}\n`,
      stderr: "",
    });
    expect(calls.draw).toEqual([]);
  });

  test("--keep reaches the atelier, its absence does not", () => {
    const kept = deps();
    runAgree(["--json", "--keep"], kept.fake);
    expect(kept.calls.app.map(([, keep]) => keep)).toEqual([true]);
    const dropped = deps();
    runAgree(["--json"], dropped.fake);
    expect(dropped.calls.app.map(([, keep]) => keep)).toEqual([false]);
  });

  test("the CLI dispatches agree to runAgree with its deps", () => {
    const { fake } = deps();
    expect(run(["agree", "--json"], { agree: fake })).toEqual(runAgree(["--json"], deps().fake));
    expect(run(["agree", "--nope"], { agree: fake }).code).toBe(2);
  });
});

describe("boxesIn: the bridge's boxes, level by level", () => {
  const ALL: Scenes = {
    "1": { boxes: { a: { x: 1, y: 2, w: 3, h: 4 } }, area: { w: 411.43, h: 914.29 } },
    "3": { boxes: { b: { x: 5, y: 6, w: 7, h: 8 } }, area: { w: 400, h: 800 } },
  };
  const fakeChromium = (opts: { failEvaluate?: boolean } = {}) => {
    const log = {
      connect: [] as string[],
      context: [] as unknown[],
      fixedTime: [] as Date[],
      goto: [] as string[],
      closed: 0,
    };
    let level = "";
    let sinceGoto = 0;
    const page = {
      clock: {
        setFixedTime: (t: Date) => {
          log.fixedTime.push(t);
          return Promise.resolve();
        },
      },
      goto: (url: string) => {
        log.goto.push(url);
        level = new URL(url).searchParams.get("palier") ?? "";
        sinceGoto = 0;
        return Promise.resolve();
      },
      waitForFunction: () => Promise.resolve(),
      evaluate: (expr: string) => {
        if (opts.failEvaluate) return Promise.reject(new Error("evaluate failed"));
        sinceGoto += 1;
        if (sinceGoto === 1) return Promise.resolve(undefined);
        // the boxes and the area in one evaluate; a page that does not ask for the area gets the boxes alone
        return Promise.resolve(expr.includes("state().area") ? ALL[level] : ALL[level]?.boxes);
      },
    };
    const browser = {
      newContext: (o: unknown) => {
        log.context.push(o);
        return Promise.resolve({ newPage: () => Promise.resolve(page) });
      },
      close: () => {
        log.closed += 1;
        return Promise.resolve();
      },
    };
    const chromium: Chromium = {
      connect: (ws) => {
        log.connect.push(ws);
        return Promise.resolve(browser as unknown as Browser);
      },
    };
    return { chromium, log };
  };

  test("loads each level's link in a 412x915 page at a fixed time and returns its boxes and area", async () => {
    const { chromium, log } = fakeChromium();
    const boxes = await boxesIn(chromium, { ws: "ws://127.0.0.1:9/x", port: 8123 }, [1, 3]);
    expect(boxes).toEqual(ALL);
    expect(log.connect).toEqual(["ws://127.0.0.1:9/x"]);
    expect(log.context).toEqual([{ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 }]);
    expect(log.fixedTime).toEqual([new Date("2026-11-04T15:00:00Z")]);
    expect(log.goto).toEqual([
      `http://127.0.0.1:8123/?${agreeQuery(1)}`,
      `http://127.0.0.1:8123/?${agreeQuery(3)}`,
    ]);
    expect(log.closed).toBe(1);
  });

  test("closes the browser when a page fails", async () => {
    const { chromium, log } = fakeChromium({ failEvaluate: true });
    await expect(boxesIn(chromium, { ws: "ws://x", port: 1 }, [1])).rejects.toThrow(
      "evaluate failed",
    );
    expect(log.closed).toBe(1);
  });

  test("boxesMain reads the kept atelier from its file and writes the boxes and areas", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agree-keep-"));
    const keepFile = path.join(dir, "keep.json");
    fs.writeFileSync(keepFile, JSON.stringify({ ws: "ws://127.0.0.1:9/y", port: 8124 }));
    const { chromium, log } = fakeChromium();
    const written: string[] = [];
    const code = await boxesMain(["1", "3"], { chromium, keepFile, write: (s) => written.push(s) });
    expect(code).toBe(0);
    expect(log.connect).toEqual(["ws://127.0.0.1:9/y"]);
    expect(log.goto[0]).toBe(`http://127.0.0.1:8124/?${agreeQuery(1)}`);
    expect(written.join("").trim()).toBe(JSON.stringify(ALL));
  });

  test("boxesMain with no keep file writes nothing and returns 1", async () => {
    const { chromium } = fakeChromium();
    const written: string[] = [];
    const code = await boxesMain(["1"], {
      chromium,
      keepFile: path.join(os.tmpdir(), "agree-no-such-keep.json"),
      write: (s) => written.push(s),
    });
    expect([code, written]).toEqual([1, []]);
  });
});

describe("atelierBoxes: build, keep, read, stop", () => {
  const BOXES: Scenes = {
    "1": { boxes: { a: { x: 1, y: 2, w: 3, h: 4 } }, area: { w: 411.43, h: 914.29 } },
  };
  const render = [
    "render",
    "--tier",
    "1",
    "--light",
    "day",
    "--keep",
    "--query",
    "palier=1&ambiance=day&nu=1&fige=1&quality=standard&peint=tout",
    "--file",
  ];
  const setup = (
    o: {
      spawn?: (n: number) => number | null;
      child?: { status: number | null; stdout: string };
      browser?: string | null;
    } = {},
  ) => {
    const spawned: (readonly string[])[] = [];
    const children: (readonly number[])[] = [];
    const deps = {
      browser: () => o.browser ?? null,
      spawn: (args: readonly string[]) => {
        spawned.push(args);
        return o.spawn ? o.spawn(spawned.length) : 0;
      },
      child: (levels: readonly number[]) => {
        children.push(levels);
        return o.child ?? { status: 0, stdout: JSON.stringify(BOXES) };
      },
    };
    return { deps, spawned, children };
  };
  const head = (args: readonly string[] | undefined) => args?.slice(0, render.length);

  test("no browser is code 3 and nothing is spawned", () => {
    const { deps, spawned, children } = setup({ browser: "no Chromium at /x" });
    expect(atelierBoxes([1, 3], false, deps)).toEqual({ code: 3, reason: "no Chromium at /x" });
    expect([spawned, children]).toEqual([[], []]);
  });

  test("renders the first level kept, reads every level, then stops the atelier", () => {
    const { deps, spawned, children } = setup();
    expect(atelierBoxes([1, 3], false, deps)).toEqual({ code: 0, scenes: BOXES });
    expect(spawned).toHaveLength(2);
    expect(head(spawned[0])).toEqual(render);
    expect(spawned[0]).toHaveLength(render.length + 1);
    expect(typeof spawned[0]?.[render.length]).toBe("string");
    expect(spawned[1]).toEqual(["stop"]);
    expect(children).toEqual([[1, 3]]);
  });

  test("with keep the atelier is left running", () => {
    const { deps, spawned } = setup();
    expect(atelierBoxes([1, 3], true, deps).code).toBe(0);
    expect(spawned).toHaveLength(1);
    expect(head(spawned[0])).toEqual(render);
  });

  test("a skipped render is code 3, a failed one code 1, both stop the atelier", () => {
    for (const [status, code] of [
      [3, 3],
      [1, 1],
      [null, 1],
    ] as const) {
      const { deps, spawned, children } = setup({ spawn: (n) => (n === 1 ? status : 0) });
      const r = atelierBoxes([1], false, deps);
      expect(r).toEqual({ code, reason: expect.any(String) });
      expect(spawned[1]).toEqual(["stop"]);
      expect(children).toEqual([]);
    }
  });

  test("a failing child is code 1 and the atelier is still stopped", () => {
    const { deps, spawned } = setup({ child: { status: 1, stdout: "" } });
    expect(atelierBoxes([1], false, deps)).toEqual({ code: 1, reason: expect.any(String) });
    expect(spawned[1]).toEqual(["stop"]);
  });
});

describe("bridge.boxes: the drawn entities' boxes from the DOM, in map dp", () => {
  type G = Record<string, unknown>;
  const g = globalThis as unknown as G;
  const KEYS = ["document", "getComputedStyle", "DOMMatrix", "CSS"];
  const saved: Record<string, PropertyDescriptor | undefined> = {};
  const rect = (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    width,
    height,
  });
  const el = (r: ReturnType<typeof rect>, children: number, bg = "rgba(0, 0, 0, 0)") => ({
    r,
    bg,
    getBoundingClientRect: () => r,
    children: Array.from({ length: children }),
    childElementCount: children,
    firstElementChild: children > 0 ? {} : null,
  });
  const install = (els: Record<string, ReturnType<typeof el> | undefined>) => {
    for (const k of KEYS) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    const find = (sel: string) => els[sel.replace(/^\[data-testid="(.*)"\]$/, "$1")] ?? null;
    Object.defineProperties(globalThis, {
      document: { value: { querySelector: find }, configurable: true, writable: true },
      CSS: { value: { escape: (s: string) => s }, configurable: true, writable: true },
      DOMMatrix: {
        value: class {
          a: number;
          constructor(s: string) {
            this.a = Number(/matrix\(([-\d.]+)/.exec(s)?.[1]);
          }
        },
        configurable: true,
        writable: true,
      },
      getComputedStyle: {
        value: (e: ReturnType<typeof el> | { transform: string }) =>
          "transform" in e ? e : { transform: "none", backgroundColor: e.bg },
        configurable: true,
        writable: true,
      },
    });
  };
  const scene = (ids: string[]) => {
    const layers = Object.fromEntries(
      [
        "world",
        "ground",
        "paintedForest",
        "ambiance",
        "objects",
        "air",
        "cloudShadows",
        "overlay",
      ].map((l) => [l, [] as unknown[]]),
    );
    layers.ground = ids.slice(0, 1).map((id) => ({ id, slot: [] }));
    layers.objects = ids.slice(1).map((id) => ({ id, slot: [] }));
    return { layers } as unknown as Scene;
  };

  afterEach(() => {
    uninstallBridge();
    for (const k of KEYS) {
      const d = saved[k];
      if (d) Object.defineProperty(globalThis, k, d);
      else delete g[k];
      delete saved[k];
    }
  });

  const bridge = (): BatiBridge => installBridge();

  test("throws before the map has drawn", () => {
    expect(() => bridge().boxes()).toThrow("the map has not drawn yet");
  });

  test("scales by the camera's zoom and skips hidden, empty and missing entities", () => {
    install({
      "village-camera": {
        ...el(rect(10, 20, 400, 800), 1),
        // the camera's own computed style carries the zoom
        transform: "matrix(0.5, 0, 0, 0.5, 0, 0)",
      } as unknown as ReturnType<typeof el>,
      "building:tower": el(rect(30, 50, 20, 10), 1),
      "ambiance:veil": el(rect(10, 20, 100, 50), 0, "rgba(0, 0, 0, 0.3)"),
      "decor:empty": el(rect(40, 40, 8, 8), 0),
      "decor:hidden": el(rect(0, 0, 0, 0), 1),
    });
    const b = bridge();
    bridgeDrew({
      scene: scene([
        "ambiance:veil",
        "building:tower",
        "decor:empty",
        "decor:hidden",
        "decor:missing",
      ]),
      quality: "standard",
      area: { w: 400, h: 800 },
    });
    expect(b.boxes()).toEqual({
      "ambiance:veil": { x: 0, y: 0, w: 200, h: 100 },
      "building:tower": { x: 40, y: 60, w: 40, h: 20 },
    });
  });
});

describe("bridge.state: the area the map measured", () => {
  afterEach(uninstallBridge);

  test("is the area bridgeDrew was given, with the scene and the quality", () => {
    const b = installBridge();
    const scene = dayScene(1);
    const area = { w: 411.43, h: 914.29 };
    bridgeDrew({ scene, quality: "standard", area });
    expect(b.state()).toEqual({ scene, wave: null, quality: "standard", area });
  });
});

describe("compareBoxes: a non-finite delta is a disagreement, never a maxDeltaPx", () => {
  const ok = { x: 0, y: 0, w: 10, h: 10 };
  test("a NaN box reads as a missing app box, and maxDeltaPx stays finite", () => {
    const bad = { ...ok, w: Number.NaN };
    const r = compareBoxes({ a: ok, b: ok }, { a: ok, b: bad });
    expect(r.maxDeltaPx).toBe(0);
    expect(r.disagreements).toEqual([{ id: "b", png: ok, app: bad, deltaPx: null }]);
  });
});
