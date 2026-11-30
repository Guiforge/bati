# R1-COMP-08 windmill and tower outside the core, detached from roads (T3-T5)

Web: same advice as R1-GLI-08, a lone building needs a visible access path to the network.

Cause: the evidence "tower (1010,1000)" is the wizard_tower (5,-5), not the observatory (stands from T7 at (-6,4)). Both buildings have roads in the data at T4: windmill footpath door (-6,1) -> street (-7,1), reached by layout cells (-7..-4,1) and (-4,1..7); wizard_tower footpath to (5,-6) over the x=5 column, y=2..-6 (road:roads@5,-1..-6/south exist in generated/roads/level-04.ts). The render shows the windmill path ending about one cell short of its pad and the x=5 column not visible at all (g4/g12 ground png checked at T4 and T12).
Open: why the x=5 bands are not painted; the ground bake lays painted layers (land-lNN.webp) over the code road fills, so a road that the painting does not carry stays invisible whatever layout.json says.

Options: (a) add street cells and access entries (content only, like 0e1c587b8), but they would be invisible without a repaint; (b) repaint land-lNN around the two pads; (c) leave.
Choice: none shipped, blocked on the painting.
