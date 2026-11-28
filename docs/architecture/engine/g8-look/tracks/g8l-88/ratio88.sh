#!/bin/sh
# ratio88.sh LEVEL TAG: light over the unlit ground at 60 and 120 dp round (24, 297), median of 8 dirs [open dirs 2,5]
# for wave 19 (its baked raster) and for the preview TAG (tune with TUNE83 / POOL88). Unlit preview cached per level.
n=$1; P=$HOME/.cache/bati-engine/g8l-88/png; R="-230 170 480 260"
[ -f $P/u$n.rgba ] || TUNE83='{"bright":0.0001}' ./pv88.sh u$n $n $R 0.5 >/dev/null
./pv88.sh $2 $n $R 0.5 >/dev/null
py() { uv run -q --no-project --with pillow --with numpy python -I prof8dir.py "$@"; }
py $HOME/.cache/bati-engine/g8l-88/before $n 24 297 > $P/b.txt
py $P/$2.rgba -230 170 480 24 297 > $P/c.txt
py $P/u$n.rgba -230 170 480 24 297 > $P/u.txt
python3 - $P <<'PY'
import sys, statistics as s
P=sys.argv[1]
def rd(f): return {int(l.split()[0]):[float(v) for v in l.split()[1:]] for l in open(f'{P}/{f}') if l.strip()}
u=rd('u.txt')
for name in ('b','c'):
  d=rd(f'{name}.txt'); out=[]
  for r in (60,120):
    rat=[(d[r][i]-u[r][i])/(d[0][i]-u[0][i]) for i in range(8)]
    out.append(" ".join(f"{v:.2f}" for v in rat) + f" {r}: med {s.median(rat):.2f} open {rat[2]:.2f}/{rat[5]:.2f} west {rat[4]:.2f}")
  print({'b':'wave19','c':'cand  '}[name], f"L0 {d[0][0]:.0f}", ' | '.join(out))
PY
