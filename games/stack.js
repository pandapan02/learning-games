/* ══════════════════════════════════════════════════════════
   词了个词 · stack
   ──────────────────────────────────────────────────────────
   机制借自《羊了个羊》：多层牌堆 + 7 个槽位 + 道具 + 槽位满即输。

   和它不一样的两处：
     ① 消的是「配对」不是「三张同图案」
        英文卡（apple）+ 它的中文卡（苹果）配对才消。
        三张同样的 apple 只练认形；配对练的是「词形 ↔ 词义」这个转换。
     ② 牌堆保证可解
        每次消完检查「还在场上的牌里有没有能配对的」，
        没有就自动洗牌。羊了个羊是故意让你过不了，学习游戏不能这么干。

   数据：
     cards[]  每张牌 { id, word, kind:'en'|'zh', text, layer, col, row, state }
     state    'stack' 在牌堆里 / 'slot' 在槽位里 / 'gone' 已消

   遮挡判定用真实 DOM 矩形（getBoundingClientRect），不用算模型 ——
   层偏移、卡片大小改了都不用重算。
   ══════════════════════════════════════════════════════════ */
LG.register({
  id: 'stack',
  kind: 'game',
  name: '🃏 词了个词',
  icon: '🃏',
  goal: '在 7 个槽位填满之前，把牌堆里的英文卡和中文卡配成对消完',
  desc: '多层牌堆，上层盖住下层；点牌进槽位，配对就消；槽位满 7 个就输了',
  subjects: ['en'],

  mount: function (root, ctx) {
    var PAIRS = 8;              /* 每局 8 组词 = 16 张牌 */
    var SLOTS = 7;              /* 槽位 7 格 */
    var COLS = 6, ROWS = 3;      /* 3 行而不是 4 行：棋盘压扁才塞得进视口 */

    /* 每层的占位（col,row）。层越高越往中间收，看起来才像堆叠。 */
    /* 占位故意让上下层压在同一格附近 —— 平铺就没难度了，得像羊了个羊那样一层层揭。
       偏移只有 0.14 格，肉眼能看出「下面还压着」但不会完全看不见。 */
    var LAYER_SLOTS = [
      [[0, 0], [1, 0], [3, 0], [5, 0], [1, 1], [2, 1], [4, 1], [2, 2]],
      [[1, 0], [4, 0], [2, 1], [1, 1], [3, 1]],
      [[2, 0], [3, 1], [1, 1]]
    ];

    var cards = [];             /* 全部牌 */
    var slot = [];              /* 槽位里的牌（按放入顺序） */
    var history = [];           /* 撤回用 */
    var over = false, busy = false;
    var matched = 0, wrong = 0, left = 0;
    var words = [];

    /* ── 选词：优先当前单元 ── */
    function pickWords() {
      var all = (ctx.dict || []).filter(function (w) {
        return w && /^[A-Za-z]{2,}$/.test(w.name || '') &&
               w.trans && w.trans[0] && String(w.trans[0]).trim();
      });
      if (all.length < PAIRS) return all.slice();
      /* 同一单元优先：牌堆里词太杂，配对靠猜不靠记 */
      var byUnit = {};
      all.forEach(function (w) {
        var u = (w.unit === null || w.unit === undefined) ? '_' : String(w.unit);
        (byUnit[u] = byUnit[u] || []).push(w);
      });
      var best = null;
      Object.keys(byUnit).forEach(function (u) {
        if (!best && byUnit[u].length >= PAIRS) best = byUnit[u];
      });
      var pool = (best || all).slice();
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      return pool.slice(0, PAIRS);
    }

    /* ── 建牌堆 ── */
    function buildDeck() {
      cards = [];
      var dealt = [];
      words.forEach(function (w, i) {
        var zh = String(w.trans[0]).split(/[,，;；、]/)[0].trim();
        dealt.push({ word: w, kind: 'en', text: w.name, pair: i });
        dealt.push({ word: w, kind: 'zh', text: zh, pair: i });
      });
      /* 打乱后按层铺 */
      for (var i = dealt.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = dealt[i]; dealt[i] = dealt[j]; dealt[j] = t;
      }
      var k = 0;
      for (var L = 0; L < LAYER_SLOTS.length; L++) {
        LAYER_SLOTS[L].forEach(function (pos) {
          if (k >= dealt.length) return;
          var d = dealt[k++];
          cards.push({
            id: 'c' + k,
            word: d.word, kind: d.kind, text: d.text, pair: d.pair,
            layer: L, col: pos[0], row: pos[1],
            state: 'stack', el: null
          });
        });
      }
      left = cards.length;
    }

    /* ── 页面骨架 ── */
    root.innerHTML =
      '<div class="stTop">' +
        '<span id="stInfo"></span>' +
        '<button class="stBtn" id="stShuffle">洗牌 3</button>' +
        '<button class="stBtn" id="stUndo">撤回 3</button>' +
      '</div>' +
      '<div id="stBoard" class="stBoard"></div>' +
      '<div class="stSlotWrap"><div id="stSlot" class="stSlot"></div></div>' +
      '<div id="stMsg" class="stMsg"></div>';

    var elBoard = root.querySelector('#stBoard');
    var elSlot = root.querySelector('#stSlot');
    var elInfo = root.querySelector('#stInfo');
    var elMsg = root.querySelector('#stMsg');
    var btnShuffle = root.querySelector('#stShuffle');
    var btnUndo = root.querySelector('#stUndo');

    var shuffleLeft = 3, undoLeft = 3;

    /* ── 画牌堆 ── */
    var cellW = 100 / COLS;          /* % of board width */
    var cardW = cellW * 0.92;
    var cellH = 100 / ROWS;          /* % of board height */

    function layout() {
      elBoard.innerHTML = '';
      cards.forEach(function (c) {
        if (c.state !== 'stack') return;
        var el = document.createElement('div');
        el.className = 'stCard ' + (c.kind === 'en' ? 'en' : 'zh');
        el.dataset.id = c.id;
        /* 层偏移：越高越往右下错开一点，才看得出叠着 */
        var ox = c.layer * 0.14, oy = c.layer * 0.14;
        el.style.left = ((c.col + ox) * cellW) + '%';
        el.style.top = ((c.row + oy) * cellH) + '%';
        el.style.width = cardW + '%';
        el.style.zIndex = 10 + c.layer;
        if (c.text.length > 8) el.classList.add('long');
        el.innerHTML = '<span>' + c.text + '</span>';
        if (c.kind === 'zh') el.style.paddingTop = '0.6vmin';
        c.el = el;
        elBoard.appendChild(el);
      });
      refreshCovers();
    }

    /* ── 遮挡：用真实矩形，重叠超过 22% 就算被盖住 ── */
    function rectOf(el) {
      var r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    }

    function overlapRatio(a, b) {
      var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      var oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox <= 0 || oy <= 0) return 0;
      return (ox * oy) / (a.w * a.h);
    }

    function refreshCovers() {
      var live = cards.filter(function (c) { return c.state === 'stack' && c.el; });
      var rects = live.map(function (c) { return { c: c, r: rectOf(c.el) }; });
      rects.forEach(function (me) {
        var covered = false;
        rects.forEach(function (other) {
          if (other.c === me.c) return;
          if (other.c.layer <= me.c.layer) return;
          if (overlapRatio(other.r, me.r) > 0.22) covered = true;
        });
        me.c.covered = covered;
        me.c.el.classList.toggle('lock', covered);
      });
    }

    /* ── 顶部状态 ── */
    function paintInfo() {
      elInfo.innerHTML =
        '<b>' + matched + '</b> / ' + PAIRS + ' 组' +
        (wrong ? '　错 ' + wrong : '');
      btnShuffle.textContent = '洗牌 ' + shuffleLeft;
      btnUndo.textContent = '撤回 ' + undoLeft;
      btnShuffle.disabled = shuffleLeft <= 0 || over;
      btnUndo.disabled = undoLeft <= 0 || slot.length === 0 || over;
    }

    /* ── 槽位 ── */
    function paintSlot() {
      elSlot.innerHTML = '';
      for (var i = 0; i < SLOTS; i++) {
        var d = document.createElement('div');
        var c = slot[i];
        d.className = 'stSlotCell' + (c ? (' has ' + (c.kind === 'en' ? 'en' : 'zh')) : '');
        if (c) d.innerHTML = '<span>' + c.text + '</span>';
        elSlot.appendChild(d);
      }
      elSlot.classList.toggle('danger', slot.length >= SLOTS - 1);
    }

    /* ── 场上还有没有能配对的（可解性检查）── */
    function hasVisiblePair() {
      var live = cards.filter(function (c) { return c.state === 'stack' && !c.covered; });
      var byPair = {};
      live.forEach(function (c) {
        (byPair[c.pair] = byPair[c.pair] || []).push(c);
      });
      var ok = false;
      Object.keys(byPair).forEach(function (p) {
        var g = byPair[p];
        var hasEn = g.some(function (x) { return x.kind === 'en'; });
        var hasZh = g.some(function (x) { return x.kind === 'zh'; });
        if (hasEn && hasZh) ok = true;
      });
      return ok;
    }

    /* 槽位里已有的也能和场上配对，也算可解 */
    function hasAnyPairEver() {
      if (hasVisiblePair()) return true;
      var live = cards.filter(function (c) { return c.state === 'stack' && !c.covered; });
      var slotPairs = {};
      slot.forEach(function (c) { slotPairs[c.pair] = true; });
      return live.some(function (c) { return slotPairs[c.pair]; });
    }

    function autoReshuffle() {
      /* 只把还在场上的牌重排一遍，不影响已消和槽位 */
      var live = cards.filter(function (c) { return c.state === 'stack'; });
      var slots = [];
      LAYER_SLOTS.forEach(function (L, li) {
        L.forEach(function (p) { slots.push([li, p[0], p[1]]); });
      });
      for (var i = slots.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = slots[i]; slots[i] = slots[j]; slots[j] = t;
      }
      for (var i = live.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = live[i]; live[i] = live[j]; live[j] = t;
      }
      live.forEach(function (c, idx) {
        var s = slots[idx];
        c.layer = s[0]; c.col = s[1]; c.row = s[2];
      });
      layout();
      flash('牌堆里配不上了，自动洗了一次');
    }

    var flashTimer = null;
    function flash(msg) {
      elMsg.textContent = msg;
      elMsg.classList.add('on');
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(function () { elMsg.classList.remove('on'); }, 1600);
    }

    /* ── 点牌 ── */
    function onCardClick(card) {
      if (over || busy) return;
      if (card.state !== 'stack' || card.covered) return;
      if (slot.length >= SLOTS) return;

      card.state = 'slot';
      slot.push(card);
      history.push(card);
      if (card.el) { card.el.remove(); card.el = null; }
      paintSlot();
      paintInfo();

      /* 发音：点英文卡时读一遍，点中文卡不读（读出来就把答案送出去了） */
      if (card.kind === 'en') {
        try { LG.speech.speak(card.word.name, { rate: 0.92 }); } catch (e) {}
      }

      checkPair();
    }

    function checkPair() {
      /* 从槽位里找第一对同 pair 的（一英一中）*/
      var idxEn = -1, idxZh = -1;
      for (var i = 0; i < slot.length; i++) {
        for (var j = i + 1; j < slot.length; j++) {
          if (slot[i].pair === slot[j].pair &&
              slot[i].kind !== slot[j].kind) {
            idxEn = i; idxZh = j; break;
          }
        }
        if (idxEn >= 0) break;
      }

      if (idxEn >= 0) {
        var a = slot[idxEn], b = slot[idxZh];
        var hi = Math.max(idxEn, idxZh), lo = Math.min(idxEn, idxZh);
        slot.splice(hi, 1);
        slot.splice(lo, 1);
        a.state = 'gone'; b.state = 'gone';
        matched++;
        left -= 2;
        history = [];                    /* 消掉之后不能撤回那两张 */
        try { ctx.onResult(a.word.name, true); } catch (e) {}
        paintSlot();
        paintInfo();
        refreshCovers();

        if (matched >= PAIRS) return finish(true);
        /* 消完检查可解性 */
        setTimeout(function () {
          if (!over && !hasAnyPairEver()) autoReshuffle();
        }, 60);
        return;
      }

      /* 槽位满还没配上 → 输 */
      if (slot.length >= SLOTS) {
        wrong++;
        var bad = slot.slice();
        bad.forEach(function (c) { try { ctx.onResult(c.word.name, false); } catch (e) {} });
        return finish(false);
      }
    }

    /* ── 道具 ── */
    btnShuffle.onclick = function () {
      if (over || shuffleLeft <= 0) return;
      shuffleLeft--;
      autoReshuffle();
      paintInfo();
    };

    btnUndo.onclick = function () {
      if (over || undoLeft <= 0 || !slot.length) return;
      undoLeft--;
      var c = slot.pop();
      c.state = 'stack';
      history.pop();
      /* 放回原位（位置没变，只重建 DOM）*/
      layout();
      paintSlot();
      paintInfo();
      flash('收回一张：' + c.text);
    };

    /* ── 结束 ── */
    function finish(win) {
      over = true;
      var rate = matched ? Math.round(matched / PAIRS * 100) : 0;
      elMsg.textContent = win
        ? '配完 ' + PAIRS + ' 组，通关！'
        : '槽位满了，还差 ' + (PAIRS - matched) + ' 组';
      elMsg.classList.add('on');
      ctx.finish((win ? '通关：' : '结束：') + '配了 ' + matched + ' / ' + PAIRS +
                 ' 组，错 ' + wrong + ' 次');
    }

    /* ── 事件委托 ── */
    elBoard.onclick = function (e) {
      var el = e.target.closest ? e.target.closest('.stCard') : null;
      if (!el) return;
      var id = el.dataset.id;
      var c = null;
      cards.forEach(function (x) { if (x.id === id) c = x; });
      if (c) onCardClick(c);
    };

    /* ── 样式 ── */
    var STYLE = document.createElement('style');
    STYLE.textContent =
      '.stTop{display:flex;align-items:center;gap:1.2vmin;padding:0 1vmin 1.2vmin}' +
      '.stTop #stInfo{flex:1;font-size:2.9vmin;color:#cfd8e6;font-weight:700}' +
      '.stTop #stInfo b{color:#ffd166;font-size:3.6vmin}' +
      '.stBtn{background:#22303f;border:1.4px solid #3a4a5e;border-radius:1.2vmin;' +
        'color:#cfd8e6;font-size:2.4vmin;font-weight:800;padding:.9vmin 1.6vmin;' +
        'cursor:pointer;font-family:inherit}' +
      '.stBtn:disabled{opacity:.35;cursor:not-allowed}' +
      /* 牌堆：用 padding-bottom 定比例，卡片按 % 定位，换屏也齐 */
      '.stBoard{position:relative;width:min(90vw,80vmin);aspect-ratio:1 / 0.35;margin:0 auto;flex:0 0 auto}' +
      '.stCard{position:absolute;aspect-ratio:1.32;border-radius:1.4vmin;' +
        'display:flex;align-items:center;justify-content:center;text-align:center;' +
        'font-weight:900;line-height:1.15;cursor:pointer;transition:transform .08s;' +
        'padding:.4vmin;box-sizing:border-box;overflow:hidden;' +
        'box-shadow:0 1vmin 2vmin rgba(0,0,0,.35)}' +
      '.stCard span{display:block;width:100%;padding:0 .6vmin;font-size:2.1vmin;word-break:break-word;line-height:1.15}' +
      '.stCard.en{background:#1e4a6e;border:2px solid #5bb8ff;color:#dff0ff}' +
      '.stCard.zh{background:#4a3a1e;border:2px solid #e8b34a;color:#ffeec8}' +
      '.stCard.en span{font-size:2.4vmin;letter-spacing:.01em;white-space:nowrap}.stCard.long span{font-size:1.65vmin}.stCard.long.en span{font-size:1.75vmin}' +
      '.stCard:active:not(.lock){transform:scale(.94)}' +
      /* 被盖住的：压暗 + 不能点 */
      '.stCard.lock{filter:brightness(.58) saturate(.55);cursor:not-allowed}' +
      '.stSlotWrap{margin-top:1.4vmin;display:flex;justify-content:center}' +
      '.stSlot{display:flex;gap:.7vmin;padding:.9vmin;border-radius:1.6vmin;' +
        'background:#161d26;border:1.4px solid #2a3646;transition:border-color .15s}' +
      '.stSlot.danger{border-color:#ff5c6c;box-shadow:0 0 2vmin rgba(255,92,108,.35)}' +
      '.stSlotCell{width:min(7.4vmin,6vw);height:min(8.2vmin,6.6vw);border-radius:1.1vmin;border:1.2px dashed #2f3d4e;display:flex;align-items:center;justify-content:center;text-align:center;font-size:1.8vmin;font-weight:800;box-sizing:border-box;padding:.3vmin;overflow:hidden;line-height:1.1}' +
      '.stSlotCell.has{border-style:solid}' +
      '.stSlotCell.en{background:#1e4a6e;border-color:#5bb8ff;color:#dff0ff}' +
      '.stSlotCell.zh{background:#4a3a1e;border-color:#e8b34a;color:#ffeec8}' +
      '.stMsg{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%) scale(.94);' +
        'background:#1d242e;border:1.6px solid #3a4a5e;border-radius:1.6vmin;' +
        'padding:2vmin 3vmin;font-size:3.2vmin;font-weight:900;color:#ffd166;' +
        'opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:99;' +
        'text-align:center;max-width:80%}' +
      '.stMsg.on{opacity:1;transform:translate(-50%,-50%) scale(1)}';
    document.head.appendChild(STYLE);

    /* ── 起手 ── */
    words = pickWords();
    if (words.length < PAIRS) {
      elBoard.innerHTML = '<div style="color:#ffb74d;font-size:3vmin;padding:3vmin">' +
        '这个词库不够 8 组词，换个词库再玩</div>';
      return { destroy: function () { try { STYLE.remove(); } catch (e) {} } };
    }

    var tries = 0;
    do {
      buildDeck();
      layout();
      tries++;
    } while (!hasVisiblePair() && tries < 30);

    paintSlot();
    paintInfo();

    return {
      destroy: function () {
        over = true;
        if (flashTimer) clearTimeout(flashTimer);
        try { STYLE.remove(); } catch (e) {}
        try { LG.speech.cancel(); } catch (e) {}
      }
    };
  }
});
