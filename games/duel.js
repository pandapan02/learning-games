/* ══════════ 玩法：双人对战（两种模式）══════════
   模式一「各答各的」（默认）
     左右分屏，双方各答自己的题，互不干扰
     先答对 10 个词的赢

   模式二「抢答」
     同一道题，谁先点对谁得分

   为什么默认不再是抢答：
     两个人同时在一块屏上点，容易点到对方的选项、误触、判定打架。
     "抢错"不是因为学生不会，是因为手在那儿。

   ── 2026-12-15：加拼写题型 ──
   原来 100% 是「四选一，点一下」。借鉴《红蓝词汇对战》的思路：
     不同的交互动作 → 不同的语言加工
   所以每第 3 题改成拼写：看中文 + 音标，把字母点出来。
   拼写不是选，是「回忆 + 排序」，认知负荷不一样。
   答错不扣分，可以重来（和选择题一致）。

   美术：星光 + 左右双色光晕
   科目：通用
*/
LG.register({
  id: 'duel',
  kind: 'game',   // 双人抢答，有对手
  name: '⚔️ 单词对战',
  goal: '比对手先答对 10 个词',
  desc: '左右分屏各答各的。选择题和拼写题混合（每第 3 题是拼写），也可以切成抢答模式',
  subjects: ['en', 'zh', 'math'],

  mount: function (root, ctx) {
    var WIN = 10;
    var SPELL_EVERY = 3;       /* 每第 3 题是拼写 */
    var NAMES = ['红队', '蓝队'];
    var COL = [['#ff6b6b', 'rgba(255,107,107,.10)'],
               ['#5bb8ff', 'rgba(91,184,255,.10)']];

    var mode = 'solo';
    var score = [0, 0], wrong = [0, 0];

    var side = [
      { cur: null, typed: '', pool: [], n: 0, isSpell: false },
      { cur: null, typed: '', pool: [], n: 0, isSpell: false }
    ];
    var raceCur = null, raceAns = '', raceLocked = false;
    var raceIsSpell = false, raceTyped = ['', ''], raceN = 0;

    root.innerHTML =
      '<div id="duelWrap" style="display:flex;flex-direction:column;height:100%;width:100%;gap:1vmin">' +
        '<div style="display:flex;align-items:center;justify-content:center;gap:2.4vmin;' +
          'font-size:3.6vmin;font-weight:900;flex:0 0 auto;padding-top:.6vmin">' +
          '<span id="v0" style="color:#ff6b6b">0</span>' +
          '<span id="duelMid" style="font-size:2.3vmin;color:#8794a7;font-weight:700">先到 ' + WIN + '</span>' +
          '<span id="v1" style="color:#5bb8ff">0</span>' +
        '</div>' +
        '<div id="duelPanels" style="flex:1 1 auto;display:flex;gap:1.2vmin;min-height:0"></div>' +
        '<div id="duelTip" style="flex:0 0 auto;height:4.2vmin;font-size:2.6vmin;' +
          'color:#8794a7;text-align:center"></div>' +
      '</div>';

    /* 双色光晕 */
    var aura = document.createElement('div');
    aura.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;' +
      'background:radial-gradient(40% 58% at 10% 55%,rgba(255,107,107,.10),transparent 70%),' +
      'radial-gradient(40% 58% at 90% 55%,rgba(91,184,255,.10),transparent 70%)';
    document.body.appendChild(aura);

    /* 星光 */
    var cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;opacity:.35';
    document.body.insertBefore(cv, aura);
    var dg = cv.getContext('2d'), stars = [], dustOn = true;
    function sizeDust() {
      var r = Math.min(devicePixelRatio || 1, 2);
      cv.width = innerWidth * r; cv.height = innerHeight * r;
      cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
      if (!stars.length) for (var i = 0; i < 32; i++) stars.push({
        x: Math.random() * cv.width, y: Math.random() * cv.height,
        r: (0.6 + Math.random() * 1.5) * r, vy: -(0.1 + Math.random() * 0.3) * r,
        a: 0.1 + Math.random() * 0.28
      });
    }
    sizeDust(); window.addEventListener('resize', sizeDust);
    (function loop() {
      if (!dustOn) return;
      dg.clearRect(0, 0, cv.width, cv.height);
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.y += s.vy;
        if (s.y < -10) { s.y = cv.height + 10; s.x = Math.random() * cv.width; }
        dg.beginPath(); dg.arc(s.x, s.y, s.r, 0, 6.284);
        dg.fillStyle = 'rgba(255,220,160,' + s.a + ')'; dg.fill();
      }
      requestAnimationFrame(loop);
    })();

    var AC = null;
    function audio() { return AC || (AC = new (window.AudioContext || window.webkitAudioContext)()); }
    function tone(f, d, type, v, to) {
      try {
        var c = audio(), o = c.createOscillator(), g = c.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + d);
        g.gain.value = v == null ? .1 : v;
        g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
        o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + d + .02);
      } catch (e) {}
    }

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    /* ── 拼写题的字母池：单词里的字母 + 3 个干扰字母 ── */
    var EXTRA = 'aeioustnrhlcdmpbfgwy'.split('');
    function spellLetters(name) {
      var w = String(name || '').replace(/\s+/g, '').toLowerCase();
      var letters = [];
      for (var i = 0; i < w.length; i++) {
        if (letters.indexOf(w[i]) < 0) letters.push(w[i]);
      }
      while (letters.length < Math.min(10, w.length + 3)) {
        var x = EXTRA[Math.floor(Math.random() * EXTRA.length)];
        if (letters.indexOf(x) < 0) letters.push(x);
      }
      return shuffle(letters);
    }

    /* 拼写题只看单个词（短语留给以后） */
    function spellPool() {
      var d = (ctx.dict || []).filter(function (w) {
        return w && /^[A-Za-z]{2,}$/.test(w.name || '');
      });
      return d;
    }

    /* ══════ 选模式 ══════ */
    function pickMode() {
      var box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;z-index:12;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2.2vmin;padding:6vmin;background:rgba(8,11,17,.96)';
      box.innerHTML =
        '<div style="font-size:5vmin;font-weight:900">选模式</div>' +
        '<div class="dMode" data-m="solo" style="width:min(80vmin,340px);padding:2.4vmin;' +
          'border-radius:2vmin;background:rgba(61,220,151,.10);border:2px solid #3ddc97;text-align:center">' +
          '<div style="font-size:4.2vmin;font-weight:900;color:#3ddc97">各答各的</div>' +
          '<div style="font-size:2.5vmin;color:#8794a7;margin-top:.6vmin">' +
          '左右分开 · 选择+拼写混合 · 先答对 ' + WIN + ' 个赢</div></div>' +
        '<div class="dMode" data-m="race" style="width:min(80vmin,340px);padding:2.4vmin;' +
          'border-radius:2vmin;background:#161d27;border:2px solid #222c38;text-align:center">' +
          '<div style="font-size:4.2vmin;font-weight:900;color:#ffc857">抢答</div>' +
          '<div style="font-size:2.5vmin;color:#8794a7;margin-top:.6vmin">' +
          '同一道题比快 · 两个人同时点容易误触</div></div>';
      root.appendChild(box);
      box.addEventListener('click', function (e) {
        var c = e.target.closest ? e.target.closest('.dMode') : null;
        if (!c) return;
        mode = c.dataset.m;
        box.remove();
        start();
      });
    }

    function start() {
      score = [0, 0]; wrong = [0, 0];
      document.getElementById('v0').textContent = '0';
      document.getElementById('v1').textContent = '0';
      if (mode === 'solo') buildSolo();
      else buildRace();
    }

    /* ══════ 模式一：各答各的 ══════
       每第 3 题是拼写，其余是四选一。
       答对 +1 出新题；答错闪红不扣分，可以再答 */
    function buildSolo() {
      var wrap = document.getElementById('duelPanels');
      wrap.style.flexDirection = 'row';
      wrap.innerHTML = '';
      [0, 1].forEach(function (p) {
        var col = document.createElement('div');
        col.id = 'sp' + p;
        col.style.cssText = 'flex:1;display:flex;flex-direction:column;gap:1vmin;min-width:0;' +
          'padding:1.2vmin;border-radius:2vmin;border:2px solid ' + COL[p][0] + ';background:' + COL[p][1];
        col.innerHTML =
          '<div style="font-size:2.4vmin;font-weight:900;color:' + COL[p][0] + ';text-align:center">' +
            NAMES[p] + '<span id="sn' + p + '" style="font-size:2vmin;opacity:.7"> 0/' + WIN + '</span></div>' +
          '<div id="sw' + p + '" style="flex:1 1 0;display:flex;align-items:center;' +
            'justify-content:center;text-align:center;font-size:min(8.5vmin,42px);font-weight:900;' +
            'color:#eef3f9;line-height:1.1;min-height:18vmin"></div>' +
          '<div id="so' + p + '" style="flex:1 1 auto;display:grid;' +
          'grid-template-columns:' + (innerWidth > innerHeight ? '1fr 1fr' : '1fr') + ';' +
            'gap:1vmin;align-content:center;overflow-y:auto"></div>';
        wrap.appendChild(col);
        side[p] = { cur: null, pool: [], n: 0, isSpell: false, typed: '', letters: [] };
        nextSolo(p);
      });
    }

    function nextSolo(p) {
      var st = side[p];
      if (score[p] >= WIN) return;
      var d = ctx.dict || [];
      if (!d.length) return;

      st.n++;
      st.isSpell = (st.n % SPELL_EVERY === 0);

      if (st.isSpell) {
        /* 拼写题：从单个词里抽 */
        var sd = spellPool();
        if (!sd.length) sd = d;
        if (!st.pool || !st.pool.length || !st.pool.isSpell) {
          st.pool = shuffle(sd.slice());
          st.pool.isSpell = true;
        }
        st.cur = st.pool.pop();
        st.typed = '';
        st.letters = spellLetters(st.cur.name);
        renderSpell(p);
        return;
      }

      if (!st.pool || !st.pool.length || st.pool.isSpell) {
        st.pool = shuffle(d.slice());
      }
      st.cur = st.pool.pop();

      var rightT = (st.cur.trans && st.cur.trans[0]) || st.cur.name;
      var opts = [rightT];
      var other = d.filter(function (x) { return ((x.trans && x.trans[0]) || x.name) !== rightT; });
      while (opts.length < 4 && other.length) {
        opts.push((other.splice(Math.random() * other.length | 0, 1)[0].trans || [])[0] ||
          st.cur.name);
      }
      while (opts.length < 4) opts.push('—');
      shuffle(opts);

      var sw = document.getElementById('sw' + p);
      sw.style.fontSize = 'min(8.5vmin,42px)';
      sw.style.flexDirection = 'row';
      sw.textContent = st.cur.name;
      var box = document.getElementById('so' + p);
      box.style.gridTemplateColumns = (innerWidth > innerHeight ? '1fr 1fr' : '1fr');
      box.innerHTML = '';
      opts.forEach(function (o) {
        var b = document.createElement('div');
        b.textContent = o;
        b.style.cssText = 'display:flex;align-items:center;justify-content:center;text-align:center;' +
          'border-radius:1.6vmin;font-size:min(4.6vmin,24px);font-weight:800;padding:1.4vmin .8vmin;' +
          'background:#1a2230;border:2px solid #222c38;color:#eef3f9;user-select:none';
        b.onclick = function () { pickSolo(p, b, o, rightT); };
        box.appendChild(b);
      });
    }

    /* ── 拼写题的渲染 ── */
    function renderSpell(p) {
      var st = side[p];
      var sw = document.getElementById('sw' + p);
      var zh = (st.cur.trans && st.cur.trans[0]) || '';
      sw.style.fontSize = 'min(5vmin,26px)';
      sw.style.flexDirection = 'column';
      sw.innerHTML = '<div>' + zh + '</div>' +
        (st.cur.usphone
          ? '<div style="font-size:.58em;color:#8794a7;margin-top:.5vmin">/' + st.cur.usphone + '/</div>'
          : '') +
        '<div style="font-size:.5em;color:#5c6675;margin-top:.4vmin">拼出这个单词</div>';

      var box = document.getElementById('so' + p);
      box.style.gridTemplateColumns = '1fr';
      box.innerHTML =
        '<div id="sl' + p + '" style="display:flex;gap:.45vmin;justify-content:center;flex-wrap:wrap"></div>' +
        '<div id="sk' + p + '" style="display:flex;gap:.55vmin;justify-content:center;flex-wrap:wrap;' +
          'margin-top:.9vmin"></div>' +
        '<div style="display:flex;justify-content:center;margin-top:.5vmin">' +
          '<div id="sd' + p + '" style="font-size:2.2vmin;color:#8794a7;padding:.5vmin 1.4vmin;' +
          'border:1.4px solid #2a3646;border-radius:1vmin;cursor:pointer">删一个</div>' +
        '</div>';

      paintSpellSlots(p);

      var keys = document.getElementById('sk' + p);
      st.letters.forEach(function (c) {
        var d = document.createElement('div');
        d.textContent = c;
        d.style.cssText = 'min-width:4.4vmin;padding:.9vmin .5vmin;border-radius:1vmin;' +
          'background:#1a2230;border:2px solid #222c38;color:#eef3f9;font-size:2.8vmin;' +
          'font-weight:900;text-align:center;cursor:pointer;user-select:none';
        d.onclick = function () { spellPush(p, c); };
        keys.appendChild(d);
      });

      var del = document.getElementById('sd' + p);
      if (del) del.onclick = function () {
        st.typed = st.typed.slice(0, -1);
        paintSpellSlots(p);
      };
    }

    function paintSpellSlots(p) {
      var st = side[p];
      var box = document.getElementById('sl' + p);
      if (!box) return;
      var w = String(st.cur.name || '').replace(/\s+/g, '');
      box.innerHTML = '';
      for (var i = 0; i < w.length; i++) {
        var d = document.createElement('div');
        var shown = st.typed[i] || '';
        d.textContent = shown || '_';
        d.style.cssText = 'min-width:3.8vmin;padding:.5vmin .3vmin;border-bottom:2.4px solid #3a4a5e;' +
          'font-size:3.8vmin;font-weight:900;text-align:center;color:' +
          (shown ? '#eef3f9' : '#5c6675');
        box.appendChild(d);
      }
    }

    function spellPush(p, ch) {
      var st = side[p];
      if (score[p] >= WIN) return;
      var w = String(st.cur.name || '').replace(/\s+/g, '');
      if (st.typed.length >= w.length) return;
      st.typed += ch;
      paintSpellSlots(p);
      if (st.typed.length === w.length) checkSpell(p);
    }

    function checkSpell(p) {
      var st = side[p];
      var w = String(st.cur.name || '').replace(/\s+/g, '').toLowerCase();
      if (st.typed.toLowerCase() === w) {
        correct(p);
        return;
      }
      wrong[p]++;
      ctx.onResult(st.cur.name, false, 0);
      tone(180, .16, 'sawtooth', .1, 95);
      st.typed = '';
      paintSpellSlots(p);
      var col = document.getElementById('sp' + p);
      if (col && col.animate) col.animate([
        { transform: 'translateX(0)' }, { transform: 'translateX(-5px)' },
        { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }
      ], { duration: 220 });
      var tip = document.getElementById('duelTip');
      tip.textContent = NAMES[p] + ' 拼错了，再拼一次（不扣分）';
      tip.style.color = COL[p][0];
    }

    /* ── 答对：选择题和拼写题共用 ── */
    function correct(p, el) {
      var st = side[p];
      score[p]++;
      document.getElementById('v' + p).textContent = score[p];
      var nn = document.getElementById('sn' + p);
      if (nn) nn.textContent = ' ' + score[p] + '/' + WIN;
      if (el) {
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.22)';
      }
      ctx.onResult(st.cur.name, true, 2);
      tone(p === 0 ? 880 : 990, .12, 'square', .1, 1200);
      var col = document.getElementById('sp' + p);
      if (col && col.animate) col.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }],
        { duration: 240 });
      var tip = document.getElementById('duelTip');
      tip.textContent = NAMES[p] + ' 答对 ' + score[p] + '/' + WIN;
      tip.style.color = COL[p][0];
      if (score[p] >= WIN) return over(p);
      setTimeout(function () { nextSolo(p); }, st.isSpell ? 420 : 280);
    }

    function pickSolo(p, el, choice, rightT) {
      var st = side[p];
      if (score[p] >= WIN) return;
      if (choice === rightT) {
        correct(p, el);
      } else {
        wrong[p]++;
        ctx.onResult(st.cur.name, false, 0);
        el.style.borderColor = '#ff5c6c';
        el.style.background = 'rgba(255,92,108,.18)';
        el.style.pointerEvents = 'none';
        tone(180, .16, 'sawtooth', .1, 95);
        var sp = document.getElementById('sp' + p);
        if (sp && sp.animate) sp.animate([
          { transform: 'translateX(0)' }, { transform: 'translateX(-5px)' },
          { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }
        ], { duration: 220 });
        var tip = document.getElementById('duelTip');
        tip.textContent = NAMES[p] + ' 选错了，再选一次（不扣分）';
        tip.style.color = COL[p][0];
      }
    }

    /* ══════ 模式二：抢答 ══════ */
    function buildRace() {
      var wrap = document.getElementById('duelPanels');
      wrap.style.flexDirection = 'column';
      wrap.innerHTML =
        '<div id="rq" style="flex:1 1 auto;display:flex;align-items:center;justify-content:center;' +
          'font-size:min(11vmin,100px);font-weight:900;text-align:center"></div>' +
        '<div style="flex:1 1 auto;display:flex;gap:1.2vmin;min-height:0">' +
          '<div id="rp0" style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:1vmin;' +
            'padding:1vmin;border-radius:2vmin;border:2px solid #ff6b6b;background:rgba(255,107,107,.10)"></div>' +
          '<div id="rp1" style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:1vmin;' +
            'padding:1vmin;border-radius:2vmin;border:2px solid #5bb8ff;background:rgba(91,184,255,.10)"></div>' +
        '</div>';
      nextRace();
    }

    function nextRace() {
      if (score[0] >= WIN || score[1] >= WIN) return over(score[0] >= WIN ? 0 : 1);
      raceLocked = false;
      raceN++;
      raceIsSpell = (raceN % SPELL_EVERY === 0);
      var d = (ctx.dict || []);
      if (raceIsSpell) {
        var sd = spellPool();
        raceCur = (sd.length ? sd : d)[Math.random() * (sd.length ? sd.length : d.length) | 0];
      } else {
        raceCur = d[Math.random() * d.length | 0];
      }
      raceAns = (raceCur.trans && raceCur.trans[0]) || raceCur.name;

      [0, 1].forEach(function (p) { raceTyped[p] = ''; });

      if (raceIsSpell) {
        var rq = document.getElementById('rq');
        rq.style.fontSize = 'min(6vmin,34px)';
        rq.innerHTML = '<div>' + ((raceCur.trans && raceCur.trans[0]) || '') + '</div>' +
          (raceCur.usphone
            ? '<div style="font-size:.55em;color:#8794a7">/' + raceCur.usphone + '/</div>' : '');
        [0, 1].forEach(function (p) { raceSpellPanel(p); });
        return;
      }

      var rq2 = document.getElementById('rq');
      rq2.style.fontSize = 'min(11vmin,100px)';
      rq2.textContent = raceCur.name;
      var pool = d.filter(function (x) { return ((x.trans && x.trans[0]) || x.name) !== raceAns; });
      var base = [raceAns];
      while (base.length < 4 && pool.length) {
        base.push((pool.splice(Math.random() * pool.length | 0, 1)[0].trans || [])[0] || pool[0].name);
      }
      while (base.length < 4) base.push('—');
      [0, 1].forEach(function (p) {
        var opts = shuffle(base.slice());
        var box = document.getElementById('rp' + p);
        box.style.display = 'grid';
        box.style.gridTemplateColumns = '1fr 1fr';
        box.innerHTML = '';
        opts.forEach(function (o) {
          var b = document.createElement('div');
          b.textContent = o;
          b.style.cssText = 'display:flex;align-items:center;justify-content:center;' +
            'text-align:center;border-radius:1.6vmin;font-size:3.2vmin;font-weight:800;' +
            'padding:1vmin;background:#1a2230;border:2px solid #222c38;user-select:none';
          b.onclick = function () { pickRace(p, b, o); };
          box.appendChild(b);
        });
      });
    }

    function raceSpellPanel(p) {
      var box = document.getElementById('rp' + p);
      box.style.display = 'flex';
      box.style.flexDirection = 'column';
      box.style.alignItems = 'center';
      box.style.justifyContent = 'center';
      box.style.gap = '.7vmin';
      box.innerHTML =
        '<div id="rsl' + p + '" style="display:flex;gap:.4vmin;justify-content:center;flex-wrap:wrap"></div>' +
        '<div id="rsk' + p + '" style="display:flex;gap:.5vmin;justify-content:center;flex-wrap:wrap"></div>' +
        '<div id="rsd' + p + '" style="font-size:2.2vmin;color:#8794a7;cursor:pointer;padding:.4vmin 1.2vmin;' +
          'border:1.4px solid #2a3646;border-radius:1vmin">删一个</div>';
      var letters = spellLetters(raceCur.name);
      paintRaceSlots(p);
      var keys = document.getElementById('rsk' + p);
      letters.forEach(function (c) {
        var d = document.createElement('div');
        d.textContent = c;
        d.style.cssText = 'min-width:4.2vmin;padding:.8vmin .5vmin;border-radius:1vmin;' +
          'background:#1a2230;border:2px solid #222c38;color:#eef3f9;font-size:2.6vmin;' +
          'font-weight:900;text-align:center;cursor:pointer;user-select:none';
        d.onclick = function () { raceSpellPush(p, c); };
        keys.appendChild(d);
      });
      var del = document.getElementById('rsd' + p);
      if (del) del.onclick = function () {
        raceTyped[p] = raceTyped[p].slice(0, -1);
        paintRaceSlots(p);
      };
    }

    function paintRaceSlots(p) {
      var box = document.getElementById('rsl' + p);
      if (!box) return;
      var w = String(raceCur.name || '').replace(/\s+/g, '');
      box.innerHTML = '';
      for (var i = 0; i < w.length; i++) {
        var d = document.createElement('div');
        var shown = raceTyped[p][i] || '';
        d.textContent = shown || '_';
        d.style.cssText = 'min-width:3.4vmin;padding:.4vmin .3vmin;border-bottom:2px solid #3a4a5e;' +
          'font-size:3.2vmin;font-weight:900;text-align:center;color:' +
          (shown ? '#eef3f9' : '#5c6675');
        box.appendChild(d);
      }
    }

    function raceSpellPush(p, ch) {
      if (raceLocked) return;
      var w = String(raceCur.name || '').replace(/\s+/g, '');
      if (raceTyped[p].length >= w.length) return;
      raceTyped[p] += ch;
      paintRaceSlots(p);
      if (raceTyped[p].length === w.length) raceSpellCheck(p);
    }

    function raceSpellCheck(p) {
      var w = String(raceCur.name || '').replace(/\s+/g, '').toLowerCase();
      if (raceTyped[p].toLowerCase() === w) {
        raceLocked = true;
        score[p]++;
        document.getElementById('v' + p).textContent = score[p];
        tone(p === 0 ? 880 : 990, .12, 'square', .1, 1200);
        ctx.onResult(raceCur.name, true, 2);
        setTimeout(nextRace, 620);
      } else {
        wrong[p]++;
        ctx.onResult(raceCur.name, false, 0);
        tone(180, .18, 'sawtooth', .1, 95);
        raceTyped[p] = '';
        paintRaceSlots(p);
        var tip = document.getElementById('duelTip');
        tip.textContent = NAMES[p] + ' 拼错了';
        tip.style.color = COL[p][0];
      }
    }

    function pickRace(p, el, choice) {
      if (raceLocked) return;
      if (choice === raceAns) {
        raceLocked = true;
        score[p]++;
        document.getElementById('v' + p).textContent = score[p];
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.22)';
        tone(p === 0 ? 880 : 990, .12, 'square', .1, 1200);
        ctx.onResult(raceCur.name, true, 2);
        setTimeout(nextRace, 620);
      } else {
        wrong[p]++;
        ctx.onResult(raceCur.name, false, 0);
        el.style.borderColor = '#ff5c6c';
        el.style.background = 'rgba(255,92,108,.18)';
        tone(180, .18, 'sawtooth', .1, 95);
        document.getElementById('duelTip').textContent = NAMES[p] + ' 答错了';
        document.getElementById('duelTip').style.color = COL[p][0];
      }
    }

    /* ══════ 结算 ══════ */
    function over(winIdx) {
      var lose = 1 - winIdx;
      var box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;z-index:15;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2vmin;background:rgba(8,11,17,.94);text-align:center';
      box.innerHTML =
        '<div style="font-size:9vmin;font-weight:900;color:' + COL[winIdx][0] + '">' +
        NAMES[winIdx] + ' 赢</div>' +
        '<div style="font-size:5.4vmin;font-weight:900">' +
        '<span style="color:#ff6b6b">' + score[0] + '</span>' +
        '<span style="color:#8794a7"> : </span>' +
        '<span style="color:#5bb8ff">' + score[1] + '</span></div>' +
        '<div style="font-size:3vmin;color:#ff8fa0">' +
        NAMES[lose] + ' 错 ' + wrong[lose] + ' 个　' + NAMES[winIdx] + ' 错 ' + wrong[winIdx] + ' 个</div>' +
        '<div style="font-size:2.6vmin;color:#8794a7">模式：' +
        (mode === 'solo' ? '各答各的' : '抢答') + '　题型：选择 + 拼写</div>';
      root.appendChild(box);
      ctx.finish(NAMES[winIdx] + ' 赢 ' + score[0] + ' : ' + score[1]);
    }

    pickMode();

    return {
      destroy: function () {
        dustOn = false;
        if (aura.parentNode) aura.parentNode.removeChild(aura);
        if (cv.parentNode) cv.parentNode.removeChild(cv);
        window.removeEventListener('resize', sizeDust);
      }
    };
  }
});
