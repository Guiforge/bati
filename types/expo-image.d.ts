// The prop scripts/expo-image-hardware-bitmaps.mjs adds to expo-image's Android view.
import "expo-image";

declare module "expo-image" {
  interface ImageProps {
    /** Android: let Glide decode as a hardware bitmap. Off by default; only the village map sets it. */
    hardwareBitmaps?: boolean;
  }
}
