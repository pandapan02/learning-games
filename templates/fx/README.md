# 特效模板

> 玩法做完了，加一层反馈。**答对给一声、给一闪、给一堆粒子**，学生会明显更想继续点。

---

## 这个目录是什么

不是特效素材库，是**一个可以直接抄的写法**。

`burst.js` 是一个 80 行的答案特效：在指定位置炸开一圈粒子，然后自己消失。
它不依赖任何图片、任何库，就是一个 Canvas。

```html
<!-- width/height 必须写死。canvas 是替换元素，只写 position:fixed 撑不开它 -->
<canvas id="fx" style="position:fixed;left:0;top:0;width:100vw;height:100vh;
                       pointer-events:none;z-index:900"></canvas>

<script src="templates/fx/burst.js"></script>
<script>
  var fx = FX.layer(document.getElementById('fx'));
  fx.burst(x, y, { color: '#ffc857' });   // 在屏幕坐标 (x, y) 炸一下
</script>
```

在你的玩法里，答对的那一刻调一次 `fx.burst()` 就行。

**那个 `width:100vw;height:100vh` 别省。** 我第一版只写了 `position:fixed;inset:0`，结果 canvas 保持它 300×150 的默认尺寸，粒子全画在左上角一小块里，肉眼看不见。排查了半天才发现是 CSS 没撑开。

---

## 为什么值得加

儿童游戏和成人游戏最大的差别不在玩法，在**反馈的密度**。

```
点对了 → 只是变绿         学生觉得「哦」
点对了 → 变绿 + 炸开 + 音效   学生觉得「爽」
```

同一个玩法，只差一层特效，学生的点击意愿就不一样。

**但别过度**：
- 答对给正反馈，答错**不要**给强烈负反馈（炸裂、红屏会让小学生怕）
- 一句话提示、一个淡红边框就够了

---

## 写法上的三个要点

**① 两个缓冲：颜色层 + 辉光层**

发光的东西不是「颜色亮」，是「在它上面再叠一层光」。

```js
// 颜色层：正常画
ctx.fillStyle = '#ffc857';
ctx.fillRect(x, y, 2, 2);

// 辉光层：用 lighter 混合，同一个位置画大一圈、透明一点
ctx.globalCompositeOperation = 'lighter';
ctx.fillStyle = 'rgba(255, 200, 87, 0.35)';
ctx.beginPath(); ctx.arc(x, y, 6, 0, 6.28); ctx.fill();
ctx.globalCompositeOperation = 'source-over';
```

**② 种子随机，别用 Math.random()**

同一个特效，第一次和第二次炸得完全不一样，会显得廉价。

```js
// 用位置和时间当种子，同一个位置炸出来永远一样
function seeded(seed) {
  var s = seed % 2147483647;
  return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
}
```

**③ 画完自己清掉**

特效是一次性的。没人清理的话，画布上会越积越多，几局之后就开始卡。

```js
// 粒子寿命到了就从数组里删掉，全部删完就停止重绘
particles = particles.filter(function (p) { return p.life > 0; });
if (!particles.length) stop();
```

---

## 想做得更好，去哪找

自己写只能到「能用」。想要「好看」，有几个现成的地方：

| 项目 | 许可 | 说明 |
|---|---|---|
| [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) | MIT | 244 个像素特效，含挥砍、爆炸、拾取、天气。**是一整套渲染框架，不是可复制的片段** |
| [Sprite Fusion 特效库](https://www.spritefusion.com/pixel-art-vfx) | MIT | pixelfx 的写法来源，Hugo Duprez 的作品 |
| [Kenney 素材包](https://kenney.nl) | CC0 | 精灵图、音效，可以直接用在游戏里 |

**pixelfx 的正确用法不是抄代码，是看它怎么组织**：

```
draw(p, t, o)     画第 t 秒的样子，p 是画笔，o 是参数
color 缓冲       存像素
light 缓冲       存叠加辉光
种子随机          第 40 帧每次都一样
局部空间          特效画在自己原点，调用方负责放置和镜像
```

**这四个设计思路，比抄它的任何一个特效都值钱。**

---

## burst.js 里有什么

```
FX.layer(canvas)          把一块 canvas 包成特效层，自动处理尺寸
fx.burst(x, y, opts)      在 (x, y) 炸一圈粒子
  opts.color   颜色，默认金色
  opts.count   粒子数，默认 12
  opts.spread  扩散半径，默认 40
  opts.text    可选，飘一行字（比如「+10」）
```

**它自己管重绘**：没有粒子时停掉，有粒子时每帧画，不会一直空转。
