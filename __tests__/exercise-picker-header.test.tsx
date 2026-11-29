import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { TamaguiProvider } from "tamagui";

import { ExercisePickerSheet } from "@/components/quests/ExercisePickerSheet";
import "@/i18n";
import config from "@/tamagui.config";

/** "New exercise" is the quest form's `header`; the detail screen and the swap sheet pass none. */

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/db/exercises", () => ({ ADMIN_CREATOR: "Admin" }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

const mountSheet = async (header?: React.ReactNode) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <ExercisePickerSheet
        exercises={[]}
        pickedIds={[]}
        language="en"
        open
        onOpenChange={() => undefined}
        title="Add"
        onPick={() => undefined}
        pickAction={null}
        bottomInset={0}
        header={header}
      />
    </TamaguiProvider>,
  );

describe("the exercise picker's header slot", () => {
  it("shows what a caller gives it", async () => {
    await mountSheet(<Text>New exercise</Text>);
    expect(await screen.findByText("New exercise")).toBeTruthy();
  });

  it("shows no such row without one", async () => {
    await mountSheet();
    expect(screen.queryByText("New exercise")).toBeNull();
  });
});
