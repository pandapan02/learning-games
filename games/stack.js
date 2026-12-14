/* ══════════════════════════════════════════════════════════
   词了个词 · stack
   ──────────────────────────────────────────────────────────
   机制借自《羊了个羊》：牌 + 槽位 + 道具 + 槽位满即输。

   但没照抄它的「所有牌堆在一个页面」——
   一页堆四层，卡片为了挤下必然变小，单词就被压扁了，
   而这个游戏的主角是单词，不是堆叠。

   所以改成「逐层闯关」：
     一关一个页面，牌铺开不重叠
     清完这一关 → 进下一关，词量递增
     槽位压力保留（第 1 关 5 格，后面 7 格）

   关卡：3 → 4 → 5 → 6 组词（合计 18 组）
   ══════════════════════════════════════════════════════════ */
LG.register({
  id: 'stack',
  kind: 'game',
  name: '🃏 词了个词',
  icon: '🃏',
  goal: '一关一关往上走，把英文卡和中文卡配成对，槽位填满之前清完',
  desc: '每关铺一批词卡，点英文再点它的中文就能消；槽位满了这一关就重来',
  subjects: ['en'],

  mount: function (root, ctx) {
    /* 每关：几组词、几列、槽位几格 */
    var LEVELS = [
      /* sec = 0 表示不限时。第 1 关让人摸清规则，从第 2 关开始掐表。 */
      { pairs: 4,  cols: 4, slots: 4, sec: 0  },
      { pairs: 6,  cols: 4, slots: 3, sec: 60 },
      { pairs: 8,  cols: 5, slots: 3, sec: 75 },
      { pairs: 10, cols: 5, slots: 3, sec: 90 }
    ];
    var TOTAL_PAIRS = 28;

    var level = 0;              /* 当前第几关（0 基） */
    var cards = [];
    var slot = [];
    var over = false, busy = false;
    var solvedPairs = 0;
    var wrong = 0;
    var levelDone = 0;
    var allWords = [];
    var shuffleLeft = 3, undoLeft = 3;
    var tickId = null, tLeft = 0;      /* 本关剩余秒数，0 = 不限时 */

    /* 加个类，让整个游戏在容器里垂直居中 —— 试验台给的空间高，
       不加的话游戏全浮在顶部、下面空一大片 */
    root.classList.add('stRoot');

    root.innerHTML =
      '<div class="stTop">' +
        '<span id="stInfo"></span>' +
        '<button class="stBtn" id="stShuffle">洗牌 3</button>' +
        '<button class="stBtn" id="stUndo">撤回 3</button>' +
      '</div>' +
      '<div id="stLevel" class="stLevel"></div>' +
      '<div id="stBoard" class="stBoard"></div>' +
      '<div class="stSlotWrap"><div id="stSlot" class="stSlot"></div></div>' +
      '<div id="stMsg" class="stMsg"></div>';

    var elBoard = root.querySelector('#stBoard');
    var elSlot = root.querySelector('#stSlot');
    var elInfo = root.querySelector('#stInfo');
    var elMsg = root.querySelector('#stMsg');
    var elLevel = root.querySelector('#stLevel');
    var btnShuffle = root.querySelector('#stShuffle');
    var btnUndo = root.querySelector('#stUndo');

    /* ── 选词：一次取够整局（18 组），优先同一单元 ── */
    function pickWords() {
      var all = (ctx.dict || []).filter(function (w) {
        return w && /^[A-Za-z]{2,}$/.test(w.name || '') &&
               w.trans && w.trans[0] && String(w.trans[0]).trim();
      });
      if (!all.length) return [];
      var byUnit = {};
      all.forEach(function (w) {
        var u = (w.unit === null || w.unit === undefined) ? '_' : String(w.unit);
        (byUnit[u] = byUnit[u] || []).push(w);
      });
      var best = null;
      Object.keys(byUnit).forEach(function (u) {
        if (!best && byUnit[u].length >= TOTAL_PAIRS) best = byUnit[u];
      });
      var pool = (best || all).slice();
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      /* 词库不够就允许重复用词，不能让关卡空着 */
      var out = [];
      for (var k = 0; k < TOTAL_PAIRS; k++) out.push(pool[k % pool.length]);
      return out;
    }

    /* ── 建当前关的牌 ── */
    function buildLevel(li) {
      var cfg = LEVELS[li];
      cards = [];
      slot = [];
      var base = 0;
      for (var i = 0; i < li; i++) base += LEVELS[i].pairs;

      for (var p = 0; p < cfg.pairs; p++) {
        var w = allWords[base + p];
        if (!w) continue;
        var zh = String(w.trans[0]).split(/[,，;；、]/)[0].trim();
        cards.push({ pair: p, word: w, kind: 'en', text: w.name, state: 'card' });
        cards.push({ pair: p, word: w, kind: 'zh', text: zh, state: 'card' });
      }
      for (var i = cards.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = cards[i]; cards[i] = cards[j]; cards[j] = t;
      }
      cards.forEach(function (c, idx) { c.id = 'k' + li + '_' + idx; c.el = null; });
      levelDone = 0;
      startTick(cfg);
    }

    /* ── 画 ── */
    function paint() {
      var cfg = LEVELS[level];
      elBoard.style.gridTemplateColumns = 'repeat(' + cfg.cols + ', 1fr)';
      /* 行数现算 → 棋盘高度固定，最后一关 3 行也不会把槽位顶出视口 */
      var rows = Math.max(1, Math.ceil(cfg.pairs * 2 / cfg.cols));
      elBoard.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
      elBoard.innerHTML = '';
      cards.forEach(function (c) {
        c.el = null;
        if (c.state !== 'card') return;
        var el = document.createElement('div');
        el.className = 'stCard ' + c.kind + (c.text.length > 8 ? ' long' : '');
        el.dataset.id = c.id;
        el.innerHTML = '<span>' + c.text + '</span>';
        c.el = el;
        elBoard.appendChild(el);
      });
      paintSlot();
      paintInfo();
    }

    function paintInfo() {
      var cfg = LEVELS[level];
      var tShow = '';
      if (cfg.sec) {
        var mm = Math.floor(Math.max(0, tLeft) / 60);
        var ss = Math.max(0, tLeft) % 60;
        tShow = '<span class="stClock' + (tLeft <= 10 ? ' urgent' : '') + '">⏱ ' +
          mm + ':' + (ss < 10 ? '0' : '') + ss + '</span>';
      }
      elInfo.innerHTML =
        '第 <b>' + (level + 1) + '</b> / ' + LEVELS.length + ' 关' +
        '　本关 ' + levelDone + '/' + cfg.pairs + ' 组' +
        (wrong ? '　错 ' + wrong : '') + tShow;
      btnShuffle.textContent = '洗牌 ' + shuffleLeft;
      btnUndo.textContent = '撤回 ' + undoLeft;
      btnShuffle.disabled = shuffleLeft <= 0 || over || busy;
      btnUndo.disabled = undoLeft <= 0 || slot.length === 0 || over || busy;
      elLevel.innerHTML = LEVELS.map(function (L, i) {
        var cls = i < level ? 'done' : (i === level ? 'now' : '');
        return '<i class="' + cls + '"></i>';
      }).join('');
    }

    function paintSlot() {
      var cfg = LEVELS[level];
      elSlot.innerHTML = '';
      for (var i = 0; i < cfg.slots; i++) {
        var d = document.createElement('div');
        var c = slot[i];
        d.className = 'stSlotCell' + (c ? (' has ' + c.kind) : '');
        if (c) d.innerHTML = '<span>' + c.text + '</span>';
        elSlot.appendChild(d);
      }
      elSlot.classList.toggle('danger', slot.length >= cfg.slots - 1);
    }

    function stopTick() {
      if (tickId) { clearInterval(tickId); tickId = null; }
    }

    function startTick(cfg) {
      stopTick();
      tLeft = cfg.sec || 0;
      if (!tLeft) return;
      tickId = setInterval(function () {
        if (over || busy) return;
        tLeft--;
        paintInfo();
        if (tLeft <= 0) {
          stopTick();
          wrong++;
          slot.forEach(function (c) { try { ctx.onResult(c.word.name, false); } catch (e) {} });
          failLevel('时间到');
        }
      }, 1000);
    }

    var flashTimer = null;
    function flash(msg, ms) {
      elMsg.textContent = msg;
      elMsg.classList.add('on');
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(function () { elMsg.classList.remove('on'); }, ms || 1500);
    }

    /* ── 点牌 ── */
    function onCard(card) {
      if (over || busy) return;
      if (card.state !== 'card') return;
      var cfg = LEVELS[level];
      if (slot.length >= cfg.slots) return;

      card.state = 'slot';
      slot.push(card);
      if (card.el) { card.el.remove(); card.el = null; }
      paintSlot();
      paintInfo();

      /* 点英文卡读一遍；中文卡不读，读出来就把答案送出去了 */
      if (card.kind === 'en') {
        try { LG.speech.speak(card.word.name, { rate: 0.92 }); } catch (e) {}
      }

      var ia = -1, ib = -1;
      for (var i = 0; i < slot.length && ia < 0; i++) {
        for (var j = i + 1; j < slot.length; j++) {
          if (slot[i].pair === slot[j].pair && slot[i].kind !== slot[j].kind) {
            ia = i; ib = j; break;
          }
        }
      }

      if (ia >= 0) {
        var a = slot[ia], b = slot[ib];
        var hi = Math.max(ia, ib), lo = Math.min(ia, ib);
        slot.splice(hi, 1);
        slot.splice(lo, 1);
        a.state = 'gone'; b.state = 'gone';
        solvedPairs++;
        levelDone++;
        try { ctx.onResult(a.word.name, true); } catch (e) {}
        paintSlot();
        paintInfo();
        if (levelDone >= cfg.pairs) return nextLevel();
        return;
      }

      if (slot.length >= cfg.slots) {
        wrong++;
        slot.forEach(function (c) { try { ctx.onResult(c.word.name, false); } catch (e) {} });
        return failLevel();
      }
    }

    /* ── 过关 ── */
    function nextLevel() {
      busy = true;
      stopTick();
      var last = level >= LEVELS.length - 1;
      if (last) {
        flash('全部通关！共配了 ' + solvedPairs + ' 组', 2200);
        setTimeout(function () { finish(true); }, 1200);
        return;
      }
      flash('第 ' + (level + 1) + ' 关通过！', 1200);
      setTimeout(function () {
        level++;
        buildLevel(level);
        paint();
        busy = false;
      }, 1000);
    }

    /* ── 本关失败：不整局结束，重来这一关 ── */
    function failLevel(why) {
      busy = true;
      stopTick();
      flash((why || '槽位满了') + '，这一关重来', 1600);
      setTimeout(function () {
        buildLevel(level);
        paint();
        busy = false;
      }, 1500);
    }

    /* ── 道具 ── */
    btnShuffle.onclick = function () {
      if (over || busy || shuffleLeft <= 0) return;
      shuffleLeft--;
      var live = cards.filter(function (c) { return c.state === 'card'; });
      for (var i = live.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = live[i]; live[i] = live[j]; live[j] = t;
      }
      cards = live.concat(cards.filter(function (c) { return c.state !== 'card'; }));
      paint();
      flash('洗过了');
    };

    btnUndo.onclick = function () {
      if (over || busy || undoLeft <= 0 || !slot.length) return;
      undoLeft--;
      var c = slot.pop();
      c.state = 'card';
      paint();
      flash('收回一张：' + c.text);
    };

    function finish(win) {
      over = true;
      ctx.finish((win ? '通关：' : '结束：') + '配了 ' + solvedPairs + ' / ' + TOTAL_PAIRS +
                 ' 组，错 ' + wrong + ' 次');
    }

    elBoard.onclick = function (e) {
      var el = e.target.closest ? e.target.closest('.stCard') : null;
      if (!el) return;
      var id = el.dataset.id;
      var c = null;
      cards.forEach(function (x) { if (x.id === id) c = x; });
      if (c) onCard(c);
    };

    /* ── 样式 ── */
    var STYLE = document.createElement('style');
    STYLE.textContent =
      '.stRoot{display:flex;flex-direction:column;justify-content:center;' +
        'min-height:100%;position:relative}' +
      '.stTop{display:flex;align-items:center;gap:1vmin;padding:0 1vmin .8vmin}' +
      '.stTop #stInfo{flex:1;font-size:2.7vmin;color:#cfd8e6;font-weight:700}' +
      '.stTop #stInfo b{color:#ffd166;font-size:3.3vmin}' +
      '.stBtn{background:#22303f;border:1.4px solid #3a4a5e;border-radius:1.2vmin;' +
        'color:#cfd8e6;font-size:2.2vmin;font-weight:800;padding:.8vmin 1.3vmin;' +
        'cursor:pointer;font-family:inherit}' +
      '.stBtn:disabled{opacity:.32;cursor:not-allowed}' +
      /* 棋盘：CSS 网格，牌铺开不叠，单词才看得清 */
      '.stBoard{display:grid;gap:1vmin;width:min(88vw,74vmin);height:min(38vh,44vmin);margin:0 auto}' +
      '.stCard{position:relative;width:100%;height:100%;border-radius:1.5vmin;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:900;line-height:1.15;cursor:pointer;transition:transform .08s;padding:.6vmin;box-sizing:border-box;overflow:hidden;box-shadow:0 1vmin 2vmin rgba(0,0,0,.35)}' +
      '.stCard span{display:block;width:100%;padding:0 .4vmin;word-break:break-word}' +
      '.stCard.en{background:#1e4a6e;border:2px solid #5bb8ff;color:#dff0ff}' +
      '.stCard.zh{background:#4a3a1e;border:2px solid #e8b34a;color:#ffeec8}' +
      '.stCard.en span{font-size:3.1vmin;letter-spacing:.01em;white-space:nowrap}' +
      '.stCard.zh span{font-size:3.2vmin}' +
      '.stCard.long.en span{font-size:2.2vmin}' +
      '.stCard.long.zh span{font-size:2.5vmin}' +
      '.stCard:active{transform:scale(.95)}' +
      '.stSlotWrap{margin-top:.9vmin;display:flex;justify-content:center}' +
      '.stSlot{display:flex;gap:.7vmin;padding:.9vmin;border-radius:1.6vmin;' +
        'background:#161d26;border:1.4px solid #2a3646;transition:border-color .15s}' +
      '.stSlot.danger{border-color:#ff5c6c;box-shadow:0 0 2vmin rgba(255,92,108,.35)}' +
      '.stSlotCell{width:min(8vmin,6.2vw);height:min(8.6vmin,6.6vw);border-radius:1.1vmin;border:1.2px dashed #2f3d4e;display:flex;align-items:center;justify-content:center;text-align:center;font-size:1.9vmin;font-weight:800;box-sizing:border-box;padding:.3vmin;overflow:hidden;line-height:1.1}' +
      '.stSlotCell.has{border-style:solid}' +
      '.stSlotCell.en{background:#1e4a6e;border-color:#5bb8ff;color:#dff0ff}' +
      '.stSlotCell.zh{background:#4a3a1e;border-color:#e8b34a;color:#ffeec8}' +
      '.stClock{margin-left:1.4vmin;font-size:2.7vmin;color:#8ed8ff;font-weight:900}' +
      '.stClock.urgent{color:#ff5c6c}' +
      '.stLevel{display:flex;gap:.9vmin;justify-content:center;align-items:center;margin:0 0 .7vmin}' +
      '.stLevel i{width:3.2vmin;height:.8vmin;border-radius:.5vmin;background:#2a3646}' +
      '.stLevel i.done{background:#3ddc97}' +
      '.stLevel i.now{background:#ffd166;box-shadow:0 0 1.4vmin rgba(255,209,102,.7)}' +
      '.stMsg{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%) scale(.94);' +
        'background:#1d242e;border:1.6px solid #3a4a5e;border-radius:1.6vmin;' +
        'padding:2vmin 3vmin;font-size:3vmin;font-weight:900;color:#ffd166;' +
        'opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:99;' +
        'text-align:center;max-width:82%}' +
      '.stMsg.on{opacity:1;transform:translate(-50%,-50%) scale(1)}';
    document.head.appendChild(STYLE);

    /* ── 起手 ── */
    allWords = pickWords();
    if (!allWords.length) {
      elBoard.innerHTML = '<div style="color:#ffb74d;font-size:3vmin;padding:3vmin">' +
        '这个词库没有可用的词，换一个词库再玩</div>';
      return { destroy: function () { try { STYLE.remove(); } catch (e) {} } };
    }

    buildLevel(0);
    paint();

    return {
      destroy: function () {
        over = true;
        stopTick();
        if (flashTimer) clearTimeout(flashTimer);
        try { STYLE.remove(); } catch (e) {}
        try { LG.speech.cancel(); } catch (e) {}
        try { root.classList.remove('stRoot'); } catch (e) {}
      }
    };
  }
});
