// The village engine's run: `npm run test:engine`. Its suites are `__tests__/engine-*` and
// `__tests__/village-engine-*`, its coverage the engine's folders, with their own thresholds.
// components/village/engine has none of its own: it was under ./components/ before the split.
const { base, ENGINE_SUITES, ENGINE_FOLDERS } = require("./jest.base.js");

module.exports = {
  ...base,
  testMatch: [`**/__tests__/{${ENGINE_SUITES.join(",")}}-*.{spec,test}.{js,jsx,ts,tsx}`],
  collectCoverageFrom: [
    ...ENGINE_FOLDERS.map((f) => `${f}/**/*.{ts,tsx}`),
    "!**/*.d.ts",
    "!**/__tests__/**",
  ],
  // A full village mount outlasts jest's 5 s on a CI runner; suites with a longer need say so themselves.
  testTimeout: 30_000,
  coverageDirectory: "<rootDir>/coverage/engine",
  coverageThreshold: {
    "./src/engine/": { lines: 100, branches: 87, functions: 100 },
    "./src/village/": { statements: 100, lines: 100, branches: 99, functions: 100 },
    // branches 88 -> 84 (owner, 2026-12-04): the atelier tools never ship in the app; measured 84.48, the
    // threshold sits just under actual and only goes up.
    "./tools/engine/": { lines: 97, branches: 84, functions: 100 },
  },
};
