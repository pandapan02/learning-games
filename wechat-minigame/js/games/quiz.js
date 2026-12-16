/* 玩法 2：四选一（Canvas 版）
   出题逻辑照搬 games/quiz.js：随机抽词 + 3 个干扰项 + 乱序 + 连击计分
   两段式判定：首次错先提示，第二次错才记错（本版简化为点错即提示再点） */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'quiz',
  name: '选择',
  mount: function (ctx) {
    var list = ctx.dict;
    var cur = null, opts = [], right = 0, total = 0, combo = 0;
    var hinted = false, answered = false, tip = '';

    function next() {
      if (!list.length) return;
      answered = false; hinted = false; tip = '';
      cur = list[Math.floor(Math.random() * list.length)];
      var rightT = cur.t;
      var pool = list.filter(function (x) { return x.t !== rightT; });
      opts = [cur];
      while (opts.length < 4 && pool.length) {
        opts.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      opts.sort(function () { return Math.random() - 0.5; });
    }

    function draw() {
      var ui = ctx.ui;
      var A = LG.art;
      ui.text('四选一 · 共 ' + total + ' 题　答对 ' + right +
        (combo >= 2 ? '　连击 ' + combo : ''), ui.W / 2, 150, 15, '#8794a7');

      A.panel(30, 185, ui.W - 60, 220, { r: 24 });
      A.panda(330, 356, .36, { shadow: false });
      ui.text(cur.n, ui.W / 2, 260, 42, '#eef3f9');
      ui.text('/' + cur.p + '/', ui.W / 2, 320, 17, '#8794a7');
      ui.text('选出正确的中文意思', ui.W / 2, 370, 14, '#8794a7');

      opts.forEach(function (o, i) {
        var col = i % 2, row = Math.floor(i / 2);
        var x = 30 + col * 172, y = 440 + row * 92;
        ui.button('q' + i, o.t, x, y, 158, 76, { bg: '#1d242e', size: 17 });
      });

      if (tip) ui.text(tip, ui.W / 2, 650, 16, '#ffc857');
    }

    function onTouch(id) {
      if (id.indexOf('q') !== 0 || answered) return;
      var idx = parseInt(id.slice(1), 10);
      var chosen = opts[idx];
      var ok = chosen.t === cur.t;
      total++;
      if (ok) {
        answered = true;
        right++; combo++;
        ctx.onResult(cur.n, true, 2);
        tip = '答对了！' + (combo >= 2 ? ' 连击 ' + combo : '');
        ctx.redraw();
        setTimeout(function () { next(); ctx.redraw(); }, 500);
      } else if (!hinted) {
        hinted = true;
        combo = 0;
        tip = '再想想，答案以「' + cur.t.charAt(0) + '」开头';
      } else {
        answered = true;
        combo = 0;
        tip = '正确答案：' + cur.t;
        ctx.onResult(cur.n, false, 0);
        ctx.redraw();
        setTimeout(function () { next(); ctx.redraw(); }, 1200);
      }
    }

    next();
    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
