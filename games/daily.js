/* ══════════ 玩法 12：今日五词（每日一局）══════════
   来自 B 站 Toy 原型「今日5词」的最简化版。

   和「选择」的区别就一条：
     **题目由日期决定，同一天全世界同一套。**
     选择是每次随机抽，人人不一样；
     这里是「今天就是这五个词」，学生之间能对答案、比分数。

   题目怎么算出来的：
     日期 → 整数（20261203）→ 打散 → 只用它当随机种子抽 5 个词
     种子一样 → 抽出来的词和选项顺序都一样
     所以不联网、不存题，换一天自动换题

   注意：种子用的是**本机日期**。全国都是 UTC+8，没有跨时区问题；
   真要做多时区，得把日期换成 UTC 日期。
*/
LG.register({
  id: 'daily',
  kind: 'word',   // 5 题答完就结算，没有失败
  name: '今日五词', icon: '📅',
  goal: '每天五个词，答完就知道今天记住没有',
  subjects: ['en'],
  desc: '每天 5 个词，按日期定题：同一天所有人拿到的是同一套题',
  mount: function (root, ctx) {
    var N = 5;
    var words = [];      /* 今天这 5 个词 */
    var idx = 0;         /* 当前第几题 */
    var right = 0;       /* 答对几题 */
    var streak = 0, bestStreak = 0;  /* 连对：连续答对几个、这一轮最多连对几个 */
    var wrongList = [];              /* 这轮答错的词，用来「再记一遍」 */
    var answered = false;
    var cur = null, opts = [], acts = null;
    var dateKey = 0;
    var redoMode = false;            /* 是不是在练错题 */

    /* ── 确定性随机：同一个种子永远给同一串数 ── */
    function mix(n) {
      n = n >>> 0;
      n = Math.imul(n ^ (n >>> 16), 0x45d9f3b) >>> 0;
      n = Math.imul(n ^ (n >>> 16), 0x45d9f3b) >>> 0;
      return (n ^ (n >>> 16)) >>> 0;
    }
    function rngOf(seed) {
      var s = mix(seed);
      return function () {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }

    /* 本机日期 → 20261203 这样的整数。换一天就换一套题 */
    function todayKey() {
      var d = new Date();
      return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    }
    function dateLabel() {
      var d = new Date();
      return (d.getMonth() + 1) + '月' + d.getDate() + '日';
    }

    /* 今天这套词：把词库按日期打散，取前 5 个 */
    function pickWords(dict) {
      var rng = rngOf(dateKey * 7 + 13);
      var pool = dict.slice();
      var out = [];
      while (out.length < N && pool.length) {
        out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      }
      return out;
    }

    root.innerHTML =
      '<div class="lgBox"><div id="dTag" class="lgTag"></div>' +
      '<div id="dWord" class="lgWord"></div><div id="dPh" class="lgPh"></div>' +
      '<div id="dTip" class="lgTip" style="font-size:2.8vmin;min-height:4vmin"></div></div>' +
      '<div id="dActs" class="lgActs c4"></div>';

    function total() { return words.length; }

    function label() {
      var tail = streak >= 2 ? '　连对 ' + streak : '';
      return (redoMode ? '📝 错词重练' : '📅 ' + dateLabel()) + '　第 ' + (idx + 1) + '/' + total() +
        ' 题　答对 ' + right + tail;
    }

    function next() {
      if (idx >= words.length) return endRound();
      answered = false;
      cur = words[idx];
      var rightT = (cur.trans && cur.trans[0]) || cur.name;

      /* 选项顺序也按日期+题号定，大家看到的排列一样。
         错题重练加 9000 偏移：换一套排列，但仍然确定。 */
      var r2 = rngOf(dateKey * 131 + idx * 17 + 5 + (redoMode ? 9000 : 0));
      var pool = ctx.dict.filter(function (x) {
        return ((x.trans && x.trans[0]) || x.name) !== rightT;
      });
      opts = [cur];
      while (opts.length < 4 && pool.length) {
        opts.push(pool.splice(Math.floor(r2() * pool.length), 1)[0]);
      }
      /* 定序：不能用 sort(随机) —— 那样每次刷新顺序都不一样 */
      for (var i = opts.length - 1; i > 0; i--) {
        var j = Math.floor(r2() * (i + 1));
        var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
      }

      root.querySelector('#dTag').textContent = label();
      root.querySelector('#dWord').textContent = cur.name;
      root.querySelector('#dPh').textContent = cur.usphone ? '/' + cur.usphone + '/' : '';
      root.querySelector('#dTip').textContent = '';
      paint();
    }

    function paint() {
      acts = root.querySelector('#dActs');
      acts.className = 'lgActs c4';
      acts.innerHTML = opts.map(function (o) {
        return '<div class="lgAct opt">' + ((o.trans && o.trans[0]) || o.name) + '</div>';
      }).join('');
      Array.from(acts.children).forEach(function (el, i) {
        el.onclick = function () { pick(el, opts[i]); };
      });
    }

    function pick(el, o) {
      if (answered) return;
      var rightT = (cur.trans && cur.trans[0]) || cur.name;
      var ok = ((o.trans && o.trans[0]) || o.name) === rightT;
      answered = true;

      if (ok) {
        right++;
        streak++;
        if (streak > bestStreak) bestStreak = streak;
        el.classList.add('ok2');
        Array.from(acts.children).forEach(function (x) {
          if (x !== el) x.classList.add('dim');
        });
        ctx.onResult(cur.name, true, 2);
      } else {
        streak = 0;
        if (wrongList.indexOf(cur) < 0) wrongList.push(cur);
        el.classList.add('bad2');
        Array.from(acts.children).forEach(function (x) {
          if (x.textContent === rightT) x.classList.add('ok2');
          else if (x !== el) x.classList.add('dim');
        });
        ctx.onResult(cur.name, false, 0);
        root.querySelector('#dTip').textContent = '正确答案：' + rightT;
      }

      root.querySelector('#dTag').textContent = label();
      idx++;
      setTimeout(next, ok ? 550 : 1300);
    }

    /* 答错的那几个再练一轮：题目用错词，排列也按日期定 */
    function startRedo() {
      if (!wrongList.length) return;
      words = wrongList.slice();
      redoMode = true;
      idx = 0; right = 0; streak = 0; bestStreak = 0;
      wrongList = [];
      next();
    }

    /* 重做今天这套：回到日期定的那 5 个词 */
    function startAgain() {
      redoMode = false;
      words = pickWords(ctx.dict);
      idx = 0; right = 0; streak = 0; bestStreak = 0;
      wrongList = [];
      next();
    }

    function endRound() {
      var full = right === total();
      var medal = full ? '🏅 全对 · ' : '';
      root.querySelector('#dTag').textContent =
        (redoMode ? '📝 错词重练' : '📅 ' + dateLabel()) + '　已完成';
      root.querySelector('#dWord').textContent = right + '/' + total();
      root.querySelector('#dPh').textContent =
        medal + '最佳连对 x ' + bestStreak + (full ? '' : ' · 错的词进了错题本');
      root.querySelector('#dTip').textContent = '';

      acts = root.querySelector('#dActs');
      acts.className = 'lgActs c1';
      var html = '';
      if (wrongList.length) {
        html += '<div class="lgAct show" id="dRedo">再记一遍这 ' + wrongList.length + ' 个</div>';
      }
      html += '<div class="lgAct show" id="dAgain">重做今天这套</div>';
      acts.innerHTML = html;
      var redoBtn = acts.querySelector('#dRedo');
      if (redoBtn) redoBtn.onclick = startRedo;
      acts.querySelector('#dAgain').onclick = startAgain;

      if (ctx.stage) ctx.stage((redoMode ? '错词重练 ' : '今日五词 ') + right + '/' + total());
      /* 这一行是给学生截图发群的，尽量短 */
      ctx.finish((redoMode ? '📝 错词重练 ' : '📅 ' + dateLabel() + ' 今日五词 ') +
        right + '/' + total() + (full ? ' 🏅全对' : ''));
    }

    /* ── 开局 ── */
    dateKey = todayKey();
    if (!ctx.dict || !ctx.dict.length) {
      root.querySelector('#dWord').textContent = '没有词库';
      return { destroy: function () {} };
    }
    words = pickWords(ctx.dict);
    idx = 0; right = 0; streak = 0; bestStreak = 0;
    wrongList = []; redoMode = false;
    next();

    return { destroy: function () {} };
  }
});
