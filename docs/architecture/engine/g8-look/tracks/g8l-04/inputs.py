"""G8L-04: the Klein input for the road paint, and road masks to check a paint against.

    python3 inputs.py <pieces.json> <spike dir> <out dir>
<pieces.json> comes from dump-roads.ts.txt (rename to .ts, run with npx tsx). Lays the level 12 road bands, flat light brown, and the paved square, grey
checkers, on the spike's painted meadow (paints/stage12_a1_c0.png), over the spike's box at 2 px per dp: the same
recipe as the spike's roadson input, on the G8L-04 geometry. Writes roads-on-ground.png, mask-l01/06/12.png (the
road looks' bands) and paving-l12.png (the paved square's stones).
"""
import json, pathlib, re, sys
from PIL import Image, ImageDraw

PIECES, SPIKE, OUT = (pathlib.Path(a) for a in sys.argv[1:4])
BX = json.loads((SPIKE / "out" / "ground-r2-box.json").read_text())["bounds_dp"]
SIZE = (1712, 1760)
BAND, SQUARE = (206, 182, 138), (196, 176, 140)
STONE = {"joints": (150, 146, 138), "light": (176, 172, 162), "dark": (118, 114, 108)}


def px(x: float, y: float) -> tuple[float, float]:
    return ((x - BX["x"]) * 2, (y - BX["y"]) * 2)


def polys(d: str) -> list[list[tuple[float, float]]]:
    """M..L..Z polygons, and the square's M..Q..T..Z quadratic spline flattened to 8 steps a segment."""
    out = []
    for sub in re.findall(r"M([^Z]*)Z", d):
        toks = re.findall(r"([MLQT])?(-?[\d.]+),(-?[\d.]+)", "M" + sub)
        pts, cur, ctrl, cmd = [], None, None, "M"
        i = 0
        while i < len(toks):
            c, x, y = toks[i]
            cmd = c or cmd
            p = (float(x), float(y))
            if cmd in "ML":
                pts.append(p); cur = p; ctrl = None; i += 1
            elif cmd == "Q":
                end = (float(toks[i + 1][1]), float(toks[i + 1][2]))
                pts += [quad(cur, p, end, t / 8) for t in range(1, 9)]
                ctrl, cur = p, end; i += 2
            else:  # T: the control mirrors the last one through the current point
                ctrl = (2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1])
                pts += [quad(cur, ctrl, p, t / 8) for t in range(1, 9)]
                cur = p; i += 1
        out.append([px(*q) for q in pts])
    return out


def quad(a, c, b, t):
    return ((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1])


def draw(level: str, into: Image.Image, mask: bool) -> None:
    g = ImageDraw.Draw(into)
    pieces = json.loads(PIECES.read_text())[level]
    for p in pieces:
        if p["kind"] in ("earth", "stones", "paving", "square"):
            for poly in polys(p["d"]):
                g.polygon(poly, fill=255 if mask else (SQUARE if p["kind"] == "square" else BAND))
    for p in pieces:
        if p["kind"] == "pavingStones":
            for k in ("joints", "light", "dark"):
                for poly in polys(p["d"] if k == "joints" else p[k]):
                    g.polygon(poly, fill=255 if mask else STONE[k], outline=None if mask else (92, 88, 82))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    ground = Image.open(SPIKE / "paints" / "stage12_a1_c0.png").convert("RGB")
    draw("12", ground, False)
    ground.save(OUT / "roads-on-ground.png")
    for level in ("1", "6", "12"):
        m = Image.new("L", SIZE, 0)
        draw(level, m, True)
        m.save(OUT / f"mask-l{int(level):02d}.png")
    paving = Image.new("L", SIZE, 0)
    g = ImageDraw.Draw(paving)
    for p in json.loads(PIECES.read_text())["12"]:
        if p["kind"] == "pavingStones":
            for poly in polys(p["d"]):
                g.polygon(poly, fill=255)
    paving.save(OUT / "paving-l12.png")
