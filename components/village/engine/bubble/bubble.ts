import type { BuildingCode } from "@/db/schema";

export const SESSION_PANEL_MS = 10_000;

// Module state survives a remount of the screen, which a ref does not.
const taken = new Set<string>();

/** True the first time a non-empty session key is seen. */
export function takeSessionPanel(key: string | undefined): boolean {
  if (!key || taken.has(key)) return false;
  taken.add(key);
  return true;
}

/** The building the end of a session opens: one this session raised, else the first ready. */
export function sessionPanelTarget(
  ready: readonly BuildingCode[],
  risen: ReadonlySet<BuildingCode>,
): BuildingCode | undefined {
  return ready.find((c) => risen.has(c)) ?? ready[0];
}
