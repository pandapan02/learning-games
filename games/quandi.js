/* ══════════ 玩法：单词圈地（答题 + Dots & Boxes）══════════
  借「答题圈地王」的骨架，把题目换成本仓库的词库。

  规则：
    · 3×3 格（4×4 个点），外圈 12 条边预先画好，内边 12 条是空的
    · 红蓝两队轮流答题；答对能画一条边，答错只换队、不画
    · 谁补上某格最后一条边 → 这格归谁，得 1 分
    · 占格之后也换队；一笔可能同时封住两格
    · 9 格占满 → 比格数

  圈地为什么好玩：答对只给你「画笔」，画哪条边不送人是第二层思考。
  （原版还有「试试不送分」「试试一笔占两格」两个教学挑战，这里没做）

  单词适配：题目沿用本仓库的快判题型 —— 看词选义 / 看义选词，
  选项从 ctx.dict 里抽，跟 pvz 用的是同一套生成思路。

  「全班选边」：答对后棋盘上会出现 1 / 2 号两条候选边，
  全班伸手指投票，老师点数字；也可以直接点任意虚线（自由连边）。
*/
LG.register({
  id: 'quandi',
  kind: 'game',
  name: '圈地',
  icon: '🏁',
  goal: '答对拿一笔，补上最后一条边就占下这格',
  desc: '红蓝两队轮流答题：答对画一条边、答错换队；谁补上某格最后一条边，这格归谁。9 格占完比格数',
  subjects: ['en'],

  mount: function (root, ctx) {
    var NB = 3;                 /* 3×3 格 */
    var RED = '#ff5c6c', BLUE = '#5bb8ff';

    var edges = {};             /* 'h-r-c' / 'v-r-c' → 0|1（谁画的） */
    var boxes = [];             /* NB×NB → -1 或 0|1 */
    var turn = 0;               /* 0 红 1 蓝 */
    var scores = [0, 0];
    var phase = 'ask';          /* ask | draw | done */
    var cur = null, qtype = 'choice', rightT = '';
    var cands = [];             /* 候选边 key（全班选边） */
    var done = false, busy = false;
    var answered = 0, right = 0;

    root.innerHTML =
      '<div id="qdRoot" data-phase="ask" style="display:flex;flex-direction:column;height:100%;' +
        'width:100%;gap:.5vmin;align-items:center;padding:0 1vmin .6vmin;box-sizing:border-box">' +
        '<div id="qdTop" style="flex:0 0 auto;width:100%;text-align:center;font-size:2.8vmin;' +
          'font-weight:900;color:#cfd8e3"></div>' +
        '<div id="qdQuiz" style="flex:0 0 auto;width:100%;text-align:center"></div>' +
        '<div id="qdTip" style="flex:0 0 auto;font-size:2.3vmin;color:#8794a7;min-height:3.2vmin;' +
          'text-align:center"></div>' +
        '<div id="qdBoard" style="flex:1 1 auto;width:100%;min-height:0;display:flex;' +
          'justify-content:center;align-items:center"></div>' +
      '</div>';

    var elRoot = root.querySelector('#qdRoot');
    var elTop = root.querySelector('#qdTop');
    var elQuiz = root.querySelector('#qdQuiz');
    var elTip = root.querySelector('#qdTip');
    var elBoard = root.querySelector('#qdBoard');

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function edgeKey(t, r, c) { return t + '-' + r + '-' + c; }
    function isOuter(t, r, c) {
      return t === 'h' ? (r === 0 || r === NB) : (c === 0 || c === NB);
    }
    function isDrawn(t, r, c) {
      if (isOuter(t, r, c)) return true;
      return edges[edgeKey(t, r, c)] !== undefined;
    }
    function boxFull(br, bc) {
      return isDrawn('h', br, bc) && isDrawn('h', br + 1, bc) &&
             isDrawn('v', br, bc) && isDrawn('v', br, bc + 1);
    }
    function allDone() {
      for (var r = 0; r < NB; r++) for (var c = 0; c < NB; c++) {
        if (boxes[r][c] < 0) return false;
      }
      return true;
    }

    function newBoard() {
      edges = {};
      boxes = [];
      for (var r = 0; r < NB; r++) {
        boxes[r] = [];
        for (var c = 0; c < NB; c++) boxes[r][c] = -1;
      }
      turn = 0; scores = [0, 0];
      phase = 'ask'; done = false; busy = false;
      answered = 0; right = 0; cands = [];
    }

    /* ── 占格判定：一条边最多相邻两格 ── */
    function claimBoxes(t, r, c) {
      var list = [];
      if (t === 'h') {
        if (r - 1 >= 0) list.push([r - 1, c]);
        if (r < NB) list.push([r, c]);
      } else {
        if (c - 1 >= 0) list.push([r, c - 1]);
        if (c < NB) list.push([r, c]);
      }
      var got = 0;
      list.forEach(function (b) {
        var br = b[0], bc = b[1];
        if (br < 0 || br >= NB || bc < 0 || bc >= NB) return;
        if (boxes[br][bc] !== -1) return;
        if (boxFull(br, bc)) { boxes[br][bc] = turn; scores[turn]++; got++; }
      });
      return got;
    }

    /* ── 画棋盘（SVG） ── */
    function midOf(k) {
      var p = k.split('-'), t = p[0], r = +p[1], c = +p[2];
      if (t === 'h') return [20 + (c + .5) * 90, 20 + r * 90];
      return [20 + c * 90, 20 + (r + .5) * 90];
    }

    function edgeSvg(t, r, c) {
      var x1 = 20 + c * 90, y1 = 20 + r * 90;
      var x2 = t === 'h' ? x1 + 90 : x1, y2 = t === 'h' ? y1 : y1 + 90;
      if (isOuter(t, r, c)) {
        return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
          '" stroke="#5c6b7a" stroke-width="5" stroke-linecap="round"/>';
      }
      var k = edgeKey(t, r, c);
      if (edges[k] !== undefined) {
        var col = edges[k] === 0 ? RED : BLUE;
        return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
          '" stroke="' + col + '" stroke-width="7" stroke-linecap="round"/>';
      }
      var click = (phase === 'draw' && !done);
      return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
        '" stroke="#46586c" stroke-width="' + (click ? 9 : 4) + '" stroke-dasharray="5 7" ' +
        'stroke-linecap="round"' + (click ? ' data-k="' + k + '" style="cursor:pointer"' : '') + '/>';
    }

    function renderBoard() {
      var s = '<svg viewBox="0 0 320 320" preserveAspectRatio="xMidYMid meet" ' +
        'style="width:100%;height:100%;display:block">';
      var br, bc, r, c;
      for (br = 0; br < NB; br++) {
        for (bc = 0; bc < NB; bc++) {
          if (boxes[br][bc] < 0) continue;
          s += '<rect x="' + (20 + bc * 90) + '" y="' + (20 + br * 90) + '" width="90" height="90" fill="' +
            (boxes[br][bc] === 0 ? RED : BLUE) + '" opacity="0.18"/>';
        }
      }
      for (r = 0; r <= NB; r++) for (c = 0; c < NB; c++) s += edgeSvg('h', r, c);
      for (r = 0; r < NB; r++) for (c = 0; c <= NB; c++) s += edgeSvg('v', r, c);
      for (r = 0; r <= NB; r++) for (c = 0; c <= NB; c++) {
        s += '<circle cx="' + (20 + c * 90) + '" cy="' + (20 + r * 90) + '" r="5" fill="#9fb3c8"/>';
      }
      cands.forEach(function (k, i) {
        var m = midOf(k);
        s += '<text x="' + m[0] + '" y="' + (m[1] - 10) + '" text-anchor="middle" font-size="30" ' +
          'font-weight="900" fill="#ffc857">' + (i + 1) + '</text>';
      });
      s += '</svg>';
      elBoard.innerHTML = s;
      Array.prototype.forEach.call(elBoard.querySelectorAll('[data-k]'), function (el) {
        el.onclick = function () { drawEdge(el.getAttribute('data-k')); };
      });
    }

    function renderTop() {
      elTop.innerHTML =
        '<span style="color:' + RED + '">红队 ' + scores[0] + '</span>' +
        '　:　' +
        '<span style="color:' + BLUE + '">蓝队 ' + scores[1] + '</span>' +
        '　　<span style="font-size:2.2vmin;color:#8794a7">轮到 ' +
        (turn === 0 ? '红队' : '蓝队') + '</span>';
    }

    function setTip(txt, color) {
      elTip.textContent = txt || '';
      elTip.style.color = color || '#8794a7';
    }

    /* ── 出题：看词选义 / 看义选词 ── */
    function nextQ() {
      if (done) return;
      phase = 'ask';
      elRoot.setAttribute('data-phase', 'ask');
      cands = [];
      var d = (ctx.dict || []).filter(function (w) { return w.trans && w.trans.length; });
      if (!d.length) { elQuiz.textContent = '没有词库'; return; }
      cur = d[Math.random() * d.length | 0];
      qtype = Math.random() < .5 ? 'choice' : 'reverse';
      var opts = [], prompt = '';
      if (qtype === 'choice') {
        rightT = cur.trans[0];
        prompt = cur.name;
        var others = d.filter(function (x) { return x.trans[0] !== rightT; });
        opts = [rightT];
        while (opts.length < 4 && others.length) {
          opts.push(others.splice(Math.random() * others.length | 0, 1)[0].trans[0]);
        }
      } else {
        rightT = cur.name;
        prompt = cur.trans[0];
        var pool = d.filter(function (x) { return x.name !== rightT; });
        opts = [rightT];
        while (opts.length < 4 && pool.length) {
          opts.push(pool.splice(Math.random() * pool.length | 0, 1)[0].name);
        }
      }
      while (opts.length < 4) opts.push('—');
      opts = shuffle(opts);
      elQuiz.innerHTML =
        '<div style="font-size:3.2vmin;font-weight:900;color:#eef3f9;line-height:1.2;' +
          'min-height:4.4vmin;display:flex;align-items:center;justify-content:center">' +
          prompt + '</div>' +
        '<div id="qdOpts" style="display:grid;grid-template-columns:1fr 1fr;gap:.8vmin;' +
          'margin-top:.4vmin;max-width:64vmin;margin-left:auto;margin-right:auto"></div>';
      var box = elQuiz.querySelector('#qdOpts');
      opts.forEach(function (o) {
        var b = document.createElement('div');
        b.textContent = o;
        b.setAttribute('data-ok', o === rightT ? '1' : '0');
        b.style.cssText = 'display:flex;align-items:center;justify-content:center;text-align:center;' +
          'border-radius:1.1vmin;font-size:2.3vmin;font-weight:800;padding:.9vmin;' +
          'background:#1a2230;border:2px solid #2a3644;color:#eef3f9;cursor:pointer;user-select:none';
        b.onclick = function () { pick(b, o === rightT); };
        box.appendChild(b);
      });
      setTip('答对拿一笔，答错换队');
    }

    function twoCandidates() {
      var pool = [];
      var r, c;
      for (r = 1; r <= NB - 1; r++) for (c = 0; c < NB; c++) {
        var k = edgeKey('h', r, c);
        if (edges[k] === undefined) pool.push(k);
      }
      for (r = 0; r < NB; r++) for (c = 1; c <= NB - 1; c++) {
        var k2 = edgeKey('v', r, c);
        if (edges[k2] === undefined) pool.push(k2);
      }
      shuffle(pool);
      return pool.slice(0, 2);
    }

    function pick(el, ok) {
      if (phase !== 'ask' || done || busy) return;
      if (ok) {
        busy = true;
        answered++; right++;
        ctx.onResult(cur.name, true, 2);
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.22)';
        Array.prototype.forEach.call(elQuiz.querySelectorAll('#qdOpts > div'), function (x) {
          x.style.pointerEvents = 'none';
          if (x !== el) x.style.opacity = '0.45';
        });
        phase = 'draw';
        elRoot.setAttribute('data-phase', 'draw');
        cands = twoCandidates();
        busy = false;
        setTip((turn === 0 ? '红队' : '蓝队') +
          ' 答对了！点虚线画一笔 —— 或 1 / 2 号候选边（全班选边）', turn === 0 ? RED : BLUE);
        renderBoard();
        return;
      }
      busy = true;
      answered++;
      ctx.onResult(cur.name, false, 0);
      el.style.borderColor = '#ff5c6c';
      el.style.background = 'rgba(255,92,108,.16)';
      Array.prototype.forEach.call(elQuiz.querySelectorAll('#qdOpts > div'), function (x) {
        if (x.textContent === rightT) {
          x.style.borderColor = '#3ddc97';
          x.style.background = 'rgba(61,220,151,.2)';
        }
        x.style.pointerEvents = 'none';
      });
      setTip('答错！答案是「' + rightT + '」，换' + (turn === 0 ? '蓝队' : '红队'), '#ff8fa0');
      setTimeout(function () {
        busy = false;
        if (done) return;
        turn = 1 - turn;
        nextQ();
      }, 1200);
    }

    function drawEdge(k) {
      if (phase !== 'draw' || done || busy) return;
      if (edges[k] === undefined) {
        edges[k] = turn;
      } else {
        return;
      }
      var p = k.split('-'), t = p[0], r = +p[1], c = +p[2];
      var got = claimBoxes(t, r, c);
      cands = [];
      phase = 'ask';                 /* 画完就锁住棋盘，别再点第二条 */
      elRoot.setAttribute('data-phase', 'ask');
      renderBoard();
      renderTop();
      if (allDone()) return endGame();
      if (got) {
        setTip((turn === 0 ? '红队' : '蓝队') + ' 占下 ' + got + ' 格！换队', turn === 0 ? RED : BLUE);
      } else {
        setTip('画好了，换队');
      }
      turn = 1 - turn;
      setTimeout(nextQ, got ? 700 : 300);
    }

    function endGame() {
      done = true;
      phase = 'done';
      elRoot.setAttribute('data-phase', 'done');
      renderTop();
      var txt = scores[0] > scores[1] ? '红队赢' :
                scores[1] > scores[0] ? '蓝队赢' : '平局';
      elQuiz.innerHTML =
        '<div style="font-size:4.4vmin;font-weight:900;color:#ffc857">' + txt + '</div>' +
        '<div style="font-size:2.8vmin;color:#cfd8e3;margin-top:.8vmin">红队 ' +
        scores[0] + ' : ' + scores[1] + ' 蓝队　答对 ' + right + ' / ' + answered + '</div>';
      setTip('9 格占完，这一局结束');
      renderBoard();
      ctx.finish('单词圈地：红队 ' + scores[0] + ' : ' + scores[1] + ' 蓝队');
    }

    newBoard();
    renderTop();
    renderBoard();
    nextQ();

    /* 测试钩子 */
    window.__qd = {
      get phase() { return phase; },
      get turn() { return turn; },
      get scores() { return scores.slice(); },
      get boxes() { return boxes.map(function (r) { return r.slice(); }); },
      get edges() { return edges; }
    };

    return {
      destroy: function () {
        try { delete window.__qd; } catch (e) {}
      }
    };
  }
});
