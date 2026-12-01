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
require('./js/store.js');
require('./js/dicts.js');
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

var ui = LG.ui;
var DICT = LG.dict;
var games = LG.games;
var cur = 0;          // 当前玩法索引
var inst = null;      // 当前玩法实例
var toast = '';
var toastUntil = 0;

function layout() {
  if (typeof wx !== 'undefined' && wx.getSystemInfoSync) {
    var info = wx.getSystemInfoSync();
    ui.init(wx.createCanvas(), info.pixelRatio || 1);
    wx.onTouchStart(function (e) { onStart(e.touches[0]); });
    wx.onTouchMove(function (e) { onMove(e.touches[0]); });
    wx.onTouchEnd(function () { onEnd(); });
  } else if (G.__canvas) {
    ui.init(G.__canvas, G.__dpr || 1);
  }
}

/* 触点分三种事件：列表要能拖动滚动，所以按下不当场算点击 */
function onStart(t) {
  if (!t) return;
  var x = t.clientX, y = t.clientY;
  if (LG.dd.isOpen()) { LG.dd.start(x, y); return; }
  if (LG.imp.isOpen()) { LG.imp.tap(x, y); draw(); return; }

  var id = ui.hit(x, y);
  if (!id) return;
  if (id === '__dd') { LG.dd.open(); draw(); return; }
  if (id === '__nav') { switchGame((cur + 1) % games.length); return; }
  if (inst && inst.onTouch) inst.onTouch(id);
  draw();
}

function onMove(t) {
  if (!t) return;
  if (LG.dd.isOpen() && LG.dd.move(t.clientX, t.clientY)) draw();
}

function onEnd() {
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

function switchGame(i) {
  if (inst && inst.destroy) inst.destroy();
  /* 离开玩法时兜底结算（防止没调 finish 就切走） */
  try { LG.roundEnd(''); } catch (e) {}
  cur = i;
  try { LG.roundBegin(); } catch (e) {}
  toast = '';
  if (games[cur].mount) inst = games[cur].mount(makeCtx());
  else inst = null;
  draw();
}

function makeCtx() {
  return {
    dict: LG.dicts.words(),
    ui: ui,
    /* 每次答题 → 写 SRS / 错题本 / 宠物成长（存 wx Storage） */
    onResult: function (word, ok, score) {
      try { LG.record(word, ok, score); } catch (e) {}
    },
    stage: function (s) { toast = s; toastUntil = Date.now() + 1600; },
    /* 一局结束 → 存成绩码 + 结算宠物成长，toast 显示结果 */
    finish: function (s) {
      var out = null;
      try { out = LG.roundEnd(s); } catch (e) {}
      if (out) {
        toast = s + ' · 宠物+' + out.pet.gain + ' Lv' + out.pet.level;
        toastUntil = Date.now() + 2600;
        G.__LG_LAST = out.result;
      } else {
        toast = s; toastUntil = Date.now() + 2000;
      }
    },
    redraw: draw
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

function draw() {
  if (!ui.ctx()) return;
  ui.clear('#0b0e14');
  var g = games[cur];

  ui.roundRect(0, 0, ui.W, 92, 0, '#1d242e');
  ui.text('学习游戏盒', 20, 28, 20, '#eef3f9', 'left');
  ui.button('__nav', g.name + ' ›', 264, 52, 108, 36,
    { bg: '#222c38', size: 14 });

  /* 右上角词库下拉：按钮上就是当前词库名，太长截断加省略号 */
  ui.roundRect(20, 52, 224, 36, 12, '#222c38');
  ui.zone('__dd', 20, 52, 224, 36);
  ui.text(ui.fit(LG.dicts.label(), 176, 13), 32, 70, 13, '#cfd8e3', 'left');
  ui.text('▾', 230, 70, 13, '#8794a7', 'right');

  /* 存档进度条：本词库已学/待复习 + 宠物等级 */
  try {
    var st = dictStats();
    ui.text('已学 ' + st.seen + '/' + st.total + ' · 待复习 ' + st.due +
      ' · 宠物 Lv' + LG.petLevel(), ui.W / 2, 112, 12, '#8794a7');
  } catch (e) {}

  if (inst && inst.draw) inst.draw();

  if (toast && Date.now() < toastUntil) {
    ui.roundRect(30, ui.H - 110, ui.W - 60, 62, 12, 'rgba(11,14,20,.94)');
    ui.text(ui.fit(toast, ui.W - 80, 15), ui.W / 2, ui.H - 79, 15, '#eef3f9');
  }

  /* 弹层最后画，压在上面 */
  try { LG.dd.draw(); LG.imp.draw(); } catch (e) {}
}

/* 启动：先读私有词库（文件为准），再恢复上次选的词库 */
try {
  LG.dicts.setUser(LG.dictfile.loadUser());
  LG.dicts.restore();
} catch (e) {}

layout();
switchGame(0);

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
G.__LG_START = function () { layout(); switchGame(0); };
G.__LG_TOUCH = function (t) { onStart(t); onEnd(); };   // 一次完整点击
G.__LG_DOWN = onStart;
G.__LG_MOVE = onMove;
G.__LG_UP = onEnd;
G.__LG_DRAW = draw;
