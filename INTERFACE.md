# 学习游戏 · 接口规范 v0.1

> 目标：**玩法是可插拔的插件，词库是可导入的数据，壳只负责调度。**
> 任何人往 `games/` 里丢一个 js 文件，就能给这个项目加一个新游戏。


> **注意（2026-11-26）：`games/listen.js` 和 `games/catch.js` 暂时不启用。**
> listen 依赖浏览器 TTS，很多安卓机没有英文语音包，实测不可靠。
> catch 的玩法改造后美术全丢，只剩纯色卡片，观感不如其他玩法。
> 两个文件保留在 `games/` 里，接口没变，随时可以重新挂上。

---

## 一、目录结构

```
learn-game/
├── index.html          壳：菜单 + 舞台 + 词库面板
├── shell.css           壳的样式
├── shell.js            壳的逻辑（注册、调度、统计、词库）
├── games/
│   ├── _ui.js          玩法共用样式（自动注入）
│   ├── memo.js         📖 背诵（间隔重复）
│   ├── quiz.js         ✅ 选择（四选一）
│   ├── build.js        🧩 拼装（前缀+词根+后缀）
│   ├── catch.js        🏃 接单词（点击版）
│   └── listen.js       🔊 听音（示范：新玩法只要 40 行）
└── dict/
    └── g4-u6u7.json    词库（可替换、可追加）
```

---

## 二、玩法契约（最重要的一页）

**一个玩法 = 一个文件 = 一次 `LG.register()` 调用。**

```js
LG.register({
  id:      'mygame',        // 必填，唯一
  name:    '我的玩法',       // 必填，菜单显示
  icon:    '🎯',            // 可选
  desc:    '一句话说明',      // 可选，显示在底栏

  mount: function (root, ctx) {
    // root: 一个空的 <div>，你的全部 UI 画在这里
    // ctx:  壳给你的四样东西（见下）

    root.innerHTML = '<div>hello</div>';

    return {
      destroy: function () { /* 切走时清理定时器/事件 */ }
    };
  }
});
```

### `ctx` 提供什么

| 字段 | 类型 | 说明 |
|---|---|---|
| `ctx.dict` | `Array` | 词库，元素见下「词条结构」 |
| `ctx.cfg` | `Object` | 设置，目前有 `newPerDay` |
| `ctx.onResult(word, ok)` | `function` | **上报一次答题**。壳负责统计和 SRS |
| `ctx.finish(summary)` | `function` | 结束一局，传一句给人看的话 |
| `ctx.openDict()` | `function` | 打开词库面板 |

**只有这四个是你的责任边界。** **别的都归壳管。**

### 词条结构

```js
{
  name:    "careful",          // 单词
  trans:   ["小心的"],          // 释义（数组，取 [0]）
  usphone: "ˈkeəfl",           // 音标（可空）
  ukphone: "ˈkeəfl",           // 英式音标（可空）
  unit:    6,                  // 单元（可空）
  tags:    ["suf:ful"]         // 词根词缀标记（可空）
}
```

---

## 三、加一个玩法：三步

**① 新建 `games/mygame.js`，写：**

```js
LG.register({
  id: 'mygame', name: '我的玩法', icon: '🎯',
  desc: '点对的得分',
  mount: function (root, ctx) {
    var i = 0;
    root.innerHTML = '<div class="lgBox"><div id="w" class="lgWord"></div></div>' +
                     '<div id="a" class="lgActs c1"></div>';
    function next() {
      var c = ctx.dict[i++ % ctx.dict.length];
      root.querySelector('#w').textContent = c.name;
      root.querySelector('#a').innerHTML = '<div class="lgAct show">' + c.trans[0] + '</div>';
      root.querySelector('#a').firstChild.onclick = function () {
        ctx.onResult(c.name, true);
        next();
      };
    }
    next();
    return { destroy: function () {} };
  }
});
```

**② 在 `index.html` 里加一行：**

```html
<script src="./games/mygame.js"></script>
```

**③ 刷新。菜单里就多了一个页签。**

**你不需要碰 `shell.js`，不需要改词库，不需要写任何配置。**

---

## 四、词库格式（`learn-game/dict@1`）

```json
{
  "schema": "learn-game/dict@1",
  "name": "四年级上册 Unit 6-7",
  "source": "湘少版四年级上册 · 课本生词表",
  "version": 1,
  "license": "CC-BY-4.0",
  "words": [
    { "name": "careful", "trans": ["小心的"], "usphone": "ˈkeəfl", "ukphone": "ˈkeəfl",
      "unit": 6, "tags": ["suf:ful"] }
  ]
}
```

**结构照 [qwerty-learner](https://github.com/RealKai42/qwerty-learner) 的词典规范（`name` / `trans` / `usphone` / `ukphone`），加了 `unit` 和 `tags` 两个字段。**

**`tags` 的约定（给「拼装」类玩法用）：**

```
suf:ful     有这个后缀
pre:un      有这个前缀
root:care   词根是 care
```

**用户也能导入纯文本，壳会解析三种格式：**

```
excited 兴奋的
worried,担心的
street	街道	/striːt/
```

---

## 五、给玩法作者的建议

**① 只依赖 `ctx`，不要直接读 localStorage**

**壳统一管存储（键名 `lg_*`）。** **玩法自己存的话，换设备/清缓存时行为不一致。**

**② `onResult` 一定要调**

**不调的话，这个玩法学过的词不会进 SRS 统计。** **壳只用它做两件事：记录 + 排序。**

**③ 计时器必须在 `destroy` 里清掉**

**不清理的话，切到别的玩法后旧定时器还在跑，会内存泄漏 + 逻辑错乱。**

**④ 用 `_ui.js` 里的类名**

```
lgBox / lgWord / lgPh / lgMean / lgTag / lgTip
lgActs c1|c3|c4 / lgAct show|ok|bad|hard|opt
lgSlots / lgSlot p|r|s / lgPool / lgBlk
```

**这些已经适配了竖屏、白板横屏、iPhone 安全区。**

---

## 六、路线图（还没做的）

```
□ 游戏结束的结算页（现在是底栏一句话）
□ 每个玩法的独立最佳成绩
□ 词库分享（导出 JSON / 二维码）
□ 玩法市场（从 GitHub 拉 games/ 列表）
□ 云端同步（需要服务器）
```

---

## 七、许可证建议

```
代码         MIT            —— 让别人能放心拿去改
词库         CC-BY-4.0     —— 署名即可用
美术素材     看来源
```

**MIT 的关键是：别人能把你的玩法嵌进他的项目，只要保留版权声明。** **这正好符合你说的「玩法开源、大家来做」。**
