/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from "node:fs";
import { checkActor } from "@/tools/engine/actors-check";
import { validateContent } from "@/tools/engine/validate";

const DIR = "content/village/actors";
const read = (id: string) => JSON.parse(readFileSync(`${DIR}/${id}.json`, "utf8"));
const errorsOf = (data: unknown) => validateContent("actor", data);
const pathsOf = (data: unknown) => errorsOf(data).map((e) => e.path);
const I = "assets/images/village/iso";
const sheet = (day: string, production = true) => ({
  day,
  night: day,
  frames: 1,
  fps: 8,
  anchor: [384, 704],
  production,
});
const sheets = {
  walk: sheet(`${I}/pieces/villageois_a_face.webp`),
  walkBack: sheet(`${I}/blockout/pieces/villageois_a_dos.webp`, false),
  idle: sheet(`${I}/pieces/villageois_a_face.webp`),
};
const good = {
  id: "smith",
  system: "trade",
  home: "building:forge",
  places: ["building:forge", "place:square"],
  styles: ["brisk", "stroller"],
  sheets,
  gesture: "hammer",
  practice: "strength",
  lines: "villagers.smith",
  looks: [],
};
const ANCHORS: Record<string, number[]> = { farmer: [384, 736], herbalist: [384, 729] };
const face = (id: string) => ({
  ...sheet(`${I}/pieces/villageois_${id}_face.webp`),
  anchor: ANCHORS[id] ?? [384, 704],
});
// the strip's cell is trimmed to its figure, so each has its own ground point
const STRIP_ANCHORS: Record<string, [number, number]> = {
  champion: [64, 159],
  farmer: [64, 177],
  herbalist: [64, 179],
  minstrel: [64, 165],
  sage: [69, 177],
  smith: [64, 165],
  watcher: [64, 165],
};
const strip = (id: string) => ({
  ...sheet(`${I}/marche/${id}.webp`),
  frames: 17,
  anchor: STRIP_ANCHORS[id],
  scale: 1.5,
});
const IDS = ["champion", "farmer", "herbalist", "minstrel", "sage", "smith", "watcher"];
// G8L-19b, G8L-27: nine painted figures stand as silent extras (`lines: null`), actor files of their own
const EXTRAS = [
  "acolyte",
  "apprentice",
  "gleaner",
  "guard",
  "mason",
  "miller",
  "pilgrim",
  "porter",
  "squire",
];
const REAL = {
  smith: [
    "building:forge",
    ["building:forge", "building:armory"],
    ["brisk", "stroller"],
    "hammer",
    "strength",
  ],
  farmer: [
    "building:farm",
    ["building:farm", "building:windmill", "building:well"],
    ["stroller", "chatty"],
    "dig",
    "ride",
  ],
  herbalist: [
    "building:druid_grove",
    ["building:druid_grove", "place:forestEdge"],
    ["stroller", "chatty"],
    "pick",
    "yoga",
  ],
  watcher: [
    "building:watchtower",
    ["building:watchtower", "place:gate"],
    ["brisk", "quick"],
    "watch",
    "run",
  ],
  sage: [
    "building:observatory",
    ["building:observatory", "place:square"],
    ["stroller", "chatty"],
    "nod",
    null,
  ],
  minstrel: [
    "building:campfire",
    ["place:square", "place:fire"],
    ["stroller", "chatty"],
    "dance",
    null,
  ],
  champion: [
    "building:champion_arena",
    ["building:champion_arena", "building:heroes_hall"],
    ["quick", "quick"],
    "jump",
    "calisthenics",
  ],
} as const;

describe("actor schema", () => {
  test("the real actor files are exactly the seven cast ids and the nine extras", () => {
    const ids = readdirSync(DIR)
      .filter((f) => f.endsWith(".json") && f !== "styles.json")
      .map((f) => f.replace(".json", ""))
      .sort();
    expect(ids).toEqual([...IDS, ...EXTRAS].sort());
    for (const id of EXTRAS) expect([id, read(id).lines]).toEqual([id, null]);
  });

  test("every real actor is valid with its legacy values", () => {
    for (const [id, [home, places, styles, gesture, practice]] of Object.entries(REAL)) {
      const a = read(id);
      expect(errorsOf(a)).toEqual([]);
      expect(a).toEqual({
        id,
        system: "trade",
        home,
        places,
        styles,
        sheets: {
          // GAIT: one strip holds the drawn walk, front and back (the painted face stood in for both before)
          walk: strip(id),
          walkBack: strip(id),
          idle: face(id),
        },
        gesture,
        practice,
        lines: `villagers.${id}`,
        looks: [],
      });
    }
  });

  test("a walk is one still painting or the 17 cells of a drawn walk", () => {
    const smith = read("smith");
    const walk = { ...smith.sheets.walk, frames: 8 };
    expect(errorsOf(smith)).toEqual([]);
    expect(errorsOf({ ...smith, sheets: { ...smith.sheets, walk } })).toHaveLength(1);
  });

  test("the smith lives at the forge and the farmer at the farm", () => {
    expect(read("smith").home).toBe("building:forge");
    expect(read("farmer").home).toBe("building:farm");
  });

  test("each practice is used by at most one real actor", () => {
    const used = IDS.map((id) => read(id).practice).filter((p) => p !== null);
    expect(new Set(used).size).toBe(used.length);
  });

  test("a well-formed small actor has no error", () => {
    expect(errorsOf(good)).toEqual([]);
    expect(
      errorsOf({
        ...good,
        practice: null,
        looks: [
          { from: { villageLevel: 3 }, sheets },
          { from: { villageLevel: 12 }, sheets },
        ],
      }),
    ).toEqual([]);
  });

  test("an unknown key is reported at actor", () => {
    expect(pathsOf({ ...good, extra: 1 })).toEqual(["actor"]);
  });

  test("a ref without a building or place prefix is reported at actor.home", () => {
    expect(pathsOf({ ...good, home: "forge" })).toEqual(["actor.home"]);
  });

  test("a bad place ref is reported at actor.places.1", () => {
    expect(pathsOf({ ...good, places: ["building:forge", "square"] })).toEqual(["actor.places.1"]);
  });

  test("a place: home is reported at actor.home", () => {
    expect(pathsOf({ ...good, home: "place:square" })).toEqual(["actor.home"]);
  });

  test("a home that is not among the places is fine, the minstrel's campfire is not a walk target", () => {
    expect(errorsOf({ ...good, home: "building:armory" })).toEqual([]);
  });

  test("fewer than two places is reported at actor.places", () => {
    expect(pathsOf({ ...good, places: ["building:forge"] })).toEqual(["actor.places"]);
  });

  // G8L-27: an extra (lines: null) stands at one post; a villager still needs two places
  test("an extra with one place and no line has no schema error, a villager with one place has one", () => {
    expect(errorsOf({ ...good, lines: null, places: ["building:forge"] })).toEqual([]);
    expect(pathsOf({ ...good, places: ["building:forge"] })).toEqual(["actor.places"]);
  });

  test("checkActor: an extra needs a painted day and night sprite, never a locale line", () => {
    const guard = read("guard");
    expect(guard.lines).toBeNull();
    expect(checkActor(`${DIR}/guard.json`, guard)).toEqual([]);
    const blind = {
      ...guard,
      sheets: {
        ...guard.sheets,
        idle: { ...guard.sheets.idle, day: null, night: null, production: false },
      },
    };
    expect(checkActor(`${DIR}/guard.json`, blind).map((e) => e.path)).toEqual([
      "actor.sheets.idle",
    ]);
    // a villager is still held to its own lines in every locale
    expect(
      checkActor(`${DIR}/guard.json`, { ...guard, lines: "villagers.watcher" }).map((e) => e.path),
    ).toEqual(["actor.lines"]);
  });

  test("checkActor: a place that is no walk target is still refused, for an extra too", () => {
    const guard = read("guard");
    expect(
      checkActor(`${DIR}/guard.json`, { ...guard, places: ["building:castle_wall"] }).map(
        (e) => e.path,
      ),
    ).toEqual(["actor.places.0"]);
  });

  test("a place listed twice is reported at actor.places", () => {
    expect(pathsOf({ ...good, places: ["building:forge", "building:forge"] })).toEqual([
      "actor.places",
    ]);
  });

  test("a gesture outside the list is reported at actor.gesture", () => {
    expect(pathsOf({ ...good, gesture: "sing" })).toEqual(["actor.gesture"]);
  });

  test("a practice outside the five is reported at actor.practice", () => {
    expect(pathsOf({ ...good, practice: "swim" })).toEqual(["actor.practice"]);
  });

  test("styles of length 1 is reported at actor.styles", () => {
    expect(pathsOf({ ...good, styles: ["brisk"] })).toEqual(["actor.styles"]);
  });

  test("a system other than trade is reported at actor.system", () => {
    expect(pathsOf({ ...good, system: "farm" })).toEqual(["actor.system"]);
  });

  test("an empty sheet path is reported at actor.sheets.idle.day", () => {
    expect(pathsOf({ ...good, sheets: { ...sheets, idle: { ...sheets.idle, day: "" } } })).toEqual([
      "actor.sheets.idle.day",
    ]);
  });

  const withIdle = (patch: object) => ({
    ...good,
    sheets: { ...sheets, idle: { ...sheets.idle, ...patch } },
  });

  test("a sheet path with .. or off the iso and content/village roots is reported at its day", () => {
    expect(pathsOf(withIdle({ day: `${I}/../x.webp` }))).toEqual(["actor.sheets.idle.day"]);
    expect(pathsOf(withIdle({ day: "elsewhere/x.webp" }))).toEqual(["actor.sheets.idle.day"]);
    expect(
      errorsOf(
        withIdle({
          day: "content/village/life/blockout/a.webp",
          night: "content/village/life/blockout/a.webp",
          production: false,
        }),
      ),
    ).toEqual([]);
  });

  test("production true under blockout is reported at actor.sheets.idle.production", () => {
    const d = `${I}/blockout/pieces/a.webp`;
    const e = errorsOf(withIdle({ day: d, night: d, production: true }));
    expect(e).toEqual([
      expect.objectContaining({
        path: "actor.sheets.idle.production",
        expected: "false under blockout",
      }),
    ]);
  });

  test("a day null without night null is reported, and null images with production true too", () => {
    expect(pathsOf(withIdle({ day: null }))).toHaveLength(1);
    expect(pathsOf(withIdle({ night: null }))).toHaveLength(1);
    expect(pathsOf(withIdle({ day: null, night: null }))).toEqual(["actor.sheets.idle.production"]);
    expect(errorsOf(withIdle({ day: null, night: null, production: false }))).toEqual([]);
  });

  test("zero frames, a non-positive fps and a bad anchor are reported at their field", () => {
    expect(pathsOf(withIdle({ frames: 0 }))).toEqual(["actor.sheets.idle.frames"]);
    expect(pathsOf(withIdle({ fps: 0 }))).toEqual(["actor.sheets.idle.fps"]);
    expect(pathsOf(withIdle({ anchor: [1] }))).toEqual(["actor.sheets.idle.anchor"]);
    expect(pathsOf(withIdle({ extra: 1 }))).toEqual(["actor.sheets.idle"]);
  });

  test("a bad id is reported at actor.id", () => {
    expect(pathsOf({ ...good, id: "Smith" })).toEqual(["actor.id"]);
  });

  test("a look at village level 0 or 13 is reported at its level", () => {
    const at = (villageLevel: number) => [{ from: { villageLevel }, sheets }];
    expect(pathsOf({ ...good, looks: at(0) })).toEqual(["actor.looks.0.from.villageLevel"]);
    expect(pathsOf({ ...good, looks: at(13) })).toEqual(["actor.looks.0.from.villageLevel"]);
  });

  test("looks whose levels do not strictly increase are reported at actor.looks", () => {
    const l = (villageLevel: number) => ({ from: { villageLevel }, sheets });
    expect(pathsOf({ ...good, looks: [l(4), l(4)] })).toEqual(["actor.looks"]);
    expect(pathsOf({ ...good, looks: [l(5), l(2)] })).toEqual(["actor.looks"]);
  });
});
