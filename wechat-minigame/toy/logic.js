/* 今日5词 · 纯逻辑（不碰 DOM，方便 Node 直接测）
   约定：词 = {n:英文, t:中文, p:音标, u:单元} */
(function (root) {
  var L = {};

  L.shuffle = function (a, rng) {
    rng = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  /* 从某个单元抽 n 个不重复的词；该单元不够就从全册补 */
  L.pickRound = function (words, unit, n, rng) {
    n = n || 5;
    var pool = (unit === 'all' ? words : words.filter(function (w) { return w.u === Number(unit); })).slice();
    if (pool.length < n) {
      var seen = pool.map(function (w) { return w.n; });
      words.forEach(function (w) { if (seen.indexOf(w.n) < 0 && pool.length < n) pool.push(w); });
    }
    if (pool.length > n) L.shuffle(pool, rng);
    return pool.slice(0, n);
  };

  /* 4 选 1：默认给中文释义，field='n' 时给英文单词 */
  L.options = function (words, correct, rng, field) {
    rng = rng || Math.random;
    field = field || 't';
    var out = [correct[field]], seen = [correct[field]];
    var d = words.filter(function (w) { return w.n !== correct.n && w[field] !== correct[field]; });
    L.shuffle(d, rng);
    for (var i = 0; i < d.length && out.length < 4; i++) {
      if (seen.indexOf(d[i][field]) < 0) { seen.push(d[i][field]); out.push(d[i][field]); }
    }
    return L.shuffle(out, rng);
  };

  L.mult = function (streak) { return streak >= 8 ? 2 : streak >= 5 ? 1.5 : streak >= 3 ? 1.2 : 1; };

  L.newRound = function (list) {
    return { list: list.map(function (w) { return { w: w, ok: null, tries: 0 }; }), i: 0, hearts: 3, score: 0, streak: 0 };
  };

  /* 答一题。错词即使后面答对，「曾经错」也会留痕 */
  L.answer = function (state, ok, history) {
    if (!state || state.i >= state.list.length) return state;
    var item = state.list[state.i], key = item.w.n;
    var h = history[key] || (history[key] = { right: 0, wrong: 0 });
    item.tries++;
    if (ok) {
      item.ok = true; h.right++; state.streak++;
      state.score += Math.round(10 * L.mult(state.streak));
    } else {
      item.ok = false; h.wrong++; state.streak = 0; state.hearts--;
      state.score = Math.max(0, state.score - 3);
    }
    state.i++;
    return state;
  };

  L.done = function (state) { return !!state && state.i >= state.list.length; };
  L.alive = function (state) { return !!state && state.hearts > 0; };

  /* 结算：错过的词排在前面，橙字标「错 n 次 · 已订正」 */
  L.summary = function (state, history) {
    var rows = state.list.map(function (it) {
      var h = history[it.w.n] || { right: 0, wrong: 0 };
      return { n: it.w.n, t: it.w.t, wrong: h.wrong, everWrong: h.wrong > 0, ok: it.ok };
    });
    rows.sort(function (a, b) { return (b.everWrong ? 1 : 0) - (a.everWrong ? 1 : 0); });
    return {
      rows: rows,
      total: rows.length,
      right: rows.filter(function (r) { return r.ok; }).length,
      wrongNow: rows.filter(function (r) { return !r.ok; }).length,
      score: state.score,
      hearts: state.hearts
    };
  };

  root.TOY = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
