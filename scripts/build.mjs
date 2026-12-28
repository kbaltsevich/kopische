// Bundles the game into a single self-contained index.html (works offline and on GitHub Pages).
import fs from 'fs';
import path from 'path';
const root=process.cwd();
const template=fs.readFileSync('src/template.html','utf8');
const fonts=fs.readFileSync('src/fonts.css','utf8');
const css=fs.readFileSync('src/style.css','utf8');
const three=fs.readFileSync('vendor/three.min.js','utf8');
const world=fs.readFileSync('src/world.json','utf8');
const jsDir='src/js';
const files=fs.readdirSync(jsDir).filter(f=>f.endsWith('.js')).sort();
let game=files.map(f=>`\n// ===== ${f} =====\n`+fs.readFileSync(path.join(jsDir,f),'utf8')).join('\n');
// Wrap in IIFE to keep globals private while still allowing function hoisting across concatenated modules.
game=`(function(){\n${game}\n})();\n`;
// Dev bundle (without inlined vendor/world) is handy for debugging.
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/game.bundle.js',game);
const safeScript=s=>s.replace(/<\/script/gi,'<\\/script');
let html=template
  .replace('/*__FONTS__*/',()=>fonts)
  .replace('/*__CSS__*/',()=>css)
  .replace('/*__THREE__*/',()=>safeScript(three))
  .replace('/*__WORLD__*/',()=>'window.WORLD='+safeScript(world)+';')
  .replace('/*__GAME__*/',()=>safeScript(game));
fs.writeFileSync('index.html',html);
console.log('Built index.html', (Buffer.byteLength(html)/1048576).toFixed(2)+' MB', '| modules:', files.join(', '));
console.log('world.json', (Buffer.byteLength(world)/1048576).toFixed(2)+' MB; three', (Buffer.byteLength(three)/1024).toFixed(0)+' KB; css', (Buffer.byteLength(css)/1024).toFixed(0)+' KB; fonts', (Buffer.byteLength(fonts)/1024).toFixed(0)+' KB; game', (Buffer.byteLength(game)/1024).toFixed(0)+' KB');
