/* ══════════ SfxKit · jsfxr 合成公式的紧凑移植 ══════════
   来源：chr15m/jsfxr（Unlicense，公共领域）
   只搬"参数 + 合成"，不搬 UI、不搬 RIFF/WAV 导出。
   产出 Float32Array，直接塞进 AudioBuffer 播，**不落任何音频文件、不占主包**。

   用法：
     SfxKit.play('shoot')        // 首次会渲染并缓存
     SfxKit.volume = 0.35        // 总线音量

   参数含义（与原版一致）：
     wave_type     0 方波 / 1 锯齿 / 2 正弦 / 3 噪声
     p_base_freq   起始频率（0~1，非线性）
     p_freq_limit  频率下限，>0 时到点即停
     p_freq_ramp   频率滑（负=下扫）  p_freq_dramp 滑的滑
     p_duty        方波占空比 0~1     p_duty_ramp 占空比滑
     p_env_attack/sustain/decay  包络三段
     p_env_punch   起音顶一下
     p_vib_strength/speed  颤音
     p_arp_mod/speed       琶音（一跳到另一个音高）
     p_lpf_freq/ramp/resonance  低通   p_hpf_freq/ramp 高通
     p_pha_offset/ramp     镶边
     p_repeat_speed        自动重复
     sound_vol     音量（对数）
*/
(function (root) {
  'use strict';

  var OVERSAMPLING = 8, MASTER = 1, RATE = 44100, MAXSEC = 2;

  function d(p) {
    var o = {
      wave_type: 0, sample_rate: RATE, sound_vol: 0.5,
      p_base_freq: 0.3, p_freq_limit: 0, p_freq_ramp: 0, p_freq_dramp: 0,
      p_duty: 0, p_duty_ramp: 0, p_vib_strength: 0, p_vib_speed: 0,
      p_env_attack: 0, p_env_sustain: 0.3, p_env_decay: 0.4, p_env_punch: 0,
      p_lpf_freq: 1, p_lpf_ramp: 0, p_lpf_resonance: 0,
      p_hpf_freq: 0, p_hpf_ramp: 0,
      p_pha_offset: 0, p_pha_ramp: 0, p_repeat_speed: 0,
      p_arp_mod: 0, p_arp_speed: 0
    };
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) o[k] = p[k];
    return o;
  }

  /* 逐样本渲染，公式照搬 SoundEffect.prototype.getRawBuffer */
  function render(raw) {
    var ps = d(raw);
    var fltp = 0, fltdp = 0, fltphp = 0;
    var noise = new Array(32), i;
    for (i = 0; i < 32; i++) noise[i] = Math.random() * 2 - 1;

    var envStage = 0, envElapsed = 0, vibPhase = 0, phase = 0, ipp = 0;
    var flanger = new Array(1024);
    for (i = 0; i < 1024; i++) flanger[i] = 0;

    var summands = Math.floor(44100 / (ps.sample_rate || RATE)) || 1;
    var gain = Math.exp(ps.sound_vol) - 1;
    var waveShape = parseInt(ps.wave_type, 10) || 0;

    var period, periodMax, enableCut, periodMult, periodMultSlide;
    var duty, dutySlide, arpMult, arpTime;
    var elapsedSinceRepeat = 0;

    var envLen = [
      Math.floor(ps.p_env_attack * ps.p_env_attack * 100000),
      Math.floor(ps.p_env_sustain * ps.p_env_sustain * 100000),
      Math.floor(ps.p_env_decay * ps.p_env_decay * 100000)
    ];
    var punch = ps.p_env_punch;

    var fltw = Math.pow(ps.p_lpf_freq, 3) * 0.1;
    var lpfOn = ps.p_lpf_freq !== 1;
    var fltw_d = 1 + ps.p_lpf_ramp * 0.0001;
    var fltdmp = 5 / (1 + Math.pow(ps.p_lpf_resonance, 2) * 20) * (0.01 + fltw);
    if (fltdmp > 0.8) fltdmp = 0.8;
    var flthp = Math.pow(ps.p_hpf_freq, 2) * 0.1;
    var flthp_d = 1 + ps.p_hpf_ramp * 0.0003;

    var vibSpeed = Math.pow(ps.p_vib_speed, 2) * 0.01;
    var vibAmp = ps.p_vib_strength * 0.5;

    var flangerOffset = Math.pow(ps.p_pha_offset, 2) * 1020;
    if (ps.p_pha_offset < 0) flangerOffset = -flangerOffset;
    var flangerSlide = Math.pow(ps.p_pha_ramp, 2) * 1;
    if (ps.p_pha_ramp < 0) flangerSlide = -flangerSlide;

    var repeatTime = Math.floor(Math.pow(1 - ps.p_repeat_speed, 2) * 20000 + 32);
    if (ps.p_repeat_speed === 0) repeatTime = 0;

    function initForRepeat() {
      elapsedSinceRepeat = 0;
      period = 100 / (ps.p_base_freq * ps.p_base_freq + 0.001);
      periodMax = 100 / (ps.p_freq_limit * ps.p_freq_limit + 0.001);
      enableCut = ps.p_freq_limit > 0;
      periodMult = 1 - Math.pow(ps.p_freq_ramp, 3) * 0.01;
      periodMultSlide = -Math.pow(ps.p_freq_dramp, 3) * 0.000001;
      duty = 0.5 - ps.p_duty * 0.5;
      dutySlide = -ps.p_duty_ramp * 0.00005;
      arpMult = ps.p_arp_mod >= 0
        ? 1 - Math.pow(ps.p_arp_mod, 2) * 0.9
        : 1 + Math.pow(ps.p_arp_mod, 2) * 10;
      arpTime = Math.floor(Math.pow(1 - ps.p_arp_speed, 2) * 20000 + 32);
      if (ps.p_arp_speed === 1) arpTime = 0;
    }
    initForRepeat();

    var out = [], sampleSum = 0, numSummed = 0, cap = RATE * MAXSEC;

    for (var t = 0; ; ++t) {
      if (repeatTime !== 0 && ++elapsedSinceRepeat >= repeatTime) initForRepeat();

      if (arpTime !== 0 && t >= arpTime) { arpTime = 0; period *= arpMult; }

      periodMult += periodMultSlide;
      period *= periodMult;
      if (period > periodMax) {
        period = periodMax;
        if (enableCut) break;
      }

      var rfperiod = period;
      if (vibAmp > 0) {
        vibPhase += vibSpeed;
        rfperiod = period * (1 + Math.sin(vibPhase) * vibAmp);
      }
      var iperiod = Math.floor(rfperiod);
      if (iperiod < OVERSAMPLING) iperiod = OVERSAMPLING;

      duty += dutySlide;
      if (duty < 0) duty = 0;
      if (duty > 0.5) duty = 0.5;

      if (++envElapsed > envLen[envStage]) {
        envElapsed = 0;
        if (++envStage > 2) break;
      }
      var envf = envElapsed / envLen[envStage], envVol;
      if (envStage === 0) envVol = envf;
      else if (envStage === 1) envVol = 1 + (1 - envf) * 2 * punch;
      else envVol = 1 - envf;

      flangerOffset += flangerSlide;
      var iphase = Math.abs(Math.floor(flangerOffset));
      if (iphase > 1023) iphase = 1023;

      if (flthp_d !== 0) {
        flthp *= flthp_d;
        if (flthp < 0.00001) flthp = 0.00001;
        if (flthp > 0.1) flthp = 0.1;
      }

      var sample = 0;
      for (var si = 0; si < OVERSAMPLING; ++si) {
        var sub = 0;
        phase++;
        if (phase >= iperiod) {
          phase %= iperiod;
          if (waveShape === 3) for (i = 0; i < 32; ++i) noise[i] = Math.random() * 2 - 1;
        }
        var fp = phase / iperiod;
        if (waveShape === 0) {
          sub = fp < duty ? 0.5 : -0.5;
        } else if (waveShape === 1) {
          sub = fp < duty ? -1 + 2 * fp / duty : 1 - 2 * (fp - duty) / (1 - duty);
        } else if (waveShape === 2) {
          sub = Math.sin(fp * 2 * Math.PI);
        } else {
          sub = noise[Math.floor(phase * 32 / iperiod)];
        }

        var pp = fltp;
        fltw *= fltw_d;
        if (fltw < 0) fltw = 0;
        if (fltw > 0.1) fltw = 0.1;
        if (lpfOn) {
          fltdp += (sub - fltp) * fltw;
          fltdp -= fltdp * fltdmp;
        } else {
          fltp = sub;
          fltdp = 0;
        }
        fltp += fltdp;

        fltphp += fltp - pp;
        fltphp -= fltphp * flthp;
        sub = fltphp;

        flanger[ipp & 1023] = sub;
        sub += flanger[(ipp - iphase + 1024) & 1023];
        ipp = (ipp + 1) & 1023;

        sample += sub * envVol;
      }

      sampleSum += sample;
      if (++numSummed >= summands) {
        numSummed = 0;
        sample = sampleSum / summands;
        sampleSum = 0;
      } else {
        continue;
      }

      sample = sample / OVERSAMPLING * MASTER * gain;
      out.push(sample);
      if (out.length >= cap) break;
    }

    return new Float32Array(out);
  }

  /* ── 本项目用的八个音效（参数照 jsfxr 的键名，数值按手感调过）── */
  var SOUNDS = {
    /* 答对：传送带送出一张卡 —— 短促上挑的方波 */
    card: {
      wave_type: 0, p_base_freq: 0.42, p_duty: 0.32,
      p_env_attack: 0, p_env_sustain: 0.16, p_env_decay: 0.16, p_env_punch: 0.35,
      p_hpf_freq: 0.06, sound_vol: 0.32
    },
    /* 种下植物 —— 闷一点的点击 */
    plant: {
      wave_type: 0, p_base_freq: 0.30, p_duty: 0.5, p_freq_ramp: 0.18,
      p_lpf_freq: 0.55,
      p_env_attack: 0, p_env_sustain: 0.17, p_env_decay: 0.19,
      sound_vol: 0.34
    },
    /* 射手开火 —— 激光 */
    shoot: {
      wave_type: 1, p_base_freq: 0.58, p_freq_limit: 0.20, p_freq_ramp: -0.34,
      p_duty: 0.44, p_duty_ramp: -0.42,
      p_env_attack: 0, p_env_sustain: 0.10, p_env_decay: 0.15, p_env_punch: 0.15,
      p_hpf_freq: 0.10, sound_vol: 0.14
    },
    /* 命中/打死 —— 短噪声味的下撞 */
    hit: {
      wave_type: 0, p_base_freq: 0.26, p_freq_ramp: -0.40,
      p_env_attack: 0, p_env_sustain: 0.08, p_env_decay: 0.18,
      sound_vol: 0.26
    },
    /* 割草机 —— 长一点、带颤音的下扫，一耳朵听出"这一路清了" */
    mow: {
      wave_type: 1, p_base_freq: 0.46, p_freq_limit: 0.05, p_freq_ramp: -0.21,
      p_freq_dramp: -0.05, p_vib_strength: 0.35, p_vib_speed: 0.42,
      p_env_attack: 0.04, p_env_sustain: 0.30, p_env_decay: 0.34, p_env_punch: 0.2,
      p_hpf_freq: 0.05, sound_vol: 0.26
    },
    /* 答错 —— 闷、短、不刺耳（差生别被音效打击） */
    wrong: {
      wave_type: 0, p_base_freq: 0.20, p_freq_ramp: -0.22, p_duty: 0.42,
      p_lpf_freq: 0.62,
      p_env_attack: 0, p_env_sustain: 0.12, p_env_decay: 0.24,
      sound_vol: 0.26
    },
    /* 通关 —— 上行琶音 */
    win: {
      wave_type: 0, p_base_freq: 0.26, p_duty: 0.28, p_freq_ramp: 0.12,
      p_arp_speed: 0.62, p_arp_mod: 0.62,
      p_env_attack: 0, p_env_sustain: 0.24, p_env_decay: 0.26, p_env_punch: 0.15,
      sound_vol: 0.34
    },
    /* 失败 —— 下行长音 */
    lose: {
      wave_type: 1, p_base_freq: 0.34, p_freq_limit: 0.04, p_freq_ramp: -0.30,
      p_lpf_freq: 0.6,
      p_env_attack: 0, p_env_sustain: 0.22, p_env_decay: 0.30,
      sound_vol: 0.30
    }
  };

  /* ══════════ 播放：两条路分开走 ══════════
     原因是微信内置浏览器（X5 / WKWebView）：
       · 非微信：AudioContext + AudioBuffer，最省，零编码
       · 微信  ：<audio> 标签 + WAV 的 data URI
                 iOS 微信里 AudioContext 常见的表现是「能建出来但不响」，
                 而且必须在用户手势里才能解锁。<audio> 配合 WeixinJSBridge 的
                 getNetworkType 是实际验证过能响的路子。
                 （思路参照 yunduo0106/word-snake，但那边是内嵌 base64 死数据、
                   占它单文件 60% 体积；我们这里是把合成结果实时编码成 WAV，
                   不占主包，按需生成。）

     关键一点：编码 WAV 不需要 AudioContext —— render() 本来就产 Float32Array，
     自己拼 44 字节头就行，所以微信下连 AudioContext 都不用碰。 */
  var WX = (function () {
    try {
      return typeof navigator !== 'undefined' &&
        /MicroMessenger|wxwork/i.test(navigator.userAgent || '');
    } catch (e) { return false; }
  })();

  /* Float32Array → 16bit PCM 单声道 WAV（44 字节头 + 数据） */
  function toWav(data, rate) {
    var n = data.length, bytes = 44 + n * 2;
    var ab = new ArrayBuffer(bytes), v = new DataView(ab);
    function str(o, s) {
      for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
    }
    str(0, 'RIFF'); v.setUint32(4, bytes - 8, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);            /* PCM */
    v.setUint16(22, 1, true);            /* 单声道 */
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);     /* byteRate */
    v.setUint16(32, 2, true);            /* blockAlign */
    v.setUint16(34, 16, true);           /* 16 位 */
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) {
      var s = data[i];
      if (s > 1) s = 1; else if (s < -1) s = -1;
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return ab;
  }

  /* base64：分块喂 btoa，避免一次 apply 几十万个参数把栈顶爆 */
  function b64(bytes) {
    if (typeof btoa === 'function') {
      var s = '', CH = 0x8000;
      for (var i = 0; i < bytes.length; i += CH) {
        var part = bytes.subarray ? bytes.subarray(i, i + CH) : bytes.slice(i, i + CH);
        s += String.fromCharCode.apply(null, part);
      }
      return btoa(s);
    }
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    return '';
  }

  var AC = null, cache = {}, uriCache = {}, els = {}, unlocked = false;

  function ctx() {
    if (AC) return AC;
    try {
      var C = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      AC = C ? new C() : null;
    } catch (e) { AC = null; }
    return AC;
  }

  /* 某个音效的 data URI，懒生成后缓存（mow 最长 0.47s ≈ 55KB） */
  function dataUri(name) {
    if (uriCache[name]) return uriCache[name];
    var data = SfxKit.buffer(name);
    if (!data || !data.length) return '';
    try {
      uriCache[name] = 'data:audio/wav;base64,' + b64(new Uint8Array(toWav(data, RATE)));
      return uriCache[name];
    } catch (e) { return ''; }
  }

  function silentUri() {
    if (uriCache.__silent) return uriCache.__silent;
    try {
      var z = new Float32Array(2205);   /* 50ms 静音，只用来解锁 */
      uriCache.__silent = 'data:audio/wav;base64,' + b64(new Uint8Array(toWav(z, RATE)));
      return uriCache.__silent;
    } catch (e) { return ''; }
  }

  function playWx(name) {
    var a = els[name];
    if (!a) {
      try { a = new Audio(); } catch (e) { return false; }
      a.preload = 'auto';
      els[name] = a;
    }
    var uri = dataUri(name);
    if (!uri) return false;
    try {
      if (a.src !== uri) a.src = uri;
      a.volume = SfxKit.volume;
      try { a.currentTime = 0; } catch (e2) {}
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
      return true;
    } catch (e3) { return false; }
  }

  /* 微信首次解锁：必须在用户手势里调。getNetworkType 的回调里播一次静音才算真解锁。 */
  function unlockWx() {
    if (!WX || unlocked) return;
    unlocked = true;
    var kick = function () {
      var u = silentUri();
      if (!u) return;
      var a = els.__boot;
      if (!a) { try { a = new Audio(); } catch (e) { return; } els.__boot = a; }
      a.src = u; a.volume = 0.01;
      try { var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e2) {}
    };
    try {
      if (typeof window !== 'undefined' && window.WeixinJSBridge && window.WeixinJSBridge.invoke) {
        window.WeixinJSBridge.invoke('getNetworkType', {}, kick);
      } else if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('WeixinJSBridgeReady', kick, false);
      }
    } catch (e) {}
  }

  var SfxKit = {
    sounds: SOUNDS,
    volume: 0.9,
    isWeChat: WX,
    render: render,
    toWav: toWav,
    unlock: unlockWx,
    /* 渲染但不播（给验证脚本和"预渲染"用） */
    buffer: function (name) {
      var ps = SOUNDS[name];
      if (!ps) return null;
      if (!cache[name]) cache[name] = render(ps);
      return cache[name];
    },
    /* 给验证脚本用：看一眼真编出来的 WAV */
    wav: function (name) {
      var data = SfxKit.buffer(name);
      return data && data.length ? toWav(data, RATE) : null;
    },
    play: function (name) {
      if (!SOUNDS[name]) return;
      if (WX) {
        /* 微信：走 <audio>。顺手解锁一次——play 总是由点击触发，本身就是手势。 */
        if (!unlocked && playWx(name)) { unlocked = true; return; }
        if (playWx(name)) return;
        /* 极少数环境 <audio> 也不行，再退回 WebAudio 试一把 */
      }
      var c = ctx();
      if (!c) return;
      try {
        if (c.state === 'suspended') c.resume();
        var data = SfxKit.buffer(name);
        if (!data || !data.length) return;
        var buf = c.createBuffer(1, data.length, RATE);
        buf.getChannelData(0).set(data);
        var src = c.createBufferSource(), g = c.createGain();
        g.gain.value = SfxKit.volume;
        src.buffer = buf;
        src.connect(g); g.connect(c.destination);
        src.start();
      } catch (e) {}
    },
    /* 预渲染全部，避免第一次播的时候卡一下。
       微信下只渲染 Float32Array，不预编码（编码是懒的，省掉 150KB 字符串常驻）。 */
    warm: function () {
      for (var k in SOUNDS) if (Object.prototype.hasOwnProperty.call(SOUNDS, k)) SfxKit.buffer(k);
    }
  };

  if (typeof module === 'object' && module.exports) module.exports = SfxKit;
  root.SfxKit = SfxKit;
})(typeof window !== 'undefined' ? window : this);
