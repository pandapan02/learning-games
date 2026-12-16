/* 统一美术层：吉祥物「小竹」、场景插画、卡片/按钮/图标与页面光晕。
   画风约定：圆润矢量 + 柔和明暗，颜色一律走 rgb()/rgba() 固定插画色或主题表里
   已登记的颜色，保证深色 / 亮色两套主题都能直接绘制。 */
(function (LG) {
  var u = LG.ui;

  /* ── 基础路径 ── */
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  /* 椭圆统一用「单位圆 + 缩放」画：不调用 ctx.ellipse，缩放后线宽也自然跟随 */
  function oval(g, x, y, rx, ry, rot, fill, stroke, lw) {
    g.save();
    g.translate(x, y);
    if (rot) g.rotate(rot);
    g.scale(rx, ry);
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = (lw || 2) / Math.max(rx, ry); g.stroke(); }
    g.restore();
  }
  function circle(g, x, y, r, fill, stroke, lw) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); }
  }
  function poly(g, pts, fill) {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fill();
  }

  /* ── 吉祥物：戴圆框眼镜的小大熊猫「小竹」 ──
     坐标原点在头部中心，scale=1 时约 94×130（含投影）。
     opt.shadow=false 时不画落地投影（卡牌背面等小尺寸场景用）。 */
  function panda(x, y, s, opt) {
    var g = u.ctx();
    if (!g) return;
    opt = opt || {};
    var INK = 'rgb(43,48,62)', INK2 = 'rgb(68,74,92)';
    var FUR = 'rgb(255,251,243)', FUR2 = 'rgb(236,228,212)', MUZ = 'rgb(255,253,248)';
    var BLUSH = 'rgba(246,148,138,.55)', TEAL = 'rgb(47,151,116)', TEAL_D = 'rgb(30,112,87)', TEAL_L = 'rgb(110,201,168)';
    var AMBER = 'rgb(247,190,92)', AMBER_D = 'rgb(104,68,24)', PAGE = 'rgb(255,249,228)', PAGE_L = 'rgba(150,128,86,.45)';
    g.save();
    g.translate(x, y);
    g.scale(s, s);

    if (opt.shadow !== false) oval(g, 0, 80, 42, 8.5, 0, 'rgba(8,14,20,.20)');

    /* 围巾飘带（在身体后面） */
    g.fillStyle = TEAL;
    g.beginPath();
    g.moveTo(18, 30); g.quadraticCurveTo(44, 26, 53, 42);
    g.quadraticCurveTo(42, 45, 37, 55); g.quadraticCurveTo(31, 42, 15, 42);
    g.closePath(); g.fill();
    g.fillStyle = TEAL_L;
    g.beginPath();
    g.moveTo(38, 33); g.quadraticCurveTo(45, 34, 49, 41);
    g.quadraticCurveTo(44, 39, 39, 39); g.closePath(); g.fill();

    /* 圆耳朵 */
    [-1, 1].forEach(function (d) {
      oval(g, d * 34, -35, 16, 16.5, 0, INK);
      oval(g, d * 34, -34, 8.4, 9, 0, INK2);
    });

    /* 身体、白肚皮、手臂与脚 */
    oval(g, 0, 50, 31, 28, 0, INK);
    oval(g, 0, 54, 21, 20, 0, FUR);
    oval(g, -31, 47, 10.5, 15, -0.42, INK);
    oval(g, 31, 47, 10.5, 15, 0.42, INK);
    oval(g, -17, 74, 12, 7, 0, INK);
    oval(g, 17, 74, 12, 7, 0, INK);
    oval(g, -17, 74, 6, 3, 0, INK2);
    oval(g, 17, 74, 6, 3, 0, INK2);

    /* 大圆脸：外圈暖灰做下颌阴影，内圈奶白 */
    oval(g, 0, -8, 47, 41, 0, FUR2);
    oval(g, 0, -11, 45.5, 38, 0, FUR);

    /* 黑眼圈（向外微倾）+ 亮眼睛 */
    oval(g, -19.5, -9, 13, 16, -0.30, INK);
    oval(g, 19.5, -9, 13, 16, 0.30, INK);
    [-1, 1].forEach(function (d) {
      var cx = d * 19, cy = -8;
      oval(g, cx, cy, 5.6, 6.8, 0, 'rgb(255,255,255)');
      oval(g, cx - d * 0.8, cy + 0.4, 3.7, 4.7, 0, INK);
      circle(g, cx - d * 0.8 - 1.4, cy - 1.8, 1.55, 'rgb(255,255,255)');
      circle(g, cx - d * 0.8 + 1.3, cy + 2.0, 0.75, 'rgba(255,255,255,.85)');
    });

    /* 腮红、口鼻与「w」微笑 */
    oval(g, -31.5, 10, 6.5, 4.2, 0, BLUSH);
    oval(g, 31.5, 10, 6.5, 4.2, 0, BLUSH);
    oval(g, 0, 11, 20, 13.5, 0, MUZ);
    oval(g, 0, 4, 5.6, 4.0, 0, INK);
    oval(g, -1.6, 2.6, 1.6, 0.95, 0, 'rgba(255,255,255,.55)');
    g.strokeStyle = INK; g.lineWidth = 2.0; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(0, 8); g.lineTo(0, 11.6);
    g.moveTo(-7.2, 11.4); g.quadraticCurveTo(-5.6, 16.2, -2.2, 13.2);
    g.moveTo(7.2, 11.4); g.quadraticCurveTo(5.6, 16.2, 2.2, 13.2);
    g.stroke();

    /* 圆框眼镜：深棕外沿 + 暖金镜框 + 镜片反光 */
    [-21, 21].forEach(function (cx) {
      g.beginPath(); g.arc(cx, -9, 18.5, 0, Math.PI * 2);
      g.fillStyle = 'rgba(186,236,228,.16)'; g.fill();
    });
    [['rgb(104,68,24)', 5.4], [AMBER, 2.7]].forEach(function (p) {
      g.strokeStyle = p[0]; g.lineWidth = p[1]; g.lineCap = 'round';
      [-21, 21].forEach(function (cx) { g.beginPath(); g.arc(cx, -9, 18.5, 0, Math.PI * 2); g.stroke(); });
      g.beginPath(); g.moveTo(-2.9, -11.5); g.quadraticCurveTo(0, -16.5, 2.9, -11.5); g.stroke();
      g.beginPath(); g.moveTo(-39.2, -11.5); g.lineTo(-46.5, -15); g.moveTo(39.2, -11.5); g.lineTo(46.5, -15); g.stroke();
    });
    g.strokeStyle = 'rgba(255,252,235,.62)'; g.lineWidth = 2.0; g.lineCap = 'round';
    [-21, 21].forEach(function (cx) {
      g.beginPath(); g.arc(cx, -9, 15.2, Math.PI * 1.08, Math.PI * 1.32); g.stroke();
    });

    /* 青绿围巾：绕颈一圈 + 小结 */
    rr(g, -25, 26, 50, 12, 6); g.fillStyle = TEAL; g.fill();
    g.strokeStyle = TEAL_L; g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-18, 30.5); g.quadraticCurveTo(0, 33.5, 17, 30.5); g.stroke();
    circle(g, 22, 35, 5.4, TEAL);
    circle(g, 21, 34, 1.6, TEAL_L);

    /* 摊开的书：深青封面 + 米色书页 + 琥珀书签 */
    rr(g, -31, 43, 62, 30, 7); g.fillStyle = TEAL_D; g.fill();
    g.fillStyle = PAGE;
    g.beginPath();
    g.moveTo(-27, 45.2); g.quadraticCurveTo(-15, 43.6, -1.2, 47.4); g.lineTo(-1.2, 70.4);
    g.quadraticCurveTo(-15, 67.2, -27, 68.6); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(27, 45.2); g.quadraticCurveTo(15, 43.6, 1.2, 47.4); g.lineTo(1.2, 70.4);
    g.quadraticCurveTo(15, 67.2, 27, 68.6); g.closePath(); g.fill();
    g.fillStyle = 'rgba(196,178,140,.5)';
    g.fillRect(-2.6, 47.4, 1.6, 22.6); g.fillRect(1.0, 47.4, 1.6, 22.6);
    g.strokeStyle = PAGE_L; g.lineWidth = 1.4; g.lineCap = 'round';
    [[-22, -8, 53.5], [-22, -12, 58.5], [-22, -16, 63.5], [8, 22, 53.5], [8, 18, 58.5], [8, 21, 63.5]].forEach(function (l) {
      g.beginPath(); g.moveTo(l[0], l[2]); g.lineTo(l[1], l[2]); g.stroke();
    });
    g.fillStyle = AMBER;
    g.beginPath(); g.moveTo(13, 45.4); g.lineTo(17, 45.4); g.lineTo(17, 57); g.lineTo(15, 54.4); g.lineTo(13, 57); g.closePath(); g.fill();
    /* 两只爪子搭在书边 */
    oval(g, -32, 58, 8, 6.4, -0.22, INK);
    oval(g, 32, 58, 8, 6.4, 0.22, INK);

    g.restore();
  }

  /* ── 卡片 / 按钮 / 文本 ── */
  function shadow(x, y, w, h, r) {
    u.roundRect(x, y, w, h, r === undefined ? 18 : r, LG.theme.isDark() ? 'rgba(8,12,18,.24)' : 'rgba(27,61,36,.14)');
  }
  function panel(x, y, w, h, opt) {
    opt = opt || {};
    var r = opt.r === undefined ? 20 : opt.r;
    if (opt.shadow !== false) shadow(x, y + 4, w, h, r);
    u.roundRect(x, y, w, h, r, opt.fill || '#1d242e', opt.stroke === undefined ? '#2c3646' : opt.stroke);
  }
  function action(id, label, x, y, w, h) {
    h = h || 52;
    u.roundRect(x, y + 4, w, h, 17, 'rgb(184,116,36)');
    u.roundRect(x, y, w, h, 17, '#ffc857');
    u.roundRect(x + 12, y + 5, w - 24, 8, 4, 'rgba(255,255,255,.30)');
    u.text(label, x + w / 2, y + h / 2 + 1, 18, 'rgb(52,40,24)');
    u.zone(id, x, y, w, h + 4);
  }
  function lines(s, x, y, w, h, size, align, color) {
    var a = u.wrap(s, w, size);
    while (size > 12 && a.length * (size + 3) > h) a = u.wrap(s, w, --size);
    var n = Math.min(a.length, Math.floor(h / (size + 3)));
    for (var i = 0; i < n; i++) {
      u.text(i === n - 1 && a.length > n ? u.fit(a.slice(i).join(''), w, size) : a[i],
        x, y + (i - (n - 1) / 2) * (size + 3), size, color || '#eef3f9', align);
    }
  }

  /* ── 页面背景光晕：所有玩法共用，让纯色底有层次但不抢内容 ── */
  var glow = null, glowKey = '';
  function backdrop() {
    var g = u.ctx();
    if (!g || !g.createRadialGradient) return;
    var dark = LG.theme.isDark(), key = (dark ? 'd' : 'l') + ':' + u.W + 'x' + u.H;
    if (!glow || glowKey !== key) {
      var a = g.createRadialGradient(u.W - 20, 96, 8, u.W - 20, 96, 340);
      a.addColorStop(0, dark ? 'rgba(47,151,116,.20)' : 'rgba(47,151,116,.14)');
      a.addColorStop(1, 'rgba(47,151,116,0)');
      var b = g.createRadialGradient(10, u.H - 40, 8, 10, u.H - 40, 300);
      b.addColorStop(0, dark ? 'rgba(255,200,87,.10)' : 'rgba(255,176,64,.14)');
      b.addColorStop(1, 'rgba(255,200,87,0)');
      glow = [a, b]; glowKey = key;
    }
    g.save();
    g.fillStyle = glow[0]; g.fillRect(0, 0, u.W, u.H);
    g.fillStyle = glow[1]; g.fillRect(0, 0, u.W, u.H);
    g.restore();
  }

  /* ── 大厅主插画：远山、日月、松树与坐在山坡上的小竹 ── */
  function scene(x, y, w, h) {
    var g = u.ctx();
    if (!g) return;
    var dark = LG.theme.isDark();
    g.save();
    rr(g, x, y, w, h, 24); g.clip();

    var sky = g.createLinearGradient(0, y, 0, y + h);
    if (dark) {
      sky.addColorStop(0, 'rgb(20,32,68)'); sky.addColorStop(.55, 'rgb(28,70,100)'); sky.addColorStop(1, 'rgb(34,116,112)');
    } else {
      sky.addColorStop(0, 'rgb(22,98,112)'); sky.addColorStop(.55, 'rgb(32,128,122)'); sky.addColorStop(1, 'rgb(70,166,138)');
    }
    g.fillStyle = sky; g.fillRect(x, y, w, h);

    /* 日月与光晕 */
    var sx = x + w - 36, sy = y + 34;
    var halo = g.createRadialGradient(sx, sy, 4, sx, sy, 46);
    halo.addColorStop(0, dark ? 'rgba(255,236,180,.34)' : 'rgba(255,232,160,.42)');
    halo.addColorStop(1, 'rgba(255,236,180,0)');
    g.fillStyle = halo; g.fillRect(sx - 48, sy - 48, 96, 96);
    circle(g, sx, sy, 16, dark ? 'rgb(248,238,204)' : 'rgb(255,224,140)');
    if (dark) circle(g, sx + 7, sy - 5, 14, 'rgb(22,42,80)');

    /* 星星（夜） */
    if (dark) {
      [[x + 150, y + 24, 1.9], [x + 190, y + 46, 2.2], [x + 228, y + 22, 1.7], [x + 128, y + 58, 1.7],
       [x + 296, y + 78, 1.8], [x + 62, y + 30, 1.9], [x + 206, y + 72, 1.6]].forEach(function (st) {
        circle(g, st[0], st[1], st[2], 'rgba(255,246,214,.85)');
      });
    }
    /* 云朵 */
    g.fillStyle = dark ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.16)';
    [[x + 166, y + 44, 34, 9], [x + 196, y + 38, 22, 8], [x + 128, y + 86, 26, 7]].forEach(function (c) {
      rr(g, c[0], c[1], c[2], c[3] * 2, c[3]); g.fill();
    });

    /* 远山与近山 */
    poly(g, [x, y + h, x, y + h - 46, x + 54, y + h - 78, x + 112, y + h - 54, x + 180, y + h - 96,
      x + 236, y + h - 60, x + 300, y + h - 84, x + w, y + h - 58, x + w, y + h],
      dark ? 'rgb(34,68,108)' : 'rgb(44,120,122)');
    poly(g, [x, y + h, x, y + h - 26, x + 70, y + h - 56, x + 140, y + h - 34, x + 206, y + h - 66,
      x + 270, y + h - 40, x + w, y + h - 62, x + w, y + h],
      dark ? 'rgb(26,92,94)' : 'rgb(34,112,98)');

    /* 松树剪影 */
    [x + 196, x + 222, x + 330, x + 352].forEach(function (tx, i) {
      var base = y + h - 34 - (i % 2) * 12;
      for (var k = 0; k < 3; k++) {
        poly(g, [tx - 15 - k * 3, base + k * 12 - 20, tx, base - 52 + k * 11, tx + 15 + k * 3, base + k * 12 - 20],
          dark ? 'rgb(17,66,76)' : 'rgb(20,84,78)');
      }
    });

    /* 小竹脚下的山坡 */
    oval(g, x + w - 118, y + h + 14, 118, 56, 0, dark ? 'rgb(20,82,80)' : 'rgb(28,104,88)');
    oval(g, x + w - 118, y + h + 10, 96, 40, 0, dark ? 'rgba(64,160,128,.22)' : 'rgba(130,214,168,.28)');
    g.restore();

    /* 吉祥物坐在山坡上（不裁切，确保书和耳朵完整） */
    panda(x + w - 128, y + 84, 1.0);
  }

  /* ── 线性图标：22×22 视觉框，s 为半径（大厅用 11） ── */
  function icon(kind, cx, cy, s, ink) {
    var g = u.ctx();
    if (!g) return;
    var c = u.color(ink || '#eef3f9', 'text');
    g.save();
    g.translate(cx, cy);
    g.scale(s / 11, s / 11);
    g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 2.1; g.lineCap = 'round'; g.lineJoin = 'round';
    function L(a, b, d, e) { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); }
    function R(x, y, w, h, r, fill) {
      rr(g, x, y, w, h, r);
      if (fill) g.fill(); else g.stroke();
    }
    function D(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    switch (kind) {
      case 'memory':
        R(-9, -8.5, 11, 14, 3); R(-2, -5, 11, 14, 3, true); D(-2, -1, 1.4);
        break;
      case 'matchup':
        R(-10, -8, 8, 8, 2.2); R(2, -8, 8, 8, 2.2, true); L(-6, 6, 6, 6);
        break;
      case 'memo':
        R(-7.5, -9, 15, 18, 3); L(-3.5, -4, 3.5, -4); L(-3.5, 0, 3.5, 0); L(-3.5, 4, 0.5, 4);
        break;
      case 'quiz':
        R(-9, -9, 18, 18, 5); L(-4.6, 0.2, -1.2, 3.8); L(-1.2, 3.8, 5.2, -3.8);
        break;
      case 'match':
        D(-6.5, -6, 1.9); D(-6.5, 0, 1.9); D(-6.5, 6, 1.9);
        D(6.5, -6, 1.9); D(6.5, 0, 1.9); D(6.5, 6, 1.9);
        L(-4.4, -5.2, 4.4, -0.8); L(-4.4, 1.2, 4.4, 5.4);
        break;
      case 'review':
        g.beginPath(); g.arc(0, 0.4, 7, Math.PI * 0.12, Math.PI * 1.62); g.stroke();
        L(4.4, -5.9, 8.4, -7.8); L(4.4, -5.9, 6.0, -1.6);
        break;
      case 'snake':
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(-8.5, 4.5); g.lineTo(-3.5, 4.5); g.lineTo(-3.5, -3.5); g.lineTo(2.5, -3.5); g.lineTo(2.5, 3); g.lineTo(6.5, 3); g.stroke();
        D(8.4, 3, 2.5);
        break;
      case 'runner':
        g.beginPath(); g.moveTo(-7.5, -6); g.lineTo(-1.5, 0); g.lineTo(-7.5, 6); g.stroke();
        g.beginPath(); g.moveTo(0.5, -6); g.lineTo(6.5, 0); g.lineTo(0.5, 6); g.stroke();
        break;
      case 'adventure':
        L(-4, -8, -4, 8); g.beginPath(); g.moveTo(-4, -8); g.lineTo(7.5, -4.2); g.lineTo(-4, -0.4); g.closePath(); g.fill();
        L(-8.5, 8.4, 2, 8.4);
        break;
      case 'duel':
        R(-10.5, -5.5, 8, 11, 3.2, true); R(2.5, -5.5, 8, 11, 3.2);
        break;
      case 'board':
        R(-8.5, -8.5, 17, 17, 4.5); D(-3.8, -3.8, 1.8); D(0, 0, 1.8); D(3.8, 3.8, 1.8);
        break;
      case 'catch':
        g.beginPath(); g.moveTo(-8, 2); g.lineTo(-6, 8.5); g.lineTo(6, 8.5); g.lineTo(8, 2); g.stroke();
        L(0, -9.5, 0, -1.5); g.beginPath(); g.moveTo(-3.4, -4.8); g.lineTo(0, -1.4); g.lineTo(3.4, -4.8); g.stroke();
        break;
      case 'quandi':
        R(-8.5, -8.5, 17, 17, 3.2);
        g.lineWidth = 1.5; L(-2.8, -8.5, -2.8, 8.5); L(2.8, -8.5, 2.8, 8.5); L(-8.5, -2.8, 8.5, -2.8); L(-8.5, 2.8, 8.5, 2.8);
        R(2.9, 2.9, 5.5, 5.5, 0.8, true);
        break;
      case 'stack':
        R(-10, 3, 8.5, 6.5, 2); R(-4.2, -2, 8.5, 6.5, 2, true); R(1.5, -7, 8.5, 6.5, 2);
        break;
      case 'spell':
        R(-10.5, -5, 6.8, 10, 2); R(-2.2, -5, 6.8, 10, 2, true); R(6, -5, 4.5, 10, 2);
        break;
      case 'build':
        R(-9.5, -9.5, 8, 8, 2.2); R(1.5, 1.5, 8, 8, 2.2, true);
        L(3.6, -7.4, 3.6, 0.4); L(-0.4, -3.5, 7.6, -3.5);
        break;
      case 'hangman':
        [[0, -6.4], [6.1, -2], [3.8, 5.2], [-3.8, 5.2], [-6.1, -2]].forEach(function (p) {
          g.beginPath(); g.arc(p[0], p[1], 3.1, 0, Math.PI * 2); g.fill();
        });
        D(0, 0, 2.2);
        break;
      case 'phrase':
        R(-9, -8, 18, 12.5, 4);
        g.beginPath(); g.moveTo(-3.5, 4.5); g.lineTo(-5.5, 9.2); g.lineTo(0.5, 4.5); g.stroke();
        L(-4.5, -3.6, 4.5, -3.6); L(-4.5, 0.4, 2, 0.4);
        break;
      case 'wordle':
        g.fillStyle = u.color('#8fdca8', 'fill'); rr(g, -10, -4.5, 6.4, 9, 2); g.fill();
        g.fillStyle = u.color('#ffc857', 'fill'); rr(g, -2.2, -4.5, 6.4, 9, 2); g.fill();
        g.fillStyle = u.color('#8794a7', 'fill'); rr(g, 5.6, -4.5, 6.4, 9, 2); g.fill();
        break;
      default:
        D(0, 0, 3.2);
    }
    g.restore();
  }

  /* 图标底块：柔和色块 + 线性图标 */
  function tile(x, y, size, tint, glyph, ink, r) {
    u.roundRect(x, y, size, size, r === undefined ? 12 : r, tint || '#162638');
    icon(glyph, x + size / 2, y + size / 2, size * 0.29, ink || '#eef3f9');
  }

  LG.art = {
    panda: panda, scene: scene, panel: panel, shadow: shadow, action: action, lines: lines,
    backdrop: backdrop, icon: icon, tile: tile,
    rr: rr, oval: oval, circle: circle, poly: poly
  };
})(globalThis.LG);
