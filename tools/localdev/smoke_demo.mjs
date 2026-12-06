/* Playwright 冒烟：本地试玩页能否打开、Canvas 是否起、有没有报错。
   用法：node smoke_demo.mjs [页面绝对路径]
   不联网、不改项目文件，只在 tools/localdev/ 里产出截图。 */
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] || path.resolve(here, '../../wechat-minigame/demo.html');
const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 414, height: 896 } });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto(pathToFileURL(target).href, { waitUntil: 'load' });
await page.waitForTimeout(1200);

const info = await page.evaluate(() => ({
  title: document.title,
  canvas: document.querySelectorAll('canvas').length,
  canvasSize: [...document.querySelectorAll('canvas')].map(c => c.width + 'x' + c.height),
  bodyText: (document.body.innerText || '').trim().slice(0, 120),
  scripts: [...document.scripts].map(s => s.src ? s.src.split('/').pop() : '(inline)').filter(Boolean).slice(0, 12),
}));

const shot = path.resolve(here, 'smoke-demo.png');
await page.screenshot({ path: shot });
await browser.close();

console.log('页面   :', target);
console.log('标题   :', info.title);
console.log('Canvas :', info.canvas, info.canvasSize.join(', '));
console.log('脚本   :', info.scripts.join(' | '));
console.log('正文   :', info.bodyText.replace(/\s+/g, ' '));
console.log('报错   :', errors.length ? errors.join(' || ') : '无');
console.log('截图   :', shot);
process.exitCode = errors.length ? 1 : 0;
