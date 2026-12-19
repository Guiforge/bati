import { ADVENTURE_SHELVES, SHELF_OF } from "@/constants/adventureShelves";
import { createTestDb } from "./helpers/testDb";

test("every seeded adventure has a shelf, and no shelf names one that is gone", () => {
  const t = createTestDb();
  const seeded = t.sqlite
    .prepare("SELECT enTitle FROM adventures WHERE author = 'Admin' AND isActive = 1")
    .all() as { enTitle: string }[];
  t.close();

  expect(Object.keys(SHELF_OF).sort()).toEqual(seeded.map((a) => a.enTitle).sort());
  expect(new Set(Object.values(SHELF_OF))).toEqual(new Set(ADVENTURE_SHELVES));
});
