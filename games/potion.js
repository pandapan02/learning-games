/* ══════════ 消除实验室：三消 + 拼词大招 ══════════

   按 Panda 定的机制重写（2026-12-14）：

     ① 顺序不是门槛 —— 不按顺序消照样能消、照样扣血
     ② 只有「按顺序消到目标字母」才算拼词进度
     ③ 词拼完 → 攒一个道具
     ④ 道具放大招扣 3 血；随便消扣 1 血
     ⑤ 后面关卡血量加大、道具变多

   为什么这么设计：
     旧版消到词头会弹窗答题，把消除节奏打断。
     新版把目标词挂在道具旁边常驻显示，「拼词」变成一直看得见的目标，
     不需要任何弹窗。玩家一直在消，只是消得聪明的时候有额外回报。

   交互：点一个字母块，它和上下左右连成一片的同字母 ≥3 个就整片消掉。
   比交换式快，孩子不用学「怎么换」。 */

LG.register({
  id: 'potion',
  kind: 'game',
  name: '🧪 消除实验室',
  icon: '🧪',
  goal: '消字母打掉 BOSS 的血；按顺序凑出目标词的字母，攒道具放大招',
  desc: '点字母块，连成 3 个以上同字母就一起消。消到目标词当前要的字母才算拼词进度；拼完一个词攒一个道具，道具扣 3 血',
  subjects: ['en'],

  mount: function (root, ctx) {
    var N = 7;                 /* 棋盘 7×7 */
    var DMG_NORMAL = 1;        /* 普通消扣多少血 */
    var DMG_ITEM = 3;          /* 道具扣多少血 */
    var HEARTS = 5;            /* 点不满 3 个算手滑，扣一条命 */

    /* 每关：BOSS 血量、几个目标词、限时。
       血量按「拼完所有词（每个词换 1 个道具）+ 剩下的普通消」刚好打平设计。 */
    var LEVELS = [
      { hp: 15, words: 3, sec: 100 },
      { hp: 24, words: 4, sec: 105 },
      { hp: 34, words: 5, sec: 110 }
    ];

    var level = 0;
    var board = [];            /* board[r][c] = 字母 */
    var bossHp = 0, maxHp = 0;
    var hearts = HEARTS;
    var tLeft = 0, tickId = null;
    var words = [];            /* 本关的目标词 */
    var wi = 0;                /* 当前第几个词 */
    var prog = 0;              /* 当前词点亮到第几位 */
    var items = 0;             /* 道具（大招）个数 */
    var over = false, busy = false;
    var score = 0, cleared = 0, spellOk = 0, miss = 0;

    /* ── 选目标词：优先 3-7 个字母的单个词 ── */
    function pickWords(n) {
      var all = (ctx.dict || []).filter(function (w) {
        return w && /^[A-Za-z]{3,7}$/.test(w.name || '');
      });
      if (all.length < n) {
        all = (ctx.dict || []).filter(function (w) {
          return w && /^[A-Za-z]{2,}$/.test(w.name || '');
        });
      }
      if (!all.length) return [];
      for (var i = all.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = all[i]; all[i] = all[j]; all[j] = t;
      }
      var out = [];
      for (var k = 0; k < n; k++) out.push(all[k % all.length]);
      return out;
    }

    /* ── 棋盘字母池：目标词里的字母 + 2 个干扰字母 ── */
    var FILLERS = 'bcdfghjkmnqrstvwxyz'.split('');
    function currentLetters() {
      var w = words[wi];
      if (!w) return FILLERS.slice(0, 4);
      var set = {};
      String(w.name).toLowerCase().split('').forEach(function (ch) { set[ch] = 1; });
      var arr = Object.keys(set);
      var guards = FILLERS.filter(function (c) { return !set[c]; });
      for (var i = guards.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = guards[i]; guards[i] = guards[j]; guards[j] = t;
      }
      return arr.concat(guards.slice(0, 2));
    }

    function randLetter() {
      var pool = currentLetters();
      return pool[Math.random() * pool.length | 0].toUpperCase();
    }

    function needLetter() {
      var w = words[wi];
      if (!w) return null;
      return String(w.name).toLowerCase().charAt(prog) || null;
    }

    /* ── 造棋盘 ── */
    function makeBoard() {
      board = [];
      for (var r = 0; r < N; r++) {
        board.push([]);
        for (var c = 0; c < N; c++) board[r].push(randLetter());
      }
      /* 目标字母至少放 5 个，不然拼不动 */
      var need = needLetter();
      if (need) {
        for (var k = 0; k < 5; k++) {
          var rr = Math.random() * N | 0, cc = Math.random() * N | 0;
          board[rr][cc] = need.toUpperCase();
        }
      }
      var tries = 0;
      while (!hasMove() && tries++ < 20) {
        for (var r2 = 0; r2 < N; r2++) {
          for (var c2 = 0; c2 < N; c2++) board[r2][c2] = randLetter();
        }
      }
      ensureNeedTriple();
    }

    /* ── 连通块：同字母上下左右连成一片 ── */
    function groupAt(r, c) {
      var ch = board[r][c];
      if (!ch) return [];
      var seen = {}, out = [], stack = [[r, c]];
      seen[r + ',' + c] = 1;
      while (stack.length) {
        var p = stack.pop();
        out.push(p);
        var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var i = 0; i < 4; i++) {
          var nr = p[0] + dirs[i][0], nc = p[1] + dirs[i][1];
          if (nr < 0 || nc < 0 || nr >= N || nc >= N) continue;
          if (seen[nr + ',' + nc]) continue;
          if (board[nr][nc] !== ch) continue;
          seen[nr + ',' + nc] = 1;
          stack.push([nr, nc]);
        }
      }
      return out;
    }

    function hasMove() {
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          if (board[r][c] && groupAt(r, c).length >= 3) return true;
        }
      }
      return false;
    }

    /* 盘上是否已经有一组「≥3 连」的目标字母。
       点消要的是相邻同字母，目标字母散着放没用 —— 必须连成一片才拼得动。 */
    function hasNeedTriple() {
      var need = needLetter();
      if (!need) return true;
      var up = need.toUpperCase();
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          if (board[r][c] === up && groupAt(r, c).length >= 3) return true;
        }
      }
      return false;
    }

    /* 没有就强行造一个横三。这是保证「这一关一定能推进」的兜底。 */
    function ensureNeedTriple() {
      var need = needLetter();
      if (!need) return;
      if (hasNeedTriple()) return;
      var up = need.toUpperCase();
      var r = Math.random() * N | 0;
      var c = Math.random() * (N - 2) | 0;
      board[r][c] = up;
      board[r][c + 1] = up;
      board[r][c + 2] = up;
    }

    /* ── 页面骨架 ── */
    root.classList.add('poRoot');
    root.innerHTML =
      '<div class="poTop">' +
        '<div class="poBoss"><i id="poFill"></i><span id="poHp"></span></div>' +
        '<div class="poMeta"><span id="poHearts"></span><span id="poTime"></span><span id="poLv"></span></div>' +
      '</div>' +
      '<div class="poWord">' +
        '<div class="pwTarget" id="poTarget"></div>' +
        '<button class="pwItem" id="poItem">大招 0</button>' +
      '</div>' +
      '<div id="poBoard" class="poBoard"></div>' +
      '<div id="poMsg" class="poMsg"></div>';

    var elBoard = root.querySelector('#poBoard');
    var elFill = root.querySelector('#poFill');
    var elHp = root.querySelector('#poHp');
    var elHearts = root.querySelector('#poHearts');
    var elTime = root.querySelector('#poTime');
    var elLv = root.querySelector('#poLv');
    var elTarget = root.querySelector('#poTarget');
    var elItem = root.querySelector('#poItem');
    var elMsg = root.querySelector('#poMsg');

    /* ── 画 ── */
    function paintBoard() {
      var need = needLetter() ? needLetter().toUpperCase() : '';
      elBoard.innerHTML = '';
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var d = document.createElement('div');
          var ch = board[r][c] || '';
          d.className = 'poTile' + (ch && ch === need ? ' want' : '') + (ch ? '' : ' empty');
          d.textContent = ch;
          d.onclick = (function (rr, cc) { return function () { tap(rr, cc); }; })(r, c);
          elBoard.appendChild(d);
        }
      }
    }

    function paintHud() {
      elFill.style.width = Math.max(0, bossHp / maxHp * 100) + '%';
      elHp.textContent = Math.max(0, bossHp) + ' / ' + maxHp;
      elHearts.textContent = '得分 ' + score;
      elTime.textContent = '⏱ ' + tLeft + 's';
      elTime.className = tLeft <= 15 ? 'urgent' : '';
      elLv.textContent = '第 ' + (level + 1) + '/' + LEVELS.length + ' 关';
      paintTarget();
    }

    /* 目标词常驻在道具旁边：已点亮变绿，当前要的高亮 */
    function paintTarget() {
      var w = words[wi];
      if (!w) { elTarget.innerHTML = '<b>词都拼完了</b>'; return; }
      var name = String(w.name);
      var zh = w.trans && w.trans[0] ? String(w.trans[0]).split(/[,，;；、]/)[0].trim() : '';
      var cells = '';
      for (var i = 0; i < name.length; i++) {
        var cls = i < prog ? 'done' : (i === prog ? 'now' : '');
        cells += '<i class="' + cls + '">' + name.charAt(i) + '</i>';
      }
      elTarget.innerHTML =
        '<span class="pwZh">' + zh + '</span>' +
        '<span class="pwEn">' + name + '</span>' +
        '<span class="pwCells">' + cells + '</span>' +
        '<span class="pwCnt">' + (wi + 1) + '/' + words.length + '</span>';
      elItem.textContent = '大招 ' + items;
      elItem.disabled = items <= 0 || over || busy;
      elItem.classList.toggle('ready', items > 0);
    }

    var flashTimer = null;
    function flash(msg, ms) {
      elMsg.textContent = msg;
      elMsg.classList.add('on');
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(function () { elMsg.classList.remove('on'); }, ms || 1200);
    }

    /* ── 点一个字母块 ── */
    function tap(r, c) {
      if (over || busy) return;
      if (!board[r][c]) return;
      var g = groupAt(r, c);
      if (g.length < 3) {
        /* 不扣命。这个模式下不在三连里的块占六成多，扣命等于玩不了。
           失败压力交给倒计时。 */
        miss++;
        flash('要连成 3 个以上才能消');
        return;
      }
      clearGroup(g);
    }

    function clearGroup(g) {
      busy = true;
      var ch = board[g[0][0]][g[0][1]];
      var lower = ch.toLowerCase();
      var cnt = g.length;

      bossHp -= DMG_NORMAL;
      score += cnt;
      cleared += cnt;

      /* 拼词进度：这一组的字母正好是目标词当前要的，才点亮。
         连续相同的位一起点（apple 里的 p、p 一次点两位）。 */
      var w = words[wi];
      var gained = 0;
      if (w && lower === needLetter()) {
        var name = String(w.name).toLowerCase();
        var can = 0;
        for (var i = prog; i < name.length && name.charAt(i) === lower && can < cnt; i++) can++;
        if (can > 0) { prog += can; gained = can; spellOk++; }
      }

      g.forEach(function (p) { board[p[0]][p[1]] = ''; });
      dropAndFill();

      var gotItem = false;
      if (w && prog >= String(w.name).length) {
        try { ctx.onResult(w.name, true); } catch (e) {}
        if (wi < words.length - 1) {
          wi++;
          prog = 0;
          items++;
          gotItem = true;
        } else {
          paintBoard(); paintHud();
          busy = false;
          return finish(true);
        }
      }

      paintBoard();
      paintHud();

      if (gotItem) flash('拼出 ' + (gotItem && w ? w.name : '') + '！攒到一个大招');
      else if (gained) flash('+' + gained + ' 个字母');
      else flash('扣 ' + DMG_NORMAL + ' 血');

      if (bossHp <= 0) { busy = false; return finish(true); }

      var tries = 0;
      while (!hasMove() && tries++ < 20) {
        for (var r2 = 0; r2 < N; r2++) {
          for (var c2 = 0; c2 < N; c2++) board[r2][c2] = randLetter();
        }
      }
      /* 拼词进度变了，目标字母跟着变 —— 重新保证有一组目标三连 */
      ensureNeedTriple();
      paintBoard();
      busy = false;
      /* busy 期间刷的 HUD 会把大招按钮设成 disabled，
         busy 放开后必须再刷一次，否则大招一直点不动。 */
      paintTarget();
    }

    /* 消掉的列往下落，顶部补新块。补块偏向目标字母，保证拼词有得凑。 */
    function dropAndFill() {
      var need = needLetter() ? needLetter().toUpperCase() : '';
      for (var c = 0; c < N; c++) {
        var col = [];
        for (var r = N - 1; r >= 0; r--) if (board[r][c]) col.push(board[r][c]);
        while (col.length < N) {
          if (need && Math.random() < 0.45) col.push(need);
          else col.push(randLetter());
        }
        for (var r2 = N - 1, k = 0; r2 >= 0; r2--, k++) board[r2][c] = col[k];
      }
    }

    /* ── 道具：大招扣 3 血 ── */
    elItem.onclick = function () {
      if (over || busy || items <= 0) return;
      items--;
      bossHp -= DMG_ITEM;
      paintHud();
      flash('大招！扣 ' + DMG_ITEM + ' 血', 900);
      if (bossHp <= 0) finish(true);
    };

    /* ── 开始一关 ── */
    function startLevel(li) {
      var cfg = LEVELS[li];
      level = li;
      maxHp = cfg.hp;
      bossHp = cfg.hp;
      tLeft = cfg.sec;
      wi = 0;
      prog = 0;
      items = 0;
      over = false;
      busy = false;
      words = pickWords(cfg.words);
      makeBoard();
      paintBoard();
      paintHud();
      if (tickId) clearInterval(tickId);
      tickId = setInterval(function () {
        if (over || busy) return;
        tLeft--;
        paintHud();
        if (tLeft <= 0) { tLeft = 0; finish(false); }
      }, 1000);
    }

    function finish(win) {
      var last = level >= LEVELS.length - 1;
      if (win && !last) {
        flash('第 ' + (level + 1) + ' 关通过！', 1300);
        busy = true;
        if (tickId) { clearInterval(tickId); tickId = null; }
        setTimeout(function () { busy = false; startLevel(level + 1); }, 1400);
        return;
      }
      over = true;
      if (tickId) { clearInterval(tickId); tickId = null; }
      paintHud();
      ctx.finish((win ? '通关：' : '结束：') + '拼出 ' + spellOk + ' 次词进度，' +
        '消了 ' + cleared + ' 个字母，得分 ' + score);
    }

    if (!pickWords(1).length) {
      elBoard.innerHTML = '<div style="color:#ffb74d;font-size:3vmin;padding:3vmin">' +
        '这个词库没有可用的词</div>';
      return { destroy: function () { try { STYLE.remove(); } catch (e) {} } };
    }

    startLevel(0);

    /* ── 样式 ── */
    var STYLE = document.createElement('style');
    STYLE.textContent =
      '.poRoot{justify-content:center;position:relative}' +
      '.poTop{display:flex;align-items:center;gap:2vmin;padding:0 1vmin .8vmin}' +
      '.poBoss{flex:1;position:relative;height:4.2vmin;border-radius:2.1vmin;' +
        'background:#2a1418;border:1.4px solid #5a2a30;overflow:hidden}' +
      '.poBoss i{display:block;height:100%;width:100%;' +
        'background:linear-gradient(90deg,#ff5c6c,#ff9a4a);transition:width .18s}' +
      '.poBoss span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;' +
        'font-size:2.2vmin;font-weight:900;color:#fff;text-shadow:0 1px 2px #000}' +
      '.poMeta{display:flex;gap:1.6vmin;font-size:2.5vmin;font-weight:800;color:#cfd8e6;' +
        'align-items:center;white-space:nowrap}' +
      '.poMeta .urgent{color:#ff5c6c}' +
      /* 目标词 + 道具：常驻一行，就是她要的「道具旁边有词头」 */
      '.poWord{display:flex;align-items:center;gap:1.2vmin;padding:.2vmin 1vmin 1vmin}' +
      '.pwTarget{flex:1;display:flex;align-items:center;gap:1.4vmin;flex-wrap:wrap;' +
        'background:#141c26;border:1.4px solid #2a3a4a;border-radius:1.4vmin;padding:.9vmin 1.4vmin}' +
      '.pwZh{font-size:2.5vmin;color:#e8b34a;font-weight:900}' +
      '.pwEn{font-size:3vmin;color:#dff0ff;font-weight:900;letter-spacing:.04em}' +
      '.pwCells{display:flex;gap:.5vmin}' +
      '.pwCells i{width:3.4vmin;height:3.8vmin;display:flex;align-items:center;justify-content:center;' +
        'border-radius:.8vmin;background:#22303f;border:1.4px solid #3a4a5e;' +
        'font-size:2.2vmin;font-weight:900;font-style:normal;color:#8794a7}' +
      '.pwCells i.done{background:#1f4d38;border-color:#3ddc97;color:#a9ffd6}' +
      '.pwCells i.now{background:#4a3a1e;border-color:#ffd166;color:#ffe9a8;' +
        'box-shadow:0 0 1.6vmin rgba(255,209,102,.55)}' +
      '.pwCnt{font-size:2vmin;color:#5c6675;font-weight:800}' +
      '.pwItem{background:#22303f;border:1.6px solid #3a4a5e;border-radius:1.4vmin;' +
        'color:#8794a7;font-size:2.4vmin;font-weight:900;padding:1vmin 1.8vmin;' +
        'cursor:pointer;font-family:inherit;white-space:nowrap}' +
      '.pwItem.ready{background:#4a2a1e;border-color:#ff9a4a;color:#ffd9a8;' +
        'box-shadow:0 0 2vmin rgba(255,154,74,.45)}' +
      '.pwItem:disabled{cursor:not-allowed}' +
      '.poBoard{display:grid;grid-template-columns:repeat(7,1fr);gap:.5vmin;width:min(78vw,42vmin);margin:0 auto}' +
      '.poTile{aspect-ratio:1;display:flex;align-items:center;justify-content:center;' +
        'border-radius:1vmin;background:#1b2530;border:1.4px solid #2f3d4e;' +
        'color:#cfd8e6;font-size:2.6vmin;font-weight:900;cursor:pointer;' +
        'transition:transform .06s,background .12s;user-select:none}' +
      '.poTile:active{transform:scale(.93)}' +
      '.poTile.want{background:#4a3a1e;border-color:#ffd166;color:#ffe9a8;' +
        'box-shadow:0 0 1.6vmin rgba(255,209,102,.5)}' +
      '.poMsg{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%) scale(.94);' +
        'background:#1d242e;border:1.6px solid #3a4a5e;border-radius:1.6vmin;' +
        'padding:1.8vmin 2.8vmin;font-size:3vmin;font-weight:900;color:#ffd166;' +
        'opacity:0;pointer-events:none;transition:opacity .16s,transform .16s;z-index:99;' +
        'text-align:center;max-width:82%}' +
      '.poMsg.on{opacity:1;transform:translate(-50%,-50%) scale(1)}';
    document.head.appendChild(STYLE);

    return {
      destroy: function () {
        over = true;
        if (tickId) clearInterval(tickId);
        if (flashTimer) clearTimeout(flashTimer);
        try { STYLE.remove(); } catch (e) {}
        try { root.classList.remove('poRoot'); } catch (e) {}
        try { LG.speech.cancel(); } catch (e) {}
      }
    };
  }
});
