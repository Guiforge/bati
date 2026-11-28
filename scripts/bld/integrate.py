#!/usr/bin/env python3
"""Buildings track, step E.5: the mechanical part of integrating one painted building. No FLUX, 0 $, rerunnable.

    python3 -I scripts/bld/integrate.py <code> --src DIR

DIR holds the git-ignored paintings (in the main checkout: docs/designs/village-buildings/<code>/final/):
rough|solid|grand|legendary|mythic.png, measures.json, provenance.json, elements/<name>.png + <name>.raw.png.
The spec is scripts/bld/final/<code>.json (teasers, gag ranks, anchors).

It writes only under content/village/buildings/<code>/:
1. <stade>.jour.webp and .nuit.webp (one canvas for the family), elements/<name>.jour.webp, .nuit.webp (shrunk
   to one size rule), the windmill's sails_<stade> sheets, masks.json (the canvas, each stage's silhouette
   mask, the ground contact as a hull and the highest silhouette (`contact`, `top`), the named points the export
   knows (`points`: door, chimney, hearth, window*, clanMark, from measures.json), each sail sheet's size and hub)
   and their entries in that folder's provenance.json
   (`npm run content` merges it into scripts/provenance.json).
   A stage's night is scripts/bld/relight.py on the written day sprite (the grade of scripts/iso/famille_jour.py
   `nuit`, the day painting's own lights kept), same alpha; an element's night is the plain grade.
2. building.json: each painted stage's `anchor`. The rest of the file (lights, effects, gag, teasers, ...) is
   yours, kept as it stands.
hand.json, the positions picked on the painting, is never read nor written here: it only overrides or adds to
masks.json's points.
"""

import argparse
import json
import pathlib
import re
import subprocess
import sys

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parents[1] / d) for d in ("iso", "bld")]
import relight  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
STADES = ["rough", "solid", "grand", "legendary", "mythic"]
MARGE = 64  # isoSpec anchorMarginPx: the ground anchor stands this far above the canvas bottom
CELLULE = 384  # isoSpec S: a cell's width in canvas px
POINTS = re.compile(r"^(door|chimney|hearth|window\w*|clanMark)$")  # the named points the blockout export knows (SPEC Building)
TEASER_PX, GAG_PX = 170, 150  # longest side of an element once placed: 21 and 19 dp, over the 16 dp floor
LICENCE = "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use"


def masque(alpha: Image.Image, pas: int = 8) -> dict:
    """The tap mask as tapBatiment reads it: one bit per `pas` block, hex rows (4 bits a char), generous at the edge."""
    w, h = (alpha.width + pas - 1) // pas, (alpha.height + pas - 1) // pas
    petit = alpha.point(lambda v: 255 if v > 0 else 0).resize((w, h), Image.BOX).point(lambda v: 255 if v > 0 else 0)
    larg = (w + 3) // 4 * 4
    lignes = ["".join("1" if petit.getpixel((x, y)) else "0" for x in range(w)).ljust(larg, "0") for y in range(h)]
    bits = "".join(format(int(r[i:i + 4], 2), "x") for r in lignes for i in range(0, larg, 4))
    return {"pas": pas, "w": w, "h": h, "bits": bits}


def pied(alpha: Image.Image, x: int, y0: int) -> int:
    """The anchor row of a painting: one below its lowest opaque row (alpha 128 or more) within 15 % of the width of the
    anchor's column, the footprint's front corner (a pebble or a flag at the side is not the corner). `y0` is returned
    for a blank strip. The same reading as scripts/atelier/check.js's anchors gate, so the gate is 0 by construction."""
    c0, c1 = max(0, int(x - 0.15 * alpha.width)), min(alpha.width, int(x + 0.15 * alpha.width) + 1)
    haut = alpha.crop((c0, 0, c1, alpha.height)).point(lambda v: 255 if v >= 128 else 0).getbbox()
    return haut[3] if haut else y0


def hull(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Convex hull, counter-clockwise (monotone chain)."""
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])  # noqa: E731
    bas, haut = [], []
    for p in pts:
        while len(bas) >= 2 and cross(bas[-2], bas[-1], p) <= 0:
            bas.pop()
        bas.append(p)
    for p in reversed(pts):
        while len(haut) >= 2 and cross(haut[-2], haut[-1], p) <= 0:
            haut.pop()
        haut.append(p)
    return bas[:-1] + haut[:-1]


def contact(alpha: Image.Image, anchor: tuple[int, int], emprise: tuple[int, int], pas: float = 0.05) -> list[list[float]]:
    """The real ground contact: the footprint's grid points whose screen pixel is opaque on the painting (a stage
    that is only its ground patch, the rough), as a convex hull in grid units from the back corner."""
    w, d = emprise
    px = alpha.load()
    pris = []
    for i in range(int(w / pas) + 1):
        for j in range(int(d / pas) + 1):
            gx, gy = i * pas, j * pas
            x = anchor[0] + (gx - gy - (w - d)) * CELLULE / 2
            y = anchor[1] - (w + d) * CELLULE / 4 + (gx + gy) * CELLULE / 4
            if 0 <= x < alpha.width and 0 <= y < alpha.height and px[int(x), int(y)] > 128:
                pris.append(tuple(int(v) if v == int(v) else v for v in (round(gx, 3), round(gy, 3))))  # 2, not 2.0
    h = hull(pris)
    return [list(p) for p in h] if len(h) >= 3 else [[0, 0], [w, 0], [w, d], [0, d]]


def teaser_ranks(tid: str) -> dict:
    """The rank fields of a teaser id: `r4...` is the building's own rank 4 (to 5); `b8...` an upgrade's base rank 8
    (the upgrade's own rank is then 3), the data's `fromBase` and `untilBase`."""
    m = re.match(r"([rb])(\d+)", tid)
    assert m, f"teaser id {tid}"
    n = int(m.group(2))
    if m.group(1) == "r":
        return {"fromRank": n, "untilRank": n + 1}
    return {"fromRank": 3, "untilRank": 4, "fromBase": n, "untilBase": n + 1}


UPGRADES = {"observatory", "watchtower", "armory", "barn", "castle_wall", "fountain"}  # tier 3: rule B
DEEDS = {"dragon_lair", "heroes_hall", "champion_arena"}  # four stages, ranks 1 to 5


def genre(spec: dict) -> str:
    """`ten` (ranks 1 to 10), `deed` (1 to 5), `upgrade` (own rank 1 to 3, then the base's): by building, as the
    ceilings of constants/buildingLevels.ts say."""
    return "upgrade" if spec.get("building") in UPGRADES else "deed" if spec.get("building") in DEEDS else "ten"


def teasers(spec: dict) -> list[tuple[str, dict]]:
    """(element, rank fields): a teaser stands until the next one (the next painting finishes it). An upgrade's
    `r8` is read as the base's rank 8: its own ranks stop at 3."""
    up = genre(spec) == "upgrade"
    return [(f"teaser_{t['id']}", teaser_ranks(("b" + t["id"][1:]) if up and t["id"][0] == "r" else t["id"]))
            for t in spec.get("teasers", [])
            if not t["id"].startswith("sails_")]  # the windmill's sail sheets are sprites of their own


def provenance(prov: dict, loc: dict, cible: str, source: str, how: str) -> None:
    e = loc.get(source) or {}
    prov[cible] = {"model": f"{e.get('model', 'flux-3-image')} ({e.get('provider', 'Black Forest Labs direct API')})",
                   "derived_from": source, "how": how, "licence": e.get("licence", LICENCE)}


def ecrire_webp(im: Image.Image, dest: pathlib.Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=90, method=6)


def centre_moyeu(im: Image.Image, approx: tuple[int, int]) -> list[int]:
    """The hub disc of a sail sheet: the centroid of its dark iron pixels near the box's middle (the blades' spars
    cross there; the box's middle is a few px off when a blade is longer than its opposite)."""
    w, h = im.size
    r = max(20, min(w, h) // 22)
    px = im.convert("RGBA").load()
    pts = [(x, y) for y in range(max(0, approx[1] - r), min(h, approx[1] + r)) for x in range(max(0, approx[0] - r), min(w, approx[0] + r))
           if px[x, y][3] > 200 and sum(px[x, y][:3]) / 3 < 75 and (x - approx[0]) ** 2 + (y - approx[1]) ** 2 < r * r]
    return [round(sum(p[0] for p in pts) / len(pts)), round(sum(p[1] for p in pts) / len(pts))] if pts else list(approx)


def points_export(mesures: dict, pad: dict[str, int], stades: list[str]) -> dict[str, list[int]]:
    """The blockout export's named points (POINTS) on the family canvas: measures.json `<stage>.points`, stage px like
    `top_y`, moved down by that stage's `pad`; the first stage in ladder order that names a point wins. Other names
    are hand.json's business. Today's measures.json files carry no `points`, so this is `{}` until the export writes them."""
    out: dict[str, list[int]] = {}
    for s in stades:
        for n, (x, y) in sorted(mesures[s].get("points", {}).items()):
            if POINTS.match(n) and n not in out:
                out[n] = [x, y + pad[s]]
    return out


assert points_export({"rough": {"points": {"door": [1, 2], "light0": [0, 0]}}, "solid": {"points": {"door": [9, 9], "chimney": [3, 4]}}},
                     {"rough": 10, "solid": 0}, ["rough", "solid"]) == {"chimney": [3, 4], "door": [1, 12]}  # self-check


def poser(building: dict, ancres: dict[str, list[int]], mesure: dict | None = None) -> dict:
    """building.json with each painted stage's anchor set; every other field kept. A stage the file lacks enters
    as a draft, out of production, until judged. Top-level keys sorted, stages in ladder order, as
    tools/engine/convert.ts writes them. The measure lives in masks.json now: without `mesure` (main's call) a
    stale `measure` key is dropped; test_integrate.py still passes one."""
    stages = dict(building.get("stages", {}))
    for s, a in ancres.items():
        stages[s] = dict(sorted({**stages.get(s, {"visual": s, "status": "draft", "production": False}), "anchor": a}.items()))
    stages = dict(sorted(stages.items(), key=lambda kv: STADES.index(kv[0]) if kv[0] in STADES else len(STADES)))
    kept = {k: v for k, v in building.items() if k != "measure"}
    return dict(sorted({**kept, "stages": stages, **({"measure": mesure} if mesure is not None else {})}.items()))


def ecrire_json(dest: pathlib.Path, data: dict) -> None:
    """One line, then Biome's layout, as tools/engine/format.ts writes generated files: a re-run changes nothing.
    (Biome keeps an object open when its source breaks after `{`, so the input must be one line.)"""
    txt = json.dumps(data, ensure_ascii=False) + "\n"
    r = subprocess.run([str(ROOT / "node_modules/.bin/biome"), "check", "--write", f"--stdin-file-path={dest}"],
                       input=txt, capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0 and r.stdout, f"biome failed on {dest}: {r.stderr}{r.stdout}"
    dest.write_text(r.stdout)


def main() -> None:
    ap = argparse.ArgumentParser(description="Integrate one painted building into content/village/buildings/<code>/.")
    ap.add_argument("code")
    ap.add_argument("--src", type=pathlib.Path, required=True,
                    help="the paintings' folder, e.g. <main checkout>/docs/designs/village-buildings/<code>/final")
    a = ap.parse_args()
    code = a.code
    src = a.src
    dest = ROOT / f"content/village/buildings/{code}"
    bld_path = dest / "building.json"
    assert bld_path.exists(), f"no {bld_path}: write it first, with its footprint (npm run engine -- new building {code} does not)"
    spec = json.loads((ROOT / f"scripts/bld/final/{code}.json").read_text())
    mesures = json.loads((src / "measures.json").read_text())
    loc = json.loads((src / "provenance.json").read_text())
    loc_el = json.loads((src / "elements/provenance.json").read_text()) if (src / "elements/provenance.json").exists() else {}
    from famille_jour import nuit  # the day grade of the family, no FLUX

    rel_src = f"docs/designs/village-buildings/{code}/final"
    prov_path = dest / "provenance.json"  # the folder owns its images' entries (tools/engine/provenance.ts)
    prov = json.loads(prov_path.read_text()) if prov_path.exists() else {}
    stades = [s for s in STADES if (src / f"{s}.png").exists()]
    assert stades, f"no painting in {src}"
    brutes = {s: Image.open(src / f"{s}.png").convert("RGBA") for s in stades}
    assert len({im.width for im in brutes.values()}) == 1, "one canvas width per family"
    # One canvas per family: the stages are bottom-aligned (the ground anchor stands MARGE above the bottom),
    # so the shorter ones get empty rows on top, up to the tallest stage (the mythic's, in practice).
    H = max(im.height for im in brutes.values())
    pad = {s: H - im.height for s, im in brutes.items()}
    tailles = set()
    reg_masques = {}
    alphas = {}
    for s in stades:
        jour = brutes[s]
        if pad[s]:
            haut = Image.new("RGBA", (jour.width, H), (0, 0, 0, 0))
            haut.paste(jour, (0, pad[s]))
            jour = haut
        tailles.add(jour.size)
        ecrire_webp(jour, dest / f"{s}.jour.webp")
        relight.ecrire(dest / f"{s}.jour.webp", dest / f"{s}.nuit.webp", comme_avant=False)  # a new painting may move the alpha
        alphas[s] = jour.getchannel("A")
        reg_masques[s] = masque(alphas[s])
        de = mesures[s]["from"]
        plaque = " The edge of the ground was cleaned by mask (grey footprint plate, straight diamond edge, key magenta fringe; scripts/bld/sans_losange.py), without FLUX." if (src / f"{s}.avant-losange.png").exists() else ""
        if (src / f"{s}.edit.png").exists():  # the ground edge was repainted by a local flux-3-image edit (prompts under edge/ in provenance.json), then masked
            plaque = " The ground edge was repainted by a local flux-3-image edit (prompt in final/provenance.json under edge/), then cleaned by mask (fringe, soft dissolve; scripts/bld/sans_losange.py)."
        provenance(prov, loc, f"content/village/buildings/{code}/{s}.jour.webp", f"{rel_src}/{de}",
                   "the final painting of the stage placed on the family canvas, re-encoded WebP q90." + plaque)
        provenance(prov, loc, f"content/village/buildings/{code}/{s}.nuit.webp", f"{rel_src}/{de}", relight.RELIT + plaque)
    assert len(tailles) == 1, f"one canvas per family, got {tailles}"
    (w, h), = tailles
    ancre = [w // 2, h - MARGE]
    # elements: teasers and gag beats, shrunk so the longest side is TEASER_PX / GAG_PX
    n_el = 0
    for nom in [t[0] for t in teasers(spec)] + [f"gag_{g['rank']}" for g in spec.get("gag", [])]:
        f = src / "elements" / f"{nom}.png"
        if not f.exists():
            print(f"!! {nom}: no cut file, skipped")
            continue
        im = Image.open(f).convert("RGBA")
        cible = TEASER_PX if nom.startswith("teaser") else GAG_PX
        k = min(1.0, cible / max(im.size))
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        ecrire_webp(im, dest / "elements" / f"{nom}.jour.webp")
        ecrire_webp(nuit(im, None), dest / "elements" / f"{nom}.nuit.webp")
        n_el += 1
        raw = f"{rel_src}/elements/{nom}.raw.png"
        base = loc_el.get(raw, {})
        cle = " The key magenta left in the cut-out was removed by mask (scripts/bld/sans_losange.py cle), without FLUX." if (src / "elements" / f"{nom}.avant-cle.png").exists() else ""
        for amb, how in (("jour", "the element keyed from magenta, shrunk to its map size, WebP q90." + cle),
                         ("nuit", "its night, graded offline by scripts/bld/integrate.py (famille_jour.nuit, no FLUX)." + cle)):
            prov[f"content/village/buildings/{code}/elements/{nom}.{amb}.webp"] = {
                "model": f"{base.get('model', 'flux-3-image')} ({base.get('provider', 'Black Forest Labs direct API')})",
                "derived_from": raw, "how": how, "licence": base.get("licence", LICENCE)}
    # a windmill's sails: a sheet per stage, scaled to the placed width measured on the painting. The sheet's own
    # hub (where it turns) goes to masks.json `sails`; the hub on the painting is hand.json's `hub_<stage>`.
    ailes = {}
    for s in stades:
        hub = mesures[s].get("hub")
        f = src / "elements" / f"teaser_sails_{s}.png"
        if "sails" not in spec.get("anchors", []) or not hub or not f.exists():
            continue
        im = Image.open(f).convert("RGBA")
        k = hub["sails_width_px"] / im.width  # the placed width, canvas px
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        bb = im.getchannel("A").point(lambda v: 255 if v > 16 else 0).getbbox() or (0, 0, *im.size)
        ailes[s] = {"hub": centre_moyeu(im, ((bb[0] + bb[2]) // 2, (bb[1] + bb[3]) // 2)), "size": list(im.size)}
        ecrire_webp(im, dest / "elements" / f"sails_{s}.jour.webp")
        ecrire_webp(nuit(im, None), dest / "elements" / f"sails_{s}.nuit.webp")
        raw = f"{rel_src}/elements/teaser_sails_{s}.raw.png"
        base = loc_el.get(raw, {})
        for amb, how in (("jour", "the sail sheet keyed from magenta, scaled to its placed width, WebP q90"),
                         ("nuit", "its night, graded offline by scripts/bld/integrate.py (famille_jour.nuit, no FLUX)")):
            prov[f"content/village/buildings/{code}/elements/sails_{s}.{amb}.webp"] = {
                "model": f"{base.get('model', 'flux-3-image')} ({base.get('provider', 'Black Forest Labs direct API')})",
                "derived_from": raw, "how": how, "licence": base.get("licence", LICENCE)}
    ecrire_json(prov_path, dict(sorted(prov.items())))
    # masks.json: beside the masks, the measure (the highest silhouette, the rough's opaque ground points as a
    # hull, grid units) and the named points the export knows (points_export)
    building = json.loads(bld_path.read_text())
    sommet = min(mesures[s]["top_y"] + pad[s] for s in stades)
    terrain = alphas.get("rough", alphas[stades[0]])
    points = points_export(mesures, pad, stades)
    ecrire_json(dest / "masks.json", dict(sorted({
        "canvas": [w, h], "masks": {s: reg_masques[s] for s in stades}, **({"sails": ailes} if ailes else {}),
        "contact": contact(terrain, (ancre[0], ancre[1]), tuple(building["footprint"])), "points": points, "top": sommet,
    }.items())))

    # building.json: the stage anchors (one below the painting's lowest opaque row at the footprint's front corner)
    ecrire_json(bld_path, poser(building, {s: [ancre[0], pied(alphas[s], ancre[0], ancre[1])] for s in stades}))
    print(f"{code}: {len(stades)} stages, {n_el} elements, canvas {w}x{h}, anchor {ancre}. "
          "Next: npm run content, npm run engine -- validate, and node scripts/iso/empreinte-sprites.js while the old renderer reads the images")


if __name__ == "__main__":
    main()
