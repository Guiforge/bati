// G8L-15: decor is pushed back in value at bake, so the player's buildings out-value it.
import fs from "node:fs";
import path from "node:path";
import {
  addWindows,
  CALM,
  calm,
  DECOR_WINDOWS,
  RECEDE,
  ROAD_BEFORE_GRASS,
  recede,
  recededArt,
  stampMask,
} from "@/tools/engine/decor-recede";

const ROOT = path.join(__dirname, "..");

describe("decor recede", () => {
  test("takes saturation and contrast out, keeps alpha", () => {
    // a saturated red and a dark grey, both opaque, then a transparent pixel
    const d = new Uint8Array([220, 40, 30, 255, 40, 40, 40, 255, 9, 9, 9, 0]);
    recede(d);
    const [r = 0, g = 0, b = 0] = d;
    expect(r - b).toBeLessThan(190);
    expect(r - b).toBeGreaterThan(190 * (1 - RECEDE.desat) * (1 - RECEDE.contrast) - 2);
    expect(d[4]).toBeGreaterThan(40);
    expect([d[3], d[7], d[11]]).toEqual([255, 255, 0]);
    expect(g).toBeGreaterThan(40);
  });

  test("the scenery houses, farms, huts and the cottage tile are receded, the hamlet and farms lit by night, each from a source that exists", () => {
    const all = recededArt();
    // G8L-33: every terrain tile and forest mass art.json names is drawn from its calmed day file
    const art = JSON.parse(
      fs.readFileSync(path.join(ROOT, "content/village/map/art.json"), "utf8"),
    );
    const days = [...Object.values(art.world), ...Object.values(art.forest)].map(
      (e) => (e as { day: string }).day,
    );
    expect(days.filter((d) => !d.endsWith(".recul.webp"))).toEqual([]);
    expect(all.filter((j) => /\/iso\/(sol|foret)\//.test(j.out)).map((j) => j.out)).toEqual(
      [...days].sort(),
    );
    const jobs = all.filter((j) => !/\/iso\/(sol|foret)\//.test(j.out));
    expect(jobs.map((j) => path.basename(j.out))).toEqual([
      "piece_a1b.recul.webp",
      "piece_bourg_f_v1.nuit.lueur.webp",
      "piece_bourg_f_v1.recul.webp",
      "piece_ferme3_f_v1.nuit.lueur.webp",
      "piece_ferme3_f_v1.recul.webp",
      "piece_ferme3_f_v2.nuit.lueur.webp",
      "piece_ferme3_f_v2.recul.webp",
    ]);
    // every lit night has its windows, and only those
    expect(
      jobs
        .filter((j) => j.kind === "lueur")
        .map((j) => j.source)
        .sort(),
    ).toEqual(Object.keys(DECOR_WINDOWS).sort());
    for (const j of jobs) {
      expect(fs.existsSync(path.join(ROOT, j.source))).toBe(true);
      expect(fs.existsSync(path.join(ROOT, j.out))).toBe(true);
    }
  });

  test("a stamped tile is receded where its stamp differs and not at all far from it: no seam at the tile's edge", () => {
    // 200 x 10, the stamp a bright block at x 90 to 110 on a flat base
    const [w, h] = [200, 10];
    const base = new Uint8Array(w * h * 4).fill(100);
    const stamped = base.slice();
    for (let y = 0; y < h; y++)
      for (let x = 90; x < 110; x++) stamped.set([220, 40, 30, 255], (y * w + x) * 4);
    const m = stampMask(stamped, base, w, h);
    expect(m[5 * w + 100]).toBe(1);
    expect(m[5 * w + 0]).toBe(0);
    expect(m[5 * w + 199]).toBe(0);
    const out = stamped.slice();
    recede(out, m);
    expect(out[(5 * w + 100) * 4]).toBeLessThan(220);
    expect([...out.slice(0, 4)]).toEqual([...stamped.slice(0, 4)]);
  });

  test("the calm keeps a share of local contrast and saturation, lifts, and leaves alpha and transparent pixels", () => {
    // 40 x 40: a flat green with one bright saturated pixel, a transparent corner
    const w = 40;
    const d = new Uint8Array(w * w * 4);
    for (let i = 0; i < d.length; i += 4) d.set([60, 120, 40, 255], i);
    d.set([220, 40, 30, 255], (20 * w + 20) * 4);
    d.set([9, 9, 9, 0], 0);
    const flat = [...d.slice((5 * w + 30) * 4, (5 * w + 30) * 4 + 4)];
    calm(d, w, w, () => CALM.apron);
    const at = (x: number, y: number) => [...d.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];
    // the spike is pulled toward its neighbourhood, the flat field only loses saturation and gains the lift
    expect(at(20, 20)[0] ?? 0).toBeLessThan(220 - 40);
    const [r = 0, g = 0, b = 0, a] = at(30, 5);
    expect(a).toBe(255);
    expect(g - r).toBeLessThan((flat[1] ?? 0) - (flat[0] ?? 0));
    expect(0.299 * r + 0.587 * g + 0.114 * b).toBeCloseTo(
      0.299 * 60 + 0.587 * 120 + 0.114 * 40 + CALM.apron.lift,
      0,
    );
    expect(at(0, 0)).toEqual([9, 9, 9, 0]);
    // a null tone leaves the pixel
    const e = new Uint8Array([10, 200, 30, 255, 10, 200, 30, 255]);
    calm(e, 2, 1, () => null);
    expect([...e]).toEqual([10, 200, 30, 255, 10, 200, 30, 255]);
  });

  test("the road paint's tone and the grass pass compose to the road's", () => {
    expect(ROAD_BEFORE_GRASS.detail * CALM.grass.detail).toBeCloseTo(CALM.road.detail, 10);
    expect(ROAD_BEFORE_GRASS.sat * CALM.grass.sat).toBeCloseTo(CALM.road.sat, 10);
    expect(ROAD_BEFORE_GRASS.lift + CALM.grass.lift).toBe(CALM.road.lift);
  });

  test("a window glow brightens the glass and its wall, never a transparent pixel", () => {
    const w = 40;
    const d = new Uint8Array(w * w * 4);
    for (let i = 0; i < d.length; i += 4) d.set([30, 35, 60, 255], i);
    d.set([0, 0, 0, 0], (20 * w + 30) * 4);
    addWindows(d, w, [[20, 20]]);
    const at = (x: number, y: number) => [...d.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];
    expect((at(20, 20)[0] ?? 0) - 30).toBeGreaterThan(60);
    expect(at(20, 20)[0] ?? 0).toBeGreaterThan(at(20, 20)[2] ?? 0);
    expect(at(30, 20)).toEqual([0, 0, 0, 0]);
    expect(at(0, 0)).toEqual([30, 35, 60, 255]);
  });
});
