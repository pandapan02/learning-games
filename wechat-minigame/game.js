/* 学习游戏盒 · 小游戏入口
   环境适配：微信小游戏用 wx.*；浏览器用 mock-wx.js 注入的同名 API。
   一套代码，两处运行。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.games = LG.games || [];
LG.register = function (def) {
  if (!def || !def.id || !def.mount) return;
  LG.games.push(def);
};

require('./js/dict.js');
require('./js/ui.js');
require('./js/assets.js');     // 图片层：Kenney 小兔/金币/地面砖，加载不出就退回手绘
require('./js/store.js');
require('./js/theme.js');
require('./js/sfx.js');        // 音效层：Kenney CC0 采样，没有音频能力时静默跳过
require('./js/art.js');        // 统一美术层：吉祥物小竹 / 场景 / 卡片 / 图标 / 背景光晕
require('./js/dicts.js');
require('./js/phrases.js');    // 短语工坊的 60 条常用短语（离线内嵌）
require('./js/dictfile.js');
require('./js/dropdown.js');
require('./js/dictimport.js');
require('./js/games/memo.js');
require('./js/games/quiz.js');
require('./js/games/match.js');
require('./js/games/spell.js');
require('./js/games/build.js');
require('./js/games/hangman.js');
require('./js/games/snake.js');
require('./js/games/duel.js');
require('./js/games/board.js');
require('./js/games/runner.js');
require('./js/games/adventure.js');
require('./js/grove.js');
require('./js/games/daily.js');
require('./js/games/pairs.js');
require('./js/games/wordle.js');
require('./js/games/phrase.js');
require('./js/games/catch.js');
require('./js/games/quandi.js');
require('./js/games/stack.js');

var ui = LG.ui;
var games = LG.games;
var cur = 0;          // 当前玩法索引
var inst = null;      // 当前玩法实例
var toast = '';
var toastUntil = 0;
var headTick = 0;

/* ── 安全区 ──
   手机屏幕上要躲三样东西：刘海/状态栏、右上角微信胶囊（「…」和「◎」）、底部横条。
   取「状态栏高」和「胶囊下沿」里更大的那个当上边距，再把 390×844 的设计稿
   等比缩放塞进剩余可用区里居中 —— 界面整体缩小一点，但不会被任何东西压住。 */
function safeBox() {
  var out = { screenW: ui.W, screenH: ui.H, box: { x: 0, y: 0, w: ui.W, h: ui.H } };
  var w = (typeof wx !== 'undefined') ? wx : null;
  if (!w || !w.getSystemInfoSync) return out;

  var info = {};
  try { info = w.getSystemInfoSync() || {}; } catch (e) {}

  var sw = info.screenWidth || info.windowWidth || ui.W;
  var sh = info.screenHeight || info.windowHeight || ui.H;
  var top = info.statusBarHeight || 0;

  /* 胶囊是微信画在最上层的，点不到也盖不住，只能让开 */
  try {
    var cap = w.getMenuButtonBoundingClientRect && w.getMenuButtonBoundingClientRect();
    if (cap && cap.bottom > 0) top = Math.max(top, cap.bottom);
  } catch (e) {}

  var bottom = 0;
  try {
    if (info.safeArea && info.safeArea.bottom > 0) bottom = Math.max(0, sh - info.safeArea.bottom);
  } catch (e) {}

  top = top + 6;
  if (top > sh - 320) top = Math.max(0, sh - 320);   // 兜底：别把可用区吃光

  out.screenW = sw;
  out.screenH = sh;
  out.box = { x: 0, y: top, w: sw, h: Math.max(320, sh - top - bottom) };
  return out;
}

function layout() {
  var w = (typeof wx !== 'undefined') ? wx : null;
  if (w && w.getSystemInfoSync) {
    var info = w.getSystemInfoSync();
    ui.init(w.createCanvas(), info.pixelRatio || 1, safeBox());
    w.onTouchStart(function (e) { onStart(e.touches[0]); });
    if (w.onTouchMove) w.onTouchMove(function (e) { onMove(e.touches[0]); });
    if (w.onTouchEnd) w.onTouchEnd(function () { onEnd(); });
  } else if (G.__canvas) {
    ui.init(G.__canvas, G.__dpr || 1,
      { screenW: ui.W, screenH: ui.H, box: { x: 0, y: 0, w: ui.W, h: ui.H } });
  }
}

/* 触点分三种事件：列表要能拖动滚动，所以按下不当场算点击 */

function sfx(name, opt) { try { if (LG.sfx) LG.sfx.play(name, opt); } catch (e) {} }

/* 点到了某个区域之后的动作（按钮 / 顶栏 / 转给玩法） */
function fire(id) {
  if (!id) return;
  if (id === '__theme') { sfx('click'); LG.theme.toggle(); draw(); return; }
  if (id === '__dd') { sfx('click'); LG.dd.open(); draw(); return; }
  if (id === '__nav') { sfx('click'); if (cur < 0) openGame('daily'); else switchGame(-1); return; }
  if (id === '__home') { sfx('click'); switchGame(-1); return; }
  if (id === '__again') { sfx('click'); switchGame(cur); return; }
  if (cur < 0) {
    sfx('click');
    if (id.indexOf('go:') === 0) openGame(id.slice(3));
    else { LG.grove.tap(id); draw(); }
    return;
  }
  if (inst && inst.onTouch) inst.onTouch(id);
  if (inst && inst.onDown) inst.onDown(id);   // 支持「按住」的玩法（冒险挪位）
  draw();
}

/* 滑屏玩法（声明了 onSwipeStart / onSwipeMove）的一次触摸 */
var drag = null;

function onStart(t) {
  if (!t) return;
  var x = t.clientX, y = t.clientY;
  if (LG.dd.isOpen()) {
    /* 重复的按下事件不能重置按压状态，否则抬手会被判成点遮罩 */
    if (!LG.dd.dragging()) LG.dd.start(x, y);
    return;
  }
  if (LG.imp.isOpen()) { LG.imp.tap(x, y); draw(); return; }

  /* 滑屏优先：按下先不当点击，抬手时没滑才算点（备用按钮才用得上） */
  if (inst && inst.onSwipeStart) {
    var p = ui.local(x, y);
    drag = { id: ui.hit(x, y), moved: false };
    inst.onSwipeStart(p.x, p.y);
    return;
  }
  fire(ui.hit(x, y));
}

function onMove(t) {
  if (!t) return;
  if (LG.dd.isOpen() && LG.dd.move(t.clientX, t.clientY)) draw();
  if (drag && inst && inst.onSwipeMove) {
    var p = ui.local(t.clientX, t.clientY);
    if (inst.onSwipeMove(p.x, p.y)) drag.moved = true;   // 一旦识别成滑动，这轮触摸不再当点击
  }
}

function onEnd() {
  if (drag) {
    var d = drag; drag = null;
    if (d.moved) { draw(); return; }
    fire(d.id);                 // 没滑：按按下的位置当点击
  }
  if (inst && inst.onUp) inst.onUp();         // 抬手 → 停住
  if (!LG.dd.isOpen()) return;
  var a = LG.dd.end();
  if (a) ddAction(a);
  draw();
}

/* 下拉列表点出来的动作 */
function ddAction(a) {
  if (a.type === 'close') { LG.dd.close(); return; }
  if (a.type === 'import') { LG.dd.close(); LG.imp.open(); return; }
  if (a.type === 'del') { askDelete(a.id); return; }
  if (a.type === 'pick') {
    LG.dd.close();
    if (a.id !== LG.dicts.curId()) {
      LG.dicts.setId(a.id);
      switchGame(cur);          // 重开当前玩法，SRS 不动
    }
  }
}

/* 删掉自己导入的词库（带确认） */
function askDelete(id) {
  var d = LG.dicts.get(id);
  if (!d) return;
  function doDel() {
    var before = LG.dicts.curId();
    LG.dictfile.delUser(id);
    LG.dicts.setUser(LG.dictfile.loadUser());
    if (!LG.dicts.get(LG.dicts.curId())) LG.dicts.setId('all');
    LG.dd.close();
    if (before !== LG.dicts.curId()) switchGame(cur);
    draw();
  }
  if (typeof wx !== 'undefined' && wx.showModal) {
    wx.showModal({
      title: '删掉这个词库？',
      content: d.short + '（' + d.count + ' 词，只删词库，不删学习记录）',
      success: function (r) { if (r.confirm) doDel(); }
    });
  } else doDel();
}

var epoch = 0, toastTimer = null;
function openGame(id) {
  for (var k = 0; k < games.length; k++) if (games[k].id === id) return switchGame(k);
}
function notice(text, ms) {
  clearTimeout(toastTimer);
  toast = text; toastUntil = Date.now() + ms;
  toastTimer = setTimeout(function () { toast = ''; draw(); }, ms);
}
function switchGame(i) {
  if (i !== -1 && !games[i]) return;
  epoch++; drag = null; clearTimeout(toastTimer);
  stopFrames();
  if (inst && inst.destroy) inst.destroy();
  /* 离开玩法时兜底结算（防止没调 finish 就切走） */
  try { LG.roundEnd(''); } catch (e) {}
  cur = i;
  toast = ''; inst = null;
  if (cur < 0) { LG.grove.reset(); draw(); return; }
  LG.roundBegin();
  inst = games[cur].mount(makeCtx());
  refreshHead();
  draw();
  startFrames();
}

/* ---- 帧循环 ----
   实时玩法（单词蛇 / 酷跑 / 冒险）自己动，必须有人不停重画；
   回合制玩法声明不了 update，就还是「点了才画」，一点开销都没有。
   update 返回 false = 这一局不用再刷了（结束/失败），自动停表。 */
var frameTimer = null;

function stopFrames() {
  if (frameTimer) { clearInterval(frameTimer); frameTimer = null; }
}

function startFrames() {
  stopFrames();
  if (!inst || !inst.update) return;
  frameTimer = setInterval(function () {
    if (!inst || !inst.update) { stopFrames(); return; }
    var want = true;
    try { want = inst.update(); } catch (e) { complain('玩法更新', e); }
    try { draw(); } catch (e) { complain('画面', e); }
    if (want === false) stopFrames();
  }, 1000 / 60);
}

/* 顶部那行「已学 x/y · 待复习 n · 宠物 Lv」要 measureText，
   60fps 下不能每帧都算，切玩法/换词库/答题后刷新，其余靠计时刷新 */
var headText = '';
function refreshHead() {
  try {
    var st = dictStats();
    headText = ui.fit(games[cur].name + ' · 已学 ' + st.seen + '/' + st.total +
      ' · 待复习 ' + st.due + ' · 宠物 Lv' + LG.petLevel(), ui.W - 40, 12);
  } catch (e) {
    headText = games[cur] ? games[cur].name : '';
  }
}

function makeCtx() {
  var token = epoch;
  return {
    review: LG.wrongBook(LG.dicts.words()).filter(function (row) { return row.wrong && row.lv < 2; }),
    dict: LG.dicts.words(),
    ui: ui,
    /* 每次答题 → 写 SRS / 错题本 / 宠物成长（存 wx Storage） */
    onResult: function (word, ok, score) {
      if (token !== epoch) return;
      LG.record(word, ok, score); refreshHead();
      sfx(ok ? 'correct' : 'wrong');
    },
    stage: function (s) { if (token === epoch) notice(s, 1600); },
    /* 一局结束 → 存成绩码 + 结算宠物成长，toast 显示结果 */
    finish: function (s) {
      if (token !== epoch) return;
      var out = LG.roundEnd(s);
      if (out) {
        sfx('finish');
        notice(s + ' · 成长 +' + out.pet.gain, 1750);
        G.__LG_LAST = out.result;
        refreshHead();
      } else notice(s, 1600);
    },
    redraw: function () { if (token === epoch) draw(); }
  };
}

/* 当前词库自己的进度（SRS 是全局按词名存的，这里只统计本书里的词） */
function dictStats() {
  var ws = LG.dicts.words(), a = LG.srs.all(), t = Date.now();
  var seen = 0, due = 0;
  for (var i = 0; i < ws.length; i++) {
    var c = a[ws[i].n];
    if (!c) continue;
    seen++;
    if ((c.due || 0) <= t) due++;
  }
  return { seen: seen, due: due, total: ws.length };
}

/* 主题按钮：深色时显示太阳（点了变白天），亮色时显示月亮（点了变黑夜） */
function themeButton() {
  var dark = LG.theme.isDark();
  ui.roundRect(328, 6, 44, 34, 10, '#222c38');
  ui.zone('__theme', 328, 6, 44, 34);

  var g = ui.ctx();
  if (!g) return;
  var cx = 350, cy = 23;
  var col = ui.color('#eef3f9', 'text');
  g.save();
  g.strokeStyle = col;
  g.fillStyle = col;
  if (dark) {
    g.beginPath(); g.arc(cx, cy, 5.6, 0, Math.PI * 2); g.fill();
    g.lineWidth = 1.8;
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 8.4, cy + Math.sin(a) * 8.4);
      g.lineTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
      g.stroke();
    }
  } else {
    g.beginPath(); g.arc(cx, cy, 7.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = ui.color('#222c38', 'fill');
    g.beginPath(); g.arc(cx + 3.8, cy - 3.4, 6.5, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function draw() {
  if (!ui.ctx()) return;
  ui.clear('#0b0e14');
  try { if (LG.art) LG.art.backdrop(); } catch (e) { complain('背景', e); }

  ui.roundRect(0, 0, ui.W, 90, 0, '#1d242e');
  try { if (LG.art) LG.art.panda(36, 23, 0.22, { shadow: false }); } catch (e) { complain('吉祥物', e); }
  ui.text('学习游戏盒', 57, 24, 18, '#eef3f9', 'left');
  ui.button('__nav', cur < 0 ? '今日五词 ›' : '返回大厅 ›', 212, 6, 108, 34, { bg: '#222c38', size: 13 });
  themeButton();

  /* 词库选择占满一整行，看到就知道是个下拉，不是切玩法 */
  ui.roundRect(20, 46, 352, 34, 10, '#222c38');
  ui.zone('__dd', 20, 46, 352, 34);
  ui.text(ui.fit('词库 · ' + LG.dicts.label(), 314, 13), 32, 63, 13, '#cfd8e3', 'left');
  ui.text('▾', 354, 63, 13, '#8794a7', 'right');

  if (cur < 0) {
    LG.grove.draw(dictStats());
  } else {
    /* 玩法名 + 本词库进度 */
    if (headTick++ % 15 === 0) refreshHead();
    ui.text(headText, ui.W / 2, 108, 12, '#8794a7');
    if (inst && inst.draw) inst.draw();
  }

  if (toast && Date.now() < toastUntil) {
    ui.roundRect(24, ui.H - 62, ui.W - 48, 48, 14, 'rgba(11,14,20,.94)');
    ui.text(ui.fit(toast, ui.W - 68, 14), ui.W / 2, ui.H - 38, 14, '#eef3f9');
  }

  /* 弹层最后画，压在上面。出错别再静默吞掉——真机上看不见白屏更难查 */
  try { LG.dd.draw(); } catch (e) { complain('词库列表', e); }
  try { LG.imp.draw(); } catch (e) { complain('导入面板', e); }
}

function complain(what, e) {
  try {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[学习游戏盒] ' + what + '绘制失败: ' + (e && e.message));
    }
  } catch (e2) {}
}

/* 启动：主题 → 私有词库（文件为准）→ 上次选的词库 */
try { LG.theme.restore(); } catch (e) {}
try {
  LG.dicts.setUser(LG.dictfile.loadUser());
  LG.dicts.restore();
} catch (e) {}

layout();
switchGame(-1);

/* 图片是异步加载的：加载完重画一帧，回合制玩法才不会一直停在兜底形状上 */
try {
  LG.assets.ready(function (st) {
    if (st.failed && typeof console !== 'undefined' && console.warn) {
      console.warn('[学习游戏盒] ' + st.failed + '/' + st.total + ' 张素材没加载出来，已退回手绘形状');
    }
    refreshHead();
    draw();
  });
  LG.assets.load();
} catch (e) {}

/* 导入成功：刷新列表 → 切到新词库 → 重开玩法（SRS 不动） */
LG.imp.onDone = function (dict, extra) {
  try {
    LG.dicts.setUser(LG.dictfile.loadUser());
    LG.dicts.setId(dict.id);
  } catch (e) {}
  switchGame(cur);
  toast = '已导入：' + dict.short + '（' + dict.count + ' 词）' + (extra ? ' ' + extra : '');
  toastUntil = Date.now() + 3200;
  draw();
};

/* 浏览器演示层用；真机无副作用 */
LG.redraw = draw;
/* 当前玩法实例：自测要读状态，真机 Console 里排查也方便 */
LG.instance = function () { return inst; };
LG.goto = function (i) { switchGame(i); };
G.__LG_START = function () { layout(); switchGame(0); };
G.__LG_TOUCH = function (t) { onStart(t); onEnd(); };   // 一次完整点击
G.__LG_DOWN = onStart;
G.__LG_MOVE = onMove;
G.__LG_UP = onEnd;
G.__LG_DRAW = draw;
