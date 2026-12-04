import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { Image, PixelRatio, StyleSheet } from "react-native";
import * as content from "@/components/village/engine/content";
import { LoadReportContext } from "@/components/village/engine/dev/loads";
import { Actor } from "@/components/village/engine/kinds/Actor";
import { paintingOf, uriOf } from "@/components/village/engine/kinds/art";
import { Building } from "@/components/village/engine/kinds/Building";
import { Decor } from "@/components/village/engine/kinds/Decor";
import { KIND_VIEWS, Skirt } from "@/components/village/engine/kinds/index";
import { Prop } from "@/components/village/engine/kinds/Prop";
import { Statue } from "@/components/village/engine/kinds/Statue";
import { Water } from "@/components/village/engine/kinds/Water";
import { bodyVisualOf } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { isLoneImage } from "@/src/engine/scene/costs";
import { decodeSize } from "@/src/engine/scene/decode";
import { KINDS } from "@/src/engine/scene/kinds";
import { villageInput } from "@/tools/engine/scene-cmd";

const sceneAt = (n: number) =>
  composeScene(villageInput(n, "day", null, "standard", 1), content, {
    shadows: content.shadowsOf,
    order: content.staticOrder(),
  });
type Img = { src: number; w: number; h: number };
const SEVEN = [Building, Decor, Water, Statue, Prop, Actor, Skirt];
const IMAGE = "ViewManagerAdapter_ExpoImage";
const dayPainted = (e: { kind: string; configId: string; slot: readonly { visual: string }[] }) =>
  e.slot[0] !== undefined && paintingOf(e as never, e.slot[0].visual, "day") !== undefined;

describe("kind table", () => {
  test("has a row for every entity kind and nothing else", () => {
    expect(Object.keys(KIND_VIEWS).sort()).toEqual(Object.keys(KINDS).sort());
  });

  // G8-03: the terrain tiles are drawn by World.tsx; the row exists so the Record is complete
  test("has a terrain row in KINDS (world layer, static, blocks none) and in KIND_VIEWS", () => {
    const kinds = KINDS as Record<string, unknown>;
    expect(kinds.terrain).toMatchObject({
      layer: "world",
      kindOrder: 24,
      rankRule: "static",
      blocks: "none",
    });
    expect(Object.keys(KIND_VIEWS)).toContain("terrain");
  });

  test("every row is one of Building, Decor, Water, Statue, Prop, Actor, Skirt", () => {
    expect(Object.keys(KIND_VIEWS).length).toBeGreaterThan(0);
    for (const view of Object.values(KIND_VIEWS)) expect(SEVEN).toContain(view);
  });

  test("maps the object kinds to their view", () => {
    expect(KIND_VIEWS.building).toBe(Building);
    expect(KIND_VIEWS.decor).toBe(Decor);
    expect(KIND_VIEWS.water).toBe(Water);
    expect(KIND_VIEWS.statue).toBe(Statue);
    expect(KIND_VIEWS.prop).toBe(Prop);
    for (const k of ["inhabitant", "trader", "animal"] as const) expect(KIND_VIEWS[k]).toBe(Actor);
  });

  test("the skirt rows are Skirt, and an entity with no skirt art renders nothing", async () => {
    expect(KIND_VIEWS.skirt).toBe(Skirt);
    expect(KIND_VIEWS.skirtPiece).toBe(Skirt);
    const e = sceneAt(12).layers.objects[0];
    assert(e);
    const { toJSON } = await render(<Skirt entity={e} light="day" hidden={false} />);
    expect(toJSON()).toBeNull();
  });

  // G7-15: the image is the host, laid out at the pose, decoded at its decode size, contain; testID is the entity id
  test("Skirt renders one image for a skirt with art, at its pose, and nothing for one without", async () => {
    const skirt = sceneAt(12).layers.ground.find((x) => x.kind === "skirt");
    assert(skirt);
    const skirts = (content.art as unknown as { skirts: Record<string, { day: Img } | undefined> })
      .skirts;
    const day = skirts[bodyVisualOf(skirt) ?? ""]?.day;
    assert(day);
    await render(<Skirt entity={skirt} light="day" hidden={false} />);
    const host = screen.getByTestId(skirt.id);
    const want = decodeSize(
      { w: skirt.pose.w, h: skirt.pose.h },
      day,
      PixelRatio.get(),
      null,
      content.mapMeta.zoom.decode[1] ?? 1,
    );
    expect(host.props.source).toEqual([{ uri: uriOf(day.src), width: want.w, height: want.h }]);
    expect(host.props.contentFit).toBe("contain");
    expect(StyleSheet.flatten(host.props.style)).toMatchObject({
      position: "absolute",
      left: skirt.pose.x,
      top: skirt.pose.y,
      width: skirt.pose.w,
      height: skirt.pose.h,
    });
    const ghost = { ...skirt, id: "skirt:ghost@0,0", configId: "ghost" };
    const { toJSON } = await render(<Skirt entity={ghost} light="day" hidden={false} />);
    expect(toJSON()).toBeNull();
  });

  test("Skirt renders a skirt piece as the image of its decor art, and hides it with display none", async () => {
    const skirt = sceneAt(12).layers.ground.find((x) => x.kind === "skirt");
    assert(skirt);
    const name = Object.keys(content.art.decor)[0];
    assert(name);
    const piece = {
      ...skirt,
      kind: "skirtPiece",
      id: "skirtPiece:b@0,0/p1",
      traits: { piece: name },
    } as const;
    await render(<Skirt entity={piece} light="day" hidden />);
    const host = screen.getByTestId(piece.id, { hidden: true });
    expect(host.props.source).toHaveLength(1);
    expect(StyleSheet.flatten(host.props.style)).toMatchObject({ display: "none" });
  });

  test("every view mounts its root under the entity id with its image parts in slot order", async () => {
    const seen = new Map<string, string>();
    // G8L-01: a lone image has no root of its own, the next test holds it
    const entities = [1, 6, 12].flatMap((n) =>
      sceneAt(n).layers.objects.filter((x) => !isLoneImage(x, dayPainted(x))),
    );
    for (const e of entities) if (!seen.has(e.kind)) seen.set(e.kind, e.id);
    expect(seen.size).toBeGreaterThan(0);
    const firsts = [...new Map(entities.map((x) => [x.id, x])).values()];
    for (const e of firsts.filter((x) => seen.get(x.kind) === x.id)) {
      const View = KIND_VIEWS[e.kind];
      const { unmount } = await render(<View entity={e} light="day" hidden={false} />);
      expect(screen.getByTestId(e.id)).toBeTruthy();
      assert(screen.root);
      const parts = screen.root
        .queryAll((n) => n.type === IMAGE, { includeSelf: true })
        .map((n) => String(n.props.testID));
      // G8-04: a skirt piece or patch is itself the image host, under the entity id, with no slot part
      const order = parts.map((t) =>
        t === e.id ? 0 : e.slot.findIndex((s) => `${e.id}/${s.part}` === t),
      );
      expect(order.every((i) => i >= 0)).toBe(true);
      expect(order).toEqual([...order].sort((a, b) => a - b));
      await unmount();
    }
  });

  // G8L-01: one body part, no contact shadow, a lone kind: the image is the host at the pose, under `<id>/body`, its load key unchanged
  test("a lone image is one image host at its pose with no View, hidden by display none; unpainted, an empty View under its id", async () => {
    const lone = [1, 6, 12].flatMap((n) =>
      sceneAt(n).layers.objects.filter((x) => isLoneImage(x, true)),
    );
    const kinds = new Set(lone.map((e) => e.kind));
    expect([...kinds].sort()).toEqual(expect.arrayContaining(["bridge", "decor", "wall"]));
    const painted = lone.filter(dayPainted);
    const bare = lone.filter((e) => !painted.includes(e));
    for (const e of [...kinds].flatMap((k) => painted.filter((x) => x.kind === k).slice(0, 1))) {
      const View = KIND_VIEWS[e.kind];
      const { rerender, unmount } = await render(<View entity={e} light="day" hidden />);
      assert(screen.root);
      expect(screen.root.queryAll((n) => n.type === "View", { includeSelf: true })).toEqual([]);
      const host = screen.getByTestId(`${e.id}/body`, { hidden: true });
      expect(StyleSheet.flatten(host.props.style)).toEqual({
        position: "absolute",
        left: e.pose.x,
        top: e.pose.y,
        width: e.pose.w,
        height: e.pose.h,
        display: "none",
      });
      await rerender(<View entity={e} light="day" hidden={false} />);
      expect(
        StyleSheet.flatten(screen.getByTestId(`${e.id}/body`).props.style)?.display,
      ).toBeUndefined();
      await unmount();
    }
    expect(bare.length).toBeGreaterThan(0);
    const e = bare[0];
    assert(e);
    const View = KIND_VIEWS[e.kind];
    await render(<View entity={e} light="day" hidden />);
    const host = screen.getByTestId(e.id, { hidden: true });
    expect({ type: host.type, children: host.children.length }).toEqual({
      type: "View",
      children: 0,
    });
    expect(StyleSheet.flatten(host.props.style)?.display).toBe("none");
  });

  test("hidden sets display none on the root, visible leaves it shown", async () => {
    const e = sceneAt(6).layers.objects.find((x) => x.kind === "building");
    assert(e);
    const View = KIND_VIEWS[e.kind];
    const { rerender } = await render(<View entity={e} light="day" hidden />);
    expect(
      StyleSheet.flatten(screen.getByTestId(e.id, { hidden: true }).props.style)?.display,
    ).toBe("none");
    await rerender(<View entity={e} light="day" hidden={false} />);
    expect(
      StyleSheet.flatten(screen.getByTestId(e.id, { hidden: true }).props.style)?.display,
    ).not.toBe("none");
  });

  test("an actor draws the still idle frame of its sheet, in the light asked", async () => {
    const building = sceneAt(6).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const actor = Object.keys(content.art.actorSheets)[0];
    assert(actor);
    const idle = (content.art.actorSheets as Record<string, { idle: { night: { src: number } } }>)[
      actor
    ]?.idle;
    assert(idle);
    const e = {
      ...building,
      id: "inhabitant:test",
      kind: "inhabitant" as const,
      slot: [{ part: "body" as const, visual: `${actor}.walk` }],
    };
    await render(<Actor entity={e} light="night" hidden={false} />);
    const host = screen.getByTestId("inhabitant:test/body");
    const uri = (host.props.source as { uri: string }[])[0]?.uri;
    const r = Image.resolveAssetSource(idle.night.src) as { uri?: string; testUri?: string };
    expect(uri).toBe(r.uri ?? r.testUri);
  });

  // No composed scene places these yet (waterfalls: [], forest is its own layer), so each is drawn from its first art row.
  test.each([
    ["water", () => content.art.water.pieces.waterfall],
    ["forest", () => content.art.forest],
  ] as const)("a %s entity draws its painting from its art table", async (kind, table) => {
    const building = sceneAt(6).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const [visual, row] =
      Object.entries(table() as Record<string, { day: { src: number } }>)[0] ?? [];
    assert(visual && row);
    const e = { ...building, id: `${kind}:test`, kind, slot: [{ part: "body" as const, visual }] };
    const View = KIND_VIEWS[kind];
    await render(<View entity={e} light="day" hidden={false} />);
    const uri = (screen.getByTestId(`${kind}:test/body`).props.source as { uri: string }[])[0]?.uri;
    const r = Image.resolveAssetSource(row.day.src) as { uri?: string; testUri?: string };
    expect(uri).toBe(r.uri ?? r.testUri);
  });

  test("two drawable parts mount in slot order", async () => {
    const building = sceneAt(6).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const table = (content.art.buildings as Record<string, Record<string, unknown>>)[
      building.configId
    ];
    const [behind, body] = Object.keys(table ?? {});
    assert(behind && body);
    const e = {
      ...building,
      slot: [
        { part: "behind" as const, visual: behind },
        { part: "body" as const, visual: body },
      ],
    };
    await render(<Building entity={e} light="day" hidden={false} />);
    assert(screen.root);
    const parts = screen.root
      .queryAll((n) => n.type === IMAGE, { includeSelf: true })
      .map((n) => String(n.props.testID));
    expect(parts).toEqual([`${e.id}/behind`, `${e.id}/body`]);
  });

  test("a multi-frame animal sheet draws no strip of frames", async () => {
    const building = sceneAt(6).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const sheets = content.art.animalSheets as Record<string, { frames: number }>;
    const visual = Object.keys(sheets).find((k) => (sheets[k]?.frames ?? 0) > 1);
    assert(visual);
    const e = {
      ...building,
      id: "animal:test",
      kind: "animal" as const,
      slot: [{ part: "body" as const, visual }],
    };
    await render(<Actor entity={e} light="day" hidden={false} />);
    expect(screen.queryByTestId("animal:test/body")).toBeNull();
  });
});

describe("building slot parts (R-22)", () => {
  const parts = content.art as unknown as {
    buildingParts?: Record<
      string,
      Record<string, Record<"day" | "night", { src: number; w: number; h: number }>>
    >;
  };
  const well = () => {
    const e = sceneAt(1).layers.objects.find((x) => x.id === "building:well");
    assert(e);
    return e;
  };

  test("paintingOf resolves elements/gag_1 of the well from art.buildingParts, day and night", () => {
    const shipped = parts.buildingParts?.well?.["elements/gag_1"];
    assert(shipped);
    for (const light of ["day", "night"] as const) {
      expect(paintingOf({ kind: "building", configId: "well" }, "elements/gag_1", light)).toEqual(
        shipped[light],
      );
      expect(shipped[light]).toMatchObject({ w: 150, h: 88 });
    }
    // a stage still resolves from art.buildings
    expect(paintingOf({ kind: "building", configId: "well" }, "rough", "day")?.w).toBe(896);
  });

  test("the well's front gag image sits at its box relative to the host, contain, decoded from the box", async () => {
    const e = well();
    const gag = e.slot.find((s) => s.visual === "elements/gag_1");
    assert(gag?.box);
    const { box } = gag;
    const art = paintingOf(e, "elements/gag_1", "day");
    assert(art);
    const View = KIND_VIEWS.building;
    await render(<View entity={e} light="day" hidden={false} />);
    const hosts = screen.root?.queryAll((n) => n.type === IMAGE, { includeSelf: true }) ?? [];
    const host = hosts.find((n) => n.props.testID === "building:well/front");
    assert(host);
    const size = decodeSize(
      { w: box.w, h: box.h },
      { w: art.w, h: art.h },
      PixelRatio.get(),
      null,
      content.mapMeta.zoom.decode[1] ?? 1,
    );
    expect(StyleSheet.flatten(host.props.style)).toEqual({
      position: "absolute",
      left: box.x - e.pose.x,
      top: box.y - e.pose.y,
      width: box.w,
      height: box.h,
    });
    expect(host.props.contentFit).toBe("contain");
    expect(host.props.source).toEqual([{ uri: uriOf(art.src), width: size.w, height: size.h }]);
  });

  test("the body stays absoluteFill at the pose's decode size", async () => {
    const e = well();
    const art = paintingOf(e, "rough", "day");
    assert(art);
    await render(<KIND_VIEWS.building entity={e} light="day" hidden={false} />);
    const body = screen.getByTestId("building:well/body");
    const size = decodeSize(
      { w: e.pose.w, h: e.pose.h },
      { w: art.w, h: art.h },
      PixelRatio.get(),
      null,
      content.mapMeta.zoom.decode[1] ?? 1,
    );
    expect(StyleSheet.flatten(body.props.style)).toEqual(
      StyleSheet.flatten(StyleSheet.absoluteFill),
    );
    expect(body.props.source).toEqual([{ uri: uriOf(art.src), width: size.w, height: size.h }]);
  });

  test("a host is drawn for the body and for the gag, in slot order", async () => {
    await render(<KIND_VIEWS.building entity={well()} light="day" hidden={false} />);
    expect(
      screen.root
        ?.queryAll((n) => n.type === IMAGE, { includeSelf: true })
        .map((n) => n.props.testID),
    ).toEqual(["building:well/body", "building:well/front"]);
  });

  test("two front parts of one building (level 6) are two hosts, each its own load key, no duplicate React key", async () => {
    const e = sceneAt(6).layers.objects.find(
      (x) => x.kind === "building" && x.slot.filter((s) => s.part === "front" && s.box).length > 1,
    );
    assert(e);
    const fronts = e.slot.filter((s) => s.part === "front" && paintingOf(e, s.visual, "day"));
    expect(fronts.length).toBeGreaterThan(1);
    const keys: string[] = [];
    const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await render(
        <LoadReportContext.Provider
          value={{ register: (k) => keys.push(k), settle: () => undefined }}
        >
          <KIND_VIEWS.building entity={e} light="day" hidden={false} />
        </LoadReportContext.Provider>,
      );
      expect(errors.mock.calls.filter((c) => String(c[0]).includes("same key"))).toEqual([]);
    } finally {
      errors.mockRestore();
    }
    expect(screen.getAllByTestId(`${e.id}/front`)).toHaveLength(fronts.length);
    expect(keys.filter((k) => k.startsWith(`${e.id}/front`))).toEqual(
      fronts.map((_, n) => (n ? `${e.id}/front#${n}` : `${e.id}/front`)),
    );
  });
});

describe("contact shadow of a rest figure", () => {
  const figure = () => {
    const building = sceneAt(6).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const role = Object.keys(content.art.actorSheets)[0];
    assert(role);
    return {
      ...building,
      id: "inhabitant:test",
      kind: "inhabitant" as const,
      slot: [{ part: "body" as const, visual: `${role}.walk` }],
      traits: {},
    };
  };

  // G8L-19c: a soft disc (SOFT_CONTACT) centred in the box and squashed to it, never a hard ellipse
  test("traits.contact draws a testID shadow View, a soft disc centred in the box relative to the pose, in isoOmbrePortee", async () => {
    const e = figure();
    const contact = { x: e.pose.x + 3, y: e.pose.y + 5, w: 20, h: 8 };
    await render(<Actor entity={{ ...e, traits: { contact } }} light="day" hidden={false} />);
    const style = StyleSheet.flatten(screen.getByTestId("inhabitant:test/shadow").props.style);
    expect(style).toMatchObject({
      left: 3 + 5,
      top: 5 - 1,
      transform: [{ scaleY: 0.4 }],
    });
    // gradient by default: the box grows by spread + 3 sigma, so its size is no longer the disc's; the slate (G8L-41) is in the stops
    expect(style.boxShadow).toBeUndefined();
    expect(String(style.experimental_backgroundImage)).toContain("rgba(46, 53, 82");
    expect(style.width).toBeGreaterThan(10);
    expect(style.marginLeft).toBeCloseTo(-((style.width as number) - 10) / 2); // the core's centre is where the 10-wide disc's was
  });

  test("the shadow precedes the body image in the host", async () => {
    const e = figure();
    await render(
      <Actor
        entity={{ ...e, traits: { contact: { x: e.pose.x, y: e.pose.y, w: 4, h: 2 } } }}
        light="day"
        hidden={false}
      />,
    );
    const host = screen.getByTestId("inhabitant:test");
    const ids = host.children.map((c) => (typeof c === "string" ? "" : String(c.props.testID)));
    expect(ids.indexOf("inhabitant:test/shadow")).toBe(0);
  });

  test("without traits.contact no shadow View is mounted", async () => {
    await render(<Actor entity={figure()} light="day" hidden={false} />);
    expect(screen.queryByTestId("inhabitant:test/shadow")).toBeNull();
  });
});
