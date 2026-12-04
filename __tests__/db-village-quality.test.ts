/** @jest-environment node */
import { clientMock, createTestDb } from "./helpers/testDb";

/** SPEC "Choosing the quality level" 8: the stored level counts only on the phone that wrote it. */
const t = createTestDb();
beforeAll(() => {
  jest.resetModules();
  jest.doMock("../db/client", () => clientMock(t));
});
afterEach(() => t.sqlite.exec("DELETE FROM user_preferences"));
afterAll(() => t.close());

const prefs = () => require("../db/preferences") as typeof import("../db/preferences");

const DEVICE = { model: "Fairphone FP6", ramClass: "normal" } as const;
const stored = (
  level: "rich" | "standard" | "lite",
  device: { model: string; ramClass: "low" | "normal" } = DEVICE,
) => ({
  level,
  source: "device" as const,
  appVersion: "2.5.0",
  device,
});
const raw = (value: string) =>
  t.sqlite
    .prepare("INSERT INTO user_preferences (key, value) VALUES ('villageQualityLevel', ?)")
    .run(value);

test("a level written here is read back on the same device", async () => {
  await prefs().setVillageQualityLevel(stored("lite"));
  expect(await prefs().getVillageQualityLevel(DEVICE)).toEqual(stored("lite"));
});

test("the writer stores the JSON under villageQualityLevel", async () => {
  await prefs().setVillageQualityLevel(stored("rich"));
  const row = t.sqlite
    .prepare("SELECT value FROM user_preferences WHERE key = 'villageQualityLevel'")
    .get() as { value: string };
  expect(JSON.parse(row.value)).toEqual(stored("rich"));
});

test("lowering works: rich then lite reads lite", async () => {
  await prefs().setVillageQualityLevel(stored("rich"));
  await prefs().setVillageQualityLevel({ ...stored("lite"), source: "setting" });
  expect((await prefs().getVillageQualityLevel(DEVICE))?.level).toBe("lite");
});

test("nothing stored reads null", async () => {
  expect(await prefs().getVillageQualityLevel(DEVICE)).toBeNull();
});

test("malformed JSON reads null", async () => {
  raw("{not json");
  expect(await prefs().getVillageQualityLevel(DEVICE)).toBeNull();
});

test("a level string that is not a level reads null", async () => {
  raw(JSON.stringify(stored("rich")).replace('"rich"', '"ultra"'));
  expect(await prefs().getVillageQualityLevel(DEVICE)).toBeNull();
});

test("a level stored for another model reads null", async () => {
  raw(JSON.stringify(stored("rich", { model: "Pixel 9", ramClass: "normal" })));
  expect(await prefs().getVillageQualityLevel(DEVICE)).toBeNull();
});

test("a level stored for another ram class reads null", async () => {
  raw(JSON.stringify(stored("rich", { model: DEVICE.model, ramClass: "low" })));
  expect(await prefs().getVillageQualityLevel(DEVICE)).toBeNull();
});

test("a phone with no model reads null even from its own write: two unknown phones are not one", async () => {
  const unknown = { model: "", ramClass: "normal" } as const;
  await prefs().setVillageQualityLevel(stored("lite", unknown));
  expect(await prefs().getVillageQualityLevel(unknown)).toBeNull();
});
