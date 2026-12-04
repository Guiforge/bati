import { useSyncExternalStore } from "react";
import type { Area } from "@/src/engine/core/camera";
import type { WavePlan } from "@/src/engine/scene/budget";
import { isLoneImage } from "@/src/engine/scene/costs";
import type { LayerId, QualityLevel, Scene } from "@/src/engine/scene/types";
import type { CameraApi } from "../runtime/useCamera";
import type { OverlayName } from "./overlays";
import type { Mark } from "./perfMarks";

export type Box = { x: number; y: number; w: number; h: number };

export type BatiBridge = {
  ready(): Promise<void>;
  state(): { scene: Scene; wave: WavePlan | null; quality: QualityLevel; area: Area };
  /** The drawn entities' boxes in map dp, by entity id, read from the DOM. */
  boxes(): Record<string, Box>;
  advanceTime(ms: number): Promise<void>;
  setDay(day: number): void;
  setQuality(level: QualityLevel): void;
  show(layers: readonly LayerId[]): void;
  marks: Mark[];
  overlays: readonly OverlayName[];
  /** The mounted map's camera, for the atelier's live page (wheel zoom, back to the opening); null before a map draws. */
  camera(): BridgeCamera | null;
};

export type BridgeCamera = Pick<CameraApi, "camera" | "limits" | "release" | "doubleTap">;

/** "?overlay=footprints,ranks" -> ["footprints","ranks"]; unknown names dropped. */
const NAMES: readonly string[] = ["footprints", "ranks", "budget"];

export function overlaysOf(search: string): OverlayName[] {
  const value = new URLSearchParams(search).get("overlay") ?? "";
  return value.split(",").filter((n): n is OverlayName => NAMES.includes(n));
}

type Overrides = { day?: number; quality?: QualityLevel; shown?: readonly LayerId[] };
type Drawn = { scene: Scene; quality: QualityLevel; area: Area; wave?: WavePlan | null };

// The map and the bridge meet here: overrides go to the map, the drawn scene and the clock's hook come back.
let overrides: Overrides = {};
let drawn: Drawn | null = null;
let advance: ((ms: number) => void) | null = null;
let cam: BridgeCamera | null = null;
const ticks = new Set<() => void>();
let resolveReady: () => void = () => undefined;
let ready: Promise<void> = Promise.resolve();
let settled = true;
const listeners = new Set<() => void>();

const override = (patch: Overrides) => {
  overrides = { ...overrides, ...patch };
  for (const l of listeners) l();
};

type El = {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  childElementCount: number;
  tagName: string;
  naturalWidth?: number;
  naturalHeight?: number;
  querySelector(sel: string): El | null;
};
// no DOM lib in tsconfig: the browser's globals, as far as boxesOf reads them
type Dom = {
  document: { querySelector(sel: string): El | null; querySelectorAll(sel: string): El[] };
  CSS: { escape(s: string): string };
  DOMMatrix: new (transform: string) => { a: number };
  getComputedStyle(e: El): {
    left: string;
    top: string;
    width: string;
    height: string;
    transform: string;
    backgroundColor: string;
    objectFit: string;
    objectPosition: string;
  };
};

/** The part's own painted box in screen px: the img's content rect (contain, placed by objectPosition) or its rect (fill); no img, the element's. */
function paintedRect(dom: Dom, el: El, part: string) {
  const img = el.tagName === "IMG" ? el : el.querySelector("img");
  return containIn(dom, el, (img ?? el).getBoundingClientRect(), part);
}

/** `r` (the img's rect, or a laid-out box) narrowed to the painting as the img fits it: contain by objectPosition, or fill. */
function containIn(dom: Dom, el: El, r: ReturnType<El["getBoundingClientRect"]>, part: string) {
  const img = el.tagName === "IMG" ? el : el.querySelector("img");
  if (!img) return r;
  const { objectFit: fit, objectPosition } = dom.getComputedStyle(img);
  if (fit === "fill") return r;
  if (fit !== "contain") throw new Error(`${part}: objectFit ${fit} is neither contain nor fill`);
  const { naturalWidth: nw = 0, naturalHeight: nh = 0 } = img;
  if (!(nw > 0 && nh > 0)) throw new Error(`${part}: the image has no natural size yet`);
  const s = Math.min(r.width / nw, r.height / nh);
  const tokens = objectPosition.split(" ");
  if (tokens.length !== 2 || !tokens.every((v) => v.endsWith("%")))
    throw new Error(`${part}: objectPosition ${objectPosition} is not two percentages`);
  const [px = 50, py = 50] = tokens.map((v) => Number.parseFloat(v));
  const [w, h] = [nw * s, nh * s];
  return {
    left: r.left + ((r.width - w) * px) / 100,
    top: r.top + ((r.height - h) * py) / 100,
    width: w,
    height: h,
  };
}

/** The drawn entities' and plan actors' boxes in map dp: an entity with no element, no size or nothing painted (a background of alpha 0) is left out. */
function boxesOf(scene: Scene, wave: WavePlan | null | undefined): Record<string, Box> {
  const dom = globalThis as unknown as Dom;
  const sel = (id: string) => `[data-testid="${dom.CSS.escape(id)}"]`;
  const find = (id: string) => dom.document.querySelector(sel(id));
  // a NodeList has no map
  const findAll = (id: string) => Array.from(dom.document.querySelectorAll(sel(id)));
  const cam = find("village-camera");
  if (!cam) throw new Error("no village camera");
  const c = cam.getBoundingClientRect();
  // the camera's matrix, never offsetWidth: that rounds
  const z = new dom.DOMMatrix(dom.getComputedStyle(cam).transform).a;
  const toMap = (r: { left: number; top: number; width: number; height: number }): Box => ({
    x: (r.left - c.left) / z,
    y: (r.top - c.top) / z,
    w: r.width / z,
    h: r.height / z,
  });
  const boxes: Record<string, Box> = {};
  // the plan's actors are hosts of their own (kinds/Actor.tsx, layers/Air.tsx), found by actor id
  // a lone image (costs.ts isLoneImage) is its own host under `<id>/body`, laid out at the pose: its element is the entity's box too
  const hostOf = (e: Scene["layers"][LayerId][number] | WavePlan["actors"][number]) =>
    // no element under the id: it is drawn, so painted
    find(e.id) ?? ("slot" in e && isLoneImage(e, true) ? find(`${e.id}/body`) : null);
  for (const e of [...Object.values(scene.layers).flat(), ...(wave?.actors ?? [])]) {
    const { id } = e;
    const el = hostOf(e);
    const r = el?.getBoundingClientRect();
    if (!el || !r || (r.width === 0 && r.height === 0)) continue;
    if (el.childElementCount === 0 && dom.getComputedStyle(el).backgroundColor.endsWith(", 0)"))
      continue;
    boxes[id] = toMap(r);
  }
  // A turning part (a windmill's sails) is drawn under its turn (EntityView's Sails): its screen rect is the turned
  // shape's bounds, which png never reports. Its laid-out box is read instead, in the host's frame: what png places.
  const laidOut = (host: El, el: El): ReturnType<El["getBoundingClientRect"]> => {
    const h = host.getBoundingClientRect();
    const st = dom.getComputedStyle(el);
    const px = (v: string) => Number.parseFloat(v) * z;
    return {
      left: h.left + px(st.left),
      top: h.top + px(st.top),
      width: px(st.width),
      height: px(st.height),
    };
  };
  for (const { id, slot, traits } of Object.values(scene.layers).flat()) {
    // slot parts, and the effect sheets png draws at rest (the app draws none yet, so those read as missing)
    const sheets = (traits?.effects ?? []).filter((c) => c.kind === "sheet").map((c) => c.use);
    const turning = new Set<string>(slot.filter((s) => s.pivot).map((s) => s.part));
    const host = find(id);
    for (const part of new Set([...slot.map((s) => s.part), ...sheets])) {
      // a hidden element (0 x 0) is not drawn, and does not count in the `#n` order
      findAll(`${id}/${part}`)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width !== 0 || r.height !== 0;
        })
        .forEach((el, n) => {
          const rect =
            turning.has(part) && host
              ? containIn(dom, el, laidOut(host, el), `${id}/${part}`)
              : paintedRect(dom, el, `${id}/${part}`);
          boxes[`${id}/${part}${n === 0 ? "" : `#${n}`}`] = toMap(rect);
        });
    }
  }
  return boxes;
}

/** The atelier's overrides (day, quality, shown layers); always `{}` with no bridge. */
export function useBridgeOverrides(): Overrides {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => overrides,
  );
}

export const installedBridge = () => (globalThis as { __BATI__?: BatiBridge }).__BATI__;
export const bridgeDrew = (d: Drawn) => {
  drawn = d;
};
/** The map hears of every `advanceTime`: its clock is a shared value no render reads. */
export const onBridgeAdvance = (fn: () => void) => {
  ticks.add(fn);
  return () => {
    ticks.delete(fn);
  };
};
export const bridgeCamera = (c: BridgeCamera | null) => {
  cam = c;
};
export const bridgeClock = (fn: ((ms: number) => void) | null) => {
  advance = fn;
};
/** A new map: ready() pends again and the marks restart. */
export const bridgeArm = () => {
  const bridge = installedBridge();
  if (!bridge) return;
  bridge.marks.length = 0;
  // A ready() called before the map mounted holds the pending promise: keep it until it resolves.
  if (!settled) return;
  settled = false;
  ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
};
export const bridgeReady = () => {
  settled = true;
  resolveReady();
};

/** Called by the atelier page, before the map mounts; sets and returns globalThis.__BATI__ (the same bridge if already set). `search` is the URL query (?overlay=...). */
export function installBridge(search = ""): BatiBridge {
  const existing = installedBridge();
  if (existing) return existing;
  overrides = {};
  drawn = null;
  settled = false;
  ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  const bridge: BatiBridge = {
    ready: () => ready,
    state() {
      if (!drawn) throw new Error("the map has not drawn yet");
      return {
        scene: drawn.scene,
        wave: drawn.wave ?? null,
        quality: drawn.quality,
        area: drawn.area,
      };
    },
    boxes() {
      if (!drawn) throw new Error("the map has not drawn yet");
      return boxesOf(drawn.scene, drawn.wave);
    },
    advanceTime: async (ms) => {
      if (!advance) throw new Error("no map clock is mounted");
      advance(ms);
      for (const l of ticks) l();
      // shortcut: a microtask hop, not a frame: the existing clock test fakes requestAnimationFrame and awaits this call before advancing its timers; the atelier waits a frame itself when it screenshots.
      await Promise.resolve();
    },
    setDay: (day) => override({ day }),
    setQuality: (quality) => override({ quality }),
    show: (shown) => override({ shown }),
    marks: [],
    overlays: overlaysOf(search),
    camera: () => cam,
  };
  (globalThis as { __BATI__?: BatiBridge }).__BATI__ = bridge;
  return bridge;
}

/** Deletes globalThis.__BATI__, the map goes back to its own clock. */
export function uninstallBridge(): void {
  delete (globalThis as { __BATI__?: BatiBridge }).__BATI__;
  overrides = {};
  drawn = null;
  advance = null;
  cam = null;
}
