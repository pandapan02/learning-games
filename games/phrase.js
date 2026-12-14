/* ══════════ 短语工坊：看中文，拼词块 ══════════

   和单词冒险的区别在题型：
   单词是「想出一个词怎么写」，短语是「想出一句话由哪几个词、按什么顺序组成」。
   后者练的是语序和搭配，不是拼写。

   设计上守两条规矩（和背诵/拼写保持一致）：
   ① 出题时不朗读 —— 念出来就是答案
   ② 答完才朗读，答错放慢一点，让他听见正确读法

   数据用 dict/phrases.json（短语是独立词表，不和主词库混在一起）。
*/
LG.register({
  id: 'phrase',
  kind: 'word',
  name: '短语工坊',
  icon: '🧩',
  goal: '看到中文能说出对应的英文短语，并且词序不错',
  desc: '看中文，把打乱的词块按顺序拼成英文短语',
  subjects: ['en'],

  mount: function (root, ctx) {
    var PHRASES = null;          // 载入的短语表
    var pool = [];               // 待出题的队列
    var cur = null;              // 当前短语
    var picked = [];             // 已经点进答案的词块
    var blocks = [];             // 屏上的词块（含干扰项）
    var done = false, score = 0, n = 0;
    var PER_ROUND = 8;           // 一局多少条

    root.innerHTML =
      /* 计数标签放在盒子外面：.lgBox 是 overflow:hidden，
         放在里面一旦有负边距就会被裁掉（第一版就裁掉了，测出来 tag 在盒子外 19px）。 */
      '<div id="pTag" class="lgTag"></div>' +
      /* .lgBox 的公共样式是 flex + justify-content:center + overflow:hidden。
         内容比盒子高时，居中会把上下两头都挤出去，再被 hidden 裁掉——
         短语这版内容比单词游戏多一行，就踩到了。这里改成从顶部排并允许滚动。 */
      '<div class="lgBox" style="padding:2vmin;justify-content:flex-start;overflow-y:auto">' +
        '<div id="pMean" class="lgMean on" style="margin-top:0;font-size:4.6vmin"></div>' +
        /* 已选区要跟下面的词块区明显分开：
           两边都放英文单词，只靠边框区分不够，加一行小标签 + 更大的字。 */
        '<div style="font-size:2.4vmin;color:#5c6675;margin-top:1.8vmin;text-align:center">你拼的</div>' +
        '<div id="pBuilt" style="min-height:8vmin;display:flex;gap:1.2vmin;justify-content:center;' +
          'align-items:center;flex-wrap:wrap;margin:.6vmin 0 1.4vmin;padding:1.2vmin;' +
          'border-radius:1.4vmin;background:rgba(91,184,255,.06);border:2px dashed rgba(91,184,255,.35)"></div>' +
        '<div id="pPh" class="lgPh" style="min-height:5vmin;display:flex;align-items:center;justify-content:center">' +
        '</div>' +
      '</div>' +
      '<div style="font-size:2.4vmin;color:#5c6675;text-align:center;margin:1vmin 0 .6vmin">可选的词块</div>' +
      '<div id="pPool" class="lgPool" style="min-height:14vmin"></div>' +
      '<div class="lgActs c2" style="height:12vmin">' +
        '<div class="lgAct show" id="pDel">删一个</div>' +
        '<div class="lgAct show" id="pSkip">跳过</div>' +
      '</div>';

    var el = {
      tag: root.querySelector('#pTag'),
      mean: root.querySelector('#pMean'),
      built: root.querySelector('#pBuilt'),
      ph: root.querySelector('#pPh'),
      poolBox: root.querySelector('#pPool')
    };

    /* ── 载入短语表 ── */
    function loadPhrases(cb) {
      if (PHRASES) { cb(PHRASES); return; }
      fetch('dict/phrases.json', { cache: 'force-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          var list = (j && (j.words || j.list)) || [];
          PHRASES = list.filter(function (w) {
            return w && w.name && /\s/.test(w.name);   // 只要多词的
          });
          cb(PHRASES);
        })
        .catch(function () { PHRASES = []; cb([]); });
    }

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function meaningOf(w) { return (w.trans && w.trans[0]) || ''; }

    /* ── 出下一题 ── */
    function next() {
      if (done) return;
      if (!pool.length) {
        pool = shuffle((PHRASES || []).slice());
      }
      if (!pool.length) {
        el.mean.textContent = '短语表没加载出来';
        return;
      }
      cur = pool.pop();
      picked = [];

      var words = cur.name.split(/\s+/);
      blocks = words.slice();
      /* 加一个干扰词块：从别的短语里借一个词，别让它和正确答案重复 */
      var guard = 0;
      while (blocks.length <= words.length && guard++ < 40) {
        var other = (PHRASES[Math.random() * PHRASES.length | 0] || {});
        var ow = String(other.name || '').split(/\s+/);
        var cand = ow[Math.random() * ow.length | 0];
        if (cand && blocks.indexOf(cand) < 0) blocks.push(cand);
      }
      shuffle(blocks);

      el.tag.textContent = '第 ' + (n + 1) + ' / ' + PER_ROUND + ' 条';
      el.mean.textContent = meaningOf(cur);
      el.ph.innerHTML = '';
      paintPool();
      paintBuilt();
      document.getElementById('bar').textContent = '得分 ' + score + '　已答 ' + n + ' / ' + PER_ROUND;
    }

    function paintBuilt() {
      el.built.innerHTML = '';
      if (!picked.length) {
        var hint = document.createElement('div');
        hint.textContent = '点下面的词块，按顺序拼';
        hint.style.cssText = 'font-size:2.8vmin;color:#5c6675';
        el.built.appendChild(hint);
        return;
      }
      picked.forEach(function (w, i) {
        var d = document.createElement('div');
        d.textContent = w;
        d.style.cssText = 'padding:1.2vmin 2vmin;border-radius:1.2vmin;background:#1b3350;' +
          'border:2.5px solid #5bb8ff;font-size:4.8vmin;font-weight:900;color:#eaf4ff';
        var idx = i;
        d.onclick = function () {            // 点已选的词块可以撤回
          picked.splice(idx, 1);
          paintBuilt();
          paintPool();
        };
        el.built.appendChild(d);
      });
    }

    function paintPool() {
      el.poolBox.innerHTML = '';
      blocks.forEach(function (w) {
        var used = picked.indexOf(w) >= 0;
        var d = document.createElement('div');
        d.className = 'lgBlk' + (used ? ' used' : '');
        d.textContent = w;
        d.onclick = function () {
          if (used || done) return;
          picked.push(w);
          paintBuilt();
          paintPool();
          if (picked.length === cur.name.split(/\s+/).length) check();
        };
        el.poolBox.appendChild(d);
      });
    }

    /* ── 判题 ── */
    function check() {
      var ok = picked.join(' ') === cur.name;
      n++;
      if (ok) {
        score += 10;
        ctx.onResult(cur.name, true, 2);
        el.mean.textContent = '✓ ' + cur.name + '　' + meaningOf(cur);
      } else {
        ctx.onResult(cur.name, false, 0);
        el.mean.textContent = '✗ 正确答案：' + cur.name + '　' + meaningOf(cur);
      }
      /* 答完词已经在屏上了，这时候读才是对的；答错放慢 */
      el.ph.innerHTML = LG.spkHTML(cur.name, 4.6);
      LG.speech.speak(cur.name, ok ? null : { rate: 0.72 });

      if (n >= PER_ROUND) {
        done = true;
        setTimeout(function () {
          ctx.finish('短语工坊：' + n + ' 条，得分 ' + score);
          root.innerHTML = '<div class="lgBox"><div class="lgWord" style="font-size:6vmin">这一局结束</div>' +
            '<div class="lgPh">共 ' + n + ' 条　得分 ' + score + '</div></div>';
        }, ok ? 900 : 1800);
        return;
      }
      setTimeout(next, ok ? 900 : 1800);
    }

    root.querySelector('#pDel').onclick = function () {
      if (!picked.length || done) return;
      picked.pop();
      paintBuilt();
      paintPool();
    };
    root.querySelector('#pSkip').onclick = function () {
      if (done) return;
      ctx.onResult(cur.name, false, 0);
      picked = [];
      n++;
      if (n >= PER_ROUND) {
        done = true;
        ctx.finish('短语工坊：' + n + ' 条，得分 ' + score);
        return;
      }
      next();
    };

    el.mean.textContent = '正在载入短语…';
    loadPhrases(function (list) {
      if (!list.length) {
        el.mean.textContent = '短语表没加载出来，检查 dict/phrases.json';
        return;
      }
      pool = shuffle(list.slice());
      next();
    });

    return {
      destroy: function () {
        done = true;
        LG.speech.cancel();
      }
    };
  }
});
