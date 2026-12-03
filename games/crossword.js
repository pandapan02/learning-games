/* ══════════ 玩法 14：填字猜谜（拖词版）══════════
   上一版是「一格一格敲字母」，对小学生太难了。
   这一版把单词本身给出来，改成【把词放到对应的格子里】：

     下面一排词卡（打乱），上面是交叉的格子
     看线索的中文 → 认出哪个英文是它 → 放到那一行/那一列

   难点从「拼写」变成「中英对应」，拼写不再拦人。
   交叉还在：放错位置进不去，学生得自己按中文线索找对行。

   两种操作都支持：
     点词卡 → 再点那一行的开头
     按住词卡拖到格子上松手
   手机上一次点选比拖稳，所以点选是主路径，拖动是顺手加的。

   没有失败：放错只闪红、不扣命，放完就结算。
*/
LG.register({
  id: 'crossword',
  kind: 'word',
  name: '填字猜谜', icon: '✏️',
  goal: '看中文意思，把英文词放到对应的那一行或那一列',
  subjects: ['en'],
  desc: '给中文线索和一堆英文词卡，把词放到对的格子里；横竖交叉，放错进不去',
  mount: function (root, ctx) {
    var NEED = 6;
    var MIN_WORDS = 4;
    var TRY = 30;

    var puzzle = null;
    var missCount = 0;
    var done = false;
    var t0 = 0;
    var timer = null;
    var selWord = null;
    var selSlot = null;
    var cellEls = {};
    var wordEls = {};
    var dragged = false;
    var ghost = null;

    /* ══════════ 一、排格子（沿用已验证的算法）══════════ */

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

    function layout(words) {
      var MAXSIDE = 10;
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
          w.trans && w.trans[0];
      });
      if (pool.length < MIN_WORDS) return null;

      var bestP = null, bestScore = -1, byWord = null;
      for (var t = 0; t < TRY; t++) {
        var bag = pool.slice();
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
        }
        bag.sort(function (a, b) { return b.name.length - a.name.length; });

        /* 长词最多 2 个，其余用短词，否则 10×10 装不下几个 */
        var picked = [], longs = 0;
        for (var bi = 0; bi < bag.length && picked.length < NEED; bi++) {
          var L = bag[bi].name.length;
          if (L >= 7) { if (longs >= 2) continue; longs++; }
          picked.push(bag[bi]);
        }
        var words = picked.map(function (w) { return w.name.toLowerCase(); });
        var seen = {}, uniq = [];
        words.forEach(function (w) { if (!seen[w]) { seen[w] = 1; uniq.push(w); } });

        var p = layout(uniq);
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
        '<div class="cwPoolWrap"><div class="cwPoolTitle">把词放到对应的格子里 ↓</div>' +
          '<div id="cwPool" class="cwPool"></div></div>' +
        '<div id="cwTip" class="cwTip"></div>' +
      '</div>';

    var gridEl = root.querySelector('#cwGrid');
    var clueEl = root.querySelector('#cwClues');
    var poolEl = root.querySelector('#cwPool');
    var tipEl = root.querySelector('#cwTip');
    var tagEl = root.querySelector('#cwTag');
    var timeEl = root.querySelector('#cwTime');

    function tick() {
      if (done) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      timeEl.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      timer = setTimeout(tick, 500);
    }

    function slotKey(it) { return it.r + ',' + it.c; }

    function paintTag() {
      var ok = puzzle.words.filter(function (w) { return w.ok; }).length;
      tagEl.textContent = '✏️ 放好 ' + ok + '/' + puzzle.words.length +
        (missCount ? '　放错 ' + missCount + ' 次' : '');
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

      function group(dir, title) {
        var list = puzzle.words.filter(function (it) { return it.dr === dir; });
        list.sort(function (a, b) {
          return (puzzle.nums[slotKey(a)] || 0) - (puzzle.nums[slotKey(b)] || 0);
        });
        if (!list.length) return '';
        return '<div class="cwClueGroup"><b>' + title + '</b>' + list.map(function (it) {
          var no = puzzle.nums[slotKey(it)] || '·';
          return '<div class="cwClue" data-no="' + no + '">' +
            '<span class="cwNo">' + no + '</span>' +
            '<span class="cwMean">' + it.trans + '</span>' +
            '<span class="cwLen">' + it.w.length + ' 字母</span></div>';
        }).join('') + '</div>';
      }
      clueEl.innerHTML = group(0, '横向 →') + group(1, '纵向 ↓');

      Array.prototype.forEach.call(clueEl.querySelectorAll('.cwClue'), function (el) {
        el.onclick = function () {
          var no = el.dataset.no;
          var it = puzzle.words.filter(function (w) {
            return String(puzzle.nums[slotKey(w)]) === no && !w.ok;
          })[0];
          if (it) { selSlot = it; paintSel(); }
        };
      });

      /* 词卡：打乱，只给英文 */
      var cards = puzzle.words.map(function (it) { return it.w; });
      for (var i = cards.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = cards[i]; cards[i] = cards[j]; cards[j] = t;
      }
      poolEl.innerHTML = cards.map(function (w) {
        return '<div class="cwWordCard" data-w="' + w + '">' + w + '</div>';
      }).join('');

      wordEls = {};
      Array.prototype.forEach.call(poolEl.querySelectorAll('.cwWordCard'), function (el) {
        wordEls[el.dataset.w] = el;
        el.addEventListener('pointerdown', function (e) {
          startDrag(e, el.dataset.w);
        });
        el.onclick = function () {
          if (dragged) { dragged = false; return; }
          tapWord(el.dataset.w);
        };
      });
    }

    /* ══════════ 三、选中与放置 ══════════ */

    function paintSel() {
      Array.prototype.forEach.call(gridEl.querySelectorAll('.cwCell'), function (el) {
        el.classList.remove('cwSel');
      });
      Array.prototype.forEach.call(poolEl.querySelectorAll('.cwWordCard'), function (el) {
        el.classList.remove('cwWordSel');
      });
      if (selSlot) {
        selSlot.cellList.forEach(function (k) {
          if (cellEls[k]) cellEls[k].classList.add('cwSel');
        });
      }
      if (selWord && wordEls[selWord]) wordEls[selWord].classList.add('cwWordSel');
    }

    function tapCell(k) {
      if (done) return;
      var cands = puzzle.words.filter(function (it) {
        return slotKey(it) === k && !it.ok;
      });
      if (!cands.length) return;
      selSlot = cands[0];
      paintSel();
      if (selWord) { tryPlace(selWord); return; }
      tipEl.textContent = '选中了这一行，再点下面的词卡';
      tipEl.className = 'cwTip';
    }

    function tapWord(w) {
      if (done) return;
      var it = puzzle.words.filter(function (x) { return x.w === w && !x.ok; })[0];
      if (!it) return;
      selWord = w;
      paintSel();
      if (selSlot) { tryPlace(w); return; }
      tipEl.textContent = '选了「' + w + '」→ 点它该去的那一格';
      tipEl.className = 'cwTip';
    }

    function tryPlace(w) {
      if (!selSlot) return;
      var slot = selSlot;

      if (slot.w !== w) {
        missCount++;
        slot.cellList.forEach(function (k) {
          var el = cellEls[k];
          if (el) {
            el.classList.add('cwMiss');
            setTimeout(function () { el.classList.remove('cwMiss'); }, 520);
          }
        });
        if (wordEls[w]) {
          wordEls[w].classList.add('cwWordBad');
          setTimeout(function () {
            if (wordEls[w]) wordEls[w].classList.remove('cwWordBad');
          }, 520);
        }
        tipEl.textContent = '这个位置不是「' + w + '」，再看看中文线索';
        tipEl.className = 'cwTip bad';
        selWord = null;
        paintSel();
        paintTag();
        return;
      }

      slot.ok = true;
      slot.w.split('').forEach(function (ch, i) {
        var el = cellEls[slot.cellList[i]];
        if (el) {
          el.classList.add('cwFilled');
          var b = el.querySelector('.cwLetter');
          if (b) b.textContent = ch;
        }
      });
      if (wordEls[w]) wordEls[w].classList.add('cwWordUsed');
      ctx.onResult(w, true, w.length >= 6 ? 2 : 1);
      tipEl.textContent = w + '　' + slot.trans;
      tipEl.className = 'cwTip ok';
      selWord = null;
      selSlot = null;
      paintSel();
      paintTag();

      if (puzzle.words.every(function (x) { return x.ok; })) finish();
    }

    /* ══════════ 四、拖动 ══════════ */

    function startDrag(e, w) {
      if (done) return;
      var it = puzzle.words.filter(function (x) { return x.w === w && !x.ok; })[0];
      if (!it) return;

      dragged = false;
      var sx = e.clientX, sy = e.clientY;

      function onMove(ev) {
        if (ev.cancelable) ev.preventDefault();
        if (!dragged) {
          if (Math.abs(ev.clientX - sx) < 8 && Math.abs(ev.clientY - sy) < 8) return;
          dragged = true;
          selWord = w;
          ghost = document.createElement('div');
          ghost.className = 'cwGhost';
          ghost.textContent = w;
          document.body.appendChild(ghost);
          paintSel();
        }
        ghost.style.left = (ev.clientX - 30) + 'px';
        ghost.style.top = (ev.clientY - 18) + 'px';
      }

      function onUp(ev) {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        ghost = null;
        if (!dragged) { return; }

        var target = document.elementFromPoint(ev.clientX, ev.clientY);
        var cell = target && target.closest ? target.closest('.cwCell[data-k]') : null;
        if (cell) {
          var k = cell.dataset.k;
          var cands = puzzle.words.filter(function (x) {
            return slotKey(x) === k && !x.ok;
          });
          if (cands.length) {
            selSlot = cands[0];
          } else {
            var owner = puzzle.words.filter(function (x) {
              return !x.ok && x.cellList.indexOf(k) >= 0;
            })[0];
            if (owner) selSlot = owner;
          }
          if (selSlot) tryPlace(w);
        }
        setTimeout(function () { dragged = false; }, 60);
      }

      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
    }

    /* ══════════ 收尾 ══════════ */
    function finish() {
      done = true;
      if (timer) clearTimeout(timer);
      var sec = Math.floor((Date.now() - t0) / 1000);
      gridEl.classList.add('cwDone');
      poolEl.classList.add('cwDone');
      tipEl.textContent = '全部放对　' + sec + ' 秒' +
        (missCount ? '　放错 ' + missCount + ' 次' : '　一次没错');
      tipEl.className = 'cwTip ok';
      if (ctx.stage) ctx.stage('填字猜谜 ' + puzzle.words.length + ' 个词');
      ctx.finish('✏️ 填字猜谜 ' + puzzle.words.length + ' 个词全对' +
        (missCount ? '　放错 ' + missCount + ' 次' : '　一次没错'));
    }

    /* ══════════ 开局 ══════════ */
    puzzle = makePuzzle();
    if (!puzzle) {
      root.querySelector('#cwGrid').innerHTML =
        '<div style="padding:6vmin;color:#ffb74d">词库里凑不出能交叉的组合</div>';
      return { destroy: function () {} };
    }
    puzzle.words.forEach(function (it) { it.ok = false; });
    render();
    paintTag();
    t0 = Date.now();
    tick();

    return {
      destroy: function () {
        done = true;
        if (timer) clearTimeout(timer);
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      },
      probe: function () {
        return {
          W: puzzle.W, H: puzzle.H,
          cells: puzzle.cells,
          miss: missCount,
          words: puzzle.words.map(function (it) {
            return { w: it.w, trans: it.trans, r: it.r, c: it.c, dr: it.dr, ok: !!it.ok };
          })
        };
      }
    };
  }
});
