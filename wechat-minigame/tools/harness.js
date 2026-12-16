/* 验证用沙箱（Node，无需 Chromium）
   把 wx.* / canvas / Storage / 文件系统都 mock 出来，直接跑 game.js 与各玩法。
   verify.js（玩法）和 verify_dicts.js（下拉 + 导入）共用这一份，避免两边 mock 走样。

   兼容两种目录结构：
     A) 分支布局 <项目>/tools/harness.js + <项目>/game.js       → 父目录就是项目根
     B) 工作区布局 <上层>/tools/harness.js + <上层>/wechat-minigame/ */
const fs = require('fs');
const path = require('path');

const PARENT = path.join(__dirname, '..');
const ROOT = fs.existsSync(path.join(PARENT, 'game.js'))
  ? PARENT
  : path.join(PARENT, 'wechat-minigame');

const CJK = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/;

function boot(opts) {
  opts = opts || {};
  const errors = [];
  const stats = { ops: 0, touches: 0, draws: 0, texts: [], paints: [], rects: [], arcs: [], images: [], audio: [] };

  /* ---------- 源码 ---------- */
  const sources = {};
  const add = (rel, disk) => { sources[rel] = fs.readFileSync(path.join(ROOT, disk), 'utf8'); };
  add('./game.js', 'game.js');
  fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).sort()
    .forEach(f => add('./js/' + f, 'js/' + f));
  fs.readdirSync(path.join(ROOT, 'js', 'games')).filter(f => f.endsWith('.js')).sort()
    .forEach(f => add('./js/games/' + f, 'js/games/' + f));

  /* ---------- 2D 上下文（真的模拟 clip 裁切） ---------- */
  function inter(a, b) {
    if (!a) return b;
    if (!b) return a;
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const r = Math.min(a.x + a.w, b.x + b.w), bt = Math.min(a.y + a.h, b.y + b.h);
    return { x, y, w: Math.max(0, r - x), h: Math.max(0, bt - y) };
  }
  function inside(c, x, y) {
    if (!c) return true;
    return x >= c.x - 0.5 && x <= c.x + c.w + 0.5 && y >= c.y - 0.5 && y <= c.y + c.h + 0.5;
  }

  let clip = null;      // 当前裁剪矩形
  let pending = null;   // rect() 记下、等 clip() 来取
  const saveStack = [];

  function makeCtx2d() {
    const c = {
      fillStyle: '', strokeStyle: '', lineWidth: 1, font: 'bold 14px x',
      textAlign: '', textBaseline: '', shadowColor: '', shadowBlur: 0,
      globalAlpha: 1, lineCap: '', lineJoin: '', globalCompositeOperation: '',
      setTransform() {}, scale() {}, translate() {}, rotate() {},
      save() { saveStack.push({ clip, font: this.font }); },
      restore() {
        const s = saveStack.pop();
        if (s) { clip = s.clip; this.font = s.font; }
      },
      beginPath() { pending = null; },
      closePath() {}, moveTo() {}, lineTo() {}, arcTo() {},
      arc(x, y, r) { stats.arcs.push({ x, y, r }); },
      ellipse(x, y) { stats.arcs.push({ x, y, r: -1 }); },
      quadraticCurveTo() {}, bezierCurveTo() {},
      rect(x, y, w, h) { pending = { x, y, w, h }; },
      clip() { clip = pending ? inter(clip, pending) : clip; pending = null; },
      clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
      measureText(t) {
        const m = /(\d+(?:\.\d+)?)px/.exec(this.font || '');
        const s = m ? parseFloat(m[1]) : 14;
        let w = 0;
        String(t).split('').forEach(ch => { w += CJK.test(ch) ? s : s * 0.55; });
        return { width: w };
      },
      createRadialGradient() { return { addColorStop() {} }; },
      createLinearGradient() { return { addColorStop() {} }; },
      createPattern() { return null; },
      getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      fill() { stats.ops++; pending = null; },
      stroke() { stats.ops++; pending = null; },
      fillRect(x, y, w, h) {
        stats.ops++;
        stats.paints.push(this.fillStyle);
        if (w > 0 && h > 0 && inside(clip, x + w / 2, y + h / 2)) stats.rects.push({ x, y, w, h });
      },
      strokeText() { stats.ops++; },
      drawImage(img, x, y, w, h) {
        stats.ops++;
        stats.images.push({ key: img && img.__lgKey, x, y, w, h });
      },
      fillText(t, x, y) {
        stats.ops++;
        // 被 clip 裁掉的文字不算「画出来了」——下拉列表被裁没就靠这条抓
        if (inside(clip, x, y)) {
          stats.texts.push(String(t));
          stats.paints.push(this.fillStyle);
        }
      }
    };
    return c;
  }
  stats.rects = [];
  const ctx2d = makeCtx2d();
  const listeners = {};
  const canvas = {
    width: 1170, height: 2532, style: {},
    getContext() { return ctx2d; },
    addEventListener(t, cb) { (listeners[t] = listeners[t] || []).push(cb); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 390, height: 844 }; }
  };

  /* ---------- Storage / 内存文件系统 ---------- */
  const storage = {};
  const files = {};        // path -> 字符串内容
  const dirs = {};         // path -> true
  const DATA = 'wxfile://usr';

  const FSM = {
    accessSync(p) {
      if (files[p] === undefined && !dirs[p]) {
        const e = new Error('accessSync:fail no such file or directory ' + p);
        e.errMsg = e.message; throw e;
      }
    },
    mkdirSync(p) { dirs[p] = true; },
    readdirSync(p) {
      const out = [];
      Object.keys(files).forEach(k => {
        if (k.indexOf(p + '/') === 0 && k.slice(p.length + 1).indexOf('/') < 0) out.push(k.slice(p.length + 1));
      });
      return out;
    },
    readFileSync(p, enc) {
      if (files[p] === undefined) {
        const e = new Error('readFileSync:fail no such file ' + p);
        e.errMsg = e.message; throw e;
      }
      return files[p];
    },
    writeFileSync(p, data, enc) { files[p] = String(data); },
    unlinkSync(p) { delete files[p]; },
    statSync(p) { return { size: (files[p] || '').length, isDirectory: () => !!dirs[p] }; },
    readFile(o) {
      try { const s = FSM.readFileSync(o.filePath, o.encoding); o.success && o.success({ data: s }); }
      catch (e) { o.fail && o.fail({ errMsg: e.message }); }
    },
    writeFile(o) {
      try { FSM.writeFileSync(o.filePath, o.data, o.encoding); o.success && o.success({}); }
      catch (e) { o.fail && o.fail({ errMsg: e.message }); }
    }
  };

  /* ---------- wx ---------- */
  const pickQueue = [];
  const kbListeners = [];
  const kbState = { shown: null, hidden: 0 };
  let modalAnswer = true;
  let modalLog = [];

  const wx = {
    env: { USER_DATA_PATH: DATA },
    getSystemInfoSync() { return Object.assign({ pixelRatio: 1, windowWidth: 390, windowHeight: 844 }, opts.sys || {}); },
    getMenuButtonBoundingClientRect: opts.menuButton ? function () { return opts.menuButton; } : undefined,
    createCanvas() { return canvas; },
    onTouchStart(cb) { (listeners.touchstart = listeners.touchstart || []).push(cb); },
    onTouchMove(cb) { (listeners.touchmove = listeners.touchmove || []).push(cb); },
    onTouchEnd(cb) { (listeners.touchend = listeners.touchend || []).push(cb); },
    setStorageSync(k, v) { storage['wx_' + k] = JSON.stringify(v); },
    getStorageSync(k) { const s = storage['wx_' + k]; return s ? JSON.parse(s) : ''; },
    getFileSystemManager() { return FSM; },
    /* 图片：真机是异步解码的，这里 set src 就当加载完；
       opts.noImages=true 模拟「环境没有 createImage」，opts.failImages=[key] 让指定的图挂掉 */
    createImage() {
      if (opts.noImages) throw new Error('createImage:fail not supported');
      const img = { width: 0, height: 0, onload: null, onerror: null };
      let src = '';
      Object.defineProperty(img, 'src', {
        get() { return src; },
        set(v) {
          src = v;
          const man = (sandbox.LG && sandbox.LG.assets && sandbox.LG.assets.manifest) || {};
          const key = Object.keys(man).find(k => man[k] === v) || v.replace(/^.*\//, '').replace(/\.png$/, '');
          if ((opts.failImages || []).indexOf(key) >= 0) { if (img.onerror) img.onerror(); return; }
          img.width = 100; img.height = 100;
          if (img.onload) img.onload();
        }
      });
      return img;
    },
    chooseMessageFile(o) {
      const item = pickQueue.shift();
      if (!item) { o.fail && o.fail({ errMsg: 'chooseMessageFile:fail cancel' }); return; }
      const p = 'wxfile://tmp/' + item.name;
      files[p] = item.content;
      o.success && o.success({ tempFiles: [{ path: p, name: item.name, size: item.content.length, type: 'file' }] });
    },
    showKeyboard(o) { kbState.shown = o; },
    hideKeyboard() { kbState.shown = null; kbState.hidden++; },
    onKeyboardInput(cb) { kbListeners.push(cb); },
    onKeyboardConfirm() {},
    /* 音频：记录每次 play 的 src，便于断言音效层确实接上了（不真的发声） */
    createInnerAudioContext() {
      if (opts.noAudio) return undefined;
      const a = { src: '', autoplay: false, loop: false, volume: 1, onError() {}, _plays: 0 };
      a.stop = () => {};
      a.seek = () => {};
      a.play = () => { a._plays++; stats.audio.push(a.src); };
      return a;
    },
    showModal(o) {
      modalLog.push(o.title);
      o.success && o.success({ confirm: modalAnswer, cancel: !modalAnswer });
    }
  };

  /* ---------- 可控时钟 ----------
     实时玩法（单词蛇/酷跑/冒险）靠帧循环自己动，用真定时器测就永远测不准：
     要么断言时一帧都没跑，要么跑了几十帧不知道跑了几帧。
     所以 set/clearTimeout、setInterval、Date.now 全部接到这个假时钟上，
     测试里 pump(ms) 手动推进时间，frames(n) 推进 n 帧。 */
  const RealDate = Date;
  const DATE_BASE = RealDate.now();
  let fakeNow = 0;
  let timerSeq = 1;
  let timers = [];        // { id, at, every, fn }

  function FakeDate() {
    if (arguments.length === 0) return new RealDate(DATE_BASE + fakeNow);
    return new (Function.prototype.bind.apply(RealDate, [null].concat([].slice.call(arguments))))();
  }
  FakeDate.now = function () { return DATE_BASE + fakeNow; };
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.prototype = RealDate.prototype;

  function addTimer(fn, ms, repeat) {
    const id = timerSeq++;
    const delay = Math.max(0, Number(ms) || 0);
    timers.push({ id, at: fakeNow + delay, every: repeat ? Math.max(1, delay || 1) : 0, fn });
    return id;
  }
  function delTimer(id) {
    timers = timers.filter(t => t.id !== id);
  }
  function fakeSetTimeout(fn, ms) { return addTimer(fn, ms, false); }
  function fakeSetInterval(fn, ms) { return addTimer(fn, ms, true); }

  /* 推进 ms 毫秒，按时间先后触发到期的定时器 */
  function pump(ms) {
    const end = fakeNow + Math.max(0, Number(ms) || 0);
    let fired = 0, guard = 0;
    for (;;) {
      let next = null;
      for (let i = 0; i < timers.length; i++) {
        const t = timers[i];
        if (t.at > end) continue;
        if (!next || t.at < next.at || (t.at === next.at && t.id < next.id)) next = t;
      }
      if (!next) break;
      if (guard++ > 50000) { errors.push('定时器疑似死循环，已中断'); break; }
      fakeNow = Math.max(fakeNow, next.at);
      if (next.every) next.at = fakeNow + next.every;
      else timers = timers.filter(t => t !== next);
      try { next.fn(); } catch (e) { errors.push('定时器异常: ' + e.message); }
      fired++;
    }
    fakeNow = end;
    return fired;
  }
  /* 推进 n 帧（60fps），帧循环就是靠这个跑起来的 */
  function frames(n) { return pump(Math.round((n || 1) * (1000 / 60))); }

  /* ---------- 沙箱 ---------- */
  const warnings = [];
  const sandbox = {
    /* 注意：只有作为 factory 参数传进去的才真的替换掉全局，console 和 Date 都要传 */
    console: {
      log() {}, info() {},
      warn(m) { warnings.push(String(m)); },
      error(m) { errors.push('console.error: ' + m); }
    },
    setTimeout: fakeSetTimeout, clearTimeout: delTimer,
    setInterval: fakeSetInterval, clearInterval: delTimer,
    Date: FakeDate, Math, JSON, parseInt, parseFloat, isNaN, isFinite,
    encodeURIComponent, decodeURIComponent, Array, Object, String, Number, Boolean,
    RegExp, Error, Uint8ClampedArray
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.devicePixelRatio = 1;
  sandbox.innerWidth = 390;
  sandbox.innerHeight = 844;
  sandbox.localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
    setItem(k, v) { storage[k] = String(v); },
    removeItem(k) { delete storage[k]; }
  };
  sandbox.document = {
    getElementById(id) { return id === 'game' ? canvas : { style: {}, textContent: '' }; },
    createElement() { return { style: {}, textContent: '', appendChild() {}, setAttribute() {} }; },
    addEventListener() {}, removeEventListener() {},
    querySelectorAll() { return []; }, querySelector() { return null; }
  };
  sandbox.wx = wx;
  sandbox.__canvas = canvas;
  sandbox.__dpr = 1;

  const modules = {};
  function load(p) {
    if (modules[p]) return modules[p].exports;
    const src = sources[p];
    if (src === undefined) throw new Error('require 找不到: ' + p);
    const mod = { exports: {} };
    modules[p] = mod;
    const factory = new Function('module', 'exports', 'require', 'globalThis', 'window', 'wx',
      'document', 'localStorage', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval',
      'requestAnimationFrame', 'Date', 'console', src + '\n//# sourceURL=' + p);
    factory(mod, mod.exports, load, sandbox, sandbox, wx, sandbox.document, sandbox.localStorage,
      fakeSetTimeout, fakeSetInterval, delTimer, delTimer,
      cb => fakeSetTimeout(cb, 16), FakeDate, sandbox.console);
    return mod.exports;
  }
  sandbox.require = load;

  try { load('./game.js'); }
  catch (e) { errors.push('启动异常: ' + e.message + '\n' + (e.stack || '')); }

  const LG = sandbox.LG || {};

  /* ---------- 交互助手 ---------- */
  function tap(x, y) {
    stats.touches++;
    try { sandbox.__LG_TOUCH({ clientX: x, clientY: y }); }
    catch (e) { errors.push('点击异常(' + x + ',' + y + '): ' + e.message); }
  }
  function down(x, y) {
    try { sandbox.__LG_DOWN({ clientX: x, clientY: y }); }
    catch (e) { errors.push('按下异常: ' + e.message); }
  }
  function move(x, y) {
    try { sandbox.__LG_MOVE({ clientX: x, clientY: y }); }
    catch (e) { errors.push('滑动异常: ' + e.message); }
  }
  function up() {
    try { sandbox.__LG_UP(); }
    catch (e) { errors.push('抬手异常: ' + e.message); }
  }
  function drag(x1, y1, x2, y2, steps) {
    steps = steps || 6;
    down(x1, y1);
    for (let i = 1; i <= steps; i++) {
      move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps);
    }
    up();
  }
  function draw() {
    stats.draws++;
    stats.texts = [];          // 每帧重记，便于断言「这一帧画了哪些字」
    stats.rects = [];
    stats.paints = [];
    stats.arcs = [];
    stats.images = [];         // 这一帧贴了哪些图（key 来自 wx.createImage 的 mock）
    try { sandbox.__LG_DRAW(); }
    catch (e) { errors.push('绘制异常: ' + e.message); }
  }
  function pickFile(item) { pickQueue.push(item); }
  function keyboard(value) {
    if (!kbState.shown) { errors.push('键盘没拉起来就发输入了'); return false; }
    kbListeners.forEach(cb => cb({ value }));
    return true;
  }
  function modal(confirm) { modalAnswer = confirm; }

  return {
    ROOT, sources, sandbox, LG, errors, warnings, stats, storage, files, dirs, DATA,
    canvas, ctx2d, listeners, load,
    tap, down, move, up, drag, draw,
    pickFile, keyboard, modal,
    kb: kbState, modalLog,
    /* 假时钟：pump(ms) 推时间，frames(n) 推帧 */
    pump, frames,
    clock() { return fakeNow; },
    pendingTimers() { return timers.length; },
    /* 便捷：当前按钮命中区的 id 列表 */
    hitId(x, y) { return LG.ui ? LG.ui.hit(x, y) : null; }
  };
}

module.exports = { boot, ROOT, PARENT };
