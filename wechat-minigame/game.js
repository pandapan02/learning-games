/* ══════════════════════════════════════════════════════════
   微信小游戏 · 入口

   跟网页版最大的区别：
   没有 document、没有 window、没有 localStorage。
   画布要自己建（wx.createCanvas），触摸要自己接（wx.onTouchStart）。

   这一版验证三件事：
   ① 坐标系、触摸、屏幕适配（原有）
   ② 存档层能不能真存住（js/save.js，跨启动不丢）
   ③ 自评式记忆：先回忆 → 看答案 → 自报「会 / 不会」

   存档全部走 save.js，不直接碰 wx.setStorageSync。
   将来接微信云开发 / TapTap 云存档，只改 save.js 的 adapter。
   ══════════════════════════════════════════════════════════ */

const UI = require('./js/ui.js');
const { makeDict } = require('./js/dict.js');
const save = require('./js/save.js');
const pet = require('./js/pet.js');
const petpix = require('./js/petpix.js');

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
let state = 'ask';              // ask = 回忆中；reveal = 已看答案，等自评

/* ── 主按钮：ask 时是「显示答案」，reveal 时是「跳过」 ── */
const btn = ui.button({
  x: W * 0.5,
  y: H * 0.80,
  w: W - 48,
  h: 66,
  text: '显示答案',
  fill: C.card,
  stroke: C.gold,
  color: C.ink,
  onTap: function () {
    if (state === 'ask') {
      state = 'reveal';
      btn.text = '跳过这个';
      save.recordAnswer(dict[idx].name, true);   // 先记「见过」，自评会再修正
    } else {
      next();
    }
    draw();
  }
});

/* ── 自评按钮：只在本轮揭示后出现 ── */
const okBtn = ui.button({
  x: W * 0.5 - (W - 48) / 4 - 6,
  y: H * 0.66,
  w: (W - 48) / 2 - 6,
  h: 56,
  text: '✓ 记住了',
  fill: '#12251c',
  stroke: C.ok,
  color: C.ok,
  onTap: function () { selfReport(true); }
});

const badBtn = ui.button({
  x: W * 0.5 + (W - 48) / 4 + 6,
  y: H * 0.66,
  w: (W - 48) / 2 - 6,
  h: 56,
  text: '✗ 没记住',
  fill: '#2a1620',
  stroke: C.bad,
  color: C.bad,
  onTap: function () { selfReport(false); }
});

/* ── 自评：把刚才那次「见过」改判成对/错 ── */
function selfReport(right) {
  const w = dict[idx];
  const stat = save.wordStat(w.name);
  // 上一步已经记了一次 right，这里按真实自评回退再记
  if (stat && stat.seen > 0) {
    const p = save.loadProgress();
    const it = p.words[w.name];
    if (it) {
      it.seen = Math.max(0, it.seen - 1);
      it.right = Math.max(0, it.right - 1);
      if (it.seen === 0) delete p.words[w.name];
      else p.words[w.name] = it;
      save.saveProgress(p);
    }
  }
  save.recordAnswer(w.name, right);
  // 答对喂宠物一点成长（跟网页版 petGain 一致：答对 +1）
  const grow = pet.addAnswer(right);
  if (grow.up) {
    wx.showToast({ title: '🎉 宠物升到 Lv' + grow.level, icon: 'none', duration: 2000 });
  }
  next();
  draw();
}

function next() {
  state = 'ask';
  idx = (idx + 1) % dict.length;
  btn.text = '显示答案';
}

/* ── 绘制一帧 ── */
function draw() {
  ui.clear();

  const w = dict[idx];
  const sum = save.summary();

  /* 顶部：第几个 / 共几个 */
  ui.text('第 ' + (idx + 1) + ' / ' + dict.length + ' 个',
    W * 0.5, H * 0.13, { size: 15, color: C.dim, align: 'center' });

  /* 顶部右侧：存档汇总（跨启动不丢，证明存档生效） */
  ui.text('已练 ' + sum.words + ' 词 · 正确率 ' + sum.rate + '%',
    W - 16, H * 0.07, { size: 12, color: sum.words ? C.ok : C.dim, align: 'right' });

  /* 顶部左侧：宠物（学生最在意这个，必须跨启动保留） */
  const pt = pet.summary();
  const sp = pet.speciesOf(pt.species);
  const formIdx = ['幼体', '少年', '成体'].indexOf(pt.form);
  /* 像素精灵 */
  petpix.draw(ctx, 14, H * 0.035, 46, pt.species,
    formIdx < 0 ? 0 : formIdx, Date.now(), { c1: sp.c1, c2: sp.c2 });

  const petX = 68;
  ui.text(pt.name + ' Lv' + pt.level + ' · ' + pt.form,
    petX, H * 0.075, { size: 12, color: C.gold, align: 'left' });
  /* 成长条 */
  const barX = petX, barY = H * 0.105, barW = 96, barH = 4;
  ui.roundRect(barX, barY, barW, barH, 2, '#1a2431', null, 0);
  if (pt.progress > 0) {
    ui.roundRect(barX, barY, Math.max(2, barW * pt.progress), barH, 2, C.gold, null, 0);
  }
  const base = pet.totalTo(pt.level, pt.species);
  ui.text(pt.maxed ? 'Lv9 满级' : (pt.growth - base) + ' / ' + Math.max(1, pt.need),
    petX, H * 0.122, { size: 10, color: C.dim, align: 'left' });

  /* 中间卡片 */
  const cardY = H * 0.18, cardH = state === 'reveal' ? H * 0.40 : H * 0.36;
  ui.roundRect(24, cardY, W - 48, cardH, 18, C.card, C.line);

  /* 单词 */
  ui.text(w.name, W * 0.5, cardY + cardH * 0.28, {
    size: 46, color: C.gold, align: 'center', bold: true
  });

  /* 音标 */
  if (w.usphone) {
    ui.text('/' + w.usphone + '/', W * 0.5, cardY + cardH * 0.46, {
      size: 16, color: C.blue, align: 'center'
    });
  }

  /* 释义：按了才显示 */
  if (state === 'reveal') {
    ui.text(w.trans[0] || '', W * 0.5, cardY + cardH * 0.68, {
      size: 24, color: C.ink, align: 'center', bold: true
    });
    const st = save.wordStat(w.name);
    if (st) {
      ui.text('练过 ' + st.seen + ' 次 · 对 ' + st.right + ' / 错 ' + st.wrong,
        W * 0.5, cardY + cardH * 0.86, { size: 13, color: C.dim, align: 'center' });
    }
  } else {
    ui.text('先在心里回忆一下', W * 0.5, cardY + cardH * 0.68, {
      size: 15, color: C.dim, align: 'center'
    });
  }

  /* 按钮 */
  if (state === 'reveal') {
    okBtn.draw();
    badBtn.draw();
  }
  btn.draw();

  /* 底部提示 */
  ui.text(state === 'reveal' ? '记住就点「记住了」，别骗自己' : '点了看答案，再自评',
    W * 0.5, H - 40, { size: 13, color: C.dim, align: 'center' });
}

/* ── 触摸：微信的坐标是逻辑像素，直接对得上 ── */
wx.onTouchStart(function (e) {
  const t = e.touches && e.touches[0];
  if (!t) return;
  if (state === 'reveal') {
    if (okBtn.hit(t.clientX, t.clientY)) return;
    if (badBtn.hit(t.clientX, t.clientY)) return;
  }
  btn.hit(t.clientX, t.clientY);
});

draw();
