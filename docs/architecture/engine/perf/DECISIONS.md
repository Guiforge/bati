# Perf plan: decisions taken while the owner was away (2026-11-29)

The owner delegated the open calls of [`PLAN.md`](PLAN.md) to a fresh reviewer agent (Fable),
which read the plan, the M8 dumps, SPEC and the G8 hand-off and answered each with a confidence.
The owner can overturn any of them; each says what to undo.

| # | Decision | Confidence | Undo |
| --- | --- | --- | --- |
| 1 | Life after touch back to the spec: 15 / 60 / 30 s (lite / rich / standard). The 180 s came from G8L-19 round 2 (`g8-look/tracks/g8l-19/report.md`, "so the village does not freeze 30 s after a touch"), an agent's proposal never ratified (`g8-look/README.md` section 7 still lists it as open). Only `quality.json` changes; the `cli-life` pin goes back to 4 waves. SPEC's "one cheap loop while focused" (SPEC, open question) stays the owner's taste call | medium-high, 75 % | `lifeAfterTouchMs` in `content/village/map/quality.json` |
| 2 | World tiles at half resolution: the outer ring (rows 0 and 3) day and night, and all twelve night tiles, now. The six inner day tiles only after an `engine png` capture at the opening camera and phone density, judged by a fresh reviewer; if they look soft against the island, bake them at 0.7 instead. Re-bake from the masters and keep the masters | medium, 65 % | re-bake from the masters |
| 3 | Map delta re-stated: "`ready` minus `mount`, `mount` taken before the first compose; covers the compose, first render and commit, and the first-frame decodes; not comparable with M5's +846 ms". Target ≤ 1 080 ms (1 580 start-to-ready less the 500 ms before `mount`), reported with its parts: mount to compose ≤ 150, compose to first commit ≤ 150, first commit to ready ≤ 780. "≤ +150 ms" is retired | high on wording (85 %), medium on the number (60 %) | SPEC Targets |
| 4 | One bundled session B, with one commit per item so a failed B bisects by revert. Hardware bitmaps (1.1) stay out of the first B install | high, 85 % | none |
| 5 | Phone not connected: code now 0.4, 0.5, 2.1, 1.2 (per 2), 1.6, 1.4, 2.5 and the reach function (per 6). Wait for the phone: 1.1, 1.5, 1.7, 2.2, phase 3 wiring, phase 4. When the phone is back, one sitting: install A (today's code plus `perf.sh`, the level mark, the Glide log keep rule), run the probes; install B (phases 1 and 2 without 1.1), take the verdict; a third build only if 0.1 found a switch. Do not re-pin `decodedMb` or budget suites per item: list them for the securing pass | medium-high, 75 % | none |
| 6 | Item 1.3 rewritten. `scene.bounds` is `groundArea()` in normal mode (`src/engine/scene/compose.ts:207`, `:269`), so the bounds worry is settled; but at the opening zoom the island clamp lets a pan reach rows 0 and 3 within a few dp, and the opening zoom shares its rest level with the pinched-out floor. So: a pure reach function from `cameraLimits`, tested over levels 1 to 12 and two viewports, used to keep the outer tiles out of `ready` (2.5). They stay mounted; unmounting is wired only if the model is still over 95 MiB after 1.2 and 1.4 | medium-high, 70 % | none |
| 7 | Inner world tiles, judged on resampled crops at the phone's pixel scale (`engine png` draws world tiles at file size, so it cannot show this): day 0.7 (ink outlines stay continuous, finest grass strokes lose a little; 0.5 turns the ink grey and smears the grass), night 0.5 (under the veil only pale highlights get woolly; 0.7 is the 90 % safe value). One on-device look at the island seam by day before shipping | day 75 %, night 65 % | `zoom.worldDecode` in `content/village/map/layout.json` |

Plan corrections the reviewer raised, folded into `PLAN.md`:

- 1.3's premise ("only 6 of 12 tiles can reach the screen") is false or within a few dp, depending on the screen.
- "Far backdrop" does not hold for the six inner day tiles: at the opening zoom they are about 1:1 on the phone.
- Session A's max-zoom probe on today's build cannot decide phase 3 (today is over budget everywhere); max zoom is read on the B install instead.
