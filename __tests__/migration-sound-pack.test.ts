import fs from "node:fs";
import path from "node:path";
import { createTestDb } from "./helpers/testDb";

/** `0092`: a hero from before the sound packs keeps the beeps, a new install reads the default. */
describe("0092: the beeps they know", () => {
  const t = createTestDb();
  afterAll(() => t.close());

  const migration = fs.readFileSync(
    path.join(process.cwd(), "drizzle", "0092_the_beeps_they_know.sql"),
    "utf8",
  );
  const set = (key: string, value: string) =>
    t.sqlite
      .prepare("INSERT OR REPLACE INTO user_preferences (key, value) VALUES (?, ?)")
      .run(key, value);
  const pack = () =>
    (
      t.sqlite.prepare("SELECT value FROM user_preferences WHERE key = 'soundPack'").get() as
        | { value: string }
        | undefined
    )?.value;

  test("writes nothing on a fresh install, nor before the welcome is finished", () => {
    // The harness has replayed the whole journal on an empty database, as a first launch does.
    expect(pack()).toBeUndefined();
    set("hasFinishedOnboarding", "false");
    t.sqlite.exec(migration);
    expect(pack()).toBeUndefined();
  });

  test("gives the beeps to a hero already here, and never overwrites a choice", () => {
    set("hasFinishedOnboarding", "true");
    t.sqlite.exec(migration);
    expect(pack()).toBe("beeps");

    set("soundPack", "soft");
    t.sqlite.exec(migration);
    expect(pack()).toBe("soft");
  });
});
