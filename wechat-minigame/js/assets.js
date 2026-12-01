/* 图片素材层（Kenney CC0，见 assets/LICENSE-Kenney.txt）
   小游戏里没有 Image 标签，要用 wx.createImage()；浏览器里才用 new Image()。

   设计原则：**图片是锦上添花，不是命根子。**
   - 加载没完成 / 加载失败 / 环境根本没有 createImage → draw() 返回 false，
     玩法接着画自己原来的手绘形状，画面不会缺一块，也不会白屏。
   - 像素风缩放要关掉平滑（imageSmoothingEnabled=false），不然糊成一团。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  var MANIFEST = {
    bunnyStand: 'assets/players/bunny1_stand.png',
    bunnyWalk1: 'assets/players/bunny1_walk1.png',
    bunnyWalk2: 'assets/players/bunny1_walk2.png',
    bunnyJump:  'assets/players/bunny1_jump.png',
    mobStand:   'assets/players/bunny2_stand.png',
    mobHurt:    'assets/players/bunny2_hurt.png',
    ground:     'assets/environment/ground_grass.png',
    grass1:     'assets/environment/grass1.png',
    grass2:     'assets/environment/grass2.png',
    mushroomR:  'assets/environment/mushroom_red.png',
    mushroomB:  'assets/environment/mushroom_brown.png',
    cactus:     'assets/environment/cactus.png',
    coin:       'assets/icons/coin_gold.png'
  };

  var imgs = {};        // key → 已加载好的 image 对象
  var failed = {};      // key → true（加载失败，别再试）
  var loading = 0;
  var listeners = [];
  var started = false;

  function settle() {
    if (loading > 0) return;
    var ls = listeners; listeners = [];
    for (var i = 0; i < ls.length; i++) {
      try { ls[i](stats()); } catch (e) {}
    }
  }

  function loadOne(key, src) {
    var img = null;
    try {
      if (typeof wx !== 'undefined' && wx && wx.createImage) img = wx.createImage();
      else if (typeof Image === 'function') img = new Image();
    } catch (e) { img = null; }
    if (!img) { failed[key] = true; return; }
    loading++;
    img.onload = function () {
      try { img.__lgKey = key; } catch (e) {}
      imgs[key] = img;
      loading--; settle();
    };
    img.onerror = function () { failed[key] = true; loading--; settle(); };
    img.src = src;
  }

  function load() {
    if (started) return;
    started = true;
    for (var k in MANIFEST) loadOne(k, MANIFEST[k]);
    settle();
  }

  /* 登记回调：全部加载完（或失败完）触发一次；如果已经完事就立刻触发 */
  function ready(cb) {
    listeners.push(cb);
    if (started && loading === 0) settle();
    return stats();
  }

  /* 画一张图。成功返回 true；没加载好返回 false，调用方自己画兜底形状。
     opt: { flip:true 水平翻转 } */
  function draw(g, key, x, y, w, h, opt) {
    if (!g || !g.drawImage) return false;
    var img = imgs[key];
    if (!img || !img.width) return false;
    try {
      if ('imageSmoothingEnabled' in g) g.imageSmoothingEnabled = false;
    } catch (e) {}
    if (opt && opt.flip) {
      g.save();
      g.translate(x + w, y);
      g.scale(-1, 1);
      g.drawImage(img, 0, 0, w, h);
      g.restore();
    } else {
      g.drawImage(img, x, y, w, h);
    }
    return true;
  }

  function stats() {
    var total = 0, ok = 0, bad = 0;
    for (var k in MANIFEST) { total++; if (imgs[k]) ok++; else if (failed[k]) bad++; }
    return { total: total, loaded: ok, failed: bad };
  }

  LG.assets = {
    load: load,
    draw: draw,
    ready: ready,
    has: function (key) { return !!(imgs[key] && imgs[key].width); },
    failed: function (key) { return !!failed[key]; },
    stats: stats,
    manifest: MANIFEST
  };
})(LG);
