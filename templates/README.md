# 模板库

> 每个玩法都从这里的模板起步。**复制 → 改名 → 填 TODO**，不用从零写。

---

## 现有模板

| 模板 | 目录 | 状态 | 说明 |
|---|---|---|---|
| 空白模板 | `__blank__/` | ✅ 可用 | 最小可跑骨架，含三个 TODO |
| 贪吃蛇 | `snake/` | 🚧 骨架 | 机制已定，玩法未填 |
| 俄罗斯方块 | `tetris/` | 📋 设计 | 填词槽方案已写，未开工 |
| 消消乐 | `match3/` | 📋 设计 | 英中配对，未开工 |
| 塔防（PVZ 式） | `tower/` | 📋 设计 | 要分两步做 |

---

## 怎么用（三步）

### ① 复制空白模板

```powershell
# PowerShell
Copy-Item templates\__blank__ games\snake -Recurse
```

### ② 改元数据（`games/snake/game.json`）

```json
{
  "id": "snake",
  "name": "🐍 单词蛇",
  "goal": "能按正确顺序拼出 6 个词，拼错不超过 2 次",
  "desc": "蛇按 c→a→r→e→f→u→l 的顺序吃字母，吃错缩短两格",
  "stage": true,
  "needs": ["dict"]
}
```

**`goal` 是目标锚点，写法「能 + 动词 + 判断标准」。** **不要写「掌握单词」这种没法判断的话。**

### ③ 填 `game.js` 里的三个 TODO

```
TODO 1  画界面       root.innerHTML = ...
TODO 2  出下一题     读 ctx.dict，画题面
TODO 3  判定         ctx.onResult(词, 对错, 等级) → next()
```

### ④ 挂上（`index.html`）

```html
<script src="./games/snake.js"></script>
```

**刷新，菜单里就多一个。**

---

## 机制设计对照表

**做新玩法前，先看这张表定"失败代价"，它决定难度和手感。**

| 惩罚形态 | 例子 | 紧张感 | 实现难度 |
|---|---|---|---|
| 零代价 | 配错就重配（消消乐） | 低 | ★ |
| 即时代价 | 蛇缩短、扣心（贪吃蛇） | 高 | ★★ |
| 延迟代价 | 方块堆积（俄罗斯方块） | 中 | ★★★ |
| 累积压力 | 僵尸推进（PVZ） | 最高 | ★★★★★ |

**对四年级：零代价最安全，即时代价最有紧张感，延迟代价最难调。**

---

## 节奏由谁控制

```
玩家控制   想多久想多久                      选择 / 拼装 / 连线
游戏控制   有倒计时、有下落、有敌人推进       贪吃蛇 / 俄罗斯方块 / PVZ
```

**游戏控制的玩法，必须给"喘息"：** **答错后停一拍、给出正确答案再继续。** **否则学生会慌。**

---

## 法律红线（做之前必须过一遍）

```
✅ 可以借用    玩法规则（俄罗斯方块的堆叠消除、贪吃蛇的吃与长大）
❌ 不能借用    美术形象（PVZ 的向日葵/僵尸是 EA 的 IP）
❌ 不能借用    名字商标（"Tetris" 是注册商标）
❌ 不能借用    音乐音效（除非许可明确）

安全做法：机制照搬，名字另起，美术自己画（或 AI 生成 + 统一风格）
最安全的：贪吃蛇（无主，无商标争议）
```

---

## 与 gamedev-skills 的对应

**那套 79 条技能里，跟我们有关的是这几条（在 `D:\Panda\repos\awesome-gamedev-agent-skills\`）：**

```
skills/disciplines/create-game-assets    美术管线（5 步，先批一个基准）
skills/disciplines/game-feel             手感（打击感、缓动、反馈）
skills/disciplines/level-design          关卡
skills/disciplines/game-ui-ux            界面
skills/web-engines/phaser-*              如果以后要上 Phaser 引擎
```

**现在不用它，因为我们还没到"要做引擎级游戏"那一步。** **等贪吃蛇做出来、需要真美术时再读 `create-game-assets`。**
