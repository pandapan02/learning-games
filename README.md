# 学习游戏盒 · Learning Games

> 一个给小学 / 初中生用的**可扩展学习游戏壳**。
> 现在跑的是英语单词，但**壳本身不假设科目** —— 词库换成古诗词、成语、历史事件、数学公式，同一套玩法照样用。
> **内容是数据，玩法是插件，壳只管调度。**
> 加一个新玩法，只要往 `games/` 丢一个 js 文件。

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

**在线**：<https://pandapan02.github.io/learning-games/>
**仓库**：<https://github.com/pandapan02/learning-games>

---

## 四个入口

| 入口 | 文件 | 是什么 |
|---|---|---|
| 主目录 | `index.html` | 三层认知菜单（今日五词在最前）、间隔重复、宠物、错题本 |
| 试玩台 | `showcase.html` | 只加载部分玩法；`window.LG_STAGE_FREE = true` 不锁层，随便点 |
| 玩法试验台 | `demo/index.html` | 下拉菜单选单个玩法，最小壳 |
| 玩家投稿游戏厅 | `community/index.html` | 其他老师/同学投稿的网页小游戏；投稿走 `community/submit.html`，说明见 `community/README.md` |

---

## 现在有 27 个玩法（全部基于词库）

### 第 1 层 · 识别为主，低压

| 玩法 | 文件 | 怎么玩 |
|---|---|---|
| 📅 今日五词 | `games/daily.js` | 每天 5 个新词：看词选义 → 看义选词 |
| 📖 背诵 | `games/memo.js` | 卡片式，先回忆再点开答案，给自己打「认识 / 模糊 / 不认识」三档 |
| ✅ 选择 | `games/quiz.js` | 看英文四选一，答错先给提示 |
| 🔗 连线 | `games/match.js` | 左英文右中文，配对消掉 |
| 🧩 找配对 | `games/matchup.js` | 满屏散落词块，点一对消掉，塌缩动画 |
| 🃏 翻盖记忆 | `games/memory.js` | 翻牌配对记忆 |

### 第 2 层 · 限时、干扰、速度

| 玩法 | 文件 | 怎么玩 |
|---|---|---|
| 🔊 听音 | `games/listen.js` | 听发音，选单词 |
| 💬 听说对话 | `games/dialogue.js` | 听一句英语，选最合适的回答（6 场景 × 3 轮 = 18 回合，36 条音频） |
| 🐍 单词蛇 | `games/snake.js` | 贪吃蛇吃到正确单词身体变长，三档难度 |
| ⚔️ 单词对战 | `games/duel.js` | 双人分屏，各答各的；或同题抢答；含拼写题型 |
| 🏃 单词酷跑 | `games/runner.js` | 跑向坑边停下来出题，答对跳过坑 |
| 🧪 消除实验室 | `games/potion.js` | 三消 + 词头 + 大招 |
| 🥊 接单词 | `games/catch.js` | 接住正确的词（接了 `LG.feel` 手感层） |
| 🎲 单词大富翁 | `games/board.js` | 拼出单词就占地，走到别人的地继续拼 |
| 🃏 词了个词 | `games/stack.js` | 羊了个羊式：多层牌堆 + 槽位压力 |
| 🌱 单词守卫 | `tools/pvz_work/pvz.js` | 答题换植物，传送带模式塔防；铲子 / 每局 3 次提示 / 6 秒自动提示 |
| 🏁 圈地 | `games/quandi.js` | 答题画边，补上最后一条边就占格；9 格比大小 |
| 🏰 攻城 | `games/siege.js` | 红蓝两队轮流答题：答对派兵、连对雷击、建设点升时代/建塔；打空对方城堡血就赢 |
| 🚪 口算门 | `games/gate.js` | 左右两道门各是一个答案：选对门队伍 ×2、选错 −5；6 道门走完、人够就攻下城门 |

### 第 3 层 · 主动产出

| 玩法 | 文件 | 怎么玩 |
|---|---|---|
| ⌨️ 拼写 | `games/spell.js` | 看释义 + 音标，把单词拼出来 |
| 🧩 拼装 | `games/build.js` | 点前缀 + 词根 + 后缀拼成单词，拼对弹出来历 |
| 🧩 填字猜谜 | `games/crossword.js` | 填字 |
| 🔍 字母找词 | `games/wordfind.js` | 在字母阵里找词 |
| 🎯 单词猜谜 | `games/hangman.js` | 挖空填字母，填错掉花瓣 |
| 🗺️ 单词冒险 | `games/adventure.js` | 冒险闯关：拼写 + 打怪 |
| 🧱 短语工坊 | `games/phrase.js` | 看中文，把打乱的词块拼成句 |
| 🔤 猜词 | `games/wordle.js` | Wordle 式三色反馈，6 次机会 |

> `games/picword.js`（看图猜词）代码还在，但**没有接入首页**（图片与单词对不上，2026-12-15 撤下）。

**间隔重复是壳统一管的**，所有玩法共用同一份学习记录（`localStorage` 的 `lg_srs`）。

---

## 跑起来

**不需要构建，不需要 npm install。**

```bash
python -m http.server 8899
# 或
node serve.js 8788
```

然后打开 <http://127.0.0.1:8899/>（或 8788）。

**为什么不能直接双击 `index.html`**：词库（`dict/*.json`）和音频清单走 `fetch`，`file://` 下会被 CORS 拦掉。

---

## 目录

```
index.html        入口：三层菜单
showcase.html     试玩台（不锁层）
shell.js          壳：词库加载、间隔重复、宠物、错题本、语音、菜单分层
shell.css         壳样式
feel.js           手感层 LG.feel：震动 / 挤压 / 音效
games/            27 个玩法 + ui.js
dict/             词库 + dialogue.json + audio/
assets/           PVZ 像素素材 + 草地 svg
audio/            9 个 Kenney CC0 音效（feel.js 用）
runner-assets/    Kenney Platformer Pack（CC0）
tools/pvz_work/   单词守卫源码 + audio.js（SfxKit）
demo/             玩法试验台（下拉菜单、PVZ 像素试玩）
docs/             参考项目 / 模板灵感库 / 素材库 / PVZ 交接文档
wechat-minigame/  微信小游戏版
phaser.min.js     Phaser 3（MIT）—— runner / adventure 用
```

---

## 词库

```json
{ "name": "careful", "trans": ["小心的"], "phonetic": "ˈkerfl" }
```

| 文件 | 内容 | 词数 |
|---|---|---:|
| `dict/primary.json` | 小学高频（人教 3—6 年级） | 703 |
| `dict/junior.json` | 初中（人教 7—9 年级） | 1,904 |
| `dict/senior.json` | 高中（人教必修） | 2,941 |
| `dict/g4-u1to9.json` | 湘鲁版 2024 四上·全册 | 147 |
| `dict/g4-u1.json` ~ `g4-u9.json` | 按单元拆开（九个单元） | 24 / 13 / 15 / 15 / 20 / 19 / 13 / 11 / 19 |
| `dict/phrases.json` | 短语 | 60 |
| `dict/demo-zh.json` / `demo-math.json` | 语文 / 数学小样 | — |
| `dict/dialogue.json` | 听说对话：6 场景 × 3 轮 | 18 回合 |

**语音**：`dict/audio/` 959 条预生成 mp3（`en-US-AriaNeural` / `-8%`）+ `index.json` 清单；对话另有 `dict/audio/dlg/` 36 条。

**加自己的词库**：在界面上点「词库」→「导入」，或者直接把 json 丢进 `dict/`。

---

## 加一个新玩法

只需要一个文件。`games/` 下任意 js，调用 `LG.register`：

```js
LG.register({
  id: 'mygame',
  kind: 'word',              // 'word' 练习形态 / 'game' 有失败条件
  name: '🎮 我的玩法',
  goal: '一句话说清赢的条件',
  desc: '一句话说清怎么玩',
  subjects: ['en'],

  mount: function (root, ctx) {
    // root：一个空的 div，随便往里塞 DOM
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
| `ctx.roundSize` | 本局练几个词（0 = 不限制） |
| `ctx.srs` | 间隔重复：`grade(word, 0|1|2)`、`queue(dict, n)`、`stats()` |
| `ctx.onResult(word, ok, grade)` | 上报一次答题（影响排期、错题本、宠物成长） |
| `ctx.finish(summary)` | 结算，弹结果面板 |
| `ctx.stage(label)` | 底部状态栏文字 |
| `ctx.openDict()` | 打开词库面板 |

其他：`LG.speech.speak(text)` / `LG.speech.cancel()` / `LG.spkHTML(word, size)`（预生成 mp3）；
`LG.feel`（震动 / 挤压 / 音效，见 `feel.js`）。

**详细接口见 [INTERFACE.md](./INTERFACE.md)。**

---

## 壳的分层

```
index.html（3 层认知菜单）
  └─ shell.js（STAGE_MAP → 第 1/2/3 层；roundSize；MENU_ORDER；竖屏提示 rotateHint）
       ├─ games/*.js           → LG.register({...})
       ├─ tools/pvz_work/pvz.js → LG.register({id:'pvz'})
       └─ 壳统一：SRS、错题本、宠物、语音、结算
```

**第一层菜单顺序**：`daily → memo → quiz → match → matchup → memory`（`shell.js` 的 `MENU_ORDER`）。
改层/排序：改 `shell.js` 的 `STAGE_MAP` / `MENU_ORDER` 一行即可。

---

## 参考的开源库（灵感 / 模板库，备查）

| 来源 | 许可 | 借了什么 |
|---|---|---|
| [sausi-7/games](https://github.com/sausi-7/games)（142 款） | MIT | Wordle 的「两遍扫描 + used 数组」三色反馈 → `games/wordle.js` |
| [niannianweike/word-defense](https://github.com/niannianweike/word-defense) | 非商业 | 铲子 / 每局 3 次提示 / 竖屏提示 → 单词守卫 |
| [答题圈地王](https://www.edutool.com.cn/games/quandi/)（康康老师） | 未开源 | 答题 + 圈地（Dots & Boxes）→ `games/quandi.js` |
| 森林英语探险记（WorkBuddy 案例） | 未开源 | 四步闭环（认 → 读 → 听 → 回忆）思路 |
| [dsh-game-studio](https://github.com/ZSeven-W/dsh-game-studio) | MIT | 发布前检查表（见 `docs/模板灵感库.md`） |
| [Kenney](https://kenney.nl) | CC0 | 音效 / Platformer 素材 |
| [Phaser](https://phaser.io) | MIT | runner / adventure 的引擎 |

更细的机制拆解见 [`docs/模板灵感库.md`](./docs/模板灵感库.md)、[`docs/参考项目.md`](./docs/参考项目.md)。

---

## 许可

- **代码**：MIT，见 [LICENSE](./LICENSE)
- **词库**：`dict/g4-*.json` 来自**湘鲁版 2024 英语四年级上册**课本单词表；`primary/junior/senior` 来自人教社教材词汇表。
  教材内容著作权归出版方，本仓库收录**仅用于教学研究和学习**，不用于商业分发。
- **素材**：`audio/` 与 `runner-assets/` 来自 [Kenney](https://kenney.nl)（CC0）；`assets/` 里的 PVZ 像素图来自 OpenGameArt（CC0）。
- **Phaser**：MIT。

MIT © 2026 Panda（[Panda师修AI日记](https://space.bilibili.com/628456313)）
