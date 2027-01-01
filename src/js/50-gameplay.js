// ============================================================================
//  Gameplay: missions, POI interactions, HUD, maps, input, save/load, main loop
// ============================================================================
const SAVE_KEY = 'kopische-novaya-borovaya-save-v2';
const SPAWN = { x:-360, z:-7 };
const NOLOCK = URLP.get('nolock')==='1' || DEMO.noLock;
const state = { money:300, missionIdx:0, stepIdx:0, items:{}, collected:new Set(), finished:false, planeBonus:false, started:false, gender:null };
let currentPOI = null, currentCarIdx = -1, lastPromptKey = '';
let lastInteractAt = -10, lastSaveAt = 0, lastAddrUpdate = 0, lastLocUpdate = 0, lastMiniUpdate = 0, lastBigMapDraw = 0;
let missionMarkerTarget = null;

const CAT_META = {
  landmark:{label:'Достопримечательность',icon:'★',cls:''}, cafe:{label:'Кафе и рестораны',icon:'☕',cls:''}, shop:{label:'Магазин',icon:'🛒',cls:'cyan'},
  pharmacy:{label:'Аптека',icon:'✚',cls:'green'}, bank:{label:'Банк',icon:'◎',cls:'cyan'}, post:{label:'Почта',icon:'✉',cls:'cyan'},
  clinic:{label:'Медицина',icon:'✚',cls:'green'}, sport:{label:'Спорт',icon:'▲',cls:'cyan'}, art:{label:'Арт-объект',icon:'✦',cls:''},
  school:{label:'Образование',icon:'🎓',cls:''}, service:{label:'Сервис',icon:'⚙',cls:'cyan'}
};
const LM_FACTS = {
  kostel:['Католический храм','Монастырь капуцинов · Авиационная ул., 4'], orthodox:['Домовый храм','1-й этаж дома №17 · ул. Лопатина'],
  memorial:['1941–1943','Более 30 000 жертв расстрелов'], fountain:['Кедровый квартал','Центральная площадь'], vitruvian:['Стрит-арт','ул. Леонардо да Винчи, 1'],
  los:['Скульптура','Квартал Форрест'], sobaka:['Жанровая скульптура','ул. Артёма Микояна'], propeller:['Детская площадка','Авиа-квартал'], lake:['Лесное озеро','Восточная окраина Копище'],
  private_sector:['Частный сектор','Улицы Лесная, Криничная, Южная'], lopatina:['Улица Лопатина','Старая улица Копища'], school1:['Школа','Авиационная ул., 2'], main_square:['Центральная площадь','Начало пешеходного бульвара'], mural_nebo:['Мурал','Небесная ул., 4']
};
const CAT_DESC = {
  cafe:'Кофейня или ресторан в Новой Боровой. Загляните на чашку кофе или перекус — почти все заведения находятся на первых этажах жилых домов.',
  shop:'Магазин в шаговой доступности. Здесь можно купить продукты и всё необходимое для дома.',
  pharmacy:'Аптека района: лекарства, витамины и товары для здоровья.',
  bank:'Отделение или банкомат. В Новой Боровой работают Беларусбанк, Технобанк, Белагропромбанк и другие банки.',
  post:'Почтовое отделение или пункт выдачи заказов.',
  clinic:'Медицинский центр, поликлиника или кабинет врача.',
  sport:'Спортивная секция или фитнес-клуб — один из многих в Новой Боровой.',
  art:'Арт-объект или мурал, которые стали частью городской среды Новой Боровой.',
  school:'Учебное заведение деревни Копище.',
  service:'Сервис рядом с домом.'
};

const MISSIONS = [
  { id:'welcome', title:'Добро пожаловать в Копище', desc:'Вы переехали в Новую Боровую. Осмотритесь на Главной площади: отсюда начинается пешеходный бульвар и АРТ-квартал, а вдали уже видна колокольня костёла.', reward:100,
    steps:[{target:'main_square', action:'visit', label:'Осмотрите Главную площадь', btn:'Осмотреть площадь'}],
    doneText:'Главная площадь позади — впереди всё Копище: от высоток Новой Боровой до тихой улицы Лопатина.' },
  { id:'coffee', title:'Утро начинается с кофе', desc:'Загляните в кофейню Prosta Kava на Авиационной, 19, а затем прогуляйтесь до костёла святого Франциска — главного храма Новой Боровой.', reward:120,
    steps:[{target:'prosta_kava', action:'buy', item:'coffee', cost:5, label:'Купите кофе в Prosta Kava', btn:'Купить кофе · 5 BYN'}, {target:'kostel', action:'visit', label:'Дойдите до костёла Святого Франциска', btn:'Осмотреть костёл'}],
    doneText:'Кофе с собой и вид на белоснежный костёл с красно-кирпичной колокольней — идеальное начало дня.' },
  { id:'school', title:'Первый звонок', desc:'Найдите среднюю школу №1 на Авиационной, 2. Здесь учатся дети со всей Новой Боровой и старого Копища.', reward:140,
    steps:[{target:'school1', action:'visit', label:'Посетите среднюю школу №1', btn:'Осмотреть школу'}],
    doneText:'Школа №1 — одна из двух школ деревни. Рядом стадион, спортплощадки и детские сады.' },
  { id:'wheels', title:'За рулём', desc:'Пора испытать настоящий открытый мир. Найдите автомобиль на улице, сядьте за руль (F), доедьте до гипермаркета «Гиппо» на Авиационной, 33 и купите продукты.', reward:220,
    steps:[{type:'enterCar', label:'Сядьте в любой автомобиль (F)'}, {target:'gippo', action:'buy', item:'groceries', cost:20, label:'Купите продукты в «Гиппо»', btn:'Купить продукты · 20 BYN'}],
    doneText:'Первая поездка по Копищу — теперь вы можете свободно ездить по всем улицам и дворам.' },
  { id:'memory', title:'Помнить', desc:'К северу от кварталов, на опушке леса, находится братская могила жертв расстрелов 1941–1943 годов. Доезжайте или дойдите до мемориала и почтите память погибших.', reward:180,
    steps:[{target:'memorial', action:'visit', label:'Посетите братскую могилу и мемориал', btn:'Почтить память'}],
    doneText:'На северной окраине Копища покоятся останки более 30 тысяч советских военнопленных, партизан, подпольщиков и мирных жителей.' },
  { id:'lopatina', title:'Тихие улицы', desc:'Копище — это не только новостройки. Начните с улицы Лопатина и домового храма Благовещения на первом этаже дома №17, а затем отправляйтесь в старое Копище — северный частный сектор с деревянными домами, садами и огородами.', reward:220,
    steps:[{target:'orthodox', action:'visit', label:'Посетите домовый храм Благовещения на ул. Лопатина, 17', btn:'Осмотреть храм'}, {target:'private_sector', action:'visit', label:'Доезжайте до старого частного сектора (ул. Лесная, Криничная, Южная)', btn:'Прогуляться по частному сектору'}],
    doneText:'Старое Копище живёт рядом с высотками: домовый храм Благовещения занимает первый этаж 23-этажки, а за заборами — яблони, теплицы и размеренные разговоры соседей.' },
  { id:'kedr', title:'Кедровый квартал', desc:'Отправляйтесь на юг, к фонтану в Кедровом квартале, а затем найдите мурал «Витрувианский человек» на улице Леонардо да Винчи.', reward:260,
    steps:[{target:'fountain', action:'visit', label:'Посетите фонтан в Кедровом квартале', btn:'Посмотреть фонтан'}, {target:'vitruvian', action:'visit', label:'Найдите мурал «Витрувианский человек»', btn:'Рассмотреть мурал'}],
    doneText:'Фонтан, муралы и арт-объекты — часть концепции «города в лесу», где искусство живёт прямо во дворах.' },
  { id:'lake', title:'Озеро за лесом', desc:'Копыщанское озеро на востоке — тихое место на опушке. Доезжайте до него, оставьте машину и выйдите к воде.', reward:500,
    steps:[{target:'lake', action:'visit', label:'Дойдите до Копыщанского озера', btn:'Полюбоваться озером'}],
    doneText:'Лесное озеро позади, но это ещё не всё: впереди — искусство во дворах, старые улицы и небо над Копищем.' },
  { id:'art_walk', title:'Арт-прогулка', desc:'Новая Боровая — это музей под открытым небом. Найдите жёлтого жирафа в квартале Форрест и световую инсталляцию «Меняем свет».', reward:160,
    steps:[{target:'art_giraffe', action:'visit', label:'Найдите скульптуру «Жёлтый жираф»', btn:'Поздороваться с жирафом'}, {target:'art_light', action:'visit', label:'Посмотрите на инсталляцию «Меняем свет»', btn:'Включить свет'}],
    doneText:'Жираф, лось, собака в будке и световые объекты — искусство здесь живёт прямо среди домов и деревьев.' },
  { id:'chess', title:'Шах и мат', desc:'На площади Кедрового квартала раскинулась гигантская шахматная доска, а южнее, у аллеи, установлен Памятный камень.', reward:160,
    steps:[{target:'art_chess', action:'visit', label:'Подойдите к гигантской шахматной доске', btn:'Сделать ход'}, {target:'art_stone', action:'visit', label:'Найдите Памятный камень', btn:'Осмотреть камень'}],
    doneText:'Партия осталась ничьей — но вы нашли ещё два уголка Копища, о которых не пишут в путеводителях.' },
  { id:'sky_calling', title:'Небо зовёт', desc:'Копище выросло на месте аэродрома Боровая. Найдите скульптуру «Самолёт» в Авиа-квартале и детскую площадку «Пропеллер».', reward:200,
    steps:[{target:'art_plane', action:'visit', label:'Осмотрите скульптуру «Самолёт»', btn:'Осмотреть самолёт'}, {target:'propeller', action:'visit', label:'Дойдите до площадки «Пропеллер»', btn:'Покрутить пропеллер'}],
    doneText:'Авиационная история Копища жива: в 1934 году здесь был аэроклуб ДОСААФ, а теперь снова слышен гул моторов.' },
  { id:'old_signs', title:'Деревенские истории', desc:'За высотками прячется старое Копище. Найдите скульптуры «Улитки» и гигантскую «Настольную лампу» в северо-западном лесопарке.', reward:180,
    steps:[{target:'art_snails', action:'visit', label:'Найдите скульптуры «Улитки»', btn:'Посчитать улиток'}, {target:'art_lamp', action:'visit', label:'Дойдите до «Настольной лампы»', btn:'Зажечь лампу'}],
    doneText:'Даже в самом современном районе остаётся место сказке: улитки, лампы и деревянные дома старого Копища.' },
  { id:'flight', title:'Облёт Копища', desc:'В честь бывшего аэродрома Боровая и аэроклуба 1934 года поднимитесь в небо с западной окраины, облетите деревню, Новую Боровую, лес и озеро, а затем прыгните с парашютом.', reward:600,
    steps:[{target:'airfield', action:'flight', label:'Прибудьте на бывший аэродром Боровая и поднимитесь в небо', btn:'Занять место пилота'}],
    doneText:'Вы облетели Копище с высоты птичьего полёта и приземлились с парашютом. Теперь вы знаете деревню не только вдоль улиц, но и с неба!' }
];
const ORIGINAL_MISSION_COUNT = MISSIONS.length;

// ---------- POI lookup & current mission ----------
function poiById(id){ return W.pois.find(p=>p.id===id || p.mid===id) || null; }
function currentMission(){ return (!state.finished && state.missionIdx < MISSIONS.length) ? MISSIONS[state.missionIdx] : null; }
function currentStep(){ const m=currentMission(); return m ? (m.steps[state.stepIdx]||null) : null; }
function activeTargetPoi(){ const s=currentStep(); if(!s||!s.target) return null; return poiById(s.target); }

function fmtDist(m){ if(m==null) return ''; if(m>=1000) return (m/1000).toFixed(m>=3000?0:1).replace('.',',')+' км'; return Math.round(m/5)*5+' м'; }

function updateMissionUI(){
  const card=$('mission-card'); if(!card) return;
  const m=currentMission();
  if(!m){
    card.classList.add('all-done'); $('mission-num').textContent='СВОБОДНАЯ ПРОГУЛКА'; $('mission-reward').textContent='КОПИЩЕ ИССЛЕДОВАНО'; $('mission-title').textContent='Вы прошли всё Копище!';
    $('mission-desc').textContent=`Все ${MISSIONS.length} миссий выполнены — включая облёт Копища и прыжок с парашютом! Исследуйте частный сектор, катайтесь по улицам, любуйтесь сменой сезонов и собирайте бумажные самолётики.`;
    $('mission-objective').textContent=`Соберите бумажные самолётики: ${state.collected.size} из ${W.collectibles.length}`;
    $('mission-progress').innerHTML='<i class="done"></i><i class="done"></i><i class="done"></i><i class="done"></i><i class="done"></i>';
    $('mission-dist').style.display='none'; missionMarkerTarget=null; return;
  }
  card.classList.remove('all-done'); const s=currentStep();
  $('mission-num').textContent=`МИССИЯ ${state.missionIdx+1} / ${MISSIONS.length}`;
  $('mission-reward').textContent=`+${m.reward} BYN`;
  $('mission-title').textContent=m.title; $('mission-desc').textContent=m.desc;
  $('mission-objective').textContent = s ? s.label : '';
  $('mission-progress').innerHTML = m.steps.map((_,i)=>`<i class="${i<state.stepIdx?'done':(i===state.stepIdx?'cur':'')}"></i>`).join('');
  $('mission-dist').style.display=''; $('mission-dist').textContent='0 м';
  missionMarkerTarget = activeTargetPoi(); if(missionMarker) missionMarker.visible=!!missionMarkerTarget;
}
function updateHUDStats(){ const m=$('money'); if(m) m.textContent=fmtInt(state.money); const p=$('planes'); if(p) p.textContent=`${state.collected.size}/${W.collectibles.length}`; }

// ---------- save / load ----------
function saveGame(){
  if(ui.phase==='loading') return;
  try {
    const data={ v:2, gender:state.gender, money:state.money, missionIdx:state.missionIdx, stepIdx:state.stepIdx, items:state.items, collected:[...state.collected], finished:state.finished, planeBonus:state.planeBonus, started:state.started, pos:{x:Math.round(player.x*10)/10, z:Math.round(player.z*10)/10}, ts:Date.now() };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data)); lastSaveAt=nowSec();
  } catch(e){}
}
function loadSave(){
  let d=null; try{ d=JSON.parse(localStorage.getItem(SAVE_KEY)||'null'); }catch(e){}
  if(!d || d.v!==2){ return; }
  state.gender=(d.gender==='m'||d.gender==='f')?d.gender:null;
  state.money=Number.isFinite(d.money)?d.money:300; state.items=d.items||{}; state.collected=new Set(Array.isArray(d.collected)?d.collected:[]); state.finished=!!d.finished; state.planeBonus=!!d.planeBonus; state.started=!!d.started;
  if(state.finished){ state.missionIdx=MISSIONS.length; state.stepIdx=0; } else { state.missionIdx=clamp(Number(d.missionIdx)||0,0,MISSIONS.length-1); state.stepIdx=clamp(Number(d.stepIdx)||0,0,MISSIONS[state.missionIdx].steps.length-1); }
  if(d.pos && Number.isFinite(d.pos.x) && Number.isFinite(d.pos.z) && d.pos.x>PLAY.minX+5 && d.pos.x<PLAY.maxX-5 && d.pos.z>PLAY.minZ+5 && d.pos.z<PLAY.maxZ-5){ player.x=d.pos.x; player.z=d.pos.z; }
  for(const cm of collectibleMeshes){ const idx=W.collectibles.indexOf(cm.data); if(idx>=0 && state.collected.has(idx)){ cm.collected=true; cm.mesh.visible=false; } }
}
function resetGame(){
  try{ localStorage.removeItem(SAVE_KEY); }catch(e){}
  if(player.inCar) exitCar(); if(player.inFlight){ flight.active=false; player.inFlight=false; if(flight.planeGroup) flight.planeGroup.visible=false; if(flight.chuteGroup) flight.chuteGroup.visible=false; const fh=$('flight-hud'); if(fh) fh.classList.add('hidden'); }
  ui.viewMode=0; if(cockpitGroup) cockpitGroup.visible=false; state.money=300; state.missionIdx=0; state.stepIdx=0; state.items={}; state.collected=new Set(); state.finished=false; state.planeBonus=false; state.started=false;
  player.x=SPAWN.x; player.z=SPAWN.z; player.y=0; player.vy=0; player.vx=0; player.vz=0; player.rot=Math.PI; resolveCircle(player,0.36); cam.yaw=0.24; cam.pitch=0.16; cam.targetDist=6.3; cam.curDist=6.6;
  for(const cm of collectibleMeshes){ cm.collected=false; cm.mesh.visible=true; }
  applyGender(); updateMissionUI(); updateHUDStats(); saveGame();
}

// ---------- mission marker & collectibles ----------
function animateWorldFX(dt,t){
  if(missionMarker){
    const show = (ui.phase==='playing'||ui.phase==='paused') && !!missionMarkerTarget && !player.inFlight; missionMarker.visible=show;
    if(show && missionMarkerTarget){ missionMarker.position.set(missionMarkerTarget.x,terrainElev(missionMarkerTarget.x,missionMarkerTarget.z),missionMarkerTarget.z); const u=missionMarker.userData; u.diamond.position.y=3.55+Math.sin(t*2.4)*0.18; u.diamond.rotation.y=t*1.8; u.diamond.scale.setScalar(1.15); const p=1+Math.sin(t*3.2)*0.06; u.ring.scale.set(p,p,1); u.ring2.scale.set(2-p,2-p,1); u.beam.material.opacity=0.32+0.10*Math.sin(t*2.2); }
  }
  for(let i=0;i<collectibleMeshes.length;i++){ const c=collectibleMeshes[i]; if(c.collected) continue; c.mesh.rotation.y=t*1.5+i*0.6; c.mesh.position.y=terrainElev(c.mesh.position.x,c.mesh.position.z)+c.baseY+Math.sin(t*2.1+i*1.3)*0.2; }
  if(landmarkState.propeller) landmarkState.propeller.rotation.z += dt*0.55;
  if(landmarkState.fountainJets && landmarkState.fountainJets.visible){ landmarkState.fountainJets.children.forEach((j,i)=>{ j.scale.y=0.88+0.16*Math.sin(t*4.2+i*1.7); }); }
  if(landmarkState.flames){ landmarkState.flames.forEach((f,i)=>{ f.scale.y=0.86+0.2*Math.sin(t*(7+i*2.3)); f.rotation.y=t*1.5; }); }
}
function updateCollectibles(){
  const cx = player.inCar&&fleet[player.carIdx] ? fleet[player.carIdx].x : player.x; const cz = player.inCar&&fleet[player.carIdx] ? fleet[player.carIdx].z : player.z;
  const rad = player.inCar ? 3.5 : 2.7;
  let changed=false;
  for(let i=0;i<collectibleMeshes.length;i++){ const c=collectibleMeshes[i]; if(c.collected) continue; if(Math.hypot(c.mesh.position.x-cx, c.mesh.position.z-cz)<rad){ c.collected=true; c.mesh.visible=false; state.collected.add(i); state.money+=25; changed=true; sfx('collect'); let msg=`Бумажный самолётик <b>${state.collected.size}/${W.collectibles.length}</b> · +25 BYN`; if(state.collected.size>=W.collectibles.length && !state.planeBonus){ state.planeBonus=true; state.money+=100; msg+='<br>Все самолётики собраны! Бонус +100 BYN'; } showToast(msg,'gold',3600); updateHUDStats(); if(!currentMission()) updateMissionUI(); saveGame(); } }
  return changed;
}

// ---------- prompts / interactions ----------
function hidePrompts(){ const p=$('prompts'); if(p) p.innerHTML=''; lastPromptKey=''; const s=$('speedo'); if(s) s.classList.add('hidden'); }
function setPromptsDirty(){ lastPromptKey='__dirty__'; }
function scanNearby(){
  if(ui.phase!=='playing' || isModalOpen()){ currentPOI=null; currentCarIdx=-1; hidePrompts(); return; }
  const prEl=$('prompts'); if(prEl) prEl.classList.remove('inflight');
  let pKey='', carIdx=-1, poi=null;
  const target0=activeTargetPoi();
  if(player.inFlight){
    $('prompts').classList.add('inflight');
    currentPOI=null; currentCarIdx=-1; const jb=$('tb-jump'); if(jb) jb.textContent=flight.phase==='plane'?'🪂':'↓';
    if(flight.phase==='plane'){ pKey='fly'; if(lastPromptKey!==pKey){ $('prompts').innerHTML=`<div class="prompt mission"><kbd>Space</kbd> / <kbd>E</kbd> Прыгнуть с парашютом <small>${ui.touch?'кнопка 🪂 на экране':'или кнопка E'}</small></div>`; lastPromptKey=pKey; } }
    else { pKey='chute'; if(lastPromptKey!==pKey){ $('prompts').innerHTML=`<div class="prompt"><kbd>Shift</kbd> Ускорить снижение <small>A / D / W / S — управлять парашютом</small></div>`; lastPromptKey=pKey; } }
    const sp=$('speedo'); if(sp) sp.classList.add('hidden'); return;
  }
  if(!player.inCar){
    let bestScore=1e9; for(const p of W.pois){ const rad=p.landmark?(p.art?5.6:(p.sub==='airfield'||p.sub==='square'?9.5:7.4)):4.3; const d=Math.hypot(p.x-player.x,p.z-player.z); if(d>=rad) continue; let sc=d/rad; const isT=target0&&(p.id===target0.id||(p.mid&&p.mid===target0.mid)); if(isT) sc-=0.75; if(sc<bestScore){ bestScore=sc; poi=p; } }
    carIdx=nearestVehicle(player.x,player.z,3.7);
  }
  currentPOI=poi; currentCarIdx=carIdx;
  const target=activeTargetPoi();
  if(player.inCar){
    pKey='car:'+player.carIdx;
    if(lastPromptKey!==pKey){ $('prompts').innerHTML=`<div class="prompt"><kbd class="kbd-cyan">F</kbd> Выйти из машины <small>Space — ручник · H — сигнал</small></div>`; lastPromptKey=pKey; }
  } else {
    if(poi){ const isT = target && (poi.id===target.id || (poi.mid && poi.mid===target.mid)); pKey+='p:'+poi.id+(isT?'t':''); }
    if(carIdx>=0){ pKey+='c:'+carIdx; }
    if(pKey!==lastPromptKey){
      let html='';
      if(poi){ const isT = target && (poi.id===target.id || (poi.mid && poi.mid===target.mid)); html+=`<div class="prompt ${isT?'mission':''}"><kbd>E</kbd> ${isT?'Цель миссии: ':''}${escapeHtml(poi.name)}${isT?'':` <small>${escapeHtml(CAT_META[poi.cat]?.label||'')}</small>`}</div>`; }
      if(carIdx>=0){ html+=`<div class="prompt car"><kbd class="kbd-cyan">F</kbd> Сесть в автомобиль <small>${escapeHtml(fleet[carIdx].model)}</small></div>`; }
      $('prompts').innerHTML=html; lastPromptKey=pKey;
    }
  }
  const sp=$('speedo'); if(sp) sp.classList.toggle('hidden', !player.inCar);
  if(ui.touch && !player.inFlight){ const jb=$('tb-jump'); if(jb){ const want=player.inCar?'■':'↑'; if(jb.textContent!==want) jb.textContent=want; jb.title=player.inCar?'Ручник':'Прыжок'; } }
}
function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function triggerInteract(){
  if(ui.phase!=='playing'||isModalOpen()) return; const t=nowSec(); if(t-lastInteractAt<0.25) return; lastInteractAt=t;
  if(player.inFlight){ if(flight.phase==='plane') jumpFromPlane(); return; }
  if(player.inCar){ exitCar(); return; }
  if(currentPOI){ interactWithPOI(currentPOI); }
}
function triggerCarToggle(){
  if(ui.phase!=='playing'||isModalOpen()||player.inFlight) return; const t=nowSec(); if(t-lastInteractAt<0.2) return; lastInteractAt=t;
  if(player.inCar){ exitCar(); return; }
  if(currentCarIdx>=0){ enterCar(currentCarIdx); onCarEntered(); }
}
function onCarEntered(){
  const step=currentStep(); if(step && step.type==='enterCar'){ state.stepIdx++; saveGame(); updateMissionUI(); sfx('ok'); showToast('Вы за рулём! Следующая цель — гипермаркет «Гиппо» на Авиационной, 33','green',3800); }
}

// ---------- POI modal & mission actions ----------
function poiModalHtml(p, extraHtml, actionsHtml, kindLabel){
  const meta=CAT_META[p.cat]||{label:'Место',icon:'•',cls:''}; const isLm=!!p.landmark;
  const icon = isLm ? (p.sub==='church_catholic'||p.sub==='church_orthodox'?'⛪':p.sub==='fountain'?'⛲':p.sub==='memorial'?'★':p.sub==='sculpture'?'♞':p.sub==='lake'?'≈':p.sub==='square'?'✦':p.sub==='mural'?'◈':p.sub==='village'?'⌂':p.sub==='street'?'⇢':'★') : meta.icon;
  const tags=[]; if(p.kind && !isLm) tags.push(escapeHtml(prettyKind(p))); if(p.cuisine) tags.push('Кухня: '+escapeHtml(p.cuisine)); if(p.oh) tags.push('Часы: '+escapeHtml(p.oh)); if(isLm && LM_FACTS[p.id]) { tags.push(LM_FACTS[p.id][0]); }
  const desc = p.desc || (isLm ? 'Одно из примечательных мест Копище.' : (CAT_DESC[p.cat]||'Место в Копище.'));
  const facts = isLm && LM_FACTS[p.id] ? `<div class="info-grid"><div class="info-cell"><b>${escapeHtml(LM_FACTS[p.id][0])}</b><span>${escapeHtml(LM_FACTS[p.id][1])}</span></div><div class="info-cell"><b>Где это</b><span>${escapeHtml(p.addr||'Копище, Минский район')}</span></div></div>` : '';
  const isT = isTargetForStep(p);
  return `<div class="modal-head"><div><span class="eyebrow">${kindLabel||meta.label.toUpperCase()}${isT?' · ЦЕЛЬ МИССИИ':''}</span><h2 class="modal-title">${escapeHtml(p.name)}</h2></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div>
  <div class="modal-body"><div class="poi-top"><div class="poi-icon ${meta.cls}">${icon}</div><div><div class="poi-cat">${escapeHtml(meta.label)}</div><div class="poi-addr">${escapeHtml(p.addr||'Копище · Новая Боровая')}</div></div></div>
  ${tags.length?`<div class="poi-tags">${tags.map(t=>`<span class="tag">${t}</span>`).join('')}</div>`:''}
  <p class="lead">${escapeHtml(desc)}</p>${facts}${extraHtml||''}</div>
  <div class="modal-actions">${actionsHtml||''}<button class="btn-ghost" data-close>Закрыть</button></div>`;
}
function prettyKind(p){
  const map={supermarket:'Гипермаркет',convenience:'Продуктовый магазин',cafe:'Кафе',restaurant:'Ресторан',fast_food:'Фастфуд',bakery:'Пекарня',mall:'Торговый центр',pharmacy:'Аптека',bank:'Банк',atm:'Банкомат',post_office:'Почта',clinic:'Клиника',doctors:'Медцентр',fitness_centre:'Фитнес-клуб',sports_centre:'Спортивный центр',driving_school:'Автошкола',car_repair:'Автосервис',car_wash:'Автомойка',hairdresser:'Парикмахерская',beauty:'Салон красоты',bicycle_rental:'Велопрокат',fuel:'АЗС'};
  return map[p.kind]||'';
}
function isTargetForStep(p){ const s=currentStep(); if(!s||!s.target) return false; return s.target===p.id || (p.mid && p.mid===s.target); }
function interactWithPOI(p){
  if(!p) return; const s=currentStep(); const target=isTargetForStep(p);
  let extra='', actions='', kindLabel='';
  if(target){
    kindLabel='Цель миссии';
    if(s.action==='flight'){
      extra=`<div class="info-cell" style="margin-top:12px"><b>${escapeHtml(s.label)}</b><span>Вас ждёт облёт всего Копища на самолёте и прыжок с парашютом. В небе: A / D — поворот, W / S — высота, Space / E — прыжок. На телефоне — джойстик и кнопка 🪂.</span></div>`;
      actions=`<button class="btn-primary" id="poi-main">${escapeHtml(s.btn||'Занять место пилота')}</button>`;
    } else if(s.action==='buy'){
      const cost=s.cost||0, can=state.money>=cost; const itemName=s.item==='coffee'?'кофе':'продукты';
      extra=`<div class="info-cell" style="margin-top:12px"><b>${escapeHtml(s.label)}</b><span>Стоимость: ${cost} BYN · у вас ${fmtInt(state.money)} BYN</span></div>`;
      actions=`<button class="btn-primary" id="poi-main" ${can?'':'disabled'}>${escapeHtml(s.btn||('Купить · '+cost+' BYN'))}</button>`;
    } else {
      extra=`<div class="info-cell" style="margin-top:12px"><b>${escapeHtml(s.label)}</b><span>Нажмите кнопку, чтобы завершить шаг миссии «${escapeHtml(currentMission().title)}».</span></div>`;
      actions=`<button class="btn-primary" id="poi-main">${escapeHtml(s.btn||'Осмотреть')}</button>`;
    }
  } else {
    if(p.cat==='cafe' && state.money>=5) actions=`<button class="btn-primary" id="poi-buy" data-cost="5" data-item="coffee" data-label="кофе">Купить кофе · 5 BYN</button>`;
    else if(p.cat==='shop' && state.money>=20) actions=`<button class="btn-primary" id="poi-buy" data-cost="20" data-item="groceries" data-label="продукты">Купить продукты · 20 BYN</button>`;
    else if(p.cat==='pharmacy' && state.money>=12) actions=`<button class="btn-primary" id="poi-buy" data-cost="12" data-item="medicine" data-label="лекарства">Купить лекарства · 12 BYN</button>`;
  }
  openGameModal(poiModalHtml(p,extra,actions,kindLabel),{kind:'poi',dismissible:true,after:()=>{
    const main=$('poi-main'); if(main) main.addEventListener('click',()=>{ if(!target) return; const st=currentStep(); if(st && st.action==='flight'){ closeModal(true); ui.modal=null; ui.modalOpts=null; startFlight(); } else doMissionStep(p); });
    const buy=$('poi-buy'); if(buy) buy.addEventListener('click',()=>{ const cost=+buy.dataset.cost, item=buy.dataset.item, label=buy.dataset.label; if(state.money<cost) return; state.money-=cost; state.items[item]=(state.items[item]||0)+1; updateHUDStats(); sfx('ok'); showToast(`Куплено: ${label} · −${cost} BYN`,'green',2200); saveGame(); openModal(poiModalHtml(p,`<div class="info-cell" style="margin-top:12px"><b>Покупка совершена</b><span>${escapeHtml(label)} уже у вас. Приятного отдыха в Копище!</span></div>`,'',''),{size:'',onClose:()=>{ if(ui.phase==='playing'){ input.lastMouseMove=nowSec()-4; tryRequestLock(); } }}); ui.modalKind='poi'; });
  }});
}
function doMissionStep(p){
  const m=currentMission(), s=currentStep(); if(!m||!s) return;
  if(s.action==='buy'){ const cost=s.cost||0; if(state.money<cost){ sfx('bad'); return; } state.money-=cost; state.items[s.item]=(state.items[s.item]||0)+1; updateHUDStats(); }
  const missionDone = state.stepIdx+1 >= m.steps.length;
  if(!missionDone){
    state.stepIdx++;
    const nextS=m.steps[state.stepIdx]; sfx('ok'); saveGame(); updateMissionUI();
    const extra=`<div class="info-cell" style="margin-top:12px"><b>Следующая цель</b><span>${escapeHtml(nextS.label)}</span></div>`;
    const html=`<div class="modal-head"><div><span class="eyebrow">ШАГ ВЫПОЛНЕН</span><h2 class="modal-title">${escapeHtml(p.name)}</h2></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div><div class="modal-body"><div class="mission-hero"><div class="reward-burst">✓</div><p class="lead">${escapeHtml(s.action==='buy'?'Покупка сделана — шаг миссии засчитан.':'Шаг миссии засчитан.')} Маршрут обновлён: следуйте к золотому маркеру.</p>${extra}</div></div><div class="modal-actions"><button class="btn-primary" data-close>К следующей цели</button></div>`;
    replaceGameModal(html,{kind:'mission'});
  } else {
    state.money+=m.reward; updateHUDStats();
    const nextIdx=state.missionIdx+1; const wasFinal=nextIdx>=MISSIONS.length;
    if(wasFinal){ state.finished=true; state.missionIdx=MISSIONS.length; state.stepIdx=0; } else { state.missionIdx=nextIdx; state.stepIdx=0; }
    saveGame(); updateMissionUI(); sfx('mission');
    let extra, btn;
    if(wasFinal){ extra=`<div class="info-grid"><div class="info-cell"><b>Миссии</b><span>${MISSIONS.length} из ${MISSIONS.length} выполнено</span></div><div class="info-cell"><b>Самолётики</b><span>${state.collected.size} из ${W.collectibles.length}</span></div><div class="info-cell"><b>Наличные</b><span>${fmtInt(state.money)} BYN</span></div><div class="info-cell"><b>Режим</b><span>Свободная прогулка</span></div></div>`; btn='В свободную прогулку'; }
    else { const nm=MISSIONS[state.missionIdx]; extra=`<div class="info-cell" style="margin-top:12px"><b>Новая миссия: ${escapeHtml(nm.title)}</b><span>${escapeHtml(nm.desc)}</span></div>`; btn=`Дальше: ${escapeHtml(nm.title)}`; }
    const html=`<div class="modal-head"><div><span class="eyebrow">${wasFinal?'ФИНАЛ':'МИССИЯ ВЫПОЛНЕНА'}</span><h2 class="modal-title">${wasFinal?'Копище исследовано!':escapeHtml(m.title)}</h2></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div><div class="modal-body"><div class="mission-hero"><div class="big-reward">+${m.reward} BYN</div><p class="lead">${escapeHtml(m.doneText||'')}</p>${extra}</div></div><div class="modal-actions"><button class="btn-primary" data-close>${btn}</button></div>`;
    replaceGameModal(html,{kind:'mission'});
  }
}
function completeFlightMission(){
  if(state.finished) return; const m=currentMission(); if(!m || m.id!=='flight' || state.stepIdx!==0) return;
  state.money+=m.reward; updateHUDStats(); state.finished=true; state.missionIdx=MISSIONS.length; state.stepIdx=0; saveGame(); updateMissionUI(); sfx('mission');
  const extra=`<div class="big-reward">+${m.reward} BYN</div><p class="lead">${escapeHtml(m.doneText)}</p><div class="info-grid"><div class="info-cell"><b>Миссии</b><span>${MISSIONS.length} из ${MISSIONS.length} выполнено</span></div><div class="info-cell"><b>Самолётики</b><span>${state.collected.size} из ${W.collectibles.length}</span></div><div class="info-cell"><b>Наличные</b><span>${fmtInt(state.money)} BYN</span></div><div class="info-cell"><b>Режим</b><span>Свободная прогулка</span></div></div>`;
  const html=`<div class="modal-head"><div><span class="eyebrow">ФИНАЛ · МИССИЯ ${MISSIONS.length} ВЫПОЛНЕНА</span><h2 class="modal-title">Копище исследовано — и с высоты, и с земли!</h2></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div><div class="modal-body"><div class="mission-hero">${extra}</div></div><div class="modal-actions"><button class="btn-primary" data-close>В свободную прогулку</button></div>`;
  openGameModal(html,{kind:'mission',size:'wide',dismissible:true,after:()=>{ ui.modalKind='mission'; }});
}

function replaceGameModal(html,opts={}){
  // replace modal content without triggering modal close callbacks / pointer-lock churn
  const root=$('modal-root'); const prevOpts=ui.modalOpts;
  root.innerHTML=`<div class="modal ${opts.size||''}" role="document">${html}</div>`; root.classList.remove('hidden'); ui.modal=root.firstElementChild; ui.modalKind=opts.kind||'';
  root.onclick=(e)=>{ if(e.target===root) closeModal(); };
  root.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeModal()));
}

// ---------- generic game modal + pause/help/about ----------
function modalOnCloseDefault(opts){
  ui.mapOpen=false;
  if(typeof opts.onClose==='function'){ opts.onClose(); return; }
  if(ui.phase==='paused'){ resumeGame(); }
  else if(ui.phase==='playing'){ input.lastMouseMove=nowSec()-4; tryRequestLock(); }
  updateLockHint();
}
function openGameModal(html, opts={}){
  input.keys=Object.create(null); input.dragging=false; input.stickX=0; input.stickY=0;
  if(document.pointerLockElement){ ui.expectUnlock=true; try{ document.exitPointerLock(); }catch(e){} }
  if(ui.phase==='playing'){ hidePrompts(); }
  const o={...opts}; const userClose=opts.onClose; o.onClose=()=>{ if(userClose) userClose(); else modalOnCloseDefault({}); };
  openModal(html,o); ui.modalKind=opts.kind||''; ui.mapOpen=opts.kind==='map';
  if(typeof opts.after==='function') opts.after(ui.modal);
  updateLockHint();
}
function resumeGame(){
  ui.phase='playing'; ui.modalKind=''; ui.mapOpen=false;
  const root=$('modal-root'); if(root){ root.classList.add('hidden'); root.innerHTML=''; }
  ui.modal=null; ui.modalOpts=null; input.keys=Object.create(null); lastInteractAt=nowSec(); input.lastMouseMove=nowSec()-4;
  updateLockHint(); tryRequestLock();
}
function pauseHtml(){
  const now=getMinskNow(), s=SEASONS[seasonState];
  return `<div class="modal-head"><div><span class="eyebrow">ПАУЗА · ${s.label.toUpperCase()} · ${fmtClock(now.mins)}</span><h2 class="modal-title">Копище ждёт</h2><div class="modal-sub">${now.da} ${MONTHS_GEN[now.mo-1]}, ${WEEKDAYS[now.dow]} · время в Минске идёт своим ходом</div></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div>
  <div class="modal-body"><p>Прогресс сохраняется автоматически: миссии, покупки, самолётики и ваше местоположение.</p>
  <div class="pause-grid"><button class="btn-primary span2" id="pm-resume">Продолжить игру</button><button class="btn-ghost" id="pm-map">Карта</button><button class="btn-ghost js-fullscreen" id="pm-fullscreen" type="button"><svg class="fs-ico-expand" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><svg class="fs-ico-shrink" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="fs-label">Полный экран</span></button><button class="btn-ghost" id="pm-character">Персонаж: ${state.gender==='f'?'Девушка':'Парень'}</button><button class="btn-ghost" id="pm-help">Как играть</button><button class="btn-ghost" id="pm-sound">Звук: ${AUDIO.muted?'выкл':'вкл'}</button><button class="btn-ghost" id="pm-about">Об игре и источниках</button><button class="btn-ghost" id="pm-restart">Начать заново</button></div></div>`;
}
function openPause(){
  if(ui.phase!=='playing' && ui.phase!=='paused') return;
  ui.phase='paused'; input.keys=Object.create(null); input.stickX=0; input.stickY=0; hidePrompts();
  openGameModal(pauseHtml(),{kind:'pause',dismissible:true,onClose:()=>resumeGame(),after:()=>{
    $('pm-resume').addEventListener('click',()=>{ sfx('click'); closeModal(); });
    const pf=$('pm-fullscreen'); if(pf) pf.addEventListener('click',()=>{ sfx('click'); toggleFullscreen(); });
    updateFullscreenUI();
    $('pm-map').addEventListener('click',()=>{ sfx('click'); openMapModal(true); });
    $('pm-character').addEventListener('click',()=>{ sfx('click'); openCharacterChooser(false); });
    $('pm-help').addEventListener('click',()=>{ sfx('click'); openHelpModal(true); });
    $('pm-about').addEventListener('click',()=>{ sfx('click'); openAboutModal(true); });
    $('pm-sound').addEventListener('click',()=>{ AUDIO.muted=!AUDIO.muted; if(AUDIO.master) AUDIO.master.gain.value=AUDIO.muted?0:0.55; $('pm-sound').textContent='Звук: '+(AUDIO.muted?'выкл':'вкл'); sfx('click'); });
    $('pm-restart').addEventListener('click',()=>{ sfx('click'); openConfirmRestart(); });
  }});
}
function openConfirmRestart(){
  const html=`<div class="modal-head"><div><span class="eyebrow">НОВАЯ ИГРА</span><h2 class="modal-title">Начать заново?</h2></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div><div class="modal-body"><p class="lead">Весь прогресс — миссии, покупки, найденные самолётики и позиция — будет сброшен. Время суток и сезон по-прежнему будут реальными.</p></div><div class="modal-actions"><button class="btn-primary" id="confirm-restart">Да, начать заново</button><button class="btn-ghost" data-close>Отмена</button></div>`;
  openGameModal(html,{kind:'pause',dismissible:true,onClose:()=>openPause(),after:()=>{ $('confirm-restart').addEventListener('click',()=>{ resetGame(); sfx('ok'); showToast('Новая игра начата. Удачной прогулки по Копищу!','gold',3000); resumeGame(); }); }});
}
function controlsHtml(){
  return `<div class="key-list">
  <div class="key-row"><div class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><span>ходить, а за рулём — газ, тормоз и руль</span></div>
  <div class="key-row"><div class="keys"><kbd>Shift</kbd></div><span>бег (расход сил не ограничен)</span></div>
  <div class="key-row"><div class="keys"><kbd>Space</kbd></div><span>прыжок; в машине — ручной тормоз</span></div>
  <div class="key-row"><div class="keys"><kbd>F</kbd></div><span>сесть в автомобиль или выйти из него</span></div>
  <div class="key-row"><div class="keys"><kbd>E</kbd></div><span>взаимодействие: магазины, кафе, достопримечательности, цели миссий</span></div>
  <div class="key-row"><div class="keys"><kbd>H</kbd></div><span>сигнал (за рулём)</span></div>
  <div class="key-row"><div class="keys"><kbd>V</kbd></div><span>переключить вид: со спины / от первого лица (за рулём — руль и руки)</span></div>
  <div class="key-row"><div class="keys"><kbd>Space</kbd> / <kbd>E</kbd></div><span>в полёте — прыжок с парашютом; <kbd>A</kbd><kbd>D</kbd> — поворот, <kbd>W</kbd><kbd>S</kbd> — высота</span></div>
  <div class="key-row"><div class="keys"><kbd>М</kbd></div><span>большая карта с улицами, домами и POI</span></div>
  <div class="key-row"><div class="keys"><kbd>⛶</kbd></div><span>полноэкранный режим — кнопка на стартовом экране, в игре (рядом с «глазом») и в меню паузы; работает на ПК и телефоне</span></div>
  <div class="key-row"><div class="keys"><kbd>Esc</kbd></div><span>пауза и меню</span></div>
</div>
<p style="margin-top:10px">Камера — мышь (кликните по сцене), колесо — приближение. На телефоне: левый джойстик — движение, свайп по экрану — камера, кнопки E / F / ↑ / », кнопка ⛶ — полный экран. На iPhone Safari кнопки полного экрана скрыты (браузер не умеет разворачивать сайты) — добавьте игру на экран «Домой», и она откроется без панелей браузера.</p>`;
}
function openHelpModal(fromPause=false){
  const html=`<div class="modal-head"><div><span class="eyebrow">КАК ИГРАТЬ</span><h2 class="modal-title">Прогулка по Копищу</h2><div class="modal-sub">Управление, миссии и полезные советы</div></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div>
  <div class="modal-body">${controlsHtml()}
  <div class="how-grid">
    <div class="how-card"><b><span class="num">1</span> Следуйте за золотым маркером</b><span>Активная цель миссии отмечена золотым кольцом и лучом, а на миникарте — пульсирующей точкой. Расстояние указано в карточке миссии.</span></div>
    <div class="how-card"><b><span class="num">2</span> Исследуйте районы</b><span>Новая Боровая — панельные кварталы, АРТ- и Авиа-квартал, Кедровый квартал и парки. На востоке и севере — старое Копище: частный сектор и улица Лопатина.</span></div>
    <div class="how-card"><b><span class="num">3</span> Машина, самолёт и парашют</b><span>Почти у любого дома стоит автомобиль: садитесь за руль (F) и катайтесь — камера всегда следует за машиной. В 13-й миссии вы подниметесь в небо с бывшего аэродрома Боровая, облетите Копище и прыгнете с парашютом (Space / E). 12 бумажных самолётиков спрятаны у достопримечательностей: каждый даёт +25 BYN.</span></div>
    <div class="how-card"><b><span class="num">4</span> Время, сезон и праздники — настоящие</b><span>Игра синхронизирована с часами Минска (UTC+3): солнце, рассветы и закаты, освещение окон и фонарей, сезон (зима, весна, лето, осень) меняются по календарю. С 25 декабря по 7 января на Главной площади стоит ёлка, в небе горит Вифлеемская звезда и периодически пролетает Дед Мороз на санях; 31 декабря и 1 января праздник особенно яркий.</span></div>
  </div>
  <p><b>Карта и поиск:</b> откройте большую карту клавишей M или кнопкой «Карта». На ней подписаны все улицы, номера домов, кварталы, POI, арт-объекты и ваша цель; карту можно двигать и масштабировать. <b>Телефон:</b> джойстик слева, свайп по сцене — камера, кнопки E / F / ↑ / » справа (в машине ↑ — ручник, в самолёте — парашют).</p></div>
  <div class="modal-actions"><button class="btn-primary" data-close>Понятно</button><button class="btn-ghost" id="help-about">Источники и об игре</button></div>`;
  openGameModal(html,{kind:'help',size:'wide',dismissible:true,onClose: fromPause ? ()=>openPause() : ()=>modalOnCloseDefault({}),after:()=>{ const b=$('help-about'); if(b) b.addEventListener('click',()=>openAboutModal(fromPause)); }});
}
function openAboutModal(fromPause=false){
  const html=`<div class="modal-head"><div><span class="eyebrow">ОБ ИГРЕ</span><h2 class="modal-title">Копище: Новая Боровая</h2><div class="modal-sub">3D-реконструкция в масштабе 1:1 · один HTML-файл · работает офлайн</div></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div>
  <div class="modal-body">
  <p class="lead">Копище (бел. Копішча) — деревня в Боровлянском сельсовете Минского района, крупнейшее село Беларуси: на 1 января 2026 года здесь живут 24 914 человек. С 2014 года рядом со старой деревней вырос современный жилой район «Новая Боровая». А с 1934 года здесь был аэродром Боровая и аэроклуб ДОСААФ — в честь этой истории в игре появилась 13-я миссия с облётом Копища на самолёте и прыжком с парашютом.</p>
  <div class="fact-row"><span>1 383 здания</span><span>4 912 участков улиц и дорожек</span><span>57 улиц</span><span>7 725 деревьев</span><span>15 ключевых мест и 24 арт-объекта</span><span>217 точек POI</span><span>13 миссий</span></div>
  <p>В игре восстановлены реальные контуры домов, улиц, дворовых проездов, тротуаров, велодорожек, лесных массивов (включая большой сосновый лес вдоль Лопатина), водоёмов и спортивных площадок. Частный сектор на улице Лопатина, Лесной, Криничной и вокруг них воссоздан по реальным домам с заборами, огородами и хозяйственными постройками. Стиль игры — LEGO × Minecraft: низкополигональные здания с пиксельными фасадами, подъездами и лего-студами на крышах, минифигурки-персонажи, кубические кроны деревьев. Названия, адреса, школы, детские сады, магазины, паркинги и вывески сверены с Яндекс Картами (включая панорамы 2026 года), newbor.by и Wikimedia Commons.</p>
  <div class="credits-list">
    <div><b>Картографическая основа:</b> © участники OpenStreetMap, данные доступны по лицензии ODbL 1.0 (снимок от 28.12.2026).</div>
    <div><b>Сверка и POI:</b> Яндекс Карты (карточки домов и организаций, панорамы улиц Подгорной, Михаила Миля и Авиационной, поиск организаций — проверка 01.01.2027), 2ГИС (карточка Копище), Nominatim.</div>
    <div><b>Референсы застройщика:</b> newbor.by — генплан, кварталы, инфраструктура, концепция «города в лесу».</div>
    <div><b>Фотографии:</b> Wikimedia Commons (Category:Kopišča, 64 открытых фото 2010–2026 гг.), Яндекс Панорамы, newbor.by.</div>
    <div><b>Шрифты:</b> Unbounded и Manrope (SIL OFL 1.1). <b>Движок:</b> three.js r160 (MIT).</div>
  </div>
  <p style="margin-top:12px;color:#8fa1b4">Версия: январь 2027 · один HTML-файл без внешних ассетов · работает офлайн. Игра не является официальной картой или геодезической подосновой. Названия организаций и адреса приведены для узнаваемости реального места и могут меняться в реальном мире.</p></div>
  <div class="modal-actions"><button class="btn-primary" data-close>Закрыть</button></div>`;
  openGameModal(html,{kind:'about',size:'wide',dismissible:true,onClose: fromPause ? ()=>openPause() : ()=>modalOnCloseDefault({})});
}

// ---------- big map & minimap ----------
const MAPB = { ppm:0.8, w:0, h:0, canvas:null, streets:[], labels:[] };
const mapView = { scale:0.3, cx:-150, cz:0, min:0.2, max:5, drag:null, hoverPoi:null };
function initMapBase(){
  const ppm=MAPB.ppm; MAPB.w=Math.ceil((EXT.maxX-EXT.minX)*ppm); MAPB.h=Math.ceil((EXT.maxZ-EXT.minZ)*ppm); const cv=document.createElement('canvas'); cv.width=MAPB.w; cv.height=MAPB.h; const x=cv.getContext('2d'); MAPB.canvas=cv;
  const X=v=>(v-EXT.minX)*ppm, Y=v=>(v-EXT.minZ)*ppm;
  x.fillStyle='#e9efe4'; x.fillRect(0,0,MAPB.w,MAPB.h);
  const landCol={forest:'#b6cfa9',park:'#c9dfb6',grass:'#d4e4c0',residential:'#e5ebdd',allotments:'#d0e1ba',farmland:'#ede7c8',scrub:'#c3d6b2',cemetery:'#c4d4bd',education:'#eee8db',retail:'#e7e1d8',industrial:'#e2e1dd',construction:'#ead9c2',religious:'#efe9dc'};
  // soft polygons first
  const order=['grass','residential','allotments','farmland','forest','scrub','park','cemetery','education','retail','industrial','construction','religious'];
  for(const c of order){ x.fillStyle=landCol[c]||'#e5ebdd'; for(const l of W.land){ if(l.c!==c) continue; x.beginPath(); const p=l.p; x.moveTo(X(p[0][0]),Y(p[0][1])); for(let i=1;i<p.length;i++) x.lineTo(X(p[i][0]),Y(p[i][1])); x.closePath(); x.fill(); } }
  // sports/playgrounds
  const surfCol={pitch:'#c5dcb7',track:'#e3b0a1',playground:'#ecd1bc',dog_park:'#d7d0b9',fitness:'#d6d9d4',sports_centre:'#c5dcb7',stadium:'#c5dcb7'};
  for(const l of W.land){ const col=surfCol[l.c]; if(!col) continue; x.fillStyle=col; x.beginPath(); const p=l.p; x.moveTo(X(p[0][0]),Y(p[0][1])); for(let i=1;i<p.length;i++) x.lineTo(X(p[i][0]),Y(p[i][1])); x.closePath(); x.fill(); }
  // water polygons
  x.fillStyle='#96c6e9'; for(const l of W.land){ if(l.c!=='water') continue; x.beginPath(); const p=l.p; x.moveTo(X(p[0][0]),Y(p[0][1])); for(let i=1;i<p.length;i++) x.lineTo(X(p[i][0]),Y(p[i][1])); x.closePath(); x.fill(); }
  // parking lots
  x.fillStyle='#d9dcd9'; for(const pk of W.parkings){ x.beginPath(); const p=pk.p; x.moveTo(X(p[0][0]),Y(p[0][1])); for(let i=1;i<p.length;i++) x.lineTo(X(p[i][0]),Y(p[i][1])); x.closePath(); x.fill(); }
  // waterways
  x.strokeStyle='#86b9e0'; x.lineWidth=1.4; x.lineCap='round'; for(const ww of W.waterways){ x.beginPath(); x.moveTo(X(ww.p[0][0]),Y(ww.p[0][1])); for(let i=1;i<ww.p.length;i++) x.lineTo(X(ww.p[i][0]),Y(ww.p[i][1])); x.stroke(); }
  // buildings
  const bcol={apartment:'#b7b1a6',house:'#cf9f7d',townhouse:'#cf9f7d',lowrise:'#c4c0b7',industrial:'#b8bdc0',retail:'#9fb8c3',commercial:'#9fb8c3',school:'#d7a6a6',kindergarten:'#e0b08a',hospital:'#dca79d',clinic:'#d6b0a8',parking:'#aab3bd',garage:'#c9c4bc',shed:'#d1ccc4',canopy:'#d1ccc4',sports:'#a8c1cf',church:'#dbb45d'};
  for(const b of W.buildings){ x.fillStyle=bcol[b.k]||'#c4c0b7'; x.beginPath(); const p=b.p; x.moveTo(X(p[0][0]),Y(p[0][1])); for(let i=1;i<p.length;i++) x.lineTo(X(p[i][0]),Y(p[i][1])); x.closePath(); x.fill(); x.strokeStyle='rgba(70,82,94,.32)'; x.lineWidth=0.45; x.stroke(); }
  // roads
  const drawRoadSet=(classes,style)=>{ for(const r of W.roads){ if(!classes.includes(r.c)) continue; x.beginPath(); const p=r.p; x.moveTo(X(p[0][0]),Y(p[0][1])); for(let i=1;i<p.length;i++) x.lineTo(X(p[i][0]),Y(p[i][1])); style(r,x); } };
  x.lineJoin='round'; x.lineCap='round';
  drawRoadSet(['path','track','construction'],(r,x)=>{ x.strokeStyle='#f4f4ec'; x.lineWidth=1.0; x.stroke(); });
  drawRoadSet(['footway','steps'],(r,x)=>{ x.strokeStyle='#fafbf5'; x.lineWidth=1.15; x.stroke(); });
  drawRoadSet(['cycleway'],(r,x)=>{ x.strokeStyle='#e8aaa8'; x.lineWidth=1.35; x.stroke(); });
  drawRoadSet(['pedestrian'],(r,x)=>{ x.strokeStyle='#f5f0e4'; x.lineWidth=3.2; x.stroke(); });
  drawRoadSet(['service','living_street'],(r,x)=>{ x.strokeStyle='#fafaf6'; x.lineWidth=1.9; x.stroke(); });
  for(const [cls,col,w] of [['residential','#ffffff',3.2],['unclassified','#ffffff',2.8],['tertiary','#f6d27c',4.3],['tertiary_link','#f6d27c',3.0],['secondary','#f4c25c',5.0],['secondary_link','#f4c25c',3.2],['primary','#f2ad4f',5.6],['primary_link','#f2ad4f',3.6],['trunk','#ee9f43',7.0],['trunk_link','#ee9f43',4.0]]){
    drawRoadSet([cls],(r,x)=>{ x.strokeStyle='rgba(120,106,85,.38)'; x.lineWidth=w+1.7; x.stroke(); });
    drawRoadSet([cls],(r,x)=>{ x.strokeStyle=col; x.lineWidth=w; x.stroke(); });
  }
  // street labels for big map (longest ways, max 2 per street)
  const byStreet=new Map(); for(const r of W.roads){ if(r.s<0||r.len<18) continue; if(!['trunk','primary','secondary','tertiary','residential','unclassified','pedestrian','living_street','service'].includes(r.c)) continue; let a=byStreet.get(r.s); if(!a){a=[];byStreet.set(r.s,a);} a.push(r); }
  for(const [si,arr] of byStreet){ arr.sort((a,b)=>b.len-a.len); const chosen=arr.slice(0, arr[0].len>600?2:1); for(const r of chosen){ if(r.len<34) continue; const mid=r.p[Math.floor(r.p.length/2)]; let ang=0; const i=Math.max(1,Math.floor(r.p.length/2)); const dx=r.p[i][0]-r.p[i-1][0], dz=r.p[i][1]-r.p[i-1][1]; ang=Math.atan2(dz,dx); if(ang>Math.PI/2||ang<-Math.PI/2) ang+=Math.PI; const nm=W.streets[si].n; if(!nm||nm.startsWith('МКАД,')) continue; MAPB.streets.push({name:nm,x:mid[0],z:mid[1],ang,len:r.len}); } }
  // hillshade overlay from the real SRTM elevation grid (makes hills, the lake hollow and the airfield plateau readable on the map)
  if(TERRAIN){
    try{
      const sw=720, sh=Math.round(sw*(EXT.maxZ-EXT.minZ)/(EXT.maxX-EXT.minX)); const sc=document.createElement('canvas'); sc.width=sw; sc.height=sh; const sx=sc.getContext('2d');
      const Lx=-0.55, Ly=0.62, Lz=-0.56; const img=sx.createImageData(sw,sh), d=img.data;
      for(let j=0;j<sh;j++) for(let i=0;i<sw;i++){
        const wx=EXT.minX+(i+0.5)/sw*(EXT.maxX-EXT.minX), wz=EXT.minZ+(j+0.5)/sh*(EXT.maxZ-EXT.minZ);
        const ddx=(terrainElev(wx+14,wz)-terrainElev(wx-14,wz))/28, ddz=(terrainElev(wx,wz+14)-terrainElev(wx,wz-14))/28;
        const inv=1/Math.hypot(ddx,1,ddz); let hs=(-ddx*Lx*inv)+(1*Ly*inv)+(-ddz*Lz*inv); hs=clamp((hs-0.36)/0.56,0,1);
        const k=(j*sw+i)*4; const a=Math.abs(hs-0.52)*2.3*0.72; const hi=hs>0.52;
        d[k]=hi?255:24; d[k+1]=hi?250:44; d[k+2]=hi?236:64; d[k+3]=Math.round(clamp(a,0,0.68)*255);
      }
      sx.putImageData(img,0,0); x.save(); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; x.drawImage(sc, X(EXT.minX), Y(EXT.minZ), (EXT.maxX-EXT.minX)*ppm, (EXT.maxZ-EXT.minZ)*ppm); x.restore();
    }catch(e){}
  }
}
function resizeBigMap(){
  const cv=$('bigmap'); if(!cv) return null; const wrap=$('map-wrap'); const r=wrap.getBoundingClientRect(); if(r.width<20||r.height<20) return null; const dpr=Math.min(2,window.devicePixelRatio||1); cv.width=Math.round(r.width*dpr); cv.height=Math.round(r.height*dpr); const fit=Math.min(r.width/(EXT.maxX-EXT.minX), r.height/(EXT.maxZ-EXT.minZ)); mapView.min=fit*0.92; mapView.max=fit*16; return {w:r.width,h:r.height,dpr,fit};
}
function fitBigMap(initial=true){
  const dims=resizeBigMap(); if(!dims) return;
  // show the whole village (all streets, the airfield, the lake, old Kopishche) with a small margin
  const whole=Math.min(dims.w/(EXT.maxX-EXT.minX), dims.h/(EXT.maxZ-EXT.minZ))*(initial?1.02:1.0);
  mapView.scale=Math.max(mapView.min, whole);
  mapView.cx=(EXT.minX+EXT.maxX)/2; mapView.cz=(EXT.minZ+EXT.maxZ)/2; clampMapCenter(); drawBigMap();
}
function openMapModal(fromPause=false){
  const html=`<div class="modal-head"><div><span class="eyebrow">КАРТА КОПИЩЕ · МАСШТАБ 1:1</span><h2 class="modal-title">Новая Боровая, частный сектор и улица Лопатина</h2><div class="modal-sub">Колесо мыши — масштаб · перетаскивание — сдвиг · наведите на значок, чтобы увидеть название</div></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div>
  <div class="map-wrap" id="map-wrap"><canvas id="bigmap"></canvas><div class="map-coords" id="map-coords">Наведите курсор на карту</div><div class="map-controls"><button id="map-zoomin" title="Приблизить">+</button><button id="map-zoomout" title="Отдалить">−</button><button id="map-fit" title="Показать всё">⤢</button><button id="map-center" title="К игроку">⌖</button></div><div class="map-legend"><span><i style="background:#f4c25c"></i>главные улицы</span><span><i style="background:#ffffff;border:1px solid #ccc"></i>улицы и дворы</span><span><i style="background:#b7b1a6"></i>дома</span><span><i style="background:#cf9f7d"></i>частный сектор</span><span><i style="background:#96c6e9"></i>вода</span><span><i style="background:#f6b642"></i>цель</span><span><i style="background:#ffe08a"></i>самолётик</span></div><div id="map-tooltip"></div></div>`;
  openGameModal(html,{kind:'map',size:'map-modal',dismissible:true,onClose:()=>{ ui.mapOpen=false; if(fromPause){ openPause(); } else if(ui.phase==='paused'){ resumeGame(); } else if(ui.phase==='playing'){ input.lastMouseMove=nowSec()-4; tryRequestLock(); } else { updateLockHint(); } },after:()=>{ setupBigMapEvents(); fitBigMap(true); requestAnimationFrame(()=>fitBigMap(true)); }});
  ui.mapOpen=true; ui.mapFromPause=fromPause;
}
function setupBigMapEvents(){
  const cv=$('bigmap'), wrap=$('map-wrap'); if(!cv) return;
  const pointers=new Map(); let pinch=null;
  const zoomAt=(px,py,factor)=>{ const dims=resizeBigMap(); if(!dims) return; const {w,h}=dims; const wx=mapView.cx+(px-w/2)/mapView.scale, wz=mapView.cz+(py-h/2)/mapView.scale; const ns=clamp(mapView.scale*factor, mapView.min, mapView.max); mapView.cx=wx-(px-w/2)/ns; mapView.cz=wz-(py-h/2)/ns; mapView.scale=ns; clampMapCenter(); drawBigMap(); };
  const startPinch=()=>{ const pts=[...pointers.values()]; if(pts.length<2){ pinch=null; return; } const r=cv.getBoundingClientRect(); const a=pts[0], b=pts[1]; const mx=(a.x+b.x)/2-r.left, my=(a.y+b.y)/2-r.top; pinch={dist:Math.max(10,Math.hypot(a.x-b.x,a.y-b.y)), scale:mapView.scale, mx, my, wx:mapView.cx+(mx-r.width/2)/mapView.scale, wz:mapView.cz+(my-r.height/2)/mapView.scale}; mapView.drag=null; };
  cv.addEventListener('wheel',(e)=>{ e.preventDefault(); const r=cv.getBoundingClientRect(); zoomAt(e.clientX-r.left,e.clientY-r.top, Math.exp(-e.deltaY*0.0013)); },{passive:false});
  cv.addEventListener('pointerdown',(e)=>{ e.preventDefault(); pointers.set(e.pointerId,{x:e.clientX,y:e.clientY}); try{ cv.setPointerCapture(e.pointerId); }catch(err){}
    if(pointers.size===1){ mapView.drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:mapView.cx,cz:mapView.cz,moved:false}; pinch=null; }
    else if(pointers.size===2){ startPinch(); }
  });
  cv.addEventListener('pointermove',(e)=>{ const r=cv.getBoundingClientRect(); const dims=resizeBigMap(); if(!dims) return; const {w,h}=dims;
    if(pointers.has(e.pointerId)) pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>=2 && pinch){ e.preventDefault(); const pts=[...pointers.values()]; const a=pts[0], b=pts[1]; const dist=Math.max(10,Math.hypot(a.x-b.x,a.y-b.y)); const mx=(a.x+b.x)/2-r.left, my=(a.y+b.y)/2-r.top; mapView.scale=clamp(pinch.scale*dist/pinch.dist, mapView.min, mapView.max); mapView.cx=pinch.wx-(mx-w/2)/mapView.scale; mapView.cz=pinch.wz-(my-h/2)/mapView.scale; clampMapCenter(); drawBigMap(); return; }
    if(mapView.drag && mapView.drag.id===e.pointerId){ const dx=e.clientX-mapView.drag.x, dy=e.clientY-mapView.drag.y; if(Math.abs(dx)+Math.abs(dy)>3) mapView.drag.moved=true; mapView.cx=mapView.drag.cx-dx/mapView.scale; mapView.cz=mapView.drag.cz-dy/mapView.scale; clampMapCenter(); drawBigMap(); return; }
    const px=e.clientX-r.left, py=e.clientY-r.top; const wx=mapView.cx+(px-w/2)/mapView.scale, wz=mapView.cz+(py-h/2)/mapView.scale; updateMapCoords(wx,wz); updateMapTooltip(px,py,wx,wz);
  });
  const endDrag=(e)=>{ pointers.delete(e.pointerId); pinch=null; if(pointers.size===1){ const p=[...pointers.entries()][0]; mapView.drag={id:p[0],x:p[1].x,y:p[1].y,cx:mapView.cx,cz:mapView.cz,moved:true}; } else if(pointers.size===0){ mapView.drag=null; } };
  cv.addEventListener('pointerup',endDrag); cv.addEventListener('pointercancel',endDrag); cv.addEventListener('pointerleave',()=>{ const t=$('map-tooltip'); if(t) t.style.display='none'; });
  cv.addEventListener('dblclick',(e)=>{ const r=cv.getBoundingClientRect(); zoomAt(e.clientX-r.left,e.clientY-r.top,1.7); });
  const zi=$('map-zoomin'), zo=$('map-zoomout'), mf=$('map-fit'), mc=$('map-center'); if(zi) zi.onclick=()=>{ const dims=resizeBigMap(); zoomAt(dims.w/2,dims.h/2,1.55); }; if(zo) zo.onclick=()=>{ const dims=resizeBigMap(); zoomAt(dims.w/2,dims.h/2,1/1.55); }; if(mf) mf.onclick=()=>fitBigMap(false); if(mc) mc.onclick=()=>{ const fx=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].x:player.x, fz=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].z:player.z; mapView.cx=fx; mapView.cz=fz; mapView.scale=Math.max(mapView.scale,resizeBigMap().fit*2.2); clampMapCenter(); drawBigMap(); };
  window.addEventListener('resize',()=>{ if(ui.mapOpen) fitBigMap(true); });
}
function clampMapCenter(){ mapView.cx=clamp(mapView.cx,EXT.minX+60,EXT.maxX-60); mapView.cz=clamp(mapView.cz,EXT.minZ+60,EXT.maxZ-60); }
function updateMapCoords(x,z){ const el=$('map-coords'); if(!el) return; const lon=W.meta.lon0+x/W.meta.mlon, lat=W.meta.lat0-z/W.meta.mlat; const alt=TERRAIN?` · ${Math.round(TERRAIN.datum+terrainElev(x,z))} м н.у.м.`:''; el.textContent=`${x>=0?'+':''}${Math.round(x)} м, ${z>=0?'+':''}${Math.round(z)} м${alt} · ${lat.toFixed(5)}° N, ${lon.toFixed(5)}° E`; }
function updateMapTooltip(px,py,wx,wz){
  const tip=$('map-tooltip'); if(!tip) return; let best=null, bd=18/mapView.scale+12;
  for(const p of W.pois){ if(p.landmark !== 1 && p.cat==='art') continue; const d=Math.hypot(p.x-wx,p.z-wz); if(d<bd){ bd=d; best=p; } }
  if(!best){ tip.style.display='none'; return; }
  tip.style.display='block'; tip.style.left=Math.min(px+14, ($('bigmap').clientWidth-230))+'px'; tip.style.top=Math.max(8,py-10)+'px';
  tip.innerHTML=`<b>${escapeHtml(best.name)}</b><br><span style="color:#a9b8c9">${escapeHtml((CAT_META[best.cat]?.label||'Место')+(best.addr?' · '+best.addr:''))}</span>`;
}
function drawPoiIcon(ctx,x,y,p,big=false){
  const meta=CAT_META[p.cat]||{icon:'•'}; const isArt=!!p.art; const isLm=!!p.landmark&&!isArt; let col='#566879', glyph=meta.icon;
  if(isLm) { col='#3b2f16'; glyph='★'; } else if(isArt){ col='#7c4fa3'; glyph='✦'; } else if(p.cat==='cafe'){ col='#7a5438'; glyph='☕'; } else if(p.cat==='shop'){ col='#2e7a61'; glyph='С'; } else if(p.cat==='pharmacy'||p.cat==='clinic'){ col='#2e9270'; glyph='+'; } else if(p.cat==='bank'){ col='#345e93'; glyph='Б'; } else if(p.cat==='post'){ col='#3f78b8'; glyph='✉'; } else if(p.cat==='sport'){ col='#3a7398'; glyph='▲'; } else if(p.cat==='art'){ col='#7c4fa3'; glyph='✦'; } else if(p.cat==='school'){ col='#a3703c'; glyph='Ш'; } else if(p.cat==='kindergarten'){ col='#d2864a'; glyph='Д'; } else if(p.cat==='service'){ col='#667482'; glyph='•'; }
  const r=isLm?11.5:(isArt?8.2:6.8); ctx.save(); ctx.beginPath(); ctx.arc(x,y,r,0,TAU); ctx.fillStyle=isLm?'#f6b642':col; ctx.fill(); ctx.lineWidth=isLm?2.2:1.5; ctx.strokeStyle=isLm?'#fff6e0':'rgba(255,255,255,.92)'; ctx.stroke();
  ctx.fillStyle=isLm?'#2a1c00':'#ffffff'; ctx.font=`800 ${isLm?12:(isArt?10:9)}px Manrope, Arial`; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(glyph,x,y+0.5); ctx.restore();
}
function drawTargetMarker(ctx,x,y,scale=1,label=''){ const t=performance.now()/1000; const r=12*scale+Math.sin(t*3.2)*2*scale; ctx.save(); ctx.beginPath(); ctx.arc(x,y,r,0,TAU); ctx.fillStyle='rgba(246,182,66,.25)'; ctx.fill(); ctx.lineWidth=2.4*scale; ctx.strokeStyle='#f6b642'; ctx.stroke(); ctx.beginPath(); ctx.arc(x,y,4.2*scale,0,TAU); ctx.fillStyle='#ffd36a'; ctx.fill(); ctx.restore(); }
function drawBigMap(){
  const cv=$('bigmap'); if(!cv||!MAPB.canvas) return; const rect=cv.getBoundingClientRect(); const dpr=Math.min(2,window.devicePixelRatio||1); const w=rect.width,h=rect.height; if(w<10||h<10) return; if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){ cv.width=Math.round(w*dpr); cv.height=Math.round(h*dpr); }
  const ctx=cv.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  const s=mapView.scale, cx=mapView.cx, cz=mapView.cz; const S=(x,z)=>[(x-cx)*s+w/2,(z-cz)*s+h/2];
  const k=s/MAPB.ppm; const [ox,oy]=S(EXT.minX,EXT.minZ); ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high'; ctx.drawImage(MAPB.canvas,ox,oy,MAPB.w*k,MAPB.h*k);
  const vx0=cx-w/2/s, vx1=cx+w/2/s, vz0=cz-h/2/s, vz1=cz+h/2/s;
  // street names
  if(s>0.17){
    ctx.save(); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
    const fs=clamp(10+s*7,10,15); for(const l of MAPB.streets){ if(l.x<vx0-100||l.x>vx1+100||l.z<vz0-100||l.z>vz1+100) continue; const [x,y]=S(l.x,l.z); if(x<-80||x>w+80||y<-40||y>h+40) continue; ctx.save(); ctx.translate(x,y); ctx.rotate(l.ang); ctx.font=`700 ${fs}px Manrope, Arial`; ctx.strokeStyle='rgba(255,255,255,.92)'; ctx.lineWidth=4; ctx.strokeText(l.name,0,0); ctx.fillStyle='#3b4a59'; ctx.fillText(l.name,0,0); ctx.restore(); }
    ctx.restore();
  }
  // quarter labels
  ctx.save(); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='800 13px Unbounded, Manrope, Arial'; ctx.fillStyle='rgba(69,86,102,.62)';
  for(const q of W.quarters){ const [x,y]=S(q.x,q.z); if(x<-150||x>w+150||y<-30||y>h+30) continue; const txt=(q.kind==='district'?'НОВАЯ БОРОВАЯ':q.n.toUpperCase()).split('').join(' '); ctx.strokeStyle='rgba(255,255,255,.72)'; ctx.lineWidth=4; ctx.strokeText(txt,x,y); ctx.fillText(txt,x,y); }
  ctx.restore();
  // house numbers when zoomed
  if(s>0.55){ ctx.save(); ctx.textAlign='center'; ctx.textBaseline='middle'; const fs=clamp(8+s*3.2,8,15); ctx.font=`800 ${fs}px Manrope, Arial`; let n=0; for(const b of W.buildings){ if(!b.house||b.h<5) continue; if(b.c[0]<vx0||b.c[0]>vx1||b.c[1]<vz0||b.c[1]>vz1) continue; const [x,y]=S(b.c[0],b.c[1]); if(x<0||x>w||y<0||y>h) continue; ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.lineWidth=2.8; ctx.strokeText(b.house,x,y); ctx.fillStyle='#33424f'; ctx.fillText(b.house,x,y); if(++n>520) break; } ctx.restore(); }
  // POIs
  ctx.save(); const target=activeTargetPoi(); const lm=[], others=[];
  for(const p of W.pois){ if(p.landmark) lm.push(p); else others.push(p); }
  for(const p of others){ if(p.x<vx0-30||p.x>vx1+30||p.z<vz0-30||p.z>vz1+30) continue; const [x,y]=S(p.x,p.z); if(x<0||x>w||y<0||y>h) continue; if(s>0.38) drawPoiIcon(ctx,x,y,p);
    if(s>0.95 && p.prio>=7 && p.name.length<26 && !(target && (p.id===target.id||p.mid===target.mid))){ ctx.save(); ctx.font='700 10.5px Manrope, Arial'; ctx.textAlign='center'; ctx.textBaseline='top'; const tw=ctx.measureText(p.name).width; const ty=y+10; if(x-tw/2>0&&x+tw/2<w&&ty+14<h){ ctx.fillStyle='rgba(8,13,21,.8)'; ctx.beginPath(); ctx.roundRect(x-tw/2-5,ty-1,tw+10,15,5); ctx.fill(); ctx.fillStyle='#eaf1f7'; ctx.fillText(p.name,x,ty+1); } ctx.restore(); }
  }
  // landmark icons first, then non-overlapping labels (the active mission target always gets a label on top)
  const labelBoxes=[]; const lmDraw=[];
  for(const p of lm){ const [x,y]=S(p.x,p.z); if(x<-30||x>w+30||y<-30||y>h+30) continue; drawPoiIcon(ctx,x,y,p); lmDraw.push({p,x,y,t:target&&(p.id===target.id||(p.mid&&p.mid===target.mid))}); }
  const drawLmLabel=(o)=>{ const {p,x,y,t}=o; ctx.save(); ctx.font='800 11px Manrope, Arial'; ctx.textAlign='center'; ctx.textBaseline='top'; const tw=ctx.measureText(p.name).width; const ty=y+14; const lx=clamp(x,tw/2+8,w-tw/2-8); const box={x:lx-tw/2-6,y:ty-2,w:tw+12,h:18}; if(!t && labelBoxes.some(b=>!(box.x+box.w<b.x-3||box.x>b.x+b.w+3||box.y+box.h<b.y-2||box.y>b.y+b.h+2))){ ctx.restore(); return; } labelBoxes.push(box); ctx.fillStyle=t?'rgba(120,82,8,.95)':'rgba(8,13,21,.82)'; ctx.beginPath(); ctx.roundRect(box.x,box.y,box.w,box.h,6); ctx.fill(); if(t){ ctx.strokeStyle='#ffd36a'; ctx.lineWidth=1.2; ctx.stroke(); } ctx.fillStyle='#fff'; ctx.fillText(p.name,lx,ty+1); ctx.restore(); };
  for(const o of lmDraw){ if(!o.t && s>0.17 && (!o.p.art || s>0.5)) drawLmLabel(o); }
  for(const o of lmDraw){ if(o.t) drawLmLabel(o); }
  ctx.restore();
  // collectibles
  for(let i=0;i<W.collectibles.length;i++){ const c=W.collectibles[i]; const [x,y]=S(c.x,c.z); if(x<0||x>w||y<0||y>h) continue; ctx.save(); if(state.collected.has(i)){ ctx.globalAlpha=.45; ctx.fillStyle='#8a97a6'; ctx.beginPath(); ctx.arc(x,y,4,0,TAU); ctx.fill(); } else { ctx.translate(x,y); ctx.rotate(-0.5); ctx.fillStyle='#ffd45c'; ctx.strokeStyle='#4b3500'; ctx.lineWidth=1.4; ctx.beginPath(); ctx.moveTo(9,0); ctx.lineTo(-7,-6); ctx.lineTo(-3,0); ctx.lineTo(-7,6); ctx.closePath(); ctx.fill(); ctx.stroke(); } ctx.restore(); }
  // traffic cars (dynamic dots)
  if(s>0.32){ for(const c of fleet){ if(c.x<vx0||c.x>vx1||c.z<vz0||c.z>vz1) continue; const [x,y]=S(c.x,c.z); ctx.fillStyle=c.type==='player'?'#f6b642':'rgba(40,52,64,.72)'; ctx.beginPath(); ctx.arc(x,y,c.type==='player'?4.2:2.6,0,TAU); ctx.fill(); } }
  // target & route
  const fx = ui.phase==='playing' ? (player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].x:player.x) : SPAWN.x; const fz = ui.phase==='playing' ? (player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].z:player.z) : SPAWN.z;
  const [px,py]=S(fx,fz);
  if(target){ const [tx,ty]=S(target.x,target.z); ctx.save(); ctx.setLineDash([7,6]); ctx.lineWidth=2.2; ctx.strokeStyle='rgba(246,182,66,.8)'; ctx.beginPath(); ctx.moveTo(px,py); ctx.lineTo(tx,ty); ctx.stroke(); ctx.restore(); drawTargetMarker(ctx,tx,ty,1); }
  // player arrow
  const fAngle = player.inCar&&fleet[player.carIdx] ? Math.atan2(Math.cos(fleet[player.carIdx].angle), Math.sin(fleet[player.carIdx].angle)) : Math.atan2(Math.sin(player.rot), -Math.cos(player.rot));
  // For humanoid facing vector (sin rot, cos rot): north when rot=PI -> angle=atan2(0, -(-1)=1)=0. For car forward (cos a,-sin a): angle=atan2(cos a, sin a)
  ctx.save(); ctx.translate(px,py); ctx.rotate(fAngle); ctx.beginPath(); ctx.moveTo(0,-11); ctx.lineTo(7.5,8); ctx.lineTo(0,4.5); ctx.lineTo(-7.5,8); ctx.closePath(); ctx.fillStyle='#f6b642'; ctx.strokeStyle='#2a1c00'; ctx.lineWidth=2; ctx.fill(); ctx.stroke(); ctx.restore();
}
function drawMinimap(){
  const cv=$('minimap'); if(!cv||!MAPB.canvas) return; const ctx=cv.getContext('2d'); const Wc=440, Rm=112; ctx.clearRect(0,0,Wc,Wc); ctx.save(); ctx.beginPath(); ctx.arc(220,220,220,0,TAU); ctx.clip();
  const focusCar=player.inFlight?null:(player.inCar&&fleet[player.carIdx]?fleet[player.carIdx]:null); const fx=player.inFlight?flight.x:(focusCar?focusCar.x:player.x), fz=player.inFlight?flight.z:(focusCar?focusCar.z:player.z);
  const srcR=Rm*MAPB.ppm; const sx=(fx-Rm-EXT.minX)*MAPB.ppm, sy=(fz-Rm-EXT.minZ)*MAPB.ppm; ctx.imageSmoothingEnabled=true; ctx.drawImage(MAPB.canvas, sx,sy,srcR*2,srcR*2, 0,0,Wc,Wc);
  const ppm=Wc/(2*Rm); const P=(x,z)=>[(x-fx)*ppm+220,(z-fz)*ppm+220];
  // subtle center vignette
  const g=ctx.createRadialGradient(220,220,120,220,220,224); g.addColorStop(0,'rgba(6,10,16,0)'); g.addColorStop(1,'rgba(6,10,16,.42)'); ctx.fillStyle=g; ctx.fillRect(0,0,Wc,Wc);
  // POIs nearby
  const target=activeTargetPoi();
  for(const p of W.pois){ const dx=p.x-fx, dz=p.z-fz; if(Math.abs(dx)>Rm||Math.abs(dz)>Rm) continue; const [x,y]=P(p.x,p.z); if(!p.landmark && p.cat!=='art' && p.prio<7 && p.cat!=='clinic' && p.cat!=='school') continue; const isLm=!!p.landmark&&!p.art, isArt=!!p.art; ctx.beginPath(); ctx.arc(x,y,isLm?7.5:(isArt?5:4),0,TAU); ctx.fillStyle=isLm?'#f6b642':(isArt?'#8a5bb5':(p.cat==='cafe'?'#8b5d3a':(p.cat==='shop'?'#2e8a6c':(p.cat==='school'?'#c78345':'#526c86')))); ctx.fill(); ctx.lineWidth=2; ctx.strokeStyle='rgba(255,255,255,.92)'; ctx.stroke(); if(isLm){ ctx.fillStyle='#2a1c00'; ctx.font='800 9px Manrope, Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('★',x,y+0.5); } else if(isArt){ ctx.fillStyle='#fff'; ctx.font='800 7px Manrope, Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('✦',x,y+0.5); } }
  // collectibles nearby
  for(let i=0;i<W.collectibles.length;i++){ if(state.collected.has(i)) continue; const c=W.collectibles[i]; const dx=c.x-fx, dz=c.z-fz; if(Math.abs(dx)>Rm||Math.abs(dz)>Rm) continue; const [x,y]=P(c.x,c.z); ctx.save(); ctx.translate(x,y); ctx.rotate(-0.5); ctx.fillStyle='#ffe08a'; ctx.strokeStyle='#4a3500'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(8,0); ctx.lineTo(-6,-5.5); ctx.lineTo(-3,0); ctx.lineTo(-6,5.5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
  // target off-screen arrow / on-screen marker
  if(target){ const dx=target.x-fx, dz=target.z-fz; const d=Math.hypot(dx,dz); let x,y; if(d*ppm<185){ [x,y]=P(target.x,target.z); drawTargetMarker(ctx,x,y,1.25); } else { const k=190/Math.max(d*ppm,1); x=220+dx*ppm*k; y=220+dz*ppm*k; ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(dz,dx)); ctx.fillStyle='#f6b642'; ctx.strokeStyle='#2a1c00'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.moveTo(14,0); ctx.lineTo(-8,-8); ctx.lineTo(-3,0); ctx.lineTo(-8,8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); } }
  // player arrow at center
  if(focusCar){ ctx.save(); ctx.translate(220,220); ctx.rotate(Math.atan2(Math.cos(focusCar.angle), Math.sin(focusCar.angle))); ctx.fillStyle='#f6b642'; ctx.strokeStyle='#fff'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.moveTo(0,-15); ctx.lineTo(10,11); ctx.lineTo(0,6); ctx.lineTo(-10,11); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
  else { ctx.save(); ctx.translate(220,220); const fa = player.inFlight ? (flight.phase==='plane'?Math.atan2(Math.cos(flight.angle),Math.sin(flight.angle)):Math.atan2(flight.vx,-flight.vz)) : Math.atan2(Math.sin(player.rot), -Math.cos(player.rot)); ctx.rotate(fa); ctx.fillStyle=player.inFlight?'#7fe1ff':'#f6b642'; ctx.strokeStyle='#fff'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.moveTo(0,-15); ctx.lineTo(10,11); ctx.lineTo(0,6); ctx.lineTo(-10,11); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
  ctx.restore();
}

// ---------- address overlay & location chip ----------
const addrTagPool=new Map(); const addrTagActive=new Set();
function initAddressOverlay(){ const layer=$('addr-layer'); const rnd=mulberry32(808); for(let i=0;i<12;i++){ const el=document.createElement('div'); el.className='addr-tag'; el.style.display='none'; layer.appendChild(el); addrTagPool.set(i,el); } }
const _projV=new THREE.Vector3();
function updateAddressTags(){
  const layer=$('addr-layer'); if(!layer) return; if(ui.phase!=='playing' || isModalOpen() || document.hidden){ for(const el of addrTagPool.values()) el.style.display='none'; return; }
  if(player.inFlight){ for(const el of addrTagPool.values()) el.style.display='none'; return; }
  const fx=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].x:player.x, fz=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].z:player.z;
  const w=window.innerWidth,h=window.innerHeight; const cands=[];
  // nearby buildings with addresses (use bGrid from runtime? use nearbyBuildingsFast, max 42m might miss; widen)
  const near=[]; const BB=42; for(let gx=Math.floor((fx-95)/BB); gx<=Math.floor((fx+95)/BB); gx++) for(let gz=Math.floor((fz-95)/BB); gz<=Math.floor((fz+95)/BB); gz++){ const a=bGridFast.get(gx+','+gz); if(a) for(const i of a) near.push(i); }
  const uniq=new Set(near); const maxD=player.inCar?70:48;
  for(const i of uniq){ const b=W.buildings[i]; if(!b.s||!b.house||b.k==='shed'||b.k==='garage'||b.k==='canopy') continue; const d=Math.hypot(b.c[0]-fx,b.c[1]-fz); if(d>maxD||d<3) continue; cands.push([d,b]); }
  cands.sort((a,b)=>a[0]-b[0]); const lim=player.inCar?5:9;
  for(let k=0;k<addrTagPool.size;k++){
    const el=addrTagPool.get(k); const item=cands[k];
    if(!item){ if(el.style.display!=='none') el.style.display='none'; continue; }
    const [d,b]=item; const y=Math.min(1.5+b.f*1.6, b.h-0.5, 9.5);
    _projV.set(b.c[0],Math.max(1.8,y),b.c[1]).project(camera);
    if(_projV.z>1||_projV.z<-1||Math.abs(_projV.x)>1.02||Math.abs(_projV.y)>1.04){ el.style.display='none'; continue; }
    const sx=(_projV.x*0.5+0.5)*w, sy=(-_projV.y*0.5+0.5)*h; const distCam=camera.position.distanceTo(_projV.set(b.c[0],1.6,b.c[1]));
    const op=clamp(1-(d-6)/maxD,0.28,1)*(player.inCar?0.9:1);
    const key=b.id; if(el._bid!==key){ el._bid=key; el.innerHTML=`${escapeHtml(b.house)}<small>${escapeHtml(b.street)}</small>`; }
    el.style.display='block'; el.style.transform=`translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0) translate(-50%,-50%)`; el.style.opacity=op.toFixed(2);
  }
}
function updateLocationChip(){
  if(player.inFlight){ const el=$('location-text'); if(el) el.textContent = flight.phase==='plane' ? 'Небо над Копищем · самолёт' : 'Небо над Копищем · парашют'; return; }
  const tx=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].x:player.x, tz=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].z:player.z;
  let text='Копище · Новая Боровая'; let bestB=-1,bd=32;
  for(const i of nearbyBuildingsFast(tx,tz,45)){ const b=W.buildings[i]; if(!b.addr||b.k==='shed'||b.k==='canopy') continue; const d=Math.hypot(b.c[0]-tx,b.c[1]-tz); if(d<bd){bd=d;bestB=i;} }
  if(bestB>=0){ const b=W.buildings[bestB]; text=`Копище · ${b.addr}`; }
  else { const rd=nearestRoadInfo(tx,tz,45,r=>r.s>=0&&['secondary','tertiary','residential','unclassified','pedestrian','service','footway'].includes(r.c)); if(rd && rd.name) text=`Копище · ${rd.name}`; }
  if(TERRAIN) text+=` · ${Math.round(TERRAIN.datum+terrainElev(tx,tz))} м`;
  const el=$('location-text'); if(el && el.textContent!==text) el.textContent=text;
}
function updateLockHint(){
  const el=$('lock-hint'); if(!el) return; const show=ui.phase==='playing' && !ui.touch && !ui.pointerLocked && !isModalOpen() && !NOLOCK; el.classList.toggle('hidden',!show);
}

// ---------- input setup ----------
function setupInput(){
  const isTyping=e=>{ const t=e.target; return t && (t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable); };
  window.addEventListener('keydown',(e)=>{ if(isTyping(e)) return; const c=e.code;
    if(c==='Escape'){ if(isModalOpen()){ if(ui.modalOpts?.dismissible!==false) closeModal(); } else if(ui.phase==='playing'){ openPause(); } else if(ui.phase==='paused'){ resumeGame(); } e.preventDefault(); return; }
    if(c==='KeyM'){ if(isModalOpen() && ui.modalKind==='map'){ closeModal(); } else if(ui.phase==='playing'){ openMapModal(false); } else if(ui.phase==='menu'){ openMapModal(false); } e.preventDefault(); return; }
    if(isModalOpen()) return;
    if(ui.phase==='menu' && (c==='Enter'||c==='NumpadEnter')){ beginPlaying(); return; }
    if(ui.phase!=='playing') return;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(c)) e.preventDefault();
    if(!input.keys[c]) input.pressed[c]=true; input.keys[c]=true;
    if(c==='KeyE'){ triggerInteract(); }
    else if(c==='KeyF'){ triggerCarToggle(); }
    else if(c==='KeyH'){ horn(); }
    else if(c==='KeyV'){ toggleView(); }
    else if(c==='KeyP'){ openPause(); }
  });
  window.addEventListener('keyup',(e)=>{ input.keys[e.code]=false; input.pressed[e.code]=false; });
  // mouse / pointer lock
  canvas.addEventListener('mousedown',(e)=>{ if(ui.phase!=='playing'||isModalOpen()) return; if(!ui.pointerLocked && !ui.touch){ input.dragging=true; input.dragX=e.clientX; input.dragY=e.clientY; tryRequestLock(); } });
  window.addEventListener('mouseup',()=>{ input.dragging=false; });
  const applyLook=(dx,dy,sens)=>{ if(ui.phase!=='playing'||isModalOpen()||player.inFlight) return; if(player.inCar){ input.lastMouseMove=nowSec(); return; } // camera never leaves the car / cockpit
    if(ui.viewMode===1){ cam.yaw-=dx*sens; cam.pitch=clamp(cam.pitch+dy*sens*0.9,-1.1,1.1); input.lastMouseMove=nowSec(); return; }
    if(!player.moving){ cam.yaw-=dx*sens; input.lastMouseMove=nowSec(); }
    cam.pitch=clamp(cam.pitch+dy*sens*0.9,-0.12,1.15); // when walking in third person the camera stays behind the back
  };
  window.addEventListener('mousemove',(e)=>{ if(ui.phase!=='playing'||isModalOpen()) return; if(ui.pointerLocked){ applyLook(e.movementX||0,e.movementY||0,0.0022); } else if(input.dragging && !ui.touch){ const dx=e.clientX-input.dragX, dy=e.clientY-input.dragY; input.dragX=e.clientX; input.dragY=e.clientY; if(dx||dy) applyLook(dx,dy,0.0048); } });
  canvas.addEventListener('wheel',(e)=>{ if(ui.phase!=='playing'||isModalOpen()) return; e.preventDefault(); if(ui.viewMode===1 && !player.inCar) return; const delta=e.deltaY>0?0.6:-0.6; if(player.inCar) cam.targetDist=clamp(cam.targetDist+delta*1.2, 6.2, 15.5); else { cam.targetDist=clamp(cam.targetDist+delta, 2.6, 12.5); input.lastMouseMove=nowSec(); } },{passive:false});
  document.addEventListener('pointerlockchange',()=>{ const was=ui.pointerLocked; ui.pointerLocked=(document.pointerLockElement===canvas); updateLockHint();
    if(was && !ui.pointerLocked){ if(ui.expectUnlock){ ui.expectUnlock=false; } else if(ui.phase==='playing' && !isModalOpen() && !ui.touch && !NOLOCK){ openPause(); } }
  });
  document.addEventListener('pointerlockerror',()=>{ ui.pointerLocked=false; updateLockHint(); });
  canvas.addEventListener('click',()=>{ if(ui.phase==='playing' && !isModalOpen() && !ui.pointerLocked && !ui.touch && !NOLOCK) tryRequestLock(); });
  // touch controls
  setupTouch();
  window.addEventListener('resize',()=>{ if(!renderer) return; renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, ui.touch?1.35:1.75)); renderer.setSize(window.innerWidth,window.innerHeight,false); camera.aspect=window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); });
  document.addEventListener('visibilitychange',()=>{ if(document.hidden){ saveGame(); for(const k in input.keys) input.keys[k]=false; } });
  window.addEventListener('pagehide',()=>saveGame());
  window.addEventListener('beforeunload',()=>saveGame());
}
function tryRequestLock(){
  if(NOLOCK||ui.touch||ui.phase!=='playing'||isModalOpen()) return; if(document.pointerLockElement===canvas) return;
  try{ const p=canvas.requestPointerLock(); if(p&&p.catch) p.catch(()=>{}); }catch(e){}
  updateLockHint();
}
function setupTouch(){
  if(!ui.touch) return; const zone=$('stick-zone'), base=$('stick-base'), knob=$('stick-knob'); if(!zone) return; let stickId=null;
  const setStick=(e)=>{ const r=base.getBoundingClientRect(); const cx=r.left+r.width/2, cy=r.top+r.height/2; let dx=e.clientX-cx, dy=e.clientY-cy; const max=r.width*0.36; const len=Math.hypot(dx,dy); if(len>max){ dx=dx/len*max; dy=dy/len*max; } input.stickX=dx/max; input.stickY=dy/max; input.stickActive=true; if(knob) knob.style.transform=`translate(${dx}px,${dy}px)`; };
  zone.addEventListener('pointerdown',(e)=>{ e.preventDefault(); stickId=e.pointerId; try{ zone.setPointerCapture(e.pointerId); }catch(err){} setStick(e); });
  zone.addEventListener('pointermove',(e)=>{ if(e.pointerId===stickId){ e.preventDefault(); setStick(e); } });
  const endStick=(e)=>{ if(e.pointerId===stickId){ stickId=null; input.stickX=0; input.stickY=0; input.stickActive=false; if(knob) knob.style.transform='translate(0,0)'; } };
  zone.addEventListener('pointerup',endStick); zone.addEventListener('pointercancel',endStick);
  // camera drag on canvas
  let camId=null, lx=0, ly=0;
  canvas.addEventListener('pointerdown',(e)=>{ if(e.pointerType!=='touch'||ui.phase!=='playing'||isModalOpen()) return; camId=e.pointerId; lx=e.clientX; ly=e.clientY; try{ canvas.setPointerCapture(e.pointerId); }catch(err){} });
  canvas.addEventListener('pointermove',(e)=>{ if(e.pointerId!==camId) return; const dx=e.clientX-lx, dy=e.clientY-ly; lx=e.clientX; ly=e.clientY; if(player.inCar||player.inFlight) return; if(ui.viewMode===1){ cam.yaw-=dx*0.0065; cam.pitch=clamp(cam.pitch+dy*0.0045,-1.1,1.1); } else { if(!player.moving) cam.yaw-=dx*0.0065; cam.pitch=clamp(cam.pitch+dy*0.0045,-0.1,1.1); } input.lastMouseMove=nowSec(); });
  const endCam=(e)=>{ if(e.pointerId===camId) camId=null; }; canvas.addEventListener('pointerup',endCam); canvas.addEventListener('pointercancel',endCam);
  const bind=(id,down,up)=>{ const el=$(id); if(!el) return; el.addEventListener('pointerdown',(e)=>{ e.preventDefault(); e.stopPropagation(); try{ el.setPointerCapture(e.pointerId); }catch(err){} down&&down(e); }); const end=(e)=>{ e.preventDefault(); up&&up(e); }; el.addEventListener('pointerup',end); el.addEventListener('pointercancel',end); el.addEventListener('pointerleave',(e)=>{ if(e.buttons===0) up&&up(e); }); };
  bind('tb-e',()=>triggerInteract()); bind('tb-f',()=>triggerCarToggle());
  bind('tb-jump',()=>{ if(player.inCar) input.brakeTouch=true; else input.pressed.Space=true; },()=>{ input.brakeTouch=false; });
  bind('tb-sprint',()=>{ input.sprintTouch=true; },()=>{ input.sprintTouch=false; });
  // prevent context menu / gestures over controls
  document.addEventListener('contextmenu',(e)=>{ if(ui.touch) e.preventDefault(); });
  document.addEventListener('gesturestart',(e)=>e.preventDefault());
}

// ---------- fullscreen mode (desktop browsers, Android Chrome, iPad; iPhone Safari uses Add to Home Screen) ----------
function fsElement(){ return document.fullscreenElement||document.webkitFullscreenElement||document.msFullscreenElement||null; }
function fullscreenApi(){
  const el=document.documentElement;
  const req=el.requestFullscreen||el.webkitRequestFullscreen||el.msRequestFullscreen;
  const exit=document.exitFullscreen||document.webkitExitFullscreen||document.msExitFullscreen;
  return {req, exit, el};
}
function fullscreenSupported(){ const a=fullscreenApi(); return !!(a.req&&a.exit); }
function toggleFullscreen(){
  const a=fullscreenApi();
  if(!a.req){ showToast('Полноэкранный режим недоступен в этом браузере. На iPhone добавьте игру на экран «Домой» — она откроется без панелей браузера.','',3800); return; }
  try{
    if(fsElement()){ const p=a.exit.call(document); if(p&&p.catch) p.catch(()=>{}); }
    else { const p=a.req.call(a.el); if(p&&p.catch) p.catch(()=>showToast('Не удалось включить полноэкранный режим','',2200)); }
  }catch(e){}
}
function updateFullscreenUI(){
  const on=!!fsElement(); document.body.classList.toggle('is-fullscreen',on);
  document.querySelectorAll('.js-fullscreen').forEach(b=>{
    b.classList.toggle('is-on',on); b.setAttribute('aria-pressed',on?'true':'false');
    const lab=b.querySelector('.fs-label'); if(lab) lab.textContent=on?'Свернуть экран':'Полный экран';
    b.title=on?'Выйти из полноэкранного режима':'Полноэкранный режим';
  });
  if(on && ui.phase==='playing' && !isModalOpen() && !ui.touch) tryRequestLock();
}
function setupFullscreen(){
  if(!fullscreenSupported()){ document.body.classList.add('no-fullscreen'); }
  document.addEventListener('fullscreenchange',updateFullscreenUI); document.addEventListener('webkitfullscreenchange',updateFullscreenUI);
  document.querySelectorAll('.js-fullscreen').forEach(b=>{ if(b.dataset.fsBound) return; b.dataset.fsBound='1'; b.addEventListener('click',(e)=>{ e.preventDefault(); e.stopPropagation(); audioInit(); sfx('click'); toggleFullscreen(); }); });
  updateFullscreenUI();
}
// ---------- start screen / begin / pause button wiring ----------
function setupUI(){
  initAddressOverlay();
  $('btn-play').addEventListener('click',()=>{ sfx('click'); handlePlayClick(); });
  $('btn-start-map').addEventListener('click',()=>{ sfx('click'); openMapModal(false); });
  $('btn-start-help').addEventListener('click',()=>{ sfx('click'); openHelpModal(false); });
  $('btn-map-open').addEventListener('click',()=>{ if(ui.phase==='playing'){ openMapModal(false); } });
  $('btn-pause').addEventListener('click',()=>{ if(ui.phase==='playing') openPause(); });
  const bv=$('btn-view'); if(bv) bv.addEventListener('click',()=>{ if(ui.phase==='playing'&&!isModalOpen()) toggleView(); });
  setupFullscreen();
  const mt=$('mission-toggle'), mc=$('mission-card');
  const setMissionCollapsed=(c,persist=true)=>{ if(!mt||!mc) return; mc.classList.toggle('collapsed',c); mt.setAttribute('aria-expanded',String(!c)); mt.setAttribute('aria-label',c?'Развернуть задание':'Свернуть задание'); if(persist){ try{ localStorage.setItem('kopische-mission-collapsed',c?'1':'0'); }catch(e){} } };
  if(mt){ mt.addEventListener('click',(e)=>{ e.stopPropagation(); setMissionCollapsed(!mc.classList.contains('collapsed')); sfx('click'); }); try{ if(localStorage.getItem('kopische-mission-collapsed')==='1') setMissionCollapsed(true,false); }catch(e){} }
}
// ---------- character selection (first launch / pause menu) ----------
function handlePlayClick(){
  audioInit(); if(AUDIO.ctx && AUDIO.ctx.state==='suspended') AUDIO.ctx.resume().catch(()=>{});
  if(!state.gender){ openCharacterChooser(true); return; }
  beginPlaying();
}
// LEGO x Minecraft minifig avatars for the character chooser: strictly rectangular bricks (SVG <rect> only)
function characterAvatarSvg(kind){
  const female=kind==='f';
  const R=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const eyes=R(57,67,4,6,'#1d1a18')+R(79,67,4,6,'#1d1a18')+R(66,78,8,3,'#7c4436');
  const body=female
    ? R(50,108,14,36,'#333a4a')+R(76,108,14,36,'#333a4a')+R(47,142,20,8,'#202328')+R(73,142,20,8,'#202328')
      +R(40,92,10,34,'#d8506a')+R(90,92,10,34,'#d8506a')+R(39,124,12,10,'#e6b590')+R(89,124,12,10,'#e6b590')
      +R(46,86,48,46,'#d8506a')+R(52,92,36,26,'#e1687c')+R(66,96,8,16,'#f4f0e6')+R(46,82,48,9,'#f2b84b')
      +R(50,46,40,38,'#eec09a')+eyes
      +R(44,50,8,42,'#5a3d2b')+R(88,50,8,42,'#5a3d2b')+R(46,36,48,14,'#5a3d2b')+R(60,28,20,10,'#5a3d2b')
      +R(48,26,40,14,'#f3ede2')+R(50,18,36,9,'#f3ede2')+R(63,11,10,8,'#f3ede2')+R(60,54,20,8,'#f3ede2')
      +R(62,85,16,10,'#e6b590')
    : R(51,108,15,34,'#2b3442')+R(74,108,15,34,'#2b3442')+R(47,140,22,9,'#202328')+R(71,140,22,9,'#202328')
      +R(37,90,11,34,'#e26b36')+R(92,90,11,34,'#e26b36')+R(36,122,13,10,'#e2b28d')+R(91,122,13,10,'#e2b28d')
      +R(45,84,50,42,'#e26b36')+R(52,90,36,24,'#ef8a4c')+R(64,96,10,14,'#f4f0e6')+R(55,104,12,10,'#263241')
      +R(48,80,44,8,'#f1e6d2')
      +R(50,48,40,36,'#e6b48e')+eyes
      +R(46,46,48,10,'#4a3426')+R(46,38,48,14,'#f3b63f')+R(40,48,16,6,'#f3b63f')+R(63,27,14,11,'#fff5e0')
      +R(62,84,16,9,'#e2b28d');
  const shadow=R(24,155,92,8,'rgba(0,0,0,.32)');
  return `<svg viewBox="0 0 140 170" width="140" height="170" aria-hidden="true" shape-rendering="crispEdges">${shadow}${body}</svg>`;
}
function openCharacterChooser(first=false){
  const cur=state.gender;
  const html=`<div class="modal-head"><div><span class="eyebrow">${first?'ПЕРВЫЙ ЗАПУСК':'ПЕРСОНАЖ'}</span><h2 class="modal-title">${first?'Кто вы в Копище?':'Выберите персонажа'}</h2><div class="modal-sub">${first?'Выберите парня или девушку — внешность, одежда по сезону и причёска будут соответствующими. Позже персонажа можно сменить в меню.':'Вы можете сменить персонажа в любой момент — прогресс, деньги и миссии сохранятся.'}</div></div><button class="modal-close" data-close aria-label="Закрыть">×</button></div>
  <div class="modal-body"><div class="char-grid">
    <button class="char-card ${cur==='m'?'active':''}" data-gender="m" type="button"><div class="char-avatar">${characterAvatarSvg('m')}</div><div class="char-name">Парень</div><div class="char-desc">Тёплая куртка, кепка с помпоном, уверенный шаг. Классический герой Новой Боровой.</div><div class="char-pick">${cur==='m'?'Выбран':'Выбрать'}</div></button>
    <button class="char-card ${cur==='f'?'active':''}" data-gender="f" type="button"><div class="char-avatar">${characterAvatarSvg('f')}</div><div class="char-name">Девушка</div><div class="char-desc">Длинные волосы и хвостик, яркое пальто, белая шапочка. Исследуйте Копище с новым образом.</div><div class="char-pick">${cur==='f'?'Выбрана':'Выбрать'}</div></button>
  </div></div>`;
  openGameModal(html,{kind:'character',size:'wide',dismissible:true,onClose: first ? ()=>{} : ()=>openPause(),after:()=>{ document.querySelectorAll('[data-gender]').forEach(b=>b.addEventListener('click',()=>selectCharacter(b.dataset.gender,first))); }});
}
function selectCharacter(g,first=false){
  if(g!=='m'&&g!=='f') return; state.gender=g; applyGender(); saveGame(); sfx('ok');
  showToast(g==='f'?'Выбрана героиня: девушка в ярком пальто':'Выбран герой: парень в тёплой куртке','gold',2200);
  closeModal(true); ui.modal=null; ui.modalOpts=null; ui.modalKind='';
  if(first){ if(ui.phase==='menu') beginPlaying(); } else { if(ui.phase==='paused') openPause(); else { ui.phase='playing'; resumeGame(); } }
}

function beginPlaying(){
  if(ui.phase!=='menu') return; audioInit(); if(AUDIO.ctx && AUDIO.ctx.state==='suspended') AUDIO.ctx.resume().catch(()=>{}); ui.phase='playing'; ui.started=true; lastInteractAt=nowSec()-2;
  const ss=$('start-screen'); ss.classList.add('closing'); setTimeout(()=>ss.classList.add('hidden'),620); $('hud').classList.remove('hidden'); document.body.classList.add('playing');
  if(!state.started){ state.started=true; state.missionIdx=clamp(state.missionIdx,0,MISSIONS.length-1); state.stepIdx=0; if(state.finished){ state.missionIdx=MISSIONS.length; } }
  ui.viewMode=0; if(cockpitGroup) cockpitGroup.visible=false; const fh=$('flight-hud'); if(fh) fh.classList.add('hidden'); const spd=$('speedo'); if(spd) spd.classList.add('hidden');
  updateHUDStats(); updateMissionUI(); updateEnvironment(true); setPromptsDirty();
  const m=currentMission(); if(m && !state.finished) showToast(`Миссия ${state.missionIdx+1}: <b>${escapeHtml(m.title)}</b>`, 'gold', 3400);
  if(HOLIDAY.active){ setTimeout(()=>{ if(ui.phase==='playing') showToast(HOLIDAY.newYear?'🎄 С Новым годом! Ёлка на Главной площади, Вифлеемская звезда и Дед Мороз на санях уже ждут вас.':'🎄 С Рождеством! На Главной площади зажглась ёлка, в небе горит Вифлеемская звезда, а мимо пролетает Дед Мороз.','cyan',4600); }, 1200); }
  cam.yaw=0.24; cam.pitch=0.16; cam.targetDist=6.3; cam.curDist=6.6; cam.look.set(player.x,1.55,player.z); input.lastMouseMove=nowSec()-5;
  input.keys=Object.create(null); saveGame(); updateLockHint(); tryRequestLock();
  if(ui.touch) showToast('Джойстик слева — движение, свайп по экрану — камера. Кнопка 👁 меняет вид, ▾ сворачивает задание.','',3400);
}

// ---------- HUD live update ----------
function updateHUDLive(t){
  // mission distance
  const el=$('mission-dist'); const target=activeTargetPoi();
  if(el){ if(player.inFlight){ el.style.display='none'; } else { el.style.display=''; if(target){ const fx=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].x:player.x, fz=player.inCar&&fleet[player.carIdx]?fleet[player.carIdx].z:player.z; const txt=fmtDist(Math.hypot(target.x-fx,target.z-fz)); if(el.textContent!==txt) el.textContent=txt; } else { const s=currentStep(); if(s && s.type==='enterCar'){ if(el.textContent!=='Найдите авто') el.textContent='Найдите авто'; } } } }
  // speedometer
  if(player.inCar && fleet[player.carIdx]){ const c=fleet[player.carIdx]; const kmh=Math.round(Math.abs(c.speed)*3.6); const sv=$('speed-val'); if(sv.textContent!==String(kmh)) sv.textContent=String(kmh); $('speed-bar-fill').style.width=clamp(Math.abs(c.speed)/28.5*100,0,100).toFixed(0)+'%'; $('speed-gear').textContent=c.speed<-0.3?'R':(Math.abs(c.speed)<0.15?'P':'D'); const sc=$('speed-car'); if(sc.textContent!==c.model) sc.textContent=c.model; }
  // prompts & nearby every frame (cheap)
  scanNearby();
  // minimap at ~14 fps
  if(t-lastMiniUpdate>70){ lastMiniUpdate=t; drawMinimap(); if(t-lastAddrUpdate>150){ lastAddrUpdate=t; updateAddressTags(); } if(t-lastLocUpdate>450){ lastLocUpdate=t; updateLocationChip(); } }
  // periodic save
  if(t-lastSaveAt>8000) saveGame();
}

// ---------- debug / test API ----------
function exposeDebugApi(){
  window.__K = {
    W, state, player, cam, fleet, MISSIONS, colliders, ENV, camera, renderer, scene, mapView, input,
    terrain: { elev: terrainElev, raw: terrainRaw, datum: TERRAIN ? TERRAIN.datum : 0, info: TERRAIN ? { min:TERRAIN.min, max:TERRAIN.max, source:TERRAIN.source, url:TERRAIN.url, airfieldLevel:TERRAIN.airfieldLevel } : null },
    get phase(){ return ui.phase; }, get currentPOI(){ return currentPOI; }, get target(){ return activeTargetPoi(); }, get step(){ return currentStep(); }, get season(){ return seasonState; },
    now:()=>getMinskNow(), solar:()=>solarPosition(getMinskNow()),
    teleport(x,z,yaw=null){ player.x=x; player.z=z; player.y=0; player.vx=0; player.vz=0; resolveCircle(player,0.36); if(yaw!=null){ cam.yaw=yaw; } cam.look.set(player.x,1.55,player.z); },
    focusPoi(id){ const p=poiById(id); if(!p) return null; const base=(hashStr(id)%360)*DEG; let best=null; for(let k=0;k<16;k++){ const ang=base+k*0.39; for(const rr of [1.8,2.8,4.2,6.0,8.5]){ const t={x:p.x+Math.sin(ang)*rr,z:p.z+Math.cos(ang)*rr}; resolveCircle(t,0.4); const d=Math.hypot(t.x-p.x,t.z-p.z); if(d<(p.landmark?6.2:3.4) && isFreeSpot(t.x,t.z,0.25)){ best={x:t.x,z:t.z,ang,d}; break; } } if(best) break; } if(!best){ const t={x:p.x+0.9,z:p.z+0.9}; resolveCircle(t,0.4); best={x:t.x,z:t.z,ang:base,d:Math.hypot(t.x-p.x,t.z-p.z)}; } player.x=best.x; player.z=best.z; player.y=0; player.vx=0; player.vz=0; cam.yaw=best.ang; cam.pitch=0.18; cam.look.set(player.x,1.55,player.z); return {x:player.x,z:player.z,poi:p,dist:best.d}; },
    interact(){ if(currentPOI) interactWithPOI(currentPOI); },
    clickMain(){ const b=$('poi-main'); if(b) b.click(); return !!b; },
    closeModal(){ closeModal(); }, openMap(){ openMapModal(false); }, begin:beginPlaying, pause:openPause, resume:resumeGame, reset:resetGame, save:saveGame, flight, HOLIDAY, toggleView, jump:()=>jumpFromPlane(), startFlight:()=>startFlight(), ui,
    get holiday(){ return HOLIDAY_DECOR?{trees:HOLIDAY_DECOR.trees.length,santa:!!HOLIDAY_DECOR.santa,santaActive:!!(HOLIDAY_DECOR.santa&&HOLIDAY_DECOR.santa.active),lampSprites:HOLIDAY_DECOR.lampSprites.length,star:!!HOLIDAY_DECOR.starSprite}:null; },
    landNow(){ if(flight.active&&flight.phase==='chute'){ flight.y=0.1; } },
    probe(x,z){ const t={x,z}; resolveCircle(t,0.4); return {x:+t.x.toFixed(2),z:+t.z.toFixed(2),hit:Math.hypot(t.x-x,t.z-z)>0.03}; },
    waterAt(x,z){ return !!waterBodyAt(x,z); },
    waters(){ return getWaterBodies().map(w=>({y:+w.y.toFixed(2),bed:w.bed==null?null:+w.bed.toFixed(2),carve:w.carve,n:w.p.length})); },
    carAt(x,z,ang=0){ if(!fleetMeshes) return -1; const idx=addFleetCar({type:'parked',x,z,angle:ang,speed:0,steer:0,color:'#c9cdd1',model:'Городской кроссовер',name:'Автомобиль',occupied:false}); /* dynamic resize unsupported; only call before fleet meshes */ return idx; },
    stats(){ return {buildings:W.meta.counts, colliders:colliders.length, fleet:fleet.length, dynamicCars:fleet.filter(c=>c.type==='ai').length, npcs:npcs.length, collected:state.collected.size, missionIdx:state.missionIdx, stepIdx:state.stepIdx, money:state.money, season:seasonState, el:ENV.solar?.elDeg}; }
  };
}

// ---------- main loop & init ----------
let lastFrame=0, envTimer=0, firstFrame=true;
function frame(ts){
  requestAnimationFrame(frame);
  // Max step 0.1 s: on slow GPUs (10-20 fps) the game keeps real-time pacing instead of falling into slow motion;
  // all movement/camera/physics smoothing is exponential or sub-stepped, so larger steps stay stable.
  const t=performance.now(); let dt=(t-lastFrame)/1000; lastFrame=t; if(firstFrame){ dt=0.016; firstFrame=false; } dt=clamp(dt,0.001,0.1);
  if(ui.phase==='playing' && !isModalOpen()){
    if(player.inFlight){ updateFlight(dt); } else { updatePlayer(dt); if(player.inCar) updatePlayerCar(dt); updateCollectibles(); }
    updateAICars(dt); updateNPCs(dt); updateHUDLive(t);
  }
  updateCamera(dt);
  if(t-envTimer>240){ envTimer=t; updateEnvironment(); }
  updateClouds(dt); updateParticles(dt, seasonState, t/1000); animateWorldFX(dt, t/1000); updateHoliday(dt, t/1000); audioUpdate(dt);
  if(ui.mapOpen && t-lastBigMapDraw>120){ lastBigMapDraw=t; if(!mapView.drag) drawBigMap(); }
  for(const k in input.pressed) input.pressed[k]=false;
  // While a modal (map / pause / character chooser / help) is open, keep the last WebGL frame frozen:
  // this prevents flicker and backdrop-blur shimmer and saves battery on phones.
  if(!isModalOpen()) renderer.render(scene,camera);
}
async function initGame(){
  try{
    setLoading(3,'Инициализация 3D-движка'); await tick(25);
    initRenderer(); initTextures(); initSky();
    const now0=getMinskNow(); applySeason(now0.season,true); updateEnvironment(true);
    buildStaticWorld();
    setLoading(78,'Физика, коллизии и уличная мебель'); await tick(12);
    initColliders(); player.x=SPAWN.x; player.z=SPAWN.z; initPlayer(); initCockpit(); initParticles(); loadSave(); applyGender();
    { const tmp={x:player.x,z:player.z}; resolveCircle(tmp,0.4); player.x=tmp.x; player.z=tmp.z; if(!isFreeSpot(player.x,player.z,0.3)){ player.x=SPAWN.x; player.z=SPAWN.z; } }
    applySeason(seasonState,true);
    setLoading(84,'Автомобили, парковки и дорожное движение'); await tick(12);
    buildCarGeos(); generateParkedCars(); spawnAICars(); initFleetMeshes(); initFlightActors();
    setLoading(90,'Жители и карта'); await tick(12);
    buildNPCs(); initMapBase(); setupInput(); setupUI(); updateHUDStats(); updateMissionUI(); updateEnvironment(true); exposeDebugApi();
    // initialize menu camera & sky
    cam.menuT=15; updateCamera(0.016); updateEnvironment(true);
    setLoading(100,'Готово — добро пожаловать в Копище!'); await tick(220);
    ui.phase='menu'; $('loading').classList.add('done'); $('start-screen').classList.remove('hidden','closing'); $('hud').classList.add('hidden');
    updateLockHint(); lastFrame=performance.now(); firstFrame=true; requestAnimationFrame(frame);
  } catch(err){
    console.error('Init failed', err); const lt=$('load-text'); if(lt) lt.textContent='Ошибка загрузки: '+err.message; const tip=$('load-tip'); if(tip) tip.textContent='Проверьте поддержку WebGL2 в браузере и обновите страницу.'; window.__K_ERROR=String(err&&err.stack||err);
  }
}
window.addEventListener('DOMContentLoaded', initGame);
