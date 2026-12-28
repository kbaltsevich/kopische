import fs from 'fs';
const files = process.argv.slice(2);
const decode = s => s.replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#039;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&laquo;/g,'«').replace(/&raquo;/g,'»').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n));
for (const f of files) {
  const h = fs.readFileSync(f,'utf8');
  let t = h.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ');
  t = decode(t).replace(/\s+/g,' ').trim();
  console.log('\n===== '+f+' =====\n'+t.slice(0, Number(process.env.MAXLEN||4500)));
}
