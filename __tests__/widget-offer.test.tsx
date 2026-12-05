import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { TamaguiProvider } from "tamagui";

/**
 * Home's Flame widget offer. The launcher says `true` when it accepted the request, never that
 * the widget was placed, so the offer must close on the tap and not wait for a confirmation.
 */
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ selection: jest.fn() }) }));
const mockPin = jest.fn();
jest.mock("react-native-android-widget", () => ({
  requestPinWidget: (...a: unknown[]) => mockPin(...a),
}));
const mockPrefs = new Map<string, string>();
jest.mock("@/db/preferences", () => ({
  getPreference: async (k: string) => mockPrefs.get(k) ?? null,
  setPreference: (k: string, v: string) => {
    mockPrefs.set(k, v);
    return Promise.resolve();
  },
}));
let mockSessions = 3;
let mockApi = 34;
jest.mock("@/db/completed", () => ({
  getSessionAggregates: async () => ({ totalSessions: mockSessions }),
}));

import { WidgetCard } from "@/components/home/WidgetCard";
import { widgetOfferDue } from "@/src/widgetOffer";
import config from "@/tamagui.config";

beforeEach(() => {
  mockPrefs.clear();
  mockPin.mockReset();
  mockPin.mockResolvedValue(true);
  mockSessions = 3;
  mockApi = 34;
  jest.spyOn(Platform, "Version", "get").mockImplementation(() => mockApi);
});

describe("widgetOfferDue", () => {
  test("not before the third session", async () => {
    mockSessions = 2;
    expect(await widgetOfferDue()).toBe(false);
    mockSessions = 3;
    expect(await widgetOfferDue()).toBe(true);
  });

  test("not on an Android that cannot pin", async () => {
    mockApi = 24;
    expect(await widgetOfferDue()).toBe(false);
  });

  test("not once it was closed", async () => {
    mockPrefs.set("widgetOfferClosed", "true");
    expect(await widgetOfferDue()).toBe(false);
  });
});

describe("WidgetCard", () => {
  const mount = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <WidgetCard />
      </TamaguiProvider>,
    );

  test("the action asks for the Flame widget and closes the offer for good, whatever the answer", async () => {
    mockPin.mockResolvedValue(false);
    await mount();
    await fireEvent.press(screen.getByTestId("home-widget-add"));
    expect(mockPin).toHaveBeenCalledWith({ widgetName: "Flame" });
    expect(screen.queryByTestId("home-widget-offer")).toBeNull();
    await waitFor(() => expect(mockPrefs.get("widgetOfferClosed")).toBe("true"));
    expect(await widgetOfferDue()).toBe(false);
  });

  test("the cross closes it without asking the launcher", async () => {
    await mount();
    await fireEvent.press(screen.getByTestId("home-widget-dismiss"));
    expect(mockPin).not.toHaveBeenCalled();
    await waitFor(() => expect(mockPrefs.get("widgetOfferClosed")).toBe("true"));
  });
});
