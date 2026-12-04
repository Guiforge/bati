/** @jest-environment node */
// decor-recede.ts recedeDecorArt and ground-night.ts regradeNightArt rewrite images and the provenance ledger under
// ROOT. They run here on a root of their own: an empty folder in os.tmpdir() holding a made-up art.json, a handful of
// tiny images and a ledger, with only tools/render (the codec, read only) linked. Nothing links to the repo's content.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

jest.mock("@/tools/engine/format", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  return {
    ...jest.requireActual("@/tools/engine/format"),
    ROOT: fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "engine-decor-root-"))),
  };
});

import { recedeDecorArt, recededArt } from "@/tools/engine/decor-recede";
import { ROOT } from "@/tools/engine/format";
import { regradeNightArt } from "@/tools/engine/ground-night";
import { renderInstalled } from "@/tools/engine/png/index";

jest.setTimeout(120_000);
const withRender = renderInstalled(path.join(__dirname, "../tools/render")) ? test : test.skip;
const LINKS = ["node_modules", "biome.json", ".biome", ".gitignore"];
const REAL_RENDER = path.join(__dirname, "../tools/render");
const ISO = "assets/images/village/iso";
const ACC = `${ISO}/accessoires`;
const LAMP = `${ACC}/lanterne_2`;
const FLAME = `${ACC}/fanal_1`;
const PROP = `${ACC}/prop`;
const TILE = `${ISO}/sol/tile`;
const WOOD = `${ISO}/foret/wood`;
const LEDGER = path.join(ROOT, "scripts/provenance.json");
const cache = path.join(ROOT, ".cache");
process.env.ENGINE_CACHE = cache;

const codec = path.join(ROOT, "tools/render/codec.mjs");
const at = (rel: string) => path.join(ROOT, rel);
const put = (rel: string, w: number, h: number, pixel: (x: number, y: number) => number[]) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) Buffer.from(pixel(x, y)).copy(rgba, (y * w + x) * 4);
  const tmp = fs.mkdtempSync(path.join(ROOT, "mk-"));
  fs.writeFileSync(path.join(tmp, "i.rgba"), Buffer.concat([head, rgba]));
  execFileSync(process.execPath, [codec, "webp", tmp, path.join(tmp, "i.rgba")]);
  fs.mkdirSync(path.dirname(at(rel)), { recursive: true });
  fs.copyFileSync(path.join(tmp, "i.webp"), at(rel));
  fs.rmSync(tmp, { recursive: true });
};
const decode = (rel: string) => {
  const tmp = fs.mkdtempSync(path.join(ROOT, "rd-"));
  execFileSync(process.execPath, [codec, "decode", tmp, at(rel), "o"]);
  const b = fs.readFileSync(path.join(tmp, "o.rgba"));
  fs.rmSync(tmp, { recursive: true });
  return { w: b.readUInt32BE(0), h: b.readUInt32BE(4), data: b.subarray(8) };
};
const mean = (d: Buffer, c: number) => {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3]) {
      sum += d[i + c] ?? 0;
      n++;
    }
  return sum / n;
};
const ledger = () =>
  JSON.parse(fs.readFileSync(LEDGER, "utf8")) as Record<string, Record<string, unknown>>;
const bytes = (rel: string) => fs.readFileSync(at(rel));

const GREEN = (x: number, y: number) => [60 + x * 8, 150 - y * 4, 70, 255];
const GOLD = (_x: number, y: number) => [235, 200, 100, y < 2 ? 0 : 255];

beforeAll(() => {
  // the only thing this suite deletes under ROOT is what it made there: refuse any root that is not a fresh tmp one
  expect(ROOT.startsWith(fs.realpathSync(os.tmpdir()))).toBe(true);
  expect(fs.readdirSync(ROOT)).toEqual([]);
  fs.mkdirSync(path.join(ROOT, "tools"));
  fs.symlinkSync(REAL_RENDER, path.join(ROOT, "tools/render"));
  // provenanceText formats the ledger through biome on stdin: the binary and its config, read only
  for (const f of LINKS) fs.symlinkSync(path.join(__dirname, "..", f), path.join(ROOT, f));
});
beforeEach(() => {
  fs.rmSync(path.join(ROOT, "content"), { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, "assets"), { recursive: true, force: true });
  fs.rmSync(cache, { recursive: true, force: true });
  fs.mkdirSync(cache, { recursive: true });
  fs.mkdirSync(path.join(ROOT, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(ROOT, "content/village/map"), { recursive: true });
});
afterAll(() => {
  // the folder is ours, and the symlink goes first so the codec's own folder is never walked
  for (const f of ["tools/render", ...LINKS]) fs.rmSync(path.join(ROOT, f), { force: true });
  fs.rmSync(ROOT, { recursive: true, force: true });
});

const art = (o: unknown) => fs.writeFileSync(at("content/village/map/art.json"), JSON.stringify(o));
const sources = (names: string[]) =>
  fs.writeFileSync(
    LEDGER,
    JSON.stringify(Object.fromEntries(names.map((n) => [n, { provider: "test", model: "m" }]))),
  );

describe("recedeDecorArt", () => {
  const DECOR = {
    lamp: `${LAMP}.recul.webp`,
    flame: `${FLAME}.recul.webp`,
    stamped: `${PROP}.t1-2.recul.webp`,
    plain: `${PROP}.recul.webp`,
    tile: `${TILE}.recul.webp`,
    glass: `${LAMP}.nuit.lueur.webp`,
    cloth: `${PROP}.nuit.lune.webp`,
    // a name the walk meets twice, and one that ends in none of the three suffixes
    again: `${PROP}.recul.webp`,
    other: `${PROP}.webp`,
  };
  const SRC = [LAMP, FLAME, `${PROP}.t1-2`, PROP, TILE, `${LAMP}.nuit`, `${PROP}.nuit`].map(
    (s) => `${s}.webp`,
  );
  const lay = () => {
    art(DECOR);
    for (const s of SRC)
      put(
        s,
        s.includes("lanterne_2.nuit") ? 130 : 8,
        s.includes("lanterne_2.nuit") ? 180 : 8,
        s.includes("nuit") && s.includes("prop") ? GOLD : GREEN,
      );
    // the stamped tile differs from its base in its left half
    put(`${PROP}.t1-2.webp`, 8, 8, (x, y) => (x < 4 ? [200, 60, 60, 255] : GREEN(x, y)));
    sources([...SRC]);
  };

  test("names each derived file once, sorted, with the file it comes from", () => {
    lay();
    const jobs = recededArt();
    expect(jobs.map((j) => j.out)).toEqual(
      [...new Set(Object.values(DECOR).filter((o) => !o.endsWith(`${PROP}.webp`)))].sort(),
    );
    expect(jobs.find((j) => j.out === DECOR.glass)).toEqual({
      out: DECOR.glass,
      kind: "lueur",
      source: `${LAMP}.nuit.webp`,
    });
    expect(jobs.find((j) => j.out === DECOR.cloth)?.kind).toBe("lune");
    expect(jobs.find((j) => j.out === DECOR.tile)?.kind).toBe("recul");
  });

  withRender(
    "writes every derived file beside its source and its ledger row from the source's",
    () => {
      lay();
      recedeDecorArt();
      for (const out of Object.values(DECOR).filter((o) => o !== DECOR.other))
        expect(fs.existsSync(at(out))).toBe(true);
      const rows = ledger();
      expect(rows[DECOR.lamp]).toMatchObject({ provider: "test", derived_from: `${LAMP}.webp` });
      expect(String(rows[DECOR.glass]?.how)).toContain("glow at each window");
      expect(String(rows[DECOR.cloth]?.how)).toContain("under the moon");
      expect(String(rows[DECOR.tile]?.how)).toContain("off-island ground");
      expect(String(rows[DECOR.plain]?.how)).toContain("decor pushed back");
      // the cloth is moonlit: its blue gains on its red, alpha kept (the two transparent rows stay so)
      const cloth = decode(DECOR.cloth);
      expect(mean(cloth.data, 2) / mean(cloth.data, 0)).toBeGreaterThan(100 / 235);
      expect(cloth.data.filter((_, i) => i % 4 === 3 && cloth.data[i] === 0).length).toBe(16);
      // the lamp's window is lit where DECOR_WINDOWS puts it
      const glass = decode(DECOR.glass);
      expect(glass.data[(158 * glass.w + 116) * 4]).toBeGreaterThan(0);
      // a plain recede takes colour out: the channels end closer together than in the source
      const spread = (d: Buffer) => mean(d, 1) - mean(d, 0);
      expect(spread(decode(DECOR.plain).data)).toBeLessThan(spread(decode(`${PROP}.webp`).data));
    },
  );

  withRender("a second run keeps the same bytes, from the cache", () => {
    lay();
    recedeDecorArt();
    const before = Object.values(DECOR)
      .filter((o) => o !== DECOR.other)
      .map((o) => bytes(o));
    recedeDecorArt();
    expect(
      Object.values(DECOR)
        .filter((o) => o !== DECOR.other)
        .map((o) => bytes(o)),
    ).toEqual(before);
  });

  withRender("a derived file whose source has no ledger row is refused", () => {
    lay();
    sources(SRC.filter((n) => n !== `${TILE}.webp`));
    expect(() => recedeDecorArt()).toThrow(`no provenance entry for ${TILE}.webp`);
    // the work folder is gone either way
    expect(fs.readdirSync(cache).filter((f) => f.startsWith("recede-"))).toEqual([]);
  });

  test("an art.json with nothing derived writes nothing", () => {
    art({ a: `${PROP}.webp` });
    sources([]);
    recedeDecorArt();
    expect(fs.readdirSync(cache)).toEqual([]);
    expect(fs.readFileSync(LEDGER, "utf8")).toBe("{}");
  });
});

describe("regradeNightArt", () => {
  const NIGHT = { tile: `${TILE}.nuit.webp`, wood: `${WOOD}.nuit.webp` };
  const lay = () => {
    art({
      a: { day: `${TILE}.recul.webp`, night: NIGHT.tile },
      // seen twice, and a pair outside the terrain and the forest
      b: { day: `${TILE}.recul.webp`, night: NIGHT.tile },
      c: { day: `${WOOD}.webp`, night: NIGHT.wood },
      d: { day: `${PROP}.webp`, night: `${PROP}.nuit.webp` },
    });
    put(`${TILE}.webp`, 8, 8, () => [200, 200, 200, 255]);
    put(`${WOOD}.webp`, 8, 8, (x) => [180, 190, 170, x < 2 ? 0 : 255]);
    put(NIGHT.tile, 8, 8, () => [1, 2, 3, 255]);
    put(NIGHT.wood, 8, 8, () => [1, 2, 3, 255]);
    sources([NIGHT.tile, NIGHT.wood]);
  };

  withRender(
    "grades the night terrain tiles and forest masses from their day files, as moonlit ground",
    () => {
      lay();
      regradeNightArt();
      for (const n of Object.values(NIGHT)) {
        const img = decode(n);
        // darker than the day, and cooler: the moon's tilt takes blue past red
        expect(mean(img.data, 1)).toBeLessThan(180);
        expect(mean(img.data, 2)).toBeGreaterThan(mean(img.data, 0));
      }
      expect(
        decode(NIGHT.wood).data.filter(
          (_, i) => i % 4 === 3 && i < 32 && decode(NIGHT.wood).data[i] === 0,
        ).length,
      ).toBe(2);
      const rows = ledger();
      expect(rows[NIGHT.tile]).toMatchObject({
        provider: "test",
        derived_from: `${TILE}.recul.webp`,
      });
      expect(String(rows[NIGHT.wood]?.how)).toContain("regradeNightArt");
      // the pair outside the terrain is left as it was
      expect(rows[`${PROP}.nuit.webp`]).toBeUndefined();
    },
  );

  withRender("a night file with no ledger row is refused, and the work folder goes", () => {
    lay();
    sources([NIGHT.tile]);
    expect(() => regradeNightArt()).toThrow(`no provenance entry for ${NIGHT.wood}`);
    expect(fs.readdirSync(cache).filter((f) => f.startsWith("regrade-"))).toEqual([]);
  });
});
