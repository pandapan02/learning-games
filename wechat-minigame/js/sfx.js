/* 音效层：Kenney CC0 采样（assets/audio/*.mp3，约 32KB）。
   真机走 wx.createInnerAudioContext；浏览器演示走 mock-wx.js 的 HTMLAudio；
   没有音频能力的环境（Node 自测 / 老基础库）静默跳过，绝不抛错、不拖慢画面。 */
(function (LG) {
  /* 路径写成完整字面量：tools/build_demo.py 会把它们替换成内联 data URI，离线 demo 也能出声 */
  var MANIFEST = {
    click: 'assets/audio/click.mp3',
    correct: 'assets/audio/correct.mp3',
    wrong: 'assets/audio/wrong.mp3',
    finish: 'assets/audio/finish.mp3',
    pickup: 'assets/audio/pickup.mp3',
    streak: 'assets/audio/streak.mp3',
    tick: 'assets/audio/tick.mp3',
    hit: 'assets/audio/hit.mp3',
    hitHard: 'assets/audio/hitHard.mp3'
  };
  var enabled = true, pool = {}, last = {};

  function canPlay() {
    return enabled && typeof wx !== 'undefined' && wx && typeof wx.createInnerAudioContext === 'function';
  }
  function get(name) {
    if (pool[name] !== undefined) return pool[name];
    try {
      var a = wx.createInnerAudioContext();
      a.src = MANIFEST[name];
      a.autoplay = false;
      try { a.loop = false; } catch (e) {}
      if (a.onError) a.onError(function () {});
      pool[name] = a;
    } catch (e) { pool[name] = null; }
    return pool[name];
  }
  function play(name, opt) {
    if (!MANIFEST[name] || !canPlay()) return false;
    opt = opt || {};
    var now = Date.now(), gap = opt.gap === undefined ? 45 : opt.gap;
    if (last[name] !== undefined && now - last[name] < gap) return false;
    last[name] = now;
    try {
      var a = get(name);
      if (!a) return false;
      if (opt.volume !== undefined && 'volume' in a) a.volume = opt.volume;
      try { if (a.stop) a.stop(); } catch (e1) {}
      try { if (a.seek) a.seek(0); } catch (e2) {}
      a.play();
      return true;
    } catch (e) { return false; }
  }

  LG.sfx = {
    play: play,
    enabled: function () { return enabled; },
    setEnabled: function (v) { enabled = !!v; return enabled; },
    manifest: MANIFEST,
    _reset: function () { pool = {}; last = {}; }
  };
})(globalThis.LG);
