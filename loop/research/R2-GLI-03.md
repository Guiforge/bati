# R2-GLI-03 research: pale fringes on night pad rims

Root cause: tools/engine/trophy-light.ts:274-310 (rimShare/moonRim, MOON_RIM strength 0.95, width 1/60). It adds isoNuitLune to every
opaque pixel whose upper-left neighbour (dir [-0.45,-0.9], reach px) is transparent, so the painted pad outline, ragged because
it is painted, gets a light rim. It is straight alpha, so the rim colour is in the RGB of edge pixels. tools/engine/plate-light.ts
(PLATE.fade 5 dp, edgeFade/lightPlate :86-152) then only lowers ALPHA on plate pixels and never darkens or re-grades RGB, so the
rim-lit pixels survive at partial alpha: pale, snow-like specks over the dark night ground. Fountain, well and plaza pads are not
plate buildings with this fade tuned (and not in PLINTH.ids), so they keep the raw rim.

Round 1: not the cause. PLINTH.ids (plinth.ts:36) = quarry, archery_range, castle_wall, tent, dragon_lair, barn: no fountain,
well or plaza. The rim dates from f0be40279 (G8L-51/79). Not verified by pixel diff against round-0 renders.

Fix options:
1. Skip the rim on pad/ground-level pixels: in moonRim, scale add[] by (1 - groundness) using the same groundLine test as plate-light (small).
2. Make the rim alpha-aware: add only where alpha>=250 and fade add over the outer 2-3 px, so edge pixels get no rim (small).
3. In lightPlate, after the alpha fade, darken RGB of faded pixels toward the ground's night tone, proportional to (1 - keep) (medium, repeated per art).
Recommended: option 1 (the rim is meant for roofs and walls, not pads).

Web background (halos at cut-outs): light halos come from a rim or matte colour left in edge RGB or a wrong blend; dark ones from black
transparent RGB; fix by bleeding or premultiplying. Here the light is added deliberately, not filtering.
Sources:
- https://www.adriancourreges.com/blog/2017/05/09/beware-of-transparent-pixels
- https://www.realtimerendering.com/blog/?p=4075
- https://www.shawnhargreaves.com/blog/texture-filtering-alpha-cutouts.html
