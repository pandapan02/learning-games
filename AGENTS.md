# 在这个仓库里干活之前

## 先做这一件事

**读 `GDD.md`。** 它写清了 12 个玩法各自在做什么、壳的契约、以及三条改代码的红线。

## 冲突怎么办

**如果现有代码和 `GDD.md` 冲突，先指出差异，不要静默改规则。**

具体说：不要为了让测试通过就去改 `kind`、改玩法目标、改输赢条件、或者删掉「看起来多余」的代码——
那些可能是有意的设计。先说明「我看到代码是 A，GDD 写的是 B」，等人确认。

## 三条最常踩的坑

1. **一个文件里可能有两个 `LG.register`**（Phaser 降级版 + 正式版）。
   改玩法字段时**两个都要改**，否则 Phaser 没加载时行为不一致。

2. **往紧凑写法里插字段会把同一行后面的字段吞掉。**
   `id: 'x', name: 'y',` 在同一行时，插入带 `//` 注释的字段会让 `name` 消失。
   插入前先看这一行后面还有没有东西，有就拆行。

3. **找玩法自己的元素只能用 `root.querySelector`，不能用 `document.getElementById`。**
   换玩法时壳会清空 `root`，用 document 会抓到残留或 `null`。
   （例外：给 `document.head` 注入样式时，用唯一 id 判断有没有注入过是合理的。）

## 两条硬约束

- **答错必须调 `ctx.onResult(word, false)`**，否则词进不了错题本。
- **`mount` 必须返回 `{ destroy }`**。

## 两条分支

```
main              网页版，学生每天在用
wechat-minigame   微信小游戏版，等真机验证
```

`main` 是线上版。改它之前先想清楚是不是必须改。

## 改完怎么自证

```bash
node --check games/<改过的文件>.js        # 语法
# 然后在真浏览器里打开、点到那个玩法、看一眼
```

**只过语法不算验过。** 之前有个 bug：语法全过，菜单徽章全丢，截图才看出来。

## 更多

- 玩法清单与契约 → `GDD.md`
- 两版逐项对照 → `docs/两版对照.md`
- 素材来源与许可 → `docs/素材库.md`
- 模板写法 → `templates/`

## 上传/发布前，默认提醒存档

任何「要发出去」的动作之前，先提醒一句存档这件事，不用问要不要提：

- 微信小游戏上传前 → 确认 `wechat-minigame/js/save.js` 的 adapter 是 `local`
- **宠物必须在存档里** → `js/pet.js` 的曲线要和网页版 shell.js 一致
  （学生在网页版把火苗养到 Lv7，切到小游戏不能变回 Lv1）
- 网页版发布前 → 检查 `ctx.onResult` / `gradeStore` 那条链有没有把进度落盘
- 接云存档前 → 新增的 adapter 绝不能改动 `save.js` 的对外接口

**理由**：学生练到哪、错哪些词、**宠物养到几级**——一关就没了。
低年级学生对宠物的在意程度，往往超过对成绩的在意。这比玩法不好玩更伤人。

**硬规则**：玩法代码里不许直接出现 `wx.setStorageSync` / `localStorage`，
一律走 `save.js`。改完顺手 grep 一遍。

## 手感统一走 LG.feel（2026-12-06 起）

**别再在玩法里自己写 shake / beep。** 之前 20 个玩法各写一份：
Phaser 的用 cameras.shake，DOM 的自己拼 style，snake.js 里还有一套 eep()。
同一个「答对」在不同玩法里手感完全不同。

现在统一用 eel.js（已挂进 index.html，在 shell.js 之前）：

`javascript
// 一次调用，音效+挤压+震动+飘字全带上
LG.feel.feedback('correct', { el: card, x: ev.clientX, y: ev.clientY })
LG.feel.feedback('wrong',   { el: card, text: '-3s', color: '#ff5c6c', shakeEl: field })
LG.feel.feedback('streak',  { el: card, text: '连击 5' })

LG.feel.sfx('click')          // 只出声
LG.feel.pop(el, 1.2)          // 只挤压
LG.feel.float('+1', x, y)     // 只飘字
`

**九个档位**（强度已经按比例配好，别自己传更大的数）：

`
tick     0 震动   滴答
click    0 震动   点击（小动作不震，加了会晕）
correct  .18      答对
pickup   .16      接住
streak   .34      连击
wrong    .46      答错
hit      .40      撞击
hitHard  .78      重击
finish   .55      结束
`

**三条必须遵守的：**

1. **挤压用 LG.feel.pop(el)，别手写 el.style.transform = 'scale(...)'** ——
   很多卡片靠 	ranslate(-50%,-50%) 居中，直接覆盖 transform 会让它当场跳位。
   pop 只改 scale，位移旋转都保留。

2. **震动衰减必须到最后归零并清 transform**，否则容器永久偏一点，
   玩家会觉得「画面歪了」。eed._reset() 在 destroy() 里调一下。

3. **音效是 Kenney 的 CC0 资源**（udio/ 里 9 个共 31 KB）。
   要加新音效从 D:\Panda\assets\audio-kenney\ 挑，转好名字再放进来，
   注意微信小游戏主包 2 MB。

**加新玩法的默认做法**：照 catch.js 抄——
入场错峰弹出、点对缩走再换题、点错摇一下淡出、最后 10 秒滴答、结束播 finish。

**改完自证**：

`ash
node test_feel.js     # 14 项：trauma 归零、末态归位、档位成比例、无障碍开关
node test_catch.js    # 14 项：玩法真能挂载、点对点错都对、destroy 干净
`
