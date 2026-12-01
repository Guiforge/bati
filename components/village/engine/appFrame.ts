// The app's first view on the reference phone, shared by the PNG tool and the dev route (`cadre=app`).

import { TITLE_BLOCK } from "@/components/chorus/cameoAnchor";
import { HAUTEUR_BARRE } from "@/components/village/iso/bulle";
import { HAUTEUR_BANDEAU } from "@/components/village/iso/disposition";
import type { Area, Band } from "@/src/engine/core/camera";

/** The reference phone of the app's first view, 412 x 915 dp, edge to edge: status bar and gesture bar 24 dp each (insets, not constants in the app). */
export const APP_SCREEN = { w: 412, h: 915, insetTop: 24, insetBottom: 24 } as const;

/**
 * The area a map png is framed for: the village tab's map box on APP_SCREEN, the window less the tab bar (HAUTEUR_BARRE over the bottom inset) and less the drawer strip (HAUTEUR_BANDEAU), as `aireDepuisFenetre` and `dispositionIso` lay it out
 * (components/village/iso/disposition.ts, bulle.ts), so a change there moves this. 412 x 775 dp.
 */
export const PHONE_AREA: Area = {
  w: APP_SCREEN.w,
  h: APP_SCREEN.h - HAUTEUR_BARRE - APP_SCREEN.insetBottom - HAUTEUR_BANDEAU,
};
/** What VillageScene's scrims cover of the map box on APP_SCREEN: the status inset + 48 dp at the top, the title block + 24 dp at the foot. */
export const APP_BAND: Band = { top: APP_SCREEN.insetTop + 48, bottom: TITLE_BLOCK + 24 };
