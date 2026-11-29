/* 学习游戏 · 壳：发现玩法、注入词库、记录结果 */
(function () {
  var LG = window.LG = window.LG || { games: [], dict: [], dictName: '', cur: null, subject: 'en', inst: null,
                                      stats: {}, store: {} };

  /* ── 注册（玩法模块调用） ── */
  LG.register = function (def) {
    if (!def || !def.id || typeof def.mount !== 'function') {
      console.warn('[LG] 无效玩法', def); return;
    }
    LG.games.push(def);
  };

  /* ── 存储 ── */
  LG.save = function (k, v) { try { LG.store[k] = v; localStorage.setItem('lg_' + k, JSON.stringify(v)); } catch (e) {} };
  LG.load = function (k, d) {
    if (k in LG.store) return LG.store[k];
    try { var s = localStorage.getItem('lg_' + k); return s ? JSON.parse(s) : d; } catch (e) { return d; }
  };

  /* ── SRS 引擎（所有玩法共用一套排期） ── */
  var DAY = 86400000;
  LG.srs = {
    all: function () { return LG.load('srs', {}); },
    get: function (w) { var a = LG.srs.all(); return a[w] || null; },
    intervalDays: function (lv) { return Math.min(180, Math.pow(1.9, Math.max(0, lv))); },
    /* grade: 0=不认识 1=模糊 2=认识 */
    grade: function (w, g) {
      var a = LG.srs.all();
      var c = a[w] || { lv: 0, due: 0, seen: 0, right: 0, wrong: 0 };
      c.seen = (c.seen || 0) + 1;
      var t = Date.now();
      if (g === 0) { c.lv = 0; c.wrong = (c.wrong || 0) + 1; c.due = t + 60000; }
      else if (g === 1) { c.lv = Math.max(1, c.lv || 1); c.right = (c.right || 0) + 1; c.due = t + LG.srs.intervalDays(c.lv) * 0.6 * DAY; }
      else { c.lv = (c.lv || 0) + 1; c.right = (c.right || 0) + 1; c.due = t + LG.srs.intervalDays(c.lv) * DAY; }
      a[w] = c;
      LG.save('srs', a);
      return c;
    },
    /* 今日队列：到期复习 + 新词，交错排 */
    queue: function (dict, newPerDay) {
      var a = LG.srs.all(), t = Date.now();
      var due = dict.filter(function (d) { return a[d.name] && a[d.name].due <= t; });
      var fresh = dict.filter(function (d) { return !a[d.name]; }).slice(0, newPerDay || 15);
      var q = [];
      for (var i = 0; i < Math.max(due.length, fresh.length); i++) {
        if (due[i]) q.push(due[i]);
        if (fresh[i]) q.push(fresh[i]);
      }
      return q;
    },
    stats: function () {
      var a = LG.srs.all(), seen = 0, master = 0, t = Date.now(), due = 0;
      for (var k in a) {
        seen++;
        if ((a[k].lv || 0) >= 5) master++;
        if (a[k].due <= t) due++;
      }
      return { seen: seen, master: master, due: due };
    }
  };


  /* ── 词库校验（导入前跑一遍，错在哪儿说清楚） ── */
  LG.validate = function (list) {
    var errs = [], warns = [];
    if (!Array.isArray(list)) return { ok: false, errs: ['不是数组'], warns: [] };
    if (!list.length) errs.push('词条为空');
    var seen = {};
    list.forEach(function (w, i) {
      var tag = '第 ' + (i + 1) + ' 条';
      if (!w || typeof w !== 'object') { errs.push(tag + '：不是对象'); return; }
      if (!w.name || typeof w.name !== 'string') errs.push(tag + '：缺 name');
      else if (!/^[A-Za-z]/.test(w.name)) errs.push(tag + '：name 不是英文开头（' + w.name + '）');
      else if (seen[w.name.toLowerCase()]) warns.push(tag + '：重复（' + w.name + '）');
      else seen[w.name.toLowerCase()] = 1;
      if (!Array.isArray(w.trans) || !w.trans.length) warns.push(tag + '：缺释义（' + (w.name || '?') + '）');
      if (!w.usphone && !w.ukphone) warns.push(tag + '：缺音标（' + (w.name || '?') + '）');
    });
    return { ok: errs.length === 0, errs: errs, warns: warns, count: list.length };
  };

  /* ── 词库统计（给老师看的） ── */
  LG.dictStats = function (list) {
    var st = { total: 0, withPhonetic: 0, withTags: 0, units: {}, byFirstLetter: {} };
    (list || []).forEach(function (w) {
      st.total++;
      if (w.usphone || w.ukphone) st.withPhonetic++;
      if (w.tags && w.tags.length) st.withTags++;
      if (w.unit) st.units[w.unit] = (st.units[w.unit] || 0) + 1;
      var c = (w.name || '?').charAt(0).toUpperCase();
      st.byFirstLetter[c] = (st.byFirstLetter[c] || 0) + 1;
    });
    return st;
  };

  /* ── 导出（给别的 App / 别的老师用） ── */
  LG.exportDict = function () {
    return JSON.stringify({
      schema: 'learn-game/dict@1',
      name: LG.dictName,
      version: 1,
      license: 'CC-BY-4.0',
      exportedAt: new Date().toISOString(),
      words: LG.dict
    }, null, 1);
  };


  /* ── 查词补全（AI 之外的本地兜底：3 万词的音标+释义库） ── */
  var LOOKUP = null, LOOKUP_LOADING = false, LOOKUP_WAIT = [];

  LG.loadLookup = function (cb) {
    if (LOOKUP) return cb(LOOKUP);
    LOOKUP_WAIT.push(cb);
    if (LOOKUP_LOADING) return;
    LOOKUP_LOADING = true;
    var xhr = new XMLHttpRequest();
    xhr.open('GET', './dict/_lookup.json', true);
    xhr.onload = function () {
      try { LOOKUP = JSON.parse(xhr.responseText); } catch (e) { LOOKUP = {}; }
      LOOKUP_WAIT.forEach(function (f) { f(LOOKUP); });
      LOOKUP_WAIT = [];
      LOOKUP_LOADING = false;
    };
    xhr.onerror = function () {
      LOOKUP = {};
      LOOKUP_WAIT.forEach(function (f) { f({}); });
      LOOKUP_WAIT = [];
      LOOKUP_LOADING = false;
    };
    xhr.send();
  };

  /* 给一批词补释义和音标。返回 { filled, missed: [word] } */

  var LOOKUP_FULL = null, FULL_LOADING = false, FULL_WAIT = [];
  LG.loadLookupFull = function (cb) {
    if (LOOKUP_FULL) return cb(LOOKUP_FULL);
    FULL_WAIT.push(cb);
    if (FULL_LOADING) return;
    FULL_LOADING = true;
    var xhr = new XMLHttpRequest();
    xhr.open('GET', './dict/_lookup-full.json', true);
    xhr.onload = function () {
      try { LOOKUP_FULL = JSON.parse(xhr.responseText); } catch (e) { LOOKUP_FULL = {}; }
      FULL_WAIT.forEach(function (f) { f(LOOKUP_FULL); });
      FULL_WAIT = []; FULL_LOADING = false;
    };
    xhr.onerror = function () {
      LOOKUP_FULL = {};
      FULL_WAIT.forEach(function (f) { f({}); });
      FULL_WAIT = []; FULL_LOADING = false;
    };
    xhr.send();
  };

  LG.enrich = function (list, lookup) {
    var filled = 0, missed = [];
    (list || []).forEach(function (w) {
      var k = (w.name || '').toLowerCase().trim();
      var hit = lookup && lookup[k];
      var did = false;
      if (hit) {
        if ((!w.trans || !w.trans.length) && hit.t) { w.trans = [hit.t]; did = true; }
        if (!w.usphone && !w.ukphone && hit.p) { w.usphone = hit.p; did = true; }
      }
      if (did) filled++;
      if (!w.trans || !w.trans.length) missed.push(w.name);
    });
    return { filled: filled, missed: missed };
  };


  /* ── 导入时的科目选择 ── */
  var pickSubj = 'en';
  (function bindSubj() {
    var box = document.getElementById('subjPick');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.classList || !t.classList.contains('subj')) return;
      pickSubj = t.dataset.s || 'en';
      Array.from(box.children).forEach(function (x) {
        x.classList.toggle('on', x === t);
      });
    });
  })();

  /* ══════ 本局统计 ══════ */
  LG.round = { total: 0, right: 0, wrong: [] };

  function resetRound() {
    LG.round = { total: 0, right: 0, wrong: [] };
  }
  function addRound(word, ok) {
    LG.round.total++;
    if (ok) LG.round.right++;
    else if (LG.round.wrong.indexOf(word) < 0) LG.round.wrong.push(word);
  }

  /* ══════ 结算层 ══════ */
  function showResult(winText) {
    var r = LG.round;
    var rate = r.total ? Math.round(r.right / r.total * 100) : 0;
    var box = document.getElementById('result');
    if (!box) return;

    document.getElementById('rsTitle').textContent =
      winText || (rate >= 70 ? '不错' : '再练练');
    /* 宠物成长 */
    if (r.total > 0 && typeof petCommit === 'function') {
      var petRes = petCommit();
      var pline = document.getElementById('rsPet');
      if (!pline) {
        pline = document.createElement('div');
        pline.id = 'rsPet';
        pline.style.cssText = 'margin-top:1.8vmin;font-size:3.2vmin;font-weight:900;' +
          'color:#ffc857;text-align:center';
        var pa = document.getElementById('rsSub');
        if (pa && pa.parentNode) pa.parentNode.insertBefore(pline, pa.nextSibling);
      }
      pline.innerHTML = (petRes.up ? '🎉 它长大了一点！' : '🌱 它又长了一点') +
        '<div style="font-size:2.5vmin;color:#8794a7;font-weight:600;margin-top:.5vmin">' +
        '+' + petRes.gain + ' 成长值　累计 ' + petRes.total + '　Lv' + petRes.level + '</div>';
      if (typeof paintPetBadge === 'function') paintPetBadge();
    }

    document.getElementById('rsSub').innerHTML =
      '共 ' + r.total + ' 题　答对 ' + r.right + ' 题（' + rate + '%）' +
      (LG.cur ? '<br><span style="font-size:2.6vmin">' + (LG.cur.name || '') + '</span>' : '');

    /* 只有「进阶 / 挑战」档上榜 */
    var lvName = LG.rankLevel || '';
    if (lvName === '进阶' || lvName === '挑战') {
      var rt = LG.load('_roundStart', 0);
      var sec = rt ? Math.round((Date.now() - rt) / 1000) : 0;
      var res = LG.submitRank({
        game: (LG.cur && LG.cur.name || '').replace(/^\S+\s/, ''),
        level: lvName,
        right: r.right,
        total: r.total,
        sec: sec
      });
      if (res.place > 0) {
        lastRow = res.row;
        var genBtn = document.getElementById('rsGen');
        if (genBtn) genBtn.style.display = 'inline-block';
        var cb = document.getElementById('rsCodeBox');
        if (cb) cb.style.display = 'none';
        var line = document.createElement('div');
        line.style.cssText = 'margin-top:2vmin;font-size:3.4vmin;font-weight:900;color:' +
          (res.place === 1 ? '#ffc857' : '#5bb8ff') + ';text-align:center';
        line.innerHTML = '🏆 ' + (res.place === 1 ? '第一名' : '第 ' + res.place + ' 名') +
          '<span style="color:#8794a7;font-size:2.6vmin;font-weight:600">' +
          ' / 共 ' + res.total + ' 条</span>';
        var anchor = document.getElementById('rsSub');
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(line, anchor.nextSibling);
      }
    }

    var wb = document.getElementById('rsWrongBox');
    var wl = document.getElementById('rsWrong');
    if (r.wrong.length) {
      wb.style.display = 'block';
      wl.innerHTML = r.wrong.slice(0, 12).map(function (w) {
        var item = null;
        for (var i = 0; i < LG.dict.length; i++) {
          if (LG.dict[i].name === w) { item = LG.dict[i]; break; }
        }
        var ans = item ? ((item.trans && item.trans[0]) || '') : '';
        return '<div style="padding:.6vmin 0;border-bottom:1px solid #1d2632">' +
          '<b style="color:#ff8fa0">' + w + '</b>' +
          '<span style="color:#8794a7"> = </span>' + ans + '</div>';
      }).join('');
    } else {
      wb.style.display = 'none';
    }
    box.classList.add('on');
  }

  /* ══════ 错题本 ══════ */
  LG.wrongBook = function () {
    var srs = LG.srs.all();
    var out = [];
    (LG.dict || []).forEach(function (w) {
      var c = srs[w.name];
      if (!c) return;
      /* 进错题本的条件：记错过，或还没背熟（lv < 2） */
      if ((c.wrong || 0) > 0 || (c.lv || 0) < 2) {
        out.push({
          word: w.name,
          ans: (w.trans && w.trans[0]) || '',
          lv: c.lv || 0,
          wrong: c.wrong || 0,
          right: c.right || 0,
          due: c.due || 0
        });
      }
    });
    /* 错得多的排前面 */
    out.sort(function (a, b) {
      if (b.wrong !== a.wrong) return b.wrong - a.wrong;
      return a.lv - b.lv;
    });
    return out;
  };

  function renderBook() {
    var list = LG.wrongBook();
    var st = document.getElementById('bookStat');
    var box = document.getElementById('bookList');
    if (!list.length) {
      st.textContent = '还没有错题。多玩几局就会自动收集。';
      box.innerHTML = '';
      return;
    }
    var hard = list.filter(function (x) { return x.wrong > 0; }).length;
    st.innerHTML = '共 <b style="color:#ff8fa0">' + list.length + '</b> 个待复习' +
      (hard ? '，其中 <b style="color:#ff8fa0">' + hard + '</b> 个答错过' : '');

    box.innerHTML = list.map(function (x) {
      var now = Date.now();
      var dueTxt = x.due <= now ? '现在就该复习' :
        Math.round((x.due - now) / 3600000) + ' 小时后';
      return '<div style="display:flex;align-items:center;gap:1.6vmin;padding:1.2vmin;' +
        'border-bottom:1px solid #1d2632">' +
        '<div style="flex:1"><b style="font-size:3.2vmin">' + x.word + '</b>' +
        '<div style="font-size:2.4vmin;color:#8794a7">' + x.ans + '</div></div>' +
        '<div style="font-size:2.2vmin;color:' + (x.wrong ? '#ff8fa0' : '#8794a7') + ';text-align:right">' +
        (x.wrong ? '错 ' + x.wrong + ' 次' : 'lv ' + x.lv) + '<br>' +
        '<span style="opacity:.7">' + dueTxt + '</span></div>' +
        '</div>';
    }).join('');
  }

  /* ══════ 成绩码：学生报给老师的一串字符 ══════
     格式：名字,答对/总题,用时秒,校验位
     例：小明,7/7,10,4f
     校验位 = 前四段的简单哈希，防手改分数（防不了专业破解，够用了） */
  function codeHash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) {
      h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(36).slice(-2);
  }

  LG.makeCode = function (row) {
    var body = row.name + ',' + row.right + '/' + row.total + ',' + row.sec;
    return body + ',' + codeHash(body);
  };

  LG.parseCode = function (line) {
    var t = (line || '').trim();
    if (!t) return null;
    var parts = t.split(',');
    if (parts.length < 4) return { err: '格式不对：' + t.slice(0, 20) };
    var name = parts[0].trim().slice(0, 8);
    var score = parts[1].trim();
    var sec = parseInt(parts[2], 10);
    var chk = parts[3].trim();
    var m = score.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (!m) return { err: '分数格式不对：' + score };
    var right = parseInt(m[1], 10), total = parseInt(m[2], 10);
    if (!name || !total || right > total) return { err: '数据不合法：' + t.slice(0, 20) };
    var body = name + ',' + right + '/' + total + ',' + (isNaN(sec) ? 0 : sec);
    if (codeHash(body) !== chk) return { err: '校验不过（分数可能被改过）：' + name };
    return {
      name: name, game: '导入', level: '',
      right: right, total: total,
      rate: Math.round(right / total * 100),
      sec: isNaN(sec) ? 0 : sec, at: Date.now()
    };
  };


  /* ══════ 宠物形象（纯 canvas 画，五级形态）══════ */
  var PET_STAGES = [
    { lv: 1, name: '一颗蛋', desc: '还不知道里面是什么' },
    { lv: 2, name: '破壳', desc: '有眼睛了' },
    { lv: 3, name: '小东西', desc: '会跳了' },
    { lv: 4, name: '半大的', desc: '眼睛会跟着你' },
    { lv: 5, name: '大只的', desc: '头顶有一小簇光' }
  ];

  function petStageOf(lv) {
    if (lv >= 5) return PET_STAGES[4];
    return PET_STAGES[Math.max(0, lv - 1)];
  }

  /* 按等级画：1 蛋 2 破壳 3 幼体 4 少年 5 成体 */
  function drawPet(cv, lv, t) {
    if (!cv) return;
    var g = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    var cx = W / 2, cy = H / 2;
    var bob = Math.sin(t / 500) * (H * 0.012);
    var unit = Math.min(W, H) / 100;

    /* 地面阴影 */
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.beginPath();
    g.ellipse(cx, cy + unit * 30, unit * (lv >= 4 ? 26 : 20), unit * 5, 0, 0, 6.284);
    g.fill();

    /* ↓↓↓ Lv1 蛋 ↓↓↓ */
    if (lv <= 1) {
      g.fillStyle = '#e8dcc0';
      g.beginPath();
      g.ellipse(cx, cy + bob, unit * 24, unit * 30, 0, 0, 6.284);
      g.fill();
      g.fillStyle = 'rgba(180,160,120,.45)';
      for (var i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(cx + Math.cos(i * 2.1) * unit * 13, cy + bob + Math.sin(i * 1.7) * unit * 17,
          unit * 2.6, 0, 6.284);
        g.fill();
      }
      return;
    }

    /* ↓↓↓ Lv2+ 身体（蛋壳裂开，露出小东西）↓↓↓ */
    var bodyR = unit * (lv >= 4 ? 26 : 21);
    var bodyGrad = g.createRadialGradient(cx - unit * 6, cy + bob - unit * 8, unit * 4, cx, cy + bob, bodyR * 1.3);
    if (lv >= 5) {
      bodyGrad.addColorStop(0, '#bfe9ff');
      bodyGrad.addColorStop(1, '#4a9fd8');
    } else if (lv >= 4) {
      bodyGrad.addColorStop(0, '#ffe9b8');
      bodyGrad.addColorStop(1, '#e8a63c');
    } else {
      bodyGrad.addColorStop(0, '#d8f5e5');
      bodyGrad.addColorStop(1, '#5bc99a');
    }
    g.fillStyle = bodyGrad;
    g.beginPath();
    g.arc(cx, cy + bob, bodyR, 0, 6.284);
    g.fill();

    /* Lv2：头顶还挂着半片蛋壳 */
    if (lv === 2) {
      g.fillStyle = '#e8dcc0';
      g.beginPath();
      g.moveTo(cx - unit * 18, cy + bob - bodyR + unit * 4);
      g.lineTo(cx - unit * 8, cy + bob - bodyR - unit * 10);
      g.lineTo(cx + unit * 4, cy + bob - bodyR - unit * 6);
      g.lineTo(cx + unit * 10, cy + bob - bodyR + unit * 5);
      g.closePath();
      g.fill();
    }

    /* 眼睛 */
    var eyeY = cy + bob - unit * 2;
    var eyeR = unit * (lv >= 4 ? 5 : 4.2);
    var look = Math.sin(t / 900) * unit * 2.4;
    [-1, 1].forEach(function (k) {
      g.fillStyle = '#1a2a20';
      g.beginPath();
      g.arc(cx + k * unit * 8 + look, eyeY, eyeR, 0, 6.284);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(cx + k * unit * 8 + look - eyeR * 0.3, eyeY - eyeR * 0.35, eyeR * 0.36, 0, 6.284);
      g.fill();
    });

    /* 嘴 */
    g.strokeStyle = '#1a2a20';
    g.lineWidth = Math.max(1.4, unit * 1.6);
    g.beginPath();
    g.arc(cx + look * 0.4, cy + bob + unit * 7, unit * 4.2, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();

    /* Lv4+：小手 */
    if (lv >= 4) {
      g.fillStyle = 'rgba(255,255,255,.28)';
      g.beginPath();
      g.ellipse(cx - bodyR - unit * 3, cy + bob + unit * 8, unit * 5, unit * 7, -0.3, 0, 6.284);
      g.fill();
      g.beginPath();
      g.ellipse(cx + bodyR + unit * 3, cy + bob + unit * 8, unit * 5, unit * 7, 0.3, 0, 6.284);
      g.fill();
    }

    /* Lv5：头顶一簇光（像鲸鱼喷水） */
    if (lv >= 5) {
      g.strokeStyle = 'rgba(191,233,255,.8)';
      g.lineWidth = Math.max(1.6, unit * 2);
      for (var k2 = -1; k2 <= 1; k2++) {
        g.beginPath();
        g.moveTo(cx + k2 * unit * 6, cy + bob - bodyR - unit * 2);
        g.quadraticCurveTo(cx + k2 * unit * 10, cy + bob - bodyR - unit * 12,
          cx + k2 * unit * 4, cy + bob - bodyR - unit * 16);
        g.stroke();
      }
    }
  }

  /* 顶栏徽标：小号 + 等级 */
  function paintPetBadge() {
    var cv = document.getElementById('petIcon');
    var lvEl = document.getElementById('petLv');
    if (lvEl) lvEl.textContent = 'Lv' + LG.petLevel();
    if (!cv) return;
    var lv = LG.petLevel();
    if (cv.dataset.lv != lv) {
      cv.dataset.lv = lv;
      drawPet(cv, lv, Date.now());
    }
  }

  /* 徽标轻微跳动一下（答对时） */
  function spinPetBadge() {
    var b = document.getElementById('petBadge');
    if (!b || !b.animate) return;
    b.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.18)' },
      { transform: 'scale(1)' }
    ], { duration: 260, easing: 'ease-out' });
  }

  /* 宠物面板 */
  function openPet() {
    var p = LG.pet();
    var lv = LG.petLevel();
    var st = petStageOf(lv);
    var cv = document.getElementById('petBig');
    if (cv) drawPet(cv, lv, Date.now());
    var nameEl = document.getElementById('petStage');
    if (nameEl) nameEl.textContent = st.name;
    var info = document.getElementById('petInfo');
    var next = LG.PET_LEVEL_STEP - (p.growth % LG.PET_LEVEL_STEP);
    if (info) info.innerHTML = st.desc + '<br>成长值 <b style="color:#ffc857">' + p.growth +
      '</b>　还差 ' + next + ' 升到 Lv' + (lv + 1);
    var bar = document.getElementById('petBar');
    if (bar) bar.style.width = Math.round((p.growth % LG.PET_LEVEL_STEP) / LG.PET_LEVEL_STEP * 100) + '%';
    var panel = document.getElementById('petPanel');
    if (panel) panel.classList.add('on');
  }

  (function bindPet() {
    var b = document.getElementById('petBadge');
    if (b) b.onclick = openPet;
    var c = document.getElementById('petClose');
    if (c) c.onclick = function () {
      document.getElementById('petPanel').classList.remove('on');
    };
    /* 徽标每 800ms 呼吸一下（只重画，不改数据） */
    setInterval(function () {
      var cv = document.getElementById('petIcon');
      if (!cv) return;
      var panel = document.getElementById('petPanel');
      if (panel && panel.classList.contains('on')) {
        drawPet(document.getElementById('petBig'), LG.petLevel(), Date.now());
      }
    }, 800);
    setTimeout(paintPetBadge, 600);
  })();

  /* ══════ 宠物成长值 ══════
     规则：只有「还没掌握的词」（srs lv < 3）答对才 +1
           已掌握的词答对 +0（避免刷熟悉的词）
           一局答对率 ≥80% 额外 +3
     每 20 成长值升一级。宠物不会掉级、不会饿死。 */
  LG.PET_LEVEL_STEP = 20;

  LG.pet = function () {
    return LG.load('pet', { growth: 0, born: Date.now(), lastSeen: Date.now() });
  };

  LG.petLevel = function () {
    return Math.floor(LG.pet().growth / LG.PET_LEVEL_STEP) + 1;
  };

  /* 这一局攒下的成长值（局内累计） */
  LG.petRound = 0;

  /* 答对时调用：返回 +1 或 0 */
  function petGain(word) {
    var srs = LG.srs.all();
    var c = srs[word];
    var lv = c ? (c.lv || 0) : 0;
    if (lv >= 3) return 0;          /* 已经掌握了，不再奖励 */
    LG.petRound++;
    return 1;
  }

  /* 一局结束：把局内的成长值存下来，返回 { gain, level, up } */
  function petCommit() {
    var p = LG.pet();
    var before = Math.floor(p.growth / LG.PET_LEVEL_STEP) + 1;
    var gain = LG.petRound;
    /* 达标加成 */
    if (LG.round.total >= 3 && LG.round.right / LG.round.total >= 0.8) gain += 3;
    p.growth += gain;
    p.lastSeen = Date.now();
    LG.save('pet', p);
    var after = Math.floor(p.growth / LG.PET_LEVEL_STEP) + 1;
    LG.petRound = 0;
    return { gain: gain, total: p.growth, level: after, up: after > before };
  }

  /* ══════ 本机排行榜 ══════ */
  LG.rankName = function () { return LG.load('rankName', ''); };
  LG.rankList = function () { return LG.load('rankList', []); };

  /* 提交一条成绩（只在「进阶 / 挑战」档调用） */
  LG.submitRank = function (info) {
    var name = LG.rankName() || '匿名';
    var list = LG.rankList();
    var row = {
      name: name,
      game: info.game || '',
      level: info.level || '',
      right: info.right || 0,
      total: info.total || 0,
      rate: info.total ? Math.round(info.right / info.total * 100) : 0,
      sec: Math.round(info.sec || 0),
      at: Date.now()
    };
    list.push(row);
    /* 排序：正确率高 → 答对多 → 用时短 */
    list.sort(function (a, b) {
      if (b.rate !== a.rate) return b.rate - a.rate;
      if (b.right !== a.right) return b.right - a.right;
      return a.sec - b.sec;
    });
    list = list.slice(0, 50);
    LG.save('rankList', list);
    var place = list.indexOf(row) + 1;
    return { place: place, total: list.length, row: row };
  };


  /* ══════ 结算页的成绩码按钮 ══════ */
  var lastRow = null;
  (function bindCodeBtn() {
    var gen = document.getElementById('rsGen');
    if (!gen) return;
    gen.onclick = function () {
      if (!lastRow) return;
      var code = LG.makeCode(lastRow);
      document.getElementById('rsCode').textContent = code;
      document.getElementById('rsCodeBox').style.display = 'block';
      gen.style.display = 'none';
    };
  })();

  /* ══════ 排行榜导入 ══════ */
  (function bindImport() {
    var btn = document.getElementById('rankDoImport');
    if (!btn) return;
    btn.onclick = function () {
      var ta = document.getElementById('rankImport');
      var msg = document.getElementById('rankMsg');
      var lines = (ta.value || '').split(/\r?\n/);
      var ok = 0, bad = [];
      var list = LG.rankList();
      lines.forEach(function (ln) {
        if (!ln.trim()) return;
        var r = LG.parseCode(ln);
        if (!r) return;
        if (r.err) { bad.push(r.err); return; }
        list.push(r);
        ok++;
      });
      list.sort(function (a, b) {
        if (b.rate !== a.rate) return b.rate - a.rate;
        if (b.right !== a.right) return b.right - a.right;
        return a.sec - b.sec;
      });
      LG.save('rankList', list.slice(0, 200));
      ta.value = '';
      msg.style.color = ok ? '#3ddc97' : '#ffb74d';
      msg.textContent = ok ? ('导入 ' + ok + ' 条') :
        (bad.length ? bad.slice(0, 2).join('；') : '没有可导入的行');
      renderRank();
    };
    var cl = document.getElementById('rankClear');
    if (cl) cl.onclick = function () {
      LG.save('rankList', []);
      document.getElementById('rankMsg').textContent = '已清空';
      renderRank();
    };
  })();

  function renderRank() {
    var box = document.getElementById('rankList');
    var list = LG.rankList();
    document.getElementById('rankName').value = LG.rankName() || '';
    if (!list.length) {
      box.innerHTML = '<div style="color:#8794a7;font-size:2.8vmin;padding:2vmin 0">' +
        '还没有成绩。<br>去「挑战」或「进阶」玩一局，就会上榜。</div>';
      return;
    }
    box.innerHTML = list.slice(0, 20).map(function (r, i) {
      var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
      return '<div style="display:flex;align-items:center;gap:1.2vmin;padding:1.1vmin 0;' +
        'border-bottom:1px solid #1d2632;font-size:2.6vmin">' +
        '<span style="width:6vmin;color:#ffc857;font-weight:900">' + medal + '</span>' +
        '<span style="flex:1;color:#eef3f9">' + r.name +
          '<span style="color:#8794a7;font-size:2.2vmin"> · ' + r.game + ' ' + r.level + '</span></span>' +
        '<span style="color:#3ddc97;font-weight:900">' + r.rate + '%</span>' +
        '<span style="color:#8794a7;font-size:2.2vmin;width:12vmin;text-align:right">' +
          r.right + '/' + r.total + '　' + r.sec + 's</span>' +
        '</div>';
    }).join('');
  }

  (function bindRank() {
    var btn = document.getElementById('btnRank');
    if (btn) btn.onclick = function () {
      renderRank();
      document.getElementById('rank').classList.add('on');
    };
    var cl = document.getElementById('rankClose');
    if (cl) cl.onclick = function () {
      document.getElementById('rank').classList.remove('on');
    };
    var sv = document.getElementById('rankSave');
    if (sv) sv.onclick = function () {
      var v = (document.getElementById('rankName').value || '').trim().slice(0, 8);
      LG.save('rankName', v);
      sv.textContent = '已记下';
      setTimeout(function () { sv.textContent = '记下'; }, 1200);
    };
  })();

  /* ── 科目 ── */
  var SUBJECT_NAMES = { en: '英语', zh: '语文', math: '数学' };
  LG.SUBJECT_NAMES = SUBJECT_NAMES;

  LG.available = function () {
    var sub = LG.subject || 'en';
    return LG.games.filter(function (g) {
      if (!g.subjects) return true;
      return g.subjects.indexOf(sub) >= 0;
    });
  };

  LG.setSubject = function (sub) {
    LG.subject = sub || 'en';
    buildMenu();
  };


  /* ── 两个示例词库（证明语文数学也能玩） ── */
  function loadDemo(file, label) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', './dict/' + file, true);
    xhr.onload = function () {
      try {
        var j = JSON.parse(xhr.responseText);
        var msg = document.getElementById('msg');
        msg.style.color = '#3ddc97';
        msg.textContent = '载入「' + (j.name || label) + '」' + j.words.length + ' 题';
        setDict(j.words || [], j.name || label, j.subject || 'en');
        setTimeout(function () {
          document.getElementById('picker').classList.remove('on');
        }, 700);
      } catch (e) {
        document.getElementById('msg').textContent = '读不到 ' + file;
      }
    };
    xhr.send();
  }
  var bm = document.getElementById('bDemoMath');
  if (bm) bm.onclick = function () { loadDemo('demo-math.json', '乘法口诀'); };
  var bz = document.getElementById('bDemoZh');
  if (bz) bz.onclick = function () { loadDemo('demo-zh.json', '词语释义'); };


  /* ══════ 结算层 / 错题本 的按钮 ══════ */
  (function bindResultAndBook() {
    var ra = document.getElementById('rsAgain');
    if (ra) ra.onclick = function () {
      document.getElementById('result').classList.remove('on');
      if (LG.cur) open(LG.cur);
    };
    var rb = document.getElementById('rsBook');
    if (rb) rb.onclick = function () {
      document.getElementById('result').classList.remove('on');
      renderBook();
      document.getElementById('book').classList.add('on');
    };
    var bb = document.getElementById('btnBook');
    if (bb) bb.onclick = function () {
      renderBook();
      document.getElementById('book').classList.add('on');
    };
    var bc = document.getElementById('bBookClose');
    if (bc) bc.onclick = function () {
      document.getElementById('book').classList.remove('on');
    };
    var bp = document.getElementById('bBookPractice');
    if (bp) bp.onclick = function () {
      var list = LG.wrongBook();
      if (!list.length) return;
      /* 用错题临时组一个词库，直接进背诵 */
      var words = [];
      list.forEach(function (x) {
        for (var i = 0; i < LG.dict.length; i++) {
          if (LG.dict[i].name === x.word) { words.push(LG.dict[i]); break; }
        }
      });
      if (!words.length) return;
      LG.dict = words;
      LG.dictName = '错题本 · ' + words.length + ' 词';
      document.getElementById('dictName').textContent = LG.dictName;
      document.getElementById('book').classList.remove('on');
      buildMenu();
      if (LG.games.length) open(LG.games[0]);
    };
  })();

  /* ── 菜单元 ── */
  function buildMenu() {
    var box = document.getElementById('menu');
    box.innerHTML = '';
    if (!LG.games.length) { box.textContent = '没有找到玩法模块'; return; }

    /* 只显示支持当前科目的玩法 */
    var avail = LG.available();
    if (!avail.length) {
      box.innerHTML = '<div style="color:#ffb74d;font-size:3vmin;padding:2vmin">' +
        '这个科目的词库还没有可用玩法</div>';
      return;
    }
    avail.forEach(function (g, i) {
      var b = document.createElement('div');
      b.className = 'gtab' + (i === 0 ? ' on' : '');
      b.textContent = g.icon ? g.icon + ' ' + g.name : g.name;
      b.onclick = function () {
        Array.from(box.children).forEach(function (x) { x.classList.toggle('on', x === b); });
        open(g);
      };
      box.appendChild(b);
    });
    open(avail[0]);
  }

  /* ── 打开一个玩法 ── */
  function open(def) {
    var root = document.getElementById('root');
    if (LG.inst && LG.inst.destroy) { try { LG.inst.destroy(); } catch (e) {} }
    LG.inst = null;
    root.innerHTML = '';
    LG.cur = def;
    resetRound();
    LG.petRound = 0;
    LG.save('_roundStart', Date.now());
    /* 换玩法时关掉上次的结算层（否则会盖在新玩法上面） */
    var rsBox = document.getElementById('result');
    if (rsBox) rsBox.classList.remove('on');
    document.getElementById('bar').textContent = def.desc || '';
    /* 目标锚点：写法「能 + 动词 + 判断标准」 */
    var goalEl = document.getElementById('goal');
    if (goalEl) goalEl.textContent = def.goal ? '学完能：' + def.goal : '';

    /* 每次答题的回调：玩法只管报对错，壳负责统计 */
    var ctx = {
      dict: LG.dict,
      cfg: LG.load('cfg', { newPerDay: 15 }),
      srs: LG.srs,
      /* ok=true → 按「认识」排期；ok=false → 按「不认识」排期
         grade 可选（0/1/2），给了就用它 */
      onResult: function (word, ok, grade) {
        var g = (typeof grade === 'number') ? grade : (ok ? 2 : 0);
        LG.srs.grade(word, g);
        addRound(word, !!ok);
        if (ok) { try { petGain(word); } catch (e) {} }
        LG.save('lastResult', { w: word, ok: !!ok, at: Date.now() });
      },
      finish: function (summary) {
        document.getElementById('bar').textContent = summary || '这一局结束';
        showResult(summary);
      },
      /* 关卡播报：玩法报「第几关 + 正确率」，壳显示在顶栏 */
      stage: function (label) {
        var el = document.getElementById('goal');
        if (el) el.textContent = label;
      },
      openDict: openDict
    };

    try {
      LG.inst = def.mount(root, ctx);
    } catch (e) {
      root.innerHTML = '<div style="padding:6vmin;color:#ff5c6c;font-size:3vmin">玩法加载失败：' +
        (e && e.message ? e.message : e) + '</div>';
      console.error(e);
    }
  }

  /* ── 词库 ── */
  function setDict(list, name, subject) {
    LG.dict = list || [];
    LG.dictName = name || '自定义';
    /* 词库自带推荐档位：小学 0 / 初中 1 / 高中 2，其它 1 */
    var _nm = LG.dictName;
    LG.dictLv = /小学/.test(_nm) ? 0 : (/初中/.test(_nm) ? 1 : (/高中/.test(_nm) ? 2 : 1));
    if (subject) LG.subject = subject;
    document.getElementById('dictName').textContent = LG.dictName + ' · ' +
      (SUBJECT_NAMES[LG.subject] || '') + ' · ' + LG.dict.length + ' 词';
    LG.save('dict', { name: LG.dictName, list: LG.dict, subject: LG.subject });
    /* 科目变了 → 菜单要重排（只留能玩这个科目的玩法） */
    if (document.getElementById('menu')) buildMenu();
    if (LG.cur) open(LG.cur);
  }

  function parseLines(txt) {
    var out = [];
    String(txt || '').split(/\r?\n/).forEach(function (ln) {
      var s = ln.trim();
      if (!s || s.charAt(0) === '#') return;
      if (s.charAt(0) === '{') {
        try {
          var o = JSON.parse(s);
          var w = (o.name || o.w || o.word || '').trim();
          var t = Array.isArray(o.trans) ? o.trans[0] : (o.trans || o.t || '');
          if (w) out.push({ name: w, trans: [String(t || '')].filter(Boolean), usphone: o.usphone || o.p || '' });
        } catch (e) {}
        return;
      }
      var w = '', t = '', p = '';
      if (s.indexOf('\t') >= 0) { var a = s.split('\t'); w = a[0]; t = a[1] || ''; p = a[2] || ''; }
      else if (s.indexOf(',') >= 0 && s.indexOf(',') < 40) { var i = s.indexOf(','); w = s.slice(0, i); t = s.slice(i + 1); }
      else { var m = s.match(/^([A-Za-z][A-Za-z' \-.]*?)\s+(.+)$/); if (m) { w = m[1]; t = m[2]; } else { w = s; } }
      w = w.trim().replace(/^[^A-Za-z]+/, '').replace(/[^A-Za-z'\- .]+$/, '');
      if (!w) return;
      out.push({ name: w, trans: t.trim() ? [t.trim()] : [], usphone: p.trim() });
    });
    return out;
  }

  /* 内置词库清单（照课本单词表） */
  var BUILTINS = [
    { file: 'primary.json', name: '小学核心词（人教 3—6 年级）', sub: '内置 · 703 词 · 三到六年级全套', lv: '新手', lvi: 0 },
    { file: 'junior.json', name: '初中核心词（人教 7—9 年级）', sub: '内置 · 1904 词 · 七八九年级全套', lv: '简单', lvi: 1 },
    { file: 'senior.json', name: '高中核心词（人教 必修 1—11）', sub: '内置 · 2941 词 · 高中必修全套', lv: '普通', lvi: 1 },
    { file: 'g4-u456.json', name: '四年级 Unit 4-6（三单元合）', sub: '内置 · 54 词 · 从学校到家' },
    { file: 'g4-u4.json', name: 'Unit 4 · 校园规则', sub: '内置 · 24 词 · 图书馆/教室/餐厅/操场' },
    { file: 'g4-u5.json', name: 'Unit 5 · 公园与公共标志', sub: '内置 · 20 词 · 请勿乱扔/禁止停车' },
    { file: 'g4-u6.json', name: 'Unit 6 · 交通规则', sub: '内置 · 10 词 · stop/should/watch out' },
    { file: 'g4-u6u7.json', name: '四年级 Unit 6-7（旧版）', sub: '内置 · 32 词 · 含天气' }
  ];

  function openDict() {
    var box = document.getElementById('dictList');
    box.innerHTML = '';
    var LVCOL = ['#3ddc97', '#ffc857', '#ff8fa0'];
    BUILTINS.forEach(function (b) {
      var d = document.createElement('div');
      d.className = 'dictItem';
      var badge = b.lv
        ? '<span style="font-size:2.1vmin;font-weight:800;color:#0b0e14;background:' +
          LVCOL[b.lvi || 0] + ';border-radius:1vmin;padding:.2vmin .9vmin;margin-left:1vmin;' +
          'vertical-align:middle">' + b.lv + '</span>'
        : '';
      d.innerHTML = b.name + badge + '<small>' + b.sub + '</small>';
      d.onclick = function () {
        loadFile(b.file, b.name);
        document.getElementById('picker').classList.remove('on');
      };
      box.appendChild(d);
    });
    var mine = LG.load('dict', null);
    if (mine && mine.list && mine.list.length) {
      var d = document.createElement('div');
      d.className = 'dictItem';
      d.innerHTML = mine.name + '<small>你自己的 · ' + mine.list.length + ' 词</small>';
      d.onclick = function () { setDict(mine.list, mine.name); document.getElementById('picker').classList.remove('on'); };
      box.appendChild(d);
    }
    document.getElementById('picker').classList.add('on');
  }

  function loadFile(fn, label) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', './dict/' + fn, true);
    xhr.onload = function () {
      try {
        var j = JSON.parse(xhr.responseText);
        setDict(j.words || [], j.name || label || '内置词库', j.subject || 'en');
      } catch (e) { console.warn(e); }
    };
    xhr.onerror = function () { console.warn('内置词库读取失败（file:// 下用「导入」）'); };
    xhr.send();
  }

  document.getElementById('btnDict').onclick = openDict;
  document.getElementById('bClose').onclick = function () { document.getElementById('picker').classList.remove('on'); };
  document.getElementById('bFile').onclick = function () { document.getElementById('fFile').click(); };
  document.getElementById('fFile').onchange = function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () { document.getElementById('ta').value = String(r.result || ''); };
    r.readAsText(f, 'utf-8');
  };
  document.getElementById('bImport').onclick = function () {
    var list = parseLines(document.getElementById('ta').value);
    var msg = document.getElementById('msg');
    if (!list.length) { msg.style.color = '#ff5c6c'; msg.textContent = '没解析出词条'; return; }

    /* 语文/数学没有英语词库可查，直接进校验 */
    if (pickSubj !== 'en') {
      return fillAndCheck(list, {}, msg, pickSubj);
    }
    /* 英语：先用本地 3 万词库补释义和音标 */
    msg.style.color = '#8794a7';
    msg.textContent = '正在查词库…';
    LG.loadLookup(function (lookup) {
      var first = LG.enrich(list, lookup);
      if (!first.missed.length) return fillAndCheck(list, lookup, msg);
      /* 基础库没查到的，再查完整库（3 万词，懒加载） */
      msg.textContent = '基础词库没查到 ' + first.missed.length + ' 个，正在查完整词库…';
      LG.loadLookupFull(function (full) {
        fillAndCheck(list, full, msg);
      });
    });
  };

  function fillAndCheck(list, lookup, msg, subj) {
    var en = LG.enrich(list, lookup);
    var v = LG.validate(list);
    if (!v.ok) {
      msg.style.color = '#ff5c6c';
      msg.innerHTML = '有 ' + v.errs.length + ' 个问题：<br>' + v.errs.slice(0, 4).join('<br>');
      return;
    }
    msg.style.color = '#3ddc97';
    var html = '导入 ' + v.count + ' 词';
    if (en.filled) html += '，自动补全 ' + en.filled + ' 条';
    if (en.missed.length) {
      html += '<br><span style="color:#ffb74d">有 ' + en.missed.length +
        ' 个词没查到释义，先记作「待补」：' + en.missed.slice(0, 5).join('、') +
        (en.missed.length > 5 ? '…' : '') + '</span>';
      /* 没查到的先填成占位，避免玩法里显示空白 */
      list.forEach(function (w) {
        if (!w.trans || !w.trans.length) w.trans = ['（待补）'];
      });
    }
    msg.innerHTML = html;
    setDict(list, '我的词库', subj || pickSubj || 'en');
    setTimeout(function () { document.getElementById('picker').classList.remove('on'); }, 900);
  }

  /* ── 启动 ── */
  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () {
      var saved = LG.load('dict', null);
      if (saved && saved.list && saved.list.length) {
        LG.dict = saved.list;
        LG.dictName = saved.name || '自定义';
        document.getElementById('dictName').textContent = LG.dictName + ' · ' +
      (SUBJECT_NAMES[LG.subject] || '') + ' · ' + LG.dict.length + ' 词';
        buildMenu();
      } else {
        loadFile('g4-u456.json', '四年级 Unit 4-6');
        setTimeout(buildMenu, 350);
      }
    }, 0);
  });
  window.addEventListener('load', function () { setTimeout(buildMenu, 400); });
})();
