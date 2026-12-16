/* 双主题：白天亮色（绿白，就是网页版原来那套）/ 黑夜深色
   —— 代码里所有颜色仍按深色写，绘制时按当前主题翻译，避免 13 个文件里逐个改色值。
   关键：同一个色值在不同语境下意思不同，必须分开映射。
     例 #eef3f9 在 ui.text 里是「深底上的白字」，在 roundRect 里是「白卡片底」。
     前者亮色主题要变深绿，后者亮色主题仍是白。所以分 text / fill / line 三张表。
   没登记的颜色原样返回（蓝、红、紫这类在两套主题下都读得清，不用翻）。 */
var G = (typeof globalThis !== 'undefined' ? globalThis : this);
var LG = G.LG || (G.LG = {});

(function (LG) {
  /* 文字：深色主题是浅色字 → 亮色主题换成深绿字 */
  var TEXT = {
    '#eef3f9': '#1B3D24',   // 主文字 / 白字
    '#cfd8e3': '#2E5B34',   // 次亮文字
    '#8794a7': '#5F7A63',   // 次要说明
    '#6b7688': '#7A9680',   // 更弱的提示
    '#5d6879': '#9BB6A0',   // 占位符
    '#2c3646': '#7A9680',   // hangman 里当弱文字用
    '#1d242e': '#1B3D24',
    '#222c38': '#2E5B34',
    '#141a22': '#1B3D24',
    '#0b0e14': '#1B3D24',
    '#ffc857': '#A16207',   // 卡片上的单词/金币字
    '#ff8a8a': '#C62828',   // 报错
    '#8fdca8': '#2E7D32',   // 下拉当前项
    '#6fc08d': '#2E7D32',   // 「导入词库」行
    '#81C784': '#2E7D32',   // memo 里的 Unit 标签
    '#5bb8ff': '#1565C0'    // 圈地蓝队文字
  };

  /* 填充：深色主题的深底/暗卡片 → 亮色主题的白底/浅绿 */
  var FILL = {
    '#0b0e14': '#F1F8E9',   // 主背景
    '#141a22': '#E8F5E9',   // 面板/输入框
    '#1d242e': '#FFFFFF',   // 卡片
    '#222c38': '#E8F5E9',   // 按钮
    '#2c3646': '#C8E6C9',   // 边框色被当填充时
    '#eef3f9': '#FFFFFF',   // 白卡片（hangman / board 的正常格）
    '#1a2230': '#FFF6D8',   // 「下一个」高亮格
    '#243027': '#DCEDC8',   // 下拉选中行 / 绿色按钮底
    '#3a1f28': '#FFCDD2',   // snake 闪烁格
    '#2a1a22': '#FFEBEE',   // board 玩家 0 格
    '#162638': '#E3F2FD',   // board 玩家 1 格
    '#39445a': '#A5D6A7',   // 滚动滑轨
    '#ffc857': '#F5B942',   // 金币/星星
    '#FFE082': '#F6C445',   // 金币
    '#FF1744': '#D32F2F',   // BOSS 受击
    '#ff8a8a': '#FFCDD2',
    '#8fdca8': '#A5D6A7',
    '#6fc08d': '#A5D6A7',
    '#81C784': '#A5D6A7',
    'rgba(0,0,0,0)': 'rgba(0,0,0,0)',
    'rgba(6,9,14,.72)': 'rgba(27,61,36,.30)',    // 重遮罩（导入面板）
    'rgba(6,9,14,.66)': 'rgba(27,61,36,.26)',    // 轻遮罩（词库下拉）
    'rgba(11,14,20,.94)': 'rgba(255,255,255,.97)' // 底部提示条
  };

  /* 描边 */
  var LINE = {
    '#2c3646': '#C8E6C9',
    '#eef3f9': '#C8E6C9',
    '#ffc857': '#D9A21B',
    '#1d242e': '#C8E6C9'
  };

  var name = 'dark';

  function norm(c) {
    return typeof c === 'string' ? c.replace(/\s+/g, '').toLowerCase() : c;
  }

  /* 查表：先按原样查（rgba 里没有大写），再按小写查（#FFE082 → #ffe082） */
  function pick(map, color) {
    if (map[color] !== undefined) return map[color];
    var k = norm(color);
    for (var key in map) {
      if (key.toLowerCase() === k) return map[key];
    }
    return null;
  }

  var theme = {
    isDark: function () { return name !== 'light'; },
    name: function () { return name; },

    /* 颜色翻译：kind = 'text' | 'fill' | 'line' */
    c: function (color, kind) {
      if (name === 'dark' && kind === 'text' && (color === '#1d242e' || color === '#222c38')) return '#eef3f9';
      if (!color || name === 'dark') return color;
      var map = kind === 'text' ? TEXT : kind === 'line' ? LINE : FILL;
      var hit = pick(map, color);
      return hit === null ? color : hit;
    },

    set: function (n) {
      name = (n === 'light') ? 'light' : 'dark';
      try { LG.store.save('theme', name); } catch (e) {}
      return name;
    },

    toggle: function () { return theme.set(theme.isDark() ? 'light' : 'dark'); },

    /* 启动：学生上次选过就用上次的，没选过跟随手机深浅色 */
    restore: function () {
      var saved = '';
      try { saved = LG.store.load('theme', ''); } catch (e) {}
      if (saved === 'light' || saved === 'dark') { name = saved; return name; }
      var sys = '';
      try {
        var info = (typeof wx !== 'undefined' && wx.getSystemInfoSync) ? wx.getSystemInfoSync() : null;
        sys = (info && info.theme) || '';
      } catch (e) {}
      name = (sys === 'light') ? 'light' : 'dark';
      return name;
    },

    /* 给验证器用：列出所有需要映射的色值 */
    tables: function () { return { text: TEXT, fill: FILL, line: LINE }; }
  };

  LG.theme = theme;
})(LG);
