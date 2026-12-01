# 学习游戏盒 · 微信小游戏（Canvas 版）

> **接手请先读 [HANDOFF.md](HANDOFF.md)** —— 自包含交接文档，含目标/技术约定/验证方法/已知坑。

# 学习游戏盒 · 微信小游戏（浏览器演示版）

**11 个玩法已全部适配为 Canvas 版**（2026-12-02）。9 个新增玩法：连线、拼写、拼装、猜谜、单词蛇、对战、大富翁、酷跑、冒险；其中酷跑、冒险原为 Phaser 3，已改为纯 Canvas 自绘，无外部依赖。

**配色**：深色主题，与网页版统一（`#0b0e14` 背景 / `#1d242e` 面板 / `#3ddc97` `#ffc857` 强调）。2026-12-02 按用户要求从绿白改回深色。

## 目录说明

```
wechat-minigame/
  game.js              入口（环境自适应：wx / 浏览器 mock）
  game.json            小游戏配置（竖屏）
  project.config.json  开发者工具配置（appid 暂为 touristappid）
  js/
    dict.js            147 词，由 dict/g4-u1to9.json 自动生成
    ui.js               Canvas UI 库：文字/圆角框/按钮 + 命中检测
    games/memo.js       背诵卡片
    games/quiz.js       四选一选择
    games/match.js      连线/配对
    games/spell.js      拼写填空
    games/build.js      词块拼装
    games/hangman.js    单词猜谜（挖空+花瓣）
    games/snake.js      单词蛇（16×16 网格）
    games/duel.js       单词对战（各答各的/抢答）
    games/board.js      单词大富翁（10 格棋盘）
    games/runner.js     单词酷跑（去 Phaser）
    games/adventure.js  单词冒险（去 Phaser，三关）
    store.js           存档：SRS/错题本/成绩码/宠物（wx Storage）
  demo.html            浏览器演示页（内联源码 + mock wx）
  mock-wx.js           浏览器 mock：wx API + CommonJS require
tools/                 验证工具（build_demo.py / verify.js / verify_store.js）
```

## 已验证（2026-12-02，Node mock 真跑）

| 项目 | 结果 |
|---|---|
| 词库 | 147 词全加载 |
| 玩法注册 | 11 个全部 |
| 每玩法绘制 | 全部 >0（初始绘制 26~104 调用） |
| 触摸响应 | 209 次模拟触摸无异常 |
| 报错 | 0 |

复验：`node tools/verify.js 11`（玩法）与 `node tools/verify_store.js`（存档）。两个脚本都兼容两种目录结构：项目内 `tools/`，或 `<上层>/tools/` + `<上层>/wechat-minigame/`。改过 `js/*.js` 后先 `python tools/build_demo.py` 重建 demo.html 的内联源码快照。

## 存档（2026-12-02 已接入）

照搬网页版 `reference/shell.js` 的规则，数据存 wx Storage（键前缀 `lg_`）：

| 键 | 内容 |
|---|---|
| `lg_srs` | 每个词的 lv / due / seen / right / wrong，`intervalDays(lv)=min(180,1.9^lv)` |
| `lg_pet` | 宠物成长值，答对+1、单局封顶10、正确率≥80% 再+3，Lv1-9 |
| `lg_history` | 最近 50 局成绩（答对/总题/用时/成绩码） |
| `lg_lastResult` | 最近一次答题 |

- 答对写 SRS + 加宠物成长，答错 lv 归零、1 分钟后再来；错题本自动收「记错过或 lv<2」的词。
- 顶部状态栏显示「已学 / 掌握 / 待复习 / 宠物 Lv」，每局结束 toast 显示成长值。
- 成绩码格式 `名字,答对/总题,用时秒,校验位`，带简单哈希防手改。
- 宠物只保留成长值和等级，**没有画宠物形象和图鉴**（网页版有，小游戏版没搬）。

## 微信小游戏开发者助手验证（2026-12-02）

按官方教程用「微信小游戏开发者助手」（MCP v0.1.45）跑了本地预览，发现并修复一个真实兼容问题：

- **问题**：助手的 wx 兼容层在加载带 `module.exports` 的模块时报 `__wxCompatNormalizeThisV1 is not a function`，导致 `dict.js` 加载失败、预览黑屏。浏览器 mock 环境不会触发此错误。
- **定位**：4 组最小实验确认，根因是 `module.exports` 赋值触发兼容层的模块导出规范化路径；单文件、普通 require、全局挂载均正常。
- **修复**：`dict.js` 去掉末尾多余的 `module.exports = mod`（数据已挂 `LG.dict`，游戏本就从 LG 取值，不依赖 require 返回值）。修复后助手预览无报错。
- **边界**：助手的截图接口抓的是预览外壳 canvas（300×150），不是游戏实际渲染的离屏 canvas，故截图全黑是助手截图实现问题，非游戏渲染问题；渲染正确性由浏览器 mock 的像素采样验证。

## 重要边界

- **这是浏览器 mock + 助手预览验证，不是微信小游戏上线。** 逻辑和绘制已验证，真机仍需用微信开发者工具打开本目录，扫码预览。
- `project.config.json` 的 appid 是测试号 `wx39ea6759c0a3f05f`，只能预览不能上传发布；正式号注册后替换。
- 逻辑像素统一 390×844，画布按 pixelRatio 缩放。
- **存档已接入**（见上节），但只在 Node mock + 浏览器模拟环境验证过；真机的 wx Storage 持久化需用微信开发者工具扫码确认。

## 词库版权提醒

`dict.js` 的词来自**湘鲁版 2024 英语四年级上册**课本单词表，著作权归出版方。
开源代码（MIT）不覆盖词库授权；上架商业化（含挂广告变现）前需自行解决授权。
