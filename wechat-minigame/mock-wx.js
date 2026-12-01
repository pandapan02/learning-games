/* 浏览器演示用：注入一套 wx API + CommonJS require
   只在浏览器加载；真机走 game.js 里的 wx 分支，本文件不参与。
   注意：require 工厂必须同时传 module / exports / require 三个参数。 */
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

  global.wx = {
    getSystemInfoSync: function () {
      return { pixelRatio: global.__dpr, windowWidth: 390, windowHeight: 844 };
    },
    createCanvas: function () { return canvas; },
    onTouchStart: function (cb) {
      canvas.addEventListener('pointerdown', function (e) {
        var r = canvas.getBoundingClientRect();
        var x = (e.clientX - r.left) * (390 / r.width);
        var y = (e.clientY - r.top) * (844 / r.height);
        cb({ touches: [{ clientX: x, clientY: y }] });
      });
    },
    setStorageSync: function (k, v) { localStorage.setItem('wx_' + k, JSON.stringify(v)); },
    getStorageSync: function (k) {
      var s = localStorage.getItem('wx_' + k);
      return s ? JSON.parse(s) : '';
    }
  };
})(window);
