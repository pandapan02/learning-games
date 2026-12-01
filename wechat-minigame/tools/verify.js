/* 浏览器 mock 验证器（Node 环境，无需 Chromium）
   检查：词库加载、玩法注册数、每玩法绘制调用>0、触摸命中、console 零报错。
   用法：node tools/verify.js [期望玩法数] */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/* 兼容两种目录结构：
   A) 分支布局 <项目>/tools/verify.js + <项目>/game.js  → 父目录就是项目根
   B) 工作区布局 <上层>/tools/verify.js + <上层>/wechat-minigame/game.js */
const PARENT = path.join(__dirname, '..');
const ROOT = fs.existsSync(path.join(PARENT, 'game.js'))
  ? PARENT
  : path.join(PARENT, 'wechat-minigame');
const EXPECT = parseInt(process.argv[2] || '11', 10);
console.log('项目根:', ROOT);
const errors = [];

/* ---------- 1. 读源码（与 demo.html 的 __SOURCES 同源） ---------- */
const sources = {};
function add(rel, disk) {
  sources[rel] = fs.readFileSync(path.join(ROOT, disk), 'utf8');
}
add('./game.js', 'game.js');
/* js 根目录下的所有模块（dict / ui / store / 后续新增自动纳入） */
fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).sort().forEach(f => {
  add('./js/' + f, 'js/' + f);
});
const gamesDir = path.join(ROOT, 'js', 'games');
fs.readdirSync(gamesDir).filter(f => f.endsWith('.js')).sort().forEach(f => {
  add('./js/games/' + f, 'js/games/' + f);
});

/* ---------- 2. 画布 ctx mock（统计绘制调用） ---------- */
const stats = { ops: 0, touches: 0 };
const grad = { addColorStop() {} };
function makeCtx() {
  const c = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    shadowColor: '', shadowBlur: 0, globalAlpha: 1, lineCap: '',
    setTransform() {}, scale() {}, save() {}, restore() {}, translate() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arcTo() {}, arc() {},
    ellipse() {}, quadraticCurveTo() {}, bezierCurveTo() {}, rect() {}, clip() {},
    clearRect() {}, strokeRect() {}, drawImage() {}, measureText() { return { width: 10 }; },
    createRadialGradient() { return grad; }, createLinearGradient() { return grad; },
    createPattern() { return null; }, getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
    fill() { stats.ops++; }, stroke() { stats.ops++; }, fillRect() { stats.ops++; },
    strokeText() { stats.ops++; }, fillText() { stats.ops++; }
  };
  return c;
}
const ctx2d = makeCtx();
const listeners = {};
const canvas = {
  width: 1170, height: 2532, style: {},
  getContext() { return ctx2d; },
  addEventListener(t, cb) { (listeners[t] = listeners[t] || []).push(cb); },
  getBoundingClientRect() { return { left: 0, top: 0, width: 390, height: 844 }; }
};

/* ---------- 3. 沙箱：globalThis / wx / document / require ---------- */
const sandbox = {
  console: { log() {}, warn() {}, error(m) { errors.push('console.error: ' + m); } },
  setTimeout, clearTimeout, setInterval, clearInterval,
  Date, Math, JSON, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
  Array, Object, String, Number, Boolean, RegExp, Error
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.devicePixelRatio = 1;
sandbox.innerWidth = 390;
sandbox.innerHeight = 844;
const storage = {};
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
sandbox.wx = {
  getSystemInfoSync() { return { pixelRatio: 1, windowWidth: 390, windowHeight: 844 }; },
  createCanvas() { return canvas; },
  onTouchStart(cb) { (listeners.touch = listeners.touch || []).push(cb); },
  setStorageSync(k, v) { storage['wx_' + k] = JSON.stringify(v); },
  getStorageSync(k) { const s = storage['wx_' + k]; return s ? JSON.parse(s) : ''; }
};
sandbox.__canvas = canvas;
sandbox.__dpr = 1;

const modules = {};
function load(p) {
  if (modules[p]) return modules[p].exports;
  const src = sources[p];
  if (src === undefined) throw new Error('require 找不到: ' + p);
  const mod = { exports: {} };
  modules[p] = mod;
  const factory = new Function('module', 'exports', 'require', 'globalThis', 'window', 'wx', 'document', 'localStorage', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame',
    src + '\n//# sourceURL=' + p);
  factory(mod, mod.exports, load, sandbox, sandbox, sandbox.wx, sandbox.document, sandbox.localStorage,
    setTimeout, setInterval, clearTimeout, clearInterval, cb => setTimeout(cb, 16));
  return mod.exports;
}
sandbox.require = load;

/* ---------- 4. 启动 ---------- */
try {
  load('./game.js');
} catch (e) {
  errors.push('启动异常: ' + e.message + '\n' + e.stack);
}

const LG = sandbox.LG || {};
const games = LG.games || [];
const report = [];
report.push('词库: ' + (LG.dict ? LG.dict.count : '?') + ' 词');
report.push('注册玩法: ' + games.length + ' (期望 ' + EXPECT + ')');
if (games.length !== EXPECT) errors.push('玩法数不符: ' + games.length + ' != ' + EXPECT);

/* ---------- 5. 逐玩法：切换 → 绘制 → 触摸 ---------- */
function touch(x, y) {
  try {
    stats.touches++;
    sandbox.__LG_TOUCH({ clientX: x, clientY: y });
  } catch (e) {
    errors.push('触摸异常: ' + e.message);
  }
}
function draw() {
  try { sandbox.__LG_DRAW(); } catch (e) { errors.push('绘制异常: ' + e.message); }
}

for (let i = 0; i < games.length; i++) {
  const before = stats.ops;
  // 点 __nav 切到下一个玩法（按钮中心 320,46），切换后自动 draw
  touch(320, 46);
  draw();
  const initOps = stats.ops - before;
  // 在玩法区均匀点几下，覆盖大部分按钮布局
  [100, 195, 290].forEach(x => [220, 330, 440, 550, 660, 770].forEach(y => touch(x, y)));
  draw();
  const ops = stats.ops - before;
  report.push('  ' + (i + 1) + '. ' + (games[i].name || games[i].id) + '  初始绘制+' + initOps + ' 总+' + ops);
  if (initOps <= 0) errors.push('玩法无绘制: ' + games[i].id);
}

/* ---------- 6. 结果 ---------- */
console.log(report.join('\n'));
console.log('绘制调用总数: ' + stats.ops + '，触摸次数: ' + stats.touches);
if (errors.length) {
  console.log('FAIL ' + errors.length + ' 项:');
  errors.forEach(e => console.log('  - ' + e));
  process.exit(1);
} else {
  console.log('PASS 零报错');
  process.exit(0);
}
