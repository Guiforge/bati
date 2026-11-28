"""G8L-54: the rampart's pieces repainted by OpenAI (gpt-image-2.6-sunburst) in the hand of the buildings.

    python3 -I wall.py paint <stretch> <src> <c> [complexity]   # one call: the six pieces of <src> on one magenta sheet
    python3 -I wall.py cut <stretch> <c>                         # keyed, registered and cut back into six pieces
    python3 -I wall.py apply <stretch> <c>                       # written to assets/images/village/iso/rempart/

The six pieces of a stretch (corner, end, end_mgx, end_pgy, run_gx, run_gy) are laid on one 1536 x 1280 sheet, each in
its own 512 x 640 cell at its own canvas position, so one call paints them in one hand and one light. Image 2 is a
crop of the level 12 still (the heart's buildings) for the hand. Cut back: each piece keyed from magenta (G8L-44's
measured key), shifted by the integer offset that best lays its alpha on the source piece's, then its alpha clipped
to the source silhouette grown by 3 px, plus a foot band (the source grown by 22 px in its lowest 110 px) where the
earth strip and the contact shadow are painted, plus, for the ends and the corner of `high`, the whole cell (a turret
may rise past the source block there; nothing is drawn past an end). A run keeps its source outline, so the pieces
still meet edge to edge; anchors (256, 576) do not move. Night: famille_jour.nuit with no lights, as
nuit_alentours.py made the shipped ones.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402

_spec = importlib.util.spec_from_file_location("paint44", HERE.parent / "g8l-44" / "paint.py")
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-54"
REMPART = ROOT / "assets/images/village/iso/rempart"
NAMES = ["corner", "end", "end_mgx", "end_pgy", "run_gx", "run_gy"]
CELL = (512, 640)
SHEET = (1536, 1280)

COMMON = (
    "Image 1 is a sheet of six separate pieces of one castle rampart for an isometric dark-fantasy village game, each "
    "piece standing alone on flat magenta. In the game they are drawn side by side to make one long wall, so every "
    "piece keeps exactly its place, size, height, thickness and outline from image 1: the top of the wall and its foot "
    "stay where they are, the camera and angle do not change. Image 2 shows buildings of the same game. Repaint every "
    "piece in the hand of image 2: hand painted and inked like a Belgian comic, nothing vector, nothing 3D-rendered, "
    "thin broken dark-brown ink lines, never a thick black outline, painted light from the upper left, soft shade on "
    "the right faces. ")
FOOT = ("At the foot of every piece, a narrow strip of trodden earth and a few grass tufts hug the base, with a soft dark "
        "contact shadow where the stone meets the ground; the strip stays narrow, no wider than a fifth of the piece. "
        "The background stays one flat untextured pure magenta (#FF00FF) everywhere around the pieces, no halo, no "
        "glow, no shadow cast on the magenta.")
PROMPTS = {
    "solid": COMMON + (
        "The stone is old weathered grey-brown fieldstone of uneven sizes laid in rough courses, cooler, darker and "
        "calmer than the buildings of image 2, never pale yellow: patches of green moss and lichen on the crenels and "
        "low down, dark damp stains at the base, a few cracked or missing stones, and on two of the pieces one crenel "
        "broken off into a jagged gap. The two pieces in the top middle and top right are the free ends of the wall: "
        "their crenellated head crumbles into a stepped ruined stub with loose fallen stones at its foot, never a clean "
        "cut. ") + FOOT,
    "high": COMMON + (
        "This is the same rampart at its highest rank, a pride of the village: well dressed grey stone blocks in tidy "
        "courses, still weathered and touched with moss at the base, a carved string course under the crenels, narrow "
        "arrow slits, and dark iron torch brackets. The top-left piece becomes a squat round corner tower with a ring "
        "of crenels and a conical slate roof, a little taller than image 1. The pieces in the top middle and top right "
        "are the free ends of the wall: each ends in a round turret with crenels and a small conical slate roof, a "
        "little taller than the wall, never a clean cut. The colours stay muted and calmer than the buildings of image "
        "2: grey stone, dark slate, no bright colour, no flag. ") + FOOT,
}


def sheet_in(src: str) -> pathlib.Path:
    """The six pieces of stretch `src` (shipped, or a cut candidate path prefix) on magenta."""
    out = Image.new("RGBA", SHEET, (255, 0, 255, 255))
    for k, n in enumerate(NAMES):
        f = REMPART / f"{src}_{n}.webp" if "/" not in src else pathlib.Path(f"{src}_{n}.webp")
        out.alpha_composite(Image.open(f).convert("RGBA"), ((k % 3) * CELL[0], (k // 3) * CELL[1]))
    dest = WORK / f"in_{pathlib.Path(src).name}.png"
    out.convert("RGB").save(dest)
    return dest


def paint(stretch: str, src: str, c: int, complexity: str = "medium") -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    i1 = sheet_in(src)
    res = oai.call(WORK / f"wall_{stretch}_c{c}.png", PROMPTS[stretch], [i1, WORK / "style_ref.png"],
                   f"{SHEET[0]}x{SHEET[1]}", "high", complexity)
    print(json.dumps(res)[:400])


def keyed(im: Image.Image) -> Image.Image:
    """The model answers with a transparent background, a magenta one, or both (a magenta patch in a transparent
    sheet): laid on magenta first, then G8L-44's measured magenta key, so either is cut the same way."""
    if im.mode == "RGBA":
        bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
        bg.alpha_composite(im)
        im = bg
    return P.key(im.convert("RGB"))


def best_shift(a: Image.Image, ref: Image.Image, r: int = 14) -> tuple[int, int]:
    """The integer shift (within r px) that lays alpha `a` best on `ref` (half resolution, then refined)."""
    def score(dx, dy, s):
        sh = ImageChops.offset(a, dx, dy)
        return sum(ImageChops.multiply(sh, ref).resize((ref.width // s, ref.height // s), Image.BOX).getdata())

    best = max(((dx, dy) for dx in range(-r, r + 1, 2) for dy in range(-r, r + 1, 2)), key=lambda d: score(*d, 4))
    return max(((best[0] + i, best[1] + j) for i in (-1, 0, 1) for j in (-1, 0, 1)), key=lambda d: score(*d, 2))


def cut(stretch: str, c: int) -> list[pathlib.Path]:
    src = Image.open(WORK / f"wall_{stretch}_c{c}.png")
    assert src.size == SHEET, src.size
    outs, log = [], {}
    for k, n in enumerate(NAMES):
        x0, y0 = (k % 3) * CELL[0], (k // 3) * CELL[1]
        piece = keyed(src.crop((x0, y0, x0 + CELL[0], y0 + CELL[1])))
        ship = Image.open(REMPART / f"solid_{n}.webp").convert("RGBA")
        ref = ship.getchannel("A").point(lambda v: 255 if v > 128 else 0)
        dx, dy = best_shift(piece.getchannel("A").point(lambda v: 255 if v > 128 else 0), ref)
        piece = ImageChops.offset(piece, dx, dy)
        box = ref.getbbox()
        grown = ref.filter(ImageFilter.MaxFilter(7))
        foot = ref.filter(ImageFilter.MaxFilter(45))
        low = Image.new("L", CELL, 0)
        low.paste(255, (0, box[3] - 110, CELL[0], CELL[1]))
        allow = ImageChops.lighter(grown, ImageChops.multiply(foot, low))
        if stretch == "high" and n in ("corner", "end", "end_mgx", "end_pgy"):
            allow = Image.new("L", CELL, 255)
        allow = allow.filter(ImageFilter.GaussianBlur(1.2))
        a = ImageChops.multiply(piece.getchannel("A"), allow)
        piece.putalpha(a)
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        piece = Image.composite(P.despill(piece.copy()), piece, edge)
        dest = WORK / f"wall_{stretch}_c{c}_{n}.webp"
        piece.save(dest, "WEBP", quality=92, method=6)
        outs.append(dest)
        log[n] = {"shift": [dx, dy]}
    print(json.dumps(log))
    return outs


def apply(stretch: str, c: int) -> None:
    from famille_jour import nuit
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    for n in NAMES:
        day = Image.open(WORK / f"wall_{stretch}_c{c}_{n}.webp").convert("RGBA")
        d = REMPART / f"{stretch}_{n}.webp"
        day.save(d, "WEBP", quality=90, method=6)
        day = Image.open(d).convert("RGBA")
        nuit(day, None).save(REMPART / f"{stretch}_{n}.nuit.webp", "WEBP", quality=80, method=6)
        rel = f"assets/images/village/iso/rempart/{stretch}_{n}"
        prov[f"{rel}.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-54/wall_{stretch}_c{c}.png (image 1: "
                            + ("the six shipped solid pieces" if stretch == "solid" else "the six G8L-54 solid pieces")
                            + " on one magenta sheet, image 2: a crop of the level 12 still)",
            "how": ("G8L-54: the rampart's six pieces repainted on one sheet in the buildings' hand "
                    "(docs/architecture/engine/g8-look/tracks/g8l-54/wall.py, prompt in its PROMPTS), keyed, registered "
                    "on the solid piece, alpha clipped to its outline plus a foot band"
                    + (" (the ends and the corner free: turrets)" if stretch == "high" else "") + ", WebP q90"),
            "model": oai.MODEL,
            "provider": "OpenAI Images API",
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
        }
        prov[f"{rel}.nuit.webp"] = {**prov[f"{rel}.webp"], "derived_from": f"{rel}.webp",
                                    "how": "its night by famille_jour.nuit with no lights, as scripts/iso/nuit_alentours.py, WebP q80"}
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")  # biome formats it after


if __name__ == "__main__":
    cmd, stretch, *rest = sys.argv[1:]
    if cmd == "paint":
        paint(stretch, rest[0], int(rest[1]), *(rest[2:3]))
    elif cmd == "cut":
        cut(stretch, int(rest[0]))
    elif cmd == "apply":
        apply(stretch, int(rest[0]))
