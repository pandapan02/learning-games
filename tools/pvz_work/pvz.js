/* ══════════ 玩法：单词守卫（PVZ 传送带模式）══════════
   核心循环（跟 PVZ 传送带一致）：
     快判题（看义选词 / 看词选义 / 缺一字母）→ 答对推进传送带，出一张植物卡
     玩家把卡放到草地格子 → 植物自己攻击
     僵尸自己往左走，碰到植物就啃；走到最左 = 一次突破
     一命通：某一路保底用光后再被突破，僵尸进屋，立刻失败
     三波共 15 只，处理完通关

   节奏原则：
     不设题目计时；僵尸本身就是压力。
     不会做可以跳过，跳过不出植物、直接下一题。
     开局给一张射手 + 一张坚果：先能反抗，再慢慢补。射手必须答题换——攻击力不白送；
     出货权重随波次移动：第一档 7:1（几乎全射手），第二档 3:1，第三档 5:3（僵尸厚了，墙才有用）。
     植物靠答题递增，射手射速也随波次提升：1.1 → 0.95 → 0.80 秒。
     僵尸也递增：每 5 只一档，血量 5 → 8 → 12，速度 .24 → .30 → .36，
     出怪间隔 4.2 → 3.6 → 3.0 秒。
     僵尸从右侧场内进场，射手射程 2.8 格，不会隔屏秒杀。

   保底（每路一台割草机，共 3 台）：
     某一路被突破时，清空那一路所有僵尸，那一台的保底作废。
     同一路第二次被突破就没有保底了，直接判负。
     保底清掉的僵尸计入「处理数」，所以被清过也能推进波次、也能通关，
     但结算会写清「挡下几只 · 保底清掉几只」。

   答错：同一题再给一次机会（不换题、不往下传）。
     第一次答错：点错的项划掉，再随机排除一个错项；
     同一题再错一次：这题就过了，不出植物，进下一题。
     不把补偿带到下一题 —— 不降低难度。

   结算要说清输在哪（Rovio L3 归因）：
     结束页不只报数字，要能回答三件事——
       漏了哪几个词（带释义）、错在哪类题、卡有没有没种下去。
     通关页同样列错词，避免「通关了就忘」。

   美术：先用文字/符号代替，不搬 PVZ 的角色形象（版权）。
   音效现场合成。
*/
LG.register({
  id: 'pvz',
  kind: 'game',
  name: '🌱 单词守卫',
  goal: '答题换植物，把僵尸挡在草地左边',
  desc: '传送带模式：答对出题拿植物，摆好位置让植物自动打；每路一台保底，同一路被突破两次才输',
  subjects: ['en'],

  mount: function (root, ctx) {
    /* ── 验收钩子（借 ethanplusai/zombies 的 __errors/__stats 做法）──
       冒烟测试读 window.__pvzQA.errors（帧循环里被捕获的运行错）和 window.__pvzQA.stats（每局结算）。
       用 __pvzQA 命名：试玩壳的调试口 window.__pvz 存的是游戏实例，不能撞。
       纯观测：不参与玩法判定，window 不可用或只读时静默降级。 */
    var HOOK = null;
    try {
      window.__pvzQA = window.__pvzQA || { errors: [], stats: null };
      HOOK = window.__pvzQA;
    } catch (e) { HOOK = null; }
    function hookErr(where, e) {
      if (!HOOK) return;
      HOOK.errors.push({ where: where, msg: String((e && e.message) || e) });
    }
    var t0 = Date.now();

    /* ── 移动端五项防护（对照 dead-ronin 补齐）──
       长按不弹系统选择、不触发双击缩放、不整页回弹。
       只作用在玩法根元素：试验台菜单和其它玩法的滚动不受影响。 */
    try {
      root.style.touchAction = 'none';
      root.style.userSelect = 'none';
      root.style.webkitUserSelect = 'none';
      root.style.webkitTouchCallout = 'none';
      root.style.overscrollBehavior = 'none';
    } catch (e) { /* 样式失败不影响玩法 */ }

    var LANES = 3, COLS = 5, MAXBELT = 4;
    var WAVE_SIZE = 5;
    var WAVES = [
      { hp: 5,  speed: .24, spawn: 4.2, label: '试探' },
      { hp: 8,  speed: .30, spawn: 3.6, label: '加压' },
      { hp: 12, speed: .36, spawn: 3.0, label: '强攻' }
    ];
    var WIN_KILL = WAVE_SIZE * WAVES.length;
    var RANGE = 2.8;
    var SHOOTER_CD = [1.1, .95, .80];
    /* 同路排队间距（格）。像素僵尸视觉宽 ch*.78=78px，一格 cw=72px，
       只靠生成间隔会叠图（最坏 65px）。借 rps.js 的同路分离：后一只不贴前一只。
       只改站位，不改血量/速度/射程/胜负判定。 */
    var Z_GAP = 1.1;

    /* 出货权重跟着波次走：开局要有反抗力，所以前一档几乎全是射手；
       僵尸越厚，坚果越有用，所以第三档把墙的比例提上来。
       （这是"优先级权重"：不是随机比例固定，是随难度移动） */
    var POOL_BY_WAVE = [
      ['shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'wall'], /* 7:1 */
      ['shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'wall', 'wall'],    /* 3:1 */
      ['shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'wall', 'wall', 'wall']        /* 5:3 */
    ];
    var CFG = { pool: POOL_BY_WAVE[0] };
    var PLANT = {
      shooter: { name: '射手', hp: 3, cd: 1.1, color: '#3ddc97' },
      wall:    { name: '坚果', hp: 8, cd: 0,   color: '#c8a165' }
    };

    /* ── 像素素材（OpenGameArt CC0，见 assets/SOURCES.md）──
       只换外观，不碰任何玩法数值。切图坐标沿用旧像素试玩版验证过的参数：
       植物图集 576×384，每格 48×48；射手取 (144,144)，坚果取 (0,0)。
       僵尸序列帧 4 帧，按动画步进切 background-position。 */
    var ASSET = {
      plant: './assets/pixel/plant_enemies.png',
      zombieA: './assets/pixel/zombieA_walk.png',
      zombieB: './assets/pixel/zombieB_walk.png'
    };
    var SPRITE = { shooter: { sx: 144, sy: 144 }, wall: { sx: 0, sy: 0 } };
    function plantSprite(t, size) {
      var s = SPRITE[t] || SPRITE.shooter;
      var el = document.createElement('div');
      el.className = 'pxSprite';
      el.title = PLANT[t].name;
      el.style.cssText =
        'width:48px;height:48px;flex:0 0 auto;' +
        'background-image:url("' + ASSET.plant + '");' +
        'background-size:576px 384px;' +
        'background-position:-' + s.sx + 'px -' + s.sy + 'px;' +
        'image-rendering:pixelated;transform:scale(' + (size / 48) + ');' +
        'transform-origin:center';
      return el;
    }
    function zombieFrame(z) { return Math.floor(z.anim * 8) % 4; }

    var cfg = CFG; /* 保留别名：万一有地方按 cfg 取配置 */
    var grid = [], zombies = [], peas = [], belt = [], selected = -1;
    var breaks = 0, killed = 0, spawnTimer = 0, seq = 0, answered = 0, right = 0, skipped = 0;
    /* 归因记录：错过的词、突破发生在第几波、有几张卡没种下去 */
    var wrongList = [], skipList = [], breakWaves = [], dropped = 0, retried = false;
    /* 保底：每路一台割草机，被突破一次清空那一路；用光了这路再被突破就输 */
    var mowers = [true, true, true], mowed = 0, fatalLane = 0;
    var cur = null, opts = [], qtype = 'choice', solved = false, answerKey = '';
    var shovelMode = false, hintsLeft = 3, hintTimer = 0, wrongStreak = 0, hintUsedThisQ = false;
    var done = false, lastTs = 0, raf = 0, timers = [];
    var FW = 360, FH = 300, cw = FW / COLS, ch = FH / LANES;

    /* ── DOM ── */
    root.innerHTML =
      '<div id="pvWrap" style="--u:3.9px;display:flex;flex-direction:column;height:100%;width:100%;' +
        'gap:calc(1*var(--u));position:relative">' +
        '<div id="pvStat" style="flex:0 0 auto;display:flex;justify-content:space-between;' +
          'font-size:calc(2.4*var(--u));font-weight:900;color:#eef3f9"></div>' +
        '<div id="pvQuiz" style="flex:0 0 auto;min-height:calc(15*var(--u))"></div>' +
        '<div id="pvField" style="flex:1 1 auto;position:relative;min-height:calc(24*var(--u));' +
          'border:2px solid #2a3644;border-radius:calc(1.4*var(--u));overflow:hidden;background:#101820">' +
          '<div id="pvGrass" style="position:absolute;inset:0;display:grid;' +
            'grid-template-columns:repeat(' + COLS + ',1fr);' +
            'grid-template-rows:repeat(' + LANES + ',1fr)"></div>' +
          '<div id="pvActors" style="position:absolute;inset:0;pointer-events:none"></div>' +
        '</div>' +
        '<div id="pvBelt" style="flex:0 0 auto;display:flex;gap:calc(1*var(--u));justify-content:center;' +
          'min-height:calc(9*var(--u));padding:calc(1*var(--u));background:#0d1420;border:2px solid #2a3644;' +
          'border-radius:calc(1.4*var(--u))"></div>' +
        '<div id="pvTools" style="flex:0 0 auto;display:flex;justify-content:center;gap:calc(1.2*var(--u))">' +
          '<div id="pvShovel" style="padding:calc(0.5*var(--u)) calc(1.6*var(--u));border-radius:calc(1*var(--u));' +
            'background:#101a26;border:2px solid #2a3644;color:#cfd8e3;font-size:calc(2.4*var(--u));' +
            'font-weight:800;cursor:pointer;user-select:none">铲子</div>' +
          '<div id="pvHint" style="padding:calc(0.5*var(--u)) calc(1.6*var(--u));border-radius:calc(1*var(--u));' +
            'background:#101a26;border:2px solid #2a3644;color:#cfd8e3;font-size:calc(2.4*var(--u));' +
            'font-weight:800;cursor:pointer;user-select:none">💡 提示 3</div>' +
        '</div>' +
        '<div id="pvTip" style="flex:0 0 auto;height:calc(4*var(--u));font-size:calc(2.5*var(--u));' +
          'text-align:center;color:#8794a7"></div>' +
      '</div>';

    var elStat = root.querySelector('#pvStat');
    var elQuiz = root.querySelector('#pvQuiz');
    var elField = root.querySelector('#pvField');
    var elGrass = root.querySelector('#pvGrass');
    var elActors = root.querySelector('#pvActors');
    var elBelt = root.querySelector('#pvBelt');
    var elTip = root.querySelector('#pvTip');
    var elWrap = root.querySelector('#pvWrap');
    var elShovel = root.querySelector('#pvShovel');
    var elHint = root.querySelector('#pvHint');

    /* ── 尺寸单位：跟容器走，不跟视口走 ──
       vmin 是视口基准。独立页面（demo/pvz.html）没问题，因为容器≈视口；
       但挂进玩法试验台时 header 占了高度、容器比视口小，vmin 就偏大，会把
       field 挤扁；反过来 1080p 白板上 1vmin=10.8px，整套放大约 2.8 倍
       （games/memory.css 踩过同一个坑，它的解法是 clamp 上下界）。
       所以这里取「容器的短边 ÷100」当单位，再夹住上下界：
         下界 3px —— 字号再小就点不清、看不清了
         上界 7px —— 白板上不放大过头，远距离仍可读
       全部尺寸都写成 calc(N*var(--u))，只改这一个变量就能整体缩放。 */
    var U = 3.9;
    function unit() {
      var w = root.clientWidth, h = root.clientHeight;
      if (!w || !h) return;
      var v = Math.min(w, h) / 100;
      v = Math.max(3, Math.min(7, v));
      if (Math.abs(v - U) < 0.02) return;
      U = v;
      if (elWrap && elWrap.style.setProperty) {
        elWrap.style.setProperty('--u', v.toFixed(2) + 'px');
      }
    }
    unit();

    /* 场地尺寸必须实时跟：题目区高度会随题型变（两道四选项 vs 缺字母），
       field 一缩，ch 就变了。只量一次的话草地格子变了、僵尸还按旧尺寸摆，就对不上。 */
    function measure() {
      unit();   /* 单位变了，下面量到的宽高才是新尺度下的 */
      var w = elField.clientWidth, h = elField.clientHeight;
      if (w > 0) FW = w;
      if (h > 0) FH = h;
      cw = FW / COLS; ch = FH / LANES;
    }
    measure();
    var ro = null;
    if (window.ResizeObserver) {
      try {
        ro = new window.ResizeObserver(measure);
        ro.observe(elField);
        ro.observe(elQuiz);
        ro.observe(root);      /* 试验台切换玩法/改窗口时，容器本身也会变 */
      } catch (e) { ro = null; }
    }
    if (window.addEventListener) window.addEventListener('resize', measure);

    /* ── 音效：交给 SfxKit（jsfxr 合成公式），本文件不再自己振荡 ── */
    var sfx = (function () {
      var K = (typeof window !== 'undefined' && window.SfxKit) || null;
      if (!K) {
        var noop = function () {};
        return { card: noop, plant: noop, shoot: noop, hit: noop,
                 wrong: noop, win: noop, mow: noop, lose: noop };
      }
      /* 预渲染推到挂载之后，别挡第一帧 */
      setTimeout(function () { try { K.warm(); } catch (e) {} }, 900);
      return {
        card: function () { K.play('card'); },
        plant: function () { K.play('plant'); },
        shoot: function () { K.play('shoot'); },
        hit: function () { K.play('hit'); },
        wrong: function () { K.play('wrong'); },
        win: function () { K.play('win'); },
        mow: function () { K.play('mow'); },
        lose: function () { K.play('lose'); }
      };
    })();

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    function cardOf(t) {
      var p = PLANT[t];
      var b = document.createElement('div');
      b.style.cssText = 'flex:1;display:flex;align-items:center;justify-content:center;' +
        'border-radius:calc(1*var(--u));' +
        'background:' + p.color + '22;border:2px solid ' + p.color + ';' +
        'cursor:pointer;user-select:none';
      b.appendChild(plantSprite(t, Math.min(FH * .22, 40)));
      return b;
    }
    function optOf(text, ok, rightT, box) {
      var b = document.createElement('div');
      b.textContent = text;
      b.dataset.ok = ok ? '1' : '0';
      b.style.cssText = 'display:flex;align-items:center;justify-content:center;' +
        'text-align:center;border-radius:calc(1*var(--u));font-size:calc(2.6*var(--u));font-weight:800;' +
        'padding:calc(1*var(--u));background:#1a2230;border:2px solid #2a3644;color:#eef3f9;' +
        'cursor:pointer;user-select:none';
      b.onclick = function () { answer(b, ok, rightT); };
      box.appendChild(b);
      return b;
    }
    function skipOf(box, rightT) {
      var b = document.createElement('div');
      b.textContent = '不会做，跳过';
      b.style.cssText = 'grid-column:1/-1;margin-top:calc(0.4*var(--u));padding:calc(0.8*var(--u));' +
        'text-align:center;border-radius:calc(1*var(--u));font-size:calc(2.2*var(--u));font-weight:700;' +
        'background:#121a24;border:1px dashed #4a586a;color:#8794a7;' +
        'cursor:pointer;user-select:none';
      b.onclick = function () { answer(null, false, rightT, true); };
      box.appendChild(b);
    }
    /* 同一题的第一次答错：随机划掉一个错项（只此一次、只这一题） */
    function eliminateOne(box) {
      if (!box) return;
      var cands = [];
      for (var i = 0; i < box.children.length; i++) {
        var ch = box.children[i];
        if (ch.dataset && ch.dataset.ok === '0' && ch.style.pointerEvents !== 'none') cands.push(ch);
      }
      if (!cands.length) return;
      var pick = cands[Math.random() * cands.length | 0];
      pick.dataset.ok = '9';
      pick.onclick = null;
      pick.style.opacity = '.28';
      pick.style.textDecoration = 'line-through';
      pick.style.pointerEvents = 'none';
    }

    /* ── 工具条：铲子 / 提示 ── */
    function paintTools() {
      if (!elShovel || !elHint) return;
      elShovel.style.borderColor = shovelMode ? '#ffc857' : '#2a3644';
      elShovel.style.color = shovelMode ? '#ffc857' : '#cfd8e3';
      elShovel.style.background = shovelMode ? 'rgba(255,200,87,.14)' : '#101a26';
      elHint.textContent = '💡 提示 ' + hintsLeft;
      elHint.style.opacity = hintsLeft > 0 ? '1' : '.4';
    }
    function useHint() {
      if (done || hintsLeft <= 0 || hintUsedThisQ) return false;
      var box = elQuiz.querySelector('#pvOpts');
      if (!box) return false;
      var left = 0;
      for (var i = 0; i < box.children.length; i++) {
        var ch = box.children[i];
        if (ch.dataset && ch.dataset.ok === '0' && ch.style.pointerEvents !== 'none') left++;
      }
      if (!left) return false;
      eliminateOne(box);
      hintUsedThisQ = true;
      hintsLeft--;
      paintTools();
      elTip.textContent = '提示：排除一个错项（还剩 ' + hintsLeft + ' 次）';
      elTip.style.color = '#ffc857';
      return true;
    }
    function armHintTimer() {
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
      hintTimer = setTimeout(function () {
        hintTimer = 0;
        if (done || solved) return;
        useHint();
      }, 6000);
    }

    elShovel.onclick = function () {
      if (done) return;
      shovelMode = !shovelMode;
      if (shovelMode) selected = -1;
      renderBelt();
      paintTools();
      elTip.textContent = shovelMode ? '铲子：点一株植物，把它拔起来放回传送带' : '收起了铲子';
      elTip.style.color = shovelMode ? '#ffc857' : '#8794a7';
    };
    elHint.onclick = function () { useHint(); };

    /* ── 出题：快判题，不做完整拼词 ── */
    function nextQ() {
      if (done) return;
      var d = (ctx.dict || []).filter(function (w) { return w.trans && w.trans.length; });
      if (!d.length) { elQuiz.textContent = '没有词库'; return; }
      cur = d[Math.random() * d.length | 0];
      seq++;
      solved = false;
      retried = false;
      hintUsedThisQ = false;
      var mod = seq % 7;
      qtype = (mod === 1 || mod === 5) ? 'reverse' : (mod === 3 ? 'cloze' : 'choice');
      opts = [];

      if (qtype === 'choice') {
        var rightT = cur.trans[0];
        answerKey = rightT;
        var others = d.filter(function (x) { return x.trans[0] !== rightT; });
        opts = [rightT];
        while (opts.length < 4 && others.length) {
          opts.push(others.splice(Math.random() * others.length | 0, 1)[0].trans[0]);
        }
        while (opts.length < 4) opts.push('—');
        opts = shuffle(opts);
        elQuiz.innerHTML =
          '<div style="font-size:calc(3.4*var(--u));font-weight:900;text-align:center;color:#eef3f9">' +
            cur.name + '</div>' +
          '<div id="pvOpts" style="display:grid;grid-template-columns:1fr 1fr;gap:calc(1*var(--u));margin-top:calc(1*var(--u))"></div>';
        var box = elQuiz.querySelector('#pvOpts');
        opts.forEach(function (o) { optOf(o, o === rightT, rightT, box); });
        skipOf(box, rightT);
        elTip.textContent = '看词选义 · 不会做可跳过，无题目计时';
        elTip.style.color = '#8794a7';
      } else if (qtype === 'reverse') {
        var rightW = cur.name;
        answerKey = rightW;
        var poolW = d.filter(function (x) { return x.name !== rightW; });
        opts = [rightW];
        while (opts.length < 4 && poolW.length) {
          opts.push(poolW.splice(Math.random() * poolW.length | 0, 1)[0].name);
        }
        while (opts.length < 4) opts.push('—');
        opts = shuffle(opts);
        elQuiz.innerHTML =
          '<div style="font-size:calc(3.4*var(--u));font-weight:900;text-align:center;color:#eef3f9">' +
            cur.trans[0] + '</div>' +
          '<div id="pvOpts" style="display:grid;grid-template-columns:1fr 1fr;gap:calc(1*var(--u));margin-top:calc(1*var(--u))"></div>';
        var boxR = elQuiz.querySelector('#pvOpts');
        opts.forEach(function (o) { optOf(o, o === rightW, rightW, boxR); });
        skipOf(boxR, rightW);
        elTip.textContent = '看义选词 · 不会做可跳过，无题目计时';
        elTip.style.color = '#8794a7';
      } else {
        var word = cur.name.toLowerCase().replace(/[^a-z]/g, '');
        if (word.length < 3) { seq++; nextQ(); return; }
        var idx = word.length > 5 ? Math.floor(word.length / 2) : 0;
        answerKey = word.charAt(idx);
        var shown = word.slice(0, idx) + '_' + word.slice(idx + 1);
        var letters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(function (c) { return c !== answerKey; });
        opts = [answerKey];
        while (opts.length < 4 && letters.length) {
          opts.push(letters.splice(Math.random() * letters.length | 0, 1)[0]);
        }
        opts = shuffle(opts);
        elQuiz.innerHTML =
          '<div style="font-size:calc(3*var(--u));font-weight:900;text-align:center;color:#ffc857">' +
            cur.trans[0] + '</div>' +
          '<div style="font-size:calc(5*var(--u));font-weight:900;text-align:center;letter-spacing:calc(0.8*var(--u));' +
            'color:#3ddc97;min-height:calc(6*var(--u))">' + shown + '</div>' +
          '<div id="pvOpts" style="display:grid;grid-template-columns:repeat(4,1fr);gap:calc(1*var(--u))"></div>';
        var boxC = elQuiz.querySelector('#pvOpts');
        opts.forEach(function (o) { optOf(o, o === answerKey, word, boxC); });
        skipOf(boxC, word);
        elTip.textContent = '缺一个字母 · 长词只挖一个空，不会做可跳过';
        elTip.style.color = '#8794a7';
      }
      armHintTimer();
      if (wrongStreak >= 2) useHint();
    }

    function answer(el, ok, rightT, skip) {
      if (solved || done) return;
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
      if (skip) {
        solved = true;
        skipped++;
        skipList.push({ n: cur ? cur.name : '', t: cur ? cur.trans[0] : '', q: qtype });
        elTip.textContent = '已跳过：' + (cur ? cur.name : '');
        elTip.style.color = '#8794a7';
        timers.push(setTimeout(nextQ, 300));
        return;
      }
      if (ok) {
        solved = true;
        answered++;
        right++;
        wrongStreak = 0;
        if (el) { el.style.borderColor = '#3ddc97'; el.style.background = 'rgba(61,220,151,.22)'; }
        ctx.onResult(cur.name, true, 2);
        pushCard();
        sfx.card();
        elTip.textContent = '答对！传送带送出一张植物';
        elTip.style.color = '#3ddc97';
        timers.push(setTimeout(nextQ, 450));
        return;
      }

      /* 答错：不换题，同一题再给一次机会（只一次） */
      sfx.wrong();
      if (el) {
        el.style.borderColor = '#ff5c6c';
        el.style.background = 'rgba(255,92,108,.16)';
        el.style.opacity = '.4';
        el.style.textDecoration = 'line-through';
        el.onclick = null;
        el.style.pointerEvents = 'none';
      }
      if (!retried) {
        retried = true;
        eliminateOne(elQuiz.querySelector('#pvOpts'));
        elTip.textContent = '答错 · 再想一次（已排除一个错项）';
        elTip.style.color = '#ff8fa0';
        armHintTimer();
        return;               /* 留在同一题，不算这题结束 */
      }

      /* 同一题第二次还错：这题就过了，没有植物 */
      solved = true;
      answered++;
      ctx.onResult(cur.name, false, 0);
      wrongList.push({ n: cur.name, t: cur.trans[0], q: qtype });
      wrongStreak++;
      elTip.textContent = '答错：' + rightT + '（没有植物进来）';
      elTip.style.color = '#ff5c6c';
      timers.push(setTimeout(nextQ, 900));
    }

    /* ── 传送带 ── */
    function pushCard() {
      var pool = POOL_BY_WAVE[waveIndex()] || POOL_BY_WAVE[0];
      var t = pool[Math.random() * pool.length | 0];
      if (belt.length >= MAXBELT) { belt.shift(); dropped++; }
      belt.push(t);
      renderBelt();
    }
    function renderBelt() {
      elBelt.innerHTML = '';
      belt.forEach(function (t, i) {
        var b = cardOf(t);
        if (i === selected) b.style.boxShadow = '0 0 0 2px #ffc857';
        b.onclick = function () {
          selected = selected === i ? -1 : i;
          renderBelt();
          elTip.textContent = selected >= 0 ? '已拿「' + PLANT[belt[i]].name + '」，点草地格子放下' : '取消选中';
          elTip.style.color = '#8794a7';
        };
        elBelt.appendChild(b);
      });
      if (!belt.length) {
        elBelt.textContent = '传送带空 · 答对题目拿植物';
        elBelt.style.fontSize = 'calc(2.4*var(--u))';
        elBelt.style.color = '#8794a7';
      }
    }

    /* ── 草地 ── */
    /* 底图：dsh-game-studio 的俯视无缝草地（MIT，2.8KB）。
       铺在 pvGrass 上整块平铺、不改比例，格子只叠一层浅色差和细线——
       这样"哪一格"由格线读，"这是草地"由底图读，两件事不打架。 */
    var GRASS_URL = 'assets/grass.svg';
    function renderGrass() {
      elGrass.innerHTML = '';
      elGrass.style.backgroundImage = 'url(' + GRASS_URL + ')';
      elGrass.style.backgroundSize = '64px 64px';
      elGrass.style.backgroundRepeat = 'repeat';
      elGrass.style.backgroundColor = '#1b2a20';
      grid = [];
      for (var r = 0; r < LANES; r++) {
        grid[r] = [];
        for (var c = 0; c < COLS; c++) {
          var cell = document.createElement('div');
          cell.style.cssText = 'display:flex;align-items:center;justify-content:center;' +
            'cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);' +
            'background:' + ((r + c) % 2 ? 'rgba(0,0,0,.13)' : 'transparent');
          cell.dataset.r = String(r); cell.dataset.c = String(c);
          cell.onclick = function () { plantAt(+this.dataset.r, +this.dataset.c); };
          grid[r][c] = null;
          elGrass.appendChild(cell);
        }
      }
    }
    function cellEl(r, c) { return elGrass.children[r * COLS + c]; }
    function putPlant(r, c, t) {
      var p = { type: t, hp: PLANT[t].hp, cd: PLANT[t].cd, lane: r, col: c, el: null };
      var inner = document.createElement('div');
      inner.style.cssText = 'width:100%;height:100%;display:flex;' +
        'align-items:center;justify-content:center';
      inner.appendChild(plantSprite(t, Math.min(cw, ch) * .72));
      var cell = cellEl(r, c);
      cell.innerHTML = '';
      cell.appendChild(inner);
      p.el = inner;
      grid[r][c] = p;
      return p;
    }
    function plantAt(r, c) {
      if (done) return;
      if (shovelMode) {
        if (!grid[r][c]) {
          elTip.textContent = '这里没有植物';
          elTip.style.color = '#8794a7';
          return;
        }
        var sp = grid[r][c].type;
        grid[r][c] = null;
        cellEl(r, c).innerHTML = '';
        belt.push(sp);
        shovelMode = false;
        paintTools();
        renderBelt();
        sfx.plant();
        elTip.textContent = '铲掉了「' + PLANT[sp].name + '」，放回传送带';
        elTip.style.color = '#8794a7';
        return;
      }
      if (selected < 0) return;
      if (grid[r][c]) return;
      var t = belt[selected];
      putPlant(r, c, t);
      belt.splice(selected, 1); selected = -1;
      renderBelt();
      sfx.plant();
      elTip.textContent = PLANT[t].name + '已种下，会自动攻击';
      elTip.style.color = PLANT[t].color;
    }
    /* ── 波次：每 5 只一档，越往后越强 ── */
    /* 已经处理掉的只数 = 打死的 + 被割草机清掉的；波次与通关都按它算 */
    function handled() { return killed + mowed; }
    function waveIndex() {
      return Math.min(WAVES.length - 1, Math.floor(handled() / WAVE_SIZE));
    }
    function waveInfo() {
      return WAVES[waveIndex()];
    }

    /* ── 僵尸 ── */
    /* 分路不连续：连续两只不出在同一路，避免一命通下被随机数连破同一路 */
    var lastLane = -1;
    function pickLane() {
      var cand = [];
      for (var i = 0; i < LANES; i++) if (i !== lastLane) cand.push(i);
      var l = cand[Math.random() * cand.length | 0];
      lastLane = l;
      return l;
    }
    function spawnZombie() {
      var wv = waveInfo();
      var lane = pickLane();
      var el = document.createElement('div');
      var useB = Math.random() < .5;
      el.style.cssText = 'position:absolute;width:' + (ch * .78) + 'px;height:' + (ch * .94) +
        'px;transform:translate(-50%,-50%);image-rendering:pixelated;' +
        'background-image:url("' + (useB ? ASSET.zombieB : ASSET.zombieA) + '");' +
        'background-size:400% 100%;background-position:0% 0;' +
        'will-change:left;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))';
      elActors.appendChild(el);
      /* 血条独立一层，不跟序列帧缩放，保持清楚的玩法反馈 */
      var bar = document.createElement('div');
      bar.style.cssText = 'position:absolute;width:' + (ch * .5) + 'px;height:4px;' +
        'transform:translate(-50%,-50%);background:#4a1f2a;border-radius:2px;overflow:hidden';
      bar.innerHTML = '<div class="hp" style="height:100%;width:100%;background:#ff5c6c"></div>';
      elActors.appendChild(bar);
      zombies.push({
        el: el, bar: bar.querySelector('.hp'), barEl: bar,
        lane: lane, x: COLS - .15, hp: wv.hp, max: wv.hp, speed: wv.speed,
        eating: null, anim: Math.random() * 2
      });
    }
    function refreshHP(z) {
      if (z.bar) z.bar.style.width = Math.max(0, z.hp / z.max * 100) + '%';
    }
    function placeZombie(z) {
      /* 同路排队：后面那只不越过前面那只 Z_GAP 格，避免像素图叠在一起。
         只压站位不改速度数值；啃植物停住时也保持队形。 */
      for (var q = 0; q < zombies.length; q++) {
        var o = zombies[q];
        if (o === z || o.lane !== z.lane) continue;
        if (o.x < z.x && z.x - o.x < Z_GAP) { z.x = o.x + Z_GAP; break; }
      }
      var cx = z.x * cw, cy = (z.lane + .5) * ch;
      z.el.style.left = cx + 'px';
      z.el.style.top = cy + 'px';
      z.el.style.width = (ch * .78) + 'px';
      z.el.style.height = (ch * .94) + 'px';
      /* 序列帧：啃植物时停在原地走动画，不是只 slide 一张图 */
      z.anim += .045;
      z.el.style.backgroundPosition = (-zombieFrame(z) * 100 / 3) + '% 0';
      /* 血条独立跟随，压在僵尸脚下 */
      if (z.barEl) {
        z.barEl.style.left = cx + 'px';
        z.barEl.style.top = (cy + ch * .42) + 'px';
      }
    }
    function removeZombieEl(z) {
      if (z.el && z.el.parentNode) z.el.parentNode.removeChild(z.el);
      if (z.barEl && z.barEl.parentNode) z.barEl.parentNode.removeChild(z.barEl);
    }
    function killZombie(i) {
      var z = zombies[i];
      removeZombieEl(z);
      zombies.splice(i, 1);
      var before = waveIndex();
      killed++;
      sfx.hit();
      renderStat();
      if (waveIndex() > before && handled() < WIN_KILL) {
        elTip.textContent = '第 ' + (waveIndex() + 1) + ' 波 · ' +
          WAVES[waveIndex()].label + '：僵尸更厚、更快、更密';
        elTip.style.color = '#ffc857';
      }
      if (handled() >= WIN_KILL) finish(true);
    }
    function shoot(plant) {
      var el = document.createElement('div');
      /* 像素弹：方块、硬边、无圆角，跟图集一个风格 */
      el.style.cssText = 'position:absolute;width:10px;height:10px;' +
        'background:#3ddc97;border:2px solid #1b6b48;image-rendering:pixelated;' +
        'transform:translate(-50%,-50%)';
      elActors.appendChild(el);
      peas.push({ el: el, lane: plant.lane, x: plant.col + .5 });
      sfx.shoot();
    }

    /* ── 保底：每路一台割草机，被突破一次就把这一路清空 ── */
    function mowLane(lane, laneNo) {
      for (var i = zombies.length - 1; i >= 0; i--) {
        if (zombies[i].lane !== lane) continue;
        removeZombieEl(zombies[i]);
        zombies.splice(i, 1);
        mowed++;
      }
      mowers[lane] = false;
      sfx.mow();
      renderStat();
      if (handled() >= WIN_KILL) { finish(true); return; }
      var left = 0;
      for (var m = 0; m < LANES; m++) if (mowers[m]) left++;
      elTip.textContent = '第 ' + laneNo + ' 路保底启动：这一路清空（还剩 ' + left + ' 路有保底）';
      elTip.style.color = '#ffc857';
    }

    /* ── 帧循环 ── */
    /* 帧循环包一层：运行错进 HOOK.errors 并停帧，
       不再静默往上抛给 rAF（冒烟测试原来根本看不见）。 */
    function frame(ts) {
      try { frameBody(ts); }
      catch (e) { hookErr('frame', e); done = true; raf = 0; }
    }
    function frameBody(ts) {
      if (done) { raf = 0; return; }
      if (!ro) measure();
      var dt = Math.min(.05, (ts - (lastTs || ts)) / 1000); lastTs = ts;

      /* 生成僵尸：按当前波次的间隔；场上清空时 1.4 秒内必出下一只。
         首只也走这条——进场从 2.2 秒提前到 1.4 秒，开局就有压力；
         波与波的间隙不再出现「等下一只」的空档（治兴趣曲线诊断的 LATE_HOOK 和 t=45 掉坑）。 */
      spawnTimer += dt;
      var gap = zombies.length ? waveInfo().spawn : 1.4;
      if (spawnTimer >= gap && handled() + zombies.length < WIN_KILL) {
        spawnTimer = 0; spawnZombie();
      }

      /* 植物自动攻击 */
      for (var r = 0; r < LANES; r++) {
        for (var c = 0; c < COLS; c++) {
          var p = grid[r][c];
          if (!p || p.type !== 'shooter') continue;
          p.cd -= dt;
          if (p.cd <= 0) {
            var hasTarget = zombies.some(function (z) {
              return z.lane === r && z.x > c && z.x <= c + RANGE;
            });
            if (hasTarget) { shoot(p); p.cd = SHOOTER_CD[waveIndex()]; }
          }
        }
      }

      /* 豌豆飞行 + 命中 */
      for (var i = peas.length - 1; i >= 0; i--) {
        var pea = peas[i];
        pea.x += dt * 3.2;
        var hit = -1;
        for (var j = 0; j < zombies.length; j++) {
          var z = zombies[j];
          if (z.lane === pea.lane && Math.abs(z.x - pea.x) < .45) { hit = j; break; }
        }
        if (pea.x > COLS + 1) hit = -2;
        if (hit !== -1) {
          if (hit >= 0) {
            zombies[hit].hp--;
            refreshHP(zombies[hit]);
            if (zombies[hit].hp <= 0) killZombie(hit);
          }
          if (pea.el.parentNode) pea.el.parentNode.removeChild(pea.el);
          peas.splice(i, 1);
        } else {
          pea.el.style.left = (pea.x * cw) + 'px';
          pea.el.style.top = ((pea.lane + .5) * ch) + 'px';
        }
      }

      /* 僵尸移动 / 啃植物 / 突破 */
      for (var k = zombies.length - 1; k >= 0; k--) {
        var zz = zombies[k];
        var col = Math.floor(zz.x);
        var target = null;
        if (col >= 0 && col < COLS && grid[zz.lane][col]) target = grid[zz.lane][col];
        if (target) {
          target.hp -= dt * 1.5;
          if (target.el) target.el.style.opacity = String(.4 + .6 * (target.hp / PLANT[target.type].hp));
          if (target.hp <= 0) {
            if (target.el.parentNode) target.el.parentNode.removeChild(target.el);
            grid[zz.lane][col] = null;
          }
        } else {
          zz.x -= dt * (zz.speed || .24);
        }
        placeZombie(zz);
        if (zz.x < -.3) {
          var laneNo = zz.lane + 1;
          breaks++;
          breakWaves.push(waveIndex() + 1);
          if (mowers[zz.lane]) {
            /* 有保底：连同这一只，把整路清空（mowLane 内部计 mowed） */
            mowLane(zz.lane, laneNo);
            if (done) return;
            break;
          }
          removeZombieEl(zz);
          zombies.splice(k, 1);
          fatalLane = laneNo;
          renderStat();
          elTip.textContent = '第 ' + laneNo + ' 路保底已经用掉，僵尸进屋';
          elTip.style.color = '#ff5c6c';
          finish(false);
          return;
        }
      }

      raf = requestAnimationFrame(frame);
    }

    function mowerDots() {
      var out = '';
      for (var i = 0; i < LANES; i++) {
        out += '<span style="color:' + (mowers[i] ? '#3ddc97' : '#3a4a58') + '">' +
          (mowers[i] ? '●' : '○') + '</span>' + (i < LANES - 1 ? ' ' : '');
      }
      return out;
    }
    function renderStat() {
      elStat.innerHTML =
        '<span style="color:#ffc857">第 ' + (waveIndex() + 1) + '/' + WAVES.length +
          ' 波 · 已挡 ' + handled() + '/' + WIN_KILL + '</span>' +
        '<span style="color:#8794a7">保底 ' + mowerDots() + '</span>' +
        '<span style="color:#8794a7">跳过 ' + skipped + '</span>';
    }

    /* ── 结算归因（Rovio L3）：说清输在哪、漏了哪些词 ── */
    var QNAME = { choice: '看词选义', reverse: '看义选词', cloze: '缺一个字母' };
    function modeWave() {
      if (!breakWaves.length) return 0;
      var cnt = {}, best = breakWaves[0], bc = 0;
      breakWaves.forEach(function (w) {
        cnt[w] = (cnt[w] || 0) + 1;
        if (cnt[w] > bc) { bc = cnt[w]; best = w; }
      });
      return best;
    }
    function worstQtype() {
      var cnt = {}, best = '', bc = 0;
      wrongList.concat(skipList).forEach(function (x) {
        if (!x.q) return;
        cnt[x.q] = (cnt[x.q] || 0) + 1;
        if (cnt[x.q] > bc) { bc = cnt[x.q]; best = x.q; }
      });
      return bc ? { q: best, n: bc } : null;
    }
    function mowersUsed() {
      var n = 0;
      for (var i = 0; i < LANES; i++) if (!mowers[i]) n++;
      return n;
    }
    function finishReasons() {
      var out = [];
      if (fatalLane) out.push('第 ' + fatalLane + ' 路保底用光了，僵尸进屋');
      if (breaks > 0) out.push('第 ' + modeWave() + ' 波被突破 ' + breaks + ' 次');
      if (mowed) out.push('保底清掉 ' + mowed + ' 只，用掉 ' + mowersUsed() + ' 路割草机');
      var miss = wrongList.length + skipList.length;
      if (miss) {
        out.push('漏了 ' + miss + ' 题（答错 ' + wrongList.length + ' · 跳过 ' + skipList.length + '）');
      } else {
        out.push('一个词都没漏，卡也没浪费');
      }
      if (dropped) out.push(dropped + ' 张卡因传送带满了被挤掉，下次早点种');
      var wq = worstQtype();
      if (wq && wq.n >= 2) out.push('最容易错：' + QNAME[wq.q] + '（' + wq.n + ' 题）');
      return out;
    }
    function missWordRows() {
      var seen = {}, all = [];
      wrongList.concat(skipList).forEach(function (x) {
        if (!x.n || seen[x.n]) return;
        seen[x.n] = 1; all.push(x);
      });
      return all;
    }

    function finish(win) {
      if (done) return;
      done = true;
      win ? sfx.win() : sfx.lose();
      if (ctx.stage) ctx.stage('单词守卫 ' + (win ? '通关' : '失败') + ' ' + killed + '/' + WIN_KILL);
      /* 结算钩子：冒烟测试与调参脚本直接读这份数据，不用再解析 DOM */
      try {
        if (HOOK) HOOK.stats = {
          result: win ? 'win' : 'lose',
          seconds: +((Date.now() - t0) / 1000).toFixed(1),
          wave: waveIndex() + 1, killed: killed, mowed: mowed, dropped: dropped,
          answered: answered, right: right, skipped: skipped, wrong: wrongList.length,
          fatalLane: fatalLane
        };
      } catch (e) { hookErr('stats', e); }
      var box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;z-index:40;display:flex;' +
        'flex-direction:column;align-items:center;justify-content:center;gap:calc(1.2*var(--u));' +
        'padding:calc(2*var(--u));box-sizing:border-box;overflow:auto;' +
        'background:rgba(8,11,17,.96);text-align:center;border-radius:calc(1.4*var(--u))';

      var reasonHTML = finishReasons().map(function (t) {
        return '<div style="color:#ffc857;font-size:calc(2.3*var(--u));font-weight:800">' + t + '</div>';
      }).join('');

      var words = missWordRows();
      var listHTML = '';
      if (words.length) {
        var shown = words.slice(0, 8).map(function (x) {
          return '<div style="display:flex;justify-content:space-between;gap:calc(2.4*var(--u));' +
            'padding:.3calc(5*var(--u)) 0;border-bottom:1px solid #1c2531">' +
            '<b style="color:#ff8fa0">' + x.n + '</b>' +
            '<span style="color:#b9cdc1">' + (x.t || '') + '</span></div>';
        }).join('');
        if (words.length > 8) {
          shown += '<div style="color:#8794a7;padding:.calc(5*var(--u)) 0">还有 ' +
            (words.length - 8) + ' 个没列出</div>';
        }
        listHTML =
          '<div style="font-size:calc(2.2*var(--u));color:#8794a7;margin-top:.calc(6*var(--u))">' +
            (win ? '这局你认错了 ' + words.length + ' 个词，再看一眼' : '没记住的词，就这几个') +
          '</div>' +
          '<div style="width:88%;max-height:calc(20*var(--u));overflow:auto;font-size:calc(2.3*var(--u));' +
            'text-align:left;background:#101820;border:1px solid #1c2531;' +
            'border-radius:calc(1*var(--u));padding:calc(0.8*var(--u)) calc(1.4*var(--u))">' + shown + '</div>';
      } else {
        listHTML = '<div style="font-size:calc(2.4*var(--u));color:#3ddc97;font-weight:800">' +
          '全程零失误</div>';
      }

      box.innerHTML =
        '<div style="font-size:calc(7*var(--u));font-weight:900;line-height:1;color:' +
          (win ? '#3ddc97' : '#ff5c6c') + '">' + (win ? '通关' : '失败') + '</div>' +
        '<div style="font-size:calc(2.5*var(--u));color:#eef3f9">挡下 ' + killed + ' 个 · 保底清 ' + mowed +
          ' 只 · 答对 ' + right + '/' + answered + ' · 跳过 ' + skipped + '</div>' +
        '<div style="display:flex;flex-direction:column;gap:calc(0.4*var(--u))">' + reasonHTML + '</div>' +
        listHTML;

      var again = document.createElement('div');
      again.textContent = '再来一局';
      again.style.cssText = 'margin-top:calc(1*var(--u));padding:calc(1.2*var(--u)) calc(5*var(--u));border-radius:calc(1.2*var(--u));' +
        'background:#1c2531;border:2px solid #2a3644;color:#cfd8e3;font-size:2calc(0.8*var(--u));' +
        'font-weight:900;cursor:pointer';
      again.onclick = function () {
        elActors.innerHTML = ''; zombies = []; peas = [];
        grid = []; belt = []; selected = -1;
        breaks = 0; killed = 0; spawnTimer = 0; answered = 0; right = 0; skipped = 0; seq = 0;
        wrongList = []; skipList = []; breakWaves = []; dropped = 0; retried = false;
        shovelMode = false; hintsLeft = 3; wrongStreak = 0; hintUsedThisQ = false; paintTools();
        mowers = [true, true, true]; mowed = 0; fatalLane = 0; lastLane = -1;
        done = false; lastTs = 0;
        startBoard();
        box.remove();
        raf = requestAnimationFrame(frame);
      };
      box.appendChild(again);
      root.appendChild(box);
      ctx.finish('单词守卫 ' + (win ? '通关' : '失败') + ' 挡下 ' + killed + '/' + WIN_KILL);
    }

    function startBoard() {
      renderGrass(); renderBelt(); renderStat(); nextQ();
      belt = ['shooter', 'wall']; renderBelt();
      paintTools();
      elTip.textContent = '开局一射手一坚果；右边三个点=三路保底';
      elTip.style.color = '#ffc857';
    }

    function start() {
      startBoard();
      spawnTimer = 0;
      raf = requestAnimationFrame(frame);
    }

    start();

    function probe() {
      return {
        id: 'pvz', breaks: breaks, killed: killed,
        wave: waveIndex() + 1, waveLabel: WAVES[waveIndex()].label,
        waveHp: WAVES[waveIndex()].hp, waveSpeed: WAVES[waveIndex()].speed,
        zombies: zombies.map(function (z) { return { lane: z.lane, x: +z.x.toFixed(2), hp: z.hp }; }),
        peas: peas.length,
        belt: belt.slice(), selected: selected,
        grid: grid.map(function (row) { return row.map(function (p) { return p ? p.type : null; }); }),
        qtype: qtype, word: cur ? cur.name : '', opts: opts.slice(),
        answerKey: answerKey, right: right, answered: answered, skipped: skipped, done: done,
        retried: retried, dropped: dropped,
        hintsLeft: hintsLeft, shovelMode: shovelMode, wrongStreak: wrongStreak,
        mowers: mowers.slice(), mowed: mowed, fatalLane: fatalLane, handled: handled(),
        wrongWords: wrongList.map(function (x) { return x.n; }),
        skipWords: skipList.map(function (x) { return x.n; }),
        breakWaves: breakWaves.slice()
      };
    }

    return {
      probe: probe,
      destroy: function () {
        if (raf) cancelAnimationFrame(raf);
        timers.forEach(function (t) { try { clearTimeout(t); } catch (e) {} });
        if (ro && ro.disconnect) { try { ro.disconnect(); } catch (e) {} }
        if (window.removeEventListener) window.removeEventListener('resize', measure);
      }
    };
  }
});
