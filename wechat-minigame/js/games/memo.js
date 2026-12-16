/* 玩法 1：背诵卡片（Canvas 版）
   与你今晚跑通的那张一致：单词 + 音标 + 点一下才出释义 + 按钮变「下一个」 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

LG.register({
  id: 'memo',
  name: '背诵',
  mount: function (ctx) {
    var i = 0, shown = false;
    var list = ctx.dict;
    var A = LG.art;

    function draw() {
      var ui = ctx.ui;
      var w = list[i];
      ui.text('第 ' + (i + 1) + ' / ' + list.length + ' 个', ui.W / 2, 150, 16, '#8794a7');

      A.panel(30, 190, ui.W - 60, 300, { r: 24 });
      A.panda(324, 236, .42, { shadow: false });
      ui.text(w.n, ui.W / 2, 285, 44, '#eef3f9');
      ui.text('/' + w.p + '/', ui.W / 2, 345, 18, '#8794a7');
      if (shown) {
        ui.text(w.t, ui.W / 2, 420, 30, '#ffc857');
      } else {
        ui.text('（点下面按钮看释义）', ui.W / 2, 420, 15, '#8794a7');
      }

      ui.button('memoAct', shown ? '下一个' : '显示答案',
        60, 560, ui.W - 120, 76, { bg: shown ? '#ffc857' : '#1d242e', size: 22 });
      ui.text('Unit ' + w.u, ui.W / 2, 680, 13, '#81C784');
    }

    function onTouch(id) {
      if (id !== 'memoAct') return;
      if (shown) {
        shown = false;
        i = (i + 1) % list.length;
      } else {
        shown = true;
      }
    }

    return { draw: draw, onTouch: onTouch, destroy: function () {} };
  }
});
