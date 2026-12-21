import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

/**
 * Two rows say "On" or "Off" in words, because they are not switches (no `checked`): Wi-Fi only
 * in the sync sheet and the internet meeting in the device-link status. TalkBack reads the words.
 */

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ usePathname: () => "/settings" }));
jest.mock("@/src/reportError", () => ({ reportError: () => {} }));
jest.mock("@/modules/bati-save", () => ({ batiSave: () => ({}) }));
jest.mock("@/src/p2p/flag", () => ({ P2P_INTERNET_ENABLED: true, P2P_SYNC_ENABLED: true }));
jest.mock("@/src/p2p/link", () => ({
  idSuffix: () => "ab12",
  internetOn: () => Promise.resolve(false),
  setInternet: () => Promise.resolve(),
}));
jest.mock("@/src/p2pSync", () => ({ keptCopies: () => [] }));
jest.mock("@/src/deviceSync", () => ({
  syncWifiOnly: () => Promise.resolve(false),
  setSyncWifiOnly: () => Promise.resolve(),
  accountLabel: () => "cloud.test",
  syncFolderOf: () => ({ folder: "https://cloud.test/Bati/", user: "hero" }),
  lastMerge: () => Promise.resolve(null),
  forgetPeer: () => Promise.resolve(),
}));

import { P2pStatus } from "@/components/settings/P2pStatus";
import { SyncStatusSheet } from "@/components/settings/SyncStatusSheet";
import config from "@/tamagui.config";

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const wrap = (node: React.ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TamaguiProvider config={config} defaultTheme="dark">
        {node}
      </TamaguiProvider>
    </SafeAreaProvider>,
  );

test("the Wi-Fi only row says Off in words, then On after a tap", async () => {
  await wrap(
    <SyncStatusSheet
      open
      account={{
        kind: "nextcloud",
        server: "https://cloud.test",
        loginName: "hero",
        appPassword: "p",
      }}
      onClose={() => {}}
      onSyncNow={() => {}}
      onStop={() => {}}
      onTest={() => Promise.resolve([])}
      local={{ folder: null, onPress: () => {} }}
    />,
  );
  const row = screen.getByTestId("sync-wifi-only");
  expect(within(row).getByText("common.off")).toBeTruthy();
  await fireEvent.press(row);
  await waitFor(() =>
    expect(within(screen.getByTestId("sync-wifi-only")).getByText("common.on")).toBeTruthy(),
  );
});

test("the internet meeting row says Off in words, then On after a tap", async () => {
  await wrap(
    <P2pStatus
      open
      account={{ name: "Pixel 7", peerId: "ab".repeat(32) }}
      onClose={() => {}}
      onSyncNow={() => {}}
      onForget={() => {}}
      onLinkOther={() => {}}
    />,
  );
  const row = screen.getByTestId("p2p-internet");
  expect(within(row).getByText("common.off")).toBeTruthy();
  await fireEvent.press(row);
  expect(within(screen.getByTestId("p2p-internet")).getByText("common.on")).toBeTruthy();
});
