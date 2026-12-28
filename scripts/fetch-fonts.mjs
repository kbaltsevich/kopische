// Download OFL fonts (Unbounded, Manrope) and inline them as base64 for the single-file game.
import fs from 'fs';
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const url='https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700;900&family=Manrope:wght@400;600;700;800&display=swap&subset=cyrillic,latin';
const css=await (await fetch(url,{headers:{'User-Agent':UA}})).text();
const blocks=[...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g)];
let out='', n=0;
for(const [,subset,body] of blocks){
  if(!['cyrillic','latin'].includes(subset)) continue;
  const fam=/font-family:\s*'([^']+)'/.exec(body)?.[1];
  const weight=/font-weight:\s*([^;]+);/.exec(body)?.[1]?.trim();
  const style=/font-style:\s*([^;]+);/.exec(body)?.[1]?.trim()||'normal';
  const m=/url\((https:[^)]+)\)\s*format\('woff2'\)/.exec(body);
  if(!m) continue;
  const buf=Buffer.from(await (await fetch(m[1],{headers:{'User-Agent':UA}})).arrayBuffer());
  const range=/unicode-range:\s*([^;]+);/.exec(body)?.[1];
  out+=`@font-face{font-family:'${fam}';font-style:${style};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2');${range?`unicode-range:${range};`:''}}\n`;
  n++; console.log(fam,weight,subset,buf.length);
}
fs.writeFileSync('src/fonts.css',out);
console.log('wrote src/fonts.css', (out.length/1024).toFixed(0)+'KB', n, 'faces');
