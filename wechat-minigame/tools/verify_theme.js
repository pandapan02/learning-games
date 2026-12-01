/* 双主题 + 安全区验证器（Node，无需 Chromium）
   覆盖：
     1) 白天亮色 / 黑夜深色两套，切换、记忆、跟随手机
     2) 颜色映射按语境分开（#eef3f9 当文字 vs 当填充，结果不同）
     3) 源码里出现的颜色一个都不能漏映射
     4) 两套主题的对比度都够（背景和主文字的亮度差）
     5) iPhone 13 安全区：刘海 + 右上角胶囊 + 底部横条都不压内容，触摸坐标换算正确
     6) 两套主题下 11 个玩法 + 弹层全部能画，零报错
   用法：node tools/verify_theme.js */
const { boot } = require('./harness.js');

const fails = [];
function ok(cond, msg) {
  console.log((cond ? '  OK  ' : ' FAIL ') + msg);
  if (!cond) fails.push(msg);
}
function sec(t) { console.log('\n— ' + t + ' —'); }

/* iPhone 13 实测值：状态栏 47、胶囊 51..83、底部横条到 810 */
const IPHONE13 = {
  sys: {
    pixelRatio: 3, windowWidth: 390, windowHeight: 844,
    screenWidth: 390, screenHeight: 844,
    statusBarHeight: 47,
    safeArea: { top: 47, bottom: 810, left: 0, right: 390, width: 390, height: 763 },
    theme: 'dark'
  },
  menuButton: { top: 51, bottom: 83, left: 281, right: 368, width: 87, height: 32 }
};

const H = boot(IPHONE13);
const { LG, errors, draw, tap } = H;
const S = n => H.storage['wx_lg_' + n];

function lum(hex) {
  if (!hex || hex.charAt(0) !== '#') return null;
  const h = hex.replace('#', '');
  const r = parseInt(h.substr(0, 2), 16) / 255;
  const g = parseInt(h.substr(2, 2), 16) / 255;
  const b = parseInt(h.substr(4, 2), 16) / 255;
  const f = v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

console.log('=== 双主题 + 安全区验证 ===');
console.log('项目根:', H.ROOT);

/* ══ 1. 默认主题跟随手机 ══ */
sec('1. 主题默认与切换');
ok(LG.theme.isDark(), '手机是深色 → 首次启动默认深色');
LG.theme.set('light');
ok(!LG.theme.isDark() && LG.theme.name() === 'light', '切到白天亮色');
ok(JSON.parse(S('theme') || '""') === 'light', '选择写进 lg_theme，下次启动能记住');
LG.theme.set('dark');
ok(LG.theme.isDark(), '切回黑夜深色');
ok(LG.theme.toggle() === 'light', 'toggle() 返回新主题名');
LG.theme.set('dark');

/* ══ 2. 颜色映射分语境 ══ */
sec('2. 颜色映射');
LG.theme.set('light');
ok(LG.ui.color('#1d242e', 'fill') === '#FFFFFF', '深色卡片底 → 白卡片');
ok(LG.ui.color('#0b0e14', 'fill') === '#F1F8E9', '深色背景 → 浅绿背景');
ok(LG.ui.color('#eef3f9', 'text') === '#1B3D24', '★ 白字 → 深绿字（文字语境）');
ok(LG.ui.color('#eef3f9', 'fill') === '#FFFFFF', '★ 同一个 #eef3f9 当填充时仍是白（卡片语境）');
ok(LG.ui.color('#ffc857', 'text') === '#A16207', '金黄色单词字 → 深琥珀');
ok(LG.ui.color('#1565C0', 'fill') === '#1565C0', '蓝块两套主题通用，原样返回');
LG.theme.set('dark');
ok(LG.ui.color('#eef3f9', 'text') === '#eef3f9', '深色主题下颜色原样不动');

/* ══ 3. 源码里的颜色不许漏映射 ══ */
sec('3. 没有漏掉的颜色');
const COLOR_INVARIANT = ['#1565c0', '#c62828', '#7b1fa2', '#6a1b9a'];  // 蓝/红/紫两套都读得清
const used = new Set();
Object.keys(H.sources).forEach(k => {
  if (k.indexOf('theme.js') >= 0) return;      // 映射表自己的色值不算「用到的颜色」
  const m = H.sources[k].match(/#[0-9a-fA-F]{6}\b/g) || [];
  m.forEach(c => used.add(c.toLowerCase()));
});
const tabs = LG.theme.tables();
const mapped = new Set();
['text', 'fill', 'line'].forEach(k => Object.keys(tabs[k]).forEach(c => mapped.add(c.toLowerCase())));
const missing = [...used].filter(c => !mapped.has(c) && COLOR_INVARIANT.indexOf(c) < 0);
ok(missing.length === 0, '源码用色 ' + used.size + ' 个，未映射 ' + missing.length +
  (missing.length ? '：' + missing.join(' ') : ''));
ok(used.size >= 20, '统计到的用色数量合理：' + used.size);

/* 反向：表里登记但源码里没有的（改代码后忘了清理） */
const stale = [...mapped].filter(c => !used.has(c) && c.indexOf('rgba') !== 0);
ok(stale.length === 0, '映射表没有多余条目' + (stale.length ? '：' + stale.join(' ') : ''));

/* ══ 4. 对比度 ══ */
sec('4. 两套主题的对比度');
function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  if (la === null || lb === null) return 0;
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
[['dark', '#0b0e14', '#eef3f9'], ['light', '#F1F8E9', '#1B3D24']].forEach(([name, bg, fg]) => {
  const c = contrast(bg, fg);
  ok(c >= 7, name + ' 主题 背景/主文字 对比度 ' + c.toFixed(1) + ':1（≥7）');
});
[['dark', '#1d242e', '#8794a7'], ['light', '#FFFFFF', '#5F7A63']].forEach(([name, bg, fg]) => {
  const c = contrast(bg, fg);
  ok(c >= 3.5, name + ' 主题 卡片/次要文字 对比度 ' + c.toFixed(1) + ':1（≥3.5）');
});

/* ══ 5. 安全区（iPhone 13） ══ */
sec('5. 安全区适配');
const off = LG.ui.offset();
const sc = LG.ui.scale();
const scr = LG.ui.screen();
const topLimit = IPHONE13.menuButton.bottom;         // 83
const botLimit = IPHONE13.sys.safeArea.bottom;       // 810
ok(scr.w === 390 && scr.h === 844, '拿到真实屏幕尺寸 390×844');
ok(off.y >= topLimit, '内容从胶囊下沿以下开始：offset.y=' + off.y.toFixed(1) + ' ≥ ' + topLimit);
ok(off.y + LG.ui.H * sc <= botLimit + 0.5,
  '内容底边不压底部横条：' + (off.y + LG.ui.H * sc).toFixed(1) + ' ≤ ' + botLimit);
ok(off.x >= 0 && off.x + LG.ui.W * sc <= scr.w + 0.5,
  '内容左右不出屏：' + off.x.toFixed(1) + ' .. ' + (off.x + LG.ui.W * sc).toFixed(1));
ok(sc < 1, '为了避开刘海，整体缩放 ' + (sc * 100).toFixed(1) + '%');

draw();
/* 触摸坐标要用屏幕坐标：内容里的点换算到屏幕上再点 */
function toScreen(cx, cy) { return { x: off.x + cx * sc, y: off.y + cy * sc }; }
const ddC = toScreen(196, 63);
ok(H.hitId(ddC.x, ddC.y) === '__dd', '屏上点击「词库」按钮命中 __dd（坐标换算正确）');
const navC = toScreen(266, 23);
ok(H.hitId(navC.x, navC.y) === '__nav', '屏上点击「换玩法」按钮命中 __nav');
const thC = toScreen(350, 23);
ok(H.hitId(thC.x, thC.y) === '__theme', '屏上点击主题按钮命中 __theme');
ok(H.hitId(196, 40) === null, '刘海区域（屏幕 y=40）点不出任何按钮');
ok(H.hitId(196, 830) === null, '底部横条区域（屏幕 y=830）点不出任何按钮');

/* 真的点一下，确认下拉能在缩放后的坐标里打开 */
H.down(ddC.x, ddC.y); H.up();
ok(LG.dd.isOpen(), '用屏幕坐标点一下，下拉确实打开了');
LG.dd.close(); draw();

/* ══ 6. 两套主题都能画 ══ */
sec('6. 两套主题全量绘制');
['dark', 'light'].forEach(name => {
  LG.theme.set(name);
  const before = errors.length;
  H.sandbox.__LG_START();
  draw();
  const painted = H.stats.paints.map(p => String(p).toLowerCase());
  const bgWant = (name === 'light' ? '#f1f8e9' : '#0b0e14');
  ok(painted.indexOf(bgWant) >= 0, name + ' 主题背景色画对：' + bgWant);
  ok(errors.length === before, name + ' 主题主界面绘制零报错');

  /* 下拉 + 导入面板 */
  LG.dd.open(); draw();
  ok(H.stats.texts.indexOf('全册') >= 0, name + ' 主题下拉列表画出了内容');
  LG.dd.close();
  LG.imp.open(); draw();
  ok(H.stats.texts.indexOf('导入词库') >= 0, name + ' 主题导入面板画出了内容');
  LG.imp.close(); draw();

  /* 11 个玩法挨个画 */
  let bad = 0;
  for (let i = 0; i < LG.games.length; i++) {
    const b = errors.length;
    H.sandbox.__LG_TOUCH({ clientX: toScreen(266, 23).x, clientY: toScreen(266, 23).y });
    draw();
    if (errors.length > b) bad++;
  }
  ok(bad === 0, name + ' 主题 11 个玩法轮流绘制零报错');
});

/* 亮色主题画出来的颜色，和深色主题确实不一样 */
LG.theme.set('dark'); H.sandbox.__LG_START(); draw();
const darkPaints = new Set(H.stats.paints.map(p => String(p).toLowerCase()));
LG.theme.set('light'); H.sandbox.__LG_START(); draw();
const lightPaints = new Set(H.stats.paints.map(p => String(p).toLowerCase()));
let overlap = 0;
lightPaints.forEach(p => { if (darkPaints.has(p)) overlap++; });
ok(lightPaints.size > 0 && overlap < lightPaints.size,
  '两套主题实际绘制出来的颜色不同（亮色 ' + lightPaints.size + ' 种，重合 ' + overlap + ' 种）');

/* ══ 7. 收尾 ══ */
sec('7. 收尾');
ok(errors.length === 0, '全程零报错' + (errors.length ? '：' + errors.slice(0, 3).join(' | ') : ''));
ok(LG.ui.W === 390 && LG.ui.H === 844, '设计空间仍是 390×844，玩法坐标不受影响');

console.log('');
if (fails.length) {
  console.log('FAIL ' + fails.length + ' 项');
  process.exit(1);
} else {
  console.log('PASS 双主题 + 安全区全部通过');
  process.exit(0);
}
