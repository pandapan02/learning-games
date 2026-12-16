/* 玩法 3：连线/配对（Canvas 版）
   逻辑照搬 reference/web-games/match.js：
   每组 4 对、左右各洗牌、点左再点右、成对消掉、5 组结算。
   DOM 列表换成 ui.button 两列按钮。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'match',
  name: '连线',
  mount: function (ctx) {
    var ui = ctx.ui;
    var PAIRS = 4, GROUPS = 5;
    var score = 0, round = 0, left = [], right = [];
    var selL = null, selR = null, locked = false, done = false, tip = '';

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function newRound() {
      var d = ctx.dict;
      if (!d.length) return;
      var pool = shuffle(d.slice());
      // 消除标记属于本轮，不能污染共享词库或下一轮。
      var picked = pool.slice(0, Math.min(PAIRS, pool.length)).map(function (w) {
        return { n: w.n, t: w.t, _gone: false };
      });
      left = shuffle(picked.slice());
      right = shuffle(picked.slice());
      selL = selR = null; locked = false;
    }

    function next() {
      if (round >= GROUPS) {
        done = true;
        ctx.finish('连线完成 ' + GROUPS + ' 组，得分 ' + score);
        return;
      }
      newRound();
    }

    function draw() {
      ui.text('连线 · 第 ' + Math.min(round + 1, GROUPS) + '/' + GROUPS + ' 组　得分 ' + score,
        ui.W / 2, 140, 16, '#eef3f9');
      ui.text('点左边英文，再点右边中文', ui.W / 2, 168, 13, '#8794a7');
      if (done) {
        var A = LG.art;
        A.panel(40, 240, ui.W - 80, 340, { r: 24 });
        A.panda(195, 306, .78);
        ui.text('连线完成', ui.W / 2, 400, 28, '#eef3f9');
        ui.text('共 ' + GROUPS + ' 组　得分 ' + score, ui.W / 2, 438, 18, '#ffc857');
        A.action('__again', '再来一局', 62, 492, 128, 46);
        ui.button('__home', '返回大厅', 200, 492, 128, 46, { size: 16, bg: '#222c38' });
        return;
      }
      for (var i = 0; i < left.length; i++) {
        var it = left[i];
        var x = 24, y = 210 + i * 116;
        var isSel = selL === it;
        ui.button('L' + i, it.n, x, y, 158, 96, {
          bg: isSel ? '#ffc857' : (it._gone ? '#2c3646' : '#1d242e'),
          size: 16, color: it._gone ? '#8794a7' : '#eef3f9'
        });
      }
      for (var j = 0; j < right.length; j++) {
        var rt = right[j];
        var x2 = 208, y2 = 210 + j * 116;
        var isSel2 = selR === rt;
        ui.button('R' + j, rt.t, x2, y2, 158, 96, {
          bg: isSel2 ? '#ffc857' : (rt._gone ? '#2c3646' : '#222c38'),
          size: 16, color: rt._gone ? '#8794a7' : '#eef3f9'
        });
      }
      if (tip) ui.text(tip, ui.W / 2, 720, 15, '#ffc857');
    }

    function tryMatch() {
      if (!selL || !selR || locked) return;
      var ok = selL.n === selR.n;
      ctx.onResult(selL.n, ok, ok ? 2 : 0);
      if (ok) {
        score += 5;
        selL._gone = true; selR._gone = true;
        selL = selR = null;
        tip = '对了！+5';
        var remain = left.filter(function (x) { return !x._gone; }).length;
        if (remain === 0) {
          round++;
          locked = true;
          setTimeout(function () { next(); ctx.redraw(); }, 500);
        } else {
          ctx.redraw();
        }
      } else {
        locked = true;
        tip = '不是一对，再看看';
        selL = selR = null;
        ctx.redraw();
        setTimeout(function () { locked = false; tip = ''; ctx.redraw(); }, 700);
      }
    }

    function onTouch(id) {
      if (done) return;
      if (id.charAt(0) === 'L') {
        var li = parseInt(id.slice(1), 10);
        if (left[li] && !left[li]._gone && !locked) { selL = left[li]; ctx.redraw(); tryMatch(); }
      } else if (id.charAt(0) === 'R') {
        var ri = parseInt(id.slice(1), 10);
        if (right[ri] && !right[ri]._gone && !locked) { selR = right[ri]; ctx.redraw(); tryMatch(); }
      }
    }

    next();
    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
