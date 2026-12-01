/* 玩法验证器（Node 环境，无需 Chromium）
   检查：词库加载、玩法注册数、每玩法绘制调用>0、触摸命中、console 零报错。
   用法：node tools/verify.js [期望玩法数] */
const { boot } = require('./harness.js');

const EXPECT = parseInt(process.argv[2] || '11', 10);
const H = boot();
const { LG, errors, stats, tap, draw } = H;

console.log('项目根:', H.ROOT);

const report = [];
const games = LG.games || [];
report.push('词库: ' + (LG.dict ? LG.dict.count : '?') + ' 词');
report.push('注册玩法: ' + games.length + ' (期望 ' + EXPECT + ')');
if (games.length !== EXPECT) errors.push('玩法数不符: ' + games.length + ' != ' + EXPECT);

/* 逐玩法：切到 → 绘制 → 在玩法区均匀点几下 → 再绘制 */
for (let i = 0; i < games.length; i++) {
  const before = stats.ops;
  tap(318, 70);                 // 点 __nav 切到下一个玩法（按钮中心 264..372 / 52..88）
  draw();
  const initOps = stats.ops - before;
  [100, 195, 290].forEach(x => [220, 330, 440, 550, 660, 770].forEach(y => tap(x, y)));
  draw();
  const ops = stats.ops - before;
  report.push('  ' + (i + 1) + '. ' + (games[i].name || games[i].id) + '  初始绘制+' + initOps + ' 总+' + ops);
  if (initOps <= 0) errors.push('玩法无绘制: ' + games[i].id);
}

/* 换个词库再看一眼：每个 Unit 都要能独立开局 */
const units = (LG.dicts ? LG.dicts.all() : []).filter(d => !d.user);
report.push('词库切片: ' + units.map(d => d.id + '=' + d.count).join(' '));
if (units.length < 2) errors.push('词库没有切片（Unit 未展开）');
units.forEach(d => {
  const before = stats.ops;
  LG.dicts.setId(d.id);
  H.sandbox.__LG_START();       // 重新 mount 当前玩法
  draw();
  if (stats.ops - before <= 0) errors.push('切到 ' + d.id + ' 后无绘制');
});

console.log(report.join('\n'));
console.log('绘制调用总数: ' + stats.ops + '，点击次数: ' + stats.touches);
if (errors.length) {
  console.log('FAIL ' + errors.length + ' 项:');
  errors.forEach(e => console.log('  - ' + e));
  process.exit(1);
} else {
  console.log('PASS 零报错');
  process.exit(0);
}
