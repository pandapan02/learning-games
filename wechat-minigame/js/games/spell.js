/* 玩法 4：拼写填空（Canvas 版）
   逻辑照搬 reference/web-games/spell.js：
   看中文+音标，点字母拼单词；字母按词内去重 + 补干扰字母到 10 个；
   拼满即判、8 词一局。键盘输入改成纯点击（小游戏无 DOM 键盘）。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'spell',
  name: '拼写',
  mount: function (ctx) {
    var ui = ctx.ui;
    var N = 8;
    var pool = [], cur = null, typed = '', score = 0, n = 0;
    var keys = [], tip = '', done = false, checked = false;

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    function buildKeys(w) {
      var target = w.replace(/[^a-zA-Z]/g, '').toLowerCase();
      var letters = [];
      for (var i = 0; i < target.length; i++) {
        if (letters.indexOf(target[i]) < 0) letters.push(target[i]);
      }
      var extra = 'aeioustnrhlcdmpbfgwy'.split('');
      var guard = 0;
      while (letters.length < Math.min(10, target.length + 3) && guard++ < 60) {
        var x = extra[Math.floor(Math.random() * extra.length)];
        if (letters.indexOf(x) < 0) letters.push(x);
      }
      keys = shuffle(letters);
    }

    function next() {
      if (n >= N) {
        done = true;
        ctx.finish('拼写完成 ' + n + ' 词，得分 ' + score);
        return;
      }
      if (!pool.length) pool = shuffle(ctx.dict.slice());
      cur = pool.shift();
      typed = ''; checked = false; tip = '';
      buildKeys(cur.n);
    }

    function check() {
      checked = true;
      var ok = typed.toLowerCase() === cur.n.replace(/[^a-zA-Z]/g, '').toLowerCase();
      n++;
      if (ok) { score += 10; ctx.onResult(cur.n, true, 2); tip = '✓ 答对了'; }
      else { ctx.onResult(cur.n, false, 0); tip = '✗ 答案：' + cur.n; }
      setTimeout(function () { next(); ctx.redraw(); }, ok ? 700 : 1500);
    }

    function draw() {
      var A = LG.art;
      ui.text('拼写 · 已答 ' + n + '/' + N + '　得分 ' + score, ui.W / 2, 140, 16, '#eef3f9');
      if (done) {
        A.panel(36, 250, 318, 350, { r: 24 });
        A.panda(195, 318, .78);
        ui.text('拼写完成', ui.W / 2, 406, 26, '#eef3f9');
        ui.text(n + ' 词　得分 ' + score, ui.W / 2, 444, 18, '#ffc857');
        A.action('__again', '再来一局', 56, 496, 128, 46);
        ui.button('__home', '返回大厅', 206, 496, 128, 46, { size: 16, bg: '#222c38' });
        return;
      }
      if (!cur) return;
      A.panel(24, 180, ui.W - 48, 190, { r: 22 });
      A.panda(340, 214, .34, { shadow: false });
      ui.text(cur.t, ui.W / 2, 225, 24, '#eef3f9');
      if (cur.p) ui.text('/' + cur.p + '/', ui.W / 2, 265, 14, '#8794a7');
      var target = cur.n.replace(/[^a-zA-Z]/g, '').toLowerCase();
      var slots = [];
      for (var i = 0; i < target.length; i++) slots.push(typed[i] || '_');
      ui.text(slots.join(' '), ui.W / 2, 320, 26, '#1d242e');
      if (tip) ui.text(tip, ui.W / 2, 350, 15, checked ? (tip.charAt(0) === '✓' ? '#1d242e' : '#ffc857') : '#ffc857');

      for (var k = 0; k < keys.length; k++) {
        var col = k % 5, row = Math.floor(k / 5);
        ui.button('k' + k, keys[k], 30 + col * 68, 400 + row * 82, 58, 68,
          { bg: '#222c38', size: 24 });
      }
      ui.button('del', '删一个', 40, 600, 140, 60, { bg: '#ffc857', size: 16 });
      ui.button('skip', '跳过', 210, 600, 140, 60, { bg: '#8794a7', size: 16 });
    }

    function onTouch(id) {
      if (done || checked) return;
      if (id.indexOf('k') === 0) {
        if (typed.length >= cur.n.replace(/[^a-zA-Z]/g, '').length) return;
        typed += keys[parseInt(id.slice(1), 10)];
        if (typed.length === cur.n.replace(/[^a-zA-Z]/g, '').length) check();
        ctx.redraw();
      } else if (id === 'del') {
        typed = typed.slice(0, -1); ctx.redraw();
      } else if (id === 'skip') {
        ctx.onResult(cur.n, false, 0);
        n++;
        next(); ctx.redraw();
      }
    }

    next();
    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
