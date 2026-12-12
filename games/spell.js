/* ══════════ 玩法：拼写填空 ══════════
   看中文 + 音标，把单词拼出来。点字母块，或直接敲键盘。 */
LG.register({
  id: 'spell',
  kind: 'word',   // 听音拼词，拼错标红但不清空
  name: '拼写', icon: '⌨️',
  goal: '听中文能一个字母不差地拼出来',
  subjects: ['en'],  desc: '看释义和音标，把单词一个字母一个字母拼出来',
  mount: function (root, ctx) {
    LG.rankLevel = '';   /* 这个玩法不上榜 */
    var SPELL_N = 8;   /* 一局 8 个词 */
    var spellPool = [];
    var cur = null, typed = '', score = 0, n = 0, done = false;

    root.innerHTML =
      '<div class="lgBox" style="padding:2vmin">' +
        '<div id="sMean" class="lgMean on" style="margin-top:0"></div>' +
        '<div style="display:flex;align-items:center;justify-content:center;min-height:6vmin">' +
        '<div id="sPh" class="lgPh"></div><span id="sSpk"></span></div>' +
        '<div id="sSlots" style="display:flex;gap:1vmin;justify-content:center;flex-wrap:wrap;margin:2vmin 0"></div>' +
      '</div>' +
      '<div id="sKeys" class="lgPool"></div>' +
      '<div class="lgActs c2" style="height:12vmin">' +
        '<div class="lgAct show" id="sDel">删一个</div>' +
        '<div class="lgAct show" id="sSkip">跳过</div>' +
      '</div>';

    function paint() {
      var box = root.querySelector('#sSlots');
      box.innerHTML = '';
      var w = cur ? cur.name : '';
      for (var i = 0; i < w.length; i++) {
        var d = document.createElement('div');
        var ch = w[i];
        var shown = typed[i] || '';
        d.textContent = shown || (ch === ' ' ? ' ' : '_');
        d.style.cssText = 'min-width:6vmin;padding:1.4vmin .6vmin;border-bottom:3px solid #3a4a5e;' +
          'font-size:5vmin;font-weight:900;text-align:center;color:' +
          (shown ? (shown === ch ? '#3ddc97' : '#ff5c6c') : '#5c6675');
        box.appendChild(d);
      }
      root.querySelector('#sMean').textContent = cur ? ((cur.trans && cur.trans[0]) || '') : '';
      root.querySelector('#sPh').textContent = cur && cur.usphone ? '/' + cur.usphone + '/' : '';
    }

    function buildKeys(w) {
      var box = root.querySelector('#sKeys');
      var letters = [];
      for (var i = 0; i < w.length; i++) {
        var c = w[i];
        if (c !== ' ' && letters.indexOf(c) < 0) letters.push(c);
      }
      // 补 3 个干扰字母
      var extra = 'aeioustnrhlcdmpbfgwy'.split('');
      while (letters.length < Math.min(10, w.replace(/ /g, '').length + 3)) {
        var x = extra[Math.floor(Math.random() * extra.length)];
        if (letters.indexOf(x) < 0) letters.push(x);
      }
      letters.sort(function () { return Math.random() - 0.5; });
      box.innerHTML = '';
      letters.forEach(function (c) {
        var d = document.createElement('div');
        d.className = 'lgBlk r';
        d.textContent = c;
        d.onclick = function () { push(c); };
        box.appendChild(d);
      });
    }

    function push(ch) {
      if (!cur || done) return;
      if (typed.length >= cur.name.replace(/ /g, '').length) return;
      typed += ch;
      paint();
      if (typed.length === cur.name.replace(/ /g, '').length) check();
    }

    function check() {
      var ok = typed.toLowerCase().replace(/ /g, '') === cur.name.toLowerCase().replace(/ /g, '');
      n++;
      if (ok) { score += 10; ctx.onResult(cur.name, true, 2); }
      else { ctx.onResult(cur.name, false, 0); }
      root.querySelector('#sMean').textContent =
        (ok ? '✓ ' : '✗ 正确答案：') + cur.name + '　' + ((cur.trans && cur.trans[0]) || '');
      /* 出题时词是挖空的，读出来等于给答案。
         答完词已经亮出来了，这时候读才是对的 —— 尤其答错，得让他听见正确读音。 */
      root.querySelector('#sSpk').innerHTML = LG.spkHTML(cur.name, 4.6);
      LG.speech.speak(cur.name, ok ? null : { rate: 0.72 });
      setTimeout(next, ok ? 700 : 1500);
    }

    function next() {
      if (!ctx.dict.length) { root.querySelector('#sMean').textContent = '没有词库'; return; }
      if (!spellPool.length) {
        spellPool = (ctx.dict || []).slice();
        for (var z = spellPool.length - 1; z > 0; z--) {
          var y = Math.random() * (z + 1) | 0;
          var x2 = spellPool[z]; spellPool[z] = spellPool[y]; spellPool[y] = x2;
        }
      }
      cur = spellPool.shift();
      typed = '';
      root.querySelector('#sSpk').innerHTML = '';   /* 换题就把喇叭收起来，别给答案 */
      paint();
      buildKeys(cur.name);
      root.querySelector('#sMean').textContent = (cur.trans && cur.trans[0]) || '';
      /* 底栏只更新文字，不弹结算 */
      if (n >= SPELL_N) {
        ctx.finish('拼写完成：' + n + ' 词，得分 ' + score);
        root.innerHTML = '<div class="lgBox"><div class="lgWord" style="font-size:6vmin">拼写完成</div>' +
          '<div class="lgPh">共 ' + n + ' 词　得分 ' + score + '</div></div>';
        return;
      }
      document.getElementById('bar').textContent = '得分 ' + score + '　已答 ' + n + ' / ' + SPELL_N;
    }

    root.querySelector('#sDel').onclick = function () { typed = typed.slice(0, -1); paint(); };
    root.querySelector('#sSkip').onclick = function () { typed = ''; next(); };

    function onKey(e) {
      if (!cur) return;
      if (e.key === 'Backspace') { typed = typed.slice(0, -1); paint(); e.preventDefault(); return; }
      if (e.key === 'Enter') { if (typed) check(); return; }
      if (/^[a-zA-Z]$/.test(e.key)) push(e.key.toLowerCase());
    }
    document.addEventListener('keydown', onKey);

    next();
    return { destroy: function () { done = true; document.removeEventListener('keydown', onKey); } };
  }
});
