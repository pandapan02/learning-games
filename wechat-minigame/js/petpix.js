/* ══════════════════════════════════════════════════════════
   像素风宠物精灵 —— 12×12 网格，纯色块，不用图片资源

   为什么不用图片：
   ① 小游戏主包有限额，6 只 × 3 形态的 PNG 要几百 KB
   ② 像素图用代码画，改颜色只改两个色值
   ③ 缩放不糊

   字符含义：
     .  透明
     a  亮色（c1）
     b  暗色（c2）
     w  眼白（高光）

   形态不重画，靠缩放 + 轻微上下浮动区分：
     幼体 0.72 倍  少年 1.0 倍  成体 1.28 倍
   ══════════════════════════════════════════════════════════ */

const GRID = 12

const PATTERNS = {
  /* 1 火苗：水滴形，上尖下圆 */
  1: [
    '.....aa.....',
    '....abba....',
    '....abba....',
    '...aabbbba..',
    '...abbbbbba.',
    '..abbbbbbba.',
    '..abbbbbbba.',
    '..abbbbbbba.',
    '...abbbbbba.',
    '....abbbba..',
    '.....aaaa...',
    '............'
  ],
  /* 2 水泡：圆，左上一点高光当眼睛 */
  2: [
    '............',
    '...aaaaaa...',
    '..abbbbbba..',
    '.abwbbbbbba.',
    '.abbbbbbbba.',
    'abbbbbbbbbba',
    'abbbbbbbbbba',
    '.abbbbbbbba.',
    '.abbbbbbbba.',
    '..abbbbbba..',
    '...aaaaaa...',
    '............'
  ],
  /* 3 草团：椭圆 + 头顶两片叶 */
  3: [
    '......a.....',
    '.....a.a....',
    '..aaaaaaa...',
    '.abbbbbbba..',
    '.abbbbbbbba.',
    'abbbbbbbbbba',
    'abbbbbbbbbba',
    '.abbbbbbbba.',
    '.abbbbbbba..',
    '..aaaaaaa...',
    '.....b......',
    '.....b......'
  ],
  /* 4 雷球：菱形，中间两只眼 */
  4: [
    '.....aa.....',
    '....abba....',
    '...abbbba...',
    '..abbbbbba..',
    '.abbbbbbbba.',
    'abbbwwbbbbba',
    'abbbwwbbbbba',
    '.abbbbbbbba.',
    '..abbbbbba..',
    '...abbbba...',
    '....abba....',
    '.....aa.....'
  ],
  /* 5 光点：四角星，中心发光 */
  5: [
    '.....aa.....',
    '.....aa.....',
    '...aabbaa...',
    '...abbbba...',
    '.aabbbbbbaa.',
    'aabbbwwbbbaa',
    'aabbbwwbbbaa',
    '.aabbbbbbaa.',
    '...abbbba...',
    '...aabbaa...',
    '.....aa.....',
    '.....aa.....'
  ],
  /* 6 暗影：不规则团块，两只发光的眼 */
  6: [
    '............',
    '...aaaaaa...',
    '..abbbbbba..',
    '.abbbbbbbba.',
    '.abbwbbwbba.',
    'abbbwbbwbbba',
    'abbbbbbbbbba',
    'abbbbbbbbbba',
    '.abbbbbbbba.',
    '..abbbbbba..',
    '...aaaaaa...',
    '............'
  ]
}

/* 形态缩放 */
const FORM_SCALE = [0.72, 1.0, 1.28]

/** 取某只宠物某形态的像素图（没找到就退回第 1 只） */
function pattern(id) {
  return PATTERNS[id] || PATTERNS[1]
}

/**
 * 画一只像素宠物
 * @param ctx    2D context
 * @param x,y    左上角坐标（逻辑像素）
 * @param size   整只的目标边长（像素）
 * @param id     物种 id（1-6）
 * @param form   形态序号 0/1/2（幼体/少年/成体）
 * @param t      时间戳（毫秒），用来做上下浮动
 * @param colors {c1, c2}
 */
function draw(ctx, x, y, size, id, form, t, colors) {
  const pat = pattern(id)
  const c1 = (colors && colors.c1) || '#ffd9a8'
  const c2 = (colors && colors.c2) || '#e8590c'
  const scale = FORM_SCALE[Math.max(0, Math.min(2, form || 0))]
  const body = size * scale
  /* 浮动：成体摆得大一点，看起来更有精神 */
  const bob = Math.sin((t || 0) / 420) * (form === 2 ? 3 : 2)
  const px = Math.round(x + (size - body) / 2)
  const py = Math.round(y + (size - body) / 2 + bob)
  const cell = body / GRID

  for (let r = 0; r < GRID; r++) {
    const row = pat[r]
    for (let c = 0; c < GRID; c++) {
      const ch = row[c]
      if (ch === '.' || ch === undefined) continue
      ctx.fillStyle = ch === 'w' ? '#ffffff' : (ch === 'a' ? c1 : c2)
      /* 用 round 而不是 floor，避免缩放后出现 1px 缝 */
      const bx = Math.round(px + c * cell)
      const by = Math.round(py + r * cell)
      const bw = Math.max(1, Math.round(px + (c + 1) * cell) - bx)
      const bh = Math.max(1, Math.round(py + (r + 1) * cell) - by)
      ctx.fillRect(bx, by, bw, bh)
    }
  }
}

/** 图鑑用：画成灰的（没收集到） */
function drawSilhouette(ctx, x, y, size, id, form) {
  const pat = pattern(id)
  const scale = FORM_SCALE[Math.max(0, Math.min(2, form || 0))]
  const body = size * scale
  const px = Math.round(x + (size - body) / 2)
  const py = Math.round(y + (size - body) / 2)
  const cell = body / GRID
  for (let r = 0; r < GRID; r++) {
    const row = pat[r]
    for (let c = 0; c < GRID; c++) {
      const ch = row[c]
      if (ch === '.' || ch === undefined) continue
      ctx.fillStyle = '#2a3341'
      const bx = Math.round(px + c * cell)
      const by = Math.round(py + r * cell)
      const bw = Math.max(1, Math.round(px + (c + 1) * cell) - bx)
      const bh = Math.max(1, Math.round(py + (r + 1) * cell) - by)
      ctx.fillRect(bx, by, bw, bh)
    }
  }
}

module.exports = { GRID, PATTERNS, FORM_SCALE, pattern, draw, drawSilhouette }
