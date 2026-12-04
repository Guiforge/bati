import { act, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { BossArena } from "@/components/session/BossArena";
import { getHpPercent, getPhaseFromHp, getPhaseLook } from "@/components/session/bossPhase";
import { rawColors } from "@/constants/rawColors";
import config from "@/tamagui.config";
import { pngDataUri } from "./helpers/pngDataUri";

/**
 * The damage trail is the one piece of state in the arena: the bar holds at the old HP so the
 * hit is legible, then drains. Two ways it breaks — never draining (the trail sticks at full and
 * every boss looks untouched), or never holding (it teleports and there is no hit to see).
 */

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn() } }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));

let mockReducedMotion = false;
jest.mock("@/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReducedMotion,
}));

const mockSuccess = jest.fn();
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ success: mockSuccess }) }));

const TOTAL_HP = 400;

function arena(currentHp: number, extra?: Partial<React.ComponentProps<typeof BossArena>>) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <BossArena
          currentHp={currentHp}
          totalHp={TOTAL_HP}
          bossName="The Stone Golem"
          bossImagePath="assets/images/bosses/stone_golem.jpg"
          weaknessMuscle="legs"
          lastDamage={
            currentHp < TOTAL_HP
              ? { damage: TOTAL_HP - currentHp, isCritical: false, weaknessBonus: false }
              : null
          }
          {...extra}
        />
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}

type Rendered = Awaited<ReturnType<typeof render>>;

/** Widths the two bars actually render at — [trail, live]. */
function barWidths(root: Rendered): (string | number | undefined)[] {
  return ["boss-hp-trail", "boss-hp-fill"].map((id) => {
    const style = root.getByTestId(id).props.style;
    const flat: Record<string, unknown> = Array.isArray(style)
      ? Object.assign({}, ...style.filter(Boolean))
      : ((style ?? {}) as Record<string, unknown>);
    return flat.width as string | number | undefined;
  });
}

describe("bossPhase", () => {
  it("maps HP to the four phases at their thresholds", () => {
    expect(getPhaseFromHp(100)).toBe(1);
    expect(getPhaseFromHp(75)).toBe(1);
    expect(getPhaseFromHp(74)).toBe(2);
    expect(getPhaseFromHp(50)).toBe(2);
    expect(getPhaseFromHp(49)).toBe(3);
    expect(getPhaseFromHp(25)).toBe(3);
    expect(getPhaseFromHp(24)).toBe(4);
    expect(getPhaseFromHp(0)).toBe(4);
  });

  /**
   * The phase table is four rows that only mean something in order: the room has to get darker and
   * redder as the boss loses, and phase 1 has to leave the painting completely alone. Reordering a
   * row or dropping one is the only way this module breaks, and both show up here.
   */
  it("leaves a boss at full power untreated, then darkens and reddens monotonically", () => {
    const looks = ([1, 2, 3, 4] as const).map(getPhaseLook);

    expect(looks[0]).toMatchObject({ dim: 0, rim: 0, bgRaw: rawColors.bgDark });

    const dims = looks.map((l) => l.dim);
    const rims = looks.map((l) => l.rim);
    expect(dims).toEqual([...dims].sort((a, b) => a - b));
    expect(rims).toEqual([...rims].sort((a, b) => a - b));

    // Every phase paints the screen a different colour, or two of them are the same fight.
    expect(new Set(looks.map((l) => l.bgRaw)).size).toBe(4);
  });

  it("clamps, and survives a fight seeded with no HP at all", () => {
    expect(getHpPercent(200, 400)).toBe(50);
    expect(getHpPercent(-10, 400)).toBe(0);
    expect(getHpPercent(900, 400)).toBe(100);
    // totalHp 0 would divide by zero and render a NaN% width.
    expect(getHpPercent(0, 0)).toBe(0);
  });
});

describe("BossArena damage trail", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReducedMotion = false;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("holds the trail at the old HP after a hit, then drains it to the new one", async () => {
    const root = await render(arena(TOTAL_HP));
    expect(barWidths(root)).toEqual(["100%", "100%"]);

    // A set lands: HP drops to half.
    await act(() => {
      return root.rerender(arena(200));
    });

    // The live bar moved immediately; the trail still shows where HP was.
    expect(barWidths(root)).toEqual(["100%", "50%"]);

    await act(() => {
      jest.advanceTimersByTime(1000);
    });

    // Trail caught up — the chunk has finished draining.
    expect(barWidths(root)).toEqual(["50%", "50%"]);
  });

  it("skips the hold entirely when reduced motion is on", async () => {
    mockReducedMotion = true;
    const root = await render(arena(TOTAL_HP));

    await act(() => {
      return root.rerender(arena(100));
    });

    // No timer advanced: both bars are already at the new value.
    expect(barWidths(root)).toEqual(["25%", "25%"]);
  });
});

/**
 * The status row swaps content instead of adding a row, so the arena's height stays a pure
 * function of the window and the CTA below it cannot move mid-workout. Showing a weakness *and* a
 * resistance is the case most likely to be "fixed" later by someone adding a second line.
 */
describe("BossArena status line", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReducedMotion = false;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("shows weakness and resistance together on one fixed-height row", async () => {
    const root = await render(
      arena(TOTAL_HP, { weaknessMuscle: "legs", resistanceMuscle: "chest" }),
    );

    // Both are named. Resistance halves damage and had never once said so on screen.
    // i18n is not initialised here, so `t()` echoes the key — which is exactly what we want to
    // assert: that both keys are looked up, and that `boss.resistance` finally has a caller.
    const row = root.getByLabelText(
      /boss\.weakness muscles\.legs.*boss\.resistance muscles\.chest/,
    );
    expect(root.getByText("muscles.legs")).toBeTruthy();
    expect(root.getByText("muscles.chest")).toBeTruthy();

    const style = row.props.style;
    const flat: Record<string, unknown> = Array.isArray(style)
      ? Object.assign({}, ...style.filter(Boolean))
      : ((style ?? {}) as Record<string, unknown>);
    expect(flat.height).toBe(16);
  });
});

/**
 * The gauge is the boss's health: a 10 dp bar with the figure beside it, and the one HP bar the
 * arena has. Its fill reads off `bossHpColor`, so the phase palette stays the only source.
 */
describe("BossArena gauge", () => {
  beforeEach(() => {
    mockReducedMotion = true;
  });

  const flat = (style: unknown) =>
    (Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : (style ?? {})) as Record<
      string,
      unknown
    >;

  it.each([
    [400, rawColors.resourceFire],
    [250, rawColors.resourceFire],
    [150, rawColors.error],
    [0, rawColors.error],
    [40, rawColors.error],
  ])("fills with the phase colour at %i HP", async (hp, colour) => {
    const root = await render(arena(hp));

    expect(root.getByTestId("boss-hp-fill")).toHaveStyle({ backgroundColor: colour });
  });

  it("is empty when the boss is down", async () => {
    const root = await render(arena(0));

    expect(barWidths(root)[1]).toBe("0%");
  });

  it("is 10 dp tall in a framed track, with the figure in the body face", async () => {
    const root = await render(arena(399));

    const track = flat(root.getByTestId("boss-hp-fill").parent?.props.style);
    expect(track.height).toBe(10);
    expect(track.borderTopWidth).toBe(1.5);
    const figure = root.getByTestId("boss-hp-figure");
    expect(figure).toHaveTextContent("399 / 400");
    expect(flat(figure.props.style).fontFamily).toBe(config.fonts.body.face[700].normal);
  });
});

describe("a hero boss's own pictures in the arena", () => {
  const FRESH = pngDataUri(11, 11);
  const WOUNDED = pngDataUri(12, 12);
  const DEFEATED = pngDataUri(13, 13);
  const LEGEND = pngDataUri(14, 14);
  const shown = async (hp: number, extra: Partial<React.ComponentProps<typeof BossArena>>) => {
    const root = await render(arena(hp, extra));
    // expo-image hands its source on as a list.
    return [root.getByTestId("boss-arena-art").props.source].flat()[0];
  };

  it("shows the photo of each form where it has one", async () => {
    const art = { fresh: FRESH, wounded: WOUNDED, defeated: DEFEATED, legendary: LEGEND };
    expect(await shown(TOTAL_HP, { art })).toEqual({ uri: FRESH });
    expect(await shown(TOTAL_HP * 0.4, { art })).toEqual({ uri: WOUNDED });
    expect(await shown(0, { art })).toEqual({ uri: DEFEATED });
    expect(await shown(TOTAL_HP, { art, tier: 1 })).toEqual({ uri: LEGEND });
  });

  it("a form with no photo of its own falls back to the normal photo, with the same treatments", async () => {
    const art = { fresh: FRESH };
    expect(await shown(TOTAL_HP * 0.4, { art })).toEqual({ uri: FRESH });
    expect(await shown(0, { art })).toEqual({ uri: FRESH });
    expect(await shown(TOTAL_HP, { art, tier: 1 })).toEqual({ uri: FRESH });
  });

  it("with no normal photo, a form without one is the painted monster's own", async () => {
    // Only the defeated photo: a standing boss is the painting, the fallen one is the photo.
    const art = { defeated: DEFEATED };
    const standing = await shown(TOTAL_HP, { art });
    expect(standing).not.toEqual({ uri: DEFEATED });
    expect(standing).toEqual(await shown(TOTAL_HP, {}));
    expect(await shown(0, { art })).toEqual({ uri: DEFEATED });
  });
});

describe("BossArena haptics", () => {
  const hit = (isCritical: boolean) => ({
    damage: 40,
    isCritical,
    weaknessBonus: false,
  });

  beforeEach(() => mockSuccess.mockClear());

  it("feels a critical hit, once, and not an ordinary one", async () => {
    const root = await render(arena(TOTAL_HP, { lastDamage: null }));
    await act(() => root.rerender(arena(360, { lastDamage: hit(false) })));
    expect(mockSuccess).not.toHaveBeenCalled();

    const crit = hit(true);
    await act(() => root.rerender(arena(320, { lastDamage: crit })));
    expect(mockSuccess).toHaveBeenCalledTimes(1);

    // The same hit seen again (a re-render) is not a second hit.
    await act(() => root.rerender(arena(320, { lastDamage: crit })));
    expect(mockSuccess).toHaveBeenCalledTimes(1);
  });

  it("feels the blow that fells the boss, though it is not a critical one", async () => {
    const root = await render(arena(40, { lastDamage: null }));
    await act(() => root.rerender(arena(0, { lastDamage: hit(false) })));
    expect(mockSuccess).toHaveBeenCalledTimes(1);
  });

  it("does not replay the hit already on screen when the arena mounts", async () => {
    await render(arena(0, { lastDamage: hit(true) }));
    expect(mockSuccess).not.toHaveBeenCalled();
  });
});
