/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { providerOf, readFolders } from "@/tools/engine/provenance";
import { validateContent } from "@/tools/engine/validate";

type Ledger = Record<string, Parameters<typeof providerOf>[1][string] & { how?: string }>;
type Licences = { providers: Record<string, { match: string; licence: string }> };

const L: Licences = {
  providers: {
    bfl: { match: "Black Forest Labs", licence: "CC BY-SA 4.0" },
    openai: { match: "OpenAI", licence: "CC BY-SA 4.0" },
  },
};
const ISO = "assets/images/village/iso/";
const CONTENT = "content/village/";

describe("providerOf", () => {
  test("the provider field wins over the model", () => {
    const ledger: Ledger = { a: { provider: "OpenAI", model: "Black Forest Labs flux" } };
    expect(providerOf("a", ledger, L)).toBe("openai");
  });

  test("the model wins over derived_from", () => {
    const ledger: Ledger = {
      a: { model: "Black Forest Labs flux", derived_from: "b" },
      b: { provider: "OpenAI" },
    };
    expect(providerOf("a", ledger, L)).toBe("bfl");
  });

  test("the provider wins over derived_from", () => {
    const ledger: Ledger = {
      a: { provider: "OpenAI", derived_from: "b" },
      b: { provider: "Black Forest Labs" },
    };
    expect(providerOf("a", ledger, L)).toBe("openai");
  });

  test("the model is used when the provider is null", () => {
    const ledger: Ledger = { a: { provider: null, model: "Black Forest Labs flux" } };
    expect(providerOf("a", ledger, L)).toBe("bfl");
  });

  test("derived_from is followed", () => {
    const ledger: Ledger = { a: { derived_from: "b" }, b: { provider: "OpenAI" } };
    expect(providerOf("a", ledger, L)).toBe("openai");
  });

  test("the first element of an array derived_from is followed", () => {
    const ledger: Ledger = {
      a: { derived_from: ["b", "c"] },
      b: { provider: "Black Forest Labs" },
      c: { provider: "OpenAI" },
    };
    expect(providerOf("a", ledger, L)).toBe("bfl");
  });

  test("a cycle, a missing entry and no match give null", () => {
    const ledger: Ledger = {
      a: { derived_from: "b" },
      b: { derived_from: "a" },
      c: { provider: "Elsewhere", model: "x" },
    };
    expect(providerOf("a", ledger, L)).toBeNull();
    expect(providerOf("missing", ledger, L)).toBeNull();
    expect(providerOf("c", ledger, L)).toBeNull();
  });
});

describe("the shipped ledger", () => {
  const ledger = JSON.parse(
    readFileSync(join(__dirname, "../scripts/provenance.json"), "utf8"),
  ) as Ledger;
  const licences = JSON.parse(
    readFileSync(join(__dirname, "../content/village/licences.json"), "utf8"),
  ) as Licences;
  // the iso art, and the paintings that moved beside their building.json (G3-08)
  const isoKeys = Object.keys(ledger).filter((k) => k.startsWith(ISO) || k.startsWith(CONTENT));
  const accessoires = [
    "souche_1",
    "souche_2",
    "souche_3",
    "souche_4",
    "souche_5",
    "copeaux_1",
    "copeaux_2",
    "mat",
  ].flatMap((n) => [`${ISO}accessoires/piece_${n}.webp`, `${ISO}accessoires/piece_${n}.nuit.webp`]);
  // A building image is a stage image directly under a code folder, old iso art or building folder.
  const building =
    /^(?:assets\/images\/village\/iso|content\/village\/buildings)\/[a-z_]+\/(rough|solid|grand|legendary|mythic)\.(jour|nuit)\.webp$/;

  test("the fixtures of this test are not empty", () => {
    expect(isoKeys.length).toBeGreaterThan(100);
    expect(accessoires).toHaveLength(16);
    expect(isoKeys.filter((k) => building.test(k)).length).toBeGreaterThan(20);
  });

  test("every iso image resolves to a provider", () => {
    expect(isoKeys.filter((k) => providerOf(k, ledger, licences) === null)).toEqual([]);
  });

  test("the 16 accessoires pieces resolve to openai", () => {
    expect(accessoires.filter((k) => !(k in ledger))).toEqual([]);
    expect(accessoires.filter((k) => providerOf(k, ledger, licences) !== "openai")).toEqual([]);
  });

  // G8L-54 to 67, 85 and 95 repainted some stages with gpt-image (OpenAI): the day painting's `how` names
  // its round, its night is rebuilt offline from it. Every other building image is FLUX.
  // The December lots (ranks, finishing, T12 repaint, paint, Fix5) had no G8L number: their `how` names the
  // lot with the commit that painted it and its date, e.g. "Ranks lot (12346965d, 2026-12-02): ".
  test("every building image resolves to bfl, or to openai with its round named", () => {
    const keys = isoKeys.filter((k) => building.test(k));
    const other = keys.filter((k) => providerOf(k, ledger, licences) !== "bfl");
    expect(other.filter((k) => providerOf(k, ledger, licences) !== "openai")).toEqual([]);
    expect(other.length).toBeGreaterThan(0);
    const round =
      /^(?:G8L-\d+|[A-Z][A-Za-z0-9 ]* lot \([0-9a-f]{9}, \d{4}-\d{2}-\d{2}\): )|rebuilt offline from the shipped day/;
    const unnamed = other.filter((k) => !round.test(ledger[k]?.how ?? ""));
    expect(unnamed).toEqual([]);
  });

  test("a lit rampart piece derives from the rampart's licensed painting", () => {
    const lit = isoKeys.filter((k) => k.startsWith("content/village/generated/lit/rampart/"));
    expect(lit.length).toBeGreaterThan(0);
    const roots = lit.map((k) => [ledger[k]?.derived_from ?? []].flat()[0] ?? "");
    expect(roots.filter((r) => providerOf(r, ledger, licences) === null)).toEqual([]);
  });

  test("every provider is named in LICENSE and used by a shipped image", () => {
    const text = readFileSync(join(__dirname, "../LICENSE"), "utf8");
    const note = text.slice(text.indexOf("NOTE ON THE ARTWORK"));
    expect(note.length).toBeGreaterThan(100);
    const images = Object.keys(ledger).filter(
      (k) => k.startsWith("assets/") || k.startsWith(CONTENT),
    );
    for (const [id, p] of Object.entries(licences.providers)) {
      expect(note).toContain(p.match);
      expect(images.some((k) => providerOf(k, ledger, licences) === id)).toBe(true);
    }
  });

  test("the committed licences.json passes the licences schema", () => {
    expect(validateContent("licences", licences)).toEqual([]);
  });

  test("every folder entry resolves to a provider with only its own file as ledger", () => {
    const folders = Object.entries(readFolders());
    expect(folders.length).toBeGreaterThan(0);
    const unresolved = folders.flatMap(([code, file]) =>
      Object.keys(file)
        .filter(
          (key) =>
            (key.startsWith("assets/") || key.startsWith(CONTENT)) &&
            !providerOf(key, file as Ledger, licences),
        )
        .map((key) => `${code}: ${key}`),
    );
    expect(unresolved).toEqual([]);
  });
});
