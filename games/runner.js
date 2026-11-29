/* ══════════ 玩法：单词跑酷 ══════════

   参考了 Mario Word Jumper（catchie.link）的做法：
     横版卷轴、重力跳跃、坑、悬空的字母块。
   但它的设计是「跳起来撞字母块，撞错了也安全」，
   这一版按主人的要求改成：答错就掉坑。

   玩法：
     角色自动向右跑
     前方出现坑，坑上方飘着 4 个字母块
     答对：角色跳起，跨过坑
     答错 / 超时：角色掉进坑，扣一条命
     命掉光 → 结束

   为什么不用方向控制：
     这是教学游戏，不是动作游戏。
     跑酷在这里提供的是「紧张感和物理感」，决策点只有一个：跳不跳。

   物理（自己写的，参考了它的大致数值量纲）：
     重力      2200 px/s²
     起跳速度  -760 px/s
     → 跳高约 131 px，滞空约 0.69 秒
     跑速      330 px/s
     → 一次跳跃能跨 227 px，坑宽给 150，留余量

   科目：只英语
*/
LG.register({
  id: 'runner',
  name: '🏃 单词跑酷',
  goal: '在掉进坑里之前，把单词一个字母一个字母接过去',
  desc: '自动向前跑，答对跳过坑，答错掉下去；三条命',
  subjects: ['en'],

  mount: function (root, ctx) {
    var GRAV = 2200;
    var JUMP = -760;
    var SPEED = 330;
    var PIT_W = 150;
    var LIVES = 3;

    root.innerHTML =
      '<div style="position:relative;width:100%;height:100%;overflow:hidden">' +
        '<canvas id="rnCv" style="position:absolute;inset:0;width:100%;height:100%"></canvas>' +
        '<div id="rnHud" style="position:absolute;left:0;top:0;right:0;display:flex;' +
          'justify-content:space-between;align-items:flex-start;padding:1.4vmin 2.2vmin;' +
          'font-size:2.8vmin;font-weight:900;pointer-events:none">' +
          '<div id="rnHearts" style="color:#ff5c6c;letter-spacing:.4vmin">♥♥♥</div>' +
          '<div id="rnWord" style="color:#ffc857;text-align:right;line-height:1.3"></div>' +
        '</div>' +
        '<div id="rnPick" style="position:absolute;left:0;right:0;bottom:0;' +
          'display:flex;gap:1.2vmin;justify-content:center;padding:2vmin 2vmin 3.4vmin;' +
          'flex-wrap:wrap"></div>' +
        '<div id="rnMsg" style="position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);' +
          'text-align:center;font-size:5vmin;font-weight:900;color:#eef3f9;' +
          'pointer-events:none;opacity:0;transition:.3s"></div>' +
      '</div>';

    var cv = document.getElementById('rnCv');
    var g = cv.getContext('2d');
    var W = 0, H = 0, groundY = 0, dpr = 1;

    function size() {
      var r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      groundY = H * 0.76;
    }
    size();

    /* ══ 世界 ══ */
    var world = {
      camX: 0,
      pits: [],           /* {x, w} 世界坐标 */
      pts: [],            /* 金币 */
      len: 0
    };

    var player = {
      x: 0, y: 0, vy: 0, onGround: true,
      run: 0,             /* 跑步动画相位 */
      dead: false, falling: false
    };

    var lives = LIVES;
    var cur = null, answered = false, questionAt = 0;
    var running = true, raf = 0, last = 0;

    /* ══ 生成世界 ══ */
    function genWorld() {
      world.pits = [];
      world.pts = [];
      var x = 900;
      for (var i = 0; i < 40; i++) {
        world.pits.push({ x: x, w: PIT_W });
        world.pts.push({ x: x + PIT_W / 2, y: groundY - 150, taken: false });
        x += 620 + Math.random() * 180;
      }
      world.len = x + 400;
      world.camX = 0;
    }

    /* ══ 出题 ══ */
    function nextWord() {
      var pool = (ctx.dict || []).filter(function (w) {
        return /^[A-Za-z]{3,10}$/.test(w.name);
      });
      if (!pool.length) return null;
      return pool[Math.random() * pool.length | 0];
    }

    function askNext() {
      answered = false;
      cur = nextWord();
      if (!cur) return;
      /* 只挖一个字母，其余显示，保证能在 1.5 秒内选完 */
      var name = cur.name;
      var hi = 1 + (Math.random() * (name.length - 1) | 0);
      var blank = name[hi];

      var shown = name.split('').map(function (c, i) {
        return i === hi ? '_' : c;
      }).join('');

      document.getElementById('rnWord').innerHTML =
        '<div style="font-size:2.4vmin;color:#8794a7;font-weight:700">' +
        ((cur.trans && cur.trans[0]) || '') + '</div>' +
        '<div style="font-size:4.2vmin;letter-spacing:.3vmin">' + shown + '</div>';

      /* 四个候选：正确的 + 三个干扰 */
      var opts = [blank.toLowerCase()];
      var alpha = 'abcdefghijklmnopqrstuvwxyz';
      var guard = 0;
      while (opts.length < 4 && guard++ < 50) {
        var c2 = alpha[Math.random() * 26 | 0];
        if (opts.indexOf(c2) < 0) opts.push(c2);
      }
      for (var i = opts.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
      }

      var box = document.getElementById('rnPick');
      box.innerHTML = '';
      opts.forEach(function (o) {
        var b = document.createElement('div');
        b.textContent = o;
        b.style.cssText = 'min-width:13vmin;height:13vmin;display:flex;align-items:center;' +
          'justify-content:center;border-radius:2.2vmin;background:rgba(29,36,46,.92);' +
          'border:2.5px solid #5bb8ff;font-size:6vmin;font-weight:900;color:#eef3f9;' +
          'backdrop-filter:blur(4px)';
        b.onclick = function () { answer(o === blank.toLowerCase(), blank, b); };
        box.appendChild(b);
      });
      questionAt = performance.now();
    }

    function answer(ok, blank, el) {
      if (answered) return;
      answered = true;
      if (ok) {
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.3)';
        /* 起跳 */
        if (player.onGround && !player.dead) {
          player.vy = JUMP;
          player.onGround = false;
        }
        ctx.onResult(cur.name, true, 2);
        flash('✓', '#3ddc97');
      } else {
        el.style.borderColor = '#ff5c6c';
        el.style.background = 'rgba(255,92,108,.3)';
        /* 不跳 —— 下一步会掉进坑 */
        player.vy = 0;
        player.onGround = true;
        ctx.onResult(cur.name, false, 0);
        flash('✗ 答案是 ' + blank.toUpperCase(), '#ff5c6c');
      }
      document.getElementById('rnPick').innerHTML = '';
      setTimeout(function () {
        if (!player.dead) askNext();
      }, 900);
    }

    function flash(text, color) {
      var m = document.getElementById('rnMsg');
      m.textContent = text;
      m.style.color = color;
      m.style.opacity = '1';
      setTimeout(function () { m.style.opacity = '0'; }, 700);
    }

    /* ══ 主循环 ══ */
    function tick(now) {
      if (!running) return;
      var dt = Math.min(0.033, (now - last) / 1000 || 0);
      last = now;

      if (!player.dead && !player.falling) {
        player.x += SPEED * dt;
        player.run += dt * 10;
        world.camX = Math.max(0, player.x - W * 0.28);
        if (player.x > world.len) player.x = 100;

        /* 重力 */
        player.vy += GRAV * dt;
        player.y += player.vy * dt;

        /* 判断脚下有没有地 */
        var feetX = player.x + 14;
        var overPit = false;
        for (var i = 0; i < world.pits.length; i++) {
          var p = world.pits[i];
          if (feetX > p.x && feetX < p.x + p.w) { overPit = true; break; }
        }

        if (!overPit) {
          if (player.y >= 0) { player.y = 0; player.vy = 0; player.onGround = true; }
        } else {
          player.onGround = false;
          if (player.y > H * 0.5) {
            /* 掉出画面 */
            player.falling = true;
            lives--;
            updateHearts();
            if (lives <= 0) {
              gameOver();
            } else {
              setTimeout(respawn, 700);
            }
          }
        }
        /* 快掉进坑时提前出题 */
        var ahead = 0;
        for (var k = 0; k < world.pits.length; k++) {
          var pp = world.pits[k];
          if (pp.x + pp.w > player.x && pp.x < player.x + 320) { ahead = 1; break; }
        }
        if (ahead && !answered && !document.getElementById('rnPick').children.length) {
          askNext();
        }
      }

      draw();
      raf = requestAnimationFrame(tick);
    }

    function respawn() {
      player.falling = false;
      player.dead = false;
      player.y = 0;
      player.vy = 0;
      player.onGround = true;
      /* 退回到坑前面 */
      var px = player.x;
      for (var i = 0; i < world.pits.length; i++) {
        var p = world.pits[i];
        if (px >= p.x - 20 && px <= p.x + p.w + 20) {
          player.x = p.x - 120;
          break;
        }
      }
      askNext();
    }

    function updateHearts() {
      var s = '';
      for (var i = 0; i < LIVES; i++) s += (i < lives ? '♥' : '♡');
      document.getElementById('rnHearts').textContent = s;
    }

    function gameOver() {
      player.dead = true;
      document.getElementById('rnPick').innerHTML = '';
      flash('掉了三次，这局结束', '#ff5c6c');
      setTimeout(function () {
        running = false;
        cancelAnimationFrame(raf);
        ctx.finish('跑酷：掉坑 3 次');
      }, 1200);
    }

    /* ══ 绘制 ══ */
    function draw() {
      /* 天空 */
      var sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0d1420');
      sky.addColorStop(0.7, '#16202e');
      sky.addColorStop(1, '#1a2733');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);

      /* 远景山 */
      g.fillStyle = 'rgba(40,60,80,.5)';
      for (var m = 0; m < 6; m++) {
        var mx = ((m * 340 - world.camX * 0.25) % (W + 400)) - 200;
        g.beginPath();
        g.moveTo(mx, groundY);
        g.lineTo(mx + 150, groundY - 190);
        g.lineTo(mx + 300, groundY);
        g.closePath();
        g.fill();
      }

      /* 地面 + 坑 */
      g.fillStyle = '#2a3a28';
      g.fillRect(0, groundY, W, H - groundY);
      g.fillStyle = '#3d5a38';
      g.fillRect(0, groundY, W, 8);

      /* 坑（挖掉地面，露出深渊） */
      for (var i = 0; i < world.pits.length; i++) {
        var p = world.pits[i];
        var sx = p.x - world.camX;
        if (sx > W || sx + p.w < 0) continue;
        g.fillStyle = '#080c12';
        g.fillRect(sx, groundY, p.w, H - groundY);
        /* 坑边高光 */
        g.fillStyle = '#1a2733';
        g.fillRect(sx, groundY, 3, H - groundY);
        g.fillRect(sx + p.w - 3, groundY, 3, H - groundY);
      }

      /* 金币 */
      world.pts.forEach(function (pt) {
        if (pt.taken) return;
        var sx = pt.x - world.camX;
        if (sx < -30 || sx > W + 30) return;
        g.fillStyle = '#ffc857';
        g.beginPath();
        g.arc(sx, pt.y + Math.sin(performance.now() / 400) * 4, 9, 0, 6.284);
        g.fill();
      });

      /* 角色 */
      var px = player.x - world.camX;
      var py = groundY + player.y - 44;
      if (!player.falling) {
        /* 影子 */
        g.fillStyle = 'rgba(0,0,0,.35)';
        g.beginPath();
        g.ellipse(px + 14, groundY + 3, 15, 5, 0, 0, 6.284);
        g.fill();
        /* 身体 */
        var bob = player.onGround ? Math.sin(player.run) * 2 : 0;
        g.fillStyle = '#3ddc97';
        g.beginPath();
        if (g.roundRect) g.roundRect(px, py + bob, 28, 44, 6);
        else g.rect(px, py + bob, 28, 44);
        g.fill();
        /* 眼睛 */
        g.fillStyle = '#0b0e14';
        g.beginPath();
        g.arc(px + 19, py + bob + 15, 3.2, 0, 6.284);
        g.fill();
        /* 腿 */
        if (player.onGround) {
          g.fillStyle = '#2a9d6e';
          var leg = Math.sin(player.run) * 6;
          g.fillRect(px + 4, py + bob + 44, 7, leg > 0 ? 8 : 4);
          g.fillRect(px + 17, py + bob + 44, 7, leg > 0 ? 4 : 8);
        }
      }

      /* 坑里的“深”感 */
      if (player.falling) {
        g.fillStyle = 'rgba(0,0,0,' + Math.min(0.7, player.y / H) + ')';
        g.fillRect(0, 0, W, H);
      }
    }

    genWorld();
    updateHearts();
    last = performance.now();
    raf = requestAnimationFrame(tick);
    setTimeout(askNext, 600);

    return {
      destroy: function () {
        running = false;
        cancelAnimationFrame(raf);
      }
    };
  }
});
