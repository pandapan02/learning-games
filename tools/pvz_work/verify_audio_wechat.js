/* ══════════ 验证：SfxKit 的微信音频兜底 ══════════
   在 Node 里造两个假浏览器环境，把 audio.js 原文各跑一遍：
     A. 微信 UA  → 必须走 <audio> + data URI，不许碰 AudioContext
     B. 普通 UA  → 必须仍走 AudioContext，不许多造 <audio>
   再直接检查 WAV 编码出来的字节是不是合法（44 字节头 + 16bit PCM）。
   这些是「走哪条路」的验证，不是真机听感——真机还得刘老师测。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, 'audio.js'), 'utf8');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  ← ' + extra : '')); }
}

function env(ua) {
  const made = { audio: [], ac: 0, src: 0, listeners: {} };

  function FakeAudio() {
    this.src = ''; this.volume = 1; this.preload = '';
    this.currentTime = 0;
    this.playCount = 0;
    made.audio.push(this);
  }
  FakeAudio.prototype.play = function () {
    this.playCount++;
    return Promise.resolve();
  };
  FakeAudio.prototype.pause = function () {};

  function FakeAC() {
    made.ac++;
    this.state = 'running';
    this.destination = {};
  }
  FakeAC.prototype.createBuffer = function (ch, len) {
    return { length: len, getChannelData: function () { return new Float32Array(len); } };
  };
  FakeAC.prototype.createBufferSource = function () {
    made.src++;
    return { buffer: null, connect: function () {}, start: function () {} };
  };
  FakeAC.prototype.createGain = function () {
    return { gain: { value: 0 }, connect: function () {} };
  };
  FakeAC.prototype.resume = function () {};

  const win = { Audio: FakeAudio, AudioContext: FakeAC };
  const sandbox = {
    window: win, navigator: { userAgent: ua },
    Audio: FakeAudio, AudioContext: FakeAC,
    document: { addEventListener: function (k, f) { made.listeners[k] = f; } },
    WeixinJSBridge: null,
    btoa: function (s) { return Buffer.from(s, 'binary').toString('base64'); },
    Buffer: Buffer,
    console: console, Math: Math, Date: Date,
    ArrayBuffer: ArrayBuffer, DataView: DataView,
    Float32Array: Float32Array, Uint8Array: Uint8Array,
    Promise: Promise
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox);
  return { K: win.SfxKit, made: made, sandbox: sandbox };
}

/* ── A. 微信环境 ── */
const wx = env('Mozilla/5.0 (iPhone; CPU iPhone OS 16_0) MicroMessenger/8.0.40');
ok('微信 UA 被识别', wx.K.isWeChat === true);
ok('SfxKit 暴露了 toWav / unlock（验证与调用都用得上）',
   typeof wx.K.toWav === 'function' && typeof wx.K.unlock === 'function');

wx.K.play('card');
ok('微信下 play() 造了 <audio>', wx.made.audio.length === 1, wx.made.audio.length);
ok('微信下 <audio>.src 是 WAV data URI',
   /^data:audio\/wav;base64,/.test(wx.made.audio[0].src || ''),
   (wx.made.audio[0].src || '').slice(0, 30));
ok('微信下 <audio>.play() 被调用', wx.made.audio[0].playCount === 1);
ok('微信下没碰 AudioContext（绕开 iOS 微信那个能建不能响的坑）',
   wx.made.ac === 0 && wx.made.src === 0, 'ac=' + wx.made.ac + ' src=' + wx.made.src);
ok('音量传给了 <audio>', wx.made.audio[0].volume === wx.K.volume);

wx.K.play('card');
ok('同一个音效复用同一个 <audio> 实例',
   wx.made.audio.length === 1 && wx.made.audio[0].playCount === 2);

/* ── B. 普通浏览器 ── */
const normal = env('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0');
ok('普通 UA 不误判成微信', normal.K.isWeChat === false);
normal.K.play('card');
ok('普通下仍走 AudioContext', normal.made.ac === 1 && normal.made.src === 1,
   'ac=' + normal.made.ac + ' src=' + normal.made.src);
ok('普通下不多造 <audio>', normal.made.audio.length === 0);

/* ── C. WAV 编码正确性 ── */
function str(ab, off, n) {
  const v = new DataView(ab), s = [];
  for (let i = 0; i < n; i++) s.push(String.fromCharCode(v.getUint8(off + i)));
  return s.join('');
}
const names = Object.keys(wx.K.sounds);
let wavOk = 0;
names.forEach(function (n) {
  const ab = wx.K.wav(n);
  const v = new DataView(ab);
  const samples = wx.K.buffer(n).length;
  const good =
    str(ab, 0, 4) === 'RIFF' &&
    str(ab, 8, 4) === 'WAVE' &&
    str(ab, 12, 4) === 'fmt ' &&
    str(ab, 36, 4) === 'data' &&
    v.getUint16(20, true) === 1 &&      /* PCM */
    v.getUint16(22, true) === 1 &&      /* 单声道 */
    v.getUint32(24, true) === 44100 &&
    v.getUint16(34, true) === 16 &&
    v.getUint32(40, true) === samples * 2 &&
    ab.byteLength === 44 + samples * 2;
  if (good) wavOk++;
  else console.log('   WAV 头有问题：' + n);
});
ok('八个音效都编成合法 WAV（头字段与长度全对）', wavOk === 8, wavOk + '/8');

/* 超范围样本必须 clip 到 int16，不能写坏相邻字节 */
const spike = new Float32Array([5, -5, 0, 1, -1]);
const ab2 = wx.K.toWav(spike, 44100);
const v2 = new DataView(ab2);
ok('超范围样本被 clip（+5 → 32767）', v2.getInt16(44, true) === 32767, v2.getInt16(44, true));
ok('超范围样本被 clip（-5 → -32768）', v2.getInt16(46, true) === -32768, v2.getInt16(46, true));

/* ── D. warm 不预编码（微信下别让 8 个 data URI 常驻） ── */
const wx2 = env('MicroMessenger/8.0');
wx2.K.warm();
ok('warm() 在微信下不造 <audio>', wx2.made.audio.length === 0);
wx2.K.play('mow');
ok('mow 是首次播放时才编码（懒生成）', wx2.made.audio.length === 1);
ok('mow 的 WAV data URI 确实生成了',
   wx2.made.audio[0].src.length > 1000, wx2.made.audio[0].src.length + ' 字符');

/* ── E. 微信桥未就绪时挂等待，不把声音吞掉 ── */
const wx3 = env('MicroMessenger/8.0');
wx3.K.unlock();
ok('WeixinJSBridge 未就绪时挂了 WeixinJSBridgeReady 监听',
   !!wx3.made.listeners.WeixinJSBridgeReady);

console.log('\n汇总 { pass: ' + pass + ' fail: ' + fail + ' }');
process.exit(fail ? 1 : 0);
