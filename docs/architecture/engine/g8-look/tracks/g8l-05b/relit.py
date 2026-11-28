"""G8L-05b: rerun relight.ecrire on some stages only (relight.py's main reruns all 102, 4 to 5 minutes).
python3 -I relit.py building:stage ...   (no provenance change: relight.py's main writes the sentences)"""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts/iso"), str(ROOT / "scripts/bld")]
import relight as R  # noqa: E402
for it in sys.argv[1:]:
    b, s = it.split(":")
    d = ROOT / "content/village/buildings" / b
    R.ecrire(d / f"{s}.jour.webp", d / f"{s}.nuit.webp")
