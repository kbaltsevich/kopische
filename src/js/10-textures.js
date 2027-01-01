// ============================================================================
//  Procedural textures & materials (no external image assets required)
// ============================================================================
let ANISO = 4;
const TEX = {};
const MATS = {};
const FACADE_CACHE = {};
const FACADE_MATS = [];
const SEASON_KEYS = ['spring','summer','autumn','winter'];
const SEASON_MATS = []; // {mat, maps:{spring,summer,autumn,winter}, tints?}

const PANEL_PALETTES = {
  graphite_teal:['#3d444b','#2f9fa0'], graphite_orange:['#3e4045','#d1602d'], white_green:['#e8ebe6','#63b24c'],
  white_teal:['#e5eae9','#2f8f99'], grey_orange:['#8b9096','#cf6a3a'], brick_umber:['#a26a4d','#6d4b3c'],
  charcoal_white:['#34383d','#e7e5df'], sand_mustard:['#d5c5a6','#c99a32'], white_lime:['#eceee7','#9bcf3f'],
  sage_cream:['#8d9c8a','#e8e2d4'], navy_cream:['#34475d','#d9d3c4'], warmgray_green:['#b8b2a6','#5a8f64'],
  lightgray_blue:['#d4d8dc','#4e7fa4'], terracotta_cream:['#b55a3f','#eee4d2']
};
const STYLE_SPECS = {
  plaster_white:{type:'house',wall:'#e9e3d6',frame:'#ffffff',pat:'plaster',door:'#5b4636'},
  plaster_beige:{type:'house',wall:'#d8c3a0',frame:'#fbf7ee',pat:'plaster',door:'#59402f'},
  brick_red:{type:'house',wall:'#9c5a45',frame:'#f4efe6',pat:'brick',door:'#3d2c22'},
  wood_dark:{type:'house',wall:'#7a5a41',frame:'#ede6d9',pat:'wood',door:'#402d20'},
  wood_light:{type:'house',wall:'#b89b76',frame:'#fbf6ea',pat:'wood',door:'#5e412c'},
  terracotta:{type:'house',wall:'#b56b4d',frame:'#f1e8da',pat:'plaster',door:'#3c2a22'},
  sage:{type:'house',wall:'#9aa694',frame:'#f5f3ea',pat:'plaster',door:'#3f332b'},
  grey_modern:{type:'house',wall:'#8d9196',frame:'#eceff0',pat:'panel',door:'#22262b'},
  garage_brick:{type:'garage',wall:'#9a6a54'}, garage_grey:{type:'garage',wall:'#8a8d90'},
  shed_wood:{type:'shed',wall:'#8b6b4f'}, shed_metal:{type:'shed',wall:'#7d858c'},
  parking_concrete:{type:'parking',wall:'#b4b6b5'}, parking_concrete2:{type:'parking',wall:'#9fa4a8'},
  school_white:{type:'school',wall:'#e7ebec',accent:'#5b86ad'}, school_green:{type:'school',wall:'#e8ece8',accent:'#73b25a'},
  school_blue:{type:'school',wall:'#e6ebf0',accent:'#4e8fc0'}, school_yellow:{type:'school',wall:'#efece2',accent:'#e7bf45'},
  kg_yellow:{type:'kg',wall:'#f2e3a4',accent:'#f08b3e'}, kg_green:{type:'kg',wall:'#cfe4b5',accent:'#f2b63c'},
  kg_orange:{type:'kg',wall:'#f1c19f',accent:'#58a9c4'}, kg_blue:{type:'kg',wall:'#bcdcec',accent:'#f4c84a'},
  hospital_white:{type:'hospital',wall:'#eef1f3',accent:'#4c9ad4'},
  clinic_white:{type:'hospital',wall:'#f0f1ef',accent:'#5cb7a8'}, clinic_teal:{type:'hospital',wall:'#dbe9e7',accent:'#2f8f99'},
  retail_glass:{type:'storefront',wall:'#2e3742',accent:'#f0a63a'}, retail_grey:{type:'storefront',wall:'#858b92',accent:'#e65d3c'},
  retail_sosedi:{type:'storefront',wall:'#dfe5e6',accent:'#7fb541'},
  retail_warm:{type:'storefront',wall:'#c9b394',accent:'#3c8c7a'}, retail_blue:{type:'storefront',wall:'#314a63',accent:'#66c5d0'},
  office_glass:{type:'office',wall:'#3e5a70',accent:'#78b8d4'}, office_white:{type:'office',wall:'#e6e9ea',accent:'#9aa7b2'},
  office_dark:{type:'office',wall:'#343a41',accent:'#5b9eb0'}, office_beige:{type:'office',wall:'#c8bca7',accent:'#8c7257'},
  ind_grey:{type:'industrial',wall:'#8f969b'}, ind_blue:{type:'industrial',wall:'#6b8299'}, ind_beige:{type:'industrial',wall:'#bfb39c'}, ind_brick:{type:'industrial',wall:'#96604d'},
  sport_blue:{type:'sports',wall:'#1c84d6',accent:'#e77b2b'}, sport_white:{type:'sports',wall:'#e8ebed',accent:'#f0a13b'},
  low_office:{type:'lowrise',wall:'#d9dde0',accent:'#4b95b5'}, low_brick:{type:'lowrise',wall:'#9a6650',accent:'#e9dcc9'},
  low_white:{type:'lowrise',wall:'#edeae2',accent:'#d1833e'}, low_dark:{type:'lowrise',wall:'#414951',accent:'#d7b25a'},
  low_green:{type:'lowrise',wall:'#9aab97',accent:'#f0e8d7'}
};

function cssToHex(c){ if(c[0]==='#') return c; const col=new THREE.Color(c); return '#'+col.getHexString(); }
function shade(hex,amt){
  const c=new THREE.Color(hex); const hsl={}; c.getHSL(hsl); hsl.l=clamp(hsl.l+amt,0,1); hsl.s=clamp(hsl.s,0,1); c.setHSL(hsl.h,hsl.s,hsl.l); return '#'+c.getHexString();
}
function isLight(hex){ const c=new THREE.Color(hex); return (c.r*0.299+c.g*0.587+c.b*0.114)>0.55; }
function rgba(hex,a){ const c=new THREE.Color(hex); return `rgba(${Math.round(c.r*255)},${Math.round(c.g*255)},${Math.round(c.b*255)},${a})`; }

function makeTex(w,h,draw,linear){
  const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d'); draw(x,w,h);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace = linear?THREE.NoColorSpace:THREE.SRGBColorSpace; t.anisotropy=ANISO; return t;
}
// LEGO / Minecraft style pixel-art texture: painters draw in their usual 256-unit space, but the canvas is 64x64
// and sampled with NEAREST, so every window, panel and brick becomes a chunky 4-pixel voxel block.
function makePixelTex(draw){
  const c=document.createElement('canvas'); c.width=32; c.height=32; const x=c.getContext('2d');
  x.imageSmoothingEnabled=false; x.scale(0.125,0.125); draw(x);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.SRGBColorSpace;
  t.magFilter=THREE.NearestFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.anisotropy=Math.min(2,ANISO); return t;
}
function speckle(x,W,H,colors,count,rng,minS=1,maxS=3,alpha=0.25){
  for(let i=0;i<count;i++){
    const cx=rng()*W, cy=rng()*H, w=minS+rng()*(maxS-minS), h=minS+rng()*(maxS-minS), c=colors[Math.floor(rng()*colors.length)];
    x.globalAlpha=alpha*(0.4+rng()*0.6); x.fillStyle=c;
    for(const dx of [-W,0,W]) for(const dy of [-H,0,H]){ x.beginPath(); x.ellipse(cx+dx,cy+dy,w,h,rng()*3,0,TAU); x.fill(); }
  }
  x.globalAlpha=1;
}
function softPatches(x,W,H,colors,count,rng,minR=30,maxR=90,alpha=0.12){
  for(let i=0;i<count;i++){
    const cx=rng()*W, cy=rng()*H, r=minR+rng()*(maxR-minR), c=colors[Math.floor(rng()*colors.length)];
    for(const dx of [-W,0,W]) for(const dy of [-H,0,H]){
      const g=x.createRadialGradient(cx+dx,cy+dy,0,cx+dx,cy+dy,r); g.addColorStop(0,rgba(c,alpha)); g.addColorStop(1,rgba(c,0));
      x.fillStyle=g; x.fillRect(cx+dx-r,cy+dy-r,r*2,r*2);
    }
  }
}

// ---------- ground / surface textures ----------
function grassTex(base, dark, light, flower, seed){
  return makeTex(256,256,(x,W,H)=>{
    const rnd=mulberry32(seed); x.fillStyle=base; x.fillRect(0,0,W,H);
    softPatches(x,W,H,[dark,light,base],16,rnd,36,95,0.16);
    // short blades
    for(let i=0;i<1500;i++){ const px=rnd()*W, py=rnd()*H, len=2+rnd()*5, ang=-1.57+(rnd()-.5)*0.9; x.strokeStyle=rgba(rnd()<.5?dark:light, .1+rnd()*.2); x.lineWidth=0.8+rnd()*1.2; for(const dx of [-W,0,W]) for(const dy of [-H,0,H]){ x.beginPath(); x.moveTo(px+dx,py+dy); x.lineTo(px+dx+Math.cos(ang)*len,py+dy+Math.sin(ang)*len); x.stroke(); } }
    speckle(x,W,H,[light,dark],450,rnd,0.8,2.2,0.3);
    if(flower){ for(let i=0;i<flower;i++){ const px=rnd()*W, py=rnd()*H; const col=rnd()<.55?'#fff6d8':(rnd()<.5?'#ffe37a':'#e6c3e8'); x.fillStyle=col; for(const dx of [-W,0,W]) for(const dy of [-H,0,H]){ x.beginPath(); x.arc(px+dx,py+dy,1.2+rnd()*1.1,0,TAU); x.fill(); } } }
  });
}
function snowTex(seed, heavy=true){
  return makeTex(256,256,(x,W,H)=>{
    const rnd=mulberry32(seed); x.fillStyle=heavy?'#e9eef4':'#dfe6ec'; x.fillRect(0,0,W,H);
    softPatches(x,W,H,['#c9d5e2','#f7fafc','#b9c8d9'],16,rnd,32,92,0.22);
    speckle(x,W,H,['#ffffff','#d3deea','#bfcfe0'],900,rnd,0.7,2.4,0.35);
    for(let i=0;i<120;i++){ const px=rnd()*W,py=rnd()*H; x.fillStyle='rgba(255,255,255,.85)'; x.fillRect(px,py,1.4,1.4); }
  });
}
function noiseTex(base, colors, seed, opts={}){
  return makeTex(opts.size||256, opts.size||256, (x,W,H)=>{
    const rnd=mulberry32(seed); x.fillStyle=base; x.fillRect(0,0,W,H);
    if(opts.patches) softPatches(x,W,H,colors,opts.patches,rnd,28,80,0.13);
    speckle(x,W,H,colors,opts.count||1400,rnd,opts.minS||0.8,opts.maxS||2.6,opts.alpha||0.28);
  });
}
function pavingTex(base, seed, dark=false){
  return makeTex(256,256,(x,W,H)=>{
    const rnd=mulberry32(seed); const cols=4, rows=8, bw=256/cols, bh=256/rows;
    x.fillStyle=shade(base,-0.22); x.fillRect(0,0,W,H);
    for(let r=0;r<rows;r++) for(let c=-1;c<cols+1;c++){
      const off=(r%2)*bw*0.5; const px=c*bw+off+1.5, py=r*bh+1.5, w=bw-3, h=bh-3;
      const v=(rnd()-.5)*0.07; x.fillStyle=shade(base,v); x.fillRect(px,py,w,h);
      x.fillStyle='rgba(255,255,255,.08)'; x.fillRect(px,py,w,1.5);
    }
    speckle(x,W,H,[dark?'#3a3d40':'#f2f2ee',dark?'#6a6e72':'#8f9498'],500,rnd,0.7,2,0.18);
  });
}
function drawAsphalt(x,W,H,rng,base='#4b4f55',colors=['#6d7279','#2d3035','#868b91','#3b3e43']){
  x.fillStyle=base; x.fillRect(0,0,W,H); softPatches(x,W,H,colors,10,rng,30,90,0.12);
  speckle(x,W,H,colors,2200,rng,0.6,2.2,0.32);
  // faint cracks / repaired seams
  x.strokeStyle='rgba(20,22,25,.25)'; x.lineWidth=1;
  for(let k=0;k<3;k++){ let px=rng()*W,py=rng()*H; x.beginPath(); x.moveTo(px,py); for(let s=0;s<7;s++){px+=(rng()-.5)*36;py+=rng()*22;x.lineTo(px,py);} x.stroke(); }
}
function waterTex(seed){
  return makeTex(256,256,(x,W,H)=>{
    const rnd=mulberry32(seed); const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,'#2f7f9e'); g.addColorStop(1,'#246a88'); x.fillStyle=g; x.fillRect(0,0,W,H);
    softPatches(x,W,H,['#4ca3bd','#1c5774','#6bc0d2'],14,rnd,24,80,0.22);
    for(let i=0;i<90;i++){ const px=rnd()*W, py=rnd()*H, w=8+rnd()*28; x.strokeStyle=`rgba(200,240,250,${0.06+rnd()*0.16})`; x.lineWidth=0.8+rnd()*1.2; for(const dx of [-W,0,W]) for(const dy of [-H,0,H]){ x.beginPath(); x.moveTo(px+dx,py+dy); x.quadraticCurveTo(px+dx+w*0.5,py+dy-3,px+dx+w,py+dy); x.stroke(); } }
  });
}
function iceTex(seed){
  return makeTex(256,256,(x,W,H)=>{
    const rnd=mulberry32(seed); x.fillStyle='#cfe3ee'; x.fillRect(0,0,W,H); softPatches(x,W,H,['#ffffff','#a9cadc','#e8f4fa'],16,rnd,30,90,0.3);
    x.strokeStyle='rgba(255,255,255,.7)'; x.lineWidth=1.1;
    for(let k=0;k<9;k++){ let px=rnd()*W,py=rnd()*H; x.beginPath(); x.moveTo(px,py); for(let s=0;s<5;s++){px+=(rnd()-.5)*70;py+=(rnd()-.5)*70;x.lineTo(px,py);} x.stroke(); }
    speckle(x,W,H,['#ffffff','#8fb6cc'],500,rnd,0.8,2.5,0.25);
  });
}
function roofSnowTex(){
  return makeTex(128,128,(x,W,H)=>{ const r=mulberry32(7); x.fillStyle='#edf2f7'; x.fillRect(0,0,W,H); softPatches(x,W,H,['#cdd9e5','#ffffff','#bccbd9'],8,r,20,55,0.28); speckle(x,W,H,['#ffffff','#c8d5e2'],300,r,0.8,2.4,0.3); });
}
function roofMetalTex(base, seed){
  return makeTex(128,128,(x,W,H)=>{
    const rnd=mulberry32(seed); x.fillStyle=base; x.fillRect(0,0,W,H);
    for(let i=0;i<8;i++){ const px=i*16; x.fillStyle=rgba('#000',.16); x.fillRect(px,0,2,H); x.fillStyle=rgba('#fff',.1); x.fillRect(px+2,0,1.5,H); }
    speckle(x,W,H,[shade(base,.1),shade(base,-.12)],220,rnd,0.8,2.4,0.22);
    const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,'rgba(255,255,255,.07)'); g.addColorStop(.5,'rgba(0,0,0,.02)'); g.addColorStop(1,'rgba(0,0,0,.12)'); x.fillStyle=g; x.fillRect(0,0,W,H);
  });
}
function roofFlatTex(){
  return makeTex(128,128,(x,W,H)=>{ const r=mulberry32(11); x.fillStyle='#4a4f55'; x.fillRect(0,0,W,H); softPatches(x,W,H,['#646a71','#33373c','#565c63'],8,r,18,50,0.25); speckle(x,W,H,['#777d84','#2e3236','#5c6268'],500,r,0.8,2.4,0.28); });
}

// ---------- generic window / glass helpers ----------
function glassRect(x,px,py,w,h,opt={}){
  const frame=opt.frame||'#eef0ef', fw=opt.fw??5, cols=opt.cols||1, rows=opt.rows||1, rnd=opt.rnd||Math.random;
  x.fillStyle=frame; x.fillRect(px-fw,py-fw,w+fw*2,h+fw*2);
  const g=x.createLinearGradient(px,py,px+w*.35,py+h); g.addColorStop(0,opt.top||'#7089a2'); g.addColorStop(.5,'#3b5267'); g.addColorStop(1,opt.bot||'#1c2a38');
  x.fillStyle=g; x.fillRect(px,py,w,h);
  x.save(); x.beginPath(); x.rect(px,py,w,h); x.clip();
  x.globalAlpha=.16; x.fillStyle='#d3e8f6'; x.beginPath(); x.moveTo(px-10,py+h*.8); x.lineTo(px+w*.5,py-10); x.lineTo(px+w*.82,py-10); x.lineTo(px+w*.1,py+h*.95); x.closePath(); x.fill();
  x.globalAlpha=.1; x.fillStyle='#0b131b'; x.beginPath(); x.moveTo(px+w*.62,py-5); x.lineTo(px+w*1.05,py-5); x.lineTo(px+w*1.05,py+h*.35); x.lineTo(px+w*.8,py+h); x.lineTo(px+w*.55,py+h); x.closePath(); x.fill(); x.restore();
  x.fillStyle=frame;
  for(let i=1;i<cols;i++) x.fillRect(px+Math.round(w*i/cols)-Math.max(1.5,fw*.32),py,Math.max(2,fw*.6),h);
  for(let j=1;j<rows;j++) x.fillRect(px,py+Math.round(h*j/rows)-Math.max(1.5,fw*.32),w,Math.max(2,fw*.6));
  // subtle sill shadow
  x.fillStyle='rgba(0,0,0,.22)'; x.fillRect(px-fw,py+h+fw,w+fw*2,3);
}
const LIT_COLORS=['#ffd58a','#ffe2a8','#f8c56d','#fff0c9','#ffdc94','#d7e6f5'];
function litPanes(x,px,py,w,h,cols,rows,seed,prob=0.58,frame=6){
  const rnd=mulberry32(seed); const cw=w/cols, ch=h/rows; let any=false;
  for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
    const on=rnd()<prob; if(!on) continue; any=true;
    const col=LIT_COLORS[Math.floor(rnd()*LIT_COLORS.length)];
    const gx=px+i*cw+frame, gy=py+j*ch+frame, gw=cw-frame*2, gh=ch-frame*2;
    const g=x.createLinearGradient(gx,gy,gx,gy+gh); g.addColorStop(0,col); g.addColorStop(1,shade(col,-0.25)); x.fillStyle=g; x.fillRect(gx,gy,gw,gh);
    if(rnd()<.45){ x.fillStyle='rgba(60,40,20,.25)'; x.fillRect(gx,gy,gw*(0.2+rnd()*0.25),gh); }
    if(rnd()<.3){ x.fillStyle='rgba(255,255,255,.25)'; x.fillRect(gx+gw*.15,gy+gh*.12,gw*.22,gh*.55); }
  }
  return any;
}

// ---------- facade tile painters ----------
function paintPanel(x, spec, accentMode, seed){
  const wall = accentMode ? spec.accent : spec.wall; const frame = isLight(wall) ? '#30373e' : '#eef0ee';
  const rnd = mulberry32(seed);
  x.fillStyle=wall; x.fillRect(0,0,256,256);
  // subtle wall grain
  speckle(x,256,256,[shade(wall,.08),shade(wall,-.09)],260,rnd,0.8,2.4,0.16);
  // panel seams
  x.fillStyle='rgba(0,0,0,.17)'; x.fillRect(0,0,3,256); x.fillRect(0,0,256,3); x.fillRect(127,0,2,256);
  x.fillStyle='rgba(255,255,255,.1)'; x.fillRect(3,3,1.5,250); x.fillRect(0,3,256,1.5);
  // left window
  glassRect(x,18,40,108,164,{frame,fw:5,cols:2,rows:2,rnd});
  // little accent lintel
  x.fillStyle=accentMode?spec.wall:spec.accent; x.fillRect(18,28,108,7);
  // right loggia / balcony glazing
  const bx=150, by=44, bw=88, bh=180;
  x.fillStyle=frame; x.fillRect(bx-5,by-5,bw+10,bh+10);
  const bg=x.createLinearGradient(bx,by,bx+bw*.3,by+bh); bg.addColorStop(0,'#86a5bb'); bg.addColorStop(.55,'#49657b'); bg.addColorStop(1,'#263a4c'); x.fillStyle=bg; x.fillRect(bx,by,bw,bh);
  x.save(); x.beginPath(); x.rect(bx,by,bw,bh); x.clip(); x.globalAlpha=.2; x.fillStyle='#dcecf7'; x.beginPath(); x.moveTo(bx-10,by+bh*.65); x.lineTo(bx+bw*.5,by-5); x.lineTo(bx+bw*.84,by-5); x.lineTo(bx+bw*.12,by+bh*.8); x.closePath(); x.fill(); x.restore();
  x.fillStyle=frame; x.fillRect(bx+bw/2-2,by,4,bh); x.fillRect(bx,by+bh*.42,bw,3);
  // railing bottom
  x.fillStyle=shade(wall,-.28); x.globalAlpha=.75; x.fillRect(bx,by+bh*.72,bw,bh*.28); x.globalAlpha=1;
  x.strokeStyle=rgba(frame,.55); x.lineWidth=2; for(let i=1;i<4;i++){ x.beginPath(); x.moveTo(bx+ (i%2?bw/4:0), by+bh*.74+ i*9); x.lineTo(bx+bw, by+bh*.74+i*9); x.stroke(); }
}
function paintPanelEmissive(x, spec, accentMode, seed){
  const rnd=mulberry32(seed);
  x.fillStyle='#000'; x.fillRect(0,0,256,256);
  if(rnd()<.74) litPanes(x,18,40,108,164,2,2,seed+1,.56,8);
  if(rnd()<.52) litPanes(x,150,44,88,120,2,2,seed+2,.42,9);
  // threshold/corridor glow at bottom sometimes
  if(rnd()<.2){ x.fillStyle='rgba(255,200,120,.36)'; x.fillRect(150,230,88,4); }
}
function paintBase(x, base, seed){
  const cols={dark:'#33383e',grey:'#7d8288',brown:'#6d5849'}; const wall=cols[base]||cols.grey; const ff=isLight(wall)?'#2b3138':'#e5e7e6';
  const rnd=mulberry32(seed);
  if(x._em){ x.fillStyle='#000'; x.fillRect(0,0,256,256); if(rnd()<.85) litPanes(x,20,54,92,190,1,2,seed+3,.8,7); if(rnd()<.5) litPanes(x,152,64,86,138,1,1,seed+4,.6,7); x.fillStyle='#ffd48a'; x.beginPath(); x.arc(66,28,8,0,TAU); x.fill(); return; }
  x.fillStyle=wall; x.fillRect(0,0,256,256);
  // large stone / tile blocks
  x.strokeStyle='rgba(0,0,0,.16)'; x.lineWidth=1.5; for(let yy=0;yy<256;yy+=42){ x.beginPath(); x.moveTo(0,yy); x.lineTo(256,yy); x.stroke(); } for(let xx=0;xx<256;xx+=64){ x.beginPath(); x.moveTo(xx,0); x.lineTo(xx,256); x.stroke(); }
  speckle(x,256,256,[shade(wall,.1),shade(wall,-.1)],260,rnd,0.8,2.4,0.2);
  x.fillStyle='rgba(0,0,0,.28)'; x.fillRect(0,0,256,6);
  // door
  glassRect(x,22,52,88,198,{frame:ff,fw:5,cols:1,rows:2,rnd,top:'#5b768e',bot:'#17222d'});
  x.fillStyle='#d7d9d8'; x.fillRect(100,146,5,18);
  // lamp above entrance
  x.fillStyle='#2a2f35'; x.fillRect(54,24,28,9); x.fillStyle='#e8d4a2'; x.fillRect(58,31,20,4);
  // window
  glassRect(x,152,64,86,134,{frame:ff,fw:5,cols:1,rows:2,rnd});
}
function paintHouse(x, spec, seed){
  const wall=spec.wall, frame=spec.frame, rnd=mulberry32(seed);
  if(x._em){
    x.fillStyle='#000'; x.fillRect(0,0,256,256);
    if(rnd()<.72) litPanes(x,26,64,102,144,2,2,seed+5,.55,8);
    if(rnd()<.45) litPanes(x,158,74,74,112,1,2,seed+6,.65,8);
    return;
  }
  x.fillStyle=wall; x.fillRect(0,0,256,256);
  if(spec.pat==='wood'){
    for(let yy=0;yy<256;yy+=22){ x.fillStyle=rgba('#000',.13); x.fillRect(0,yy,256,2); x.fillStyle=rgba('#fff',.06); x.fillRect(0,yy+2,256,2); }
    for(let i=0;i<12;i++){ x.strokeStyle='rgba(30,18,8,.18)'; x.lineWidth=1; x.beginPath(); const px=rnd()*256,py=rnd()*256; x.ellipse(px,py,9+rnd()*11,2+rnd()*2,0,0,TAU); x.stroke(); }
  } else if(spec.pat==='brick'){
    x.strokeStyle='rgba(255,235,220,.22)'; x.lineWidth=2; for(let yy=0;yy<256;yy+=17){ const row=yy/17; x.beginPath(); x.moveTo(0,yy); x.lineTo(256,yy); x.stroke(); for(let xx=(row%2)*24;xx<256;xx+=48){ x.beginPath(); x.moveTo(xx,yy); x.lineTo(xx,yy+17); x.stroke(); } }
    speckle(x,256,256,['#b8735b','#7e4637','#c18a72'],300,rnd,1,3,0.25);
  } else if(spec.pat==='panel'){
    x.strokeStyle='rgba(0,0,0,.14)'; x.lineWidth=2; x.strokeRect(1,1,254,254); x.beginPath(); x.moveTo(128,0); x.lineTo(128,256); x.stroke();
    speckle(x,256,256,['#a4a8ac','#74787c'],200,rnd,1,3,0.18);
  } else { speckle(x,256,256,[shade(wall,.08),shade(wall,-.1)],350,rnd,1,3,0.18); }
  // plinth
  x.fillStyle=shade(wall,-.28); x.fillRect(0,230,256,26); x.fillStyle='rgba(255,255,255,.12)'; x.fillRect(0,230,256,2);
  // big cottage window with curtains
  glassRect(x,26,64,102,144,{frame,fw:6,cols:2,rows:2,rnd,top:'#7d98ae',bot:'#233544'});
  x.fillStyle='rgba(245,240,228,.72)'; x.fillRect(32,70,11,132); x.fillRect(111,70,11,132); x.fillStyle='rgba(210,180,140,.6)'; x.fillRect(32,70,90,10);
  x.fillStyle=shade(wall,-.18); x.fillRect(20,56,114,6);
  // second window
  glassRect(x,158,74,74,112,{frame,fw:5,cols:1,rows:2,rnd});
  x.fillStyle='rgba(245,240,228,.68)'; x.fillRect(163,79,9,102); x.fillRect(218,79,9,102);
  x.fillStyle=shade(wall,-.18); x.fillRect(153,67,84,6);
  // wall lamp
  x.fillStyle='#23272b'; x.fillRect(238,120,8,14);
}
function paintGarage(x, spec, seed){
  const rnd=mulberry32(seed); const wall=spec.wall;
  if(x._em){ x.fillStyle='#000'; x.fillRect(0,0,256,256); if(rnd()<.25){ x.fillStyle='rgba(255,210,140,.5)'; x.fillRect(40,26,8,8);} return; }
  x.fillStyle=wall; x.fillRect(0,0,256,256);
  if(spec.type==='garage'){
    x.strokeStyle='rgba(0,0,0,.15)'; x.lineWidth=2; for(let yy=0;yy<256;yy+=20){ x.beginPath(); x.moveTo(0,yy); x.lineTo(256,yy); x.stroke(); }
    x.fillStyle=shade(wall,-.30); x.fillRect(26,62,204,194);
    for(let yy=72;yy<250;yy+=22){ x.fillStyle=shade(wall,-.20); x.fillRect(30,yy,196,18); x.fillStyle='rgba(255,255,255,.08)'; x.fillRect(30,yy,196,2); }
    x.fillStyle='#202429'; x.fillRect(22,56,212,7);
  } else {
    // shed: vertical planks + door
    for(let xx=0;xx<256;xx+=18){ x.fillStyle=rgba('#000',.14); x.fillRect(xx,0,2,256); x.fillStyle=rgba('#fff',.05); x.fillRect(xx+2,0,2,256); }
    x.fillStyle=shade(wall,-.22); x.fillRect(64,86,128,170); x.strokeStyle='rgba(0,0,0,.35)'; x.lineWidth=4; x.strokeRect(64,86,128,170); x.fillStyle='#cfd2d3'; x.fillRect(174,160,8,20);
  }
}
function paintParking(x, spec, seed){
  const rnd=mulberry32(seed); const wall=spec.wall;
  if(x._em){ x.fillStyle='#000'; x.fillRect(0,0,256,256); if(rnd()<.8){ x.fillStyle='rgba(255,220,160,.5)'; x.fillRect(20,24,24,6); } return; }
  x.fillStyle=wall; x.fillRect(0,0,256,256); speckle(x,256,256,['#c9cccc','#8b9093'],240,rnd,1,3,0.2);
  // open deck slot
  x.fillStyle='#20262c'; x.fillRect(14,58,228,152);
  const g=x.createLinearGradient(0,58,0,210); g.addColorStop(0,'#303840'); g.addColorStop(1,'#12171c'); x.fillStyle=g; x.fillRect(14,58,228,152);
  // car silhouettes inside
  for(let k=0;k<2;k++){ const cx=48+k*112, cy=160; x.fillStyle=['#8b3636','#2f4e70','#b9bec2','#35393d'][Math.floor(rnd()*4)]; x.beginPath(); x.roundRect(cx,cy-28,74,44,10); x.fill(); x.fillStyle='#161b20'; x.beginPath(); x.roundRect(cx+12,cy-42,48,22,8); x.fill(); x.fillStyle='#0e1114'; x.beginPath(); x.arc(cx+14,cy+16,10,0,TAU); x.arc(cx+60,cy+16,10,0,TAU); x.fill(); }
  // beam + railing
  x.fillStyle=shade(wall,.08); x.fillRect(0,38,256,22); x.fillStyle=shade(wall,-.18); x.fillRect(0,36,256,4);
  x.fillStyle='rgba(255,255,255,.45)'; x.fillRect(14,44,228,3);
  for(let xx=14;xx<=242;xx+=28){ x.fillStyle='rgba(235,238,240,.5)'; x.fillRect(xx,0,2.5,38); } x.fillStyle='rgba(235,238,240,.55)'; x.fillRect(0,0,256,4);
  x.fillStyle=shade(wall,-.12); x.fillRect(0,210,256,18); x.fillStyle='rgba(255,255,255,.1)'; x.fillRect(0,210,256,2);
}
function paintStorefront(x, spec, seed){
  const wall=spec.wall, accent=spec.accent, rnd=mulberry32(seed);
  if(x._em){
    x.fillStyle='#000'; x.fillRect(0,0,256,256);
    for(let i=0;i<3;i++){ if(rnd()<.86){ const px=12+i*80; const g=x.createLinearGradient(0,72,0,252); g.addColorStop(0,'#ffe7bb'); g.addColorStop(1,shade(LIT_COLORS[Math.floor(rnd()*LIT_COLORS.length)],-.25)); x.fillStyle=g; x.fillRect(px+4,76,70,172); x.fillStyle='rgba(60,40,20,.35)'; for(let s=0;s<3;s++) x.fillRect(px+8,118+s*44,62,5); } }
    x.fillStyle=accent; x.globalAlpha=.55; x.fillRect(0,8,256,22); x.globalAlpha=1; return;
  }
  x.fillStyle=wall; x.fillRect(0,0,256,256); speckle(x,256,256,[shade(wall,.1),shade(wall,-.1)],220,rnd,1,2.5,0.18);
  // sign band
  x.fillStyle=shade(wall,-.25); x.fillRect(0,0,256,54);
  x.fillStyle=accent; x.fillRect(10,12,120,26); x.fillStyle='rgba(255,255,255,.9)'; x.fillRect(22,20,88,9); x.fillStyle='rgba(255,255,255,.5)'; x.fillRect(148,20,64,5); x.fillRect(148,29,44,5);
  x.fillStyle='rgba(255,255,255,.14)'; x.fillRect(0,52,256,3);
  // glass storefront
  const top='#6e8ea5', bot='#1a2a36'; glassRect(x,14,72,64,178,{frame:'#d9dcdd',fw:4,cols:1,rows:1,rnd,top,bot});
  glassRect(x,88,72,76,178,{frame:'#d9dcdd',fw:4,cols:1,rows:1,rnd,top,bot});
  // door
  glassRect(x,174,82,66,168,{frame:'#d9dcdd',fw:4,cols:1,rows:1,rnd,top:'#5a788f',bot:'#15232e'});
  // interior hints (albedo)
  for(let i=0;i<3;i++){ x.fillStyle=rgba('#f1c98b',.35); x.fillRect(22+i*76,110,56,7); x.fillRect(22+i*76,160,56,7); }
  x.fillStyle='rgba(255,255,255,.22)'; x.fillRect(182,140,5,24);
  // awning
  x.fillStyle=accent; x.fillRect(8,60,238,12); for(let i=0;i<12;i++){ if(i%2) { x.fillStyle=rgba('#fff',.35); x.fillRect(8+i*20,60,20,12); } }
  x.fillStyle='rgba(0,0,0,.2)'; x.fillRect(8,72,238,3);
}
function paintOffice(x, spec, seed){
  const wall=spec.wall, accent=spec.accent, rnd=mulberry32(seed);
  if(x._em){
    x.fillStyle='#000'; x.fillRect(0,0,256,256);
    if(rnd()<.9) litPanes(x,8,18,240,220,3,2,seed+3,.38,7);
    return;
  }
  x.fillStyle=shade(wall,-.18); x.fillRect(0,0,256,256);
  x.fillStyle=wall; x.fillRect(4,4,248,248); if(spec.type==='office'&&rnd()<.5){ x.fillStyle=accent; x.fillRect(0,0,256,26); }
  for(let c=0;c<2;c++) for(let r=0;r<2;r++){
    const px=14+c*122, py=34+r*108, w=106, h=92;
    glassRect(x,px,py,w,h,{frame:accent,fw:5,cols:2,rows:1,rnd,top:'#7fa1bc',bot:'#223747'});
  }
  x.fillStyle='rgba(0,0,0,.14)'; x.fillRect(0,127,256,3);
}
function paintSchool(x, spec, seed){
  const wall=spec.wall, accent=spec.accent, rnd=mulberry32(seed);
  if(x._em){
    x.fillStyle='#000'; x.fillRect(0,0,256,256);
    if(rnd()<.95) litPanes(x,16,76,224,118,4,1,seed+2,.42,8);
    litPanes(x,48,206,160,32,4,1,seed+3,.55,5);
    x.fillStyle=accent; x.globalAlpha=.35; x.fillRect(0,10,256,24); x.globalAlpha=1; return;
  }
  x.fillStyle=wall; x.fillRect(0,0,256,256); speckle(x,256,256,[shade(wall,.05),shade(wall,-.07)],200,rnd,1,2.5,0.16);
  x.fillStyle=accent; x.fillRect(0,0,256,28); x.fillStyle=shade(accent,-.22); x.fillRect(0,28,256,5);
  // colored vertical block
  x.fillStyle=rgba(accent,.85); x.fillRect(0,34,34,222); x.fillStyle=rgba('#fff',.2); x.fillRect(0,34,6,222);
  // ribbon windows
  glassRect(x,46,76,198,118,{frame:'#f5f6f5',fw:6,cols:4,rows:1,rnd,top:'#89aac2',bot:'#314c60'});
  x.fillStyle=accent; x.fillRect(46,196,198,7);
  // lower windows
  for(let i=0;i<4;i++) glassRect(x,48+i*52,214,36,30,{frame:'#f5f6f5',fw:4,cols:1,rows:1,rnd});
  x.fillStyle=shade(wall,-.15); x.fillRect(0,250,256,6);
}
function paintKg(x, spec, seed){
  const wall=spec.wall, accent=spec.accent, rnd=mulberry32(seed);
  if(x._em){
    x.fillStyle='#000'; x.fillRect(0,0,256,256);
    litPanes(x,30,66,86,100,2,1,seed+1,.6,8); litPanes(x,152,86,74,80,1,1,seed+2,.6,8);
    x.fillStyle=accent; x.globalAlpha=.5; x.fillRect(0,0,256,14); x.globalAlpha=1; return;
  }
  x.fillStyle=wall; x.fillRect(0,0,256,256); speckle(x,256,256,[shade(wall,.08),shade(wall,-.08)],220,rnd,1,2.6,0.18);
  // playful pattern band
  x.fillStyle=accent; x.fillRect(0,0,256,16);
  for(let i=0;i<10;i++){ x.fillStyle=i%2?accent:shade(wall,.18); x.beginPath(); x.arc(14+i*26, 28, 7, 0, TAU); x.fill(); }
  // colorful panels
  x.fillStyle=rgba(accent,.55); x.fillRect(0,52,14,180); x.fillStyle='rgba(255,255,255,.35)'; x.fillRect(242,52,14,180);
  // windows with rounded frames
  x.fillStyle='#fff'; x.beginPath(); x.roundRect(22,64,102,108,14); x.fill(); glassRect(x,32,74,82,88,{frame:accent,fw:5,cols:2,rows:1,rnd,top:'#96b9cf',bot:'#2e4a5f'});
  x.fillStyle='#fff'; x.beginPath(); x.roundRect(146,84,88,88,14); x.fill(); glassRect(x,156,94,68,68,{frame:accent,fw:5,cols:1,rows:1,rnd});
  // door with arch canopy
  x.fillStyle=accent; x.beginPath(); x.arc(190,222,46,Math.PI,0); x.fill(); x.fillStyle=shade(wall,-.16); x.fillRect(166,222,48,34); x.fillStyle='#fff'; x.fillRect(0,248,256,8);
  // little sun motif
  x.fillStyle=accent; x.beginPath(); x.arc(70,214,20,0,TAU); x.fill(); x.fillStyle='rgba(255,255,255,.4)'; x.beginPath(); x.arc(64,208,8,0,TAU); x.fill();
}
function paintHospital(x, spec, seed){
  const wall=spec.wall, accent=spec.accent, rnd=mulberry32(seed);
  if(x._em){
    x.fillStyle='#000'; x.fillRect(0,0,256,256);
    litPanes(x,8,26,240,78,4,1,seed+1,.5,6); litPanes(x,8,130,240,92,4,2,seed+2,.48,6);
    return;
  }
  x.fillStyle=wall; x.fillRect(0,0,256,256); speckle(x,256,256,[shade(wall,.05),shade(wall,-.08)],180,rnd,1,2.5,0.14);
  x.fillStyle=accent; x.fillRect(0,0,256,16); x.fillStyle=rgba(accent,.28); x.fillRect(0,104,256,14);
  glassRect(x,10,28,236,74,{frame:'#f8fafb',fw:5,cols:4,rows:1,rnd,top:'#8cb3cc',bot:'#3a5e78'});
  glassRect(x,10,132,236,90,{frame:'#f8fafb',fw:5,cols:4,rows:2,rnd,top:'#8cb3cc',bot:'#345770'});
  x.fillStyle=shade(wall,-.18); x.fillRect(0,244,256,12);
  x.fillStyle='#d94b45'; x.fillRect(118,42,20,6); x.fillRect(125,35,6,20);
}
function paintIndustrial(x, spec, seed){
  const wall=spec.wall, rnd=mulberry32(seed);
  if(x._em){ x.fillStyle='#000'; x.fillRect(0,0,256,256); if(rnd()<.7) litPanes(x,20,20,216,34,4,1,seed+1,.44,6); return; }
  x.fillStyle=wall; x.fillRect(0,0,256,256);
  for(let xx=0;xx<256;xx+=11){ x.fillStyle=rgba('#000',.12); x.fillRect(xx,0,2,256); x.fillStyle=rgba('#fff',.06); x.fillRect(xx+2,0,1.5,256); }
  speckle(x,256,256,[shade(wall,.1),shade(wall,-.1)],160,rnd,1,3.5,0.2);
  glassRect(x,20,20,216,32,{frame:'#c8cccf',fw:4,cols:4,rows:1,rnd,top:'#7896ad',bot:'#2c4254'});
  x.fillStyle=shade(wall,-.2); x.fillRect(0,0,256,10); x.fillStyle=shade(wall,-.3); x.fillRect(0,236,256,20);
  // roller door
  x.fillStyle=shade(wall,-.24); x.fillRect(76,104,104,132); for(let yy=110;yy<236;yy+=13){ x.fillStyle=shade(wall,-.14); x.fillRect(78,yy,100,10); x.fillStyle='rgba(0,0,0,.18)'; x.fillRect(78,yy+10,100,2); }
}
function paintLowrise(x, spec, seed){
  const wall=spec.wall, accent=spec.accent, rnd=mulberry32(seed);
  if(x._em){ x.fillStyle='#000'; x.fillRect(0,0,256,256); litPanes(x,22,40,130,150,2,2,seed+1,.48,8); litPanes(x,172,96,58,92,1,1,seed+2,.6,7); if(rnd()<.5){ x.fillStyle='rgba(255,214,150,.55)'; x.fillRect(100,10,70,10);} return; }
  x.fillStyle=wall; x.fillRect(0,0,256,256); speckle(x,256,256,[shade(wall,.08),shade(wall,-.1)],300,rnd,1,3,0.18);
  x.fillStyle=accent; x.fillRect(0,0,256,20); x.fillStyle=shade(wall,-.3); x.fillRect(0,236,256,20);
  glassRect(x,22,42,130,150,{frame:isLight(wall)?'#2f363c':'#eef0ee',fw:5,cols:2,rows:2,rnd});
  x.fillStyle=accent; x.fillRect(22,190,130,38);
  glassRect(x,172,96,58,92,{frame:isLight(wall)?'#2f363c':'#eef0ee',fw:4,cols:1,rows:1,rnd});
  x.fillStyle=shade(wall,-.24); x.fillRect(166,196,70,30); x.fillStyle='rgba(255,255,255,.25)'; x.fillRect(166,196,70,3);
}
function paintSports(x, spec, seed){
  const wall=spec.wall, accent=spec.accent, rnd=mulberry32(seed);
  if(x._em){ x.fillStyle='#000'; x.fillRect(0,0,256,256); litPanes(x,16,40,224,120,4,1,seed+1,.38,7); return; }
  x.fillStyle=wall; x.fillRect(0,0,256,256); x.fillStyle=accent; x.fillRect(0,0,256,22); x.fillStyle=shade(accent,-.15); x.fillRect(0,22,256,4);
  glassRect(x,16,40,224,120,{frame:'#edf1f4',fw:5,cols:4,rows:1,rnd,top:'#8cb7d3',bot:'#315673'});
  x.fillStyle=accent; x.globalAlpha=.72; x.fillRect(16,170,224,72); x.globalAlpha=1; x.fillStyle='rgba(0,0,0,.18)'; x.fillRect(0,242,256,14);
}
function paintChurchWall(x, spec, seed){
  const rnd=mulberry32(seed);
  if(x._em){ x.fillStyle='#000'; x.fillRect(0,0,256,256); litPanes(x,72,42,112,170,1,2,seed+7,.85,10); return; }
  x.fillStyle='#efe9df'; x.fillRect(0,0,256,256); speckle(x,256,256,['#ffffff','#d8d0c4','#e6dfd4'],300,rnd,1,3,0.22);
  x.fillStyle='#a84c37'; x.fillRect(0,0,256,12); x.fillRect(0,244,256,12); x.fillRect(0,0,10,256); x.fillRect(246,0,10,256);
  glassRect(x,84,42,88,170,{frame:'#8f4130',fw:7,cols:1,rows:2,rnd,top:'#6e7f95',bot:'#1f2a3c'});
  x.fillStyle='rgba(255,255,255,.18)'; x.beginPath(); x.arc(128,28,13,0,TAU); x.fill();
}

const FACADE_PAINTERS = {panel:paintPanel, base:paintBase, house:paintHouse, garage:paintGarage, shed:paintGarage, parking:paintParking, storefront:paintStorefront, office:paintOffice, school:paintSchool, kg:paintKg, hospital:paintHospital, industrial:paintIndustrial, lowrise:paintLowrise, sports:paintSports, church:paintChurchWall};

function makeFacadeMaterial(themeName, variant, spec, accentMode, seed){
  const type = spec.type==='panel' ? 'panel' : spec.type;
  const drawA = (x)=>{ x._em=false; if(type==='panel') paintPanel(x,spec,accentMode,seed); else if(type==='base') paintBase(x,spec.base,seed); else FACADE_PAINTERS[type](x,spec,seed); };
  const drawE = (x)=>{ x._em=true; if(type==='panel') paintPanelEmissive(x,spec,accentMode,seed); else if(type==='base') paintBase(x,spec.base,seed); else FACADE_PAINTERS[type](x,spec,seed); };
  const map = makePixelTex((x)=>{ x._em=false; if(type==='panel') paintPanel(x,spec,accentMode,seed); else if(type==='base') paintBase(x,spec.base,seed); else FACADE_PAINTERS[type](x,spec,seed); });
  const em = makePixelTex((x)=>{ x._em=true; if(type==='panel') paintPanelEmissive(x,spec,accentMode,seed); else if(type==='base') paintBase(x,spec.base,seed); else FACADE_PAINTERS[type](x,spec,seed); });
  // LEGO-like glossy plastic on panel / storefront facades, matte on plaster and brick
  const plastic = type==='panel' || (type==='lowrise' && PANEL_PALETTES[themeName]);
  const mat = new THREE.MeshStandardMaterial({ map, emissiveMap:em, emissive:0xffffff, emissiveIntensity:0, roughness: plastic?0.58:(type==='storefront'||type==='office'?0.5:0.8), metalness: plastic?0.08:(type==='office'||type==='storefront'?0.14:0.02) });
  mat.userData.glow = type==='storefront'?1.45:(type==='office'?1.0:(type==='panel'?1.0:0.82));
  mat.name = 'facade_'+variant;
  FACADE_MATS.push(mat);
  return mat;
}
function ensureFacade(theme){
  if(FACADE_CACHE[theme]) return FACADE_CACHE[theme];
  let spec, seed;
  if(PANEL_PALETTES[theme]){ spec={type:'panel',wall:PANEL_PALETTES[theme][0],accent:PANEL_PALETTES[theme][1]}; seed=hashStr(theme+'p'); }
  else { spec=STYLE_SPECS[theme]||{type:'lowrise',wall:'#c8ccd0',accent:'#6b7785'}; spec={...spec}; seed=hashStr(theme+'s'); }
  const entry={spec};
  entry.main = makeFacadeMaterial(theme,'main',spec,false,seed);
  MATS['f_'+theme]=entry.main;
  if(spec.type==='panel'){ entry.acc = makeFacadeMaterial(theme,'acc',spec,true,seed+777); MATS['fa_'+theme]=entry.acc; }
  FACADE_CACHE[theme]=entry; return entry;
}
function baseMaterial(base){
  const key='base_'+base; if(FACADE_CACHE[key]){ MATS[key]=FACADE_CACHE[key].main; return FACADE_CACHE[key].main; }
  const spec={type:'base', base}; const m=makeFacadeMaterial(key,'main',spec,false,hashStr(key));
  FACADE_CACHE[key]={spec,main:m}; MATS[key]=m; return m;
}
function wallMatFor(theme){ return ensureFacade(theme).main; }
function accentMatFor(theme){ return ensureFacade(theme).acc || null; }
function isPanel(theme){ return !!PANEL_PALETTES[theme]; }

// ---------- primary material table ----------
function std(name, params){ const m=new THREE.MeshStandardMaterial(params); m.name=name; MATS[name]=m; return m; }
function basic(name, params){ const m=new THREE.MeshBasicMaterial(params); m.name=name; MATS[name]=m; return m; }

function initTextures(){
  ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
  // --- ground family per season ---
  TEX.ground = {
    spring: grassTex('#82ad5d','#5f8e48','#a7c97b',80,101),
    summer: grassTex('#5f9350','#42733e','#84b466',20,102),
    autumn: grassTex('#939557','#747445','#b8a764',60,103),
    winter: snowTex(104)
  };
  TEX.forestFloor = {
    spring: noiseTex('#567844',['#3f5d35','#77965a','#6b5d42'],201,{patches:8,count:1200}),
    summer: noiseTex('#436339',['#2f4b2c','#5d7f4a','#6a6044'],202,{patches:8,count:1400}),
    autumn: noiseTex('#7a6e42',['#a3652f','#c08a3c','#574d33'],203,{patches:9,count:1600}),
    winter: snowTex(204,false)
  };
  TEX.lawn = {
    spring: grassTex('#8fb964','#6d9a50','#b3d487',120,301),
    summer: grassTex('#6fa25a','#518345','#94c175',40,302),
    autumn: grassTex('#a09f5e','#838048','#c1b06a',80,303),
    winter: snowTex(304)
  };
  TEX.yard = {
    spring: grassTex('#87ac64','#678a4d','#a4c27e',40,401),
    summer: grassTex('#699355','#4c7541','#87ad69',10,402),
    autumn: grassTex('#97935f','#7a774b','#b1a36a',30,403),
    winter: snowTex(404,false)
  };
  TEX.cemetery = {
    spring: noiseTex('#65804b',['#4c663c','#7f965f','#5a5144'],501,{patches:6,count:900}),
    summer: noiseTex('#4e6d40',['#385531','#688656','#514a3f'],502,{patches:6,count:900}),
    autumn: noiseTex('#82744a',['#9f6c3c','#62573a','#b08a4a'],503,{patches:7,count:900}),
    winter: snowTex(504,false)
  };
  TEX.field = {
    spring: noiseTex('#a8b16f',['#8f9a5c','#c2c58d','#7e8a55'],601,{patches:8,count:900}),
    summer: noiseTex('#9ca85e',['#7e8d4e','#b9bf7a','#6e7d45'],602,{patches:8,count:900}),
    autumn: noiseTex('#b59b5f',['#9a7d44','#cdb377','#80683c'],603,{patches:8,count:900}),
    winter: snowTex(604,false)
  };
  TEX.allot = {
    spring: noiseTex('#7f9f58',['#5e7e46','#a2ba76','#8a7954'],701,{patches:7,count:1000}),
    summer: noiseTex('#638d4c',['#486f3e','#84a869','#7a6e4d'],702,{patches:7,count:1000}),
    autumn: noiseTex('#948e57',['#b08c4f','#6f6a42','#7d633e'],703,{patches:7,count:1000}),
    winter: snowTex(704,false)
  };
  TEX.scrub = {
    spring: noiseTex('#79945a',['#5e7747','#98ae76','#6d6147'],801,{patches:8,count:1100}),
    summer: noiseTex('#5b7c4a',['#42613b','#7b9a63','#635b43'],802,{patches:8,count:1100}),
    autumn: noiseTex('#8a814d',['#a17443','#655c3b','#aa9359'],803,{patches:8,count:1200}),
    winter: snowTex(804,false)
  };
  TEX.snowSoft = snowTex(901,false);
  TEX.snowPatch = makeTex(256,256,(x,W,H)=>{ const r=mulberry32(902); x.fillStyle='#a9aaa4'; x.fillRect(0,0,W,H); speckle(x,W,H,['#8f9192','#c3c6c7','#787c80'],1500,r,.8,2.8,.25); softPatches(x,W,H,['#eef3f8','#dbe4ed','#ffffff'],22,r,14,45,.85); speckle(x,W,H,['#f5f8fb','#e3eaf1'],900,r,1,4,.7); });
  TEX.pavingWinter = makeTex(256,256,(x,W,H)=>{ const r=mulberry32(903); x.fillStyle='#b9c2ca'; x.fillRect(0,0,W,H); for(let r0=0;r0<8;r0++) for(let c=-1;c<5;c++){ const off=(r0%2)*32, px=c*64+off+1.5, py=r0*32+1.5; x.fillStyle=shade('#c5ced6',(r()-.5)*.08); x.fillRect(px,py,61,29); } softPatches(x,W,H,['#f3f7fb','#ffffff','#aebbc8'],14,r,14,42,.75); speckle(x,W,H,['#ffffff','#d3dde7'],600,r,1,3.2,.5); });

  TEX.surfaces = {
    asphalt: makeTex(256,256,(x,W,H)=>drawAsphalt(x,W,H,mulberry32(21))),
    asphaltDark: makeTex(256,256,(x,W,H)=>drawAsphalt(x,W,H,mulberry32(22),'#3f4349',['#5c6168','#272a2f','#70757b'])),
    cycle: makeTex(256,256,(x,W,H)=>drawAsphalt(x,W,H,mulberry32(23),'#a54b50',['#c1696b','#7d3439','#d18a86','#8e3b40'])),
    paving: pavingTex('#c4c5c1',31), pavingDark: pavingTex('#9a9c9c',32,true), lot: makeTex(256,256,(x,W,H)=>drawAsphalt(x,W,H,mulberry32(33),'#686c70',['#858a8e','#4e5256','#9a9fa3'])),
    concrete: noiseTex('#b4b6b5',['#c9cccb','#969997','#a3a6a5'],34,{patches:5,count:900}),
    earth: noiseTex('#a58c6c',['#c0a784','#846b4e','#b39a77','#73604a'],35,{patches:8,count:1300}),
    path: noiseTex('#a29273',['#c5b696','#7f7258','#b6a98c'],36,{patches:6,count:1100}),
    gravel: noiseTex('#8f8a80',['#b5b0a5','#6e6a63','#a19c91'],37,{patches:5,count:1500}),
    sand: makeTex(256,256,(x,W,H)=>{ x.fillStyle='#d9c494'; x.fillRect(0,0,W,H); softPatches(x,W,H,['#ead8ae','#c2a878','#e3cf9f'],12,mulberry32(38),20,70,.25); speckle(x,W,H,['#f0e2bb','#b59a6c','#d0b98a'],1300,mulberry32(39),.8,2.4,.3); }),
    turf: makeTex(256,256,(x,W,H)=>{ const r=mulberry32(40); x.fillStyle='#4e9452'; x.fillRect(0,0,W,H); for(let i=0;i<8;i++){ x.fillStyle=i%2?'rgba(255,255,255,.055)':'rgba(0,0,0,.05)'; x.fillRect(i*32,0,32,H); } speckle(x,W,H,['#6fb36c','#3e7a45','#8ac782'],1600,r,.8,2.4,.25); }),
    clay: noiseTex('#b8694f',['#cf8369','#985039','#c4745b'],41,{patches:6,count:1000}),
    rubberRed: noiseTex('#b65a4c',['#d17a68','#964437','#c96b58'],42,{patches:5,count:1400}),
    rubberGreen: noiseTex('#5d9a77',['#7bb894','#447b5d','#6eab87'],43,{patches:5,count:1400}),
    rubberBlue: noiseTex('#4e86a8',['#6ba2c2','#3a6c8b','#5b96b8'],44,{patches:5,count:1400}),
    rubberGrey: noiseTex('#777c80',['#93989c','#5d6266','#858b8f'],45,{patches:5,count:1400}),
    playMulti: makeTex(256,256,(x,W,H)=>{ const r=mulberry32(46); x.fillStyle='#d8a15c'; x.fillRect(0,0,W,H); for(let i=0;i<4;i++){ x.fillStyle=['#d8a15c','#6da58a','#c8685a','#6c94b5'][i]; x.fillRect(i*64,0,64,H); } softPatches(x,W,H,['#ffffff','#000000'],8,r,18,50,.08); speckle(x,W,H,['#f2d8b0','#8b6b4a'],900,r,.8,2.5,.22); }),
    track: noiseTex('#b6503f',['#cf6b58','#8f3a2d','#c25c49'],47,{patches:4,count:900}),
    water: waterTex(48), ice: iceTex(49), roofSnow: roofSnowTex(),
    dogPark: noiseTex('#a09372',['#b9ad8b','#82765b','#8b7d62'],50,{patches:6,count:1200})
  };
  // ---------- materials ----------
  MATS.groundMat = std('groundMat',{map:TEX.ground.summer,roughness:1,metalness:0});
  const seasonMat = (name, maps, opts={}) => { const m=std(name,{map:maps.summer,roughness:1,metalness:0,...opts}); SEASON_MATS.push({mat:m,maps,tint:opts.tint||null}); return m; };
  seasonMat('forestMat',TEX.forestFloor); seasonMat('lawnMat',TEX.lawn); seasonMat('yardMat',TEX.yard); seasonMat('grassMat',TEX.lawn); seasonMat('cemeteryMat',TEX.cemetery);
  seasonMat('fieldMat',TEX.field); seasonMat('allotMat',TEX.allot); seasonMat('scrubMat',TEX.scrub);
  MATS.educationMat = std('educationMat',{map:TEX.surfaces.lot,roughness:.95,color:'#f0ebe4'});
  MATS.retailGroundMat = std('retailGroundMat',{map:TEX.surfaces.lot,roughness:.95});
  MATS.industrialGroundMat = std('industrialGroundMat',{map:TEX.surfaces.concrete,roughness:.96});
  MATS.earthMat = seasonMat('earthMat',{spring:TEX.surfaces.earth,summer:TEX.surfaces.earth,autumn:TEX.surfaces.earth,winter:TEX.snowPatch});
  MATS.plazaMat = std('plazaMat',{map:TEX.surfaces.paving,roughness:.9});
  MATS.asphaltMat = std('asphaltMat',{map:TEX.surfaces.asphalt,roughness:.93});
  MATS.cycleMat = std('cycleMat',{map:TEX.surfaces.cycle,roughness:.9});
  MATS.pavingMat = std('pavingMat',{map:TEX.surfaces.paving,roughness:.9});
  MATS.pavingDarkMat = std('pavingDarkMat',{map:TEX.surfaces.pavingDark,roughness:.9});
  MATS.curbMat = std('curbMat',{map:TEX.surfaces.concrete,roughness:.9,color:'#d4d2cd'});
  MATS.lotMat = std('lotMat',{map:TEX.surfaces.lot,roughness:.94});
  MATS.parkingMat = std('parkingMat',{map:TEX.surfaces.lot,roughness:.94,color:'#d9dce0'});
  MATS.pathMat = std('pathMat',{map:TEX.surfaces.path,roughness:1});
  MATS.gravelMat = std('gravelMat',{map:TEX.surfaces.gravel,roughness:1});
  MATS.waterMat = std('waterMat',{map:TEX.surfaces.water,roughness:.22,metalness:.28,transparent:false,opacity:1});
  MATS.markingMat = std('markingMat',{color:'#e9e9e2',roughness:.85,metalness:0,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  MATS.markingYellow = std('markingYellow',{color:'#e6b73b',roughness:.85,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  // land / pitch materials
  const pitchDefs = {
    pitchGreen:{tex:TEX.surfaces.turf,tint:'#ffffff'}, pitchGrass:{tex:TEX.surfaces.turf,tint:'#dfe8c8'}, pitchRed:{tex:TEX.surfaces.rubberRed,tint:'#ffffff'},
    pitchClay:{tex:TEX.surfaces.clay,tint:'#ffffff'}, pitchSand:{tex:TEX.surfaces.sand,tint:'#ffffff'}, pitchBlue:{tex:TEX.surfaces.rubberBlue,tint:'#ffffff'},
    pitchGrey:{tex:TEX.surfaces.rubberGrey,tint:'#ffffff'}, pitchMulti:{tex:TEX.surfaces.playMulti,tint:'#ffffff'}, trackRed:{tex:TEX.surfaces.track,tint:'#ffffff'},
    playRed:{tex:TEX.surfaces.rubberRed,tint:'#ffffff'}, playSand:{tex:TEX.surfaces.sand,tint:'#ffffff'}, playGreen:{tex:TEX.surfaces.rubberGreen,tint:'#ffffff'},
    playBlue:{tex:TEX.surfaces.rubberBlue,tint:'#ffffff'}, playGrey:{tex:TEX.surfaces.rubberGrey,tint:'#ffffff'}, playMulti:{tex:TEX.surfaces.playMulti,tint:'#ffffff'},
    dogParkMat:{tex:TEX.surfaces.dogPark,tint:'#ffffff'}
  };
  TEX.pitch = {};
  for(const [k,d] of Object.entries(pitchDefs)){ TEX.pitch[k]=d.tex; MATS[k]=std(k,{map:d.tex,roughness:.96,color:d.tint}); }
  // roofs
  TEX.roofFlat = roofFlatTex();
  MATS.roofFlat = std('roofFlat',{map:TEX.roofFlat,roughness:.95});
  const roofCols={roof_brown:'#6e4b3b',roof_red:'#9b4536',roof_dark:'#464d56',roof_green:'#4c6658'};
  TEX.roof={};
  for(const [k,c] of Object.entries(roofCols)){ TEX.roof[k]=roofMetalTex(c,hashStr(k)); MATS[k]=std(k,{map:TEX.roof[k],roughness:.72,metalness:.18}); }
  MATS.roofSnow = std('roofSnow',{map:TEX.surfaces.roofSnow,roughness:.95});
  // misc
  MATS.roofBox = std('roofBox',{map:TEX.surfaces.concrete,color:'#a9acad',roughness:.9});
  MATS.balconySlab = std('balconySlab',{color:'#d8d7d2',roughness:.82});
  MATS.balconyGlass = std('balconyGlass',{color:'#56788f',roughness:.22,metalness:.42});
  MATS.glassDark = std('glassDark',{color:'#17222d',roughness:.15,metalness:.55});
  MATS.metalDark = std('metalDark',{color:'#2d3238',roughness:.45,metalness:.65});
  MATS.metalGrey = std('metalGrey',{color:'#8f979e',roughness:.45,metalness:.55});
  MATS.stoneGrey = std('stoneGrey',{color:'#8b8f92',roughness:.9});
  MATS.stoneDark = std('stoneDark',{color:'#3f4348',roughness:.85});
  MATS.wood = std('wood',{color:'#8b6848',roughness:.9});
  MATS.woodDark = std('woodDark',{color:'#5d4532',roughness:.9});
  MATS.fenceWood = std('fenceWood',{color:'#a07d55',roughness:.95});
  MATS.fenceWoodDark = std('fenceWoodDark',{color:'#6d5337',roughness:.95});
  MATS.fenceBrown = std('fenceBrown',{color:'#6f4e3b',roughness:.7,metalness:.25});
  MATS.fenceGreen = std('fenceGreen',{color:'#3f6b55',roughness:.7,metalness:.25});
  MATS.fenceGrey = std('fenceGrey',{color:'#7c858b',roughness:.65,metalness:.35});
  MATS.fenceBrick = std('fenceBrick',{color:'#a06f58',roughness:.92});
  MATS.soil = std('soil',{map:TEX.surfaces.earth,color:'#b09a7e',roughness:1});
  MATS.lampPole = std('lampPole',{color:'#3a4046',roughness:.5,metalness:.55});
  MATS.lampHead = std('lampHead',{color:'#f2ead7',emissive:'#ffd99a',emissiveIntensity:0,roughness:.4});
  MATS.lampGlow = basic('lampGlow',{map:makeTex(128,128,(x,W,H)=>{ const g=x.createRadialGradient(64,64,0,64,64,64); g.addColorStop(0,'rgba(255,216,150,.9)'); g.addColorStop(.4,'rgba(255,200,120,.35)'); g.addColorStop(1,'rgba(255,190,100,0)'); x.fillStyle=g; x.fillRect(0,0,W,H); },false),transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
  // vehicle materials & NPC
  MATS.carBody = std('carBody',{color:'#ffffff',roughness:.28,metalness:.62});
  MATS.carGlass = std('carGlass',{color:'#0f1a24',roughness:.08,metalness:.72});
  MATS.carWheel = std('carWheel',{color:'#16191c',roughness:.82});
  MATS.carHead = std('carHead',{color:'#e8edf2',emissive:'#fff0cf',emissiveIntensity:0,roughness:.3});
  MATS.carTail = std('carTail',{color:'#8b1e1e',emissive:'#ff2b22',emissiveIntensity:0,roughness:.35});
  MATS.carTrim = std('carTrim',{color:'#1b1f24',roughness:.5,metalness:.4});
  // markers & collectibles
  MATS.markerGold = basic('markerGold',{color:'#ffd15c',transparent:true,opacity:.98,toneMapped:false});
  const beamTex=makeTex(64,256,(x,W,H)=>{ const img=x.createImageData(W,H); for(let py=0;py<H;py++) for(let px=0;px<W;px++){ const nx=(px+0.5)/W, ny=1-(py+0.5)/H; const a=Math.pow(Math.sin(nx*Math.PI),2.2)*(0.12+0.88*Math.pow(ny,1.2)); const idx=(py*W+px)*4; img.data[idx]=255; img.data[idx+1]=255; img.data[idx+2]=255; img.data[idx+3]=Math.round(a*255); } x.putImageData(img,0,0); });
  MATS.markerBeam = basic('markerBeam',{map:beamTex,color:'#ffab3d',transparent:true,opacity:.36,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false});
  MATS.markerRing = basic('markerRing',{color:'#ffce5c',transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,toneMapped:false});
  MATS.paperPlane = std('paperPlane',{color:'#ffe08a',emissive:'#ffc247',emissiveIntensity:.6,roughness:.5,side:THREE.DoubleSide});
  MATS.churchWhite = std('churchWhite',{color:'#f0ebe1',roughness:.9});
  MATS.churchBrick = std('churchBrick',{color:'#a44b36',roughness:.92});
  MATS.churchRoof = std('churchRoof',{color:'#9a4334',roughness:.8});
  MATS.gold = std('gold',{color:'#d7af4e',roughness:.28,metalness:.85,emissive:'#3b2a08',emissiveIntensity:.15});
  MATS.bronze = std('bronze',{color:'#5d5246',roughness:.55,metalness:.55});
  MATS.fountainStone = std('fountainStone',{color:'#c6c2b8',roughness:.85});
  MATS.fountainWater = std('fountainWater',{color:'#58b4cf',roughness:.12,metalness:.25,transparent:true,opacity:.85});
  MATS.archDark = std('archDark',{color:'#2d3237',roughness:.6,metalness:.35});
  MATS.archLight = std('archLight',{color:'#e8e4da',roughness:.8});
  MATS.schoolGreen = std('schoolGreen',{color:'#6fb154',roughness:.85});
  // door textures for houses
  TEX.door = {};
  for(const [k,c] of Object.entries({doorWood:'#6b4a32',doorDark:'#34393f',doorRed:'#8a3e31',doorWhite:'#d9d6cf'})){
    TEX.door[k]=makeTex(64,128,(x,W,H)=>{ x.fillStyle=shade(c,-.18); x.fillRect(0,0,W,H); x.fillStyle=c; x.fillRect(4,4,56,120); x.strokeStyle=shade(c,-.25); x.lineWidth=3; x.strokeRect(10,12,44,44); x.strokeRect(10,64,44,50); x.fillStyle='#d8c28d'; x.beginPath(); x.arc(50,66,3.2,0,TAU); x.fill(); x.fillStyle='rgba(255,255,255,.12)'; x.fillRect(4,4,56,3); });
    MATS[k]=std(k,{map:TEX.door[k],roughness:.7});
  }
}

// ---------- seasonal material / tree appearance ----------
function applySeasonToMaterials(season){
  for(const sm of SEASON_MATS){ if(sm.maps[season]) sm.mat.map=sm.maps[season]; sm.mat.needsUpdate=false; }
  MATS.groundMat.map = TEX.ground[season];
  MATS.asphaltMat.color.set(season==='winter'?'#dfe5ec':(season==='autumn'?'#f2ece4':'#ffffff'));
  MATS.cycleMat.color.set(season==='winter'?'#d3d9e0':'#ffffff');
  MATS.pavingMat.map = season==='winter'?TEX.pavingWinter:TEX.surfaces.paving;
  MATS.plazaMat.map = season==='winter'?TEX.pavingWinter:TEX.surfaces.paving;
  MATS.educationMat.map = season==='winter'?TEX.snowPatch:TEX.surfaces.lot;
  MATS.lotMat.map = season==='winter'?TEX.snowPatch:TEX.surfaces.lot;
  MATS.parkingMat.map = season==='winter'?TEX.snowPatch:TEX.surfaces.lot;
  MATS.retailGroundMat.map = season==='winter'?TEX.snowPatch:TEX.surfaces.lot;
  MATS.industrialGroundMat.map = season==='winter'?TEX.snowPatch:TEX.surfaces.concrete;
  MATS.curbMat.color.set(season==='winter'?'#f3f6f9':'#d4d2cd');
  MATS.pathMat.map = season==='winter'?TEX.snowPatch:TEX.surfaces.path;
  MATS.gravelMat.map = season==='winter'?TEX.snowPatch:TEX.surfaces.gravel;
  // water freezes
  MATS.waterMat.map = season==='winter'?TEX.surfaces.ice:TEX.surfaces.water; MATS.waterMat.roughness = season==='winter'?0.7:0.22; MATS.waterMat.metalness = season==='winter'?0.05:0.28; MATS.waterMat.opacity = 1;
  // roofs are snow-covered in winter
  MATS.roofFlat.map = season==='winter'?TEX.surfaces.roofSnow:TEX.roofFlat;
  for(const k of Object.keys(TEX.roof)){ MATS[k].map = season==='winter'?TEX.surfaces.roofSnow:TEX.roof[k]; MATS[k].metalness = season==='winter'?0.02:0.18; }
  // sports surfaces: covered with snow in winter
  for(const k of Object.keys(TEX.pitch)){ const m=MATS[k]; if(!m) continue; m.map = season==='winter'?TEX.snowSoft:TEX.pitch[k]; m.color.set(season==='winter'?'#ffffff':(k==='pitchGreen'?'#ffffff':(k==='pitchGrass'?'#dfe8c8':'#ffffff'))); }
  // soil/garden beds under snow
  MATS.soil.map = season==='winter'?TEX.snowSoft:TEX.surfaces.earth; MATS.soil.color.set(season==='winter'?'#ffffff':'#b09a7e');
}
