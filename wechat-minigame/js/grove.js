/* 词林大厅：纯 Canvas 插画与操作区，词库和存档仍由外壳提供。
   分组里一共 19 张玩法卡（对应网页版 25 种里的 19 种）+ 每日五词 / 错词复练快捷入口。 */
(function (LG) {
  var u = LG.ui, A = LG.art, tab = 0;
  var GROUPS = [
    [ /* 认一认 */
      ['memory',  '翻盖记忆', '记住位置再翻牌', 'memory',  '#162638', '#eef3f9'],
      ['matchup', '找配对',   '消除八组词卡',   'matchup', '#243027', '#8fdca8'],
      ['memo',    '背诵',     '先想一想再揭晓', 'memo',    '#1a2230', '#ffc857'],
      ['quiz',    '选择',     '挑出正确释义',   'quiz',    '#243027', '#8fdca8'],
      ['match',   '连线',     '从左到右配成对', 'match',   '#2a1a22', '#ff8a8a'],
      ['review',  '错词复练', '再认一次错过的词', 'review', '#162638', '#ffc857']
    ],
    [ /* 玩一局 */
      ['snake',     '单词蛇',   '滑动转向吃字母', 'snake',     '#243027', '#8fdca8'],
      ['runner',    '单词酷跑', '选对答案跳过坑', 'runner',    '#1a2230', '#ffc857'],
      ['adventure', '单词冒险', '跳起来收集金币', 'adventure', '#162638', '#ffc857'],
      ['duel',      '双人对战', '同屏比一比',     'duel',      '#2a1a22', '#ff8a8a'],
      ['board',     '大富翁',   '掷骰子拼单词',   'board',     '#243027', '#8fdca8'],
      ['catch',     '接单词',   '点对的中文卡',   'catch',     '#1a2230', '#ffc857'],
      ['quandi',    '圈地',     '答对画线占地',   'quandi',    '#162638', '#ff8a8a'],
      ['stack',     '词了个词', '配词卡清槽位',   'stack',     '#2a1a22', '#ffc857']
    ],
    [ /* 拼一拼 */
      ['spell',  '拼写',     '按顺序点字母',     'spell',  '#1a2230', '#ffc857'],
      ['build',  '拼装',     '把词块组合起来',   'build',  '#243027', '#8fdca8'],
      ['hangman','单词猜谜', '补上缺失的字母',   'hangman','#2a1a22', '#ff8a8a'],
      ['phrase', '短语工坊', '看中文拼词块',     'phrase', '#162638', '#8fdca8'],
      ['wordle', '猜词',     '6 次猜 5 字母',    'wordle', '#162638', '#eef3f9']
    ]
  ];
  var TIPS = ['先认意思，再去「玩一局」里闯关', '先认一认，再回来拼一拼', '不确定时，先回「认一认」翻翻卡片'];

  /* 分组按钮：只改 tab，不触发重绘；外壳 fire() 负责 draw */
  function tap(id) { if (/^tab:[012]$/.test(id)) tab = Number(id.slice(4)); }

  function draw(st) {
    var now = new Date();
    A.scene(16, 100, 358, 168);
    u.text((now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日   /   每日练习', 36, 130, 13, 'rgba(255,255,255,.86)', 'left');
    u.text('今日五词', 35, 163, 30, 'white', 'left');
    A.action('go:daily', '开始练习  ›', 35, 190, 140, 48);

    /* 学习进度卡 */
    A.panel(16, 280, 358, 64, { r: 18 });
    var wrong = LG.wrongBook(LG.dicts.words()).filter(function (r) { return r.wrong && r.lv < 2; }).length;
    [['已学', st.seen + ' / ' + st.total], ['到期复习', st.due], ['错词复练', wrong + '  ›']].forEach(function (item, i) {
      var x = 76 + i * 119;
      if (i) u.rect(x - 60, 294, 1, 36, '#2c3646');
      u.text(String(item[1]), x, 301, 19, i === 2 ? '#ffc857' : '#eef3f9');
      u.text(item[0], x, 326, 12.5, '#8794a7');
    });
    u.zone('go:review', 256, 280, 118, 64);

    /* 分组标签 */
    ['认一认', '玩一局', '拼一拼'].forEach(function (label, i) {
      var x = 16 + i * 121;
      if (tab === i) u.roundRect(x, 354, 115, 42, 14, LG.theme.isDark() ? 'rgb(38,112,100)' : 'rgb(22,105,87)');
      u.text(label, x + 57, 375, 17, tab === i ? 'white' : '#cfd8e3');
      u.zone('tab:' + i, x, 354, 115, 42);
    });

    /* 玩法卡片：两列，最多四行（8 张） */
    GROUPS[tab].forEach(function (row, i) {
      var x = 16 + (i % 2) * 184, y = 406 + Math.floor(i / 2) * 86;
      A.shadow(x, y + 3, 174, 78, 16);
      u.roundRect(x, y, 174, 78, 16, '#1d242e', '#2c3646');
      A.tile(x + 10, y + 9, 38, row[4], row[3], row[5], 12);
      u.text(row[1], x + 56, y + 25, 16, '#eef3f9', 'left');
      u.text(row[2], x + 56, y + 51, 11.5, '#8794a7', 'left');
      u.zone('go:' + row[0], x, y, 174, 80);
    });

    /* 卡片没占满四行时，在空位放一条小提示 */
    if (GROUPS[tab].length <= 6) {
      A.panel(16, 670, 358, 72, { r: 18 });
      A.panda(58, 702, .46, { shadow: false });
      u.text('小提示', 96, 692, 13, '#ffc857', 'left');
      u.text(TIPS[tab], 96, 716, 14, '#cfd8e3', 'left');
    }

    /* 底部宠物栏 */
    A.panel(16, 762, 358, 56, { r: 17 });
    A.panda(46, 789, .36, { shadow: false });
    u.text('小竹  Lv.' + LG.petLevel(), 74, 790, 15, '#eef3f9', 'left');
    u.text('成长值  ' + LG.pet().growth, 356, 790, 14, '#cfd8e3', 'right');
  }

  LG.grove = {
    draw: draw,
    panda: A.panda, action: A.action, lines: A.lines,
    tap: tap,
    reset: function () { tab = 0; }
  };
})(globalThis.LG);
