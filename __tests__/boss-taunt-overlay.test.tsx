import { act, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { BossTauntOverlay } from "@/components/session/BossTauntOverlay";
import { REST_HEADER_HEIGHT } from "@/components/session/sessionArt";
import { BOSSES } from "@/constants/bosses";
import type { BossFight, DamageResult } from "@/db/bossFights";
import { useSessionStore } from "@/stores/session";
import config from "@/tamagui.config";

/**
 * The boss now answers the hit instead of a clock. It used to fire on a random 15-45s schedule
 * from one ten-line pool shared by all six bosses, which meant it talked over your set about
 * nothing. What matters here is that the *right* pool is picked: a crit, a resisted blow and an
 * enraged boss must not all get the same line, or the reaction is decorative again.
 */

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    getWarmupEnabled: jest.fn().mockResolvedValue(false),
  },
}));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn() } }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));

const GOLEM = BOSSES.stone_golem;

function makeBossFight(currentHp: number): BossFight {
  return {
    id: 1,
    adventureId: 1,
    totalHp: 100,
    currentHp,
    weaknessMuscle: null,
    resistanceMuscle: null,
    defeatedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    imagePath: "assets/images/bosses/stone_golem.jpg",
    enName: "The Warden",
    frName: "Le Gardien",
    deName: "Le Gardien",
    esName: "Le Gardien",
    ruName: "Le Gardien",
    zhName: "Le Gardien",
    tier: 0,
    shiny: false,
  };
}

function makeHit(over: Partial<DamageResult> = {}): DamageResult {
  return {
    damage: 10,
    isCritical: false,
    newHp: 90,
    defeated: false,
    weaknessBonus: false,
    resistancePenalty: false,
    ...over,
  };
}

function renderOverlay() {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <BossTauntOverlay />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

describe("BossTauntOverlay", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // Pins every pool to its first line.
    jest.spyOn(Math, "random").mockReturnValue(0);
    useSessionStore.setState({
      status: "running",
      bossFight: makeBossFight(100),
      lastDamageResult: null,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    useSessionStore.setState({ bossFight: null, lastDamageResult: null });
  });

  it("says nothing until a hit lands, then answers it", async () => {
    const { getByText, queryByText } = await renderOverlay();

    // No timer to wait out any more: silence is the resting state.
    await act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(queryByText(GOLEM.idle.en[0])).toBeNull();

    await act(() => {
      useSessionStore.setState({ bossFight: makeBossFight(90), lastDamageResult: makeHit() });
    });

    expect(getByText(GOLEM.idle.en[0])).toBeTruthy();
  });

  it("on a rest the bubble sits over the header, clear of the boss strip and the clock", async () => {
    const { getByText } = await renderOverlay();
    await act(() => {
      useSessionStore.setState({ status: "resting", lastDamageResult: makeHit() });
    });

    let node: { props: { style?: unknown }; parent: unknown } | null = getByText(GOLEM.idle.en[0]);
    let top: number | undefined;
    while (node && top === undefined) {
      const style = ([] as { top?: number }[]).concat(node.props.style as never).flat();
      top = style.find((st) => st && typeof st.top === "number")?.top;
      node = node.parent as typeof node;
    }
    expect(top).toBeLessThan(REST_HEADER_HEIGHT);
  });

  it("the blow that fells it gets its leaving line, never a taunt", async () => {
    const { getByText, queryByText } = await renderOverlay();
    await act(() => {
      useSessionStore.setState({
        status: "resting",
        bossFight: makeBossFight(0),
        lastDamageResult: makeHit({ newHp: 0, defeated: true }),
      });
    });
    expect(getByText(GOLEM.departure.en)).toBeTruthy();
    expect(queryByText(GOLEM.enrage.en[0])).toBeNull();
  });

  it("picks the pool from what the hit actually was", async () => {
    const { getByText } = await renderOverlay();

    await act(() => {
      useSessionStore.setState({ lastDamageResult: makeHit({ isCritical: true }) });
    });
    expect(getByText(GOLEM.crit.en[0])).toBeTruthy();

    await act(() => {
      useSessionStore.setState({ lastDamageResult: makeHit({ resistancePenalty: true }) });
    });
    expect(getByText(GOLEM.resist.en[0])).toBeTruthy();

    // Below 25 % the boss answers its own state before it answers your hit — a crit that corners
    // it gets the enrage line, not the mocking one.
    await act(() => {
      useSessionStore.setState({
        lastDamageResult: makeHit({ newHp: 10, isCritical: true }),
      });
    });
    expect(getByText(GOLEM.enrage.en[0])).toBeTruthy();
  });

  it("goes quiet again after its line has been up long enough", async () => {
    const { queryByText } = await renderOverlay();

    await act(() => {
      useSessionStore.setState({ lastDamageResult: makeHit() });
    });
    expect(queryByText(GOLEM.idle.en[0])).not.toBeNull();

    await act(() => {
      jest.advanceTimersByTime(4_000);
    });
    expect(queryByText(GOLEM.idle.en[0])).toBeNull();
  });

  it("adds the hero's lines to the pool for a hit, and never for a resisted one", async () => {
    // The last line of the pool is the hero's.
    jest.spyOn(Math, "random").mockReturnValue(0.999);
    const { getByText, queryByText } = await renderOverlay();
    const mine = { intro: [], idle: ["Again."], crit: [], enrage: [], defeat: [] };

    await act(() => {
      useSessionStore.setState({
        bossFight: { ...makeBossFight(100), bossLines: mine },
        lastDamageResult: makeHit(),
      });
    });
    expect(getByText("Again.")).toBeTruthy();

    await act(() => {
      useSessionStore.setState({ lastDamageResult: makeHit({ resistancePenalty: true }) });
    });
    expect(queryByText("Again.")).toBeNull();
    expect(getByText(GOLEM.resist.en[GOLEM.resist.en.length - 1] ?? "")).toBeTruthy();
  });

  it("still talks for a fight saved before the hero could write lines", async () => {
    const { getByText } = await renderOverlay();
    await act(() => {
      useSessionStore.setState({ lastDamageResult: makeHit() });
    });
    expect(getByText(GOLEM.idle.en[0])).toBeTruthy();
  });

  it("says the hero's opening line once when the first set starts, and never for a painted boss", async () => {
    const { queryByText } = await renderOverlay();
    const mine = { intro: ["Who dares?"], idle: [], crit: [], enrage: [], defeat: [] };

    await act(() => {
      useSessionStore.setState({ bossFight: { ...makeBossFight(100), bossLines: mine } });
    });
    expect(queryByText("Who dares?")).not.toBeNull();

    await act(() => {
      jest.advanceTimersByTime(4_000);
    });
    expect(queryByText("Who dares?")).toBeNull();

    // Not again when the status flips back to running after a rest.
    await act(() => {
      useSessionStore.setState({ status: "resting" });
    });
    await act(() => {
      useSessionStore.setState({ status: "running" });
    });
    expect(queryByText("Who dares?")).toBeNull();
  });

  it("a pause inside the opening line's four seconds does not keep it up after the resume", async () => {
    const { queryByText } = await renderOverlay();
    const mine = { intro: ["Who dares?"], idle: [], crit: [], enrage: [], defeat: [] };

    await act(() => {
      useSessionStore.setState({ bossFight: { ...makeBossFight(100), bossLines: mine } });
    });
    await act(() => {
      useSessionStore.setState({ status: "paused" });
    });
    await act(() => {
      jest.advanceTimersByTime(4_000);
    });
    await act(() => {
      useSessionStore.setState({ status: "running" });
    });
    expect(queryByText("Who dares?")).toBeNull();
  });
});
