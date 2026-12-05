import { Platform } from "react-native";
import { getSessionAggregates } from "@/db/completed";
import { getPreference, setPreference } from "@/db/preferences";

/** Sessions after which Home offers the Flame widget: enough to have a flame worth pinning. */
export const WIDGET_OFFER_AFTER_SESSIONS = 3;

// Device-local (db/backup.ts): the widget lives on this phone's home screen. One key for every way
// the offer ends, because the launcher never says whether the widget was really placed.
const CLOSED = "widgetOfferClosed";

/** Pinning a widget from an app needs Android 8 (API 26); the launcher can still refuse. */
const PIN_MIN_API = 26;

/** Whether Home offers the Flame widget: three sessions in, and the offer never answered. */
export async function widgetOfferDue(): Promise<boolean> {
  if (Number(Platform.Version) < PIN_MIN_API) return false;
  if ((await getPreference(CLOSED)) === "true") return false;
  const { totalSessions } = await getSessionAggregates();
  return totalSessions >= WIDGET_OFFER_AFTER_SESSIONS;
}

/** The offer was acted on or closed: it does not come back. */
export function closeWidgetOffer(): Promise<void> {
  return setPreference(CLOSED, "true");
}
