// What every atelier page needs before the map mounts: asset sizes, scoped svg ids, the __BATI__ bridge.
import { Asset } from "expo-asset";
import { Image } from "react-native";
import { installBridge } from "@/components/village/engine/dev/bridge";
import { scoperSvgIds } from "./web/scopeSvgIds";

// react-native-web's Image has no resolveAssetSource; the scene reads sprite sizes through it.
(Image as unknown as { resolveAssetSource: (m: unknown) => unknown }).resolveAssetSource = (m) => {
  // A source that is already an object (jest's asset stub, a {uri}) passes through.
  if (typeof m !== "number") return m;
  const a = Asset.fromModule(m);
  return { uri: a.uri, width: a.width, height: a.height };
};

scoperSvgIds();

// The atelier reads the map through __BATI__ (ready, state, advanceTime), never through its testIDs alone.
installBridge(globalThis.location?.search ?? "");
