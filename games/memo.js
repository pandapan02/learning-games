/* ══════════ 玩法 1：背诵卡片（用壳的 SRS） ══════════ */
LG.register({
  id: 'memo',
  kind: 'word',   // 纯认词，自评会/不会，没有失败
  name: '背诵',
  goal: '看到一个词能说出它的意思，并且能隔几天还记得',
  subjects: ['en','zh','math'],
    icon: '📖',
  desc: '卡片式：先回忆，再点开答案，然后给自己打分。排期由壳统一管',
  mount: function (root, ctx) {
    LG.rankLevel = '';   /* 这个玩法不上榜 */
    var queue = ctx.srs.queue(ctx.dict, (ctx.cfg && ctx.cfg.newPerDay) || 15);
    var qi = 0, revealed = false, done = 0;

    root.innerHTML =
      '<div class="lgBox"><div id="mTag" class="lgTag"></div>' +
      '<div id="mWord" class="lgWord"></div><div id="mPh" class="lgPh"></div>' +
      '<div id="mMean" class="lgMean"></div></div>' +
      '<div id="mActs" class="lgActs c1"></div>';

    function render() {
      var acts = root.querySelector('#mActs');
      var c = queue[qi];
      if (!c) {
        root.querySelector('#mWord').textContent = '今天背完了';
        root.querySelector('#mPh').textContent = '';
        root.querySelector('#mMean').textContent = '明天再来，或换个玩法';
        root.querySelector('#mMean').classList.add('on');
        root.querySelector('#mTag').textContent = '共 ' + queue.length + ' 张';
        acts.className = 'lgActs c1';
        acts.innerHTML = '<div class="lgAct show">完成 ' + done + ' 张</div>';
        ctx.finish('背诵完成，共 ' + done + ' 张');
        return;
      }
      root.querySelector('#mTag').textContent = '第 ' + (qi + 1) + ' / ' + queue.length + ' 张';
      root.querySelector('#mWord').textContent = c.name;
      root.querySelector('#mPh').textContent = c.usphone ? '/' + c.usphone + '/' : '';
      var mean = root.querySelector('#mMean');
      mean.textContent = (c.trans && c.trans[0]) || '';
      mean.classList.toggle('on', revealed);

      if (!revealed) {
        acts.className = 'lgActs c1';
        acts.innerHTML = '<div class="lgAct show">显示答案<small>先在心里回忆</small></div>';
        acts.firstChild.onclick = function () { revealed = true; render(); };
      } else {
        acts.className = 'lgActs c3';
        acts.innerHTML =
          '<div class="lgAct bad">不认识<small>1 分钟后再考</small></div>' +
          '<div class="lgAct hard">模糊<small>间隔打折</small></div>' +
          '<div class="lgAct ok">认识<small>间隔拉长</small></div>';
        acts.children[0].onclick = function () { doGrade(0); };
        acts.children[1].onclick = function () { doGrade(1); };
        acts.children[2].onclick = function () { doGrade(2); };
      }
    }

    function doGrade(g) {
      var c = queue[qi];
      if (!c) return;
      ctx.onResult(c.name, g > 0, g);   /* 壳负责写 SRS */
      done++;
      if (g === 0) queue.push(c);
      qi++;
      revealed = false;
      render();
    }

    render();
    return { destroy: function () {} };
  }
});
