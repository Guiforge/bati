"""G8L-55: the countryside of levels 4 to 12, crisp, and ripe from level 7. G8L-50's world tiles were painted at 1 px
per dp and drawn at about 2 (a "beige chequerboard enlarged"). Here the two tile rows round the island (BOX of
world50.py) are repainted at about 1.7 px per dp by OpenAI gpt-image-2.6-sunburst, in two overlapping halves (top, bottom),
from G8L-50's tiles as the layout: the same hedged fields, woods and stream, crisp, with varied furrows, a few haystacks
and one small far farm with its track. That is the base (`.t4-8`, levels 4 to 6). Each half is then edited once more
into the ripe fields of levels 7 to 12 (`.t7-12`, which replaces `.t9-12`): the same land, the fields golden or
ploughed. Inside every island of the era the input is blanked (it is never seen). Pasted back registered, colour fitted
to G8L-50's tiles (mean and spread over the world), the halves cross-faded over their overlap, and faded into the old
rows 0 and 3 over the last 60 dp.

    U="uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I"
    $U fields55.py prep                 # WORK/f_<half>_in.png, from the current .t4-8 tiles
    $U fields55.py paint base <half> <c>
    $U fields55.py paint ripe <half> <c>  # from the kept base candidate of that half (WORK/f_<half>_base.png)
    $U fields55.py keep base <half> <c>   # WORK/f_<half>_base.png = that candidate registered at 1 px per 0.5 dp
    $U fields55.py keep ripe <half> <c>
    $U fields55.py cut                  # the six tiles of rows 1 and 2, .t4-8 and .t7-12, provenance
"""
import json, pathlib, shutil, sys, time

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-50")]
import world50 as W50  # noqa: E402

ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-55"
SOL = ROOT / "assets/images/village/iso/sol"
BOX = W50.BOX  # x, y, w, h in dp: rows 1 and 2 of the world tiles
K = 2
HALF = {"top": (BOX[1], 1048), "bottom": (BOX[1] + BOX[3] - 1049, 1049)}  # y0, h in dp; overlap 100 dp
SEND = (2944, 1744)  # the largest size openai_loop's 3 $ batch reservation lets through, ~1.66 px per dp
SESSION, CAP = "g8l-55", 2.5
LEDGER = HERE / "ledger.jsonl"
EDGE = 60  # dp, the fade into rows 0 and 3

KEEP = ("Keep exactly the layout of image 1: every field, hedgerow, wood, tree clump and the stream stay where they "
        "are, at the same size; only the painting gets finer. ")
STYLE = ("One hand-painted gouache illustration in the manner of a Franco-Belgian comic background, seen from above at "
         "an angle (an isometric view, the top of the picture is farther away), soft light from the upper left. Crisp "
         "and detailed like the village it surrounds, but calmer: a muted, desaturated palette of olive, khaki, ochre "
         "and umber, low contrast, no saturated green, no pure yellow. No building other than the one small farm, no "
         "person, no animal, no text, no border, no vignette, no haze.")
BASE = (
    "Image 1 is the countryside around a village, painted blurry at a low resolution; the soft blank middle is where "
    "the village will be laid later. Repaint it as a sharp, finely detailed painting. " + KEEP +
    "Each field gets its own texture: soft furrows running in different directions from field to field, stubble, "
    "rough grazing meadow, a fallow patch; low dark green hedgerows with small trees along the field edges; a few round "
    "haystacks in two or three fields; near the top, one small far farmstead (a farmhouse and a barn with grey roofs, "
    "tiny at this distance) with a pale dirt track winding to it between the fields. The stream keeps exactly its "
    "course with narrow earth banks and reeds. In the soft blank middle simply carry the fields and meadow on. " + STYLE)
RIPE = (
    "Image 1 is the countryside around a village in early summer. Show the same land at harvest time, a season later. "
    "Keep exactly everything that is not a field: the hedgerows, woods, tree clumps, the stream, the farm and its "
    "track stay identical, same place, same size. The cultivated fields ripen: most become muted golden wheat with "
    "fine rows and a soft sheen, some are freshly ploughed brown earth with clear furrows, one or two are cut stubble "
    "with round haystacks; the rough meadows stay green-olive. The wheat is a calm, dusty straw gold, quieter than the "
    "village, never bright yellow. " + STYLE)


def prep():
    for half, (y0, h) in HALF.items():
        src = W50.mosaic(".t4-8")[y0 - BOX[1] : y0 - BOX[1] + h]
        al = [W50.land(n)[..., 3][y0 - BOX[1] : y0 - BOX[1] + h] > 127 for n in range(4, 13)]
        inner = nd.binary_erosion(np.logical_and.reduce(al), iterations=12)
        keep = (~inner).astype(float)
        fill = src.reshape(-1, 3)[keep.ravel() > 0].mean(0) * np.ones_like(src)
        for sig in (200, 80, 30):
            den = nd.gaussian_filter(keep, sig)[..., None]
            f = nd.gaussian_filter(src * keep[..., None], (sig, sig, 0)) / np.maximum(den, 1e-6)
            t = np.clip(den / 0.1, 0, 1)
            fill = f * t + fill * (1 - t)
        s = nd.gaussian_filter(inner.astype(float), 6)[..., None]
        hint = np.clip(src * (1 - s) + fill * s, 0, 255).astype(np.uint8)
        Image.fromarray(hint).save(WORK / f"f_{half}_hint.png")
        Image.fromarray(hint).resize(SEND, Image.LANCZOS).save(WORK / f"f_{half}_in.png")
        print("prep", half, "blank share", round(float(inner.mean()), 3))


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def paint(kind, half, c):
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai
    # oai's cap reads the pessimistic reservation (0.58 $/MP); this round's cap is on the real cost (about 0.035 $/MP)
    oai.SESSION, oai.LEDGER, oai.PROV, oai.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", 50
    if spent() + 0.5 > CAP:
        sys.exit(f"cap: {spent():.3f} $ spent of {CAP} $")
    out = WORK / f"f_{half}_{kind}_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    src = WORK / (f"f_{half}_in.png" if kind == "base" else f"f_{half}_base_send.png")
    t = time.time()
    oai.call(out, BASE if kind == "base" else RIPE, [src], f"{SEND[0]}x{SEND[1]}", "high", "low")
    print(json.dumps({"kind": kind, "half": half, "c": c, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def register(ref, cand):
    import cv2
    g = lambda a: cv2.GaussianBlur(a, (0, 0), 4)
    gray = lambda a: cv2.cvtColor(a.astype(np.float32), cv2.COLOR_RGB2GRAY)
    m = np.eye(2, 3, dtype=np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6)
    _, m = cv2.findTransformECC(g(gray(ref)), g(gray(cand)), m, cv2.MOTION_AFFINE, crit, None, 5)
    print("register", np.round(m, 4).tolist())
    h, w = ref.shape[:2]
    return cv2.warpAffine(cand.astype(np.float32), m, (w, h), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP,
                          borderMode=cv2.BORDER_REFLECT).astype(float)


def keep(kind, half, c):
    """The candidate registered onto its input at K px per dp, colour fitted to G8L-50's tiles over the unblanked world."""
    y0, h = HALF[half]
    w = BOX[2]
    ref_src = WORK / (f"f_{half}_hint.png" if kind == "base" else f"f_{half}_base.png")
    ref = np.asarray(Image.open(ref_src).convert("RGB").resize((w * K, h * K), Image.LANCZOS), float)
    cand = np.asarray(Image.open(WORK / f"f_{half}_{kind}_c{c}.png").convert("RGB").resize((w * K, h * K), Image.LANCZOS), float)
    cand = register(ref, cand)
    hint = np.asarray(Image.open(WORK / f"f_{half}_hint.png").convert("RGB").resize((w * K, h * K), Image.LANCZOS), float)
    if kind == "base":  # take the old tiles' colours, so the island's rim and the haze still meet the same land
        for ch in range(3):
            cand[..., ch] = hint[..., ch].mean() + (cand[..., ch] - cand[..., ch].mean()) * min(
                1.25, hint[..., ch].std() / cand[..., ch].std() * 1.15)
    else:  # the wheat pushed warmer: the off-island grade (decor-recede keeps 72 % of saturation) and the haze ate it
        y = (cand @ [0.299, 0.587, 0.114])[..., None]
        gold = np.clip((cand[..., 0] - cand[..., 2] - 30) / 30, 0, 1) * np.clip((y[..., 0] - 90) / 30, 0, 1)
        g = gold[..., None]
        cand = (y + (cand - y) * (1 + 0.45 * g)) * (1 + 0.08 * g)
    out = np.clip(cand, 0, 255).astype(np.uint8)
    Image.fromarray(out).save(WORK / f"f_{half}_{kind}.png")
    if kind == "base":
        Image.fromarray(out).resize(SEND, Image.LANCZOS).save(WORK / f"f_{half}_base_send.png")
    print("kept", kind, half, c)


def assemble(kind):
    """Both halves of one kind over BOX at K px per dp, cross-faded over the overlap."""
    w, h = BOX[2] * K, BOX[3] * K
    out = np.zeros((h, w, 3))
    wt = np.zeros((h, 1, 1))
    for half, (y0, hh) in HALF.items():
        img = np.asarray(Image.open(WORK / f"f_{half}_{kind}.png").convert("RGB"), float)
        r0 = (y0 - BOX[1]) * K
        ramp = np.ones(hh * K)
        ov = 100 * K
        if half == "top":
            ramp[-ov:] = np.linspace(1, 0, ov)
        else:
            ramp[:ov] = np.linspace(0, 1, ov)
        out[r0 : r0 + hh * K] += img * ramp[:, None, None]
        wt[r0 : r0 + hh * K, 0, 0] += ramp
    return out / np.maximum(wt, 1e-6)


def cut():
    old = W50.mosaic(".t4-8")  # 1 px per dp
    bx, by, bw, bh = BOX
    yy = np.arange(bh * K) / K
    edge = np.clip(np.minimum(yy, bh - yy) / EDGE, 0, 1)[:, None, None]  # fade into rows 0 and 3
    big_old = np.asarray(Image.fromarray(old.astype(np.uint8)).resize((bw * K, bh * K), Image.LANCZOS), float)
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    tag = "; G8L-55 (docs/architecture/engine/g8-look/tracks/g8l-55/fields55.py)"
    for kind, variant in (("base", ".t4-8"), ("ripe", ".t7-12")):
        img = assemble(kind) * edge + big_old * (1 - edge)
        for t, (tx, ty) in W50.TILES.items():
            dst = SOL / f"{t}{variant}.webp"
            src = SOL / f"{t}.t4-8.webp"
            tw, th = Image.open(src).size
            x0, y0 = (tx - bx) * K, (ty - by) * K
            crop = Image.fromarray(np.clip(img[y0 : y0 + W50.TILE_DP[1] * K, x0 : x0 + W50.TILE_DP[0] * K], 0, 255).astype(np.uint8))
            crop.resize((tw, th), Image.LANCZOS).save(dst, "WEBP", quality=88, method=6)
            k4, key = f"assets/images/village/iso/sol/{t}.t4-8.webp", f"assets/images/village/iso/sol/{dst.name}"
            e = dict(prov[k4]) if kind == "ripe" else prov[k4]
            e["how"] = e["how"].split(tag)[0].split("G8L-50: a copy of")[-1] + (
                f"{tag}: repainted at about 1.7 px per dp by OpenAI gpt-image-2.6-sunburst in two overlapping halves from "
                "G8L-50's tiles as the layout (crisp fields, haystacks, a far farm and its track)" + (
                    ", then edited into the ripe fields of levels 7 to 12 (wheat, ploughland, stubble)" if kind == "ripe" else "") +
                ", registered, colour fitted, cross-faded, faded into rows 0 and 3 over 60 dp, WebP q88")
            if "G8L-55" not in e["model"]:
                e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-55)"
            prov[key] = e
            print("wrote", dst.name)
    # rows 0 and 3 have no ripe painting: their .t7-12 is the .t4-8 file (they were copies already)
    for f in sorted(SOL.glob("terrain_[03]?.t9-12.webp")):
        dst = SOL / f.name.replace(".t9-12.", ".t7-12.")
        shutil.copyfile(SOL / f.name.replace(".t9-12.", ".t4-8."), dst)
        k4 = f"assets/images/village/iso/sol/{f.name.replace('.t9-12.', '.t4-8.')}"
        prov[f"assets/images/village/iso/sol/{dst.name}"] = {
            **prov[k4], "how": "G8L-55: a copy of " + f.name.replace(".t9-12.", ".t4-8.") + "; " + prov[k4]["how"]}
    for f in sorted(SOL.glob("terrain_??.t9-12*.webp")):
        prov.pop(f"assets/images/village/iso/sol/{f.name}", None)
        f.unlink()
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    {"prep": prep, "paint": lambda: paint(a[1], a[2], int(a[3])), "keep": lambda: keep(a[1], a[2], int(a[3])),
     "cut": cut}[a[0]]()
