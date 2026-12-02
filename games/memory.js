/* ══════════ 玩法 15：翻盖（记忆配对）══════════
   从「找配对」分出来的另一条路：
     找配对  全部摊开，考的是「认」
     翻盖    背面朝上，考的是「记位置」

   位置固定（CSS grid 排，不抖动、不塌缩）；
   牌数是偶数，6 张 = 3 组，12 张 = 6 组；
   每张牌要么英文、要么中文，配对的两张是一组。

   没有失败：翻错只翻回去，不扣命。
   计分只看【翻牌次数】——越少说明记得越准，这是记忆游戏的老指标。
*/
LG.register({
  id: 'memory',
  kind: 'word',   // 没有失败，配完就结算
  name: '翻盖记忆', icon: '🃏',
  goal: '记住牌的位置，用最少的翻牌次数把中英配成对',
  subjects: ['en'],
  desc: '背面朝上的牌，一次翻两张，中英配上就留着；记住位置能少翻好几次',
  mount: function (root, ctx) {
    var SIZES = [6, 12];      // 牌数，都是偶数
    var COLS = { 6: 3, 12: 4 };  // 6 张排 3×2，12 张排 4×3

    var cards = [];       // [{ pairId, text, side, open, done, el }]
    var picked = [];      // 当前翻开的牌（最多两张）
    var flips = 0;        // 翻牌次数 ← 这就是挑战指标
    var matched = 0;
    var lock = false;
    var done = false;
    var t0 = 0;
    var timer = null;
    var board = null, elTag = null, elTime = null;

    root.innerHTML =
      '<div class="mmWrap">' +
        '<div class="mmHead"><span id="mmTag"></span><span id="mmTime"></span></div>' +
        '<div id="mmBoard" class="mmBoard"></div>' +
        '<div id="mmTip" class="mmTip"></div>' +
      '</div>';

    board = root.querySelector('#mmBoard');
    elTag = root.querySelector('#mmTag');
    elTime = root.querySelector('#mmTime');

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
    }

    function tick() {
      if (done) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      elTime.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      timer = setTimeout(tick, 500);
    }

    function paintTag() {
      elTag.textContent = '🃏 配上 ' + matched + '/' + (cards.length / 2) +
        '　翻牌 ' + flips + ' 次';
    }

    function start(n) {
      done = false; lock = false; flips = 0; matched = 0; picked = [];
      cards = [];

      var pool = (ctx.dict || []).filter(function (w) {
        return w && typeof w.name === 'string' && /^[A-Za-z]{2,12}$/.test(w.name) &&
          w.trans && w.trans[0];
      });
      var need = n / 2;
      if (pool.length < need) return false;

      shuffle(pool);
      for (var i = 0; i < need; i++) {
        cards.push({ pairId: i, text: pool[i].name, side: 'en', open: false, done: false });
        cards.push({ pairId: i, text: pool[i].trans[0], side: 'cn', open: false, done: false });
      }
      shuffle(cards);

      board.style.gridTemplateColumns = 'repeat(' + COLS[n] + ',1fr)';
      board.innerHTML = cards.map(function (c, i) {
        return '<div class="mmCard" data-i="' + i + '">' +
          '<span class="mmFace"></span></div>';
      }).join('');
      Array.prototype.forEach.call(board.children, function (el, i) {
        cards[i].el = el;
        el.onclick = function () { tap(i); };
      });

      t0 = Date.now();
      paintTag();
      tick();
      return true;
    }

    function faceText(c) {
      if (c.open || c.done) return c.text;
      return '';                       /* 背面：CSS 画花纹 */
    }

    function paintCard(c) {
      var el = c.el;
      if (!el) return;
      var face = el.firstChild;
      if (c.done) {
        el.classList.add('done');
        el.classList.remove('open');
        face.textContent = c.text;
      } else if (c.open) {
        el.classList.add('open');
        el.classList.remove('bad');
        face.textContent = c.text;
      } else {
        el.classList.remove('open', 'bad');
        face.textContent = '';
      }
    }

    function tap(i) {
      if (lock || done) return;
      var c = cards[i];
      if (!c || c.done || c.open) return;

      flips++;
      c.open = true;
      paintCard(c);
      picked.push(c);
      paintTag();

      if (picked.length < 2) return;

      var a = picked[0], b = picked[1];
      if (a.pairId === b.pairId && a.side !== b.side) {
        /* 配对成功 */
        a.done = b.done = true;
        c.open = true;
        paintCard(a); paintCard(b);
        matched++;
        picked = [];
        paintTag();
        var w = a.side === 'en' ? a.text : b.text;
        ctx.onResult(w, true, 2);
        if (matched >= cards.length / 2) return finish();
        return;
      }

      /* 不配对：翻回去。这里故意不显示正确答案，
         翻盖考的是「记」，一给答案就变成认了。 */
      lock = true;
      paintCard(a); paintCard(b);
      b.el.classList.add('bad');
      timer = setTimeout(function () {
        a.open = b.open = false;
        paintCard(a); paintCard(b);
        picked = [];
        lock = false;
      }, 760);
    }

    function finish() {
      done = true;
      var sec = Math.floor((Date.now() - t0) / 1000);
      board.style.opacity = '.55';
      root.querySelector('#mmTip').textContent =
        '全部配上　翻牌 ' + flips + ' 次　用时 ' + sec + ' 秒';
      root.querySelector('#mmTip').className = 'mmTip ok';
      if (ctx.stage) ctx.stage('翻盖记忆　翻牌 ' + flips + ' 次');
      ctx.finish('🃏 翻盖记忆 ' + (cards.length / 2) + ' 组全配　翻牌 ' + flips + ' 次');
    }

    /* ── 开局：选 6 张还是 12 张 ── */
    function showPick() {
      board.style.gridTemplateColumns = 'repeat(2,1fr)';
      board.innerHTML = SIZES.map(function (n) {
        return '<div class="mmPick" data-n="' + n + '">' +
          '<b>' + n + ' 张</b><span>' + (n / 2) + ' 组 · ' +
          (n === 6 ? '热身' : '一局练习') + '</span></div>';
      }).join('');
      board.className = 'mmBoard mmBoardPick';
      Array.prototype.forEach.call(board.children, function (el) {
        el.onclick = function () {
          var n = parseInt(el.dataset.n, 10) || 12;
          board.className = 'mmBoard';
          start(n);
        };
      });
      elTag.textContent = '选一种';
    }
    showPick();

    return {
      destroy: function () {
        done = true;
        if (timer) clearTimeout(timer);
      },
      /* 只读状态：自测和真机排查用 */
      probe: function () {
        return {
          flips: flips,
          matched: matched,
          total: cards.length / 2,
          cards: cards.map(function (c) {
            return { pairId: c.pairId, side: c.side, text: c.text, done: c.done };
          })
        };
      }
    };
  }
});
