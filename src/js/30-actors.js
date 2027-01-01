// ============================================================================
//  Physics, player character, camera, weather particles, procedural audio
// ============================================================================
const colliders = []; const colliderGrid = new Map(); const COL_CELL = 24;
let playerRoot, playerParts, playerMats, playerHat, playerScarf;
const player = { x:-380, z:-18, y:0, vy:0, rot:Math.PI, vx:0, vz:0, grounded:true, inCar:false, inFlight:false, carIdx:-1, phase:0, speed:0, moving:false, lastBoundaryToast:0 };
const cam = { yaw:0.24, pitch:0.16, dist:6.3, targetDist:6.3, curDist:6.3, look:new THREE.Vector3(), fov:58, menuT:0, shake:0 };
let cockpitGroup=null, cockpitWheel=null, cockpitTilt=null;
function initCockpit(){
  cockpitGroup=new THREE.Group(); cockpitGroup.visible=false; camera.add(cockpitGroup);
  const das=matColor('#1f2329',.75,.15); das.emissive=new THREE.Color('#0d1015'); das.emissiveIntensity=.5;
  const leather=matColor('#26292e',.6,.25); leather.emissive=new THREE.Color('#14161a'); leather.emissiveIntensity=.55;
  const add=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); m.castShadow=false; m.receiveShadow=false; cockpitGroup.add(m); return m; };
  // dashboard + instrument cluster
  add(new THREE.BoxGeometry(1.65,0.3,0.55),das,0,-0.36,-0.62,0.08); add(new THREE.BoxGeometry(1.7,0.07,0.42),matColor('#2b3037',.7,.1),0,-0.205,-0.55,0.06);
  add(new THREE.BoxGeometry(1.62,0.05,0.04),matColor('#4a515a',.5,.3),0,-0.255,-0.70);
  add(new THREE.BoxGeometry(0.52,0.16,0.035),matColor('#11151a',.4,.2),0,-0.285,-0.585,0.06);
  const dialMat=new THREE.MeshBasicMaterial({color:'#7fe1ff',toneMapped:false}); const dialMat2=new THREE.MeshBasicMaterial({color:'#ffd36a',toneMapped:false});
  for(const [dx,mat] of [[-0.14,dialMat],[0.14,dialMat2]]){ const d=new THREE.Mesh(new THREE.CircleGeometry(0.05,18),mat); d.position.set(dx,-0.283,-0.563); d.rotation.x=-0.03; cockpitGroup.add(d); }
  // A-pillars and roof line
  add(new THREE.BoxGeometry(0.075,0.9,0.08),das,-0.82,-0.02,-0.66,0.05,0.18,0.28); add(new THREE.BoxGeometry(0.075,0.9,0.08),das,0.82,-0.02,-0.66,0.05,-0.18,-0.28);
  add(new THREE.BoxGeometry(1.75,0.075,0.1),das,0,0.29,-0.68,-0.08);
  // steering wheel with hands and sleeves
  cockpitWheel=new THREE.Group(); cockpitWheel.position.set(0,-0.205,-0.52); cockpitGroup.add(cockpitWheel);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(0.195,0.03,6,16),leather); rim.castShadow=false; cockpitWheel.add(rim);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.06,0.05,14),leather); hub.rotation.x=Math.PI/2; hub.position.z=0.0; cockpitWheel.add(hub);
  for(const a of [0,2.1,-2.1]){ const sp=new THREE.Mesh(new THREE.BoxGeometry(0.038,0.17,0.03),leather); sp.geometry=new THREE.BoxGeometry(0.038,0.17,0.03); sp.position.set(Math.sin(a)*0.09,Math.cos(a)*0.075,-0.005); sp.rotation.z=-a; cockpitWheel.add(sp); }
  const skin=playerMats.skin, coat=playerMats.coat;
  for(const s of [-1,1]){
    const hand=new THREE.Mesh(new THREE.BoxGeometry(0.135,0.12,0.16),skin); hand.position.set(s*0.178,0.01,0.03); cockpitWheel.add(hand);
    const fingers=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.09,0.08),skin); fingers.position.set(s*0.182,0.0,0.095); fingers.rotation.z=s*0.25; cockpitWheel.add(fingers);
    const sleeve=new THREE.Mesh(new THREE.BoxGeometry(0.115,0.62,0.11),coat); sleeve.position.set(s*0.245,-0.31,0.16); sleeve.rotation.set(-0.9,0, s*0.28); cockpitWheel.add(sleeve);
    const cuff=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.078,0.09,10),coat); cuff.position.set(s*0.205,-0.085,0.085); cuff.rotation.set(-0.75,0,s*0.22); cockpitWheel.add(cuff);
  }
  cockpitTilt=new THREE.Group(); // reserved for subtle dashboard bounce
}
function toggleView(){
  if(player.inFlight) return;
  ui.viewMode = ui.viewMode===1 ? 0 : 1;
  if(ui.viewMode===1){ cam.pitch=0.03; playerRoot.visible=!player.inCar; showToast('Вид от первого лица'+(player.inCar?': вы за рулём':' (V — вернуть третий вид)'),'cyan',2000); }
  else { cam.pitch=0.18; playerRoot.visible=!player.inCar; showToast('Вид от третьего лица','',1800); }
  if(cockpitGroup) cockpitGroup.visible = ui.viewMode===1 && player.inCar && !player.inFlight;
  sfx('click');
}

// ---------- colliders & collision resolution ----------
function initColliders(){
  colliders.length=0; colliderGrid.clear();
  const add=(p,h)=>{ const idx=colliders.length; let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9; for(const q of p){ if(q[0]<x0)x0=q[0]; if(q[0]>x1)x1=q[0]; if(q[1]<z0)z0=q[1]; if(q[1]>z1)z1=q[1]; } const c={p,h,bb:[x0,z0,x1,z1]}; colliders.push(c);
    for(let gx=Math.floor((x0-1)/COL_CELL); gx<=Math.floor((x1+1)/COL_CELL); gx++) for(let gz=Math.floor((z0-1)/COL_CELL); gz<=Math.floor((z1+1)/COL_CELL); gz++){ const k=gx+'_'+gz; let a=colliderGrid.get(k); if(!a){a=[];colliderGrid.set(k,a);} a.push(idx); }
    return c; };
  for(const b of W.buildings){ if(b.k==='canopy') continue; add(b.p, b.h+0.3); }
  for(const c of EXTRA_COLLIDERS){ add(c.p, c.h??30); }
}
let _colScratch = [];
function nearbyColliders(x,z,r){
  const out=[]; const R=Math.max(r+1.5,4); const gx0=Math.floor((x-R)/COL_CELL), gx1=Math.floor((x+R)/COL_CELL), gz0=Math.floor((z-R)/COL_CELL), gz1=Math.floor((z+R)/COL_CELL);
  for(let gx=gx0; gx<=gx1; gx++) for(let gz=gz0; gz<=gz1; gz++){ const a=colliderGrid.get(gx+'_'+gz); if(a) for(const i of a) if(out.indexOf(i)<0) out.push(i); }
  return out;
}
function resolveCircle(pos, r){
  let hit=false;
  for(let iter=0; iter<3; iter++){
    let moved=false;
    for(const ci of nearbyColliders(pos.x,pos.z,r)){
      const c=colliders[ci]; const bb=c.bb; if(pos.x<bb[0]-r||pos.x>bb[2]+r||pos.z<bb[1]-r||pos.z>bb[3]+r) continue;
      const p=c.p; const n=p.length;
      if(pointInPolyFast(pos.x,pos.z,p)){
        let bd=1e9, bx=pos.x, bz=pos.z;
        for(let i=0;i<n;i++){ const a=p[i], b=p[(i+1)%n]; const dx=b[0]-a[0], dz=b[1]-a[1], l2=dx*dx+dz*dz; let t=l2?((pos.x-a[0])*dx+(pos.z-a[1])*dz)/l2:0; t=clamp(t,0,1); const qx=a[0]+dx*t, qz=a[1]+dz*t; const d=Math.hypot(pos.x-qx,pos.z-qz); if(d<bd){bd=d;bx=qx;bz=qz;} }
        // push OUT of the polygon: direction from the point to the nearest edge, then r+3 cm beyond the edge
        // (the old code moved the point in the opposite direction and kept it inside large colliders, e.g. when
        //  landing with a parachute on a roof or teleporting into a tree/building)
        let ox=bx-pos.x, oz=bz-pos.z; let l=Math.hypot(ox,oz);
        if(l<1e-4){ ox=pos.x-(c.bb[0]+c.bb[2])/2||0.01; oz=pos.z-(c.bb[1]+c.bb[3])/2; l=Math.hypot(ox,oz)||1; }
        pos.x=bx+ox/l*(r+0.03); pos.z=bz+oz/l*(r+0.03); moved=true; hit=true;
      } else {
        for(let i=0;i<n;i++){ const a=p[i], b=p[(i+1)%n]; const dx=b[0]-a[0], dz=b[1]-a[1], l2=dx*dx+dz*dz; let t=l2?((pos.x-a[0])*dx+(pos.z-a[1])*dz)/l2:0; t=clamp(t,0,1); const qx=a[0]+dx*t, qz=a[1]+dz*t; const ox=pos.x-qx, oz=pos.z-qz; const d=Math.hypot(ox,oz); if(d<r){ if(d<1e-4) continue; const push=(r-d); pos.x+=ox/d*push; pos.z+=oz/d*push; moved=true; hit=true; } }
      }
    }
    if(!moved) break;
  }
  return hit;
}
function collidesAt(x,z,r=0.4){ const p={x,z}; const hit=resolveCircle(p,r); return hit && Math.hypot(p.x-x,p.z-z)>0.02; }
function isFreeSpot(x,z,r=1.2){
  if(x<PLAY.minX+4||x>PLAY.maxX-4||z<PLAY.minZ+4||z>PLAY.maxZ-4) return false;
  let ok=true; for(const ci of nearbyColliders(x,z,r+1)){ const c=colliders[ci]; if(x<c.bb[0]-r-1||x>c.bb[2]+r+1||z<c.bb[1]-r-1||z>c.bb[3]+r+1) continue; if(pointInPolyFast(x,z,c.p)){ ok=false; break; } // distance to edges
    const p=c.p,n=p.length; for(let i=0;i<n;i++){ const a=p[i], b=p[(i+1)%n]; const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz; let t=l2?((x-a[0])*dx+(z-a[1])*dz)/l2:0; t=clamp(t,0,1); const d=Math.hypot(x-(a[0]+dx*t), z-(a[1]+dz*t)); if(d<r){ ok=false; break; } } if(!ok) break; }
  return ok;
}
function cameraBlocked(x,y,z){
  for(const ci of nearbyColliders(x,z,0.3)){ const c=colliders[ci]; if(c.h<4.2) continue; if(y>c.h+0.3) continue; if(x<c.bb[0]||x>c.bb[2]||z<c.bb[1]||z>c.bb[3]) continue; if(pointInPolyFast(x,z,c.p)) return true; }
  return false;
}

// ---------- humanoids (player + NPCs) ----------
const _humanMatCache = new Map();
function matColor(hex, rough=0.86, metal=0.0){ const key=hex+'_'+rough+'_'+metal; let m=_humanMatCache.get(key); if(!m){ m=new THREE.MeshStandardMaterial({color:hex,roughness:rough,metalness:metal}); _humanMatCache.set(key,m); } return m; }
const HUM_GEO = {};
function humGeo(key, make){ if(!HUM_GEO[key]) HUM_GEO[key]=make(); return HUM_GEO[key]; }
// LEGO x Minecraft minifig: every part is a brick (boxes + 8-sided cylinders only), with a cubic head,
// pixel face, stepped voxel hair, LEGO studs and blocky C-shaped hands. Keeps the same animatable parts API.
function createHumanoid(opts={}){
  const coat=opts.coat||'#3e8f83', pants=opts.pants||'#33404c', skin=opts.skin||'#e2b28d', hair=opts.hair||'#4a3426', shoes=opts.shoes||'#23262a', hatCol=opts.hat||'#f1b53f', scarfCol=opts.scarf||'#f2e7d5';
  const g=new THREE.Group();
  // ABS-plastic LEGO materials: low roughness, colourful, flat/low-poly geometry
  const torsoMat=matColor(coat,.52,.03), pantsMat=matColor(pants,.56,.02), skinMat=matColor(skin,.58,.01), hairMat=matColor(hair,.6,.02), shoeMat=matColor(shoes,.5,.06), hatMat=matColor(hatCol,.52,.03), scarfMat=matColor(scarfCol,.62,.01);
  const eyeMat=matColor('#17181c',.35), mouthMat=matColor('#7c4436',.7), shirtMat=matColor('#f4f0e6',.55), beltMat=matColor('#242932',.5,.08);
  // torso: a LEGO brick with a slightly wider shoulder plate, chest print and hips
  const torso=new THREE.Mesh(humGeo('torso',()=>new THREE.BoxGeometry(0.46,0.60,0.26)),torsoMat); torso.position.y=1.18; torso.castShadow=true; g.add(torso);
  const shoulders=new THREE.Mesh(humGeo('shoulders',()=>new THREE.BoxGeometry(0.58,0.16,0.29)),torsoMat); shoulders.position.y=1.44; shoulders.castShadow=true; g.add(shoulders);
  const hips=new THREE.Mesh(humGeo('hips',()=>new THREE.BoxGeometry(0.45,0.16,0.27)),pantsMat); hips.position.y=0.88; hips.castShadow=true; g.add(hips);
  const print=new THREE.Mesh(humGeo('print',()=>new THREE.BoxGeometry(0.17,0.21,0.025)),shirtMat); print.position.set(0.045,1.27,0.14); g.add(print);
  const pocket=new THREE.Mesh(humGeo('pocket',()=>new THREE.BoxGeometry(0.12,0.12,0.025)),beltMat); pocket.position.set(-0.115,1.12,0.14); g.add(pocket);
  const belt=new THREE.Mesh(humGeo('belt',()=>new THREE.BoxGeometry(0.47,0.055,0.275)),beltMat); belt.position.y=0.945; g.add(belt);
  // neck + cubic Minecraft head with pixel face
  const neck=new THREE.Mesh(humGeo('neck',()=>new THREE.BoxGeometry(0.15,0.09,0.15)),skinMat); neck.position.y=1.555; g.add(neck);
  const head=new THREE.Group(); head.position.y=1.75; g.add(head);
  const skull=new THREE.Mesh(humGeo('skull',()=>new THREE.BoxGeometry(0.34,0.34,0.34)),skinMat); skull.castShadow=true; head.add(skull);
  for(const sx of [-0.074,0.074]){ const eye=new THREE.Mesh(humGeo('eye',()=>new THREE.BoxGeometry(0.046,0.062,0.022)),eyeMat); eye.position.set(sx,0.026,0.176); head.add(eye); }
  const mouth=new THREE.Mesh(humGeo('mouth',()=>new THREE.BoxGeometry(0.08,0.028,0.022)),mouthMat); mouth.position.set(0,-0.074,0.176); head.add(mouth);
  // stepped voxel hair + LEGO stud on top
  const hairTop=new THREE.Mesh(humGeo('hairTop',()=>new THREE.BoxGeometry(0.385,0.12,0.385)),hairMat); hairTop.position.y=0.205; hairTop.castShadow=true; head.add(hairTop);
  const hairBack=new THREE.Mesh(humGeo('hairBack',()=>new THREE.BoxGeometry(0.365,0.25,0.09)),hairMat); hairBack.position.set(0,-0.055,-0.17); head.add(hairBack);
  for(const sx of [-1,1]){ const side=new THREE.Mesh(humGeo('hairSide',()=>new THREE.BoxGeometry(0.065,0.17,0.32)),hairMat); side.position.set(sx*0.188,0.055,-0.035); head.add(side); }
  const fringe=new THREE.Mesh(humGeo('fringe',()=>new THREE.BoxGeometry(0.34,0.075,0.085)),hairMat); fringe.position.set(0,0.125,0.19); head.add(fringe);
  const stud=new THREE.Mesh(humGeo('stud',()=>new THREE.BoxGeometry(0.14,0.055,0.14)),hairMat); stud.position.y=0.292; head.add(stud);
  // LEGO knitted hat + blocky pom-pom
  const hat=new THREE.Mesh(humGeo('hat',()=>new THREE.CylinderGeometry(0.215,0.235,0.17,8)),hatMat); hat.position.y=0.29; hat.castShadow=true; head.add(hat);
  const pom=new THREE.Mesh(humGeo('pom',()=>new THREE.BoxGeometry(0.115,0.115,0.115)),matColor('#fff5e0',.55)); pom.position.y=0.135; hat.add(pom);
  // scarf: a chunky brick around the neck
  const scarf=new THREE.Mesh(humGeo('scarf',()=>new THREE.BoxGeometry(0.47,0.115,0.32)),scarfMat); scarf.position.y=1.515; g.add(scarf);
  // arms: pivoted brick arms with cuff, blocky hand and C-shaped grip
  const armL=new THREE.Group(), armR=new THREE.Group(); armL.position.set(-0.325,1.44,0); armR.position.set(0.325,1.44,0); g.add(armL,armR);
  for(const [arm,sx] of [[armL,-1],[armR,1]]){
    const upper=new THREE.Mesh(humGeo('arm',()=>new THREE.BoxGeometry(0.15,0.55,0.195)),torsoMat); upper.position.y=-0.265; upper.castShadow=true; arm.add(upper);
    const cuff=new THREE.Mesh(humGeo('cuff',()=>new THREE.BoxGeometry(0.16,0.07,0.205)),shirtMat); cuff.position.y=-0.525; arm.add(cuff);
    const hand=new THREE.Mesh(humGeo('hand',()=>new THREE.BoxGeometry(0.155,0.14,0.2)),skinMat); hand.position.y=-0.635; hand.castShadow=true; arm.add(hand);
    const grip=new THREE.Mesh(humGeo('grip',()=>new THREE.BoxGeometry(0.065,0.085,0.11)),skinMat); grip.position.set(sx*-0.075,-0.655,0.08); arm.add(grip);
  }
  // legs: pivoted bricks with protruding shoe blocks
  const legL=new THREE.Group(), legR=new THREE.Group(); legL.position.set(-0.124,0.86,0); legR.position.set(0.124,0.86,0); g.add(legL,legR);
  for(const leg of [legL,legR]){
    const l=new THREE.Mesh(humGeo('leg',()=>new THREE.BoxGeometry(0.195,0.68,0.235)),pantsMat); l.position.y=-0.34; l.castShadow=true; leg.add(l);
    const shoe=new THREE.Mesh(humGeo('shoe',()=>new THREE.BoxGeometry(0.205,0.16,0.35)),shoeMat); shoe.position.set(0,-0.76,0.06); shoe.castShadow=true; leg.add(shoe);
  }
  g.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
  return {group:g, parts:{torso,head,armL,armR,legL,legR,hat,scarf,hips,shoulders}, mats:{coat:torsoMat,pants:pantsMat,skin:skinMat,hair:hairMat,shoes:shoeMat,hat:hatMat,scarf:scarfMat}};
}
let playerHairLong=null;
function initPlayer(){
  const h=createHumanoid({coat:'#e26b36',pants:'#2b3442',hat:'#f3b63f',scarf:'#f1e6d2'}); playerRoot=h.group; playerParts=h.parts; playerMats=h.mats; playerHat=h.parts.hat; playerScarf=h.parts.scarf; scene.add(playerRoot);
  // long voxel hair with a blocky ponytail for the female character (only bricks, LEGO/Minecraft style)
  playerHairLong=new THREE.Group(); const hm=playerMats.hair;
  const back=new THREE.Mesh(new THREE.BoxGeometry(0.39,0.42,0.12),hm); back.position.set(0,-0.2,-0.185); back.castShadow=true; playerHairLong.add(back);
  for(const sx of [-1,1]){ const strand=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.44,0.22),hm); strand.position.set(sx*0.19,-0.16,-0.07); strand.castShadow=true; playerHairLong.add(strand); }
  const tail1=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.2,0.16),hm); tail1.position.set(0,-0.46,-0.2); tail1.castShadow=true; playerHairLong.add(tail1);
  const tail2=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.18,0.12),hm); tail2.position.set(0,-0.64,-0.22); tail2.castShadow=true; playerHairLong.add(tail2);
  const tie=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.07,0.18),playerMats.hat); tie.position.set(0,-0.35,-0.19); playerHairLong.add(tie);
  playerHairLong.visible=false; playerParts.head.add(playerHairLong);
  playerRoot.position.set(player.x,terrainElev(player.x,player.z),player.z); playerRoot.rotation.y=player.rot;
  applyGender();
}
function applyGender(){
  if(!playerParts) return; const female=state.gender==='f';
  if(playerHairLong) playerHairLong.visible=female;
  const P=playerParts; P.torso.scale.set(female?0.9:1,1,female?0.92:1); P.shoulders.scale.set(female?0.86:1,1,female?0.92:1); P.hips.scale.set(female?0.96:1,1,female?0.96:1);
  P.armL.position.x=female?-0.295:-0.325; P.armR.position.x=female?0.295:0.325; P.legL.position.x=female?-0.112:-0.124; P.legR.position.x=female?0.112:0.124;
  setPlayerOutfit(seasonState||'summer');
}
function setPlayerOutfit(season){
  if(!playerMats) return; const female=state.gender==='f'; let o;
  if(female){
    if(season==='winter') o={coat:'#d8506a',pants:'#333a4a',hat:'#f3ede2',scarf:'#f2b84b',hatOn:true,scarfOn:true,skin:'#e6b590'};
    else if(season==='spring') o={coat:'#59a88f',pants:'#5b6f86',hat:'#f3ede2',scarf:'#f4e3d0',hatOn:false,scarfOn:false,skin:'#e9bb96'};
    else if(season==='summer') o={coat:'#f3d6cf',pants:'#7d9bb5',hat:'#f3ede2',scarf:'#f4e3d0',hatOn:false,scarfOn:false,skin:'#edc09b'};
    else o={coat:'#984b60',pants:'#303648',hat:'#e2bb63',scarf:'#dcc8a8',hatOn:true,scarfOn:true,skin:'#e6b590'};
  } else {
    if(season==='winter') o={coat:'#e26b36',pants:'#2b3442',hat:'#f3b63f',scarf:'#f1e6d2',hatOn:true,scarfOn:true,skin:'#e2b28d'};
    else if(season==='spring') o={coat:'#3f8d80',pants:'#374553',hat:'#e5b34a',scarf:'#e7dcc8',hatOn:false,scarfOn:false,skin:'#e5b690'};
    else if(season==='summer') o={coat:'#eee5d3',pants:'#617c92',hat:'#e5b34a',scarf:'#e7dcc8',hatOn:false,scarfOn:false,skin:'#e8b992'};
    else o={coat:'#c88b36',pants:'#3a3a40',hat:'#6e4b37',scarf:'#8f432f',hatOn:true,scarfOn:false,skin:'#e2b28d'};
  }
  playerMats.coat.color.set(o.coat); playerMats.pants.color.set(o.pants); playerMats.hat.color.set(o.hat); playerMats.scarf.color.set(o.scarf); playerMats.skin.color.set(o.skin); playerMats.shoes.color.set('#24272b');
  playerHat.visible=o.hatOn; playerScarf.visible=o.scarfOn;
}

// ---------- player update ----------
function updatePlayer(dt){
  const k=input.keys; const p=player;
  if(p.inCar){ playerRoot.visible=false; return; } if(p.inFlight) return; playerRoot.visible = ui.viewMode!==1;
  const fwd=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0) + (-input.stickY);
  const strafe=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0) + input.stickX;
  const sprint=!!(k.ShiftLeft||k.ShiftRight||input.sprintTouch);
  let l=Math.hypot(fwd,strafe); let dx=0,dz=0;
  if(l>0.08){ const cf=Math.min(1,l)/l; const f=fwd*cf, s=strafe*cf; const fx=-Math.sin(cam.yaw), fz=-Math.cos(cam.yaw); const rx=Math.cos(cam.yaw), rz=-Math.sin(cam.yaw); dx=fx*f+rx*s; dz=fz*f+rz*s; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl; }
  const maxSpeed=sprint?6.1:3.15; const tvx=dx*maxSpeed*(l>0.08?1:0), tvz=dz*maxSpeed*(l>0.08?1:0);
  const acc=p.grounded?(l>0.08?12:15):3.5; const a=1-Math.exp(-dt*acc);
  p.vx=lerp(p.vx,tvx,a); p.vz=lerp(p.vz,tvz,a);
  const sp=Math.hypot(p.vx,p.vz); p.speed=sp; p.moving=sp>0.25;
  // jump
  if(input.pressed.Space && p.grounded){ p.vy=5.4; p.grounded=false; }
  if(!p.grounded || p.y>0 || p.vy>0){ p.vy-=16.5*dt; p.y+=p.vy*dt; if(p.y<=0){ p.y=0; p.vy=0; p.grounded=true; } }
  // integrate with substeps for collision robustness
  const steps=sp*dt>0.3?2:1;
  for(let s=0;s<steps;s++){
    p.x+=p.vx*dt/steps; p.z+=p.vz*dt/steps; resolveCircle(p,0.36);
    if(p.x<PLAY.minX+3){ p.x=PLAY.minX+3; boundaryWarn(); } if(p.x>PLAY.maxX-3){ p.x=PLAY.maxX-3; boundaryWarn(); }
    if(p.z<PLAY.minZ+3){ p.z=PLAY.minZ+3; boundaryWarn(); } if(p.z>PLAY.maxZ-3){ p.z=PLAY.maxZ-3; boundaryWarn(); }
  }
  // push out of static/AI cars
  if(typeof fleet!=='undefined') for(let i=0;i<fleet.length;i++){ const r=fleet[i]; if(r.type==='player') continue; const ddx=p.x-r.x, ddz=p.z-r.z; const dd=Math.hypot(ddx,ddz); if(dd<1.35&&Math.abs(p.y)<2){ const nx=dd>0.001?ddx/dd:1, nz=dd>0.001?ddz/dd:0; p.x=r.x+nx*1.35; p.z=r.z+nz*1.35; } }
  if(ui.viewMode===1){ p.rot=cam.yaw+Math.PI; if(p.moving) p.phase+=sp*dt*(sprint?2.35:2.55); }
  else if(p.moving){ const tr=Math.atan2(p.vx,p.vz); p.rot=lerpAngle(p.rot,tr,1-Math.exp(-dt*12)); p.phase+=sp*dt*(sprint?2.35:2.55); }
  const amp=clamp(sp/3.1,0,1.5)*(sprint?0.95:0.55);
  const sw=Math.sin(p.phase), cw=Math.cos(p.phase);
  const P=playerParts;
  if(ui.viewMode===1){ playerRoot.position.set(p.x,terrainElev(p.x,p.z)+p.y,p.z); playerRoot.rotation.set(0,p.rot,0); return; }
  if(!p.grounded){ P.legL.rotation.x=lerp(P.legL.rotation.x,-0.55,0.2); P.legR.rotation.x=lerp(P.legR.rotation.x,0.35,0.2); P.armL.rotation.x=lerp(P.armL.rotation.x,-1.1,0.2); P.armR.rotation.x=lerp(P.armR.rotation.x,-0.6,0.2); }
  else { const targetL=sw*amp, targetR=-sw*amp; P.legL.rotation.x=lerp(P.legL.rotation.x,targetL,1-Math.exp(-dt*18)); P.legR.rotation.x=lerp(P.legR.rotation.x,targetR,1-Math.exp(-dt*18)); P.armL.rotation.x=lerp(P.armL.rotation.x,-sw*amp*0.85,1-Math.exp(-dt*16)); P.armR.rotation.x=lerp(P.armR.rotation.x,sw*amp*0.85,1-Math.exp(-dt*16)); }
  P.armL.rotation.z=0.06+Math.abs(sw)*0.04; P.armR.rotation.z=-0.06-Math.abs(sw)*0.04;
  const bob=p.grounded?Math.abs(cw)*0.035*clamp(sp/3.1,0,1.5)+Math.sin(nowSec()*1.7)*0.008:0;
  p.yOffset=bob;
  playerRoot.position.set(p.x,terrainElev(p.x,p.z)+p.y+bob,p.z); playerRoot.rotation.y=p.rot; playerRoot.rotation.x=sprint&&p.moving&&p.grounded?0.06:0;
}
let lastBoundaryWarn=0;
function boundaryWarn(){ const t=nowSec(); if(t-lastBoundaryWarn>6){ lastBoundaryWarn=t; showToast('Дальше начинается лес и соседние деревни — вернитесь в Копище','',3000); } }

// ---------- camera ----------
function updateCamera(dt){
  if(ui.phase==='menu'||ui.phase==='loading'){
    if(!ui.modal) cam.menuT+=dt; // freeze the orbiting menu camera while a modal/map is open
    const t=cam.menuT*0.035;
    const px=-250+Math.sin(t)*170, pz=-20+Math.cos(t)*210, py=52+Math.sin(t*1.7)*9;
    camera.position.set(px,py,pz);
    const lx=-250+Math.sin(t+0.7)*55, lz=-20+Math.cos(t+0.7)*70; camera.lookAt(lx,7,lz);
    camera.fov=55; camera.updateProjectionMatrix();
    skyMesh.position.copy(camera.position);
    return;
  }
  if(ui.phase!=='playing' && ui.phase!=='paused'){ if(typeof cockpitHiddenIdx!=='undefined' && cockpitHiddenIdx>=0) setCockpitHidden(cockpitHiddenIdx,false); return; }
  if(player.inFlight && typeof flight!=='undefined' && flight.active){ if(cockpitGroup) cockpitGroup.visible=false; if(cockpitHiddenIdx>=0) setCockpitHidden(cockpitHiddenIdx,false); updateFlightCamera(dt); return; }
  const inCockpit = ui.viewMode===1 && player.inCar && player.carIdx>=0 && !!fleet[player.carIdx];
  if(typeof cockpitHiddenIdx!=='undefined'){ if(inCockpit){ if(cockpitHiddenIdx!==player.carIdx) setCockpitHidden(player.carIdx,true); } else if(cockpitHiddenIdx>=0) setCockpitHidden(cockpitHiddenIdx,false); }
  const setFov=(want)=>{ cam.fov=lerp(cam.fov,want,1-Math.exp(-dt*5)); if(Math.abs(camera.fov-cam.fov)>0.02){ camera.fov=cam.fov; camera.updateProjectionMatrix(); } };
  // ---- first-person walking (V) ----
  if(ui.viewMode===1 && !player.inCar){
    if(cockpitGroup) cockpitGroup.visible=false;
    cam.pitch=clamp(cam.pitch,-1.1,1.1);
    const bob=Math.sin(player.phase*2.0)*0.028*clamp(player.speed/4,0,1)+Math.sin(nowSec()*1.7)*0.006; const eye=terrainElev(player.x,player.z)+player.y+1.62+bob;
    const k=1-Math.exp(-dt*26); camera.position.x=lerp(camera.position.x,player.x,k); camera.position.y=lerp(camera.position.y,eye,k); camera.position.z=lerp(camera.position.z,player.z,k);
    camera.rotation.order='YXZ'; camera.rotation.set(-cam.pitch, cam.yaw, 0);
    cam.look.set(player.x,eye,player.z); setFov(70); skyMesh.position.copy(camera.position); return;
  }
  // ---- first-person cockpit while driving (V): steering wheel and hands ----
  if(ui.viewMode===1 && player.inCar && player.carIdx>=0 && fleet[player.carIdx]){
    const c=fleet[player.carIdx]; if(cockpitGroup) cockpitGroup.visible=true; if(cockpitWheel) cockpitWheel.rotation.z=-c.steer*2.6;
    const ca=Math.cos(c.angle), sa=Math.sin(c.angle); const lx=-0.16, lz=-0.35; const px=c.x+lx*ca+lz*sa, pz=c.z-lx*sa+lz*ca;
    const shake=Math.sin(performance.now()*0.045)*0.006*clamp(Math.abs(c.speed)/14,0,1); const eyeY=terrainElev(c.x,c.z)+(c.y||0)+1.335+shake;
    camera.position.set(px,eyeY,pz); camera.rotation.order='YXZ'; camera.rotation.set(-0.055, c.angle-Math.PI/2, -c.steer*0.045);
    cam.look.set(px+Math.cos(c.angle)*10, eyeY, pz-Math.sin(c.angle)*10); setFov(68+clamp(Math.abs(c.speed)/28,0,1)*9); skyMesh.position.copy(camera.position); return;
  }
  if(cockpitGroup) cockpitGroup.visible=false;
  let tx,ty,tz, wantDist, wantPitch;
  const driving=player.inCar && player.carIdx>=0 && !!fleet[player.carIdx];
  if(driving){
    const c=fleet[player.carIdx]; tx=c.x; ty=terrainElev(c.x,c.z)+(c.y||0)+1.35; tz=c.z; wantDist=10.6; wantPitch=0.235;
    // Chase camera is rigidly locked behind the car: the yaw is set from the car heading every frame (no slow lerp),
    // the boom and look-at point are recomputed from the car each frame below. It can never slide to the side,
    // lag behind or stay put when the car turns, reverses, drives on slopes or the frame rate drops.
    cam.yaw=-c.angle-Math.PI/2;
    cam.targetDist=clamp(input.wheel?cam.targetDist+input.wheel*1.2:wantDist, 6.2, 15.5); if(!input.wheel) cam.targetDist=lerp(cam.targetDist, wantDist, 1-Math.exp(-dt*3.2)); cam.pitch=lerp(cam.pitch,wantPitch,1-Math.exp(-dt*6.5));
  } else {
    tx=player.x; ty=terrainElev(player.x,player.z)+player.y+1.55+(player.yOffset||0); tz=player.z; wantDist=5.7;
    if(input.wheel) cam.targetDist=clamp(cam.targetDist+input.wheel*0.004, 2.6, 12.5); cam.targetDist=clamp(cam.targetDist,2.6,12.5);
    cam.pitch=clamp(cam.pitch, -0.12, 1.15);
    // walking: the camera is ALWAYS behind the character's back
    if(player.moving){ const targetYaw=player.rot+Math.PI; cam.yaw=lerpAngle(cam.yaw,targetYaw,1-Math.exp(-dt*6.5)); }
    cam.look.set(tx,ty,tz);
    cam.boomDist=null;
  }
  if(input.wheel) input.wheel=0;
  cam.curDist=lerp(cam.curDist, cam.targetDist, 1-Math.exp(-dt*8));
  const cp=Math.cos(cam.pitch), sp=Math.sin(cam.pitch);
  const ox=Math.sin(cam.yaw)*cp, oy=sp, oz=Math.cos(cam.yaw)*cp;
  // camera wall collision: shorten if blocked
  let dist=cam.curDist; let blockedAt=0;
  for(let i=1;i<=24;i++){
    const f=i/24; const sx=tx+ox*dist*f, sy=ty+oy*dist*f+0.25*f, sz=tz+oz*dist*f;
    if(cameraBlocked(sx,sy,sz)){ blockedAt=f; break; }
  }
  if(blockedAt>0) dist=Math.max(1.25, dist*(blockedAt-0.05));
  if(driving){ cam.boomDist=cam.boomDist==null?dist:lerp(cam.boomDist, dist, 1-Math.exp(-dt*(blockedAt>0?26:12))); dist=cam.boomDist; }
  const px=tx+ox*dist, pz=tz+oz*dist, py=Math.max(terrainElev(px,pz)+0.5, ty+oy*dist+0.25);
  if(driving){
    // rigid follow: position and look-at point are written directly from the car pose (zero positional lag)
    camera.position.set(px,py,pz); cam.look.set(tx,ty,tz);
  } else {
    const k=1-Math.exp(-dt*(blockedAt>0?22:15));
    camera.position.x=lerp(camera.position.x,px,k); camera.position.y=lerp(camera.position.y,py,k); camera.position.z=lerp(camera.position.z,pz,k);
    cam.look.x=lerp(cam.look.x,tx,1-Math.exp(-dt*20)); cam.look.y=lerp(cam.look.y,ty,1-Math.exp(-dt*20)); cam.look.z=lerp(cam.look.z,tz,1-Math.exp(-dt*20));
  }
  if(cam.shake>0.001){ cam.shake*=Math.exp(-dt*5); camera.position.x+=(Math.random()-.5)*cam.shake; camera.position.y+=(Math.random()-.5)*cam.shake; }
  camera.lookAt(cam.look);
  // dynamic FOV while driving fast
  const spd=player.inCar && fleet[player.carIdx] ? Math.abs(fleet[player.carIdx].speed) : 0;
  setFov(58 + (player.inCar ? clamp(spd/27,0,1)*6 : 0));
  skyMesh.position.copy(camera.position);
}

// ---------- weather particles ----------
const particleSys = { snow:null, leaves:null, petals:null, current:'summer' };
function initParticles(){
  const texSnow=makeTex(64,64,(x,W,H)=>{ x.clearRect(0,0,W,H); const g=x.createRadialGradient(32,32,0,32,32,30); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.45,'rgba(255,255,255,.85)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle=g; x.beginPath(); x.arc(32,32,30,0,TAU); x.fill(); });
  const texLeaf=makeTex(64,64,(x,W,H)=>{ x.clearRect(0,0,W,H); x.translate(32,32); x.rotate(0.6); x.fillStyle='#d98a2c'; x.beginPath(); x.ellipse(0,0,22,10,0,0,TAU); x.fill(); x.strokeStyle='#8a4a18'; x.lineWidth=2; x.beginPath(); x.moveTo(-22,0); x.lineTo(20,0); x.stroke(); x.fillStyle='#c05a25'; x.beginPath(); x.ellipse(6,4,12,6,0.5,0,TAU); x.fill(); });
  const texPetal=makeTex(64,64,(x,W,H)=>{ x.clearRect(0,0,W,H); x.translate(32,32); x.rotate(-0.5); const g=x.createLinearGradient(-18,0,18,0); g.addColorStop(0,'#ffdbe8'); g.addColorStop(1,'#f3a7c4'); x.fillStyle=g; x.beginPath(); x.ellipse(0,0,20,10,0,0,TAU); x.fill(); x.fillStyle='rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(-5,-2,8,4,0.2,0,TAU); x.fill(); });
  function mk(count, tex, size, color, opacity, opts){
    const pos=new Float32Array(count*3); const data=[]; const rnd=mulberry32(opts.seed);
    for(let i=0;i<count;i++){ pos[i*3]=(rnd()-.5)*76; pos[i*3+1]=rnd()*34; pos[i*3+2]=(rnd()-.5)*76; data.push({fall:opts.fall[0]+rnd()*(opts.fall[1]-opts.fall[0]), ph:rnd()*TAU, sway:opts.sway[0]+rnd()*opts.sway[1], wind:opts.wind*(0.4+rnd()*0.8)}); }
    const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    const mat=new THREE.PointsMaterial({map:tex,size,transparent:true,opacity,depthWrite:false,sizeAttenuation:true,color,alphaTest:0.02,fog:false});
    const pts=new THREE.Points(geo,mat); pts.frustumCulled=false; pts.renderOrder=6; pts.visible=false; scene.add(pts);
    return {pts,pos,data,count,geo};
  }
  particleSys.snow=mk(1300,texSnow,0.13,0xffffff,0.88,{fall:[1.1,2.4],sway:[0.2,0.7],wind:1.3,seed:1});
  particleSys.leaves=mk(340,texLeaf,0.23,0xffffff,0.95,{fall:[0.45,1.1],sway:[0.6,1.5],wind:1.0,seed:2});
  particleSys.petals=mk(260,texPetal,0.15,0xffffff,0.92,{fall:[0.3,0.75],sway:[0.4,1.2],wind:0.9,seed:3});
}
function updateParticles(dt, season, t){
  const cur = season==='winter'?'snow':season==='autumn'?'leaves':season==='spring'?'petals':null;
  const px = ui.phase==='playing' ? (player.inCar?fleet[player.carIdx].x:player.x) : camera.position.x;
  const pz = ui.phase==='playing' ? (player.inCar?fleet[player.carIdx].z:player.z) : camera.position.z;
  for(const key of ['snow','leaves','petals']){
    const sys=particleSys[key]; if(!sys) continue; const on=key===cur; sys.pts.visible=on; if(!on) continue;
    sys.pts.position.set(px,terrainElev(px,pz),pz); const pos=sys.pos, data=sys.data, n=sys.count;
    for(let i=0;i<n;i++){
      const d=data[i]; let x=pos[i*3], y=pos[i*3+1], z=pos[i*3+2];
      y-=d.fall*dt; x+=(Math.sin(t*0.8+d.ph)*d.sway + d.wind)*dt; z+=(Math.cos(t*0.65+d.ph)*d.sway*0.8 + d.wind*0.35)*dt;
      if(y<0.05){ y+=34; x=(Math.random()-.5)*76; z=(Math.random()-.5)*76; }
      if(x>38) x-=76; else if(x<-38) x+=76; if(z>38) z-=76; else if(z<-38) z+=76;
      pos[i*3]=x; pos[i*3+1]=y; pos[i*3+2]=z;
    }
    sys.geo.attributes.position.needsUpdate=true;
  }
}

// ---------- procedural audio ----------
const AUDIO = { ctx:null, master:null, engineOsc:null, engineOsc2:null, engineGain:null, engineFilter:null, windGain:null, muted:false, ready:false };
function audioInit(){
  if(AUDIO.ctx){ if(AUDIO.ctx.state==='suspended') AUDIO.ctx.resume().catch(()=>{}); return; }
  try {
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return; const ctx=new AC(); AUDIO.ctx=ctx;
    const master=ctx.createGain(); master.gain.value=AUDIO.muted?0:0.55; master.connect(ctx.destination); AUDIO.master=master;
    // ambient wind noise
    const len=ctx.sampleRate*2; const buf=ctx.createBuffer(1,len,ctx.sampleRate); const data=buf.getChannelData(0); let last=0; for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; data[i]=last*3.2; }
    const src=ctx.createBufferSource(); src.buffer=buf; src.loop=true; const flt=ctx.createBiquadFilter(); flt.type='lowpass'; flt.frequency.value=420; const wg=ctx.createGain(); wg.gain.value=0.06; src.connect(flt); flt.connect(wg); wg.connect(master); src.start(); AUDIO.windGain=wg;
    // engine
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(); o1.type='sawtooth'; o2.type='square'; o1.frequency.value=55; o2.frequency.value=82.5;
    const ef=ctx.createBiquadFilter(); ef.type='lowpass'; ef.frequency.value=340; ef.Q.value=1.2; const eg=ctx.createGain(); eg.gain.value=0; o1.connect(ef); o2.connect(ef); ef.connect(eg); eg.connect(master); o1.start(); o2.start();
    AUDIO.engineOsc=o1; AUDIO.engineOsc2=o2; AUDIO.engineGain=eg; AUDIO.engineFilter=ef; AUDIO.ready=true;
  } catch(e){ console.warn('audio unavailable', e); }
}
function audioUpdate(dt){
  if(!AUDIO.ready||!AUDIO.ctx) return; const ctx=AUDIO.ctx; if(ctx.state!=='running') return;
  const driving=ui.phase==='playing'&&player.inCar&&fleet[player.carIdx]; let sp=0, thr=0;
  if(driving){ sp=Math.abs(fleet[player.carIdx].speed); thr=(input.keys.KeyW||input.keys.ArrowUp||Math.abs(input.stickY)>0.3)?1:0; }
  const f=48+sp*6.2+thr*24; const t=ctx.currentTime; AUDIO.engineOsc.frequency.setTargetAtTime(f,t,0.08); AUDIO.engineOsc2.frequency.setTargetAtTime(f*1.5,t,0.08); AUDIO.engineFilter.frequency.setTargetAtTime(300+sp*32,t,0.1); AUDIO.engineGain.gain.setTargetAtTime(driving?(0.035+clamp(sp/27,0,1)*0.05):0,t,0.12);
  if(AUDIO.windGain) AUDIO.windGain.gain.setTargetAtTime(seasonState==='winter'?0.085:0.05,t,0.4);
}
function audioTone(freq, dur=0.14, type='sine', gain=0.12, delay=0){ if(!AUDIO.ready||AUDIO.muted) return; try{ const c=AUDIO.ctx; const o=c.createOscillator(), g=c.createGain(); o.type=type; o.frequency.value=freq; o.connect(g); g.connect(AUDIO.master); const t=c.currentTime+delay; g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(gain,t+0.015); g.gain.exponentialRampToValueAtTime(0.0001,t+dur); o.start(t); o.stop(t+dur+0.03); }catch(e){} }
function sfx(kind){ if(kind==='click') audioTone(620,0.07,'triangle',0.07); else if(kind==='ok'){ audioTone(660,0.12,'triangle',0.1); audioTone(880,0.16,'triangle',0.1,0.09); } else if(kind==='collect'){ audioTone(880,0.1,'sine',0.1); audioTone(1175,0.12,'sine',0.1,0.08); audioTone(1568,0.2,'sine',0.08,0.16); } else if(kind==='mission'){ [523,659,784,1047].forEach((f,i)=>audioTone(f,0.24,'triangle',0.11,i*0.11)); } else if(kind==='bad'){ audioTone(180,0.2,'sawtooth',0.08); } }
function horn(){ if(!AUDIO.ready||AUDIO.muted) return; try{ const c=AUDIO.ctx; for(const f of [415,523]){ const o=c.createOscillator(), g=c.createGain(); o.type='square'; o.frequency.value=f; o.connect(g); g.connect(AUDIO.master); const t=c.currentTime; g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.09,t+0.02); g.gain.setValueAtTime(0.09,t+0.32); g.gain.exponentialRampToValueAtTime(0.0001,t+0.42); o.start(t); o.stop(t+0.45); } }catch(e){} }
