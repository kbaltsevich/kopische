import fs from 'fs';
import path from 'path';
const outDir='research/photos/commons'; fs.mkdirSync(outDir,{recursive:true});
const UA={'User-Agent':'Kopische3D/1.0 (open-source research; github kbaltsevich)'};
const api='https://commons.wikimedia.org/w/api.php';
async function get(params){const u=new URL(api); for(const [k,v] of Object.entries(params)) u.searchParams.set(k,v); const r=await fetch(u,{headers:UA}); if(!r.ok) throw new Error('HTTP '+r.status); return r.json();}
let members=[], cont=null;
do {
  const j=await get({action:'query',list:'categorymembers',cmtitle:'Category:Kopišča',cmlimit:'100',cmtype:'file',format:'json',...(cont?{cmcontinue:cont}:{})});
  members.push(...(j.query?.categorymembers||[])); cont=j.continue?.cmcontinue||null;
} while(cont);
console.log('files:',members.length);
// Also include the extra files from the Wikipedia article
const extra=['File:New Borovaya microdistrict near Minsk 16.jpg','File:New Borovaya microdistrict near Minsk 37.jpg','File:Roman Catholic church of saint Francis of Assisi (Minsk district) under construction 1.jpg','File:Minsk district (Kopišča and Valiarjanava) 4.jpg'];
const titles=[...new Set([...members.map(m=>m.title),...extra])];
const meta=[];
for(let i=0;i<titles.length;i+=25){
  const batch=titles.slice(i,i+25);
  const j=await get({action:'query',titles:batch.join('|'),prop:'imageinfo',iiprop:'url|extmetadata|size',iiurlwidth:'640',format:'json'});
  for(const p of Object.values(j.query?.pages||{})){
    const ii=p.imageinfo?.[0]; if(!ii) continue;
    meta.push({title:p.title, thumb:ii.thumburl, url:ii.url, page:ii.descriptionurl, w:ii.width, h:ii.height, meta:ii.extmetadata||{}});
  }
}
// Choose a representative, varied subset (all first 60 thumbnails, limit 60)
const chosen=meta.slice(0,64);
fs.writeFileSync('research/commons-meta.json',JSON.stringify(chosen.map(m=>({title:m.title, thumb:m.thumb, page:m.page, author:m.meta.Artist?.value?.replace(/<[^>]+>/g,'').slice(0,120), license:m.meta.LicenseShortName?.value})),null,2));
let i=0;
for(const m of chosen){
  i++;
  const ext=path.extname(new URL(m.thumb).pathname)||'.jpg';
  const fn=path.join(outDir,String(i).padStart(2,'0')+ext);
  try{ const r=await fetch(m.thumb,{headers:UA}); if(!r.ok) throw new Error('HTTP '+r.status); fs.writeFileSync(fn,Buffer.from(await r.arrayBuffer())); console.log(i,p.title); }catch(e){ console.log('ERR',i,m.title,e.message); }
  await new Promise(r=>setTimeout(r,120));
}
// Contact sheet html
let html='<html><head><meta charset="utf-8"><style>body{margin:0;background:#111;color:#fff;font:12px Arial;display:grid;grid-template-columns:repeat(8,1fr);gap:4px;padding:4px}figure{margin:0;background:#222;position:relative}img{width:100%;height:150px;object-fit:cover;display:block}figcaption{position:absolute;left:2px;top:2px;background:#000a;padding:1px 4px}</style></head><body>';
for(let j=1;j<=i;j++){ const ext=fs.existsSync(path.join(outDir,String(j).padStart(2,'0')+'.jpg'))?'.jpg':'.png'; html+=`<figure><img src="photos/commons/${String(j).padStart(2,'0')}${ext}"><figcaption>${j}</figcaption></figure>`; }
html+='</body></html>'; fs.writeFileSync('research/commons-sheet.html',html);
console.log('done',i);
