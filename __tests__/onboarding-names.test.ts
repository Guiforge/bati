import { VILLAGE_NAMES } from "@/constants/onboarding";

test("every drawn village name is one the field accepts", () => {
  for (const name of VILLAGE_NAMES) {
    expect(name.length).toBeGreaterThanOrEqual(3);
    expect(name.length).toBeLessThanOrEqual(20);
  }
  expect(new Set(VILLAGE_NAMES).size).toBe(VILLAGE_NAMES.length);
});
