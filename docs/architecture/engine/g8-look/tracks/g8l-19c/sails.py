"""G8L-19c: the windmill's night sails graded like the mill they turn on (the judge: "salmon at night", a blue canvas
on the solid mill). Each stage's night sails are its day sails times the per-channel ratio of the mill's own night to
day painting, read on the mill's darker half (its lit windows left out), then VEIL: the canvas faces away from the lit
windows, so it sits darker than the mill's average and cooler. No paid call.

    python3 -I sails.py
"""
import json, pathlib, time
from PIL import Image, ImageStat

ROOT = pathlib.Path(__file__).resolve().parents[6]
DIR = ROOT / "content/village/buildings/windmill"


VEIL = (0.58, 0.6, 0.7)


def ratio(stage: str) -> tuple[float, float, float]:
    day = Image.open(DIR / f"{stage}.jour.webp").convert("RGBA")
    night = Image.open(DIR / f"{stage}.nuit.webp").convert("RGBA")
    # the mill's opaque pixels whose night is not lit (a lit window is warmer and brighter than its day)
    mask = Image.new("L", day.size, 0)
    dp, np_, mp = day.load(), night.load(), mask.load()
    for y in range(0, day.height, 2):
        for x in range(0, day.width, 2):
            d, n = dp[x, y], np_[x, y]
            if d[3] > 200 and n[3] > 200 and sum(n[:3]) < sum(d[:3]):
                mp[x, y] = 255
    sd = ImageStat.Stat(day.convert("RGB"), mask).mean
    sn = ImageStat.Stat(night.convert("RGB"), mask).mean
    return tuple(min(1.0, n / max(1.0, d)) for d, n in zip(sd, sn))


def main() -> None:
    prov_path = DIR / "provenance.json"
    prov = json.loads(prov_path.read_text())
    for stage in ("rough", "solid", "grand", "legendary", "mythic"):
        src = DIR / "elements" / f"sails_{stage}.jour.webp"
        if not src.exists():
            continue
        k = tuple(a * b for a, b in zip(ratio(stage), VEIL))
        day = Image.open(src).convert("RGBA")
        r, g, b, a = day.split()
        out = Image.merge("RGBA", (r.point(lambda v: round(v * k[0])), g.point(lambda v: round(v * k[1])),
                                   b.point(lambda v: round(v * k[2])), a))
        out.save(DIR / "elements" / f"sails_{stage}.nuit.webp", "WEBP", quality=90, method=6)
        key = f"content/village/buildings/windmill/elements/sails_{stage}.nuit.webp"
        if key in prov:
            prov[key]["how"] = (f"its day sails times the mill's own night-to-day ratio per channel ({k[0]:.2f}, {k[1]:.2f}, "
                                f"{k[2]:.2f}), by docs/architecture/engine/g8-look/tracks/g8l-19c/sails.py "
                                f"({time.strftime('%Y-%m-%d')}), no FLUX")
        print(stage, [round(v, 2) for v in k])
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
