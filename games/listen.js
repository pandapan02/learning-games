/* ══════════ 玩法 5：听音选词 ══════════

   「听」这一环的核心：不看拼写，只听发音，从四个词里选出听到的那个。

   两个改动（2026-12-13）：
   ① 一局有上限。原来每次都从全词库随机抽、永远出不完，
      孩子不知道还有多少，做着做着就烦了。现在开局从词库里取 N 个
      打成队列，取完就结算。
   ② 同一个词不会重复出现。原来的随机抽是不排除的，
      「apple」可能连着来三次。现在队列里一个词只出一次。 */
LG.register({
  id: 'listen', name: '听音', icon: '🔊',
  goal: '听到发音能选出这个词，不靠看拼写',
  desc: '点喇叭听发音，从四个词里选出听到的那个。一局练几个词由「词库」里设',
  mount: function (root, ctx) {
    var cur = null, score = 0, n = 0, right = 0;
    var queue = [];          /* 本局要练的词，取一个少一个 */
    var total = 0;           /* 开局的总题数，用来显示「第几／共几」 */

    root.innerHTML =
      '<div class="lgActs c1" style="height:16vmin">' +
        '<div class="lgAct show" id="lPlay">🔊 点这里听发音</div></div>' +
      '<div id="lHint" class="lgTag" style="margin:2vmin 0 1.6vmin"></div>' +
      '<div id="lActs" class="lgActs c4"></div>';

    /* 原来这里自己写了一份 speechSynthesis，只处理了「能念」的情况，
       设备没装英文语音包时会用中文腔去念英文，而且不报错——玩家只会觉得游戏坏了。
       现在统一走壳里的 LG.speech，兜底提示（含怎么装语音包）由壳负责。 */
    function speak(text) {
      var said = LG.speech.speak(text, { rate: 0.9 });
      if (!said) {
        var h = root.querySelector('#lHint');
        if (h) h.textContent = LG.speech.hint() || '读不出来';
      }
    }

    /* 从词库里取本局的词：打乱、去重、按 roundSize 截断 */
    function buildQueue() {
      /* 只出单个词：短语没有预生成 mp3，会退回系统语音，
         一半 mp3 一半合成音，学生听着就是「对不上」。 */
      var all = (ctx.dict || []).filter(function (w) {
        return w && w.name && /^[A-Za-z]{2,}$/.test(w.name);
      });
      if (!all.length) return [];
      var cp = all.slice();
      for (var i = cp.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = cp[i]; cp[i] = cp[j]; cp[j] = t;
      }
      var N = ctx.roundSize;
      if (typeof N === 'number' && N > 0) cp = cp.slice(0, Math.min(N, cp.length));
      return cp;
    }

    function paintTag() {
      var h = root.querySelector('#lHint');
      if (h) h.textContent = '第 ' + (n + 1) + ' / ' + total + ' 题　得分 ' + score;
    }

    function finish() {
      var rate = n ? Math.round(right / n * 100) : 0;
      root.querySelector('#lHint').textContent = '这一局结束';
      root.querySelector('#lActs').innerHTML = '';
      root.querySelector('#lPlay').style.display = 'none';
      root.querySelector('#lHint').textContent =
        '答对 ' + right + ' / ' + n + '　正确率 ' + rate + '%';
      ctx.finish('听音：' + n + ' 题，正确率 ' + rate + '%');
    }

    function next() {
      if (!queue.length) return finish();
      cur = queue.pop();

      /* 干扰项从全词库里挑，不在本局词表里也不要紧 —— 干扰词越多越不容易蒙 */
      /* 干扰项也只要单个词 —— 混进一个带空格的长短语，答案就暴露了 */
      var d = (ctx.dict || []);
      var pool = d.filter(function (x) {
        return x.name !== cur.name && /^[A-Za-z]{2,}$/.test(x.name || '');
      });
      var opts = [cur];
      while (opts.length < 4 && pool.length) {
        opts.push(pool.splice(Math.random() * pool.length | 0, 1)[0]);
      }
      opts.sort(function () { return Math.random() - 0.5; });

      paintTag();
      var acts = root.querySelector('#lActs');
      acts.innerHTML = opts.map(function (o) {
        return '<div class="lgAct opt">' + o.name + '</div>';
      }).join('');
      Array.from(acts.children).forEach(function (el) {
        el.onclick = function () {
          if (el.dataset.lock) return;
          Array.from(acts.children).forEach(function (x) { x.dataset.lock = '1'; });
          var ok = el.textContent === cur.name;
          el.classList.add(ok ? 'ok2' : 'bad2');
          if (!ok) {
            Array.from(acts.children).forEach(function (x) {
              if (x.textContent === cur.name) x.classList.add('ok2');
            });
          }
          n++;
          if (ok) { score += 10; right++; }
          ctx.onResult(cur.name, ok);
          speak(cur.name);
          setTimeout(next, ok ? 700 : 1300);
        };
      });
      speak(cur.name);
    }

    root.querySelector('#lPlay').onclick = function () { if (cur) speak(cur.name); };

    queue = buildQueue();
    total = queue.length;
    if (!total) {
      root.querySelector('#lHint').textContent = '这个词库没有可听的词';
      return { destroy: function () {} };
    }
    next();

    return { destroy: function () { LG.speech.cancel(); } };
  }
});
