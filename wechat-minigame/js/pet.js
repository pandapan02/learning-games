/* ══════════════════════════════════════════════════════════
   宠物系统 v2 —— 跟网页版 shell.js 完全同一套数值

   为什么照搬而不是重写：
   学生在网页版养了一只 Lv7 的火苗，切到小游戏不能变成 Lv1。
   曲线、稀有度倍率、保底次数全一致，将来存到云上可以直接对接。

   只做「数据 + 成长」，不画图形。绘制由游戏壳负责。
   ══════════════════════════════════════════════════════════ */

const save = require('./save.js')

const PET_KEY = 'pet'

const SPECIES = [
  { id: 1, attr: '火', name: '火苗', rarity: 'common', c1: '#ffd9a8', c2: '#e8590c' },
  { id: 2, attr: '水', name: '水泡', rarity: 'common', c1: '#c8ecff', c2: '#1c7ed6' },
  { id: 3, attr: '草', name: '草团', rarity: 'common', c1: '#d8fbe0', c2: '#2f9e44' },
  { id: 4, attr: '雷', name: '雷球', rarity: 'rare', c1: '#e8ddff', c2: '#7048e8' },
  { id: 5, attr: '光', name: '光点', rarity: 'rare', c1: '#fff6d6', c2: '#f59f00' },
  { id: 6, attr: '暗', name: '暗影', rarity: 'legend', c1: '#b8a0ff', c2: '#3b1a63' }
]

const RARITY = { common: 1.0, rare: 1.4, legend: 2.0 }
const CURVE = [15, 30, 60, 60, 60, 60, 60, 60]   /* Lv1→2 … Lv8→9 */
const MAX_LV = 9
const PITY = 10        /* 连抽 10 次没传说，第 11 次必出 */
const FORM_CN = ['幼体', '少年', '成体']

function speciesOf(id) {
  for (let i = 0; i < SPECIES.length; i++) if (SPECIES[i].id === id) return SPECIES[i]
  return SPECIES[0]
}

function needOf(lv, sid) {
  if (lv >= MAX_LV) return Infinity
  return Math.round(CURVE[lv - 1] * (RARITY[speciesOf(sid).rarity] || 1))
}

function totalTo(lv, sid) {
  let acc = 0
  for (let i = 1; i < lv; i++) acc += needOf(i, sid)
  return acc
}

/** 读宠物存档；旧存档按网页版同样的规则迁移，不让人倒退 */
function current() {
  let p = save.get(PET_KEY, null)
  if (!p || typeof p !== 'object') p = { species: 1, growth: 0, dex: [], pity: 0 }
  if (!p.species) p.species = 1
  if (typeof p.growth !== 'number') p.growth = 0
  if (!Array.isArray(p.dex)) {
    /* 旧存档：老曲线 20/级 满 80，新曲线满 405，按比例换算 */
    p.growth = Math.round((p.growth || 0) * 405 / 80)
    p.dex = [p.species]
  }
  if (typeof p.pity !== 'number') p.pity = 0
  if (p.dex.indexOf(p.species) < 0) p.dex.unshift(p.species)
  return p
}

function persist(p) {
  return save.set(PET_KEY, p)
}

function level(p) {
  const it = p || current()
  let lv = 1
  for (let i = 1; i < MAX_LV; i++) {
    if (it.growth >= totalTo(i + 1, it.species)) lv = i + 1
    else break
  }
  return lv
}

/** 当前等级内的进度 0~1 */
function progress(p) {
  const it = p || current()
  const lv = level(it)
  const base = totalTo(lv, it.species)
  const need = needOf(lv, it.species)
  if (!isFinite(need)) return 1
  return Math.max(0, Math.min(1, (it.growth - base) / need))
}

/** 形态：幼体 / 少年 / 成体 */
function form(lv) {
  const l = lv || level()
  return FORM_CN[Math.min(2, Math.floor((l - 1) / 3))]
}

/** 加成长值；返回 {gain, total, level, up, maxed} */
function addGrowth(n) {
  const p = current()
  const before = level(p)
  const gain = Math.max(0, Math.round(Number(n) || 0))
  if (!gain) return { gain: 0, total: p.growth, level: before, up: false, maxed: before >= MAX_LV }
  p.growth += gain
  p.lastSeen = Date.now()
  persist(p)
  const after = level(p)
  return { gain, total: p.growth, level: after, up: after > before, maxed: after >= MAX_LV }
}

/** 答对一次 = 1 点成长（跟网页版 petGain 一致） */
function addAnswer(right) {
  if (!right) return { gain: 0, total: current().growth, level: level(), up: false, maxed: false }
  return addGrowth(1)
}

/** 一局结算：答对次数 × 1，上限 10；正确率 ≥80% 且题数 ≥3 再加 3 */
function commitRound(right, total) {
  const r = Math.max(0, Math.round(Number(right) || 0))
  const t = Math.max(0, Math.round(Number(total) || 0))
  let gain = Math.min(r, 10)
  if (t >= 3 && r / t >= 0.8) gain += 3
  return addGrowth(gain)
}

/** 满级送走，抽新蛋。返回 {old, next, dex} 或 null */
function farewell() {
  const p = current()
  if (level(p) < MAX_LV) return null
  const oldSp = speciesOf(p.species)
  if (p.dex.indexOf(p.species) < 0) p.dex.push(p.species)
  const next = rollSpecies(p)
  p.species = next.id
  p.growth = 0
  persist(p)
  return { old: oldSp, next, dex: p.dex.length }
}

function rollSpecies(p) {
  let pick
  if (p.pity >= PITY) {
    const legends = SPECIES.filter((x) => x.rarity === 'legend')
    pick = legends[Math.floor(Math.random() * legends.length)]
    p.pity = 0
    return pick
  }
  const r = Math.random()
  if (r < 0.60) {
    const cs = SPECIES.filter((x) => x.rarity === 'common')
    pick = cs[Math.floor(Math.random() * cs.length)]
  } else if (r < 0.90) {
    const rs = SPECIES.filter((x) => x.rarity === 'rare')
    pick = rs[Math.floor(Math.random() * rs.length)]
  } else {
    const ls = SPECIES.filter((x) => x.rarity === 'legend')
    pick = ls[Math.floor(Math.random() * ls.length)]
  }
  if (pick.rarity !== 'legend') p.pity++
  else p.pity = 0
  return pick
}

/** 图鉴：已收集的物种列表 [{id, name, attr, got}] */
function dex() {
  const p = current()
  return SPECIES.map((s) => ({
    id: s.id, name: s.name, attr: s.attr, rarity: s.rarity,
    got: p.dex.indexOf(s.id) >= 0
  }))
}

/** 一行摘要，给界面显示 */
function summary() {
  const p = current()
  const lv = level(p)
  const sp = speciesOf(p.species)
  return {
    species: sp.id, name: sp.name, attr: sp.attr, rarity: sp.rarity,
    level: lv, form: form(lv), growth: p.growth,
    need: needOf(lv, p.species), progress: progress(p),
    maxed: lv >= MAX_LV, dex: p.dex.length, dexTotal: SPECIES.length
  }
}

module.exports = {
  SPECIES, RARITY, CURVE, MAX_LV, PITY,
  current, persist, level, progress, form,
  addGrowth, addAnswer, commitRound, farewell, dex, summary,
  speciesOf, needOf, totalTo
}
