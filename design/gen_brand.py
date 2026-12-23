# -*- coding: utf-8 -*-
"""生成「小竹」品牌素材：头像 512 / 吉祥物 全身。
坐标沿用 wechat-minigame/js/art.js 里的 panda()（头中心为原点，scale=1 时约 94×130）。
"""
import io, os

OUT = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)

INK = '#2B303E'; INK2 = '#444A5C'
FUR = '#FFFBF3'; FUR2 = '#ECE4D4'; MUZ = '#FFFDF8'
BLUSH = 'rgba(246,148,138,.55)'
TEAL = '#2F9774'; TEAL_D = '#1E7057'; TEAL_L = '#6EC9A8'
AMBER = '#F7BE5C'; AMBER_D = '#684418'
PAGE = '#FFF9E4'; PAGE_L = 'rgba(150,128,86,.45)'


def ell(cx, cy, rx, ry, fill, rot=0, extra=''):
    t = f' transform="rotate({rot} {cx} {cy})"' if rot else ''
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}"{t}{extra}/>'


def panda_group():
    """小竹全身（不含落地投影，不含文字）。坐标系同 art.js。"""
    p = []
    # 围巾飘带（在身体后面）
    p.append(f'<path d="M18 30 Q44 26 53 42 Q42 45 37 55 Q31 42 15 42 Z" fill="{TEAL}"/>')
    p.append(f'<path d="M38 33 Q45 34 49 41 Q44 39 39 39 Z" fill="{TEAL_L}"/>')
    # 圆耳朵
    for d in (-1, 1):
        p.append(ell(d * 34, -35, 16, 16.5, INK))
        p.append(ell(d * 34, -34, 8.4, 9, INK2))
    # 身体、白肚皮、手臂与脚
    p.append(ell(0, 50, 31, 28, INK))
    p.append(ell(0, 54, 21, 20, FUR))
    p.append(ell(-31, 47, 10.5, 15, INK, -24.06))
    p.append(ell(31, 47, 10.5, 15, INK, 24.06))
    p.append(ell(-17, 74, 12, 7, INK))
    p.append(ell(17, 74, 12, 7, INK))
    p.append(ell(-17, 74, 6, 3, INK2))
    p.append(ell(17, 74, 6, 3, INK2))
    # 大圆脸
    p.append(ell(0, -8, 47, 41, FUR2))
    p.append(ell(0, -11, 45.5, 38, FUR))
    # 黑眼圈 + 眼睛
    p.append(ell(-19.5, -9, 13, 16, INK, -17.19))
    p.append(ell(19.5, -9, 13, 16, INK, 17.19))
    for d in (-1, 1):
        cx, cy = d * 19, -8
        p.append(ell(cx, cy, 5.6, 6.8, '#FFFFFF'))
        p.append(ell(cx - d * 0.8, cy + 0.4, 3.7, 4.7, INK))
        p.append(f'<circle cx="{cx - d * 0.8 - 1.4}" cy="{cy - 1.8}" r="1.55" fill="#FFFFFF"/>')
        p.append(f'<circle cx="{cx - d * 0.8 + 1.3}" cy="{cy + 2.0}" r="0.75" fill="rgba(255,255,255,.85)"/>')
    # 腮红、口鼻、微笑
    p.append(ell(-31.5, 10, 6.5, 4.2, BLUSH))
    p.append(ell(31.5, 10, 6.5, 4.2, BLUSH))
    p.append(ell(0, 11, 20, 13.5, MUZ))
    p.append(ell(0, 4, 5.6, 4.0, INK))
    p.append(ell(-1.6, 2.6, 1.6, 0.95, 'rgba(255,255,255,.55)'))
    p.append(f'<path d="M0 8 L0 11.6 M-7.2 11.4 Q-5.6 16.2 -2.2 13.2 M7.2 11.4 Q5.6 16.2 2.2 13.2" '
             f'fill="none" stroke="{INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')
    # 圆框眼镜
    for cx in (-21, 21):
        p.append(f'<circle cx="{cx}" cy="-9" r="18.5" fill="rgba(186,236,228,.16)"/>')
    for col, w in ((AMBER_D, 5.4), (AMBER, 2.7)):
        p.append(f'<g fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round">'
                 f'<circle cx="-21" cy="-9" r="18.5"/><circle cx="21" cy="-9" r="18.5"/>'
                 f'<path d="M-2.9 -11.5 Q0 -16.5 2.9 -11.5"/>'
                 f'<path d="M-39.2 -11.5 L-46.5 -15 M39.2 -11.5 L46.5 -15"/></g>')
    # 镜片高光弧（canvas arc 1.08π→1.32π，r=15.2）
    import math
    for cx in (-21, 21):
        a1, a2 = math.pi * 1.08, math.pi * 1.32
        x1, y1 = cx + 15.2 * math.cos(a1), -9 + 15.2 * math.sin(a1)
        x2, y2 = cx + 15.2 * math.cos(a2), -9 + 15.2 * math.sin(a2)
        p.append(f'<path d="M{x1:.2f} {y1:.2f} A15.2 15.2 0 0 1 {x2:.2f} {y2:.2f}" '
                 f'fill="none" stroke="rgba(255,252,235,.62)" stroke-width="2" stroke-linecap="round"/>')
    # 围巾
    p.append(f'<rect x="-25" y="26" width="50" height="12" rx="6" fill="{TEAL}"/>')
    p.append(f'<path d="M-18 30.5 Q0 33.5 17 30.5" fill="none" stroke="{TEAL_L}" stroke-width="1.6" stroke-linecap="round"/>')
    p.append(f'<circle cx="22" cy="35" r="5.4" fill="{TEAL}"/>')
    p.append(f'<circle cx="21" cy="34" r="1.6" fill="{TEAL_L}"/>')
    # 摊开的书
    p.append(f'<rect x="-31" y="43" width="62" height="30" rx="7" fill="{TEAL_D}"/>')
    p.append(f'<path d="M-27 45.2 Q-15 43.6 -1.2 47.4 L-1.2 70.4 Q-15 67.2 -27 68.6 Z" fill="{PAGE}"/>')
    p.append(f'<path d="M27 45.2 Q15 43.6 1.2 47.4 L1.2 70.4 Q15 67.2 27 68.6 Z" fill="{PAGE}"/>')
    p.append('<rect x="-2.6" y="47.4" width="1.6" height="22.6" fill="rgba(196,178,140,.5)"/>')
    p.append('<rect x="1.0" y="47.4" width="1.6" height="22.6" fill="rgba(196,178,140,.5)"/>')
    for x1, x2, y in ((-22, -8, 53.5), (-22, -12, 58.5), (-22, -16, 63.5), (8, 22, 53.5), (8, 18, 58.5), (8, 21, 63.5)):
        p.append(f'<path d="M{x1} {y} L{x2} {y}" stroke="{PAGE_L}" stroke-width="1.4" stroke-linecap="round"/>')
    p.append(f'<path d="M13 45.4 L17 45.4 L17 57 L15 54.4 L13 57 Z" fill="{AMBER}"/>')
    # 爪子搭在书边
    p.append(ell(-32, 58, 8, 6.4, INK, -12.6))
    p.append(ell(32, 58, 8, 6.4, INK, 12.6))
    return '\n'.join(p)


# ───────────── 头像 512×512 ─────────────
AVATAR = f'''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3AA47E"/>
      <stop offset="1" stop-color="#1E7057"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.55">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity=".24"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <rect width="512" height="512" fill="url(#glow)"/>
  <!-- 远处山影（词林大厅的「山景」味道） -->
  <path d="M0 404 Q120 352 240 394 T512 386 L512 512 L0 512 Z" fill="#1B6A52" opacity=".55"/>
  <path d="M0 452 Q160 414 320 446 T512 438 L512 512 L0 512 Z" fill="#155845" opacity=".6"/>
  <!-- 竹叶装饰（左上、右上） -->
  <g fill="{TEAL_L}" opacity=".38">
    <path d="M56 116 Q96 70 132 64 Q108 98 74 128 Z"/>
    <path d="M84 112 Q112 86 146 82 Q120 104 94 128 Z"/>
    <path d="M456 130 Q420 86 386 82 Q408 112 440 140 Z"/>
  </g>
  <g transform="translate(256 222) scale(2.92)">
    {panda_group()}
  </g>
</svg>'''

# ───────────── 吉祥物全身（透明底） ─────────────
MASCOT = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1195" viewBox="-72 -68 144 168">
  <g>
    {panda_group()}
  </g>
</svg>'''


def put(name, s):
    p = os.path.join(OUT, name)
    io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
    print('wrote', p, len(s))


put('avatar-512.svg', AVATAR)
put('mascot-xiaozhu.svg', MASCOT)
