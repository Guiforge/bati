import { holdIncomingFile } from "@/src/incomingFile";
import { MULTIPLAYER_ENABLED } from "@/src/multiplayer/flag";
import { holdIncomingLink, isSealedLink } from "@/src/multiplayer/link";

/**
 * Where a URL another app opened Bati with lands.
 *
 * A quest file tapped in a chat, a mail or Files arrives as `content://…`: `app.json` claims
 * `application/json` for that. Expo Router would read it as a path
 * and show the unmatched-route screen, so it goes to the import preview, which reads it at once.
 * The URI itself is held aside (`src/incomingFile.ts`), never put in the route: the router would
 * decode it into a URI Android did not grant. Anything else (`bati://…`) keeps its own path.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  // `content:` only. A `file:` URI points into a filesystem, which a chat never hands over and
  // which another app could aim at `/dev/zero` or at Bati's own files.
  if (path.startsWith("content://")) {
    return `/quest-import?n=${holdIncomingFile(path)}`;
  }
  // A sealed link goes to its screen with nothing in the route: what it holds is not the router's.
  if (isSealedLink(path)) {
    if (!MULTIPLAYER_ENABLED) return "/";
    return `/pairing?n=${holdIncomingLink(path)}`;
  }
  // The village moved to the opening tab: a link kept from before still lands on it.
  return path.replace(/^(?:bati:\/\/)?\/*village(?=\?|$)/, "/");
}
