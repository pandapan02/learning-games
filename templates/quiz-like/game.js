/* ══════════════════════════════════════════════════════════
   完整示例 · 四选一 + 答错先提示 + 三关递进

   这个模板比 blank 完整，可以直接改成能用的玩法。
   它演示了四件事，每一件都标了「为什么要这么做」：

     1  出题         从词库里抽一个词，再抽三个错的当干扰项
     2  两段式判定   第一次错先给提示，不直接算错 —— 保护学生的挫败感
     3  阶段递进     热身 → 进阶 → 挑战，每题数量不同
     4  上报与结算   什么时候调 onResult，什么时候调 finish

   怎么用
   ─────
     cp -r templates/quiz-like/game.js games/myquiz.js
     # 在 index.html 加 <script src="./games/myquiz.js"></script>
     # 改 ID / NAME / GOAL / STAGES，其余照抄就能跑
   ══════════════════════════════════════════════════════════ */

LG.register({

  /* ══════ 元数据：只有这四行要改 ══════ */
  id: 'myquiz',
  name: '我的选择',
  icon: '🎯',
  goal: '看到英文能立刻说出中文意思（3 秒内）',
  desc: '三关：热身 3 题 → 进阶 5 题 → 挑战 7 题。答错先给提示，可以再试一次',
  subjects: ['en', 'zh', 'math'],

  mount: function (root, ctx) {

    /* ══════ 关卡表 ──────────────────────────────────────
       n     这一关几题
       hint  答错第一次要不要给提示（不给 = 一次就判错）

       想改成两关就把中间的删掉，想改成五关就往里加。
       代码不关心有几关，只按这个数组走。
       ══════════════════════════════════════════════════ */
    var STAGES = [
      { name: '热身', n: 3, hint: true },
      { name: '进阶', n: 5, hint: true },
      { name: '挑战', n: 7, hint: false }
    ];

    /* 一局游戏的全部状态都放这几个变量里，别放全局 */
    var stage = 0;       /* 当前第几关 */
    var inStage = 0;     /* 这一关答到第几题 */
    var right = 0;       /* 这一关答对几题 */
    var answered = false;/* 当前这道题是不是已经判完了（防连点） */
    var hinted = false;  /* 这道题是否已经给过提示 */
    var score = 0;       /* 总分 */
    var combo = 0;       /* 连对几个 */
    var cur = null;      /* 当前这道题的词条 */
    var opts = [];       /* 当前这道题的四个选项 */
    var acts = null;     /* 选项容器，反复用，不用每次重建 */

    /* ══════ 1. 画界面（只画一次，之后只改文字）══════════
       反复重建 innerHTML 会丢事件、会闪。正确做法是画一次骨架，
       之后用 textContent 改内容。
       ══════════════════════════════════════════════════ */
    root.innerHTML =
      '<div class="lgBox">' +
        '<div id="qTag" class="lgTag"></div>' +          /* 顶部：第几关第几题 */
        '<div id="qWord" class="lgWord"></div>' +        /* 单词 */
        '<div id="qPh" class="lgPh"></div>' +            /* 音标 */
        '<div id="qTip" class="lgTip" style="font-size:2.8vmin;min-height:4vmin"></div>' +
      '</div>' +
      '<div id="qActs" class="lgActs c4"></div>';        /* c4 = 四列 */

    /* 顶部那行状态文字 */
    function stageLabel() {
      var st = STAGES[stage];
      return st.name + '　第 ' + (inStage + 1) + '/' + st.n + ' 题　得分 ' + score +
        (combo >= 2 ? '　连击 ' + combo : '');
    }

    /* ══════ 2. 出下一题 ════════════════════════════════ */
    function next() {
      /* 这一关答完了 → 结算 */
      if (inStage >= STAGES[stage].n) return endStage();

      answered = false;
      hinted = false;

      var d = ctx.dict;
      if (!d || !d.length) {
        root.querySelector('#qWord').textContent = '没有词库';
        return;
      }

      /* 正确答案 */
      cur = d[Math.floor(Math.random() * d.length)];
      var rightT = (cur.trans && cur.trans[0]) || cur.name;

      /* 干扰项：从词库里去掉跟正确答案重复的，随机抽三个
         ★ 这里必须按「释义」去重，不是按「单词」去重。
           两个词意思一样（都是「好」）的话，会出现两个正确选项。 */
      var pool = d.filter(function (x) {
        return ((x.trans && x.trans[0]) || x.name) !== rightT;
      });
      opts = [cur];
      while (opts.length < 4 && pool.length) {
        opts.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      /* 洗牌，不然正确答案永远在第一个 */
      opts.sort(function () { return Math.random() - 0.5; });

      root.querySelector('#qTag').textContent = stageLabel();
      root.querySelector('#qWord').textContent = cur.name;
      root.querySelector('#qPh').textContent = cur.usphone ? '/' + cur.usphone + '/' : '';
      root.querySelector('#qTip').textContent = '';
      paint();
    }

    /* 把四个选项画出来 */
    function paint() {
      acts = root.querySelector('#qActs');
      acts.className = 'lgActs c4';
      acts.innerHTML = opts.map(function (o) {
        return '<div class="lgAct opt">' + ((o.trans && o.trans[0]) || o.name) + '</div>';
      }).join('');

      /* 每个选项绑点击。用 forEach 而不是 inline onclick，
         因为 inline 拿不到闭包里的 i */
      Array.prototype.forEach.call(acts.children, function (el, i) {
        el.onclick = function () { pick(el, opts[i]); };
      });
    }

    /* ══════ 3. 判定（这是整个玩法最该想清楚的地方）══════
       两段式：
         第一次点错 → 只给提示，不判错，还能再选
         第二次点错 → 真判错，把正确答案标出来

       为什么这么做：四年级学生第一次错多半是没看清，不是不会。
       直接判错会让他立刻放弃。给一次提示，既是教学也是缓冲。
       ══════════════════════════════════════════════════ */
    function pick(el, o) {
      if (answered) return;   /* 已经判完了，防连点 */

      var rightT = (cur.trans && cur.trans[0]) || cur.name;
      var ok = ((o.trans && o.trans[0]) || o.name) === rightT;

      /* ── 答对 ── */
      if (ok) {
        answered = true;
        el.classList.add('ok2');
        Array.prototype.forEach.call(acts.children, function (x) {
          if (x !== el) x.classList.add('dim');
        });
        combo++;
        right++;
        inStage++;
        score += (hinted ? 5 : 10) + Math.min(combo - 1, 5) * 2;

        /* ★ 上报。给了提示的按「模糊」记（等级 1），没给提示的按「认识」记（等级 2）。
           SRS 会据此排下一次复习时间：等级低的明天就复习，等级高的隔更久。 */
        ctx.onResult(cur.name, true, hinted ? 1 : 2);

        root.querySelector('#qTag').textContent = stageLabel();
        setTimeout(next, 500);   /* 停半秒再走，让人看到自己答对了 */
        return;
      }

      /* ── 答错：第一段，给提示 ── */
      if (!hinted && STAGES[stage].hint) {
        hinted = true;
        el.classList.add('bad2');
        el.style.pointerEvents = 'none';   /* 这个选项不能再点了 */

        /* 提示的做法：再掐掉一个错项 + 告诉首字 */
        var remain = Array.prototype.filter.call(acts.children, function (x) {
          return x !== el && !x.classList.contains('bad2');
        });
        var wrongOnes = remain.filter(function (x) { return x.textContent !== rightT; });
        if (wrongOnes.length > 1) {
          var kill = wrongOnes[Math.floor(Math.random() * wrongOnes.length)];
          kill.classList.add('dim');
          kill.style.pointerEvents = 'none';
        }
        root.querySelector('#qTip').textContent = '提示：答案以「' + rightT.charAt(0) + '」开头';
        return;   /* ★ 注意这里没调 onResult，也没判错 */
      }

      /* ── 答错：第二段，真错了 ── */
      answered = true;
      el.classList.add('bad2');
      Array.prototype.forEach.call(acts.children, function (x) {
        if (x.textContent === rightT) x.classList.add('ok2');  /* 把对的标出来 */
        else if (x !== el) x.classList.add('dim');
      });
      combo = 0;
      inStage++;

      /* ★ 这里才真的上报「不认识」。等级给 0，明天就会再考一次 */
      ctx.onResult(cur.name, false, 0);

      root.querySelector('#qTip').textContent = '正确答案：' + rightT;
      root.querySelector('#qTag').textContent = stageLabel();
      setTimeout(next, 1200);   /* 错的时候停久一点，让人看清答案 */
    }

    /* ══════ 4. 这一关结束 ═══════════════════════════════ */
    function endStage() {
      var st = STAGES[stage];
      var rate = right / Math.max(1, st.n);
      var pass = rate >= 0.7;   /* 正确率 70% 才升关，这个数可以调 */

      root.querySelector('#qWord').textContent = pass ? '过关' : '再来一次';
      root.querySelector('#qPh').textContent =
        st.name + '　正确 ' + right + '/' + st.n + '（' + Math.round(rate * 100) + '%）';
      root.querySelector('#qTip').textContent = pass ? '' : '正确率要到 70% 才算过';

      acts.className = 'lgActs c1';
      acts.innerHTML = '<div class="lgAct show">' +
        (pass && stage < STAGES.length - 1 ? '进入下一关' :
         (pass ? '全部通关' : '重打这一关')) + '</div>';

      acts.firstChild.onclick = function () {
        if (pass && stage < STAGES.length - 1) stage++;
        inStage = 0;
        right = 0;
        if (pass && stage === STAGES.length - 1) stage = 0;   /* 通关后回到第一关 */
        next();
      };

      /* ★ finish 会给学生看一句总结，也是壳认「这一局结束」的信号。
         不调的话，这一局在统计里算没完成。 */
      ctx.finish(st.name + '：正确率 ' + Math.round(rate * 100) + '%');
    }

    /* ══════ 5. 开局 ──────────────────────────────────── */
    next();

    return { destroy: function () {} };
  }
});
