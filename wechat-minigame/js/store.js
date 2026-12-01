/* 学习游戏盒 · 存档（wx Storage 版）
   逻辑照搬 reference/web-games/shell.js 的 LG.save/load、SRS 引擎、错题本、成绩码、宠物成长。
   localStorage → wx.setStorageSync/getStorageSync（mock-wx.js 提供同名 API）。
   挂到 LG.store / LG.srs / LG.wrongBook / LG.makeCode / LG.pet 等，供 game.js 与玩法调用。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var DAY = 86400000;
  var PREFIX = 'lg_';

  function save(k, v) {
    try {
      wx.setStorageSync(PREFIX + k, v);
    } catch (e) {}
  }
  function load(k, d) {
    try {
      var v = wx.getStorageSync(PREFIX + k);
      if (v === '' || v === null || v === undefined) return d;
      return v;
    } catch (e) { return d; }
  }

  /* ── SRS 引擎：所有玩法共用一套排期 ──
     grade: 0=不认识 1=模糊 2=认识
     intervalDays(lv) = min(180, 1.9^lv)
     g=0 → lv归零、1分钟后再来
     g=1 → lv至少1、0.6倍间隔
     g=2 → lv+1、完整间隔 */
  var srs = {
    all: function () { return load('srs', {}); },
    get: function (w) { return srs.all()[w] || null; },
    intervalDays: function (lv) { return Math.min(180, Math.pow(1.9, Math.max(0, lv))); },
    grade: function (w, g) {
      var a = srs.all();
      var c = a[w] || { lv: 0, due: 0, seen: 0, right: 0, wrong: 0 };
      c.seen = (c.seen || 0) + 1;
      var t = Date.now();
      if (g === 0) {
        c.lv = 0; c.wrong = (c.wrong || 0) + 1; c.due = t + 60000;
      } else if (g === 1) {
        c.lv = Math.max(1, c.lv || 1); c.right = (c.right || 0) + 1;
        c.due = t + srs.intervalDays(c.lv) * 0.6 * DAY;
      } else {
        c.lv = (c.lv || 0) + 1; c.right = (c.right || 0) + 1;
        c.due = t + srs.intervalDays(c.lv) * DAY;
      }
      a[w] = c;
      save('srs', a);
      return c;
    },
    /* 今日队列：到期复习 + 新词，交错排 */
    queue: function (dict, newPerDay) {
      var a = srs.all(), t = Date.now();
      var due = dict.filter(function (d) { return a[d.n] && a[d.n].due <= t; });
      var fresh = dict.filter(function (d) { return !a[d.n]; }).slice(0, newPerDay || 15);
      var q = [];
      for (var i = 0; i < Math.max(due.length, fresh.length); i++) {
        if (due[i]) q.push(due[i]);
        if (fresh[i]) q.push(fresh[i]);
      }
      return q;
    },
    stats: function () {
      var a = srs.all(), seen = 0, master = 0, t = Date.now(), due = 0;
      for (var k in a) {
        seen++;
        if ((a[k].lv || 0) >= 5) master++;
        if (a[k].due <= t) due++;
      }
      return { seen: seen, master: master, due: due };
    }
  };
  LG.srs = srs;

  /* ── 错题本：记错过，或还没背熟(lv<2) ── */
  LG.wrongBook = function (dict) {
    var s = srs.all(), out = [];
    (dict || LG.dict.words || []).forEach(function (w) {
      var c = s[w.n];
      if (!c) return;
      if ((c.wrong || 0) > 0 || (c.lv || 0) < 2) {
        out.push({ word: w.n, ans: w.t, lv: c.lv || 0, wrong: c.wrong || 0, right: c.right || 0, due: c.due || 0 });
      }
    });
    out.sort(function (a, b) {
      if (b.wrong !== a.wrong) return b.wrong - a.wrong;
      return a.lv - b.lv;
    });
    return out;
  };

  /* ── 成绩码：名字,答对/总题,用时秒,校验位 ── */
  function codeHash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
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
    if (parts.length < 4) return { err: '格式不对' };
    var name = parts[0].trim().slice(0, 8);
    var m = parts[1].trim().match(/^(\d+)\s*\/\s*(\d+)$/);
    if (!m) return { err: '分数格式不对' };
    var sec = parseInt(parts[2], 10);
    var body = name + ',' + m[1] + '/' + m[2] + ',' + (isNaN(sec) ? 0 : sec);
    if (codeHash(body) !== parts[3].trim()) return { err: '校验不过（分数可能被改过）' };
    return { name: name, right: parseInt(m[1], 10), total: parseInt(m[2], 10), sec: isNaN(sec) ? 0 : sec };
  };

  /* ── 宠物成长（简化版：只保留成长值/等级，不画图鉴） ──
     原版：答对 +1 成长值，单局最多 10 点；Lv1-3 幼体/4-6 少年/7-9 成体 */
  var PET_CURVE = [15, 30, 60, 60, 60, 60, 60, 60];
  function petTotalTo(lv) {
    var acc = 0;
    for (var i = 0; i < Math.min(lv - 1, PET_CURVE.length); i++) acc += PET_CURVE[i];
    return acc;
  }
  LG.pet = function () {
    var p = load('pet', null);
    if (!p || typeof p !== 'object') p = { growth: 0, round: 0 };
    if (typeof p.growth !== 'number') p.growth = 0;
    if (typeof p.round !== 'number') p.round = 0;
    return p;
  };
  LG.petLevel = function () {
    var g = LG.pet().growth, lv = 1;
    for (var i = 1; i <= 8; i++) { if (g >= petTotalTo(i + 1)) lv = i + 1; else break; }
    return lv;
  };
  LG.petGain = function () {
    var p = LG.pet();
    p.round++;
    save('pet', p);
  };
  /* 一局结束提交成长值（单局最多 10 点），返回成长结果 */
  LG.petCommit = function (right, total) {
    var p = LG.pet();
    var before = LG.petLevel();
    var gain = Math.min(p.round, 10);
    if (total >= 3 && right / total >= 0.8) gain += 3;
    p.growth += gain;
    p.round = 0;
    p.lastSeen = Date.now();
    save('pet', p);
    var after = LG.petLevel();
    return { gain: gain, total: p.growth, level: after, up: after > before };
  };

  /* ── 局内计数 + 每局成绩存档 ── */
  LG.round = { total: 0, right: 0, start: 0 };
  LG.roundBegin = function () {
    LG.round.total = 0; LG.round.right = 0; LG.round.start = Date.now();
    var p = LG.pet(); p.round = 0; save('pet', p);
  };
  /* grade 兼容玩法 onResult(word, ok, score) 的 g 值：
     玩法传 2=对、0=错；这里 g=2 记认识，g=0 记不认识 */
  LG.record = function (word, ok, score) {
    var g = ok ? (score >= 2 ? 2 : 1) : 0;
    srs.grade(word, g);
    LG.round.total++;
    if (ok) { LG.round.right++; LG.petGain(); }
    var last = { w: word, ok: !!ok, at: Date.now() };
    save('lastResult', last);
    return last;
  };
  LG.roundEnd = function (msg) {
    if (!LG.round.total) return null;
    var sec = Math.round((Date.now() - LG.round.start) / 1000);
    var result = {
      at: Date.now(),
      right: LG.round.right,
      total: LG.round.total,
      sec: sec,
      msg: msg || '',
      code: LG.makeCode({ name: '学生', right: LG.round.right, total: LG.round.total, sec: sec })
    };
    var hist = load('history', []);
    hist.unshift(result);
    save('history', hist.slice(0, 50));
    var pet = LG.petCommit(LG.round.right, LG.round.total);
    LG.round.total = 0; LG.round.right = 0;
    return { result: result, pet: pet };
  };

  LG.store = { save: save, load: load, prefix: PREFIX };
})(LG);
