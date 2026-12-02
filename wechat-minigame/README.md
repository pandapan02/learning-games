# 学习游戏盒 · 微信小游戏（Canvas 版）

> **接手请先读 [HANDOFF.md](HANDOFF.md)** —— 自包含交接文档，含目标/技术约定/验证方法/已知坑。

# 学习游戏盒 · 微信小游戏（浏览器演示版）

**11 个玩法已全部适配为 Canvas 版**（2026-12-02）。9 个新增玩法：连线、拼写、拼装、猜谜、单词蛇、对战、大富翁、酷跑、冒险；其中酷跑、冒险原为 Phaser 3，已改为纯 Canvas 自绘，无外部依赖。

**配色**：**白天亮色 + 黑夜深色双主题**，表头右上角一键切换，默认跟随手机深浅色（选过则记住选择）。
亮色是网页版原来那套绿白（`#F1F8E9` 底 / `#FFFFFF` 卡片 / `#1B3D24` 字 / `#2E7D32` 主题绿），深色是 `#0b0e14` 底 / `#1d242e` 卡片。

**安全区**：刘海、右上角微信胶囊、底部横条都做了让位——390×844 的设计稿整体等比缩放进可用区居中（iPhone 13 约 85.4%），触摸坐标自动换算。上一次真机上「换玩法」按钮被微信胶囊压住点不到，这一版已彻底避开。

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
    dicts.js           词库注册表：全册 + Unit 1..9 切片 + 私有词库
    dictfile.js        私有词库文件层：聊天选 JSON / 校验 / 落盘 / 删除
    dropdown.js        右上角词库下拉（遮罩 + 滑出列表 + 拖动滚动）
    dictimport.js      导入面板（菜单页 + 多行粘贴页，wx.showKeyboard）
  demo.html            浏览器演示页（内联源码 + mock wx）
  mock-wx.js           浏览器 mock：wx API + require + 内存文件系统 + 选文件 + 键盘
tools/                 验证工具（harness.js / verify.js / verify_mechanics.js / verify_store.js / verify_dicts.js / verify_theme.js / build_demo.py）
```

## 已验证（2026-12-02，Node mock 真跑）

| 项目 | 结果 |
|---|---|
| 词库 | 147 词全加载，切片 all=147 u1=24 u2=13 u3=14 u4=15 u5=19 u6=19 u7=13 u8=11 u9=19 |
| 玩法注册 | 11 个全部 |
| 每玩法绘制 | 全部 >0（初始绘制 56~129 调用） |
| 触摸响应 | 209 次模拟触摸无异常 |
| 玩法机制 | 69/69 断言通过（含素材 18 项）（实时玩法不碰屏幕也自己动、速率固定、手动挪位、触摸区不重叠） |
| 下拉 + 导入 | 80/80 断言通过 |
| 双主题 + 安全区 | 43/43 断言通过 |
| 存档 | 18/18 断言通过 |
| 报错 | 0 |

复验五条命令：
```
node tools/verify.js 11
node tools/verify_mechanics.js
node tools/verify_store.js
node tools/verify_dicts.js
node tools/verify_theme.js
```
五个脚本都兼容两种目录结构：项目内 `tools/`，或 `<上层>/tools/` + `<上层>/wechat-minigame/`。沙箱在 `tools/harness.js`（新增 wx API 只改这一处），内含真实的 clip 裁切和**可控时钟**（`pump(ms)` / `frames(n)`，实时玩法才能确定性地测）。改过 `js/*.js` 后先 `python tools/build_demo.py` 重建 demo.html 的内联源码快照。

## 玩法机制：自动跑 vs 手动操作（2026-12-02 第三轮）

网页版靠 Phaser 自动渲染，换成手绘 Canvas 之后没人负责重画——`tick` 改了坐标却没请求重绘，真机上就表现为「点一下才走一步」，看着像玩法写成了手动操作。现在 `game.js` 加了帧循环：**只有声明了 `update` 的玩法才跑 60fps**，其余回合制玩法一点开销不加。

| 玩法 | 驱动方式 |
|---|---|
| 单词蛇 | 全自动 + 固定速率（简单 260 / 正常 200 / 挑战 155 ms 一格）；**滑屏转向为主操作**（跟网页原版一致），方向键备用；出发前 0.7s 倒计时 |
| 单词酷跑 | 全自动往前跑，到坑边停下出题 |
| 单词冒险 | 自动往前走 + **手动挪位**（按住 ← 后退、按住 → 加速、点「跳」跳过障碍吃金币） |

固定速率用累加器攒时间，不用 `setInterval`（掉帧会漂）；倒计时期间不攒，否则一出发就连冲好几格。`draw()` 现在必须是纯函数——一帧帧刷下去，任何「画的时候顺手改一下状态」都会被放大 60 倍。

## B 站 Toy 原型（2026-12-03）

`toy/` 是独立的「今日5词」单页，参考《刘晓艳行动》的机制但不用它的形象台词；
`toy-upload.zip` 可直接上传 B 站 Toy，`node toy/verify.js` 28 项断言。详见 HANDOFF.md 第 13 节。

## 素材（2026-12-02 起分批加回）

- 第一批：Kenney「Pixel Platformer」（CC0）13 张——小兔主角 4 帧、紫兔子当错题怪、金币、草地砖、草丛蘑菇。酷跑和冒险两个玩法先用。
- `js/assets.js` 负责加载（小游戏 `wx.createImage` / 浏览器 `new Image`），**没加载出来就退回原来的手绘形状**，不会白屏。
- 验证里有专项：全挂、单张挂、没 createImage 三种情况都要照常画、零报错。
- 后续批次：按钮图标 → emoji 词义 → 动效 → 背景/音效。详见 HANDOFF.md 第 12 节（含对「灵感库/模板库」的实测结论）。

## 词库下拉 + 导入（2026-12-02 已接入）

- **下拉**：微信没有原生 select，全手画。表头常驻按钮显示当前词库名（`全册 147 词` / `Unit 3 · 14 词`），过长截断加省略号；点开后全屏遮罩 + 右上角滑出列表，每行 44px，可拖动滚动；点某行换词库并重开当前玩法，点遮罩只收起。
- **换词库不清 SRS**：SRS 按**词名**存（`lg_srs`），换 Unit 只改指针（`lg_dictId`）。验证器里有专项断言守这条。
- **导入①** 从微信聊天选 JSON（`wx.chooseMessageFile`，基础库 2.5.0+）→ 校验 → 存 `USER_DATA_PATH/user_dicts/`。
- **导入②** 粘贴逐行文本（`excited 兴奋的` / `worried,担忧的`），按第一个中文字切分，多词短语不劈开。
- 校验失败给「第几条 + 缺哪个字段」，不抛异常；取消选文件不算错误。
- 自己导入的词库在下拉里带 `×`，删除前 `wx.showModal` 确认，只删词库不删记录。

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
- **存档、下拉、导入都在 Node mock + 浏览器模拟环境验证过**；真机的 wx Storage 持久化、`wx.showKeyboard` 键盘、`wx.chooseMessageFile` 选文件需用微信开发者工具扫码确认。
- 私有词库正文存文件、索引存 Storage，避免撑爆 1 MB/key 限制；`USER_DATA_PATH` 是沙箱目录，换手机或清缓存就没了，不作为长期备份。

## 词库版权提醒

`dict.js` 的词来自**湘鲁版 2024 英语四年级上册**课本单词表，著作权归出版方。
开源代码（MIT）不覆盖词库授权；上架商业化（含挂广告变现）前需自行解决授权。
