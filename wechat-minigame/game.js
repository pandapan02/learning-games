/* ══════════════════════════════════════════════════════════
   微信小游戏 · 入口

   跟网页版最大的区别：
   没有 document、没有 window、没有 localStorage。
   画布要自己建（wx.createCanvas），触摸要自己接（wx.onTouchStart）。

   这一版是骨架：一个能点的大按钮，点一下换一个词。
   验证的是「坐标系、触摸、屏幕适配」这三件事通不通，
   不是玩法本身。
   ══════════════════════════════════════════════════════════ */

const UI = require('./js/ui.js');
const { makeDict } = require('./js/dict.js');

/* ── 屏幕信息 ── */
const sys = wx.getSystemInfoSync();
const W = sys.windowWidth;
const H = sys.windowHeight;
const DPR = sys.pixelRatio || 2;

/* ── 画布：微信会给一个主画布，尺寸按物理像素设 ── */
const canvas = wx.createCanvas();
canvas.width = W * DPR;
canvas.height = H * DPR;
const ctx = canvas.getContext('2d');
ctx.scale(DPR, DPR);          // 之后所有绘制都用逻辑像素

/* ── 主题色（跟网页版一致） ── */
const C = {
  bg: '#0b0e13',
  card: '#161b23',
  line: '#252e3b',
  ink: '#eef3f9',
  dim: '#8a97a8',
  gold: '#ffc857',
  ok: '#3ddc97',
  bad: '#ff5c6c',
  blue: '#4aa8ff'
};

const ui = UI.create(ctx, W, H, C);

/* ── 词库 ── */
const dict = makeDict();
let idx = 0;
let showAnswer = false;

/* ── 一个能点的大按钮：显示/隐藏释义 ── */
const btn = ui.button({
  x: W * 0.5,
  y: H * 0.78,
  w: W - 48,
  h: 66,
  text: '显示答案',
  fill: C.card,
  stroke: C.gold,
  color: C.ink,
  onTap: function () {
    showAnswer = !showAnswer;
    btn.text = showAnswer ? '下一个' : '显示答案';
    if (showAnswer === false) {
      idx = (idx + 1) % dict.length;
    }
    draw();
  }
});

/* ── 绘制一帧 ── */
function draw() {
  ui.clear();

  const w = dict[idx];

  /* 顶部：第几个 / 共几个 */
  ui.text('第 ' + (idx + 1) + ' / ' + dict.length + ' 个',
    W * 0.5, H * 0.16, { size: 15, color: C.dim, align: 'center' });

  /* 中间卡片 */
  const cardY = H * 0.26, cardH = H * 0.36;
  ui.roundRect(24, cardY, W - 48, cardH, 18, C.card, C.line);

  /* 单词 */
  ui.text(w.name, W * 0.5, cardY + cardH * 0.32, {
    size: 46, color: C.gold, align: 'center', bold: true
  });

  /* 音标 */
  if (w.usphone) {
    ui.text('/' + w.usphone + '/', W * 0.5, cardY + cardH * 0.52, {
      size: 16, color: C.blue, align: 'center'
    });
  }

  /* 释义：按了才显示 */
  if (showAnswer) {
    ui.text(w.trans[0] || '', W * 0.5, cardY + cardH * 0.75, {
      size: 24, color: C.ink, align: 'center', bold: true
    });
  } else {
    ui.text('先在心里回忆一下', W * 0.5, cardY + cardH * 0.75, {
      size: 15, color: C.dim, align: 'center'
    });
  }

  /* 按钮 */
  btn.draw();

  /* 底部提示 */
  ui.text('点了看答案，再点翻下一个', W * 0.5, H - 40, {
    size: 13, color: C.dim, align: 'center'
  });
}

/* ── 触摸：微信的坐标是逻辑像素，直接对得上 ── */
wx.onTouchStart(function (e) {
  const t = e.touches && e.touches[0];
  if (!t) return;
  btn.hit(t.clientX, t.clientY);
});

draw();
