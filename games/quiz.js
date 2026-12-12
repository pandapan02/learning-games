/* ══════════ 玩法 2：四选一 + 两段式提示 + 关卡递进 ══════════
   eGBL 三件：
     目标锚点   goal 字段（壳负责显示）
     答错先提示 第一次错 → 去掉两个错项再试一次；第二次错才记错
     关卡递进   热身 3 题 → 进阶 5 题 → 挑战 7 题，正确率 ≥70% 才升关
*/
LG.register({
  id: 'quiz',
  kind: 'word',   // 四选一，答错给提示，没有失败
  name: '选择', icon: '✅',
  goal: '看到英文，能立刻说出中文意思（反应时间 3 秒内）',
  subjects: ['en','zh','math'],
  desc: '三关：热身 3 题 → 进阶 5 题 → 挑战 7 题。答错先给提示，可以再试一次',
  mount: function (root, ctx) {
    var STAGES = [
      { name: '热身', n: 3, hint: true },
      { name: '进阶', n: 5, hint: true },
      { name: '挑战', n: 7, hint: false }
    ];
    var stage = 0, inStage = 0, right = 0, answered = false, hinted = false;
    var score = 0, combo = 0, cur = null, opts = [], acts = null;

    root.innerHTML =
      '<div class="lgBox"><div id="qTag" class="lgTag"></div>' +
      '<div id="qWord" class="lgWord"></div>' +
      '<div style="display:flex;align-items:center;justify-content:center;min-height:6vmin">' +
      '<div id="qPh" class="lgPh"></div><span id="qSpk"></span></div>' +
      '<div id="qTip" class="lgTip" style="font-size:2.8vmin;min-height:4vmin"></div></div>' +
      '<div id="qActs" class="lgActs c4"></div>';

    function stageLabel() {
      var st = STAGES[stage];
      return st.name + '　第 ' + (inStage + 1) + '/' + st.n + ' 题　得分 ' + score +
        (combo >= 2 ? '　连击 ' + combo : '');
    }

    function next() {
      if (inStage >= STAGES[stage].n) return endStage();
      answered = false; hinted = false;
      var d = ctx.dict;
      if (!d.length) { root.querySelector('#qWord').textContent = '没有词库'; return; }
      cur = d[Math.floor(Math.random() * d.length)];
      var rightT = (cur.trans && cur.trans[0]) || cur.name;
      var pool = d.filter(function (x) { return ((x.trans && x.trans[0]) || x.name) !== rightT; });
      opts = [cur];
      while (opts.length < 4 && pool.length) {
        opts.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      opts.sort(function () { return Math.random() - 0.5; });

      root.querySelector('#qTag').textContent = stageLabel();
      root.querySelector('#qWord').textContent = cur.name;
      root.querySelector('#qPh').textContent = cur.usphone ? '/' + cur.usphone + '/' : '';
      /* 词已完整显示，读出来不泄答案 —— 顺带建立形音联系 */
      root.querySelector('#qSpk').innerHTML = LG.spkHTML(cur.name, 4.6);
      LG.speech.speak(cur.name);
      root.querySelector('#qTip').textContent = '';
      paint();
    }

    function paint() {
      acts = root.querySelector('#qActs');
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

      if (ok) {
        answered = true;
        el.classList.add('ok2');
        Array.from(acts.children).forEach(function (x) { if (x !== el) x.classList.add('dim'); });
        combo++; right++; inStage++;
        score += (hinted ? 5 : 10) + Math.min(combo - 1, 5) * 2;
        ctx.onResult(cur.name, true, hinted ? 1 : 2);
        root.querySelector('#qTag').textContent = stageLabel();
        setTimeout(next, 500);
        return;
      }

      /* 答错：第一段先给提示，不结束这道题 */
      if (!hinted && STAGES[stage].hint) {
        hinted = true;
        el.classList.add('bad2');
        el.style.pointerEvents = 'none';
        /* 提示：去掉一个错项 + 给首字母 */
        var remain = Array.from(acts.children).filter(function (x) {
          return x !== el && !x.classList.contains('bad2');
        });
        var wrongOnes = remain.filter(function (x) { return x.textContent !== rightT; });
        if (wrongOnes.length > 1) {
          var kill = wrongOnes[Math.floor(Math.random() * wrongOnes.length)];
          kill.classList.add('dim');
          kill.style.pointerEvents = 'none';
        }
        root.querySelector('#qTip').textContent = '提示：答案以「' + rightT.charAt(0) + '」开头';
        return;
      }

      /* 第二段：真错了 */
      answered = true;
      el.classList.add('bad2');
      Array.from(acts.children).forEach(function (x) {
        if (x.textContent === rightT) x.classList.add('ok2');
        else if (x !== el) x.classList.add('dim');
      });
      combo = 0; inStage++;
      ctx.onResult(cur.name, false, 0);
      root.querySelector('#qTip').textContent = '正确答案：' + rightT;
      root.querySelector('#qTag').textContent = stageLabel();
      setTimeout(next, 1200);
    }

    function endStage() {
      var rate = right / Math.max(1, STAGES[stage].n);
      var pass = rate >= 0.7;
      var st = STAGES[stage];
      root.querySelector('#qWord').textContent = pass ? '过关' : '再来一次';
      root.querySelector('#qPh').textContent = st.name + '　正确 ' + right + '/' + st.n +
        '（' + Math.round(rate * 100) + '%）';
      root.querySelector('#qTip').textContent = pass ? '' : '正确率要到 70% 才算过';
      acts.className = 'lgActs c1';
      acts.innerHTML = '<div class="lgAct show">' +
        (pass && stage < STAGES.length - 1 ? '进入下一关' : (pass ? '全部通关' : '重打这一关')) + '</div>';
      acts.firstChild.onclick = function () {
        if (pass && stage < STAGES.length - 1) { stage++; }
        inStage = 0; right = 0;
        if (pass && stage === STAGES.length - 1) { stage = 0; }
        next();
      };
      ctx.stage ? ctx.stage(st.name + '　' + (pass ? '通过' : '未通过') + '　正确率 ' + Math.round(rate * 100) + '%') : 0;
      ctx.finish(st.name + '：正确率 ' + Math.round(rate * 100) + '%');
    }

    /* 开局先选难度 */
    function showLevelPick() {
      var box = document.createElement('div');
      box.id = 'qzPick';
      box.style.cssText = 'position:absolute;inset:0;z-index:9;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:2.2vmin;padding:6vmin;' +
        'background:rgba(8,11,17,.96)';
      box.innerHTML = '<div style="font-size:5vmin;font-weight:900">选难度</div>' +
        STAGES.map(function (st, i) {
          return '<div class="qzLv" data-i="' + i + '" style="width:min(78vmin,320px);' +
            'padding:2.2vmin;border-radius:2vmin;background:#161d27;border:2px solid #222c38;text-align:center">' +
            '<div style="font-size:4vmin;font-weight:900;color:' +
            (i === 0 ? '#3ddc97' : i === 1 ? '#ffc857' : '#ff8fa0') + '">' + st.name + '</div>' +
            '<div style="font-size:2.5vmin;color:#8794a7;margin-top:.5vmin">' +
            st.n + ' 题 · ' + (st.hint ? '答错先给提示' : '不给提示') + '</div>' +
            '</div>';
        }).join('');
      root.appendChild(box);
      box.addEventListener('click', function (e) {
        var c = e.target.closest ? e.target.closest('.qzLv') : null;
        if (!c) return;
        stage = parseInt(c.dataset.i, 10) || 0;
        inStage = 0; right = 0;
        LG.rankLevel = STAGES[stage].name;   /* 挑战/进阶上榜 */
        box.remove();
        next();
      });
    }

    showLevelPick();
    return { destroy: function () {} };
  }
});
