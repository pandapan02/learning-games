/* ══════════ 空白玩法模板 ══════════
   复制这个文件 → 改 id/name/goal → 写 mount() 里三块 TODO

   契约（改之前先读同目录的 README.md）：
     LG.register({ id, name, icon, goal, desc, mount(root, ctx) → { destroy } })

   ctx 提供：
     ctx.dict          词库 [{name, trans, usphone, unit, tags}]
     ctx.cfg           设置 { newPerDay }
     ctx.srs           排期引擎：queue(dict, n) / grade(word, 0|1|2) / stats()
     ctx.onResult(w, ok, grade?)   上报一次答题（壳负责写 SRS）
     ctx.finish(summary)           结束一局
     ctx.stage(label)              在顶栏播报关卡进度
     ctx.openDict()                打开词库面板

   两条必须遵守的：
     1 用 root.querySelector，不要用 document.getElementById
       同一个 id 在别的玩法里可能也有，撞了会改错元素
     2 用了 setInterval / addEventListener 就在 destroy 里撤掉
       否则切走后还在后台跑
*/
LG.register({
  /* ── TODO 1：改这四个字段 ──────────────────────────────
     id       全小写、唯一。复制多个玩法时最容易忘改这里
     name     菜单显示名，两三个字最好
     goal     学习目标，写法「能 + 动词 + 判断标准」
              反例「掌握单词」—— 没法判断算不算达成
              正例「看到英文能 3 秒内说出中文意思」
     desc     底栏那行，写清「怎么玩 + 输了会怎样」
     subjects 适用科目；不写就是全部
     ──────────────────────────────────────────────────── */
  id: 'yourgame',
  name: '🎮 你们的玩法',
  goal: '学完能 ____（写成能验收的句子）',
  desc: '一句话说清怎么玩',

  mount: function (root, ctx) {
    var i = 0, done = 0, right = 0;

    /* ── TODO 2：画界面 ──────────────────────────────────
       root 是壳给你的空 div，你的全部界面画在这里。
       反复重建 innerHTML 会丢事件、会闪，所以这里只画一次骨架，
       之后用 textContent 改内容。

       常用类名（在 games/ui.js 里，已适配手机竖屏和白板横屏）
         lgBox   题面容器
         lgWord  大字号单词
         lgPh    音标
         lgTip   小字提示
         lgActs  按钮行，加 c1 / c3 / c4 决定几列
         lgAct   一个按钮，可叠 show / ok / bad / opt
       ────────────────────────────────────────────────── */
    root.innerHTML =
      '<div class="lgBox">' +
        '<div class="lgWord" id="ygWord"></div>' +
        '<div class="lgPh" id="ygPh"></div>' +
        '<div class="lgTip" id="ygTip"></div>' +
      '</div>' +
      '<div class="lgActs c1" id="ygActs"></div>';

    /* 用完即取，比反复 document.getElementById 快也安全 */
    var elWord = root.querySelector('#ygWord');
    var elPh   = root.querySelector('#ygPh');
    var elTip  = root.querySelector('#ygTip');
    var elActs = root.querySelector('#ygActs');

    /* ── TODO 2 续：出下一题 ────────────────────────────── */
    function next() {
      /* 词库可能是空的（老师还没导词），先挡一下，别白屏 */
      if (!ctx.dict || !ctx.dict.length) {
        elWord.textContent = '没有词库';
        elTip.textContent = '先去右上角「词库」导入';
        return;
      }
      /* 这里是最简单的顺序轮询。
         想随机就 Math.random()，想跟着记忆曲线就 ctx.srs.queue(ctx.dict, 15) */
      if (i >= ctx.dict.length) return finish();

      var c = ctx.dict[i];
      elWord.textContent = c.name;
      elPh.textContent = c.usphone ? '/' + c.usphone + '/' : '';
      elTip.textContent = '点一下，看看你认不认识';

      elActs.className = 'lgActs c1';
      elActs.innerHTML = '<div class="lgAct show">' + (c.trans[0] || c.name) + '</div>';

      /* ── TODO 3：判定 ────────────────────────────────────
         这里应该是「学生答题 → 判断对错 → 上报 → 下一题」。

         ctx.onResult(词, 对不对, 等级)
           词     传 c.name
           对不对 true / false
           等级   0=不认识 1=模糊 2=认识（可省略，壳按对错推）

         ★ 必须调。不调的话这个词不进 SRS、不进错题本，
           老师在统计里什么也看不到。

         现在这段是「点一下就当你答对」—— 换成真的判定。
         ────────────────────────────────────────────────── */
      elActs.firstChild.onclick = function () {
        ctx.onResult(c.name, true, 2);
        right++;
        i++;
        done++;
        next();
      };
    }

    function finish() {
      ctx.finish('这一局做了 ' + done + ' 题，答对 ' + right + ' 题');
      elWord.textContent = '做完了';
      elPh.textContent = '共 ' + done + ' 题';
      elTip.textContent = '';
      elActs.innerHTML = '';
    }

    next();

    /* ── 清理：定时器、事件监听都在这里撤掉 ── */
    return {
      destroy: function () {
        /* clearInterval(timer); */
        /* document.removeEventListener('keydown', onKey); */
      }
    };
  }
});
