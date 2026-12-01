import type { HealthPort } from "../src/healthExport/port";

/**
 * When the export runs. The victory screen must not wait for it, so a save only schedules it; and
 * where Health Connect is absent nothing listens at all.
 */
const mockSyncHealthConnect = jest.fn((_port: HealthPort) => Promise.resolve());
jest.mock("../src/healthExport/sync", () => ({
  syncHealthConnect: (port: HealthPort) => mockSyncHealthConnect(port),
}));
let mockMigrated: () => void = () => {};
const mockEnsureMigrations = jest.fn(() => Promise.resolve());
jest.mock("@/db/migrate", () => ({ ensureMigrations: () => mockEnsureMigrations() }));
// The store is only watched here, never saved through: no database behind it.
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const { keepHealthExportInStep, syncHealthConnectQuietly } =
  require("../src/healthExport/inStep") as typeof import("../src/healthExport/inStep");
const { useSessionStore } = require("../stores/session") as typeof import("../stores/session");

function port(available: boolean): HealthPort {
  return {
    available: () => available,
    hasPermission: () => Promise.resolve(true),
    requestPermission: () => Promise.resolve(true),
    hasRoutePermission: () => Promise.resolve(false),
    requestRoutePermission: () => Promise.resolve(false),
    upsertMany: () => Promise.resolve([]),
    remove: () => Promise.resolve(),
    openSettings: () => {},
  };
}

const saved = { sessionId: 1 } as unknown as NonNullable<
  ReturnType<typeof useSessionStore.getState>["savedResult"]
>;

beforeEach(() => {
  jest.useFakeTimers();
  mockSyncHealthConnect.mockClear();
  useSessionStore.setState({ savedResult: null });
});

afterEach(() => {
  jest.useRealTimers();
});

test("a saved session is exported a few seconds later, never while the victory screen opens", async () => {
  const watch = keepHealthExportInStep(port(true));
  useSessionStore.setState({ savedResult: saved });
  expect(mockSyncHealthConnect).not.toHaveBeenCalled();

  await jest.advanceTimersByTimeAsync(3000);
  expect(mockSyncHealthConnect).toHaveBeenCalledTimes(1);
  watch.remove();
});

test("without Health Connect nothing is scheduled or called", () => {
  const watch = keepHealthExportInStep(port(false));
  useSessionStore.setState({ savedResult: saved });
  jest.advanceTimersByTime(10_000);
  expect(mockSyncHealthConnect).not.toHaveBeenCalled();
  watch.remove();
});

test("Health Connect installed after the app started: the next save is exported", async () => {
  let installed = false;
  const later = { ...port(false), available: () => installed };
  const watch = keepHealthExportInStep(later);
  installed = true;
  useSessionStore.setState({ savedResult: saved });
  await jest.advanceTimersByTimeAsync(3000);
  expect(mockSyncHealthConnect).toHaveBeenCalledTimes(1);
  watch.remove();
});

test("a failed run is tried once more a minute later, and only once at a time", async () => {
  const { syncHealthConnectQuietly, RETRY_AFTER_MS } =
    require("../src/healthExport/inStep") as typeof import("../src/healthExport/inStep");
  mockSyncHealthConnect
    .mockRejectedValueOnce(new Error("API call quota exceeded"))
    .mockRejectedValueOnce(new Error("API call quota exceeded"));
  syncHealthConnectQuietly(port(true));
  syncHealthConnectQuietly(port(true));
  await jest.advanceTimersByTimeAsync(0);
  expect(mockSyncHealthConnect).toHaveBeenCalledTimes(2);

  await jest.advanceTimersByTimeAsync(RETRY_AFTER_MS);
  // Two failures, one retry: never a pile of timers.
  expect(mockSyncHealthConnect).toHaveBeenCalledTimes(3);
  await jest.advanceTimersByTimeAsync(RETRY_AFTER_MS * 3);
  expect(mockSyncHealthConnect).toHaveBeenCalledTimes(3);
});

test("the sync waits for the migrations: no query before the database is ready, one after", async () => {
  mockEnsureMigrations.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        mockMigrated = resolve;
      }),
  );
  syncHealthConnectQuietly(port(true));
  await Promise.resolve();
  expect(mockSyncHealthConnect).not.toHaveBeenCalled();

  mockMigrated();
  await jest.advanceTimersByTimeAsync(0);
  expect(mockSyncHealthConnect).toHaveBeenCalledTimes(1);
});
