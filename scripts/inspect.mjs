import fs from 'fs';
const dir='research/raw/osm/osm/';
const load=f=>JSON.parse(fs.readFileSync(dir+f,'utf8')).elements;
const roads=load('roads.json'), land=load('land.json'), pois=load('pois.json'), buildings=load('buildings.json');
const lat0=53.958, lon0=27.665, mLat=111320, mLon=111320*Math.cos(lat0*Math.PI/180);
const proj=([lon,lat])=>[(lon-lon0)*mLon, -(lat-lat0)*mLat];
// Land summary within relevant area
console.log('=== LAND polygons ===');
for(const e of land){
  const t=e.tags||{}; const c=t.landuse||t.natural||t.leisure||t.waterway||t.man_made; if(!e.geometry||e.geometry.length<3) continue;
  if(['forest','wood','park','water','pitch','playground','cemetery','construction','education','retail','religious','allotments','farmland','industrial','sports_centre','stadium','dog_park','fitness_station'].includes(c)||t.water) {
    let x=0,z=0; for(const g of e.geometry){const p=proj([g.lon,g.lat]); x+=p[0]; z+=p[1];} x/=e.geometry.length; z/=e.geometry.length;
    if(Math.abs(x)>1800||Math.abs(z)>1400) continue;
    console.log(`${c}${t.sport?'/'+t.sport:''}${t.water?'/water':''} | ${t.name||''} | center(${x.toFixed(0)},${z.toFixed(0)}) | pts=${e.geometry.length} | ${Object.entries(t).filter(([k])=>!['landuse','natural','leisure','sport','name','water'].includes(k)).slice(0,3).map(([k,v])=>k+'='+v).join(' ')}`);
  }
}
console.log('\n=== ROADS by highway tag: count, length, samples ===');
const stat={};
for(const e of roads){const t=e.tags||{};const h=t.highway;if(!e.geometry)continue;let len=0;for(let i=1;i<e.geometry.length;i++){const a=proj([e.geometry[i-1].lon,e.geometry[i-1].lat]),b=proj([e.geometry[i].lon,e.geometry[i].lat]);len+=Math.hypot(b[0]-a[0],b[1]-a[1]);}stat[h]??={n:0,len:0,samples:[]};stat[h].n++;stat[h].len+=len;if(stat[h].samples.length<4&&t.name)stat[h].samples.push(t.name);}
for(const [h,v] of Object.entries(stat).sort((a,b)=>b[1].len-a[1].len)) console.log(`${h}: n=${v.n} len=${(v.len/1000).toFixed(1)}km samples=${v.samples.join(', ')}`);
const named={}; for(const e of roads){const t=e.tags||{}; if(t.name&&['trunk','primary','secondary','tertiary','residential','unclassified'].includes(t.highway)){named[t.name]??={h:t.highway,lanes:t.lanes||'',width:t.width||'',surface:t.surface||'',oneway:t.oneway||'',maxspeed:t.maxspeed||''};}}
console.log('\n=== NAMED STREETS ===');
for(const [n,v] of Object.entries(named)) console.log(`${n} | ${JSON.stringify(v)}`);
console.log('\n=== Some buildings with 19+ levels ===');
for(const b of buildings){const t=b.tags||{};const lv=parseInt(t['building:levels']);if(lv>=16||['hospital','school','kindergarten','dormitory','hotel'].includes(t.building)){if(!b.geometry)continue;let x=0,z=0;for(const g of b.geometry){const p=proj([g.lon,g.lat]);x+=p[0];z+=p[1];}x/=b.geometry.length;z/=b.geometry.length;console.log(`${t.building} lv=${t['building:levels']||'-'} h=${t.height||'-'} ${t.name||''} ${t['addr:street']||''} ${t['addr:housenumber']||''} @(${x.toFixed(0)},${z.toFixed(0)})`);}}
