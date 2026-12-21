import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { TamaguiProvider } from "tamagui";

import { Tag } from "@/components/common/Tag";
import { rawColors } from "@/constants/rawColors";
import config from "@/tamagui.config";

/**
 * A tag that wears no role colour reads in the body text colour at 0.82; one that does keeps
 * its role colour at full opacity. The tone only paints the background.
 */

const show = (node: React.ReactNode) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      {node}
    </TamaguiProvider>,
  );

const style = (label: string) => StyleSheet.flatten(screen.getByText(label).props.style);

test.each(["default", "primary", "success"] as const)(
  "a %s tag with no role colour reads in the text colour at 0.82",
  async (tone) => {
    await show(<Tag label="Label" tone={tone} />);
    expect(style("Label").color).toBe(rawColors.text);
    expect(style("Label").opacity).toBe(0.82);
  },
);

test("a role colour replaces the text colour and drops the extra opacity", async () => {
  await show(<Tag label="Hard" tone="primary" textColor="error" />);
  expect(style("Hard").color).toBe(rawColors.error);
  expect(style("Hard").opacity).toBe(1);
});

test("the tone sets the background", async () => {
  await show(
    <>
      <Tag testID="t-default" label="A" />
      <Tag testID="t-primary" label="B" tone="primary" />
      <Tag testID="t-success" label="C" tone="success" />
    </>,
  );
  const bg = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id).props.style)?.backgroundColor;
  expect(bg("t-primary")).not.toBe(bg("t-default"));
  expect(bg("t-success")).not.toBe(bg("t-default"));
  expect(bg("t-success")).not.toBe(bg("t-primary"));
});
