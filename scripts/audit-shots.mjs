// Captures verification screenshots for the quality audit (docs/audit): map hillshade, house church, kostel,
// LEGO x Minecraft street & character, Подгорная 21В parking podium, school fence/sign, terrain from the air.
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
const snapPlace = async (px, pz, tx, tz, pitch = 0.12, dist = 7.0, settle = 1300) => {
  await page.evaluate(([px, pz, tx, tz, pitch, dist]) => {
    const yaw = Math.atan2(-(tx - px), -(tz - pz)); __K.teleport(px, pz, yaw); __K.cam.yaw = yaw; __K.cam.pitch = pitch; __K.cam.targetDist = dist; __K.cam.curDist = dist;
    const p = __K.player, gy = __K.terrain.elev(p.x, p.z); __K.cam.look.set(p.x, gy + 1.55, p.z);
    const cp = Math.cos(pitch), sp = Math.sin(pitch); const cx = p.x + Math.sin(yaw) * cp * dist, cz = p.z + Math.cos(yaw) * cp * dist, cy = Math.max(__K.terrain.elev(cx, cz) + 0.5, gy + 1.55 + sp * dist + 0.25);
    __K.camera.position.set(cx, cy, cz); __K.camera.lookAt(__K.cam.look);
  }, [px, pz, tx, tz, pitch, dist]); await sleep(settle);
};
const shot = async name => { await page.screenshot({ path: path.join(outDir, name + '.png') }); console.log('saved', name); };
// 1. map with hillshade
await page.click('#btn-map-open'); await sleep(1500); await shot('map-hillshade'); await page.click('.modal-close'); await sleep(700);
// 2. house church of the Annunciation at Lopatina 17 (ground floor of the real apartment block)
await page.evaluate(() => __K.focusPoi('orthodox')); await page.waitForTimeout(300);
await snapPlace(770.4, 539.2, 766.5, 540.2, 0.07, 6.6); await shot('house-church-lopatina17');
// 3. St. Francis church after remodelling
await snapPlace(108, 166, 86, 108, 0.1, 11.0); await shot('kostel-st-francis');
// 4. LEGO x Minecraft main square & minifig
await snapPlace(-361, -7, -374, -24, 0.12, 6.6); await shot('lego-square');
// 5. Подгорная 21В: LEGO parking podium, surface lot and tower with grey/orange panels (Yandex panorama)
await snapPlace(651, -262, 681.5, -286, 0.17, 8.6, 1500); await shot('lego-parking-21v');
// 6. Средняя школа № 197: first-person view of the LEGO facade, sign and brick fence
await page.evaluate(() => __K.toggleView()); await sleep(400);
await snapPlace(1380, 818, 1413.7, 801.7, 0.12, 4.0, 1500); await shot('lego-school-197');
await page.evaluate(() => __K.toggleView()); await sleep(300);
// 6b. Yandex Maps check: Средняя школа № 2 д. Копище (ул. Николая Камова, 15) — new building at the Yandex pin
await snapPlace(-760, -540, -812, -580, 0.16, 8.0, 1500); await shot('yandex-school2-kamova15');
// 6c. Yandex Maps / photo check: Копыщанское озеро — carved basin with visible water (was hidden under land overlays)
await snapPlace(802, 646, 853, 657, 0.08, 6.6, 1500); await shot('yandex-lake-kopytshanskoe');
// 7. minifig front close-up (turn the camera to the character's face)
await page.evaluate(() => { const p = __K.player; __K.teleport(38, 60, 0); p.rot = Math.PI * 0.35; const gy = __K.terrain.elev(p.x, p.z); __K.cam.yaw = p.rot; __K.cam.pitch = 0.03; __K.cam.targetDist = 3.3; __K.cam.curDist = 3.3; __K.cam.look.set(p.x, gy + 1.55, p.z); const cp = Math.cos(0.03), sp = Math.sin(0.03); const cx = p.x + Math.sin(p.rot) * cp * 3.3, cz = p.z + Math.cos(p.rot) * cp * 3.3; __K.camera.position.set(cx, Math.max(__K.terrain.elev(cx, cz) + 0.5, gy + 1.55 + sp * 3.3 + 0.25), cz); __K.camera.lookAt(__K.cam.look); });
await sleep(900); await shot('lego-character');
// 8. terrain relief from the air (mission 13 plane, autumn)
await page.evaluate(() => __K.startFlight()); await sleep(8200); await shot('terrain-relief-flight');
console.log('errors:', errors.length ? errors.slice(0, 4) : 'none');
await browser.close(); server.close();
