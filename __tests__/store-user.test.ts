// The user store holds onboarding completion and the village name, both mirrored
// to the preferences table. Same jest.doMock + lazy require pattern the db/* and
// settings tests use, so the real @/db (native better-sqlite3) is never loaded.

const prefs = {
  getHasFinishedOnboarding: jest.fn<Promise<boolean>, []>(),
  getVillageName: jest.fn<Promise<string>, []>(),
  setHasFinishedOnboarding: jest.fn().mockResolvedValue(undefined),
  getVillageTour: jest.fn<Promise<boolean>, []>().mockResolvedValue(false),
  setVillageTour: jest.fn().mockResolvedValue(undefined),
  setVillageName: jest.fn().mockResolvedValue(undefined),
};

beforeAll(() => {
  jest.resetModules();
  jest.doMock("@/db", () => ({ preferences: prefs }));
});

afterAll(() => {
  jest.resetModules();
});

function userStore() {
  return (require("@/stores/user") as typeof import("@/stores/user")).useUserStore;
}

const DEFAULTS = {
  hasFinishedOnboarding: false,
  villageName: "",
  tour: false,
  isLoaded: false,
};

describe("useUserStore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    userStore().setState({ ...DEFAULTS });
  });

  test("loadFromDatabase pulls stored values in and marks the store loaded", async () => {
    prefs.getHasFinishedOnboarding.mockResolvedValue(true);
    prefs.getVillageName.mockResolvedValue("Rivendell");

    await userStore().getState().loadFromDatabase();

    expect(userStore().getState()).toMatchObject({
      hasFinishedOnboarding: true,
      villageName: "Rivendell",
      isLoaded: true,
    });
  });

  test("a failed read still marks the store loaded so the app does not hang", async () => {
    prefs.getVillageName.mockRejectedValue(new Error("db is gone"));

    await userStore().getState().loadFromDatabase();

    const state = userStore().getState();
    expect(state.isLoaded).toBe(true);
    expect(state.villageName).toBe(""); // kept the default
  });

  test("the first screen names the village, opens the tour and closes the onboarding", async () => {
    const order: string[] = [];
    prefs.setVillageName.mockImplementation(async () => order.push("name"));
    prefs.setVillageTour.mockImplementation(async () => order.push("tour"));
    prefs.setHasFinishedOnboarding.mockImplementation(async () => order.push("finished"));

    await userStore().getState().startTour("Gondor");

    expect(userStore().getState()).toMatchObject({
      hasFinishedOnboarding: true,
      villageName: "Gondor",
      tour: true,
    });
    // The flag goes last: killed in between, the app starts over on the first screen.
    expect(order).toEqual(["name", "tour", "finished"]);
  });

  test("a write that fails leaves the hero on the first screen", async () => {
    prefs.setVillageTour.mockRejectedValueOnce(new Error("disk full"));
    await expect(userStore().getState().startTour("Gondor")).rejects.toThrow("disk full");
    expect(userStore().getState().hasFinishedOnboarding).toBe(false);
  });

  test("a tour cut short by a kill is on again at the next launch, and an old hero has none", async () => {
    prefs.getHasFinishedOnboarding.mockResolvedValue(true);
    prefs.getVillageName.mockResolvedValue("Rivendell");
    prefs.getVillageTour.mockResolvedValueOnce(true);
    await userStore().getState().loadFromDatabase();
    expect(userStore().getState().tour).toBe(true);

    prefs.getVillageTour.mockResolvedValueOnce(false);
    await userStore().getState().loadFromDatabase();
    expect(userStore().getState().tour).toBe(false);
  });

  test("the end of the tour is written", async () => {
    userStore().setState({ tour: true });
    await userStore().getState().endTour();
    expect(prefs.setVillageTour).toHaveBeenCalledWith(false);
    expect(userStore().getState().tour).toBe(false);
  });
});
