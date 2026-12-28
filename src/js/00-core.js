'use strict';
// ============================================================================
//  КОПИЩЕ · НОВАЯ БОРОВАЯ — 3D open-world reconstruction
//  Core utilities, real-time solar clock, seasons, UI plumbing
// ============================================================================

const $ = id => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
const smoothstep = (a,b,x) => { const t = clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
const TAU = Math.PI*2, DEG = Math.PI/180;
const dist2 = (ax,az,bx,bz) => Math.hypot(ax-bx, az-bz);
const fmtInt = n => Math.round(n).toLocaleString('ru-RU');
const nowSec = () => performance.now()/1000;

function hashStr(s){ let h=2166136261; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function mulberry32(seed){ let a=seed>>>0; return function(){ a|=0; a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
function randFrom(seed){ return mulberry32(seed)(); }
function lerpAngle(a,b,t){ let d=((b-a+Math.PI)%TAU+TAU)%TAU-Math.PI; return a+d*t; }

// ---------- URL demo override (testing/showcase only; default = real Minsk time) ----------
const URLP = new URLSearchParams(location.search);
const DEMO = { enabled: URLP.get('demo')==='1', date: URLP.get('date'), time: URLP.get('time') };
let TIME_OFFSET = 0;
if(DEMO.enabled && DEMO.date){
  const t = DEMO.time || '12:00';
  const target = Date.parse(`${DEMO.date}T${t.length===5?t+':00':t}+03:00`);
  if(isFinite(target)) TIME_OFFSET = target - Date.now();
}
const MINSK_TZ_MS = 180*60000; // UTC+3, no DST since 2011
const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_NOM = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
const WEEKDAYS = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const SEASONS = {
  winter:{ key:'winter', label:'Зима', icon:'❄', months:[12,1,2] },
  spring:{ key:'spring', label:'Весна', icon:'✿', months:[3,4,5] },
  summer:{ key:'summer', label:'Лето', icon:'☀', months:[6,7,8] },
  autumn:{ key:'autumn', label:'Осень', icon:'🍂', months:[9,10,11] }
};
function seasonOfMonth(m){ return m===12||m<=2 ? 'winter' : m<=5 ? 'spring' : m<=8 ? 'summer' : 'autumn'; }

function getMinskNow(){
  const ms = Date.now() + TIME_OFFSET;
  const d = new Date(ms + MINSK_TZ_MS);
  const y=d.getUTCFullYear(), mo=d.getUTCMonth()+1, da=d.getUTCDate(), h=d.getUTCHours(), mi=d.getUTCMinutes(), s=d.getUTCSeconds();
  const start = Date.UTC(y,0,1);
  const doy = Math.floor((Date.UTC(y,mo-1,da)-start)/86400000)+1;
  const dim = new Date(Date.UTC(y,mo,0)).getUTCDate();
  return { y, mo, da, h, mi, s, dow:d.getUTCDay(), doy, dim, season:seasonOfMonth(mo), mins:(h*60+mi+s/60) };
}

// NOAA solar position for Minsk (lat 53.958 N, lon 27.665 E, UTC+3)
const LAT_R = 53.958 * DEG, LON_EAST = 27.665, TZ_HOURS = 3;
function solarPosition(p){
  const hour = p.h + p.mi/60 + p.s/3600;
  const gamma = TAU/365 * (p.doy - 1 + (hour - 12)/24);
  const eqtime = 229.18*(0.000075 + 0.001868*Math.cos(gamma) - 0.032077*Math.sin(gamma) - 0.014615*Math.cos(2*gamma) - 0.040849*Math.sin(2*gamma));
  const decl = 0.006918 - 0.399912*Math.cos(gamma) + 0.070257*Math.sin(gamma) - 0.006758*Math.cos(2*gamma) + 0.000907*Math.sin(2*gamma) - 0.002697*Math.cos(3*gamma) + 0.00148*Math.sin(3*gamma);
  const tst = hour*60 + eqtime + 4*LON_EAST - 60*TZ_HOURS;
  const ha = (tst/4 - 180) * DEG;
  const sinEl = Math.sin(LAT_R)*Math.sin(decl) + Math.cos(LAT_R)*Math.cos(decl)*Math.cos(ha);
  const el = Math.asin(clamp(sinEl,-1,1));
  let az = Math.acos(clamp((Math.sin(decl) - Math.sin(LAT_R)*sinEl) / Math.max(1e-6, Math.cos(LAT_R)*Math.cos(el)), -1, 1));
  if(ha > 0) az = TAU - az; // clockwise from north; afternoon = west
  // Three.js coords: +x east, +y up, -z north
  const cosEl = Math.cos(el);
  const dir = new THREE.Vector3(Math.sin(az)*cosEl, Math.sin(el), -Math.cos(az)*cosEl);
  const moonDir = new THREE.Vector3(-dir.x*0.82, Math.max(0.28, -dir.y*0.75 + 0.25), -dir.z*0.82).normalize();
  // sunrise / sunset local clock time
  const cosH0 = (Math.sin(-0.833*DEG) - Math.sin(LAT_R)*Math.sin(decl)) / (Math.cos(LAT_R)*Math.cos(decl));
  let sunrise = null, sunset = null, dayLen = 0;
  if(cosH0 > -1 && cosH0 < 1){
    const H0 = Math.acos(cosH0)/DEG;
    const noonMin = 720 - 4*(LON_EAST - 15*TZ_HOURS) - eqtime;
    sunrise = noonMin - 4*H0; sunset = noonMin + 4*H0; dayLen = 8*H0;
  }
  return { dir, moonDir, elDeg: el/DEG, azDeg: az/DEG, decl, eqtime, sunrise, sunset, dayLen, isDay: el > -0.833*DEG };
}
function fmtClock(min){
  if(min==null) return '—';
  let m = ((min%1440)+1440)%1440; const h=Math.floor(m/60), mm=Math.floor(m%60);
  return String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}
function fmtDateRu(p){ return `${p.da} ${MONTHS_GEN[p.mo-1]}, ${WEEKDAYS[p.dow]}`; }

// ---------- UI state ----------
const ui = {
  phase:'loading', modal:null, modalOpts:null, modalReturn:null,
  touch: (new URLSearchParams(location.search).get('touch')==='1') || (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints>0),
  pointerLocked:false, started:false, hudReady:false, selectedMissionHint:0, viewMode:0, mapOpen:false, mapKind:'', expectUnlock:false
};
if(ui.touch) document.body.classList.add('touch');

const input = {
  keys:Object.create(null), pressed:Object.create(null),
  mouseDX:0, mouseDY:0, wheel:0, dragging:false, lastMouseMove:0,
  stickX:0, stickY:0, stickActive:false, sprintTouch:false,
  touchCamId:null, touchCamX:0, touchCamY:0
};
window.addEventListener('blur',()=>{ for(const k in input.keys) input.keys[k]=false; });

function showToast(text, type='', ms=3200){
  const box = $('toasts'); if(!box) return;
  const el = document.createElement('div'); el.className = 'toast '+type; el.innerHTML = text;
  box.appendChild(el);
  while(box.children.length>3) box.removeChild(box.firstChild);
  setTimeout(()=>{ el.classList.add('out'); setTimeout(()=>el.remove(), 320); }, ms);
}

// ---------- modal shell ----------
let _ghostTouchDown=false, _ghostArm=false;
window.addEventListener('pointerdown', e=>{ if(e.pointerType==='touch'){ _ghostTouchDown=true; if(performance.now()-ui.modalOpenedAt>80) _ghostArm=false; } }, true);
window.addEventListener('pointerup', ()=>{ _ghostTouchDown=false; }, true);
window.addEventListener('pointercancel', ()=>{ _ghostTouchDown=false; }, true);
window.addEventListener('click', e=>{ if(_ghostArm && e.pointerType==='touch'){ e.stopPropagation(); e.preventDefault(); _ghostArm=false; } }, true);
function openModal(html, opts={}){
  const root = $('modal-root');
  ui.modalOpts = opts;
  root.innerHTML = `<div class="modal ${opts.size||''}" role="document">${html}</div>`;
  root.classList.remove('hidden');
  ui.modal = root.firstElementChild; ui.modalOpenedAt = performance.now();
  // If a modal was opened during an active touch (e.g. button E on pointerdown), the browser's synthetic
  // "ghost click" after touchEnd must not hit the freshly opened modal (action / close button / backdrop).
  _ghostArm = _ghostTouchDown;
  // 800 ms backdrop guard as a second line of defence
  root.onclick = (e)=>{ if(e.target===root && opts.dismissible!==false && performance.now()-ui.modalOpenedAt>800) closeModal(); };
  root.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeModal()));
  if(ui.phase==='playing') { input.keys = Object.create(null); hidePrompts(); }
  return ui.modal;
}
function closeModal(silent){
  const root = $('modal-root'); if(!root || root.classList.contains('hidden')) return;
  const opts = ui.modalOpts || {}; root.classList.add('hidden'); root.innerHTML=''; ui.modal=null; ui.modalOpts=null;
  if(typeof opts.onClose==='function') opts.onClose();
  if(!silent && ui.phase==='playing') { lastInteractAt = nowSec(); tryRequestLock(); }
}
function isModalOpen(){ const r=$('modal-root'); return r && !r.classList.contains('hidden'); }

// loading helpers
function setLoading(pct, text){
  const b=$('load-bar'), p=$('load-pct'), t=$('load-text');
  if(b) b.style.width = clamp(pct,0,100)+'%'; if(p) p.textContent = Math.round(pct)+'%'; if(t&&text) t.textContent=text;
}
const tick = (ms=0)=>new Promise(r=>setTimeout(r,ms));
async function loadingStep(pct, text, fn){
  setLoading(pct, text);
  await tick(18);
  try { const r = fn(); if(r && typeof r.then==='function') await r; } catch(err){ console.error('Step failed: '+text, err); }
}

// small color helpers
function mixColor(a,b,t){ return new THREE.Color(a).lerp(new THREE.Color(b), clamp(t,0,1)); }
function toHex(c){ return '#'+c.getHexString(); }
