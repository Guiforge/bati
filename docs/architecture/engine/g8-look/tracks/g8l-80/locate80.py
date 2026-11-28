"""G8L-80: still px <-> map dp, G8L-76's locate76 (SIFT on the level's composite) with this task's work folder.

    $U locate80.py <still.png> <level>      # prints the fit; WORK/loc-<still>.json
    $U locate80.py <still.png> <level> x y  # also the dp of still px (x, y)
"""
import json, pathlib, runpy, sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common80 as C80  # noqa: E402

C80.C.WORK = C80.WORK
pt = sys.argv[3:5]
sys.argv = sys.argv[:3]
runpy.run_path(str(HERE.parent / "g8l-76/locate76.py"), run_name="__main__")
if pt:
    import numpy as np
    r = json.loads((C80.WORK / f"loc-{pathlib.Path(sys.argv[1]).stem}.json").read_text())
    M = np.array(r["M"])
    A = M[:, :2]
    comp = np.linalg.solve(A, np.array([float(pt[0]), float(pt[1])]) - M[:, 2])
    print("dp", np.round(comp / 2 + np.array(r["origin"]), 1))
