# Cuts a sprite sheet from its background and shrinks it to real pixels.
# usage: cut.py <in.png> <out.png> <mode: grad|magenta> <block>
import sys
from collections import deque, Counter
from PIL import Image
src, out, mode, block = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
im = Image.open(src).convert('RGB'); W, H = im.size; px = im.load()
bg = [[False]*W for _ in range(H)]
from PIL import ImageFilter
core = Image.new('L', (W, H), 0); cp = core.load()
for y in range(H):
    for x in range(W):
        r, g, b = px[x, y]
        if mode == 'weapon':
            if max(r, g, b) > 150 and max(r, g, b) - min(r, g, b) > 70 or min(r, g, b) > 150: cp[x, y] = 255
        elif mode == 'enemy':
            if (r > 200 and g > 180) or (r > 170 and g < 80) or (r > 110 and abs(r - b) < 22): cp[x, y] = 255
        elif (r > 150 and g > 90) or (b > 150 and b > r + 60): cp[x, y] = 255
near = core.filter(ImageFilter.MaxFilter(int(sys.argv[5]) if len(sys.argv) > 5 else 45)).load()
def isbg(p, q, nx=0, ny=0):
    if mode == 'magenta':
        return q[0] > 170 and q[2] > 170 and q[1] < 110
    r, g, b = q
    if mode == 'weapon':
        if near[nx, ny] and r + g + b < 120: return False
        if min(r, g, b) > 200 or (r > 245 and g > 240): return False  # flash
        return abs(p[0]-q[0]) + abs(p[1]-q[1]) + abs(p[2]-q[2]) < (int(sys.argv[6]) if len(sys.argv) > 6 else 14)
    if mode == 'enemy':
        if near[nx, ny] and r + g + b < 95: return False
        if (r > 200 and g > 180) or (r > 170 and g < 80): return False
        return abs(p[0]-q[0]) + abs(p[1]-q[1]) + abs(p[2]-q[2]) < 14
    if near[nx, ny] and r + g + b < 125 and r > 2.2 * g: return False  # outline
    if r + g + b > 560 or (b > 150 and b > r + 60): return False  # hat
    if r > 150 and g > 90: return False                        # fur
    return abs(p[0]-q[0]) + abs(p[1]-q[1]) + abs(p[2]-q[2]) < 14
dq = deque()
for x in range(W):
    for y in (0, H-1): bg[y][x] = True; dq.append((x, y))
for y in range(H):
    for x in (0, W-1): bg[y][x] = True; dq.append((x, y))
while dq:
    x, y = dq.popleft(); p = px[x, y]
    for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
        if 0 <= nx < W and 0 <= ny < H and not bg[ny][nx] and isbg(p, px[nx, ny], nx, ny):
            bg[ny][nx] = True; dq.append((nx, ny))
w, h = round(W/block), round(H/block)
o = Image.new('RGBA', (w, h), (0,0,0,0)); op = o.load()
for j in range(h):
    for i in range(w):
        x0, x1 = int(i*block), max(int(i*block)+1, int((i+1)*block))
        y0, y1 = int(j*block), max(int(j*block)+1, int((j+1)*block))
        cols = Counter(); nb = n = 0
        for y in range(y0, min(y1, H)):
            for x in range(x0, min(x1, W)):
                n += 1
                if bg[y][x]: nb += 1
                else:
                    r, g, b = px[x, y]; cols[(r>>4, g>>4, b>>4)] += 1
        if nb * 2 >= n or not cols: continue
        r, g, b = cols.most_common(1)[0][0]
        op[i, j] = (r*17, g*17, b*17, 255)
o.save(out)
o.resize((w*6, h*6), Image.NEAREST).save(out.replace('.png', '-x6.png'))
print(w, h)
