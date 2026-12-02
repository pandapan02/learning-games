/* ══════════ 玩法 3：词块拼装 ══════════ */
LG.register({
  id: 'build',
  kind: 'word',   // 拼装，拖着配词块，没有失败
  name: '拼装', icon: '🧩',
  goal: '看到一个新词，能拆出它的前缀/词根/后缀，猜出大概意思',
  subjects: ['en'],  desc: '点词块，拼成上面的意思。拼对弹出这个词的来历',
  mount: function (root, ctx) {
    LG.rankLevel = '';   /* 这个玩法不上榜 */
    var ALL_SET = [
      { pre: '', root: 'play', suf: 'ground', w: 'playground', t: '操场', p: 'ˈpleɪɡraʊnd',
        egg: '<b>play</b>（玩）+ <b>ground</b>（场地）= 操场。同样结构的还有 background、underground。' },
      { pre: '', root: 'class', suf: 'room', w: 'classroom', t: '教室', p: 'ˈklæsruːm',
        egg: '<b>class</b>（班级）+ <b>room</b>（房间）= 教室。英语里很多场所名都是「用途 + room」：bedroom、bathroom。' },
      { pre: '', root: 'care', suf: 'ful', w: 'careful', t: '小心的', p: 'ˈkeəfl',
        egg: '<b>-ful</b> 是 full 的弱化，意思是「装满…的」。careful = 装满 care 的。' },
      { pre: '', root: 'care', suf: 'less', w: 'careless', t: '不小心的', p: 'ˈkeələs',
        egg: 'careful（小心的）和 careless（不小心的）只差一个后缀，意思正好相反。' },
      { pre: '', root: 'safe', suf: 'ty', w: 'safety', t: '安全（名词）', p: 'ˈseɪfti',
        egg: '<b>-ty</b> 把形容词「安全的」变成名词「安全」这件事本身。' },
      { pre: 'un', root: 'safe', suf: '', w: 'unsafe', t: '不安全的', p: 'ʌnˈseɪf',
        egg: '<b>un-</b> 是古英语否定前缀，和 not 同源。' },
      { pre: '', root: 'teach', suf: 'er', w: 'teacher', t: '老师', p: 'ˈtiːtʃə',
        egg: '<b>-er</b> 是「做这件事的人」：teach→teacher、farm→farmer。' },
      { pre: '', root: 'wind', suf: 'y', w: 'windy', t: '刮风的', p: 'ˈwɪndi',
        egg: '<b>-y</b> 是「有…性质的」，天气词几乎全走这个套路。' },
      { pre: '', root: 'rain', suf: 'y', w: 'rainy', t: '下雨的', p: 'ˈreɪni',
        egg: 'wind+y=windy，rain+y=rainy。一个后缀管一整类天气词。' },
      { pre: 're', root: 'play', suf: '', w: 'replay', t: '重播', p: 'ˈriːpleɪ',
        egg: '<b>re-</b> 来自拉丁语，意思 again / back。' },
      { pre: '', root: 'window', suf: '', w: 'window', t: '窗户', p: 'ˈwɪndəʊ',
        egg: '<b>window</b> 来自古北欧语 vindauga：vindr（风）+ auga（眼）——「风眼」。' },
      { pre: '', root: 'street', suf: '', w: 'street', t: '街道', p: 'striːt',
        egg: '<b>street</b> 来自拉丁语 strata ——「被铺平的路」，罗马人修的石板路。' }
    ];

    /* 只出当前词库里有的可拆词；一个都没有就提示 */
    var dictNames = (ctx.dict || []).map(function (w) { return w.name.toLowerCase(); });
    var SET = ALL_SET.filter(function (s) { return dictNames.indexOf(s.w.toLowerCase()) >= 0; });
    /* 洗一遍，逐个出，不重复 */
    var buildQueue = SET.slice();
    for (var q = buildQueue.length - 1; q > 0; q--) {
      var r2 = Math.random() * (q + 1) | 0;
      var t2 = buildQueue[q]; buildQueue[q] = buildQueue[r2]; buildQueue[r2] = t2;
    }
    var buildLeft = buildQueue.length;

    if (!SET.length) {
      root.innerHTML = '<div class="lgBox"><div class="lgWord" style="font-size:6vmin">这个词库</div>' +
        '<div class="lgPh">还没有可拆的词</div>' +
        '<div class="lgTip">拼装只出能拆成「前缀+词根+后缀」的词。<br>' +
        '换成 Unit 6（有 careful / safety）试试。</div></div>';
      return { destroy: function () {} };
    }
    var cur = null, sel = { pre: null, root: null, suf: null };

    root.innerHTML =
      '<div id="bTip" class="lgTip"></div>' +
      '<div id="bSlots" class="lgSlots">' +
        '<div class="lgSlot p" data-k="pre"><span class="lab">前缀</span><span class="v">·</span></div>' +
        '<div class="lgSlot r" data-k="root"><span class="lab">词根</span><span class="v">·</span></div>' +
        '<div class="lgSlot s" data-k="suf"><span class="lab">后缀</span><span class="v">·</span></div>' +
      '</div>' +
      '<div id="bPool" class="lgPool"></div>' +
      '<div id="bEgg" class="lgEgg"></div>';

    function next() {
      if (!buildQueue.length) {
        /* 一轮出完了：重新洗，但先结算 */
        return ctx.finish('这一轮拼完了 ' + buildLeft + ' 个词');
      }
      cur = buildQueue.shift();
      sel = { pre: null, root: null, suf: null };
      root.querySelector('#bTip').textContent = '拼出：' + cur.t;
      root.querySelector('#bEgg').classList.remove('on');
      root.querySelector('#bEgg').innerHTML = '';

      Array.from(root.querySelectorAll('.lgSlot')).forEach(function (s) {
        var k = s.dataset.k;
        s.className = 'lgSlot ' + (k === 'pre' ? 'p' : k === 'root' ? 'r' : 's');
        s.querySelector('.v').textContent = cur[k] ? '?' : '无';
        if (!cur[k]) s.classList.add('filled');
      });

      var pool = [], seen = {};
      var push = function (k, v) {
        var key = k + ':' + v;
        if (seen[key]) return;
        seen[key] = 1;
        pool.push({ k: k, v: v });
      };
      ['pre', 'root', 'suf'].forEach(function (k) { if (cur[k]) push(k, cur[k]); });
      push('pre', cur.pre ? 're' : 'un');
      SET.filter(function (b) { return b.root !== cur.root; }).slice(0, 3)
        .forEach(function (b) { push('root', b.root); });
      SET.filter(function (b) { return b.suf && b.suf !== cur.suf; }).slice(0, 2)
        .forEach(function (b) { push('suf', b.suf); });
      pool.sort(function () { return Math.random() - 0.5; });

      var box = root.querySelector('#bPool');
      box.innerHTML = '';
      pool.forEach(function (p) {
        var d = document.createElement('div');
        d.className = 'lgBlk ' + (p.k === 'pre' ? 'p' : p.k === 'root' ? 'r' : 's');
        d.textContent = p.k === 'pre' ? p.v + '-' : p.k === 'suf' ? '-' + p.v : p.v;
        d.dataset.k = p.k; d.dataset.v = p.v;
        d.onclick = function () { pick(d, p); };
        box.appendChild(d);
      });
    }

    function pick(el, p) {
      if (!cur[p.k]) return;
      sel[p.k] = p.v;
      Array.from(root.querySelectorAll('.lgBlk.used')).forEach(function (o) {
        if (o.dataset.k === p.k) o.classList.remove('used');
      });
      el.classList.add('used');
      var slot = root.querySelector('.lgSlot[data-k="' + p.k + '"]');
      slot.classList.add('filled');
      slot.querySelector('.v').textContent = p.k === 'pre' ? p.v + '-' : p.k === 'suf' ? '-' + p.v : p.v;

      var done = ['pre', 'root', 'suf'].every(function (k) { return !cur[k] || sel[k]; });
      if (!done) return;

      var ok = cur.pre === (sel.pre || '') && cur.root === sel.root && cur.suf === (sel.suf || '');
      if (ok) {
        Array.from(root.querySelectorAll('.lgSlot')).forEach(function (s) { s.classList.add('ok3'); });
        ctx.onResult(cur.w, true);
        var egg = root.querySelector('#bEgg');
        egg.innerHTML = '<div class="ew">' + cur.w + '</div>' +
          '<div class="ep">/' + cur.p + '/</div>' +
          '<div class="et"><b>' + cur.t + '</b><br>' + cur.egg + '</div>' +
          '<div class="lgAct show" style="margin-top:2vmin">下一个</div>';
        egg.classList.add('on');
        egg.querySelector('.lgAct').onclick = next;
      } else {
        ctx.onResult(cur.w, false);
        setTimeout(function () {
          Array.from(root.querySelectorAll('.lgSlot')).forEach(function (s) {
            var k = s.dataset.k;
            s.className = 'lgSlot ' + (k === 'pre' ? 'p' : k === 'root' ? 'r' : 's');
            s.querySelector('.v').textContent = cur[k] ? '?' : '无';
            if (!cur[k]) s.classList.add('filled');
          });
          sel = { pre: null, root: null, suf: null };
          Array.from(root.querySelectorAll('.lgBlk.used')).forEach(function (o) { o.classList.remove('used'); });
        }, 500);
      }
    }

    next();
    return { destroy: function () {} };
  }
});
