/* ══════════ 学习游戏 · 手感层（LG.feel） ══════════
 *
 * 为什么要有这一层：原来 20 个玩法各写各的——Phaser 的用 cameras.shake，
 * DOM 的自己拼 style，snake.js 里还有一份 beep()。同一个「对了」的反馈，
 * 在不同玩法里手感完全不一样。
 *
 * 做法依据（game-feel 那套）：
 *   ① 震动用 trauma 平方衰减，不是每帧随机抖——随机抖像雪花噪点，平方才「重击才明显」
 *   ② 位移用两条不相关频率的正弦叠加，平滑、可循环、不刺眼
 *   ③ 衰减用真时间，跟游戏可能有的暂停/减速解耦
 *   ④ 末态一定归位，不然「反馈」会变成「残留偏移」
 *   ⑤ 分三档 small / medium / large，一个 feedback() 统一派发，
 *      免得每个玩法各自决定抖多重
 *
 * 用法：
 *   LG.feel.init({ reduceShake: false })        // 可选，读玩家设置
 *   LG.feel.feedback('correct', { el: card })   // 最常用
 *   LG.feel.feedback('wrong', { el: card, text: '-3s' })
 *   LG.feel.sfx('click')
 * ══════════════════════════════════════════════════ */
(function () {
  var LG = window.LG = window.LG || {};
  var feel = LG.feel = {};

  /* ── 设置 ── */
  feel.cfg = {
    reduceShake: false,   // 无障碍开关：晕动症玩家关掉震动
    reduceFlash: false,   // 闪光敏感玩家改描边
    sfxOn: true,
    base: ''              // 音效目录前缀，默认相对 index.html
  };

  feel.init = function (o) {
    if (!o) return feel;
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) feel.cfg[k] = o[k];
    return feel;
  };

  /* ══════════ 音效 ══════════
   * 用 Kenney 的 CC0 音效（assets/audio/，96kbps mp3，9 个共 31 KB）。
   * 不用 Web Audio 现场合成：合成音是「哔」，Kenney 是真的敲击声，
   * 而且合成音在不同浏览器音色不一致。
   * 池化 + 复用，避免连点时 new Audio 爆掉。 */
  var pools = {};
  var lastPlay = {};

  feel.sfx = function (name, opt) {
    if (!feel.cfg.sfxOn || !name) return;
    opt = opt || {};
    try {
      var gap = opt.minGap == null ? 30 : opt.minGap;
      var now = Date.now();
      // 同名的音效连点会糊成一片，间隔太短就丢掉
      if (lastPlay[name] && now - lastPlay[name] < gap) return;
      lastPlay[name] = now;

      var pool = pools[name];
      if (!pool) {
        pool = pools[name] = [];
        for (var i = 0; i < 3; i++) {
          var a = new Audio(feel.cfg.base + 'audio/' + name + '.mp3');
          a.preload = 'auto';
          a.volume = opt.volume == null ? 0.55 : opt.volume;
          pool.push(a);
        }
      }
      // 找一条空闲的；都在播就抢最早那条
      var pick = null;
      for (var j = 0; j < pool.length; j++) {
        if (pool[j].paused || pool[j].ended) { pick = pool[j]; break; }
      }
      if (!pick) pick = pool[0];
      pick.volume = opt.volume == null ? 0.55 : opt.volume;
      try { pick.currentTime = 0; } catch (e) {}
      var p = pick.play();
      // 移动端要求用户手势后才能播，被拒就静默跳过
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  };

  /* ══════════ 屏幕震动 ══════════
   * trauma 累积（不是覆盖），位移 = trauma² × 上限。
   * 用两条不相关频率的正弦叠加，比每帧 Math.random() 干净得多。 */
  var trauma = 0, shakeRaf = null, shakeT = 0, lastTs = 0, shakeTarget = null;
  var DECAY = 1.6;        // 每秒掉多少 trauma，1.0 约 0.6 秒抖完
  var MAX_PX = 9;

  function shakeMax() {
    return feel.cfg.reduceShake ? 0 : MAX_PX;
  }

  function shakeStep(ts) {
    var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
    lastTs = ts;
    trauma = Math.max(0, trauma - DECAY * dt);
    shakeT += dt * 30;

    var el = shakeTarget;
    if (el) {
      if (trauma <= 0) {
        // 必须归位，否则容器永久偏一点
        el.style.transform = '';
        shakeTarget = null;
        shakeRaf = null;
        lastTs = 0;
        return;
      }
      var s = trauma * trauma * shakeMax();
      var x = s * Math.sin(shakeT * 1.7);
      var y = s * Math.sin(shakeT * 2.3) * 0.6;
      el.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px)';
    }
    shakeRaf = requestAnimationFrame(shakeStep);
  }

  /** 加一次震动。amount 0~1（small .15 / medium .4 / large .85） */
  feel.shake = function (amount, el) {
    if (feel.cfg.reduceShake) return;
    trauma = Math.min(1, trauma + (amount || 0.3));
    shakeTarget = el || shakeTarget || document.body;
    if (!shakeRaf) { lastTs = 0; shakeRaf = requestAnimationFrame(shakeStep); }
  };

  /* ══════════ 挤压回弹 ══════════
   * 面积大致守恒：一个轴拉伸另一个轴压扁，再用 back 缓动回 1。
   *
   * 关键：只动 scale，不碰 transform 里别的部分。
   * 很多卡片是靠 transform: translate(-50%,-50%) 居中的，
   * 直接写 el.style.transform = 'scale(...)' 会把居中抹掉，卡片当场跳位。
   * 所以先把已有的 scale() 剥掉，拼上新的，归位时再剥回去。 */
  function stripScale(t) {
    return String(t || '').replace(/scale\([^)]*\)/gi, '').replace(/\s+/g, ' ').trim();
  }

  feel.pop = function (el, scale) {
    if (!el) return;
    scale = scale || 1.18;
    var base = stripScale(el.style.transform);
    el.style.transition = 'transform .18s cubic-bezier(.34,1.56,.64,1)';
    el.style.transformOrigin = 'center';
    el.style.transform = (base ? base + ' ' : '') +
      'scale(' + scale + ',' + (2 - scale) + ')';
    setTimeout(function () {
      // 归位到原基础的 scale(1)，位移/旋转全部保留
      el.style.transform = (base ? base + ' ' : '') + 'scale(1,1)';
      setTimeout(function () {
        el.style.transition = '';
        el.style.transform = base;   // 回到「我们自己没有加过 scale」的状态
      }, 190);
    }, 60);
  };

  /* ══════════ 冲击闪白 ══════════
   * DOM 玩法没有真正的顿帧（没有 time scale），
   * 用一次极短的描边+亮度脉冲代替「打到了」的那一瞬。
   * 闪光控制在每秒 3 次以内（WCAG 2.3.1）。 */
  var flashCount = 0, flashWindow = 0;

  feel.flash = function (el, color) {
    if (!el) return;
    var now = Date.now();
    if (!flashWindow || now - flashWindow > 1000) { flashWindow = now; flashCount = 0; }
    flashCount++;
    if (flashCount > 3) return;   // 超过 3 次/秒就跳过，光敏安全
    var prev = el.style.boxShadow;
    var c = color || '255,255,255';
    el.style.boxShadow = '0 0 0 3px rgba(' + c + ',.85)';
    setTimeout(function () { el.style.boxShadow = prev || ''; }, 90);
  };

  /* ══════════ 数字/文字飘出 ══════════
   * 答对 +1、答错 -3s 这类即时数值，飘出去比只改顶栏好读得多。 */
  feel.float = function (text, x, y, color) {
    var d = document.createElement('div');
    d.textContent = text;
    d.style.cssText =
      'position:fixed;left:' + x + 'px;top:' + y + 'px;transform:translate(-50%,-50%);' +
      'font-size:4.2vmin;font-weight:900;pointer-events:none;z-index:9999;' +
      'color:' + (color || '#3ddc97') + ';text-shadow:0 .4vmin 1.2vmin rgba(0,0,0,.5);' +
      'transition:transform .6s cubic-bezier(.2,.9,.3,1),opacity .6s';
    document.body.appendChild(d);
    requestAnimationFrame(function () {
      d.style.transform = 'translate(-50%,-190%) scale(1.15)';
      d.style.opacity = '0';
    });
    setTimeout(function () { d.remove(); }, 650);
  };

  /* ══════════ 三档统一派发 ══════════
   * 每个事件只写一次，整局手感才成比例。
   * 依据 skill 的表：
   *   small  trauma .10-.20，无停顿，0-4 粒子，轻音效
   *   medium trauma .30-.50，少量反馈，闪光
   *   large  trauma .70-1.0，最强反馈 + 数字 */
  var TIERS = {
    tick:    { trauma: 0,    sfx: 'tick',   pop: 0,   float: '' },
    click:   { trauma: 0,    sfx: 'click',  pop: 1.06, float: '' },
    correct: { trauma: 0.18, sfx: 'correct', pop: 1.22, float: '+1', flash: '61,220,151' },
    pickup:  { trauma: 0.16, sfx: 'pickup', pop: 1.20, float: '+1', flash: '255,200,87' },
    streak:  { trauma: 0.34, sfx: 'streak', pop: 1.30, float: '连击!', flash: '255,200,87' },
    wrong:   { trauma: 0.46, sfx: 'wrong',  pop: 0.88, float: '', flash: '255,92,108' },
    hit:     { trauma: 0.40, sfx: 'hit',    pop: 0.94, float: '', flash: '255,255,255' },
    hitHard: { trauma: 0.78, sfx: 'hitHard', pop: 0.82, float: '', flash: '255,255,255' },
    finish:  { trauma: 0.55, sfx: 'finish', pop: 0,    float: '' }
  };

  /**
   * 统一反馈入口。
   * @param {string} kind  TIERS 里的键
   * @param {object} o     { el, x, y, text, color, trauma }
   */
  feel.feedback = function (kind, o) {
    o = o || {};
    var t = TIERS[kind] || TIERS.click;
    var el = o.el || null;

    if (t.sfx) feel.sfx(t.sfx);
    if (t.pop && el) feel.pop(el, t.pop);
    if (t.trauma || o.trauma) {
      var amt = o.trauma != null ? o.trauma : t.trauma;
      feel.shake(amt, o.shakeEl);
    }
    if (t.flash && el) feel.flash(el, t.flash);
    var txt = o.text != null ? o.text : t.float;
    if (txt) {
      var x = o.x, y = o.y;
      if (x == null && el) {
        var r = el.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
      }
      if (x != null && y != null) feel.float(txt, x, y, o.color || undefined);
    }
    return feel;
  };

  /* 供测试：把内部状态暴露出来，便于断言「末态一定归位」 */
  feel._trauma = function () { return trauma; };
  feel._TIERS = TIERS;
  feel._reset = function () {
    trauma = 0; shakeT = 0; lastTs = 0;
    if (shakeRaf) { cancelAnimationFrame(shakeRaf); shakeRaf = null; }
    if (shakeTarget) { shakeTarget.style.transform = ''; shakeTarget = null; }
    flashCount = 0; flashWindow = 0;
  };
})();
