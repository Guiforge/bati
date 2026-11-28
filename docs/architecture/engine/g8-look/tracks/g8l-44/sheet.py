"""G8L-44: the choice sheets, one per building and one for all eight at once. Nothing is swapped in for good.

    ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp python3 -I sheet.py <building>|all

Per candidate: the cut (paint.py) toned by the one light (tools/engine/trophy-light.ts's oneLight, the family measured
on today's day paintings, so the candidate is drawn as the game would draw it), written over the lit copy the level 12
village draws for that building, then the level 12 day still (`png --view app --ui scrims --state max`) and the cover
(tools/engine/cover.ts coverAt: the share of each trophy's pixels a later sprite paints over) taken, and the shipped
bytes put back (checked by hash). The rule-B upgrades (armory, barn, observatory, watchtower): the CLI village claims
no base, so at level 12 it draws their grand stage; every render here patches their generated modules for its length
(the base clauses dropped, so the ladder reaches the mythic as the app does once the upgrade is claimed at 10 or more),
then puts the bytes back (checked). Before that fix the barn, observatory and watchtower rows showed the grand. Out: tracks/g8l-44/<building>.png,
all-in-village.png, measures.json.
"""
import hashlib, json, os, pathlib, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache" / "bati-art-loop" / "iso" / "g8l-44"
TMP = pathlib.Path(os.environ.get("TMPDIR", "/tmp")) / "g8l44"
LIT = ROOT / "content" / "village" / "generated" / "lit"
SRC = ROOT / "content" / "village" / "buildings"
GREEN = (92, 112, 64)
BG = (24, 24, 28)

# (label, cut file) per building, in the order of IDEAS (paint.py); attempt numbers are the kept ones
PICKS: dict[str, list[tuple[str, str]]] = {
    "quarry": [("1 monumental crane", "quarry_a1_i0"), ("2 the great block", "quarry_a3_i1"),
               ("3 masons' gate", "quarry_a1_i2")],
    "watchtower": [("1 banners, wider crown", "watchtower_a1_i0"), ("2 bronze beacon cupola", "watchtower_a1_i1"),
                   ("3 shield hoarding", "watchtower_a1_i2")],
    "druid_grove": [("1 white-gold bloom", "druid_grove_a1_i0"), ("2 golden henge", "druid_grove_a2_i1"),
                    ("3 pink bloom, banners", "druid_grove_a1_i2")],
    "wizard_tower": [("1 stained-glass dome", "wizard_tower_a2_i0"), ("2 balconies, verdigris", "wizard_tower_a1_i1"),
                     ("3 bridged, bronze roofs", "wizard_tower_a1_i2")],
    "observatory": [("1 gilded brass dome", "observatory_a1_i0"), ("2 stained-glass wing", "observatory_a2_i1"),
                    ("3 verdigris dome, banners", "observatory_a2_i2")],
    "barn": [("1 gilded roof, rooster", "barn_a1_i0"), ("2 red and gilt hall", "barn_a1_i1"),
             ("3 verdigris, bell", "barn_a1_i2")],
    "farm": [("1 two golden stalks", "farm_a3_i0"), ("2 gilded windmill", "farm_a2_i1"),
             ("3 harvest crown", "farm_a1_i2")],
    "armory": [("1 giant bronze helm", "armory_a1_i0"), ("2 gilded shield crest", "armory_a1_i1"),
               ("3 keep, lion banner", "armory_a1_i2")],
    "campfire": [("1 bronze brazier, lions", "campfire_a1_i0"), ("2 cauldron on tripod", "campfire_a1_i1"),
                 ("3 heroes' pyre, torches", "campfire_a1_i2")],
}
# the summary sheet: one candidate per building (index into PICKS)
BEST = {"quarry": 1, "watchtower": 1, "druid_grove": 0, "wizard_tower": 0, "observatory": 0, "barn": 0, "farm": 1,
        "armory": 0}
RULE_B = ("armory", "barn", "observatory", "watchtower")  # tier 3: the mythic needs a claimed base the CLI never passes
GEN = ROOT / "content" / "village" / "generated" / "buildings"

LIGHT_TS = """
const fs = await import('node:fs'); const path = await import('node:path'); const { execFileSync } = await import('node:child_process');
const L = await import('./tools/engine/trophy-light.ts');
const pairs = JSON.parse(process.argv[1]); const light = process.argv[2];
const codec = 'tools/render/codec.mjs';
const work = fs.mkdtempSync(path.join(process.env.TMPDIR, 'g8l44-lit-'));
const jobs = L.litJobs().filter((j) => j.light === light && !j.piece);
const all = [...jobs.map((j) => j.source), ...pairs.map((p) => p[0])];
execFileSync(process.execPath, [codec, 'decode', work, ...all.flatMap((f, i) => [f, String(i)])]);
const img = (i) => { const b = fs.readFileSync(path.join(work, i + '.rgba')); return { head: b.subarray(0, 8), w: b.readUInt32BE(0), data: new Uint8Array(b.subarray(8)) }; };
const family = L.familyOf(jobs.map((_, i) => { const im = img(i); return L.measure(im.data, im.w); }));
const files = pairs.map((_, k) => { const i = jobs.length + k; const im = img(i);
  L.oneLight(im.data, im.w, L.measure(im.data, im.w), family, light, true);
  const f = path.join(work, i + '.rgba'); fs.writeFileSync(f, Buffer.concat([im.head, Buffer.from(im.data)])); return f; });
execFileSync(process.execPath, [codec, 'webp-lossy', '90', work, ...files]);
pairs.forEach((p, k) => fs.copyFileSync(path.join(work, (jobs.length + k) + '.webp'), p[1]));
fs.rmSync(work, { recursive: true, force: true });
console.log(JSON.stringify({ family }));
"""

MEASURE_TS = """
const { coverAt } = await import('./tools/engine/cover.ts');
const { sceneOf } = await import('./tools/engine/scene-cmd.ts');
const cam = await import('./src/engine/core/camera.ts').then((m) => m.frameScene ? m : m.default);
const R = await import('./tools/engine/png/resolve.ts').then((m) => m.PHONE_AREA ? m : m.default);
const content = await import('./content/village/generated/index.node.ts').then((m) => m.mapMeta ? m : m.default);
const scene = sceneOf({ n: 12, light: 'day', quality: 'standard', day: 1 });
const zoom = cam.frameScene(cam.openingBox(scene), R.PHONE_AREA, content.mapMeta.zoom, R.APP_BAND).zoom;
const poses = Object.fromEntries(scene.layers.objects.filter((e) => e.kind === 'building').map((e) => [e.configId, { id: e.id, pose: e.pose }]));
console.log(JSON.stringify({ zoom, poses, cover: coverAt(12) }));
"""


def tsx(code: str, *args: str) -> dict:
    wrapped = "(async () => {" + code + "})().catch((e) => { console.error(e); process.exit(1); });"
    out = subprocess.run(["npx", "tsx", "-e", wrapped, *args], cwd=ROOT, check=True, capture_output=True, text=True)
    return json.loads(out.stdout.strip().splitlines()[-1])


def lit_target(b: str, light: str = "day") -> pathlib.Path:
    return LIT / b / f"mythic.{'jour' if light == 'day' else 'nuit'}.webp"


class patched:
    """The generated modules edited for one render: rule-B ladders without their base clauses, and with `heart` the
    campfire's crowns (the monument) taken away, as the owner decided on 2026-11-26. Restored, checked by hash."""

    def __init__(self, heart: bool = False):
        self.files = {GEN / f"{b}.ts": None for b in RULE_B} | ({GEN / "campfire.ts": None} if heart else {})

    def __enter__(self):
        for f in self.files:
            self.files[f] = text = f.read_text()
            new = text.replace("base: 7, ", "").replace("base: 10, ", "")
            if f.stem == "campfire":
                a = new.index("  crowns: [\n")
                new = new[:a] + "  crowns: [],\n" + new[new.index("\n  ],\n", a) + 5:]
            f.write_text(new)

    def __exit__(self, *_):
        for f, text in self.files.items():
            f.write_text(text)
            assert f.read_text() == text


def toned(cuts: list[pathlib.Path], light: str = "day") -> list[pathlib.Path]:
    """Each painting through the one light, to TMP (once per file)."""
    TMP.mkdir(parents=True, exist_ok=True)
    outs = [TMP / f"{c.name.split('.')[0]}.{light}.lit.webp" for c in cuts]
    todo = [[str(c), str(o)] for c, o in zip(cuts, outs) if not o.exists()]
    if todo:
        tsx(LIGHT_TS, json.dumps(todo), light)
    return outs


def still(out: pathlib.Path, light: str = "day") -> Image.Image:
    subprocess.run(["npm", "run", "-s", "engine", "--", "png", "--level", "12", "--light", light, "--state", "max",
                    "--view", "app", "--ui", "scrims", "--out", str(out)], cwd=ROOT, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return Image.open(out).convert("RGB")


def render(swaps: dict[str, pathlib.Path], name: str, light: str = "day", heart: bool = False) -> tuple[Image.Image, dict]:
    """The level 12 still and (by day) the measures with each building's mythic lit copy replaced, then put back."""
    saved = {b: lit_target(b, light).read_bytes() for b in swaps}
    try:
        with patched(heart):
            for b, f in swaps.items():
                lit_target(b, light).write_bytes(f.read_bytes())
            return still(TMP / f"{name}.png", light), (tsx(MEASURE_TS) if light == "day" else {})
    finally:
        for b, data in saved.items():
            lit_target(b, light).write_bytes(data)
            assert hashlib.sha256(lit_target(b, light).read_bytes()).digest() == hashlib.sha256(data).digest()


def font(n: int) -> ImageFont.ImageFont:
    try:
        return ImageFont.truetype("DejaVuSans.ttf", n)
    except OSError:
        return ImageFont.load_default()


def opaque_box(im: Image.Image) -> tuple[int, int, int, int]:
    return im.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()


def hides(m: dict, bid: str) -> dict[str, float]:
    """Share of each other trophy's pixels that building `bid` paints over (cover's 1 % floor)."""
    return {v["configId"]: s for k, v in m["cover"].items() for by, s in v["by"].items() if by == bid and k != bid}


def stats(b: str, img: Image.Image, m: dict) -> dict:
    e = m["poses"][b]
    k = e["pose"]["w"] / img.width * m["zoom"]  # art px -> dp at the opening zoom
    x0, y0, x1, y1 = opaque_box(img)
    h = hides(m, e["id"])
    own = m["cover"].get(e["id"], {})
    return {"w_dp": round((x1 - x0) * k, 1), "h_dp": round((y1 - y0) * k, 1), "hides": h,
            "hides_total": round(sum(h.values()), 3), "itself_hidden": own.get("hidden")}


def row_x3(b: str, cells: list[tuple[str, Image.Image]], scale: float) -> Image.Image:
    """Each painting at 3x its real size on a flat mid-green, same scale, cropped to the union box."""
    boxes = [opaque_box(im) for _, im in cells]
    box = (min(x[0] for x in boxes) - 8, min(x[1] for x in boxes) - 8, max(x[2] for x in boxes) + 8,
           max(x[3] for x in boxes) + 8)
    s = 3 * scale
    w, h = round((box[2] - box[0]) * s), round((box[3] - box[1]) * s)
    out = Image.new("RGB", (len(cells) * (w + 12), h + 34), BG)
    d = ImageDraw.Draw(out)
    for i, (lab, im) in enumerate(cells):
        g = Image.new("RGBA", (box[2] - box[0], box[3] - box[1]), GREEN + (255,))
        g.alpha_composite(im.crop(box))
        out.paste(g.convert("RGB").resize((w, h), Image.LANCZOS), (i * (w + 12), 30))
        d.text((i * (w + 12) + 4, 6), f"{lab}, x3", fill=(240, 240, 240), font=font(18))
    return out


def stills_row(shots: list[tuple[str, Image.Image]]) -> Image.Image:
    w, h = shots[0][1].size
    out = Image.new("RGB", (len(shots) * (w + 12), h + 34), BG)
    d = ImageDraw.Draw(out)
    for i, (lab, im) in enumerate(shots):
        out.paste(im, (i * (w + 12), 30))
        d.text((i * (w + 12) + 4, 6), lab, fill=(240, 240, 240), font=font(16))
    return out


def stack(rows: list[Image.Image], title: str) -> Image.Image:
    sheet = Image.new("RGB", (max(r.width for r in rows), sum(r.height + 16 for r in rows) + 40), BG)
    ImageDraw.Draw(sheet).text((6, 8), title, fill=(250, 220, 120), font=font(22))
    y = 40
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height + 16
    # 256 colours, dithered (libimagequant): the repo refuses files over 2 MB, and a full colour sheet is 2.4
    return sheet.quantize(256, method=Image.Quantize.LIBIMAGEQUANT, dither=Image.Dither.FLOYDSTEINBERG)


HEART = {"campfire"}  # drawn without the monument crown (the owner's decision of 2026-11-26)


def building(b: str) -> None:
    heart = b in HEART
    cuts = [CACHE / f"{f}.cut.webp" for _, f in PICKS[b]]
    lits = toned(cuts)
    leg = Image.open(LIT / b / "legendary.jour.webp").convert("RGBA")
    myth = Image.open(LIT / b / "mythic.jour.webp").convert("RGBA")
    where = "level 12 day" + (", no monument" if heart else "") + (", upgrade claimed at 10+" if b in RULE_B else "")
    img, base_m = render({}, f"{b}_now", heart=heart)
    shots = [(f"{where}, {b} mythic today", img)]
    rec = {"today": stats(b, myth, base_m)}
    for (lab, f), lit in zip(PICKS[b], lits):
        img, m = render({b: lit}, f"{b}_{f}", heart=heart)
        shots.append((f"with candidate {lab}", img))
        rec[f] = {"label": lab, **stats(b, Image.open(lit).convert("RGBA"), m)}
    scale = base_m["poses"][b]["pose"]["w"] / myth.width
    top = row_x3(b, [("legendary", leg), ("mythic today", myth)] +
                 [(f"candidate {lab}", Image.open(lit).convert("RGBA")) for (lab, _), lit in zip(PICKS[b], lits)], scale)
    stack([top, stills_row(shots)], f"G8L-44 {b}: mythic candidates (Klein, day, one light applied)").save(HERE / f"{b}.png")
    measures = json.loads((HERE / "measures.json").read_text()) if (HERE / "measures.json").exists() else {}
    measures[b] = rec
    (HERE / "measures.json").write_text(json.dumps(measures, indent=1, sort_keys=True) + "\n")
    print(json.dumps({b: rec}))


def summary() -> None:
    picks = {b: CACHE / f"{PICKS[b][i][1]}.cut.webp" for b, i in BEST.items()}
    lits = dict(zip(picks, toned(list(picks.values()))))
    now, _ = render({}, "summary_now")
    after, m = render(lits, "summary_after")
    labs = ", ".join(f"{b} {PICKS[b][i][0][2:]}" for b, i in BEST.items())
    stack([stills_row([("level 12 day today (rule-B upgrades claimed at 10+: their mythic)", now),
                       ("the same with the eight picks", after)])],
          "G8L-44 all eight picks at once, real size").save(HERE / "all-in-village.png")
    print(json.dumps({"picks": labs, "zoom": m["zoom"]}))


OLD = ROOT / ".cache" / "tmp" / "old"  # the lit copies and stills saved before ship.py apply (worktree cache)
EIGHT = ("quarry", "watchtower", "druid_grove", "wizard_tower", "observatory", "barn", "farm", "armory")


def applied() -> None:
    """After the rebake: applied-level-12-{day,night}.png (before and after, real size, rule-B upgrades claimed) and
    applied-ladders.png (legendary, old mythic, new mythic at 3x, day and night, per building); the measures to stdout."""
    out = {}
    for light in ("day", "night"):
        img, m = render({}, f"after_{light}", light)
        before = Image.open(OLD / f"level-12-{light}.png").convert("RGB")
        stack([stills_row([(f"level 12 {light} before (upgrades claimed at 10+)", before), (f"level 12 {light} after", img)])],
              f"G8L-44 the eight mythic picks shipped, level 12 {light}, real size").save(HERE / f"applied-level-12-{light}.png")
        if m:
            out["after"] = m
    old_m = json.loads((OLD / "measure.json").read_text())
    rows, rec = [], {}
    for b in EIGHT:
        new = Image.open(LIT / b / "mythic.jour.webp").convert("RGBA")
        scale = out["after"]["poses"][b]["pose"]["w"] / new.width
        cells = []
        for light, t in (("day", "jour"), ("night", "nuit")):
            cells += [(f"{b} legendary {light}", Image.open(LIT / b / f"legendary.{t}.webp").convert("RGBA")),
                      (f"old mythic {light}", Image.open(OLD / b / f"mythic.{t}.webp").convert("RGBA")),
                      (f"new mythic {light}", Image.open(LIT / b / f"mythic.{t}.webp").convert("RGBA"))]
        rows.append(row_x3(b, cells, scale))
        rec[b] = {"old": stats(b, Image.open(OLD / b / "mythic.jour.webp").convert("RGBA"), old_m),
                  "new": stats(b, new, out["after"]),
                  "legendary_h_dp": stats(b, Image.open(LIT / b / "legendary.jour.webp").convert("RGBA"), out["after"])["h_dp"]}
    # two files: the eight in one went over the repository's 2 MB per file
    for part, name in ((rows[:4], "applied-ladders.png"), (rows[4:], "applied-ladders-2.png")):
        stack(part, "G8L-44 shipped: legendary, old mythic, new mythic, x3, day then night").save(HERE / name)
    print(json.dumps({"zoom_before": old_m["zoom"], "zoom_after": out["after"]["zoom"], "eight": rec}))


if __name__ == "__main__":
    which = sys.argv[1]
    if which == "all":
        summary()
    elif which == "applied":
        applied()
    else:
        building(which)
