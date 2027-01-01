// Live GitHub Pages verification in real Chrome against https://kbaltsevich.github.io/kopische/
import fs from 'fs'; import { createRequire } from 'module';
const require=createRequire(process.env.PLAYWRIGHT_CORE_PATH || 'C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium }=require('playwright-core');
const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--mute-audio','--window-size=1366,768'] });
const page=await browser.newPage({viewport:{width:1366,height:768}}); const errors=[];
page.on('pageerror',e=>errors.push('PAGEERROR: '+e.message)); page.on('console',m=>{ if(m.type()==='error') errors.push('CONSOLE: '+m.text()); });
const url='https://kbaltsevich.github.io/kopische/?live='+Date.now();
await page.goto(url,{waitUntil:'load',timeout:90000}); await page.waitForFunction(()=>window.__K&&window.__K.phase==='menu',null,{timeout:60000}); await page.waitForTimeout(1000);
const title=await page.evaluate(()=>document.querySelector('.start-title-wrap h1').textContent); const facts=await page.evaluate(()=>document.querySelector('.start-facts').innerText.replace(/\s+/g,' '));
await page.screenshot({path:'screenshots/live-menu.png'});
// live real-time mode: season/holiday must reflect the real Minsk date (28 Dec 2026 -> winter holidays)
const live=await page.evaluate(()=>({season:__K.season,holiday:__K.HOLIDAY,now:__K.now()}));
await page.click('#btn-play'); await page.waitForTimeout(500); const chooser=await page.evaluate(()=>({shown:document.querySelectorAll('[data-gender]').length===2,title:document.querySelector('.modal-title')?.textContent||''}));
await page.click('[data-gender="f"]'); await page.waitForTimeout(1100);
const state=await page.evaluate(()=>({phase:__K.phase,gender:__K.state.gender,missions:__K.MISSIONS.length,target:__K.target&&__K.target.name,holiday:__K.holiday,season:__K.season,title:document.getElementById('mission-title').textContent,mission6:__K.MISSIONS[5].desc,terrain:__K.terrain.info,terrainMesh:!!window.__terrainMesh,squareElev:+__K.terrain.elev(-367,-28).toFixed(1),lakeElev:+__K.terrain.elev(833.6,635.3).toFixed(1),lego:window.__legoStats,poi215:__K.W.pois.length,hasWildberries:__K.W.pois.some(p=>p.name==='Wildberries'),hasParking21v:__K.W.buildings.some(b=>b.parkingPodium),school2:__K.W.buildings.some(b=>b.k==='school'&&/Камова, 15/.test(b.addr||'')),lakesCarved:__K.waters().filter(w=>w.carve).length,fsBtn:!!document.getElementById('btn-fullscreen')}));
await page.screenshot({path:'screenshots/live-play.png'});
console.log(JSON.stringify({url,title,facts,chooser,state,live,errors},null,2));
const ok=state.phase==='playing'&&state.gender==='f'&&state.missions===13&&chooser.shown&&/КОПИЩЕ/.test(title)&&errors.length===0&&state.terrainMesh&&state.terrain&&state.terrain.min<=-28&&/домового храма/.test(state.mission6)&&state.lego&&state.lego.studs>1500&&state.lego.entrances>120&&state.lego.signs>=130&&state.lego.parking21v===true&&state.hasWildberries&&state.hasParking21v&&state.school2&&state.lakesCarved>=2&&state.fsBtn; console.log('LIVE CHECK:',ok?'PASS':'FAIL');
await browser.close(); process.exit(ok?0:1);
