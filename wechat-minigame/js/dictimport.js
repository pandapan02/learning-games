/* 词库导入面板（手画弹层）
   两条路：① 从微信聊天选 JSON 文件  ② 粘贴逐行文本（excited 兴奋的 / worried,担忧的）
   小游戏里没有 DOM，input 框只能自己画：点文本框 → wx.showKeyboard({multiple:true}) 拉起
   多行键盘，wx.onKeyboardInput 把整段值推回来，再画到 Canvas 上。
   导入成功后回调 LG.imp.onDone(dict)，由 game.js 负责刷新列表 + 重开玩法。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var MENU = { x: 24, w: 342, y: 180, h: 382 };
  var PAST = { x: 24, w: 342, y: 110, h: 470 };
  var BOX = { x: 40, y: 170, w: 310, h: 200 };

  var mode = '';          // '' 关闭 / 'menu' / 'paste'
  var text = '';
  var err = '';
  var busy = false;
  var kbBound = false;

  function WX() { return (typeof wx !== 'undefined' && wx) ? wx : null; }
  function repaint() { if (LG.redraw) LG.redraw(); }

  function openSheet() {
    mode = 'menu'; text = ''; err = ''; busy = false;
  }
  function close() {
    mode = ''; text = ''; err = ''; busy = false;
    hideKb();
  }
  function isOpen() { return !!mode; }

  /* ── 键盘 ── */
  function bindKb() {
    if (kbBound) return;
    kbBound = true;
    var w = WX();
    if (!w) return;
    if (w.onKeyboardInput) {
      w.onKeyboardInput(function (res) {
        if (mode !== 'paste') return;
        text = String((res && res.value) || '');
        repaint();
      });
    }
    if (w.onKeyboardConfirm) {
      w.onKeyboardConfirm(function () { hideKb(); });
    }
  }
  function showKb() {
    var w = WX();
    bindKb();
    if (!w || !w.showKeyboard) {
      err = '这个微信版本不支持键盘输入（要基础库 2.9.0 以上），请改用「从微信聊天选 JSON 文件」';
      repaint();
      return;
    }
    w.showKeyboard({
      defaultValue: text,
      maxLength: 4000,
      multiple: true,
      confirmHold: true,
      confirmType: 'done'
    });
  }
  function hideKb() {
    var w = WX();
    try { if (w && w.hideKeyboard) w.hideKeyboard(); } catch (e) {}
  }

  /* ── 日期短标签，给粘贴导入的词库起名（词数由表头 label 统一补） ── */
  function todayLabel() {
    var d = new Date();
    var hh = d.getHours(), mm = d.getMinutes();
    return '导入 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' +
      (hh < 10 ? '0' + hh : hh) + ':' + (mm < 10 ? '0' + mm : mm);
  }

  /* ── 导入动作 ── */
  function doFile() {
    if (busy) return;
    busy = true; err = '';
    LG.dictfile.pickFile(function (r) {
      busy = false;
      if (r && r.cancel) { repaint(); return; }
      if (!r || r.err) { err = (r && r.err) || '导入失败'; repaint(); return; }
      success(r.dict);
    });
  }

  function doPaste() {
    var r = LG.dictfile.parseText(text);
    if (r.err) { err = r.err; repaint(); return null; }
    var res = LG.dictfile.saveUser(todayLabel(), r.words);
    if (res.err) { err = res.err; repaint(); return null; }
    var extra = (r.bad && r.bad.length) ? ('（跳过 ' + r.bad.length + ' 行认不出的：第 ' + r.bad.slice(0, 3).join('、') + ' 行）') : '';
    success(res.dict, extra);
    return res.dict;
  }

  function success(dict, extra) {
    mode = ''; busy = false;
    hideKb();
    if (LG.imp.onDone) LG.imp.onDone(dict, extra || '');
  }

  /* ── 画 ── */
  function draw() {
    if (!mode) return;
    var u = LG.ui;
    u.rect(0, 0, u.W, u.H, 'rgba(6,9,14,.72)');
    u.zone('__imp_mask', 0, 0, u.W, u.H);
    if (mode === 'menu') drawMenu(u); else drawPaste(u);
  }

  function drawMenu(u) {
    var P = MENU;
    var inner = P.w - 48;
    u.roundRect(P.x, P.y, P.w, P.h, 18, '#1d242e', '#2c3646');
    u.zone('__imp_panel', P.x, P.y, P.w, P.h);

    u.text('导入词库', P.x + 24, P.y + 40, 21, '#eef3f9', 'left');
    u.text('两条路，随便走哪条：', P.x + 24, P.y + 74, 13, '#8794a7', 'left');

    u.button('__imp_file', busy ? '读文件中…' : '① 从微信聊天选 JSON 文件',
      P.x + 24, P.y + 100, inner, 54, { bg: '#243027', color: '#8fdca8', size: 16 });
    u.button('__imp_paste', '② 粘贴文本（每行一个词）',
      P.x + 24, P.y + 164, inner, 54, { bg: '#222c38', size: 16 });

    u.text('每条要有英文和中文（name/trans 或 n/t）', P.x + 24, P.y + 242, 12, '#6b7688', 'left');
    u.text('缺字段会指出第几条', P.x + 24, P.y + 262, 12, '#6b7688', 'left');
    u.text('文件可先发到微信「文件传输助手」，再来这里选', P.x + 24, P.y + 282, 12, '#6b7688', 'left');

    var tip = '';
    if (!LG.dictfile.available()) tip = '当前环境没有文件系统，只能用②粘贴';
    else if (err) tip = err;
    if (tip) u.text(u.fit(tip, inner, 12), P.x + 24, P.y + 306, 12, '#ff8a8a', 'left');

    u.button('__imp_close', '关闭', P.x + 24, P.y + 322, inner, 40,
      { bg: 'rgba(0,0,0,0)', color: '#8794a7', size: 15 });
  }

  function drawPaste(u) {
    var P = PAST;
    var inner = P.w - 48;
    u.roundRect(P.x, P.y, P.w, P.h, 18, '#1d242e', '#2c3646');
    u.zone('__imp_panel', P.x, P.y, P.w, P.h);
    u.text('粘贴单词表', P.x + 24, P.y + 34, 21, '#eef3f9', 'left');

    /* 文本框：画出来的，点一下才拉键盘 */
    u.roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 12, '#141a22', '#2c3646');
    u.zone('__imp_box', BOX.x, BOX.y, BOX.w, BOX.h);

    var lines = text ? u.wrap(text + '▏', BOX.w - 24, 14) : [];
    var lh = 21;
    var maxLines = Math.floor((BOX.h - 24) / lh);
    var shown = lines.length > maxLines ? lines.slice(lines.length - maxLines) : lines;
    if (!lines.length) {
      u.text('点这里打字，每行一个：', BOX.x + 12, BOX.y + 26, 13, '#5d6879', 'left');
      u.text('excited 兴奋的', BOX.x + 12, BOX.y + 50, 13, '#5d6879', 'left');
      u.text('worried,担忧的', BOX.x + 12, BOX.y + 74, 13, '#5d6879', 'left');
    } else {
      for (var i = 0; i < shown.length; i++) {
        u.text(shown[i], BOX.x + 12, BOX.y + 20 + i * lh, 14, '#eef3f9', 'left');
      }
    }

    var cnt = text ? text.split(/\r?\n/).filter(function (s) { return s.trim(); }).length : 0;
    u.text('已输入 ' + cnt + ' 行 · 英文在前、中文在后', P.x + 24, BOX.y + BOX.h + 22, 12, '#8794a7', 'left');
    u.text('逗号或空格隔开都行，一行一个词', P.x + 24, BOX.y + BOX.h + 40, 12, '#6b7688', 'left');

    if (err) u.text(u.fit(err, inner, 12), P.x + 24, BOX.y + BOX.h + 62, 12, '#ff8a8a', 'left');

    u.button('__imp_ok', '导入', P.x + 24, BOX.y + BOX.h + 82, 150, 50,
      { bg: '#243027', color: '#8fdca8', size: 17 });
    u.button('__imp_clear', '清空', P.x + 190, BOX.y + BOX.h + 82, 128, 50,
      { bg: '#222c38', size: 16 });
    u.button('__imp_back', '返回', P.x + 24, P.y + P.h - 70, inner, 42,
      { bg: 'rgba(0,0,0,0)', color: '#8794a7', size: 15 });
  }

  /* ── 触摸（点按即生效，这一层不需要拖动） ── */
  function tap(x, y) {
    if (!mode) return false;
    var id = LG.ui.hit(x, y);
    if (!id) return false;
    if (id === '__imp_mask') { close(); return true; }
    if (id === '__imp_panel' || id === '__imp_box') {
      if (id === '__imp_box' && mode === 'paste') showKb();
      return true;
    }
    if (id === '__imp_close' || id === '__imp_back') {
      if (mode === 'paste' && id === '__imp_back') { hideKb(); mode = 'menu'; err = ''; return true; }
      close();
      return true;
    }
    if (id === '__imp_file') { doFile(); return true; }
    if (id === '__imp_paste') { mode = 'paste'; err = ''; text = ''; return true; }
    if (id === '__imp_clear') { text = ''; err = ''; hideKb(); return true; }
    if (id === '__imp_ok') { doPaste(); return true; }
    return true;
  }

  LG.imp = {
    isOpen: isOpen,
    open: openSheet,
    close: close,
    draw: draw,
    tap: tap,
    mode: function () { return mode; },
    text: function () { return text; },
    setText: function (t) { text = String(t == null ? '' : t); },  // 验证器 / 演示用
    err: function () { return err; },
    doPaste: doPaste,
    onDone: null
  };
})(LG);
