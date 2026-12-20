"""PR4 item 2: the armory and archery range legendary stages lost their roof (rising read as a ruin).
Roof collage from the neighbouring stage, no paint call, alpha of the result = alpha of the stage or the pasted roof.
Reads the stage paintings at BASE (before this track), writes them in place. Run from the repo root."""
import io
import subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE = "840732a1e"
DIR = "content/village/buildings"


def at_base(path):
    return Image.open(io.BytesIO(subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{path}"]))).convert("RGBA")


def armory(light):
    """Mythic's two plank roofs, down one storey (115 px) onto the legendary walls, and the tower wall between them."""
    a = at_base(f"{DIR}/armory/legendary.{light}.webp")
    b = at_base(f"{DIR}/armory/mythic.{light}.webp")
    left = [(175, 450), (265, 398), (440, 312), (460, 315), (535, 478), (360, 545), (330, 540), (175, 470)]
    right = [(530, 478), (560, 400), (600, 350), (625, 352), (690, 365), (780, 460), (775, 480), (610, 545), (530, 495)]
    gap = [(488, 392), (548, 392), (548, 485), (505, 485)]  # hides the spear tips of the back rack
    m = Image.new("L", b.size, 0)
    ImageDraw.Draw(m).polygon(left, fill=255)
    ImageDraw.Draw(m).polygon(right, fill=255)
    m = Image.composite(b.split()[3], Image.new("L", b.size, 0), m).filter(ImageFilter.GaussianBlur(0.8))
    g = Image.new("L", b.size, 0)
    ImageDraw.Draw(g).polygon(gap, fill=255)
    g = g.filter(ImageFilter.GaussianBlur(4))
    b.putalpha(Image.fromarray(np.maximum(np.array(m), np.array(g))))
    sh = Image.new("RGBA", a.size, (0, 0, 0, 0))
    sh.paste(b, (0, 115))
    a.alpha_composite(sh)
    return a


def archery(light):
    """Grand's shingle slope, affine-warped onto the legendary's broken gable (same orientation)."""
    a = at_base(f"{DIR}/archery_range/legendary.{light}.webp")
    g = at_base(f"{DIR}/archery_range/grand.{light}.webp")
    src = [(158, 597), (572, 453), (642, 522)]  # ridge left, ridge right, eave right
    dst = [(194, 415), (468, 313), (557, 412)]
    (ax, ay), (bx, by), (cx, cy) = src
    quad = [(ax, ay), (bx, by), (cx, cy), (ax + cx - bx, ay + cy - by)]
    mx, my = sum(x for x, _ in quad) / 4, sum(y for _, y in quad) / 4
    quad = [(mx + (x - mx) * 1.06, my + (y - my) * 1.06) for x, y in quad]  # keeps the ink outline
    m = Image.new("L", g.size, 0)
    ImageDraw.Draw(m).polygon(quad, fill=255)
    g.putalpha(Image.fromarray(np.minimum(np.array(m), np.array(g.split()[3]))))
    coef = np.linalg.solve(np.array([[x, y, 1] for x, y in dst]), np.array(src))
    w = g.transform(a.size, Image.AFFINE, tuple(coef[:, 0]) + tuple(coef[:, 1]), resample=Image.BICUBIC)
    a.alpha_composite(w)
    return a


for light in ["jour", "nuit"]:
    armory(light).save(f"{DIR}/armory/legendary.{light}.webp", quality=90, method=6)
    archery(light).save(f"{DIR}/archery_range/legendary.{light}.webp", quality=90, method=6)
