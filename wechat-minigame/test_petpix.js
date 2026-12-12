/* 像素图的静态检查：网格尺寸、字符合法、绘制不报错。
   跑法：node test_petpix.js
*/
const path = require('path')
const petpix = require('./js/petpix.js')

let pass = 0
let fail = 0
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')) }
}

const ids = Object.keys(petpix.PATTERNS)
check('6 只宠物都有像素图', ids.length === 6, ids.join(','))

// 每只都必须是 12 行 × 12 列，字符只能是 . a b w
let badSize = []
let badChar = []
ids.forEach((id) => {
  const pat = petpix.PATTERNS[id]
  if (pat.length !== 12) badSize.push(id + ':' + pat.length + '行')
  pat.forEach((row, r) => {
    if (row.length !== 12) badSize.push(id + '第' + r + '行:' + row.length + '列')
    for (let i = 0; i < row.length; i++) {
      if ('.abw'.indexOf(row[i]) < 0) badChar.push(id + ':' + row[i])
    }
  })
})
check('每只都是 12×12', badSize.length === 0, badSize.join(' '))
check('字符只有 . a b w', badChar.length === 0, badChar.join(' '))

// 每只都有实心内容（不能是空图）
let empty = []
ids.forEach((id) => {
  const solid = petpix.PATTERNS[id].join('').replace(/\./g, '').length
  if (solid < 20) empty.push(id + ':' + solid)
})
check('每只有足够像素（≥20）', empty.length === 0, empty.join(' '))

// 三形态缩放递增
const f = petpix.FORM_SCALE
check('三形态缩放递增', f.length === 3 && f[0] < f[1] && f[1] < f[2], f.join(','))

// 绘制不报错（假 ctx 只记调用次数）
const calls = []
const fakeCtx = {
  set fillStyle(v) { calls.push(['style', v]) },
  fillRect: (...a) => calls.push(['rect', a])
}
let drawErr = null
try {
  petpix.draw(fakeCtx, 10, 10, 46, 1, 1, 1000, { c1: '#fff', c2: '#f00' })
} catch (e) { drawErr = e.message }
check('draw 不报错', !drawErr, drawErr || '')
check('draw 画了不止 20 个色块', calls.filter((c) => c[0] === 'rect').length > 20,
  String(calls.filter((c) => c[0] === 'rect').length))

// 未知 id 要退回第 1 只，不能返回 undefined
check('未知 id 退回第 1 只', Array.isArray(petpix.pattern(999)) && petpix.pattern(999).length === 12)

// 剪影也能画
let silErr = null
try { petpix.drawSilhouette(fakeCtx, 0, 0, 40, 6, 2) } catch (e) { silErr = e.message }
check('剪影不报错', !silErr, silErr || '')

console.log('')
console.log('  结果：' + pass + ' 通过 / ' + fail + ' 失败')
process.exit(fail ? 1 : 0)
