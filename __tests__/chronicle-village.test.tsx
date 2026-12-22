import { render, screen } from "@testing-library/react-native";
import { MapImage } from "@/components/village/engine/kinds/MapImage";
import { CapturedContext } from "@/components/village/engine/runtime/captured";
import {
  borrowVillageRuntime,
  villageRuntime,
} from "@/components/village/engine/runtime/villageRuntime";

/** The chronicle draws the village with a second map, over the tab's own, to be captured. */
test("the second map starts afresh and the tab's camera and clock come back after it", () => {
  const camera = { zoom: 2, x: 10, y: 20 };
  Object.assign(villageRuntime, { t: 1234, camera });
  const giveBack = borrowVillageRuntime();
  expect(villageRuntime.camera).toBeUndefined();
  expect(villageRuntime.t).toBe(0);
  villageRuntime.camera = { zoom: 1, x: 0, y: 0 };
  giveBack();
  expect(villageRuntime.camera).toBe(camera);
  expect(villageRuntime.t).toBe(1234);
});

test("a map to be captured keeps its images out of hardware bitmaps, which leave holes in a capture", async () => {
  await render(
    <>
      <MapImage testID="live" />
      <CapturedContext.Provider value>
        <MapImage testID="captured" />
      </CapturedContext.Provider>
    </>,
  );
  expect(screen.getByTestId("live").props.hardwareBitmaps).toBe(true);
  expect(screen.getByTestId("captured").props.hardwareBitmaps).toBe(false);
});
