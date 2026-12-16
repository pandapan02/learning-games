/* 第二轮新增回归：大厅 20 玩法布局、统一美术层与音效层、5 个新玩法（猜词 / 短语工坊 / 接单词 / 圈地 / 词了个词）。
   全部用真实触摸坐标（ui.regions() 中心或 probe 坐标）点击，不直接调内部函数。 */
const { boot } = require('./harness.js');
const H = boot({});
const { LG, errors, stats, tap, draw, pump, frames } = H;
let pass = 0; const fails = [];
const ok = (v, s, d) => { console.log((v ? '  OK  ' : '  FAIL ') + s + (v || !d ? '' : ' → ' + d)); v ? pass++ : fails.push(s); };
const id = k => LG.games.findIndex(g => g.id === k);
const go = k => { LG.goto(id(k)); draw(); };
const point = (x, y) => { const o = LG.ui.offset(), s = LG.ui.scale(); tap(o.x + x * s, o.y + y * s); };
const reg = rid => LG.ui.regions().filter(r => r.id === rid);
const hit = rid => {
  const r = reg(rid)[0];
  if (!r) { fails.push('找不到可点区域 ' + rid); return false; }
  point(r.x + r.w / 2, r.y + r.h / 2); draw();
  return true;
};
const probe = () => LG.instance().probe();
const overlap = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
function layoutOk(label) {
  const regs = LG.ui.regions().filter(r => r.id.indexOf('__') !== 0);
  const bad = regs.filter(r => r.x < -0.5 || r.y < 100 || r.x + r.w > LG.ui.W + 0.5 || r.y + r.h > LG.ui.H + 0.5);
  ok(bad.length === 0, label + '：可点区域都在画布内且不压顶部标题栏', bad.map(r => r.id).join(','));
  const pairs = [];
  for (let i = 0; i < regs.length; i++) for (let j = i + 1; j < regs.length; j++) if (overlap(regs[i], regs[j])) pairs.push(regs[i].id + '×' + regs[j].id);
  ok(pairs.length === 0, label + '：可点区域互不重叠', pairs.join(','));
}

console.log('=== 1. 大厅、美术层、音效层 ===');
ok(LG.games.length === 20, '注册玩法 20 个（网页 25 种中的 19 种 + 错词复练）', LG.games.length);
ok(['wordle', 'phrase', 'catch', 'quandi', 'stack'].every(k => id(k) >= 0), '五个新玩法都已注册');
ok(!!(LG.art && LG.art.panda && LG.art.scene && LG.art.icon && LG.art.panel), '统一美术层 LG.art 就绪');
ok(LG.grove.panda === LG.art.panda && LG.grove.action === LG.art.action, '旧调用入口 LG.grove 指向统一美术层');
ok(!!(LG.sfx && typeof LG.sfx.play === 'function'), '音效层 LG.sfx 就绪');
LG.goto(-1); draw();
layoutOk('大厅·认一认');
const g0 = LG.ui.regions().filter(r => r.id.indexOf('go:') === 0).length;
ok(g0 === 8, '首屏：六张认一认卡片 + 每日五词 + 错词复练 = 8 个入口', g0);
point(195, 375); draw(); layoutOk('大厅·玩一局');
const g1 = LG.ui.regions().filter(r => r.id.indexOf('go:') === 0).map(r => r.id);
ok(g1.length === 10 && g1.includes('go:catch') && g1.includes('go:quandi') && g1.includes('go:stack'), '玩一局分组：8 张卡 + 2 个快捷入口');
point(315, 375); draw(); layoutOk('大厅·拼一拼');
const g2 = LG.ui.regions().filter(r => r.id.indexOf('go:') === 0).map(r => r.id);
ok(g2.length === 7 && g2.includes('go:phrase') && g2.includes('go:wordle'), '拼一拼分组：5 张卡 + 2 个快捷入口');
ok(LG.ui.regions().filter(r => r.id.indexOf('go:') === 0).every(r => LG.games.some(g => 'go:' + g.id === r.id)), '大厅没有失效入口');
stats.audio.length = 0; pump(100);
point(195, 375); draw(); pump(100); point(287, 614); draw();
ok(probe() && typeof probe().timeLeft === 'number', '点玩一局里的「接单词」卡片能直接进入玩法');
ok(stats.audio.some(a => /click\.mp3$/.test(a)), '点大厅卡片触发了点击音效', stats.audio.join(','));
LG.goto(-1); draw();

console.log('\n=== 2. 猜词 wordle ===');
go('wordle');
let p = probe();
ok(p.words.length === 3 && p.answer.length === 5 && p.row === 0 && p.col === 0, '开局 3 个五字母词、6 行空格子');
const inst = LG.instance();
ok(JSON.stringify(inst.evaluate('BOBBY', 'ABBEY')) === JSON.stringify(['present', 'absent', 'correct', 'absent', 'correct']),
  '重复字母两遍扫描：BOBBY 猜 ABBEY → 黄灰绿灰绿', JSON.stringify(inst.evaluate('BOBBY', 'ABBEY')));
ok(JSON.stringify(inst.evaluate('APPLE', 'PAPER')) === JSON.stringify(['present', 'present', 'correct', 'absent', 'present']),
  'APPLE 猜 PAPER 的重复 P 不会多标黄', JSON.stringify(inst.evaluate('APPLE', 'PAPER')));
layoutOk('猜词');
['Z', 'Z', 'Z', 'Z', 'Z'].forEach(ch => hit('key:' + ch));
hit('key:ENTER');
p = probe();
ok(p.row === 1 && p.col === 0 && p.states[0].every(s => s === 'absent'), '猜 ZZZZZ 全灰，行号前进');
ok(p.keyState.Z === 'absent', '键盘 Z 染成灰');
['Q', 'Q', 'Q', 'Q', 'Q'].forEach(ch => hit('key:' + ch));
hit('key:ENTER');
p = probe();
ok(p.row === 2 && stats.texts.some(t => t.indexOf('提示：') === 0), '猜两次不中后给出中文提示', stats.texts.filter(t => t.indexOf('提示') >= 0).join('|'));
stats.audio.length = 0;
for (const ch of p.answer.toUpperCase()) hit('key:' + ch);
hit('key:ENTER');
p = probe();
ok(p.locked && p.wins === 1 && p.states[p.row].every(s => s === 'correct'), '猜中答案：整行变绿、记 1 胜');
ok(stats.audio.some(a => /correct\.mp3$/.test(a)), '猜中触发答对音效');
pump(1400); draw();
p = probe();
ok(p.wi === 1 && p.row === 0 && !p.locked, '1.3 秒后自动进入下一个词');
for (let w = 1; w < 3; w++) {
  p = probe();
  for (const ch of p.answer.toUpperCase()) hit('key:' + ch);
  hit('key:ENTER');
  pump(1400); draw();
}
p = probe();
ok(p.over && p.wins === 3, '三个词全部猜中后结算');
ok(stats.texts.includes('猜词完成') && reg('__again').length === 1 && reg('__home').length === 1, '结算页有成绩、再来一局、返回大厅');
ok(!!H.storage['wx_lg_history'], '猜词完成写入对局历史');
hit('__again');
ok(!probe().over && probe().wins === 0 && probe().wi === 0, '再来一局重置进度');

console.log('\n=== 3. 短语工坊 phrase ===');
go('phrase');
p = probe();
const wordsOf = s => s.split(/\s+/);
ok(p.n === 8 && p.blocks.length === wordsOf(p.cur.n).length + 1 && new Set(p.blocks.map(b => b.w)).size === p.blocks.length,
  '每题词块 = 短语单词 + 1 个不重复的干扰词', p.blocks.map(b => b.w).join(','));
layoutOk('短语工坊');
function pickPhraseInOrder(seq) {
  for (const w of seq) {
    const cur = probe();
    const k = cur.blocks.findIndex((b, i) => b.w === w && !b.used);
    if (k < 0) { fails.push('找不到词块 ' + w); return; }
    hit('blk:' + k);
  }
}
pickPhraseInOrder(wordsOf(p.cur.n));
p = probe();
ok(p.checked && p.checkedOk && p.score === 10 && p.i === 1, '按正确顺序拼完：判对、加 10 分');
ok(stats.texts.some(t => t.indexOf('✓ ') === 0), '反馈行显示正确短语');
pump(1000); draw();
p = probe();
ok(!p.checked && p.i === 1 && p.score === 10, '0.95 秒后自动出下一条');
pickPhraseInOrder(wordsOf(p.cur.n).slice().reverse());
p = probe();
ok(p.checked && !p.checkedOk && p.score === 10 && p.i === 2, '顺序拼错：判错、不加分');
pump(1800); draw();
p = probe();
pickPhraseInOrder([wordsOf(p.cur.n)[0]]);
ok(probe().picked.length === 1, '点词块进入「你拼的」');
hit('del');
ok(probe().picked.length === 0 && probe().blocks.every(b => !b.used), '「删一个」撤回已选词块');
hit('skip');
p = probe();
ok(p.i === 3 && !p.checked, '「跳过」记一次作答并换下一条');
let guard = 0;
while (!probe().over && guard++ < 20) {
  p = probe();
  if (p.checked) { pump(1800); draw(); continue; }
  pickPhraseInOrder(wordsOf(p.cur.n));
  pump(1000); draw();
}
p = probe();
ok(p.over && p.i === 8, '8 条拼完自动结算', 'i=' + p.i + ' over=' + p.over);
ok(stats.texts.includes('短语工坊完成') && reg('__again').length === 1 && reg('__home').length === 1, '短语工坊结算页完整');
hit('__again');
ok(!probe().over && probe().i === 0 && probe().score === 0, '再来一局重置');

console.log('\n=== 4. 接单词 catch ===');
go('catch'); draw();
p = probe();
ok(p.cards.length === 4 && p.cards.filter(c => c.right).length === 1 && p.timeLeft > 89, '开局 4 张中文卡、90 秒倒计时');
ok(p.cards.find(c => c.right).text === p.targetT, '只有一张卡是题面英文的正确中文');
layoutOk('接单词');
frames(1);
const rightIdx = probe().cards.findIndex(c => c.right);
const rc = probe().cards[rightIdx];
point(rc.cx, rc.cy); draw();
p = probe();
ok(p.score === 1 && p.streak === 1 && p.accept === false, '点对 +1 分、连击 +1');
stats.audio.length = 0;
frames(20); draw();
p = probe();
ok(p.accept === true && p.score === 1, '0.26 秒后自动换下一题');
const t0 = p.timeLeft;
const wrongIdx = p.cards.findIndex(c => !c.right);
const wc = p.cards[wrongIdx];
point(wc.cx, wc.cy); draw();
p = probe();
ok(p.streak === 0 && p.cards[wrongIdx].disabled && p.score === 1, '点错：连击清零、错卡变灰、不加分');
ok(p.timeLeft <= t0 - 2.9 && p.timeLeft >= t0 - 3.1, '点错扣 3 秒', (t0 - p.timeLeft).toFixed(2));
ok(p.target === probe().target && stats.audio.some(a => /hit\.mp3$/.test(a)), '题目保留，播点错音效');
const r2 = probe().cards.findIndex(c => c.right);
point(probe().cards[r2].cx, probe().cards[r2].cy); draw();
ok(probe().score === 2, '错卡变灰后仍可点对的那张');
stats.audio.length = 0;
pump(95000); draw();
p = probe();
ok(p.over && p.timeLeft === 0 && p.score === 2, '90 秒到自动结束');
ok(stats.texts.includes('时间到') && reg('__again').length === 1 && reg('__home').length === 1, '结束页显示时间到与重玩入口');
ok(stats.audio.some(a => /tick\.mp3$/.test(a)) && stats.audio.some(a => /finish\.mp3$/.test(a)), '最后 10 秒有滴答声，结束有结算音效');
hit('__again');
p = probe();
ok(!p.over && p.score === 0 && p.timeLeft > 89, '再来一局重置');

console.log('\n=== 5. 圈地 quandi ===');
go('quandi'); draw();
p = probe();
ok(p.phase === 'ask' && p.options.length === 4 && p.answerIdx >= 0, '开局红队答题，四选一');
ok(p.options[p.answerIdx] === (p.cur.qtype === 'choice' ? p.cur.t : p.cur.n), '正确答案与题型一致');
layoutOk('圈地');
point(195, 375); draw(); // 不相关区域，不应改变状态
ok(probe().phase === 'ask' && probe().answered === 0, '点空白不误触');
const wrongJ = (p.answerIdx + 1) % 4;
hit('opt:' + wrongJ);
p = probe();
ok(p.phase === 'miss' && p.turn === 0 && p.scores[0] === 0 && p.marked === wrongJ, '答错：不画边，进入换队提示');
pump(1000); draw();
p = probe();
ok(p.phase === 'ask' && p.turn === 1 && p.drawn === 0 && p.answered === 1, '答错后换蓝队重新出题，棋盘不变');
guard = 0;
while (!probe().over && guard++ < 40) {
  p = probe();
  if (p.phase === 'ask') {
    hit('opt:' + p.answerIdx);
    if (probe().phase === 'draw') layoutOk('圈地·画边');
  } else if (p.phase === 'draw') {
    const e = probe().undrawn[0];
    const rr = reg('edge:' + e.k)[0];
    if (!rr) { fails.push('找不到边 ' + e.k); break; }
    point(rr.x + rr.w / 2, rr.y + rr.h / 2); draw();
  } else { pump(1000); draw(); }
}
p = probe();
ok(p.over && p.phase === 'over' && p.drawn === 12, '12 条内边全部画完，对局结束', 'drawn=' + p.drawn + ' guard=' + guard);
ok(p.scores[0] + p.scores[1] === 9 && p.boxes.every(row => row.every(v => v >= 0)), '9 格全部有归属，总格数 9');
ok(p.answered === 13 && p.right === 12, '13 次作答里 12 次答对，换来 12 条边');
ok(stats.texts.some(t => /获胜！|平局！/.test(t)) && reg('__again').length === 1 && reg('__home').length === 1, '结算页显示胜负与重玩入口', stats.texts.filter(t => /获胜|平局/.test(t)).join('|'));
hit('__again');
p = probe();
ok(!p.over && p.phase === 'ask' && p.drawn === 0 && p.scores[0] === 0 && p.scores[1] === 0, '再来一局重置棋盘');

console.log('\n=== 6. 词了个词 stack ===');
go('stack'); draw();
p = probe();
ok(p.level === 0 && p.cards.length === 8 && p.cfg.slots === 4 && p.cfg.sec === 0, '第 1 关：4 组 8 张牌、4 槽、不限时');
ok(p.cards.every(c => c.x >= 16 && c.x + c.w <= 374.5 && c.y >= 210 && c.y + c.h <= 592.5), '牌面全部在牌桌区域内');
let cardOverlap = 0;
for (let i = 0; i < p.cards.length; i++) for (let j = i + 1; j < p.cards.length; j++) if (overlap(p.cards[i], p.cards[j])) cardOverlap++;
ok(cardOverlap === 0, '牌面铺开互不重叠');
layoutOk('词了个词');
function tapCard(c) { point(c.x + c.w / 2, c.y + c.h / 2); draw(); }
/* 先测失败：4 组各点一张，槽位满 */
p = probe();
const four = [];
for (let pair = 0; pair < 4; pair++) four.push(p.cards.find(c => c.pair === pair && c.state === 'card'));
four.forEach(c => tapCard(c));
p = probe();
ok(p.busy && p.wrong === 1 && p.slot.length === 4 && p.msg.indexOf('槽位满了') === 0, '槽位填满：本关失败、记错 1 次');
pump(1400); draw();
p = probe();
ok(!p.busy && p.slot.length === 0 && p.levelDone === 0 && p.cards.every(c => c.state === 'card') && p.level === 0, '1.3 秒后重开本关，槽位清空');
/* 道具：撤回与洗牌 */
p = probe();
tapCard(p.cards.find(c => c.state === 'card'));
ok(probe().slot.length === 1, '点一张牌进入槽位');
hit('undo');
ok(probe().slot.length === 0 && probe().undoLeft === 2, '撤回：牌回到牌堆、次数 -1');
hit('shuffle');
ok(probe().shuffleLeft === 2 && probe().cards.filter(c => c.state === 'card').length === 8, '洗牌：牌堆重排、次数 -1');
/* 通关第 1 关 */
function solveLevel() {
  let g = 0;
  while (!probe().busy && !probe().over && g++ < 30) {
    const q = probe();
    const a = q.cards.find(c => c.state === 'card');
    if (!a) break;
    const b = q.cards.find(c => c.state === 'card' && c.pair === a.pair && c.kind !== a.kind);
    tapCard(a); tapCard(b);
  }
}
solveLevel();
p = probe();
ok(p.levelDone === 4 && p.solved === 4 && p.busy, '第 1 关 4 组全部配对，进入过关过渡');
pump(1000); draw();
p = probe();
ok(p.level === 1 && !p.busy && p.cards.length === 12 && p.cfg.slots === 3 && p.tLeft > 55, '进入第 2 关：6 组 12 张、3 槽、限时 60 秒');
pump(61000); draw();
p = probe();
ok(p.busy && p.wrong === 2 && p.msg.indexOf('时间到') === 0, '第 2 关超时：本关失败', 'tLeft=' + p.tLeft + ' msg=' + p.msg);
pump(1400); draw();
p = probe();
ok(!p.busy && p.level === 1 && p.tLeft > 55 && p.cards.length === 12, '超时后重开第 2 关');
solveLevel(); pump(1000); draw();
solveLevel(); pump(1000); draw();
solveLevel(); pump(1100); draw();
p = probe();
ok(p.over && p.level === 3 && p.solved === 28, '四关全部通关：合计 28 组', 'level=' + p.level + ' solved=' + p.solved);
ok(stats.texts.includes('全部通关！') && reg('__again').length === 1 && reg('__home').length === 1, '通关结算页完整');
hit('__again');
p = probe();
ok(!p.over && p.level === 0 && p.solved === 0 && p.cards.length === 8, '再来一局从第 1 关开始');

console.log('\n=== 7. 收尾 ===');
ok(errors.length === 0, '全程零报错' + (errors.length ? '：' + errors.slice(0, 3).join(' | ') : ''));
console.log('\nPASS ' + pass + ' 项' + (fails.length ? '，FAIL ' + fails.length + ' 项' : ''));
if (fails.length) { fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
