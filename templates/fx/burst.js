/* ══════════════════════════════════════════════════════════
   答对特效 · 一圈粒子炸开，可选飘一行字

   不依赖任何库、任何图片，就是一块 canvas。

   用法
   ─────
   页面里放一块铺满的 canvas（position:fixed，pointer-events:none）
   <canvas id="fx" style="position:fixed;inset:0;pointer-events:none;z-index:900"></canvas>

   然后：
   var fx = FX.layer(document.getElementById('fx'));
   fx.burst(300, 200, { color: '#ffc857', text: '+10' });

   三个设计要点（为什么这么写，见同目录 README.md）
     1 颜色层 + 辉光层分开画，热的东西才像热的
     2 用种子随机，同一个位置炸出来每次一样
     3 粒子完了就停，不一直空转
   ══════════════════════════════════════════════════════════ */

window.FX = (function () {

  /* 种子随机：同一个 seed 给出同一串数 */
  function makeRandom(seed) {
    var s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
    return function () {
      s = s * 16807 % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /* 把一块 canvas 包成特效层 */
  function layer(canvas) {
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    var parts = [];      /* 活着的粒子 */
    var texts = [];      /* 飘着的字 */
    var raf = 0;
    var dpr = window.devicePixelRatio || 1;

    function sizeOf() {
      /* canvas 是替换元素：只写 position:fixed;inset:0 撑不开它，
         clientWidth 仍然是固有尺寸 300×150。所以量布局盒，
         量不到再退回视口尺寸。 */
      var r = canvas.getBoundingClientRect();
      var w = Math.round(r.width) || canvas.clientWidth || window.innerWidth;
      var h = Math.round(r.height) || canvas.clientHeight || window.innerHeight;
      if (w <= 300 && h <= 150 && window.innerWidth > 300) {
        /* 还是固有尺寸，说明 CSS 没撑开，直接用视口 */
        w = window.innerWidth; h = window.innerHeight;
      }
      return { w: w, h: h };
    }

    function resize() {
      var s = sizeOf();
      canvas.width = s.w * dpr;
      canvas.height = s.h * dpr;
      if (s.w !== canvas.clientWidth) {
        canvas.style.width = '100vw';
        canvas.style.height = '100vh';
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    function frame() {
      var s = sizeOf();
      ctx.clearRect(0, 0, s.w, s.h);

      var alive = false;

      /* 粒子：位置 + 速度 + 重力 + 寿命 */
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (p.life <= 0) continue;
        alive = true;

        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.g;         /* 重力，让粒子往下掉 */
        p.vx *= 0.96;        /* 空气阻力 */
        p.life -= 1;

        var a = Math.max(0, p.life / p.max);

        /* 辉光层：叠加混合，画大一圈、淡一点 */
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3, 0, 6.283);
        ctx.fill();

        /* 颜色层：实心小方块，像素感 */
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = a;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }

      /* 飘字 */
      for (var j = 0; j < texts.length; j++) {
        var t = texts[j];
        if (t.life <= 0) continue;
        alive = true;
        t.y -= 0.9;
        t.life -= 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.max(0, t.life / t.max);
        ctx.fillStyle = t.color;
        ctx.font = 'bold ' + t.size + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(t.text, t.x, t.y);
      }

      ctx.globalAlpha = 1;

      if (alive || parts.length || texts.length) {
        parts = parts.filter(function (p) { return p.life > 0; });
        texts = texts.filter(function (t) { return t.life > 0; });
        raf = requestAnimationFrame(frame);
      } else {
        raf = 0;   /* 全没了就停下来，不空转 */
      }
    }

    function start() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    /* ── 在 (x, y) 炸一下 ── */
    function burst(x, y, opts) {
      opts = opts || {};
      var color = opts.color || '#ffc857';
      var count = opts.count || 12;
      var spread = opts.spread || 40;
      var size = opts.size || 3;

      /* 种子用坐标，同一个位置炸出来长得一样 */
      var rnd = makeRandom(x * 73856093 ^ y * 19349663);

      for (var i = 0; i < count; i++) {
        var ang = rnd() * 6.283;
        var spd = 1.5 + rnd() * (spread / 14);
        parts.push({
          x: x, y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.2,   /* 先往上抛一点 */
          g: 0.18,
          size: size * (0.6 + rnd() * 0.8),
          color: color,
          life: 22 + rnd() * 14,
          max: 36
        });
      }

      if (opts.text) {
        texts.push({
          x: x, y: y - 10,
          text: opts.text,
          color: color,
          size: opts.textSize || 20,
          life: 46, max: 46
        });
      }

      start();
    }

    function clear() {
      parts = [];
      texts = [];
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    return { burst: burst, clear: clear };
  }

  return { layer: layer };
})();
