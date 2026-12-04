import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import { Image } from "react-native";
import { useAnimatedStyle } from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import { Actor } from "@/components/village/engine/kinds/Actor";
import { composeScene } from "@/src/engine/scene/compose";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual("react-native-reanimated");
  return { ...actual, __esModule: true, useAnimatedStyle: jest.fn(actual.useAnimatedStyle) };
});

describe("Actor", () => {
  test("an inhabitant drawn as <role>.<pose> draws the pose sheet's painting and registers only its breath as animated style", async () => {
    const building = composeScene(villageInput(6, "day", null, "standard", 1), content, {
      shadows: content.shadowsOf,
      order: content.staticOrder(),
    }).layers.objects.find((x) => x.kind === "building");
    assert(building);
    const sheets = content.art.actorSheets as Record<
      string,
      { idle: { frames: number }; sweeps: { day: { src: number } } }
    >;
    const role = Object.keys(sheets).find((r) => sheets[r]?.idle.frames === 1);
    assert(role);
    // G6-34 registered the rest poses as actor sheets: the pose draws its own painting, no longer the idle stand-in
    const pose = sheets[role]?.sweeps;
    assert(pose);
    const e = {
      ...building,
      id: "inhabitant:test",
      kind: "inhabitant" as const,
      slot: [{ part: "body" as const, visual: `${role}.sweeps` }],
    };
    await render(<Actor entity={e} light="day" hidden={false} />);
    const host = screen.getByTestId("inhabitant:test/body");
    const uri = (host.props.source as { uri: string }[])[0]?.uri;
    const r = Image.resolveAssetSource(pose.day.src) as { uri?: string; testUri?: string };
    expect(uri).toBe(r.uri ?? r.testUri);
    expect(useAnimatedStyle).toHaveBeenCalled();
  });
});
