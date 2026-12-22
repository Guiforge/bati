import { useEffect, useRef } from "react";

/** Calls `onPainted` once `images` pictures have settled, at once for a panel that has none. */
export function useSettled(images: number, onPainted: () => void): () => void {
  const settled = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a panel without a picture is painted as it mounts
  useEffect(() => {
    if (images === 0) onPainted();
  }, []);
  return () => {
    settled.current++;
    if (settled.current === images) onPainted();
  };
}
