"""G8L-16: the night sprites' lit windows made to carry the night, and the cream floors that read as white halos
darkened, on the shipped nights, by script (no paid call).

    python3 -I windows.py [building ...]

For each building stage night with lit openings in hand.json (G8L-05b's pane_/doorway_/opening_ points), relight.fenetres
lifts the warm paint under each disc toward the light and blooms it on the wall around; for the CREME stages,
relight.creme darkens and warms the pale floors. Alpha is asserted identical to the day sprite. A night already
finished (its provenance names G8L-16) is skipped, so a rerun never stacks the bloom. relight.py runs the same two
steps after its own, so a full relight reproduces this.
"""
import json, pathlib, subprocess, sys
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "bld"), str(ROOT / "scripts" / "iso")]
import relight as R  # noqa: E402

MARK = (" G8L-16: its lit openings lifted toward the warm light and bloomed on the wall around (relight.fenetres), and"
        " pale floors darkened and warmed where listed (relight.creme), by docs/architecture/engine/g8-look/tracks/"
        "g8l-16/windows.py; alpha identical, no FLUX.")


def main() -> None:
    only = set(sys.argv[1:])
    ledger_path = ROOT / "scripts/provenance.json"
    ledger = json.loads(ledger_path.read_text())
    done = []
    for d in sorted((ROOT / "content/village/buildings").iterdir()):
        prov_path = d / "provenance.json"
        if not prov_path.exists() or (only and d.name not in only):
            continue
        prov = json.loads(prov_path.read_text())
        changed = False
        for s in R.STADES:
            nuit, jour = d / f"{s}.nuit.webp", d / f"{s}.jour.webp"
            key = f"content/village/buildings/{d.name}/{s}.nuit.webp"
            if not nuit.exists() or "G8L-16" in prov.get(key, {}).get("how", ""):
                continue
            _, ouv = R.stade_de(nuit)
            cream = (d.name, s) in R.CREME
            if not ouv and not cream:
                continue
            img = Image.open(nuit).convert("RGBA")
            alpha = Image.open(jour).convert("RGBA").getchannel("A")
            if ouv:
                img = R.fenetres(img, ouv)
            if cream:
                img = R.creme(img)
            img.putalpha(alpha)
            img.save(nuit, "WEBP", quality=90, method=6)
            assert Image.open(nuit).getchannel("A").tobytes() == alpha.tobytes(), f"{nuit}: alpha differs from its day"
            prov[key]["how"] = prov[key]["how"] + MARK
            ledger[key] = prov[key]
            changed = True
            done.append(f"{d.name}:{s}")
        if changed:
            from integrate import ecrire_json  # the writer stays one
            ecrire_json(prov_path, dict(sorted(prov.items())))
    r = subprocess.run([str(ROOT / "node_modules/.bin/biome"), "check", "--write", f"--stdin-file-path={ledger_path}"],
                       input=json.dumps(ledger, indent=2, ensure_ascii=False), capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0 and r.stdout, f"biome failed on {ledger_path}: {r.stderr}{r.stdout}"
    ledger_path.write_text(r.stdout)
    print(len(done), "nights:", " ".join(done))


if __name__ == "__main__":
    main()
