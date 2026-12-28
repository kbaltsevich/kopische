// Automated gameplay test: runs all missions, driving, collectibles, map/pause, save/load in real Chrome.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require=createRequire('C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium }=require('playwright-core');
const root=process.cwd(); const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json'};
const server=http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html'; const fp=path.join(root,p); if(!fs.existsSync(fp)){res.writeHead(404);res.end();return;} res.writeHead(200,{'Content-Type':mime[path.extname(fp)]||'application/octet-stream'}); fs.createReadStream(fp).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r)); const port=server.address().port;
const outDir='screenshots/playtest'; fs.mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--mute-audio','--window-size=1366,768'] });
const ctx=await browser.newContext({ viewport:{width:1366,height:768} }); const page=await ctx.newPage();
const errors=[]; page.on('pageerror',e=>errors.push('PAGEERROR: '+e.message+'\n'+(e.stack||'').split('\n').slice(0,4).join('\n'))); page.on('console',m=>{ if(m.type()==='error') errors.push('CONSOLE: '+m.text()); });
const results=[]; const check=(name,cond,info='')=>{ results.push([name,!!cond,info]); console.log((cond?'PASS':'FAIL')+' | '+name+(info?' | '+info:'')); };
await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&date=2026-09-15&time=13:00&nolock=1`, {waitUntil:'load', timeout:90000});
await page.waitForFunction(()=>window.__K && window.__K.phase==='menu', null, {timeout:60000});
await page.click('#btn-play'); await page.waitForTimeout(900);
const st=async()=>await page.evaluate(()=>({phase:__K.phase, m:__K.state.missionIdx, s:__K.state.stepIdx, money:__K.state.money, finished:__K.state.finished, collected:__K.state.collected.size, target:__K.target&&__K.target.id, step:__K.step&&(__K.step.target||__K.step.type||''), inCar:__K.player.inCar, modal:!!document.querySelector('#modal-root:not(.hidden)'), modalTitle:document.querySelector('.modal-title')?.textContent||''}));
const focus=async(id)=>{ const ok=await page.evaluate(id=>{ const r=__K.focusPoi(id); return r?{x:__K.player.x,z:__K.player.z,poi:r.poi.name}:null; }, id); await page.waitForTimeout(450); return ok; };
const waitModal=async()=>{ await page.waitForSelector('#modal-root:not(.hidden) .modal',{timeout:5000}); await page.waitForTimeout(120); };
const doPoi=async(id,label)=>{ const f=await focus(id); await page.waitForTimeout(250); const near=await page.evaluate(()=>__K.currentPOI&&{id:__K.currentPOI.id,mid:__K.currentPOI.mid,name:__K.currentPOI.name}); if(!near){ check(label+' prompt',false,'no POI in range; focused '+JSON.stringify(f)); return false; } await page.keyboard.press('e'); await waitModal().catch(()=>{}); const hasMain=await page.$('#poi-main'); if(!hasMain){ check(label+' main action button',false,'modal: '+await page.evaluate(()=>document.querySelector('.modal-title')?.textContent)); return false; } await page.click('#poi-main'); await page.waitForTimeout(300); return true; };
// 1. welcome
let s=await st(); check('start state', s.phase==='playing'&&s.m===0&&s.s===0&&s.target==='main_square', JSON.stringify(s));
check('welcome step', await doPoi('main_square','welcome')); s=await st(); check('mission 1 complete', s.m===1&&s.money===400&&s.modal, JSON.stringify(s)); await page.screenshot({path:path.join(outDir,'01-mission-complete.png')}); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(350);
// 2. coffee + kostel
check('coffee buy step', await doPoi('prosta_kava','coffee')); s=await st(); check('coffee step', s.m===1&&s.s===1&&s.money===395, JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
check('kostel visit', await doPoi('kostel','kostel')); s=await st(); check('mission 2 complete', s.m===2&&s.money===515, JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
// 3. school
check('school visit', await doPoi('school1','school')); s=await st(); check('mission 3 complete', s.m===3&&s.money===655, JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
// 4. enter car, drive, exit, gippo
const car=await page.evaluate(()=>{ const p=__K.player; let best=-1,bd=1e9; __K.fleet.forEach((c,i)=>{ if(c.type!=='parked')return; const d=Math.hypot(c.x-p.x,c.z-p.z); if(d<bd){bd=d;best=i;} }); return {i:best,x:__K.fleet[best].x,z:__K.fleet[best].z,angle:__K.fleet[best].angle,model:__K.fleet[best].model}; });
console.log('nearest parked car', JSON.stringify(car));
await page.evaluate(({x,z})=>{ __K.teleport(x+2.2,z); }, car); await page.waitForTimeout(350);
const nearCar=await page.evaluate(()=>({prompt:document.querySelector('#prompts').innerText, car:__K.fleet.filter(c=>c.type==='parked').map(c=>Math.round(Math.hypot(c.x-__K.player.x,c.z-__K.player.z)*10)/10).sort((a,b)=>a-b)[0]}));
await page.keyboard.press('f'); await page.waitForTimeout(350); s=await st(); check('enter car via F', s.inCar===true&&s.s===1, JSON.stringify(s)+' '+JSON.stringify(nearCar));
const before=await page.evaluate(()=>{ const c=__K.fleet[__K.player.carIdx]; return {x:c.x,z:c.z}; });
await page.keyboard.down('w'); await page.waitForTimeout(1800); await page.keyboard.up('w'); await page.waitForTimeout(250);
const after=await page.evaluate(()=>{ const c=__K.fleet[__K.player.carIdx]; return {x:c.x,z:c.z,speed:c.speed,angle:c.angle,kmh:Math.round(Math.abs(c.speed)*3.6),hud:document.querySelector('#speed-val').textContent}; });
check('drive forward', Math.hypot(after.x-before.x,after.z-before.z)>6 && after.speed>2, JSON.stringify({dist:Math.hypot(after.x-before.x,after.z-before.z).toFixed(1),speed:after.speed.toFixed(1),hud:after.hud})); await page.screenshot({path:path.join(outDir,'02-driving.png')});
// handbrake stop
await page.keyboard.down('Space'); await page.waitForTimeout(1300); await page.keyboard.up('Space'); await page.waitForTimeout(150); const stopped=await page.evaluate(()=>Math.abs(__K.fleet[__K.player.carIdx].speed)); check('handbrake stops car', stopped<0.6, 'speed='+stopped.toFixed(2));
await page.keyboard.press('f'); await page.waitForTimeout(300); s=await st(); check('exit car via F', s.inCar===false, JSON.stringify(s));
check('gippo buy', await doPoi('gippo','gippo')); s=await st(); check('mission 4 complete', s.m===4&&s.money===855, JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
// 5. memory
check('memorial', await doPoi('memorial','memorial')); s=await st(); check('mission 5 complete', s.m===5&&s.money===1035, JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
// 6. lopatina: orthodox + private sector
check('orthodox', await doPoi('orthodox','orthodox')); s=await st(); check('orthodox step', s.m===5&&s.s===1&&s.target==='private_sector', JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300); await page.screenshot({path:path.join(outDir,'03-old-village.png')});
check('private sector', await doPoi('private_sector','private')); s=await st(); check('mission 6 complete', s.m===6&&s.money===1255, JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
// 7. kedr
check('fountain', await doPoi('fountain','fountain')); s=await st(); check('fountain step', s.m===6&&s.s===1&&s.target==='vitruvian', JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
check('vitruvian', await doPoi('vitruvian','vitruvian')); s=await st(); check('mission 7 complete', s.m===7&&s.money===1515, JSON.stringify(s)); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
// 8. lake
check('lake', await doPoi('lake','lake')); s=await st(); check('final mission complete', s.m===8&&s.finished===true&&s.money===2015, JSON.stringify(s)); await page.screenshot({path:path.join(outDir,'04-final.png')}); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(350);
// collectible
const col=await page.evaluate(()=>{ const c=__K.W.collectibles[0]; const t={x:c.x+0.7,z:c.z}; return c; }); await page.evaluate(({x,z})=>__K.teleport(x+0.7,z),col); await page.waitForTimeout(500); s=await st(); check('collect paper plane', s.collected===1&&s.money===2040, JSON.stringify(s));
// AI / NPC motion
const aiBefore=await page.evaluate(()=>{ const c=__K.fleet.find(c=>c.type==='ai'); return c?{x:c.x,z:c.z}:null; }); await page.waitForTimeout(1700); const aiAfter=await page.evaluate(()=>{ const c=__K.fleet.find(c=>c.type==='ai'); return c?{x:c.x,z:c.z}:null; }); check('AI traffic moves', aiBefore&&aiAfter&&Math.hypot(aiAfter.x-aiBefore.x,aiAfter.z-aiBefore.z)>1.5, JSON.stringify({moved:aiBefore&&aiAfter?Math.hypot(aiAfter.x-aiBefore.x,aiAfter.z-aiBefore.z).toFixed(1):null}));
// pause & map
await page.keyboard.press('Escape'); await page.waitForTimeout(500); s=await st(); check('Esc opens pause', s.phase==='paused'&&/Копище ждёт/.test(s.modalTitle), JSON.stringify(s)); await page.screenshot({path:path.join(outDir,'05-pause.png')});
await page.click('#pm-map'); await page.waitForTimeout(600); check('map opens from pause', await page.evaluate(()=>!!document.querySelector('#bigmap')&&__K.phase==='paused')); await page.screenshot({path:path.join(outDir,'06-map.png')});
const mb=await page.evaluate(()=>{ const c=document.querySelector('#bigmap').getBoundingClientRect(); return {x:c.left+c.width/2,y:c.top+c.height/2}; }); await page.mouse.move(mb.x,mb.y); await page.mouse.wheel(0,-500); await page.waitForTimeout(300); await page.screenshot({path:path.join(outDir,'07-map-zoom.png')});
await page.click('.modal-close'); await page.waitForTimeout(450); s=await st(); check('map close returns to pause', s.phase==='paused'&&/Копище ждёт/.test(s.modalTitle), JSON.stringify(s));
await page.click('#pm-resume'); await page.waitForTimeout(450); s=await st(); check('resume from pause', s.phase==='playing'&&!s.modal, JSON.stringify(s));
// save & reload
await page.waitForTimeout(700); await page.reload({waitUntil:'load'}); await page.waitForFunction(()=>window.__K && window.__K.phase==='menu', null, {timeout:60000}); await page.click('#btn-play'); await page.waitForTimeout(900); s=await st(); check('progress restored after reload', s.m===8&&s.finished===true&&s.money===2040&&s.collected===1, JSON.stringify(s));
// reset
await page.keyboard.press('Escape'); await page.waitForTimeout(400); await page.click('#pm-restart'); await page.waitForTimeout(350); await page.click('#confirm-restart'); await page.waitForTimeout(500); s=await st(); check('restart resets game', s.phase==='playing'&&s.m===0&&s.s===0&&s.money===300&&s.collected===0&&s.finished===false, JSON.stringify(s));
console.log('\nERRORS:', errors.length); errors.slice(0,8).forEach(e=>console.log(' - '+e));
const failed=results.filter(r=>!r[1]); console.log('SUMMARY: '+(results.length-failed.length)+'/'+results.length+' passed'); if(failed.length) console.log('FAILED:', failed.map(f=>f[0]+' '+f[2]).join(' || '));
fs.writeFileSync(path.join(outDir,'playtest-results.json'), JSON.stringify({results,errors},null,2));
await browser.close(); server.close(); process.exit(failed.length||errors.length?1:0);
