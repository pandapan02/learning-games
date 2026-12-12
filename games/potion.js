/* ══════════ 消除实验室：三消 + 单词大招 ══════════

   机制（Panda 定的）：
   棋盘方块是字母，凑 3 个相同字母消除。
   其中某一块会带「词头」——显示某个单词的中文（比如「苹果」）。
   消掉含词头的那一组 → 弹出单词挑战 → 答对才放大招，答错只是没放出来。

   为什么字母池不是 26 个：
   英文首字母分布极不均匀（s/c/p 一大堆，q/z/x 几乎没有），
   26 种方块的三消是死的 —— 有些字母永远凑不齐。
   所以从整个词库的首字母里取出现最多的 6 个当方块种类，保证随时凑得出来。

   为什么词头词从「当前单元」取：
   方块种类要全局稳定（不然棋盘会变），但练的词要跟学生正在学的一致。
   所以字母池全局取，词头词按本次会话选定的单元取。

   答错的代价：没有。三消的节奏已经够紧张，答错就是大招没放出来，回棋盘继续。
*/
LG.register({
  id: 'potion',
  kind: 'game',
  name: '🧪 消除实验室',
  icon: '🧪',
  goal: '在限定时间里打掉药水怪，消字母攒伤害，凑出词头放大招',
  desc: '三消凑三个相同字母；带词头的方块消掉后答对单词就能放大招',
  subjects: ['en'],

  mount: function (root, ctx) {
    var N = 7;                    /* 棋盘 7×7 */
    var BOSS_HP = 800;
    var TIME_LIMIT = 90;          /* 秒 */
    var TILE_TYPES = 6;
    var WORD_CHANCE = 0.13;       /* 每次补新块时变成词头方块的概率 */

    var board = [];               /* board[r][c] = { ch, word|null, uid } */
    var letters = [];             /* 6 个字母 */
    var letterWords = {};         /* 字母 -> 该字母开头的词数组（全词库） */
    var unitWords = [];           /* 当前单元的词（词头从这里取） */
    var selected = null;
    var bossHp = BOSS_HP, hearts = 5;
    var tLeft = TIME_LIMIT, timer = null;
    var busy = false, over = false;
    var combo = 0, maxCombo = 0, right = 0, asked = 0;
    var uid = 1;
    var curUnitName = '';

    /* ── 选词 ── */
    function buildPools() {
      var all = (ctx.dict || []).filter(function (w) {
        return w && /^[A-Za-z]{3,}$/.test(w.name || '');
      });
      /* 首字母 -> 词 */
      letterWords = {};
      all.forEach(function (w) {
        var ch = w.name[0].toLowerCase();
        (letterWords[ch] = letterWords[ch] || []).push(w);
      });
      /* 取出现最多的 6 个字母 —— 保证棋盘上凑得齐 */
      letters = Object.keys(letterWords)
        .sort(function (a, b) { return letterWords[b].length - letterWords[a].length; })
        .slice(0, TILE_TYPES);
      if (letters.length < 3) {
        /* 词库太小，退化用固定字母 */
        letters = ['a', 'e', 'i', 'o', 'u', 's'].slice(0, Math.max(3, letters.length));
      }

      /* 词头词：优先取一个单元，让练的词有主题 */
      var byUnit = {};
      all.forEach(function (w) {
        if (w.unit == null) return;
        (byUnit[w.unit] = byUnit[w.unit] || []).push(w);
      });
      var us = Object.keys(byUnit);
      if (us.length) {
        var u = us[Math.random() * us.length | 0];
        curUnitName = '第 ' + u + ' 单元';
        unitWords = byUnit[u];
      } else {
        unitWords = all;
      }
      /* 词头只能挂到棋盘上存在的字母上，否则永远消不掉 */
      unitWords = unitWords.filter(function (w) {
        return letters.indexOf(w.name[0].toLowerCase()) >= 0;
      });
      if (!unitWords.length) unitWords = all;
    }

    function pickWordHead() {
      var pool = unitWords.length ? unitWords : (ctx.dict || []);
      if (!pool.length) return null;
      return pool[Math.random() * pool.length | 0];
    }

    /* ── 棋盘 ── */
    function rndLetter() { return letters[Math.random() * letters.length | 0]; }

    function makeTile(forceNoWord) {
      return {
        ch: rndLetter(),
        word: (!forceNoWord && Math.random() < WORD_CHANCE) ? pickWordHead() : null,
        uid: uid++
      };
    }

    /* 找一个不会立刻三连的字母 */
    function safeLetter(r, c) {
      var bad = {};
      if (c >= 2 && board[r][c - 1] && board[r][c - 2] &&
          board[r][c - 1].ch === board[r][c - 2].ch) bad[board[r][c - 1].ch] = 1;
      if (r >= 2 && board[r - 1] && board[r - 1][c] && board[r - 2] && board[r - 2][c] &&
          board[r - 1][c].ch === board[r - 2][c].ch) bad[board[r - 1][c].ch] = 1;
      var pool = letters.filter(function (x) { return !bad[x]; });
      if (!pool.length) pool = letters;
      return pool[Math.random() * pool.length | 0];
    }

    function buildBoard() {
      board = [];
      for (var r = 0; r < N; r++) {
        board[r] = [];
        for (var c = 0; c < N; c++) {
          board[r][c] = {
            ch: safeLetter(r, c),
            word: null,
            uid: uid++
          };
        }
      }
      /* 开局放 3 个词头：一上来就得让玩家看见目标，否则前 20 秒不知道在干嘛 */
      for (var k = 0; k < 3; k++) {
        var rr = Math.random() * N | 0, cc = Math.random() * N | 0;
        board[rr][cc].word = pickWordHead();
      }
    }

    /* ── 找三连 ── */
    function findMatches() {
      var hit = {};   /* "r,c" -> true */
      var r, c, i;
      for (r = 0; r < N; r++) {
        var run = 1;
        for (c = 1; c <= N; c++) {
          var same = c < N && board[r][c] && board[r][c - 1] &&
                     board[r][c].ch === board[r][c - 1].ch;
          if (same) { run++; }
          else {
            if (run >= 3) for (i = c - run; i < c; i++) hit[r + ',' + i] = 1;
            run = 1;
          }
        }
      }
      for (c = 0; c < N; c++) {
        var run2 = 1;
        for (r = 1; r <= N; r++) {
          var same2 = r < N && board[r] && board[r - 1] &&
                      board[r][c] && board[r - 1][c] &&
                      board[r][c].ch === board[r - 1][c].ch;
          if (same2) { run2++; }
          else {
            if (run2 >= 3) for (i = r - run2; i < r; i++) hit[i + ',' + c] = 1;
            run2 = 1;
          }
        }
      }
      return hit;
    }

    function hasAnyMatch() {
      return Object.keys(findMatches()).length > 0;
    }

    /* ── 渲染 ── */
    var COLORS = [
      'linear-gradient(160deg,#ff8a5c,#e8503a)',
      'linear-gradient(160deg,#ffd166,#f0a500)',
      'linear-gradient(160deg,#7be495,#2fa66a)',
      'linear-gradient(160deg,#66d3ff,#1f7fc4)',
      'linear-gradient(160deg,#b78cff,#6b3fd4)',
      'linear-gradient(160deg,#ff9ad5,#c4308c)'
    ];

    function colorOf(ch) {
      var i = letters.indexOf(ch);
      return COLORS[(i < 0 ? 0 : i) % COLORS.length];
    }

    /* 先把 DOM 塞进去，再取元素引用。
       顺序反了的话 querySelector 全是 null，paint() 会静默失败，棋盘一块都不画
       —— 第一版就是这么坏的，测试里方块数是 0。 */
    root.innerHTML =
      '<div class="poTop">' +
        '<div class="poBossBar"><div id="poBossFill"></div></div>' +
        '<div class="poStats"><span id="poHp"></span><span id="poTime"></span><span id="poCombo"></span></div>' +
      '</div>' +
      '<div id="poMsg" class="poMsg"></div>' +
      '<div id="poBoard" class="poBoard"></div>' +
      '<div id="poAsk" class="poAsk"></div>';

    var elBoard = root.querySelector('#poBoard');
    var elBoss = root.querySelector('#poBossFill');
    var elHp = root.querySelector('#poHp');
    var elTime = root.querySelector('#poTime');
    var elCombo = root.querySelector('#poCombo');
    var elMsg = root.querySelector('#poMsg');
    var elAsk = root.querySelector('#poAsk');

    function paint() {
      elBoard.innerHTML = '';
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var t = board[r][c];
          var d = document.createElement('div');
          var isSel = selected && selected.r === r && selected.c === c;
          d.className = 'poTile' + (isSel ? ' sel' : '') + (t.word ? ' word' : '') + (t.gone ? ' gone' : '');
          d.style.background = colorOf(t.ch);
          d.setAttribute('data-r', r);
          d.setAttribute('data-c', c);
          var inner = '<span class="poCh">' + t.ch.toUpperCase() + '</span>';
          if (t.word) {
            /* 中文只取第一个义项：词库里有「(使)破碎, (使)损坏」这种多义写法，
               方块上放不下，截到第一个逗号就够了 */
            var mean = ((t.word.trans && t.word.trans[0]) || '').split(/[,，;；]/)[0];
            inner += '<span class="poMean">' + mean + '</span>';
          }
          d.innerHTML = inner;
          d.onclick = (function (rr, cc) { return function () { tap(rr, cc); }; })(r, c);
          elBoard.appendChild(d);
        }
      }
      elBoss.style.width = Math.max(0, bossHp / BOSS_HP * 100) + '%';
      elBoss.textContent = Math.max(0, bossHp) + ' / ' + BOSS_HP;
      elHp.textContent = '';
      for (var i = 0; i < 5; i++) elHp.textContent += (i < hearts ? '♥' : '♡');
      elTime.textContent = tLeft + 's';
      elCombo.textContent = combo > 1 ? ('连锁 ×' + combo) : '';
    }

    function msg(text, color) {
      elMsg.textContent = text || '';
      elMsg.style.color = color || '#3ddc97';
      if (text) {
        clearTimeout(msg._t);
        msg._t = setTimeout(function () { elMsg.textContent = ''; }, 1400);
      }
    }

    function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

    /* ── 交互 ── */
    function tap(r, c) {
      if (busy || over) return;
      if (!selected) { selected = { r: r, c: c }; paint(); return; }
      var sr = selected.r, sc = selected.c;
      if (sr === r && sc === c) { selected = null; paint(); return; }
      var adjacent = Math.abs(sr - r) + Math.abs(sc - c) === 1;
      if (!adjacent) { selected = { r: r, c: c }; paint(); return; }
      swapAndCheck(sr, sc, r, c);
    }

    async function swapAndCheck(r1, c1, r2, c2) {
      busy = true;
      var a = board[r1][c1], b = board[r2][c2];
      board[r1][c1] = b; board[r2][c2] = a;
      selected = null;
      paint();
      var m = findMatches();
      if (!Object.keys(m).length) {
        /* 换回来 */
        board[r1][c1] = a; board[r2][c2] = b;
        paint();
        msg('这样消不掉', '#ff8fa0');
        busy = false;
        return;
      }
      await sleep(120);
      await settleLoop();
      busy = false;
      checkEnd();
    }

    /* ── 消除 → 下落 → 补新 → 连锁 ── */
    async function settleLoop() {
      var chain = 0;
      var pendingChallenges = [];

      while (true) {
        var m = findMatches();
        var keys = Object.keys(m);
        if (!keys.length) break;
        chain++;
        combo = chain;
        if (chain > maxCombo) maxCombo = chain;

        /* 收集这一轮要消的、带词头的块（连它这一轮消了几块一起记下来，
           大招伤害按这个算，不能用后声明的变量） */
        keys.forEach(function (k) {
          var p = k.split(','), r = +p[0], c = +p[1];
          var t = board[r][c];
          if (t && t.word) pendingChallenges.push({ word: t.word, tiles: keys.length });
        });

        /* 标记消除 */
        keys.forEach(function (k) {
          var p = k.split(','), r = +p[0], c = +p[1];
          if (board[r][c]) board[r][c].gone = true;
        });
        paint();
        await sleep(180);

        /* 伤害：普通三连按消除数算，连锁有加成 */
        var dmg = Math.round(keys.length * 8 * (1 + (chain - 1) * 0.4));
        bossHp -= dmg;
        msg((chain > 1 ? ('连锁 ×' + chain + '  ') : '') + '-' + dmg, '#ffc857');

        /* 下落 + 补新 */
        dropAndFill(keys);
        paint();
        await sleep(200);
        if (bossHp <= 0) break;
      }

      combo = 0;
      paint();

      /* 连锁结束后再逐个问词，不打断消除节奏 */
      for (var i = 0; i < pendingChallenges.length; i++) {
        if (over) break;
        if (bossHp <= 0) break;
        await askWord(pendingChallenges[i].word, pendingChallenges[i].tiles);
      }
    }

    function dropAndFill(keys) {
      var gone = {};
      keys.forEach(function (k) { gone[k] = 1; });
      for (var c = 0; c < N; c++) {
        var col = [];
        for (var r = N - 1; r >= 0; r--) {
          if (!gone[r + ',' + c] && board[r][c] && !board[r][c].gone) col.push(board[r][c]);
        }
        for (var r2 = N - 1, i = 0; r2 >= 0; r2--, i++) {
          if (i < col.length) {
            col[i].gone = false;
            board[r2][c] = col[i];
          } else {
            board[r2][c] = makeTile(false);
          }
        }
      }
    }

    /* ── 单词挑战 ── */
    function askWord(word, tiles) {
      return new Promise(function (resolve) {
        asked++;
        var all = (ctx.dict || []).filter(function (w) {
          return w && w.name && w.name !== word.name && /^[A-Za-z]{3,}$/.test(w.name);
        });
        var opts = [word];
        var guard = 0;
        while (opts.length < 4 && guard++ < 80 && all.length) {
          var o = all[Math.random() * all.length | 0];
          if (opts.indexOf(o) < 0) opts.push(o);
        }
        for (var i = opts.length - 1; i > 0; i--) {
          var j = Math.random() * (i + 1) | 0;
          var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
        }

        elAsk.innerHTML =
          '<div class="poAskBox">' +
            '<div class="poAskTag">词头！答对放大招</div>' +
            '<div class="poAskMean">' + ((word.trans && word.trans[0]) || '') + '</div>' +
            '<div class="poAskOpts"></div>' +
          '</div>';
        elAsk.classList.add('on');
        var box = elAsk.querySelector('.poAskOpts');

        opts.forEach(function (o) {
          var d = document.createElement('div');
          d.className = 'poOpt';
          d.textContent = o.name;
          d.onclick = function () {
            if (d.dataset.lock) return;
            box.querySelectorAll('.poOpt').forEach(function (x) { x.dataset.lock = '1'; });
            var ok = o.name === word.name;
            d.classList.add(ok ? 'ok' : 'bad');
            if (!ok) {
              box.querySelectorAll('.poOpt').forEach(function (x) {
                if (x.textContent === word.name) x.classList.add('ok');
              });
            }
            ctx.onResult(word.name, ok, ok ? 2 : 0);
            LG.speech.speak(word.name, ok ? null : { rate: 0.72 });
            if (ok) {
              right++;
              /* 大招：按这一轮消掉的块数放大 */
              var big = 120 + Math.round((tiles || 3) * 6);
              bossHp -= big;
              msg('大招！-' + big, '#ffd166');
              clearAround();
              paint();
            } else {
              msg('没放出来，继续', '#ff8fa0');
            }
            setTimeout(function () {
              elAsk.classList.remove('on');
              elAsk.innerHTML = '';
              resolve();
            }, ok ? 800 : 1300);
          };
          box.appendChild(d);
        });
      });
    }

    /* 大招效果：随机清掉中间一片 */
    function clearAround() {
      for (var r = 2; r < N - 1; r++) {
        for (var c = 2; c < N - 1; c++) {
          if (Math.random() < 0.55) board[r][c] = makeTile(false);
        }
      }
    }

    /* ── 结束 ── */
    function checkEnd() {
      if (over) return;
      if (bossHp <= 0) { finish(true); return; }
      if (hearts <= 0) { finish(false); return; }
      if (tLeft <= 0) { finish(false); return; }
    }

    function finish(win) {
      if (over) return;
      over = true;
      if (timer) clearInterval(timer);
      elAsk.classList.remove('on');
      ctx.finish((win ? '打掉了！' : '时间到') +
                 '　答对 ' + right + ' / ' + asked + '　最高连锁 ×' + maxCombo);
      root.innerHTML =
        '<div class="lgBox" style="justify-content:center">' +
          '<div class="lgWord" style="font-size:6.4vmin">' + (win ? '打掉了！' : '再来一次') + '</div>' +
          '<div class="lgPh" style="line-height:2">' +
            '答对 ' + right + ' / ' + asked + '　最高连锁 ×' + maxCombo + '<br>' +
            (win ? '药水怪已经被你放倒' : '还差 ' + Math.max(0, bossHp) + ' 血') +
          '</div>' +
        '</div>';
    }

    /* ── 装配 ── */
    buildPools();
    buildBoard();
    paint();

    var STYLE = document.createElement('style');
    STYLE.textContent =
      '.poTop{padding:1vmin 0}' +
      '.poBossBar{height:4.6vmin;border-radius:2.3vmin;background:#2a1a2e;overflow:hidden;' +
        'border:2px solid #4a2f55;position:relative}' +
      '#poBossFill{height:100%;width:100%;background:linear-gradient(90deg,#ff5c6c,#ffb74d);' +
        'transition:width .25s;display:flex;align-items:center;justify-content:center;' +
        'font-size:2.4vmin;font-weight:900;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.5)}' +
      '.poStats{display:flex;justify-content:space-between;align-items:center;margin-top:1vmin;' +
        'font-size:3.2vmin;font-weight:900}' +
      '#poHp{color:#ff5c6c}#poTime{color:#7ec8ff}#poCombo{color:#ffc857;font-size:2.8vmin;min-width:12vmin;text-align:right}' +
      '.poMsg{height:5vmin;display:flex;align-items:center;justify-content:center;' +
        'font-size:3.6vmin;font-weight:900;transition:opacity .2s}' +
      '.poBoard{display:grid;grid-template-columns:repeat(' + N + ',1fr);gap:.6vmin;' +
        /* 宽度必须同时受高度约束，否则 7×7 的棋盘（每格 aspect-ratio:1）会把下半截顶出屏幕 */
        'width:min(92vw,52vh,84vmin);margin:0 auto;touch-action:manipulation}' +
      '.poTile{aspect-ratio:1;border-radius:1.4vmin;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;cursor:pointer;border:2px solid rgba(255,255,255,.16);' +
        'transition:transform .12s,box-shadow .12s,opacity .15s;user-select:none;overflow:hidden}' +
      '.poTile:active{transform:scale(.94)}' +
      '.poCh{font-size:3.4vmin;font-weight:900;color:#fff;text-shadow:0 2px 3px rgba(0,0,0,.35);line-height:1}' +
      '.poTile.sel{box-shadow:0 0 0 3px #fff,0 0 2vmin rgba(255,255,255,.6);transform:scale(1.06)}' +
      '.poTile.gone{opacity:0;transform:scale(.5)}' +
      '.poTile.word{border:3px solid #ffd166;box-shadow:0 0 1.6vmin rgba(255,209,102,.85)}' +
      '.poMean{font-size:1.85vmin;color:#fff;font-weight:800;margin-top:.3vmin;' +
        'background:rgba(0,0,0,.45);border-radius:.6vmin;padding:0 .4vmin;line-height:1.5;' +
        'max-width:96%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.poAsk{position:fixed;inset:0;display:none;align-items:center;justify-content:center;' +
        'background:rgba(6,10,16,.82);z-index:60;padding:4vmin}' +
      '.poAsk.on{display:flex}' +
      '.poAskBox{background:#1b2532;border:2.4px solid #ffd166;border-radius:2.4vmin;' +
        'padding:3vmin;max-width:88vmin;width:100%;text-align:center}' +
      '.poAskTag{font-size:2.6vmin;color:#ffd166;font-weight:900;margin-bottom:1.4vmin}' +
      '.poAskMean{font-size:5.4vmin;font-weight:900;color:#eef3f9;margin-bottom:2.6vmin}' +
      '.poAskOpts{display:grid;grid-template-columns:1fr 1fr;gap:1.6vmin}' +
      '.poOpt{padding:2.2vmin 1vmin;border-radius:1.4vmin;background:#22303f;' +
        'border:2px solid #3a4a5e;font-size:3.6vmin;font-weight:800;color:#eef3f9;cursor:pointer}' +
      '.poOpt.ok{background:#1f4d38;border-color:#3ddc97;color:#a9ffd6}' +
      '.poOpt.bad{background:#4d1f27;border-color:#ff5c6c;color:#ffc0c6}';
    document.head.appendChild(STYLE);

    timer = setInterval(function () {
      if (over) return;
      tLeft--;
      if (tLeft < 0) tLeft = 0;
      elTime.textContent = tLeft + 's';
      if (tLeft === 0) finish(false);
    }, 1000);

    return {
      destroy: function () {
        over = true;
        if (timer) clearInterval(timer);
        try { STYLE.remove(); } catch (e) {}
        LG.speech.cancel();
      }
    };
  }
});
