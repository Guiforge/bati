"""G8L-85 items 1 and 2: the last emblems off the paintings, and the quarry's placeholder block made a hewn stone.

Each job is a small box (or a few) on one shipped day painting: a square crop round it goes in one cell of a sheet
(CELL px, three cells a row, on magenta where the painting is transparent), one OpenAI call (gpt-image-2.6-sunburst,
oai.py, this task's ledger) repaints a whole sheet, and only the boxes are pasted back under a feathered mask. The alpha
is never touched: outline, anchor and painted size stay the shipped ones. Night: relight.py inside the boxes, the shipped
night outside (as G8L-82's fire82.py), so every warmed light painted at night stays.

    python3 -I paint85.py boxes <sheet>       # the crops and boxes drawn on the shipped days, for the eye
    python3 -I paint85.py paint <sheet> <c>   # one call
    python3 -I paint85.py try <sheet> <c>     # pasted into the work dir, plus a before/after sheet
    python3 -I paint85.py apply <sheet> <c> [job,...]   # day and night written, provenance
"""
import json, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE.parent / "g8l-75")]
import oai  # noqa: E402

oai.SESSION = "g8l-85"
oai.LEDGER = HERE / "ledger.jsonl"
oai.PROV = HERE / "provenance.json"
oai.CAP = 3.00  # a ceiling on reservations (a six-cell sheet reserves 2.06 $); the real spend is held under BUDGET
BUDGET = 2.00

B = ROOT / "content/village/buildings"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-85"
ORIG = WORK / "orig"
CELL = 768
COLS = 3

# job: (building, file stem under the building, square crop, paste boxes, what the cell must become)
SHIELDS = ("each painted round shield becomes a PLAIN shield: one flat field of the same colour, a thin metal rim and a "
           "small round iron boss in its centre, nothing painted on it")
JOBS = {
    "armory_rough": ("armory", "rough", (280, 760, 620, 1100), [(360, 880, 535, 975)], SHIELDS + "."),
    "armory_solid": ("armory", "solid", (220, 660, 560, 1000), [(290, 768, 452, 884)], SHIELDS + "."),
    "armory_grand": ("armory", "grand", (160, 600, 520, 960), [(238, 700, 402, 797), (380, 790, 438, 875)],
                     SHIELDS + ", the same red."),
    "armory_mythic": ("armory", "mythic", (200, 450, 760, 1010), [(246, 634, 309, 734), (336, 681, 402, 756), (648, 591, 719, 696)],
                      "the three gold kite shields hung on the walls become PLAIN kite shields of dull gold, a thin rim "
                      "and a small iron boss, nothing painted or embossed on them."),
    "castle_wall_crest": ("castle_wall", "mythic", (360, 450, 660, 750), [(430, 545, 585, 655)],
                          "the round carved crest with an animal above the gate arch is gone: in its place plain dressed "
                          "wall stone, the same courses, mortar and weathering as the wall round it, nothing carved."),
    "well_mythic_banner": ("well", "mythic", (620, 620, 860, 860), [(736, 710, 800, 838)],
                           "the blue banner keeps its shape, its gold fringe and its pole, but its field is PLAIN blue "
                           "cloth with soft folds, nothing on it, no flower, no device."),
    "well_grand_banner": ("well", "grand", (640, 700, 860, 920), [(746, 783, 802, 902)],
                          "the hanging brown cloth keeps its shape and its torn hem, but it is PLAIN weathered cloth, "
                          "nothing painted or carved on it, no knot, no device."),
    "heroes_hall_grand": ("heroes_hall", "grand", (220, 640, 480, 900), [(292, 733, 332, 796), (362, 753, 406, 818)],
                          "the two red round shields on the door become PLAIN red round shields, a thin metal rim and a "
                          "small iron boss, nothing painted on them."),
    "champion_solid": ("champion_arena", "solid", (220, 600, 480, 860), [(296, 693, 404, 764)], SHIELDS + ", the same red."),
    "champion_grand_flag": ("champion_arena", "grand", (640, 480, 860, 700), [(720, 556, 788, 620)],
                            "the pale ragged flag keeps its shape, but it is PLAIN cloth, nothing painted on it."),
    "high_road_flag": ("high_road", "solid", (680, 660, 880, 860), [(750, 736, 828, 802)],
                       "the ochre swallow-tailed flag keeps its shape, but it is PLAIN ochre cloth, nothing on it."),
    "archery_hangings": ("archery_range", "mythic", (100, 400, 620, 920), [(145, 545, 200, 692), (345, 528, 402, 632), (495, 478, 560, 552)],
                         "the three red hangings under the roof keep their shape, gold border and fringe, but their "
                         "red field is PLAIN cloth, nothing on it, no device."),
    "tent_mythic": ("tent", "mythic", (140, 560, 680, 1100), [(295, 625, 398, 710), (170, 800, 242, 884), (575, 855, 625, 910)],
                    "over the entrance, the crossed spears and the wreath become plain crimson cloth with its gold "
                    "border; the round red shield by the weapon rack is a PLAIN red shield with an iron boss; the "
                    "chest's front panel is plain red leather with its brass corners, no wreath."),
    "fountain_lion": ("fountain", "legendary", (300, 620, 560, 880), [(376, 686, 472, 800)],
                      "the carved lion head is gone: in its place a plain square block of the same pale carved stone "
                      "with a simple moulded cap and a short bronze pipe from which the SAME arc of water falls, no "
                      "face, no head, no animal."),
    "quarry_block": ("quarry", "mythic", (240, 440, 560, 760), [(288, 486, 502, 692)],
                     "the smooth pale cube on the sledge becomes a real HEWN block of grey-beige limestone, the same "
                     "size and place: rough cut faces with chisel and pick marks, chipped and broken edges, a few "
                     "drill holes and a wedge split, darker weathered patches, its own shadow side clearly darker than "
                     "its lit top, a dark contact shadow where it sits on the sledge; nothing carved on it, no sign. "
                     "The sledge, rollers, wheels and the crane above stay."),
    "quarry_flag_l": ("quarry", "mythic", (55, 610, 195, 750), [(105, 640, 138, 700)],
                      "the small red flag keeps its shape and pole, but it is PLAIN red cloth, nothing on it."),
    "quarry_flag_r": ("quarry", "mythic", (760, 630, 896, 766), [(810, 662, 842, 716)],
                      "the small red flag keeps its shape and pole, but it is PLAIN red cloth, nothing on it."),
    "well_ice": ("well", "elements/teaser_r8", (0, -18, 170, 152), [(40, 0, 125, 75)],
                 "the smooth pale blue cube on the sledge becomes a real BLOCK OF CUT ICE: cloudy blue-white ice with "
                 "trapped bubbles and cracks, saw marks on its faces, rounded melting edges, a little frost, its shadow "
                 "side darker, a wet patch on the planks; the sledge stays."),
}
SHEETS = {
    "s1": ["armory_rough", "armory_solid", "armory_grand", "armory_mythic", "castle_wall_crest", "well_mythic_banner"],
    "s2": ["well_grand_banner", "heroes_hall_grand", "champion_solid", "champion_grand_flag", "high_road_flag", "archery_hangings"],
    "s3": ["tent_mythic", "fountain_lion", "quarry_block", "quarry_flag_l", "quarry_flag_r", "well_ice"],
}
WHERE = ["TOP LEFT", "TOP MIDDLE", "TOP RIGHT", "BOTTOM LEFT", "BOTTOM MIDDLE", "BOTTOM RIGHT"]

HEAD = ("Image 1 is a sheet of six close-up crops of buildings from an isometric dark-fantasy village game, three on "
        "top and three below, each in its own square cell. Keep EVERYTHING of image 1 exactly where it is: the same "
        "cells, camera, angle, scale, outlines and positions, the same ink and brushwork, every pixel I do not name. "
        "Change only these, aucun animal ni emblème, tissu uni: ")
TAIL = (" Hand painted and inked like a Belgian comic, muted earthy palette, never 3D, never shiny. No animal, no "
        "head, no face, no emblem, no crest, no heraldry, no device, no symbol, no letters, no pattern on any cloth or "
        "shield anywhere. Where image 1 is flat magenta it stays one flat untextured pure magenta (#FF00FF), no halo, "
        "no shadow on the magenta.")


def src(b: str, stem: str, kind: str = "jour") -> pathlib.Path:
    return B / b / f"{stem}.{kind}.webp"


def orig(b: str, stem: str, kind: str = "jour") -> Image.Image:
    f = ORIG / b / f"{stem}.{kind}.webp"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        Image.open(src(b, stem, kind)).save(f, lossless=True)
    return Image.open(f).convert("RGBA")


def prompt(sheet: str) -> str:
    parts = [f"{WHERE[k]}: {JOBS[j][4]}" for k, j in enumerate(SHEETS[sheet])]
    return HEAD + " ".join(parts) + TAIL


def on_magenta(im: Image.Image, box) -> Image.Image:
    bg = Image.new("RGBA", (box[2] - box[0], box[3] - box[1]), (255, 0, 255, 255))
    bg.alpha_composite(im.crop(box))
    return bg


def sheet_in(sheet: str) -> pathlib.Path:
    rows = (len(SHEETS[sheet]) + COLS - 1) // COLS
    out = Image.new("RGBA", (CELL * COLS, CELL * rows), (255, 0, 255, 255))
    for k, j in enumerate(SHEETS[sheet]):
        b, stem, crop, _, _ = JOBS[j]
        out.alpha_composite(on_magenta(orig(b, stem), crop).resize((CELL, CELL), Image.LANCZOS),
                            ((k % COLS) * CELL, (k // COLS) * CELL))
    dest = WORK / f"in_{sheet}.png"
    out.convert("RGB").save(dest)
    return dest


def mask(j: str, size) -> Image.Image:
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    for bx in JOBS[j][3]:
        d.rounded_rectangle(bx, radius=6, fill=255)
    return m.filter(ImageFilter.GaussianBlur(3))


def boxes(sheet: str) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    tiles = []
    for j in SHEETS[sheet]:
        b, stem, crop, bxs, _ = JOBS[j]
        im = on_magenta(orig(b, stem), crop)
        d = ImageDraw.Draw(im)
        for x0, y0, x1, y1 in bxs:
            d.rectangle((x0 - crop[0], y0 - crop[1], x1 - crop[0], y1 - crop[1]), outline=(0, 255, 255, 255), width=2)
        tiles.append(im.resize((384, 384), Image.LANCZOS))
    out = Image.new("RGB", (384 * COLS, 384 * ((len(tiles) + COLS - 1) // COLS)))
    for k, t in enumerate(tiles):
        out.paste(t.convert("RGB"), ((k % COLS) * 384, (k // COLS) * 384))
    out.save(WORK / f"boxes_{sheet}.jpg", quality=88)


def paint(sheet: str, c: int) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    if oai.spent() > BUDGET - 0.15:
        sys.exit(f"budget: {oai.spent():.3f} $ spent of {BUDGET:.2f} $")
    rows = (len(SHEETS[sheet]) + COLS - 1) // COLS
    res = oai.call(WORK / f"{sheet}_c{c}.png", prompt(sheet), [sheet_in(sheet)], f"{CELL * COLS}x{CELL * rows}", "high", "medium")
    print(json.dumps(res)[:300])


def shift(new: Image.Image, old: Image.Image, keep: Image.Image, r: int = 6) -> tuple[int, int]:
    """The integer shift (within r px) that lays the repaint best on the shipped crop, outside the boxes."""
    a, o, k = (im.convert("L") for im in (new, old, keep))

    def score(dx, dy):
        diff = ImageChops.multiply(ImageChops.difference(ImageChops.offset(a, dx, dy), o), k)
        return sum(diff.resize((diff.width // 2, diff.height // 2), Image.BOX).getdata())

    return min(((dx, dy) for dx in range(-r, r + 1) for dy in range(-r, r + 1)), key=lambda d: score(*d))


def pasted(sheet: str, c: int, j: str) -> Image.Image:
    b, stem, crop, _, _ = JOBS[j]
    k = SHEETS[sheet].index(j)
    rows = (len(SHEETS[sheet]) + COLS - 1) // COLS
    full = Image.open(WORK / f"{sheet}_c{c}.png").convert("RGB").resize((CELL * COLS, CELL * rows), Image.LANCZOS)
    w, h = crop[2] - crop[0], crop[3] - crop[1]
    part = full.crop(((k % COLS) * CELL, (k // COLS) * CELL, (k % COLS + 1) * CELL, (k // COLS + 1) * CELL)).resize((w, h), Image.LANCZOS)
    old = orig(b, stem)
    oldc = on_magenta(old, crop).convert("RGB")
    m = mask(j, old.size).crop(crop)
    outside = ImageChops.invert(m.filter(ImageFilter.MaxFilter(9)))
    dx, dy = shift(part, oldc, ImageChops.multiply(outside, old.crop(crop).getchannel("A")))
    part = ImageChops.offset(part, dx, dy)
    # a repaint pixel the model left magenta (round a flag's edge) keeps the shipped pixel
    mag = Image.eval(ImageChops.subtract(part.getchannel("R"), part.getchannel("G")), lambda v: 255 if v > 60 else 0)
    mag = ImageChops.multiply(mag, Image.eval(ImageChops.subtract(part.getchannel("B"), part.getchannel("G")), lambda v: 255 if v > 60 else 0))
    m = ImageChops.subtract(m, mag.filter(ImageFilter.MaxFilter(3)))
    layer = old.copy()
    piece = Image.composite(part.convert("RGBA"), old.crop(crop), m)
    layer.paste(piece, crop[:2])
    layer.putalpha(old.getchannel("A"))
    print(j, "shift", dx, dy)
    return layer


def try_(sheet: str, c: int) -> None:
    tiles = []
    for j in SHEETS[sheet]:
        b, stem, crop, _, _ = JOBS[j]
        new = pasted(sheet, c, j)
        new.save(WORK / f"{j}_c{sheet}{c}.webp", "WEBP", lossless=True)
        pair = Image.new("RGB", (768, 384))
        pair.paste(on_magenta(orig(b, stem), crop).convert("RGB").resize((384, 384), Image.LANCZOS), (0, 0))
        pair.paste(on_magenta(new, crop).convert("RGB").resize((384, 384), Image.LANCZOS), (384, 0))
        tiles.append(pair)
    out = Image.new("RGB", (768 * 2, 384 * ((len(tiles) + 1) // 2)))
    for k, t in enumerate(tiles):
        out.paste(t, ((k % 2) * 768, (k // 2) * 384))
    out.save(WORK / f"try_{sheet}_c{c}.jpg", quality=88)


def apply(sheet: str, c: int, only: list[str] | None = None) -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json
    for j in SHEETS[sheet]:
        if only and j not in only:
            continue
        b, stem, _, _, what = JOBS[j]
        d, n = src(b, stem), src(b, stem, "nuit")
        orig(b, stem, "nuit")
        # jobs that share a painting are laid one after the other: each inside its own mask, on what is shipped now
        m = mask(j, Image.open(d).size)
        before_night = Image.open(n).convert("RGBA")
        day = Image.composite(Image.open(WORK / f"{j}_c{sheet}{c}.webp").convert("RGBA"), Image.open(d).convert("RGBA"), m)
        day.putalpha(orig(b, stem).getchannel("A"))
        day.save(d, "WEBP", quality=90, method=6)
        if "/" in stem:  # an element: the plain grade, no stage lights
            relit = relight.rallumer(Image.open(d))
        else:
            relight.ecrire(d, n, comme_avant=False)
            relit = Image.open(n).convert("RGBA")
        night = Image.composite(relit, before_night, m)
        night.putalpha(Image.open(d).getchannel("A"))
        night.save(n, "WEBP", quality=90, method=6)
        pf = B / b / "provenance.json"
        prov = json.loads(pf.read_text())
        k = f"content/village/buildings/{b}/{stem}"
        oai_m = f"{oai.MODEL} (OpenAI Images API)"
        oai_l = "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0"
        dp = prov[f"{k}.jour.webp"]
        dp["how"] += (f" G8L-85: {what} (docs/architecture/engine/g8-look/tracks/g8l-85/paint85.py, job {j}, sheet "
                      f"{sheet} candidate c{c}), pasted inside its boxes under a feathered mask, alpha unchanged.")
        if oai_m not in dp.get("model", ""):
            dp["model"] = f"{dp.get('model', '')}; G8L-85 boxes: {oai_m}"
            dp["licence"] = f"{dp.get('licence', '')}; G8L-85 boxes: {oai_l}"
        prov[f"{k}.nuit.webp"]["how"] += " G8L-85: relit from the new day inside the repainted boxes only, the shipped night kept outside them."
        ecrire_json(pf, dict(sorted(prov.items())))
        print("applied", j)


if __name__ == "__main__":
    cmd, sheet, *rest = sys.argv[1:]
    if cmd == "boxes":
        boxes(sheet)
    elif cmd == "prompt":
        print(prompt(sheet))
    elif cmd == "paint":
        paint(sheet, int(rest[0]))
    elif cmd == "try":
        try_(sheet, int(rest[0]))
    elif cmd == "apply":
        apply(sheet, int(rest[0]), rest[1].split(",") if len(rest) > 1 else None)
