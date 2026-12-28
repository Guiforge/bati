// G7-23: png's actor order and box against the app's real Objects layer, rendered on the frozen fixtures (wave-scene.json, wave-plan-day.json).
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react-native";
import { createElement } from "react";
import { StyleSheet } from "react-native";
import { makeMutable } from "react-native-reanimated";
import { Objects } from "@/components/village/engine/layers/Objects";
import type { WavePlan } from "@/src/engine/behaviour/plan";
import type { Scene } from "@/src/engine/scene/types";
import { actorsAt } from "@/tools/engine/png/actors";

const FIX = path.join(__dirname, "fixtures/engine/png");
const json = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(FIX, name), "utf8"));
const scene = json<Scene>("wave-scene.json");
const day = json<WavePlan>("wave-plan-day.json");
const BUILDING = "building:forge";
const LOCALS = [500, 2000, 4000];

type Node = { props?: { testID?: string }; children?: unknown };
/** Every testID in tree order. */
const ids = (n: unknown, out: string[] = []): string[] => {
  if (Array.isArray(n)) for (const c of n) ids(c, out);
  else if (n && typeof n === "object") {
    const { props, children } = n as Node;
    if (props?.testID) out.push(props.testID);
    ids(children, out);
  }
  return out;
};

async function drawAt(local: number) {
  const t = makeMutable(day.startMs + local);
  await render(
    createElement(Objects, {
      scene,
      light: "day",
      plan: day,
      t,
      running: false,
      end: makeMutable(1e9),
    }),
  );
}

describe("the app's Objects layer against actorsAt", () => {
  test.each(LOCALS)(
    "at %i ms the actor hosts sit among the building's by rank, as actorsAt orders them",
    async (local) => {
      await drawAt(local);
      const drawn = actorsAt(day, "day", day.startMs + local).filter((d) => d.rank !== null);
      // the one static entity is index 0: a rank of 0 draws before it, any later rank after
      const want = [
        ...drawn.filter((d) => (d.rank ?? 0) <= 0).map((d) => d.id),
        BUILDING,
        ...drawn.filter((d) => (d.rank ?? 0) > 0).map((d) => d.id),
      ];
      const known = new Set(want);
      expect(ids(screen.toJSON()).filter((id) => known.has(id))).toEqual(want);
    },
  );

  test.each([500])(
    "at %i ms each actor host's left, top, size and translate are actorsAt's box within 1 px",
    async (local) => {
      await drawAt(local);
      for (const d of actorsAt(day, "day", day.startMs + local).filter((x) => x.kind !== "air")) {
        const host = screen.queryAllByTestId(d.id, { hidden: true })[0];
        assert(host, d.id);
        const style = StyleSheet.flatten(host.props.style as never) as Record<string, number>;
        const anim = host.props.jestAnimatedStyle as {
          value: { transform?: Record<string, number>[] };
        };
        // a trader that stands all wave has a plain transform, no animated one (Actor.tsx standOf)
        const still = style.transform as unknown as Record<string, number>[] | undefined;
        const move = Object.assign({}, ...(anim.value.transform ?? still ?? []));
        // the host's scale about its centre (a standing trader's breath, G8L-25) is part of the drawn box
        const [w, h, k] = [style.width ?? 0, style.height ?? 0, move.scale ?? 1];
        const got = {
          x: (style.left ?? 0) + (move.translateX ?? 0) + (w * (1 - k)) / 2,
          y: (style.top ?? 0) + (move.translateY ?? 0) + (h * (1 - k)) / 2,
          w: w * k,
          h: h * k,
        };
        expect(
          [got.x - d.box.x, got.y - d.box.y, got.w - d.box.w, got.h - d.box.h].map(
            (v) => Math.abs(v) <= 1,
          ),
        ).toEqual([true, true, true, true]);
      }
    },
  );

  // the smith walks at both: the app adds gestureY to translateY, and actorsAt adds it too
  test.each([2000, 4000])(
    "at %i ms each actor host's left, top, size and translate are actorsAt's box within 1 px",
    async (local) => {
      await drawAt(local);
      for (const d of actorsAt(day, "day", day.startMs + local).filter((x) => x.kind !== "air")) {
        const host = screen.queryAllByTestId(d.id, { hidden: true })[0];
        assert(host, d.id);
        const style = StyleSheet.flatten(host.props.style as never) as Record<string, number>;
        const anim = host.props.jestAnimatedStyle as {
          value: { transform?: Record<string, number>[] };
        };
        // a trader that stands all wave has a plain transform, no animated one (Actor.tsx standOf)
        const still = style.transform as unknown as Record<string, number>[] | undefined;
        const move = Object.assign({}, ...(anim.value.transform ?? still ?? []));
        // the host's scale about its centre (a standing trader's breath, G8L-25) is part of the drawn box
        const [w, h, k] = [style.width ?? 0, style.height ?? 0, move.scale ?? 1];
        const got = {
          x: (style.left ?? 0) + (move.translateX ?? 0) + (w * (1 - k)) / 2,
          y: (style.top ?? 0) + (move.translateY ?? 0) + (h * (1 - k)) / 2,
          w: w * k,
          h: h * k,
        };
        expect(
          [got.x - d.box.x, got.y - d.box.y, got.w - d.box.w, got.h - d.box.h].map(
            (v) => Math.abs(v) <= 1,
          ),
        ).toEqual([true, true, true, true]);
      }
    },
  );
});
