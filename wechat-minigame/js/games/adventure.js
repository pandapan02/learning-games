/* 玩法 11：单词冒险（Canvas 版，去 Phaser）
   逻辑照搬 reference/web-games/adventure.js 核心：
   第一关吃 12 金币（答题拿金币、答错记错词）→ 第二关错题变怪打倒 →
   第三关 BOSS 四选一血条战；3 颗心，星级按第一关错误数评。
   手动控制在这里：按住 ← 后退、按住 → 加速，点「跳」跳过障碍吃金币。
   不按也自己往前走，但走不快也吃不到金币。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'adventure',
  name: '冒险',
  mount: function (ctx) {
    var ui = ctx.ui;
    /* 图片层（小兔 / 金币 / 地面砖 / 紫兔子怪）。没有 assets.js 时也照样能跑 */
    var A = LG.assets || { draw: function () { return false; }, has: function () { return false; } };
    var GROUND = 680, GRAV = 1800, JUMP_V = -Math.sqrt(2 * GRAV * 110);
    var SPEED = 150, DASH = 300, BACK = 110, W = ui.W, CAM_X = 110;
    var COIN_COUNT = 12, COIN_GAP = 300, COIN_Y = GROUND - 130;
    var FLAG_X = 200 + COIN_COUNT * COIN_GAP + 200;
    var MON_GAP = 320, MON_START = 380;
    var BOSS_X = FLAG_X + MON_START + 8 * MON_GAP + 500;
    var BOSS_TRIGGER = 160;

    var level = 1, state = 'walk'; // walk | question | done
    var heroX = 80, heroY = GROUND, vy = 0, jumping = false;
    var coins = [], monsters = [], hearts = 3;
    var got = 0, score = 0, streak = 0, wrongL1 = 0, l2Cleared = 0, l2Total = 0;
    var wrongWords = [], stars = 0;
    var bossMax = 0, bossHp = 0, bossDead = false, bossActive = false;
    var askedWords = [];
    var cur = null, curKind = '', curOpts = [], curAns = '';
    var tip = '', over = false, invuln = 0;
    var hold = 0;   // 手动移动：-1 按住后退，1 按住加速，0 自己走

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    function pool() {
      return ctx.dict.filter(function (w) { return /^[A-Za-z]{2,12}$/.test(w.n); });
    }
    function mult(n) { return n >= 8 ? 2 : n >= 5 ? 1.5 : n >= 3 ? 1.2 : 1; }

    function buildCoins() {
      coins = [];
      var d = shuffle(pool());
      for (var i = 0; i < COIN_COUNT; i++) {
        coins.push({ x: 200 + i * COIN_GAP, eaten: false, word: d[i % d.length] });
      }
    }

    function startLevel2() {
      level = 2;
      stars = wrongL1 === 0 ? 3 : wrongL1 <= 2 ? 2 : 1;
      var words = wrongWords.slice(0, 6);
      l2Total = words.length; l2Cleared = 0;
      monsters = words.map(function (w, i) {
        return { x: FLAG_X + MON_START + i * MON_GAP, alive: true, word: w };
      });
      bossMax = Math.min(8, 4 + wrongWords.length);
      bossHp = bossMax;
      tip = words.length ? '第二关 · 打倒刚才错的 ' + words.length + ' 个' : '全对！没有要复习的';
    }

    function enterBoss() {
      level = 3; bossActive = true; askedWords = [];
      tip = '第三关 · 大 BOSS';
    }

    function bossWord() {
      var d = pool();
      var cands = d.filter(function (w) { return askedWords.indexOf(w) < 0; });
      if (!cands.length) { askedWords = []; cands = d.slice(); }
      var w = cands[Math.floor(Math.random() * cands.length)];
      askedWords.push(w);
      return w;
    }

    function ask(kind, ref, word) {
      curKind = kind; cur = ref;
      var d = pool();
      if (!d.length) { state = 'walk'; return; }
      if (kind === 'boss') {
        word = bossWord();
        curAns = word.t;
        curOpts = [word.t];
        var guard = 0;
        while (curOpts.length < 4 && guard++ < 80) {
          var o = d[Math.floor(Math.random() * d.length)].t;
          if (o !== curAns && curOpts.indexOf(o) < 0) curOpts.push(o);
        }
        while (curOpts.length < 4) curOpts.push('——');
        curOpts = shuffle(curOpts);
      } else if (kind === 'monster') {
        curAns = word.t;
        curOpts = [word.t];
        var guard2 = 0;
        while (curOpts.length < 4 && guard2++ < 80) {
          var o2 = d[Math.floor(Math.random() * d.length)].t;
          if (o2 !== curAns && curOpts.indexOf(o2) < 0) curOpts.push(o2);
        }
        while (curOpts.length < 4) curOpts.push('——');
        curOpts = shuffle(curOpts);
      } else {
        // 金币：挖空字母
        word = word || d[Math.floor(Math.random() * d.length)];
        var hole = 1 + Math.floor(Math.random() * (word.n.length - 1));
        var ch = word.n[hole].toLowerCase();
        curAns = ch;
        word._shown = word.n.split('').map(function (c, i) { return i === hole ? '_' : c; }).join('');
        curOpts = [ch];
        var alpha = 'abcdefghijklmnopqrstuvwxyz', g3 = 0;
        while (curOpts.length < 4 && g3++ < 60) {
          var c3 = alpha[Math.floor(Math.random() * 26)];
          if (curOpts.indexOf(c3) < 0) curOpts.push(c3);
        }
        curOpts = shuffle(curOpts);
      }
      curWord = word;
      state = 'question';
    }

    var curWord = null;

    function answer(i) {
      if (state !== 'question') return;
      var ok = curOpts[i] === curAns;
      var w = curWord;
      if (ok) {
        streak++;
        var gain = Math.round((curKind === 'monster' ? 20 : curKind === 'boss' ? 25 : 10) * mult(streak));
        score += gain;
        ctx.onResult(w.n, true, 2);
        if (curKind === 'coin') {
          got++;
          if (cur) cur.eaten = true;
        } else if (curKind === 'monster') {
          if (cur) cur.alive = false;
          l2Cleared++;
        } else if (curKind === 'boss') {
          bossHp--;
          if (bossHp <= 0) {
            bossDead = true; bossActive = false; score += 100;
            tip = '打倒大 BOSS！';
            finish();
            return;
          }
        }
        tip = '✓ 答对了 +' + gain;
      } else {
        streak = 0; wrongL1 += curKind === 'coin' ? 1 : 0;
        ctx.onResult(w.n, false, 0);
        if (curKind === 'coin' && wrongWords.indexOf(w) < 0) wrongWords.push(w);
        hearts--;
        invuln = Date.now() + 1200;
        tip = '✗ 答错了，答案 ' + (curKind === 'coin' ? w.n : w.t);
        if (hearts <= 0) {
          tip = '没血了…';
          finish();
          return;
        }
      }
      state = 'walk';
      ctx.redraw();
    }

    function finish() {
      over = true;
      hold = 0;
      var starTxt = '';
      for (var i = 0; i < 3; i++) starTxt += i < stars ? '★' : '☆';
      ctx.finish(starTxt + ' 冒险：金币 ' + got + '/' + COIN_COUNT +
        ' · 打怪 ' + l2Cleared + '/' + l2Total + ' · 得分 ' + score);
    }

    function tick() {
      if (over || state === 'question') return;
      if (Date.now() < invuln) return;
      // 重力/跳跃
      vy += GRAV / 60;
      heroY += vy / 60;
      if (heroY > GROUND) { heroY = GROUND; vy = 0; jumping = false; }
      /* 手动移动：按住才生效，松开就回到自动前进 */
      if (hold < 0) {
        heroX = Math.max(0, heroX - BACK / 60);
      } else if (hold > 0) {
        heroX += DASH / 60;
      } else {
        heroX += SPEED / 60;
      }

      // 金币碰撞
      if (level === 1) {
        for (var i = 0; i < coins.length; i++) {
          var c = coins[i];
          if (c.eaten) continue;
          if (Math.abs(heroX - c.x) < 26 && Math.abs(heroY - COIN_Y) < 70) {
            ask('coin', c, c.word);
            return;
          }
        }
        if (heroX >= FLAG_X) startLevel2();
      } else if (level === 2) {
        for (var j = 0; j < monsters.length; j++) {
          var m = monsters[j];
          if (!m.alive) continue;
          if (Math.abs(heroX - m.x) < 30 && heroY > GROUND - 120) {
            ask('monster', m, m.word);
            return;
          }
        }
        var aliveLeft = monsters.filter(function (m) { return m.alive; }).length;
        if (aliveLeft === 0 && !bossActive && !bossDead) {
          heroX = BOSS_X - BOSS_TRIGGER - 20;
          enterBoss();
        }
      } else if (level === 3) {
        if (!bossDead && !bossActive && heroX > BOSS_X - BOSS_TRIGGER) enterBoss();
        if (bossDead && heroX >= BOSS_X + 300) finish();
      }
    }

    function draw() {
      var starTxt = '';
      for (var s = 0; s < 3; s++) starTxt += s < stars ? '★' : '☆';
      ui.text('冒险 · 第' + level + '关　' + new Array(hearts + 1).join('♥') +
        '　金币 ' + got + '/' + COIN_COUNT + '　得分 ' + score, ui.W / 2, 135, 14, '#eef3f9');

      var g = ui.ctx();
      ui.roundRect(0, 170, W, 540, 0, '#141a22');
      if (g) {
        g.fillStyle = '#2c3646';
        for (var m = -2; m < 12; m++) {
          var mx = (m * 240 - heroX * 0.2) % (W + 480);
          g.beginPath(); g.moveTo(mx, GROUND); g.lineTo(mx + 90, GROUND - 80); g.lineTo(mx + 190, GROUND); g.fill();
        }
      }
      var cam = Math.max(0, heroX - CAM_X);
      /* 地面：深色底 + 草地砖（按世界坐标对齐，走起来不「滑」）；草丛装饰 */
      var GH = 48, GW = Math.round(GH * 380 / 94);
      ui.roundRect(0, GROUND, W, 40, 0, '#1d242e');
      if (g && A.has('ground')) {
        for (var k = Math.floor((cam - GW) / GW); k * GW - cam < W; k++) {
          A.draw(g, 'ground', k * GW - cam, GROUND - 10, GW, GH);
        }
      }
      if (g && A.has('grass1')) {
        for (var d = 0; d < 40; d++) {
          var gx2 = 260 + d * 210 - cam;
          if (gx2 < -30 || gx2 > W + 30) continue;
          var gk = d % 2 ? 'grass2' : 'grass1', gw = d % 2 ? 28 : 24;
          A.draw(g, gk, gx2 - gw / 2, GROUND - 28, gw, 24);
        }
      }
      // 金币
      if (level === 1) {
        coins.forEach(function (c) {
          if (c.eaten) return;
          var x = c.x - cam;
          if (x < -20 || x > W + 20) return;
          if (!A.draw(g, 'coin', x - 19, COIN_Y - 19, 38, 38)) {
            if (g) {
              g.fillStyle = '#ffc857';
              g.beginPath(); g.arc(x, COIN_Y, 12, 0, 6.284); g.fill();
              g.fillStyle = '#FFE082';
              g.beginPath(); g.arc(x, COIN_Y, 7, 0, 6.284); g.fill();
            }
          }
        });
        // 终点旗
        var fx = FLAG_X - cam;
        if (fx > -20 && fx < W + 20) {
          ui.roundRect(fx, GROUND - 130, 5, 130, 0, '#1565C0');
          ui.roundRect(fx + 5, GROUND - 130, 60, 34, 4, '#1565C0');
        }
      }
      // 怪（Kenney 紫兔子；没图就画紫色圆团）
      if (level >= 2) {
        monsters.forEach(function (mo) {
          if (!mo.alive) return;
          var x = mo.x - cam;
          if (x < -30 || x > W + 30) return;
          if (A.draw(g, 'mobStand', x - 32, GROUND - 106, 64, 106)) {
            ui.text(mo.word.n, x, GROUND - 116, 12, '#7B1FA2');
            return;
          }
          if (g) {
            g.fillStyle = '#7B1FA2';
            g.beginPath(); g.ellipse(x, GROUND - 24, 24, 20, 0, 0, 6.284); g.fill();
            g.fillStyle = '#eef3f9';
            g.beginPath(); g.arc(x - 8, GROUND - 26, 5, 0, 6.284); g.fill();
            g.beginPath(); g.arc(x + 8, GROUND - 26, 5, 0, 6.284); g.fill();
          }
          ui.text(mo.word.n, x, GROUND - 58, 12, '#7B1FA2');
        });
      }
      // BOSS（同一只紫兔子放大 2.6 倍；没图就画大圆）
      if (level === 3) {
        var bx = BOSS_X - cam;
        if (bx > -60 && bx < W + 60) {
          if (A.draw(g, 'mobStand', bx - 63, GROUND - 210, 126, 210)) {
            ui.text('大 BOSS ' + bossHp + '/' + bossMax, bx, GROUND - 220, 14, '#6A1B9A');
          } else {
            if (g) {
              g.fillStyle = '#6A1B9A';
              g.beginPath(); g.arc(bx, GROUND - 50, bossDead ? 0 : 42, 0, 6.284); g.fill();
              g.fillStyle = '#FF1744';
              g.beginPath(); g.arc(bx - 14, GROUND - 54, 6, 0, 6.284); g.fill();
              g.beginPath(); g.arc(bx + 14, GROUND - 54, 6, 0, 6.284); g.fill();
            }
            ui.text('大 BOSS ' + bossHp + '/' + bossMax, bx, GROUND - 110, 14, '#6A1B9A');
          }
        }
      }
      // 主角：Kenney 小兔（走两帧交替 / 跳一帧）；没图就画圆身+两耳
      var hy = GROUND - 30 - (GROUND - heroY);
      var heroKey = heroY < GROUND ? 'bunnyJump'
        : (Math.floor(Date.now() / 120) % 2 ? 'bunnyWalk2' : 'bunnyWalk1');
      if (hold === 0 && state === 'question') heroKey = 'bunnyStand';
      if (!A.draw(g, heroKey, CAM_X - 26, heroY - 86, 52, 88)) {
        if (g) {
          g.fillStyle = '#eef3f9';
          g.beginPath(); g.ellipse(CAM_X, hy, 18, 22, 0, 0, 6.284); g.fill();
          [-1, 1].forEach(function (s) {
            g.beginPath(); g.ellipse(CAM_X + s * 8, hy - 26, 5, 14, s * 0.15, 0, 6.284); g.fill();
          });
          g.fillStyle = '#1d242e';
          g.beginPath(); g.arc(CAM_X - 6, hy - 3, 2.5, 0, 6.284); g.fill();
          g.beginPath(); g.arc(CAM_X + 6, hy - 3, 2.5, 0, 6.284); g.fill();
        }
      }

      // 答题卡
      if (state === 'question' && curWord) {
        ui.roundRect(15, 690, W - 30, 140, 14, '#1d242e', '#ffc857');
        if (curKind === 'coin') {
          ui.text(curWord._shown, W / 2, 715, 20, '#eef3f9');
          ui.text(curWord.t, W / 2, 740, 12, '#8794a7');
        } else {
          ui.text(curWord.n, W / 2, 715, 22, '#eef3f9');
          ui.text('这个词是什么意思？', W / 2, 740, 12, '#8794a7');
        }
        for (var k = 0; k < curOpts.length; k++) {
          ui.button('q' + k, curOpts[k], 24 + k * 88, 770, 80, 48, { bg: '#ffc857', size: 13 });
        }
      }
      if (tip) ui.text(tip, W / 2, 665, 14, tip.indexOf('✗') === 0 ? '#ffc857' : '#1d242e');
      if (over) {
        ui.roundRect(50, 380, W - 100, 160, 16, '#1d242e', '#1d242e');
        ui.text(starTxt, W / 2, 430, 28, '#ffc857');
        ui.text('冒险结束', W / 2, 475, 20, '#1d242e');
        ui.text('得分 ' + score, W / 2, 515, 16, '#8794a7');
      }
      /* 手动挪位：按住后退 / 按住加速，松开回自动 */
      if (state === 'walk' && !over) {
        ui.button('left', '←', W - 218, 600, 62, 50, { bg: hold < 0 ? '#2c3646' : '#222c38', size: 22 });
        ui.button('right', '→', W - 148, 600, 62, 50, { bg: hold > 0 ? '#2c3646' : '#222c38', size: 22 });
        ui.button('jump', '跳', W - 78, 600, 62, 50, { bg: '#1d242e', size: 18 });
        ui.text(hold < 0 ? '后退中' : hold > 0 ? '加速中' : '自己走 · 按住 ← → 挪位',
          W / 2, 660, 11, '#8794a7');
      }
    }

    function onTouch(id) {
      if (id === 'jump') {
        if (state === 'walk' && heroY >= GROUND) { vy = JUMP_V; jumping = true; }
        return;
      }
      if (id.indexOf('q') === 0) answer(parseInt(id.slice(1), 10));
    }

    /* 按住走：按下开始挪，抬手停（game.js 把 onDown/onUp 转发进来） */
    function onDown(id) {
      if (state !== 'walk' || over) return;
      if (id === 'left') hold = -1;
      else if (id === 'right') hold = 1;
    }
    function onUp() { hold = 0; }

    buildCoins();
    return {
      draw: draw,
      /* 自己往前跑 + 按住时手动挪，由 game.js 的帧循环驱动 */
      update: function () {
        if (over) return false;
        tick();
        return !over;
      },
      onTouch: onTouch,
      onDown: onDown,
      onUp: onUp,
      /* 只读状态，给自测和真机 Console 排查用 */
      probe: function () {
        return {
          heroX: heroX, heroY: heroY, hold: hold, level: level,
          state: state, hearts: hearts, got: got, score: score, over: over
        };
      },
      destroy: function () { over = true; hold = 0; }
    };
  }
});
