# G8L-12: realistic-player fixture (`--state player`)

`png` and `check map` take `--state max|player`. `max` is the default and today's behaviour, so no baseline moves. Code: `ranksAt` in `tools/engine/scene-cmd.ts`.

## Assumption
Every building standing at level N gets the rank the level allows (N, clamped by `buildingCeiling`) minus one; the buildings of the two latest unlock levels (`layout.steps`) get minus two; never under 1. A tier 3 upgrade follows the game rule (prerequisite rank minus 2, at most `T3_MAX_LEVEL`), floored at 1 so its plot still draws. The standing set, crest, vocation and bases are unchanged.
Not modelled: buildings appearing when trained rather than at their step, bases (category 3 legendary and mythic), earned objects. `check map --state player --update` is refused: look.json holds the max references. The wave plan (`appWave`) still plans on max ranks.

## Renders (day, --view app --ui scrims), player vs max
- L1: identical, every building is at rank 1.
- L3: the two newest unlock levels sit one rung lower, a few buildings read rough instead of solid (0.5 % of pixels).
- L6: the watchtower, wall and barn group are rough or solid where max shows grand, and the dragon-like tall silhouette in the centre is absent (0.8 %).
- L9: the newest deeds and legendary buildings (lair, arena, high road) are smaller or lower in stage, the rest one step down.
- L12: max shows mythic and legendary art everywhere (tornado forge, arena, glowing fountain); player shows solid and grand buildings and a plainer centre (2 %, the largest gap).
