/* ══════════ 玩法：猜词（Wordle 式）══════════
   6 次机会猜一个 5 字母的单词。每猜一次给三色反馈：
     绿 correct  位置对
     黄 present  有这个字母，但位置不对
     灰 absent   没有这个字母

   三色反馈的核心是「两遍扫描 + used 数组」：
     第一遍先把位置对的标绿、并把答案这一位标记为「已占用」；
     第二遍剩下的字母，只在没被占用的答案里找，找到才标黄。
   只用 answer.includes(ch) 判断会出错 —— 重复字母会被多标黄。
   例：答案 ABBEY，猜 BOBBY → 黄灰绿灰绿（第 4 位那个 B 必须是灰的）。

   键盘染色只升不降： 灰 → 黄 → 绿。

   数据：ctx.dict 里的 5 字母词（g4-u1to9 有 36 个）。
   一局 3 个词；猜 6 次还没中，公布答案。
*/
LG.register({
  id: 'wordle',
  kind: 'word',
  name: '猜词',
  icon: '🔤',
  goal: '6 次机会猜出 5 个字母的单词',
  desc: '每猜一次给三色反馈：绿=位置对，黄=有这个字母但位置不对，灰=没有这个字母',
  subjects: ['en'],

  mount: function (root, ctx) {
    var LEN = 5;
    var ROWS = 6;
    var WORDS = 3;

    var pool = (ctx.dict || []).filter(function (w) {
      return w && w.name && /^[A-Za-z]{5}$/.test(w.name);
    });
    if (!pool.length) {
      root.innerHTML = '<div style="padding:4vmin;text-align:center;color:#ffb74d;' +
        'font-size:3vmin">这个词库没有 5 个字母的词</div>';
      return { destroy: function () {} };
    }

    var words = [];
    (function () {
      var cp = pool.slice();
      for (var i = cp.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = cp[i]; cp[i] = cp[j]; cp[j] = t;
      }
      words = cp.slice(0, Math.min(WORDS, cp.length));
    })();

    var wi = 0;
    var answer = '';
    var row = 0, col = 0;
    var grid = [];          /* grid[r][c] = 'A'..'Z'  或 '' */
    var states = [];        /* states[r][c] = 'correct'|'present'|'absent'|'' */
    var keyState = {};      /* 字母 -> correct|present|absent */
    var locked = false;
    var over = false;
    var done = false;

    root.innerHTML =
      '<div id="wdWrap" style="display:flex;flex-direction:column;align-items:center;' +
        'gap:1vmin;padding:0 1vmin 1vmin;width:100%;box-sizing:border-box">' +
        '<div id="wdTop" style="font-size:2.6vmin;font-weight:800;color:#cfd8e6"></div>' +
        '<div id="wdGrid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:.6vmin"></div>' +
        '<div id="wdHint" style="font-size:2.4vmin;color:#8794a7;min-height:3.4vmin;' +
          'text-align:center"></div>' +
        '<div id="wdKeys" style="display:flex;flex-direction:column;gap:.7vmin;width:min(96vmin,96%)"></div>' +
      '</div>';

    var elTop = root.querySelector('#wdTop');
    var elGrid = root.querySelector('#wdGrid');
    var elHint = root.querySelector('#wdHint');
    var elKeys = root.querySelector('#wdKeys');

    function newGrid() {
      grid = [];
      states = [];
      for (var r = 0; r < ROWS; r++) {
        grid.push(['', '', '', '', '']);
        states.push(['', '', '', '', '']);
      }
    }

    function initWord() {
      newGrid();
      row = 0; col = 0;
      locked = false;
      keyState = {};      /* 换词要把上一个词的键盘染色清掉 */
      var w = words[wi];
      answer = String(w.name || '').toLowerCase();
      elHint.textContent = '';
      paintTop();
      paintGrid();
      paintKeys();
    }

    function paintTop() {
      elTop.textContent = '第 ' + (wi + 1) + ' / ' + words.length + ' 个词　已猜 ' +
        row + ' / ' + ROWS;
      document.getElementById('bar').textContent =
        '第 ' + (wi + 1) + ' / ' + words.length + ' 个词　剩 ' + (ROWS - row) + ' 次';
    }

    function paintGrid() {
      elGrid.innerHTML = '';
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < LEN; c++) {
          var d = document.createElement('div');
          var ch = grid[r][c] || '';
          var st = states[r][c] || '';
          var bg = '#141c26', bd = '#2a3a4a', fg = '#dff0ff';
          if (st === 'correct') { bg = 'rgba(61,220,151,.26)'; bd = '#3ddc97'; fg = '#d8ffe9'; }
          else if (st === 'present') { bg = 'rgba(255,200,87,.22)'; bd = '#ffc857'; fg = '#ffe9a8'; }
          else if (st === 'absent') { bg = '#161d27'; bd = '#2a3646'; fg = '#5c6675'; }
          d.textContent = ch;
          d.style.cssText = 'width:6.2vmin;height:6.2vmin;display:flex;align-items:center;' +
            'justify-content:center;font-size:3.4vmin;font-weight:900;border-radius:1vmin;' +
            'background:' + bg + ';border:2px solid ' + bd + ';color:' + fg + ';' +
            'box-sizing:border-box;text-transform:uppercase';
          elGrid.appendChild(d);
        }
      }
    }

    /* 键盘：三行，ENTER 和 DEL 用特殊处理 */
    var KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', '{ENTER}ZXCVBNM{DEL}'];

    function paintKeys() {
      elKeys.innerHTML = '';
      KEY_ROWS.forEach(function (line) {
        var rowEl = document.createElement('div');
        rowEl.style.cssText = 'display:flex;gap:.6vmin;justify-content:center';
        var i = 0;
        while (i < line.length) {
          var code;
          var isSpecial = false;
          if (line[i] === '{') {
            var j = line.indexOf('}', i + 1);
            code = line.slice(i + 1, j);
            isSpecial = true;
            i = j + 1;
          } else {
            code = line[i];
            i++;
          }
          var k = document.createElement('div');
          var st = keyState[code] || '';
          var bg = '#1a2230', bd = '#222c38', fg = '#eef3f9';
          if (st === 'correct') { bg = 'rgba(61,220,151,.3)'; bd = '#3ddc97'; fg = '#d8ffe9'; }
          else if (st === 'present') { bg = 'rgba(255,200,87,.26)'; bd = '#ffc857'; fg = '#ffe9a8'; }
          else if (st === 'absent') { bg = '#121821'; bd = '#202a38'; fg = '#4d5a6b'; }
          k.textContent = isSpecial ? (code === 'ENTER' ? 'ENTER' : 'DEL') : code;
          k.style.cssText = 'flex:' + (isSpecial ? '1.5' : '1') + ';min-width:0;' +
            'height:5vmin;display:flex;align-items:center;justify-content:center;' +
            'font-size:2.1vmin;font-weight:900;border-radius:.9vmin;background:' + bg + ';' +
            'border:2px solid ' + bd + ';color:' + fg + ';cursor:pointer;user-select:none';
          k.onclick = (function (cd) { return function () { press(cd); }; })(code);
          rowEl.appendChild(k);
        }
        elKeys.appendChild(rowEl);
      });
    }

    /* ── 两遍扫描：处理重复字母 ── */
    function evaluate(guess, ans) {
      var g = String(guess).toLowerCase();
      var a = String(ans).toLowerCase();
      var res = [];
      var used = [];
      for (var i = 0; i < LEN; i++) { res.push('absent'); used.push(false); }
      /* 第一遍：位置对的 */
      for (var i2 = 0; i2 < LEN; i2++) {
        if (g[i2] === a[i2]) { res[i2] = 'correct'; used[i2] = true; }
      }
      /* 第二遍：剩下的在没被占用的答案里找 */
      for (var i3 = 0; i3 < LEN; i3++) {
        if (res[i3] === 'correct') continue;
        for (var j = 0; j < LEN; j++) {
          if (!used[j] && g[i3] === a[j]) {
            used[j] = true;
            res[i3] = 'present';
            break;
          }
        }
      }
      return res;
    }

    function submit() {
      if (locked || over) return;
      if (col < LEN) {
        elGrid.animate && elGrid.animate(
          [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' },
           { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
          { duration: 200 });
        return;
      }
      var guess = grid[row].join('');
      var res = evaluate(guess, answer);
      for (var i = 0; i < LEN; i++) states[row][i] = res[i];
      /* 键帽染色：只升不降  灰 → 黄 → 绿 */
      for (var i2 = 0; i2 < LEN; i2++) {
        var ch = guess[i2];
        var prev = keyState[ch];
        var cur = res[i2];
        if (!prev ||
            (prev === 'present' && cur === 'correct') ||
            (prev === 'absent' && cur !== 'absent')) {
          keyState[ch] = cur;
        }
      }
      paintGrid();
      paintKeys();
      paintTop();

      if (guess.toLowerCase() === answer) return win();
      if (row >= ROWS - 1) return lose();
      row++; col = 0;
      paintTop();
      /* 猜两次还没中，给中文提示 */
      if (row >= 2) elHint.textContent = '提示：' +
        (((words[wi].trans && words[wi].trans[0]) || '').split(/[,，;；、]/)[0].trim());
    }

    function win() {
      locked = true;
      ctx.onResult(words[wi].name, true, 2);
      elHint.innerHTML = '<span style="color:#3ddc97">就是它：' + answer.toUpperCase() +
        '　' + (((words[wi].trans && words[wi].trans[0]) || '').split(/[,，;；、]/)[0].trim()) +
        '</span>';
      setTimeout(function () {
        if (done) return;
        nextWord();
      }, 1300);
    }

    function lose() {
      locked = true;
      ctx.onResult(words[wi].name, false, 0);
      elHint.innerHTML = '<span style="color:#ff5c6c">答案：' + answer.toUpperCase() +
        '　' + (((words[wi].trans && words[wi].trans[0]) || '').split(/[,，;；、]/)[0].trim()) +
        '</span>';
      setTimeout(function () {
        if (done) return;
        nextWord();
      }, 1900);
    }

    function nextWord() {
      if (done) return;
      wi++;
      if (wi >= words.length) return finish();
      initWord();
    }

    function finish() {
      over = true;
      ctx.finish('猜词：' + words.length + ' 个词');
    }

    function press(code) {
      if (locked || over) return;
      if (code === 'ENTER') return submit();
      if (code === 'DEL') {
        if (col > 0) { col--; grid[row][col] = ''; paintGrid(); }
        return;
      }
      if (code.length === 1 && /^[A-Za-z]$/.test(code)) {
        if (col < LEN) {
          grid[row][col] = code.toUpperCase();
          col++;
          paintGrid();
        }
      }
    }

    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') { press('ENTER'); e.preventDefault(); return; }
      if (e.key === 'Backspace') { press('DEL'); e.preventDefault(); return; }
      if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
    }
    document.addEventListener('keydown', onKey);

    newGrid();
    initWord();
    /* 测试用：能读当前答案 */
    window.__wd = {
      get answer() { return answer; },
      get row() { return row; },
      get col() { return col; },
      evaluate: evaluate
    };

    return {
      destroy: function () {
        done = true;
        document.removeEventListener('keydown', onKey);
        try { delete window.__wd; } catch (e) {}
      }
    };
  }
});
