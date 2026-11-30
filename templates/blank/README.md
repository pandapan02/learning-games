> 这是一个**空白玩法模板**。复制这个文件，改个名字，就是新玩法。
>
> 用法：
> ```
> 复制 templates/blank/game.js → games/你的id.js
> 改 LG.register 里的 id / name / goal / desc
> 写 mount() 里的三块 TODO
> 在 index.html 加一行 <script src="./games/你的id.js">
> ```

**`LG.register` 的字段：**

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | ✅ | 唯一，全小写，和文件名一致 |
| `name` | ✅ | 菜单显示名，带 emoji |
| `goal` | ✅ | **目标锚点**，写法「能 + 动词 + 判断标准」 |
| `desc` | ✅ | 一句话玩法说明，显示在底栏 |
| `subjects` | | 适用科目，如 `['en']`；不写就是全部 |

**`mount(root, ctx)` 拿到什么：**

| 字段 | 作用 |
|---|---|
| `root` | 一个空 div，你的全部界面画在这里 |
| `ctx.dict` | 当前词库 `[{name, trans, phonetic, ...}]` |
| `ctx.srs` | 排期引擎：`queue()` / `grade()` / `stats()` |
| `ctx.onResult(word, ok, grade)` | 上报一次答题，壳负责写 SRS |
| `ctx.finish(summary)` | 结束一局，弹出结算面板 |
| `ctx.stage(label)` | 在顶栏播报关卡进度 |

---

## 写 mount() 之前，先回答四个问题

**① 这个玩法的「一次答题」是什么？**

**最小单位是"一次答题"。你的玩法里，什么叫答对一次？**

```
选择    点对了那张卡
拼写    拼完整个词
贪吃蛇  吃齐了 c→a→r→e→f→u→l
消消乐  英中配对成功
```

**② 失败有什么代价？**

```
零代价     配错就重配（消消乐）—— 最温和
即时代价   蛇缩短、扣心（贪吃蛇）—— 最紧张
延迟代价   方块堆积（俄罗斯方块）—— 最难设计
```

**③ 节奏由谁控制？**

```
玩家控制   想多久想多久（选择、拼装）
游戏控制   有倒计时/有下落（贪吃蛇、俄罗斯方块）
```

**④ 玩完之后，学生知道什么？**

```
只知道得分           ← 不够
知道哪几个词错了      ← 最低要求
知道自己哪类总错      ← 最好（数据闭环）
```

---

## 手机上要注意

- **不要用拖拽** —— 会被浏览器手势抢走，一律用点击或滑动。
- **用 `ui.js` 里的类名**（`lgBox` / `lgWord` / `lgActs` / `lgCard` / `lgSlots` …），跟着现有玩法走，样式自动一致。
- **Phaser 游戏**：创建 `Phaser.Game` 时要把 `input` 全关掉（`{keyboard:false, mouse:false, touch:false, gamepad:false}`），否则它会抢走 DOM 按钮的点击。
