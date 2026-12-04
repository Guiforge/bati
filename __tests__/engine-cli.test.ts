/** @jest-environment node */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const run = (...args: string[]) => {
  const r = spawnSync("npm", ["run", "-s", "engine", "--", ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    timeout: 120_000,
  });
  return { status: r.status, out: r.stdout ?? "" };
};
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

test("schema --json exits 0 and prints the twenty-two kinds, byte-stable", () => {
  const a = run("schema", "--json");
  const b = run("schema", "--json");
  expect(a.status).toBe(0);
  expect(JSON.parse(a.out)).toEqual({
    kinds: [
      "actor",
      "ambiances",
      "art",
      "building",
      "decor",
      "dressing",
      "effects",
      "families",
      "ground-paint",
      "hand",
      "layout",
      "legacy-ids",
      "licences",
      "life",
      "placements",
      "places",
      "quality",
      "roads",
      "square",
      "styles",
      "trade",
      "water",
    ],
  });
  expect(sha(b.out)).toBe(sha(a.out));
}, 240_000);

test("validate --json exits 0 with ok true", () => {
  const r = run("validate", "--json");
  expect(r.status).toBe(0);
  expect(JSON.parse(r.out).ok).toBe(true);
}, 120_000);

test("an unknown command exits 2", () => {
  expect(run("nosuch", "--json").status).toBe(2);
}, 120_000);

// Bad input: exit 2 and one JSON envelope on stdout (SPEC.md, Agent tooling, The CLI).
const bad = (out: string) => {
  const j = JSON.parse(out);
  expect(j.ok).toBe(false);
  expect(j.errors.length).toBeGreaterThan(0);
  for (const e of j.errors) {
    expect(typeof e.path).toBe("string");
    expect(typeof e.expected).toBe("string");
    expect(e).toHaveProperty("found");
  }
};

test("schema forge --json exits 2 with an envelope", () => {
  const r = run("schema", "forge", "--json");
  expect(r.status).toBe(2);
  bad(r.out);
}, 120_000);

test("validate content/nonexistent --json exits 2 with an envelope", () => {
  const r = run("validate", "content/nonexistent", "--json");
  expect(r.status).toBe(2);
  bad(r.out);
}, 120_000);

test("an unknown command prints the envelope on stdout", () => {
  const r = run("nosuch", "--json");
  expect(r.status).toBe(2);
  bad(r.out);
}, 120_000);

test("--json before the command behaves like after it", () => {
  const r = run("--json", "schema");
  expect(r.status).toBe(0);
  expect(JSON.parse(r.out).kinds).toHaveLength(22);
}, 120_000);

// Audit round 2: unknown flags and extra arguments are bad input, never silently dropped.
test("an unknown flag exits 2 with the envelope", () => {
  const r = run("schema", "--jsn");
  expect(r.status).toBe(2);
  const j = JSON.parse(r.out);
  expect(j.ok).toBe(false);
  expect(j.errors[0].found).toBe("--jsn");
}, 120_000);

test("an extra argument exits 2 with the envelope", () => {
  const r = run("validate", ".", "extra", "--json");
  expect(r.status).toBe(2);
  const j = JSON.parse(r.out);
  expect(j.ok).toBe(false);
  expect(j.errors[0].found).toBe("extra");
}, 120_000);

test("validate --json -x reports -x as an unknown flag, not a path", () => {
  const r = run("validate", "--json", "-x");
  expect(r.status).toBe(2);
  const e = JSON.parse(r.out).errors[0];
  expect(e.found).toBe("-x");
  expect(e.path).not.toBe("path");
}, 120_000);
