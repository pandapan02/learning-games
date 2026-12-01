# 交接文档 · 学习游戏盒 → 微信小游戏适配

> 这份文档给"接手的项目"（可能是另一个会话/另一台机器的 WorkBuddy）看。
> 读这一份就够了，不需要再问用户背景。用户是刘老师，偏好简体中文、结论先行、别改无关的东西。

---

## 1. 一句话目标

把网页游戏《学习游戏盒》的 **11 个玩法**逐个转成微信小游戏：界面全部用 Canvas 手绘（微信小游戏沙箱里没有 DOM / window / localStorage），玩法逻辑照搬网页原版，不重写规则。

---

## 2. 项目现状（已做完的，别推倒重来）

```
wechat-minigame/
  game.js              入口 + 调度器（环境自适应：有 wx 走小游戏，没有走浏览器 mock）
  game.json            小游戏配置（竖屏 portrait）
  project.config.json  已填测试号 AppID：wx39ea6759c0a3f05f
  js/
    dict.js            147 词（湘鲁版 2024 四上，由 g4-u1to9.json 自动生成）
    ui.js               Canvas UI 库：text / roundRect / button / hit
    games/memo.js       ✅ 玩法1 背诵（已完成）
    games/quiz.js       ✅ 玩法2 选择（已完成，作为适配范本）
  demo.html            浏览器演示页（源码已内联，双击即可看效果）
  mock-wx.js           浏览器 mock：wx API + CommonJS require（工厂三参数都传了）
  README.md            验证记录
  reference/
    web-games/*.js     11 个玩法的网页原版源码（照搬逻辑用）
    shell.js           原版调度器
    INTERFACE.md       原版接口契约
  学习游戏盒-微信小游戏上线路线评估.html  资格/适配量/上线流程评估（在 /workspace 根目录）
```

**已完成并验证通过**：骨架 + 背诵 + 选择两个玩法。浏览器 mock 真跑：147 词全加载、首词 excited、329160 个着色点、触摸命中、零报错。

---

## 3. 技术约定（必须遵守，踩过坑的）

### 3.1 环境自适应（一套代码两处跑）
`game.js` 里 `layout()` 判断：有 `wx.getSystemInfoSync` → 用 `wx.createCanvas()` + `wx.onTouchStart()`；否则走 `G.__canvas`（浏览器 mock）。**不要写死 wx，也不要写死 document**。

### 3.2 模块挂载方式（踩过坑）
- 每个玩法文件用 `LG.register({ id, name, mount })` 注册，逻辑写在 `mount(ctx)` 里，返回 `{ draw, onTouch, destroy }`。
- 数据/库挂到全局 `LG.xxx`（如 `LG.dict`、`LG.ui`）。
- **`dict.js` 里绝对不要写 `module.exports`**——助手的 wx 兼容层加载带 `module.exports` 的模块会报 `__wxCompatNormalizeThisV1 is not a function` 导致黑屏。已修复，别改回去。其他模块本来就没写，保持这样。
- 浏览器 mock 的 `require` 工厂函数要传三个参数 `module, exports, require`（之前少传 exports 踩过坑，已修好）。

### 3.3 Canvas UI 库 API（js/ui.js）
```
LG.ui.W = 390, LG.ui.H = 844   // 逻辑像素，所有坐标按这个算
ui.init(canvas, pixelRatio)      // 初始化，内部按 dpr 缩放
ui.clear(bg)                     // 清屏 + 清空命中区
ui.text(str, x, y, size, color, align)  // align: 'center'(默认)/'left'
ui.roundRect(x, y, w, h, r, fill, stroke)
ui.button(id, label, x, y, w, h, {bg, size, color, border})  // 画按钮并登记命中区
ui.hit(px, py)                   // 返回命中的按钮 id，从后往前找
ui.ctx()                         // 原始 ctx，需要画特殊图形时直接用
```
**需要新图元**（网格、进度条、连线、圆、精灵）就扩展 `ui.js`，别在每个玩法里各写一套。

### 3.4 mount(ctx) 的 ctx 契约
```
ctx.dict               // 词数组 [{n:单词, t:中文, p:音标, u:单元}, ...]
ctx.ui                 // LG.ui
ctx.onResult(word, ok, score)  // 记分/存档钩子（已接入 js/store.js，见第6节）
ctx.stage(msg) / ctx.finish(msg)  // 屏幕提示（toast）
ctx.redraw()           // 请求重绘
```
触摸：`onTouch(id)` 收到的是 `ui.hit()` 返回的按钮 id，自己按前缀判断点了哪个。

### 3.5 配色（深色主题，2026-12-02 已改回，与网页版统一）
用户 2026-12-02 确认改回网页版深色风格。**旧版绿白约定已作废**，勿再按旧色值改回去。
色值取自 `reference/web-games/*.js` 高频配色：
- 背景 `#0b0e14`（主）/ `#141a22`（面板）/ `#1d242e` `#222c38`（卡片/按钮）
- 边框 `#2c3646` / `#3a4a5e`
- 文字 `#eef3f9`（主）/ `#8794a7`（次）/ `#5c6675`
- 强调：`#3ddc97`（对）/ `#ffc857`（词/金币）/ `#ff5c6c`（错）/ `#5bb8ff`（选项按钮）/ `#ff8fa0`（怪）

### 3.6 不要引入外部依赖
不联网、不装 npm 包、不引 Phaser。玩法里所有绘制用 Canvas API 自己画。

---

## 4. 剩余 9 个玩法清单（按工作量从轻到重）

原版源码在 `reference/web-games/`，**逻辑照搬，只换绘制层**。已完成的两个是范本。

| 顺序 | 玩法 | 原版文件 | 原版行数 | 说明 |
|---|---|---|---|---|
| 3 | 连线/配对 | match.js | 101 | 纯点击配对，最简单 |
| 4 | 拼写 | spell.js | 123 | 字母拼单词 |
| 5 | 拼装 | build.js | 153 | 词组拼接 |
| 6 | 单词猜谜 | hangman.js | 434 | 猜字母，注意原版 DOM 依赖密度 |
| 7 | 单词蛇 | snake.js | 575 | 贪吃蛇 + 单词，需要游戏循环/方向键 |
| 8 | 单词对战 | duel.js | 339 | 双人对战逻辑 |
| 9 | 单词大富翁 | board.js | 412 | 棋盘 + 骰子 |
| 10 | 单词酷跑 | runner.js | 483 | **原用 Phaser 3**，要改成 Canvas 自绘 |
| 11 | 单词冒险 | adventure.js | 1283 | **原用 Phaser 3，全场最大**，改动最重 |

> 原版 README 曾写"只有 runner 用 Phaser"，实测 **adventure 也用了 Phaser.Class / Phaser.Scene**。这两个是中等偏重改动，别低估。

### 适配方法（照搬流程）
1. 读 `reference/web-games/<玩法>.js`，找出：出题/判定逻辑、计分、状态机、localStorage 存档 key。
2. 逻辑原样搬进 `js/games/<玩法>.js` 的 `mount(ctx)`。
3. 所有 `innerHTML / getElementById / querySelector / createElement` 换成 `ui.text / ui.button / ui.roundRect`。
4. 所有 `localStorage` 换成 `wx.setStorageSync / getStorageSync`（见第 6 节）。
5. 按钮用 `ui.button` 画并登记 id，触摸在 `onTouch(id)` 里处理。
6. 在 `game.js` 里 `require` 新玩法文件（注意顺序决定玩法切换顺序）。
7. 重新生成 `demo.html`（内联源码，见 3.2 附近的做法）。

---

## 5. 验证方法（每做完一个玩法都要验，别攒着）

### 浏览器 mock 验证（必做）
- 双击 `demo.html` 看渲染；或起本地静态服务器后用浏览器+CDP/Playwright 真跑。
- 检查：词库加载数、画布着色点 > 0、按钮触摸命中后状态变化、`console` 零报错。
- 每次改完 `js/*.js` 都要重新内联进 `demo.html` 再验（demo.html 里的 `window.__SOURCES` 是源码快照，不自动更新）。

### 微信小游戏开发者助手（如有）
若本地 WorkBuddy 装了「微信小游戏开发者助手」专家/Skill，可用它的 `run_game` + `get_logs` + `capture_screenshot` 验（会自动注入 wx 兼容层，更接近真机）。
- **坑**：助手对同一 workspacePath 有缓存，改代码后要换路径或重启服务才会重新加载，否则会看到旧代码的报错。
- **坑**：助手的 `capture_screenshot` 抓的是预览外壳 canvas（300×150），不是游戏实际渲染的离屏 canvas，截图全黑是助手截图实现问题，不是游戏没画出来。

### 真机预览
用微信开发者工具打开 `wechat-minigame/` 目录 → 点「预览」→ 手机扫码。测试号只能预览，**不能上传发布**。

---

## 6. 存档（第 10 项任务，2026-12-02 已完成）

`js/store.js` 已实现并用 `wx.setStorageSync/getStorageSync` 落盘（键前缀 `lg_`）：
- `lg_srs`：SRS 排期照搬 `reference/shell.js`（`intervalDays(lv)=min(180,1.9^lv)`，grade 0/1/2 三档）
- `lg_pet`：宠物成长值（只保留数值和等级，没搬形象/图鉴）
- `lg_history`：最近 50 局成绩 + 成绩码（带哈希校验）
- `lg_lastResult`：最近一次答题

`ctx.onResult` → `LG.record()`（写 SRS/宠物），`ctx.finish` → `LG.roundEnd()`（存成绩码、结算宠物），切玩法时兜底结算。顶部状态栏显示已学/掌握/待复习/宠物 Lv。
验证：`node tools/verify_store.js`（SRS 三档、Storage 落盘、队列、错题本、成绩码防篡改、宠物成长）。

---

## 7. 已知边界与风险（别踩）

- **测试号**：`wx39ea6759c0a3f05f` 只能开发调试和真机预览，**不能上传/提审/发布**。上线要注册正式小游戏账号（注册时类目选「小游戏」，选定不可改）、做微信认证（个人 30 元/1–2 天，不做就搜不到）、拿正式 AppID 和上传密钥。
- **AppSecret 保密**：用户截图里出现过 AppSecret，那是密钥，绝不写进任何项目文件、不发任何人。
- **词库版权**：`dict.js` 是湘鲁版 2024 四上课本词表，MIT 代码许可不覆盖词库授权。上架商业化（含广告变现）前要解决授权。另外原仓库的 `primary/junior/senior` 三大词库是人教社，若要打包一并注意。
- **包体积**：去掉 Phaser 后体积更小，主包上限 4 MB，不是问题。
- **游戏名**：对外只用「学习游戏盒」，不含英文/软件字样，否则触发软著要求。

---

## 8. 本地接手操作清单（给用户）

1. 解压 `wechat-minigame.zip` 到本地目录，如 `D:\wechat-minigame`。
2. 用 WorkBuddy 打开这个文件夹，发一句：**"读 HANDOFF.md，接着把剩下的 9 个玩法重画成 Canvas 版，每做完一个验证一次。"**
3. 想先看效果：双击 `demo.html`。
4. 想真机看：微信开发者工具导入 `wechat-minigame/` 目录，点预览扫码。

## 9. 用户偏好（少返工）

- 简体中文，结论先行，回复简短。
- 别改无关文件；每次只动一个点。
- 分段确认，别一口气全做完才让看（这次用户说"全做完再测"，但做完一个仍建议发一次进度）。
- 工具书/教程零人称、序号统一；不过本项目是代码，按代码规范来。
- 绝不虚构事实/数据；不确定的标"待核"。
