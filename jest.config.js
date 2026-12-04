// The app's run: `npm test`. Every suite but the engine's, which jest.engine.config.js runs
// (`npm run test:engine`; CI runs it when an engine path changes, and on every push to main).
const { base, ENGINE_SUITES, ENGINE_FOLDERS } = require("./jest.base.js");

module.exports = {
  ...base,
  testPathIgnorePatterns: [
    ...base.testPathIgnorePatterns,
    `/__tests__/(${ENGINE_SUITES.join("|")})-`,
  ],
  collectCoverageFrom: [
    "**/*.{ts,tsx}",
    "!scripts/**",
    "!**/node_modules/**",
    "!**/.claude/**",
    "!test/**",
    "!.design-sync/**",
    "!**/__tests__/**",
    "!**/.expo/**",
    "!**/coverage/**",
    "!**/*.d.ts",
    "!babel.config.js",
    "!drizzle.config.ts",
    "!tamagui.config.ts",
    "!db/schema.ts",
    "!jest.setup.ts",
    "!content/village/generated/**",
    ...ENGINE_FOLDERS.map((f) => `!${f}/**`),
  ],
  coverageThreshold: {
    global: { lines: 100, statements: 100, branches: 0, functions: 0 },
    "./app/": { lines: 15, branches: 13, functions: 10 },
    "./components/": { lines: 36, branches: 31, functions: 32 },
    "./src/": { lines: 81, branches: 61, functions: 73 },
    "./db/": { lines: 85, branches: 72, functions: 84 },
    "./hooks/": { lines: 86, branches: 73, functions: 69 },
    "./stores/": { lines: 91, branches: 78, functions: 80 },
    "./constants/": { lines: 93, branches: 75, functions: 88 },
  },
};
