import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { TamaguiProvider } from "tamagui";
import { BatiLinkRows } from "@/components/settings/BatiLinkRows";
import "@/i18n";
import config from "@/tamagui.config";

let mockReleasesOffered = true;
jest.mock("@/src/distribution", () => ({
  get RELEASES_PAGE_OFFERED() {
    return mockReleasesOffered;
  },
}));

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

const mount = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <BatiLinkRows />
    </TamaguiProvider>,
  );

beforeEach(() => {
  openURL.mockClear();
  mockReleasesOffered = true;
});

test.each([
  ["settings-discord", "https://getbati.app/discord"],
  ["settings-website", "https://getbati.app"],
  ["settings-source", "https://github.com/Guiforge/bati"],
])("%s opens %s", async (id, url) => {
  await mount();
  await fireEvent.press(screen.getByTestId(id));
  expect(openURL).toHaveBeenCalledWith(url);
});

test("the Play build has no way to the repository, which leads to the APKs", async () => {
  mockReleasesOffered = false;
  await mount();
  expect(screen.queryByTestId("settings-source")).toBeNull();
  expect(screen.getByTestId("settings-discord")).toBeTruthy();
  expect(screen.getByTestId("settings-website")).toBeTruthy();
});
