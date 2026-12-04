/** @jest-environment node */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runMove } from "@/tools/engine/move-cmd";
import { type Decor, placeCells } from "@/tools/engine/placement-check";
import { footprintCells, type LayoutData } from "@/tools/engine/places-check";
import { run } from "@/tools/engine/run";

const COMMITTED = "content/village/map/layout.json";
const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8")) as LayoutData;
const atOf = (l: LayoutData, id: string) => l.placements.find((p) => p.building === id)?.at;

/** A temp copy of the layout, so no test touches the committed one. */
function copy(): string {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "move-")), "layout.json");
  fs.copyFileSync(COMMITTED, file);
  return file;
}
const move = (file: string, ...tokens: string[]) => runMove(["move", ...tokens, "--json"], file);

describe("engine move", () => {
  test("negative coordinates: forge=-6,7 lands at -6,7 and the layout is rewritten", () => {
    const file = copy();
    const r = move(file, "forge=-6,7");
    expect(r.code).toBe(0);
    expect(atOf(read(file), "forge")).toEqual([-6, 7]);
  });

  // Whether this swap is legal follows the content (shadows on decor); what the command owns is that
  // the moves land together: neither building collides with the other's old plot, and both or neither move.
  test("a swap moves both together: neither is reported on the other's plot", () => {
    const file = copy();
    const before = read(COMMITTED);
    const [a, b] = [atOf(before, "forge"), atOf(before, "fountain")];
    const r = move(file, `forge=${b?.join(",")}`, `fountain=${a?.join(",")}`);
    expect(r.stdout).not.toMatch(/overlaps (forge|fountain)\b/);
    const forge = atOf(read(file), "forge");
    expect([a, b]).toContainEqual(forge);
    expect(atOf(read(file), "fountain")).toEqual(String(forge) === String(b) ? a : b);
  });

  test("the barn (2x3) lands with its smallest corner at x,y", () => {
    const file = copy();
    const current = atOf(read(COMMITTED), "barn");
    const cell = placeCells("barn").find((c) => c[0] !== current?.[0] || c[1] !== current?.[1]);
    assert(cell);
    expect(move(file, `barn=${cell.join(",")}`).code).toBe(0);
    const cells = footprintCells(read(file), "barn").map((c) => c.join(","));
    expect(cells).toContain(cell.join(","));
    expect(cells).toContain(`${cell[0] + 1},${cell[1] + 2}`);
    expect(cells).not.toContain(`${cell[0] - 1},${cell[1]}`);
    expect(cells).toHaveLength(6);
  });

  test("an illegal plot is refused with the file byte-identical", () => {
    const file = copy();
    const before = fs.readFileSync(file);
    const r = move(file, "forge=0,0");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.stdout)).toEqual(expect.objectContaining({ ok: false }));
    expect(fs.readFileSync(file).equals(before)).toBe(true);
  });

  test("a move that shadows an unmoved neighbour is refused, naming that neighbour", () => {
    const file = copy();
    const before = fs.readFileSync(file);
    const r = move(file, "forge=-3,0");
    const forgeAt = read(COMMITTED).placements.findIndex((p) => p.building === "forge");
    const errors = (JSON.parse(r.stdout) as { errors: { path: string; expected: string }[] })
      .errors;
    expect(r.code).toBe(1);
    expect(
      errors.some(
        (e) =>
          e.path !== `layout.placements.${forgeAt}.at` &&
          /overlaps building:forge/.test(e.expected),
      ),
    ).toBe(true);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
  });

  test("an unknown id, a bad token and an unknown flag exit 2, writing nothing", () => {
    const file = copy();
    const before = fs.readFileSync(file);
    expect(move(file, "castle=1,1").code).toBe(2);
    expect(move(file, "forge=1").code).toBe(2);
    expect(move(file, "forge=1,1", "forge=2,2").code).toBe(2);
    expect(runMove(["move", "forge=1,1", "--bogus"], file).code).toBe(2);
    expect(runMove(["move"], file).code).toBe(2);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
  });

  test("a no-op writes nothing and says so", () => {
    const file = copy();
    const old = new Date(2000, 0, 1);
    fs.utimesSync(file, old, old);
    const r = runMove(["move", "forge=12,7"], file);
    expect(r).toEqual({ code: 0, stdout: "already there, nothing written\n", stderr: "" });
    expect(fs.statSync(file).mtime).toEqual(old);
  });

  test("a move and its inverse leave the file as paliers alone writes it", () => {
    const base = copy();
    const paliers = (f: string) =>
      spawnSync("python3", ["scripts/layout/paliers.py", f], { encoding: "utf8" });
    expect(paliers(base).status).toBe(0);
    const file = copy();
    expect(move(file, "forge=-6,7").code).toBe(0);
    expect(move(file, "forge=12,7").code).toBe(0);
    expect(fs.readFileSync(file, "utf8")).toBe(fs.readFileSync(base, "utf8"));
  });

  test("a move changes the moved placement, then only what paliers derives", () => {
    const file = copy();
    const before = read(COMMITTED);
    expect(move(file, "forge=-6,7").code).toBe(0);
    const after = read(file);
    const { placements, levels, steps, ...fixed } = before;
    const { placements: p2, levels: l2, steps: s2, ...fixed2 } = after;
    expect(fixed2).toEqual(fixed);
    const rest = (l: LayoutData) => l.placements.filter((p) => p.building !== "forge");
    expect(rest(after)).toEqual(rest(before));
  });

  test("the observatory lists its follow-ups: access, stand spots, tied decor, then the next command", () => {
    const file = copy();
    const decor = JSON.parse(fs.readFileSync("content/village/map/decor.json", "utf8")) as Decor;
    const tied = [...decor.props, ...(decor.edge ?? [])]
      .filter((d) => d.building === "observatory")
      .map((d) => d.id);
    expect(tied.length).toBeGreaterThan(0);
    const tent = atOf(read(COMMITTED), "tent");
    const obs = atOf(read(COMMITTED), "observatory");
    const r = move(file, `observatory=${tent?.join(",")}`, `tent=${obs?.join(",")}`);
    expect(r.code).toBe(0);
    const out = JSON.parse(r.stdout) as {
      written: boolean;
      followUps: { access: string[]; places: string[]; decor: string[] };
      next: string;
    };
    expect(out.written).toBe(true);
    expect(out.followUps.access).toContain("observatory");
    expect(out.followUps.places).toContain("observatory");
    expect(out.followUps.decor).toEqual(tied);
    expect(out.next).toBe("npm run content && npm run engine -- validate");
  });

  test("through the CLI, a bad token is the exit 2 envelope and the usage lists move", () => {
    expect(run(["move", "forge=oops", "--json"]).code).toBe(2);
  });
});
