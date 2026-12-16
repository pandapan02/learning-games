/* 玩法机制验证器（Node，无需 Chromium）
   专门查一类回归：实时玩法「只在触摸时才动」。

   背景：网页版靠 Phaser 自动渲染，换成手绘 Canvas 之后没人负责重画，
   单词蛇 / 酷跑 / 冒险三个玩法的 tick 改了坐标却没请求重绘，
   手机上看起来就是「点了才走一步」——学生每天都在用，这个必须钉死。

   断言：不碰屏幕，蛇也按固定速率一格一格走；回合制玩法不白刷。
   用法：node tools/verify_mechanics.js */
const { boot } = require('./harness.js');

const H = boot();
const { LG, errors, warnings, stats, tap, down, move, up, draw, frames, pump } = H;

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
const REALTIME = ['snake', 'runner', 'adventure', 'catch'];
const others = games.filter(g => REALTIME.indexOf(g.id) < 0);
let realtimeOk = true;
REALTIME.forEach(id => {
  const i = idxOf(id);
  if (i < 0) { realtimeOk = false; return; }
  LG.goto(i);
  const inst = LG.instance();
  if (!inst || typeof inst.update !== 'function') { realtimeOk = false; fails.push(id + ' 没有声明 update'); }
});
check(realtimeOk, '单词蛇 / 酷跑 / 冒险 / 接单词 都声明了 update（会自动跑）');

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

/* 滑屏转向 = 主操作（跟网页原版一致） */
sp = LG.instance().probe();
check(typeof LG.instance().onSwipeStart === 'function' && typeof LG.instance().onSwipeMove === 'function',
  '单词蛇声明了滑屏回调（onSwipeStart / onSwipeMove）');

function swipeSeg(x1, y1, x2, y2, steps) {        // 不抬手的一段滑动
  steps = steps || 4;
  for (let i = 1; i <= steps; i++) move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps);
}
const sw0 = sp.swipes;
down(195, 400);            // 按在棋盘中间（不在按钮上）
swipeSeg(195, 400, 195, 360);   // 向上 40px
sp = LG.instance().probe();
check(sp.swipes === sw0 + 1 && sp.queued === 1, '往上滑 40px 立刻排队一次改道', 'swipes+' + (sp.swipes - sw0) + ' queued=' + sp.queued);
frames(20);
sp = LG.instance().probe();
check(sp.dir.x === 0 && sp.dir.y === -1, '蛇真的转向上');

swipeSeg(195, 360, 235, 360);   // 不抬手，接着往右 40px
sp = LG.instance().probe();
check(sp.swipes === sw0 + 2 && sp.queued === 1, '不抬手连着滑第二次也认（起点已重置）', 'swipes+' + (sp.swipes - sw0));
frames(20);
sp = LG.instance().probe();
check(sp.dir.x === 1 && sp.dir.y === 0, '蛇接着转向右');
up();
check(LG.instance().probe().over === false, '滑动结束抬手，不触发任何点击');

/* 斜着滑：哪一轴位移大算哪一轴 */
swipeSeg(235, 360, 275, 375, 3); up();      // dx=40 dy=15 → 横向（已经朝右，turn 会忽略同向）
sp = LG.instance().probe();
const sw1 = sp.swipes;
down(300, 400); swipeSeg(300, 400, 315, 440, 3); up();     // dx=15 dy=40 → 纵向向下
sp = LG.instance().probe();
check(sp.swipes === sw1 + 1 && sp.queued === 1, '斜着滑按位移大的轴算（这次算向下）', 'queued=' + sp.queued);

/* 小抖动不算滑动 */
const sw2 = sp.swipes;
down(195, 400); swipeSeg(195, 400, 195, 390, 2); up();
check(LG.instance().probe().swipes === sw2, '只动 10px 不算滑动');

/* 从备用键上起手滑：按滑动算，不触发那个键 */
frames(20);
sp = LG.instance().probe();
const sw3 = sp.swipes, q3 = sp.queued;
down(158, 648);            // 按在 ↑ 备用键上
swipeSeg(158, 648, 118, 648, 2);   // 往左滑 40px（只跨过一次 24px 门槛）
sp = LG.instance().probe();
check(sp.swipes === sw3 + 1 && sp.queued === q3 + 1, '从按钮上起手滑动 → 当滑动，不当点按钮');
up();
frames(20);
sp = LG.instance().probe();
check(sp.dir.x === -1 && sp.dir.y === 0, '结果是真的向左（不是向上）');

/* 备用键仍然是备用的点法：按住不动、抬手才算点 */
down(158, 648); move(158, 644); up();    // 抖 4px 后抬手
sp = LG.instance().probe();
check(sp.queued === 1, '备用键没滑动就抬手 → 仍然算点击', 'queued=' + sp.queued);
frames(20);
sp = LG.instance().probe();
check(sp.dir.x === 0 && sp.dir.y === -1, '备用键把蛇转向上');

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
section('5. 全部玩法在帧循环下都能跑');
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

/* ───────────── 6. Kenney 素材：有图贴图，没图兜底 ───────────── */
section('6. 素材');
const st = LG.assets.stats();
check(st.total === 13 && st.loaded === 13, '13 张素材全部加载完成', JSON.stringify(st));

function imgsThisFrame() { return (stats.images || []).map(i => i.key); }
goTo('runner'); frames(3); draw();
let ik = imgsThisFrame();
check(ik.indexOf('ground') >= 0, '酷跑：地面贴了草地砖');
check(ik.some(k => /^bunny(Walk|Jump)/.test(k || '')), '酷跑：主角用的是小兔贴图', ik.join(','));
check(ik.some(k => /^grass|^mushroom/.test(k || '')), '酷跑：路边有草丛 / 蘑菇装饰');
check(!stats.arcs.some(a => a.r === -1), '酷跑：有图时不再画「圆身两耳」的兜底形状');

goTo('adventure'); frames(2); draw();
ik = imgsThisFrame();
check(ik.indexOf('coin') >= 0, '冒险：金币贴图');
check(ik.indexOf('ground') >= 0 && ik.some(k => /^bunny(Walk|Stand)/.test(k || '')), '冒险：地面砖 + 小兔主角', ik.join(','));
check(!stats.arcs.some(a => Math.abs(a.r - 12) < 0.01), '冒险：有图时金币不再画圆圈兜底');

/* 点「跳」→ 腾空 → 必须切到跳跃帧 */
tap(343, 625);          // 「跳」按钮 (W-78,600,62,50) 的中心
frames(2);
check(LG.instance().probe().heroY < 680, '点跳之后主角腾空');
draw();
check(imgsThisFrame().indexOf('bunnyJump') >= 0, '腾空时贴的是跳跃帧', imgsThisFrame().join(','));

/* 贴图不许出画布（左右两侧允许半块地砖） */
const outSide = stats.images.filter(i => i.x + i.w < -210 || i.x > LG.ui.W + 60 || i.y < 115 || i.y + i.h > LG.ui.H);
check(outSide.length === 0, '冒险：贴图没有跑出画面 / 压到标题栏', outSide.map(i => i.key + '@' + Math.round(i.x)).join(','));

/* 环境没有 createImage（或全挂）：必须退回手绘，且零报错 */
const N = boot({ noImages: true });
const nlg = N.sandbox.LG;
check(nlg.assets.stats().failed === 13, '没有 createImage 时 13 张全部标记失败（不反复重试）');
nlg.goto(idxOf('runner')); N.frames(3); N.draw();
check(N.stats.ops > 0 && N.errors.length === 0, '没图也照常绘制、零报错', N.errors[0]);
check(N.stats.arcs.some(a => a.r === -1) && N.stats.images.length === 0, '没图时退回手绘小兔（不再贴图）');
check(N.warnings.length === 1 && /13\/13/.test(N.warnings[0]), '只记一条 warn 说明退回手绘，不当成报错', N.warnings.join(' | '));

/* 沙箱自检：console.error 必须真能被抓到（以前是漏的） */
const errProbe = N.sandbox.console;
const errBefore2 = N.errors.length;
errProbe.error('probe-123');
check(N.errors.length === errBefore2 + 1, '沙箱自检：console.error 能被抓到', N.errors[N.errors.length - 1]);

/* 单张挂掉：只有那张退回手绘，其余正常 */
const P = boot({ failImages: ['coin'] });
const plg = P.sandbox.LG;
plg.goto(idxOf('adventure')); P.frames(2); P.draw();
check(plg.assets.has('coin') === false && plg.assets.has('bunnyWalk1'), '金币挂了、小兔还在');
check(P.stats.arcs.some(a => Math.abs(a.r - 12) < 0.01) && P.stats.images.some(i => /^bunny/.test(i.key || '')),
  '只有金币退回圆圈，小兔照贴', P.errors[0]);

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
