/* ══════════ 玩法：单词蛇 ══════════
   从模板 templates/snake 长出来的第一个玩法。

   机制：蛇按顺序吃掉目标单词的字母，吃对变长，吃错缩短。
   数据：全部来自 ctx.dict（导入什么词就玩什么词）。
   操作：手机滑动屏幕转向；桌面用方向键。
*/
LG.register({
  id: 'snake',
  kind: 'game',   // 吃错字母蛇缩短，有死亡
  name: '🐍 单词蛇',
  goal: '能按正确顺序拼出 6 个词，拼错不超过 2 次',
  subjects: ['en'],
  desc: '蛇按顺序吃字母拼出单词，吃对变长，吃错缩短',

  mount: function (root, ctx) {
    var N = 16;                       /* 16×16 网格，手机上格够大 */
    /* 三档难度，开局自选
       简单   有金框提示 · 慢 · 吃错只缩短，饿不死
       正常   无提示 · 中速 · 会饿死（蛇缩到 2 格就结束）
       挑战   无提示 · 快 · 只有 3 条命，错 3 次结束 */
    var LEVELS = [
      { name: '简单', n: 3, hint: true,  tick: 250, lives: 0,
        sub: '有提示 · 慢 · 不会死' },
      { name: '正常', n: 5, hint: false, tick: 200, lives: 0,
        sub: '没提示 · 会饿死' },
      { name: '挑战', n: 7, hint: false, tick: 155, lives: 3,
        sub: '没提示 · 快 · 只能错 3 次' }
    ];
    var stage = 0, inStage = 0, livesLeft = 0;
    function S() { return LEVELS[stage]; }

    root.innerHTML =
      '<div id="snPick" style="position:absolute;inset:0;z-index:8;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2.4vmin;padding:6vmin;' +
        'background:rgba(8,11,17,.96)">' +
        '<div style="font-size:5vmin;font-weight:900;color:#eef3f9">选难度</div>' +
        LEVELS.map(function (l, i) {
          return '<div class="snLv" data-i="' + i + '" style="width:min(80vmin,320px);' +
            'padding:2.4vmin;border-radius:2vmin;background:#161d27;border:2px solid #222c38;' +
            'text-align:center">' +
            '<div style="font-size:4.2vmin;font-weight:900;color:' +
              (i === 0 ? '#3ddc97' : i === 1 ? '#ffc857' : '#ff8fa0') + '">' + l.name + '</div>' +
            '<div style="font-size:2.6vmin;color:#8794a7;margin-top:.6vmin">' + l.sub + '</div>' +
            '</div>';
        }).join('') +
      '</div>' +
      '<div class="lgBox" style="align-items:center;justify-content:flex-start;padding-top:.4vmin">' +
        '<div id="snTop" style="display:flex;align-items:center;gap:1.2vmin;font-size:3.4vmin;' +
          'font-weight:900;min-height:5.2vmin;flex-wrap:wrap;justify-content:center"></div>' +
        '<canvas id="snC" style="display:block;background:#0b1016;border:2px solid #222c38;' +
          'border-radius:2vmin;touch-action:none"></canvas>' +
        /* 释义放在画布下面，大字 */
        '<div id="snMean" style="font-size:6.2vmin;font-weight:900;color:#ffc857;' +
          'margin-top:1.2vmin;text-align:center;line-height:1.3;max-width:94vmin"></div>' +
        '<div id="snTip" style="font-size:2.3vmin;color:#8794a7;margin-top:.8vmin;text-align:center">' +
          '滑动屏幕转向</div>' +
      '</div>';

    var cv = document.getElementById('snC');
    var g2 = cv.getContext('2d');
    var cell = 0, offset = { x: 0, y: 0 };

    /* ── 状态 ── */
    var snake = [], dir = { x: 1, y: 0 }, queue = [];
    var word = null, need = 0, blocks = [];
    var score = 0, pool = [], pi = 0, over = false, timer = null;
    var right = 0, wrong = 0, done = 0;

    /* ── 尺寸 ── */
    function fit() {
      var box = cv.parentElement.getBoundingClientRect();
      var side = Math.min(box.width * 0.96, window.innerHeight * 0.52);
      cv.style.width = side + 'px';
      cv.style.height = side + 'px';
      var r = Math.min(devicePixelRatio || 1, 2);   /* 限制到 2，省一半显存 */
      cv.width = side * r;
      cv.height = side * r;
      cell = cv.width / N;
      draw();
    }

    /* ── 出题 ── */
    function nextWord() {
      if (pi >= pool.length) { return finish('通关', '拼了 ' + done + ' 个词'); }
      word = pool[pi++];
      need = 0;
      buildBlocks();
      paintTop();
    }

    function buildBlocks() {
      blocks = [];
      var letters = word.name.toLowerCase().replace(/[^a-z]/g, '').split('');
      var charset = 'abcdefghijklmnopqrstuvwxyz'.split('');
      var use = [];
      letters.forEach(function (c) { use.push(c); });
      /* 加 2 个干扰字母 */
      var guard = 0;
      while (use.length < Math.min(N * N - 40, letters.length + 2) && guard++ < 50) {
        var x = charset[Math.random() * charset.length | 0];
        if (use.indexOf(x) < 0) use.push(x);
      }
      /* 随机放位置，避开蛇 */
      use.forEach(function (c) {
        var tries = 0, p;
        do {
          p = { x: Math.random() * N | 0, y: Math.random() * N | 0 };
          tries++;
        } while (tries < 200 && (occupied(p) || snake.some(function (s) { return s.x === p.x && s.y === p.y; })));
        blocks.push({ x: p.x, y: p.y, ch: c });
      });
    }

    function occupied(p) {
      return blocks.some(function (b) { return b.x === p.x && b.y === p.y; });
    }

    /* ── 顶栏 ── */
    function paintTop() {
      var top = document.getElementById('snTop');
      var letters = word.name.toLowerCase().replace(/[^a-z]/g, '');
      var st = S();
      var html = '<span style="color:#8794a7;font-size:2.2vmin;font-weight:700">' +
        st.name + ' ' + Math.min(inStage + 1, st.n) + '/' + st.n + '</span>' +
        '<span style="color:#8794a7;font-size:2.4vmin;margin-left:1.4vmin">拼出</span>';
      for (var i = 0; i < letters.length; i++) {
        var got = i < need;
        html += '<span style="color:' + (got ? '#3ddc97' : '#ffc857') + ';letter-spacing:.2vmin;' +
          'opacity:' + (i === need ? '1' : (got ? '.85' : '.4')) + '">' +
          (got ? letters[i] : '·') + '</span>';
      }
      top.innerHTML = html;
      if (typeof paintLives === 'function') paintLives();

      /* 释义：大字放下面 */
      var mean = document.getElementById('snMean');
      if (mean) mean.textContent = (word.trans && word.trans[0]) || word.name;
    }

    /* ── 移动 ── */
    var fxTimer = null;
    function fxLoop() {
      if (over) return;
      if (fx.length) { draw(); requestAnimationFrame(fxLoop); }
      else { fxTimer = null; }
    }
    function kickFx() {
      if (!fxTimer) { fxTimer = 1; requestAnimationFrame(fxLoop); }
    }

    function step() {
      if (over) return;
      if (queue.length) { dir = queue.shift(); }

      var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

      /* 全联通：从一边出去，从对面进来（不撞墙） */
      head.x = (head.x + N) % N;
      head.y = (head.y + N) % N;
      /* 撞自己 */
      if (snake.some(function (s, i) { return i > 0 && s.x === head.x && s.y === head.y; })) return die('撞到自己了');

      snake.unshift(head);

      /* 吃字母 */
      var bi = blocks.findIndex(function (b) { return b.x === head.x && b.y === head.y; });
      var ate = bi >= 0;
      var letters = word.name.toLowerCase().replace(/[^a-z]/g, '');

      if (ate) {
        var b = blocks[bi];
        if (b.ch === letters[need]) {
          /* 吃对：这块才真的消失 */
          blocks.splice(bi, 1);
          need++;
          right++;
          score += 5;
          burst(b.x * cell + cell / 2, b.y * cell + cell / 2, '#rgba(61,220,151,ALPHA)', 10); kickFx();
          SFXok();
          if (need >= letters.length) {
            /* 拼完一词 */
            done++;
            score += 20;
            inStage++;
            toast('✓ ' + word.name);
            draw();
            setTimeout(function () {
              /* 这一档玩满了 → 结算 */
              if (inStage >= S().n) {
                return finish('过关', '拼成 ' + done + ' 词');
              }
              if (pi >= pool.length) return finish('过关', '拼成 ' + done + ' 词');
              nextWord();
              draw();
            }, 600);
            return;
          }
          paintTop();
        } else {
          /* 吃错：块留着（只标红闪），否则后面的字母就永远吃不全 */
          wrong++;
          score = Math.max(0, score - 3);
          b.flash = Date.now() + 800;
          ring(b.x * cell + cell / 2, b.y * cell + cell / 2); kickFx();
          SFXbad();
          shake();

          var lv = S();
          if (lv.lives > 0) {
            /* 挑战：扣命 */
            livesLeft--;
            paintLives();
            if (livesLeft <= 0) {
              setTimeout(function () { die('命用完了'); }, 500);
              return;
            }
          } else if (lv.name === '简单') {
            /* 简单：只缩短，最短留 2 格，不会死 */
            snake = snake.slice(0, Math.max(2, snake.length - 1));
          } else {
            /* 正常：缩短两格，缩到 2 格以下就饿死 */
            snake = snake.slice(0, Math.max(0, snake.length - 2));
            if (snake.length < 2) {
              setTimeout(function () { die('蛇饿死了'); }, 500);
              return;
            }
          }
          setTimeout(function () { if (!over) draw(); }, 820);
        }
      } else {
        snake.pop();
      }

      if (snake.length < 2) return die('蛇太短了');
      draw();
    }

    /* ── 粒子（吃对爆花 / 吃错冲击波）── */
    var fx = [];
    function burst(px, py, color, n) {
      for (var i = 0; i < (n || 8); i++) {
        var a = Math.random() * 6.284, sp = cell * (0.06 + Math.random() * 0.14);
        fx.push({
          x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 1, r: cell * (0.03 + Math.random() * 0.06), c: color
        });
      }
    }
    function ring(px, py) {
      fx.push({ ring: true, x: px, y: py, life: 1, c: '#ff5c6c' });
    }
    function stepFx() {
      for (var i = fx.length - 1; i >= 0; i--) {
        var p = fx[i];
        p.life -= 0.055;
        if (p.life <= 0) { fx.splice(i, 1); continue; }
        if (!p.ring) { p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; }
      }
    }

    /* ── 画 ── */
    function draw() {
      g2.clearRect(0, 0, cv.width, cv.height);

      /* 背景：中心光晕 + 点阵网格 */
      var cx = cv.width / 2, cy = cv.height / 2;
      var bg = g2.createRadialGradient(cx, cy, 0, cx, cy, cv.width * 0.7);
      bg.addColorStop(0, 'rgba(255,200,87,.045)');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      g2.fillStyle = bg;
      g2.fillRect(0, 0, cv.width, cv.height);

      g2.fillStyle = 'rgba(255,255,255,.05)';
      for (var i = 0; i <= N; i++) {
        for (var j = 0; j <= N; j++) {
          g2.beginPath();
          g2.arc(i * cell, j * cell, Math.max(0.6, cell * 0.012), 0, 6.284);
          g2.fill();
        }
      }

      /* 字母块 */
      if (word) {
        var letters = word.name.toLowerCase().replace(/[^a-z]/g, '');
        var t = Date.now();
        blocks.forEach(function (b) {
          var flashing = b.flash && Date.now() < b.flash;
          var isNext = S().hint && b.ch === letters[need];
          var bx = b.x * cell, by = b.y * cell;

          /* 下一个要吃的：呼吸缩放 + 外发光 */
          var sc = 1;
          if (isNext && !flashing) sc = 1 + Math.sin(t / 220) * 0.06;

          var pad = cell * 0.13;
          var w = (cell - pad * 2) * sc, h = w;
          var ox = bx + cell / 2 - w / 2, oy = by + cell / 2 - h / 2;

          if (isNext && !flashing) {
            g2.shadowColor = 'rgba(255,200,87,.75)';
            g2.shadowBlur = cell * 0.5;
          } else if (flashing) {
            g2.shadowColor = 'rgba(255,92,108,.8)';
            g2.shadowBlur = cell * 0.6;
          } else {
            g2.shadowColor = 'rgba(91,184,255,.3)';
            g2.shadowBlur = cell * 0.25;
          }

          var grd = g2.createLinearGradient(ox, oy, ox, oy + h);
          if (flashing) {
            grd.addColorStop(0, '#4a1a1f'); grd.addColorStop(1, '#2c1013');
          } else if (isNext) {
            grd.addColorStop(0, '#3d3016'); grd.addColorStop(1, '#241c0c');
          } else {
            grd.addColorStop(0, '#1b2634'); grd.addColorStop(1, '#101821');
          }
          g2.fillStyle = grd;
          roundRect(g2, ox, oy, w, h, cell * 0.24);
          g2.fill();

          g2.shadowBlur = 0;
          g2.strokeStyle = flashing ? '#ff5c6c' : (isNext ? '#ffc857' : 'rgba(91,184,255,.5)');
          g2.lineWidth = Math.max(1.4, cell * 0.045);
          roundRect(g2, ox, oy, w, h, cell * 0.24);
          g2.stroke();

          g2.fillStyle = flashing ? '#ff9aa4' : (isNext ? '#ffe0a3' : '#9ad4ff');
          g2.font = '900 ' + (cell * 0.6 * sc) + 'px system-ui,sans-serif';
          g2.textAlign = 'center'; g2.textBaseline = 'middle';
          g2.fillText(b.ch, bx + cell / 2, by + cell / 2 + cell * 0.02);
        });
      }

      /* 蛇：尾巴渐细 + 明暗交替 + 高光 */
      var len = snake.length;
      for (var k = len - 1; k >= 0; k--) {
        var s2 = snake[k];
        var head = k === 0;
        var ratio = 1 - (k / Math.max(len, 1)) * 0.42;   /* 越靠尾越细 */
        var size = cell * (head ? 0.92 : 0.9 * ratio);
        var sx2 = s2.x * cell + cell / 2 - size / 2;
        var sy2 = s2.y * cell + cell / 2 - size / 2;

        if (head) {
          g2.shadowColor = 'rgba(255,200,87,.6)';
          g2.shadowBlur = cell * 0.45;
        }
        var sg = g2.createLinearGradient(sx2, sy2, sx2, sy2 + size);
        if (head) {
          sg.addColorStop(0, '#ffe9b8'); sg.addColorStop(0.5, '#ffd98a'); sg.addColorStop(1, '#e8a63c');
        } else {
          var alt = k % 2 === 0;
          sg.addColorStop(0, alt ? '#f5c268' : '#e8a63c');
          sg.addColorStop(1, alt ? '#c9862a' : '#b87722');
        }
        g2.fillStyle = sg;
        roundRect(g2, sx2, sy2, size, size, cell * 0.3);
        g2.fill();
        g2.shadowBlur = 0;

        /* 身上一道高光 */
        if (!head) {
          g2.fillStyle = 'rgba(255,255,255,.13)';
          roundRect(g2, sx2 + size * 0.18, sy2 + size * 0.14, size * 0.64, size * 0.2, size * 0.1);
          g2.fill();
        }
      }

      /* 蛇头：眼睛跟着方向走 */
      var hd = snake[0];
      if (hd) {
        var hcx = hd.x * cell + cell / 2, hcy = hd.y * cell + cell / 2;
        var er = cell * 0.085;
        var off = cell * 0.15;
        var ex = dir.x * off * 0.7, ey = dir.y * off * 0.7;
        /* 垂直于方向的偏移，做出两只眼 */
        var px2 = -dir.y, py2 = dir.x;
        [-1, 1].forEach(function (side) {
          var e1 = hcx + ex + px2 * off * side;
          var e2 = hcy + ey + py2 * off * side;
          g2.fillStyle = '#1a1206';
          g2.beginPath(); g2.arc(e1, e2, er, 0, 6.284); g2.fill();
          g2.fillStyle = '#fff';
          g2.beginPath(); g2.arc(e1 - dir.x * er * 0.3, e2 - dir.y * er * 0.3, er * 0.38, 0, 6.284); g2.fill();
        });
      }

      /* 粒子 */
      stepFx();
      fx.forEach(function (p) {
        if (p.ring) {
          g2.strokeStyle = 'rgba(255,92,108,' + (p.life * 0.75) + ')';
          g2.lineWidth = cell * 0.1 * p.life;
          g2.beginPath();
          g2.arc(p.x, p.y, cell * (1.2 - p.life) * 1.8, 0, 6.284);
          g2.stroke();
        } else {
          g2.fillStyle = p.c.replace('ALPHA', (p.life * 0.9).toFixed(2));
          g2.beginPath();
          g2.arc(p.x, p.y, p.r * p.life, 0, 6.284);
          g2.fill();
        }
      });
    }

    function roundRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }

    /* ── 反馈 ── */
    function SFXok() { try { var c = audio(); beep(c, 820, .06, .08); } catch (e) {} }
    function SFXbad() { try { var c = audio(); beep(c, 180, .16, .1); } catch (e) {} }
    var AC = null;
    function audio() { return AC || (AC = new (window.AudioContext || window.webkitAudioContext)()); }
    function beep(c, f, d, v) {
      var o = c.createOscillator(), gg = c.createGain();
      o.frequency.value = f; gg.gain.value = v;
      gg.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
      o.connect(gg); gg.connect(c.destination); o.start(); o.stop(c.currentTime + d + .02);
    }
    function shake() {
      cv.style.transform = 'translateX(3px)';
      setTimeout(function () { cv.style.transform = 'translateX(-3px)'; }, 50);
      setTimeout(function () { cv.style.transform = ''; }, 100);
    }
    function toast(t) {
      var d = document.createElement('div');
      d.textContent = t;
      d.style.cssText = 'position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);' +
        'font-size:6vmin;font-weight:900;color:#3ddc97;z-index:9;pointer-events:none;' +
        'text-shadow:0 0 4vmin rgba(61,220,151,.5);transition:.3s';
      document.body.appendChild(d);
      setTimeout(function () { d.style.opacity = '0'; d.style.transform = 'translate(-50%,-70%)'; }, 300);
      setTimeout(function () { d.remove(); }, 700);
    }

    /* ── 结束 ── */
    function die(reason) {
      if (over) return;
      over = true;
      if (timer) clearInterval(timer);
      ctx.onResult(word ? word.name : '?', false, 0);
      document.getElementById('snTip').innerHTML =
        '<span style="color:#ff5c6c">' + reason + '</span>　得分 ' + score +
        '　拼成 ' + done + ' 词';
      setTimeout(function () {
        ctx.finish(reason + '，得分 ' + score + '，拼成 ' + done + ' 词');
      }, 300);
    }

    function finish(win, sub) {
      if (over) return;
      over = true;
      if (timer) clearInterval(timer);
      ctx.finish(sub + '（' + S().name + '），得分 ' + score);
      document.getElementById('snTip').innerHTML =
        '<span style="color:#3ddc97">' + win + '</span>　' + sub + '　得分 ' + score;
    }

    /* ── 控制：滑动 + 方向键 ── */
    var sx = 0, sy = 0, swiped = false;
    function turn(dx, dy) {
      /* 不能 180 度回头 */
      if (dx === -dir.x && dy === -dir.y) return;
      var last = queue.length ? queue[queue.length - 1] : dir;
      if (dx === -last.x && dy === -last.y) return;
      if (dx === last.x && dy === last.y) return;
      if (queue.length < 3) queue.push({ x: dx, y: dy });
    }

    cv.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      sx = t.clientX; sy = t.clientY; swiped = false;
    }, { passive: true });

    cv.addEventListener('touchmove', function (e) {
      if (swiped) return;
      var t = e.touches[0];
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
      swiped = true;
      if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0);
      else turn(0, dy > 0 ? 1 : -1);
    }, { passive: true });

    function onKey(e) {
      if (e.key === 'ArrowLeft') { turn(-1, 0); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { turn(1, 0); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { turn(0, -1); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { turn(0, 1); e.preventDefault(); }
    }
    document.addEventListener('keydown', onKey);

    /* 挑战关的命数显示在顶栏 */
    function paintLives() {
      var lv = S();
      var el = document.getElementById('snTop');
      if (!el) return;
      var box = document.getElementById('snLife');
      if (lv.lives <= 0) {
        if (box) box.remove();
        return;
      }
      if (!box) {
        box = document.createElement('span');
        box.id = 'snLife';
        box.style.cssText = 'margin-left:1.4vmin;font-size:3vmin;color:#ff5c6c';
        el.appendChild(box);
      }
      var h = '';
      for (var i = 0; i < lv.lives; i++) h += (i < livesLeft ? '❤' : '♡');
      box.textContent = h;
    }

    function restartTimer() {
      if (timer) clearInterval(timer);
      timer = setInterval(step, S().tick);
    }

    /* ── 启动 ── */
    pool = (ctx.dict || []).slice();
    /* 洗一下，优先短词（格子放得下） */
    pool.sort(function (a, b) {
      var la = (a.name || '').length, lb = (b.name || '').length;
      if (la > 11) la = 99;
      if (lb > 11) lb = 99;
      return la - lb;
    });
    pool = pool.slice(0, 18);
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0; var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }

    if (!pool.length) {
      root.innerHTML = '<div class="lgBox"><div class="lgWord">没有词库</div>' +
        '<div class="lgPh">先去右上角导入词库</div></div>';
      return { destroy: function () {} };
    }

    snake = [{ x: 4, y: 8 }, { x: 3, y: 8 }, { x: 2, y: 8 }];
    dir = { x: 1, y: 0 };
    setTimeout(fit, 60);
    window.addEventListener('resize', fit);

    /* 等玩家选难度 */
    var pick = document.getElementById('snPick');
    pick.addEventListener('click', function (e) {
      var card = e.target.closest ? e.target.closest('.snLv') : null;
      if (!card) return;
      stage = parseInt(card.dataset.i, 10) || 0;
      inStage = 0;
      LG.rankLevel = S().name === '挑战' ? '挑战' : '';   /* 只有挑战档上榜 */
      livesLeft = S().lives;
      paintLives();
      pick.style.display = 'none';
      nextWord();
      draw();
      restartTimer();
    });

    return {
      destroy: function () {
        over = true;
        if (timer) clearInterval(timer);
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', fit);
      }
    };
  }
});
