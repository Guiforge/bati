"""G8L-66 sheets from stills.sh's PNGs: vs-NN-<light>.jpg (kit 14 left, this build right, at the kit's width),
heart-12-<light>.jpg (the kit's heart crop beside the same crop of this build at full 3x), climb-day.jpg (1 to 12 by
day, 360 px a level, title block cut off), and every still as level-NN-<light>.jpg q85. The PNGs are removed."""
import pathlib, sys

import cv2
import numpy as np
from PIL import Image

o, kit = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
pngs = sorted(o.glob("level-*.png"))
for p in pngs:
    im = Image.open(p).convert("RGB")
    name = p.stem
    k = kit / f"{name}.jpg"
    if k.exists():
        ki = Image.open(k).convert("RGB")
        mine = im.resize((ki.width, round(im.height * ki.width / im.width)), Image.LANCZOS)
        out = Image.new("RGB", (ki.width * 2 + 12, max(ki.height, mine.height)), (0, 0, 0))
        out.paste(ki, (0, 0))
        out.paste(mine, (ki.width + 12, 0))
        out.save(o / f"vs-{name[6:]}.jpg", quality=85)
    if name.startswith("level-12-"):
        light = name.split("-")[-1]
        hk = kit / f"heart-12-{light}.jpg"
        if hk.exists():
            h = np.asarray(Image.open(hk).convert("RGB"))
            kfull = np.asarray(Image.open(kit / f"{name}.jpg").convert("RGB").resize(im.size, Image.LANCZOS))
            s = 4
            r = cv2.matchTemplate(cv2.resize(kfull, None, fx=1 / s, fy=1 / s), cv2.resize(h, None, fx=1 / s, fy=1 / s),
                                  cv2.TM_CCOEFF_NORMED)
            _, score, _, (x, y) = cv2.minMaxLoc(r)
            x, y = x * s, y * s
            crop = im.crop((x, y, x + h.shape[1], y + h.shape[0]))
            out = Image.new("RGB", (h.shape[1] * 2 + 12, h.shape[0]), (0, 0, 0))
            out.paste(Image.fromarray(h), (0, 0))
            out.paste(crop, (h.shape[1] + 12, 0))
            out.save(o / f"heart-12-{light}.jpg", quality=85)
            crop.save(o / f"heart-12-{light}-new.jpg", quality=90)
            print("heart", light, (x, y), round(score, 3))
days = [o / f"level-{n:02d}-day.png" for n in range(1, 13)]
if all(d.exists() for d in days):
    ims = [Image.open(d).convert("RGB") for d in days]
    ims = [i.crop((0, 0, i.width, int(i.height * 0.66))).resize((360, int(360 * i.height * 0.66 / i.width))) for i in ims]
    strip = Image.new("RGB", (6 * 368 - 8, 2 * (ims[0].height + 8) - 8), (0, 0, 0))
    for k, i in enumerate(ims):
        strip.paste(i, ((k % 6) * 368, (k // 6) * (ims[0].height + 8)))
    strip.save(o / "climb-day.jpg", quality=86)
keep = {f"level-{n:02d}-{l}" for n in (3, 4, 5, 6, 7, 9, 10, 12) for l in ("day", "night")}
for p in pngs:
    if p.stem in keep:
        Image.open(p).convert("RGB").save(p.with_suffix(".jpg"), quality=85)
    p.unlink()
