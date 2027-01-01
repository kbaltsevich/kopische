// Mobile test: touch emulation, virtual stick, touch camera, action buttons, car, map pinch, portrait + landscape.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require=createRequire(process.env.PLAYWRIGHT_CORE_PATH || 'C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium }=require('playwright-core');
const root=process.cwd(); const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json'};
const server=http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html'; const fp=path.join(root,p); if(!fs.existsSync(fp)){res.writeHead(404);res.end();return;} res.writeHead(200,{'Content-Type':mime[path.extname(fp)]||'application/octet-stream'}); fs.createReadStream(fp).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r)); const port=server.address().port; const outDir='screenshots/mobile'; fs.mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--mute-audio'] });
const errors=[]; const results=[]; const check=(name,cond,info='')=>{ results.push([name,!!cond,info]); console.log((cond?'PASS':'FAIL')+' | '+name+(info?' | '+info:'')); };
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function run(viewport,label,isMobile=true){
  const ctx=await browser.newContext({ viewport, deviceScaleFactor: isMobile?2:1, isMobile, hasTouch:true, userAgent: isMobile?'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' });
  const page=await ctx.newPage(); const cdp=await ctx.newCDPSession(page);
  page.on('pageerror',e=>errors.push(label+' PAGEERROR: '+e.message)); page.on('console',m=>{ if(m.type()==='error') errors.push(label+' CONSOLE: '+m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&date=2026-09-15&time=13:00&nolock=1&touch=1`, {waitUntil:'load', timeout:90000});
  await page.waitForFunction(()=>window.__K && window.__K.phase==='menu', null, {timeout:60000});
  await sleep(900); await page.screenshot({path:path.join(outDir,label+'-01-menu.png')});
  const menu=await page.evaluate(()=>{ const c=document.querySelector('.start-content'); const r=document.getElementById('btn-play').getBoundingClientRect(); return {touch:__K?true:false, scroll:c.scrollHeight, client:c.clientHeight, play:{x:r.x,y:r.y,w:r.width,h:r.height}, vw:innerWidth, vh:innerHeight, overflowX:document.documentElement.scrollWidth-innerWidth, touchClass:document.body.classList.contains('touch')}; });
  check(label+' start screen fits', menu.touchClass && menu.play.x>=0 && menu.play.x+menu.play.w<=menu.vw && menu.play.y>=0 && menu.play.y+menu.play.h<=menu.vh, JSON.stringify(menu));
  // scroll start content if play button not visible in landscape
  if(menu.play.y+menu.play.h>menu.vh || menu.play.y<0){ await page.evaluate(()=>document.getElementById('btn-play').scrollIntoView({block:'center'})); await sleep(300); }
  await page.tap('#btn-play'); await sleep(500);
  const choose=await page.evaluate(()=>{ const cards=[...document.querySelectorAll('[data-gender]')].map(b=>b.getBoundingClientRect().toJSON()); return {shown:cards.length===2, cards, title:document.querySelector('.modal-title')?.textContent||''}; });
  check(label+' first launch character chooser on touch', choose.shown&&/Кто вы/.test(choose.title)&&choose.cards.every(c=>c.x>=0&&c.x+c.width<=viewport.width+1), JSON.stringify({title:choose.title, cards:choose.cards.map(c=>[Math.round(c.x),Math.round(c.y),Math.round(c.width),Math.round(c.height)])})); await page.screenshot({path:path.join(outDir,label+'-00-character.png')});
  await page.tap(label==='portrait'?'[data-gender="f"]':'[data-gender="m"]'); await sleep(1200);
  const phase=await page.evaluate(()=>({phase:__K.phase, gender:__K.state.gender, touch:document.body.classList.contains('touch'), tc:getComputedStyle(document.getElementById('touch-controls')).display, stick:document.getElementById('stick-zone').getBoundingClientRect().toJSON(), btnE:document.getElementById('tb-e').getBoundingClientRect().toJSON(), btnF:document.getElementById('tb-f').getBoundingClientRect().toJSON(), jump:document.getElementById('tb-jump').getBoundingClientRect().toJSON(), pause:getComputedStyle(document.getElementById('btn-pause')).display, menuText:document.getElementById('btn-pause').innerText.trim(), menuLabelVisible:getComputedStyle(document.querySelector('#btn-pause .menu-label')).display, menuBtnRect:document.getElementById('btn-pause').getBoundingClientRect().toJSON(), mission:document.getElementById('mission-card').getBoundingClientRect().toJSON(), mini:document.getElementById('minimap-wrap').getBoundingClientRect().toJSON()}));
  check(label+' touch HUD shown', phase.phase==='playing'&&phase.tc!=='none'&&phase.stick.width>60&&phase.btnE.width>40, JSON.stringify({tc:phase.tc,stick:Math.round(phase.stick.width),e:Math.round(phase.btnE.width),pause:phase.pause,gender:phase.gender}));
  const inView=r=>r.x>=0&&r.y>=0&&r.x+r.width<=viewport.width+1&&r.y+r.height<=viewport.height+1;
  check(label+' menu button visible', phase.pause==='flex'&&phase.menuLabelVisible!=='none'&&/Меню/.test(phase.menuText)&&phase.menuBtnRect.width>70&&inView(phase.menuBtnRect), JSON.stringify({text:phase.menuText,w:Math.round(phase.menuBtnRect.width),x:Math.round(phase.menuBtnRect.x),y:Math.round(phase.menuBtnRect.y)}));
  check(label+' controls inside viewport', inView(phase.stick)&&inView(phase.btnE)&&inView(phase.btnF)&&inView(phase.jump)&&inView(phase.mission)&&inView(phase.mini), JSON.stringify({stick:[phase.stick.x,phase.stick.y,phase.stick.width], mission:[phase.mission.x,phase.mission.y,phase.mission.width,phase.mission.height], mini:[R(phase.mini.x),R(phase.mini.y),R(phase.mini.width)], e:[R(phase.btnE.x),R(phase.btnE.y)], j:[R(phase.jump.x),R(phase.jump.y)]}));
  // fullscreen button on touch devices: inside viewport, enters and exits fullscreen on tap
  { const fsr=await page.evaluate(()=>{ const b=document.getElementById('btn-fullscreen'); const r=b.getBoundingClientRect(); return {vis:getComputedStyle(b).display!=='none',r:{x:r.x,y:r.y,width:r.width,height:r.height},supported:!!(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen)}; });
    if(fsr.supported){ check(label+' fullscreen button visible and inside viewport', fsr.vis&&inView(fsr.r), JSON.stringify({x:Math.round(fsr.r.x),y:Math.round(fsr.r.y),w:Math.round(fsr.r.width)}));
      await page.tap('#btn-fullscreen'); await sleep(500); const f1=await page.evaluate(()=>({el:!!document.fullscreenElement,cls:document.body.classList.contains('is-fullscreen'),press:document.getElementById('btn-fullscreen').getAttribute('aria-pressed')})); check(label+' fullscreen button enters fullscreen', f1.el&&f1.cls&&f1.press==='true', JSON.stringify(f1));
      await page.tap('#btn-fullscreen'); await sleep(500); const f2=await page.evaluate(()=>({el:!!document.fullscreenElement,cls:document.body.classList.contains('is-fullscreen')})); check(label+' fullscreen button exits fullscreen', !f2.el&&!f2.cls, JSON.stringify(f2));
    } else { check(label+' fullscreen unsupported: buttons hidden gracefully', await page.evaluate(()=>document.body.classList.contains('no-fullscreen')&&getComputedStyle(document.getElementById('btn-fullscreen')).display==='none')); }
  }
  if(viewport.width<viewport.height) await page.screenshot({path:path.join(outDir,label+'-02-play.png')});
  // joystick movement (CDP touch)
  const sc={x:phase.stick.x+phase.stick.width/2, y:phase.stick.y+phase.stick.height/2};
  const p0=await page.evaluate(()=>({x:__K.player.x,z:__K.player.z}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sc.x,y:sc.y,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sc.x,y:sc.y-36,id:1}]});
  await sleep(1100);
  const mid=await page.evaluate(()=>({x:__K.player.x,z:__K.player.z,sy:__K.input.stickY,k:document.getElementById('stick-knob').style.transform}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await sleep(350); const p1=await page.evaluate(()=>({x:__K.player.x,z:__K.player.z,sp:Math.hypot(__K.player.vx,__K.player.vz)}));
  check(label+' joystick moves player', Math.hypot(mid.x-p0.x,mid.z-p0.z)>1.2 && mid.sy<-0.3, JSON.stringify({moved:Math.hypot(mid.x-p0.x,mid.z-p0.z).toFixed(2),stickY:mid.sy.toFixed(2),knob:mid.k}));
  await sleep(500);
  // touch camera drag on canvas (right side, away from overlays)
  const yaw0=await page.evaluate(()=>__K.cam.yaw);
  const cx=viewport.width*0.58, cy=viewport.height*0.56;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy,id:2}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+55,y:cy+8,id:2}]});
  await sleep(120);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await sleep(250); const yaw1=await page.evaluate(()=>__K.cam.yaw);
  check(label+' swipe rotates camera', Math.abs(yaw1-yaw0)>0.15, 'dyaw='+(yaw1-yaw0).toFixed(2));
  // E interaction via touch button
  await page.evaluate(()=>__K.focusPoi('main_square')); await sleep(500);
  await page.tap('#tb-e'); await sleep(500); const modalTitle=await page.evaluate(()=>document.querySelector('.modal-title')?.textContent||''); check(label+' E button opens POI', /Главная площадь/.test(modalTitle), modalTitle);
  if(/Главная площадь/.test(modalTitle)){
    await page.screenshot({path:path.join(outDir,label+'-03-poi-modal.png')});
    await page.tap('#poi-main'); await sleep(450); const st=await page.evaluate(()=>({m:__K.state.missionIdx,money:__K.state.money,title:document.querySelector('.modal-title')?.textContent})); check(label+' mission step via touch', st.m===1&&st.money===400, JSON.stringify(st));
    await page.screenshot({path:path.join(outDir,label+'-04-complete.png')});
    await page.tap('.modal-actions [data-close]'); await sleep(500); const phase2=await page.evaluate(()=>({phase:__K.phase,modal:!!document.querySelector('#modal-root:not(.hidden)')})); check(label+' modal closes on touch', phase2.phase==='playing'&&!phase2.modal, JSON.stringify(phase2));
    // test E button in the center of a car and joystick driving
    const car=await page.evaluate(()=>{ const p=__K.player; let best=-1,bd=1e9; __K.fleet.forEach((c,i)=>{ if(c.type!=='parked')return; const d=Math.hypot(c.x-p.x,c.z-p.z); if(d<bd){bd=d;best=i;} }); return {x:__K.fleet[best].x,z:__K.fleet[best].z}; });
    await page.evaluate(({x,z})=>{ __K.teleport(x+2.3,z); },car); await sleep(500);
    await page.tap('#tb-f'); await sleep(500); const inCar=await page.evaluate(()=>({inCar:__K.player.inCar,idx:__K.player.carIdx,label:document.getElementById('tb-jump').textContent})); check(label+' F button enters car', inCar.inCar===true&&inCar.label==='■', JSON.stringify(inCar));
    const cbefore=await page.evaluate(()=>{const c=__K.fleet[__K.player.carIdx];return {x:c.x,z:c.z};});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sc.x,y:sc.y,id:3}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sc.x+6,y:sc.y-38,id:3}]});
    await sleep(1700); await page.screenshot({path:path.join(outDir,label+'-05-driving.png')});
    const cmid=await page.evaluate(()=>{const c=__K.fleet[__K.player.carIdx]; const target=-c.angle-Math.PI/2; let d=((__K.cam.yaw-target+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI; const lookD=Math.hypot(__K.cam.look.x-c.x,__K.cam.look.z-c.z); return {x:c.x,z:c.z,speed:c.speed,hud:document.getElementById('speed-val').textContent,yawErr:Math.abs(d),lookD};});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    check(label+' joystick drives car', Math.hypot(cmid.x-cbefore.x,cmid.z-cbefore.z)>4 && cmid.speed>1.5, JSON.stringify({dist:Math.hypot(cmid.x-cbefore.x,cmid.z-cbefore.z).toFixed(1),speed:cmid.speed.toFixed(1),hud:cmid.hud}));
    check(label+' mobile driving camera stays locked behind the car', cmid.yawErr<0.02&&cmid.lookD<0.05, JSON.stringify({yawErr:+cmid.yawErr.toFixed(4),lookD:+cmid.lookD.toFixed(3)}));
    // handbrake via jump button (mouse hold)
    // hold the handbrake on touch until the car stops (up to 3.6 s on slow software renderers)
    const jb=await page.evaluate(()=>document.getElementById('tb-jump').getBoundingClientRect().toJSON()); await page.mouse.move(jb.x+jb.width/2,jb.y+jb.height/2); await page.mouse.down(); let stop=9; for(let i=0;i<12;i++){ await sleep(300); stop=await page.evaluate(()=>Math.abs(__K.fleet[__K.player.carIdx].speed)); if(stop<0.8) break; } await page.mouse.up(); await sleep(150); stop=await page.evaluate(()=>Math.abs(__K.fleet[__K.player.carIdx].speed)); check(label+' handbrake button stops car', stop<0.8, 'speed='+stop.toFixed(2));
    await page.tap('#tb-f'); let exited=true; for(let i=0;i<10;i++){ await sleep(150); exited=await page.evaluate(()=>__K.player.inCar); if(!exited) break; } check(label+' F button exits car', exited===false);
    // map via mobile button + pinch + drag
    await page.tap('#btn-map-open'); await sleep(700); const m0=await page.evaluate(()=>({open:!!document.querySelector('#bigmap'),scale:__K.mapView.scale,cx:__K.mapView.cx})); await page.screenshot({path:path.join(outDir,label+'-06-map.png')});
    const mr=await page.evaluate(()=>document.querySelector('#bigmap').getBoundingClientRect().toJSON()); const mx=mr.x+mr.width/2, my=mr.y+mr.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:mx-30,y:my,id:4},{x:mx+30,y:my,id:5}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:mx-65,y:my,id:4},{x:mx+65,y:my,id:5}]}); await sleep(150);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await sleep(250); const m1=await page.evaluate(()=>({scale:__K.mapView.scale,cx:__K.mapView.cx}));
    check(label+' map pinch zoom', m0.open && m1.scale>m0.scale*1.4, JSON.stringify({from:m0.scale.toFixed(3),to:m1.scale.toFixed(3)}));
    await page.tap('.modal-close'); await sleep(450);
    // pause via mobile button
    await page.tap('#btn-pause'); await sleep(450); const pz=await page.evaluate(()=>({phase:__K.phase,title:document.querySelector('.modal-title')?.textContent||''})); check(label+' mobile pause button', pz.phase==='paused'&&/Копище ждёт/.test(pz.title), JSON.stringify(pz));
    await page.tap('#pm-resume'); await sleep(400); check(label+' mobile resume', await page.evaluate(()=>__K.phase==='playing'));
    // collapsible mission widget
    const h0=await page.evaluate(()=>document.getElementById('mission-card').getBoundingClientRect().height); await page.tap('#mission-toggle'); await sleep(350); const col=await page.evaluate(()=>({c:document.getElementById('mission-card').classList.contains('collapsed'),h:document.getElementById('mission-card').getBoundingClientRect().height,exp:document.getElementById('mission-toggle').getAttribute('aria-expanded'),desc:getComputedStyle(document.getElementById('mission-desc')).display})); check(label+' mission widget collapses', col.c&&col.h<h0*0.62&&col.exp==='false'&&col.desc==='none', JSON.stringify({before:Math.round(h0),after:Math.round(col.h),exp:col.exp})); await page.screenshot({path:path.join(outDir,label+'-07-mission-collapsed.png')}); await page.tap('#mission-toggle'); await sleep(300); const col2=await page.evaluate(()=>({c:document.getElementById('mission-card').classList.contains('collapsed'),h:document.getElementById('mission-card').getBoundingClientRect().height})); check(label+' mission widget expands back', !col2.c&&col2.h>h0*0.8, JSON.stringify(col2));
    // first-person view button (walking)
    await page.evaluate(()=>{ __K.teleport(-360,-7,0.1); }); await sleep(300); await page.tap('#btn-view'); let v1={}; for(let i=0;i<12;i++){ await sleep(150); v1=await page.evaluate(()=>({mode:__K.ui.viewMode,camYRel:__K.camera.position.y-__K.terrain.elev(__K.camera.position.x,__K.camera.position.z),py:__K.player.y})); if(v1.mode===1&&v1.camYRel>1.35&&v1.camYRel<1.95) break; } check(label+' view button toggles first-person', v1.mode===1&&v1.camYRel>1.35&&v1.camYRel<1.95, JSON.stringify(v1)); await page.tap('#btn-view'); await sleep(300);
    // flight + parachute on touch controls
    await page.evaluate(()=>{ __K.startFlight(); }); await sleep(1000); const fl0=await page.evaluate(()=>({a:__K.flight.active,ph:__K.flight.phase,hud:!document.getElementById('flight-hud').classList.contains('hidden'),jump:document.getElementById('tb-jump').textContent,alt:__K.flight.y})); check(label+' flight starts on mobile', fl0.a&&fl0.ph==='plane'&&fl0.hud&&fl0.jump==='🪂', JSON.stringify(fl0)); await page.screenshot({path:path.join(outDir,label+'-08-flight.png')});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sc.x,y:sc.y,id:7}]}); await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sc.x,y:sc.y-36,id:7}]}); await sleep(1300); await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await sleep(200); const fl1=await page.evaluate(()=>({alt:__K.flight.y,phase:__K.flight.phase})); check(label+' joystick climbs plane', fl1.alt>6, JSON.stringify(fl1));
    await page.tap('#tb-e'); await sleep(600); const ch=await page.evaluate(()=>({ph:__K.flight.phase,vis:__K.flight.chuteGroup.visible,inFlight:__K.player.inFlight})); check(label+' E button jumps with parachute', ch.ph==='chute'&&ch.vis&&ch.inFlight, JSON.stringify(ch)); await page.screenshot({path:path.join(outDir,label+'-09-parachute.png')}); await page.evaluate(()=>__K.landNow()); await sleep(700); const landed=await page.evaluate(()=>({inFlight:__K.player.inFlight,a:__K.flight.active,hud:document.getElementById('flight-hud').classList.contains('hidden')})); check(label+' parachute lands back on the ground', landed.inFlight===false&&landed.a===false&&landed.hud===true, JSON.stringify(landed));
  }
  await ctx.close();
}
function R(v){return Math.round(v);}
await run({width:390,height:844},'portrait',true);
await run({width:844,height:390},'landscape',true);
console.log('\nERRORS:',errors.length); errors.slice(0,8).forEach(e=>console.log(' - '+e));
const failed=results.filter(r=>!r[1]); console.log('SUMMARY: '+(results.length-failed.length)+'/'+results.length+' passed'); if(failed.length) console.log('FAILED: '+failed.map(f=>f[0]+' '+f[2]).join(' || '));
fs.writeFileSync(path.join(outDir,'mobile-results.json'),JSON.stringify({results,errors},null,2));
await browser.close(); server.close(); process.exit(failed.length||errors.length?1:0);
