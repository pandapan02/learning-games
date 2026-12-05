/* ══════════════════════════════════════════════════════════
   统一存档层 —— 微信云托管 / TapTap 云存档都从这一个口进出

   设计原则（照文章那条最值钱的经验）：
   上层代码只认 get / set / remove，**永远不直接碰 wx.setStorageSync**。
   将来要接云存档，只加一个 adapter，玩法代码一行不改。

   现在的 adapter：
     local   微信本地存储（wx.setStorageSync）
     memory  内存兜底（wx 不可用时，比如 Node 里跑测试）

   以后要加：
     wechat  wx.setUserCloudStorage + 云开发数据库（跨设备）
     taptap  TapTap 云存档

   密钥带命名空间和版本号，换 schema 时靠 v 字段迁移，不会读崩。
   ══════════════════════════════════════════════════════════ */

const NS = 'lg:v1:'
const SCHEMA = 1

/* ── adapter：唯一跟平台打交道的地方 ── */
function hasWx() {
  try {
    return typeof wx !== 'undefined' && !!wx.getStorageSync
  } catch (e) {
    return false
  }
}

const memoryStore = {}

const adapters = {
  local: {
    get(k) {
      try {
        const v = wx.getStorageSync(NS + k)
        return v === '' || v === undefined ? null : v
      } catch (e) {
        return null
      }
    },
    set(k, v) {
      try {
        wx.setStorageSync(NS + k, v)
        return true
      } catch (e) {
        // 存储写满是最常见的失败；不抛，让游戏继续跑
        return false
      }
    },
    remove(k) {
      try {
        wx.removeStorageSync(NS + k)
        return true
      } catch (e) {
        return false
      }
    }
  },
  memory: {
    get(k) { return Object.prototype.hasOwnProperty.call(memoryStore, k) ? memoryStore[k] : null },
    set(k, v) { memoryStore[k] = v; return true },
    remove(k) { delete memoryStore[k]; return true }
  }
}

const current = hasWx() ? 'local' : 'memory'
const A = adapters[current]

/* ── 对外接口 ── */
function get(key, fallback) {
  const raw = A.get(key)
  if (raw === null) return fallback
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch (e) {
    return fallback
  }
}

function set(key, value) {
  try {
    return A.set(key, value)
  } catch (e) {
    return false
  }
}

function remove(key) {
  return A.remove(key)
}

/* ══════════════════════ 进度模型 ══════════════════════
   progress = {
     v: 1,
     words: { "excited": {seen, right, wrong, last} },
     best:  { "snake": 12 },        // 各玩法的最好成绩
     coins: 0,
     updatedAt: 1690000000000
   }
   ═══════════════════════════════════════════════════════ */

const PKEY = 'progress'

const EMPTY = { v: SCHEMA, words: {}, best: {}, coins: 0, updatedAt: 0 }

function loadProgress() {
  const p = get(PKEY, null)
  if (!p || typeof p !== 'object') return Object.assign({}, EMPTY, { words: {}, best: {} })
  // 版本迁移点：将来 v2 就在这里把 v1 升上来
  if (!p.v || p.v > SCHEMA) return Object.assign({}, EMPTY, { words: {}, best: {} })
  return {
    v: SCHEMA,
    words: p.words && typeof p.words === 'object' ? p.words : {},
    best: p.best && typeof p.best === 'object' ? p.best : {},
    coins: Number(p.coins) || 0,
    updatedAt: Number(p.updatedAt) || 0
  }
}

function saveProgress(p) {
  p.v = SCHEMA
  p.updatedAt = Date.now()
  return set(PKEY, p)
}

/** 记一次答题：word 是词本身，ok 是对错。返回该词的最新统计。 */
function recordAnswer(word, ok) {
  if (!word) return null
  const p = loadProgress()
  const w = p.words[word] || { seen: 0, right: 0, wrong: 0, last: 0 }
  w.seen += 1
  if (ok) w.right += 1
  else w.wrong += 1
  w.last = Date.now()
  p.words[word] = w
  saveProgress(p)
  return w
}

/** 某词的统计（没练过返回 null） */
function wordStat(word) {
  const p = loadProgress()
  return p.words[word] || null
}

/** 记一次玩法成绩，只在更好时覆盖 */
function recordScore(modeId, score) {
  if (!modeId) return null
  const p = loadProgress()
  const s = Number(score) || 0
  const prev = Number(p.best[modeId]) || 0
  if (s > prev) {
    p.best[modeId] = s
    saveProgress(p)
    return { best: s, isNew: true }
  }
  return { best: prev, isNew: false }
}

/** 汇总：练过几词、总对率，给首页显示 */
function summary() {
  const p = loadProgress()
  const names = Object.keys(p.words)
  let right = 0
  let seen = 0
  names.forEach((k) => {
    right += p.words[k].right || 0
    seen += p.words[k].seen || 0
  })
  return {
    words: names.length,
    seen,
    right,
    rate: seen ? Math.round((right / seen) * 100) : 0,
    coins: p.coins || 0,
    best: p.best || {}
  }
}

function reset() {
  return remove(PKEY)
}

module.exports = {
  adapter: current,
  get, set, remove,
  loadProgress, saveProgress,
  recordAnswer, wordStat, recordScore, summary, reset
}
