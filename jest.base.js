// What the app's run (jest.config.js) and the engine's (jest.engine.config.js) share. Two config files and
// not jest `projects`: coverageThreshold is global to a run, and each run keeps its own thresholds.

/** The engine suites, by file name: `__tests__/engine-*` and `__tests__/village-engine-*`. */
const ENGINE_SUITES = ["engine", "village-engine"];
/** The engine's code, whose coverage only the engine run measures. */
const ENGINE_FOLDERS = ["src/engine", "src/village", "tools/engine", "components/village/engine"];

const base = {
  maxWorkers: 6,
  workerIdleMemoryLimit: "1GB",
  moduleNameMapper: {
    "^@/assets/(.+\\.(?:webp|png|jpe?g|wav))$":
      "<rootDir>/node_modules/.cache/jest-asset-stubs/$1.json",
    "^\\.\\./\\.\\./\\.\\./content/village/generated/index\\.app$":
      "<rootDir>/content/village/generated/index.dev",
    "^@/(.*)$": "<rootDir>/$1",
  },
  preset: "jest-expo",
  resolver: "react-native-reanimated/jest/resolver.js",
  transform: {
    "\\.mjs$": "babel-jest",
  },
  transformIgnorePatterns: [
    "/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|tamagui|@tamagui|@legendapp|@scure|@noble|@babel/parser|fast-check|pure-rand))",
    "/node_modules/react-native-reanimated/plugin/",
    "/node_modules/@react-native/babel-preset/",
  ],
  testMatch: ["**/__tests__/**/*.{spec,test}.{js,jsx,ts,tsx}"],
  testPathIgnorePatterns: ["/node_modules/", "/.claude/worktrees/", "/modules/bati-play/"],
  // A local clone of Guiforge/bati-play (git-ignored) is not part of this tree.
  modulePathIgnorePatterns: ["<rootDir>/modules/bati-play/"],
  coverageReporters: ["text", "lcov", "html"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  globalSetup: "<rootDir>/__tests__/helpers/assetStubs.js",
};

module.exports = { base, ENGINE_SUITES, ENGINE_FOLDERS };
