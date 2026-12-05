import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import PrivacyScreen from "@/app/privacy";
import "@/i18n";
import config from "@/tamagui.config";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  usePathname: () => "/privacy",
}));

let mockOffered = true;
// A getter: the screen reads the flag at render time, so each test picks its channel.
jest.mock("@/src/distribution", () => ({
  get UPDATE_CHECK_OFFERED() {
    return mockOffered;
  },
}));

async function renderPrivacy(updateCheckOffered: boolean) {
  mockOffered = updateCheckOffered;
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <PrivacyScreen />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

describe("the privacy screen follows the channel", () => {
  test("the build with the update check describes it", async () => {
    await renderPrivacy(true);
    expect(screen.getByText(/daily look for a new version/)).toBeTruthy();
    expect(screen.getByText(/Check for updates/)).toBeTruthy();
  });

  test("the build without it says nothing of GitHub or updates", async () => {
    await renderPrivacy(false);
    expect(screen.getByText(/two exceptions/)).toBeTruthy();
    expect(screen.queryByText(/new version/)).toBeNull();
    expect(screen.queryByText(/api\.github\.com/)).toBeNull();
  });
});
