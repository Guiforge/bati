"""G8L-66 on the island's land (content/village/paint/ground/land-lNN.webp, 2 px per dp over AREA).

    stream  The engine's stream course (the `stream` layer, drawn inside the engine's mask only) was painted as near
            black water at every level (median value 29). One OpenAI gpt-image-2.6-sunburst repaint of level 12's
            stream as lit water (sky reflection, ripples, foam on the stones), pasted inside the engine's stream mask
            (G8L-50's flat masks, the same at every level) on all twelve levels, so no level-up changes it.
    brook   Levels 8 to 12 (the arched bridge stands from 8): the brook out of the bridge's basin, taken from the
            farmland world (world66.py, painted under the island too) along world66.BROOK, colour fitted, feathered.
    square  Level 12: the round square and its two arms (pave62's avenue mask) repaved from G8L-62's avenue as worn
            flagstones with joints and moss, a stone kerb, the star inlaid in stone and brass (one repaint).

    U="uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I"
    $U land66.py stream prep | paint <c> | cut <c>
    $U land66.py brook
    $U land66.py square prep | paint <c> | cut <c>
    $U land66.py slits
"""
import json, pathlib, shutil, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-50"), str(HERE.parent / "g8l-55"), str(HERE.parent / "g8l-62")]
import pave55 as P  # noqa: E402
import pave62 as P62  # noqa: E402
import world66 as W  # noqa: E402

GROUND = P.GROUND
WORK = W.WORK
AREA, K = P.AREA, P.K
SC = (360, 240, 1500, 840)  # the stream's crop, area px (x, y, w, h)
SSEND = (2560, 1440)


def stream_mask():
    m = np.asarray(Image.open(P.FLAT / "f12.stream.png").convert("L").resize((P.W, P.H), Image.BOX)) > 127
    return m


def orig(n):
    (WORK / "orig66").mkdir(parents=True, exist_ok=True)
    o = WORK / f"orig66/land-l{n:02d}.webp"
    if not o.exists():
        shutil.copyfile(GROUND / f"land-l{n:02d}.webp", o)
    return np.asarray(Image.open(o).convert("RGBA"), float)


def save(n, rgb, al):
    o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
    Image.fromarray(o, "RGBA").save(GROUND / f"land-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)


STREAM = (
    "Image 1 is the ground of a village seen from above at an angle (an isometric view), a hand-painted gouache "
    "illustration in the manner of a Franco-Belgian comic background: grass, dirt paths and a stream with stone banks "
    "crossing it. The stream's water is painted almost black. Repaint only the water of the stream as clear, lit "
    "running water under a bright sky: grey-blue and slate where it is deep, paler where it catches the pale sky's "
    "reflection, soft light ripples running along the current, small white foam where it breaks round the stones of "
    "its banks and round a few stones in its bed, a little brown of the shallow bed showing at the edges. The stream "
    "keeps exactly its course and width; its stone banks, the grass, the paths and everything else stay exactly as "
    "they are. Same camera, scale, framing and soft light from the upper left; muted palette, the water never "
    "turquoise, never bright blue, never white overall. No person, no object, no text, no border.")
SQUARE = (
    "Image 1 is the heart of a medieval capital seen from above at an angle (an isometric view), a hand-painted "
    "gouache illustration in the manner of a Franco-Belgian comic background: a round square and two avenues paved in "
    "pale flagstones, a compass star in its centre. Make it old real stone: the square and the avenues are worn "
    "dressed flagstones of warm grey and honey limestone, each slab its own tone, with clear dark joints between them, "
    "some slabs cracked or sunk, the edges rounded by wear, moss and tufts of grass in the joints and thicker in the "
    "corners and along the edges; the square and each avenue edged by a kerb of large dark grey stone blocks with "
    "joints, not a painted band. The compass star in the centre is inlaid stone and brass: its eight points cut from "
    "dark and pale stone slabs, thin worn brass strips along their edges, set in a ring of dark red stone slabs with "
    "joints; no flat colour anywhere, everything reads as stone. Keep exactly the place, size and course of the square, "
    "the avenues and the star; keep the grass, the cobbled streets and everything else exactly as it is. Same camera, "
    "scale, framing and soft light from the upper left; muted, low-contrast palette, the stone pale but never white, "
    "the brass dull, never shiny or yellow. No building, no person, no object, no outline, no text.")


def crop_of(img, c):
    x, y, w, h = c
    return img[y : y + h, x : x + w]


def stream(cmd, c=0):
    sx, sy, sw, sh = SC
    if cmd == "prep":
        L = orig(12)
        cr = np.clip(crop_of(L[..., :3], SC), 0, 255).astype(np.uint8)
        Image.fromarray(cr).save(WORK / "st_hint.png")
        Image.fromarray(cr).resize(SSEND, Image.LANCZOS).save(WORK / "st_in.png")
        print("stream prep", cr.shape, int(stream_mask().sum()))
    elif cmd == "paint":
        W.call(WORK / f"st_c{c}.png", STREAM, WORK / "st_in.png", SSEND)
    elif cmd == "cut":
        ref = np.asarray(Image.open(WORK / "st_hint.png").convert("RGB"), float)
        cand = np.asarray(Image.open(WORK / f"st_c{c}.png").convert("RGB").resize((sw, sh), Image.LANCZOS), float)
        cand = P.register(ref, cand)
        # cooled: the day land grade turns a neutral grey-blue teal-green on screen (first stills)
        cand = cand * np.array([0.9, 0.97, 1.12]) + np.array([0, 0, 4.0])
        full = np.zeros((P.H, P.W, 3))
        full[sy : sy + sh, sx : sx + sw] = cand
        m = stream_mask()
        inside = np.zeros_like(m)
        inside[sy + 4 : sy + sh - 4, sx + 4 : sx + sw - 4] = True
        m &= inside
        s = np.clip(nd.gaussian_filter(m.astype(float), 1.2), 0, 1) * nd.binary_dilation(m, iterations=1)
        s = s[..., None]
        for n in range(1, 13):
            L = orig(n)
            save(n, L[..., :3] * (1 - s) + full * s, L[..., 3:4])
            print("stream", n)
        Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"st_c{c}.fit.png")


def brook():
    """Levels 8 to 12: the farmland world's brook laid into the island along world66.BROOK (on the land as it is now)."""
    farm = W.world("farm")
    # world K px per dp over W.BOX -> area px (2 px per dp over AREA): same density, an offset
    ox, oy = (AREA[0] - W.BOX[0]) * K, (AREA[1] - W.BOX[1]) * K
    src = farm[oy : oy + P.H, ox : ox + P.W]
    shape = (P.H, P.W)
    pts = [((x - AREA[0]) * K, (y - AREA[1]) * K) for x, y in W.BROOK]
    m = W.W62.mask_of(lambda d: d.line(pts, fill=255, width=int(2 * 11 * K), joint="curve"), shape)
    s = nd.gaussian_filter(m.astype(float), 5)[..., None]
    for n in range(8, 13):
        L = np.asarray(Image.open(GROUND / f"land-l{n:02d}.webp").convert("RGBA"), float)
        ring = nd.binary_dilation(m, iterations=16) & ~m & (L[..., 3] > 250)
        fit = src.copy()
        for ch in range(3):
            fit[..., ch] += L[..., ch][ring].mean() - src[..., ch][ring].mean()
        a = s * (L[..., 3:4] > 250)
        save(n, L[..., :3] * (1 - a) + fit * a, L[..., 3:4])
        print("brook", n, round(float(a.mean()), 5))


def square(cmd, c=0):
    if cmd == "prep":
        h = Image.open(P62.WORK / "avenue_c0.fit.png").convert("RGB")
        h.save(WORK / "sq_hint.png")
        h.resize(P.SEND, Image.LANCZOS).save(WORK / "sq_in.png")
        print("square prep", h.size)
    elif cmd == "paint":
        W.call(WORK / f"sq_c{c}.png", SQUARE, WORK / "sq_in.png", P.SEND)
    elif cmd == "cut":
        ref = np.asarray(Image.open(WORK / "sq_hint.png").convert("RGB"), float)
        cand = np.asarray(Image.open(WORK / f"sq_c{c}.png").convert("RGB").resize((P.CW, P.CH), Image.LANCZOS), float)
        cand = P.register(ref, cand)
        m = P62.masks()[12]
        av = m[P.CY : P.CY + P.CH, P.CX : P.CX + P.CW]
        for ch in range(3):  # the avenue's mean kept, so it stays the pale cross of 62
            cand[..., ch] += (ref[..., ch][av].mean() - cand[..., ch][av].mean()) * 0.7
        Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"sq_c{c}.fit.png")
        full = np.zeros((P.H, P.W, 3))
        full[P.CY : P.CY + P.CH, P.CX : P.CX + P.CW] = cand
        L = np.asarray(Image.open(GROUND / "land-l12.webp").convert("RGBA"), float)
        rgb, s = P62.paste(L, full, m)
        save(12, rgb, L[..., 3:4])
        print("square", round(float(s.mean()), 4))


def slits():
    """Levels 4 to 12: the thin detached strips of old stone rim at the island's edge (the "black crack across the
    fields" at the top of 7 to 12): alpha thinner than 2 x SLIT px, off the stream, cleared with a soft edge."""
    sm = nd.binary_dilation(stream_mask(), iterations=6)
    disk = np.hypot(*np.mgrid[-SLIT:SLIT + 1, -SLIT:SLIT + 1]) <= SLIT
    for n in range(4, 13):
        L = np.asarray(Image.open(GROUND / f"land-l{n:02d}.webp").convert("RGBA"), float)
        a = L[..., 3] > 40
        body = nd.binary_dilation(nd.binary_opening(a, structure=disk), structure=disk) & a
        thin = a & ~body & ~sm
        cut = np.clip(nd.gaussian_filter(nd.binary_dilation(thin, iterations=2).astype(float), 1.5) * 1.6, 0, 1)
        cut *= ~nd.binary_erosion(body, iterations=3)
        al = L[..., 3:4] * (1 - cut[..., None])
        save(n, L[..., :3], al)
        print("slits", n, int(thin.sum()))


SLIT = 18


def prov():
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-66 (docs/architecture/engine/g8-look/tracks/g8l-66/land66.py):"
    for n in range(1, 13):
        e = p[f"land-l{n:02d}.webp"]
        how = (" the stream's water repainted as lit water from one OpenAI gpt-image-2.6-sunburst repaint of level 12's "
               "stream (prompt STREAM there), registered, pasted inside the engine's stream mask, the same on every level")
        if n >= 8:
            how += "; the arched bridge's brook from world66.py's farmland, colour fitted, feathered"
        if n == 12:
            how += ("; the square and its avenue repaved as worn flagstones with moss and a stone kerb, the star "
                    "inlaid stone and brass, one repaint of G8L-62's avenue (prompt SQUARE there), pasted under its mask")
        e["how"] = e["how"].split(tag)[0] + tag + how
        if "G8L-66" not in e.get("model", ""):
            e["model"] = e.get("model", "") + " + OpenAI gpt-image-2.6-sunburst (G8L-66)"
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "stream":
        stream(a[1], int(a[2]) if len(a) > 2 else 0)
    elif a[0] == "square":
        square(a[1], int(a[2]) if len(a) > 2 else 0)
    elif a[0] == "brook":
        brook()
    elif a[0] == "slits":
        slits()
    elif a[0] == "prov":
        prov()
