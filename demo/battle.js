/* ══════════ 玩法：单词行动（单人 · 答题开火）══════════
   参考 B 站《刘晓艳行动》的通用机制：答题 → 开火 / 掉血。
   只借机制，不搬肖像、台词、语音、原有 UI。

   一个人打暗影 BOSS：
     看英文选中文，答对 → 开火打 BOSS 一格血
                     答错 → 自己掉一格血，显示正确答案
     BOSS 血光 = 赢；自己血光 = 输；5 题打完按剩余血判。
     错的词留到结算，进错题本。

   美术：Canvas 手绘几何暗影怪 + 红蓝血条 + 弹道粒子。
   不用外部图片（深色极简风格，不缝合像素素材）。
   科目：英语（看英选中）。
*/
LG.register({
  id: 'battle',
  kind: 'game',
  name: '🛡️ 单词行动',
  goal: '答对就开火打掉 BOSS 的血，别让自己血光',
  desc: '一个人打 BOSS：看英文选中文，答对开火、答错掉血，5 题定胜负',
  subjects: ['en'],

  mount: function (root, ctx) {
    var MAXQ = 5, BOSS_HP = 5, HERO_HP = 3;
    var COL = { boss: '#ff5c6c', hero: '#5bb8ff', gold: '#ffc857', dim: '#8794a7' };

    var bossHP = BOSS_HP, heroHP = HERO_HP;
    var idx = 0, right = 0, streak = 0, bestStreak = 0;
    var wrongList = [], done = false;
    var cur = null, opts = [], answered = false;
    var pool = [], qnum = 0;

    /* 动画状态 */
    var shots = [], fx = [], bossShake = 0, heroFlash = 0, floaters = [];
    var raf = 0, t0 = 0;

    /* ── DOM ── */
    root.innerHTML =
      '<div id="btWrap" style="position:relative;display:flex;flex-direction:column;' +
        'height:100%;width:100%;gap:1.2vmin">' +
        '<canvas id="btCv" style="position:absolute;inset:0;width:100%;height:100%;' +
          'z-index:0;pointer-events:none"></canvas>' +
        '<div style="position:relative;z-index:1;display:flex;flex-direction:column;' +
          'height:100%;gap:1.2vmin">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;' +
            'font-size:2.4vmin;font-weight:900;color:' + COL.boss + '">' +
            '<span>暗影 BOSS</span><span id="btBossHp">♥♥♥♥♥</span></div>' +
          '<div id="btHero" style="flex:0 0 auto;font-size:2.2vmin;font-weight:900;' +
            'color:' + COL.hero + '">我方 <span id="btHeroHp">♥♥♥</span></div>' +
          '<div id="btWord" style="flex:1 1 auto;display:flex;align-items:center;' +
            'justify-content:center;text-align:center;font-size:min(10vmin,54px);' +
            'font-weight:900;color:#eef3f9;line-height:1.05;min-height:12vmin"></div>' +
          '<div id="btOpts" style="flex:0 0 auto;display:grid;' +
            'grid-template-columns:1fr 1fr;gap:1vmin"></div>' +
          '<div id="btTip" style="flex:0 0 auto;height:4vmin;font-size:2.6vmin;' +
            'text-align:center;color:' + COL.dim + '"></div>' +
        '</div>' +
      '</div>';

    var cv = root.querySelector('#btCv');
    var g = cv.getContext ? cv.getContext('2d') : null;
    var elWord = root.querySelector('#btWord');
    var elOpts = root.querySelector('#btOpts');
    var elTip = root.querySelector('#btTip');
    var elBossHp = root.querySelector('#btBossHp');
    var elHeroHp = root.querySelector('#btHeroHp');
    var W = 0, H = 0, dpr = 1;

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: 360, height: 640 };
      W = r.width || 360; H = r.height || 640;
      cv.width = W * dpr; cv.height = H * dpr;
      if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    if (window.addEventListener) window.addEventListener('resize', size);

    /* ── 音效：现场合成，不引外部文件 ── */
    var AC = null;
    function ac() {
      if (AC) return AC;
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
      return AC;
    }
    function tone(f, d, type, v, to) {
      try {
        var c = ac(); if (!c) return;
        var o = c.createOscillator(), gain = c.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + d);
        gain.gain.value = v == null ? .09 : v;
        gain.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
        o.connect(gain); gain.connect(c.destination);
        o.start(); o.stop(c.currentTime + d + .02);
      } catch (e) {}
    }
    var sfx = {
      fire:  function () { tone(900, .12, 'square', .08, 240); },
      hit:   function () { tone(160, .18, 'sawtooth', .10, 70); },
      hurt:  function () { tone(220, .22, 'sawtooth', .10, 90); },
      win:   function () { tone(523, .10, 'triangle', .09, 660); setTimeout(function () { tone(784, .22, 'triangle', .09, 990); }, 110); },
      lose:  function () { tone(300, .30, 'sine', .09, 120); }
    };

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    function hearts(n, max, color) {
      var s = '';
      for (var i = 0; i < max; i++) s += i < n ? '♥' : '♡';
      return '<span style="color:' + color + '">' + s + '</span>';
    }

    /* ── 出题 ── */
    function nextQ() {
      if (done) return;
      if (idx >= MAXQ) return settle();
      var d = (ctx.dict || []).filter(function (w) { return w.trans && w.trans.length; });
      if (!d.length) { elWord.textContent = '没有词库'; return; }
      if (!pool.length) pool = shuffle(d.slice());
      cur = pool.pop(); qnum++;
      var rightT = cur.trans[0];
      var others = d.filter(function (x) { return x.trans[0] !== rightT; });
      opts = [rightT];
      while (opts.length < 4 && others.length) {
        opts.push(others.splice(Math.random() * others.length | 0, 1)[0].trans[0]);
      }
      while (opts.length < 4) opts.push('—');
      shuffle(opts);
      answered = false;
      elWord.textContent = cur.name;
      elTip.textContent = '第 ' + qnum + '/' + MAXQ + ' 题　' +
        (streak >= 2 ? '连对 ' + streak : '答对就开火');
      elTip.style.color = COL.dim;
      elOpts.innerHTML = '';
      opts.forEach(function (o) {
        var b = document.createElement('div');
        b.textContent = o;
        b.style.cssText = 'display:flex;align-items:center;justify-content:center;' +
          'text-align:center;border-radius:1.4vmin;font-size:min(4vmin,21px);' +
          'font-weight:800;padding:1.3vmin .6vmin;background:#1a2230;' +
          'border:2px solid #2a3644;color:#eef3f9;user-select:none;cursor:pointer';
        b.onclick = function () { pick(b, o, rightT); };
        elOpts.appendChild(b);
      });
    }

    /* ── 答题 → 开火 / 掉血 ── */
    function pick(el, choice, rightT) {
      if (answered || done) return;
      answered = true;
      Array.prototype.forEach.call(elOpts.children, function (b) { b.style.pointerEvents = 'none'; });

      if (choice === rightT) {
        right++; streak++;
        if (streak > bestStreak) bestStreak = streak;
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.22)';
        elTip.textContent = '开火！'; elTip.style.color = '#3ddc97';
        ctx.onResult(cur.name, true, 2);
        sfx.fire();
        fire(function () { sfx.hit(); });
      } else {
        streak = 0;
        if (wrongList.indexOf(cur) < 0) wrongList.push(cur);
        el.style.borderColor = COL.boss;
        el.style.background = 'rgba(255,92,108,.18)';
        Array.prototype.forEach.call(elOpts.children, function (b) {
          if (b.textContent === rightT) b.style.borderColor = '#3ddc97';
        });
        elTip.textContent = '正确答案：' + rightT; elTip.style.color = COL.boss;
        ctx.onResult(cur.name, false, 0);
        sfx.hurt();
        heroHP--; heroFlash = 1;
        updateHP();
        if (heroHP <= 0) return setTimeout(function () { settle(true); }, 500);
      }
      idx++;
      updateHP();
      setTimeout(nextQ, 850);
    }

    function updateHP() {
      elBossHp.innerHTML = hearts(bossHP, BOSS_HP, COL.boss);
      elHeroHp.innerHTML = hearts(heroHP, HERO_HP, COL.hero);
    }

    /* 弹道：从底部炮口飞向 BOSS，命中扣血 */
    function fire(onHit) {
      var sx = W * .5, sy = H * .82, tx = W * .5, ty = H * .24;
      shots.push({ x: sx, y: sy, tx: tx, ty: ty, t: 0, onHit: onHit });
    }

    /* ── 结算 ── */
    function settle(heroDead) {
      if (done) return;
      done = true;
      var win = heroDead ? false : (bossHP <= 0 || bossHP < heroHP);
      win ? sfx.win() : sfx.lose();
      if (ctx.stage) ctx.stage('单词行动 ' + (win ? '胜利' : '失败') + ' ' + right + '/' + MAXQ);
      var wrongTxt = wrongList.length
        ? wrongList.map(function (w) { return w.name; }).join(' / ')
        : '无';
      var box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;z-index:20;display:flex;' +
        'flex-direction:column;align-items:center;justify-content:center;gap:1.8vmin;' +
        'padding:5vmin;text-align:center;background:rgba(8,11,17,.95)';
      box.innerHTML =
        '<div style="font-size:9vmin;font-weight:900;color:' + (win ? '#3ddc97' : COL.boss) + '">' +
          (win ? '胜利' : '失败') + '</div>' +
        '<div style="font-size:3.4vmin;color:#eef3f9">答对 ' + right + '/' + MAXQ +
          '　最佳连对 ' + bestStreak + '</div>' +
        '<div style="font-size:2.8vmin;color:' + COL.gold + ';max-width:90%;line-height:1.5">' +
          '这几个再记一遍：' + wrongTxt + '</div>';
      var again = document.createElement('div');
      again.textContent = '再来一局';
      again.style.cssText = 'margin-top:1vmin;padding:1.4vmin 4vmin;border-radius:1.4vmin;' +
        'background:#1c2531;border:2px solid #2a3644;color:#cfd8e3;' +
        'font-size:3vmin;font-weight:900;cursor:pointer';
      again.onclick = function () {
        bossHP = BOSS_HP; heroHP = HERO_HP; idx = 0; right = 0;
        streak = 0; bestStreak = 0; wrongList = []; pool = []; qnum = 0;
        shots = []; fx = []; floaters = []; done = false;
        box.remove(); updateHP(); nextQ();
      };
      box.appendChild(again);
      root.appendChild(box);
      ctx.finish('单词行动 ' + (win ? '胜利' : '失败') + ' ' + right + '/' + MAXQ +
        (wrongList.length ? '｜错词 ' + wrongList.length : ''));
    }

    /* ── Canvas 绘制 ── */
    function draw(ts) {
      if (!g) { raf = 0; return; }
      var dt = Math.min(32, ts - (t0 || ts)) / 1000; t0 = ts;
      g.clearRect(0, 0, W, H);

      var cx = W * .5, cy = H * .24, R = Math.min(W * .26, H * .13);
      if (bossShake > 0) bossShake = Math.max(0, bossShake - dt * 3);
      var ox = bossShake ? (Math.random() - .5) * 12 * bossShake : 0;

      /* 暗影 BOSS：椭圆身体 + 双眼 + 底部触手（几何形，不画具体人物） */
      g.save(); g.translate(cx + ox, cy);
      var grd = g.createRadialGradient(0, 0, R * .2, 0, 0, R * 1.5);
      grd.addColorStop(0, 'rgba(255,92,108,.22)');
      grd.addColorStop(1, 'rgba(255,92,108,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(0, 0, R * 1.5, 0, 6.284); g.fill();
      g.fillStyle = '#1a1220';
      g.beginPath(); g.ellipse(0, 0, R, R * .82, 0, 0, 6.284); g.fill();
      g.strokeStyle = COL.boss; g.lineWidth = 2; g.stroke();
      /* 触手摆动 */
      g.strokeStyle = '#3a2330'; g.lineWidth = 5; g.lineCap = 'round';
      for (var i = -2; i <= 2; i++) {
        g.beginPath(); g.moveTo(i * R * .3, R * .6);
        g.quadraticCurveTo(i * R * .35 + Math.sin(ts / 400 + i) * 10, R,
          i * R * .4 + Math.sin(ts / 500 + i) * 16, R * 1.25);
        g.stroke();
      }
      /* 眼睛 */
      [-1, 1].forEach(function (s) {
        g.fillStyle = bossHP > 0 ? COL.boss : '#3a2330';
        g.beginPath(); g.ellipse(s * R * .32, -R * .12, R * .16, R * .1, 0, 0, 6.284); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(s * R * .32, -R * .12, R * .04, 0, 6.284); g.fill();
      });
      g.restore();

      /* 玩家炮台 */
      g.fillStyle = COL.hero;
      g.beginPath(); g.moveTo(W * .5 - 16, H * .9); g.lineTo(W * .5 + 16, H * .9);
      g.lineTo(W * .5 + 9, H * .82); g.lineTo(W * .5 - 9, H * .82); g.closePath(); g.fill();
      if (heroFlash > 0) {
        heroFlash = Math.max(0, heroFlash - dt * 2);
        g.fillStyle = 'rgba(255,92,108,' + (heroFlash * .45) + ')';
        g.fillRect(0, 0, W, H);
      }

      /* 弹道 */
      for (var s = shots.length - 1; s >= 0; s--) {
        var b = shots[s];
        b.t += dt * 2.6;
        if (b.t >= 1) {
          bossHP = Math.max(0, bossHP - 1); bossShake = 1;
          updateHP();
          for (var k = 0; k < 10; k++) {
            var a = Math.random() * 6.284;
            fx.push({ x: b.tx, y: b.ty, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 1 });
          }
          if (b.onHit) b.onHit();
          shots.splice(s, 1);
          if (bossHP <= 0) setTimeout(function () { settle(false); }, 450);
          continue;
        }
        var px = b.x + (b.tx - b.x) * b.t, py = b.y + (b.ty - b.y) * b.t;
        g.fillStyle = COL.gold;
        g.beginPath(); g.arc(px, py, 5, 0, 6.284); g.fill();
        g.strokeStyle = 'rgba(255,200,87,.5)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(px, py); g.stroke();
      }

      /* 命中粒子 */
      for (var f = fx.length - 1; f >= 0; f--) {
        var p = fx[f]; p.life -= dt * 1.6;
        if (p.life <= 0) { fx.splice(f, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        g.globalAlpha = p.life; g.fillStyle = COL.gold;
        g.beginPath(); g.arc(p.x, p.y, 3 * p.life, 0, 6.284); g.fill();
        g.globalAlpha = 1;
      }

      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);

    /* ── 开局 ── */
    updateHP();
    nextQ();

    /* 只读状态，给验证和真机排查 */
    function probe() {
      return {
        id: 'battle', bossHP: bossHP, heroHP: heroHP, idx: idx, qnum: qnum,
        right: right, streak: streak, bestStreak: bestStreak,
        wrong: wrongList.map(function (w) { return w.name; }),
        done: done, word: cur ? cur.name : '', opts: opts.slice(),
        shots: shots.length, bossShake: bossShake
      };
    }

    return {
      draw: draw,
      probe: probe,
      destroy: function () {
        if (raf) cancelAnimationFrame(raf);
        if (window.removeEventListener) window.removeEventListener('resize', size);
      }
    };
  }
});
