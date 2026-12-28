// ============================================================================
//  Buildings, signs, yards, trees, custom landmarks, markers, collectibles
// ============================================================================
const EXTRA_COLLIDERS = [];
const signMeshes = [];
let treeState = null;
let landmarkState = {};
let collectibleMeshes = [];
let missionMarker = null;
let roadLookup = null;

function addColliderRectLocal(ox,oz,rot,lu,lv,sx,sz,h=30){
  const c=Math.cos(rot), s=Math.sin(rot); const hx=sx/2, hz=sz/2;
  const p=[[-hx,-hz],[hx,-hz],[hx,hz],[-hx,hz]].map(([x,z])=>[ox+(lu+x)*c+(lv+z)*s, oz-(lu+x)*s+(lv+z)*c]);
  // note: local x→(c,-s), local z→(s,c)
  EXTRA_COLLIDERS.push({p,h});
}
function addColliderCircleLocal(ox,oz,cx,cz,r,n=10,h=30){
  const p=[]; for(let i=0;i<n;i++){ const a=i/n*TAU; p.push([ox+cx+Math.cos(a)*r, oz+cz+Math.sin(a)*r]); }
  EXTRA_COLLIDERS.push({p,h});
}
function localY(ox,oz,rot,lu,lv){ const c=Math.cos(rot), s=Math.sin(rot); return [ox+lu*c+lv*s, oz-lu*s+lv*c]; }

// ---------- runtime road lookup (doors, signs, traffic, nearby street names) ----------
function initRoadLookup(){
  roadLookup = new Map(); const CELL=40; const segs=[];
  for(const r of W.roads){
    if(r.c==='steps'||r.c==='construction') continue;
    for(let i=1;i<r.p.length;i++){
      const a=r.p[i-1], b=r.p[i]; const len=Math.hypot(b[0]-a[0],b[1]-a[1]); if(len<0.6) continue;
      const idx=segs.length; segs.push({ax:a[0],az:a[1],bx:b[0],bz:b[1],r,len});
      const pad=26; for(let gx=Math.floor((Math.min(a[0],b[0])-pad)/CELL); gx<=Math.floor((Math.max(a[0],b[0])+pad)/CELL); gx++) for(let gz=Math.floor((Math.min(a[1],b[1])-pad)/CELL); gz<=Math.floor((Math.max(a[1],b[1])+pad)/CELL); gz++){ const k=gx+'_'+gz; let a2=roadLookup.get(k); if(!a2){a2=[];roadLookup.set(k,a2);} a2.push(idx); }
    }
  }
  roadLookup.segs=segs; roadLookup.CELL=CELL;
}
function nearestRoadInfo(x,z,maxR=60,filter=null){
  if(!roadLookup) return null; const CELL=roadLookup.CELL; let best=null, bd=maxR;
  for(let gx=Math.floor((x-maxR)/CELL); gx<=Math.floor((x+maxR)/CELL); gx++) for(let gz=Math.floor((z-maxR)/CELL); gz<=Math.floor((z+maxR)/CELL); gz++){
    const a=roadLookup.get(gx+'_'+gz); if(!a) continue;
    for(const si of a){ const s=roadLookup.segs[si]; if(filter && !filter(s.r)) continue; const dx=s.bx-s.ax,dz=s.bz-s.az,l2=dx*dx+dz*dz; let t=l2?((x-s.ax)*dx+(z-s.az)*dz)/l2:0; t=clamp(t,0,1); const px=s.ax+dx*t, pz=s.az+dz*t; const d=Math.hypot(x-px,z-pz); if(d<bd){ bd=d; best={x:px,z:pz,d,w:s.r.w,name:W.streets[s.r.s]?.n||'',c:s.r.c,dx:dx/Math.sqrt(l2||1),dz:dz/Math.sqrt(l2||1),r:s.r}; } }
  }
  return best;
}
function nearestDriveRoadInfo(x,z,maxR=45){
  return nearestRoadInfo(x,z,maxR, r=>['secondary','tertiary','residential','unclassified','service','living_street'].includes(r.c));
}

// ---------- building construction ----------
function addWallBand(matName, pts, yStart, yEnd, tileH, tileW, vSeed, accent){
  const n=pts.length;
  let longest=0, lmax=-1, second=-1; const lens=[];
  for(let i=0;i<n;i++){ const a=pts[i],b=pts[(i+1)%n]; const L=Math.hypot(b[0]-a[0],b[1]-a[1]); lens.push(L); if(L>lmax){second=longest; lmax=L; longest=i;} else if(L>second) second=L; }
  let cum=0;
  for(let i=0;i<n;i++){
    const a=pts[i], b=pts[(i+1)%n]; const dx=b[0]-a[0], dz=b[1]-a[1], L=Math.hypot(dx,dz); if(L<0.04) continue;
    const nx=-dz/L, nz=dx/L; const uSeed=(hashStr('u'+i+'_'+Math.round(a[0]*10)+'_'+Math.round(a[1]*10))%7);
    const addPiece=(mat, p, q, uFrom, uTo)=>{
      if(!mat) return;
      const u0=uFrom/tileW+uSeed, u1=uTo/tileW+uSeed, v0=vSeed+(0)/tileH, v1=vSeed+(yEnd-yStart)/tileH;
      const A=[p[0],yStart,p[1]], B=[q[0],yStart,q[1]], C=[q[0],yEnd,q[1]], D=[p[0],yEnd,p[1]];
      addQuadN(mat, A,B,C,D, [u0,v0],[u1,v0],[u1,v1],[u0,v1], [nx,0,nz], (a[0]+b[0])/2, (a[1]+b[1])/2);
    };
    if(accent && accent.acc && i===accent.side && L>=7){
      const t=accent.frac; const P=[a[0]+dx*t,a[1]+dz*t];
      if(accent.start){ addPiece(accent.acc,a,P,0,L*t); addPiece(matName,P,b,L*t,L); }
      else { addPiece(matName,a,P,0,L*t); addPiece(accent.acc,P,b,L*t,L); }
    } else addPiece(matName,a,b,0,L);
    cum+=L;
  }
}
function panelAccentSpec(b, pts){
  if(!b.accent) return null;
  const n=pts.length; let best=-1, bl=-1, count=0;
  for(let i=0;i<n;i++){ const L=Math.hypot(pts[(i+1)%n][0]-pts[i][0], pts[(i+1)%n][1]-pts[i][1]); if(L>bl){bl=L;best=i;} if(L>9) count++; }
  if(bl<7) return null;
  const h=hashStr('acc'+b.id);
  return {side:best, frac: count>=3 ? 0.28+(h%3)*0.14 : 0.36, start: (h>>3)%2===0};
}
function addGableRoof(b, ob, wallMat, matRoof){
  const mat=(b.rc && MATS[b.rc]) ? b.rc : 'roofFlat'; const eave=b.h; const rise=clamp(Math.min(ob.hw,ob.hd)*0.64, 1.0, 4.5); const ridge=eave+rise;
  const ov=0.55, ovE=0.45; const hw=ob.hw+ovE, hd=ob.hd+ov; const c=Math.cos(ob.a), s=Math.sin(ob.a); const Wp=(u,v)=>[ob.x+u*c-v*s, ob.z+u*s+v*c];
  const slope=Math.hypot(hd, rise);
  // front slope (v=+hd)
  let A=Wp(-hw,hd), B=Wp(hw,hd), C=Wp(hw,0), D=Wp(-hw,0);
  addQuadAuto(mat, [A[0],eave,A[1]],[B[0],eave,B[1]],[C[0],ridge,C[1]],[D[0],ridge,D[1]], [-hw/1.8,0],[hw/1.8,0],[hw/1.8,slope/1.8],[-hw/1.8,slope/1.8]);
  // back slope (v=-hd)
  A=Wp(hw,-hd); B=Wp(-hw,-hd); C=Wp(-hw,0); D=Wp(hw,0);
  addQuadAuto(mat, [A[0],eave,A[1]],[B[0],eave,B[1]],[C[0],ridge,C[1]],[D[0],ridge,D[1]], [-hw/1.8,0],[hw/1.8,0],[hw/1.8,slope/1.8],[-hw/1.8,slope/1.8]);
  // gable triangles at u=+hw and -hw (use actual walls hw0)
  const hw0=ob.hw;
  const triEnd=(sgn)=>{
    const P=(v,y)=>Wp(sgn*hw0, v); const A1=P(ob.hd,eave), B1=P(-ob.hd,eave), C1=P(0,ridge);
    const a=[A1[0],eave,A1[1]], bb=[B1[0],eave,B1[1]], cc=[C1[0],ridge,C1[1]];
    const nrm=[sgn*c,0,sgn*s];
    addTriFacing(wallMat, a,bb,cc, [0,0],[2*ob.hd/3.2,0],[ob.hd/3.2,rise/3.2], nrm, ob.x, ob.z);
  };
  triEnd(1); triEnd(-1);
  // ridge cap
  const r1=Wp(-hw,0), r2=Wp(hw,0); addBox(mat, (r1[0]+r2[0])/2, ridge+0.05, (r1[1]+r2[1])/2, 2*hw, 0.16, 0.38, -ob.a, 1.8);
  // chimney
  const hp=Wp(ob.hw*0.3, 0.0); const chH=1.5; addBox('stoneDark', hp[0], ridge+0.45, hp[1], 0.62, chH, 0.62, -ob.a, 1.5);
  addBox('stoneGrey', hp[0], ridge+0.45+chH/2+0.08, hp[1], 0.74, 0.16, 0.74, -ob.a, 1.5);
}
function addTriFacing(matName,a,b,c,ua,ub,uc,n,cx,cz){
  if(!MATS[matName]) return;
  const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2], vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
  const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
  if(nx*n[0]+ny*n[1]+nz*n[2] < 0) addTriN(matName,a,c,b,ua,uc,ub,n,cx,cz); else addTriN(matName,a,b,c,ua,ub,uc,n,cx,cz);
}
function addBuildingDoor(b, pts, ob, matName){
  const road=nearestRoadPointForBuilding(b);
  if(!road) return;
  // nearest edge point to the road point
  let best=1e9, bi=0, bt=0;
  for(let i=0;i<pts.length;i++){ const a=pts[i], c=pts[(i+1)%pts.length]; const dx=c[0]-a[0], dz=c[1]-a[1], l2=dx*dx+dz*dz; let t=l2?((road.x-a[0])*dx+(road.z-a[1])*dz)/l2:0; t=clamp(t,0.18,0.82); const px=a[0]+dx*t, pz=a[1]+dz*t; const d=Math.hypot(px-road.x,pz-road.z); if(d<best){best=d;bi=i;bt=t;} }
  const a=pts[bi], c=pts[(bi+1)%pts.length]; const dx=c[0]-a[0], dz=c[1]-a[1], L=Math.hypot(dx,dz); if(L<2.2) return;
  const tx=dx/L, tz=dz/L, nx=-tz, nz=tx; const px=a[0]+dx*bt, pz=a[1]+dz*bt; const hw=0.56, h=2.05, out=0.055;
  const ax=px-tx*hw+nx*out, az=pz-tz*hw+nz*out, bx=px+tx*hw+nx*out, bz=pz+tz*hw+nz*out;
  addQuadN(matName, [ax,0.02,az],[bx,0.02,bz],[bx,h,bz],[ax,h,az], [0,1],[1,1],[1,0],[0,0], [nx,0,nz], px, pz);
  addBox('stoneGrey', px+nx*0.32, 0.11, pz+nz*0.32, 1.55, 0.2, 0.62, Math.atan2(-tz,tx), 1);
  // small canopy / porch roof over door
  addBox('roofFlat', px+nx*0.28, h+0.16, pz+nz*0.28, 1.5, 0.1, 0.8, Math.atan2(-tz,tx), 1);
}
function nearestRoadPointForBuilding(b){
  const isHouse=b.k==='house'||b.k==='townhouse';
  let road=nearestRoadInfo(b.c[0],b.c[1], 46, r=>isHouse ? ['footway','residential','unclassified','service','living_street','path','track','pedestrian'].includes(r.c) : ['residential','secondary','tertiary','service','unclassified','pedestrian','footway'].includes(r.c));
  if(!road) road=nearestRoadInfo(b.c[0],b.c[1], 70);
  return road;
}
function buildOneBuilding(b){
  if(b.k==='church') return; // custom landmarks
  const pts0=b.p; let pts=pts0.slice();
  if(signedArea2(pts)>0) pts.reverse(); // clockwise: outward normal = (-dz, dx)
  const ob=obb2D(pts);
  const theme=b.t; const panel=isPanel(theme);
  if(b.k==='canopy'){
    const mat='roofFlat'; const rot=-ob.a; addBox(mat, ob.x, b.h, ob.z, ob.hw*2, 0.22, ob.hd*2, rot, 2.4);
    for(const [u,v] of [[-ob.hw+0.2,-ob.hd+0.2],[ob.hw-0.2,-ob.hd+0.2],[ob.hw-0.2,ob.hd-0.2],[-ob.hw+0.2,ob.hd-0.2]]){ const q=localY(ob.x,ob.z,rot,u,v); addBox('metalDark', q[0], b.h/2, q[1], 0.16, b.h, 0.16, rot, 1); }
    return;
  }
  ensureFacade(theme); const wallName='f_'+theme; const accName=panel?'fa_'+theme:null;
  const h=b.h, fh=b.fh||3.0; const vSeed=(hashStr('v'+b.id)%5);
  if(panel){
    const baseKey='base_'+(b.base||'grey'); baseMaterial(b.base||'grey');
    addWallBand(baseKey, pts, 0, Math.min(fh,h), fh, 3.2, 0, null);
    if(h>fh+0.2) addWallBand(wallName, pts, fh, h, fh, 3.2, vSeed, {acc:accName, ...(panelAccentSpec(b,pts)||{side:-1,frac:0,start:false})});
  } else {
    addWallBand(wallName, pts, 0, h, fh, 3.2, vSeed, null);
  }
  if(b.roof==='gable'){
    addGableRoof(b, ob, wallName, b.rc);
  } else {
    addPolygon('roofFlat', pts, h, 4, b.c[0], b.c[1]);
    // rooftop equipment
    if(b.a>230 && ['apartment','lowrise','commercial','hospital','clinic','retail','industrial','school','kindergarten','parking','sports'].includes(b.k)){
      const rnd=mulberry32(hashStr('rf'+b.id)); const n=b.k==='apartment'?2+(rnd()<.5?1:0):1+(rnd()<.5?1:0); const rot=-ob.a;
      for(let i=0;i<n;i++){
        const u=(rnd()-.5)*Math.max(1,ob.hw*1.1), v=(rnd()-.5)*Math.max(1,ob.hd*1.1);
        if(Math.abs(u)+2.2>ob.hw || Math.abs(v)+1.6>ob.hd) continue;
        const q=localY(ob.x,ob.z,rot,u,v); const sx=2.2+rnd()*1.8, sz=1.6+rnd()*1.6, sy=0.9+rnd()*1.0;
        addBox('roofBox', q[0], h+sy/2, q[1], sx, sy, sz, rot+(rnd()<.25?Math.PI/2:0), 2);
      }
    }
  }
  // house / townhouse door
  if(b.k==='house'||b.k==='townhouse'){
    const spec=STYLE_SPECS[theme]||{}; const doorMat=spec.door==='#22262b'||spec.pat==='wood'||hashStr('d'+b.id)%2 ? (hashStr('dd'+b.id)%3===0?'doorRed':'doorWood') : 'doorDark';
    addBuildingDoor(b, pts, ob, doorMat);
  }
  // balconies
  if(panel && b.accent && b.f>=5 && b.k==='apartment') addBalconies(b, pts, fh, ob);
}
function addBalconies(b, pts, fh, ob){
  const n=pts.length; const sides=[]; let cum=0;
  for(let i=0;i<n;i++){ const a=pts[i], c=pts[(i+1)%n]; const dx=c[0]-a[0], dz=c[1]-a[1], L=Math.hypot(dx,dz); sides.push({i,a,c,dx,dz,L,ang:Math.atan2(-dz,dx),nx:-dz/(L||1),nz:dx/(L||1)}); }
  const cand=sides.filter(s=>s.L>=12.5).sort((a,c)=>c.L-a.L).slice(0,2);
  const floors=b.f; const limit=Math.min(h=>h, 1);
  for(const s of cand){
    const nBays=Math.floor(s.L/3.2); if(nBays<3) continue;
    for(let bay=0; bay<nBays; bay++){
      if((bay + s.i + b.id)%2!==0) continue;
      const sc=(bay+0.5)*s.L/nBays; if(sc<2||sc>s.L-2) continue;
      const px=s.a[0]+s.dx*(sc/s.L), pz=s.a[1]+s.dz*(sc/s.L);
      const bw=2.25, bd=1.12;
      for(let f=1; f<floors; f++){
        const y=f*fh;
        const bx=px+s.nx*(bd/2+0.04), bz=pz+s.nz*(bd/2+0.04);
        addBox('balconySlab', bx, y+0.06, bz, bw, 0.12, bd, s.ang, 1);
        // front glass
        addBox('balconyGlass', bx+s.nx*(bd/2-0.03), y+0.66, bz+s.nz*(bd/2-0.03), bw, 1.05, 0.055, s.ang, 1);
        // side glass
        const tx=s.dx/s.L, tz=s.dz/s.L;
        addBox('balconyGlass', bx+tx*(bw/2-0.03), y+0.66, bz+tz*(bw/2-0.03), 0.055, 1.05, bd, s.ang, 1);
        addBox('balconyGlass', bx-tx*(bw/2-0.03), y+0.66, bz-tz*(bw/2-0.03), 0.055, 1.05, bd, s.ang, 1);
      }
    }
  }
}

// ---------- shop / cafe signs on real buildings ----------
function buildSigns(){
  const cats=new Set(['cafe','shop','pharmacy','bank','post','clinic','sport']);
  const perB={}; let count=0;
  const cands=W.pois.filter(p=>!p.landmark && cats.has(p.cat) && p.bid>=0 && p.x>PLAY.minX+40 && p.x<PLAY.maxX-40 && p.z>PLAY.minZ+40 && p.z<PLAY.maxZ-40).sort((a,b)=>(b.prio||0)-(a.prio||0));
  const palette={cafe:['#2c2118','#f4c56a','☕'],shop:['#173a2c','#f1f5ec','🛒'],pharmacy:['#f3f7f3','#2e8b57','✚'],bank:['#142c4a','#f2d17a','◎'],post:['#1c4f94','#ffffff','✉'],clinic:['#eef6f6','#277e86','✚'],sport:['#1a2b3d','#8fe3d9','▲']};
  for(const p of cands){
    if(count>=96) break; const b=W.buildings[p.bid]; if(!b||b.k==='church') continue;
    if(perB[b.id]>=3) continue;
    const pts=b.p; let area2=signedArea2(pts); let sgn=area2>0?-1:1; // for clockwise (neg) outward = (-dz,dx)
    // choose nearest point on any edge to POI
    let best=1e9, bi=0, bt=0, bmx=0, bmz=0;
    for(let i=0;i<pts.length;i++){ const a=pts[i], c=pts[(i+1)%pts.length]; const dx=c[0]-a[0], dz=c[1]-a[1], l2=dx*dx+dz*dz; let t=l2?((p.x-a[0])*dx+(p.z-a[1])*dz)/l2:0; t=clamp(t,0.12,0.88); const qx=a[0]+dx*t, qz=a[1]+dz*t; const d=Math.hypot(qx-p.x,qz-p.z); if(d<best){best=d;bi=i;bt=t;} }
    const A=pts[bi], C=pts[(bi+1)%pts.length]; const dx=C[0]-A[0], dz=C[1]-A[1], L=Math.hypot(dx,dz); if(L<4.0) continue;
    let nx=-dz/L*sgn, nz=dx/L*sgn; // outward
    // ensure it points away from centroid
    if((A[0]+dx*bt-b.c[0])*nx+(A[1]+dz*bt-b.c[1])*nz < 0){ nx=-nx; nz=-nz; }
    const qx=A[0]+dx*bt+nx*0.11, qz=A[1]+dz*bt+nz*0.11;
    const y = Math.min(b.h-0.9, Math.max(2.55, (b.k==='apartment'?2.62:(b.fh||3.2)*0.86)));
    const nm=p.name.replace(/[«»"]/g,'').trim(); const sw=clamp(nm.length*0.215+1.0, 2.2, 5.2), sh=0.72;
    const tex=makeSignTexture(nm,p.cat,palette[p.cat]||['#1d2530','#fff','•']);
    const mat=new THREE.MeshBasicMaterial({map:tex, toneMapped:false, fog:true}); mat.name='sign_'+p.id;
    const geo=new THREE.PlaneGeometry(sw,sh);
    const mesh=new THREE.Mesh(geo,mat); mesh.position.set(qx,y,qz); mesh.rotation.y=Math.atan2(nx,nz); mesh.matrixAutoUpdate=false; mesh.updateMatrix(); mesh.renderOrder=2;
    scene.add(mesh); signMeshes.push(mesh);
    perB[b.id]=(perB[b.id]||0)+1; count++;
  }
}
function makeSignTexture(text, cat, pal){
  const c=document.createElement('canvas'); c.width=512; c.height=96; const x=c.getContext('2d');
  x.fillStyle=pal[0]; x.fillRect(0,0,512,96);
  const g=x.createLinearGradient(0,0,0,96); g.addColorStop(0,'rgba(255,255,255,.12)'); g.addColorStop(.5,'rgba(255,255,255,0)'); g.addColorStop(1,'rgba(0,0,0,.2)'); x.fillStyle=g; x.fillRect(0,0,512,96);
  x.strokeStyle=pal[1]; x.globalAlpha=.75; x.lineWidth=4; x.strokeRect(5,5,502,86); x.globalAlpha=1;
  // icon
  x.fillStyle=pal[1]; x.font='700 46px Manrope, Arial'; x.textBaseline='middle'; x.textAlign='center'; x.fillText(pal[2]||'•', 48, 50);
  x.fillStyle=pal[1]; x.font='800 46px Manrope, Arial'; x.textAlign='left'; let fs=46; x.font=`800 ${fs}px Manrope, Arial`;
  while(x.measureText(text).width>398 && fs>26){ fs-=2; x.font=`800 ${fs}px Manrope, Arial`; }
  x.fillText(text, 92, 52);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=ANISO; return t;
}

// ---------- private-sector yards: fences, gates, vegetable beds ----------
function buildYards(){
  ensurePlayMats();
  const fenceMatByFc=['fenceWood','fenceBrown','fenceGreen','fenceGrey','fenceBrick'];
  for(const y of W.yards){
    const rot=-y.a; const ca=Math.cos(y.a), sa=Math.sin(y.a);
    const Y=(u,v)=>[y.x+u*ca-v*sa, y.z+u*sa+v*ca];
    const matName=fenceMatByFc[y.fc]||'fenceBrown'; const h=1.78, t=0.09; const gateH=3.4; const gap=gateH/2;
    const addSeg=(u1,v1,u2,v2,horizontal,height=h)=>{
      const len=Math.hypot(u2-u1,v2-v1); if(len<0.3) return;
      const mu=(u1+u2)/2, mv=(v1+v2)/2; const q=Y(mu,mv);
      if(horizontal) addBox(matName, q[0], height/2, q[1], len, height, t, rot, 2.2);
      else addBox(matName, q[0], height/2, q[1], t, height, len, rot, 2.2);
      // cap rail
      addBox(matName, q[0], height+0.04, q[1], horizontal?len:t+0.08, 0.07, horizontal?t+0.08:len, rot, 2.2);
    };
    const post=(u,v,hgt=1.95)=>{ const q=Y(u,v); addBox(matName, q[0], hgt/2, q[1], 0.22, hgt, 0.22, rot, 2); addBox(matName, q[0], hgt+0.04, q[1], 0.3, 0.08, 0.3, rot, 2); };
    // four sides; skip gate gap on gate side
    for(let side=0; side<4; side++){
      if(side===0||side===2){ const u=side===0?y.hw:-y.hw; const lo=-y.hd, hi=y.hd;
        if(y.gate===side){ addSeg(u,lo,u,-gap,false); addSeg(u,gap,u,hi,false); post(u,-gap,2.05); post(u,gap,2.05); }
        else { addSeg(u,lo,u,hi,false); post(u,lo); post(u,hi); }
        // colliders
        const addCol=(v1,v2)=>{ if(v2-v1<0.2) return; const q=Y(u,(v1+v2)/2); addColliderRectLocal(q[0],q[1],rot,0,0,t+0.12,v2-v1,2.05); };
        if(y.gate===side){ addCol(lo,-gap); addCol(gap,hi); } else addCol(lo,hi);
      } else { const v=side===1?y.hd:-y.hd; const lo=-y.hw, hi=y.hw;
        if(y.gate===side){ addSeg(lo,v,-gap,v,true); addSeg(gap,v,hi,v,true); post(-gap,v,2.05); post(gap,v,2.05); }
        else { addSeg(lo,v,hi,v,true); post(lo,v); post(hi,v); }
        const addCol=(u1,u2)=>{ if(u2-u1<0.2) return; const q=Y((u1+u2)/2,v); addColliderRectLocal(q[0],q[1],rot,0,0,u2-u1,t+0.12,2.05); };
        if(y.gate===side){ addCol(lo,-gap); addCol(gap,hi); } else addCol(lo,hi);
      }
    }
    // garden beds
    for(const b of (y.beds||[])){
      const q=Y(b.u,b.v); const hw=b.hu, hv=b.hv;
      // soil top
      const c1=Y(b.u-hw,b.v-hv), c2=Y(b.u+hw,b.v-hv), c3=Y(b.u+hw,b.v+hv), c4=Y(b.u-hw,b.v+hv);
      addQuadAuto('soil', [c1[0],0.032,c1[1]],[c2[0],0.032,c2[1]],[c3[0],0.032,c3[1]],[c4[0],0.032,c4[1]], [0,0],[hw/2,0],[hw/2,hv/2],[0,hv/2]);
      // wooden border (four sides in the bed's local frame)
      const e=0.055;
      for(const vv of [-hv, hv]){ const qq=Y(b.u, b.v+vv); addBox('wood', qq[0], 0.11, qq[1], 2*hw+0.14, 0.2, 0.09, rot, 2.2); }
      for(const uu of [-hw, hw]){ const qq=Y(b.u+uu, b.v); addBox('wood', qq[0], 0.11, qq[1], 0.09, 0.2, 2*hv, rot, 2.2); }
    }
  }
}

// ---------- trees ----------
function buildTrees(){
  const list=W.trees; const dec=[], con=[];
  list.forEach((t,i)=>{ (t[2]==='conifer'?con:dec).push(i); });
  const trunkGeo=new THREE.CylinderGeometry(0.13,0.22,1,6); trunkGeo.translate(0,0.5,0);
  const blobGeo=new THREE.IcosahedronGeometry(1,1), blobGeoLo=new THREE.IcosahedronGeometry(1,0); const coneGeo=new THREE.ConeGeometry(1,1,8); coneGeo.translate(0,0.5,0);
  const trunkMat=new THREE.MeshStandardMaterial({color:'#5b4a3a',roughness:.95});
  const leafMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.88,metalness:0,flatShading:true});
  const conMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9,metalness:0,flatShading:true});
  const snowMat=new THREE.MeshStandardMaterial({color:'#eef4fa',roughness:.92,metalness:0,flatShading:true});
  const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,list.length); trunks.castShadow=true; trunks.receiveShadow=true;
  const decLayers=[0,1,2].map((l)=>{ const m=new THREE.InstancedMesh(l===0?blobGeo:blobGeoLo,leafMat,dec.length); m.castShadow=true; m.receiveShadow=false; return m; });
  const conLayers=[0,1].map(()=>{ const m=new THREE.InstancedMesh(coneGeo,conMat,con.length); m.castShadow=true; m.receiveShadow=false; return m; });
  const snowDec=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),snowMat,dec.length); snowDec.castShadow=false; snowDec.visible=false;
  const snowCon=new THREE.InstancedMesh(coneGeo,snowMat,con.length); snowCon.castShadow=false; snowCon.visible=false;
  const dummy=new THREE.Object3D();
  const hash=hashStr;
  // trunks + deciduous
  dec.forEach((ti,di)=>{ const [x,z,type,sc]=list[ti]; const hsh=hash('t'+ti); const isBlossom=type==='blossom';
    const H=(isBlossom?4.6:5.4)*sc; const yaw=(hsh%360)*DEG;
    dummy.position.set(x,0,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(0.95*sc,H*0.62,0.95*sc); dummy.updateMatrix(); trunks.setMatrixAt(ti,dummy.matrix);
    // canopy blobs
    const centers=[[0,H*0.78,0, 1.95*sc, 1.55*sc, 1.9*sc],[0.95*sc,H*0.66,0.35*sc, 1.35*sc,1.15*sc,1.35*sc],[-0.85*sc,H*0.7,-0.45*sc, 1.4*sc,1.2*sc,1.4*sc]];
    for(let l=0;l<3;l++){ const [ox,oy,oz,sx,sy,sz]=centers[l]; const a=yaw+l*1.7; dummy.position.set(x+ox*Math.cos(yaw)-oz*Math.sin(yaw),oy,z+ox*Math.sin(yaw)+oz*Math.cos(yaw)); dummy.rotation.set(0.2*l,a,0.15*l); dummy.scale.set(sx,sy,sz); dummy.updateMatrix(); decLayers[l].setMatrixAt(di,dummy.matrix); }
    // snow cap blob on top
    dummy.position.set(x,H*0.9,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(1.45*sc,0.5*sc,1.45*sc); dummy.updateMatrix(); snowDec.setMatrixAt(di,dummy.matrix);
  });
  // conifers
  con.forEach((ti,ci)=>{ const [x,z,type,sc]=list[ti]; const hsh=hash('c'+ti); const H=7.4*sc; const yaw=(hsh%360)*DEG;
    dummy.position.set(x,0,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(0.9*sc,H*0.55,0.9*sc); dummy.updateMatrix(); trunks.setMatrixAt(ti,dummy.matrix);
    dummy.position.set(x,H*0.24,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(2.25*sc,H*0.52,2.25*sc); dummy.updateMatrix(); conLayers[0].setMatrixAt(ci,dummy.matrix);
    dummy.position.set(x,H*0.48,z); dummy.rotation.set(0,yaw+0.6,0); dummy.scale.set(1.55*sc,H*0.5,1.55*sc); dummy.updateMatrix(); conLayers[1].setMatrixAt(ci,dummy.matrix);
    dummy.position.set(x,H*0.58,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(1.25*sc,H*0.46,1.25*sc); dummy.updateMatrix(); snowCon.setMatrixAt(ci,dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate=true; decLayers.forEach(m=>m.instanceMatrix.needsUpdate=true); conLayers.forEach(m=>m.instanceMatrix.needsUpdate=true);
  for(const m of [trunks,...decLayers,...conLayers,snowDec,snowCon]){ m.frustumCulled=false; scene.add(m); }
  treeState={list,dec,con,trunks,decLayers,conLayers,snowDec,snowCon,leafMat,conMat};
  updateTreeSeason('summer');
}
function updateTreeSeason(season){
  if(!treeState) return; const {list,dec,con,decLayers,conLayers,snowDec,snowCon,leafMat,conMat}=treeState;
  const pal={
    decid:{ spring:['#7fbd58','#99ca66','#6fae51','#b3d37c','#8cc35d'], summer:['#3f7a3b','#4d8c45','#356b34','#5b9a4c','#468344'], autumn:['#cf8a2e','#c45b2b','#dfa83c','#9d6b2e','#b8442c','#d6b147','#cf7a2b'], winter:['#7c6f64','#897c72','#6f655d','#92857a'] },
    blossom:{ spring:['#f2c5d2','#f8e2e8','#eab0c4','#fff1f5','#f4d2da'], summer:['#5c9650','#6aa45b','#4f8747','#7ab168'], autumn:['#d9a545','#c97734','#e4bf5b','#b2642e'], winter:['#8b7b72','#93847a','#7c6d66'] },
    conifer:{ spring:['#37704a','#407d50','#316644'], summer:['#2c5b3b','#346743','#285336'], autumn:['#376541','#406f47','#2f5a3a'], winter:['#294f37','#305a3e','#254830'] }
  };
  const color=new THREE.Color();
  for(let l=0;l<3;l++){
    for(let di=0;di<dec.length;di++){
      const ti=dec[di]; const type=list[ti][2]==='blossom'?'blossom':'decid'; const arr=pal[type][season]; const h=hashStr(type+ti+'_'+l+'_'+season);
      color.set(arr[h%arr.length]); if(l===1) color.multiplyScalar(0.93); if(l===2) color.multiplyScalar(1.04); decLayers[l].setColorAt(di,color);
    }
    decLayers[l].instanceColor.needsUpdate=true;
  }
  for(let l=0;l<2;l++){
    for(let ci=0;ci<con.length;ci++){ const arr=pal.conifer[season]; const h=hashStr('con'+con[ci]+'_'+l); color.set(arr[h%arr.length]); color.multiplyScalar(l===0?0.9:1.02); conLayers[l].setColorAt(ci,color); }
    conLayers[l].instanceColor.needsUpdate=true;
  }
  const winter=season==='winter'; snowDec.visible=winter; snowCon.visible=winter;
  leafMat.color.set(winter?'#cfc4ba':'#ffffff'); conMat.color.set(winter?'#dbe6e2':'#ffffff');
}

// ---------- landmark builders ----------
function L_mesh(geo, mat, x=0,y=0,z=0, rx=0,ry=0,rz=0, cast=true){ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); m.castShadow=cast; m.receiveShadow=true; return m; }
function L_box(w,h,d,mat,x,y,z,ry=0,cast=true){ return L_mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z,0,ry,0,cast); }
function makeGableRoofGroup(width,length,rise,roofMat,gableMat){
  const g=new THREE.Group(); const ang=Math.atan2(rise,width/2); const sw=Math.hypot(width/2,rise);
  const right=L_box(sw+0.25,0.24,length+0.5,roofMat,width/4,rise/2,0,0); right.rotation.z=-ang; g.add(right);
  const left=L_box(sw+0.25,0.24,length+0.5,roofMat,-width/4,rise/2,0,0); left.rotation.z=ang; g.add(left);
  const shape=new THREE.Shape(); shape.moveTo(-width/2,0); shape.lineTo(width/2,0); shape.lineTo(0,rise); shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:0.3,bevelEnabled:false}); geo.translate(0,0,-0.15);
  g.add(L_mesh(geo,gableMat,0,0,length/2-0.02)); g.add(L_mesh(geo,gableMat,0,0,-length/2+0.02));
  return g;
}
function crossMesh(mat, h=1.8, scale=1){
  const g=new THREE.Group(); g.add(L_box(0.11*scale,h,0.11*scale,mat,0,h/2,0,0,false)); g.add(L_box(h*0.48*scale,0.1*scale,0.11*scale,mat,0,h*0.66,0,0,false)); return g;
}
function buildKostel(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); G.rotation.y=0.32; scene.add(G);
  const white=MATS.churchWhite, brick=MATS.churchBrick, roof=MATS.churchRoof, gold=MATS.gold, glassW=new THREE.MeshStandardMaterial({color:'#e8bf78',emissive:'#ffbe66',emissiveIntensity:0.35,roughness:.4});
  // nave
  G.add(L_box(8.2,9.2,17,white,0,4.6,-1.6));
  const naveRoof=makeGableRoofGroup(8.9,17.8,3.8,roof,white); naveRoof.position.set(0,9.2,-1.6); G.add(naveRoof);
  // brick cornice & corner trim
  G.add(L_box(8.45,0.45,17.25,brick,0,9.05,-1.6)); G.add(L_box(8.45,0.35,17.25,brick,0,0.2,-1.6));
  // aisles
  for(const sx of [-1,1]){
    G.add(L_box(2.9,6.1,11.5,white,sx*5.4,3.05,-2.0));
    const lean=L_box(3.3,0.26,12.0,roof,sx*5.75,6.72,-2.0); lean.rotation.z=-sx*0.42; G.add(lean);
    G.add(L_box(0.5,0.35,11.7,brick,sx*6.85,5.75,-2.0));
    // arched windows (warm glow)
    for(let k=-1;k<=1;k++) G.add(L_box(0.12,2.6,1.1,glassW,sx*6.88,3.8,-2.0+k*3.3));
  }
  // nave side windows & brick frames
  for(const sx of [-1,1]) for(let k=-1;k<=1;k++){ if(sx>0 && Math.abs(k)===0) continue; G.add(L_box(0.1,3.6,1.25,glassW,sx*4.12,6.2,-2.0+k*4.0)); G.add(L_box(0.16,0.3,1.7,brick,sx*4.13,8.2,-2.0+k*4.0)); G.add(L_box(0.16,4.2,0.32,brick,sx*4.13,6.2,-2.0+k*4.0-0.8)); G.add(L_box(0.16,4.2,0.32,brick,sx*4.13,6.2,-2.0+k*4.0+0.8)); }
  // front tower
  const tz=9.3; G.add(L_box(5.4,23.0,5.7,white,0,11.5,tz));
  for(const yy of [4.2,9.8,14.6,21.4]) G.add(L_box(5.62,0.55,5.92,brick,0,yy,tz));
  for(const sx of [-1,1]) for(const sz of [-1,1]) G.add(L_box(0.55,23,0.55,brick,sx*2.56,11.5,tz+sz*2.72));
  // belfry openings
  for(const sx of [-1,1]) { G.add(L_box(0.16,4.0,2.0,MATS.archDark,sx*2.74,18.0,tz)); G.add(L_box(0.2,0.36,2.5,brick,sx*2.76,20.3,tz)); G.add(L_box(2.0,4.0,0.16,MATS.archDark,0,18.0,tz+2.88)); G.add(L_box(2.5,0.36,0.2,brick,0,20.3,tz+2.9)); }
  // rose window & portal
  const rose=new THREE.Mesh(new THREE.CircleGeometry(1.15,24),glassW); rose.position.set(0,11.6,tz+2.88); G.add(rose);
  const roseRing=new THREE.Mesh(new THREE.TorusGeometry(1.3,0.17,8,24),brick); roseRing.position.set(0,11.6,tz+2.92); G.add(roseRing);
  G.add(L_box(2.7,3.9,0.32,brick,0,1.95,tz+2.92)); G.add(L_box(2.1,3.4,0.22,MATS.woodDark,0,1.7,tz+3.12));
  G.add(L_box(4.0,0.22,1.7,MATS.fountainStone,0,0.11,tz+3.9)); G.add(L_box(4.8,0.2,2.4,MATS.fountainStone,0,0.05,tz+4.4));
  // tower roof + spire + cross
  const pyr=new THREE.Mesh(new THREE.ConeGeometry(4.25,6.6,4),roof); pyr.rotation.y=Math.PI/4; pyr.position.set(0,26.3,tz); pyr.castShadow=true; G.add(pyr);
  const pyr2=new THREE.Mesh(new THREE.ConeGeometry(2.6,3.2,4),roof); pyr2.rotation.y=Math.PI/4; pyr2.position.set(0,14.9+3.0,tz); // decorative small spire on tower face? place on top of nave front instead
  // top cross
  const cr=crossMesh(gold,2.2,1.2); cr.position.set(0,29.5,tz); G.add(cr);
  // small cross on nave ridge
  const cr2=crossMesh(gold,1.2,0.8); cr2.position.set(0,13.1,-8.0); cr2.rotation.y=Math.PI/2; G.add(cr2);
  // colliders
  addColliderRectLocal(l.x,l.z,0.32,0,-1.6,8.3,17.1); addColliderRectLocal(l.x,l.z,0.32,0,tz,5.5,5.8);
}
function buildOrthodox(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); G.rotation.y=0.18; scene.add(G);
  const white=MATS.churchWhite, roof=MATS.churchRoof, gold=MATS.gold, glow=new THREE.MeshStandardMaterial({color:'#f0cc88',emissive:'#ffc26b',emissiveIntensity:0.3,roughness:.4});
  // main cube + roof
  G.add(L_box(9.2,8.6,9.2,white,0,4.3,0)); G.add(L_box(9.5,0.5,9.5,MATS.churchBrick,0,8.45,0));
  const cone=new THREE.Mesh(new THREE.ConeGeometry(7.0,3.0,4),roof); cone.rotation.y=Math.PI/4; cone.position.set(0,10.2,0); cone.castShadow=true; G.add(cone);
  // onion dome
  const pts=[]; const prof=[[0.04,0],[1.05,0],[1.35,0.45],[1.55,1.15],[1.35,2.0],[0.92,2.85],[0.45,3.55],[0.14,4.15],[0.03,4.6]]; for(const [r,y] of prof) pts.push(new THREE.Vector2(r*1.22,y*1.22));
  const dome=new THREE.Mesh(new THREE.LatheGeometry(pts,18),gold); dome.position.set(0,11.55,0); dome.castShadow=true; G.add(dome);
  const cr=crossMesh(gold,2.1,1.1); cr.position.set(0,17.2,0); G.add(cr);
  // drum
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(1.55,1.55,1.4,16),white); drum.position.set(0,11.45,0); G.add(drum);
  // bell tower
  const tz=6.6; G.add(L_box(4.2,15.5,4.2,white,0,7.75,tz)); G.add(L_box(4.45,0.45,4.45,MATS.churchBrick,0,11.2,tz)); G.add(L_box(4.45,0.45,4.45,MATS.churchBrick,0,15.3,tz));
  for(const sx of [-1,1]){ G.add(L_box(0.14,3.0,1.25,MATS.archDark,sx*2.12,12.9,tz)); G.add(L_box(1.25,3.0,0.14,MATS.archDark,0,12.9,tz+2.12)); }
  const tr=new THREE.Mesh(new THREE.ConeGeometry(3.25,4.0,4),roof); tr.rotation.y=Math.PI/4; tr.position.set(0,17.5,tz); tr.castShadow=true; G.add(tr);
  const pts2=prof.map(([r,y])=>new THREE.Vector2(r*0.56,y*0.56)); const d2=new THREE.Mesh(new THREE.LatheGeometry(pts2,14),gold); d2.position.set(0,19.35,tz); G.add(d2);
  const cr2=crossMesh(gold,1.25,0.7); cr2.position.set(0,22.0,tz); G.add(cr2);
  G.add(L_box(2.2,3.4,0.24,MATS.woodDark,0,1.7,tz+2.12)); G.add(L_box(2.8,0.25,1.2,MATS.fountainStone,0,0.12,tz+2.7));
  for(const sx of [-1,1]) for(let k=-1;k<=1;k++){ G.add(L_box(0.1,2.8,0.95,glow,sx*4.62,4.6,k*2.7)); }
  // chapel apse
  const apse=new THREE.Mesh(new THREE.CylinderGeometry(2.6,2.6,6.8,12,1,false,0,Math.PI),white); apse.rotation.y=Math.PI/2; apse.position.set(0,3.4,-4.6); apse.castShadow=true; G.add(apse);
  const apr=new THREE.Mesh(new THREE.ConeGeometry(2.9,1.7,12,1,false,0,Math.PI),roof); apr.rotation.y=Math.PI/2; apr.position.set(0,7.65,-4.6); G.add(apr);
  addColliderRectLocal(l.x,l.z,0.18,0,0,9.3,9.3); addColliderRectLocal(l.x,l.z,0.18,0,tz,4.3,4.3); addColliderCircleLocal(l.x,l.z,Math.sin(0.18)*(-4.6),Math.cos(0.18)*(-4.6),2.7,8);
}
function buildMemorial(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); scene.add(G);
  // plaza
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(8.6,8.6,0.08,28),MATS.plazaMat); pad.position.y=0.042; pad.receiveShadow=true; G.add(pad);
  const step1=L_box(9.6,0.3,4.2,MATS.stoneDark,0,0.19,0); G.add(step1); const step2=L_box(8.2,0.3,3.4,MATS.stoneGrey,0,0.49,0); G.add(step2);
  // stele wall
  G.add(L_box(5.6,4.2,0.8,MATS.stoneDark,0,2.75,0.3)); G.add(L_box(6.2,0.35,1.1,MATS.stoneGrey,0,4.95,0.3));
  // gold star + inscription plate
  const starShape=new THREE.Shape(); for(let i=0;i<10;i++){ const r=i%2?0.34:0.78, a=-Math.PI/2+i*Math.PI/5; const x=Math.cos(a)*r,y=Math.sin(a)*r; if(i===0)starShape.moveTo(x,y); else starShape.lineTo(x,y); } starShape.closePath();
  const star=new THREE.Mesh(new THREE.ExtrudeGeometry(starShape,{depth:0.14,bevelEnabled:false}),MATS.gold); star.position.set(0,3.62,0.74); G.add(star);
  const plaque=L_box(2.7,0.62,0.1,MATS.bronze,0,2.45,0.76); G.add(plaque);
  // side steles
  G.add(L_box(1.2,2.7,0.35,MATS.stoneDark,-4.0,1.6,-0.3)); G.add(L_box(1.2,2.7,0.35,MATS.stoneDark,4.0,1.6,-0.3));
  // eternal flame
  const flameMat=new THREE.MeshBasicMaterial({color:'#ff8a2b',transparent:true,opacity:.95,toneMapped:false}); const flameMat2=new THREE.MeshBasicMaterial({color:'#ffe27a',transparent:true,opacity:.95,toneMapped:false});
  const fl=new THREE.Mesh(new THREE.ConeGeometry(0.42,1.15,8),flameMat); fl.position.set(0,1.22,1.4); G.add(fl);
  const fl2=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.72,8),flameMat2); fl2.position.set(0,1.1,1.4); G.add(fl2);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(0.95,1.1,0.35,10),MATS.stoneGrey); base.position.set(0,0.84,1.4); G.add(base);
  // wreaths
  for(const sx of [-2.7,2.7]){ const wr=new THREE.Mesh(new THREE.TorusGeometry(0.62,0.2,8,18),MATS.schoolGreen); wr.position.set(sx,1.62,1.15); G.add(wr); const rb=new THREE.Mesh(new THREE.TorusGeometry(0.24,0.1,6,12),MATS.churchRoof); rb.position.set(sx+0.2,1.55,1.3); G.add(rb); }
  // benches / low bollards
  for(const sx of [-6.2,6.2]){ G.add(L_box(2.2,0.12,0.55,MATS.wood,sx,0.55,2.6)); G.add(L_box(0.15,0.5,0.5,MATS.stoneDark,sx-0.8,0.28,2.6)); G.add(L_box(0.15,0.5,0.5,MATS.stoneDark,sx+0.8,0.28,2.6)); }
  landmarkState.flames=[fl,fl2];
  addColliderRectLocal(l.x,l.z,0,0,0.2,8.2,3.5);
}
function buildFountain(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); scene.add(G);
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(9.2,9.2,0.07,32),MATS.plazaMat); pad.position.y=0.04; pad.receiveShadow=true; G.add(pad);
  const basin=new THREE.Mesh(new THREE.CylinderGeometry(5.3,5.5,0.62,36),MATS.fountainStone); basin.position.y=0.36; basin.castShadow=true; basin.receiveShadow=true; G.add(basin);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(5.25,0.22,8,36),MATS.fountainStone); rim.rotation.x=Math.PI/2; rim.position.y=0.7; G.add(rim);
  const water=new THREE.Mesh(new THREE.CylinderGeometry(4.95,4.95,0.1,36),MATS.fountainWater); water.position.y=0.68; G.add(water);
  const col=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.8,1.9,14),MATS.fountainStone); col.position.y=1.55; col.castShadow=true; G.add(col);
  const bowl=new THREE.Mesh(new THREE.CylinderGeometry(2.15,0.7,0.42,24),MATS.fountainStone); bowl.position.y=2.62; bowl.castShadow=true; G.add(bowl);
  const w2=new THREE.Mesh(new THREE.CylinderGeometry(1.9,1.9,0.07,24),MATS.fountainWater); w2.position.y=2.84; G.add(w2);
  const top=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.38,1.25,12),MATS.fountainStone); top.position.y=3.45; G.add(top);
  const jetMat=new THREE.MeshBasicMaterial({color:'#c9efff',transparent:true,opacity:.55,depthWrite:false,toneMapped:false});
  const jets=new THREE.Group(); G.add(jets);
  const j0=new THREE.Mesh(new THREE.ConeGeometry(0.16,2.4,8,1,true),jetMat); j0.position.y=4.9; jets.add(j0);
  for(let i=0;i<6;i++){ const a=i/6*TAU; const j=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.055,1.9,5),jetMat); j.position.set(Math.cos(a)*2.6,3.5,Math.sin(a)*2.6); j.rotation.z=-Math.cos(a)*0.62; j.rotation.x=Math.sin(a)*0.62; jets.add(j); }
  landmarkState.fountainJets=jets; landmarkState.fountainWater=water;
  addColliderCircleLocal(l.x,l.z,0,0,5.45,16);
}
function buildLos(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); G.rotation.y=-0.72; scene.add(G); const b=MATS.bronze;
  G.add(L_box(4.4,0.55,2.0,MATS.stoneDark,0,0.28,0)); G.add(L_box(3.9,0.14,1.5,MATS.stoneGrey,0,0.62,0));
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),b); body.scale.set(1.95,0.95,0.78); body.position.set(0,2.35,0); body.castShadow=true; G.add(body);
  const rump=new THREE.Mesh(new THREE.SphereGeometry(0.72,12,8),b); rump.position.set(-1.35,2.25,0); rump.castShadow=true; G.add(rump);
  const neck=L_box(0.62,1.55,0.58,b,1.52,3.25,0); neck.rotation.z=-0.45; G.add(neck);
  const head=L_box(0.95,0.6,0.52,b,2.18,3.85,0); head.rotation.z=-0.2; G.add(head);
  const snout=L_box(0.72,0.4,0.38,b,2.72,3.64,0); snout.rotation.z=-0.12; G.add(snout);
  for(const sz of [-0.2,0.2]){ const ear=L_mesh(new THREE.ConeGeometry(0.14,0.48,5),b,1.88,4.22,sz*1.6,0,0,0.35); G.add(ear); }
  for(const sx of [-1.25,-0.55,0.72,1.22]) for(const sz of [-0.4,0.4]){ const leg=L_mesh(new THREE.CylinderGeometry(0.11,0.15,1.55,7),b,sx,1.45,sz); leg.castShadow=true; G.add(leg); G.add(L_box(0.32,0.2,0.3,MATS.stoneDark,sx,0.72,sz)); }
  // antlers
  for(const sz of [-0.26,0.26]){ const beam=L_box(0.12,1.55,0.1,b,1.7,4.5,sz,0); beam.rotation.z=0.55; beam.rotation.x=sz*1.3; G.add(beam); const beam2=L_box(0.1,1.15,0.09,b,1.28,5.02,sz*2.4); beam2.rotation.z=-0.35; beam2.rotation.x=sz*2.0; G.add(beam2); for(let k=0;k<3;k++){ const tine=L_box(0.08,0.52,0.08,b,1.35+k*0.28,4.62+k*0.22,sz*(1.6+k*0.7)); tine.rotation.z=-0.6; tine.rotation.x=sz*1.1; G.add(tine); } }
  const tail=L_mesh(new THREE.ConeGeometry(0.16,0.55,6),b,-2.05,2.55,0,0,0,1.1); G.add(tail);
  addColliderRectLocal(l.x,l.z,-0.72,0,0,4.5,2.1);
}
function buildSobaka(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); G.rotation.y=0.4; scene.add(G); const green=new THREE.MeshStandardMaterial({color:'#6fae5a',roughness:.8});
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.2,0.08,20),MATS.plazaMat); pad.position.y=0.04; G.add(pad);
  // doghouse
  G.add(L_box(2.0,1.45,1.85,green,0,0.78,0)); G.add(L_box(1.6,1.0,0.12,MATS.archLight,0,0.62,0.96)); const arch=new THREE.Mesh(new THREE.CircleGeometry(0.48,16,0,Math.PI),MATS.archDark); arch.position.set(0,1.1,1.03); G.add(arch); G.add(L_box(0.96,0.55,0.1,MATS.archDark,0,0.82,1.02));
  const roof=makeGableRoofGroup(2.5,2.25,0.72,MATS.roof_red,green); roof.position.set(0,1.5,0); G.add(roof);
  // dog
  const beige=new THREE.MeshStandardMaterial({color:'#d8b382',roughness:.85}), brown=new THREE.MeshStandardMaterial({color:'#8a623e',roughness:.85});
  const body=L_mesh(new THREE.SphereGeometry(0.45,10,8),beige,1.45,0.62,0.35); body.scale.set(1.3,0.82,0.8); body.castShadow=true; G.add(body);
  const head2=L_mesh(new THREE.SphereGeometry(0.31,10,8),beige,2.0,0.95,0.42); head2.castShadow=true; G.add(head2);
  G.add(L_box(0.28,0.16,0.2,brown,2.25,0.86,0.45)); for(const sz of [-1,1]){ const ear=L_mesh(new THREE.ConeGeometry(0.11,0.3,5),brown,1.78,1.24,0.42+sz*0.2,0,0,sz*0.3); G.add(ear); }
  for(const [x,z] of [[1.15,-0.02],[1.15,0.72],[1.82,-0.02],[1.82,0.72]]) G.add(L_box(0.14,0.5,0.14,beige,x,0.3,z));
  const tail=L_mesh(new THREE.CylinderGeometry(0.05,0.07,0.55,6),beige,0.92,0.92,0.32,0,0,0.9); G.add(tail);
  addColliderRectLocal(l.x,l.z,0.4,0.2,0,3.0,2.9);
}
function buildMainSquare(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); scene.add(G);
  // paved plaza + decorative inner circle + compass ring
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(20,20,0.07,56),MATS.plazaMat); pad.position.y=0.035; pad.receiveShadow=true; G.add(pad);
  const inner=new THREE.Mesh(new THREE.CylinderGeometry(8.2,8.2,0.085,44),MATS.pavingDarkMat); inner.position.y=0.041; inner.receiveShadow=true; G.add(inner);
  const inlay=new THREE.Mesh(new THREE.TorusGeometry(3.35,0.09,6,44),MATS.stoneDark); inlay.rotation.x=Math.PI/2; inlay.position.y=0.087; G.add(inlay);
  const inlay2=new THREE.Mesh(new THREE.TorusGeometry(7.6,0.07,6,52),MATS.stoneGrey); inlay2.rotation.x=Math.PI/2; inlay2.position.y=0.087; G.add(inlay2);
  for(let k=0;k<8;k++){ const a=k*Math.PI/4; const ray=new THREE.Mesh(new THREE.BoxGeometry(3.9,0.025,0.15),MATS.stoneDark); ray.position.set(Math.cos(a)*5.45,0.086,Math.sin(a)*5.45); ray.rotation.y=-a; G.add(ray); }
  // flower beds
  const flowerMats=[new THREE.MeshStandardMaterial({color:'#e2574c',roughness:.8}),new THREE.MeshStandardMaterial({color:'#f6c34a',roughness:.8}),new THREE.MeshStandardMaterial({color:'#f29bb5',roughness:.8}),new THREE.MeshStandardMaterial({color:'#f4f0e4',roughness:.8}),new THREE.MeshStandardMaterial({color:'#8f64bd',roughness:.8})];
  const flowerGroup=new THREE.Group(); G.add(flowerGroup); const rnd=mulberry32(9911);
  for(const [u,v] of [[10.2,10.2],[-10.2,10.2],[10.2,-10.2],[-10.2,-10.2]]){
    const rot=(u*v>0)?0.78:-0.78; const q=localY(0,0,rot,u,v);
    G.add(L_box(4.7,0.36,2.25,MATS.fountainStone,q[0],0.2,q[1],rot)); G.add(L_box(4.25,0.1,1.8,MATS.soil,q[0],0.41,q[1],rot));
    addColliderRectLocal(l.x,l.z,rot,u,v,4.8,2.35,2.2);
    for(let i=0;i<13;i++){ const fu=(rnd()-.5)*3.7, fv=(rnd()-.5)*1.35; const w=localY(q[0],q[1],rot,fu,fv); const fl=new THREE.Mesh(new THREE.SphereGeometry(0.14+rnd()*0.07,6,5),flowerMats[Math.floor(rnd()*flowerMats.length)]); fl.position.set(w[0],0.58+rnd()*0.14,w[1]); fl.castShadow=false; flowerGroup.add(fl); const leaf=new THREE.Mesh(new THREE.ConeGeometry(0.11,0.28,5),MATS.schoolGreen); leaf.position.set(w[0],0.5,w[1]); flowerGroup.add(leaf); }
  }
  landmarkState.flowers=flowerGroup;
  // modern benches facing the centre
  for(let k=0;k<8;k++){ const a=k*Math.PI/4+Math.PI/8; const R=15.2; const u=Math.cos(a)*R, v=Math.sin(a)*R; const rot=-a-Math.PI/2;
    const B=new THREE.Group(); B.position.set(u,0,v); B.rotation.y=rot; G.add(B);
    const seat=L_box(2.25,0.1,0.58,MATS.wood,0,0.56,0); const back=L_box(2.25,0.5,0.09,MATS.wood,0,0.88,-0.29); back.rotation.x=-0.14; B.add(seat,back);
    for(const sx of [-0.82,0.82]){ B.add(L_box(0.11,0.52,0.5,MATS.stoneDark,sx,0.27,0)); B.add(L_box(0.09,0.55,0.09,MATS.metalDark,sx,0.82,-0.3)); }
    addColliderRectLocal(l.x,l.z,rot,u,v,2.3,0.72,1.5);
  }
  // welcome stele (left of the main view)
  const sx=10.6, sz=11.8; // welcome stele on the right-hand side of the opening view
  G.add(L_box(0.24,3.6,0.24,MATS.metalDark,sx-2.5,1.8,sz-0.2)); G.add(L_box(0.24,3.6,0.24,MATS.metalDark,sx+2.5,1.8,sz-0.2));
  G.add(L_box(6.6,1.85,0.22,MATS.archDark,sx,2.5,sz-0.05));
  const signTex=makeTex(1024,288,(x,W,H)=>{ const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,'#0b1420'); g.addColorStop(.5,'#12253a'); g.addColorStop(1,'#0a111b'); x.fillStyle=g; x.fillRect(0,0,W,H); x.strokeStyle='#f6b642'; x.lineWidth=7; x.strokeRect(12,12,W-24,H-24); x.fillStyle='#f6b642'; x.font='900 116px Unbounded, Arial'; x.textAlign='left'; x.textBaseline='middle'; x.fillText('КОПИЩЕ',44,132); x.fillStyle='#eef3f8'; x.font='700 33px Manrope, Arial'; x.fillText('НОВАЯ БОРОВАЯ  ·  ОСНОВАНО В 1797 ГОДУ',48,225); x.fillStyle='#63d6cf'; x.beginPath(); x.arc(930,128,46,0,TAU); x.fill(); x.fillStyle='#0b1420'; x.font='900 56px Unbounded, Arial'; x.textAlign='center'; x.fillText('К',930,132); });
  const signMat=new THREE.MeshBasicMaterial({map:signTex,toneMapped:false}); const sign=new THREE.Mesh(new THREE.PlaneGeometry(6.4,1.8),signMat); sign.position.set(sx,2.5,sz+0.075); G.add(sign);
  const signLamp=MATS.lampHead.clone(); G.add(L_box(6.2,0.06,0.3,signLamp,sx,3.58,sz+0.2));
  addColliderRectLocal(l.x,l.z,0,sx,sz,6.8,0.55,3.6);
  // tall modern lamp bollards
  for(let k=0;k<4;k++){ const a=k*Math.PI/2+Math.PI/4; const u=Math.cos(a)*13.1, v=Math.sin(a)*13.1; G.add(L_box(0.13,3.5,0.13,MATS.lampPole,u,1.75,v)); G.add(L_box(0.34,0.42,0.34,MATS.lampHead,u,3.52,v)); }
}
function buildPropeller(l){
  const G=new THREE.Group(); G.position.set(l.x,0,l.z); scene.add(G);
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(5.8,5.8,0.1,24),MATS.playMulti); pad.position.y=0.042; pad.receiveShadow=true; G.add(pad);
  G.add(L_box(1.35,0.5,1.35,MATS.stoneDark,0,0.3,0)); G.add(L_mesh(new THREE.CylinderGeometry(0.16,0.24,4.6,10),MATS.metalGrey,0,2.8,0));
  const hub=L_mesh(new THREE.SphereGeometry(0.38,12,8),MATS.toyYellow,0,5.15,0); G.add(hub);
  const prop=new THREE.Group(); prop.position.set(0,5.15,0.08); G.add(prop);
  for(let i=0;i<3;i++){ const blade=L_box(0.34,2.25,0.08,i%2?MATS.toyRed:MATS.archLight,0,0,0); blade.geometry.translate(0,1.25,0); blade.rotation.z=i*TAU/3; prop.add(blade); }
  landmarkState.propeller=prop;
  // small climbing plane + slide
  const plane=new THREE.Group(); plane.position.set(2.8,0.2,-1.4); plane.rotation.y=0.6; G.add(plane);
  plane.add(L_box(4.0,0.28,0.9,MATS.toyYellow,0,1.2,0)); plane.add(L_box(1.2,0.95,0.9,MATS.toyBlue,-0.4,1.75,0)); plane.add(L_box(1.6,0.16,2.7,MATS.toyRed,0.3,1.25,0)); plane.add(L_box(1.0,0.9,0.12,MATS.toyBlue,-1.8,1.75,0));
  const slide=L_box(0.85,0.1,3.3,MATS.toyRed,-2.8,0.95,2.2); slide.rotation.x=-0.55; slide.rotation.y=0.5; G.add(slide);
  addColliderCircleLocal(l.x,l.z,0,0,0.9,8);
}
function buildMural(l, variant){
  const bid=nearestBuildingFastForMural(l.x,l.z); if(bid<0) return; const b=W.buildings[bid]; const pts=b.p; const sgn=signedArea2(pts)>0?-1:1;
  let best=1e9,bi=0,bt=0; for(let i=0;i<pts.length;i++){ const a=pts[i], c=pts[(i+1)%pts.length]; const dx=c[0]-a[0],dz=c[1]-a[1],l2=dx*dx+dz*dz; let t=l2?((l.x-a[0])*dx+(l.z-a[1])*dz)/l2:0; t=clamp(t,0.25,0.75); const qx=a[0]+dx*t, qz=a[1]+dz*t; const d=Math.hypot(qx-l.x,qz-l.z); if(d<best){best=d;bi=i;bt=t;} }
  const A=pts[bi], C=pts[(bi+1)%pts.length]; const dx=C[0]-A[0],dz=C[1]-A[1],L=Math.hypot(dx,dz); if(L<7) return;
  let nx=-dz/L*sgn,nz=dx/L*sgn; if((A[0]+dx*bt-b.c[0])*nx+(A[1]+dz*bt-b.c[1])*nz<0){nx=-nx;nz=-nz;}
  const w=Math.min(8.5,L*0.62), h=Math.min(10.5, Math.max(3.2,b.h-3.2)); const baseY=Math.max(2.2, Math.min(b.h-h-0.6, b.h*0.42-h/2+2.5));
  const tex=makeMuralTexture(variant); const mat=new THREE.MeshStandardMaterial({map:tex,roughness:.9,metalness:0}); const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
  const qx=A[0]+dx*bt+nx*0.14, qz=A[1]+dz*bt+nz*0.14; mesh.position.set(qx, baseY+h/2, qz); mesh.rotation.y=Math.atan2(nx,nz); mesh.matrixAutoUpdate=false; mesh.updateMatrix(); scene.add(mesh);
}
function nearestBuildingFastForMural(x,z){ if(pointInBuildingFast(x,z,0)>=0) return pointInBuildingFast(x,z,4); let best=-1,bd=32; for(const i of nearbyBuildingsFast(x,z,40)){ const b=W.buildings[i]; if(b.k==='house'||b.k==='shed'||b.k==='garage'||b.k==='canopy'||b.k==='church') continue; const d=Math.hypot(b.c[0]-x,b.c[1]-z); if(d<bd){bd=d;best=i;} } return best; }
function makeMuralTexture(variant){
  const S=512; return makeTex(S,S,(x,W,H)=>{
    if(variant==='vitruvian'){
      x.fillStyle='#d9c7a3'; x.fillRect(0,0,W,H); const r=mulberry32(55); for(let i=0;i<2600;i++){ x.fillStyle=`rgba(${90+r()*50},${70+r()*40},${40+r()*30},${0.03+r()*0.08})`; x.fillRect(r()*W,r()*H,2+r()*4,1+r()*2); }
      x.strokeStyle='#5a402a'; x.lineWidth=5; x.beginPath(); x.arc(256,238,176,0,TAU); x.stroke(); x.strokeRect(116,96,280,280);
      x.lineWidth=9; x.lineCap='round'; x.strokeStyle='#4a3523';
      const cx=256, cy=180; x.fillStyle='#4a3523'; x.beginPath(); x.arc(cx,cy,27,0,TAU); x.fill();
      x.beginPath(); x.moveTo(cx,208); x.lineTo(cx,318); x.stroke();
      const limbs=[[-1,0],[1,1],[-0.75,1.15],[0.75,-0.1],[-0.8,0.55],[0.8,0.55]];
      for(const [a,b] of limbs){ x.beginPath(); x.moveTo(cx,232); x.lineTo(cx+a*185, 136-b*245); x.moveTo(cx+a*150, 188-b*150); x.lineTo(cx+a*196, 128-b*240); x.stroke(); }
      x.beginPath(); for(const [a] of [[-1],[1],[-0.55],[0.55]]){ x.moveTo(cx,316); x.lineTo(cx+a*115, 326); x.lineTo(cx+a*(a<0?140:92), 470); x.stroke(); }
      x.fillStyle='#4a3523'; x.font='700 34px Unbounded, Arial'; x.textAlign='center'; x.fillText('VITRUVIAN', 256, 62);
    } else {
      const g=x.createLinearGradient(0,0,512,512); g.addColorStop(0,'#17324d'); g.addColorStop(.5,'#2b7a8c'); g.addColorStop(1,'#e07b43'); x.fillStyle=g; x.fillRect(0,0,W,H);
      const r=mulberry32(77); for(let i=0;i<26;i++){ x.fillStyle=['#f4b642','#e6583e','#49b8ae','#f2e8d5','#7ac0e0','#243b55'][i%6]; x.globalAlpha=.9; x.beginPath(); x.moveTo(r()*512,r()*512); x.lineTo(r()*512,r()*512); x.lineTo(r()*512,r()*512); x.closePath(); x.fill(); } x.globalAlpha=1;
      x.fillStyle='#f7f1e4'; x.font='900 76px Unbounded, Arial'; x.textAlign='center'; x.fillText('НБ', 256, 292); x.font='700 24px Manrope, Arial'; x.fillText('НОВАЯ БОРОВАЯ', 256, 342);
    }
  });
}
function buildLandmarksAndExtras(){
  const byId={}; for(const p of W.pois) if(p.landmark) byId[p.id]=p;
  propSpot=[byId.propeller?.x??-253, byId.propeller?.z??-414];
  for(const l of W.pois){
    if(!l.landmark) continue;
    switch(l.sub){
      case 'square': buildMainSquare(l); break;
      case 'church_catholic': buildKostel(l); break;
      case 'church_orthodox': buildOrthodox(l); break;
      case 'memorial': buildMemorial(l); break;
      case 'fountain': buildFountain(l); break;
      case 'sculpture': if(l.id==='los') buildLos(l); else buildSobaka(l); break;
      case 'playground': buildPropeller(l); break;
      case 'mural': buildMural(l, l.id==='vitruvian'?'vitruvian':'nebo'); break;
      case 'airfield': buildAirfield(l); break;
      default: break;
    }
  }
  buildAllArtworks();
  initHolidayDecor();
}

// ---------- mission marker & collectibles ----------
function buildMarkersAndCollectibles(){
  missionMarker=new THREE.Group(); scene.add(missionMarker);
  const ring=new THREE.Mesh(new THREE.RingGeometry(2.0,2.45,40),MATS.markerGold); ring.rotation.x=-Math.PI/2; ring.position.y=0.12; missionMarker.add(ring);
  const ring2=new THREE.Mesh(new THREE.RingGeometry(2.8,2.92,40),MATS.markerRing); ring2.rotation.x=-Math.PI/2; ring2.position.y=0.11; missionMarker.add(ring2);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(0.55,1.7,15,28,1,true),MATS.markerBeam); beam.position.y=7.5; beam.renderOrder=4; missionMarker.add(beam);
  const diamond=new THREE.Mesh(new THREE.OctahedronGeometry(0.62,0),MATS.markerGold); diamond.position.y=3.6; missionMarker.add(diamond);
  missionMarker.userData={ring,ring2,beam,diamond};
  // paper plane geometry
  const pg=new THREE.BufferGeometry();
  const v=new Float32Array([
    0,0,0.75, 0,0,-0.55, -0.95,0.12,-0.45,   0,0,0.75, -0.95,0.12,-0.45, 0,0,-0.15,
    0,0,0.75, 0,0,-0.15, 0.95,0.12,-0.45,   0,0,0.75, 0.95,0.12,-0.45, 0,0,-0.55,
    0,0,0.65, 0,0,-0.12, 0,-0.34,-0.42
  ]);
  pg.setAttribute('position',new THREE.BufferAttribute(v,3)); pg.computeVertexNormals();
  for(const c of W.collectibles){
    const m=new THREE.Mesh(pg,MATS.paperPlane); m.position.set(c.x,1.45,c.z); m.scale.setScalar(0.95); m.castShadow=true; scene.add(m);
    collectibleMeshes.push({data:c,mesh:m,collected:false,baseY:1.45});
  }
}

// main world build orchestration
function buildStaticWorld(){
  ensurePlayMats(); initFastBuildingGrid(); initRoadLookup();
  setLoading(24,'Ландшафт, вода и спортивные площадки'); buildGroundAndLand();
  setLoading(35,'Улицы, разметка, переходы и фонари'); buildRoads();
  setLoading(48,'Дома, балконы, вывески и частный сектор'); for(const b of W.buildings) buildOneBuilding(b);
  buildSigns(); buildYards();
  setLoading(63,'Костёл, церковь, мемориал, фонтаны и муралы'); buildLandmarksAndExtras();
  setLoading(72,'Деревья и сезонные краски'); buildTrees();
  buildMarkersAndCollectibles();
  finalizeChunks();
}
