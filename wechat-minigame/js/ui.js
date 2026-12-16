/* Canvas UI 库 · 设计空间 390×844 · 双主题（白天绿白 / 黑夜深色）
   浏览器与微信小游戏共用；不依赖 DOM。
   两个环境差异都在这一层吃掉：
     1) 安全区：刘海/状态栏 + 右上角胶囊 + 底部横条 → 内容整体缩放到可用区里居中
     2) 主题：所有颜色在这里过一遍 LG.theme.c()，玩法代码不用管主题 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var W = 390, H = 844;              // 设计空间，玩法按这个算坐标，永不改变
  var dpr = 1, canvas = null, ctx = null;
  var buttons = [];                  // 当前帧可点击区域（重绘时清空重建）

  /* 屏幕与变换：屏幕逻辑宽高 / 缩放 / 内容左上角偏移 */
  var screenW = W, screenH = H, scale = 1, offX = 0, offY = 0;

  function C(color, kind) {
    return LG.theme ? LG.theme.c(color, kind) : color;
  }

  /* opt: { screenW, screenH, box:{x,y,w,h} } —— box 是去掉刘海/胶囊/横条后的可用区 */
  function init(cv, ratio, opt) {
    canvas = cv;
    dpr = ratio || 1;
    opt = opt || {};
    screenW = opt.screenW || W;
    screenH = opt.screenH || H;
    canvas.width = Math.round(screenW * dpr);
    canvas.height = Math.round(screenH * dpr);
    ctx = canvas.getContext('2d');

    var b = opt.box || { x: 0, y: 0, w: screenW, h: screenH };
    scale = Math.min(b.w / W, b.h / H);
    offX = b.x + (b.w - W * scale) / 2;
    offY = b.y + (b.h - H * scale) / 2;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);
  }

  function clear(bg) {
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C(bg || '#0b0e14', 'fill');
    ctx.fillRect(0, 0, screenW, screenH);      // 连两侧留白一起刷，看不出边
    ctx.restore();
    buttons = [];
  }

  function text(str, x, y, size, color, align) {
    if (!ctx) return;
    ctx.fillStyle = C(color || '#eef3f9', 'text');
    ctx.font = 'bold ' + size + 'px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function roundRect(x, y, w, h, r, fill, stroke) {
    if (!ctx) return;
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) { ctx.fillStyle = C(fill, 'fill'); ctx.fill(); }
    if (stroke) { ctx.strokeStyle = C(stroke, 'line'); ctx.lineWidth = 2; ctx.stroke(); }
  }

  /* 纯色块（遮罩、底色带用） */
  function rect(x, y, w, h, fill) {
    if (!ctx) return;
    ctx.fillStyle = C(fill, 'fill');
    ctx.fillRect(x, y, w, h);
  }

  /* 按钮：画出来的同时登记命中区，返回 id 给 touch 用
     统一带 2px 底部投影（按下感），文字自动换行 / 缩字号 / 截断 */
  function button(id, label, x, y, w, h, opt) {
    opt = opt || {};
    var dark = !LG.theme || LG.theme.isDark();
    roundRect(x, y + 2, w, h, 14, dark ? 'rgba(4,7,12,.35)' : 'rgba(27,61,36,.14)');
    roundRect(x, y, w, h - 2, 14, opt.bg || '#1d242e', opt.border || null);
    var size = opt.size || 20, color = opt.color || '#eef3f9';
    if (opt.bg === '#ffc857' || opt.bg === '#eef3f9' || opt.bg === '#8fdca8') color = '#0b0e14';
    if (opt.bg === '#1565C0' || opt.bg === '#C62828' || opt.bg === '#7B1FA2') color = 'white';
    var lines = wrap(label, w - 14, size);
    while (lines.length * (size + 3) > h - 4 && size > 12) { size--; lines = wrap(label, w - 14, size); }
    var count = Math.max(1, Math.min(lines.length, Math.floor((h - 4) / (size + 3))));
    for (var k = 0; k < count; k++) {
      var value = k === count - 1 && count < lines.length ? fit(lines.slice(k).join(''), w - 14, size) : lines[k];
      text(value, x + w / 2, y + (h - 2) / 2 + (k - (count - 1) / 2) * (size + 3), size, color);
    }
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
  }

  /* 只登记命中区、不画东西：遮罩层、列表面板这类要用 */
  function zone(id, x, y, w, h) {
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
  }

  function measure(str, size) {
    if (!ctx) return 0;
    ctx.font = 'bold ' + size + 'px -apple-system, "PingFang SC", sans-serif';
    var m = ctx.measureText(String(str));
    return (m && m.width) || 0;
  }

  /* 单行截断：超宽就截断加省略号 */
  function fit(str, maxW, size) {
    str = String(str);
    if (measure(str, size) <= maxW) return str;
    var s = str;
    while (s.length > 1 && measure(s + '…', size) > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  /* 折行：中文按字断、英文按词断，返回行数组 */
  function wrap(str, maxW, size) {
    var lines = [];
    String(str).split('\n').forEach(function (para) {
      var tokens = para.match(/[A-Za-z0-9'’.,!?;:\-\/]+|[\s\S]/g) || [];
      var line = '';
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (measure(line + t, size) <= maxW) { line += t; continue; }
        if (line) { lines.push(line); line = ''; }
        if (measure(t, size) > maxW) {          // 单个 token 就超宽 → 硬切
          for (var j = 0; j < t.length; j++) {
            if (measure(line + t[j], size) > maxW) { lines.push(line); line = t[j]; }
            else line += t[j];
          }
        } else line = t;
      }
      lines.push(line);
    });
    return lines;
  }

  function save() { if (ctx) ctx.save(); }
  function restore() { if (ctx) ctx.restore(); }
  function clipRect(x, y, w, h) {
    if (!ctx) return;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }

  /* 触摸命中：先把屏幕坐标换算回设计坐标，再从后往前找（后画的盖前面） */
  function hit(px, py) {
    var lx = (px - offX) / scale;
    var ly = (py - offY) / scale;
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) return b.id;
    }
    return null;
  }

  LG.ui = {
    W: W, H: H,
    init: init, clear: clear, text: text,
    roundRect: roundRect, button: button, hit: hit,
    rect: rect, zone: zone, measure: measure, fit: fit, wrap: wrap,
    save: save, restore: restore, clipRect: clipRect,
    color: C,
    /* 当前帧的可点击区域（只读副本）：自测用来查重叠、查越界 */
    regions: function () { return buttons.slice(); },
    scale: function () { return scale; },
    offset: function () { return { x: offX, y: offY }; },
    /* 屏幕坐标 → 设计坐标（跟 hit() 用同一套换算） */
    local: function (x, y) { return { x: (x - offX) / scale, y: (y - offY) / scale }; },
    screen: function () { return { w: screenW, h: screenH }; },
    ctx: function () { return ctx; }
  };
})(LG);
