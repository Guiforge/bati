import assert from "node:assert/strict";
import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { makeMutable } from "react-native-reanimated";
import { Moment } from "@/components/village/engine/layers/Moment";
import { Overlay } from "@/components/village/engine/layers/Overlay";
import { footprintCorners, type MomentDraw } from "@/components/village/engine/runtime/moment";
import { resetVillageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { FLAME_LIFT } from "@/src/engine/effects/motion";
import type { BuildingId } from "@/src/engine/scene/types";
import { sceneOf, villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/src/sounds", () => ({ playHit: jest.fn(), setVillage: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

type Node = NonNullable<typeof screen.root>;
const input = villageInput(12, "day", null, "standard", 1);
const [A, B, C] = Object.keys(input.drawn) as [BuildingId, BuildingId, BuildingId];
const all = (pred: (n: Node) => boolean) => {
  assert(screen.root);
  return screen.root.queryAll(pred, { includeSelf: true });
};
const byId = (id: string) => screen.queryByTestId(id, { hidden: true });
const overlayIds = () =>
  all((n) => typeof n.props.testID === "string" && n.props.testID.startsWith("overlay:")).map(
    (n) => n.props.testID as string,
  );
// G8L-93: the layer always mounts the marks (a coin on every ranked building, the best ones' medals); the claim
// hosts are the rest: pin, glow, column, ring.
const claimIds = () => overlayIds().filter((i) => !/\/(plaque|medal)$/.test(i));
const svgsIn = (node: Node) =>
  node.queryAll((n) => n.type === "RNSVGSvgView", { includeSelf: true }).length;

describe("VillageMap claim overlay", () => {
  test("claimable buildings get a hammer host, the others none", async () => {
    await render(<VillageMap input={input} claimable={[A, B]} />);
    expect(byId(`overlay:${A}/hammer`)).not.toBeNull();
    expect(byId(`overlay:${B}/hammer`)).not.toBeNull();
    expect(byId(`overlay:${C}/hammer`)).toBeNull();
  });

  test("an empty or missing claimable list mounts no claim host, the marks alone", async () => {
    await render(<VillageMap input={input} claimable={[]} />);
    expect(claimIds()).toEqual([]);
    expect(overlayIds().length).toBeGreaterThan(0);
    await screen.unmount();
    await render(<VillageMap input={input} />);
    expect(claimIds()).toEqual([]);
  });

  test("the hammer is gone once the building is no longer claimable", async () => {
    const view = await render(<VillageMap input={input} claimable={[A]} />);
    expect(byId(`overlay:${A}/hammer`)).not.toBeNull();
    await view.rerender(<VillageMap input={input} claimable={[]} />);
    expect(byId(`overlay:${A}/hammer`)).toBeNull();
  });

  test("a claimable building has a glow host", async () => {
    await render(<VillageMap input={input} claimable={[A]} />);
    expect(byId(`overlay:${A}/glow`)).not.toBeNull();
  });

  test("five claimable buildings: five hammers, the first four glow, one Svg each", async () => {
    const ids = Object.keys(input.drawn).slice(0, 5) as BuildingId[];
    await render(<VillageMap input={input} claimable={ids} />);
    const got = claimIds();
    expect(got.filter((i) => i.endsWith("/hammer")).length).toBe(5);
    expect(got.filter((i) => i.endsWith("/glow")).length).toBe(4);
    for (const id of got) {
      const host = byId(id);
      assert(host);
      expect(svgsIn(host)).toBe(1);
    }
  });

  test("each hammer host holds exactly one Svg", async () => {
    await render(<VillageMap input={input} claimable={[A, B]} />);
    for (const id of [A, B]) {
      const host = byId(`overlay:${id}/hammer`);
      assert(host);
      expect(svgsIn(host)).toBe(1);
    }
  });
});

describe("VillageMap claim overlay while a growth plays", () => {
  // camera 120 + site 580 + moment 1000 + hold 1000 + pulse 1000
  const WHOLE = 3700;
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const rank0 = { ...input, drawn: { ...input.drawn, [A]: 0 } } as typeof input;
  const request = { type: "claimRequested", ids: [A], via: "map", stages: [A] } as const;
  const tree = (claimable: readonly BuildingId[]) => (
    <VillageMap
      moment
      input={rank0}
      claimable={claimable}
      growth={{ request, onClaim: jest.fn() }}
    />
  );
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test("the heap host holds one Svg and no image, and the playing building has no hammer", async () => {
    await render(tree([A, B]));
    await advance(300);
    const site = byId(`building:${A}/site`);
    assert(site);
    expect(svgsIn(site)).toBe(1);
    expect(
      site.queryAll((n) => n.type === "ViewManagerAdapter_ExpoImage", { includeSelf: true }),
    ).toEqual([]);
    expect(byId(`overlay:${A}/hammer`)).toBeNull();
    expect(byId(`overlay:${B}/hammer`)).not.toBeNull();
  });

  test("the site stands until the moment's swap, which takes it for good, however long the write takes", async () => {
    await render(tree([A, B]));
    await advance(900); // moment starts at 700, swaps at 700 + 270
    expect(byId(`building:${A}/site`)).not.toBeNull();
    expect(byId(`building:${A}/body`)).toBeNull();
    await advance(150);
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${A}/body`)).not.toBeNull();
    await advance(WHOLE);
    await advance(5000);
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`overlay:${A}/hammer`)).toBeNull();
    expect(byId(`overlay:${B}/hammer`)).not.toBeNull();
  });

  test("a played building ready again after the screen dropped it gets its hammer back", async () => {
    const view = await render(tree([A, B]));
    await advance(WHOLE + 500);
    await view.rerender(tree([B]));
    expect(byId(`overlay:${A}/hammer`)).toBeNull();
    await view.rerender(tree([A, B]));
    expect(byId(`overlay:${A}/hammer`)).not.toBeNull();
  });
});

describe("VillageMap site through the swap", () => {
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const rank0 = { ...input, drawn: { ...input.drawn, [A]: 0 } } as typeof input;
  const risen = { ...input, drawn: { ...input.drawn, [A]: 1 } } as typeof input;
  const request = { type: "claimRequested", ids: [A], via: "map", stages: [A] } as const;
  const tree = (i: typeof input) => (
    <VillageMap moment input={i} claimable={[A]} growth={{ request, onClaim: jest.fn() }} />
  );
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test("the site stands until the moment's swap, then is gone through hold and pulse and after the rise", async () => {
    const view = await render(tree(rank0));
    await advance(900);
    expect(byId(`building:${A}/site`)).not.toBeNull();
    expect(byId(`building:${A}/body`)).toBeNull();
    for (const ms of [150, 1000, 1000]) {
      await advance(ms);
      expect(byId(`building:${A}/site`)).toBeNull();
      expect(byId(`building:${A}/body`)).not.toBeNull();
    }
    await advance(750);
    await view.rerender(tree(risen));
    await advance(10);
    expect(byId(`building:${A}/site`)).toBeNull();
    await advance(6000);
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${A}/body`)).not.toBeNull();
  });
});

describe("VillageMap swap with a running clock", () => {
  const live = { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false };
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const rank0 = { ...input, drawn: { ...input.drawn, [A]: 0 } } as typeof input;
  const risen = { ...input, drawn: { ...input.drawn, [A]: 1 } } as typeof input;
  const request = { type: "claimRequested", ids: [A], via: "map", stages: [A] } as const;
  const tree = (i: typeof input) => (
    <VillageMap
      moment
      input={i}
      claimable={[A]}
      life={live}
      growth={{ request, onClaim: jest.fn() }}
    />
  );
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
    // an earlier describe leaves plan/drawnInput/openQuality behind, and this clock then costs 8x per tick (4.7 s vs 0.6 s, 5 s timeout)
    resetVillageRuntime();
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test("a played building lands at the moment's swap with its scaffold gone, whatever the clock reads", async () => {
    const view = await render(tree(rank0));
    await act(async () => {});
    await advance(3900); // the growth is over, the clock is mid-cycle (about 3900 of 5000)
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
    await view.rerender(tree(risen));
    await advance(500); // clock about 4400, the rest pose is at 5000
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
    await advance(7000); // past 10000
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
  });

  test("a drawn building rising a stage is repainted at the moment's swap, not at the clock's rest pose", async () => {
    const low = { ...input, drawn: { ...input.drawn, [A]: 1 } } as typeof input;
    const uri = () => byId(`building:${A}/body`)?.props.source?.[0]?.uri as string | undefined;
    const view = await render(tree(low));
    await act(async () => {});
    await advance(900); // moment under way, before its swap
    const before = uri();
    assert(before);
    expect(byId(`building:${A}/site`)).not.toBeNull();
    await advance(3000); // the growth is over, the clock is mid-cycle
    const landed = uri();
    assert(landed);
    expect(landed).not.toBe(before);
    expect(byId(`building:${A}/site`)).toBeNull();
    await view.rerender(tree(input)); // drawn rises from 1 to its full rank: the swap already drew it
    await advance(500);
    expect(uri()).toBe(landed);
    expect(byId(`building:${A}/site`)).toBeNull();
    await advance(7000);
    expect(uri()).toBe(landed);
    expect(byId(`building:${A}/site`)).toBeNull();
  });

  test("a growth with no moment keeps the old painting until the clock rests, with no site", async () => {
    const low = { ...input, drawn: { ...input.drawn, [A]: 1 } } as typeof input;
    const uri = () => byId(`building:${A}/body`)?.props.source?.[0]?.uri as string | undefined;
    const quiet = (i: typeof input) => (
      <VillageMap
        input={i}
        claimable={[A]}
        life={live}
        growth={{ request, onClaim: jest.fn(), ctx: { moment: false } }}
      />
    );
    const view = await render(quiet(low));
    await act(async () => {});
    await advance(3900); // the claim went straight to its write, the clock is mid-cycle
    const old = uri();
    assert(old);
    await view.rerender(quiet(input));
    await advance(500); // clock about 4400, the rest pose is at 5000
    expect(uri()).toBe(old);
    expect(byId(`building:${A}/site`)).toBeNull();
    await advance(1500); // past 5000
    expect(uri()).not.toBe(old);
  });

  test("a rise when the clock is a few ms short of a rest pose changes nothing: the swap already took the scaffold", async () => {
    const view = await render(tree(rank0));
    await act(async () => {});
    await advance(4997); // the clock reads about 4997, 3 ms short of 5000
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
    await view.rerender(tree(risen));
    await advance(300); // past the rest pose
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
    await advance(5500);
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${A}/body`)).not.toBeNull();
  });

  test("a second growth leaves the first building at its new rank without a scaffold, and plays its own site and swap", async () => {
    const both = {
      ...input,
      drawn: { ...input.drawn, [A]: 0, [B]: 0 },
    } as typeof input;
    const aUp = { ...input, drawn: { ...input.drawn, [A]: 1, [B]: 0 } } as typeof input;
    const bothUp = { ...input, drawn: { ...input.drawn, [A]: 1, [B]: 1 } } as typeof input;
    const reqB = { type: "claimRequested", ids: [B], via: "map", stages: [B] } as const;
    const two = (i: typeof input, r: typeof request) => (
      <VillageMap
        moment
        input={i}
        claimable={[A, B]}
        life={live}
        growth={{ request: r, onClaim: jest.fn() }}
      />
    );
    const view = await render(two(both, request));
    await act(async () => {});
    await advance(3900); // growth 1 over, clock about 3900
    await view.rerender(two(aUp, request));
    await view.rerender(two(aUp, reqB));
    await advance(500); // clock about 4400: B plays under its scaffold
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`overlay:${A}/hammer`)).toBeNull();
    expect(byId(`building:${B}/body`)).toBeNull();
    expect(byId(`building:${B}/site`)).not.toBeNull();
    await advance(1500); // B's moment has swapped at 700 + 270
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${B}/body`)).not.toBeNull();
    expect(byId(`building:${B}/site`)).toBeNull();
    await advance(2500); // B's growth is over
    await view.rerender(two(bothUp, reqB));
    await advance(2000);
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${B}/body`)).not.toBeNull();
    expect(byId(`building:${B}/site`)).toBeNull();
    await advance(5500);
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${B}/site`)).toBeNull();
    expect(byId(`building:${A}/body`)).not.toBeNull();
  });
});

describe("VillageMap site held across growths", () => {
  const WHOLE = 3700;
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const rank0 = {
    ...input,
    drawn: { ...input.drawn, [A]: 0, [B]: 0 },
  } as typeof input;
  const reqA = { type: "claimRequested", ids: [A], via: "map", stages: [A] } as const;
  const reqB = { type: "claimRequested", ids: [B], via: "map", stages: [B] } as const;
  const tree = (
    request: typeof reqA | typeof reqB,
    claimable: readonly BuildingId[] = [A, B, C],
  ) => (
    <VillageMap
      moment
      input={rank0}
      claimable={claimable}
      growth={{ request, onClaim: jest.fn() }}
    />
  );
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test("a second growth leaves the first building swapped, with no site and no hammer, as it was", async () => {
    const view = await render(tree(reqA));
    await advance(WHOLE + 100);
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${A}/body`)).not.toBeNull();
    await view.rerender(tree(reqB));
    for (const ms of [300, WHOLE]) {
      await advance(ms);
      expect(byId(`building:${A}/site`)).toBeNull();
      expect(byId(`overlay:${A}/hammer`)).toBeNull();
      expect(byId(`building:${A}/body`)).not.toBeNull();
    }
  });

  test("another claimable building keeps its glow once the first growth has swapped and left its site", async () => {
    await render(tree(reqA));
    await advance(WHOLE + 500);
    expect(byId(`building:${A}/site`)).toBeNull();
    expect(byId(`building:${A}/body`)).not.toBeNull();
    expect(byId(`overlay:${B}/glow`)).not.toBeNull();
    expect(byId(`overlay:${B}/hammer`)).not.toBeNull();
  });
});

describe("the stage moment's dust reads the placed corners, it does not search the scene", () => {
  const scene = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 });
  const entity = Object.values(scene.layers)
    .flat()
    .find((e) => e.kind === "building" && e.configId === "forge");
  assert(entity);
  // Shifted, so a host at the footprint's own corners would be wrong.
  const real = footprintCorners(entity);
  const shift = ([x, y]: readonly [number, number]) => [x + 7, y + 3] as const;
  const corners = { left: shift(real.left), front: shift(real.front), right: shift(real.right) };
  const centres = (id: string) =>
    Object.fromEntries(
      (["left", "front", "right"] as const).map((c) => {
        const s = StyleSheet.flatten(byId(`moment/${id}/dust/${c}`)?.props.style) as {
          left: number;
          top: number;
          width: number;
          height: number;
        };
        return [c, [s.left + s.width / 2, s.top + s.height / 2]];
      }),
    );
  const want = Object.fromEntries(
    Object.entries(corners).map(([c, [x, y]]) => [c, [expect.closeTo(x, 3), expect.closeTo(y, 3)]]),
  );

  test("Overlay mounts the three dust hosts at the draw's corners, with the building absent from the scene's objects", async () => {
    const without = {
      ...scene,
      layers: { ...scene.layers, objects: scene.layers.objects.filter((e) => e.id !== entity.id) },
    };
    const draw: MomentDraw = { id: "forge", kind: "stage", entity, corners };
    await render(
      <Overlay
        scene={without}
        t={makeMutable(0)}
        moment={{ items: [{ id: "forge", kind: "stage" }], draws: [draw], t: makeMutable(300) }}
      />,
    );
    expect(centres(entity.id)).toEqual(want);
  });

  test("Overlay mounts no dust for a rank draw", async () => {
    const draw: MomentDraw = { id: "forge", kind: "rank", entity, corners };
    await render(
      <Overlay
        scene={scene}
        t={makeMutable(0)}
        moment={{ items: [{ id: "forge", kind: "rank" }], draws: [draw], t: makeMutable(300) }}
      />,
    );
    expect(byId(`moment/${entity.id}/dust/left`)).toBeNull();
    // the stage draws it from the same scene, so this proves the filter is on the draw's kind and a draw is read at all
    await screen.unmount();
    await render(
      <Overlay
        scene={scene}
        t={makeMutable(0)}
        moment={{
          items: [{ id: "forge", kind: "stage" }],
          draws: [{ ...draw, kind: "stage" }],
          t: makeMutable(300),
        }}
      />,
    );
    expect(centres(entity.id)).toEqual(want);
  });

  test("Moment given an id and corners places a puff centred on each", async () => {
    await render(<Moment id={entity.id} corners={corners} t={makeMutable(300)} />);
    expect(centres(entity.id)).toEqual(want);
  });
});

describe("visual audit: clipped ticks and flat torch posts", () => {
  test("V13: every tick of a coin, halo included, is inside its Svg", async () => {
    await render(<VillageMap input={input} />);
    let past = 0;
    for (const svg of all((n) => n.type === "RNSVGSvgView")) {
      const halo = svg.queryAll(
        (n) => n.type === "RNSVGPath" && String(n.props.d).startsWith("M"),
        { includeSelf: false },
      )[0];
      // the ticks' Svg: two paths of discs, no viewBox-less coin rim
      if (!halo || svg.props.vbHeight === undefined) continue;
      const host = svg.parent;
      if (!StyleSheet.flatten(host?.props.style)?.left) continue;
      const xs = [...String(halo.props.d).matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1]));
      const min = Number(svg.props.minX);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(min - 0.01);
      expect(Math.max(...xs)).toBeLessThanOrEqual(min + Number(svg.props.vbWidth) + 0.01);
      past += 1;
    }
    expect(past).toBeGreaterThan(0);
  });

  test("V20: every torch stands on a painted post, its foot on the ground, the three models in one village", async () => {
    const drawn = async (light: "day" | "night") => {
      const input = villageInput(1, light, null, "standard", 1);
      // reduced motion seats the building effects at once, with no wave to wait for
      await render(
        <VillageMap
          input={input}
          life={{ focused: true, reducedMotion: true, fige: false, e2e: false, paused: false }}
        />,
      );
      const flames = all((n) => /torch_post_\d+$/.test(String(n.props.testID ?? "")));
      const posts = all((n) => String(n.props.testID ?? "").endsWith("/post"));
      expect(posts.length).toBe(flames.length);
      return posts.map((p) => {
        const flame = flames.find((f) => `${f.props.testID}/post` === p.props.testID);
        const [box, cell] = [p, flame].map((n) => StyleSheet.flatten(n?.props.style));
        // the post's foot stands under the flame's cell, pole + half a dp below the flame's foot
        const foot = Number(cell?.top) + Number(cell?.height) * (0.5 + FLAME_LIFT) + 9.5;
        expect(Number(box?.top) + Number(box?.height)).toBeCloseTo(foot, 3);
        return JSON.stringify(p.props.source);
      });
    };
    expect(new Set(await drawn("night")).size).toBe(3);
    expect(new Set(await drawn("day")).size).toBe(3);
  });
});
