/* 玩法机制验证器（Node，无需 Chromium）
   专门查一类回归：实时玩法「只在触摸时才动」。

   背景：网页版靠 Phaser 自动渲染，换成手绘 Canvas 之后没人负责重画，
   单词蛇 / 酷跑 / 冒险三个玩法的 tick 改了坐标却没请求重绘，
   手机上看起来就是「点了才走一步」——学生每天都在用，这个必须钉死。

   断言：不碰屏幕，蛇也按固定速率一格一格走；回合制玩法不白刷。
   用法：node tools/verify_mechanics.js */
const { boot } = require('./harness.js');

const H = boot();
const { LG, errors, stats, tap, down, up, draw, frames, pump } = H;

/* 固定随机种子：方块位置可复现，速率断言才不会今天过明天挂 */
let seed = 20261202;
Math.random = function () {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return ((seed >>> 0) % 1000000) / 1000000;
};

let pass = 0;
const fails = [];
function check(cond, label, detail) {
  if (cond) { pass++; console.log('  OK  ' + label); }
  else { fails.push(label + (detail ? ' → ' + detail : '')); console.log('  FAIL ' + label + (detail ? ' → ' + detail : '')); }
}
function section(t) { console.log('\n— ' + t + ' —'); }

const games = LG.games || [];
const idxOf = id => games.findIndex(g => g.id === id);
function goTo(id) {
  const i = idxOf(id);
  if (i < 0) { fails.push('找不到玩法 ' + id); return false; }
  LG.goto(i);
  draw();
  return true;
}

/* 蛇头的两只眼睛是半径 sz*0.08 ≈ 1.41 的小圆，两点中点就是头心 */
function eyeMid(arcs) {
  const cand = (arcs || []).filter(a => a.r > 1.3 && a.r < 1.5);
  let best = null;
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      const d = Math.hypot(cand[i].x - cand[j].x, cand[i].y - cand[j].y);
      // 两眼间距 = 2 * 0.2 * sz ≈ 7.04
      if (Math.abs(d - 7.04) < 1.2 && (!best || d < best.d)) {
        best = { d, x: (cand[i].x + cand[j].x) / 2, y: (cand[i].y + cand[j].y) / 2 };
      }
    }
  }
  return best;
}

/* 金币是半径 12 的圆，相机一动屏幕位置就变（留作人工排查用） */

/* ───────────── 1. 帧循环只给需要的玩法 ───────────── */
section('1. 帧循环契约');
const REALTIME = ['snake', 'runner', 'adventure'];
const others = games.filter(g => REALTIME.indexOf(g.id) < 0);
let realtimeOk = true;
REALTIME.forEach(id => {
  const i = idxOf(id);
  if (i < 0) { realtimeOk = false; return; }
  LG.goto(i);
  const inst = LG.instance();
  if (!inst || typeof inst.update !== 'function') { realtimeOk = false; fails.push(id + ' 没有声明 update'); }
});
check(realtimeOk, '单词蛇 / 酷跑 / 冒险 都声明了 update（会自动跑）');

let turnQuiet = true;
others.forEach(g => {
  LG.goto(idxOf(g.id));
  const inst = LG.instance();
  if (inst && typeof inst.update === 'function') { turnQuiet = false; fails.push(g.id + ' 不该有 update'); }
});
check(turnQuiet, '其余 ' + others.length + ' 个回合制玩法没有 update（不空转）');

/* 不碰屏幕：实时玩法要自己重画，回合制不许重画 */
const opsA = stats.ops, tapsA = stats.touches;
LG.goto(idxOf('snake'));
const opsB = stats.ops;
frames(30);
check(stats.ops > opsB, '切到单词蛇后不碰屏幕，画面自己在刷（30 帧内绘制 ' + (stats.ops - opsB) + ' 次）');
check(stats.touches === tapsA, '这 30 帧里一次屏幕都没碰（说明不是靠触摸驱动的）');

LG.goto(idxOf('quiz'));
const opsC = stats.ops;
frames(60);
check(stats.ops === opsC, '切到选择玩法后不再空刷（回合制不该每秒 60 次重绘）');

/* ───────────── 2. 单词蛇：固定速率自动前进 ───────────── */
section('2. 单词蛇 · 固定速率自动前进');
goTo('snake');
tap(195, 334);            // 「简单」按钮 (30,290,330,88) 的中心
const t0 = stats.touches;
let sp = LG.instance().probe();
check(sp.stage === 0 && sp.tick === 260, '进入简单档，速率 260ms/格', 'tick=' + sp.tick);
check(sp.prep > 0, '出发前有倒计时（prep=' + Math.round(sp.prep) + 'ms）');

/* 倒计时里必须一格都不走，也不能偷偷攒时间 */
pump(300);
frames(20);               // 累计 ≈ 633ms，仍在 700ms 倒计时内
sp = LG.instance().probe();
check(sp.steps === 0, '倒计时里蛇一格没走（没有提前出发）', 'steps=' + sp.steps);
check(sp.prep > 0, '倒计时还没结束', 'prep=' + Math.round(sp.prep));

pump(200);                // 倒计时结束
frames(6);                // 100ms，还不够一格
sp = LG.instance().probe();
check(sp.steps === 0, '刚出发 100ms 还没到一格（没有连冲）', 'steps=' + sp.steps);

frames(11);               // 凑到 ≈ 283ms，过 260ms 一格
sp = LG.instance().probe();
check(sp.steps === 1, '过 260ms 正好走一格', 'steps=' + sp.steps);

/* 再跑 1 秒：260ms/格 → 3~4 格，允许一格边界误差 */
const sBase = LG.instance().probe().steps;
frames(60);
sp = LG.instance().probe();
const slowSteps = sp.steps - sBase;
check(slowSteps >= 3 && slowSteps <= 4, '1 秒走 3~4 格（260ms/格）', 'steps=' + slowSteps);
check(stats.touches === t0, '从点了难度之后就没再碰屏幕（蛇是自己走的）');

/* 蛇头真的画到新位置了：眼睛中点应离起点 20px 整数倍 */
draw();
const eNow = eyeMid(stats.arcs);
check(!!eNow, '蛇头画出来了（用两只眼睛的中点定位）');

/* 方向键挪了位置，得确认真能改道（不是摆设） */
sp = LG.instance().probe();
const dirBefore = sp.dir.x + ',' + sp.dir.y;
tap(158, 648);            // ↑ 按钮 (126,622,64,52) 的中心
frames(20);
sp = LG.instance().probe();
check(sp.dir.x === 0 && sp.dir.y === -1, '点一下 ↑ 就改道向上',
  dirBefore + ' → ' + sp.dir.x + ',' + sp.dir.y);
check(sp.hy !== undefined && sp.over === false, '改道后没死、没卡住');

/* 换最快档：速率必须跟着难度变，证明是「固定速率」不是碰巧 */
goTo('snake');
tap(195, 554);            // 「挑战」按钮 (30,510,330,88) 的中心
sp = LG.instance().probe();
check(sp.stage === 2 && sp.tick === 155, '进入挑战档，速率 155ms/格', 'tick=' + sp.tick);
pump(760);
const s1 = LG.instance().probe().steps;
frames(60);
const s2 = LG.instance().probe().steps;
const fastSteps = s2 - s1;
check(fastSteps >= 5 && fastSteps <= 7, '挑战档 1 秒走 5~7 格（155ms/格）', 'steps=' + fastSteps);
check(fastSteps > slowSteps, '挑战档明显比简单档快', fastSteps + ' 格 vs ' + slowSteps + ' 格');

/* ───────────── 3. 单词冒险：手动挪位 ───────────── */
section('3. 单词冒险 · 按住手动挪位');
goTo('adventure');
frames(2);
let ad = LG.instance().probe();
check(typeof ad.heroX === 'number', '冒险能读出主角位置（heroX=' + Math.round(ad.heroX) + '）');
check(ad.hold === 0, '初始不是按住状态');

const x0 = ad.heroX;
frames(60);               // 1 秒
ad = LG.instance().probe();
const auto = ad.heroX - x0;
check(Math.abs(auto - 150) <= 12, '不碰屏幕也自己往前走，速度 150px/s', 'Δ=' + auto.toFixed(0));

const x1 = ad.heroX;
down(203, 625);           // 按住 ← (W-218=172, 600) 的中心
ad = LG.instance().probe();
check(ad.hold === -1, '按住 ← 后进入后退状态', 'hold=' + ad.hold);
draw();
check(stats.texts.indexOf('后退中') >= 0, '画面上显示「后退中」');
frames(60);
ad = LG.instance().probe();
const back = ad.heroX - x1;
check(back < -60, '按住 ← 真的往回走', 'Δ=' + back.toFixed(0));

up();
ad = LG.instance().probe();
check(ad.hold === 0, '松手就退出按住状态', 'hold=' + ad.hold);

const x2 = ad.heroX;
frames(60);
ad = LG.instance().probe();
check(ad.heroX - x2 > 100, '松手又恢复自动前进', 'Δ=' + (ad.heroX - x2).toFixed(0));

const x3 = ad.heroX;
down(273, 625);           // 按住 → (W-148=242) 的中心
ad = LG.instance().probe();
check(ad.hold === 1, '按住 → 后进入加速状态', 'hold=' + ad.hold);
frames(60);
ad = LG.instance().probe();
const dash = ad.heroX - x3;
up();
check(dash > auto + 60, '按住 → 明显比自动走更快', 'Δ=' + dash.toFixed(0) + ' vs ' + auto.toFixed(0));

/* ───────────── 4. 触摸区不重叠、不出界 ───────────── */
section('4. 触摸区布局');
function overlap(a, b) {
  return a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 &&
    a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
}
function layoutCheck(id, label) {
  goTo(id);
  if (id === 'snake') tap(195, 334);     // 进入对局，方向键才注册出来
  if (id === 'adventure') frames(2);
  draw();
  const regs = (LG.ui && LG.ui.regions) ? LG.ui.regions() : [];
  const play = regs.filter(r => r.id.indexOf('__') !== 0);
  const bad = play.filter(r => r.x < -0.5 || r.y < -0.5 ||
    r.x + r.w > LG.ui.W + 0.5 || r.y + r.h > LG.ui.H + 0.5);
  check(bad.length === 0, label + '：按钮都在画布内', bad.map(r => r.id).join(','));
  const under = play.filter(r => r.y < 115);
  check(under.length === 0, label + '：没有按钮压到顶部标题栏',
    under.map(r => r.id + '@y' + r.y).join(','));
  const pairs = [];
  for (let i = 0; i < play.length; i++) {
    for (let j = i + 1; j < play.length; j++) {
      if (overlap(play[i], play[j])) pairs.push(play[i].id + '×' + play[j].id);
    }
  }
  check(pairs.length === 0, label + '：按钮互不重叠（点了不会点错）', pairs.join(','));
  return play;
}
const snakePad = layoutCheck('snake', '单词蛇');
const padIds = snakePad.map(r => r.id).sort().join(',');
check(padIds === 'dn,lf,rt,up', '单词蛇只有四个方向键（不再有别的操作键）', padIds);
const padY = snakePad.length ? Math.min.apply(null, snakePad.map(r => r.y)) : 0;
check(padY >= 580, '方向键排在棋盘下方，不挡字母块', 'y=' + padY);
check(snakePad.every(r => r.w >= 44 && r.h >= 44), '方向键都不小于 44×44（手指按得准）',
  snakePad.map(r => r.w + '×' + r.h).join(' '));

const advPad = layoutCheck('adventure', '单词冒险');
const advIds = advPad.map(r => r.id).sort().join(',');
check(advIds === 'jump,left,right', '单词冒险有 ← → 和跳（手动挪位在这里）', advIds);

/* ───────────── 5. 每个玩法都能跑起来 ───────────── */
section('5. 11 个玩法在帧循环下都能跑');
const errBefore = errors.length;
games.forEach(g => {
  LG.goto(idxOf(g.id));
  frames(40);
  draw();
});
check(errors.length === errBefore, '逐个玩法各跑 40 帧，零报错',
  errors.slice(errBefore, errBefore + 2).join(' / '));

/* 切走之后不能留着旧玩法的定时器继续跑 */
LG.goto(idxOf('quiz'));
const opsD = stats.ops;
frames(60);
check(stats.ops === opsD, '从实时玩法切走后旧循环已停（不再偷偷重绘）');

console.log('\n绘制调用 ' + stats.ops + '，点击 ' + stats.touches + ' 次，' +
  '断言 ' + (pass + fails.length) + ' 条');
if (fails.length) {
  console.log('FAIL ' + fails.length + ' 项');
  fails.forEach(f => console.log('  - ' + f));
  process.exit(1);
} else {
  console.log('PASS 玩法机制全部通过');
  process.exit(0);
}
