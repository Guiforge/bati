"""G8L-30: close-ups of each paint-list plot from render.sh's island boxes (2 px per dp), levels across.

    python3 -I plots.py <set> [<set2>] [--light day|night]   # one sheet per plot in the art-loop cache, set over set2
"""
import pathlib, sys
from PIL import Image

C = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-30"
P = lambda gx, gy: (24 * (gx - gy), 12 * (gx + gy))
# plot: map dp centre, levels to show, half width and half height (dp)
PLOTS = {
    "camp": (P(10, 9), [1, 2, 3], 190, 120),
    "tent": (P(4, 9), [1, 3, 6, 12], 90, 70),
    "dummy": (P(4.5, 1.5), [1, 3, 6, 12], 80, 60),
    "well": (P(8.5, 9.5), [1, 3, 6, 12], 80, 60),
    "old-well": (P(7.5, 14.5), [1, 2, 3, 6, 12], 110, 70),
    "farm": (P(-1, 3.5), [3, 4, 6, 12], 110, 80),
    "quarry": (P(7, 0), [3, 4, 6, 12], 90, 70),
    "tower": (P(4.5, -5.5), [4, 5, 6, 12], 90, 80),
    "old-tower": (P(1.5, -7.5), [4, 6, 12], 80, 60),
    "grove": (P(1, -5), [5, 6, 9, 12], 90, 70),
    "square": (P(-2.5, -3.5), [5, 9, 10, 12], 120, 80),
}
X0, Y0, K = -660, -330, 2


def crop(s, n, light, c, hw, hh):
    f = C / s / f"island-{n}-{light}.png"
    if not f.exists():
        return None
    x, y = (c[0] - X0) * K, (c[1] - Y0) * K
    return Image.open(f).convert("RGB").crop((int(x - hw * K), int(y - hh * K), int(x + hw * K), int(y + hh * K)))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    light = sys.argv[sys.argv.index("--light") + 1] if "--light" in sys.argv else "day"
    sets = [a for a in args if a not in ("day", "night")]
    only = [a for a in sets if a in PLOTS]
    sets = [a for a in sets if a not in PLOTS]
    for name, (c, levels, hw, hh) in PLOTS.items():
        if only and name not in only:
            continue
        w, h = 2 * hw * K, 2 * hh * K
        sheet = Image.new("RGB", (w * len(levels), h * len(sets)), "black")
        for j, s in enumerate(sets):
            for i, n in enumerate(levels):
                im = crop(s, n, light, c, hw, hh)
                if im:
                    sheet.paste(im, (i * w, j * h))
        out = C / f"sheet-{'-'.join(sets)}-{name}-{light}.png"
        sheet.save(out)
        print(out)


if __name__ == "__main__":
    main()
