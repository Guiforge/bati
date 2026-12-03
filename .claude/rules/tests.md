---
paths:
  - "__tests__/**"
  - "jest.setup.ts"
  - ".maestro/**"
---

# Writing tests here

- `!` is banned. A test that needs `rows[0]` as a value narrows it with `assert(row)` from
  `node:assert/strict`; `expect(row).toBeDefined()` does not narrow. Inside `expect()`, `?.` is enough.
- `await render(...)` from RNTL, or every `screen` query fails with "render function has not been called".
- A `jest.mock` factory runs before any `const` in the file: wrap the mock, `(...a) => mockFn(...a)`
  (AGENTS.md § Footguns).
- Mock the device (`expo-localization`, the native module), never the function under test.
- Assert the data after a flow, not that the next screen appeared (Maestro included).
- A fix's test must fail without the fix.
- Don't delete or trim [`jest.setup.ts`](../../jest.setup.ts): why is in
  [`docs/architecture/strictness.md`](../../docs/architecture/strictness.md) § jest.setup.ts.
- Run one suite (`npx jest __tests__/<file>`) or `npm run test:quick`; CI runs the rest.
