/** @jest-environment node */
import * as appContent from "@/components/village/engine/content";
import { animalFrameOf } from "@/components/village/engine/kinds/art";
import { activeSegment, doorStops, planWave, waveInputFor } from "@/src/engine/behaviour/plan";
import { DOOR_GLOW } from "@/src/engine/lighting/lights";
import { appWave, lightsAt } from "@/tools/engine/png/lights";
import { maxBases, sceneOf, villageInput } from "@/tools/engine/scene-cmd";

// 50b1e1f2d: the app (dev-iso) and appWave claim a max hero's bases, so the scene they plan on does too
const scene = (n: number) =>
  sceneOf({ n, light: "night", quality: "standard", day: 1, bases: maxBases(n) });

describe.each([6, 12])("level %i at night: png's lights are the app's", (n) => {
  // one waveInputFor, two content indexes: png plans on index.node, the app on its own door
  test("appWave is the wave the app plans on its own content", () => {
    const app = planWave(
      waveInputFor({
        content: appContent,
        input: villageInput(n, "night", null, "standard", 1),
        scene: scene(n),
        startMs: 0,
        waveSinceMount: 0,
        start: {},
        party: false,
        favoured: null,
      }),
    );
    expect(appWave(n, "night")).toEqual(app);
  });

  test("the door stops of png's wave are the ones the app's plan gives", () => {
    const app = planWave(
      waveInputFor({
        content: appContent,
        input: villageInput(n, "night", null, "standard", 1),
        scene: scene(n),
        startMs: 0,
        waveSinceMount: 0,
        start: {},
        party: false,
        favoured: null,
      }),
    );
    expect(doorStops(appWave(n, "night"))).toEqual(doorStops(app));
  });

  test("the door lights at t 0 are the app's first current stop of each building", () => {
    const plan = appWave(n, "night");
    const want = Object.entries(doorStops(plan)).flatMap(([id, stops]) => {
      const s = activeSegment(stops, 0 - plan.startMs);
      // the lantern is held beside the stop's point, DOOR_GLOW.at from it, in the app's DoorGlow as in png (G8L-19)
      return s
        ? [[`building:${id}/door`, s.from[0] + DOOR_GLOW.at[0], s.from[1] + DOOR_GLOW.at[1]]]
        : [];
    });
    const got = lightsAt(scene(n), plan, "night", 0)
      .filter((l) => l.kind === "door")
      .map((l) => [l.id, l.x, l.y]);
    expect(got.sort()).toEqual(want.sort());
  });

  test("the fireflies are the plan's air actors with no night art", () => {
    const plan = appWave(n, "night");
    const want = plan.actors
      .filter((a) => a.kind === "air" && !animalFrameOf(a.configId, "night"))
      .map((a) => a.id);
    expect(
      lightsAt(scene(n), plan, "night", 0)
        .filter((l) => l.kind === "firefly")
        .map((l) => l.id),
    ).toEqual(want);
  });
});
