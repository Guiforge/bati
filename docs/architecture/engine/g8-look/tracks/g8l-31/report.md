# G8L-31: the live audit window

A browser page where the village runs live, at real phone size, with a panel of knobs. It mounts the app's own
`VillageMap` (react-native-web, the atelier's stubs), under the atelier bridge. There is no second renderer.

## Start it

```bash
cd <worktree>
ENGINE_CACHE=.cache/engine npm run atelier:live
```

Wait for `Waiting on http://localhost:8731`, then open **http://127.0.0.1:8731/live**. The server is bound to 127.0.0.1
only, on port 8731 (`ATELIER_LIVE_PORT` changes it). Ctrl+C stops it. The first load bundles in about 10 s. This is
Metro's dev server, so a code or content edit reloads the page by itself. Without `ENGINE_CACHE`, the Metro cache goes
to `node_modules/.cache/metro-tmp`, which is shared between worktrees.

What sits where:

- `scripts/atelier/live.sh`: the command.
- `scripts/atelier/web/live.tsx`: the route, next to the atelier's capture page `/`.
- `scripts/atelier/live/LivePage.tsx` and `params.ts`: the page and its knobs.

The app's router root is `app/`, so none of this is in the app bundle. knip passes, and so do `engine validate` and
`engine agree` (5 levels, max delta 0.033 px).

## The controls

- **Village.** Levels 1 to 12 (buttons, arrow keys). Day or night. Ranks `max` or `player`; `player` is the png
  tool's `--state player`, from `tools/engine/ranks.ts`, which the CLI now uses too. Quality rich, standard or lite.
  Changing any of these opens the village on its own opening frame.
- **Camera.**
  - Pan by dragging (RNGH on the mouse).
  - Zoom with the wheel. It zooms like a pinch around the pointer, within the app's limits, then settles like the
    end of a pinch.
  - A double click reframes, and so does the "back to opening" button.
  - A click picks, and the last pick shows in the panel.
  - "App scrims" draws VillageScene's two gradients from `rawColors`. "Tap targets" is the engine's `footprints`
    overlay; `ranks` and `budget` overlays are also there.
- **Time.**
  - Play and pause (also the space bar), 1x or 0.25x, and step one frame (1/60 s).
  - "App life" stops the clock after a touch's life, as on the phone, and "touch" wakes it for
    `lifeAfterTouchMs`.
  - Reduced motion on or off.
- **Layers.** The eight `LAYERS` (world, ground, paintedForest, ambiance, objects, air, cloudShadows, overlay),
  through the map's own `shown` prop.
- **Ritual.**
  - Pick a standing building, then "evolve" plays its last stage change (rank r-1 to r): scaffold, dust, reveal,
    with the camera close in. The request is sent once the map is ready, as "Evolve" sends it.
  - "Play level N to N+1" plays the level ritual (pieces one by one, camera shots).
  - Press either button again to replay. "End ritual" goes back to the plain village.
- **Readout.** Every second: level, light, quality, clock, zoom, and hosts and animated hosts (the engine's budget
  model for the drawn scene). It also shows the DOM nodes under the camera and frames per second.
- **Capture PNG.** The browser asks to share this tab, then one frame is cropped to the phone and downloaded.
- **Copy values.** Copies `source: old -> new` for every moved knob. If the clipboard refuses, the text shows in a
  box you can select. "Reset all" puts every knob back.

## Live parameters (knobs)

Each knob writes, in place, into the object the map reads, and the map remounts 250 ms after the slider rests. A
knob's remount keeps the camera, so press "back to opening" to see the opening margin. A reload undoes every knob.
The app's files stay the one source: write a value you like back by hand.

| Knob | Source |
|---|---|
| Workers' scale (every `rig.*`, same ratio) | `content/village/effects/presets.json` `rig.*.scale` |
| Window breathing: rest, depth, period | `src/engine/effects/motion.ts` `LIGHT_RHYTHMS.window` |
| Fire flicker: rest, depth, period | `motion.ts` `LIGHT_RHYTHMS.fire` |
| Window glow size and blur | `motion.ts` `LIGHT_LOOKS.window` |
| Firelight on the ground: radius (blur), spread, flatness | `motion.ts` `LIGHT_LOOKS.pool` |
| Fire glow blur, blaze radius | `motion.ts` `LIGHT_LOOKS.fire`, `.blaze` |
| Torch, post torch, brazier, small brazier size | `presets.json` `torch`, `torch.post`, `brazier`, `brazier.small` |
| Chimney and forge smoke size, smoke count | `presets.json` `smoke.chimney`, `smoke.forge` |
| Smoke loop (speed), rise, drift, day and night density | `motion.ts` `PARTICLE_LOOKS.smoke` |
| Sparks loop and rise | `motion.ts` `PARTICLE_LOOKS.sparks` |
| Night vignette (the night veil), day veil, day vignette | `constants/rawColors.ts` `isoNuitVignette`, `isoJourVoile`, `isoJourVignette` (alpha) |
| Day wash opacity | `content/village/map/ambiances.json` `day.washOpacity` |
| Bird shadow opacity | `src/engine/scene/art.ts` `BIRD_SHADOW.alpha` |
| Opening margin (the opening zoom), zoom min and max steps | `content/village/map/layout.json` `zoom.frameMargin`, `zoom.steps` |
| Life after a touch, per quality | `content/village/map/quality.json` `lifeAfterTouchMs` |

One engine change, with the output unchanged: `lightAlpha` read its window and fire rhythms as literals, so they
moved into `LIGHT_RHYTHMS`, summed in the same order, which gives the same floats.

**Baked, needs a rebuild.** These are listed in the panel with their command, `ENGINE_CACHE=.cache/engine npm run
content`:

- yards, and the ground paint and raster (`generate-skirts.ts`, `ground-paint.json`);
- the trophy cast light and the pool warmth per building (`CAST_LIGHT`, `POOL_LIGHT`);
- the night grade of the ground and sprites (`ground-night.ts`);
- decor recede and the decor window glow (`decor-recede.ts`);
- the standing figures' sheet scale (`isoSpec.json`).

The page reloads by itself after the rebuild.

**Code constants, no knob.** These are plain numbers, not fields of an object, so they need a code change to become
knobs:

- `NIGHT_FIGURE_BRIGHTNESS`;
- cloud shadow opacity 0.13;
- `RIG_K` and `RIG_LOOPS`;
- `FLAME_FRAME_MS` and `FLAME_LIFT`;
- the 5 s cycle;
- pan glide and shake.

## What changed outside the page

- `components/village/engine/dev/bridge.ts` and `VillageMap.tsx`: the bridge's `camera()`, set only when a bridge is
  installed, as `bridgeDrew` is.
- `app.config.js`: under `ATELIER_WEB`, `typedRoutes` is off. Otherwise the dev server rewrites
  `.expo/types/router.d.ts` with the atelier's routes, and local `tsc` fails on every app `router.push`.
  `live.sh` also sets `EXPO_NO_TYPESCRIPT_SETUP=1`; without it, `expo start` rewrote `tsconfig.json`.
- `scripts/atelier/webSetup.ts`: the setup both atelier pages share, moved out of `index.tsx` unchanged.
- `biome.json`: `noReactNativeRawText` is off for `scripts/atelier/live/**` only. That page is plain DOM, where text
  in a `<button>` is HTML. It is a new override, not a looser level for existing code; the lead should confirm it.

## What does not work, or differs from the phone

- **RN-web says a screen reader is always on.** That takes the growth's moment away, so the page answers "off" for
  itself only. The capture page `/` is untouched.
- **Slow motion and step move only the village clock.** The rituals, camera glides and the opening fade run on
  Reanimated timings in real time.
- **No pinch.** A mouse has no second finger, so the wheel stands in for it.
- **Capture asks for permission.** The map is DOM, not a canvas. A browser without `getDisplayMedia` cannot capture;
  `atelier.js render` remains for fixed captures.
- **The tab's chrome is modelled, not measured.** The model is a 32 dp status bar, the 56 dp strip and an 88 dp tab
  bar. The scrim heights follow from it: status + 48 at the top, TITLE_BLOCK + 24 at the bottom.
- **Frames per second are the browser's, never the phone's.** The headless runs read 32 to 60 fps, then 5 to 15 fps
  under a load average of 33 on this machine.
- **No sound.** `soundEnabled` is false, and so are haptics.

## Checked

Playwright, headless. Results:

- Levels 1, 6 and 12 by day and by night: no page error, no console error.
- Opening zoom: 1.342 at level 1, 0.754 at level 6, 0.667 at level 12.
- Wheel: 0.667 to 1.215, and back to the opening.
- Pause holds the clock still.
- Level ritual 6 to 7: zoom 1.48, then 1.81, then back to 0.695.
- Rank ritual, campfire 4 to 5: scaffold seen, zoom 2.56, then back.
- Knobs: night vignette, rig scale, window glow and opening margin each change the drawn frame. "Copy values" fell
  back to the text box, because headless has no clipboard.

Screenshots of the whole window: `live-level01-day.png`, `live-level12-night.png`,
`live-ritual-level-6-to-7.png`, `live-ritual-rank.png`.

Not checked: a real (headed) browser by a person, the capture button (headless has no screen share), the "app life"
stop, the reduced motion switch, and qualities lite and standard (never clicked).
