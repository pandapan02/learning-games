/* ══════════ 玩法 15：翻盖记忆 ══════════
   背面朝上，一次翻两张，中英配上就留着。没有命数，只看翻牌次数。

   三层难度（同一套命名：简单 / 进阶 / 挑战）
     简单   6 张（3 组）  开局亮 2 秒  目标 ≤ 9 次
     进阶   12 张（6 组） 开局亮 2 秒  目标 ≤ 20 次
     挑战   16 张（8 组） 不给预览     目标 ≤ 28 次

   简单和进阶是接近的难度，都靠「亮 2 秒」把门槛压下来；
   真正拔高的只有挑战——连预览都不给。
*/
LG.register({
  id: 'memory',
  kind: 'word',
  name: '翻盖记忆', icon: '🃏',
  goal: '记住牌的位置，用最少的翻牌次数把中英配成对',
  subjects: ['en'],
  desc: '背面朝上的牌，一次翻两张，中英配上就留着；记住位置能少翻好几次',
  mount: function (root, ctx) {
    var LEVELS = [
      { name: '简单', n: 6,  preview: 2000, target: 9,  tip: '3 组 · 先亮 2 秒' },
      { name: '进阶', n: 12,  preview: 2000, target: 20, tip: '6 组 · 先亮 2 秒' },
      { name: '挑战', n: 16,  preview: 0,    target: 28, tip: '8 组 · 不给预览' }
    ];
    var COLS = { 6: 3, 12: 4, 16: 4 };

    var lv = null;
    var cards = [];
    var picked = [];
    var flips = 0;
    var matched = 0;
    var lock = true;          /* 预览期间锁住，不能点 */
    var previewing = false;
    var done = false;
    var t0 = 0;
    var timer = null;
    var board = null, elTag = null, elTime = null, elTip = null;

    root.innerHTML =
      '<div class="mmWrap">' +
        '<div class="mmHead"><span id="mmTag"></span><span id="mmTime"></span></div>' +
        '<div id="mmBoard" class="mmBoard"></div>' +
        '<div id="mmTip" class="mmTip"></div>' +
      '</div>';

    board = root.querySelector('#mmBoard');
    elTag = root.querySelector('#mmTag');
    elTime = root.querySelector('#mmTime');
    elTip = root.querySelector('#mmTip');

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
    }

    function tick() {
      if (done || previewing) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      elTime.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      timer = setTimeout(tick, 500);
    }

    function paintTag() {
      var total = cards.length / 2 || (lv ? lv.n / 2 : 0);
      elTag.textContent = '🃏 ' + (lv ? lv.name + '　' : '') +
        '配上 ' + matched + '/' + total + '　翻牌 ' + flips +
        (lv ? ' / 目标 ' + lv.target : '');
    }

    function start(lvObj) {
      lv = lvObj;
      done = false; previewing = false; lock = true;
      flips = 0; matched = 0; picked = []; cards = [];

      var pool = (ctx.dict || []).filter(function (w) {
        return w && typeof w.name === 'string' && /^[A-Za-z]{2,12}$/.test(w.name) &&
          w.trans && w.trans[0];
      });
      var need = lv.n / 2;
      if (pool.length < need) {
        elTip.textContent = '词库不够，凑不出 ' + lv.n + ' 张牌';
        return;
      }
      shuffle(pool);
      for (var i = 0; i < need; i++) {
        cards.push({ pairId: i, text: pool[i].name, side: 'en', open: false, done: false });
        cards.push({ pairId: i, text: pool[i].trans[0], side: 'cn', open: false, done: false });
      }
      shuffle(cards);

      board.className = 'mmBoard';
      board.style.gridTemplateColumns = 'repeat(' + COLS[lv.n] + ',1fr)';
      board.innerHTML = cards.map(function (c, i) {
        return '<div class="mmCard" data-i="' + i + '"><span class="mmFace"></span></div>';
      }).join('');
      Array.prototype.forEach.call(board.children, function (el, i) {
        cards[i].el = el;
        el.onclick = function () { tap(i); };
      });

      elTime.textContent = '0:00';
      paintTag();

      if (lv.preview > 0) {
        /* 开局亮一下，给第一次玩的人一个起点 */
        previewing = true;
        cards.forEach(function (c) {
          c.open = true;
          paintCard(c);
        });
        elTip.textContent = '看一眼，' + (lv.preview / 1000) + ' 秒后翻回去';
        elTip.className = 'mmTip';
        setTimeout(function () {
          cards.forEach(function (c) {
            c.open = false;
            paintCard(c);
          });
          previewing = false;
          lock = false;
          elTip.textContent = '';
          t0 = Date.now();
          tick();
        }, lv.preview);
      } else {
        lock = false;
        t0 = Date.now();
        tick();
      }
    }

    function paintCard(c) {
      var el = c.el;
      if (!el) return;
      var face = el.firstChild;
      if (c.done) {
        el.classList.add('done');
        el.classList.remove('open', 'bad');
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
      if (lock || done || previewing) return;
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
        a.done = b.done = true;
        paintCard(a); paintCard(b);
        matched++;
        picked = [];
        paintTag();
        var w = a.side === 'en' ? a.text : b.text;
        ctx.onResult(w, true, 2);
        if (matched >= cards.length / 2) return finish();
        return;
      }

      /* 不配对：翻回去。故意不显示答案，翻盖考的是「记」 */
      lock = true;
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
      if (timer) clearTimeout(timer);
      var sec = Math.floor((Date.now() - t0) / 1000);
      board.style.opacity = '.55';
      var hit = flips <= lv.target;
      elTip.innerHTML = '全部配上　翻牌 ' + flips + ' 次（目标 ≤ ' + lv.target + '）' +
        (hit ? '　记得很准' : '　再来一次会更少') + '　用时 ' + sec + ' 秒' +
        '<div class=mmAgain>换个难度再来</div>';
      elTip.className = 'mmTip ok';
      var ag = elTip.querySelector('.mmAgain');
      if (ag) ag.onclick = function () { done = true; showPick(); };
      if (ctx.stage) ctx.stage('翻盖记忆 ' + lv.name + '　翻牌 ' + flips + ' 次');
      ctx.finish('🃏 翻盖记忆 ' + lv.name + ' ' + (cards.length / 2) + ' 组　翻牌 ' +
        flips + ' 次' + (hit ? '　达标' : ''));
    }

    /* ── 开局选难度 ── */
    function showPick() {
      board.className = 'mmBoard mmBoardPick';
      board.style.gridTemplateColumns = 'repeat(3,1fr)';
      board.innerHTML = LEVELS.map(function (L) {
        return '<div class="mmPick" data-n="' + L.n + '">' +
          '<b>' + L.name + '</b>' +
          '<span>' + L.n + ' 张</span>' +
          '<span class="mmPickSub">' + L.tip + '</span></div>';
      }).join('');
      Array.prototype.forEach.call(board.children, function (el) {
        el.onclick = function () {
          var n = parseInt(el.dataset.n, 10);
          var L = LEVELS.filter(function (x) { return x.n === n; })[0];
          start(L);
        };
      });
      elTag.textContent = '选难度';
    }
    showPick();

    return {
      destroy: function () {
        done = true;
        if (timer) clearTimeout(timer);
      },
      probe: function () {
        return {
          level: lv ? lv.name : null,
          flips: flips,
          matched: matched,
          target: lv ? lv.target : 0,
          total: cards.length ? cards.length / 2 : 0,
          cards: cards.map(function (c) {
            return { pairId: c.pairId, side: c.side, text: c.text, done: c.done };
          })
        };
      }
    };
  }
});
