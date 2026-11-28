import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// SPEC "Rules that pay" 1: `contentFit` is `contain` or `cover`, never `fill` (it stretches the
// painting off its own aspect, and the decode size rule assumes an aspect-kept scale).
const ROOT = join(__dirname, "..");
// Any `fill` literal on a line that sets contentFit: a prop, a key (quoted or not), a ternary arm.
const FILL = /contentFit\b[^\n]*["'`]fill["'`]/g;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

function fillSites(text: string): number[] {
  return [...text.matchAll(FILL)].map((m) => text.slice(0, m.index).split("\n").length);
}

test("the pattern catches every spelling of fill", () => {
  expect(fillSites('<Image contentFit="fill" />')).toEqual([1]);
  expect(fillSites("a\n<Image contentFit={'fill'} />")).toEqual([2]);
  expect(fillSites('const s = { contentFit: "fill" };')).toEqual([1]);
  expect(fillSites('const s = { "contentFit": "fill" };')).toEqual([1]);
  expect(fillSites('<Image contentFit={big ? "fill" : "cover"} />')).toEqual([1]);
  expect(fillSites('<Image contentFit="contain" /> { contentFit: "cover" }')).toEqual([]);
});

test("no contentFit fill under components/", () => {
  const files = sources(join(ROOT, "components"));
  expect(files.length).toBeGreaterThan(100);
  const sites = files.flatMap((f) =>
    fillSites(readFileSync(f, "utf8")).map((line) => `${relative(ROOT, f)}:${line}`),
  );
  expect(sites).toEqual([]);
});
