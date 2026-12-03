// G8L-27: the Village tab must load with the shipped content. A building.json `sails` entry made the legacy converter
// (donneesContenu.ts, through BuildingBubble, Bulle, Silhouette and peints.ts) throw at import: the tab, 20 suites and
// the atelier page fell with it, and every engine test that never imports the screen stayed green.

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

test("VillageScene imports with the shipped content", () => {
  expect(() => require("@/components/village/VillageScene")).not.toThrow();
});

test("every painted building converts, the windmill included", () => {
  const { PEINTURES } = require("@/components/village/paintedBuildings");
  expect(PEINTURES.windmill?.donnees).toBeDefined();
});
