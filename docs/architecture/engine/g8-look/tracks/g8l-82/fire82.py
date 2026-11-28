"""G8L-82 item 3 (and the legendary's banner devices): the heart's fire bowl without lions, day and night.

The legendary (levels 7 to 9 in state max, 12 in state hero) has four lion heads round its bronze bowl and a gold device
on each of its four banners; the mythic (10 and up in state max) stands on four seated lions. One OpenAI call
(gpt-image-2.6-sunburst, oai.py, this task's ledger) repaints both crops on one sheet; only the boxes below are pasted
back, under a feathered mask, on the shipped painting, keyed off magenta there; outside the boxes every pixel is the shipped one,\nso the outline and the anchor do not move.

    python3 -I fire82.py boxes          # the paste boxes drawn on the shipped day, for the eye
    python3 -I fire82.py paint <c>      # one call: both crops side by side on magenta
    python3 -I fire82.py try <c>        # pasted under the mask into ~/.cache/bati-art-loop/iso/g8l-82/fire_c<c>_<stage>.webp
    python3 -I fire82.py apply <c>      # day written, night by relight.py (as G8L-65), masks, provenance
"""
import json, pathlib, sys
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE.parent / "g8l-75")]
import oai  # noqa: E402
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("heart", HERE.parent / "g8l-59" / "heart.py")
heart = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(heart)

oai.SESSION = "g8l-82"
oai.LEDGER = HERE / "ledger.jsonl"
oai.PROV = HERE / "provenance.json"
oai.CAP = 1.50  # a ceiling on reservations (one sheet reserves 0.71 $); the real spend is held under BUDGET below
BUDGET = 0.60

D = ROOT / "content/village/buildings/campfire"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-82"
ORIG = WORK / "orig"
STAGES = ["legendary", "mythic"]
# the crop of each canvas (896 x 1152) laid on the sheet, square, and the boxes pasted back (canvas px)
CROP = {"legendary": (120, 492, 780, 1152), "mythic": (180, 440, 840, 1100)}
CELL = 768
BOXES = {
    "legendary": [(300, 795, 600, 955), (175, 735, 245, 850), (295, 715, 370, 830), (530, 715, 600, 830), (655, 750, 725, 860)],
    "mythic": [(240, 785, 650, 1015)],
}

PROMPT = (
    "Image 1 shows two ranks of the same village fire of an isometric dark-fantasy village game, each alone on flat "
    "magenta. Keep EVERYTHING of image 1 exactly where it is: the same camera, angle, scale, outlines, positions, the "
    "same fire, dais, steps, seats, cushions, braziers, offerings, logs, earth and poles, the same ink and brushwork. "
    "Change only these, aucun animal ni emblème, tissu uni: "
    "LEFT: the four lion heads and lion paws round the bronze fire bowl become plain wrought-iron feet, four short "
    "curled black iron legs with simple scrolls holding the bowl, and the bowl's rim a plain band of hammered bronze. "
    "The four small banners on their posts become PLAIN cloth: the same dull crimson cloth with its thin old-gold "
    "border, nothing at all painted on the field, no flower, no device, no figure. "
    "RIGHT: the four seated lion statues holding up the great bowl become four plain square piers of dressed grey "
    "stone, each the SAME size, height and place as the lion it replaces, with a simple moulded cap and a plinth, no "
    "carving of any creature, no face. The bowl, the fire, the two red banners, the logs and the earth stay. "
    "Hand painted and inked like a Belgian comic, muted earthy palette with warm firelight, never 3D, never shiny. "
    "No animal, no head, no face, no emblem, no crest, no heraldry, no device, no pattern on any cloth anywhere. No "
    "text, no letters, no people. The background stays one flat untextured pure magenta (#FF00FF) everywhere, no "
    "halo, no shadow on the magenta.")


def _orig(s: str) -> Image.Image:
    ORIG.mkdir(parents=True, exist_ok=True)
    for kind in ("jour", "nuit"):
        f = ORIG / f"{s}.{kind}.webp"
        if not f.exists():
            Image.open(D / f"{s}.{kind}.webp").save(f, lossless=True)
    return Image.open(ORIG / f"{s}.jour.webp").convert("RGBA")


def mask(s: str, size) -> Image.Image:
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    for b in BOXES[s]:
        d.rounded_rectangle(b, radius=18, fill=255)
    return m.filter(ImageFilter.GaussianBlur(6))


def boxes() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    o = Image.new("RGBA", (896 * 2, 1152), (60, 70, 60, 255))
    for k, s in enumerate(STAGES):
        im = _orig(s)
        d = ImageDraw.Draw(im)
        for b in BOXES[s]:
            d.rectangle(b, outline=(0, 255, 255, 255), width=3)
        d.rectangle(CROP[s], outline=(255, 255, 0, 255), width=3)
        o.alpha_composite(im, (k * 896, 0))
    o.crop((0, 400, 1792, 1152)).convert("RGB").save(WORK / "fire_boxes.jpg", quality=88)


def sheet_in() -> pathlib.Path:
    sheet = Image.new("RGBA", (CELL * 2, CELL), (255, 0, 255, 255))
    for k, s in enumerate(STAGES):
        crop = _orig(s).crop(CROP[s]).resize((CELL, CELL), Image.LANCZOS)
        sheet.alpha_composite(crop, (k * CELL, 0))
    dest = WORK / "in_fire.png"
    sheet.convert("RGB").save(dest)
    return dest


def paint(c: int) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    if oai.spent() > BUDGET - 0.08:
        sys.exit(f"budget: {oai.spent():.3f} $ spent of {BUDGET:.2f} $")
    res = oai.call(WORK / f"fire_c{c}.png", PROMPT, [sheet_in()], f"{CELL * 2}x{CELL}", "high", "medium")
    print(json.dumps(res)[:300])


def try_(c: int) -> None:
    src = Image.open(WORK / f"fire_c{c}.png").convert("RGBA").resize((CELL * 2, CELL), Image.LANCZOS)
    pair = Image.new("RGBA", (896 * 2, 1152 * 2), (60, 70, 60, 255))
    for k, s in enumerate(STAGES):
        old = _orig(s)
        x0, y0, x1, y1 = CROP[s]
        part = src.crop((k * CELL, 0, (k + 1) * CELL, CELL)).resize((x1 - x0, y1 - y0), Image.LANCZOS)
        # inside the mask the repaint brings its own alpha (a stone pier is not a lion's outline), keyed off magenta
        layer = Image.new("RGBA", old.size, (0, 0, 0, 0))
        layer.paste(heart.keyed(part), (x0, y0))
        new = heart.holes(heart.defringe(Image.composite(layer, old, mask(s, old.size))))
        new.save(WORK / f"fire_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        pair.alpha_composite(old, (k * 896, 0))
        pair.alpha_composite(new, (k * 896, 1152))
    pair.crop((0, 400, 1792, 2304)).convert("RGB").save(WORK / f"fire_c{c}_pair.jpg", quality=88)


def apply(c: int) -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    prov = json.loads((D / "provenance.json").read_text())
    m = json.loads((D / "masks.json").read_text())
    for s in STAGES:
        d = D / f"{s}.jour.webp"
        Image.open(WORK / f"fire_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        n = D / f"{s}.nuit.webp"
        relight.ecrire(d, n, comme_avant=False)
        # the relit night only inside the boxes: outside them the shipped night stays (G8L-48's warmed fire and bowl)
        night = Image.composite(Image.open(n).convert("RGBA"), Image.open(ORIG / f"{s}.nuit.webp").convert("RGBA"),
                                mask(s, (896, 1152)))
        night.putalpha(Image.open(d).getchannel("A"))
        night.save(n, "WEBP", quality=90, method=6)
        k = f"content/village/buildings/campfire/{s}"
        what = ("the four lion heads and paws become wrought-iron feet, the four banners plain cloth"
                if s == "legendary" else "the four seated lions become plain dressed-stone piers")
        oai_m, oai_l = f"{oai.MODEL} (OpenAI Images API)", ("OpenAI terms: the API customer owns the output. Shipped "
                                                           "with the rest of assets/ under CC BY-SA 4.0")
        day = prov[f"{k}.jour.webp"]
        day["how"] += (f" G8L-82: {what} (docs/architecture/engine/g8-look/tracks/g8l-82/fire82.py, PROMPT, candidate "
                       f"c{c}), keyed and pasted under a feathered mask on the shipped painting.")
        if day.get("model") != oai_m:  # the rest of the painting keeps its own lineage
            day["model"] = f"{day['model']}; G8L-82 boxes: {oai_m}"
            day["licence"] = f"{day['licence']}; G8L-82 boxes: {oai_l}"
        prov[f"{k}.nuit.webp"]["how"] += " G8L-82: relit from the new day inside the repainted boxes only, the shipped night kept outside them."
        m["masks"][s] = masque(Image.open(d).getchannel("A"))
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(D / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"boxes": boxes, "paint": lambda: paint(int(rest[0])), "try": lambda: try_(int(rest[0])),
     "apply": lambda: apply(int(rest[0]))}[cmd]()
