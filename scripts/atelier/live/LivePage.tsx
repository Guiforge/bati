// The live audit window (G8L-31): the app's VillageMap, alive, in a phone-sized frame, with a panel of knobs.
// Served by `npm run atelier:live` at http://127.0.0.1:8731/live. Dev tool: plain DOM, its own CSS, no design system.
import "@/i18n";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { TamaguiProvider } from "tamagui";
import * as content from "@/components/village/engine/content";
import { installedBridge } from "@/components/village/engine/dev/bridge";
import type { OverlayName } from "@/components/village/engine/dev/overlays";
import { captionLengths } from "@/components/village/engine/runtime/captions";
import { pinchInto } from "@/components/village/engine/runtime/useCamera";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { trainingOf } from "@/components/village/training";
import { rawColors } from "@/constants/rawColors";
import { lifeEnd } from "@/src/engine/core/time";
import { budget } from "@/src/engine/scene/budget";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { BuildingId, LayerId, QualityLevel, SceneInput } from "@/src/engine/scene/types";
import { LOCALES } from "@/src/i18n/copy";
import { lightOf } from "@/src/village/light";
import config from "@/tamagui.config";
import { type FixtureState, ranksIn } from "@/tools/engine/ranks";
import { BAKED, CODE_ONLY, type Knob, knobs } from "./params";

// react-native-web answers "a screen reader is on" to everyone, and a reader takes the growth's moment away (the
// ritual would jump to its end): the window plays the phone with TalkBack off, as most heroes run it.
AccessibilityInfo.isScreenReaderEnabled = () => Promise.resolve(false);

// The reference phone in dp (1080 x 2400 at 420 dpi), as the atelier's captures.
const PHONE = { w: 1080 / 2.625, h: 2400 / 2.625 };
// shortcut: the tab's chrome is modelled, not measured: a 32 dp status bar, the drawer strip (56) and a 64 dp tab bar
// with 24 of gesture bar; measure them on a phone when the window must match one to the pixel.
const STATUS = 32;
const STRIP = 56;
const TABS = 88;
const MAP_H = PHONE.h - STRIP - TABS;
// VillageScene's band: the status bar's scrim above, the title block (TITLE_BLOCK 160 + 24) below.
const BAND = { top: STATUS + 48, bottom: 160 + 24 };
const QUALITIES: QualityLevel[] = ["rich", "standard", "lite"];
const SPEEDS = [1, 0.25];
const OVERLAYS: OverlayName[] = ["footprints", "ranks", "budget"];

type Ritual =
  | { kind: "rank"; id: BuildingId; from: number; to: number; phase: "arm" | "go" | "done" }
  | { kind: "level"; from: number; to: number };

function sceneInput(
  level: number,
  light: "day" | "night",
  quality: QualityLevel,
  ranks: Record<string, number>,
  drawn: Record<string, number>,
): SceneInput {
  return {
    village: {
      schemaVersion: 1,
      villageLevel: level,
      buildings: ranks as SceneInput["village"]["buildings"],
      crest: null,
      vocation: null,
      seed: 1,
      earned: [],
      residents: [],
    },
    drawn: drawn as SceneInput["drawn"],
    // G8L-81: each building's ceiling, so its coin shows a number, a star or nothing as png's does; no medals here
    training: { ...trainingOf(drawn as SceneInput["drawn"]), best: [] },
    growth: null,
    light: lightOf(light),
    band: light,
    season: null,
    event: null,
    biome: "default",
    layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
    mode: "map",
    quality,
    day: 1,
    partyGathering: false,
  };
}

/** The look stage of a building at a rank, as VillageScene's stageAt with no base. */
const stageAt = (id: BuildingId, rank: number) =>
  content.buildingOf(id).ladder.findLast((r) => r.from.rank <= rank && (r.from.base ?? 0) <= 0)
    ?.stage;

/** The last rank at or under `rank` where the look changes stage: the rank-up "Evolve" plays (VillageScene's claimable). */
const lastChange = (id: BuildingId, rank: number) => {
  for (let r = rank; r >= 2; r--) if (stageAt(id, r) !== stageAt(id, r - 1)) return r;
  return rank;
};

type Readout = {
  t: number;
  fps: number;
  zoom: number;
  hosts: number;
  animated: number;
  dom: number;
};

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: a dev page of knobs and toggles, each one a branch
export function LivePage() {
  const [level, setLevel] = useState(6);
  const [light, setLight] = useState<"day" | "night">("night");
  const [state, setState] = useState<FixtureState>("max");
  const [quality, setQuality] = useState<QualityLevel>("rich");
  const [reduced, setReduced] = useState(false);
  const [scrims, setScrims] = useState(true);
  const [overlays, setOverlays] = useState<OverlayName[]>([]);
  const [hidden, setHidden] = useState<LayerId[]>([]);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [appLife, setAppLife] = useState(false);
  const [ritual, setRitual] = useState<Ritual | null>(null);
  const [gen, setGen] = useState(0);
  const [tapped, setTapped] = useState("none");
  const [readout, setReadout] = useState<Readout | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [, setKnobTick] = useState(0);
  const [list] = useState(knobs);
  // a knob's first value, so "copy values" lists only what moved
  const [initial] = useState(() => new Map(list.map((k) => [k.name, k.get()])));
  const lifeUntil = useRef(Number.POSITIVE_INFINITY);
  const clock = useRef({ playing, speed, appLife });
  clock.current = { playing, speed, appLife };
  const fps = useRef(0);

  const ranks = ranksIn(content, ritual?.kind === "level" ? ritual.to : level, state);
  if (ritual?.kind === "rank") ranks[ritual.id] = ritual.to;
  const drawn =
    ritual?.kind === "rank" && ritual.phase !== "done"
      ? { ...ranks, [ritual.id]: ritual.from }
      : ranks;
  const shownLevel = ritual?.kind === "level" ? ritual.to : level;
  const input = sceneInput(shownLevel, light, quality, ranks, drawn);
  const request =
    ritual?.kind === "rank" && ritual.phase === "go"
      ? {
          type: "claimRequested" as const,
          ids: [ritual.id],
          via: "list" as const,
          stages:
            stageAt(ritual.id, ritual.from) !== stageAt(ritual.id, ritual.to) ? [ritual.id] : [],
        }
      : undefined;

  // for the headless check (and a curious console): the ritual's phase
  (globalThis as { __LIVE__?: unknown }).__LIVE__ = { ritual };
  // The claim is requested once the new map is ready, as a tap on "Evolve" is; ready() is the mounted map's.
  useEffect(() => {
    if (ritual?.kind !== "rank" || ritual.phase !== "arm") return;
    let live = true;
    installedBridge()
      ?.ready()
      .then(() => {
        if (live) setRitual({ ...ritual, phase: "go" });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ritual]);

  // The map under the bridge moves only when told: this loop is its clock, real time times the speed.
  useEffect(() => {
    let last = performance.now();
    let frames = 0;
    let since = last;
    let id = 0;
    const loop = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      frames++;
      if (now - since >= 1000) {
        fps.current = Math.round((frames * 1000) / (now - since));
        frames = 0;
        since = now;
      }
      const c = clock.current;
      const bridge = installedBridge();
      let ms = c.playing ? dt * c.speed : 0;
      if (c.appLife) ms = Math.max(0, Math.min(ms, lifeUntil.current - villageRuntime.t));
      if (ms > 0 && bridge) bridge.advanceTime(ms).catch(() => undefined); // no map mounted between two keys
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  // The readout, once a second: the engine's own budget model of the drawn scene, and the DOM under the camera.
  useEffect(() => {
    const id = setInterval(() => {
      const b = installedBridge();
      const cam = b?.camera();
      if (!b || !cam) return;
      try {
        const { scene, wave, quality: q } = b.state();
        const env = { density: 1, viewport: scene.bounds, zoomLevel: 1, zone: scene.bounds, light };
        const total = budget(scene, wave, q, env, content).total;
        const dom =
          document.querySelector('[data-testid="village-camera"]')?.querySelectorAll("*").length ??
          0;
        setReadout({
          t: Math.round(villageRuntime.t),
          fps: fps.current,
          zoom: cam.camera.get().zoom,
          hosts: total.hostViews,
          animated: total.animatedHosts,
          dom,
        });
      } catch {
        // between two maps: nothing drawn yet, the next second reads it
      }
    }, 1000);
    return () => clearInterval(id);
  }, [light]);

  // Arrow keys step the level, as the buttons do.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") goLevel((l) => Math.min(12, l + 1));
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") goLevel((l) => Math.max(1, l - 1));
      if (e.key === " ") setPlaying((p) => !p);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const goLevel = (f: (l: number) => number) => {
    setRitual(null);
    setLevel(f);
  };
  const remount = () => setGen((g) => g + 1);
  const touch = () => {
    lifeUntil.current = lifeEnd(
      villageRuntime.plan?.startMs ?? 0,
      villageRuntime.t,
      content.mapMeta.quality[quality].lifeAfterTouchMs,
    );
    setPlaying(true);
  };
  const step = () => {
    setPlaying(false);
    installedBridge()
      ?.advanceTime(1000 / 60)
      .catch(() => undefined);
  };
  const reframe = () => installedBridge()?.camera()?.doubleTap();
  // A wheel notch zooms as a pinch around the pointer, inside the app's limits, then settles as a pinch's end.
  const settle = useRef(0);
  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const cam = installedBridge()?.camera();
    if (!cam) return;
    const r = e.currentTarget.getBoundingClientRect();
    const k = Math.exp(-e.deltaY * 0.0015);
    const fx = e.clientX - r.left - r.width / 2;
    const fy = e.clientY - r.top - r.height / 2;
    cam.camera.modify((c) => pinchInto(c, k, fx, fy, cam.limits));
    clearTimeout(settle.current);
    settle.current = window.setTimeout(cam.release, 150);
  };

  const pending = useRef(0);
  const phone = useRef<HTMLDivElement>(null);
  const setKnob = (k: Knob, v: number) => {
    k.set(v);
    setKnobTick((n) => n + 1);
    // the map reads most of these when it mounts: remount once the slider rests
    clearTimeout(pending.current);
    pending.current = window.setTimeout(remount, 250);
  };
  const changed = list.filter((k) => k.get() !== initial.get(k.name));
  const copyValues = () => {
    const text = changed.map((k) => `${k.source}: ${initial.get(k.name)} -> ${k.get()}`).join("\n");
    navigator.clipboard.writeText(text || "(nothing changed)").then(
      () => setCopied(null),
      () => setCopied(text || "(nothing changed)"), // no clipboard (http, or refused): show it to select
    );
  };
  const resetKnobs = () => {
    for (const k of list) k.set(initial.get(k.name) ?? k.get());
    setKnobTick((n) => n + 1);
    remount();
  };

  const capture = async () => {
    // the map is DOM, not a canvas: the browser hands this tab to the page once asked, a frame is cropped to the phone
    const box = phone.current?.getBoundingClientRect();
    if (!box) return;
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: "browser" },
      preferCurrentTab: true,
    } as DisplayMediaStreamOptions);
    try {
      const video = document.createElement("video");
      video.srcObject = stream;
      await video.play();
      const s = video.videoWidth / innerWidth;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(box.width * s);
      canvas.height = Math.round(box.height * s);
      canvas
        .getContext("2d")
        ?.drawImage(
          video,
          box.left * s,
          box.top * s,
          box.width * s,
          box.height * s,
          0,
          0,
          canvas.width,
          canvas.height,
        );
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `village-l${shownLevel}-${light}-${quality}.png`;
      a.click();
    } finally {
      for (const t of stream.getTracks()) t.stop();
    }
  };

  // Overlays are read by the map from the bridge when it mounts.
  const bridge = installedBridge();
  if (bridge && bridge.overlays.join() !== overlays.join()) bridge.overlays = overlays;
  // A new village opens on its own opening frame: the remembered camera (villageRuntime) is the old map's.
  // A knob's remount keeps it, so a zoomed-in look can be compared.
  const scene = [shownLevel, light, state, quality].join("|");
  const opened = useRef(scene);
  if (opened.current !== scene) {
    opened.current = scene;
    villageRuntime.camera = undefined;
  }
  const key = [
    shownLevel,
    light,
    state,
    quality,
    reduced,
    overlays.join(),
    gen,
    ritual?.kind ?? "",
  ].join("|");
  const lang =
    (LOCALES as Record<string, (typeof LOCALES)["en"]>)[navigator.language.slice(0, 2)] ??
    LOCALES.en;
  const standing = Object.keys(ranks).sort() as BuildingId[];
  const groups = [...new Set(list.map((k) => k.group))];
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <TamaguiProvider config={config} defaultTheme="dark">
        <style>{CSS}</style>
        <div className="live">
          <div className="phone" ref={phone} style={{ width: PHONE.w, height: PHONE.h }}>
            <div className="map" style={{ height: MAP_H }} onWheel={onWheel}>
              <View style={{ width: PHONE.w, height: MAP_H }}>
                <VillageMap
                  key={key}
                  input={input}
                  shown={LAYERS.filter((l) => !hidden.includes(l))}
                  life={{
                    focused: true,
                    reducedMotion: reduced,
                    fige: false,
                    e2e: false,
                    paused: false,
                  }}
                  band={BAND}
                  moment
                  ritual
                  levelChange={
                    ritual?.kind === "level" ? { from: ritual.from, to: ritual.to } : null
                  }
                  onLevelSeen={() => undefined}
                  claimable={ritual?.kind === "rank" ? [ritual.id] : []}
                  growth={{
                    request,
                    onClaim: () =>
                      setRitual((r) => (r?.kind === "rank" ? { ...r, phase: "done" } : r)),
                    ctx: {
                      hapticsEnabled: false,
                      soundEnabled: false,
                      fontScale: 1,
                      captions: captionLengths(lang.village.iso.legende),
                    },
                  }}
                  onTap={(target) =>
                    setTapped(target ? `${target.kind} ${target.ownerId}` : "none")
                  }
                />
              </View>
              {scrims ? (
                <>
                  <div
                    className="scrim"
                    style={{
                      top: 0,
                      height: BAND.top,
                      background: `linear-gradient(${rawColors.bgOverlaySoft}, transparent)`,
                    }}
                  />
                  <div
                    className="scrim"
                    style={{
                      bottom: 0,
                      height: BAND.bottom,
                      background: `linear-gradient(transparent, ${rawColors.bgOverlay} 80%, ${rawColors.bgDark})`,
                    }}
                  />
                </>
              ) : null}
            </div>
            <div className="chrome" style={{ height: STRIP }}>
              drawer strip
            </div>
            <div className="chrome" style={{ height: TABS }}>
              tab bar
            </div>
          </div>

          <div className="panel">
            <section>
              <h2>Village</h2>
              <div className="row">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                  <button
                    type="button"
                    key={n}
                    className={n === shownLevel ? "on" : ""}
                    onClick={() => goLevel(() => n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="row">
                {(["day", "night"] as const).map((l) => (
                  <button
                    type="button"
                    key={l}
                    className={l === light ? "on" : ""}
                    onClick={() => setLight(l)}
                  >
                    {l}
                  </button>
                ))}
                <span className="sep" />
                {(["max", "player"] as const).map((s) => (
                  <button
                    type="button"
                    key={s}
                    className={s === state ? "on" : ""}
                    onClick={() => setState(s)}
                  >
                    ranks {s}
                  </button>
                ))}
                <span className="sep" />
                {QUALITIES.map((q) => (
                  <button
                    type="button"
                    key={q}
                    className={q === quality ? "on" : ""}
                    onClick={() => setQuality(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2>Camera and overlays</h2>
              <div className="row">
                <button type="button" onClick={reframe}>
                  back to opening
                </button>
                <button
                  type="button"
                  className={scrims ? "on" : ""}
                  onClick={() => setScrims(!scrims)}
                >
                  app scrims
                </button>
                {OVERLAYS.map((o) => (
                  <button
                    type="button"
                    key={o}
                    className={overlays.includes(o) ? "on" : ""}
                    onClick={() => setOverlays(toggle(overlays, o))}
                  >
                    {o === "footprints" ? "tap targets (footprints)" : `${o}`}
                  </button>
                ))}
              </div>
              <p className="hint">
                Drag to pan, wheel to zoom, double click to reframe, click to pick. Last pick:{" "}
                {tapped}
              </p>
            </section>

            <section>
              <h2>Time</h2>
              <div className="row">
                <button
                  type="button"
                  className={playing ? "on" : ""}
                  onClick={() => setPlaying(!playing)}
                >
                  {playing ? "pause" : "play"}
                </button>
                {SPEEDS.map((s) => (
                  <button
                    type="button"
                    key={s}
                    className={s === speed ? "on" : ""}
                    onClick={() => setSpeed(s)}
                  >
                    {s}x
                  </button>
                ))}
                <button type="button" onClick={step}>
                  step 1 frame
                </button>
                <span className="sep" />
                <button
                  type="button"
                  className={appLife ? "on" : ""}
                  onClick={() => setAppLife(!appLife)}
                >
                  app life (stops after a touch's life)
                </button>
                <button type="button" onClick={touch}>
                  touch
                </button>
                <button
                  type="button"
                  className={reduced ? "on" : ""}
                  onClick={() => setReduced(!reduced)}
                >
                  reduced motion
                </button>
              </div>
            </section>

            <section>
              <h2>Layers</h2>
              <div className="row">
                {LAYERS.map((l) => (
                  <button
                    type="button"
                    key={l}
                    className={hidden.includes(l) ? "" : "on"}
                    onClick={() => setHidden(toggle(hidden, l))}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2>Ritual</h2>
              <RankRitual
                standing={standing}
                ranks={ranksIn(content, level, state)}
                onPlay={(id, from, to) => {
                  setRitual({ kind: "rank", id, from, to, phase: "arm" });
                  remount();
                }}
              />
              <div className="row">
                <button
                  type="button"
                  disabled={level >= 12}
                  onClick={() => {
                    setRitual({ kind: "level", from: level, to: level + 1 });
                    remount();
                  }}
                >
                  play level {level} to {Math.min(12, level + 1)}
                </button>
                <button type="button" disabled={!ritual} onClick={() => setRitual(null)}>
                  end ritual
                </button>
              </div>
            </section>

            <section>
              <h2>Readout</h2>
              <p className="mono">
                level {shownLevel}, {light}, {quality}, clock {readout?.t ?? "-"} ms, zoom{" "}
                {readout?.zoom.toFixed(3) ?? "-"}
                <br />
                hosts {readout?.hosts ?? "-"} (animated {readout?.animated ?? "-"}, engine budget
                model), DOM nodes {readout?.dom ?? "-"}, {readout?.fps ?? "-"} fps
              </p>
              <button type="button" onClick={() => capture().catch((e) => alert(`capture: ${e}`))}>
                capture PNG
              </button>
            </section>

            <section>
              <h2>Live parameters</h2>
              <div className="row">
                <button type="button" onClick={copyValues}>
                  copy values ({changed.length})
                </button>
                <button type="button" onClick={resetKnobs}>
                  reset all
                </button>
              </div>
              {copied !== null ? <textarea readOnly className="copied" value={copied} /> : null}
              {groups.map((g) => (
                <div key={g}>
                  <h3>{g}</h3>
                  {list
                    .filter((k) => k.group === g)
                    .map((k) => (
                      <label
                        key={k.name}
                        className={`knob ${k.get() !== initial.get(k.name) ? "moved" : ""}`}
                      >
                        <span>
                          {k.name} <b>{k.get()}</b>
                        </span>
                        <input
                          type="range"
                          min={k.min}
                          max={k.max}
                          step={k.step}
                          value={k.get()}
                          onChange={(e) => setKnob(k, Number(e.target.value))}
                        />
                        <small>{k.source}</small>
                      </label>
                    ))}
                </div>
              ))}
              <h3>Baked, needs a rebuild</h3>
              <ul>
                {BAKED.map((b) => (
                  <li key={b.name}>
                    {b.name}: <small>{b.source}</small> <code>{b.command}</code>
                  </li>
                ))}
              </ul>
              <h3>Code constants (plain numbers, no knob)</h3>
              <ul>
                {CODE_ONLY.map((b) => (
                  <li key={b.name}>
                    {b.name}: <small>{b.source}</small>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </TamaguiProvider>
    </GestureHandlerRootView>
  );
}

function RankRitual({
  standing,
  ranks,
  onPlay,
}: {
  standing: BuildingId[];
  ranks: Record<string, number>;
  onPlay: (id: BuildingId, from: number, to: number) => void;
}) {
  const [id, setId] = useState<BuildingId | "">("");
  const pick = id && standing.includes(id) ? id : (standing[0] ?? "");
  const to = pick ? lastChange(pick, ranks[pick] ?? 1) : 1;
  return (
    <div className="row">
      <select value={pick} onChange={(e) => setId(e.target.value as BuildingId)}>
        {standing.map((b) => (
          <option key={b} value={b}>
            {b} (rank {ranks[b]}, {stageAt(b, ranks[b] ?? 1)})
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={!pick || to < 2}
        onClick={() => pick && onPlay(pick, to - 1, to)}
      >
        evolve rank {to - 1} to {to} (
        {pick ? `${stageAt(pick, to - 1)} to ${stageAt(pick, to)}` : ""})
      </button>
    </div>
  );
}

const CSS = `
body { background: #111; color: #ddd; font: 13px system-ui, sans-serif; overflow: auto !important; }
.live { display: flex; gap: 20px; padding: 16px; align-items: flex-start; }
.phone { flex: none; border: 10px solid #222; border-radius: 28px; overflow: hidden; background: #000; box-sizing: content-box; }
.map { position: relative; overflow: hidden; }
.scrim { position: absolute; left: 0; right: 0; pointer-events: none; }
.chrome { display: flex; align-items: center; justify-content: center; color: #555; background: #0c0d11; border-top: 1px solid #222; }
.panel { flex: 1; min-width: 360px; max-width: 760px; max-height: calc(100vh - 32px); overflow: auto; }
section { border-bottom: 1px solid #333; padding: 8px 0; }
h2 { font-size: 14px; margin: 4px 0; color: #fff; }
h3 { font-size: 12px; margin: 10px 0 4px; color: #aaa; text-transform: uppercase; }
.row { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; align-items: center; }
.sep { width: 12px; }
button, select { background: #222; color: #ddd; border: 1px solid #444; border-radius: 4px; padding: 4px 8px; font: inherit; cursor: pointer; }
button.on { background: #3a5a8a; border-color: #6a8aba; color: #fff; }
button:disabled { opacity: 0.4; cursor: default; }
.hint, small { color: #888; }
.mono { font-family: ui-monospace, monospace; }
.knob { display: grid; grid-template-columns: 1fr; margin: 6px 0; }
.knob input { width: 100%; }
.knob.moved b { color: #f0c060; }
.copied { width: 100%; height: 120px; background: #000; color: #ddd; }
code { color: #9c9; }
`;
