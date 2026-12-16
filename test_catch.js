/* catch.js 改造后能不能真跑：装 DOM mock，挂载玩法，模拟点对/点错。
   跑法：node test_catch.js
*/
const fs = require('fs')
const path = require('path')
const vm = require('vm')

let pass = 0, fail = 0
function check(n, c, e) {
  if (c) { pass++; console.log('  PASS  ' + n) }
  else { fail++; console.log('  FAIL  ' + n + (e ? '  → ' + e : '')) }
}

let now = 0
let timers = []
let rafQ = []
let intervals = []

function mkEl(tag) {
  const el = {
    tagName: tag || 'DIV',
    style: {},
    _text: '',
    className: '',
    children: [],
    onclick: null,
    parentNode: null,
    appendChild(c) { c.parentNode = this; this.children.push(c); return c },
    removeChild(c) { this.children = this.children.filter(x => x !== c) },
    remove() {},
    querySelector(sel) {
      if (sel === '.lgAct') return this._lgAct || null
      return null
    },
    getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 300 } },
    addEventListener() {},
    removeEventListener() {}
  }
  Object.defineProperty(el, 'innerHTML', {
    get() { return this._html || '' },
    set(v) { this._html = v; this.children = [] }
  })
  Object.defineProperty(el, 'textContent', {
    get() { return this._text },
    set(v) { this._text = String(v) }
  })
  return el
}

const body = mkEl('BODY')
const doc = {
  body,
  createElement: (t) => mkEl(t),
  querySelector: () => null
}

// root 里要有 #cTop 和 #cField
const top = mkEl()
const field = mkEl()
const root = mkEl()
root.querySelector = (sel) => (sel === '#cTop' ? top : sel === '#cField' ? field : null)
// field.innerHTML='' 之后元素要重新挂上（真实 DOM 会自己建）
root.querySelector = function (sel) {
  if (sel === '#cTop') return top
  if (sel === '#cField') return field
  return null
}

const sandbox = {
  console, Math, Date: { now: () => now },
  window: null,
  document: doc,
  setTimeout(fn, ms) { timers.push({ fn, at: now + (ms || 0) }); return timers.length },
  clearTimeout() {},
  setInterval(fn, ms) { intervals.push({ fn, ms }); return intervals.length },
  clearInterval(id) { intervals = intervals.filter((_, i) => i !== id - 1) },
  requestAnimationFrame(fn) { rafQ.push(fn); return rafQ.length },
  cancelAnimationFrame() { rafQ = [] },
  Audio: class { constructor() { this.paused = true } play() { return { catch() {} } } }
}
sandbox.window = sandbox
sandbox.globalThis = sandbox
sandbox.window.addEventListener = () => {}
sandbox.window.removeEventListener = () => {}

function load(file) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), sandbox, { filename: file })
}
vm.createContext(sandbox)
load('feel.js')
// shell.js 才提供 register，这里只测玩法，补一个最小桩
sandbox.LG.games = sandbox.LG.games || []
sandbox.LG.register = function (def) { sandbox.LG.games.push(def) }
load('games/catch.js')

const LG = sandbox.LG
check('feel 已加载', !!LG.feel)
check('catch 已注册', LG.games.some(g => g.id === 'catch'))

const results = []
const fin = []
const ctx = {
  dict: [
    { name: 'apple', trans: ['苹果'] },
    { name: 'banana', trans: ['香蕉'] },
    { name: 'cat', trans: ['猫'] },
    { name: 'dog', trans: ['狗'] },
    { name: 'egg', trans: ['鸡蛋'] }
  ],
  onResult: (w, ok) => results.push({ w, ok }),
  finish: (t) => fin.push(t)
}

const def = LG.games.find(g => g.id === 'catch')
let inst = null
let threw = null
try {
  inst = def.mount(root, ctx)
} catch (e) { threw = e }
check('mount 不抛异常', !threw, threw && threw.message)
check('返回 destroy', !!(inst && typeof inst.destroy === 'function'))

// 跑掉入场定时器，让卡片出来
function flush(limit) {
  let g = 0
  while (timers.length && g++ < (limit || 200)) {
    timers.sort((a, b) => a.at - b.at)
    const t = timers.shift()
    now = Math.max(now, t.at)
    t.fn()
  }
}
flush()

const cards = field.children.filter(c => c.onclick)
check('出了 4 张卡', cards.length === 4, String(cards.length))

// 找对的那张（className 里带 right）
const right = cards.find(c => /right/.test(c.className || ''))
check('恰有一张标记为对', cards.filter(c => /right/.test(c.className || '')).length === 1)

if (right) {
  const before = results.length
  try { right.onclick({ clientX: 100, clientY: 80 }) } catch (e) { threw = e }
  check('点对不抛异常', !threw, threw && threw.message)
  check('点对记了一次正确', results.length === before + 1 && results[before].ok === true,
    JSON.stringify(results[before]))
  check('点对后卡片标绿', right.style.borderColor === '#3ddc97', right.style.borderColor)
}

flush()

// 再拿一轮，点错的
const cards2 = field.children.filter(c => c.onclick)
const wrong = cards2.find(c => !/right/.test(c.className || ''))
if (wrong) {
  const b = results.length
  try { wrong.onclick({ clientX: 50, clientY: 50 }) } catch (e) { threw = e }
  check('点错不抛异常', !threw, threw && threw.message)
  check('点错记了一次错误', results.length === b + 1 && results[b].ok === false,
    JSON.stringify(results[b]))
  check('点错后卡片标红', wrong.style.borderColor === '#ff5c6c', wrong.style.borderColor)
} else {
  check('有错项可点', false)
}

// 倒计时滴答
if (intervals.length) {
  let ok = true
  try { for (let i = 0; i < 5; i++) intervals[0].fn() } catch (e) { ok = false; threw = e }
  check('定时器步进不抛异常', ok, threw && threw.message)
}

// 结束
try { if (inst) inst.destroy() } catch (e) { threw = e }
check('destroy 不抛异常', !threw, threw && threw.message)

console.log('')
console.log('  结果：' + pass + ' 通过 / ' + fail + ' 失败')
process.exit(fail ? 1 : 0)
