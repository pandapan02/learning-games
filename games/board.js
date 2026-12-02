/* ══════════ 玩法：学习大富翁 ══════════
   10 格蛇形棋盘，从学校走到家。
   掷骰子 1—3 步 → 走到格子 → 拼出那个词 → 答对占地加分。

   为什么它算游戏（不是练习册）：
     学生脑子里想的是「这格是谁的」，答题是推进博弈的手段。
     有运气（骰子）、有地盘（占地）、有反超（走对方的地盘要交分）。

   场地和单元对应（词库有 unit 字段时自动匹配）：
     Unit 4  校园    教室 / 图书馆 / 餐厅 / 操场
     Unit 5  公园    公园 / 湖边 / 博物馆
     Unit 6  交通    十字路口 / 街道 / 家
*/
LG.register({
  id: 'board',
  kind: 'game',   // 掷骰子走格子，比谁占地多
  name: '🎲 单词大富翁',
  goal: '一圈走完，占的地比对手多；拼错的词不超过 3 个',
  desc: '掷骰子走格子，拼出那个单词就能占下这块地',
  subjects: ['en', 'zh', 'math'],

  mount: function (root, ctx) {
    LG.rankLevel = '';   /* 这个玩法不上榜 */
    var DICE = 3;                 /* 骰子 1—3 步 */
    var COLORS = ['#ff6b6b', '#5bb8ff'];
    var NAMES = ['红队', '蓝队'];

    /* 图标池：按场地类型循环复用，不绑定具体词 */
    var ICONS = ['🏫', '📚', '🍚', '🏃', '🌳', '🏞️', '🏛️', '🚦', '🛣️', '🏠',
                 '🚸', '🛑', '⚠️', '💺', '🎒', '✏️', '🔔', '☂️', '🌤️', '🚌'];

    /* 格子数 = 词库词数；每格一个词 */
    var SPOTS = [];
    var LAST = 0;


    var pos = [0, 0], owned = {}, turn = 0;
    /* 不比分数，比占地数 */
    function countOf(p) {
      var c = 0;
      Object.keys(owned).forEach(function (k) { if (owned[k] === p) c++; });
      return c;
    }
    var rolling = false, phase = 'roll';   /* roll | answer | over */
    var cur = null, typed = '', answered = false;
    var round = 0, wrongWords = [];

    root.innerHTML =
      '<div style="display:flex;flex-direction:column;height:100%;width:100%;gap:1.2vmin">' +
        /* 比分 */
        '<div style="display:flex;align-items:center;justify-content:center;gap:2.4vmin;' +
          'font-size:3.2vmin;font-weight:900;flex:0 0 auto">' +
          '<span id="bdS0" style="color:#ff6b6b">红队 0</span>' +
          '<span id="bdTurn" style="font-size:2.4vmin;color:#8794a7">轮到红队</span>' +
          '<span id="bdS1" style="color:#5bb8ff">蓝队 0</span>' +
        '</div>' +
        /* 棋盘：按词数生成，可滚动 */
        '<div id="bdBoard" style="flex:1 1 auto;display:grid;' +
          'grid-template-columns:repeat(auto-fill,minmax(15vmin,1fr));' +
          'gap:.9vmin;overflow-y:auto;align-content:start;min-height:0"></div>' +
        /* 出题区 */
        '<div id="bdQ" style="flex:0 0 auto;display:flex;flex-direction:column;' +
          'align-items:center;justify-content:center;gap:1vmin;min-height:32vh;' +
          'overflow:hidden"></div>' +
        /* 骰子 / 提示 */
        '<div id="bdFoot" style="flex:0 0 auto;height:13vmin;display:flex;' +
          'align-items:center;justify-content:center;gap:2vmin"></div>' +
      '</div>';

    /* ══════ 棋盘 ══════ */
    /* DOM 顺序：第 1 行 0-4，第 2 行视觉左→右 是 9-5 */
    var domOrder = [0, 1, 2, 3, 4, 9, 8, 7, 6, 5];

    function buildBoard() {
      var box = document.getElementById('bdBoard');
      box.innerHTML = '';
      var all = ctx.dict || [];
      if (!all.length) {
        /* 词库还在异步加载，等一下再建 */
        box.innerHTML = '<div style="padding:3vmin;color:#8794a7;font-size:2.6vmin">' +
          '词库加载中…</div>';
        var tries = 0;
        var iv = setInterval(function () {
          if ((ctx.dict || []).length || ++tries > 12) {
            clearInterval(iv);
            buildBoard();
          }
        }, 400);
        return;
      }

      /* 一次取 10—20 格；优先取还没掌握的词（lv 低的） */
      var n = Math.min(all.length, 10 + (Math.random() * 11 | 0));
      var srs = {};
      try { srs = ctx.srs ? ctx.srs.all() : {}; } catch (e) { srs = {}; }
      var ranked = all.slice().sort(function (a, b) {
        var la = (srs[a.name] && srs[a.name].lv) || 0;
        var lb = (srs[b.name] && srs[b.name].lv) || 0;
        return la - lb;
      });
      var dict = ranked.slice(0, n);
      /* 抽出来的顺序打乱，不然老是那几个词在前面 */
      for (var k = dict.length - 1; k > 0; k--) {
        var jj = Math.random() * (k + 1) | 0;
        var tt = dict[k]; dict[k] = dict[jj]; dict[jj] = tt;
      }

      SPOTS = dict.map(function (w, i) {
        return {
          word: w,
          icon: ICONS[i % ICONS.length],
          label: ((w.trans && w.trans[0]) || w.name).slice(0, 6)
        };
      });
      LAST = SPOTS.length - 1;

      SPOTS.forEach(function (sp, idx) {
        var el = document.createElement('div');
        el.dataset.idx = idx;
        el.style.cssText = 'position:relative;display:flex;flex-direction:column;' +
          'align-items:center;justify-content:center;gap:.2vmin;border-radius:1.4vmin;' +
          'background:#141a22;border:2px solid #222c38;padding:.5vmin;text-align:center;' +
          'transition:.25s;min-height:13vmin';
        el.innerHTML =
          '<div style="font-size:3vmin;line-height:1">' + sp.icon + '</div>' +
          '<div style="font-size:2.1vmin;font-weight:800;color:#c3cedd;line-height:1.2">' +
          sp.label + '</div>' +
          '<div style="font-size:1.4vmin;color:#4a5563">' + (idx + 1) + '</div>' +
          '<div class="pins" style="position:absolute;bottom:.3vmin;display:flex;gap:.3vmin"></div>';
        box.appendChild(el);
      });
      paintPieces();
    }

    function cellOf(idx) {
      return document.querySelector('#bdBoard [data-idx="' + idx + '"]');
    }

    function paintPieces() {
      /* 清空所有权标记 */
      document.querySelectorAll('#bdBoard [data-idx]').forEach(function (el) {
        var o = owned[el.dataset.idx];
        if (o !== undefined) {
          el.style.background = o === 0 ? 'rgba(255,107,107,.16)' : 'rgba(91,184,255,.16)';
          el.style.borderColor = COLORS[o];
        } else {
          el.style.background = '#141a22';
          el.style.borderColor = '#222c38';
        }
        el.querySelector('.pins').innerHTML = '';
      });
      /* 放棋子 */
      [0, 1].forEach(function (p) {
        var c = cellOf(pos[p]);
        if (!c) return;
        var d = document.createElement('div');
        d.style.cssText = 'width:2.2vmin;height:2.2vmin;border-radius:50%;' +
          'background:' + COLORS[p] + ';box-shadow:0 0 1.4vmin ' + COLORS[p] +
          ';border:1.5px solid #0b1016';
        c.querySelector('.pins').appendChild(d);
      });
      document.getElementById('bdS0').textContent = '红队 ' + countOf(0) + ' 块';
      document.getElementById('bdS1').textContent = '蓝队 ' + countOf(1) + ' 块';
    }

    /* ══════ 掷骰子 ══════ */
    function showRoll() {
      phase = 'roll';
      cur = null; answered = false; typed = '';
      document.getElementById('bdTurn').textContent = '轮到' + NAMES[turn];
      document.getElementById('bdTurn').style.color = COLORS[turn];
      document.getElementById('bdQ').innerHTML =
        '<div style="font-size:3vmin;color:#8794a7;text-align:center">' +
        NAMES[turn] + ' 的地盘 ' + Object.keys(owned).filter(function (k) {
          return owned[k] === turn;
        }).length + ' 块</div>';
      document.getElementById('bdFoot').innerHTML =
        '<div id="bdBtn" style="font-size:4vmin;font-weight:900;padding:2vmin 7vmin;' +
        'border-radius:2vmin;background:' + COLORS[turn] + ';color:#0b1016">掷骰子</div>';
      document.getElementById('bdBtn').onclick = roll;
    }

    function roll() {
      if (rolling || phase !== 'roll') return;
      rolling = true;
      var btn = document.getElementById('bdBtn');
      btn.textContent = '…';
      var n = 1 + (Math.random() * DICE | 0);
      var n2 = n;
      var t = setInterval(function () {
        btn.textContent = (1 + (Math.random() * DICE | 0));
        if (--n2 <= 0) {
          clearInterval(t);
          btn.textContent = n;
          setTimeout(function () { move(n); }, 260);
        }
      }, 90);
    }

    function move(n) {
      rolling = false;
      var from = pos[turn];
      var to = from + n;
      if (to > LAST) to = LAST;
      pos[turn] = to;
      paintPieces();
      /* 走了几步显示 */
      document.getElementById('bdFoot').innerHTML =
        '<div style="font-size:2.8vmin;color:#8794a7">走了 ' + (to - from) + ' 步 → ' +
        SPOTS[to].label + '</div>';
      setTimeout(function () { land(to); }, 600);
    }

    /* ══════ 到格 → 出题 ══════ */
    /* 每格就是一个词，不需要抽词 */


    function land(idx) {
      var sp = SPOTS[idx];

      /* 终点：这轮结束 */
      if (idx === LAST) return roundOver();

      /* 走到对方地盘：不交分，直接出题抢回来 */
      /* 自己的地盘：跳过，不答 */      if (owned[idx] === turn) {
        toast('这是自己的地盘，直接过', COLORS[turn]);
        setTimeout(function () {
          turn = 1 - turn;
          showRoll();
        }, 800);
        return;
      }

      /* 中立格 / 起点：出题 */
      cur = sp.word;
      if (!cur) return roundOver();
      phase = 'answer';
      answered = false;
      typed = '';
      drawQuestion(sp);
    }

    function drawQuestion(sp) {
      var q = document.getElementById('bdQ');
      q.innerHTML =
        '<div style="font-size:2.4vmin;color:#8794a7">' + sp.icon + ' 第 ' +
          (pos[turn] + 1) + ' 格　' + NAMES[turn] + ' 拼出这个</div>' +
        '<div style="font-size:6vmin;font-weight:900;color:#ffc857;text-align:center;' +
          'line-height:1.25">' + ((cur.trans && cur.trans[0]) || cur.name) + '</div>' +
        '<div id="bdSlots" style="display:flex;gap:.8vmin;flex-wrap:wrap;justify-content:center;' +
          'margin-top:.6vmin"></div>' +
        '<div id="bdKeys" style="display:flex;gap:1vmin;flex-wrap:wrap;justify-content:center;' +
          'margin-top:1vmin"></div>';

      paintSlots();
      buildKeys();
      document.getElementById('bdFoot').innerHTML =
        '<div style="display:flex;align-items:center;gap:2.4vmin;font-size:2.6vmin">' +
          '<span id="bdDel" style="color:#ffb74d;text-decoration:underline">删一个</span>' +
          '<span id="bdSkip" style="color:#8794a7;text-decoration:underline">不会</span>' +
        '</div>';
      document.getElementById('bdDel').onclick = function () {
        typed = typed.slice(0, -1);
        paintSlots();
      };
      document.getElementById('bdSkip').onclick = function () {
        if (answered || phase !== 'answer') return;
        answered = true;
        if (wrongWords.indexOf(cur.name) < 0) wrongWords.push(cur.name);
        ctx.onResult(cur.name, false, 0);
        document.getElementById('bdQ').innerHTML =
          '<div style="font-size:3vmin;color:#8794a7;text-align:center">不会，跳过</div>' +
          '<div style="font-size:5.4vmin;font-weight:900;color:#3ddc97;text-align:center">' +
          cur.name + '</div>' +
          '<div style="font-size:2.8vmin;color:#8794a7;text-align:center">' +
          ((cur.trans && cur.trans[0]) || '') + '</div>';
        setTimeout(function () {
          turn = 1 - turn;
          showRoll();
        }, 1500);
      };
    }

    function paintSlots() {
      var box = document.getElementById('bdSlots');
      if (!box || !cur) return;
      box.innerHTML = '';
      cur.name.replace(/ /g, '').split('').forEach(function (ch, i) {
        var d = document.createElement('div');
        var sh = typed[i] || '';
        /* 拼的过程中不打红绿，统一用中性色；拼完才判色 */
        d.textContent = sh || (ch === ' ' ? ' ' : '_');
        d.style.cssText = 'min-width:4vmin;padding:.7vmin .35vmin;border-bottom:2.5px solid ' +
          (sh ? '#8fa3ba' : '#3a4a5e') + ';font-size:4vmin;font-weight:900;' +
          'text-align:center;color:' + (sh ? '#eef3f9' : '#5c6675');
        box.appendChild(d);
      });
    }

    function buildKeys() {
      var letters = [];
      cur.name.toLowerCase().replace(/ /g, '').split('').forEach(function (c) {
        if (c !== ' ' && letters.indexOf(c) < 0) letters.push(c);
      });
      var extra = 'aeioustnrhlcdmpbfgwy'.split('');
      var guard = 0;
      while (letters.length < Math.min(10, cur.name.replace(/ /g, '').length + 3) && guard++ < 40) {
        var x = extra[Math.random() * extra.length | 0];
        if (letters.indexOf(x) < 0) letters.push(x);
      }
      for (var i = letters.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = letters[i]; letters[i] = letters[j]; letters[j] = t;
      }
      var box = document.getElementById('bdKeys');
      box.innerHTML = '';
      letters.forEach(function (c) {
        var k = document.createElement('div');
        k.textContent = c;
        k.style.cssText = 'min-width:7vmin;height:7vmin;display:flex;align-items:center;' +
          'justify-content:center;border-radius:1.2vmin;background:#1d242e;' +
          'border:1.5px solid #222c38;font-size:3.4vmin;font-weight:900';
        k.onclick = function () { typeChar(c); };
        box.appendChild(k);
      });
    }

    function typeChar(c) {
      if (answered || phase !== 'answer' || !cur) return;
      if (typed.length >= cur.name.replace(/ /g, '').length) return;
      typed += c;
      paintSlots();
      if (typed.length === cur.name.replace(/ /g, '').length) judge();
    }

    function judge() {
      answered = true;
      var ok = typed.toLowerCase().replace(/ /g, '') === cur.name.toLowerCase().replace(/ /g, '');
      var sp = SPOTS[pos[turn]];

      /* 拼完一次性上色：对的绿，错的整词标红 */
      var slots = document.querySelectorAll('#bdSlots > div');
      cur.name.replace(/ /g, '').split('').forEach(function (ch, i) {
        var el = slots[i];
        if (!el) return;
        var sh = (typed[i] || '').toLowerCase();
        var good = ok || sh === ch.toLowerCase();
        el.style.borderBottomColor = good ? '#3ddc97' : '#ff5c6c';
        el.style.color = good ? '#3ddc97' : '#ff5c6c';
      });

      if (ok) {
        var wasOther = owned[pos[turn]] !== undefined && owned[pos[turn]] !== turn;
        owned[pos[turn]] = turn;
        ctx.onResult(cur.name, true, 2);
        toast(wasOther ? '抢过来了！' : '这块地归你', COLORS[turn]);
        paintPieces();
        setTimeout(function () {
          turn = 1 - turn;
          showRoll();
        }, 900);
      } else {
        if (wrongWords.indexOf(cur.name) < 0) wrongWords.push(cur.name);
        ctx.onResult(cur.name, false, 0);
        document.getElementById('bdQ').innerHTML =
          '<div style="font-size:3.2vmin;color:#ff5c6c;text-align:center">拼错了</div>' +
          '<div style="font-size:5vmin;font-weight:900;color:#3ddc97;text-align:center">' +
          cur.name + '</div>' +
          '<div style="font-size:2.6vmin;color:#8794a7;text-align:center">' +
          ((cur.trans && cur.trans[0]) || '') + '</div>';
        setTimeout(function () {
          turn = 1 - turn;
          showRoll();
        }, 2200);
      }
    }

    /* ══════ 结算 ══════ */
    function roundOver() {
      phase = 'over';
      var c0 = countOf(0), c1 = countOf(1);
      var winner = c0 === c1 ? '平局' : (c0 > c1 ? '红队占领最多' : '蓝队占领最多');
      document.getElementById('bdQ').innerHTML =
        '<div style="font-size:5.6vmin;font-weight:900;color:#ffc857;text-align:center">' +
        winner + '</div>' +
        '<div style="font-size:7vmin;font-weight:900;margin-top:1vmin;text-align:center">' +
        '<span style="color:#ff6b6b">' + c0 + '</span>' +
        '<span style="color:#8794a7;font-size:4vmin"> 块 : </span>' +
        '<span style="color:#5bb8ff">' + c1 + '</span>' +
        '<span style="color:#8794a7;font-size:4vmin"> 块</span></div>';
      document.getElementById('bdFoot').innerHTML = '';
      ctx.finish(winner + '（' + c0 + ' : ' + c1 + ' 块地）');
    }

    /* ══════ 提示条 ══════ */
    function toast(text, color) {
      var d = document.createElement('div');
      d.textContent = text;
      d.style.cssText = 'position:fixed;left:50%;top:22%;transform:translate(-50%,-50%);' +
        'font-size:3.4vmin;font-weight:900;color:' + color + ';z-index:20;pointer-events:none;' +
        'background:rgba(8,11,17,.9);padding:1.4vmin 3vmin;border-radius:1.6vmin;' +
        'border:1.5px solid ' + color + ';transition:.3s';
      document.body.appendChild(d);
      setTimeout(function () { d.style.opacity = '0'; }, 800);
      setTimeout(function () { d.remove(); }, 1200);
    }

    buildBoard();
    showRoll();

    return { destroy: function () {} };
  }
});
