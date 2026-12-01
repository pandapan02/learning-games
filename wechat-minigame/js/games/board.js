/* 玩法 9：单词大富翁（Canvas 版）
   逻辑照搬 reference/web-games/board.js：
   10 格蛇形棋盘、掷骰子 1-3 步、走到格子拼出该词、答对占地、比占地多者胜。
   走到自己地盘跳过，对方地盘可拼单词抢回。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'board',
  name: '大富翁',
  mount: function (ctx) {
    var ui = ctx.ui;
    var DICE = 3;
    var COL = ['#C62828', '#1565C0'];
    var NAMES = ['红队', '蓝队'];
    var SPOTS = [];
    var pos = [0, 0], owned = {}, turn = 0;
    var phase = 'roll', rolling = false;
    var cur = null, typed = '', keys = [], answered = false;
    var tip = '', dice = 0, finished = false;

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    // 蛇形：视觉索引 i → 格子坐标（第1行左到右 0-4，第2行右到左 5-9）
    function cellXY(i) {
      var row = i < 5 ? 0 : 1;
      var col = i < 5 ? i : 9 - i;
      return { x: 22 + col * 70, y: 230 + row * 96 };
    }

    function countOf(p) {
      var c = 0;
      Object.keys(owned).forEach(function (k) { if (owned[k] === p) c++; });
      return c;
    }

    function buildBoard() {
      var picked = shuffle(ctx.dict.slice()).slice(0, 10);
      SPOTS = picked.map(function (w) { return { word: w }; });
      pos = [0, 0]; owned = {}; turn = 0; phase = 'roll';
      dice = 0; tip = ''; finished = false; cur = null;
    }

    function buildKeys() {
      var target = cur.n.replace(/[^a-zA-Z]/g, '').toLowerCase();
      var letters = [];
      for (var i = 0; i < target.length; i++) {
        if (letters.indexOf(target[i]) < 0) letters.push(target[i]);
      }
      var extra = 'aeioustnrhlcdmpbfgwy'.split('');
      var guard = 0;
      while (letters.length < Math.min(10, target.length + 3) && guard++ < 40) {
        var x = extra[Math.floor(Math.random() * extra.length)];
        if (letters.indexOf(x) < 0) letters.push(x);
      }
      keys = shuffle(letters);
    }

    function roll() {
      if (rolling || phase !== 'roll') return;
      rolling = true;
      dice = 1 + Math.floor(Math.random() * DICE);
      var n2 = 1 + Math.floor(Math.random() * DICE);
      var ticks = 0;
      var iv = setInterval(function () {
        dice = 1 + Math.floor(Math.random() * DICE);
        if (++ticks >= 5) {
          clearInterval(iv);
          dice = 1 + Math.floor(Math.random() * DICE);
          rolling = false;
          move(dice);
        }
        ctx.redraw();
      }, 90);
    }

    function move(n) {
      var from = pos[turn];
      var to = Math.min(from + n, SPOTS.length - 1);
      pos[turn] = to;
      tip = NAMES[turn] + ' 走了 ' + (to - from) + ' 步';
      setTimeout(function () { land(to); ctx.redraw(); }, 500);
      ctx.redraw();
    }

    function land(idx) {
      if (idx === SPOTS.length - 1) return roundOver();
      if (owned[idx] === turn) {
        tip = '自己的地盘，直接过';
        setTimeout(function () { turn = 1 - turn; phase = 'roll'; ctx.redraw(); }, 600);
        return;
      }
      cur = SPOTS[idx].word;
      typed = ''; answered = false; phase = 'answer';
      buildKeys();
    }

    function judge() {
      answered = true;
      var ok = typed.toLowerCase() === cur.n.replace(/[^a-zA-Z]/g, '').toLowerCase();
      ctx.onResult(cur.n, ok, ok ? 2 : 0);
      if (ok) {
        var wasOther = owned[pos[turn]] !== undefined && owned[pos[turn]] !== turn;
        owned[pos[turn]] = turn;
        tip = wasOther ? '抢过来了！' : '这块地归你';
        setTimeout(function () { turn = 1 - turn; phase = 'roll'; ctx.redraw(); }, 700);
      } else {
        tip = '拼错了，答案：' + cur.n;
        setTimeout(function () { turn = 1 - turn; phase = 'roll'; ctx.redraw(); }, 1400);
      }
      ctx.redraw();
    }

    function roundOver() {
      phase = 'over'; finished = true;
      var c0 = countOf(0), c1 = countOf(1);
      var winner = c0 === c1 ? '平局' : (c0 > c1 ? NAMES[0] : NAMES[1]) + ' 占领最多';
      ctx.finish(winner + '（' + c0 + ' : ' + c1 + ' 块地）');
      tip = winner;
    }

    function draw() {
      ui.text('大富翁 · 红 ' + countOf(0) + ' 块 : 蓝 ' + countOf(1) + ' 块', ui.W / 2, 140, 16, '#eef3f9');
      ui.text('轮到' + NAMES[turn], ui.W / 2, 168, 14, COL[turn]);

      // 棋盘
      for (var i = 0; i < SPOTS.length; i++) {
        var xy = cellXY(i);
        var o = owned[i];
        var bg = o === 0 ? '#2a1a22' : o === 1 ? '#162638' : '#eef3f9';
        var border = o === 0 ? COL[0] : o === 1 ? COL[1] : '#2c3646';
        ui.roundRect(xy.x, xy.y, 62, 82, 8, bg, border);
        ui.text(String(i + 1), xy.x + 31, xy.y + 14, 10, '#8794a7');
        ui.text(SPOTS[i].word.t.slice(0, 4), xy.x + 31, xy.y + 40, 11, '#eef3f9');
        // 棋子
        [0, 1].forEach(function (p) {
          if (pos[p] === i) {
            ui.roundRect(xy.x + (p ? 36 : 6), xy.y + 60, 20, 16, 8, COL[p]);
          }
        });
      }

      if (phase === 'roll') {
        if (dice) ui.text('骰子 ' + dice + ' 点', ui.W / 2, 450, 22, '#ffc857');
        ui.button('roll', '掷骰子（1-' + DICE + '）', 110, 490, 170, 72, { bg: COL[turn], size: 18 });
      } else if (phase === 'answer') {
        if (!cur) return;
        ui.text('第 ' + (pos[turn] + 1) + ' 格 · ' + NAMES[turn] + ' 拼出', ui.W / 2, 440, 13, '#8794a7');
        ui.text(cur.t, ui.W / 2, 478, 22, '#ffc857');
        var target = cur.n.replace(/[^a-zA-Z]/g, '').toLowerCase();
        var slots = [];
        for (var j = 0; j < target.length; j++) slots.push(typed[j] || '_');
        ui.text(slots.join(' '), ui.W / 2, 518, 20, '#1d242e');
        for (var k = 0; k < keys.length; k++) {
          var col = k % 5, row = Math.floor(k / 5);
          ui.button('k' + k, keys[k], 30 + col * 68, 555 + row * 62, 58, 52, { bg: '#222c38', size: 18 });
        }
        ui.button('del', '删', 40, 700, 80, 48, { bg: '#ffc857', size: 15 });
        ui.button('skip', '不会', 270, 700, 80, 48, { bg: '#8794a7', size: 15 });
      } else if (phase === 'over') {
        ui.roundRect(40, 420, ui.W - 80, 160, 16, '#1d242e', '#2c3646');
        ui.text(tip, ui.W / 2, 480, 24, '#1d242e');
        ui.text(countOf(0) + ' : ' + countOf(1) + ' 块地', ui.W / 2, 530, 18, '#8794a7');
      }
      if (tip && phase !== 'over') ui.text(tip, ui.W / 2, 790, 13, '#ffc857');
    }

    function onTouch(id) {
      if (phase === 'roll') {
        if (id === 'roll') roll();
      } else if (phase === 'answer') {
        if (id.indexOf('k') === 0) {
          if (answered) return;
          var target = cur.n.replace(/[^a-zA-Z]/g, '').length;
          if (typed.length >= target) return;
          typed += keys[parseInt(id.slice(1), 10)];
          if (typed.length === target) judge();
          ctx.redraw();
        } else if (id === 'del') {
          typed = typed.slice(0, -1); ctx.redraw();
        } else if (id === 'skip') {
          if (answered) return;
          answered = true;
          ctx.onResult(cur.n, false, 0);
          tip = '不会，答案：' + cur.n;
          setTimeout(function () { turn = 1 - turn; phase = 'roll'; ctx.redraw(); }, 1200);
          ctx.redraw();
        }
      }
    }

    buildBoard();
    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
