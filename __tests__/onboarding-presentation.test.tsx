import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import Presentation from "@/app/onboarding/presentation";
import { VILLAGE_NAMES } from "@/constants/onboarding";
import config from "@/tamagui.config";

/**
 * The 2026-10-03 audit: first launch offered two restore links, "I already have a backup" and
 * "Find my hero on my cloud". One link now, and it asks which source. The two ways back are the
 * ones that already existed, so what is checked is that each is still reachable from it.
 */

const mockRunImport = jest.fn();

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a) }),
}));
const mockShowError = jest.fn();
jest.mock("@/components/common/Toast", () => ({ useToast: () => ({ showError: mockShowError }) }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
const mockStartTour = jest.fn();
jest.mock("@/stores/user", () => ({
  useUserStore: (selector: (s: unknown) => unknown) => selector({ startTour: mockStartTour }),
}));
jest.mock("@/hooks/useBackup", () => ({
  useBackup: () => ({
    busy: false,
    runImport: mockRunImport,
    secretRequest: { open: false, wrong: false },
    submitSecret: jest.fn(),
    cancelSecret: jest.fn(),
    // The hook's failure alert and join question: the screen must mount it, or they never show.
    dialog: require("react").createElement(require("react-native").View, {
      testID: "backup-dialog",
    }),
  }),
}));
jest.mock("@/components/settings/BackupSecretSheet", () => ({ BackupSecretSheet: () => null }));
// The cloud flow has its own wiring (useDeviceSync, the setup sheet); here it only has to be told
// to open.
jest.mock("@/components/settings/CloudRestoreLink", () => ({
  CloudRestoreLink: ({ open }: { open: boolean }) => {
    const { Text: T } = require("tamagui");
    return open ? <T testID="cloud-flow-open" /> : null;
  },
}));

function mount() {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <Presentation />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

describe("into the village", () => {
  beforeEach(() => jest.clearAllMocks());

  it("one tap: the village has a name already, and the hero stands in it", async () => {
    mockStartTour.mockResolvedValue(undefined);
    const view = await mount();
    await fireEvent.press(view.getByTestId("onboarding-presentation-continue"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
    expect(VILLAGE_NAMES).toContain(mockStartTour.mock.calls[0]?.[0]);
  });

  it("a write that fails says so, and stays", async () => {
    mockStartTour.mockRejectedValue(new Error("disk full"));
    const view = await mount();
    await fireEvent.press(view.getByTestId("onboarding-presentation-continue"));
    await waitFor(() => expect(mockShowError).toHaveBeenCalledWith("onboarding.save_error"));
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe("onboarding restore", () => {
  beforeEach(() => mockRunImport.mockClear());

  it("offers one link, not two", async () => {
    const view = await mount();
    expect(view.getByTestId("onboarding-restore")).toHaveTextContent("onboarding.restore_cta");
    expect(view.queryByTestId("onboarding-restore-backup")).toBeNull();
    expect(view.queryByTestId("onboarding-restore-cloud")).toBeNull();
  });

  // F13: the node was `clickable="false"` with no role, on a 20 dp line.
  it("is a button to a screen reader, on a 48 dp target", async () => {
    const view = await mount();
    const link = view.getByRole("button", { name: "onboarding.restore_cta" });
    expect(link.props.testID).toBe("onboarding-restore");
    expect(link).toHaveStyle({ minHeight: 48 });
  });

  it("answers where the hero is: in a file, or on the cloud", async () => {
    const view = await mount();
    await fireEvent.press(view.getByTestId("onboarding-restore"));
    expect(view.getByTestId("confirm-dialog-confirm")).toHaveTextContent("backup.onboardingCta");
    expect(view.getByTestId("confirm-dialog-extra")).toHaveTextContent("sync.onboardingCta");
  });

  it("mounts the backup's own dialog", async () => {
    const view = await mount();
    expect(view.getByTestId("backup-dialog")).toBeTruthy();
  });

  it("reaches the backup file from it", async () => {
    const view = await mount();
    await fireEvent.press(view.getByTestId("onboarding-restore"));
    await fireEvent.press(view.getByTestId("confirm-dialog-confirm"));
    expect(mockRunImport).toHaveBeenCalledTimes(1);
    expect(view.queryByTestId("cloud-flow-open")).toBeNull();
  });

  it("reaches the cloud from it", async () => {
    const view = await mount();
    await fireEvent.press(view.getByTestId("onboarding-restore"));
    await fireEvent.press(view.getByTestId("confirm-dialog-extra"));
    expect(view.getByTestId("cloud-flow-open")).toBeTruthy();
    expect(mockRunImport).not.toHaveBeenCalled();
  });
});
