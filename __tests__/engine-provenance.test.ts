/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { mergeProvenance, ownerOf, provenanceText, readFolders } from "@/tools/engine/provenance";

const ROOT = join(__dirname, "..");
const ISO = "assets/images/village/iso/";
const BLD = "assets/images/village/buildings/";
const codes = readdirSync(join(ROOT, "content/village/buildings"));
const ledgerText = readFileSync(join(ROOT, "scripts/provenance.json"), "utf8");
const ledger = JSON.parse(ledgerText) as Record<string, unknown>;

describe("ownerOf", () => {
  const c = ["forge", "well", "well_x"];
  test("an iso folder image belongs to its code", () => {
    expect(ownerOf(`${ISO}forge/grand.jour.webp`, c)).toBe("forge");
  });
  test("a building folder image belongs to its code", () => {
    expect(ownerOf("content/village/buildings/forge/rough.jour.webp", c)).toBe("forge");
  });
  test("a nested building folder image belongs to its code", () => {
    expect(ownerOf("content/village/buildings/forge/elements/gag_1.jour.webp", c)).toBe("forge");
  });
  test("buildings/<code>.webp belongs to its code", () => {
    expect(ownerOf(`${BLD}forge.webp`, c)).toBe("forge");
  });
  test("buildings/<code>_grand.webp belongs to its code", () => {
    expect(ownerOf(`${BLD}forge_grand.webp`, c)).toBe("forge");
  });
  test("any buildings/<code>_<suffix>.webp belongs to its code", () => {
    expect(ownerOf(`${BLD}forge_solid.webp`, c)).toBe("forge");
  });
  test("accessoires and avatar belong to nobody", () => {
    expect(ownerOf(`${ISO}accessoires/torch.webp`, c)).toBeNull();
    expect(ownerOf("assets/images/village/avatar/hero.webp", c)).toBeNull();
  });
  test("the longest code wins", () => {
    expect(ownerOf(`${BLD}well_x_grand.webp`, c)).toBe("well_x");
    expect(ownerOf(`${BLD}well_grand.webp`, c)).toBe("well");
    expect(ownerOf(`${ISO}well_x/a.webp`, c)).toBe("well_x");
  });
});

describe("mergeProvenance", () => {
  const k = `${ISO}forge/a.webp`;
  const other = "scripts/other";
  test("a folder key overwrites the ledger", () => {
    const out = mergeProvenance({ [k]: { how: "old" } }, { forge: { [k]: { how: "new" } } });
    expect(out).toEqual({ [k]: { how: "new" } });
  });
  test("an unrelated key is kept as is", () => {
    const v = { how: "x", n: [1, 2] };
    expect(mergeProvenance({ [other]: v }, { forge: { [k]: {} } })[other]).toEqual(v);
  });
  test("a new folder key is added and keys are sorted", () => {
    const out = mergeProvenance({ z: 1, [other]: 2 }, { forge: { [k]: 3 } });
    expect(Object.keys(out)).toEqual([k, other, "z"].sort());
  });
  test("a key owned by another building throws, naming folder and key", () => {
    expect(() => mergeProvenance({}, { forge: { [`${ISO}well/a.webp`]: {} } })).toThrow(
      /forge.*well\/a\.webp/s,
    );
  });
  test("an owned key missing from its folder file leaves the ledger", () => {
    const gone = `${ISO}forge/gone.webp`;
    const out = mergeProvenance({ [gone]: 1, [other]: 2 }, { forge: { [k]: 3 } });
    expect(out).toEqual({ [k]: 3, [other]: 2 });
  });
  test("a key owned by nobody throws", () => {
    expect(() => mergeProvenance({}, { forge: { [`${ISO}accessoires/a.webp`]: {} } })).toThrow(
      /forge/,
    );
  });
});

describe("the committed provenance", () => {
  test("every building folder has a provenance file", () => {
    expect(Object.keys(readFolders()).sort()).toEqual([...codes].sort());
  });
  test("every owned ledger key is in its folder file with an equal value", () => {
    const folders = readFolders();
    let owned = 0;
    for (const [key, value] of Object.entries(ledger)) {
      const code = ownerOf(key, codes);
      if (code === null) continue;
      owned++;
      expect(folders[code]?.[key]).toEqual(value);
    }
    expect(owned).toBeGreaterThan(0);
  });
  test("merging the folders gives scripts/provenance.json exactly", () => {
    expect(provenanceText(mergeProvenance(ledger, readFolders()))).toBe(ledgerText);
  });
});
