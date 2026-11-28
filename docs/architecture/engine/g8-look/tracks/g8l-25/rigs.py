"""G8L-25: cut-out rigs. One painted villager split into parts by masks drawn on the sprite, no paint call.

    python3 -I rigs.py cut [name ...]     # writes assets/images/village/iso/rigs/<rig>_<part>.webp and _night.webp
    python3 -I rigs.py show <name> <out>  # a zoomed contact of the parts, on grey, for reading
    python3 -I rigs.py silhouette         # the figure passing a lit window, window_figure.webp

Every part is saved as a square centred on its pivot (so a turn about the image centre is a turn about the joint, in
the app and in png alike); `at` in the printed json is that pivot in the source sprite's px. Night = day x 0.5, the
app's NIGHT_FIGURE_BRIGHTNESS, baked so png and the app draw the same pixels with no filter.
"""
import json, math, pathlib, sys
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[6]
PIECES = ROOT / "assets/images/village/iso/pieces"
OUT = ROOT / "assets/images/village/iso/rigs"
SCRATCH = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
NIGHT = 0.5

# rig: source sprite, parts {name: (polygon of the moving part in sprite px, pivot)}; what is left is the body.
# `fill`: polygons of the body behind a moving part, filled by smearing the nearest body pixels into them.
RIGS = {
    "smith": {
        "src": "villageois_smith_face.webp",
        "parts": {
            # the hammer alone, drawn under the body: its handle always runs through the painted fist; turns about the grip
            "tool": ([(405, 465), (481, 465), (481, 524), (445, 524), (445, 616), (425, 616), (425, 524), (419, 516),
                      (406, 509)], (433, 578)),
        },
        # the handle under the fingers, painted back from the bare handle above them (rows 528 to 556 tiled down)
        "patch": {"tool": ((428, 530, 442, 545), (428, 545, 442, 598))},
        # the body keeps the hand: nothing of the hammer may be left in front of the fingers
        "keep": {"tool": [(414, 563), (452, 563), (452, 591), (414, 591)]},
        "fill": [],
    },
    "champion": {
        "src": "villageois_champion_face.webp",
        # the sword alone (hilt, cross, blade), under the body; the gauntlet keeps its grip; turns about the grip
        "parts": {"tool": ([(420, 551), (434, 551), (434, 601), (447, 601), (447, 611), (436, 611), (436, 627),
                            (431, 627), (431, 722), (419, 722), (419, 627), (415, 627), (415, 611), (403, 611),
                            (403, 601), (420, 601)], (426, 617))},
        "keep": {"tool": [(416, 611), (436, 611), (436, 628), (416, 628)]},
        # the arm behind the hilt and the cross, smeared back from the arm round them
        "fill": [[(420, 551), (434, 551), (434, 601), (420, 601)], [(403, 601), (447, 601), (447, 611), (403, 611)]],
    },
    "sage": {
        "src": "villageois_sage_face.webp",
        # the staff, under the body (the fist keeps its grip); turns about the fist
        "parts": {"tool": ([(409, 452), (432, 452), (420, 571), (426, 571), (426, 593), (415, 593), (406, 737),
                            (395, 737), (404, 593), (409, 571)], (415, 582))},
        "keep": {"tool": [(403, 571), (428, 571), (428, 593), (403, 593)]},
        # the robe behind the staff's foot, smeared back from the robe beside it
        "fill": [[(404, 593), (415, 593), (406, 737), (395, 737)]],
    },
}


def poly_mask(size, poly):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return m


def square(img: Image.Image, pivot) -> Image.Image:
    """The part's opaque pixels in a square centred on the pivot, side even, just wide enough for any turn."""
    a = img.getchannel("A")
    px = a.load()
    w, h = img.size
    reach = 0
    for y in range(h):
        for x in range(w):
            if px[x, y] > 8:
                reach = max(reach, math.hypot(x + 0.5 - pivot[0], y + 0.5 - pivot[1]))
    half = math.ceil(reach) + 2
    out = Image.new("RGBA", (2 * half, 2 * half))
    out.alpha_composite(img.crop((pivot[0] - half, pivot[1] - half, pivot[0] + half, pivot[1] + half)))
    return out


def smear(img: Image.Image, mask: Image.Image) -> Image.Image:
    """Fills the mask's pixels from their opaque neighbours outside it, ring by ring (a cheap inpaint for a few px)."""
    img = img.copy()
    px, m = img.load(), mask.load()
    w, h = img.size
    todo = {(x, y) for y in range(h) for x in range(w) if m[x, y]}
    for _ in range(64):
        if not todo:
            break
        done = {}
        for x, y in todo:
            near = [px[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    if 0 <= x + dx < w and 0 <= y + dy < h and (x + dx, y + dy) not in todo]
            near = [p for p in near if p[3] > 0]
            if near:
                done[(x, y)] = tuple(sum(p[k] for p in near) // len(near) for k in range(4))
        for k, v in done.items():
            px[k] = v
        todo -= set(done)
    return img


def cut(names) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}
    for name in names:
        rig = RIGS[name]
        src = Image.open(PIECES / rig["src"]).convert("RGBA")
        body = src.copy()
        parts = {}
        for part, (poly, pivot) in rig["parts"].items():
            m = poly_mask(src.size, poly)
            keep = rig.get("keep", {}).get(part)
            if keep:
                m = Image.composite(Image.new("L", src.size, 0), m, poly_mask(src.size, keep))
            piece = Image.new("RGBA", src.size)
            piece.paste(src, (0, 0), m)
            patch = rig.get("patch", {}).get(part)
            if patch:
                (sx0, sy0, sx1, sy1), (dx0, dy0, dx1, dy1) = patch
                strip = src.crop((sx0, sy0, sx1, sy1))
                for y in range(dy0, dy1, sy1 - sy0):
                    piece.paste(strip.crop((0, 0, sx1 - sx0, min(sy1 - sy0, dy1 - y))), (dx0, y))
            parts[part] = (piece, pivot)
            clear = Image.new("RGBA", src.size)
            body = Image.composite(clear, body, m)
        for poly in rig["fill"]:
            body = smear(body, poly_mask(src.size, poly))
        bb = body.getchannel("A").getbbox()
        pivot_b = ((bb[0] + bb[2]) // 2, (bb[1] + bb[3]) // 2)
        parts = {"body": (body, pivot_b), **parts}
        report[name] = {}
        for part, (img, pivot) in parts.items():
            sq = square(img, pivot)
            for light, k in (("day", 1.0), ("night", NIGHT)):
                im = sq if k == 1 else Image.merge("RGBA", (*[c.point(lambda v: round(v * k)) for c in sq.split()[:3]],
                                                             sq.getchannel("A")))
                path = OUT / f"{name}_{part}{'' if light == 'day' else '_night'}.webp"
                im.save(path, "WEBP", quality=90, method=6)
            report[name][part] = {"at": list(pivot), "px": sq.width}
    print(json.dumps(report))


def silhouette() -> None:
    """A figure seen against a lit window (night only): the sage's head and shoulders (his staff cut off), filled with a
    warm near-black, shrunk to 48 px (6 dp) so it fits a painted window."""
    src = Image.open(PIECES / "villageois_sage_face.webp").convert("RGBA").crop((298, 450, 418, 570))
    a = src.getchannel("A")
    dark = Image.new("RGBA", src.size, (34, 22, 16, 255))
    dark.putalpha(a.point(lambda v: round(v * 0.92)))
    out = dark.resize((48, 48), Image.LANCZOS)
    for suffix in ("", "_night"):
        out.save(OUT / f"window_figure{suffix}.webp", "WEBP", quality=90, method=6)
    print(json.dumps({"window_figure": {"px": 48}}))


def show(name: str, out: str) -> None:
    ims = sorted(OUT.glob(f"{name}_*.webp"))
    ims = [Image.open(p) for p in ims if not p.stem.endswith("_night")]
    w = sum(i.width for i in ims) * 2
    h = max(i.height for i in ims) * 2
    s = Image.new("RGBA", (w, h), (150, 150, 150, 255))
    x = 0
    for i in ims:
        j = i.resize((i.width * 2, i.height * 2), Image.NEAREST)
        s.alpha_composite(j, (x, 0))
        x += j.width
    s.save(out)


if __name__ == "__main__":
    if sys.argv[1] == "silhouette":
        silhouette()
    elif sys.argv[1] == "cut":
        cut(sys.argv[2:] or list(RIGS))
    else:
        show(sys.argv[2], sys.argv[3])
