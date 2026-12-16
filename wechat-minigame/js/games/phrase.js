/* 短语工坊：看中文，把打乱的词块按顺序拼成英文短语（8 条一局）。
   词块 = 短语本身的单词 + 1 个从别的短语借来的干扰词；点已选词块可撤回，删一个 / 跳过照旧。
   数据在 js/phrases.js（LG.phrases），离线可用，不依赖网络。 */
(function (LG) {
  var PER_ROUND = 8;

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  LG.register({
    id: 'phrase', name: '短语工坊', kind: 'word',
    mount: function (ctx) {
      var u = ctx.ui, A = LG.art;
      var ALL = (LG.phrases || []).filter(function (p) { return p && p.n && /\s/.test(p.n) && p.t; });
      var pool = [], cur = null, blocks = [], picked = [], i = 0, score = 0;
      var checked = false, checkedOk = false, over = false, dead = false, timer = null;

      function delay(ms, cb) {
        clearTimeout(timer);
        timer = setTimeout(function () { if (dead) return; cb(); ctx.redraw(); }, ms);
      }
      function finish() {
        if (dead) return;
        over = true;
        ctx.finish('短语工坊：' + i + ' 条，得分 ' + score);
      }
      function next() {
        if (!ALL.length) return;
        if (!pool.length) pool = shuffle(ALL.slice());
        cur = pool.pop();
        picked = []; checked = false; checkedOk = false;
        var words = cur.n.split(/\s+/);
        blocks = words.map(function (w) { return { w: w, used: false }; });
        var guard = 0;
        while (blocks.length <= words.length && guard++ < 40) {
          var other = ALL[Math.floor(Math.random() * ALL.length)] || {};
          var ow = String(other.n || '').split(/\s+/);
          var cand = ow[Math.floor(Math.random() * ow.length)];
          if (cand && !blocks.some(function (b) { return b.w === cand; })) blocks.push({ w: cand, used: false });
        }
        blocks = shuffle(blocks);
      }
      function check() {
        if (checked || over) return;
        checked = true;
        var ok = picked.map(function (idx) { return blocks[idx].w; }).join(' ') === cur.n;
        checkedOk = ok; i++;
        if (ok) { score += 10; ctx.onResult(cur.n, true, 2); }
        else ctx.onResult(cur.n, false, 0);
        if (i >= PER_ROUND) delay(ok ? 950 : 1700, finish);
        else delay(ok ? 950 : 1700, next);
      }
      function skip() {
        if (checked || over || !cur) return;
        ctx.onResult(cur.n, false, 0);
        i++;
        if (i >= PER_ROUND) finish();
        else next();
      }
      function onTouch(id) {
        if (dead || over || !cur) return;
        if (id === 'del') {
          if (checked || !picked.length) return;
          blocks[picked.pop()].used = false;
          return;
        }
        if (id === 'skip') { skip(); return; }
        var m = /^blk:(\d+)$/.exec(id || '');
        if (!m || checked) return;
        var idx = +m[1], b = blocks[idx];
        if (!b) return;
        if (b.used) {
          b.used = false;
          picked = picked.filter(function (v) { return v !== idx; });
          return;
        }
        b.used = true; picked.push(idx);
        if (LG.sfx) LG.sfx.play('pickup');
        if (picked.length === cur.n.split(/\s+/).length) check();
      }
      function drawChip(x, y, text, opt) {
        opt = opt || {};
        var w = opt.w || (u.measure(text, 17) + 24);
        if (opt.shadow !== false) A.shadow(x, y + 2, w, 34, 10);
        u.roundRect(x, y, w, 34, 10, opt.fill || '#1d242e', opt.stroke || '#2c3646');
        u.text(text, x + w / 2, y + 18, opt.size || 17, opt.color || '#eef3f9');
        return w;
      }
      function draw() {
        if (!ALL.length) {
          A.panda(195, 280, 1.05);
          u.text('短语表没有加载出来', 195, 392, 21, '#eef3f9');
          A.action('__home', '返回大厅', 85, 470, 220);
          return;
        }
        if (over) {
          A.panel(24, 190, 342, 380, { r: 24 });
          A.panda(195, 262, .82);
          u.text('短语工坊完成', 195, 370, 25, '#eef3f9');
          u.text('共 ' + i + ' 条 · 得分 ' + score, 195, 410, 21, '#ffc857');
          A.action('__again', '再来一局', 38, 480, 146, 48);
          u.button('__home', '返回大厅', 206, 480, 146, 48, { size: 17, bg: '#222c38' });
          return;
        }
        if (!cur) return;
        u.text('短语工坊 · 第 ' + Math.min(i + 1, PER_ROUND) + ' / ' + PER_ROUND + ' 条', 18, 142, 17, '#eef3f9', 'left');
        u.text('得分 ' + score, 372, 142, 15, '#cfd8e3', 'right');

        /* 中文意思 */
        A.panel(16, 166, 358, 108, { r: 20 });
        u.text('中文意思', 40, 190, 12.5, '#8794a7', 'left');
        A.lines(cur.t, 40, 230, 250, 62, 27, 'left', '#eef3f9');
        A.panda(334, 222, .56, { shadow: false });

        /* 你拼的 */
        u.text('你拼的', 22, 298, 12.5, '#8794a7', 'left');
        A.panel(16, 310, 358, 92, { r: 18, fill: '#141a22' });
        if (!picked.length) {
          u.text('点下面的词块，按顺序拼', 195, 356, 14, '#8794a7');
        } else {
          var items = picked.map(function (idx) { return blocks[idx].w; });
          var lines = [], line = [], lw = 0;
          items.forEach(function (w) {
            var cw = u.measure(w, 17) + 24;
            if (line.length && lw + 6 + cw > 326) { lines.push({ a: line, w: lw }); line = []; lw = 0; }
            if (line.length) lw += 6;
            line.push({ w: w, cw: cw }); lw += cw;
          });
          if (line.length) lines.push({ a: line, w: lw });
          var baseY = lines.length > 1 ? 336 : 356;
          lines.slice(0, 2).forEach(function (ln, li) {
            var cx = 16 + (358 - ln.w) / 2;
            ln.a.forEach(function (it) {
              drawChip(cx, baseY - 17 + li * 36, it.w, { w: it.cw, fill: '#1d242e', stroke: '#ffc857', shadow: false });
              cx += it.cw + 6;
            });
          });
        }

        /* 反馈行 */
        if (checked) {
          var fb = checkedOk ? '✓ ' + cur.n + ' · ' + cur.t : '✗ 正确答案：' + cur.n + ' · ' + cur.t;
          u.text(u.fit(fb, 352, 16), 195, 424, 16, checkedOk ? '#8fdca8' : '#ff8a8a');
        }

        /* 可选词块 */
        u.text('可选的词块', 22, 450, 12.5, '#8794a7', 'left');
        blocks.forEach(function (b, idx) {
          var col = idx % 3, row = Math.floor(idx / 3);
          var x = 22 + col * 118, y = 466 + row * 60;
          if (b.used) {
            u.roundRect(x, y, 110, 52, 14, '#141a22', '#2c3646');
            u.text(u.fit(b.w, 96, 18), x + 55, y + 27, 18, '#6b7688');
          } else {
            A.shadow(x, y + 2, 110, 52, 14);
            u.roundRect(x, y, 110, 52, 14, '#1d242e', '#2c3646');
            u.text(u.fit(b.w, 96, 18), x + 55, y + 26, 18, '#eef3f9');
            if (!checked) u.zone('blk:' + idx, x, y, 110, 54);
          }
        });

        u.text('拼完自动判断 · 点已选的词块可以撤回', 195, 618, 12.5, '#8794a7');
        u.button('del', '删一个', 22, 652, 164, 50, { size: 16, bg: '#222c38' });
        u.button('skip', '跳过', 204, 652, 164, 50, { size: 16, bg: '#222c38' });
      }

      next();
      return {
        draw: draw, onTouch: onTouch,
        destroy: function () { dead = true; clearTimeout(timer); },
        probe: function () {
          return {
            i: i, n: PER_ROUND, over: over, checked: checked, checkedOk: checkedOk, score: score,
            cur: cur ? { n: cur.n, t: cur.t } : null,
            picked: picked.map(function (idx) { return blocks[idx].w; }),
            blocks: blocks.map(function (b) { return { w: b.w, used: b.used }; })
          };
        }
      };
    }
  });
})(globalThis.LG);
