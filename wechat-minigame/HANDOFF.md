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
    dict.js            147 词（湘鲁版 2024 四上，由 g4-u1to9.json 自动生成，勿手改）
    ui.js               Canvas UI 库：text / roundRect / button / hit / zone / fit / wrap / clipRect
    assets.js           图片层：Kenney 小兔/金币/草地砖（CC0）；没加载出来就退回手绘形状
  assets/              13 张 PNG（players / environment / icons）+ LICENSE-Kenney.txt
    store.js            存档：SRS / 错题本 / 成绩码 / 宠物成长（wx Storage，键前缀 lg_）
    theme.js            双主题：白天绿白 / 黑夜深色，按 text/fill/line 三种语境翻译色值
    dicts.js            词库注册表：全册 + Unit 1..9 切片 + 私有词库
    dictfile.js         私有词库文件层：聊天选 JSON / 校验 / 落盘 / 删除
    dropdown.js         右上角词库下拉（手画：遮罩 + 滑出列表 + 拖动滚动）
    dictimport.js       导入面板（菜单页 + 多行粘贴页，键盘走 wx.showKeyboard）
    games/memo.js       ✅ 玩法1 背诵
    games/quiz.js       ✅ 玩法2 选择
    games/match.js      ✅ 玩法3 连线
    games/spell.js      ✅ 玩法4 拼写
    games/build.js      ✅ 玩法5 拼装
    games/hangman.js    ✅ 玩法6 猜谜
    games/snake.js      ✅ 玩法7 单词蛇
    games/duel.js       ✅ 玩法8 对战
    games/board.js      ✅ 玩法9 大富翁
    games/runner.js     ✅ 玩法10 酷跑（原 Phaser 3 → 自绘重力）
    games/adventure.js  ✅ 玩法11 冒险（原 Phaser 3 → 自绘重力 + 三关状态机）
  demo.html            浏览器演示页（源码已内联，双击即可看效果）
  mock-wx.js           浏览器 mock：wx API + require + 内存文件系统 + 选文件 + 键盘
  README.md            验证记录
  tools/
    harness.js         验证沙箱（canvas/wx/Storage/文件系统 mock + 真实的 clip + 可控时钟），五个验证器共用
    verify.js          玩法验证（11 个玩法逐个切、绘制、点击）
    verify_mechanics.js 玩法机制验证（69 项断言：实时玩法自动跑、固定速率、手动挪位、触摸区不重叠）
    verify_store.js    存档验证（18 项断言）
    verify_dicts.js    下拉 + 导入验证（80 项断言）
    verify_theme.js    双主题 + 安全区验证（43 项断言）
    build_demo.py      重新内联源码进 demo.html（改完 js 必跑）
  reference/
    web-games/*.js     11 个玩法的网页原版源码（照搬逻辑用）
    shell.js           原版调度器
    INTERFACE.md       原版接口契约
```

**已完成并验证通过（2026-12-02）**：11 个玩法全部 Canvas 化；存档（SRS/错题本/成绩码/宠物）；深色主题；词库下拉（全册 + Unit 1..9）；词库导入（聊天 JSON + 粘贴文本）；双主题 + 安全区；实时玩法帧循环（单词蛇自动前进固定速率、单词冒险手动挪位）。
Node mock 真跑：11 玩法零报错（4197 次绘制调用 / 209 次点击）、存档 18/18、下拉导入 80/80、双主题与安全区 43/43、玩法机制 69/69。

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
ui.hit(px, py)                   // 返回命中的按钮 id，从后往前找（内部会把屏幕坐标换算回设计坐标）
ui.zone(id, x, y, w, h)          // 只登记命中区、不画东西（遮罩、面板用）
ui.rect(x, y, w, h, fill)        // 纯色块（遮罩用）
ui.fit(str, maxW, size)          // 单行截断加省略号
ui.wrap(str, maxW, size)         // 折行，返回行数组（中文按字断、英文按词断）
ui.clipRect(x, y, w, h) / ui.save() / ui.restore()   // 列表滚动裁切
ui.color('#eef3f9', 'text')      // 按当前主题翻译色值；kind = text | fill | line
ui.scale() / ui.offset() / ui.screen()               // 缩放比、内容左上角偏移、真实屏幕尺寸
ui.ctx()                         // 原始 ctx，需要画特殊图形时直接用
```
**需要新图元**（网格、进度条、连线、圆、精灵）就扩展 `ui.js`，别在每个玩法里各写一套。

**所有颜色都走 `ui.color()` 或 ui 的绘制方法，别直接 `ctx.fillStyle = '#xxx'`**，否则亮色主题下那一块不会变色（目前只有 adventure 的金币/BOSS 例外，那几种颜色两套主题通用）。

### 3.4 mount(ctx) 的 ctx 契约
```
ctx.dict               // 词数组 [{n:单词, t:中文, p:音标, u:单元}, ...]
ctx.ui                 // LG.ui
ctx.onResult(word, ok, score)  // 记分/存档钩子（已接入 js/store.js，见第6节）
ctx.stage(msg) / ctx.finish(msg)  // 屏幕提示（toast）
ctx.redraw()           // 请求重绘（一次性；实时循环见 3.7）
```
触摸：`onTouch(id)` 收到的是 `ui.hit()` 返回的按钮 id，自己按前缀判断点了哪个。
要「按住」的玩法额外返回 `onDown(id)` / `onUp()`，game.js 会转发（冒险的 ← → 就靠它）。
要「滑屏」的玩法返回 `onSwipeStart(x,y)` / `onSwipeMove(x,y)`（**设计坐标**）。声明了滑屏的玩法，按下**不会**立刻当点击，抬手时没滑才算点；`onSwipeMove` 返回 `true` 表示「这一下是滑动」，本轮触摸就不再当点击。单词蛇靠这个。

**注意 `ctx.dict` 现在是「当前词库」的切片**（见第 7 节），换词库会重新 `mount` 一次，玩法不要缓存 `ctx.dict` 到模块级变量。

### 3.7 实时玩法必须声明 update（2026-12-02 第三轮，踩过坑）

**网页版靠 Phaser 自动渲染，手绘 Canvas 没有这一层。** 移植时最容易漏的就是「改了坐标但没人重绘」——
在真机上表现为「点了才走一步」，看着像玩法写成了手动操作，其实是画面根本没刷。

规则：`mount()` 返回值里加 `update()`，返回 `false` 表示这局不用再刷了。

```js
return {
  draw: draw,
  update: function () { if (over) return false; tick(); return !over; },
  onTouch: onTouch,
  destroy: function () { over = true; }
};
```

- `game.js` 的 `startFrames()` 只对**声明了 update** 的玩法起 60fps 定时器；没声明的（8 个回合制玩法）还是「点了才画」，不空转费电。
- 切玩法时 `stopFrames()` 先停表再 `destroy()`，不会留下野定时器。
- **`draw()` 必须是纯函数**：只负责画，不要在里面改状态（粒子推进这类要放进 `update`）。否则一帧帧刷下去，状态会被画面调用次数带偏。
- 固定速率别用 `setInterval(fn, tick)`：掉帧时会漂。用累加器攒时间（`单词蛇` 的写法），并且**倒计时期间不要攒**，否则一出发就连冲好几格。
- 现在三个实时玩法：`单词蛇`（自动前进、固定速率、**滑屏转向**为主操作，方向键只是备用）、`酷跑`（自动跑、到坑边出题）、`单词冒险`（按住 ← → 挪位）。

**教训（第三轮返工）**：修「画面不刷新」时顺手把蛇的操作从滑屏换成了方向键——这是过度改动。网页原版 `reference/web-games/snake.js:478-492` 就是滑动屏幕转向。改法：按下记起点，位移 ≥24px 立即判方向并改道，**然后把起点挪到当前位置**（一根手指不抬也能连改两次）；哪一轴位移大算哪一轴；滑动判定在按钮命中之前。（原版是 18px、一次触摸只判一次，这里按用户要求改成 24px、可连续。）

`LG.instance()` 返回当前玩法实例，`LG.goto(i)` 直接切到第 i 个玩法；实时玩法的实例还有只读 `probe()`，真机 Console 里能看状态。

### 3.5 配色（双主题，2026-12-02 第二轮）

代码里颜色**一律按深色写**，绘制时由 `js/theme.js` 按当前主题翻译，玩法代码不感知主题。

**坑（踩过两次）**：同一个色值在不同语境下意思不同，必须分开映射。
`#eef3f9` 在 `ui.text()` 里是「深底上的白字」，亮色主题要变深绿 `#1B3D24`；
在 `ui.roundRect()` 里是「白卡片底」，亮色主题仍是白 `#FFFFFF`。
所以 `LG.theme.c(color, kind)` 有 `text / fill / line` 三张表，别合成一张。

深色色值取自 `reference/web-games/*.js` 高频配色：
- 背景 `#0b0e14` / 面板 `#141a22` / 卡片 `#1d242e` / 按钮 `#222c38`
- 边框 `#2c3646` / `#3a4a5e`
- 文字 `#eef3f9`（主）/ `#8794a7`（次）/ `#5d6879`（占位）
- 强调：`#3ddc97`（对）/ `#ffc857`（词/金币）/ `#ff5c6c`（错）/ `#5bb8ff`（选项）/ `#ff8fa0`（怪）

亮色（绿白，网页版原来那套）：背景 `#F1F8E9` / 面板 `#E8F5E9` / 卡片 `#FFFFFF` / 边框 `#C8E6C9` / 主文字 `#1B3D24` / 主题绿 `#2E7D32`。完整对应表见 `js/theme.js`。

### 3.6 不要引入外部依赖
不联网、不装 npm 包、不引 Phaser。玩法里所有绘制用 Canvas API 自己画；图片只带 `assets/` 里的本地 PNG（见第 12 节），不要引用外链图片。

---

## 4. 11 个玩法清单（全部完成，仅作记录）

原版源码在 `reference/web-games/`，逻辑照搬，只换绘制层。

| 顺序 | 玩法 | 原版文件 | 原版行数 | 移植要点 |
|---|---|---|---|---|
| 1 | 背诵 | memo.js | — | 翻牌记忆 |
| 2 | 选择 | quiz.js | — | 四选一，适配范本 |
| 3 | 连线/配对 | match.js | 101 | 纯点击配对，最简单 |
| 4 | 拼写 | spell.js | 123 | 字母拼单词 |
| 5 | 拼装 | build.js | 153 | 词组拼接（固定词表按当前词库过滤，147 词里命中 8 条） |
| 6 | 单词猜谜 | hangman.js | 434 | 猜字母，原版 DOM 依赖密度高 |
| 7 | 单词蛇 | snake.js | 575 | 贪吃蛇 + 单词，**自动前进、固定速率**（简单 260 / 正常 200 / 挑战 155 ms 一格），滑屏转向（原版一致），方向键备用；速率靠累加器不靠 setInterval |
| 8 | 单词对战 | duel.js | 339 | 双人对战逻辑 |
| 9 | 单词大富翁 | board.js | 412 | 棋盘 + 骰子 |
| 10 | 单词酷跑 | runner.js | 483 | **原用 Phaser 3** → 自绘重力（`GRAV=1800`）+ 相机偏移，自动跑；Kenney 小兔 + 草地砖 |
| 11 | 单词冒险 | adventure.js | 1283 | **原用 Phaser 3，全场最大** → 自绘重力 + 金币关/错题怪关/BOSS 三关状态机；**手动挪位在这里**（按住 ← 后退 / 按住 → 加速，点「跳」跳过障碍吃金币） |

> 原版 README 曾写"只有 runner 用 Phaser"，实测 **adventure 也用了 Phaser.Class / Phaser.Scene**。两个都已去掉 Phaser；素材 2026-12-02 起分批加回（第 12 节），音频还没有。
>
> 第 7 / 10 / 11 三个是实时玩法，必须声明 `update`（见 3.7）。改完跑 `node tools/verify_mechanics.js`。

### 再移植新玩法的流程（照搬）
1. 读 `reference/web-games/<玩法>.js`，找出：出题/判定逻辑、计分、状态机、localStorage 存档 key。
2. 逻辑原样搬进 `js/games/<玩法>.js` 的 `mount(ctx)`。
3. 所有 `innerHTML / getElementById / querySelector / createElement` 换成 `ui.text / ui.button / ui.roundRect`。
4. 所有 `localStorage` 换成 `wx.setStorageSync / getStorageSync`（见第 6 节）。
5. 按钮用 `ui.button` 画并登记 id，触摸在 `onTouch(id)` 里处理。
6. 在 `game.js` 里 `require` 新玩法文件（注意顺序决定玩法切换顺序）。
7. 跑 `node tools/verify.js <玩法数>` + `python tools/build_demo.py`，实时玩法再加 `node tools/verify_mechanics.js`。

---

## 5. 验证方法（每次改完都要跑，别攒着）

### Node 验证（必做，五条命令）
```
node tools/verify.js 11        # 11 个玩法：逐个切、绘制调用>0、点击不报错
node tools/verify_mechanics.js # 玩法机制：实时玩法不碰屏幕也会自己动、速率固定、手动挪位、触摸区不重叠
node tools/verify_store.js     # 存档：SRS 三档、落盘、队列、错题本、成绩码防篡改、宠物
node tools/verify_dicts.js     # 下拉 + 导入：切片、展开/收起/拖动/选词库、不清 SRS、JSON 校验、落盘、删除
node tools/verify_theme.js     # 双主题 + 安全区：切换/记忆、映射分语境、无漏色、对比度、iPhone 13 刘海胶囊
```
五个脚本都兼容两种目录结构：项目内 `tools/`，或 `<上层>/tools/` + `<上层>/wechat-minigame/`。
沙箱逻辑（canvas / wx / Storage / 文件系统 / **真实的 clip 裁切** / **可控时钟**）统一在 `tools/harness.js`，**新增 wx API 时只改这一处**。
`harness.boot({ sys, menuButton })` 可以模拟任意机型的安全区参数，验证器里用的是 iPhone 13 实测值。
改过 `js/*.js` 后先 `python tools/build_demo.py` 重建 `demo.html` 的内联源码快照（脚本会自动扫描 `js/` 下的所有模块）。

> **教训一**：早先验证器的 `ctx.clip()` 是空实现，所以「列表被裁掉」这类问题测不出来。现在 harness 会真的按裁剪区过滤，并把每帧画出的文字记进 `stats.texts`，可以直接断言「这一帧确实画出了哪些字」。
>
> **教训二**：用真定时器测实时玩法永远测不准（断言时可能一帧没跑，也可能跑了几十帧说不清）。现在 `setTimeout / setInterval / Date.now` 全接到 `harness` 的假时钟上，用 `pump(ms)` 推时间、`frames(n)` 推帧，是确定的。顺带还抓出一个真 bug：同一毫秒连导两次词库，文件名会撞（见 7.2）。

### 浏览器 mock 验证
- 双击 `demo.html` 看渲染；或起本地静态服务器后用浏览器真跑。
- 检查：词库加载数、画布着色点 > 0、按钮触摸命中后状态变化、`console` 零报错。
- 浏览器里的三个替身：选文件走系统文件框、键盘走 `window.prompt`、确认框走 `window.confirm`；真机分别是 `wx.chooseMessageFile` / `wx.showKeyboard` / `wx.showModal`。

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

## 7. 词库下拉 + 词库导入（2026-12-02 新增）

### 7.1 下拉（js/dropdown.js）
微信小游戏没有原生 select，全手画。
- 表头上是一个常驻按钮，显示当前词库名（`全册 147 词` / `Unit 3 · 14 词`），太长用 `ui.fit` 截断加省略号。
- 点按钮 → 全屏半透明遮罩 `rgba(6,9,14,.66)` + 从右上角滑出的面板（右留 14，`y=88`，每行 **44px**）。
- 列表内容 = 全册 + Unit 1..9 + 自己导入的词库 + 最后一行「＋ 导入词库…」。
- **点遮罩只收起，不换词库**；点某行 → 换词库 + 重开当前玩法 + 收起。
- 行数超过一屏可上下拖动滚动（拖动超过 8px 不算点击，靠 `ui.save/clipRect/restore` 裁切）。

**★ 换词库绝对不能清 SRS。** SRS 存在 `lg_srs`，**按词名做 key**，跟词库无关：
同一个词出现在「全册」和「Unit 1」里共用同一条进度。`LG.dicts.setId()` 只改指针 + 记住选择（`lg_dictId`）。
`verify_dicts.js` 里有一条专门守这个：换词库前后 `lg_srs` 的 JSON 必须一字不差。

### 7.2 导入（js/dictfile.js + js/dictimport.js）
两条路，都在导入面板里：
1. **从微信聊天选 JSON** —— `wx.chooseMessageFile({count:1, type:'file', extension:['json']})`（基础库 2.5.0+）→ `fs.readFile({encoding:'utf8'})` → `JSON.parse` → 校验 → 存 `wx.env.USER_DATA_PATH/user_dicts/ud<时间戳>.json`（首次自动 `mkdirSync`）。
2. **粘贴文本** —— 逐行 `excited 兴奋的` / `worried,担忧的`，自动转成同样的 JSON。

**JSON 校验规则**（`LG.dictfile.validate`）：
- 接受 `{words:[...]}` 或直接数组；每条认 `n/t`、`name/trans`、`word/meaning` 三种写法。
- 失败一律给「第几条 + 缺哪个字段」，例如 `格式不对：第 2 条缺 trans（中文意思）`，不抛异常。
- 单次上限 2000 词；空数组、坏 JSON 都有明确文案。

**粘贴文本解析规则**（`LG.dictfile.parseText`）：找**第一个中文字**的位置切分，前面当英文、后面当意思，所以 `Take it easy. 放轻松。` 这种多词短语不会被劈开；整行没有英文的行会被跳过并在提示里报行号。

**多行输入框是手画的**（小游戏没有 DOM）：点文本框 → `wx.showKeyboard({multiple:true, defaultValue, maxLength:4000})` → `wx.onKeyboardInput` 把整段值推回来 → 自己 `ui.wrap` 折行画到 Canvas 上（只显示最后 N 行，像终端一样跟着光标走）。

私有词库**列表索引存 `lg_userdicts`（Storage），正文存文件**；启动时以文件为准，文件丢了就顺手清掉失效索引。
文件名是 `ud<时间戳36进制>.json`；**同一毫秒连导两次会撞名**，所以撞上了自动加 `_1`、`_2` 后缀（假时钟测出来的真 bug，机器快的时候真的会撞）。
自己导入的词库在下拉列表里带 `×`，删除前弹 `wx.showModal` 确认——**只删词库，不删 SRS 记录**。

验证：`node tools/verify_dicts.js`（80 项：切片合计 147、面板几何、展开/收起、拖动不误点、换词库不清档、JSON 逐条报错、落盘路径、取消不算错、粘贴解析、界面全流程、删除）。

---

## 8. 安全区与双主题（2026-12-02 第二轮）

### 8.1 表头布局（现在的样子）
```
学习游戏盒            [换玩法 ›] [☀/☾]     ← 第一行：标题 + 玩法 + 主题
[词库 · 全册 147 词                    ▾]  ← 第二行：整行宽的词库下拉
拼装 · 已学 0/147 · 待复习 0 · 宠物 Lv1    ← 状态行（玩法名 + 本词库进度）
```
改版原因：用户反馈「分不清哪个是切玩法、哪个是换词库」。现在词库那个占满一整行、前面带「词库 · 」前缀，一眼是下拉；玩法按钮改成动词「换玩法 ›」，不再显示当前玩法名（玩法名挪到状态行）。

### 8.2 安全区（刘海 / 胶囊 / 底部横条）
手机上有三样东西会挡住界面，都要让开：
1. **刘海 / 状态栏**：`info.statusBarHeight`（iPhone 13 = 47）
2. **右上角微信胶囊**（「…」和「◎」）：`wx.getMenuButtonBoundingClientRect().bottom`（iPhone 13 = 83）。**胶囊是微信画在最上层的，点不到也盖不住，只能让开**——旧版把「换玩法」按钮放在 `264..372 × 52..88`，正好被胶囊压住，这就是真机上点了没反应的原因。
3. **底部横条**：`info.safeArea.bottom` 到 `screenHeight` 的距离（iPhone 13 = 34）

`game.js` 的 `safeBox()` 取「状态栏高」和「胶囊下沿」里更大的那个当上边距，然后 `ui.init()` 把 **390×844 的设计稿整体等比缩放**塞进剩余可用区并居中：
- 设计坐标永远不变（玩法代码一行都不用改），只是屏幕上的映射变了
- iPhone 13 上缩放约 **85.4%**，内容 332×721 居中，两侧留边用主题背景色刷满，看不出接缝
- `ui.hit()` 内部先把屏幕坐标换算回设计坐标，所以触摸依然准确
- 代价：界面整体小一圈。如果以后嫌小，改成「不缩放、只下移」也行，但底部会切掉约 35px

### 8.3 双主题
- 入口：表头右上角 44×34 的按钮，深色时显示太阳（点了变白天）、亮色时显示月亮（点了变黑夜）。
- 默认：学生上次选过就用上次的（`lg_theme`）；没选过就**跟随手机深浅色**（`wx.getSystemInfoSync().theme`）。
- 实现：`js/theme.js` 三张映射表（text / fill / line），`ui.js` 里每个绘图方法都把颜色过一遍。
- 测过：27 个用色全部有映射（漏一个就报错），两套主题的背景/主文字对比度分别 17.3:1 和 11.1:1。

---

## 9. 已知边界与风险（别踩）

- **测试号**：`wx39ea6759c0a3f05f` 只能开发调试和真机预览，**不能上传/提审/发布**。上线要注册正式小游戏账号（注册时类目选「小游戏」，选定不可改）、做微信认证（个人 30 元/1–2 天，不做就搜不到）、拿正式 AppID 和上传密钥。
- **AppSecret 保密**：用户截图里出现过 AppSecret，那是密钥，绝不写进任何项目文件、不发任何人。
- **词库版权**：`dict.js` 是湘鲁版 2024 四上课本词表，MIT 代码许可不覆盖词库授权。上架商业化（含广告变现）前要解决授权。另外原仓库的 `primary/junior/senior` 三大词库是人教社，若要打包一并注意。
- **包体积**：去掉 Phaser 后体积更小，主包上限 4 MB，不是问题。
- **游戏名**：对外只用「学习游戏盒」，不含英文/软件字样，否则触发软著要求。
- **`wx.showKeyboard` / `wx.chooseMessageFile` 的真机行为只验证到文档层**：Node 与浏览器都是 mock。真机要确认两点——① 键盘弹起时游戏画面会不会被顶上去（小游戏里键盘是覆盖层，通常不顶）；② `chooseMessageFile` 选到的文件 `path` 能不能直接 `readFile`（文档说可以，实测要扫一次码）。
- **安全区数值来自 iPhone 13 实测，别的机型要重新扫一次**：`safeBox()` 用的是 `statusBarHeight` + `getMenuButtonBoundingClientRect()` + `safeArea`，理论上自适应；但安卓各家的胶囊位置差异大，第一版上线前建议在 1 台安卓机上扫一眼，重点看「换玩法」按钮有没有被胶囊压住。
- **整体缩放 85% 在 iPhone 13 上会让字小一点**：小屏机（如 SE，375×667）缩放比例会更小。如果学生反馈看不清，把 `safeBox()` 的 `top + 6` 调小，或改成「不缩放只下移」。
- **Storage 上限**：单 key 1 MB、单小游戏 10 MB。私有词库正文存文件、只把索引放 Storage，就是为了不把 Storage 撑爆。单本词库上限 2000 词（约 80 KB 文件）。
- **`user_dicts/` 只在当前微信账号下有效**：`wx.env.USER_DATA_PATH` 是沙箱目录，学生换手机/清缓存就没了，不作为长期备份。要长期留存的词库让学生把源 JSON 存在微信收藏里。
- **60fps 帧循环只给三个实时玩法跑**：回合制玩法声明不了 `update` 就没有定时器。但如果以后有人给回合制玩法也加了 `update`，8 个玩法同时空转在老安卓上会烫。加之前想清楚是不是真的需要每帧刷。
- **`draw()` 里不能改状态**：帧循环一开，`draw()` 每秒被调 60 次，任何「顺手在画的时候改一下数据」都会被放大 60 倍。粒子推进、倒计时递减这类必须放 `update`（单词蛇已经从 `draw` 里搬出来了）。
- **`LG.instance()` / `LG.goto(i)` / `probe()` 是留下来给自测和真机排查的**：`probe()` 只读，不改状态，线上留着没风险；`goto` 只切玩法，等同点「换玩法」。

---

## 10. 本地接手操作清单（给用户）

1. 解压 `wechat-minigame.zip` 到本地目录，如 `D:\wechat-minigame`。
2. 用 WorkBuddy 打开这个文件夹，发一句：**"读 HANDOFF.md，先跑五个验证器确认现状，再按我说的改。"**
3. 想先看效果：双击 `demo.html`（下拉、切 Unit、导入都能点）。
4. 想真机看：微信开发者工具导入 `wechat-minigame/` 目录，点预览扫码。
5. 本地完整路径（当前这台机器）：`C:\Users\panda-pan\WorkBuddy\2026-12-02-00-56-45\wechat-minigame`
   —— 别导入同级的 `wechat-minigame-green-backup`（旧绿白主题备份，已作废）。

## 11. 用户偏好（少返工）

- 简体中文，结论先行，回复简短。
- 别改无关文件；每次只动一个点。
- 分段确认，别一口气全做完才让看（这次用户说"全做完再测"，但做完一个仍建议发一次进度）。
- 工具书/教程零人称、序号统一；不过本项目是代码，按代码规范来。
- 绝不虚构事实/数据；不确定的标"待核"。

---

## 12. 素材（2026-12-02 第四轮，逐步加）

### 12.1 「灵感库 / 模板库」到底是什么（实测，别照抄那边的说法）

| 来源 | 实测情况 | 对本项目有什么用 |
|---|---|---|
| **Kenney「Pixel Platformer」包**（用户 zip `单词游戏-五个玩法.zip` 里的 `runner-assets/`，52 张 266 KB，CC0） | 网页版的酷跑和冒险用的就是它：小兔 4 帧、紫兔子、金币、草地砖 | **第一批已接入**（见 12.2）。只挑了 13 张：2048² 的四层背景解码后占 67 MB 内存，低配机不吃；各材质地砖只留草地 |
| **Game-icons.net** | 通（1.8 秒），4000+ 单色 SVG，**CC-BY 3.0 要署名** | 第二批做 20px 按钮图标。小游戏 canvas 画不了 SVG，得转 PNG 或手绘路径；署名放「关于」页 |
| **OpenGameArt** | 通（1.9 秒），筛 CC0 / CC-BY，**别用 CC-BY-NC** | 找背景、音效；每件都要逐个看授权标签 |
| **Freesound** | 那边测通（9.9 秒），音效授权逐件不同 | 答对/答错短音效，目标 <50 KB，mp3 |
| OpenGame（`nexu-io/opengame`） | 通。**但 `templates/games/` 那 278 个只是封面 + 元数据，源码不在仓库里**（在 `game-downloads.json` 登记的外部包，单包 5–24 MB）。`templates/fx/burst.js` **不存在**，那边说错了 | 真正能看的只有 `templates/game-kits/arcade-2d/`（client.js 10 KB + logic.js 7 KB，canvas 2D 骨架）。**动效要自己做** |
| awesome-fable-5.2 | 通，258 个 AI 作品的索引 | 只能看玩法创意，美术形象别搬（模仿知名 IP 的多） |
| pixelfx（`patch-gg/pixelfx`） | 通 | 像素特效参考 |

### 12.2 第一批：Kenney 小兔 / 金币 / 草地砖（已接入）

- `js/assets.js`：清单 `MANIFEST`（13 张）→ `LG.assets.load()`；小游戏走 `wx.createImage()`，浏览器走 `new Image()`。
- `LG.assets.draw(g, key, x, y, w, h, opt)`：**没加载好 / 加载失败 / 环境没 createImage → 返回 false，玩法接着画原来的手绘形状**。所以永远不会因为缺图白屏或缺口。像素风缩放关掉了平滑（`imageSmoothingEnabled=false`）。
- `LG.assets.ready(cb)`：全部加载完回调一次，`game.js` 用它重画一帧（回合制玩法才不会一直停在兜底形状上）。加载失败只记一条 `console.warn`，不算报错。
- 接入点：`runner.js`（小兔跑两帧 / 跳 / 站、草地砖按世界坐标对齐、草丛蘑菇装饰避开坑）、`adventure.js`（小兔、金币、地面砖、紫兔子当错题怪、BOSS = 紫兔子放大 2.6 倍）。
- 授权写在 `assets/LICENSE-Kenney.txt`。包体积：小游戏主体约 233 KB（上限 4 MB）。

### 12.3 后面几批（按性价比，用户已认可的顺序）

1. **按钮图标 20px**：Game-icons.net（CC-BY，要署名）或直接 canvas 手绘路径（零依赖、自动跟主题变色、不用署名）。建议先手绘 8~10 个。
2. **emoji 词义提示**：147 词要人工挑，可以先挑一个 Unit 试试（24 词）。
3. **动效**：答对卡片弹一下、答错抖一下、金币吃到冒星。`templates/fx/burst.js` 不存在，得自己写（参考 `snake.js` 里已有的粒子 `fx`）。
4. 背景 / 音效 / 更多角色：最后再说。

### 12.4 这轮顺手修的验证器盲点

- `harness.js` 里 `console` 替身之前**根本没生效**：`new Function` 里的 `console` 解析到的是真全局，所以「零报错」一直只覆盖抛异常，`console.error` 是漏的。现在 `console` 和 `Date` 一样作为参数注入，并有自检断言（`verify_mechanics.js`）。
- `wx.createImage` 有了 mock：`boot({ noImages: true })` 模拟环境没图，`boot({ failImages: ['coin'] })` 让指定图挂掉；`stats.images` 记录每帧贴了哪张图、贴在哪。

验证：`node tools/verify_mechanics.js`（69 项，其中素材 18 项、滑屏 12 项）。

### 12.5 待用户决定：冒险「不按的时候走不走」

网页原版 `reference/web-games/adventure.js:1108-1112`：`vx = 0; if (keys.left) vx = -SPEED; if (keys.right) vx = SPEED;` —— **原版不按键就站着不走**，按住才走，左右速度一样（SPEED=200）。
小游戏版现在是「不按也自己走 150px/s，按住 → 300，按住 ← -110」，跟原版不一致。
那边说「冒险做对了」是以为原版是自动前进，实际不是。用户确认后改成「不按不走、按住 ±200」只需动 `adventure.js` 的 `tick()` 三行。

---

## 13. B 站 Toy 原型「今日5词」（2026-12-03）

参考《刘晓艳行动》的**机制**（答题→开火/掉血、一轮 5 词、错词留痕复盘），不搬它的肖像、语音、台词、三角洲界面。
见 `toy/README.md`。这是一套独立网页，**不动 `js/games/` 和网页版**。

- `toy/index.html` 单页 + `toy/logic.js` 纯逻辑 + `toy/words.js`（从 `js/dict.js` 摘的 147 词）+ 3 张 Kenney 小兔图。
- `project.config.json` 的 `packOptions.ignore` 已排除 `toy/` 和 `toy-upload.zip`，微信小游戏打包不会带上它们。
- `toy-upload.zip`（23.9 KB，根目录就是 index.html）可直接传 B 站 Toy；`node toy/verify.js` 28 项断言，含 Toy 合规检查。
- 刻意没做拼写输入（Toy 把自由输入框列为安全红线）、昵称、外链、iframe、关注解锁。
- B 站 Toy 关键规则（2026-12-01 官方 FAQ）：权限要申请（周二/周四处理）；整包 ≤50 MB、index.html ≤1 MB；先链接可见再转公开；**必须绑自己的视频才有流量**；分类选「游戏」未成年人不能玩；云存档/排行榜/结果卡走 SDK。
