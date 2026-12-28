// ============================================================================
//  Real-time environment: Minsk clock, solar position, seasons, lighting, sky
// ============================================================================
let seasonState = null;
const ENV = { solar:null, env:null, nightLights:0, lastSlowUpdate:0, lastChipUpdate:0, menuFlare:0 };

const SKY_STOPS = [
  {el:-18, top:'#040812', hor:'#0c1730', gnd:'#060a12', sun:'#1b2440', hemiS:'#23334f', hemiG:'#0b0e15', hemiI:0.26, sunI:0.0, fog:'#0b1425', fogFar:980, exp:1.28, glow:0.0, star:1.0, moon:1.0, cloud:'#1d273c'},
  {el:-9, top:'#071129', hor:'#1a2444', gnd:'#080d17', sun:'#473a55', hemiS:'#2a3856', hemiG:'#0d1018', hemiI:0.31, sunI:0.0, fog:'#121d33', fogFar:1040, exp:1.24, glow:0.1, star:0.78, moon:0.86, cloud:'#263149'},
  {el:-3, top:'#172c58', hor:'#7e4f63', gnd:'#1a1e2c', sun:'#ff8e5c', hemiS:'#4a4f76', hemiG:'#241f24', hemiI:0.46, sunI:0.12, fog:'#4d465f', fogFar:1120, exp:1.12, glow:0.55, star:0.22, moon:0.3, cloud:'#795a70'},
  {el:1.5, top:'#244a8b', hor:'#f79062', gnd:'#3a3238', sun:'#ff9a5e', hemiS:'#7e87ad', hemiG:'#4b3e39', hemiI:0.64, sunI:0.85, fog:'#b98a7e', fogFar:1220, exp:1.05, glow:1.0, star:0.0, moon:0.0, cloud:'#ffb78d'},
  {el:7, top:'#2b63b4', hor:'#ffc890', gnd:'#6f6d6e', sun:'#ffc27d', hemiS:'#a9bfe0', hemiG:'#6b5d4f', hemiI:0.82, sunI:1.9, fog:'#d9c2aa', fogFar:1360, exp:1.0, glow:1.0, star:0.0, moon:0.0, cloud:'#ffe0c0'},
  {el:18, top:'#2866be', hor:'#b2d2ee', gnd:'#b9c9d6', sun:'#ffe2ba', hemiS:'#c4dbf6', hemiG:'#7e7566', hemiI:0.95, sunI:2.55, fog:'#c0d6ea', fogFar:1500, exp:1.0, glow:0.9, star:0.0, moon:0.0, cloud:'#ffffff'},
  {el:40, top:'#215fbc', hor:'#a1cbf4', gnd:'#c8d8e4', sun:'#fff3df', hemiS:'#cfe3fb', hemiG:'#857b6b', hemiI:1.06, sunI:2.95, fog:'#b6d1ec', fogFar:1600, exp:0.98, glow:0.8, star:0.0, moon:0.0, cloud:'#ffffff'},
  {el:70, top:'#1d58b6', hor:'#9bc7f3', gnd:'#cbdbe8', sun:'#fff7ea', hemiS:'#d3e5fb', hemiG:'#8a7f6d', hemiI:1.1, sunI:3.1, fog:'#b4d0ee', fogFar:1650, exp:0.96, glow:0.8, star:0.0, moon:0.0, cloud:'#ffffff'}
];

function computeEnv(solar, season){
  const el=solar.elDeg; let i=0; while(i<SKY_STOPS.length-2 && SKY_STOPS[i+1].el<el) i++;
  const a=SKY_STOPS[i], b=SKY_STOPS[i+1], t=clamp((el-a.el)/(b.el-a.el),0,1);
  const C=(k)=>new THREE.Color(a[k]).lerp(new THREE.Color(b[k]),t);
  const N=(k)=>lerp(a[k],b[k],t);
  const env={ top:C('top'), hor:C('hor'), gnd:C('gnd'), sun:C('sun'), hemiS:C('hemiS'), hemiG:C('hemiG'), hemiI:N('hemiI'), sunI:N('sunI'), fog:C('fog'), fogFar:N('fogFar'), exp:N('exp'), glow:N('glow'), star:N('star'), moon:N('moon'), cloud:C('cloud') };
  const dayF=smoothstep(-4,10,el); const nightF=1-smoothstep(-5,7,el); const lights=1-smoothstep(-2.5,4.5,el);
  // --- seasonal colour grading (real calendar season in Minsk) ---
  const daylight=smoothstep(-6,12,el);
  if(season==='winter'){
    env.top.lerp(new THREE.Color(el>-8?'#6383ab':'#0a1730'), 0.46*daylight + 0.16*(1-daylight));
    env.hor.lerp(new THREE.Color(el>-8?'#d7e0e8':'#15233d'), 0.56*daylight + 0.18*(1-daylight));
    env.fog.lerp(new THREE.Color(el>-8?'#ccd8e4':'#0f1b30'), 0.62*daylight + 0.2*(1-daylight));
    env.hemiS.lerp(new THREE.Color('#c9d7e8'), 0.55*daylight); env.hemiG.lerp(new THREE.Color('#8f9296'), 0.55*daylight);
    env.sun.lerp(new THREE.Color('#fff0de'), 0.4*daylight); env.sunI*=0.84; env.hemiI=lerp(env.hemiI,env.hemiI*0.96+0.05,daylight);
    env.cloud.lerp(new THREE.Color(el>-8?'#e8edf2':'#283349'), 0.7*daylight+0.25*(1-daylight)); env.fogFar*=0.78; env.exp*=1.02;
  } else if(season==='summer'){
    env.top.lerp(new THREE.Color('#1558c2'), 0.28*daylight); env.hor.lerp(new THREE.Color('#93c6f5'), 0.2*daylight);
    env.sunI*=1.09; env.hemiI+=0.04*daylight; env.fog.lerp(new THREE.Color('#a8cdf0'), 0.25*daylight); env.fogFar*=1.08;
  } else if(season==='spring'){
    env.top.lerp(new THREE.Color('#2a70c7'), 0.14*daylight); env.hor.lerp(new THREE.Color('#c6def3'), 0.15*daylight); env.sunI*=1.02; env.fog.lerp(new THREE.Color('#c2d9ef'), 0.15*daylight);
  } else if(season==='autumn'){
    env.top.lerp(new THREE.Color('#35609e'), 0.3*daylight); env.hor.lerp(new THREE.Color('#f1c999'), 0.32*daylight);
    env.hemiS.lerp(new THREE.Color('#d0d7de'), 0.25*daylight); env.fog.lerp(new THREE.Color('#d6c6b0'), 0.38*daylight); env.sun.lerp(new THREE.Color('#ffd7a8'), 0.3*daylight); env.sunI*=0.93; env.cloud.lerp(new THREE.Color('#f6e7d5'), 0.4*daylight);
  }
  env.dayF=dayF; env.nightF=nightF; env.lights=lights;
  return env;
}

function applyEnv(){
  const E=ENV.env; if(!E||!skyMat) return; const solar=ENV.solar; const u=skyMat.uniforms;
  u.topColor.value.copy(E.top); u.horizonColor.value.copy(E.hor); u.groundColor.value.copy(E.gnd); u.sunColor.value.copy(E.sun);
  u.sunDir.value.copy(solar.dir); u.moonDir.value.copy(solar.moonDir); u.glow.value=E.glow; u.starAlpha.value=E.star; u.moonAlpha.value=E.moon; u.time.value=nowSec();
  hemiLight.color.copy(E.hemiS); hemiLight.groundColor.copy(E.hemiG); hemiLight.intensity=E.hemiI*1.22+0.1;
  ambientLight.intensity=0.22+0.12*E.dayF;
  const useMoon=solar.elDeg<-3.0; const dir=useMoon?solar.moonDir:solar.dir;
  sunLight.color.copy(useMoon?new THREE.Color('#9db9e8'):E.sun); sunLight.intensity=useMoon?lerp(0.0,0.26,smoothstep(-3,-10,solar.elDeg)):E.sunI;
  const fx = ui.phase==='playing' ? (player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].x:player.x) : camera.position.x;
  const fz = ui.phase==='playing' ? (player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].z:player.z) : camera.position.z;
  sunLight.target.position.set(fx,0,fz); sunLight.target.updateMatrixWorld();
  sunLight.position.set(fx+dir.x*230, Math.max(24, dir.y*230), fz+dir.z*230);
  scene.fog.color.copy(E.fog); scene.fog.far=E.fogFar; scene.fog.near=Math.min(220,E.fogFar*0.14); scene.background.copy(E.fog);
  renderer.toneMappingExposure=E.exp;
  // nights: windows, lamps, car lights
  const nl=ENV.nightLights;
  for(const m of FACADE_MATS) m.emissiveIntensity=nl*(m.userData.glow||1);
  MATS.lampHead.emissiveIntensity=nl*3.2; MATS.lampGlow.opacity=nl*0.72;
  if(lampPoolMesh) lampPoolMesh.visible=nl>0.02;
  updateCarLights(nl);
  // clouds color/opacity updated in slow update
}
function updateCloudLook(){
  const E=ENV.env; if(!E||!cloudSprites.length) return; const season=seasonState;
  const cover=season==='winter'?1.4:season==='autumn'?1.1:season==='spring'?1.05:0.8;
  for(const c of cloudSprites){ c.mat.color.copy(E.cloud); c.mat.opacity=clamp(c.op*cover*(0.55+0.5*E.dayF)+ (season==='winter'?0.08:0), 0.1, 0.9); }
}
function updateClouds(dt){
  if(!cloudSprites.length) return; for(const c of cloudSprites){ c.sp.position.x+=c.speed*dt; if(c.sp.position.x>1750) c.sp.position.x=-1750; }
}

function applySeason(season, first=false){
  if(!first && season===seasonState) return;
  seasonState=season;
  applySeasonToMaterials(season);
  updateTreeSeason(season);
  setPlayerOutfit(season);
  setNPCSeason(season);
  if(landmarkState.fountainJets) landmarkState.fountainJets.visible = season!=='winter';
  if(landmarkState.flowers) landmarkState.flowers.visible = season!=='winter';
  const E=ENV.env, meta=SEASONS[season];
  document.body.dataset.season=season;
  for(const id of ['env-season-ico','start-season-ico']){ const el=$(id); if(el) el.textContent=meta.icon; }
  for(const id of ['env-season','start-season']){ const el=$(id); if(el) el.textContent=meta.label; }
}

function updateEnvironment(force=false){
  const now=getMinskNow(); const solar=solarPosition(now);
  if(seasonState!==now.season) applySeason(now.season, seasonState===null);
  ENV.solar=solar; ENV.env=computeEnv(solar, seasonState);
  ENV.nightLights=ENV.env.lights;
  applyEnv();
  const sec=now.h*3600+now.mi*60+now.s;
  if(force || sec-ENV.lastChipUpdate>0.9 || sec<ENV.lastChipUpdate){
    ENV.lastChipUpdate=sec; updateClockUI(now, solar);
  }
  if(force || nowSec()-ENV.lastSlowUpdate>1.0){ ENV.lastSlowUpdate=nowSec(); updateCloudLook(); }
  return now;
}
function updateClockUI(now, solar){
  const t=fmtClock(now.mins), sunTxt=`☀ ${fmtClock(solar.sunrise)} – ${fmtClock(solar.sunset)}`;
  const et=$('env-time'); if(et) et.textContent=t;
  const ed=$('env-date'); if(ed) ed.textContent = HOLIDAY.active ? `${now.da} ${MONTHS_GEN[now.mo-1]} · ${HOLIDAY.newYear?'🎄 Новый год':'🎄 Святки'}` : `${now.da} ${MONTHS_GEN[now.mo-1]}`;
  const es=$('env-sun'); if(es) es.textContent=sunTxt;
  const st=$('start-time'); if(st) st.textContent=t;
  const sd=$('start-date'); if(sd) sd.textContent = HOLIDAY.active ? `${now.da} ${MONTHS_GEN[now.mo-1]}, ${WEEKDAYS[now.dow]} · 🎄` : `${now.da} ${MONTHS_GEN[now.mo-1]}, ${WEEKDAYS[now.dow]}`;
  const ss=$('start-sun'); if(ss) ss.textContent=`${fmtClock(solar.sunrise)} – ${fmtClock(solar.sunset)}`;
  // "сейчас" badge only when running in real-time mode
  const live=$('start-credit-live'); if(live) live.textContent = DEMO.enabled ? '● ДЕМО-ВРЕМЯ' : '● LIVE · реальное время в Минске';
}
// Season-aware ambient / audio hooks are called from the main loop.
