// Records 12 vertical 15-second mobile gameplay videos (1080x1920, 30 fps, H.264)
// in real Chrome with touch emulation, a visible touch indicator and CDP screencast.
//
// Usage:
//   node scripts/record-mobile-videos.mjs                 # record all missing videos + posters
//   node scripts/record-mobile-videos.mjs 01 03 --force  # re-record selected videos
//   node scripts/record-mobile-videos.mjs --stills        # only take pre-record stills for review
//
// Requirements: Node 22+, Chrome, playwright-core (PLAYWRIGHT_CORE_PATH) and ffmpeg (FFMPEG_PATH).
import http from 'http';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
process.chdir(ROOT);
const require = createRequire(process.env.PLAYWRIGHT_CORE_PATH || path.join(os.tmpdir(), 'opencode', 'tools') + path.sep);
const { chromium } = require('playwright-core');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FFMPEG = process.env.FFMPEG_PATH || findFfmpeg();
const FFPROBE = process.env.FFPROBE_PATH || path.join(path.dirname(FFMPEG || ''), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');

function findFfmpeg() {
  const cands = [
    path.join(os.tmpdir(), 'opencode', 'tools', 'ffmpeg', 'ffmpeg.exe'),
    'C:/ffmpeg/bin/ffmpeg.exe', 'C:/ProgramData/chocolatey/bin/ffmpeg.exe',
    '/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg'
  ];
  for (const c of cands) if (fs.existsSync(c)) return c;
  return 'ffmpeg';
}

const argv = process.argv.slice(2);
const FORCE = argv.includes('--force');
const STILLS = argv.includes('--stills');
const ONLY = argv.filter(a => /^\d+$/.test(a));
const DURATION = 15;             // seconds, exactly
const FPS = 30;
const VIEW = { width: 405, height: 720 };      // 9:16 CSS viewport of the phone
const DSF = 4 / 3;                              // -> 540x960 screencast frames
const REC_W = 540, REC_H = 960;
const OUT_W = 1080, OUT_H = 1920;
const CRF = process.env.VIDEO_CRF || '25';
const OUT_DIR = path.join(ROOT, 'videos');
const POSTER_DIR = path.join(ROOT, 'docs', 'screenshots');
const STILL_DIR = path.join(ROOT, 'screenshots', 'tmp', 'video-stills');
const FAIL_DIR = path.join(ROOT, 'screenshots', 'tmp', 'video-failures');
const TMP_ROOT = path.join(os.tmpdir(), 'opencode', 'video-frames');
const SAVE_KEY = 'kopische-novaya-borovaya-save-v2';
for (const d of [OUT_DIR, POSTER_DIR, STILL_DIR, FAIL_DIR, TMP_ROOT]) fs.mkdirSync(d, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const normAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- tiny local static server ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

// ---------- touch indicator overlay (makes the recording feel like a phone screen capture) ----------
async function injectTouchViz(page) {
  await page.evaluate(() => {
    if (window.__tv) return;
    const css = `
      #tv-layer{position:fixed;inset:0;pointer-events:none;z-index:99999;overflow:hidden}
      .tv-dot{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2.5px solid rgba(255,255,255,.96);background:rgba(255,255,255,.24);box-shadow:0 0 0 1.5px rgba(0,0,0,.38),0 5px 16px rgba(0,0,0,.42);transition:width .09s ease,height .09s ease,margin .09s ease,background .09s ease}
      .tv-dot.active{width:27px;height:27px;margin:-13.5px 0 0 -13.5px;background:rgba(255,255,255,.42)}
      .tv-ripple{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2.5px solid rgba(255,255,255,.95);box-shadow:0 0 0 1px rgba(0,0,0,.25);animation:tv-rip .42s ease-out forwards}
      @keyframes tv-rip{from{transform:scale(.72);opacity:.95}to{transform:scale(2.15);opacity:0}}`;
    const st = document.createElement('style'); st.id = 'tv-style'; st.textContent = css; document.head.appendChild(st);
    const layer = document.createElement('div'); layer.id = 'tv-layer'; document.body.appendChild(layer);
    const dots = new Map();
    window.__tv = {
      down(id, x, y) { let d = dots.get(id); if (!d) { d = document.createElement('div'); d.className = 'tv-dot'; layer.appendChild(d); dots.set(id, d); } d.classList.add('active'); d.style.left = x + 'px'; d.style.top = y + 'px'; },
      move(id, x, y) { const d = dots.get(id); if (d) { d.style.left = x + 'px'; d.style.top = y + 'px'; } },
      up(id) { const d = dots.get(id); if (!d) return; const r = d.getBoundingClientRect(); const rip = document.createElement('div'); rip.className = 'tv-ripple'; rip.style.left = (r.left + r.width / 2) + 'px'; rip.style.top = (r.top + r.height / 2) + 'px'; layer.appendChild(rip); setTimeout(() => rip.remove(), 460); d.remove(); dots.delete(id); }
    };
  });
}

// ---------- per-scene environment: touch emulation, camera helpers, timed timeline ----------
class Env {
  constructor(page, cdp) { this.page = page; this.cdp = cdp; this.active = new Map(); this.t0 = 0; }
  async tv(method, ...args) { await this.page.evaluate(([m, a]) => { if (window.__tv && window.__tv[m]) window.__tv[m](...a); }, [method, args]).catch(() => {}); }
  async at(sec) { const d = this.t0 + sec * 1000 - performance.now(); if (d > 0) await sleep(d); }
  mark(name) { console.log(`    t=${((performance.now() - this.t0) / 1000).toFixed(1)}s ${name}`); }
  async rect(sel) {
    return await this.page.evaluate(sel => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: r.x, y: r.y, width: r.width, height: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 }; }, sel);
  }
  async center(sel, scroll = true) {
    let r = await this.rect(sel);
    if (!r || !r.visible) throw new Error('Element not visible: ' + sel);
    const vh = await this.page.evaluate(() => innerHeight), vw = await this.page.evaluate(() => innerWidth);
    if (scroll && (r.cy < 6 || r.cy > vh - 6 || r.cx < 4 || r.cx > vw - 4)) {
      await this.page.evaluate(sel => document.querySelector(sel)?.scrollIntoView({ block: 'center', behavior: 'instant' }), sel);
      await sleep(280); r = await this.rect(sel);
      if (!r || !r.visible) throw new Error('Element not visible after scroll: ' + sel);
    }
    return { x: r.cx, y: r.cy, r };
  }
  async points(list) { return await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: list.map(([id, p]) => ({ x: p.x, y: p.y, id })) }); }
  async send(type) { await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...this.active.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id })) }); }
  async start(id, x, y) { this.active.set(id, { x, y }); await this.tv('down', id, x, y); await this.send('touchStart'); }
  async startMulti(pts) { for (const [id, x, y] of pts) { this.active.set(id, { x, y }); await this.tv('down', id, x, y); } await this.points(pts.map(([id, x, y]) => [id, { x, y }])); }
  // wall-clock paced movement: slow headless frames do not stretch the planned gesture duration
  async move(id, x, y, { steps = 1, ms = 0 } = {}) {
    const p0 = this.active.get(id); if (!p0) return; const t0 = performance.now();
    for (let i = 1; i <= steps; i++) {
      if (ms > 0 && i > 1) { const wait = t0 + ms * i / steps - performance.now(); if (wait > 2) await sleep(wait - 2); }
      const nx = p0.x + (x - p0.x) * i / steps, ny = p0.y + (y - p0.y) * i / steps;
      this.active.set(id, { x: nx, y: ny });
      await Promise.all([this.tv('move', id, nx, ny), this.send('touchMove')]); // overlap overlay + input round-trips
    }
  }
  async end(id) {
    if (!this.active.has(id)) return;
    this.active.delete(id); await this.tv('up', id);
    try { await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } catch (e) {}
  }
  async endAll() {
    const ids = [...this.active.keys()]; for (const id of ids) { await this.tv('up', id); } this.active.clear();
    try { await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } catch (e) {}
  }
  async tap(x, y, { id = 1, hold = 75 } = {}) { await this.start(id, x, y); await sleep(hold); await this.end(id); }
  async tapSel(sel, opts = {}) { const c = await this.center(sel); await this.tap(c.x, c.y, opts); return c; }
  async swipe(x0, y0, x1, y1, { id = 2, ms = 360, steps = 10, hold = 25 } = {}) {
    await this.start(id, x0, y0);
    await this.move(id, x1, y1, { steps: Math.min(steps, 6), ms });
    if (hold) await sleep(hold);
    await this.end(id);
  }
  // virtual joystick: dx,dy in [-1..1]; dy<0 is "push forward/up"
  async stick(dx, dy, holdMs, { id = 1, release = true, base = '#stick-base' } = {}) {
    const b = await this.rect(base); if (!b) throw new Error('No joystick');
    const cx = b.cx, cy = b.cy, max = b.w * 0.36;
    const tx = cx + clamp(dx, -1, 1) * max, ty = cy + clamp(dy, -1, 1) * max;
    const t0 = performance.now();
    await this.start(id, cx, cy);
    await this.move(id, tx, ty, { steps: 4, ms: 120 });
    const rem = holdMs - (performance.now() - t0); if (rem > 0) await sleep(rem);
    if (release) await this.end(id);
  }
  async pinch(cx, cy, d0, d1, { ms = 520, steps = 10, ids = [3, 4] } = {}) {
    const [a, b] = ids; const t0 = performance.now(), n = Math.min(steps, 6);
    await this.startMulti([[a, cx - d0 / 2, cy], [b, cx + d0 / 2, cy]]);
    for (let i = 1; i <= n; i++) {
      const wait = t0 + ms * i / n - performance.now(); if (wait > 2) await sleep(wait - 2);
      const d = d0 + (d1 - d0) * i / n, nxA = cx - d / 2, nxB = cx + d / 2;
      this.active.set(a, { x: nxA, y: cy }); this.active.set(b, { x: nxB, y: cy });
      await Promise.all([this.tv('move', a, nxA, cy), this.tv('move', b, nxB, cy), this.send('touchMove')]);
    }
    await sleep(40); await this.endAll();
  }
  // rotate camera with horizontal swipes until it looks at a world point
  async lookAt(tx, tz, { maxChunk = 200, settle = 90, tolerance = 0.045 } = {}) {
    for (let k = 0; k < 4; k++) {
      const info = await this.page.evaluate(([tx, tz]) => { const p = __K.player; const dx = tx - p.x, dz = tz - p.z; const want = Math.atan2(-dx, -dz); const d = Math.atan2(Math.sin(want - __K.cam.yaw), Math.cos(want - __K.cam.yaw)); return { want, cur: __K.cam.yaw, d }; }, [tx, tz]);
      if (Math.abs(info.d) < tolerance) break;
      const px = -info.d / 0.0065; const chunk = clamp(px, -maxChunk, maxChunk); const y = 390;
      const x0 = chunk > 0 ? 95 : 310, x1 = x0 + chunk;
      await this.swipe(x0, y, x1, y, { id: 2, ms: clamp(Math.abs(chunk) * 1.15, 170, 380), steps: 8, hold: 15 });
      await sleep(settle);
    }
  }
  async focus(id) { return await this.page.evaluate(id => { const r = __K.focusPoi(id); return r ? { poi: r.poi.name, x: r.x, z: r.z, dist: r.dist } : null; }, id); }
  async stand(px, pz, tx, tz, pitch = 0.16, dist = 6.2) {
    await this.page.evaluate(([px, pz, tx, tz, pitch, dist]) => {
      const yaw = Math.atan2(-(tx - px), -(tz - pz)); __K.teleport(px, pz, yaw); __K.cam.pitch = pitch; __K.cam.targetDist = dist; __K.cam.curDist = dist; __K.cam.yaw = yaw;
      const p = __K.player, gy = __K.terrain.elev(p.x, p.z); __K.cam.look.set(p.x, gy + 1.55, p.z);
      // snap the camera so no slow cross-map fly-in is visible at the start of a recording
      const cp = Math.cos(pitch), sp = Math.sin(pitch); const cx = p.x + Math.sin(yaw) * cp * dist, cz = p.z + Math.cos(yaw) * cp * dist, cy = Math.max(__K.terrain.elev(cx, cz) + 0.5, gy + 1.55 + sp * dist + 0.25);
      __K.camera.position.set(cx, cy, cz); __K.camera.lookAt(__K.cam.look);
    }, [px, pz, tx, tz, pitch, dist]);
  }
  async waitModal(timeout = 8000) { await this.page.waitForSelector('#modal-root:not(.hidden) .modal', { timeout }); await sleep(100); }
  async waitGone(timeout = 5000) { await this.page.waitForFunction(() => document.getElementById('modal-root').classList.contains('hidden'), null, { timeout }); await sleep(80); }
  async state() { return await this.page.evaluate(() => ({ phase: __K.phase, x: +__K.player.x.toFixed(1), z: +__K.player.z.toFixed(1), inCar: __K.player.inCar, inFlight: __K.player.inFlight, m: __K.state.missionIdx, s: __K.state.stepIdx, gender: __K.state.gender, money: __K.state.money, modal: document.querySelector('.modal-title')?.textContent || '', poi: __K.currentPOI?.name || '' })); }
}

// ---------- reusable timeline pieces ----------
function requireOk(cond, msg) { if (!cond) throw new Error('Timeline assertion failed: ' + msg); }

// Select the parked car nearest to the spawn point (same car as in the mobile test) and stand next to it.
async function setupNearestCar(env, { sideDist = 2.6, pitch = 0.2, dist = 5.6, ref = [-380, -18] } = {}) {
  const info = await env.page.evaluate(([rx, rz]) => {
    let best = -1, bd = 1e9;
    __K.fleet.forEach((c, i) => { if (c.type !== 'parked') return; const d = Math.hypot(c.x - rx, c.z - rz); if (d < bd) { bd = d; best = i; } });
    const c = __K.fleet[best]; return { idx: best, x: c.x, z: c.z, angle: c.angle, model: c.model, color: c.color };
  }, ref);
  const a = info.angle + Math.PI / 2;
  const px = info.x + Math.cos(a) * sideDist, pz = info.z - Math.sin(a) * sideDist;
  await env.stand(px, pz, info.x, info.z, pitch, dist);
  return info;
}

async function openPoiByE(env, expectTitle, holdBeforeTap = 180, holdBeforeMain = 1300) {
  await env.at(holdBeforeTap); await env.tapSel('#tb-e');
  await env.waitModal();
  const title = await env.page.evaluate(() => document.querySelector('.modal-title')?.textContent || '');
  if (expectTitle && !expectTitle.test(title)) throw new Error('Unexpected POI modal: ' + title);
  await sleep(holdBeforeMain);
}

// ============================================================================
//  12 scenarios
// ============================================================================
const SCENARIOS = [];

// 01 — first launch: choose the girl, walk to the Main Square, complete mission 1
SCENARIOS.push({
  id: '01', slug: 'pervoe-znakomstvo', title: 'Первое знакомство', date: '2026-09-05', time: '15:30', poster: 7.6,
  desc: 'Первый запуск: выбор героини, прогулка по Главной площади и выполнение миссии 1.',
  save: { gender: null, started: false, missionIdx: 0, stepIdx: 0, money: 300, pos: { x: -361, z: -7 } },
  run: async env => {
    await env.at(0.45); await env.tapSel('#btn-play');                     // Играть -> choice of character
    await env.at(1.35); await env.tapSel('[data-gender="f"]');             // Девушка -> game starts
    // walk straight toward the golden ring of the Main Square (toasts from first launch fade away meanwhile)
    await env.at(2.75); await env.stick(0, -1, 4250);
    await sleep(300);
    let st = await env.state(); console.log('    01 after walk:', JSON.stringify(st));
    await env.tapSel('#tb-e'); await env.waitModal();
    const t = await env.page.evaluate(() => document.querySelector('.modal-title')?.textContent || '');
    if (!/Главная площадь/.test(t)) throw new Error('Expected Main Square modal, got: ' + t);
    await env.at(8.55); await env.tapSel('#poi-main');                     // Осмотреть площадь -> +100 BYN
    await sleep(550); await env.page.screenshot({ path: path.join(STILL_DIR, '01-mission-done.png') });
    await env.at(10.25); await env.tapSel('.modal-actions .btn-primary'); // Дальше: Утро начинается с кофе
    await env.at(11.35); await env.stick(0.18, -1.0, 2550);
  }
});

// 02 — morning coffee at Prosta Kava (mission 2, step 1)
SCENARIOS.push({
  id: '02', slug: 'utro-s-kofe', title: 'Утро с кофе', date: '2026-05-16', time: '09:30', poster: 5.4,
  desc: 'Весеннее утро на Авиационной: Prosta Kava, покупка кофе и выполнение шага миссии «Утро начинается с кофе».',
  save: { gender: 'f', missionIdx: 1, stepIdx: 0, money: 300 },
  setup: async env => {
    const p = await env.page.evaluate(() => { const p = __K.W.pois.find(p => p.mid === 'prosta_kava'); return { x: p.x, z: p.z }; });
    await env.stand(p.x + 9, p.z + 9, p.x, p.z, 0.17, 6.2); await sleep(700);
  },
  run: async env => {
    await env.at(0.35); await env.stick(0, -1, 3100);                     // walk up to the cafe
    await sleep(100); let st = await env.state(); console.log('    02 at cafe:', JSON.stringify(st)); env.mark('after walk');
    await env.at(3.85); await env.tapSel('#tb-e'); await env.waitModal(); env.mark('modal open');
    const t = await env.page.evaluate(() => document.querySelector('.modal-title')?.textContent || '');
    if (!/Prosta Kava/.test(t)) throw new Error('Expected Prosta Kava modal, got: ' + t);
    await env.at(5.0); await env.tapSel('#poi-main'); env.mark('coffee bought');                   // Купить кофе · 5 BYN
    await sleep(500); await env.at(6.4); await env.tapSel('.modal-actions .btn-primary'); await env.waitGone(); env.mark('step modal closed');
    await env.at(7.1); await env.swipe(305, 385, 175, 385, { id: 2, ms: 520, steps: 10 }); // look along the facade
    await env.at(7.9); await env.swipe(175, 385, 305, 385, { id: 2, ms: 520, steps: 10 });
    await env.at(8.65); await env.swipe(300, 385, 100, 385, { id: 2, ms: 520, steps: 10 }); // turn around toward the boulevard
    await env.at(9.4); await env.swipe(300, 385, 100, 385, { id: 2, ms: 520, steps: 10 });
    await env.at(10.15); await env.swipe(300, 385, 205, 385, { id: 2, ms: 420, steps: 10 });
    await env.at(10.8); await env.stick(0, -1, 2800);                     // morning walk along the boulevard with coffee
    env.mark('end timeline');
  }
});

// 03 — New Year's Eve on the Main Square: tree, Star of Bethlehem, Santa on a sleigh
SCENARIOS.push({
  id: '03', slug: 'zimnyaya-skazka', title: 'Зимняя сказка', date: '2026-12-31', time: '23:50', poster: 7.6,
  desc: '31 декабря, 23:50: новогодняя ёлка с гирляндами и игрушками, Вифлеемская звезда и Главная площадь в праздничную ночь; вид от первого лица.',
  save: { gender: 'f', missionIdx: 0, stepIdx: 0, money: 300 },
  setup: async env => {
    await env.stand(-361, -7, -376, -25, 0.03, 7.4); await sleep(400);
    await env.tapSel('#mission-toggle'); await sleep(600);                // collapse the mission card to open the sky
  },
  run: async env => {
    // 1) Christmas tree, garlands and the Star of Bethlehem from behind the character's back
    await env.at(0.4); await sleep(2100);
    // 2) walk up to the tree and switch to first-person view
    await env.at(2.8); await env.stick(0, -1, 1500);
    await env.at(4.7); await env.tapSel('#btn-view'); await sleep(650);
    // 3) look up at the tree top and the Star of Bethlehem (swipe up = look up), pan around the square
    await env.at(5.55); await env.swipe(250, 425, 250, 325, { id: 2, ms: 480, steps: 10 }); await sleep(350);
    await env.at(6.55); await env.swipe(285, 390, 220, 390, { id: 2, ms: 460, steps: 10 }); await sleep(250);
    await env.at(7.45); await env.swipe(250, 425, 250, 365, { id: 2, ms: 450, steps: 10 }); await sleep(350);
    await env.at(8.45); await env.swipe(230, 390, 290, 390, { id: 2, ms: 460, steps: 10 }); await sleep(250);
    await env.at(9.4); await env.stick(0, 0.9, 1100);                                     // step back to show more of the tree
    await env.at(10.9); await env.swipe(275, 390, 235, 390, { id: 2, ms: 430, steps: 10 }); await sleep(250);
    await env.at(11.8); await env.stick(0.35, -0.45, 900);                               // side-step around the tree
    await env.swipe(275, 390, 230, 390, { id: 2, ms: 430, steps: 10 });
  }
});

// 04 — driving: get into the car and drive along the avenue with the on-screen joystick
SCENARIOS.push({
  id: '04', slug: 'za-rulem', title: 'За рулём', date: '2026-09-20', time: '17:40', poster: 6.2,
  desc: 'Золотая осень: посадка в автомобиль, разгон по улицам Новой Боровой джойстиком, ручник и скорость.',
  save: { gender: 'f', missionIdx: 3, stepIdx: 0, money: 300 },
  setup: async env => { const c = await setupNearestCar(env, { ref: [-174, -263], pitch: 0.2, dist: 5.6 }); console.log('    04 car:', JSON.stringify(c)); await sleep(700); },
  run: async env => {
    await env.at(0.6); await env.tapSel('#tb-f');                        // F: get in
    await sleep(650); let st = await env.state(); console.log('    04 entered:', JSON.stringify(st));
    requireOk(st.inCar, 'car not entered');
    await env.at(1.7); await env.stick(0, -1, 2900);                      // accelerate along the street
    await env.at(4.85); await env.stick(0, -1, 1900);                     // keep full throttle, speed ~100 km/h
    await env.at(7.15); await env.tapSel('#tb-jump', { hold: 1300 });     // handbrake
    await sleep(450);
    await env.at(9.15); await env.stick(0, -1, 1900);                     // second acceleration after the stop
    await env.at(11.4); await env.tapSel('#tb-jump', { hold: 1200 });     // handbrake again
    await sleep(500);
  }
});

// 05 — first-person walking + cockpit while driving (steering wheel, hands, dashboard)
SCENARIOS.push({
  id: '05', slug: 'pervyy-vid-i-kabina', title: 'От первого лица и кабина', date: '2026-07-18', time: '19:10', poster: 6.4,
  desc: 'Летний вечер: вид от первого лица, осмотр машины, посадка и поездка за рулём — руль, руки и приборная панель.',
  save: { gender: 'f', missionIdx: 0, stepIdx: 0, money: 300 },
  setup: async env => { const c = await setupNearestCar(env, { ref: [-174, -263], pitch: 0.14, dist: 5.0 }); console.log('    05 car:', JSON.stringify(c)); await sleep(700); },
  run: async env => {
    await env.at(0.4); await env.tapSel('#btn-view'); await sleep(650);   // eye -> first person
    await env.at(1.15); await env.swipe(285, 380, 165, 380, { id: 2, ms: 540, steps: 14 }); // look around the street
    await env.at(2.0); await env.swipe(165, 380, 285, 380, { id: 2, ms: 540, steps: 14 }); // back to the car
    await env.at(2.95); await env.tapSel('#tb-f');                        // F: get in -> cockpit view (wheel, hands, dashboard)
    await sleep(750); let st = await env.state(); console.log('    05 cockpit:', JSON.stringify(st), await env.page.evaluate(() => ({ view: __K.ui.viewMode })));
    requireOk(st.inCar, 'car not entered in first person');
    await env.at(4.15); await env.stick(0, -1, 5600);                     // drive in cockpit view, ~100 km/h
    await sleep(400);
    await env.at(10.3); await env.tapSel('#tb-jump', { hold: 1250 });     // handbrake
    await sleep(450);
    await env.at(12.1); await env.stick(0, -1, 1250);                     // start again smoothly
  }
});

// 06 — the big map: pinch zoom, drag, fit-all
SCENARIOS.push({
  id: '06', slug: 'karta-kopishcha', title: 'Карта Копища', date: '2026-06-10', time: '12:00', poster: 4.9,
  desc: 'Большая интерактивная карта: открытие с миникарты, масштаб щипком (pinch), перетаскивание и обзор всего Копища.',
  save: { gender: 'f', missionIdx: 1, stepIdx: 0, money: 300 },
  setup: async env => { await env.stand(-361, -7, -376, -25, 0.14, 6.3); await sleep(700); },
  run: async env => {
    await env.at(0.5); await env.tapSel('#btn-map-open'); await env.waitModal(); await sleep(700);
    requireOk(await env.page.evaluate(() => !!document.querySelector('#bigmap')), 'map did not open');
    const c = await env.rect('#bigmap'); console.log('    06 map rect:', JSON.stringify({ x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.w), h: Math.round(c.h) }));
    const cx = c.cx, cy = c.cy + 6;
    await env.at(1.8); await env.pinch(cx, cy, 80, 210, { ms: 600, steps: 12 }); await sleep(350);
    await env.at(3.0); await env.swipe(cx + 55, cy - 15, cx - 60, cy + 50, { id: 2, ms: 600, steps: 14, hold: 40 }); await sleep(300);
    await env.at(4.15); await env.pinch(cx - 20, cy + 10, 70, 195, { ms: 620, steps: 12 }); await sleep(550);
    await env.at(5.65); await env.swipe(cx - 45, cy + 45, cx + 65, cy - 25, { id: 2, ms: 600, steps: 14, hold: 40 }); await sleep(300);
    await env.at(6.9); await env.tapSel('#map-fit'); await sleep(650);
    await env.at(7.95); await env.pinch(cx, cy, 70, 125, { ms: 450, steps: 10 }); await sleep(500);
    await env.at(9.15); await env.swipe(cx + 40, cy - 20, cx - 55, cy + 35, { id: 2, ms: 560, steps: 14, hold: 35 }); await sleep(300);
    await env.at(10.4); await env.tapSel('.modal-close'); await env.waitGone(); await sleep(300);
    await env.at(11.2); await env.stick(0, -1, 2500);
  }
});

// 07 — mobile Menu button: pause, switch character from girl to boy, resume
SCENARIOS.push({
  id: '07', slug: 'menyu-i-personazh', title: 'Меню и смена персонажа', date: '2026-10-03', time: '15:00', poster: 3.6,
  desc: 'Кнопка «☰ Меню» на телефоне: пауза, смена персонажа с девушки на парня и возвращение в игру без потери прогресса.',
  save: { gender: 'f', missionIdx: 2, stepIdx: 0, money: 300 },
  setup: async env => { await env.stand(-361, -7, -376, -25, 0.14, 6.3); await sleep(700); },
  run: async env => {
    await env.at(0.45); await env.stick(0, -1, 1300);
    await env.at(2.0); await env.tapSel('#btn-pause'); await env.waitModal(); await sleep(350);
    await env.at(2.95); await env.tapSel('#pm-character'); await sleep(650);
    await env.at(3.95); await env.tapSel('[data-gender="m"]'); await sleep(800); // select boy -> pause menu returns
    await env.at(5.2); await env.tapSel('#pm-resume'); await sleep(650);
    let st = await env.state(); console.log('    07 after switch:', JSON.stringify(st));
    requireOk(st.gender === 'm' && st.phase === 'playing', 'gender was not switched to boy');
    await env.at(6.1); await env.stick(0, -1, 2800);
    await env.at(9.35); await env.swipe(295, 385, 170, 385, { id: 2, ms: 560, steps: 14 });
    await env.at(10.25); await env.swipe(170, 385, 300, 385, { id: 2, ms: 580, steps: 14 });
    await env.at(11.25); await env.stick(0, -1, 2300);
  }
});

// 08 — art walk: Yellow Giraffe, mission step complete, new route
SCENARIOS.push({
  id: '08', slug: 'zhyoltyy-zhiraf', title: 'Жёлтый жираф', date: '2026-06-05', time: '14:00', poster: 4.9,
  desc: 'АРТ-квартал летом: скульптура «Жёлтый жираф», взаимодействие E, выполнение шага миссии «Арт-прогулка» и маршрут к «Меняем свет».',
  save: { gender: 'f', missionIdx: 8, stepIdx: 0, money: 450 },
  setup: async env => { await env.stand(-38, -125.5, -33, -128, 0.1, 9.6); await sleep(700); },
  run: async env => {
    await env.at(0.5); await env.swipe(285, 385, 175, 385, { id: 2, ms: 520, steps: 14 });
    await env.at(1.2); await env.swipe(175, 385, 290, 385, { id: 2, ms: 540, steps: 14 });
    await env.at(2.15); await env.tapSel('#tb-e'); await env.waitModal();
    const t = await env.page.evaluate(() => document.querySelector('.modal-title')?.textContent || '');
    if (!/Жёлтый жираф/.test(t)) throw new Error('Expected Yellow Giraffe modal, got: ' + t);
    await env.at(3.65); await env.tapSel('#poi-main'); await sleep(500);
    await env.at(4.75); await env.tapSel('.modal-actions .btn-primary'); await env.waitGone(); await sleep(150);
    await env.at(5.35); await env.swipe(290, 385, 150, 385, { id: 2, ms: 580, steps: 16 });
    await env.at(6.35); await env.swipe(150, 385, 310, 385, { id: 2, ms: 600, steps: 16 });
    await env.at(7.35); await env.stick(0.35, -0.9, 1400);               // turn a little and walk around the sculpture
    await env.at(9.05); await env.stick(0, -1, 2900);                     // stroll along the boulevard
    await env.at(12.25); await env.swipe(280, 385, 185, 385, { id: 2, ms: 500, steps: 14 });
    await env.at(13.05); await env.stick(0, -1, 950);
  }
});

// 09 — mission 13: sightseeing flight over Kopishche (former Borovaya airfield)
SCENARIOS.push({
  id: '09', slug: 'oblet-kopishcha', title: 'Облёт Копища', date: '2026-09-15', time: '17:30', poster: 7.2,
  desc: '13-я миссия: бывший аэродром Боровая, взлёт на самолёте, управление джойстиком и облёт Копища с высоты (HUD: высота, скорость, курс).',
  save: { gender: 'f', missionIdx: 12, stepIdx: 0, money: 500 },
  setup: async env => { await env.stand(-1076.2, 427, -1084.1, 402, 0.13, 8.5); await sleep(700); },
  run: async env => {
    await env.at(0.5); await env.tapSel('#tb-e'); await env.waitModal();
    const t = await env.page.evaluate(() => document.querySelector('.modal-title')?.textContent || '');
    if (!/аэродром/.test(t)) throw new Error('Expected airfield modal, got: ' + t);
    await env.at(1.7); await env.tapSel('#poi-main'); await env.waitGone(); await sleep(700); // Занять место пилота
    requireOk(await env.page.evaluate(() => __K.flight.active && __K.flight.phase === 'plane'), 'flight did not start');
    await env.at(3.0); await env.stick(0, -1, 1900);                      // climb
    await env.at(5.25); await env.stick(0.45, -0.6, 1700);                // bank over the village
    await env.at(7.3); await env.stick(-0.42, -0.3, 1700);
    await env.at(9.4); await env.stick(0.3, 0.25, 1300);                  // dive a little for a closer view
    await env.at(11.0); await env.stick(-0.15, -0.55, 2300);              // climb toward the horizon
  }
});

// 10 — mission 13 finale: parachute jump, descent, landing and final modal
SCENARIOS.push({
  id: '10', slug: 's-parashyutom', title: 'С парашютом', date: '2026-06-20', time: '17:30', poster: 4.2,
  desc: 'Финал 13-й миссии: прыжок с самолёта кнопкой 🪂, управляемое снижение под оранжево-белым куполом, приземление и финальное окно «Копище исследовано».',
  save: { gender: 'f', missionIdx: 12, stepIdx: 0, money: 500 },
  setup: async env => {
    await env.stand(-1076.2, 427, -1084.1, 402, 0.13, 8.5); await sleep(500);
    await env.page.evaluate(() => __K.startFlight()); await sleep(4500);  // flight started early so the take-off toast has faded
    await env.page.evaluate(() => { __K.flight.y = 18; __K.flight.x += 80; }); await sleep(200);
    console.log('    10 setup flight:', JSON.stringify(await env.page.evaluate(() => ({ x: __K.flight.x, y: __K.flight.y, z: __K.flight.z }))));
  },
  run: async env => {
    await env.at(0.3); await env.stick(0, -1, 900);                       // climb a little before the jump
    await env.at(1.45); await env.tapSel('#tb-jump');                     // jump with the 🪂 button
    await sleep(350); let st = await env.state(); console.log('    10 jumped:', JSON.stringify(st), JSON.stringify(await env.page.evaluate(() => ({ ph: __K.flight.phase, y: +__K.flight.y.toFixed(1) }))));
    requireOk(await env.page.evaluate(() => __K.flight.phase === 'chute'), 'parachute did not open');
    await env.at(2.25); await env.stick(-0.55, -0.2, 1400);               // steer with the joystick
    await env.at(3.95); await env.stick(0.55, 0.1, 1400);
    await env.at(5.65); await env.stick(-0.2, -0.15, 800);
    // landing triggers the final mission modal — wait for it, admire it, close and take a free walk
    await env.page.waitForSelector('#modal-root:not(.hidden) .modal', { timeout: 11000 });
    await sleep(120); console.log('    10 landed modal:', JSON.stringify(await env.state()));
    await sleep(2300); await env.tapSel('.modal-actions .btn-primary'); await env.waitGone(); await sleep(700);
    await env.stick(0, -1, 2100);
  }
});

// 11 — old Kopishche: village houses of the private sector, mission "Тихие улицы"
SCENARIOS.push({
  id: '11', slug: 'staroe-kopishche', title: 'Старое Копище', date: '2026-09-27', time: '16:30', poster: 4.6,
  desc: 'Частный сектор старого Копища осенью: деревенские дома и заборы, миссия «Тихие улицы» и +220 BYN.',
  save: { gender: 'm', missionIdx: 5, stepIdx: 1, money: 500 },
  setup: async env => { await env.stand(490, -933, 494, -947, 0.14, 6.4); await sleep(700); },
  run: async env => {
    await env.at(0.5); await env.swipe(295, 385, 170, 385, { id: 2, ms: 540, steps: 14 });
    await env.at(1.2); await env.swipe(170, 385, 290, 385, { id: 2, ms: 540, steps: 14 });
    await env.at(2.1); await env.tapSel('#tb-e'); await env.waitModal();
    const t = await env.page.evaluate(() => document.querySelector('.modal-title')?.textContent || '');
    if (!/частный сектор/.test(t)) throw new Error('Expected private sector modal, got: ' + t);
    await env.at(3.6); await env.tapSel('#poi-main'); await sleep(500);
    await env.at(4.7); await env.tapSel('.modal-actions .btn-primary'); await env.waitGone(); await sleep(150);
    await env.at(5.3); await env.swipe(295, 385, 160, 385, { id: 2, ms: 580, steps: 16 });
    await env.at(6.25); await env.swipe(160, 385, 305, 385, { id: 2, ms: 600, steps: 16 });
    await env.at(7.25); await env.stick(0.75, -0.4, 1500);               // walk around the fence to the neighbours
    await env.at(9.1); await env.stick(0, -1, 2700);                      // stroll along the village lane
    await env.at(12.1); await env.swipe(285, 385, 180, 385, { id: 2, ms: 520, steps: 14 });
    await env.at(13.0); await env.stick(0, -1, 1000);
  }
});

// 12 — sunset at Kopyshchanskoye Lake, mission "Озеро за лесом"
SCENARIOS.push({
  id: '12', slug: 'ozero-na-zakate', title: 'Озеро на закате', date: '2026-07-10', time: '21:15', poster: 2.0,
  desc: 'Июльский закат на Копыщанском озере: миссия «Озеро за лесом», +500 BYN и прогулка вдоль воды.',
  save: { gender: 'm', missionIdx: 7, stepIdx: 0, money: 500 },
  setup: async env => {
    const l = await env.page.evaluate(() => { const p = __K.W.pois.find(p => p.id === 'lake'); return { x: p.x, z: p.z }; });
    await env.stand(l.x - 6.5, l.z - 1, l.x + 4, l.z + 14, 0.12, 7.5); await sleep(4200); // collectible toast fades out
  },
  run: async env => {
    await env.at(0.45); await env.swipe(290, 385, 175, 385, { id: 2, ms: 540, steps: 14 });
    await env.at(1.15); await env.swipe(175, 385, 290, 385, { id: 2, ms: 540, steps: 14 });
    await env.at(2.05); await env.tapSel('#tb-e'); await env.waitModal();
    const t = await env.page.evaluate(() => document.querySelector('.modal-title')?.textContent || '');
    if (!/озеро/i.test(t)) throw new Error('Expected lake modal, got: ' + t);
    await env.at(3.55); await env.tapSel('#poi-main'); await sleep(500);
    await env.at(4.65); await env.tapSel('.modal-actions .btn-primary'); await env.waitGone(); await sleep(150);
    await env.at(5.25); await env.swipe(300, 385, 170, 385, { id: 2, ms: 560, steps: 14 });
    await env.at(6.2); await env.stick(0, -1, 2500);                      // walk toward the lake shore
    await env.at(9.05); await env.swipe(285, 385, 185, 385, { id: 2, ms: 520, steps: 14 });
    await env.at(9.95); await env.stick(0.55, -0.55, 1400);               // turn and stroll along the water
    await env.at(11.65); await env.stick(0, -1, 2300);
  }
});

for (const sc of SCENARIOS) sc.file = `${sc.id}-${sc.slug}.mp4`;

// ============================================================================
//  Recording / encoding pipeline
// ============================================================================
async function recordScene(browser, sc) {
  const outPath = path.join(OUT_DIR, sc.file);
  const ctx = await browser.newContext({
    viewport: VIEW, deviceScaleFactor: DSF, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
  });
  if (sc.save) {
    const data = { v: 2, gender: 'f', money: 300, missionIdx: 0, stepIdx: 0, items: {}, collected: [], finished: false, planeBonus: false, started: true, pos: { x: -380, z: -18 }, ts: Date.now(), ...sc.save };
    await ctx.addInitScript(([key, val]) => { try { localStorage.setItem(key, val); } catch (e) {} }, [SAVE_KEY, JSON.stringify(data)]);
  }
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  const env = new Env(page, cdp);
  let ok = false;
  try {
    const url = `http://127.0.0.1:${PORT}/index.html?demo=1&date=${sc.date}&time=${sc.time}&nolock=1&touch=1`;
    await page.goto(url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => window.__K && window.__K.phase === 'menu', null, { timeout: 60000 });
    await page.waitForFunction(() => { const l = document.getElementById('loading'); return l && getComputedStyle(l).visibility === 'hidden'; }, null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
    await injectTouchViz(page); await sleep(600);
    // prepare the scene before recording (menu for 01; pre-seeded game + camera for all others)
    if (sc.id === '01') { /* timeline starts on the start screen */ }
    else {
      await env.tapSel('#btn-play'); await sleep(5950);                   // let the first-launch toasts fade out
      if (sc.setup) await sc.setup(env);
      await sleep(1300);
    }
    if (STILLS) { await page.screenshot({ path: path.join(STILL_DIR, sc.id + '-pre.png') }); console.log('STILL', sc.id, sc.title); await ctx.close(); return true; }

    // start screencast
    const frames = []; let firstResolve = null; const firstFrame = new Promise(r => { firstResolve = r; });
    const onFrame = ev => {
      frames.push({ ts: ev.metadata.timestamp, data: ev.data });
      cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
      if (firstResolve) { firstResolve(); firstResolve = null; }
    };
    cdp.on('Page.screencastFrame', onFrame);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 86, maxWidth: REC_W, maxHeight: REC_H, everyNthFrame: 1 });
    await Promise.race([firstFrame, sleep(4000)]);
    await sleep(140);
    env.t0 = performance.now();
    const tStart = performance.now();
    // run the scenario timeline
    await sc.run(env);
    await env.at(14.35);                                                  // hold the final shot; UI shows 15.0 s total
    const tEnd = performance.now();
    await cdp.send('Page.stopScreencast').catch(() => {});
    cdp.off('Page.screencastFrame', onFrame);
    await sleep(150);
    console.log(`     captured ${frames.length} frames, timeline ${((tEnd - tStart) / 1000).toFixed(1)}s (must be <= 15.0s), console errors: ${errors.length}`);
    if (errors.length) console.log('     ERRORS:', errors.slice(0, 4));
    if (frames.length < 20) throw new Error('Too few frames captured: ' + frames.length);

    // write frames & concat list
    const fdir = path.join(TMP_ROOT, sc.id);
    fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir, { recursive: true });
    const firstTs = frames[0].ts, cutoff = firstTs + DURATION;
    const keep = frames.filter(f => f.ts < cutoff - 0.002);
    if (!keep.length) throw new Error('No frames within duration');
    let list = 'ffconcat version 1.0\n';
    keep.forEach((f, i) => {
      const name = 'f' + String(i + 1).padStart(5, '0') + '.jpg';
      fs.writeFileSync(path.join(fdir, name), Buffer.from(f.data, 'base64'));
      const nextTs = i + 1 < keep.length ? Math.min(keep[i + 1].ts, cutoff) : cutoff;
      const dur = Math.max(0.001, nextTs - f.ts);
      list += `file '${name}'\nduration ${dur.toFixed(6)}\n`;
    });
    list += `file 'f${String(keep.length).padStart(5, '0')}.jpg'\n`;
    fs.writeFileSync(path.join(fdir, 'list.txt'), list);
    console.log(`     encoding ${keep.length} frames -> ${OUT_W}x${OUT_H}@${FPS} ...`);
    const ff = spawnSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-vf', `fps=${FPS},scale=${OUT_W}:${OUT_H}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'medium', '-crf', CRF, '-profile:v', 'high', '-level', '4.2', '-movflags', '+faststart', '-t', String(DURATION), '-an', outPath], { cwd: fdir, encoding: 'utf8', timeout: 300000 });
    if (ff.status !== 0) throw new Error('ffmpeg failed: ' + (ff.stderr || ff.error));
    fs.rmSync(fdir, { recursive: true, force: true });
    // poster frame for README
    const posterPath = path.join(POSTER_DIR, `video-${sc.id}.jpg`);
    const pf = spawnSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(sc.poster ?? 6.5), '-i', outPath, '-frames:v', '1', '-vf', 'scale=405:720:flags=lanczos', '-q:v', '3', posterPath], { encoding: 'utf8', timeout: 60000 });
    if (pf.status !== 0) console.log('     poster warning:', (pf.stderr || '').slice(0, 200));
    const info = probe(outPath);
    console.log(`     DONE ${sc.id} ${sc.file} | ${info.duration}s | ${info.sizeMB} MB | ${info.w}x${info.h} | avg ${(keep.length / DURATION).toFixed(1)} fps source`);
    ok = (errors.length === 0);
  } catch (e) {
    console.error('FAIL', sc.id, sc.slug, '-', e.message);
    try { await page.screenshot({ path: path.join(FAIL_DIR, sc.id + '.png') }); } catch (e2) {}
    process.exitCode = 1;
  } finally { await ctx.close().catch(() => {}); }
  return ok;
}

function probe(file) {
  const r = spawnSync(FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration,size', '-of', 'json', file], { encoding: 'utf8', timeout: 30000 });
  let duration = 0, size = 0, w = 0, h = 0, fps = '';
  try { const j = JSON.parse(r.stdout); duration = +j.format.duration; size = +j.format.size; w = j.streams[0].width; h = j.streams[0].height; fps = j.streams[0].r_frame_rate; } catch (e) {}
  return { duration: +duration.toFixed(2), sizeMB: +(size / 1048576).toFixed(2), bytes: size, w, h, fps };
}

function writeManifest() {
  const items = [];
  for (const sc of SCENARIOS) {
    const fp = path.join(OUT_DIR, sc.file);
    if (!fs.existsSync(fp)) continue;
    const p = probe(fp);
    items.push({ id: sc.id, title: sc.title, description: sc.desc, file: 'videos/' + sc.file, poster: 'docs/screenshots/video-' + sc.id + '.jpg', duration: p.duration, width: p.w, height: p.h, fps: p.fps, bytes: p.bytes, date: sc.date, time: sc.time });
  }
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify({ generated: new Date().toISOString(), format: `${OUT_W}x${OUT_H}`, fps: FPS, duration: DURATION, count: items.length, videos: items }, null, 2));
}

// ---------- main ----------
if (!fs.existsSync(CHROME)) { console.error('Chrome not found:', CHROME); process.exit(2); }
if (!STILLS && !fs.existsSync(FFMPEG) && spawnSync(FFMPEG, ['-version']).status !== 0) { console.error('ffmpeg not found:', FFMPEG); process.exit(2); }
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--mute-audio', '--disable-dev-shm-usage', '--hide-scrollbars'] });
let bad = 0;
for (const sc of SCENARIOS) {
  if (ONLY.length && !ONLY.includes(sc.id)) continue;
  const outPath = path.join(OUT_DIR, sc.file);
  if (!STILLS && !FORCE && fs.existsSync(outPath)) { console.log('SKIP', sc.id, sc.slug, '(already exists, use --force)'); continue; }
  console.log(`\n=== ${sc.id} ${sc.title} (${sc.date} ${sc.time}) ===`);
  const ok = await recordScene(browser, sc);
  if (!ok) bad++;
}
await browser.close();
server.close();
writeManifest();
console.log(bad ? `\nFinished with ${bad} failed scene(s).` : '\nAll selected scenes recorded successfully.');
process.exit(bad || process.exitCode ? 1 : 0);
