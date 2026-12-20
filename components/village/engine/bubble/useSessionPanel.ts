import { useEffect, useRef } from "react";

import type { BuildingCode } from "@/db/schema";
import { SESSION_PANEL_MS, sessionPanelTarget, takeSessionPanel } from "./bubble";

type Props = {
  /** The session's write is done, the map revealed, no level ritual due: the timer may start (and starts over each time this turns true). */
  armed: boolean;
  sessionKey: string | undefined;
  reducedMotion: boolean;
  ready: readonly BuildingCode[];
  risen: ReadonlySet<BuildingCode>;
  /** The screen is focused and nothing else is up (bubble, drawer, claim). */
  free: boolean;
  open: (code: BuildingCode) => void;
};

/**
 * The end of a session: after the party, the panel opens by itself on the first ready building,
 * once per session key. Everything but the key is read at the timer, not rendered.
 */
export function useSessionPanel({
  armed,
  sessionKey,
  reducedMotion,
  ready,
  risen,
  free,
  open,
}: Props) {
  const latest = useRef<{ code: BuildingCode | undefined; free: boolean; open: Props["open"] }>({
    code: undefined,
    free: false,
    open,
  });
  useEffect(() => {
    latest.current = {
      code: sessionPanelTarget(ready, risen),
      free,
      open,
    };
  });
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(
      () => {
        if (!takeSessionPanel(sessionKey)) return;
        const { code, free, open } = latest.current;
        if (code && free) open(code);
      },
      reducedMotion ? 0 : SESSION_PANEL_MS,
    );
    return () => clearTimeout(timer);
  }, [armed, sessionKey, reducedMotion]);
}
