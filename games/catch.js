/* ══════════ 玩法 4：接单词（点击版，不用拖动） ══════════
 *
 * 2026-12-06 手感改造（样板）：
 *   原来 点对 → 只是变个绿；点错 → 只是变个红。没有任何反馈层次。
 *   现在 每次点击都过 LG.feel.feedback()：音效 + 挤压 + 震动 + 数值飘字，
 *        三档强度（correct / streak / wrong）成比例，不是每下都抖一样重。
 *   另外 卡片入场做了错峰弹出，答对后卡片缩走，倒计时最后 10 秒有滴答。
 */
LG.register({
  id: 'catch', name: '接单词', icon: '🏃',
  goal: '在四张中文卡里一眼认出对的那张，不犹豫',  desc: '四张中文卡飘着，点对的那张。点错只扣几秒，不会结束',
  mount: function (root, ctx) {
    var W = 0, H = 0, cards = [], target = null, score = 0, timeLeft = 90, timer = null, done = false;
    var streak = 0, streakBest = 0, lastTick = -1;
    var F = (window.LG && LG.feel) || null;

    root.innerHTML =
      '<div id="cTop" class="lgTag" style="margin-bottom:1.6vmin"></div>' +
      '<div id="cField" style="position:relative;flex:1 1 auto;min-height:0;background:#121821;' +
        'border:2px solid #252e3b;border-radius:2.6vmin;overflow:hidden"></div>';

    var field = root.querySelector('#cField');

    function measure() {
      var r = field.getBoundingClientRect();
      W = r.width; H = r.height;
    }
    window.addEventListener('resize', measure);
    setTimeout(measure, 50);

    function nextQuestion() {
      if (done) return;
      var d = ctx.dict;
      if (!d.length) return;
      target = d[Math.floor(Math.random() * d.length)];
      var right = (target.trans && target.trans[0]) || target.name;
      var pool = d.filter(function (x) { return ((x.trans && x.trans[0]) || x.name) !== right; });
      var opts = [{ o: target, right: true }];
      while (opts.length < 4 && pool.length) {
        opts.push({ o: pool.splice(Math.floor(Math.random() * pool.length), 1)[0], right: false });
      }
      opts.sort(function () { return Math.random() - 0.5; });

      if (!W) measure();
      field.innerHTML = '';
      cards = opts.map(function (it, i) {
        var el = document.createElement('div');
        el.className = 'cCard' + (it.right ? ' right' : '');
        el.textContent = (it.o.trans && it.o.trans[0]) || it.o.name;
        var col = i % 2, row = Math.floor(i / 2);
        el.style.left = (W * (col ? 0.70 : 0.30)) + 'px';
        el.style.top = (H * (row ? 0.70 : 0.30)) + 'px';
        el.style.transform = 'translate(-50%,-50%)';
        el.onclick = function (ev) { onPick(it, el, ev); };
        field.appendChild(el);
        return el;
      });

      // 错峰入场：四张卡依次弹出来，比一起出现有节奏
      cards.forEach(function (el, i) {
        el.style.opacity = '0';
        el.style.transition = 'opacity .12s';
        setTimeout(function () {
          el.style.opacity = '1';
          if (F) F.pop(el, 1.12);
        }, 40 + i * 45);
      });
      paint();
    }

    function onPick(it, el, ev) {
      if (done) return;
      var pt = pointerXY(ev, el);

      if (it.right) {
        score++;
        streak++;
        if (streak > streakBest) streakBest = streak;

        el.style.background = 'rgba(61,220,151,.28)';
        el.style.borderColor = '#3ddc97';
        el.style.pointerEvents = 'none';
        el.style.transition = 'transform .2s,opacity .2s';

        if (F) {
          // 连击到 3 的倍数：升一档强度，别一直用同一种反馈
          var kind = (streak >= 3 && streak % 3 === 0) ? 'streak' : 'correct';
          F.feedback(kind, {
            el: el, x: pt.x, y: pt.y,
            text: (streak >= 3 && streak % 3 === 0) ? ('连击 ' + streak) : '+1',
            shakeEl: field
          });
        }
        ctx.onResult(target.name, true);

        // 卡片缩走再换题，不要「啪」地整屏刷新
        setTimeout(function () {
          el.style.transform = 'translate(-50%,-50%) scale(.2)';
          el.style.opacity = '0';
        }, 60);
        setTimeout(nextQuestion, 300);

      } else {
        streak = 0;
        timeLeft = Math.max(0, timeLeft - 3);

        el.style.background = 'rgba(255,92,108,.28)';
        el.style.borderColor = '#ff5c6c';
        el.style.pointerEvents = 'none';

        if (F) {
          F.feedback('wrong', {
            el: el, x: pt.x, y: pt.y,
            text: '-3s', color: '#ff5c6c', shakeEl: field
          });
        }
        ctx.onResult(target.name, false);

        // 答错的卡摇一下再淡出，让「这张是错的」留在眼里
        el.style.transition = 'transform .18s cubic-bezier(.36,.07,.19,.97),opacity .3s';
        el.style.transform = 'translate(-50%,-50%) rotate(4deg)';
        setTimeout(function () { el.style.transform = 'translate(-50%,-50%) rotate(-3deg)'; }, 90);
        setTimeout(function () {
          el.style.transform = 'translate(-50%,-50%) rotate(0) scale(.85)';
          el.style.opacity = '0.55';
        }, 190);

        if (timeLeft <= 0) setTimeout(endGame, 260);
      }
      paint();
    }

    function pointerXY(ev, el) {
      if (ev && ev.clientX) return { x: ev.clientX, y: ev.clientY };
      var r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    function paint() {
      root.querySelector('#cTop').textContent =
        '接：' + target.name + '　　得分 ' + score +
        (streak >= 2 ? '　　连击 ' + streak : '') +
        '　　时间 ' + Math.ceil(timeLeft) + 's';
    }

    function endGame() {
      if (done) return;
      done = true;
      clearInterval(timer);
      if (F) F.feedback('finish');
      field.innerHTML = '<div style="position:absolute;inset:0;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2vmin">' +
        '<div style="font-size:6vmin;font-weight:900;color:#ffc857">时间到</div>' +
        '<div style="font-size:3.4vmin;color:#8a97a8">接对 ' + score + ' 个' +
        (streakBest >= 3 ? '　最长连击 ' + streakBest : '') + '</div>' +
        '<div class="lgAct show" style="min-width:40vmin">再来一局</div></div>';
      field.querySelector('.lgAct').onclick = function () {
        score = 0; timeLeft = 90; done = false; streak = 0; streakBest = 0; lastTick = -1;
        startTimer(); nextQuestion();
      };
      ctx.finish('接对 ' + score + ' 个');
    }

    function startTimer() {
      clearInterval(timer);
      timer = setInterval(function () {
        if (done) return;
        timeLeft -= 0.2;
        // 最后 10 秒每秒滴答一次，制造压力
        var s = Math.ceil(timeLeft);
        if (s <= 10 && s > 0 && s !== lastTick) {
          lastTick = s;
          if (F) F.sfx('tick', { volume: 0.28, minGap: 0 });
        }
        paint();
        if (timeLeft <= 0) endGame();
      }, 200);
    }

    startTimer();
    nextQuestion();
    return {
      destroy: function () {
        done = true;
        clearInterval(timer);
        window.removeEventListener('resize', measure);
        if (F) F._reset();
      }
    };
  }
});
