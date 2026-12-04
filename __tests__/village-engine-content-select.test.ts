/** @jest-environment node */

import { join } from "node:path";
import * as door from "@/components/village/engine/content";
import {
  art,
  fieldsAt,
  groundAt,
  shadowsOf,
  staticOrder,
} from "@/components/village/engine/content";
import * as appIndex from "@/content/village/generated/index.app";

const root = join(__dirname, "..");
const contentTs = join(root, "components/village/engine/content.ts");
const importString = "../../../content/village/generated/index.app";
const KEYS = ["ATELIER_WEB", "BATI_CONTENT", "NODE_ENV"] as const;

type Resolution = { type: string; filePath?: string };
type Resolve = (ctx: object, name: string, platform: string | null) => Resolution;

/** metro.config.js loaded under `env`, its resolver called the way Metro does. */
function resolveUnder(
  env: Partial<Record<(typeof KEYS)[number], string>>,
  name: string,
  origin = contentTs,
) {
  const vars: Record<string, string | undefined> = process.env;
  const saved = KEYS.map((k) => [k, vars[k]] as const);
  for (const k of KEYS) delete vars[k];
  Object.assign(vars, env);
  try {
    let resolve: Resolve | undefined;
    jest.isolateModules(() => {
      resolve = (
        require(join(root, "metro.config.js")) as { resolver: { resolveRequest: Resolve } }
      ).resolver.resolveRequest;
    });
    if (!resolve) throw new Error("metro.config.js has no resolveRequest");
    const fallback = { type: "fallback" };
    return resolve({ originModulePath: origin, resolveRequest: () => fallback }, name, "android");
  } finally {
    for (const [k, v] of saved) {
      if (v === undefined) delete vars[k];
      else vars[k] = v;
    }
  }
}

const devFile = join(root, "content/village/generated/index.dev.ts");

describe("metro picks the content index at build time", () => {
  test.each([{ NODE_ENV: "production" }, { NODE_ENV: "production", BATI_CONTENT: "app" }])(
    "a production bundle alone gets index.app.ts (Metro's own resolution): %o",
    (env) => {
      expect(resolveUnder(env, importString)).toEqual({ type: "fallback" });
    },
  );

  test.each([
    ["ATELIER_WEB=1", { ATELIER_WEB: "1", NODE_ENV: "production" }],
    ["ATELIER_WEB=1 in a dev bundle", { ATELIER_WEB: "1", NODE_ENV: "development" }],
    ["BATI_CONTENT=dev (the .perf build)", { BATI_CONTENT: "dev", NODE_ENV: "production" }],
    ["NODE_ENV=development", { NODE_ENV: "development" }],
  ])("%s gets index.dev.ts", (_label, env) => {
    expect(resolveUnder(env, importString)).toEqual({ type: "sourceFile", filePath: devFile });
  });

  test("the redirect touches only content.ts's import", () => {
    const other = join(root, "components/village/engine/kinds/index.ts");
    expect(resolveUnder({ NODE_ENV: "development" }, importString, other)).toEqual({
      type: "fallback",
    });
    expect(
      resolveUnder({ NODE_ENV: "development" }, "@/content/village/generated/index.app"),
    ).toEqual({
      type: "fallback",
    });
  });

  const stub = (file: string) => join(root, "scripts/atelier/web", file);
  test.each([
    ["@/db/client", contentTs, "db-client-stub.ts"],
    ["./client", join(root, "db/village.ts"), "db-client-stub.ts"],
    ["react-native-android-widget", contentTs, "widget-stub.ts"],
    ["./src/widget", contentTs, "widget-stub.ts"],
    [
      "./ColorTintFilter",
      join(root, "node_modules/expo-image/build/Image.js"),
      "expo-image-tint.js",
    ],
    ["react-native-svg", contentTs, "svg-stub.tsx"],
    ["@tamagui/animations-react-native", contentTs, "tamagui-animations-stub.ts"],
  ])("the atelier stub for %s applies under ATELIER_WEB, and only there", (name, origin, file) => {
    expect(resolveUnder({ ATELIER_WEB: "1" }, name, origin)).toEqual({
      type: "sourceFile",
      filePath: stub(file),
    });
    expect(resolveUnder({ NODE_ENV: "development" }, name, origin)).toEqual({ type: "fallback" });
  });

  test("svg-stub.tsx itself reaches the real react-native-svg", () => {
    expect(resolveUnder({ ATELIER_WEB: "1" }, "react-native-svg", stub("svg-stub.tsx"))).toEqual({
      type: "fallback",
    });
  });
});

describe("under jest, content.ts is the dev index", () => {
  test("art.buildings is index.dev's and is not empty", () => {
    const dev = jest.requireActual<typeof import("@/content/village/generated/index.dev")>(
      "@/content/village/generated/index.dev",
    );
    expect(art.buildings).toBe(dev.art.buildings);
    expect(Object.keys(art.buildings).length).toBeGreaterThan(0);
    expect(art).not.toBe(appIndex.art);
  });

  test.each([
    ["shadowsOf", shadowsOf],
    ["staticOrder", staticOrder],
    ["groundAt", groundAt],
    ["fieldsAt", fieldsAt],
  ])("%s is exported", (_name, accessor) => {
    expect(typeof accessor).toBe("function");
  });
});

describe("the content door", () => {
  test("exports groundRasterAt, whose level 1 day tiles carry a source", () => {
    const x = door as unknown as {
      groundRasterAt?: (l: number, light: "day" | "night") => { tiles: { source?: unknown }[] };
    };
    expect(x.groundRasterAt?.(1, "day").tiles[0]?.source).toBeDefined();
  });
});
