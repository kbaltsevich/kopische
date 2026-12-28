import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require=createRequire('C:/Users/kanst/AppData/Local/Temp/opencode/tools/'); const { chromium }=require('playwright-core');
const root=process.cwd(); const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json'};
const server=http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html'; const fp=path.join(root,p); if(!fs.existsSync(fp)){res.writeHead(404);res.end();return;} res.writeHead(200,{'Content-Type':mime[path.extname(fp)]||'application/octet-stream'}); fs.createReadStream(fp).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r)); const port=server.address().port;
const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--mute-audio','--window-size=1280,720'] });
const page=await browser.newPage({ viewport:{width:1280,height:720} });
page.on('pageerror',e=>console.log('PAGEERR',e.message));
await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&date=2026-09-15&time=13:00&nolock=1`, {waitUntil:'load'});
await page.waitForFunction(()=>window.__K && window.__K.phase==='menu', null, {timeout:60000});
await page.click('#btn-play'); await page.waitForTimeout(600);
const r=await page.evaluate(()=>{ const k=__K.W.pois.find(p=>p.id==='kostel'); const px=k.x+52,pz=k.z+46; const yaw=Math.atan2(-(k.x-px),-(k.z-pz)); __K.teleport(px,pz,yaw); __K.cam.yaw=yaw; __K.cam.pitch=0.14; __K.cam.targetDist=8; __K.cam.curDist=8; __K.cam.look.set(__K.player.x,1.55,__K.player.z); return {k, px,pz,yaw, after:null}; });
await page.waitForTimeout(1000);
const info=await page.evaluate(()=>{ const c=__K.camera; const dir=new THREE.Vector3(); c.getWorldDirection(dir); const k=__K.W.pois.find(p=>p.id==='kostel'); const v=new THREE.Vector3(k.x,8,k.z).project(c); return {player:[__K.player.x,__K.player.z], camPos:c.position.toArray(), dir:dir.toArray(), camYaw:__K.cam.yaw, look:__K.cam.look.toArray(), kNDC:v.toArray(), kostel:k.x+','+k.z}; });
console.log(JSON.stringify(r)); console.log(JSON.stringify(info));
await page.screenshot({path:'screenshots/tmp/debug-kostel.png'});
// Try alternate angles
for(const [ox,oz,name] of [[10,60,'south'],[70,10,'east'],[40,-30,'ne'],[-30,45,'sw']]){
  await page.evaluate(([ox,oz])=>{ const k=__K.W.pois.find(p=>p.id==='kostel'); const px=k.x+ox,pz=k.z+oz; const yaw=Math.atan2(-(k.x-px),-(k.z-pz)); __K.teleport(px,pz,yaw); __K.cam.yaw=yaw; __K.cam.pitch=0.18; __K.cam.targetDist=9; __K.cam.curDist=9; __K.cam.look.set(__K.player.x,1.55,__K.player.z); }, [ox,oz]);
  await page.waitForTimeout(700); const p=await page.evaluate(()=>[__K.player.x.toFixed(1),__K.player.z.toFixed(1)]); console.log(name,p); await page.screenshot({path:'screenshots/tmp/debug-kostel-'+name+'.png'});
}
await browser.close(); server.close();
