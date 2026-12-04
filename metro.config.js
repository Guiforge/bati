const { getDefaultConfig } = require("expo/metro-config");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add .sql extension for Drizzle migrations
config.resolver.sourceExts.push("sql");

// Add .mjs extension for ESM module resolution (fixes Tamagui parsing issues)
// https://github.com/expo/expo/issues/23180
config.resolver.sourceExts.push("mjs");

// expo-sqlite's web backend (wa-sqlite) imports its WASM binary directly; Metro doesn't
// treat .wasm as an asset by default, so web bundling fails to resolve it without this.
config.resolver.assetExts.push("wasm");

// The village ambience (assets/sounds/village/) ships as Ogg Vorbis, which Expo's defaults
// leave out of assetExts (mp3 and wav only): jest never sees it, the release bundle fails.
config.resolver.assetExts.push("ogg");

// Generated indexes (docs/architecture/engine/SPEC.md): components/village/engine/content.ts
// imports index.app.ts, which tsc and published bundles see. Dev, `.perf` and atelier bundles get
// index.dev.ts, with the blockout mock-ups. The `.perf` build has no variable of its own
// (constants/isoPoc.ts), so `npm run android:release` sets BATI_CONTENT=dev for Gradle's bundling
// and reruns the bundle task, which does not track the variable. `expo start --no-dev` mimics a
// release and gets the app index. Only content.ts may use the relative import string: jest maps it
// to index.dev wherever it appears.
const atelier = Boolean(process.env.ATELIER_WEB);
const devContent =
  atelier || process.env.BATI_CONTENT === "dev" || process.env.NODE_ENV !== "production";
const appIndex = "../../../content/village/generated/index.app";
const devIndex = `${__dirname}/content/village/generated/index.dev.ts`;

// The atelier's web map (scripts/atelier/web): no database in the browser.
const stubs = `${__dirname}/scripts/atelier/web`;
const atelierStub = (ctx, name) => {
  if (/\/db\/[^/]*$/.test(ctx.originModulePath) && name === "./client") return `${stubs}/db-client-stub.ts`;
  if (name === "@/db/client") return `${stubs}/db-client-stub.ts`;
  if (name === "react-native-android-widget" || name === "./src/widget") return `${stubs}/widget-stub.ts`;
  if (name === "./ColorTintFilter" && ctx.originModulePath.includes("expo-image")) return `${stubs}/expo-image-tint.js`;
  if (name === "react-native-svg" && !ctx.originModulePath.endsWith("svg-stub.tsx")) return `${stubs}/svg-stub.tsx`;
  if (name === "@tamagui/animations-react-native") return `${stubs}/tamagui-animations-stub.ts`;
  return undefined;
};

config.resolver.resolveRequest = (ctx, name, platform) => {
  if (devContent && name === appIndex && /components[\\/]village[\\/]engine[\\/]content\.ts$/.test(ctx.originModulePath))
    return { type: "sourceFile", filePath: devIndex };
  const stub = atelier ? atelierStub(ctx, name) : undefined;
  if (stub) return { type: "sourceFile", filePath: stub };
  return ctx.resolveRequest(ctx, name, platform);
};

module.exports = config;
