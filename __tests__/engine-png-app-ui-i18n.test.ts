/** @jest-environment node */
// png/app-ui.ts starts its own i18n instance on the French copy and ends the start in a handler that rethrows (a failed
// start must surface, and noFloatingPromises needs the chain closed). The instance here hands that handler an error.
test("a failed i18n init reaches the handler, which rethrows it", () => {
  const boom = new Error("i18n init failed");
  let thrown: unknown;
  jest.isolateModules(() => {
    jest.doMock("i18next", () => ({
      __esModule: true,
      default: {
        createInstance: () => ({
          init: () => ({
            catch: (handler: (e: unknown) => void) => {
              try {
                handler(boom);
              } catch (e) {
                thrown = e;
              }
            },
          }),
          t: () => "",
        }),
      },
    }));
    require("@/tools/engine/png/app-ui");
  });
  expect(thrown).toBe(boom);
});
