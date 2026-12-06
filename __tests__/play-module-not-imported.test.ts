import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const SKIP = new Set(["node_modules", "android", "modules", ".git", ".claude", "coverage"]);
const EXT = /\.(tsx?|jsx?|mjs|cjs)$/;
const IMPORT = /(?:from|import|require)\s*\(?\s*["'](?:@\/)?modules\/bati-play(?:\/[^"']*)?["']/;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return SKIP.has(e.name) ? [] : files(path.join(dir, e.name));
    return EXT.test(e.name) ? [path.join(dir, e.name)] : [];
  });
}

// modules/bati-play is a clone of Guiforge/bati-play that only the play build makes (release.yml):
// everywhere else the folder does not exist, so a static import would break Metro there.
test("nothing outside modules/ imports the Play module's folder", () => {
  const self = path.basename(__filename);
  const offenders = files(ROOT)
    .filter((f) => path.basename(f) !== self)
    .filter((f) => IMPORT.test(fs.readFileSync(f, "utf8")))
    .map((f) => path.relative(ROOT, f));
  expect(offenders).toEqual([]);
});

test("the guard recognises both spellings", () => {
  expect(IMPORT.test('import x from "@/modules/bati-play"')).toBe(true);
  expect(IMPORT.test("require('modules/bati-play/index')")).toBe(true);
  expect(IMPORT.test('import x from "@/modules/bati-reminders"')).toBe(false);
});

test("only the play build fetches the module, and the foss build refuses it", () => {
  const release = fs.readFileSync(path.join(ROOT, ".github", "workflows", "release.yml"), "utf8");
  expect(release).toMatch(
    /name: Fetch the Play module\n\s+if: matrix\.variant == 'play'\n\s+uses: actions\/checkout@/,
  );
  expect(release).toMatch(
    /name: No Play module in the foss build\n\s+if: matrix\.variant == 'foss'/,
  );
  expect(release).toMatch(/PLAY_MODULE_REF: [0-9a-f]{40}$/m);
});
