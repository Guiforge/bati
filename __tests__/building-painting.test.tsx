import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { BuildingPainting } from "@/components/village/BuildingPainting";
import { peintDe } from "@/components/village/paintedBuildings";
import { buildingCodes } from "@/db/schema";

// The paintings are off under jest; every published build has them on.
jest.mock("@/constants/isoPoc", () => ({
  ...jest.requireActual("@/constants/isoPoc"),
  BLD_PEINTS: new Proxy({}, { get: () => true }),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const at = (testID: string) =>
  screen.getByTestId(testID, { includeHiddenElements: true }).props.style as object;

test("a building is the map's own painting, enlarged to its outline and stood on the tile's foot", async () => {
  await render(
    <BuildingPainting
      building={{ code: "forge", relatedMuscle: "chest", newLevel: 1 }}
      size={64}
    />,
  );
  const s = StyleSheet.flatten(at("building-painting-forge")) as Record<string, number>;
  // The sprite is larger than the tile, and shifted up and left: its empty sky is cut away.
  expect(s.height).toBeGreaterThan(64);
  expect(s.top).toBeLessThan(0);
  expect(s.left).toBeLessThan(0);
});

test("every building has a first painting: none falls back to the old icon on its first night", () => {
  const missing = buildingCodes.filter((code) => !peintDe(code, "rough", "jour")?.masque);
  expect(missing).toEqual([]);
});
