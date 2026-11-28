// G8L-24: the change ritual's poses and plans, read by the app on the UI thread and by `film --ritual`.
import {
  CAPTION_TOP,
  cameraAt,
  canvasAt,
  captionAt,
  fadeAt,
  glintAt,
  levelPieces,
  levelPlan,
  lightAt,
  litAt,
  PUFFS,
  polesAt,
  puffAt,
  puffLook,
  puffsOf,
  RANK,
  RITUAL,
  type RitualKind,
  rankShots,
  revealAt,
  ritualBoxes,
  scaffoldClass,
  windowAt,
} from "@/src/engine/behaviour/ritual";
import { parseRitual } from "@/tools/engine/ritual-film";
import { sceneOf } from "@/tools/engine/scene-cmd";

const forge = {
  footprint: { corner: [12, 7] as const, size: [2, 2] as const },
  pose: { x: 50, y: 106, w: 140, h: 180 },
};
const KINDS: RitualKind[] = ["rank", "piece", "main"];
const AREA = { w: 412, h: 775 };
const OPENING = { zoom: 0.6, x: 300, y: 300 };

describe("a rank", () => {
  test("the old building is held clean before anything rises", () => {
    for (let t = 0; t < RANK.before; t += 100) {
      expect(polesAt(t, "rank")).toBe(0);
      expect(canvasAt(t, "rank")).toBe(0);
      for (let i = 0; i < PUFFS; i++) expect(puffAt(t, "rank", i, "alpha")).toBe(0);
    }
  });

  test("the frame rises from the ground first, its canvas drops in last", () => {
    expect(polesAt(RANK.before + 250, "rank")).toBeGreaterThan(0);
    expect(canvasAt(RANK.before + 250, "rank")).toBe(0);
    expect(canvasAt(RANK.canvasDown, "rank")).toBe(1);
  });

  test("the new body is cut in only under full cover, and the scaffold goes with it", () => {
    expect(revealAt(RANK.reveal - 1, "rank")).toBe(0);
    expect(revealAt(RANK.reveal, "rank")).toBe(1);
    // every cover puff is fully opaque at the cut, so nothing of the new body shows through a gap
    for (let i = 3; i < PUFFS; i++) expect(puffAt(RANK.reveal, "rank", i, "alpha")).toBe(1);
    expect(canvasAt(RANK.reveal, "rank")).toBe(0);
    expect(polesAt(RANK.reveal, "rank")).toBe(0);
  });

  test("the dust has fallen before the glint, which crosses once", () => {
    for (let i = 0; i < PUFFS; i++) expect(puffAt(RANK.clear, "rank", i, "alpha")).toBe(0);
    expect(glintAt(RANK.glint - 1, "rank")).toBe(-1);
    expect(glintAt((RANK.glint + RANK.glintEnd) / 2, "rank")).toBeCloseTo(0.5);
    expect(glintAt(RANK.glintEnd + 1, "rank")).toBe(-1);
  });

  test("the camera comes in centred on the painted body, holds, and goes back to the opening frame", () => {
    const { focus } = ritualBoxes(forge, 166);
    const shots = rankShots(focus, AREA, OPENING);
    const close = cameraAt(RANK.before, OPENING, shots);
    expect(close.zoom).toBeGreaterThan(OPENING.zoom);
    // the forge's body, not the hall behind it: the centre is the footprint's front column and the body's middle
    expect(close.x).toBeCloseTo(focus.x + focus.w / 2);
    expect(close.y).toBeGreaterThan(166);
    expect(close.y).toBeLessThan(focus.y + focus.h);
    expect(cameraAt(RANK.end, OPENING, shots)).toEqual(OPENING);
  });

  test("the dust is lit from inside before the cut; the light, the windows and the caption fill the peak", () => {
    expect(litAt(RANK.reveal - 500, "rank", false)).toBe(0);
    expect(litAt(RANK.reveal, "rank", false)).toBeGreaterThan(0.9);
    expect(litAt(RANK.reveal, "rank", true)).toBeLessThan(litAt(RANK.reveal, "rank", false));
    // by day as by night, and held from the clear to the fall
    for (const night of [false, true]) {
      expect(lightAt(RANK.clear, "rank", night)).toBeGreaterThan(0.3);
      expect(lightAt(RANK.end, "rank", night)).toBe(0);
    }
    // the windows light one after the other, bottom first
    const on = (j: number) => windowAt(RANK.windows + 200, "rank", j, 4);
    expect(on(0)).toBeGreaterThan(on(1));
    expect(on(3)).toBe(0);
    expect(windowAt(RANK.fall - 1, "rank", 3, 4)).toBeCloseTo(0.85);
    // no dead beat: from the clear until the fades into the camera's way back, something is always showing
    for (let t = RANK.clear; t < RANK.back - 200; t += 50) {
      const busy = lightAt(t, "rank", false) > 0.3 || glintAt(t, "rank") >= 0 || captionAt(t) > 0.3;
      expect([t, busy]).toEqual([t, true]);
    }
    expect(captionAt(RANK.hold - 1)).toBe(0);
    expect(captionAt(RANK.back)).toBe(0);
    expect(CAPTION_TOP).toBeGreaterThan(0);
  });

  test("the puffs are several painted shapes, no two neighbours alike", () => {
    for (let i = 1; i < PUFFS; i++) expect(puffLook(i)).not.toEqual(puffLook(i - 1));
  });
});

describe("ritual poses", () => {
  test("everything is at rest after its end", () => {
    for (const kind of KINDS) {
      const t = RITUAL[kind].end + 1;
      expect(lightAt(t, kind, true)).toBe(0);
      expect(glintAt(t, kind)).toBe(-1);
      for (let i = 0; i < PUFFS; i++) expect(puffAt(t, kind, i, "alpha")).toBe(0);
    }
  });

  test("a minor piece lands under its dust, with no halo of its own", () => {
    const r = RITUAL.piece.reveal;
    expect(revealAt(r - 100, "piece")).toBe(0);
    expect(revealAt(r + 100, "piece")).toBe(1);
    expect(Math.max(puffAt(r, "piece", 0, "alpha"), puffAt(r, "piece", 1, "alpha"))).toBe(1);
    expect(lightAt(r + 250, "piece", false)).toBe(0);
    expect(lightAt(r + 250, "piece", true)).toBe(0);
    expect(puffsOf("piece")).toBe(2);
  });

  test("a puff's three painted moments always add to one", () => {
    const sums: number[] = [];
    for (let t = 2400; t < 4000; t += 37) {
      if (puffAt(t, "rank", 4, "alpha") <= 0) continue;
      sums.push(
        (["stage0", "stage1", "stage2"] as const)
          .map((st) => puffAt(t, "rank", 4, st))
          .reduce((a, b) => a + b, 0),
      );
    }
    expect(sums.length).toBeGreaterThan(5);
    for (const sum of sums) expect(sum).toBeCloseTo(1);
  });

  test("reduced motion's cross-fade goes from the old to the new in FADE_MS", () => {
    expect(fadeAt(0)).toBe(0);
    expect(fadeAt(600)).toBe(1);
  });

  test("the scaffold stands on the footprint's front corner and reaches the taller body", () => {
    const { scaffold, scaffoldClass: c } = ritualBoxes(forge, 120);
    expect(c).toBe("m");
    expect(scaffold.y).toBeLessThan(120);
    expect(scaffold.y + scaffold.h).toBeGreaterThan(276);
    expect(scaffoldClass([1, 1])).toBe("s");
    expect(scaffoldClass([3, 3])).toBe("l");
  });
});

describe("a level's sequence", () => {
  const scene = (n: number) => sceneOf({ n, light: "day", quality: "standard", day: 1 });
  const before = scene(5);
  const after = scene(6);

  test("the pieces are what level 6 adds: the wall's segments are one piece", () => {
    const pieces = levelPieces(before, after);
    expect(pieces.find((p) => p.key === "castle_wall")?.ids.length).toBeGreaterThan(10);
    expect(pieces.some((p) => p.key === "watchtower")).toBe(true);
  });

  test("at most three minor beats, then one main thing last; never wide in the middle; under 7 s", () => {
    const { starts, shots, end, main } = levelPlan(before, after, OPENING, AREA);
    const mains = [...starts.values()].filter((s) => s.kind === "main");
    expect(mains).toHaveLength(1);
    expect(main?.id).toBe([...starts].find(([, s]) => s.kind === "main")?.[0]);
    expect(shots.length).toBeLessThanOrEqual(5);
    // every shot but the last comes well closer than the opening frame: no return to the wide shot
    for (const s of shots.slice(0, -1))
      expect(s.to.zoom).toBeGreaterThanOrEqual(OPENING.zoom * 1.5);
    // the last frames the whole new village, at least as close as the opening, held a second
    expect(shots.at(-1)?.to.zoom).toBeGreaterThanOrEqual(OPENING.zoom);
    const last = shots.at(-1);
    expect(end - ((last?.at ?? 0) + (last?.ms ?? 0))).toBeGreaterThanOrEqual(1000);
    expect(end).toBeLessThan(7000);
    // each piece lands after the camera has started to move to it
    const first = shots[0]?.at ?? 0;
    expect(Math.min(...[...starts.values()].map((s) => s.delay))).toBeGreaterThan(first);
    // the dust grows toward the main piece
    const grows = [...starts.values()].sort((a, b) => a.delay - b.delay).map((s) => s.grow);
    expect(Math.max(...grows)).toBe(mains[0]?.grow);
  });

  test("every shot stays over the town: no frame of mostly grass or the map's edge", () => {
    const { shots } = levelPlan(before, after, OPENING, AREA);
    const town = after.layers.objects.filter((e) => e.kind === "building");
    const x0 = Math.min(...town.map((e) => e.pose.x));
    const x1 = Math.max(...town.map((e) => e.pose.x + e.pose.w));
    for (const s of shots) {
      expect(s.to.x).toBeGreaterThanOrEqual(x0);
      expect(s.to.x).toBeLessThanOrEqual(x1);
    }
  });
});

test("film --ritual reads a rank or a level", () => {
  expect(parseRitual("forge:4-5")).toEqual({ kind: "rank", id: "forge", from: 4, to: 5 });
  expect(parseRitual("level")).toEqual({ kind: "level" });
  expect(parseRitual("forge:5-4")).toBeNull();
});
