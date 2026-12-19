import { render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { TamaguiProvider } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Text } from "@/components/common/Text";
import config from "@/tamagui.config";

/**
 * Tamagui's native `Text` sets no family and `settings.defaultFont` is web only, so a bare text
 * drew Roboto while DESIGN.md asks for Noto Sans.
 */
const family = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never)?.fontFamily;

test("a bare Text and an AppText resolve to the Noto face", async () => {
  const { getByTestId } = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <Text testID="bare">a</Text>
      <AppText testID="app">b</AppText>
      <Text testID="bold" fontWeight="700">
        c
      </Text>
      <Text testID="semi" fontWeight="600">
        d
      </Text>
    </TamaguiProvider>,
  );
  expect(family(getByTestId("bare"))).toBe("NotoSans_400Regular");
  expect(family(getByTestId("app"))).toBe("NotoSans_400Regular");
  expect(family(getByTestId("bold"))).toBe("NotoSans_700Bold");
  expect(family(getByTestId("semi"))).toBe("NotoSans_700Bold");
});
