/* ══════════════════════════════════════════════════════════
   极简 Canvas UI：文字、圆角矩形、按钮
   不依赖任何库，只用传入的 2D context。

   坐标系：全部用「逻辑像素」（跟 wx.getSystemInfo 的 windowWidth 一致），
   ctx 已经在外层按 pixelRatio 缩放过，所以这里不用管 DPR。
   ══════════════════════════════════════════════════════════ */

function create(ctx, W, H, C) {

  function clear() {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
  }

  /* 圆角矩形：路径 + 填充 + 描边 */
  function roundRect(x, y, w, h, r, fill, stroke, lineWidth) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.5;
      ctx.stroke();
    }
  }

  /* 文字：居中/左/右对齐，可选粗体 */
  function text(str, x, y, o) {
    o = o || {};
    const size = o.size || 16;
    ctx.font = (o.bold ? 'bold ' : '') + size + 'px sans-serif';
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'middle';
    ctx.fillStyle = o.color || C.ink;
    ctx.fillText(String(str == null ? '' : str), x, y);
  }

  /* 按钮：自己管命中判断，坐标是逻辑像素 */
  function button(o) {
    const b = {
      x: o.x, y: o.y, w: o.w, h: o.h,
      text: o.text,
      fill: o.fill, stroke: o.stroke, color: o.color,
      onTap: o.onTap,
      draw: function () {
        /* x/y 是中心点，转成左上角 */
        const left = b.x - b.w / 2;
        const top = b.y - b.h / 2;
        roundRect(left, top, b.w, b.h, 14, b.fill, b.stroke, 2);
        text(b.text, b.x, b.y, {
          size: 18, color: b.color || C.ink, align: 'center', bold: true
        });
      },
      hit: function (px, py) {
        const left = b.x - b.w / 2;
        const top = b.y - b.h / 2;
        if (px >= left && px <= left + b.w && py >= top && py <= top + b.h) {
          if (typeof b.onTap === 'function') b.onTap();
          return true;
        }
        return false;
      }
    };
    return b;
  }

  return { clear: clear, roundRect: roundRect, text: text, button: button };
}

module.exports = { create: create };
