/* ══════════ 玩法 13：字母找词（Word Search）══════════
   8×8 字母矩阵里埋 6 个教材单词，手指划过去，划对就消掉，同时弹出中文。

   和现有 12 个玩法的区别：那 12 个都是「看一个词、答一道题」，
   这个要在**空间里找**——练的是拼写识别，不是词义回忆。

   没有失败：找完就结算，记录用时和找到数。小学生练习不该有挫败感。

   方向只做四个（右、下、右下、右上），够用且判定简单。
   词长 3–8，太短没意思，太长排不进 8×8。
*/
LG.register({
  id: 'wordfind',
  kind: 'word',   // 找完就结算，没有失败
  name: '字母找词', icon: '🔍',
  goal: '在一堆字母里把学过的单词找出来，看形状就能认出拼写',
  subjects: ['en'],
  desc: '8×8 字母矩阵里埋着 6 个单词，横着、竖着、斜着，划出来就消掉',
  mount: function (root, ctx) {
    var SIZE = 8;          /* 8×8 */
    var NEED = 6;          /* 一局找 6 个词 */
    var DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1]];   /* 右 下 右下 右上 */

    var grid = [];         /* SIZE*SIZE 个字母 */
    var placed = [];       /* 埋进去的词 */
    var found = 0;
    var t0 = 0;
    var dragging = false;
    var startCell = -1;
    var path = [];
    var done = false;

    /* ── 准备词 ── */
    function candidates(dict) {
      var out = [];
      var seen = {};
      for (var i = 0; i < dict.length; i++) {
        var n = dict[i] && dict[i].name;
        if (typeof n !== 'string') continue;
        if (!/^[A-Za-z]{3,8}$/.test(n)) continue;
        var k = n.toLowerCase();
        if (seen[k]) continue;
        seen[k] = 1;
        out.push(dict[i]);
      }
      return out;
    }

    function shuffle(a, rnd) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor((rnd ? rnd() : Math.random()) * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function at(r, c) { return (r < 0 || c < 0 || r >= SIZE || c >= SIZE) ? -1 : r * SIZE + c; }

    /* 把一个词放进矩阵。放不下返回 false */
    function tryPlace(word, dirs) {
      var ds = shuffle(dirs.slice());
      for (var di = 0; di < ds.length; di++) {
        var dr = ds[di][0], dc = ds[di][1];
        var spots = [];
        for (var r = 0; r < SIZE; r++) {
          for (var c = 0; c < SIZE; c++) {
            var endR = r + dr * (word.length - 1);
            var endC = c + dc * (word.length - 1);
            if (at(endR, endC) < 0) continue;
            var ok = true;
            for (var k = 0; k < word.length; k++) {
              var idx = at(r + dr * k, c + dc * k);
              var cur = grid[idx];
              if (cur && cur !== word.charAt(k)) { ok = false; break; }
            }
            if (ok) spots.push([r, c]);
          }
        }
        if (!spots.length) continue;
        var pick = spots[Math.floor(Math.random() * spots.length)];
        var cells = [];
        for (var m = 0; m < word.length; m++) {
          var ci = at(pick[0] + dr * m, pick[1] + dc * m);
          grid[ci] = word.charAt(m);
          cells.push(ci);
        }
        return cells;
      }
      return null;
    }

    function build() {
      var pool = candidates(ctx.dict);
      if (pool.length < NEED) return false;

      for (var attempt = 0; attempt < 8; attempt++) {
        grid = new Array(SIZE * SIZE).fill('');
        placed = [];
        shuffle(pool.slice());
        var ok = true;
        for (var i = 0; i < Math.min(NEED, pool.length); i++) {
          var w = pool[i].name;
          var cells = tryPlace(w, DIRS);
          if (!cells) { ok = false; break; }
          placed.push({ word: w, trans: (pool[i].trans && pool[i].trans[0]) || '', cells: cells, hit: false });
        }
        if (ok) break;
      }
      if (placed.length < 3) return false;

      /* 空格子填随机字母：用这些词里出现过的字母，看起来才自然 */
      var bag = 'abcdefghijklmnopqrstuvwxyz'.split('');
      for (var g = 0; g < grid.length; g++) {
        if (!grid[g]) grid[g] = bag[Math.floor(Math.random() * bag.length)];
      }
      return true;
    }

    root.innerHTML =
      '<div class="wfWrap">' +
        '<div class="wfHead"><span id="wfTag"></span><span id="wfTime"></span></div>' +
        '<div id="wfGrid" class="wfGrid"></div>' +
        '<div id="wfFound" class="wfFound"></div>' +
        '<div id="wfTip" class="wfTip"></div>' +
      '</div>';

    var gridEl = root.querySelector('#wfGrid');
    var tagEl = root.querySelector('#wfTag');
    var timeEl = root.querySelector('#wfTime');
    var foundEl = root.querySelector('#wfFound');
    var tipEl = root.querySelector('#wfTip');

    function paintGrid() {
      gridEl.innerHTML = grid.map(function (ch, i) {
        return '<div class="wfCell" data-i="' + i + '">' + ch + '</div>';
      }).join('');
    }

    function paintTag() {
      tagEl.textContent = '🔍 找到 ' + found + '/' + placed.length;
    }

    function paintFound() {
      /* 已找到的词列在下面，带中文——这就是教学闭环 */
      foundEl.innerHTML = placed.map(function (p) {
        return p.hit
          ? '<span class="wfWord ok">' + p.word + '　' + p.trans + '</span>'
          : '<span class="wfWord">' + new Array(p.word.length + 1).join('·') + '</span>';
      }).join('');
    }

    function tick() {
      if (done) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      timeEl.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      setTimeout(tick, 500);
    }

    /* ── 触摸/鼠标 → 格子坐标 ── */
    function cellFromPoint(x, y) {
      var r = gridEl.getBoundingClientRect();
      if (!r.width || !r.height) return -1;
      var cw = r.width / SIZE, ch = r.height / SIZE;
      var c = Math.floor((x - r.left) / cw);
      var rr = Math.floor((y - r.top) / ch);
      if (c < 0 || rr < 0 || c >= SIZE || rr >= SIZE) return -1;
      return rr * SIZE + c;
    }

    function paintPath() {
      Array.prototype.forEach.call(gridEl.children, function (el) {
        el.classList.remove('sel');
      });
      path.forEach(function (i) {
        var el = gridEl.children[i];
        if (el) el.classList.add('sel');
      });
    }

    /* 从起点连到当前格：必须同排、同列或同斜线 */
    function buildPath(start, cur) {
      var sr = Math.floor(start / SIZE), sc = start % SIZE;
      var cr = Math.floor(cur / SIZE), cc = cur % SIZE;
      var dr = cr - sr, dc = cc - sc;
      var len = Math.max(Math.abs(dr), Math.abs(dc));
      if (!len) return [start];
      if (dr && dc && Math.abs(dr) !== Math.abs(dc)) return null;   /* 不成直线 */
      var stepR = dr / len, stepC = dc / len;
      var out = [];
      for (var k = 0; k <= len; k++) {
        out.push(at(sr + stepR * k, sc + stepC * k));
      }
      return out;
    }

    function onDown(e) {
      if (done) return;
      var p = e.touches ? e.touches[0] : e;
      var i = cellFromPoint(p.clientX, p.clientY);
      if (i < 0) return;
      dragging = true;
      startCell = i;
      path = [i];
      paintPath();
      if (e.cancelable) e.preventDefault();
    }

    function onMove(e) {
      if (!dragging || done) return;
      var p = e.touches ? e.touches[0] : e;
      var i = cellFromPoint(p.clientX, p.clientY);
      if (i < 0) return;
      var np = buildPath(startCell, i);
      if (!np) return;
      path = np;
      paintPath();
      if (e.cancelable) e.preventDefault();
    }

    function onUp() {
      if (!dragging || done) return;
      dragging = false;
      /* 先清掉所有高亮，免得失败的那次留下残留 */
      Array.prototype.forEach.call(gridEl.children, function (el) { el.classList.remove('sel'); });
      var word = path.map(function (i) { return grid[i]; }).join('');
      var rev = word.split('').reverse().join('');
      var hit = null;
      for (var i = 0; i < placed.length; i++) {
        if (placed[i].hit) continue;
        var w = placed[i].word;
        if (word.toLowerCase() === w.toLowerCase() || rev.toLowerCase() === w.toLowerCase()) {
          hit = placed[i];
          break;
        }
      }
      if (hit) {
        hit.hit = true;
        found++;
        hit.cells.forEach(function (ci) {
          var el = gridEl.children[ci];
          if (el) { el.classList.remove('sel'); el.classList.add('hit'); }
        });
        ctx.onResult(hit.word, true, hit.word.length >= 6 ? 2 : 1);
        tipEl.textContent = hit.word + '　' + hit.trans;
        tipEl.className = 'wfTip ok';
        paintTag();
        paintFound();
        if (found >= placed.length) return endRound();
        setTimeout(function () { tipEl.textContent = ''; tipEl.className = 'wfTip'; }, 1400);
      } else {
        Array.prototype.forEach.call(gridEl.children, function (el) { el.classList.remove('sel'); });
        if (word.length >= 3) {
          tipEl.textContent = word + ' 不是要的词';
          tipEl.className = 'wfTip bad';
          setTimeout(function () { tipEl.textContent = ''; tipEl.className = 'wfTip'; }, 900);
        }
      }
      path = [];
    }

    function endRound() {
      done = true;
      var sec = Math.floor((Date.now() - t0) / 1000);
      gridEl.style.opacity = '.5';
      tipEl.textContent = '全部找到　用时 ' + sec + ' 秒';
      tipEl.className = 'wfTip ok';
      if (ctx.stage) ctx.stage('字母找词 ' + placed.length + '/' + placed.length);
      ctx.finish('🔍 字母找词 ' + placed.length + '/' + placed.length + '　用时 ' + sec + ' 秒');
    }

    /* ── 开局 ── */
    if (!build()) {
      root.querySelector('#wfGrid').innerHTML =
        '<div style="padding:6vmin;color:#ffb74d">词库里字母词不够，凑不出一局</div>';
      return { destroy: function () {} };
    }
    paintGrid();
    paintTag();
    paintFound();
    t0 = Date.now();
    tick();

    gridEl.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    gridEl.addEventListener('touchstart', onDown, { passive: false });
    gridEl.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    window.addEventListener('touchcancel', onUp);

    return {
      destroy: function () {
        done = true;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        window.removeEventListener('touchend', onUp);
        window.removeEventListener('touchcancel', onUp);
      },
      /* 只读状态：给自测和真机 Console 排查用 */
      probe: function () {
        return {
          found: found,
          placed: placed.map(function (p) {
            return { word: p.word, cells: p.cells.slice(), hit: p.hit };
          })
        };
      }
    };
  }
});
