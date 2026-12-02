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
    var JITTER = 14;        // 每个块额外抖动的像素（制造「散落感」）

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

    // board 进 DOM 之后才能量到真实宽度
    board.style.position = 'relative';
    layout();

    // 画块
    tiles.forEach(function (t) {
      var d = document.createElement('div');
      d.className = 'lgMtTile lgMt' + (t.side === 'en' ? 'En' : 'Cn');
      d.textContent = t.text;
      d.style.transform = 'translate(' + t.x + 'px,' + t.y + 'px)';
      d.style.width = t.w + 'px';
      d.style.height = t.h + 'px';
      d.setAttribute('data-id', t.id);
      d.setAttribute('data-pair', String(t.pairId));   // 调试用：同编号的两块才是一对
      t.el = d;
      board.appendChild(d);
    });

    board.style.height = (boardHeight() + 'px');

    paintLives();
    bindTap();

    /* ══════════ 布局 ══════════ */

    function boardHeight() {
      var rows = Math.ceil(tiles.length / COLS);
      return rows * 78 + 20;
    }

    function layout() {
      // 容器宽度拿不到时给个兜底（挂载瞬间可能还是 0）
      var W = (board && board.clientWidth) || (root.clientWidth) || 340;
      var gap = 8;
      // 左右各留 JITTER 的抖动余量，否则最右列会被抖出屏幕
      var usable = W - JITTER * 2;
      var cw = Math.floor((usable - gap * (COLS + 1)) / COLS);
      var ch = 62;

      tiles.forEach(function (t, i) {
        var col = i % COLS;
        var row = Math.floor(i / COLS);
        var jx = (Math.random() * 2 - 1) * JITTER;
        var jy = (Math.random() * 2 - 1) * (JITTER * 0.6);
        t.w = cw;
        t.h = ch;
        t.gx = JITTER + gap + col * (cw + gap);
        t.gy = 10 + row * (ch + 10);
        // 抖动后夹回容器内
        var x = t.gx + jx;
        var maxX = W - cw - 2;
        t.x = Math.round(Math.max(2, Math.min(maxX, x)));
        t.y = Math.round(t.gy + jy);
      });
    }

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

      // 上报：用英文那一侧的词
      var en = a.side === 'en' ? a.text : b.text;
      ctx.onResult(
        dict.find(function (w) { return w.name === en; }) || { name: en },
        true
      );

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
        var w = dict.find(function (x) { return x.name === en; });
        if (w) ctx.onResult(w, false);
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
      var alive = tiles.filter(function (t) { return !t.gone; });
      var W = board.clientWidth || 340;
      var gap = 8;
      var cw = Math.floor((W - JITTER * 2 - gap * (COLS + 1)) / COLS);
      alive.forEach(function (t, i) {
        var col = i % COLS;
        var row = Math.floor(i / COLS);
        t.el.style.transition = 'transform .28s cubic-bezier(.2,.9,.3,1)';
        t.el.style.transform = 'translate(' +
          (JITTER + gap + col * (cw + gap)) + 'px,' +
          (10 + row * 72) + 'px)';
      });
      board.style.height = (Math.ceil(alive.length / COLS) * 72 + 20) + 'px';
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
    '.lgMtTile{position:absolute;left:0;top:0;display:flex;align-items:center;',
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
