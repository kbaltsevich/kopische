// ============================================================================
//  Street art & sculptures, former Borovaya airfield, Christmas / New Year magic
// ============================================================================
let lampPositions = [];
let HOLIDAY_DECOR = null;
const airfieldInfo = { x:-1080, z:420, angle:-0.35, len:172, w:26 };
function computeHoliday(p){
  const christmas=(p.mo===12&&p.da>=25)||(p.mo===1&&p.da<=7); const newYear=(p.mo===12&&p.da===31)||(p.mo===1&&p.da===1);
  return { active:christmas, christmas, newYear, key:newYear?'new_year':(christmas?'christmas':'') };
}
const HOLIDAY = computeHoliday(getMinskNow());
const HOLIDAY_PALETTE=['#ffd15c','#ff5d4a','#5fe1d6','#7ddc6a','#ff8fc7','#ffffff'];

// ---------- shared plane model (airfield exhibit + flight mission) ----------
function makePlaneModel(scale=1){
  const G=new THREE.Group();
  const white=matColor('#f3f4ef',.42,.25), accent=matColor('#e3562f',.45,.2), blue=matColor('#2c5f92',.45,.25), dark=matColor('#252b31',.55,.35), glass=matColor('#152532',.12,.7), tyre=matColor('#15181b',.85,0), gold=matColor('#f4c14d',.35,.5);
  const add=(geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); m.castShadow=true; G.add(m); return m; };
  // fuselage (axis along +x)
  add(new THREE.CylinderGeometry(0.62,0.42,6.9,12),white,0,1.35,0,0,0,Math.PI/2);
  add(new THREE.SphereGeometry(0.62,12,8),accent,3.45,1.35,0); // cowling
  const nose=add(new THREE.ConeGeometry(0.56,0.85,12),white,4.05,1.35,0,0,0,-Math.PI/2);
  // cabin / windshield
  add(new THREE.BoxGeometry(1.9,0.72,1.02),glass,0.25,1.9,0);
  add(new THREE.BoxGeometry(2.15,0.14,1.12),white,0.25,2.28,0);
  add(new THREE.BoxGeometry(2.6,0.08,0.9),accent,0.2,1.88,0);
  // high wing
  add(new THREE.BoxGeometry(2.25,0.16,11.2),white,0.55,2.62,0);
  add(new THREE.BoxGeometry(1.1,0.17,1.2),accent,0.55,2.64,5.3); add(new THREE.BoxGeometry(1.1,0.17,1.2),accent,0.55,2.64,-5.3);
  add(new THREE.BoxGeometry(1.2,0.18,0.85),blue,0.55,2.65,0);
  for(const sz of [-1,1]){ add(new THREE.BoxGeometry(0.1,1.25,0.1),dark,1.25,1.95,sz*2.3,0,0,0.45); add(new THREE.BoxGeometry(0.1,1.25,0.1),dark,-0.15,1.95,sz*2.3,0,0,-0.45); }
  // tail
  add(new THREE.BoxGeometry(1.25,0.12,4.2),white,-3.35,1.72,0);
  add(new THREE.BoxGeometry(1.55,1.9,0.13),accent,-3.5,2.65,0); add(new THREE.BoxGeometry(0.8,0.7,0.14),white,-3.75,2.95,0);
  add(new THREE.BoxGeometry(0.9,0.07,4.0),blue,-3.35,1.79,0);
  // landing gear
  for(const sz of [-1,1]){ add(new THREE.CylinderGeometry(0.05,0.05,0.95,6),dark,1.15,0.78,sz*1.1,sz*0.42,0,0); add(new THREE.CylinderGeometry(0.37,0.37,0.2,12),tyre,1.15,0.37,sz*1.42,Math.PI/2,0,0); add(new THREE.CylinderGeometry(0.15,0.15,0.22,10),gold,1.15,0.37,sz*1.42,Math.PI/2,0,0); }
  add(new THREE.CylinderGeometry(0.04,0.04,0.55,6),dark,-2.65,0.65,0); add(new THREE.CylinderGeometry(0.17,0.17,0.12,10),tyre,-2.65,0.4,0,Math.PI/2,0,0);
  // propeller
  const prop=new THREE.Group(); prop.position.set(4.52,1.35,0); G.add(prop);
  for(let k=0;k<3;k++){ const b=new THREE.Mesh(new THREE.BoxGeometry(0.09,2.85,0.2),dark); b.geometry.translate(0,1.3,0); b.rotation.x=k*TAU/3; b.castShadow=true; prop.add(b); b.material=dark; }
  const spin=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.55,10),accent); spin.rotation.z=-Math.PI/2; spin.position.x=0.16; prop.add(spin);
  G.userData.prop=prop; G.scale.setScalar(scale);
  return G;
}

// ---------- airfield ----------
function buildAirfield(l){
  airfieldInfo.x=l.x; airfieldInfo.z=l.z;
  const G=new THREE.Group(); G.position.set(l.x,terrainElev(l.x,l.z),l.z); G.rotation.y=airfieldInfo.angle; scene.add(G);
  const strip=new THREE.Mesh(new THREE.BoxGeometry(airfieldInfo.len,0.08,airfieldInfo.w),MATS.lawnMat); strip.position.y=0.06; strip.receiveShadow=true; G.add(strip);
  // threshold & centre markings
  const mark=new THREE.MeshStandardMaterial({color:'#efeee6',roughness:.9,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  for(const sx of [-1,1]) for(let k=-2;k<=2;k++){ const b=new THREE.Mesh(new THREE.BoxGeometry(4.5,0.03,1.0),mark); b.position.set(sx*(airfieldInfo.len/2-6),0.108,k*3.6); G.add(b); }
  for(let x=-airfieldInfo.len/2+18;x<airfieldInfo.len/2-16;x+=13){ const b=new THREE.Mesh(new THREE.BoxGeometry(6.5,0.03,0.45),mark); b.position.set(x,0.108,0); G.add(b); }
  // hangar
  const hangar=new THREE.Group(); hangar.position.set(-30,0,23); G.add(hangar);
  const hm=matColor('#5f7686',.55,.35), roofM=matColor('#d7dde0',.55,.3);
  const body=new THREE.Mesh(new THREE.BoxGeometry(17,5.8,10),hm); body.position.y=2.9; body.castShadow=true; body.receiveShadow=true; hangar.add(body);
  const roof=new THREE.Mesh(new THREE.CylinderGeometry(5.4,5.4,17.4,16,1,false,0,Math.PI),roofM); roof.rotation.z=Math.PI/2; roof.rotation.y=Math.PI/2; roof.position.y=5.8; // half cylinder roof oriented along x
  roof.rotation.set(0,0,Math.PI/2); roof.position.y=5.8; roof.castShadow=true; hangar.add(roof);
  const door=new THREE.Mesh(new THREE.BoxGeometry(6.6,4.3,0.16),matColor('#26313a',.7,.2)); door.position.set(0,2.15,5.06); hangar.add(door); const stripe=new THREE.Mesh(new THREE.BoxGeometry(17.2,0.45,10.2),matColor('#e3562f',.6,.1)); stripe.position.y=5.35; hangar.add(stripe);
  addColliderRectLocal(l.x,l.z,airfieldInfo.angle,-30,23,17.4,10.4,8);
  // windsock
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.11,7.4,8),MATS.metalGrey); pole.position.set(6,3.7,17); pole.castShadow=true; G.add(pole);
  const sock=new THREE.Mesh(new THREE.ConeGeometry(0.55,2.3,10,1,true),new THREE.MeshStandardMaterial({color:'#f06a2d',roughness:.8,side:THREE.DoubleSide})); sock.position.set(7.2,6.8,17); sock.rotation.z=-Math.PI/2+0.25; sock.rotation.y=0.25; G.add(sock);
  // static display plane at the apron
  const plane=makePlaneModel(1.0); plane.position.set(-10,0.1,-15.5); plane.rotation.y=-0.25; G.add(plane);
  // barrels
  for(let k=0;k<3;k++){ const br=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.95,10),k===1?MATS.churchRoof:MATS.metalGrey); br.position.set(-20+k*0.8,0.58,17); br.castShadow=true; G.add(br); }
  // flags
  for(const sx of [-1,1]){ const fp=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.06,5.2,6),MATS.metalGrey); fp.position.set(sx*10,2.6,15.6); G.add(fp); const flag=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.85,0.04),new THREE.MeshStandardMaterial({color:sx<0?'#e3562f':'#2c5f92',roughness:.75,side:THREE.DoubleSide})); flag.position.set(sx*10+0.78,4.65,15.6); G.add(flag); }
}

// ---------- artwork facade panels ----------
function makeArtPanelTex(sub){
  const S=512;
  if(sub==='mural_residents'){
    return makeTex(S,S,(x,W,H)=>{ x.fillStyle='#e8dcc8'; x.fillRect(0,0,W,H); const r=mulberry32(31); for(let row=0;row<3;row++) for(let col=0;col<4;col++){ const px=24+col*122, py=40+row*132; x.fillStyle=['#2c4a63','#7d3e3a','#3e6b58','#8a6a3a','#5d426f','#3d5d6e'][(row*4+col)%6]; x.fillRect(px,py,104,112); x.fillStyle='rgba(255,225,170,.6)'; x.fillRect(px+6,py+6,92,100); const c=['#3f2c22','#543c2d','#2f2622','#6b4a34'][Math.floor(r()*4)]; x.fillStyle=c; x.beginPath(); x.arc(px+52,py+44,18,0,TAU); x.fill(); x.beginPath(); x.ellipse(px+52,py+98,36,34,0,Math.PI,0); x.fill(); } x.strokeStyle='#4b3a2c'; x.lineWidth=8; x.strokeRect(8,8,W-16,H-16); x.fillStyle='#3a2c20'; x.font='900 46px Unbounded, Arial'; x.textAlign='center'; x.fillText('ЖЫХАРЫ',256,494); });
  }
  if(sub==='mural112'){
    return makeTex(S,S,(x,W,H)=>{ const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,'#15355b'); g.addColorStop(.55,'#2a6e9c'); g.addColorStop(1,'#e2573a'); x.fillStyle=g; x.fillRect(0,0,W,H); x.strokeStyle='rgba(255,255,255,.25)'; x.lineWidth=14; for(let k=0;k<5;k++){ x.beginPath(); x.moveTo(-20,90+k*86); x.bezierCurveTo(130,40+k*86,370,150+k*86,540,70+k*86); x.stroke(); } x.fillStyle='#ffffff'; x.font='900 190px Unbounded, Arial'; x.textAlign='center'; x.textBaseline='middle'; x.fillText('112',256,220); x.font='800 38px Unbounded, Arial'; x.fillText('ПОМОЩЬ РЯДОМ',256,406); x.fillStyle='#f6b642'; x.beginPath(); x.arc(256,356,28,0,TAU); x.fill(); x.fillStyle='#15355b'; x.beginPath(); x.arc(256,356,14,0,TAU); x.fill(); });
  }
  if(sub==='mural_landscape'){
    return makeTex(S,340,(x,W,H)=>{ const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,'#8ec5ef'); g.addColorStop(.55,'#d9e9f0'); g.addColorStop(1,'#6ba357'); x.fillStyle=g; x.fillRect(0,0,W,H); x.fillStyle='#f6d06a'; x.beginPath(); x.arc(400,70,38,0,TAU); x.fill(); for(let k=0;k<4;k++){ x.fillStyle=['#7fb0c9','#6b9e77','#4f875c','#3d704b'][k]; x.beginPath(); x.moveTo(0,H); for(let px=0;px<=W;px+=16){ x.lineTo(px,H-60-k*34-50*Math.sin(px/130+k*1.3)-20*Math.sin(px/47+k)); } x.lineTo(W,H); x.closePath(); x.fill(); } x.fillStyle='#4b86b8'; x.beginPath(); x.moveTo(0,H); x.bezierCurveTo(150,H-60,240,H-20,512,H-90); x.lineTo(W,H); x.closePath(); x.fill(); for(let k=0;k<12;k++){ x.fillStyle=k%2?'#2f5d3b':'#3e724a'; const px=20+k*42, py=H-110-30*Math.sin(k); x.beginPath(); x.moveTo(px,py+26); x.lineTo(px+14,py); x.lineTo(px+30,py+26); x.closePath(); x.fill(); } });
  }
  if(sub==='mural_field'||sub==='mural_river'){
    return makeTex(S,340,(x,W,H)=>{ const river=sub==='mural_river'; const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,river?'#6ea9cf':'#9cc9ee'); g.addColorStop(.45,river?'#c9dce6':'#f1d79d'); g.addColorStop(1,river?'#2d6f88':'#c99a3d'); x.fillStyle=g; x.fillRect(0,0,W,H); if(river){ x.strokeStyle='#d5ecf4'; x.lineWidth=64; x.lineCap='round'; x.beginPath(); x.moveTo(-30,310); x.bezierCurveTo(120,160,250,300,330,150); x.bezierCurveTo(390,50,460,70,540,30); x.stroke(); x.strokeStyle='#7cc0dc'; x.lineWidth=42; x.beginPath(); x.moveTo(-30,310); x.bezierCurveTo(120,160,250,300,330,150); x.bezierCurveTo(390,50,460,70,540,30); x.stroke(); for(let k=0;k<16;k++){ x.fillStyle=k%2?'#4b8f6a':'#74b37e'; const px=(k*73)%512, py=240+(k*41)%90; x.beginPath(); x.ellipse(px,py,30,12,0.4,0,TAU); x.fill(); } } else { for(let k=0;k<8;k++){ x.fillStyle=k%2?'#d8ab45':'#c49233'; x.beginPath(); x.moveTo(0,H); x.lineTo(0,H-40-k*22-40*Math.sin(k)); for(let px=0;px<=W;px+=24){ x.lineTo(px,H-30-k*20-45*Math.sin(px/140+k)); } x.lineTo(W,H); x.closePath(); x.fill(); } x.fillStyle='#f6d36b'; x.beginPath(); x.arc(110,80,34,0,TAU); x.fill(); x.fillStyle='rgba(255,255,255,.55)'; for(let k=0;k<4;k++){ x.beginPath(); x.ellipse(200+k*80,70+k*8,44,14,0,0,TAU); x.fill(); } } });
  }
  if(sub==='mural_yellow'){
    return makeTex(512,420,(x,W,H)=>{ x.fillStyle='#3a4047'; x.fillRect(0,0,W,H); const r=mulberry32(17); for(let i=0;i<900;i++){ x.fillStyle=`rgba(255,255,255,${0.02+r()*0.04})`; x.fillRect(r()*W,r()*H,3,2); } x.strokeStyle='#f6c62c'; x.lineWidth=42; x.lineJoin='round'; x.beginPath(); x.moveTo(20,90); x.bezierCurveTo(130,20,190,230,290,170); x.bezierCurveTo(380,120,390,330,492,290); x.stroke(); x.lineWidth=22; x.beginPath(); x.moveTo(40,360); x.bezierCurveTo(150,300,210,400,330,350); x.stroke(); x.fillStyle='#f6c62c'; x.font='900 54px Unbounded, Arial'; x.textAlign='left'; x.fillText('ЖЁЛТАЯ',36,62); x.fillText('ЛИНИЯ',300,408); x.fillStyle='#f2efe6'; x.font='700 20px Manrope, Arial'; x.fillText('НОВАЯ БОРОВАЯ',38,405); });
  }
  if(sub==='mural_thermo'){
    // «Дом с градусником» (Небесная, 1/2) on Commons photos 16-17: a huge lime-green diagonal-striped panel
    // with a vertical temperature scale (+40 … −35) and a red thermometer line on the end wall of the tower.
    return makeTex(420,1040,(x,W,H)=>{
      x.fillStyle='#9fc94a'; x.fillRect(0,0,W,H);
      x.save(); x.beginPath(); x.rect(128,0,292,H); x.clip();
      for(let k=-40;k<70;k++){ x.strokeStyle=k%2?'rgba(104,156,46,.85)':'rgba(181,214,98,.75)'; x.lineWidth=13; x.beginPath(); x.moveTo(110+k*27,-20); x.lineTo(110+k*27+520,1060); x.stroke(); }
      x.restore();
      // left charcoal strip with scale numbers
      x.fillStyle='#565d63'; x.fillRect(0,0,128,H);
      x.fillStyle='#6b747a'; x.fillRect(112,0,16,H);
      x.fillStyle='#d8e8b5'; x.font='800 36px Manrope, Arial'; x.textAlign='left'; x.textBaseline='middle';
      for(let i=0;i<=15;i++){ const val=40-i*5; const yy=64+i*61; x.fillText((val>0?'+':'')+val,15,yy); x.fillStyle='#c6dc90'; x.fillRect(100,yy-2,val>0?24:14,4); x.fillStyle='#d8e8b5'; }
      // red thermometer line and bulb
      x.strokeStyle='#e8473a'; x.lineCap='round'; x.lineWidth=20; x.beginPath(); x.moveTo(236,82); x.lineTo(236,956); x.stroke();
      x.fillStyle='#e8473a'; x.beginPath(); x.arc(236,986,44,0,TAU); x.fill();
      x.fillStyle='#9fc94a'; x.beginPath(); x.arc(236,986,18,0,TAU); x.fill();
      // ticks
      x.strokeStyle='#f3f7e4'; x.lineWidth=7; for(let i=0;i<=15;i++){ const yy=64+i*61; x.beginPath(); x.moveTo(270,yy); x.lineTo(i%2?304:326,yy); x.stroke(); }
      // panel frame + caption
      x.strokeStyle='#2f383f'; x.lineWidth=14; x.strokeRect(7,7,W-14,H-14);
      x.fillStyle='#f4f8e8'; x.fillRect(132,972,280,54); x.fillStyle='#2f383f'; x.font='800 24px Unbounded, Arial'; x.textAlign='center'; x.fillText('ДОМ С ГРАДУСНИКОМ · 1/2',272,1000);
    });
  }
  if(sub==='mosaic'){
    return makeTex(420,420,(x,W,H)=>{ const r=mulberry32(88); const tile=14; for(let py=0;py<H;py+=tile) for(let px=0;px<W;px+=tile){ const hue=['#3f6fa3','#4e87b8','#2f5d8c','#6aa0c9'][Math.floor(r()*4)]; x.fillStyle=hue; x.fillRect(px+1,py+1,tile-2,tile-2); } const draw=(fn)=>{ for(let py=-1;py<=1;py++) for(let px=-1;px<=1;px++){ x.save(); x.translate(210+px*tile*2,210+py*tile*2); fn(); x.restore(); } }; // Cheburashka face with big ears
    const tilec=(gx,gy,col)=>{ x.fillStyle=col; x.fillRect(210+(gx-15)*tile,210+(gy-15)*tile,tile-1.5,tile-1.5); }; for(let gy=0;gy<30;gy++) for(let gx=0;gx<30;gx++){ const dx=gx-14.5, dy=gy-15.5; const earL=Math.hypot(dx+7.8,dy+6.2)<5.2, earR=Math.hypot(dx-7.8,dy+6.2)<5.2; const head=Math.hypot(dx,dy*1.08)<9.4; const muzzle=Math.hypot(dx,dy-2.5)<5.4; let col=null; if(earL||earR) col='#8a5a36'; if(head) col= muzzle?'#e8c79d':'#a06b3e'; if(earL&&Math.hypot(dx+7.8,dy+6.2)<2.2) col='#6d4528'; if(earR&&Math.hypot(dx-7.8,dy+6.2)<2.2) col='#6d4528'; if(head&&Math.hypot(Math.abs(dx)-3.2,dy+1.0)<1.7) col='#f6f3ea'; if(head&&Math.hypot(Math.abs(dx)-3.2,dy+0.9)<0.8) col='#1f1a18'; if(muzzle&&Math.hypot(dx,dy-2.2)<1.05) col='#3a2923'; if(Math.abs(dx)>10.5&&Math.abs(dx)<11.5&&dy>2&&dy<4.4) col='#f2e7d0'; if(col) tilec(gx,gy,col); } });
  }
  if(sub==='plaque'){
    return makeTex(512,300,(x,W,H)=>{ x.fillStyle='#272c31'; x.fillRect(0,0,W,H); x.strokeStyle='#c9a14d'; x.lineWidth=6; x.strokeRect(12,12,W-24,H-24); x.fillStyle='#e0b85c'; x.beginPath(); for(let k=0;k<10;k++){ const rr=k%2?12:28, a=-Math.PI/2+k*Math.PI/5; const px=70+Math.cos(a)*rr, py=84+Math.sin(a)*rr; if(k===0)x.moveTo(px,py); else x.lineTo(px,py); } x.closePath(); x.fill(); x.fillStyle='#f1e4c2'; x.font='800 34px Unbounded, Arial'; x.fillText('ГИНТОВТ',128,76); x.font='700 25px Manrope, Arial'; x.fillText('Викентий Михайлович',128,112); x.fillStyle='#c9d3dd'; x.font='600 20px Manrope, Arial'; x.fillText('Герой Советского Союза · лётчик',48,164); x.fillText('Памятная доска в деревне Копище',48,198); });
  }
  return null;
}
function addFacadeArt(p, tex, w, h, opts={}){
  const bid=nearestBuildingFastForMural(p.x,p.z); if(bid<0) return; const b=W.buildings[bid]; const pts=b.p; const sgn=signedArea2(pts)>0?-1:1;
  let best=1e9,bi=0,bt=0; for(let i=0;i<pts.length;i++){ const a=pts[i], c=pts[(i+1)%pts.length]; const dx=c[0]-a[0],dz=c[1]-a[1],l2=dx*dx+dz*dz; let t=l2?((p.x-a[0])*dx+(p.z-a[1])*dz)/l2:0; t=clamp(t,0.22,0.78); const qx=a[0]+dx*t, qz=a[1]+dz*t; const d=Math.hypot(qx-p.x,qz-p.z); if(d<best){best=d;bi=i;bt=t;} }
  const A=pts[bi], C=pts[(bi+1)%pts.length]; const dx=C[0]-A[0],dz=C[1]-A[1],L=Math.hypot(dx,dz); if(L<4) return;
  let nx=-dz/L*sgn,nz=dx/L*sgn; if((A[0]+dx*bt-b.c[0])*nx+(A[1]+dz*bt-b.c[1])*nz<0){nx=-nx;nz=-nz;}
  const ww=Math.min(w,L*0.72), hh=Math.min(h,Math.max(2.2,b.h-2.2)); if(ww<2||hh<1.5) return;
  let baseY=opts.y!=null?opts.y:clamp(b.h*0.58-hh/2, 2.2, Math.max(2.2,b.h-hh-0.4)); if(ww===L*0.72) baseY=clamp(baseY,2.0,Math.max(2.0,b.h-hh-0.35));
  const mat=new THREE.MeshStandardMaterial({map:tex,roughness:.86,metalness:0}); if(opts.glow){ mat.emissive=new THREE.Color('#ffffff'); mat.emissiveMap=tex; mat.emissiveIntensity=.35; }
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(ww,hh),mat); const qx=A[0]+dx*bt+nx*0.13, qz=A[1]+dz*bt+nz*0.13; mesh.position.set(qx,terrainElev(qx,qz)+baseY+hh/2,qz); mesh.rotation.y=Math.atan2(nx,nz); mesh.matrixAutoUpdate=false; mesh.updateMatrix(); scene.add(mesh);
}

// ---------- 3D artworks ----------
function buildAllArtworks(){
  ensurePlayMats();
  const gold=matColor('#f4c14d',.3,.65), bronze=MATS.bronze, stone=MATS.fountainStone, dark=MATS.stoneDark;
  const star=(x,z)=>addColliderCircleLocal(x,z,0,0,0.85,8,3.4);
  for(const p of W.pois){
    if(!p.art) continue; const sub=p.sub;
    if(['mural112','mural_landscape','mural_field','mural_river','mural_yellow','mural_thermo','mosaic','plaque'].includes(sub)){
      const tex=makeArtPanelTex(sub); if(!tex) continue;
      if(sub==='mosaic') addFacadeArt(p,tex,5.5,5.5,{y:clamp(5.5,2.2,10)});
      else if(sub==='mural_thermo') addFacadeArt(p,tex,9.5,26,{y:2.6});
      else if(sub==='mural_yellow') addFacadeArt(p,tex,11,8.5,{y:3.2});
      else if(sub==='plaque') addFacadeArt(p,tex,3.2,1.85,{y:3.4});
      else addFacadeArt(p,tex,sub==='mural_field'||sub==='mural_river'?7.5:5.5,sub==='mural_field'||sub==='mural_river'?5:5,{});
      continue;
    }
    const G=new THREE.Group(); G.position.set(p.x,terrainElev(p.x,p.z),p.z); scene.add(G); const rnd=mulberry32(hashStr(p.id));
    const colStart=EXTRA_COLLIDERS.length;
    const add=(geo,mat,x,y,z,rx=0,ry=0,rz=0,cast=true)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); m.castShadow=cast; m.receiveShadow=true; G.add(m); return m; };
    switch(sub){
      case 'giraffe': {
        const yel=matColor('#f4c22e',.6,.08), spot=matColor('#8a5a24',.75,.05); add(new THREE.CylinderGeometry(1.0,1.15,0.32,14),stone,0,0.16,0); add(new THREE.SphereGeometry(0.9,12,8),yel,0,1.15,0).scale.set(1.05,0.9,0.75); for(const [lx,lz] of [[-0.5,-0.32],[-0.42,0.36],[0.48,-0.34],[0.55,0.34]]) add(new THREE.CylinderGeometry(0.11,0.14,1.25,7),yel,lx,0.6,lz); add(new THREE.CylinderGeometry(0.22,0.34,2.7,9),yel,0.45,2.85,0,0,0,-0.18); add(new THREE.SphereGeometry(0.38,10,8),yel,1.02,4.28,0).scale.set(1.35,0.85,0.85); add(new THREE.BoxGeometry(0.42,0.3,0.34),yel,1.42,4.12,0); for(const sz of [-0.16,0.16]) add(new THREE.CylinderGeometry(0.045,0.06,0.42,6),spot,0.95,4.72,sz,0,0,0.1); for(let k=0;k<8;k++) add(new THREE.SphereGeometry(0.13,6,5),spot,-0.6+rnd()*1.5,1.0+rnd()*2.9,(rnd()-.5)*0.5,0,0,0,false); add(new THREE.ConeGeometry(0.09,0.9,6),yel,-0.92,1.35,0,0,0,0.9); star(p.x,p.z); break; }
      case 'forrest': {
        for(const sx of [-1.7,1.7]) add(new THREE.BoxGeometry(0.22,3.3,0.22),MATS.metalDark,sx,1.65,0);
        const tex=makeTex(512,150,(x,W,H)=>{ x.fillStyle='#15241d'; x.fillRect(0,0,W,H); x.strokeStyle='#d8b168'; x.lineWidth=6; x.strokeRect(8,8,W-16,H-16); x.fillStyle='#f1e5cb'; x.font='900 74px Unbounded, Arial'; x.textAlign='center'; x.textBaseline='middle'; x.fillText('ForRest',256,80); x.fillStyle='#7fbf8c'; x.font='700 20px Manrope, Arial'; x.fillText('КВАРТАЛ ФОРРЕСТ · НОВАЯ БОРОВАЯ',256,128); });
        add(new THREE.BoxGeometry(3.9,1.2,0.18),MATS.woodDark,0,3.1,0); const pl=add(new THREE.PlaneGeometry(3.7,1.05),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}),0,3.1,0.1,0,0,0,false); addColliderRectLocal(p.x,p.z,0,0,0,3.9,0.5,3.8); break; }
      case 'book': {
        add(new THREE.BoxGeometry(2.2,0.8,1.4),dark,0,0.4,0); add(new THREE.BoxGeometry(2.5,0.14,1.7),stone,0,0.87,0);
        const pg=matColor('#f3eddc',.85,.02); for(const s of [-1,1]){ add(new THREE.BoxGeometry(1.15,0.14,1.45),pg,s*0.55,1.32,0,0,0,s*0.22); add(new THREE.BoxGeometry(1.2,0.05,1.5),MATS.churchRoof,s*0.58,1.18,0,0,0,s*0.22); } add(new THREE.BoxGeometry(0.1,0.16,1.5),gold,0,1.2,0); addColliderRectLocal(p.x,p.z,0,0,0,2.6,1.8,2.4); break; }
      case 'light': {
        add(new THREE.CylinderGeometry(0.95,1.1,0.42,12),dark,0,0.21,0); const lm=new THREE.MeshBasicMaterial({color:'#ffd88a',toneMapped:false}); add(new THREE.BoxGeometry(0.85,0.85,0.85),lm,0,1.15,0,0,0.5,0,false); for(const s of [-1,1]){ add(new THREE.BoxGeometry(0.08,1.25,0.08),MATS.metalDark,s*0.65,0.9,0.65); add(new THREE.BoxGeometry(0.08,1.25,0.08),MATS.metalDark,s*0.65,0.9,-0.65); add(new THREE.BoxGeometry(0.08,1.25,0.08),MATS.metalDark,0.65,0.9,s*0.65); add(new THREE.BoxGeometry(0.08,1.25,0.08),MATS.metalDark,-0.65,0.9,s*0.65); } add(new THREE.BoxGeometry(1.5,0.1,1.5),MATS.metalDark,0,1.55,0); landmarkState.lightArt=lm; star(p.x,p.z); break; }
      case 'plane': {
        add(new THREE.BoxGeometry(2.6,0.6,1.7),dark,0,0.3,0); add(new THREE.BoxGeometry(2.9,0.12,2.0),stone,0,0.66,0);
        const m=makePlaneModel(0.42); m.position.y=1.2; m.rotation.y=-0.5; G.add(m); addColliderRectLocal(p.x,p.z,0,0,0,3.0,2.2,3.0); break; }
      case 'lamp': {
        add(new THREE.CylinderGeometry(1.0,1.2,0.5,14),bronze,0,0.25,0); add(new THREE.CylinderGeometry(0.22,0.34,2.3,10),bronze,0,1.65,0); const shade=matColor('#f0c96a',.8,.05); add(new THREE.ConeGeometry(1.25,1.45,16,1,true),shade,0,3.55,0).material.side=THREE.DoubleSide; add(new THREE.SphereGeometry(0.32,10,8),new THREE.MeshBasicMaterial({color:'#fff0b8',toneMapped:false}),0,3.05,0,0,0,0,false); add(new THREE.CylinderGeometry(0.08,0.08,0.55,8),bronze,0,4.45,0); addColliderRectLocal(p.x,p.z,0,0,0,2.1,2.1,4.5); break; }
      case 'up': {
        add(new THREE.CylinderGeometry(0.6,0.75,0.5,10),dark,0,0.25,0); add(new THREE.BoxGeometry(0.32,5.2,0.32),matColor('#d9dde0',.4,.55),0,3.1,0,0,0,-0.25); const arrow=matColor('#e3562f',.5,.3); add(new THREE.BoxGeometry(1.9,0.36,0.34),arrow,0.5,5.55,0,0,0,0.65); add(new THREE.BoxGeometry(1.3,0.32,0.34),arrow,0.78,5.98,0,0,0,-0.95); add(new THREE.BoxGeometry(1.35,0.3,0.34),arrow,0.25,5.24,0,0,0,2.1); addColliderRectLocal(p.x,p.z,0,0,0,1.5,1.5,4.2); break; }
      case 'snail': {
        for(const [ox,oz,sc] of [[0,0,1.25],[-2.1,1.3,0.85],[2.1,-1.2,0.8]]){ const body=matColor('#b7a58c',.85,.03), shell=matColor('#8a6140',.55,.25); add(new THREE.SphereGeometry(0.6,10,8),body,ox*1.1,0.38*sc,oz*1.1).scale.set(2.2*sc,0.8*sc,1.1*sc); add(new THREE.CylinderGeometry(0.25*sc,0.25*sc,1.0*sc,8),body,ox*1.1+0.8*sc,0.85*sc,oz*1.1,0,0,0.3); add(new THREE.SphereGeometry(0.4,10,8),shell,ox*1.1-0.25*sc,1.05*sc,oz*1.1,0,0,0).scale.set(1,0.9*sc,0.75*sc); for(const s of [-1,1]) add(new THREE.CylinderGeometry(0.045,0.045,0.62*sc,6),body,ox*1.1+1.28*sc,1.2*sc,oz*1.1+s*0.18*sc); }
        addColliderCircleLocal(p.x,p.z,0,0,2.1,8,2.2); break; }
      case 'chess': {
        const tex=makeTex(512,512,(x,W,H)=>{ const n=8, s=W/n; for(let i=0;i<n;i++) for(let j=0;j<n;j++){ x.fillStyle=(i+j)%2?'#e9e4d6':'#2e4a5e'; x.fillRect(i*s,j*s,s,s); } x.strokeStyle='#f4c14d'; x.lineWidth=10; x.strokeRect(5,5,W-10,H-10); }); const board=new THREE.Mesh(new THREE.PlaneGeometry(8.2,8.2),new THREE.MeshStandardMaterial({map:tex,roughness:.85})); board.rotation.x=-Math.PI/2; board.position.y=0.07; board.receiveShadow=true; G.add(board); add(new THREE.BoxGeometry(8.7,0.14,8.7),dark,0,0.0,0);
        const wm=matColor('#f2eee2',.55,.05), bm=matColor('#262b31',.5,.1), place=[[-2.55,2.55,1],[2.55,2.55,0],[-2.55,-2.55,0],[2.55,-2.55,1],[-1.0,0.5,1],[1.2,-1.1,0]]; for(const [cx,cz,col] of place){ const m=col?wm:bm; add(new THREE.CylinderGeometry(0.34,0.4,0.22,10),m,cx,0.2,cz); add(new THREE.CylinderGeometry(0.16,0.26,0.8,10),m,cx,0.7,cz); add(new THREE.SphereGeometry(0.24,10,8),m,cx,1.18,cz); add(new THREE.CylinderGeometry(0.16,0.22,0.22,10),m,cx,1.37,cz); } break; }
      case 'signnew': case 'villagesign': {
        const isV=sub==='villagesign'; const tex=makeTex(640,200,(x,W,H)=>{ x.fillStyle=isV?'#4d3625':'#122238'; x.fillRect(0,0,W,H); x.strokeStyle=isV?'#e3c998':'#f6b642'; x.lineWidth=8; x.strokeRect(8,8,W-16,H-16); x.fillStyle=isV?'#f3e3c1':'#ffffff'; x.font=isV?'800 62px Unbounded, Arial':'900 52px Unbounded, Arial'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(isV?'ДЕРЕВНЯ КОПИЩЕ':'НОВАЯ БОРОВАЯ',320,86); x.fillStyle=isV?'#d6b47a':'#f6b642'; x.font='700 24px Manrope, Arial'; x.fillText(isV?'ОСНОВАНО В 1797 ГОДУ':'РАЙОН В ЛЕСУ · МИНСКИЙ РАЙОН',320,148); });
        for(const sx of [-2.4,2.4]) add(new THREE.BoxGeometry(0.24,3.2,0.24),isV?MATS.woodDark:MATS.metalDark,sx,1.6,0); add(new THREE.BoxGeometry(5.6,1.65,0.2),isV?MATS.woodDark:MATS.archDark,0,2.85,0); add(new THREE.PlaneGeometry(5.4,1.55),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}),0,2.85,0.115,0,0,0,false); if(isV){ add(new THREE.BoxGeometry(0.2,0.7,0.2),MATS.woodDark,-2.0,1.9,0.9,0.6,0,0); add(new THREE.BoxGeometry(0.2,0.7,0.2),MATS.woodDark,2.0,1.9,0.9,0.6,0,0); } addColliderRectLocal(p.x,p.z,0,0,0,5.8,0.6,3.6); break; }
      case 'stone': {
        const rock=add(new THREE.IcosahedronGeometry(1.3,1),matColor('#8a8c8a',.95,0),0,1.05,0); rock.scale.set(1.4,0.95,1.0); const pl=add(new THREE.BoxGeometry(1.2,0.55,0.08),MATS.bronze,0,0.85,1.14,0.12,0,0); add(new THREE.BoxGeometry(3.6,0.25,2.6),stone,0,0.12,0); addColliderRectLocal(p.x,p.z,0,0,0,3.5,2.5,2.4); break; }
      case 'alley': {
        add(new THREE.BoxGeometry(3.0,0.3,10.5),MATS.plazaMat,0,0.15,0); for(let k=0;k<5;k++){ const zz=-4+2*k; add(new THREE.BoxGeometry(0.75,1.7,0.75),MATS.stoneDark,0,1.15,zz); const fl=new THREE.Mesh(new THREE.ConeGeometry(0.14,0.35,7),new THREE.MeshBasicMaterial({color:k%2?'#ffd36a':'#ff8a4a',toneMapped:false})); fl.position.set(0,2.18,zz); G.add(fl); const wr=new THREE.Mesh(new THREE.TorusGeometry(0.24,0.06,6,12),MATS.schoolGreen); wr.position.set(0,2.06,zz+0.32); G.add(wr); } addColliderRectLocal(p.x,p.z,0,0,0,3.0,10.5,2.4); break; }
      case 'bust': {
        add(new THREE.BoxGeometry(1.15,2.0,1.15),dark,0,1.0,0); add(new THREE.BoxGeometry(1.45,0.26,1.45),stone,0,2.12,0); add(new THREE.CylinderGeometry(0.42,0.55,0.5,10),bronze,0,2.5,0); add(new THREE.SphereGeometry(0.34,12,10),bronze,0,3.05,0).scale.set(0.95,1.1,0.95); add(new THREE.CylinderGeometry(0.36,0.4,0.24,12),bronze,0,3.36,0); add(new THREE.BoxGeometry(0.62,0.1,0.4),bronze,0,3.28,0.28); addColliderRectLocal(p.x,p.z,0,0,0,1.5,1.5,3.6); break; }
      case 'racer': {
        add(new THREE.BoxGeometry(3.4,0.3,1.4),dark,0,0.15,0); const tex=makeTex(320,300,(x,W,H)=>{ x.fillStyle='#23282e'; x.fillRect(0,0,W,H); const s=40; for(let i=0;i<Math.ceil(W/s);i++) for(let j=0;j<3;j++){ x.fillStyle=(i+j)%2?'#f2f2ee':'#16191d'; x.fillRect(i*s,j*s,s,s); } x.fillStyle='#f4c14d'; x.beginPath(); x.arc(160,188,64,0,TAU); x.fill(); x.fillStyle='#23282e'; x.beginPath(); x.arc(160,188,48,0,TAU); x.fill(); x.strokeStyle='#f4c14d'; x.lineWidth=9; x.beginPath(); x.moveTo(118,188); x.lineTo(202,188); x.moveTo(160,146); x.lineTo(160,230); x.stroke(); x.fillStyle='#f4c14d'; x.beginPath(); x.arc(160,188,12,0,TAU); x.fill(); }); add(new THREE.BoxGeometry(2.3,2.8,0.35),dark,0,1.8,0); add(new THREE.PlaneGeometry(2.05,2.25),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}),0,1.82,0.19,0,0,0,false); addColliderRectLocal(p.x,p.z,0,0,0,3.3,1.3,3.2); break; }
      case 'paintcan': {
        add(new THREE.CylinderGeometry(1.5,1.5,2.3,20),matColor('#e9e6e0',.55,.35),0,1.25,0,0,0,0.12); add(new THREE.CylinderGeometry(1.52,1.52,0.7,20),matColor('#f06aa8',.5,.2),0.25,1.72,0,0,0,0.12); add(new THREE.CylinderGeometry(1.58,1.58,0.16,20),MATS.metalGrey,0.34,2.55,0,0,0,0.12); const spill=add(new THREE.CircleGeometry(2.6,24),matColor('#f06aa8',.35,.15),2.2,0.065,0.4,-Math.PI/2,0,0,false); spill.scale.set(1.0,1.5,1); addColliderCircleLocal(p.x,p.z,0,0,1.8,10,3.0); break; }
      default: break;
    }
    // Ground every 3D artwork: the group is raised to the highest terrain point under its collider footprint and
    // gets a stone foundation plinth reaching below the lowest terrain point, so nothing hangs in the air on slopes.
    if(EXTRA_COLLIDERS.length>colStart){
      let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9; for(let i=colStart;i<EXTRA_COLLIDERS.length;i++){ for(const q of EXTRA_COLLIDERS[i].p){ if(q[0]<x0)x0=q[0]; if(q[0]>x1)x1=q[0]; if(q[1]<z0)z0=q[1]; if(q[1]>z1)z1=q[1]; } }
      let mx=-1e9,mn=1e9; for(let ix=0;ix<=4;ix++) for(let iz=0;iz<=4;iz++){ const e=terrainElev(x0+(x1-x0)*ix/4, z0+(z1-z0)*iz/4); if(e>mx)mx=e; if(e<mn)mn=e; }
      const ex=Math.max(0.9,(x1-x0)*0.09), ez=Math.max(0.9,(z1-z0)*0.09), mcx=(x0+x1)/2, mcz=(z0+z1)/2;
      for(const [ddx,ddz] of [[-ex,0],[ex,0],[0,-ez],[0,ez],[-ex,-ez],[ex,ez]]){ const e=terrainElev(mcx+ddx,mcz+ddz); if(e>mx)mx=e; if(e<mn)mn=e; }
      G.position.y=mx;
      const w=(x1-x0)+0.36, d=(z1-z0)+0.36, depth=Math.max(1.3, mx-mn+1.05);
      const pl=new THREE.Mesh(new THREE.BoxGeometry(w,depth,d),MATS.stoneGrey); pl.position.set(mcx-p.x, 0.03-depth/2, mcz-p.z); pl.castShadow=false; pl.receiveShadow=true; G.add(pl);
    }
  }
}

// ---------- Christmas & New Year decorations ----------
function starSpriteTex(){
  return makeTex(256,256,(x,W,H)=>{ x.clearRect(0,0,W,H); const c=128; const g=x.createRadialGradient(c,c,0,c,c,126); g.addColorStop(0,'rgba(255,245,205,.95)'); g.addColorStop(.18,'rgba(255,222,140,.55)'); g.addColorStop(.45,'rgba(140,190,255,.22)'); g.addColorStop(1,'rgba(80,130,255,0)'); x.fillStyle=g; x.fillRect(0,0,W,H); x.save(); x.translate(c,c); x.fillStyle='#fffbe8'; x.beginPath(); for(let i=0;i<8;i++){ const long=i%2===0; const r=long?112:44; const a=i*Math.PI/4-Math.PI/2; const r2=long?34:18; const am=a+Math.PI/8; x.lineTo(Math.cos(a)*r,Math.sin(a)*r); x.lineTo(Math.cos(am)*r2,Math.sin(am)*r2); } x.closePath(); x.fill(); x.fillStyle='rgba(190,220,255,.85)'; x.beginPath(); for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4; x.lineTo(Math.cos(a)*76,Math.sin(a)*76); const am=a+Math.PI/4; x.lineTo(Math.cos(am)*14,Math.sin(am)*14); } x.closePath(); x.fill(); x.restore(); });
}
function makeStarSpriteMat(color,size=1.6,opacity=1){ const tex=HOLIDAY_DECOR?.starTex||(HOLIDAY_DECOR&&HOLIDAY_DECOR.starTex); return new THREE.SpriteMaterial({map:tex,color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false}); }
function makeTree(x,z,scale=1,baseY=null){
  const G=new THREE.Group(); G.position.set(x, baseY!=null?baseY:terrainElev(x,z), z); G.scale.setScalar(scale); scene.add(G);
  const green=matColor('#1d5638',.9,.02), snow=matColor('#f1f5f9',.92,.02), trunk=matColor('#5b4332',.9,0), gold=matColor('#f4c14d',.3,.65);
  const add=(geo,mat,x,y,z,rx=0,ry=0,rz=0,cast=true)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); m.castShadow=cast; m.receiveShadow=true; G.add(m); return m; };
  add(new THREE.CylinderGeometry(0.38,0.58,2.2,10),trunk,0,1.1,0);
  const layers=[[3.55,3.0,3.15],[3.0,2.85,4.95],[2.45,2.65,6.6],[1.85,2.35,8.2],[1.25,2.05,9.65]]; const rnd=mulberry32(31337);
  layers.forEach(([r,h,y],i)=>{ add(new THREE.ConeGeometry(r,h,14),green,0,y,0); add(new THREE.ConeGeometry(r*0.74,h*0.5,14),snow,0,y+h*0.24,0,0,0.2,0,false); });
  // star topper with glow
  const starMat=new THREE.MeshBasicMaterial({color:'#ffd65a',toneMapped:false}); const star=add(new THREE.OctahedronGeometry(0.68,0),starMat,0,11.35,0,0,0,0,false); star.scale.set(1,1.25,0.45);
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:HOLIDAY_DECOR.starTex,color:'#ffe08a',transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false})); glow.position.set(0,11.35,0); glow.scale.set(4.2,4.2,1); G.add(glow);
  // ornaments
  const mats={}; const orn=[]; layers.forEach(([r,h,y],li)=>{ const count=li===0?12:10-li; for(let k=0;k<count;k++){ const a=rnd()*TAU, yy=y-h*0.36+rnd()*h*0.55; const frac=(y+h*0.5-yy)/h; const rr=Math.max(0.35,r*(1-frac*0.82))*0.98; const col=HOLIDAY_PALETTE[Math.floor(rnd()*HOLIDAY_PALETTE.length)]; if(!mats[col]) mats[col]=new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.45,roughness:.25,metalness:.35}); const m=new THREE.Mesh(new THREE.SphereGeometry(0.17+rnd()*0.1,9,7),mats[col]); m.position.set(Math.cos(a)*rr,yy,Math.sin(a)*rr); m.castShadow=false; G.add(m); orn.push(m); } });
  // spiral fairy lights (instanced)
  const N=150; const bulbGeo=new THREE.SphereGeometry(0.075,6,5); const bulbMat=new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false}); const bulbs=new THREE.InstancedMesh(bulbGeo,bulbMat,N); const dummy=new THREE.Object3D(); const cc=new THREE.Color();
  for(let i=0;i<N;i++){ const f=i/N; const yy=2.35+f*8.7; const rr=3.55*(1-f*0.82)*1.02+0.08; const a=f*TAU*5.2; dummy.position.set(Math.cos(a)*rr,yy,Math.sin(a)*rr); dummy.scale.setScalar(0.85+rnd()*0.5); dummy.updateMatrix(); bulbs.setMatrixAt(i,dummy.matrix); cc.set(HOLIDAY_PALETTE[i%HOLIDAY_PALETTE.length]); bulbs.setColorAt(i,cc); } bulbs.instanceMatrix.needsUpdate=true; bulbs.instanceColor.needsUpdate=true; bulbs.castShadow=false; G.add(bulbs);
  // gifts
  const giftCols=['#e3562f','#2e8d7c','#f4c14d','#4c7fb5','#b5528f','#e8e2d2']; for(let k=0;k<10;k++){ const a=rnd()*TAU, rr=1.8+rnd()*1.5, sz=0.5+rnd()*0.55, hh=0.4+rnd()*0.35; const col=giftCols[Math.floor(rnd()*giftCols.length)]; const bx=Math.cos(a)*rr, bz=Math.sin(a)*rr; add(new THREE.BoxGeometry(sz,hh,sz),matColor(col,.7,.05),bx,0.32+hh/2,bz,0,rnd()*1.5,0); add(new THREE.BoxGeometry(sz*1.06,hh*1.04,sz*0.16),gold,bx,0.32+hh/2,bz,0,0,0,false); add(new THREE.BoxGeometry(sz*0.16,hh*1.04,sz*1.06),gold,bx,0.32+hh/2,bz,0,0,0,false); }
  return {group:G,star,glow,bulbs,orn};
}
function initHolidayDecor(){
  if(!HOLIDAY.active) return; lampPositions = window.__lampPositions || lampPositions || [];
  const starTex=starSpriteTex(); HOLIDAY_DECOR={starTex, starSprite:null, starGlow:null, trees:[], santa:null, lampSprites:[], treeGroup:null};
  // — Christmas tree and garlands on the Main Square —
  const ms=W.pois.find(p=>p.id==='main_square'); const cx=ms?ms.x:-367, cz=ms?ms.z:-28; const treeX=cx-6.4, treeZ=cz+3.7;
  // the Main Square plaza sits on a raised foundation; keep the holiday tree, garlands and ribbons on its deck
  const msY=(landmarkState&&landmarkState.squareBase!=null?landmarkState.squareBase:terrainElev(cx,cz))+0.07;
  const tree=makeTree(treeX,treeZ,1.08, msY); HOLIDAY_DECOR.trees.push(tree); addColliderCircleLocal(cx,cz,-6.4,3.7,1.5,10,3.1);
  // garland swags around the four tall plaza lamps
  const anchors=[[9.26,9.26],[-9.26,9.26],[-9.26,-9.26],[9.26,-9.26]]; const bulbs=[]; const wireMat=new THREE.MeshBasicMaterial({color:'#2b2520'}); for(let i=0;i<4;i++){ const a=anchors[i], b=anchors[(i+1)%4]; for(let k=0;k<=40;k++){ const f=k/40; const y=3.62-Math.sin(f*Math.PI)*0.95; bulbs.push([a[0]+(b[0]-a[0])*f, y, a[1]+(b[1]-a[1])*f, k%HOLIDAY_PALETTE.length]); } }
  const gGeo=new THREE.SphereGeometry(0.085,6,5); const gMat=new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false}); const gMesh=new THREE.InstancedMesh(gGeo,gMat,bulbs.length); const dm=new THREE.Object3D(), col=new THREE.Color(), rnd=mulberry32(99); bulbs.forEach((b,i)=>{ dm.position.set(cx+b[0],msY+b[1],cz+b[2]); dm.scale.setScalar(0.9+rnd()*0.4); dm.updateMatrix(); gMesh.setMatrixAt(i,dm.matrix); col.set(HOLIDAY_PALETTE[b[3]]); gMesh.setColorAt(i,col); }); gMesh.instanceMatrix.needsUpdate=true; gMesh.instanceColor.needsUpdate=true; scene.add(gMesh); HOLIDAY_DECOR.garland=gMesh;
  // red ribbons around plaza lamp bollards
  for(const a of [[9.3,9.3],[-9.3,9.3],[-9.3,-9.3],[9.3,-9.3]]){ const rib=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.16,0.35,8,1,true),new THREE.MeshStandardMaterial({color:'#c92f2f',roughness:.6,side:THREE.DoubleSide})); rib.position.set(cx+a[0],msY+2.55,cz+a[1]); scene.add(rib); }
  // — festive ornaments on street lamps near the centre —
  const mats={gold:new THREE.SpriteMaterial({map:starTex,color:'#ffd15c',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false}), red:new THREE.SpriteMaterial({map:starTex,color:'#ff5a48',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false}), cyan:new THREE.SpriteMaterial({map:starTex,color:'#6fe3da',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false})}; const keys=['gold','red','cyan']; const lamps=window.__lampPositions||[];
  lamps.forEach((p,i)=>{ if(Math.hypot(p[0]+220,p[1]-20)>680) return; if(HOLIDAY_DECOR.lampSprites.length>=64) return; const sp=new THREE.Sprite(mats[keys[i%3]]); sp.position.set(p[0],terrainElev(p[0],p[1])+6.55,p[1]); const sc=1.35+(i%4)*0.16; sp.scale.set(sc,sc,1); scene.add(sp); HOLIDAY_DECOR.lampSprites.push(sp); });
  // — the Star of Bethlehem —
  const sdir=new THREE.Vector3(0.118,0.199,-0.973).normalize();
  const ss=new THREE.Sprite(new THREE.SpriteMaterial({map:starTex,color:'#fff3c4',transparent:true,opacity:.95,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,toneMapped:false,fog:false})); ss.scale.set(190,190,1); ss.renderOrder=5; scene.add(ss); HOLIDAY_DECOR.starSprite=ss; HOLIDAY_DECOR.starDir=sdir; HOLIDAY_DECOR.starGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:starTex,color:'#8db7ff',transparent:true,opacity:.45,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,toneMapped:false,fog:false})); HOLIDAY_DECOR.starGlow.scale.set(420,420,1); HOLIDAY_DECOR.starGlow.renderOrder=4; scene.add(HOLIDAY_DECOR.starGlow);
  // — Santa Claus / Ded Moroz on a sleigh with reindeer —
  HOLIDAY_DECOR.santa=makeSantaGroup(); HOLIDAY_DECOR.santa.cooldown=5; HOLIDAY_DECOR.santa.interval=HOLIDAY.newYear?19:34;
  document.body.classList.add('holiday');
}
function makeSantaGroup(){
  const G=new THREE.Group(); G.visible=false; scene.add(G);
  const red=matColor('#c92f2f',.65,.05), white=matColor('#f4f1ea',.9,.02), gold=matColor('#e0b04b',.35,.6), brown=matColor('#7a5437',.85,.03), dark=matColor('#2a2a2e',.8,.05), skin=matColor('#e8b68f',.75,.02), green=matColor('#2f6b48',.8,.05);
  const add=(parent,geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); m.castShadow=false; parent.add(m); return m; };
  // sleigh (front toward +x)
  add(G,new THREE.BoxGeometry(3.4,0.8,1.8),red,0,0.45,0); add(G,new THREE.BoxGeometry(3.6,0.16,2.0),gold,0,0.9,0); add(G,new THREE.BoxGeometry(0.18,1.35,1.85),red,1.72,0.95,0,0,0,-0.35); add(G,new THREE.BoxGeometry(0.16,1.15,1.85),red,-1.72,0.9,0,0,0,0.25); add(G,new THREE.BoxGeometry(2.2,0.5,1.5),green,-0.35,1.2,0);
  for(const sz of [-1,1]){ add(G,new THREE.BoxGeometry(4.6,0.12,0.12),gold,0,-0.42,sz*0.95); add(G,new THREE.BoxGeometry(0.14,0.75,0.12),gold,1.65,-0.05,sz*0.95,0,0,0.5); add(G,new THREE.BoxGeometry(0.14,0.75,0.12),gold,-1.6,-0.05,sz*0.95,0,0,-0.45); }
  // gifts sack
  add(G,new THREE.SphereGeometry(0.85,10,8),red,-1.2,1.75,0.25).scale.set(1.0,1.05,0.95); add(G,new THREE.SphereGeometry(0.95,10,8),gold,-1.2,2.45,0.25).scale.set(0.85,0.45,0.85); add(G,new THREE.BoxGeometry(0.75,0.65,0.75),green,0.65,1.85,0.25,0,0.4,0); add(G,new THREE.BoxGeometry(0.65,0.55,0.65),matColor('#4c7fb5',.7,.05),0.9,1.8,-0.55,0,0.2,0);
  // Santa
  add(G,new THREE.SphereGeometry(0.62,12,9),red,0.05,1.95,0.05).scale.set(1.0,1.15,0.9); add(G,new THREE.SphereGeometry(0.34,12,9),skin,0.05,2.75,0.05); add(G,new THREE.SphereGeometry(0.28,10,8),white,0.2,2.58,0.05).scale.set(0.9,0.9,1.05); add(G,new THREE.ConeGeometry(0.36,0.85,12),red,0.02,3.22,0.05,0,0,-0.18); add(G,new THREE.TorusGeometry(0.31,0.08,6,14),white,0.02,2.97,0.05,Math.PI/2,0,0); add(G,new THREE.SphereGeometry(0.1,8,6),white,0.38,3.6,0.05); add(G,new THREE.CylinderGeometry(0.09,0.12,0.85,7),red,-0.48,2.35,0.55,0.9,0,-0.4);
  // lantern
  const lamp=new THREE.MeshBasicMaterial({color:'#ffd27a',toneMapped:false}); add(G,new THREE.SphereGeometry(0.25,10,8),lamp,1.72,1.85,0.72); add(G,new THREE.BoxGeometry(0.12,0.5,0.12),dark,1.72,1.55,0.72); add(G,new THREE.BoxGeometry(0.1,0.1,1.4),dark,1.72,2.1,0.2,0.7,0,0);
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:HOLIDAY_DECOR.starTex,color:'#ffd27a',transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false})); glow.position.set(1.72,1.85,0.78); glow.scale.set(4.2,4.2,1); G.add(glow);
  // four reindeer ahead
  const legs=[]; for(let r=0;r<4;r++){ const rx=4.5+r*2.2, rz=(r%2?0.65:-0.65); const R=new THREE.Group(); R.position.set(rx,0.65,rz); G.add(R);
    add(R,new THREE.SphereGeometry(0.62,10,8),brown,0,0.15,0).scale.set(1.55,0.85,0.72); add(R,new THREE.CylinderGeometry(0.2,0.28,0.95,8),brown,0.78,0.55,0,0,0,-0.55); add(R,new THREE.SphereGeometry(0.28,9,7),brown,1.15,0.95,0).scale.set(1.3,0.82,0.72); add(R,new THREE.BoxGeometry(0.42,0.1,0.12),dark,1.15,0.7,0.45,0,0.5,0); add(R,new THREE.BoxGeometry(0.42,0.1,0.12),dark,1.15,0.7,-0.45,0,-0.5,0);
    for(const sx of [-0.55,0.55]) for(const sz of [-0.3,0.3]){ const l=add(R,new THREE.CylinderGeometry(0.075,0.06,0.95,6),r===0&&sx>0?dark:brown,sx,-0.42,sz); if(sx>0) legs.push(l); }
    for(const sz of [-1,1]){ add(R,new THREE.CylinderGeometry(0.035,0.05,0.8,5),matColor('#d8c7a6',.85,.02),1.02,1.45,sz*0.16,sz*0.45,0,0.2); add(R,new THREE.CylinderGeometry(0.03,0.04,0.45,5),matColor('#d8c7a6',.85,.02),1.05,1.52,sz*0.36,sz*0.9,0,0.3); add(R,new THREE.CylinderGeometry(0.025,0.035,0.4,5),matColor('#d8c7a6',.85,.02),1.25,1.55,sz*0.28,sz*0.7,0,0.6); }
    if(r===0) add(R,new THREE.SphereGeometry(0.11,8,6),new THREE.MeshBasicMaterial({color:'#ff4030',toneMapped:false}),1.5,0.95,0);
    add(R,new THREE.TorusGeometry(0.2,0.045,5,10),gold,0.55,0.55,0,0,Math.PI/2,0);
  }
  // reins / harness
  const pts=[]; for(let k=0;k<=30;k++){ const f=k/30; const x=1.6+f*11.8; pts.push(new THREE.Vector3(x,1.15+Math.sin(f*Math.PI*2)*0.12,(f<0.5?0:0))); } const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:'#e0b04b'})); G.add(line);
  G.scale.setScalar(1.9); G.userData.legs=legs; return {group:G,active:false,t:0,dur:29,cooldown:5,interval:HOLIDAY.newYear?19:34,start:new THREE.Vector3(),dir:new THREE.Vector3(),side:new THREE.Vector3(),alt:92,announced:false,legs};
}
function launchSanta(){
  const S=HOLIDAY_DECOR?.santa; if(!S) return; const p=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx]:player; const fx=p.x, fz=p.z;
  const ang=Math.random()*Math.PI*2; const dx=Math.cos(ang), dz=Math.sin(ang); const px=-dz, pz=dx; const side=(Math.random()<.5?1:-1)*(120+Math.random()*80); const back=300+Math.random()*60;
  S.dir.set(dx,0,dz); S.side.set(px,0,pz); S.start.set(fx - dx*back + px*side, 44+Math.random()*9, fz - dz*back + pz*side); S.t=0; S.dur=(back*2)/21; S.alt=S.start.y; S.active=true; S.group.visible=true; S.announced=false; S.speed=21;
}
function updateHoliday(dt,t){
  if(!HOLIDAY.active || !HOLIDAY_DECOR) return; const D=HOLIDAY_DECOR; const night=ENV.nightLights||0;
  // Star of Bethlehem always in the sky during the holiday period
  if(D.starSprite){ const base=camera.position; D.starSprite.position.copy(base).addScaledVector(D.starDir,2700); D.starGlow.position.copy(D.starSprite.position); const pulse=0.86+0.14*Math.sin(t*1.8); const sz=170+night*100; D.starSprite.scale.set(sz,sz,1); D.starGlow.scale.set(sz*2.1,sz*2.1,1); D.starSprite.material.opacity=(0.62+0.34*night)*pulse; D.starGlow.material.opacity=(0.26+0.28*night)*pulse; D.starSprite.material.rotation=t*0.06; }
  // trees twinkle
  for(const tr of D.trees){ tr.star.rotation.y=t*0.9; tr.star.material.color.setHSL(0.12,0.9,0.62+0.12*Math.sin(t*3)); tr.glow.material.opacity=0.82+0.18*Math.sin(t*2.6); }
  if(D.lightArt) D.lightArt.color.setHSL(0.11+0.04*Math.sin(t*0.8),0.85,0.68+0.08*Math.sin(t*2.2));
  // Santa flying across the sky
  const S=D.santa; if(S){ if(S.active){ window.__santaDebug=()=>({x:S.group.position.x,y:S.group.position.y,z:S.group.position.z,vis:S.group.visible,t:S.t,dur:S.dur}); } else { window.__santaDebug=null; } if(!S.active){ S.cooldown-=dt; if(S.cooldown<=0 && ui.phase==='playing' && !isModalOpen()) launchSanta(); }
    if(S.active){ S.t+=dt; const f=S.t/S.dur; const dist=f*(S.dur*(S.speed||22)); const x=S.start.x+S.dir.x*dist, z=S.start.z+S.dir.z*dist; const y=S.alt+Math.sin(S.t*0.85)*3.5+Math.sin(f*Math.PI)*7; S.group.position.set(x,y,z); S.group.rotation.y=Math.atan2(-S.dir.z,S.dir.x); S.group.rotation.z=0.1+Math.sin(S.t*1.4)*0.06; S.group.rotation.x=Math.sin(S.t*1.1)*0.05; for(let k=0;k<S.legs.length;k++){ S.legs[k].rotation.z=Math.sin(S.t*7+k*1.1)*0.55; }
      if(!S.announced){ S.announced=true; showToast(HOLIDAY.newYear?'🎅 Дед Мороз мчится над Копищем — с Новым годом!':'🎅 Дед Мороз на санях пролетает над Копищем!','gold',3600); audioTone(1318,0.18,'sine',0.045); audioTone(1568,0.2,'sine',0.045,0.16); audioTone(2093,0.24,'sine',0.04,0.34); }
      if(f>=1){ S.active=false; S.group.visible=false; S.cooldown=S.interval+Math.random()*(HOLIDAY.newYear?12:22); }
    }
  }
}
