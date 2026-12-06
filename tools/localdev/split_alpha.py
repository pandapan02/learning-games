"""把抠好的透明长图按 alpha 列投影切成 n 个角色。
用法：python split_alpha.py <input.png> <out_dir> [n=4]
只依赖 Pillow + NumPy，离线跑。"""
import pathlib
import sys

import numpy as np
from PIL import Image

src = pathlib.Path(sys.argv[1])
out_dir = pathlib.Path(sys.argv[2])
n = int(sys.argv[3]) if len(sys.argv) > 3 else 4
out_dir.mkdir(parents=True, exist_ok=True)

im = Image.open(src).convert("RGBA")
a = np.array(im.getchannel("A"))
cols = (a > 12).sum(axis=0)
# 找连续空列（alpha 像素极少），取最宽的 n-1 段作为切点
# 用滑动窗口找「局部低谷」：角色之间列投影会明显下降，但不一定降到 0
win = max(8, a.shape[0] // 100)
smooth = np.convolve(cols, np.ones(win) / win, mode="same")
peak = float(smooth.max())
runs, start = [], None
for i, v in enumerate(smooth < peak * 0.28):
    if v and start is None:
        start = i
    elif not v and start is not None:
        runs.append((start, i))
        start = None
if start is not None:
    runs.append((start, len(smooth)))
# 只保留图内部的谷（排除两侧尾部），取最深的 n-1 个
internal = [r for r in runs if r[0] > a.shape[1] * 0.05 and r[1] < a.shape[1] * 0.95]
internal.sort(key=lambda r: smooth[r[0]:r[1]].min())
gaps = sorted(internal[: n - 1])
cuts = sorted((s + e) // 2 for s, e in gaps)

bounds = [0] + cuts + [im.width]
names = ["shooter", "shield", "sunflower", "ice"]
made = []
for k in range(n):
    box = (bounds[k] + 4, 0, bounds[k + 1] - 4, im.height)
    piece = im.crop(box)
    # 去掉四周全透明边
    bb = piece.getchannel("A").getbbox()
    if bb:
        piece = piece.crop(bb)
    p = out_dir / f"{names[k] if k < len(names) else 'char' + str(k)}.png"
    piece.save(p)
    made.append((p.name, piece.size))

print("输入 :", src.name, im.size)
print("切点 :", cuts)
for name, size in made:
    print("  ->", name, size)
