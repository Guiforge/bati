import "./helpers/gestureRuntime";
import { act, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Caption } from "@/components/village/engine/layers/Caption";
import { captionLengths } from "@/components/village/engine/runtime/captions";
import { useGrowth } from "@/components/village/engine/runtime/useGrowth";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { i18n } from "@/i18n";
import type { BuildingId } from "@/src/engine/scene/types";
import type { VillageEvent } from "@/src/village/events";
import { captionMs, type GrowthContext, type VisualStage } from "@/src/village/growth";
import { villageInput } from "@/tools/engine/scene-cmd";
import en from "../locales/en.json";
import fr from "../locales/fr.json";

jest.mock("@/src/sounds", () => ({ playHit: jest.fn(), setVillage: jest.fn() }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

type Lines = Record<string, Record<string, string>>;
const LINES = {
  fr: (fr as unknown as { village: { iso: { legende: Lines } } }).village.iso.legende,
  en: (en as unknown as { village: { iso: { legende: Lines } } }).village.iso.legende,
};
const keyOf = (id: string, stage: string) => `village.iso.legende.${id}.${stage}`;
const line = (lang: "fr" | "en", id: string, stage: string) => LINES[lang][id]?.[stage] ?? "";

// Every existing line of a language with its real length, from the one builder the screen uses.
const captionsOf = (lang: "fr" | "en") => captionLengths(LINES[lang]);
const ID: BuildingId = "campfire";
const STAGE: VisualStage = "solid";
const HOLD_AT = 1700; // camera 120 + site 580 + moment 1000
const claimOf = (id: BuildingId): Extract<VillageEvent, { type: "claimRequested" }> => ({
  type: "claimRequested",
  ids: [id],
  via: "map",
  stages: [id],
});
const ctxOf = (
  id: BuildingId,
  stage: VisualStage,
  fontScale = 1,
  lang: "fr" | "en" = "fr",
): GrowthContext => ({
  visualStages: new Map([[id, stage]]),
  captions: captionsOf(lang),
  fontScale,
});
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

const onClaim = jest.fn();
let api: ReturnType<typeof useGrowth>;
// biome-ignore lint/style/useComponentExportOnlyModules: a test harness
function Harness({ ctx }: { ctx: GrowthContext }) {
  api = useGrowth({ ctx, moment: true, onClaim, focus: jest.fn(), shake: jest.fn() });
  return <Caption caption={api.caption} />;
}
const play = async (
  id: BuildingId,
  stage: VisualStage,
  fontScale = 1,
  lang: "fr" | "en" = "fr",
) => {
  await render(<Harness ctx={ctxOf(id, stage, fontScale, lang)} />);
  await act(() => api.dispatch(claimOf(id)));
};
const shown = () => screen.queryByTestId("village-caption")?.props.children;

// the shortest and the longest fr line, to straddle the 1 500 ms floor
const all = Object.entries(LINES.fr).flatMap(([id, s]) =>
  Object.entries(s).map(([stage, text]) => ({ id, stage, text })),
);
const sorted = [...all].sort((a, b) => a.text.length - b.text.length);
const short = sorted[0] as (typeof all)[number];
const long = sorted[sorted.length - 1] as (typeof all)[number];

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  jest.clearAllMocks();
  villageRuntime.camera = undefined;
});
afterEach(() => {
  jest.useRealTimers();
});

describe("growth caption", () => {
  test.each(["fr", "en"] as const)(
    "the hold shows the %s line of its building and visual stage",
    async (lang) => {
      await i18n.changeLanguage(lang);
      await play(ID, STAGE, 1, lang);
      expect(shown()).toBeUndefined();
      await advance(HOLD_AT + 100);
      expect(api.caption).toEqual({
        key: keyOf(ID, STAGE),
        durationMs: captionMs(line(lang, ID, STAGE).length, 1),
      });
      expect(shown()).toBe(line(lang, ID, STAGE));
      expect(shown()).not.toBe("");
    },
  );

  test.each([
    ["short", short, 1],
    ["long", long, 1],
    ["short", short, 1.3],
    ["long", long, 1.3],
  ] as const)(
    "a %s line stays up exactly its reducer duration at font scale %s",
    async (_n, l, scale) => {
      await i18n.changeLanguage("fr");
      await play(l.id as BuildingId, l.stage as VisualStage, scale);
      const ms = captionMs(l.text.length, scale);
      await advance(HOLD_AT + ms - 100);
      expect(shown()).toBe(l.text);
      await advance(200);
      expect(shown()).toBeUndefined();
      expect(api.caption).toBeNull();
    },
  );

  // PR3: the ritual's line says why under the building and its rank.
  test.failing("a caption with a why shows it as a second line", async () => {
    await i18n.changeLanguage("en");
    await render(
      <Caption
        caption={{
          key: "village.reward_title",
          durationMs: 1000,
          params: { building: "The Forge", level: 5 },
          why: "village.ritual_why_chest",
        }}
      />,
    );
    expect(shown()).toBe("The Forge, rank 5");
    expect(screen.getByTestId("village-caption-why").props.children).toBe(
      "Your chest training raised it.",
    );
  });

  test("a caption without a why has one line (guard)", async () => {
    await i18n.changeLanguage("en");
    await render(<Caption caption={{ key: "village.reward_title", durationMs: 1000 }} />);
    expect(screen.queryByTestId("village-caption-why")).toBeNull();
  });

  test("a larger font scale keeps the same line up longer", async () => {
    await i18n.changeLanguage("fr");
    await play(long.id as BuildingId, long.stage as VisualStage, 1.3);
    await advance(HOLD_AT + captionMs(long.text.length, 1) + 100);
    expect(shown()).toBe(long.text);
  });

  test.each(["legendary", "mythic"] as const)(
    "a rise to %s with no line shows no caption and the growth still ends",
    async (stage) => {
      expect(captionsOf("fr").has(keyOf("forge", stage))).toBe(false);
      await i18n.changeLanguage("fr");
      await play("forge", stage);
      for (const ms of [HOLD_AT + 100, 500, 1000]) {
        await advance(ms);
        expect(api.caption).toBeNull();
        expect(screen.queryByTestId("village-caption")).toBeNull();
      }
      await advance(500);
      expect(onClaim).toHaveBeenCalledTimes(1);
      expect(api.playing).toBe(false);
    },
  );

  test("a lower input is a plain swap: VillageMap plays no growth, no caption, no claim", async () => {
    await i18n.changeLanguage("fr");
    const tree = (n: number) => (
      <GestureHandlerRootView>
        <VillageMap
          moment
          input={villageInput(n, "day", null, "standard", 1)}
          growth={{ onClaim, ctx: ctxOf(ID, "grand") }}
        />
      </GestureHandlerRootView>
    );
    const r = await render(tree(6));
    await advance(1000);
    await r.rerender(tree(5));
    for (let i = 0; i < 10; i++) {
      await advance(1000);
      expect(screen.queryByTestId("village-caption", { hidden: true })).toBeNull();
    }
    expect(onClaim).not.toHaveBeenCalled();
  });

  test("VillageMap shows the caption of its growth through the Overlay", async () => {
    await i18n.changeLanguage("fr");
    await render(
      <GestureHandlerRootView>
        <VillageMap
          moment
          input={villageInput(6, "day", null, "standard", 1)}
          growth={{ request: claimOf(ID), onClaim, ctx: ctxOf(ID, STAGE) }}
        />
      </GestureHandlerRootView>,
    );
    expect(screen.queryByTestId("village-caption", { hidden: true })).toBeNull();
    await advance(HOLD_AT + 100);
    expect(screen.getByTestId("village-caption", { hidden: true }).props.children).toBe(
      line("fr", ID, STAGE),
    );
    await advance(captionMs(line("fr", ID, STAGE).length, 1));
    expect(screen.queryByTestId("village-caption", { hidden: true })).toBeNull();
  });

  test("the caption sits in screen space: inside the map, outside the camera", async () => {
    await i18n.changeLanguage("fr");
    await render(
      <GestureHandlerRootView>
        <VillageMap
          moment
          input={villageInput(6, "day", null, "standard", 1)}
          growth={{ request: claimOf(ID), onClaim, ctx: ctxOf(ID, STAGE) }}
        />
      </GestureHandlerRootView>,
    );
    await advance(HOLD_AT + 100);
    let node = screen.getByTestId("village-caption", { hidden: true }).parent;
    const ids: unknown[] = [];
    while (node) {
      ids.push(node.props.testID);
      node = node.parent;
    }
    expect(ids).toContain("village-map");
    expect(ids).not.toContain("village-camera");
  });
});
