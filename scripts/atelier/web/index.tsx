// The atelier's capture page: the dev-iso route itself (live.tsx is the live audit window), in a browser, so the atelier and the emulator
// read the same link (`?palier=&ambiance=&nu=1&fige=1...`) and draw with the same components.
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { TamaguiProvider } from "tamagui";
import DevIsoRoute from "@/app/dev-iso";
import config from "@/tamagui.config";
import "../webSetup";

export default function Atelier() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <TamaguiProvider config={config} defaultTheme="dark">
        {/* The calibration phone's size in dp (1080x2400 at 420 dpi): a window cannot be a fraction wide. */}
        <View style={{ width: 1080 / 2.625, height: 2400 / 2.625, overflow: "hidden" }}>
          <DevIsoRoute />
        </View>
      </TamaguiProvider>
    </GestureHandlerRootView>
  );
}
