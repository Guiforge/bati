// Dev-only measurement switches (dev-iso `probe=`): each removes one style from the map's hosts and is off by default.
import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { disc } from "@/components/village/engine/kinds/disc";
import { ContactShadow, EntityView } from "@/components/village/engine/kinds/EntityView";
import {
  probeOn,
  resetVillageRuntime,
  villageRuntime,
} from "@/components/village/engine/runtime/villageRuntime";
import type { Entity } from "@/src/engine/scene/types";

const withProbe = (name: string) => {
  villageRuntime.probe = new Set([name]);
};
afterEach(() => resetVillageRuntime());

test("probeOn is false by default and after a reset", () => {
  expect(probeOn("noshadow")).toBe(false);
  withProbe("noshadow");
  expect(probeOn("noshadow")).toBe(true);
  resetVillageRuntime();
  expect(probeOn("noshadow")).toBe(false);
});

describe("noshadow", () => {
  const shadow = async () => {
    await render(
      // biome-ignore lint/correctness/useUniqueElementIds: a test fixture id, rendered once
      <ContactShadow
        id="x"
        box={{ x: 0, y: 0, w: 10, h: 5 }}
        pose={{ x: 0, y: 0 }}
        light="night"
      />,
    );
    return StyleSheet.flatten(screen.getByTestId("x/shadow", { hidden: true }).props.style);
  };
  test("ContactShadow is a gradient by default, blurs under blurshadow and drops under noshadow", async () => {
    expect((await shadow()).boxShadow).toBeUndefined();
    await screen.unmount();
    withProbe("blurshadow");
    expect((await shadow()).boxShadow).toBeDefined();
    await screen.unmount();
    withProbe("noshadow");
    const none = await shadow();
    expect(none.boxShadow).toBeUndefined();
    expect(none.experimental_backgroundImage).toBeUndefined();
  });
  test("the default gradient keeps the centre of the blurred shadow", async () => {
    const style = await shadow();
    expect(style.boxShadow).toBeUndefined();
    expect(String(style.experimental_backgroundImage)).toContain("radial-gradient");
    expect(style.width).toBeGreaterThan(5);
    expect(style.marginLeft).toBeCloseTo(-((style.width as number) - 5) / 2);
    expect(screen.getByTestId("x/shadow", { hidden: true }).props.pointerEvents).toBe("none");
  });
  test("disc glows as a gradient by default, blurs under blurshadow and drops it with noshadow", () => {
    const look = { token: "isoOmbrePortee", blur: 4, spread: 2 } as Parameters<typeof disc>[0];
    expect(disc(look, 8)).toHaveProperty("experimental_backgroundImage");
    withProbe("blurshadow");
    expect(disc(look, 8)).toHaveProperty("boxShadow");
    withProbe("noshadow");
    expect(disc(look, 8)).not.toHaveProperty("boxShadow");
  });
});

describe("nofilter", () => {
  test("a night figure keeps its brightness filter by default and drops it with the probe", async () => {
    const entity = {
      id: "inhabitant:t",
      kind: "inhabitant",
      slot: [],
      traits: {},
      pose: { x: 0, y: 0, w: 4, h: 4 },
    } as unknown as Entity;
    const filterOf = async () => {
      await render(<EntityView entity={entity} light="night" hidden={false} />);
      const host = screen.toJSON();
      assert(host && !Array.isArray(host));
      return StyleSheet.flatten(host.props.style as object) as { filter?: string };
    };
    expect((await filterOf()).filter).toMatch(/brightness/);
    await screen.unmount();
    withProbe("nofilter");
    expect((await filterOf()).filter).toBeUndefined();
  });
});
