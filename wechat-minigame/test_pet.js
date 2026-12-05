/* 宠物系统的测试：曲线、升级、形态、满级送走、图鉴、旧存档迁移。
   跑法：node test_pet.js
*/
const assert = require('assert')

// 最小 wx mock（只用存档）
const store = {}
global.wx = {
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : ''),
  setStorageSync: (k, v) => { store[k] = v },
  removeStorageSync: (k) => { delete store[k] }
}

const path = require('path')
const petPath = path.join(__dirname, 'js', 'pet.js')
const savePath = path.join(__dirname, 'js', 'save.js')

let pass = 0
let fail = 0
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  → ' + extra : '')) }
}
function fresh() {
  Object.keys(require.cache).forEach((k) => { if (k.indexOf('wechat-minigame') >= 0) delete require.cache[k] })
  return { pet: require(petPath), save: require(savePath) }
}

let { pet } = fresh()

// 1. 新存档默认值
const p0 = pet.current()
check('新存档 species=1 growth=0', p0.species === 1 && p0.growth === 0, JSON.stringify(p0))
check('新存档 Lv1 / 幼体', pet.level() === 1 && pet.form(1) === '幼体')

// 2. 曲线：火苗（common ×1.0）Lv1→2 要 15
check('common 升 2 级要 15', pet.needOf(1, 1) === 15, String(pet.needOf(1, 1)))
// 雷球（rare ×1.4）Lv1→2 = round(15×1.4)=21
check('rare 升 2 级要 21', pet.needOf(1, 4) === 21, String(pet.needOf(1, 4)))
// 暗影（legend ×2.0）Lv1→2 = 30
check('legend 升 2 级要 30', pet.needOf(1, 6) === 30, String(pet.needOf(1, 6)))

// 3. 累计值
check('累计到 Lv2 = 15', pet.totalTo(2, 1) === 15, String(pet.totalTo(2, 1)))
check('累计到 Lv3 = 45（15+30）', pet.totalTo(3, 1) === 45, String(pet.totalTo(3, 1)))

// 4. 加成长 → 升级
let r = pet.addGrowth(15)
check('加 15 → Lv2', r.level === 2 && r.up === true && r.total === 15, JSON.stringify(r))

// 5. 加成长不升级
r = pet.addGrowth(10)
check('再加 10 → 仍 Lv2，进度 10/30', r.level === 2 && r.up === false, JSON.stringify(r))
const prog = pet.progress()
check('进度约 0.33', Math.abs(prog - 10 / 30) < 0.02, String(prog))

// 6. 形态
check('Lv1-3 幼体 / Lv4-6 少年 / Lv7-9 成体',
  pet.form(3) === '幼体' && pet.form(4) === '少年' && pet.form(7) === '成体')

// 7. 答对才加成长
const before = pet.current().growth
pet.addAnswer(false)
check('答错不加成长', pet.current().growth === before, String(pet.current().growth))
pet.addAnswer(true)
check('答对加 1', pet.current().growth === before + 1, String(pet.current().growth))

// 8. 一局结算：对 8 / 共 10 → min(8,10)=8 + 3 = 11
const g2 = pet.commitRound(8, 10)
check('一局 8/10 → 加 11', g2.gain === 11, JSON.stringify(g2))
// 对 2 / 共 2 → min(2,10)=2，题数不足 3 不加成
const g3 = pet.commitRound(2, 2)
check('一局 2/2 → 加 2（题数不足 3 无加成）', g3.gain === 2, JSON.stringify(g3))

// 9. 满级
const { pet: pet2, save: save2 } = fresh()
save2.set('pet', { species: 1, growth: pet2.totalTo(9, 1), dex: [1], pity: 0 })
check('写满 405 → Lv9', pet2.level() === 9, String(pet2.level()))
check('满级 need = Infinity', pet2.needOf(9, 1) === Infinity)
check('满级 progress = 1', pet2.progress() === 1)

// 10. 送走换新
const fr = pet2.farewell()
check('满级 farewell 返回新宠', !!fr && !!fr.next && fr.old.id === 1, JSON.stringify(fr && { old: fr.old.id, next: fr.next.id }))
check('送走后 growth 归零、Lv 回 1', pet2.current().growth === 0 && pet2.level() === 1)
check('图鉴里有旧的', pet2.current().dex.indexOf(1) >= 0, JSON.stringify(pet2.current().dex))

// 11. 未满级不能送走
check('未满级 farewell 返回 null', pet2.farewell() === null)

// 12. 图鉴
const dx = pet2.dex()
check('图鉴 6 项', dx.length === 6 && dx.filter((x) => x.got).length >= 1)

// 13. 旧存档迁移（老曲线满 80 → 新曲线满 405）
const { pet: pet3, save: save3 } = fresh()
save3.set('pet', { species: 2, growth: 40 })      // 老存档：没有 dex 字段
const mig = pet3.current()
check('旧存档按比例换算 40 → 203', mig.growth === Math.round(40 * 405 / 80), String(mig.growth))
check('旧存档补出 dex', Array.isArray(mig.dex) && mig.dex.indexOf(2) >= 0)

// 14. 重启后不丢
const g4 = pet3.addGrowth(20)
const { pet: pet4 } = fresh()
check('重启后成长值还在', pet4.current().growth === g4.total, String(pet4.current().growth))

console.log('')
console.log('  结果：' + pass + ' 通过 / ' + fail + ' 失败')
process.exit(fail ? 1 : 0)
