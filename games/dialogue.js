/* ══════════ 玩法：听说对话 ══════════
   一句一句听小对话：听一句话，从四个回应里选出最合适的那个。
   选对能听到对方的回答（-b.mp3），选错标红可以再选。

   为什么是「固定对话」而不是接 AI 聊天：
     课堂 40 个人、一个麦、噪音大；接 AI 要密钥、要后端、按量收费。
     固定对话零成本、纯静态站就能跑，先把「听→想→选」这条路走通。

   素材：
     dict/dialogue.json        6 个场景 × 3 轮
     dict/audio/dlg/<场景>-<n>-a.mp3   听到的那句
     dict/audio/dlg/<场景>-<n>-b.mp3   正确的回应
   音色和词库一样：en-US-AriaNeural / -8%
*/
LG.register({
  id: 'dialogue',
  kind: 'word',
  name: '听说对话',
  icon: '💬',
  goal: '听一句英语，选出最合适的回答',
  desc: '一句一句听小对话：每轮听一句，从四个回应里选合适的。选对能听到对方的回答',
  subjects: ['en'],

  mount: function (root, ctx) {
    var queue = [];
    var total = 0;
    var qi = 0;
    var right = 0;
    var locked = false;
    var player = null;
    var BASE = '';   /* demo/ 子目录里打开时是 '../' */
    var dead = false;

    root.innerHTML =
      '<div class="lgBox" style="padding:2vmin">' +
        '<div id="dlgTop" style="font-size:2.6vmin;color:#8794a7;text-align:center;' +
          'margin-bottom:1.2vmin"></div>' +
        '<div style="text-align:center">' +
          '<div id="dlgPlay" style="display:inline-flex;align-items:center;justify-content:center;' +
            'gap:1vmin;cursor:pointer;user-select:none;font-size:4.6vmin;font-weight:800;' +
            'padding:1.6vmin 3.4vmin;border-radius:2vmin;background:#1a2230;' +
            'border:2px solid #2a3646;color:#ffd166">🔊 点这里听这句</div>' +
          '<div id="dlgSay" style="margin:1.4vmin 0;font-size:3.2vmin;font-weight:800;' +
            'color:#3ddc97;min-height:4vmin"></div>' +
        '</div>' +
        '<div id="dlgOpts" style="display:grid;grid-template-columns:1fr 1fr;gap:1.2vmin;' +
          'margin-top:1.6vmin"></div>' +
        '<div id="dlgFoot" style="text-align:center;margin-top:1.2vmin;' +
          'font-size:2.2vmin;color:#8794a7"></div>' +
      '</div>';

    var elTop = root.querySelector('#dlgTop');
    var elSay = root.querySelector('#dlgSay');
    var elOpts = root.querySelector('#dlgOpts');
    var elPlay = root.querySelector('#dlgPlay');
    var elFoot = root.querySelector('#dlgFoot');

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function play(file) {
      try {
        if (!player) player = new Audio();
        player.pause();
        player.currentTime = 0;
        player.src = BASE + 'dict/audio/dlg/' + file;
        var pr = player.play();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    }

    function cur() { return queue[qi]; }

    function paintTop() {
      var c = cur();
      elTop.textContent = c.scene.title + '（' + c.scene.zh + '）· 第 ' +
        (qi + 1) + ' / ' + total + ' 句';
    }

    function showTurn() {
      if (dead) return;
      if (qi >= queue.length) return finish();
      var c = cur();
      var t = c.scene.turns[c.ti];

      paintTop();
      elSay.textContent = '';
      elFoot.textContent = '';

      /* 选项打乱（正确项按文字认，不按下标） */
      var opts = t.opts.map(function (o, i) {
        return { text: o, ok: i === t.ans };
      });
      shuffle(opts);

      elOpts.innerHTML = '';
      opts.forEach(function (o) {
        var b = document.createElement('div');
        b.textContent = o.text;
        b.style.cssText = 'display:flex;align-items:center;justify-content:center;text-align:center;' +
          'border-radius:1.6vmin;font-size:2.8vmin;font-weight:800;padding:1.6vmin 1vmin;' +
          'background:#1a2230;border:2px solid #222c38;color:#eef3f9;cursor:pointer;user-select:none';
        b.onclick = function () { pick(b, o, t); };
        elOpts.appendChild(b);
      });

      /* 自动放一遍听到的那句（点进来有手势，一般都放得出） */
      play(c.scene.id + '-' + (c.ti + 1) + '-a.mp3');
    }

    function pick(el, o, t) {
      if (locked || dead) return;
      if (o.ok) {
        locked = true;
        right++;
        try { ctx.onResult(t.say, true, 2); } catch (e) {}
        el.style.borderColor = '#3ddc97';
        el.style.background = 'rgba(61,220,151,.18)';
        el.style.color = '#a9ffd6';
        /* 选出正确回应后，把听到的那句和它的意思亮出来 */
        elSay.textContent = '✓ ' + t.say + '　' + (t.sayZh || '');
        /* 放对方的回答 */
        var c = cur();
        play(c.scene.id + '-' + (c.ti + 1) + '-b.mp3');
        elFoot.textContent = '答对 ' + right + ' / ' + (qi + 1);
        setTimeout(function () {
          if (dead) return;
          locked = false;
          qi++;
          showTurn();
        }, 1500);
      } else {
        /* 答错不记 onResult：这句可以重选，记了会把 total 放大 */
        el.style.borderColor = '#ff5c6c';
        el.style.background = 'rgba(255,92,108,.16)';
        el.style.color = '#ffb3bd';
        el.style.pointerEvents = 'none';
        elFoot.textContent = '不太对，再听一遍，换一个';
      }
    }

    elPlay.onclick = function () {
      var c = cur();
      if (!c) return;
      play(c.scene.id + '-' + (c.ti + 1) + '-a.mp3');
    };

    function finish() {
      if (dead) return;
      dead = true;
      ctx.finish('听说对话：' + total + ' 句，答对 ' + right + ' 句');
    }

    /* ── 取材 ── */
    function loadJson() {
      return fetch('dict/dialogue.json').then(function (r) {
        if (!r.ok) throw new Error('404');
        return r.json();
      }).catch(function () {
        BASE = '../';
        return fetch('../dict/dialogue.json').then(function (r) { return r.json(); });
      });
    }

    loadJson()
      .then(function (j) {
        if (dead) return;
        var N = (typeof ctx.roundSize === 'number' && ctx.roundSize > 0) ? ctx.roundSize : 12;
        var scenes = shuffle((j.scenes || []).slice());
        var q = [];
        for (var i = 0; i < scenes.length && q.length < N; i++) {
          var sc = scenes[i];
          for (var k = 0; k < sc.turns.length; k++) q.push({ scene: sc, ti: k });
        }
        queue = q;
        total = q.length;
        if (!total) {
          elTop.textContent = '没有对话素材';
          return;
        }
        showTurn();
      })
      .catch(function (e) {
        elTop.textContent = '对话素材加载失败';
      });

    return {
      destroy: function () {
        dead = true;
        try { if (player) { player.pause(); } } catch (e) {}
        try { LG.speech.cancel(); } catch (e) {}
      }
    };
  }
});
