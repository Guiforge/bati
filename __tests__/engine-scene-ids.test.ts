/** @jest-environment node */
import type { Cell } from "@/src/engine/core/grid";
import { entityId, parseEntityId } from "@/src/engine/scene/ids";
import { KINDS } from "@/src/engine/scene/kinds";

const kinds = Object.keys(KINDS) as (keyof typeof KINDS)[];

const EXAMPLES: readonly (readonly [
  string,
  (typeof kinds)[number],
  string,
  Cell | undefined,
  string | undefined,
])[] = [
  ["building:forge", "building", "forge", undefined, undefined],
  ["building:forge/sails", "building", "forge", undefined, "sails"],
  ["wall:castle_wall@18,10", "wall", "castle_wall", [18, 10], undefined],
  ["inhabitant:square@12,11", "inhabitant", "square", [12, 11], undefined],
  ["decor:oak@3,4", "decor", "oak", [3, 4], undefined],
  ["decor:oak@-9,-3", "decor", "oak", [-9, -3], undefined],
  ["prop:flame.hearth@0,0/glow2", "prop", "flame.hearth", [0, 0], "glow2"],
];

test.each(EXAMPLES)("%s formats and parses", (id, kind, configId, cell, part) => {
  expect(entityId(kind, configId, cell, part)).toBe(id);
  const expected: Record<string, unknown> = { kind, configId };
  if (cell) expected.cell = cell;
  if (part) expected.part = part;
  expect(parseEntityId(id)).toStrictEqual(expected);
});

test("a parsed id without cell or part has neither key", () => {
  expect(Object.keys(parseEntityId("building:forge") ?? {})).toEqual(["kind", "configId"]);
});

test("negative zero is written 0", () => {
  expect(entityId("decor", "oak", [-0, 3])).toBe("decor:oak@0,3");
});

test("round trip over every kind and a seeded set", () => {
  expect(kinds).toHaveLength(25);
  let s = 12345;
  const next = (n: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s % n;
  };
  const ids = ["a", "oak", "castle_wall", "flame.hearth", "x1.y_2.z"];
  const parts = [undefined, "sails", "A1_b"];
  let count = 0;
  for (const kind of kinds) {
    for (let i = 0; i < 20; i++) {
      const configId = ids[next(ids.length)] as string;
      const cell = next(2) ? ([next(41) - 20, next(41) - 20] as const) : undefined;
      const part = parts[next(parts.length)];
      const id = entityId(kind, configId, cell, part);
      const back = parseEntityId(id);
      expect(back?.kind).toBe(kind);
      expect(back?.configId).toBe(configId);
      expect(back?.cell).toEqual(cell);
      expect(back?.part).toBe(part);
      expect(entityId(back?.kind ?? "world", back?.configId ?? "", back?.cell, back?.part)).toBe(
        id,
      );
      count++;
    }
  }
  expect(count).toBe(kinds.length * 20);
});

test.each([
  "nope:forge",
  "building:",
  ":forge",
  "building",
  "building:Forge",
  "building:forge.",
  "building:forge@1.5,2",
  "building:forge@01,2",
  "building:forge@+1,2",
  "building:forge@1",
  "building:forge@-0,1",
  "building:forge/",
  "building:forge/a/b",
  "building:forge/1a",
  "building:forge x",
  " building:forge",
  "",
])("parseEntityId rejects %j", (id) => {
  expect(parseEntityId(id)).toBeNull();
});

test.each([
  ["unknown kind", () => entityId("nope" as never, "forge")],
  ["bad configId", () => entityId("building", "Forge")],
  ["empty configId", () => entityId("building", "")],
  ["non-integer cell", () => entityId("decor", "oak", [1.5, 2])],
  ["bad part", () => entityId("building", "forge", undefined, "1x")],
])("entityId throws on %s", (_n, fn) => {
  expect(fn).toThrow(/^bad entity id part: /);
});

test("entityId throws on a part holding a slash", () => {
  expect(() => entityId("decor", "oak", [1, 2], "a/b")).toThrow(/^bad entity id part: /);
});

test.each([
  ["a slash in configId", () => entityId("building", "forge/sails")],
  ["an at sign in configId", () => entityId("decor", "oak@1,2")],
])("entityId throws on %s", (_n, fn) => {
  expect(fn).toThrow(/^bad entity id part: /);
});
