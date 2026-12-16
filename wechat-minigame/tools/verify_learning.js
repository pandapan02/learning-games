/* 学习闭环回归：大厅可选中每种玩法，每日定题，配对无重复，错词可复练，存档不串局。 */
const { boot } = require('./harness.js');
const H = boot({ sys: { theme: 'light' }, menuButton: { bottom: 83 } });
const { LG, errors, stats, tap, down, move, up, draw, pump } = H;
let pass = 0, fails = [];
const ok = (v, s) => { console.log((v ? '  OK  ' : '  FAIL ') + s); v ? pass++ : fails.push(s); };
const id = k => LG.games.findIndex(g => g.id === k);
const go = k => { LG.goto(id(k)); draw(); };
const point = (x, y) => { const o = LG.ui.offset(), s = LG.ui.scale(); tap(o.x + x * s, o.y + y * s); };
function playDaily(expectedAllRight) {
  go('daily');
  const probe = LG.instance().probe;
  let safety = 0;
  while (!probe().ended && safety++ < 10) {
    const q = probe().questions[probe().i];
    const right = q.options.indexOf(q.w.t);
    const j = expectedAllRight ? right : (right + 1) % q.options.length;
    point(195, 436 + 78 * j);
    point(287, 762);
  }
  return probe();
}
console.log('=== 新玩法与学习闭环 ===');
draw();
ok(stats.texts.includes('今日五词') && stats.texts.includes('翻盖记忆'), '启动直接展示可读的插画大厅');
const regs = LG.ui.regions().filter(r => r.id.indexOf('go:') === 0);
ok(regs.length === 8, '首屏有六种游戏卡片与每日、复练两个快捷入口');
ok(regs.every(r => LG.games.some(g => 'go:' + g.id === r.id)), '大厅不存在失效入口');
ok(regs.every(r => r.x >= 0 && r.y >= 115 && r.x + r.w <= 390 && r.y + r.h <= 844), '大厅入口没有压住表头或越界');
point(195, 375); draw();
ok(LG.ui.regions().filter(r => r.id.indexOf('go:') === 0).length === 10, '切到玩一局分组有八款游戏加两个快捷入口');
point(315, 375); draw();
ok(stats.texts.includes('拼写') && stats.texts.includes('单词猜谜') && stats.texts.includes('短语工坊') && stats.texts.includes('猜词'), '切到拼一拼分组展示五款拼写类游戏');
point(100, 445); draw();
ok(LG.ui.regions().some(r => r.id === 'k0') && stats.texts.some(t => t.indexOf('拼写 ·') === 0), '大厅能进入拼写玩法');
point(266, 23); draw();
ok(stats.texts.includes('翻盖记忆') && !stats.texts.includes('拼写 · 已学'), '游戏内返回大厅且重置默认分组');

const a = playDaily(true), b = playDaily(true);
ok(a.ended && a.i === 5 && a.questions.every(q => q.options.length === 4), '今日五词五题全部可点击完成');
ok(JSON.stringify(a.questions) === JSON.stringify(b.questions), '同一天重开拿到同样的题与选项顺序');
ok(JSON.stringify(a.questions[0].options) !== JSON.stringify(a.questions[1].options), '题与题独立打乱，不是同一排列');
ok(a.questions.every(q => new Set(q.options).size === 4 && q.options.includes(q.w.t)), '每题四个互异选项，正确答案唯一');
ok(!!H.storage['wx_lg_history'], '完整答题后写入对局历史');

const bad = playDaily(false);
ok(bad.ended && bad.questions.every((q, j) => LG.wrongBook([q.w]).length > 0), '答错记入错词本');
go('review');
const reviewNames = LG.instance().probe().questions.map(q => q.w.n);
ok(reviewNames.length === 5 && reviewNames.every(n => bad.questions.some(q => q.w.n === n)), '错词复练优先召回当前词库中答错未掌握的词');
point(195, 436); draw();
ok(LG.instance().probe().selected >= 0 && LG.instance().probe().i === 0, '复练答题后停留反馈页，不抢跳下一题');

go('matchup'); draw();
let p = LG.instance().probe();
ok(p.cards.length === 16 && new Set(p.cards.map(c => c.text)).size === 16, '找配对八组十六张，释义与单词均不重复');
for (let round = 0; round < 8; round++) {
  p = LG.instance().probe();
  const i = 0, j = p.cards.findIndex((c, k) => k !== i && c.pair === p.cards[i].pair);
  const pos = k => ({ x: 16 + (k % 4) * (366 / 4) + (366 / 4 - 8) / 2, y: 231 + Math.floor(k / 4) * (447 / 4) + (447 / 4 - 9) / 2 });
  const q = pos(i), r = pos(j); point(q.x, q.y); point(r.x, r.y); draw();
}
draw();
ok(LG.instance().probe().phase === 'done' && LG.instance().probe().matched === 8 && stats.texts.includes('八组全部消除！'), '找配对按正确组消除，结算显示完成');
ok(stats.texts.includes('再玩一局'), '配对完成后有重玩入口');

go('memory'); draw();
point(195, 415); draw();
ok(LG.instance().probe().phase === 'preview' && LG.instance().probe().cards.length === 6, '翻盖记忆简单档为六张牌并先预览');
point(41, 285);
ok(LG.instance().probe().phase === 'preview' && LG.instance().probe().cards.every(c => !c.done), '预览期间触摸不翻牌不记错');
pump(2050); draw();
ok(LG.instance().probe().phase === 'play', '两秒后自动进入可操作状态');
const m = LG.instance().probe();
const pos = j => ({ x: 16 + (j % 3) * (366 / 3) + 51, y: 231 + Math.floor(j / 3) * (447 / 2) + 100 });
const wrong = m.cards.findIndex(c => c.pair !== m.cards[0].pair);
for (const [i, j] of [[0, wrong], [3, m.cards.findIndex((c, k) => k !== 3 && c.pair === m.cards[3].pair)]]) {
  const q = pos(i), r = pos(j); point(q.x, q.y); point(r.x, r.y);
  if (i === 0 && j === wrong) { pump(800); draw(); }
}
ok(LG.instance().probe().matched === 1 && LG.instance().probe().flips === 4, '翻牌不匹配翻回，匹配后成对保留并计数');

LG.goto(id('daily')); draw(); LG.goto(-1); draw();
pump(4000);
ok(stats.texts.includes('今日五词') && errors.length === 0, '中途返回大厅后旧玩法计时器不会接管界面，全程零报错');
console.log('\nPASS ' + pass + ' 项'); if (fails.length) { console.log(fails); process.exit(1); }
