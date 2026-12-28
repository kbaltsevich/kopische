// Local smoke test: serves the project, opens index.html in Chrome via Playwright, collects errors & screenshots.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require=createRequire(process.env.PLAYWRIGHT_CORE_PATH || 'C:/Users/kanst/AppData/Local/Temp/opencode/tools/');
const { chromium } = require('playwright-core');
const root=process.cwd();
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html'; const fp=path.join(root,p); if(!fp.startsWith(root)||!fs.existsSync(fp)){res.writeHead(404);res.end('nf');return;} res.writeHead(200,{'Content-Type':mime[path.extname(fp)]||'application/octet-stream'}); fs.createReadStream(fp).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
const query=process.env.QUERY||'demo=1&date=2026-09-15&time=13:00&nolock=1';
const outDir=process.argv[2]||'screenshots/tmp'; fs.mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--disable-dev-shm-usage','--mute-audio','--window-size=1600,900'] });
const page=await browser.newPage({ viewport:{width:1600,height:900}, deviceScaleFactor:1 });
const logs=[]; const errors=[];
page.on('console',m=>{ const t=m.type(); const txt=m.text(); logs.push(`[${t}] ${txt}`); if(t==='error') errors.push(txt); });
page.on('pageerror',e=>{ errors.push('PAGEERROR: '+e.message+'\n'+(e.stack||'').slice(0,1200)); });
page.on('requestfailed',r=>{ if(!r.url().startsWith('data:')) errors.push('REQFAIL: '+r.url()+' '+r.failure()?.errorText); });
const t0=Date.now();
await page.goto(`http://127.0.0.1:${port}/index.html?${query}`, { waitUntil:'load', timeout:120000 });
let ready=false;
try { await page.waitForFunction(()=>window.__K && window.__K.phase==='menu', null, {timeout:75000}); ready=true; } catch(e){ console.log('Not ready in time:', e.message.split('\n')[0]); }
console.log('ready', ready, 'in', ((Date.now()-t0)/1000).toFixed(1)+'s');
if(ready){
  const stats=await page.evaluate(()=>window.__K.stats());
  console.log('stats', JSON.stringify(stats));
  await page.waitForTimeout(1800);
  await page.screenshot({path:path.join(outDir,'01-menu.png')});
  // begin playing through real UI click
  await page.click('#btn-play'); await page.waitForTimeout(350); if(await page.$('[data-gender="m"]')) await page.click('[data-gender="m"]');
  await page.waitForTimeout(1600);
  const st=await page.evaluate(()=>({phase:window.__K.phase, mission:window.__K.state.missionIdx, step:window.__K.state.stepIdx, target:window.__K.target&&window.__K.target.name, player:[window.__K.player.x,window.__K.player.z], fps:window.__K.fps||null}));
  console.log('after play', JSON.stringify(st));
  await page.screenshot({path:path.join(outDir,'02-play.png')});
} else {
  await page.screenshot({path:path.join(outDir,'00-fail.png')}).catch(()=>{});
  const err=await page.evaluate(()=>window.__K_ERROR||null).catch(()=>null); if(err) console.log('K_ERROR', err);
}
if(errors.length){ console.log('\nERRORS ('+errors.length+'):'); errors.slice(0,14).forEach(e=>console.log(' - '+e.slice(0,700))); } else console.log('\nNo console/page errors.');
const warns=logs.filter(l=>l.startsWith('[warning]')); if(warns.length) console.log('warnings:', warns.slice(0,6).join(' | ').slice(0,1200));
fs.writeFileSync(path.join(outDir,'smoke-log.txt'), logs.join('\n'));
await browser.close(); server.close();
