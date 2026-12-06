/* 从 verify_pvz_tuning.js 里「打补丁」生成时间线探针：不手抄玩法逻辑，避免和真码漂移。
   做法：读源码 → 在循环里注入采样 → 跑 → 输出 JSON。源文件一个字不改。 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'pvz_work', 'verify_pvz_tuning.js');
let src = fs.readFileSync(SRC, 'utf8');

/* 1) 在模拟起点加时间线容器 */
const anchor1 = 'let spawnTimer = 0, t = 0, nextCard = answerGap, placed = 0, lastLane = -1;';
if (!src.includes(anchor1)) throw new Error('anchor1 missing');
src = src.replace(anchor1, anchor1 + '\n  const TL = []; let nextSample = 0;');

/* 2) 每帧开头采样（5 秒一次）：同屏僵尸数、僵尸总血量、射手数、已处理数 */
const anchor2 = '    t += DT;';
if (!src.includes(anchor2)) throw new Error('anchor2 missing');
src = src.replace(anchor2, anchor2 + `
    if (t >= nextSample) {
      let hp = 0; for (const z of zombies) hp += z.hp;
      let sh = 0;
      for (let r = 0; r < LANES; r++) for (let c = 0; c < COLS; c++) if (grid[r][c] && grid[r][c].type === 'shooter') sh++;
      TL.push({ t: +t.toFixed(1), n: zombies.length, hp: hp, shooters: sh, handled: killed + mowed, breaks: breaks });
      nextSample += 5;
    }`);

/* 3) 返回值带上时间线 */
const anchor3 = '    killed, mowed, breaks, fatal, mowerUse, placed,';
if (!src.includes(anchor3)) throw new Error('anchor3 missing');
src = src.replace(anchor3, anchor3 + '\n    TL: TL, dur: +t.toFixed(1),');

/* 4) 只砍掉尾部的批量报告段（batch 之后），保留 simulate 与它依赖的常量 */
const cut = src.indexOf('function batch(');
if (cut < 0) throw new Error('batch anchor missing');
src = src.slice(0, cut);
src += '\nmodule.exports = { simulate };\n';

/* 生成物必须落在 pvz_work/ 里，因为原脚本用相对 __dirname 找 pvz.js */
const tmp = path.join(__dirname, '..', 'pvz_work', '_probe_generated.js');
fs.writeFileSync(tmp, src, 'utf8');

/* require 时顶部的静态断言会刷 PASS，临时静音，别混进 JSON */
const log = console.log;
console.log = () => {};
let simulate;
try {
  ({ simulate } = require(tmp));
} finally {
  console.log = log;
}
const POOL = [
  ['shooter','shooter','shooter','shooter','shooter','shooter','shooter','wall'],
  ['shooter','shooter','shooter','shooter','shooter','shooter','wall','wall'],
  ['shooter','shooter','shooter','shooter','shooter','wall','wall','wall']
];
const START = ['shooter', 'wall'];

/* 跑 40 局会玩策略，取「存活最长且没失败」里的中位局，避免挑到极端 */
const runs = [];
for (let s = 1; s <= 40; s++) runs.push(simulate(s, 4, START.slice(), POOL, 'good'));
const ok = runs.filter(r => !r.fatal);
ok.sort((a, b) => a.dur - b.dur);
const mid = ok[Math.floor(ok.length / 2)];

const maxHp = Math.max(1, ...mid.TL.map(p => p.hp));
const beats = mid.TL.map(p => ({
  t: p.t,
  intensity: +(10 * p.hp / maxHp).toFixed(1),
  zombie: p.n, shooters: p.shooters, handled: p.handled
}));

console.log(JSON.stringify({
  note: '强度=僵尸总血量当量按全局峰值归一化到 0-10，只看曲线形状，不含主观标尺',
  seedRuns: runs.length, notFatal: ok.length,
  medianRun: { dur: mid.dur, killed: mid.killed, mowed: mid.mowed, breaks: mid.breaks, placed: mid.placed },
  beats: beats
}, null, 1));

fs.unlinkSync(tmp);
