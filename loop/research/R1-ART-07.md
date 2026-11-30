# R1-ART-07 research: roof beacon flames read oversized and unlit

Web (2 queries): little direct guidance. Readable small flames keep a vivid yellow-orange-red core against a dark ground
(https://pixie.haus/pixelart/652172/glowing-ornate-torch-warm-light-asset), and a torch needs its own light
pool on what is around it (https://tips.clip-studio.com/en-us/articles/11478).

## Cause
The pole-top torches (tower tops, tiers 11-12) are not `torch.post` effects: they are the decor prop `fanal_1` (G8L-65
roof beacon), painted flame included, placed `onTop` of five hosts at PROP_SCALE 3.4 (the pennant's size, so a flame
as tall as the tower's dome finial). It declares no emitter (night-light.ts lampEmitters knows only lanterne_*), so
nothing is lit round it but the painting's own halo.

## Options
1. Smaller scale (flame proportional to the pole and the tower).
2. A small emitter at the flame, so the ground and the tower round it take light.
3. Repaint: refused, light is an effect, never paint.

## Choice
1 and 2: `fanal_1` 3.4 -> 2.6 in src/engine/scene/decor.ts, and `BEACON` (r 34, p 0.5, at the flame) in
night-light.ts lampEmitters. The painted flame is kept as is.
