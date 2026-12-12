/* 存档层真测：mock 一个 wx，验证读写、上限、迁移、汇总都对。
   跑法：node test_save.js
*/
const assert = require('assert')

// ── mock 微信 API（只实现存档层用到的三个）──
const mockStore = {}
global.wx = {
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(mockStore, k) ? mockStore[k] : ''),
  setStorageSync: (k, v) => { mockStore[k] = v },
  removeStorageSync: (k) => { delete mockStore[k] }
}

const save = require('./js/save.js')

let pass = 0
let fail = 0
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')) }
}

console.log('  adapter = ' + save.adapter)
console.log('')

// 1. 空库读默认值
check('空库读 progress 返回空结构', (() => {
  const p = save.loadProgress()
  return p.v === 1 && Object.keys(p.words).length === 0
})())

// 2. 记一次答对
const w1 = save.recordAnswer('excited', true)
check('recordAnswer 计数正确', w1.seen === 1 && w1.right === 1 && w1.wrong === 0, JSON.stringify(w1))

// 3. 再记一次答错 → 落盘并累加
save.recordAnswer('excited', false)
const st = save.wordStat('excited')
check('同词累加', st.seen === 2 && st.right === 1 && st.wrong === 1, JSON.stringify(st))

// 4. 写入的东西真的进了 storage
check('已落到 storage', !!mockStore['lg:v1:progress'])

// 5. 命名空间不串
check('键带命名空间', Object.keys(mockStore).every(k => k.indexOf('lg:v1:') === 0),
  Object.keys(mockStore).join(','))

// 6. 最好成绩只升不降
save.recordScore('snake', 12)
const s2 = save.recordScore('snake', 8)
check('成绩只升不降', s2.best === 12 && s2.isNew === false, JSON.stringify(s2))
const s3 = save.recordScore('snake', 20)
check('更高才覆盖', s3.best === 20 && s3.isNew === true, JSON.stringify(s3))

// 7. 汇总
const sum = save.summary()
check('汇总正确', sum.words === 1 && sum.seen === 2 && sum.rate === 50, JSON.stringify(sum))

// 8. schema 版本不对时安全重建（不崩）
mockStore['lg:v1:progress'] = { v: 99, words: { bad: 1 } }
const p9 = save.loadProgress()
check('版本超前时安全重建', p9.v === 1 && Object.keys(p9.words).length === 0, JSON.stringify(p9))

// 9. 存储写满不抛
const origSet = global.wx.setStorageSync
global.wx.setStorageSync = () => { throw new Error('exceed storage') }
let threw = false
try { save.recordAnswer('x', true) } catch (e) { threw = true }
check('写入失败不抛异常', !threw)
global.wx.setStorageSync = origSet

// 10. reset
save.reset()
check('reset 清空', Object.keys(save.loadProgress().words).length === 0)

console.log('')
console.log('  结果：' + pass + ' 通过 / ' + fail + ' 失败')
process.exit(fail ? 1 : 0)
