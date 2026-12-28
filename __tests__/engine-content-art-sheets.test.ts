/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as node from "@/content/village/generated/index.node";
import {
  buildings,
  checkSheet,
  groundArt,
  type SheetArt,
  sheetArt,
  squareArt,
} from "@/tools/engine/generate";

const GEN = join(__dirname, "../content/village/generated");
const I = "assets/images/village/iso";
const sh = {
  actorSheets: node.actorSheetsConfig(),
  animalSheets: node.animalSheetsConfig(),
  effectSheets: node.effectSheetsConfig(),
} as unknown as SheetArt;
const SHEETS = sheetArt();
const read = (f: string) => readFileSync(join(GEN, f), "utf8");
// Evaluates one `const <name> = {...} as const;` of a generated app or dev index.
function exported(text: string, name: string): unknown {
  const start = text.indexOf(`\nconst ${name} =`) + 1;
  const next = text.slice(start + 1).search(/\n(?:export )?const /);
  const body = text
    .slice(start, next < 0 ? undefined : start + 1 + next)
    .replace(`const ${name} =`, "return")
    .replace(/as const;\s*$/, "");
  return new Function("require", body)((p: string) => p);
}
const at = (v: unknown, path: string): unknown =>
  path.split(".").reduce((o, k) => (o as Record<string, unknown> | undefined)?.[k], v);

const img = (key: string, w: number, h: number) => ({ key, w, h });
const strip = (n: number, fw: number, fh: number, anchor: [number, number], file: string) => ({
  anchor,
  columns: n,
  rows: 1,
  frames: n,
  frame: [fw, fh],
  fps: 8,
  day: img(`${I}/creatures/${file}.webp`, n * fw, fh),
  night: img(`${I}/creatures/${file}.nuit.webp`, n * fw, fh),
  // the mouse has no provenance entry yet, so the app leaves it out
  production: file !== "mouse_bande",
});
const face = (id: string, anchor: [number, number], back: boolean) => {
  const key = `${I}/${back ? "blockout/" : ""}pieces/villageois_${id}_${back ? "dos" : "face"}.webp`;
  return {
    anchor,
    columns: 1,
    rows: 1,
    frames: 1,
    frame: [768, 768],
    fps: 8,
    day: img(key, 768, 768),
    night: img(key, 768, 768),
    production: !back,
  };
};
// G6-34: the nine rest poses of placements/inhabitants.json, one painting for every trade, anchored by their sidecars
// scale: the villager canvas pxScale 2 over the Blender export's pxScale of the pose, snapped to 1/16
const REST: [string, string, [number, number], number][] = [
  ["asleep", "dort", [384, 562.998], 7 / 16], // 2 / 4.816
  ["barrel_seat", "assis_tonneau", [384, 626.002], 7 / 16], // 2 / 4.857
  ["basket", "porte_panier", [382.999, 670.998], 6 / 16], // 2 / 5.125
  ["draws_water", "puise", [496, 445], 8 / 16], // 2 / 3.768
  ["looks_far", "regarde_loin", [314.002, 534.999], 7 / 16], // 2 / 4.412
  ["reads", "lit", [384, 669.999], 6 / 16], // 2 / 5.548
  ["stacks_crates", "range_caisses", [540.001, 577.999], 5 / 16], // 2 / 6.173
  ["sweeps", "balaie", [287.001, 575.001], 7 / 16], // 2 / 4.676
  ["talking", "discutent", [384, 647.998], 6 / 16], // 2 / 4.926
  // the fun lot's gags (gags/gag_*, painted without a blockout): 7388ecb05 bakes them at pose scale 0.75 (10/16 before)
  ["pushups", "gags/gag_pompes", [384, 600], 12 / 16],
  ["juggles", "gags/gag_jongleur", [384, 640], 12 / 16],
  ["dog_thief", "gags/gag_chien_saucisses", [384, 600], 12 / 16],
  ["fishes", "gags/gag_pecheur", [470, 620], 12 / 16],
  ["drunk", "gags/gag_ivrogne", [384, 600], 12 / 16],
  ["donkey", "gags/gag_ane_tetu", [384, 600], 12 / 16],
];
const rest = Object.fromEntries(
  REST.map(([pose, file, anchor, scale]) => {
    const key = file.includes("/") ? `${I}/${file}.webp` : `${I}/repos/repos_${file}.webp`;
    return [
      pose,
      {
        anchor,
        columns: 1,
        rows: 1,
        frames: 1,
        frame: [768, 768],
        fps: 8,
        day: img(key, 768, 768),
        night: img(key, 768, 768),
        production: true,
        scale,
      },
    ];
  }),
);
const POSES = REST.map(([pose]) => pose);
// GAIT: the walk is a painted strip of 17 cells, front and back, at 8 px per dp (the painted face stood in for both before)
const marche = (id: string, [w, h]: [number, number], anchor: [number, number]) => {
  const day = img(`${I}/marche/${id}.webp`, 17 * w, h);
  return {
    anchor,
    columns: 17,
    rows: 1,
    frames: 17,
    frame: [w, h],
    fps: 8,
    day,
    night: day,
    production: true,
    scale: 1.5,
  };
};
const actor = (id: string, anchor: [number, number], walk: ReturnType<typeof marche>) => ({
  ...rest,
  idle: face(id, anchor, false),
  walk,
  walkBack: walk,
});
const BURST = "content/village/effects/blockout/reveal_burst.webp";
const layer = (w: number, h: number) => ({ key: "k", w, h });
const s = (day: ReturnType<typeof layer> | null, night = day, columns = 1, rows = 1) => ({
  anchor: [0, 0] as [number, number],
  columns,
  rows,
  day,
  night,
});

describe("checkSheet", () => {
  test("a sheet that splits returns its frame size", () => {
    expect(checkSheet("p", s(layer(426, 106), layer(426, 106), 3))).toEqual([142, 106]);
    expect(checkSheet("p", s(layer(512, 432), layer(512, 432), 4, 2))).toEqual([128, 216]);
  });

  test("null images return null and check nothing", () => {
    expect(checkSheet("p", { ...s(null), anchor: [-5, 900] })).toBeNull();
  });

  test("a night of another size throws night first then day", () => {
    expect(() => checkSheet("actors.smith.sheets.walk", s(layer(10, 5), layer(12, 5)))).toThrow(
      "actors.smith.sheets.walk: night 12x5 differs from day 10x5",
    );
  });

  test("a size that does not divide throws the split", () => {
    expect(() => checkSheet("life.cat.sheet", s(layer(470, 128), layer(470, 128), 3))).toThrow(
      "life.cat.sheet: 470x128 does not split into 3x1",
    );
    expect(() => checkSheet("effects.b", s(layer(512, 431), layer(512, 431), 4, 2))).toThrow(
      "effects.b: 512x431 does not split into 4x2",
    );
  });

  test("an anchor outside one frame throws checkAnchor's message", () => {
    expect(() =>
      checkSheet("life.cat.sheet", { ...s(layer(471, 128), layer(471, 128), 3), anchor: [158, 1] }),
    ).toThrow("life.cat.sheet.anchor: expected inside 157x128, found [158,1]");
  });
});

// The painted effect sheets: smoke, flame and the rig parts (G8L-19c, G8L-25, G8L-25b)
const FX_SHEETS = [
  // f07ce6ad6: cloths in the wind; e7d2cbf89: the great flame and the fountain's jets
  "fx.cloth.archery",
  "fx.cloth.keep",
  "fx.cloth.tent",
  "fx.flame",
  "fx.flame.great",
  "fx.fountain.jets",
  "fx.rig.champion.body",
  "fx.rig.champion.legs",
  "fx.rig.champion.tool",
  "fx.rig.cook.body",
  "fx.rig.cook.legs",
  "fx.rig.cook.tool",
  "fx.rig.mower.body",
  "fx.rig.mower.legs",
  "fx.rig.mower.tool",
  "fx.rig.poker.body",
  "fx.rig.poker.legs",
  "fx.rig.poker.tool",
  "fx.rig.sage.body",
  "fx.rig.sage.head",
  "fx.rig.sage.legs",
  "fx.rig.sage.tool",
  "fx.rig.smith.body",
  "fx.rig.smith.legs",
  "fx.rig.smith.tool",
  "fx.rig.soldier.body",
  "fx.rig.soldier.legs",
  "fx.rig.soldier.target",
  "fx.rig.soldier.tool",
  "fx.rig.well.body",
  "fx.rig.well.legs",
  "fx.rig.well.tool",
  "fx.rig.wrestlers.body",
  "fx.rig.wrestlers.legs",
  "fx.smoke.forge",
  "fx.smoke.wood",
  "fx.torch.basket",
  "fx.torch.rag",
  "fx.torch.tripod",
];

describe("sheets in the node index", () => {
  test("the keys are the actor, life file and sheet preset ids", () => {
    // G8L-19b, G8L-27: and the nine painted extras
    expect(Object.keys(sh.actorSheets)).toEqual([
      "acolyte",
      "apprentice",
      "champion",
      "farmer",
      "gleaner",
      "guard",
      "herbalist",
      "mason",
      "miller",
      "minstrel",
      "pilgrim",
      "porter",
      "sage",
      "smith",
      "squire",
      "watcher",
    ]);
    // G8L-19 round 2: the hall's cat and the barn's hens
    expect(Object.keys(sh.animalSheets)).toEqual([
      "birds",
      "cat",
      "cat_hall",
      "dragon",
      "fireflies",
      "flock", // 0726a34d1: a passing flock on bird days
      "guardian_bear_adult",
      "guardian_bear_adult_early",
      "guardian_bear_legendary",
      "guardian_bear_legendary_early",
      "guardian_bear_venerable",
      "guardian_bear_venerable_early",
      "guardian_bear_young",
      "guardian_bear_young_early",
      "guardian_boar_adult",
      "guardian_boar_adult_early",
      "guardian_boar_legendary",
      "guardian_boar_legendary_early",
      "guardian_boar_venerable",
      "guardian_boar_venerable_early",
      "guardian_boar_young",
      "guardian_boar_young_early",
      "guardian_ermine_adult",
      "guardian_ermine_adult_ground",
      "guardian_ermine_legendary",
      "guardian_ermine_legendary_ground",
      "guardian_ermine_venerable",
      "guardian_ermine_venerable_ground",
      "guardian_ermine_young",
      "guardian_ermine_young_ground",
      "guardian_eyes",
      "guardian_horse_adult",
      "guardian_horse_adult_early",
      "guardian_horse_legendary",
      "guardian_horse_legendary_early",
      "guardian_horse_venerable",
      "guardian_horse_venerable_early",
      "guardian_horse_young",
      "guardian_horse_young_early",
      "guardian_salmon_adult",
      "guardian_salmon_adult_early",
      "guardian_salmon_legendary",
      "guardian_salmon_legendary_early",
      "guardian_salmon_venerable",
      "guardian_salmon_venerable_early",
      "guardian_salmon_young",
      "guardian_salmon_young_early",
      "guardian_stag_adult",
      "guardian_stag_adult_early",
      "guardian_stag_legendary",
      "guardian_stag_legendary_early",
      "guardian_stag_venerable",
      "guardian_stag_venerable_early",
      "guardian_stag_young",
      "guardian_stag_young_early",
      "hen",
      "hen_barn",
      "mice",
    ]);
    // G8L-19c, G8L-25, G8L-25b: and the painted effect sheets
    expect(Object.keys(sh.effectSheets)).toEqual(["burst.reveal", ...FX_SHEETS]);
  });

  test("an actor holds idle, walk, walkBack and the nine rest poses with the sidecar anchors", () => {
    expect(sh.actorSheets.smith).toEqual(
      actor("smith", [384, 704], marche("smith", [172, 195], [64, 165])),
    );
    expect(sh.actorSheets.farmer).toEqual(
      actor("farmer", [384, 736], marche("farmer", [172, 207], [64, 177])),
    );
    expect(sh.actorSheets.herbalist?.idle.anchor).toEqual([384, 729]);
    expect(sh.actorSheets.herbalist?.walk.anchor).toEqual([64, 179]);
  });

  test("the painted animals are three-frame strips anchored at their feet", () => {
    expect(sh.animalSheets.cat).toEqual(strip(3, 157, 128, [78.5, 128], "cat_bande"));
    expect(sh.animalSheets.birds).toEqual(strip(3, 142, 106, [71, 106], "bird_bande"));
    expect(sh.animalSheets.mice).toEqual(strip(3, 155, 109, [77.5, 109], "mouse_bande"));
  });

  test("a guardian is one strip on one feet anchor, stored at 9 px per dp and drawn at scale 4/3", () => {
    // c59e5ee39: the bear's rear and sniff in-betweens make a 14-frame strip at 6 fps; 79d49519c stores the guardian
    // sheets at 9 px per dp (frames and anchors by 3/4) and gives the sheet `scale` 4/3 so its map size is unchanged
    expect(sh.animalSheets.guardian_bear_adult).toEqual({
      ...strip(14, 372, 537, [165.975, 494.475], "guardian_bear_adult"),
      fps: 6,
      scale: 4 / 3,
    });
    // the ermine's wall and ground entries share one sheet
    expect(sh.animalSheets.guardian_ermine_adult_ground).toEqual(
      sh.animalSheets.guardian_ermine_adult,
    );
  });

  test("the hens (hidden until painted), the dragon and fireflies have no image", () => {
    expect(sh.animalSheets.hen).toEqual({
      anchor: [59, 84],
      columns: 3,
      rows: 1,
      frames: 3,
      frame: null,
      fps: 8,
      day: null,
      night: null,
      production: false,
    });
    expect(sh.animalSheets.dragon).toEqual({
      anchor: [0, 0],
      columns: 3,
      rows: 1,
      frames: 3,
      frame: null,
      fps: 8,
      day: null,
      night: null,
      production: false,
    });
    expect(sh.animalSheets.fireflies?.frames).toBe(2);
  });

  test("burst.reveal is a 4x2 blockout sheet of 128x216 frames", () => {
    expect(sh.effectSheets["burst.reveal"]).toEqual({
      anchor: [64, 108],
      columns: 4,
      rows: 2,
      frames: 8,
      frame: [128, 216],
      fps: 12,
      day: img(BURST, 512, 432),
      night: img(BURST, 512, 432),
      production: false,
    });
  });

  test("sheetArt() returns what the node index exports", () => {
    expect(SHEETS).toEqual({
      actorSheets: sh.actorSheets,
      animalSheets: sh.animalSheets,
      effectSheets: sh.effectSheets,
    });
  });
});

describe("sheets in the app and dev indexes", () => {
  const app = read("index.app.ts");
  const dev = read("index.dev.ts");
  const R = "../../../";
  const ship = (anchor: number[], src: string, w: number, h: number, extra: object) => ({
    anchor,
    ...extra,
    day: { h, src, w },
    night: { h, src, w },
  });

  // GAIT: walkBack is the painted walk, production, so the app keeps it
  test("app keeps production sheets only: walkBack painted, the animals with a provenance and an image, the painted effects", () => {
    expect(Object.keys(at(exported(app, "actorSheets"), "smith") as object)).toEqual(
      [...POSES, "idle", "walk", "walkBack"].sort(),
    );
    expect(Object.keys(exported(app, "animalSheets") as object).sort()).toEqual(
      Object.keys(sh.animalSheets)
        .filter((k) => !["mice", "dragon", "fireflies", "hen", "hen_barn"].includes(k))
        .sort(),
    );
    // G8L-19c, G8L-25, G8L-25b: the painted smoke and flame sheets and the rig parts are production art
    expect(Object.keys(exported(app, "effectSheets") as object).sort()).toEqual(FX_SHEETS);
    expect(app).not.toContain("blockout/");
  });

  test("an app sheet is {anchor, columns, rows, frames, frame, fps, day, night} with require paths", () => {
    const idle = at(exported(app, "actorSheets"), "smith.idle");
    expect(idle).toEqual(
      ship([384, 704], `${R}${I}/pieces/villageois_smith_face.webp`, 768, 768, {
        columns: 1,
        rows: 1,
        frames: 1,
        frame: [768, 768],
        fps: 8,
      }),
    );
    expect(Object.keys(idle as object)).toEqual([
      "anchor",
      "columns",
      "day",
      "fps",
      "frame",
      "frames",
      "night",
      "rows",
    ]);
  });

  test("dev keeps every sheet, a null day stays null", () => {
    expect(Object.keys(at(exported(dev, "actorSheets"), "smith") as object)).toEqual(
      [...POSES, "idle", "walk", "walkBack"].sort(),
    );
    expect(at(exported(dev, "animalSheets"), "hen.day")).toBeNull();
    expect(at(exported(dev, "animalSheets"), "cat.day.src")).toBe(
      `${R}${I}/creatures/cat_bande.webp`,
    );
    expect(at(exported(dev, "animalSheets"), "dragon.day")).toBeNull();
    const effects = exported(dev, "effectSheets") as Record<string, unknown>;
    expect(at(effects["burst.reveal"], "night.src")).toBe("../effects/blockout/reveal_burst.webp");
  });
});

describe("memoised readers", () => {
  test("buildings(), groundArt(), squareArt() and sheetArt() return the same object on a second call", () => {
    expect(buildings()).toBe(buildings());
    expect(groundArt()).toBe(groundArt());
    expect(squareArt()).toBe(squareArt());
    expect(sheetArt()).toBe(sheetArt());
  });
});
