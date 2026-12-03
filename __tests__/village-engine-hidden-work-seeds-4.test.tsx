import "./helpers/gestureRuntime";
import { hooks, seedSuite } from "./helpers/hiddenWork";

// Quarter 4 of the 40 per-wave seeds of village-engine-hidden-work.test.tsx, in its own file so a jest worker runs it
// beside the others. The same mock as there: the shipped villagers paint one image for every sheet, so a sheet swap
// moves no host; give each role's walkBack its own painting.
jest.mock("@/components/village/engine/content", () => {
  const actual = jest.requireActual("@/components/village/engine/content");
  const { distinctSheets } = require("./helpers/walkingContent");
  return Object.defineProperty({ ...actual }, "art", {
    enumerable: true,
    get: () => distinctSheets(actual.art),
  });
});

hooks();
seedSuite(3);
