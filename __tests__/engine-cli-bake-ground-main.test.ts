/** @jest-environment node */
// tools/engine/bake-ground-main.ts (the bake half of `npm run content`) and bake-ground-worker.ts (one level of it),
// run as node runs them, at import. fs and every stage are replaced, so nothing reaches the repo: what is checked is
// the stage order, which levels go to children, what is written, and that only orphans are deleted.
const mockLog: string[] = [];
const mockState = { kept: true, jobs: 1, files: {} as Record<string, string[]> };
const mockStep = (name: string) =>
  jest.fn(() => {
    mockLog.push(name);
  });

jest.mock("node:fs", () => ({
  mkdirSync: jest.fn(),
  readdirSync: jest.fn((d: string) => mockState.files[d.split("/").at(-1) ?? ""] ?? []),
  readFileSync: jest.fn(() => "{}"),
  rmSync: jest.fn((p: string) => mockLog.push(`rm ${p.split("/").at(-1)}`)),
  writeFileSync: jest.fn((p: string) => mockLog.push(`write ${p.split("/").at(-1)}`)),
}));
jest.mock("../content/village/generated/index.node", () => ({}));
jest.mock("@/src/engine/scene/square", () => ({ maxLevel: () => 2 }));
jest.mock("@/tools/engine/bake-cache", () => ({
  bakeJobs: () => mockState.jobs,
  inChildren: jest.fn((_cmd: string[], levels: string[], jobs: number) =>
    mockLog.push(`children ${levels.join(",")} x${jobs}`),
  ),
  isKept: () => mockState.kept,
  lap: jest.fn((label: string, t: number) => {
    mockLog.push(`lap ${label}`);
    return t;
  }),
}));
jest.mock("@/tools/engine/decor-recede", () => ({ recedeDecorArt: mockStep("recede") }));
jest.mock("@/tools/engine/ground-night", () => ({ regradeNightArt: mockStep("regrade") }));
jest.mock("@/tools/engine/plate-light", () => ({ lightPlates: mockStep("plates") }));
jest.mock("@/tools/engine/plinth", () => ({ groundPlinths: mockStep("plinths") }));
jest.mock("@/tools/engine/generate-app", () => ({
  APP_PATH: "app.ts",
  DEV_PATH: "dev.ts",
  generateAppIndex: jest.fn(() => "app"),
  generateDevIndex: jest.fn(() => "dev"),
}));
jest.mock("@/tools/engine/generate-ground-raster", () => ({
  GROUND_RASTER_DIR: "raster",
  bakeGroundCached: jest.fn((level: number, light: string, inChild?: boolean) => {
    mockLog.push(`bake ${level}-${light} ${inChild ? "child" : "here"}`);
    return [{ hash: `h${level}${light}`, bytes: Buffer.from("x") }];
  }),
  generateGroundRasterModules: jest.fn(() => ({ "gen/ground.ts": "m" })),
  groundKey: (level: number, light: string) => `${level}-${light}`,
}));
jest.mock("@/tools/engine/generate-skirts", () => ({
  SKIRTS_DIR: "skirts",
  bakeSkirts: jest.fn(() => [
    {
      entity: "e",
      day: { hash: "sd", bytes: Buffer.from("d") },
      night: { hash: "sn", bytes: Buffer.from("n") },
    },
  ]),
  generateSkirtModules: jest.fn(() => ({ "gen/skirts.ts": "m" })),
  skirtsConfigOf: jest.fn(() => ({})),
  skirtsToBake: jest.fn(() => []),
  withSkirtProvenance: jest.fn((m: unknown) => m),
}));
jest.mock("@/tools/engine/provenance", () => ({
  mergeProvenance: jest.fn((a: unknown) => a),
  provenanceText: jest.fn(() => "{}"),
  readFolders: jest.fn(() => ({})),
}));

const entry = () => jest.isolateModules(() => require("@/tools/engine/bake-ground-main"));
beforeEach(() => {
  mockLog.length = 0;
  Object.assign(mockState, { kept: true, jobs: 1, files: {} });
});

test("grades the night art first, bakes every level in both lights, then the skirts, plinths, indexes and ledger", () => {
  entry();
  expect(mockLog.filter((l) => !l.startsWith("lap") && !l.startsWith("write")).slice(0, 4)).toEqual(
    ["recede", "regrade", "plates", "bake 1-day here"],
  );
  expect(mockLog.filter((l) => l.startsWith("bake"))).toEqual([
    "bake 1-day here",
    "bake 1-night here",
    "bake 2-day here",
    "bake 2-night here",
  ]);
  expect(mockLog.indexOf("plinths")).toBeGreaterThan(mockLog.indexOf("lap skirts"));
  expect(mockLog).toEqual(
    expect.arrayContaining([
      "write h1day.webp",
      "write sd.webp",
      "write ground.ts",
      "write skirts.ts",
      "write app.ts",
      "write dev.ts",
      "write provenance.json",
    ]),
  );
  expect(mockLog.some((l) => l.startsWith("children"))).toBe(false);
  expect(mockLog.at(-1)).toBe("lap indexes and ledger");
});

test("levels with an output not kept go to children when there are jobs for them, and the parent reads them back", () => {
  Object.assign(mockState, { kept: false, jobs: 3 });
  entry();
  expect(mockLog).toContain("children 1,2 x3");
  expect(mockLog).toContain("bake 1-day child");
  expect(mockLog).toContain("lap ground raster (2 of 2 levels baked, 3 jobs)");
});

test("one missing level, or one job, is baked in place", () => {
  Object.assign(mockState, { kept: false, jobs: 1 });
  entry();
  expect(mockLog.some((l) => l.startsWith("children"))).toBe(false);
  expect(mockLog).toContain("bake 2-night here");
  expect(mockLog).toContain("lap ground raster (2 of 2 levels baked, 1 jobs)");
});

test("deletes the orphans of the raster and skirt folders, never what the run produced", () => {
  mockState.files = {
    raster: ["h1day.webp", "ground.ts", "old.webp"],
    skirts: ["sd.webp", "sn.webp", "skirts.ts", "stale.webp"],
  };
  entry();
  expect(mockLog.filter((l) => l.startsWith("rm")).sort()).toEqual([
    "rm old.webp",
    "rm stale.webp",
  ]);
});

describe("bake-ground-worker", () => {
  const worker = (arg: string | undefined) => {
    const argv = process.argv;
    process.argv = [argv[0] ?? "", "worker", ...(arg === undefined ? [] : [arg])];
    try {
      jest.isolateModules(() => require("@/tools/engine/bake-ground-worker"));
    } finally {
      process.argv = argv;
    }
  };

  test("bakes its level in both lights, in the cache", () => {
    worker("4");
    expect(mockLog).toEqual(["bake 4-day here", "bake 4-night here"]);
  });

  test.each([undefined, "0", "x", "1.5"])("no level (%s) is refused", (arg) => {
    expect(() => worker(arg)).toThrow("bake-ground-worker: no level in");
    expect(mockLog).toEqual([]);
  });
});
