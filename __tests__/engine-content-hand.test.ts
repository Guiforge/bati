/** @jest-environment node */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";

const handJson = (id: string) =>
  JSON.parse(readFileSync(join(__dirname, `../content/village/buildings/${id}/hand.json`), "utf8"));

describe("generated building modules carry their hand", () => {
  test("the well module's hand is content/village/buildings/well/hand.json", () => {
    expect(content.buildingOf("well").hand).toEqual(handJson("well"));
    // f46409f5d (R1-GLI-02): the gag slot moved inboard so the gags stand on the plinth
    expect(content.buildingOf("well").hand?.points.gagSlot).toEqual([255, 1010]);
  });

  test("every building module's hand is its hand.json", () => {
    expect(content.buildingIds.length).toBeGreaterThan(0);
    for (const id of content.buildingIds)
      expect({ id, hand: content.buildingOf(id).hand }).toEqual({ id, hand: handJson(id) });
  });
});
