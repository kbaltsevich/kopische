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
// ============================================================================
//  LEGO x Minecraft building kit: chunky plastic bricks, roof studs, entrances,
//  pixel door numbers, toy fences, parking podiums and "P" signs.
// ============================================================================
const _legoMats={};
function legoColorMat(hex, rough=0.52, metal=0.04){
  const key='lego_'+String(hex).replace('#','')+'_'+rough;
  if(!_legoMats[key]){ const m=new THREE.MeshStandardMaterial({color:hex,roughness:rough,metalness:metal}); m.name=key; MATS[key]=m; _legoMats[key]=m; }
  return key;
}
function ensureLegoMats(){
  const pal={legoWhite:'#f3f1ea',legoBlack:'#262a2e',legoRed:'#c8372e',legoBlue:'#2e6db4',legoYellow:'#f2c230',legoGreen:'#3d9558',legoOrange:'#e6782b',legoGrey:'#8d939a',legoDarkGrey:'#4c525a',legoLightGrey:'#c9cdd1',legoConcrete:'#b4b8bb',legoGlass:'#223445',legoPurple:'#6a2d8f',legoAsphalt:'#3d4349',legoBrickRed:'#a44a39',legoCream:'#ece4d2',legoFenceGreen:'#3f7c5a'};
  for(const [k,c] of Object.entries(pal)){ const key=legoColorMat(c, k==='legoGlass'?0.25:0.52, k==='legoGlass'?0.15:0.04); MATS[k]=_legoMats[key]; }
}
const DIGIT_PIXELS={1:[[1,1,0],[0,1,0],[0,1,0],[0,1,0],[1,1,1]],2:[[1,1,1],[0,0,1],[1,1,1],[1,0,0],[1,1,1]],3:[[1,1,1],[0,0,1],[1,1,1],[0,0,1],[1,1,1]],4:[[1,0,1],[1,0,1],[1,1,1],[0,0,1],[0,0,1]],5:[[1,1,1],[1,0,0],[1,1,1],[0,0,1],[1,1,1]],6:[[1,1,1],[1,0,0],[1,1,1],[1,0,1],[1,1,1]]};
let LEGO_ENTRANCE_TOTAL=0;
// Pixel entrance-number plaques: one crisp 32x24 canvas texture per digit (1-6) instead of dozens of boxes.
const _digitMats={};
function legoDigitMat(d){
  if(_digitMats[d]) return _digitMats[d];
  const bits=DIGIT_PIXELS[d]||DIGIT_PIXELS[1], c=document.createElement('canvas'); c.width=32; c.height=24; const x=c.getContext('2d');
  x.fillStyle='#f3f1ea'; x.fillRect(0,0,32,24); x.fillStyle='#c3c7cc'; x.fillRect(0,0,32,1); x.fillRect(0,23,32,1); x.fillRect(0,0,1,24); x.fillRect(31,0,1,24);
  x.fillStyle='#2a2f36'; const px=4, x0=10, y0=2;
  for(let r=0;r<5;r++) for(let cc=0;cc<3;cc++) if(bits[r][cc]) x.fillRect(x0+cc*px, y0+r*px, px, px);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.magFilter=THREE.NearestFilter; tex.minFilter=THREE.LinearMipmapLinearFilter; tex.anisotropy=4;
  const mat=new THREE.MeshStandardMaterial({map:tex,roughness:0.55,metalness:0.02}); mat.name='legoDigit'+d; MATS[mat.name]=mat; _digitMats[d]=mat; return mat;
}
function themeAccent(theme, kind){
  if(PANEL_PALETTES[theme]) return PANEL_PALETTES[theme][1];
  const spec=STYLE_SPECS[theme]; if(spec&&spec.accent) return spec.accent; if(spec&&spec.wall&&(kind==='school'||kind==='kindergarten')) return spec.wall; return '#e6782b';
}
// Chunky LEGO entrance portals on the street-facing facade: brick door, accent frame, awning, step and pixel number.
function addLegoEntrances(b, pts, ob, fh, theme){
  if(!['apartment','school','kindergarten','clinic','hospital','lowrise','retail','commercial'].includes(b.k)) return;
  const road=nearestRoadPointForBuilding(b); if(!road) return;
  const ca=Math.cos(ob.a), sa=Math.sin(ob.a); const Wp=(u,v)=>[ob.x+u*ca-v*sa, ob.z+u*sa+v*ca];
  const du=(road.x-ob.x)*ca+(road.z-ob.z)*sa, dv=-(road.x-ob.x)*sa+(road.z-ob.z)*ca;
  const sideU=Math.abs(du)/ob.hw >= Math.abs(dv)/ob.hd; const sgn=sideU?(du>=0?1:-1):(dv>=0?1:-1);
  const len=(sideU?ob.hd:ob.hw)*2;
  let n=1; if(b.k==='apartment') n=Math.max(1,Math.min(6,Math.round(len/24))); else n=Math.max(1,Math.min(4,Math.round(len/20)));
  if(b.k==='lowrise'||b.k==='retail'||b.k==='commercial') n=Math.min(n,2);
  const accMat=legoColorMat(themeAccent(theme,b.k),0.46,0.05);
  const portal=1.9;
  // wall frame: n = outward wall normal, t = tangent along the wall (right-handed so t x up = n), ang = addBox yaw with local +x = t, local +z = n
  const nx=sideU?ca*sgn:-sa*sgn, nz=sideU?sa*sgn:ca*sgn, tx=nz, tz=-nx, ang=Math.atan2(nx,nz);
  for(let i=0;i<n;i++){
    const s=n===1?0:(-len/2 + len*(i+0.5)/n); const P=sideU?Wp(sgn*(ob.hw+0.03), s):Wp(s, sgn*(ob.hd+0.03));
    // alt = offset along the wall from the entrance axis, off = offset outward from the wall, sx = width, sy = height, sz = depth
    const put=(mat, alt, y, off, sx, sy, sz)=>{ addBox(mat, P[0]+tx*alt+nx*off, y, P[1]+tz*alt+nz*off, sx, sy, sz, ang, 1.5); };
    // dark glass door
    put('legoGlass', 0, 1.12, 0.055, portal-0.5, 2.2, 0.14);
    // accent brick jambs + header
    put(accMat, -(portal/2), 1.3, 0.15, 0.2, 2.56, 0.3);
    put(accMat, (portal/2), 1.3, 0.15, 0.2, 2.56, 0.3);
    put(accMat, 0, 2.64, 0.15, portal+0.5, 0.24, 0.3);
    // awning: accent top plate + white underside
    put(accMat, 0, 2.83, 0.55, portal+0.7, 0.15, 1.2);
    put('legoWhite', 0, 2.745, 0.55, portal+0.5, 0.07, 1.0);
    // step and pixel-number plaque on the awning fascia (front face of the awning is at off 1.15)
    put('legoLightGrey', 0, 0.07, 0.55, portal+0.55, 0.14, 1.1);
    put('legoWhite', 0, 2.86, 1.19, 0.5, 0.32, 0.08);
    LEGO_ENTRANCE_TOTAL++;
    // single textured pixel-number quad on the outer face of the white plate (2 triangles instead of 15 boxes)
    { const d=Math.min(6,i+1), mat=legoDigitMat(d).name; const cx=P[0]+nx*1.233, cz=P[1]+nz*1.233, cy=2.86, hw=0.245, hh=0.155;
      const a=[cx-tx*hw,cy-hh,cz-tz*hw], bb=[cx+tx*hw,cy-hh,cz+tz*hw], cc=[cx+tx*hw,cy+hh,cz+tz*hw], dd=[cx-tx*hw,cy+hh,cz-tz*hw];
      addQuadN(mat, a,bb,cc,dd, [0,0],[1,0],[1,1],[0,1], [nx,0,nz], cx, cz); }
  }
}
// Colourful LEGO corner bricks + chunky base plate at the foot of the building.
function addLegoTrim(b, ob, theme){
  if(!['apartment','commercial','school','kindergarten','clinic','hospital','retail'].includes(b.k)) return;
  const ca=Math.cos(ob.a), sa=Math.sin(ob.a), rot=-ob.a; const Wp=(u,v)=>[ob.x+u*ca-v*sa, ob.z+u*sa+v*ca];
  const accentHex=themeAccent(theme,b.k); const acc=legoColorMat(accentHex,0.46,0.05);
  if(b.k==='apartment'||b.k==='commercial'){
    for(const su of [-1,1]) for(const sv of [-1,1]){ const q=Wp(su*(ob.hw-0.04), sv*(ob.hd-0.04)); addBox(acc, q[0], b.h/2, q[1], 0.42, b.h, 0.42, rot, 1.6); }
  }
  const beltMat=(b.k==='school'||b.k==='kindergarten')?acc:'legoLightGrey'; const bh=0.34, bo=0.12;
  for(const sv of [-1,1]){ const q=Wp(0, sv*(ob.hd+bo/2)); addBox(beltMat, q[0], bh/2, q[1], 2*ob.hw+0.62, bh, bo, rot, 2.0); }
  for(const su of [-1,1]){ const q=Wp(su*(ob.hw+bo/2), 0); addBox(beltMat, q[0], bh/2, q[1], bo, bh, 2*ob.hd+0.62, rot, 2.0); }
}
// LEGO studs on roofs: rows of chunky square studs on flat roofs and on the ridge of gable roofs.
const LEGO_STUD_CAP=9000;
let LEGO_STUD_TOTAL=0;
function addLegoRoofStuds(b, ob){
  if(LEGO_STUD_TOTAL>=LEGO_STUD_CAP) return; if(b.k==='canopy'||b.k==='church'||b.k==='industrial'||b.k==='parking') return;
  const ca=Math.cos(ob.a), sa=Math.sin(ob.a), rot=-ob.a; const Wp=(u,v)=>[ob.x+u*ca-v*sa, ob.z+u*sa+v*ca];
  let mat; if(b.rc&&MATS[b.rc]) mat=b.rc; else if(typeof b.rc==='string'&&b.rc[0]==='#') mat=legoColorMat(b.rc,0.62,0.02); else mat='roofFlat';
  const put=(u,v,y)=>{ const q=Wp(u,v); addBox(mat, q[0], y, q[1], 0.36, 0.11, 0.36, rot, 1.2); LEGO_STUD_TOTAL++; };
  if(b.roof==='gable'){
    const rise=clamp(Math.min(ob.hw,ob.hd)*0.64,1.0,4.5), ridge=b.h+rise+0.13; const n=Math.max(2,Math.min(6,Math.floor(ob.hw*2/1.7)));
    for(let i=0;i<n&&LEGO_STUD_TOTAL<LEGO_STUD_CAP;i++){ const u=-ob.hw*0.62+1.24*ob.hw*(n===1?0.5:i/(n-1)); put(u,0,ridge); }
    return;
  }
  const top=b.h+0.15; let sp=1.95, inset=0.95, maxN=28;
  if(b.k==='apartment'||b.k==='commercial'){ sp=Math.max(3.1,Math.min(ob.hw,ob.hd)*0.62); inset=1.35; maxN=8; }
  else if(['lowrise','school','kindergarten','retail','hospital','clinic','sports','townhouse'].includes(b.k)){ sp=2.6; inset=1.15; maxN=18; }
  const hu=Math.max(0,ob.hw-inset), hv=Math.max(0,ob.hd-inset); const nu=Math.floor((hu*2)/sp)+1, nv=Math.floor((hv*2)/sp)+1; if(nu*nv<1) return;
  const stepU=nu>1?(hu*2)/(nu-1):0, stepV=nv>1?(hv*2)/(nv-1):0; let cnt=0;
  for(let iu=0;iu<nu&&cnt<maxN;iu++) for(let iv=0;iv<nv&&cnt<maxN;iv++){ if(LEGO_STUD_TOTAL>=LEGO_STUD_CAP) return; put(-hu+iu*stepU, -hv+iv*stepV, top); cnt++; }
}
let _pSignMats={};
function parkingSignMat(label){
  const key=label||'P'; if(_pSignMats[key]) return _pSignMats[key];
  const c=document.createElement('canvas'); c.width=256; c.height=320; const x=c.getContext('2d');
  x.fillStyle='#1560c4'; x.fillRect(0,0,256,320); x.strokeStyle='#f4f7fb'; x.lineWidth=14; x.strokeRect(10,10,236,300);
  x.fillStyle='#fff'; x.font='900 176px Unbounded, Arial'; x.textAlign='center'; x.textBaseline='middle'; x.fillText('P',128,128);
  x.font='800 24px Manrope, Arial'; x.fillText(label||'ПАРКОВКА',128,268);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,toneMapped:false}); _pSignMats[key]=mat; return mat;
}
function addPSignAt(x,z,yaw,label,w=1.45,h=1.8,gy=null){
  const G=new THREE.Group(); G.position.set(x, gy!=null?gy:terrainElev(x,z), z); G.rotation.y=yaw; scene.add(G);
  const cy=2.2+h/2-0.25;
  const board=new THREE.Mesh(new THREE.PlaneGeometry(w,h),parkingSignMat(label)); board.position.set(0,cy,0.055); G.add(board);
  const back=new THREE.Mesh(new THREE.BoxGeometry(w+0.12,h+0.12,0.08),MATS.legoDarkGrey||MATS.metalDark); back.position.set(0,cy,-0.01); G.add(back);
  const pole=new THREE.Mesh(new THREE.BoxGeometry(0.12,2.25,0.12),MATS.legoGrey||MATS.metalGrey); pole.position.y=1.12; G.add(pole);
  const base=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.12,0.62),MATS.legoConcrete||MATS.stoneGrey); base.position.y=0.06; G.add(base);
  addColliderCircleLocal(x,z,0,0,0.3,6,3.8);
  return G;
}

function buildOneBuilding(b){
  if(b.k==='church') return; // custom landmarks
  ensureLegoMats();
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
  if(!b.parkingPodium){ addLegoTrim(b, ob, theme); addLegoEntrances(b, pts, ob, fh, theme); }
  addLegoRoofStuds(b, ob);
  // house / townhouse door
  if(b.k==='house'||b.k==='townhouse'){
    const spec=STYLE_SPECS[theme]||{}; const doorMat=spec.door==='#22262b'||spec.pat==='wood'||hashStr('d'+b.id)%2 ? (hashStr('dd'+b.id)%3===0?'doorRed':'doorWood') : 'doorDark';
    addBuildingDoor(b, pts, ob, doorMat);
  }
  // balconies (the Lopatina 17 facade is kept clean: its ground floor hosts the house church entrance, icon and sign)
  if(panel && b.accent && b.f>=5 && b.k==='apartment' && !(b.addr||'').includes('Лопатина, 17')) addBalconies(b, pts, fh, ob);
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
  ensureLegoMats();
  const cats=new Set(['cafe','shop','pharmacy','bank','post','clinic','sport','school']);
  const perB={}; let count=0;
  const palette={cafe:['#2c2118','#f4c56a','☕'],shop:['#173a2c','#f1f5ec','🛒'],pharmacy:['#f3f7f3','#2e8b57','✚'],bank:['#142c4a','#f2d17a','◎'],post:['#1c4f94','#ffffff','✉'],clinic:['#eef6f6','#277e86','✚'],sport:['#1a2b3d','#8fe3d9','▲'],school:['#173a6e','#ffd766','Ш'],kg:['#f6c544','#1f6f8b','☺']};
  const brandPal=(nm,cat)=>{ const s=nm.toLowerCase();
    if(/wildberries/.test(s)) return ['#481173','#ffffff','W'];
    if(/соседи/.test(s)) return ['#1c7a45','#ffffff','С'];
    if(/гиппо|gippo/.test(s)) return ['#d9422b','#ffffff','Г'];
    if(/prosta kava/.test(s)) return ['#1f3d33','#f0dfbd','☕'];
    if(/пауза/.test(s)) return ['#2a211c','#f2c078','☕'];
    if(/хлебсоль/.test(s)) return ['#5b3a24','#f4e6c8','Х'];
    if(/беларусбанк/.test(s)) return ['#1f7a4d','#ffffff','Б'];
    if(/детский сад|диносад/.test(s)) return palette.kg;
    if(/школа/.test(s)) return palette.school;
    return palette[cat]||['#1d2530','#fff','•'];
  };
  // Yandex Maps (browser check 01.01.2027): official names of schools and kindergartens on their real buildings
  const instByAddr={
    'Городецкая улица, 14':['Средняя школа № 197','school'],
    'улица Гинтовта, 22':['Средняя школа № 202','school'],
    'улица Лопатина, 20':['Детский сад','kg'],
    'улица Артёма Микояна, 1А':['Детский сад № 2 «Жёлтый жираф»','kg'],
    'улица Амелии Эрхарт, 3':['Детский сад № 4','kg'],
    'улица Михаила Миля, 1':['Детский сад № 3 «Космос»','kg'],
    'улица Амелии Эрхарт, 4':['Детский сад № 5 «Диносад»','kg']
  };
  const catOf=p=>p.cat==='school' ? (/сад|диносад/i.test(p.name)?'kg':'school') : p.cat;
  const inBounds=(x,z)=>x>PLAY.minX+40&&x<PLAY.maxX-40&&z>PLAY.minZ+40&&z<PLAY.maxZ-40;
  const cands=[];
  for(const p of W.pois){ if(p.landmark||p.bid<0||!inBounds(p.x,p.z)) continue; const k=catOf(p); if(!cats.has(p.cat)&&k!=='kg') continue; cands.push({...p,_cat:k}); }
  for(const b of W.buildings){ if(b.k!=='school'&&b.k!=='kindergarten') continue; const m=instByAddr[b.addr]; if(m) cands.push({id:'inst_'+b.id,name:m[0],cat:m[1],_cat:m[1],x:b.c[0],z:b.c[1],bid:b.id,prio:22}); }
  // Средняя школа № 1 (Авиационная, 2) — nearest school building to the school landmark
  { let best=-1,bd=140; for(let i=0;i<W.buildings.length;i++){ const b=W.buildings[i]; if(b.k!=='school') continue; const d=Math.hypot(b.c[0]-267,b.c[1]-342); if(d<bd){bd=d;best=i;} }
    if(best>=0){ const b=W.buildings[best]; cands.push({id:'inst_school1',name:'Средняя школа № 1',cat:'school',_cat:'school',x:b.c[0],z:b.c[1],bid:b.id,prio:22}); } }
  cands.sort((a,b)=>(b.prio||0)-(a.prio||0));
  const seenInst=new Set();
  for(const p of cands){
    if(count>=200) break; const b=W.buildings[p.bid]; if(!b||b.k==='church') continue;
    if(perB[b.id]>=5) continue;
    const podium=!!b.parkingPodium;
    const pts=b.p; let area2=signedArea2(pts); let sgn=area2>0?-1:1; // for clockwise (neg) outward = (-dz,dx)
    // choose nearest point on any edge to POI (for synthetic school signs avoid duplicates on the same building/name)
    let best=1e9, bi=0, bt=0;
    for(let i=0;i<pts.length;i++){ const a=pts[i], c=pts[(i+1)%pts.length]; const dx=c[0]-a[0], dz=c[1]-a[1], l2=dx*dx+dz*dz; let t=l2?((p.x-a[0])*dx+(p.z-a[1])*dz)/l2:0; if(String(p.id).startsWith('inst_')&&p.cat!=='kg'&&p.x===b.c[0]) t=0.5; t=clamp(t,0.12,0.88); const qx=a[0]+dx*t, qz=a[1]+dz*t; const d=Math.hypot(qx-p.x,qz-p.z); if(d<best){best=d;bi=i;bt=t;} }
    const A=pts[bi], C=pts[(bi+1)%pts.length]; const dx=C[0]-A[0], dz=C[1]-A[1], L=Math.hypot(dx,dz); if(L<4.0) continue;
    let nx=-dz/L*sgn, nz=dx/L*sgn; // outward
    if((A[0]+dx*bt-b.c[0])*nx+(A[1]+dz*bt-b.c[1])*nz < 0){ nx=-nx; nz=-nz; }
    const nm=p.name.replace(/[«»"]/g,'').trim(); const key=b.id+'|'+nm; if(seenInst.has(key)) continue; seenInst.add(key);
    // Signs of the residential tower Подгорная 21В sit on the outer parking podium fascia (Yandex panorama / photos)
    const offN=podium?4.98:0.11; const qx=A[0]+dx*bt+nx*offN, qz=A[1]+dz*bt+nz*offN;
    let y = Math.min(b.h-0.9, Math.max(2.55, (b.k==='apartment'?2.62:(b.fh||3.2)*0.86)));
    if(podium) y=6.85; else if(b.k==='school'||b.k==='kindergarten') y=Math.min(b.h-0.8,3.9);
    const sw=podium?clamp(nm.length*0.27+1.2,2.6,6.4):clamp(nm.length*0.215+1.0, 2.2, 5.2), sh=podium?0.88:0.72;
    const tex=makeSignTexture(nm,p._cat,brandPal(nm,p._cat));
    const mat=new THREE.MeshBasicMaterial({map:tex, toneMapped:false, fog:true}); mat.name='sign_'+p.id;
    const geo=new THREE.PlaneGeometry(sw,sh);
    const mesh=new THREE.Mesh(geo,mat); mesh.position.set(qx,terrainElev(qx,qz)+y,qz); mesh.rotation.y=Math.atan2(nx,nz);
    // chunky LEGO backing plate for the sign
    const back=new THREE.Mesh(new THREE.BoxGeometry(sw+0.14,sh+0.14,0.08),MATS.legoDarkGrey||MATS.metalDark); back.position.set(qx,terrainElev(qx,qz)+y,qz); back.rotation.y=Math.atan2(nx,nz); back.translateZ(-0.045); back.matrixAutoUpdate=false; back.updateMatrix(); scene.add(back);
    mesh.matrixAutoUpdate=false; mesh.updateMatrix(); mesh.renderOrder=2;
    scene.add(mesh); signMeshes.push(mesh);
    perB[b.id]=(perB[b.id]||0)+1; count++;
  }
  window.__signCount=count;
}
function makeSignTexture(text, cat, pal){
  const c=document.createElement('canvas'); c.width=512; c.height=96; const x=c.getContext('2d');
  x.fillStyle=pal[0]; x.fillRect(0,0,512,96);
  const g=x.createLinearGradient(0,0,0,96); g.addColorStop(0,'rgba(255,255,255,.12)'); g.addColorStop(.5,'rgba(255,255,255,0)'); g.addColorStop(1,'rgba(0,0,0,.2)'); x.fillStyle=g; x.fillRect(0,0,512,96);
  x.strokeStyle=pal[1]; x.globalAlpha=.75; x.lineWidth=4; x.strokeRect(5,5,502,86); x.globalAlpha=1;
  // icon
  x.fillStyle=pal[1]; x.font='700 46px Manrope, Arial'; x.textBaseline='middle'; x.textAlign='center'; x.fillText(pal[2]||'•', 48, 50);
  x.fillStyle=pal[1]; x.font='800 46px Manrope, Arial'; x.textAlign='left'; let fs=46; x.font=`800 ${fs}px Manrope, Arial`;
  while(x.measureText(text).width>398 && fs>20){ fs-=2; x.font=`800 ${fs}px Manrope, Arial`; }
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
  // voxel / LEGO trees: cubic leaf blocks and 4-sided low-poly conifer pyramids (Minecraft-like silhouettes)
  const blobGeo=new THREE.BoxGeometry(1.35,1.3,1.35), blobGeoLo=new THREE.BoxGeometry(1.1,1.1,1.1); const coneGeo=new THREE.ConeGeometry(1,1,4); coneGeo.translate(0,0.5,0);
  const trunkMat=new THREE.MeshStandardMaterial({color:'#5b4a3a',roughness:.95});
  const leafMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.88,metalness:0,flatShading:true});
  const conMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9,metalness:0,flatShading:true});
  const snowMat=new THREE.MeshStandardMaterial({color:'#eef4fa',roughness:.92,metalness:0,flatShading:true});
  const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,list.length); trunks.castShadow=true; trunks.receiveShadow=true;
  const decLayers=[0,1,2].map((l)=>{ const m=new THREE.InstancedMesh(l===0?blobGeo:blobGeoLo,leafMat,dec.length); m.castShadow=true; m.receiveShadow=false; return m; });
  const conLayers=[0,1].map(()=>{ const m=new THREE.InstancedMesh(coneGeo,conMat,con.length); m.castShadow=true; m.receiveShadow=false; return m; });
  const snowDec=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),snowMat,dec.length); snowDec.castShadow=false; snowDec.visible=false;
  const snowCon=new THREE.InstancedMesh(coneGeo,snowMat,con.length); snowCon.castShadow=false; snowCon.visible=false;
  const dummy=new THREE.Object3D();
  const hash=hashStr;
  // trunks + deciduous
  dec.forEach((ti,di)=>{ const [x,z,type,sc]=list[ti]; const hsh=hash('t'+ti); const isBlossom=type==='blossom'; const gy=terrainElev(x,z);
    addColliderCircleLocal(x,z,0,0,0.34*Math.max(0.8,sc),6,5.2); // solid trunk
    const H=(isBlossom?4.6:5.4)*sc; const yaw=(hsh%360)*DEG;
    dummy.position.set(x,gy,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(0.95*sc,H*0.62,0.95*sc); dummy.updateMatrix(); trunks.setMatrixAt(ti,dummy.matrix);
    // canopy blobs
    const centers=[[0,H*0.78,0, 1.95*sc, 1.55*sc, 1.9*sc],[0.95*sc,H*0.66,0.35*sc, 1.35*sc,1.15*sc,1.35*sc],[-0.85*sc,H*0.7,-0.45*sc, 1.4*sc,1.2*sc,1.4*sc]];
    for(let l=0;l<3;l++){ const [ox,oy,oz,sx,sy,sz]=centers[l]; const a=yaw+l*1.7; dummy.position.set(x+ox*Math.cos(yaw)-oz*Math.sin(yaw),gy+oy,z+ox*Math.sin(yaw)+oz*Math.cos(yaw)); dummy.rotation.set(0.2*l,a,0.15*l); dummy.scale.set(sx,sy,sz); dummy.updateMatrix(); decLayers[l].setMatrixAt(di,dummy.matrix); }
    // snow cap blob on top
    dummy.position.set(x,gy+H*0.9,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(1.45*sc,0.5*sc,1.45*sc); dummy.updateMatrix(); snowDec.setMatrixAt(di,dummy.matrix);
  });
  // conifers
  con.forEach((ti,ci)=>{ const [x,z,type,sc]=list[ti]; const hsh=hash('c'+ti); const H=7.4*sc; const yaw=(hsh%360)*DEG; const gy=terrainElev(x,z);
    addColliderCircleLocal(x,z,0,0,0.36*Math.max(0.8,sc),6,5.2); // solid trunk
    dummy.position.set(x,gy,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(0.9*sc,H*0.55,0.9*sc); dummy.updateMatrix(); trunks.setMatrixAt(ti,dummy.matrix);
    dummy.position.set(x,gy+H*0.24,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(2.25*sc,H*0.52,2.25*sc); dummy.updateMatrix(); conLayers[0].setMatrixAt(ci,dummy.matrix);
    dummy.position.set(x,gy+H*0.48,z); dummy.rotation.set(0,yaw+0.6,0); dummy.scale.set(1.55*sc,H*0.5,1.55*sc); dummy.updateMatrix(); conLayers[1].setMatrixAt(ci,dummy.matrix);
    dummy.position.set(x,gy+H*0.58,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(1.25*sc,H*0.46,1.25*sc); dummy.updateMatrix(); snowCon.setMatrixAt(ci,dummy.matrix);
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
// Terrain range under a circular footprint (centre + two rings): landmarks sit on the highest point
// and get a stone foundation plinth reaching below the lowest point, so nothing ever floats on a slope.
function terrainAround(x,z,r,n=16){
  let mn=terrainElev(x,z), mx=mn;
  for(let k=1;k<=2;k++){ const rr=r*k/2; for(let i=0;i<n;i++){ const a=i/n*TAU; const e=terrainElev(x+Math.cos(a)*rr, z+Math.sin(a)*rr); if(e<mn)mn=e; if(e>mx)mx=e; } }
  return [mn,mx];
}
function groundPlinth(G, base, minY, shape, matName='stoneGrey', y0=0.03){
  const depth=Math.max(1.2, base-minY+1.0), h=depth+y0, cy=y0-h/2;
  const mat=MATS[matName]||MATS.stoneGrey; let m;
  if(shape.r!=null) m=new THREE.Mesh(new THREE.CylinderGeometry(shape.r,shape.r,h,shape.seg||28),mat);
  else m=new THREE.Mesh(new THREE.BoxGeometry(shape.w,h,shape.d),mat);
  m.position.set(shape.x||0, cy+0.0, shape.z||0); if(shape.ry) m.rotation.y=shape.ry; m.castShadow=false; m.receiveShadow=true; G.add(m); return m;
}
function buildKostel(l){
  // Massing follows the real church of St. Francis of Assisi (photo: research/photos/kostel.jpg, Yandex Maps):
  // white walls with red-brick trim, gabled nave with a rose window facing the avenue, a tall square
  // bell tower with belfry openings and a pyramidal roof at the right of the facade, and a low monastery wing on the left.
  const [mnK,mxK]=terrainAround(l.x,l.z,15,24);
  const G=new THREE.Group(); G.position.set(l.x,mxK,l.z); G.rotation.y=0.32; scene.add(G);
  // stone foundation plinth under the whole church footprint (nave, aisles, tower, monastery wing, apse, front steps)
  groundPlinth(G, mxK, mnK, {x:-1.8, z:-1.4, w:20.8, d:23.0}, 'stoneGrey', 0.04);
  const white=MATS.churchWhite, brick=MATS.churchBrick, roof=MATS.churchRoof, gold=MATS.gold, wood=MATS.woodDark, stone=MATS.fountainStone;
  const glassW=new THREE.MeshStandardMaterial({color:'#e8bf78',emissive:'#ffbe66',emissiveIntensity:0.32,roughness:.4});
  const darkGlass=new THREE.MeshStandardMaterial({color:'#202a34',roughness:.45,metalness:.1});
  // --- main nave ---
  const nx=-0.6, nz=-1.0, nw=9.4, nd=16.6, nh=10.2;
  G.add(L_box(nw,nh,nd,white,nx,nh/2,nz));
  const naveRoof=makeGableRoofGroup(nw+0.9,nd+0.9,4.1,roof,white); naveRoof.position.set(nx,nh,nz); G.add(naveRoof);
  // brick cornices, corner pilasters and eaves trim
  for(const yy of [nh-0.28, 0.25]) G.add(L_box(nw+0.14,0.36,nd+0.14,brick,nx,yy,nz));
  for(const sx of [-1,1]) for(const sz of [-1,1]) G.add(L_box(0.42,nh,0.42,brick,nx+sx*(nw/2-0.08),nh/2,nz+sz*(nd/2-0.08)));
  // front gable brick raking cornices
  const gAng=Math.atan2(4.1,(nw+0.9)/2), gSw=Math.hypot((nw+0.9)/2+0.45,4.1);
  for(const sx of [-1,1]){ const r=L_box(gSw,0.32,0.5,brick,nx+sx*((nw+0.9)/4+0.02),nh+4.1/2+0.05,nz+(nd+0.9)/2+0.02); r.rotation.z=sx>0?-gAng:gAng; G.add(r); }
  const fz=nz+nd/2+0.02; // front facade plane (≈ +7.3)
  // rose window on the gable
  const rose=new THREE.Mesh(new THREE.CircleGeometry(1.28,28),glassW); rose.position.set(nx,nh+1.65,fz+0.14); G.add(rose);
  const roseRing=new THREE.Mesh(new THREE.TorusGeometry(1.46,0.2,8,28),brick); roseRing.position.set(nx,nh+1.65,fz+0.19); G.add(roseRing);
  for(let k=0;k<8;k++){ const a=k*Math.PI/4; const spoke=L_box(0.1,2.55,0.08,brick,nx,nh+1.65,fz+0.18); spoke.rotation.z=a; G.add(spoke); }
  // statue niche + cross on the gable apex
  G.add(L_box(1.15,2.0,0.3,white,nx,nh+4.0,fz+0.04,0,false)); G.add(L_box(1.35,0.22,0.36,brick,nx,nh+3.08,fz+0.06,0,false)); G.add(L_box(0.72,1.25,0.34,MATS.archLight||white,nx,nh+4.0,fz+0.13,0,false));
  const crTop=crossMesh(gold,1.5,0.9); crTop.position.set(nx,nh+4.9,fz-0.2); G.add(crTop);
  // main portal with brick archivolt and steps
  G.add(L_box(3.5,4.7,0.34,brick,nx,2.45,fz+0.06,0,false)); G.add(L_box(2.5,3.8,0.24,wood,nx,1.9,fz+0.14,0,false));
  G.add(L_box(2.9,0.5,0.42,stone,nx,4.35,fz+0.12,0,false)); G.add(L_box(4.6,0.22,1.9,stone,nx,0.11,fz+1.0,0,false)); G.add(L_box(5.4,0.2,2.6,stone,nx,0.05,fz+1.35,0,false));
  // tall gothic windows on nave sides with brick frames
  for(const sx of [-1,1]) for(const zz of [-6.2,-2.4,1.4]){ const x=nx+sx*(nw/2+0.035); G.add(L_box(0.12,3.7,1.2,glassW,x,6.4,zz,0,false)); G.add(L_box(0.2,0.3,1.6,brick,x,8.35,zz,0,false)); G.add(L_box(0.2,4.3,0.3,brick,x,6.4,zz-0.72,0,false)); G.add(L_box(0.2,4.3,0.3,brick,x,6.4,zz+0.72,0,false)); }
  // --- lower side aisles ---
  for(const sx of [-1,1]){ const ax=nx+sx*6.35, az=-2.2, aw=3.1, ad=11.0, ah=6.0;
    G.add(L_box(aw,ah,ad,white,ax,ah/2,az)); const lean=L_box(aw+0.75,0.26,ad+0.5,roof,ax+sx*0.18,ah+0.55,az); lean.rotation.z=-sx*0.34; G.add(lean);
    G.add(L_box(0.42,0.32,ad+0.2,brick,ax+sx*(aw/2-0.05),ah-0.35,az)); for(const zz of [-5.8,-2.6,0.6,3.2]){ G.add(L_box(0.1,2.3,0.95,glassW,ax+sx*(aw/2+0.04),3.55,zz,0,false)); G.add(L_box(0.16,0.24,1.25,brick,ax+sx*(aw/2+0.05),4.82,zz,0,false)); }
  }
  // --- tall bell tower on the right side of the facade ---
  const tx=5.35, tz=6.3, tw=5.2, td=5.5, th=23.6, tfront=tz+td/2;
  G.add(L_box(tw,th,td,white,tx,th/2,tz));
  for(const yy of [4.2, 10.3, 15.6, 22.7]) G.add(L_box(tw+0.18,0.5,td+0.18,brick,tx,yy,tz));
  for(const sx of [-1,1]) for(const sz of [-1,1]) G.add(L_box(0.5,th,0.5,brick,tx+sx*(tw/2-0.04),th/2,tz+sz*(td/2-0.04)));
  // belfry openings (front, sides, back) with louvres and brick surrounds
  const belfry=(x,z,ry)=>{ const grp=new THREE.Group(); grp.position.set(x,18.4,z); grp.rotation.y=ry; G.add(grp);
    const dark=L_box(2.0,4.0,0.16,darkGlass,0,0,0,0,false); grp.add(dark);
    for(let k=0;k<5;k++) grp.add(L_box(2.05,0.12,0.2,brick,0,-1.35+k*0.68,0.03,0,false));
    grp.add(L_box(2.55,0.3,0.26,brick,0,2.15,0.02,0,false)); grp.add(L_box(2.55,0.26,0.26,stone,0,-2.12,0.02,0,false)); };
  belfry(tx, tfront+0.07, 0); belfry(tx-tw/2-0.07, tz, -Math.PI/2); belfry(tx+tw/2+0.07, tz, Math.PI/2); belfry(tx, tz-td/2-0.07, Math.PI);
  // tall narrow tower window and small round oculus below the belfry
  G.add(L_box(0.95,3.3,0.14,darkGlass,tx,12.3,tfront+0.06,0,false)); G.add(L_box(1.5,0.28,0.22,brick,tx,14.08,tfront+0.06,0,false)); G.add(L_box(1.5,0.28,0.22,brick,tx,10.52,tfront+0.06,0,false));
  for(const sx of [-1,1]) G.add(L_box(0.24,3.9,0.24,brick,tx+sx*0.62,12.3,tfront+0.07,0,false));
  const oc=new THREE.Mesh(new THREE.CircleGeometry(0.72,24),glassW); oc.position.set(tx,8.1,tfront+0.13); G.add(oc); const ocr=new THREE.Mesh(new THREE.TorusGeometry(0.82,0.15,8,24),brick); ocr.position.set(tx,8.1,tfront+0.17); G.add(ocr);
  // tower portal (double wooden doors) and step
  G.add(L_box(3.0,4.2,0.32,brick,tx,2.2,tfront+0.05,0,false)); G.add(L_box(2.0,3.3,0.22,wood,tx,1.75,tfront+0.14,0,false)); G.add(L_box(3.6,0.24,1.6,stone,tx,0.12,tfront+0.85,0,false));
  // pyramidal roof, small dormer gables, cross
  const pyr=new THREE.Mesh(new THREE.ConeGeometry(4.05,6.7,4),roof); pyr.rotation.y=Math.PI/4; pyr.position.set(tx,th+3.35,tz); pyr.castShadow=true; G.add(pyr);
  for(const [dx,dz,ry] of [[0,1,0],[0,-1,Math.PI],[1,0,Math.PI/2],[-1,0,-Math.PI/2]]){ const dg=L_box(1.5,1.6,0.35,white,tx+dx*(tw/2+0.1),th+0.75,tz+dz*(td/2+0.1),0,false); dg.rotation.y=ry; G.add(dg); const dr=L_box(1.8,0.22,0.55,roof,tx+dx*(tw/2+0.22),th+1.65,tz+dz*(td/2+0.22)); dr.rotation.y=ry; dr.rotation.z=(dx!==0?-dx*0.7:0); G.add(dr); }
  const cr=crossMesh(gold,2.4,1.25); cr.position.set(tx,th+6.4+1.05,tz); G.add(cr);
  // --- low monastery wing on the left (like on the photos) ---
  const wx=-9.7, wz=5.4, ww=4.7, wd=8.8, wh=5.3;
  G.add(L_box(ww,wh,wd,white,wx,wh/2,wz)); const wroof=makeGableRoofGroup(ww+0.75,wd+0.7,2.0,roof,white); wroof.position.set(wx,wh,wz); wroof.rotation.y=0; G.add(wroof);
  G.add(L_box(ww+0.12,0.3,wd+0.12,brick,wx,wh-0.2,wz)); G.add(L_box(ww+0.12,0.3,wd+0.12,brick,wx,0.22,wz));
  for(const zz of [3.4,5.6,7.7]){ G.add(L_box(0.1,1.9,0.9,glassW,wx+ww/2+0.04,3.0,zz,0,false)); G.add(L_box(0.15,0.22,1.18,brick,wx+ww/2+0.05,4.05,zz,0,false)); }
  for(const xx of [-11.1,-9.7,-8.3]){ G.add(L_box(0.9,1.9,0.1,glassW,xx,3.0,wz+wd/2+0.04,0,false)); G.add(L_box(1.18,0.22,0.15,brick,xx,4.05,wz+wd/2+0.05,0,false)); }
  G.add(L_box(1.4,2.6,0.14,wood,wx-0.9,1.3,wz+wd/2+0.07,0,false));
  // --- apse / sacristy at the rear ---
  G.add(L_box(4.8,7.0,3.8,white,nx,3.5,nz-nd/2-1.6)); const ar=makeGableRoofGroup(5.5,4.4,2.0,roof,white); ar.position.set(nx,7.0,nz-nd/2-1.6); G.add(ar);
  // colliders (in world axes; G rotation is 0.32)
  addColliderRectLocal(l.x,l.z,0.32,nx,nz,10.2,17.4);
  addColliderRectLocal(l.x,l.z,0.32,tx,tz,tw+0.2,td+0.2);
  addColliderRectLocal(l.x,l.z,0.32,wx,wz,ww+0.2,wd+0.2);
  addColliderRectLocal(l.x,l.z,0.32,nx,nz-nd/2-1.6,5.2,4.2);
}

// Orthodox church of the Annunciation is a HOUSE CHURCH on the ground floor of the 23-storey apartment
// building at Lopatina 17 (confirmed by Minsk Eparchy / pravminsk.by photos: white-framed entrance,
// sign "Приход храма Благовещения Пресвятой Богородицы", icon in the window, stainless ramp railings).
// It is NOT a standalone church with onion domes — so we dress the real OSM apartment facade.
function makeHouseChurchSignTex(){
  return makeTex(1024,256,(x,W,H)=>{
    x.fillStyle='#f2f4f6'; x.fillRect(0,0,W,H); x.strokeStyle='#c8cfd6'; x.lineWidth=6; x.strokeRect(3,3,W-6,H-6);
    // orthodox cross
    x.strokeStyle='#b8892f'; x.lineCap='butt'; x.lineWidth=15; x.beginPath(); x.moveTo(88,44); x.lineTo(88,214); x.stroke();
    for(const [yy,ww] of [[86,86],[132,56],[170,44]]){ x.beginPath(); x.moveTo(88-ww/2,yy); x.lineTo(88+ww/2,yy); x.stroke(); }
    x.beginPath(); x.moveTo(58,148); x.lineTo(118,178); x.stroke();
    x.fillStyle='#28384d'; x.textAlign='left'; x.textBaseline='middle';
    x.font='800 56px Manrope, Arial'; x.fillText('ХРАМ БЛАГОВЕЩЕНИЯ',150,86);
    x.font='800 52px Manrope, Arial'; x.fillStyle='#1f2c3c'; x.fillText('ПРЕСВЯТОЙ БОГОРОДИЦЫ',150,150);
    x.font='700 24px Manrope, Arial'; x.fillStyle='#6b7785'; x.fillText('БЕЛОРУССКАЯ ПРАВОСЛАВНАЯ ЦЕРКОВЬ · УЛ. ЛОПАТИНА, 17',152,208);
  });
}
function makeHouseChurchIconTex(){
  return makeTex(256,384,(x,W,H)=>{
    const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,'#caa14a'); g.addColorStop(.5,'#f2d98f'); g.addColorStop(1,'#b98732'); x.fillStyle=g; x.fillRect(0,0,W,H);
    x.strokeStyle='#6e4b1c'; x.lineWidth=10; x.strokeRect(8,8,W-16,H-16);
    // arched frame
    x.fillStyle='#e9d7ae'; x.beginPath(); x.moveTo(30,240); x.lineTo(30,116); x.arc(128,116,98,Math.PI,0); x.lineTo(226,240); x.closePath(); x.fill();
    x.strokeStyle='#8d5e22'; x.lineWidth=6; x.beginPath(); x.moveTo(38,242); x.lineTo(38,116); x.arc(128,116,90,Math.PI,0); x.lineTo(218,242); x.closePath(); x.stroke();
    // Theotokos in purple maphorion, halo, Child
    const halo=(cx,cy,r)=>{ x.fillStyle='#f7e7a1'; x.beginPath(); x.arc(cx,cy,r,0,TAU); x.fill(); x.strokeStyle='#9b6f22'; x.lineWidth=4; x.stroke(); };
    halo(164,112,33); halo(112,140,24);
    x.fillStyle='#5a2f52'; x.beginPath(); x.moveTo(128,150); x.quadraticCurveTo(200,150,214,250); x.lineTo(140,252); x.closePath(); x.fill();
    x.fillStyle='#e6b68f'; x.beginPath(); x.arc(164,112,22,0,TAU); x.fill();
    x.fillStyle='#7b3b4d'; x.beginPath(); x.moveTo(150,150); x.lineTo(186,150); x.lineTo(180,238); x.lineTo(154,238); x.closePath(); x.fill();
    x.fillStyle='#4b6d9e'; x.beginPath(); x.ellipse(116,200,30,46,0.15,0,TAU); x.fill();
    x.fillStyle='#e9bd9a'; x.beginPath(); x.arc(112,142,17,0,TAU); x.fill();
    x.fillStyle='#d7a25c'; x.beginPath(); x.ellipse(100,206,15,24,0.2,0,TAU); x.fill();
    // Archangel Gabriel on the left with wing and staff
    halo(58,88,22);
    x.fillStyle='#4e7a76'; x.beginPath(); x.moveTo(34,112); x.quadraticCurveTo(70,120,78,238); x.lineTo(22,238); x.closePath(); x.fill();
    x.fillStyle='#dfe9f0'; x.beginPath(); x.moveTo(64,120); x.quadraticCurveTo(104,86,100,176); x.quadraticCurveTo(78,160,66,142); x.closePath(); x.fill();
    x.fillStyle='#e7b68f'; x.beginPath(); x.arc(58,88,15,0,TAU); x.fill();
    x.strokeStyle='#7d5a2a'; x.lineWidth=5; x.beginPath(); x.moveTo(20,236); x.lineTo(42,108); x.stroke();
    // rays / blessing star and bottom caption
    x.strokeStyle='rgba(255,250,225,.8)'; x.lineWidth=3; for(let k=0;k<7;k++){ const a=-2.5+k*0.32; x.beginPath(); x.moveTo(128+Math.cos(a)*68,278+Math.sin(a)*44); x.lineTo(128+Math.cos(a)*92,278+Math.sin(a)*60); x.stroke(); }
    x.fillStyle='#4d2f14'; x.font='800 30px Unbounded, Arial'; x.textAlign='center'; x.fillText('БЛАГОВЕЩЕНИЕ',128,337); x.font='700 18px Manrope, Arial'; x.fillText('ДОМОВЫЙ ХРАМ · ЛОПАТИНА, 17',128,364);
  });
}
function buildOrthodox(l){
  // find the real 23-storey apartment building at Lopatina 17 nearest to the OSM POI
  let bi=-1, bd=45; for(let i=0;i<W.buildings.length;i++){ const b=W.buildings[i]; if(b.k!=='apartment') continue; const d=Math.hypot(b.c[0]-l.x,b.c[1]-l.z); if(d<bd){bd=d;bi=i;} }
  if(bi<0) return; const b=W.buildings[bi], pts=b.p, sgn=signedArea2(pts)>0?-1:1;
  let best=1e9,ei=0,bt=0; for(let i=0;i<pts.length;i++){ const a=pts[i], c=pts[(i+1)%pts.length]; const dx=c[0]-a[0],dz=c[1]-a[1],l2=dx*dx+dz*dz; let t=l2?((l.x-a[0])*dx+(l.z-a[1])*dz)/l2:0; t=clamp(t,0.3,0.7); const qx=a[0]+dx*t,qz=a[1]+dz*t; const d=Math.hypot(qx-l.x,qz-l.z); if(d<best){best=d;ei=i;bt=t;} }
  const A=pts[ei], C=pts[(ei+1)%pts.length]; const dx=C[0]-A[0],dz=C[1]-A[1],L=Math.hypot(dx,dz); if(L<7) return;
  let nx=-dz/L*sgn,nz=dx/L*sgn; if((A[0]+dx*bt-b.c[0])*nx+(A[1]+dz*bt-b.c[1])*nz<0){nx=-nx;nz=-nz;}
  const qx=A[0]+dx*bt+nx*0.12, qz=A[1]+dz*bt+nz*0.12;
  // highest terrain point along the facade and the porch/ramp so the entrance group never hangs over a slope
  const tX=dx/L, tZ=dz/L; let gy=terrainElev(qx,qz), gyMin=gy;
  for(const [tt,off] of [[-3.2,0],[-3.2,2.6],[3.2,0],[3.2,2.6],[0,0],[0,2.6],[-1.6,2.4],[1.2,2.4]]){ const e=terrainElev(qx+tX*tt+nx*off, qz+tZ*tt+nz*off); if(e>gy) gy=e; if(e<gyMin) gyMin=e; }
  const G=new THREE.Group(); G.position.set(qx,gy,qz); G.rotation.y=Math.atan2(nx,nz); scene.add(G);
  groundPlinth(G, gy, gyMin, {x:0.75, z:1.15, w:7.8, d:3.4}, 'fountainStone', 0.02);
  const white=MATS.churchWhite, glass=MATS.archDark, gold=MATS.gold, steel=MATS.metalGrey;
  // white-framed entrance group (door + two windows with icon, like on the Eparchy photos)
  const frame=(x,y,w,h,d=0.16)=>{ const m=L_box(w,h,d,white,x,y,0.13,0,false); m.castShadow=false; G.add(m); };
  // doorway
  G.add(L_box(2.35,2.5,0.1,glass,-1.55,1.28,0.1,0,false)); frame(-1.55,2.52,2.95,0.16); frame(-2.95,1.28,0.16,2.5); frame(-0.15,1.28,0.16,2.5); frame(-1.55,1.28,0.1,2.5);
  for(const sx of [-1.74,-1.36]) G.add(L_box(0.04,0.5,0.06,steel,sx,1.25,0.2,0,false));
  // transom
  frame(-1.55,3.08,3.1,0.5,0.05); G.add(L_box(2.8,0.36,0.06,new THREE.MeshStandardMaterial({color:'#d9e6ef',transparent:true,opacity:.55,roughness:.15,metalness:.1}),-1.55,3.08,0.11,0,false));
  // window 1 with icon
  G.add(L_box(1.55,2.1,0.08,glass,1.25,1.98,0.1,0,false)); frame(1.25,3.08,1.75,0.15); frame(1.25,0.88,1.75,0.15); frame(0.42,1.98,0.14,2.3); frame(2.08,1.98,0.14,2.3);
  const icon=new THREE.Mesh(new THREE.PlaneGeometry(1.02,1.5),new THREE.MeshStandardMaterial({map:makeHouseChurchIconTex(),roughness:.75,emissive:'#3b2c10',emissiveIntensity:.22})); icon.position.set(1.25,2.05,0.19); G.add(icon);
  // window 2
  G.add(L_box(1.35,2.0,0.08,glass,3.2,1.95,0.1,0,false)); frame(3.2,3.0,1.55,0.15); frame(3.2,0.9,1.55,0.15); frame(2.48,1.95,0.14,2.2); frame(3.92,1.95,0.14,2.2);
  // big white sign above the entrance: "ХРАМ БЛАГОВЕЩЕНИЯ ПРЕСВЯТОЙ БОГОРОДИЦЫ"
  const signTex=makeHouseChurchSignTex(); const sign=new THREE.Mesh(new THREE.PlaneGeometry(6.5,1.62),new THREE.MeshBasicMaterial({map:signTex,toneMapped:false})); sign.position.set(0.75,4.42,0.2); G.add(sign);
  G.add(L_box(6.7,0.08,0.2,white,0.75,3.57,0.14,0,false)); G.add(L_box(6.7,0.08,0.2,white,0.75,5.27,0.14,0,false));
  // a small gold orthodox cross mounted above the sign (wall cross, no domes)
  const cr=crossMesh(gold,0.95,0.62); cr.position.set(0.75,5.87,0.22); G.add(cr);
  // porch slab, steps and stainless-steel ramp railings
  G.add(L_box(4.8,0.22,1.5,MATS.fountainStone,0.75,0.11,0.82,0,false)); G.add(L_box(3.0,0.14,0.55,MATS.stoneGrey,-1.55,0.07,1.75,0,false));
  for(const sx of [-1.0,2.5]){ for(const zz of [0.35,1.45,2.15]) G.add(L_box(0.06,0.95,0.06,steel,sx,0.48,zz,0,false)); G.add(L_box(0.06,0.06,1.95,steel,sx,0.96,1.25,0,false)); G.add(L_box(0.05,0.05,1.95,steel,sx,0.55,1.25,0,false)); }
  addColliderRectLocal(qx,qz,Math.atan2(nx,nz),0.75,0.82,4.9,1.6,1.2);
}
function buildMemorial(l){
  const [mnT,mxT]=terrainAround(l.x,l.z,8.9,24);
  const G=new THREE.Group(); G.position.set(l.x,mxT,l.z); scene.add(G);
  groundPlinth(G, mxT, mnT, {r:8.78, seg:28}, 'stoneGrey', 0.05);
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
  const [mnT,mxT]=terrainAround(l.x,l.z,9.5,28);
  const G=new THREE.Group(); G.position.set(l.x,mxT,l.z); scene.add(G);
  groundPlinth(G, mxT, mnT, {r:9.38, seg:32}, 'stoneGrey', 0.05);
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
  const [mnT,mxT]=terrainAround(l.x,l.z,3.2,16);
  const G=new THREE.Group(); G.position.set(l.x,mxT,l.z); G.rotation.y=-0.72; scene.add(G);
  groundPlinth(G, mxT, mnT, {w:4.7, d:2.3}, 'stoneGrey', 0.06);
  const b=MATS.bronze;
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
  const [mnT,mxT]=terrainAround(l.x,l.z,3.5,16);
  const G=new THREE.Group(); G.position.set(l.x,mxT,l.z); G.rotation.y=0.4; scene.add(G);
  groundPlinth(G, mxT, mnT, {r:3.32, seg:20}, 'stoneGrey', 0.05);
  const green=new THREE.MeshStandardMaterial({color:'#6fae5a',roughness:.8});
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
  const [mnT,mxT]=terrainAround(l.x,l.z,20,40); landmarkState.squareBase=mxT;
  const G=new THREE.Group(); G.position.set(l.x,mxT,l.z); scene.add(G);
  groundPlinth(G, mxT, mnT, {r:20.02, seg:56}, 'stoneGrey', 0.05);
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
  const [mnT,mxT]=terrainAround(l.x,l.z,8.4,28);
  const G=new THREE.Group(); G.position.set(l.x,mxT,l.z); scene.add(G);
  groundPlinth(G, mxT, mnT, {r:5.95, seg:28}, 'stoneGrey', 0.05);
  groundPlinth(G, mxT, mnT, {x:2.8, z:-1.4, w:5.4, d:4.2, ry:0.6}, 'stoneGrey', 0.05);
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(5.8,5.8,0.14,24),MATS.playMulti); pad.position.y=0.07; pad.receiveShadow=true; G.add(pad);
  G.add(L_box(1.35,0.5,1.35,MATS.stoneDark,0,0.3,0)); G.add(L_mesh(new THREE.CylinderGeometry(0.16,0.24,4.6,10),MATS.metalGrey,0,2.8,0));
  const hub=L_mesh(new THREE.SphereGeometry(0.38,12,8),MATS.toyYellow,0,5.15,0); G.add(hub);
  const prop=new THREE.Group(); prop.position.set(0,5.15,0.08); G.add(prop);
  for(let i=0;i<3;i++){ const blade=L_box(0.34,2.25,0.08,i%2?MATS.toyRed:MATS.archLight,0,0,0); blade.geometry.translate(0,1.25,0); blade.rotation.z=i*TAU/3; prop.add(blade); }
  landmarkState.propeller=prop;
  // small climbing plane + slide, both standing on real LEGO struts and posts (no floating parts)
  const plane=new THREE.Group(); plane.position.set(2.8,0.0,-1.4); plane.rotation.y=0.6; G.add(plane);
  for(const [sx,sz] of [[-1.45,-0.34],[-1.45,0.34],[1.15,-0.34],[1.15,0.34]]) plane.add(L_box(0.12,1.12,0.12,MATS.toyBlue,sx,0.56,sz));
  plane.add(L_box(0.14,1.3,0.14,MATS.toyBlue,-1.8,0.65,0));
  plane.add(L_box(4.0,0.28,0.9,MATS.toyYellow,0,1.2,0)); plane.add(L_box(1.2,0.95,0.9,MATS.toyBlue,-0.4,1.75,0)); plane.add(L_box(1.6,0.16,2.7,MATS.toyRed,0.3,1.25,0)); plane.add(L_box(1.0,0.9,0.12,MATS.toyBlue,-1.8,1.75,0));
  const slide=L_box(0.85,0.1,3.3,MATS.toyRed,-2.8,0.95,2.2); slide.rotation.x=-0.55; slide.rotation.y=0.5; G.add(slide);
  // support posts under the upper end of the slide + a start platform
  G.add(L_box(0.16,1.72,0.16,MATS.toyYellow,-2.13,0.88,3.43)); G.add(L_box(0.16,1.72,0.16,MATS.toyYellow,-1.55,0.88,3.75));
  G.add(L_box(1.1,0.12,1.0,MATS.toyBlue,-1.85,1.76,3.6));
  for(let k=0;k<4;k++) G.add(L_box(0.95,0.1,0.32,MATS.toyYellow,-1.8+k*0.02,0.3+k*0.42,4.25+k*0.26));
  addColliderCircleLocal(l.x,l.z,0,0,0.9,8);
  addColliderRectLocal(l.x,l.z,0.6,2.8,-1.4,4.4,2.6,2.6);
  addColliderRectLocal(l.x,l.z,0.5,-2.3,2.9,1.8,4.0,1.9);
}
function buildMural(l, variant){
  const bid=nearestBuildingFastForMural(l.x,l.z); if(bid<0) return; const b=W.buildings[bid]; const pts=b.p; const sgn=signedArea2(pts)>0?-1:1;
  let best=1e9,bi=0,bt=0; for(let i=0;i<pts.length;i++){ const a=pts[i], c=pts[(i+1)%pts.length]; const dx=c[0]-a[0],dz=c[1]-a[1],l2=dx*dx+dz*dz; let t=l2?((l.x-a[0])*dx+(l.z-a[1])*dz)/l2:0; t=clamp(t,0.25,0.75); const qx=a[0]+dx*t, qz=a[1]+dz*t; const d=Math.hypot(qx-l.x,qz-l.z); if(d<best){best=d;bi=i;bt=t;} }
  const A=pts[bi], C=pts[(bi+1)%pts.length]; const dx=C[0]-A[0],dz=C[1]-A[1],L=Math.hypot(dx,dz); if(L<7) return;
  let nx=-dz/L*sgn,nz=dx/L*sgn; if((A[0]+dx*bt-b.c[0])*nx+(A[1]+dz*bt-b.c[1])*nz<0){nx=-nx;nz=-nz;}
  const w=Math.min(8.5,L*0.62), h=Math.min(10.5, Math.max(3.2,b.h-3.2)); const baseY=Math.max(2.2, Math.min(b.h-h-0.6, b.h*0.42-h/2+2.5));
  const tex=makeMuralTexture(variant); const mat=new THREE.MeshStandardMaterial({map:tex,roughness:.9,metalness:0}); const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
  const qx=A[0]+dx*bt+nx*0.14, qz=A[1]+dz*bt+nz*0.14; mesh.position.set(qx, terrainElev(qx,qz)+baseY+h/2, qz); mesh.rotation.y=Math.atan2(nx,nz); mesh.matrixAutoUpdate=false; mesh.updateMatrix(); scene.add(mesh);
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
// ============================================================================
//  Parkings, LEGO P-signs and school/kindergarten fences (Yandex Maps + photos)
// ============================================================================
function buildSpecialParkings(){
  ensureLegoMats();
  const b=W.buildings.find(x=>x.k==='apartment'&&x.house==='21В'&&/Подгорная/.test(x.street||''));
  if(!b) return;
  const ob=obb2D(b.p); const ca=Math.cos(ob.a), sa=Math.sin(ob.a), rot=-ob.a; const Wp=(u,v)=>[ob.x+u*ca-v*sa, ob.z+u*sa+v*ca];
  const hu0=ob.hw, hv0=ob.hd, ring=4.6, hu=hu0+ring, hv=hv0+ring, H=6.25;
  // 2-level resident parking podium on which the tower stands (Подгорная 21В, Yandex Maps: «Автомобильная парковка», underground/resident parking)
  for(const yy of [3.02,H]){ const q=Wp(0,0); addBox('legoConcrete', q[0], yy, q[1], 2*hu, 0.28, 2*hv, rot, 3.0); }
  for(const yy of [0.22,3.02,H-0.14]){ const mat=yy===H-0.14?'legoOrange':'legoGrey';
    for(const sv of [-1,1]){ const q=Wp(0,sv*hv); addBox(mat, q[0], yy, q[1], 2*hu+0.34, 0.42, 0.36, rot, 2.2); }
    for(const su of [-1,1]){ const q=Wp(su*hu,0); addBox(mat, q[0], yy, q[1], 0.36, 0.42, 2*hv+0.34, rot, 2.2); }
  }
  const colsU=Math.max(2,Math.round(2*hu/5.2)), colsV=Math.max(2,Math.round(2*hv/5.2));
  for(let i=0;i<=colsU;i++){ const u=-hu+(2*hu)*i/colsU; for(const sv of [-1,1]){ const q=Wp(u,sv*hv); addBox('legoConcrete', q[0], H/2, q[1], 0.48, H, 0.48, rot, 2.2); } }
  for(let iv=1;iv<colsV;iv++){ const v=-hv+(2*hv)*iv/colsV; for(const su of [-1,1]){ const q=Wp(su*hu,v); addBox('legoConcrete', q[0], H/2, q[1], 0.48, H, 0.48, rot, 2.2); } }
  // roof-deck parapet: white LEGO bricks with an orange cap
  const pH=1.0;
  for(const sv of [-1,1]){ let q=Wp(0,sv*hv); addBox('legoLightGrey', q[0], H+pH/2, q[1], 2*hu+0.34, pH, 0.26, rot, 2.4); q=Wp(0,sv*hv); addBox('legoOrange', q[0], H+pH+0.09, q[1], 2*hu+0.40, 0.18, 0.32, rot, 2.4); }
  for(const su of [-1,1]){ let q=Wp(su*hu,0); addBox('legoLightGrey', q[0], H+pH/2, q[1], 0.26, pH, 2*hv+0.34, rot, 2.4); q=Wp(su*hu,0); addBox('legoOrange', q[0], H+pH+0.09, q[1], 0.32, 0.18, 2*hv+0.40, rot, 2.4); }
  // low-poly LEGO cars on both parking decks
  const carCols=['legoRed','legoBlue','legoWhite','legoYellow','legoGreen','legoGrey','legoOrange'];
  const putCar=(u,v,alongU,deckY,ci,solid=false)=>{ const q=Wp(u,v); const body=carCols[ci%carCols.length]; const bodyMat=body;
    if(alongU){ addBox(bodyMat,q[0],deckY+0.42,q[1],3.9,0.62,1.72,rot,1.5); addBox('legoGlass',q[0],deckY+0.93,q[1],2.05,0.48,1.55,rot,1.5); addBox(bodyMat,q[0],deckY+1.21,q[1],1.95,0.10,1.58,rot,1.5); }
    else { addBox(bodyMat,q[0],deckY+0.42,q[1],1.72,0.62,3.9,rot,1.5); addBox('legoGlass',q[0],deckY+0.93,q[1],1.55,0.48,2.05,rot,1.5); addBox(bodyMat,q[0],deckY+1.21,q[1],1.58,0.10,1.95,rot,1.5); }
    if(solid) addColliderRectLocal(q[0],q[1],rot,0,0,alongU?4.0:1.9,alongU?1.9:4.0,1.7);
  };
  let ci=0; for(const deckY of [3.16,6.39]){
    for(const sv of [-1,1]) for(const k of [-1,1]) putCar(k*hu0*0.45, sv*(hv0+ring/2), true, deckY, ci++);
    for(const su of [-1,1]) for(const k of [-1,1]) putCar(su*(hu0+ring/2), k*hv0*0.45, false, deckY, ci++);
  }
  // street-facing side: resident parking portal, boom barrier and big P sign over the parapet
  const road=nearestRoadPointForBuilding(b)||{x:ob.x+12,z:ob.z};
  const dx=road.x-ob.x, dz=road.z-ob.z, du=dx*ca+dz*sa, dv=-dx*sa+dz*ca;
  const sideU=Math.abs(du)/hu0>=Math.abs(dv)/hv0; const sgn=sideU?(du>=0?1:-1):(dv>=0?1:-1);
  const nx=sideU?sgn*ca:-sgn*sa, nz=sideU?sgn*sa:sgn*ca;
  const face=sideU?Wp(sgn*hu,0):Wp(0,sgn*hv);
  const fx=face[0]+nx*0.35, fz=face[1]+nz*0.35, gy=terrainElev(fx,fz), yaw=Math.atan2(nx,nz);
  // big LEGO P boards on all four faces of the parking podium (clearly readable as parking from any street)
  for(const [uu,vv,bnx,bnz] of [[-hu,0,-ca,-sa],[hu,0,ca,sa],[0,-hv,sa,-ca],[0,hv,-sa,ca]]){
    const q=Wp(uu,vv), px=q[0]+bnx*0.36, pz=q[1]+bnz*0.36, py=terrainElev(px,pz)+H-0.25, byaw=Math.atan2(bnx,bnz);
    const G=new THREE.Group(); G.position.set(px,py,pz); G.rotation.y=byaw; scene.add(G);
    const board=new THREE.Mesh(new THREE.PlaneGeometry(2.25,2.8),parkingSignMat('ПАРКИНГ 21В')); board.position.set(0,0,0.07); G.add(board);
    G.add(L_box(2.41,2.96,0.12,MATS.legoDarkGrey,0,0,-0.01,0,false));
  }
  // small P sign above the boom barrier on the road-facing side
  { const G=new THREE.Group(); G.position.set(face[0]+nx*0.55, terrainElev(face[0],face[1])+3.05, face[1]+nz*0.55); G.rotation.y=yaw; scene.add(G);
    const board=new THREE.Mesh(new THREE.PlaneGeometry(1.35,1.7),parkingSignMat('P')); board.position.set(0,0,0.07); G.add(board);
    G.add(L_box(1.47,1.82,0.1,MATS.legoDarkGrey,0,0,-0.01,0,false)); }
  // boom barrier across the parking entry (chunky red/white LEGO beam on a yellow post)
  const tx=-nz, tz=nx; const bx=face[0]+nx*0.9, bz=face[1]+nz*0.9;
  for(let k=-1;k<=1;k++){ addBox(k===0?'legoWhite':'legoRed', bx+tx*k*1.45, 1.08, bz+tz*k*1.45, sideU?0.12:1.42, 0.14, sideU?1.42:0.12, rot, 1.5); }
  addBox('legoYellow', bx+tx*2.38, 0.66, bz+tz*2.38, 0.28, 1.32, 0.28, rot, 1.5);
  addBox('legoDarkGrey', bx+tx*2.38, 0.18, bz+tz*2.38, 0.5, 0.36, 0.5, rot, 1.5);
  addColliderCircleLocal(bx+tx*2.38, bz+tz*2.38, 0, 0, 0.34, 8, 1.6);
  // solid podium structure: perimeter walls (with a gate gap ~6.4 m on the road-facing side), columns and parked cars
  { const gap=3.2, wh=H+1.0, wT=0.44;
    for(const su of [-1,1]){ if(sideU && su===sgn){ // gate side: two wall pieces along v
        const L1=hv-gap; if(L1>0.5){ addColliderRectLocal(ob.x,ob.z,rot, su*hu, -(gap+L1/2), wT, L1, wh); addColliderRectLocal(ob.x,ob.z,rot, su*hu, (gap+L1/2), wT, L1, wh); }
      } else addColliderRectLocal(ob.x,ob.z,rot, su*hu, 0, wT, 2*hv, wh); }
    for(const sv of [-1,1]){ if(!sideU && sv===sgn){
        const L2=hu-gap; if(L2>0.5){ addColliderRectLocal(ob.x,ob.z,rot, -(gap+L2/2), sv*hv, L2, wT, wh); addColliderRectLocal(ob.x,ob.z,rot, (gap+L2/2), sv*hv, L2, wT, wh); }
      } else addColliderRectLocal(ob.x,ob.z,rot, 0, sv*hv, 2*hu, wT, wh); }
    for(let i=0;i<=colsU;i++){ const u=-hu+(2*hu)*i/colsU; for(const sv of [-1,1]) addColliderRectLocal(ob.x,ob.z,rot, u, sv*hv, 0.66, 0.66, wh); }
    for(let iv=1;iv<colsV;iv++){ const v=-hv+(2*hv)*iv/colsV; for(const su of [-1,1]) addColliderRectLocal(ob.x,ob.z,rot, su*hu, v, 0.66, 0.66, wh); }
  }
  // surface guest parking in front of the podium (as seen on the Yandex panorama of Подгорная 21В)
  const off=hu+7.8; const lotC=sideU?Wp(sgn*off,0):Wp(0,sgn*off);
  let lotOk=lotC[0]>PLAY.minX+14&&lotC[0]<PLAY.maxX-14&&lotC[1]>PLAY.minZ+14&&lotC[1]<PLAY.maxZ-14;
  const cs=sideU?[Wp(sgn*(off+4.2),-7.4),Wp(sgn*(off+4.2),7.4),Wp(sgn*(off-4.2),-7.4),Wp(sgn*(off-4.2),7.4)]:[Wp(-4.2,sgn*(off+7.4)),Wp(4.2,sgn*(off+7.4)),Wp(-4.2,sgn*(off-7.4)),Wp(4.2,sgn*(off-7.4))];
  for(const q of cs){ if(pointInBuildingFast(q[0],q[1],1.2)>=0){ lotOk=false; break; } }
  if(lotOk){
    addBox('legoAsphalt', lotC[0], 0.06, lotC[1], sideU?15.8:9.0, 0.10, sideU?9.0:15.8, rot, 3.5);
    for(let k=0;k<=6;k++){ const s=-7.5+k*2.5; const q=sideU?Wp(sgn*off+s,0):Wp(0,sgn*off+s); addBox('legoWhite', q[0], 0.135, q[1], sideU?0.12:7.4, 0.028, sideU?7.4:0.12, rot, 2); }
    for(let k=0;k<4;k++){ const s=-6.25+k*2.5; if(sideU) putCar(sgn*off+s, 0, false, 0.15, k+2, true); else putCar(0, sgn*off+s, true, 0.15, k+2, true); }
    // P sign at the lot corner by the podium
    const sp=sideU?Wp(sgn*(off+3.3),7.9):Wp(7.9,sgn*(off+3.3)); addPSignAt(sp[0],sp[1],yaw,'ПАРКОВКА 21В',1.2,1.5);
  }
}
function buildParkingLotsLego(){
  ensureLegoMats();
  // stall lines on the largest OSM parking lots + authentic blue "P" signs (LEGO style)
  const lots=W.parkings.filter(p=>p.a>260&&Math.hypot((p.p[0][0]+p.p[2][0])/2+80,(p.p[0][1]+p.p[2][1])/2)<1000).sort((a,b)=>b.a-a.a).slice(0,46);
  let signs=0;
  for(const pk of lots){
    const ob=obb2D(pk.p); if(ob.hw<3.2||ob.hd<2.6) continue; const ca=Math.cos(ob.a), sa=Math.sin(ob.a), rot=-ob.a; const Wp=(u,v)=>[ob.x+u*ca-v*sa, ob.z+u*sa+v*ca];
    const rows=ob.hd>8.5?[-ob.hd+2.8,0,ob.hd-2.8]:(ob.hd>5?[-ob.hd+2.4,ob.hd-2.4]:[0]);
    let lines=0; for(const v of rows){ for(let u=-ob.hw+1.5;u<=ob.hw-1.5&&lines<42;u+=2.7){ const q=Wp(u,v); if(!pointInPolyFast(q[0],q[1],pk.p)) continue; addBox('legoWhite', q[0], 0.232, q[1], 0.12, 0.03, 4.8, rot, 2); lines++; } }
    if(signs<22 && pk.a>420){ const rd=nearestDriveRoadInfo(ob.x,ob.z,90)||nearestRoadInfo(ob.x,ob.z,90); if(rd){ let dx=rd.x-ob.x,dz=rd.z-ob.z; const l=Math.hypot(dx,dz)||1; dx/=l; dz/=l;
      // nearest point on the OBB boundary toward the road
      const lu=dx*ca+dz*sa, lv=-dx*sa+dz*ca; const tu=Math.abs(lu)>0.001?ob.hw/Math.abs(lu):1e9, tv=Math.abs(lv)>0.001?ob.hd/Math.abs(lv):1e9; const t=Math.min(tu,tv);
      const sx=ob.x+dx*(t+1.5), sz=ob.z+dz*(t+1.5); if(isFreeSpot(sx,sz,0.7)&&pointInBuildingFast(sx,sz,0.8)<0){ addPSignAt(sx,sz,Math.atan2(dx,dz),'ПАРКОВКА',1.15,1.45); signs++; } } }
  }
}
function buildParkingHouseSigns(){
  // roof/facade P boards on the 15 OSM parking garages
  let n=0;
  for(const b of W.buildings){ if(b.k!=='parking'||n>=18) continue; const road=nearestRoadPointForBuilding(b); if(!road) continue; const ob=obb2D(b.p); const ca=Math.cos(ob.a), sa=Math.sin(ob.a);
    let best=1e9,bi=0,bt=0; for(let i=0;i<b.p.length;i++){ const a=b.p[i],c=b.p[(i+1)%b.p.length]; const dx=c[0]-a[0],dz=c[1]-a[1],l2=dx*dx+dz*dz; let t=l2?((road.x-a[0])*dx+(road.z-a[1])*dz)/l2:0; t=clamp(t,0.15,0.85); const qx=a[0]+dx*t,qz=a[1]+dz*t; const d=Math.hypot(qx-road.x,qz-road.z); if(d<best){best=d;bi=i;bt=t;} }
    const A=b.p[bi],C=b.p[(bi+1)%b.p.length]; const dx=C[0]-A[0],dz=C[1]-A[1],L=Math.hypot(dx,dz); if(L<3) continue; let area2=signedArea2(b.p), sgn=area2>0?-1:1; let nx=-dz/L*sgn,nz=dx/L*sgn; if((A[0]+dx*bt-b.c[0])*nx+(A[1]+dz*bt-b.c[1])*nz<0){ nx=-nx; nz=-nz; }
    const qx=A[0]+dx*bt+nx*0.25,qz=A[1]+dz*bt+nz*0.25; const y=Math.min(b.h-1.2,3.2);
    const G=new THREE.Group(); G.position.set(qx,terrainElev(qx,qz)+y,qz); G.rotation.y=Math.atan2(nx,nz); scene.add(G);
    G.add(L_box(2.0,2.5,0.12,MATS.legoDarkGrey,0,0,-0.02,0,false));
    const board=new THREE.Mesh(new THREE.PlaneGeometry(1.85,2.32),parkingSignMat('ПАРКИНГ')); board.position.set(0,0,0.055); G.add(board);
    n++;
  }
}
function buildInstitutionFences(){
  ensureLegoMats();
  // LEGO brick fences around school / kindergarten land parcels (open at driveways), OSM land polygons
  const mats=['legoCream','legoLightGrey'];
  for(const l of W.land){ if(l.c!=='education'||l.a<700||!l.p||l.p.length<3) continue; const p=l.p; const c=centroid2(p); if(Math.hypot(c[0],c[1])>1100) continue;
    let total=0, k=0;
    for(let i=0;i<p.length;i++){ const a=p[i], b=p[(i+1)%p.length]; const dx=b[0]-a[0], dz=b[1]-a[1], L=Math.hypot(dx,dz); if(L<0.5) continue; const n=Math.max(1,Math.round(L/3.0)); const ux=dx/L, uz=dz/L, ang=Math.atan2(-uz,ux);
      for(let s=0;s<n;s++){ const t0=s/n,t1=(s+1)/n; const mx=a[0]+dx*(t0+t1)/2, mz=a[1]+dz*(t0+t1)/2; const rd=nearestDriveRoadInfo(mx,mz,26); if(rd&&rd.d<6.2) continue; // driveway / entrance gap
        const segLen=L*(t1-t0); addBox(mats[k%2], mx, 0.55, mz, Math.max(0.6,segLen-0.18), 0.95, 0.24, ang, 2.2);
        addColliderRectLocal(mx, mz, ang, 0, 0, Math.max(0.6,segLen-0.18), 0.34, 1.9);
        if(k%2===0){ const px=a[0]+dx*t0, pz=a[1]+dz*t0; addBox('legoBrickRed', px, 0.78, pz, 0.42, 1.56, 0.42, ang, 1.8); }
        // LEGO studs on every fence post cap
        if(k%3===0){ const px=a[0]+dx*t0, pz=a[1]+dz*t0; addBox('legoWhite', px, 1.60, pz, 0.26, 0.08, 0.26, ang, 1); }
        k++; total++; if(total>260) break; }
      if(total>260) break; }
  }
}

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
    // LEGO launch stand: base plate, post and a studded cap; the paper plane hovers just above the stud (no floating pickups)
    addBox('legoDarkGrey', c.x, 0.05, c.z, 0.62, 0.10, 0.62, 0, 1.6);
    addBox('legoLightGrey', c.x, 0.70, c.z, 0.30, 1.30, 0.30, 0, 1.6);
    addBox('legoWhite', c.x, 1.42, c.z, 0.44, 0.12, 0.44, 0, 1.6);
    addBox('legoYellow', c.x, 1.56, c.z, 0.24, 0.18, 0.24, 0, 1.6);
    addColliderCircleLocal(c.x,c.z,0,0,0.34,8,1.7);
    const m=new THREE.Mesh(pg,MATS.paperPlane); m.position.set(c.x,terrainElev(c.x,c.z)+2.14,c.z); m.scale.setScalar(0.95); m.castShadow=true; scene.add(m);
    collectibleMeshes.push({data:c,mesh:m,collected:false,baseY:2.14});
  }
}

// main world build orchestration
function buildStaticWorld(){
  ensurePlayMats(); ensureLegoMats(); initFastBuildingGrid(); initRoadLookup();
  setLoading(24,'Ландшафт, вода и спортивные площадки'); buildGroundAndLand();
  setLoading(35,'Улицы, разметка, переходы и фонари'); buildRoads();
  setLoading(48,'LEGO-дома, подъезды, балконы, вывески и частный сектор'); for(const b of W.buildings) buildOneBuilding(b);
  buildSigns(); buildYards();
  setLoading(58,'Паркинги, парковочные знаки и заборы школ и садов'); buildSpecialParkings(); buildParkingLotsLego(); buildParkingHouseSigns(); buildInstitutionFences();
  setLoading(63,'Костёл, церковь, мемориал, фонтаны и муралы'); buildLandmarksAndExtras();
  setLoading(72,'Деревья и сезонные краски'); buildTrees();
  buildMarkersAndCollectibles();
  finalizeChunks();
  window.__legoStats={studs:LEGO_STUD_TOTAL, entrances:LEGO_ENTRANCE_TOTAL, signs:window.__signCount||0, parking21v:W.buildings.some(b=>b.parkingPodium), pSigns:Object.keys(_pSignMats).length};
}
