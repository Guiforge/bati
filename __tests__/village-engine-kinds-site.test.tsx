import assert from "node:assert/strict";
import { render, screen } from "@testing-library/react-native";
import * as content from "@/components/village/engine/content";
import { Building } from "@/components/village/engine/kinds/Building";
import { CELL_DP } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { villageInput } from "@/tools/engine/scene-cmd";

// iso-chantier parity (SPEC Building: "a generic scaffold sized from its footprint"; answer 2 of
// questions/G6-28.md). The scaffold's Svg is the footprint's projected box: a diamond of
// (fw + fd) * CELL_DP / 2 across and half that tall, plus RISE, the height the poles stand above
// the diamond. RISE is one cell width (CELL_DP), the poles of a two-storey frame; a taller one
// would hide the body it stands in front of.
const RISE = CELL_DP;
const box = ([fw, fd]: readonly [number, number]) => ({
  width: ((fw + fd) * CELL_DP) / 2,
  height: ((fw + fd) * CELL_DP) / 4 + RISE,
});

const scene = composeScene(villageInput(12, "day", null, "standard", 1), content, {
  shadows: content.shadowsOf,
  order: content.staticOrder(),
});
const siteOf = async (id: string) => {
  const e = scene.layers.objects.find((x) => x.kind === "building" && x.configId === id);
  assert(e);
  await render(
    <Building
      entity={{ ...e, slot: [{ part: "site", visual: "scaffold" }] }}
      light="day"
      hidden={false}
    />,
  );
  const svg = screen.getByTestId(`${e.id}/site`);
  return { e, size: { width: svg.props.width, height: svg.props.height } };
};

describe("the scaffold of a footprint", () => {
  test.each([
    ["forge", [2, 2], { width: 96, height: 96 }],
    ["farm", [2, 3], { width: 120, height: 108 }],
    ["campfire", [1, 1], { width: 48, height: 72 }],
    ["castle_wall", [1, 3], { width: 96, height: 96 }],
  ] as const)(
    "%s %j wears a scaffold of its footprint's box, not its art's",
    async (id, fp, want) => {
      const { e, size } = await siteOf(id);
      expect(e.footprint.size).toEqual(fp);
      expect(box(fp)).toEqual(want);
      expect(size).toEqual(want);
      // The art's box is the other thing: the old behaviour sized the Svg from it.
      expect(size).not.toEqual({ width: e.pose.w, height: e.pose.h });
    },
  );
});
