import { render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { WhatsNewCard } from "@/components/home/WhatsNewCard";
import { i18n } from "@/i18n";
import { useSettingsStore } from "@/stores/settings";
import { useUserStore } from "@/stores/user";
import config from "@/tamagui.config";

// The card names the village, not the app, and a village with no name yet is "the village": the
// version stays on the screen it opens (`whats_new.title`).

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (effect: () => void) =>
    (jest.requireActual("react") as typeof import("react")).useEffect(effect, [effect]),
}));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));
jest.mock("@/src/whatsNew", () => ({
  hasUnseenNotes: jest.fn().mockResolvedValue(true),
  markNotesSeen: jest.fn().mockResolvedValue(undefined),
  releaseNotes: () => ["a note"],
}));

const mount = async () =>
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <WhatsNewCard />
    </TamaguiProvider>,
  );

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  useSettingsStore.setState({ language: "en" });
});

test("a named village is on the card", async () => {
  useUserStore.setState({ villageName: "Hautebrume" });
  await mount();

  expect(await screen.findByText("News from Hautebrume")).toBeTruthy();
});

test("a village with no name, or only spaces, reads 'the village'", async () => {
  for (const name of ["", "   "]) {
    useUserStore.setState({ villageName: name });
    const view = await mount();
    expect(await screen.findByText("News from the village")).toBeTruthy();
    await view.unmount();
  }
});

test("the card never carries the app's version", async () => {
  useUserStore.setState({ villageName: "Hautebrume" });
  await mount();

  await screen.findByText("News from Hautebrume");
  expect(screen.queryByText(/Bati is now/)).toBeNull();
});
