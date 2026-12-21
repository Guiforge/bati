// The loading preview (tools/engine/generate-preview.ts): each level's map drawn small by the png renderer,
// encoded as webp, and served by a literal require per level and light.
import fs from "node:fs";
import path from "node:path";
import {
  bakeFeastImages,
  bakePreviews,
  checkFeastBudget,
  FEAST_BUDGET,
  FEAST_SCALE,
  generateFeastModule,
  generatePreviewModule,
  PREVIEW_DIR,
} from "@/tools/engine/generate-preview";
import { renderInstalled } from "@/tools/engine/png/index";
import { previewScene } from "@/tools/engine/run";

// Draws and encodes, which CI runs once the render libraries are installed.
const withRender = renderInstalled() ? it : it.skip;

withRender(
  "draws level 1 in both lights as small webp images named by their content",
  () => {
    const previews = bakePreviews(1);
    expect(previews.map((p) => p.name)).toEqual(["01-day", "01-night"]);
    for (const p of previews) {
      expect(p.bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
      expect(p.bytes.length).toBeLessThan(16_000);
      expect(p.hash).toMatch(/^[0-9a-f]{16}$/);
    }
    // day and night are two different pictures
    expect(previews[0]?.hash).not.toBe(previews[1]?.hash);
  },
  120_000,
);

it("serves each level and light by a literal require, and nothing for the others", () => {
  const module = generatePreviewModule([
    { name: "03-night", hash: "abcdef0123456789", bytes: Buffer.alloc(0) },
  ]);
  const text = module[`${PREVIEW_DIR}/index.ts`];
  expect(text).toContain('case "3-night":');
  expect(text).toContain('require("./abcdef0123456789.webp")');
  expect(text).toContain("return null;");
});

it("serves the feast image of a level by a literal require, and nothing for the others", () => {
  const text = generateFeastModule([
    { name: "03-feast", hash: "abcdef0123456789", bytes: Buffer.alloc(0) },
  ])[`${PREVIEW_DIR}/feast.ts`];
  expect(text).toContain("case 3:");
  expect(text).toContain('require("./abcdef0123456789.webp")');
  expect(text).toContain("return null;");
});

it("the committed feast images cover levels 1 to 12 and weigh at most the budget together", () => {
  const text = fs.readFileSync(path.join(__dirname, "..", PREVIEW_DIR, "feast.ts"), "utf8");
  let total = 0;
  for (let level = 1; level <= 12; level++) {
    const file = new RegExp(
      `case ${level}:\\s+return require\\("\\./([0-9a-f]{16})\\.webp"\\)`,
    ).exec(text)?.[1];
    expect(file).toBeDefined();
    total += fs.statSync(path.join(__dirname, "..", PREVIEW_DIR, `${file}.webp`)).size;
  }
  expect(total).toBeLessThanOrEqual(FEAST_BUDGET);
});

withRender(
  "draws a level's feast image in day light, wider than a preview and inside its share of the budget",
  () => {
    const [feast] = bakeFeastImages(1);
    expect(feast?.name).toBe("01-feast");
    expect(feast?.bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
    expect(feast?.bytes.length).toBeLessThan(FEAST_BUDGET / 12);
  },
  120_000,
);

it("a feast scene carries no overlay entity (rank plaques, badges), the map's does", () => {
  const kinds = (overlays: boolean) =>
    Object.values(previewScene(6, "day", FEAST_SCALE, overlays).drawn.scene.layers)
      .flat()
      .filter((e) => e.kind === "overlay");
  expect(kinds(true).length).toBeGreaterThan(0);
  expect(kinds(false)).toEqual([]);
});

it("refuses feast images that weigh more than the budget together", () => {
  const image = (n: number) => ({ name: "01-feast", hash: "x", bytes: Buffer.alloc(n) });
  expect(() => checkFeastBudget([image(FEAST_BUDGET), image(0)])).not.toThrow();
  expect(() => checkFeastBudget([image(FEAST_BUDGET), image(1)])).toThrow(/over/);
});
