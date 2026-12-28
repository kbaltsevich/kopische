// ============================================================================
//  Mission 13: sightseeing flight over Kopishche (former Borovaya airfield)
//  and parachute jump
// ============================================================================
const flight = { active:false, phase:'plane', x:0, y:0, z:0, angle:-0.35, speed:0, bank:0, pitch:0, climb:0, time:0, planeT:0, vx:0, vz:0, vy:0, planeGroup:null, chuteGroup:null, prop:null };

function initFlightActors(){
  flight.planeGroup=makePlaneModel(1.45); flight.planeGroup.visible=false; scene.add(flight.planeGroup); flight.prop=flight.planeGroup.userData.prop;
  // parachute canopy with orange/white stripes + lines
  const chute=new THREE.Group(); chute.visible=false; scene.add(chute);
  const stripeTex=makeTex(256,64,(x,W,H)=>{ for(let i=0;i<16;i++){ x.fillStyle=i%2?'#f4f1ea':'#e3562f'; x.fillRect(i*16,0,17,H); } });
  const canopy=new THREE.Mesh(new THREE.SphereGeometry(4.4,24,10,0,TAU,0,Math.PI*0.5),new THREE.MeshStandardMaterial({map:stripeTex,roughness:.75,side:THREE.DoubleSide})); canopy.scale.set(1,0.62,1); canopy.position.y=4.6; chute.add(canopy);
  const hp=[]; for(let k=0;k<10;k++){ const a=k/10*TAU; const rim=[Math.cos(a)*4.25,4.75-0.3,Math.sin(a)*4.25]; const hand=[Math.cos(a)*0.52,1.5,Math.sin(a)*0.3]; hp.push(new THREE.Vector3(rim[0],rim[1],rim[2]),new THREE.Vector3(hand[0],hand[1],hand[2])); }
  const lines=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(hp),new THREE.LineBasicMaterial({color:'#e9e6de',transparent:true,opacity:.85})); chute.add(lines);
  flight.chuteGroup=chute;
  window.__airfieldInfo=airfieldInfo;
}
function startFlight(){
  if(flight.active) return; const A=airfieldInfo; const dirx=Math.cos(A.angle), dirz=-Math.sin(A.angle);
  flight.active=true; flight.phase='plane'; flight.x=A.x-dirx*70; flight.z=A.z-dirz*70; flight.y=0.6; flight.angle=A.angle; flight.speed=26; flight.bank=0; flight.pitch=0; flight.climb=0; flight.time=0; flight.planeT=0;
  player.inFlight=true; player.inCar=false; player.y=0; player.vx=0; player.vz=0; playerRoot.visible=false; if(flight.chuteGroup) flight.chuteGroup.visible=false;
  flight.planeGroup.visible=true; flight.planeGroup.position.set(flight.x,terrainElev(flight.x,flight.z)+flight.y,flight.z); flight.planeGroup.rotation.set(0,flight.angle,0);
  cam.targetDist=20; cam.curDist=22; cam.pitch=0.15; cam.yaw=-flight.angle-Math.PI/2; input.keys=Object.create(null); input.stickX=0; input.stickY=0;
  const sp=$('speedo'); if(sp) sp.classList.add('hidden'); const fh=$('flight-hud'); if(fh) fh.classList.remove('hidden'); hidePrompts(); lastPromptKey='';
  const mo=$('mission-objective'); if(mo) mo.textContent='Облетите Копище и прыгните с парашютом (Space / E)';
  showToast('Взлёт с бывшего аэродрома Боровая! A/D — поворот, W/S — высота, Space или E — прыжок с парашютом','cyan',4200); sfx('mission');
}
function updateFlightCamera(dt){
  let tx,ty,tz,dist;
  const fgy=terrainElev(flight.x,flight.z);
  if(flight.phase==='plane'){ tx=flight.x; ty=fgy+flight.y+1.5; tz=flight.z; dist=20; const targetYaw=-flight.angle-Math.PI/2; cam.yaw=lerpAngle(cam.yaw,targetYaw,1-Math.exp(-dt*7)); cam.pitch=lerp(cam.pitch,0.16,1-Math.exp(-dt*3)); cam.targetDist=lerp(cam.targetDist,dist,1-Math.exp(-dt*3)); }
  else { tx=flight.x; ty=fgy+flight.y+2.0; tz=flight.z; cam.targetDist=clamp(cam.targetDist,6,16); cam.targetDist=lerp(cam.targetDist,11.2,1-Math.exp(-dt*2.4)); cam.pitch=clamp(cam.pitch,-0.15,0.9); cam.pitch=lerp(cam.pitch,0.16,1-Math.exp(-dt*1.3)); }
  cam.curDist=lerp(cam.curDist,cam.targetDist,1-Math.exp(-dt*5));
  const cp=Math.cos(cam.pitch), sp=Math.sin(cam.pitch); const ox=Math.sin(cam.yaw)*cp, oy=sp, oz=Math.cos(cam.yaw)*cp; const d=cam.curDist;
  const px=tx+ox*d, pz=tz+oz*d, py=Math.max(terrainElev(px,pz)+0.6,ty+oy*d+0.3); const k=1-Math.exp(-dt*10);
  camera.position.x=lerp(camera.position.x,px,k); camera.position.y=lerp(camera.position.y,py,k); camera.position.z=lerp(camera.position.z,pz,k);
  cam.look.x=lerp(cam.look.x,tx,1-Math.exp(-dt*16)); cam.look.y=lerp(cam.look.y,ty,1-Math.exp(-dt*16)); cam.look.z=lerp(cam.look.z,tz,1-Math.exp(-dt*16));
  camera.lookAt(cam.look); skyMesh.position.copy(camera.position);
  cam.fov=lerp(cam.fov, 62, 1-Math.exp(-dt*3)); if(Math.abs(camera.fov-cam.fov)>0.02){ camera.fov=cam.fov; camera.updateProjectionMatrix(); }
}
function jumpFromPlane(){
  if(!flight.active||flight.phase!=='plane') return; flight.phase='chute'; flight.vx=Math.cos(flight.angle)*flight.speed*0.24; flight.vz=-Math.sin(flight.angle)*flight.speed*0.24; flight.vy=-2.0; flight.planeT=0;
  playerRoot.visible=true; playerRoot.rotation.set(0.12,flight.angle,0); if(flight.chuteGroup) flight.chuteGroup.visible=true;
  cam.targetDist=11.2; cam.curDist=13.5; cam.yaw=flight.angle+Math.PI; cam.pitch=0.16;
  const mo=$('mission-objective'); if(mo) mo.textContent='Управляйте парашютом и приземлитесь у Копища';
  sfx('collect'); showToast('Парашют раскрыт! A / D / W / S — управляйте снижением, Shift — быстрее. Приземлитесь, чтобы завершить миссию.','cyan',4200);
}
function landParachute(){
  flight.active=false; player.inFlight=false; const t={x:flight.x,z:flight.z}; resolveCircle(t,0.45);
  if(t.x<PLAY.minX+4)t.x=PLAY.minX+4; if(t.x>PLAY.maxX-4)t.x=PLAY.maxX-4; if(t.z<PLAY.minZ+4)t.z=PLAY.minZ+4; if(t.z>PLAY.maxZ-4)t.z=PLAY.maxZ-4;
  player.x=t.x; player.z=t.z; player.y=0; player.vy=0; player.vx=0; player.vz=0; player.grounded=true; player.rot=flight.angle+Math.PI/2; playerRoot.visible=true; playerRoot.rotation.set(0,player.rot,0);
  if(flight.chuteGroup) flight.chuteGroup.visible=false; if(flight.planeGroup) flight.planeGroup.visible=false;
  cam.targetDist=5.7; cam.curDist=6.4; cam.pitch=0.2; cam.yaw=player.rot+Math.PI; cam.look.set(player.x,1.55,player.z);
  const fh=$('flight-hud'); if(fh) fh.classList.add('hidden'); const jb=$('tb-jump'); if(jb) jb.textContent='↑'; lastPromptKey='';
  completeFlightMission();
}
function updateFlight(dt){
  if(!flight.active) return; const k=input.keys; flight.time+=dt;
  if(flight.phase==='plane'){
    let turn=(k.KeyA||k.ArrowLeft?1:0)-(k.KeyD||k.ArrowRight?1:0)-input.stickX; let climbIn=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0)+(-input.stickY);
    const dc=Math.hypot(flight.x+150,flight.z-50);
    // keep the aircraft circling over Kopishche
    if(dc>1120){ const want=Math.atan2(-(50-flight.z),(-150-flight.x)); let da=((want-flight.angle+Math.PI)%TAU+TAU)%TAU-Math.PI; if(Math.abs(turn)<0.05) turn=da>0?0.8:-0.8; }
    else if(Math.abs(turn)<0.05) turn=0.12;
    turn=clamp(turn,-1,1); flight.angle+=turn*0.52*dt; flight.bank=lerp(flight.bank,-turn*0.5,1-Math.exp(-dt*4));
    const targetSpeed=clamp(39+climbIn*9,28,50); flight.speed=lerp(flight.speed,targetSpeed,1-Math.exp(-dt*0.9));
    const targetAlt=clamp(106+climbIn*44,38,168); if(flight.time<6) flight.climb=clamp((targetAlt-flight.y)*0.45+4,2.5,10.5); else flight.climb=clamp((targetAlt-flight.y)*0.32,-7,7.5); flight.y=Math.max(1.2,flight.y+flight.climb*dt);
    flight.x+=Math.cos(flight.angle)*flight.speed*dt; flight.z-=Math.sin(flight.angle)*flight.speed*dt; if(flight.x<-1720)flight.x=-1720; if(flight.x>1740)flight.x=1740; if(flight.z<-1310)flight.z=-1310; if(flight.z>1310)flight.z=1310;
    flight.planeGroup.position.set(flight.x,terrainElev(flight.x,flight.z)+flight.y,flight.z); flight.planeGroup.rotation.set(0.04*flight.climb*0.1,flight.angle,flight.bank); if(flight.prop) flight.prop.rotation.x+=dt*42;
    if(input.pressed.Space||input.pressed.KeyE) jumpFromPlane();
  } else {
    // parachute descent
    flight.planeT+=dt; if(flight.planeGroup.visible){ flight.planeGroup.position.x+=Math.cos(flight.angle)*flight.speed*dt; flight.planeGroup.position.z-=Math.sin(flight.angle)*flight.speed*dt; flight.planeGroup.position.y+=4.2*dt; if(flight.prop) flight.prop.rotation.x+=dt*38; if(flight.planeT>7) flight.planeGroup.visible=false; }
    const fwd=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0)+(-input.stickY); const str=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0)+input.stickX;
    const fx=-Math.sin(cam.yaw), fz=-Math.cos(cam.yaw), rx=Math.cos(cam.yaw), rz=-Math.sin(cam.yaw); let dx=fx*fwd+rx*str, dz=fz*fwd+rz*str; const dl=Math.hypot(dx,dz); if(dl>0.1){ dx/=dl; dz/=dl; } else { dx=0; dz=0; }
    const tvx=dx*6.2+flight.vx*0.25, tvz=dz*6.2+flight.vz*0.25; flight.vx=lerp(flight.vx,tvx,1-Math.exp(-dt*1.8)); flight.vz=lerp(flight.vz,tvz,1-Math.exp(-dt*1.8));
    const fast=(k.ShiftLeft||k.ShiftRight); const targetVy=fast?-11.2:-6.8; flight.vy=lerp(flight.vy,targetVy,1-Math.exp(-dt*2.5));
    flight.x+=flight.vx*dt; flight.z+=flight.vz*dt; flight.y+=flight.vy*dt; flight.x=clamp(flight.x,PLAY.minX+6,PLAY.maxX-6); flight.z=clamp(flight.z,PLAY.minZ+6,PLAY.maxZ-6);
    if(flight.y<5){ const t={x:flight.x,z:flight.z}; if(resolveCircle(t,0.5)){ flight.x=t.x; flight.z=t.z; } }
    const vh=Math.hypot(flight.vx,flight.vz); const face=vh>0.4?Math.atan2(flight.vx,flight.vz):cam.yaw+Math.PI;
    const chuteGy=terrainElev(flight.x,flight.z); playerRoot.position.set(flight.x,chuteGy+flight.y,flight.z); playerRoot.rotation.set(0.1,face,0); playerRoot.visible=true;
    const P=playerParts; P.armL.rotation.x=-2.55+0.08*Math.sin(flight.time*2); P.armR.rotation.x=-2.55-0.08*Math.sin(flight.time*2); P.armL.rotation.z=0.35; P.armR.rotation.z=-0.35; P.legL.rotation.x=0.18; P.legR.rotation.x=-0.12;
    if(flight.chuteGroup){ flight.chuteGroup.visible=true; flight.chuteGroup.position.set(flight.x,chuteGy+flight.y,flight.z); flight.chuteGroup.rotation.y=face; flight.chuteGroup.rotation.z=clamp(-flight.vx*0.035,-0.25,0.25); flight.chuteGroup.rotation.x=clamp(flight.vz*0.03,-0.22,0.22); }
    if(flight.y<=0.08) landParachute();
  }
  updateFlightHUD();
}
function updateFlightHUD(){
  const alt=$('flight-alt'), spd=$('flight-speed'), mode=$('flight-mode'), course=$('flight-course'), hint=$('flight-hint'); if(!alt) return;
  alt.textContent=Math.max(0,Math.round(flight.y))+' м'; mode.textContent=flight.phase==='plane'?'Самолёт · облёт Копища':'Парашют';
  if(flight.phase==='plane'){ spd.textContent=Math.round(flight.speed*3.6)+' км/ч'; hint.textContent='A / D — поворот · W / S — высота · Space или E — прыжок с парашютом'; const deg=((-flight.angle*180/Math.PI)%360+360)%360; const dirs=['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ']; course.textContent=dirs[Math.round(deg/45)%8]; }
  else { spd.textContent=Math.abs(flight.vy).toFixed(1)+' м/с'; hint.textContent='A / D / W / S — управлять снижением · Shift — быстрее · приземлитесь у Копища'; course.textContent='🪂'; }
}
