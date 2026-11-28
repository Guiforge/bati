# G8L-05b, lit windows under point discs: report (2026-11-25)

Branch `g8l/05b-night-windows`, from `feat/village-engine` at `8264cd0ac`.
**Spent: 1.461 $** of Klein (`flux-3-image-klein`), 53 sprites x 3 candidates, all through `iso_loop.reserve` / `settle`, probe `g8l_05b`. No FLUX 3 call. No guard alert: V1 reads 131.80 $ by balance, `alert_ack` 13, next stop at 140.

## What changed

**Every building stage (102): a warm rim from its ground pool, by script.**
- `scripts/bld/relight.py` `bord()`: the day colours times `LUEUR`, added to the night with a Gaussian falloff centred `RIM_UP` (0.10 of the width) above the stage anchor, where G8L-06's skirt pool stands. Reach 0.24 of the width across and 0.16 up, peak 0.45.
- The lower walls read lit from the ground, so the trophy and its pool belong together. This is the only light the no-window buildings get: well, fountain (the water arch), arena, campfire, castle wall, high road, dragon lair, archery range, quarry above rough, and the druid grove's stones. No windows were invented for them.
- No torch had to be relit by hand: the ones painted lit by day (arena, castle wall, well lantern, watchtower brazier) were already kept by 05a's emissive key. The painted but unlit ones (the rough tent's fire ring) stay unlit, since lighting them would add flames.
- Decor is untouched. The lanterns are byte-identical to HEAD.

**42 stages: lit windows and doorways from Klein, pasted only under discs.**
- `hand.json` gains points `pane_<stage>_<n>`, `doorway_<stage>_<n>` and `opening_<stage>_<n>`. Their disc radii are 0.030, 0.045 and 0.10 of the sprite width (`relight.DISC`), feathered. `opening` covers a lit shed or tent front.
- The paste mask is these discs alone, never a colour difference. Alpha is asserted byte-identical to the day sprite on every write. All 102 nights match their day alpha and their HEAD alpha.
- `relight.ecrire` keeps the shipped night under a stage's discs on a rerun (`comme_avant`), so `integrate.py` and `relight.py` no longer grade the panes away. A re-integration of a new painting (`comme_avant=False`) drops them on purpose. `integrate.py` itself did not need a change.
- Provenance: the night sentence is now the 05b one (`relight.RELIT`). The 42 Klein stages append `relight.KLEIN` with the candidate and attempt. The folder files and the `scripts/provenance.json` mirror are kept in step, as 05a did.

**Prompt** (`paint.py`): image 1 is the shipped night (05a relight plus the rim) on black, image 2 the day on black.
> ... Only the glass of each window and the dark inside of each open doorway change: a steady lamp behind the glass, warm amber, fills each pane, brightest at its centre, with the dark wooden frame and mullions kept. A soft warm glow falls from each opening onto the wall right around it, about one thirtieth of the image wide. Closed wooden doors keep their wood. No flames, no new objects. Black background.

**How points were placed.** `paste.py review` proposes blobs where a candidate got warmer and brighter. I picked a candidate per sprite by eye and kept or dropped each proposal, or placed it by hand (`kind@x/y`). Then `paste.py zoom` showed day and night at 200 % so I could check every point against an opening the day painting really has. The record is `picks.txt`.

**Order followed**:
1. Level 1 (2 Klein sprites, 0.054 $), then rendered and looked at.
2. Levels 2 to 6 (19 sprites, 0.525 $), then level 6 rendered and looked at.
3. The rest (32 sprites, 0.882 $).

## Per sprite
| sprite | method | Klein cost | kept |
|---|---|---|---|
| archery_range:rough | rim (script) | 0 | |
| archery_range:solid | rim (script) | 0 | |
| archery_range:grand | rim (script) | 0 | |
| archery_range:legendary | rim (script) | 0 | |
| archery_range:mythic | rim (Klein rejected) | 0.027 $ | none: no candidate kept the openings |
| armory:rough | rim + Klein c1 under 1 disc | 0.027 $ | d@539/864 |
| armory:solid | rim (Klein rejected) | 0.027 $ | none: no candidate kept the openings |
| armory:grand | rim + Klein c1 under 2 discs | 0.027 $ | o@572/767 d@315/795 |
| armory:legendary | rim + Klein c2 under 1 disc | 0.027 $ | d@317/760 |
| armory:mythic | rim + Klein c2 under 5 discs | 0.027 $ | p@583/328 p@490/336 d@289/570 d@681/587 d@309/792 |
| barn:rough | rim + Klein c2 under 1 disc | 0.027 $ | d@361/888 |
| barn:solid | rim + Klein c0 under 1 disc | 0.027 $ | d@337/839 |
| barn:grand | rim + Klein c2 under 6 discs | 0.027 $ | p@453/569 d@450/634 p@350/671 d@660/720 d@526/741 p@512/790 |
| barn:legendary | rim + Klein c0 under 8 discs | 0.027 $ | d@484/333 p@394/528 d@729/638 p@555/677 p@488/686 p@667/734 d@556/790 d@471/834 |
| barn:mythic | rim + Klein c0 under 14 discs | 0.027 $ | p@533/192 p@443/207 p@538/258 p@434/259 p@551/336 p@427/340 p@552/394 d@427/426 d@353/596 d@687/675 d@267/696 p@515/729 p@420/730 p@517/822 |
| campfire:rough | rim (script) | 0 | |
| campfire:solid | rim (script) | 0 | |
| campfire:grand | rim (script) | 0 | |
| campfire:legendary | rim (script) | 0 | |
| campfire:mythic | rim (script) | 0 | |
| castle_wall:rough | rim (script) | 0 | |
| castle_wall:solid | rim (script) | 0 | |
| castle_wall:grand | rim (Klein not kept) | 0.027 $ | castle wall: candidates lit stone with invented slits |
| castle_wall:legendary | rim (script) | 0 | |
| castle_wall:mythic | rim (script) | 0 | |
| champion_arena:rough | rim (script) | 0 | |
| champion_arena:solid | rim (script) | 0 | |
| champion_arena:grand | rim (script) | 0 | |
| champion_arena:mythic | rim (script) | 0 | |
| dragon_lair:rough | rim (script) | 0 | |
| dragon_lair:solid | rim (script) | 0 | |
| dragon_lair:grand | rim (script) | 0 | |
| dragon_lair:mythic | rim (script) | 0 | |
| druid_grove:rough | rim + Klein c0 under 2 discs | 0.027 $ | d@488/900 o@401/909 |
| druid_grove:solid | rim + Klein c2 under 4 discs | 0.027 $ | p@342/824 p@303/860 d@434/882 p@345/888 |
| druid_grove:grand | rim (script) | 0 | |
| druid_grove:legendary | rim + Klein c0 under 3 discs | 0.027 $ | p@434/688 p@372/709 o@510/759 |
| druid_grove:mythic | rim + Klein c1 under 3 discs | 0.027 $ | d@432/655 p@435/753 d@531/759 |
| farm:rough | rim (Klein rejected) | 0.033 $ | none: no candidate kept the openings |
| farm:solid | rim + Klein c2 under 3 discs | 0.033 $ | d@334/839 p@576/846 d@502/866 |
| farm:grand | rim + Klein c2 under 2 discs | 0.033 $ | p@312/788 d@483/794 |
| farm:legendary | rim + Klein c0 under 3 discs | 0.033 $ | p@316/806 d@436/816 d@487/903 |
| farm:mythic | rim (Klein rejected) | 0.033 $ | none: no candidate kept the openings |
| forge:rough | rim (script) | 0 | |
| forge:solid | rim (script) | 0 | |
| forge:grand | rim (Klein rejected) | 0.027 $ | none: invented windows |
| forge:legendary | rim (script) | 0 | |
| forge:mythic | rim (script) | 0 | |
| fountain:rough | rim (script) | 0 | |
| fountain:solid | rim (script) | 0 | |
| fountain:grand | rim (script) | 0 | |
| fountain:legendary | rim (script) | 0 | |
| fountain:mythic | rim (script) | 0 | |
| heroes_hall:rough | rim + Klein c0 under 1 disc | 0.027 $ | p@366/850 |
| heroes_hall:solid | rim + Klein c0 under 1 disc | 0.027 $ | o@526/773 |
| heroes_hall:grand | rim + Klein c1 under 2 discs | 0.027 $ | p@540/723 p@456/770 |
| heroes_hall:mythic | rim (script) | 0 | |
| high_road:rough | rim (script) | 0 | |
| high_road:solid | rim (script) | 0 | |
| high_road:grand | rim (script) | 0 | |
| high_road:legendary | rim (script) | 0 | |
| high_road:mythic | rim (script) | 0 | |
| observatory:rough | rim + Klein c1 under 2 discs | 0.027 $ | d@468/807 d@536/816 |
| observatory:solid | rim + Klein c1 under 1 disc | 0.027 $ | o@528/679 |
| observatory:grand | rim + Klein c1 under 2 discs | 0.027 $ | d@548/664 d@556/895 |
| observatory:legendary | rim + Klein c2 under 3 discs | 0.027 $ | d@601/504 d@353/557 d@556/861 |
| observatory:mythic | rim + Klein c0 under 3 discs | 0.027 $ | d@632/640 p@519/658 d@431/870 |
| quarry:rough | rim + Klein c0 under 1 disc | 0.027 $ | o@375/889 |
| quarry:solid | rim + Klein c2 under 1 disc | 0.027 $ | o@445/862 |
| quarry:grand | rim (script) | 0 | |
| quarry:legendary | rim (script) | 0 | |
| quarry:mythic | rim (script) | 0 | |
| tent:rough | rim (script) | 0 | |
| tent:solid | rim + Klein c2 under 1 disc | 0.027 $ | o@505/905 |
| tent:grand | rim + Klein c0 under 2 discs | 0.027 $ | o@349/782 o@634/789 |
| tent:legendary | rim (Klein rejected) | 0.027 $ | none: no candidate kept the openings |
| tent:mythic | rim (script) | 0 | |
| training_dummy:rough | rim + Klein c0 under 1 disc | 0.027 $ | p@405/975 |
| training_dummy:solid | rim + Klein c0 under 1 disc | 0.027 $ | p@300/835 |
| training_dummy:grand | rim + Klein c2 under 1 disc | 0.027 $ | d@206/654 |
| training_dummy:legendary | rim (Klein rejected) | 0.027 $ | none: no candidate kept the openings |
| training_dummy:mythic | rim (script) | 0 | |
| watchtower:rough | rim + Klein c0 under 2 discs | 0.027 $ | d@474/791 d@416/795 |
| watchtower:solid | rim (Klein rejected) | 0.027 $ | none: no candidate kept the openings |
| watchtower:grand | rim + Klein c1 under 2 discs | 0.027 $ | d@372/709 d@517/715 |
| watchtower:legendary | rim + Klein c1 under 1 disc | 0.027 $ | d@383/547 |
| watchtower:mythic | rim (script) | 0 | |
| well:rough | rim (script) | 0 | |
| well:solid | rim (script) | 0 | |
| well:grand | rim (script) | 0 | |
| well:legendary | rim (script) | 0 | |
| well:mythic | rim (script) | 0 | |
| windmill:rough | rim + Klein c1 under 2 discs | 0.027 $ | p@380/826 d@377/929 |
| windmill:solid | rim + Klein c2 under 3 discs | 0.027 $ | p@367/735 d@343/869 p@431/898 |
| windmill:grand | rim + Klein c0 under 6 discs | 0.027 $ | p@512/676 d@417/693 p@525/737 d@493/796 d@545/943 d@359/958 |
| windmill:legendary | rim + Klein c0 under 6 discs | 0.027 $ | p@537/580 d@555/719 d@400/754 d@589/862 d@361/923 p@233/908 |
| windmill:mythic | rim + Klein c2 under 6 discs | 0.027 $ | d@529/441 d@401/461 d@556/606 d@534/823 d@466/830 d@141/831 |
| wizard_tower:rough | rim (Klein rejected) | 0.027 $ | none: no candidate kept the openings |
| wizard_tower:solid | rim (Klein rejected) | 0.027 $ | none: no candidate kept the openings |
| wizard_tower:grand | rim + Klein c1 under 4 discs | 0.027 $ | p@383/675 p@425/677 p@539/720 p@540/808 |
| wizard_tower:legendary | rim + Klein c1 under 10 discs | 0.027 $ | p@380/544 p@420/548 p@460/644 p@380/648 p@420/652 p@520/676 p@559/679 p@556/768 p@460/774 p@391/783 |
| wizard_tower:mythic | rim + Klein c1 under 13 discs | 0.027 $ | p@379/374 p@454/377 p@380/464 p@417/471 p@380/536 p@456/540 p@476/552 p@380/640 p@417/648 p@542/671 p@559/766 p@384/832 p@403/889 |

Klein spent: 1.461 $ over 53 sprites.

`rim (script)`: not sent to Klein, because there is no window, the stage was already lit by day, or the budget went first to stages that have openings.

## What failed
- **Klein invents windows and lights wood.** Rejected or trimmed:
  - forge grand: panes painted on a stone wall of tools;
  - castle wall grand: slits on stone;
  - quarry rough: a side window;
  - farm grand: a pane on the ground;
  - training dummy grand and legendary: glowing shields, racks and weapons;
  - watchtower legendary: closed doors glowing;
  - armory solid: blobs under an unlit window.

  Each point was checked against the day painting. Three survivors still read a little like stickers: a glow strip on a barn legendary post, a lit leaf on the barn grand door, and haze patches beside the wizard tower mythic windows.
- **Broken compositions.** Some candidates cropped, re-framed or blacked out the sprite: watchtower solid (all 3), wizard tower rough (all 3), observatory solid c0/c2, druid grove rough c1, quarry rough c1/c2. The discs throw those candidates away; 10 stages got no usable candidate and keep the rim only.
- **Point drift.** The first point on the training dummy solid landed on the wall under the window and gave a sticker. Zooming every sprite caught it, so points need that check.
- **The rim at sprite scale** reads as warm-grey stone more than firelight on the rough well and tent. On screen it does what it should: the bases are warm and tie to the pool. Up close, it looks like less night rather than a lamp.
- **Lossy reruns.** A rerun of `relight.py` re-encodes the kept discs: on barn grand, 2.7 % of pixels move by 5 or more, at most 51. This is noted as a `shortcut:` in `ecrire`. If reruns become routine, keep the Klein paints next to the content.

## Renders (`png --view app --ui scrims --light night`)
- `before/` and `after/level-{01,06,12}-night.png`, and side by side in `level-NN-night-before-after.jpg`.
- `sheet-level1.jpg`, `sheet-levels2-6.jpg` and `sheet-rest.jpg`: the night at HEAD and now, at 200 %, around the lit openings (the lower half for rim-only stages).

**Honest reading:**
- **Level 1.** The hall's back window and the dummy's hut window are lit, and the tent, well and fire have warm bases. It is a small step: at app scale the sprites are about 60 dp, so a window is a few pixels. The camp still reads mostly blue around the yellow ovals, which are G8L-06's pools and not this task's.
- **Level 6.** A clear step. The barn, windmill, tent, armory, farm, hall and watchtower show lit panes and doorways, and the bases sit warm on their pools. It reads as inhabited.
- **Level 12.**
  - Better: wizard tower, windmill, barn, armory, druid tree-house, observatory and watchtower windows.
  - The arena and the water arch (fountain grand) get only the rim, so they are warmer at the base but still the darkest trophies.
  - The flat blue field around the village is unchanged, since that is the ground grade (G8L-06/11).

## Checks
- `engine assets`, `validate`: ok. `npm run -s content`: ok.
- `png --building --stage --light night` ok for heroes_hall rough, training_dummy rough, barn grand, windmill grand and fountain grand.
- Alpha: 102 of 102 nights equal their day alpha and their HEAD alpha.
- `scripts/bld/test_relight.py` ok (default `ancre=None` keeps 05a's behaviour).
- jest: engine-content-hand, engine-building-rules, engine-content-fresh green, but only with the regenerated content (below).

## Left for the integrator (not committed, not mine to write)
- `npm run content` regenerates `content/village/generated/buildings/{armory,barn,druid_grove,farm,heroes_hall,observatory,quarry,tent,training_dummy,watchtower,windmill,wizard_tower}.ts` (the new hand points) and `index.{app,dev}.ts` (`imageFingerprint`). Without it, `engine-content-hand` and `engine-content-fresh` are red on this branch.
- What moves:
  - every night baseline that shows a building;
  - the `look.json` `building:*` night rows: warmAccent rises everywhere from the rim, more on the Klein stages;
  - `check map --light night` warmAccent.

  Not re-captured.

## Not done
- Klein on the 10 stages rejected above, a second attempt (one change, for example dropping image 2) on the broken compositions, and the stages never sent to Klein. About 0.85 $ is left under the 2.30 $ plan.
- The lanterns' lower panes (05a's note): left alone, because lanterns are decor.
