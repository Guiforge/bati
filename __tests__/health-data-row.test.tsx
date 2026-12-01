import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AppState, Linking } from "react-native";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * Settings' door to Health Connect. Where Health Connect can be installed or updated (Android 9 to
 * 13), the door leads to the store, and turns back into the normal one when the hero returns.
 * The native module is mocked, not the row's own logic.
 */
const mockSdkStatus = jest.fn(() => 3);
jest.mock("expo", () => ({
  ...jest.requireActual("expo"),
  requireOptionalNativeModule: (name: string) =>
    name === "BatiHealth" ? { sdkStatus: () => mockSdkStatus() } : null,
}));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
const mockReportError = jest.fn();
jest.mock("@/src/reportError", () => ({ reportError: mockReportError }));

const { HealthDataRow } =
  require("@/components/settings/HealthDataRow") as typeof import("@/components/settings/HealthDataRow");

const STORE_URL =
  "market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding";
const WEB_URL = "https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata";

type Listener = (status: string) => void;
let listeners: Listener[] = [];

beforeEach(() => {
  listeners = [];
  mockPush.mockClear();
  mockReportError.mockClear();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    listeners.push(listener as Listener);
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
});

afterEach(() => jest.restoreAllMocks());

async function mount() {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <HealthDataRow />
    </TamaguiProvider>,
  );
}

test("Health Connect ready: the row opens the screen", async () => {
  mockSdkStatus.mockReturnValue(3);
  await mount();
  expect(screen.queryByText("Install")).toBeNull();
  await fireEvent.press(screen.getByTestId("settings-health-data"));
  expect(mockPush).toHaveBeenCalledWith("/health-data");
});

test("Health Connect that can never be here: no row", async () => {
  mockSdkStatus.mockReturnValue(1);
  await mount();
  expect(screen.queryByTestId("settings-health-data")).toBeNull();
});

test("to install or update: the row says so and opens the store, then the screen once it is back", async () => {
  mockSdkStatus.mockReturnValue(2);
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  await mount();
  expect(screen.getByText("Install")).toBeTruthy();
  // One word fits on the row; TalkBack still hears the whole sentence.
  expect(
    screen.getByLabelText("Devices and health data, Install or update Health Connect"),
  ).toBeTruthy();

  await fireEvent.press(screen.getByTestId("settings-health-data"));
  expect(open).toHaveBeenCalledWith(STORE_URL);
  expect(mockPush).not.toHaveBeenCalled();

  // Installed in the store, back in Bati: Settings never remounted.
  mockSdkStatus.mockReturnValue(3);
  await act(() => {
    for (const listener of listeners) listener("active");
  });
  expect(screen.queryByText("Install")).toBeNull();
  await fireEvent.press(screen.getByTestId("settings-health-data"));
  expect(mockPush).toHaveBeenCalledWith("/health-data");
});

test("no store app: the same page in a browser", async () => {
  mockSdkStatus.mockReturnValue(2);
  const open = jest
    .spyOn(Linking, "openURL")
    .mockRejectedValueOnce(new Error("No Activity found to handle Intent"))
    .mockResolvedValue(undefined);
  await mount();
  await fireEvent.press(screen.getByTestId("settings-health-data"));
  await act(async () => {});
  expect(open).toHaveBeenLastCalledWith(WEB_URL);
});

test("no store and no browser: reported, never silent", async () => {
  mockSdkStatus.mockReturnValue(2);
  jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("No Activity found to handle Intent"));
  await mount();
  await fireEvent.press(screen.getByTestId("settings-health-data"));
  await act(async () => {});
  expect(mockReportError).toHaveBeenCalledWith("healthExport.install", expect.any(Error));
});
