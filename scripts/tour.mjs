// Visual tour: loads the built game, begins play, visits key POIs and saves screenshots.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require=createRequire(process.env.PLAYWRIGHT_CORE_PATH || 'C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium }=require('playwright-core');
const root=process.cwd(); const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
const server=http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html'; const fp=path.join(root,p); if(!fp.startsWith(root)||!fs.existsSync(fp)){res.writeHead(404);res.end('nf');return;} res.writeHead(200,{'Content-Type':mime[path.extname(fp)]||'application/octet-stream'}); fs.createReadStream(fp).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r)); const port=server.address().port;
const outDir=process.argv[2]||'screenshots/tour'; fs.mkdirSync(outDir,{recursive:true});
const query=process.env.QUERY||'demo=1&date=2026-09-15&time=13:00&nolock=1';
const W=+(process.env.W||1280), H=+(process.env.H||720);
const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--disable-dev-shm-usage','--mute-audio','--window-size='+W+','+H] });
const page=await browser.newPage({ viewport:{width:W,height:H}, deviceScaleFactor:1 });
const errors=[]; page.on('pageerror',e=>errors.push('PAGEERROR: '+e.message)); page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${port}/index.html?${query}`, {waitUntil:'load', timeout:90000});
await page.waitForFunction(()=>window.__K && window.__K.phase==='menu', null, {timeout:60000});
await page.click('#btn-play'); await page.waitForTimeout(350); if(await page.$('[data-gender="m"]')) await page.click('[data-gender="m"]'); await page.waitForTimeout(700);
const shot=async(name)=>{ await page.screenshot({path:path.join(outDir,name+'.png')}); console.log('shot',name); };
const stand=async(px,pz,tx,tz,pitch=0.2,dist=6.2)=>{ await page.evaluate(([px,pz,tx,tz,pitch,dist])=>{ const yaw=Math.atan2(-(tx-px),-(tz-pz)); __K.teleport(px,pz,yaw); __K.cam.pitch=pitch; __K.cam.targetDist=dist; __K.cam.curDist=dist; __K.cam.yaw=yaw; const p=__K.player; __K.cam.look.set(p.x,1.55,p.z); }, [px,pz,tx,tz,pitch,dist]); await page.waitForTimeout(600); };
const poi=async(id)=>{ const p=await page.evaluate(id=>{const p=window.__K.W.pois.find(p=>p.id===id||p.mid===id);return p?{x:p.x,z:p.z}:null;},id); return p; };
const stops=[];
const fps=await page.evaluate(()=>new Promise(r=>{ let n=0,t0=performance.now(); function f(){ n++; if(performance.now()-t0<1800) requestAnimationFrame(f); else r((n/1.8).toFixed(1)); } requestAnimationFrame(f); }));
console.log('fps',fps);
await shot('start');
await stand(-361,-7,-378,-15,0.17,6.3); await shot('start_sign');
{ const k=await poi('kostel'); await stand(k.x+52,k.z+46,k.x,k.z,0.14,8.0); await shot('kostel'); }
{ const k=await poi('kostel'); await stand(k.x+22,k.z+34,k.x,k.z,0.1,8.5); await shot('kostel2'); }
{ const k=await poi('orthodox'); await stand(k.x-44,k.z+32,k.x,k.z,0.14,7.5); await shot('orthodox'); }
await stand(460,-888,500,-945,0.16,6.4); await shot('private_north1');
await stand(535,-900,475,-955,0.16,6.4); await shot('private_north2');
await stand(752,-128,722,-248,0.18,6.4); await shot('private_lopatina');
{ const k=await poi('propeller'); await stand(k.x+24,k.z+8,k.x,k.z,0.16,7); await shot('propeller'); }
{ const l=await page.evaluate(()=>{const p=window.__K.W.pois.find(p=>p.id==='lake');return [p.x,p.z];}); await stand(l[0]-14,l[1]-6,l[0]+18,l[1]+18,0.12,7); await shot('lake'); }
{ const k=await poi('gippo'); await stand(k.x-22,k.z+10,k.x,k.z,0.18,6.5); await shot('gippo'); }
{ const p=await page.evaluate(()=>{const p=window.__K.W.pois.find(p=>p.mid==='prosta_kava')||window.__K.W.pois.find(p=>/Prosta Kava/i.test(p.name));return [p.x,p.z];}); await stand(p[0]-12,p[1]+10,p[0],p[1],0.18,6.2); await shot('prosta_kava'); }
// forest along Lopatina and artworks / airfield
await stand(752,-140,860,-110,0.14,7); await shot('forest_lopatina');
await stand(770,300,850,260,0.14,7); await shot('forest_south');
await stand(-1060,468,-1080,420,0.14,8); await shot('airfield');
await stand(-168,-338,-188,-365,0.15,6); await shot('art_plane');
await stand(-20,-110,-33,-128,0.15,6); await shot('art_giraffe');
await stand(78,492,68,472,0.2,6.5); await shot('art_chess');
await page.evaluate(()=>__K.openMap()); await page.waitForTimeout(650); await shot('map');
console.log('errors:', errors.slice(0,8));
await browser.close(); server.close();
