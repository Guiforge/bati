# R1-GLI-08 path stubs end abruptly in grass (T3 south crossroads, T12 smithy path)

Web: no source settles it; city-builder write-ups (e.g. https://www.gamedeveloper.com/design/road-networks-in-city-builders) say the same: a road should end at a building, a junction or the map edge, never in open ground.

Cause (T3): `endsOf` in src/engine/roads/network.ts emits an EndStone for each shown street cell whose next street cell lies off the island. At T3 the island stops at (12,16) and (18,10) while the layout streets run on to the exits (12,19) and (19,10), so the two main streets leave the village and stop at the lawn edge. Same data at T4: ends (12,16)->(12,17), (18,10)->(19,10). Not fixed at T12: there both are real exits, no end stones.
Open: the T12 smithy stub is a door footpath (road_earth, taper 0.55) to the nearest street cell; I could not reproduce a stub from the roads data.

Options: (a) drop the island-edge main-street cells below the level that reaches the exit (a traffic change, moves every road baked at T1-T9); (b) cap each end with a building/gate prop (new art); (c) leave, since the street continues at T12.
Choice: none shipped. Roads there are partly painted (ground-paint land-lNN.webp), so a visible fix needs repainting, not data.
