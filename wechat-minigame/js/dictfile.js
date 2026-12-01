/* 词库文件层：学生自己的词库
   - 从微信聊天选 JSON（wx.chooseMessageFile）→ 读 → 校验 → 存 USER_DATA_PATH/user_dicts/
   - 粘贴文本（每行「word 中文」）→ 转成同样的 JSON 结构
   - 索引存 wx Storage（lg_userdicts），正文存文件，两边对不上时以文件为准
   校验失败一律返回 {err}，不抛异常。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var IDX = 'userdicts';
  var MAX_WORDS = 2000;

  function WX() { return (typeof wx !== 'undefined' && wx) ? wx : null; }

  function getFs() {
    var w = WX();
    try { return (w && w.getFileSystemManager) ? w.getFileSystemManager() : null; } catch (e) { return null; }
  }

  function baseDir() {
    var w = WX();
    var base = (w && w.env && w.env.USER_DATA_PATH) ? w.env.USER_DATA_PATH : '';
    return base ? base + '/user_dicts' : '';
  }

  function ensureDir() {
    var fs = getFs(), dir = baseDir();
    if (!fs || !dir) return false;
    try { fs.accessSync(dir); return true; } catch (e) {}
    try { fs.mkdirSync(dir, true); return true; } catch (e) { return false; }
  }

  function readIdx() {
    try {
      var v = LG.store.load(IDX, []);
      return Object.prototype.toString.call(v) === '[object Array]' ? v : [];
    } catch (e) { return []; }
  }
  function writeIdx(arr) {
    try { LG.store.save(IDX, arr); } catch (e) {}
  }

  /* 存/删之后刷新下拉列表（dictfile 只依赖 LG.dicts 这一个出口） */
  function refresh() {
    try {
      if (LG.dicts && LG.dicts.setUser) LG.dicts.setUser(loadUser());
    } catch (e) {}
  }

  /* ── 校验 JSON ──
     接受三种写法：
       [{n,t}]  /  [{name,trans}]  /  [{word, meaning}]
       或 { name, words:[...] }
     每条的序号从 1 报，方便学生自己回去改第几条。 */
  function validate(raw) {
    var obj = raw;
    if (typeof obj === 'string') {
      try { obj = JSON.parse(obj); }
      catch (e) { return { err: '格式不对：这不是合法的 JSON（' + e.message.slice(0, 40) + '）' }; }
    }
    if (!obj || typeof obj !== 'object') return { err: '格式不对，缺 words 数组' };

    var arr = null, name = '';
    if (Object.prototype.toString.call(obj) === '[object Array]') arr = obj;
    else if (Object.prototype.toString.call(obj.words) === '[object Array]') {
      arr = obj.words;
      name = typeof obj.name === 'string' ? obj.name.trim() : '';
    } else return { err: '格式不对，缺 words 数组' };

    if (!arr.length) return { err: '格式不对，words 是空的（一个词都没有）' };
    if (arr.length > MAX_WORDS) return { err: '词太多了（' + arr.length + ' 个），一次最多 ' + MAX_WORDS + ' 个' };

    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var w = arr[i];
      if (!w || typeof w !== 'object') return { err: '格式不对：第 ' + (i + 1) + ' 条不是对象' };
      var n = w.n || w.name || w.word;
      var t = w.t || w.trans || w.mean || w.meaning;
      if (typeof n !== 'string' || !n.trim()) return { err: '格式不对：第 ' + (i + 1) + ' 条缺 name（英文词）' };
      if (typeof t !== 'string' || !t.trim()) return { err: '格式不对：第 ' + (i + 1) + ' 条缺 trans（中文意思）' };
      out.push({
        n: n.trim().slice(0, 40),
        t: t.trim().slice(0, 60),
        p: typeof w.p === 'string' ? w.p.slice(0, 40) : '',
        u: 0
      });
    }
    return { words: out, name: name };
  }

  /* ── 文本转 JSON ──
     每行一个，支持：
       excited 兴奋的
       worried,担忧的
       Take it easy. 放轻松。
     找第一个中文字的位置切：前面是英文、后面是意思，这样多词短语不会被劈开。 */
  var CJK = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/;

  function parseText(text) {
    var lines = String(text || '').split(/\r?\n/);
    var out = [], bad = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].replace(/^\s+|\s+$/g, '');
      if (!ln || ln.charAt(0) === '#') continue;
      var n = '', t = '';
      var idx = ln.search(CJK);
      if (idx > 0) {
        n = ln.slice(0, idx).replace(/[\s,，\t:：]+$/, '');
        t = ln.slice(idx).replace(/^\s+/, '');
      } else if (idx === 0) { bad.push(i + 1); continue; }
      else {
        var m = ln.match(/^([^\s,，\t]+)[\s,，\t]+(.+)$/);
        if (!m) { bad.push(i + 1); continue; }
        n = m[1].trim(); t = m[2].trim();
      }
      if (!n || !t) { bad.push(i + 1); continue; }
      out.push({ n: n.slice(0, 40), t: t.slice(0, 60), p: '', u: 0 });
    }
    if (!out.length) return { err: '没认出单词。每行要像「excited 兴奋的」这样，英文在前、中文在后' };
    if (out.length > MAX_WORDS) return { err: '词太多了（' + out.length + ' 个），一次最多 ' + MAX_WORDS + ' 个' };
    return { words: out, bad: bad };
  }

  /* ── 落盘 ── */
  function saveUser(name, words) {
    var fs = getFs();
    if (!fs) return { err: '当前环境不支持文件存储（没有 FileSystemManager）' };
    if (!ensureDir()) return { err: '建不了 user_dicts 目录' };
    /* 文件名用时间戳 id，只求唯一。同一毫秒里连导两次会撞名，
       所以撞上了就加序号，别互相覆盖（机器快的时候真的会撞） */
    var id = 'ud' + Date.now().toString(36);
    var file = baseDir() + '/' + id + '.json';
    var dup = 1;
    while (fs.accessSync) {
      var used = false;
      try { fs.accessSync(file); used = true; } catch (e) { used = false; }
      if (!used) break;
      id = 'ud' + Date.now().toString(36) + '_' + (dup++);
      file = baseDir() + '/' + id + '.json';
    }
    /* 名字只用来显示，不参与路径（路径是时间戳 id），别乱替换字符 */
    var clean = String(name || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 24) || ('我的词库 ' + words.length + ' 词');
    var body = JSON.stringify({ name: clean, words: words });
    try {
      if (fs.writeFileSync) fs.writeFileSync(file, body, 'utf8');
      else return { err: '当前环境写不了文件（缺 writeFileSync）' };
    } catch (e) {
      return { err: '写文件失败：' + (e && (e.errMsg || e.message) || '') };
    }
    var idx = readIdx();
    idx.push({ id: id, name: clean, count: words.length, path: file });
    writeIdx(idx);
    refresh();
    return { dict: { id: id, name: clean, short: clean, count: words.length, words: words, user: true } };
  }

  /* ── 读全部私有词库（顺带清理失效索引）── */
  function loadUser() {
    var fs = getFs();
    var idx = readIdx();
    if (!fs) return [];
    var out = [], keep = [];
    for (var i = 0; i < idx.length; i++) {
      var it = idx[i];
      if (!it || !it.path) continue;
      try {
        var txt = fs.readFileSync(it.path, 'utf8');
        if (txt && txt.data !== undefined) txt = txt.data;
        var obj = JSON.parse(txt);
        var v = validate(obj);
        if (v.err) continue;
        var nm = it.name || v.name || '我的词库';
        out.push({ id: it.id, name: nm + '（' + v.words.length + ' 词）', short: nm, count: v.words.length, words: v.words, user: true });
        keep.push(it);
      } catch (e) { /* 文件没了或被改坏 → 丢掉这条索引 */ }
    }
    if (keep.length !== idx.length) writeIdx(keep);
    return out;
  }

  function delUser(id) {
    var fs = getFs();
    var idx = readIdx(), keep = [], path = '';
    for (var i = 0; i < idx.length; i++) {
      if (idx[i].id === id) path = idx[i].path; else keep.push(idx[i]);
    }
    writeIdx(keep);
    if (fs && path) { try { fs.unlinkSync(path); } catch (e) {} }
    refresh();
    return true;
  }

  /* ── 从微信聊天选文件（异步）──
     cb({dict}) 成功 / cb({err}) 失败；用户取消不算错误，回调 {cancel:true} */
  function pickFile(cb) {
    var w = WX();
    cb = cb || function () {};
    if (!w || !w.chooseMessageFile) {
      cb({ err: '这个版本不支持从聊天选文件（需要基础库 2.5.0 以上）' });
      return;
    }
    w.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['json'],
      success: function (res) {
        var f = res && res.tempFiles && res.tempFiles[0];
        if (!f) { cb({ err: '没选到文件' }); return; }
        var fs = getFs();
        if (!fs) { cb({ err: '当前环境读不了文件' }); return; }
        var fileName = String(f.name || '').replace(/\.json$/i, '');
        fs.readFile({
          filePath: f.path,
          encoding: 'utf8',
          success: function (r) {
            var v = validate(r.data);
            if (v.err) { cb({ err: v.err }); return; }
            cb(saveUser(v.name || fileName, v.words));
          },
          fail: function (e) { cb({ err: '读不了这个文件：' + ((e && e.errMsg) || '') }); }
        });
      },
      fail: function (e) {
        var msg = (e && e.errMsg) || '';
        if (/cancel/.test(msg)) cb({ cancel: true });
        else cb({ err: '选文件失败：' + msg });
      }
    });
  }

  LG.dictfile = {
    validate: validate,
    parseText: parseText,
    saveUser: saveUser,
    loadUser: loadUser,
    delUser: delUser,
    pickFile: pickFile,
    dir: baseDir,
    available: function () { return !!getFs(); }
  };
})(LG);
