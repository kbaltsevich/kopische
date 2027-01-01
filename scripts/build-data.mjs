// Builds src/world.json — a compact, game-ready reconstruction of Kopishche / Novaya Borovaya
// from OpenStreetMap (ODbL 1.0) and curated POIs from Yandex Maps / newbor.by.
import fs from 'fs';
import path from 'path';

const RAW='research/raw/osm/osm/';
const LAT0=53.9580, LON0=27.6650;
const MLAT=111320, MLON=111320*Math.cos(LAT0*Math.PI/180);
const PLAY={minX:-1700,maxX:1715,minZ:-1280,maxZ:1280};
const EXT={minX:-1810,maxX:1740,minZ:-1330,maxZ:1330};
const load=f=>JSON.parse(fs.readFileSync(RAW+f,'utf8')).elements;
const r1=v=>Math.round(v*10)/10;
const proj=(lon,lat)=>[r1((lon-LON0)*MLON), r1(-(lat-LAT0)*MLAT)];
const projLL=(lon,lat)=>[(lon-LON0)*MLON, -(lat-LAT0)*MLAT];
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0);};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const inExt=(x,z)=>x>=EXT.minX&&x<=EXT.maxX&&z>=EXT.minZ&&z<=EXT.maxZ;

// ---------- geometry helpers ----------
function signedArea(p){let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1];}return s/2;}
function centroid(p){let A=0,cx=0,cz=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];const f=a[0]*b[1]-b[0]*a[1];A+=f;cx+=(a[0]+b[0])*f;cz+=(a[1]+b[1])*f;}if(Math.abs(A)<1e-6){let x=0,z=0;for(const q of p){x+=q[0];z+=q[1];}return [x/p.length,z/p.length];}return [cx/(3*A),cz/(3*A)];}
function bbox(p){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const q of p){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);z0=Math.min(z0,q[1]);z1=Math.max(z1,q[1]);}return [x0,z0,x1,z1];}
function pointInPoly(x,z,p){let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const xi=p[i][0],zi=p[i][1],xj=p[j][0],zj=p[j][1];if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi)+xi))inside=!inside;}return inside;}
function distSeg(px,pz,ax,az,bx,bz){const dx=bx-ax,dz=bz-az;const l2=dx*dx+dz*dz;let t=l2?((px-ax)*dx+(pz-az)*dz)/l2:0;t=clamp(t,0,1);return Math.hypot(px-(ax+t*dx),pz-(az+t*dz));}
function rdp(points,eps){if(points.length<3)return points;const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;const stack=[[0,points.length-1]];while(stack.length){const [i0,i1]=stack.pop();let md=0,mi=-1;const ax=points[i0][0],az=points[i0][1],bx=points[i1][0],bz=points[i1][1];for(let i=i0+1;i<i1;i++){const dd=distSeg(points[i][0],points[i][1],ax,az,bx,bz);if(dd>md){md=dd;mi=i;}}if(md>eps){keep[mi]=1;stack.push([i0,mi],[mi,i1]);}}return points.filter((_,i)=>keep[i]);}
function polyLen(p){let l=0;for(let i=1;i<p.length;i++)l+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return l;}
function segsCross(a,b,c,d){const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return (o(a,b,c)*o(a,b,d)<0)&&(o(c,d,a)*o(c,d,b)<0);}
function polylineIntersect(a,b){for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++)if(segsCross(a[i-1],a[i],b[j-1],b[j]))return true;return false;}

// ---------- name normalization (Belarusian -> Russian display names) ----------
const STREET_MAP={
 'Астрашыцкая вуліца':'Острошицкая улица','Шафарнянская вуліца':'Шафарнянская улица','Гарадзецкая вуліца':'Городецкая улица','вуліца Сядых':'улица Седых','Гарадская вуліца':'Городская улица','вуліца Карбышава':'улица Карбышева','Спартыўная вуліца':'Спортивная улица','вуліца Гінтаўта':'улица Гинтовта','вуліца Лапаціна':'улица Лопатина','Авіяцыйная вуліца':'Авиационная улица','Нябесная вуліца':'Небесная улица','вуліца Леанарда да Вінчы':'улица Леонардо да Винчи','вуліца Братоў Райт':'улица Братьев Райт','вуліца Міхаіла Міля':'улица Михаила Миля','вуліца Мікалая Міхайлашава':'улица Николая Михайлашева','вуліца Арцёма Мікаяна':'улица Артёма Микояна','вуліца Вікенція Карповіча':'улица Викентия Карповича','вуліца Мікалая Камава':'улица Николая Камова','вуліца Амеліі Эрхарт':'улица Амелии Эрхарт','вуліца Аляксандра Якаўлева':'улица Александра Яковлева',"вуліца Валяр'яна Буцэвіча":"улица Валериана Буцевича",'Пілотная вуліца':'Пилотная улица','Ложынская вуліца':'Ложинская улица','Падгорная вуліца':'Подгорная улица','Лясная вуліца':'Лесная улица','вуліца Цікоцкага':'улица Тикоцкого','Славянская вуліца':'Славянская улица','Крынічная вуліца':'Криничная улица','Заходняя вуліца':'Западная улица','Славянскі завулак':'Славянский переулок','Беларуская вуліца':'Белорусская улица','Таёжная вуліца':'Таёжная улица','Каштанавая вуліца':'Каштановая улица','Ракаўская вуліца':'Раковская улица','Сонечная вуліца':'Солнечная улица','Баравая вуліца':'Боровая улица','Лагойская вуліца':'Логойская улица','Верхняя Лугавая вуліца':'Верхняя Луговая улица','Ніжняя Лугавая вуліца':'Нижняя Луговая улица','Паўднёвая вуліца':'Южная улица','Нізкая вуліца':'Низкая улица','Армейская вуліца':'Армейская улица','Ніжняя Баравая вуліца':'Нижняя Боровая улица','Уруцкая вуліца':'Уручская улица','Рачная вуліца':'Речная улица','Садовая вуліца':'Садовая улица','Лясны завулак':'Лесной переулок','вуліца Маневіча':'улица Маневича','Вясёлкавая вуліца':'Радужная улица','Лагойскі тракт':'Логойский тракт','Кальцавая вуліца':'Кольцевая улица','МКАД':'МКАД'
};
const WORD_MAP=[['вуліца','улица'],['праспект','проспект'],['завулак','переулок'],['Гінтаўта','Гинтовта'],['Лапаціна','Лопатина'],['Авіяцыйная','Авиационная'],['Нябесная','Небесная'],['Леанарда','Леонардо'],['да Вінчы','да Винчи'],['Міхаіла','Михаила'],['Міля','Миля'],['Мікалая','Николая'],['Міхайлашава','Михайлашева'],['Арцёма','Артёма'],['Мікаяна','Микояна'],['Вікенція','Викентия'],['Карповіча','Карповича'],['Камава','Камова'],['Амеліі','Амелии'],['Эрхарт','Эрхарт'],['Аляксандра','Александра'],['Якаўлева','Яковлева'],['Братоў','Братьев'],['Райт','Райт'],['Астрашыцкая','Острошицкая'],['Гарадзецкая','Городецкая'],['Цікоцкага','Тикоцкого'],['Крынічная','Криничная'],['Заходняя','Западная'],['Ракаўская','Раковская'],['Сонечная','Солнечная'],['Баравая','Боровая'],['Лагойская','Логойская'],['Лугавая','Луговая'],['Паўднёвая','Южная'],['Ніжняя','Нижняя'],['Нізкая','Низкая'],['Вясёлкавая','Радужная'],['Уруцкая','Уручская'],['Лясная','Лесная'],['Лясны','Лесной'],['Гарадская','Городская'],['Спартыўная','Спортивная'],['Шафарнянская','Шафарнянская'],['Аэрагеадэзіст','Аэрогеодезист'],['Могілкі','Кладбище']];
const PLACE_MAP={'Возера Капішчанскае':'Копыщанское озеро','Лясное возера':'Лесное озеро','Могілкі Уручча':'Кладбище Уручье','Могілкі в. Копішча':'Кладбище д. Копище','Лесапарк Зялёны Луг':'Лесопарк Зелёный Луг','Рымска-каталіцкая парафія Св. Францішка Асізскага':'Приход Св. Франциска Ассизского','Забудова авія-кварталу':'Застройка Авиа-квартала','Квартал FORrest':'Квартал Форрест','Квартал-Парк':'Квартал-Парк','Квартал «Центральный парк»':'Квартал «Центральный парк»','Спартыўна-аздараўленчы комплекс':'Спортивно-оздоровительный комплекс','Спартыўна-аздараўленчы комплекс Life City':'Спортивно-оздоровительный комплекс Life City','Лажероллерная трасса Первомайского района':'Лыжероллерная трасса Первомайского района','Баравая':'Боровая'};
function cleanPlace(s){if(!s)return '';if(PLACE_MAP[s])return PLACE_MAP[s];return toRu(s);}
function toRu(s){
 if(!s) return '';
 s=s.trim();
 if(STREET_MAP[s]) return STREET_MAP[s];
 let r=s;
 for(const [a,b] of WORD_MAP) r=r.split(a).join(b);
 r=r.replace(/і/g,'и').replace(/ў/g,'у').replace(/ё/g,'е').replace(/’|'|`/g,'').replace(/\s+/g,' ').trim();
 return r;
}

// ============================================================
// 1. BUILDINGS
// ============================================================
const rawB=load('buildings.json');
const buildings=[];
function parseNum(v){if(v==null)return null;const s=String(v).replace(',','.').replace(/[^\d.]/g,'');if(!s)return null;const n=parseFloat(s);return isFinite(n)?n:null;}
const APT_PALETTES=[
 // name, main, accent, base
 ['graphite_teal','#3d444b','#2f9fa0','dark'],['graphite_orange','#3e4045','#d1602d','dark'],['white_green','#e8ebe6','#63b24c','grey'],
 ['white_teal','#e5eae9','#2f8f99','grey'],['grey_orange','#8b9096','#cf6a3a','grey'],['brick_umber','#a26a4d','#6d4b3c','brown'],
 ['charcoal_white','#34383d','#e7e5df','dark'],['sand_mustard','#d5c5a6','#c99a32','brown'],['white_lime','#eceee7','#9bcf3f','grey'],
 ['sage_cream','#8d9c8a','#e8e2d4','grey'],['navy_cream','#34475d','#d9d3c4','dark'],['warmgray_green','#b8b2a6','#5a8f64','grey'],
 ['lightgray_blue','#d4d8dc','#4e7fa4','grey'],['terracotta_cream','#b55a3f','#eee4d2','brown']
];
const APT_WEIGHTS=[0,1,2,3,4,5,6,7,8,9,10,11,12,13, 0,2,4,6,8,1,3,5,7,9,10,11,12,13, 0,1,2,4,6,8];
const HOUSE_PALETTES=[['plaster_white','#e9e3d6','roof_brown'],['plaster_beige','#d8c3a0','roof_red'],['brick_red','#9c5a45','roof_dark'],['wood_dark','#7a5a41','roof_brown'],['grey_modern','#8d9196','roof_dark'],['wood_light','#b89b76','roof_green'],['terracotta','#b56b4d','roof_dark'],['sage','#9aa694','roof_brown']];
const baseHash=s=>hash(s);
let bid=0, skipped=0;
for(const b of rawB){
  if(!b.geometry||b.geometry.length<4) {skipped++;continue;}
  let pts=b.geometry.map(g=>proj(g.lon,g.lat));
  // drop duplicate closing point
  if(pts.length>3&&Math.hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1])<0.3) pts.pop();
  pts=rdp([...pts,pts[0]],0.10).slice(0,-1);
  if(pts.length<3){skipped++;continue;}
  // drop near-duplicate consecutive
  pts=pts.filter((p,i)=>i===0||Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1])>0.15);
  if(pts.length<3){skipped++;continue;}
  const ar=Math.abs(signedArea(pts)), c=centroid(pts), bb=bbox(pts);
  if(ar<5||!inExt(c[0],c[1])){skipped++;continue;}
  const t=b.tags||{};
  const bt=(t.building||'').toLowerCase();
  const lv=parseNum(t['building:levels']);
  const ht=parseNum(t.height);
  const amen=t.amenity, lei=t.leisure;
  const villageCoord=(c[0]>360&&c[0]<1180&&c[1]<175&&c[1]>-1180)||(c[1]<-760&&c[0]>40&&c[0]<1400);
  let kind='lowrise';
  if(['church','chapel','monastery'].includes(bt)||amen==='place_of_worship'||t.religion==='christian'&&bt==='church') kind='church';
  else if(['school','college'].includes(bt)||['school','college','university'].includes(amen)) kind='school';
  else if(bt==='kindergarten'||amen==='kindergarten') kind='kindergarten';
  else if(bt==='hospital'||amen==='hospital') kind='hospital';
  else if(bt==='dormitory'||bt==='apartments') kind='apartment';
  else if(bt==='residential') kind=(ar>650||(lv&&lv>=4))?'apartment':'townhouse';
  else if(bt==='house'||bt==='detached') kind='house';
  else if(['garages','garage','carport'].includes(bt)) kind='garage';
  else if(bt==='shed'||bt==='greenhouse') kind='shed';
  else if(bt==='roof') kind='canopy';
  else if(bt==='parking'||amen==='parking'||amen==='parking_entrance') kind='parking';
  else if(['retail','shop','supermarket','mall','kiosk'].includes(bt)||t.shop||t.shop==='mall') kind='retail';
  else if(['commercial','office','hotel'].includes(bt)) kind='commercial';
  else if(['industrial','warehouse','hangar','service','fire_station','construction'].includes(bt)) kind='industrial';
  else if(amen==='clinic'||amen==='doctors'||t.healthcare) kind='clinic';
  else if(lei==='sports_centre'||lei==='fitness_centre'||t.sport) kind='sports';
  else if(amen==='cafe'||amen==='restaurant'||amen==='fast_food'||amen==='bank'||amen==='post_office') kind='lowrise';
  else {
    if((lv&&lv>=4)&&ar>380) kind='apartment';
    else if(ar<75&&!t['addr:street']) kind='shed';
    else if(villageCoord&&ar<560&&(!lv||lv<=2)) kind='house';
    else if((lv&&lv>=1&&lv<=3)&&ar>700&&t['addr:street']) kind='lowrise';
    else if(ar<230&&(!lv||lv<=2)) kind='house';
    else kind='lowrise';
  }
  // untagged large sheds / outbuildings in private sector
  if(villageCoord&&kind==='lowrise'&&!lv&&!t.name&&!t['addr:street']&&ar<620) kind='house';
  // special: named public buildings stored as building=yes with levels
  if(kind==='lowrise'&&t.name){
    if(/поліклінік|поликлиник/i.test(t.name)) kind='hospital';
    else if(/сад|kindergarten/i.test(t.name)&&/сад/i.test(t.name)) kind='kindergarten';
    else if(/школ/i.test(t.name)) kind='school';
  }
  // floors / height
  let floorH=3.0, floors=1, parapet=0.6, h=0;
  if(kind==='apartment'){floorH=3.0;floors=lv?clamp(Math.round(lv),4,30):(ar>1400?10:(ar>800?9:8));parapet=0.8;}
  else if(kind==='parking'){floorH=3.1;floors=lv?clamp(Math.round(lv),1,8):(ar>1600?3:2);parapet=0.7;}
  else if(kind==='school'){floorH=3.9;floors=lv?clamp(Math.round(lv),1,4):3;parapet=0.9;}
  else if(kind==='kindergarten'){floorH=3.8;floors=lv?clamp(Math.round(lv),1,3):2;parapet=0.8;}
  else if(kind==='hospital'){floorH=3.6;floors=lv?clamp(Math.round(lv),2,10):(ar>1500?7:5);parapet=0.9;}
  else if(kind==='clinic'){floorH=3.6;floors=lv?clamp(Math.round(lv),1,6):(ar>700?3:2);parapet=0.8;}
  else if(kind==='retail'){floorH=4.2;floors=lv?clamp(Math.round(lv),1,4):(ar>1500?2:1);parapet=0.8;}
  else if(kind==='commercial'){floorH=3.7;floors=lv?clamp(Math.round(lv),1,20):(ar>1000?4:(ar>400?2:1));parapet=0.8;}
  else if(kind==='industrial'){floorH=5.2;floors=lv?clamp(Math.round(lv),1,4):(ar>1300?1:(ar>500?1:1));parapet=1.0;}
  else if(kind==='lowrise'){floorH=3.6;floors=lv?clamp(Math.round(lv),1,5):(ar>1200?2:1);parapet=0.7;}
  else if(kind==='townhouse'){floorH=3.0;floors=lv?clamp(Math.round(lv),1,4):(ar>420?3:2);parapet=0.4;}
  else if(kind==='house'){floorH=3.0;floors=lv?clamp(Math.round(lv),1,3):(ar<95?1:2);parapet=0.2;}
  else if(kind==='village'){floorH=2.7;floors=1;parapet=0.15;}
  else if(kind==='garage'){floorH=2.5;floors=1;parapet=0.25;}
  else if(kind==='shed'){floorH=2.5;floors=1;parapet=0.2;}
  else if(kind==='sports'){floorH=5.0;floors=lv?clamp(Math.round(lv),1,4):(ar>900?2:1);parapet=0.8;}
  else if(kind==='church'){floorH=5.5;floors=lv?clamp(Math.round(lv),1,3):1;parapet=0.5;}
  h=floors*floorH+parapet;
  if(ht!==null&&ht>2.2){ const hh=kind==='apartment'||kind==='commercial'||kind==='hospital'||kind==='school'? ht+(kind==='apartment'?0.8:0.6):ht; if(hh>h-0.2&&hh<130){h=hh; if(ht/floorH>floors+0.4) floors=Math.min(30,Math.round(ht/floorH));} }
  if(kind==='canopy'){h=Math.max(2.6,Math.min(ht||3.2,5));floors=1;}
  const id=bid++;
  const idStr=String(b.id||id);
  const dh=baseHash(idStr+(t['addr:street']||'')+(t['addr:housenumber']||''));
  const streetBE=t['addr:street']||'', house=t['addr:housenumber']||'';
  const street=toRu(streetBE);
  const addr=[street,house].filter(Boolean).join(', ');
  const name=t.name||'';
  const isOldVillage=villageCoord&&['house','townhouse','shed','garage'].includes(kind);
  const privateSector=villageCoord&&['house','shed','garage'].includes(kind);
  let theme='',roof='flat',roofColor='#3d4145',accent=false,base='grey';
  if(kind==='apartment'){
    let pi=APT_WEIGHTS[dh%APT_WEIGHTS.length];
    // facade palettes follow the real Yandex street panoramas for the main streets
    if(/Авиационная|Михаила Миля|Братьев Райт|Леонардо/.test(street)) pi=[0,1,4,3,6,11,2][dh%7];
    else if(/Лопатина/.test(street)) pi=[2,3,12,13,5,11][dh%6];
    else if(/Гинтовта/.test(street)) pi=[8,2,4,1,6][dh%5];
    else if(/Городская|Городецкая|Тикоцкого/.test(street)) pi=[1,4,5,7,11][dh%5];
    else if(/Небесная/.test(street)) pi=[0,3,6,8,1][dh%5];
    if(/форрест|forest/i.test(name)) pi=0;
    const pal=APT_PALETTES[pi]; theme=pal[0]; base=pal[3]; accent=true;
    roofColor=['#3f4348','#4b4f55','#55585c'][dh%3];
  } else if(kind==='townhouse'){
    const pal=HOUSE_PALETTES[(dh+3)%HOUSE_PALETTES.length]; theme=pal[0]; roof='gable'; roofColor=pal[2]; accent=false;
    if(ar>520){roof='flat';theme=['grey_modern','plaster_white','brick_red','terracotta'][dh%4];}
  } else if(kind==='house'){
    const pal=HOUSE_PALETTES[dh%HOUSE_PALETTES.length]; theme=pal[0]; roof='gable'; roofColor=pal[2]; accent=false;
    if(ar>430){roof='flat';theme=['grey_modern','plaster_white','brick_red','terracotta'][dh%4];}
    if(isOldVillage&&dh%4!==0){theme=['plaster_white','wood_dark','wood_light','plaster_beige','brick_red'][dh%5]; roofColor=['roof_brown','roof_red','roof_dark','roof_green'][dh%4];}
    if(isOldVillage&&ar<48&&!t['addr:housenumber']){kind='shed';theme=dh%2?'shed_wood':'shed_metal';roof='gable';roofColor=dh%2?'#5c544b':'#6e7277';}
  } else if(kind==='garage'){theme=dh%2?'garage_brick':'garage_grey';roof='flat';roofColor='#565a5e';}
  else if(kind==='shed'){theme=dh%2?'shed_wood':'shed_metal';roof='gable';roofColor=dh%2?'#5c544b':'#6e7277';}
  else if(kind==='canopy'){theme='canopy';roof='none';}
  else if(kind==='parking'){theme=dh%2?'parking_concrete':'parking_concrete2';roof='flat';roofColor='#4f5459';}
  else if(kind==='school'){theme=['school_white','school_green','school_blue','school_yellow'][dh%4];roof='flat';roofColor='#5a6067';}
  else if(kind==='kindergarten'){theme=['kg_yellow','kg_green','kg_orange','kg_blue'][dh%4];roof='flat';roofColor='#60666c';}
  else if(kind==='hospital'||kind==='clinic'){theme=kind==='clinic'?['clinic_white','clinic_teal'][dh%2]:'hospital_white';roof='flat';roofColor='#59616b';}
  else if(kind==='retail'){theme=['retail_glass','retail_grey','retail_warm','retail_blue'][dh%4];roof='flat';roofColor='#464b51';}
  else if(kind==='commercial'){theme=['office_glass','office_white','office_dark','office_beige'][dh%4];roof='flat';roofColor='#484d54';}
  else if(kind==='industrial'){theme=['ind_grey','ind_blue','ind_beige','ind_brick'][dh%4];roof='flat';roofColor=['#6a6f75','#5d6c7d','#7a746b'][dh%3];}
  else if(kind==='sports'){theme=['sport_blue','sport_white'][dh%2];roof='flat';roofColor='#51575e';}
  else if(kind==='lowrise'){theme=['low_office','low_brick','low_white','low_dark','low_green'][dh%5];roof=['flat','flat','flat','gable'][dh%4];roofColor=['#4b4f54','#6b4f43','#4c596b'][dh%3];}
  else if(kind==='church'){theme='church_custom';roof='none';}
  const rec={id,b:Number(b.id)||0,p:pts,c:[r1(c[0]),r1(c[1])],a:Math.round(ar),k:kind,t:theme,f:floors,fh:floorH,h:r1(h),base,accent:accent?1:0,roof,rc:roofColor,street,house,addr,n:name,s:Number(t['addr:street']?1:0),hm:privateSector?1:0,bb:bb.map(r1)};
  // name:ru if available
  if(t['name:ru']) rec.n=t['name:ru'];
  // --- photo-verified colour overrides (Wikimedia Commons 2025-2026, Yandex Maps) ---
  if(kind==='apartment' && /Небесная/.test(street) && house==='1/2'){
    // «Дом с градусником» (Commons 16-17): white/grey panels with bright lime-green stripes, dark ground floor
    rec.t='white_lime'; rec.base='dark'; rec.accent=1;
  }
  if(kind==='commercial' && /Леонардо/.test(street) && house==='3'){
    // гипермаркет «Соседи» (Commons 18-25): white lattice facade with green inserts, not a dark glass box
    rec.t='retail_sosedi';
  }
  if(kind==='retail' && /Соседи/i.test(rec.n)) rec.t='retail_sosedi';
  if(kind==='sports' && Math.hypot(rec.c[0]-198,rec.c[1]-313)<40){
    // «Спортивный центр Новой Боровой» (Commons 34): saturated blue volume with orange side
    rec.t='sport_blue';
  }
  if(kind==='apartment' && /Подгорная/.test(street) && house==='21В'){
    // Yandex Maps panorama + photos: grey/white panel tower with orange inserts, built on a resident parking podium
    rec.t='grey_orange'; rec.base='dark'; rec.accent=1; rec.parkingPodium=1;
  }
  if(kind==='parking') rec.parkingHouse=1;
  // Yandex Maps / panorama of Авиационная улица (2026): школа № 1 и Школа Будущего (Авиационная, 2) — светлые панельные корпуса
  if(kind==='school' && Math.hypot(rec.c[0]-259, rec.c[1]-393)<130){ rec.t='school_white'; rec.roof='flat'; if(!rec.addr){ rec.addr='Авиационная улица, 2'; rec.street='Авиационная улица'; rec.house='2'; rec.s=1; } }
  buildings.push(rec);
}
// Yandex Maps (browser check 01.01.2027): Средняя школа № 2 д. Копище (ул. Николая Камова, 15) стоит внутри
// огороженной территории OSM way 1318608074 (центр ≈ -812,-580). В OSM есть только участок без контура здания —
// добавляем трёхэтажный панельный корпус школы точно по метке Яндекс Карт, чтобы карта соответствовала Яндексу.
{
  const cx=-812, cz=-580, ang=-0.26, hw=31, hd=11.5, ca=Math.cos(ang), sa=Math.sin(ang);
  const pts=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([u,v])=>[r1(cx+u*ca-v*sa), r1(cz+u*sa+v*ca)]);
  const xs=pts.map(q=>q[0]), zs=pts.map(q=>q[1]);
  buildings.push({id:bid++,b:0,p:pts,c:[cx,cz],a:Math.round(4*hw*hd),k:'school',t:'school_green',f:3,fh:3.8,h:r1(3*3.8+0.8),base:'grey',accent:0,roof:'flat',rc:'#5a6067',street:'улица Николая Камова',house:'15',addr:'улица Николая Камова, 15',n:'Средняя школа № 2 д. Копище',s:1,hm:0,bb:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]});
}
// building spatial index
const BG=40; const bGrid=new Map();
function cellKey(x,z){return Math.floor(x/BG)+','+Math.floor(z/BG);}
function addBuildingToGrid(i){const b=buildings[i];const [x0,z0,x1,z1]=b.bb;for(let gx=Math.floor(x0/BG);gx<=Math.floor(x1/BG);gx++)for(let gz=Math.floor(z0/BG);gz<=Math.floor(z1/BG);gz++){const k=gx+','+gz;if(!bGrid.has(k))bGrid.set(k,[]);bGrid.get(k).push(i);}}
buildings.forEach((_,i)=>addBuildingToGrid(i));
function buildingsNear(x,z,r=BG){const out=[];for(let gx=Math.floor((x-r)/BG);gx<=Math.floor((x+r)/BG);gx++)for(let gz=Math.floor((z-r)/BG);gz<=Math.floor((z+r)/BG);gz++){const a=bGrid.get(gx+','+gz);if(a)for(const i of a)out.push(i);}return [...new Set(out)];}
function pointInBuilding(x,z,margin=0){for(const i of buildingsNear(x,z,Math.max(margin,2))){const b=buildings[i];if(x<b.bb[0]-margin||x>b.bb[2]+margin||z<b.bb[1]-margin||z>b.bb[3]+margin)continue;if(b.k==='canopy')continue;if(pointInPoly(x,z,b.p))return i;if(margin>0){for(let j=0;j<b.p.length;j++){if(distSeg(x,z,b.p[j][0],b.p[j][1],b.p[(j+1)%b.p.length][0],b.p[(j+1)%b.p.length][1])<margin)return i;}}}return -1;}
function nearestBuilding(x,z,maxD=40){let best=-1,bd=maxD;for(const i of buildingsNear(x,z,maxD+5)){const b=buildings[i];if(b.k==='canopy'||b.k==='shed'||b.k==='garage')continue;const dx=Math.max(b.bb[0]-x,0,x-b.bb[2]),dz=Math.max(b.bb[1]-z,0,z-b.bb[3]);let d=Math.hypot(dx,dz);if(d===0){d=Math.hypot(b.c[0]-x,b.c[1]-z)*0.4;}if(d<bd){bd=d;best=i;}}return best;}

// ============================================================
// 2. ROADS / STREETS
// ============================================================
const rawR=load('roads.json');
const roads=[]; const streetIndex=new Map(); const streets=[];
function getStreet(be,ru){if(!be)return -1;if(streetIndex.has(be))return streetIndex.get(be);const idx=streets.length;streets.push({n:ru||toRu(be),be});streetIndex.set(be,idx);return idx;}
const ROAD_W={trunk:15,trunk_link:8,primary:12,primary_link:7,secondary:9.5,secondary_link:6,tertiary:8,tertiary_link:5.5,residential:6.4,unclassified:5.8,service:4.8,living_street:5,pedestrian:6,footway:2.3,cycleway:2.6,path:1.8,steps:2.0,track:3.0,construction:5,bus_stop:0};
let rid=0;
for(const r of rawR){
  if(!r.geometry||r.geometry.length<2)continue;
  const t=r.tags||{}; const hw=t.highway;
  if(!ROAD_W[hw]||hw==='bus_stop'||hw==='elevator'||hw==='platform')continue;
  let pts=r.geometry.map(g=>proj(g.lon,g.lat));
  // drop duplicates
  pts=pts.filter((p,i)=>i===0||Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1])>0.05);
  if(pts.length<2)continue;
  if(!pts.some(p=>inExt(p[0],p[1])))continue;
  // dedupe overlapping ways with same endpoints? keep all
  const cls=hw;
  // width
  let w=ROAD_W[hw];
  const lanes=parseNum(t.lanes), widthTag=parseNum(t.width);
  if(['trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','unclassified'].includes(hw)){
    if(lanes){w=Math.max(w,lanes*3.15+(hw==='trunk'?1.5:0.8));}
    if(widthTag&&widthTag>=2.8&&widthTag<=22){ if(!lanes||widthTag>=lanes*2.7) w=clamp(widthTag,3,22); }
    if(hw==='trunk') w=clamp(w,15,19);
    if(hw==='secondary'&&lanes>=4) w=Math.min(w,18);
  } else if(hw==='service'){
    const sv=t.service; w=sv==='parking_aisle'?5.2:sv==='driveway'?4.2:sv==='drive-through'?4.2:4.8;
  } else if(hw==='footway'){
    w=t.width?clamp(parseNum(t.width)||2.3,1.2,5):2.3; if(t.bicycle==='designated'&&t.segregated==='yes') w=Math.max(w,3.2);
  } else if(hw==='cycleway'){ w=t.width?clamp(parseNum(t.width)||2.6,2,4):2.6; }
  else if(hw==='path'){ w=2.0; }
  else if(hw==='track'){ w=3.2; }
  // bridge/tunnel/layer
  const layer=parseNum(t.layer)||0;
  let oneway=t.oneway==='yes'||t.oneway==='1'||t.oneway==='-1';
  // convert cycleway: if footway shared?
  let c=cls;
  if(hw==='footway'&&(t.bicycle==='designated'||t.segregated==='yes')) c='cycleway';
  // surface category
  let surf=t.surface||'';
  if(!surf){surf=(['footway','cycleway','pedestrian'].includes(c)?'paving':(['path','track'].includes(c)?'ground':'asphalt'));}
  // simplify
  const sp=rdp(pts, c==='steps'?0.2:0.35);
  const len=polyLen(sp);
  if(len<0.8)continue;
  const sIdx=getStreet(t.name, t['name:ru']||null);
  roads.push({id:rid++,c,p:sp,w:r1(w),s:sIdx,o:oneway?1:0,sg:sp,ow:oneway?1:0,ln:lanes?Math.round(lanes):0,su:surf,br:t.bridge&&t.bridge!=='no'?1:0,tn:t.tunnel&&t.tunnel!=='no'?1:0,l:layer,len:Math.round(len)});
}
// road spatial index for crossings / trees
const RG=20; const rSegGrid=new Map();
function addSegToGrid(gi,x1,z1,x2,z2,w,cls){const gx0=Math.floor((Math.min(x1,x2)-w-3)/RG),gx1=Math.floor((Math.max(x1,x2)+w+3)/RG),gz0=Math.floor((Math.min(z1,z2)-w-3)/RG),gz1=Math.floor((Math.max(z1,z2)+w+3)/RG);for(let gx=gx0;gx<=gx1;gx++)for(let gz=gz0;gz<=gz1;gz++){const k=gx+','+gz;if(!rSegGrid.has(k))rSegGrid.set(k,[]);rSegGrid.get(k).push(gi);}}
const rSegs=[];
for(const r of roads){for(let i=1;i<r.p.length;i++){rSegs.push({x1:r.p[i-1][0],z1:r.p[i-1][1],x2:r.p[i][0],z2:r.p[i][1],w:r.w,c:r.c,rid:r.id});}}
rSegs.forEach((s,i)=>addSegToGrid(i,s.x1,s.z1,s.x2,s.z2,s.w,s.c));
function distToRoads(x,z,filterFn=null,rad=2){let md=1e9,near=null;const R=Math.max(rad,28);for(let gx=Math.floor((x-R)/RG);gx<=Math.floor((x+R)/RG);gx++)for(let gz=Math.floor((z-R)/RG);gz<=Math.floor((z+R)/RG);gz++){const a=rSegGrid.get(gx+','+gz);if(!a)continue;for(const si of a){const s=rSegs[si];if(filterFn&&!filterFn(s))continue;const d=distSeg(x,z,s.x1,s.z1,s.x2,s.z2);if(d<md){md=d;near=s;}}}return {d:md,seg:near};}

// Crossings (zebra) where footways touch major roads
const crossings=[]; const crossingSeen=new Map();
const majorSegsByGrid=new Map(); const CG=24;
for(const s of rSegs){if(!['trunk','primary','secondary','tertiary','residential','unclassified'].includes(s.c)||s.w<6.2)continue;const idx=rSegs.indexOf(s);for(let gx=Math.floor((Math.min(s.x1,s.x2)-2)/CG);gx<=Math.floor((Math.max(s.x1,s.x2)+2)/CG);gx++)for(let gz=Math.floor((Math.min(s.z1,s.z2)-2)/CG);gz<=Math.floor((Math.max(s.z1,s.z2)+2)/CG);gz++){const k=gx+','+gz;if(!majorSegsByGrid.has(k))majorSegsByGrid.set(k,[]);majorSegsByGrid.get(k).push(idx);}}
const footVerts=[];
for(const r of roads){if(['footway','path','cycleway','pedestrian','steps'].includes(r.c)){for(const p of r.p)footVerts.push([p[0],p[1],r.c]);}}
for(const [vx,vz,vc] of footVerts){
  const k=Math.floor(vx/CG)+','+Math.floor(vz/CG);let best=null,bd=1.6;
  for(let gx=Math.floor(vx/CG)-1;gx<=Math.floor(vx/CG)+1;gx++)for(let gz=Math.floor(vz/CG)-1;gz<=Math.floor(vz/CG)+1;gz++){const a=majorSegsByGrid.get(gx+','+gz);if(!a)continue;for(const si of a){const s=rSegs[si];const d=distSeg(vx,vz,s.x1,s.z1,s.x2,s.z2);if(d<bd){bd=d;best=s;}}}
  if(!best)continue;
  const dx=best.x2-best.x1,dz=best.z2-best.z1,l2=dx*dx+dz*dz;let tt=l2?((vx-best.x1)*dx+(vz-best.z1)*dz)/l2:0;tt=clamp(tt,0,1);
  // skip near road endpoints (junctions) to avoid clutter
  if(tt<0.06||tt>0.94)continue;
  const px=best.x1+dx*tt, pz=best.z1+dz*tt, L=Math.hypot(dx,dz), nx=dx/L, nz=dz/L;
  // avoid crossings close to another already found
  const key=Math.round(px/10)+','+Math.round(pz/10);
  let dup=false;for(let ax=-2;ax<=2;ax++)for(let az=-2;az<=2;az++){const arr=crossingSeen.get((Math.round(px/10)+ax)+','+(Math.round(pz/10)+az));if(arr)for(const c of arr){if(Math.hypot(c[0]-px,c[1]-pz)<13)dup=true;}}
  if(dup)continue;
  if(!crossingSeen.has(key))crossingSeen.set(key,[]);crossingSeen.get(key).push([px,pz]);
  crossings.push({x:r1(px),z:r1(pz),nx:+nx.toFixed(3),nz:+nz.toFixed(3),w:r1(best.w),c:best.c});
  if(crossings.length>=400)break;
}

// ============================================================
// 3. LANDUSE / WATER / SPORTS / PARKING
// ============================================================
const rawL=load('land.json');
const land=[]; const waterways=[]; const work=[];
for(const e of rawL){
  const t=e.tags||{}; const g=e.geometry; if(!g||g.length<2)continue;
  // waterway / tree_row / bridge lines
  if(t.waterway){ if(g.length>=2){const p=rdp(g.map(q=>proj(q.lon,q.lat)),0.6); if(p.some(q=>inExt(q[0],q[1])))waterways.push({c:t.waterway,p});} continue; }
  if(t.natural==='tree_row'||t.man_made==='bridge'||t.man_made==='pier'||t.barrier||t.highway)continue;
  let c=null,extra={};
  const lu=t.landuse, na=t.natural, le=t.leisure;
  if(na==='water'||t.water){c='water';}
  else if(na==='wood'||lu==='forest'){c='forest';extra.lt=t.leaf_type||'';}
  else if(lu==='grass'||lu==='meadow'||lu==='village_green'||na==='grassland'||na==='heath'){c='grass';}
  else if(na==='scrub'){c='scrub';}
  else if(lu==='residential'){c='residential';}
  else if(lu==='education'){c='education';}
  else if(lu==='retail'||lu==='commercial'){c='retail';}
  else if(lu==='industrial'||t.man_made==='wastewater_plant'){c='industrial';}
  else if(lu==='construction'){c='construction';}
  else if(lu==='cemetery'){c='cemetery';}
  else if(lu==='allotments'){c='allotments';}
  else if(lu==='farmland'){c='farmland';}
  else if(lu==='religious'){c='religious';}
  else if(lu==='military'||lu==='military'){continue;}
  else if(lu==='aquaculture'||lu==='reservoir'||lu==='basin'){c='water';}
  else if(le==='park'||le==='garden'){c='park';}
  else if(le==='pitch'){c='pitch';extra.sp=(t.sport||'soccer').split(';')[0];extra.sf=t.surface||'';extra.lit=t.lit==='yes'?1:0;}
  else if(le==='track'){c='track';extra.sp=(t.sport||'running').split(';')[0];extra.sf=t.surface||'';extra.lit=t.lit==='yes'?1:0;}
  else if(le==='playground'){c='playground';extra.th=t['playground:theme']||t.playground||'';extra.sf=t.surface||'';}
  else if(le==='dog_park'){c='dog_park';}
  else if(le==='fitness_station'){c='fitness';extra.sp=t.fitness_station||'';}
  else if(le==='sports_centre'){c='sports_centre';extra.sp=(t.sport||'').split(';')[0];}
  else if(le==='stadium'){c='stadium';}
  else if(t.building)continue; // non-area land tags on buildings
  else continue;
  let pts=g.map(q=>proj(q.lon,q.lat));
  if(pts.length>3&&Math.hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1])<0.5)pts.pop();
  pts=rdp([...pts,pts[0]],c==='pitch'||c==='playground'||c==='track'?0.25:0.45,).slice(0,-1);
  if(pts.length<3){ // try without closing trick
    pts=g.map(q=>proj(q.lon,q.lat)); if(pts.length>3)pts.pop(); else continue;
  }
  const ar=Math.abs(signedArea(pts)); if(ar<(c==='water'?20:c==='pitch'||c==='playground'?8:25))continue;
  const cc=centroid(pts); if(!inExt(cc[0],cc[1]))continue;
  if(ar>2500000)continue;
  const rec={c,p:pts,a:Math.round(ar),n:cleanPlace(t['name:ru']||t.name||''),...extra};
  land.push(rec);
}
// ---------------------------------------------------------------------------
//  Satellite-derived dense forest cover (reference: Esri World Imagery screenshot)
//  OSM forest polygons in this area are outdated/incomplete (e.g. the big pine forest
//  along Lopatina is missing), so we replace them with a classified tree-cover mask.
// ---------------------------------------------------------------------------
for(let i=land.length-1;i>=0;i--) if(land[i].c==='forest') land.splice(i,1);
try {
  const FM=JSON.parse(fs.readFileSync('research/forest-mask.json','utf8').replace(/^\uFEFF/,''));
  const cellSet=new Set(FM.cells.map(c=>c[0]+'_'+c[1]));
  const cw=(FM.world.x1-FM.world.x0)*FM.cellPx/FM.imageW, ch=(FM.world.z1-FM.world.z0)*FM.cellPx/FM.imageH;
  const cellX0=cx=>FM.world.x0+cx*cw, cellZ0=cy=>FM.world.z0+cy*ch;
  const waterPolysForForest=land.filter(l=>l.c==='water').map(l=>l.p);
  function cellUsable(cx,cy){
    const x0=cellX0(cx), z0=cellZ0(cy), x1=x0+cw, z1=z0+ch, mx=(x0+x1)/2, mz=(z0+z1)/2;
    if(x1<-1900||x0>1950||z1<-1500||z0>1500) return false;
    // no buildings in the cell (houses, garages, village yards, etc.)
    const gx0=Math.floor((x0-8)/BG), gx1=Math.floor((x1+8)/BG), gz0=Math.floor((z0-8)/BG), gz1=Math.floor((z1+8)/BG); const seen=new Set();
    for(let gx=gx0;gx<=gx1;gx++) for(let gz=gz0;gz<=gz1;gz++){ const a=bGrid.get(gx+','+gz); if(!a) continue; for(const bi of a){ if(seen.has(bi)) continue; seen.add(bi); const b=buildings[bi]; if(b.k==='canopy') continue; const bb=b.bb; if(bb[0]<x1+6&&bb[2]>x0-6&&bb[1]<z1+6&&bb[3]>z0-6){ // precise enough: centroid or bbox overlap
        // if forest cell shares only a tiny corner with a big bbox, require centroid/edge proximity
        const cxb=Math.max(x0,Math.min((bb[0]+bb[2])/2,x1)), czb=Math.max(z0,Math.min((bb[1]+bb[3])/2,z1)); const d=Math.hypot(((bb[0]+bb[2])/2)-cxb,((bb[1]+bb[3])/2)-czb); if(d<Math.max(bb[2]-bb[0],bb[3]-bb[1])*0.5+5) return false; } } }
    // no water
    for(const p of waterPolysForForest){ const bb=bbox(p); if(bb[2]<x0||bb[0]>x1||bb[3]<z0||bb[1]>z1) continue; if(pointInPoly(mx,mz,p)) return false; }
    // no motor roads / wide clearings crossing the cell
    const samples=[[x0+5,z0+5],[x1-5,z0+5],[x1-5,z1-5],[x0+5,z1-5],[mx,mz],[mx,z0+4],[mx,z1-4],[x0+4,mz],[x1-4,mz]];
    for(const [sx,sz] of samples){ const rr=distToRoads(sx,sz,null,0); if(rr.seg){ const wide=['trunk','primary','secondary','tertiary','residential','unclassified','service','footway','path','cycleway'].includes(rr.seg.c); if(wide && rr.d < (rr.seg.c==='footway'||rr.seg.c==='path'||rr.seg.c==='cycleway'?7:rr.seg.w/2+7)) return false; } }
    return true;
  }
  const usable=new Set();
  for(const key of cellSet){ const [cx,cy]=key.split('_').map(Number); if(cellUsable(cx,cy)) usable.add(key); }
  // Pine forest belt along Lopatina street (as seen on satellite views; add free cells within 140 m of the street)
  const lopSegs=[]; for(const r of roads){ if(streets[r.s]?.n!=='улица Лопатина') continue; for(let i=1;i<r.p.length;i++){ if(r.p[i][0]>180&&r.p[i][0]<1500) lopSegs.push([r.p[i-1],r.p[i]]); } }
  const noForestPolys=land.filter(l=>['pitch','playground','track','dog_park','fitness','sports_centre','education','water','cemetery'].includes(l.c)&&l.p&&l.p.length>2).map(l=>l.p);
  function pointBlockedLop(x,z){
    for(const bi of buildingsNear(x,z,4)){ const b=buildings[bi]; if(b.k==='canopy'||b.k==='shed') continue; if(x>b.bb[0]-3&&x<b.bb[2]+3&&z>b.bb[1]-3&&z<b.bb[3]+3&&pointInPoly(x,z,b.p)) return true; }
    for(const p of noForestPolys){ const bb=bbox(p); if(x<bb[0]||x>bb[2]||z<bb[1]||z>bb[3]) continue; if(pointInPoly(x,z,p)) return true; }
    return false;
  }
  function cellUsableLop(cx,cy){
    const x0=cellX0(cx), z0=cellZ0(cy), x1=x0+cw, z1=z0+ch;
    for(const fx of [0.14,0.5,0.86]) for(const fz of [0.14,0.5,0.86]){ const x=x0+cw*fx, z=z0+ch*fz; if(pointBlockedLop(x,z)) return false; }
    const mx=x0+cw/2, mz=z0+ch/2; for(const [sx,sz] of [[x0+6,z0+6],[x1-6,z0+6],[x1-6,z1-6],[x0+6,z1-6],[mx,mz]]){ const rr=distToRoads(sx,sz,null,0); if(rr.seg && ['trunk','primary','secondary','tertiary','residential','unclassified'].includes(rr.seg.c) && rr.d<rr.seg.w/2+4) return false; if(rr.seg && rr.seg.c==='service' && rr.d<4.5) return false; }
    return true;
  }
  for(let cy=0;cy<FM.rows;cy++) for(let cx=0;cx<FM.cols;cx++){ const key=cx+'_'+cy; if(usable.has(key)) continue; const px=cellX0(cx)+cw/2, pz=cellZ0(cy)+ch/2; if(px<-1550||px>1420||pz<-1100||pz>1100) continue;
    let md=1e9; for(const [a,b] of lopSegs){ const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1; let t=((px-a[0])*dx+(pz-a[1])*dz)/l2; t=clamp(t,0,1); md=Math.min(md,Math.hypot(px-(a[0]+dx*t),pz-(a[1]+dz*t))); }
    if(md<140 && cellUsableLop(cx,cy)) usable.add(key);
  }
  // merge horizontally adjacent cells into row runs
  let rectCount=0, forestArea=0; const cols=FM.cols, rows=FM.rows;
  for(let cy=0;cy<rows;cy++){
    let cx=0; while(cx<cols){ if(!usable.has(cx+'_'+cy)){ cx++; continue; } let c2=cx; while(c2+1<cols && usable.has((c2+1)+'_'+cy)) c2++;
      const x0=Math.round(cellX0(cx)*10)/10, x1=Math.round(cellX0(c2+1)*10)/10, z0=Math.round(cellZ0(cy)*10)/10, z1=Math.round(cellZ0(cy+1)*10)/10;
      const midX=(x0+x1)/2; const east=midX>700; land.push({c:'forest',p:[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],a:Math.round((x1-x0)*(z1-z0)),n:'',lt:east?'mixed':'broadleaved'}); rectCount++; forestArea+=(x1-x0)*(z1-z0); cx=c2+1;
    }
  }
  console.log('satellite forest: usable cells',usable.size,'runs',rectCount,'area',Math.round(forestArea/10000)+' ha');
} catch(err){ console.error('forest mask failed', err.message); }

// parking polygons from POIs (amenity=parking ways with geometry)
const rawP=load('pois.json');
const parkings=[];
for(const e of rawP){
  const t=e.tags||{};
  if(e.type!=='way'||!e.geometry||e.geometry.length<4)continue;
  const isP=t.amenity==='parking'||t.amenity==='parking_space'||t.parking==='surface';
  if(!isP)continue;
  let p=e.geometry.map(q=>proj(q.lon,q.lat));
  if(p.length>3&&Math.hypot(p[0][0]-p[p.length-1][0],p[0][1]-p[p.length-1][1])<0.5)p.pop();
  p=rdp([...p,p[0]],0.35).slice(0,-1);
  if(p.length<3)continue; const ar=Math.abs(signedArea(p)); if(ar<45)continue; const cc=centroid(p); if(!inExt(cc[0],cc[1]))continue;
  parkings.push({p,a:Math.round(ar)});
}

// ============================================================
// 4. POIs & LANDMARKS
// ============================================================
const POI_CAT={
 cafe:['cafe','fast_food','restaurant','bakery','pub','bar','ice_cream','food_court'], shop:['supermarket','convenience','greengrocer','butcher','bakery','mall','department_store','clothes','florist','alcohol','pet','mobile_phone','toys','books','gift','cosmetics','bicycle','car','furniture','electronics','variety_store','houseware','seafood','confectionery','pastry','coffee','tea','health_food','wine','tobacco','e-cigarette','chemist','beauty','hairdresser','dry_cleaning','laundry','tailor','shoe_repair','photo','optician','travel_agency','sports','outdoor','fabric','craft','interior_decoration','paint','hardware','doityourself','garden_centre','farm','deli','dairy','cheese','chocolate','confectionery'],
 pharmacy:['pharmacy'], bank:['bank','atm','bureau_de_change'], post:['post_office','post_box','parcel_locker'], clinic:['clinic','doctors','dentist','hospital','veterinary'], sport:['fitness_centre','sports_centre','dance','martial_arts','gym'], service:['car_repair','car_wash','driving_school','car_rental','bicycle_rental','repair','tailor','hairdresser']
};
function mapPoiCat(t){
 const a=t.amenity, s=t.shop, l=t.leisure, h=t.healthcare, o=t.office, c=t.craft, to=t.tourism;
 if(a==='cafe'||a==='restaurant'||a==='fast_food'||a==='food_court'||a==='ice_cream') return 'cafe';
 if(a==='bakery'||s==='bakery'||s==='pastry'||s==='confectionery') return 'cafe';
 if(a==='pharmacy'||s==='chemist') return 'pharmacy';
 if(a==='bank'||a==='atm'||a==='bureau_de_change') return 'bank';
 if(a==='post_office'||a==='post_box'||a==='parcel_locker') return 'post';
 if(a==='clinic'||a==='doctors'||a==='dentist'||a==='hospital'||h) return 'clinic';
 if(a==='veterinary') return 'service';
 if(a==='school'||a==='college'||a==='kindergarten') return 'school';
 if(a==='driving_school'||a==='car_rental'||a==='bicycle_rental'||c==='car_repair'||a==='car_wash'||a==='car_repair') return 'service';
 if(l==='fitness_centre'||l==='sports_centre') return 'sport';
 if(a==='supermarket'||s==='supermarket'||s==='convenience'||s==='mall'||s==='department_store') return 'shop';
 if(s) return 'shop';
 if(to==='attraction'||to==='artwork'||to==='gallery'||to==='museum') return 'art';
 return null;
}
function poiCoords(e){
 if(e.type==='node')return [e.lon,e.lat];
 if(e.geometry&&e.geometry.length){return [e.geometry.reduce((s,g)=>s+g.lon,0)/e.geometry.length, e.geometry.reduce((s,g)=>s+g.lat,0)/e.geometry.length];}
 return null;
}
const pois=[]; const poiSeen=new Set();
const CAT_PRIORITY={cafe:4,shop:5,pharmacy:3,bank:3,post:2,clinic:3,sport:2,service:1,school:4,art:2};
for(const e of rawP){
  const t=e.tags||{}; if(!t.name)continue;
  const cat=mapPoiCat(t); if(!cat)continue;
  let lon,lat;
  if(e.type==='node'){lon=e.lon;lat=e.lat;}
  else if(e.center){lon=e.center.lon;lat=e.center.lat;}
  else if(e.geometry){const c=poiCoords(e);lon=c[0];lat=c[1];}
  else continue;
  const [x,z]=proj(lon,lat); if(!inExt(x,z))continue;
  const distCore=Math.hypot(x*0.9,z);
  if(distCore>1120)continue;
  const nm=t.name.trim();
  if(!nm||nm.length>70)continue;
  if(cat==='service'&&distCore>650)continue;
  if(cat==='art'&&distCore>900)continue;
  if(t.indoor==='room'||t.indoor==='room'&&t.level) { /* still allow interior shops as POIs */ }
  const key=nm.toLowerCase()+'|'+Math.round(x/65)+'|'+Math.round(z/65);
  if(poiSeen.has(key))continue; poiSeen.add(key);
  const tags={}; for(const [k,v] of Object.entries(t)){if(['name','amenity','shop','leisure','tourism','historic','office','craft','healthcare','addr:street','addr:housenumber','opening_hours','cuisine','brand','brand:wikidata','website','phone','sport'].includes(k)||k.startsWith('addr:'))tags[k]=v;}
  pois.push({name:nm,cat,x:r1(x),z:r1(z),addr:[toRu(t['addr:street']||''),t['addr:housenumber']||''].filter(Boolean).join(', '),oh:t.opening_hours||'',cuisine:t.cuisine||'',brand:t.brand||'',kind:(t.shop||t.amenity||t.leisure||t.tourism||t.historic||t.office||''),prio:(CAT_PRIORITY[cat]||0)+(t['addr:street']?2:0)+(distCore<700?2:0)});
  if(pois.length>400)break;
}
// curated extra POIs from Yandex Maps / newbor.by (not present or better located)
const curatedExtra=[
 {name:'Sake 45',cat:'cafe',ll:[27.658522,53.960628],kind:'restaurant',cuisine:'японская',addr:'Авиационная ул., 31'},
 {name:'Дело Вкуса',cat:'cafe',ll:[27.659183,53.957638],kind:'restaurant',cuisine:'европейская',addr:'ул. Михаила Миля, 16А'},
 {name:'EdaVino',cat:'cafe',ll:[27.659331,53.957466],kind:'restaurant',cuisine:'европейская',addr:'ул. Михаила Миля, 16А'},
 {name:'Кофе Саунд',cat:'cafe',ll:[27.665968,53.953724],kind:'cafe',cuisine:'кофе',addr:'Центральная площадь'},
 {name:'Pate',cat:'cafe',ll:[27.66255,53.959437],kind:'bakery',cuisine:'выпечка',addr:'Авиационная ул., 17'},
 {name:'Prosta Kava',cat:'cafe',ll:[27.661948,53.960247],kind:'cafe',cuisine:'кофе',addr:'Авиационная ул., 19'},
 {name:'Seadog&Friends',cat:'cafe',ll:[27.660626,53.963489],kind:'cafe',cuisine:'кофе',addr:'Авиационная ул., 14'},
 {name:'Хлебсоль',cat:'shop',ll:[27.657313,53.960873],kind:'convenience',addr:'Авиационная ул., 12'},
 {name:'Гиппо',cat:'shop',ll:[27.658522,53.960628],kind:'supermarket',addr:'Авиационная ул., 33'},
 {name:'Varka',cat:'cafe',ll:[27.662894,53.95909],kind:'cafe',cuisine:'кофе',addr:'Авиационная ул., 17'},
 {name:'Brioche',cat:'cafe',ll:[27.6603,53.9579],kind:'cafe',cuisine:'выпечка',addr:'ул. Леонардо да Винчи, 2'},
 {name:'Кофейня 22',cat:'cafe',ll:[27.6591,53.9535],kind:'cafe',cuisine:'кофе',addr:'Кедровый квартал'},
 {name:'Корица',cat:'cafe',ll:[27.67266,53.962073],kind:'cafe',cuisine:'выпечка, кофе',addr:'ул. Николая Михайлашева, 1'},
 {name:'Виновница',cat:'cafe',ll:[27.663003,53.958709],kind:'cafe',cuisine:'кофе, десерты',addr:'Авиационная ул., 15'},
 {name:'Тьерри',cat:'cafe',ll:[27.661122,53.957986],kind:'cafe',cuisine:'кофе, круассаны',addr:'ул. Михаила Миля, 4'},
 {name:'Пицца Темпо',cat:'cafe',ll:[27.661814,53.956375],kind:'restaurant',cuisine:'пицца, итальянская',addr:'Небесная ул., 10'},
 {name:'Grill Manero',cat:'cafe',ll:[27.654267,53.959814],kind:'fast_food',cuisine:'бургеры, гриль',addr:'Пилотная ул., 10'},
 {name:'Melt',cat:'cafe',ll:[27.659043,53.96518],kind:'cafe',cuisine:'кофе, завтраки',addr:'ул. Николая Камова, 7А'},
 {name:'Spatkanne',cat:'cafe',ll:[27.66299,53.960772],kind:'cafe',cuisine:'завтраки',addr:'Авиационная ул., 10'},
 {name:'Кулёк',cat:'cafe',ll:[27.657313,53.960873],kind:'cafe',cuisine:'кофе с собой',addr:'Авиационная ул., 57Б'},
 {name:'Coffee Embassy',cat:'cafe',ll:[27.659146,53.954976],kind:'cafe',cuisine:'кофе',addr:'ул. Михаила Миля, 9'},
 {name:'Параграф',cat:'cafe',ll:[27.660349,53.958314],kind:'cafe',cuisine:'кофе, книги',addr:'ул. Михаила Миля, 4'},
 {name:'Mousse kids',cat:'cafe',ll:[27.660435,53.963943],kind:'cafe',cuisine:'детское кафе',addr:'Авиационная ул., 16'},
 {name:'Кто все эти люди?',cat:'cafe',ll:[27.658379,53.960544],kind:'cafe',cuisine:'кофе',addr:'Авиационная ул., 31'},
 {name:'PilliGreen',cat:'cafe',ll:[27.661691,53.956565],kind:'cafe',cuisine:'веганское кафе',addr:'Небесная ул., 10'},
 {name:'Кофебулочная breadbutter',cat:'cafe',ll:[27.667011,53.952424],kind:'bakery',cuisine:'выпечка, кофе',addr:'ул. Леонардо да Винчи, 2'},
 // Verified in Yandex Maps (browser, 01.01.2027): house Подгорная 21В — Wildberries, Пауза (закрыта), автомобильная парковка для резидентов
 {name:'Wildberries',cat:'shop',ll:[27.675477,53.960523],kind:'convenience',addr:'Подгорная ул., 21В'},
 {name:'Пауза',cat:'cafe',ll:[27.67535,53.96049],kind:'cafe',cuisine:'кофе',addr:'Подгорная ул., 21В'},
 {name:'Парковка 21В',cat:'service',ll:[27.6752,53.96044],kind:'parking',addr:'Подгорная ул., 21В'},
 // --- Yandex Maps top organisations missing in OSM (browser check 01.01.2027) ---
 {name:'Школа Будущего',cat:'school',ll:[27.669383,53.954081],kind:'school',addr:'Авиационная ул., 2'},
 {name:'Средняя школа № 202 г. Минска имени В. М. Гинтовта',cat:'school',ll:[27.674742,53.947856],kind:'school',addr:'улица Гинтовта, 22'},
 {name:'Средняя школа № 197',cat:'school',ll:[27.686584,53.950798],kind:'school',addr:'Городецкая улица, 14'},
 {name:'Рецепт Здоровья',cat:'pharmacy',ll:[27.660734,53.963466],kind:'pharmacy',addr:'Авиационная улица, 14'},
 {name:'Vladlena',cat:'shop',ll:[27.66203,53.956371],kind:'convenience',addr:'Небесная улица, 10'},
 {name:'ГастроКлуб',cat:'shop',ll:[27.658699,53.960079],kind:'convenience',addr:'Авиационная улица, 29'},
 {name:'Vibe',cat:'sport',ll:[27.66203,53.956371],kind:'fitness',addr:'Небесная улица, 10'},
 {name:'Большой Фитнес',cat:'sport',ll:[27.658571,53.965142],kind:'fitness',addr:'улица Николая Камова, 7А'}
];
// Yandex Maps names for OSM POIs (browser check 01.01.2027): Russian display names, brands and wording
const POI_RENAME=[
 // schools & kindergartens — display names from Yandex Maps org cards
 [/Дзіцячы сад №5|Дзінасад/i,'Диносад'],
 [/Дзіцячы сад №4|Алоўкі/i,'Детский сад № 4'],
 [/Дзіцячы сад №3|Космас/i,'Детский сад № 3 Космос'],
 [/Сярэдняя школа №2/i,'Средняя школа № 2 д. Копище'],
 [/Дзіцячы сад № ?2|Жоўтая жырафа/i,'Детский сад № 2 Жёлтый жираф'],
 [/^Дзіцячы сад в\. Копішча$/i,'Детский сад'],
 [/Сярэдняя школа №1/i,'__DROP__'], // covered by the school1 landmark (same Yandex org)
 // Belarusian OSM names -> Russian Yandex Maps names
 [/Медыцынскі цэнтр «Расаяна»/i,'Расаяна'],
 [/Медыцынскі цэнтр «Доктар ПРОФІ»/i,'Доктор Профи'],
 [/^Мінскі гарадскі гастраэнтаралагічны цэнтр$/i,'Минский городской гастроэнтерологический центр'],
 [/^Медкабінет для таксістаў$/i,'Медкабинет для таксистов'],
 [/^Спартыўна-аздараўленчы комплекс Life City$/i,'Лайф Сити'],
 [/^Спартыўна-аздараўленчы комплекс$/i,'Life City'],
 [/^МООТ Чу чхе таэквондо$/i,'МООТ Чу Чхе тхэквондо'],
 [/Баскетбольны клуб «Гарызонт»/i,'Баскетбольный клуб «Горизонт»'],
 [/Футбольны клуб «Дынама-Мінск»/i,'Футбольный клуб «Динамо-Минск»'],
 [/^ДЮСШ па гандболе імя Л\.М\. Гуска$/i,'ДЮСШ по гандболу имени Л.М. Гуска'],
 [/^Барцоўск(?:і|ая) клуб «Булат»$/i,'Борцовский клуб «Булат»'],
 [/Гімнастычны цэнтр «Прынцэса спорту»/i,'Гимнастический центр «Принцесса спорта»'],
 [/^C?партыўны клуб «Люстэрка»$/i,'Sk Zerkalo'],
 [/^Паліклініка №28$/i,'Поликлиника № 28'],
 [/^Пункт вакцынацыі ад COVID-19$/i,'__DROP__'],
 [/^Белфармаци[яі] А РУП Апт[эе]ка №112$/i,'Белфармация'],
 [/^Белфармаци[яі]$/i,'Белфармация'],
 [/^Белпошта$/i,'Белпочта'],
 [/^БелДрук$/i,'Белдрук'],
 [/^Калінкавіцкі мэблевы камбінат$/i,'Калинковичский мебельный комбинат'],
 [/^Белiта-Вiтэкс$/i,'Белита-Витекс'],
 [/^Цацкi$/i,'Цацки'],
 // brands & spelling — as on Yandex Maps org cards
 [/^ADEL №49$/i,'Adel'],
 [/^Альфа Аптека №29$/i,'АльфаАптека'],
 [/^Рецепт Здоровья №\d+$/i,'Рецепт Здоровья'],
 [/^ДельтаФарм$/i,'Рецепт Здоровья'],
 [/^Беларусбанк 500\/5276$/i,'Беларусбанк'],
 [/^Фитнес клуб «Клюква Gym»$/i,'Адреналин'],
 [/^12:16$/,'Бистро 12:16'],
 [/^Соседи Экспресс$/,'Соседи'],
 // duplicates of the same organisation at a wrong building (Yandex Maps has a single card)
 [/^Pate$/,'__DROP__'],
 [/^Paragraph$/,'__DROP__']
];
// Yandex Maps corrections: (name regex, category) - OSM mis-tagged cosmetics store «Мила» as a pharmacy
const POI_RECAT=[[/^Мила$/,'shop'],[/^Зелёная аптека$/,'pharmacy']];
// Wrong-building duplicates from the old OSM/curated merge: remove by coordinate proximity to the bogus copy
const POI_DROP_COORDS=[[/^Гиппо$/i,-434.5,-300.9,40],[/^Хлебсоль$/i,-503,-320,40],[/^Brioche$/i,-308,11,40]];
for(const ce of curatedExtra){
  const [x,z]=proj(ce.ll[0],ce.ll[1]); if(!inExt(x,z))continue;
  let existing=pois.find(p=>p.name.toLowerCase().startsWith(ce.name.toLowerCase())&&Math.hypot(p.x-x,p.z-z)<80);
  if(existing){ if(ce.ll&&!existing.addr)existing.addr=ce.addr; continue; }
  pois.push({name:ce.name,cat:ce.cat,x:r1(x),z:r1(z),addr:ce.addr,oh:'',cuisine:ce.cuisine||'',brand:'',kind:ce.kind,prio:10});
}
for(const p of pois){ for(const [re,nm] of POI_RENAME){ if(re.test(p.name)){ p.name=nm; break; } } for(const [re,cat] of POI_RECAT){ if(re.test(p.name)){ p.cat=cat; if(cat!=='pharmacy'&&p.kind==='pharmacy') p.kind=''; break; } } }
{ let k=0; const before=pois.length; for(let i=0;i<pois.length;i++){ const p=pois[i]; if(p.name==='__DROP__'||POI_DROP_COORDS.some(([re,x,z,r])=>re.test(p.name)&&Math.hypot(p.x-x,p.z-z)<r)) continue; pois[k++]=p; } pois.length=k; console.log('Yandex POI cleanup: removed', before-k, 'duplicates/outdated'); }
function pushOutOfBuildings(x,z,pad=2.5){
  let bx=x,bz=z;
  for(let it=0;it<4;it++){
    let moved=false;
    for(const i of buildingsNear(bx,bz,15)){const b=buildings[i];if(b.k==='canopy')continue;const [x0,z0,x1,z1]=b.bb;if(bx<x0-pad-1||bx>x1+pad+1||bz<z0-pad-1||bz>z1+pad+1)continue;if(pointInPoly(bx,bz,b.p)||pointInBuilding(bx,bz,pad)===i){ // find nearest edge
        let best=1e9,px=bx,pz=bz;
        for(let j=0;j<b.p.length;j++){const a=b.p[j],c=b.p[(j+1)%b.p.length];const dx=c[0]-a[0],dz=c[1]-a[1],l2=dx*dx+dz*dz;let t=l2?((bx-a[0])*dx+(bz-a[1])*dz)/l2:0;t=clamp(t,0,1);const qx=a[0]+dx*t,qz=a[1]+dz*t;const d=Math.hypot(bx-qx,bz-qz);if(d<best){best=d;px=qx;pz=qz;}}
        let ox=px-b.c[0],oz=pz-b.c[1];const ol=Math.hypot(ox,oz)||1;ox/=ol;oz/=ol;
        bx=px+ox*(pad+0.6);bz=pz+oz*(pad+0.6);moved=true;
      }}
    if(!moved)break;
  }
  return [r1(bx),r1(bz)];
}
// apply Yandex Maps names
for(const p of pois){ for(const [re,nm] of POI_RENAME){ if(re.test(p.name)){ p.name=nm; break; } } }
// resolve POIs to buildings; move inside-building POIs to entrances
for(const p of pois){
  p.x0=p.x; p.z0=p.z;
  p.bid=nearestBuilding(p.x,p.z,38);
  if(p.bid>=0){const b=buildings[p.bid]; if(!p.addr&&b.addr)p.addr=b.addr; if(!p.addr&&b.street)p.addr=b.street+(b.house?', '+b.house:'');}
  if(pointInBuilding(p.x,p.z,0)>=0){const q=pushOutOfBuildings(p.x,p.z,2.2);p.x=q[0];p.z=q[1];}
  if(p.bid<0)p.bid=nearestBuilding(p.x,p.z,25);
}
// dedupe POIs by name + 30m after coordinate resolution, keep highest priority
const byKey=new Map();
for(const p of pois){const k=p.name.toLowerCase()+'|'+Math.round(p.x/40)+'|'+Math.round(p.z/40);const prev=byKey.get(k);if(!prev||p.prio>prev.prio)byKey.set(k,p);}
const poisFinal=[...byKey.values()].sort((a,b)=>b.prio-a.prio).slice(0,260).reverse();

// --- curated landmarks ---
function findLandCenter(re){for(const l of land){if(re.test(l.n))return centroid(l.p);}return null;}
function nearestShore(poly, tx,tz){ // point on edge nearest target
 let best=1e9,bp=poly[0]; for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];const d=Math.hypot(a[0]-tx,a[1]-tz);if(d<best){best=d;bp=a;} }
 return bp;
}
const lakePoly=land.find(l=>l.c==='water'&&/Капішчанскае|Копыщ/i.test(l.n));
let lakeSpot=[790,690];
if(lakePoly){const c=centroid(lakePoly.p); lakeSpot=nearestShore(lakePoly.p, c[0]-40, c[1]-40); const p=pushOutOfBuildings(lakeSpot[0],lakeSpot[1],2.5); if(pointInPoly(p[0],p[1],lakePoly.p)){ let best=1e9,bp=lakeSpot; for(let i=0;i<lakePoly.p.length;i++){const a=lakePoly.p[i];for(const off of [[4,-4],[-4,4],[4,4],[-4,-4]]){const q=[a[0]+off[0],a[1]+off[1]];if(!pointInPoly(q[0],q[1],lakePoly.p)){const d=Math.hypot(q[0]-c[0]+40,q[1]-c[1]+40);if(d<best){best=d;bp=q;}}}} lakeSpot=bp; } else lakeSpot=p; lakeSpot=[r1(lakeSpot[0]),r1(lakeSpot[1])]; }
// «Пропеллер» — большая дворовая площадка в Авиа-квартале (крупнейший playground в северо-западной части района)
const propCands=land.filter(l=>l.c==='playground'&&l.a>700&&(()=>{const c=centroid(l.p);return c[0]<-350&&c[0]>-650&&c[1]>-450&&c[1]<-150;})());
propCands.sort((a,b)=>b.a-a.a);
const propPoly=propCands[0]||land.filter(l=>l.c==='playground').sort((a,b)=>b.a-a.a)[0];
let propSpot=propPoly?centroid(propPoly.p):[-497,-299];
propSpot=pushOutOfBuildings(propSpot[0],propSpot[1],2.0);
function ll2(name){return proj(0,0);}
const lm=(id,name,cat,sub,x,z,addr,desc,extra={})=>({id,name,cat,sub,x:r1(x),z:r1(z),addr,desc,landmark:1,...extra});
const landmarks=[
 lm('main_square','Главная площадь Новой Боровой','landmark','square',-367,-28,'Новая Боровая, Центральная площадь','Сердце района: отсюда начинается пешеходный бульвар и АРТ-квартал.'),
 lm('kostel','Костёл святого Франциска','landmark','church_catholic',...proj(27.666377,53.957021),'Авиационная ул., 4','Католический храм и монастырь капуцинов (Яндекс Карты: «Костёл святого Франциска»). Белые стены, красно-кирпичные обрамления и высокая колокольня.'),
 lm('orthodox','Церковь Благовещения Пресвятой Богородицы','landmark','church_orthodox',...proj(27.676573,53.953111),'ул. Лопатина, 17','Домовый храм Благовещения Пресвятой Богородицы на первом этаже 23-этажного дома (ул. Лопатина, 17): белые рамы, вывеска прихода, икона в окне и пандус. Подтверждено фото Минской епархии (pravminsk.by).'),
 lm('memorial','Братская могила советских военнопленных, партизан, подпольщиков и мирных жителей','landmark','memorial',-103,-731,'северная окраина Копище','Мемориал жертвам расстрелов 1941–1943 годов (название по Яндекс Картам): более 30 тысяч советских военнопленных, партизан и мирных жителей.'),
 lm('fountain','Фонтан','landmark','fountain',...proj(27.665904,53.953871),'Центральная площадь','Городской фонтан на Центральной площади у Кедрового квартала (Яндекс Карты: «Фонтан»).'),
 lm('vitruvian','Мурал «Витрувианский человек»','landmark','mural',...proj(27.667582,53.952529),'ул. Леонардо да Винчи, 1','Один из знаменитых муралов Новой Боровой.'),
 lm('mural_nebo','Мурал на Небесной улице','landmark','mural',...proj(27.661984,53.955794),'Небесная ул., 4','Яркий фасадный мурал в квартале Форрест.'),
 lm('los','Лось','landmark','sculpture',...proj(27.66616,53.958756),'микрорайон Новая Боровая, квартал Форрест','Бронзовый лось — один из символов «города в лесу» (координаты и название по Яндекс Картам).'),
 lm('sobaka','Собака','landmark','sculpture',...proj(27.664814,53.954625),'ул. Артёма Микояна','Жанровая скульптура у детской площадки (Яндекс Карты: «Собака»).'),
 lm('propeller','Площадка «Пропеллер»','landmark','playground',propSpot[0],propSpot[1],'Авиа-квартал','Детская площадка в центре Авиа-квартала, посвящённая истории аэроклуба.'),
 lm('lake','Копыщанское озеро','landmark','lake',lakeSpot[0],lakeSpot[1],'Копыщанское лесничество','Лесное озеро на востоке Копище — место тихих прогулок.'),
 lm('school1','Средняя школа № 1','landmark','school',...proj(27.668946,53.954468),'Авиационная ул., 2','Первая средняя школа деревни Копище (координаты по Яндекс Картам).'),
 lm('private_sector','Старое Копище: частный сектор','landmark','village',494,-938,'улицы Лесная, Криничная, Южная','Северная часть Копища: десятки частных домов с садами, огородами, теплицами и хозяйственными постройками. Здесь деревня сохранила деревенский уклад рядом с высотками Новой Боровой.'),
 lm('lopatina','Улица Лопатина','landmark','street',738,-160,'ул. Лопатина','Одна из старейших улиц Копища: тянется от Новой Боровой мимо домового храма Благовещения (дом №17) и частных домов на юго-восток.'),
 lm('airfield','Бывший аэродром Боровая','landmark','airfield',-1080,420,'западная окраина Копище, у лесопарка','В 1934 году здесь был основан аэроклуб ДОСААФ: все желающие могли прыгнуть с парашютом и полетать на самолётах. Позже на аэродроме открылся первый в Беларуси Музей авиационной техники (сейчас он находится в Липках). Сегодня это место вновь провожает в небо — уже в 13-й миссии игры.'),
];
// normalize landmarks: push out of buildings if needed
for(const l of landmarks){if(pointInBuilding(l.x,l.z,0)>=0){const q=pushOutOfBuildings(l.x,l.z,2.5);l.x=q[0];l.z=q[1];}}
// ---------------------------------------------------------------------------
//  All known street art, murals, sculptures and installations
//  (OSM artwork nodes + Yandex Maps + newbor.by / Wikimedia Commons references)
// ---------------------------------------------------------------------------
const artDefs=[
 {id:'art_giraffe',name:'Жёлтый жираф',sub:'giraffe',x:-33,z:-128,addr:'ул. Братьев Райт, 1',desc:'Жанровая скульптура «Желтый жираф» (Яндекс Карты: ул. Братьев Райт, 1) — один из самых узнаваемых арт-объектов Новой Боровой.'},
 {id:'art_forrest',name:'Арт-объект ForRest',sub:'forrest',x:107,z:-99,addr:'квартал Форрест',desc:'Пространственная композиция у входа в квартал Форрест, рядом со скульптурой «Лось».'},
 {id:'art_constitution',name:'Конституция Новой Боровой',sub:'book',x:112,z:-93,addr:'квартал Форрест',desc:'Арт-объект в виде раскрытой книги — «Конституция Новой Боровой».'},
 {id:'art_light',name:'«Меняем свет»',sub:'light',x:-57,z:-64,addr:'квартал Форрест',desc:'Световая инсталляция, меняющая настроение двора в зависимости от времени суток.'},
 {id:'art_plane',name:'Скульптура «Самолёт»',sub:'plane',x:-188,z:-365,addr:'Авиа-квартал',desc:'Самолёт на постаменте в Авиа-квартале — напоминание об аэроклубе и бывшем аэродроме Боровая.'},
 {id:'art_lamp',name:'Настольная лампа',sub:'lamp',x:-381,z:-683,addr:'лесопарк на северо-западе',desc:'Гигантская настольная лампа посреди зелёной зоны — сюрреалистичный арт-объект района.'},
 {id:'art_up',name:'«Уверх»',sub:'up',x:-356,z:-725,addr:'северо-западный лесопарк',desc:'Стремительная скульптура-стрелка, устремлённая вверх.'},
 {id:'art_snails',name:'«Улитки»',sub:'snail',x:34,z:-598,addr:'квартал Северное сияние',desc:'Семейство больших улиток, «ползущих» по газону.'},
 {id:'art_chess',name:'Шахматная доска',sub:'chess',x:68,z:472,addr:'площадь Кедрового квартала',desc:'Гигантская уличная шахматная доска с фигурами — играть могут все желающие.'},
 {id:'art_112',name:'Мурал «112. Помощь рядом»',sub:'mural112',x:362,z:758,addr:'Кедровый квартал',desc:'Мурал, посвящённый спасателям и службе 112.'},
 {id:'art_newbor',name:'Арт-объект «Новая Боровая»',sub:'signnew',x:101,z:666,addr:'Кедровый квартал',desc:'Объёмные буквы с названием района — любимое место для фотографий.'},
 {id:'art_village',name:'Арт-объект «Деревня Копище»',sub:'villagesign',x:507,z:881,addr:'южная окраина Копище',desc:'Деревянный указатель старой деревни Копище.'},
 {id:'art_stone',name:'Памятный камень',sub:'stone',x:442,z:772,addr:'Кедровый квартал',desc:'Памятный камень в честь основания и развития Копища.'},
 {id:'art_chernobyl',name:'Аллея памяти жертвам Чернобыля',sub:'alley',x:386,z:1026,addr:'южная часть района',desc:'Мемориальная аллея, посвящённая ликвидаторам и жертвам Чернобыльской катастрофы.'},
 {id:'art_officer',name:'Памятник Неизвестному офицеру',sub:'bust',x:-66,z:-719,addr:'у братской могилы',desc:'Бюст Неизвестному офицеру времён Великой Отечественной войны.'},
 {id:'art_racer',name:'Памятник погибшему автогонщику',sub:'racer',x:1031,z:-552,addr:'восточная окраина',desc:'Памятный знак на месте трассы, где проходили автомобильные соревнования.'},
 {id:'art_plaque',name:'Памятная доска В. М. Гинтовту',sub:'plaque',x:1513,z:454,addr:'ул. Гинтовта',desc:'Мемориальная доска в честь лётчика, Героя Советского Союза Викентия Гинтовта.'},
 {id:'art_landscape',name:'Мурал «Пейзаж»',sub:'mural_landscape',x:1685,z:310,addr:'восточная часть района',desc:'Крупный фасадный мурал с пейзажем.'},
 {id:'art_field',name:'Мурал «Поле»',sub:'mural_field',x:1552,z:575,addr:'восточная часть района',desc:'Мурал с бескрайним полем.'},
 {id:'art_river',name:'Мурал «Река»',sub:'mural_river',x:1549,z:583,addr:'восточная часть района',desc:'Мурал с рекой, продолжающий серию природных образов.'},
 {id:'art_cheburashka',name:'Мозаика «Чебурашка»',sub:'mosaic',x:-1637,z:646,addr:'западная окраина',desc:'Мозаичное панно с Чебурашкой — находка для внимательных исследователей.'},
 {id:'art_yellowline',name:'«Жёлтая линия»',sub:'mural_yellow',x:-43,z:656,addr:'ул. Леонардо да Винчи, 3',desc:'Жёлтая линия-мурал, «обмотавшая» гипермаркет «Соседи»: яркий пример паблик-арта Новой Боровой.'},
 {id:'art_thermometer',name:'Дом с градусником',sub:'mural_thermo',x:-56,z:516,addr:'Небесная ул., 1/2',desc:'Мурал-термометр на торце дома — один из любимых сюжетов для фото.'},
 {id:'art_pinkpaint',name:'Инсталляция «Розовая краска»',sub:'paintcan',x:-438,z:78,addr:'АРТ-квартал',desc:'Огромная банка с розовой краской, которая «стекает» по фасаду паркинга и «выливается» на асфальт — символ АРТ-квартала.'},
];
const artworks=artDefs.map(a=>{
  let x=a.x,z=a.z; const wall=/^mural|^mosaic|^plaque/.test(a.sub)||a.sub==='signnew';
  if(!wall){ const q=pushOutOfBuildings(x,z,1.9); x=q[0]; z=q[1]; }
  return {id:a.id,name:a.name,cat:'art',sub:a.sub,x:r1(x),z:r1(z),addr:a.addr,desc:a.desc,landmark:1,art:1};
});
// remove generic OSM POIs that duplicate curated landmarks and artworks
const cleanPois=poisFinal.filter(p=>{
  if(p.cat==='art') return false; // all artwork POIs are curated in artDefs
  for(const l of landmarks){ if(Math.hypot(p.x-l.x,p.z-l.z)<16 && (['school','clinic','art'].includes(p.cat)||/школ|костёл|церков|фонтан|мемориал|мурал|скульптур|озер|лопат/i.test(p.name))) return false; }
  return true;
});
// combine POIs + landmarks + artworks for lookup; mark mission POIs with stable ids
function findPoiBy(re){return cleanPois.find(p=>re.test(p.name));}
const missionIds={prosta_kava:findPoiBy(/^Prosta Kava/i), gippo:findPoiBy(/^Гиппо/i)||findPoiBy(/^Gippo/i)};
for(const [mid,p] of Object.entries(missionIds)){ if(p){p.mid=mid;} }
const allPois=[...cleanPois.map((p,i)=>({...p,id:'p'+(i+1),landmark:0})),...landmarks,...artworks];
// collectibles (paper planes): 12 scenic spots, pushed out of buildings
const collectibleSeeds=[
 ['main_square',-367,-28],['kostel',60,150],['propeller',propSpot[0],propSpot[1]],['los',106,-114],['memorial',-103,-731],
 ['fountain',82,470],['school1',250,360],['gippo',-280,-270],['lake',lakeSpot[0],lakeSpot[1]],['orthodox',...proj(27.676573,53.953111)],
 ['park_central',-180,-120],['park_west',-780,120]
];
const collectibles=[]; let ci=0;
for(const [id,sx,sz] of collectibleSeeds){
 let [x,z]=[sx+ (ci%2?4:-4), sz+(ci%3? -3:3)]; const q=pushOutOfBuildings(x,z,2.5); x=q[0];z=q[1]; ci++;
 collectibles.push({id:'paperplane_'+id,x:r1(x),z:r1(z)});
}

// ============================================================
// 5. TREES (OSM + procedural forests, parks, street rows)
// ============================================================
const rawT=load('trees.json');
const trees=[]; const treeKey=new Set(); const TR=7;
const treeGrid=new Map();
const LANDMARK_CLEAR=[[-367,-28,22],[86,110,8],[769,539,8],[-103,-731,9],[59,460,12],[-496,-298,10],[106,-114,5],[-11,377,5],[267,342,6],[494,-938,8],[738,-160,5],[-1080,420,58],[-1007,446,24],[-1153,394,24]];
function canPlaceTree(x,z,clear=2.6,allowForest=true){
 if(!inExt(x,z))return false;
 for(const zn of LANDMARK_CLEAR){ if(Math.hypot(x-zn[0],z-zn[1])<zn[2]) return false; }
 const k=Math.floor(x/TR)+','+Math.floor(z/TR);
 for(let ax=-1;ax<=1;ax++)for(let az=-1;az<=1;az++){const a=treeGrid.get((Math.floor(x/TR)+ax)+','+(Math.floor(z/TR)+az));if(a)for(const t of a){if(Math.hypot(t[0]-x,t[1]-z)<clear)return false;}}
 if(pointInBuilding(x,z,1.8)>=0)return false;
 const rr=distToRoads(x,z,null,0); if(rr.seg&&rr.d<rr.seg.w/2+1.7)return false;
 return true;
}
function addTree(x,z,type,scale,reg=true){
 x=r1(x);z=r1(z); const key=Math.round(x)+','+Math.round(z); if(treeKey.has(key))return false; treeKey.add(key);
 const t=[x,z,type,Math.round(scale*100)/100]; trees.push(t);
 if(reg){const k=Math.floor(x/TR)+','+Math.floor(z/TR);if(!treeGrid.has(k))treeGrid.set(k,[]);treeGrid.get(k).push(t);}
 return true;
}
// OSM individual trees first
for(const e of rawT){ if(e.type!=='node')continue; const [x,z]=proj(e.lon,e.lat); if(!inExt(x,z))continue; const t=e.tags||{}; let ty=(t.leaf_type==='needleleaved'?'conifer':(hash(String(e.id))%9===0?'conifer':'deciduous')); addTree(x,z,ty,0.9+((hash(String(e.id))%25)/100),true); }
// point in any water/forest precompute
const waterPolys=land.filter(l=>l.c==='water').map(l=>l.p);
function inWater(x,z){for(const p of waterPolys){const bb=bbox(p);if(x<bb[0]||x>bb[2]||z<bb[1]||z>bb[3])continue;if(pointInPoly(x,z,p))return true;}return false;}
function inPolyOf(l,x,z){if(!l._bb)l._bb=bbox(l.p);const b=l._bb;if(x<b[0]||x>b[2]||z<b[1]||z>b[3])return false;return pointInPoly(x,z,l.p);}
// forest scatter over the satellite-derived dense tree cover (rows merged into strips)
let _fc=0,_fb=0,_fw=0,_fr=0,_fh=0;
for(const l of land){
 if(l.c!=='forest')continue;
 const [x0,z0,x1,z1]=bbox(l.p); if(x1<x0+2)continue; const cl=centroid(l.p); const east=cl[0]>680; const step=east?9.6:10.4; const coniferProb=east?0.55:0.3;
 let rowCount=0;
 for(let gx=x0+5;gx<x1;gx+=step){
   const gzStart=z0+Math.max(4,((z1-z0)-step*0.5)/2), gzEnd=z1-4;
   for(let gz=gzStart;gz<=gzEnd;gz+=step){
     const h=hash('f'+Math.round(gx*10)+'_'+Math.round(gz*10));
     const x=gx+((h%100)/100-0.5)*step*0.72, z=gz+(((h>>>8)%100)/100-0.5)*step*0.72; _fc++;
     if(x<x0+2||x>x1-2||z<z0+2||z>z1-2){_fb++;continue;} if(inWater(x,z)){_fw++;continue;} if((h>>>16)%100<8){_fh++;continue;}
     if(!canPlaceTree(x,z,2.9)){_fr++;continue;}
     const conifer=((h>>>4)%100)/100<coniferProb; const blossom=false;
     if(trees.length>=9200)break;
     addTree(x,z,conifer?'conifer':(blossom?'blossom':'deciduous'),1.0+((h>>>12)%46)/100,true); rowCount++;
   }
   if(trees.length>=9200)break;
 }
}
// park + central green scatter (curated zones: parks, around boulevard, modern district)
const greenPolys=land.filter(l=>['park','grass','allotments','cemetery'].includes(l.c)&&l.a>1200&&Math.abs(centroid(l.p)[0])<1400&&Math.abs(centroid(l.p)[1])<1000);
for(const l of greenPolys){
 const [x0,z0,x1,z1]=bbox(l.p); const step=l.c==='cemetery'?15:13;
 for(let gx=x0+6;gx<x1;gx+=step)for(let gz=z0+6;gz<z1;gz+=step){
   const h=hash('g'+Math.round(gx)+'_'+Math.round(gz)); if((h%100)<38)continue;
   const x=gx+(h%97)/97*step*0.8,z=gz+((h>>>7)%97)/97*step*0.8;
   if(!inPolyOf(l,x,z))continue; if(inWater(x,z))continue;
   // avoid pitches/playgrounds/tracks inside
   let bad=false; for(const s of land){if(['pitch','playground','track','fitness','dog_park'].includes(s.c)&&s.a>20&&inPolyOf(s,x,z)&&pointInPoly(x,z,shrinkPoly(s.p,1)))bad=true;}
   if(bad)continue;
   if(!canPlaceTree(x,z,4.0))continue;
   const ty=(h>>>3)%17===0?'conifer':((h>>>5)%13===0?'blossom':'deciduous');
   if(trees.length>=9400)break;
   addTree(x,z,ty,0.85+((h>>>11)%45)/100,true);
 }
}
function shrinkPoly(p,d){const c=centroid(p);return p.map(q=>{const dx=c[0]-q[0],dz=c[1]-q[1],l=Math.hypot(dx,dz)||1;const m=Math.min(l*0.5,d);return [q[0]+dx/l*m,q[1]+dz/l*m];});}
// courtyard trees near residential buildings (within 750m of center)
for(let i=0;i<buildings.length&&trees.length<9600;i++){
 const b=buildings[i]; if(!['apartment','townhouse','house','school','kindergarten'].includes(b.k))continue;
 if(Math.hypot(b.c[0],b.c[1])>820)continue;
 const nTries=b.k==='apartment'?6:(b.k==='house'||b.k==='townhouse'?2:4);
 for(let k=0;k<nTries;k++){
  const h=hash('b'+b.id+'_'+k); const ang=(h%360)*Math.PI/180; const dist=Math.max(b.bb[2]-b.bb[0],b.bb[3]-b.bb[1])*0.5+4+((h>>>9)%90)/10;
  const x=b.c[0]+Math.cos(ang)*dist,z=b.c[1]+Math.sin(ang)*dist;
  if(!canPlaceTree(x,z,5.2))continue; if(inWater(x,z))continue;
  const ty=(h>>>4)%19===0?'conifer':((h>>>6)%14===0?'blossom':'deciduous');
  addTree(x,z,ty,0.8+((h>>>12)%40)/100,true);
 }
}
// street trees along main streets
for(const r of roads){
 if(!['secondary','secondary_link','tertiary','residential','unclassified','pedestrian'].includes(r.c)||r.w<5.5)continue;
 if(Math.hypot(centroid(r.p)[0],centroid(r.p)[1])>1000)continue;
 let carry=9;
 for(let i=1;i<r.p.length;i++){
  const a=r.p[i-1],b=r.p[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(L<0.5)continue;
  const nx=-(b[1]-a[1])/L,nz=(b[0]-a[0])/L;
  let d=carry;
  while(d<L){ const h=hash('s'+r.id+'_'+i+'_'+Math.round(d*3)); const side=(Math.round((d+carry)/14)%2)?1:-1; const off=r.w/2+3.4+((h>>>4)%8)/10;
   const x=a[0]+(b[0]-a[0])*d/L+nx*side*off, z=a[1]+(b[1]-a[1])*d/L+nz*side*off;
   if((h>>>7)%100<35&&canPlaceTree(x,z,7.0)&&!inWater(x,z)) addTree(x,z,(h>>>3)%16===0?'conifer':'deciduous',0.75+((h>>>11)%35)/100,true);
   d+=13+((h>>>9)%8);
  }
  carry=d-L;
 }
}
// cap trees
if(trees.length>10200) trees.length=10200;

// ============================================================
// 6. QUARTERS (from newbor.by genplan) + meta
// ============================================================
const quarters=[]; const qSeen=new Set();
for(const l of land){
 if(l.c!=='residential'||!l.n)continue;
 if(!/квартал|сияние|Нескучный сад|Комфортаменты|Боровая-2007/i.test(l.n))continue;
 if(qSeen.has(l.n))continue; qSeen.add(l.n); const c=centroid(l.p);
 if(Math.hypot(c[0],c[1])>1150)continue;
 quarters.push({n:l.n,x:Math.round(c[0]),z:Math.round(c[1]),kind:'quarter'});
}
quarters.push({n:'Новая Боровая',x:-300,z:-170,kind:'district'});
quarters.push({n:'Частный сектор',x:430,z:-945,kind:'village'});
quarters.push({n:'Старое Копище',x:300,z:-850,kind:'village'});

// ============================================================
// 5b. HOMESTEAD YARDS (fences + vegetable gardens) for the private sector
// ============================================================
function obb(p){
 let best=null; const n=p.length;
 const test=(ang)=>{const ca=Math.cos(ang),sa=Math.sin(ang);let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(const q of p){const u=q[0]*ca+q[1]*sa,v=-q[0]*sa+q[1]*ca;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);}const area=(u1-u0)*(v1-v0);if(!best||area<best.area)best={area,ang,u0,u1,v0,v1};};
 for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n];test(Math.atan2(b[1]-a[1],b[0]-a[0]));}
 test(0);
 const cu=(best.u0+best.u1)/2,cv=(best.v0+best.v1)/2,ca=Math.cos(best.ang),sa=Math.sin(best.ang);
 return {x:cu*ca-cv*sa,z:cu*sa+cv*ca,a:best.ang,hw:(best.u1-best.u0)/2,hd:(best.v1-best.v0)/2};
}
function nearestRoadSample(x,z,maxR=40){let best=null,bd=maxR;for(let gx=Math.floor((x-maxR)/RG);gx<=Math.floor((x+maxR)/RG);gx++)for(let gz=Math.floor((z-maxR)/RG);gz<=Math.floor((z+maxR)/RG);gz++){const a=rSegGrid.get(gx+','+gz);if(!a)continue;for(const si of a){const s=rSegs[si];if(s.c==='footway'||s.c==='path'||s.c==='cycleway'||s.c==='steps'||s.c==='track')continue;const dx=s.x2-s.x1,dz=s.z2-s.z1,l2=dx*dx+dz*dz;let t=l2?((x-s.x1)*dx+(z-s.z1)*dz)/l2:0;t=clamp(t,0,1);const qx=s.x1+dx*t,qz=s.z1+dz*t;const d=Math.hypot(x-qx,z-qz);if(d<bd){bd=d;best={x:qx,z:qz,w:s.w};}}}return best;}
const yards=[];
for(const b of buildings){
 if(!b.hm||b.k!=='house'||b.a>430)continue;
 const o=obb(b.p); if(o.hw>22||o.hd>22||o.hw<2.5||o.hd<2.5)continue;
 const e=Math.min(4.2,Math.max(2.2, 5.2-o.hw*0.08));
 const hw=Math.min(20,o.hw+e), hd=Math.min(20,o.hd+e);
 const ca=Math.cos(o.a),sa=Math.sin(o.a);
 // check yard corners + mid-edges against roads/buildings/water
 let ok=true;
 const pts=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd],[0,-hd],[0,hd],[-hw,0],[hw,0]];
 for(const [u,v] of pts){const x=o.x+u*ca-v*sa,z=o.z+u*sa+v*ca;
   const rr=distToRoads(x,z,null,0); if(rr.seg&&rr.d<rr.seg.w/2+0.9){ok=false;break;}
   if(inWater(x,z)){ok=false;break;}
   for(const i of buildingsNear(x,z,2)){if(i===b.id)continue;const bb=buildings[i];if(bb.k==='canopy')continue;if(pointInPoly(x,z,bb.p)){ok=false;break;}}
   if(!ok)break;
 }
 if(!ok)continue;
 // check whole other buildings inside yard
 for(const i of buildingsNear(o.x,o.z,Math.max(hw,hd)+5)){if(i===b.id)continue;const bb=buildings[i];if(bb.k==='canopy')continue;const dx=bb.c[0]-o.x,dz=bb.c[1]-o.z;const u=dx*ca+dz*sa,v=-dx*sa+dz*ca;if(Math.abs(u)<hw-0.5&&Math.abs(v)<hd-0.5){ok=false;break;}}
 if(!ok)continue;
 // gate on side closest to a drivable road
 const nr=nearestRoadSample(o.x,o.z,45); let gate=0;
 if(nr){const dx=nr.x-o.x,dz=nr.z-o.z;const u=dx*ca+dz*sa,v=-dx*sa+dz*ca;if(Math.abs(u)/hw>Math.abs(v)/hd)gate=u>0?0:2;else gate=v>0?1:3;}
 const h=hash('y'+b.id+(b.addr||'')); const fc=h%10<3?0:(h%10<6?1:(h%10<8?2:(h%10<9?3:4)));
 // garden beds: place on the side opposite to gate, parallel to house
 const beds=[]; const bedCount=h%3===0?0:(h%3===1?1:2);
 for(let bi=0;bi<bedCount;bi++){
   // choose offset along width on side +v or -v (garden is a 7.5 x 2.6 m strip)
   const sideV=(gate===1?-1:1)*(gate===3?-1:1); // away from gate if gate on v side
   const sgn=(gate===1||gate===3)?sideV:((h>>>3)%2?1:-1);
   const u0=(-hw+1.6+bi*7.8), u1=Math.min(hw-1.2,u0+6.2); if(u1-u0<3.2)continue;
   const v0=sgn>0?o.hd*0.1:-hd+0.9, v1=sgn>0?hd-0.9:-o.hd*0.1;
   if(gate===1&&sgn>0)continue; if(gate===3&&sgn<0)continue;
   // beds are stored as centre/half sizes in local yard axes
   beds.push({u:(u0+u1)/2,v:(v0+v1)/2,hu:(u1-u0)/2,hv:(v1-v0)/2});
 }
 yards.push({x:r1(o.x),z:r1(o.z),a:+o.a.toFixed(3),hw:r1(hw),hd:r1(hd),fc,gate,beds,bid:b.id});
}

// ---------- real terrain (SRTM 90 m via OpenTopoData, see research/elevation.json) ----------
// Absolute elevations are converted to metres relative to DATUM (235 m a.s.l., ~Main Square) and
// stored north -> south / west -> east in the same local projection as all world geometry.
const DATUM=235;
const elevFile='research/elevation.json';
let terrain=null;
if(fs.existsSync(elevFile)){
 const E=JSON.parse(fs.readFileSync(elevFile,'utf8'));
 const b=E.bounds, x0=(b.west-LON0)*MLON, x1=(b.east-LON0)*MLON, zN=-(b.north-LAT0)*MLAT, zS=-(b.south-LAT0)*MLAT;
 const h=[]; let tmin=1e9, tmax=-1e9;
 for(let j=0;j<E.ny;j++){ const src=E.elevation[E.ny-1-j]; for(let i=0;i<E.nx;i++){ const v=Math.round((src[i]-DATUM)*10)/10; h.push(v); if(v<tmin)tmin=v; if(v>tmax)tmax=v; } }
 const at=(x,z)=>{ const fi=(x-x0)/((x1-x0)/(E.nx-1)), fj=(z-zN)/((zS-zN)/(E.ny-1)); const i=clamp(Math.floor(fi),0,E.nx-2), j=clamp(Math.floor(fj),0,E.ny-2), tx=fi-i, tz=fj-j, n=E.nx; return h[j*n+i]*(1-tx)*(1-tz)+h[j*n+i+1]*tx*(1-tz)+h[(j+1)*n+i]*(1-tx)*tz+h[(j+1)*n+i+1]*tx*tz; };
 const airfieldLevel=r1(at(-1080,420));
 terrain={x0:r1(x0),z0:r1(zN),dx:+((x1-x0)/(E.nx-1)).toFixed(3),dz:+((zS-zN)/(E.ny-1)).toFixed(3),nx:E.nx,ny:E.ny,datum:DATUM,min:r1(tmin),max:r1(tmax),airfieldLevel,source:E.source,url:E.url,fetched:E.fetched,h};
 console.log('terrain',E.source,'range',tmin.toFixed(1),'..',tmax.toFixed(1),'m rel',DATUM,'airfield',airfieldLevel);
} else console.warn('WARNING: research/elevation.json not found — terrain will be flat');

const out={
 meta:{lat0:LAT0,lon0:LON0,mlat:MLAT,mlon:+MLON.toFixed(2),generated:new Date().toISOString(),play:PLAY,ext:EXT,
  counts:{buildings:buildings.length,roads:roads.length,land:land.length,pois:allPois.length,trees:trees.length,crossings:crossings.length,waterways:waterways.length,parkings:parkings.length,streets:streets.length},
  note:'Reconstruction from OpenStreetMap (ODbL 1.0), Yandex Maps, newbor.by. 1 unit = 1 metre. Terrain: SRTM 90 m via OpenTopoData.'},
 terrain,
 buildings,roads,streets,land,waterways,parkings,pois:allPois,collectibles,quarters,trees,crossings,yards
};
fs.mkdirSync('src',{recursive:true});
fs.writeFileSync('src/world.json',JSON.stringify(out));
const mb=(fs.statSync('src/world.json').size/1048576).toFixed(2);
console.log('world.json',mb+'MB', JSON.stringify(out.meta.counts));
console.log('kinds',Object.entries(buildings.reduce((o,b)=>{o[b.k]=(o[b.k]||0)+1;return o;},{})).sort((a,b)=>b[1]-a[1]).map(x=>x.join(':')).join(' '));
console.log('land',Object.entries(land.reduce((o,l)=>{o[l.c]=(o[l.c]||0)+1;return o;},{})).sort((a,b)=>b[1]-a[1]).map(x=>x.join(':')).join(' '));
console.log('pois cats',Object.entries(allPois.reduce((o,p)=>{o[p.cat]=(o[p.cat]||0)+1;return o;},{})).sort((a,b)=>b[1]-a[1]).map(x=>x.join(':')).join(' '));
console.log('trees',Object.entries(trees.reduce((o,t)=>{o[t[2]]=(o[t[2]]||0)+1;return o;},{})).map(x=>x.join(':')).join(' '));
console.log('missions', Object.entries(missionIds).map(([k,v])=>k+'='+(v?v.x+','+v.z:'MISSING')).join(' | '));
console.log('lakeSpot',lakeSpot,'propSpot',propSpot.map(r1),'prosta',missionIds.prosta_kava&&[missionIds.prosta_kava.x,missionIds.prosta_kava.z],'gippo',missionIds.gippo&&[missionIds.gippo.x,missionIds.gippo.z]);
console.log('landmark',landmarks.map(l=>l.id+':'+l.x+','+l.z).join(' '));
console.log('yards',yards.length,'quarters',quarters.map(q=>q.n+'@'+q.x+','+q.z).join(' | '));
