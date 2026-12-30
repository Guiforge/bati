import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { QuestExerciseRow } from "@/components/quests/QuestExerciseRow";
import type { QuestExercise } from "@/db/quests";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * The quest screen's movement list was three cards a third of a screen tall, so a hero who opened
 * it to read three names scrolled past art, how-to, equipment, tempo and four muscles to find
 * them (UX audit 2026-09-10). What the shut row owes is the three facts that decide whether to
 * run the quest: the name, the target, and what the hero managed last time.
 *
 * The assertion that matters in the first test is the second half of it — that the how-to is
 * *absent*. A row that quietly renders everything and only looks short is the same two screens.
 */

const exercise = {
  id: 7,
  enName: "Wall Sit",
  frName: "Chaise",
  enDescription: "Back flat on the wall, thighs level, hold.",
  frDescription: "Dos plat au mur, cuisses à l'horizontale, tiens.",
  imagePath: "",
  creator: "Admin",
  difficulty: "medium",
  equipment: "none",
  style: "isometric",
  secondsPerRep: 3,
  muscles: ["legs"],
  pattern: "squat",
  measure: "time",
  locomotion: null,
  prerequisiteId: null,
  retiredAt: null,
};

const slot = (over: Partial<QuestExercise> = {}): QuestExercise =>
  ({
    id: 1,
    exercise,
    images: [],
    target: { type: "time", value: 45 },
    ghost: { last: 39, best: 52, at: 0, bestAt: 0, seasonBest: 52, recent: [] },
    ...over,
  }) as unknown as QuestExercise;

const onOpenExercise = jest.fn();
const onPutBack = jest.fn();
const onReplace = jest.fn();
const onPin = jest.fn();

async function renderRow(over: Partial<QuestExercise> = {}, showTarget = true) {
  onOpenExercise.mockClear();
  onPutBack.mockClear();
  onReplace.mockClear();
  onPin.mockClear();
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <QuestExerciseRow
        qex={slot(over)}
        index={0}
        language="en"
        showTarget={showTarget}
        onOpenExercise={onOpenExercise}
        onPutBack={onPutBack}
        onReplace={onReplace}
        onPin={onPin}
      />
    </TamaguiProvider>,
  );
}

test("shut, the row is the name, the target and the last result, and nothing else", async () => {
  await renderRow();

  expect(screen.getByText("1. Wall Sit")).toBeTruthy();
  expect(screen.getByText("45s")).toBeTruthy();
  expect(screen.getByText("Last: 39s")).toBeTruthy();

  expect(screen.queryByText(exercise.enDescription)).toBeNull();
  expect(screen.queryByText("Legs")).toBeNull();
  expect(screen.queryByText("See the exercise")).toBeNull();
});

test("a tap opens the how-to, and the movement's own screen keeps a door", async () => {
  await renderRow();

  await fireEvent.press(screen.getByText("1. Wall Sit"));

  expect(screen.getByText(exercise.enDescription)).toBeTruthy();
  await fireEvent.press(screen.getByText("See the exercise"));
  expect(onOpenExercise).toHaveBeenCalledTimes(1);

  // Shut again: the row is a disclosure, not a one-way door.
  await fireEvent.press(screen.getByText("1. Wall Sit"));
  expect(screen.queryByText(exercise.enDescription)).toBeNull();
});

// On an outing set by distance the slot's seconds are the fallback `outingGoal` never reads, so a
// chip saying "15 min" beside a 5 km goal is the screen contradicting itself.
test("the target is dropped when the caller says the goal is named elsewhere", async () => {
  await renderRow({ target: { type: "time", value: 900 } }, false);

  expect(screen.getByText("1. Wall Sit")).toBeTruthy();
  expect(screen.queryByText("15 min")).toBeNull();
});

const squat = {
  id: 7,
  enName: "Squat",
  frName: "Squat",
  deName: "Kniebeuge",
  esName: "Sentadilla",
  ruName: "Sentadilla",
  zhName: "Sentadilla",
  imagePath: "",
};

// A rung not reached yet promises the written movement back; a set-aside one must not, and the
// panel is where the hero can take it back.
test("a set-aside slot says what it stands in for, and hands it back from the panel", async () => {
  await renderRow({ substitutedFor: { ...squat, setAside: true } });

  expect(screen.getByText("Instead of Squat (set aside)")).toBeTruthy();
  expect(screen.queryByText("Working up to Squat")).toBeNull();

  await fireEvent.press(screen.getByText("1. Wall Sit"));
  await fireEvent.press(screen.getByText("Put Squat back"));
  expect(onPutBack).toHaveBeenCalledWith(7);
});

test("a rung substitution keeps its own caption and offers nothing to put back", async () => {
  await renderRow({ substitutedFor: squat });

  expect(screen.getByText("Working up to Squat")).toBeTruthy();
  await fireEvent.press(screen.getByText("1. Wall Sit"));
  expect(screen.queryByText("Put Squat back")).toBeNull();
});

// "I can already do this." The hero who holds a clean plank was served dead bugs, and the only
// way to the written movement was an icon in a folded card, then a search of the catalogue.
test("a rung substitution offers the written movement in one tap", async () => {
  await renderRow({ substitutedFor: squat });

  await fireEvent.press(screen.getByText("1. Wall Sit"));
  await fireEvent.press(screen.getByText("Do Squat instead"));
  expect(onPin).toHaveBeenCalledWith(1, 7);
});

test("a rung substitution says the rule, in its numbers, and a set-aside slot does not", async () => {
  await renderRow({ substitutedFor: squat });
  await fireEvent.press(screen.getByText("1. Wall Sit"));
  expect(
    screen.getByText(
      "Hit your target in 3 of your last 5 sessions and you move on to the next rung.",
    ),
  ).toBeTruthy();
});

test("a set-aside slot states no rule", async () => {
  await renderRow({ substitutedFor: { ...squat, setAside: true } });
  await fireEvent.press(screen.getByText("1. Wall Sit"));
  expect(screen.queryByText(/of your last 5 sessions/)).toBeNull();
});

test("a set-aside slot never offers the movement the hero asked not to be handed", async () => {
  await renderRow({ substitutedFor: { ...squat, setAside: true } });

  await fireEvent.press(screen.getByText("1. Wall Sit"));
  expect(screen.queryByText("Do Squat instead")).toBeNull();
});

test("a movement chosen over the hero's rung says so, and the same spot leads back", async () => {
  const wallSit = { ...squat, id: 3, enName: "Wall Sit" };
  await renderRow({ pinnedOver: wallSit });

  expect(screen.getByText("Your choice, instead of Wall Sit")).toBeTruthy();
  await fireEvent.press(screen.getByText("1. Wall Sit"));
  await fireEvent.press(screen.getByText("Back to Wall Sit"));
  expect(onPin).toHaveBeenCalledWith(1, null);
});

// Issue #145, the promise kept: an exercise set aside that runs anyway says so, and the way out
// is one tap away instead of on another screen.
test("a set-aside exercise served anyway says so, and offers Replace", async () => {
  await renderRow({ setAsideServed: "no_substitute" });

  expect(screen.getByText("Set aside, nothing close to stand in")).toBeTruthy();
  await fireEvent.press(screen.getByText("1. Wall Sit"));
  await fireEvent.press(screen.getByText("Replace this exercise"));
  expect(onReplace).toHaveBeenCalledWith(1);
});

test("in the hero's own quest the caption says the quest keeps it", async () => {
  await renderRow({ setAsideServed: "own_quest" });

  expect(screen.getByText("Set aside, your session keeps it as you wrote it")).toBeTruthy();
});
