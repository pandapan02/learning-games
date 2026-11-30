/* ══════════ 空白玩法模板 ══════════
   复制这个文件 → 改 id/name/goal → 写 mount() 里三块 TODO

   契约（改之前先读 templates/__blank__/README.md）：
     LG.register({ id, name, icon, goal, desc, mount(root, ctx) → { destroy } })

   ctx 提供：
     ctx.dict          词库 [{name, trans, usphone, unit, tags}]
     ctx.cfg           设置 { newPerDay }
     ctx.srs           排期引擎：queue(dict, n) / grade(word, 0|1|2) / stats()
     ctx.onResult(w, ok, grade?)   上报一次答题（壳负责写 SRS）
     ctx.finish(summary)           结束一局
     ctx.stage(label)              在顶栏播报关卡进度
     ctx.openDict()                打开词库面板

   风格：用 ui.js 里的类名（lgBox / lgWord / lgActs / lgAct / lgCard / lgSlots …）
   手机的坑：不要用拖拽（会被浏览器手势抢），一律点击或滑动
*/
LG.register({
  id: 'yourgame',
  name: '🎮 你们的玩法',
  goal: '学完能 ____',
  desc: '一句话说清怎么玩',

  mount: function (root, ctx) {
    /* ── TODO 1：画界面 ──
       root 是一个空 div，你的全部 UI 画在这里 */
    root.innerHTML =
      '<div class="lgBox">' +
        '<div class="lgWord" id="ygWord">…</div>' +
        '<div class="lgPh" id="ygPh"></div>' +
      '</div>' +
      '<div class="lgActs c1" id="ygActs"></div>';

    var i = 0, done = 0;

    /* ── TODO 2：出下一题 ── */
    function next() {
      if (i >= ctx.dict.length) return finish();

      var c = ctx.dict[i];
      document.getElementById('ygWord').textContent = c.name;
      document.getElementById('ygPh').textContent = c.usphone ? '/' + c.usphone + '/' : '';

      var acts = document.getElementById('ygActs');
      acts.innerHTML = '<div class="lgAct show">' + (c.trans[0] || c.name) + '</div>';

      /* ── TODO 3：判定 ──
         答对：ctx.onResult(c.name, true, 2)
         答错：ctx.onResult(c.name, false, 0)
         然后 next() 或 finish() */
      acts.firstChild.onclick = function () {
        ctx.onResult(c.name, true, 2);
        i++; done++;
        next();
      };
    }

    function finish() {
      ctx.finish('这一局做了 ' + done + ' 题');
      root.innerHTML = '<div class="lgBox"><div class="lgWord">做完了</div>' +
        '<div class="lgPh">共 ' + done + ' 题</div></div>';
    }

    next();

    /* ── 清理：定时器、事件监听都在这里撤掉 ── */
    return {
      destroy: function () {
        // clearInterval(timer);
        // document.removeEventListener('keydown', onKey);
      }
    };
  }
});
