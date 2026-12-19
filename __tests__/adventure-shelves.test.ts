import { PROGRAMMES, SOON } from "@/constants/adventureShelves";
import { createTestDb } from "./helpers/testDb";

test("every programme is a seeded adventure of twelve steps", () => {
  const t = createTestDb();
  const steps = t.sqlite.prepare(
    `SELECT COUNT(*) AS n FROM adventure_steps s JOIN adventures a ON a.id = s.adventureId
      WHERE a.enTitle = ? AND a.author = 'Admin' AND a.isActive = 1`,
  );
  const counts = Object.keys(PROGRAMMES).map((title) => [title, steps.get(title)]);
  t.close();

  expect(counts).toEqual(Object.keys(PROGRAMMES).map((title) => [title, { n: 12 }]));
});

test("nothing announced as coming is already there", () => {
  const shipped = Object.values(PROGRAMMES);
  expect(SOON.filter((goal) => shipped.includes(goal))).toEqual([]);
});
