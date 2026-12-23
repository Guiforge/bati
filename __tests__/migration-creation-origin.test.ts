import Database from "better-sqlite3";
import { migrate } from "./helpers/migrateTo";

/**
 * `0098_where_a_creation_comes_from.sql` on a phone that already holds creations: every row stays,
 * its origin unknown (NULL), so a later limit can never count what was made before it.
 */
test("creations from before 0098 are kept, with no origin", async () => {
  const sqlite = new Database(":memory:");
  await migrate(sqlite, 97);
  sqlite.exec(`
    INSERT INTO exercises (uuid, creator, enName, frName, deName, enDescription, frDescription, deDescription)
      VALUES ('u-e', 'hero', 'Mine', 'Mine', 'Mine', '', '', '');
    INSERT INTO quests (uuid, author, enTitle, frTitle, deTitle, enDescription, frDescription, deDescription)
      VALUES ('u-q', 'hero', 'Mine', 'Mine', 'Mine', '', '', '');
    INSERT INTO adventures (uuid, author, enTitle, questId)
      SELECT 'u-a', 'hero', 'Mine', id FROM quests WHERE uuid = 'u-q';
    INSERT INTO hero_bosses (uuid, name, monster) VALUES ('u-b', 'Mine', 'assets/images/bosses/iron_golem.jpg');
  `);
  await migrate(sqlite);
  const origin = (table: string, uuid: string) =>
    sqlite.prepare(`SELECT origin FROM ${table} WHERE uuid = ?`).get(uuid);
  expect(origin("quests", "u-q")).toEqual({ origin: null });
  expect(origin("adventures", "u-a")).toEqual({ origin: null });
  expect(origin("hero_bosses", "u-b")).toEqual({ origin: null });
  expect(sqlite.prepare("SELECT origin, adapted FROM exercises WHERE uuid = 'u-e'").get()).toEqual({
    origin: null,
    adapted: 0,
  });
  sqlite.close();
});
