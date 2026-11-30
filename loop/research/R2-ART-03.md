# R2-ART-03 and R3-CA-04: salmon lair rock, circus-tent crimson

## Cause
- Dragon lair mythic: the painted rock sits in a salmon/orange hue band (mean saturation 0.36 over 251k pixels), the village stone is grey-beige.
- Tent legendary and mythic: red and cream stripes at 0.51 / 0.53 saturation inside the red band, against 0.35 for grand. Tiers 5-6 (rough to grand) are muted tan.
- `trophy-light` (npm run content) then adds 25 % saturation by day and pulls the cast only 40 % toward the family, so the lit copies are louder than the source.
- Night copies are baked: `relight.py` no longer reproduces the shipped night (max channel drift 190 on tent mythic), so it must not be rerun for this.

## Options
1. Repaint with a model: rejected (rule: pixel edits only, and a repaint changes the building's design).
2. Lower saturation of the whole sprite: dulls the gold trim, fires and the tent's cream, and flattens rank steps.
3. Lower saturation of the red/salmon hue band only, emissive fire and veins exempt, same edit on day and night (chosen).
4. Lower trophy-light's saturation gain globally: touches every building, out of scope.

## Choice
Option 3: hue -30 to 38 degrees (soft edges), pixel pulled 30 % toward its own grey at the same value, pixels with value > 0.8 and saturation > 0.5 (fire, lava veins) exempt. Banners stay clearly red (0.37 on the tent). Tent mythic stays above grand in saturation, so rank steps still read. Search backed the principle: keep backgrounds and environment low in saturation, spend saturation on accents, and harmonise by moving a hue band toward the shared ramp rather than a global filter.

## URLs
- https://www.gamedeveloper.com/design/where-colour-meets-design-colour-palettes-and-game-design
- https://gbstudiocentral.com/?p=3729
- https://gitlab.com/solarus-games/solarus-alttp-pack/-/issues/20
- https://discussions.unity.com/t/how-to-get-the-color-contrast-right-for-a-game-with-space-backgrounds/849414
