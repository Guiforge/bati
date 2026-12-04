/** @jest-environment node */
// tools/engine/bake-cache.ts's store and its children, on a cache folder of its own (ENGINE_CACHE in os.tmpdir()): an
// output kept under a key comes back byte for byte, a full bake never reads it, a failing child throws.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  bakeJobs,
  bakeKey,
  cached,
  codecInChildren,
  fileDigest,
  inChildren,
  isKept,
  keep,
  lap,
  lookup,
} from "@/tools/engine/bake-cache";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "engine-bake-store-"));
const env = { ...process.env };
beforeEach(() => {
  process.env.ENGINE_CACHE = dir;
  delete process.env.BATI_BAKE_FULL;
  delete process.env.BATI_BAKE_JOBS;
});
afterEach(() => {
  for (const k of ["ENGINE_CACHE", "BATI_BAKE_FULL", "BATI_BAKE_JOBS"]) {
    const v = env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("the store", () => {
  const out = { meta: { n: 2 }, files: [Buffer.from("one"), Buffer.from([0, 255, 7])] };

  test("keeps an output and hands back the same bytes and meta", () => {
    const key = bakeKey("store-roundtrip", 1);
    expect(isKept(key)).toBe(false);
    expect(lookup(key)).toBeNull();
    expect(keep(key, out)).toBe(out);
    expect(isKept(key)).toBe(true);
    expect(lookup(key)).toEqual(out);
    // rewritten under the same key: replaced whole, no half entry beside it
    keep(key, { meta: null, files: [] });
    expect(lookup(key)).toEqual({ meta: null, files: [] });
    expect(fs.readdirSync(path.join(dir, "bake", key.slice(0, 2)))).toEqual([key]);
  });

  test("a key moves with its parts and its stage", () => {
    expect(bakeKey("a", 1)).toBe(bakeKey("a", 1));
    expect(bakeKey("a", 1)).not.toBe(bakeKey("a", 2));
    expect(bakeKey("a", 1)).not.toBe(bakeKey("b", 1));
  });

  test("cached runs once and then reads; a full bake runs again unless `fresh`", () => {
    const key = bakeKey("store-cached");
    const run = jest.fn(() => out);
    expect(cached(key, run)).toEqual(out);
    expect(cached(key, run)).toEqual(out);
    expect(run).toHaveBeenCalledTimes(1);
    process.env.BATI_BAKE_FULL = "1";
    expect(isKept(key)).toBe(false);
    expect(lookup(key)).toBeNull();
    expect(lookup(key, true)).toEqual(out);
    cached(key, run);
    expect(run).toHaveBeenCalledTimes(2);
    expect(cached(key, run, true)).toEqual(out);
    expect(run).toHaveBeenCalledTimes(2);
  });

  test("fileDigest hashes a repo file's bytes, null when it is absent", () => {
    expect(fileDigest("package.json")).toMatch(/^[0-9a-f]{64}$/);
    expect(fileDigest("package.json")).toBe(fileDigest("package.json"));
    expect(fileDigest("no/such/file.webp")).toBeNull();
  });
});

describe("bakeJobs", () => {
  test("defaults to 6 and reads BATI_BAKE_JOBS", () => {
    expect(bakeJobs()).toBe(6);
    process.env.BATI_BAKE_JOBS = "3";
    expect(bakeJobs()).toBe(3);
  });

  test.each(["0", "-1", "1.5", "many"])("BATI_BAKE_JOBS=%s is refused", (v) => {
    process.env.BATI_BAKE_JOBS = v;
    expect(() => bakeJobs()).toThrow(`BATI_BAKE_JOBS=${v}: a whole number from 1`);
  });
});

describe("children", () => {
  // each child writes a file named by its arguments, in groups of `per`
  const writer = [
    process.execPath,
    "-e",
    `const a=process.argv.slice(1);require('fs').writeFileSync(${JSON.stringify(`${dir}/child-`)}+a[0],a.join(','))`,
  ];

  test("runs the command over the arguments, `per` of them a child", () => {
    inChildren(writer, ["a", "b", "c", "d"], 2, 2);
    expect(fs.readFileSync(path.join(dir, "child-a"), "utf8")).toBe("a,b");
    expect(fs.readFileSync(path.join(dir, "child-c"), "utf8")).toBe("c,d");
  });

  test("no arguments, no child", () => {
    expect(() => inChildren([process.execPath, "-e", "process.exit(9)"], [], 2)).not.toThrow();
    expect(() => codecInChildren(["no-such-command"], [])).not.toThrow();
  });

  test("a child that fails fails the call", () => {
    expect(() => inChildren([process.execPath, "-e", "process.exit(3)"], ["x"], 1)).toThrow();
  });
});

test("lap says the stage and its seconds on stderr and returns now", () => {
  const err = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const now = lap("a stage", performance.now() - 2500);
  expect(err).toHaveBeenCalledWith(expect.stringMatching(/^bake: a stage 2\.[5-9] s$/));
  expect(now).toBeGreaterThan(0);
  err.mockRestore();
});
