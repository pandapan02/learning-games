/* PVZ 页面冒烟：加载 → 挂载 → 读 __pvz 钩子 → 检查移动端防护。
   纯读不玩，回归用。 */
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
let target = process.argv[2] || path.resolve(here, '../pvz_work/pvz.html');
const isHttp = /^https?:\/\//.test(target);
if (!isHttp && !fs.existsSync(target)) { console.error('MISSING ' + target); process.exit(1); }

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const consoleErrs = [];
page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
page.on('pageerror', e => consoleErrs.push('pageerror: ' + e.message));

await page.goto(isHttp ? target : pathToFileURL(target).href);
await page.waitForTimeout(4000);

/* 自动答题跑完一局：每 300ms 点第一个选项，等结算钩子出 stats（最多 120 秒） */
const played = await page.evaluate(() => new Promise(resolve => {
  const t0 = Date.now();
  const iv = setInterval(() => {
    const opts = document.querySelectorAll('#pvQuiz [data-ok]');
    if (opts.length) opts[Math.random() * opts.length | 0].click();
    const s = window.__pvzQA && window.__pvzQA.stats;
    if (s || Date.now() - t0 > 120000) {
      clearInterval(iv);
      resolve(s);
    }
  }, 300);
}));

const r = await page.evaluate(() => {
  const host = document.getElementById('host') || document.body;
  const probe = window.LG && typeof LG.probe === 'function' ? LG.probe() : null;
  return {
    hasPvzHook: !!window.__pvzQA,
    hookErrors: window.__pvzQA ? window.__pvzQA.errors : null,
    hookStats: window.__pvzQA ? window.__pvzQA.stats : null,
    touchAction: getComputedStyle(host).touchAction,
    userSelect: getComputedStyle(host).userSelect,
    bodyOverflow: getComputedStyle(document.body).overflow,
    zombiesOnField: document.querySelectorAll('[style*="zombieA_walk"], [style*="zombieB_walk"]').length,
    probe: probe ? { id: probe.id, done: probe.done, zombies: probe.zombies.length } : null
  };
});

console.log('console 错误:', consoleErrs.length ? consoleErrs : '无');
console.log('自动玩一局结算 stats:', JSON.stringify(r.hookStats));
console.log('钩子 errors:', JSON.stringify(r.hookErrors));
console.log('touch-action:', r.touchAction, '| user-select:', r.userSelect, '| body overflow:', r.bodyOverflow);

let bad = 0;
if (consoleErrs.length) bad++;
if (!r.hasPvzHook) bad++;
if (r.hookErrors && r.hookErrors.length) bad++;
if (!played) bad++;
if (!(played && played.result && played.seconds > 0)) bad++;
if (r.touchAction !== 'none') bad++;
if (r.userSelect !== 'none') bad++;
if (r.bodyOverflow !== 'hidden') bad++;
console.log(bad ? 'FAIL ' + bad : 'SMOKE_OK');
await browser.close();
process.exit(bad ? 1 : 0);
