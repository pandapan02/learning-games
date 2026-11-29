/* ══════════ 模板：贪吃蛇（骨架）══════════
   机制已定，玩法待填（明天做）。

   设计：
     蛇在 20×20 网格上移动，顶部显示目标词 careful
     场上有 7 个字母块（c a r e f u l）+ 2 个干扰字母
     蛇头吃到「下一个需要的字母」→ 变长一格，目标推进到下一位
     吃到错的字母 → 蛇缩短两格
     拼完一词 → 加分，换下一个词
     撞墙 / 撞自己 → 结束

   操作：手机滑动屏幕转向（不用键盘）
        桌面用方向键

   要做到的关键手感（别省）：
     1. 转向要缓冲队列 —— 一秒内连按两个方向不能丢
     2. 移动用格间插值（不是瞬移），否则帧率一抖就看不清
     3. 吃到正确字母：蛇头闪一下 + 短促音 + 目标字母高亮
     4. 吃到错字母：屏幕轻震 + 低沉音 + 蛇身缩短动画

   写之前先读：templates/README.md 的「机制设计对照表」
*/
LG.register({
  id: 'snake',
  name: '🐍 单词蛇',
  goal: '能按正确顺序拼出 6 个词，拼错不超过 2 次',
  desc: '蛇按 c→a→r→e→f→u→l 的顺序吃字母，吃错缩短两格',
  todo: true,

  mount: function (root, ctx) {
    root.innerHTML =
      '<div class="lgBox" style="align-items:center">' +
        '<div class="lgTip" id="snTarget"></div>' +
        '<canvas id="snCanvas" style="width:86vmin;height:86vmin;max-height:52vh;' +
          'background:#0d1218;border:2px solid #222c38;border-radius:2vmin"></canvas>' +
      '</div>' +
      '<div class="lgActs c1" style="height:10vmin">' +
        '<div class="lgAct show">滑动屏幕转向</div>' +
      '</div>';

    var canvas = document.getElementById('snCanvas');
    var g = canvas.getContext('2d');
    var N = 20;                       /* 20×20 网格 */
    var cell = 0;

    function resize() {
      var r = canvas.getBoundingClientRect();
      canvas.width = r.width * devicePixelRatio;
      canvas.height = r.width * devicePixelRatio;
      cell = canvas.width / N;
      draw();
    }
    window.addEventListener('resize', resize);
    setTimeout(resize, 60);

    /* ── TODO：蛇的状态 ──
       var snake = [{x:10,y:10}];     蛇身，[0] 是蛇头
       var dir = {x:1,y:0};           当前方向
       var queue = [];                转向缓冲
       var word = ctx.dict[0];        当前词
       var need = 0;                  已经吃到第几个字母
       var letters = [];              场上的字母块 {x,y,ch,ok}
    */

    function draw() {
      g.clearRect(0, 0, canvas.width, canvas.height);
      /* 网格线 */
      g.strokeStyle = 'rgba(255,255,255,.03)';
      g.lineWidth = 1;
      for (var i = 1; i < N; i++) {
        g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, canvas.height); g.stroke();
        g.beginPath(); g.moveTo(0, i * cell); g.lineTo(canvas.width, i * cell); g.stroke();
      }
      /* TODO：画蛇身、画字母块、画目标提示 */
      g.fillStyle = '#ffc857';
      g.font = '700 ' + (cell * 0.8) + 'px system-ui';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('骨架', canvas.width / 2, canvas.height / 2);
    }

    return {
      destroy: function () {
        window.removeEventListener('resize', resize);
      }
    };
  }
});
