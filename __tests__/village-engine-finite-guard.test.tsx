import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { render } from "@testing-library/react-native";
import * as content from "@/components/village/engine/content";
import { KIND_VIEWS } from "@/components/village/engine/kinds";
import { Ambiance } from "@/components/village/engine/layers/Ambiance";
import { CloudShadows } from "@/components/village/engine/layers/CloudShadows";
import { Glows, Overlay } from "@/components/village/engine/layers/Overlay";
import { composeScene } from "@/src/engine/scene/compose";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const input = villageInput(6, "day", null, "rich", 1);
const scene = composeScene(input, content, {
  shadows: content.shadowsOf,
  order: content.staticOrder(),
});
const cloudScene = composeScene(villageInput(12, "day", null, "rich", 1), content, {
  shadows: content.shadowsOf,
  order: content.staticOrder(),
});
const claimInput = {
  ...input,
  growth: {
    masked: [],
    sites: [],
    phase: "idle" as const,
    ready: Object.keys(input.drawn).slice(0, 1),
  },
};
const claimScene = composeScene(claimInput as unknown as typeof input, content, {
  shadows: content.shadowsOf,
  order: content.staticOrder(),
});
const first = (kind: Entity["kind"]) => {
  const e = Object.values(scene.layers)
    .flat()
    .find((x) => x.kind === kind);
  if (!e) throw new Error(`no ${kind} in the scene`);
  return e;
};
const bad = (e: Entity, pose: Partial<Entity["pose"]>): Entity => ({
  ...e,
  pose: { ...e.pose, ...pose },
});

test("a building whose pose x is NaN throws non-finite when rendered", async () => {
  const View = KIND_VIEWS.building;
  await expect(
    render(<View entity={bad(first("building"), { x: NaN })} light="day" hidden={false} />),
  ).rejects.toThrow(/non-finite/);
});

test("CloudShadows throws non-finite on a cloud whose width is Infinity", async () => {
  const cloud = cloudScene.layers.cloudShadows[0];
  assert(cloud, "the scene has a cloud shadow");
  const s: Scene = {
    ...cloudScene,
    layers: { ...cloudScene.layers, cloudShadows: [bad(cloud, { w: Infinity })] },
  };
  await expect(
    render(<CloudShadows scene={s} t={{ get: () => 0, value: 0 } as never} />),
  ).rejects.toThrow(/non-finite/);
});

test("Ambiance throws non-finite on a pool whose width is Infinity", async () => {
  const pool = Object.values(scene.layers)
    .flat()
    .find((e) => e.kind === "ambiance" && e.configId !== "rays");
  if (!pool) throw new Error("no ambiance pool in the scene");
  const s: Scene = {
    ...scene,
    layers: { ...scene.layers, ambiance: [bad(pool, { w: Infinity })] },
  };
  await expect(
    render(
      <Ambiance
        scene={s}
        input={input}
        world={{ x: 0, y: 0, w: 100, h: 100 }}
        camera={{ get: () => ({ zoom: 1, x: 0, y: 0 }) } as never}
        area={{ w: 100, h: 100 }}
      />,
    ),
  ).rejects.toThrow(/non-finite/);
});

for (const visual of ["glow", "hammer"]) {
  // a glow is mounted by Glows (under the objects, G8L-53), a pin by Overlay
  test(`${visual === "glow" ? "Glows" : "Overlay"} ${visual} throws non-finite on an entity whose width is Infinity`, async () => {
    const e = claimScene.layers.overlay.find((x) => x.slot[0]?.visual === visual);
    assert(e, `the claim scene has a ${visual}`);
    const s: Scene = {
      ...claimScene,
      layers: { ...claimScene.layers, overlay: [bad(e, { w: Infinity })] },
    };
    await expect(
      render(
        visual === "glow" ? (
          <Glows scene={s} t={{ get: () => 0, value: 0 } as never} />
        ) : (
          <Overlay scene={s} t={{ get: () => 0, value: 0 } as never} />
        ),
      ),
    ).rejects.toThrow(/non-finite/);
  });
}
