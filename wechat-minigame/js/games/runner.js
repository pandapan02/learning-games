/* 玩法 10：单词酷跑（Canvas 版，去 Phaser）
   逻辑照搬 reference/web-games/runner.js 状态机：
   idle 跑到坑前→stopped 停住出题→答对回 idle 起跳冲刺 / 答错 falling 掉坑扣命。
   重力/跳跃自己算，坑和地面按 x 坐标生成，相机跟随（画时平移）。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'runner',
  name: '酷跑',
  mount: function (ctx) {
    var ui = ctx.ui;
    var GROUND = 640, GRAV = 1800, JUMP_V = -Math.sqrt(2 * GRAV * 110);
    var SPEED = 165, SPRINT = 300, PIT_W = 90;
    var STOP_DIST = 96, TAKE_OFF = 56, LIVES = 3;
    var W = ui.W, CAM_X = 130; // 主角固定在屏幕 x=130

    var state = 'idle', passing = -1, stopPit = -1, fellPit = -1;
    var pits = [], heroY = GROUND, vy = 0, worldX = 0;
    var lives = LIVES, score = 0, streak = 0;
    var curWord = null, hole = 0, blank = '', opts = [], tip = '', over = false;
    var frame = 0;

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function buildPits() {
      pits = [];
      var x = 700;
      for (var i = 0; i < 40; i++) {
        pits.push({ x: x, w: PIT_W });
        x += 520 + Math.random() * 200 + PIT_W;
      }
    }

    function pool() {
      return ctx.dict.filter(function (w) { return /^[A-Za-z]{3,10}$/.test(w.n); });
    }

    function ask() {
      var d = pool();
      if (!d.length) return;
      curWord = d[Math.floor(Math.random() * d.length)];
      hole = 1 + Math.floor(Math.random() * (curWord.n.length - 1));
      blank = curWord.n[hole].toLowerCase();
      var shown = curWord.n.split('').map(function (c, i) { return i === hole ? '_' : c; }).join('');
      curWord._shown = shown;
      opts = [blank];
      var alpha = 'abcdefghijklmnopqrstuvwxyz', guard = 0;
      while (opts.length < 4 && guard++ < 60) {
        var c = alpha[Math.floor(Math.random() * 26)];
        if (opts.indexOf(c) < 0) opts.push(c);
      }
      opts = shuffle(opts);
    }

    function mult(n) { return n >= 8 ? 2 : n >= 5 ? 1.5 : n >= 3 ? 1.2 : 1; }

    function nextPitIndex() {
      for (var i = 0; i < pits.length; i++) {
        if (pits[i].x > worldX + 8) return i;
      }
      return -1;
    }

    function onGround() { return heroY >= GROUND; }

    function tick() {
      if (over) return;
      frame++;
      // 重力
      vy += GRAV / 60;
      heroY += vy / 60;
      if (heroY > GROUND) { heroY = GROUND; vy = 0; }
      if (heroY > GROUND + 260) return doFall();

      var want = state === 'stopped' ? 0 : (passing >= 0 ? SPRINT : SPEED);
      worldX += want / 60;

      if (state === 'idle') {
        if (passing >= 0 && pits[passing]) {
          var p = pits[passing];
          var jumpX = p.x - TAKE_OFF;
          if (onGround() && worldX >= jumpX && worldX < jumpX + 40) {
            vy = JUMP_V;
          }
          if (onGround() && worldX > p.x + p.w + 24) {
            passing = -1; ask();
          }
        } else if (passing < 0) {
          var pi = nextPitIndex();
          if (pi >= 0 && pits[pi].x - worldX <= STOP_DIST) {
            state = 'stopped'; stopPit = pi;
            ask();
          }
        }
      }
    }

    function answer(i) {
      if (state !== 'stopped' || !curWord) return;
      var ok = opts[i] === blank;
      if (ok) {
        streak++;
        var gain = Math.round(10 * mult(streak));
        score += gain;
        ctx.onResult(curWord.n, true, 2);
        tip = '+' + gain + ' 跳过！';
        passing = stopPit; stopPit = -1; state = 'idle';
      } else {
        streak = 0;
        ctx.onResult(curWord.n, false, 0);
        tip = '✗ 答案 ' + blank.toUpperCase();
        fellPit = stopPit; stopPit = -1; passing = -1; state = 'falling';
      }
      ctx.redraw();
    }

    function doFall() {
      if (over) return;
      lives--;
      tip = '掉下去了！剩 ' + lives + ' 条命';
      if (lives <= 0) {
        over = true;
        ctx.finish('酷跑得分 ' + score);
        return;
      }
      var target = fellPit >= 0 && pits[fellPit]
        ? pits[fellPit].x + pits[fellPit].w + 90 : worldX + 200;
      worldX = target;
      heroY = GROUND; vy = 0;
      fellPit = -1; passing = -1; stopPit = -1; state = 'idle';
      ask();
    }

    function draw() {
      ui.text('酷跑 · 得分 ' + score + '　' + new Array(lives + 1).join('♥') +
        (streak >= 3 ? '　连对 ' + streak : ''), ui.W / 2, 135, 15, '#eef3f9');

      var g = ui.ctx();
      // 天空 / 远山
      ui.roundRect(0, 170, W, 500, 0, '#141a22');
      if (g) {
        g.fillStyle = '#2c3646';
        for (var m = -2; m < 12; m++) {
          var mx = (m * 200 - worldX * 0.2) % (W + 400);
          g.beginPath();
          g.moveTo(mx, GROUND);
          g.lineTo(mx + 80, GROUND - 70 - (m % 3) * 20);
          g.lineTo(mx + 170, GROUND);
          g.fill();
        }
      }
      // 地面（跳过坑）
      var segStart = 0;
      for (var i = 0; i < pits.length; i++) {
        var p = pits[i];
        var sx = p.x - worldX + CAM_X;
        if (sx > W + 100) break;
        if (sx + p.w < -100) continue;
        var gx = segStart - worldX + CAM_X;
        if (sx > gx) ui.roundRect(gx, GROUND, sx - gx, 40, 0, '#1d242e');
        ui.roundRect(sx, GROUND + 34, p.w, 6, 0, '#1d242e'); // 坑底提示
        segStart = p.x + p.w;
      }
      ui.roundRect(segStart - worldX + CAM_X, GROUND, W, 40, 0, '#1d242e');

      // 主角（兔子简化：圆身+两耳）
      var hx = CAM_X, hy = GROUND - 30 - (GROUND - heroY);
      if (g) {
        g.fillStyle = '#eef3f9';
        g.beginPath(); g.ellipse(hx, hy, 18, 22, 0, 0, 6.284); g.fill();
        [-1, 1].forEach(function (s) {
          g.beginPath(); g.ellipse(hx + s * 8, hy - 26, 5, 14, s * 0.15, 0, 6.284); g.fill();
        });
        g.fillStyle = '#1d242e';
        g.beginPath(); g.arc(hx - 6, hy - 3, 2.5, 0, 6.284); g.fill();
        g.beginPath(); g.arc(hx + 6, hy - 3, 2.5, 0, 6.284); g.fill();
      }

      // 题目卡
      if (curWord && state === 'stopped') {
        ui.roundRect(20, 690, W - 40, 140, 14, '#1d242e', '#ffc857');
        ui.text(curWord._shown, W / 2, 718, 20, '#eef3f9');
        ui.text(curWord.t, W / 2, 744, 13, '#8794a7');
        for (var k = 0; k < opts.length; k++) {
          ui.button('a' + k, opts[k].toUpperCase(), 30 + k * 84, 770, 76, 50, { bg: '#ffc857', size: 18 });
        }
      } else if (curWord && state === 'idle') {
        ui.text('单词：' + curWord._shown + '（' + curWord.t + '）', W / 2, 700, 15, '#1d242e');
        ui.text('到坑边作答', W / 2, 730, 12, '#8794a7');
      }
      if (tip) ui.text(tip, W / 2, 660, 16, tip.indexOf('✗') === 0 || tip.indexOf('掉') >= 0 ? '#ffc857' : '#1d242e');
      if (over) {
        ui.roundRect(60, 400, W - 120, 140, 16, '#1d242e', '#1d242e');
        ui.text('游戏结束', W / 2, 450, 26, '#1d242e');
        ui.text('得分 ' + score, W / 2, 500, 18, '#8794a7');
      }
    }

    function onTouch(id) {
      if (state !== 'stopped') return;
      if (id.indexOf('a') === 0) answer(parseInt(id.slice(1), 10));
    }

    buildPits();
    ask();
    return {
      draw: draw,
      /* 自己往前跑：每帧推一次，由 game.js 的帧循环驱动 */
      update: function () {
        if (over) return false;
        tick();
        return !over;
      },
      onTouch: onTouch,
      /* 只读状态，给自测和真机 Console 排查用 */
      probe: function () {
        return { worldX: worldX, heroY: heroY, state: state, lives: lives, score: score, over: over };
      },
      destroy: function () { over = true; }
    };
  }
});
