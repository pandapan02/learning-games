/* ══════════ 玩法 14：填字（crossword）══════════
   题面只有中文释义 + 字母数，纯填，不用例句。

   格子怎么排的（这是这个玩法的核心）：
     1. 从同一个单元/词库里挑若干纯字母词
     2. 第一个词横着放
     3. 后面的词去找「已有字母」和「自己字母」相同的格子，竖着交叉放进去
        放的条件：交叉处字母必须一致；不交叉的格子四周不能贴着别的字母
        （否则会无意中拼出另一个词）
     4. 一轮下来放不进去的词就丢掉，只留有交叉的
     5. 最后把上下左右的空白行列全部裁掉

   交叉带来的东西：填错一个字母，另一行当场就不成词。
   这个反馈是题目结构给的，不是判错给的。

   没有失败：填错只是标红让你改，什么时候填完什么时候结束。
*/
LG.register({
  id: 'crossword',
  kind: 'word',   // 填完就结算，没有失败
  name: '填字猜谜', icon: '✏️',
  goal: '看中文意思把英文填进格子，横竖要能对上',
  subjects: ['en'],
  desc: '给中文和字母数，横竖交叉填英文；填错一个字母，另一行就对不上了',
  mount: function (root, ctx) {
    var NEED = 6;          /* 想放几个词 */
    var MIN_WORDS = 4;     /* 少于这个数就重排 */
    var TRY = 30;          /* 最多重试几轮 */

    var puzzle = null;     /* { W, H, cells, words } */
    var missCount = 0;
    var done = false;
    var t0 = 0;
    var timer = null;
    var inputEls = {};

    /* ══════════ 一、排格子 ══════════ */

    function canPlace(map, word, r0, c0, dr, dc) {
      var n = word.length;
      var crossings = 0;

      /* 词头前一个、词尾后一个格子必须是空的，否则会连成更长的词 */
      if (map[r0 - dr + ',' + (c0 - dc)] !== undefined) return -1;
      if (map[(r0 + dr * n) + ',' + (c0 + dc * n)] !== undefined) return -1;

      for (var k = 0; k < n; k++) {
        var r = r0 + dr * k, c = c0 + dc * k;
        var cur = map[r + ',' + c];
        if (cur !== undefined) {
          if (cur !== word.charAt(k)) return -1;
          crossings++;
        } else {
          /* 不交叉的格子：左右/上下不能贴字母 */
          var pr = dc, pc = dr;
          if (map[(r + pr) + ',' + (c + pc)] !== undefined) return -1;
          if (map[(r - pr) + ',' + (c - pc)] !== undefined) return -1;
        }
      }
      return crossings;
    }

    function layout(words) {
      var MAXSIDE = 10;        /* 排出来不超过 10×10，手机上才看得清 */
      var map = {};            /* "r,c" -> 字母 */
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
          var dr = pw.dr ? 0 : 1;      /* 跟已有的垂直 */
          var dc = pw.dr ? 1 : 0;
          for (var a = 0; a < pw.w.length; a++) {
            for (var b2 = 0; b2 < word.length; b2++) {
              if (pw.w.charAt(a) !== word.charAt(b2)) continue;
              /* 让 word 的第 b2 个字母落在 pw 的第 a 个字母上 */
              var baseR = pw.r + pw.dr * a;
              var baseC = pw.c + pw.dc * a;
              var r0 = baseR - dr * b2;
              var c0 = baseC - dc * b2;
              var n = canPlace(map, word, r0, c0, dr, dc);
              if (n <= 0) continue;

              var nMinR = Math.min(b.minR, r0);
              var nMaxR = Math.max(b.maxR, r0 + dr * (word.length - 1));
              var nMinC = Math.min(b.minC, c0);
              var nMaxC = Math.max(b.maxC, c0 + dc * (word.length - 1));
              var h = nMaxR - nMinR + 1;
              var wd = nMaxC - nMinC + 1;
              if (h > MAXSIDE || wd > MAXSIDE) continue;
              var area = h * wd;

              /* 面积优先：紧凑比多一处交叉重要，否则词会越走越远 */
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
        /* 放不进 10×10 就丢掉——只留有交叉且装得下的 */
      }

      if (placed.length < MIN_WORDS) return null;

      /* ── 去掉空白：算出实际边界再整体平移 ── */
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

      /* ── 编号：从左上往右下扫，哪个格子是单词开头就给号 ── */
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

      var bestP = null, bestScore = -1;
      var byWordCache = null;

      for (var t = 0; t < TRY; t++) {
        var bag = pool.slice();
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
        }
        bag.sort(function (a, b) { return b.name.length - a.name.length; });

        /* 长词最多 2 个当骨架；其余用短词，否则 10×10 装不下几个词 */
        var picked = [], longs = 0;
        for (var bi = 0; bi < bag.length && picked.length < NEED; bi++) {
          var L = bag[bi].name.length;
          if (L >= 7) {
            if (longs >= 2) continue;
            longs++;
          }
          picked.push(bag[bi]);
        }
        var words = picked.map(function (w) { return w.name.toLowerCase(); });
        var seen = {}, uniq = [];
        words.forEach(function (w) { if (!seen[w]) { seen[w] = 1; uniq.push(w); } });

        var p = layout(uniq);
        if (!p) continue;

        /* 词数优先，同词数看填充率（有字的格子占比越高越好看） */
        var filled = 0;
        for (var kk in p.cells) filled++;
        var score = p.words.length * 1000 + (filled / (p.W * p.H));

        if (score > bestScore) {
          bestScore = score;
          bestP = p;
          byWordCache = {};
          bag.forEach(function (w) { byWordCache[w.name.toLowerCase()] = w.trans[0]; });
        }
      }

      if (!bestP) return null;
      bestP.words.forEach(function (it) { it.trans = byWordCache[it.w] || ''; });
      return bestP;
    }

    /* ══════════ 二、画格子 ══════════ */

    root.innerHTML =
      '<div class="cwWrap">' +
        '<div class="cwHead"><span id="cwTag"></span><span id="cwTime"></span></div>' +
        '<div id="cwGrid" class="cwGrid"></div>' +
        '<div id="cwClues" class="cwClues"></div>' +
        '<div id="cwTip" class="cwTip"></div>' +
      '</div>';

    var gridEl = root.querySelector('#cwGrid');
    var clueEl = root.querySelector('#cwClues');
    var tipEl = root.querySelector('#cwTip');
    var tagEl = root.querySelector('#cwTag');
    var timeEl = root.querySelector('#cwTime');

    function tick() {
      if (done) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      timeEl.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      timer = setTimeout(tick, 500);
    }

    function paintTag() {
      var okCount = 0;
      puzzle.words.forEach(function (it) { if (it.ok) okCount++; });
      tagEl.textContent = '✏️ 填对 ' + okCount + '/' + puzzle.words.length +
        (missCount ? '　改 ' + missCount + ' 次' : '');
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
              '<input class="cwIn" maxlength="1" autocomplete="off" ' +
              'autocorrect="off" autocapitalize="off" spellcheck="false"></div>';
          }
        }
      }
      gridEl.innerHTML = html;

      inputEls = {};
      Array.prototype.forEach.call(gridEl.querySelectorAll('.cwIn'), function (inp) {
        var key = inp.parentNode.dataset.k;
        inputEls[key] = inp;
        inp.addEventListener('input', function () {
          var v = inp.value.replace(/[^A-Za-z]/g, '').slice(-1).toLowerCase();
          inp.value = v;
          checkWords();
        });
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Backspace' && !inp.value) {
            /* 空格退格：回到前一个格子 */
            e.preventDefault();
            var prev = inp.parentNode.previousElementSibling;
            while (prev && !prev.querySelector('.cwIn')) prev = prev.previousElementSibling;
            var pi = prev && prev.querySelector('.cwIn');
            if (pi) { pi.focus(); pi.value = ''; checkWords(); }
          }
        });
      });

      /* 线索：横向一批、纵向一批，各自按编号排 */
      function clueList(dir, title) {
        var list = puzzle.words.filter(function (it) { return it.dr === dir; });
        list.sort(function (a, b) {
          return (puzzle.nums[a.r + ',' + a.c] || 0) - (puzzle.nums[b.r + ',' + b.c] || 0);
        });
        if (!list.length) return '';
        return '<div class="cwClueGroup"><b>' + title + '</b>' + list.map(function (it) {
          var no = puzzle.nums[it.r + ',' + it.c] || '·';
          return '<div class="cwClue" data-k="' + it.r + ',' + it.c + '">' +
            '<span class="cwNo">' + no + '</span>' +
            '<span class="cwMean">' + it.trans + '</span>' +
            '<span class="cwLen">' + it.w.length + ' 字母</span></div>';
        }).join('') + '</div>';
      }
      clueEl.innerHTML = clueList(0, '横向 →') + clueList(1, '纵向 ↓');

      /* 点线索 → 光标跳到那个词第一格 */
      Array.prototype.forEach.call(clueEl.querySelectorAll('.cwClue'), function (el) {
        el.onclick = function () {
          var first = inputEls[el.dataset.k];
          if (first) first.focus();
        };
      });
    }

    /* ══════════ 三、判对错 ══════════ */

    function checkWords() {
      if (done) return;
      var allOk = true;

      puzzle.words.forEach(function (it) {
        if (it.ok) return;
        var letters = it.cellList.map(function (k) {
          var el = inputEls[k];
          return el ? el.value.toLowerCase() : '';
        });
        if (letters.indexOf('') >= 0) { allOk = false; return; }

        var filled = letters.join('');
        if (filled === it.w) {
          it.ok = true;
          it.cellList.forEach(function (k) {
            var el = inputEls[k];
            if (el) { el.classList.add('cwOk'); el.readOnly = true; }
          });
          ctx.onResult(it.w, true, it.w.length >= 6 ? 2 : 1);
          tipEl.textContent = it.w + '　' + it.trans;
          tipEl.className = 'cwTip ok';
        } else {
          allOk = false;
          missCount++;
          it.cellList.forEach(function (k) {
            var el = inputEls[k];
            if (el && !el.readOnly) {
              el.classList.add('cwBad');
              setTimeout(function () { el.classList.remove('cwBad'); }, 500);
            }
          });
        }
      });

      paintTag();
      if (allOk) finish();
    }

    function finish() {
      done = true;
      if (timer) clearTimeout(timer);
      var sec = Math.floor((Date.now() - t0) / 1000);
      gridEl.classList.add('cwDone');
      tipEl.textContent = '全部填对　' + sec + ' 秒' + (missCount ? '　改过 ' + missCount + ' 次' : '');
      tipEl.className = 'cwTip ok';
      if (ctx.stage) ctx.stage('填字猜谜 ' + puzzle.words.length + ' 个词');
      ctx.finish('✏️ 填字猜谜 ' + puzzle.words.length + ' 个词全对' +
        (missCount ? '　改过 ' + missCount + ' 次' : '　一次没错'));
    }

    /* ══════════ 开局 ══════════ */
    puzzle = makePuzzle();
    if (!puzzle) {
      root.querySelector('#cwGrid').innerHTML =
        '<div style="padding:6vmin;color:#ffb74d">词库里凑不出能交叉的组合，换一个单元试试</div>';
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
      },
      /* 只读状态：自测用，能拿到每格答案和每个词 */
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
