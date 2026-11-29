/* ══════════ 玩法 5：听音选词（示范：一个新玩法只要 40 行） ══════════
   这个文件存在的意义：证明「加一个新游戏」的成本有多低。
   没有写一行 HTML 结构，全靠壳的三个回调。 */
LG.register({
  id: 'listen', name: '听音', icon: '🔊',
  goal: '听到发音能写出这个词，不靠看拼写',  desc: '点喇叭听发音，从四个词里选出听到的那个（手机需有英文语音包）',
  mount: function (root, ctx) {
    var cur = null, score = 0, n = 0;

    root.innerHTML = '<div class="lgActs c1" style="height:16vmin">' +
      '<div class="lgAct show" id="lPlay">🔊 点这里听发音</div></div>' +
      '<div id="lHint" class="lgTag" style="margin:2vmin 0 1.6vmin"></div>' +
      '<div id="lActs" class="lgActs c4"></div>';

    function speak(text) {
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US'; u.rate = 0.9;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      } catch (e) {
        root.querySelector('#lHint').textContent = '这台设备不支持语音合成，可以改用「选择」玩法';
      }
    }

    function next() {
      var d = ctx.dict;
      if (!d.length) return;
      cur = d[Math.floor(Math.random() * d.length)];
      var pool = d.filter(function (x) { return x.name !== cur.name; });
      var opts = [cur];
      while (opts.length < 4 && pool.length) {
        opts.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      opts.sort(function () { return Math.random() - 0.5; });
      root.querySelector('#lHint').textContent = '得分 ' + score + '　已答 ' + n;
      var acts = root.querySelector('#lActs');
      acts.innerHTML = opts.map(function (o) { return '<div class="lgAct opt">' + o.name + '</div>'; }).join('');
      Array.from(acts.children).forEach(function (el) {
        el.onclick = function () {
          var ok = el.textContent === cur.name;
          el.classList.add(ok ? 'ok2' : 'bad2');
          n++;
          if (ok) score += 10;
          ctx.onResult(cur.name, ok);
          speak(cur.name);
          setTimeout(next, 800);
        };
      });
      speak(cur.name);
    }

    root.querySelector('#lPlay').onclick = function () { if (cur) speak(cur.name); };
    next();
    return { destroy: function () { try { speechSynthesis.cancel(); } catch (e) {} } };
  }
});
