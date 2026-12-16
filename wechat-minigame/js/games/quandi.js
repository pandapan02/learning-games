/* 圈地：答题 + 点格成圈（Dots & Boxes）。
   3×3 格（4×4 个点），外圈 12 条边预先画好，内边 12 条待画。
   红蓝两队轮流答题：答对拿一笔（在棋盘上点一条虚线画边），答错只换队；
   谁补上某格最后一条边，那格归谁得 1 分（一条边最多同时封两格）；9 格占满比格数。 */
(function (LG) {
  var NB = 3, BX = 42, BY = 176, PAD = 24, STEP = 86;
  var RED = 'rgb(232,92,104)', BLUE = 'rgb(56,142,224)';

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function dotX(c) { return BX + PAD + c * STEP; }
  function dotY(r) { return BY + PAD + r * STEP; }
  function edgeKey(t, r, c) { return t + '-' + r + '-' + c; }
  function isOuter(t, r, c) { return t === 'h' ? (r === 0 || r === NB) : (c === 0 || c === NB); }
  function midOf(k) {
    var p = k.split('-'), t = p[0], r = +p[1], c = +p[2];
    if (t === 'h') return { x: dotX(c) + STEP / 2, y: dotY(r) };
    return { x: dotX(c), y: dotY(r) + STEP / 2 };
  }
  function innerEdges() {
    var out = [], r, c;
    for (r = 1; r < NB; r++) for (c = 0; c < NB; c++) out.push(edgeKey('h', r, c));
    for (r = 0; r < NB; r++) for (c = 1; c < NB; c++) out.push(edgeKey('v', r, c));
    return out;
  }
  var INNER = innerEdges();

  LG.register({
    id: 'quandi', name: '圈地', kind: 'game',
    mount: function (ctx) {
      var u = ctx.ui, A = LG.art;
      var list = [], seenT = {};
      (ctx.dict || []).forEach(function (w) {
        if (!w || !w.n || !w.t) return;
        var k = String(w.t).trim();
        if (!k || seenT[w.n]) return;
        seenT[w.n] = 1; list.push(w);
      });
      var edges = {}, boxes = [[-1, -1, -1], [-1, -1, -1], [-1, -1, -1]];
      var turn = 0, scores = [0, 0], phase = 'ask', cur = null, qtype = 'choice';
      var options = [], answerIdx = 0, marked = -1, cands = [];
      var over = false, dead = false, timer = null, answered = 0, rightCount = 0;

      function teamName(t) { return t === 0 ? '红队' : '蓝队'; }
      function teamColor(t) { return t === 0 ? RED : BLUE; }
      function delay(ms, cb) {
        clearTimeout(timer);
        timer = setTimeout(function () { if (dead) return; cb(); ctx.redraw(); }, ms);
      }
      function isDrawn(t, r, c) {
        if (isOuter(t, r, c)) return true;
        return edges[edgeKey(t, r, c)] !== undefined;
      }
      function boxFull(br, bc) {
        return isDrawn('h', br, bc) && isDrawn('h', br + 1, bc) &&
               isDrawn('v', br, bc) && isDrawn('v', br, bc + 1);
      }
      function undrawn() { return INNER.filter(function (k) { return edges[k] === undefined; }); }
      function allDone() {
        for (var r = 0; r < NB; r++) for (var c = 0; c < NB; c++) if (boxes[r][c] < 0) return false;
        return true;
      }
      function newQuestion() {
        marked = -1; cands = [];
        var pool = list.slice();
        shuffle(pool);
        cur = pool[0];
        qtype = Math.random() < 0.5 ? 'choice' : 'reverse';
        var want = qtype === 'choice' ? cur.t : cur.n;
        var opts = [want];
        for (var i = 1; i < pool.length && opts.length < 4; i++) {
          var v = qtype === 'choice' ? pool[i].t : pool[i].n;
          if (opts.indexOf(v) < 0) opts.push(v);
        }
        options = shuffle(opts);
        answerIdx = options.indexOf(want);
      }
      function claim(t, r, c) {
        var adj = [];
        if (t === 'h') { if (r - 1 >= 0) adj.push([r - 1, c]); if (r < NB) adj.push([r, c]); }
        else { if (c - 1 >= 0) adj.push([r, c - 1]); if (c < NB) adj.push([r, c]); }
        adj.forEach(function (b) {
          var br = b[0], bc = b[1];
          if (br < 0 || br >= NB || bc < 0 || bc >= NB) return;
          if (boxes[br][bc] !== -1) return;
          if (boxFull(br, bc)) { boxes[br][bc] = turn; scores[turn]++; }
        });
      }
      function finish() {
        phase = 'over'; over = true;
        var res = scores[0] === scores[1] ? '平局 ' + scores[0] + ' : ' + scores[1]
          : (scores[0] > scores[1] ? '红队获胜 ' : '蓝队获胜 ') + Math.max(scores[0], scores[1]) + ' : ' + Math.min(scores[0], scores[1]);
        ctx.finish('圈地：' + res);
      }
      function onAnswer(j) {
        if (phase !== 'ask' || over) return;
        marked = j; answered++;
        if (j === answerIdx) {
          rightCount++;
          ctx.onResult(cur.n, true, 2);
          phase = 'draw';
          var left = undrawn();
          shuffle(left);
          cands = left.slice(0, 2);
        } else {
          ctx.onResult(cur.n, false, 0);
          phase = 'miss';
          delay(950, function () { turn = 1 - turn; newQuestion(); phase = 'ask'; });
        }
      }
      function drawEdge(k) {
        if (phase !== 'draw' || over) return;
        var p = k.split('-'), t = p[0], r = +p[1], c = +p[2];
        if (isOuter(t, r, c) || edges[k] !== undefined) return;
        edges[k] = turn;
        claim(t, r, c);
        if (LG.sfx) LG.sfx.play('pickup');
        if (allDone()) { finish(); return; }
        turn = 1 - turn;
        newQuestion();
        phase = 'ask';
      }
      function onTouch(id) {
        if (dead || over) return;
        if (phase === 'ask') {
          var m = /^opt:(\d+)$/.exec(id || '');
          if (m) onAnswer(+m[1]);
        } else if (phase === 'draw') {
          var e = /^edge:(.+)$/.exec(id || '');
          if (e) drawEdge(e[1]);
        }
      }
      function drawBoard() {
        var g = u.ctx();
        A.panel(BX, BY, 306, 306, { r: 22, fill: '#141a22' });
        if (!g) return;
        /* 已占的格 */
        for (var br = 0; br < NB; br++) for (var bc = 0; bc < NB; bc++) {
          if (boxes[br][bc] < 0) continue;
          var bx = dotX(bc) + 7, by = dotY(br) + 7;
          u.roundRect(bx, by, STEP - 14, STEP - 14, 12, boxes[br][bc] === 0 ? '#2a1a22' : '#162638');
          g.fillStyle = teamColor(boxes[br][bc]);
          g.beginPath(); g.arc(bx + (STEP - 14) / 2, by + (STEP - 14) / 2, 11, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(255,255,255,.45)';
          g.beginPath(); g.arc(bx + (STEP - 14) / 2 - 3.5, by + (STEP - 14) / 2 - 4, 3.2, 0, Math.PI * 2); g.fill();
        }
        g.lineCap = 'round';
        function strokeEdge(t, r, c) {
          var x1 = dotX(c), y1 = dotY(r), x2 = t === 'h' ? x1 + STEP : x1, y2 = t === 'h' ? y1 : y1 + STEP;
          var k = edgeKey(t, r, c);
          g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
          if (isOuter(t, r, c)) {
            g.setLineDash([]); g.strokeStyle = 'rgb(96,114,140)'; g.lineWidth = 5; g.stroke();
          } else if (edges[k] !== undefined) {
            g.setLineDash([]); g.strokeStyle = teamColor(edges[k]); g.lineWidth = 6.5; g.stroke();
          } else {
            var hot = phase === 'draw';
            g.setLineDash(hot ? [8, 7] : [5, 7]);
            g.strokeStyle = hot ? (cands.indexOf(k) >= 0 ? 'rgb(255,200,87)' : 'rgba(170,190,215,.75)') : 'rgb(96,114,140)';
            g.lineWidth = hot ? 4.5 : 3; g.stroke();
            g.setLineDash([]);
          }
        }
        var r, c;
        for (r = 0; r <= NB; r++) for (c = 0; c < NB; c++) strokeEdge('h', r, c);
        for (r = 0; r < NB; r++) for (c = 0; c <= NB; c++) strokeEdge('v', r, c);
        /* 交叉点 */
        for (r = 0; r <= NB; r++) for (c = 0; c <= NB; c++) {
          g.fillStyle = 'rgb(196,210,228)';
          g.beginPath(); g.arc(dotX(c), dotY(r), 4.4, 0, Math.PI * 2); g.fill();
        }
        /* 推荐边的编号 + 可点区域 */
        if (phase === 'draw') {
          INNER.forEach(function (k) {
            if (edges[k] !== undefined) return;
            var p = k.split('-'), t = p[0], rr = +p[1], cc = +p[2], m = midOf(k);
            var ci = cands.indexOf(k);
            if (ci >= 0) {
              u.roundRect(m.x - 11, m.y - 11, 22, 22, 11, '#ffc857');
              u.text(String(ci + 1), m.x, m.y + 1, 13, '#0b0e14');
            }
            if (t === 'h') u.zone('edge:' + k, m.x - 28, m.y - 12, 56, 24);
            else u.zone('edge:' + k, m.x - 12, m.y - 28, 24, 56);
          });
        }
      }
      function draw() {
        if (list.length < 2) {
          A.panda(195, 280, 1.05);
          u.text(list.length ? '至少需要两个不同的单词' : '这本词库是空的', 195, 392, 21, '#eef3f9');
          u.text('点顶部词库，换一本再试', 195, 436, 14, '#cfd8e3');
          A.action('__home', '返回大厅', 85, 520, 220);
          return;
        }
        if (over) {
          var win = scores[0] === scores[1] ? '平局！' : (scores[0] > scores[1] ? '红队获胜！' : '蓝队获胜！');
          A.panel(36, 236, 318, 380, { r: 24 });
          A.panda(195, 306, .82);
          u.text(win, 195, 412, 26, scores[0] === scores[1] ? '#ffc857' : (scores[0] > scores[1] ? '#ff8a8a' : '#5bb8ff'));
          u.text('红队 ' + scores[0] + '  :  ' + scores[1] + ' 蓝队', 195, 452, 19, '#eef3f9');
          A.action('__again', '再来一局', 54, 514, 130, 46);
          u.button('__home', '返回大厅', 206, 514, 130, 46, { size: 16, bg: '#222c38' });
          return;
        }
        /* 计分板 */
        u.roundRect(16, 130, 112, 38, 13, turn === 0 && phase !== 'over' ? '#2a1a22' : '#1d242e', turn === 0 ? '#ff8a8a' : '#2c3646');
        u.text('红队 ' + scores[0], 72, 150, 17, '#ff8a8a');
        u.roundRect(262, 130, 112, 38, 13, turn === 1 && phase !== 'over' ? '#162638' : '#1d242e', turn === 1 ? '#5bb8ff' : '#2c3646');
        u.text('蓝队 ' + scores[1], 318, 150, 17, '#5bb8ff');
        u.text(phase === 'draw' ? '画边中' : phase === 'miss' ? '换队' : '答题中', 195, 150, 13, '#8794a7');

        drawBoard();

        /* 题目 / 反馈面板 */
        A.panel(16, 494, 358, 190, { r: 20 });
        if (phase === 'ask' || phase === 'miss') {
          if (phase === 'ask') {
            u.text(qtype === 'choice' ? '看词选义 · 选出中文意思' : '看义选词 · 选出英文单词', 195, 518, 14, '#cfd8e3');
            u.text(u.fit(qtype === 'choice' ? cur.n : cur.t, 322, 27), 195, 550, 27, '#eef3f9');
            options.forEach(function (t, j) {
              var x = 25 + (j % 2) * 172, y = 574 + Math.floor(j / 2) * 52;
              A.shadow(x, y + 2, 168, 46, 12);
              u.roundRect(x, y, 168, 46, 12, '#222c38', '#2c3646');
              u.text(u.fit(t, 150, 17), x + 84, y + 24, 17, '#eef3f9');
              u.zone('opt:' + j, x, y, 168, 48);
            });
          } else {
            u.text('✗ 答错了，换' + teamName(1 - turn) + '答题', 195, 540, 19, '#ff8a8a');
            u.text('正确答案：' + u.fit(qtype === 'choice' ? cur.t : cur.n, 300, 18), 195, 580, 18, '#cfd8e3');
          }
        } else if (phase === 'draw') {
          u.text('✓ 答对了！' + teamName(turn) + '拿一笔', 195, 522, 18, '#8fdca8');
          u.text(u.fit(cur.n + ' · ' + cur.t, 322, 23), 195, 558, 23, '#eef3f9');
          u.text('点棋盘上的虚线画一条边', 195, 598, 15, '#cfd8e3');
          u.text('补上某格最后一条边，那格就归你', 195, 630, 13, '#ffc857');
          u.text('推荐边 ① ② 已标在棋盘上', 195, 658, 12.5, '#8794a7');
        }

        var tip = phase === 'ask' ? '答对拿一笔，答错换队 · 9 格占满比多少'
          : phase === 'draw' ? '轮到你画边：选一条虚线，可能一格或两格'
          : '答错了，换' + teamName(1 - turn) + '答题';
        u.text(tip, 195, 716, 13.5, '#8794a7');
      }

      newQuestion();
      return {
        draw: draw, onTouch: onTouch,
        destroy: function () { dead = true; clearTimeout(timer); },
        probe: function () {
          return {
            phase: phase, turn: turn, scores: scores.slice(),
            boxes: boxes.map(function (r) { return r.slice(); }),
            edges: JSON.parse(JSON.stringify(edges)), drawn: Object.keys(edges).length,
            cur: cur ? { n: cur.n, t: cur.t, qtype: qtype } : null,
            options: options.slice(), answerIdx: answerIdx, marked: marked, cands: cands.slice(),
            over: over, answered: answered, right: rightCount,
            undrawn: undrawn().map(function (k) { var m = midOf(k); return { k: k, x: m.x, y: m.y }; })
          };
        }
      };
    }
  });
})(globalThis.LG);
