// The Train tab opens on the programmes; the sessions are one tap away and keep the tab lit.
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import { TamaguiProvider } from "tamagui";
import TabsLayout, { unstable_settings } from "@/app/(tabs)/_layout";
import { TrainSwitch } from "@/components/common/TrainSwitch";
import config from "@/tamagui.config";

test("Train opens the programmes, and the switch leads to the sessions", async () => {
  await renderRouter(
    {
      _layout: {
        unstable_settings,
        default: () => (
          <TamaguiProvider config={config} defaultTheme="dark">
            <TabsLayout />
          </TamaguiProvider>
        ),
      },
      index: () => <Text>village</Text>,
      journal: () => <Text>journal</Text>,
      adventures: () => <TrainSwitch active="adventures" />,
      quests: () => <Text testID="sessions">sessions</Text>,
    },
    { initialUrl: "/" },
  );
  await fireEvent.press(await screen.findByTestId("tab-train"));
  expect(screen).toHavePathname("/adventures");
  await fireEvent.press(screen.getByTestId("train-quests"));
  expect(await screen.findByTestId("sessions")).toBeTruthy();
  expect(screen).toHavePathname("/quests");
  // Back from either gallery is the village, never the other one.
  await act(() => router.back());
  expect(screen).toHavePathname("/");
});
