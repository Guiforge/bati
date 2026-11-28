/** @jest-environment node */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { artEntryOf } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import type { Content, Entity, SceneInput } from "@/src/engine/scene/types";
import { allProduction } from "./fixtures/engine/production";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const inputAt = (level: number, light: "day" | "night"): SceneInput => {
  const ranks = Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
  return {
    ...maxed,
    drawn: ranks,
    light,
    quality: "rich",
    village: { ...maxed.village, villageLevel: level, buildings: ranks },
  };
};

const LIGHTS = ["day", "night"] as const;
const bodyOf = (e: Entity) => e.slot.find((s) => s.part === "body")?.visual;
const entitiesAt = (level: number, light: "day" | "night", c: Content) =>
  Object.values(composeScene(inputAt(level, light), c).layers).flat();
type Table = Record<string, { production?: boolean } | undefined>;
// the very lookup the engine draws with; it reaches the flag of decor and forest art only, buildings follow drawnStage's app-only rule on their stages
const entryOf = (e: Entity, visual: string, c: Content = content) =>
  artEntryOf(e, visual, c) as { production?: boolean } | undefined;

describe("composeScene drops entities whose body art is not in production", () => {
  test("no decor or forest entity has a body art entry with production false, levels 1 to 12, day and night", () => {
    const offenders: string[] = [];
    for (let level = 1; level <= 12; level++)
      for (const light of LIGHTS)
        for (const e of entitiesAt(level, light, content)) {
          const v = bodyOf(e);
          if (v !== undefined && entryOf(e, v)?.production === false)
            offenders.push(`${level}/${light}/${e.id}`);
        }
    expect(offenders).toEqual([]);
  });

  test("the lookup above reaches the flag of every decor and forest entity, once their art is flagged", () => {
    const flagged = allProduction(content);
    const seen = entitiesAt(12, "day", flagged).filter(
      // district pieces are decor with no art.json entry (districtEntities, not decorEntities)
      (e) => (e.kind === "decor" && !e.id.startsWith("decor:district.")) || e.kind === "forest",
    );
    expect(new Set(seen.map((e) => e.kind))).toEqual(new Set(["decor", "forest"]));
    expect(
      seen
        .filter((e) => entryOf(e, bodyOf(e) ?? "", flagged)?.production !== true)
        .map((e) => e.id),
    ).toEqual([]);
  });

  test("the production flag decides: with the real content the decor entities are drawn, flagged false they are absent", () => {
    const real = content.decorConfig() as Table;
    const off = {
      ...content,
      decorConfig: () =>
        Object.fromEntries(
          Object.entries(real).map(([k, v]) => [k, { ...v, production: false }]),
        ) as ReturnType<Content["decorConfig"]>,
    } as Content;
    const camp = content.campConfig() as Table;
    const own = (c: Content) =>
      entitiesAt(12, "day", c)
        .filter((e) => {
          const v = bodyOf(e);
          return e.kind === "decor" && v !== undefined && !(v in camp) && v in real;
        })
        .map((e) => e.id)
        .sort();
    const drawn = own(content);
    expect(drawn.length).toBeGreaterThan(0);
    expect(own(off)).toEqual([]);
    // every drawn one has its art in production (the blockout pieces stay out)
    expect(
      drawn.filter(
        (id) =>
          !(
            real[bodyOf(entitiesAt(12, "day", content).find((e) => e.id === id) as Entity) ?? ""]
              ?.production === true
          ),
      ),
    ).toEqual([]);
  });

  test.each(["forestConfig", "campConfig"] as const)(
    "the production flag decides for %s: with the real content its entities are drawn, flagged false they are absent",
    (name) => {
      const real = { forestConfig: content.forestConfig, campConfig: content.campConfig }[
        name
      ]() as Table;
      const off = {
        ...content,
        [name]: () =>
          Object.fromEntries(
            Object.entries(real).map(([k, v]) => [k, { ...v, production: false }]),
          ) as unknown as ReturnType<Content[typeof name]>,
      } as Content;
      const kind = name === "forestConfig" ? "forest" : "decor";
      const own = (c: Content) =>
        entitiesAt(12, "day", c)
          .filter((e) => {
            const v = bodyOf(e);
            return e.kind === kind && v !== undefined && v in real;
          })
          .map((e) => e.id)
          .sort();
      expect(own(content).length).toBeGreaterThan(0);
      expect(own(off)).toEqual([]);
    },
  );
});
