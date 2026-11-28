import sys, colorsys
from PIL import Image
def rows(p):
    im = Image.open(p).convert("RGB"); px = list(im.get_flattened_data())
    L = sorted(0.2126*r/255+0.7152*g/255+0.0722*b/255 for r,g,b in px)
    n = len(L); rng = L[int(n*.95)] - L[int(n*.05)]
    black = sum(1 for l in L if l < 0.08)/n
    sat = warm = 0
    for r,g,b in px:
        h,s,v = colorsys.rgb_to_hsv(r/255,g/255,b/255)
        if s > 0.5 and v > 0.3:
            sat += 1
            if h*360 < 70 or h*360 > 330: warm += 1
    return rng, black*100, sat/n*100, warm/n*100
for p in sys.argv[1:]:
    print(p.split('/')[-1], "range %.4f  near-black %.3f%%  saturated %.3f%%  warm saturated %.3f%%" % rows(p))
