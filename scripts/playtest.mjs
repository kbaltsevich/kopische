// Automated gameplay test: runs all missions, driving, collectibles, map/pause, save/load in real Chrome.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require=createRequire(process.env.PLAYWRIGHT_CORE_PATH || 'C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium }=require('playwright-core');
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
await page.click('#btn-play'); await page.waitForTimeout(450);
const chooser=await page.evaluate(()=>({shown:!!document.querySelector('[data-gender="m"]')&&!!document.querySelector('[data-gender="f"]'),title:document.querySelector('.modal-title')?.textContent||'',phase:__K.phase})); check('first launch asks to choose a character (boy or girl)', chooser.shown&&/Кто вы/.test(chooser.title)&&chooser.phase==='menu', JSON.stringify(chooser)); await page.screenshot({path:path.join(outDir,'00-character.png')});
await page.click('[data-gender="f"]'); await page.waitForTimeout(1000);
const st=async()=>await page.evaluate(()=>({phase:__K.phase, m:__K.state.missionIdx, s:__K.state.stepIdx, money:__K.state.money, finished:__K.state.finished, collected:__K.state.collected.size, gender:__K.state.gender, target:__K.target&&__K.target.id, step:__K.step&&(__K.step.target||__K.step.type||''), inCar:__K.player.inCar, modal:!!document.querySelector('#modal-root:not(.hidden)'), modalTitle:document.querySelector('.modal-title')?.textContent||''}));
const focus=async(id)=>{ const ok=await page.evaluate(id=>{ const r=__K.focusPoi(id); return r?{x:__K.player.x,z:__K.player.z,poi:r.poi.name}:null; }, id); await page.waitForTimeout(450); return ok; };
const waitModal=async()=>{ await page.waitForSelector('#modal-root:not(.hidden) .modal',{timeout:5000}); await page.waitForTimeout(120); };
const doPoi=async(id,label)=>{ const f=await focus(id); await page.waitForTimeout(250); const near=await page.evaluate(()=>__K.currentPOI&&{id:__K.currentPOI.id,mid:__K.currentPOI.mid,name:__K.currentPOI.name}); if(!near){ check(label+' prompt',false,'no POI in range; focused '+JSON.stringify(f)); return false; } await page.keyboard.press('e'); await waitModal().catch(()=>{}); const hasMain=await page.$('#poi-main'); if(!hasMain){ check(label+' main action button',false,'modal: '+await page.evaluate(()=>document.querySelector('.modal-title')?.textContent)); return false; } await page.click('#poi-main'); await page.waitForTimeout(300); return true; };
// 1. welcome
let s=await st(); check('start state (girl chosen)', s.phase==='playing'&&s.m===0&&s.s===0&&s.target==='main_square'&&s.gender==='f', JSON.stringify(s));
const terrain=await page.evaluate(()=>({...__K.terrain.info, square:+__K.terrain.elev(-367,-28).toFixed(1), lake:+__K.terrain.elev(833.6,635.3).toFixed(1), airfield:+__K.terrain.elev(-1080,420).toFixed(1), highest:+__K.terrain.elev(1660,-760).toFixed(1), mesh:!!window.__terrainMesh}));
check('real SRTM terrain integrated (58 m relief, ~90 m grid)', terrain.min<=-28&&terrain.max>=30&&terrain.mesh&&terrain.airfield-terrain.lake>25&&terrain.highest-terrain.lake>40, JSON.stringify(terrain));
const lego=await page.evaluate(()=>window.__legoStats||null);
check('LEGO x Minecraft kit: roof studs, entrances, signs and 21V parking podium', !!lego&&lego.studs>1500&&lego.entrances>120&&lego.signs>=130&&lego.parking21v===true&&lego.pSigns>=3, JSON.stringify(lego));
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
check('lake', await doPoi('lake','lake')); s=await st(); check('mission 8 lake complete', s.m===8&&s.finished===false&&s.money===2015, JSON.stringify(s)); await page.screenshot({path:path.join(outDir,'04-lake.png')}); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(300);
const stepOnly=async(id,label)=>{ const ok=await doPoi(id,label); if(!ok) check(label+' interaction',false); s=await st(); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(280); return s; };
// 9 art walk
await stepOnly('art_giraffe','art giraffe'); s=await stepOnly('art_light','art light'); check('mission 9 art walk complete', s.m===9&&s.money===2175, JSON.stringify(s));
// 10 chess
await stepOnly('art_chess','art chess'); s=await stepOnly('art_stone','art stone'); check('mission 10 chess complete', s.m===10&&s.money===2335, JSON.stringify(s));
// 11 sky calling
await stepOnly('art_plane','art plane'); s=await stepOnly('propeller','propeller'); check('mission 11 sky calling complete', s.m===11&&s.money===2535, JSON.stringify(s));
// 12 old signs
await stepOnly('art_snails','art snails'); s=await stepOnly('art_lamp','art lamp'); check('mission 12 old signs complete', s.m===12&&s.money===2715, JSON.stringify(s));
// 13 flight + parachute
await focus('airfield'); await page.waitForTimeout(450); await page.keyboard.press('e'); await waitModal().catch(()=>{}); check('airfield modal', await page.evaluate(()=>/аэродром/i.test(document.querySelector('.modal-title')?.textContent||''))); await page.click('#poi-main'); await page.waitForTimeout(900);
let fl=await page.evaluate(()=>({active:__K.flight.active,phase:__K.flight.phase,y:__K.flight.y,speed:__K.flight.speed,inFlight:__K.player.inFlight,hud:!document.getElementById('flight-hud').classList.contains('hidden')})); check('mission 13 flight starts', fl.active&&fl.phase==='plane'&&fl.inFlight&&fl.hud, JSON.stringify(fl)); await page.screenshot({path:path.join(outDir,'08-flight.png')});
await page.keyboard.down('w'); await page.waitForTimeout(1400); await page.keyboard.up('w'); await page.waitForTimeout(300); fl=await page.evaluate(()=>({y:__K.flight.y,alt:document.getElementById('flight-alt').textContent})); check('plane climbs', fl.y>4, JSON.stringify(fl));
await page.keyboard.press('e'); await page.waitForTimeout(500); fl=await page.evaluate(()=>({phase:__K.flight.phase,y:__K.flight.y,chute:__K.flight.chuteGroup.visible})); check('parachute jump via E', fl.phase==='chute'&&fl.y>3&&fl.chute, JSON.stringify(fl)); await page.screenshot({path:path.join(outDir,'09-chute.png')});
await page.waitForTimeout(900); await page.evaluate(()=>__K.landNow()); await page.waitForTimeout(850); s=await st(); check('mission 13 flight complete', s.m===13&&s.finished===true&&s.modal&&/исследовано/i.test(s.modalTitle), JSON.stringify(s)); await page.screenshot({path:path.join(outDir,'10-flight-final.png')}); await page.evaluate(()=>__K.closeModal()); await page.waitForTimeout(350);
// collectible
const col=await page.evaluate(()=>{ const i=__K.W.collectibles.findIndex((c,i)=>!__K.state.collected.has(i)); return {i,c:__K.W.collectibles[i]}; }); const colBefore=await st(); await page.evaluate(({x,z})=>__K.teleport(x+0.7,z),col.c); await page.waitForTimeout(560); s=await st(); check('collect paper plane', s.collected===colBefore.collected+1&&s.money===colBefore.money+25, JSON.stringify(s));
const finalSnapshot=s;
// AI traffic
const aiBefore=await page.evaluate(()=>{ const c=__K.fleet.find(c=>c.type==='ai'); return c?{x:c.x,z:c.z}:null; }); await page.waitForTimeout(1700); const aiAfter=await page.evaluate(()=>{ const c=__K.fleet.find(c=>c.type==='ai'); return c?{x:c.x,z:c.z}:null; }); check('AI traffic moves', aiBefore&&aiAfter&&Math.hypot(aiAfter.x-aiBefore.x,aiAfter.z-aiBefore.z)>1.5, JSON.stringify({moved:aiBefore&&aiAfter?Math.hypot(aiAfter.x-aiBefore.x,aiAfter.z-aiBefore.z).toFixed(1):null}));
// camera: first-person walking, camera behind back, car behind, cockpit view
await page.evaluate(()=>{ __K.teleport(-360,-7,0.1); }); await page.waitForTimeout(400);
await page.keyboard.press('v'); await page.waitForTimeout(400); const fpw=await page.evaluate(()=>({mode:__K.ui.viewMode,camYRel:__K.camera.position.y-__K.terrain.elev(__K.camera.position.x,__K.camera.position.z),terrain:__K.terrain.info,px:__K.player.x,pz:__K.player.z,camX:__K.camera.position.x,camZ:__K.camera.position.z})); check('V switches to first-person walking', fpw.mode===1&&fpw.camYRel>1.35&&fpw.camYRel<1.95&&Math.hypot(fpw.camX-fpw.px,fpw.camZ-fpw.pz)<0.8&&!!fpw.terrain, JSON.stringify(fpw)); await page.screenshot({path:path.join(outDir,'11-fp-walk.png')}); await page.keyboard.down('w'); await page.waitForTimeout(550); await page.keyboard.up('w'); await page.waitForTimeout(200);
await page.keyboard.press('v'); await page.waitForTimeout(350);
await page.evaluate(()=>{ __K.teleport(-300,80,0.2); }); await page.waitForTimeout(350); await page.keyboard.down('w'); await page.waitForTimeout(1100); const behind=await page.evaluate(()=>{ const target=__K.player.rot+Math.PI; let d=((__K.cam.yaw-target+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI; return {d,moving:__K.player.moving,mode:__K.ui.viewMode}; }); await page.keyboard.up('w'); await page.waitForTimeout(250); check('walking camera stays behind the back', behind.moving&&Math.abs(behind.d)<0.35, JSON.stringify(behind));
await page.evaluate(()=>{ const p=__K.player; let best=-1,bd=1e9; __K.fleet.forEach((c,i)=>{ if(c.type!=='parked')return; const d=Math.hypot(c.x-p.x,c.z-p.z); if(d<bd){bd=d;best=i;} }); __K.teleport(__K.fleet[best].x+2.2,__K.fleet[best].z); }); await page.waitForTimeout(450); await page.keyboard.press('f'); await page.waitForTimeout(350);
await page.keyboard.down('w'); await page.keyboard.down('a'); await page.waitForTimeout(1800); const carCam=await page.evaluate(()=>{ const c=__K.fleet[__K.player.carIdx]; const target=-c.angle-Math.PI/2; let d=((__K.cam.yaw-target+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI; const lookD=Math.hypot(__K.cam.look.x-c.x,__K.cam.look.z-c.z); const camD=Math.hypot(__K.camera.position.x-c.x,__K.camera.position.z-c.z); return {d,lookD,camD,speed:c.speed}; }); await page.keyboard.up('a'); await page.keyboard.up('w'); await page.waitForTimeout(300); check('driving camera rigidly follows the car in a sharp turn (no side lag)', Math.abs(carCam.d)<0.02&&carCam.lookD<0.05&&carCam.camD>8&&carCam.camD<14, JSON.stringify(carCam));
await page.keyboard.press('v'); await page.waitForTimeout(500); const cockpit=await page.evaluate(()=>{ const c=__K.fleet[__K.player.carIdx]; const cam=__K.camera; const g=cam.children.find(o=>o.type==='Group'); return {mode:__K.ui.viewMode,visible:g?g.visible:false,dist:Math.hypot(cam.position.x-c.x,cam.position.z-c.z),yRel:cam.position.y-__K.terrain.elev(c.x,c.z)}; }); check('first-person cockpit with steering wheel and hands', cockpit.mode===1&&cockpit.visible&&cockpit.dist<1.5&&cockpit.yRel<1.8&&cockpit.yRel>1.0, JSON.stringify(cockpit)); await page.screenshot({path:path.join(outDir,'12-fp-cockpit.png')}); await page.keyboard.press('v'); await page.waitForTimeout(300);
await page.keyboard.down('Space'); await page.waitForTimeout(1300); await page.keyboard.up('Space'); await page.waitForTimeout(250); await page.keyboard.press('f'); await page.waitForTimeout(350); s=await st(); check('car stopped and exit', s.inCar===false, JSON.stringify(s));
// fullscreen toggle (desktop browser)
{ const fsBtn=await page.evaluate(()=>({vis:getComputedStyle(document.getElementById('btn-fullscreen')).display!=='none'})); await page.click('#btn-fullscreen'); await page.waitForTimeout(500); const fsOn=await page.evaluate(()=>({el:!!document.fullscreenElement,cls:document.body.classList.contains('is-fullscreen')})); await page.click('#btn-fullscreen'); await page.waitForTimeout(500); const fsOff=await page.evaluate(()=>({el:!!document.fullscreenElement,cls:document.body.classList.contains('is-fullscreen')})); check('desktop fullscreen button toggles fullscreen', fsBtn.vis&&fsOn.el&&fsOn.cls&&!fsOff.el&&!fsOff.cls, JSON.stringify({fsBtn,fsOn,fsOff})); }
// water: carved lakes and shallow ponds + solid world (no walking through trees, fences, podium, stands)
const worldAudit=await page.evaluate(()=>{
  const W=__K.W, waters=__K.waters(); const lake=W.land.find(l=>l.c==='water'&&/Копыщ/i.test(l.n)); let cx=0,cz=0; for(const q of lake.p){cx+=q[0];cz+=q[1];} cx/=lake.p.length; cz/=lake.p.length;
  const carve={elev:__K.terrain.elev(cx,cz),raw:__K.terrain.raw(cx,cz),inWater:__K.waterAt(cx,cz)};
  // solidity probes
  const tree=W.trees.find(t=>Math.hypot(t[0]+367,t[1]+28)<400);
  const b21=W.buildings.find(b=>b.house==='21В'&&/Подгорная/.test(b.street||'')); const xs=b21.p.map(q=>q[0]), zs=b21.p.map(q=>q[1]); const wall=[Math.min(...xs)-4.45,(Math.min(...zs)+Math.max(...zs))/2];
  const col=W.collectibles[0];
  const solid={tree:__K.probe(tree[0],tree[1]).hit, podium:__K.probe(wall[0],wall[1]).hit, stand:__K.probe(col.x,col.z).hit, open:__K.probe(-360,-7).hit};
  // Yandex Maps compliance data
  const B=W.buildings, P=W.pois; const school2=B.find(b=>b.k==='school'&&/Камова, 15/.test(b.addr||''));
  const yx={school2:!!school2&&school2.c[0]<-750, school2Bid:P.some(p=>/Средняя школа № 2/.test(p.name)&&p.bid>=0&&B[p.bid]&&/Камова, 15/.test(B[p.bid].addr||'')), schoolFuture:P.some(p=>p.name==='Школа Будущего'), school197:P.some(p=>p.name==='Средняя школа № 197'), school202:P.some(p=>/Средняя школа № 202/.test(p.name)), dinosad:P.some(p=>p.name==='Диносад'), kostel:P.some(p=>p.name==='Костёл святого Франциска'), los:P.find(p=>p.id==='los'), gippoCount:P.filter(p=>p.name==='Гиппо').length, hlebsolCount:P.filter(p=>p.name==='Хлебсоль').length, mila:P.filter(p=>p.name==='Мила').every(p=>p.cat==='shop'), wb21v:P.some(p=>p.name==='Wildberries'&&/21В/.test(p.addr||'')), belarusRu:P.filter(p=>/[іў]/i.test(p.name)&&/Дзіцячы|Сярэдняя|Медыцынскі|Спартыўн|Беларусбанк 500/.test(p.name)).length===0};
  return {carved:waters.filter(w=>w.carve).length,shallow:waters.filter(w=>!w.carve).length,carve,solid,yx};
});
check('lakes: visible carved basins, shallow ponds on terrain (no covered water)', worldAudit.carved>=2&&worldAudit.shallow>=2&&worldAudit.carve.inWater&&worldAudit.carve.elev<worldAudit.carve.raw-1.0, JSON.stringify({carved:worldAudit.carved,shallow:worldAudit.shallow,carve:worldAudit.carve}));
check('solid world: trees, 21V parking podium and collectible stands block movement; open ground is free', worldAudit.solid.tree&&worldAudit.solid.podium&&worldAudit.solid.stand&&!worldAudit.solid.open, JSON.stringify(worldAudit.solid));
check('Yandex Maps compliance: school № 2 building at Камова 15, Yandex school/kindergarten names, single Гиппо/Хлебсоль, Мила = shop, no Belarusian OSM names', worldAudit.yx.school2&&worldAudit.yx.school2Bid&&worldAudit.yx.schoolFuture&&worldAudit.yx.school197&&worldAudit.yx.school202&&worldAudit.yx.dinosad&&worldAudit.yx.kostel&&worldAudit.yx.los&&Math.abs(worldAudit.yx.los.x-76)<1.5&&worldAudit.yx.gippoCount===1&&worldAudit.yx.hlebsolCount===1&&worldAudit.yx.mila&&worldAudit.yx.wb21v&&worldAudit.yx.belarusRu, JSON.stringify(worldAudit.yx));
// pause & map
await page.keyboard.press('Escape'); await page.waitForTimeout(500); s=await st(); check('Esc opens pause', s.phase==='paused'&&/Копище ждёт/.test(s.modalTitle), JSON.stringify(s)); await page.screenshot({path:path.join(outDir,'05-pause.png')});
await page.click('#pm-character'); await page.waitForTimeout(350); const chg=await page.evaluate(()=>({title:document.querySelector('.modal-title')?.textContent||'',cards:document.querySelectorAll('[data-gender]').length})); await page.click('[data-gender="m"]'); await page.waitForTimeout(450); s=await st(); check('character can be changed from pause menu', /Кто вы|Выберите персонажа/.test(chg.title)&&chg.cards===2&&s.gender==='m'&&s.phase==='paused'&&/Копище ждёт/.test(s.modalTitle), JSON.stringify({chg,gender:s.gender,phase:s.phase,title:s.modalTitle}));
await page.click('#pm-map'); await page.waitForTimeout(600); check('map opens from pause', await page.evaluate(()=>!!document.querySelector('#bigmap')&&__K.phase==='paused')); await page.screenshot({path:path.join(outDir,'06-map.png')});
const mb=await page.evaluate(()=>{ const c=document.querySelector('#bigmap').getBoundingClientRect(); return {x:c.left+c.width/2,y:c.top+c.height/2}; }); await page.mouse.move(mb.x,mb.y); await page.mouse.wheel(0,-500); await page.waitForTimeout(300); await page.screenshot({path:path.join(outDir,'07-map-zoom.png')});
await page.click('.modal-close'); await page.waitForTimeout(450); s=await st(); check('map close returns to pause', s.phase==='paused'&&/Копище ждёт/.test(s.modalTitle), JSON.stringify(s));
await page.click('#pm-resume'); await page.waitForTimeout(450); s=await st(); check('resume from pause', s.phase==='playing'&&!s.modal, JSON.stringify(s));
// save & reload
await page.waitForTimeout(700); await page.reload({waitUntil:'load'}); await page.waitForFunction(()=>window.__K && window.__K.phase==='menu', null, {timeout:60000}); await page.click('#btn-play'); await page.waitForTimeout(900); s=await st(); check('progress restored after reload', s.m===13&&s.finished===true&&s.money===finalSnapshot.money&&s.collected===finalSnapshot.collected, JSON.stringify({s,expect:finalSnapshot}));
// reset
await page.keyboard.press('Escape'); await page.waitForTimeout(400); await page.click('#pm-restart'); await page.waitForTimeout(350); await page.click('#confirm-restart'); await page.waitForTimeout(500); s=await st(); check('restart resets game', s.phase==='playing'&&s.m===0&&s.s===0&&s.money===300&&s.collected===0&&s.finished===false, JSON.stringify(s));
console.log('\nERRORS:', errors.length); errors.slice(0,8).forEach(e=>console.log(' - '+e));
const failed=results.filter(r=>!r[1]); console.log('SUMMARY: '+(results.length-failed.length)+'/'+results.length+' passed'); if(failed.length) console.log('FAILED:', failed.map(f=>f[0]+' '+f[2]).join(' || '));
fs.writeFileSync(path.join(outDir,'playtest-results.json'), JSON.stringify({results,errors},null,2));
await browser.close(); server.close(); process.exit(failed.length||errors.length?1:0);
