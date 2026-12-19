import { ADVENTURE_GOALS, PROGRAMMES, SOON } from "@/constants/adventureShelves";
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

test("every adventure of the game says what it is for", () => {
  const t = createTestDb();
  const titles = t.sqlite
    .prepare("SELECT enTitle FROM adventures WHERE author = 'Admin' AND isActive = 1")
    .all() as { enTitle: string }[];
  t.close();

  expect(titles.map((a) => a.enTitle).sort()).toEqual(Object.keys(ADVENTURE_GOALS).sort());
});

test("nothing announced as coming is already there", () => {
  const shipped = Object.values(PROGRAMMES);
  expect(SOON.filter((goal) => shipped.includes(goal))).toEqual([]);
});
