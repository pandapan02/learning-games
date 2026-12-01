/* 玩法 6：单词猜谜（Canvas 版）
   逻辑照搬 reference/web-games/hangman.js：
   挖空 + 按顺序填候选字母、填错掉花瓣、花瓣数跟词长走(3~9)、三档难度。
   花瓣用 ctx 原生画（圆+椭圆），不做音频/动画。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'hangman',
  name: '猜谜',
  mount: function (ctx) {
    var ui = ctx.ui;
    var STAGES = [
      { name: '简单', n: 8, rate: 0.5 },
      { name: '进阶', n: 10, rate: 0.8 },
      { name: '挑战', n: 12, rate: 1.0 }
    ];
    var stage = -1, inStage = 0, right = 0, streak = 0;
    var cur = null, name = '', holes = [], filled = [], cands = [];
    var cursor = 0, wrong = 0, petals = 0, locked = false, tip = '';

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function pool() {
      return ctx.dict.filter(function (w) { return /^[A-Za-z]{3,}$/.test(w.n); });
    }

    function nextQ() {
      if (stage < 0) return;
      if (inStage >= STAGES[stage].n) return finishStage();
      var d = pool();
      if (!d.length) return;
      cur = d[Math.floor(Math.random() * d.length)];
      name = cur.n;
      var rate = STAGES[stage].rate;
      var want = Math.max(1, Math.min(name.length, Math.round(name.length * rate)));
      var idx = [];
      for (var i = 1; i < name.length; i++) idx.push(i);
      shuffle(idx);
      holes = rate >= 1
        ? (function () { var a = []; for (var k = 0; k < name.length; k++) a.push(k); return a; })()
        : idx.slice(0, want).sort(function (a, b) { return a - b; });
      if (!holes.length) holes = [0];
      petals = Math.max(3, Math.min(9, holes.length + 1));
      filled = []; cands = []; cursor = 0; wrong = 0; locked = false;
      tip = '从左到右填';

      holes.forEach(function (h) {
        var c = name[h].toLowerCase();
        if (cands.indexOf(c) < 0) cands.push(c);
      });
      var alpha = 'aeioustrnlcdmpbghwyfk'.split('');
      var guard = 0;
      while (cands.length < 9 && guard++ < 120) {
        var x = alpha[Math.floor(Math.random() * alpha.length)];
        if (cands.indexOf(x) < 0) cands.push(x);
      }
      cands = shuffle(cands);
    }

    function finishStage() {
      var st = STAGES[stage];
      var rate = Math.round(right / Math.max(1, st.n) * 100);
      locked = true;
      ctx.finish(st.name + '：正确率 ' + rate + '%');
      tip = st.name + '：' + right + '/' + st.n + '（' + rate + '%）';
    }

    function drawFlower(cx, cy, r) {
      var g = ui.ctx();
      if (!g) return;
      var left = petals - wrong;
      for (var i = 0; i < petals; i++) {
        var ang = -Math.PI / 2 + i * (Math.PI * 2 / petals);
        var px = cx + Math.cos(ang) * r * 0.62;
        var py = cy + Math.sin(ang) * r * 0.62;
        g.fillStyle = left <= 2 ? '#ffc857' : '#ffc857';
        g.beginPath();
        g.ellipse(px, py, r * 0.42, r * 0.28, ang, 0, 6.284);
        g.fill();
      }
      g.fillStyle = '#1d242e';
      g.beginPath();
      g.arc(cx, cy, r * 0.27, 0, 6.284);
      g.fill();
      ui.text(left > 0 ? String(left) : '谢', cx, cy, 15, '#eef3f9');
    }

    function draw() {
      ui.text('猜谜 · 选难度 / 填字母', ui.W / 2, 140, 16, '#eef3f9');
      if (stage < 0) {
        ui.text('选难度', ui.W / 2, 230, 22, '#1d242e');
        STAGES.forEach(function (s, i) {
          var give = Math.round((1 - s.rate) * 100);
          ui.button('s' + i, s.name + ' · ' + s.n + '题 · ' + (give ? '给' + give + '%字母' : '全挖空'),
            40, 290 + i * 92, 310, 72, { bg: i === 0 ? '#1d242e' : i === 1 ? '#222c38' : '#8794a7', size: 16 });
        });
        return;
      }
      if (!cur) return;

      drawFlower(ui.W / 2, 235, 52);
      ui.text('第 ' + (inStage + 1) + '/' + STAGES[stage].n + ' 题' + (streak >= 2 ? '　连对 ' + streak : ''),
        ui.W / 2, 330, 13, '#8794a7');
      ui.text(cur.t, ui.W / 2, 370, 24, '#eef3f9');
      if (cur.p) ui.text('/' + cur.p + '/', ui.W / 2, 404, 13, '#8794a7');

      // 单词槽
      var cellW = Math.min(28, (ui.W - 60) / name.length);
      var startX = ui.W / 2 - name.length * cellW / 2;
      for (var i = 0; i < name.length; i++) {
        var hi = holes.indexOf(i);
        var x = startX + i * cellW;
        if (hi < 0) {
          ui.text(name[i], x + cellW / 2, 455, 20, '#eef3f9');
        } else {
          var v = filled[hi];
          var isNext = hi === cursor;
          ui.roundRect(x + 1, 434, cellW - 2, 42, 6,
            isNext ? '#1a2230' : '#eef3f9', isNext ? '#ffc857' : '#2c3646');
          ui.text(v || (isNext ? '?' : '_'), x + cellW / 2, 455, 20, v ? '#1d242e' : '#8794a7');
        }
      }

      for (var k = 0; k < cands.length; k++) {
        var col = k % 5, row = Math.floor(k / 5);
        ui.button('c' + k, cands[k].toUpperCase(), 30 + col * 68, 500 + row * 78, 58, 64,
          { bg: '#222c38', size: 22 });
      }
      if (tip) ui.text(tip, ui.W / 2, 700, 15, tip.indexOf('错') >= 0 || tip.indexOf('谢') >= 0 ? '#ffc857' : '#8794a7');
    }

    function pick(k) {
      if (locked || stage < 0) return;
      var c = cands[k];
      var idx = holes[cursor];
      if (c === name[idx].toLowerCase()) {
        filled[cursor] = c;
        cursor++;
        tip = '对了！';
        if (cursor >= holes.length) {
          locked = true; streak++; right++;
          ctx.onResult(name, true, 2);
          tip = '对了！' + name;
          setTimeout(function () { ctx.stage(tip); inStage++; nextQ(); ctx.redraw(); }, 900);
        }
      } else {
        wrong++;
        ctx.onResult(name, false, 0);
        if (wrong >= petals) {
          locked = true; streak = 0;
          tip = '花谢了，答案是 ' + name;
          setTimeout(function () { ctx.finish(tip); inStage++; nextQ(); ctx.redraw(); }, 1200);
        } else {
          tip = '不对，还剩 ' + (petals - wrong) + ' 片花瓣';
        }
      }
      ctx.redraw();
    }

    function onTouch(id) {
      if (stage < 0) {
        if (id.indexOf('s') === 0) {
          stage = parseInt(id.slice(1), 10);
          inStage = 0; right = 0; streak = 0;
          nextQ(); ctx.redraw();
        }
        return;
      }
      if (id.indexOf('c') === 0) pick(parseInt(id.slice(1), 10));
    }

    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
