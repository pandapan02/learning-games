/* 手感层的无头验证。
   断言四件事（game-feel skill 明确要求的）：
     ① trauma 会在 1/decay 秒内衰减到 0
     ② 震动结束后容器的 transform 被清空（不残留偏移）
     ③ 挤压回弹末态严格是 scale(1,1)
     ④ 三档强度成比例：small < medium < large
   跑法：node test_feel.js
*/
const fs = require('fs')
const path = require('path')
const vm = require('vm')

let pass = 0, fail = 0
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')) }
}

// ── 最小 DOM / 浏览器 API mock ──
function mkEl() {
  const el = {
    style: {},
    textContent: '',
    children: [],
    appendChild(c) { this.children.push(c); return c },
    remove() {},
    getBoundingClientRect() { return { left: 10, top: 20, width: 100, height: 40 } },
    addEventListener() {}, removeEventListener() {}
  }
  return el
}

let rafQueue = []
let timers = []
let now = 0
const body = mkEl()

const sandbox = {
  console,
  window: {},
  document: {
    body,
    createElement: mkEl,
  },
  requestAnimationFrame(fn) { rafQueue.push(fn); return rafQueue.length },
  cancelAnimationFrame() { rafQueue = [] },
  setTimeout(fn, ms) { timers.push({ fn, at: now + (ms || 0) }); return timers.length },
  Date: { now: () => now },
  Math,
  Audio: class { constructor() { this.paused = true; this.volume = 1 } play() { this.paused = false; return { catch() {} } } }
}
sandbox.window = sandbox
sandbox.globalThis = sandbox

const src = fs.readFileSync(path.join(__dirname, 'feel.js'), 'utf8')
vm.createContext(sandbox)
vm.runInContext(src, sandbox)

const LG = sandbox.LG
const F = LG && LG.feel

check('feel.js 挂到 window.LG.feel', !!F)
check('暴露三档表', !!(F && F._TIERS))

// ── ① trauma 衰减 ──
F._reset()
const box = mkEl()
F.shake(0.8, box)
check('shake 后 trauma > 0', F._trauma() > 0, String(F._trauma()))

// 推进 2 秒（decay=1.6，0.8/1.6=0.5s 就该归零）
now = 0
for (let i = 0; i < 120; i++) {
  now += 16
  const q = rafQueue
  rafQueue = []
  q.forEach(fn => fn(now))
}
check('2 秒后 trauma 归零', F._trauma() === 0, String(F._trauma()))
check('震动结束 transform 被清空', box.style.transform === '', JSON.stringify(box.style.transform))

// ── ② 挤压回弹末态 ──
function flushTimers() {
  var guard = 0
  while (timers.length && guard++ < 50) {
    timers.sort((a, b) => a.at - b.at)
    var t = timers.shift()
    now = Math.max(now, t.at)
    t.fn()
  }
}
const card = mkEl()
card.style.transform = 'translate(-50%,-50%)'
F.pop(card, 1.25)
check('pop 触发后立即被放大', /scale\(1\.25/.test(card.style.transform || ''), card.style.transform)
flushTimers()
check('pop 末态回到原基础（translate 还在，scale 已撤）',
  card.style.transform === 'translate(-50%,-50%)', JSON.stringify(card.style.transform))

// ── ③ 档位成比例 ──
const T = F._TIERS
check('correct 比 wrong 轻', T.correct.trauma < T.wrong.trauma,
  `${T.correct.trauma} vs ${T.wrong.trauma}`)
check('hitHard 最重', T.hitHard.trauma >= T.wrong.trauma && T.hitHard.trauma >= T.streak.trauma,
  String(T.hitHard.trauma))
check('click 不震动（小动作加震会晕）', !T.click.trauma, String(T.click.trauma))
check('每个档都有音效', ['correct', 'wrong', 'pickup', 'streak', 'finish', 'hit', 'hitHard', 'click', 'tick']
  .every(k => T[k] && T[k].sfx))

// ── ④ 无障碍开关 ──
F._reset()
F.init({ reduceShake: true })
const box2 = mkEl()
F.feel = undefined
F.shake(0.9, box2)
check('reduceShake 打开后 trauma 保持 0', F._trauma() === 0, String(F._trauma()))
F.init({ reduceShake: false })

// ── ⑤ 音效不炸 ──
F._reset()
let threw = false
try {
  F.sfx('correct')
  F.sfx('不存在的音效')
  F.sfx('')
  F.sfx(null)
} catch (e) { threw = true }
check('sfx 遇到未知/空名字不抛异常', !threw)

// ── ⑥ feedback 综合调用 ──
F._reset()
const card2 = mkEl()
let ok = true
try {
  F.feedback('wrong', { el: card2, x: 5, y: 5, text: '-3s', shakeEl: mkEl() })
  F.feedback('correct', { el: card2 })
  F.feedback('finish')
  F.feedback('不存在的档', { el: card2 })   // 应退回 click
} catch (e) { ok = false; console.log('    ' + e.message) }
check('feedback 各档都能跑通', ok)

console.log('')
console.log('  结果：' + pass + ' 通过 / ' + fail + ' 失败')
process.exit(fail ? 1 : 0)
