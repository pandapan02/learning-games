/* 接单词：90 秒限时，四张中文卡守在四角，点中题面英文词的那张。
   点对 +1 分并累计连击；点错只扣 3 秒、该卡变灰，题目保留到点对为止。
   实时玩法：由 game.js 的帧循环调用 update()，倒计时用帧间隔推进，不另开定时器。 */
(function (LG) {
  var TOTAL = 90, CORNERS = [[107, 352], [283, 352], [107, 604], [283, 604]];

  function meaningOf(w) {
    return String((w && w.t) || '').split(/[；;，,、]/)[0].trim() || String((w && w.n) || '');
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  LG.register({
    id: 'catch', name: '接单词', kind: 'game',
    mount: function (ctx) {
      var u = ctx.ui, A = LG.art;
      var sfx = function (n) { if (LG.sfx) LG.sfx.play(n); };
      var list = (ctx.dict || []).filter(function (w) { return w && w.n && w.t; });
      var target = null, cards = [], score = 0, streak = 0, best = 0;
      var timeLeft = TOTAL, lastTick = 0, last = 0, nextIn = 0, accept = false;
      var over = false, dead = false, lastFrame = 0;

      function endGame() {
        if (over) return;
        over = true; accept = false;
        sfx('finish');
        ctx.finish('接对 ' + score + ' 个');
      }
      function nextQuestion() {
        if (over || !list.length) return;
        target = list[Math.floor(Math.random() * list.length)];
        var rightT = meaningOf(target);
        var pool = list.filter(function (x) { return x !== target && meaningOf(x) !== rightT; });
        shuffle(pool);
        var opts = [{ o: target, right: true }];
        for (var k = 0; k < pool.length && opts.length < 4; k++) {
          if (opts.every(function (it) { return meaningOf(it.o) !== meaningOf(pool[k]); })) {
            opts.push({ o: pool[k], right: false });
          }
        }
        shuffle(opts);
        var now = Date.now();
        cards = opts.map(function (it, idx) {
          return {
            w: it.o, right: it.right, text: meaningOf(it.o), disabled: false,
            cx: CORNERS[idx][0], cy: CORNERS[idx][1], born: now, wrongAt: 0, popAt: 0
          };
        });
        accept = true;
      }
      function onPick(card) {
        if (over || !accept || !card || card.disabled) return;
        var now = Date.now();
        if (card.right) {
          accept = false;
          score++; streak++; if (streak > best) best = streak;
          card.popAt = now;
          sfx(streak >= 3 && streak % 3 === 0 ? 'streak' : 'pickup');
          ctx.onResult(target.n, true, 2);
          nextIn = 260;
        } else {
          streak = 0;
          timeLeft = Math.max(0, timeLeft - 3);
          card.disabled = true; card.wrongAt = now;
          sfx('hit');
          ctx.onResult(target.n, false, 0);
          if (timeLeft <= 0) endGame();
        }
      }
      function onTouch(id) {
        if (dead || over) return;
        if (id === '__again' || id === '__home') return;   // 外壳处理
        var m = /^card:(\d+)$/.exec(id || '');
        if (m) onPick(cards[+m[1]]);
      }
      function drawCard(g, c, now) {
        var x = c.cx - 79, y = c.cy - 64, w = 158, h = 128;
        var age = Math.max(0, now - c.born);
        var k = Math.min(1, age / 170);
        var scale = 0.86 + 0.14 * (1 - (1 - k) * (1 - k));
        var shake = 0;
        if (c.wrongAt && now - c.wrongAt < 340) {
          var t = (now - c.wrongAt) / 340;
          shake = Math.sin((now - c.wrongAt) / 26) * 6 * (1 - t);
        }
        g.save();
        g.translate(c.cx + shake, c.cy);
        g.scale(scale, scale);
        g.translate(-c.cx, -c.cy);
        var bg = '#1d242e', bd = '#2c3646', fg = '#eef3f9';
        if (c.right && c.popAt) { bg = '#243027'; bd = '#8fdca8'; fg = '#8fdca8'; }
        else if (c.disabled) { bg = '#141a22'; bd = '#3a1f28'; fg = '#8794a7'; }
        A.shadow(x, y + 4, w, h, 18);
        u.roundRect(x, y, w, h, 18, bg, bd);
        if (c.disabled) u.text('×', x + w - 18, y + 18, 15, '#ff8a8a');
        else if (c.right && c.popAt) u.text('✓', x + w - 18, y + 18, 15, '#8fdca8');
        var size = 19, rows = u.wrap(c.text, w - 26, size);
        while (size > 12 && (rows.length > 3 || c.text.split(/\s+/).some(function (tk) { return u.measure(tk, size) > w - 26; }))) {
          size--; rows = u.wrap(c.text, w - 26, size);
        }
        rows = rows.slice(0, Math.max(2, Math.floor((h - 24) / (size + 4))));
        rows.forEach(function (line, li) {
          u.text(u.fit(line, w - 26, size), c.cx, c.cy + (li - (rows.length - 1) / 2) * (size + 4) + 1, size, fg);
        });
        g.restore();
      }
      function draw() {
        var now = Date.now();
        if (!list.length) {
          A.panda(195, 280, 1.05);
          u.text('这本词库是空的', 195, 392, 21, '#eef3f9');
          u.text('点顶部词库，换一本再试', 195, 436, 14, '#cfd8e3');
          A.action('__home', '返回大厅', 85, 520, 220);
          return;
        }
        if (over) {
          A.panel(36, 250, 318, 356, { r: 24 });
          A.panda(195, 322, .82);
          u.text('时间到', 195, 430, 26, '#eef3f9');
          u.text('接对 ' + score + ' 个' + (best >= 3 ? ' · 最长连击 ' + best : ''), 195, 470, 19, '#ffc857');
          A.action('__again', '再来一局', 54, 524, 130, 46);
          u.button('__home', '返回大厅', 206, 524, 130, 46, { size: 16, bg: '#222c38' });
          return;
        }
        u.text('得分 ' + score, 20, 140, 17, '#eef3f9', 'left');
        u.text(streak >= 2 ? '连击 ' + streak : '接单词', 195, 140, 15, streak >= 2 ? '#8fdca8' : '#8794a7');
        var secs = Math.ceil(timeLeft);
        u.text('时间 ' + secs + 's', 370, 140, 17, secs <= 10 ? '#ff8a8a' : '#cfd8e3', 'right');
        /* 时间条 */
        u.roundRect(16, 158, 358, 8, 4, '#222c38');
        var ratio = Math.max(0, Math.min(1, timeLeft / TOTAL));
        if (ratio > 0) u.roundRect(16, 158, Math.max(8, 358 * ratio), 8, 4, secs <= 10 ? '#ff8a8a' : secs <= 25 ? '#ffc857' : '#8fdca8');

        /* 题面 */
        A.panel(16, 178, 358, 74, { r: 20 });
        u.text('接住它的中文', 195, 198, 12.5, '#8794a7');
        u.text(u.fit(target ? target.n : '', 320, 29), 195, 228, 29, '#eef3f9');

        /* 四角卡牌场地 */
        A.panel(16, 264, 358, 440, { r: 22, fill: '#141a22' });
        var g = u.ctx();
        if (g) cards.forEach(function (c) { drawCard(g, c, now); });
        cards.forEach(function (c, idx) {
          if (accept && !c.disabled && !c.right) u.zone('card:' + idx, c.cx - 79, c.cy - 64, 158, 128);
          if (accept && c.right) u.zone('card:' + idx, c.cx - 79, c.cy - 64, 158, 128);
        });
        u.text('点对的中文卡 · 点错扣 3 秒 · 点错的那张会变灰', 195, 730, 13, '#8794a7');
      }
      function update() {
        if (dead || over) return false;
        var now = Date.now();
        if (!last) last = now;
        var dt = Math.max(0, Math.min(120, now - last));
        last = now;
        if (nextIn > 0) {
          nextIn -= dt;
          if (nextIn <= 0) { nextIn = 0; nextQuestion(); }
        }
        timeLeft -= dt / 1000;
        if (timeLeft <= 10 && timeLeft > 0) {
          var s = Math.ceil(timeLeft);
          if (s !== lastTick) { lastTick = s; sfx('tick'); }
        }
        if (timeLeft <= 0) { timeLeft = 0; endGame(); return false; }
        return true;
      }

      if (list.length) nextQuestion();
      return {
        draw: draw, onTouch: onTouch, update: update,
        destroy: function () { dead = true; over = true; },
        probe: function () {
          return {
            timeLeft: timeLeft, score: score, streak: streak, best: best, over: over, accept: accept,
            target: target ? target.n : '', targetT: target ? meaningOf(target) : '',
            cards: cards.map(function (c) { return { text: c.text, right: c.right, disabled: c.disabled, cx: c.cx, cy: c.cy }; })
          };
        }
      };
    }
  });
})(globalThis.LG);
