/** @jest-environment node */
// tools/engine/content-main.ts, the entry of `npm run content`, run as node runs it (at import). Every writer and the
// bake are replaced, fs included, so nothing here can reach the repo: what is checked is the order the entry follows,
// what it refuses before writing, and what it hands the bake child.
const mockLog: string[] = [];
const mockGen = (name: string) => jest.fn(() => ({ [`out/${name}.ts`]: `// ${name}` }));

jest.mock("node:fs", () => ({
  mkdirSync: jest.fn((p: string) => mockLog.push(`mkdir ${p}`)),
  writeFileSync: jest.fn((p: string) => mockLog.push(`write ${p}`)),
}));
jest.mock("node:child_process", () => ({
  execFileSync: jest.fn((_bin: string, args: string[]) => mockLog.push(`exec ${args.at(-1)}`)),
}));
jest.mock("@/tools/engine/bake-cache", () => ({
  lap: jest.fn((label: string, t: number) => {
    mockLog.push(`lap ${label}`);
    return t;
  }),
}));
jest.mock("@/tools/engine/trophy-light", () => ({
  bakeOneLight: jest.fn(() => mockLog.push("relight")),
}));
jest.mock("@/tools/engine/generate-ground-raster", () => ({
  renderMissing: jest.fn(() => null),
}));
jest.mock("@/tools/engine/generate", () => ({
  BUILDINGS_DIR: "b",
  CAST_PATH: "cast.ts",
  CONFIG_PATH: "config.ts",
  INDEX_PATH: "dir/index.ts",
  KINDS_DIR: "k",
  MAP_DIR: "m",
  generateBuildingModules: mockGen("buildings"),
  generateCast: jest.fn(() => "cast"),
  generateConfigModule: jest.fn(() => "config"),
  generateKindModules: mockGen("kinds"),
  generateMapModules: mockGen("map"),
  generateNodeIndex: jest.fn(() => "index"),
}));
jest.mock("@/tools/engine/generate-fields", () => ({
  FIELDS_DIR: "f",
  generateFieldModules: mockGen("fields"),
}));
jest.mock("@/tools/engine/generate-ground", () => ({
  GROUND_DIR: "g",
  generateGroundModules: mockGen("ground"),
}));
jest.mock("@/tools/engine/generate-masks", () => ({
  MASKS_DIR: "mk",
  generateMaskModules: mockGen("masks"),
}));
jest.mock("@/tools/engine/generate-order", () => ({
  ORDER_DIR: "o",
  generateOrderModules: mockGen("order"),
}));
jest.mock("@/tools/engine/generate-roads", () => ({
  ROADS_DIR: "r",
  generateRoadModules: mockGen("roads"),
}));
jest.mock("@/tools/engine/generate-shadows", () => ({
  SHADOWS_DIR: "s",
  generateShadowModules: mockGen("shadows"),
}));

const entry = () => jest.isolateModules(() => require("@/tools/engine/content-main"));
const env = { ...process.env };
beforeEach(() => {
  mockLog.length = 0;
  jest.restoreAllMocks();
});
afterEach(() => {
  process.env = { ...env };
});

test("writes the node index, the config and the cast first, then every module family, then bakes in a child", () => {
  delete process.env.ENGINE_CACHE;
  entry();
  const writes = mockLog.filter((l) => l.startsWith("write"));
  expect(writes.slice(0, 3).map((w) => w.split("/").at(-1))).toEqual([
    "index.ts",
    "config.ts",
    "cast.ts",
  ]);
  for (const name of [
    "map",
    "kinds",
    "ground",
    "fields",
    "shadows",
    "roads",
    "masks",
    "buildings",
    "order",
  ])
    expect(mockLog.some((l) => l.endsWith(`out/${name}.ts`))).toBe(true);
  expect(mockLog[0]).toBe("relight");
  const exec = mockLog.findIndex((l) => l.startsWith("exec"));
  expect(mockLog[exec]).toMatch(/bake-ground-main\.ts$/);
  // the loading previews draw the baked map, so their child starts last
  expect(mockLog.slice(-2)).toEqual([
    "lap bake child",
    expect.stringMatching(/^exec .*bake-preview-main\.ts$/),
  ]);
  // the modules are all written before the child that imports them starts
  expect(mockLog.slice(exec).some((l) => l.startsWith("write"))).toBe(false);
});

test("refuses before writing anything when the renderer is missing", () => {
  const { renderMissing } = jest.requireMock("@/tools/engine/generate-ground-raster");
  renderMissing.mockReturnValueOnce("render libraries are not installed");
  const err = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const exit = jest.spyOn(process, "exit").mockImplementation((() => {
    throw new Error("exit");
  }) as never);
  expect(entry).toThrow("exit");
  expect(exit).toHaveBeenCalledWith(1);
  expect(err).toHaveBeenCalledWith("render libraries are not installed");
  expect(mockLog).toEqual([]);
});

test("warns when the bake cache sits on /tmp, and only then", () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  process.env.ENGINE_CACHE = "/tmp/task";
  entry();
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("ENGINE_CACHE=/tmp/task is on /tmp"));
  warn.mockClear();
  process.env.ENGINE_CACHE = "/home/x/.cache/bati-engine/t";
  entry();
  expect(warn).not.toHaveBeenCalled();
});
