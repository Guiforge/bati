// `budget`: the static render budgets of the CLI's default village, and the bytes the app ships.

import fs from "node:fs";
import path from "node:path";
import * as nodeContent from "@/content/village/generated/index.node";
import { shadowsOf } from "@/content/village/generated/shadows";
import type { VisualStage } from "@/src/engine/behaviour/life";
import { planWave } from "@/src/engine/behaviour/plan";
import { type BudgetLine, type BudgetReport, budget } from "@/src/engine/scene/budget";
import { drawnStage } from "@/src/engine/scene/buildings";
import { standingAt } from "@/src/engine/scene/ground";
import type { QualityLevel } from "@/src/engine/scene/types";
import { ROOT } from "./format";
import { bad, flagError, flagsOf, line, type Result, sceneOf } from "./scene-cmd";

export type Shipped = {
  images: Record<string, Record<string, number>>;
  imageBytes: number;
  ts: Record<string, number>;
  tsBytes: number;
  total: number;
};

// index.node has no shipped shadows: the budget reads them directly.
const content = { ...nodeContent, shadowsOf };
const QUALITIES: readonly QualityLevel[] = ["rich", "standard", "lite"];
const LIGHTS = ["day", "night"] as const;
// Fairphone 6 reports 480 dpi: density 3; the viewport stays 425 x 946 dp (questions/G7-10.md).
const ENV = { density: 3, viewport: { w: 425, h: 946 } };
const LEVELS = [1, 3, 6, 9, 12];
const LIST = "--json | --quality";

// A require with an extension other than .ts is an asset; without one, or with .ts, it is code.
const IMAGE = /require\("([^"]+\.(?!ts")[a-z0-9]+)"\)/g;
const sizeOf = (file: string) => fs.statSync(file).size;
const sum = (files: Iterable<string>) => [...files].reduce((n, f) => n + sizeOf(f), 0);

/** The light of the require at `col` of line `i`: a key on the line before it, else the nearest key above at a shallower indent. */
function lightOf(lines: readonly string[], i: number, col: number): string | undefined {
  const text = lines[i] ?? "";
  // the keys still open at the require: a closed `day: { ... }` earlier on the line no longer counts
  const open: (string | undefined)[] = [];
  for (const m of text.slice(0, col).matchAll(/(?:(\w+): )?\{|\}/g))
    if (m[0] === "}") open.pop();
    else open.push(m[1]);
  let light: string | undefined = open.findLast((k) => k === "day" || k === "night");
  let indent = text.search(/\S/);
  for (let j = i - 1; light === undefined && j >= 0 && indent > 0; j--) {
    const above = lines[j] ?? "";
    const at = above.search(/\S/);
    if (at >= 0 && at < indent) {
      indent = at;
      light = /^\s*(day|night): \{/.exec(above)?.[1];
    }
  }
  return light;
}

/** Images of `appIndex` by family and light, and the generated TS it reaches. */
export function shippedBytes(appIndex = "content/village/generated/index.app.ts"): Shipped {
  const index = path.resolve(ROOT, appIndex);
  const lines = fs.readFileSync(index, "utf8").split("\n");
  const sets: Record<string, Record<string, Set<string>>> = {};
  const unique = new Set<string>();
  let family = "";
  lines.forEach((text, i) => {
    family = /^(?:export )?const (\w+)/.exec(text)?.[1] ?? family;
    for (const m of text.matchAll(IMAGE)) {
      const light = lightOf(lines, i, m.index);
      const file = path.resolve(path.dirname(index), m[1] ?? "");
      unique.add(file);
      const byLight = sets[family] ?? {};
      sets[family] = byLight;
      const files = byLight[light ?? "any"] ?? new Set<string>();
      byLight[light ?? "any"] = files.add(file);
    }
  });
  const images = Object.fromEntries(
    Object.entries(sets).map(([fam, byLight]) => [
      fam,
      Object.fromEntries(Object.entries(byLight).map(([l, files]) => [l, sum(files)])),
    ]),
  );
  const ts: Record<string, number> = {};
  const pending = [index];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    const key = path.relative(ROOT, file);
    if (key in ts) continue;
    ts[key] = sizeOf(file);
    const source = fs.readFileSync(file, "utf8");
    const code = source.replace(IMAGE, "");
    const specs = [
      ...[...code.matchAll(/^(?:import|export)\s+(type\s+)?[^;]*?from\s+"(\.[^"]+)"/gms)]
        .filter((m) => !m[1])
        .map((m) => m[2]),
      ...[...code.matchAll(/require\("(\.[^"]+)"\)/g)].map((m) => m[1]),
    ];
    for (const spec of specs) {
      const target = path.resolve(path.dirname(file), spec ?? "");
      const withTs = target.endsWith(".ts") ? target : `${target}.ts`;
      pending.push(fs.existsSync(withTs) ? withTs : path.join(target, "index.ts"));
    }
  }
  const imageBytes = sum(unique);
  const tsBytes = Object.values(ts).reduce((n, b) => n + b, 0);
  return { images, imageBytes, ts, tsBytes, total: imageBytes + tsBytes };
}

/** The first wave (wave 0, day 1) of a village level, planned the way wave-cmd plans wave 0, at this quality and light. */
function firstWave(n: number, light: (typeof LIGHTS)[number], quality: QualityLevel) {
  const scene = sceneOf({ n, light, quality, day: 1 });
  const stages: Record<string, VisualStage> = Object.fromEntries(
    standingAt(content, n).flatMap((id) => {
      const found = drawnStage(content.buildingOf(id), n, 0, light);
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  const plan = planWave({
    scene,
    content,
    day: 1,
    waveNumber: 0,
    waveSinceMount: 0,
    start: {},
    party: false,
    favoured: null,
    startMs: 0,
    villageLevel: n,
    light,
    band: light,
    quality,
    stages,
  });
  return { scene, plan };
}

/**
 * One quality: every village level x light x zoom level budgeted over the first wave, each line at its worst.
 *
 * Re-base rule of quality.json (G7-10), written once: a ceiling is the measured value plus a margin, never above
 * the ceiling it replaced. An integer count v gets min(today, max(ceil(v * 1.1), v + 2)); a fractional line
 * (largestSvgScreens, totalSvgBitmapScreens, svgDrawnScreens, each decodedMb zoom) gets
 * min(today, ceil(v * 110 - 1e-9) / 100), and largestSvgScreens stays under 1, totalSvgBitmapScreens under 2.
 * Not re-based: walkersPerWave, familiesAtOnce, animatedSvgMaxDp, commitAnimatedProps, the booleans and the keys
 * that are not lines. Since G8-04 switched the painted art on, the measured values are above several ceilings they
 * replaced, so those lines take the plain rule on the new value (distinctDecodePairs, the decodedMb zooms).
 * decodedMb stays under M5's PSS, 283 MB (report.md section 9, questions/G7-10.md point 2), except rich's two top
 * zooms, which model 381 and 415 MB and take the plain rule until the phone measures PSS with the layers on
 * (questions/G8-04.md section 2, answer item 3, G8-34). Wave 5 (owner, 2026-11-25, look first): standard's top zoom
 * takes the plain rule too, 310.62 on a 282.38 measure, until the phone measures PSS with the wave 5 art.
 */
function entry(quality: QualityLevel) {
  const { steps, hysteresis } = content.mapMeta.zoom;
  const top = steps.length - 1;
  // the top level's detail zone: 1.25 viewports of the span it holds, centred on the scene
  const span = (steps[top - 1] ?? 1) * (1 - hysteresis);
  const [w, h] = [(1.25 * ENV.viewport.w) / span, (1.25 * ENV.viewport.h) / span];
  const reports: { zoom: number; r: BudgetReport }[] = [];
  for (const n of LEVELS)
    for (const light of LIGHTS) {
      const { scene, plan } = firstWave(n, light, quality);
      const zone = {
        x: scene.bounds.x + scene.bounds.w / 2 - w / 2,
        y: scene.bounds.y + scene.bounds.h / 2 - h / 2,
        w,
        h,
      };
      for (let zoomLevel = 0; zoomLevel <= top; zoomLevel++)
        reports.push({
          zoom: zoomLevel,
          r: budget(
            scene,
            plan,
            quality,
            { light, ...ENV, zoomLevel, zone, villageLevel: n },
            content,
          ),
        });
    }
  const [firstReport] = reports;
  if (!firstReport) throw new Error("no zoom level");
  const first = firstReport.r;
  const maxOf = (k: keyof BudgetReport["lines"], of = reports) =>
    Math.max(...of.map(({ r }) => r.lines[k].value));
  const lines: Record<string, BudgetLine & { perZoom?: BudgetLine[] }> = Object.fromEntries(
    Object.keys(first.lines)
      .filter((key) => key !== "decodedMb")
      .map((key) => {
        const k = key as keyof BudgetReport["lines"];
        const value = maxOf(k);
        const ceiling = first.lines[k].ceiling;
        return [k, { value, ceiling, ok: value <= ceiling }];
      }),
  );
  const perZoom = steps.map((_, zoom) => {
    const value = maxOf(
      "decodedMb",
      reports.filter((x) => x.zoom === zoom),
    );
    const ceiling = content.mapMeta.quality[quality].decodedMb[zoom] ?? 0;
    return { value, ceiling, ok: value <= ceiling };
  });
  const worst = perZoom.reduce((a, b) => (b.value > a.value ? b : a));
  // the line is ok only when every zoom is: the worst value is not always the worst margin
  lines.decodedMb = { ...worst, ok: perZoom.every((z) => z.ok), perZoom };
  return {
    quality,
    ok: Object.values(lines).every((l) => l.ok) && perZoom.every((l) => l.ok),
    lines,
    notCounted: first.notCounted,
  };
}

/** `budget [--quality rich|standard|lite|all] [--json]`. */
export function runBudget(argv: readonly string[]): Result {
  const asJson = argv.includes("--json");
  const parsed = flagsOf(argv, ["--quality"]);
  const failed = flagError(parsed, asJson, LIST, "budget");
  if (failed) return failed;
  const quality = parsed.values.get("--quality") ?? "standard";
  const picked = quality === "all" ? QUALITIES : QUALITIES.filter((q) => q === quality);
  if (picked.length === 0) return bad("quality", `${QUALITIES.join(" | ")} | all`, quality, asJson);
  const budgets = picked.map(entry);
  const ok = budgets.every((b) => b.ok);
  const stdout = line({
    ok,
    env: ENV,
    plan: { day: 1, wave: 0, levels: LEVELS },
    budgets,
    shipped: shippedBytes(),
  });
  return { code: ok ? 0 : 1, stdout, stderr: "" };
}
