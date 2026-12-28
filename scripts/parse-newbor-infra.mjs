import fs from 'fs';
const h=fs.readFileSync('research/raw/web/newbor-infra.html','utf8');
const re=/data-obj="([^"]*)"[\s\S]*?social-card__info-name">([^<]*)<[\s\S]*?social-card__info-address">([^<]*)</g;
let m, n=0, out=[];
while((m=re.exec(h))){ n++; out.push(`${m[1]} | ${m[2].trim()} | ${m[3].trim()}`); }
console.log('cards:',n); console.log(out.join('\n'));
fs.writeFileSync('research/newbor-infra-list.txt', out.join('\n'));
