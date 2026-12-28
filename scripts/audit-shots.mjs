// Captures verification screenshots for the quality audit (docs/audit): map hillshade, house church, kostel, terrain from the air.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(process.env.PLAYWRIGHT_CORE_PATH || 'C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium } = require('playwright-core');
const root = process.cwd(); const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const fp = path.join(root, p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const port = server.address().port; const sleep = ms => new Promise(r => setTimeout(r, ms));
const outDir = path.join(root, 'docs', 'audit'); fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&date=2026-09-15&time=13:00&nolock=1`, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => window.__K && window.__K.phase === 'menu', null, { timeout: 60000 }); await sleep(900);
await page.click('#btn-play'); await page.waitForTimeout(350); if (await page.$('[data-gender="m"]')) await page.click('[data-gender="m"]'); await page.waitForTimeout(5600);
const place = async (px, pz, tx, tz, pitch = 0.12, dist = 7.0, settle = 3600) => { await page.evaluate(([px, pz, tx, tz, pitch, dist]) => { const yaw = Math.atan2(-(tx - px), -(tz - pz)); __K.teleport(px, pz, yaw); __K.cam.yaw = yaw; __K.cam.pitch = pitch; __K.cam.targetDist = dist; __K.cam.curDist = dist; }, [px, pz, tx, tz, pitch, dist]); await sleep(settle); };
const shot = async name => { await page.screenshot({ path: path.join(outDir, name + '.png') }); console.log('saved', name); };
// 1. map with hillshade
await page.click('#btn-map-open'); await sleep(1500); await shot('map-hillshade'); await page.click('.modal-close'); await sleep(700);
// 2. house church of the Annunciation at Lopatina 17 (ground floor of the real apartment block)
await page.evaluate(() => __K.focusPoi('orthodox')); await page.waitForTimeout(300);
await place(770.4, 539.2, 766.5, 540.2, 0.07, 6.6, 3600); await shot('house-church-lopatina17');
// 3. St. Francis church after remodelling
await place(108, 166, 86, 108, 0.1, 11.0, 3600); await shot('kostel-st-francis');
// 4. terrain relief from the air (mission 13 plane, autumn)
await page.evaluate(() => __K.startFlight()); await sleep(8200); await shot('terrain-relief-flight');
console.log('errors:', errors.length ? errors.slice(0, 4) : 'none');
await browser.close(); server.close();
