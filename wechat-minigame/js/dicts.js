/* 词库注册表：内置词库按 Unit 切片 + 学生自己导入的词库
   —— 只负责「现在是哪本、有哪些本」，不碰 SRS。
      SRS 记录按**词名**存（lg_srs），换词库不清档，同一个词在不同词库里共用进度。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var builtin = [];   // 内置：全册 + Unit 1..9
  var user = [];      // 导入的
  var curId = 'all';

  function makeBase() {
    var base = LG.dict;
    builtin = [];
    if (!base || !base.words) return;
    builtin.push({
      id: 'all',
      name: base.name || '全册',
      short: '全册',
      words: base.words,
      count: base.words.length
    });
    var units = [];
    base.words.forEach(function (w) {
      var u = w.u | 0;
      if (u > 0 && units.indexOf(u) < 0) units.push(u);
    });
    units.sort(function (a, b) { return a - b; });
    units.forEach(function (u) {
      var ws = base.words.filter(function (w) { return (w.u | 0) === u; });
      if (!ws.length) return;
      builtin.push({
        id: 'u' + u,
        name: 'Unit ' + u + '（' + ws.length + ' 词）',
        short: 'Unit ' + u,
        words: ws,
        count: ws.length
      });
    });
  }

  function all() { return builtin.concat(user); }

  function get(id) {
    var a = all();
    for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }

  function cur() { return get(curId) || builtin[0] || { id: 'all', name: '—', short: '—', words: [], count: 0 }; }

  LG.dicts = {
    all: all,
    get: get,
    cur: cur,
    curId: function () { return cur().id; },
    words: function () { return cur().words; },
    count: function () { return cur().count; },
    name: function () { return cur().name; },
    short: function () { return cur().short; },
    /* 表头按钮上的字：全册 147 词 / Unit 3 · 14 词 / Unit10 自编 · 2 词 */
    label: function () {
      var c = cur();
      if (c.id === 'all') return c.short + ' ' + c.count + ' 词';
      return c.short + ' · ' + c.count + ' 词';
    },
    /* 换词库：只改指针 + 记住选择，**不动 lg_srs** */
    setId: function (id) {
      if (!get(id)) return false;
      curId = id;
      try { LG.store.save('dictId', id); } catch (e) {}
      return true;
    },
    /* 导入的私有词库（由 js/dictfile.js 读出来） */
    setUser: function (arr) {
      user = arr || [];
      if (!get(curId)) curId = 'all';
    },
    userList: function () { return user.slice(); },
    /* 启动时恢复上次选的词库 */
    restore: function () {
      try {
        var id = LG.store.load('dictId', '');
        if (id && get(id)) curId = id;
      } catch (e) {}
    },
    reloadBuiltin: function () { makeBase(); }
  };

  makeBase();
})(LG);
