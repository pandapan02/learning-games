/* 玩法 8：单词对战（Canvas 版）
   逻辑照搬 reference/web-games/duel.js：
   两种模式——各答各的（左右分屏四选一，先到10分赢）/ 抢答（同题谁先点对谁得分）。
   红蓝双色区分队伍，点错闪红不扣分。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'duel',
  name: '对战',
  mount: function (ctx) {
    var ui = ctx.ui;
    var WIN = 10;
    var NAMES = ['红队', '蓝队'];
    var COL = ['#C62828', '#1565C0'];
    var mode = -1;  // -1 选模式 / 0 各答各的 / 1 抢答
    var score = [0, 0], wrong = [0, 0];
    var side = [{ cur: null, opts: [], pool: [] }, { cur: null, opts: [], pool: [] }];
    var raceCur = null, raceOpts = [], raceAns = '', raceLocked = false;
    var tip = '', finished = false;

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function optsFor(word) {
      var right = word.t;
      var pool = ctx.dict.filter(function (x) { return x.t !== right; });
      var opts = [right];
      while (opts.length < 4 && pool.length) {
        opts.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0].t);
      }
      while (opts.length < 4) opts.push('—');
      return shuffle(opts);
    }

    function nextSolo(p) {
      var st = side[p];
      if (score[p] >= WIN) return;
      if (!st.pool.length) st.pool = shuffle(ctx.dict.slice());
      st.cur = st.pool.pop();
      st.opts = optsFor(st.cur);
    }

    function nextRace() {
      if (score[0] >= WIN || score[1] >= WIN) return over(score[0] >= WIN ? 0 : 1);
      raceCur = ctx.dict[Math.floor(Math.random() * ctx.dict.length)];
      raceAns = raceCur.t;
      raceOpts = optsFor(raceCur);
      raceLocked = false;
    }

    function over(p) {
      finished = true;
      ctx.finish(NAMES[p] + ' 赢 ' + score[0] + ' : ' + score[1]);
      tip = NAMES[p] + ' 获胜！';
    }

    function draw() {
      ui.text('单词对战 · 先到 ' + WIN + ' 分', ui.W / 2, 135, 16, '#eef3f9');
      if (mode < 0) {
        ui.text('选模式', ui.W / 2, 250, 24, '#1d242e');
        ui.button('m0', '各答各的 · 左右分屏四选一', 30, 310, 330, 90, { bg: '#1d242e', size: 16 });
        ui.button('m1', '抢答 · 同题谁先点对谁得分', 30, 420, 330, 90, { bg: '#1565C0', size: 16 });
        ui.text('两人同屏时各答各的更不易误触', ui.W / 2, 560, 12, '#8794a7');
        return;
      }
      ui.text(score[0] + '  :  ' + score[1], ui.W / 2, 175, 26, '#eef3f9');
      ui.text(NAMES[0], 100, 208, 15, COL[0]);
      ui.text(NAMES[1], 290, 208, 15, COL[1]);
      if (finished) {
        ui.roundRect(40, 300, ui.W - 80, 160, 16, '#1d242e', '#2c3646');
        ui.text(tip, ui.W / 2, 370, 26, '#1d242e');
        ui.text(score[0] + ' : ' + score[1], ui.W / 2, 420, 18, '#8794a7');
        return;
      }

      if (mode === 0) {
        // 各答各的：左右两栏，每栏 4 个选项
        [0, 1].forEach(function (p) {
          var st = side[p];
          var x0 = 20 + p * 190;
          ui.roundRect(x0, 240, 180, 540, 14, '#0b0e14', COL[p]);
          if (!st.cur) return;
          ui.text(st.cur.n, x0 + 90, 285, 18, COL[p]);
          for (var i = 0; i < st.opts.length; i++) {
            ui.button('s' + p + '_' + i, st.opts[i], x0 + 12, 330 + i * 108, 156, 92,
              { bg: i % 2 ? '#222c38' : '#1d242e', size: 14 });
          }
        });
      } else {
        // 抢答：同题，红蓝各 4 个选项
        if (!raceCur) return;
        ui.roundRect(30, 240, ui.W - 60, 90, 14, '#1d242e', '#2c3646');
        ui.text(raceCur.n, ui.W / 2, 285, 26, '#eef3f9');
        [0, 1].forEach(function (p) {
          ui.text(NAMES[p], 100 + p * 190, 365, 14, COL[p]);
          for (var i = 0; i < raceOpts.length; i++) {
            var col = i % 2, row = Math.floor(i / 2);
            ui.button('r' + p + '_' + i, raceOpts[i], 20 + p * 190 + col * 82, 390 + row * 92, 78, 80,
              { bg: p ? '#1565C0' : '#C62828', size: 13 });
          }
        });
      }
      if (tip) ui.text(tip, ui.W / 2, 790, 14, '#ffc857');
    }

    function onTouch(id) {
      if (mode < 0) {
        if (id === 'm0' || id === 'm1') {
          mode = id === 'm0' ? 0 : 1;
          score = [0, 0]; wrong = [0, 0]; finished = false; tip = '';
          if (mode === 0) { nextSolo(0); nextSolo(1); }
          else nextRace();
        }
        return;
      }
      if (finished) return;
      if (mode === 0 && id.indexOf('s') === 0 && id.charAt(2) === '_') {
        var p = parseInt(id.charAt(1), 10);
        var i = parseInt(id.slice(3), 10);
        var st = side[p];
        if (!st.cur) return;
        if (st.opts[i] === st.cur.t) {
          score[p]++;
          ctx.onResult(st.cur.n, true, 2);
          if (score[p] >= WIN) return over(p);
          nextSolo(p);
          tip = NAMES[p] + ' 答对了';
        } else {
          wrong[p]++;
          ctx.onResult(st.cur.n, false, 0);
          tip = NAMES[p] + ' 选错了，再试';
        }
      } else if (mode === 1 && id.indexOf('r') === 0 && id.charAt(2) === '_') {
        if (raceLocked) return;
        var p2 = parseInt(id.charAt(1), 10);
        var i2 = parseInt(id.slice(3), 10);
        if (raceOpts[i2] === raceAns) {
          raceLocked = true;
          score[p2]++;
          ctx.onResult(raceCur.n, true, 2);
          if (score[p2] >= WIN) return over(p2);
          tip = NAMES[p2] + ' 抢到了！';
          setTimeout(function () { nextRace(); ctx.redraw(); }, 600);
        } else {
          wrong[p2]++;
          ctx.onResult(raceCur.n, false, 0);
          tip = NAMES[p2] + ' 答错了';
        }
      }
      ctx.redraw();
    }

    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
