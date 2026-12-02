/* ══════════════════════════════════════════════════════════
   找配对 · matchup
   ──────────────────────────────────────────────────────────
   满屏散落词块，点住一对（英文 + 它的中文）就一起消掉。
   全部消完过关。

   这是一个「模板 / 灵感库」里的参考实现，不是正式玩法。
   它在两个地方值得抄：
     1 散落布局：先算网格再抖随机偏移，看起来乱但不会叠
     2 塌缩动画：消掉后剩下的块往下挤，不是原地消失

   要当成正式玩法用，把它复制到 games/ 下、在 index.html 加一行。

   参考来源：OpenGame 的 block-blast 元数据（8×8 网格 + 满行消除），
   把「几何块填格」换成了「词义配对」，机制不同但布局思路一样。
   ══════════════════════════════════════════════════════════ */

LG.register({
  id: 'matchup',
  kind: 'game',   // 限时清屏，有失败
  name: '🧩 找配对',
  icon: '🧩',
  goal: '看到英文能立刻想起中文意思，一局消掉 8 组',
  desc: '满屏词块，点住能配的两个一起消掉；点错的扣一次机会',
  subjects: ['en'],

  mount: function (root, ctx) {
    var dict = (ctx.dict || []).slice();

    /* ── 配置 ── */
    var PAIRS = 8;          // 一局几组
    var COLS = 3;           // 散落网格的列数（4 列时块宽只有 71px，playground 会折行）
    var LIVES = 3;          // 允许点错几次
    var JITTER = 7;         // 抖动像素。14 时相邻块会压 20px，7 刚好有散落感又不重叠

    /* ── 状态 ── */
    var tiles = [];         // [{id, text, pairId, side, x, y, w, h, gone, el}]
    var picked = null;      // 当前选中的块
    var cleared = 0;        // 已消掉几组
    var lives = LIVES;
    var lock = false;       // 动画期间不收点击
    var timer = null;

    /* ── 选词：从词库随机抽 PAIRS 个，跳过没有释义的 ── */
    var usable = dict.filter(function (w) {
      return w.name && w.trans && w.trans.length;
    });
    shuffle(usable);
    var pickedWords = usable.slice(0, Math.min(PAIRS, usable.length));

    if (pickedWords.length < 2) {
      root.innerHTML = '<div class="lgEmpty">词库太小，至少要有 2 个词</div>';
      return {};
    }

    /* ── 造块：每个词出两块（英文一块、中文一块）── */
    pickedWords.forEach(function (w, i) {
      tiles.push({ id: 'e' + i, pairId: i, side: 'en', text: w.name });
      tiles.push({ id: 'c' + i, pairId: i, side: 'cn', text: w.trans[0] });
    });
    shuffle(tiles);

    /* ── 先建 DOM，再算布局（算布局要用 board 的真实宽度）── */
    root.innerHTML =
      '<div class="lgMtWrap">' +
        '<div class="lgMtBar">' +
          '<span class="lgMtLeft">配对 <b id="lgMtDone">0</b> / ' + pickedWords.length + '</span>' +
          '<span class="lgMtLives" id="lgMtLives"></span>' +
        '</div>' +
        '<div class="lgMtBoard" id="lgMtBoard"></div>' +
        '<div class="lgMtHint" id="lgMtHint">点一个英文，再点它的中文</div>' +
      '</div>';

    var board = root.querySelector('#lgMtBoard');
    var elDone = root.querySelector('#lgMtDone');
    var elLives = root.querySelector('#lgMtLives');
    var elHint = root.querySelector('#lgMtHint');

    board.style.position = 'relative';

    // 画块
    tiles.forEach(function (t) {
      var d = document.createElement('div');
      d.className = 'lgMtTile lgMt' + (t.side === 'en' ? 'En' : 'Cn');
      d.textContent = t.text;
      d.setAttribute('data-id', t.id);
      d.setAttribute('data-pair', String(t.pairId));   // 调试用：同编号的两块才是一对
      t.el = d;
      board.appendChild(d);
    });

    // 块都进了 DOM 才量得到真实高度（中文会折行），所以布局放在这里
    layout();

    paintLives();
    bindTap();

    /* ══════════ 布局 ══════════ */

    /* 统一的排布：块宽要给左右抖动各留 JITTER，行高按该行最高那块算。
       原来固定 62px 高 + 抖动不占位，中文一折行就压到邻块上。 */
    function place(list, animate) {
      var W = (board && board.clientWidth) || (root.clientWidth) || 340;
      var gap = 8;
      var cellW = Math.floor((W - gap * (COLS + 1)) / COLS);
      var cw = Math.max(64, cellW - JITTER * 2);

      // 1) 先定宽度；长词缩字号，别硬断成两行
      list.forEach(function (t) {
        t.w = cw;
        if (t.el) {
          var n = (t.text || '').length;
          t.el.style.fontSize = n > 11 ? '12px' : n > 9 ? '13px' : n > 7 ? '15px' : '';
          t.el.style.width = cw + 'px';
        }
      });

      // 2) 量真实高度，逐行取最大值
      var rows = [];
      list.forEach(function (t, i) {
        var r = Math.floor(i / COLS);
        var h = (t.el && t.el.offsetHeight) || 62;
        rows[r] = Math.max(rows[r] || 0, h);
      });

      // 3) 纵向抖动只能用行内剩下的空隙
      var y = 10, rowTop = [];
      rows.forEach(function (h, r) { rowTop[r] = y; y += h + 10; });

      list.forEach(function (t, i) {
        var col = i % COLS;
        var row = Math.floor(i / COLS);
        var jx = (Math.random() * 2 - 1) * JITTER;
        var own = (t.el && t.el.offsetHeight) || 62;
        var slack = Math.max(0, rows[row] - own);
        var jy = (Math.random() * 2 - 1) * Math.min(JITTER * 0.6, slack / 2);

        t.gx = gap + JITTER + col * (cw + JITTER * 2 + gap);
        t.gy = rowTop[row];
        t.x = Math.round(Math.max(2, Math.min(W - cw - 2, t.gx + jx)));
        t.y = Math.round(t.gy + jy);

        if (t.el) {
          t.el.style.transition = animate
            ? 'transform .28s cubic-bezier(.2,.9,.3,1)'
            : 'none';
          t.el.style.transform = 'translate(' + t.x + 'px,' + t.y + 'px)';
        }
      });

      board.style.height = (y + 10) + 'px';
    }

    function layout() { place(tiles, false); }

    /* ══════════ 交互 ══════════ */

    function bindTap() {
      board.addEventListener('click', onTap);
    }

    function onTap(e) {
      if (lock) return;
      var el = e.target.closest('.lgMtTile');
      if (!el) return;
      var id = el.getAttribute('data-id');
      var t = tiles.find(function (x) { return x.id === id; });
      if (!t || t.gone) return;

      // 第一次点：选中
      if (!picked) {
        picked = t;
        el.classList.add('sel');
        elHint.textContent = '再点它的' + (t.side === 'en' ? '中文' : '英文');
        return;
      }

      // 点自己：取消
      if (picked === t) {
        picked = null;
        el.classList.remove('sel');
        elHint.textContent = '点一个英文，再点它的中文';
        return;
      }

      // 同边（英文点英文 / 中文点中文）：换选
      if (picked.side === t.side) {
        tiles.forEach(function (x) { if (x.el) x.el.classList.remove('sel'); });
        picked = t;
        el.classList.add('sel');
        return;
      }

      // 一对
      if (picked.pairId === t.pairId) {
        resolvePair(picked, t);
      } else {
        wrongPair(picked, t);
      }
    }

    /* ══════════ 配对结果 ══════════ */

    function resolvePair(a, b) {
      lock = true;
      var word = pickedWords[a.pairId];
      a.gone = b.gone = true;

      [a, b].forEach(function (x) {
        x.el.classList.add('ok');
        x.el.classList.remove('sel');
      });

      // 上报：用英文那一侧的词。壳要的是【词名字符串】，不是词对象
      var en = a.side === 'en' ? a.text : b.text;
      ctx.onResult(en, true, 2);

      cleared++;
      if (elDone) elDone.textContent = cleared;

      // 塌缩：剩下的块往下挤
      timer = setTimeout(function () {
        [a, b].forEach(function (x) {
          if (x.el && x.el.parentNode) x.el.parentNode.removeChild(x.el);
        });
        collapse();
        picked = null;
        lock = false;

        if (cleared >= pickedWords.length) finish(true);
        else elHint.textContent = '还剩 ' + (pickedWords.length - cleared) + ' 组';
      }, 260);
    }

    function wrongPair(a, b) {
      lock = true;
      [a, b].forEach(function (x) { x.el.classList.add('bad'); });

      // 点错，扣一次机会
      lives--;
      paintLives();

      var en = a.side === 'en' ? a.text : (b.side === 'en' ? b.text : '');
      if (en) {
        if (en) ctx.onResult(en, false, 0);
      }

      timer = setTimeout(function () {
        [a, b].forEach(function (x) {
          if (x.el) { x.el.classList.remove('bad', 'sel'); }
        });
        picked = null;
        lock = false;
        if (lives <= 0) finish(false);
      }, 480);
    }

    /* ══════════ 塌缩：把剩下的块按网格重新排 ══════════ */

    function collapse() {
      place(tiles.filter(function (t) { return !t.gone; }), true);
    }

    /* ══════════ 收尾 ══════════ */

    function paintLives() {
      if (!elLives) return;
      var s = '';
      for (var i = 0; i < LIVES; i++) s += (i < lives ? '❤️' : '🤍');
      elLives.textContent = s;
    }

    function finish(win) {
      ctx.finish({
        right: cleared,
        wrong: LIVES - lives,
        total: pickedWords.length,
        win: win
      });
    }

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
    }

    /* ── 卸载 ── */
    return {
      destroy: function () {
        if (timer) clearTimeout(timer);
        if (board) board.removeEventListener('click', onTap);
      }
    };
  }
});

/* ══════════════════════════════════════════════════════════
   样式 · 跟壳里的类名风格一致
   这几条如果正式用，建议挪到 games/ui.js 统一管
   ══════════════════════════════════════════════════════════ */
(function () {
  if (document.getElementById('lgMatchupStyle')) return;
  var st = document.createElement('style');
  st.id = 'lgMatchupStyle';
  st.textContent = [
    '.lgMtWrap{padding:10px 10px 56px}',
    '.lgMtBar{display:flex;justify-content:space-between;align-items:center;',
    'font-size:14px;color:#8794a7;margin-bottom:8px}',
    '.lgMtBar b{color:#ffc857;font-size:17px}',
    '.lgMtLives{font-size:16px;letter-spacing:2px}',
    '.lgMtBoard{position:relative;width:100%}',
    '.lgMtTile{position:absolute;left:0;top:0;display:flex;align-items:center;min-height:62px;',
    'justify-content:center;text-align:center;padding:4px;border-radius:12px;',
    'cursor:pointer;user-select:none;box-sizing:border-box;',
    'transition:transform .18s,border-color .15s,background .15s}',
    '.lgMtEn{background:#1d242e;border:2px solid #2c3646;color:#eef3f9;',
    'font-size:15px;font-weight:700;word-break:break-word}',
    '.lgMtCn{background:#1a2330;border:2px solid #2c3646;color:#b9c5d6;',
    'font-size:14px}',
    '.lgMtTile.sel{border-color:#ffc857;background:#2a2418}',
    '.lgMtTile.ok{border-color:#3ddc97;background:#16261f;color:#3ddc97}',
    '.lgMtTile.bad{border-color:#ff5c6c;background:#2a1a1c;',
    'animation:lgMtShake .3s}',
    '@keyframes lgMtShake{0%,100%{margin-left:0}25%{margin-left:-5px}',
    '75%{margin-left:5px}}',
    '.lgMtHint{text-align:center;font-size:13px;color:#8794a7;margin-top:10px}'
  ].join('');
  document.head.appendChild(st);
})();
