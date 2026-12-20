// G8L-24: the change ritual on the Village tab plays once per change, is skippable, and under reduced motion
// moves no camera and plays nothing.

import { readFileSync } from "node:fs";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Text } from "react-native";
import type { EntityViewProps } from "@/components/village/engine/kinds";
import { CrossFade } from "@/components/village/engine/kinds/Ritual";
import { peakCaption, useGrowth } from "@/components/village/engine/runtime/useGrowth";
import { useLevelRitual, useRankStarts } from "@/components/village/engine/runtime/useRitual";
import { compose } from "@/components/village/engine/runtime/useScene";
import { seenLevel, useChangeRitual } from "@/components/village/useChangeRitual";
import { preferences } from "@/db/preferences";
import { FADE_MS, RANK } from "@/src/engine/behaviour/ritual";
import type { BuildingId, Entity } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { playHit } from "@/src/sounds";
import type { VillageEvent } from "@/src/village/events";
import type { GrowthContext } from "@/src/village/growth";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/src/sounds", () => ({ playHit: jest.fn(), setVillage: jest.fn() }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("@/db/preferences", () => ({
  preferences: { getBigFeastsShown: jest.fn(), markBigFeastShown: jest.fn() },
}));

const ID: BuildingId = "forge";
const claim: Extract<VillageEvent, { type: "claimRequested" }> = {
  type: "claimRequested",
  ids: [ID],
  via: "map",
  stages: [ID],
};
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const onClaim = jest.fn();
const shoot = jest.fn();
const focus = jest.fn();
const shake = jest.fn();
const play = async (ctx: GrowthContext) => {
  const h = await renderHook(() =>
    useGrowth({
      ctx: { ritual: true, ...ctx },
      moment: true,
      levels: { forge: 5 } as never,
      onClaim,
      focus,
      shake,
    }),
  );
  await act(() => h.result.current.dispatch(claim));
  return h;
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => jest.useRealTimers());

describe("a building's ritual", () => {
  test("plays its whole clock, eases the camera in, and claims once at its end", async () => {
    const h = await play({});
    expect(focus).toHaveBeenCalledWith([ID], RANK.glide);
    expect(h.result.current.ritual?.ids).toEqual([ID]);
    // the old body stands under the scaffold: nothing is masked
    expect(h.result.current.view?.masked).toEqual([]);
    await advance(RANK.reveal + 100);
    expect(playHit).toHaveBeenCalledTimes(2); // the build beat, then the reveal
    await advance(RANK.hold - RANK.reveal);
    // the hold line: the building and its new rank, in the existing reward copy
    expect(h.result.current.caption).toEqual(
      expect.objectContaining({
        key: "village.reward_title",
        params: expect.objectContaining({ level: 5 }),
      }),
    );
    expect(onClaim).not.toHaveBeenCalled();
    await advance(RANK.end - RANK.hold);
    expect(onClaim).toHaveBeenCalledTimes(1);
    expect(h.result.current.ritual).toBeNull();
    await advance(10000);
    expect(onClaim).toHaveBeenCalledTimes(1);
  });

  // PR3: the ritual says why, from the building's own muscle or practice (decided: the building's, not the session's).
  test.failing("its hold line names the effort that raised it: the forge, the chest", async () => {
    const h = await play({});
    await advance(RANK.hold + 100);
    expect(h.result.current.caption?.why).toBe("village.ritual_why_chest");
  });

  test.failing("a practice building names its practice; a building with neither says no why", () => {
    expect(peakCaption("druid_grove", 3, 1000).why).toBe("village.ritual_why_yoga");
    expect(peakCaption("wizard_tower", 3, 1000).why).toBe("village.ritual_why_calisthenics");
    expect(peakCaption("campfire", 3, 1000).why).toBeUndefined();
    expect(peakCaption("monument", 3, 1000).why).toBeUndefined();
  });

  test("a touch skips it: claimed at once, nothing left playing", async () => {
    const h = await play({});
    await advance(800);
    await act(() => h.result.current.touch());
    expect(onClaim).toHaveBeenCalledTimes(1);
    expect(h.result.current.playing).toBe(false);
    expect(h.result.current.ritual).toBeNull();
  });

  test("nothing plays and nothing is claimed without the player's tap", async () => {
    const h = await renderHook(() =>
      useGrowth({ ctx: { ritual: true }, moment: true, onClaim, focus, shake }),
    );
    await advance(10000);
    expect(h.result.current.ritual).toBeNull();
    expect(focus).not.toHaveBeenCalled();
    expect(onClaim).not.toHaveBeenCalled();
  });

  test("its scaffold reaches the taller body and its peak knows the new body's windows, composed once", async () => {
    const base = villageInput(6, "day", null, "standard", 1, undefined, "max", { forge: 4 });
    const input = {
      ...base,
      village: { ...base.village, buildings: { ...base.village.buildings, forge: 5 } },
    };
    const scene = compose(base, {});
    const old = scene.layers.objects.find((e) => e.id === "building:forge");
    const h = await renderHook(() => useRankStarts({ ids: [ID] }, input, scene));
    const start = h.result.current?.get("building:forge");
    expect(start?.kind).toBe("rank");
    // the top of the painted body, above the pose's default fifth
    expect(start?.top).toBeDefined();
    expect(start?.top ?? 0).toBeGreaterThan(old?.pose.y ?? 0);
    expect(start?.windows?.length).toBeGreaterThan(0);
    const first = h.result.current;
    await h.rerender({});
    expect(h.result.current).toBe(first);
  });

  test("under reduced motion: no camera, no ritual, the claim alone", async () => {
    const h = await play({ reducedMotion: true });
    await advance(10000);
    expect(focus).not.toHaveBeenCalled();
    expect(shake).not.toHaveBeenCalled();
    expect(h.result.current.ritual).toBeNull();
    expect(onClaim).toHaveBeenCalledTimes(1);
  });
});

describe("a level's ritual", () => {
  // G8L-33: the decor and district pieces of 5 to 6 are parked; the first change with a new piece is 6 to 7, the keep's crown
  const change = { from: 6, to: 7 };
  const input = villageInput(7, "day", null, "standard", 1);
  const mount = (o: { reducedMotion?: boolean; drawnLevel?: number; onSeen?: jest.Mock }) =>
    renderHook(
      (p: { drawnLevel: number }) =>
        useLevelRitual({
          change,
          input,
          drawnLevel: p.drawnLevel,
          ready: true,
          focused: true,
          reducedMotion: o.reducedMotion ?? false,
          opening: { zoom: 0.6, x: 300, y: 300 },
          area: { w: 412, h: 775 },
          shoot,
          onSeen: o.onSeen,
        }),
      { initialProps: { drawnLevel: o.drawnLevel ?? 7 } },
    );
  const hidden = (h: { result: { current: ReturnType<typeof useLevelRitual> } }) =>
    h.result.current.ritual?.t.get() === 0;

  test("holds the new pieces hidden until the new level is drawn, plays, and is seen once", async () => {
    const onSeen = jest.fn();
    const h = await mount({ drawnLevel: 6, onSeen });
    expect(h.result.current.ritual?.starts.size).toBeGreaterThan(0);
    expect(hidden(h)).toBe(true);
    await advance(10000);
    expect(onSeen).not.toHaveBeenCalled();
    await h.rerender({ drawnLevel: 7 });
    // the camera leads: its first move as soon as the new level is drawn
    await advance(10);
    expect(shoot).toHaveBeenCalled();
    // only a building is named at the peak: this change's main piece is the keep's crown (the app's ranks do not
    // move with the level, so a level adds decor; a building comes through Evolve), so no line shows
    let named = false;
    for (let t = 0; t < 7000; t += 100) {
      await advance(100);
      named ||= h.result.current.caption !== null;
    }
    expect(named).toBe(false);
    await advance(10000);
    expect(onSeen.mock.calls).toEqual([[7]]);
    expect(h.result.current.ritual).toBeNull();
    await advance(20000);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  test("every piece is a rank-free beat: one main, the rest minor", async () => {
    const h = await mount({});
    const kinds = [...(h.result.current.ritual?.starts.values() ?? [])].map((s) => s.kind);
    expect(kinds.filter((k) => k === "main")).toHaveLength(1);
    expect(kinds.every((k) => k === "main" || k === "piece")).toBe(true);
  });

  test("a touch skips it: every piece shown, seen once", async () => {
    const onSeen = jest.fn();
    const h = await mount({ onSeen });
    await advance(300);
    await act(() => h.result.current.skip());
    expect(onSeen.mock.calls).toEqual([[7]]);
    expect(h.result.current.ritual).toBeNull();
  });

  test("under reduced motion: a cross-fade of the new pieces, all at once, no beats", async () => {
    const onSeen = jest.fn();
    const h = await mount({ reducedMotion: true, onSeen });
    const starts = [...(h.result.current.ritual?.starts.values() ?? [])];
    expect(starts.length).toBeGreaterThan(0);
    expect(starts.every((s) => s.kind === "fade" && s.delay === 0)).toBe(true);
    await advance(FADE_MS + 10);
    expect(onSeen.mock.calls).toEqual([[7]]);
  });
});

// PR1 item 5: the level ritual starts only while the tab is focused; losing focus stops it WITHOUT onSeen, so it plays again
describe("a level's ritual and the tab's focus", () => {
  const change = { from: 6, to: 7 };
  const input = villageInput(7, "day", null, "standard", 1);
  const mount = (onSeen: jest.Mock, focused: boolean, area?: { w: number; h: number }) =>
    renderHook(
      (p: { focused: boolean; area?: { w: number; h: number } }) =>
        useLevelRitual({
          change,
          input,
          drawnLevel: 7,
          ready: true,
          reducedMotion: false,
          focused: p.focused,
          opening: { zoom: 0.6, x: 300, y: 300 },
          area: p.area ?? { w: 412, h: 775 },
          shoot,
          onSeen,
        }),
      { initialProps: { focused, area } },
    );

  test("not focused: nothing plays and nothing is seen, then it plays once focus comes", async () => {
    const onSeen = jest.fn();
    const h = await mount(onSeen, false);
    await advance(30000);
    expect(shoot).not.toHaveBeenCalled();
    expect(onSeen).not.toHaveBeenCalled();
    // the new pieces stay held hidden while it waits
    expect(h.result.current.ritual?.t.get()).toBe(0);
    await h.rerender({ focused: true });
    await advance(10);
    expect(shoot).toHaveBeenCalled();
    await advance(30000);
    expect(onSeen.mock.calls).toEqual([[7]]);
  });

  test("losing focus mid-ritual stops it without marking it seen; refocused, it plays again from the start", async () => {
    const onSeen = jest.fn();
    const h = await mount(onSeen, true);
    await advance(10);
    expect(shoot).toHaveBeenCalled();
    await advance(2000);
    const moves = shoot.mock.calls.length;
    await h.rerender({ focused: false });
    await advance(30000);
    // no more camera moves, and never seen: the preference would not be written
    expect(shoot).toHaveBeenCalledTimes(moves);
    expect(onSeen).not.toHaveBeenCalled();
    expect(h.result.current.ritual).not.toBeNull();
    shoot.mockClear();
    await h.rerender({ focused: true });
    await advance(10);
    // the first shot again, and the whole ritual to its end
    expect(shoot).toHaveBeenCalled();
    await advance(30000);
    expect(onSeen.mock.calls).toEqual([[7]]);
    expect(h.result.current.ritual).toBeNull();
  });

  // PR1 R7
  test("stopped by a focus loss, it plays again framed for the area the map has by then", async () => {
    const turned = { w: 775, h: 412 };
    const fresh = await mount(jest.fn(), true, turned);
    await advance(10);
    const want = shoot.mock.calls[0];
    expect(want).toBeDefined();
    await fresh.unmount();
    shoot.mockClear();
    const h = await mount(jest.fn(), true);
    await advance(2000);
    expect(shoot.mock.calls[0]).not.toEqual(want);
    await h.rerender({ focused: false });
    await h.rerender({ focused: false, area: turned });
    shoot.mockClear();
    await h.rerender({ focused: true, area: turned });
    await advance(10);
    expect(shoot.mock.calls[0]).toEqual(want);
  });

  test("focused all along, it is seen once at its end (guard)", async () => {
    const onSeen = jest.fn();
    await mount(onSeen, true);
    await advance(30000);
    expect(onSeen.mock.calls).toEqual([[7]]);
  });
});

describe("the Village tab's door", () => {
  const get = preferences.getBigFeastsShown as jest.Mock;
  const mark = preferences.markBigFeastShown as jest.Mock;
  const args = (o: Partial<Parameters<typeof useChangeRitual>[0]> = {}) => ({
    on: true,
    focused: true,
    level: 6,
    ...o,
  });

  test("seenLevel reads the highest marked level", () => {
    expect(seenLevel(["tier:6", "village-level:4", "village-level:5"])).toBe(5);
    expect(seenLevel(["reveal"])).toBeNull();
  });

  test("the first read ever marks today's level seen: an update replays nothing", async () => {
    get.mockResolvedValue([]);
    mark.mockResolvedValue(undefined);
    const h = await renderHook(() => useChangeRitual(args()));
    await waitFor(() => expect(mark).toHaveBeenCalledWith("village-level:6"));
    expect(h.result.current.levelChange).toBeNull();
  });

  test("a level above the seen one is a change, once: seen, it is not one any more", async () => {
    get.mockResolvedValue(["village-level:5"]);
    mark.mockResolvedValue(undefined);
    const h = await renderHook(() => useChangeRitual(args()));
    await waitFor(() => expect(h.result.current.levelChange).toEqual({ from: 5, to: 6 }));
    await act(() => h.result.current.onLevelSeen(6));
    expect(mark).toHaveBeenCalledWith("village-level:6");
    expect(h.result.current.levelChange).toBeNull();
  });

  test("G8L-49: a level gained while on the tab plays at once; killed before its end, it plays again at the next opening", async () => {
    get.mockResolvedValue(["village-level:5"]);
    mark.mockResolvedValue(undefined);
    const h = await renderHook((p: { level: number }) => useChangeRitual(args(p)), {
      initialProps: { level: 5 },
    });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(h.result.current.levelChange).toBeNull();
    await h.rerender({ level: 6 });
    expect(h.result.current.levelChange).toEqual({ from: 5, to: 6 });
    // the app is killed mid-ritual: nothing was marked, so the database still says 5
    await h.unmount();
    expect(mark).not.toHaveBeenCalled();
    const again = await renderHook(() => useChangeRitual(args()));
    await waitFor(() => expect(again.result.current.levelChange).toEqual({ from: 5, to: 6 }));
  });

  // PR1 item 6: the session panel's `armed` waits for this read, or it would open before a level change is known
  test("`read` is false until the seen-levels read has answered, then true with the change in the same render", async () => {
    let answer: (ids: string[]) => void = () => {};
    get.mockReturnValue(
      new Promise<string[]>((resolve) => {
        answer = resolve;
      }),
    );
    mark.mockResolvedValue(undefined);
    const h = await renderHook(() => useChangeRitual(args()));
    expect(h.result.current.read).toBe(false);
    expect(h.result.current.levelChange).toBeNull();
    await act(async () => answer(["village-level:5"]));
    expect(h.result.current.read).toBe(true);
    expect(h.result.current.levelChange).toEqual({ from: 5, to: 6 });
  });

  test("a failed read is reported and counts as done: the panel must not wait for good", async () => {
    const boom = new Error("preferences gone");
    get.mockRejectedValue(boom);
    mark.mockResolvedValue(undefined);
    const h = await renderHook(() => useChangeRitual(args()));
    await waitFor(() => expect(h.result.current.read).toBe(true));
    expect(reportError).toHaveBeenCalledWith("village.ritualSeen", boom);
    expect(h.result.current.levelChange).toBeNull();
  });

  test("off, there is nothing to read and `read` is true (guard: the panel must not wait on a ritual that is off)", async () => {
    const h = await renderHook(() => useChangeRitual(args({ on: false })));
    expect(h.result.current.read).toBe(true);
  });

  test("off, it reads nothing", async () => {
    await renderHook(() => useChangeRitual(args({ on: false })));
    expect(get).not.toHaveBeenCalled();
  });

  test("it has no door to a claim: a building rises only on the player's tap (VI-29)", () => {
    expect(readFileSync("components/village/useChangeRitual.ts", "utf8")).not.toContain(
      "claimRequested",
    );
    const scene = readFileSync("components/village/VillageScene.tsx", "utf8");
    const at = scene.indexOf("useChangeRitual({");
    expect(scene.slice(at, scene.indexOf("});", at))).not.toContain("claim");
  });
});

// biome-ignore lint/style/useComponentExportOnlyModules: a stand-in kind view for the cross-fade, local to this suite
function Body({ entity: e }: EntityViewProps) {
  return <Text testID={`body-${e.slot[0]?.visual}`}>x</Text>;
}

describe("reduced motion's cross-fade of a building", () => {
  const entity = (visual: string) =>
    ({
      id: "building:forge",
      kind: "building",
      slot: [{ part: "body", visual }],
      pose: { x: 0, y: 0, w: 10, h: 10 },
      footprint: { corner: [0, 0], size: [2, 2] },
    }) as unknown as Entity;

  test("the old painting is drawn over the new one, then gone after FADE_MS", async () => {
    const view = (visual: string) => (
      <CrossFade entity={entity(visual)} light="day" View={Body} reducedMotion>
        <Body entity={entity(visual)} light="day" hidden={false} />
      </CrossFade>
    );
    const r = await render(view("solid"));
    expect(screen.queryAllByTestId("body-solid")).toHaveLength(1);
    await r.rerender(view("grand"));
    expect(screen.queryAllByTestId("body-grand")).toHaveLength(1);
    expect(screen.queryAllByTestId("body-solid")).toHaveLength(1);
    await advance(FADE_MS + 10);
    expect(screen.queryAllByTestId("body-solid")).toHaveLength(0);
  });
});
