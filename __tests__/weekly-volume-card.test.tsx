import { render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { WeeklyVolumeCard } from "@/components/session/WeeklyVolumeCard";
import "@/i18n";
import config from "@/tamagui.config";

const mockGetWeeklyVolume = jest.fn();
jest.mock("@/db", () => ({
  getWeeklyVolume: (...a: unknown[]) => mockGetWeeklyVolume(...a),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));

async function mount() {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <WeeklyVolumeCard />
    </TamaguiProvider>,
  );
}

describe("WeeklyVolumeCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows this week against last week, and the record when it beats it", async () => {
    mockGetWeeklyVolume.mockResolvedValue({ thisWeek: 30, lastWeek: 6, beatsLastWeek: true });
    await mount();
    await screen.findByText("Weekly volume");
    expect(screen.getByText("30")).toBeTruthy();
    expect(screen.getByText("6")).toBeTruthy();
    expect(screen.getByText("This week")).toBeTruthy();
    expect(screen.getByText("Last week")).toBeTruthy();
    expect(screen.getByTestId("weekly-volume-beat")).toBeTruthy();
    expect(screen.getByText("Counted in reps. A hold counts 3 s as 1 rep.")).toBeTruthy();
  });

  it("shows the weeks without the record when last week was bigger", async () => {
    mockGetWeeklyVolume.mockResolvedValue({ thisWeek: 5, lastWeek: 20, beatsLastWeek: false });
    await mount();
    await screen.findByText("Weekly volume");
    expect(screen.queryByTestId("weekly-volume-beat")).toBeNull();
  });

  it("shows nothing when neither week has any work", async () => {
    mockGetWeeklyVolume.mockResolvedValue({ thisWeek: 0, lastWeek: 0, beatsLastWeek: false });
    await mount();
    await waitFor(() => expect(screen.queryByText("Weekly volume")).toBeNull());
  });

  it("shows nothing when the load fails", async () => {
    mockGetWeeklyVolume.mockRejectedValue(new Error("db is gone"));
    await mount();
    await waitFor(() => expect(screen.queryByText("Weekly volume")).toBeNull());
  });
});
