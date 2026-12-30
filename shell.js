/* 学习游戏 · 壳：发现玩法、注入词库、记录结果 */
(function () {
  /* 不能写成 window.LG || { games: [], ... }：
     feel.js 在 shell.js 之前就把 window.LG 建成了空对象（它只要一个命名空间），
     那样默认值整个不生效，LG.games 是 undefined，
     后面每个玩法调 LG.register 都会在 .push 上抛错 —— 目录页一个游戏都注册不上。
     所以先拿到对象，再逐个补字段：谁先加载都不影响。 */
  var LG = window.LG = window.LG || {};
  LG.games = LG.games || [];
  LG.dict = LG.dict || [];
  if (LG.dictName === undefined) LG.dictName = '';
  if (LG.subject === undefined) LG.subject = 'en';
  if (LG.cur === undefined) LG.cur = null;
  if (LG.inst === undefined) LG.inst = null;
  LG.stats = LG.stats || {};
  LG.store = LG.store || {};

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

  /* ══════════ 单词发音（全仓库共用一套） ══════════

     为什么放在壳里而不是每个玩法各写一遍：
     这本来是 listen.js 里几十行的私有函数，adventure.js 又抄了一份。
     两份都只处理了「能念」的情况，没处理「这台设备根本没有英文语音」——
     那台设备上 getVoices() 返回空，u.lang='en-US' 会被系统退回中文语音去念英文，
     听起来就是「念得怪」，而且不报错，玩家只会以为游戏坏了。

     所以这里做三件事：
       ① 有英文语音就用；没有就明确告诉用户，而不是装作正常
       ② 暴露 LG.speech.ready，玩法可以据此决定要不要显示喇叭
       ③ 用 [data-say] 做事件委托，玩法只需要吐出 <i data-say="apple">，不用自己绑 */
  var SPK = window.speechSynthesis || null;
  var enVoice = null, voicesLoaded = false;

  function pickEnVoice() {
    if (!SPK) return null;
    var vs = [];
    try { vs = SPK.getVoices() || []; } catch (e) { return null; }
    if (vs.length) voicesLoaded = true;
    var i;
    /* 优先美音，其次任意英文；中文语音不能拿来念英文 */
    for (i = 0; i < vs.length; i++) if (/^en[-_]US/i.test(vs[i].lang)) return vs[i];
    for (i = 0; i < vs.length; i++) if (/^en[-_]?GB/i.test(vs[i].lang)) return vs[i];
    for (i = 0; i < vs.length; i++) if (/^en/i.test(vs[i].lang)) return vs[i];
    return null;
  }

  LG.speech = {
    /* 浏览器有没有语音合成能力 */
    supported: !!SPK,
    /* 有没有可用的英文语音。voices 是异步加载的，首次可能为 null */
    get ready() { return !!enVoice; },
    /* 语音列表是否已经加载过一轮（用来区分「还没加载」和「确实没有」） */
    get loaded() { return voicesLoaded; },
    voiceName: function () { return enVoice ? (enVoice.name || enVoice.lang) : ''; },

    /* 有没有预生成音频可用。
       注意 audioIndex.words 是查表用的对象（{word: 1}），不是数组——
       第一版这里写成了 .words.length，对象没有 length，hasAudio 永远是 false，
       结果「有音频」的判断失效，全靠 speak 里的 (key in words) 侥幸还在工作。 */
    get hasAudio() { return countAudio() > 0; },
    audioCount: function () { return countAudio(); },

    refresh: function () { enVoice = pickEnVoice(); return !!enVoice; },

    /* 给用户看的提示；能念就返回空串 */
    hint: function () {
      if (countAudio() > 0) return '';
      if (!SPK) return '这台浏览器不支持语音合成，听音类玩法用不了';
      if (!enVoice) {
        return voicesLoaded
          ? '这个词没有内置读音，这台设备也没装英文语音包。Android 可在「设置 → 语音合成」里装英文，iOS 在「设置 → 辅助功能 → 朗读内容」里加。'
          : '英文语音还在加载，稍等一下再点';
      }
      return '';
    },

    speak: function (text, opt) {
      if (!text) return false;
      /* ① 先放预生成音频 —— 不依赖设备语音包，手机、教室电脑都能读 */
      var key = String(text).trim().toLowerCase();
      if (audioIndex && audioIndex.words && (key in audioIndex.words)) {
        if (playWordFile(key)) return true;
      }
      /* ② 退到系统语音合成 */
      if (!SPK) return false;
      if (!enVoice && voicesLoaded) return false;   /* 明确没有，别用中文腔硬念 */
      try {
        SPK.cancel();
        var u = new SpeechSynthesisUtterance(String(text));
        u.lang = 'en-US';
        u.rate = (opt && opt.rate) || 0.85;
        u.pitch = 1.0;
        if (enVoice) u.voice = enVoice;
        SPK.speak(u);
        return true;
      } catch (e) { return false; }
    },

    cancel: function () {
      try { if (SPK) SPK.cancel(); } catch (e) {}
      try { if (player) { player.pause(); player.currentTime = 0; } } catch (e) {}
    }
  };

  /* ── 预生成音频：dict/audio/index.json + 同名 mp3 ── */
  var audioIndex = null, player = null, audioLoading = false;

  /* audioIndex.words 是 {词: 1} 形式的查表对象，不是数组 */
  function countAudio() {
    if (!audioIndex || !audioIndex.words) return 0;
    if (typeof audioIndex.count === 'number') return audioIndex.count;
    var n = 0;
    for (var k in audioIndex.words) if (Object.prototype.hasOwnProperty.call(audioIndex.words, k)) n++;
    return n;
  }

  function playWordFile(key) {
    try {
      if (!player) player = new Audio();
      player.pause();
      player.currentTime = 0;
      player.src = 'dict/audio/' + encodeURIComponent(key) + '.mp3';
      var pr = player.play();
      if (pr && pr.catch) pr.catch(function () { /* 自动播放被拦，忽略 */ });
      return true;
    } catch (e) { return false; }
  }

  LG.speech.loadAudioIndex = function (cb) {
    if (audioIndex || audioLoading) { if (cb) cb(audioIndex); return; }
    audioLoading = true;
    try {
      fetch('dict/audio/index.json', { cache: 'force-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (j && j.words && j.words.length) {
            var m = {};
            for (var i = 0; i < j.words.length; i++) m[j.words[i]] = 1;
            audioIndex = { words: m, count: j.words.length };
          }
          audioLoading = false;
          if (cb) cb(audioIndex);
        })
        .catch(function () { audioLoading = false; if (cb) cb(null); });
    } catch (e) { audioLoading = false; if (cb) cb(null); }
  };
  /* 启动就加载，别等用户点喇叭才去拿 */
  LG.speech.loadAudioIndex();

  if (SPK) {
    enVoice = pickEnVoice();
    try {
      SPK.addEventListener('voiceschanged', function () { enVoice = pickEnVoice(); });
      /* 有的浏览器不发这个事件，补一次延时探测 */
      setTimeout(function () { if (!enVoice) enVoice = pickEnVoice(); }, 600);
      setTimeout(function () { if (!enVoice) enVoice = pickEnVoice(); }, 2000);
    } catch (e) {}
  }

  /* 喇叭按钮的标记。玩法只要拼进 HTML，不用自己绑事件。 */
  LG.spkHTML = function (word, size) {
    var w = String(word == null ? '' : word).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return '<i class="lgSpk" data-say="' + w + '" role="button" tabindex="0" title="读一遍"' +
      ' style="--sz:' + (size || 5) + 'vmin" aria-label="读一遍 ' + w + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 9.5v5h3.2L12 18V6L7.2 9.5H4z" fill="currentColor"/>' +
      '<path d="M15.2 8.6a4.6 4.6 0 0 1 0 6.8M17.8 6.2a8 8 0 0 1 0 11.6" ' +
      'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
      '</svg></i>';
  };

  /* 事件委托：所有 [data-say] 点一下就念，玩法不用管 */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-say]');
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    var w = el.getAttribute('data-say');
    var said = LG.speech.speak(w);
    if (said) {
      el.classList.add('on');
      setTimeout(function () { el.classList.remove('on'); }, 320);
    } else {
      LG.toast(LG.speech.hint() || '读不出来');
    }
  }, true);

  /* 轻提示：没装英文语音包这种事必须让用户看见，写 console 等于没说 */
  LG.toast = function (msg, ms) {
    if (!msg) return;
    try {
      var old = document.querySelector('.lgToast');
      if (old) old.remove();
      var d = document.createElement('div');
      d.className = 'lgToast';
      d.textContent = msg;
      document.body.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.remove(); }, ms || 4200);
    } catch (e) { console.warn('[LG]', msg); }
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
      (ans ? '<span style="color:#8794a7"> = </span>' + ans : '') + '</div>';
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

  /* ── 粘一份词表，直接变成词库 ──
     老师手上通常就是一张两列的表（课本单词表、听写清单），
     以前要手写 JSON 才能玩，那道门槛把大部分人挡在外面。
     这里什么分隔符都认：逗号、制表符、分号、等号、空格。

     几种能认的写法：
       library,图书馆
       library 图书馆
       library	图书馆        （从 Excel 复制的就是这种）
       library = 图书馆
       library              （只有英文，中文留空）
     纯中文行、空行、以 # 开头的行会跳过。 */
  LG.parseWordList = function (text) {
    var out = [], seen = {};
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var t = line.trim();
      if (!t || t.charAt(0) === '#') return;

      var en = '', zh = '';
      var parts = t.split(/\t+|\s*[,，;；=]\s*/)
        .map(function (x) { return x.trim(); })
        .filter(Boolean);

      if (parts.length >= 2) {
        en = parts[0];
        zh = parts.slice(1).join('，');
      } else {
        /* 只有一块：可能是「library 图书馆」用空格隔开 */
        var m = t.match(/^([A-Za-z][A-Za-z'’\- ]*?)[\s]+([\u4e00-\u9fa5（(].*)$/);
        if (m) { en = m[1].trim(); zh = m[2].trim(); }
        else if (/[\u4e00-\u9fa5]/.test(t)) return;   /* 纯中文行，跳过 */
        else en = t;
      }

      if (!/^[A-Za-z][A-Za-z'’\- ]{0,39}$/.test(en)) return;   /* 不像英文词 */
      var key = en.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      out.push({ name: en, trans: zh ? [zh] : [''], unit: null });
    });
    return out;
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


/* ══════ 宠物系统 v2（6 种 / 3 形态 / 9 级 / 图鉴）══════ */
/* ══════════════════════════════════════════════════════════
   宠物系统 v2：6 种 × 3 形态 × 9 级 + 图鉴收集

   曲线（每 3 级一个形态）：
     Lv1-3  幼体     15 / 30
     Lv4-6  少年     60 / 60 / 60
     Lv7-9  成体     60 / 60 / 60
     累计 405 成长值（普通宠），一局约 13 点 → 约 31 局

   稀有度：普通 ×1.0 / 稀有 ×1.4 / 传说 ×2.0
   满级后送它走 → 图鉴 +1 → 抽一颗新蛋（带保底）
   ══════════════════════════════════════════════════════════ */

var PET_SPECIES = [
  { id:1, attr:'火', name:'火苗', rarity:'common', shape:'drop',    eye:'wide',   c1:'#ffd9a8', c2:'#e8590c', accent:'#ff7b39' },
  { id:2, attr:'水', name:'水泡', rarity:'common', shape:'round',   eye:'sleepy', c1:'#c8ecff', c2:'#1c7ed6', accent:'#66d9e8' },
  { id:3, attr:'草', name:'草团', rarity:'common', shape:'oval',    eye:'smile',  c1:'#d8fbe0', c2:'#2f9e44', accent:'#51cf66' },
  { id:4, attr:'雷', name:'雷球', rarity:'rare',   shape:'diamond', eye:'sharp',  c1:'#e8ddff', c2:'#7048e8', accent:'#ffd43b' },
  { id:5, attr:'光', name:'光点', rarity:'rare',   shape:'halo',    eye:'closed', c1:'#fff6d6', c2:'#f59f00', accent:'#ffe066' },
  { id:6, attr:'暗', name:'暗影', rarity:'legend', shape:'blob',    eye:'glow',   c1:'#b8a0ff', c2:'#3b1a63', accent:'#ff5c6c' }
];
var PET_RARITY = { common: 1.0, rare: 1.4, legend: 2.0 };
var PET_RARITY_CN = { common: '普通', rare: '稀有', legend: '传说' };
var PET_FORM_CN = ['幼体', '少年', '成体'];
var PET_CURVE = [15, 30, 60, 60, 60, 60, 60, 60];   /* Lv1→2 … Lv8→9 */
var PET_MAX_LV = 9;
var PET_PITY = 10;                                   /* 连抽 10 次没传说，第 11 次必出 */

function petSpeciesOf(id){
  for (var i = 0; i < PET_SPECIES.length; i++) if (PET_SPECIES[i].id === id) return PET_SPECIES[i];
  return PET_SPECIES[0];
}
/* 等级 → 形态（0/1/2） */
function petFormOf(lv){
  if (lv <= 3) return 0;
  if (lv <= 6) return 1;
  return 2;
}
/* 某一级需要的成长值（含稀有度倍率） */
function petNeedOf(lv, speciesId){
  if (lv >= PET_MAX_LV) return Infinity;
  return Math.round(PET_CURVE[lv - 1] * PET_RARITY[petSpeciesOf(speciesId).rarity]);
}
/* 累计到某一级需要的总量 */
function petTotalTo(lv, speciesId){
  var acc = 0;
  for (var i = 1; i < lv; i++) acc += petNeedOf(i, speciesId);
  return acc;
}

/* ── 按 物种 + 等级 画 ── */
function drawPet(cv, speciesId, lv, t){
  if (!cv) return;
  var sp = petSpeciesOf(speciesId);
  var g = cv.getContext('2d');
  var W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  var cx = W / 2, cy = H / 2 + H * 0.03;
  var unit = Math.min(W, H) / 100;
  var bob = Math.sin(t / 700) * unit * 1.6;

  var form = petFormOf(lv);
  /* 同一形态里，等级越高体型略大一点 */
  var inner = (lv - 1) % 3;                      /* 0,1,2 */
  var grow = [0.66, 0.72, 0.78][inner] + form * 0.14;
  var r = unit * 22 * grow;

  /* 地面阴影 */
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.ellipse(cx, cy + unit * 30 * Math.max(grow, 0.9), unit * 19 * grow, unit * 4.2, 0, 0, 6.284);
  g.fill();

  /* 成体：外圈光晕 */
  if (form === 2){
    var halo = g.createRadialGradient(cx, cy + bob, r * 0.7, cx, cy + bob, r * 2.3);
    halo.addColorStop(0, sp.accent + '66');
    halo.addColorStop(0.55, sp.accent + '22');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(cx, cy + bob, r * 2.3, 0, 6.284); g.fill();
  }

  /* 成体：两片尖头羽翼 */
  if (form === 2){
    g.globalAlpha = 0.42;
    g.fillStyle = sp.accent;
    [-1, 1].forEach(function(k){
      g.beginPath();
      g.moveTo(cx + k * r * 0.62, cy + bob - r * 0.32);
      g.quadraticCurveTo(cx + k * r * 1.55, cy + bob - r * 2.05, cx + k * r * 2.1, cy + bob - r * 0.85);
      g.quadraticCurveTo(cx + k * r * 1.5, cy + bob - r * 0.62, cx + k * r * 1.62, cy + bob + r * 0.25);
      g.quadraticCurveTo(cx + k * r * 1.02, cy + bob + r * 0.08, cx + k * r * 0.62, cy + bob - r * 0.32);
      g.fill();
    });
    g.globalAlpha = 1;
  }

  var grad = g.createRadialGradient(cx - r * 0.35, cy + bob - r * 0.4, r * 0.15, cx, cy + bob, r * 1.25);
  grad.addColorStop(0, sp.c1);
  grad.addColorStop(1, sp.c2);
  g.fillStyle = grad;

  /* 身体 */
  if (sp.shape === 'drop'){
    g.beginPath();
    g.moveTo(cx, cy + bob - r * 1.45);
    g.bezierCurveTo(cx + r * 1.1, cy + bob - r * 0.4, cx + r, cy + bob + r * 0.95, cx, cy + bob + r);
    g.bezierCurveTo(cx - r, cy + bob + r * 0.95, cx - r * 1.1, cy + bob - r * 0.4, cx, cy + bob - r * 1.45);
    g.fill();
  } else if (sp.shape === 'diamond'){
    g.beginPath();
    g.moveTo(cx, cy + bob - r * 1.25);
    g.lineTo(cx + r * 0.92, cy + bob);
    g.lineTo(cx, cy + bob + r * 1.1);
    g.lineTo(cx - r * 0.92, cy + bob);
    g.closePath(); g.fill();
  } else if (sp.shape === 'blob'){
    g.beginPath(); g.arc(cx, cy + bob, r * 1.02, 0, 6.284); g.fill();
    if (form >= 1){
      g.beginPath();
      g.moveTo(cx - r * 0.5, cy + bob - r * 0.88);
      g.lineTo(cx - r * 0.28, cy + bob - r * 1.42);
      g.lineTo(cx + r * 0.02, cy + bob - r * 0.92);
      g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(cx + r * 0.38, cy + bob - r * 0.92);
      g.lineTo(cx + r * 0.62, cy + bob - r * 1.4);
      g.lineTo(cx + r * 0.8, cy + bob - r * 0.72);
      g.closePath(); g.fill();
    }
  } else if (sp.shape === 'oval'){
    g.beginPath(); g.ellipse(cx, cy + bob, r * 0.9, r * 1.1, 0, 0, 6.284); g.fill();
  } else {
    g.beginPath(); g.arc(cx, cy + bob, r, 0, 6.284); g.fill();
  }

  /* 属性配件（少年起出现，成体加大） */
  if (form >= 1){
    g.fillStyle = sp.accent;
    if (sp.shape === 'drop'){
      g.beginPath();
      g.moveTo(cx, cy + bob - r * (form === 2 ? 2.35 : 1.85));
      g.quadraticCurveTo(cx + r * 0.45, cy + bob - r * 1.45, cx, cy + bob - r * 1.0);
      g.quadraticCurveTo(cx - r * 0.45, cy + bob - r * 1.45, cx, cy + bob - r * (form === 2 ? 2.35 : 1.85));
      g.fill();
    }
    if (sp.shape === 'oval'){
      [-1, 1].forEach(function(k){
        g.beginPath();
        g.ellipse(cx + k * r * (form === 2 ? 0.72 : 0.55), cy + bob - r * (form === 2 ? 1.2 : 1.05),
                  r * (form === 2 ? 0.42 : 0.32), r * 0.15, k * (form === 2 ? 0.85 : 0.6), 0, 6.284);
        g.fill();
      });
    }
    if (sp.shape === 'halo'){
      g.strokeStyle = sp.accent;
      g.lineWidth = unit * (form === 2 ? 3 : 2.2);
      g.beginPath();
      g.ellipse(cx, cy + bob - r * (form === 2 ? 1.55 : 1.2), r * (form === 2 ? 0.75 : 0.6), r * 0.19, 0, 0, 6.284);
      g.stroke();
    }
    if (sp.shape === 'diamond'){
      g.fillStyle = sp.accent;
      g.beginPath();
      g.moveTo(cx + r * 0.1, cy + bob - r * 0.7);
      g.lineTo(cx - r * 0.28, cy + bob + r * 0.05);
      g.lineTo(cx + r * 0.02, cy + bob + r * 0.05);
      g.lineTo(cx - r * 0.12, cy + bob + r * 0.62);
      g.lineTo(cx + r * 0.34, cy + bob - r * 0.18);
      g.lineTo(cx + r * 0.02, cy + bob - r * 0.18);
      g.closePath(); g.fill();
    }
    if (sp.shape === 'round'){
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.beginPath(); g.arc(cx + r * 0.95, cy + bob - r * 0.85, r * 0.16, 0, 6.284); g.fill();
      g.beginPath(); g.arc(cx + r * 1.2, cy + bob - r * 1.2, r * 0.1, 0, 6.284); g.fill();
    }
  }

  /* 幼体：裹在蛋壳里 */
  if (form === 0){
    g.save();
    g.beginPath();
    g.moveTo(cx - r * 1.15, cy + bob + r * 0.6);
    g.lineTo(cx - r * 1.1, cy + bob + r * 0.05);
    for (var i = 0; i < 5; i++){
      var x1 = cx - r * 1.1 + (i + 0.5) * (r * 2.2 / 5);
      g.lineTo(x1, cy + bob + r * 0.5);
      g.lineTo(x1 + r * 0.22, cy + bob + r * 0.02);
    }
    g.lineTo(cx + r * 1.1, cy + bob + r * 0.05);
    g.lineTo(cx + r * 1.15, cy + bob + r * 0.6);
    g.quadraticCurveTo(cx, cy + bob + r * 1.5, cx - r * 1.15, cy + bob + r * 0.6);
    g.closePath();
    var shell = g.createLinearGradient(cx - r, cy + r * 0.6, cx + r, cy + r * 1.4);
    shell.addColorStop(0, '#f3ead4');
    shell.addColorStop(1, '#cbb994');
    g.fillStyle = shell; g.fill();
    g.fillStyle = 'rgba(150,130,95,.35)';
    for (var k = 0; k < 5; k++){
      g.beginPath();
      g.arc(cx + Math.cos(k * 2.2) * r * 0.55, cy + bob + r * 0.85 + Math.sin(k * 1.6) * r * 0.18, r * 0.055, 0, 6.284);
      g.fill();
    }
    g.restore();
  }

  /* 眼睛：每只不同 */
  var eyeY = cy + bob - r * 0.1;
  var eyeGap = r * 0.42;
  var look = Math.sin(t / 1100) * r * 0.06;

  if (sp.eye === 'wide'){
    [-1, 1].forEach(function(k){
      g.fillStyle = '#1a1a24';
      g.beginPath(); g.ellipse(cx + k * eyeGap + look, eyeY, r * 0.19, r * 0.22, 0, 0, 6.284); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.beginPath(); g.arc(cx + k * eyeGap + look - r * 0.06, eyeY - r * 0.08, r * 0.075, 0, 6.284); g.fill();
    });
  } else if (sp.eye === 'sleepy'){
    [-1, 1].forEach(function(k){
      g.fillStyle = '#1a1a24';
      g.beginPath(); g.ellipse(cx + k * eyeGap + look, eyeY + r * 0.03, r * 0.17, r * 0.13, 0, 0, 6.284); g.fill();
      g.fillStyle = sp.c2;
      g.beginPath(); g.ellipse(cx + k * eyeGap + look, eyeY - r * 0.08, r * 0.19, r * 0.13, 0, 0, 6.284); g.fill();
    });
  } else if (sp.eye === 'smile'){
    g.strokeStyle = '#1a1a24';
    g.lineWidth = r * 0.075; g.lineCap = 'round';
    [-1, 1].forEach(function(k){
      g.beginPath();
      g.arc(cx + k * eyeGap + look, eyeY + r * 0.05, r * 0.16, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    });
  } else if (sp.eye === 'sharp'){
    [-1, 1].forEach(function(k){
      g.fillStyle = '#1a1a24';
      g.beginPath();
      g.moveTo(cx + k * eyeGap + k * r * 0.14, eyeY - r * 0.1);
      g.lineTo(cx + k * eyeGap - k * r * 0.12, eyeY + r * 0.02);
      g.lineTo(cx + k * eyeGap + k * r * 0.1, eyeY + r * 0.12);
      g.closePath(); g.fill();
      g.fillStyle = sp.accent;
      g.beginPath(); g.arc(cx + k * eyeGap + k * r * 0.04 + look, eyeY, r * 0.035, 0, 6.284); g.fill();
    });
  } else if (sp.eye === 'closed'){
    g.strokeStyle = '#1a1a24';
    g.lineWidth = r * 0.08; g.lineCap = 'round';
    [-1, 1].forEach(function(k){
      g.beginPath();
      g.arc(cx + k * eyeGap + look, eyeY - r * 0.04, r * 0.14, Math.PI * 0.15, Math.PI * 0.85);
      g.stroke();
    });
  } else if (sp.eye === 'glow'){
    [-1, 1].forEach(function(k){
      var eg = g.createRadialGradient(cx + k * eyeGap + look, eyeY, 0, cx + k * eyeGap + look, eyeY, r * 0.16);
      eg.addColorStop(0, '#fff');
      eg.addColorStop(0.45, sp.accent);
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = eg;
      g.beginPath(); g.arc(cx + k * eyeGap + look, eyeY, r * 0.16, 0, 6.284); g.fill();
    });
  }

  /* 成体：环绕粒子 */
  if (form === 2){
    for (var p = 0; p < 6; p++){
      var a = (t / 1400) + p * (Math.PI * 2 / 6);
      var pr = r * 1.75;
      g.globalAlpha = 0.35 + 0.3 * Math.sin(a * 2);
      g.fillStyle = sp.accent;
      g.beginPath();
      g.arc(cx + Math.cos(a) * pr, cy + bob + Math.sin(a) * pr * 0.55, unit * 1.5, 0, 6.284);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}

/* ══════ 存档 ══════ */
/* { species, growth, dex:[], pity } */
LG.pet = function () {
  var p = LG.load('pet', null);
  if (!p || typeof p !== 'object') p = { species: 1, growth: 0, dex: [], pity: 0 };
  if (!p.species) p.species = 1;
  /* 兼容旧存档：只有一个 growth 数字 */
  if (typeof p.growth !== 'number') p.growth = 0;
  if (!Array.isArray(p.dex)) {
    /* 旧存档：曲线是 20/级 共 5 级（满 80），新曲线满 405 —— 按比例换算，别让人倒退 */
    p.growth = Math.round((p.growth || 0) * 405 / 80);
    p.dex = [p.species];
  }
  if (typeof p.pity !== 'number') p.pity = 0;
  if (p.dex.indexOf(p.species) < 0) p.dex.unshift(p.species);
  return p;
};
LG.petSave = function (p) { LG.save('pet', p); };

LG.petLevel = function () {
  var p = LG.pet();
  var lv = 1;
  for (var i = 1; i < PET_MAX_LV; i++){
    if (p.growth >= petTotalTo(i + 1, p.species)) lv = i + 1;
    else break;
  }
  return lv;
};

/* 当前等级内的进度 0~1 */
function petProgress(p, lv){
  var base = petTotalTo(lv, p.species);
  var need = petNeedOf(lv, p.species);
  if (!isFinite(need)) return 1;
  return Math.max(0, Math.min(1, (p.growth - base) / need));
}

/* ══════ 这一局的成长值 ══════ */
LG.petRound = 0;

function petGain(word){
  /* v2：答对就给分，不再看这个词背到第几级 ——
     否则一个单元刷几局就拿不到成长值了 */
  LG.petRound++;
  return 1;
}

function petCommit(){
  var p = LG.pet();
  var before = LG.petLevel();
  var gain = Math.min(LG.petRound, 10);          /* 单局最多 10 点 */
  if (LG.round.total >= 3 && LG.round.right / LG.round.total >= 0.8) gain += 3;
  p.growth += gain;
  p.lastSeen = Date.now();
  LG.petSave(p);
  var after = LG.petLevel();
  LG.petRound = 0;
  return { gain: gain, total: p.growth, level: after, up: after > before, maxed: after >= PET_MAX_LV };
}

/* ══════ 满级后：送走 + 抽新蛋 ══════ */
function petRollSpecies(p){
  var pool = PET_SPECIES;
  var r = Math.random();
  var pick;
  if (p.pity >= PET_PITY){
    /* 保底：必出传说 */
    var legends = pool.filter(function (x) { return x.rarity === 'legend'; });
    pick = legends[Math.floor(Math.random() * legends.length)];
    p.pity = 0;
  } else {
    if (r < 0.60){
      var cs = pool.filter(function (x) { return x.rarity === 'common'; });
      pick = cs[Math.floor(Math.random() * cs.length)];
    } else if (r < 0.90){
      var rs = pool.filter(function (x) { return x.rarity === 'rare'; });
      pick = rs[Math.floor(Math.random() * rs.length)];
    } else {
      var ls = pool.filter(function (x) { return x.rarity === 'legend'; });
      pick = ls[Math.floor(Math.random() * ls.length)];
      p.pity = 0;
    }
    if (pick.rarity !== 'legend') p.pity++;
  }
  return pick;
}

function petFarewell(){
  var p = LG.pet();
  if (LG.petLevel() < PET_MAX_LV) return null;
  var oldSp = petSpeciesOf(p.species);
  if (p.dex.indexOf(p.species) < 0) p.dex.push(p.species);
  var next = petRollSpecies(p);
  p.species = next.id;
  p.growth = 0;
  LG.petSave(p);
  return { old: oldSp, next: next, dex: p.dex.length };
}

/* ══════ 顶栏徽章 ══════ */
function paintPetBadge() {
  var cv = document.getElementById('petIcon');
  var lvEl = document.getElementById('petLv');
  if (!cv) return;
  var p = LG.pet();
  var lv = LG.petLevel();
  drawPet(cv, p.species, lv, Date.now());
  if (lvEl) lvEl.textContent = 'Lv' + lv;
}

var petAnimTimer = null;
function spinPetBadge() {
  var cv = document.getElementById('petIcon');
  if (!cv) return;
  if (petAnimTimer) return;
  var t0 = Date.now();
  petAnimTimer = setInterval(function () {
    var p = LG.pet();
    drawPet(cv, p.species, LG.petLevel(), Date.now() - t0);
    if (Date.now() - t0 > 2400) { clearInterval(petAnimTimer); petAnimTimer = null; }
  }, 120);
}

/* ══════ 宠物面板 ══════ */
var petPanelTimer = null;

function petDexHTML(p) {
  var h = '<div style="margin-top:2vmin;text-align:left">' +
    '<div style="font-size:2.7vmin;color:#8794a7;margin-bottom:1.2vmin">' +
    '图鉴 <b style="color:#ffc857">' + p.dex.length + '</b> / ' + PET_SPECIES.length + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr));gap:1.2vmin">';
  PET_SPECIES.forEach(function (sp) {
    var got = p.dex.indexOf(sp.id) >= 0;
    var cur = p.species === sp.id;
    h += '<div style="background:' + (cur ? 'rgba(255,200,87,.12)' : '#141a22') +
      ';border:1.5px solid ' + (cur ? '#ffc857' : '#252e3b') + ';border-radius:1.2vmin;' +
      'padding:1vmin;text-align:center">' +
      '<canvas class="petDexCv" data-sp="' + sp.id + '" width="90" height="90" ' +
      'style="width:100%;height:7.6vmin;opacity:' + (got ? '1' : '0.14') +
      ';filter:' + (got ? 'none' : 'grayscale(1)') + '"></canvas>' +
      '<div style="font-size:2.1vmin;font-weight:800;color:' + (got ? '#eef3f9' : '#5c6675') + '">' +
      (got ? sp.name : '???') + '</div>' +
      '<div style="font-size:1.9vmin;color:#5c6675">' + sp.attr + ' · ' + PET_RARITY_CN[sp.rarity] + '</div>' +
      '</div>';
  });
  h += '</div></div>';
  return h;
}

function openPet() {
  var p = LG.pet();
  var lv = LG.petLevel();
  var sp = petSpeciesOf(p.species);
  var form = petFormOf(lv);
  var maxed = lv >= PET_MAX_LV;

  var cv = document.getElementById('petBig');
  var nameEl = document.getElementById('petStage');
  var info = document.getElementById('petInfo');
  var bar = document.getElementById('petBar');
  var panel = document.getElementById('petPanel');
  var h2 = panel ? panel.querySelector('h2') : null;
  if (h2) h2.textContent = 'No.00' + sp.id + ' ' + sp.name;

  /* 大图动画 */
  if (petPanelTimer) clearInterval(petPanelTimer);
  var t0 = Date.now();
  petPanelTimer = setInterval(function () {
    var pp = LG.pet();
    drawPet(cv, pp.species, LG.petLevel(), Date.now() - t0);
    /* 图鉴里的小图也动起来 */
    var cvs = document.querySelectorAll('.petDexCv');
    for (var i = 0; i < cvs.length; i++) {
      var sid = parseInt(cvs[i].getAttribute('data-sp'), 10);
      if (pp.dex.indexOf(sid) >= 0) drawPet(cvs[i], sid, 9, Date.now() - t0);
    }
  }, 90);

  if (nameEl) {
    nameEl.textContent = sp.attr + ' · ' + PET_RARITY_CN[sp.rarity] + ' · ' +
      PET_FORM_CN[form] + ' · Lv' + lv;
  }

  var prog = petProgress(p, lv);
  if (info) {
    if (maxed) {
      info.innerHTML = '<span style="color:#3ddc97">它已经长到最大了</span><br>' +
        '送它去图鉴，就能养下一只';
    } else {
      var base = petTotalTo(lv, sp.id);
      var need = petNeedOf(lv, sp.id);
      info.innerHTML = '成长值 <b style="color:#ffc857">' + p.growth + '</b>' +
        '　再 <b style="color:#5bb8ff">' + Math.max(0, base + need - p.growth) + '</b> 升到 Lv' + (lv + 1);
    }
  }
  if (bar) bar.style.width = Math.round(prog * 100) + '%';

  /* 图鉴区：复用一块容器，每次重建 */
  var dexBox = document.getElementById('petDexBox');
  if (!dexBox) {
    dexBox = document.createElement('div');
    dexBox.id = 'petDexBox';
    if (bar && bar.parentElement && bar.parentElement.parentElement) {
      bar.parentElement.parentElement.appendChild(dexBox);
    } else if (panel) {
      panel.querySelector('.panel') && panel.querySelector('.panel').appendChild(dexBox);
    }
  }
  if (dexBox) dexBox.innerHTML = petDexHTML(p);

  /* 满级按钮 */
  var btn = document.getElementById('petFarewell');
  if (maxed) {
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'petFarewell';
      btn.className = 'btn';
      btn.style.marginTop = '2vmin';
      btn.textContent = '送它去图鉴，换一只新的';
      btn.onclick = function () {
        var r = petFarewell();
        if (!r) return;
        paintPetBadge();
        openPet();
        if (typeof LG.toast === 'function') {
          LG.toast('它走了 · 新的是「' + r.next.name + '」');
        }
      };
      /* 放在「关闭」旁边，别被图鉴顶出屏幕 */
      var closeBtn = document.getElementById('petClose');
      if (closeBtn && closeBtn.parentElement) {
        closeBtn.parentElement.insertBefore(btn, closeBtn);
      } else if (dexBox) {
        dexBox.parentElement.appendChild(btn);
      }
    }
    btn.style.display = 'block';
  } else if (btn) {
    btn.style.display = 'none';
  }

  if (panel) panel.classList.add('on');
}

function closePet() {
  if (petPanelTimer) { clearInterval(petPanelTimer); petPanelTimer = null; }
  var panel = document.getElementById('petPanel');
  if (panel) panel.classList.remove('on');
}

/* 暴露给调试和其它面板用 */
LG.petNeedOf = petNeedOf;
LG.petTotalTo = petTotalTo;
LG.petFormOf = petFormOf;
LG.petFarewell = petFarewell;
LG.petSpecies = PET_SPECIES;
LG.petDraw = drawPet;
LG.petMaxLv = PET_MAX_LV;
LG.paintPetBadge = paintPetBadge;
LG.openPet = openPet;
LG.petCommit = petCommit;

/* ══════ 绑定（DOM 就绪后）══════ */
(function bindPetUI(){
  function bind(){
    var b = document.getElementById('petBadge');
    if (b) b.onclick = openPet;
    var c = document.getElementById('petClose');
    if (c) c.onclick = closePet;
    paintPetBadge();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  setTimeout(bind, 0);
  setTimeout(bind, 400);
})();

/* 兼容旧调用名 */
function petStageOf(lv) {
  return { lv: lv, name: PET_FORM_CN[petFormOf(lv)] };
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
  LG.buildMenu = buildMenu;

  /* ══════════ 认知分层 ══════════

     一套词表有二十来个玩法，一次全摊在屏幕上，老师和学生都不知道从哪开始。
     按认知负荷分三层，顺序是死的：

       第 1 层 混脸熟    形和义对上就行，没有倒计时，错了不罚
       第 2 层 练反应    加干扰和限时，逼你从记忆里把词拎出来
       第 3 层 钉死易混  要你亲手写出来 —— 这层才是考试真正考的东西

     这三层和「单词冒险」的三关（识别 → 拼写 → 默写）是同一条坡度。
     分层表写在这里而不是各个玩法文件里：新增玩法只要往这张表补一行，
     不用动十几个文件。没登记的玩法默认算第 1 层。 */
  var STAGES = [
    { id: 1, name: '混脸熟', hint: '看到词能认出中文，没有倒计时' },
    { id: 2, name: '练反应', hint: '有干扰和限时，逼你快想' },
    { id: 3, name: '钉死易混', hint: '要你写出来，考试就考这个' }
  ];

  var STAGE_MAP = {
    /* 第 1 层：识别为主，低压 */
    memo: 1, quiz: 1, daily: 1, match: 1, matchup: 1, memory: 1, piccard: 1,
    /* 第 2 层：限时、干扰、速度 */
    listen: 2, dialogue: 2, snake: 2, duel: 2, runner: 2, potion: 2, catch: 2, board: 2, stack: 2, pvz: 2, quandi: 2, siege: 2,
    gate: 2, slash: 2, goose: 2,
    /* 第 3 层：主动产出（拼写、默写、变位） */
    spell: 3, build: 3, crossword: 3, wordfind: 3, hangman: 3, adventure: 3, phrase: 3, wordle: 3
  };

  /* 菜单里个别玩法的排序，数字小的在前。
     第 1 层：今日五词放最前面，然后背诵（Panda 定的）。 */
  var MENU_ORDER = { daily: 1, memo: 2 };

  function stageDoneMap() {
    var d = LG.load('stageDone', null);
    return (d && typeof d === 'object') ? d : {};
  }
  function stageDoneCount(id) { return stageDoneMap()[id] || 0; }
  function stageUnlocked(id) {
    if (window.LG_STAGE_FREE) return true;   /* 试玩台：不锁层 */
    if (id <= 1) return true;
    return stageDoneCount(id - 1) > 0;
  }
  LG.markStageDone = function (id) {
    if (!id) return;
    var d = stageDoneMap();
    d[id] = (d[id] || 0) + 1;
    LG.save('stageDone', d);
  };
  LG.stageOf = function (gameId) { return STAGE_MAP[gameId] || 1; };

  /* ── 本局词数 ──
     0 = 不限制，用玩法自己的设定。
     存在的理由很实在：一局五六十个词，孩子做到一半就烦了；
     十来个别说能破纪录，光看着就觉得做得完。 */
  LG.ROUND_SIZES = [8, 12, 16, 20, 0];
  LG.roundSize = function () {
    var c = LG.load('cfg', null);
    var v = c && typeof c.roundSize === 'number' ? c.roundSize : 12;
    return (v === 0 || v >= 4) ? v : 12;
  };
  LG.setRoundSize = function (v) {
    var c = LG.load('cfg', null) || { newPerDay: 15 };
    c.roundSize = v;
    LG.save('cfg', c);
  };

  function buildMenu(forceStage) {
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

    /* ── 折叠式菜单 ──
       22 个玩法全铺开要 7 排、586px 高，游戏区被挤到没地方，
       窗口矮一点还会滚走看不见第 1 层。
       所以：三个层标题横排当标签，只有展开的那一层才列出玩法。 */
    var groups = [];
    STAGES.forEach(function (st) {
      var list = avail.filter(function (g) { return (STAGE_MAP[g.id] || 1) === st.id; });
      list.sort(function (a, b) {
        return (MENU_ORDER[a.id] || 999) - (MENU_ORDER[b.id] || 999);
      });
      if (list.length) groups.push({ st: st, list: list });
    });
    if (!groups.length) return;

    /* 展开哪一层：显式指定（用户刚点了哪个层标签）> 当前玩法所在层 > 第一个解锁的。
       不能用「记住上次点的层」这种隐式状态 —— 会和「当前玩法所在层」打架，
       表现就是点了第 2 层又跳回第 1 层。 */
    var curStage = LG.cur ? STAGE_MAP[LG.cur.id] : null;
    var want = forceStage || curStage;
    if (!want || !groups.some(function (x) { return x.st.id === want; }) || !stageUnlocked(want)) {
      want = (groups.filter(function (x) { return stageUnlocked(x.st.id); })[0] || groups[0]).st.id;
    }

    var openGroup = groups.filter(function (x) { return x.st.id === want; })[0];

    /* ① 层标题：横排、可点。包一层容器强制独占一行，
          否则 #menu 是 wrap 的，玩法会接着排在标题右边 */
    var tabBar = document.createElement('div');
    tabBar.className = 'stageTabs';
    groups.forEach(function (g) {
      var st = g.st;
      var unlocked = stageUnlocked(st.id);
      var done = stageDoneCount(st.id);
      var isOpen = (st.id === want);

      var head = document.createElement('div');
      head.className = 'stageHead' + (unlocked ? '' : ' locked') + (isOpen ? ' open' : '');
      head.dataset.stage = st.id;
      head.title = st.hint + (unlocked ? '' : '（先完成第 ' + (st.id - 1) + ' 层）');
      head.innerHTML =
        '<span class="shNo">' + st.id + '</span>' +
        '<span class="shName">' + st.name + '</span>' +
        '<span class="shCnt">' + g.list.length + '</span>' +
        (done ? '<span class="shDone">✓' + done + '</span>' : '') +
        (unlocked ? '' : '<span class="shLock">🔒</span>');
      head.onclick = function () {
        if (!stageUnlocked(st.id)) {
          LG.toast('先完成第 ' + (st.id - 1) + ' 层任意一局，这一层才会打开');
          return;
        }
        buildMenu(st.id);
      };
      tabBar.appendChild(head);
    });
    box.appendChild(tabBar);

    /* ② 只渲染展开那一层的玩法 */
    if (openGroup) {
      openGroup.list.forEach(function (g) {
        var b = document.createElement('div');
        b.className = 'gtab' + (LG.cur && LG.cur.id === g.id ? ' on' : '');
        b.dataset.id = g.id;
        b.dataset.stage = openGroup.st.id;
        var tag = g.kind === 'game' ? '<i class="gkind gkindGame">游戏</i>'
                : g.kind === 'word' ? '<i class="gkind gkindWord">单词</i>'
                : '';
        b.innerHTML = (g.icon ? g.icon + ' ' : '') + g.name + tag;
        b.title = (g.kind === 'game' ? '游戏形态：' : g.kind === 'word' ? '练习形态：' : '') +
                  (g.desc || '');
        b.onclick = function () {
          Array.from(box.children).forEach(function (x) {
            if (x.classList && x.classList.contains('gtab')) x.classList.toggle('on', x === b);
          });
          open(g);
        };
        box.appendChild(b);
      });
    }

    /* ③ 还没选过玩法才自动开一个 —— 不能每次重建菜单都重开，
          否则玩家正玩着的这一局会被打断 */
    var curOk = LG.cur && avail.some(function (g) { return g.id === LG.cur.id; });
    if (!curOk && openGroup && openGroup.list.length) {
      var g0 = openGroup.list[0];
      var el0 = box.querySelector('.gtab[data-id="' + g0.id + '"]');
      if (el0) el0.classList.add('on');
      open(g0);
    }
  }

  /* ── 打开一个玩法 ── */
  function open(def) {
    var root = document.getElementById('root');
    if (LG.inst && LG.inst.destroy) { try { LG.inst.destroy(); } catch (e) {} }
    LG.inst = null;
    root.innerHTML = '';
    LG.cur = def;
    resetRound();
    /* 换玩法/换关时不要清 petRound，否则会丢掉还没结算的成长值 */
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
      /* 本局练几个词。0 表示不限制（沿用玩法自己的设定）。
         为什么要它：一局塞五六十个词，学生做到一半就没成就感了；
         一次十来个别说能破纪录，光看着就觉得能做完。 */
      roundSize: LG.roundSize(),
      /* ok=true → 按「认识」排期；ok=false → 按「不认识」排期
         grade 可选（0/1/2），给了就用它 */
      onResult: function (word, ok, grade) {
        var g = (typeof grade === 'number') ? grade : (ok ? 2 : 0);
        LG.srs.grade(word, g);
        addRound(word, !!ok);
        if (ok) { try { petGain(word); } catch (e) {} }
        /* 答对一个就算这一层练过了 —— 解锁下一层的条件是「上一层有过有效答题」，
           不是「通关」，免得学生为了解锁硬刷。 */
        if (ok) LG.markStageDone(LG.stageOf(LG.cur && LG.cur.id));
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
  function setDict(list, name, subject, src) {
    LG.dict = list || [];
    LG.dictName = name || '自定义';
    /* 词库自带推荐档位：小学 0 / 初中 1 / 高中 2，其它 1 */
    var _nm = LG.dictName;
    LG.dictLv = /小学/.test(_nm) ? 0 : (/初中/.test(_nm) ? 1 : (/高中/.test(_nm) ? 2 : 1));
    if (subject) LG.subject = subject;
    document.getElementById('dictName').textContent = LG.dictName + ' · ' +
      (SUBJECT_NAMES[LG.subject] || '') + ' · ' + LG.dict.length + ' 词';
    LG.save('dict', { name: LG.dictName, list: LG.dict, subject: LG.subject, src: src || '' });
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

  /* 内置词库清单（照课本单词表）
     湘鲁版四年级上册按单元放在最前面：试玩台主要给四年级学生用，
     一进来就是四上全册，换单元点一下「词库」即可。 */
  var BUILTINS = [
    { group: '湘鲁版 四年级上册 · 按单元选（2024）',
      file: 'g4-u1to9.json', name: '四年级上册 · 全册复习（Unit 1–9）', sub: '内置 · 147 词 · 九个单元合一份，期末总复习用' },
    { file: 'g4-u1.json', name: '四年级上册 · Unit 1 情绪与感受', sub: '内置 · 24 词 · excited / worried / happy / angry' },
    { file: 'g4-u2.json', name: '四年级上册 · Unit 2 感觉与状态', sub: '内置 · 13 词 · feel / nervous / proud / tired' },
    { file: 'g4-u3.json', name: '四年级上册 · Unit 3 比赛与活动', sub: '内置 · 15 词 · lost / race / play the piano' },
    { file: 'g4-u4.json', name: '四年级上册 · Unit 4 校园规则', sub: '内置 · 15 词 · library / rule / line up / playground' },
    { file: 'g4-u5.json', name: '四年级上册 · Unit 5 公园与公共标志', sub: '内置 · 20 词 · 请勿乱扔 / 禁止停车' },
    { file: 'g4-u6.json', name: '四年级上册 · Unit 6 交通规则', sub: '内置 · 19 词 · stop / traffic light / seat belt' },
    { file: 'g4-u7.json', name: '四年级上册 · Unit 7 天气', sub: '内置 · 13 词 · windy / snowy / rainy / cloudy' },
    { file: 'g4-u8.json', name: '四年级上册 · Unit 8 户外活动', sub: '内置 · 11 词 · have a picnic / go camping / ride a bike' },
    { file: 'g4-u9.json', name: '四年级上册 · Unit 9 恶劣天气与装备', sub: '内置 · 19 词 · raincoat / umbrella / typhoon' },
    { group: '通用词库 · 人教（3—11 年级）',
      file: 'primary.json', name: '小学核心词（人教 3—6 年级）', sub: '内置 · 703 词 · 三到六年级全套', lv: '新手', lvi: 0 },
    { file: 'junior.json', name: '初中核心词（人教 7—9 年级）', sub: '内置 · 1904 词 · 七八九年级全套', lv: '简单', lvi: 1 },
    { file: 'senior.json', name: '高中核心词（人教 必修 1—11）', sub: '内置 · 2941 词 · 高中必修全套', lv: '普通', lvi: 1 }
  ];

  function isBuiltinSave(sv) {
    if (!sv) return false;
    if (sv.src) return true;
    var nm = sv.name || '';
    if (/湘鲁版|四年级上册|小学核心词|初中核心词|高中核心词/.test(nm)) return true;
    return BUILTINS.some(function (b) { return b.name === nm; });
  }

  function openDict() {
    var box = document.getElementById('dictList');
    box.innerHTML = '';
    var LVCOL = ['#3ddc97', '#ffc857', '#ff8fa0'];
    var saved = LG.load('dict', null);
    var curFile = (saved && saved.src) || '';
    var curName = LG.dictName || '';
    var lastGroup = '';
    BUILTINS.forEach(function (b) {
      if (b.group && b.group !== lastGroup) {
        lastGroup = b.group;
        var gh = document.createElement('div');
        gh.className = 'dictGroup';
        gh.textContent = b.group;
        box.appendChild(gh);
      }
      var d = document.createElement('div');
      d.className = 'dictItem';
      var isCur = curFile ? (curFile === b.file) : (curName === b.name);
      if (isCur) d.style.borderColor = '#5bb8ff';
      var badge = b.lv
        ? '<span style="font-size:2.1vmin;font-weight:800;color:#0b0e14;background:' +
          LVCOL[b.lvi || 0] + ';border-radius:1vmin;padding:.2vmin .9vmin;margin-left:1vmin;' +
          'vertical-align:middle">' + b.lv + '</span>'
        : '';
      var curTag = isCur
        ? '<span style="font-size:2.1vmin;font-weight:800;color:#0b0e14;background:#5bb8ff;' +
          'border-radius:1vmin;padding:.2vmin .9vmin;margin-left:1vmin;vertical-align:middle">当前</span>'
        : '';
      d.innerHTML = b.name + badge + curTag + '<small>' + b.sub + '</small>';
      d.onclick = function () {
        loadFile(b.file, b.name);
        document.getElementById('picker').classList.remove('on');
      };
      box.appendChild(d);
    });
    var mine = LG.load('dict', null);
    if (mine && mine.list && mine.list.length && !isBuiltinSave(mine)) {
      var d = document.createElement('div');
      d.className = 'dictItem';
      d.innerHTML = mine.name + '<small>你自己的 · ' + mine.list.length + ' 词</small>';
      d.onclick = function () { setDict(mine.list, mine.name); document.getElementById('picker').classList.remove('on'); };
      box.appendChild(d);
    }
    /* 本局词数：放在词库面板顶部，因为它是「这一局练多少」的开关，
       跟词库大小是两件事。 */
    var rw = document.createElement('div');
    rw.style.cssText = 'margin-bottom:2vmin';
    var curSize = LG.roundSize();
    var sizeBtns = LG.ROUND_SIZES.map(function (sz) {
      var label = sz === 0 ? '不限' : (sz + ' 个');
      var on = (curSize === sz) ? ' style="background:#1e4a6e;border-color:#5bb8ff;color:#bfe4ff"' : '';
      return '<button class="btn rwBtn" data-sz="' + sz + '"' + on + ' style="flex:1;font-size:2.6vmin;' +
        'padding:1vmin .4vmin">' + label + '</button>';
    }).join('');
    rw.innerHTML =
      '<div style="font-size:2.6vmin;color:#8794a7;margin-bottom:1vmin">一局练几个词</div>' +
      '<div style="display:flex;gap:1vmin">' + sizeBtns + '</div>';
    box.appendChild(rw);
    Array.from(rw.querySelectorAll('.rwBtn')).forEach(function (btn) {
      btn.onclick = function () {
        var sz = parseInt(btn.getAttribute('data-sz'), 10);
        LG.setRoundSize(sz);
        Array.from(rw.querySelectorAll('.rwBtn')).forEach(function (x) {
          x.style.background = '';
          x.style.borderColor = '';
          x.style.color = '';
        });
        btn.style.background = '#1e4a6e';
        btn.style.borderColor = '#5bb8ff';
        btn.style.color = '#bfe4ff';
        LG.toast(sz === 0 ? '不限制本局词数' : ('一局练 ' + sz + ' 个词'));
      };
    });

    /* 粘词表入口放在词库面板最下面：上面是现成词库，下面是自己的 */
    var pw = document.createElement('div');
    pw.style.cssText = 'margin-top:2.4vmin;border-top:1px solid #2a3646;padding-top:2vmin';
    pw.innerHTML =
      '<div style="font-size:2.6vmin;color:#8794a7;margin-bottom:1.2vmin;line-height:1.6">' +
        '或者粘一份自己的词表 —— 一行一个，英文和中文用逗号、空格或 Tab 隔开</div>' +
      '<textarea id="dictPaste" ' +
        'placeholder="library,图书馆&#10;playground 操场&#10;breakfast&#9;早餐" ' +
        'style="width:100%;height:18vmin;background:#11161d;border:1.6px solid #2a3646;' +
        'border-radius:1.2vmin;color:#eef3f9;font-size:2.8vmin;padding:1.2vmin;' +
        'box-sizing:border-box;resize:vertical;font-family:inherit"></textarea>' +
      '<button class="btn" id="dictPasteGo" style="margin-top:1.2vmin;width:100%">' +
        '生成词库，立刻能玩</button>';
    box.appendChild(pw);
    pw.querySelector('#dictPasteGo').onclick = function () {
      var ta = document.getElementById('dictPaste');
      var list = LG.parseWordList(ta ? ta.value : '');
      if (!list.length) {
        LG.toast('没认出词。一行一个，写成「library,图书馆」这样');
        return;
      }
      setDict(list, '我的词表');
      document.getElementById('picker').classList.remove('on');
      LG.toast('已导入 ' + list.length + ' 个词，可以开始玩了');
    };

    document.getElementById('picker').classList.add('on');
  }

  function loadFile(fn, label) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', './dict/' + fn, true);
    xhr.onload = function () {
      try {
        var j = JSON.parse(xhr.responseText);
        setDict(j.words || [], j.name || label || '内置词库', j.subject || 'en', fn);
      } catch (e) { console.warn(e); }
    };
    xhr.onerror = function () { console.warn('内置词库读取失败（file:// 下用「导入」）'); };
    xhr.send();
  }

  document.getElementById('btnDict').onclick = openDict;
  document.getElementById('dictName').onclick = openDict;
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

  /* ── 手机竖屏：自动盖一层「请把手机横过来」 ──
     借 word-defense 的做法：竖屏不比手速，转横屏再继续。纯 CSS 媒体查询，
     不影响桌面；壳里的玩法都不必自己处理。 */
  function setupRotateHint() {
    if (document.getElementById('rotateHint')) return;
    var st = document.createElement('style');
    st.textContent =
      '#rotateHint{display:none;position:fixed;inset:0;z-index:9999;background:#0b0f14;' +
        'color:#eef3f9;align-items:center;justify-content:center;flex-direction:column;gap:14px;' +
        'text-align:center;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}' +
      '#rotateHint .ico{font-size:64px;animation:rh 1.6s ease-in-out infinite}' +
      '@keyframes rh{0%,100%{transform:rotate(0)}50%{transform:rotate(90deg)}}' +
      '#rotateHint .t{font-size:20px;font-weight:800}' +
      '#rotateHint .s{font-size:14px;color:#8794a7}' +
      '@media (orientation:portrait) and (max-width:820px){#rotateHint{display:flex}}' +
      '#rotateHint.noRh{display:none!important}' +
      '#rotateHint .noRhBtn{font-size:15px;font-weight:800;padding:10px 18px;border-radius:10px;' +
        'background:#1b2230;border:1.5px solid #2a3442;color:#5bb8ff;cursor:pointer}';
    document.head.appendChild(st);
    var box = document.createElement('div');
    box.id = 'rotateHint';
    box.innerHTML = '<div class="ico">📱</div><div class="t">请把手机横过来</div>' +
      '<div class="s">横屏后继续玩；不能横屏（或横屏看不到界面）就点下面</div>';
    var noRhBtn = document.createElement('button');
    noRhBtn.className = 'noRhBtn';
    noRhBtn.textContent = '仍然竖屏继续 →';
    noRhBtn.onclick = function () {
      box.classList.add('noRh');
      try { window.LG_VERTICAL_OK = true; } catch (e) {}
    };
    box.appendChild(noRhBtn);
    document.body.appendChild(box);
  }

  /* ── 启动 ── */
  document.addEventListener('DOMContentLoaded', function () {
    setupRotateHint();
    setTimeout(function () {
      var saved = LG.load('dict', null);
      if (saved && saved.list && saved.list.length) {
        LG.dict = saved.list;
        LG.dictName = saved.name || '自定义';
        document.getElementById('dictName').textContent = LG.dictName + ' · ' +
      (SUBJECT_NAMES[LG.subject] || '') + ' · ' + LG.dict.length + ' 词';
        buildMenu();
      } else {
        loadFile('g4-u1to9.json', '四年级上册 · 全册复习');
        setTimeout(buildMenu, 350);
      }
    }, 0);
  });
  window.addEventListener('load', function () { setTimeout(buildMenu, 400); });
})();
