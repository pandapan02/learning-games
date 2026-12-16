/* 词了个词（stack）：羊了个羊式「牌 + 槽位 + 道具」，改成逐层闯关、牌面铺开不重叠。
   一关：4 / 6 / 8 / 10 组词（共 28 组），列数 4 / 4 / 5 / 5，槽位 4 / 3 / 3 / 3，第 2 关起限时 60 / 75 / 90 秒。
   点英文卡或中文卡进槽位，槽里同时出现同一组的中英文就消掉；槽位满或超时 → 这一关重来。
   道具：洗牌 ×3（只打乱还在牌堆里的牌）、撤回 ×3（把槽里最后一张收回牌堆）。
   注：原网页文件头注释写的「3→4→5→6 组、槽位 5/7」与它自己的 LEVELS 配置不一致，这里以可执行配置为准。 */
(function (LG) {
  var LEVELS = [
    { pairs: 4, cols: 4, slots: 4, sec: 0 },
    { pairs: 6, cols: 4, slots: 3, sec: 60 },
    { pairs: 8, cols: 5, slots: 3, sec: 75 },
    { pairs: 10, cols: 5, slots: 3, sec: 90 }
  ];
  var TOTAL_PAIRS = 28;
  var BX = 16, BW = 358, BY = 210, BH = 382;

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  LG.register({
    id: 'stack', name: '词了个词', kind: 'game',
    mount: function (ctx) {
      var u = ctx.ui, A = LG.art;
      var sfx = function (n) { if (LG.sfx) LG.sfx.play(n); };
      var allWords = (function () {
        var seen = {}, all = [];
        (ctx.dict || []).forEach(function (w) {
          if (!w || !/^[A-Za-z]{2,}$/.test(w.n || '') || !w.t || !String(w.t).trim()) return;
          var k = w.n.toLowerCase();
          if (seen[k]) return;
          seen[k] = 1; all.push(w);
        });
        if (!all.length) return [];
        var byUnit = {}, best = null;
        all.forEach(function (w) {
          var key = String(w.u === undefined || w.u === null ? '_' : w.u);
          (byUnit[key] = byUnit[key] || []).push(w);
        });
        Object.keys(byUnit).forEach(function (k) { if (!best && byUnit[k].length >= TOTAL_PAIRS) best = byUnit[k]; });
        var pool = shuffle((best || all).slice()), out = [];
        for (var i = 0; i < TOTAL_PAIRS; i++) out.push(pool[i % pool.length]);
        return out;
      })();

      var level = 0, cards = [], slot = [], levelDone = 0, solvedPairs = 0, wrong = 0;
      var shuffleLeft = 3, undoLeft = 3, tLeft = 0, tick = null;
      var over = false, busy = false, dead = false, msg = '', msgBad = false, timer = null;

      function delay(ms, cb) {
        clearTimeout(timer);
        timer = setTimeout(function () { if (dead) return; cb(); ctx.redraw(); }, ms);
      }
      function flash(text, bad) { msg = text; msgBad = !!bad; }
      function stopTick() { if (tick) { clearInterval(tick); tick = null; } }
      function startTick(cfg) {
        stopTick();
        tLeft = cfg.sec || 0;
        if (!tLeft) return;
        tick = setInterval(function () {
          if (dead || over || busy) return;
          tLeft--;
          if (tLeft <= 0) {
            stopTick(); wrong++;
            slot.forEach(function (c) { ctx.onResult(c.word.n, false, 0); });
            failLevel('时间到');
            return;
          }
          ctx.redraw();
        }, 1000);
      }
      function layoutCards() {
        var cfg = LEVELS[level], n = cards.length, cols = cfg.cols;
        var rows = Math.max(1, Math.ceil(n / cols));
        var gap = cols === 5 ? 7 : 8;
        var w = (BW - (cols - 1) * gap) / cols;
        var h = Math.min(92, (BH - (rows - 1) * gap) / rows);
        var gridH = rows * h + (rows - 1) * gap;
        var top = BY + (BH - gridH) / 2;
        cards.forEach(function (c, i) {
          var col = i % cols, row = Math.floor(i / cols);
          c.x = BX + col * (w + gap);
          c.y = top + row * (h + gap);
          c.w = w; c.h = h;
        });
      }
      function buildLevel(li) {
        var cfg = LEVELS[li];
        cards = []; slot = []; levelDone = 0; msg = ''; msgBad = false;
        var base = 0;
        for (var i = 0; i < li; i++) base += LEVELS[i].pairs;
        for (var p = 0; p < cfg.pairs; p++) {
          var w = allWords[base + p];
          if (!w) continue;
          var zh = String(w.t).split(/[；;，,、]/)[0].trim();
          cards.push({ pair: p, word: w, kind: 'en', text: w.n, state: 'card' });
          cards.push({ pair: p, word: w, kind: 'zh', text: zh, state: 'card' });
        }
        shuffle(cards);
        layoutCards();
        startTick(cfg);
      }
      function finish(win) {
        over = true; stopTick();
        ctx.finish((win ? '通关：' : '结束：') + '配了 ' + solvedPairs + ' / ' + TOTAL_PAIRS + ' 组，错 ' + wrong + ' 次');
      }
      function nextLevel() {
        busy = true; stopTick();
        if (level >= LEVELS.length - 1) {
          flash('全部通关！共配了 ' + solvedPairs + ' 组', false);
          sfx('finish');
          delay(900, function () { finish(true); });
          return;
        }
        flash('第 ' + (level + 1) + ' 关通过！', false);
        delay(900, function () {
          level++; buildLevel(level); busy = false;
        });
      }
      function failLevel(why) {
        busy = true; stopTick();
        flash(why + '，这一关重来', true);
        delay(1300, function () { buildLevel(level); busy = false; });
      }
      function onCard(idx) {
        if (over || busy) return;
        var c = cards[idx];
        if (!c || c.state !== 'card') return;
        var cfg = LEVELS[level];
        if (slot.length >= cfg.slots) return;
        c.state = 'slot'; slot.push(c);
        sfx('click');
        var ia = -1, ib = -1;
        for (var i = 0; i < slot.length && ia < 0; i++) {
          for (var j = i + 1; j < slot.length; j++) {
            if (slot[i].pair === slot[j].pair && slot[i].kind !== slot[j].kind) { ia = i; ib = j; break; }
          }
        }
        if (ia >= 0) {
          var a = slot[ia], b = slot[ib];
          slot.splice(Math.max(ia, ib), 1);
          slot.splice(Math.min(ia, ib), 1);
          a.state = 'gone'; b.state = 'gone';
          solvedPairs++; levelDone++;
          ctx.onResult(a.word.n, true, 2);
          flash('配对成功：' + a.word.n, false);
          if (levelDone >= cfg.pairs) nextLevel();
          return;
        }
        if (slot.length >= cfg.slots) {
          wrong++;
          slot.forEach(function (x) { ctx.onResult(x.word.n, false, 0); });
          failLevel('槽位满了');
        }
      }
      function doShuffle() {
        if (over || busy || shuffleLeft <= 0) return;
        shuffleLeft--;
        var live = [];
        cards.forEach(function (c) { if (c.state === 'card') live.push(c); });
        shuffle(live);
        var k = 0;
        cards = cards.map(function (c) { return c.state === 'card' ? live[k++] : c; });
        flash('洗过了，牌堆重新打乱', false);
        sfx('click');
      }
      function doUndo() {
        if (over || busy || undoLeft <= 0 || !slot.length) return;
        undoLeft--;
        var c = slot.pop();
        c.state = 'card';
        flash('收回一张：' + c.text, false);
        sfx('click');
      }
      function onTouch(id) {
        if (dead || over) return;
        if (id === 'shuffle') { doShuffle(); return; }
        if (id === 'undo') { doUndo(); return; }
        var m = /^card:(\d+)$/.exec(id || '');
        if (m) onCard(+m[1]);
      }
      function fitSize(text, maxW, start) {
        var s = start;
        while (s > 9 && u.measure(text, s) > maxW) s--;
        return s;
      }
      function draw() {
        if (!allWords.length) {
          A.panda(195, 280, 1.05);
          u.text('这本词库没有可用的单词', 195, 392, 21, '#eef3f9');
          u.text('点顶部词库，换一本再试', 195, 436, 14, '#cfd8e3');
          A.action('__home', '返回大厅', 85, 520, 220);
          return;
        }
        if (over) {
          A.panel(36, 240, 318, 360, { r: 24 });
          A.panda(195, 310, .82);
          u.text('全部通关！', 195, 416, 26, '#eef3f9');
          u.text('配了 ' + solvedPairs + ' / ' + TOTAL_PAIRS + ' 组 · 错 ' + wrong + ' 次', 195, 456, 18, '#ffc857');
          A.action('__again', '再来一局', 54, 516, 130, 46);
          u.button('__home', '返回大厅', 206, 516, 130, 46, { size: 16, bg: '#222c38' });
          return;
        }
        var cfg = LEVELS[level];
        u.text('第 ' + (level + 1) + ' / ' + LEVELS.length + ' 关 · 本关 ' + levelDone + ' / ' + cfg.pairs + ' 组', 18, 140, 17, '#eef3f9', 'left');
        if (cfg.sec) {
          var mm = Math.floor(Math.max(0, tLeft) / 60), ss = Math.max(0, tLeft) % 60;
          u.text('⏱ ' + mm + ':' + (ss < 10 ? '0' : '') + ss, 372, 140, 16, tLeft <= 10 ? '#ff8a8a' : '#cfd8e3', 'right');
        } else {
          u.text('不限时', 372, 140, 14, '#8794a7', 'right');
        }
        /* 关卡进度点 */
        for (var d = 0; d < LEVELS.length; d++) {
          u.roundRect(18 + d * 32, 170, 26, 8, 4, d < level ? '#8fdca8' : d === level ? '#ffc857' : '#2c3646');
        }
        /* 道具 */
        [['shuffle', '洗牌 ' + shuffleLeft, shuffleLeft <= 0 || busy], ['undo', '撤回 ' + undoLeft, undoLeft <= 0 || busy || !slot.length]].forEach(function (b, i) {
          var x = 200 + i * 88, off = b[2];
          u.roundRect(x, 162, 82, 36, 11, off ? '#141a22' : '#222c38', '#2c3646');
          u.text(b[1], x + 41, 181, 13, off ? '#6b7688' : '#eef3f9');
          if (!off) u.zone(b[0], x, 162, 82, 36);
        });

        /* 牌堆 */
        cards.forEach(function (c, i) {
          if (c.state !== 'card') return;
          var isEn = c.kind === 'en';
          A.shadow(c.x, c.y + 2, c.w, c.h, 14);
          u.roundRect(c.x, c.y, c.w, c.h, 14, '#1d242e', '#2c3646');
          u.text(isEn ? 'EN' : '中', c.x + 9, c.y + 13, 9.5, isEn ? '#ffc857' : '#8fdca8', 'left');
          u.ctx() && A.circle(u.ctx(), c.x + c.w - 10, c.y + 11, 2.6, isEn ? 'rgb(247,190,92)' : 'rgb(96,190,158)');
          var size = fitSize(c.text, c.w - 10, isEn ? 16 : 15);
          u.text(c.text, c.x + c.w / 2, c.y + c.h / 2 + 5, size, '#eef3f9');
          if (!busy) u.zone('card:' + i, c.x, c.y, c.w, c.h);
        });

        /* 槽位 */
        u.text('槽位', 20, 610, 12.5, '#8794a7', 'left');
        u.text('满格就重来', 370, 610, 12, '#6b7688', 'right');
        var sw = 80, sg = 8, total = cfg.slots * sw + (cfg.slots - 1) * sg, sx = (390 - total) / 2;
        var danger = slot.length >= cfg.slots - 1;
        for (var s = 0; s < cfg.slots; s++) {
          var cx = sx + s * (sw + sg), c2 = slot[s];
          u.roundRect(cx, 624, sw, 64, 14, c2 ? '#1d242e' : '#141a22', danger ? '#ff8a8a' : '#2c3646');
          if (c2) {
            var isEn2 = c2.kind === 'en';
            u.roundRect(cx + 6, 630, 3, 14, 1.5, isEn2 ? '#ffc857' : '#8fdca8');
            u.text(c2.text, cx + sw / 2, 660, fitSize(c2.text, sw - 10, 14), '#eef3f9');
          }
        }

        u.text(u.fit(msg || '点英文卡和它的中文卡，槽里凑成一对就消', 352, 14), 195, 714, 14, msgBad ? '#ff8a8a' : msg ? '#8fdca8' : '#8794a7');
      }

      if (allWords.length) buildLevel(0);
      return {
        draw: draw, onTouch: onTouch,
        destroy: function () { dead = true; stopTick(); clearTimeout(timer); },
        probe: function () {
          return {
            level: level, cfg: LEVELS[level], cards: cards.map(function (c, i) {
              return { i: i, pair: c.pair, kind: c.kind, text: c.text, word: c.word.n, state: c.state, x: c.x, y: c.y, w: c.w, h: c.h };
            }),
            slot: slot.map(function (c) { return c.text; }),
            levelDone: levelDone, solved: solvedPairs, wrong: wrong,
            shuffleLeft: shuffleLeft, undoLeft: undoLeft, tLeft: tLeft,
            over: over, busy: busy, msg: msg
          };
        }
      };
    }
  });
})(globalThis.LG);
