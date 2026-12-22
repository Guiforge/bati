import { Image, type ImageProps } from "expo-image";
import { useContext } from "react";
import { CapturedContext } from "../runtime/captured";

/**
 * Every image of the map: Glide decodes it as a hardware bitmap, so the frame never uploads it again
 * (perf/HW-20261129: 400 ms frames to 34 ms). The prop is added to expo-image by
 * scripts/expo-image-hardware-bitmaps.mjs; outside the map it stays off, because view-shot's share
 * cards draw on a software Canvas, which refuses hardware bitmaps.
 */
export function MapImage(props: ImageProps) {
  return <Image hardwareBitmaps={!useContext(CapturedContext)} {...props} />;
}
