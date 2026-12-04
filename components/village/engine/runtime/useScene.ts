import { createContext, useContext, useState } from "react";
import { composeScene } from "@/src/engine/scene/compose";
import type { BuildingId, QualityLevel, Scene, SceneInput } from "@/src/engine/scene/types";
import * as content from "../content";
import { mark } from "../dev/perfMarks";

/** The claimed rule-B bases (id -> the base level each upgrade was claimed at); the screen provides them. */
export const ClaimedBasesContext = createContext<Partial<Record<BuildingId, number>>>({});

const optionsOf = (bases: Partial<Record<BuildingId, number>>) => ({
  bases,
  roads: content.roadsAt,
  shadows: content.shadowsOf,
  masks: content.maskOf,
  order: content.staticOrder(),
});
/** One compose with the screen's options, outside the held scenes (the level ritual's before and after). */
export const compose = (input: SceneInput, bases: Partial<Record<BuildingId, number>>): Scene =>
  composeScene(input, content, optionsOf(bases));

type Held = Record<string, Partial<Record<QualityLevel, Scene>>>;
const baseOf = ({ quality: _, ...rest }: SceneInput, bases: object) =>
  JSON.stringify([rest, bases]);

/**
 * The composed scene, once per (state hash, quality level): a level already seen is reused. `next`, the input a wave
 * boundary will swap to, is composed ahead and kept, so the boundary plans from it and the swap composes nothing.
 */
export function useScenes(input: SceneInput, next: SceneInput | null): [Scene, Scene | null] {
  const bases = useContext(ClaimedBasesContext);
  const [held, setHeld] = useState<Held>(() => {
    const base = baseOf(input, bases);
    const { quality } = input;
    const options = optionsOf(bases);
    mark("content");
    const scene = composeScene(input, content, options);
    mark("compose");
    return { [base]: { [quality]: scene } };
  });
  // Only the states drawn or about to be are kept: a state left behind drops its scenes.
  // shortcut: an input that flips away and back before its boundary composes the held-back state again; keep the last `next` if a settings toggle shows in a trace.
  const kept: Held = {};
  const sceneOf = (i: SceneInput) => {
    const base = baseOf(i, bases);
    const scenes = { ...held[base], ...kept[base] };
    const scene = scenes[i.quality] ?? compose(i, bases);
    scenes[i.quality] = scene;
    kept[base] = scenes;
    return scene;
  };
  const scene = sceneOf(input);
  const ahead = next ? sceneOf(next) : null;
  // `kept` only ever adds to what is held: a scene count that differs is a composed or a dropped one.
  const count = (h: Held) => Object.values(h).reduce((n, q) => n + Object.keys(q).length, 0);
  if (count(kept) !== count(held) || Object.keys(held).some((b) => !(b in kept))) setHeld(kept);
  return [scene, ahead];
}

/** The composed scene alone, through the same memo. */
export const useScene = (input: SceneInput): Scene => useScenes(input, null)[0];
