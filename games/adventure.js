
/* ══════════ 单词冒险 v1.2 ══════════
   第一关 12 金币 + 4 只怪 → 过旗 → 第二关（第一关错的词全变怪）→ 结算

   怪 = 错题本里的词（第一关）+ 本局答错的词（第二关）
   状态：walk / question / done
*/
(function () {
  if (typeof Phaser === 'undefined') {
    LG.register({
      id: 'adventure',
      kind: 'game',   // 三关 + BOSS，有血量
      name: '🗺️ 单词冒险',
      goal: '两关：先闯关，再把错的重新打倒',
      desc: '需要 Phaser，当前没加载到',
      subjects: ['en'],
      mount: function (root) {
        root.innerHTML = '<div style="padding:4vmin;color:#ff8fa0">冒险需要 Phaser。</div>';
        return { destroy: function () {} };
      }
    });
    return;
  }

  var G = null, AC = null;

  /* iOS / 安卓都要在用户手势里创建并 resume，否则一直静音 */
  function unlockAudio() {
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
    } catch (e) {}
  }
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  window.addEventListener('touchstart', unlockAudio, { once: true });

  /* ── 单词发音 ──
     统一走壳里的 LG.speech（它带「设备没英文语音包」的兜底提示），
     这里只保留调用点。

     一处必须注意：第 1 关是「挖空一个字母」，出题时读单词等于把答案念出来。
     所以第 1 关放在答对之后再读，第 2、3 关词已完整显示，出题时就可以读。 */
  function speak(text) { LG.speech.speak(text); }

  /* 音高随连对上升：第 n 次连对升 n 个半音，最多 8 个 */
  function pitchOf(streak) {
    var half = Math.min(Math.max(streak - 1, 0), 8);
    return Math.pow(2, half / 12);
  }

  function tone(type, f0, f1, dur, gain, when) {
    var t = (when || 0) + AC.currentTime;
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function sfx(kind, streak) {
    try {
      unlockAudio();
      if (!AC) return;
      var p = pitchOf(streak || 1);
      if (kind === 'jump') {
        tone('square', 300, 760, 0.13, 0.07);
      } else if (kind === 'coin') {
        /* 两声上行，越连对越高 */
        tone('triangle', 880 * p, 880 * p, 0.07, 0.09);
        tone('triangle', 1320 * p, 1320 * p, 0.12, 0.08, 0.07);
      } else if (kind === 'stomp') {
        /* 打击感：低方波 + 下滑 */
        tone('square', 520, 160, 0.16, 0.1);
        tone('sawtooth', 240, 90, 0.12, 0.05, 0.01);
      } else if (kind === 'level') {
        tone('triangle', 523, 523, 0.14, 0.09);
        tone('triangle', 659, 659, 0.14, 0.09, 0.13);
        tone('triangle', 784, 784, 0.22, 0.1, 0.26);
      } else if (kind === 'wrong') {
        tone('sawtooth', 260, 120, 0.22, 0.07);
      } else if (kind === 'hurt') {
        tone('sawtooth', 180, 60, 0.3, 0.1);
        tone('square', 90, 50, 0.24, 0.06, 0.02);
      } else if (kind === 'star') {
        tone('triangle', 784, 784, 0.12, 0.09);
        tone('triangle', 1047, 1047, 0.12, 0.09, 0.1);
        tone('triangle', 1319, 1319, 0.24, 0.1, 0.2);
      }
    } catch (e) {}
  }

  LG.register({
    id: 'adventure',
    kind: 'game',   // 三关 + BOSS，有血量
    name: '🗺️ 单词冒险',
    goal: '两关：先闯关，再把错的字重新打倒',
    desc: '第一关金币+怪，第二关把刚才错的词全变成怪',
    subjects: ['en'],

    mount: function (root, ctx) {
      root.innerHTML =
        '<style>' +
          '.raBtn{min-width:16vmin;min-height:16vmin;width:16vmin;height:16vmin;' +
            'display:flex;align-items:center;justify-content:center;' +
            'border-radius:3vmin;background:rgba(29,36,46,.82);border:2.5px solid #5bb8ff;' +
            'color:#eef3f9;font-size:6vmin;font-weight:900;user-select:none;' +
            '-webkit-user-select:none;-webkit-tap-highlight-color:transparent;' +
            'touch-action:none;cursor:pointer;transition:background .08s,transform .08s}' +
          '.raBtn:active{transform:scale(.94)}' +
          '@media (min-width:700px){.raBtn{min-width:74px;min-height:74px;width:74px;height:74px;font-size:30px;border-radius:16px}}' +
        '</style>' +
        '<div id="raHost" style="position:relative;width:100%;height:100%;overflow:hidden">' +
          '<div id="raHud" style="position:absolute;left:0;top:0;right:0;display:flex;' +
            'justify-content:space-between;align-items:flex-start;padding:1.2vmin 2vmin;' +
            'font-size:2.8vmin;font-weight:900;pointer-events:none;z-index:2">' +
            '<div>' +
              '<div style="display:flex;gap:2vmin;align-items:baseline">' +
                '<span id="raHearts" style="color:#ff5c6c;font-size:3.6vmin;letter-spacing:.4vmin">♥♥♥</span>' +
                '<span id="raLevel" style="color:#5bb8ff;font-size:2.6vmin">第 1 关</span>' +
              '</div>' +
              '<div id="raCoins" style="color:#ffc857;font-size:3.2vmin;margin-top:.4vmin">金币 0 / 12</div>' +
              '<div id="raScore" style="font-size:3.6vmin;margin-top:.4vmin;color:#eef3f9"></div>' +
            '</div>' +
            '<div id="raTip" style="font-size:2vmin;color:#8794a7;text-align:right;line-height:1.4">' +
            '← → 走 · 空格跳</div>' +
          '</div>' +
          '<div id="raPick" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);' +
            'display:none;flex-direction:column;align-items:center;gap:2vmin;' +
            'padding:3vmin 4vmin;background:rgba(11,14,20,.95);border:2px solid #5bb8ff;' +
            'border-radius:2vmin;z-index:6;max-width:92%">' +
            '<div id="raWord" style="color:#ffc857;text-align:center;line-height:1.4"></div>' +
            '<div id="raOpts" style="display:flex;gap:1.5vmin;flex-wrap:wrap;justify-content:center;' +
              'max-width:78vmin"></div>' +
          '</div>' +
          '<div id="raPad" style="position:absolute;left:0;right:0;bottom:0;display:flex;' +
            'justify-content:space-between;padding:2vmin 3vmin;z-index:4;pointer-events:none">' +
            '<div style="display:flex;gap:1.5vmin">' +
              '<div class="raBtn" data-k="left" style="pointer-events:auto">◀</div>' +
              '<div class="raBtn" data-k="right" style="pointer-events:auto">▶</div>' +
            '</div>' +
            '<div class="raBtn" data-k="jump" style="pointer-events:auto;background:rgba(61,220,151,.22);' +
              'border-color:#3ddc97">跳</div>' +
          '</div>' +
          '<div id="raPreview" style="position:absolute;left:50%;top:50%;' +
            'transform:translate(-50%,-50%);display:none;flex-direction:column;' +
            'align-items:center;justify-content:center;gap:2.5vmin;' +
            'padding:5vmin 7vmin;background:rgba(8,12,18,.93);border:2px solid #5bb8ff;' +
            'border-radius:2.4vmin;z-index:8;min-width:52vmin;text-align:center">' +
            '<div id="raPvTip" style="font-size:3vmin;color:#5bb8ff;font-weight:800">先看一眼，马上要打它</div>' +
            '<div id="raPvWord" style="font-size:10vmin;font-weight:900;color:#ffc857;letter-spacing:.5vmin;line-height:1.1"></div>' +
            '<div id="raPvMean" style="font-size:4.6vmin;color:#eef3f9;font-weight:800"></div>' +
            '<div id="raPvCount" style="font-size:2.6vmin;color:#8794a7;margin-top:1vmin"></div>' +
            '<div id="raPvSkip" style="font-size:2.8vmin;color:#8794a7;margin-top:1vmin;' +
              'border:1.5px solid #3a4658;border-radius:1.4vmin;padding:.8vmin 2.4vmin;cursor:pointer">' +
              '跳过预读 ›</div>' +
          '</div>' +
          '<style>' +
            '#raBattle{position:absolute;left:0;right:0;bottom:0;top:0;display:none;' +
              'flex-direction:column;z-index:9;background:rgba(6,9,14,.92);' +
              'padding:.8vmin 2.5vmin 1.2vmin;overflow:hidden}' +
            '#raBattle.on{display:flex}' +
            '.btRow{display:flex;align-items:flex-end;justify-content:space-around;flex:0 0 auto;' +
              'padding-top:.6vmin}' +
            '.btSide{display:flex;flex-direction:column;align-items:center;gap:.8vmin;' +
              'transition:transform .12s}' +
            '.btSide canvas{width:min(15vmin,74px);height:min(15vmin,74px)}' +
            '.btSide.hit{transform:translateX(18px) rotate(-6deg)}' +
            '.btSide.hurt{transform:translateX(-14px) rotate(6deg);filter:brightness(1.8)}' +
            '.btName{font-size:2.4vmin;font-weight:900;color:#ffc857}' +
            '.btHpWrap{width:min(30vmin,150px);height:2vmin;border-radius:1vmin;' +
              'background:#1d242e;overflow:hidden;border:1px solid #2c3646}' +
            '.btHpWrap i{display:block;height:100%;background:linear-gradient(90deg,#ff2d55,#ff7b39);' +
              'transition:width .35s}' +
            '.btHearts{font-size:2.8vmin;color:#ff5c6c;letter-spacing:.3vmin}' +
            '.btVs{font-size:3vmin;font-weight:900;color:#5c6675;padding-bottom:6vmin}' +
            '#btQ{flex:0 0 auto;text-align:center;padding:.8vmin 0 .4vmin}' +
            '#btQ .w{font-size:5.6vmin;font-weight:900;color:#ffc857;letter-spacing:.4vmin}' +
            '#btQ .t{font-size:2.6vmin;color:#8794a7;margin-top:.6vmin}' +
            '#btOpts{flex:1 1 auto;display:grid;grid-template-columns:1fr 1fr;gap:1.2vmin;' +
              'align-content:center;padding:0 1vmin;min-height:0;overflow:auto}' +
            '#btOpts > div{display:flex;align-items:center;justify-content:center;' +
              'min-height:6.6vmin;padding:.6vmin;border-radius:1.4vmin;background:#1c2635;' +
              'border:2.2px solid #ff8fa0;font-size:3.2vmin;font-weight:800;color:#eef3f9;' +
              'text-align:center;cursor:pointer;transition:.12s}' +
            '#btOpts > div:active{transform:scale(.96)}' +
            '#btPop{position:absolute;left:50%;top:34%;transform:translateX(-50%);' +
              'font-size:6vmin;font-weight:900;opacity:0;transition:.3s;pointer-events:none;z-index:10}' +
          '</style>' +
          '<div id="raBattle">' +
            '<div class="btRow">' +
              '<div class="btSide" id="btHeroSide">' +
                '<canvas id="btHeroCv" width="160" height="160"></canvas>' +
                '<div class="btHearts" id="btHeroHearts">♥♥♥</div>' +
                '<div class="btName">你</div>' +
              '</div>' +
              '<div class="btVs">VS</div>' +
              '<div class="btSide" id="btBossSide">' +
                '<canvas id="btBossCv" width="160" height="160"></canvas>' +
                '<div class="btHpWrap"><i id="btBossFill" style="width:100%"></i></div>' +
                '<div class="btName" id="btBossHp">大 BOSS</div>' +
              '</div>' +
            '</div>' +
            '<div id="btTop" style="display:flex;justify-content:space-between;' +
              'font-size:2.2vmin;color:#8794a7;padding:0 1vmin .6vmin">' +
              '<span>第 2 关 · 最终 BOSS</span>' +
              '<span>答对 <b id="btRight" style="color:#3ddc97">0</b></span>' +
            '</div>' +
            '<div id="btQ"><div class="w" id="btWord"></div><div class="t">这个词是什么意思？</div></div>' +
            '<div id="btOpts"></div>' +
            '<div id="btPop"></div>' +
          '</div>' +
          '<div id="raMsg" style="position:absolute;left:0;right:0;top:30%;text-align:center;' +
            'font-size:4.5vmin;font-weight:900;pointer-events:none;opacity:0;transition:.25s;z-index:5"></div>' +
        '</div>';

      var host = document.getElementById('raHost');
      var pick = document.getElementById('raPick');
      var W = host.clientWidth || 960;
      var H0 = host.clientHeight || 540;
      var portrait = H0 > W * 1.1;
      var H = Math.min(H0, Math.round(W * (portrait ? 0.78 : 9 / 16)));
      if (H < 200) H = Math.max(200, H0);

      var padEl = document.getElementById('raPad');
      var btnPx = Math.max(68, Math.round(Math.min(W, H) * 0.16));
      var OFF = Math.max(0, Math.round((H0 - H - btnPx - 16) / 2));
      var hasRoom = H0 - H > btnPx + 40;
      padEl.style.top = hasRoom ? (OFF + H + 10) + 'px' : (OFF + H - btnPx - 10) + 'px';
      padEl.style.bottom = 'auto';
      padEl.style.padding = '0 3vmin';
      pick.style.top = Math.round(OFF + H * 0.5) + 'px';
      var pvEl = document.getElementById('raPreview');
      pvEl.style.top = Math.round(OFF + H * 0.5) + 'px';

      var OFFSET_Y = OFF;   /* 画布在页面里的上边距，屏幕坐标要用 */
      var GROUND_Y = Math.round(H * 0.82);
      var GRAV = 1500;
      var JUMP_V = -Math.sqrt(2 * GRAV * 150);
      var SPEED = 200;
      var COIN_GAP = 300, COIN_COUNT = 12;
      var FLAG1_X = 200 + COIN_COUNT * COIN_GAP + 200;
      var MON_GAP = 380;                       /* 第二关怪之间的间距 */
      var MON_START = 420;                     /* 第二关第一只怪离蓝旗多远 */
      var MON_MAX = 8;
      /* BOSS 位置固定，按最多 8 只怪算，怪少的时候靠传送跳过空地 */
      var BOSS_X = FLAG1_X + MON_START + MON_MAX * MON_GAP + 700;
      var BOSS_TRIGGER = 170;
      var MAX_HEARTS = 3;

      var state = 'walk';
      var level = 1;
      var keys = { left: false, right: false };
      var jumpQueued = false;
      var coins = [], monsters = [], scene = null;
      var curRef = null, curKind = null, curWord = null, curBlank = null, curCorrect = null;
      var got = 0, score = 0, streak = 0, wrong = 0, hearts = MAX_HEARTS;
      var invulnUntil = 0;
      var knockUntil = 0;   /* 击退期间不覆盖速度，否则一帧就抹掉了 */
      var wrongThisRun = [];      /* 第一关答错的词对象，第二关的怪全靠它 */
      var previewing = false;     /* 预读中：英雄停住，读完才放怪 */
      var l1WrongCount = 0, l2Cleared = 0, l2Total = 0;
      var stars = 0;   /* 通关星级：第一关错 0 次 3 星，1~2 次 2 星，3 次以上 1 星 */
      /* ── 最终 BOSS ── */
      var bossMax = 0, bossHp = 0, bossActive = false, bossDead = false;
      var bossQueue = [], bossIdx = 0;
      var bossObj = null, bossBar = null, bossLabel = null;
      var inBattle = false, battleWord = null, battleLock = false, battleRight = 0;
      var askedWords = [];     /* BOSS 已经问过的词，避免一轮内重复 */

      function mult(n) {
        if (n >= 8) return 2.0;
        if (n >= 5) return 1.5;
        if (n >= 3) return 1.2;
        return 1.0;
      }
      /* ══════ BOSS 战：界面式战斗 ══════ */
      function btHearts() {
        var el = document.getElementById('btHeroHearts');
        if (!el) return;
        var t = '';
        for (var i = 0; i < MAX_HEARTS; i++) t += (i < hearts ? '♥' : '♡');
        el.textContent = t;
      }

      function btHp() {
        var fill = document.getElementById('btBossFill');
        var lab = document.getElementById('btBossHp');
        if (fill) fill.style.width = Math.max(0, bossHp / bossMax * 100) + '%';
        if (lab) lab.textContent = '大 BOSS  ' + bossHp + ' / ' + bossMax;
      }

      function btPop(text, color) {
        var el = document.getElementById('btPop');
        if (!el) return;
        el.textContent = text;
        el.style.color = color;
        el.style.opacity = '1';
        clearTimeout(el._t);
        el._t = setTimeout(function () { el.style.opacity = '0'; }, 900);
      }

      /* 画战斗界面里的两个角色 */
      function drawBattle(cv, who, t) {
        if (!cv) return;
        var g = cv.getContext('2d');
        var W = cv.width, H = cv.height;
        g.clearRect(0, 0, W, H);
        var cx = W / 2, cy = H / 2 + H * 0.06;
        var unit = Math.min(W, H) / 100;
        var bob = Math.sin(t / 620) * unit * 2;

        if (who === 'hero') {
          /* 兔子 */
          var r = unit * 26;
          g.fillStyle = 'rgba(0,0,0,.3)';
          g.beginPath(); g.ellipse(cx, cy + r * 1.35, r * 0.9, r * 0.22, 0, 0, 6.284); g.fill();
          g.fillStyle = '#c98a52';
          g.beginPath(); g.ellipse(cx, cy + bob, r * 0.86, r, 0, 0, 6.284); g.fill();
          /* 耳朵 */
          g.fillStyle = '#d99a60';
          [-1, 1].forEach(function (k) {
            g.beginPath();
            g.ellipse(cx + k * r * 0.42, cy + bob - r * 1.25, r * 0.2, r * 0.62, k * 0.18, 0, 6.284);
            g.fill();
          });
          /* 脸 */
          g.fillStyle = '#3a2418';
          g.beginPath(); g.arc(cx - r * 0.3, cy + bob - r * 0.12, r * 0.11, 0, 6.284); g.fill();
          g.beginPath(); g.arc(cx + r * 0.3, cy + bob - r * 0.12, r * 0.11, 0, 6.284); g.fill();
          g.fillStyle = '#ff9aa8';
          g.beginPath(); g.arc(cx, cy + bob + r * 0.2, r * 0.09, 0, 6.284); g.fill();
        } else {
          /* BOSS：紫色带角 */
          var br = unit * 32;
          g.fillStyle = 'rgba(0,0,0,.35)';
          g.beginPath(); g.ellipse(cx, cy + br * 1.2, br, br * 0.24, 0, 0, 6.284); g.fill();
          var grad = g.createRadialGradient(cx - br * 0.3, cy + bob - br * 0.3, br * 0.2, cx, cy + bob, br * 1.3);
          grad.addColorStop(0, '#b06bff');
          grad.addColorStop(1, '#4a1a7a');
          g.fillStyle = grad;
          g.beginPath(); g.arc(cx, cy + bob, br * 0.95, 0, 6.284); g.fill();
          /* 角 */
          g.fillStyle = '#7b2fd0';
          [-1, 1].forEach(function (k) {
            g.beginPath();
            g.moveTo(cx + k * br * 0.5, cy + bob - br * 0.75);
            g.lineTo(cx + k * br * 0.85, cy + bob - br * 1.5);
            g.lineTo(cx + k * br * 0.15, cy + bob - br * 0.9);
            g.closePath(); g.fill();
          });
          /* 眼睛 */
          g.fillStyle = '#ff2d55';
          g.beginPath(); g.arc(cx - br * 0.32, cy + bob - br * 0.1, br * 0.13, 0, 6.284); g.fill();
          g.beginPath(); g.arc(cx + br * 0.32, cy + bob - br * 0.1, br * 0.13, 0, 6.284); g.fill();
          g.fillStyle = '#fff';
          g.beginPath(); g.arc(cx - br * 0.28, cy + bob - br * 0.14, br * 0.05, 0, 6.284); g.fill();
          g.beginPath(); g.arc(cx + br * 0.36, cy + bob - br * 0.14, br * 0.05, 0, 6.284); g.fill();
        }
      }

      function btNextQuestion() {
        if (bossHp <= 0 || hearts <= 0) return;
        var plist = pool();
        if (!plist.length) return;

        /* 候选：整个词库里还没问过的词 */
        var cands = [];
        for (var ci = 0; ci < plist.length; ci++) {
          if (meaningOf(plist[ci]) && askedWords.indexOf(plist[ci]) < 0) cands.push(plist[ci]);
        }
        if (!cands.length) {
          /* 一轮都问遍了，重新开一轮 */
          askedWords = [];
          cands = plist.filter(function (x) { return meaningOf(x); });
        }
        /* 按权重抽：错过的词最重，生词次之，熟词也有机会 */
        var totalW = 0, wi;
        var wts = [];
        for (wi = 0; wi < cands.length; wi++) {
          var wt = bossWeight(cands[wi]);
          wts.push(wt);
          totalW += wt;
        }
        var roll = Math.random() * totalW, accW = 0;
        battleWord = cands[cands.length - 1];
        for (wi = 0; wi < cands.length; wi++) {
          accW += wts[wi];
          if (roll <= accW) { battleWord = cands[wi]; break; }
        }
        if (askedWords.indexOf(battleWord) < 0) askedWords.push(battleWord);
        var w = battleWord;
        var correct = meaningOf(w);
        var os = [correct || '—'];
        var guard = 0;
        while (os.length < 4 && guard++ < 80) {
          var other = meaningOf(plist[Math.random() * plist.length | 0]);
          if (other && other !== correct && os.indexOf(other) < 0) os.push(other);
        }
        while (os.length < 4) os.push('——');
        for (var i = os.length - 1; i > 0; i--) {
          var j = Math.random() * (i + 1) | 0;
          var tt = os[i]; os[i] = os[j]; os[j] = tt;
        }

        var wEl = document.getElementById('btWord');
        if (wEl) wEl.textContent = w.name;
        /* BOSS 战是另一套 UI（btWord / btOpts），不走 askQuestion。
           这里同样词已经完整显示，读数不泄露答案。 */
        speak(w.name);
        var box = document.getElementById('btOpts');
        if (!box) return;
        box.innerHTML = '';
        os.forEach(function (o) {
          var d = document.createElement('div');
          d.textContent = o;
          d.onclick = function () { btJudge(o === correct, d); };
          box.appendChild(d);
        });
        battleLock = false;
      }

      function btJudge(ok, el) {
        if (battleLock || !inBattle) return;
        battleLock = true;
        var heroSide = document.getElementById('btHeroSide');
        var bossSide = document.getElementById('btBossSide');

        if (ok) {
          streak++;
          var gain = Math.round(25 * mult(streak));
          score += gain;
          bossHp--;
          battleRight++;
          var rtEl = document.getElementById('btRight');
          if (rtEl) rtEl.textContent = battleRight;
          sfx('stomp', streak);
          el.style.borderColor = '#3ddc97';
          if (heroSide) { heroSide.classList.add('hit'); setTimeout(function () { heroSide.classList.remove('hit'); }, 150); }
          setTimeout(function () {
            if (bossSide) { bossSide.classList.add('hurt'); setTimeout(function () { bossSide.classList.remove('hurt'); }, 200); }
          }, 130);
          btPop('-' + gain + '  ' + (battleWord ? meaningOf(battleWord) : ''), '#3ddc97');
          if (battleWord) ctx.onResult(battleWord.name, true, 2);
          btHp();
          if (bossHp <= 0) {
            setTimeout(function () { btWin(); }, 700);
            return;
          }
        } else {
          streak = 0;
          hearts--;
          sfx('hurt');
          el.style.borderColor = '#ff5c6c';
          /* 这题没答上来，加进错词表，后面出题优先它 */
          if (battleWord && wrongThisRun.indexOf(battleWord) < 0) wrongThisRun.push(battleWord);
          if (bossSide) { bossSide.classList.add('hit'); setTimeout(function () { bossSide.classList.remove('hit'); }, 150); }
          setTimeout(function () {
            if (heroSide) { heroSide.classList.add('hurt'); setTimeout(function () { heroSide.classList.remove('hurt'); }, 200); }
          }, 130);
          btPop('被反击！', '#ff5c6c');
          if (battleWord) ctx.onResult(battleWord.name, false, 0);
          btHearts();
          if (hearts <= 0) {
            setTimeout(function () { btLose(); }, 700);
            return;
          }
        }
        paintHUD();
        setTimeout(function () {
          if (!inBattle) return;
          bossIdx++;
          btNextQuestion();
        }, 750);
      }

      function btWin() {
        inBattle = false;
        bossDead = true;
        bossActive = false;
        var bd = document.getElementById('raBattle');
        if (bd) bd.classList.remove('on');
        paintBossBar();
        flash('打倒大 BOSS！', '#ffc857');
        sfx('level');
        score += 100;
        paintHUD();

        /* 打完就地结算，不用再走一段路 */
        state = 'done';
        var starTxt2 = '';
        for (var si2 = 0; si2 < 3; si2++) starTxt2 += (si2 < stars ? '★' : '☆');
        setTimeout(function () {
          if (ctx && ctx.finish) {
            ctx.finish(starTxt2 + ' 单词冒险：金币 ' + got + '/' + COIN_COUNT +
              ' · 第二关打怪 ' + l2Cleared + '/' + l2Total +
              ' · 大 BOSS 打倒 · 得分 ' + score);
          }
        }, 1300);
        if (bossObj) {
          try {
            scene.tweens.add({
              targets: [bossObj, bossLabel], alpha: 0, scaleX: 3.2, scaleY: 3.2, y: GROUND_Y - 170,
              duration: 800, onComplete: function () {
                try { bossObj.destroy(); } catch (e) {}
                try { bossLabel.destroy(); } catch (e) {}
              }
            });
          } catch (e) {}
        }
        state = 'walk';
      }

      function btLose() {
        inBattle = false;
        var bd = document.getElementById('raBattle');
        if (bd) bd.classList.remove('on');
        state = 'done';
        flash('被大 BOSS 打倒了', '#ff5c6c');
        setTimeout(function () {
          if (ctx && ctx.finish) {
            ctx.finish('单词冒险：走到大 BOSS · 金币 ' + got + '/' + COIN_COUNT +
              ' · BOSS 还剩 ' + bossHp + ' 血 · 得分 ' + score);
          }
        }, 1300);
      }

      /* 一个词在 BOSS 战里被抽到的相对权重 */
      function bossWeight(w) {
        if (!w) return 1;
        if (wrongThisRun.indexOf(w) >= 0) return 2.5;      /* 本局刚错过 */
        var lv = 0;
        try {
          var all = ctx.srs.all();
          var c = all[w.name];
          lv = c ? (c.lv || 0) : 0;
        } catch (e) {}
        if (lv <= 1) return 1.8;                            /* 生词 */
        if (lv <= 3) return 1.3;                            /* 半熟 */
        return 1.0;                                        /* 熟的 */
      }

      function enterBattle() {
        inBattle = true;
        state = 'battle';
        bossActive = true;
        bossIdx = 0;
        battleRight = 0;
        var rt0 = document.getElementById('btRight');
        if (rt0) rt0.textContent = '0';
        var bd = document.getElementById('raBattle');
        if (bd) bd.classList.add('on');
        btHearts();
        btHp();
        var t0 = Date.now();
        var hv = document.getElementById('btHeroCv');
        var bv = document.getElementById('btBossCv');
        if (!window.__battleAnim) {
          window.__battleAnim = setInterval(function () {
            if (!inBattle) return;
            drawBattle(hv, 'hero', Date.now() - t0);
            drawBattle(bv, 'boss', Date.now() - t0);
          }, 80);
        }
        sfx('level');
        btNextQuestion();
      }

      function paintBossBar() {
        if (!bossBar) return;
        bossBar.clear();
        if (bossDead || bossMax <= 0 || level < 2) return;
        /* 固定在屏幕上，别跟着相机跑，也别被题目面板挡 */
        var w = Math.min(300, W * 0.46), h = 15;
        var x = (W - w) / 2, y = OFFSET_Y + 74;
        bossBar.fillStyle(0x000000, 0.7);
        bossBar.fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 5);
        var ratio = Math.max(0, bossHp / bossMax);
        var col = ratio > 0.6 ? 0xff5c6c : (ratio > 0.3 ? 0xffb74d : 0xff2d55);
        bossBar.fillStyle(col, 1);
        bossBar.fillRoundedRect(x, y, Math.max(2, w * ratio), h, 3);
        bossBar.lineStyle(1.5, 0xffffff, 0.55);
        bossBar.strokeRoundedRect(x, y, w, h, 3);
      }

      function paintHUD() {
        var c = document.getElementById('raCoins');
        var s = document.getElementById('raScore');
        var h = document.getElementById('raHearts');
        var lv = document.getElementById('raLevel');
        if (c) c.textContent = level === 1
          ? '金币 ' + got + ' / ' + COIN_COUNT
          : (level === 2
             ? (l2Total ? '打怪 ' + l2Cleared + ' / ' + l2Total : '全对，没有要复习的')
             : '大 BOSS ' + Math.max(0, bossHp) + ' / ' + bossMax);
        if (h) {
          var t = '';
          for (var i = 0; i < MAX_HEARTS; i++) t += (i < hearts ? '♥' : '♡');
          h.textContent = t;
        }
        if (lv) {
          var base = level === 1 ? '第 1 关 · 金币'
            : (level === 2 ? '第 2 关 · 打怪' : '第 3 关 · BOSS');
          lv.textContent = base + (curUnitName ? '　·　' + curUnitName : '');
        }
        if (s) {
          s.innerHTML = streak >= 3
            ? '<span style="color:#ffc857">' + score + '</span> <span style="font-size:2.4vmin;color:#ff9f43">×' + mult(streak).toFixed(1) + '</span>'
            : '<span style="color:#eef3f9">' + score + '</span>';
        }
      }
      function flash(text, color) {
        var m = document.getElementById('raMsg');
        if (!m) return;
        m.textContent = text;
        m.style.color = color;
        m.style.opacity = '1';
        setTimeout(function () { m.style.opacity = '0'; }, 900);
      }
      /* ── 按单元出题 ──
         词库里每个词都带 unit，而每个 unit 本身就是一个主题
         （Unit 1 情绪、Unit 5 公园标志、Unit 7 天气……）。
         同一单元的词语义同类，连着练比随机抽词更容易记住——
         「不是孤立地背 textbook，而是把它和 notebook、pencil 归进学习用品」。

         退路：某个单元词太少（< 4 个）或者词库根本没 unit 字段，
         就退回原来的全量随机，不会把游戏卡住。 */
      var TOPIC_ON = true;
      var curUnit = null;
      var curUnitName = '';

      function allWords() {
        return (ctx.dict || []).filter(function (w) { return /^[A-Za-z]{2,12}$/.test(w.name); });
      }

      function unitList() {
        var seen = {}, out = [];
        allWords().forEach(function (w) {
          if (w.unit != null && !seen[w.unit]) { seen[w.unit] = 1; out.push(w.unit); }
        });
        return out;
      }

      function pickUnit() {
        if (!TOPIC_ON) { curUnit = null; curUnitName = ''; return; }
        var us = unitList();
        if (!us.length) { curUnit = null; curUnitName = ''; return; }
        curUnit = us[Math.random() * us.length | 0];
        curUnitName = '第 ' + curUnit + ' 单元';
      }

      function pool() {
        var all = allWords();
        if (!TOPIC_ON || curUnit == null) return all;
        var sub = all.filter(function (w) { return w.unit === curUnit; });
        return sub.length >= 4 ? sub : all;
      }
      function meaningOf(w) {
        return (w.trans && w.trans[0]) || '';
      }

      function askQuestion(kind, ref, forcedWord) {
        var list = pool();
        if (!list.length) return;
        curKind = kind;
        curRef = ref;
        curWord = (kind === 'monster' && forcedWord) ? forcedWord : list[Math.random() * list.length | 0];

        var name = curWord.name;
        var box = document.getElementById('raOpts');
        box.innerHTML = '';

        if (kind === 'monster' || kind === 'boss') {
          curCorrect = meaningOf(curWord);
          document.getElementById('raWord').innerHTML =
            '<div style="font-size:2.8vmin;color:#ff8fa0;font-weight:800">' +
            (kind === 'boss' ? ('大 BOSS · 还剩 ' + bossHp + ' 血') :
             (level === 2 ? '刚才错的就是它' : '打倒它')) + '</div>' +
            '<div style="font-size:7.5vmin;font-weight:900;letter-spacing:.4vmin;margin-top:1vmin">' + name + '</div>' +
            '<div style="font-size:2.6vmin;color:#a8b6c8;margin-top:.8vmin">这个词是什么意思？</div>';

          /* 词整个显示出来了，读数不会泄露答案 —— 建立「形」和「音」的联系 */
          speak(name);

          var opts = [curCorrect || '—'];
          var guardM = 0;
          while (opts.length < 4 && guardM++ < 80) {
            var other = meaningOf(list[Math.random() * list.length | 0]);
            if (other && other !== curCorrect && opts.indexOf(other) < 0) opts.push(other);
          }
          while (opts.length < 4) opts.push('——');
          for (var i = opts.length - 1; i > 0; i--) {
            var j = Math.random() * (i + 1) | 0;
            var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
          }
          opts.forEach(function (o) {
            var b = document.createElement('div');
            b.textContent = o;
            b.style.cssText = 'min-width:20vmin;min-height:12vmin;padding:1vmin 2vmin;' +
              'display:flex;align-items:center;justify-content:center;border-radius:1.6vmin;' +
              'background:#1c2635;border:2.5px solid #ff8fa0;font-size:4.2vmin;font-weight:800;' +
              'color:#eef3f9;cursor:pointer;text-align:center';
            b.onclick = function () { answer(o === curCorrect, b); };
            box.appendChild(b);
          });
        } else {
          var hole = 1 + (Math.random() * (name.length - 1) | 0);
          curBlank = name[hole];
          curCorrect = curBlank.toLowerCase();
          var shown = name.split('').map(function (c, i) {
            return i === hole ? '_' : c;
          }).join('');
          document.getElementById('raWord').innerHTML =
            '<div style="font-size:3.2vmin;color:#a8b6c8;font-weight:700">' + meaningOf(curWord) + '</div>' +
            '<div style="font-size:7.5vmin;font-weight:900;letter-spacing:.6vmin;margin-top:1.2vmin">' + shown + '</div>';

          var letters = [curBlank.toLowerCase()];
          var alpha = 'abcdefghijklmnopqrstuvwxyz', guard = 0;
          while (letters.length < 4 && guard++ < 60) {
            var ch = alpha[Math.random() * 26 | 0];
            if (letters.indexOf(ch) < 0) letters.push(ch);
          }
          for (var k = letters.length - 1; k > 0; k--) {
            var m = Math.random() * (k + 1) | 0;
            var tt = letters[k]; letters[k] = letters[m]; letters[m] = tt;
          }
          letters.forEach(function (o) {
            var b = document.createElement('div');
            b.textContent = o;
            b.style.cssText = 'min-width:14vmin;height:14vmin;display:flex;align-items:center;' +
              'justify-content:center;border-radius:1.8vmin;background:#1c2635;' +
              'border:2.5px solid #5bb8ff;font-size:6.5vmin;font-weight:900;color:#eef3f9;' +
              'cursor:pointer';
            b.onclick = function () { answer(o === curCorrect, b); };
            box.appendChild(b);
          });
        }

        /* BOSS 战时把面板往下挪，露出上面的怪和血条 */
        if (kind === 'boss') {
          pick.style.top = Math.round(OFF + H * 0.66) + 'px';
        } else {
          pick.style.top = Math.round(OFF + H * 0.5) + 'px';
        }
        pick.style.display = 'flex';
        state = 'question';
        if (scene && scene.hero) scene.hero.setVelocityX(0);
      }

      function answer(ok, el) {
        if (state !== 'question') return;
        var kind = curKind, ref = curRef, w = curWord;
        pick.style.display = 'none';
        curRef = null; curKind = null;

        if (ok) {
          el.style.borderColor = '#3ddc97';
          streak++;
          var gain = Math.round((kind === 'monster' ? 20 : 10) * mult(streak));
          score += gain;
          if (kind === 'coin') got++;
          if (w) ctx.onResult(w.name, true, 2);

          /* 第 1 关是挖空字母，出题时不能读（会念出答案）。
             答对了补读一遍，让「刚才拼的那个词」有声音收尾。 */
          if (kind === 'coin' && w) speak(w.name);

          if (kind === 'boss') {
            bossHp--;
            paintBossBar();
            sfx('stomp', streak);
            if (scene && scene.cameras) scene.cameras.main.shake(150, 0.004);
            if (bossObj) {
              try {
                scene.tweens.add({ targets: bossObj, scaleX: 2.9, scaleY: 2.3, duration: 90, yoyo: true });
              } catch (e) {}
            }
            if (bossHp <= 0) {
              bossDead = true;
              bossActive = false;
              paintBossBar();
              flash('打倒大 BOSS！', '#ffc857');
              sfx('level');
              try {
                scene.tweens.add({
                  targets: [bossObj, bossLabel], alpha: 0, scaleX: 3.4, scaleY: 3.4, y: GROUND_Y - 160,
                  duration: 800, onComplete: function () {
                    try { bossObj.destroy(); } catch (e) {}
                    try { bossLabel.destroy(); } catch (e) {}
                  }
                });
              } catch (e) {}
              score += 100;
              paintHUD();
            } else {
              flash('打到了！还剩 ' + bossHp, '#3ddc97');
              /* 下一题，稍等一拍 */
              var self3 = scene;
              setTimeout(function () {
                bossIdx++;
                var w3 = bossQueue[bossIdx] || null;
                askQuestion('boss', null, w3);
              }, 800);
            }
            pick.style.display = 'none';
            curRef = null; curKind = null;
            return;
          }

          if (kind === 'monster' && ref) {
            ref.alive = false;
            if (level === 2) l2Cleared++;
            sfx('stomp', streak);
            if (ref.obj) {
              try {
                var kill = [ref.obj];
                if (ref.label) kill.push(ref.label);
                ref.obj.scene.tweens.add({
                  targets: kill, alpha: 0, scaleX: 0.2, scaleY: 0.2, y: ref.obj.y - 30,
                  duration: 300, onComplete: function () {
                    kill.forEach(function (o2) { try { o2.destroy(); } catch (e) {} });
                  }
                });
              } catch (e) {}
            }
            flash('打倒了！+' + gain, '#3ddc97');
          } else {
            sfx('coin', streak);
            flash('+' + gain + '  ' + (w ? meaningOf(w) : ''), '#3ddc97');
          }
          if (kind === 'coin' && ref) { ref.eaten = true; if (ref.img) ref.img.destroy(); }
        } else {
          el.style.borderColor = '#ff5c6c';
          streak = 0;
          wrong++;
          if (w) ctx.onResult(w.name, false, 0);
          if (level === 1) {
            l1WrongCount++;
            if (wrongThisRun.indexOf(w) < 0) wrongThisRun.push(w);
          }

          if (kind === 'monster' || kind === 'boss') {
            hearts--;
            invulnUntil = Date.now() + 1200;
            sfx('hurt');
            flash('被弹开！' + (w ? meaningOf(w) : ''), '#ff5c6c');
            knockUntil = Date.now() + 380;   /* 这 0.38 秒别覆盖速度，让击退生效 */
            if (scene) {
              scene.cameras.main.shake(220, 0.008);
              if (scene.hero) {
                scene.hero.setVelocityX(-SPEED * 1.6);
                scene.hero.setVelocityY(-260);
              }
            }
            if (ref) { ref.cooldown = true; ref.coolAt = Date.now() + 1500; }
            if (kind === 'boss') {
              bossActive = false;
              var self4 = scene;
              setTimeout(function () {
                var w4 = bossQueue[bossIdx] || null;
                askQuestion('boss', null, w4);
                bossActive = true;
              }, 1400);
            }
          } else {
            sfx('wrong');
            if (kind === 'coin' && ref) {
              /* 金币答错 = 这枚金币没了（闪一下红叉再消失）*/
              ref.eaten = true;
              if (ref.img) {
                try {
                  ref.img.setTint(0xff5c6c);
                  var dead = ref.img;
                  ref.img.scene.tweens.add({
                    targets: dead, alpha: 0, scaleX: 1.2, scaleY: 1.2,
                    duration: 260, onComplete: function () { try { dead.destroy(); } catch (e) {} }
                  });
                } catch (e) { try { ref.img.destroy(); } catch (e2) {} }
              }
              flash('这枚金币没了 · ' + (w ? meaningOf(w) : ''), '#ff5c6c');
            } else {
              flash('再想想 · ' + (w ? meaningOf(w) : ''), '#ff5c6c');
              if (ref) { ref.cooldown = true; ref.coolAt = Date.now() + 1500; }
            }
          }
        }

        paintHUD();
        state = 'walk';

        if (hearts <= 0) {
          state = 'done';
          flash('没血了…', '#ffc857');
          setTimeout(function () {
            if (ctx && ctx.finish) {
              ctx.finish('单词冒险：走到第 ' + level + ' 关 · 得分 ' + score);
            }
          }, 1100);
        }
      }

      function onDown(e) {
        var k = e.key.toLowerCase();
        if (k === 'arrowleft' || k === 'a') keys.left = true;
        if (k === 'arrowright' || k === 'd') keys.right = true;
        if (k === ' ' || k === 'arrowup' || k === 'w') { jumpQueued = true; e.preventDefault(); }
        if (k === 'arrowleft' || k === 'arrowright' || k === ' ') e.preventDefault();
      }
      function onUp(e) {
        var k = e.key.toLowerCase();
        if (k === 'arrowleft' || k === 'a') keys.left = false;
        if (k === 'arrowright' || k === 'd') keys.right = false;
      }
      window.addEventListener('keydown', onDown);
      window.addEventListener('keyup', onUp);

      var pads = root.querySelectorAll('.raBtn');
      pads.forEach(function (btn) {
        var k = btn.getAttribute('data-k');
        var down = function (e) {
          e.preventDefault();
          if (k === 'jump') jumpQueued = true;
          else keys[k] = true;
          btn.style.background = 'rgba(91,184,255,.4)';
        };
        var up = function (e) {
          e.preventDefault();
          if (k !== 'jump') keys[k] = false;
          btn.style.background = k === 'jump' ? 'rgba(61,220,151,.22)' : 'rgba(29,36,46,.8)';
        };
        btn.addEventListener('pointerdown', down);
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
        btn.addEventListener('pointerleave', up);
      });

      var Main = new Phaser.Class({
        Extends: Phaser.Scene,
        initialize: function () { Phaser.Scene.call(this, { key: 'ra' }); },

        preload: function () {
          /* 资源根目录：默认 ./runner-assets/。试验台在子目录里，会先设好 LG.assetBase */
    var B = (typeof LG !== 'undefined' && LG.assetBase) ? LG.assetBase : './runner-assets/';
          this.load.image('b_stand', B + 'players/bunny1_stand.png');
          this.load.image('b_walk1', B + 'players/bunny1_walk1.png');
          this.load.image('b_walk2', B + 'players/bunny1_walk2.png');
          this.load.image('b_jump',  B + 'players/bunny1_jump.png');
          this.load.image('coin',    B + 'icons/coin_gold.png');
          this.load.image('ground',  B + 'environment/ground_grass.png');
        },

        makeMobTexture: function () {
          if (this.textures.exists('mob')) return;
          var mg = this.add.graphics();
          mg.fillStyle(0x8b5cf6, 1);
          mg.fillRoundedRect(4, 10, 44, 34, 12);
          mg.fillStyle(0x6d3fd6, 1);
          mg.fillTriangle(8, 12, 16, 0, 24, 12);
          mg.fillTriangle(28, 12, 36, 0, 44, 12);
          mg.fillStyle(0xffffff, 1);
          mg.fillCircle(18, 26, 6);
          mg.fillCircle(34, 26, 6);
          mg.fillStyle(0x141a22, 1);
          mg.fillCircle(19, 27, 3);
          mg.fillCircle(35, 27, 3);
          mg.generateTexture('mob', 52, 48);
          mg.destroy();
        },

        spawnMonster: function (wordObj, x) {
          var my = GROUND_Y - 26;
          var mo = this.add.image(x, my, this.textures.exists('mob') ? 'mob' : 'rhero');
          if (!this.textures.exists('mob')) mo.setTint(0x8b5cf6).setScale(0.5);
          var lab = this.add.text(x, my - 40, wordObj.name, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: Math.max(13, Math.round(H * 0.045)) + 'px',
            color: '#ffd7e0',
            fontStyle: 'bold'
          }).setOrigin(0.5, 1);
          lab.setStroke('#141a22', 3);
          this.tweens.add({
            targets: mo, y: my - 7, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
          });
          monsters.push({ x: x, y: my, word: wordObj, alive: true, cooldown: false, obj: mo, label: lab });
        },

        create: function () {
          var self = this;
          scene = this;
          state = 'walk'; level = 1;
          got = 0; score = 0; streak = 0; wrong = 0; hearts = MAX_HEARTS;
          invulnUntil = 0; knockUntil = 0; wrongThisRun = []; l1WrongCount = 0; l2Cleared = 0; l2Total = 0;
          coins = []; monsters = [];
          pickUnit();          /* 每一局挑一个单元，整局都练这一组同类词 */
          paintHUD();

          var sky = this.add.graphics();
          sky.fillGradientStyle(0x14233a, 0x14233a, 0x24425e, 0x24425e, 1);
          sky.fillRect(0, 0, W, H).setScrollFactor(0);

          var hills = this.add.graphics();
          hills.fillStyle(0x1c3446, 1);
          for (var i = -2; i < 40; i++) {
            var hx = i * 260, hh = 90 + ((i * 41) % 50);
            hills.moveTo(hx, GROUND_Y);
            hills.lineTo(hx + 100, GROUND_Y - hh);
            hills.lineTo(hx + 210, GROUND_Y);
            hills.fillPath();
          }
          hills.setScrollFactor(0.2);

          var total = BOSS_X + 800;
          var base = this.add.graphics().setDepth(-6);
          base.fillStyle(0x4a3520, 1);
          base.fillRect(0, GROUND_Y, total, H - GROUND_Y + 300);

          if (this.textures.exists('ground')) {
            for (var gx = 0; gx < total; gx += 350) {
              this.add.image(gx, GROUND_Y, 'ground').setOrigin(0, 0).setDepth(-5);
            }
          } else {
            var gg = this.add.graphics();
            gg.fillStyle(0x3f6b3a, 1); gg.fillRect(0, GROUND_Y, total, 12);
            gg.fillStyle(0x2b2418, 1); gg.fillRect(0, GROUND_Y + 12, total, H);
          }
          var gbody = this.add.rectangle(total / 2, GROUND_Y + H / 2, total, H, 0x000000, 0);
          this.physics.add.existing(gbody, true);

          this.hero = this.physics.add.sprite(120, GROUND_Y - 44,
            this.textures.exists('b_stand') ? 'b_stand' : 'rhero');
          if (!this.textures.exists('b_stand')) {
            var pg = this.add.graphics();
            pg.fillStyle(0x3ddc97, 1); pg.fillRoundedRect(0, 0, 40, 60, 8);
            pg.generateTexture('rhero', 40, 60); pg.destroy();
            this.hero.setTexture('rhero');
          } else {
            this.hero.setScale(0.4).setSize(88, 190);
            this.hero.body.setOffset(16, 8);
          }
          this.hero.body.setGravityY(GRAV);
          this.physics.add.collider(this.hero, gbody);
          this.hero.setCollideWorldBounds(true);
          this.physics.world.setBounds(0, -400, total, 1200);
          this.cameras.main.setBounds(0, 0, total, H);
          this.cameras.main.startFollow(this.hero, true, 0.1, 0.1, -W * 0.2, 0);

          /* 第一关金币 */
          var COIN_Y = GROUND_Y - 135;
          for (var c = 0; c < COIN_COUNT; c++) {
            var cx = 200 + c * COIN_GAP;
            var img = this.add.image(cx, COIN_Y, this.textures.exists('coin') ? 'coin' : 'rhero');
            if (this.textures.exists('coin')) img.setScale(0.62);
            else img.setTint(0xffc857).setScale(0.18);
            coins.push({ x: cx, y: COIN_Y, img: img, eaten: false, cooldown: false });
          }

          /* 第一关只放金币，怪留到第二关 */
          this.makeMobTexture();

          /* 第一关终点旗（蓝） */
          this.add.rectangle(FLAG1_X, GROUND_Y - 90, 6, 180, 0x5bb8ff, 0.9);
          var f1 = this.add.graphics();
          f1.fillStyle(0x5bb8ff, 1);
          f1.fillTriangle(FLAG1_X + 3, GROUND_Y - 180, FLAG1_X + 90, GROUND_Y - 150, FLAG1_X + 3, GROUND_Y - 120);

          /* ══ 生成最终 BOSS ══ */
          var pool0 = pool();
          /* 血量：底 4 格，每错过一个词多一格，最多 8 */
          bossMax = Math.min(8, 4 + wrongThisRun.length);
          bossHp = bossMax;
          bossIdx = 0;
          askedWords = [];

          if (this.textures.exists('mob')) {
            /* 用普通怪纹理放大做成 BOSS，省一张图 */
            bossObj = this.add.image(BOSS_X, GROUND_Y - 54, 'mob').setScale(2.6);
            bossObj.setTint(0x9b4dff);
            this.tweens.add({
              targets: bossObj, y: GROUND_Y - 70, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
            });
          }
          bossLabel = this.add.text(BOSS_X, GROUND_Y - 140, '大 BOSS', {
            fontFamily: 'system-ui, sans-serif',
            fontSize: Math.max(15, Math.round(H * 0.05)) + 'px',
            color: '#ff8fa0', fontStyle: 'bold'
          }).setOrigin(0.5, 1);
          bossLabel.setStroke('#141a22', 4);

          bossBar = this.add.graphics();
          bossBar.setScrollFactor(0);      /* 固定在屏幕上 */
          bossBar.setDepth(40);
          paintBossBar();

          this.time.addEvent({ delay: 50, loop: true, callback: function () { self.tick(); } });
        },

        showPreview: function (words, onDone) {
          var pv = document.getElementById('raPreview');
          var pvWord = document.getElementById('raPvWord');
          var pvMean = document.getElementById('raPvMean');
          var pvCount = document.getElementById('raPvCount');
          var pvSkip = document.getElementById('raPvSkip');
          var i = 0, timer = null, finished = false;

          function finish() {
            if (finished) return;
            finished = true;
            if (timer) clearTimeout(timer);
            pv.style.display = 'none';
            previewing = false;
            onDone();
          }
          function show() {
            if (i >= words.length) { finish(); return; }
            var w = words[i++];
            pvWord.textContent = w.name;
            pvMean.textContent = meaningOf(w);
            pvCount.textContent = i + ' / ' + words.length;
            pv.style.display = 'flex';
            timer = setTimeout(show, 1400);
          }

          pvSkip.onclick = finish;
          previewing = true;
          show();
        },

        startLevel2: function () {
          level = 2;
          stars = l1WrongCount === 0 ? 3 : (l1WrongCount <= 2 ? 2 : 1);
          var words = wrongThisRun.slice(0, 6);
          l2Total = words.length;      /* 必须在 paintHUD 之前算好 */
          paintHUD();
          sfx('level');
          if (!words.length) {
            flash('第一关全对！第二关没有要复习的', '#3ddc97');
            score += 50;
            paintHUD();
          } else {
            var self = this;
            flash('第二关 · 刚才错的 ' + words.length + ' 个', '#5bb8ff');
            /* 先把这几个词逐个看一眼，读完再放怪 */
            this.showPreview(words, function () {
              for (var i = 0; i < words.length; i++) {
                self.spawnMonster(words[i], FLAG1_X + MON_START + i * MON_GAP);
              }
              flash('第二关 · 打怪 ' + words.length + ' 只', '#ff8fa0');
            });
          }
        },

        tick: function () {
          if (state === 'done' || !this.hero.body) return;
          if (previewing) {                /* 预读时站住，别乱跑 */
            this.hero.setVelocityX(0);
            return;
          }
          if (inBattle) {                  /* 战斗界面接管，跑道停住 */
            this.hero.setVelocityX(0);
            return;
          }
          var hero = this.hero;
          var onGround = hero.body.blocked.down || hero.body.touching.down;

          var knocked = Date.now() < knockUntil;
          if (state === 'walk' && !knocked) {
            var vx = 0;
            if (keys.left) vx = -SPEED;
            if (keys.right) vx = SPEED;
            hero.setVelocityX(vx);
            if (jumpQueued && onGround) {
              hero.setVelocityY(JUMP_V);
              sfx('jump');
            }
            if (onGround) jumpQueued = false;
          } else {
            hero.setVelocityX(0);
          }

          if (state === 'walk') {
            for (var i = 0; i < coins.length; i++) {
              var c = coins[i];
              if (c.eaten) continue;
              if (c.cooldown) {
                if (Math.abs(hero.x - c.x) > 90 || Date.now() > (c.coolAt || 0)) {
                  c.cooldown = false;
                } else {
                  continue;
                }
              }
              if (Math.abs(hero.x - c.x) < 28 && Math.abs(hero.y - c.y) < 70) {
                askQuestion('coin', c);
                return;
              }
            }

            if (Date.now() > invulnUntil) {
              for (var j = 0; j < monsters.length; j++) {
                var mo = monsters[j];
                if (!mo.alive) continue;
                if (mo.cooldown) {
                  if (Math.abs(hero.x - mo.x) > 110 || Date.now() > (mo.coolAt || 0)) {
                    mo.cooldown = false;
                  } else {
                    continue;
                  }
                }
                if (Math.abs(hero.x - mo.x) < 36 && hero.y > GROUND_Y - 130) {
                  askQuestion('monster', mo, mo.word);
                  return;
                }
              }
            }
          }

          /* 第一关终点 → 开第二关 */
          if (state === 'walk' && level === 1 && hero.x >= FLAG1_X - 10) {
            this.startLevel2();
          }

          /* 第二关的怪全打完了 → 提示并传送到 BOSS 前 */
          if (state === 'walk' && level === 2 && !bossActive && !bossDead && !previewing) {
            var aliveLeft = 0;
            for (var mi = 0; mi < monsters.length; mi++) if (monsters[mi].alive) aliveLeft++;
            if (aliveLeft === 0) {
              var self5 = this;
              level = 3;
              paintHUD();
              flash('第三关 · 大 BOSS', '#ff5c6c');
              sfx('level');
              hero.setVelocityX(0);
              setTimeout(function () {
                self5.hero.setPosition(BOSS_X - BOSS_TRIGGER - 30, GROUND_Y - 44);
                self5.hero.setVelocity(0, 0);
              }, 900);
            }
          }

          /* 第三关：靠近 BOSS 就开打 */
          if (state === 'walk' && level === 3 && !bossActive && !bossDead && hero.x > BOSS_X - BOSS_TRIGGER) {
            hero.setVelocityX(0);
            enterBattle();
            return;
          }

          /* BOSS 死后的终点 → 结算 */
          if (state === 'walk' && level === 2 && bossDead && hero.x >= BOSS_X + 400) {
            state = 'done';
            hero.setVelocityX(0);
            var rate = COIN_COUNT ? Math.round(got / COIN_COUNT * 100) : 0;
            var starTxt = '';
            for (var si = 0; si < 3; si++) starTxt += (si < stars ? '★' : '☆');
            flash(starTxt + '  通关！', '#ffc857');
            sfx('star');
            setTimeout(function () {
              if (ctx && ctx.finish) {
                ctx.finish(starTxt + ' 单词冒险：金币 ' + got + '/' + COIN_COUNT +
                  ' · 第一关错 ' + l1WrongCount + ' 次 · 第二关打回 ' + l2Cleared +
                  ' 个 · 大 BOSS ' + (bossDead ? '打倒' : '没打倒') + ' · 得分 ' + score);
              }
            }, 1400);
          }

          if (this.textures.exists('b_walk1')) {
            if (!onGround) {
              if (hero.texture.key !== 'b_jump') hero.setTexture('b_jump');
            } else if (Math.abs(hero.body.velocity.x) < 10) {
              if (hero.texture.key !== 'b_stand') hero.setTexture('b_stand');
            } else {
              this.walkT = (this.walkT || 0) + 0.05;
              if (this.walkT > 0.14) {
                this.walkT = 0;
                hero.setTexture(hero.texture.key === 'b_walk1' ? 'b_walk2' : 'b_walk1');
              }
            }
          }
        }
      });

      window.__advTeleport = function (x) {
        if (scene && scene.hero) {
          scene.hero.x = x;
          scene.hero.y = GROUND_Y - 44;
          scene.hero.setVelocity(0, 0);
        }
      };
      window.__advBoss = function () {
        if (scene && scene.hero) {
          scene.hero.x = BOSS_X - BOSS_TRIGGER + 40;
          scene.hero.y = GROUND_Y - 44;
          scene.hero.setVelocity(0, 0);
          level = 3;
          paintHUD();
        }
      };
      window.__advState = function () {
        if (!scene || !scene.hero) return null;
        return {
          state: state, level: level,
          x: Math.round(scene.hero.x), y: Math.round(scene.hero.y),
          hearts: hearts, got: got, score: score, streak: streak, wrong: wrong, stars: stars,
          bossHp: bossHp, bossMax: bossMax, bossDead: bossDead, bossActive: bossActive,
          l2Cleared: l2Cleared, l2Total: l2Total, previewing: previewing,
          bossWeightOf: bossWeight,
          inBattle: inBattle,
          wrongThisRun: wrongThisRun.map(function (w) { return w.name; }),
          coinsLeft: coins.filter(function (c) { return !c.eaten; }).length,
          monstersLeft: monsters.filter(function (m) { return m.alive; }).length,
          monsterWords: monsters.map(function (m) { return m.word.name + (m.alive ? '' : '✗'); }),
          kind: curKind, word: curWord ? curWord.name : null,
          flag1: FLAG1_X, bossX: BOSS_X
        };
      };

      if (OFF > 0) {
        setTimeout(function () {
          var cv = host.querySelector('canvas');
          if (cv) cv.style.marginTop = OFF + 'px';
        }, 0);
      }

      G = new Phaser.Game({
        type: Phaser.CANVAS,
        parent: 'raHost',
        width: W, height: H,
        backgroundColor: '#0b0e14',
        physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scene: [Main]
      });

      return {
        destroy: function () {
          window.removeEventListener('keydown', onDown);
          window.removeEventListener('keyup', onUp);
          try { if (G) { G.destroy(true); G = null; } } catch (e) {}
        }
      };
    }
  });
})();
