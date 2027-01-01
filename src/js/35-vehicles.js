// ============================================================================
//  Vehicles: instanced fleet, traffic AI, parked cars, driving physics, NPCs
// ============================================================================
const fleet = [];
let fleetMeshes = null, carGeos = null, carLocals = null;
let trafficGraph = null, aiActive = true;
const CAR_COLORS = ['#e9ebec','#e9ebec','#c9cdd1','#9ca1a6','#6d7378','#3d4248','#24282d','#24282d','#2f4f73','#315b8c','#a63532','#c4473b','#7e2e2e','#6f5a45','#4d6650','#c9a24a','#d7d9dc','#555b62'];
const CAR_COLOR_NAMES = ['белый','серебристый','серый','графитовый','чёрный','синий','красный','бордовый','коричневый','зелёный','бежевый'];
const CAR_MODELS = ['Городской кроссовер','Семейный седан','Компактный хэтчбек','Универсал','Кроссовер 4×4','Лифтбек'];

function buildCarGeos(){
  const shape=new THREE.Shape();
  shape.moveTo(-2.12,0.34); shape.lineTo(-2.12,0.86); shape.lineTo(-1.92,0.98); shape.lineTo(-1.42,1.04); shape.lineTo(-0.98,1.51); shape.lineTo(0.42,1.53); shape.lineTo(1.02,1.06); shape.lineTo(1.94,0.98); shape.lineTo(2.15,0.82); shape.lineTo(2.15,0.36); shape.lineTo(1.9,0.3); shape.lineTo(-1.9,0.3); shape.closePath();
  const body=new THREE.ExtrudeGeometry(shape,{depth:1.7,bevelEnabled:true,bevelThickness:0.055,bevelSize:0.055,bevelSegments:1,steps:1,curveSegments:4}); body.translate(0,0,-0.85);
  // glass shell as manual quads
  const P=[],N=[];
  const addG=(a,b,c,d,n)=>{ const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]; const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx; if(nx*n[0]+ny*n[1]+nz*n[2]<0){ [b,d]=[d,b]; } for(const q of [a,b,c,a,c,d]){ P.push(q[0],q[1],q[2]); N.push(n[0],n[1],n[2]); } };
  addG([1.045,1.085,-0.73],[1.045,1.085,0.73],[0.48,1.525,0.63],[0.48,1.525,-0.63],[0.72,0.69,0]); // windshield
  addG([-1.46,1.07,0.72],[-1.46,1.07,-0.72],[-0.99,1.51,-0.62],[-0.99,1.51,0.62],[-0.72,0.69,0]); // rear glass
  addG([-0.95,1.49,0.918],[-1.31,1.075,0.918],[0.88,1.075,0.918],[0.42,1.49,0.918],[0,0,1]); // right side glass (auto winding by normal)
  addG([-0.95,1.49,-0.918],[-1.31,1.075,-0.918],[0.88,1.075,-0.918],[0.42,1.49,-0.918],[0,0,-1]);
  const glass=new THREE.BufferGeometry(); glass.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); glass.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  const wheel=new THREE.CylinderGeometry(0.335,0.335,0.24,14); wheel.rotateX(Math.PI/2);
  const light=new THREE.BoxGeometry(0.075,0.15,0.36);
  carGeos={body,glass,wheel,light};
  const M=(x,y,z)=>{ const m=new THREE.Matrix4(); m.makeTranslation(x,y,z); return m; };
  carLocals={ wheels:[M(1.36,0.335,0.855),M(1.36,0.335,-0.855),M(-1.36,0.335,0.855),M(-1.36,0.335,-0.855)], heads:[M(2.145,0.72,0.6),M(2.145,0.72,-0.6)], tails:[M(-2.14,0.79,0.6),M(-2.14,0.79,-0.6)] };
}
function initFleetMeshes(){
  const N=fleet.length; if(!N){ return; }
  const mk=(geo,mat,count,cast)=>{ const m=new THREE.InstancedMesh(geo,mat,count); m.castShadow=!!cast; m.receiveShadow=false; m.frustumCulled=false; scene.add(m); return m; };
  fleetMeshes={ body:mk(carGeos.body,MATS.carBody,N,true), glass:mk(carGeos.glass,MATS.carGlass,N,false), wheels:mk(carGeos.wheel,MATS.carWheel,N*4,true), heads:mk(carGeos.light,MATS.carHead,N*2,false), tails:mk(carGeos.light,MATS.carTail,N*2,false) };
  const col=new THREE.Color();
  fleet.forEach((c,i)=>{ fleet[i].idx=i; col.set(c.color||'#c9cdd1'); fleetMeshes.body.setColorAt(i,col); updateCarInstance(i); });
  fleetMeshes.body.instanceColor.needsUpdate=true;
  AUDIO_CAR_LIGHTS_DIRTY=true;
}
let AUDIO_CAR_LIGHTS_DIRTY=true;
const _carBaseM=new THREE.Matrix4(), _carTmpM=new THREE.Matrix4(), _carZeroM=new THREE.Matrix4().makeScale(0,0,0);
let cockpitHiddenIdx=-1;
function setCockpitHidden(i, hide){
  if(!fleetMeshes||i<0) return;
  if(hide){ cockpitHiddenIdx=i; updateCarInstance(i); }
  else if(cockpitHiddenIdx===i){ cockpitHiddenIdx=-1; updateCarInstance(i); }
}
function updateCarInstance(i){
  const c=fleet[i], m=fleetMeshes; if(!m) return;
  if(i===cockpitHiddenIdx){ m.body.setMatrixAt(i,_carZeroM); m.glass.setMatrixAt(i,_carZeroM); for(let w=0;w<4;w++) m.wheels.setMatrixAt(i*4+w,_carZeroM); for(let k=0;k<2;k++){ m.heads.setMatrixAt(i*2+k,_carZeroM); m.tails.setMatrixAt(i*2+k,_carZeroM); } m.body.instanceMatrix.needsUpdate=true; m.glass.instanceMatrix.needsUpdate=true; m.wheels.instanceMatrix.needsUpdate=true; m.heads.instanceMatrix.needsUpdate=true; m.tails.instanceMatrix.needsUpdate=true; return; }
  _carBaseM.makeRotationY(c.angle); _carBaseM.setPosition(c.x, terrainElev(c.x,c.z)+(c.y||0), c.z);
  m.body.setMatrixAt(i,_carBaseM); m.glass.setMatrixAt(i,_carBaseM);
  for(let w=0;w<4;w++){ _carTmpM.multiplyMatrices(_carBaseM, carLocals.wheels[w]); m.wheels.setMatrixAt(i*4+w,_carTmpM); }
  for(let k=0;k<2;k++){ _carTmpM.multiplyMatrices(_carBaseM, carLocals.heads[k]); m.heads.setMatrixAt(i*2+k,_carTmpM); _carTmpM.multiplyMatrices(_carBaseM, carLocals.tails[k]); m.tails.setMatrixAt(i*2+k,_carTmpM); }
  m.body.instanceMatrix.needsUpdate=true; m.glass.instanceMatrix.needsUpdate=true; m.wheels.instanceMatrix.needsUpdate=true; m.heads.instanceMatrix.needsUpdate=true; m.tails.instanceMatrix.needsUpdate=true;
}
function addFleetCar(rec){ rec.idx=fleet.length; fleet.push(rec); return rec.idx; }

// ---------- road graph / edge sampling ----------
function nodeKeyOf(p){ return Math.round(p[0]*2)+'_'+Math.round(p[1]*2); }
function buildEdgeGraph(classes,minLen,maxDist){
  const edges=[], out=new Map();
  const addOut=(k,o)=>{ let a=out.get(k); if(!a){a=[];out.set(k,a);} a.push(o); };
  for(const r of W.roads){
    if(!classes.includes(r.c)||r.len<minLen) continue;
    const mid=centroid2(r.p); if(Math.hypot(mid[0],mid[1])>maxDist) continue;
    const a=nodeKeyOf(r.p[0]), b=nodeKeyOf(r.p[r.p.length-1]); if(a===b) continue;
    const e={r,pts:r.p,a,b,cum:[0],len:0}; for(let i=1;i<r.p.length;i++) e.cum.push(e.cum[i-1]+Math.hypot(r.p[i][0]-r.p[i-1][0], r.p[i][1]-r.p[i-1][1])); e.len=e.cum[e.cum.length-1]; if(e.len<minLen) continue;
    const ei=edges.length; edges.push(e);
    if(r.ow){ addOut(a,{e:ei,dir:1,end:b}); }
    else { addOut(a,{e:ei,dir:1,end:b}); addOut(b,{e:ei,dir:-1,end:a}); }
  }
  return {edges, out};
}
function sampleEdge(e, dir, s, laneOff){
  let target = dir===1 ? s : e.len - s; target=clamp(target,0,e.len);
  const cum=e.cum, p=e.pts; let i=0; while(i<cum.length-2 && cum[i+1]<target) i++;
  const segL=cum[i+1]-cum[i]||1; const t=clamp((target-cum[i])/segL,0,1);
  const ax=p[i][0], az=p[i][1], bx=p[i+1][0], bz=p[i+1][1];
  let hx=(bx-ax)*dir, hz=(bz-az)*dir; const l=Math.hypot(hx,hz)||1; hx/=l; hz/=l;
  const rx=-hz, rz=hx; // right of travel
  return { x: ax+(bx-ax)*t + rx*laneOff, z: az+(bz-az)*t + rz*laneOff, hx, hz };
}
function pickNextEdge(graph, curEdge, curDir, heading){
  const node = curDir===1 ? curEdge.b : curEdge.a; const outs = graph.out.get(node)||[];
  let cand=outs.filter(o=>!(o.e===curEdge.r && false));
  // exclude going back on the same edge in reverse; U-turn only as fallback
  const noBack = cand.filter(o=>!(o.e===graph.edges.indexOf(curEdge)));
  const pool = noBack.length?noBack:cand;
  if(!pool.length) return {e:graph.edges.indexOf(curEdge), dir:-curDir};
  const scored=pool.map(o=>{ const e=graph.edges[o.e]; const sm=sampleEdge(e,o.dir,0,0); return {o,dot:sm.hx*heading.hx+sm.hz*heading.hz}; });
  const straight=scored.filter(s=>s.dot>0.25); const list=straight.length?straight:scored;
  // randomized among reasonable options (prefer straight slightly)
  list.sort((a,b)=>b.dot-a.dot); const pick = Math.random()<0.62 ? list[0] : list[Math.floor(Math.random()*list.length)];
  return pick.o;
}
function speedForClass(c){ return c==='secondary'?11.2:c==='tertiary'?10.2:c==='unclassified'?8.2:c==='service'?5.5:7.8; }

// ---------- parked cars ----------
function parkingSpotFree(x,z,minD=2.45){
  if(x<PLAY.minX+8||x>PLAY.maxX-8||z<PLAY.minZ+8||z>PLAY.maxZ-8) return false;
  if(waterBodyAt(x,z)) return false; // never park in a lake or pond
  if(!isFreeSpot(x,z,1.36)) return false;
  for(const c of fleet){ if(Math.hypot(c.x-x,c.z-z)<minD) return false; }
  return true;
}
function generateParkedCars(){
  const rnd=mulberry32(424242);
  // street parking
  const roads=W.roads.filter(r=>['secondary','tertiary','residential','unclassified'].includes(r.c)&&r.len>26&&(centroid2(r.p)[0]*-0.15+centroid2(r.p)[1]*0.0)<3000&&Math.hypot(centroid2(r.p)[0]+150,centroid2(r.p)[1])<1020).sort((a,b)=>Math.hypot(centroid2(a.p)[0]+150,centroid2(a.p)[1])-Math.hypot(centroid2(b.p)[0]+150,centroid2(b.p)[1]));
  let nStreet=0;
  for(const r of roads){
    if(nStreet>=92) break; const pts=r.p; const total=r.len; let side=(rnd()<.5?1:-1); let s=6+rnd()*10;
    while(s<total-8 && nStreet<92){
      // find segment
      let acc=0, i=1; for(;i<pts.length;i++){ const d=Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); if(acc+d>=s) break; acc+=d; }
      if(i>=pts.length) break; const a=pts[i-1], b=pts[i]; const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1; const t=(s-acc)/L; const dx=(b[0]-a[0])/L, dz=(b[1]-a[1])/L; const x=a[0]+(b[0]-a[0])*t + (-dz)*side*(r.w/2+1.08), z=a[1]+(b[1]-a[1])*t + dx*side*(r.w/2+1.08);
      if(rnd()<0.62 && parkingSpotFree(x,z,2.5)){ addFleetCar({type:'parked',x,z,angle:Math.atan2(-dz,dx)+(side>0?0:Math.PI),speed:0,steer:0,color:CAR_COLORS[Math.floor(rnd()*CAR_COLORS.length)],model:CAR_MODELS[Math.floor(rnd()*CAR_MODELS.length)],name:'Автомобиль',occupied:false}); nStreet++; }
      s+=15+rnd()*12; if(rnd()<0.32) side=-side;
    }
  }
  // parking lots
  const lots=W.parkings.filter(p=>p.a>160&&p.a<5200&&Math.hypot(centroid2(p.p)[0]+100,centroid2(p.p)[1])<1000).sort((a,b)=>b.a-a.a).slice(0,28);
  let nLot=0;
  for(const lot of lots){
    if(nLot>=135) break; const o=obb2D(lot.p); if(o.hw<4.5||o.hd<3.2) continue; const ca=Math.cos(o.a), sa=Math.sin(o.a); const P=(u,v)=>[o.x+u*ca-v*sa, o.z+u*sa+v*ca];
    const rows=[]; if(o.hd>12){ rows.push(o.hd-3.2, -(o.hd-3.2), 0); } else if(o.hd>6.2){ rows.push(o.hd-3.0, -(o.hd-3.0)); } else { rows.push(0); }
    for(const v of rows){
      for(let u=-o.hw+2.2; u<=o.hw-2.2; u+=2.95){
        if(nLot>=135) break; if(rnd()<0.46) continue; const q=P(u,v); if(!pointInPolyFast(q[0],q[1],lot.p)) continue; if(!parkingSpotFree(q[0],q[1],2.42)) continue;
        // heading along local v (perpendicular to long axis), alternate sign per row
        const ang=-o.a-Math.PI/2+(v>1?Math.PI:0);
        addFleetCar({type:'parked',x:q[0],z:q[1],angle:ang,speed:0,steer:0,color:CAR_COLORS[Math.floor(rnd()*CAR_COLORS.length)],model:CAR_MODELS[Math.floor(rnd()*CAR_MODELS.length)],name:'Автомобиль',occupied:false}); nLot++;
      }
    }
  }
  // starter cars near the main square so the player can drive almost immediately
  const near=nearestDriveRoadInfo(player.x,player.z,140);
  if(near){
    const rx=-near.dz, rz=near.dx; // right of road direction
    for(const [dist,side] of [[16,1],[32,1],[48,-1],[65,1],[82,-1]]){
      const x=near.x+near.dx*dist+rx*side*(near.w/2+1.1), z=near.z+near.dz*dist+rz*side*(near.w/2+1.1);
      if(parkingSpotFree(x,z,2.4)) addFleetCar({type:'parked',x,z,angle:Math.atan2(-near.dz,near.dx)+(side>0?0:Math.PI),speed:0,steer:0,color:CAR_COLORS[Math.floor(rnd()*CAR_COLORS.length)],model:'Городской кроссовер',name:'Автомобиль',occupied:false});
    }
  }
}
function spawnAICars(){
  trafficGraph=buildEdgeGraph(['secondary','tertiary','residential','unclassified'],24,1320);
  const G=trafficGraph; if(!G.edges.length) return; const rnd=mulberry32(778899); let made=0, tries=0;
  while(made<24 && tries<600){
    tries++; const ei=Math.floor(rnd()*G.edges.length), e=G.edges[ei]; const mid=centroid2(e.pts); if(Math.hypot(mid[0]+120,mid[1])>1000) continue;
    let dir=1; if(!e.r.ow && rnd()<.5) dir=-1; const laneOff=e.r.ow?Math.min(1.9,e.r.w*0.2):Math.min(2.0,e.r.w*0.23);
    const s=6+rnd()*Math.max(1,e.len-12); const sm=sampleEdge(e,dir,s,laneOff); if(!isFreeSpot(sm.x,sm.z,2.2)) continue; if(fleet.some(c=>Math.hypot(c.x-sm.x,c.z-sm.z)<7)) continue;
    const dest=speedForClass(e.r.c)*(0.9+rnd()*0.25);
    addFleetCar({type:'ai',x:sm.x,z:sm.z,angle:Math.atan2(-sm.hz,sm.hx),targetAngle:Math.atan2(-sm.hz,sm.hx),speed:dest*0.6,route:{e:ei,dir,s,laneOff,dest},color:CAR_COLORS[Math.floor(rnd()*CAR_COLORS.length)],model:CAR_MODELS[Math.floor(rnd()*CAR_MODELS.length)],name:'Автомобиль',occupied:false,stuck:0});
    made++;
  }
}
function updateAICars(dt){
  if(!trafficGraph || !aiActive) return; const G=trafficGraph;
  for(let i=0;i<fleet.length;i++){
    const c=fleet[i]; if(c.type!=='ai') continue; const rt=c.route; const e=G.edges[rt.e]; if(!e){ c.type='parked'; continue; }
    // adaptive speed: slow if player car or other vehicle is close ahead
    let limit=rt.dest; const fx=Math.cos(c.angle), fz=-Math.sin(c.angle);
    for(let j=0;j<fleet.length;j++){ if(j===i) continue; const o=fleet[j]; if(o.type==='parked') continue; const dx=o.x-c.x, dz=o.z-c.z; const dist=Math.hypot(dx,dz); if(dist<9){ const ahead=(dx*fx+dz*fz); if(ahead>0.5){ const side=Math.abs(dx*(-fz)+dz*fx); if(side<2.1){ limit=Math.min(limit, ahead<5.0?0:Math.max(0,(ahead-4.2)*2.2)); } } } }
    const acc=limit>c.speed?2.6:6.5; c.speed += clamp(limit-c.speed,-acc*dt,acc*dt); if(c.speed<0) c.speed=0;
    rt.s += c.speed*dt;
    let guard=0;
    while(rt.s>=e.len && guard++<3){
      const carry=rt.s-e.len; const curHeading=sampleEdge(e,rt.dir,Math.max(0,e.len-0.1),0); const nxt=pickNextEdge(G,e,rt.dir,curHeading); rt.e=nxt.e; rt.dir=nxt.dir; rt.s=Math.min(carry, G.edges[rt.e].len*0.5); const ne=G.edges[rt.e]; rt.laneOff=ne.r.ow?Math.min(1.9,ne.r.w*0.2):Math.min(2.0,ne.r.w*0.23); rt.dest=speedForClass(ne.r.c)*(0.86+Math.random()*0.28);
      // recompute using new edge
      const sm0=sampleEdge(ne,rt.dir,rt.s,rt.laneOff); c.targetAngle=Math.atan2(-sm0.hz,sm0.hx);
    }
    const ee=G.edges[rt.e]; const sm=sampleEdge(ee,rt.dir,rt.s,rt.laneOff); const k=1-Math.exp(-dt*7.5);
    c.x=lerp(c.x,sm.x,k); c.z=lerp(c.z,sm.z,k); c.targetAngle=Math.atan2(-sm.hz,sm.hx); c.angle=lerpAngle(c.angle,c.targetAngle,1-Math.exp(-dt*4.5));
    updateCarInstance(i);
  }
}

// ---------- player driving ----------
function collideCarAt(rec){
  let hit=false; const fx=Math.cos(rec.angle), fz=-Math.sin(rec.angle);
  for(let iter=0;iter<2;iter++){
    let cx=0,cz=0; let any=false;
    for(const p of [1.25,0,-1.25]){ const tmp={x: rec.x+fx*p, z: rec.z+fz*p}; const h=resolveCircle(tmp,0.92); if(h){ any=true; cx+=(tmp.x-(rec.x+fx*p)); cz+=(tmp.z-(rec.z+fz*p)); } }
    if(any){ rec.x+=cx; rec.z+=cz; hit=true; } else break;
  }
  if(rec.x<PLAY.minX+7){ rec.x=PLAY.minX+7; hit=true; } if(rec.x>PLAY.maxX-7){ rec.x=PLAY.maxX-7; hit=true; }
  if(rec.z<PLAY.minZ+7){ rec.z=PLAY.minZ+7; hit=true; } if(rec.z>PLAY.maxZ-7){ rec.z=PLAY.maxZ-7; hit=true; }
  return hit;
}
function updatePlayerCar(dt){
  if(!player.inCar || player.carIdx<0) return; const c=fleet[player.carIdx]; if(!c) return; const k=input.keys;
  const throttle=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0) + clamp(-input.stickY*1.3,-1,1);
  const steerIn=(k.KeyA||k.ArrowLeft?1:0)-(k.KeyD||k.ArrowRight?1:0) - input.stickX;
  const hand=!!(k.Space || input.brakeTouch);
  c.throttle=throttle;
  const sp=Math.abs(c.speed); const steerMax=lerp(0.62,0.24,clamp(sp/28,0,1)); c.steer=lerp(c.steer, clamp(steerIn,-1,1)*steerMax, 1-Math.exp(-dt*8));
  const MAXF=28.5, MAXR=-9.5;
  if(throttle>0.05){ if(c.speed<-0.4) c.speed=Math.min(0,c.speed+16*dt*throttle); else c.speed+=8.6*dt*throttle; }
  else if(throttle<-0.05){ if(c.speed>0.4) c.speed=Math.max(0,c.speed-16*dt*(-throttle)); else c.speed+=5.8*dt*throttle; }
  else { const dec=2.4*dt; if(Math.abs(c.speed)<=dec) c.speed=0; else c.speed-=Math.sign(c.speed)*dec; }
  c.speed*=Math.exp(-0.11*dt);
  if(hand){ const dec=20*dt; if(Math.abs(c.speed)<=dec) c.speed=0; else c.speed-=Math.sign(c.speed)*dec; }
  c.speed=clamp(c.speed,MAXR,MAXF);
  // steering (bicycle model), less effective at crawl
  c.angle += c.steer * (c.speed/2.7) * dt * (hand?1.25:1.0);
  const dx=Math.cos(c.angle)*c.speed*dt, dz=-Math.sin(c.angle)*c.speed*dt;
  const steps=Math.max(1, Math.ceil(Math.abs(c.speed)*dt/0.24)); let crashed=false;
  const ox=c.x, oz=c.z;
  for(let s=0;s<steps;s++){ c.x+=dx/steps; c.z+=dz/steps; if(collideCarAt(c)){ crashed=true; break; } }
  // cars cannot drive into lakes/ponds (the player on foot can wade in)
  if(waterBodyAt(c.x,c.z) && !waterBodyAt(ox,oz)){ c.x=ox; c.z=oz; c.speed=0; crashed=true; }
  if(crashed){ const impact=Math.abs(c.speed); c.speed=-c.speed*0.22; cam.shake=Math.min(0.5, 0.08+impact*0.012); if(impact>5) sfx('bad'); }
  // collide with other vehicles (circle approx)
  let bumped=false;
  for(let j=0;j<fleet.length;j++){ if(j===player.carIdx) continue; const o=fleet[j]; const ox=c.x-o.x, oz=c.z-o.z; const d=Math.hypot(ox,oz); if(d<2.38 && Math.abs(oz)<2.9){ const nx=d>0.001?ox/d:1, nz=d>0.001?oz/d:0; const push=2.38-d; c.x+=nx*push; c.z+=nz*push; const spd=Math.abs(c.speed); if(spd>1.5){ c.speed*=-0.12; cam.shake=Math.min(0.4,0.06+spd*0.01); } bumped=true; } }
  if(bumped && c.speed<0.2) c.speed=0;
  // exhaust/roll by tiny amount for stability
  updateCarInstance(player.carIdx);
}
function nearestVehicle(x,z,maxD=3.8){
  let best=-1,bd=maxD; for(let i=0;i<fleet.length;i++){ const c=fleet[i]; if(c.type==='player') continue; const d=Math.hypot(c.x-x,c.z-z)-0.9; if(d<bd){bd=d;best=i;} } return best;
}
function enterCar(idx){
  if(player.inCar) return; if(idx<0||!fleet[idx]) return; const c=fleet[idx];
  player.inCar=true; player.carIdx=idx; c.type='player'; c.speed=0; c.steer=0; c.prevSpeed=0; playerRoot.visible=false;
  cam.targetDist=10.6; cam.curDist=Math.max(cam.curDist,8.5); cam.boomDist=null; cam.pitch=0.235; cam.yaw=-c.angle-Math.PI/2; cam.look.set(c.x,terrainElev(c.x,c.z)+1.35,c.z); input.lastMouseMove=nowSec()-3;
  setPromptsDirty(); sfx('click'); showToast('За рулём: <b>'+c.model+'</b> · F — выйти, Space — ручник', 'cyan', 2800);
}
function exitCar(){
  if(!player.inCar) return; const c=fleet[player.carIdx]; if(!c) return;
  if(Math.abs(c.speed)>4.8){ showToast('Притормозите, чтобы выйти из машины','',1800); return; }
  const cands=[[0,-1.75],[0,1.75],[-2.7,0],[2.7,0]]; let spot=null;
  const ca=Math.cos(c.angle), sa=Math.sin(c.angle);
  for(const [lx,lz] of cands){ const x=c.x+lx*ca+lz*sa, z=c.z-lx*sa+lz*ca; if(isFreeSpot(x,z,0.45)){ spot=[x,z]; break; } }
  if(!spot){ const t={x:c.x,z:c.z}; resolveCircle(t,0.6); spot=[t.x,t.z]; }
  c.speed=0; c.type='parked'; c.steer=0; updateCarInstance(player.carIdx);
  player.inCar=false; player.carIdx=-1; player.x=spot[0]; player.z=spot[1]; player.y=0; player.vy=0; player.grounded=true; player.vx=0; player.vz=0; resolveCircle(player,0.36);
  playerRoot.visible=true; cam.targetDist=5.7; cam.boomDist=null; cam.yaw=player.rot+Math.PI; cam.pitch=0.2; cam.look.set(player.x,terrainElev(player.x,player.z)+1.55,player.z); setPromptsDirty(); sfx('click');
}
function updateCarLights(night){
  if(!fleetMeshes) return; MATS.carHead.emissiveIntensity=night*2.8; MATS.carTail.emissiveIntensity=night*1.9;
}

// ---------- NPC pedestrians ----------
const npcs=[]; let npcGraph=null; let npcSeason='summer';
const NPC_OUTFITS=[['#3f6f9b','#2f3945','#6b4e3a','#e7b98f'],['#b55a45','#3b3f48','#2d2a28','#d9a47e'],['#6b8e59','#413c36','#8a6236','#edc09c'],['#d7a544','#34495d','#4a3426','#c68f69'],['#8f5f8f','#3b3a40','#2c2420','#e8b792'],['#4f8f8a','#3c424a','#6b4b2f','#d6a37e'],['#c7c1b5','#39414d','#3e2f25','#eac09b']];
function buildNPCs(){
  npcGraph=buildEdgeGraph(['footway','cycleway','pedestrian','path','residential','living_street','service'],14,1150);
  const G=npcGraph; if(!G.edges.length) return;
  const rnd=mulberry32(5150); const order=G.edges.map((e,i)=>({i,d:Math.hypot(centroid2(e.pts)[0]+150,centroid2(e.pts)[1])})).sort((a,b)=>a.d-b.d);
  let made=0, guard=0;
  while(made<18 && guard<500){
    guard++; const pick=order[Math.floor(Math.pow(rnd(),2.2)*Math.min(order.length, Math.max(12,order.length)))]; const e=G.edges[pick.i]; if(!e||e.len<18) continue; const mid=centroid2(e.pts); if(Math.hypot(mid[0],mid[1])>760) continue;
    const dir=(!e.r.ow && rnd()<.5)?-1:1; const laneOff=(rnd()<.5?1:-1)*(Math.min(0.62,e.r.w*0.24)); const s=4+rnd()*Math.max(1,e.len-8); const sm=sampleEdge(e,dir,s,laneOff);
    if(!isFreeSpot(sm.x,sm.z,0.5)||collidesAt(sm.x,sm.z,0.35)) continue;
    const outfit=NPC_OUTFITS[Math.floor(rnd()*NPC_OUTFITS.length)]; const h=createHumanoid({coat:outfit[0],pants:outfit[1],hair:outfit[2],skin:outfit[3],hatCol:outfit[0],scarfCol:'#f0e4d2'}); const sc=0.93+rnd()*0.14; h.group.scale.setScalar(sc); scene.add(h.group);
    const npc={x:sm.x,z:sm.z,angle:Math.atan2(sm.hx,sm.hz),phase:rnd()*6,speed:1.05+rnd()*0.5,route:{e:pick.i,dir,s,laneOff,base:1.05+rnd()*0.5},group:h.group,parts:h.parts,mats:h.mats,hat:h.parts.hat,scarf:h.parts.scarf,sc,fleeX:0,fleeZ:0,fleeT:0,targetX:sm.x,targetZ:sm.z}; h.parts.hat.visible=npcSeason==='winter'; h.parts.scarf.visible=npcSeason==='winter'||npcSeason==='autumn'; h.group.position.set(sm.x,terrainElev(sm.x,sm.z),sm.z); h.group.rotation.y=npc.angle; npcs.push(npc); made++;
  }
}
function setNPCSeason(season){ npcSeason=season; for(const n of npcs){ n.hat.visible=season==='winter'; n.scarf.visible=season==='winter'||season==='autumn'; } }
function updateNPCs(dt){
  if(!npcGraph) return; const G=npcGraph; const pc=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx]:null;
  for(const n of npcs){
    const rt=n.route; let e=G.edges[rt.e]; if(!e){ continue; }
    // flee from fast player car
    if(pc && n.fleeT<=0){ const dx=n.x-pc.x, dz=n.z-pc.z; const d=Math.hypot(dx,dz); if(d<6.5 && Math.abs(pc.speed)>3){ n.fleeT=0.85; const l=d||1; n.fleeX=dx/l*3.4; n.fleeZ=dz/l*3.4; } }
    if(n.fleeT>0){ n.fleeT-=dt; const nx=n.x+n.fleeX*dt, nz=n.z+n.fleeZ*dt; const t={x:nx,z:nz}; resolveCircle(t,0.34); n.x=t.x; n.z=t.z; n.fleeX*=Math.exp(-dt*3); n.fleeZ*=Math.exp(-dt*3); if(n.fleeT<=0){ n.route.s=0; const sm=sampleEdge(e,rt.dir,0,rt.laneOff); n.x=sm.x; n.z=sm.z; } n.group.position.set(n.x,terrainElev(n.x,n.z),n.z); n.phase+=dt*8; animateNPC(n,dt); continue; }
    rt.s += n.speed*dt; let guard=0;
    while(rt.s>=e.len && guard++<3){
      const curHeading=sampleEdge(e,rt.dir,Math.max(0,e.len-0.1),0); const nxt=pickNextEdge(G,e,rt.dir,curHeading); rt.e=nxt.e; rt.dir=nxt.dir; rt.s=Math.min(rt.s-e.len, G.edges[rt.e].len*0.4); const ne=G.edges[rt.e]; rt.laneOff=(Math.random()<.5?1:-1)*Math.min(0.62,ne.r.w*0.24); rt.base=n.speed;
      const sm0=sampleEdge(ne,rt.dir,rt.s,rt.laneOff); n.targetX=sm0.x; n.targetZ=sm0.z; n._hx=sm0.hx; n._hz=sm0.hz;
    }
    e=G.edges[rt.e]; const sm=sampleEdge(e,rt.dir,rt.s,rt.laneOff);
    const k=1-Math.exp(-dt*4.5); n.x=lerp(n.x,sm.x,k); n.z=lerp(n.z,sm.z,k); n.targetX=sm.x; n.targetZ=sm.z; n._hx=sm.hx; n._hz=sm.hz;
    const wantA=Math.atan2(sm.hx,sm.hz); n.angle=lerpAngle(n.angle,wantA,1-Math.exp(-dt*5));
    n.phase+=n.speed*dt*3.1;
    n.group.position.set(n.x,terrainElev(n.x,n.z),n.z); n.group.rotation.y=n.angle;
    animateNPC(n,dt);
  }
}
function animateNPC(n,dt){
  const P=n.parts, s=Math.sin(n.phase), c=Math.cos(n.phase);
  P.legL.rotation.x=s*0.5; P.legR.rotation.x=-s*0.5; P.armL.rotation.x=-s*0.42; P.armR.rotation.x=s*0.42; P.torso.position.y=1.2+Math.abs(c)*0.02; P.head.rotation.y=Math.sin(n.phase*0.31)*0.15;
}
