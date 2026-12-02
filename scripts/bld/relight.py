#!/usr/bin/env python3
"""G8L-05a: the night of a building sprite keeps the lights its day painting already has. No FLUX, 0 $, rerunnable.

    python3 -I scripts/bld/relight.py            # rebuild every content/village/buildings/*/<stage>.nuit.webp and the two lanterns
    python3 -I scripts/bld/relight.py --count    # the same, and print how many lit pixels each sprite kept
    python3 -I scripts/bld/relight.py well       # only these building folders (no lanterns)

famille_jour.nuit grades every pixel, so a pane, a fire or a lantern painted lit by day ended at about half its value.
Here the warm, saturated, bright pixels that stand above their surroundings (an emissive key, from the G8 night spike's
emissive.py) are taken from the day painting instead of the grade, a little hotter, with a small halo of the family's
warm light (famille_jour LUEUR) on the paint right around them. A sprite with no such pixel is the plain grade, byte
for byte. The source is always the shipped day sprite (<stage>.jour.webp), never the night it replaces, so a rerun
gives the same bytes, and the alpha is asserted identical to the shipped night's: silhouettes and tap masks do not move.

G8L-05b adds two lights. Every building stage takes a warm rim from its ground pool (the skirt's pool, under the
stage anchor): the day colours times the family's warm light, falling off from the anchor, so the lower walls read lit
from the ground. And the windows and doorways of hand.json (`pane_`, `doorway_` or `opening_<stage>_<n>`) keep the
shipped night under soft discs around each point: those pixels are a Klein repaint pasted there once
(docs/architecture/engine/g8-look/tracks/g8l-05b/paint.py), and a rerun must not grade them away.
"""

import json
import math
import pathlib
import re
import subprocess
import sys

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parents[1] / d) for d in ("iso", "bld")]
from famille_jour import HALO, HALO_PX, LUEUR, nuit  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageMath, ImageStat  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
STADES = ["rough", "solid", "grand", "legendary", "mythic"]
LANTERNES = [f"assets/images/village/iso/accessoires/lanterne_{n}" for n in (1, 2)]
GAIN = 1.15  # a kept light reads a little hotter than by day: the night around it is darker
HALO_GAIN = 2.0  # a pane's blurred key is faint; capped at HALO so a big fire never throws a spotlight
SAT = (0.45, 0.65)  # day saturation from no light to all light: a fire, a lit pane
SAT_VERRE = (0.20, 0.35)  # a lantern's glass is painted pale amber, and is the only warm thing on the sprite
RIM = 0.45  # the pool's light on the paint at its heart, as a share of day colour x LUEUR
RIM_RX, RIM_RY = 0.24, 0.16  # the rim's reach (Gaussian sigma) across and up the sprite, as fractions of its width
# G8L-15: the trophies with no window and no fire stayed dark blue by night; their rim is this many times stronger.
SOMBRES = {"champion_arena": 2.2, "fountain": 2.2, "well": 2.2}
# G8L-16: night stages whose pale painted floors read as white halos: pale, unsaturated paint is darkened and warmed
CREME = {("champion_arena", "mythic"), ("well", "legendary"), ("well", "mythic"), ("fountain", "grand")}
CREME_V, CREME_S = 0.55, 0.30  # above this value and under this saturation, a pixel is cream
CREME_TINT = (0.80, 0.70, 0.56)  # what a cream pixel is multiplied by: darker, warmer
# G8L-16: the lit windows carry the night: inside each lit opening's disc the warm, bright paint is lifted toward
# LUEUR (lighten, so a rerun does not stack), and a bloom of BLOOM x the disc radius spreads on the wall around it
LIFT, BLOOM, BLOOM_GAIN = 1.0, 3.2, 2.6
COEUR = (255, 226, 168)  # the heart of a lit pane: hotter than LUEUR, never white
RIM_UP = 0.10  # its heart stands this far above the anchor (fractions of the width): walls, more than the ground plate
# Finishing lot: stages whose magic glows are cool (green fire, runes, a luminous pool, a crystal vein), which the warm
# key grades to dull blue. Each is kept lit from the day painting inside hand-drawn boxes (canvas px) where its hue band
# (degrees), saturation and value ramps (fractions) hold, with a halo of its own mean colour. shortcut: boxes by hand,
# not an authored emissive mask; repaint the stage and they must be redrawn.
FROIDS = {
    ("druid_grove", "mythic"): {"teinte": (60, 200), "sat": (0.10, 0.22), "val": (0.45, 0.60),
                                "zones": [(275, 520, 345, 615), (615, 520, 690, 615), (415, 865, 525, 945), (100, 640, 800, 1060)]},
    # fun lot: a list holds several glows; the gold vein round the crystals (bright saturated yellow, a band cle() misses:
    # it stands no brighter than the rock round it) is kept lit too
    ("quarry", "mythic"): [{"teinte": (120, 230), "sat": (0.05, 0.12), "val": (0.57, 0.70), "zones": [(400, 585, 705, 800)]},
                           {"teinte": (38, 60), "sat": (0.45, 0.60), "val": (0.65, 0.78), "zones": [(400, 585, 705, 800)], "fin": True}],
}
# Fun lot: soft glows painted over a stage's night where its glow has no colour of its own to key on (the quarry's crystals
# are pale cream-grey like the rock round them): ellipses (canvas px: centre, radii), screened in their colour at `gain`.
# shortcut: placed by hand on the painting; repaint the stage and they must be moved.
HALOS = {
    ("quarry", "mythic"): [(462, 664, 96, 72, (140, 220, 255), 1.0), (640, 776, 52, 62, (140, 220, 255), 0.95)],
}
POINT = re.compile(r"^(pane|doorway|opening)_(rough|solid|grand|legendary|mythic)_\d+$")
DISC = {"pane": 0.030, "doorway": 0.045, "opening": 0.10}  # a lit opening's disc radius (a window, a door, an open shed front), as a fraction of the sprite width
VISIBLE = 30  # lit pixels (key at half or more) for a sprite to count as gaining a visible light
GRADE = "its night, graded offline by scripts/bld/integrate.py (famille_jour.nuit, no FLUX)."
RELIT_05A = ("its night, rebuilt offline from the shipped day sprite by scripts/bld/relight.py: famille_jour.nuit, then the"
             " day painting's own lights (fires, lit panes, lanterns) kept by an emissive key with a small warm halo, alpha"
             " identical, no FLUX.")
RELIT = ("its night, rebuilt offline from the shipped day sprite by scripts/bld/relight.py: famille_jour.nuit, the"
         " day painting's own lights (fires, lit panes, lanterns) kept by an emissive key with a small warm halo, and a"
         " warm rim from the ground pool at the stage anchor; alpha identical, no FLUX.")
KLEIN = (" Its lit windows and doorways are a flux-3-image-klein night repaint pasted only under soft discs around the"
         " hand.json pane_/doorway_ points of the stage (G8L-05b, docs/architecture/engine/g8-look/tracks/g8l-05b),"
         " candidate {c} of attempt {a}, prompt in paint.py; alpha identical.")


def rampe(lo: float, hi: float):
    """A 0-255 lookup: 0 at or under `lo`, 255 at or over `hi` (both as fractions of 255), linear between."""
    return lambda v: round(255 * min(1, max(0, (v / 255 - lo) / (hi - lo))))


def cle(jour: Image.Image, sat: tuple[float, float] = SAT) -> Image.Image:
    """L, 0-255: how much a day pixel is a light source. shortcut: a colour key, so sunlit straw or ochre that stands
    out can pass; an authored emissive mask registered on the painting replaces it when one exists."""
    h, s, v = jour.convert("RGB").convert("HSV").split()
    a = jour.getchannel("A").point(lambda x: 255 if x > 200 else 0)
    # the mean value of the opaque paint around the pixel (25 px box), so a light must stand above its own wall
    n, d = ImageChops.multiply(v, a).filter(ImageFilter.BoxBlur(12)), a.filter(ImageFilter.BoxBlur(12))
    autour = ImageMath.lambda_eval(lambda e: e["convert"](e["min"](e["n"] * 255 / e["max"](e["d"], 1), 255), "L"), n=n, d=d)
    chaud = h.point(lambda x: 255 if 12 <= x * 360 / 255 <= 52 else 0)  # amber to yellow
    k = a
    for f in (s.point(rampe(*sat)), v.point(rampe(0.62, 0.77)),
              ImageChops.subtract(v, autour).point(rampe(0.10, 0.22)), chaud):
        k = ImageChops.multiply(k, f)
    k = k.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))  # drop speckles
    return k.filter(ImageFilter.GaussianBlur(0.8))


def cle_froide(jour: Image.Image, f: dict) -> Image.Image:
    """L, 0-255: the cool glow of a FROIDS entry, inside its boxes only."""
    h, s, v = jour.convert("RGB").convert("HSV").split()
    zones = Image.new("L", jour.size, 0)
    for z in f["zones"]:
        ImageDraw.Draw(zones).rectangle(z, fill=255)
    k = ImageChops.multiply(jour.getchannel("A").point(lambda x: 255 if x > 200 else 0), zones)
    for m in (h.point(lambda x: 255 if f["teinte"][0] <= x * 360 / 255 <= f["teinte"][1] else 0),
              s.point(rampe(*f["sat"])), v.point(rampe(*f["val"]))):
        k = ImageChops.multiply(k, m)
    if not f.get("fin"):  # a thin glow (a vein's 2 px seams) is all speckle to the opening
        k = k.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))  # drop speckles
    return k.filter(ImageFilter.GaussianBlur(0.8))


def bord(jour: Image.Image, ancre: tuple[int, int], gain: float = 1.0) -> Image.Image:
    """RGB to add: the day colours lit by the ground pool at `ancre`, a Gaussian RIM_RX by RIM_RY of the width."""
    w, h = jour.size
    sx, sy = RIM_RX * w, RIM_RY * w
    g = Image.radial_gradient("L").point(lambda d: min(255, round(255 * RIM * gain * math.exp(-0.5 * (d / 128 * 3) ** 2))))
    f = Image.new("L", (w, h), 0)
    f.paste(g.resize((round(6 * sx), round(6 * sy))), (round(ancre[0] - 3 * sx), round(ancre[1] - RIM_UP * w - 3 * sy)))
    lit = ImageChops.multiply(jour.convert("RGB"), Image.new("RGB", (w, h), LUEUR))
    return ImageChops.multiply(lit, Image.merge("RGB", (f, f, f)))


def disques(size: tuple[int, int], points: list[tuple[str, int, int]]) -> Image.Image:
    """L, 0-255: soft discs around the lit openings, DISC[kind] of the width, feathered over their outer third."""
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    for kind, x, y in points:
        r = DISC[kind] * size[0] * 0.7
        d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return m.filter(ImageFilter.GaussianBlur(DISC["pane"] * size[0] * 0.3))


def rallumer(jour: Image.Image, sat: tuple[float, float] = SAT, ancre: tuple[int, int] | None = None,
             gain: float = 1.0, froid: dict | list[dict] | None = None, halos: list | None = None) -> Image.Image:
    """The night of a day sprite (RGBA): the family's grade, with the day's own lights kept, and the pool's rim when
    `ancre` (the stage anchor, where the pool stands) is given, and the cool glows of a FROIDS entry `froid`. Same alpha."""
    jour = jour.convert("RGBA")
    base = nuit(jour, None)
    if ancre is not None:
        base = Image.merge("RGBA", (*ImageChops.add(base.convert("RGB"), bord(jour, ancre, gain)).split(), jour.getchannel("A")))
    rgb = base.convert("RGB")
    froids = [froid] if isinstance(froid, dict) else (froid or [])
    for k, lueur in [(cle(jour, sat), LUEUR)] + [(cle_froide(jour, f), None) for f in froids]:
        if k.point(lambda x: 255 if x >= 128 else 0).getbbox() is None:
            continue  # nothing lit by day in this band: the plain grade (and the rim)
        lueur = lueur or tuple(round(c) for c in ImageStat.Stat(jour.convert("RGB"), k).mean)  # the glow's own colour
        rgb = Image.composite(jour.convert("RGB").point(lambda x: min(255, round(x * GAIN))), rgb, k)
        halo = k.filter(ImageFilter.GaussianBlur(HALO_PX)).point(lambda x: min(round(255 * HALO), round(x * HALO_GAIN)))
        rgb = Image.composite(ImageChops.screen(rgb, Image.new("RGB", rgb.size, lueur)), rgb, halo)
    for cx, cy, rx, ry, couleur, g in halos or []:
        f = Image.new("L", rgb.size, 0)
        f.paste(Image.radial_gradient("L").point(lambda d: round(255 * g * max(0.0, 1 - d / 128) ** 1.6)).resize((2 * rx, 2 * ry)),
                (cx - rx, cy - ry))
        rgb = Image.composite(ImageChops.screen(rgb, Image.new("RGB", rgb.size, couleur)), rgb, f)
    out = rgb.convert("RGBA")
    out.putalpha(jour.getchannel("A"))
    return out


def allumes(jour: Image.Image, sat: tuple[float, float] = SAT) -> int:
    """How many pixels the key keeps lit (half or more): the measure of a visible light."""
    return cle(jour.convert("RGBA"), sat).point(lambda x: 255 if x >= 128 else 0).histogram()[255]


def stade_de(nuit_path: pathlib.Path) -> tuple[tuple[int, int] | None, list[tuple[str, int, int]]]:
    """A building stage's anchor (building.json) and lit openings (hand.json); (None, []) for anything else."""
    stage = nuit_path.name.split(".")[0]
    bld, hand = nuit_path.parent / "building.json", nuit_path.parent / "hand.json"
    if stage not in STADES or not bld.exists():
        return None, []
    ancre = json.loads(bld.read_text()).get("stages", {}).get(stage, {}).get("anchor")
    pts = json.loads(hand.read_text())["points"] if hand.exists() else {}
    ouv = [(m[1], *pts[n]) for n in sorted(pts) if (m := POINT.match(n)) and m[2] == stage]
    return (tuple(ancre) if ancre else None), ouv


def fenetres(nuit_img: Image.Image, points: list[tuple[str, int, int]]) -> Image.Image:
    """The lit openings made to carry the night: their warm bright paint lifted toward LUEUR, then a bloom on the wall
    around each. Lighten only, so running it twice gives about the same picture; RGB only, the alpha is the caller's."""
    rgb = nuit_img.convert("RGB")
    h, s_, v = rgb.convert("HSV").split()
    chaud = h.point(lambda x: 255 if 10 <= x * 360 / 255 <= 55 else 0)
    cle_ = ImageChops.multiply(ImageChops.multiply(chaud, v.point(rampe(0.25, 0.55))), s_.point(rampe(0.2, 0.45)))
    cle_ = ImageChops.multiply(cle_, disques(rgb.size, points))
    lueur = Image.new("RGB", rgb.size, LUEUR)
    lift = ImageChops.multiply(lueur, Image.merge("RGB", [cle_.point(lambda x: round(x * LIFT))] * 3))
    rgb = ImageChops.lighter(rgb, lift)
    coeur = ImageChops.multiply(Image.new("RGB", rgb.size, COEUR),
                                Image.merge("RGB", [cle_.point(lambda x: round(255 * (x / 255) ** 2))] * 3))
    rgb = ImageChops.lighter(rgb, coeur)
    r = max(1, round(DISC["pane"] * rgb.width * BLOOM))
    halo = cle_.filter(ImageFilter.GaussianBlur(r)).point(lambda x: min(200, round(x * BLOOM_GAIN * 3)))
    rgb = Image.composite(ImageChops.screen(rgb, lueur), rgb, halo)
    out = rgb.convert("RGBA")
    out.putalpha(nuit_img.getchannel("A"))
    return out


def creme(nuit_img: Image.Image) -> Image.Image:
    """Pale, unsaturated night paint (a cream floor lit by the rim) darkened and warmed, so no white sits on the ground."""
    rgb = nuit_img.convert("RGB")
    _, s_, v = rgb.convert("HSV").split()
    m = ImageChops.multiply(v.point(rampe(CREME_V, CREME_V + 0.12)), s_.point(lambda x: 255 if x / 255 < CREME_S else 0))
    m = m.filter(ImageFilter.GaussianBlur(1.2))
    warm = ImageChops.multiply(rgb, Image.new("RGB", rgb.size, tuple(round(255 * c) for c in CREME_TINT)))
    out = Image.composite(warm, rgb, m).convert("RGBA")
    out.putalpha(nuit_img.getchannel("A"))
    return out


def ecrire(jour_path: pathlib.Path, nuit_path: pathlib.Path, comme_avant: bool = True,
           sat: tuple[float, float] = SAT) -> Image.Image:
    """Rebuild one night file from its day file. Its alpha is the day sprite's, and with `comme_avant` the shipped
    night's too, byte for byte (a re-integration of a new painting moves the silhouette on purpose). With
    `comme_avant`, the shipped night is kept under the discs of the stage's lit openings (the pasted repaint)."""
    jour = Image.open(jour_path).convert("RGBA")
    avant_im = Image.open(nuit_path).convert("RGBA") if comme_avant and nuit_path.exists() else None
    avant = avant_im.getchannel("A").tobytes() if avant_im else None
    ancre, ouv = stade_de(nuit_path)
    out = rallumer(jour, sat, ancre, SOMBRES.get(nuit_path.parent.name, 1.0),
                   FROIDS.get((nuit_path.parent.name, nuit_path.name.split(".")[0])),
                   HALOS.get((nuit_path.parent.name, nuit_path.name.split(".")[0])))
    if avant_im and ouv:
        # shortcut: the pasted panes are re-read from the lossy WebP, so each rerun re-encodes them once more; keep
        # the Klein paints next to the content if reruns ever become routine
        out = Image.composite(avant_im, out, disques(out.size, ouv))
        out.putalpha(jour.getchannel("A"))
    if ouv:
        out = fenetres(out, ouv)
    if (nuit_path.parent.name, nuit_path.name.split(".")[0]) in CREME:
        out = creme(out)
    out.putalpha(jour.getchannel("A"))
    out.save(nuit_path, "WEBP", quality=90, method=6)
    apres = Image.open(nuit_path).getchannel("A").tobytes()
    assert apres == jour.getchannel("A").tobytes(), f"{nuit_path}: alpha differs from its day sprite"
    assert avant is None or apres == avant, f"{nuit_path}: alpha differs from the shipped night"
    return jour


def how(ancien: str) -> str:
    """The night sentence of an entry swapped for the relight's, keeping what follows it (the edge notes)."""
    for phrase in (GRADE, RELIT_05A, RELIT):
        if ancien.startswith(phrase):
            return RELIT + ancien[len(phrase):]
    return RELIT


def main() -> None:
    from integrate import ecrire_json  # integrate imports this module: the writer stays one

    compter = "--count" in sys.argv[1:]
    seuls = {a for a in sys.argv[1:] if not a.startswith("--")}  # building folders to rebuild; none means all
    ledger_path = ROOT / "scripts/provenance.json"
    ledger = json.loads(ledger_path.read_text())
    for d in sorted((ROOT / "content/village/buildings").iterdir()):
        prov_path = d / "provenance.json"
        if not prov_path.exists() or (seuls and d.name not in seuls):
            continue
        prov = json.loads(prov_path.read_text())
        vus = {}
        for s in STADES:
            if (d / f"{s}.jour.webp").exists():
                vus[s] = allumes(ecrire(d / f"{s}.jour.webp", d / f"{s}.nuit.webp"))
                k = f"content/village/buildings/{d.name}/{s}.nuit.webp"
                prov[k]["how"] = how(prov[k]["how"])
                ledger[k] = prov[k]  # the ledger mirrors the folder, as npm run content merges it
        ecrire_json(prov_path, dict(sorted(prov.items())))
        if compter:
            print(d.name, " ".join(f"{s}={n}{'*' if n >= VISIBLE else ''}" for s, n in vus.items()))
    for base in [] if seuls else LANTERNES:
        n = allumes(ecrire(ROOT / f"{base}.webp", ROOT / f"{base}.nuit.webp", sat=SAT_VERRE), SAT_VERRE)
        ledger[f"{base}.nuit.webp"]["how"] = (
            "the night: the day file rebuilt by scripts/bld/relight.py (famille_jour.nuit, then the painted glass kept"
            " lit by an emissive key with a small warm halo, alpha identical), no FLUX call; the painting is the day"
            " file's")
        if compter:
            print(base.rsplit("/", 1)[1], n)
    # written as npm run content writes it (tools/engine/provenance.ts provenanceText): indented, then Biome
    r = subprocess.run([str(ROOT / "node_modules/.bin/biome"), "check", "--write", f"--stdin-file-path={ledger_path}"],
                       input=json.dumps(ledger, indent=2, ensure_ascii=False), capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0 and r.stdout, f"biome failed on {ledger_path}: {r.stderr}{r.stdout}"
    ledger_path.write_text(r.stdout)


if __name__ == "__main__":
    main()
