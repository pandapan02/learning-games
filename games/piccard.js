/* ══════════ 玩法：看图记词（卡片式） ══════════
   流程参照「考研智学」的看图记单词：
     看图联想 → 先想词义 → 轻点揭晓 → 音标 + 释义 + 发音 → 自评
   和 picword 的区别：picword 是四选一；这个是主动回忆的卡片（没有选项）。
   图来自词库的 emoji 字段（没配图的词不参与）。
*/
LG.register({
  id: 'piccard',
  name: '🃏 看图记词',
  goal: '看一张图先在心里想词义，揭晓后能马上对上（3 秒内）',
  desc: '看图 → 先想词义 → 轻点揭晓 → 音标、释义、发音 → 记住了 / 再看一次',
  subjects: ['en'],

  mount: function (root, ctx) {
    var pool = (ctx.dict || []).filter(function (w) { return w.emoji; });

    root.innerHTML =
      '<div style="display:flex;flex-direction:column;height:100%;width:100%;gap:1.2vmin;' +
        'align-items:center;padding-top:1vmin">' +
        '<div id="pcTag" style="flex:0 0 auto;font-size:2.6vmin;font-weight:800;color:#ffc857"></div>' +
        /* 卡片 */
        '<div id="pcCard" style="flex:1 1 auto;width:100%;display:flex;flex-direction:column;' +
          'align-items:center;justify-content:center;gap:1.2vmin;padding:1vmin 3vmin">' +
          '<div id="pcPic" style="font-size:min(38vmin,190px);line-height:1;min-height:30vmin"></div>' +
          '<div id="pcWord" style="font-size:5.2vmin;font-weight:900;letter-spacing:.2vmin"></div>' +
          '<div id="pcPh" style="font-size:2.8vmin;color:#5bb8ff;min-height:3.6vmin"></div>' +
          '<div id="pcMean" style="font-size:3.4vmin;color:#eef3f9;min-height:4.6vmin;text-align:center"></div>' +
        '</div>' +
        /* 按钮区 */
        '<div id="pcActs" style="flex:0 0 auto;display:flex;gap:1.4vmin;flex-wrap:wrap;' +
          'justify-content:center;width:100%;padding:0 3vmin"></div>' +
        '<div id="pcTip" style="flex:0 0 auto;height:4.6vmin;font-size:2.4vmin;color:#8794a7;' +
          'text-align:center;padding-bottom:1vmin"></div>' +
      '</div>';

    var picEl = root.querySelector('#pcPic');
    var wordEl = root.querySelector('#pcWord');
    var phEl = root.querySelector('#pcPh');
    var meanEl = root.querySelector('#pcMean');
    var actsEl = root.querySelector('#pcActs');
    var tipEl = root.querySelector('#pcTip');
    var tagEl = root.querySelector('#pcTag');
    if (tipEl) tipEl.style.display = 'none';   /* 底栏已经有玩法说明，这里不叠字 */

    if (!pool.length) {
      picEl.textContent = '❓';
      wordEl.textContent = '';
      meanEl.textContent = '这个词库没有配图（emoji）——换个带图的词库试试';
      tipEl.textContent = '词库面板里选「四年级上册」那套，已配 52 张图';
      return { destroy: function () {} };
    }

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    var list = shuffle(pool.slice());
    var cfg = (typeof LG.roundSize === 'function') ? LG.roundSize() : 12;
    var n = (cfg && cfg > 0) ? Math.min(cfg, list.length) : list.length;
    list = list.slice(0, n);

    var idx = 0, remembered = 0, times = 0;
    var cur = null, revealed = false, done = false;

    function btn(label, style, fn) {
      var b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'font-size:3vmin;font-weight:900;padding:1.6vmin 3.4vmin;border-radius:1.6vmin;' +
        'cursor:pointer;border:2px solid ' + (style.border || '#2a3442') + ';' +
        'background:' + (style.bg || '#161d27') + ';color:' + (style.color || '#eef3f9');
      b.onclick = fn;
      return b;
    }

    function speak() {
      try { if (LG.speech && cur) LG.speech.speak(cur.name); } catch (e) {}
    }

    function showFace() {
      /* 揭晓前的状态：只给图 + 单词，藏起音标/释义 */
      actsEl.innerHTML = '';
      var b = btn('轻点揭晓 👆', { bg: 'rgba(255,200,87,.12)', border: '#ffc857', color: '#ffc857' }, reveal);
      actsEl.appendChild(b);
      tipEl.textContent = '先看图，在心里把意思说出来，再揭晓';
    }

    function reveal() {
      if (revealed || done) return;
      revealed = true;
      times++;
      meanEl.textContent = (cur.trans || []).join('；') || '（没有释义）';
      phEl.textContent = cur.usphone ? '/' + cur.usphone + '/' : '';
      actsEl.innerHTML = '';
      actsEl.appendChild(btn('🔊 再听一遍', { bg: '#16222f', border: '#2c4a66', color: '#5bb8ff' }, speak));
      actsEl.appendChild(btn('✓ 记住了', { bg: 'rgba(61,220,151,.14)', border: '#3ddc97', color: '#3ddc97' }, function () { selfRate(true); }));
      actsEl.appendChild(btn('↻ 再看一次', { bg: 'rgba(255,92,108,.12)', border: '#ff5c6c', color: '#ff8fa0' }, function () { selfRate(false); }));
      tipEl.textContent = '想对了吗？对得上就点「记住了」';
      speak();
    }

    function next() {
      if (idx >= list.length) return finish();
      cur = list[idx++];
      revealed = false;
      tagEl.textContent = '看图记词 · 第 ' + idx + ' / ' + list.length + ' 张';
      picEl.textContent = cur.emoji;
      wordEl.textContent = cur.name;
      phEl.textContent = '';
      meanEl.textContent = '';
      showFace();
    }

    function selfRate(ok) {
      if (done || !cur) return;
      ctx.onResult(cur.name, ok);
      if (ok) remembered++;
      next();
    }

    function finish() {
      done = true;
      tagEl.textContent = '';
      picEl.textContent = remembered === list.length ? '🎉' : '💪';
      wordEl.textContent = '';
      phEl.textContent = '';
      meanEl.textContent = '这一局：记住 ' + remembered + ' / ' + list.length + ' 张';
      actsEl.innerHTML = '';
      actsEl.appendChild(btn('再来一局', { bg: '#161d27', border: '#2a3442', color: '#eef3f9' }, function () {
        done = false; idx = 0; remembered = 0; times = 0;
        list = shuffle(pool.slice());
        list = (n > 0) ? list.slice(0, Math.min(n, list.length)) : list;
        next();
      }));
      tipEl.textContent = '';
      ctx.finish('看图记词：记住 ' + remembered + '/' + list.length);
    }

    next();

    return {
      destroy: function () {
        try { LG.speech && LG.speech.cancel && LG.speech.cancel(); } catch (e) {}
        done = true;
      }
    };
  }
});
