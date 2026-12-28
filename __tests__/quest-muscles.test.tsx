import { render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { MuscleKnight } from "@/components/common/MuscleKnight";
import { KNIGHT } from "@/constants/knightFigure";
import { questMuscles, sessionMuscles } from "@/db/questMuscles";
import { type MovementPattern, type MuscleCode, muscleCodes } from "@/db/schema";
import "@/i18n";
import config from "@/tamagui.config";

const slot = (muscles: MuscleCode[], pattern: MovementPattern | null = "core") => ({
  exercise: { muscles, pattern },
});

describe("questMuscles", () => {
  test("a group two movements touch stands out from one touched once", () => {
    // Climb the Titan's Tower: pull-ups, single-leg deadlift, plank.
    const quest = [
      slot(["arms", "back", "shoulder"]),
      slot(["back", "legs"]),
      slot(["abs", "back", "shoulder"]),
    ];
    expect(questMuscles(quest)).toEqual({
      kind: "main",
      main: ["back", "shoulder"],
      also: ["arms", "abs", "legs"],
    });
  });

  test("nothing stands out when every group is touched as often", () => {
    const quest = [slot(["arms", "chest"]), slot(["legs"])];
    expect(questMuscles(quest)).toEqual({
      kind: "even",
      main: ["arms", "chest", "legs"],
      also: [],
    });
  });

  test("one group alone is not shared evenly with anything", () => {
    expect(questMuscles([slot(["abs"]), slot(["abs"])])?.kind).toBe("main");
  });

  test("groups that all come back are still told apart", () => {
    const quest = [slot(["abs", "legs"]), slot(["abs", "legs"]), slot(["abs"])];
    expect(questMuscles(quest)).toEqual({ kind: "main", main: ["abs"], also: ["legs"] });
  });

  test("one movement shares nothing out", () => {
    expect(questMuscles([slot(["abs", "back"])])?.kind).toBe("main");
  });

  test("a stretch is not work: alone it says so, beside work it never stands out", () => {
    const stretch = slot(["back", "legs"], "mobility");
    expect(questMuscles([stretch])).toEqual({
      kind: "stretch",
      main: ["back", "legs"],
      also: [],
    });
    expect(questMuscles([stretch, stretch, slot(["legs"])])).toEqual({
      kind: "main",
      main: ["legs"],
      also: ["back"],
    });
  });

  test("no muscle, no knight", () => {
    expect(questMuscles([slot([], null)])).toBeNull();
    expect(questMuscles([])).toBeNull();
  });
});

test("the knight wears a plate for every muscle group", () => {
  const drawn = [...Object.keys(KNIGHT.front.plates), ...Object.keys(KNIGHT.back.plates)];
  expect(drawn).toEqual(expect.arrayContaining([...muscleCodes]));
});

test("the knight reads as one sentence, names included", async () => {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <MuscleKnight
        muscles={{ kind: "main", main: ["back", "shoulder"], also: ["legs"] }}
        language="en"
      />
    </TamaguiProvider>,
  );
  expect(screen.getByLabelText("Mostly, Back, Shoulders. Also, Legs")).toBeTruthy();
});

test("a session counts each movement once, and one left at zero not at all", () => {
  const set = (id: number, muscles: MuscleCode[], value: number) => ({
    exercise: { id, muscles, pattern: null },
    result: { value },
  });
  const sets = [
    set(1, ["legs"], 10),
    set(1, ["legs"], 8),
    set(2, ["back"], 5),
    set(3, ["back"], 0),
  ];
  // Three sets of one, one of the other: still one movement each.
  expect(sessionMuscles(sets as never)).toEqual({ kind: "even", main: ["back", "legs"], also: [] });
  expect(sessionMuscles([set(3, ["back"], 0)] as never)).toBeNull();
});
