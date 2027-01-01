// ============================================================================
//  Renderer, sky, lights, batched world geometry: land, water, roads, markings
// ============================================================================
let renderer, scene, camera, canvas, sunLight, hemiLight, ambientLight, skyMesh, skyMat;
let cloudGroup, cloudSprites = [];
let lampPoolMesh;
let propSpot = [-253,-414];
let W = window.WORLD;
const PLAY = W.meta.play, EXT = W.meta.ext;
// ---------- real terrain (SRTM 90 m, see research/elevation.json) ----------
// W.terrain.h holds elevations in metres relative to 235 m a.s.l., row-major north -> south, west -> east.
const TERRAIN = W.terrain || null;
let FOLLOW_TERRAIN = true;
let _waterBodies = null;
function terrainRaw(x,z){
  const T=TERRAIN; if(!T) return 0;
  let fx=(x-T.x0)/T.dx, fz=(z-T.z0)/T.dz;
  fx=clamp(fx,0,T.nx-1.001); fz=clamp(fz,0,T.ny-1.001);
  const i=Math.floor(fx), j=Math.floor(fz), tx=fx-i, tz=fz-j, h=T.h, n=T.nx;
  const a=h[j*n+i], b=h[j*n+i+1], c=h[(j+1)*n+i], d=h[(j+1)*n+i+1];
  return a*(1-tx)*(1-tz)+b*tx*(1-tz)+c*(1-tx)*tz+d*tx*tz;
}
const TERRAIN_SUB=5;            // terrain mesh subdivision (was 3): fine enough to carve real lake basins
const WATER_BANK=22;            // metres around carved lakes where the terrain gently dips towards the shore
function waterEdgeDist(x,z,p){
  let d=1e9; for(let i=0;i<p.length;i++){ const a=p[i], b=p[(i+1)%p.length]; const dx=b[0]-a[0], dz=b[1]-a[1], l2=dx*dx+dz*dz; let t=l2?((x-a[0])*dx+(z-a[1])*dz)/l2:0; t=clamp(t,0,1); const qx=a[0]+dx*t, qz=a[1]+dz*t; const dd=Math.hypot(x-qx,z-qz); if(dd<d) d=dd; } return d;
}
function terrainElev(x,z){
  const T=TERRAIN; if(!T) return 0;
  let h=terrainRaw(x,z);
  // The former Borovaya airfield sits on a graded, level strip (runway heading -0.35 rad).
  const dx=x+1080, dz=z-420; const ca=0.93937, sa=-0.34290; // cos/sin of -0.35
  const lx=ca*dx - sa*dz, lz=sa*dx + ca*dz;
  const ex=Math.abs(lx)-112, ez=Math.abs(lz)-33;
  if(ex<46 && ez<46){ const d=Math.hypot(Math.max(0,ex),Math.max(0,ez)); if(d<46){ const t=d/46, w=1-t*t*(3-2*t); h=lerp(h,T.airfieldLevel??h,w); } }
  // Lake basins: carved (smoothly) into the terrain so overlays, player physics, cars, trees and the terrain mesh
  // all agree with the water surface. Small ponds are not carved and simply lie as shallow water on the terrain.
  if(_waterBodies===null) getWaterBodies();
  for(const w of _waterBodies){ if(!w.carve) continue; const bb=w.bb;
    if(x<bb[0]-WATER_BANK||x>bb[2]+WATER_BANK||z<bb[1]-WATER_BANK||z>bb[3]+WATER_BANK) continue;
    const d=waterEdgeDist(x,z,w.p);
    if(pointInPolyFast(x,z,w.p)){ const k=clamp(d/1.8,0,1); const t=k*k*(3-2*k); return lerp(h, Math.min(h,w.bed), t); }
    if(d<WATER_BANK){ const k=1-d/WATER_BANK; return h-1.1*0.62*k*k; }
  }
  return h;
}
function getWaterBodies(){
  if(_waterBodies) return _waterBodies;
  _waterBodies=[];
  const T=TERRAIN; const sx=T?T.dx/TERRAIN_SUB:0, sz=T?T.dz/TERRAIN_SUB:0;
  for(const l of (W.land||[])) if(l.c==='water' && l.p && l.p.length>=3){
    const c=centroid2(l.p), rawC=terrainRaw(c[0],c[1]);
    let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9; for(const q of l.p){ if(q[0]<x0)x0=q[0]; if(q[0]>x1)x1=q[0]; if(q[1]<z0)z0=q[1]; if(q[1]>z1)z1=q[1]; }
    _waterBodies.push({p:l.p, rawC, bb:[x0,z0,x1,z1], y:rawC-0.45, bed:null, carve:false});
  }
  // Water bodies containing at least one terrain-mesh vertex become carved lakes; small ponds stay shallow.
  for(const w of _waterBodies){
    const bb=w.bb; let verts=0;
    if(T){ for(let z=T.z0+Math.ceil((bb[1]-T.z0)/sz)*sz; z<=bb[3]; z+=sz) for(let x=T.x0+Math.ceil((bb[0]-T.x0)/sx)*sx; x<=bb[2]; x+=sx){ if(pointInPolyFast(x,z,w.p)) verts++; } }
    if(verts>=2){ w.carve=true; w.y=w.rawC-0.45; w.bed=w.y-1.1; }
    else { let mx=w.rawC; for(const q of w.p) mx=Math.max(mx, terrainRaw(q[0],q[1])); w.carve=false; w.bed=null; w.y=mx+0.12; }
  }
  return _waterBodies;
}
function waterBodyAt(x,z){
  if(_waterBodies===null) getWaterBodies();
  for(const w of _waterBodies){ const bb=w.bb; if(x<bb[0]||x>bb[2]||z<bb[1]||z>bb[3]) continue; if(pointInPolyFast(x,z,w.p)) return w; }
  return null;
}
const CHUNK = 380;
const CHUNKS = new Map();
const chunkMeshes = [];
const NO_CAST = new Set(['groundMat','forestMat','lawnMat','yardMat','grassMat','cemeteryMat','fieldMat','allotMat','scrubMat','educationMat','retailGroundMat','industrialGroundMat','earthMat','plazaMat','asphaltMat','cycleMat','pavingMat','pavingDarkMat','curbMat','lotMat','parkingMat','pathMat','gravelMat','waterMat','markingMat','markingYellow',
  'pitchGreen','pitchGreen','pitchGrass','pitchRed','pitchClay','pitchSand','pitchBlue','pitchGrey','pitchMulti','trackRed','playRed','playSand','playGreen','playBlue','playGrey','playMulti','dogParkMat']);

function initRenderer(){
  canvas = $('gl');
  renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance', stencil:false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, ui.touch?1.35:1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc3ea);
  scene.fog = new THREE.Fog(0xc2d6ea, 200, 1550);
  camera = new THREE.PerspectiveCamera(58, window.innerWidth/window.innerHeight, 0.25, 6500);
  camera.position.set(-430, 28, 10);
  scene.add(camera);

  hemiLight = new THREE.HemisphereLight(0xcfe2ff, 0x655c4d, 1.0);
  scene.add(hemiLight);
  ambientLight = new THREE.AmbientLight(0xfff4e6, 0.16);
  scene.add(ambientLight);

  sunLight = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const sc = sunLight.shadow.camera;
  sc.left=-98; sc.right=98; sc.top=98; sc.bottom=-98; sc.near=1; sc.far=520; sc.updateProjectionMatrix();
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.055;
  sunLight.shadow.radius = 2.2;
  scene.add(sunLight);
  scene.add(sunLight.target);
}

function initSky(){
  skyMat = new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, depthTest:true, fog:false,
    uniforms:{
      topColor:{value:new THREE.Color('#2a68bd')}, horizonColor:{value:new THREE.Color('#b5d3ef')}, groundColor:{value:new THREE.Color('#dfe8ef')},
      sunDir:{value:new THREE.Vector3(0.4,0.7,0.3)}, moonDir:{value:new THREE.Vector3(-0.3,0.5,-0.4)},
      sunColor:{value:new THREE.Color('#fff2d8')}, glow:{value:1.0}, starAlpha:{value:0.0}, moonAlpha:{value:0.0}, time:{value:0.0}
    },
    vertexShader:`
      varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader:`
      precision highp float;
      varying vec3 vDir;
      uniform vec3 topColor, horizonColor, groundColor, sunDir, moonDir, sunColor;
      uniform float glow, starAlpha, moonAlpha, time;
      float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float stars(vec3 d){
        vec2 uv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0)));
        vec2 g = floor(uv*vec2(190.0, 105.0));
        float h = hash21(g);
        float s = smoothstep(0.994, 1.0, h);
        float tw = 0.65 + 0.35*sin(time*2.2 + h*80.0);
        return s*tw;
      }
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.52));
        col = mix(col, groundColor, smoothstep(0.0, -0.07, d.y));
        float sd = max(dot(d, sunDir), 0.0);
        col += sunColor * pow(sd, 260.0) * 0.85 * glow;
        col += sunColor * pow(sd, 22.0) * 0.14 * glow;
        float disc = smoothstep(0.99962, 0.99986, sd);
        col += sunColor * disc * 5.0 * glow;
        float md = max(dot(d, moonDir), 0.0);
        float mdisc = smoothstep(0.99950, 0.99976, md);
        col = mix(col, vec3(0.86, 0.92, 1.0), mdisc * 0.95 * moonAlpha);
        col += vec3(0.35, 0.5, 0.8) * pow(md, 140.0) * 0.35 * moonAlpha;
        float st = stars(d) * starAlpha * smoothstep(0.02, 0.22, d.y);
        col += vec3(0.85, 0.9, 1.0) * st;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const geo = new THREE.SphereGeometry(3000, 32, 20);
  skyMesh = new THREE.Mesh(geo, skyMat);
  skyMesh.frustumCulled = false; skyMesh.renderOrder = -100;
  scene.add(skyMesh);

  // painted clouds as soft billboards
  const cloudTex = [0,1].map(seed => makeTex(256,128,(x,W,H)=>{
    const rnd = mulberry32(700+seed); x.clearRect(0,0,W,H);
    for(let i=0;i<26;i++){
      const cx=40+rnd()*176, cy=62+ (rnd()-.5)*32, r=18+rnd()*34;
      const g=x.createRadialGradient(cx,cy,0,cx,cy,r); g.addColorStop(0,'rgba(255,255,255,.85)'); g.addColorStop(.55,'rgba(255,255,255,.38)'); g.addColorStop(1,'rgba(255,255,255,0)');
      x.fillStyle=g; x.beginPath(); x.ellipse(cx,cy,r*1.45,r*0.72,0,0,TAU); x.fill();
    }
  }));
  cloudGroup = new THREE.Group(); scene.add(cloudGroup);
  for(let i=0;i<30;i++){
    const rnd=mulberry32(900+i);
    const mat=new THREE.SpriteMaterial({map:cloudTex[i%2], transparent:true, opacity:0.55, depthWrite:false, fog:false, color:0xffffff});
    const sp=new THREE.Sprite(mat); const ang=rnd()*TAU, rad=550+rnd()*1100;
    sp.position.set(Math.cos(ang)*rad - 150, 170+rnd()*230, Math.sin(ang)*rad - 100);
    const sc=200+rnd()*300; sp.scale.set(sc, sc*(0.34+rnd()*0.14), 1); sp.renderOrder=-40;
    cloudGroup.add(sp); cloudSprites.push({sp, speed:2+rnd()*4, mat, baseY:sp.position.y, op:0.35+rnd()*0.35});
  }
}

// ---------- geometry batch helpers ----------
function batchAt(matName, x, z){
  if(!MATS[matName]){ console.warn('Unknown material', matName); matName='stoneGrey'; }
  const cx=Math.floor((x+100000)/CHUNK), cz=Math.floor((z+100000)/CHUNK); const key=cx+'_'+cz;
  let cell=CHUNKS.get(key); if(!cell){ cell=new Map(); CHUNKS.set(key,cell); }
  let B=cell.get(matName); if(!B){ B={p:[],n:[],u:[]}; cell.set(matName,B); }
  return B;
}
// Vertical separation of overlapping ground layers above the terrain mesh. With a 0.25 m near plane
// and layers 8-23 cm apart, roads/markings/land-use never z-fight with the terrain or each other
// (the cause of the flickering seen on the main menu and when the map/pause modal blurred the scene).
const GROUND_LIFT = {
  forestMat:0.08, lawnMat:0.085, yardMat:0.075, grassMat:0.075, cemeteryMat:0.085, allotMat:0.08, fieldMat:0.075, scrubMat:0.08,
  educationMat:0.10, retailGroundMat:0.10, industrialGroundMat:0.095, earthMat:0.095, plazaMat:0.19, parkingMat:0.14, soil:0.11, waterMat:0.08,
  asphaltMat:0.20, curbMat:0.18, pavingMat:0.20, pavingDarkMat:0.205, cycleMat:0.205, pathMat:0.19, gravelMat:0.19, lotMat:0.20,
  markingMat:0.24, markingYellow:0.24, lampGlow:0.26,
  pitchGreen:0.19, pitchGrass:0.19, pitchRed:0.19, pitchClay:0.19, pitchSand:0.19, pitchBlue:0.19, pitchGrey:0.19, pitchMulti:0.19,
  trackRed:0.19, playRed:0.19, playSand:0.19, playGreen:0.19, playBlue:0.19, playGrey:0.19, playMulti:0.19, dogParkMat:0.19
};
function addTriN(matName, a,b,c, ua,ub,uc, n, cx, cz){
  const B=batchAt(matName, cx??(a[0]+b[0]+c[0])/3, cz??(a[2]+b[2]+c[2])/3);
  const e=FOLLOW_TERRAIN ? terrainElev : null, lift=FOLLOW_TERRAIN ? (GROUND_LIFT[matName]||0) : 0;
  B.p.push(a[0], a[1]+(e?e(a[0],a[2]):0)+lift, a[2], b[0], b[1]+(e?e(b[0],b[2]):0)+lift, b[2], c[0], c[1]+(e?e(c[0],c[2]):0)+lift, c[2]);
  B.n.push(n[0],n[1],n[2], n[0],n[1],n[2], n[0],n[1],n[2]);
  B.u.push(ua[0],ua[1], ub[0],ub[1], uc[0],uc[1]);
}
function addQuadN(matName, a,b,c,d, ua,ub,uc,ud, n, cx, cz){
  const B=batchAt(matName, cx??(a[0]+b[0]+c[0]+d[0])/4, cz??(a[2]+b[2]+c[2]+d[2])/4);
  const e=FOLLOW_TERRAIN ? terrainElev : null, lift=FOLLOW_TERRAIN ? (GROUND_LIFT[matName]||0) : 0;
  const ay=a[1]+(e?e(a[0],a[2]):0)+lift, by=b[1]+(e?e(b[0],b[2]):0)+lift, cy=c[1]+(e?e(c[0],c[2]):0)+lift, dy=d[1]+(e?e(d[0],d[2]):0)+lift;
  B.p.push(a[0],ay,a[2], b[0],by,b[2], c[0],cy,c[2], a[0],ay,a[2], c[0],cy,c[2], d[0],dy,d[2]);
  B.n.push(n[0],n[1],n[2], n[0],n[1],n[2], n[0],n[1],n[2], n[0],n[1],n[2], n[0],n[1],n[2], n[0],n[1],n[2]);
  B.u.push(ua[0],ua[1], ub[0],ub[1], uc[0],uc[1], ua[0],ua[1], uc[0],uc[1], ud[0],ud[1]);
}
function addQuadAuto(matName, a,b,c,d, ua,ub,uc,ud, cx, cz){
  // normal from triangle a,b,c
  const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2], vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
  let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const l=Math.hypot(nx,ny,nz)||1; nx/=l; ny/=l; nz/=l;
  if(ny<0){ addQuadN(matName, a,d,c,b, ua,ud,uc,ub, [-nx,-ny,-nz], cx, cz); }
  else addQuadN(matName, a,b,c,d, ua,ub,uc,ud, [nx,ny,nz], cx, cz);
}
function addBox(matName, cx,cy,cz, sx,sy,sz, angle=0, uvScale=1, topMatName=null){
  const c=Math.cos(angle), s=Math.sin(angle); const hx=sx/2, hy=sy/2, hz=sz/2;
  const P=(lx,ly,lz)=>[cx + lx*c + lz*s, cy+ly, cz - lx*s + lz*c];
  const topMat = topMatName||matName;
  const UV=(w,h)=>[[0,0],[w/uvScale,0],[w/uvScale,h/uvScale],[0,h/uvScale]];
  // +x
  let a=P(hx,-hy,hz), b=P(hx,-hy,-hz), c2=P(hx,hy,-hz), d=P(hx,hy,hz);
  addQuadN(matName, a,b,c2,d, ...UV(sz,sy), [c,0,-s], cx, cz);
  // -x
  a=P(-hx,-hy,-hz); b=P(-hx,-hy,hz); c2=P(-hx,hy,hz); d=P(-hx,hy,-hz);
  addQuadN(matName, a,b,c2,d, ...UV(sz,sy), [-c,0,s], cx, cz);
  // +z
  a=P(-hx,-hy,hz); b=P(hx,-hy,hz); c2=P(hx,hy,hz); d=P(-hx,hy,hz);
  addQuadN(matName, a,b,c2,d, ...UV(sx,sy), [s,0,c], cx, cz);
  // -z
  a=P(hx,-hy,-hz); b=P(-hx,-hy,-hz); c2=P(-hx,hy,-hz); d=P(hx,hy,-hz);
  addQuadN(matName, a,b,c2,d, ...UV(sx,sy), [-s,0,-c], cx, cz);
  // +y
  a=P(-hx,hy,hz); b=P(hx,hy,hz); c2=P(hx,hy,-hz); d=P(-hx,hy,-hz);
  addQuadN(topMat, a,b,c2,d, ...UV(sx,sz), [0,1,0], cx, cz);
  // -y
  a=P(-hx,-hy,-hz); b=P(hx,-hy,-hz); c2=P(hx,-hy,hz); d=P(-hx,-hy,hz);
  addQuadN(matName, a,b,c2,d, ...UV(sx,sz), [0,-1,0], cx, cz);
}
function addPolygon(matName, pts, y, tile, cx=null, cz=null){
  if(pts.length<3) return;
  const contour = pts.map(p=>new THREE.Vector2(p[0],p[1]));
  let faces;
  try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch(e){ faces=[]; }
  if(!faces || !faces.length){ faces=[]; for(let i=1;i<pts.length-1;i++) faces.push([0,i,i+1]); }
  const nx0 = cx ?? centroid2(pts)[0], nz0 = cz ?? centroid2(pts)[1];
  // Big land-use polygons are recursively split so that their surface follows the real terrain smoothly.
  const emit=(A,B,C,depth)=>{
    const ab=Math.hypot(A[0]-B[0],A[1]-B[1]), bc=Math.hypot(B[0]-C[0],B[1]-C[1]), ca=Math.hypot(C[0]-A[0],C[1]-A[1]);
    if(FOLLOW_TERRAIN && depth<7 && Math.max(ab,bc,ca)>58){
      const abm=[(A[0]+B[0])/2,(A[1]+B[1])/2], bcm=[(B[0]+C[0])/2,(B[1]+C[1])/2], cam=[(C[0]+A[0])/2,(C[1]+A[1])/2];
      emit(A,abm,cam,depth+1); emit(abm,B,bcm,depth+1); emit(cam,bcm,C,depth+1); emit(abm,bcm,cam,depth+1); return;
    }
    const cr=(B[1]-A[1])*(C[0]-A[0]) - (B[0]-A[0])*(C[1]-A[1]); // xz cross of AB x AC (y-component negated)
    let a=[A[0],y,A[1]], b=[B[0],y,B[1]], c=[C[0],y,C[1]];
    if(cr<0){ [b,c]=[c,b]; } // ensure normal up
    addTriN(matName, a,b,c, [a[0]/tile,a[2]/tile],[b[0]/tile,b[2]/tile],[c[0]/tile,c[2]/tile], [0,1,0], nx0, nz0);
  };
  for(const f of faces){ emit(pts[f[0]], pts[f[1]], pts[f[2]], 0); }
}
function centroid2(p){ let x=0,z=0; for(const q of p){x+=q[0];z+=q[1];} return [x/p.length,z/p.length]; }
function signedArea2(p){ let s=0; for(let i=0;i<p.length;i++){ const a=p[i],b=p[(i+1)%p.length]; s+=a[0]*b[1]-b[0]*a[1]; } return s/2; }
function obb2D(p){
  let best=null; const n=p.length;
  const test=(ang)=>{ const ca=Math.cos(ang),sa=Math.sin(ang); let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9; for(const q of p){ const u=q[0]*ca+q[1]*sa, v=-q[0]*sa+q[1]*ca; if(u<u0)u0=u; if(u>u1)u1=u; if(v<v0)v0=v; if(v>v1)v1=v; } const area=(u1-u0)*(v1-v0); if(!best||area<best.area)best={area,ang,u0,u1,v0,v1}; };
  for(let i=0;i<n;i++){ const a=p[i],b=p[(i+1)%n]; test(Math.atan2(b[1]-a[1],b[0]-a[0])); }
  test(0);
  const cu=(best.u0+best.u1)/2, cv=(best.v0+best.v1)/2, ca=Math.cos(best.ang), sa=Math.sin(best.ang);
  let hw=(best.u1-best.u0)/2, hd=(best.v1-best.v0)/2, ang=best.ang;
  if(hd>hw){ [hw,hd]=[hd,hw]; ang+=Math.PI/2; }
  return {x:cu*ca-cv*sa, z:cu*sa+cv*ca, a:ang, hw, hd};
}

// ---------- ribbons & markings ----------
function addRibbon(matName, pts, width, y, tile=6, uStart=0){
  if(FOLLOW_TERRAIN){ // densify long segments so roads, paths and curbs hug the terrain
    const d=[]; for(let i=0;i<pts.length;i++){ const p=pts[i]; if(i===0){ d.push(p); continue; } const q=pts[i-1]; const len=Math.hypot(p[0]-q[0],p[1]-q[1]); const k=Math.ceil(len/36); for(let s=1;s<k;s++) d.push([q[0]+(p[0]-q[0])*s/k, q[1]+(p[1]-q[1])*s/k]); d.push(p); }
    if(d.length>pts.length) pts=d;
  }
  const n=pts.length; if(n<2) return;
  const L=[], R=[]; let dist=0; const cum=[0];
  for(let i=0;i<n;i++){
    let nx=0,nz=0, sx=0, sz=0;
    const dirs=[];
    if(i>0){ const dx=pts[i][0]-pts[i-1][0], dz=pts[i][1]-pts[i-1][1], l=Math.hypot(dx,dz)||1; dirs.push([dx/l,dz/l]); }
    if(i<n-1){ const dx=pts[i+1][0]-pts[i][0], dz=pts[i+1][1]-pts[i][1], l=Math.hypot(dx,dz)||1; dirs.push([dx/l,dz/l]); }
    let ax=0,az=0; for(const d of dirs){ ax+=d[0]; az+=d[1]; } const al=Math.hypot(ax,az)||1; ax/=al; az/=al;
    // right normal of average dir
    let rx=-az, rz=ax; let scale=1;
    if(dirs.length===2){ const d0=dirs[0]; rx=-d0[1]; rz=d0[0]; scale=1/Math.max(0.4, rx*(-az)+rz*ax); }
    const off=(width/2)*scale;
    L.push([pts[i][0]+rx*off, pts[i][1]+rz*off]); R.push([pts[i][0]-rx*off, pts[i][1]-rz*off]);
    if(i>0){ const dd=Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); dist+=dd; cum.push(dist); }
  }
  for(let i=0;i<n-1;i++){
    if(cum[i+1]-cum[i]<0.01) continue;
    const a=[L[i][0],y,L[i][1]], b=[R[i][0],y,R[i][1]], c=[R[i+1][0],y,R[i+1][1]], d=[L[i+1][0],y,L[i+1][1]];
    const ua=uStart+cum[i]/tile, ub=uStart+cum[i+1]/tile, va=width/(2*tile), vc=-width/(2*tile);
    addQuadAuto(matName, a,b,c,d, [ua,va],[ua,vc],[ub,vc],[ub,va]);
  }
}
function offsetPolyline(pts, off){
  const n=pts.length, out=[];
  for(let i=0;i<n;i++){
    let rx=0,rz=0; const dirs=[];
    if(i>0){ const dx=pts[i][0]-pts[i-1][0], dz=pts[i][1]-pts[i-1][1], l=Math.hypot(dx,dz)||1; dirs.push([dx/l,dz/l]); }
    if(i<n-1){ const dx=pts[i+1][0]-pts[i][0], dz=pts[i+1][1]-pts[i][1], l=Math.hypot(dx,dz)||1; dirs.push([dx/l,dz/l]); }
    let ax=0,az=0; for(const d of dirs){ ax+=d[0]; az+=d[1]; } const al=Math.hypot(ax,az)||1; ax/=al; az/=al;
    let scale=1; if(dirs.length===2){ const d0=dirs[0]; rx=-d0[1]; rz=d0[0]; scale=1/Math.max(0.45, rx*(-az)+rz*ax); } else { rx=-az; rz=ax; }
    out.push([pts[i][0]+rx*off*scale, pts[i][1]+rz*off*scale]);
  }
  return out;
}
function addGroundStrip(matName, a, b, width, y){
  const dx=b[0]-a[0], dz=b[1]-a[1], len=Math.hypot(dx,dz); if(len<1e-4) return;
  if(FOLLOW_TERRAIN && len>38){ const n=Math.ceil(len/34); for(let k=0;k<n;k++){ const t0=k/n, t1=(k+1)/n; addGroundStrip(matName, [a[0]+dx*t0,a[1]+dz*t0], [a[0]+dx*t1,a[1]+dz*t1], width, y); } return; }
  const l=len||1; const rx=-dz/l*(width/2), rz=dx/l*(width/2);
  addQuadAuto(matName, [a[0]+rx,y,a[1]+rz],[a[0]-rx,y,a[1]-rz],[b[0]-rx,y,b[1]-rz],[b[0]+rx,y,b[1]+rz], [0,0],[1,0],[1,1],[0,1]);
}
function addDashedLine(pts, width, dash, gap, y, matName='markingMat', start=0){
  let on=true, rem=start>0?start:dash, move = start>0;
  for(let i=1;i<pts.length;i++){
    const ax=pts[i-1][0], az=pts[i-1][1], bx=pts[i][0], bz=pts[i][1]; const L=Math.hypot(bx-ax,bz-az); if(L<1e-4)continue;
    let pos=0;
    while(pos<L-1e-4){
      const step=Math.min(rem, L-pos);
      if(on){ const t0=pos/L, t1=(pos+step)/L; addGroundStrip(matName, [ax+(bx-ax)*t0, az+(bz-az)*t0], [ax+(bx-ax)*t1, az+(bz-az)*t1], width, y); }
      pos+=step; rem-=step;
      if(rem<=1e-4){ on=!on; rem=on?dash:gap; }
    }
  }
}
function addSolidLine(pts, width, y, matName='markingMat'){ for(let i=1;i<pts.length;i++) addGroundStrip(matName, pts[i-1], pts[i], width, y); }

// ---------- ground & land builders ----------
function buildTerrainMesh(){
  const T=TERRAIN;
  if(!T){ addQuadAuto('groundMat', [-3600,0,-3600],[-3600,0,3600],[3600,0,3600],[3600,0,-3600], [-400,-400],[-400,400],[400,400],[400,-400], 0, 0); return; }
  getWaterBodies();
  const sub=TERRAIN_SUB, nx=(T.nx-1)*sub+1, nz=(T.ny-1)*sub+1, sx=T.dx/sub, sz=T.dz/sub;
  const pos=new Float32Array(nx*nz*3), uv=new Float32Array(nx*nz*2);
  for(let j=0;j<nz;j++){
    const z=T.z0+j*sz;
    for(let i=0;i<nx;i++){
      const x=T.x0+i*sx; const y=terrainElev(x,z);
      const k=(j*nx+i)*3; pos[k]=x; pos[k+1]=y; pos[k+2]=z;
      const u=(j*nx+i)*2; uv[u]=x/10; uv[u+1]=z/10;
    }
  }
  const idx=new Uint32Array((nx-1)*(nz-1)*6); let ii=0;
  for(let j=0;j<nz-1;j++) for(let i=0;i<nx-1;i++){
    const a=j*nx+i, b=(j+1)*nx+i, c=j*nx+i+1, d=(j+1)*nx+i+1;
    idx[ii++]=a; idx[ii++]=b; idx[ii++]=c; idx[ii++]=b; idx[ii++]=d; idx[ii++]=c;
  }
  const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos,3)); g.setAttribute('uv', new THREE.BufferAttribute(uv,2)); g.setIndex(new THREE.BufferAttribute(idx,1)); g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g, MATS.groundMat); mesh.receiveShadow=true; mesh.name='terrain_mesh'; mesh.matrixAutoUpdate=false; mesh.updateMatrix(); scene.add(mesh);
  window.__terrainMesh=mesh;
}
function buildGroundAndLand(){
  // real DEM terrain mesh (SRTM 90 m, 3x3 subdivisions, lake basins carved under water polygons)
  buildTerrainMesh();
  let waterIdx=0;
  for(const l of W.land){
    const p=l.p; if(!p||p.length<3) continue;
    let mat='yardMat', tile=8, y=0.012;
    switch(l.c){
      case 'forest': mat='forestMat'; tile=8; y=0.013; break;
      case 'park': mat='lawnMat'; tile=7; y=0.014; break;
      case 'grass': mat='grassMat'; tile=8; y=0.012; break;
      case 'residential': mat='yardMat'; tile=9; y=0.010; break;
      case 'allotments': mat='allotMat'; tile=7; y=0.013; break;
      case 'farmland': mat='fieldMat'; tile=9; y=0.012; break;
      case 'scrub': mat='scrubMat'; tile=8; y=0.013; break;
      case 'cemetery': mat='cemeteryMat'; tile=7; y=0.014; break;
      case 'education': mat='educationMat'; tile=6; y=0.03; break;
      case 'retail': mat='retailGroundMat'; tile=6; y=0.03; break;
      case 'industrial': mat='industrialGroundMat'; tile=7; y=0.028; break;
      case 'construction': mat='earthMat'; tile=6; y=0.026; break;
      case 'religious': mat='plazaMat'; tile=2.4; y=0.03; break;
      case 'water': mat='waterMat'; tile=14; y=0.022; break;
      case 'pitch': mat=pitchMatFor(l); tile=pitchTile(mat); y=0.036; break;
      case 'track': mat='trackRed'; tile=5; y=0.036; break;
      case 'playground': mat=playgroundMatFor(l); tile=playgroundTile(mat); y=0.038; break;
      case 'dog_park': mat='dogParkMat'; tile=6; y=0.036; break;
      case 'fitness': mat='pitchGrey'; tile=4; y=0.038; break;
      case 'sports_centre': case 'stadium': mat='pitchGreen'; tile=6; y=0.036; break;
      default: continue;
    }
    if(l.c==='water'){
      // lakes and ponds keep a flat water table (carved lakes at their local level, small ponds just above the terrain)
      const wb=getWaterBodies()[waterIdx++]||{y:terrainRaw(centroid2(p)[0],centroid2(p)[1])-0.45}; const wy=wb.y;
      FOLLOW_TERRAIN=false; addPolygon('waterMat', p, wy+0.03, tile, l._cx??undefined, l._cz??undefined); FOLLOW_TERRAIN=true;
      continue;
    }
    addPolygon(mat, p, y, tile, l._cx??undefined, l._cz??undefined);
    if(l.c==='pitch'||l.c==='track'||l.c==='playground'||l.c==='dog_park') landFeatures(l, y);
  }
  // parking lots
  for(const pk of W.parkings) addPolygon('parkingMat', pk.p, 0.033, 6);
  // waterways
  for(const ww of W.waterways){ const w = ww.c==='stream'?3.2:ww.c==='canal'?4.2:1.4; addRibbon('waterMat', ww.p, w, 0.025, 6); }
  // pitch markings
  for(const l of W.land){ if(l.c==='pitch') addPitchMarkings(l); }
  // cemetery gravestones (built via addBox -> follow terrain automatically)
  buildCemeteryStones();
}
function pitchMatFor(l){
  const sp=(l.sp||'').toLowerCase(), sf=(l.sf||'').toLowerCase();
  if(sp.includes('basketball')) return 'pitchRed';
  if(sp.includes('tennis')) return 'pitchClay';
  if(sp.includes('volleyball')) return 'pitchSand';
  if(sp.includes('multi')) return 'pitchMulti';
  if(sp.includes('workout')||sp.includes('gymnastics')||sp.includes('athletics')) return 'pitchGrey';
  if(/asphalt|tartan|rubber/.test(sf)) return 'pitchRed';
  if(/sand/.test(sf)) return 'pitchSand';
  if(/grass|ground|unpaved/.test(sf)) return 'pitchGrass';
  return 'pitchGreen';
}
function pitchTile(m){ return ['pitchMulti','pitchRed','pitchGreen','pitchGrey'].includes(m)?4.5:6; }
function playgroundMatFor(l){
  const th=(l.th||'').toLowerCase(), sf=(l.sf||'').toLowerCase(); const h=(l.p[0]?hashStr(Math.round(l.p[0][0])+'_'+Math.round(l.p[0][1])):1);
  if(/rubber/.test(sf)) return h%2?'playRed':'playBlue';
  if(/sand/.test(sf)) return 'playSand';
  if(/castle/.test(th)) return 'playMulti';
  return ['playRed','playGreen','playBlue','playMulti','playSand'][h%5];
}
function playgroundTile(m){ return m==='playMulti'?4:3.2; }

function landFeatures(l, y){
  const o=obb2D(l.p); const cx=o.x, cz=o.z, rot=-o.a; const rnd=mulberry32(hashStr('feat'+Math.round(cx)+'_'+Math.round(cz)));
  if(l.c==='playground'){
    if(l.a<70 || !Number.isFinite(cx)) return;
    // equipment only for decent-sized playgrounds
    ensurePlayMats();
    const w=Math.min(o.hw*1.2, 5.5), d=Math.min(o.hd, 3.2);
    if(l.a>130 && Math.hypot(cx-propSpot[0],cz-propSpot[1])>35){
      if(o.hw>4.5 && o.hd>3.2){
        // swing set
        const sw=3.4, sd=1.4, sh=2.35; const lx=(rnd()-.5)*(o.hw*0.6), lz=(rnd()-.5)*(o.hd*0.6);
        const c=Math.cos(rot), s=Math.sin(rot); const W2=(u,v)=>[cx+u*c+v*s, cz-u*s+v*c];
        const p1=W2(lx-sw/2,lz), p2=W2(lx+sw/2,lz);
        const ang=Math.atan2(-(p2[1]-p1[1]), p2[0]-p1[0]);
        addBox('toyBlue', (p1[0]+p2[0])/2, sh, (p1[1]+p2[1])/2, sw+0.3, 0.11, 0.11, ang, 1);
        for(const px of [p1,p2]){ addBox('toyBlue', px[0], sh/2, px[1], 0.12, sh, 0.12, ang, 1); addBox('toyBlue', px[0], sh*0.98, px[1], 0.12, 0.12, sd, ang, 1); }
        for(const k of [-0.65,0.65]){ const q=[(p1[0]+p2[0])/2 + Math.cos(ang)*k, (p1[1]+p2[1])/2 - Math.sin(ang)*k];
          // two chains run from the top bar down to the seat (no gap between the chain and the seat)
          for(const side of [-0.18,0.18]){ const rx=q[0]+Math.cos(ang)*side, rz=q[1]-Math.sin(ang)*side; addBox('metalDark', rx, 1.455, rz, 0.028, 1.72, 0.028, ang, 1); }
          addBox(rnd()<.5?'toyYellow':'toyRed', q[0], 0.58, q[1], 0.52, 0.06, 0.22, ang, 1); }
      }
      if(o.hw>5 && rnd()<.7){
        // little slide tower + roof
        const lx=(rnd()-.5)*o.hw*0.5, lz=(rnd()-.5)*o.hd*0.5; const c=Math.cos(rot), s=Math.sin(rot); const W2=(u,v)=>[cx+u*c+v*s, cz-u*s+v*c];
        const q=W2(lx,lz); const col=rnd()<.5?'toyYellow':'toyRed';
        addBox('wood', q[0], 0.75, q[1], 1.25, 1.5, 1.25, rot, 1);
        addBox(col, q[0], 1.85, q[1], 1.7, 0.22, 1.7, rot, 1.25);
        addBox(col, q[0], 2.85, q[1], 0.16, 1.8, 0.16, rot, 1);
        // real tilted slide from the tower deck down to the ground (no floating slab)
        const q2=W2(lx, lz+1.91);
        const ramp=L_box(0.72,0.09,2.92,MATS.toyGreen,q2[0],0.70,q2[1],0,true); ramp.rotation.order='YXZ'; ramp.rotation.set(0.4636, rot, 0); scene.add(ramp);
        for(const sxx of [-0.3,0.3]){ const qs=W2(lx+sxx, lz+2.35); addBox('toyYellow', qs[0], 0.22, qs[1], 0.1, 0.44, 0.1, rot, 1); }
        addColliderRectLocal(q[0],q[1],rot,0,0,1.35,1.35,2.0);
        const qc=W2(lx, lz+1.7); addColliderRectLocal(qc[0],qc[1],rot,0,0,1.0,2.9,1.6);
      }
    }
  } else if(l.c==='dog_park' && l.a>120){
    // hoops and a ramp for the dog park
    const col='toyYellow'; const loc=(u,v)=>{ const c=Math.cos(rot),s=Math.sin(rot); return [cx+u*c+v*s, cz-u*s+v*c]; };
    for(let k=-1;k<=1;k+=2){ const q=loc(k*Math.min(3,o.hw*0.35),0); addBox('toyYellow', q[0], 0.95, q[1], 0.14, 1.9, 0.14, rot, 1); addBox('toyYellow', q[0], 1.85, q[1], 0.14, 0.14, 1.4, rot, 1); addBox('toyYellow', q[0], 1.15, q[1], 0.12, 1.15, 0.12, rot, 1); }
  }
}
let playMatsEnsured=false;
function ensurePlayMats(){
  if(playMatsEnsured) return; playMatsEnsured=true;
  const defs={toyRed:'#d8503f',toyYellow:'#f0bb3f',toyBlue:'#3e7fbb',toyGreen:'#4f9e6b',cropGreen:'#6e9c4f'};
  for(const [k,c] of Object.entries(defs)){ if(!MATS[k]) std(k,{color:c,roughness:.65,metalness:.05}); }
}
function addPitchMarkings(l){
  const sp=(l.sp||'').toLowerCase(); if(!(sp==='soccer'||sp==='multi'||sp.includes('football'))) return; if(l.a<250) return;
  const o=obb2D(l.p); const rot=-o.a; const y=0.0405; const w=0.12;
  const c=Math.cos(rot), s=Math.sin(rot); const P=(u,v)=>[o.x+u*c+v*s, o.z-u*s+v*c];
  const hw=o.hw-1.3, hd=o.hd-1.3; if(hw<4||hd<3) return;
  const seg=(u1,v1,u2,v2)=>addGroundStrip('markingMat', P(u1,v1), P(u2,v2), w, y);
  seg(-hw,-hd,hw,-hd); seg(hw,-hd,hw,hd); seg(hw,hd,-hw,hd); seg(-hw,hd,-hw,-hd);
  seg(0,-hd,0,hd);
}
function buildCemeteryStones(){
  let count=0;
  for(const l of W.land){
    if(l.c!=='cemetery'||l.a<4000||Math.hypot(centroid2(l.p)[0],centroid2(l.p)[1])>1300) continue;
    const o=obb2D(l.p); const rot=-o.a; const c=Math.cos(rot), s=Math.sin(rot); const rnd=mulberry32(hashStr('cem'+Math.round(o.x)));
    const stepU=4.2, stepV=6.2;
    for(let u=-o.hw+3; u<=o.hw-3; u+=stepU) for(let v=-o.hd+3; v<=o.hd-3; v+=stepV){
      if(rnd()<0.36) continue; const uu=u+(rnd()-.5)*1.2, vv=v+(rnd()-.5)*1.2;
      const x=o.x+uu*c+vv*s, z=o.z-uu*s+vv*c;
      if(!pointInPolyFast(x,z,l.p)) continue;
      const h=0.65+rnd()*0.55, w=0.42+rnd()*0.22, d=0.16;
      const mA=rnd()<.5?'stoneGrey':'stoneDark'; const ang=rot+(rnd()<.5?0:Math.PI/2)+(rnd()-.5)*0.12;
      addBox(mA, x, 0.03+h/2, z, w, h, d, ang, 1);
      if(rnd()<.3){ addBox(mA, x, 0.03+h+0.22, z, w*0.85, 0.1, d, ang, 1); addBox(mA, x, 0.03+h+0.34, z, 0.1, 0.46, d, ang, 1); }
      if(++count>420) return;
    }
  }
}
function pointInPolyFast(x,z,p){ let inside=false; for(let i=0,j=p.length-1;i<p.length;j=i++){ const xi=p[i][0],zi=p[i][1],xj=p[j][0],zj=p[j][1]; if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi)+xi)) inside=!inside; } return inside; }

// ---------- roads ----------
const MOTOR_CLASSES = new Set(['trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','unclassified','service','living_street']);
function buildRoads(){
  const lamps=[];
  let ridx=0;
  for(const r of W.roads){
    const pts=r.p; if(!pts||pts.length<2) continue; const c=r.c; const jitter=(ridx%13)*0.00055; ridx++;
    if(MOTOR_CLASSES.has(c)){
      const major=['trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link'].includes(c);
      const unpaved=/unpaved|compacted|ground|gravel|dirt/.test(r.su||'');
      const yBase=0.053+jitter;
      if(c==='service' || c==='living_street'){
        addRibbon(r.su&&unpaved?'pathMat':'asphaltMat', pts, r.w, yBase, 6);
      } else {
        if(c!=='trunk_link'&&c!=='primary_link'&&c!=='tertiary_link'&&c!=='secondary_link') addRibbon('curbMat', pts, r.w+0.85, 0.049+jitter, 2.4);
        addRibbon(unpaved?'pathMat':'asphaltMat', pts, r.w, yBase, 7);
        if(!unpaved) addRoadMarkings(r, pts, yBase+0.0065);
      }
      if(c==='trunk'||c==='primary'||c==='secondary'||c==='tertiary'||c==='trunk_link'||c==='primary_link'||c==='secondary_link'||c==='tertiary_link') addLampsAlong(r, lamps, major);
      else if(c==='residential'||c==='unclassified') addLampsAlong(r, lamps, false);
    } else if(c==='pedestrian'){
      addRibbon('plazaMat', pts, r.w, 0.048+jitter, 2.4);
    } else if(c==='footway'){
      addRibbon('pavingMat', pts, r.w, 0.043+jitter, 2.4);
    } else if(c==='steps'){
      addRibbon('pavingDarkMat', pts, r.w, 0.044+jitter, 1.2);
    } else if(c==='cycleway'){
      addRibbon('cycleMat', pts, r.w, 0.0445+jitter, 4);
    } else if(c==='path'){
      addRibbon('pathMat', pts, r.w, 0.042+jitter, 4);
    } else if(c==='track'){
      addRibbon('gravelMat', pts, r.w, 0.042+jitter, 3.5);
    } else if(c==='construction'){
      addRibbon('earthMat', pts, r.w, 0.04+jitter, 5);
    }
  }
  // pedestrian crossings
  for(const cr of W.crossings){
    const dirx=cr.nx, dirz=cr.nz, px=-dirz, pz=dirx; const n=Math.max(2, Math.floor(cr.w/1.1));
    for(let k=-Math.floor(n/2); k<=Math.floor(n/2)+ (n%2?0:-1)+1; k++){
      const off=k*1.06; if(Math.abs(off)>cr.w/2-0.35) continue;
      const cx=cr.x+px*off, cz=cr.z+pz*off;
      addGroundStrip('markingMat', [cx-dirx*1.75, cz-dirz*1.75], [cx+dirx*1.75, cz+dirz*1.75], 0.56, 0.0665);
    }
  }
  buildLampPools(lamps);
}
function addRoadMarkings(r, pts, y){
  const c=r.c, w=r.w, ln=r.ln||0;
  const main = c==='trunk'||c==='primary'||c==='secondary'||c==='tertiary';
  if(!main && c!=='residential' && c!=='unclassified') return;
  // center & lane lines
  if(!r.ow){
    if(main || ln>=2 || c==='residential' || c==='unclassified'){
      addDashedLine(pts, 0.14, c==='residential'?2.0:3.0, c==='residential'?7.0:6.0, y, 'markingMat');
    }
    const maxK=Math.floor((w/2-1.1)/3.15);
    for(let k=1;k<=maxK;k++){ for(const sgn of [-1,1]){ addDashedLine(offsetPolyline(pts, sgn*k*3.15), 0.11, 2.5, 6.0, y, 'markingMat'); } }
    if(main && w>=9.5){
      addSolidLine(offsetPolyline(pts, w/2-0.55), 0.12, y, 'markingMat');
      addSolidLine(offsetPolyline(pts, -(w/2-0.55)), 0.12, y, 'markingMat');
    }
  } else {
    const lanes = ln>=2 ? ln : (w>=11?2:1);
    if(lanes>=2){
      if(lanes===2) addDashedLine(pts, 0.13, 2.5, 5.5, y, 'markingMat');
      else {
        for(let k=1;k<lanes;k++){ const off=-w/2 + w*k/lanes; const p2=offsetPolyline(pts, off); addDashedLine(p2, 0.12, 2.5, 5.5, y, 'markingMat'); }
      }
    }
    if(main && w>=9.5){
      addSolidLine(offsetPolyline(pts, w/2-0.55), 0.12, y, 'markingMat');
      addSolidLine(offsetPolyline(pts, -(w/2-0.55)), 0.12, y, 'markingMat');
    }
  }
}
function addLampsAlong(r, lamps, major){
  if(r.len<14) return; const spacing=major?32:44; const pts=r.p;
  // only denser inside the main playable core
  const midx=(pts[0][0]+pts[pts.length-1][0])/2, midz=(pts[0][1]+pts[pts.length-1][1])/2;
  if(Math.hypot(midx,midz)>1180) return;
  let side = 1, carry = 10 + (r.id%3)*5;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1], b=pts[i]; const L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(L<0.3) continue;
    const dx=(b[0]-a[0])/L, dz=(b[1]-a[1])/L; let d=carry;
    while(d<L){
      const bx=a[0]+dx*d, bz=a[1]+dz*d; const rx=-dz, rz=dx; const off=r.w/2+1.75;
      const px=bx+rx*side*off, pz=bz+rz*side*off;
      if(pointInBuildingFast(px,pz,0.5)<0){
        const ang=Math.atan2(-dz,dx); // local +x along road, local +z = right
        addBox('lampPole', px, 3.9, pz, 0.17, 7.8, 0.17, ang, 1);
        addColliderCircleLocal(px,pz,0,0,0.26,6,8);
        addBox('lampPole', px- rx*side*0.9, 7.72, pz- rz*side*0.9, 0.11, 0.11, 1.9, ang, 1); // arm toward road
        const hx=px-rx*side*1.75, hz=pz-rz*side*1.75;
        addBox('lampHead', hx, 7.64, hz, 0.62, 0.1, 0.28, ang, 1);
        lamps.push([hx,hz]);
        if(major && r.w>=10){
          // second arm over sidewalk
          addBox('lampPole', px+rx*side*0.9, 7.72, pz+rz*side*0.9, 0.11, 0.11, 1.9, ang, 1);
          const hx2=px+rx*side*1.75, hz2=pz+rz*side*1.75; addBox('lampHead', hx2, 7.64, hz2, 0.62, 0.1, 0.28, ang, 1);
        }
      }
      d+=spacing; side=-side;
    }
    carry=d-L;
  }
}
function buildLampPools(lamps){
  window.__lampCount = lamps.length; window.__lampPositions = lamps;
  if(!lamps.length) return;
  const geo=new THREE.PlaneGeometry(1,1); geo.rotateX(-Math.PI/2);
  const mat=MATS.lampGlow; mat.depthWrite=false; mat.fog=true;
  lampPoolMesh=new THREE.InstancedMesh(geo, mat, lamps.length);
  const m=new THREE.Matrix4(), q=new THREE.Quaternion(), p=new THREE.Vector3(), s=new THREE.Vector3();
  lamps.forEach((l,i)=>{ p.set(l[0], terrainElev(l[0],l[1])+0.071+(GROUND_LIFT.lampGlow||0), l[1]); s.set(15,1,15); q.identity(); m.compose(p,q,s); lampPoolMesh.setMatrixAt(i,m); });
  lampPoolMesh.instanceMatrix.needsUpdate=true; lampPoolMesh.renderOrder=3; lampPoolMesh.frustumCulled=false; scene.add(lampPoolMesh);
  window.__lampCount = lamps.length; window.__lampPositions = lamps;
}

// ---------- simple fast building lookup while constructing (before colliders) ----------
const bGridFast = new Map(); const BG_FAST=40;
function initFastBuildingGrid(){
  bGridFast.clear(); W.buildings.forEach((b,i)=>{ const [x0,z0,x1,z1]=b.bb; for(let gx=Math.floor(x0/BG_FAST); gx<=Math.floor(x1/BG_FAST); gx++) for(let gz=Math.floor(z0/BG_FAST); gz<=Math.floor(z1/BG_FAST); gz++){ const k=gx+','+gz; if(!bGridFast.has(k)) bGridFast.set(k,[]); bGridFast.get(k).push(i); } });
}
function nearbyBuildingsFast(x,z,r=42){ const out=[]; for(let gx=Math.floor((x-r)/BG_FAST); gx<=Math.floor((x+r)/BG_FAST); gx++) for(let gz=Math.floor((z-r)/BG_FAST); gz<=Math.floor((z+r)/BG_FAST); gz++){ const a=bGridFast.get(gx+','+gz); if(a) for(const i of a) out.push(i); } return out; }
function pointInBuildingFast(x,z,margin=0){ for(const i of nearbyBuildingsFast(x,z,Math.max(margin+2,6))){ const b=W.buildings[i]; if(b.bb[0]-margin>x||b.bb[2]+margin<x||b.bb[1]-margin>z||b.bb[3]+margin<z) continue; if(b.k==='canopy') continue; if(pointInPolyFast(x,z,b.p)) return i; } return -1; }

// ---------- finalize chunks into meshes ----------
function finalizeChunks(){
  for(const [key,cell] of CHUNKS){
    for(const [matName,B] of cell){
      if(!B.p.length) continue;
      const g=new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p,3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n,3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u,2));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh=new THREE.Mesh(g, MATS[matName]);
      mesh.matrixAutoUpdate=false; mesh.updateMatrix();
      mesh.castShadow = !NO_CAST.has(matName) && !MATS[matName].transparent;
      mesh.receiveShadow = true;
      mesh.name = 'chunk_'+matName;
      scene.add(mesh); chunkMeshes.push(mesh);
    }
  }
  CHUNKS.clear();
}
