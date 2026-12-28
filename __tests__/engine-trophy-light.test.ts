/** @jest-environment node */
// The lit paintings' bake (G8L-40) on a thin sandbox root: only the buildings that reach each of its special cases (the
// campfire's spill, the fountain's water and lit side, the barn's day mute, the monument's veil and outer night) and one
// rampart stretch. Its lit folder starts empty, its ledger is a copy: nothing in the repo is written.
import fs from "node:fs";
import path from "node:path";

jest.mock("@/tools/engine/format", () => ({
  ...jest.requireActual("@/tools/engine/format"),
  ROOT: require("./helpers/sandboxRoot").sandboxRoot(
    ["scripts/provenance.json", "content/village/map/square.json"],
    {
      "content/village/buildings": ["campfire", "fountain", "barn", "monument"],
      "content/village/generated/lit": [],
    },
  ),
}));

import { ROOT } from "@/tools/engine/format";
import {
  bakeOneLight,
  DAY_PAINTED,
  fireAmber,
  LIT_DIR,
  litImages,
  litJobs,
  litPiece,
} from "@/tools/engine/trophy-light";

jest.setTimeout(600_000);
const lit = path.join(ROOT, LIT_DIR);
const cache = fs.mkdtempSync(path.join(ROOT, ".cache-lit-"));
process.env.ENGINE_CACHE = cache;

// one rampart stretch, two pieces: the rest of the stretches are the same code over more files
const square = path.join(ROOT, "content/village/map/square.json");
const sq = JSON.parse(fs.readFileSync(square, "utf8"));
const rough = sq.rampart.pieces.rough;
sq.rampart.pieces = { rough: { corner: rough.corner, run_gx: rough.run_gx } };
fs.writeFileSync(square, JSON.stringify(sq));

afterAll(() => {
  fs.rmSync(ROOT, { recursive: true, force: true });
});

describe("litJobs", () => {
  test("each stage and crown visual of the kept buildings, both lights, then the rampart pieces", () => {
    const jobs = litJobs();
    expect(new Set(jobs.map((j) => j.id))).toEqual(
      new Set(["barn", "campfire", "fountain", "monument", "rampart"]),
    );
    expect(jobs.filter((j) => j.id === "rampart")).toHaveLength(4);
    expect(jobs.filter((j) => j.piece).every((j) => j.id === "rampart")).toBe(true);
    for (const j of jobs) expect(j.out.startsWith(`${LIT_DIR}/`)).toBe(true);
  });
});

describe("bakeOneLight", () => {
  test("writes every job's painting and its ledger row, and no orphan stays", () => {
    // the table is empty today (no painting is daylit): switch one on so the grade runs on the real path
    DAY_PAINTED.add("barn/rough");
    fs.mkdirSync(path.join(lit, "gone"), { recursive: true });
    fs.writeFileSync(path.join(lit, "gone/old.webp"), "x");
    bakeOneLight();
    const jobs = litJobs();
    for (const j of jobs) expect(fs.statSync(path.join(ROOT, j.out)).size).toBeGreaterThan(100);
    expect(fs.existsSync(path.join(lit, "gone"))).toBe(false);
    const ledger = JSON.parse(
      fs.readFileSync(path.join(ROOT, "scripts/provenance.json"), "utf8"),
    ) as Record<string, { model: string; derived_from: string[] }>;
    const rows = Object.entries(ledger).filter(([k]) => k.startsWith(`${LIT_DIR}/`));
    expect(rows).toHaveLength(jobs.length);
    expect(rows.every(([, v]) => v.model === "trophy-light")).toBe(true);
    // a second bake finds every output in the bake cache and writes the same bytes
    const [name] = jobs.map((j) => j.out);
    const first = fs.readFileSync(path.join(ROOT, name as string));
    bakeOneLight();
    expect(fs.readFileSync(path.join(ROOT, name as string)).equals(first)).toBe(true);
  });
});

test("the great fire's lit cream turns amber by night, never green, and its dark stone is left alone", () => {
  const px = new Uint8Array([240, 232, 205, 255, 60, 62, 70, 255]);
  fireAmber(px);
  const [r = 0, g = 0, b = 0] = px;
  expect(r - g).toBeGreaterThan(30);
  expect(g - b).toBeGreaterThan(30);
  expect([...px.slice(4)]).toEqual([60, 62, 70, 255]);
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/provenance.json"), "utf8"));
  const how = (v: string) => ledger[`${LIT_DIR}/campfire/${v}.webp`].how;
  expect(how("great_fire_10.nuit")).toMatch(/left out of the family pull/);
  expect(how("great_fire_10.jour")).not.toMatch(/left out of the family pull/);
});

describe("what the generator reads back", () => {
  test("litImages points a visual at its baked copy when there is one", () => {
    const night = `${LIT_DIR}/campfire/rough.nuit.webp`;
    expect(fs.existsSync(path.join(ROOT, night))).toBe(true);
    const got = litImages("campfire", {
      rough: { day: { key: "a" }, night: { key: "b" } },
      nowhere: { day: { key: "c" } },
    });
    expect(got.rough?.night?.key).toBe(night);
    expect(got.nowhere?.day?.key).toBe("c");
  });

  test("litPiece maps a rampart painting to its lit copy, any other key stays", () => {
    const piece = litJobs().find((j) => j.id === "rampart" && j.light === "night");
    const base = path.basename(piece?.out ?? "");
    expect(litPiece(`assets/images/village/iso/rempart/${base}`)).toBe(piece?.out);
    expect(litPiece("assets/images/village/iso/rempart/none.webp")).toBe(
      "assets/images/village/iso/rempart/none.webp",
    );
    expect(litPiece("elsewhere.webp")).toBe("elsewhere.webp");
  });
});
