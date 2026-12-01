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
    wx.onTouchStart(function (e) { onTouch(e.touches[0]); });
  } else if (G.__canvas) {
    ui.init(G.__canvas, G.__dpr || 1);
  }
}

function onTouch(t) {
  if (!t) return;
  var id = ui.hit(t.clientX, t.clientY);
  if (!id) return;
  if (id === '__nav') { switchGame((cur + 1) % games.length); return; }
  if (inst && inst.onTouch) inst.onTouch(id);
  draw();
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
    dict: DICT.words,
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

function draw() {
  if (!ui.ctx()) return;
  ui.clear('#0b0e14');
  var g = games[cur];

  ui.roundRect(0, 0, ui.W, 92, 0, '#1d242e');
  ui.text('学习游戏盒', 20, 34, 22, '#eef3f9', 'left');
  ui.text('湘鲁版四上 · ' + DICT.count + ' 词', 20, 66, 13, '#8794a7', 'left');
  ui.button('__nav', g.name + ' ›', 268, 24, 104, 44,
    { bg: '#222c38', size: 15 });
  /* 存档进度条：已学/掌握/待复习 + 宠物等级 */
  try {
    var st = LG.srs.stats();
    ui.text('已学 ' + st.seen + ' · 掌握 ' + st.master + ' · 待复习 ' + st.due +
      ' · 宠物 Lv' + LG.petLevel(), ui.W / 2, 112, 12, '#8794a7');
  } catch (e) {}

  if (inst && inst.draw) inst.draw();

  if (toast && Date.now() < toastUntil) {
    ui.roundRect(30, ui.H - 110, ui.W - 60, 62, 12, 'rgba(11,14,20,.94)');
    ui.text(toast, ui.W / 2, ui.H - 79, 15, '#eef3f9');
  }
}

layout();
switchGame(0);

/* 浏览器演示：暴露给 mock 层用；真机无副作用 */
G.__LG_START = function () { layout(); switchGame(0); };
G.__LG_TOUCH = onTouch;
G.__LG_DRAW = draw;
