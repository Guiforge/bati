/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "@/tools/engine/run";
import { building } from "@/tools/engine/schema/building";

// G7-18, SPEC Building "No untyped field": guardian, magic, site, sails and nightSprites are typed,
// and the French field values are English.
type Node = {
  $ref?: string;
  anyOf?: Node[];
  items?: Node;
  properties?: Record<string, Node>;
  enum?: string[];
};
const shown = JSON.parse(run(["schema", "building", "--json"]).stdout) as Node & {
  $defs?: Record<string, Node>;
};
const resolve = (n: Node): Node => {
  if (n.$ref) return resolve(shown.$defs?.[n.$ref.replace("#/$defs/", "")] ?? {});
  if (n.anyOf)
    return resolve(
      n.anyOf.find((b) => !("type" in b && (b as { type?: string }).type === "null")) ?? {},
    );
  if (n.items) return resolve(n.items);
  return n;
};
const field = (name: string): Node => resolve(shown.properties?.[name] ?? {});
const keys = (name: string): string[] => Object.keys(field(name).properties ?? {}).sort();
const enumOf = (name: string, key: string): string[] | undefined =>
  resolve(field(name).properties?.[key] ?? {}).enum;

const base = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/content/building.json"), "utf8"),
) as Record<string, unknown>;
const gate = { rank: 2 };
const filled = {
  sails: [{ from: gate, until: { rank: 5 }, visual: "elements/sail", pivot: [10, 20] }],
  nightSprites: [{ from: gate, until: { rank: 5 }, visual: "elements/night" }],
  guardian: {
    from: gate,
    until: { rank: 6 },
    visual: "elements/guard",
    visuals: { rough: "a", mythic: "b" },
  },
  magic: { from: gate },
  site: { rough: { scaffold: "elements/scaffold" }, mythic: { scaffold: "elements/scaffold_m" } },
};
const issues = (patch: object) => {
  const r = building.safeParse({ ...base, ...patch });
  return r.success ? [] : r.error.issues.map((i) => ({ code: i.code, path: i.path.join(".") }));
};

describe("building.json typed fields", () => {
  test("`schema building` names the keys of each typed field", () => {
    expect({
      sails: keys("sails"),
      nightSprites: keys("nightSprites"),
      guardian: keys("guardian"),
      magic: keys("magic"),
      site: keys("site"),
    }).toEqual({
      sails: ["from", "pivot", "until", "visual"],
      nightSprites: ["from", "until", "visual"],
      guardian: ["from", "until", "visual", "visuals"],
      magic: ["from"],
      site: ["grand", "legendary", "mythic", "rough", "solid"],
    });
    expect(Object.keys(field("guardian").properties?.visuals?.properties ?? {}).sort()).toEqual([
      "grand",
      "legendary",
      "mythic",
      "rough",
      "solid",
    ]);
  });

  test("`schema building` shows the English enums", () => {
    expect({
      layer: enumOf("addOns", "layer"),
      anchor: enumOf("anchors", "kind"),
      light: enumOf("lights", "kind"),
      lightKeys: keys("lights"),
    }).toEqual({
      layer: ["behind", "underSails", "front"],
      anchor: ["smoke", "window", "banner", "sail", "water", "magic"],
      // G8L-19 round 3: ground pools of firelight and the forge's blaze, and a light that ends at a rank
      light: ["fire", "crystal", "beam", "window", "glyph", "pool", "blaze"],
      // LM: `flame`, the campfire lights that follow the hero's flame tier
      lightKeys: ["at", "byDay", "cycles", "flame", "from", "kind", "until"],
    });
  });

  test("a building with every typed field filled parses to the same values", () => {
    const r = building.safeParse({ ...base, ...filled });
    expect(r.success).toBe(true);
    expect(issues({ sails: [{ ...filled.sails[0], extra: 1 }] })).toEqual([
      { code: "unrecognized_keys", path: "sails.0" },
    ]);
    expect(r.success ? { ...r.data } : null).toMatchObject(filled);
  });

  test("a sail without pivot is reported at sails.0.pivot", () => {
    expect(issues({ sails: [{ from: gate, visual: "v" }] }).map((i) => i.path)).toEqual([
      "sails.0.pivot",
    ]);
  });

  test("a site key foo is an unrecognized key", () => {
    expect(issues({ site: { foo: { scaffold: "s" } } })).toEqual([
      { code: "unrecognized_keys", path: "site" },
    ]);
  });

  test("magic with an extra key is an unrecognized key", () => {
    expect(issues({ magic: { from: gate, extra: 1 } })).toEqual([
      { code: "unrecognized_keys", path: "magic" },
    ]);
  });

  test("a light of kind fenetre is reported at lights.0.kind", () => {
    const light = { at: "hand:light0", from: gate };
    expect(issues({ lights: [{ ...light, kind: "fenetre" }] }).map((i) => i.path)).toEqual([
      "lights.0.kind",
    ]);
    expect(issues({ lights: [{ ...light, kind: "window", byDay: true }] })).toEqual([]);
  });

  test("a light with parJour is an unrecognized key", () => {
    expect(
      issues({ lights: [{ at: "hand:light0", from: gate, kind: "fire", parJour: true }] }),
    ).toEqual([{ code: "unrecognized_keys", path: "lights.0" }]);
  });

  test("an anchor of kind eau is reported at anchors.0.kind", () => {
    const a = { at: "hand:anchor0", from: gate };
    expect(issues({ anchors: [{ ...a, kind: "eau" }] }).map((i) => i.path)).toEqual([
      "anchors.0.kind",
    ]);
    expect(issues({ anchors: [{ ...a, kind: "water" }] })).toEqual([]);
  });

  test("an addOn on layer sousAiles is reported at addOns.0.layer", () => {
    const a = { visual: "v", from: gate, offset: "hand:o", animation: null };
    expect(issues({ addOns: [{ ...a, layer: "sousAiles" }] }).map((i) => i.path)).toEqual([
      "addOns.0.layer",
    ]);
    expect(issues({ addOns: [{ ...a, layer: "underSails" }] })).toEqual([]);
  });

  test("every content/village building.json parses with the schema", () => {
    const dir = join(__dirname, "../content/village/buildings");
    const bad = readdirSync(dir).flatMap((d) => {
      const raw = readFileSync(join(dir, d, "building.json"), "utf8");
      const french = raw.match(/sousAiles|fenetre|drapeau|"aile"|"eau"|glyphe|parJour/g) ?? [];
      const r = building.safeParse(JSON.parse(raw));
      return r.success && french.length === 0
        ? []
        : [
            `${d}: ${r.success ? "" : r.error.issues.map((i) => i.path.join(".")).join(",")} ${french}`,
          ];
    });
    expect(readdirSync(dir).length).toBeGreaterThan(10);
    expect(bad).toEqual([]);
  });
});
