/* ══════════ 玩法 4：接单词（点击版，不用拖动） ══════════ */
LG.register({
  id: 'catch', name: '接单词', icon: '🏃',
  goal: '在四张中文卡里一眼认出对的那张，不犹豫',  desc: '四张中文卡飘着，点对的那张。点错只扣几秒，不会结束',
  mount: function (root, ctx) {
    var W = 0, H = 0, cards = [], target = null, score = 0, timeLeft = 90, timer = null, done = false;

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
      var labels = ['左上', '右上', '左下', '右下'];
      cards = opts.map(function (it, i) {
        var el = document.createElement('div');
        el.className = 'cCard' + (it.right ? ' right' : '');
        el.textContent = (it.o.trans && it.o.trans[0]) || it.o.name;
        var col = i % 2, row = Math.floor(i / 2);
        el.style.left = (W * (col ? 0.70 : 0.30)) + 'px';
        el.style.top = (H * (row ? 0.70 : 0.30)) + 'px';
        el.style.transform = 'translate(-50%,-50%)';
        el.onclick = function () {
          if (done) return;
          if (it.right) {
            score++;
            el.style.background = 'rgba(61,220,151,.28)';
            el.style.borderColor = '#3ddc97';
            ctx.onResult(target.name, true);
            setTimeout(nextQuestion, 260);
          } else {
            timeLeft = Math.max(0, timeLeft - 3);
            el.style.background = 'rgba(255,92,108,.28)';
            el.style.borderColor = '#ff5c6c';
            ctx.onResult(target.name, false);
            el.style.pointerEvents = 'none';
            if (timeLeft <= 0) endGame();
          }
          paint();
        };
        field.appendChild(el);
        return el;
      });
      paint();
    }

    function paint() {
      root.querySelector('#cTop').textContent =
        '接：' + target.name + '　　得分 ' + score + '　　时间 ' + Math.ceil(timeLeft) + 's';
    }

    function endGame() {
      done = true;
      clearInterval(timer);
      field.innerHTML = '<div style="position:absolute;inset:0;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2vmin">' +
        '<div style="font-size:6vmin;font-weight:900;color:#ffc857">时间到</div>' +
        '<div style="font-size:3.4vmin;color:#8a97a8">接对 ' + score + ' 个</div>' +
        '<div class="lgAct show" style="min-width:40vmin">再来一局</div></div>';
      field.querySelector('.lgAct').onclick = function () {
        score = 0; timeLeft = 90; done = false;
        startTimer(); nextQuestion();
      };
      ctx.finish('接对 ' + score + ' 个');
    }

    function startTimer() {
      clearInterval(timer);
      timer = setInterval(function () {
        if (done) return;
        timeLeft -= 0.2;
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
      }
    };
  }
});
