/* PVZ 验证：静态规则 + 全对模拟（开局只有坚果，射手靠答题到账）。
   要守住三条：
     1. 一命通：同一路第二次被突破就输，所以全对时必须几乎不靠保底
     2. 三波递增仍然成立
     3. 全对（每道题都答对、卡都种下去）能通关
*/
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const js = fs.readFileSync(path.join(DIR, 'pvz.js'), 'utf8');
const html = fs.readFileSync(path.join(DIR, 'pvz.html'), 'utf8');

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name); }
}

/* ── 静态规则 ── */
ok('没有完整拼词分支', !/qtype\s*===\s*'spell'/.test(js) && !/typed\s*\+=/.test(js) && !/id="pvSpell"/.test(js));
ok('有跳过按钮', js.includes('不会做，跳过'));
ok('无题目计时', js.includes('无题目计时') && html.includes('不设'));
ok('三波每波 5 只', /WAVE_SIZE\s*=\s*5/.test(js) && (js.match(/label:/g) || []).length === 3);
ok('通关数按波次计算', /WIN_KILL\s*=\s*WAVE_SIZE\s*\*\s*WAVES\.length/.test(js));
ok('僵尸逐波加血', /hp:\s*5/.test(js) && /hp:\s*8/.test(js) && /hp:\s*12/.test(js));
ok('僵尸逐波加速', /speed:\s*\.24/.test(js) && /speed:\s*\.30/.test(js) && /speed:\s*\.36/.test(js));
ok('僵尸逐波加密', /spawn:\s*4\.2/.test(js) && /spawn:\s*3\.6/.test(js) && /spawn:\s*3\.0/.test(js));
ok('出怪间隔按当前波次', /waveInfo\(\)\.spawn/.test(js));
ok('僵尸速度按自身波次', /zz\.speed/.test(js));
ok('射手射程 2.8 格', /RANGE\s*=\s*2\.8/.test(js));
ok('射手随波次加速', /SHOOTER_CD\s*=\s*\[1\.1,\s*\.95,\s*\.80\]/.test(js));
ok('僵尸从场内进场', /x:\s*COLS\s*-\s*\.15/.test(js));
ok('同路排队不叠图（Z_GAP 用在 placeZombie）',
  /var Z_GAP\s*=\s*1\.1/.test(js) &&
  /function placeZombie\(z\)[\s\S]{0,400}Z_GAP/.test(js) &&
  /z\.el\.style\.left = cx/.test(js));
ok('题型三种', ['choice', 'reverse', 'cloze'].every(t => js.includes("'" + t + "'")));

/* ── 移动端防护 + 验收钩子 + 刷怪节奏（第八轮）── */
ok('移动端五项防护（作用在玩法根元素）',
  /touchAction\s*=\s*'none'/.test(js) && /webkitTouchCallout/.test(js) &&
  /overscrollBehavior/.test(js) && /touch-action:none/.test(html));
ok('验收钩子 __pvzQA.errors / __pvzQA.stats（不撞试玩壳的 __pvz 调试口）',
  /window\.__pvzQA = window\.__pvzQA \|\|/.test(js) && /HOOK\.errors\.push/.test(js) &&
  /HOOK\.stats = \{/.test(js) && !/window\.__pvz\s*=/.test(js));
ok('场上清空 1.4 秒内必出下一只（治波间空档）',
  /zombies\.length \? waveInfo\(\)\.spawn : 1\.4/.test(js));
ok('首只僵尸提前进场（spawnTimer 初始为 0）', /var breaks = 0, killed = 0, spawnTimer = 0/.test(js));
ok('帧循环错误进钩子不静默', /hookErr\('frame', e\)/.test(js) && /frameBody\(ts\)/.test(js));

/* ── 开局与出货权重 ── */
ok('开局一射手一坚果（先能反抗）', /belt\s*=\s*\['shooter',\s*'wall'\]/.test(js));
ok('出货权重按波次移动', /POOL_BY_WAVE\s*=\s*\[/.test(js) && /POOL_BY_WAVE\[waveIndex\(\)\]/.test(js));
ok('第一档几乎全射手（7:1）',
  /'shooter',\s*'shooter',\s*'shooter',\s*'shooter',\s*'shooter',\s*'shooter',\s*'shooter',\s*'wall'/.test(js));
ok('第三档坚果变多（5:3）',
  /'shooter',\s*'shooter',\s*'shooter',\s*'shooter',\s*'shooter',\s*'wall',\s*'wall',\s*'wall'/.test(js));
ok('每路一台保底', /mowers\s*=\s*\[true,\s*true,\s*true\]/.test(js));
ok('保底清空整条路', /function mowLane\(lane, laneNo\)/.test(js) && /zombies\[i\]\.lane !== lane/.test(js));
ok('保底用光后同路再突破即输', /保底已经用掉，僵尸进屋/.test(js) && /fatalLane = laneNo/.test(js));
ok('不再用全局 3 次突破判负', !/breaks >= MAXBREAK/.test(js));
ok('保底清掉的计入处理数', /return killed \+ mowed/.test(js) && /handled\(\) >= WIN_KILL/.test(js));
ok('出怪闸门也用处理数', /handled\(\) \+ zombies\.length < WIN_KILL/.test(js));
ok('统计条显示每路保底', /mowerDots\(\)/.test(js) && /保底 /.test(js));
ok('结算报保底用量', /保底清掉/.test(js) && /路割草机/.test(js));
ok('probe 暴露保底状态', /mowers: mowers\.slice\(\)/.test(js) && /mowed: mowed/.test(js));
ok('重开复位保底', /mowers = \[true, true, true\]; mowed = 0; fatalLane = 0/.test(js));

/* ── 阶段二：音效换 SfxKit + 草地底图 + 僵尸与格线对齐 ── */
ok('音效交给 SfxKit，本文件不再自己振荡',
  /window\.SfxKit/.test(js) && !/createOscillator/.test(js) && !/exponentialRampToValueAtTime/.test(js));
ok('SfxKit 缺失时静音但不影响玩法', /var noop = function/.test(js));
ok('八个音效名与 SfxKit 对得上',
  ['card', 'plant', 'shoot', 'hit', 'wrong', 'win', 'mow', 'lose']
    .every(n => js.includes("K.play('" + n + "')")));
ok('场地尺寸实时跟（ResizeObserver + clientWidth）',
  /ResizeObserver/.test(js) && /elField\.clientWidth/.test(js) && !/getBoundingClientRect/.test(js));
ok('无 ResizeObserver 时每帧兜底', /if \(!ro\) measure\(\)/.test(js));
ok('僵尸尺寸跟格子走（像素图按原比例 .78/.94）',
   /z\.el\.style\.width = \(ch \* \.78\)/.test(js) &&
   /z\.el\.style\.height = \(ch \* \.94\)/.test(js));
ok('草地铺 dsh 底图', /assets\/grass\.svg/.test(js) && /backgroundSize = '64px 64px'/.test(js));
ok('页面先加载 audio.js 再加载玩法',
  html.indexOf('./audio.js') > 0 && html.indexOf('./audio.js') < html.indexOf('./pvz.js'));
ok('草地 SVG 已就位且不超过 4KB',
  fs.existsSync(path.join(DIR, 'assets', 'grass.svg')) &&
  fs.statSync(path.join(DIR, 'assets', 'grass.svg')).size <= 4096);

/* ── 阶段一仍有：答错补偿 + 结算归因 ── */
ok('答错/跳过后排一次提示', /hintQueued = true/.test(js));
ok('三种题型都接提示', (js.match(/applyHintIfAny\(/g) || []).length === 4);
ok('提示只划掉一个错项', /cands\[Math\.random\(\) \* cands\.length \| 0\]/.test(js));
ok('提示不直接给答案', js.includes('line-through') && !/pick\.textContent\s*=/.test(js));
ok('结算报漏词', js.includes("'漏了 '") && js.includes('没记住的词'));
ok('结算报突破波次', js.includes('波被突破'));
ok('结算报被挤掉的卡', js.includes('被挤掉'));
ok('通关也列错词', js.includes('这局你认错了'));
ok('probe 暴露归因字段', /breakWaves: breakWaves\.slice\(\)/.test(js) && /dropped: dropped/.test(js));
ok('页面说明一命通', html.includes('一命通') && html.includes('每路一台保底'));
ok('页面说明开局一攻一守', html.includes('开局给一张射手 + 一张坚果'));

/* ── 真码测试：把 applyHintIfAny 抽出来，在假 DOM 上跑 ── */
function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return null;
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return null;
}
const hintSrc = extractFn(js, 'applyHintIfAny');
ok('抽到 applyHintIfAny 源码', !!hintSrc);

function hintRunner(initial) {
  const factory = new Function('elTip',
    'var hintQueued = ' + initial + ';\n' + hintSrc +
    '\nreturn function (box) { applyHintIfAny(box); return hintQueued; };');
  const tip = { textContent: '看词选义', style: {} };
  return { call: factory(tip), tip };
}
function fakeBox(flags) {
  return {
    children: flags.map(f => ({
      dataset: { ok: f }, style: { textDecoration: '' }, textContent: 'opt',
      onclick: function () {}
    }))
  };
}

let hintBad = 0, hintTipOk = 0;
for (let s = 1; s <= 200; s++) {
  const flags = ['1', '0', '0', '0'].sort((a, b) => ((s * 9301 + 49297) % 233280) / 233280 - .5);
  const box = fakeBox(flags);
  const r = hintRunner('true');
  const left = r.call(box);

  const struck = box.children.filter(c => c.dataset.ok === '9');
  const struckCorrect = box.children.filter(c => c.dataset.ok === '1' && c.style.textDecoration === 'line-through');
  const stillClickable = box.children.filter(c => c.dataset.ok !== '9' && c.onclick).length;

  if (struck.length !== 1) hintBad++;
  if (struckCorrect.length !== 0) hintBad++;
  if (stillClickable !== 3) hintBad++;
  if (left !== false) hintBad++;
  if (r.tip.textContent.includes('划掉一个错项')) hintTipOk++;

  r.call(box);
  if (box.children.filter(c => c.dataset.ok === '9').length !== 1) hintBad++;
}
ok('200 次乱序：每次正好划掉 1 个错项', hintBad === 0);
ok('200 次乱序：正确项一次都没被划掉', hintBad === 0);
ok('提示条每次都有说明', hintTipOk === 200);

const noHint = hintRunner('false');
const boxNoHint = fakeBox(['1', '0', '0', '0']);
noHint.call(boxNoHint);
ok('没有待用提示时不动选项', boxNoHint.children.every(c => c.dataset.ok !== '9' && !c.style.textDecoration));

/* ══════════ 全对模拟：开局两株坚果，射手每 N 秒到账一张 ══════════ */
const LANES = 3, COLS = 5;
const WAVE_SIZE = 5;
const WAVES = [
  { hp: 5, speed: .24, spawn: 4.2 },
  { hp: 8, speed: .30, spawn: 3.6 },
  { hp: 12, speed: .36, spawn: 3.0 }
];
const WIN_KILL = WAVE_SIZE * WAVES.length;
const SHOOTER_CD = [1.1, .95, .80], PEA_SPEED = 3.2, RANGE = 2.8, DT = 1 / 60;
const PHP = { shooter: 3, wall: 8 };
const BELT_MAX = 4, EAT = 1.5;

function rngOf(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function simulate(seed, answerGap, startBelt, pool, strategy) {
  const rnd = rngOf(seed);
  const grid = Array.from({ length: LANES }, () => new Array(COLS).fill(null));
  const cds = Array.from({ length: LANES }, () => new Array(COLS).fill(0));
  let belt = startBelt.slice();
  let zombies = [], peas = [];
  let killed = 0, mowed = 0, breaks = 0, fatal = 0, mowerUse = 0;
  const mowers = [true, true, true];
  let spawnTimer = 0, t = 0, nextCard = answerGap, placed = 0, lastLane = -1;
  const handled = () => killed + mowed;
  const wave = () => Math.min(WAVES.length - 1, Math.floor(handled() / WAVE_SIZE));

  function put(r, c, type) { grid[r][c] = { type, hp: PHP[type] }; cds[r][c] = 0; placed++; }

  /* 会玩的玩家：墙放最前排挡，射手放后排，优先补没有射手的那一路。
     random 则是"随手种"：根本不看哪一路缺人，有空位就放——
     用来量「决策值多少钱」，这正是这个玩法要考的东西。 */
  function placeAI() {
    while (belt.length) {
      const type = belt[0];
      if (strategy === 'random') {
        const empty = [];
        for (let r = 0; r < LANES; r++) for (let c = 0; c < COLS; c++) if (!grid[r][c]) empty.push([r, c]);
        if (!empty.length) { belt.shift(); continue; }
        const pick = empty[rnd() * empty.length | 0];
        put(pick[0], pick[1], type);
        belt.shift();
        continue;
      }
      let lane = 0, least = Infinity;
      for (let r = 0; r < LANES; r++) {
        const n = grid[r].filter(p => p && p.type === type).length;
        const nOther = grid[r].filter(p => p && p.type !== type).length;
        const score = n * 10 + nOther;
        if (score < least) { least = score; lane = r; }
      }
      const order = type === 'wall' ? [4, 3, 2] : [2, 1, 3, 0];
      let done = false;
      for (const c of order) {
        if (!grid[lane][c]) { put(lane, c, type); done = true; break; }
      }
      if (!done) {
        for (let r = 0; r < LANES && !done; r++) {
          for (let c = 0; c < COLS; c++) {
            if (!grid[r][c]) { put(r, c, type); done = true; break; }
          }
        }
      }
      belt.shift();
      if (!done) break;
    }
  }

  placeAI();   /* 开局两张坚果立刻种下 */

  while (handled() < WIN_KILL && !fatal && t < 240) {
    t += DT;

    if (t >= nextCard) {
      const usePool = Array.isArray(pool[0]) ? pool[Math.min(pool.length - 1, Math.floor(handled() / WAVE_SIZE))] : pool;
      belt.push(usePool[rnd() * usePool.length | 0]);
      if (belt.length > BELT_MAX) belt.shift();
      nextCard += answerGap;
      placeAI();
    }

    const w = wave();

    spawnTimer += DT;
    /* 跟 pvz.js 一致：场上清空时 1.4 秒内必出下一只（首只也走这条） */
    const gap = zombies.length ? WAVES[w].spawn : 1.4;
    if (spawnTimer >= gap && handled() + zombies.length < WIN_KILL) {
      spawnTimer = 0;
      let lane = rnd() * LANES | 0;
      /* 跟游戏一致：连续两只不出在同一路 */
      while (lane === lastLane) lane = rnd() * LANES | 0;
      lastLane = lane;
      zombies.push({ lane: lane, x: COLS - .15, hp: WAVES[w].hp, speed: WAVES[w].speed });
    }

    for (let r = 0; r < LANES; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = grid[r][c];
        if (!p || p.type !== 'shooter') continue;
        cds[r][c] -= DT;
        if (cds[r][c] <= 0 && zombies.some(z => z.lane === r && z.x > c && z.x <= c + RANGE)) {
          peas.push({ lane: r, x: c + .5 });
          cds[r][c] = SHOOTER_CD[w];
        }
      }
    }

    for (let i = peas.length - 1; i >= 0; i--) {
      const pea = peas[i];
      pea.x += DT * PEA_SPEED;
      let hit = -1;
      for (let j = 0; j < zombies.length; j++) {
        if (zombies[j].lane === pea.lane && Math.abs(zombies[j].x - pea.x) < .45) { hit = j; break; }
      }
      if (hit >= 0) {
        zombies[hit].hp--;
        if (zombies[hit].hp <= 0) { zombies.splice(hit, 1); killed++; }
        peas.splice(i, 1);
      } else if (pea.x > COLS + 1) {
        peas.splice(i, 1);
      }
    }

    let justMowed = false;
    for (let k = zombies.length - 1; k >= 0; k--) {
      const z = zombies[k];
      const col = Math.floor(z.x);
      const p = (col >= 0 && col < COLS) ? grid[z.lane][col] : null;
      if (p) {
        p.hp -= DT * EAT;
        if (p.hp <= 0) grid[z.lane][col] = null;
      } else {
        z.x -= DT * z.speed;
        // 同路排队：跟 pvz.js placeZombie 一致，后一只不贴前一只 1.1 格
        for (let q = 0; q < zombies.length; q++) {
          const o = zombies[q];
          if (o === z || o.lane !== z.lane) continue;
          if (o.x < z.x && z.x - o.x < 1.1) { z.x = o.x + 1.1; break; }
        }
      }
      if (z.x < -.3) {
        breaks++;
        if (mowers[z.lane]) {
          mowers[z.lane] = false;
          mowerUse++;
          for (let i = zombies.length - 1; i >= 0; i--) {
            if (zombies[i].lane === z.lane) { zombies.splice(i, 1); mowed++; }
          }
          justMowed = true;
          break;
        }
        fatal = 1;
        break;
      }
    }
    if (justMowed && handled() >= WIN_KILL) break;
  }

  return {
    win: handled() >= WIN_KILL && !fatal,
    killed, mowed, breaks, fatal, mowerUse, placed,
    t: +t.toFixed(1)
  };
}

function batch(answerGap, startBelt, pool, strategy) {
  const runs = [];
  for (let seed = 1; seed <= 200; seed++) runs.push(simulate(seed, answerGap, startBelt, pool, strategy || 'good'));
  const wins = runs.filter(r => r.win).length;
  const longest = runs.reduce((a, b) => (b.t > a.t ? b : a), runs[0]);
  const worst = runs.reduce((a, b) => (b.mowed > a.mowed ? b : a), runs[0]);
  const zeroMower = runs.filter(r => r.mowerUse === 0).length;
  return { runs, wins, longest, worst, zeroMower };
}

const P71 = ['shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'wall'];
const P31 = ['shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'wall', 'wall'];
const P53 = ['shooter', 'shooter', 'shooter', 'shooter', 'shooter', 'wall', 'wall', 'wall'];
const POOLW = [P71, P31, P53];
const START = ['shooter', 'wall'];

/* 验收口径（刘老师 2026-12-04 定）：不要求"必赢"，要求"有赢的几率"，
   而且赢不赢主要看人的决策——所以既量会玩的胜率，也量乱种的胜率，看差多少。
   出货权重用线上的按波次三档（7:1 → 3:1 → 5:3），开局一射手一坚果。 */
const pct = r => Math.round(r.wins / 2);
const good4 = batch(4, START, POOLW, 'good');
const good5 = batch(5, START, POOLW, 'good');
const good6 = batch(6, START, POOLW, 'good');
const rand4 = batch(4, START, POOLW, 'random');
const rand6 = batch(6, START, POOLW, 'random');

ok('会玩 + 4 秒/张：胜率 ≥ 90%（不要求必赢）', good4.wins >= 180, pct(good4) + '%');
ok('会玩 + 5 秒/张：仍有赢面 ≥ 80%', good5.wins >= 160, pct(good5) + '%');
ok('会玩 + 6 秒/张：仍有赢面 ≥ 80%', good6.wins >= 160, pct(good6) + '%');
ok('答得慢会更吃力（6 秒档零保底局更少）', good6.zeroMower < good4.zeroMower,
  good4.zeroMower + ' → ' + good6.zeroMower);
ok('随手乱种在 4 秒档明显吃亏（≤ 80%）', rand4.wins <= 160, pct(rand4) + '%');
ok('4 秒档：会玩比乱种高 ≥ 20 个百分点', good4.wins - rand4.wins >= 40,
  pct(good4) + '% vs ' + pct(rand4) + '%');
ok('6 秒档：决策权重更大，差距 ≥ 40 个百分点', good6.wins - rand6.wins >= 80,
  pct(good6) + '% vs ' + pct(rand6) + '%');
ok('通关时长合理（<180 秒）',
  Math.max(good4.longest.t, good5.longest.t, good6.longest.t) < 180);

const cases = [
  ['会玩 · 4 秒/张', good4],
  ['会玩 · 5 秒/张', good5],
  ['会玩 · 6 秒/张', good6],
  ['乱种 · 4 秒/张', rand4],
  ['乱种 · 6 秒/张', rand6]
];

console.log('\n胜率（每档 200 局随机僵尸路线；开局一射手一坚果，出货权重随波次）');
for (const [label, r] of cases) {
  console.log('  ' + label.padEnd(14),
    ('胜 ' + pct(r) + '%').padStart(7),
    ' 零保底', String(r.zeroMower).padStart(3),
    ' 最长', r.longest.t + 's');
}
console.log('\n汇总 { pass:', pass, 'fail:', fail, '}');
process.exit(fail ? 1 : 0);
