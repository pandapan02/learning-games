/* 玩法 5：词块拼装（Canvas 版）
   逻辑照搬 reference/web-games/build.js：
   固定 12 个可拆词，只出词库里有的（当前湘鲁版命中 8 个）；
   前缀+词根+后缀三槽，点词块填入，拼对弹出词源小知识。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'build',
  name: '拼装',
  mount: function (ctx) {
    var ui = ctx.ui;
    var ALL = [
      { pre: '', root: 'play', suf: 'ground', w: 'playground', t: '操场',
        egg: 'play（玩）+ ground（场地）= 操场。还有 background、underground。' },
      { pre: '', root: 'class', suf: 'room', w: 'classroom', t: '教室',
        egg: '英语里很多场所是「用途 + room」：bedroom、bathroom。' },
      { pre: '', root: 'care', suf: 'ful', w: 'careful', t: '小心的',
        egg: '-ful 是 full 的弱化，意思是「装满…的」。careful = 装满 care 的。' },
      { pre: '', root: 'care', suf: 'less', w: 'careless', t: '不小心的',
        egg: 'careful 和 careless 只差一个后缀，意思正好相反。' },
      { pre: '', root: 'safe', suf: 'ty', w: 'safety', t: '安全（名词）',
        egg: '-ty 把形容词「安全的」变成名词「安全」这件事本身。' },
      { pre: 'un', root: 'safe', suf: '', w: 'unsafe', t: '不安全的',
        egg: 'un- 是古英语否定前缀，和 not 同源。' },
      { pre: '', root: 'teach', suf: 'er', w: 'teacher', t: '老师',
        egg: '-er 是「做这件事的人」：teach→teacher、farm→farmer。' },
      { pre: '', root: 'wind', suf: 'y', w: 'windy', t: '刮风的',
        egg: '-y 是「有…性质的」，天气词几乎全走这个套路。' },
      { pre: '', root: 'rain', suf: 'y', w: 'rainy', t: '下雨的',
        egg: 'wind+y=windy，rain+y=rainy。一个后缀管一整类天气词。' },
      { pre: 're', root: 'play', suf: '', w: 'replay', t: '重播',
        egg: 're- 来自拉丁语，意思 again / back。' },
      { pre: '', root: 'window', suf: '', w: 'window', t: '窗户',
        egg: 'window 来自古北欧语 vindauga：vindr（风）+ auga（眼）——「风眼」。' },
      { pre: '', root: 'street', suf: '', w: 'street', t: '街道',
        egg: 'street 来自拉丁语 strata ——「被铺平的路」，罗马人修的石板路。' }
    ];

    var names = {};
    ctx.dict.forEach(function (w) { names[w.n.toLowerCase()] = 1; });
    var set = ALL.filter(function (s) { return names[s.w.toLowerCase()]; });

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    if (!set.length) {
      return {
        draw: function () {
          ui.text('拼装', ui.W / 2, 300, 32, '#1d242e');
          ui.text('当前词库没有可拆的词', ui.W / 2, 360, 18, '#8794a7');
          ui.text('换 Unit 6 试试（有 careful / safety）', ui.W / 2, 400, 14, '#8794a7');
        },
        onTouch: function () {}, destroy: function () {}
      };
    }

    var queue = shuffle(set.slice());
    var cur = null, sel = {}, blocks = [], revealed = false, tip = '';

    function next() {
      if (!queue.length) { queue = shuffle(set.slice()); }
      cur = queue.shift();
      sel = { pre: null, root: null, suf: null };
      revealed = false; tip = '';
      var pool = [], seen = {};
      function push(k, v) {
        var key = k + ':' + v;
        if (seen[key]) return;
        seen[key] = 1; pool.push({ k: k, v: v });
      }
      ['pre', 'root', 'suf'].forEach(function (k) { if (cur[k]) push(k, cur[k]); });
      push('pre', cur.pre ? 're' : 'un');
      set.filter(function (b) { return b.root !== cur.root; }).slice(0, 3)
        .forEach(function (b) { push('root', b.root); });
      set.filter(function (b) { return b.suf && b.suf !== cur.suf; }).slice(0, 2)
        .forEach(function (b) { push('suf', b.suf); });
      blocks = shuffle(pool);
    }

    function label(p) {
      return p.k === 'pre' ? p.v + '-' : p.k === 'suf' ? '-' + p.v : p.v;
    }

    function draw() {
      var A = LG.art;
      ui.text('拼装 · 剩下 ' + queue.length + ' 个词', ui.W / 2, 140, 16, '#eef3f9');
      if (!cur) return;
      ui.text('拼出：' + cur.t, ui.W / 2, 190, 22, '#ffc857');

      var labs = [['pre', '前缀'], ['root', '词根'], ['suf', '后缀']];
      labs.forEach(function (pair, i) {
        var k = pair[0];
        var x = 30 + i * 112;
        var val = cur[k] ? (sel[k] ? label({ k: k, v: sel[k] }) : '?') : '无';
        A.panel(x, 230, 100, 80, { r: 14, shadow: false, fill: revealed ? '#2c3646' : '#1d242e' });
        ui.text(pair[1], x + 50, 252, 12, '#8794a7');
        ui.text(val, x + 50, 286, 18, '#eef3f9');
      });

      if (!revealed) {
        for (var i = 0; i < blocks.length; i++) {
          var b = blocks[i];
          var col = i % 3, row = Math.floor(i / 3);
          var used = sel[b.k] === b.v;
          ui.button('b' + i, label(b), 30 + col * 112, 340 + row * 78, 100, 64, {
            bg: used ? '#ffc857' : (b.k === 'pre' ? '#1d242e' : b.k === 'root' ? '#222c38' : '#8794a7'),
            size: 17
          });
        }
      } else {
        A.panel(24, 340, ui.W - 48, 300, { r: 22 });
        A.panda(332, 376, .34, { shadow: false });
        ui.text(cur.w, ui.W / 2, 380, 30, '#eef3f9');
        ui.text('/' + cur.p + '/  ' + cur.t, ui.W / 2, 420, 15, '#8794a7');
        var line = '', lines = [], words = cur.egg.split('');
        // 简单折行：按 22 字切
        for (var j = 0; j < words.length; j++) {
          line += words[j];
          if (line.length >= 22) { lines.push(line); line = ''; }
        }
        if (line) lines.push(line);
        lines.slice(0, 6).forEach(function (ln, idx) {
          ui.text(ln, ui.W / 2, 462 + idx * 26, 14, '#eef3f9');
        });
        ui.button('nxt', '下一个', 125, 630, 140, 58, { bg: '#1d242e', size: 18 });
      }
      if (tip) ui.text(tip, ui.W / 2, 700, 15, '#ffc857');
    }

    function pick(p) {
      if (!cur[p.k] || revealed) return;
      sel[p.k] = p.v;
      var done = ['pre', 'root', 'suf'].every(function (k) { return !cur[k] || sel[k]; });
      if (!done) return;
      var ok = cur.pre === (sel.pre || '') && cur.root === sel.root && cur.suf === (sel.suf || '');
      ctx.onResult(cur.w, ok, ok ? 2 : 0);
      if (ok) {
        revealed = true;
        ctx.finish('拼对了：' + cur.w);
      } else {
        tip = '不对，再试一次';
        sel = { pre: null, root: null, suf: null };
        setTimeout(function () { tip = ''; ctx.redraw(); }, 700);
      }
      ctx.redraw();
    }

    function onTouch(id) {
      if (id === 'nxt') { next(); ctx.redraw(); return; }
      if (id.indexOf('b') === 0) pick(blocks[parseInt(id.slice(1), 10)]);
    }

    next();
    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
