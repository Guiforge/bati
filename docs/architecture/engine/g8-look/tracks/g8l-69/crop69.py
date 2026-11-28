# crop69.py src out x0 y0 x1 y1 (fractions): a crop as JPEG (G8L-69 heart and wall views)
import sys
from PIL import Image
src,out=sys.argv[1:3]; f=[float(v) for v in sys.argv[3:7]]
im=Image.open(src).convert('RGB'); w,h=im.size
c=im.crop((int(w*f[0]),int(h*f[1]),int(w*f[2]),int(h*f[3])))
c.save(out,quality=90); print(c.size)
