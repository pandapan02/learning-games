/* ══════════ 玩法：词义连线 ══════════
   左列英文、右列中文，点一个左、点一个右，配对。全配对完进下一组。 */
LG.register({
  id: 'match',
  kind: 'word',   // 英中配对，点对消掉，没有失败
  name: '连线', icon: '🔗',
  goal: '把英文和中文快速配成对，5 秒内一组',
  subjects: ['en','zh','math'],  desc: '左边英文、右边中文，点一个左再点一个右，配成对的消掉',
  mount: function (root, ctx) {
    LG.rankLevel = '';   /* 这个玩法不上榜 */
    var PAIRS = 4, score = 0, round = 0, left = [], right = [];
    var MATCH_GROUPS = 5;   /* 一档玩 5 组 */
    var selL = null, selR = null, locked = false;

    root.innerHTML =
      '<div id="mTag" class="lgTag"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:1.6vmin;flex:1 1 auto;min-height:0">' +
        '<div id="mL" style="display:flex;flex-direction:column;gap:1.4vmin;justify-content:center"></div>' +
        '<div id="mR" style="display:flex;flex-direction:column;gap:1.4vmin;justify-content:center"></div>' +
      '</div>';

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    }

    function newRound() {
      var d = ctx.dict;
      if (!d.length) { root.querySelector('#mTag').textContent = '没有词库'; return; }
      var pool = d.slice();
      shuffle(pool);
      var picked = pool.slice(0, Math.min(PAIRS, pool.length));
      left = picked.slice();
      right = picked.slice();
      shuffle(left); shuffle(right);
      selL = selR = null; locked = false;
      paint();
    }

    function paint() {
      root.querySelector('#mTag').textContent =
        '第 ' + (round + 1) + ' / ' + MATCH_GROUPS + ' 组　配对 ' + PAIRS + ' 对　得分 ' + score;
      var L = root.querySelector('#mL'), R = root.querySelector('#mR');
      L.innerHTML = ''; R.innerHTML = '';
      left.forEach(function (it) {
        var b = document.createElement('div');
        b.className = 'lgAct' + (it._gone ? ' dim' : '') + (selL === it ? ' ok2' : '');
        b.style.cssText = 'height:11vmin;font-size:3.4vmin;padding:.6vmin;word-break:break-word';
        b.textContent = it.name;
        if (!it._gone) b.onclick = function () { selL = it; paint(); tryMatch(); };
        L.appendChild(b);
      });
      right.forEach(function (it) {
        var b = document.createElement('div');
        b.className = 'lgAct' + (it._gone ? ' dim' : '') + (selR === it ? ' ok2' : '');
        b.style.cssText = 'height:11vmin;font-size:3.4vmin;padding:.6vmin;word-break:break-word';
        b.textContent = (it.trans && it.trans[0]) || it.name;
        if (!it._gone) b.onclick = function () { selR = it; paint(); tryMatch(); };
        R.appendChild(b);
      });
    }

    function tryMatch() {
      if (!selL || !selR || locked) return;
      var ok = selL.name === selR.name;
      ctx.onResult(selL.name, ok, ok ? 2 : 0);
      if (ok) {
        score += 5;
        selL._gone = true; selR._gone = true;
        selL = selR = null;
        round++;
        paint();
        var remain = left.filter(function (x) { return !x._gone; }).length;
        if (remain === 0) {
          round++;
          if (round >= MATCH_GROUPS) {
            /* 玩满了 → 结算 */
            setTimeout(function () {
              root.querySelector('#mTag').textContent =
                '连线完成　共 ' + MATCH_GROUPS + ' 组　得分 ' + score;
              root.querySelector('#mL').innerHTML = '';
              root.querySelector('#mR').innerHTML =
                '<div style="font-size:5vmin;font-weight:900;color:#3ddc97;text-align:center">' +
                '完成 ' + MATCH_GROUPS + ' 组</div>';
              ctx.finish('连线完成：' + MATCH_GROUPS + ' 组，得分 ' + score);
            }, 400);
            return;
          }
          setTimeout(function () { newRound(); }, 400);
        }
      } else {
        locked = true;
        var a = selL, b = selR;
        selL = selR = null;
        paint();
        setTimeout(function () { locked = false; paint(); }, 600);
      }
    }

    newRound();
    return { destroy: function () {} };
  }
});
