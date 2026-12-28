import fs from 'fs';
const P=JSON.parse(fs.readFileSync('research/raw/osm/osm/pois.json','utf8')).elements;
const L=JSON.parse(fs.readFileSync('research/raw/osm/osm/land.json','utf8')).elements;
const lat0=53.958, lon0=27.665, mLat=111320, mLon=111320*Math.cos(lat0*Math.PI/180);
const pr=(lon,lat)=>[Math.round((lon-lon0)*mLon), Math.round(-(lat-lat0)*mLat)];
const want=/Галоўная плошча|школ|сад|Паліклініка|Касцёл|Царква|мемарыял|Мемарыял|Братская|Лось|Вітрувіянскі|Фантан|Сабачка|Собака|Мурал|Bread|Хлебсоль|Prosta Kava|Sake|Varka|Pate|Brioche|Coffee|Кафе|Пицца|Кофе|Гиппо|Соседи|Green|Евроопт|Аптэк|Аптека|Беларусбанк|Тэхнабанк|Технобанк|пошта|Белпошта|Кедравы|Цэнтральная|плошча|Возера|Лясное|Зялёны Луг|Life City|Спартыўна/i;
const seen=new Set();
for(const e of [...L,...P]){const t=e.tags||{};if(!t.name||!want.test(t.name))continue;if(e.type!=='node'&&!e.geometry)continue;let lon,lat;if(e.type==='node'){lon=e.lon;lat=e.lat}else if(e.geometry){lon=e.geometry.reduce((s,g)=>s+g.lon,0)/e.geometry.length;lat=e.geometry.reduce((s,g)=>s+g.lat,0)/e.geometry.length}else continue;const [x,z]=pr(lon,lat);const cat=t.amenity||t.shop||t.leisure||t.landuse||t.natural||t.tourism||t.historic||t.artwork||'';const key=t.name+'|'+cat+'|'+x+'|'+z;if(seen.has(key))continue;seen.add(key);if(Math.abs(x)>1500||Math.abs(z)>1200)continue;console.log(`${t.name} | ${cat} | ${x},${z} | ${t['addr:street']||''} ${t['addr:housenumber']||''}`);}
