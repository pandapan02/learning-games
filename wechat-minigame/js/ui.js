/* Canvas UI 库 · 逻辑像素 390×844 · 绿白主题
   浏览器与微信小游戏共用；不依赖 DOM。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var W = 390, H = 844, dpr = 1, canvas = null, ctx = null;
  var buttons = []; // 当前帧可点击区域（重绘时清空重建）

  function init(cv, ratio) {
    canvas = cv;
    dpr = ratio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
  }

  function clear(bg) {
    if (!ctx) return;
    ctx.fillStyle = bg || '#0b0e14';
    ctx.fillRect(0, 0, W, H);
    buttons = [];
  }

  function text(str, x, y, size, color, align) {
    if (!ctx) return;
    ctx.fillStyle = color || '#eef3f9';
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
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }

  /* 按钮：画出来的同时登记命中区，返回 id 给 touch 用 */
  function button(id, label, x, y, w, h, opt) {
    opt = opt || {};
    roundRect(x, y, w, h, 14, opt.bg || '#1d242e', opt.border || null);
    text(label, x + w / 2, y + h / 2, opt.size || 20, opt.color || '#eef3f9');
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
  }

  /* 纯色块（遮罩用） */
  function rect(x, y, w, h, fill) {
    if (!ctx) return;
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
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

  /* 单行截断：超宽就截断加省略号（词库名太长时用） */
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

  /* 触摸命中：从后往前找，后画的盖在前面 */
  function hit(px, py) {
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id;
    }
    return null;
  }

  LG.ui = {
    W: W, H: H,
    init: init, clear: clear, text: text,
    roundRect: roundRect, button: button, hit: hit,
    rect: rect, zone: zone, measure: measure, fit: fit, wrap: wrap,
    save: save, restore: restore, clipRect: clipRect,
    ctx: function () { return ctx; }
  };
})(LG);
