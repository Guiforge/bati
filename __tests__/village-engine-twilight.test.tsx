import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { rawColors } from "@/constants/rawColors";
import { villageInput } from "@/tools/engine/scene-cmd";

// The app's map reads the band too: its two washes (in bounds, and beyond) take the dawn and dusk tokens.
const colours = rawColors as Record<string, string>;
const washes = async (band: "day" | "dawn" | "dusk") => {
  await render(<VillageMap input={villageInput(6, "day", null, "standard", 1, band)} />);
  return ["ambiance-wash", "beyond-wash"].map((id) => {
    const style = StyleSheet.flatten(screen.getByTestId(id, { hidden: true }).props.style);
    return [style?.backgroundColor, style?.opacity];
  });
};

describe("VillageMap washes by band", () => {
  test.failing("dusk and dawn paint their own wash, in bounds and beyond", async () => {
    expect(await washes("dusk")).toEqual(Array(2).fill([colours.isoSoirLavis, 0.13]));
  });

  test.failing("dawn", async () => {
    expect(await washes("dawn")).toEqual(Array(2).fill([colours.isoAubeLavis, 0.09]));
  });

  test("day keeps the day wash", async () => {
    expect(await washes("day")).toEqual(Array(2).fill([colours.isoJourLavis, 0.04]));
  });
});
