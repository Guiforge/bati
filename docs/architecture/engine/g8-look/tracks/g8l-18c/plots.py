"""G8L-18c: close-ups of the 9 plots from render.sh's island boxes, one sheet per plot, levels across, day over night.

    python3 -I plots.py <set> [<set2>]   # sheets in the art-loop cache; with two sets, set over set2 per light
"""
import pathlib, sys
from PIL import Image

C = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-18c"
# plot: map dp centre of the footprint, first level, half width and half height of the close-up (dp)
PLOTS = {
    "new-farm": ((-132, 66), 3, 130, 95),
    "new-windmill": ((-168, -84), 4, 130, 110),
    "new-wizard_tower": ((216, -72), 4, 110, 110),
    "new-observatory": ((192, 216), 7, 120, 100),
    "new-champion_arena": ((-48, -132), 9, 150, 115),
    "old-farm": ((-252, 126), 3, 120, 90),
    "old-wizard_tower": ((360, 216), 4, 100, 75),
    "old-observatory": ((-216, -12), 7, 110, 80),
    "old-champion_arena": ((-288, 300), 9, 130, 95),
}
X0, Y0, K = -660, -330, 2


def crop(s: str, n: int, light: str, c, hw, hh) -> Image.Image | None:
    f = C / s / f"island-{n}-{light}.png"
    if not f.exists():
        return None
    x, y = (c[0] - X0) * K, (c[1] - Y0) * K
    return Image.open(f).convert("RGB").crop((int(x - hw * K), int(y - hh * K), int(x + hw * K), int(y + hh * K)))


def main() -> None:
    sets = sys.argv[1:]
    for name, (c, first, hw, hh) in PLOTS.items():
        levels = list(range(first, 13))
        rows = [(s, l) for l in ("day", "night") for s in sets]
        w, h = 2 * hw * K, 2 * hh * K
        sheet = Image.new("RGB", (w * len(levels), h * len(rows)), "black")
        for j, (s, l) in enumerate(rows):
            for i, n in enumerate(levels):
                im = crop(s, n, l, c, hw, hh)
                if im:
                    sheet.paste(im, (i * w, j * h))
        out = C / f"sheet-{'-'.join(sets)}-{name}.png"
        sheet.save(out)
        print(out)


if __name__ == "__main__":
    main()
