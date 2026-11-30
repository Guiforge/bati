# R2-COMP-02 research (colosseum spike and arch)

Root cause: the spike is PAINTED, not an effect. content/village/buildings/champion_arena/mythic.jour.webp (and .nuit) has an orange needle beam from the barrel at the arena centre, about 330 px tall and 5 px wide in the 896x1152 sprite (x~445, y 235-800). The broken arch (left, y 130-480) is painted too. Nothing in code draws it: building.json `effects` are only torch.post (g8l25_torch) and brazier.small (g8l25_brazier), both the painted fx.flame sheet (presets.json:231,240), which reads as a normal flame on the barrel. The overlay light column (src/engine/scene/overlay.ts:342 COLUMN, Overlay.tsx:378) is a 3-layer tapered shaft, rank-limited to 3 buildings, and not what is visible here. Not a "brazier sprite stretched" as BUGS.json guessed.

Fix options:
1. Repaint the mythic sprite (day and night) without the beam: let the flame on the barrel carry it (the engine flame already sits on the barrel). Arch stays as-is or is trimmed in the same repaint. Cost: an art pass (iso-artist, FLUX).
2. Cheap mask: paint over the beam pixels (x 440-452, y 235-480 above the barrel rim) with the transparent alpha of the sprite in both variants. A 5 px column is easy to erase cleanly; keeps the owner's flames, which are engine-drawn and untouched.

Recommended: option 2 (S effort, deterministic), then check the barrel flame still anchors at hand:g8l25_brazier. Arch: report only, it is in the painting (a ruin silhouette; reads as a pylon because it is detached from the ring above the roofline).

Sources (general guidance, no source treats thin beams directly):
- https://www.vfxapprentice.com/blog/how-to-draw-stylized-fire-flames (thick base thinning to peaks, bold outer silhouette)
- https://particlefx.studio/guides/fire-spritesheet (flame sheets for 2D)
- https://particlefx.studio/pixel-art/fireball (hot core, color structure)
