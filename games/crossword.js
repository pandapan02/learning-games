/* ══════════ 玩法 14：填字猜谜（自己拼）══════════
   给中文线索，学生**自己把字母填进交叉格子**。不给原词。

   为什么不给原词：填字的价值全在交叉——填错一个字母，横排或竖排就对不上。
   一旦把词卡摆出来，学生只需要「认词形 + 对号入座」，交叉就只是装饰。

   输入方式：格子下方一排 26 个字母按钮，点一下填进当前格。
   不用系统键盘（手机上每格弹一次键盘太难受），但**仍然是自己在拼**。
   同一个字母可以重复点——land、letter 这种词本来就有重复字母。

   三层（同一套叫法：简单 / 进阶 / 挑战）
     简单   4 个词  ≤7×7   露首字母   可偷看 3 次
     进阶   6 个词  ≤10×10 露首字母   可偷看 1 次
     挑战   最多 8 词 ≤11×11 不露首字母 不能偷看

   简单和进阶都露首字母，差别只在词数和格子；只有挑战撤掉首字母。
   「看一眼」显示原词 1 秒后消失。**不限次数**，只记看了几次——
   给定次数会让学生省着用、不敢点，反而拉低了学习效率。

   没有失败：填错只闪红、可继续改，填完就结算。
*/
LG.register({
  id: 'crossword',
  kind: 'word',
  name: '填字猜谜', icon: '✏️',
  goal: '看中文意思，把英文一个字母一个字母填进交叉格子里',
  subjects: ['en'],
  desc: '给中文线索，自己拼出英文填进格子；填错一个字母，另一行就对不上了',
  mount: function (root, ctx) {
    var LEVELS = [
      { name: '简单', need: 4, maxSide: 7,  seed: 1, peek: 1,
        tip: '4 个词 · 露首字母 · 可看一眼' },
      { name: '进阶', need: 6, maxSide: 10, seed: 1, peek: 1,
        tip: '6 个词 · 露首字母 · 可看一眼' },
      { name: '挑战', need: 8, maxSide: 11, seed: 0, peek: 0,
        tip: '最多 8 个词 · 无首字母 · 不能看' }
    ];
    var MIN_WORDS = 3;
    var TRY = 30;
    var KEYS = 'abcdefghijklmnopqrstuvwxyz'.split('');

    var lv = null;
    var puzzle = null;
    var missCount = 0;
    var peekUsed = 0;
    var done = false;
    var t0 = 0;
    var timer = null;
    var curSlot = null;    /* 当前在填的那个词 */
    var curPos = 0;        /* 当前词里的第几个字母 */
    var cellEls = {};
    var peekTimer = null;

    /* ══════════ 一、排格子 ══════════ */

    function canPlace(map, word, r0, c0, dr, dc) {
      var n = word.length;
      var crossings = 0;
      if (map[r0 - dr + ',' + (c0 - dc)] !== undefined) return -1;
      if (map[(r0 + dr * n) + ',' + (c0 + dc * n)] !== undefined) return -1;
      for (var k = 0; k < n; k++) {
        var r = r0 + dr * k, c = c0 + dc * k;
        var cur = map[r + ',' + c];
        if (cur !== undefined) {
          if (cur !== word.charAt(k)) return -1;
          crossings++;
        } else {
          var pr = dc, pc = dr;
          if (map[(r + pr) + ',' + (c + pc)] !== undefined) return -1;
          if (map[(r - pr) + ',' + (c - pc)] !== undefined) return -1;
        }
      }
      return crossings;
    }

    function layout(words, MAXSIDE) {
      var map = {};
      var placed = [];
      var b = { minR: 0, maxR: 0, minC: 0, maxC: 0 };

      var first = words[0];
      for (var k = 0; k < first.length; k++) map['0,' + k] = first.charAt(k);
      placed.push({ w: first, r: 0, c: 0, dr: 0, dc: 1 });
      b.maxC = first.length - 1;

      for (var i = 1; i < words.length; i++) {
        var word = words[i];
        var best = null;
        for (var p = 0; p < placed.length; p++) {
          var pw = placed[p];
          var dr = pw.dr ? 0 : 1;
          var dc = pw.dr ? 1 : 0;
          for (var a = 0; a < pw.w.length; a++) {
            for (var b2 = 0; b2 < word.length; b2++) {
              if (pw.w.charAt(a) !== word.charAt(b2)) continue;
              var r0 = pw.r + pw.dr * a - dr * b2;
              var c0 = pw.c + pw.dc * a - dc * b2;
              var n = canPlace(map, word, r0, c0, dr, dc);
              if (n <= 0) continue;
              var nMinR = Math.min(b.minR, r0);
              var nMaxR = Math.max(b.maxR, r0 + dr * (word.length - 1));
              var nMinC = Math.min(b.minC, c0);
              var nMaxC = Math.max(b.maxC, c0 + dc * (word.length - 1));
              var h = nMaxR - nMinR + 1, wd = nMaxC - nMinC + 1;
              if (h > MAXSIDE || wd > MAXSIDE) continue;
              var area = h * wd;
              if (!best || area < best.area || (area === best.area && n > best.n)) {
                best = { r: r0, c: c0, dr: dr, dc: dc, n: n, area: area,
                         minR: nMinR, maxR: nMaxR, minC: nMinC, maxC: nMaxC };
              }
            }
          }
        }
        if (best) {
          for (var m = 0; m < word.length; m++) {
            map[(best.r + best.dr * m) + ',' + (best.c + best.dc * m)] = word.charAt(m);
          }
          placed.push({ w: word, r: best.r, c: best.c, dr: best.dr, dc: best.dc });
          b.minR = best.minR; b.maxR = best.maxR;
          b.minC = best.minC; b.maxC = best.maxC;
        }
      }

      if (placed.length < MIN_WORDS) return null;

      var minR = 1e9, maxR = -1e9, minC = 1e9, maxC = -1e9;
      for (var key in map) {
        var p2 = key.split(',');
        var rr = +p2[0], cc = +p2[1];
        if (rr < minR) minR = rr;
        if (rr > maxR) maxR = rr;
        if (cc < minC) minC = cc;
        if (cc > maxC) maxC = cc;
      }

      var W = maxC - minC + 1, H = maxR - minR + 1;
      var cells = {};
      for (var k2 in map) {
        var q = k2.split(',');
        cells[(+q[0] - minR) + ',' + (+q[1] - minC)] = map[k2];
      }
      placed.forEach(function (it) {
        it.r -= minR; it.c -= minC;
        it.cellList = [];
        for (var m = 0; m < it.w.length; m++) {
          it.cellList.push((it.r + it.dr * m) + ',' + (it.c + it.dc * m));
        }
      });

      var num = 0;
      var nums = {};
      for (var r = 0; r < H; r++) {
        for (var c = 0; c < W; c++) {
          if (cells[r + ',' + c] === undefined) continue;
          var startAcross = cells[r + ',' + (c - 1)] === undefined &&
                            cells[r + ',' + (c + 1)] !== undefined;
          var startDown = cells[(r - 1) + ',' + c] === undefined &&
                          cells[(r + 1) + ',' + c] !== undefined;
          if (startAcross || startDown) {
            num++;
            nums[r + ',' + c] = num;
          }
        }
      }
      return { W: W, H: H, cells: cells, nums: nums, words: placed };
    }

    function makePuzzle() {
      var pool = (ctx.dict || []).filter(function (w) {
        return w && typeof w.name === 'string' && /^[A-Za-z]{3,10}$/.test(w.name) &&
          w.trans && w.trans[0] && w.name.length <= lv.maxSide;
      });
      if (pool.length < lv.need) return null;

      var bestP = null, bestScore = -1, byWord = null;
      for (var t = 0; t < TRY; t++) {
        var bag = pool.slice();
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
        }
        bag.sort(function (a, b) { return b.name.length - a.name.length; });

        var picked = [], longs = 0;
        for (var bi = 0; bi < bag.length && picked.length < lv.need; bi++) {
          var L = bag[bi].name.length;
          if (L >= 7) { if (longs >= 2) continue; longs++; }
          picked.push(bag[bi]);
        }
        var words = picked.map(function (w) { return w.name.toLowerCase(); });
        var seen = {}, uniq = [];
        words.forEach(function (w) { if (!seen[w]) { seen[w] = 1; uniq.push(w); } });

        var p = layout(uniq, lv.maxSide);
        if (!p) continue;

        var filled = 0;
        for (var kk in p.cells) filled++;
        var score = p.words.length * 1000 + (filled / (p.W * p.H));
        if (score > bestScore) {
          bestScore = score;
          bestP = p;
          byWord = {};
          bag.forEach(function (w) { byWord[w.name.toLowerCase()] = w.trans[0]; });
        }
      }
      if (!bestP) return null;
      bestP.words.forEach(function (it) { it.trans = byWord[it.w] || ''; });
      return bestP;
    }

    /* ══════════ 二、画 ══════════ */

    root.innerHTML =
      '<div class="cwWrap">' +
        '<div class="cwHead"><span id="cwTag"></span><span id="cwTime"></span></div>' +
        '<div id="cwGrid" class="cwGrid"></div>' +
        '<div id="cwClues" class="cwClues"></div>' +
        '<div class="cwBar">' +
          '<span id="cwCurWord" class="cwCurWord"></span>' +
          '<button id="cwPeek" class="cwPeek">看一眼</button>' +
        '</div>' +
        '<div id="cwKeys" class="cwKeys"></div>' +
        '<div id="cwTip" class="cwTip"></div>' +
      '</div>';

    var gridEl = root.querySelector('#cwGrid');
    var clueEl = root.querySelector('#cwClues');
    var keysEl = root.querySelector('#cwKeys');
    var tipEl = root.querySelector('#cwTip');
    var tagEl = root.querySelector('#cwTag');
    var timeEl = root.querySelector('#cwTime');
    var curWordEl = root.querySelector('#cwCurWord');
    var peekEl = root.querySelector('#cwPeek');

    function tick() {
      if (done) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      timeEl.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      timer = setTimeout(tick, 500);
    }

    function slotKey(it) { return it.r + ',' + it.c; }

    function paintTag() {
      var ok = puzzle.words.filter(function (w) { return w.ok; }).length;
      tagEl.textContent = '✏️ ' + lv.name + '　填对 ' + ok + '/' + puzzle.words.length +
        (missCount ? '　改 ' + missCount + ' 次' : '') +
        (peekUsed ? '　看了 ' + peekUsed + ' 次' : '');
    }

    function render() {
      gridEl.style.gridTemplateColumns = 'repeat(' + puzzle.W + ',1fr)';
      var html = '';
      for (var r = 0; r < puzzle.H; r++) {
        for (var c = 0; c < puzzle.W; c++) {
          var ch = puzzle.cells[r + ',' + c];
          var num = puzzle.nums[r + ',' + c];
          if (ch === undefined) {
            html += '<div class="cwCell cwBlank"></div>';
          } else {
            html += '<div class="cwCell" data-k="' + r + ',' + c + '">' +
              (num ? '<i class="cwNum">' + num + '</i>' : '') +
              '<b class="cwLetter"></b></div>';
          }
        }
      }
      gridEl.innerHTML = html;

      cellEls = {};
      Array.prototype.forEach.call(gridEl.querySelectorAll('.cwCell[data-k]'), function (el) {
        cellEls[el.dataset.k] = el;
        el.onclick = function () { tapCell(el.dataset.k); };
      });

      /* 简单 / 进阶：每个词先露出首字母（锁住，不能改） */
      if (lv.seed) {
        puzzle.words.forEach(function (it) {
          var k = it.cellList[0];
          var el = cellEls[k];
          if (!el) return;
          el.classList.add('cwSeed');
          /* 首字母只是预填提示，不锁——锁住的话玩家输入整个词会错位 */
          var b = el.querySelector('.cwLetter');
          if (b) b.textContent = it.w.charAt(0);
        });
      }

      function group(dir, title) {
        var list = puzzle.words.filter(function (it) { return it.dr === dir; });
        list.sort(function (a, b) {
          return (puzzle.nums[slotKey(a)] || 0) - (puzzle.nums[slotKey(b)] || 0);
        });
        if (!list.length) return '';
        return '<div class="cwClueGroup"><b>' + title + '</b>' + list.map(function (it) {
          var no = puzzle.nums[slotKey(it)] || '·';
          /* 首字母已经在格子里了，线索里不重复，否则长度那一行会被截断 */
          var hint = '';
          var key = it.r + ',' + it.c + ',' + it.dr;
          return '<div class="cwClue" data-no="' + no + '" data-key="' + key + '">' +
            '<span class="cwNo">' + no + '</span>' +
            '<span class="cwMean">' + it.trans + '</span>' +
            '<span class="cwLen">' + it.w.length + ' 字母' + hint + '</span></div>';
        }).join('') + '</div>';
      }
      clueEl.innerHTML = group(0, '横向 →') + group(1, '纵向 ↓');

      Array.prototype.forEach.call(clueEl.querySelectorAll('.cwClue'), function (el) {
        el.onclick = function () {
          var key = el.dataset.key;
          var it = puzzle.words.filter(function (w) {
            return (w.r + ',' + w.c + ',' + w.dr) === key && !w.ok;
          })[0];
          if (it) selectSlot(it, 0);
        };
      });

      /* 字母盘：26 个字母 + 删除，同一个字母可以反复点 */
      var keys = KEYS.map(function (k) {
        return '<button class="cwKey" data-ch="' + k + '">' + k + '</button>';
      });
      keys.push('<button class="cwKey cwKeyDel" data-ch="__del">⌫</button>');
      keysEl.innerHTML = keys.join('');
      Array.prototype.forEach.call(keysEl.querySelectorAll('.cwKey'), function (btn) {
        btn.onclick = function () {
          if (done) return;
          var ch = btn.dataset.ch;
          if (ch === '__del') delKey();
          else typeLetter(ch);
        };
      });

      peekEl.onclick = doPeek;
      peekEl.style.display = lv.peek > 0 ? '' : 'none';
      paintPeek();
    }

    /* ══════════ 三、选中 / 打字 ══════════ */

    function slotsAt(k) {
      return puzzle.words.filter(function (it) {
        return !it.ok && it.cellList.indexOf(k) >= 0;
      });
    }

    /* 从 from 开始往后找第一个还能改的格子；没有就返回 -1 */
    function nextEditable(slot, from) {
      for (var i = Math.max(0, from); i < slot.cellList.length; i++) {
        var el = cellEls[slot.cellList[i]];
        if (el && el.dataset.locked !== '1') return i;
      }
      return -1;
    }

    function selectSlot(slot, pos) {
      curSlot = slot;
      curPos = Math.max(0, Math.min(slot.w.length - 1, pos || 0));
      paintSel();
    }

    function tapCell(k) {
      if (done) return;
      var cands = slotsAt(k);
      if (!cands.length) return;

      /* 点同一个格子 = 在横竖之间切换 */
      if (curSlot && cands.length > 1) {
        var idx = cands.indexOf(curSlot);
        var cellIdx = curSlot.cellList.indexOf(k);
        if (idx >= 0 && cellIdx === curPos) {
          selectSlot(cands[(idx + 1) % cands.length], cands[(idx + 1) % cands.length].cellList.indexOf(k));
          return;
        }
      }

      var slot = cands[0];
      if (curSlot && cands.indexOf(curSlot) >= 0) slot = curSlot;
      selectSlot(slot, slot.cellList.indexOf(k));
    }

    function paintSel() {
      Array.prototype.forEach.call(gridEl.querySelectorAll('.cwCell'), function (el) {
        el.classList.remove('cwCur', 'cwWordCur');
      });
      if (!curSlot) { curWordEl.textContent = ''; paintPeek(); return; }
      curSlot.cellList.forEach(function (k, i) {
        var el = cellEls[k];
        if (!el) return;
        el.classList.add('cwWordCur');
        if (i === curPos) el.classList.add('cwCur');
      });
      var no = puzzle.nums[slotKey(curSlot)] || '';
      curWordEl.textContent = curSlot.dr === 0 ? '横向 ' + no + '：' + curSlot.trans
                                               : '纵向 ' + no + '：' + curSlot.trans;
      paintPeek();
    }

    function typeLetter(ch) {
      if (!curSlot) {
        tipEl.textContent = '先点一个格子';
        tipEl.className = 'cwTip';
        return;
      }
      var list = curSlot.cellList;
      var i = curPos;

      /* 往前走，锁住的格子跳过；
         如果锁住格里已有的字母正好等于本次输入，就把这次输入「用掉」，继续走 */
      while (i < list.length) {
        var el0 = cellEls[list[i]];
        if (!el0) { i++; continue; }
        if (el0.dataset.locked === '1') {
          var b0 = el0.querySelector('.cwLetter');
          var have = (b0 && b0.textContent || '').toLowerCase();
          if (have && have === ch) {
            /* 这一格已经是对的，消耗掉这次按键 */
            curPos = i + 1;
            paintSel();
            checkSlot(curSlot, true); checkAll();
            return;
          }
          i++;
          continue;
        }
        break;
      }
      if (i >= list.length) return;

      curPos = i;
      var el = cellEls[list[i]];
      var b = el.querySelector('.cwLetter');
      if (b) b.textContent = ch;
      el.classList.remove('cwBad');
      el.classList.add('cwTyped');

      curPos = i + 1;
      paintSel();
      checkSlot(curSlot, true); checkAll();
    }

    function delKey() {
      if (!curSlot) return;
      var k = curSlot.cellList[curPos];
      var el = cellEls[k];
      if (el && (!el.dataset.locked || el.classList.contains('cwSeed') === false) &&
          el.dataset.locked !== '1') {
        var b = el.querySelector('.cwLetter');
        if (b && b.textContent) {
          b.textContent = '';
          el.classList.remove('cwTyped', 'cwOk');
          return;
        }
      }
      /* 当前格是空的：退回前一格并清掉 */
      if (curPos > 0) {
        selectSlot(curSlot, curPos - 1);
        var k2 = curSlot.cellList[curPos];
        var el2 = cellEls[k2];
        if (el2 && el2.dataset.locked !== '1') {
          var b2 = el2.querySelector('.cwLetter');
          if (b2) b2.textContent = '';
          el2.classList.remove('cwTyped', 'cwOk');
        }
      }
    }

    /* ══════════ 四、判对错 ══════════ */

    function checkSlot(slot, countMiss) {
      if (slot.ok || done) return;
      var letters = '';
      for (var i = 0; i < slot.cellList.length; i++) {
        var el = cellEls[slot.cellList[i]];
        var b = el && el.querySelector('.cwLetter');
        letters += b ? b.textContent.toLowerCase() : '';
      }
      /* 没填完就不判（空格会让长度变短，第一条已经挡住）。
         不能用 indexOf('') 判空串——任何字符串都包含空串。 */
      if (letters.length < slot.w.length) return;

      if (letters === slot.w) {
        slot.ok = true;
        slot.cellList.forEach(function (k) {
          var el = cellEls[k];
          if (!el) return;
          el.classList.add('cwOk');
          el.dataset.locked = '1';
          el.classList.remove('cwCur', 'cwWordCur');
        });
        ctx.onResult(slot.w, true, slot.w.length >= 6 ? 2 : 1);
        tipEl.textContent = slot.w + '　' + slot.trans;
        tipEl.className = 'cwTip ok';
        paintTag();
        curSlot = null;
        curPos = 0;
        paintSel();
        if (puzzle.words.every(function (x) { return x.ok; })) finish();
        return;
      }

      /* 拼错了：闪红，不扣命，可以继续改。
         只有玩家主动在打的词才算「改错」，交叉被动凑满的不算 */
      if (!countMiss) return;
      missCount++;
      slot.cellList.forEach(function (k) {
        var el = cellEls[k];
        if (el && el.dataset.locked !== '1') {
          el.classList.add('cwBad');
          setTimeout(function () { el.classList.remove('cwBad'); }, 520);
        }
      });
      tipEl.textContent = '这一行还不对，改一个字母试试';
      tipEl.className = 'cwTip bad';
      paintTag();
      /* 回到这个词第一个可编辑的格子 */
      for (var j = 0; j < slot.cellList.length; j++) {
        var e2 = cellEls[slot.cellList[j]];
        if (e2 && e2.dataset.locked !== '1') { selectSlot(slot, j); break; }
      }
    }

    /* 把所有没完成的词扫一遍：交叉刚好凑满的也要判定 */
    function checkAll() {
      if (done) return;
      puzzle.words.forEach(function (it) {
        if (!it.ok) checkSlot(it, false);
      });
    }

    /* ══════════ 五、偷看 ══════════ */

    function paintPeek() {
      if (!lv || lv.peek <= 0) return;
      /* 不限额，永远可点 */
      peekEl.textContent = '看一眼';
      peekEl.disabled = false;
      peekEl.style.opacity = '1';
    }

    function doPeek() {
      if (done) return;
      if (!curSlot) {
        tipEl.textContent = '先点一行或一列，再看';
        tipEl.className = 'cwTip';
        return;
      }
      peekUsed++;
      var slot = curSlot;
      var word = slot.w;

      /* 原词显示 1 秒，然后抹掉（不写进格子，只是让学生看一眼） */
      tipEl.innerHTML = '看清了：<b class="cwPeekWord">' + word + '</b>';
      tipEl.className = 'cwTip';
      paintTag();
      paintPeek();
      if (peekTimer) clearTimeout(peekTimer);
      peekTimer = setTimeout(function () {
        tipEl.textContent = '再试着自己拼';
        tipEl.className = 'cwTip';
      }, 1000);
    }

    /* ══════════ 收尾 ══════════ */
    function finish() {
      done = true;
      if (timer) clearTimeout(timer);
      var sec = Math.floor((Date.now() - t0) / 1000);
      gridEl.classList.add('cwDone');
      keysEl.classList.add('cwDone');
      tipEl.innerHTML = '全部填对　' + sec + ' 秒' +
        (missCount ? '　改过 ' + missCount + ' 次' : '　一次没错') +
        (peekUsed ? '　看了 ' + peekUsed + ' 次' : '') +
        '<div class="cwAgain">换个难度再来</div>';
      tipEl.className = 'cwTip ok';
      var ag = tipEl.querySelector('.cwAgain');
      if (ag) ag.onclick = function () { done = true; showPick(); };
      if (ctx.stage) ctx.stage('填字猜谜 ' + lv.name);
      ctx.finish('✏️ 填字猜谜 ' + lv.name + ' ' + puzzle.words.length + ' 个词全对' +
        (missCount ? '　改过 ' + missCount + ' 次' : '　一次没错'));
    }

    /* ══════════ 开局：选难度 ══════════ */
    function showPick() {
      gridEl.style.gridTemplateColumns = 'repeat(3,1fr)';
      gridEl.innerHTML = LEVELS.map(function (L) {
        return '<div class="cwPick" data-lv="' + L.name + '">' +
          '<b>' + L.name + '</b>' +
          '<span class="cwPickSub">' + L.tip + '</span></div>';
      }).join('');
      Array.prototype.forEach.call(gridEl.querySelectorAll('.cwPick'), function (el) {
        el.onclick = function () {
          var L = LEVELS.filter(function (x) { return x.name === el.dataset.lv; })[0];
          start(L);
        };
      });
      clueEl.innerHTML = '';
      keysEl.innerHTML = '';
      curWordEl.textContent = '';
      peekEl.style.display = 'none';
      tagEl.textContent = '选难度';
      timeEl.textContent = '';
      tipEl.textContent = '';
      tipEl.className = 'cwTip';
    }

    function start(L) {
      lv = L;
      done = false; missCount = 0; peekUsed = 0;
      /* 挑战不给「看一眼」；不管排不排得出题，先把按钮状态定下来 */
      peekEl.style.display = L.peek > 0 ? '' : 'none';
      peekEl.disabled = false;
      curSlot = null; curPos = 0;
      gridEl.className = 'cwGrid';
      gridEl.style.gridTemplateColumns = '';
      clueEl.innerHTML = '';
      tipEl.textContent = '';
      tipEl.className = 'cwTip';

      puzzle = makePuzzle();
      if (!puzzle) {
        gridEl.innerHTML = '<div style="padding:6vmin;color:#ffb74d">' +
          '词库里凑不出 ' + L.need + ' 个词的交叉组合，换个难度试试</div>';
        return;
      }
      puzzle.words.forEach(function (it) { it.ok = false; });
      render();
      paintTag();
      t0 = Date.now();
      tick();
    }

    showPick();

    return {
      destroy: function () {
        done = true;
        if (timer) clearTimeout(timer);
        if (peekTimer) clearTimeout(peekTimer);
      },
      probe: function () {
        if (!puzzle) return { level: null, words: [] };
        var typed = {};
        Object.keys(cellEls).forEach(function (k) {
          var b = cellEls[k].querySelector('.cwLetter');
          if (b && b.textContent) typed[k] = b.textContent;
        });
        return {
          level: lv ? lv.name : null,
          W: puzzle.W, H: puzzle.H,
          cells: puzzle.cells,
          typed: typed,
          miss: missCount,
          peekUsed: peekUsed,
          words: puzzle.words.map(function (it) {
            return { w: it.w, trans: it.trans, r: it.r, c: it.c, dr: it.dr,
                     no: puzzle.nums[slotKey(it)] || 0,
                     key: it.r + ',' + it.c + ',' + it.dr,
                     ok: !!it.ok, cells: it.cellList.slice() };
          })
        };
      }
    };
  }
});
