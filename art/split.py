# Splits a cut sheet (cut.py output) into sprites by a grid of cells; drops specks; writes a dark preview.
# usage: split.py <sheet.png> <cols> <rows> name1,name2,... [minspeck]
import sys
from collections import deque
from PIL import Image
src, cols, rows, names = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4].split(',')
speck = int(sys.argv[5]) if len(sys.argv) > 5 else 16
im = Image.open(src).convert('RGBA'); W, H = im.size; px = im.load()
seen = [[False]*W for _ in range(H)]
for y in range(H):
    for x in range(W):
        if seen[y][x] or px[x, y][3] == 0: continue
        comp = []; dq = deque([(x, y)]); seen[y][x] = True
        while dq:
            cx, cy = dq.popleft(); comp.append((cx, cy))
            for nx in (cx-1, cx, cx+1):
                for ny in (cy-1, cy, cy+1):
                    if 0 <= nx < W and 0 <= ny < H and not seen[ny][nx] and px[nx, ny][3]:
                        seen[ny][nx] = True; dq.append((nx, ny))
        if len(comp) < speck:
            for cx, cy in comp: px[cx, cy] = (0, 0, 0, 0)
out = []
for r in range(rows):
    for c in range(cols):
        cell = im.crop((c*W//cols, r*H//rows, (c+1)*W//cols, (r+1)*H//rows)); bb = cell.getbbox()
        n = names[r*cols+c]
        if n == '-' or not bb: continue
        s = cell.crop(bb); s.save(n + '.png'); out.append((n, s)); print(n, s.size)
sheet = Image.new('RGBA', (sum(s.width for _, s in out)*4 + 12*(len(out)+1), max(s.height for _, s in out)*4 + 24), (30, 20, 60, 255)); x = 12
for _, s in out:
    b = s.resize((s.width*4, s.height*4), Image.NEAREST); sheet.alpha_composite(b, (x, sheet.height - 12 - b.height)); x += b.width + 12
sheet.save(src.replace('.png', '-split.png'))
