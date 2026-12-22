/* ══════════ 玩法：口算门（答题 + 队伍倍增）══════════
   机制参考 OpenGame 模板「gate-legion / 草原军团」（Apache-2.0，只借机制不抄代码素材）：
   https://github.com/nexu-io/opengame/tree/main/templates/games/gate-legion

   规则：
     · 开局 10 人，要连闯 6 道门，终点守军 60 人
     · 每道门是一道题：左门、右门各写一个答案（一个对一个错）
     · 选对门 → 队伍 ×2；选错门 → 队伍 −5（最少 1 人）
     · 6 道门走完：队伍 ≥ 60 → 攻下城门；否则算没攻下
     · 键盘 ← / → 对应左 / 右门，触屏直接点门

   和「选择」的区别：不是答完就算，而是要把队伍养够、撑到终点。
*/
LG.register({
  id: 'gate',
  kind: 'game',
  name: '口算门',
  icon: '🚪',
  goal: '答对一道题，队伍翻一倍；走完 6 道门，带够人打下城门',
  subjects: ['en', 'math', 'zh'],
  desc: '左右两道门各是一个答案：选对门队伍 ×2，选错 −5。6 道门走完，人够就打进城',
  mount: function (root, ctx) {
    var N = 6, START = 10, ENEMY = 60, PENALTY = 5;
    var squad = START, round = 0, right = 0, answered = false, over = false;
    var cur = null, opts = null, pool = [];

    if (!document.getElementById('gateCss')) {
      var st = document.createElement('style');
      st.id = 'gateCss';
      st.textContent =
        '#gtGates{display:grid;grid-template-columns:1fr 1fr;gap:2.4vmin;width:100%;flex:1 1 auto;min-height:0}' +
        '.gtGate{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1vmin;' +
        'border-radius:2.6vmin;font-size:5.6vmin;font-weight:900;border:3px solid #2c3644;background:#1a212c;' +
        'color:#e6edf7;transition:transform .07s,background .12s,border-color .12s;text-align:center;padding:2vmin;' +
        'cursor:pointer;user-select:none}' +
        '.gtGate:active{transform:scale(.97)}' +
        '.gtGate .gtArrow{font-size:3.2vmin;color:#8a97a8;font-weight:700}' +
        '.gtGate.ok{background:rgba(61,220,151,.16);border-color:#3ddc97;color:#3ddc97}' +
        '.gtGate.bad{background:rgba(255,92,108,.16);border-color:#ff5c6c;color:#ff5c6c}' +
        '.gtGate.dim{opacity:.28}' +
        '#gtHud{font-size:3vmin;font-weight:800;color:#c9d3e2;text-align:center;padding:.6vmin 0}' +
        '#gtHud b{color:#ffc857}' +
        '#gtHud i{font-style:normal;color:#5c6675;font-weight:600;margin:0 1.4vmin}';
      document.head.appendChild(st);
    }

    root.innerHTML =
      '<div class="lgBox"><div id="gtTag" class="lgTag"></div>' +
      '<div id="gtHud"></div>' +
      '<div id="gtWord" class="lgWord"></div>' +
      '<div id="gtTip" class="lgTip"></div>' +
      '<div id="gtGates"></div></div>';

    var elTag = root.querySelector('#gtTag');
    var elHud = root.querySelector('#gtHud');
    var elWord = root.querySelector('#gtWord');
    var elTip = root.querySelector('#gtTip');
    var elGates = root.querySelector('#gtGates');

    function refill() {
      var d = (ctx.dict || []).slice();
      for (var i = d.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = d[i]; d[i] = d[j]; d[j] = t;
      }
      pool = d;
    }

    function hud() {
      elTag.textContent = '第 ' + Math.min(round + 1, N) + ' / ' + N + ' 道门';
      elHud.innerHTML = '队伍 <b>' + squad + '</b> 人<i>·</i>守军 <b>' + ENEMY + '</b> 人';
      ctx.stage && ctx.stage('口算门　第 ' + Math.min(round + 1, N) + '/' + N + ' 道门　队伍 ' + squad + ' 人');
    }

    function next() {
      if (round >= N) return finish();
      if (!(ctx.dict && ctx.dict.length)) {
        elWord.textContent = '没有词库';
        return;
      }
      if (!pool.length) refill();
      answered = false;
      cur = pool.shift();
      var rightT = (cur.trans && cur.trans[0]) || cur.name;
      var wrongT = null;
      var src = (ctx.dict || []);
      for (var tries = 0; tries < 30 && !wrongT; tries++) {
        var x = src[Math.floor(Math.random() * src.length)];
        var xt = (x.trans && x.trans[0]) || x.name;
        if (xt && xt !== rightT) wrongT = xt;
      }
      if (!wrongT) wrongT = '（另一个）';
      opts = [{ t: rightT, ok: true }, { t: wrongT, ok: false }];
      if (Math.random() < 0.5) opts.reverse();

      elWord.textContent = cur.name;
      elTip.textContent = '';
      elGates.innerHTML = '';
      opts.forEach(function (o, i) {
        var g = document.createElement('div');
        g.className = 'gtGate';
        g.innerHTML = '<div class="gtArrow">' + (i === 0 ? '← 左门' : '右门 →') + '</div>' +
          '<div>' + o.t + '</div>';
        g.onclick = function () { choose(i); };
        elGates.appendChild(g);
      });
      hud();
    }

    function choose(i) {
      if (answered || over || !opts || !opts[i]) return;
      answered = true;
      var ok = opts[i].ok;
      var gs = elGates.children;
      for (var k = 0; k < gs.length; k++) {
        if (k === i) gs[k].classList.add(ok ? 'ok' : 'bad');
        else if (opts[k].ok) gs[k].classList.add('ok');
        else gs[k].classList.add('dim');
      }
      if (ok) {
        right++;
        squad *= 2;
        elTip.textContent = '✅ 选对了！队伍 ×2 → ' + squad + ' 人';
      } else {
        squad = Math.max(1, squad - PENALTY);
        elTip.textContent = '❌ 选错了，队伍 −' + PENALTY + ' → ' + squad + ' 人';
      }
      ctx.onResult(cur.name, ok, ok ? 2 : 0);
      round++;
      hud();
      setTimeout(next, 1000);
    }

    function finish() {
      over = true;
      var win = squad >= ENEMY;
      elWord.textContent = win ? '攻下城门！' : '没攻下……';
      elHud.innerHTML = '队伍 <b>' + squad + '</b> 人<i>·</i>守军 <b>' + ENEMY + '</b> 人';
      elTip.textContent = (win ? '队伍够 ' + ENEMY + ' 人了' : '再答对几道就够了') +
        '　答对 ' + right + '/' + N;
      elGates.innerHTML = '';
      elGates.style.gridTemplateColumns = '1fr';
      var b = document.createElement('div');
      b.className = 'gtGate';
      b.innerHTML = '<div class="gtArrow">↻</div><div>再来一局</div>';
      b.onclick = function () {
        squad = START; round = 0; right = 0; answered = false; over = false;
        elGates.style.gridTemplateColumns = '';
        refill(); next();
      };
      elGates.appendChild(b);
      ctx.finish('口算门：答对 ' + right + '/' + N + '，' + (win ? '攻下城门 🎉' : '没攻下'));
      ctx.stage && ctx.stage('口算门　' + (win ? '攻下城门' : '没攻下') + '　答对 ' + right + '/' + N);
    }

    function onKey(e) {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.key === 'ArrowLeft') choose(0);
      else if (e.key === 'ArrowRight') choose(1);
    }
    document.addEventListener('keydown', onKey);

    /* 自动化测试钩子（和 siege 的 __sg 同一套写法） */
    window.__gate = {
      state: function () {
        return {
          round: round, squad: squad, enemy: ENEMY, right: right,
          answered: answered, over: over,
          word: cur ? cur.name : null,
          opts: opts ? opts.map(function (o) { return o.t; }) : null,
          okIndex: opts ? (opts[0].ok ? 0 : 1) : -1
        };
      },
      choose: choose,
      restart: function () {
        squad = START; round = 0; right = 0; answered = false; over = false;
        elGates.style.gridTemplateColumns = '';
        refill(); next();
      }
    };

    refill();
    next();
  }
});
