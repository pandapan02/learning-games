/* 右上角词库下拉（微信没有原生 select，全手画）
   点按钮 → 半透明遮罩 + 从右上角滑出列表，每行 44px；
   点某行 → 切词库（重开当前玩法）、收起；点遮罩 → 只收起；
   行数超过一屏时可上下拖动滚动（拖动超过 8px 不算点击）。
   换词库不动 lg_srs —— 进度按词名存，学生换 Unit 不丢档。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var ROW = 44;
  var PAD_TOP = 34;        // 面板里标题占的高度
  var PAD_BOT = 8;
  /* 面板跟表头的「词库」按钮同宽同左边界，点完就在正下方展开，一眼能对上 */
  var P = { x: 20, y: 90, w: 352, h: 0 };

  var open = false;
  var off = 0;
  var maxOff = 0;
  var rows = 0;
  var list = [];
  var drag = null;

  function layout() {
    var u = LG.ui;
    list = LG.dicts.all();
    rows = list.length + 1;                       // +1 = 导入词库
    var need = PAD_TOP + rows * ROW + PAD_BOT;
    var maxH = u.H - P.y - 92;                    // 底下留出提示条的位置
    P.h = Math.min(need, maxH);
    var viewH = P.h - PAD_TOP - PAD_BOT;
    maxOff = Math.max(0, rows * ROW - viewH);
    if (off > maxOff) off = maxOff;
    if (off < 0) off = 0;
  }

  function openList() {
    open = true; off = 0; drag = null;
    layout();
  }
  function close() { open = false; drag = null; }

  /* ── 画：遮罩 → 面板 → 行（裁切 + 滚动） ── */
  function draw() {
    if (!open) return;
    var u = LG.ui;
    layout();

    /* 遮罩：占满全屏，点它只收起、不穿透到下面的玩法 */
    u.rect(0, 0, u.W, u.H, 'rgba(6,9,14,.66)');
    u.zone('__dd_mask', 0, 0, u.W, u.H);

    u.roundRect(P.x, P.y, P.w, P.h, 16, '#1d242e', '#2c3646');
    u.zone('__dd_panel', P.x, P.y, P.w, P.h);
    u.text('切换词库', P.x + 18, P.y + 20, 12, '#8794a7', 'left');

    var rowsTop = P.y + PAD_TOP;
    var rowsBottom = P.y + P.h - PAD_BOT;
    var curId = LG.dicts.curId();

    u.save();
    u.clipRect(P.x + 1, rowsTop, P.w - 2, rowsBottom - rowsTop);
    for (var i = 0; i < rows; i++) {
      var ry = rowsTop + i * ROW - off;
      if (ry + ROW < rowsTop || ry > rowsBottom) continue;
      var cy = ry + ROW / 2;

      if (i === list.length) {
        /* 最后一行：导入词库 */
        u.zone('__dd_imp', P.x + 4, ry, P.w - 8, ROW);
        u.text('＋ 导入词库…', P.x + 18, cy, 15, '#6fc08d', 'left');
        continue;
      }

      var d = list[i];
      var isCur = d.id === curId;
      if (isCur) u.roundRect(P.x + 8, ry + 2, P.w - 16, ROW - 4, 10, '#243027');
      u.zone('__dd_r' + i, P.x + 4, ry, P.w - 8, ROW);

      /* 名字可用宽度 = 词数右端 - 词数预留(45) - 左缩进(18)；否则长词库名会压到词数上 */
      var countR = P.w - (d.user ? 48 : 22);
      var nameW = countR - 45 - 18;
      u.text(u.fit(d.short || d.name, nameW, 15), P.x + 18, cy, 15, isCur ? '#8fdca8' : '#eef3f9', 'left');
      u.text(u.fit(d.count + ' 词', 40, 12), P.x + countR, cy, 12, '#8794a7', 'right');
      if (d.user) {
        u.zone('__dd_x' + i, P.x + P.w - 40, ry + ROW / 2 - 14, 28, 28);
        u.text('×', P.x + P.w - 26, cy, 18, '#8794a7');
      }
    }
    u.restore();

    /* 滚动指示：内容超一屏时在右边缘画一小段滑轨 */
    if (maxOff > 0) {
      var trackH = rowsBottom - rowsTop;
      var barH = Math.max(28, trackH * trackH / (rows * ROW));
      var barY = rowsTop + (trackH - barH) * (off / maxOff);
      u.roundRect(P.x + P.w - 5, barY, 3, barH, 2, '#39445a');
    }
  }

  /* ── 触摸：按下先记着，抬手才判定（拖动滚动时不能误点） ── */
  function start(x, y) {
    if (!open) return;
    layout();
    var inPanel = x >= P.x && x <= P.x + P.w && y >= P.y && y <= P.y + P.h;
    drag = { x: x, y: y, off: off, moved: 0, id: LG.ui.hit(x, y), inPanel: inPanel };
  }

  function move(x, y) {
    if (!open || !drag) return false;
    var dy = y - drag.y, dx = x - drag.x;
    var m = Math.abs(dy) > Math.abs(dx) ? Math.abs(dy) : Math.abs(dx);
    if (m > drag.moved) drag.moved = m;
    if (drag.inPanel && drag.moved > 6 && maxOff > 0) {
      var next = drag.off - dy;
      if (next < 0) next = 0;
      if (next > maxOff) next = maxOff;
      if (next !== off) { off = next; return true; }
    }
    return false;
  }

  /* 返回动作交给 game.js 处理：{type:'pick'|'del'|'import'|'close'} */
  function end() {
    var d = drag;
    drag = null;
    if (!open || !d) return null;
    if (d.moved > 8) return null;                 // 滑动，不当作点击
    var id = d.id;
    if (!id) return null;
    if (id === '__dd_mask') return { type: 'close' };
    if (id === '__dd_imp') return { type: 'import' };
    if (id.indexOf('__dd_x') === 0) return { type: 'del', id: list[+id.slice(6)].id };
    if (id.indexOf('__dd_r') === 0) return { type: 'pick', id: list[+id.slice(6)].id };
    return null;
  }

  LG.dd = {
    isOpen: function () { return open; },
    /* 真机上 onTouchStart 有可能重复触发；已经有按压在跟就不再重置，
       否则抬手时会被当成「点遮罩」，面板刚打开就自己关掉。 */
    dragging: function () { return !!drag; },
    open: openList,
    close: close,
    draw: draw,
    start: start,
    move: move,
    end: end,
    panel: function () { return P; },
    offset: function () { return off; },
    maxOffset: function () { return maxOff; },
    rowH: ROW
  };
})(LG);
