/* 玩法 7：单词蛇（Canvas 版）
   逻辑照搬 reference/web-games/snake.js 核心：
   16×16 网格、蛇按顺序吃字母、吃对变长、吃错缩短、全联通穿墙、
   三档难度（简单有提示不会死 / 正常会饿死 / 挑战3条命）、粒子效果。
   蛇自己按固定速率前进（LEVELS[i].tick 毫秒一格），学生滑动屏幕改道（跟网页原版一致）；
   方向键只留作备用（桌面端 / 触摸不灵时用）。
   速率靠累加器走，跟屏幕刷新率无关，掉帧也不会变快变慢。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'snake',
  name: '单词蛇',
  mount: function (ctx) {
    var ui = ctx.ui;
    var N = 16;
    var LEVELS = [
      { name: '简单', n: 3, hint: true, tick: 260, lives: 0, sub: '有提示 · 慢 · 不会死' },
      { name: '正常', n: 5, hint: false, tick: 200, lives: 0, sub: '没提示 · 会饿死' },
      { name: '挑战', n: 7, hint: false, tick: 155, lives: 3, sub: '没提示 · 快 · 3条命' }
    ];
    var stage = -1, inStage = 0, livesLeft = 0;
    var snake = [], dir = { x: 1, y: 0 }, queue = [];
    var word = null, need = 0, blocks = [], score = 0, right = 0, wrong = 0, done = 0;
    var pool = [], pi = 0, over = false, fx = [], tip = '';
    var acc = 0, prep = 0, steps = 0;   // acc：固定速率累加器；prep：出发倒计时；steps：走了几格
    var GRID = 320, CELL = GRID / N, OX = (ui.W - GRID) / 2, OY = 250;

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    function S() { return LEVELS[stage]; }

    function buildBlocks() {
      blocks = [];
      var letters = word.n.toLowerCase().replace(/[^a-z]/g, '').split('');
      var use = letters.slice();
      var charset = 'abcdefghijklmnopqrstuvwxyz'.split('');
      var guard = 0;
      while (use.length < Math.min(N * N - 40, letters.length + 2) && guard++ < 50) {
        var x = charset[Math.floor(Math.random() * 26)];
        if (use.indexOf(x) < 0) use.push(x);
      }
      use.forEach(function (c) {
        var tries = 0, p;
        do {
          p = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) };
          tries++;
        } while (tries < 200 && (blocks.some(function (b) { return b.x === p.x && b.y === p.y; }) ||
          snake.some(function (s) { return s.x === p.x && s.y === p.y; })));
        blocks.push({ x: p.x, y: p.y, ch: c, flash: 0 });
      });
    }

    function nextWord() {
      if (stage < 0 || over) return;
      if (inStage >= S().n || pi >= pool.length) return finish();
      word = pool[pi++]; need = 0;
      buildBlocks();
    }

    function burst(x, y) {
      for (var i = 0; i < 8; i++) {
        var a = Math.random() * 6.284;
        fx.push({ x: x, y: y, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, life: 1 });
      }
    }

    function stepFx() {
      for (var i = fx.length - 1; i >= 0; i--) {
        var p = fx[i];
        p.life -= 0.06;
        if (p.life <= 0) { fx.splice(i, 1); continue; }
        p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94;
      }
    }

    function step() {
      if (over || stage < 0 || !word) return;
      if (queue.length) dir = queue.shift();
      steps++;
      var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      head.x = (head.x + N) % N;
      head.y = (head.y + N) % N;
      if (snake.some(function (s, i) { return i > 0 && s.x === head.x && s.y === head.y; })) return die('撞到自己了');
      snake.unshift(head);

      var bi = -1;
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i].x === head.x && blocks[i].y === head.y) { bi = i; break; }
      }
      if (bi >= 0) {
        var b = blocks[bi];
        var letters = word.n.toLowerCase().replace(/[^a-z]/g, '');
        if (b.ch === letters[need]) {
          blocks.splice(bi, 1);
          need++; right++; score += 5;
          burst(OX + b.x * CELL + CELL / 2, OY + b.y * CELL + CELL / 2);
          if (need >= letters.length) {
            done++; score += 20; inStage++;
            ctx.stage('✓ ' + word.n);
            setTimeout(function () { nextWord(); }, 500);
            return;
          }
        } else {
          wrong++; score = Math.max(0, score - 3);
          b.flash = Date.now() + 700;
          burst(OX + b.x * CELL + CELL / 2, OY + b.y * CELL + CELL / 2);
          var lv = S();
          if (lv.lives > 0) {
            livesLeft--;
            if (livesLeft <= 0) return die('命用完了');
          } else if (lv.name === '简单') {
            snake = snake.slice(0, Math.max(2, snake.length - 1));
          } else {
            snake = snake.slice(0, Math.max(0, snake.length - 2));
            if (snake.length < 2) return die('蛇饿死了');
          }
        }
      } else {
        snake.pop();
      }
      if (snake.length < 2) return die('蛇太短了');
    }

    function die(reason) {
      if (over) return;
      over = true;
      ctx.onResult(word ? word.n : '?', false, 0);
      ctx.finish(reason + '，得分 ' + score + '，拼成 ' + done + ' 词');
      tip = reason;
    }

    function finish() {
      if (over) return;
      over = true;
      ctx.finish('通关，得分 ' + score + '，拼成 ' + done + ' 词');
      tip = '通关！';
    }

    /* 每帧调一次（由 game.js 的帧循环驱动）。
       不管掉不掉帧，蛇都是每 S().tick 毫秒挪一格：累加器按固定步长攒，
       攒够一格走一格。返回 false 让框架停表。 */
    function update() {
      if (stage < 0) return true;          // 选难度界面，轻量重绘，保持循环醒着
      stepFx();
      if (over) return false;
      /* 倒计时期间不许攒时间，否则一出发就连冲两三格 */
      if (prep > 0) { prep -= 1000 / 60; acc = 0; return true; }
      acc += 1000 / 60;
      var guard = 0;
      while (acc >= S().tick && !over && guard++ < 4) {
        acc -= S().tick;
        step();
      }
      return !over;
    }

    function turn(dx, dy) {
      if (dx === -dir.x && dy === -dir.y) return;
      var last = queue.length ? queue[queue.length - 1] : dir;
      if (dx === -last.x && dy === -last.y) return;
      if (dx === last.x && dy === last.y) return;
      if (queue.length < 3) queue.push({ x: dx, y: dy });
    }

    /* 滑屏转向（跟网页原版一致，是主操作；方向键只是备用）
       按下记起点；位移一过 24px 立刻判方向并改道，然后把起点挪到当前位置，
       这样一根手指不抬起来也能连着改两次向 */
    var SWIPE = 24, sx = 0, sy = 0, swipes = 0;
    function swipeStart(x, y) {
      if (stage < 0 || over) return;
      sx = x; sy = y;
    }
    function swipeMove(x, y) {
      if (stage < 0 || over) return false;
      var dx = x - sx, dy = y - sy;
      if (Math.abs(dx) < SWIPE && Math.abs(dy) < SWIPE) return false;
      if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0);
      else turn(0, dy > 0 ? 1 : -1);
      swipes++;
      sx = x; sy = y;
      return true;
    }

    function draw() {
      if (stage < 0) {
        ui.text('单词蛇 · 选难度', ui.W / 2, 200, 24, '#1d242e');
        ui.text('蛇自己走，你只负责改道', ui.W / 2, 240, 13, '#8794a7');
        LEVELS.forEach(function (l, i) {
          ui.button('v' + i, l.name + ' · ' + l.sub, 30, 290 + i * 110, 330, 88, {
            bg: i === 0 ? '#1d242e' : i === 1 ? '#222c38' : '#8794a7', size: 15
          });
        });
        return;
      }
      ui.text('单词蛇 · ' + S().name + ' ' + Math.min(inStage + 1, S().n) + '/' + S().n +
        '　得分 ' + score, ui.W / 2, 140, 15, '#eef3f9');

      var letters = word ? word.n.toLowerCase().replace(/[^a-z]/g, '') : '';
      var shown = '';
      for (var i = 0; i < letters.length; i++) shown += i < need ? letters[i] : '·';
      ui.text('拼出 ' + shown + (S().lives ? '　' + new Array(livesLeft + 1).join('♥') : ''),
        ui.W / 2, 172, 16, '#ffc857');
      if (word) ui.text(word.t, ui.W / 2, 202, 14, '#8794a7');

      ui.roundRect(OX - 4, OY - 4, GRID + 8, GRID + 8, 12, '#141a22', '#2c3646');
      var g = ui.ctx();
      // 字母块
      if (word) {
        var t = Date.now();
        blocks.forEach(function (b) {
          var isNext = S().hint && b.ch === letters[need];
          var flashing = b.flash && t < b.flash;
          var x = OX + b.x * CELL, y = OY + b.y * CELL;
          var pad = CELL * 0.13;
          var w = CELL - pad * 2;
          ui.roundRect(x + pad, y + pad, w, w, 6, flashing ? '#3a1f28' : (isNext ? '#1a2230' : '#1d242e'),
            flashing ? '#ffc857' : (isNext ? '#ffc857' : '#2c3646'));
          ui.text(b.ch, x + CELL / 2, y + CELL / 2, Math.round(CELL * 0.5),
            flashing ? '#ffc857' : (isNext ? '#ffc857' : '#1d242e'));
        });
      }
      // 蛇
      for (var k = snake.length - 1; k >= 0; k--) {
        var s = snake[k];
        var head = k === 0;
        var x2 = OX + s.x * CELL + CELL * 0.06;
        var y2 = OY + s.y * CELL + CELL * 0.06;
        var sz = CELL * 0.88;
        ui.roundRect(x2, y2, sz, sz, 5, head ? '#1d242e' : (k % 2 ? '#222c38' : '#1d242e'));
        if (head && g) {
          var ecx = x2 + sz / 2 + dir.x * sz * 0.18;
          var ecy = y2 + sz / 2 + dir.y * sz * 0.18;
          g.fillStyle = '#eef3f9';
          [-1, 1].forEach(function (side) {
            g.beginPath();
            g.arc(ecx + (dir.y ? side * sz * 0.2 : 0), ecy + (dir.x ? side * sz * 0.2 : 0), sz * 0.08, 0, 6.284);
            g.fill();
          });
        }
      }
      // 粒子
      if (g) {
        fx.forEach(function (p) {
          g.globalAlpha = Math.max(0, p.life);
          g.fillStyle = '#ffc857';
          g.beginPath(); g.arc(p.x, p.y, 3 * p.life, 0, 6.284); g.fill();
          g.globalAlpha = 1;
        });
      }

      /* 主操作是滑屏；方向键只是备用（桌面端 / 触摸不灵的时候用） */
      ui.text('滑动屏幕改道 · 每 ' + S().tick + 'ms 一格', ui.W / 2, 596, 12, '#8794a7');
      ui.button('lf', '←', 52, 622, 64, 52, { bg: '#222c38', size: 22 });
      ui.button('up', '↑', 126, 622, 64, 52, { bg: '#222c38', size: 22 });
      ui.button('dn', '↓', 200, 622, 64, 52, { bg: '#222c38', size: 22 });
      ui.button('rt', '→', 274, 622, 64, 52, { bg: '#222c38', size: 22 });
      ui.text('备用键', ui.W / 2, 690, 10, '#6b7688');

      if (prep > 0) ui.text('准备…', ui.W / 2, 722, 16, '#ffc857');
      else if (tip) ui.text(tip, ui.W / 2, 722, 15, '#ffc857');
      else if (queue.length) ui.text('已改道', ui.W / 2, 722, 12, '#8794a7');
      else ui.text('往哪边滑，蛇就往哪边转', ui.W / 2, 722, 12, '#8794a7');
    }

    function onTouch(id) {
      if (stage < 0) {
        if (id.indexOf('v') === 0) {
          stage = parseInt(id.slice(1), 10);
          inStage = 0; livesLeft = S().lives; over = false;
          snake = [{ x: 4, y: 8 }, { x: 3, y: 8 }, { x: 2, y: 8 }];
          dir = { x: 1, y: 0 }; queue = [];
          pool = shuffle(ctx.dict.slice()).slice(0, 18); pi = 0;
          nextWord();
          acc = 0; prep = 700;         // 先停 0.7 秒，让学生看清蛇是自己出发的
        }
        return;
      }
      if (over) return;
      if (id === 'up') turn(0, -1);
      else if (id === 'dn') turn(0, 1);
      else if (id === 'lf') turn(-1, 0);
      else if (id === 'rt') turn(1, 0);
    }

    return {
      draw: draw,
      update: update,
      onTouch: onTouch,
      onSwipeStart: swipeStart,     // 滑屏转向 = 主操作
      onSwipeMove: swipeMove,
      /* 只读状态，给自测和真机 Console 排查用 */
      probe: function () {
        return {
          stage: stage, hx: snake[0] ? snake[0].x : -1, hy: snake[0] ? snake[0].y : -1,
          dir: dir, steps: steps, tick: stage >= 0 ? S().tick : 0,
          prep: prep, over: over, len: snake.length, swipes: swipes, queued: queue.length
        };
      },
      destroy: function () { over = true; }
    };
  }
});
