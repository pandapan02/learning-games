/* 猜词（Wordle 式）：6 次机会猜 5 字母单词，每局 3 个词。
   三色反馈用「两遍扫描 + used 数组」处理重复字母；键盘染色只升不降：灰 → 黄 → 绿。
   数据取当前词库里的 5 字母纯单词（内置全册有 36 个）。 */
(function (LG) {
  var LEN = 5, ROWS = 6, WORDS = 3;

  function evaluate(guess, ans) {
    var g = String(guess).toLowerCase(), a = String(ans).toLowerCase();
    var res = [], used = [], i, j;
    for (i = 0; i < LEN; i++) { res.push('absent'); used.push(false); }
    for (i = 0; i < LEN; i++) if (g[i] === a[i]) { res[i] = 'correct'; used[i] = true; }
    for (i = 0; i < LEN; i++) {
      if (res[i] === 'correct') continue;
      for (j = 0; j < LEN; j++) {
        if (!used[j] && g[i] === a[j]) { used[j] = true; res[i] = 'present'; break; }
      }
    }
    return res;
  }

  function keyRects() {
    var out = [], i;
    for (i = 0; i < 10; i++) out.push({ code: 'QWERTYUIOP'[i], x: 16 + i * 36, y: 552, w: 33, h: 46 });
    for (i = 0; i < 9; i++) out.push({ code: 'ASDFGHJKL'[i], x: 17 + i * 40, y: 604, w: 36, h: 46 });
    out.push({ code: 'DEL', x: 18, y: 656, w: 48, h: 46 });
    for (i = 0; i < 7; i++) out.push({ code: 'ZXCVBNM'[i], x: 69 + i * 35, y: 656, w: 32, h: 46 });
    out.push({ code: 'ENTER', x: 314, y: 656, w: 58, h: 46 });
    return out;
  }
  var KEYS = keyRects();

  LG.register({
    id: 'wordle', name: '猜词', kind: 'word',
    mount: function (ctx) {
      var u = ctx.ui, A = LG.art, sfx = function (n) { if (LG.sfx) LG.sfx.play(n); };
      var seen = {}, pool = [];
      (ctx.dict || []).forEach(function (w) {
        if (!w || !/^[A-Za-z]{5}$/.test(w.n || '')) return;
        var k = w.n.toLowerCase();
        if (seen[k]) return;
        seen[k] = 1; pool.push(w);
      });
      for (var s = pool.length - 1; s > 0; s--) {
        var r = Math.floor(Math.random() * (s + 1)), t = pool[s]; pool[s] = pool[r]; pool[r] = t;
      }
      var words = pool.slice(0, WORDS);
      var wi = 0, answer = '', row = 0, col = 0, grid = [], states = [], keyState = {};
      var locked = false, over = false, wins = 0, guessed = [], msg = '', msgBad = false;
      var timer = null, dead = false;

      function delay(ms, cb) {
        clearTimeout(timer);
        timer = setTimeout(function () { if (dead) return; cb(); ctx.redraw(); }, ms);
      }
      function newGrid() {
        grid = []; states = [];
        for (var r2 = 0; r2 < ROWS; r2++) {
          grid.push(['', '', '', '', '']); states.push(['', '', '', '', '']);
        }
      }
      function initWord() {
        newGrid(); row = 0; col = 0; locked = false; keyState = {}; msg = ''; msgBad = false;
        answer = words[wi].n.toLowerCase();
      }
      function nextWord() {
        if (dead) return;
        wi++;
        if (wi >= words.length) {
          over = true;
          ctx.finish('猜词：猜中 ' + wins + ' / ' + words.length + ' 个');
          return;
        }
        initWord();
      }
      function submit() {
        if (locked || over || col < LEN) {
          if (col < LEN) { msg = '还差 ' + (LEN - col) + ' 个字母'; msgBad = true; }
          return;
        }
        var guess = grid[row].join('').toLowerCase();
        var res = evaluate(guess, answer);
        states[row] = res;
        for (var i = 0; i < LEN; i++) {
          var ch = guess[i].toUpperCase(), prev = keyState[ch], cur = res[i];
          if (!prev || (prev === 'present' && cur === 'correct') ||
              (prev === 'absent' && cur !== 'absent')) keyState[ch] = cur;
        }
        if (guess === answer) {
          locked = true; wins++;
          guessed.push({ w: words[wi], ok: true });
          ctx.onResult(words[wi].n, true, 2);
          msg = '就是它：' + answer.toUpperCase() + ' · ' + words[wi].t; msgBad = false;
          sfx('streak');
          delay(1300, nextWord);
          return;
        }
        if (row >= ROWS - 1) {
          locked = true;
          guessed.push({ w: words[wi], ok: false });
          ctx.onResult(words[wi].n, false, 0);
          msg = '答案：' + answer.toUpperCase() + ' · ' + words[wi].t; msgBad = true;
          delay(1900, nextWord);
          return;
        }
        row++; col = 0; msg = ''; msgBad = false;
        if (row >= 2) msg = '提示：' + String(words[wi].t).split(/[,，;；、]/)[0].trim();
      }
      function press(code) {
        if (locked || over) return;
        if (code === 'ENTER') { submit(); return; }
        if (code === 'DEL') {
          if (col > 0) { col--; grid[row][col] = ''; msg = ''; msgBad = false; }
          return;
        }
        if (code.length === 1 && col < LEN) {
          grid[row][col] = code; col++; msg = ''; msgBad = false;
          sfx('click');
        }
      }
      function onTouch(id) {
        if (dead || over || !words.length) return;
        var m = /^key:(.+)$/.exec(id || '');
        if (m) press(m[1]);
      }
      function draw() {
        if (!words.length) {
          A.panda(195, 280, 1.05);
          u.text('这个词库没有 5 个字母的单词', 195, 392, 21, '#eef3f9');
          u.text('换一个词库，或去「拼写」「短语工坊」看看', 195, 436, 14, '#cfd8e3');
          A.action('__home', '返回大厅', 85, 520, 220);
          return;
        }
        if (over) {
          A.panel(24, 196, 342, 372, { r: 24 });
          A.panda(195, 268, .82);
          u.text('猜词完成', 195, 378, 26, '#eef3f9');
          u.text('猜中 ' + wins + ' / ' + words.length + ' 个词', 195, 418, 21, '#ffc857');
          A.action('__again', '再来一局', 38, 486, 146, 48);
          u.button('__home', '返回大厅', 206, 486, 146, 48, { size: 17, bg: '#222c38' });
          return;
        }
        var w = words[wi];
        u.text('猜词 · 第 ' + (wi + 1) + ' / ' + words.length + ' 个词', 18, 142, 17, '#eef3f9', 'left');
        u.text('已猜 ' + row + ' / ' + ROWS + '　猜中 ' + wins, 372, 142, 15, '#cfd8e3', 'right');

        for (var r2 = 0; r2 < ROWS; r2++) {
          for (var c = 0; c < LEN; c++) {
            var x = 58 + c * 56, y = 166 + r2 * 56;
            var st = states[r2][c], ch = grid[r2][c];
            var bg = '#141a22', bd = '#2c3646', fg = '#eef3f9';
            if (st === 'correct') { bg = '#8fdca8'; bd = '#8fdca8'; fg = '#0b0e14'; }
            else if (st === 'present') { bg = '#ffc857'; bd = '#ffc857'; fg = '#0b0e14'; }
            else if (st === 'absent') { bg = '#2c3646'; bd = '#2c3646'; fg = '#8794a7'; }
            else if (ch) { bd = '#8794a7'; }
            else if (r2 === row && c === col) { bd = '#ffc857'; }
            u.roundRect(x, y, 50, 50, 11, bg, bd);
            if (ch) u.text(ch, x + 25, y + 26, 24, fg);
          }
        }
        var line = msg || (row >= 2 ? '提示：' + String(w.t).split(/[,，;；、]/)[0].trim() : '绿=位置对　黄=字母对位置错　灰=没有');
        u.text(u.fit(line, 350, 15), 195, 522, 15, msgBad ? '#ff8a8a' : msg ? '#8fdca8' : '#8794a7');

        KEYS.forEach(function (k) {
          var ks = k.code.length === 1 ? keyState[k.code] : '';
          var kbg = '#222c38', kfg = '#eef3f9';
          if (ks === 'correct') { kbg = '#8fdca8'; kfg = '#0b0e14'; }
          else if (ks === 'present') { kbg = '#ffc857'; kfg = '#0b0e14'; }
          else if (ks === 'absent') { kbg = '#141a22'; kfg = '#6b7688'; }
          u.roundRect(k.x, k.y + 2, k.w, k.h, 8, 'rgba(4,7,12,.28)');
          u.roundRect(k.x, k.y, k.w, k.h - 2, 8, kbg);
          u.text(k.code, k.x + k.w / 2, k.y + (k.h - 2) / 2 + 1,
            k.code.length === 1 ? 18 : 11.5, kfg);
          u.zone('key:' + k.code, k.x, k.y, k.w, k.h);
        });
        u.text('点字母键输入 · 回车提交 · 退格删除', 195, 728, 12, '#6b7688');
      }

      initWord();
      return {
        draw: draw, onTouch: onTouch, evaluate: evaluate,
        destroy: function () { dead = true; clearTimeout(timer); },
        probe: function () {
          return {
            wi: wi, row: row, col: col, locked: locked, over: over, wins: wins, answer: answer,
            words: words.map(function (x) { return x.n; }),
            grid: JSON.parse(JSON.stringify(grid)), states: JSON.parse(JSON.stringify(states)),
            keyState: JSON.parse(JSON.stringify(keyState)),
            guessed: guessed.map(function (g) { return { n: g.w.n, ok: g.ok }; })
          };
        }
      };
    }
  });
})(globalThis.LG);
