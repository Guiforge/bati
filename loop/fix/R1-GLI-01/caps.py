"""R1-GLI-01: the rampart's free ends repainted by FLUX 3 Image as finished gate posts, not ruin stubs.

    python3 -I caps.py paint <stretch> <attempt>   # one FLUX call: the four ends of <stretch> on one magenta sheet
    python3 -I caps.py cut <stretch> <attempt>     # keyed, registered on the shipped end, a review sheet
    python3 -I caps.py apply <stretch> <attempt>   # day and night written to assets/images/village/iso/rempart/
    python3 -I caps.py rough                       # rough_end_mgy: a copy of rough_run_gy (what that cell drew before)
    python3 -I caps.py cost

The four ends (end, end_mgx, end_pgy, and end_mgy, new: end_mgx mirrored, the same wall seen from the other side)
sit on one 1024 x 1280 magenta sheet, each in its 512 x 640 cell at its canvas position, so one call paints them in
one hand. Image 2 is the stretch's corner piece, the square post the caps copy. Cut back as G8L-54's wall.py: keyed
on magenta (G8L-44's measured key), shifted by the integer offset that best lays its alpha on the source end's, the
whole cell kept (a post rises past the stub it replaces), the fringe despilled. Anchors (256, 576) do not move.
Night: famille_jour.nuit with no lights, as nuit_alentours.py and wall.py made the shipped ones. Spend capped at CAP.
"""
import importlib.util, json, os, pathlib, sys, time
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
TRACKS = ROOT / "docs/architecture/engine/g8-look/tracks"
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(TRACKS / "g8l-42")]
import flux  # noqa: E402

_spec = importlib.util.spec_from_file_location("paint44", TRACKS / "g8l-44" / "paint.py")
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

CAP = 3.00  # USD for this issue (2026-11-30)
WORST = 0.11  # one FLUX 3 Image call at match_input, 2K tier
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/r1-gli-01"
SPEND = WORK / "spend.jsonl"
REMPART = ROOT / "assets/images/village/iso/rempart"
NAMES = ["end", "end_mgx", "end_pgy", "end_mgy"]
CELL = (512, 640)
SHEET = (1024, 1280)

COMMON = (
    "Image 1 is a sheet of four separate pieces of one stone castle rampart for an isometric village, each piece "
    "standing alone on flat magenta, hand painted and inked like a Belgian comic, thin broken dark-brown ink lines, "
    "light from the upper left, soft shade on the right faces. Each piece is the free end of a wall where a road "
    "passes through the rampart. Keep every piece exactly in its place, with the same camera, angle, size, height, "
    "thickness, stones, colours, moss, ink and light as image 1, and the same narrow strip of trodden earth and grass "
    "tufts at its foot. ")
PROMPTS = {
    "solid": COMMON + (
        "On each piece, the crumbling stepped stub and the loose fallen stones become one squat square gate post built "
        "of the same weathered grey-brown fieldstone: straight intact corners, a little taller than the wall beside "
        "it, its top a ring of four small square crenels like the square pillar in image 2, its base clean on the "
        "earth strip. The post closes the wall neatly, the wall joins it in one piece. Plain stone only, muted calm "
        "colours. The background stays one flat untextured pure magenta (#FF00FF), no halo, no shadow on the magenta."),
    "high": COMMON + (
        "On each piece, the crumbling stepped stub and the loose fallen stones become a finished end: the wall closes "
        "on a squat round stone turret of the same well dressed grey blocks, a little taller than the wall, with a "
        "carved string course, a ring of crenels and a small conical dark slate roof, like the corner tower in image 2, "
        "its base clean on the earth strip. The turret stands at the free end of each wall: on the top-left piece at its "
        "upper-left end, on the top-right piece at its lower-right end, on the bottom-left piece at its upper-right "
        "end, on the bottom-right piece at its lower-left end. The wall joins it in one piece. Plain stone and slate only, muted calm "
        "colours. The background stays one flat untextured pure magenta (#FF00FF), no halo, no shadow on the magenta."),
}


def spent() -> float:
    return sum(json.loads(l)["cost"] for l in SPEND.read_text().splitlines()) if SPEND.is_file() else 0.0


def source(stretch: str, n: str) -> Image.Image:
    """The shipped end; end_mgy (no art yet) is end_mgx mirrored about the anchor column (x 256 of 512)."""
    if n == "end_mgy":
        return ImageOps.mirror(Image.open(REMPART / f"{stretch}_end_mgx.webp").convert("RGBA"))
    return Image.open(REMPART / f"{stretch}_{n}.webp").convert("RGBA")


def on_magenta(ims: list[Image.Image], size) -> Image.Image:
    out = Image.new("RGBA", size, (255, 0, 255, 255))
    for k, im in enumerate(ims):
        out.alpha_composite(im, ((k % 2) * CELL[0], (k // 2) * CELL[1]))
    return out.convert("RGB")


def paint(stretch: str, attempt: int) -> None:
    if spent() + WORST > CAP:
        sys.exit(f"STOP: {spent():.3f} $ spent, next call up to {WORST} $, cap {CAP} $")
    WORK.mkdir(parents=True, exist_ok=True)
    i1, i2 = WORK / f"in_{stretch}.png", WORK / f"in_{stretch}_corner.png"
    on_magenta([source(stretch, n) for n in NAMES], SHEET).save(i1)
    on_magenta([Image.open(REMPART / f"{stretch}_corner.webp").convert("RGBA")], CELL).save(i2)
    if not os.environ.get("BFL_API_KEY"):  # the worktree has no .env; the main checkout's holds the key
        for line in (ROOT.parent / "bati-engine" / ".env").read_text().splitlines():
            if line.startswith("BFL_API_KEY="):
                os.environ["BFL_API_KEY"] = line.split("=", 1)[1].strip().strip("\"'")
    out, submitted, t = WORK / f"caps_{stretch}_a{attempt}.png", [], time.time()
    ok = flux.generate(slug=f"r1-gli-01-{stretch}-a{attempt}", prompt=PROMPTS[stretch], out=out, width=SHEET[0],
                       height=SHEET[1], quality=95, references=(i1, i2), attempts=1, submitted_log=submitted,
                       endpoint=flux.ENDPOINT, extra={"resolution": "match_input"})
    cost = sum(float(s.get("cost") or 0) for s in submitted) / 100  # BFL bills in credits, 1 credit = 0.01 $
    with SPEND.open("a") as fh:
        fh.write(json.dumps({"stretch": stretch, "attempt": attempt, "ok": ok, "cost": round(cost, 4),
                             "seconds": round(time.time() - t, 1), "out": str(out)}) + "\n")
    print(f"{stretch} a{attempt}: {'ok' if ok else 'FAILED'}, {cost:.3f} $, total {spent():.3f} / {CAP} $")


def best_shift(a: Image.Image, ref: Image.Image, r: int = 16) -> tuple[int, int]:
    def score(dx, dy, s):
        sh = ImageChops.offset(a, dx, dy)
        return sum(ImageChops.multiply(sh, ref).resize((ref.width // s, ref.height // s), Image.BOX).getdata())

    best = max(((dx, dy) for dx in range(-r, r + 1, 2) for dy in range(-r, r + 1, 2)), key=lambda d: score(*d, 4))
    return max(((best[0] + i, best[1] + j) for i in (-1, 0, 1) for j in (-1, 0, 1)), key=lambda d: score(*d, 2))


def cut(stretch: str, attempt: int) -> None:
    src = Image.open(WORK / f"caps_{stretch}_a{attempt}.png").convert("RGB")
    assert src.size == SHEET, src.size
    review = Image.new("RGB", (CELL[0] * 4, CELL[1] * 2), (110, 130, 100))
    log = {}
    for k, n in enumerate(NAMES):
        x0, y0 = (k % 2) * CELL[0], (k // 2) * CELL[1]
        piece = P.key(src.crop((x0, y0, x0 + CELL[0], y0 + CELL[1])))
        old = source(stretch, n)
        ref = old.getchannel("A").point(lambda v: 255 if v > 128 else 0)
        dx, dy = best_shift(piece.getchannel("A").point(lambda v: 255 if v > 128 else 0), ref)
        piece = ImageChops.offset(piece, dx, dy)
        a = piece.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        piece = Image.composite(P.despill(piece.copy()), piece, edge)
        piece.save(WORK / f"caps_{stretch}_a{attempt}_{n}.webp", "WEBP", quality=92, method=6)
        review.paste(old, (k * CELL[0], 0), old)
        review.paste(piece, (k * CELL[0], CELL[1]), piece)
        log[n] = {"shift": [dx, dy], "bbox_old": ref.getbbox(), "bbox_new": a.point(lambda v: 255 if v > 128 else 0).getbbox()}
    d = ImageDraw.Draw(review)
    for k in range(4):
        d.line([(k * CELL[0], 0), (k * CELL[0], CELL[1] * 2)], fill=(0, 0, 0))
        d.line([(k * CELL[0] + 256, 576 - 6), (k * CELL[0] + 256, 576 + 6)], fill=(255, 0, 0))
        d.line([(k * CELL[0] + 256, CELL[1] + 570), (k * CELL[0] + 256, CELL[1] + 582)], fill=(255, 0, 0))
    review.save(WORK / f"review_{stretch}_a{attempt}.png")
    print(json.dumps(log))


def apply(stretch: str, attempt: int) -> None:
    from famille_jour import nuit
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    meta = json.loads((WORK / f"caps_{stretch}_a{attempt}.json").read_text())  # flux.generate's sidecar
    for n in NAMES:
        d = REMPART / f"{stretch}_{n}.webp"
        Image.open(WORK / f"caps_{stretch}_a{attempt}_{n}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        nuit(Image.open(d).convert("RGBA"), None).save(REMPART / f"{stretch}_{n}.nuit.webp", "WEBP", quality=80, method=6)
        rel = f"assets/images/village/iso/rempart/{stretch}_{n}"
        prov[f"{rel}.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/r1-gli-01/caps_{stretch}_a{attempt}.png (image 1: the shipped "
                            f"{stretch} ends, end_mgx mirrored for end_mgy, on one magenta sheet; image 2: the shipped "
                            f"{stretch} corner on magenta)",
            "how": ("R1-GLI-01: the rampart's free ends repainted as finished gate posts at the road openings "
                    "(loop/fix/R1-GLI-01/caps.py, prompt in its PROMPTS), keyed on magenta, registered on the shipped "
                    "end, WebP q90"),
            "model": meta["model"],
            "provider": meta["provider"],
            "licence": meta["licence"],
            "signed_original": meta["signed_original"],
            "prompt": meta["prompt"],
            "generated": meta["generated"],
        }
        prov[f"{rel}.nuit.webp"] = {
            "derived_from": f"{rel}.webp",
            "how": "its night by famille_jour.nuit with no lights, as scripts/iso/nuit_alentours.py, WebP q80",
            "model": meta["model"],
            "provider": meta["provider"],
            "licence": meta["licence"],
        }
    prov_path.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")


def rough() -> None:
    """rough_end_mgy: the rough stretch keeps its ruin ends; its new end_mgy is what that cell drew before (run_gy)."""
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    for suffix in (".webp", ".nuit.webp"):
        src = REMPART / f"rough_run_gy{suffix}"
        (REMPART / f"rough_end_mgy{suffix}").write_bytes(src.read_bytes())
        prov[f"assets/images/village/iso/rempart/rough_end_mgy{suffix}"] = {
            **prov[f"assets/images/village/iso/rempart/rough_run_gy{suffix}"],
            "derived_from": f"assets/images/village/iso/rempart/rough_run_gy{suffix}",
            "how": "R1-GLI-01: a byte copy of rough_run_gy, what the rough wall drew on that cell before end_mgy existed "
                   "(loop/fix/R1-GLI-01/caps.py rough)",
        }
    prov_path.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd, *args = sys.argv[1:]
    if cmd == "cost":
        print(f"{spent():.4f} $ of {CAP} $")
    elif cmd == "rough":
        rough()
    else:
        {"paint": paint, "cut": cut, "apply": apply}[cmd](args[0], int(args[1]))
