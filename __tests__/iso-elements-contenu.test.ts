/** @jest-environment node */
// ELEMENTS_PEINTS (the temporary require() table) against the generated index: until the generator
// emits the images into the app tables, the two must list the same element sprites at the same size.
// The index keeps them in `buildings[code].images` under "elements/...", the windmill's sail sheets
// ("elements/sails_<stage>") among them.

import { ELEMENTS_PEINTS } from "@/components/village/iso/elementsPeints";
import { buildings } from "@/content/village/generated/index.node";
import { type BuildingCode, buildingCodes } from "@/db/schema";

type Img = { day: { w: number; h: number }; night: { w: number; h: number } };
const imagesOf = (code: BuildingCode): Record<string, Img> =>
  (buildings as unknown as Record<string, { images: Record<string, Img> }>)[code]?.images ?? {};
const SAILS = /^elements\/sails_/;

describe("ELEMENTS_PEINTS against the generated index", () => {
  test.each(buildingCodes)("%s lists the index's element sprites at their size", (code) => {
    const index = Object.entries(imagesOf(code)).filter(
      ([k]) => k.startsWith("elements/") && !SAILS.test(k),
    );
    const table = ELEMENTS_PEINTS[code].elements;
    expect(Object.keys(table).sort()).toEqual(index.map(([k]) => k).sort());
    for (const [key, img] of index) {
      expect([img.night.w, img.night.h]).toEqual([img.day.w, img.day.h]);
      expect(table[key]?.size).toEqual([img.day.w, img.day.h]);
    }
  });

  test("the windmill's five sail stages have the index's sheet size, day and night", () => {
    const ailes = ELEMENTS_PEINTS.windmill.ailes;
    const stages = ["rough", "solid", "grand", "legendary", "mythic"];
    expect(Object.keys(ailes ?? {}).sort()).toEqual([...stages].sort());
    for (const stage of stages) {
      const img = imagesOf("windmill")[`elements/sails_${stage}`];
      expect(img).toBeDefined();
      for (const [amb, key] of [
        ["jour", "day"],
        ["nuit", "night"],
      ] as const) {
        const sheet = (ailes as Record<string, Record<string, { size: readonly number[] }>>)[
          stage
        ]?.[amb];
        expect(sheet?.size).toEqual([img?.[key].w, img?.[key].h]);
      }
    }
  });
});
