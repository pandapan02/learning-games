/* ══════════ 玩法：单词猜谜（挖空 + 花瓣）══════════

   一个词挖掉若干字母，从候选里按空位从左到右填回去。
   填对了锁住；填错了掉一片花瓣。
   花瓣 6 片，掉光就换题（显示答案）。

   为什么不用"猜字母"（Hangman 那套）：
     猜字母是穷举 —— 26 个里挨个试，点对了填进去，猜错掉花瓣，
     学生不需要认识这个单词，坚持点就行。没有"猜"的感觉。

   为什么挖空更有猜谜感：
     空格的位置是线索，认识这个词才知道该填什么；
     候选里有干扰字母，填错位置就是错；
     按顺序填，不能跳着试。

   三档：
     简单   挖 50%   给一半字母
     进阶   挖 80%   只给开头
     挑战   挖 100%  一个字母都不给

   科目：只英语
*/
LG.register({
  id: 'hangman',
  kind: 'game',   // 有花瓣掉光换题的失败条件
  name: '🎯 单词猜谜',
  goal: '按顺序把挖掉的字母填回去，别让花瓣掉光',
  desc: '给中文和单词形状，挖掉的字母从候选里填回去；填错掉花瓣，花瓣数跟词长走',
  subjects: ['en'],

  mount: function (root, ctx) {
    LG.rankLevel = '';

    var STAGES = [
      { name: '简单', n: 8,  rate: 0.5 },
      { name: '进阶', n: 10, rate: 0.8 },
      { name: '挑战', n: 12, rate: 1.0 }
    ];
    var PETALS = 6;

    var stage = 0, inStage = 0, right = 0, streak = 0;
    var cur = null, name = '', holes = [], filled = [], cursor = 0;
    var wrong = 0, locked = false, cands = [], petalAlive = [];

    root.innerHTML =
      '<div style="display:flex;flex-direction:column;height:100%;width:100%;gap:.6vmin;' +
        'align-items:center;padding:.6vmin 2vmin 1.6vmin">' +
        '<div id="whTag" style="flex:0 0 auto;font-size:2.5vmin;font-weight:800;color:#ffc857"></div>' +
        '<canvas id="whFlower" width="220" height="220" ' +
          'style="width:min(25vmin,130px);height:min(25vmin,130px);flex:0 0 auto"></canvas>' +
        '<div id="whMean" style="flex:0 0 auto;font-size:4.8vmin;font-weight:900;color:#ffc857;' +
          'text-align:center;line-height:1.25;padding:0 1vmin;min-height:10vmin;' +
          'display:flex;align-items:center"></div>' +
        '<div id="whPh" style="flex:0 0 auto;font-size:2.6vmin;color:#5bb8ff;min-height:3.4vmin"></div>' +
        '<div id="whSlots" style="flex:0 0 auto;text-align:center;font-size:5.2vmin;' +
          'font-weight:900;line-height:1.9;letter-spacing:.4vmin;padding:.6vmin 0"></div>' +
        '<div id="whCands" style="flex:1 1 auto;display:flex;gap:1.1vmin;flex-wrap:wrap;' +
          'justify-content:center;align-content:flex-start;padding:1vmin 0;overflow-y:auto"></div>' +
        '<div id="whTip" style="flex:0 0 auto;height:4.6vmin;font-size:2.5vmin;color:#8794a7;' +
          'text-align:center"></div>' +
      '</div>';

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    var AC = null;
    function tone(f, d, type, v) {
      try {
        var c = AC || (AC = new (window.AudioContext || window.webkitAudioContext)());
        var o = c.createOscillator(), g = c.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        g.gain.value = v == null ? .1 : v;
        g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
        o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + d + .02);
      } catch (e) {}
    }

    /* ══ 画六瓣花 ══ */
    var falling = [];
    function drawFlower() {
      var cv = document.getElementById('whFlower');
      if (!cv) return;
      var g = cv.getContext('2d');
      var W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      var cx = W / 2, cy = H * 0.44;
      var R = Math.min(W, H) * 0.32;
      var left = PETALS - wrong;

      /* 茎和叶 */
      g.strokeStyle = '#3d6b52';
      g.lineWidth = Math.max(4, W * 0.024);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx, cy + R * 0.24);
      g.quadraticCurveTo(cx - R * 0.18, cy + R * 1.4, cx, cy + R * 2.0);
      g.stroke();
      g.fillStyle = '#3d6b52';
      g.beginPath();
      g.ellipse(cx - R * 0.42, cy + R * 1.5, R * 0.34, R * 0.15, -0.5, 0, 6.284);
      g.fill();

      /* 花瓣 */
      for (var i = 0; i < PETALS; i++) {
        if (!petalAlive[i]) continue;
        var ang = -Math.PI / 2 + i * (Math.PI * 2 / PETALS);
        var px = cx + Math.cos(ang) * R * 0.62;
        var py = cy + Math.sin(ang) * R * 0.62;
        var grd = g.createRadialGradient(px, py, R * 0.05, px, py, R * 0.5);
        if (left <= 2) {
          grd.addColorStop(0, '#ffb3bd'); grd.addColorStop(1, '#e0566b');
        } else {
          grd.addColorStop(0, '#ffe6a8'); grd.addColorStop(1, '#f2a93b');
        }
        g.fillStyle = grd;
        g.beginPath();
        g.ellipse(px, py, R * 0.42, R * 0.28, ang, 0, 6.284);
        g.fill();
      }

      /* 花心 */
      var cg = g.createRadialGradient(cx - R * 0.08, cy - R * 0.08, R * 0.04, cx, cy, R * 0.3);
      cg.addColorStop(0, '#fff3c4');
      cg.addColorStop(1, left > 0 ? '#c9772a' : '#7a5a3a');
      g.fillStyle = cg;
      g.beginPath();
      g.arc(cx, cy, R * 0.27, 0, 6.284);
      g.fill();

      if (left <= 0) {
        g.fillStyle = '#8794a7';
        g.font = '700 ' + Math.round(W * 0.082) + 'px system-ui,sans-serif';
        g.textAlign = 'center';
        g.fillText('花谢了', cx, cy + R * 2.45);
      }

      /* 飘落的花瓣 */
      falling.forEach(function (p) {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.globalAlpha = Math.max(0, p.life);
        g.fillStyle = '#e0566b';
        g.beginPath();
        g.ellipse(0, 0, R * 0.28, R * 0.17, 0, 0, 6.284);
        g.fill();
        g.restore();
      });
    }

    function dropPetal() {
      var alive = [];
      for (var i = 0; i < PETALS; i++) if (petalAlive[i]) alive.push(i);
      if (!alive.length) return;
      var idx = alive[Math.random() * alive.length | 0];
      petalAlive[idx] = false;

      var cv = document.getElementById('whFlower');
      if (!cv) return;
      var W = cv.width, H = cv.height;
      var R = Math.min(W, H) * 0.32;
      var cx = W / 2, cy = H * 0.44;
      var ang = -Math.PI / 2 + idx * (Math.PI * 2 / PETALS);
      var p = {
        x: cx + Math.cos(ang) * R * 0.62,
        y: cy + Math.sin(ang) * R * 0.62,
        vx: (Math.random() - 0.5) * 2.2, vy: .8, rot: ang, life: 1
      };
      falling.push(p);
      var frames = 0;
      var iv = setInterval(function () {
        p.vy += 0.45; p.x += p.vx; p.y += p.vy; p.rot += 0.1; p.life -= 0.04;
        drawFlower();
        if (++frames > 26 || p.life <= 0) {
          clearInterval(iv);
          var k = falling.indexOf(p);
          if (k >= 0) falling.splice(k, 1);
          drawFlower();
        }
      }, 30);
    }

    /* ══ 选难度 ══ */
    function pickLevel() {
      var box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;z-index:9;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2vmin;padding:6vmin;background:rgba(8,11,17,.96)';
      box.innerHTML = '<div style="font-size:5vmin;font-weight:900">选难度</div>' +
        STAGES.map(function (s, i) {
          var c = i === 0 ? '#3ddc97' : i === 1 ? '#ffc857' : '#ff8fa0';
          var give = Math.round((1 - s.rate) * 100);
          return '<div class="whLv" data-i="' + i + '" style="width:min(78vmin,320px);' +
            'padding:2.2vmin;border-radius:2vmin;background:' +
            (i === 0 ? 'rgba(61,220,151,.10)' : '#161d27') + ';border:2px solid ' + c +
            ';text-align:center">' +
            '<div style="font-size:4vmin;font-weight:900;color:' + c + '">' + s.name +
              (i === (LG.dictLv || 0) ? '<span style="font-size:2.2vmin;color:#0b0e14;' +
                'background:' + c + ';border-radius:1vmin;padding:.2vmin .8vmin;' +
                'margin-left:1vmin;vertical-align:middle">推荐</span>' : '') + '</div>' +
            '<div style="font-size:2.4vmin;color:#8794a7;margin-top:.5vmin">' +
            s.n + ' 题 · ' + (give > 0 ? '给 ' + give + '% 字母' : '一个字母都不给') +
            ' · 花瓣按词长定</div></div>';
        }).join('');
      root.appendChild(box);
      box.addEventListener('click', function (e) {
        var c = e.target.closest ? e.target.closest('.whLv') : null;
        if (!c) return;
        stage = parseInt(c.dataset.i, 10) || 0;
        inStage = 0; right = 0;
        LG.rankLevel = STAGES[stage].name;
        box.remove();
        nextQ();
      });
    }

    /* ══ 出题 ══ */
    function nextQ() {
      if (inStage >= STAGES[stage].n) return endStage();
      var pool = (ctx.dict || []).filter(function (w) {
        return /^[A-Za-z]{3,}$/.test(w.name);
      });
      if (!pool.length) {
        document.getElementById('whMean').textContent = '词库加载中…';
        var tries = (window.__whWait || 0) + 1;
        window.__whWait = tries;
        if (tries <= 15) setTimeout(nextQ, 400);
        else document.getElementById('whMean').textContent = '这个词库没有合适的词';
        return;
      }
      window.__whWait = 0;

      locked = false;
      wrong = 0;
      cursor = 0;
      falling = [];
      /* 花瓣数跟这个词走：挖得越多，容错越少（每空平均只许错一次）
         最少 3 片，最多 9 片 —— 固定 6 片会让短词和长词一样好过 */
      PETALS = Math.max(3, Math.min(9, holesCount + 1));
      /* 花瓣数组在下面 holes 算完之后再建 */

      cur = pool[Math.random() * pool.length | 0];
      name = cur.name;

      var rate = STAGES[stage].rate;
      var want = Math.max(1, Math.min(name.length, Math.round(name.length * rate)));
      var idx = [];
      for (var i = 0; i < name.length; i++) idx.push(i);
      if (rate >= 1) {
        holes = idx;                              /* 100%：全挖 */
      } else {
        /* 留第一个字母当线索，其余随机挖 */
        var rest = idx.filter(function (x) { return x > 0; });
        shuffle(rest);
        holes = rest.slice(0, want).sort(function (a, b) { return a - b; });
      }
      var holesCount = holes.length;
      /* 花瓣数跟这个词走：挖得越多容错越少（每空平均只许错一次）
         最少 3 片、最多 9 片 —— 固定 6 片会让短词和长词一样好过 */
      PETALS = Math.max(3, Math.min(9, holesCount + 1));
      petalAlive = [];
      for (var pi = 0; pi < PETALS; pi++) petalAlive.push(true);
      filled = [];

      /* 候选：正确的挖空字母 + 干扰，凑够 9 个 */
      cands = [];
      holes.forEach(function (h) {
        var c = name[h].toLowerCase();
        if (cands.length < 9 - 0 && cands.filter(function (x) { return x === c; }).length < 1) {
          cands.push(c);
        }
      });
      if (!cands.length) cands.push(name[0].toLowerCase());
      var alpha = 'aeioustrnlcdmpbghwyfk'.split('');
      var guard = 0;
      while (cands.length < 9 && guard++ < 120) {
        var x = alpha[Math.random() * alpha.length | 0];
        if (cands.indexOf(x) < 0) cands.push(x);
      }
      cands = shuffle(cands);

      document.getElementById('whTag').textContent =
        STAGES[stage].name + ' ' + (inStage + 1) + '/' + STAGES[stage].n +
        (streak >= 2 ? '　连对 ' + streak : '');
      document.getElementById('whMean').textContent = (cur.trans && cur.trans[0]) || cur.name;
      document.getElementById('whPh').textContent = cur.usphone ? '/' + cur.usphone + '/' : '';
      document.getElementById('whTip').textContent = '从左到右填';
      document.getElementById('whTip').style.color = '#8794a7';

      drawFlower();
      paintSlots();
      paintCands();
    }

    function paintSlots() {
      var box = document.getElementById('whSlots');
      var html = '';
      name.split('').forEach(function (ch, i) {
        var hi = holes.indexOf(i);
        if (hi < 0) {
          /* 给定的字母：下面一条实线 */
          html += '<span style="display:inline-block;width:5vmin;height:6.8vmin;' +
            'line-height:6.8vmin;text-align:center;font-size:5vmin;font-weight:900;' +
            'border-bottom:3px solid #3a4a5e;color:#eef3f9;margin:0 .35vmin">' + ch + '</span>';
        } else {
          var v = filled[hi];
          var isNext = (hi === cursor);
          if (v) {
            html += '<span style="display:inline-block;width:5vmin;height:6.8vmin;' +
              'line-height:6.8vmin;text-align:center;font-size:5vmin;font-weight:900;' +
              'border-bottom:3px solid #3ddc97;color:#3ddc97;margin:0 .35vmin">' + v + '</span>';
          } else {
            /* 空位：一个虚线框，一眼看出"这里要填" */
            html += '<span style="display:inline-block;width:4.6vmin;height:6.2vmin;' +
              'margin:.3vmin .55vmin;border:2px dashed ' +
              (isNext ? '#ffc857' : '#44586e') + ';border-radius:1vmin;' +
              'background:' + (isNext ? 'rgba(255,200,87,.10)' : 'transparent') + '"></span>';
          }
        }
      });
      box.innerHTML = html;
    }

    function paintCands() {
      var box = document.getElementById('whCands');
      box.innerHTML = '';
      cands.forEach(function (c) {
        var k = document.createElement('div');
        k.textContent = c;
        k.style.cssText = 'min-width:10vmin;height:10vmin;display:flex;align-items:center;' +
          'justify-content:center;border-radius:1.7vmin;background:#1d242e;' +
          'border:2px solid #5bb8ff;font-size:5vmin;font-weight:900;color:#eef3f9';
        k.onclick = function () { pick(c, k); };
        box.appendChild(k);
      });
    }

    /* ══ 点一个候选字母：实时判定 ══ */
    function pick(c, el) {
      if (locked) return;
      if (cursor >= holes.length) return;
      var idx = holes[cursor];
      var need = name[idx].toLowerCase();
      if (c === need) {
        filled[cursor] = c;
        cursor++;
        tone(680 + cursor * 40, .08, 'triangle', .08);
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.2)';
        el.style.opacity = '.45';
        paintSlots();
        if (cursor >= holes.length) win();
      } else {
        wrong++;
        tone(200, .16, 'sawtooth', .1);
        dropPetal();
        el.style.borderColor = '#ff5c6c';
        el.style.background = 'rgba(255,92,108,.2)';
        setTimeout(function () {
          el.style.borderColor = '#5bb8ff';
          el.style.background = '#1d242e';
        }, 260);
        var box = document.getElementById('whSlots');
        if (box.animate) box.animate([
          { transform: 'translateX(0)' }, { transform: 'translateX(-5px)' },
          { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }
        ], { duration: 220 });
        document.getElementById('whTip').textContent =
          (wrong >= PETALS) ? '花瓣掉光了' : '不对，还剩 ' + (PETALS - wrong) + ' 片花瓣';
        document.getElementById('whTip').style.color = '#ff8fa0';
        if (wrong >= PETALS) lose();
      }
    }

    function win() {
      locked = true;
      streak++;
      right++;
      ctx.onResult(name, true, 2);
      tone(920, .14, 'square', .1);
      var box = document.getElementById('whSlots');
      Array.from(box.children).forEach(function (el) {
        el.style.color = '#3ddc97';
        el.style.borderBottomColor = '#3ddc97';
      });
      document.getElementById('whTip').innerHTML =
        '<span style="color:#3ddc97">对了！' + name + '</span>' +
        (streak >= 2 ? '　连对 ' + streak : '');
      setTimeout(function () {
        inStage++;
        nextQ();
        document.getElementById('bar').textContent = '答对 ' + right + ' 个';
      }, 1100);
    }

    function lose() {
      locked = true;
      streak = 0;
      ctx.onResult(name, false, 0);
      var box = document.getElementById('whSlots');
      Array.from(box.children).forEach(function (el) {
        el.style.color = '#ff5c6c';
        el.style.borderBottomColor = '#ff5c6c';
      });
      document.getElementById('whTip').innerHTML =
        '<span style="color:#ff5c6c">花谢了 —— 答案是 ' + name + '</span>';
      setTimeout(function () {
        inStage++;
        nextQ();
      }, 1800);
    }

    function endStage() {
      var st = STAGES[stage];
      var rate = right / Math.max(1, st.n);
      document.getElementById('whTag').textContent = '';
      document.getElementById('whMean').textContent = rate >= 0.7 ? '🎉' : '💪';
      document.getElementById('whPh').textContent = '';
      document.getElementById('whSlots').innerHTML = '';
      document.getElementById('whCands').innerHTML = '';
      document.getElementById('whTip').innerHTML =
        '<span style="color:' + (rate >= 0.7 ? '#3ddc97' : '#ffc857') + ';font-size:3.2vmin;' +
        'font-weight:900">' + st.name + '：' + right + '/' + st.n +
        '（' + Math.round(rate * 100) + '%）</span>';
      ctx.finish(st.name + '：正确率 ' + Math.round(rate * 100) + '%');
    }

    pickLevel();
    return { destroy: function () {} };
  }
});
