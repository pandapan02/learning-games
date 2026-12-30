/* ══════════ 玩法：看图猜词 ══════════
   屏幕上给一个图（emoji），从四个英文里选出它对的那个。
   —— 百词斩那套：图先于字，看到图就想词。

   为什么这个对单词有用：
     背单词最弱的一环是"中文释义记不住"，
     因为中文释义是抽象的字。图是具体的，记得住。
     看到 🛑 想到 stop，比看到「停下」想到 stop 更牢。

   图从哪来：词库里的 emoji 字段（54 个词手工配过）
   科目：只英语（需要英文选项）
*/
LG.register({
  id: 'picword',
  name: '🖼️ 看图猜词',
  goal: '看到图能立刻说出对应的英文，反应时间 3 秒内',
  desc: '给一个图，从四个英文里选出对的；答错先给提示',
  subjects: ['en'],

  mount: function (root, ctx) {
    var STAGES = [
      { name: '热身', n: 4, hint: true,  sec: 6 },
      { name: '进阶', n: 6, hint: true,  sec: 4 },
      { name: '挑战', n: 8, hint: false, sec: 3 }
    ];
    var stage = 0, inStage = 0, right = 0, streak = 0, best = 0;
    var cur = null, answered = false, hinted = false, timer = null, left = 0;

    root.innerHTML =
      '<div style="display:flex;flex-direction:column;height:100%;width:100%;gap:1.2vmin;' +
        'align-items:center;padding-top:1vmin">' +
        '<div id="pwTag" style="flex:0 0 auto;font-size:2.6vmin;font-weight:800;color:#ffc857"></div>' +
        /* 图 */
        '<div id="pwPic" style="flex:0 0 auto;display:flex;align-items:center;justify-content:center;' +
          'font-size:min(36vmin,190px);line-height:1;min-height:34vmin"></div>' +
        /* 音标（热身/进阶显示） */
        '<div id="pwPh" style="flex:0 0 auto;font-size:2.8vmin;color:#5bb8ff;min-height:4vmin"></div>' +
        /* 倒计时条 */
        '<div style="flex:0 0 auto;width:86%;height:1.2vmin;border-radius:1vmin;' +
          'background:#1d242e;overflow:hidden">' +
          '<div id="pwBar" style="height:100%;width:100%;border-radius:1vmin;' +
            'background:linear-gradient(90deg,#3ddc97,#ffc857);transition:width .1s linear"></div>' +
        '</div>' +
        /* 四个选项 */
        '<div id="pwOpts" style="flex:1 1 auto;display:grid;grid-template-columns:1fr 1fr;' +
          'gap:1.4vmin;width:100%;padding:1vmin 3vmin;align-content:center"></div>' +
        '<div id="pwTip" style="flex:0 0 auto;height:5vmin;font-size:2.6vmin;color:#8794a7;' +
          'text-align:center;padding-bottom:1vmin"></div>' +
      '</div>';

    var AC = null;
    function audio() { return AC || (AC = new (window.AudioContext || window.webkitAudioContext)()); }
    function tone(f, d, type, v, to) {
      try {
        var c = audio(), o = c.createOscillator(), g = c.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + d);
        g.gain.value = v == null ? .1 : v;
        g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
        o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + d + .02);
      } catch (e) {}
    }

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    /* ── 选难度 ── */
    function pickLevel() {
      var box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;z-index:9;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2vmin;padding:6vmin;background:rgba(8,11,17,.96)';
      box.innerHTML = '<div style="font-size:5vmin;font-weight:900">选难度</div>' +
        STAGES.map(function (s, i) {
          return '<div class="pwLv" data-i="' + i + '" style="width:min(78vmin,320px);' +
            'padding:2.2vmin;border-radius:2vmin;background:' +
            (i === 0 ? 'rgba(61,220,151,.10)' : '#161d27') + ';border:2px solid ' +
            (i === 0 ? '#3ddc97' : i === 1 ? '#ffc857' : '#ff8fa0') + ';text-align:center">' +
            '<div style="font-size:4vmin;font-weight:900;color:' +
            (i === 0 ? '#3ddc97' : i === 1 ? '#ffc857' : '#ff8fa0') + '">' + s.name + '</div>' +
            '<div style="font-size:2.4vmin;color:#8794a7;margin-top:.5vmin">' +
            s.n + ' 题 · 每题 ' + s.sec + ' 秒 · ' + (s.hint ? '答错先给提示' : '不给提示') +
            '</div></div>';
        }).join('');
      root.appendChild(box);
      box.addEventListener('click', function (e) {
        var c = e.target.closest ? e.target.closest('.pwLv') : null;
        if (!c) return;
        stage = parseInt(c.dataset.i, 10) || 0;
        inStage = 0; right = 0;
        LG.rankLevel = STAGES[stage].name;
        box.remove();
        nextQ();
      });
    }

    /* ── 出题 ── */
    function showPic(w) {
      var el = document.getElementById('pwPic');
      var base = (location.pathname.indexOf('/demo/') >= 0) ? '../' : '';
      if (w.pic) {
        el.innerHTML = '';
        var im = document.createElement('img');
        im.src = base + w.pic;
        im.alt = '';
        im.style.cssText = 'height:min(34vmin,180px);width:auto;max-width:60vw;object-fit:contain;display:block';
        el.appendChild(im);
      } else {
        el.textContent = w.emoji || '';
      }
    }

    function nextQ() {
      if (inStage >= STAGES[stage].n) return endStage();
      answered = false; hinted = false;
      var pool = (ctx.dict || []).filter(function (w) { return w.emoji || w.pic; });
      if (!pool.length) {
        document.getElementById('pwPic').textContent = '❓';
        document.getElementById('pwTip').textContent = '这个词库没有配图';
        return;
      }
      cur = pool[Math.random() * pool.length | 0];

      document.getElementById('pwTag').textContent =
        STAGES[stage].name + ' ' + (inStage + 1) + '/' + STAGES[stage].n +
        (streak >= 2 ? '　连对 ' + streak : '');
      showPic(cur);
      document.getElementById('pwPh').textContent = '';

      var opts = [cur.name];
      var others = (ctx.dict || []).filter(function (w) { return w.name !== cur.name; });
      while (opts.length < 4 && others.length) {
        opts.push(others.splice(Math.random() * others.length | 0, 1)[0].name);
      }
      shuffle(opts);

      var box = document.getElementById('pwOpts');
      box.innerHTML = '';
      opts.forEach(function (o) {
        var b = document.createElement('div');
        b.textContent = o;
        b.style.cssText = 'display:flex;align-items:center;justify-content:center;' +
          'text-align:center;border-radius:1.8vmin;font-size:min(5.4vmin,30px);font-weight:800;' +
          'padding:2.4vmin 1vmin;background:#1a2230;border:2px solid #222c38;color:#eef3f9;' +
          'word-break:break-word;user-select:none';
        b.onclick = function () { pick(b, o); };
        box.appendChild(b);
      });

      startTimer();
    }

    /* ── 倒计时 ── */
    function startTimer() {
      if (timer) clearInterval(timer);
      var total = STAGES[stage].sec * 1000;
      left = total;
      var bar = document.getElementById('pwBar');
      bar.style.width = '100%';
      timer = setInterval(function () {
        left -= 100;
        var r = Math.max(0, left / total);
        bar.style.width = (r * 100) + '%';
        bar.style.background = r > .5 ? 'linear-gradient(90deg,#3ddc97,#ffc857)' :
          (r > .25 ? '#ffc857' : '#ff5c6c');
        if (left <= 0) {
          clearInterval(timer);
          timer = null;
          if (!answered) timeoutQ();
        }
      }, 100);
    }

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null; }
    }

    function timeoutQ() {
      answered = true;
      streak = 0;
      markAnswer();
      document.getElementById('pwTip').innerHTML =
        '<span style="color:#ff5c6c">超时了</span>　答案是 ' + cur.name;
      ctx.onResult(cur.name, false, 0);
      tone(180, .2, 'sawtooth', .1, 90);
      setTimeout(function () {
        inStage++;
        nextQ();
      }, 1500);
    }

    /* ── 选 ── */
    function pick(el, choice) {
      if (answered) return;
      if (choice === cur.name) {
        answered = true;
        stopTimer();
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.22)';
        var r = el.getBoundingClientRect();
        var d = document.createElement('div');
        d.textContent = '+' + (hinted ? 5 : 10);
        d.style.cssText = 'position:fixed;left:' + (r.left + r.width / 2 - 20) + 'px;top:' +
          r.top + 'px;font-size:5vmin;font-weight:900;color:#3ddc97;z-index:20;' +
          'pointer-events:none;animation:pwFloat .8s ease-out forwards';
        document.body.appendChild(d);
        setTimeout(function () { d.remove(); }, 850);
        if (!document.getElementById('pwKF')) {
          var st = document.createElement('style');
          st.id = 'pwKF';
          st.textContent = '@keyframes pwFloat{0%{opacity:1;transform:translateY(0)}' +
            '100%{opacity:0;transform:translateY(-7vmin) scale(1.3)}}';
          document.head.appendChild(st);
        }

        streak++;
        if (streak > best) best = streak;
        right++;
        ctx.onResult(cur.name, true, 2);
        /* 连对时音高升高（五声音阶） */
        var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
        var freq = 660 * Math.pow(2, PENTA[Math.min(streak - 1, 10)] / 12);
        tone(freq, .1, 'triangle', .09);
        document.getElementById('pwTip').style.color = '#3ddc97';
        document.getElementById('pwTip').textContent =
          streak >= 3 ? '连对 ' + streak + '！' : '答对了';
        setTimeout(function () {
          inStage++;
          nextQ();
        }, 700);
      } else {
        /* 第一次错：给提示（热身/进阶） */
        if (!hinted && STAGES[stage].hint) {
          hinted = true;
          el.style.borderColor = '#ff5c6c';
          el.style.background = 'rgba(255,92,108,.18)';
          el.style.pointerEvents = 'none';
          document.getElementById('pwPh').textContent =
            '提示：首字母 ' + cur.name.charAt(0).toUpperCase() +
            '　共 ' + cur.name.length + ' 个字母';
          document.getElementById('pwTip').textContent = '再试一次（不扣分）';
          document.getElementById('pwTip').style.color = '#ffb74d';
          tone(520, .1, 'triangle', .08);
        } else {
          answered = true;
          stopTimer();
          streak = 0;
          el.style.borderColor = '#ff5c6c';
          el.style.background = 'rgba(255,92,108,.18)';
          markAnswer();
          document.getElementById('pwTip').innerHTML =
            '<span style="color:#ff5c6c">正确答案：' + cur.name + '</span>';
          ctx.onResult(cur.name, false, 0);
          tone(180, .22, 'sawtooth', .12, 90);
          setTimeout(function () {
            inStage++;
            nextQ();
          }, 1500);
        }
      }
    }

    /* 显示答案时把所有选项标出来 */
    function markAnswer() {
      var box = document.getElementById('pwOpts');
      Array.from(box.children).forEach(function (x) {
        if (x.textContent === cur.name) {
          x.style.borderColor = '#3ddc97';
          x.style.background = 'rgba(61,220,151,.20)';
        } else {
          x.style.opacity = '.35';
        }
      });
      document.getElementById('pwPh').textContent =
        cur.usphone ? '/' + cur.usphone + '/' : '';
    }

    /* ── 一关结束 ── */
    function endStage() {
      stopTimer();
      var st = STAGES[stage];
      var rate = right / Math.max(1, st.n);
      var pass = rate >= 0.7;
      document.getElementById('pwTag').textContent = '';
      document.getElementById('pwPic').textContent = pass ? '🎉' : '💪';
      document.getElementById('pwPh').textContent = '';
      document.getElementById('pwOpts').innerHTML =
        '<div style="grid-column:1/3;text-align:center;font-size:4vmin;font-weight:900;color:' +
        (pass ? '#3ddc97' : '#ffc857') + '">' + st.name + '：' + right + '/' + st.n +
        '（' + Math.round(rate * 100) + '%）</div>' +
        '<div style="grid-column:1/3;text-align:center;font-size:2.8vmin;color:#8794a7">' +
        (pass ? '最高连对 ' + best : '正确率要到 70%') + '</div>';
      document.getElementById('pwTip').textContent = '';
      ctx.finish(st.name + '：正确率 ' + Math.round(rate * 100) + '%');
    }

    pickLevel();

    return {
      destroy: function () { stopTimer(); }
    };
  }
});
