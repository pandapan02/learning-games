# 学习游戏盒 · Learning Games

> 一个给小学 / 初中生用的**可扩展学习游戏壳**。
> 现在跑的是英语单词，但**壳本身不假设科目** —— 词库换成古诗词、成语、历史事件、数学公式，同一套玩法照样用。
> **内容是数据，玩法是插件，壳只管调度。**
> 加一个新玩法，只要往 `games/` 丢一个 js 文件。

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

---

## 现在有 11 个玩法（全部基于英语单词）

| 玩法 | 文件 | 怎么玩 |
|---|---|---|
| 📖 背诵 | `games/memo.js` | 卡片式，先回忆再点开答案，给自己打「认识 / 模糊 / 不认识」三档 |
| ✅ 选择 | `games/quiz.js` | 看英文四选一，连击加分 |
| 🧩 拼装 | `games/build.js` | 点前缀 + 词根 + 后缀拼成单词，拼对弹出这个词的来历 |
| ⌨️ 拼写 | `games/spell.js` | 看释义 + 音标，一个字母一个字母拼出来 |
| 🔗 连线 | `games/match.js` | 左英文右中文，配对消掉 |
| 🐍 单词蛇 | `games/snake.js` | 贪吃蛇吃到正确单词的身体变长，三档难度 |
| ⚔️ 单词对战 | `games/duel.js` | 双人分屏，各答各的；或同题抢答 |
| 🎲 单词大富翁 | `games/board.js` | 拼出单词就占地，走到别人的地继续拼，拼对就抢回来 |
| 🎯 单词猜谜 | `games/hangman.js` | 花瓣猜字，猜错掉一片，花瓣数随挖空数变化 |
| 🏃 单词酷跑 | `games/runner.js` | 跑向坑边停下来出题，答对跳过坑，答错掉下去 |
| 🗺️ 单词冒险 | `games/adventure.js` | 两关：第一关金币考拼写、怪考意思；过旗后先把错的词看一眼，再把它们全变成怪打一遍 |

**间隔重复是壳统一管的**，十一个玩法共用同一份学习记录（`localStorage` 的 `lg_srs`）。

---

## 跑起来

**不需要构建，不需要 npm install。**

```bash
# 在这个目录下起一个静态服务器
python -m http.server 8899

# 然后打开
# http://127.0.0.1:8899/
```

**为什么不能直接双击 `index.html`：**
浏览器对 `file://` 协议限制了 `XMLHttpRequest`，词库（`dict/*.json`）会加载失败。

**想要单文件版**（发给学生、离线用）：把所有 `<script src>` 和 `dict/*.json` 内联进 `index.html` 即可。
**唯一例外是 `phaser.min.js`** —— 它源码里有字面量 `</script>`，内联会把页面截断，必须保持外部引用。

---

## 词库

**结构上是通用的** —— 任何「有名字、有释义、有考点」的东西都能当词库：

`json
{ name: 望庐山瀑布, trans: [日照香炉生紫烟], phonetic: " }
`

**同一个壳，换个词库就是另一门课。** 现在自带的是英语，语文数学只有小样，够看格式。

仓库自带这些：

| 文件 | 内容 | 词数 |
|---|---|---|
| `dict/primary.json` | 小学高频（人教 3—6 年级） | 703 |
| `dict/junior.json` | 初中（人教 7—9 年级） | 1,904 |
| `dict/senior.json` | 高中（人教必修） | 2,941 |
| `dict/g4-u1to9.json` | 湘鲁版 2024 四上·全册 | 147 |
| `dict/g4-u1.json` ~ `g4-u9.json` | 湘鲁版 2024 四上·按单元拆开的九个 | 24 / 13 / 15 / 15 / 20 / 19 / 13 / 11 / 19 |
| `dict/demo-zh.json` | 语文小样（演示科目切换） | — |
| `dict/demo-math.json` | 数学小样 | — |

**九个单元文件合计 149 条**，比全册多 2 条——`make` 和 `say` 在课本上跨单元复现，
单单元文件里各留一份，全册里合并成一条（释义写一起）。

**格式：**

```json
{
  "name": "小学高频 703",
  "subject": "en",
  "words": [
    { "name": "careful", "trans": ["小心的"], "phonetic": "ˈkerfl" }
  ]
}
```

**加自己的词库：** 在界面上点「词库」→「导入」，或者直接把 json 丢进 `dict/`。

### 关于版权

- **代码**：MIT，见 [LICENSE](./LICENSE)
- **词库**：`dict/g4-*.json` 来自**湘鲁版 2024 英语四年级上册**课本单词表，
  教材内容的著作权归出版方。本仓库收录这些词表**仅用于教学研究和学习**，不用于商业分发。
  如果你是老师，自己用或给学生用没问题；**要商用（包括挂广告变现）请自己先解决授权**。
  > 2026-12-01 更正：这里原来写的是「来自人教版」，实际是湘鲁版 2024。大词库
  > `primary.json` / `junior.json` / `senior.json` 仍是人教社教材的词汇表。
- **`dict/_lookup*.json` 没有收录**：那是一份 3 万词的音标+释义查询表，来源不明，
  为避免版权问题不放进仓库。**缺了它的影响**：导入新词时不会自动补音标和释义，
  其余功能（十一个玩法、间隔重复、错题本）都正常。
- **素材**：`runner-assets/` 里的角色、金币、地面来自 [Kenney](https://kenney.nl) 的
  Platformer Pack，**CC0 公有领域**，可商用、可修改、无需署名（这里仍注明来源）。
- **Phaser**：`phaser.min.js` 是 Phaser 3，**MIT 许可**，版权归 Phaser 团队。

---

## 加一个新玩法

只需要一个文件。`games/` 下任意 js，调用 `LG.register`：

```js
LG.register({
  id: 'mygame',
  name: '🎮 我的玩法',
  goal: '一句话说清赢的条件',
  desc: '一句话说清怎么玩',
  subjects: ['en'],

  mount: function (root, ctx) {
    // root：一个空的 div，随便往里塞 DOM
    // ctx：壳给的工具，见下表
    root.innerHTML = '<div>…</div>';

    return {
      destroy: function () {
        // 切走时调用，清计时器、解绑事件
      }
    };
  }
});
```

**`ctx` 里有什么：**

| 字段 | 作用 |
|---|---|
| `ctx.dict` | 当前词库的单词数组 |
| `ctx.cfg` | 当前难度配置 |
| `ctx.srs` | 间隔重复：`grade(word, 0\|1\|2)`、`queue(dict, n)`、`stats()` |
| `ctx.onResult(word, ok, grade)` | 上报一次答题（影响排期、错题本、宠物成长） |
| `ctx.finish(summary)` | 结算，弹结果面板 |
| `ctx.stage(label)` | 底部状态栏文字 |
| `ctx.openDict()` | 打开词库面板 |

**详细接口见 [INTERFACE.md](./INTERFACE.md)。**

---

## 目录

```
index.html        入口
shell.js          壳：词库加载、间隔重复、宠物、错题本、排行榜
shell.css         样式
games/            十一个玩法，每个一个文件
dict/             词库
phaser.min.js     单词冒险、单词酷跑需要（Phaser 3，MIT）
templates/        新玩法模板
`

**关于 phaser.min.js：** 1.15 MB，`games/runner.js`（483 行）和
`games/adventure.js`（1283 行）**两个**都用它。
其余九个玩法是纯 DOM / Canvas，不依赖任何库。

**（2026-12-01 更正）** 这里原来写的是「只有 runner 用到」，漏了 adventure。
adventure 是全项目最大的文件，如果按旧说明估适配量会严重低估。

---

## 已知限制

- **只有英文词库有完整数据**，语文和数学是小样
- **间隔重复存在 localStorage**，换设备就没了（要跨设备得自己做后端）
- **排行榜**的代码在 `shell.js` 里（`LG.submitRank` / `LG.rankList`），但 UI 默认隐藏 —— 没有后端，本地收集没意义
- **查词补全**依赖 `dict/_lookup*.json`，本仓库没收录，所以导入新词时不会自动补音标

---

## 许可

MIT © 2026 Panda（[Panda师修AI日记](https://space.bilibili.com/628456313)）
