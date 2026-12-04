import fs from "node:fs";
import path from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { TamaguiProvider } from "tamagui";
import config from "@/tamagui.config";
import { createTestDb, clientMock as mockClient } from "./helpers/testDb";

/**
 * SPEC "Choosing the quality level" 5 and 8, over the real db/preferences and a real database:
 * a stub of getVillageQualityLevel once ignored ramClass, so nothing here replaces it.
 */
jest.setTimeout(60_000);

const mockDb = createTestDb();
jest.mock("@/db/client", () => mockClient(mockDb));
jest.mock("@/constants/isoPoc", () => ({
  ...jest.requireActual("@/constants/isoPoc"),
  INTEGRATION: true,
}));
let mockMemory = { lowRam: false, totalMemBytes: 8 * 1024 ** 3 };
jest.mock("@/modules/bati-save", () => ({
  ...jest.requireActual("@/modules/bati-save"),
  deviceMemory: () => mockMemory,
}));
jest.mock("@/src/widget", () => ({ requestWidgetsUpdate: jest.fn() }));
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ selection: jest.fn() }) }));

// Required after jest.mock is registered: a static import would load the db before the mock.
const { VillageQualityRow } = require("@/app/settings") as typeof import("@/app/settings");
const { getVillageQualityLevel, setVillageQualityLevel } =
  require("@/db/preferences") as typeof import("@/db/preferences");
const { i18n } = require("@/i18n") as typeof import("@/i18n");
const { useSettingsStore } = require("@/stores/settings") as typeof import("@/stores/settings");

const MODEL = "Fairphone FP6";
const NORMAL = { model: MODEL, ramClass: "normal" } as const;
const LOW = { model: MODEL, ramClass: "low" } as const;

beforeAll(() => {
  jest.spyOn(Platform, "constants", "get").mockReturnValue({
    Brand: "Fairphone",
    Model: "FP6",
  } as never);
});
beforeEach(async () => {
  mockDb.sqlite.exec("DELETE FROM user_preferences");
  mockMemory = { lowRam: false, totalMemBytes: 8 * 1024 ** 3 };
  await i18n.changeLanguage("en");
  useSettingsStore.setState({ villageQuality: null });
});
afterAll(() => mockDb.close());

const mount = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <VillageQualityRow />
    </TamaguiProvider>,
  );
const tap = async () => {
  await act(async () => {
    await fireEvent.press(screen.getByTestId("settings-village-quality"));
  });
};
const copy = (lng: string, key: string): string => {
  const json = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "locales", `${lng}.json`), "utf8"),
  );
  return key
    .split(".")
    .reduce((o, k) => (o as Record<string, unknown> | undefined)?.[k], json as unknown) as string;
};

test("a tap from a rich device lowers to lite, stored as a setting for this device, then back to rich", async () => {
  await mount();
  expect(await screen.findByText(copy("en", "village.engine.quality_rich"))).toBeTruthy();
  expect(screen.getByText(copy("en", "village.engine.quality_from_device"))).toBeTruthy();
  await tap();
  expect(await getVillageQualityLevel(NORMAL)).toMatchObject({
    level: "lite",
    source: "setting",
    device: NORMAL,
  });
  expect(useSettingsStore.getState().villageQuality).toEqual({ level: "lite", source: "setting" });
  await tap();
  expect((await getVillageQualityLevel(NORMAL))?.level).toBe("rich");
  expect(useSettingsStore.getState().villageQuality).toEqual({ level: "rich", source: "setting" });
});

test("a low-RAM device with nothing stored shows lite and the from-device hint", async () => {
  mockMemory = { lowRam: true, totalMemBytes: 2 * 1024 ** 3 };
  await mount();
  expect(await screen.findByText(copy("en", "village.engine.quality_lite"))).toBeTruthy();
  expect(screen.getByText(copy("en", "village.engine.quality_from_device"))).toBeTruthy();
});

test("a level stored for another ramClass is ignored: the device level shows", async () => {
  // written on this phone while it counted as normal; now it reads low RAM
  await storeRichForNormalRam();
  mockMemory = { lowRam: true, totalMemBytes: 2 * 1024 ** 3 };
  await mount();
  expect(await getVillageQualityLevel(LOW)).toBeNull();
  expect(await screen.findByText(copy("en", "village.engine.quality_from_device"))).toBeTruthy();
  expect(screen.getByText(copy("en", "village.engine.quality_lite"))).toBeTruthy();
});

test("an unidentified phone gets no row: its choice would be stored where nothing reads it", async () => {
  const constants = jest.spyOn(Platform, "constants", "get").mockReturnValue({} as never);
  try {
    await mount();
    // the load itself, awaited: without the guard it would settle on the device level
    await act(() => useSettingsStore.getState().loadVillageQuality());
    expect(useSettingsStore.getState().villageQuality).toBeNull();
    expect(screen.queryByTestId("settings-village-quality")).toBeNull();
  } finally {
    constants.mockReturnValue({ Brand: "Fairphone", Model: "FP6" } as never);
  }
});

async function storeRichForNormalRam() {
  await setVillageQualityLevel({
    level: "rich",
    source: "setting",
    appVersion: "2.5.0",
    device: NORMAL,
  });
}

test.each(["fr", "en", "de", "es", "ru", "zh"])(
  "the row label is village.engine.quality in %s",
  async (lng) => {
    await i18n.changeLanguage(lng);
    await mount();
    const label = copy(lng, "village.engine.quality");
    expect(typeof label).toBe("string");
    expect(await screen.findByText(label)).toBeTruthy();
  },
);
