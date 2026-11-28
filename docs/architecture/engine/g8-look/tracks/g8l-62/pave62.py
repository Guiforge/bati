"""G8L-62: the stone town at 10, the capital's avenue at 12.

    level 10  every inner street and the round square cobbled (G8L-55's level 12 paving, pave55.py's candidate 0,
              moved down from 12 to 10); 11 the same
    level 12  the round square and its two arms to the gates (the east gate's street and the south street past the
              monument) repaved as a grand avenue of pale dressed flagstones with darker kerbs, a gilded compass star
              inlaid in the square: one OpenAI gpt-image-2.6-sunburst repaint of the cobbled heart, pasted under the
              avenue's mask only (the other streets stay cobbled)

Works on the land on disk (content/.../land-lNN.webp, originals kept in WORK/orig62 on the first run), so G8L-55's rim
and every later pass are kept. Then night56.py cut re-derives the nights.

    U="uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I"
    $U pave62.py prep            # WORK/avenue_in.png, WORK/avenue_masks.png
    $U pave62.py paint <c>       # one call
    $U pave62.py cut <c>         # land-l10 .. land-l12, provenance
"""
import json, pathlib, shutil, sys, time

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-55")]
import pave55 as P  # noqa: E402

ROOT = P.ROOT
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-62"
W55 = P.WORK
GROUND = P.GROUND
SESSION, CAP = "g8l-62", 4.0
LEDGER = HERE / "ledger.jsonl"
SOUTH = P.proj(12.5, 19.5)  # roads' south exit, past the monument
ARM = 30  # dp, half width of the corridor that picks an avenue arm out of the walked bands
FEATHER = 4


def crop():
    m = np.zeros((P.H, P.W), bool)
    m[P.CY : P.CY + P.CH, P.CX : P.CX + P.CW] = True
    return m


def masks():
    """{10: every inner street and the square, 12: the avenue (the square and its two arms to the gates)}."""
    m55 = P.masks()
    streets = m55[12] | nd.binary_dilation(P.square(), iterations=3)
    arms = (P.corridor(P.SQUARE_C, P.GATE, ARM) | P.corridor(P.SQUARE_C, SOUTH, ARM)) & P.band(12) & crop()
    avenue = nd.binary_dilation(arms, iterations=3) | nd.binary_dilation(P.square(), iterations=3)
    return {10: streets, 12: avenue}


def prep():
    WORK.mkdir(parents=True, exist_ok=True)
    c = Image.open(W55 / "pave_c0.fit.png").convert("RGB")
    c.save(WORK / "avenue_hint.png")
    c.resize(P.SEND, Image.LANCZOS).save(WORK / "avenue_in.png")
    m = masks()
    v = np.asarray(c).copy()
    for n, col in ((10, (0, 160, 255)), (12, (255, 200, 0))):
        e = m[n][P.CY : P.CY + P.CH, P.CX : P.CX + P.CW]
        v[e & ~nd.binary_erosion(e, iterations=2)] = col
    Image.fromarray(v).save(WORK / "avenue_masks.png")
    print("prep", {n: int(x.sum()) for n, x in m.items()})


PROMPT = (
    "Image 1 is the ground of a medieval town seen from above at an angle (an isometric view), a hand-painted gouache "
    "illustration in the manner of a Franco-Belgian comic background: grass, cobbled streets and a round cobbled "
    "square. This is now the capital: repave the round square and every street with large dressed flagstones of pale "
    "warm limestone, cream-grey and honey, laid in neat courses across the street, each street edged on both sides by a "
    "kerb of darker grey stone, the joints fine and dark, worn a little smoother down the middle. In the centre of the "
    "round square, a large inlaid compass star of gilded bronze, eight points, worn old gold, set in a ring of dark red "
    "stone, and a second outer ring of the dark kerb stone round the square. Each street keeps exactly its course and "
    "width; the square keeps exactly its place and size. Keep the grass, the stream and everything else exactly as it "
    "is. Same camera, scale, framing and soft light from the upper left; muted, low-contrast palette, the stone pale but "
    "never white, the gold dull and warm, never shiny or yellow. No building, no person, no object, no outline, no text.")


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def paint(c):
    out = WORK / f"avenue_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.3 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", 50
    t = time.time()
    O.call(out, PROMPT, [WORK / "avenue_in.png"], f"{P.SEND[0]}x{P.SEND[1]}", "high", "low")
    print(json.dumps({"c": c, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def paste(L, full, m):
    S = np.clip(nd.gaussian_filter(m.astype(float), FEATHER), 0, 1) * m
    S = np.maximum(S, nd.gaussian_filter(nd.binary_erosion(m, iterations=FEATHER).astype(float), FEATHER / 2))
    S *= L[..., 3] > 250
    return L[..., :3] * (1 - S[..., None]) + full * S[..., None], S


def cut(c):
    (WORK / "orig62").mkdir(exist_ok=True)
    for n in range(10, 13):
        o = WORK / f"orig62/land-l{n:02d}.webp"
        if not o.exists():
            shutil.copyfile(GROUND / f"land-l{n:02d}.webp", o)
    ref = np.asarray(Image.open(WORK / "avenue_hint.png").convert("RGB"), float)
    cand = np.asarray(Image.open(WORK / f"avenue_c{c}.png").convert("RGB").resize((P.CW, P.CH), Image.LANCZOS), float)
    cand = P.register(ref, cand)
    m = masks()
    # the flagstones kept paler than the cobbles but pulled a little toward them, so the avenue reads and still belongs
    av = m[12][P.CY : P.CY + P.CH, P.CX : P.CX + P.CW]
    for ch in range(3):
        cm, rm = cand[..., ch][av].mean(), ref[..., ch][av].mean()
        cand[..., ch] += (rm * 1.18 - cm) * 0.5
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"avenue_c{c}.fit.png")
    cob = np.zeros((P.H, P.W, 3))
    cob[P.CY : P.CY + P.CH, P.CX : P.CX + P.CW] = np.asarray(Image.open(W55 / "pave_c0.fit.png").convert("RGB"), float)
    ave = np.zeros((P.H, P.W, 3))
    ave[P.CY : P.CY + P.CH, P.CX : P.CX + P.CW] = cand
    for n in range(10, 13):
        L = np.asarray(Image.open(WORK / f"orig62/land-l{n:02d}.webp").convert("RGBA"), float)
        rgb, s10 = paste(L, cob, m[10])
        if n == 12:
            rgb, s12 = paste(np.dstack([rgb, L[..., 3]]), ave, m[12])
        al = L[..., 3:4]
        o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(GROUND / f"land-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)
        print("paved", n, round(float(s10.mean()), 4), round(float(s12.mean()), 4) if n == 12 else "")
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-62 (docs/architecture/engine/g8-look/tracks/g8l-62/pave62.py):"
    for n in range(10, 13):
        e = p[f"land-l{n:02d}.webp"]
        e["how"] = e["how"].split(tag)[0] + tag + (
            " every inner street and the round square cobbled from G8L-55's level 12 paving (pave55.py candidate 0)" + (
                f", then the square and its two arms to the gates repaved as an avenue of pale dressed flagstones with a "
                f"gilded compass star, from one OpenAI gpt-image-2.6-sunburst repaint of the cobbled heart (candidate {c}, "
                f"prompt in pave62.py), registered, pasted under the avenue's mask" if n == 12 else "") +
            f", feathered {FEATHER} px")
        if "G8L-62" not in e.get("model", "") and n == 12:
            e["model"] = e.get("model", "") + " + OpenAI gpt-image-2.6-sunburst (G8L-62)"
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    {"prep": prep, "paint": lambda: paint(int(a[1])), "cut": lambda: cut(int(a[1]))}[a[0]]()
