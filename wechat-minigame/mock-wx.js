/* 浏览器演示用：注入一套 wx API + CommonJS require
   只在浏览器加载；真机走 game.js 里的 wx 分支，本文件不参与。
   注意：require 工厂必须同时传 module / exports / require 三个参数。
   —— 下拉、导入这些新功能要能在浏览器里点出来，所以这里也 mock 了
      文件系统 / 选文件 / 键盘 / 确认框。 */
(function (global) {
  var modules = {};

  function load(path) {
    if (modules[path]) return modules[path].exports;
    var src = global.__SOURCES[path];
    if (src === undefined) throw new Error('mock require: 找不到 ' + path);
    var module = { exports: {} };
    modules[path] = module;
    var factory = new Function('module', 'exports', 'require', src + '\n//# sourceURL=' + path);
    factory(module, module.exports, load); // ← 三个参数都传，缺 exports 会炸
    return module.exports;
  }

  global.require = load;

  var canvas = document.getElementById('game');
  global.__canvas = canvas;
  global.__dpr = window.devicePixelRatio || 1;

  /* ---------- 触点：按下 / 移动 / 抬起 都要转给游戏 ---------- */
  var T = { start: [], move: [], end: [] };
  var dragging = false;

  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return {
      clientX: (e.clientX - r.left) * (390 / r.width),
      clientY: (e.clientY - r.top) * (844 / r.height)
    };
  }
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true;
    var p = toLocal(e);
    T.start.forEach(function (cb) { cb({ touches: [p] }); });
  });
  window.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var p = toLocal(e);
    T.move.forEach(function (cb) { cb({ touches: [p] }); });
  });
  window.addEventListener('pointerup', function (e) {
    if (!dragging) return;
    dragging = false;
    var p = toLocal(e);
    T.end.forEach(function (cb) { cb({ changedTouches: [p] }); });
  });

  /* ---------- 内存文件系统（存 localStorage，刷新不丢） ---------- */
  var FS_KEY = 'mock_wx_fs';
  var files = {}, dirs = {};
  try {
    var saved = JSON.parse(localStorage.getItem(FS_KEY) || 'null');
    if (saved) { files = saved.files || {}; dirs = saved.dirs || {}; }
  } catch (e) {}
  function persist() {
    try { localStorage.setItem(FS_KEY, JSON.stringify({ files: files, dirs: dirs })); } catch (e) {}
  }

  var FSM = {
    accessSync: function (p) {
      if (files[p] === undefined && !dirs[p]) {
        var e = new Error('accessSync:fail no such file or directory ' + p);
        e.errMsg = e.message; throw e;
      }
    },
    mkdirSync: function (p) { dirs[p] = true; persist(); },
    readdirSync: function (p) {
      return Object.keys(files).filter(function (k) {
        return k.indexOf(p + '/') === 0 && k.slice(p.length + 1).indexOf('/') < 0;
      }).map(function (k) { return k.slice(p.length + 1); });
    },
    readFileSync: function (p) {
      if (files[p] === undefined) {
        var e = new Error('readFileSync:fail no such file ' + p);
        e.errMsg = e.message; throw e;
      }
      return files[p];
    },
    writeFileSync: function (p, data) { files[p] = String(data); persist(); },
    unlinkSync: function (p) { delete files[p]; persist(); },
    statSync: function (p) { return { size: (files[p] || '').length }; },
    readFile: function (o) {
      try { o.success && o.success({ data: FSM.readFileSync(o.filePath) }); }
      catch (e) { o.fail && o.fail({ errMsg: e.message }); }
    },
    writeFile: function (o) {
      try { FSM.writeFileSync(o.filePath, o.data); o.success && o.success({}); }
      catch (e) { o.fail && o.fail({ errMsg: e.message }); }
    }
  };

  var KB = [];

  global.wx = {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    getSystemInfoSync: function () {
      return { pixelRatio: global.__dpr, windowWidth: 390, windowHeight: 844,
        theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' };
    },
    createCanvas: function () { return canvas; },
    onTouchStart: function (cb) { T.start.push(cb); },
    onTouchMove: function (cb) { T.move.push(cb); },
    onTouchEnd: function (cb) { T.end.push(cb); },
    setStorageSync: function (k, v) { localStorage.setItem('wx_' + k, JSON.stringify(v)); },
    getStorageSync: function (k) {
      var s = localStorage.getItem('wx_' + k);
      return s ? JSON.parse(s) : '';
    },
    getFileSystemManager: function () { return FSM; },

    /* 音效：浏览器里用 HTMLAudio 播 assets/audio/*.mp3（演示页里已内联成 data URI） */
    createInnerAudioContext: function () {
      var a = { src: '', autoplay: false, loop: false, volume: 1, _el: null, _err: [] };
      a.onError = function (cb) { a._err.push(cb); };
      a.play = function () {
        try {
          if (!a._el) { a._el = new Audio(); a._el.preload = 'auto'; }
          if (a._el.getAttribute('src') !== a.src) a._el.setAttribute('src', a.src);
          a._el.volume = Math.max(0, Math.min(1, a.volume));
          a._el.currentTime = 0;
          var p = a._el.play();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      };
      a.stop = function () { try { if (a._el) a._el.pause(); } catch (e) {} };
      a.seek = function (t) { try { if (a._el) a._el.currentTime = t; } catch (e) {} };
      return a;
    },

    /* 真机是微信的聊天文件选择器；浏览器里用系统文件框代替 */
    chooseMessageFile: function (o) {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,application/json';
      var done = false;
      function fail() {
        if (done) return;
        done = true;
        o.fail && o.fail({ errMsg: 'chooseMessageFile:fail cancel' });
      }
      inp.addEventListener('cancel', fail);
      setTimeout(function () { if (!done) fail(); }, 60000);   // 兜底：别让面板一直卡在“读文件中”
      inp.addEventListener('change', function () {
        if (done) return;
        var f = inp.files && inp.files[0];
        if (!f) { fail(); return; }
        var rd = new FileReader();
        rd.onload = function () {
          if (done) return;
          done = true;
          var p = 'wxfile://tmp/' + f.name;
          files[p] = String(rd.result);
          persist();
          o.success && o.success({ tempFiles: [{ path: p, name: f.name, size: f.size, type: 'file' }] });
        };
        rd.onerror = fail;
        rd.readAsText(f);
      });
      inp.click();
    },

    /* 真机是多行原生键盘；浏览器里用 prompt 顶替，一次贴一整段 */
    showKeyboard: function (o) {
      var v = window.prompt('粘贴单词表（每行一个，如 excited 兴奋的）', o.defaultValue || '');
      if (v !== null && v !== undefined) {
        KB.forEach(function (cb) { cb({ value: v }); });
      }
    },
    hideKeyboard: function () {},
    onKeyboardInput: function (cb) { KB.push(cb); },
    onKeyboardConfirm: function () {},

    showModal: function (o) {
      var yes = window.confirm((o.title || '') + (o.content ? '\n' + o.content : ''));
      o.success && o.success({ confirm: yes, cancel: !yes });
    }
  };
})(window);
