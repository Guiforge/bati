// The loading preview (tools/engine/generate-preview.ts): each level's map drawn small by the png renderer,
// encoded as webp, and served by a literal require per level and light.
import { bakePreviews, generatePreviewModule, PREVIEW_DIR } from "@/tools/engine/generate-preview";
import { renderInstalled } from "@/tools/engine/png/index";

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
