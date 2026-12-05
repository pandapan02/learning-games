/* 微信小游戏集成测试：mock wx + 画布，真跑 game.js，验证存档生效。

   验证链：点「显示答案」→ 自评「记住了」/「没记住」→ 存档 → 重启后读得回来
   跑法：node test_game.js
*/
const assert = require('assert')
const path = require('path')

// ── mock 画布 2D context（所有绘制方法都是空操作，只要不报错）──
function fakeCtx() {
  const noop = () => {}
  return {
    scale: noop, clearRect: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, arc: noop, arcTo: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, closePath: noop, rect: noop,
    clip: noop, resetTransform: noop, setLineDash: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    globalAlpha: 1, shadowBlur: 0, shadowColor: '',
    fill: noop, stroke: noop, fillText: noop, measureText: () => ({ width: 30 }),
    save: noop, restore: noop, translate: noop, rotate: noop,
    set fillStyle(v) {}, set strokeStyle(v) {}, set font(v) {},
    set textAlign(v) {}, set textBaseline(v) {}, set lineWidth(v) {}
  }
}

// ── mock 微信 API ──
const store = {}
let touchHandler = null
const W = 375
const H = 800

global.wx = {
  getSystemInfoSync: () => ({ windowWidth: W, windowHeight: H, pixelRatio: 2 }),
  createCanvas: () => ({ width: 0, height: 0, getContext: () => fakeCtx() }),
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : ''),
  setStorageSync: (k, v) => { store[k] = v },
  removeStorageSync: (k) => { delete store[k] },
  onTouchStart: (cb) => { touchHandler = cb }
}

const GAME = path.join(__dirname, 'game.js')
const savePath = path.join(__dirname, 'js', 'save.js')

let pass = 0
let fail = 0
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')) }
}

function tap(x, y) {
  touchHandler({ touches: [{ clientX: x, clientY: y }] })
}
function freshRequire() {
  Object.keys(require.cache).forEach((k) => {
    if (k.indexOf('wechat-minigame') >= 0) delete require.cache[k]
  })
}

// ── 第一次启动 ──
freshRequire()
require(GAME)
let save = require(savePath)
check('启动后没有任何进度', save.summary().words === 0, JSON.stringify(save.summary()))

// 点「显示答案」（主按钮在 0.80H）
tap(W / 2, H * 0.80)
check('看答案后记了一次 seen', save.summary().seen === 1, JSON.stringify(save.summary()))

// 点「记住了」（左按钮在 0.66H）
tap(W * 0.28, H * 0.66)
let sum = save.summary()
check('自评「记住了」→ 对 1 错 0', sum.seen === 1 && sum.rate === 100, JSON.stringify(sum))

// 再走一轮，点「没记住」（右按钮）
tap(W / 2, H * 0.80)
tap(W * 0.72, H * 0.66)
sum = save.summary()
check('第二轮「没记住」→ 共 2 次，正确率 50%',
  sum.seen === 2 && sum.rate === 50, JSON.stringify(sum))

// ── 模拟重启：清模块缓存，重新 require ──
const beforeWords = sum.words
freshRequire()
require(GAME)
save = require(savePath)
const after = save.summary()
check('重启后进度还在', after.words === beforeWords && after.seen === 2,
  '重启前 ' + JSON.stringify({ words: beforeWords }) + ' 重启后 ' + JSON.stringify(after))

// ── 存储键检查：现在应该有 progress + pet 两个 ──
const keys = Object.keys(store).sort()
check('写了 progress 和 pet 两个键',
  keys.length === 2 &&
  keys[0] === 'lg:v1:pet' && keys[1] === 'lg:v1:progress',
  keys.join(','))
check('键都带命名空间', keys.every((k) => k.indexOf('lg:v1:') === 0), keys.join(','))

// ── 宠物：答对才成长 ──
const pet = require(path.join(__dirname, 'js', 'pet.js'))
const ps = pet.summary()
check('宠物有等级和形态', ps.level >= 1 && !!ps.form, JSON.stringify(ps))
check('答对过就有成长值', pet.current().growth >= 1, String(pet.current().growth))
check('图鉴有当前这只', pet.current().dex.indexOf(pet.current().species) >= 0,
  JSON.stringify(pet.current().dex))

// ── 重启后宠物也在 ──
const growthBefore = pet.current().growth
freshRequire()
require(GAME)
const pet2 = require(path.join(__dirname, 'js', 'pet.js'))
check('重启后宠物成长值还在', pet2.current().growth === growthBefore,
  '重启前 ' + growthBefore + ' 重启后 ' + pet2.current().growth)

// ── 数据形状 ──
const p = save.loadProgress()
const wordKeys = Object.keys(p.words)
check('progress 结构完整',
  p.v === 1 && wordKeys.length >= 1 && typeof p.words[wordKeys[0]].seen === 'number',
  JSON.stringify(p).slice(0, 120))

console.log('')
console.log('  结果：' + pass + ' 通过 / ' + fail + ' 失败')
process.exit(fail ? 1 : 0)
