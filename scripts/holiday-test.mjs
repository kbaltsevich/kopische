// Christmas / New Year magic test: decorations, Star of Bethlehem, Santa flying, winter day & night, New Year.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require=createRequire(process.env.PLAYWRIGHT_CORE_PATH || 'C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium }=require('playwright-core');
const root=process.cwd(); const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json'};
const server=http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html'; const fp=path.join(root,p); if(!fs.existsSync(fp)){res.writeHead(404);res.end();return;} res.writeHead(200,{'Content-Type':mime[path.extname(fp)]||'application/octet-stream'}); fs.createReadStream(fp).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r)); const port=server.address().port; const outDir='screenshots/holiday'; fs.mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--mute-audio','--window-size=1366,768'] });
const errors=[]; const results=[]; const check=(name,cond,info='')=>{ results.push([name,!!cond,info]); console.log((cond?'PASS':'FAIL')+' | '+name+(info?' | '+info:'')); };
async function openDemo(date,time){ const ctx=await browser.newContext({viewport:{width:1366,height:768}}); const page=await ctx.newPage(); page.on('pageerror',e=>errors.push(date+' PAGEERROR: '+e.message)); page.on('console',m=>{ if(m.type()==='error') errors.push(date+' CONSOLE: '+m.text()); }); await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&date=${date}&time=${time}&nolock=1`,{waitUntil:'load',timeout:90000}); await page.waitForFunction(()=>window.__K&&window.__K.phase==='menu',null,{timeout:60000}); return {ctx,page}; }
// --- Christmas daytime ---
{
  const {ctx,page}=await openDemo('2026-12-28','13:00'); await page.waitForTimeout(1100);
  const title=await page.evaluate(()=>{ const h=document.querySelector('.start-title-wrap h1'); const r=h.getBoundingClientRect(); const c=document.querySelector('.start-content').getBoundingClientRect(); return {text:h.textContent,right:r.right,cRight:c.right,w:r.width}; }); check('start title shows full КОПИЩЕ', /КОПИЩЕ/.test(title.text)&&title.right<=1366, JSON.stringify(title)); await page.screenshot({path:path.join(outDir,'01-christmas-menu.png')});
  await page.click('#btn-play'); await page.waitForTimeout(350); if(await page.$('[data-gender="m"]')) await page.click('[data-gender="m"]'); await page.waitForTimeout(1500);
  let h=await page.evaluate(()=>({active:__K.HOLIDAY.active,newYear:__K.HOLIDAY.newYear,decor:__K.holiday,season:__K.season,body:document.body.classList.contains('holiday'),date:document.getElementById('env-date').textContent})); check('holiday decorations active on Dec 28', h.active&&!h.newYear&&h.season==='winter'&&h.decor&&h.decor.trees>=1&&h.decor.lampSprites>0&&h.decor.star&&h.body, JSON.stringify(h));
  await page.evaluate(()=>{ __K.teleport(-367,-6,0.12); __K.cam.pitch=0.1; __K.cam.targetDist=8; __K.cam.curDist=8.5; }); await page.waitForTimeout(900); await page.screenshot({path:path.join(outDir,'02-christmas-square.png')});
  const star=await page.evaluate(()=>{ const sp=__K.scene.children.find(o=>o.isSprite&&o.scale.x>150); if(!sp) return null; const p=sp.position.clone().project(__K.camera); return {ndc:[p.x,p.y,p.z],op:sp.material.opacity,dist:sp.position.distanceTo(__K.camera.position)}; }); check('Star of Bethlehem visible in the sky', !!star&&Math.abs(star.ndc[0])<1.05&&Math.abs(star.ndc[1])<1.05&&star.op>0.4, JSON.stringify(star));
  // wait for Santa to launch (cooldown 5s)
  let santa=null; for(let i=0;i<16;i++){ await page.waitForTimeout(700); santa=await page.evaluate(()=>({active:__K.holiday.santaActive,t:__K.flight?undefined:undefined})); if(santa.active) break; }
  check('Santa Claus flies across the sky', !!santa&&santa.active, JSON.stringify(santa));
  if(santa&&santa.active){ const info=await page.evaluate(()=>{ const D=__K.holiday; // find santa group by large invisible flag: locate through scene
      // compute via debug hook: last sprite? Use scene group with 4 children clusters containing MeshBasic lantern; easier: expose from window if missing
      return window.__santaInfo||null; }); }
  // look toward Santa using exposed data if available
  let sd=await page.evaluate(()=>window.__santaDebug?window.__santaDebug():null);
  for(let i=0;i<30;i++){ const cur=await page.evaluate(()=>window.__santaDebug?window.__santaDebug():null); if(cur && cur.t/cur.dur>0.43 && cur.t/cur.dur<0.8){ sd=cur; break; } await page.waitForTimeout(500); }
  if(sd){ for(let k=0;k<3;k++){ const cur=await page.evaluate(()=>window.__santaDebug?window.__santaDebug():null); if(cur) sd=cur; await page.evaluate((sd)=>{ const p=__K.player; const dx=sd.x-p.x, dz=sd.z-p.z; __K.cam.yaw=Math.atan2(-dx,-dz); const horiz=Math.hypot(dx,dz); __K.cam.pitch=Math.max(-0.55,Math.min(0.4,Math.atan2(sd.y-2.6,horiz)-0.62)); __K.cam.targetDist=8; __K.cam.curDist=8; },sd); await page.waitForTimeout(320); }
    await page.screenshot({path:path.join(outDir,'03-santa-flight.png')}); check('Santa position above ground', sd.y>40&&sd.t/sd.dur>0.3, JSON.stringify({y:sd.y,f:(sd.t/sd.dur).toFixed(2)})); }
  await ctx.close();
}
// --- Christmas night ---
{
  const {ctx,page}=await openDemo('2026-12-28','20:30'); await page.waitForTimeout(1000); await page.screenshot({path:path.join(outDir,'04-christmas-night-menu.png')}); await page.click('#btn-play'); await page.waitForTimeout(350); if(await page.$('[data-gender="m"]')) await page.click('[data-gender="m"]'); await page.waitForTimeout(1400);
  await page.evaluate(()=>{ __K.teleport(-367,-6,0.12); __K.cam.pitch=0.08; __K.cam.targetDist=8; __K.cam.curDist=8.5; }); await page.waitForTimeout(1100); await page.screenshot({path:path.join(outDir,'05-christmas-night-square.png')});
  const night=await page.evaluate(()=>({el:__K.ENV.solar.elDeg,lights:__K.ENV.nightLights,starOp:__K.holiday.star?__K.scene.children.find(o=>o.isSprite&&o.scale.x>150)?.material.opacity:null,decor:__K.holiday})); check('night lighting + star glow on holiday', night.el<-6&&night.lights>0.8&&night.starOp>0.65, JSON.stringify(night));
  let santa=null; for(let i=0;i<14;i++){ await page.waitForTimeout(700); santa=await page.evaluate(()=>window.__santaDebug?window.__santaDebug():null); if(santa) break; }
  if(santa){ await page.evaluate((sd)=>{ const p=__K.player; const dx=sd.x-p.x, dz=sd.z-p.z; __K.cam.yaw=Math.atan2(-dx,-dz); __K.cam.pitch=-0.12; __K.cam.targetDist=8; __K.cam.curDist=8; },santa); await page.waitForTimeout(450); await page.screenshot({path:path.join(outDir,'06-santa-night.png')}); }
  await ctx.close();
}
// --- New Year night ---
{
  const {ctx,page}=await openDemo('2026-12-31','23:50'); await page.waitForTimeout(900); await page.screenshot({path:path.join(outDir,'07-newyear-menu.png')}); await page.click('#btn-play'); await page.waitForTimeout(350); if(await page.$('[data-gender="m"]')) await page.click('[data-gender="m"]'); await page.waitForTimeout(1400);
  const ny=await page.evaluate(()=>({active:__K.HOLIDAY.active,newYear:__K.HOLIDAY.newYear,decor:__K.holiday,date:document.getElementById('env-date').textContent,season:__K.season})); check('New Year mode on Dec 31', ny.active&&ny.newYear&&ny.decor&&ny.decor.trees>=1&&/Новый год/.test(ny.date), JSON.stringify(ny));
  await page.evaluate(()=>{ __K.teleport(-367,-6,0.12); __K.cam.pitch=0.08; __K.cam.targetDist=8; __K.cam.curDist=8.5; }); await page.waitForTimeout(1100); await page.screenshot({path:path.join(outDir,'08-newyear-square.png')});
  await ctx.close();
}
// --- Non-holiday control ---
{
  const {ctx,page}=await openDemo('2026-09-15','13:00'); await page.click('#btn-play'); await page.waitForTimeout(350); if(await page.$('[data-gender="m"]')) await page.click('[data-gender="m"]'); await page.waitForTimeout(900);
  const nh=await page.evaluate(()=>({active:__K.HOLIDAY.active,decor:__K.holiday,body:document.body.classList.contains('holiday')})); check('no holiday decorations in September', !nh.active&&!nh.decor&&!nh.body, JSON.stringify(nh)); await ctx.close();
}
console.log('\nERRORS:',errors.length); errors.slice(0,8).forEach(e=>console.log(' - '+e));
const failed=results.filter(r=>!r[1]); console.log('SUMMARY: '+(results.length-failed.length)+'/'+results.length+' passed'); if(failed.length) console.log('FAILED: '+failed.map(f=>f[0]+' '+f[2]).join(' || '));
fs.writeFileSync(path.join(outDir,'holiday-results.json'),JSON.stringify({results,errors},null,2));
await browser.close(); server.close(); process.exit(failed.length||errors.length?1:0);
