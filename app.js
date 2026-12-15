// Lokale Benutzereinstellungen; das Demo-Konto hat keine Server-Anmeldung.
const userAccountStorageKey='roboplan-user-settings-v1';
const inputKeyboardSettingsStorageKey='roboplan-input-keyboard-settings-v1';
const userAccountDefaults={name:'Hans Admin',business:'Hof Grünpark',email:'',startPage:'home',reduceMotion:false,robotDisplay:'images',numpadOverlay:false,letterKeyboardOverlay:false,soundFeedback:true};
function readUserAccount(){
  try{
    const saved=JSON.parse(localStorage.getItem(userAccountStorageKey)||'{}')||{};
    const keyboard=JSON.parse(localStorage.getItem(inputKeyboardSettingsStorageKey)||'{}')||{};
    const merged={...saved,...keyboard};
    return {name:typeof saved.name==='string'&&saved.name.trim()?saved.name.trim().slice(0,80):userAccountDefaults.name,business:typeof saved.business==='string'?saved.business.slice(0,120):userAccountDefaults.business,email:typeof saved.email==='string'?saved.email.slice(0,160):'',startPage:['home','ackerschlagskarte','roboterverwaltung','auftragsverwaltung'].includes(saved.startPage)?saved.startPage:'home',reduceMotion:saved.reduceMotion===true,robotDisplay:['icons','images'].includes(saved.robotDisplay)?saved.robotDisplay:userAccountDefaults.robotDisplay,numpadOverlay:merged.numpadOverlay===true,letterKeyboardOverlay:merged.letterKeyboardOverlay===true,soundFeedback:saved.soundFeedback!==false};
  }catch{return {...userAccountDefaults};}
}
let userAccount=readUserAccount(),userDemoSignedOut=false;

// Kurze Bedien- und Fehlersignale. Der Sprachassistent verwendet weiterhin
// ausschließlich seine eigene Sprachwiedergabe und wird hier nicht verändert.
let roboplanAudioContext=null;
function playRoboplanTone(kind='confirm'){
  if(userAccount.soundFeedback===false)return;
  try{
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    if(!AudioContext)return;
    roboplanAudioContext??=new AudioContext();
    const emit=()=>{
      const now=roboplanAudioContext.currentTime,osc=roboplanAudioContext.createOscillator(),gain=roboplanAudioContext.createGain();
      const alert=kind==='alert';
      osc.type=alert?'square':'sine';osc.frequency.setValueAtTime(alert?520:660,now);if(alert)osc.frequency.setValueAtTime(420,now+.09);
      gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(alert?.13:.09,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+(alert?.18:.11));
      osc.connect(gain);gain.connect(roboplanAudioContext.destination);osc.start(now);osc.stop(now+(alert?.2:.13));
    };
    if(roboplanAudioContext.state==='suspended'){
      const resume=roboplanAudioContext.resume();
      if(resume?.catch)resume.catch(()=>{});
      emit();
    }else emit();
  }catch{}
}
function unlockRoboplanAudio(){
  if(userAccount.soundFeedback===false)return;
  try{
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    if(!AudioContext)return;
    roboplanAudioContext??=new AudioContext();
    if(roboplanAudioContext.state==='suspended')roboplanAudioContext.resume().catch(()=>{});
  }catch{}
}
document.addEventListener('pointerdown',unlockRoboplanAudio,{capture:true,passive:true});
window.roboplanPlayTone=playRoboplanTone;
const roboplanAlertSignatures=new Map();
let roboplanLastAlertTone=0;
function announceRobotAlertChange(id,alert){
  const signature=alert?`${alert.severity}:${alert.message}`:'ok',previous=roboplanAlertSignatures.get(id);
  roboplanAlertSignatures.set(id,signature);
  if(previous!==undefined&&previous!==signature&&alert&&(alert.severity==='error'||alert.severity==='warning')){
    const now=performance.now();
    if(now-roboplanLastAlertTone>300){roboplanLastAlertTone=now;playRoboplanTone('alert');}
  }
}
document.addEventListener('click',event=>{
  const control=event.target.closest?.('button,[role="button"]');
  if(!control||control.disabled||control.id==='voice-assistant')return;
  const label=(control.innerText||control.getAttribute('aria-label')||control.title||'').trim();
  if(/bestätig|speicher|anwenden|fertig|übernehmen|quittier|anlegen|zuweisen|auswählen|neu starten|wieder anmelden/i.test(label))playRoboplanTone('confirm');
},true);

// iPadOS kann beim Öffnen der Bildschirmtastatur den Visual-Viewport scrollen,
// obwohl die App selbst einen festen Layout-Viewport mit internen Scrollflächen
// verwendet. Dadurch würden sichtbare Buttons und ihre Hitboxen auseinanderlaufen.
(function stabilizeAppleVisualViewport(){
  const visual=window.visualViewport;
  let baseHeight=Math.max(window.innerHeight||0,visual?.height||0);
  let keyboardOpen=false;
  function update(){
    requestAnimationFrame(()=>{
      const height=Math.round(visual?.height||window.innerHeight||0);
      if(!height)return;
      const wasOpen=keyboardOpen;
      keyboardOpen=height<baseHeight-100;
      if(!keyboardOpen)baseHeight=Math.max(baseHeight,height);
      document.documentElement.style.setProperty('--roboplan-viewport-height',`${height}px`);
      document.body.classList.toggle('keyboard-viewport-open',keyboardOpen);
      document.documentElement.classList.toggle('keyboard-viewport-open',keyboardOpen);
      // Während die Tastatur sichtbar ist, darf iPadOS die Seite verschieben,
      // damit das fokussierte Feld erreichbar bleibt. Erst beim Schließen
      // wird der äußere Scroll wieder auf den festen App-Ursprung gesetzt.
      if(wasOpen&&!keyboardOpen&&(window.scrollX||window.scrollY||document.documentElement.scrollTop||document.body.scrollTop)){
        window.scrollTo(0,0);
        document.documentElement.scrollTop=0;
        document.body.scrollTop=0;
      }
      if(wasOpen&&!keyboardOpen){
        const appMain=document.querySelector('body>main');
        if(appMain){appMain.scrollTop=0;appMain.scrollLeft=0;}
      }
      window.dispatchEvent(new Event('roboplan-viewport-resize'));
    });
  }
  ['resize','orientationchange'].forEach(type=>window.addEventListener(type,update,{passive:true}));
  visual?.addEventListener('resize',update,{passive:true});
  visual?.addEventListener('scroll',update,{passive:true});
  document.addEventListener('focusin',()=>setTimeout(update,0),true);
  update();
})();

// Eingabefelder bekommen explizite Hinweise für iPadOS. Bei numerischen
// Feldern öffnet iOS damit die Zifferntastatur statt der normalen Tastatur.
// Die Größe der iPad-Tastatur selbst kann eine Web-App nicht vorgeben.
(function setupInputKeyboardHints(){
  function applyHints(root=document){
    root.querySelectorAll?.('input, textarea, select').forEach(element=>{
      if(element.matches('input[type="number"], input[data-input-mode="numeric"]')){
        const decimal=element.matches('[step]:not([step="1"])') || String(element.step||'')==='any';
        element.setAttribute('inputmode',decimal?'decimal':'numeric');
        element.setAttribute('enterkeyhint','done');
      }else if(element.matches('input[type="search"]')){
        element.setAttribute('enterkeyhint','search');
      }else if(element.matches('input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="url"]')){
        element.setAttribute('enterkeyhint',element.dataset.enterkeyhint||'done');
      }
    });
  }
  applyHints();
  new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
    if(node.nodeType===Node.ELEMENT_NODE)applyHints(node);
  }))).observe(document.body,{subtree:true,childList:true});
})();

function restoreNumpadInput(input){
  if(!input?.dataset.numpadOriginalType)return;
  const draft=String(input.value||'').trim().replace(',','.');
  const normalized=draft.endsWith('.')?draft.slice(0,-1):draft;
  input.type=input.dataset.numpadOriginalType;
  input.value=normalized;
  delete input.dataset.numpadOriginalType;
}
function confirmTaskWorkflowInput(input){
  const planner=input.closest?.('.planner-settings');
  if(planner){document.getElementById('planner-save-button')?.click();return true;}
  const edit=input.closest?.('#task-edit-panel');
  if(edit){edit.querySelector('button.primary')?.click();return true;}
  const assignment=input.closest?.('#task-assignment-panel');
  if(assignment){document.getElementById('task-assignment-save')?.click();return true;}
  return false;
}
function confirmKeyboardInput(input){
  if(!input)return;
  restoreNumpadInput(input);
  if(confirmTaskWorkflowInput(input))return;
  const form=input.form;
  if(form){
    if(typeof form.requestSubmit==='function'){form.requestSubmit();return;}
    const submitter=form.querySelector('button[type="submit"], input[type="submit"]');
    if(submitter){submitter.click();return;}
  }
  input.dispatchEvent(new Event('change',{bubbles:true}));
  input.blur();
}

// Enter bestätigt einzeilige Eingaben. Textareas bleiben mehrzeilig nutzbar.
// Optionales eigenes Numpad für iPadOS mit verbundenem Hardware-Handheld.
(function setupNumpadOverlay(){
  let activeInput=null;
  const overlay=document.createElement('section');
  overlay.id='numpad-overlay';
  overlay.className='numpad-overlay';
  overlay.hidden=true;
  overlay.setAttribute('aria-label','Ziffernblock');
  overlay.innerHTML='<div class="numpad-heading"><strong>Ziffernblock</strong><button type="button" class="numpad-close" aria-label="Ziffernblock schließen">×</button></div><div class="numpad-grid"><button type="button" data-numpad-key="7">7</button><button type="button" data-numpad-key="8">8</button><button type="button" data-numpad-key="9">9</button><button type="button" data-numpad-key="4">4</button><button type="button" data-numpad-key="5">5</button><button type="button" data-numpad-key="6">6</button><button type="button" data-numpad-key="1">1</button><button type="button" data-numpad-key="2">2</button><button type="button" data-numpad-key="3">3</button><button type="button" data-numpad-key="clear">C</button><button type="button" data-numpad-key="0">0</button><button type="button" data-numpad-key="decimal">,</button><button type="button" class="numpad-wide" data-numpad-key="backspace">⌫</button><button type="button" class="numpad-wide numpad-confirm" data-numpad-key="enter">Enter</button></div>';
  document.body.append(overlay);
  const isNumericInput=element=>element?.matches?.('input[type="number"], input[data-input-mode="numeric"]');
  function isEnabled(){
    if(userAccount.numpadOverlay)return true;
    try{return JSON.parse(localStorage.getItem(userAccountStorageKey)||'{}').numpadOverlay===true;}catch{return false;}
  }
  function show(input){
    if(!isEnabled()||!isNumericInput(input))return;
    activeInput=input;
    if(!input.dataset.numpadOriginalType){input.dataset.numpadOriginalType=input.type;input.type='text';}
    overlay.hidden=false;document.body.classList.add('numpad-open');
  }
  function hide(){const input=activeInput;restoreNumpadInput(input);activeInput=null;overlay.hidden=true;document.body.classList.remove('numpad-open');}
  function update(value){
    const input=activeInput;if(!input)return;
    input.value=value;
    if(!/[.,]/.test(value))input.dispatchEvent(new Event('input',{bubbles:true}));
    input.focus({preventScroll:true});
  }
  function press(key){
    const input=activeInput;if(!input)return;const value=String(input.value||'');
    if(key==='clear')return update('');
    if(key==='backspace')return update(value.slice(0,-1));
    if(key==='decimal'){if(!/[.,]/.test(value))update(value?`${value},`:',');return;}
    if(key==='enter'){confirmKeyboardInput(input);hide();return;}
    update(value==='0'?key:value+key);
  }
  overlay.addEventListener('pointerdown',event=>event.preventDefault());
  overlay.addEventListener('click',event=>{const key=event.target.closest('[data-numpad-key]')?.dataset.numpadKey;if(key)press(key);if(event.target.closest('.numpad-close'))hide();});
  document.addEventListener('focusin',event=>{if(isNumericInput(event.target))show(event.target);},true);
  document.addEventListener('focusout',event=>{if(event.target===activeInput)setTimeout(()=>{if(!overlay.matches(':hover')&&document.activeElement!==activeInput)hide();},0);},true);
  window.addEventListener('roboplan-numpad-preference-changed',()=>{if(!userAccount.numpadOverlay)hide();});
})();

// Optionale ROBOplan-QWERTZ-Tastatur für einzeilige Textfelder.
(function setupLetterKeyboardOverlay(){
  let activeInput=null,shift=false;
  const overlay=document.createElement('section');
  overlay.id='letter-keyboard-overlay';
  overlay.className='letter-keyboard-overlay';
  overlay.hidden=true;
  overlay.setAttribute('aria-label','ROBOplan-Tastatur');
  overlay.innerHTML='<div class="letter-keyboard-heading"><strong>ROBOplan-Tastatur</strong><button type="button" class="letter-keyboard-close" aria-label="Tastatur schließen">×</button></div><div class="letter-keyboard-rows"><div class="letter-keyboard-row"><button type="button" data-letter-key="q">q</button><button type="button" data-letter-key="w">w</button><button type="button" data-letter-key="e">e</button><button type="button" data-letter-key="r">r</button><button type="button" data-letter-key="t">t</button><button type="button" data-letter-key="z">z</button><button type="button" data-letter-key="u">u</button><button type="button" data-letter-key="i">i</button><button type="button" data-letter-key="o">o</button><button type="button" data-letter-key="p">p</button><button type="button" data-letter-key="ü">ü</button></div><div class="letter-keyboard-row"><button type="button" data-letter-key="a">a</button><button type="button" data-letter-key="s">s</button><button type="button" data-letter-key="d">d</button><button type="button" data-letter-key="f">f</button><button type="button" data-letter-key="g">g</button><button type="button" data-letter-key="h">h</button><button type="button" data-letter-key="j">j</button><button type="button" data-letter-key="k">k</button><button type="button" data-letter-key="l">l</button><button type="button" data-letter-key="ö">ö</button><button type="button" data-letter-key="ä">ä</button></div><div class="letter-keyboard-row"><button type="button" data-letter-key="y">y</button><button type="button" data-letter-key="x">x</button><button type="button" data-letter-key="c">c</button><button type="button" data-letter-key="v">v</button><button type="button" data-letter-key="b">b</button><button type="button" data-letter-key="n">n</button><button type="button" data-letter-key="m">m</button><button type="button" data-letter-key="ß">ß</button><button type="button" data-letter-key="-">-</button><button type="button" data-letter-key=".">.</button><button type="button" data-letter-key=",">,</button></div><div class="letter-keyboard-actions"><button type="button" class="letter-keyboard-shift" data-letter-key="shift">⇧</button><button type="button" class="letter-keyboard-space" data-letter-key="space">Leertaste</button><button type="button" data-letter-key="backspace">⌫</button><button type="button" class="letter-keyboard-enter" data-letter-key="enter">Enter</button></div></div>';
  document.body.append(overlay);
  const isTextInput=element=>element?.matches?.('input:not([type="number"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="date"]):not([type="time"]):not([type="file"]):not([type="button"]), textarea');
  function isEnabled(){
    if(userAccount.letterKeyboardOverlay)return true;
    try{return JSON.parse(localStorage.getItem(userAccountStorageKey)||'{}').letterKeyboardOverlay===true;}catch{return false;}
  }
  function show(input){if(!isEnabled()||!isTextInput(input))return;activeInput=input;overlay.hidden=false;document.body.classList.add('letter-keyboard-open');}
  function hide(){activeInput=null;overlay.hidden=true;document.body.classList.remove('letter-keyboard-open');shift=false;}
  function insert(text){
    const input=activeInput;if(!input)return;
    const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;
    input.setRangeText(text,start,end,'end');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.focus({preventScroll:true});
  }
  function press(key){
    if(key==='shift'){shift=!shift;overlay.classList.toggle('letter-keyboard-shift-active',shift);return;}
    if(key==='backspace'){const input=activeInput;if(!input)return;const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;if(start===end&&start>0)input.setSelectionRange(start-1,start);insert('');return;}
    if(key==='space')return insert(' ');
    if(key==='enter'){if(activeInput)confirmKeyboardInput(activeInput);hide();return;}
    insert(shift?key.toLocaleUpperCase('de-DE'):key);if(shift){shift=false;overlay.classList.remove('letter-keyboard-shift-active');}
  }
  overlay.addEventListener('pointerdown',event=>event.preventDefault());
  overlay.addEventListener('click',event=>{const key=event.target.closest('[data-letter-key]')?.dataset.letterKey;if(key)press(key);if(event.target.closest('.letter-keyboard-close'))hide();});
  document.addEventListener('focusin',event=>{if(isTextInput(event.target))show(event.target);},true);
  document.addEventListener('focusout',event=>{if(event.target===activeInput)setTimeout(()=>{if(!overlay.matches(':hover')&&document.activeElement!==activeInput)hide();},0);},true);
  window.addEventListener('roboplan-letter-keyboard-preference-changed',()=>{if(!userAccount.letterKeyboardOverlay)hide();});
})();

document.addEventListener('keydown',event=>{
  const input=event.target?.matches?.('input:not([type="number"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]), select')?event.target:null;
  if(!input||event.key!=='Enter'||event.isComposing)return;
  if(input.matches('select'))return; // Selects behalten ihre eigene Auswahl-Ebene.
  event.preventDefault();
  confirmKeyboardInput(input);
},true);
// Rollen und weitere Profile sind lokale Demo-Daten; aktuell ist Hans Admin angemeldet.
const managedUsersStorageKey='roboplan-managed-users-v1';
const currentManagedUserId='hans-admin';
const managedUserRoles={
  admin:{label:'Admin',access:'Alle Arbeitsbereiche und Benutzerrollen verwalten',permissions:['overview','robots','fields','createTasks','dispatch','manageUsers']},
  helper:{label:'Hilfsarbeiter',access:'Nur Übersicht und Roboter',permissions:['overview','robots']},
  office:{label:'Bürokraft',access:'Nur Aufgaben anlegen',permissions:['createTasks']},
  full:{label:'Vollbenutzer',access:'Alle Arbeitsbereiche, ohne Benutzerverwaltung',permissions:['overview','robots','fields','createTasks','dispatch']}
};
const defaultManagedUsers=[
  {id:'hans-admin',name:'Hans Admin',email:userAccount.email,role:'admin'},
  {id:'otto-hilfsarbeiter',name:'Otto Hilfsarbeiter',email:'',role:'helper'},
  {id:'frank-buerokraft',name:'Frank Bürokraft',email:'',role:'office'},
  {id:'anna-vollbenutzer',name:'Anna Vollbenutzer',email:'',role:'full'}
];
function readManagedUsers(){
  const users=new Map(defaultManagedUsers.map(user=>[user.id,{...user}]));
  try{
    const saved=JSON.parse(localStorage.getItem(managedUsersStorageKey)||'[]');
    if(Array.isArray(saved))saved.slice(0,100).forEach(user=>{
      if(!user||typeof user.id!=='string'||!(/^[a-z0-9-]{1,80}$/).test(user.id)||typeof user.name!=='string'||!user.name.trim()||!Object.hasOwn(managedUserRoles,user.role))return;
      users.set(user.id,{id:user.id,name:user.name.trim().slice(0,80),email:typeof user.email==='string'?user.email.slice(0,160):'',role:user.id===currentManagedUserId?'admin':user.role});
    });
  }catch{}
  return [...users.values()];
}
let managedUsers=readManagedUsers();
userAccount={...userAccount,name:managedUsers[0].name,email:managedUsers[0].email};

// Gemeinsame Kartendaten, Darstellung und Interaktionen.
const taskPriorities={immediate:{label:'Sofort',time:'So bald wie möglich'},week:{label:'Zeitnah',time:'Innerhalb einer Woche'},month:{label:'Geplant',time:'Innerhalb von vier Wochen'},flexible:{label:'Flexibel',time:'Ohne Zeitvorgabe'}};
function priorityBadge(task){const key=Object.hasOwn(taskPriorities,task.priority)?task.priority:'flexible';const p=taskPriorities[key];return `<span class="priority-badge priority-${key}" title="${p.time}"><i aria-hidden="true"></i>${p.label} · ${p.time}</span>`;}

// Gemeinsame Fahrzeugidentitäten für Übersicht, Flotte und Disposition.
const robotImages={
  agXeed:'assets/Roboter/AgXeed_Ag_Bot_T2_5_Series.webp',
  farmDroid:'assets/Roboter/FarmDroid_FD20.webp',
  johnDeere:'assets/Roboter/John_Deere_6R_215.png',
  claas:'assets/Roboter/CLAAS_ARION_640.png'
};
const fleetVehicles=[
  {id:1,name:'AgXeed AgBot T2 5 SERIES · 1',shortName:'AgBot · 1',type:'Geräteträger',mount:'Wechselbare Anbaugeräte',image:robotImages.agXeed},
  {id:2,name:'FarmDroid FD20 · 1',shortName:'FarmDroid · 1',type:'Hackroboter',fixed:'Hacke',mount:'Integrierte Hackeinheit',image:robotImages.farmDroid},
  {id:3,name:'FarmDroid FD20 · 2',shortName:'FarmDroid · 2',type:'Hackroboter',fixed:'Hacke',mount:'Integrierte Hackeinheit',image:robotImages.farmDroid},
  {id:4,name:'AgXeed AgBot T2 5 SERIES · 2',shortName:'AgBot · 2',type:'Geräteträger',mount:'Wechselbare Anbaugeräte',image:robotImages.agXeed},
  {id:5,name:'John Deere 6R 215',shortName:'JD 6R 215',type:'Autonomer Traktor',mount:'Wechselbare Anbaugeräte',image:robotImages.johnDeere},
  {id:6,name:'CLAAS ARION 640',shortName:'ARION 640',type:'Autonomer Traktor',mount:'Wechselbare Anbaugeräte',image:robotImages.claas}
];
function robotDisplayName(id){return fleetVehicles.find(r=>r.id===id)?.name||'Roboter '+id;}
function robotShortName(id){return fleetVehicles.find(r=>r.id===id)?.shortName||'Roboter '+id;}

const fields=[
  {
    "id": 1,
    "name": "Hinterm Haus",
    "crop": "Weizen",
    "area": "8,4 ha",
    "task": "Hacken",
    "note": "Bearbeitung läuft",
    "robots": [
      1,
      2
    ],
    "x": 160,
    "y": 185,
    "path": "M65 70Q145 35 245 65L255 245L165 280L60 250Z",
    "entry": [
      170,
      278
    ]
  },
  {
    "id": 2,
    "name": "Lerchenfeld",
    "crop": "Zuckerrüben",
    "area": "5,2 ha",
    "task": "Keine Behandlung",
    "note": "Aktuell kein Auftrag geplant",
    "robots": [],
    "x": 795,
    "y": 105,
    "path": "M580 55L970 55L985 118Q820 120 710 164L580 240Z",
    "entry": [
      710,
      164
    ]
  },
  {
    "id": 3,
    "name": "Ortberg",
    "crop": "Mais",
    "area": "6,8 ha",
    "task": "Keine Behandlung",
    "note": "Aktuell kein Auftrag geplant",
    "robots": [],
    "x": 790,
    "y": 395,
    "path": "M720 240Q840 195 980 205L975 585L670 540L535 410Q630 335 720 240Z",
    "entry": [
      680,
      268
    ]
  },
  {
    "id": 4,
    "name": "Bachwiese",
    "crop": "Weizen",
    "area": "4,6 ha",
    "task": "Hacken",
    "note": "Bearbeitung läuft",
    "robots": [
      3
    ],
    "x": 170,
    "y": 475,
    "path": "M55 365L185 390L342 477L265 615Q135 645 65 585Z",
    "entry": [
      342,
      477
    ]
  },
  {
    "id": 5,
    "name": "An den Pappeln",
    "crop": "Gerste",
    "area": "7,1 ha",
    "task": "Säen",
    "note": "Bearbeitung läuft",
    "robots": [
      4
    ],
    "x": 490,
    "y": 563,
    "path": "M448 485L605 548L636 615L373 575Z",
    "entry": [
      435,
      505
    ]
  },
  {
    "id": 6,
    "name": "Lange Wiese",
    "crop": "Grünland",
    "area": "3,9 ha",
    "task": "Keine Behandlung",
    "note": "Aktuell kein Auftrag geplant",
    "robots": [],
    "x": 805,
    "y": 790,
    "path": "M706 683L974 776L970 854L645 850Z",
    "entry": [
      755,
      700
    ]
  },
  {
    "id": 7,
    "name": "Mühlenkamp",
    "crop": "Raps",
    "area": "9,3 ha",
    "task": "Keine Behandlung",
    "note": "Aktuell kein Auftrag geplant",
    "robots": [],
    "x": 455,
    "y": 755,
    "path": "M345 651L610 683L580 852L310 844Z",
    "entry": [
      390,
      657
    ]
  },
  {
    "id": 8,
    "name": "Sonnenstück",
    "crop": "Kartoffeln",
    "area": "6,2 ha",
    "task": "Keine Behandlung",
    "note": "Aktuell kein Auftrag geplant",
    "robots": [],
    "x": 365,
    "y": 180,
    "path": "M280 60L510 65L535 245L405 354L285 300Z",
    "entry": [
      405,
      354
    ]
  }
];
const data=[ {
  id:1,p:65,b:78,time:'1 h 25 min',area:'Nordwiese',x:63,y:27
}, {
  id:2,p:32,b:54,time:'2 h 10 min',area:'Sportplatz',x:35,y:44
}, {
  id:3,p:48,b:62,time:'1 h 50 min',area:'Westpark',x:24,y:72
}, {
  id:4,p:81,b:89,time:'45 min',area:'Südwiese',x:74,y:77
}, {
  id:5,p:24,b:71,time:'2 h 35 min',area:'Ostfeld',x:81,y:46
}, {
  id:6,p:57,b:66,time:'1 h 15 min',area:'Obstwiese',x:46,y:64
}
];
data.forEach(r=> {
  const f=fields.find(f=>f.robots.includes(r.id));
  r.atFarm=!f;
  r.area=f?f.name:'Hof Grünpark';
  r.status=f?f.task:'Auf dem Hof';
  const offset=f&&f.robots.length>1?(f.robots.indexOf(r.id)===0?-65:65):0;
  r.x=f?(f.x+offset)/10.4:(r.id===5?120:180)/10.4;
  r.y=f?(f.y+25)/9:790/9;
  if(!f) {
    r.p=0;
    r.time='Kein Auftrag'
  }
}
);
// Beispielmeldungen: Saatgutwarnung und ein festgefahrener Roboter.
const robotAlerts={1:{severity:'error',message:'Festgefahren'},4:{severity:'warning',message:'Saatgut fast leer'}};
let globalEmergencyActive=false;
const emergencyPreviousActions=new Map();
const emergencyPreviousAlerts=new Map();
const emergencyReleaseChoices=new Map();
const emergencyBlockedRobots=new Set();
const robotEmergencyPreviousAlerts=new Map();
data.forEach(robot=>{
  robot.alert=robotAlerts[robot.id]||null;
  if(robot.alert?.severity==='error'){robot.status='Festgefahren';robot.time='Eingriff nötig';}
});
function robotSystemAlert(id){
  const robot=data.find(item=>item.id===id);
  if(globalEmergencyActive||robot?.alert?.emergency===true)return {severity:'error',message:'Nothalt aktiv',emergency:true};
  const record=typeof robotMaintenanceRecords!=='undefined'?robotMaintenanceRecords[id]:null;
  if(record){
    const active=(record.issues||[]).filter(issue=>issue.status==='active');
    const stuck=(record.issues||[]).find(issue=>issue.name==='Festgefahren'&&issue.status!=='resolved'&&issue.actionApplied);
    if(stuck&&!active.some(issue=>issue!==stuck&&issue.severity==='error'))return {severity:'warning',message:'Festgefahren',unavailable:true};
    if(!active.length)return null;
    const issue=active.find(item=>item.severity==='error')||active.find(item=>item.severity==='warning')||active[0];
    return {severity:issue.severity==='info'?'warning':issue.severity,message:issue.name};
  }
  return robot?.alert||null;
}
function robotCurrentDispatchTask(id){
  try{if(typeof dispatchTasks==='undefined')return null;}catch(error){return null;}
  return dispatchTasks.filter(task=>task.robot===id&&(!(typeof isPastStorageTask==='function')||!isPastStorageTask(task))).sort((a,b)=>String(a.dueDate||a.plannedEndDate||'').localeCompare(String(b.dueDate||b.plannedEndDate||'')))[0]||null;
}
function robotOperationalLabel(robot){
  const task=robotCurrentDispatchTask(robot.id);
  if(!task&&robot.atFarm)return 'Auf dem Hof';
  return task?.operation||robot.area||robot.status||'Auf dem Hof';
}
function robotRemainingMinutes(robot){
  if(!robot||robot.atFarm)return null;
  const match=String(robot.time).match(/^(?:(\d+)\s*h)?(?:\s*(\d+)\s*min)?$/);
  if(!match||(!match[1]&&!match[2]))return null;
  return Number(match[1]||0)*60+Number(match[2]||0);
}
function robotFinishTime(robot){
  const minutes=robotRemainingMinutes(robot);
  if(minutes===null)return '';
  const finish=new Date(Date.now()+minutes*60000);
  return new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(finish)+' Uhr fertig';
}
function robotStatusColor(id){
  const severity=robotSystemAlert(id)?.severity;
  return severity==='error'?'#c93730':severity==='warning'?'#d38b20':'#075d64';
}
function legacyRobotIconParts(id,largeNumber=false){
  const type=fleetVehicles.find(robot=>robot.id===id)?.type;
  let body;
  if(type==='Hackroboter'){
    body='<path d="M12 8h43v17H12z" fill="currentColor" stroke="#24352d" stroke-width="2.6" stroke-linejoin="round"/><path d="M17 25l-4 10m35-10 4 10" fill="none" stroke="#24352d" stroke-width="3.2" stroke-linecap="round"/><circle cx="14" cy="37" r="6" fill="#24352d" stroke="#101c17" stroke-width="1.5"/><circle cx="50" cy="37" r="6" fill="#24352d" stroke="#101c17" stroke-width="1.5"/><circle cx="14" cy="37" r="2.4" fill="#c7d0c3"/><circle cx="50" cy="37" r="2.4" fill="#c7d0c3"/><path d="M35 26q12 4 5 10l-4 4" fill="none" stroke="#24352d" stroke-width="3.4" stroke-linecap="round"/><path d="M18 26h27" fill="none" stroke="#24352d" stroke-width="2"/>';
  }else if(type==='Geräteträger'){
    body='<path d="M17 30h43a9 9 0 0 1 0 12H17a9 9 0 0 1 0-12z" fill="#27342e" stroke="#17231d" stroke-width="2"/><circle cx="25" cy="36" r="3.2" fill="#9ca69a"/><circle cx="38" cy="36" r="3.2" fill="#9ca69a"/><circle cx="51" cy="36" r="3.2" fill="#9ca69a"/><path d="M19 9h38v21H19z" fill="currentColor" stroke="#24352d" stroke-width="2.6" stroke-linejoin="round"/><path d="M33 9V2m0 0v6" fill="none" stroke="#24352d" stroke-width="2.5" stroke-linecap="round"/><path d="M23 25h30" fill="none" stroke="#24352d" stroke-width="2.4"/><path d="M13 18 2 38h15" fill="currentColor" stroke="#24352d" stroke-width="2.6" stroke-linejoin="round"/>';
  }else{
    body='<circle cx="19" cy="36" r="6" fill="#24352d" stroke="#17231d" stroke-width="1.5"/><circle cx="49" cy="35" r="8" fill="#24352d" stroke="#17231d" stroke-width="1.5"/><circle cx="19" cy="36" r="2.5" fill="#c7d0c3"/><circle cx="49" cy="35" r="3" fill="#c7d0c3"/><path d="M10 25h14v-8h15l8 8h7v9H10z" fill="currentColor" stroke="#24352d" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 17l2-10h10l4 10z" fill="currentColor" stroke="#24352d" stroke-width="2.4" stroke-linejoin="round"/><path d="M28 10h6" fill="none" stroke="#24352d" stroke-width="1.8"/><path d="M45 24v-8h3v8" fill="none" stroke="#24352d" stroke-width="2.2" stroke-linecap="round"/>';
  }
  const fontSize=largeNumber?15:14;
  return `<g fill="currentColor" stroke="white" stroke-width="1.6" stroke-linejoin="round">${body}</g><g aria-hidden="true"><rect x="65" y="9" width="22" height="29" rx="7" fill="white" stroke="currentColor" stroke-width="2.5"/><text x="76" y="29" fill="currentColor" text-anchor="middle" font-family="sans-serif" font-size="${fontSize}" font-weight="800">${id}</text></g>`;
}
function robotIconParts(id,largeNumber=false){
  const vehicle=fleetVehicles.find(robot=>robot.id===id),integrated=Boolean(vehicle?.fixed);
  const numberSize=largeNumber?15:14;
  const body=userAccount.robotDisplay==='images'
    ? `<image href="${escapeHtml(vehicle?.image||'')}" x="0" y="0" width="64" height="48" preserveAspectRatio="xMidYMid meet"/>`
    : `<g stroke="#24352d" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
    <rect x="10" y="26" width="43" height="10" rx="4" fill="currentColor"/>
    <path d="M19 27V13q0-4 4-4h10q4 0 5 4l4 14Z" fill="currentColor"/>
    <rect x="23" y="13" width="11" height="10" rx="2.5" fill="#f7faf5" stroke="none"/>
    <path d="M39 21h17q3 0 4 3l1 3v8H40Z" fill="currentColor"/>
    <circle cx="56" cy="25" r="1.8" fill="#fff6c7" stroke="none"/>
    <path d="M56 20v-5" fill="none" stroke="currentColor" stroke-width="2.2"/>
    ${integrated
      ? '<path d="M21 36v5m8-5v6m8-6v5M18 42h24" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M18 42h25" fill="none" stroke="currentColor" stroke-width="1.5"/>'
      : '<path d="M10 30H5l-2 4h8M6 34v5m6-5v5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 39h11" fill="none" stroke="currentColor" stroke-width="1.5"/>'}
    <circle cx="17" cy="36" r="9" fill="#26332e"/><circle cx="17" cy="36" r="4.3" fill="#eef4ed" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="48" cy="36" r="6.7" fill="#26332e"/><circle cx="48" cy="36" r="3" fill="#eef4ed" stroke="currentColor" stroke-width="1.6"/>
  </g>`;
  return `${body}<g aria-hidden="true"><rect x="65" y="9" width="22" height="29" rx="7" fill="white" stroke="currentColor" stroke-width="2.5"/><text x="76" y="29" fill="currentColor" text-anchor="middle" font-family="sans-serif" font-size="${numberSize}" font-weight="800">${id}</text></g>`;
}
function robotVehicleSvg(id,className='robot-vehicle-icon',largeNumber=false){
  return `<svg class="${className}" data-robot-id="${id}" data-large-number="${largeNumber}" viewBox="0 0 90 48" style="color:${robotStatusColor(id)}" aria-hidden="true">${robotIconParts(id,largeNumber)}</svg>`;
}
function applyRobotDisplayPreference(){
  const useImages=userAccount.robotDisplay==='images';
  document.body.classList.toggle('user-robot-images',useImages);
  document.querySelectorAll('svg.robot-vehicle-icon[data-robot-id]').forEach(icon=>{
    icon.innerHTML=robotIconParts(Number(icon.dataset.robotId),icon.dataset.largeNumber==='true');
  });
  document.querySelectorAll('.robot-map-marker[data-robot-id] > svg').forEach(icon=>{
    icon.innerHTML=robotIconParts(Number(icon.parentElement.dataset.robotId),true);
  });
}
function robotStatusLabel(id){
  const severity=robotSystemAlert(id)?.severity;
  return severity==='error'?'Fehler':severity==='warning'?'Warnung':'OK';
}
function robotMapMarker(id,x,y,interactive=false,scale=1.35){
  const vehicle=fleetVehicles.find(robot=>robot.id===id);
  const attributes=interactive
    ? `role="button" tabindex="0" aria-label="${robotDisplayName(id)} · ${vehicle?.type||'Roboter'} · ${robotStatusLabel(id)} · Details öffnen" onclick="openRobot(${id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openRobot(${id})}"`
    : 'aria-hidden="true"';
  return `<g class="robot-map-marker" data-robot-id="${id}" ${attributes} transform="translate(${x-45*scale} ${y-24*scale})" style="color:${robotStatusColor(id)};${interactive?'cursor:pointer':''}"><rect x="${4*scale}" y="${4*scale}" width="${82*scale}" height="${40*scale}" rx="${13*scale}" fill="none" opacity=".78"/><svg x="0" y="0" width="${90*scale}" height="${48*scale}" viewBox="0 0 90 48">${robotIconParts(id,true)}</svg></g>`;
}
const fieldMapBearings={1:0,2:90,3:0,4:0,5:90,6:90,7:90,8:0};
function fieldTrackLayout(field,angleDegrees=fieldMapBearings[field.id]||0,count=11){
  const ns='http://www.w3.org/2000/svg',probe=document.createElementNS(ns,'svg'),shape=document.createElementNS(ns,'path');
  probe.style.cssText='position:absolute;left:-10000px;top:0;width:1040px;height:900px;visibility:hidden';shape.setAttribute('d',field.path);probe.append(shape);document.body.append(probe);
  const bounds=shape.getBBox(),cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2,angle=angleDegrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),extent=Math.hypot(bounds.width,bounds.height),segments=[];
  const world=(x,y)=>({x:cx+x*c-y*s,y:cy+x*s+y*c});
  for(let i=0;i<count;i++){
    const x=(i/Math.max(1,count-1)-.5)*extent*.7,inside=[];
    for(let j=0;j<=180;j++){
      const point=world(x,(j/180-.5)*extent),test=probe.createSVGPoint();test.x=cx+(point.x-cx)/.78;test.y=cy+(point.y-cy)/.78;
      if(shape.isPointInFill(test))inside.push(point);
    }
    if(inside.length>2)segments.push(i%2?[inside[inside.length-1],inside[0]]:[inside[0],inside[inside.length-1]]);
  }
  probe.remove();
  return {bounds,segments};
}
function fieldWorkTrackLayer(field,progress,prefix){
  const {segments}=fieldTrackLayout(field),completed=Math.floor(segments.length*Math.max(0,Math.min(100,progress))/100),clipId=`${prefix}-tracks-clip`;
  const tracks=segments.map(([a,b])=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`).join('');
  const done=segments.slice(0,completed).map(([a,b])=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`).join('');
  return `<defs><clipPath id="${clipId}"><path d="${field.path}"/></clipPath></defs><g class="robot-work-tracks" clip-path="url(#${clipId})" pointer-events="none"><g fill="none" stroke="#2e4233" stroke-width="7" opacity=".48">${tracks}</g><g fill="none" stroke="#d8e79b" stroke-width="8" opacity=".62">${done}</g><g fill="none" stroke="#f2f4d7" stroke-width="2" opacity=".38">${done}</g></g>`;
}
function robotFieldSatelliteMap(field,robotId,progress=0,prefix='field-map'){
  const {bounds,segments}=fieldTrackLayout(field),cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2,pad=Math.max(bounds.width,bounds.height)*.17,view=[bounds.x-pad,bounds.y-pad,bounds.width+pad*2,bounds.height+pad*2],clipId=`${prefix}-clip`,textureId=`${prefix}-rows`;
  const completed=Math.floor(segments.length*Math.max(0,Math.min(100,progress))/100);
  const tracks=segments.map(([a,b])=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`).join('');
  const done=segments.slice(0,completed).map(([a,b])=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`).join('');
  const robot=data.find(item=>item.id===robotId),marker=robot&&field.robots.includes(robotId)?robotMapMarker(robotId,robot.x*10.4,robot.y*9,false,.7):'';
  return `<svg class="land satellite-field-map" viewBox="${view.join(' ')}" role="img" aria-label="Schematische Satellitenansicht von ${field.name} mit ${progress} Prozent Arbeitsfortschritt"><defs><clipPath id="${clipId}"><path d="${field.path}"/></clipPath><pattern id="${textureId}" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(${fieldMapBearings[field.id]||0})"><path d="M2 0V22M11 0V22M20 0V22" stroke="#d0d5a5" stroke-width="2" opacity=".18"/></pattern></defs><rect x="${view[0]}" y="${view[1]}" width="${view[2]}" height="${view[3]}" fill="#69775e"/><g clip-path="url(#${clipId})"><path d="${field.path}" fill="#809064"/><path d="M${bounds.x} ${bounds.y+bounds.height*.2}Q${cx} ${bounds.y+bounds.height*.42} ${bounds.x+bounds.width} ${bounds.y+bounds.height*.24}V${bounds.y+bounds.height*.6}Q${cx} ${bounds.y+bounds.height*.45} ${bounds.x} ${bounds.y+bounds.height*.72}Z" fill="#73845a" opacity=".75"/><path d="${field.path}" fill="url(#${textureId})"/><g fill="none" stroke="#2e4233" stroke-width="7" opacity=".48">${tracks}</g><g fill="none" stroke="#d8e79b" stroke-width="8" opacity=".62">${done}</g><g fill="none" stroke="#f2f4d7" stroke-width="2" opacity=".38">${done}</g></g><path d="${field.path}" fill="none" stroke="#e8ead1" stroke-width="5"/><path d="${field.path}" fill="none" stroke="#314c38" stroke-width="1.5" opacity=".7"/>${fieldLabelLayer()}${marker}</svg>`;
}
function fieldLabelLayer(){
  return `<g class="field-label-layer" pointer-events="none">${fields.map(f=>`<text class="field-label" x="${f.x}" y="${f.y-24}" fill="#365442" stroke="#f7f5e7" stroke-width="6" stroke-linejoin="round" paint-order="stroke" text-anchor="middle" font-family="sans-serif" font-size="21" font-weight="600">${f.name}</text>`).join('')}</g>`;
}
function landscape(n=0) {
  const interactive=n==='fields'||n==='overview-weather';
  const overviewWeather=n==='overview-weather';
  return `<svg class="land" viewBox="0 0 1040 900" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hofkarte mit acht benannten Feldern, Straßen, Teich und Hof">
    <defs>
    <pattern id="rows-${n}" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
    <path d="M0 0V13" stroke="#6b9052" stroke-width="2" opacity=".16"/>
    </pattern>
    </defs>
    <rect width="1040" height="900" fill="#e4ebdc"/>
    <path d="M230 795Q285 755 320 660T435 455Q510 370 585 300T735 190Q865 140 1060 157M435 455Q320 375 200 330T-20 300M350 600Q510 635 635 650T1060 765" fill="none" stroke="#bfc7b3" stroke-width="23"/>
    <path d="M230 795Q285 755 320 660T435 455Q510 370 585 300T735 190Q865 140 1060 157M435 455Q320 375 200 330T-20 300M350 600Q510 635 635 650T1060 765" fill="none" stroke="#eee8d5" stroke-width="16"/>
    <path d="M230 795Q285 755 320 660T435 455Q510 370 585 300T735 190Q865 140 1060 157M435 455Q320 375 200 330T-20 300M350 600Q510 635 635 650T1060 765" fill="none" stroke="#d5cbb2" stroke-width="1.5"/>${fields.map((f,i)=>`<g>
    <path ${interactive?`class="field-shape ${!overviewWeather&&f.id===1?'selected':''}" data-field="${f.id}" tabindex="0" role="button" aria-pressed="${!overviewWeather&&f.id===1}" aria-label="${overviewWeather?'Wetter bei '+f.name+' anzeigen':f.name+' auswählen'}" ${overviewWeather?`onclick="handleOverviewFieldClick(${f.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();handleOverviewFieldClick(${f.id})}"`:''}`:''} d="${f.path}" fill="${['#bed39e','#d6d0a0','#b0c997','#c8d9ad','#d2d9a5','#b2cda7','#d6ce99','#c2d29d'][i]}" stroke="#fffdf3" stroke-width="4"/>
    <path d="${f.path}" fill="url(#rows-${n})" pointer-events="none"/>
    <text x="${f.x}" y="${f.y-24}" display="none" pointer-events="none">${f.name}</text>
    </g>`).join('')}${fields.map(f=>{const [x,y]=f.entry;const links={1:[175,322],2:[735,190],3:[680,225],4:[385,495],5:[420,480],6:[755,685],7:[390,615],8:[420,440]};const [sx,sy]=links[f.id];return `<path d="M${sx} ${sy}L${x} ${y}" stroke="#e9dec2" stroke-width="11" fill="none" stroke-linecap="round"/>
    <g pointer-events="none">
    <title>Feldeinfahrt ${f.name}</title>
    <circle cx="${x}" cy="${y}" r="11" fill="#fffaf0" stroke="#9a743c" stroke-width="2"/>
    <path d="M${x-5} ${y+4}v-8h10v8M${x-5} ${y}h10" stroke="#9a743c" stroke-width="2" fill="none"/>
    </g>`}).join('')}<path d="M65 665Q125 625 200 660Q265 695 215 765Q165 810 85 770Q35 735 65 665Z" fill="#aacdd0" stroke="#d4e1cd" stroke-width="12"/>
    <text x="140" y="720" fill="#577f85" font-family="sans-serif" font-size="18" text-anchor="middle">Dorfteich</text>
    <g fill="#759265">${Array.from({length:10},(_,i)=>`<ellipse cx="${470+i*17}" cy="${625+i*2}" rx="8" ry="15"/>`).join('')}</g>
    <path d="M70 795Q130 760 200 775L282 786L286 854L67 860Z" fill="#d3d2c2"/>
    <g stroke="#f6f4e9" stroke-width="3">
    <rect x="75" y="810" width="110" height="40" rx="3" fill="#8a9885"/>
    <rect x="220" y="690" width="50" height="85" rx="3" fill="#929e8a"/>
    <path d="M215 797h65v53h-65Z" fill="#faf8ed"/>
    <path d="M208 798l40-32 40 32Z" fill="#71887a"/>
    </g>
    <text x="175" y="880" text-anchor="middle" fill="#536c5a" font-family="sans-serif" font-size="21" font-weight="600">Hof Grünpark</text>${interactive&&!overviewWeather?`<g>${data.map(r=>robotMapMarker(r.id,r.x*10.4,r.y*9,true)).join('')}</g>`:''}</svg>`
}
function robotContextMap(field,robotId,progress,prefix){
  const svg=landscape(prefix),tracks=field?fieldWorkTrackLayer(field,progress,prefix):'';
  const robot=data.find(item=>item.id===robotId),marker=robot?robotMapMarker(robotId,robot.x*10.4,robot.y*9,false,.7):'';
  return svg.replace('</svg>',`${tracks}${fieldLabelLayer()}${marker}</svg>`);
}
// Kontextkarte für einen Roboterstandort, ohne Karteninteraktionen.
function robotMapZoomBox(robot,width=330,height=285){
  const centerX=robot.x*10.4,centerY=robot.y*9;
  const x=Math.max(0,Math.min(1040-width,centerX-width/2));
  const y=Math.max(0,Math.min(900-height,centerY-height/2));
  return [x,y,width,height];
}
function robotOverviewMap(robot,prefix='overview-robot'){
  const field=fields.find(f=>f.robots.includes(robot.id));
  const mapPrefix=`${prefix}-${robot.id}`;
  const map=field?robotContextMap(field,robot.id,robot.p,mapPrefix):landscape(mapPrefix);
  const box=robotMapZoomBox(robot);
  return map
    .replace('viewBox="0 0 1040 900"',`viewBox="${box.join(' ')}"`)
    .replace('preserveAspectRatio="none"','preserveAspectRatio="xMidYMid meet"')
    .replace('Hofkarte mit acht benannten Feldern, Straßen, Teich und Hof','Standort: Hof Grünpark')
    .replace('</svg>',field?'</svg>':robotMapMarker(robot.id,robot.x*10.4,robot.y*9,false,.7)+'</svg>');
}
function overviewRobotMapPosition(robot){
  if(!robot.atFarm)return {x:robot.x,y:robot.y};
  const farmRobots=data.filter(item=>item.atFarm).sort((a,b)=>a.id-b.id),index=farmRobots.indexOf(robot);
  return {x:12+index*20,y:robot.y};
}
const overview=document.getElementById('overview');
overview.insertAdjacentHTML('afterbegin',landscape('overview-weather').replace('</svg>',fieldLabelLayer()+'</svg>'));
[...data].sort((a,b)=>Number(b.alert?.severity==='error')-Number(a.alert?.severity==='error')||Number(b.alert?.severity==='warning')-Number(a.alert?.severity==='warning')||a.id-b.id).forEach(r=> {
  const currentField=fields.find(field=>field.robots.includes(r.id)),finishTime=robotFinishTime(r),remainingMinutes=robotRemainingMinutes(r);
  const position=overviewRobotMapPosition(r);
  overview.insertAdjacentHTML('beforeend',`<button class="pin" data-map-robot="${r.id}" aria-pressed="false" aria-label="Wetter bei ${robotDisplayName(r.id)} anzeigen · ${fleetVehicles.find(vehicle=>vehicle.id===r.id).type} · ${robotStatusLabel(r.id)}" title="Wetter bei ${robotDisplayName(r.id)}" style="left:${position.x}%;top:${position.y}%;--pin:${robotStatusColor(r.id)}" onclick="handleOverviewRobotClick(${r.id})">${robotVehicleSvg(r.id,'robot-vehicle-icon',true)}</button>`);
  document.getElementById('robots').insertAdjacentHTML('beforeend',`<article class="robot ${r.alert?'robot-alert-'+r.alert.severity:''}" data-overview-robot="${r.id}" tabindex="0" aria-label="${robotDisplayName(r.id)} auf der Karte anzeigen">
    <div class="robothead">
    <div class="robotname">
    <span class="roboticon">${robotVehicleSvg(r.id)}</span>
    <div>
    <h3>${robotDisplayName(r.id)}</h3>
    <span class="robotid">MW–00${r.id}</span>
    </div>
    </div>
    <button class="robot-more-info" onclick="openRobot(${r.id})" aria-label="Weitere Infos zu ${robotDisplayName(r.id)}">Weitere Infos ↗</button>
    </div>
    <div class="statusline">
    <span class="battery">
    <i>
    <b style="--b:${r.b}%;${r.b<60?'background:#d4b462':''}">
    </b>
    </i>${r.b}%</span>
    <span class="badge${r.alert?' robot-status-badge-clickable':''}"${r.alert?` role="button" tabindex="0" title="${escapeHtml(r.alert.message)} öffnen" onclick="event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(${r.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(${r.id})}"`:''}>${r.alert?.severity==='error'?'⛔':r.alert?'⚠':'●'} &nbsp; ${r.alert?r.alert.message:robotOperationalLabel(r)}</span>
    <span class="area">Einsatzort: ${r.area}</span>

    </div>
    <div class="robot-assignment">
      <div class="robot-mounted-tool" data-robot-tool="${r.id}"></div>
      <div class="robot-current-task">Auftrag: ${currentField?.task||'Kein laufender Feldauftrag'}</div>
    </div>
    <div class="metrics">
    <div class="ring" style="--p:${r.p}" role="img" aria-label="${r.p} Prozent erledigt">
    <strong>${r.p}<small>%</small>
    </strong>
    </div>
    <div class="remaining">
    ${r.atFarm?'<span>Status</span>':''}
    <strong>${remainingMinutes===null?r.time:r.time+' verbleibend'}</strong>
    ${r.atFarm?'<small>Bereit für den nächsten Einsatz</small>':finishTime?`<small>${finishTime}</small>`:''}
    </div>
    </div>
    <div class="map mini robot-static-map" aria-label="Standort ${robotDisplayName(r.id)} · ${r.area}">${robotOverviewMap(r)}</div>
    </article>`)
}
);
const alertCounts={error:data.filter(robot=>robot.alert?.severity==='error').length,warning:data.filter(robot=>robot.alert?.severity==='warning').length,ok:data.filter(robot=>!robot.alert).length};
document.getElementById('header-alerts').innerHTML=[['error','Fehler'],['warning','Warnungen'],['ok','OK']].map(([kind,label])=>`<span class="fleet-alert-${kind}" title="${alertCounts[kind]} ${label}" aria-label="${alertCounts[kind]} ${label}"><i aria-hidden="true"></i><b aria-hidden="true">${alertCounts[kind]}</b><span class="header-alert-label" aria-hidden="true">${label}</span></span>`).join('');
document.getElementById('overview-alerts').innerHTML=`<button type="button" class="fleet-alert-error" data-robot-filter="error" aria-pressed="false" onclick="filterOverviewRobots('error')"><i aria-hidden="true"></i>${alertCounts.error} Fehler</button><button type="button" class="fleet-alert-warning" data-robot-filter="warning" aria-pressed="false" onclick="filterOverviewRobots('warning')"><i aria-hidden="true"></i>${alertCounts.warning} Warnung${alertCounts.warning===1?'':'en'}</button><button type="button" class="fleet-alert-ok" data-robot-filter="ok" aria-pressed="false" onclick="filterOverviewRobots('ok')"><i aria-hidden="true"></i>${alertCounts.ok} OK</button>`;
function filterOverviewRobots(severity){
  if(!['error','warning','ok'].includes(severity))return;
  const list=document.getElementById('robots');
  const active=list.dataset.filter===severity?'all':severity;
  list.dataset.filter=active;
  document.querySelectorAll('[data-overview-robot]').forEach(card=>{
    const robot=data.find(item=>item.id===Number(card.dataset.overviewRobot));
    card.hidden=active!=='all'&&(robot.alert?.severity||'ok')!==active;
  });
  document.querySelectorAll('[data-robot-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.robotFilter===active)));
  list.scrollTop=0;
}
function openOverviewField(id){
  location.hash='ackerschlagskarte';
  setTimeout(()=>openFieldRecord(id),0);
}
function handleOverviewRobotClick(id){
  if(overviewWeatherSelection.type==='robot'&&overviewWeatherSelection.id===id&&(overview.mapZoomLevel||1)>1){openRobot(id);return;}
  focusOverviewRobot(id);
}
function toggleOverviewRobotFocus(id){
  if(overviewWeatherSelection.type==='robot'&&overviewWeatherSelection.id===id&&(overview.mapZoomLevel||1)>1){
    overview.focusMapPoint(.5,.5,1);
    setOverviewWeatherSelection('farm');
    return;
  }
  focusOverviewRobot(id);
}
function handleOverviewFieldClick(id){
  if(overviewWeatherSelection.type==='field'&&overviewWeatherSelection.id===id&&(overview.mapZoomLevel||1)>1){openOverviewField(id);return;}
  selectOverviewWeatherField(id);
}
function focusOverviewRobot(id){
  const robot=data.find(item=>item.id===id);
  if(!robot)return;
  const list=document.getElementById('robots'),card=list.querySelector(`[data-overview-robot="${id}"]`);
  if(card){
    if(card.hidden){
      list.dataset.filter='all';
      document.querySelectorAll('[data-robot-filter]').forEach(button=>button.setAttribute('aria-pressed','false'));
      card.hidden=false;
    }
    const listTop=list.getBoundingClientRect().top,cardTop=card.getBoundingClientRect().top;
    list.scrollTo({top:list.scrollTop+cardTop-listTop,behavior:'smooth'});
    card.focus({preventScroll:true});
  }
  const field=fields.find(item=>item.robots.includes(id));
  const svg=overview.querySelector('.map-scene>svg')||overview.querySelector('svg.land');
  if(svg){
    svg.querySelectorAll('.overview-robot-tracks').forEach(layer=>layer.remove());
    if(field)svg.insertAdjacentHTML('beforeend',fieldWorkTrackLayer(field,robot.p,`overview-robot-${id}`).replace('class="robot-work-tracks"','class="robot-work-tracks overview-robot-tracks"')+fieldLabelLayer());
  }
  const mapPosition=overviewRobotMapPosition(robot);
  if(typeof overview.focusMapPoint==='function')overview.focusMapPoint(mapPosition.x/100,mapPosition.y/100,3);
  setOverviewWeatherSelection('robot',id);
}
let overviewWeatherSelection={type:'farm',id:null};
function setOverviewWeatherSelection(type,id=null){
  overviewWeatherSelection={type,id};
  if(type!=='robot')overview.querySelectorAll('.overview-robot-tracks').forEach(layer=>layer.remove());
  const robot=type==='robot'?data.find(item=>item.id===id):null,field=type==='field'?fields.find(item=>item.id===id):null;
  const title=robot?'Wetter bei '+robotDisplayName(robot.id):field?'Wetter bei '+field.name:'Wetter am aktuellen Standort';
  const location=robot?robot.area:field?field.area+' · '+field.crop:'Grünpark';
  document.getElementById('overview-weather-title').textContent=title;
  document.getElementById('overview-weather-location').textContent=location;
  document.querySelectorAll('[data-overview-robot]').forEach(card=>card.classList.toggle('is-selected',Boolean(robot)&&Number(card.dataset.overviewRobot)===robot.id));
  overview.querySelectorAll('[data-map-robot]').forEach(pin=>{
    const selected=Boolean(robot)&&Number(pin.dataset.mapRobot)===robot.id;
    pin.classList.toggle('is-selected',selected);pin.setAttribute('aria-pressed',String(selected));
  });
  overview.querySelectorAll('.field-shape').forEach(shape=>{
    const selected=Boolean(field)&&Number(shape.dataset.field)===field.id;
    shape.classList.toggle('is-selected',selected);shape.setAttribute('aria-pressed',String(selected));
  });
  const weatherPage=document.getElementById('weather-page-title');
  if(weatherPage){
    weatherPage.textContent=title;
    document.getElementById('weather-page-location').textContent=location;
    renderWeatherRadar();
  }
}
function selectOverviewWeatherField(id){
  const field=fields.find(item=>item.id===id);
  if(!field)return;
  if(typeof overview.focusMapPoint==='function')overview.focusMapPoint(field.x/1040,field.y/900,2.4);
  setOverviewWeatherSelection('field',id);
}
document.getElementById('robots').addEventListener('click',event=>{
  if(event.target.closest('button,a,input,select'))return;
  const card=event.target.closest('[data-overview-robot]');
  if(card)toggleOverviewRobotFocus(Number(card.dataset.overviewRobot));
});
document.getElementById('robots').addEventListener('keydown',event=>{
  if(event.target.matches('[data-overview-robot]')&&['Enter',' '].includes(event.key)){
    event.preventDefault();toggleOverviewRobotFocus(Number(event.target.dataset.overviewRobot));
  }
});
function openRobot(id) {
  robotMaintenanceReturnHash='roboterverwaltung';
  location.hash='roboter-'+id;
}
let pendingRobotIssueOpen=null;
let robotMaintenanceReturnHash='roboterverwaltung';
function openRobotIssueFromFleet(id){
  const alert=robotSystemAlert(id);
  if(!alert){openRobot(id);return;}
  pendingRobotIssueOpen={robotId:id,name:alert.message};
  robotMaintenanceReturnHash=document.body.dataset.area==='home'?'home':'roboterverwaltung';
  location.hash='roboter-maintenance-'+id;
}

document.getElementById('details').addEventListener('click',e=> {
  if(e.target===e.currentTarget)e.currentTarget.close()
}
);
// Beispielhistorie und Maßnahmen dienen ausschließlich der Oberflächendarstellung.
const fieldPlanning = {
  1: {last:'Säen (Weizen)', next:'Hacken · in Bearbeitung'},
  2: {last:'Zuckerrüben geerntet', next:'Grubbern (flach)'},
  3: {last:'Mais geerntet', next:'Grubbern (tief)'},
  4: {last:'Säen (Weizen)', next:'Hacken · in Bearbeitung'},
  5: {last:'Säen (Gerste)', next:'Striegeln · in Bearbeitung'},
  6: {last:'Mahd', next:'Keine Maßnahme vorgesehen'},
  7: {last:'Raps geerntet', next:'Grubbern (flach)'},
  8: {last:'Kartoffeln geerntet', next:'Säen (Weizen)'}
};
fields.find(f=>f.id===2).crop='Winterweizen';
fields.find(f=>f.id===3).crop='Winterweizen';
fields.find(f=>f.id===7).crop='Winterweizen';
fields.find(f=>f.id===8).crop='Winterweizen';
const fieldRecordProfiles={
  1:{soil:['Lehmiger Sand','Sandiger Lehm','Lehm'],crops:['Weizen','Winterraps','Wintergerste','Weizen'],yields:[76,73,69,74],rates:[[90,100,112],[88,98,108],[85,96,106],[91,102,111]]},
  2:{soil:['Sandiger Lehm','Lehm','Toniger Lehm'],crops:['Winterweizen','Zuckerrüben','Winterweizen','Zuckerrüben'],yields:[82,79,75,77],rates:[[92,100,108],[90,99,110],[87,97,106],[93,101,112]]},
  3:{soil:['Lehm','Schluffiger Lehm','Toniger Lehm'],crops:['Winterweizen','Mais','Wintergerste','Mais'],yields:[88,84,80,82],rates:[[88,100,115],[86,98,112],[90,101,114],[87,99,113]]},
  4:{soil:['Lehmiger Sand','Lehm','Toniger Lehm'],crops:['Weizen','Wintergerste','Raps','Winterweizen'],yields:[74,71,68,72],rates:[[94,100,110],[91,99,108],[89,97,106],[95,102,111]]},
  5:{soil:['Sandiger Lehm','Lehm','Schluffiger Lehm'],crops:['Gerste','Winterraps','Wintergerste','Winterweizen'],yields:[71,68,64,69],rates:[[90,100,114],[88,98,110],[85,96,108],[92,101,112]]},
  6:{soil:['Humoser Sand','Lehmiger Sand','Lehm'],crops:['Grünland','Grünland','Grünland','Grünland'],yields:[62,59,57,60],rates:[[96,100,106],[94,99,105],[92,98,104],[95,101,107]]},
  7:{soil:['Sandiger Lehm','Lehm','Toniger Lehm'],crops:['Winterweizen','Raps','Winterweizen','Raps'],yields:[79,75,72,76],rates:[[91,100,111],[89,98,109],[86,97,107],[92,101,112]]},
  8:{soil:['Lehm','Schluffiger Lehm','Toniger Lehm'],crops:['Winterweizen','Kartoffeln','Winterweizen','Kartoffeln'],yields:[85,82,78,81],rates:[[89,100,113],[87,98,110],[85,96,108],[91,101,114]]}
};
const recordYears=[2026,2025,2024,2023];
const recordLiveLayers={
  bbch:{1:['BBCH 31 · 28 cm','BBCH 32 · 34 cm','BBCH 33 · 39 cm'],2:['BBCH 30 · 21 cm','BBCH 31 · 27 cm','BBCH 32 · 32 cm'],3:['BBCH 32 · 35 cm','BBCH 33 · 41 cm','BBCH 34 · 47 cm'],4:['BBCH 29 · 18 cm','BBCH 30 · 23 cm','BBCH 31 · 29 cm'],5:['BBCH 31 · 26 cm','BBCH 32 · 32 cm','BBCH 33 · 38 cm'],7:['BBCH 30 · 22 cm','BBCH 31 · 28 cm','BBCH 32 · 34 cm'],8:['BBCH 32 · 34 cm','BBCH 33 · 40 cm','BBCH 34 · 46 cm']},
  health:{1:['Vital · wenig Unkraut','Vital · einzelne Unkräuter','Beobachten · mittlerer Druck'],2:['Vital · wenig Unkraut','Beobachten · einzelne Nester','Beobachten · mittlerer Druck'],3:['Vital · wenig Unkraut','Vital · wenig Unkraut','Beobachten · einzelne Nester'],4:['Vital · wenig Unkraut','Beobachten · einzelne Nester','Handlungsbedarf · hoher Druck'],5:['Vital · wenig Unkraut','Vital · einzelne Unkräuter','Beobachten · mittlerer Druck'],7:['Vital · wenig Unkraut','Beobachten · einzelne Nester','Beobachten · mittlerer Druck'],8:['Vital · wenig Unkraut','Vital · wenig Unkraut','Beobachten · einzelne Nester']},
  moisture:{1:['19 % · gut befahrbar','24 % · befahrbar','31 % · eingeschränkt'],2:['18 % · gut befahrbar','22 % · befahrbar','29 % · eingeschränkt'],3:['21 % · gut befahrbar','27 % · befahrbar','34 % · eingeschränkt'],4:['17 % · gut befahrbar','23 % · befahrbar','30 % · eingeschränkt'],5:['20 % · gut befahrbar','26 % · befahrbar','33 % · eingeschränkt'],6:['23 % · befahrbar','29 % · eingeschränkt','36 % · nicht befahrbar'],7:['18 % · gut befahrbar','25 % · befahrbar','32 % · eingeschränkt'],8:['21 % · befahrbar','28 % · eingeschränkt','35 % · nicht befahrbar']}
};
function fieldRecordForYear(fieldId,year){
  const index=recordYears.indexOf(Number(year)),profile=fieldRecordProfiles[fieldId];
  if(index<0||!profile)throw new RangeError(`Keine Schlagdaten für Erntejahr ${year} und Schlag ${fieldId}.`);
  return {crop:profile.crops[index],yield:profile.yields[index],rates:profile.rates[index],soil:profile.soil};
}
function taskHarvestYear(task){
  if(recordYears.includes(Number(task.harvestYear)))return Number(task.harvestYear);
  const dateYear=Number((task.plannedEndDate||task.createdOn||'').slice(0,4));
  return recordYears.includes(dateYear)?dateYear:2026;
}
function fieldRecordZonePaths(bounds,year,count=3){
  const {x,y,width,height}=bounds,shift=(2026-Number(year))*.008;
  const boundaries=count===3?[0,.28+shift,.74-shift,1]:Array.from({length:count+1},(_,index)=>Math.max(0,Math.min(1,index/count+(index>0&&index<count?(index%2?shift:-shift):0))));
  return Array.from({length:count},(_,index)=>{
    const top=boundaries[index],bottom=boundaries[index+1],curve=Math.sin((index+1)*1.7)*.025;
    return `M${x} ${y+height*top}Q${x+width*.48} ${y+height*(top-curve)} ${x+width} ${y+height*top}L${x+width} ${y+height*bottom}Q${x+width*.52} ${y+height*(bottom+curve)} ${x} ${y+height*bottom}Z`;
  });
}
function fieldApplicationZoneMarkup(field,bounds,year,clipId,includeClipPath=true){
  const {x,y,width,height}=bounds,shift=(2026-Number(year))*.008,cx=x+width/2;
  const outer=Math.max(0.1,Math.min(.4,.28+shift)),lower=Math.max(.56,Math.min(.82,.74-shift)),curveTop=.12+shift*.5,curveBottom=.4-shift*.35,curveLower=.43+shift*.5,curveEnd=.69+shift*.35;
  const clip=includeClipPath?`<defs><clipPath id="${clipId}"><path d="${field.path}"/></clipPath></defs>`:'';
  return `${clip}<g clip-path="url(#${clipId})"><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#d9d4a4"/><path d="M${x} ${y+height*outer}Q${cx} ${y+height*curveTop} ${x+width} ${y+height*curveBottom}V${y+height}H${x}Z" fill="#a9cbbf"/><path d="M${x} ${y+height*lower}Q${cx} ${y+height*curveLower} ${x+width} ${y+height*curveEnd}V${y+height}H${x}Z" fill="#91b3cb"/></g>`;
}
function fieldRecordMap(field,year,layer,task=null){
  const record=fieldRecordForYear(field.id,year),bearing=Number(task?.bearingDegrees??task?.direction??fieldMapBearings[field.id]??0),{bounds,segments}=fieldTrackLayout(field,bearing,14),pad=(layer==='standard'?0.22:0.12)*Math.max(bounds.width,bounds.height);
  const view=[bounds.x-pad,bounds.y-pad,bounds.width+pad*2,bounds.height+pad*2];
  const mainFieldColors=['#bed39e','#d6d0a0','#b0c997','#c8d9ad','#d2d9a5','#b2cda7','#d6ce99','#c2d29d'];
  const palettes={soil:['#e7d19a','#b79a66','#866c4e'],application:['#d9d4a4','#a9cbbf','#91b3cb'],yield:['#7f1d1d','#dc2626','#f97316','#facc15','#86bc45','#166534'],standard:[mainFieldColors[field.id-1]],bbch:['#c9e8c2','#79b96a','#236b3a'],health:['#79ad78','#e5c568','#cf8068'],moisture:['#c8e5f4','#66b4dc','#155b91']};
  const colors=palettes[layer],clipId=`record-clip-${field.id}-${year}-${layer}`,rowsId=`record-rows-${field.id}-${year}-${layer}`;
  const liveLayer=['bbch','health','moisture'].includes(layer),liveValues=liveLayer&&Number(year)===2026?recordLiveLayers[layer][field.id]:null;
  const layerName={standard:'Standard-Ansicht',soil:'Bodentyp',application:'Applikationskarte',yield:'Ertragskarte',bbch:'BBCH-Stadium und Pflanzenhöhe',health:'Pflanzengesundheit und Unkraut',moisture:'Bodenfeuchte und Befahrbarkeit'}[layer];
  if(liveLayer&&(!liveValues||!record.crop)){
    const emptySvg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" role="img" aria-label="${escapeHtml(layerName)} · Erntejahr ${year} · Noch keine Daten verfügbar"><rect x="${view[0]}" y="${view[1]}" width="${view[2]}" height="${view[3]}" fill="#edf1e6"/><path d="${field.path}" fill="#dce7ce" stroke="#82977c" stroke-width="4"/><text x="${bounds.x+bounds.width/2}" y="${bounds.y+bounds.height/2}" text-anchor="middle" fill="#43594a" font-family="sans-serif" font-size="24" font-weight="600">Noch keine Daten verfügbar</text></svg>`;
    return {svg:emptySvg,aspect:view[2]/view[3],legend:''};
  }
  const colorsForZones=layer==='standard'?[colors[0],colors[0],colors[0]]:colors;
  const zoneCount=layer==='yield'?6:3,zonePaths=fieldRecordZonePaths(bounds,year,zoneCount);
  const zones=layer==='standard'?`<path d="${field.path}" fill="${colors[0]}"/>`:layer==='application'?fieldApplicationZoneMarkup(field,bounds,year,clipId,false):zonePaths.map((path,index)=>`<path d="${path}" fill="${colorsForZones[index]}"/>`).join('');
  let legendValues;
  if(layer==='soil')legendValues=record.soil;
  else if(layer==='application')legendValues=[90,100,110].map(rate=>{const amount=Math.round((task?.seedRate||3200000)*rate/100);return `${amount.toLocaleString('de-DE')} Körner/ha · ${Math.round(amount/10000)} Körner/m²`;});
  else if(layer==='yield')legendValues=Array.from({length:6},(_,index)=>`${Math.max(0,record.yield-12+index*4)} dt/ha`);
  else if(liveLayer)legendValues=liveValues;
  else legendValues=[`${record.crop} · Erntejahr ${year}`];
  const legend=legendValues.map((value,index)=>`<span><i style="background:${colorsForZones[index]}"></i>${escapeHtml(value)}</span>`).join('');
  const routePaths=segments.map(([a,b])=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`).join('');
  const tramlineSpacing=task?.tramlineSpacing===undefined?24:Number(task.tramlineSpacing),tramlineStep=Math.max(2,Math.round((tramlineSpacing||24)/6));
  const tramlinePaths=tramlineSpacing?segments.filter((_,index)=>index%tramlineStep===Math.floor(tramlineStep/2)).map(([a,b])=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`).join(''):'';
  const routes=`<g clip-path="url(#${clipId})" fill="none"><g stroke="#fff" stroke-width="8" opacity=".78">${routePaths}</g><g stroke="#283e51" stroke-width="3" opacity=".74">${routePaths}</g><g stroke="#fff" stroke-width="10" opacity=".9">${tramlinePaths}</g><g stroke="#283e51" stroke-width="5" stroke-dasharray="14 8" opacity=".95">${tramlinePaths}</g></g>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" role="img" aria-label="${escapeHtml(layerName)} · Erntejahr ${year} · ${escapeHtml(record.crop)} für ${escapeHtml(field.name)}"><defs><clipPath id="${clipId}"><path d="${field.path}"/></clipPath><pattern id="${rowsId}" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(${bearing})"><path d="M2 0V18M11 0V18" stroke="${layer==='standard'?'#6b9052':'#ffffff'}" stroke-width="2" opacity=".28"/></pattern></defs><rect x="${view[0]}" y="${view[1]}" width="${view[2]}" height="${view[3]}" fill="#e4ebdc"/><g clip-path="url(#${clipId})">${zones}<rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" fill="url(#${rowsId})"/>${routes}</g><path d="${field.path}" fill="none" stroke="#fff" stroke-width="8" opacity=".8"/><path d="${field.path}" fill="none" stroke="${layer==='standard'?'#29765e':'#526e51'}" stroke-width="4"/><text x="${bounds.x+bounds.width/2}" y="${bounds.y-8}" text-anchor="middle" fill="#365442" stroke="#f7f5e7" stroke-width="5" paint-order="stroke" font-family="sans-serif" font-size="26" font-weight="600">${escapeHtml(field.name)}</text></svg>`;
  return {svg,aspect:view[2]/view[3],legend};
}
document.getElementById('field-list').innerHTML=fields.map(f=>`<details class="field-card field-accordion ${f.id===1?'selected':''}" id="field-card-${f.id}" ${f.id===1?'open':''}>
  <summary onclick="highlightField(${f.id})"><span>${f.name} <small>(${f.area})</small></span><span class="field-summary-actions"><button type="button" class="field-info-button" aria-label="Schlagkartei ${f.name} öffnen" onclick="event.preventDefault();event.stopPropagation();openFieldRecord(${f.id})">ⓘ Info</button><span class="field-chevron" aria-hidden="true">⌄</span></span></summary>
  <div class="field-expanded">
    <dl class="field-facts">
      <div><dt>Aktuelle Frucht</dt><dd>${f.crop}</dd></div>
      <div><dt>Letzter Arbeitsschritt</dt><dd>${fieldPlanning[f.id].last}</dd></div>
      <div><dt>Vorgeschlagene Maßnahme</dt><dd class="suggested-action"><span>${fieldPlanning[f.id].next}</span><button type="button" onclick="openFieldPlanner(${f.id})">Aufgabe planen ↗</button></dd></div>
    </dl>
    <div class="field-activity"><h4>Aktuell auf der Fläche</h4>${f.robots.length?f.robots.map(id=>`    <button type="button" class="field-active-robot" aria-label="${robotDisplayName(id)} · Roboter-Detailseite öffnen" title="Roboter-Detailseite öffnen" onclick="openRobot(${id})"><strong>${robotVehicleSvg(id)}${robotDisplayName(id)}</strong><span>${f.task==='Hacken'?'Hacke':'Striegel'} · ${f.task}</span></button>`).join(''):'<p>Keine Roboter im Einsatz</p>'}</div>
  </div>
</details>`).join('');
function normalizeListSearch(value){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('de').replace(/ß/g,'ss').replace(/[–—−]/g,'-').replace(/\s+/g,' ').trim();}
function matchesListSearch(text,query){const normalized=normalizeListSearch(text);return normalizeListSearch(query).split(' ').every(term=>normalized.includes(term));}
function filterFieldList(){
  const query=document.getElementById('field-search').value;
  let visible=0;
  fields.forEach(field=>{
    const card=document.getElementById('field-card-'+field.id);
    const matches=matchesListSearch(`${field.name} ${field.crop} ${field.area} ${fieldPlanning[field.id].next}`,query);
    card.hidden=!matches;if(matches)visible++;
  });
  document.getElementById('field-search-empty').hidden=visible>0;
  document.getElementById('field-customer-count').textContent=normalizeListSearch(query)?`${visible} von ${fields.length} Schlägen`:`${fields.length} Schläge`;
}
function sortFieldList(){
  const list=document.getElementById('field-list');
  const criterion=document.getElementById('field-sort').value;
  const compareText=(a,b)=>a.localeCompare(b,'de',{numeric:true,sensitivity:'base'});
  const sorted=[...fields].sort((a,b)=>{
    let comparison=0;
    if(criterion==='next')comparison=compareText(fieldPlanning[a.id].next,fieldPlanning[b.id].next);
    else if(criterion==='crop')comparison=compareText(a.crop,b.crop);
    else if(criterion==='area')comparison=parseFloat(b.area.replace(',','.'))-parseFloat(a.area.replace(',','.'));
    else comparison=compareText(a.name,b.name);
    return comparison||compareText(a.name,b.name)||a.id-b.id;
  });
  // Vorhandene Karten verschieben, damit Auswahl und aufgeklappte Einträge erhalten bleiben.
  sorted.forEach(field=>list.append(document.getElementById('field-card-'+field.id)));
}
sortFieldList();
document.getElementById('field-map-content').innerHTML=landscape('fields').replace(/<\/svg>$/,fieldLabelLayer()+'</svg>');
function highlightField(id) {
  document.querySelectorAll('#fields .field-shape').forEach(el=> {
    const active=Number(el.dataset.field)===id;
    el.classList.toggle('selected',active);
    el.setAttribute('aria-pressed',String(active))
  }
  );
  document.querySelectorAll('.field-card').forEach(el=>el.classList.toggle('selected',el.id==='field-card-'+id));
 }
let lastMapFieldId=null;
function selectField(id) {
  if(document.getElementById('field-card-'+id).hidden){document.getElementById('field-search').value='';filterFieldList();}
  highlightField(id);
  document.querySelectorAll('.field-card').forEach(card=>{card.open=card.id==='field-card-'+id;});
  document.getElementById('field-card-'+id).scrollIntoView( {
    block:'nearest',behavior:'smooth'
  }
  )
}
function handleFieldMapClick(id){
  if(lastMapFieldId===id){
    lastMapFieldId=null;
    openFieldRecord(id);
    return;
  }
  lastMapFieldId=id;
  selectField(id);
}
function showField(id) {
  selectField(id);
  const f=fields.find(f=>f.id===id);
  document.getElementById('detailTitle').textContent=f.name;
  document.getElementById('detailArea').textContent=f.crop+' · '+f.area;
  document.getElementById('detailRows').innerHTML=[['Auftrag',f.task],['Bearbeitung',f.note],['Roboter',f.robots.map(id=>'Roboter '+id).join(', ')||'Keine zugewiesen']].map(([k,v])=>`<div class="dialogrow">
    <span>${k}</span>
    <strong>${v}</strong>
    </div>`).join('');
  document.getElementById('details').showModal()
}
document.querySelectorAll('#fields .field-shape').forEach(el=> {
  el.setAttribute('aria-pressed',String(el.dataset.field==='1'));
  el.addEventListener('click',()=>handleFieldMapClick(Number(el.dataset.field)));
  el.addEventListener('keydown',e=> {
    if(e.key==='Enter'||e.key===' ') {
      e.preventDefault();
      selectField(Number(el.dataset.field))
    }
  }
  )
}
);
const managementPeriods = {
  day: {
    caption: 'Tagesauswertung · Sa., 28. November 2026',
    insight: 'Heute wurden 26,4 ha bewirtschaftet. 5 Aufträge sind erledigt, 3 noch offen.',
    metrics: {
      area: { value: '26,4 ha', comparison: '+10 % zum Tagesziel', note: '5 Schläge fertig · 2 in Arbeit' },
      yield: { value: '7,1 t/ha', comparison: '+2,9 % zum Tagesmittel', note: 'Weizen · Ernte 2026' },
      contribution: { value: '312 €/ha', comparison: '+4,7 % gegenüber 2025', note: 'Erlös abzüglich Kosten' },
      revenue: { value: '410 €/ha', comparison: '+5,1 % gegenüber 2025', note: 'Ernteerlös je Hektar' },
      costs: { value: '98 €/ha', comparison: '−2,0 % gegenüber 2025', note: 'Maschinen-, Direkt- und sonstige Kosten' },
      orders: { value: '3 offen · 5 erledigt', comparison: '5 Aufträge abgeschlossen', note: '2 Aufträge noch in Arbeit' },
      robotFuel: { value: '71 L', comparison: '−7 % zum Tagesmittel', note: '6 Roboter · 1,7 L je Betriebsstunde' },
      outageRate: { value: '2,9 %', comparison: '1 aktive Störung', note: 'Roboter 1 · Festgefahren' },
      robotDowntime: { value: '2 h 5 min', comparison: '2 Roboter hatten Unterbrechungen', note: 'Roboter 1: 1 h 20 min Stillstand' },
      robotMaintenance: { value: '1', comparison: 'Wartung im gewählten Zeitraum', note: 'Abgeschlossene Servicearbeiten' },
      robotErrors: { value: '2', comparison: 'Fehlermeldungen im Zeitraum', note: 'Roboter 1 · Festgefahren' },
      robotOutages: { value: '1', comparison: 'Ausfälle im gewählten Zeitraum', note: 'Roboter 1 · Festgefahren' },
      robotAgbot1: { runtime: '6 h 30 min', fuel: '12 L', downtime: '1 h 20 min' },
      robotAgbot2: { runtime: '6 h 15 min', fuel: '11 L', downtime: '20 min' },
      robotFarmDroid1: { runtime: '6 h 25 min', fuel: '9 L', downtime: '10 min' },
      robotFarmDroid2: { runtime: '6 h 10 min', fuel: '10 L', downtime: '15 min' },
      robotJohnDeere: { runtime: '6 h 20 min', fuel: '14 L', downtime: '0 min' },
      robotClaas: { runtime: '6 h 35 min', fuel: '15 L', downtime: '0 min' },
    },
    utilization: { overall: 82, robots: { 1: 72, 2: 86, 3: 91, 4: 67, 5: 78, 6: 98 } },
  },
  week: {
    caption: 'Wochenauswertung · KW 48 · 23.–29. November 2026',
    insight: 'Diese Woche wurden 164,0 ha bewirtschaftet. 36 Aufträge sind erledigt, 7 noch offen.',
    metrics: {
      area: { value: '164,0 ha', comparison: '+9,3 % zur Vorwoche', note: '8 Schläge bearbeitet · 3 abgeschlossen' },
      yield: { value: '7,4 t/ha', comparison: '+3,1 % zur Vorwoche', note: 'Weizen · Ernte 2026' },
      contribution: { value: '324 €/ha', comparison: '+3,8 % zur Vorwoche', note: 'Erlös abzüglich Kosten' },
      revenue: { value: '438 €/ha', comparison: '+4,2 % zur Vorwoche', note: 'Ernteerlös je Hektar' },
      costs: { value: '114 €/ha', comparison: '−1,7 % zur Vorwoche', note: 'Maschinen-, Direkt- und sonstige Kosten' },
      orders: { value: '7 offen · 36 erledigt', comparison: '36 Aufträge abgeschlossen', note: '3 Aufträge noch in Arbeit' },
      robotFuel: { value: '492 L', comparison: '−6 % zur Vorwoche', note: '6 Roboter · 2,1 L je Betriebsstunde' },
      outageRate: { value: '4,6 %', comparison: '0,4 Prozentpunkte unter dem Grenzwert', note: 'Roboter 1 · Störung dokumentiert' },
      robotDowntime: { value: '12 h 5 min', comparison: '−1 h 10 min zur Vorwoche', note: 'Roboter 1: 5 h 30 min Stillstand' },
      robotMaintenance: { value: '2', comparison: 'Wartungen im gewählten Zeitraum', note: 'Abgeschlossene Servicearbeiten' },
      robotErrors: { value: '2', comparison: 'Fehlermeldungen im Zeitraum', note: 'Roboter 1 · Störung dokumentiert' },
      robotOutages: { value: '1', comparison: 'Ausfälle im gewählten Zeitraum', note: 'Roboter 1 · Festgefahren' },
      robotAgbot1: { runtime: '34 h', fuel: '84 L', downtime: '5 h 30 min' },
      robotAgbot2: { runtime: '32 h', fuel: '78 L', downtime: '2 h' },
      robotFarmDroid1: { runtime: '37 h', fuel: '61 L', downtime: '1 h 10 min' },
      robotFarmDroid2: { runtime: '36 h', fuel: '63 L', downtime: '2 h 10 min' },
      robotJohnDeere: { runtime: '35 h', fuel: '97 L', downtime: '45 min' },
      robotClaas: { runtime: '38 h', fuel: '109 L', downtime: '30 min' },
    },
    utilization: { overall: 79, robots: { 1: 76, 2: 83, 3: 89, 4: 72, 5: 78, 6: 76 } },
  },
  year: {
    caption: 'Jahresauswertung · Erntejahr 2026',
    insight: 'Im Erntejahr wurden 2.482 ha bewirtschaftet. Die Flotte erreichte im Mittel 77 % Auslastung.',
    metrics: {
      area: { value: '2.482 ha', comparison: '+6,1 % gegenüber 2025', note: '36 Schläge bewirtschaftet' },
      yield: { value: '7,6 t/ha', comparison: '+4,1 % gegenüber 2025', note: 'Weizen · Ernte 2026' },
      contribution: { value: '298 €/ha', comparison: '+3,4 % gegenüber 2025', note: 'Nach variablen Kosten' },
      revenue: { value: '458 €/ha', comparison: '+5,6 % gegenüber 2025', note: 'Ernteerlös je Hektar' },
      costs: { value: '160 €/ha', comparison: '+1,2 % gegenüber 2025', note: 'Maschinen-, Direkt- und sonstige Kosten' },
      orders: { value: '18 offen · 428 erledigt', comparison: '428 Aufträge abgeschlossen', note: 'Alle Aufträge im Erntejahr' },
      robotFuel: { value: '15.820 L', comparison: '−3,8 % gegenüber 2025', note: '6 Roboter · 2,0 L je Betriebsstunde' },
      outageRate: { value: '3,8 %', comparison: '1 relevanter Ausfall', note: 'Roboter 1 · Festgefahren' },
      robotDowntime: { value: '214 h', comparison: '−8 % gegenüber 2025', note: 'Stillstand über alle 6 Roboter' },
      robotMaintenance: { value: '11', comparison: 'Wartungen im Erntejahr', note: 'Abgeschlossene Servicearbeiten' },
      robotErrors: { value: '14', comparison: 'Fehlermeldungen im Erntejahr', note: 'Alle 6 Roboter' },
      robotOutages: { value: '6', comparison: 'Ausfälle im Erntejahr', note: 'Alle 6 Roboter' },
      robotAgbot1: { runtime: '1.420 h', fuel: '2.880 L', downtime: '68 h' },
      robotAgbot2: { runtime: '1.510 h', fuel: '2.960 L', downtime: '38 h' },
      robotFarmDroid1: { runtime: '1.720 h', fuel: '1.940 L', downtime: '24 h' },
      robotFarmDroid2: { runtime: '1.690 h', fuel: '2.020 L', downtime: '31 h' },
      robotJohnDeere: { runtime: '1.480 h', fuel: '3.010 L', downtime: '28 h' },
      robotClaas: { runtime: '1.560 h', fuel: '3.010 L', downtime: '25 h' },
    },
    utilization: { overall: 77, robots: { 1: 74, 2: 80, 3: 83, 4: 72, 5: 79, 6: 74 } },
  },
};

const managementLineData = {
  day: {
    labels: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
    costs: [
      { name: 'Maschinenkosten', color: '#365f7d', values: [52, 55, 51, 57, 54, 60, 58] },
      { name: 'Direktkosten', color: '#758999', values: [31, 32, 34, 33, 36, 35, 31] },
      { name: 'Sonstige Kosten', color: '#b0b8bd', values: [8, 9, 8, 9, 9, 10, 9] },
    ],
    fleet: [
      { name: 'Wartungen', color: '#365f7d', values: [0, 0, 1, 0, 0, 0, 1] },
      { name: 'Fehler', color: '#b17b35', values: [1, 0, 1, 1, 0, 1, 2] },
      { name: 'Ausfälle', color: '#a74747', values: [0, 0, 0, 1, 0, 0, 1] },
    ],
    orders: [
      { name: 'Offene Aufträge', color: '#b17b35', values: [5, 4, 4, 3, 3, 2, 3] },
      { name: 'Erledigte Aufträge', color: '#365f7d', values: [3, 4, 5, 4, 6, 5, 5] },
    ],
  },
  week: {
    labels: ['KW 43', 'KW 44', 'KW 45', 'KW 46', 'KW 47', 'KW 48'],
    costs: [
      { name: 'Maschinenkosten', color: '#365f7d', values: [61, 62, 59, 64, 63, 66] },
      { name: 'Direktkosten', color: '#758999', values: [39, 41, 40, 42, 43, 39] },
      { name: 'Sonstige Kosten', color: '#b0b8bd', values: [9, 10, 9, 11, 10, 9] },
    ],
    fleet: [
      { name: 'Wartungen', color: '#365f7d', values: [1, 0, 1, 0, 1, 2] },
      { name: 'Fehler', color: '#b17b35', values: [5, 3, 4, 2, 3, 2] },
      { name: 'Ausfälle', color: '#a74747', values: [0, 1, 0, 1, 0, 1] },
    ],
    orders: [
      { name: 'Offene Aufträge', color: '#b17b35', values: [15, 12, 10, 9, 8, 7] },
      { name: 'Erledigte Aufträge', color: '#365f7d', values: [24, 26, 29, 30, 31, 36] },
    ],
  },
  year: {
    labels: ['2022', '2023', '2024', '2025', '2026'],
    costs: [
      { name: 'Maschinenkosten', color: '#365f7d', values: [95, 94, 93, 91, 92] },
      { name: 'Direktkosten', color: '#758999', values: [48, 49, 50, 53, 54] },
      { name: 'Sonstige Kosten', color: '#b0b8bd', values: [12, 13, 13, 14, 14] },
    ],
    fleet: [
      { name: 'Wartungen', color: '#365f7d', values: [8, 9, 7, 10, 11] },
      { name: 'Fehler', color: '#b17b35', values: [18, 21, 17, 16, 14] },
      { name: 'Ausfälle', color: '#a74747', values: [12, 9, 8, 7, 6] },
    ],
    orders: [
      { name: 'Offene Aufträge', color: '#b17b35', values: [21, 18, 16, 20, 18] },
      { name: 'Erledigte Aufträge', color: '#365f7d', values: [310, 354, 390, 401, 428] },
    ],
  },
};

function managementLineChartData(periodKey, metricKey) {
  const periodData = managementLineData[periodKey];
  if (!periodData) throw new RangeError(`Unbekannter Auswertungszeitraum: ${periodKey}`);
  const category = metricKey === 'costs'
    ? 'costs'
    : metricKey === 'orders'
      ? 'orders'
      : ['robotMaintenance', 'robotErrors', 'robotOutages'].includes(metricKey)
        ? 'fleet'
        : null;
  if (!category) return null;
  return { ...periodData, series: periodData[category] };
}

function renderManagementLineChart(chart, data, unit, ariaLabel) {
  if (!data.labels.length || !data.series.length || data.series.some((series) =>
    series.values.length !== data.labels.length || series.values.some((value) => !Number.isFinite(value)))) {
    throw new Error('Die Daten für das Verwaltungsdiagramm sind unvollständig.');
  }
  const allValues = data.series.flatMap((series) => series.values);
  const step = unit === 'Anzahl'
    ? Math.max(1, Math.ceil(Math.max(...allValues) / 4))
    : Math.max(1, Math.ceil(Math.max(...allValues) / 40) * 10);
  const maximum = step * 4;
  const left = 52;
  const right = 624;
  const top = 20;
  const bottom = 170;
  const y = (value) => bottom - value / maximum * (bottom - top);
  const x = (index) => left + index * (right - left) / Math.max(data.labels.length - 1, 1);
  const grid = Array.from({ length: 5 }, (_, index) => {
    const value = maximum - step * index;
    const yPosition = y(value);
    return `<line x1="${left}" y1="${yPosition}" x2="${right}" y2="${yPosition}" stroke="#e1e5e8" stroke-width="1"/><text x="${left - 8}" y="${yPosition + 4}" text-anchor="end" fill="#657078" font-size="10">${value}</text>`;
  }).join('');
  const lines = data.series.map((series) => {
    const points = series.values.map((value, index) => `${x(index)},${y(value)}`).join(' ');
    const circles = series.values.map((value, index) =>
      `<circle cx="${x(index)}" cy="${y(value)}" r="3.5" fill="#fff" stroke="${series.color}" stroke-width="2"><title>${series.name}: ${data.labels[index]} · ${formatManagementTrendAmount(value, unit === '€/ha' ? unit : '')}</title></circle>`
    ).join('');
    return `<polyline points="${points}" fill="none" stroke="${series.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${circles}`;
  }).join('');
  const labels = data.labels.map((label, index) =>
    `<text x="${x(index)}" y="${bottom + 25}" text-anchor="middle" fill="#657078" font-size="10">${label}</text>`
  ).join('');
  const legend = data.series.map((series) =>
    `<span><i style="--management-series-color:${series.color}"></i>${series.name}</span>`
  ).join('');
  chart.classList.add('management-detail-line-chart');
  chart.setAttribute('aria-label', ariaLabel);
  chart.innerHTML = `<svg viewBox="0 0 640 215" role="presentation" aria-hidden="true"><text x="${left}" y="12" fill="#657078" font-size="10">${unit}</text>${grid}<line x1="${left}" y1="${top}" x2="${left}" y2="${bottom}" stroke="#aeb8bd" stroke-width="1"/><line x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}" stroke="#aeb8bd" stroke-width="1"/>${lines}${labels}</svg><div class="management-detail-chart-legend">${legend}</div>`;
}

function setManagementPeriod(period) {
  const selectedPeriod = managementPeriods[period];
  if (!selectedPeriod) throw new RangeError(`Unbekannter Auswertungszeitraum: ${period}`);

  const page = document.getElementById('verwaltung');
  if (!page) throw new Error('Die Verwaltungsseite ist nicht geladen.');
  page.querySelector('#management-period-caption').textContent = selectedPeriod.caption;
  page.querySelector('#management-insight').textContent = selectedPeriod.insight;
  page.querySelector('#management-period-select').value = period;
  Object.entries(selectedPeriod.metrics).forEach(([name, values]) => {
    const metric = page.querySelector(`[data-management-metric="${name}"]`);
    if (!metric) throw new Error(`Kennzahl fehlt in der Verwaltungsseite: ${name}`);
    Object.entries(values).forEach(([field, value]) => {
      const element = metric.querySelector(`[data-${field}]`);
      if (!element) throw new Error(`Kennzahlenfeld fehlt: ${name}.${field}`);
      element.textContent = value;
    });
  });
  Object.entries({ overall: selectedPeriod.utilization.overall, ...selectedPeriod.utilization.robots }).forEach(([id, value]) => {
    const row = page.querySelector(`[data-management-utilization="${id}"]`);
    if (!row) throw new Error(`Auslastungswert fehlt für ${id}.`);
    row.querySelector('[data-value]').textContent = `${value} %`;
    row.querySelector('.management-utilization-track i').style.width = `${value}%`;
  });
  renderManagementYieldChart();
}

const managementHarvestData = {
  wheat: { label: 'Weizen', yield: [6.7, 7.1, 6.9, 7.3, 7.6], revenue: [1720, 1890, 1815, 2040, 2210] },
  maize: { label: 'Mais', yield: [8.2, 8.6, 8.4, 8.9, 9.1], revenue: [1760, 1890, 1870, 2050, 2180] },
  rapeseed: { label: 'Raps', yield: [3.2, 3.5, 3.3, 3.7, 3.8], revenue: [1610, 1820, 1730, 2050, 2210] },
  sugarbeet: { label: 'Zuckerrüben', yield: [72, 76, 74, 79, 81], revenue: [3600, 3990, 3850, 4180, 4370] },
  barley: { label: 'Gerste', yield: [5.8, 6.2, 6.0, 6.4, 6.5], revenue: [1330, 1490, 1420, 1600, 1690] },
};

function renderManagementYieldChart() {
  const page = document.getElementById('verwaltung');
  if (!page) throw new Error('Die Verwaltungsseite ist nicht geladen.');
  const cropKey = page.querySelector('#management-crop-select').value;
  const measure = page.querySelector('#management-chart-measure').value;
  const crop = managementHarvestData[cropKey];
  if (!crop || !['yield', 'revenue'].includes(measure)) throw new RangeError('Ungültige Ertragsdiagramm-Auswahl.');
  const unit = measure === 'yield' ? 't/ha' : '€/ha';
  const measureLabel = measure === 'yield' ? 'Ertrag pro Hektar' : 'Umsatz pro Hektar';
  const values = crop[measure];
  const maximum = Math.max(...values);
  const chart = page.querySelector('#management-yield-chart');
  chart.setAttribute('aria-label', `${crop.label}: ${measureLabel}, Jahreswerte 2022 bis 2026`);
  chart.innerHTML = values.map((value, index) => {
    const amount = new Intl.NumberFormat('de-DE', { maximumFractionDigits: measure === 'yield' ? 1 : 0 }).format(value);
    const width = Math.max(12, Math.round(value / maximum * 100));
    return `<div class="management-yield-row ${index === values.length - 1 ? 'management-yield-current' : ''}"><span>${2022 + index}</span><div class="management-bar"><i style="width:${width}%"></i></div><strong>${amount} ${unit}</strong></div>`;
  }).join('');
  page.querySelector('#management-yield-description').textContent = `${crop.label} · ${measureLabel}`;
  page.querySelector('#management-yield-note').textContent = 'Schematische Jahreswerte für das ausgewählte Erntegut.';
}

function focusManagementSection(sectionId) {
  const page = document.getElementById('verwaltung');
  const results = page?.querySelector('#management-results');
  const section = page?.querySelector(`#${sectionId}`);
  if (!results || !section || !['management-farm-results', 'management-machine-results'].includes(sectionId)) {
    throw new RangeError(`Unbekannter Verwaltungsbereich: ${sectionId}`);
  }
  const targetTop = section.getBoundingClientRect().top - results.getBoundingClientRect().top + results.scrollTop;
  results.scrollTo({ top: targetTop, behavior: 'smooth' });
  page.querySelectorAll('[data-management-section]').forEach((button) => {
    const active = button.dataset.managementSection === sectionId;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'location');
    else button.removeAttribute('aria-current');
  });
}

const managementMetricDescriptions = {
  area: 'Die bewirtschaftete Fläche fasst die abgeschlossenen und noch laufenden Arbeiten zusammen.',
  yield: 'Der Ertrag pro Fläche stellt die geerntete Menge je Hektar dar und vergleicht sie mit dem Vorjahr.',
  contribution: 'Der Deckungsbeitrag zeigt den Erlös abzüglich der Kosten je Hektar.',
  revenue: 'Der Umsatz zeigt den Erlös aus dem Verkauf der Ernte je Hektar.',
  costs: 'Maschinen-, Direkt- und sonstige Kosten werden gemeinsam je Hektar dargestellt.',
  orders: 'Die Übersicht vergleicht offene und erledigte Aufträge im gewählten Zeitraum.',
  robotFuel: 'Der Kraftstoffverbrauch fasst die sechs Roboter zusammen und hilft, Abweichungen zwischen den Zeiträumen zu erkennen.',
  outageRate: 'Die Ausfallquote beschreibt den Anteil der Einsatzzeit, in dem Roboter durch Störungen nicht verfügbar waren.',
  robotDowntime: 'Die ungeplante Stillstandszeit summiert Störungen und Unterbrechungen aller sechs Roboter.',
  robotMaintenance: 'Die Zahl der durchgeführten Wartungen wird zusammen mit den aufgetretenen Fehlern und Ausfällen aller sechs Roboter gezeigt.',
  robotErrors: 'Die Zahl der aufgetretenen Fehler wird zusammen mit Wartungen und Ausfällen aller sechs Roboter gezeigt.',
  robotOutages: 'Die Zahl der Roboterausfälle wird zusammen mit Wartungen und Fehlern aller sechs Roboter gezeigt.',
};

function managementTrendValues(metricKey, periodKey) {
  const page = document.getElementById('verwaltung');
  const valueText = page.querySelector(`[data-management-detail-key="${metricKey}"] [data-value]`).textContent.trim();
  const duration = valueText.match(/^([\d.]+)\s*h\s*(\d+)\s*min$/);
  const token = valueText.match(/[\d.]+(?:,\d+)?/);
  if (!token) throw new Error(`Kennzahl kann nicht als Verlauf dargestellt werden: ${metricKey}`);
  const base = duration
    ? Number(duration[1].replace(/\./g, '')) * 60 + Number(duration[2])
    : Number(token[0].replace(/\./g, '').replace(',', '.'));
  const unit = duration ? 'duration' : valueText.slice(token.index + token[0].length).trim();
  const patterns = {
    day: { labels: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], factors: [0.73, 0.81, 0.9, 0.84, 0.96, 0.89, 1] },
    week: { labels: ['KW 43', 'KW 44', 'KW 45', 'KW 46', 'KW 47', 'KW 48'], factors: [0.78, 0.9, 0.86, 1.03, 0.94, 1] },
    year: { labels: ['2022', '2023', '2024', '2025', '2026'], factors: [0.8, 0.86, 0.92, 0.96, 1] },
  };
  const selected = patterns[periodKey];
  if (!selected) throw new RangeError(`Unbekannter Auswertungszeitraum: ${periodKey}`);
  return selected.labels.map((label, index) => ({ label, value: base * selected.factors[index], unit }));
}

function formatManagementTrendAmount(value, unit) {
  if (unit === 'duration') {
    const minutes = Math.round(value);
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
  }
  const maximumFractionDigits = value < 100 ? 1 : 0;
  const amount = new Intl.NumberFormat('de-DE', { maximumFractionDigits }).format(value);
  return unit ? `${amount} ${unit}` : amount;
}

function openManagementMetric(metricKey) {
  const page = document.getElementById('verwaltung');
  const card = page?.querySelector(`[data-management-detail-key="${metricKey}"]`);
  const description = managementMetricDescriptions[metricKey];
  if (!page || !card || !description) throw new RangeError(`Unbekannte Verwaltungskennzahl: ${metricKey}`);
  const periodKey = page.querySelector('#management-period-select').value;
  const currentValue = card.querySelector('[data-value]').textContent.trim();
  const chart = page.querySelector('#management-detail-chart');
  const lineData = managementLineChartData(periodKey, metricKey);
  chart.classList.remove('management-detail-line-chart');
  let chartCaption = `${managementPeriods[periodKey].caption} · aktueller Wert ${currentValue}. Der Verlauf ist eine schematische Darstellung der Beispieldaten.`;
  if (lineData) {
    const unit = metricKey === 'costs' ? '€/ha' : 'Anzahl';
    if (unit === 'Anzahl' && lineData.series.some((item) => item.values.some((value) => !Number.isInteger(value)))) {
      throw new Error('Roboterereignisse müssen als ganze Zahlen dargestellt werden.');
    }
    renderManagementLineChart(
      chart,
      lineData,
      unit,
      `${card.querySelector('h2').textContent}: gemeinsamer Verlauf für ${lineData.labels.length} Zeitpunkte`
    );
    const latestValues = lineData.series.map((item) => {
      const value = item.values[item.values.length - 1];
      return `${item.name}: ${unit === 'Anzahl' ? value : formatManagementTrendAmount(value, unit)}`;
    });
    chartCaption = `${managementPeriods[periodKey].caption} · aktueller Wert ${currentValue}. ${latestValues.join(' · ')}. Schematische Beispieldaten.`;
  } else {
    const series = managementTrendValues(metricKey, periodKey);
    const maximum = Math.max(...series.map((item) => item.value));
    chart.setAttribute('aria-label', `${card.querySelector('h2').textContent}: Verlauf ${managementPeriods[periodKey].caption}`);
    chart.innerHTML = series.map((item) => {
      const height = Math.max(12, Math.round(item.value / maximum * 100));
      const amount = formatManagementTrendAmount(item.value, item.unit);
      return `<div class="management-detail-bar"><strong>${amount}</strong><i style="height:${height}%"></i><span>${item.label}</span></div>`;
    }).join('');
  }
  page.querySelector('#management-detail-title').textContent = card.querySelector('h2').textContent;
  page.querySelector('#management-detail-description').textContent = description;
  page.querySelector('#management-detail-caption').textContent = chartCaption;
  const route = metricKey.startsWith('robot') || metricKey === 'outageRate'
    ? '<a class="management-link" href="#roboterverwaltung" onclick="closeManagementDialogs()">Flottenmanagement öffnen →</a>'
    : '<a class="management-link" href="#ackerschlagskarte" onclick="closeManagementDialogs()">Ackerschläge öffnen →</a>';
  page.querySelector('#management-detail-actions').innerHTML = route;
  page.querySelector('#management-detail-dialog').showModal();
}

function openManagementAnalysis() {
  const page = document.getElementById('verwaltung');
  const periodKey = page?.querySelector('#management-period-select').value;
  const period = managementPeriods[periodKey];
  if (!page || !period) throw new Error('Die Verwaltungsanalyse ist nicht verfügbar.');
  const area = period.metrics.area.value;
  const yieldValue = period.metrics.yield.value;
  const revenue = period.metrics.revenue.value;
  const costs = period.metrics.costs.value;
  const utilization = period.utilization.overall;
  page.querySelector('#management-analysis-summary').textContent =
    `${period.caption}: ${area} bewirtschaftet, Weizenertrag ${yieldValue}, Erlös ${revenue} und Kosten ${costs}. Die mittlere Flottenauslastung liegt bei ${utilization} %. Die Beispieldaten weisen Roboter 1 als festgefahren aus; für AgBot 2 steht ein Ölfilterwechsel an.`;
  page.querySelector('#management-analysis-dialog').showModal();
}

function closeManagementDialogs() {
  document.querySelectorAll('#management-detail-dialog, #management-analysis-dialog').forEach((dialog) => {
    if (dialog.open) dialog.close();
  });
}

document.getElementById('verwaltung').addEventListener('click', (event) => {
  const card = event.target.closest('[data-management-detail-key]');
  if (card) openManagementMetric(card.dataset.managementDetailKey);
});
document.getElementById('verwaltung').addEventListener('keydown', (event) => {
  const card = event.target.closest('[data-management-detail-key]');
  if (card && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    openManagementMetric(card.dataset.managementDetailKey);
  }
});

function route()  {
  const requested = location.hash.slice(1) || userAccount.startPage;
  const accountMatch=requested.match(/^konto-(profil|einstellungen|benutzerverwaltung|logout)$/);
  const detailMatch=requested.match(/^aufgabe-(\d+)$/);
  const robotMatch=requested.match(/^roboter-(\d+)$/);
  const robotPlanMatch=requested.match(/^roboter-plan-(\d+)$/);
  const robotMonitoringMatch=requested.match(/^roboter-monitoring-(\d+)$/);
  const robotMaintenanceMatch=requested.match(/^roboter-maintenance-(\d+)$/);
  const page = userDemoSignedOut||accountMatch?'benutzerkonto':robotPlanMatch||robotMonitoringMatch||robotMaintenanceMatch||robotMatch?'roboterdetail':detailMatch?'aufgabendetail':['home', 'wetter', 'fehler', 'ackerschlagskarte', 'roboterverwaltung', 'auftragsverwaltung', 'verwaltung', 'arbeitsspeicher'].includes(requested) ? requested : 'home';
  if(page!=='ackerschlagskarte'&&document.body.classList.contains('field-record-open'))closeFieldRecord();
  const area=page==='benutzerkonto'?'account':page==='wetter'?'home':['roboterdetail','robotereinsatz','fehler'].includes(page)?'roboterverwaltung':['arbeitsspeicher','aufgabendetail'].includes(page)?'auftragsverwaltung':page;
  document.body.dataset.area=area;
  const sections =  {
    benutzerkonto:'benutzerkonto', robotereinsatz:'robotereinsatz', home: 'home', wetter: 'wetter', fehler: 'fehler', ackerschlagskarte: 'fields', roboterverwaltung: 'roboterverwaltung', auftragsverwaltung: 'auftragsverwaltung', verwaltung: 'verwaltung', arbeitsspeicher: 'arbeitsspeicher', aufgabendetail: 'aufgabendetail', roboterdetail: 'roboterdetail'
  }
  ;
  if(robotPlanMatch&&window.robotProfileReady)renderRobotOrdersPage(Number(robotPlanMatch[1]));
  if(robotMonitoringMatch&&window.robotProfileReady)renderRobotMonitoringPage(Number(robotMonitoringMatch[1]));
  if(robotMaintenanceMatch&&window.robotProfileReady)renderRobotMaintenancePage(Number(robotMaintenanceMatch[1]));
  if(robotMatch&&window.robotProfileReady)renderRobotProfile(Number(robotMatch[1]));
  if(page==='wetter')renderOverviewWeather();
  if(page==='fehler')renderFaultOverview();
  if(page==='benutzerkonto')renderUserAccountPage(accountMatch?.[1]||'logout');
  closeUserMenu();
  Object.entries(sections).forEach(([name, id]) =>  {
    document.getElementById(id).hidden = name !== page;
  }
  );
  if(window.robotProfileReady)syncCaseTouchscreen();
  document.querySelectorAll('nav a').forEach(link =>  {
    const active = link.dataset.page === area;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  );
}
window.addEventListener('hashchange',route);
setManagementPeriod('day');
document.querySelector('header nav').addEventListener('click', (event) => {
  const link = event.target.closest('a[data-page]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const destination = link.getAttribute('href');
  if (!destination || !destination.startsWith('#')) return;
  event.preventDefault();
  if(document.body.dataset.area===link.dataset.page&&location.hash===destination){
    resetNavigationPage(link.dataset.page);
    return;
  }
  location.hash = destination.slice(1);
});
function resetNavigationPage(page){
  if(page==='home'){
    setOverviewWeatherSelection('farm');
    if(typeof overview.focusMapPoint==='function')overview.focusMapPoint(.5,.5,1);
  }else if(page==='ackerschlagskarte'){
    closeFieldRecord();
    closeFieldPlanner();
    const details=document.getElementById('details');
    if(details.open)details.close();
    selectField(1);
  }
}
window.addEventListener('hashchange',()=>{const match=location.hash.match(/^#aufgabe-(\d+)$/);if(match&&window.dispatchReady)renderTaskOverview(Number(match[1]));});
route();
function enableMap(container) {
  container.classList.add('map-viewport');
  container.querySelectorAll('.maptools').forEach(el=>el.remove());
  const scene=document.createElement('div');
  scene.className='map-scene';
  const source=container.querySelector('#field-map-content');
  if(source) {
    while(source.firstChild)scene.append(source.firstChild);
    source.remove()
  }
  else Array.from(container.children).filter(el=>el.matches('svg,.pin')).forEach(el=>scene.append(el));
  container.prepend(scene);
  const controls=document.createElement('div');
  controls.className='map-controls';
  controls.innerHTML=`<button type="button" aria-label="Karte vergrößern" title="Vergrößern">+</button>
    <button type="button" aria-label="Karte verkleinern" title="Verkleinern">−</button>
    <button type="button" aria-label="Kartenansicht zurücksetzen" title="Ansicht zurücksetzen">↺</button>`;
  container.append(controls);
  const expand=document.createElement('button');
  expand.type='button';expand.className='map-expand';expand.textContent='⤢';expand.title='Karte auf ganze Seite vergrößern';expand.setAttribute('aria-label',expand.title);expand.setAttribute('aria-pressed','false');
  expand.onclick=()=>{const active=container.classList.toggle('map-expanded');expand.textContent=active?'⤡':'⤢';expand.title=active?'Zur ursprünglichen Kartenansicht':'Karte auf ganze Seite vergrößern';expand.setAttribute('aria-label',expand.title);expand.setAttribute('aria-pressed',String(active));requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));};
  container.append(expand);
  const [plus,minus,reset]=controls.children;
  let scale=1,x=0,y=0,drag=null,suppressClick=false;
  // Touch-Pointer werden separat verfolgt, damit zwei Finger gleichzeitig
  // zoomen können, ohne die bestehende Einfinger-Navigation zu stören.
  const touchPointers=new Map();
  let pinch=null;
  const proportional = container.id === 'overview' || container.id === 'dispatch-map' || container.id === 'task-route-map' || container.id === 'record-map' || container.id === 'task-overview-map' || container.id === 'robot-profile-map' || container.id === 'robot-plan-map' || container.classList.contains('fleet-robot-map');
  let aspect=Number(container.dataset.aspect) || 1040/900;
  let mapWidth=0,mapHeight=0,offsetX=0,offsetY=0;
  function render() {
    const w=container.clientWidth,h=container.clientHeight;
    aspect=Number(container.dataset.aspect)||1040/900;
    if (proportional) {
      // Fit the map and its marker layer together, preserving the 1040:900 ratio.
      mapWidth = Math.min(w, h * aspect);
      mapHeight = mapWidth / aspect;
      offsetX = (w - mapWidth) / 2;
      offsetY = (h - mapHeight) / 2;
      scene.style.inset = 'auto';
      scene.style.width = `${mapWidth}px`;
      scene.style.height = `${mapHeight}px`;
      scene.style.left = `${offsetX}px`;
      scene.style.top = `${offsetY}px`;
      x = mapWidth * scale <= w ? (mapWidth - mapWidth * scale) / 2
        : Math.max(w - offsetX - mapWidth * scale, Math.min(-offsetX, x));
      y = mapHeight * scale <= h ? (mapHeight - mapHeight * scale) / 2
        : Math.max(h - offsetY - mapHeight * scale, Math.min(-offsetY, y));
    } else {
      x=Math.max(w*(1-scale),Math.min(0,x));
      y=Math.max(h*(1-scale),Math.min(0,y));
    }
    scene.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
    container.mapZoomLevel=scale;
    plus.disabled=scale>=4;
    minus.disabled=scale<=1
  }
  function zoom(factor,cx=container.clientWidth/2,cy=container.clientHeight/2) {
    const next=Math.max(1,Math.min(4,scale*factor));
    const localX = cx - offsetX;
    const localY = cy - offsetY;
    x=localX-(localX-x)*next/scale;
    y=localY-(localY-y)*next/scale;
    scale=next;
    render()
  }
  container.focusMapPoint=(pointX,pointY,zoomLevel=3)=>{
    render();
    scale=Math.max(1,Math.min(4,zoomLevel));
    const width=proportional?mapWidth:container.clientWidth;
    const height=proportional?mapHeight:container.clientHeight;
    x=container.clientWidth/2-offsetX-pointX*width*scale;
    y=container.clientHeight/2-offsetY-pointY*height*scale;
    render();
  };
  plus.onclick=()=>zoom(1.35);
  minus.onclick=()=>zoom(1/1.35);
  reset.onclick=()=> {
    scale=1;
    x=y=0;
    render()
  }
  ;
  container.addEventListener('wheel',e=> {
    e.preventDefault();
    const r=container.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY*.002),e.clientX-r.left,e.clientY-r.top)
  }
  , {
    passive:false
  }
  );
  function pointerDistance(a,b){return Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY)}
  function pointerCenter(a,b){return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2}}
  function startPinch(){
    const points=[...touchPointers.values()];
    if(points.length<2)return;
    const [first,second]=points;
    const center=pointerCenter(first,second),rect=container.getBoundingClientRect();
    const localCenter={x:center.x-rect.left,y:center.y-rect.top};
    pinch={distance:pointerDistance(first,second),scale,startX:x,startY:y,
      focalX:(localCenter.x-offsetX-x)/scale,focalY:(localCenter.y-offsetY-y)/scale};
    drag=null;
    container.classList.remove('dragging');
    suppressClick=true;
  }
  function updatePinch(){
    if(!pinch||touchPointers.size<2)return;
    const [first,second]=[...touchPointers.values()];
    const rect=container.getBoundingClientRect(),center=pointerCenter(first,second);
    const distance=pointerDistance(first,second);
    const next=Math.max(1,Math.min(4,pinch.scale*distance/pinch.distance));
    const centerX=center.x-rect.left,centerY=center.y-rect.top;
    scale=next;
    x=centerX-offsetX-pinch.focalX*scale;
    y=centerY-offsetY-pinch.focalY*scale;
    render();
  }
  container.addEventListener('pointerdown',e=> {
    if(e.target.closest('.map-controls,.map-expand')||e.button!==0)return;
    if(e.pointerType==='touch'){
      touchPointers.set(e.pointerId,e);
      if(touchPointers.size===2){
        startPinch();
        return;
      }
    }
    drag= {
      id:e.pointerId,x:e.clientX,y:e.clientY,startX:x,startY:y,moved:false
    }
    ;
    suppressClick=false
  }
  );
  container.addEventListener('pointermove',e=> {
    if(e.pointerType==='touch'){
      if(touchPointers.has(e.pointerId))touchPointers.set(e.pointerId,e);
      if(pinch){
        if(e.cancelable)e.preventDefault();
        updatePinch();
        return;
      }
    }
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)>5) {
      drag.moved=true;
      // Bei echten Touch-Pointern ist der Pointer aktiv. Die Abfrage schützt
      // zusätzlich eingebettete Vorschauen und automatisierte Pointer-Tests.
      try{container.setPointerCapture(e.pointerId)}catch{}
      container.classList.add('dragging')
    }
    if(drag.moved) {
      x=drag.startX+dx;
      y=drag.startY+dy;
      render()
    }
  }
  );
  function finish(e) {
    if(e.pointerType==='touch'){
      touchPointers.delete(e.pointerId);
      if(pinch&&touchPointers.size<2){pinch=null;}
      if(!drag||drag.id!==e.pointerId)return;
    }
    if(!drag||drag.id!==e.pointerId)return;
    suppressClick=drag.moved;
    drag=null;
    container.classList.remove('dragging');
    if(container.hasPointerCapture(e.pointerId))container.releasePointerCapture(e.pointerId)
  }
  container.addEventListener('pointerup',finish);
  container.addEventListener('pointercancel',finish);
  container.addEventListener('lostpointercapture',e=>{
    if(e.pointerType==='touch'){
      touchPointers.delete(e.pointerId);
      if(touchPointers.size<2)pinch=null;
    }
  });
  container.addEventListener('click',e=> {
    if(suppressClick) {
      e.preventDefault();
      e.stopImmediatePropagation();
      suppressClick=false
    }
  }
  ,true);
  new ResizeObserver(()=> {
    if(container.clientWidth&&container.clientHeight)render()
  }
  ).observe(container);
  window.addEventListener('roboplan-viewport-resize',()=>requestAnimationFrame(()=>{
    if(container.clientWidth&&container.clientHeight)render();
  }),{passive:true});
  render();
}
document.querySelectorAll('#overview,.field-map').forEach(enableMap);

// Flottenmanagement: gemeinsame Roboterdaten, ergänzte Demo-Betriebszustände.
const fleetOperatingStates={1:{kind:'error',label:'Festgefahren',detail:'Festgefahren · Eingriff nötig'},5:{kind:'maintenance',label:'Wartung',detail:'Inspektion auf dem Hof'},6:{kind:'setup',label:'Rüstzeit',detail:'Sämaschine anbauen'}};
const fleetImplements=[
  {id:'AG–001',name:'HORSCH Terrano 3 FX · 1',type:'Universalgrubber',width:'3,0 m',depth:'5–30 cm',work:'Flach grubbern · Tief grubbern',image:'assets/Anbaugeräte/HORSCH_Terrano_3_FX.png'},
  {id:'AG–004',name:'HORSCH Terrano 3 FX · 2',type:'Universalgrubber',width:'3,0 m',depth:'5–30 cm',work:'Flach grubbern · Tief grubbern',image:'assets/Anbaugeräte/HORSCH_Terrano_3_FX.png'},
  {id:'AG–005',name:'Einböck TAIFUN 500',type:'Federzinken-Leichtgrubber',width:'5,0 m',depth:'Bis 15 cm · abhängig von Scharen und Boden',work:'Flach grubbern · Saatbettbereitung',image:'assets/Anbaugeräte/Einböck_TAIFUN_500.png'},
  {id:'AG–006',name:'LEMKEN Smaragd 9/300',type:'Grubber',width:'3,0 m',depth:'Mechanisch einstellbar · flacher Einsatz vorgesehen',work:'Flach grubbern',image:'assets/Anbaugeräte/LEMKEN_Smaragd_9_300.png'},
  {id:'AG–002',name:'LEMKEN Saphir 9/300',type:'Drillmaschine',width:'3,0 m',depthLabel:'Saatgut-Ablagetiefe',depth:'Über Schardruck und Tiefenführung einstellbar',work:'Säen / Drillen',image:'assets/Anbaugeräte/LEMKEN_Saphir_9_300.png'},
  {id:'AG–007',name:'AMAZONE Cataya 3000 Super',type:'Drillmaschine',width:'3,0 m',depthLabel:'Saatgut-Ablagetiefe',depth:'0–6 cm · mit TwinTeC special',configuration:'TwinTeC special-Doppelscheibenschare',work:'Säen / Drillen',image:'assets/Anbaugeräte/AMAZONE_Cataya_3000_Super.png'},
  {id:'AG–008',name:'AMAZONE Cirrus 6003-2',type:'Drillmaschine',width:'6,0 m',depthLabel:'Saatgut-Ablagetiefe',depth:'Zentral einstellbar · abhängig von der Scharausstattung',work:'Säen / Drillen',image:'assets/Anbaugeräte/AMAzone_Cirrus_6003-2.png'},
  {id:'AG–009',name:'TREFFLER TS 620 M3',type:'Striegel',width:'6,20 m',depth:'Einstellungs- und bodenabhängig',configuration:'Präzisions-Zinkenstriegel · Eingriff über Zinkendruck und Stützräder',work:'Striegeln',image:'assets/Anbaugeräte/TREFFLER_TS_620_M3.png'},
  {id:'AG–010',name:'Einböck CHOPSTAR-TWIN',type:'Hackgerät',width:null,depth:'Stufenlos über Tastrad und Kurbel einstellbar',work:'Hacken',image:'assets/Anbaugeräte/Einböck_CHOPSTAR-TWIN.webp'},
  {id:'AG–003',name:'Einböck CHOPSTAR-ONE',type:'Hackgerät',width:null,depth:'Stufenlos über Tastrad und Kurbel einstellbar',work:'Hacken',image:'assets/Anbaugeräte/Einböck_CHOPSTAR-ONE.png'}
];
// Aktuell angebaute Geräte; geplante Aufgaben ändern den Ist-Zustand nicht.
const fleetMountedImplements={1:'AG–003',4:'AG–002',5:null,6:null};
const customerNames=['Agrarhof Albers','Auenhof','Bauernhof Becker','Birkenhof','Gut Sonnenhof','Hof Grünpark','Hof Lindenberg','Landwirtschaft Meyer','Sonnenacker','Südhof'].sort((a,b)=>a.localeCompare(b,'de'));

// Disposition: lokale, bearbeitbare Zeitplanung mit beispielhaften Dauern.
const dispatchTasks = [
  {id:1,field:2,operation:'Grubbern flach',speed:14,depth:5,robot:null,implementId:'AG–001'},
  {id:2,field:7,operation:'Grubbern tief',speed:12,depth:20,priority:'week',robot:null},
  {id:3,field:3,operation:'Säen',harvestYear:2026,applicationMap:true,seedRate:3200000,robot:4,implementId:'AG–007'},
  {id:4,field:8,operation:'Säen',harvestYear:2026,applicationMap:true,seedRate:3200000,priority:'month',robot:null},
  {id:5,field:1,operation:'Hacken',robot:2,implementId:'integrated'},
  {id:6,field:4,operation:'Hacken',robot:2,implementId:'integrated'}
];
const dispatchRobots=fleetVehicles;
let dispatchDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function currentBerlinDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function shiftDispatchDate(date,days){const [year,month,day]=date.split('-').map(Number);return new Date(Date.UTC(year,month-1,day+days)).toISOString().slice(0,10);}
function createHistoricalFieldTasks(){
  const tasks=[];
  [2025,2024,2023].forEach(year=>fields.forEach(field=>{
    const record=fieldRecordForYear(field.id,year),rowCrop=['Zuckerrüben','Mais','Kartoffeln'].includes(record.crop);
    const operations=[
      {operation:'Säen',date:`${year}-03-20`,speed:10,robot:6,implementId:'AG–007',applicationMap:true,seedRate:3200000},
      {operation:rowCrop?'Hacken':'Striegeln',date:`${year}-06-15`,speed:rowCrop?5:7,robot:rowCrop?2:5,implementId:rowCrop?'integrated':'AG–009'},
      {operation:'Ernte',date:`${year}-08-20`,speed:8,robot:null}
    ];
    operations.forEach((work,index)=>{
      const id=10000+(2025-year)*1000+field.id*10+index+1;
      const {date,...details}=work;
      tasks.push({id,field:field.id,name:`${field.name} - ${work.operation} ${year}`,customer:'Hof Grünpark',priority:'flexible',createdOn:date,dueDate:date,plannedEndDate:date,harvestYear:year,crop:record.crop,...details});
    });
  }));
  return tasks;
}
const historicalDispatchTasks=[
  {id:101,field:1,operation:'Hacken',name:'Hinterm Haus - Hacken',customer:'Hof Grünpark',priority:'week',createdOn:shiftDispatchDate(currentBerlinDate(),-35),dueDate:shiftDispatchDate(currentBerlinDate(),-28),plannedEndDate:shiftDispatchDate(currentBerlinDate(),-30),harvestYear:2026,speed:5,robot:2,implementId:'integrated'},
  {id:102,field:4,operation:'Grubbern flach',name:'Bachwiese - Grubbern flach',customer:'Hof Grünpark',priority:'month',createdOn:shiftDispatchDate(currentBerlinDate(),-32),dueDate:shiftDispatchDate(currentBerlinDate(),-25),plannedEndDate:shiftDispatchDate(currentBerlinDate(),-27),harvestYear:2026,speed:14,depth:5,robot:5,implementId:'AG–001'},
  {id:103,field:8,operation:'Säen',name:'Sonnenstück - Säen',customer:'Hof Grünpark',priority:'month',createdOn:shiftDispatchDate(currentBerlinDate(),-24),dueDate:shiftDispatchDate(currentBerlinDate(),-17),plannedEndDate:shiftDispatchDate(currentBerlinDate(),-19),harvestYear:2026,crop:'Winterweizen',speed:10,robot:6,implementId:'AG–007',applicationMap:true,seedRate:3200000},
  {id:104,field:6,operation:'Striegeln',name:'Lange Wiese - Striegeln',customer:'Hof Grünpark',priority:'week',createdOn:shiftDispatchDate(currentBerlinDate(),-18),dueDate:shiftDispatchDate(currentBerlinDate(),-11),plannedEndDate:shiftDispatchDate(currentBerlinDate(),-12),harvestYear:2026,speed:5,robot:5,implementId:'AG–009'},
  ...createHistoricalFieldTasks()
];
document.querySelectorAll('[data-overview-robot]').forEach(card=>{const robot=data.find(item=>item.id===Number(card.dataset.overviewRobot)),badge=card.querySelector('.badge');if(robot&&badge&&!robotSystemAlert(robot.id))badge.innerHTML=`● &nbsp; ${escapeHtml(robotOperationalLabel(robot))}`;});
// Die historische Auftragsliste soll für jeden Roboter beispielhafte Einträge enthalten.
fleetVehicles.forEach(vehicle=>{
  if(historicalDispatchTasks.some(task=>task.robot===vehicle.id))return;
  const unassigned=historicalDispatchTasks.find(task=>!task.robot);
  if(unassigned)unassigned.robot=vehicle.id;
});
const dispatchClockMinutes=()=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());return Number(parts.find(part=>part.type==='hour')?.value||0)*60+Number(parts.find(part=>part.type==='minute')?.value||0);};
let planAccepted=false,selectedDispatchRobot=5,selectedDispatchTask=null,scheduleOffset=Math.max(360,Math.min(3600,dispatchClockMinutes()-60)),scheduleSpan=720;
const scheduleTotalMinutes=4320;
let scheduleScrollFrame=0;
let planProposalSnapshot=null,committedDispatchPlan=null,planDragState=null,planDragFrame=0,planClickBlockedUntil=0,planEditUndo=null;
const dispatchPlanStorageKey='roboplan-dispatch-plan-v1',dispatchHistoryStorageKey='roboplan-dispatch-history-v1';
function dispatchTimeValue(minutes){return Number.isFinite(Number(minutes))?minuteClock(Number(minutes)):'';}
function dispatchTimeMinutes(value){if(!/^\d{2}:\d{2}$/.test(value||''))return null;const [hour,minute]=value.split(':').map(Number);return hour*60+minute;}
function dispatchDateForAbsolute(minutes){return shiftDispatchDate(dispatchDate,Math.floor(Number(minutes)/1440));}
function dispatchAbsoluteFromDateTime(date,time){const minute=dispatchTimeMinutes(time);if(minute===null||!validDispatchDate(date))return null;const base=new Date(dispatchDate+'T12:00:00Z').getTime(),chosen=new Date(date+'T12:00:00Z').getTime();return Math.round((chosen-base)/86400000)*1440+minute;}
function suggestedDispatchStart(task,robotId=null){
  const priorityBase={immediate:480,week:540,month:600,flexible:510}[task.priority]??510;
  const robot=robotId&&dispatchRobots.find(item=>item.id===Number(robotId));
  const queue=robot?dispatchTasks.filter(item=>item.robot===robot.id&&item.id!==task.id):[];
  const queueEnd=robot&&queue.length?buildRobotSchedule(robot,queue).end:480;
  return Math.max(priorityBase,dispatchClockMinutes()+15,queueEnd);
}
function dispatchPlanConflict(task,robotId,plannedStart,implementId){
  if(!Number.isFinite(plannedStart)||!robotId)return null;
  const robot=dispatchRobots.find(item=>item.id===Number(robotId));if(!robot)return null;
  const duration=dispatchDuration({...task,robot:robot.id,implementId});
  const existing=dispatchTasks.filter(item=>item.id!==task.id&&item.robot===robot.id);
  const schedule=buildRobotSchedule(robot,existing);
  let recommendation=plannedStart,conflict=false;
  for(const segment of schedule.segments.filter(item=>item.kind==='work')){
    const overlaps=plannedStart<segment.start+segment.duration&&plannedStart+duration>segment.start;
    if(overlaps){conflict=true;recommendation=Math.max(recommendation,segment.start+segment.duration);}
  }
  return conflict?{actual:recommendation,recommendation}:null;
}
const dispatchEquipment=task=>task.operation.startsWith('Grubbern')?'Grubber':task.operation==='Säen'?'Drillmaschine':task.operation==='Striegeln'?'Striegel':task.operation==='Ernte'?'Mähdrescher':'Hacke';
const dispatchType=task=>task.operation.startsWith('Grubbern')?'tillage':task.operation==='Säen'?'seed':task.operation==='Ernte'?'harvest':'hoe';
const compatibleRobots=task=>dispatchRobots.filter(r=>!r.fixed||r.fixed===dispatchEquipment(task));
function dispatchTaskToolName(task){return task.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===task.implementId)?.name||dispatchEquipment(task);}
function taskDisplayName(task){return typeof task.name==='string'&&task.name.trim()?task.name.trim():`${fields.find(field=>field.id===task.field)?.name||'Ackerschlag'} - ${task.operation}`;}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function dispatchTaskEquipmentKey(task){return task.implementId==='integrated'?'integrated-'+task.robot:task.implementId||dispatchEquipment(task);}
function compatibleTaskImplements(task){
  return fleetImplements.filter(tool=>task.operation.startsWith('Grubbern')?tool.type.toLowerCase().includes('grubber')&&(!task.operation.includes('tief')||/tief/i.test(tool.work)):task.operation==='Säen'?tool.type==='Drillmaschine':task.operation==='Striegeln'?tool.type==='Striegel':task.operation==='Hacken'&&tool.type==='Hackgerät');
}
function dispatchEquipmentOwners(implementId,robotId,tasks=dispatchTasks){
  const owners=new Map();
  const addOwner=(ownerId,kind,task=null)=>{
    if(ownerId===robotId)return;
    const owner=owners.get(ownerId)||{robotId:ownerId,mounted:false,tasks:[]};
    if(kind==='mounted')owner.mounted=true;
    if(task&&!owner.tasks.some(item=>item.id===task.id))owner.tasks.push(task);
    owners.set(ownerId,owner);
  };
  dispatchRobots.forEach(robot=>{if(fleetMountedImplements[robot.id]===implementId)addOwner(robot.id,'mounted');});
  tasks.forEach(task=>{if(task.robot&&task.robot!==robotId&&task.implementId===implementId)addOwner(task.robot,'planned',task);});
  return [...owners.values()];
}
function dispatchEquipmentOwnersForTarget(implementId,robotId,tasks=dispatchTasks){
  const queuedWaits=new Set(tasks.filter(task=>task.robot===robotId&&task.implementId===implementId).flatMap(task=>task.waitForEquipmentRobotIds||[]));
  return dispatchEquipmentOwners(implementId,robotId,tasks).filter(owner=>!queuedWaits.has(owner.robotId));
}
function taskImplementConflict(task,robotId,implementId,tasks=dispatchTasks){
  if(implementId==='integrated')return '';
  const waitingFor=Array.isArray(task.waitForEquipmentRobotIds)?task.waitForEquipmentRobotIds:[];
  const queuedWaits=tasks.filter(job=>job.robot===robotId&&job.id!==task.id&&job.implementId===implementId).flatMap(job=>job.waitForEquipmentRobotIds||[]);
  const owners=dispatchEquipmentOwners(implementId,robotId,tasks.filter(job=>job.id!==task.id)).filter(owner=>{
    const releasedAfterQueue=tasks.some(job=>job.robot===owner.robotId&&job.id!==task.id&&job.implementId===implementId&&job.waitForEquipmentRobotIds?.includes(robotId));
    return !waitingFor.includes(owner.robotId)&&!queuedWaits.includes(owner.robotId)&&!releasedAfterQueue;
  });
  return owners.length?'Für '+owners.map(owner=>robotShortName(owner.robotId)).join(', ')+' belegt':'';
}
function validTaskCombination(task,robotId,implementId,tasks=dispatchTasks){
  const robot=compatibleRobots(task).find(r=>r.id===robotId);if(!robot)return false;
  if(robot.fixed)return implementId==='integrated'&&task.operation==='Hacken';
  return compatibleTaskImplements(task).some(tool=>tool.id===implementId)&&!taskImplementConflict(task,robotId,implementId,tasks);
}
function preferredTaskImplement(task,robotId){
  const robot=compatibleRobots(task).find(r=>r.id===robotId);if(!robot)return null;
  if(robot.fixed)return 'integrated';
  return [task.implementId,fleetMountedImplements[robotId],...compatibleTaskImplements(task).map(tool=>tool.id)].find(id=>id&&validTaskCombination(task,robotId,id))||null;
}
function activeTaskCombinations(task){
  return compatibleRobots(task).filter(robot=>{const state=data.find(r=>r.id===robot.id);return !state.atFarm&&state.alert?.severity!=='error';}).map(robot=>({robot,implementId:robot.fixed?'integrated':fleetMountedImplements[robot.id]})).filter(unit=>unit.implementId&&validTaskCombination(task,unit.robot.id,unit.implementId));
}

const dispatchDuration=task=>{const type=dispatchType(task),referenceSpeed={tillage:12,seed:10,hoe:5,harvest:8}[type],speed=Number(task.speed)>0?Number(task.speed):referenceSpeed;return Math.max(45,Math.round(parseFloat(fields.find(f=>f.id===task.field).area.replace(',','.'))*({tillage:17,seed:22,hoe:24,harvest:18}[type])*referenceSpeed/speed/5)*5);};
const minuteClock=m=>String(Math.floor((m%1440)/60)).padStart(2,'0')+':'+String(Math.floor(m%60)).padStart(2,'0');
const durationLabel=m=>m>=60?`${Math.floor(m/60)} h${m%60?' '+m%60+' min':''}`:m+' min';
function dispatchDay(day){const d=new Date(dispatchDate+'T12:00:00');d.setDate(d.getDate()+day);return new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit'}).format(d);}
function datedTime(m){return dispatchDay(Math.floor(m/1440))+' · '+minuteClock(m);}
function archiveExpiredDispatchTasks(){
  const expired=dispatchTasks.filter(isPastStorageTask);if(!expired.length)return true;
  const stored=persistDispatchHistory(expired);
  if(!stored){
    const ids=new Set(historicalDispatchTasks.map(task=>task.id));
    expired.forEach(task=>{if(!ids.has(task.id)){historicalDispatchTasks.push(task);ids.add(task.id);}});
  }
  dispatchTasks.splice(0,dispatchTasks.length,...dispatchTasks.filter(task=>!isPastStorageTask(task)));
  return stored;
}
function markPlanDraft(message='Entwurf geändert · Bitte erneut übernehmen'){
  clearPlanEditUndo();
  const historyStored=archiveExpiredDispatchTasks();
  dispatchTasks.forEach(task=>delete task.plannedEndDate);
  planAccepted=false;document.getElementById('plan-status').textContent=historyStored?message:`${message} · Historie konnte nicht lokal gespeichert werden`;
  syncDispatchPlanControls();
}
// Road network follows the roads and field entrances shown in the farm map.
const roadNodes={hof:[230,795],a:[285,720],b:[320,660],c:[350,600],d:[385,495],e:[435,455],f:[510,370],g:[585,300],h:[680,225],i:[735,190],j:[865,157],west:[200,330],westGate:[175,322],south:[510,635],south2:[635,650],south3:[755,685],gate4:[342,477],gate5:[435,505],gate7:[390,657],gate8:[405,354]};
const roadEdges=[['hof','a'],['a','b'],['b','c'],['c','d'],['d','e'],['e','f'],['f','g'],['g','h'],['h','i'],['i','j'],['e','west'],['west','westGate'],['c','south'],['south','south2'],['south2','south3'],['d','gate4'],['e','gate5'],['c','gate7'],['e','gate8']];
const fieldRoadNodes={1:'westGate',2:'i',3:'h',4:'gate4',5:'gate5',6:'south3',7:'gate7',8:'gate8'};
function roadRoute(fromField,toField){
  if(fromField&&fromField===toField)return {points:[fields.find(field=>field.id===toField).entry],km:0,minutes:0};
  const start=fromField?fieldRoadNodes[fromField]:'hof',target=fieldRoadNodes[toField],dist={},prev={},queue=new Set(Object.keys(roadNodes));
  Object.keys(roadNodes).forEach(k=>dist[k]=Infinity);dist[start]=0;
  while(queue.size){const node=[...queue].reduce((a,b)=>dist[a]<dist[b]?a:b);queue.delete(node);if(node===target)break;
    roadEdges.forEach(([a,b])=>{const other=a===node?b:b===node?a:null;if(!other||!queue.has(other))return;const p=roadNodes[node],q=roadNodes[other],next=dist[node]+Math.hypot(p[0]-q[0],p[1]-q[1]);if(next<dist[other]){dist[other]=next;prev[other]=node;}});
  }
  const ids=[target];while(ids[0]!==start&&prev[ids[0]])ids.unshift(prev[ids[0]]);
  const points=ids.map(k=>roadNodes[k]);
  if(fromField)points.unshift(fields.find(f=>f.id===fromField).entry);
  points.push(fields.find(f=>f.id===toField).entry);
  const km=points.reduce((sum,p,i)=>i?sum+Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1])*.004:0,0);
  return {points,km,minutes:Math.max(5,Math.ceil(km/18*60/5)*5)};
}
function buildRobotSchedule(robot,tasks=dispatchTasks.filter(t=>t.robot===robot.id),includeEquipmentWaits=true){
  tasks=tasks.filter(task=>!isPastStorageTask(task));
  const segments=[],startingField=fields.find(field=>field.robots.includes(robot.id));let cursor=Math.max(480+(robot.id===2?45:0),dispatchClockMinutes()+15),previousField=startingField?.id||null,previousDepth=null,equipment=robot.fixed?'integrated-'+robot.id:fleetMountedImplements[robot.id]||null;
  tasks.forEach(task=>{
    if(includeEquipmentWaits&&Array.isArray(task.waitForEquipmentRobotIds)){
      const releaseTimes=task.waitForEquipmentRobotIds.map(id=>dispatchRobots.find(item=>item.id===id)).filter(Boolean).map(owner=>buildRobotSchedule(owner,dispatchTasks.filter(job=>job.robot===owner.id),false).end);
      if(releaseTimes.length)cursor=Math.max(cursor,...releaseTimes);
    }
    const tool=dispatchTaskEquipmentKey(task);
    if(equipment!==tool){
      if(previousField){const route=roadRoute(null,previousField);segments.push({kind:'drive',start:cursor,duration:route.minutes,task,label:'Zum Hof · Gerätewechsel',route:{...route,points:[...route.points].reverse()}});cursor+=route.minutes;previousField=null;}
      segments.push({kind:'setup',start:cursor,duration:30,task,label:dispatchTaskToolName(task)+' anbauen'});cursor+=30;equipment=tool;previousDepth=null;
    }else if(task.operation.startsWith('Grubbern')&&previousDepth!==null&&previousDepth!==task.depth){
      segments.push({kind:'setup',start:cursor,duration:10,task,label:'Arbeitstiefe einstellen'});cursor+=10;
    }
    const route=roadRoute(previousField,task.field);if(route.minutes)segments.push({kind:'drive',start:cursor,duration:route.minutes,task,label:'Straßenfahrt',route});cursor+=route.minutes;
    if(Number.isFinite(Number(task.plannedStart)))cursor=Math.max(cursor,Number(task.plannedStart));
    const duration=dispatchDuration(task);segments.push({kind:'work',start:cursor,duration,task,label:taskDisplayName(task)});cursor+=duration;previousField=task.field;previousDepth=task.operation.startsWith('Grubbern')?task.depth??null:null;
  });
  return {robot,tasks,segments,end:cursor};
}
function taskDeadline(task){
  if(task.dueDate)return task.dueDate;
  const days={immediate:0,week:7,month:28}[task.priority];
  if(days===undefined)return null;
  const d=new Date((task.createdOn||dispatchDate)+'T12:00:00');d.setDate(d.getDate()+days);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function suggestedTaskDueDate(priority){
  const days={immediate:0,week:7,month:28}[priority];
  if(days===undefined)return '';
  const [year,month,day]=dispatchDate.split('-').map(Number);
  return new Date(Date.UTC(year,month-1,day+days)).toISOString().slice(0,10);
}
function syncTaskDueDate(priorityId,dateId){
  const priority=document.getElementById(priorityId).value,date=document.getElementById(dateId);
  date.value=suggestedTaskDueDate(priority);
  date.required=priority!=='flexible';
}
function updateSuggestedTaskName(input,fieldId,operation){
  const field=fields.find(item=>item.id===Number(fieldId));
  if(!field)return;
  const previous=input.dataset.suggestedName||'';
  const next=`${field.name} - ${operation}`;
  if(!input.value||input.value===previous)input.value=next;
  input.dataset.suggestedName=next;
}
let storageStatusFilter='all',storagePeriodFilter='all',storageSort='deadline',storageHarvestYearFilter='all',storageDateFrom='',storageDateTo='',storageFilterDialogApplied=false;
let storageWorkFilters=[],storageRobotFilters=[],storageFieldFilters=[],storageCustomerFilters=[];
const allStorageTasks=()=>[...dispatchTasks,...historicalDispatchTasks];
function taskCustomerName(task){return typeof task.customer==='string'&&customerNames.includes(task.customer)?task.customer:'Hof Grünpark';}
function taskStorageFilterDate(task){return isPastStorageTask(task)?task.plannedEndDate:taskDeadline(task)||task.createdOn||null;}
function taskPlannedEndDate(task){
  if(typeof task.plannedEndDate==='string')return task.plannedEndDate;
  if(!task.robot)return null;
  const robot=dispatchRobots.find(item=>item.id===task.robot);if(!robot)return null;
  const schedule=buildRobotSchedule(robot,dispatchTasks.filter(item=>item.robot===robot.id));
  const work=schedule.segments.find(segment=>segment.kind==='work'&&segment.task.id===task.id);
  return work?shiftDispatchDate(dispatchDate,Math.floor((work.start+work.duration-1)/1440)):null;
}
function isPastStorageTask(task){return typeof task.plannedEndDate==='string'&&task.plannedEndDate<currentBerlinDate();}
function storageWorkKind(task){return task.operation.startsWith('Grubbern')?'Grubbern':task.operation;}
function filterStorageTasks({ignorePeriod=false,ignoreStatus=false}={}){
  if(storageDateFrom&&storageDateTo&&storageDateFrom>storageDateTo)return [];
  return allStorageTasks().filter(task=>{
    const past=isPastStorageTask(task);
    if(!ignorePeriod&&storagePeriodFilter!=='all'&&(storagePeriodFilter==='past')!==past)return false;
    if(!ignoreStatus&&storageStatusFilter!=='all'&&past)return false;
    if(!ignoreStatus&&storageStatusFilter!=='all'&&(storageStatusFilter==='planned')!==Boolean(task.robot))return false;
    if(storageHarvestYearFilter!=='all'&&taskHarvestYear(task)!==Number(storageHarvestYearFilter))return false;
    const filterDate=taskStorageFilterDate(task);
    if(storageDateFrom&&(!filterDate||filterDate<storageDateFrom))return false;
    if(storageDateTo&&(!filterDate||filterDate>storageDateTo))return false;
    if(storageWorkFilters.length&&!storageWorkFilters.includes(storageWorkKind(task)))return false;
    const robot=task.robot?String(task.robot):'none';
    if(storageRobotFilters.length&&!storageRobotFilters.includes(robot))return false;
    if(storageFieldFilters.length&&!storageFieldFilters.includes(String(task.field)))return false;
    if(storageCustomerFilters.length&&!storageCustomerFilters.includes(taskCustomerName(task)))return false;
    return true;
  });
}
function applyStorageFilters(){renderStoredTasks();enhanceStorageAssignments();renderDispatchStorage();}
function setStorageStatusFilter(filter){if(!['open','planned','all'].includes(filter))return;storageStatusFilter=filter;applyStorageFilters();}
function setStoragePeriodFilter(filter){if(!['current','past','all'].includes(filter))return;storagePeriodFilter=filter;applyStorageFilters();}
function openStorageFilterDialog(){
  renderStorageFilterDialog();
  document.getElementById('storage-filter-dialog').showModal();
}
function storageDialogHasActiveFilters(){
  return storagePeriodFilter!=='all'||storageStatusFilter!=='all'||storageSort!=='deadline'||storageHarvestYearFilter!=='all'||storageDateFrom!==''||storageDateTo!==''||storageWorkFilters.length>0||storageRobotFilters.length>0||storageFieldFilters.length>0||storageCustomerFilters.length>0;
}
function validateStorageDateRange(){
  const from=document.getElementById('storage-date-from'),to=document.getElementById('storage-date-to'),error=document.getElementById('storage-date-range-error');
  if(!from||!to||!error)return true;
  const invalid=Boolean(from.value&&to.value&&from.value>to.value);
  from.setCustomValidity(invalid?'Das Startdatum muss vor oder am Enddatum liegen.':'');
  to.setCustomValidity(invalid?'Das Enddatum muss nach oder am Startdatum liegen.':'');
  error.hidden=!invalid;
  return !invalid;
}
function syncStorageFilterTrigger(){
  document.querySelectorAll('.storage-filter-trigger').forEach(button=>{
    button.classList.toggle('is-active',storageFilterDialogApplied);
    button.setAttribute('aria-pressed',String(storageFilterDialogApplied));
    button.setAttribute('aria-label','Auftragsspeicher filtern und sortieren');
    button.title='Filter und Sortierung';
  });
}
function confirmStorageFilters(){
  if(!validateStorageDateRange()){document.getElementById('storage-date-to').reportValidity();return;}
  storageFilterDialogApplied=storageDialogHasActiveFilters();
  syncStorageFilterTrigger();
  document.getElementById('storage-filter-dialog').close();
}
function renderStorageFilterDialog(){
  const checks=(group,options,selected)=>options.map(([value,label])=>`<label class="storage-filter-choice"><input type="checkbox" data-filter-group="${group}" value="${escapeHtml(value)}"${selected.includes(String(value))?' checked':''}><span>${escapeHtml(label)}</span></label>`).join('');
  const radios=(group,options,current)=>options.map(([value,label])=>`<label class="storage-filter-choice"><input type="radio" name="storage-${group}" data-filter-group="${group}" value="${value}"${current===value?' checked':''}><span>${label}</span></label>`).join('');
  document.getElementById('storage-filter-dialog-content').innerHTML=
    `<label class="storage-filter-sort">Sortieren nach<select id="storage-sort"><option value="name"${storageSort==='name'?' selected':''}>Auftragsname · A–Z</option><option value="operation"${storageSort==='operation'?' selected':''}>Art der Arbeit · A–Z</option><option value="deadline"${storageSort==='deadline'?' selected':''}>Fälligkeitsdatum · früheste zuerst</option></select></label>`+
    `<fieldset class="storage-filter-group"><legend>Zeitraum</legend><div class="storage-filter-options">${radios('period',[['current','Aktuelle Aufträge'],['past','Vergangene Aufträge'],['all','Alle Aufträge']],storagePeriodFilter)}</div></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Zuweisung</legend><div class="storage-filter-options">${radios('status',[['open','Offen'],['planned','Geplant'],['all','Alle']],storageStatusFilter)}</div></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Erntejahr</legend><label class="storage-filter-sort">Jahr<select id="storage-harvest-year"><option value="all"${storageHarvestYearFilter==='all'?' selected':''}>Alle Erntejahre</option>${recordYears.map(year=>`<option value="${year}"${storageHarvestYearFilter===String(year)?' selected':''}>${year}</option>`).join('')}</select></label></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Aufträge von – bis</legend><div class="storage-date-range"><label>Von<input id="storage-date-from" type="date" value="${escapeHtml(storageDateFrom)}"></label><label>Bis<input id="storage-date-to" type="date" value="${escapeHtml(storageDateTo)}"></label></div><p id="storage-date-range-error" class="storage-filter-error" role="alert" hidden>Das Startdatum muss vor oder am Enddatum liegen.</p><p class="storage-filter-help">Vergangene Aufträge werden nach Abschlussdatum, aktuelle nach Fälligkeitsdatum gefiltert. Ohne Fälligkeit zählt das Erstellungsdatum.</p></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Art der Arbeit</legend><div class="storage-filter-options">${checks('work',storageTaskKinds.slice(1).map(kind=>[kind,kind]),storageWorkFilters)}</div><p class="storage-filter-help">Keine Auswahl zeigt alle Arbeitsarten.</p></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Zugewiesener Roboter</legend><div class="storage-filter-options">${checks('robot',[['none','Nicht zugewiesen'],...dispatchRobots.map(robot=>[String(robot.id),robotShortName(robot.id)])],storageRobotFilters)}</div></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Ackerschlag</legend><div class="storage-filter-options">${checks('field',fields.map(field=>[String(field.id),field.name]),storageFieldFilters)}</div></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Kunde / Betrieb</legend><div class="storage-filter-options">${checks('customer',customerNames.map(name=>[name,name]),storageCustomerFilters)}</div></fieldset>`;
}
document.getElementById('storage-filter-dialog-content').addEventListener('change',event=>{
  const control=event.target;
  if(control.id==='storage-sort'){storageSort=control.value;applyStorageFilters();return;}
  if(control.id==='storage-harvest-year'){storageHarvestYearFilter=control.value;applyStorageFilters();return;}
  if(control.id==='storage-date-from'||control.id==='storage-date-to'){
    storageDateFrom=document.getElementById('storage-date-from').value;
    storageDateTo=document.getElementById('storage-date-to').value;
    if(validateStorageDateRange())applyStorageFilters();
    return;
  }
  const {filterGroup:group}=control.dataset,value=control.value;
  if(group==='period'){setStoragePeriodFilter(value);return;}
  if(group==='status'){setStorageStatusFilter(value);return;}
  const state={work:storageWorkFilters,robot:storageRobotFilters,field:storageFieldFilters,customer:storageCustomerFilters}[group];
  if(!state)return;
  if(control.checked&&!state.includes(value))state.push(value);
  if(!control.checked)state.splice(state.indexOf(value),1);
  applyStorageFilters();
});
function resetStorageFilters(){
  storagePeriodFilter='all';storageStatusFilter='all';storageSort='deadline';storageHarvestYearFilter='all';storageDateFrom='';storageDateTo='';
  storageWorkFilters=[];storageRobotFilters=[];storageFieldFilters=[];storageCustomerFilters=[];
  storageFilterDialogApplied=false;syncStorageFilterTrigger();renderStorageFilterDialog();applyStorageFilters();
}
function ensureDispatchStorageUi(){
  const layout=document.querySelector('#auftragsverwaltung .dispatch-map-layout');
  if(!layout||document.getElementById('dispatch-storage-panel'))return;
  const heading=document.querySelector('#auftragsverwaltung .dispatch-toolbar h1');
  const toolbarActions=document.querySelector('#auftragsverwaltung .dispatch-toolbar-actions');
  if(toolbarActions&&!toolbarActions.querySelector('.new-task-button')){const button=document.createElement('button');button.type='button';button.className='new-task-button';button.textContent='+ Neue Aufgabe planen';button.onclick=startNewTaskPlanning;toolbarActions.insertBefore(button,toolbarActions.querySelector('#suggest-plan')||toolbarActions.firstChild);}
  if(heading&&!document.getElementById('dispatch-instruction')){const instruction=document.createElement('p');instruction.id='dispatch-instruction';instruction.className='dispatch-instruction';instruction.setAttribute('role','status');instruction.textContent='Auftrag auswählen und per Drag-and-Drop einem Roboter im Einsatzplan zuweisen.';heading.after(instruction);}
  const map=layout.querySelector('.dispatch-context-map'),schedule=layout.querySelector('.schedule-panel'),panel=document.createElement('aside');
  panel.id='dispatch-storage-panel';panel.className='panel dispatch-task-storage';panel.dataset.planDropAction='storage';panel.innerHTML='<div class="dispatch-card-heading"><div class="dispatch-storage-header-grid"><div class="dispatch-storage-heading-column"><h2>Auftragsspeicher <span id="dispatch-storage-count" class="count"></span></h2><div id="dispatch-storage-filters" class="dispatch-storage-filters" role="group" aria-label="Nach Zuweisung filtern"></div></div><button type="button" class="storage-filter-trigger storage-filter-icon-only" aria-label="Auftragsspeicher filtern und sortieren" title="Filter und Sortierung" aria-pressed="false" aria-haspopup="dialog" onclick="openStorageFilterDialog()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5v5L10.5 20v-7.5Z"/></svg></button></div><p>Aufträge auswählen und in den Einsatzplan ziehen</p></div><div id="dispatch-storage-cards" class="dispatch-storage-cards"></div><button type="button" class="storage-more-button" onclick="location.hash=\'arbeitsspeicher\'">Weitere Informationen ↗</button><button type="button" class="dispatch-card-hide" onclick="toggleDispatchStorage()">Auftragsspeicher ausblenden</button>';
  const left=document.createElement('div');left.className='dispatch-left-column view-storage';layout.insertBefore(left,map);left.append(panel,map);
  panel.querySelector('.dispatch-card-hide')?.remove();
  panel.querySelector('.dispatch-card-heading p')?.remove();
  panel.querySelector('.dispatch-card-heading .tiny')?.remove();
  const mapHeading=map?.querySelector('.context-map-heading');
  mapHeading?.querySelector('.tiny')?.remove();
  const mapTitle=mapHeading?.querySelector('#map-selection-title'),mapCaption=mapHeading?.querySelector('#map-selection-caption');
  if(mapHeading&&mapTitle&&mapCaption){const staticTitle=document.createElement('h2');staticTitle.textContent='Flächenübersicht';const selection=document.createElement('p');selection.className='dispatch-context-selection';const strong=document.createElement('strong');strong.id='map-selection-title';strong.textContent=mapTitle.textContent;const caption=document.createElement('span');caption.id='map-selection-caption';caption.textContent=mapCaption.textContent;selection.append(strong,document.createTextNode(' · '),caption);mapTitle.replaceWith(staticTitle);mapCaption.remove();mapHeading.append(selection);}
  const controls=document.createElement('div');controls.className='dispatch-left-controls';controls.innerHTML='<div class="dispatch-left-tabs" role="tablist" aria-label="Disposition links"><button type="button" role="tab" aria-selected="true" data-dispatch-view="storage" onclick="toggleDispatchLeftView(\'storage\')">Auftragsspeicher</button><button type="button" role="tab" aria-selected="false" data-dispatch-view="map" onclick="toggleDispatchLeftView(\'map\')">Flächenübersicht</button></div><button type="button" class="dispatch-left-hide" onclick="toggleDispatchLeftColumn()">Auftragsspeicher / Flächenübersicht ausblenden</button>';left.append(controls);
  const storageAction=document.querySelector('.plan-action-storage strong');if(storageAction)storageAction.textContent='Auftragsspeicher';
  const storagePage=document.getElementById('arbeitsspeicher');if(storagePage){storagePage.setAttribute('aria-label','Auftragsspeicher');buildStoragePageHeader(storagePage);}
  const reopen=document.createElement('button');reopen.type='button';reopen.id='dispatch-left-toggle';reopen.className='dispatch-left-reopen';reopen.setAttribute('aria-expanded','true');reopen.innerHTML='<span aria-hidden="true">‹</span><b>Auftragsspeicher / Flächenübersicht ausblenden</b>';reopen.onclick=toggleDispatchLeftColumn;layout.parentElement.insertBefore(reopen,layout);observeDispatchLeftToggleGeometry();
}
const storageTaskKinds=['Alle','Grubbern','Säen','Hacken','Striegeln','Ernte'];
function buildStoragePageHeader(storagePage){
  if(storagePage.dataset.headerReady)return;
  const heading=storagePage.querySelector('.storage-page-heading'),oldTitle=storagePage.querySelector('.storage-page-title'),period=storagePage.querySelector('#storage-period-filters'),status=storagePage.querySelector('#storage-status-filters'),filterButton=storagePage.querySelector('.storage-filter-trigger');
  if(!heading||!oldTitle||!period||!status||!filterButton)return;
  oldTitle.remove();
  period.innerHTML='';period.hidden=true;
  const breadcrumb=document.createElement('div');breadcrumb.className='storage-page-breadcrumb';breadcrumb.innerHTML='<span>Disposition</span><span>/</span><h1>Auftragsspeicher</h1><span id="buffer-count" class="count"></span>';
  const add=document.createElement('button');add.type='button';add.className='new-task-button storage-page-new-task';add.textContent='+ Neue Aufgabe planen';add.onclick=startNewTaskPlanning;
  heading.append(breadcrumb,add);const bar=document.createElement('div');bar.className='storage-filter-bar';bar.append(status,filterButton);heading.after(bar);const footerText=storagePage.querySelector('.storage-page-footer span');if(footerText)footerText.textContent='Auftr'+String.fromCharCode(228)+'ge '+String.fromCharCode(246)+'ffnen oder einem Gespann zuweisen.';storagePage.dataset.headerReady='true';
}
function toggleDispatchLeftView(view){
  if(!['storage','map'].includes(view))return;
  const left=document.querySelector('#auftragsverwaltung .dispatch-left-column');if(!left)return;
  left.classList.remove('view-storage','view-map');left.classList.add('view-'+view);
  document.querySelectorAll('#auftragsverwaltung [data-dispatch-view]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.dispatchView===view)));
  updateDispatchInstruction(view==='storage'?'Offene oder geplante Aufträge auswählen und in den Einsatzplan ziehen.':'Fläche auswählen, um den Roboter und seine geplanten Spuren hervorzuheben.');
  requestAnimationFrame(()=>{resizeScheduleViewport();syncDispatchLeftToggleGeometry();});
}
function updateDispatchInstruction(text){const instruction=document.getElementById('dispatch-instruction');if(instruction)instruction.textContent=text;}
function syncDispatchLeftToggleGeometry(){
  const page=document.getElementById('auftragsverwaltung'),button=document.getElementById('dispatch-left-toggle'),left=document.querySelector('#auftragsverwaltung .dispatch-left-column');if(!page||!button)return;
  const target=page.classList.contains('dispatch-left-hidden')?page.querySelector('.schedule-panel'):left?.querySelector(left.classList.contains('view-map')?'.dispatch-context-map':'.dispatch-task-storage');if(!target)return;
  const parentRect=button.parentElement.getBoundingClientRect(),targetRect=target.getBoundingClientRect();
  if(!targetRect.height)return;
  button.style.top=Math.max(0,Math.round(targetRect.top-parentRect.top))+'px';button.style.height=Math.max(120,Math.round(targetRect.height))+'px';
}
let dispatchLeftToggleObserver=null;
function observeDispatchLeftToggleGeometry(){
  const page=document.getElementById('auftragsverwaltung'),button=document.getElementById('dispatch-left-toggle'),left=document.querySelector('#auftragsverwaltung .dispatch-left-column');
  if(!page||!button||!left||dispatchLeftToggleObserver)return;
  dispatchLeftToggleObserver=new ResizeObserver(()=>requestAnimationFrame(syncDispatchLeftToggleGeometry));
  [page,left,page.querySelector('.dispatch-map-layout'),page.querySelector('.schedule-panel'),left.querySelector('.dispatch-task-storage'),left.querySelector('.dispatch-context-map')].filter(Boolean).forEach(element=>dispatchLeftToggleObserver.observe(element));
  if(!window.__dispatchLeftToggleResizeBound){window.__dispatchLeftToggleResizeBound=true;window.addEventListener('resize',()=>requestAnimationFrame(syncDispatchLeftToggleGeometry),{passive:true});}
  requestAnimationFrame(syncDispatchLeftToggleGeometry);
}
function updateDispatchLeftToggle(hidden){
  const button=document.getElementById('dispatch-left-toggle');if(!button)return;
  button.hidden=false;button.setAttribute('aria-expanded',String(!hidden));
  const arrow=button.querySelector('span'),label=button.querySelector('b');
  if(arrow)arrow.textContent=hidden?'›':'‹';
  if(label)label.textContent=hidden?'Auftragsspeicher / Flächenübersicht einblenden':'Auftragsspeicher / Flächenübersicht ausblenden';
  requestAnimationFrame(syncDispatchLeftToggleGeometry);
}
function toggleDispatchLeftColumn(){
  const page=document.getElementById('auftragsverwaltung'),reopen=document.getElementById('dispatch-left-toggle');if(!page||!reopen)return;
  const hidden=page.classList.toggle('dispatch-left-hidden');updateDispatchLeftToggle(hidden);
  requestAnimationFrame(()=>{resizeScheduleViewport();syncDispatchLeftToggleGeometry();});
}
function toggleDispatchStorage(){toggleDispatchLeftColumn();}
function formatStorageDate(date){return date?new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(date+'T12:00:00')):'';}
function renderStorageQuickFilters(){
  const allStatusTasks=filterStorageTasks({ignoreStatus:true}),statusTasks=allStatusTasks.filter(task=>!isPastStorageTask(task)),periodTasks=filterStorageTasks({ignorePeriod:true});
  const statusOptions=[['open','Offen',statusTasks.filter(task=>!task.robot).length],['planned','Geplant',statusTasks.filter(task=>task.robot).length],['all','Alle',allStatusTasks.length]];
  const periodOptions=[['current','Aktuell',periodTasks.filter(task=>!isPastStorageTask(task)).length],['past','Vergangen',periodTasks.filter(isPastStorageTask).length],['all','Alle',periodTasks.length]];
  const buttons=(options,current,setter)=>options.map(([value,label,count])=>`<button type="button" class="storage-filter ${current===value?'active':''}" aria-pressed="${current===value}" onclick="${setter}('${value}')">${label}<span>${count}</span></button>`).join('');
  const statusHtml=buttons(statusOptions,storageStatusFilter,'setStorageStatusFilter'),miniStatusHtml=buttons(statusOptions.filter(([value])=>value!=='all'),storageStatusFilter,'setStorageStatusFilter'),periodHtml=buttons(periodOptions,storagePeriodFilter,'setStoragePeriodFilter');
  document.getElementById('dispatch-storage-filters').innerHTML=miniStatusHtml;
  document.getElementById('storage-status-filters').innerHTML=statusHtml;
  document.getElementById('storage-period-filters').innerHTML=periodHtml;
  syncStorageFilterTrigger();
}
function renderDispatchStorage(){
  const panel=document.getElementById('dispatch-storage-panel');if(!panel)return;
  renderStorageQuickFilters();
  const tasks=sortedStoredTasks(storageSort,filterStorageTasks());
  document.getElementById('dispatch-storage-count').textContent=allStorageTasks().length;
  document.getElementById('dispatch-storage-cards').innerHTML=tasks.length?tasks.map(task=>{
    const field=fields.find(item=>item.id===task.field),past=isPastStorageTask(task),endDate=taskPlannedEndDate(task);
    return `<article class="dispatch-storage-card ${task.robot?'is-planned':''} ${past?'is-historical':''}" ${past?'':'data-storage-task="'+task.id+'"'} tabindex="0" onclick="if(!event.target.closest('button'))updateDispatchInstruction('${past?'Vergangener Auftrag ausgewählt.':'Aufgabe auswählen · zum Umplanen ziehen.'}')"><div class="storage-card-top"><strong>${escapeHtml(taskDisplayName(task))}</strong><span class="task-type-dot ${dispatchType(task)}"></span></div><p>${escapeHtml(task.operation)} · ${durationLabel(dispatchDuration(task))}</p><small>${escapeHtml(field.name)} · ${escapeHtml(taskCustomerName(task))} · ${past?'Vergangen · Ende '+formatStorageDate(endDate):task.robot?'Geplant: '+robotShortName(task.robot):'Offen · noch keinem Roboter zugewiesen'}</small><button type="button" onclick="openTaskOverview(${task.id})">${past?'Details':'Details / Bearbeiten'}</button></article>`;
  }).join(''):'<div class="storage-empty"><strong>Keine passenden Aufträge</strong><p>Filter ändern oder zurücksetzen.</p></div>';
  document.getElementById('dispatch-storage-cards').insertAdjacentHTML('beforeend','<button type="button" class="storage-new-task-button" onclick="startNewTaskPlanning()">+ Neue Aufgabe planen</button>');
  document.querySelectorAll('#dispatch-storage-cards [data-storage-task]').forEach(card=>{card.draggable=false;});
}
function sortedStoredTasks(sort,tasks=allStorageTasks()){
  return tasks.slice().sort((a,b)=>{
    const nameA=taskDisplayName(a),nameB=taskDisplayName(b);
    if(sort==='deadline'){
      const pastA=isPastStorageTask(a),pastB=isPastStorageTask(b);
      if(pastA!==pastB)return pastA?1:-1;
      const dateA=taskStorageFilterDate(a)||(pastA?'0000-01-01':'9999-12-31');
      const dateB=taskStorageFilterDate(b)||(pastB?'0000-01-01':'9999-12-31');
      const dateOrder=pastA?dateB.localeCompare(dateA):dateA.localeCompare(dateB);
      return dateOrder||nameA.localeCompare(nameB,'de');
    }
    if(sort==='operation')return storageWorkKind(a).localeCompare(storageWorkKind(b),'de')||nameA.localeCompare(nameB,'de');
    return nameA.localeCompare(nameB,'de')||storageWorkKind(a).localeCompare(storageWorkKind(b),'de');
  });
}
function renderStoredTasks(){
  renderStorageQuickFilters();
  const all=filterStorageTasks();
  document.getElementById('buffer-count').textContent=all.length;
  const pending=sortedStoredTasks(storageSort,all);
  document.getElementById('dispatch-tasks').innerHTML=pending.length?pending.map(t=>{
    const f=fields.find(f=>f.id===t.field),due=taskDeadline(t),past=isPastStorageTask(t),endDate=taskPlannedEndDate(t);
    const dueLabel=due?formatStorageDate(due):'Ohne Fälligkeitsdatum';
    const assignment=t.robot?`<span class="storage-assignment">${escapeHtml(robotShortName(t.robot))}</span>`:'<span class="storage-assignment unassigned">Noch keinem Roboter zugewiesen</span>';
    const tool=t.robot&&!past?`<span class="storage-assignment-tool">${escapeHtml(dispatchTaskToolName(t))}</span>`:'';
    const actions=`<div class="storage-row-actions"><button class="storage-assign-button" type="button" onclick="openTaskOverview(${t.id})">${past?'Details':'Details / Bearbeiten'}</button></div>`;
    return `<tr class="task-overview-row ${past?'is-historical':''}" onclick="if(!event.target.closest('select,button,a,input'))openTaskOverview(${t.id})"><td><button class="task-open-link" onclick="openTaskOverview(${t.id})">${escapeHtml(taskDisplayName(t))} ↗</button><small>${escapeHtml(f.name)} · ${f.area} · ${escapeHtml(taskCustomerName(t))} · ${past?'Vergangen · Ende '+formatStorageDate(endDate):'Aktuell'}${t.crop?' · '+escapeHtml(t.crop):''}</small></td><td><button class="storage-operation task-open-link" onclick="openTaskOverview(${t.id})"><i class="task-type-dot ${dispatchType(t)}"></i>${escapeHtml(t.operation)}</button><small>${t.depth?t.depth+' cm Tiefe':t.seedRate?t.seedRate.toLocaleString('de-DE')+' Körner/ha':''}</small></td><td class="storage-duration">${durationLabel(dispatchDuration(t))}</td><td class="storage-due-cell">${due?`<time datetime="${due}">${dueLabel}</time>`:`<span class="no-deadline">${dueLabel}</span>`}${!past?priorityBadge(t):''}</td><td class="storage-assignment-cell"><div class="storage-assignment-info"><span class="storage-status-badge ${past?'past':t.robot?'planned':'open'}">${past?'Vergangen':t.robot?'Geplant':'Offen'}</span>${assignment}${tool}</div></td><td class="storage-actions-cell">${actions}</td></tr>`;
  }).join(''):(allStorageTasks().length?'<tr><td colspan="6"><div class="storage-empty"><strong>Keine passenden Aufträge</strong><p>Filter ändern oder zurücksetzen.</p></div></td></tr>':'<tr><td colspan="6"><div class="storage-empty"><strong>Keine Aufgaben vorhanden</strong><p>Lege zuerst einen Auftrag an.</p><a href="#auftragsverwaltung">Zurück zur Disposition →</a></div></td></tr>');
}
function enhanceStorageAssignments(){
  document.querySelectorAll('#dispatch-tasks tr.task-overview-row').forEach(row=>{
    const button=row.querySelector('.storage-assign-button'),status=row.querySelector('.storage-status-badge');if(!button||!status||status.textContent.trim()!=='Geplant'||row.querySelector('.storage-assignment'))return;
    const taskId=Number(button.getAttribute('onclick')?.match(/\d+/)?.[0]),task=dispatchTasks.find(item=>item.id===taskId),robot=task&&dispatchRobots.find(item=>item.id===task.robot);if(!task||!robot)return;
    const assignment=document.createElement('span');assignment.className='storage-assignment';assignment.textContent=robotShortName(robot.id);
    const tool=document.createElement('span');tool.className='storage-assignment-tool';tool.textContent=dispatchTaskToolName(task);
    const info=document.createElement('div');info.className='storage-assignment-info';status.before(info);info.append(status,assignment,tool);
  });
}
function renderDispatch(){
  ensureDispatchStorageUi();
  updateDispatchLeftToggle(document.getElementById('auftragsverwaltung')?.classList.contains('dispatch-left-hidden'));
  const pending=dispatchTasks.filter(t=>!t.robot);
  document.getElementById('buffer-count').textContent=pending.length;
  document.getElementById('open-task-count').textContent=pending.length;
  document.getElementById('buffer-area').textContent=pending.reduce((sum,t)=>sum+parseFloat(fields.find(f=>f.id===t.field).area.replace(',','.')),0).toFixed(1).replace('.',',')+' ha noch zuzuweisen';
  renderStoredTasks();enhanceStorageAssignments();renderDispatchStorage();
  renderSchedule();renderDispatchRobot();
  syncDispatchPlanControls();
}
function renderSchedule(){
  scheduleOffset=Math.max(0,Math.min(scheduleTotalMinutes-scheduleSpan,scheduleOffset));
  document.getElementById('schedule-days').innerHTML=[0,1,2].map(d=>`<button data-schedule-day="${d}" onclick="seekSchedule(${d*1440+360})">${d===0?'Heute · ':''}${dispatchDay(d)}</button>`).join('');
  const tickStep=scheduleSpan>720?240:120,ticks=[];
  for(let t=0;t<scheduleTotalMinutes;t+=tickStep)ticks.push(`<span style="left:${t/scheduleTotalMinutes*100}%">${minuteClock(t)}${t%1440===0?'<small>'+dispatchDay(t/1440)+'</small>':''}</span>`);
  document.getElementById('schedule-ticks').innerHTML=ticks.join('');
  document.getElementById('robot-plans').innerHTML=[...dispatchRobots].sort((a,b)=>a.id-b.id).map(robot=>{
    const schedule=buildRobotSchedule(robot),jobs=schedule.tasks.length;
    const blocks=schedule.segments.filter(s=>s.start<scheduleTotalMinutes&&s.start+s.duration>0).map(s=>{const work=s.kind==='work',type=work?dispatchType(s.task):s.kind;return `<button class="time-block block-${type} ${selectedDispatchTask===s.task.id?'selected-task':''}" ${work?`draggable="true" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Alt+Backspace Delete" data-drag-task="${s.task.id}" data-drag-robot="${robot.id}"`:''} style="left:${s.start/scheduleTotalMinutes*100}%;width:${s.duration/scheduleTotalMinutes*100}%" title="${escapeHtml(s.label)} · ${minuteClock(s.start)}–${minuteClock(s.start+s.duration)} · ${durationLabel(s.duration)}" aria-label="${robotDisplayName(robot.id)}: ${escapeHtml(s.label)}, ${minuteClock(s.start)} bis ${minuteClock(s.start+s.duration)}, ${durationLabel(s.duration)}" onclick="openTaskOverview(${s.task.id})"><strong>${work?escapeHtml(s.label):s.kind==='setup'?'Rüsten':'↗ Fahrt'}</strong>${work?'<span>'+escapeHtml(s.task.operation)+' · '+durationLabel(s.duration)+'</span><span class="task-drag-handle" title="Aufgabe ziehen · Alt + Pfeiltasten zum Verschieben" aria-hidden="true">⠿</span>':''}</button>`;}).join('');
    return `<div class="timeline-row ${selectedDispatchRobot===robot.id?'selected':''}" data-drop-robot="${robot.id}"><button class="timeline-robot-label" onclick="selectDispatchRobot(${robot.id})" aria-pressed="${selectedDispatchRobot===robot.id}"><strong>${robotVehicleSvg(robot.id)}${robotShortName(robot.id)}</strong><small>${robot.type} · ${jobs} ${jobs===1?'Aufgabe':'Aufgaben'}</small></button><div class="timeline-lane">${blocks||'<span class="timeline-idle">'+(jobs?'Keine Einsätze im Planungszeitraum':'Bereit für Aufgaben')+'</span>'}</div></div>`;
  }).join('');
  const nowMinutes=dispatchClockMinutes();
  const timeline=document.getElementById('robot-plans');timeline.insertAdjacentHTML('beforeend',`<div class="schedule-now-line" style="left:${nowMinutes/scheduleTotalMinutes*100}%" aria-hidden="true"><span>Jetzt</span></div>`);
  document.getElementById('schedule-viewport').style.setProperty('--schedule-grid-step',tickStep/scheduleTotalMinutes*100+'%');
  resizeScheduleViewport();updateScheduleChrome();
}
function selectDispatchRobot(id,task=null){selectedDispatchRobot=id;selectedDispatchTask=task;toggleDispatchLeftView('map');renderSchedule();renderDispatchRobot();}
function selectDispatchField(id){const task=dispatchTasks.find(t=>t.field===id&&t.robot===selectedDispatchRobot)||dispatchTasks.find(t=>t.field===id&&t.robot);if(task)selectDispatchRobot(task.robot,task.id);}
function updateScheduleChrome(){
  const end=scheduleOffset+scheduleSpan;
  document.getElementById('schedule-slider').max=scheduleTotalMinutes-scheduleSpan;
  document.getElementById('schedule-slider').value=scheduleOffset;
  document.getElementById('schedule-window').textContent=minuteClock(scheduleOffset)+'–'+minuteClock(end);
  document.getElementById('schedule-date-caption').textContent=dispatchDay(Math.floor(scheduleOffset/1440))+(Math.floor((end-1)/1440)>Math.floor(scheduleOffset/1440)?' → '+dispatchDay(Math.floor((end-1)/1440)):'');
  document.querySelectorAll('#schedule-days [data-schedule-day]').forEach(button=>{
    const selected=Number(button.dataset.scheduleDay)===Math.floor(scheduleOffset/1440);
    button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));
  });
}
function resizeScheduleViewport(){
  const viewport=document.getElementById('schedule-viewport');
  if(!viewport.clientWidth)return;
  const labelWidth=viewport.querySelector('.schedule-axis>span').getBoundingClientRect().width;
  const laneWidth=Math.max(1,viewport.clientWidth-labelWidth);
  viewport.style.setProperty('--schedule-content-width',(labelWidth+laneWidth*scheduleTotalMinutes/scheduleSpan)+'px');
  const maxScroll=Math.max(0,viewport.scrollWidth-viewport.clientWidth);
  viewport.scrollLeft=scheduleOffset/(scheduleTotalMinutes-scheduleSpan)*maxScroll;
}
function seekSchedule(offset,behavior='smooth'){
  if(!Number.isFinite(offset))return;
  const target=Math.max(0,Math.min(scheduleTotalMinutes-scheduleSpan,Math.round(offset)));
  const viewport=document.getElementById('schedule-viewport'),maxScroll=viewport.scrollWidth-viewport.clientWidth;
  const reduced=userAccount.reduceMotion||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(viewport.clientWidth&&maxScroll>0){
    const motion=reduced?'auto':behavior;
    viewport.scrollTo({left:target/(scheduleTotalMinutes-scheduleSpan)*maxScroll,behavior:motion});
    if(motion==='smooth')return;
  }
  scheduleOffset=target;updateScheduleChrome();
}
function assignDispatchTask(id,robot,implementId=null,plannedStart=null){
  if(userDemoSignedOut)return false;
  const task=dispatchTasks.find(t=>t.id===id);if(!task)return false;
  const equipment=robot?(implementId||preferredTaskImplement(task,robot)):null;
  if(robot&&!validTaskCombination(task,robot,equipment))return false;
  task.robot=robot||null;
  if(robot){
    task.implementId=equipment;
    if(Number.isFinite(Number(plannedStart)))task.plannedStart=Number(plannedStart);else delete task.plannedStart;
    const tool=fleetImplements.find(t=>t.id===equipment);if(tool?.width)task.workingWidth=parseFloat(tool.width.replace(',','.'));
    // Aufgabe erst entfernen und dann an das Ende hängen; andere Reihenfolgen bleiben erhalten.
    dispatchTasks.splice(dispatchTasks.indexOf(task),1);dispatchTasks.push(task);
    selectedDispatchRobot=robot;selectedDispatchTask=id;
  }else{delete task.implementId;delete task.plannedStart;delete task.plannedDate;delete task.waitForEquipmentRobotIds;selectedDispatchTask=null;}
  markPlanDraft(robot?'Aufgabe am Ende der Fahrzeugliste angehängt · Entwurf prüfen':'Aufgabe zurück im Arbeitsspeicher');renderDispatch();return true;
}
function moveDispatchTask(id,delta){
  const task=dispatchTasks.find(t=>t.id===id),jobs=dispatchTasks.filter(t=>t.robot===task.robot),other=jobs[jobs.indexOf(task)+delta];if(!other)return;
  const a=dispatchTasks.indexOf(task),b=dispatchTasks.indexOf(other);[dispatchTasks[a],dispatchTasks[b]]=[dispatchTasks[b],dispatchTasks[a]];markPlanDraft();renderDispatch();
}
function dispatchFieldTracks(task){
  const f=fields.find(f=>f.id===task.field),angle=task.bearingDegrees??fieldMapBearings[f.id],{bounds,segments}=fieldTrackLayout(f,angle),cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2;
  const paths=segments.map(([a,z])=>`<path d="M${a.x} ${a.y}L${z.x} ${z.y}" stroke="${selectedDispatchTask===task.id?'#1d6652':'#39816a'}" stroke-width="4" fill="none"/>`).join('');
  const headlands=task.headlandPasses??2;
  const perimeter=Array.from({length:headlands},(_,i)=>`<path d="${f.path}" transform="translate(${cx} ${cy}) scale(${.94-i*.07}) translate(${-cx} ${-cy})" fill="none" stroke="#39816a" stroke-width="3"/>`).join('');
  const first=segments[0]?.[0],last=segments[segments.length-1]?.[1];
  return `<g pointer-events="none"><path d="${f.path}" fill="#29765e" fill-opacity=".12" stroke="#29765e" stroke-width="5"/>${perimeter}${paths}${first?`<circle cx="${first.x}" cy="${first.y}" r="8" fill="#258857" stroke="white" stroke-width="2"/>`:''}${last?`<circle cx="${last.x}" cy="${last.y}" r="8" fill="#c35449" stroke="white" stroke-width="2"/>`:''}<circle cx="${f.entry[0]}" cy="${f.entry[1]}" r="14" fill="#29765e" stroke="white" stroke-width="3"/><text x="${f.entry[0]}" y="${f.entry[1]+5}" text-anchor="middle" font-size="14" fill="white">${task.id}</text></g>`;
}
function renderDispatchRobot(){
  const robot=dispatchRobots.find(r=>r.id===selectedDispatchRobot),schedule=buildRobotSchedule(robot),drives=schedule.segments.filter(s=>s.kind==='drive');
  document.getElementById('route-robot-title').innerHTML=`${robotVehicleSvg(robot.id)}<span>${robot.name} · ${robot.type}</span>`;
  const km=drives.reduce((sum,s)=>sum+s.route.km,0),setup=schedule.segments.filter(s=>s.kind==='setup').reduce((sum,s)=>sum+s.duration,0);
  document.getElementById('route-robot-summary').textContent=schedule.tasks.length+' Aufgaben · '+km.toFixed(1).replace('.',',')+' km Straßenfahrt · '+durationLabel(setup)+' Rüsten';
  document.getElementById('route-jobs').innerHTML=schedule.tasks.map((task,index)=>{const f=fields.find(f=>f.id===task.field),work=schedule.segments.find(s=>s.kind==='work'&&s.task===task);return `<article class="route-job ${selectedDispatchTask===task.id?'active':''}"><button class="route-job-title" onclick="openTaskOverview(${task.id})"><span>${index+1}</span><div><strong>${escapeHtml(taskDisplayName(task))}</strong><small>${escapeHtml(f.name)} · ${escapeHtml(task.operation)} · ${dispatchTaskToolName(task)} · ${f.area}</small></div></button><p>${datedTime(work.start)}–${minuteClock(work.start+work.duration)} · ${durationLabel(work.duration)}</p><div class="route-job-actions"><button onclick="moveDispatchTask(${task.id},-1)" ${index===0?'disabled':''} aria-label="${escapeHtml(taskDisplayName(task))} früher einplanen">←</button><button onclick="moveDispatchTask(${task.id},1)" ${index===schedule.tasks.length-1?'disabled':''} aria-label="${escapeHtml(taskDisplayName(task))} später einplanen">→</button><button type="button" onclick="openTaskOverview(${task.id},true)">Gespann ändern</button><button class="return-task" onclick="assignDispatchTask(${task.id},0)" title="In den Arbeitsspeicher zurücklegen">↶ Speicher</button></div></article>`;}).join('')||'<div class="storage-empty">Noch keine Aufgaben zugewiesen. Links eine Aufgabe auswählen und diesem Roboter zuweisen.</div>';
  const roadSvg=drives.map(s=>`<polyline pointer-events="none" points="${s.route.points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="white" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><polyline pointer-events="none" points="${s.route.points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#427fad" stroke-width="7" stroke-dasharray="13 9" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const tracks=schedule.tasks.map(dispatchFieldTracks).join('');
  const selected=dispatchTasks.find(t=>t.id===selectedDispatchTask);
  document.getElementById('map-selection-title').textContent=selected?taskDisplayName(selected):robot.name;
  document.getElementById('map-selection-caption').textContent=selected?fields.find(f=>f.id===selected.field).name+' · '+selected.operation+' · '+robotShortName(robot.id):schedule.tasks.length+' zugewiesene Flächen · Straßenfahrten blau';
  const highlight=selected?`<path d="${fields.find(f=>f.id===selected.field).path}" fill="#e7b65b" fill-opacity=".2" stroke="#c48a30" stroke-width="9" pointer-events="none"/>`:'';
  const map=document.getElementById('dispatch-map'),target=map.querySelector('.map-scene')||map;
  let base=landscape('dispatch').replace('</svg>',fieldLabelLayer()+'</svg>');
  fields.forEach(f=>{base=base.replace(`d="${f.path}" fill=`,`tabindex="0" role="button" aria-label="${f.name} auf dem Zeitplan anzeigen" onclick="selectDispatchField(${f.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();selectDispatchField(${f.id})}" style="cursor:pointer" d="${f.path}" fill=`);});
  const currentRobot=data.find(item=>item.id===robot.id);
  const marker=currentRobot?robotMapMarker(robot.id,currentRobot.x*10.4,currentRobot.y*9):'';
  target.innerHTML=base.replace('</svg>',roadSvg+tracks+highlight+marker+'</svg>');
  if(!map.classList.contains('map-viewport'))enableMap(map);
}
document.getElementById('schedule-slider').oninput=e=>seekSchedule(Number(e.target.value),'auto');
document.getElementById('schedule-scale').onchange=e=>{scheduleSpan=Number(e.target.value);renderSchedule();};
document.getElementById('schedule-back').onclick=()=>seekSchedule(scheduleOffset-120);
document.getElementById('schedule-forward').onclick=()=>seekSchedule(scheduleOffset+120);
document.getElementById('suggest-plan').onclick=()=>toggleDispatchSuggestion();
document.getElementById('accept-plan').onclick=acceptDispatchPlan;
document.getElementById('task-field').innerHTML=fields.map(f=>`<option value="${f.id}">${f.name} · ${f.area}</option>`).join('');
document.getElementById('task-field').onchange=()=>updateSuggestedTaskName(document.getElementById('task-name'),document.getElementById('task-field').value,document.getElementById('task-operation').value);
document.getElementById('task-operation').onchange=()=>updateSuggestedTaskName(document.getElementById('task-name'),document.getElementById('task-field').value,document.getElementById('task-operation').value);
document.getElementById('task-priority').onchange=()=>syncTaskDueDate('task-priority','task-due-date');
updateSuggestedTaskName(document.getElementById('task-name'),document.getElementById('task-field').value,document.getElementById('task-operation').value);
syncTaskDueDate('task-priority','task-due-date');
document.getElementById('task-form').onsubmit=e=>{
  e.preventDefault();const operation=document.getElementById('task-operation').value;
  const priority=document.getElementById('task-priority').value,dueDate=document.getElementById('task-due-date').value;
  dispatchTasks.push({id:Math.max(0,...allStorageTasks().map(t=>t.id))+1,field:Number(document.getElementById('task-field').value),operation,name:document.getElementById('task-name').value.trim(),customer:document.getElementById('task-customer').value,priority,createdOn:dispatchDate,dueDate:dueDate||null,harvestYear:2026,applicationMap:operation==='Säen',seedRate:operation==='Säen'?3200000:null,speed:({'Grubbern tief':12,'Grubbern flach':14,'Säen':10,'Hacken':5,'Striegeln':5})[operation],depth:operation==='Grubbern tief'?20:operation==='Grubbern flach'?5:null,robot:null});
  markPlanDraft('Neue Aufgabe im Arbeitsspeicher · Noch keinem Roboter zugewiesen');renderDispatch();document.getElementById('new-task').close();
};
loadDispatchHistory();
loadCommittedDispatchPlan();
renderDispatch();

function updateHeaderClock(){
  const now=new Date();
  document.getElementById('header-time').textContent=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'}).format(now);
  document.getElementById('header-time').dateTime=now.toISOString();
  document.getElementById('header-date').textContent=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'}).format(now);
}
updateHeaderClock();setInterval(updateHeaderClock,10000);
let plannedFieldId=null,selectedFieldForTask=null;
function setFieldWorkflowInstruction(text,hidden=false){const instruction=document.getElementById('field-workflow-instruction');if(!instruction)return;instruction.textContent=text;instruction.hidden=hidden;}
function startNewTaskPlanning(){
  location.hash='ackerschlagskarte';
  setTimeout(openFieldSelector,0);
}
function openFieldSelector(selectedId=null){
  selectedFieldForTask=null;
  document.querySelector('#fields > .field-layout').hidden=true;
  document.getElementById('field-record').hidden=true;
  document.getElementById('field-planner').hidden=true;
  document.getElementById('field-selector').hidden=false;
  setFieldWorkflowInstruction('',true);
  document.getElementById('field-selector-instruction').hidden=false;
  const select=document.getElementById('field-selector-select');
  select.innerHTML='<option value="">Bitte auswählen …</option>'+fields.map(field=>`<option value="${field.id}">${field.name} · ${field.area} · ${field.crop}</option>`).join('');
  select.value='';
  document.getElementById('field-selector-confirm').disabled=true;
  document.getElementById('field-selector-summary').hidden=true;
  document.getElementById('field-selector-status').textContent='Wähle eine Fläche aus, um fortzufahren.';
  renderFieldSelectorMap();
  if(selectedId){selectFieldForTask(selectedId);}
}
function renderFieldSelectorMap(){
  const map=document.getElementById('task-field-selector-map');if(!map)return;
  map.classList.remove('map-viewport');map.innerHTML=landscape('fields').replace(/<\/svg>$/,fieldLabelLayer()+'</svg>');enableMap(map);
  map.querySelectorAll('.field-shape').forEach(shape=>{
    const id=Number(shape.dataset.field);
    shape.addEventListener('click',()=>selectFieldForTask(id));
    shape.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectFieldForTask(id);}});
  });
}
function selectFieldForTask(id){
  const field=fields.find(item=>item.id===id);if(!field)return;
  if(selectedFieldForTask===id){openFieldPlanner(id);return;}
  selectedFieldForTask=id;
  const select=document.getElementById('field-selector-select');select.value=String(id);
  document.querySelectorAll('#task-field-selector-map .field-shape').forEach(shape=>{const active=Number(shape.dataset.field)===id;shape.classList.toggle('selected',active);shape.setAttribute('aria-pressed',String(active));});
  document.getElementById('field-selector-status').textContent=`${field.name} ausgewählt. Eingabe unten bestätigen oder den ausgewählten Schlag erneut anklicken.`;
  const summary=document.getElementById('field-selector-summary');summary.hidden=false;summary.innerHTML=`<strong>${field.name}</strong><span>${field.area} · ${field.crop}</span>`;
  document.getElementById('field-selector-confirm').disabled=false;
}
function confirmFieldSelection(){if(selectedFieldForTask)openFieldPlanner(selectedFieldForTask);}
document.getElementById('field-selector-select').onchange=event=>{const id=Number(event.target.value);if(id)selectFieldForTask(id);};
function closeFieldSelector(){
  document.getElementById('field-selector').hidden=true;
  document.querySelector('#fields > .field-layout').hidden=false;
  document.getElementById('field-selector-instruction').hidden=true;
  setFieldWorkflowInstruction('',true);
}
function openFieldPlanner(id){
  document.body.classList.remove('field-record-open');
  plannedFieldId=id;
  document.getElementById('planner-priority').value='flexible';
  document.getElementById('planner-customer').value='Hof Grünpark';
  document.getElementById('planner-task-name').value='';
  document.getElementById('planner-task-name').dataset.suggestedName='';
  syncTaskDueDate('planner-priority','planner-due-date');
  const f=fields.find(f=>f.id===id);
  document.querySelector('#fields > .field-layout').hidden=true;
  document.getElementById('field-selector').hidden=true;
  document.getElementById('field-planner').hidden=false;
  document.getElementById('field-selector-instruction').hidden=true;
  setFieldWorkflowInstruction('Informationen eintragen und Aufgabenvorschlag prüfen',false);
  document.getElementById('planner-name').textContent=f.name;
  document.getElementById('planner-meta').textContent=f.area+' · '+f.crop;
  const cropSelect=document.getElementById('seed-crop');
  cropSelect.replaceChildren(...[...new Set([f.crop,'Winterweizen','Wintergerste','Winterroggen','Triticale','Sommergerste','Hafer','Mais','Raps'])].map(crop=>new Option(crop,crop)));
  cropSelect.value=f.crop;
  const op=fieldPlanning[id].next;
  document.getElementById('planner-operation').value=op.startsWith('Säen')?'Säen':op.startsWith('Hacken')?'Hacken':op.startsWith('Striegeln')?'Striegeln':op.includes('tief')?'Grubbern tief':'Grubbern flach';
  updateSuggestedTaskName(document.getElementById('planner-task-name'),id,document.getElementById('planner-operation').value);
  document.getElementById('planner-save-button').disabled=false;
  document.getElementById('planner-save-button').textContent='In Auftragsspeicher übertragen';
  document.getElementById('planner-save-status').textContent='';
  const standardAngle=fieldDirections[id]==='horizontal'?90:0;
  document.getElementById('standard-direction').textContent=standardAngle+'° · '+(standardAngle===0?'vertikal':'horizontal');
  document.getElementById('planner-angle').value=standardAngle;
  document.getElementById('headland-count').value='2';
  const saveArea=document.querySelector('#field-planner .planner-save');
  if(saveArea&&!document.getElementById('planner-after-save')){const afterSave=document.createElement('div');afterSave.id='planner-after-save';afterSave.className='planner-after-save';afterSave.hidden=true;afterSave.innerHTML='<button type="button" class="planner-dispatch-button" onclick="location.hash=\'auftragsverwaltung\'">Disposition öffnen</button><button type="button" class="planner-more-task-button" onclick="startNewTaskPlanning()">+ weitere Aufgabe planen</button>';saveArea.append(afterSave);}
  const afterSave=document.getElementById('planner-after-save');if(afterSave)afterSave.hidden=true;
  updatePlannerOperation();
  drawFieldRoutes(f);
}
function returnToFieldSelector(){
  document.getElementById('field-planner').hidden=true;
  openFieldSelector(plannedFieldId);
}
function closeFieldPlanner(){
  document.getElementById('field-planner').hidden=true;
  document.getElementById('field-selector').hidden=true;
  document.querySelector('#fields > .field-layout').hidden=false;
  document.getElementById('field-selector-instruction').hidden=true;
  setFieldWorkflowInstruction('',true);
}
const fieldDirections={1:'vertical',2:'horizontal',3:'vertical',4:'vertical',5:'horizontal',6:'horizontal',7:'horizontal',8:'vertical'};
function updatePlannerOperation(){
  const op=document.getElementById('planner-operation').value;
  document.getElementById('planner-speed').value=({'Grubbern tief':12,'Grubbern flach':14,'Säen':10,'Hacken':5,'Striegeln':5})[op]||12;
  document.getElementById('planner-depth').value=op==='Grubbern tief'?20:5;
  document.getElementById('depth-label').hidden=!op.startsWith('Grubbern');
  document.getElementById('seed-settings').hidden=op!=='Säen';
}
function normalizePlannerOperationSettings(){
  const operation=document.getElementById('planner-operation')?.value,applicationMap=document.getElementById('seed-application-map');
  if(applicationMap&&typeof isSeedOperation==='function'&&!isSeedOperation(operation))applicationMap.checked=false;
}
document.getElementById('planner-operation').onchange=()=>{normalizePlannerOperationSettings();updatePlannerOperation();if(plannedFieldId){updateSuggestedTaskName(document.getElementById('planner-task-name'),plannedFieldId,document.getElementById('planner-operation').value);drawFieldRoutes(fields.find(f=>f.id===plannedFieldId));}};
window.prepareWizardFieldPlan=function(fieldId,operation='Grubbern flach'){
  openFieldPlanner(Number(fieldId));
  const select=document.getElementById('planner-operation'),field=fields.find(item=>item.id===Number(fieldId)),name=document.getElementById('planner-task-name');
  if(!select||!field||!name)return;
  select.value=operation;
  updatePlannerOperation();
  name.value=`${field.name} - ${operation}`;
  name.dataset.suggestedName=name.value;
  const applicationMap=document.getElementById('seed-application-map');
  if(operation!=='SÃ¤en'&&applicationMap)applicationMap.checked=false;
  drawFieldRoutes(field);
};
document.getElementById('planner-priority').onchange=()=>syncTaskDueDate('planner-priority','planner-due-date');
['seed-rate','seed-application-map','tramline-spacing','headland-count'].forEach(id=>document.getElementById(id).onchange=()=>{if(plannedFieldId)drawFieldRoutes(fields.find(f=>f.id===plannedFieldId));});
document.getElementById('planner-angle').oninput=()=>{if(plannedFieldId&&document.getElementById('planner-angle').validity.valid)drawFieldRoutes(fields.find(f=>f.id===plannedFieldId));};
function drawFieldRoutes(f){
  const ns='http://www.w3.org/2000/svg',isSeed=document.getElementById('planner-operation').value==='Säen';
  const angle=Number(document.getElementById('planner-angle').value),radians=angle*Math.PI/180;
  const useApplicationMap=isSeed&&document.getElementById('seed-application-map').checked;
  const headlands=Number(document.getElementById('headland-count').value);
  const workingScale=Math.min(.77,.93-headlands*.08);
  const seedRate=Number(document.getElementById('seed-rate').value),tramSpacing=Number(document.getElementById('tramline-spacing').value);
  const fmt=n=>Math.round(n).toLocaleString('de-DE');
  const probe=document.createElementNS(ns,'svg');
  probe.style.cssText='position:absolute;left:-10000px;top:0;width:1040px;height:900px';
  const shape=document.createElementNS(ns,'path');shape.setAttribute('d',f.path);probe.append(shape);document.body.append(probe);
  const b=shape.getBBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  const pad=Math.max(b.width,b.height)*.12,view=[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad];
  const cos=Math.cos(radians),sin=Math.sin(radians);
  const point=(x,y)=>({x:cx+(x-cx)*cos+(y-cy)*sin,y:cy-(x-cx)*sin+(y-cy)*cos});
  const corners=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>({x:cx+(x-cx)*cos-(y-cy)*sin,y:cy+(x-cx)*sin+(y-cy)*cos}));
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);
  const local={x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
  const pair=p=>`${p.x} ${p.y}`;
  const lines=[],count=isSeed?14:10,sw=Math.max(b.width,b.height)*.009;
  const inside=(x,y)=>{const world=point(x,y),p=probe.createSVGPoint();p.x=cx+(world.x-cx)/workingScale;p.y=cy+(world.y-cy)/workingScale;return shape.isPointInFill(p);};
  for(let i=0;i<count;i++){
    const x=local.x+local.width*(.17+i*.66/(count-1)),ys=[];
    for(let j=0;j<=400;j++){const y=local.y+j*local.height/400;if(inside(x,y))ys.push(y);}
    if(ys.length>4){const top=ys[0]+sw,bottom=ys[ys.length-1]-sw;lines.push({x,start:i%2?bottom:top,end:i%2?top:bottom});}
  }
  const color=t=>`hsl(${140*(1-t)} 58% 42%)`;
  const arrow=(x,y,dx,dy)=>{const norm=Math.hypot(dx,dy)||1,ux=dx/norm,uy=dy/norm,r=sw*1.8;return `<path d="M${x-ux*r-uy*r} ${y-uy*r+ux*r}L${x+ux*r} ${y+uy*r}L${x-ux*r+uy*r} ${y-uy*r-ux*r}" fill="none" stroke="white" stroke-width="${sw*.6}" stroke-linejoin="round"/>`;};
  const tracks=lines.map((l,i)=>{
    const start=point(l.x,l.start),end=point(l.x,l.end),mid=point(l.x,(l.start+l.end)/2);let join='';
    if(i<lines.length-1){const next=lines[i+1],dir=l.end>l.start?1:-1,out=(l.end+next.start)/2+dir*local.height*.045;join=`<path d="M${pair(end)}C${pair(point(l.x,out))} ${pair(point(next.x,out))} ${pair(point(next.x,next.start))}" fill="none" stroke="${color(i/lines.length*.64)}" stroke-width="${sw}"/>`;}
    return `<path d="M${pair(start)}L${pair(end)}" fill="none" stroke="${color(i/lines.length*.64)}" stroke-width="${sw}" stroke-linecap="round"/>${join}${arrow(mid.x,mid.y,end.x-start.x,end.y-start.y)}`;
  }).join('');
  let previous=lines.length?point(lines[lines.length-1].x,lines[lines.length-1].end):{x:cx,y:cy};
  const first=lines.length?point(lines[0].x,lines[0].start):previous;
  const length=shape.getTotalLength();let circuits='';
  Array.from({length:headlands},(_,i)=>.94-(headlands-1-i)*.08).forEach((scale,lap)=>{
    const points=Array.from({length:160},(_,i)=>{const p=shape.getPointAtLength(i/160*length);return {x:cx+(p.x-cx)*scale,y:cy+(p.y-cy)*scale};});
    let nearest=0;points.forEach((p,i)=>{if(Math.hypot(p.x-previous.x,p.y-previous.y)<Math.hypot(points[nearest].x-previous.x,points[nearest].y-previous.y))nearest=i;});
    const start=points[nearest];
    circuits+=`<path d="M${pair(previous)}L${pair(start)}" fill="none" stroke="${color(.65+lap*.35/Math.max(1,headlands))}" stroke-width="${sw}"/>`;
    for(let i=0;i<160;i++){
      const a=points[(nearest+i)%160],z=points[(nearest+i+1)%160];
      circuits+=`<path d="M${pair(a)}L${pair(z)}" fill="none" stroke="${color(.65+(lap+i/159)*.35/Math.max(1,headlands))}" stroke-width="${sw}" stroke-linecap="round"/>`;
      if(i%40===20)circuits+=arrow(a.x,a.y,z.x-a.x,z.y-a.y);
    }
    previous=start;
  });
  probe.remove();
  function endpoint(p,isStart){
    const {x,y}=p,col=isStart?'#238454':'#bd4840',size=sw*3.2;
    return `<circle cx="${x}" cy="${y}" r="${sw*1.6}" fill="${col}" stroke="white" stroke-width="${sw*.6}"/><rect x="${x-size*2}" y="${y-size*3.3}" width="${size*4}" height="${size*1.65}" rx="${sw}" fill="white" stroke="${col}" stroke-width="${sw*.25}"/><text x="${x}" y="${y-size*2.13}" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="${size}">${isStart?'Start':'Stopp'}</text>`;
  }
  let seedZones='',tramlines='',seedKey='';
  if(isSeed){
    if(useApplicationMap)seedZones=fieldApplicationZoneMarkup(f,b,2026,'seed-field-clip');
    lines.forEach((l,i)=>{if(!tramSpacing||i%Math.round(tramSpacing/3)!==2)return;[-sw*1.4,sw*1.4].forEach(offset=>{const a=point(l.x+offset,l.start),z=point(l.x+offset,l.end);tramlines+=`<path d="M${pair(a)}L${pair(z)}" stroke="white" stroke-width="${sw*1.2}"/><path d="M${pair(a)}L${pair(z)}" stroke="#283e51" stroke-width="${sw*.65}" stroke-dasharray="${sw*3} ${sw*1.5}"/>`;});});
    if(useApplicationMap)seedKey=`<div class="seed-map-key"><strong>Aussaat-Applikationskarte</strong><span class="seed-key-sub">Saatstärke · Körner/ha</span><div class="seed-zone-row"><i style="background:#d9d4a4"></i><span>${fmt(seedRate*.9)}</span><b style="width:82%"></b></div><div class="seed-zone-row"><i style="background:#a9cbbf"></i><span>${fmt(seedRate)}</span><b style="width:91%"></b></div><div class="seed-zone-row"><i style="background:#91b3cb"></i><span>${fmt(seedRate*1.1)}</span><b style="width:100%"></b></div></div>`;
  }
  document.getElementById('task-map-slot').innerHTML=`<div id="task-route-map" data-aspect="${view[2]/view[3]}"><svg viewBox="${view.join(' ')}" xmlns="${ns}" role="img" aria-label="Spurvorschlag für ${f.name}, ${angle} Grad${useApplicationMap?', mit Saatzonen':''}${isSeed&&tramSpacing?', mit Fahrgassen':''}"><path d="${f.path}" fill="#dce7ce" stroke="#7c9670" stroke-width="${sw*.7}"/>${seedZones}${tracks}${circuits}${tramlines}${endpoint(first,true)}${endpoint(previous,false)}</svg></div>${seedKey}<div class="route-legend"><span><i class="route-gradient"></i> Start → Stopp</span></div>`;
  document.getElementById('planner-track-count').textContent=lines.length+' Bahnen · '+angle+'°';
  enableMap(document.getElementById('task-route-map'));
}
// iPadOS kann bei geöffneter Bildschirmtastatur den Touch-Zielknoten vom
// sichtbaren Button entkoppeln. Die sichtbaren Touch-Koordinaten werden deshalb
// für den Planungsbutton zusätzlich direkt gegen dessen aktuelle Fläche geprüft.
document.addEventListener('touchend',event=>{
  const button=document.getElementById('planner-save-button'),touch=event.changedTouches?.[0];
  if(!button||button.disabled||!touch||event.target?.closest?.('#planner-save-button'))return;
  const rect=button.getBoundingClientRect(),viewport=window.visualViewport;
  const x=touch.clientX+(viewport?.offsetLeft||0),y=touch.clientY+(viewport?.offsetTop||0);
  if(x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom){event.preventDefault();button.click();}
},{passive:false});

function saveFieldTask(){
  const operation=document.getElementById('planner-operation').value;
  if(!document.getElementById('planner-angle').reportValidity()||!document.getElementById('planner-speed').reportValidity())return;
  if(operation.startsWith('Grubbern')&&!document.getElementById('planner-depth').reportValidity())return;
  if(operation==='Säen'&&!document.getElementById('seed-rate').reportValidity())return;
  const nameInput=document.getElementById('planner-task-name'),dateInput=document.getElementById('planner-due-date'),priority=document.getElementById('planner-priority').value;
  if(!nameInput.reportValidity()||!document.getElementById('planner-customer').reportValidity()||!dateInput.reportValidity())return;
  dispatchTasks.push({id:Math.max(0,...allStorageTasks().map(t=>t.id))+1,field:plannedFieldId,operation,name:nameInput.value.trim(),customer:document.getElementById('planner-customer').value,priority,createdOn:dispatchDate,dueDate:dateInput.value||null,harvestYear:2026,speed:Number(document.getElementById('planner-speed').value),crop:operation==='Säen'?document.getElementById('seed-crop').value:null,applicationMap:operation==='Säen'&&document.getElementById('seed-application-map').checked,seedRate:operation==='Säen'?Number(document.getElementById('seed-rate').value):null,tramlineSpacing:operation==='Säen'?Number(document.getElementById('tramline-spacing').value):null,direction:Number(document.getElementById('planner-angle').value),bearingDegrees:Number(document.getElementById('planner-angle').value),headlandPasses:Number(document.getElementById('headland-count').value),depth:operation.startsWith('Grubbern')?Number(document.getElementById('planner-depth').value):null,workingWidth:3,robot:null});
  markPlanDraft('Neue Aufgabe aus der Schlagplanung · Zuweisung im Einsatzplan prüfen');renderDispatch();
  document.getElementById('planner-save-status').textContent='Im Aufgabenspeicher.';
  document.getElementById('planner-save-button').disabled=true;
  document.getElementById('planner-after-save').hidden=false;
  setFieldWorkflowInstruction('Neuen Auftrag anlegen oder zur Disposition wechseln, um den angelegten Auftrag einzuplanen',false);
  document.getElementById('planner-save-button').textContent='Übertragen ✓';
  requestAnimationFrame(()=>{
    const afterSave=document.getElementById('planner-after-save');
    afterSave?.scrollIntoView({behavior:'smooth',block:'end'});
    afterSave?.querySelector('.planner-dispatch-button')?.focus({preventScroll:true});
    document.dispatchEvent(new Event('roboplan-planner-saved'));
  });
}

// Schlagkartei: Beispieldaten für den interaktiven Entwurf.
let recordFieldId=1;
function closeFieldRecord(){
  document.getElementById('field-record').hidden=true;
  document.querySelector('#fields > .field-layout').hidden=false;
  document.body.classList.remove('field-record-open');
  document.querySelector('body>main').scrollTop=0;
}
const recordMetricOptions=[
  ['humus','Humusgehalt (%)'],['nitrogen','Stickstoff (N, mg/kg)'],['phosphorus','Phosphor (P, mg/kg)'],['potassium','Kalium (K, mg/kg)'],['magnesium','Magnesium (Mg, mg/kg)'],['ph','pH-Wert'],['crop','Fruchtfolge / Anbauhistorie'],['yield','Ertragsverlauf (dt/ha)'],['balance','Wirtschaftlichkeit (€/ha)']
];
function recordCropForChart(fieldId,year){
  if(recordYears.includes(year))return fieldRecordForYear(fieldId,year).crop;
  const profile=fieldRecordProfiles[fieldId],rotation=[...profile.crops,'Hafer','Raps','Mais','Triticale'];
  return rotation[((2026-year+fieldId*2)%rotation.length+rotation.length)%rotation.length];
}
function recordMetricValue(fieldId,year,metric){
  const seed=fieldId*17+year*3,variation=Math.sin(seed)*.55+Math.cos(seed*.37)*.3;
  const recentIndex=Math.max(0,Math.min(recordYears.length-1,2026-year));
  const baseYield=fieldRecordProfiles[fieldId].yields[recentIndex];
  if(metric==='crop')return recordCropForChart(fieldId,year);
  if(metric==='yield')return Math.max(20,baseYield+(year<2023?(year-2023)*.65:0)+variation*7);
  if(metric==='humus')return 2.2+(fieldId%4)*.16+(year-2017)*.012+variation*.08;
  if(metric==='nitrogen')return 42+fieldId*2.7+(year-2017)*.55+variation*4;
  if(metric==='phosphorus')return 15+fieldId*1.1+(year-2017)*.18+variation*1.8;
  if(metric==='potassium')return 78+fieldId*4.2+(year-2017)*.42+variation*5;
  if(metric==='magnesium')return 61+fieldId*2.5+(year-2017)*.3+variation*3;
  if(metric==='ph')return 6.05+(fieldId%5)*.11+(year-2017)*.006+variation*.05;
  const yieldValue=recordMetricValue(fieldId,year,'yield'),crop=recordCropForChart(fieldId,year),prices={Weizen:24,'Winterweizen':24,'Winterraps':46,'Wintergerste':20,'Winterroggen':21,'Zuckerrüben':5.2,Mais:22,Gerste:20,Raps:45,Grünland:18,Kartoffeln:14,Hafer:22,Triticale:22};
  const price=prices[crop]||23,revenue=yieldValue*price,costs=870+fieldId*13+(year-2017)*8+Math.abs(variation)*95;
  return revenue-costs;
}
function recordMetricFormat(value,metric){
  if(metric==='crop')return value;
  const decimals=['humus','ph'].includes(metric)?1:0;
  return Number(value).toLocaleString('de-DE',{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
}
function renderRecordMetricChart(fieldId){
  const metric=document.getElementById('record-metric').value,years=Array.from({length:10},(_,index)=>2017+index),values=years.map(year=>recordMetricValue(fieldId,year,metric));
  const width=420,height=258,left=88,right=412,top=24,bottom=202,plotWidth=right-left,plotHeight=bottom-top,xAt=index=>left+index*plotWidth/(years.length-1);
  let chart;
  if(metric==='crop'){
    const cropTypes=[
      {label:'Weizen',aliases:['Weizen','Winterweizen'],color:'#d7a62d'},
      {label:'Raps',aliases:['Raps','Winterraps'],color:'#73964c'},
      {label:'Gerste',aliases:['Gerste','Wintergerste'],color:'#4d8b72'},
      {label:'Mais',aliases:['Mais'],color:'#d87936'},
      {label:'Zuckerrüben',aliases:['Zuckerrüben'],color:'#b9657a'},
      {label:'Grünland',aliases:['Grünland'],color:'#43856b'},
      {label:'Kartoffeln',aliases:['Kartoffeln'],color:'#9c704b'},
      {label:'Hafer',aliases:['Hafer'],color:'#b7a052'},
      {label:'Triticale',aliases:['Triticale'],color:'#8469a7'}
    ];
    const styleFor=value=>cropTypes.find(type=>type.aliases.includes(value))||{label:value,color:'#64748b'};
    const legend=[...new Map(values.map(value=>{const style=styleFor(value);return [style.label,style]})).values()];
    const barLeft=12,barRight=408,barY=28,barHeight=36,axisY=82,yearY=105,segmentWidth=(barRight-barLeft)/years.length,clipId=`record-crop-clip-${fieldId}`;
    chart=`<div class="record-crop-chart"><svg viewBox="0 0 ${width} 145" role="img" aria-label="Fruchtfolge von 2017 bis 2026: ein Balken je Erntejahr, die Farben zeigen die angebaute Frucht"><defs><clipPath id="${clipId}"><rect x="${barLeft}" y="${barY}" width="${barRight-barLeft}" height="${barHeight}" rx="7"/></clipPath></defs><g clip-path="url(#${clipId})">${values.map((value,index)=>`<rect x="${barLeft+index*segmentWidth}" y="${barY}" width="${segmentWidth}" height="${barHeight}" fill="${styleFor(value).color}"><title>${years[index]} · ${escapeHtml(value)}</title></rect>`).join('')}</g><g class="record-chart-crop-axis"><path d="M${barLeft} ${axisY}H${barRight}"/>${years.map((year,index)=>{const x=barLeft+(index+.5)*segmentWidth;return `<path d="M${x} ${axisY-3}V${axisY+3}"/><text class="record-chart-year" x="${x}" y="${yearY}" text-anchor="middle">${year}</text>`;}).join('')}</g></svg><div class="record-chart-crop-legend" role="list" aria-label="Legende der angebauten Früchte">${legend.map(item=>`<span class="record-chart-crop-legend-item" role="listitem"><i class="record-chart-crop-swatch" style="background-color:${item.color}"></i>${escapeHtml(item.label)}</span>`).join('')}</div></div>`;
  }else{
    const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.16,metric==='ph'?0.08:1),low=min-pad,high=max+pad,yAt=value=>bottom-(value-low)/(high-low)*plotHeight;
    const path=values.map((value,index)=>`${index?'L':'M'}${xAt(index)} ${yAt(value)}`).join(' '),area=`${path} L${xAt(values.length-1)} ${bottom} L${xAt(0)} ${bottom} Z`,unit=metric==='balance'?'€ / ha':metric==='yield'?'dt/ha':metric==='humus'?'%':metric==='ph'?'pH':'mg/kg';
    chart=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(recordMetricOptions.find(option=>option[0]===metric)[1])} von 2017 bis 2026"><defs><linearGradient id="record-chart-fill-${fieldId}-${metric}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6f9b5b" stop-opacity=".36"/><stop offset="1" stop-color="#6f9b5b" stop-opacity=".03"/></linearGradient></defs><text class="record-chart-unit" x="${left}" y="14">${unit}</text><g class="record-chart-grid">${Array.from({length:5},(_,index)=>{const value=high-index*(high-low)/4,y=top+index*plotHeight/4;return `<path d="M${left} ${y}H${right}"/><text x="${left-10}" y="${y+4}" text-anchor="end">${recordMetricFormat(value,metric)}</text>`;}).join('')}</g><path class="record-chart-area" d="${area}" fill="url(#record-chart-fill-${fieldId}-${metric})"/><path class="record-chart-line" d="${path}"/>${values.map((value,index)=>`<circle class="record-chart-point" cx="${xAt(index)}" cy="${yAt(value)}" r="5"><title>${years[index]} · ${recordMetricFormat(value,metric)} ${unit}</title></circle>`).join('')}${years.map((year,index)=>`<text class="record-chart-year" x="${xAt(index)}" y="${bottom+23}" text-anchor="middle">${year}</text>`).join('')}</svg>`;
  }
  document.getElementById('record-metric-chart').innerHTML=chart;
  document.querySelector('.record-chart-note').textContent=metric==='balance'
    ?'Jahresüberschuss pro Hektar = Ertrag × Beispielpreis − beispielhafte Ausgaben. Schematische Demo-Werte, keine Betriebsbuchhaltung.'
    :'2017–2026 · Schematische Demo-Jahreswerte, keine gemessenen Betriebsdaten.';
}
function updateFieldMetrics(){renderRecordMetricChart(recordFieldId);}
function openFieldRecord(id){
 const field=fields.find(item=>item.id===id);if(!field)return;
 recordFieldId=id;
 document.querySelector('#fields > .field-layout').hidden=true;document.getElementById('field-planner').hidden=true;
 document.body.classList.add('field-record-open');
 document.querySelector('body>main').scrollTop=0;
 const record=document.getElementById('field-record');record.hidden=false;
 record.innerHTML=`<div class="planner-heading record-heading"><button class="planner-back" onclick="closeFieldRecord()">← Zurück zu den Ackerschlägen</button><div class="planner-breadcrumb"><span>Schlagkartei</span><span>/</span><div class="record-title-group"><h1>${escapeHtml(field.name)}</h1><span class="sub" id="record-subtitle"></span></div></div><button class="record-analysis-trigger" type="button" onclick="openFieldAnalysis()">✧ KI-Analyse</button><label class="record-season-picker"><span>Erntejahr / Nutzung</span><select id="record-year" onchange="updateFieldRecord()">${recordYears.map(year=>`<option value="${year}">Erntejahr ${year}</option>`).join('')}</select></label></div>
 <div class="record-layout"><div class="panel record-map-panel"><div class="record-map-toolbar"><h2 class="record-map-heading">Karten-Layer</h2><label aria-label="Karten-Layer"><select id="record-layer" onchange="updateFieldRecord()"><option value="standard">Standard-Ansicht</option><option value="soil">Bodentyp</option><option value="application">Applikationskarte</option><option value="yield">Ertragskarte</option><option value="bbch">BBCH-Stadium und Pflanzenhöhe</option><option value="health">Pflanzengesundheit und Unkraut</option><option value="moisture">Bodenfeuchte und Befahrbarkeit</option></select></label></div><div id="record-map-slot"></div><div id="record-map-key"></div></div>
 <section class="panel record-section record-info-panel"><h2>Schlagsinformationen und Erträge</h2><dl class="record-facts"><div><dt>Feldgröße</dt><dd>${field.area}</dd></div><div><dt>Frucht im Erntejahr</dt><dd id="record-crop"></dd></div><div><dt>Bodentyp</dt><dd id="record-soil"></dd></div><div><dt>Mittlerer Ertrag</dt><dd id="record-yield"></dd></div></dl><label class="record-metric-picker">Kennwert im Jahresverlauf<select id="record-metric" onchange="updateFieldMetrics()">${recordMetricOptions.map(([value,label])=>`<option value="${value}"${value==='crop'?' selected':''}>${escapeHtml(label)}</option>`).join('')}</select></label><div id="record-metric-chart"></div><p class="record-chart-note">2017–2026 · Schematische Demo-Jahreswerte, keine gemessenen Betriebsdaten.</p></section>
 <section class="panel record-section record-history-panel"><h2>Letzte Arbeiten <span class="tiny" id="record-history-year"></span></h2><div id="record-history"></div><button class="record-dispatch-link" type="button" onclick="openFieldTaskArchive(${field.id},Number(document.getElementById('record-year').value))">Alle Arbeiten auf diesem Schlag anzeigen</button></section>
 <div class="record-support-stack"><div class="panel record-weather"><h2>Wetter am Feld</h2><p class="record-weather-summary">☀ 14 °C · Leicht bewölkt</p><div class="weather-values"><span>Wind <b>8 km/h · W</b></span><span>Niederschlag <b>0,2 mm</b></span><span>Bodenfeuchte <b>24 %</b></span></div><p>Heute trocken · Morgen 2 mm Regen</p></div><section class="panel record-section record-suggestions"><h2>Nächste Arbeiten</h2><p id="record-next"></p><button class="primary" onclick="document.getElementById('field-record').hidden=true;openFieldPlanner(${field.id})">Aufgabe planen ↗</button></section></div></div>`;
 updateFieldRecord();
}
function updateFieldRecord(){
 const field=fields.find(item=>item.id===recordFieldId);if(!field)return;
 const year=Number(document.getElementById('record-year').value),layerSelect=document.getElementById('record-layer');
 layerSelect.querySelectorAll('option[value="bbch"],option[value="health"],option[value="moisture"]').forEach(option=>option.disabled=year!==2026);
 if(year!==2026&&['bbch','health','moisture'].includes(layerSelect.value))layerSelect.value='standard';
 const layer=layerSelect.value,record=fieldRecordForYear(field.id,year);
 document.getElementById('record-subtitle').textContent=`${field.area} · ${record.crop}`;
 document.getElementById('record-crop').textContent=record.crop;
 document.getElementById('record-soil').textContent=record.soil.join(' · ');
 document.getElementById('record-yield').textContent=`${record.yield} dt/ha`;
 document.getElementById('record-history-year').textContent=year;
 document.getElementById('record-next').textContent=fieldPlanning[field.id].next+' · Vorschlag für die aktuelle Saison 2026.';
 const mapTask=allStorageTasks().find(task=>task.field===field.id&&taskHarvestYear(task)===year&&task.operation==='Säen'&&task.applicationMap);
 const map=fieldRecordMap(field,year,layer,mapTask);
 document.getElementById('record-map-slot').innerHTML=`<div id="record-map" data-aspect="${map.aspect}">${map.svg}</div>`;
 document.getElementById('record-map-key').innerHTML=map.legend;
 updateFieldMetrics();
 const history=allStorageTasks().filter(task=>task.field===field.id&&isPastStorageTask(task)&&taskHarvestYear(task)===year).sort((a,b)=>(b.plannedEndDate||'').localeCompare(a.plannedEndDate||'')||taskDisplayName(a).localeCompare(taskDisplayName(b),'de'));
 document.getElementById('record-history').innerHTML=history.length?history.map(task=>{
   const date=task.plannedEndDate||task.createdOn,robot=task.robot?robotShortName(task.robot):'';
   const detail=[task.crop||record.crop,task.seedRate?`${task.seedRate.toLocaleString('de-DE')} Körner/ha`:null,robot].filter(Boolean).map(escapeHtml).join(' · ');
   return `<div class="record-work"><time datetime="${date}">${formatStorageDate(date)}</time><div><strong>${escapeHtml(taskDisplayName(task))}</strong><span>${detail||escapeHtml(task.operation)}</span></div><button class="record-work-details" type="button" aria-label="Details zu ${escapeHtml(taskDisplayName(task))}" onclick="openTaskOverview(${task.id})">Details</button></div>`;
 }).join(''):'<p class="record-history-empty">Für dieses Erntejahr sind keine abgeschlossenen Aufträge auf diesem Schlag gespeichert.</p>';
 enableMap(document.getElementById('record-map'));
}
function openFieldAnalysis(){
 const field=fields.find(item=>item.id===recordFieldId);if(!field)return;
 const year=Number(document.getElementById('record-year').value),record=fieldRecordForYear(field.id,year);
 const humus=recordMetricValue(field.id,year,'humus'),ph=recordMetricValue(field.id,year,'ph');
 const humusAssessment=humus>=2.5?'gut':'beobachten';
 const phAssessment=ph>=6&&ph<=7?'im günstigen Bereich':'prüfen';
 const tasks=allStorageTasks().filter(task=>task.field===field.id&&taskHarvestYear(task)===year&&!isPastStorageTask(task))
  .sort((a,b)=>(taskDeadline(a)||'9999-12-31').localeCompare(taskDeadline(b)||'9999-12-31'));
 const taskList=tasks.length?tasks.map(task=>`<li><strong>${escapeHtml(taskDisplayName(task))}</strong><span>${task.robot?`Geplant · ${escapeHtml(robotShortName(task.robot))}`:'Offen'}${taskDeadline(task)?` · Fällig ${escapeHtml(formatStorageDate(taskDeadline(task)))}`:''}</span></li>`).join(''):'<li class="dashboard-analysis-empty">Derzeit ist kein offener oder geplanter Auftrag für dieses Erntejahr hinterlegt.</li>';
 document.getElementById('field-analysis-title').textContent=`KI-Analyse · ${field.name}`;
 document.getElementById('field-analysis-content').innerHTML=`<section><h3>Schlagbewertung · Erntejahr ${year}</h3><ul class="dashboard-analysis-list"><li><strong>Kultur</strong><span>${escapeHtml(record.crop)}</span></li><li><strong>Humusgehalt</strong><span>${humus.toFixed(1).replace('.',',')} % · ${humusAssessment}</span></li><li><strong>pH-Wert</strong><span>${ph.toFixed(1).replace('.',',')} · ${phAssessment}</span></li><li><strong>Bodentyp</strong><span>${escapeHtml(record.soil.join(' · '))}</span></li><li><strong>Mittlerer Ertrag</strong><span>${record.yield} dt/ha · Beispielwert</span></li><li><strong>Nächste Maßnahme · Saison 2026</strong><span>${escapeHtml(fieldPlanning[field.id].next)}</span></li></ul></section><section><h3>Offene und geplante Aufträge</h3><ul class="dashboard-analysis-list">${taskList}</ul></section><p class="dashboard-analysis-note">Schematische Demo-Auswertung, keine gemessenen Boden- oder Ertragsdaten.</p>`;
 const dialog=document.getElementById('field-analysis-dialog');
 if(!dialog.open)dialog.showModal();
}
function planFieldFromAnalysis(){
 document.getElementById('field-analysis-dialog').close();
 document.getElementById('field-record').hidden=true;
 openFieldPlanner(recordFieldId);
}
function openFieldTaskArchive(fieldId,harvestYear){
  if(!fields.some(field=>field.id===fieldId))return;
  storagePeriodFilter='all';storageStatusFilter='all';storageSort='deadline';
  storageHarvestYearFilter=recordYears.includes(Number(harvestYear))?String(Number(harvestYear)):'all';
  storageDateFrom='';storageDateTo='';
  storageWorkFilters=[];storageRobotFilters=[];storageFieldFilters=[String(fieldId)];storageCustomerFilters=[];
  storageFilterDialogApplied=true;syncStorageFilterTrigger();renderDispatch();location.hash='arbeitsspeicher';
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.map-expanded .map-expand').forEach(button=>button.click());});

// Zahlenfelder haben für die Handheld-Navigation eine eigene Bearbeitungsebene.
// Erst nach Enter entsprechen Tab/Shift+Tab dem Drehen des Knopfes und
// Pfeil hoch/runter dem Joystick.
(function setupNumericKeyboardControls(){
  let editingInput=null;
  const isNumericInput=element=>element?.matches?.('input[type="number"],input[data-input-mode="numeric"],input[data-numpad-original-type="number"]');
  const isHandheldNavigation=()=>document.body.classList.contains('keyboard-navigation-active');
  function changeByKeyboard(input,increasing){
    const originalType=input.dataset.numpadOriginalType||input.type;
    if(originalType==='number'&&input.type!=='number'){
      const current=Number(String(input.value||'').replace(',','.'))||0,step=Number(input.step)||1,min=input.min===''?-Infinity:Number(input.min),max=input.max===''?Infinity:Number(input.max);
      const next=Math.min(max,Math.max(min,current+(increasing?step:-step)));
      input.value=String(Number.isInteger(next)?next:next.toFixed(4)).replace('.',',');
    }else{
      try{if(increasing)input.stepUp();else input.stepDown();}
      catch{input.value=String(Number(input.value||0)+(increasing?1:-1));}
    }
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }
  document.addEventListener('keydown',event=>{
    const input=isNumericInput(event.target)?event.target:null;
    if(!input||!isHandheldNavigation())return;
    if(event.key==='Enter'){
      event.preventDefault();
      event.stopImmediatePropagation();
      if(editingInput!==input){
        // Der erste Enter-Druck öffnet nur die Bearbeitungsebene. Erst danach
        // steuern Tab/Shift+Tab die Zahlenwerte des Feldes.
        input.focus({preventScroll:true});
        editingInput=input;
        return;
      }
      // Enter beendet zunächst nur die Zahlen-Bearbeitungsebene. Das
      // Bestätigen des gesamten Auftrags bleibt dem Auftrag-Button auf der
      // übergeordneten Ebene vorbehalten.
      editingInput=null;
      return;
    }
    if(event.key==='Backspace'&&editingInput===input){
      event.preventDefault();
      event.stopImmediatePropagation();
      editingInput=null;
      return;
    }
    if(editingInput!==input)return;
    const increasing=event.key==='ArrowUp'||(event.key==='Tab'&&!event.shiftKey);
    const decreasing=event.key==='ArrowDown'||(event.key==='Tab'&&event.shiftKey);
    if(!increasing&&!decreasing)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    editingInput=input;
    changeByKeyboard(input,increasing);
  },true);
  let touchState=null;
  function changeByTouch(input,increasing){
    try{if(increasing)input.stepUp();else input.stepDown();}
    catch{input.value=String(Number(input.value||0)+(increasing?1:-1));}
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function bindTouchInput(input){
    if(input.dataset.touchNumberBound)return;
    input.dataset.touchNumberBound='true';
    input.style.touchAction='none';
    input.addEventListener('pointerdown',event=>{
      if(event.pointerType==='mouse')return;
      // Ein Touch auf ein Zahlenfeld wählt im Hybridbetrieb direkt die
      // Bearbeitungsebene für den nächsten Drehimpuls aus. Die Touch-Geste
      // selbst bleibt davon unberührt.
      editingInput=input;
      document.body.classList.add('keyboard-navigation-active');
      touchState={input,lastY:event.clientY,pointerId:event.pointerId};
      try{input.setPointerCapture?.(event.pointerId);}catch{}
    },{passive:true});
    input.addEventListener('pointermove',event=>{
      if(!touchState||event.pointerId!==touchState.pointerId)return;
      const distance=touchState.lastY-event.clientY,steps=Math.trunc(distance/18);
      if(!steps)return;
      event.preventDefault();
      for(let step=0;step<Math.abs(steps);step++)changeByTouch(touchState.input,steps>0);
      touchState.lastY-=steps*18;
    },{passive:false});
    const endTouch=event=>{if(touchState&&event.pointerId===touchState.pointerId)touchState=null;};
    input.addEventListener('pointerup',endTouch,true);
    input.addEventListener('pointercancel',endTouch,true);
  }
  function bindTouchInputs(root=document){root.querySelectorAll?.('input[type="number"]').forEach(bindTouchInput);}
  bindTouchInputs();
  new MutationObserver(()=>bindTouchInputs()).observe(document.body,{subtree:true,childList:true});
  document.addEventListener('focusin',event=>{
    // Ein Fokuswechsel öffnet die Bearbeitung nicht automatisch. Das ist die
    // zusätzliche Handheld-Ebene zwischen Feldfokus und Werteänderung.
    // Beim ersten Touch-Klick ist der Status jedoch bereits im pointerdown-
    // Handler gesetzt; der anschließende focusin darf ihn nicht zurücksetzen.
    if(event.target===editingInput&&isHandheldNavigation())return;
    editingInput=null;
  });
  document.addEventListener('focusout',event=>{
    if(event.target===editingInput&&event.relatedTarget!==editingInput)editingInput=null;
  });
})();

// Tastatur-/Drehknopf-Navigation für die Übersicht.
// Backspace im Touch-Modus folgt den sichtbaren Zurück-Schaltflächen.
// Sobald Tab/Pfeile/Enter vom Handheld verwendet werden, bleibt die
// bestehende Ebenennavigation aktiv. Eine Berührung wechselt wieder in den
// normalen Touch-Modus.
(function setupTouchBackspaceNavigation(){
  let handheldMode=false;
  const editable=target=>Boolean(target?.matches?.('input,textarea,select,[contenteditable="true"]'));
  const visible=element=>Boolean(element&&!element.hidden&&(element.offsetParent!==null||element.getClientRects().length));
  const touchBackButton=()=>{
    const dialog=document.querySelector('dialog[open]');
    if(dialog){
      const dialogBack=dialog.querySelector('.drawer-close,.dispatch-confirm-back,[aria-label*="Schließen"],[aria-label*="Schliessen"],[aria-label*="schließen"],[aria-label*="schliessen"]');
      if(visible(dialogBack))return dialogBack;
      return null;
    }
    return [...document.querySelectorAll('.planner-back,.robot-back,.account-back')].find(visible)||null;
  };
  document.addEventListener('pointerdown',()=>{
    handheldMode=false;
    delete document.body.dataset.keyboardInternalRoute;
    document.body.classList.remove('keyboard-navigation-active');
  },true);
  document.addEventListener('keydown',event=>{
    const key=event.key;
    // iPadOS kann Hardware-Tastaturereignisse am Dokument statt am Input melden.
    // Der aktive Fokus ist deshalb genauso maßgeblich wie event.target.
    const textEditing=editable(event.target)||editable(document.activeElement);
    if(!textEditing&&['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'].includes(key)){
      handheldMode=true;
      return;
    }
    if(key!=='Backspace'||handheldMode||document.body.classList.contains('keyboard-navigation-active')||textEditing)return;
    const back=touchBackButton();
    if(!back)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    back.click();
  },true);
})();

// Die Navigation arbeitet mit drei Ebenen und einem roving tabindex:
// 1 = Hauptmenü, 2 = große Bereiche, 3 = Einträge/Bedienelemente im Bereich.
// Select-Felder besitzen eine eigene Auswahl-Ebene. Dadurch werden Pfeile
// innerhalb eines geöffneten Dropdowns nicht mit der Bereichsnavigation verwechselt.
(function setupDropdownKeyboardControls(){
  let openSelect=null;
  const isHandheldNavigation=()=>document.body.classList.contains('keyboard-navigation-active');
  function moveOption(select,direction){
    const options=[...select.options];
    if(!options.length)return;
    let next=select.selectedIndex+direction;
    while(next>=0&&next<options.length&&options[next].disabled)next+=direction;
    if(next<0||next>=options.length)return;
    select.selectedIndex=next;
    select.dispatchEvent(new Event('input',{bubbles:true}));
    select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  document.addEventListener('keydown',event=>{
    const select=event.target?.matches?.('select')?event.target:null;
    if(!select||!isHandheldNavigation())return;
    if(event.key==='Enter'){
      event.preventDefault();event.stopImmediatePropagation();
      if(openSelect===select){openSelect=null;delete document.body.dataset.keyboardDropdown;}
      else{openSelect=select;document.body.dataset.keyboardDropdown='open';select.click();}
      return;
    }
    if(openSelect!==select)return;
    if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.stopImmediatePropagation();return;}
    if(event.key==='Backspace'){
      event.preventDefault();event.stopImmediatePropagation();
      openSelect=null;delete document.body.dataset.keyboardDropdown;return;
    }
    if(event.key==='Tab'){
      event.preventDefault();event.stopImmediatePropagation();
      moveOption(select,event.shiftKey?-1:1);return;
    }
  },true);
  document.addEventListener('focusin',event=>{
    if(event.target!==openSelect){openSelect=null;delete document.body.dataset.keyboardDropdown;}
  });
})();

(function setupOverviewKeyboardNavigation(){
  const levelNames={1:'Hauptmenü',2:'Übersichtsbereiche',3:'Einträge im Bereich',4:'Roboterkachel'};
  let level=1;
  let parentIndex=0;
  let index=0;
  let currentItems=[];
  let indicator;
  let enterHomeAfterRoute=false;

  function isOverview(){return document.body.dataset.area==='home'&&!document.querySelector('dialog[open]');}
  function visible(element){return Boolean(element&&!element.hidden&&(element.offsetParent!==null||element.getClientRects().length||element.ownerSVGElement));}
  function setManagedTabIndex(items,selected){
    document.querySelectorAll('[data-keyboard-focus="true"]').forEach(item=>item.removeAttribute('data-keyboard-focus'));
    items.forEach((item,i)=>{
      item.tabIndex=i===selected?0:-1;
      if(i===selected)item.setAttribute('data-keyboard-focus','true');
    });
  }
  function updateIndicator(){
    if(!indicator)return;
    indicator.textContent=`Tastatursteuerung · Ebene ${level}: ${levelNames[level]} · Tab/Shift+Tab wechseln · Enter öffnen · Backspace zurück`;
    indicator.hidden=!document.body.classList.contains('keyboard-navigation-active');
    document.body.dataset.keyboardLevel=String(level);
  }
  function focusItem(items,next){
    currentItems=items.filter(visible);
    if(!currentItems.length)return false;
    index=(next+currentItems.length)%currentItems.length;
    setManagedTabIndex(currentItems,index);
    currentItems[index].focus({preventScroll:false});
    document.body.classList.add('keyboard-navigation-active');
    updateIndicator();
    return true;
  }
  function moveSpatial(direction){
    const active=currentItems[index];
    if(!active)return false;
    const from=active.getBoundingClientRect(),origin={x:from.left+from.width/2,y:from.top+from.height/2};
    const candidates=currentItems.map((item,itemIndex)=>{
      if(item===active)return null;
      const rect=item.getBoundingClientRect(),point={x:rect.left+rect.width/2,y:rect.top+rect.height/2};
      const dx=point.x-origin.x,dy=point.y-origin.y;
      const inDirection=direction==='ArrowRight'?dx>2:direction==='ArrowLeft'?dx<-2:direction==='ArrowDown'?dy>2:dy<-2;
      if(!inDirection)return null;
      const primary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dx):Math.abs(dy);
      const secondary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dy):Math.abs(dx);
      return {itemIndex,score:primary+secondary*1.8};
    }).filter(Boolean).sort((a,b)=>a.score-b.score)[0];
    return candidates?focusItem(currentItems,candidates.itemIndex):false;
  }
  function navigationItems(){
    return [...document.querySelectorAll('header nav a[data-page]')].filter(visible);
  }
  function overviewAreas(){
    const map=document.getElementById('overview');
    const weather=document.querySelector('#home .weather');
    const filters=document.getElementById('overview-alerts');
    const robots=document.getElementById('robots');
    const items=[map,weather,filters,robots].filter(visible);
    items.forEach((item,i)=>{
      item.tabIndex=-1;
      if(item===map){item.setAttribute('role','region');item.setAttribute('aria-label','Einsatzgebiet: Karte und Felder');}
      if(item===weather)item.setAttribute('aria-label','Wetter');
      if(item===filters)item.setAttribute('aria-label','Roboterstatus filtern');
      if(item===robots)item.setAttribute('aria-label','Roboterliste');
    });
    return items;
  }
  function areaItems(area){
    if(area.id==='overview')return [...area.querySelectorAll('.field-shape,.map-controls button,.map-expand')].filter(visible);
    if(area.classList.contains('weather'))return [...area.querySelectorAll('.weather-more-info,.weather-readings')].filter(visible);
    if(area.id==='overview-alerts')return [...document.querySelectorAll('#overview-plan-suggest,[data-robot-filter]')].filter(visible);
    if(area.id==='robots'){
      const items=[...document.querySelectorAll('#overview-plan-suggest')].filter(visible);
      [...area.querySelectorAll('[data-overview-robot]')].filter(visible).forEach(card=>{
        card.querySelectorAll('.robot-more-info,.robot-status-badge-clickable').forEach(control=>control.tabIndex=-1);
        items.push(card);
      });
      return items;
    }
    return [];
  }
  function enterLevel(nextLevel,items,returnIndex){
    parentIndex=returnIndex;
    level=nextLevel;
    currentItems=items;
    focusItem(currentItems,0);
  }
  function leaveLevel(){
    if(level===1)return;
    if(level===4){
      level=3;
      const robots=document.getElementById('robots');
      focusItem(areaItems(robots),parentIndex);
      parentIndex=0;
      return;
    }
    level--;
    const items=level===1?navigationItems():overviewAreas();
    focusItem(items,parentIndex);
    parentIndex=0;
  }
  function activate(item){
    if(item.id==='overview'||item.classList.contains('weather')||item.id==='overview-alerts'||item.id==='robots'){
      enterLevel(3,areaItems(item),index);
      return;
    }
    if(item.matches('a[href^="#"]'))document.body.dataset.keyboardInternalRoute='true';
    item.click();
  }
  function activateLeaf(item){
    if(item.matches('.field-shape')){handleOverviewFieldClick(Number(item.dataset.field));return;}
    if(item.matches('[data-overview-robot]')){toggleOverviewRobotFocus(Number(item.dataset.overviewRobot));return;}
    item.click();
  }
  function onKeydown(event){
    if(!isOverview())return;
    const key=event.key;
    const managed=currentItems.includes(document.activeElement);
    if(!managed&&(key!=='Tab'&&key!=='ArrowLeft'&&key!=='ArrowRight'&&key!=='ArrowUp'&&key!=='ArrowDown'&&key!=='Backspace'))return;
    if(key==='Backspace'){
      if(managed){event.preventDefault();leaveLevel();}
      return;
    }
    if(key==='Tab'){
      event.preventDefault();
      if(!managed){
        level=1;
        focusItem(navigationItems(),event.shiftKey?navigationItems().length-1:0);
      }else focusItem(currentItems,index+(event.shiftKey?-1:1));
      return;
    }
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)){
      event.preventDefault();
      if(!managed){level=1;focusItem(navigationItems(),0);return;}
      moveSpatial(key);
      return;
    }
    if(key==='Enter'){
      if(!managed)return;
      event.preventDefault();
      if(level===1){
        const navItem=currentItems[index];
        if(navItem.dataset.page==='home'){
          if(document.body.dataset.area==='home'){
            level=2;
            focusItem(overviewAreas(),0);
          }else{
            enterHomeAfterRoute=true;
            location.hash=navItem.getAttribute('href').slice(1);
          }
        }else{document.body.dataset.keyboardRoute=navItem.dataset.page;location.hash=navItem.getAttribute('href').slice(1);}
        return;
      }
      if(level===2){activate(currentItems[index]);return;}
      if(level===3&&currentItems[index].matches('[data-overview-robot]')){
        const card=currentItems[index];
        activateLeaf(card);
        const controls=[...card.querySelectorAll('.robot-more-info,.robot-status-badge-clickable')].filter(visible);
        controls.forEach(control=>control.tabIndex=-1);
        enterLevel(4,controls,index);
        return;
      }
      activateLeaf(currentItems[index]);
    }
  }
  function initialise(){
    document.addEventListener('keydown',onKeydown,true);
    document.addEventListener('focusin',event=>{
      if(!isOverview())return;
      const nav=navigationItems();
      if(nav.includes(event.target)){level=1;currentItems=nav;index=nav.indexOf(event.target);setManagedTabIndex(nav,index);updateIndicator();}
    });
    window.addEventListener('hashchange',()=>{
      if(document.body.dataset.area==='home'){
        if(enterHomeAfterRoute||document.body.dataset.keyboardRoute==='home'){
          enterHomeAfterRoute=false;delete document.body.dataset.keyboardRoute;
          level=2;
          focusItem(overviewAreas(),0);
        }else if(document.body.dataset.keyboardInternalRoute==='true'){
          delete document.body.dataset.keyboardInternalRoute;
          level=2;
          focusItem(overviewAreas(),0);
        }else{
          level=1;currentItems=navigationItems();index=Math.max(0,currentItems.findIndex(link=>link.classList.contains('active')));updateIndicator();
        }
      }
      else if(!['home','ackerschlagskarte','roboterverwaltung','verwaltung','auftragsverwaltung'].includes(document.body.dataset.area))document.body.classList.remove('keyboard-navigation-active');
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialise,{once:true});
  else initialise();
})();

// Tastatur-/Drehknopf-Navigation für Ackerschläge und die darin geöffneten Ansichten.
(function setupFieldsKeyboardNavigation(){
  let level=1,parentIndex=0,index=0,currentItems=[];
  let enterFieldsAfterRoute=false;
  const navLevelNames={1:'Hauptmenü',2:'Ackerschlag-Bereiche',3:'Einträge im Bereich',4:'Eintragsebene'};

  function isFieldsPage(){return document.body.dataset.area==='ackerschlagskarte'&&!document.querySelector('dialog[open]');}
  function visible(element){return Boolean(element&&!element.hidden&&(element.offsetParent!==null||element.getClientRects().length||element.ownerSVGElement));}
  function navItems(){return [...document.querySelectorAll('header nav a[data-page]')].filter(visible);}
  function setTabIndex(items,selected){
    document.querySelectorAll('[data-keyboard-focus="true"]').forEach(item=>item.removeAttribute('data-keyboard-focus'));
    items.forEach((item,itemIndex)=>{
      item.tabIndex=itemIndex===selected?0:-1;
      if(itemIndex===selected)item.setAttribute('data-keyboard-focus','true');
    });
  }
  function mode(){
    if(!document.getElementById('field-record')?.hidden)return 'record';
    if(!document.getElementById('field-selector')?.hidden)return 'selector';
    if(!document.getElementById('field-planner')?.hidden)return 'planner';
    return 'main';
  }
  function focusItems(items,next){
    currentItems=items.filter(visible);
    if(!currentItems.length)return false;
    index=(next+currentItems.length)%currentItems.length;
    setTabIndex(currentItems,index);
    currentItems[index].focus({preventScroll:false});
    document.body.classList.add('keyboard-navigation-active');
    document.body.dataset.keyboardLevel=String(level);
    return true;
  }
  function moveSpatial(direction){
    const active=currentItems[index];if(!active)return false;
    const from=active.getBoundingClientRect(),origin={x:from.left+from.width/2,y:from.top+from.height/2};
    const candidate=currentItems.map((item,itemIndex)=>{
      if(item===active)return null;
      const rect=item.getBoundingClientRect(),dx=rect.left+rect.width/2-origin.x,dy=rect.top+rect.height/2-origin.y;
      const inDirection=direction==='ArrowRight'?dx>2:direction==='ArrowLeft'?dx<-2:direction==='ArrowDown'?dy>2:dy<-2;
      if(!inDirection)return null;
      const primary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dx):Math.abs(dy);
      const secondary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dy):Math.abs(dx);
      return {itemIndex,score:primary+secondary*1.8};
    }).filter(Boolean).sort((a,b)=>a.score-b.score)[0];
    return candidate?focusItems(currentItems,candidate.itemIndex):false;
  }
  function areas(){
    const currentMode=mode();
    let items;
    if(currentMode==='main')items=[document.querySelector('#fields .field-map'),document.querySelector('#fields > .field-layout > aside')];
    else if(currentMode==='record')items=[document.querySelector('#field-record .record-heading'),document.querySelector('#field-record .record-map-panel'),document.querySelector('#field-record .record-info-panel'),document.querySelector('#field-record .record-history-panel'),document.querySelector('#field-record .record-support-stack')];
    else if(currentMode==='selector')items=[document.querySelector('#field-selector .planner-heading'),document.querySelector('#field-selector .planner-map-panel'),document.querySelector('#field-selector .selector-settings')];
    else items=[document.querySelector('#field-planner .planner-heading'),document.querySelector('#field-planner .planner-map-panel'),document.querySelector('#field-planner .planner-settings')];
    items=items.filter(visible);
    items.forEach(item=>{item.tabIndex=-1;item.setAttribute('role','region');});
    if(currentMode==='main'){items[0]?.setAttribute('aria-label','Ackerschlagkarte');items[1]?.setAttribute('aria-label','Feldliste und Auswahl');}
    if(currentMode==='record'){items.forEach((item,itemIndex)=>item.setAttribute('aria-label',['Schlagkartei-Navigation','Karten-Layer','Schlagsinformationen und Erträge','Letzte Arbeiten','Weitere Schlaginformationen'][itemIndex]||'Schlagkartei-Bereich'));}
    return items;
  }
  function areaItems(area){
    if(area.classList.contains('field-map'))return [...area.querySelectorAll('.field-shape')].filter(visible);
    if(area.matches('#fields > .field-layout > aside')){
      const items=[area.querySelector('#field-customer'),area.querySelector('#field-search-toggle'),area.querySelector('#field-sort'),...area.querySelectorAll('#field-list .field-card>summary')].filter(visible);
      return items;
    }
    if(area.classList.contains('record-heading'))return [...area.querySelectorAll('.planner-back,.record-analysis-trigger,#record-year')].filter(visible);
    if(area.classList.contains('record-map-panel'))return [...area.querySelectorAll('#record-layer,.map-controls button,.map-expand')].filter(visible);
    if(area.classList.contains('record-info-panel'))return [...area.querySelectorAll('#record-metric')].filter(visible);
    if(area.classList.contains('record-history-panel'))return [...area.querySelectorAll('.record-work-details,.record-dispatch-link')].filter(visible);
    if(area.classList.contains('record-support-stack'))return [...area.querySelectorAll('button')].filter(visible);
    if(area.classList.contains('planner-heading'))return [...area.querySelectorAll('button')].filter(visible);
    if(area.classList.contains('planner-map-panel'))return [...area.querySelectorAll('.field-shape,.map-controls button,.map-expand')].filter(visible);
    if(area.classList.contains('selector-settings'))return [...area.querySelectorAll('select,button')].filter(visible);
    if(area.classList.contains('planner-settings'))return [...area.querySelectorAll('select,input,button')].filter(visible);
    return [];
  }
  function enter(nextLevel,items,returnIndex){parentIndex=returnIndex;level=nextLevel;focusItems(items,0);}
  function leave(){
    if(level===1)return;
    if(level===4){level=3;const list=document.querySelector('#fields > .field-layout > aside');focusItems(areaItems(list),parentIndex);parentIndex=0;return;}
    level--;focusItems(level===1?navItems():areas(),parentIndex);parentIndex=0;
  }
  function activate(item){
    if(item.matches('a[href^="#"]'))document.body.dataset.keyboardInternalRoute='true';
    if(item.matches('.field-shape')){selectField(Number(item.dataset.field));return;}
    if(item.matches('#field-list .field-card>summary')){
      item.click();
      const card=item.closest('.field-card'),controls=[...card.querySelectorAll('.field-info-button,.suggested-action button,.field-active-robot')].filter(visible);
      controls.forEach(control=>control.tabIndex=-1);
      enter(4,controls,index);return;
    }
    const before=mode();
    item.click();
    const after=mode();
    if(after!==before){level=2;focusItems(areas(),0);}
  }
  function onKeydown(event){
    if(!isFieldsPage())return;
    const key=event.key;
    const textEditing=Boolean(event.target?.matches?.('input,textarea,[contenteditable="true"]')||document.activeElement?.matches?.('input,textarea,[contenteditable="true"]'));
    // Bei reiner Tastaturbedienung gehört Backspace dem Textfeld. Die
    // Zurück-Ebene bleibt für den Handheld aktiv, der keyboard-navigation-active
    // ausdrücklich setzt.
    if(key==='Backspace'&&textEditing&&!document.body.classList.contains('keyboard-navigation-active'))return;
    let managed=currentItems.includes(document.activeElement);
    if(managed&&key==='Tab'){
      const plannerSettings=document.activeElement.closest?.('.planner-settings');
      if(plannerSettings){
        const refreshed=areaItems(plannerSettings),activeIndex=refreshed.indexOf(document.activeElement);
        if(activeIndex>=0){currentItems=refreshed;index=activeIndex;managed=true;}
      }
    }
    if(!managed&&!['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Backspace'].includes(key))return;
    if(key==='Backspace'){
      const currentMode=mode();
      if(currentMode==='selector'||currentMode==='planner'){
        event.preventDefault();
        document.querySelector(`#field-${currentMode} .planner-back`)?.click();
        return;
      }
      if(managed){
        event.preventDefault();
        leave();
      }
      return;
    }
    if(key==='Tab'){
      event.preventDefault();
      if(!managed){level=1;focusItems(navItems(),event.shiftKey?navItems().length-1:0);}
      else focusItems(currentItems,index+(event.shiftKey?-1:1));
      return;
    }
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)){
      event.preventDefault();
      if(!managed){level=1;focusItems(navItems(),0);}else moveSpatial(key);
      return;
    }
    if(key==='Enter'&&managed){
      event.preventDefault();
      if(level===1){
        const navItem=currentItems[index];
        if(navItem.dataset.page==='ackerschlagskarte'){
          if(document.body.dataset.area==='ackerschlagskarte'){level=2;focusItems(areas(),0);}
          else{enterFieldsAfterRoute=true;location.hash=navItem.getAttribute('href').slice(1);}
        }else{document.body.dataset.keyboardRoute=navItem.dataset.page;location.hash=navItem.getAttribute('href').slice(1);}
        return;
      }
      if(level===2){enter(3,areaItems(currentItems[index]),index);return;}
      activate(currentItems[index]);
    }
  }
  document.addEventListener('keydown',onKeydown,true);
  document.addEventListener('roboplan-planner-saved',()=>{
    if(!isFieldsPage())return;
    const actions=document.querySelectorAll('#planner-after-save button');
    level=3;
    parentIndex=0;
    focusItems([...actions].filter(visible),0);
  });
  window.addEventListener('hashchange',()=>{
    if(document.body.dataset.area==='ackerschlagskarte'){
      if(enterFieldsAfterRoute||document.body.dataset.keyboardRoute==='ackerschlagskarte'){enterFieldsAfterRoute=false;delete document.body.dataset.keyboardRoute;level=2;focusItems(areas(),0);}
      else if(document.body.classList.contains('keyboard-navigation-active')){level=2;focusItems(areas(),0);}
      else{level=1;currentItems=navItems();index=Math.max(0,currentItems.findIndex(link=>link.classList.contains('active')));}
    }
    else if(!['home','ackerschlagskarte','roboterverwaltung','verwaltung','auftragsverwaltung'].includes(document.body.dataset.area))document.body.classList.remove('keyboard-navigation-active');
  });
})();

// Tastatur-/Drehknopf-Navigation für Flottenmanagement und Unterseiten.
(function setupFleetKeyboardNavigation(){
  let level=1,parentIndex=0,index=0,currentItems=[];
  let mainParentIndex=0,childParentIndex=0;
  let enterFleetAfterRoute=false;
  function isFleetPage(){return document.body.dataset.area==='roboterverwaltung'&&!document.querySelector('dialog[open]');}
  function visible(element){return Boolean(element&&!element.hidden&&(element.offsetParent!==null||element.getClientRects().length||element.ownerSVGElement));}
  function navItems(){return [...document.querySelectorAll('header nav a[data-page]')].filter(visible);}
  function setTabIndex(items,selected){
    document.querySelectorAll('[data-keyboard-focus="true"]').forEach(item=>item.removeAttribute('data-keyboard-focus'));
    items.forEach((item,itemIndex)=>{
      item.tabIndex=itemIndex===selected?0:-1;
      if(itemIndex===selected)item.setAttribute('data-keyboard-focus','true');
    });
  }
  function currentPage(){return [...document.querySelectorAll('#roboterverwaltung,#roboterdetail,#robotereinsatz,#fehler,.robot-orders-workspace')].find(visible)?.id||'roboterverwaltung';}
  function fleetMainItems(){return [...document.querySelectorAll('#fleet-robots > .fleet-machine-item > summary,#fleet-implements > .fleet-device-group > summary')].filter(visible);}
  function focusItems(items,next){
    currentItems=items.filter(visible);if(!currentItems.length)return false;
    index=(next+currentItems.length)%currentItems.length;setTabIndex(currentItems,index);currentItems[index].focus({preventScroll:false});
    document.body.classList.add('keyboard-navigation-active');document.body.dataset.keyboardLevel=String(level);return true;
  }
  function moveSpatial(direction){
    const active=currentItems[index];if(!active)return false;const from=active.getBoundingClientRect(),origin={x:from.left+from.width/2,y:from.top+from.height/2};
    const candidate=currentItems.map((item,itemIndex)=>{if(item===active)return null;const rect=item.getBoundingClientRect(),dx=rect.left+rect.width/2-origin.x,dy=rect.top+rect.height/2-origin.y;const inDirection=direction==='ArrowRight'?dx>2:direction==='ArrowLeft'?dx<-2:direction==='ArrowDown'?dy>2:dy<-2;if(!inDirection)return null;const primary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dx):Math.abs(dy),secondary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dy):Math.abs(dx);return {itemIndex,score:primary+secondary*1.8};}).filter(Boolean).sort((a,b)=>a.score-b.score)[0];
    return candidate?focusItems(currentItems,candidate.itemIndex):false;
  }
  function areas(){
    const page=currentPage();let items;
    // Im Hauptbereich werden Kopfzeile und linke Filter-/Bereichsleiste
    // bewusst übersprungen. Die Navigation läuft direkt von den Robotern
    // zu den Anbaugeräten.
    if(page==='roboterverwaltung')items=[document.getElementById('fleet-robot-section')];
    else if(page==='roboterdetail')items=[document.querySelector('#roboterdetail .robot-header-row'),document.querySelector('#roboterdetail .robot-dashboard-grid'),document.querySelector('#roboterdetail .robot-orders-workspace')];
    else if(page==='robotereinsatz')items=[document.querySelector('#robotereinsatz .robot-plan-heading'),document.querySelector('#robotereinsatz .robot-plan-timeline-panel'),document.querySelector('#robotereinsatz .robot-plan-map-panel')];
    else if(page==='fehler')items=[document.querySelector('#fehler .fault-page-heading'),document.getElementById('fault-list')];
    else items=[document.querySelector('.robot-orders-heading'),document.querySelector('.robot-orders-map-panel'),document.querySelector('.robot-orders-list-panel')];
    items=items.filter(visible);items.forEach(item=>{item.tabIndex=-1;item.setAttribute('role','region');});return items;
  }
  function itemsFor(area){
    if(area.matches('.fleet-page-header'))return [...area.querySelectorAll('button,.inline-search-toggle')].filter(visible);
    if(area.matches('.fleet-section-nav'))return [...area.querySelectorAll('.fleet-section-button')].filter(visible);
    if(false && area.id==='fleet-robot-section'){
      // Für die lineare Bedienung sind alle Anbaugeräte direkt erreichbar;
      // ihre optischen Gruppierungen bleiben erhalten, werden dafür aber
      // beim Einstieg in die Tastatur-/Joystick-Ebene aufgeklappt.
      document.querySelectorAll('#fleet-implements .fleet-device-group').forEach(group=>{group.removeAttribute('name');group.open=true;});
      return [...document.querySelectorAll('#fleet-robots > .fleet-machine-item > summary,#fleet-implements .fleet-machine-item > summary')].filter(visible);
    }
    if(area.matches('.robot-header-row'))return [...area.querySelectorAll('button,.robot-summary-panel')].filter(visible);
    if(area.matches('.robot-dashboard-grid'))return [...area.querySelectorAll('button,select,input,[role="button"],.robot-tile')].filter(visible);
    if(area.matches('.robot-orders-workspace'))return [...area.querySelectorAll('button,input,.robot-orders-list,.robot-orders-map-panel')].filter(visible);
    if(area.matches('.robot-plan-heading'))return [...area.querySelectorAll('button,a')].filter(visible);
    if(area.matches('.robot-plan-timeline-panel'))return [...area.querySelectorAll('.time-block,#robot-plan-timeline')].filter(visible);
    if(area.matches('.robot-plan-map-panel'))return [...area.querySelectorAll('button,.map-controls button,.map-expand')].filter(visible);
    if(area.matches('.fault-page-heading'))return [...area.querySelectorAll('button,a')].filter(visible);
    if(area.id==='fault-list')return [...area.querySelectorAll('button,a,.fault-entry')].filter(visible);
    if(area.matches('.robot-orders-heading'))return [...area.querySelectorAll('button,input')].filter(visible);
    if(area.matches('.robot-orders-map-panel'))return [...area.querySelectorAll('button,.map-controls button,.map-expand')].filter(visible);
    if(area.matches('.robot-orders-list-panel'))return [...area.querySelectorAll('.robot-orders-list,.robot-orders-list button,.robot-orders-list a')].filter(visible);
    if(area.matches('.fleet-machine-item>summary,.fleet-device-group>summary'))return [];
    return [...area.querySelectorAll('button,input,select,a,[role="button"]')].filter(visible);
  }
  function enter(nextLevel,items,returnIndex){parentIndex=returnIndex;level=nextLevel;focusItems(items,0);}
  function leave(){
    if(level===1)return;
    if(level===4){
      const active=currentItems[index],machine=active?.closest('.fleet-machine-item'),group=active?.closest('.fleet-device-group');
      if(machine)machine.open=false;
      if(!group){level=2;focusItems(fleetMainItems(),mainParentIndex);return;}
      level=3;
      focusItems([...(group.querySelectorAll(':scope > .fleet-machine-items > .fleet-machine-item > summary')||[])],childParentIndex);
      return;
    }
    if(level===3){
      const active=currentItems[index],machine=active?.closest('.fleet-machine-item'),group=active?.closest('.fleet-device-group');
      if(machine)machine.open=false;
      if(group)group.open=false;
      level=2;focusItems(fleetMainItems(),mainParentIndex);return;
    }
    level--;focusItems(level===1?navItems():areas(),parentIndex);parentIndex=0;
  }
  function activate(item){
    if(item.matches('.fleet-machine-item>summary')){
      const machine=item.closest('.fleet-machine-item');
      if(machine.open){
        const detail=machine.querySelector('.fleet-machine-open');
        if(detail){document.body.dataset.keyboardInternalRoute='true';detail.click();}
        return;
      }
      if(level===2)mainParentIndex=index;
      item.click();
      childParentIndex=index;
      level=4;
      focusItems([item],0);
      return;
    }
    if(item.matches('.fleet-device-group>summary')){
      const group=item.closest('.fleet-device-group');
      mainParentIndex=index;
      if(!group.open)item.click();
      const machines=[...group.querySelectorAll(':scope > .fleet-machine-items > .fleet-machine-item > summary')].filter(visible);
      level=3;
      focusItems(machines,0);
      return;
    }
    if(item.matches('a[href^="#"]'))document.body.dataset.keyboardInternalRoute='true';
    item.click();
  }
  function onKeydown(event){
    if(!isFleetPage())return;const key=event.key,managed=currentItems.includes(document.activeElement);
    if(!managed&&!['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Backspace'].includes(key))return;
    if(key==='Backspace'){
      const detailBack=document.querySelector('#roboterdetail:not([hidden]) .robot-dashboard-toolbar .robot-back,#robotereinsatz:not([hidden]) .robot-back,#fehler:not([hidden]) .robot-back');
      if(detailBack&&visible(detailBack)){event.preventDefault();event.stopImmediatePropagation();detailBack.click();return;}
      if(managed){event.preventDefault();leave();}return;
    }
    if(key==='Tab'){event.preventDefault();if(!managed){level=1;focusItems(navItems(),event.shiftKey?navItems().length-1:0);}else focusItems(currentItems,index+(event.shiftKey?-1:1));return;}
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)){event.preventDefault();if(!managed){level=1;focusItems(navItems(),0);}else moveSpatial(key);return;}
    if(key==='Enter'&&managed){
      event.preventDefault();
      if(level===1){
        const navItem=currentItems[index];
        if(navItem.dataset.page==='roboterverwaltung'){
          if(document.body.dataset.area==='roboterverwaltung'){level=2;focusItems(fleetMainItems(),0);}
          else{enterFleetAfterRoute=true;location.hash=navItem.getAttribute('href').slice(1);}
        }else{document.body.dataset.keyboardRoute=navItem.dataset.page;location.hash=navItem.getAttribute('href').slice(1);}
        return;
      }
      if(level===2){activate(currentItems[index]);return;}
      activate(currentItems[index]);
    }
  }
  document.addEventListener('keydown',onKeydown,true);
  window.addEventListener('hashchange',()=>{if(document.body.dataset.area==='roboterverwaltung'){if(enterFleetAfterRoute||document.body.dataset.keyboardRoute==='roboterverwaltung'){enterFleetAfterRoute=false;delete document.body.dataset.keyboardRoute;level=2;focusItems(fleetMainItems(),0);}else if(document.body.dataset.keyboardInternalRoute==='true'){delete document.body.dataset.keyboardInternalRoute;level=2;focusItems(areas(),0);}else if(document.body.classList.contains('keyboard-navigation-active')){level=2;focusItems(fleetMainItems(),mainParentIndex);}else{level=1;currentItems=navItems();index=Math.max(0,currentItems.findIndex(link=>link.classList.contains('active')));}}else if(!['home','ackerschlagskarte','roboterverwaltung','verwaltung','auftragsverwaltung'].includes(document.body.dataset.area))document.body.classList.remove('keyboard-navigation-active');});
})();

// Gemeinsame Detailansicht für gespeicherte und bereits disponierte Aufgaben.
// Tastatur-/Drehknopf-Navigation für Verwaltung und Unterdialoge.
(function setupManagementKeyboardNavigation(){
  let level=1,parentIndex=0,index=0,currentItems=[];
  let enterManagementAfterRoute=false;
  let dialogParentItems=[],dialogParentIndex=0;
  function isPage(){return document.body.dataset.area==='verwaltung';}
  function visible(element){return Boolean(element&&!element.hidden&&(element.offsetParent!==null||element.getClientRects().length));}
  function navItems(){return [...document.querySelectorAll('header nav a[data-page]')].filter(visible);}
  function setTabIndex(items,selected){
    document.querySelectorAll('[data-keyboard-focus="true"]').forEach(item=>item.removeAttribute('data-keyboard-focus'));
    items.forEach((item,itemIndex)=>{
      item.tabIndex=itemIndex===selected?0:-1;
      if(itemIndex===selected)item.setAttribute('data-keyboard-focus','true');
    });
  }
  function openDialog(){return document.querySelector('#verwaltung dialog[open]');}
  function focusItems(items,next){
    currentItems=items.filter(visible);if(!currentItems.length)return false;
    index=(next+currentItems.length)%currentItems.length;setTabIndex(currentItems,index);currentItems[index].focus({preventScroll:false});
    document.body.classList.add('keyboard-navigation-active');document.body.dataset.keyboardLevel=String(level);return true;
  }
  function moveSpatial(direction){
    const active=currentItems[index];if(!active)return false;
    const from=active.getBoundingClientRect(),origin={x:from.left+from.width/2,y:from.top+from.height/2};
    const candidate=currentItems.map((item,itemIndex)=>{
      if(item===active)return null;
      const rect=item.getBoundingClientRect(),dx=rect.left+rect.width/2-origin.x,dy=rect.top+rect.height/2-origin.y;
      const inDirection=direction==='ArrowRight'?dx>2:direction==='ArrowLeft'?dx<-2:direction==='ArrowDown'?dy>2:dy<-2;
      if(!inDirection)return null;
      const primary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dx):Math.abs(dy),secondary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dy):Math.abs(dx);
      return {itemIndex,score:primary+secondary*1.8};
    }).filter(Boolean).sort((a,b)=>a.score-b.score)[0];
    return candidate?focusItems(currentItems,candidate.itemIndex):false;
  }
  function areas(){
    return [document.getElementById('management-farm-results'),document.getElementById('management-machine-results')].filter(visible);
  }
  function managementItems(){return [...document.querySelectorAll('#management-results .management-kpi,#management-results .management-yield-panel,#management-results .management-utilization-panel')].filter(visible);}
  function areaItems(area){
    return managementItems();
  }
  function dialogItems(dialog){return [...dialog.querySelectorAll('button,a,select,input,[role="button"]')].filter(visible);}
  function leave(){
    if(level===1)return;
    if(level===4){const dialog=openDialog();if(dialog)dialog.close();level=2;focusItems(dialogParentItems,dialogParentIndex);return;}
    if(level===3){level=2;focusItems(managementItems(),parentIndex);parentIndex=0;return;}
    level=1;focusItems(navItems(),parentIndex);parentIndex=0;
  }
  function activate(item){
    if(item.matches('[data-management-detail-key],#management-ai-button')){
      dialogParentItems=currentItems;dialogParentIndex=index;
      if(item.id==='management-ai-button')openManagementAnalysis();else openManagementMetric(item.dataset.managementDetailKey);
      const dialog=openDialog();if(dialog){level=4;focusItems(dialogItems(dialog),0);}return;
    }
    if(item.matches('.management-panel')){
      const controls=[...item.querySelectorAll('select,button,a,[role="button"]')].filter(visible);
      if(controls.length){parentIndex=index;level=3;focusItems(controls,0);}
      return;
    }
    if(item.matches('a[href^="#"]'))document.body.dataset.keyboardInternalRoute='true';
    item.click();
  }
  function onKeydown(event){
    if(!isPage())return;
    const key=event.key,managed=currentItems.includes(document.activeElement);
    if(!managed&&!['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Backspace'].includes(key))return;
    if(key==='Backspace'){if(managed){event.preventDefault();leave();}return;}
    if(key==='Tab'){event.preventDefault();if(!managed){level=1;focusItems(navItems(),event.shiftKey?navItems().length-1:0);}else focusItems(currentItems,index+(event.shiftKey?-1:1));return;}
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)){event.preventDefault();if(!managed){level=1;focusItems(navItems(),0);}else moveSpatial(key);return;}
    if(key==='Enter'&&managed){
      event.preventDefault();
      if(level===1){const navItem=currentItems[index];if(navItem.dataset.page==='verwaltung'){
        if(document.body.dataset.area==='verwaltung'){level=2;focusItems(managementItems(),0);}else{enterManagementAfterRoute=true;location.hash=navItem.getAttribute('href').slice(1);}
      }else{document.body.dataset.keyboardRoute=navItem.dataset.page;location.hash=navItem.getAttribute('href').slice(1);}return;}
      if(level===2){activate(currentItems[index]);return;}
      activate(currentItems[index]);
    }
  }
  document.addEventListener('keydown',onKeydown,true);
  window.addEventListener('hashchange',()=>{if(document.body.dataset.area==='verwaltung'){
    if(enterManagementAfterRoute||document.body.dataset.keyboardRoute==='verwaltung'){enterManagementAfterRoute=false;delete document.body.dataset.keyboardRoute;level=2;focusItems(managementItems(),0);}
    else if(document.body.dataset.keyboardInternalRoute==='true'){delete document.body.dataset.keyboardInternalRoute;level=2;focusItems(managementItems(),0);}
    else{level=1;currentItems=navItems();index=Math.max(0,currentItems.findIndex(link=>link.classList.contains('active')));}
   }else if(!['home','ackerschlagskarte','roboterverwaltung','verwaltung','auftragsverwaltung'].includes(document.body.dataset.area))document.body.classList.remove('keyboard-navigation-active');});
})();

// Tastatur-/Drehknopf-Navigation für Disposition, Auftragsspeicher und Dialoge.
(function setupDispatchKeyboardNavigation(){
  let level=1,parentIndex=0,index=0,currentItems=[];
  let enterDispatchAfterRoute=false;
  let dialogParentItems=[],dialogParentIndex=0;
  function isPage(){return document.body.dataset.area==='auftragsverwaltung';}
  function visible(element){return Boolean(element&&!element.hidden&&(element.offsetParent!==null||element.getClientRects().length));}
  function navItems(){return [...document.querySelectorAll('header nav a[data-page]')].filter(visible);}
  function setTabIndex(items,selected){
    document.querySelectorAll('[data-keyboard-focus="true"]').forEach(item=>item.removeAttribute('data-keyboard-focus'));
    items.forEach((item,itemIndex)=>{
      item.tabIndex=itemIndex===selected?0:-1;
      if(itemIndex===selected)item.setAttribute('data-keyboard-focus','true');
    });
  }
  function openDialog(){return document.querySelector('dialog[open]');}
  function currentView(){return visible(document.getElementById('arbeitsspeicher'))?'storage':'dispatch';}
  function focusItems(items,next){
    currentItems=items.filter(visible);if(!currentItems.length)return false;
    index=(next+currentItems.length)%currentItems.length;setTabIndex(currentItems,index);currentItems[index].focus({preventScroll:false});
    document.body.classList.add('keyboard-navigation-active');document.body.dataset.keyboardLevel=String(level);return true;
  }
  function moveSpatial(direction){
    const active=currentItems[index];if(!active)return false;
    const from=active.getBoundingClientRect(),origin={x:from.left+from.width/2,y:from.top+from.height/2};
    const candidate=currentItems.map((item,itemIndex)=>{
      if(item===active)return null;
      const rect=item.getBoundingClientRect(),dx=rect.left+rect.width/2-origin.x,dy=rect.top+rect.height/2-origin.y;
      const inDirection=direction==='ArrowRight'?dx>2:direction==='ArrowLeft'?dx<-2:direction==='ArrowDown'?dy>2:dy<-2;
      if(!inDirection)return null;
      const primary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dx):Math.abs(dy),secondary=direction==='ArrowRight'||direction==='ArrowLeft'?Math.abs(dy):Math.abs(dx);
      return {itemIndex,score:primary+secondary*1.8};
    }).filter(Boolean).sort((a,b)=>a.score-b.score)[0];
    return candidate?focusItems(currentItems,candidate.itemIndex):false;
  }
  function areas(){
    const view=currentView();
    const items=view==='storage'
      ? [document.querySelector('#arbeitsspeicher .storage-page-heading'),document.querySelector('#arbeitsspeicher .storage-filter-bar'),document.querySelector('#arbeitsspeicher .storage-table-wrap'),document.querySelector('#arbeitsspeicher .storage-page-footer')]
      : [document.querySelector('#auftragsverwaltung .dispatch-toolbar'),document.querySelector('#auftragsverwaltung .dispatch-context-map'),document.querySelector('#auftragsverwaltung .schedule-panel')];
    return items.filter(visible).map(item=>{item.tabIndex=-1;item.setAttribute('role','region');return item;});
  }
  function areaItems(area){
    if(area.matches('.dispatch-toolbar'))return [...area.querySelectorAll('button,a,select')].filter(visible);
    if(area.matches('.dispatch-context-map'))return [...area.querySelectorAll('button,.field-shape,[role="button"]')].filter(visible);
    if(area.matches('.schedule-panel'))return [...area.querySelectorAll('button,input,select,.schedule-grid,.timeline-task,[role="button"]')].filter(visible);
    if(area.matches('.storage-page-heading'))return [...area.querySelectorAll('button,a')].filter(visible);
    if(area.matches('.storage-filter-bar'))return [...area.querySelectorAll('button,a,select')].filter(visible);
    if(area.matches('.storage-table-wrap'))return [...area.querySelectorAll('button,a,[role="button"]')].filter(visible);
    if(area.matches('.storage-page-footer'))return [...area.querySelectorAll('button,a')].filter(visible);
    return [...area.querySelectorAll('button,a,input,select,[role="button"]')].filter(visible);
  }
  function dialogItems(dialog){return [...dialog.querySelectorAll('button,a,input,select,textarea,[role="button"]')].filter(visible);}
  function leave(){
    if(level===1)return;
    if(level===4){const dialog=openDialog();if(dialog)dialog.close();level=3;focusItems(dialogParentItems,dialogParentIndex);return;}
    level--;focusItems(level===1?navItems():areas(),parentIndex);parentIndex=0;
  }
  function activate(item){
    dialogParentItems=currentItems;dialogParentIndex=index;
    item.click();
    const dialog=openDialog();
    if(dialog){level=4;focusItems(dialogItems(dialog),0);}
  }
  function onKeydown(event){
    if(!isPage())return;
    const key=event.key,managed=currentItems.includes(document.activeElement);
    if(!managed&&!['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Backspace'].includes(key))return;
    if(key==='Backspace'){if(managed){event.preventDefault();leave();}return;}
    if(key==='Tab'){event.preventDefault();if(!managed){level=1;focusItems(navItems(),event.shiftKey?navItems().length-1:0);}else focusItems(currentItems,index+(event.shiftKey?-1:1));return;}
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)){event.preventDefault();if(!managed){level=1;focusItems(navItems(),0);}else moveSpatial(key);return;}
    if(key==='Enter'&&managed){
      event.preventDefault();
      if(level===1){const navItem=currentItems[index];if(navItem.dataset.page==='auftragsverwaltung'){
        if(document.body.dataset.area==='auftragsverwaltung'){level=2;focusItems(areas(),0);}else{enterDispatchAfterRoute=true;document.body.dataset.keyboardRoute=navItem.dataset.page;location.hash=navItem.getAttribute('href').slice(1);}
      }else{document.body.dataset.keyboardRoute=navItem.dataset.page;location.hash=navItem.getAttribute('href').slice(1);}return;}
      if(level===2){parentIndex=index;level=3;focusItems(areaItems(currentItems[index]),0);return;}
      activate(currentItems[index]);
    }
  }
  document.addEventListener('keydown',onKeydown,true);
  document.addEventListener('focusin',event=>{
    if(!isPage())return;
    const dialog=openDialog();
    if(dialog&&dialog.contains(event.target)){level=4;currentItems=dialogItems(dialog);index=currentItems.indexOf(event.target);setTabIndex(currentItems,index<0?0:index);return;}
    const nav=navItems();
    if(nav.includes(event.target)){level=1;currentItems=nav;index=nav.indexOf(event.target);setTabIndex(nav,index);}
  });
   window.addEventListener('hashchange',()=>{if(document.body.dataset.area==='auftragsverwaltung'){
    if(enterDispatchAfterRoute||document.body.dataset.keyboardRoute==='auftragsverwaltung'){enterDispatchAfterRoute=false;delete document.body.dataset.keyboardRoute;level=2;focusItems(areas(),0);}
   else if(document.body.dataset.keyboardInternalRoute==='true'){delete document.body.dataset.keyboardInternalRoute;level=2;focusItems(areas(),0);}
   else{level=1;currentItems=navItems();index=Math.max(0,currentItems.findIndex(link=>link.classList.contains('active')));}
  }else if(!['home','ackerschlagskarte','roboterverwaltung','verwaltung','auftragsverwaltung'].includes(document.body.dataset.area))document.body.classList.remove('keyboard-navigation-active');});
})();

let taskOverviewId=null,taskOverviewMode='field',taskOverviewReturn={hash:'#auftragsverwaltung',inspector:false},taskEditOpen=false,pendingTaskEdit=null;
let taskAssignment={taskId:null,mode:'existing',robotId:null,implementId:null,expanded:false};
function openTaskOverview(id,chooseUnit=false){
  const task=allStorageTasks().find(item=>item.id===id);if(!task)return;
  taskEditOpen=false;
  if(!isPastStorageTask(task)&&!task.robot)taskAssignment.expanded=true;
  if(!/^#aufgabe-/.test(location.hash))taskOverviewReturn={hash:location.hash||'#auftragsverwaltung',inspector:document.getElementById('dispatch-inspector').open};
  const dialog=document.getElementById('dispatch-inspector');if(dialog.open)dialog.close();
  if(!isPastStorageTask(task)&&task.robot){selectedDispatchRobot=task.robot;selectedDispatchTask=id;renderSchedule();renderDispatchRobot();}
  taskOverviewMode='field';location.hash='aufgabe-'+id;
  renderTaskOverview(id);
  if(chooseUnit&&!isPastStorageTask(task))openTaskAssignment();
}
function closeTaskOverview(){
  location.hash=taskOverviewReturn.hash;
  if(taskOverviewReturn.inspector)requestAnimationFrame(()=>{const dialog=document.getElementById('dispatch-inspector');if(!dialog.open)dialog.showModal();});
}
function taskInfoGroup(title,rows){return `<section class="panel task-info-group"><h2>${title}</h2><dl>${rows.filter(r=>r[1]!==null&&r[1]!==undefined).map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></section>`;}
function isSeedOperation(operation){return typeof operation==='string'&&operation.startsWith('S')&&operation.endsWith('en');}
function renderTaskOverview(id){
  document.getElementById('task-assignment-status').textContent='';
  const task=allStorageTasks().find(t=>t.id===id);
  if(!task){document.getElementById('task-overview-title').textContent='Aufgabe nicht verfügbar';document.getElementById('task-overview-subtitle').textContent='Diese Aufgabe ist in dieser Sitzung nicht vorhanden.';document.getElementById('task-overview-information').innerHTML='';document.getElementById('task-overview-work-data').innerHTML='';document.getElementById('task-overview-map').hidden=true;document.getElementById('task-overview-id').textContent='';document.getElementById('task-overview-status').textContent='';document.getElementById('task-overview-assign').hidden=true;document.getElementById('task-overview-map-caption').textContent='';taskOverviewId=null;return;}
  const historical=isPastStorageTask(task)||!dispatchTasks.some(item=>item.id===id);
  taskOverviewId=id;
  if(historical||taskAssignment.taskId!==id)taskAssignment={taskId:id,mode:activeTaskCombinations(task).length?'existing':'new',robotId:null,implementId:null,expanded:!historical&&!task.robot};
  document.getElementById('task-overview-map').hidden=false;
  const f=fields.find(f=>f.id===task.field),robot=dispatchRobots.find(r=>r.id===task.robot),schedule=!historical&&robot?buildRobotSchedule(robot):null;
  const work=schedule?.segments.find(s=>s.kind==='work'&&s.task.id===id),drives=schedule?schedule.segments.filter(s=>s.kind==='drive'&&s.task.id===id):[],setups=schedule?schedule.segments.filter(s=>s.kind==='setup'&&s.task.id===id):[];
  const priority=taskPriorities[task.priority]||taskPriorities.flexible,due=taskDeadline(task),dateLabel=date=>new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(date+'T12:00:00'));
  const defaultAngles={1:0,2:90,3:0,4:0,5:90,6:90,7:90,8:0};
  const isSeed=isSeedOperation(task.operation);
  document.getElementById('task-overview-id').textContent='AUFGABE '+String(id).padStart(3,'0');
  document.getElementById('task-overview-title').textContent=taskDisplayName(task);
  document.getElementById('task-overview-subtitle').textContent=f.area+(isSeed?' · '+(task.crop||f.crop):'');
  document.getElementById('task-overview-status').textContent=historical?'Vergangen · Abgeschlossen':robot?'Eingeplant · '+robotShortName(robot.id):'Offen · Im Arbeitsspeicher';
  document.getElementById('task-overview-assign').hidden=historical;
  const taskEditButton=document.getElementById('task-overview-edit');
  taskEditButton.hidden=historical;
  taskEditButton.textContent=taskEditOpen?'Bearbeitung\nabbrechen':'Auftrag\nbearbeiten';
  taskEditButton.setAttribute('aria-expanded',String(taskEditOpen));
  taskEditButton.onclick=taskEditOpen?closeTaskEdit:openTaskEdit;
  updateTaskAssignmentButton();
  let deleteButton=document.getElementById('task-overview-delete');
  if(!deleteButton){deleteButton=document.createElement('button');deleteButton.id='task-overview-delete';deleteButton.className='task-delete-button';deleteButton.type='button';deleteButton.textContent='Auftrag l'+String.fromCharCode(246)+'schen';deleteButton.onclick=openTaskDeleteDialog;document.querySelector('.task-overview-actions')?.prepend(deleteButton);}
  deleteButton.hidden=false;
  let removeButton=document.getElementById('task-overview-remove');
  if(!removeButton){removeButton=document.createElement('button');removeButton.id='task-overview-remove';removeButton.className='task-delete-button';removeButton.type='button';removeButton.textContent='Aus Einsatzplan entfernen';removeButton.onclick=removeTaskFromPlan;deleteButton.parentElement.insertBefore(removeButton,deleteButton);}
  removeButton.hidden=!robot||historical;
  let workDetails=taskInfoGroup('Aufgabe & Fläche', [['Auftrag',escapeHtml(taskDisplayName(task))],['Betrieb / Kunde',task.customer?escapeHtml(task.customer):null],['Fläche',f.name],['Flächengröße',f.area],['Arbeit',task.operation],['Frucht',isSeed?(task.crop||f.crop):null],['Angelegt am',dateLabel(task.createdOn||dispatchDate)],['Priorität',priority.label],['Zeitrahmen',priority.time],['Fällig am',due?dateLabel(due):'Ohne Fälligkeitsdatum']]);
  let details=historical?'':`<section id="task-assignment-panel" class="panel task-assignment-panel"${taskAssignment.expanded?'':' hidden'}>${taskAssignmentContents(task)}</section>`;
  workDetails+=taskInfoGroup('Arbeitsdaten', [['Arbeitstiefe',`${task.depth??15} cm`],['Geschwindigkeit',task.speed?task.speed+' km/h':'Nicht festgelegt'],['Bearbeitungsrichtung',(task.bearingDegrees??task.direction??defaultAngles[f.id])+'°'],['Vorgewendebahnen',task.headlandPasses??2],['Saatstärke',isSeed?(task.seedRate?task.seedRate.toLocaleString('de-DE')+' Körner/ha':'Nicht festgelegt'):null],['Applikationskarte',isSeed?(task.applicationMap?'Teilflächenspezifisch':'Keine hinterlegt'):null],['Fahrgassenabstand',isSeed?(task.tramlineSpacing?task.tramlineSpacing+' m':'Keine Fahrgassen'):null]]);
  details+=taskInfoGroup('Einsatz & Anfahrt', [['Roboter',robot?robot.name+' · '+robot.type:'Noch nicht zugewiesen'],['Anbaugerät',robot?dispatchTaskToolName(task):historical?null:'Gespann für diese Aufgabe wählen'],['Geschätzte Arbeitsdauer',durationLabel(dispatchDuration(task))],['Geplanter Beginn',historical?null:work?datedTime(work.start):'Noch nicht eingeplant'],['Geplantes Ende',historical&&task.plannedEndDate?dateLabel(task.plannedEndDate):work?datedTime(work.start+work.duration):'Noch nicht eingeplant'],['Rüstzeit',schedule?durationLabel(setups.reduce((sum,s)=>sum+s.duration,0)):null],['Straßenfahrt',schedule?durationLabel(drives.reduce((sum,s)=>sum+s.duration,0)):null],['Fahrtstrecke',schedule?drives.reduce((sum,s)=>sum+s.route.km,0).toFixed(1).replace('.',',')+' km':null],['Anfahrt',historical?null:robot?'Autonom über das Straßennetz':'Noch nicht disponiert']]);
  document.getElementById('task-overview-work-data').innerHTML=workDetails;
  document.getElementById('task-overview-information').innerHTML=details;
  const information=document.getElementById('task-overview-information');
  const workDataGroup=document.getElementById('task-overview-work-data').lastElementChild;
  if(workDataGroup)information.append(workDataGroup);
  if(taskEditOpen&&!historical){
    const editPanel=document.createRange().createContextualFragment(taskEditContents(task)).firstElementChild;
    const nameField=document.createElement('label');
    nameField.className='task-assignment-label task-edit-name-field';
    nameField.innerHTML=`Auftragsname<input id="task-edit-name" type="text" maxlength="120" required value="${escapeHtml(task.name||taskDisplayName(task))}">`;
    editPanel.querySelector('.task-edit-heading').after(nameField);
    editPanel.querySelector('.primary').textContent='Arbeitsdaten bestätigen';
    information.insertBefore(editPanel,workDataGroup||null);
  }
  if(!historical)updateTaskAssignmentSummary();
  setTaskOverviewMap(taskOverviewMode);
}
function removeTaskFromPlan(){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task||!task.robot)return;
  task.robot=null;delete task.implementId;delete task.plannedStart;delete task.plannedDate;delete task.waitForEquipmentRobotIds;
  if(selectedDispatchTask===task.id)selectedDispatchTask=null;
  markPlanDraft('Auftrag aus dem Einsatzplan entfernt und zurück im Auftragsspeicher');renderDispatch();renderTaskOverview(task.id);
  document.getElementById('task-assignment-status').textContent='Auftrag wurde als offen zurück in den Auftragsspeicher gelegt.';
}
function openTaskDeleteDialog(){
  const task=allStorageTasks().find(job=>job.id===taskOverviewId);if(!task)return;
  let dialog=document.getElementById('task-delete-dialog');
  if(!dialog){dialog=document.createElement('dialog');dialog.id='task-delete-dialog';dialog.className='task-delete-dialog';dialog.innerHTML='<div class="task-delete-dialog-content"><h2 id="task-delete-title"></h2><p id="task-delete-message"></p><div class="task-delete-dialog-actions"><button type="button" class="task-delete-cancel" id="task-delete-cancel">Abbrechen</button><button type="button" class="task-delete-confirm" id="task-delete-confirm">Auftrag l\u00f6schen</button><button type="button" class="primary" id="task-delete-return" hidden>Zur Disposition</button></div></div>';document.body.append(dialog);document.getElementById('task-delete-cancel').onclick=closeTaskDeleteDialog;document.getElementById('task-delete-confirm').onclick=confirmTaskDelete;document.getElementById('task-delete-return').onclick=returnFromTaskDelete;}
  document.getElementById('task-delete-confirm').textContent='Auftrag l'+String.fromCharCode(246)+'schen';document.getElementById('task-delete-title').textContent='Auftrag l'+String.fromCharCode(246)+'schen?';document.getElementById('task-delete-message').textContent='Soll der Auftrag f'+String.fromCharCode(252)+'r '+(fields.find(field=>field.id===task.field)?.name||'diese Fl'+String.fromCharCode(228)+'che')+' wirklich gel'+String.fromCharCode(246)+'scht werden?';document.getElementById('task-delete-confirm').hidden=false;document.getElementById('task-delete-cancel').hidden=false;document.getElementById('task-delete-return').hidden=true;dialog.showModal();
}
function closeTaskDeleteDialog(){document.getElementById('task-delete-dialog')?.close();}
function confirmTaskDelete(){
  const dialog=document.getElementById('task-delete-dialog');if(!dialog)return;
  const activeIndex=dispatchTasks.findIndex(job=>job.id===taskOverviewId),historyIndex=historicalDispatchTasks.findIndex(job=>job.id===taskOverviewId);
  if(activeIndex<0&&historyIndex<0)return;
  if(activeIndex>=0){
    dispatchTasks.splice(activeIndex,1);if(selectedDispatchTask===taskOverviewId)selectedDispatchTask=null;
  }else{
    const [removed]=historicalDispatchTasks.splice(historyIndex,1);
    if(!persistDispatchHistory()){
      historicalDispatchTasks.splice(historyIndex,0,removed);
      document.getElementById('task-delete-message').textContent='Der Auftrag konnte nicht dauerhaft gelöscht werden. Bitte prüfe den verfügbaren Speicherplatz und versuche es erneut.';
      return;
    }
  }
  renderDispatch();document.getElementById('task-delete-title').textContent='Auftrag gel'+String.fromCharCode(246)+'scht';document.getElementById('task-delete-message').textContent='Der Auftrag wurde aus dem Auftragsspeicher und gegebenenfalls aus dem Einsatzplan entfernt.';document.getElementById('task-delete-confirm').hidden=true;document.getElementById('task-delete-cancel').hidden=true;document.getElementById('task-delete-return').hidden=false;
}
function returnFromTaskDelete(){closeTaskDeleteDialog();taskOverviewId=null;location.hash=taskOverviewReturn.hash||'#auftragsverwaltung';}
function taskEditContents(task){
  const operations=['Grubbern tief','Grubbern flach','Säen','Hacken','Striegeln'];
  const crops=[fields.find(f=>f.id===task.field)?.crop||'Weizen','Winterweizen','Wintergerste','Winterroggen','Triticale','Sommergerste','Hafer','Mais','Raps'];
  const priority=task.priority||'flexible';
  return `<section id="task-edit-panel" class="panel task-edit-panel"><div class="task-edit-heading"><h2>Auftrag bearbeiten</h2><button type="button" class="task-edit-cancel" onclick="closeTaskEdit()">Abbrechen</button></div><p class="task-assignment-note">Ändere die bei der Auftragserstellung festgelegten Werte. Die Zuweisung zum Gespann bleibt erhalten.</p><label class="task-assignment-label">Arbeit<select id="task-edit-operation" onchange="updateTaskEditOperation()">${operations.map(value=>`<option${value===task.operation?' selected':''}>${value}</option>`).join('')}</select></label><div class="task-edit-grid"><label class="task-assignment-label">Arbeitstiefe (cm)<input id="task-edit-depth" type="number" min="3" max="35" step="1" value="${task.depth??15}"></label><label class="task-assignment-label">Geschwindigkeit (km/h)<input id="task-edit-speed" type="number" min="1" max="30" step="0.5" value="${task.speed??12}"></label><label class="task-assignment-label">Bearbeitungsrichtung (°)<input id="task-edit-angle" type="number" min="0" max="359" step="1" value="${task.bearingDegrees??task.direction??0}"></label><label class="task-assignment-label">Vorgewendebahnen<select id="task-edit-headlands">${[0,1,2,3,4].map(value=>`<option value="${value}"${Number(task.headlandPasses??2)===value?' selected':''}>${value}</option>`).join('')}</select></label></div><label class="task-assignment-label">Priorität & Zeitrahmen<select id="task-edit-priority">${[['immediate','Sofort · So bald wie möglich'],['week','Zeitnah · Innerhalb einer Woche'],['month','Geplant · Innerhalb von vier Wochen'],['flexible','Flexibel · Ohne Zeitvorgabe']].map(([value,label])=>`<option value="${value}"${priority===value?' selected':''}>${label}</option>`).join('')}</select></label><div id="task-edit-seed-fields" class="task-edit-seed-fields"${task.operation==='Säen'?'':' hidden'}><label class="task-assignment-label">Saatkultur<select id="task-edit-crop">${[...new Set(crops)].map(value=>`<option${value===(task.crop||crops[0])?' selected':''}>${value}</option>`).join('')}</select></label><label class="task-assignment-label">Saatstärke (Körner/ha)<input id="task-edit-seed-rate" type="number" min="1" step="10000" value="${task.seedRate??3200000}"></label><label class="seed-mode"><input type="checkbox" id="task-edit-application-map"${task.applicationMap?' checked':''}>Teilflächenspezifische Applikationskarte</label><label class="task-assignment-label">Fahrgassenabstand (m)<input id="task-edit-tramline" type="number" min="0" step="1" value="${task.tramlineSpacing??0}"></label></div><p id="task-edit-status" class="task-assignment-validation" role="status"></p><button type="button" class="primary" onclick="saveTaskEdit()">Änderungen speichern</button></section>`;
}
function updateTaskEditOperation(){const operation=document.getElementById('task-edit-operation')?.value;const seedFields=document.getElementById('task-edit-seed-fields');if(seedFields)seedFields.hidden=!isSeedOperation(operation);}
function openTaskEdit(){if(!taskOverviewId)return;taskEditOpen=true;renderTaskOverview(taskOverviewId);requestAnimationFrame(()=>document.getElementById('task-edit-panel')?.scrollIntoView({block:'start',behavior:userAccount.reduceMotion?'auto':'smooth'}));}
function closeTaskEdit(){taskEditOpen=false;renderTaskOverview(taskOverviewId);}
function openTaskOperationChangeDialog(task,values){
  let dialog=document.getElementById('task-operation-change-dialog');
  if(!dialog){dialog=document.createElement('dialog');dialog.id='task-operation-change-dialog';dialog.className='task-operation-change-dialog';document.body.append(dialog);}
  pendingTaskEdit={taskId:task.id,values};
  dialog.innerHTML=`<div class="task-operation-change-content"><h2>Arbeitsart ändern?</h2><p>Die Arbeitsart wird von <strong>${escapeHtml(task.operation)}</strong> zu <strong>${escapeHtml(values.operation)}</strong> geändert.</p><p>Der Auftrag muss deshalb aus der Planung und vom aktuellen Gespann entfernt und zurück in den Auftragsspeicher gelegt werden.</p><div class="task-operation-change-actions"><button type="button" onclick="cancelTaskOperationChange()">Abbrechen</button><button type="button" class="primary" onclick="confirmTaskOperationChange()">Ändern und zurücklegen</button></div></div>`;
  dialog.showModal();
}
function cancelTaskOperationChange(){pendingTaskEdit=null;document.getElementById('task-operation-change-dialog')?.close();}
function defaultTaskNameForOperation(task,operation){return `${fields.find(field=>field.id===task.field)?.name||'Ackerschlag'} - ${operation}`;}
function taskNameWasAutoGenerated(task,currentName){return !task.name||currentName===defaultTaskNameForOperation(task,task.operation);}
function confirmTaskOperationChange(){
  const pending=pendingTaskEdit,task=pending&&dispatchTasks.find(job=>job.id===pending.taskId);if(!task)return;
  const values=pending.values;
  task.name=values.name;task.operation=values.operation;task.speed=values.speed;task.depth=values.depth;task.direction=values.angle;task.bearingDegrees=values.angle;task.headlandPasses=values.headlands;task.priority=values.priority;
  if(isSeedOperation(values.operation)){task.crop=values.crop;task.seedRate=values.seedRate;task.applicationMap=values.applicationMap;task.tramlineSpacing=values.tramlineSpacing;}else{task.crop=null;task.seedRate=null;task.applicationMap=false;task.tramlineSpacing=null;}
  task.robot=null;delete task.implementId;delete task.plannedStart;delete task.plannedDate;delete task.waitForEquipmentRobotIds;selectedDispatchTask=null;
  pendingTaskEdit=null;taskEditOpen=false;document.getElementById('task-operation-change-dialog')?.close();markPlanDraft('Arbeitsart geändert · Auftrag zurück im Arbeitsspeicher');renderDispatch();renderTaskOverview(task.id);document.getElementById('task-assignment-status').textContent='Arbeitsart geändert. Auftrag wurde zurück in den Auftragsspeicher gelegt.';
}
function saveTaskEdit(){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task)return;
  const name=document.getElementById('task-edit-name').value.trim(),operation=document.getElementById('task-edit-operation').value,speed=Number(document.getElementById('task-edit-speed').value),depth=Number(document.getElementById('task-edit-depth').value),angle=Number(document.getElementById('task-edit-angle').value);
  if(!name)return;
  if(!speed||!angle&&angle!==0||(operation.startsWith('Grubbern')&&!depth))return;
  const nextName=taskNameWasAutoGenerated(task,name)?defaultTaskNameForOperation(task,operation):name;
  const values={name:nextName,operation,speed,depth,angle,headlands:Number(document.getElementById('task-edit-headlands').value),priority:document.getElementById('task-edit-priority').value,crop:document.getElementById('task-edit-crop')?.value||null,seedRate:Number(document.getElementById('task-edit-seed-rate')?.value||0),applicationMap:document.getElementById('task-edit-application-map')?.checked===true,tramlineSpacing:Number(document.getElementById('task-edit-tramline')?.value||0)};
  if(operation!==task.operation&&task.robot){openTaskOperationChangeDialog(task,values);return;}
  task.name=nextName;task.operation=operation;task.speed=speed;task.depth=depth;task.direction=angle;task.bearingDegrees=angle;task.headlandPasses=Number(document.getElementById('task-edit-headlands').value);task.priority=document.getElementById('task-edit-priority').value;
  if(isSeedOperation(operation)){task.crop=document.getElementById('task-edit-crop').value;task.seedRate=Number(document.getElementById('task-edit-seed-rate').value);task.applicationMap=document.getElementById('task-edit-application-map').checked;task.tramlineSpacing=Number(document.getElementById('task-edit-tramline').value);}
  else{task.crop=null;task.seedRate=null;task.applicationMap=false;task.tramlineSpacing=null;}
  taskEditOpen=false;renderDispatch();renderTaskOverview(task.id);document.getElementById('task-assignment-status').textContent='Änderungen gespeichert.';
}
function setTaskOverviewMap(mode){
  const task=allStorageTasks().find(t=>t.id===taskOverviewId);if(!task)return;
  const available={field:true,road:true,application:task.operation==='Säen'&&task.applicationMap===true,yield:task.operation==='Ernte'};
  if(!available[mode])mode='field';
  taskOverviewMode=mode;
  Object.entries(available).forEach(([key,enabled])=>{
    const button=document.getElementById('task-map-'+key);button.hidden=!enabled;button.classList.toggle('active',key===mode);button.setAttribute('aria-pressed',String(key===mode));
  });
  const f=fields.find(f=>f.id===task.field),map=document.getElementById('task-overview-map');let svg;
  const layerKey=map.querySelector('.map-layer-key')||document.createElement('div');
  layerKey.className='map-layer-key';
  if(!layerKey.parentElement)map.append(layerKey);
  if(mode==='application'||mode==='yield'){
    const layer=fieldRecordMap(f,taskHarvestYear(task),mode,task);
    map.dataset.aspect=layer.aspect;svg=layer.svg;layerKey.innerHTML=layer.legend;layerKey.hidden=false;
    document.getElementById('task-overview-map-caption').textContent=`${mode==='application'?'Applikationskarte':'Ertragskarte'} · Erntejahr ${taskHarvestYear(task)} · ${task.crop||fieldRecordForYear(f.id,taskHarvestYear(task)).crop}`;
  }else if(mode==='field'){
    layerKey.hidden=true;
    const assignedRobot=isPastStorageTask(task)?null:dispatchRobots.find(item=>item.id===task.robot),currentField=assignedRobot&&fields.find(field=>field.robots.includes(assignedRobot.id));
    const workingRobot=assignedRobot&&currentField?.id===f.id?data.find(item=>item.id===assignedRobot.id):null;
    if(workingRobot){
      const {bounds}=fieldTrackLayout(f),pad=Math.max(bounds.width,bounds.height)*.17;
      map.dataset.aspect=(bounds.width+pad*2)/(bounds.height+pad*2);
      svg=robotFieldSatelliteMap(f,workingRobot.id,workingRobot.p,`task-${task.id}`);
      document.getElementById('task-overview-map-caption').textContent='Satellitenansicht · Ist-Position · Bereits bearbeitete Spuren hervorgehoben';
    }else{
    const {bounds}=fieldTrackLayout(f),pad=Math.max(bounds.width,bounds.height)*.12,view=[bounds.x-pad,bounds.y-pad,bounds.width+pad*2,bounds.height+pad*2];map.dataset.aspect=view[2]/view[3];
    let zones='';
    if(task.operation==='Säen'&&task.applicationMap)zones=`<defs><clipPath id="overview-seed-clip"><path d="${f.path}"/></clipPath></defs><g clip-path="url(#overview-seed-clip)"><rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" fill="#d9d4a4"/><rect x="${bounds.x}" y="${bounds.y+bounds.height*.33}" width="${bounds.width}" height="${bounds.height*.67}" fill="#a9cbbf"/><rect x="${bounds.x}" y="${bounds.y+bounds.height*.7}" width="${bounds.width}" height="${bounds.height*.3}" fill="#91b3cb"/></g>`;
    const marker=assignedRobot&&currentField?.id===f.id?robotMapMarker(assignedRobot.id,data.find(item=>item.id===assignedRobot.id).x*10.4,data.find(item=>item.id===assignedRobot.id).y*9,false,.5):'';
    svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" role="img" aria-label="${f.name}: Feldgrenze und geplante Spurlinien"><path d="${f.path}" fill="#dce7ce" stroke="#78956e" stroke-width="3"/>${zones}${dispatchFieldTracks(task)}${marker}</svg>`;
    document.getElementById('task-overview-map-caption').textContent='Feldgrenze · Spurlinien · Vorgewende · Schematische Vorschau';
    }
  }else{
    layerKey.hidden=true;
    map.dataset.aspect=1040/900;
    const robot=dispatchRobots.find(r=>r.id===task.robot),schedule=robot?buildRobotSchedule(robot):null;
    const drives=schedule?schedule.segments.filter(s=>s.kind==='drive'&&s.task.id===task.id):[{route:roadRoute(null,task.field)}];
    const road=drives.map(s=>`<polyline points="${s.route.points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="white" stroke-width="14" stroke-linejoin="round"/><polyline points="${s.route.points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#427fad" stroke-width="7" stroke-dasharray="14 9" stroke-linejoin="round"/>`).join('');
    const location=robot&&data.find(item=>item.id===robot.id);
    const marker=location?robotMapMarker(robot.id,location.x*10.4,location.y*9):'';
    svg=landscape('task-overview').replace('</svg>',road+dispatchFieldTracks(task)+marker+'</svg>');
    document.getElementById('task-overview-map-caption').textContent=robot?'Geplante autonome Anfahrt · Schematisches Straßennetz':'Beispielanfahrt vom Hof · Roboter noch nicht zugewiesen';
  }
  const target=map.querySelector('.map-scene')||map;target.innerHTML=svg;
  if(!map.classList.contains('map-viewport'))enableMap(map);else map.querySelector('.map-controls').children[2].click();
}
window.dispatchReady=true;
const initialTaskMatch=location.hash.match(/^#aufgabe-(\d+)$/);if(initialTaskMatch)renderTaskOverview(Number(initialTaskMatch[1]));

document.querySelectorAll('[data-robot-tool]').forEach(element=>{
  const id=Number(element.dataset.robotTool),vehicle=fleetVehicles.find(robot=>robot.id===id);
  const tool=fleetImplements.find(item=>item.id===fleetMountedImplements[id]);
  const name=vehicle.fixed?'Integrierte Hackeinheit':tool?tool.name:'Kein Anbaugerät';
  element.textContent='Anbaugerät: '+name;element.title='Anbaugerät: '+name;
});
function fleetMachineStatus(robot){
  const alert=robotSystemAlert(robot.id);
  if(alert?.severity==='error')return {kind:'error',label:alert.message,detail:`${alert.message} · Eingriff nötig`,issue:true};
  if(alert?.severity==='warning')return {kind:'warning',label:alert.message,detail:alert.message,issue:true};
  const label=robotOperationalLabel(robot);
  return {kind:label==='Auf dem Hof'?'ready':'working',label,detail:label==='Auf dem Hof'?'Auf dem Hof':`${label} · ${robot.area}`};
}
function fleetMountedToolName(vehicle){
  return vehicle.fixed?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===fleetMountedImplements[vehicle.id])?.name||'Kein Anbaugerät';
}
function fleetToolCarrier(id){return fleetVehicles.find(vehicle=>fleetMountedImplements[vehicle.id]===id);}
let fleetRobotVisual='image';
function setFleetRobotVisual(visual){
  if(!['image','map'].includes(visual))throw new Error(`Unbekannte Roboteransicht: ${visual}`);
  fleetRobotVisual=visual;
  document.querySelectorAll('#roboterverwaltung .fleet-robot-details').forEach(details=>{
    const image=details.querySelector('.fleet-robot-image'),map=details.querySelector('.fleet-robot-map');
    image.hidden=visual!=='image';
    map.hidden=visual!=='map';
    details.querySelectorAll('[data-robot-visual]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.robotVisual===visual)));
    details.querySelector('.fleet-robot-visual-caption').textContent=visual==='image'?'Roboterbild':'Standortkarte';
    if(visual==='map')prepareFleetRobotMap(details.closest('.fleet-machine-item'));
  });
}
function fleetMachineDetails(kind,machine){
  let facts=[],footer='';
  if(kind==='robot'){
    const robot=data.find(r=>r.id===machine.id),state=fleetMachineStatus(robot),field=fields.find(f=>f.robots.includes(machine.id));
    facts=[['Maschinentyp',machine.type],['Standort',field?.name||'Hof Grünpark'],['Arbeitsgerät',fleetMountedToolName(machine)],['Betriebszustand',state.detail],['Status',state.label],['Aktuelle Arbeit',field?.task||'Kein laufender Feldauftrag'],[machine.fixed?'Batterie':'Tankfüllstand',robot.b+' %']];
    footer+=`<a class="fleet-machine-open" href="#roboter-${machine.id}">Roboter öffnen ↗</a>`;
  }else{
    const carrier=fleetToolCarrier(machine.id);
    const carrierState=carrier&&data.find(robot=>robot.id===carrier.id),state=carrierState?fleetMachineStatus(carrierState):{label:'Frei',detail:'Nicht angebaut · frei'};
    facts=[['Gerätetyp',machine.type],['Standort',carrierState?.area||'Kein Standort hinterlegt'],['Betriebszustand',state.detail],['Status',state.label],['Arbeitsbreite',machine.width||'Noch nicht festgelegt'],[machine.depthLabel||'Arbeitstiefe',machine.depth||'Noch nicht festgelegt'],['Mögliche Arbeiten',machine.work],['Angebaut an',carrier?.name||'Nicht angebaut']];
    if(machine.configuration)facts.push(['Ausstattung',machine.configuration]);
    if(carrier)footer=`<a class="fleet-machine-open" href="#roboter-${carrier.id}">Trägerroboter öffnen ↗</a>`;
  }
  const information=`<div class="fleet-machine-information"><dl class="fleet-machine-facts">${facts.map(([label,value])=>`<div><dt>${escapeHtml(label)}:</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>${footer?`<div class="fleet-machine-footer">${footer}</div>`:''}</div>`;
  if(kind!=='robot')return `<div class="fleet-machine-details fleet-implement-details"><figure class="fleet-implement-image-frame"><img src="${escapeHtml(machine.image)}" alt="${escapeHtml(machine.name)}" loading="lazy"></figure>${information}</div>`;
  const field=fields.find(f=>f.robots.includes(machine.id));
  return `<div class="fleet-machine-details fleet-robot-details"><figure class="fleet-inline-map-panel"><div class="fleet-robot-visual-stage"><img class="fleet-robot-image" src="${escapeHtml(machine.image)}" alt="${escapeHtml(machine.name)}" loading="lazy"${fleetRobotVisual==='map'?' hidden':''}><div id="fleet-robot-map-${machine.id}" class="map fleet-robot-map" data-robot-id="${machine.id}" aria-label="Standortkarte ${escapeHtml(machine.name)}"${fleetRobotVisual==='image'?' hidden':''}></div></div><figcaption class="fleet-robot-visual-caption">${fleetRobotVisual==='image'?'Roboterbild':'Standortkarte'}</figcaption><div class="fleet-robot-visual-switch" role="group" aria-label="Ansicht von ${escapeHtml(machine.name)}"><button type="button" data-robot-visual="image" aria-pressed="${fleetRobotVisual==='image'}" onclick="setFleetRobotVisual('image')">Roboter</button><button type="button" data-robot-visual="map" aria-pressed="${fleetRobotVisual==='map'}" onclick="setFleetRobotVisual('map')">Karte</button></div></figure>${information}</div>`;
}
document.getElementById('fleet-robots').innerHTML=data.map(robot=>{
  const vehicle=fleetVehicles.find(v=>v.id===robot.id),state=fleetMachineStatus(robot);
  const severity=robotSystemAlert(robot.id)?.severity||'ok';
  const stateMarkup=state.issue?`<span class="fleet-state fleet-state-${state.kind} fleet-state-clickable" role="button" tabindex="0" title="${escapeHtml(state.label)} öffnen" onclick="event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(${robot.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(${robot.id})}"><i aria-hidden="true"></i>${escapeHtml(state.label)}</span>`:`<span class="fleet-state fleet-state-${state.kind}"><i aria-hidden="true"></i>${escapeHtml(state.label)}</span>`;
  return `<details class="fleet-machine-item" name="fleet-machine-card" data-alert-level="${severity}" data-machine-kind="robot" data-machine-id="${robot.id}" ontoggle="prepareFleetRobotMap(this)"><summary><span class="fleet-machine-icon" aria-hidden="true">${robotVehicleSvg(robot.id)}</span><span class="fleet-machine-identity"><strong>${escapeHtml(vehicle.name)}</strong><small>MW–00${robot.id} · ${escapeHtml(vehicle.type)}</small></span><span class="fleet-machine-context">${escapeHtml(robot.area)}</span>${stateMarkup}<span class="fleet-machine-chevron" aria-hidden="true">⌄</span></summary>${fleetMachineDetails('robot',vehicle)}</details>`;
}).join('');
const renderFleetImplement=tool=>{
  const carrier=fleetToolCarrier(tool.id);
  const carrierState=carrier&&data.find(robot=>robot.id===carrier.id),severity=carrierState?robotSystemAlert(carrierState.id)?.severity||'ok':'ok';
  const stateLabel=severity==='error'?'Fehler':severity==='warning'?'Warnung':'';
  return `<details class="fleet-machine-item" name="fleet-machine-card" data-alert-level="${severity}" data-machine-kind="implement" data-machine-id="${tool.id}"><summary><span class="fleet-machine-icon fleet-machine-thumbnail" aria-hidden="true"><img src="${escapeHtml(tool.image)}" alt="" loading="lazy"></span><span class="fleet-machine-identity"><strong>${escapeHtml(tool.name)}</strong><small>${escapeHtml(tool.id)} · ${escapeHtml(tool.type)}${tool.width?' · '+escapeHtml(tool.width):''}</small></span><span class="fleet-machine-context">${escapeHtml(carrier?robotShortName(carrier.id):'Nicht angebaut')}</span>${stateLabel?`<span class="fleet-state fleet-state-${severity}"><i aria-hidden="true"></i>${stateLabel}</span>`:''}<span class="fleet-machine-chevron" aria-hidden="true">⌄</span></summary>${fleetMachineDetails('implement',tool)}</details>`;
};
const fleetEquipmentGroups=[
  {label:'Grubber',matches:tool=>tool.type.toLowerCase().includes('grubber')},
  {label:'Drillmaschinen',matches:tool=>tool.type==='Drillmaschine'},
  {label:'Hacke & Striegel',matches:tool=>tool.type==='Striegel'||tool.type==='Hackgerät'}
];
document.getElementById('fleet-implements').innerHTML=fleetEquipmentGroups.map(group=>{
  const tools=fleetImplements.filter(group.matches);
  return `<details class="fleet-section fleet-device-group" name="fleet-device-group" data-group-label="${group.label}"><summary class="fleet-group-heading"><h3>${group.label}</h3><span>${tools.length} ${tools.length===1?'Gerät':'Geräte'}</span><span class="fleet-group-chevron" aria-hidden="true">⌄</span></summary><div class="fleet-machine-items">${tools.map(renderFleetImplement).join('')}</div></details>`;
}).join('');
document.getElementById('fleet-machine-count').textContent=`${fleetVehicles.length} Roboter · ${fleetImplements.length} Geräte`;
document.getElementById('fleet-robot-section').querySelector('.fleet-category-heading>span').textContent=`${fleetVehicles.length} Fahrzeuge`;
document.getElementById('fleet-implement-section').querySelector('.fleet-category-heading>span').textContent=`${fleetImplements.length} Geräte`;
document.getElementById('roboterverwaltung').addEventListener('toggle',event=>{
  const opened=event.target;
  if(!(opened instanceof HTMLDetailsElement)||!opened.open)return;
  // Die lineare Handheld-Navigation benötigt alle Anbaugeräte gleichzeitig
  // als erreichbare Ziele; dabei darf die normale Akkordeonlogik nicht
  // wieder alle übrigen Gerätegruppen schließen.
  const linearKeyboardNavigation=document.body.classList.contains('keyboard-navigation-active')&&document.body.dataset.keyboardLevel==='3';
  if(linearKeyboardNavigation)return;
  if(opened.matches('.fleet-device-group'))opened.querySelectorAll('.fleet-machine-item[open]').forEach(details=>details.open=false);
  document.querySelectorAll('#roboterverwaltung details[open]').forEach(details=>{
    if(details!==opened&&!details.contains(opened)&&!opened.contains(details))details.open=false;
  });
},true);
function prepareFleetRobotMap(details){
  if(!details.open||fleetRobotVisual!=='map')return;
  const map=details.querySelector('.fleet-robot-map');
  if(!map||map.classList.contains('map-viewport'))return;
  const robot=data.find(r=>r.id===Number(map.dataset.robotId));
  if(!robot)return;
  map.innerHTML=robotOverviewMap(robot,`fleet-robot-${robot.id}`);
  const view=map.querySelector('svg').getAttribute('viewBox').split(/\s+/).map(Number);
  map.dataset.aspect=view[2]/view[3];
  enableMap(map);
}


// Roboterspezifische Leitstandsansicht. Sämtliche Bedienelemente simulieren nur den UI-Zustand.
const robotProfileStates=new Map();let robotProfileId=null;
function robotProfileState(id){if(!robotProfileStates.has(id))robotProfileStates.set(id,{action:globalEmergencyActive?'stopped':'running',mode:'auto',speed:5,camera:'front'});return robotProfileStates.get(id);}
function robotCameraPreview(vehicle,atFarm,direction='front'){
  const labels={front:'Vorne',left:'Links',rear:'Hinten',right:'Rechts'};
  return `<div class="robot-camera-photo camera-${direction}" role="img" aria-label="${labels[direction]} · Kamerabild ${vehicle.name}"></div><span class="robot-camera-badge">${labels[direction]}</span>`;
}
function prepareRobotProfileHeader(){
  const summary=document.querySelector('#roboterdetail .robot-summary-panel');
  if(!summary)return;
  const ordersWorkspace=document.querySelector('.robot-orders-workspace');
  const dashboard=document.querySelector('#roboterdetail .robot-dashboard-grid');
  if(ordersWorkspace&&dashboard&&ordersWorkspace.parentElement!==document.getElementById('roboterdetail'))dashboard.after(ordersWorkspace);
  if(summary.dataset.restructured)return;
  const locationHeading=document.querySelector('#roboterdetail [data-tile="location"] .robot-panel-heading h2');
  if(locationHeading)locationHeading.textContent='Standort und Aufträge';
  summary.dataset.restructured='true';
  const machineHeading=document.querySelector('#roboterdetail [data-tile="machine"] .robot-panel-heading h2');
  if(machineHeading)machineHeading.textContent='Monitoring und Maschinendaten';
  const machineToggle=document.querySelector('#roboterdetail [data-tile="machine"] .robot-tile-toggle');
  if(machineToggle)machineToggle.setAttribute('aria-label','Monitoring und Maschinendaten vergrÃ¶ÃŸern');
  const identity=summary.querySelector('.robot-summary-identity');
  const energy=summary.querySelector('.robot-summary-energy');
  const progress=summary.querySelector('.robot-summary-progress');
  const time=summary.querySelector('.robot-summary-time');
  const identityInfo=identity.querySelector(':scope > div:last-child');
  const location=document.getElementById('robot-profile-location');
  const remainingLabel=summary.querySelector('.robot-summary-time > span');
  const job=document.createElement('div');job.className='robot-summary-job';
  const health=document.createElement('div');health.className='robot-summary-health';
  const status=document.createElement('span');status.className='robot-health-status';
  const statusDot=document.createElement('i');statusDot.setAttribute('aria-hidden','true');
  status.append(statusDot,document.getElementById('robot-profile-status'));
  const stop=document.createElement('button');stop.id='robot-action-stop-header';stop.className='robot-emergency-stop';stop.type='button';stop.innerHTML='<span class="robot-stop-icon" aria-hidden="true">■</span><span>Roboter-Nothalt</span>';
  stop.onclick=event=>{event.stopPropagation();setRobotDemoAction('stop')};
  identityInfo.append(document.getElementById('robot-profile-tool'));
  time.append(location);
  if(remainingLabel&&remainingLabel.firstChild)remainingLabel.firstChild.textContent='Verbleibende Zeit: ';
  job.append(progress,time);
  health.append(energy,status);
  summary.append(identity,job,health);
  const nav=document.createElement('nav');nav.className='robot-perspective-nav';nav.setAttribute('aria-label','Roboterperspektive');nav.setAttribute('role','tablist');
  [['info','Roboter-Info'],['monitor','Überwachen'],['control','Steuern'],['maintenance','Wartung']].forEach(([key,label],index)=>{
    const button=document.createElement('button');button.type='button';button.setAttribute('role','tab');button.dataset.robotPerspective=key;button.textContent=label;button.setAttribute('aria-selected',index===0?'true':'false');if(index===0)button.classList.add('is-active');button.onclick=()=>setRobotPerspective(key);nav.append(button);
  });
  summary.parentNode.insertBefore(nav,summary);
  nav.remove();
  const headerRow=document.createElement('div');headerRow.className='robot-header-row';
  summary.parentNode.insertBefore(headerRow,summary);
  headerRow.append(summary,stop);
}
function setRobotPerspective(perspective){
  document.querySelectorAll('[data-robot-perspective]').forEach(button=>{const active=button.dataset.robotPerspective===perspective;button.classList.toggle('is-active',active);button.setAttribute('aria-selected',active?'true':'false')});
  const target={info:'machine',monitor:'camera',control:'control',maintenance:'machine'}[perspective];
  const panel=document.querySelector(`#roboterdetail [data-tile="${target}"]`);
  if(panel&&perspective!=='info')panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function restoreRobotMonitoringPanels(){
  const detail=document.getElementById('roboterdetail'),workspace=detail?.querySelector('.robot-monitoring-workspace'),grid=detail?.querySelector('.robot-dashboard-grid');
  if(workspace&&grid){
    const camera=workspace.querySelector('.robot-monitoring-camera-panel'),machine=workspace.querySelector('.robot-monitoring-machine-panel');
    const switcher=camera?.querySelector('.robot-camera-switch'),main=camera?.querySelector('.robot-camera-main'),surround=camera?.querySelector('#robot-camera-360');
    camera?.querySelector('[data-camera="360"]')?.remove();
    if(main&&switcher&&switcher.parentElement!==main)main.append(switcher);
    const controls=camera?.querySelector('.robot-camera-controls'),actions=controls?.querySelector('.robot-action-buttons'),controlPanel=grid.querySelector('[data-tile="control"]');
    if(actions&&controlPanel)controlPanel.append(actions);
    if(controls)controls.hidden=false;
    if(main)main.hidden=false;
    if(surround)surround.hidden=true;
    if(robotProfileId)robotProfileState(robotProfileId).camera='front';
    [camera?.querySelector('.robot-tile-toggle'),machine?.querySelector('.robot-tile-toggle')].forEach(button=>{if(button)button.hidden=false;});
    const originalOrder=['camera','location','machine','control'];
    originalOrder.forEach(key=>{const panel=grid.querySelector(`[data-tile="${key}"]`)||workspace.querySelector(`[data-tile="${key}"]`);if(panel)grid.append(panel);});
    workspace.remove();
  }
  detail?.classList.remove('has-robot-monitoring');
}
function restoreRobotMaintenancePanels(){
  const detail=document.getElementById('roboterdetail'),workspace=detail?.querySelector('.robot-maintenance-workspace'),grid=detail?.querySelector('.robot-dashboard-grid');
  if(workspace&&grid)workspace.remove();
  detail?.classList.remove('has-robot-maintenance');
}
function ensureRobotCamera360Button(){
  const switcher=document.querySelector('#roboterdetail .robot-camera-switch');
  if(!switcher||switcher.querySelector('[data-camera="360"]'))return;
  const button=document.createElement('button');button.type='button';button.dataset.camera='360';button.setAttribute('aria-pressed','false');button.textContent='360\u00b0';button.onclick=()=>setRobotCamera('360');switcher.append(button);
}
function ensureRobotCameraControls(){
  const camera=document.querySelector('#roboterdetail [data-tile="camera"]'),control=document.querySelector('#roboterdetail [data-tile="control"]');
  if(!camera||!control)return;
  let content=camera.querySelector('.robot-camera-content');
  if(!content){
    const pair=camera.querySelector('.robot-camera-pair');
    content=document.createElement('div');content.className='robot-camera-content';
    if(pair)content.append(pair);camera.append(content);
  }
  let controls=content.querySelector('.robot-camera-controls');
  if(!controls){controls=document.createElement('div');controls.className='robot-camera-controls';content.append(controls);}
  const actions=control.querySelector('.robot-action-buttons');
  if(actions){actions.querySelector('#robot-action-stop')?.remove();if(actions.parentElement!==controls)controls.append(actions);}
  const implementControls=control.querySelector('.robot-implement-controls');
  if(implementControls)implementControls.hidden=true;
}
function renderRobotProfile(id){
  restoreRobotMonitoringPanels();
  restoreRobotMaintenancePanels();
  document.getElementById('roboterdetail')?.classList.remove('has-robot-orders');
  const vehicle=fleetVehicles.find(r=>r.id===id),r=data.find(r=>r.id===id);robotProfileId=vehicle?id:null;
  if(!vehicle){document.getElementById('robot-profile-name').textContent='Roboter nicht gefunden';return;}
  prepareRobotProfileHeader();
  const profileBack=document.querySelector('#roboterdetail .robot-dashboard-toolbar .robot-back');if(profileBack)profileBack.textContent='\u2190 Flottenmanagement';
  const state=robotProfileState(id),field=fields.find(f=>f.robots.includes(id)),operating=fleetOperatingStates[id],remainingMinutes=robotRemainingMinutes(r),finishTime=robotFinishTime(r);
  document.getElementById('robot-summary-icon').innerHTML=robotVehicleSvg(id);
  document.getElementById('robot-profile-name').textContent=vehicle.name;
  document.getElementById('robot-profile-id').textContent='MW–00'+id+' · '+vehicle.type;
  document.getElementById('robot-profile-location').textContent=field?'Einsatzort: '+field.name:'Standort: Hof Grünpark';
  document.getElementById('robot-energy-label').textContent=vehicle.fixed?'Batterie':'Tankfüllstand';
  document.getElementById('robot-energy-fill').style.setProperty('--b',r.b+'%');
  document.getElementById('robot-energy-value').textContent=r.b+' %';
  const progress=field?r.p:0;
  document.getElementById('robot-profile-ring').style.setProperty('--p',progress);
  document.getElementById('robot-profile-ring').setAttribute('aria-label',progress+' Prozent erledigt');
  document.getElementById('robot-profile-progress').innerHTML=progress+'<small>%</small>';
  document.getElementById('robot-profile-time').textContent=field?(remainingMinutes===null?r.time:r.time+' verbleibend'):operating?.kind==='setup'?'20 min':'—';
  const finishLabel=document.getElementById('robot-profile-finish-time');
  document.getElementById('robot-profile-time').textContent=document.getElementById('robot-profile-time').textContent.replace(/\s+verbleibend$/,'');
  finishLabel.textContent=finishTime;
  finishLabel.hidden=!finishTime;
  const tool=fleetImplements.find(t=>t.id===fleetMountedImplements[id]);
  document.getElementById('robot-profile-tool').textContent='Anbaugerät: '+(vehicle.fixed?'Integrierte Hackeinheit':tool?.name||'Kein Arbeitsgerät angebaut');
  document.getElementById('robot-profile-task').textContent='Auftrag: '+(field?.task||'Kein laufender Feldauftrag');
  document.querySelector('#roboterdetail [data-tile="camera"] .robot-panel-heading h2').textContent='Kameraansicht und Steuerung';
  document.querySelector('#roboterdetail [data-tile="control"] .robot-panel-heading h2').textContent='Fehlerspeicher und Wartung';
  ensureRobotCamera360Button();
  ensureRobotCameraControls();
  setRobotCamera(state.camera||'front');
  document.getElementById('robot-camera-360').innerHTML=robotSurroundPreview(vehicle,!field);
  closeRobotTile();
  document.getElementById('robot-map-location').textContent=field?field.name:'Hof Grünpark';
  const map=document.getElementById('robot-profile-map');let svg=landscape('robot-profile'),aspect=1040/900;
  if(field){
    svg=robotContextMap(field,id,r.p,`robot-profile-${id}`);
    const box=robotMapZoomBox(r);
    svg=svg.replace('viewBox="0 0 1040 900"',`viewBox="${box.join(' ')}"`);
    aspect=box[2]/box[3];
  }else{const box=robotMapZoomBox(r);svg=svg.replace('viewBox="0 0 1040 900"',`viewBox="${box.join(' ')}"`).replace('</svg>',robotMapMarker(id,r.x*10.4,r.y*9,false,.75)+'</svg>');aspect=box[2]/box[3];}
  map.dataset.aspect=aspect;(map.querySelector('.map-scene')||map).innerHTML=svg;
  if(!map.classList.contains('map-viewport'))enableMap(map);else map.querySelector('.map-controls').children[2].click();
  const electric=!!vehicle.fixed;
  const metrics=electric?[['Batterietemperatur','32 °C',42],['Motorlast','38 %',38],['Fahrantrieb','165 U/min',35],['Solarleistung','320 W',62],['Werkzeugsensoren','Bereit',100]]:[['Motortemperatur',id===5?'42 °C':'78 °C',id===5?35:69],['Schlupf',field?'6 %':'0 %',field?18:0],['Motordrehzahl',field?'1.850 U/min':'0 U/min',field?61:0],['Hydraulikdruck',field?'185 bar':'0 bar',field?68:0],['Zapfwellendrehzahl',field?'540 U/min':'0 U/min',field?54:0]];
  renderRobotMachineData(vehicle,tool,metrics,!!field);
  updateRobotProfileControls();
}
function robotImplementMetrics(tool,working){
  if(tool.type==='Drillmaschine')return [
    ['Saatgutfüllstand',tool.id==='AG–002'?'8 %':'68 %',tool.id==='AG–002'?8:68],['Saatgutvorrat',tool.id==='AG–002'?'48 kg':'410 kg',tool.id==='AG–002'?8:68],
    ['Aussaatmenge',working?'180 kg/ha':'0 kg/ha',working?60:0],
    ['Ablagetiefe','3,0 cm',50],['Säüberwachung',working?'Alle Reihen aktiv':'Bereit',100],
    ['Dosierantrieb',working?'42 U/min':'0 U/min',working?42:0]
  ];
  if(tool.type==='Hackgerät')return [
    ['Arbeitstiefe','3,5 cm',35],['Reihenführung',working?'Aktiv':'Bereit',100],
    ['Kamera-Pflanzenerkennung',working?'98 %':'Bereit',98],
    ['Verschieberahmen',working?'+ 2 cm':'0 cm',working?55:50],['Werkzeugstatus','Alle Einheiten bereit',100]
  ];
  if(tool.type==='Striegel')return [
    ['Zinkendruck','1,8 kg',45],['Eingriffstiefe','2,0 cm',40],
    ['Rahmenposition',working?'Arbeitsstellung':'Angehoben',working?25:90],['Werkzeugstatus','Alle Zinken bereit',100]
  ];
  return [['Arbeitstiefe','18 cm',60],['Zugkraft',working?'24 kN':'0 kN',working?48:0],
    ['Rahmenposition',working?'Arbeitsstellung':'Angehoben',working?25:90],['Werkzeugstatus','Bereit',100]];
}
function renderRobotMachineData(vehicle,tool,metrics,working){
  const metricRows=items=>items.map(([label,value,amount])=>`<div class="robot-machine-metric"><div><span>${label}</span><strong>${value}</strong></div><div class="robot-metric-track"><span style="width:${amount}%"></span></div></div>`).join('');
  const mounted=vehicle.fixed?{name:'Integrierte Hackeinheit',type:'Hackgerät'}:tool;
  const group=(title,name,items)=>`<section class="machine-data-group"><div class="machine-data-group-heading"><h3>${title}</h3><span>${name}</span></div>${metricRows(items)}</section>`;
  document.getElementById('robot-machine-data').innerHTML=
    group('Roboter',vehicle.name,metrics)+
    (mounted?group('Anbaugerät',mounted.name,robotImplementMetrics(mounted,working)):
      '<section class="machine-data-group"><div class="machine-data-group-heading"><h3>Anbaugerät</h3><span>Kein Arbeitsgerät angebaut</span></div></section>');
  document.getElementById('robot-machine-data').scrollTop=0;
}
function syncCaseTouchscreen(){
  if(window.parent===window)return;
  const manual=!document.getElementById('roboterdetail').hidden&&robotManualEnabled();
  window.parent.postMessage({type:'roboplan-case-state',manual},location.origin==='null'?'*':location.origin);
}
function updateRobotProfileControls(){
  if(!robotProfileId)return;const state=robotProfileState(robotProfileId),r=data.find(r=>r.id===robotProfileId),operating=fleetOperatingStates[robotProfileId];
  const status=document.getElementById('robot-profile-status');
  status.textContent=state.action==='stopped'?'Nothalt':state.action==='paused'?'Pause · Manuell':operating?operating.label:'Automatik aktiv';
  status.className=state.action==='stopped'?'robot-status-emergency':state.action==='paused'?'robot-status-paused':operating?'robot-status-'+operating.kind:'robot-status-active';
  const healthStatus=status.closest('.robot-health-status');
  if(healthStatus)healthStatus.className='robot-health-status '+status.className;
  // Auch Fahrzeuge auf dem Hof lassen sich manuell bedienen (UC 5: Gerätewechsel, Umparken).
  const pauseControl=document.getElementById('robot-action-pause'),resumeControl=document.getElementById('robot-action-resume');
  if(pauseControl)pauseControl.disabled=state.action==='paused';
  if(resumeControl)resumeControl.disabled=state.action==='running';
  const stopControl=document.getElementById('robot-action-stop');if(stopControl)stopControl.disabled=state.action==='stopped';
  const emergencyStop=document.getElementById('robot-action-stop-header');
  if(emergencyStop)emergencyStop.disabled=state.action==='stopped';
  document.getElementById('robot-control-mode-label').textContent=state.action==='paused'?'Manuell · Joystick':state.action==='stopped'?'Nothalt aktiv':'Automatik';
  updateRobotImplementControls();
  updateCameraControlOverlayState();
  renderRobotFaultMemory();
  syncCaseTouchscreen();
}
function robotManualEnabled(){
  return !!robotProfileId&&robotProfileState(robotProfileId).action==='paused';
}
function setRobotDemoAction(action){
  if(userDemoSignedOut||!robotProfileId||!['pause','resume','stop'].includes(action)||globalEmergencyActive&&action!=='stop')return;
  const state=robotProfileState(robotProfileId),values=robotImplementState();
  cancelAnimationFrame(values.liftFrame||0);values.liftFrame=null;
  state.joystick='neutral';state.throttle=0;
  ['hyd1','hyd2','hyd3','hyd4'].forEach(control=>{values[control]=0;values[control+'Float']=false;});
  if(action==='stop')values.pto='off';
  state.action={pause:'paused',resume:'running',stop:'stopped'}[action];
  state.mode=action==='pause'?'manual':'auto';
  const robot=data.find(item=>item.id===robotProfileId);
  if(robot&&action==='stop'){
    ensureRobotMaintenanceRecord(robot.id);
    robotEmergencyPreviousAlerts.set(robot.id,robot.alert||null);
    robot.alert={severity:'error',message:'Nothalt aktiv',emergency:true};
    ensureRobotEmergencyIssue(robot.id);
  }else if(robot&&['resume','pause'].includes(action)&&robot.alert?.emergency){
    robot.alert=robotEmergencyPreviousAlerts.get(robot.id)||null;
    robotEmergencyPreviousAlerts.delete(robot.id);
    resolveRobotEmergencyIssue(robot.id);
  }
  updateRobotProfileControls();
  if(robot){syncRobotSystemStatus(robot.id);renderRobotFaultMemory();}
}
function robotImplementState(){
  const state=robotProfileState(robotProfileId);
  if(!state.implements)state.implements={height:65,pto:'off',ptoSpeed:540,hyd1:0,hyd2:0,hyd3:0,hyd4:0,hyd1Float:false,hyd2Float:false,hyd3Float:false,hyd4Float:false};
  return state.implements;
}
function snapCenteredControlValue(value,threshold=8){
  const numeric=Math.max(-100,Math.min(100,Number(value)||0));
  return Math.abs(numeric)<=threshold?0:numeric;
}
function setRobotImplement(control,value){
  if(!robotManualEnabled())return;
  const values=robotImplementState();
  if(control==='pto'&&!['on','off'].includes(value))return;
  if(control==='ptoSpeed'&&![540,1000].includes(value))return;
  if(['hyd1','hyd2','hyd3','hyd4'].includes(control)){
    value=snapCenteredControlValue(value);
    values[control+'Float']=false;
  }
  values[control]=value;
  updateRobotImplementControls();
}
function moveRobotLift(target){
  if(!robotManualEnabled()||![5,90].includes(target))return;
  const id=robotProfileId,values=robotImplementState();
  cancelAnimationFrame(values.liftFrame||0);
  const from=values.height,started=performance.now(),duration=Math.max(300,Math.abs(target-from)*30);
  function step(now){
    const progress=Math.min(1,(now-started)/duration);
    values.height=Math.round(from+(target-from)*progress);
    if(robotProfileId===id)updateRobotImplementControls();
    if(progress<1)values.liftFrame=requestAnimationFrame(step);
    else values.liftFrame=null;
  }
  values.liftFrame=requestAnimationFrame(step);
}
function toggleRobotPto(){
  if(!robotManualEnabled())return;
  setRobotImplement('pto',robotImplementState().pto==='on'?'off':'on');
}
function releaseRobotHydraulic(control){
  if(!robotProfileId)return;
  const values=robotImplementState();
  if(values[control]===0)return;
  values[control]=0;
  updateRobotImplementControls();
}
function releaseRobotHydraulics(){
  if(!robotProfileId)return;
  ['hyd1','hyd2','hyd3','hyd4'].forEach(releaseRobotHydraulic);
}
window.addEventListener('pointerup',releaseRobotHydraulics);
window.addEventListener('pointercancel',releaseRobotHydraulics);
window.addEventListener('blur',releaseRobotHydraulics);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseRobotHydraulics();});
function toggleRobotFloat(control){
  if(!robotManualEnabled()||!['hyd1','hyd2','hyd3','hyd4'].includes(control))return;
  const values=robotImplementState();
  values[control+'Float']=!values[control+'Float'];values[control]=0;
  updateRobotImplementControls();
}
function updateRobotImplementControls(){
  if(!robotProfileId)return;
  const values=robotImplementState();
  document.getElementById('robot-lift-height').textContent=values.height+' %';
  document.getElementById('robot-lift-fill').style.width=values.height+'%';
  document.querySelector('.lift-height-track').setAttribute('aria-valuenow',values.height);
  const manual=robotManualEnabled();
  document.querySelectorAll('.robot-implement-controls button,.robot-implement-controls input,.robot-implement-controls select').forEach(input=>input.disabled=!manual);
  document.querySelector('[aria-label="Hubwerk heben"]').disabled=!manual||values.height>=90;
  document.querySelector('[aria-label="Hubwerk senken"]').disabled=!manual||values.height<=5;
  document.getElementById('robot-pto-speed').value=values.ptoSpeed;
  document.getElementById('robot-pto-actual').textContent=(values.pto==='on'?values.ptoSpeed.toLocaleString('de-DE'):0)+' U/min';
  const ptoButton=document.getElementById('robot-pto-toggle');
  ptoButton.textContent=values.pto==='on'?'An':'Aus';
  ptoButton.setAttribute('aria-pressed',String(values.pto==='on'));
  ptoButton.title=values.pto==='on'?'Zapfwelle ausschalten':'Zapfwelle einschalten';
  ['hyd1','hyd2','hyd3','hyd4'].forEach(control=>{
    const value=values[control],floating=values[control+'Float'];
    const slider=document.getElementById('robot-'+control+'-slider');
    slider.value=value;slider.setAttribute('aria-valuetext',floating?'Schwimmstellung':value===0?'Neutral':(value<0?'Links ':'Rechts ')+Math.abs(value)+' Prozent');
    document.getElementById('robot-'+control+'-value').textContent=floating?'Schwimmstellung':value===0?'Neutral':(value<0?'← ':'→ ')+Math.abs(value)+' %';
    document.querySelector('[data-float="'+control+'"]').setAttribute('aria-pressed',String(floating));
  });
}
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=='roboplan-joystick'||!robotProfileId)return;
  const state=robotProfileState(robotProfileId);
  if(document.getElementById('roboterdetail').hidden||!robotManualEnabled()){state.joystick='neutral';return;}
  if(!['neutral','Vorwärts','Rückwärts','Links','Rechts'].includes(event.data.direction))return;
  state.joystick=event.data.direction;
  document.getElementById('robot-control-mode-label').textContent=event.data.direction==='neutral'?'Manuell · Joystick':'Manuell · '+event.data.direction;
});
window.robotProfileReady=true;
const initialRobotMatch=location.hash.match(/^#roboter-(\d+)$/);if(initialRobotMatch)renderRobotProfile(Number(initialRobotMatch[1]));

function updateRobotProfileBack(){
  const expanded=!!document.querySelector('.robot-tile.is-expanded');
  const button=document.querySelector('.robot-back');
  button.textContent=expanded?'← Zurück zur Roboterübersicht · '+document.getElementById('robot-profile-name').textContent:'← Flottenmanagement';
}
function robotProfileBack(){
  if(document.getElementById('roboterdetail').classList.contains('has-robot-maintenance')){
    const destination=robotMaintenanceReturnHash||'roboterverwaltung';
    robotMaintenanceReturnHash='roboterverwaltung';
    location.hash=destination;
    return;
  }
  if(document.getElementById('roboterdetail').classList.contains('has-robot-orders')){location.hash='roboter-'+robotProfileId;return;}
  if(document.getElementById('roboterdetail').classList.contains('has-robot-monitoring')){location.hash='roboter-'+robotProfileId;return;}
  if(document.getElementById('roboterdetail').classList.contains('has-robot-maintenance')){location.hash='roboter-'+robotProfileId;return;}
  if(document.querySelector('.robot-tile.is-expanded')){
    const toggle=document.querySelector('.robot-tile.is-expanded .robot-tile-toggle');
    closeRobotTile();toggle.focus();
  }else location.hash='roboterverwaltung';
}
// Die vorhandenen Kacheln werden vergrößert; Karten und Bedienelemente bleiben erhalten.
function closeRobotTile(){
  restoreRobotCameraControlView();
  document.querySelectorAll('.robot-tile').forEach(tile=>{
    tile.classList.remove('is-expanded');
    const button=tile.querySelector('.robot-tile-toggle');
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-label',tile.querySelector('h2').textContent+' vergrößern');
    button.textContent='⛶';
  });
  document.querySelector('.robot-dashboard-grid').classList.remove('has-expanded-tile','manual-control-view');
  updateRobotProfileBack();
  const back=document.querySelector('#roboterdetail .robot-dashboard-toolbar .robot-back');
  if(back)back.textContent='\u2190 Flottenmanagement';
  window.dispatchEvent(new Event('resize'));
}
function restoreRobotCameraControlView(){
  const detail=document.getElementById('roboterdetail');if(!detail?.classList.contains('has-robot-camera-control'))return;
  const stop=document.getElementById('robot-action-stop-header'),headerRow=detail.querySelector('.robot-header-row');
  if(stop&&headerRow){stop.classList.remove('robot-camera-overlay-stop');headerRow.append(stop);}
  const implementsPanel=detail.querySelector('.camera-implement-overlay'),controls=implementsPanel?.querySelector('.robot-implement-controls'),controlPanel=detail.querySelector('[data-tile="control"]');
  if(controls&&controlPanel){controls.hidden=true;controlPanel.append(controls);}
  implementsPanel?.remove();
  detail.querySelector('.camera-implements-toggle')?.remove();
  detail.querySelector('.camera-control-overlays')?.remove();
  detail.classList.remove('has-robot-camera-control');
}
function enterRobotCameraControlView(){
  const detail=document.getElementById('roboterdetail'),tile=detail?.querySelector('[data-tile="camera"]'),stop=document.getElementById('robot-action-stop-header');
  if(!detail||!tile)return;
  detail.classList.add('has-robot-camera-control');
  if(stop){stop.classList.add('robot-camera-overlay-stop');tile.append(stop);}
  const back=detail.querySelector('.robot-dashboard-toolbar .robot-back');if(back)back.textContent='← Zurück';
  ensureCameraControlOverlays(tile);
  ensureCameraImplementOverlay(tile);
  setRobotCamera(robotProfileState(robotProfileId).camera||'front');
}
function toggleCameraImplementOverlay(event){
  event?.stopPropagation();
  const panel=document.querySelector('#roboterdetail.has-robot-camera-control .camera-implement-overlay');if(!panel)return;
  panel.classList.toggle('is-open');
}
function ensureCameraImplementOverlay(tile){
  const detail=document.getElementById('roboterdetail');if(!detail)return;
  let panel=tile.querySelector('.camera-implement-overlay');
  const controls=detail.querySelector('[data-tile="control"] .robot-implement-controls');
  if(!panel){
    panel=document.createElement('div');panel.className='camera-implement-overlay';panel.innerHTML='<div class="camera-implement-heading"><strong>Zapfwelle / Hubwerk / Hydraulik</strong><button type="button" class="camera-implement-close" onclick="toggleCameraImplementOverlay(event)" aria-label="Bedienung schließen">×</button></div>';
    tile.append(panel);
  }
  if(controls&&controls.parentElement!==panel){controls.hidden=false;panel.append(controls);}
  if(!document.documentElement.dataset.cameraImplementDismiss){
    document.documentElement.dataset.cameraImplementDismiss='true';
    document.addEventListener('pointerdown',event=>{const active=document.querySelector('#roboterdetail.has-robot-camera-control .camera-implement-overlay.is-open');if(active&&!event.target.closest('.camera-implement-overlay')&&!event.target.closest('.camera-implements-toggle'))active.classList.remove('is-open');});
  }
  if(!tile.querySelector('.camera-implements-toggle')){
    const button=document.createElement('button');button.type='button';button.className='camera-implements-toggle';button.textContent='Zapfwelle / Hubwerk / Hydraulik';button.onclick=toggleCameraImplementOverlay;tile.append(button);
  }
  updateRobotImplementControls();
}
function renderCameraTelemetry(){
  const telemetry=document.querySelector('#roboterdetail.has-robot-camera-control .camera-telemetry');if(!telemetry||!robotProfileId)return;
  const robot=data.find(item=>item.id===robotProfileId),state=robotProfileState(robotProfileId),throttle=Number(state.throttle||0),field=fields.find(item=>item.robots.includes(robotProfileId));
  const speed=Math.abs(throttle)>0?Math.max(0,Math.round(Math.abs(throttle)*0.12*10)/10):0;
  const rpm=field?Math.round(1850+Math.abs(throttle)*4):Math.round(Math.abs(throttle)*3);
  telemetry.innerHTML=`<div><span>Geschwindigkeit</span><strong>${speed.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1})} km/h</strong></div><div><span>Motordrehzahl</span><strong>${rpm.toLocaleString('de-DE')} U/min</strong></div><div><span>${fleetVehicles.find(item=>item.id===robotProfileId)?.fixed?'Akku':'Tankfüllstand'}</span><strong>${robot?.b||0} %</strong></div>`;
}
function updateCameraControlOverlayState(){
  const detail=document.getElementById('roboterdetail'),manual=!!detail?.classList.contains('has-robot-camera-control')&&robotManualEnabled();
  detail?.classList.toggle('camera-manual-active',manual);
  const gas=detail?.querySelector('.camera-throttle'),joystick=detail?.querySelector('.camera-joystick');
  if(gas)gas.setAttribute('aria-hidden',String(!manual));
  if(joystick)joystick.setAttribute('aria-hidden',String(!manual));
  renderCameraTelemetry();
}
function setCameraThrottle(value,active=false){
  if(!robotManualEnabled())return;
  const state=robotProfileState(robotProfileId);state.throttle=snapCenteredControlValue(value);
  const gas=document.querySelector('#roboterdetail.has-robot-camera-control .camera-throttle'),input=gas?.querySelector('input');
  if(input)input.value=state.throttle;
  gas?.classList.toggle('is-touched',active||state.throttle!==0);
  renderCameraTelemetry();
}
function resetCameraThrottle(){
  const gas=document.querySelector('#roboterdetail.has-robot-camera-control .camera-throttle');gas?.classList.remove('is-touched');
}
function setCameraJoystick(event,active=true){
  if(!robotManualEnabled())return;
  const pad=event.currentTarget,rect=pad.getBoundingClientRect(),radius=Math.max(1,Math.min(rect.width,rect.height)/2-18),x=Math.max(-1,Math.min(1,(event.clientX-(rect.left+rect.width/2))/radius)),y=Math.max(-1,Math.min(1,(event.clientY-(rect.top+rect.height/2))/radius));
  const knob=pad.querySelector('.camera-joystick-knob');if(knob)knob.style.transform=`translate(${x*radius}px,${y*radius}px)`;
  const state=robotProfileState(robotProfileId);state.joystick=Math.abs(x)>.25?(x<0?'Links':'Rechts'):Math.abs(y)>.25?(y<0?'Vorwärts':'Rückwärts'):'neutral';pad.classList.toggle('is-touched',active);if(active)pad.setPointerCapture?.(event.pointerId);
}
function resetCameraJoystick(){
  const pad=document.querySelector('#roboterdetail.has-robot-camera-control .camera-joystick');if(!pad)return;const knob=pad.querySelector('.camera-joystick-knob');if(knob)knob.style.transform='translate(0,0)';pad.classList.remove('is-touched');if(robotProfileId)robotProfileState(robotProfileId).joystick='neutral';
}
function ensureCameraControlOverlays(tile){
  if(tile.querySelector('.camera-control-overlays')){updateCameraControlOverlayState();return;}
  const overlays=document.createElement('div');overlays.className='camera-control-overlays';overlays.innerHTML='<div class="camera-throttle" aria-label="Fahrpedal" aria-hidden="true"><span>+</span><span class="camera-throttle-scale"><i></i><b>0</b><i></i></span><input type="range" min="-100" max="100" value="0" step="1" aria-label="Fahrpedal vorwärts und rückwärts"><span>−</span></div><div class="camera-joystick" aria-label="Joystick" aria-hidden="true"><span class="camera-joystick-ring"></span><span class="camera-joystick-knob"></span></div><div class="camera-telemetry" aria-label="Robotertelemetrie"></div>';
  tile.append(overlays);
  const gas=overlays.querySelector('.camera-throttle'),input=gas.querySelector('input');input.addEventListener('pointerdown',()=>gas.classList.add('is-touched'));input.addEventListener('input',event=>setCameraThrottle(event.target.value,true));input.addEventListener('pointerup',resetCameraThrottle);input.addEventListener('change',resetCameraThrottle);input.addEventListener('blur',resetCameraThrottle);
  const joystick=overlays.querySelector('.camera-joystick');joystick.addEventListener('pointerdown',event=>setCameraJoystick(event,true));joystick.addEventListener('pointermove',event=>{if(joystick.hasPointerCapture?.(event.pointerId))setCameraJoystick(event,true)});joystick.addEventListener('pointerup',resetCameraJoystick);joystick.addEventListener('pointercancel',resetCameraJoystick);
  updateCameraControlOverlayState();
}
function toggleRobotTile(key){
  if(key==='location'&&robotProfileId){location.hash='roboter-plan-'+robotProfileId;return;}
  if(key==='machine'&&robotProfileId){location.hash='roboter-monitoring-'+robotProfileId;return;}
  if(key==='control'&&robotProfileId){location.hash='roboter-maintenance-'+robotProfileId;return;}
  const tile=document.querySelector('[data-tile="'+key+'"]'),expanded=tile.classList.contains('is-expanded');
  closeRobotTile();
  if(!expanded){
    tile.classList.add('is-expanded');
    document.querySelector('.robot-dashboard-grid').classList.add('has-expanded-tile');
    if(key==='control')document.querySelector('.robot-dashboard-grid').classList.add('manual-control-view');
    if(key==='camera')enterRobotCameraControlView();
    updateRobotProfileBack();
    const button=tile.querySelector('.robot-tile-toggle');
    button.setAttribute('aria-expanded','true');button.setAttribute('aria-label','Verkleinern');button.textContent='↙';button.focus();
    window.dispatchEvent(new Event('resize'));
  }
}
document.querySelectorAll('.robot-tile').forEach(tile=>tile.addEventListener('click',event=>{
  if(event.target.closest('button,input,select,a,.map-viewport'))return;
  if(!tile.classList.contains('is-expanded'))toggleRobotTile(tile.dataset.tile);
}));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    const active=document.querySelector('.robot-tile.is-expanded .robot-tile-toggle');
    if(active){closeRobotTile();active.focus();}
  }
});
function robotSurroundPreview(vehicle,atFarm){
  const spokes=Array.from({length:20},(_,i)=>`<path d="M180 180L${180+Math.cos(i*Math.PI/10)*240} ${180+Math.sin(i*Math.PI/10)*240}" stroke="#94a37a" stroke-width="9"/>`).join('');
  return `<svg viewBox="0 0 360 360" role="img" aria-label="Illustrative 360 Grad Rundumsicht von ${vehicle.name}"><rect width="360" height="360" fill="${atFarm?'#c3c9ba':'#b9c49e'}"/>${atFarm?'<path d="M0 110H360V250H0Z" fill="#d4d8cb"/><rect x="20" y="20" width="100" height="65" rx="4" fill="#869981"/><rect x="240" y="285" width="100" height="65" rx="4" fill="#869981"/>':spokes}<circle cx="180" cy="180" r="128" fill="none" stroke="#fff" stroke-dasharray="4 7" opacity=".65"/><path d="M180 180L120 55Q180 25 240 55Z" fill="#f7faf1" opacity=".4"/><rect x="156" y="142" width="48" height="76" rx="13" fill="#627d68" stroke="white" stroke-width="3"/><path d="M169 160L180 150L191 160" fill="none" stroke="white" stroke-width="3"/><g fill="#345442" font-size="13" font-family="sans-serif" text-anchor="middle"><text x="180" y="30">VORNE</text><text x="180" y="341">HINTEN</text><text x="35" y="184">L</text><text x="325" y="184">R</text></g></svg><span class="robot-camera-badge">360°</span>`;
}

function setRobotCamera(direction){
  if(!robotProfileId||!['front','left','rear','right','360'].includes(direction))return;
  const vehicle=fleetVehicles.find(r=>r.id===robotProfileId);
  robotProfileState(robotProfileId).camera=direction;
  const atFarm=!fields.some(field=>field.robots.includes(robotProfileId));
  const cameraView=document.getElementById('robot-camera-view'),surround=document.getElementById('robot-camera-360'),main=cameraView?.parentElement,monitoring=document.getElementById('roboterdetail')?.classList.contains('has-robot-monitoring');
  const switcher=main?.querySelector('.robot-camera-switch')||main?.parentElement?.querySelector('.robot-camera-switch');
  const pair=main?.parentElement;
  if(direction==='360'){
    main.hidden=true;cameraView.hidden=true;surround.hidden=false;
    if(switcher&&pair&&switcher.parentElement!==pair)pair.append(switcher);
  }else{
    if(switcher&&main&&switcher.parentElement!==main)main.append(switcher);
    main.hidden=false;cameraView.hidden=false;surround.hidden=true;cameraView.innerHTML=robotCameraPreview(vehicle,atFarm,direction);
  }
  document.querySelectorAll('[data-camera]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.camera===direction)));
}

window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=='roboplan-case-action')return;
  if(event.data.action==='stop'&&(document.getElementById('roboterdetail').hidden||!robotManualEnabled()))return;
  if(['resume','pause','stop'].includes(event.data.action))setRobotDemoAction(event.data.action);
});

function openOverviewWeather(){location.hash='wetter';}
function renderOverviewWeather(){
  document.getElementById('weather-page-title').textContent=document.getElementById('overview-weather-title').textContent.trim();
  document.getElementById('weather-page-location').textContent=document.getElementById('overview-weather-location').textContent.trim();
  renderWeatherRadar();
  const days=[['Heute','☀','18°','10°','15 %'],['Morgen','⛅','17°','9°','25 %'],['Fr','☁','15°','8°','40 %'],['Sa','☂','14°','8°','70 %'],['So','⛅','16°','7°','30 %'],['Mo','☀','18°','8°','10 %'],['Di','☀','19°','9°','10 %']];
  document.getElementById('weather-view-days').innerHTML=days.map(([day,icon,high,low,rain])=>`<div><strong>${day}</strong><span>${icon}</span><b>${high}</b><span>${low}</span><small>${rain} Regenrisiko</small></div>`).join('');
}
function setWeatherView(view){
  if(!['hours','days','radar'].includes(view))return;
  ['hours','days','radar'].forEach(key=>document.getElementById('weather-view-'+key).hidden=key!==view);
  document.querySelectorAll('[data-weather-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.weatherView===view)));
}

function renderWeatherRadar(){
  const {type,id}=overviewWeatherSelection,robot=type==='robot'?data.find(item=>item.id===id):null,field=type==='field'?fields.find(item=>item.id===id):null;
  const x=robot?robot.x*10.4:field?field.x:175,y=robot?robot.y*9:field?field.y:810;
  const rain=`<g aria-hidden="true" pointer-events="none"><path d="M620 55Q800-30 1035 100L1080 470Q925 590 790 430T620 55Z" fill="#77b5de" opacity=".4"/><path d="M770 65Q960 15 1035 150L1040 370Q915 470 815 325T770 65Z" fill="#438ed1" opacity=".45"/><ellipse cx="950" cy="215" rx="66" ry="110" fill="#5266b9" opacity=".45"/><path d="M45 490Q175 420 290 530T350 780Q220 860 90 735T45 490Z" fill="#8ccbdc" opacity=".32"/></g>`;
  const focus=field?`<path d="${field.path}" fill="#f3edc6" fill-opacity=".16" stroke="#fff" stroke-width="8" pointer-events="none"/>`:''; 
  const label=robot?robotShortName(robot.id):field?field.name:'Hof Grünpark';
  const marker=robot?robotMapMarker(robot.id,x,y)+`<text x="${x}" y="${y+48}" text-anchor="middle" fill="#244a38" stroke="white" stroke-width="4" paint-order="stroke" font-family="sans-serif" font-size="19" font-weight="600">${label}</text>`:field?`<g pointer-events="none"><path d="M${x} ${y-17}l15 18-15 18L${x-15} ${y+1}Z" fill="#29765e" stroke="white" stroke-width="4"/><text x="${x}" y="${y+7}" text-anchor="middle" fill="white" font-family="sans-serif" font-size="14" font-weight="800">F</text><text x="${x}" y="${y+48}" text-anchor="middle" fill="#244a38" stroke="white" stroke-width="4" paint-order="stroke" font-family="sans-serif" font-size="19" font-weight="600">${label}</text></g>`:`<g pointer-events="none"><circle cx="${x}" cy="${y}" r="17" fill="#27785b" stroke="white" stroke-width="4"/><text x="${x}" y="${y+5}" text-anchor="middle" fill="white" font-size="14" font-family="sans-serif" font-weight="700">H</text><text x="${x}" y="${y+48}" text-anchor="middle" fill="#244a38" stroke="white" stroke-width="4" paint-order="stroke" font-family="sans-serif" font-size="19" font-weight="600">${label}</text></g>`;
  document.getElementById('weather-radar-map').innerHTML=landscape('weather-radar')
    .replace('preserveAspectRatio="none"','preserveAspectRatio="xMidYMid meet"')
    .replace('Hofkarte mit acht benannten Feldern, Straßen, Teich und Hof','Regenradar über unserer Hof- und Feldkarte')
    .replace('</svg>',rain+focus+marker+'</svg>');
}

function renderRobotFaultMemory(){
  const robot=data.find(item=>item.id===robotProfileId),button=document.getElementById('robot-fault-memory');
  if(!robot||!button)return;
  if(typeof robotMaintenanceRecords==='undefined'||typeof robotIssueHistory==='undefined'){const alert=robot.alert;button.className='robot-fault-memory '+(alert?'fault-memory-'+alert.severity:'fault-memory-ok');button.innerHTML=`<strong>${alert?alert.message:'✓ Roboter ohne aktive Meldungen'}</strong>`;return;}
  if(!robotMaintenanceRecords[robotProfileId])robotMaintenanceRecords[robotProfileId]={issues:robotIssueSeed(robotProfileId),history:[]};
  const issues=robotMaintenanceRecords[robotProfileId].issues.filter(robotIssueIsCurrent);
  const replacement=document.createElement('div');replacement.id='robot-fault-memory';replacement.className='robot-fault-memory '+(issues.some(issue=>issue.severity==='error')?'fault-memory-error':issues.length?'fault-memory-warning':'fault-memory-ok');replacement.setAttribute('aria-label','Fehlerspeicher dieses Roboters');replacement.innerHTML=`<div class="robot-fault-memory-list">${issues.length?issues.map(issue=>robotIssueCardMarkup(issue,true)).join(''):'<div class="fault-memory-empty">✓ Keine aktiven Meldungen</div>'}</div>`;
  if(issues.some(issue=>robotIssueDisplaySeverity(issue)==='warning')){replacement.classList.remove('fault-memory-error');replacement.classList.add('fault-memory-warning');}
  button.replaceWith(replacement);
}
function openFaultOverview(){
  document.getElementById('fehler').dataset.originRobot=robotProfileId||'';
  location.hash='fehler';
}
function closeFaultOverview(){
  const id=Number(document.getElementById('fehler').dataset.originRobot);
  location.hash=id?'roboter-'+id:'roboterverwaltung';
}
function renderFaultOverview(){
  const id=Number(document.getElementById('fehler').dataset.originRobot),origin=data.find(robot=>robot.id===id);
  document.getElementById('fault-back').textContent=origin?'← Zurück zur Roboterübersicht · '+robotDisplayName(id):'← Flottenmanagement';
  document.getElementById('fault-page-subtitle').innerHTML=origin?`${robotVehicleSvg(id)}<span>${robotDisplayName(id)}</span>`:'Kein Roboter ausgewählt';
  const robots=data.filter(robot=>robot.id===id&&robot.alert);
  const errors=robots.filter(robot=>robot.alert.severity==='error').length,warnings=robots.length-errors;
  document.getElementById('fault-page-counts').innerHTML=`<span class="fleet-alert-error"><i aria-hidden="true"></i>${errors} Fehler</span><span class="fleet-alert-warning"><i aria-hidden="true"></i>${warnings} Warnung${warnings===1?'':'en'}</span>`;
  document.getElementById('fault-list').innerHTML=robots.length?robots.map(robot=>{
    const error=robot.alert.severity==='error';
    return `<article class="panel fault-entry fault-entry-${robot.alert.severity}"><div class="fault-entry-top"><span>${error?'⛔ Fehler':'⚠ Warnung'} · Aktiv</span><span>MW–00${robot.id}</span></div><h2>${robot.alert.message}</h2><p class="fault-robot-identity">${robotVehicleSvg(robot.id)}<span>${robotDisplayName(robot.id)} · ${robot.area}</span></p><dl><div><dt>Bereich</dt><dd>${error?'Fahrantrieb':'Sämaschine · Saatgutbehälter'}</dd></div><div><dt>Details</dt><dd>${error?'Kein Vortrieb. Roboter benötigt Unterstützung.':'Saatgutfüllstand 8 % · 48 kg verbleibend.'}</dd></div></dl><a href="#roboter-maintenance-${robot.id}" onclick="pendingRobotIssueOpen={robotId:${robot.id},name:'${escapeHtml(robot.alert.message)}'}">Roboter öffnen ↗</a></article>`;
  }).join(''):(origin?'<div class="panel fault-empty">✓ Keine aktiven Meldungen für diesen Roboter.</div>':'<div class="panel fault-empty">Bitte einen Roboter öffnen, um seinen Fehlerspeicher anzuzeigen.</div>');
}

// Die Betriebsauswahl ändert ausschließlich den angezeigten Namen.
function populateTaskCustomerSelects(){
  ['planner-customer','task-customer'].forEach(id=>{
    const select=document.getElementById(id);
    select.replaceChildren(...customerNames.map(name=>new Option(name,name)));
    select.value='Hof Grünpark';
  });
}
populateTaskCustomerSelects();
function openCustomerPicker(){
  setInlineSearch('customer-search',false);
  document.getElementById('customer-picker').showModal();
  document.getElementById('customer-search-toggle').focus();
}
function renderCustomerPicker(){
  const query=document.getElementById('customer-search').value.trim().toLocaleLowerCase('de');
  const names=customerNames.filter(name=>name.toLocaleLowerCase('de').includes(query));
  const selected=document.getElementById('field-customer-name').textContent;
  const groups=new Map();
  names.forEach(name=>{const initial=name[0].toLocaleUpperCase('de');if(!groups.has(initial))groups.set(initial,[]);groups.get(initial).push(name);});
  document.getElementById('customer-picker-list').innerHTML=[...groups].map(([letter,items])=>`<section class="customer-letter-group"><h3>${letter}</h3><div>${items.map(name=>`<button type="button" data-customer-name="${name}" aria-pressed="${name===selected}">${name}</button>`).join('')}</div></section>`).join('');
  document.getElementById('customer-picker-empty').hidden=names.length>0;
}
document.getElementById('customer-picker-list').addEventListener('click',event=>{
  const button=event.target.closest('[data-customer-name]');if(!button)return;
  document.getElementById('field-customer-name').textContent=button.dataset.customerName;
  document.getElementById('customer-picker').close();
});
document.getElementById('customer-picker').addEventListener('click',event=>{
  if(event.target!==event.currentTarget)return;
  const box=event.currentTarget.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)event.currentTarget.close();
});

function openRobotPlan(){if(robotProfileId)location.hash='roboter-plan-'+robotProfileId;}
function renderRobotPlan(id,selectedField=null){
  const robot=fleetVehicles.find(item=>item.id===id),state=data.find(item=>item.id===id);
  if(!robot){document.getElementById('robot-plan-name').textContent='Roboter nicht gefunden';return;}
  const current=fields.find(field=>field.robots.includes(id));
  const assigned=dispatchTasks.filter(task=>task.robot===id);
  const activeTask=current?assigned.find(task=>task.field===current.id&&task.operation===current.task):null;
  const upcoming=assigned.filter(task=>task.id!==activeTask?.id);
  const parts=[],tasks=[];
  const now=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).split(':');
  let cursor=Number(now[0])*60+Number(now[1]),previous=current?.id||null,previousDepth=null,equipment=robot.fixed?'integrated-'+robot.id:fleetMountedImplements[robot.id]||null;
  const add=(kind,duration,label,task,route=null)=>{parts.push({kind,duration,label,task,route,start:cursor});cursor+=duration;};
  if(current){
    const task=activeTask||{id:1000+id,field:current.id,operation:current.task,robot:id};
    tasks.push(task);add('work',Math.max(10,Math.round(dispatchDuration(task)*(100-state.p)/100)),current.task+' · '+current.name,task);
  }
  upcoming.forEach(task=>{
    const tool=dispatchTaskEquipmentKey(task);
    if(equipment!==tool){
      if(previous){const road=roadRoute(null,previous);add('drive',road.minutes,'Zum Hof · Gerätewechsel',task,{...road,points:[...road.points].reverse()});previous=null;}
      add('setup',30,dispatchTaskToolName(task)+' anbauen',task);equipment=tool;previousDepth=null;
    }else if(task.operation.startsWith('Grubbern')&&previousDepth!==null&&previousDepth!==task.depth){add('setup',10,'Arbeitstiefe einstellen',task);}
    const road=roadRoute(previous,task.field);if(road.minutes)add('drive',road.minutes,'Fahrt · '+fields.find(field=>field.id===task.field).name,task,road);
    add('work',dispatchDuration(task),task.operation+' · '+fields.find(field=>field.id===task.field).name,task);
    tasks.push(task);previous=task.field;previousDepth=task.operation.startsWith('Grubbern')?task.depth??null:null;
  });
  document.getElementById('robot-plan-name').textContent=robot.name;
  document.getElementById('robot-plan-icon').innerHTML=robotVehicleSvg(id);
  document.getElementById('robot-plan-back').onclick=()=>location.hash='roboter-'+id;
  document.getElementById('robot-plan-caption').textContent=(current?'Aktueller Auftrag und nächste Schritte':'Nächste zugewiesene Aufträge')+' · '+upcoming.length+' weitere Aufträge';
  document.getElementById('robot-plan-caption').textContent+=planAccepted?' · Plan übernommen · An Roboter übertragen':' · Planentwurf';
  const alert=document.getElementById('robot-plan-alert');alert.hidden=!state.alert;
  if(state.alert){alert.className='robot-plan-notice robot-plan-notice-'+state.alert.severity;alert.textContent=(state.alert.severity==='error'?'⛔ ':'⚠ ')+state.alert.message+(state.alert.severity==='error'?' · Zeitplan wartet auf Störungsbehebung':'');}
  const paused=state.alert?.severity==='error'||robotProfileState(id).action!=='running';
  document.getElementById('robot-plan-timeline').innerHTML=parts.length?parts.map((part,index)=>{
    const active=part.task.field===selectedField;
    return `<button class="robot-plan-step step-${part.kind} ${active?'selected':''}" style="--step-size:${Math.max(150,Math.min(310,part.duration*1.4))}px" onclick="renderRobotPlan(${id},${part.task.field})" aria-pressed="${active}"><span>${index===0&&current?(paused?'Pausiert':'Aktuell'):minuteClock(part.start)+'–'+minuteClock(part.start+part.duration)}</span><strong>${part.kind==='drive'?'↗ ':part.kind==='setup'?'⚒ ':'▰ '}${part.label}</strong><small>${durationLabel(part.duration)}${index===0&&current?' Restzeit':''}</small></button>`;
  }).join('')+(upcoming.length===0?'<span class="robot-plan-end">Keine weiteren Aufträge zugewiesen</span>':''):'<div class="robot-plan-empty">Keine Aufträge zugewiesen. In der Disposition können Aufgaben zugeordnet werden.</div>';
  const roads=parts.filter(part=>part.route).map(part=>`<polyline points="${part.route.points.map(point=>point.join(',')).join(' ')}" fill="none" stroke="white" stroke-width="13"/><polyline points="${part.route.points.map(point=>point.join(',')).join(' ')}" fill="none" stroke="#427fad" stroke-width="7" stroke-dasharray="13 9"/>`).join('');
  const tracks=tasks.map(dispatchFieldTracks).join('');
  const selected=fields.find(field=>field.id===selectedField);
  const highlight=selected?`<path d="${selected.path}" fill="#e7b65b" fill-opacity=".2" stroke="#c48a30" stroke-width="7"/>`:'';
  const marker=robotMapMarker(id,state.x*10.4,state.y*9);
  const map=document.getElementById('robot-plan-map');
  const mapScene=map.querySelector('.map-scene')||map,satellite=current&&(!selectedField||selectedField===current.id);
  if(satellite){
    const {bounds}=fieldTrackLayout(current),pad=Math.max(bounds.width,bounds.height)*.17;
    map.dataset.aspect=(bounds.width+pad*2)/(bounds.height+pad*2);
    mapScene.innerHTML=robotFieldSatelliteMap(current,id,state.p,`robot-plan-${id}`);
    document.getElementById('robot-plan-map-title').textContent=current.name+' · '+state.p+' % bearbeitet';
  }else{
    map.dataset.aspect=1040/900;
    mapScene.innerHTML=landscape('robot-plan').replace('</svg>',roads+tracks+highlight+marker+'</svg>');
    document.getElementById('robot-plan-map-title').textContent=selected?selected.name:'Aufträge und Fahrwege';
  }
  if(!map.classList.contains('map-viewport'))enableMap(map);else map.querySelector('.map-controls').children[2].click();
}
const robotOrdersDefaultFilters=()=>({period:'current',status:'all',work:[],field:[],from:'',to:''});
let robotOrdersRobotId=null,robotOrdersFilters=robotOrdersDefaultFilters(),robotOrdersDraft=robotOrdersDefaultFilters(),robotOrdersFilterApplied=false;
function robotOrdersForRobot(){
  const tasks=allStorageTasks().filter(task=>task.robot===robotOrdersRobotId);
  const field=fields.find(item=>item.robots.includes(robotOrdersRobotId));
  if(field&&field.task&&!tasks.some(task=>task.field===field.id&&task.operation===field.task))tasks.unshift({id:-robotOrdersRobotId,field:field.id,operation:field.task,name:`${field.name} - ${field.task}`,customer:'Hof Grünpark',createdOn:currentBerlinDate(),harvestYear:2026,crop:field.crop,robot:robotOrdersRobotId,robotCurrent:true});
  return tasks;
}
function robotOrdersFilterActive(){const f=robotOrdersFilters;return f.period!=='current'||f.status!=='all'||f.work.length>0||f.field.length>0||f.from||f.to;}
function robotOrdersStatus(task){return isPastStorageTask(task)?'past':task.robotCurrent?'current':task.robot?'planned':'open';}
function openRobotOrderDetails(id){
  if(id<0){const robotId=-id,field=fields.find(item=>item.robots.includes(robotId));if(!field)return;const task={id:1000+robotId,field:field.id,operation:field.task,name:`${field.name} - ${field.task}`,customer:'Hof Grünpark',createdOn:currentBerlinDate(),harvestYear:2026,crop:field.crop,robot:robotId};if(!allStorageTasks().some(item=>item.id===task.id))dispatchTasks.push(task);id=task.id;}
  openTaskOverview(id);
}
function renderRobotOrdersMap(){
  const robot=data.find(item=>item.id===robotOrdersRobotId),field=fields.find(item=>item.robots.includes(robotOrdersRobotId)),map=document.getElementById('robot-orders-map');
  if(!robot||!map)return;
  let svg=landscape('robot-orders'),aspect=1040/900;
  if(field){svg=robotContextMap(field,robotOrdersRobotId,robot.p,`robot-orders-${robotOrdersRobotId}`);const box=robotMapZoomBox(robot);svg=svg.replace('viewBox="0 0 1040 900"',`viewBox="${box.join(' ')}"`);aspect=box[2]/box[3];document.getElementById('robot-orders-map-title').textContent=field.name;}
  else{const box=robotMapZoomBox(robot);svg=svg.replace('viewBox="0 0 1040 900"',`viewBox="${box.join(' ')}"`).replace('</svg>',robotMapMarker(robotOrdersRobotId,robot.x*10.4,robot.y*9,false,.75)+'</svg>');document.getElementById('robot-orders-map-title').textContent='Hof Grünpark';aspect=box[2]/box[3];}
  map.dataset.aspect=aspect;(map.querySelector('.map-scene')||map).innerHTML=svg;if(!map.classList.contains('map-viewport'))enableMap(map);else map.querySelector('.map-controls').children[2].click();
}
function renderRobotOrders(){
  const list=document.getElementById('robot-orders-list');if(!list||!robotOrdersRobotId)return;
  const f=robotOrdersFilters,query=(document.getElementById('robot-orders-search')?.value||'').trim().toLocaleLowerCase('de');
  const tasks=robotOrdersForRobot().filter(task=>{const past=isPastStorageTask(task),date=taskStorageFilterDate(task),name=`${taskDisplayName(task)} ${task.operation} ${fields.find(field=>field.id===task.field)?.name||''} ${task.crop||''}`.toLocaleLowerCase('de');if(f.period==='current'&&past||f.period==='past'&&!past)return false;if(f.status!=='all'&&robotOrdersStatus(task)!==f.status)return false;if(f.work.length&&!f.work.includes(task.operation))return false;if(f.field.length&&!f.field.includes(String(task.field)))return false;if(f.from&&(!date||date<f.from)||f.to&&(!date||date>f.to))return false;return !query||name.includes(query);}).sort((a,b)=>(taskStorageFilterDate(b)||'').localeCompare(taskStorageFilterDate(a)||'')||taskDisplayName(a).localeCompare(taskDisplayName(b),'de'));
  document.getElementById('robot-orders-count').textContent=`${tasks.length} ${tasks.length===1?'Auftrag':'Aufträge'}`;
  list.innerHTML=tasks.length?tasks.map(task=>{const field=fields.find(item=>item.id===task.field),date=taskStorageFilterDate(task)||task.createdOn||dispatchDate,status=robotOrdersStatus(task),detail=[task.operation,task.crop||field?.crop||field?.name].filter(Boolean).map(escapeHtml).join(' · ');return `<article class="robot-order-row"><time datetime="${date}">${formatStorageDate(date)}</time><div class="robot-order-copy"><strong>${escapeHtml(taskDisplayName(task))}</strong><span>${detail}</span></div><span class="robot-order-status robot-order-status-${status}">${status==='past'?'Vergangen':status==='current'?'Aktuell':status==='planned'?'Geplant':'Offen'}</span><button type="button" class="robot-order-details" onclick="openRobotOrderDetails(${task.id})">Details</button></article>`;}).join(''):'<p class="robot-orders-empty">Keine Aufträge für die gewählten Filter gefunden.</p>';
  const active=robotOrdersFilterActive();robotOrdersFilterApplied=active;const trigger=document.getElementById('robot-orders-filter-trigger');if(trigger){trigger.classList.toggle('is-active',active);trigger.setAttribute('aria-pressed',String(active));trigger.setAttribute('aria-label',active?'Filter zurücksetzen':'Aufträge filtern');trigger.title=active?'Filter zurücksetzen':'Aufträge filtern';}
}
function renderRobotOrdersFilterDialog(){
  const tasks=robotOrdersForRobot(),work=[...new Set(tasks.map(task=>task.operation))].sort((a,b)=>a.localeCompare(b,'de')),fieldsForRobot=[...new Set(tasks.map(task=>String(task.field)))].map(id=>fields.find(field=>String(field.id)===id)).filter(Boolean);
  const f=robotOrdersDraft,options=(items,selected)=>items.map(([value,label])=>`<label class="storage-filter-choice"><input type="checkbox" data-robot-order-group="${value.startsWith('field:')?'field':'work'}" value="${escapeHtml(value.replace(/^field:/,''))}"${selected.includes(value.replace(/^field:/,''))?' checked':''}><span>${escapeHtml(label)}</span></label>`).join('');
  document.getElementById('robot-orders-filter-content').innerHTML=`<fieldset class="storage-filter-group"><legend>Zeitraum</legend><div class="storage-filter-options"><label class="storage-filter-choice"><input type="radio" name="robot-order-period" value="current"${f.period==='current'?' checked':''}> <span>Aktuelle Aufträge</span></label><label class="storage-filter-choice"><input type="radio" name="robot-order-period" value="past"${f.period==='past'?' checked':''}> <span>Vergangene Aufträge</span></label><label class="storage-filter-choice"><input type="radio" name="robot-order-period" value="all"${f.period==='all'?' checked':''}> <span>Alle Aufträge</span></label></div></fieldset><fieldset class="storage-filter-group"><legend>Status</legend><div class="storage-filter-options"><label class="storage-filter-choice"><input type="radio" name="robot-order-status" value="all"${f.status==='all'?' checked':''}> <span>Alle</span></label><label class="storage-filter-choice"><input type="radio" name="robot-order-status" value="planned"${f.status==='planned'?' checked':''}> <span>Geplant</span></label><label class="storage-filter-choice"><input type="radio" name="robot-order-status" value="open"${f.status==='open'?' checked':''}> <span>Offen</span></label></div></fieldset><fieldset class="storage-filter-group"><legend>Aufträge von – bis</legend><div class="storage-date-range"><label>Von<input id="robot-order-date-from" type="date" value="${escapeHtml(f.from)}"></label><label>Bis<input id="robot-order-date-to" type="date" value="${escapeHtml(f.to)}"></label></div></fieldset><fieldset class="storage-filter-group"><legend>Art der Arbeit</legend><div class="storage-filter-options">${options(work.map(item=>[item,item]),f.work)}</div></fieldset><fieldset class="storage-filter-group"><legend>Ackerschlag</legend><div class="storage-filter-options">${options(fieldsForRobot.map(field=>[`field:${field.id}`,field.name]),f.field)}</div></fieldset>`;
  const statusOptions=document.querySelector('#robot-orders-filter-content fieldset:nth-child(2) .storage-filter-options');if(statusOptions){const label=document.createElement('label');label.className='storage-filter-choice';label.innerHTML=`<input type="radio" name="robot-order-status" value="current"${f.status==='current'?' checked':''}> <span>Aktuell</span>`;statusOptions.prepend(label);}
  document.getElementById('robot-orders-filter-content').onchange=event=>{const control=event.target;if(control.name==='robot-order-period')f.period=control.value;if(control.name==='robot-order-status')f.status=control.value;if(control.dataset.robotOrderGroup==='work'){if(control.checked&&!f.work.includes(control.value))f.work.push(control.value);if(!control.checked)f.work=f.work.filter(value=>value!==control.value);}if(control.dataset.robotOrderGroup==='field'){if(control.checked&&!f.field.includes(control.value))f.field.push(control.value);if(!control.checked)f.field=f.field.filter(value=>value!==control.value);}if(control.id==='robot-order-date-from')f.from=control.value;if(control.id==='robot-order-date-to')f.to=control.value;};
}
function toggleRobotOrdersFilter(){if(robotOrdersFilterApplied){robotOrdersFilters=robotOrdersDefaultFilters();robotOrdersFilterApplied=false;const search=document.getElementById('robot-orders-search');if(search)search.value='';renderRobotOrders();return;}robotOrdersDraft={...robotOrdersFilters,work:[...robotOrdersFilters.work],field:[...robotOrdersFilters.field]};renderRobotOrdersFilterDialog();document.getElementById('robot-orders-filter-dialog').showModal();}
function resetRobotOrdersFilter(){robotOrdersFilters=robotOrdersDefaultFilters();robotOrdersDraft=robotOrdersDefaultFilters();robotOrdersFilterApplied=false;document.getElementById('robot-orders-filter-dialog').close();renderRobotOrders();}
function confirmRobotOrdersFilter(){const from=document.getElementById('robot-order-date-from')?.value||'',to=document.getElementById('robot-order-date-to')?.value||'';if(from&&to&&from>to){document.getElementById('robot-order-date-to').setCustomValidity('Das Enddatum muss nach dem Startdatum liegen.');document.getElementById('robot-order-date-to').reportValidity();return;}robotOrdersDraft.from=from;robotOrdersDraft.to=to;robotOrdersFilters={...robotOrdersDraft,work:[...robotOrdersDraft.work],field:[...robotOrdersDraft.field]};robotOrdersFilterApplied=robotOrdersFilterActive();document.getElementById('robot-orders-filter-dialog').close();renderRobotOrders();}
function renderRobotOrdersPage(id){
  renderRobotProfile(id);prepareRobotProfileHeader();document.getElementById('roboterdetail').classList.add('has-robot-orders');
  const workspace=document.querySelector('#roboterdetail>.robot-orders-workspace'),title=workspace?.querySelector('.robot-orders-title'),actions=workspace?.querySelector('.robot-orders-actions'),listHeading=workspace?.querySelector('.robot-orders-list-panel .robot-panel-heading');
  if(title)title.hidden=true;
  if(actions&&listHeading&&actions.parentElement!==listHeading)listHeading.append(actions);
  workspace?.querySelector('.robot-orders-search .sr-only')?.remove();
  const correctedSearch=workspace?.querySelector('#robot-orders-search');if(correctedSearch)correctedSearch.setAttribute('aria-label','\u0041uftr\u00e4ge suchen');
  const correctedProfileBack=document.querySelector('#roboterdetail .robot-dashboard-toolbar .robot-back');if(correctedProfileBack)correctedProfileBack.textContent='\u2190 Zur\u00fcck';
  const correctedBack=workspace?.querySelector('#robot-orders-back');if(correctedBack)correctedBack.textContent='\u2190 Zur\u00fcck';
  const orderSearch=workspace?.querySelector('#robot-orders-search');if(orderSearch)orderSearch.setAttribute('aria-label','AuftrÃ¤ge suchen');
  const profileBack=document.querySelector('#roboterdetail .robot-dashboard-toolbar .robot-back');if(profileBack)profileBack.textContent='ZurÃ¼ck';
  const back=workspace?.querySelector('#robot-orders-back');if(back)back.textContent='Zurück';
  const robot=fleetVehicles.find(item=>item.id===id);if(!robot)return;document.getElementById('robotereinsatz').setAttribute('aria-label','Standort und Aufträge');robotOrdersRobotId=id;robotOrdersFilters=robotOrdersDefaultFilters();robotOrdersDraft=robotOrdersDefaultFilters();robotOrdersFilterApplied=false;
  document.getElementById('robot-orders-name').textContent=robot.name;document.getElementById('robot-orders-icon').innerHTML=robotVehicleSvg(id);document.getElementById('robot-orders-back').onclick=()=>location.hash='roboter-'+id;document.getElementById('robot-orders-caption').textContent='Standort und Aufträge';const search=document.getElementById('robot-orders-search');if(search)search.value='';renderRobotOrdersMap();renderRobotOrders();
}
function openRobotOrdersInDispatch(){
  if(!robotOrdersRobotId)return;
  storagePeriodFilter='current';storageStatusFilter='all';storageSort='deadline';storageHarvestYearFilter='all';storageDateFrom='';storageDateTo='';storageWorkFilters=[];storageRobotFilters=[String(robotOrdersRobotId)];storageFieldFilters=[];storageCustomerFilters=[];storageFilterDialogApplied=true;syncStorageFilterTrigger();renderDispatch();location.hash='arbeitsspeicher';
}
function ensureRobotMonitoringWorkspace(){
  const detail=document.getElementById('roboterdetail'),grid=detail?.querySelector('.robot-dashboard-grid');if(!detail||!grid)return null;
  let workspace=detail.querySelector('.robot-monitoring-workspace');
  if(!workspace){
    workspace=document.createElement('div');workspace.className='robot-monitoring-workspace';workspace.setAttribute('aria-label','Monitoring und Maschinendaten');
    const layout=document.createElement('div');layout.className='robot-monitoring-layout';workspace.append(layout);grid.after(workspace);
    const camera=grid.querySelector('[data-tile="camera"]'),machine=grid.querySelector('[data-tile="machine"]');
    camera?.classList.add('robot-monitoring-camera-panel');machine?.classList.add('robot-monitoring-machine-panel');
    if(camera)layout.append(camera);if(machine)layout.append(machine);
  }
  const camera=workspace.querySelector('.robot-monitoring-camera-panel'),machine=workspace.querySelector('.robot-monitoring-machine-panel');
  if(camera){
    camera.querySelector('.robot-panel-heading h2').textContent='Kameraansicht';
    camera.querySelector('.robot-tile-toggle').hidden=true;
    const cameraControls=camera.querySelector('.robot-camera-controls');if(cameraControls)cameraControls.hidden=true;
    const switcher=camera.querySelector('.robot-camera-switch');
    const pair=camera.querySelector('.robot-camera-pair'),main=camera.querySelector('.robot-camera-main'),surround=camera.querySelector('#robot-camera-360');
    if(pair&&main&&switcher&&switcher.parentElement!==pair)pair.append(switcher);
    if(pair&&surround&&surround.parentElement!==pair)pair.append(surround);
    if(switcher&&!switcher.querySelector('[data-camera="360"]')){const button=document.createElement('button');button.type='button';button.dataset.camera='360';button.setAttribute('aria-pressed','false');button.textContent='360°-Ansicht';button.onclick=()=>setRobotCamera('360');switcher.append(button);}
  }
  const surroundButton=workspace?.querySelector('.robot-camera-switch [data-camera="360"]');if(surroundButton)surroundButton.textContent='360\u00b0-Ansicht';
  if(machine){machine.querySelector('.robot-panel-heading h2').textContent='Monitoring und Maschinendaten';machine.querySelector('.robot-tile-toggle').hidden=true;}
  return workspace;
}
function renderRobotMonitoringPage(id){
  renderRobotProfile(id);prepareRobotProfileHeader();const detail=document.getElementById('roboterdetail');detail.classList.add('has-robot-monitoring');
  const workspace=ensureRobotMonitoringWorkspace();setRobotCamera(robotProfileState(id).camera||'front');const back=detail.querySelector('.robot-dashboard-toolbar .robot-back');if(back)back.textContent='\u2190 Zur\u00fcck';
  const robot=fleetVehicles.find(item=>item.id===id);if(!robot||!workspace)return;const camera=workspace.querySelector('#robot-camera-360');if(camera)camera.hidden=robotProfileState(id).camera!=='360';
}
const robotMaintenanceState={robotId:null,issues:[],history:[],issueFilters:null,issueDraft:null,historyFilters:null,historyDraft:null};
var robotMaintenanceRecords={};
requestAnimationFrame(()=>{if(robotProfileId&&!document.getElementById('roboterdetail').hidden)renderRobotFaultMemory();});
var robotIssueHistory={
  1:[['Festgefahren','error','F-204','Fahrantrieb','2026-11-24T08:42','2026-11-24T09:18','Roboter blieb an einer nassen Fahrspur stehen.'],['Spurabweichung','warning','W-118','Navigation','2026-10-17T14:05','2026-10-17T14:22','Abweichung von der geplanten Fahrspur durch weichen Boden.']],
  2:[['Saatgut fast leer','warning','W-302','Saatgutbehälter','2026-11-28T11:36','2026-11-28T12:10','Saatgutvorrat lag unter dem Mindestbestand für die nächste Bahn.']],
  3:[['Kamera verschmutzt','warning','W-211','Pflanzenerkennung','2026-11-19T07:50','2026-11-19T08:03','Die Frontkamera war durch Erdreich teilweise verdeckt.']],
  4:[['Saatgut fast leer','warning','W-302','Saatgutbehälter','2026-11-21T15:12','2026-11-21T15:34','Saatgutvorrat lag unter dem Mindestbestand für die nächste Bahn.'],['Hydraulikdruck niedrig','warning','W-145','Hydrauliksystem','2026-10-08T10:20','2026-10-08T10:47','Der Hydraulikdruck lag während des Wendemanövers kurzzeitig unter dem Sollbereich.']],
  5:[['Batterietemperatur erhöht','warning','W-410','Batteriesystem','2026-11-12T13:44','2026-11-12T14:02','Die Batterietemperatur stieg bei hoher Motorlast über den Hinweiswert.']],
  6:[['Wartung fällig','info','I-010','Wartungsplan','2026-11-30T09:00','','Die turnusmäßige Inspektion ist für diesen Roboter fällig.']]
};
const robotMaintenanceHistory={1:[['2026-11-28','Inspektion Fahrantrieb','Fahrantrieb','Routineprüfung und Schmierung durchgeführt.','Erledigt'],['2026-09-14','Softwareupdate','Steuerung','Navigationssoftware auf Version 4.8 aktualisiert.','Erledigt']],2:[['2026-12-02','Anbaugerät geprüft','Hackeinheit','Werkzeugreihen und Sensorik geprüft.','Erledigt']],3:[['2026-11-30','Kamerareinigung','Pflanzenerkennung','Frontkamera gereinigt und Bildqualität kontrolliert.','Erledigt']],4:[['2026-12-02','Sämaschine kalibriert','LEMKEN Saphir 9/300','Dosierantrieb und Saatgutmengen kalibriert.','Erledigt'],['2026-11-18','Jahresinspektion','Roboter und Anbaugerät','Antriebe, Sensoren und Verschleißteile geprüft.','Erledigt']],5:[['2026-12-04','Batterietest','Batteriesystem','Kapazitätstest und Steckverbindungen geprüft.','Erledigt']],6:[['2026-12-01','Werkzeugwechsel geprüft','Hackeinheit','Werkzeugaufnahme und Sicherheitsverriegelung geprüft.','Erledigt']]};
function robotMaintenanceDefaults(){return {period:'current',status:'all',severity:'all',type:'all',from:'',to:''};}
function robotMaintenanceHistoryDefaults(){return {status:'all',type:'all',from:'',to:''};}
function robotIssueDate(issue){return issue.occurred.slice(0,10);}
function robotIssueStatusLabel(status){return status==='active'?'Aktiv':status==='acknowledged'?'Quittiert':'Gelöst';}
function robotIssueTypeClass(severity){return severity==='error'?'error':severity==='warning'?'warning':'info';}
function robotIssueIsCurrent(issue){return issue.status==='active'||issue.current===true&&issue.name==='Festgefahren'&&issue.status==='acknowledged'&&issue.actionApplied===true;}
function robotIssueDisplaySeverity(issue){return issue.current===true&&issue.name==='Festgefahren'&&issue.status==='acknowledged'&&issue.actionApplied===true?'warning':issue.severity;}
function robotIssueAcknowledgeBlockMessage(issue){if(issue.name==='Festgefahren'&&robotIssueDisplaySeverity(issue)==='warning')return 'Warnung kann nicht quittiert werden - Maßnahme wird noch umgesetzt.';if(issue.name==='Saatgut fast leer')return 'Warnung kann nicht quittiert werden, bis das Saatgut nachgefüllt wurde.';return 'Fehler kann nicht quittiert werden, bis eine Maßnahme eingeführt wurde';}
function robotIssueDetailDescription(issue){return issue.name==='Saatgut fast leer'?`${issue.description} Der aktuelle Saatgutvorrat reicht voraussichtlich noch für ca. 20 Minuten.`:issue.description;}
function robotAlertIssueDetails(alert){
  const details={
    'Festgefahren':{code:'F-204',component:'Fahrantrieb',description:'Der Roboter erkennt keinen ausreichenden Vortrieb. Die Räder drehen durch oder der Roboter steht in einer feuchten Fahrspur fest. Voraussichtlich ist der Roboter in etwa 30 Minuten wieder fahrbereit.',action:'Abschleppdienst anrufen'},
    'Hindernis erkannt':{code:'F-311',component:'Umfeldsensorik',description:'Hindernis im Fahrweg. Der Roboter hat sicher angehalten.',action:'Hindernis pr\u00fcfen und Fahrweg freigeben'},
    'Keine Verbindung':{code:'F-402',component:'Funkverbindung',description:'Seit einigen Minuten keine Daten. Angezeigt wird die letzte bekannte Position.',action:'Funkverbindung und Antenne pr\u00fcfen'},
    'Akku fast leer':{code:'W-118',component:'Energieversorgung · Akku',description:'Der Akkustand ist sehr niedrig. Eine R\u00fcckkehr zur Ladestation wird empfohlen.',action:'Roboter zur Ladestation fahren und Akku laden'},
    'Tank fast leer':{code:'W-118',component:'Kraftstoffversorgung',description:'Der Tankf\u00fcllstand ist sehr niedrig. Tanken wird empfohlen.',action:'Tank auff\u00fcllen'},
    'Saatgut fast leer':{code:'W-302',component:'S\u00e4maschine · Saatgutbeh\u00e4lter',description:'Der Saatgutvorrat liegt unter dem Mindestbestand f\u00fcr die n\u00e4chste Aufgabe.',action:'Saatgut vor der n\u00e4chsten Aufgabe nachf\u00fcllen'}
  };
  return details[alert?.message] || {code:alert?.severity==='error'?'F-000':'W-000',component:'Roboterstatus',description:'Der Roboter meldet eine St\u00f6rung oder Warnung.',action:'Meldung pr\u00fcfen'};
}
function robotIssueSeed(id){
  const entries=(robotIssueHistory[id]||[]).map((entry,index)=>({id:`${id}-h-${index}`,name:entry[0],severity:entry[1],code:entry[2],component:entry[3],occurred:entry[4],resolved:entry[5],acknowledgedAt:entry[5],description:entry[6],status:'acknowledged',actionTakenAt:entry[5],action:'Historische Maßnahme dokumentiert'}));
  entries.filter(issue=>issue.name==='Festgefahren').forEach(issue=>{issue.description=robotAlertIssueDetails({message:'Festgefahren'}).description;});
  const robot=data.find(item=>item.id===id),alert=robot?.alert;
  const emergencyAlert=alert?.emergency===true||alert?.message==='Nothalt aktiv'||alert?.message==='Not-Halt weiterhin aktiv';
  if(alert)entries.unshift({id:`${id}-active`,name:emergencyAlert?'Nothalt aktiv':alert.message,severity:emergencyAlert?'error':alert.severity==='error'?'error':'warning',code:emergencyAlert?'S-001':alert.severity==='error'?'F-204':'W-302',component:emergencyAlert?'Sicherheitssystem / Nothalt':alert.severity==='error'?'Fahrantrieb':'Saatgutbehälter',occurred:'2026-12-06T08:14',resolved:'',acknowledgedAt:'',description:emergencyAlert?'Der Roboter wurde über den Nothalt angehalten. Der Sicherheitskreis bleibt aktiv, bis der Nothalt-Schalter zurückgesetzt und der Betrieb ausdrücklich quittiert wurde.':'Der Saatgutvorrat liegt unter dem Mindestbestand für die nächste Aufgabe. Ohne Nachfüllen kann der Auftrag nicht vollständig ausgeführt werden.',status:'active',actionTakenAt:'',action:emergencyAlert?'Nothalt quittieren und Automatik neu starten':alert.severity==='error'?'Abschleppdienst anrufen':'Saatgut vor der nächsten Aufgabe nachfüllen'});
  if(alert&&entries[0]){
    entries[0].id=`${id}-${emergencyAlert?'emergency':'active'}`;
    entries[0].current=true;
    if(!emergencyAlert){
      const details=robotAlertIssueDetails(alert);
      Object.assign(entries[0],{code:details.code,component:details.component,description:details.description,action:details.action});
    }
  }
  if(alert?.message==='Saatgut fast leer'&&entries[0])entries[0].description=robotIssueDetailDescription(entries[0]);
  return entries;
}
function ensureRobotMaintenanceRecord(id){
  if(typeof robotMaintenanceRecords==='undefined'||typeof robotIssueSeed!=='function')return null;
  if(!robotMaintenanceRecords[id])robotMaintenanceRecords[id]={issues:robotIssueSeed(id),history:[]};
  return robotMaintenanceRecords[id];
}
function ensureRobotEmergencyIssue(id){
  const record=ensureRobotMaintenanceRecord(id);if(!record)return;
  const existing=record.issues.find(issue=>issue.name==='Nothalt aktiv'&&issue.status==='active');
  if(!existing){const issue=robotIssueSeed(id).find(item=>item.name==='Nothalt aktiv');if(issue)record.issues.unshift(issue);}
  if(robotMaintenanceState.robotId===id){robotMaintenanceState.issues=record.issues;renderRobotMaintenanceLists();}
}
function resolveRobotEmergencyIssue(id){
  const record=robotMaintenanceRecords[id],issue=record?.issues.find(item=>item.name==='Nothalt aktiv'&&item.status==='active');
  if(issue){issue.status='acknowledged';issue.actionApplied=true;issue.actionTakenAt=new Date().toISOString();issue.acknowledgedAt=issue.actionTakenAt;}
  if(robotMaintenanceState.robotId===id){robotMaintenanceState.issues=record?.issues||[];renderRobotMaintenanceLists();}
}
function robotMaintenanceFilterActive(filters,defaults){return Object.keys(defaults).some(key=>filters[key]!==defaults[key]);}
function robotMaintenanceMatchesIssue(issue,filters,query){
  const text=`${issue.name} ${issue.code} ${issue.component} ${issue.description}`.toLocaleLowerCase('de');
  if(query&&!text.includes(query))return false;if(filters.period==='current'&&!robotIssueIsCurrent(issue)||filters.period==='past'&&robotIssueIsCurrent(issue))return false;if(filters.status!=='all'&&issue.status!==filters.status)return false;if(filters.severity!=='all'&&issue.severity!==filters.severity&&!(issue.name==='Festgefahren'&&filters.severity==='warning'))return false;if(filters.type!=='all'&&issue.name!==filters.type)return false;if(filters.from&&robotIssueDate(issue)<filters.from||filters.to&&robotIssueDate(issue)>filters.to)return false;return true;
}
function robotIssueCardMarkup(issue,compact=false){
  const displaySeverity=robotIssueDisplaySeverity(issue),kind=displaySeverity==='error'?'Fehler':displaySeverity==='warning'?'Warnung':'Hinweis';
  const description=compact&&issue.description.length>100?issue.description.slice(0,97)+'…':issue.description;
  return `<article class="robot-maintenance-entry robot-issue-card robot-issue-${displaySeverity}${compact?' robot-issue-card-compact':''}"><div class="robot-issue-card-top"><strong>${kind} – ${robotIssueStatusLabel(issue.status)}</strong><time>${formatStorageDate(robotIssueDate(issue))} · ${issue.occurred.slice(11,16)} Uhr</time></div><h3>${escapeHtml(issue.name)}</h3><p>${escapeHtml(description)}${issue.current===true&&issue.name==='Festgefahren'&&issue.status==='acknowledged'?' Abschleppdienst ist bereits alarmiert; der Roboter wird voraussichtlich bald wieder betriebsbereit sein.':''}</p><div class="robot-issue-card-footer">${robotIssueIsCurrent(issue)?`<button type="button" class="robot-issue-acknowledge" onclick="acknowledgeRobotIssue('${issue.id}')">Quittieren</button>`:'<span></span>'}<button type="button" class="robot-issue-detail-button" onclick="openRobotIssueDetails('${issue.id}')" aria-label="Details zu ${escapeHtml(issue.name)} öffnen">→</button></div>${issue.pendingAck?`<div class="robot-issue-feedback">Fehler quittiert. Die Kachel verschwindet nach ${issue.name==='Festgefahren'||issue.actionApplied?1:2} Sekunden.</div>`:''}</article>`;
}
function robotIssueCardMarkup(issue,compact=false){
  const displaySeverity=robotIssueDisplaySeverity(issue),kind=displaySeverity==='error'?'Fehler':displaySeverity==='warning'?'Warnung':'Hinweis';
  const description=compact&&issue.description.length>100?issue.description.slice(0,97)+'…':issue.description;
  const canAcknowledge=issue.actionApplied===true;
  const action=robotIssueIsCurrent(issue)?(canAcknowledge?`<button type="button" class="robot-issue-acknowledge" onclick="acknowledgeRobotIssue('${issue.id}')">Quittieren</button>`:`<button type="button" class="robot-issue-acknowledge robot-issue-plan-action" onclick="openRobotIssueDetails('${issue.id}')">Maßnahme planen</button>`):'<span></span>';
  const blocked=issue.acknowledgeBlocked?`<div class="robot-issue-feedback robot-issue-feedback-blocked">${robotIssueAcknowledgeBlockMessage(issue)}</div>`:'';
  return `<article class="robot-maintenance-entry robot-issue-card robot-issue-${displaySeverity}${compact?' robot-issue-card-compact':''}"><div class="robot-issue-card-top"><strong>${kind} – ${robotIssueStatusLabel(issue.status)}</strong><time>${formatStorageDate(robotIssueDate(issue))} · ${issue.occurred.slice(11,16)} Uhr</time></div><h3>${escapeHtml(issue.name)}</h3><p>${escapeHtml(description)}${issue.current===true&&issue.name==='Festgefahren'&&issue.status==='acknowledged'?' Abschleppdienst ist bereits alarmiert; der Roboter wird voraussichtlich bald wieder betriebsbereit sein.':''}</p><div class="robot-issue-card-footer">${action}<button type="button" class="robot-issue-detail-button" onclick="openRobotIssueDetails('${issue.id}')" aria-label="Details zu ${escapeHtml(issue.name)} öffnen">→</button></div>${issue.pendingAck?`<div class="robot-issue-feedback">Fehler quittiert. Die Kachel verschwindet nach ${issue.name==='Festgefahren'||issue.actionApplied?1:2} Sekunden.</div>`:''}${blocked}</article>`;
}
function renderRobotMaintenancePage(id){
  renderRobotProfile(id);prepareRobotProfileHeader();const detail=document.getElementById('roboterdetail');detail.classList.add('has-robot-maintenance');
  const grid=detail.querySelector('.robot-dashboard-grid');if(!grid)return;
  if(!robotMaintenanceRecords[id])robotMaintenanceRecords[id]={issues:robotIssueSeed(id),history:(robotMaintenanceHistory[id]||[]).map((entry,index)=>({id:`${id}-m-${index}`,date:entry[0],name:entry[1],component:entry[2],description:entry[3],status:entry[4]}))};
  const record=robotMaintenanceRecords[id];if(!record.history.length)record.history=(robotMaintenanceHistory[id]||[]).map((entry,index)=>({id:`${id}-m-${index}`,date:entry[0],name:entry[1],component:entry[2],description:entry[3],status:entry[4]}));robotMaintenanceState.robotId=id;robotMaintenanceState.issues=record.issues;robotMaintenanceState.history=record.history;robotMaintenanceState.issueFilters=robotMaintenanceDefaults();robotMaintenanceState.issueDraft={...robotMaintenanceState.issueFilters};robotMaintenanceState.historyFilters=robotMaintenanceHistoryDefaults();robotMaintenanceState.historyDraft={...robotMaintenanceState.historyFilters};
  let workspace=detail.querySelector('.robot-maintenance-workspace');
  if(!workspace){workspace=document.createElement('div');workspace.className='robot-maintenance-workspace';workspace.setAttribute('aria-label','Fehlerspeicher und Wartung');workspace.innerHTML='<div class="robot-maintenance-layout"><section class="panel robot-maintenance-panel robot-maintenance-fault"><div class="robot-maintenance-toolbar"><div class="robot-panel-heading"><h2>Fehlerspeicher</h2><span class="robot-maintenance-count" data-maintenance-count="issues"></span></div><div class="robot-maintenance-actions"><label class="robot-maintenance-search"><span class="sr-only">Fehler suchen</span><input id="robot-issue-search" type="search" placeholder="Fehler suchen" oninput="renderRobotMaintenanceLists()"></label><button type="button" class="robot-maintenance-filter-trigger" data-maintenance-filter="issues" aria-label="Fehler filtern" aria-haspopup="dialog" aria-pressed="false" onclick="toggleRobotMaintenanceFilter(\'issues\')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5v5L10.5 20v-7.5Z"/></svg></button></div></div><div class="robot-maintenance-fault-list"></div><button type="button" class="robot-ack-all" onclick="acknowledgeAllRobotIssues()">Alle Meldungen quittieren</button></section><section class="panel robot-maintenance-panel robot-maintenance-history"><div class="robot-maintenance-toolbar"><div class="robot-panel-heading"><h2>Wartungshistorie</h2><span class="robot-maintenance-count" data-maintenance-count="history"></span></div><div class="robot-maintenance-actions"><label class="robot-maintenance-search"><span class="sr-only">Wartungen suchen</span><input id="robot-maintenance-search" type="search" placeholder="Wartung suchen" oninput="renderRobotMaintenanceLists()"></label><button type="button" class="robot-maintenance-filter-trigger" data-maintenance-filter="history" aria-label="Wartungen filtern" aria-haspopup="dialog" aria-pressed="false" onclick="toggleRobotMaintenanceFilter(\'history\')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5v5L10.5 20v-7.5Z"/></svg></button></div></div><div class="robot-maintenance-history-list"></div></section></div><dialog id="robot-maintenance-filter-dialog" class="robot-maintenance-dialog"><div class="robot-maintenance-dialog-heading"><h2>Fehlerspeicher filtern</h2><button type="button" onclick="this.closest(\'dialog\').close()" aria-label="Schließen">×</button></div><div id="robot-maintenance-filter-content"></div><div class="robot-maintenance-dialog-actions"><button type="button" onclick="this.closest(\'dialog\').close()">Abbrechen</button><button type="button" class="primary" onclick="confirmRobotMaintenanceFilter()">Anwenden</button></div></dialog><dialog id="robot-maintenance-detail-dialog" class="robot-maintenance-dialog"><div id="robot-maintenance-detail-content"></div></dialog></div>';grid.after(workspace);}
  const back=detail.querySelector('.robot-dashboard-toolbar .robot-back');if(back)back.textContent='\u2190 Zur\u00fcck';renderRobotMaintenanceLists();if(pendingRobotIssueOpen?.robotId===id){const issue=robotMaintenanceRecords[id]?.issues.find(item=>['active','acknowledged'].includes(item.status)&&item.name===pendingRobotIssueOpen.name);pendingRobotIssueOpen=null;if(issue)requestAnimationFrame(()=>openRobotIssueDetails(issue.id));}
}
function renderRobotMaintenanceLists(){
  const state=robotMaintenanceState,workspace=document.querySelector('#roboterdetail.has-robot-maintenance .robot-maintenance-workspace');if(!workspace||!state.robotId)return;
  document.getElementById('robot-issue-search')?.setAttribute('aria-label','Fehler suchen');document.getElementById('robot-maintenance-search')?.setAttribute('aria-label','Wartungen suchen');
  const issueQuery=(document.getElementById('robot-issue-search')?.value||'').trim().toLocaleLowerCase('de'),historyQuery=(document.getElementById('robot-maintenance-search')?.value||'').trim().toLocaleLowerCase('de');
  const issues=state.issues.filter(issue=>robotMaintenanceMatchesIssue(issue,state.issueFilters,issueQuery)).sort((a,b)=>b.occurred.localeCompare(a.occurred));
  const history=state.history.filter(item=>{const text=`${item.name} ${item.component} ${item.description}`.toLocaleLowerCase('de');return(!historyQuery||text.includes(historyQuery))&&(!state.historyFilters.type||state.historyFilters.type==='all'||item.component===state.historyFilters.type)&&(!state.historyFilters.status||state.historyFilters.status==='all'||item.status===state.historyFilters.status)&&(!state.historyFilters.from||item.date>=state.historyFilters.from)&&(!state.historyFilters.to||item.date<=state.historyFilters.to)}).sort((a,b)=>b.date.localeCompare(a.date));
  const issueList=workspace.querySelector('.robot-maintenance-fault-list');issueList.innerHTML=issues.length?issues.map(issue=>robotIssueCardMarkup(issue)).join(''):'<div class="robot-maintenance-empty">Keine Meldungen für die gewählten Filter gefunden.</div>';
  const historyList=workspace.querySelector('.robot-maintenance-history-list');historyList.innerHTML=history.length?history.map(item=>`<article class="robot-maintenance-entry robot-issue-card robot-maintenance-history-card"><div class="robot-issue-card-top"><strong>Wartung – ${escapeHtml(item.status)}</strong><time>${formatStorageDate(item.date)}</time></div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.component)} · ${escapeHtml(item.description)}</p><div class="robot-issue-card-footer"><span></span><button type="button" class="robot-maintenance-detail-button" onclick="openRobotMaintenanceDetails('${item.id}')" aria-label="Details zu ${escapeHtml(item.name)} öffnen">→</button></div></article>`).join(''):'<div class="robot-maintenance-empty">Keine Wartungen für die gewählten Filter gefunden.</div>';
  workspace.querySelector('[data-maintenance-count="issues"]').textContent=`${issues.length} ${issues.length===1?'Meldung':'Meldungen'}`;workspace.querySelector('[data-maintenance-count="history"]').textContent=`${history.length} ${history.length===1?'Eintrag':'Einträge'}`;
  [['issues',state.issueFilters,robotMaintenanceDefaults(),'Fehler'],['history',state.historyFilters,robotMaintenanceHistoryDefaults(),'Wartungen']].forEach(([kind,filters,defaults,label])=>{const trigger=workspace.querySelector(`[data-maintenance-filter="${kind}"]`),active=robotMaintenanceFilterActive(filters,defaults);trigger.classList.toggle('is-active',active);trigger.setAttribute('aria-pressed',String(active));trigger.setAttribute('aria-label',active?'Filter zurücksetzen':`${label} filtern`);trigger.title=active?'Filter zurücksetzen':`${label} filtern`;});
}
function issueById(id){return robotMaintenanceState.issues.find(issue=>issue.id===id)||robotMaintenanceRecords[robotProfileId]?.issues.find(issue=>issue.id===id)}
function syncRobotSystemStatus(id){
  const robot=data.find(item=>item.id===id);if(!robot)return;
  const state=robotProfileState(id),emergencyActive=globalEmergencyActive||robot.alert?.emergency===true||state.action==='stopped'&&robot.alert?.message==='Nothalt aktiv';
  if(emergencyActive)ensureRobotEmergencyIssue(id);
  else if(state.action!=='stopped')resolveRobotEmergencyIssue(id);
  robot.alert=robotSystemAlert(id);
  announceRobotAlertChange(id,robot.alert);
  document.body.classList.toggle('global-emergency-active',globalEmergencyActive);
  document.querySelectorAll(`svg.robot-vehicle-icon[data-robot-id="${id}"]`).forEach(icon=>{icon.style.color=robotStatusColor(id)});
  const counts={error:data.filter(item=>robotSystemAlert(item.id)?.severity==='error').length,warning:data.filter(item=>robotSystemAlert(item.id)?.severity==='warning').length};counts.ok=data.length-counts.error-counts.warning;
  const header=document.getElementById('header-alerts');if(header)header.innerHTML=[['error','Fehler'],['warning','Warnungen'],['ok','OK']].map(([kind,label])=>`<span class="fleet-alert-${kind}" title="${counts[kind]} ${label}" aria-label="${counts[kind]} ${label}"><i aria-hidden="true"></i><b aria-hidden="true">${counts[kind]}</b><span class="header-alert-label" aria-hidden="true">${label}</span></span>`).join('');
  const overviewAlerts=document.getElementById('overview-alerts');if(overviewAlerts)overviewAlerts.innerHTML=`<button type="button" class="fleet-alert-error" data-robot-filter="error" aria-pressed="false" onclick="filterOverviewRobots('error')"><i aria-hidden="true"></i>${counts.error} Fehler</button><button type="button" class="fleet-alert-warning" data-robot-filter="warning" aria-pressed="false" onclick="filterOverviewRobots('warning')"><i aria-hidden="true"></i>${counts.warning} Warnung${counts.warning===1?'':'en'}</button><button type="button" class="fleet-alert-ok" data-robot-filter="ok" aria-pressed="false" onclick="filterOverviewRobots('ok')"><i aria-hidden="true"></i>${counts.ok} OK</button>`;
  const overviewCard=document.querySelector(`[data-overview-robot="${id}"]`);if(overviewCard){const alert=robot.alert;overviewCard.classList.remove('robot-alert-error','robot-alert-warning');if(alert)overviewCard.classList.add(`robot-alert-${alert.severity}`);const badge=overviewCard.querySelector('.badge');if(badge){badge.classList.toggle('robot-status-badge-clickable',Boolean(alert));badge.innerHTML=`${alert?.severity==='error'?'⛔':alert?'⚠':'●'} &nbsp; ${alert?escapeHtml(alert.message):escapeHtml(robot.status)}`;if(alert){badge.setAttribute('role','button');badge.setAttribute('tabindex','0');badge.onclick=event=>{event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(id)};badge.onkeydown=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(id)}};}else{badge.removeAttribute('role');badge.removeAttribute('tabindex');badge.onclick=null;badge.onkeydown=null;}}}
  if(robotProfileId===id){const status=document.getElementById('robot-profile-status');if(status)status.textContent=robotStatusLabel(id);}
  const operationalBadge=document.querySelector(`[data-overview-robot="${id}"] .badge`);if(operationalBadge&&!robot.alert)operationalBadge.innerHTML=`● &nbsp; ${escapeHtml(robotOperationalLabel(robot))}`;
  const entry=document.querySelector(`#fleet-robots [data-machine-kind="robot"][data-machine-id="${id}"]`);
  if(entry){const alert=robotSystemAlert(id),state=fleetMachineStatus(robot);entry.dataset.alertLevel=alert?.severity||'ok';const stateNode=entry.querySelector('.fleet-state');if(stateNode){stateNode.outerHTML=state.issue?`<span class="fleet-state fleet-state-${state.kind} fleet-state-clickable" role="button" tabindex="0" title="${escapeHtml(state.label)} öffnen" onclick="event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(${id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();openRobotIssueFromFleet(${id})}"><i aria-hidden="true"></i>${escapeHtml(state.label)}</span>`:`<span class="fleet-state fleet-state-${state.kind}"><i aria-hidden="true"></i>${escapeHtml(state.label)}</span>`;}}
}
function scheduleRobotRecovery(issue){if(issue.name!=='Festgefahren'||!issue.actionApplied)return;clearTimeout(issue.recoveryTimer);issue.recoveryTimer=setTimeout(()=>{if(issue.status==='acknowledged'&&issue.actionApplied){issue.status='resolved';issue.resolved=new Date().toISOString();syncRobotSystemStatus(robotMaintenanceState.robotId||robotProfileId);renderRobotMaintenanceLists();renderRobotFaultMemory();}},180000);}
function acknowledgeRobotIssue(id){const issue=issueById(id);if(!issue||issue.pendingAck)return;issue.pendingAck=true;issue.acknowledgedAt=new Date().toISOString();const delay=issue.name==='Festgefahren'||issue.actionApplied?1000:2000;renderRobotMaintenanceLists();renderRobotFaultMemory();setTimeout(()=>{issue.pendingAck=false;if(issue.actionApplied){issue.status='acknowledged';scheduleRobotRecovery(issue);}else{issue.status='active';issue.acknowledgedAt='';}syncRobotSystemStatus(robotMaintenanceState.robotId);renderRobotMaintenanceLists();renderRobotFaultMemory();},delay);}
function acknowledgeRobotIssue(id){const issue=issueById(id);if(!issue||issue.pendingAck)return;if(!issue.actionApplied){issue.acknowledgeBlocked=true;renderRobotMaintenanceLists();renderRobotFaultMemory();return;}issue.pendingAck=true;issue.acknowledgedAt=new Date().toISOString();const delay=issue.name==='Festgefahren'||issue.actionApplied?1000:2000;renderRobotMaintenanceLists();renderRobotFaultMemory();setTimeout(()=>{issue.pendingAck=false;if(issue.actionApplied){issue.status='acknowledged';scheduleRobotRecovery(issue);}else{issue.status='active';issue.acknowledgedAt='';}syncRobotSystemStatus(robotMaintenanceState.robotId);renderRobotMaintenanceLists();renderRobotFaultMemory();},delay);}
function acknowledgeAllRobotIssues(){const issues=robotMaintenanceRecords[robotProfileId]?.issues||robotMaintenanceState.issues,active=issues.filter(issue=>issue.status==='active'&&!issue.pendingAck);if(!active.length)return;const blocked=active.filter(issue=>!issue.actionApplied);blocked.forEach(issue=>issue.acknowledgeBlocked=true);const actionable=active.filter(issue=>issue.actionApplied);if(!actionable.length){renderRobotMaintenanceLists();renderRobotFaultMemory();return;}const delay=actionable.some(issue=>issue.name==='Festgefahren'||issue.actionApplied)?1000:2000;actionable.forEach(issue=>{issue.pendingAck=true;issue.acknowledgedAt=new Date().toISOString()});const button=document.querySelector('.robot-ack-all');if(button){button.textContent=`Meldungen quittiert. Ausblenden in ${delay/1000} Sekunden …`;button.disabled=true;}renderRobotMaintenanceLists();renderRobotFaultMemory();setTimeout(()=>{actionable.forEach(issue=>{issue.pendingAck=false;issue.status='acknowledged';scheduleRobotRecovery(issue);});syncRobotSystemStatus(robotProfileId);renderRobotMaintenanceLists();renderRobotFaultMemory();},delay);}
function robotIssueNeedsAcknowledgeBlock(issue){return !issue.actionApplied||(issue.name==='Festgefahren'&&robotIssueDisplaySeverity(issue)==='warning');}
function acknowledgeRobotIssue(id){const issue=issueById(id);if(!issue||issue.pendingAck)return;if(robotIssueNeedsAcknowledgeBlock(issue)){issue.acknowledgeBlocked=true;renderRobotMaintenanceLists();renderRobotFaultMemory();return;}issue.pendingAck=true;issue.acknowledgedAt=new Date().toISOString();const delay=issue.name==='Festgefahren'||issue.actionApplied?1000:2000;renderRobotMaintenanceLists();renderRobotFaultMemory();setTimeout(()=>{issue.pendingAck=false;if(issue.actionApplied){issue.status='acknowledged';scheduleRobotRecovery(issue);}else{issue.status='active';issue.acknowledgedAt='';}syncRobotSystemStatus(robotMaintenanceState.robotId);renderRobotMaintenanceLists();renderRobotFaultMemory();},delay);}
function acknowledgeAllRobotIssues(){const issues=robotMaintenanceRecords[robotProfileId]?.issues||robotMaintenanceState.issues,active=issues.filter(issue=>robotIssueIsCurrent(issue)&&!issue.pendingAck);if(!active.length)return;const blocked=active.filter(robotIssueNeedsAcknowledgeBlock),actionable=active.filter(issue=>!robotIssueNeedsAcknowledgeBlock(issue));blocked.forEach(issue=>issue.acknowledgeBlocked=true);if(!actionable.length){renderRobotMaintenanceLists();renderRobotFaultMemory();return;}const delay=actionable.some(issue=>issue.name==='Festgefahren'||issue.actionApplied)?1000:2000;actionable.forEach(issue=>{issue.pendingAck=true;issue.acknowledgedAt=new Date().toISOString()});const button=document.querySelector('.robot-ack-all');if(button){button.textContent=`Meldungen quittiert. Ausblenden in ${delay/1000} Sekunden …`;button.disabled=true;}renderRobotMaintenanceLists();renderRobotFaultMemory();setTimeout(()=>{actionable.forEach(issue=>{issue.pendingAck=false;issue.status='acknowledged';scheduleRobotRecovery(issue);});syncRobotSystemStatus(robotProfileId);renderRobotMaintenanceLists();renderRobotFaultMemory();},delay);}
function ensureRobotMaintenanceDetailDialog(){let dialog=document.getElementById('robot-maintenance-detail-dialog');if(dialog)return dialog;dialog=document.createElement('dialog');dialog.id='robot-maintenance-detail-dialog';dialog.className='robot-maintenance-dialog';dialog.innerHTML='<div id="robot-maintenance-detail-content"></div>';document.body.append(dialog);return dialog;}
function openRobotIssueDetails(id){const issue=issueById(id),dialog=ensureRobotMaintenanceDetailDialog();if(!issue||!dialog)return;const action=issue.status==='active'?`<button type="button" class="primary" onclick="applyRobotIssueAction('${issue.id}')">${escapeHtml(issue.action)}</button><button type="button" class="robot-detail-ack" onclick="acknowledgeRobotIssueFromDetail('${issue.id}')">Quittieren</button>`:'';document.getElementById('robot-maintenance-detail-content').innerHTML=`<div class="robot-maintenance-dialog-heading"><div><span class="robot-maintenance-dialog-eyebrow">${issue.severity==='error'?'Fehler':'Warnung'} · ${robotIssueStatusLabel(issue.status)}</span><h2>${escapeHtml(issue.name)}</h2></div><button type="button" onclick="this.closest('dialog').close()" aria-label="Schließen">×</button></div><dl class="robot-maintenance-detail-grid"><div><dt>Fehlercode</dt><dd>${issue.code}</dd></div><div><dt>Aufgetreten</dt><dd>${issue.occurred.replace('T',' · ')} Uhr</dd></div><div><dt>Quittiert / gelöst</dt><dd>${issue.acknowledgedAt?issue.acknowledgedAt.replace('T',' · ')+' Uhr':issue.resolved?issue.resolved.replace('T',' · ')+' Uhr':'Noch offen'}</dd></div><div><dt>Art und Schwere</dt><dd>${issue.severity==='error'?'Fehler':'Warnung'} · ${escapeHtml(issue.name)}</dd></div><div><dt>Betroffene Komponente</dt><dd>${escapeHtml(issue.component)}</dd></div></dl><section class="robot-maintenance-detail-section"><h3>Beschreibung und Einordnung</h3><p>${escapeHtml(issue.description)} ${issue.severity==='error'?'Der Zustand kann den laufenden Auftrag unterbrechen und sollte vor einer erneuten Automatikfahrt geprüft werden.':'Die Meldung ist aktuell nicht sicherheitskritisch, kann aber die Qualität des nächsten Auftrags beeinträchtigen.'}</p></section><section class="robot-maintenance-detail-section"><h3>Empfohlene Maßnahme</h3><p>${escapeHtml(issue.action)}.</p><div class="robot-detail-actions">${action}</div></section>`;dialog.showModal();}
function acknowledgeRobotIssueFromDetail(id){const issue=issueById(id),content=document.getElementById('robot-maintenance-detail-content');if(!issue||issue.pendingAck)return;issue.pendingAck=true;issue.acknowledgedAt=new Date().toISOString();const delay=issue.name==='Festgefahren'||issue.actionApplied?1000:2000;const button=content?.querySelector('.robot-detail-ack');if(button){button.textContent=`Fehler quittiert. Ausblenden in ${delay/1000} Sekunden …`;button.disabled=true;}setTimeout(()=>{issue.pendingAck=false;if(issue.actionApplied){issue.status='acknowledged';scheduleRobotRecovery(issue);}else{issue.status='active';issue.acknowledgedAt='';}syncRobotSystemStatus(robotMaintenanceState.robotId);document.getElementById('robot-maintenance-detail-dialog')?.close();renderRobotMaintenanceLists();renderRobotFaultMemory();},delay);}
function acknowledgeRobotIssueFromDetail(id){const issue=issueById(id),content=document.getElementById('robot-maintenance-detail-content');if(!issue||issue.pendingAck)return;if(robotIssueNeedsAcknowledgeBlock(issue)){issue.acknowledgeBlocked=true;if(content&&!content.querySelector('.robot-issue-feedback-blocked'))content.querySelector('.robot-detail-actions')?.insertAdjacentHTML('beforebegin',`<p class="robot-issue-feedback robot-issue-feedback-blocked">${robotIssueAcknowledgeBlockMessage(issue)}</p>`);return;}issue.pendingAck=true;issue.acknowledgedAt=new Date().toISOString();const delay=issue.name==='Festgefahren'||issue.actionApplied?1000:2000;const button=content?.querySelector('.robot-detail-ack');if(button){button.textContent=`Fehler quittiert. Ausblenden in ${delay/1000} Sekunden …`;button.disabled=true;}setTimeout(()=>{issue.pendingAck=false;if(issue.actionApplied){issue.status='acknowledged';scheduleRobotRecovery(issue);}else{issue.status='active';issue.acknowledgedAt='';}syncRobotSystemStatus(robotMaintenanceState.robotId);document.getElementById('robot-maintenance-detail-dialog')?.close();renderRobotMaintenanceLists();renderRobotFaultMemory();},delay);}
function applyRobotIssueAction(id){const issue=issueById(id);if(!issue)return;issue.actionTakenAt=new Date().toISOString();issue.actionApplied=true;issue.acknowledgeBlocked=false;if(issue.name==='Nothalt aktiv'){const robotId=robotMaintenanceState.robotId||robotProfileId,robot=data.find(item=>item.id===robotId),state=robot?robotProfileState(robotId):null;if(robot&&state){state.action='running';state.mode='auto';robot.alert=robotEmergencyPreviousAlerts.get(robotId)||null;robotEmergencyPreviousAlerts.delete(robotId);issue.status='acknowledged';issue.acknowledgedAt=new Date().toISOString();syncRobotSystemStatus(robotId);updateRobotProfileControls();}}const dialog=document.getElementById('robot-maintenance-detail-dialog'),button=dialog?.querySelector('.robot-detail-actions .primary');if(button){button.textContent='Maßnahme ausgeführt';button.disabled=true;button.classList.add('is-complete');}renderRobotMaintenanceLists();renderRobotFaultMemory();}
const originalApplyRobotIssueAction=applyRobotIssueAction;
applyRobotIssueAction=function(id){
  originalApplyRobotIssueAction(id);
  const issue=issueById(id),dialog=document.getElementById('robot-maintenance-detail-dialog'),button=dialog?.querySelector('.robot-detail-ack');
  if(!issue||!button)return;
  button.hidden=issue.status!=='active';
  button.disabled=issue.status!=='active';
  button.removeAttribute('aria-disabled');
  button.title=button.disabled?'Erst die vorgeschlagene Maßnahme ausführen':'';
};
const originalOpenRobotIssueDetails=openRobotIssueDetails;
openRobotIssueDetails=function(id){
  const issue=issueById(id);
  originalOpenRobotIssueDetails(id);
  if(issue&&robotIssueNeedsAcknowledgeBlock(issue)){
    const content=document.getElementById('robot-maintenance-detail-content');
    const button=document.querySelector('#robot-maintenance-detail-dialog .robot-detail-ack');
    if(button){button.disabled=false;button.removeAttribute('aria-disabled');button.title='Quittierung anfordern';}
  }
};
function renderRobotMaintenanceFilterDialog(kind){const state=robotMaintenanceState,issues=kind==='issues',filters=issues?state.issueDraft:state.historyDraft,dialog=document.getElementById('robot-maintenance-filter-dialog'),content=document.getElementById('robot-maintenance-filter-content');dialog.querySelector('h2').textContent=issues?'Fehlerspeicher filtern':'Wartungshistorie filtern';const types=issues?[...new Set(state.issues.map(issue=>issue.name))]:[...new Set(state.history.map(item=>item.component))];content.innerHTML=`<fieldset class="storage-filter-group"><legend>Zeitraum</legend>${issues?'<label class="storage-filter-choice"><input type="radio" name="maintenance-period" value="current"'+(filters.period==='current'?' checked':'')+'> <span>Aktuelle Meldungen</span></label><label class="storage-filter-choice"><input type="radio" name="maintenance-period" value="past"'+(filters.period==='past'?' checked':'')+'> <span>Vergangene Meldungen</span></label><label class="storage-filter-choice"><input type="radio" name="maintenance-period" value="all"'+(filters.period==='all'?' checked':'')+'> <span>Alle Meldungen</span></label>':''}<div class="robot-maintenance-date-range"><label>Von<input type="date" data-maintenance-field="from" value="${filters.from}"></label><label>Bis<input type="date" data-maintenance-field="to" value="${filters.to}"></label></div></fieldset><fieldset class="storage-filter-group"><legend>${issues?'Status':'Status'}</legend><div class="storage-filter-options">${(issues?[['all','Alle'],['active','Aktiv'],['acknowledged','Quittiert'],['resolved','Gelöst']]:[['all','Alle'],['Erledigt','Erledigt']]).map(([value,label])=>`<label class="storage-filter-choice"><input type="radio" name="maintenance-status" value="${value}"${filters.status===value?' checked':''}> <span>${label}</span></label>`).join('')}</div></fieldset><fieldset class="storage-filter-group"><legend>${issues?'Schwere des Fehlers':'Komponente'}</legend><div class="storage-filter-options">${(issues?[['all','Alle'],['error','Fehler'],['warning','Warnung'],['info','Hinweis']]:[['all','Alle'],...types.map(type=>[type,type])]).map(([value,label])=>`<label class="storage-filter-choice"><input type="radio" name="maintenance-type" value="${escapeHtml(value)}"${(issues?filters.severity:filters.type)===value?' checked':''}> <span>${escapeHtml(label)}</span></label>`).join('')}</div></fieldset>${issues?`<fieldset class="storage-filter-group"><legend>Art der Meldung</legend><div class="storage-filter-options">${[['all','Alle'],...types.map(type=>[type,type])].map(([value,label])=>`<label class="storage-filter-choice"><input type="radio" name="maintenance-kind" value="${escapeHtml(value)}"${filters.type===value?' checked':''}> <span>${escapeHtml(label)}</span></label>`).join('')}</div></fieldset>`:''}`;content.onchange=event=>{const c=event.target;if(c.name==='maintenance-period')filters.period=c.value;if(c.name==='maintenance-status')filters.status=c.value;if(c.name==='maintenance-type'){if(issues)filters.severity=c.value;else filters.type=c.value;}if(c.name==='maintenance-kind')filters.type=c.value;if(c.dataset.maintenanceField)filters[c.dataset.maintenanceField]=c.value;};}
function toggleRobotMaintenanceFilter(kind){const state=robotMaintenanceState,filters=kind==='issues'?state.issueFilters:state.historyFilters,defaults=kind==='issues'?robotMaintenanceDefaults():robotMaintenanceHistoryDefaults(),trigger=document.querySelector(`[data-maintenance-filter="${kind}"]`);if(robotMaintenanceFilterActive(filters,defaults)){if(kind==='issues')state.issueFilters=robotMaintenanceDefaults();else state.historyFilters=robotMaintenanceHistoryDefaults();renderRobotMaintenanceLists();return;}if(kind==='issues')state.issueDraft={...filters};else state.historyDraft={...filters};renderRobotMaintenanceFilterDialog(kind);document.getElementById('robot-maintenance-filter-dialog').dataset.kind=kind;document.getElementById('robot-maintenance-filter-dialog').showModal();}
function confirmRobotMaintenanceFilter(){const dialog=document.getElementById('robot-maintenance-filter-dialog'),kind=dialog.dataset.kind,state=robotMaintenanceState;if(kind==='issues')state.issueFilters={...state.issueDraft};else state.historyFilters={...state.historyDraft};dialog.close();renderRobotMaintenanceLists();}
function openRobotMaintenanceDetails(id){const item=robotMaintenanceState.history.find(entry=>entry.id===id),dialog=document.getElementById('robot-maintenance-detail-dialog');if(!item||!dialog)return;document.getElementById('robot-maintenance-detail-content').innerHTML=`<div class="robot-maintenance-dialog-heading"><div><span class="robot-maintenance-dialog-eyebrow">Wartung · ${escapeHtml(item.status)}</span><h2>${escapeHtml(item.name)}</h2></div><button type="button" onclick="this.closest('dialog').close()" aria-label="Schließen">×</button></div><dl class="robot-maintenance-detail-grid"><div><dt>Datum</dt><dd>${item.date}</dd></div><div><dt>Status</dt><dd>${escapeHtml(item.status)}</dd></div><div><dt>Betroffene Komponente</dt><dd>${escapeHtml(item.component)}</dd></div><div><dt>Roboter</dt><dd>${escapeHtml(robotDisplayName(robotMaintenanceState.robotId))}</dd></div></dl><section class="robot-maintenance-detail-section"><h3>Durchgeführte Arbeiten</h3><p>${escapeHtml(item.description)} Die Prüfung wurde dokumentiert und die sicherheitsrelevanten Funktionen anschließend getestet.</p></section>`;dialog.showModal();}
const initialRobotPlan=location.hash.match(/^#roboter-plan-(\d+)$/);if(initialRobotPlan)renderRobotOrdersPage(Number(initialRobotPlan[1]));
const initialRobotMonitoring=location.hash.match(/^#roboter-monitoring-(\d+)$/);if(initialRobotMonitoring)renderRobotMonitoringPage(Number(initialRobotMonitoring[1]));
const initialRobotMaintenance=location.hash.match(/^#roboter-maintenance-(\d+)$/);if(initialRobotMaintenance)renderRobotMaintenancePage(Number(initialRobotMaintenance[1]));
function normalizeRobotOrdersHeader(){
  if(!location.hash.startsWith('#roboter-plan-'))return;
  const search=document.getElementById('robot-orders-search'),back=document.querySelector('#roboterdetail .robot-dashboard-toolbar .robot-back');
  if(search)search.setAttribute('aria-label','\u0041uftr\u00e4ge suchen');
  if(back)back.textContent='\u2190 Zur\u00fcck';
}
requestAnimationFrame(normalizeRobotOrdersHeader);window.addEventListener('hashchange',()=>requestAnimationFrame(normalizeRobotOrdersHeader));

// Flottensuche und Filter erhalten die Klappzustände der Gerätegruppen.
const fleetDeviceSearchStates=new Map();
const fleetFilters={statuses:[],availability:[],locations:[],types:[]};
let fleetFilterDraft={statuses:[],availability:[],locations:[],types:[]};
function copyFleetFilters(filters){return Object.fromEntries(Object.entries(filters).map(([key,values])=>[key,[...values]]));}
function fleetMetadata(entry){
  if(entry.dataset.machineKind==='robot'){
    const robot=data.find(item=>item.id===Number(entry.dataset.machineId)),vehicle=fleetVehicles.find(item=>item.id===Number(entry.dataset.machineId));
    if(!robot||!vehicle)throw new Error(`Flotteneintrag ${entry.dataset.machineId} ist nicht verfügbar.`);
    return {types:[vehicle.type,...(vehicle.fixed?[vehicle.fixed]:[])],status:robotSystemAlert(robot.id)?.severity||'ok',availability:robot.atFarm?'free':'planned',location:robot.area};
  }
  const tool=fleetImplements.find(item=>item.id===entry.dataset.machineId);
  if(!tool)throw new Error(`Anbaugerät ${entry.dataset.machineId} ist nicht verfügbar.`);
  const carrier=fleetToolCarrier(tool.id);
  const carrierState=carrier&&data.find(robot=>robot.id===carrier.id);
  return {types:[tool.type,...(tool.type==='Hackgerät'?['Hacke']:[])],status:carrierState?.alert?.severity||'ok',availability:carrierState&&!carrierState.atFarm?'planned':'free',location:carrierState?.area||'Kein Standort hinterlegt'};
}
function fleetFilterIsActive(){return Object.values(fleetFilters).some(values=>values.length>0);}
function syncFleetFilterTrigger(){
  const button=document.getElementById('fleet-filter-trigger'),active=fleetFilterIsActive();
  button.classList.toggle('is-active',active);
  button.setAttribute('aria-pressed',String(active));
  button.setAttribute('aria-label',active?'Flottenfilter zurücksetzen':'Flotte filtern');
  button.title=active?'Flottenfilter zurücksetzen':'Flotte filtern';
}
function fleetFilterCheckboxes(group,options){
  return options.map(([value,label])=>`<label class="storage-filter-choice"><input type="checkbox" data-fleet-filter="${group}" value="${escapeHtml(value)}"${fleetFilterDraft[group].includes(String(value))?' checked':''}><span>${escapeHtml(label)}</span></label>`).join('');
}
function renderFleetFilterDialog(){
  const locations=[...new Set([...fleetVehicles.map(vehicle=>data.find(robot=>robot.id===vehicle.id).area),...fleetImplements.map(tool=>fleetToolCarrier(tool.id)?.area||'Kein Standort hinterlegt')])].sort((a,b)=>a.localeCompare(b,'de'));
  const types=[...new Set([...fleetVehicles.flatMap(vehicle=>[vehicle.type,...(vehicle.fixed?[vehicle.fixed]:[])]),...fleetImplements.flatMap(tool=>[tool.type,...(tool.type==='Hackgerät'?['Hacke']:[])])])].sort((a,b)=>a.localeCompare(b,'de'));
  document.getElementById('fleet-filter-dialog-content').innerHTML=
    `<fieldset class="storage-filter-group"><legend>Status</legend><div class="storage-filter-options">${fleetFilterCheckboxes('statuses',[['ok','OK'],['error','Fehler'],['warning','Warnung']])}</div></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Einsatz</legend><div class="storage-filter-options">${fleetFilterCheckboxes('availability',[['planned','Geplant'],['free','Frei']])}</div></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Standort / Feld</legend><div class="storage-filter-options">${fleetFilterCheckboxes('locations',locations.map(location=>[location,location]))}</div></fieldset>`+
    `<fieldset class="storage-filter-group"><legend>Maschinenart</legend><div class="storage-filter-options">${fleetFilterCheckboxes('types',types.map(type=>[type,type]))}</div></fieldset>`;
}
function openFleetFilterDialog(){
  if(fleetFilterIsActive()){
    Object.keys(fleetFilters).forEach(key=>fleetFilters[key]=[]);
    fleetFilterDraft=copyFleetFilters(fleetFilters);
    syncFleetFilterTrigger();
    filterFleetList();
    return;
  }
  fleetFilterDraft=copyFleetFilters(fleetFilters);
  renderFleetFilterDialog();
  document.getElementById('fleet-filter-dialog').showModal();
}
function confirmFleetFilters(){
  const selected={statuses:[],availability:[],locations:[],types:[]};
  document.querySelectorAll('#fleet-filter-dialog-content input[data-fleet-filter]:checked').forEach(input=>selected[input.dataset.fleetFilter].push(input.value));
  Object.keys(fleetFilters).forEach(key=>fleetFilters[key]=selected[key]);
  fleetFilterDraft=copyFleetFilters(fleetFilters);
  syncFleetFilterTrigger();
  document.getElementById('fleet-filter-dialog').close();
  filterFleetList();
}
function focusFleetSection(sectionId){
  const target=document.getElementById(sectionId);
  if(!target)return;
  document.querySelectorAll('.fleet-section-button').forEach(button=>{
    const active=button.dataset.fleetSection===sectionId;
    button.classList.toggle('is-active',active);
    if(active)button.setAttribute('aria-current','location');else button.removeAttribute('aria-current');
  });
  target.scrollIntoView({behavior:'smooth',block:'start'});
}
function filterFleetList(){
  const query=document.getElementById('fleet-search').value,active=Boolean(normalizeListSearch(query))||fleetFilterIsActive();
  document.getElementById('fleet-search-toggle').classList.toggle('is-active',Boolean(normalizeListSearch(query)));
  const deviceGroups=document.querySelectorAll('#roboterverwaltung .fleet-device-group');
  if(active&&!fleetDeviceSearchStates.size)deviceGroups.forEach(group=>fleetDeviceSearchStates.set(group,group.open));
  let robots=0,implements=0;
  document.querySelectorAll('#roboterverwaltung .fleet-machine-item').forEach(entry=>{
    const metadata=fleetMetadata(entry),text=entry.querySelector('summary').textContent+' '+entry.querySelector('.fleet-machine-information').textContent;
    const matchesSearch=matchesListSearch(`${text} ${metadata.type} ${metadata.location}`,query);
    const matchesStatus=!fleetFilters.statuses.length||fleetFilters.statuses.includes(metadata.status);
    const matchesAvailability=!fleetFilters.availability.length||fleetFilters.availability.includes(metadata.availability);
    const matchesLocation=!fleetFilters.locations.length||fleetFilters.locations.includes(metadata.location);
    const matchesType=!fleetFilters.types.length||metadata.types.some(type=>fleetFilters.types.includes(type));
    entry.hidden=!(matchesSearch&&matchesStatus&&matchesAvailability&&matchesLocation&&matchesType);
    if(!entry.hidden){if(entry.dataset.machineKind==='robot')robots++;else implements++;}
  });
  deviceGroups.forEach(group=>{
    const entries=group.querySelectorAll('.fleet-machine-item'),visible=[...entries].filter(entry=>!entry.hidden).length;
    group.hidden=visible===0;
    if(active)group.open=visible>0;
    else if(fleetDeviceSearchStates.has(group))group.open=fleetDeviceSearchStates.get(group);
  });
  document.querySelectorAll('#roboterverwaltung .fleet-category').forEach(category=>{
    category.hidden=[...category.querySelectorAll('.fleet-machine-item')].every(entry=>entry.hidden);
  });
  if(!active)fleetDeviceSearchStates.clear();
  const status=document.getElementById('fleet-search-results');
  status.textContent=`${robots} Roboter · ${implements} ${implements===1?'Gerät':'Geräte'} gefunden`;status.hidden=!active;
  document.getElementById('fleet-search-empty').hidden=robots+implements>0;
}
function openFleetAnalysis(){
  const errors=data.filter(robot=>robot.alert?.severity==='error'),warnings=data.filter(robot=>robot.alert?.severity==='warning');
  document.getElementById('fleet-analysis-summary').textContent=`Die Flotte umfasst ${fleetVehicles.length} Roboter und ${fleetImplements.length} Anbaugeräte. Aktuell sind ${errors.length} Fehler und ${warnings.length} Warnung${warnings.length===1?'':'en'} gemeldet. ${errors.map(robot=>`${robotDisplayName(robot.id)} ist ${robot.alert.message.toLowerCase()}`).join('; ')}${errors.length?'.':''}`;
  const recommendations=[
    ...errors.map(robot=>({robot,label:`Störung beheben: ${robotDisplayName(robot.id)} – ${robot.alert.message}.`,action:'Roboter öffnen'})),
    ...warnings.map(robot=>({robot,label:`Warnung prüfen: ${robotDisplayName(robot.id)} – ${robot.alert.message}.`,action:'Roboter öffnen'})),
    ...Object.entries(fleetOperatingStates).filter(([,state])=>state.kind==='maintenance'||state.kind==='setup').map(([id,state])=>({robot:data.find(item=>item.id===Number(id)),label:`${state.kind==='maintenance'?'Wartung einplanen':'Rüstzeit prüfen'}: ${robotDisplayName(Number(id))} – ${state.detail}.`,action:'Details öffnen'}))
  ];
  document.getElementById('fleet-analysis-recommendations').innerHTML=recommendations.map(item=>`<li><span>${escapeHtml(item.label)}</span><a href="#roboter-${item.robot.id}" onclick="closeFleetAnalysis()">${escapeHtml(item.action)} ↗</a></li>`).join('');
  document.getElementById('fleet-analysis-dialog').showModal();
}
function closeFleetAnalysis(){const dialog=document.getElementById('fleet-analysis-dialog');if(dialog.open)dialog.close();}

window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='roboplan-case-state-request')return;
  syncCaseTouchscreen();
});
syncCaseTouchscreen();

// Sichtbarer Sprachmodus für den Prototyp, ohne Mikrofon- oder KI-Anbindung.
function setVoiceAssistantRecording(recording){
  const button=document.getElementById('voice-assistant');
  button.classList.toggle('is-listening',recording);
  button.setAttribute('aria-pressed',String(recording));
  const label=recording?'KI-Assistent hört zu: Spracheingabe beenden':'KI-Assistent: Spracheingabe starten';
  button.setAttribute('aria-label',label);button.title=recording?'Spracheingabe beenden':'KI-Assistent fragen';
  document.getElementById('voice-label').textContent=recording?'Aufnehmen':'KI-Assistent';
  document.getElementById('voice-listening').hidden=!recording;
  document.getElementById('voice-status').textContent=recording?'Spracheingabe gestartet. Erneut antippen zum Beenden.':'Spracheingabe beendet.';
}
function toggleVoiceAssistant(){setVoiceAssistantRecording(document.getElementById('voice-assistant').getAttribute('aria-pressed')!=='true');}
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.getElementById('voice-assistant').getAttribute('aria-pressed')==='true')setVoiceAssistantRecording(false);});
document.addEventListener('keydown',event=>{
  const assistant=document.getElementById('voice-assistant');
  if(!assistant||assistant.getAttribute('aria-pressed')!=='true'||!(event.key==='Enter'||event.key==='Backspace'||event.key.toLowerCase()==='c'))return;
  event.preventDefault();event.stopImmediatePropagation();setVoiceAssistantRecording(false);
},true);
window.addEventListener('pagehide',()=>setVoiceAssistantRecording(false));

let globalEmergencyInputHeld=false;
function updateGlobalEmergencyReleaseControls(){
  const dialog=document.getElementById('global-emergency-dialog');if(!dialog)return;
  dialog.classList.toggle('global-emergency-input-held',globalEmergencyInputHeld);
  dialog.querySelectorAll('.global-emergency-choice,.global-emergency-confirm').forEach(button=>{
    const blocked=button.classList.contains('global-emergency-choice')&&button.closest('.is-blocked');
    button.disabled=globalEmergencyInputHeld||Boolean(blocked);
  });
  const confirm=dialog.querySelector('.global-emergency-confirm');
  if(confirm)confirm.setAttribute('aria-disabled',String(globalEmergencyInputHeld));
  const note=dialog.querySelector('.global-emergency-release-note');
  if(note)note.hidden=!globalEmergencyInputHeld;
}
function ensureGlobalEmergencyDialog(){
  let dialog=document.getElementById('global-emergency-dialog');
  if(dialog)return dialog;
  dialog=document.createElement('dialog');
  dialog.id='global-emergency-dialog';
  dialog.className='global-emergency-dialog';
  dialog.setAttribute('aria-labelledby','global-emergency-title');
  dialog.innerHTML='<div class="global-emergency-content"><div class="global-emergency-icon" aria-hidden="true">■</div><h2 id="global-emergency-title">Not-Halt für alle Roboter</h2><p>Alle Roboter befinden sich aktuell im Not-Halt.</p><p>Not-Halt-Schalter herausziehen und für jeden Roboter auswählen, ob er wieder gestartet werden soll. Anschließend die Auswahl mit der Enter- bzw. Bestätigen-Taste quittieren.</p><div id="global-emergency-robots" class="global-emergency-robots" role="group" aria-label="Verhalten der Roboter nach dem Not-Halt"></div><button type="button" class="global-emergency-confirm" onclick="releaseGlobalEmergencyStop()">Auswahl bestätigen</button></div>';
  const content=dialog.querySelector('.global-emergency-content');
  if(content&&!content.querySelector('.global-emergency-release-note')){
    const note=document.createElement('p');note.className='global-emergency-release-note';note.hidden=true;note.textContent='Bitte zuerst die Not-Halt-Taste am Handheld loslassen. Danach können Sie die Auswahl bearbeiten und bestätigen.';
    content.insertBefore(note,content.querySelector('#global-emergency-robots'));
  }
  document.body.append(dialog);
  return dialog;
}
function renderGlobalEmergencyRobotChoices(){
  const list=document.getElementById('global-emergency-robots');
  if(!list)return;
  list.innerHTML=data.map(robot=>{
    const vehicle=fleetVehicles.find(item=>item.id===robot.id),blocked=emergencyBlockedRobots.has(robot.id),restart=!blocked&&emergencyReleaseChoices.get(robot.id)!==false,name=vehicle?.name||`Roboter ${robot.id}`;
    return `<div class="global-emergency-robot-row${blocked?' is-blocked':''}"><div><strong>${escapeHtml(name)}</strong>${blocked?'<small>Bereits stillgesetzt · Fehler zuerst bearbeiten</small>':''}</div><div class="global-emergency-robot-actions"><button type="button" class="global-emergency-choice${restart?' is-selected':''}" aria-pressed="${restart}"${blocked?' disabled':''} onclick="setGlobalEmergencyRobotChoice(${robot.id},true)">Neu starten</button><button type="button" class="global-emergency-choice${!restart?' is-selected':''}" aria-pressed="${!restart}"${blocked?' disabled':''} onclick="setGlobalEmergencyRobotChoice(${robot.id},false)">Weiterhin stillsetzen</button></div></div>`;
  }).join('');
  updateGlobalEmergencyReleaseControls();
}
function setGlobalEmergencyRobotChoice(id,restart){
  if(!globalEmergencyActive||globalEmergencyInputHeld)return;
  emergencyReleaseChoices.set(id,restart===true);
  renderGlobalEmergencyRobotChoices();
}
function activateGlobalEmergencyStop(){
  if(globalEmergencyActive)return;
  globalEmergencyActive=false;globalEmergencyInputHeld=true;
  emergencyReleaseChoices.clear();
  emergencyBlockedRobots.clear();
  data.forEach(robot=>{
    const previousAlert=robotSystemAlert(robot.id),previousState=robotProfileState(robot.id);
    ensureRobotMaintenanceRecord(robot.id);
    if(previousState.action==='stopped'||previousAlert?.severity==='error')emergencyBlockedRobots.add(robot.id);
    emergencyPreviousAlerts.set(robot.id,robot.alert||previousAlert||null);
    const state=robotProfileState(robot.id);
    emergencyPreviousActions.set(robot.id,state.action);
    state.action='stopped';state.mode='auto';
    robot.alert={severity:'error',message:'Nothalt aktiv',emergency:true};
    ensureRobotEmergencyIssue(robot.id);
    emergencyReleaseChoices.set(robot.id,!emergencyBlockedRobots.has(robot.id));
    syncRobotSystemStatus(robot.id);
  });
  globalEmergencyActive=true;
  data.forEach(robot=>syncRobotSystemStatus(robot.id));
  document.body.classList.add('global-emergency-active');
  const dialog=ensureGlobalEmergencyDialog();
  renderGlobalEmergencyRobotChoices();
  if(!dialog.open)dialog.showModal();
  document.querySelector('.global-emergency-confirm')?.focus();
  updateGlobalEmergencyReleaseControls();
}
function releaseGlobalEmergencyStop(){
  if(!globalEmergencyActive||globalEmergencyInputHeld)return;
  globalEmergencyActive=false;
  data.forEach(robot=>{
    const state=robotProfileState(robot.id);
    const restart=!emergencyBlockedRobots.has(robot.id)&&emergencyReleaseChoices.get(robot.id)!==false;
    if(restart){
      state.action=emergencyPreviousActions.get(robot.id)||'running';
      state.mode=state.action==='paused'?'manual':'auto';
      robot.alert=emergencyPreviousAlerts.get(robot.id)||null;
      resolveRobotEmergencyIssue(robot.id);
    }else{
      state.action='stopped';state.mode='auto';
      const previousAlert=emergencyPreviousAlerts.get(robot.id);
      if(previousAlert?.severity==='error'){
        robot.alert=previousAlert;
        resolveRobotEmergencyIssue(robot.id);
      }else{
        robot.alert={severity:'error',message:'Nothalt aktiv',emergency:true};
        ensureRobotEmergencyIssue(robot.id);
      }
    }
    syncRobotSystemStatus(robot.id);
  });
  emergencyPreviousActions.clear();emergencyPreviousAlerts.clear();emergencyReleaseChoices.clear();
  document.body.classList.remove('global-emergency-active');
  document.getElementById('global-emergency-dialog')?.close();
}
function goToOverviewHome(){
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  location.hash='home';
}
document.addEventListener('keydown',event=>{
  if(event.key==='F13'||event.code==='F13'){
    event.preventDefault();event.stopImmediatePropagation();globalEmergencyInputHeld=true;activateGlobalEmergencyStop();updateGlobalEmergencyReleaseControls();return;
  }
  if(event.key==='F16'||event.code==='F16'){
    event.preventDefault();event.stopImmediatePropagation();
    if(globalEmergencyActive){
      globalEmergencyInputHeld=false;
      updateGlobalEmergencyReleaseControls();
      document.querySelector('.global-emergency-confirm:not(:disabled)')?.focus();
    }
    return;
  }
  if(event.key==='F14'||event.code==='F14'){
    event.preventDefault();event.stopImmediatePropagation();toggleVoiceAssistant();return;
  }
  if(event.key==='F15'||event.code==='F15'){
    event.preventDefault();event.stopImmediatePropagation();goToOverviewHome();return;
  }
  if(globalEmergencyActive&&event.key==='Enter'){
    event.preventDefault();event.stopImmediatePropagation();releaseGlobalEmergencyStop();
  }
},true);

// Suche wird platzsparend in der jeweiligen Überschriftenzeile geöffnet.
document.addEventListener('keyup',event=>{
  if(event.key!=='F13'&&event.code!=='F13')return;
  event.preventDefault();
  event.stopImmediatePropagation();
},true);
function setInlineSearch(id,expanded,restoreFocus=false){
  const input=document.getElementById(id),button=document.getElementById(id+'-toggle');
  const heading=button.closest('.search-heading');
  input.hidden=!expanded;
  button.setAttribute('aria-expanded',String(expanded));
  button.setAttribute('aria-label',expanded?'Suche schließen':input.getAttribute('aria-label'));
  button.title=expanded?'Suche schließen':input.getAttribute('aria-label');
  heading.classList.toggle('search-is-open',expanded);
  if(expanded)input.focus();
  else{
    input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));
    if(restoreFocus)button.focus();
  }
}
function toggleInlineSearch(id){setInlineSearch(id,document.getElementById(id+'-toggle').getAttribute('aria-expanded')!=='true',true);}

// Benutzermenü und gemeinsame Kontoseite.
function closeUserMenu(restoreFocus=false){
  document.getElementById('user-dropdown').hidden=true;
  document.getElementById('user-menu-trigger').setAttribute('aria-expanded','false');
  if(restoreFocus)document.getElementById('user-menu-trigger').focus();
}
function toggleUserMenu(){
  if(userDemoSignedOut)return;
  const menu=document.getElementById('user-dropdown'),open=menu.hidden;
  menu.hidden=!open;document.getElementById('user-menu-trigger').setAttribute('aria-expanded',String(open));
}
function updateUserAccountIdentity(){
  const words=userAccount.name.trim().split(/\s+/);
  const initials=(words.length>1?words[0][0]+words[words.length-1][0]:words[0].slice(0,2)).toLocaleUpperCase('de');
  document.querySelectorAll('[data-user-name]').forEach(node=>node.textContent=userAccount.name);
  document.querySelectorAll('[data-user-email]').forEach(node=>node.textContent=userAccount.email||'Nicht hinterlegt');
  document.querySelectorAll('[data-user-initials]').forEach(node=>node.textContent=initials);
  document.getElementById('user-menu-trigger').title=userAccount.name+' · Benutzerkonto';
  document.querySelectorAll('[data-user-role]').forEach(node=>node.textContent=managedUserRoles.admin.label);
}
function applyUserPreferences(){document.body.classList.toggle('user-reduce-motion',userAccount.reduceMotion);applyRobotDisplayPreference();}
function renderUserAccountPage(tab){
  const active=userDemoSignedOut?'abgemeldet':tab;
  if(active==='benutzerverwaltung')renderManagedUsers();
  ['profil','einstellungen','benutzerverwaltung','logout','abgemeldet'].forEach(key=>document.getElementById('account-pane-'+key).hidden=key!==active);
  document.getElementById('account-sidebar').hidden=userDemoSignedOut;
  document.getElementById('account-layout').classList.toggle('is-logged-out',userDemoSignedOut);
  document.querySelectorAll('[data-account-tab]').forEach(link=>{
    const selected=link.dataset.accountTab===active;
    link.classList.toggle('active',selected);
    if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  });
  document.getElementById('account-name').value=userAccount.name;
  document.getElementById('account-business').value=userAccount.business;
  document.getElementById('account-email').value=userAccount.email;
  document.getElementById('account-start-page').value=userAccount.startPage;
  document.getElementById('account-reduce-motion').checked=userAccount.reduceMotion;
  document.getElementById('account-robot-display').value=userAccount.robotDisplay;
  document.getElementById('account-numpad-overlay').checked=userAccount.numpadOverlay;
  document.getElementById('account-letter-keyboard-overlay').checked=userAccount.letterKeyboardOverlay;
  document.getElementById('account-sound-feedback').checked=userAccount.soundFeedback;
  document.getElementById('account-profile-status').textContent='';
  document.getElementById('account-preferences-status').textContent='';
}
function storeUserAccount(){
  try{
    localStorage.setItem(userAccountStorageKey,JSON.stringify(userAccount));
    localStorage.setItem(inputKeyboardSettingsStorageKey,JSON.stringify({numpadOverlay:userAccount.numpadOverlay===true,letterKeyboardOverlay:userAccount.letterKeyboardOverlay===true}));
    return true;
  }catch{return false;}
}
function saveUserProfile(event){
  event.preventDefault();if(userDemoSignedOut)return;
  const form=document.getElementById('account-profile-form'),name=document.getElementById('account-name');
  name.value=name.value.trim();if(!form.reportValidity())return;
  userAccount={...userAccount,name:name.value,business:document.getElementById('account-business').value.trim(),email:document.getElementById('account-email').value.trim()};
  managedUsers=managedUsers.map(user=>user.id===currentManagedUserId?{...user,name:userAccount.name,email:userAccount.email}:user);
  const profileSaved=storeUserAccount(),saved=storeManagedUsers()&&profileSaved;updateUserAccountIdentity();
  document.getElementById('account-profile-status').textContent=saved?'Profil gespeichert.':'Für diese Sitzung übernommen. Der Browser erlaubt kein lokales Speichern.';
}
function saveUserPreferences(event){
  event.preventDefault();if(userDemoSignedOut)return;
  userAccount={...userAccount,startPage:document.getElementById('account-start-page').value,reduceMotion:document.getElementById('account-reduce-motion').checked,robotDisplay:document.getElementById('account-robot-display').value,numpadOverlay:document.getElementById('account-numpad-overlay').checked,letterKeyboardOverlay:document.getElementById('account-letter-keyboard-overlay').checked,soundFeedback:document.getElementById('account-sound-feedback').checked};
  const saved=storeUserAccount();applyUserPreferences();
  window.dispatchEvent(new Event('roboplan-numpad-preference-changed'));
  window.dispatchEvent(new Event('roboplan-letter-keyboard-preference-changed'));
  document.getElementById('account-preferences-status').textContent=saved?'Einstellungen gespeichert.':'Für diese Sitzung übernommen. Der Browser erlaubt kein lokales Speichern.';
}
function logoutUserDemo(){
  userDemoSignedOut=true;closeUserMenu();setVoiceAssistantRecording(false);
  document.body.classList.add('is-demo-logged-out');document.getElementById('user-menu-trigger').disabled=true;
  location.hash='konto-logout';route();
}
function resumeUserDemo(){
  userDemoSignedOut=false;document.body.classList.remove('is-demo-logged-out');document.getElementById('user-menu-trigger').disabled=false;
  location.hash=userAccount.startPage;route();
}
document.addEventListener('pointerdown',event=>{if(!document.getElementById('user-account-menu').contains(event.target))closeUserMenu();});
document.getElementById('user-account-menu').addEventListener('focusout',event=>{
  // iPadOS liefert beim Wechsel vom Avatar auf einen Menülink gelegentlich
  // relatedTarget=null. Solange der neue Fokus noch im Menü liegt, darf das
  // Dropdown deshalb nicht sofort wieder geschlossen werden.
  if(!event.relatedTarget&&event.currentTarget.contains(document.activeElement))return;
  if(!event.currentTarget.contains(event.relatedTarget))closeUserMenu();
});
document.getElementById('user-account-menu').addEventListener('keydown',event=>{
  const menu=document.getElementById('user-dropdown'),trigger=document.getElementById('user-menu-trigger');
  if(event.key==='Escape'&&!menu.hidden){event.preventDefault();event.stopPropagation();closeUserMenu(true);return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  if(menu.hidden&&event.target!==trigger)return;
  event.preventDefault();event.stopPropagation();
  const wasHidden=menu.hidden;if(wasHidden)toggleUserMenu();
  const items=[...menu.querySelectorAll('[role="menuitem"]')],index=items.indexOf(document.activeElement);
  const next=event.key==='Home'?0:event.key==='End'?items.length-1:wasHidden?(event.key==='ArrowUp'?items.length-1:0):(index+(event.key==='ArrowUp'?-1:1)+items.length)%items.length;
  items[next].focus();
});
updateUserAccountIdentity();applyUserPreferences();

function escapeManagedUserText(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function storeManagedUsers(){try{localStorage.setItem(managedUsersStorageKey,JSON.stringify(managedUsers));return true;}catch{return false;}}
function canManageDemoUsers(){return !userDemoSignedOut&&managedUsers.find(user=>user.id===currentManagedUserId)?.role==='admin';}
function managedRoleOptions(selected){return Object.entries(managedUserRoles).map(([key,role])=>`<option value="${key}"${key===selected?' selected':''}>${role.label}</option>`).join('');}
function renderManagedUsers(){
  const body=document.getElementById('account-managed-users');
  body.innerHTML=managedUsers.map(user=>{
    const current=user.id===currentManagedUserId,role=managedUserRoles[user.role];
    const roleControl=current?'<span class="account-user-badge">Admin</span>':`<select aria-label="Rolle für ${escapeManagedUserText(user.name)}" onchange="setManagedUserRole('${user.id}',this.value)"${canManageDemoUsers()?'':' disabled'}>${managedRoleOptions(user.role)}</select>`;
    return `<tr><td><strong>${escapeManagedUserText(user.name)}</strong><small>${current?'Angemeldet · aktuelles Konto':user.email?escapeManagedUserText(user.email):'Benutzerprofil'}</small></td><td>${roleControl}</td><td class="account-user-access">${role.access}</td></tr>`;
  }).join('');
  document.getElementById('account-users-count').textContent=managedUsers.length+' Benutzer';
  document.getElementById('account-new-user-button').disabled=!canManageDemoUsers();
}
function setManagedUserRole(id,role){
  if(!canManageDemoUsers()||id===currentManagedUserId||!Object.hasOwn(managedUserRoles,role))return;
  const user=managedUsers.find(user=>user.id===id);if(!user)return;
  user.role=role;const saved=storeManagedUsers();renderManagedUsers();
  document.getElementById('account-users-status').textContent=saved?`Rolle für ${user.name} gespeichert.`:'Rolle für diese Sitzung übernommen. Der Browser erlaubt kein lokales Speichern.';
}
function showNewManagedUserForm(){
  if(!canManageDemoUsers())return;
  document.getElementById('account-new-user-form').hidden=false;
  document.getElementById('account-new-user-name').focus();
}
function closeNewManagedUserForm(){
  const form=document.getElementById('account-new-user-form');form.hidden=true;form.reset();
  document.getElementById('account-new-user-button').focus();
}
function createManagedUser(event){
  event.preventDefault();if(!canManageDemoUsers())return;
  const form=document.getElementById('account-new-user-form'),name=document.getElementById('account-new-user-name');
  name.value=name.value.trim();if(!form.reportValidity())return;
  const role=document.getElementById('account-new-user-role').value;if(!Object.hasOwn(managedUserRoles,role))return;
  let id='user-'+Date.now().toString(36);while(managedUsers.some(user=>user.id===id))id+='-1';
  managedUsers.push({id,name:name.value.slice(0,80),email:document.getElementById('account-new-user-email').value.trim().slice(0,160),role});
  const saved=storeManagedUsers();renderManagedUsers();closeNewManagedUserForm();
  document.getElementById('account-users-status').textContent=saved?'Benutzerprofil angelegt.':'Benutzerprofil für diese Sitzung angelegt. Der Browser erlaubt kein lokales Speichern.';
}

// Native horizontale Touch-Bewegung mit iPad-Nachlauf; Zeitleiste und Aufgaben scrollen gemeinsam.
function enableScheduleSwipe(){
  const viewport=document.getElementById('schedule-viewport');
  viewport.addEventListener('scroll',()=>{
    if(scheduleScrollFrame)return;
    scheduleScrollFrame=requestAnimationFrame(()=>{
      scheduleScrollFrame=0;
      const maxScroll=viewport.scrollWidth-viewport.clientWidth;
      if(maxScroll<=0)return;
      scheduleOffset=Math.max(0,Math.min(scheduleTotalMinutes-scheduleSpan,Math.round(viewport.scrollLeft/maxScroll*(scheduleTotalMinutes-scheduleSpan))));
      updateScheduleChrome();
    });
  },{passive:true});
  viewport.addEventListener('keydown',event=>{
    if(event.target!==viewport||event.altKey||event.ctrlKey||event.metaKey)return;
    const targets={ArrowLeft:scheduleOffset-120,ArrowRight:scheduleOffset+120,PageUp:scheduleOffset-scheduleSpan,PageDown:scheduleOffset+scheduleSpan,Home:0,End:scheduleTotalMinutes-scheduleSpan};
    if(!Object.hasOwn(targets,event.key))return;
    event.preventDefault();seekSchedule(targets[event.key]);
  });
  new ResizeObserver(resizeScheduleViewport).observe(viewport);
}
enableScheduleSwipe();

// Zuweisung aus der Aufgabendetailansicht: bestehendes Gespann oder Fahrzeug + Gerät.
function taskAssignmentContents(task){
  const state=taskAssignment,units=activeTaskCombinations(task),newMode=state.mode==='new';
  const existing=units.length?units.map(unit=>{
    const selected=state.robotId===unit.robot.id&&state.implementId===unit.implementId;
    const toolName=unit.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===unit.implementId).name;
    const queue=dispatchTasks.filter(job=>job.robot===unit.robot.id&&job.id!==task.id).length;
    return `<label class="task-unit-card"><input type="radio" name="task-assignment-existing" value="${unit.robot.id}"${selected?' checked':''} onchange="selectExistingTaskUnit(${unit.robot.id})"><span><strong>${unit.robot.name}</strong><span>${toolName}</span><small>Im Einsatz · ${data.find(r=>r.id===unit.robot.id).area} · ${queue} Aufgaben eingeplant</small></span></label>`;
  }).join(''):'<p class="task-assignment-note">Kein passendes aktives Gespann vorhanden.</p><button type="button" class="task-assignment-secondary" onclick="setTaskAssignmentMode(\'new\')">Zugfahrzeug und Gerät auswählen</button>';
  const vehicle=compatibleRobots(task).find(robot=>robot.id===state.robotId);
  const tools=compatibleTaskImplements(task);
  const toolOptions=vehicle?.fixed?'<option value="integrated" selected>Integrierte Hackeinheit</option>':'<option value="">Anbaugerät wählen …</option>'+tools.map(tool=>{
    const conflict=vehicle?taskImplementConflict(task,vehicle.id,tool.id):'';
    return `<option value="${tool.id}"${state.implementId===tool.id?' selected':''}${conflict?' disabled':''}>${tool.name}${tool.width?' · '+tool.width:''}${conflict?' · '+conflict:''}</option>`;
  }).join('');
  return `<h2>Gespann zuweisen</h2><p class="task-assignment-note">Die Aufgabe wird hinter den bereits geplanten Aufgaben des Fahrzeugs angehängt.</p><div class="task-assignment-modes" role="group" aria-label="Gespannauswahl"><button id="task-unit-mode-existing" type="button" aria-pressed="${!newMode}" onclick="setTaskAssignmentMode('existing')">Aktuelles Gespann</button><button id="task-unit-mode-new" type="button" aria-pressed="${newMode}" onclick="setTaskAssignmentMode('new')">Gespann zusammenstellen</button></div><div class="task-assignment-mode-pane"${newMode?' hidden':''}>${existing}</div><div class="task-assignment-mode-pane"${newMode?'':' hidden'}><label class="task-assignment-label">Zugfahrzeug<select id="task-unit-vehicle" onchange="selectTaskAssignmentVehicle(this.value)"><option value="">Fahrzeug wählen …</option>${compatibleRobots(task).map(robot=>`<option value="${robot.id}"${state.robotId===robot.id?' selected':''}>${robot.name} · ${robot.type}</option>`).join('')}</select></label><label class="task-assignment-label">Anbaugerät<select id="task-unit-implement" onchange="selectTaskAssignmentImplement(this.value)"${!vehicle||vehicle.fixed?' disabled':''}>${toolOptions}</select></label><p class="task-assignment-note">Es werden passende Geräte angeboten. Bereits an anderen Fahrzeugen angebaute oder dafür eingeplante Geräte sind nicht auswählbar.</p></div><p id="task-assignment-summary" class="task-assignment-summary"></p><p id="task-assignment-validation" class="task-assignment-validation" role="status"></p><button id="task-assignment-save" type="button" class="primary" onclick="confirmTaskAssignment()" disabled>An Auftragsliste anhängen</button>`;
}
function updateTaskAssignmentButton(){
  const button=document.getElementById('task-overview-assign');
  button.textContent=taskAssignment.expanded?'Bearbeitung\nabbrechen':'Planung\nbearbeiten';
  button.setAttribute('aria-expanded',String(taskAssignment.expanded));
  button.onclick=taskAssignment.expanded?cancelTaskAssignment:openTaskAssignment;
}
function cancelTaskAssignment(){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);
  taskAssignment={taskId:taskOverviewId,mode:task&&activeTaskCombinations(task).length?'existing':'new',robotId:task?.robot||null,implementId:task?.implementId||null,expanded:false};
  renderTaskOverview(taskOverviewId);
}
function refreshTaskAssignment(focusId=null){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId),panel=document.getElementById('task-assignment-panel');
  if(!task||!panel)return;
  panel.innerHTML=taskAssignmentContents(task);panel.hidden=!taskAssignment.expanded;
  updateTaskAssignmentButton();
  updateTaskAssignmentSummary();
  if(focusId)document.getElementById(focusId)?.focus();
}
function openTaskAssignment(){
  if(userDemoSignedOut||!dispatchTasks.some(task=>task.id===taskOverviewId))return;
  taskAssignment.expanded=true;refreshTaskAssignment();
  document.getElementById('task-assignment-panel').scrollIntoView({block:'start',behavior:userAccount.reduceMotion?'auto':'smooth'});
  document.getElementById('task-unit-mode-'+taskAssignment.mode).focus({preventScroll:true});
}
function setTaskAssignmentMode(mode){
  if(!['new','existing'].includes(mode))return;
  taskAssignment.mode=mode;taskAssignment.robotId=null;taskAssignment.implementId=null;
  refreshTaskAssignment('task-unit-mode-'+mode);
}
function selectExistingTaskUnit(robotId){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task)return;
  const unit=activeTaskCombinations(task).find(item=>item.robot.id===robotId);if(!unit)return;
  taskAssignment.robotId=unit.robot.id;taskAssignment.implementId=unit.implementId;if(!task.plannedStart)taskAssignment.plannedStart=suggestedDispatchStart(task,unit.robot.id);updateTaskAssignmentSummary();
}
function selectTaskAssignmentVehicle(value){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task)return;
  const vehicle=compatibleRobots(task).find(robot=>robot.id===Number(value));
  taskAssignment.robotId=vehicle?.id||null;taskAssignment.implementId=vehicle?.fixed?'integrated':null;taskAssignment.plannedStart=vehicle?suggestedDispatchStart(task,vehicle.id):suggestedDispatchStart(task);
  refreshTaskAssignment('task-unit-vehicle');
}
function selectTaskAssignmentImplement(id){taskAssignment.implementId=id||null;updateTaskAssignmentSummary();}
function updateTaskAssignmentSummary(){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task)return;
  const valid=validTaskCombination(task,taskAssignment.robotId,taskAssignment.implementId);
  const button=document.getElementById('task-assignment-save');if(!button)return;
  button.disabled=!valid;
  const summary=document.getElementById('task-assignment-summary');
  if(!valid){summary.textContent='Wähle ein passendes Gespann für diese Aufgabe.';return;}
  const robot=dispatchRobots.find(r=>r.id===taskAssignment.robotId),queue=dispatchTasks.filter(job=>job.robot===robot.id&&job.id!==task.id);
  const tool=taskAssignment.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===taskAssignment.implementId).name;
  summary.textContent=`${robot.name} + ${tool} · Position ${queue.length+1} am Listenende${queue.length?' · nach '+queue.length+' geplanten Aufgaben':''}.`;
}
function confirmTaskAssignment(){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task||userDemoSignedOut)return;
  const robotId=taskAssignment.robotId,implementId=taskAssignment.implementId;
  if(!validTaskCombination(task,robotId,implementId)){
    document.getElementById('task-assignment-validation').textContent='Das Gespann passt nicht mehr zur Aufgabe oder das Gerät ist anderweitig eingeplant. Bitte erneut auswählen.';return;
  }
  const robot=dispatchRobots.find(item=>item.id===robotId),currentImplement=robot.fixed?'integrated':fleetMountedImplements[robotId],hasAlert=Boolean(robotSystemAlert(robotId));
  if(hasAlert||currentImplement!==implementId){
    requestDispatchTaskDrop(task.id,robotId,null,implementId,()=>{
      taskAssignment.expanded=false;renderTaskOverview(task.id);
      const position=dispatchTasks.filter(job=>job.robot===robotId).findIndex(job=>job.id===task.id)+1;
      document.getElementById('task-assignment-status').textContent=`Aufgabe an Position ${position} bei ${robotDisplayName(robotId)} angehängt.`;
    });
    return;
  }
  if(!assignDispatchTask(task.id,robotId,implementId)){document.getElementById('task-assignment-validation').textContent='Das Gespann passt nicht mehr zur Aufgabe oder das Gerät ist anderweitig eingeplant. Bitte erneut auswählen.';return;}
  taskAssignment.expanded=false;renderTaskOverview(task.id);
  const position=dispatchTasks.filter(job=>job.robot===robotId).findIndex(job=>job.id===task.id)+1;
  document.getElementById('task-assignment-status').textContent=`Aufgabe an Position ${position} bei ${robotDisplayName(robotId)} angehängt.`;
}

// Lokaler Planvorschlag: Prioritäten, Geräte bündeln und kurze Fahrten. Keine globale Optimalitätsgarantie.
function taskAssignmentContents(task){
  const state=taskAssignment,units=activeTaskCombinations(task),newMode=state.mode==='new';
  const existing=units.length?units.map(unit=>{const selected=state.robotId===unit.robot.id&&state.implementId===unit.implementId,toolName=unit.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===unit.implementId)?.name||'Passendes Anbaugerät',queue=dispatchTasks.filter(job=>job.robot===unit.robot.id&&job.id!==task.id).length;return `<label class="task-unit-card"><input type="radio" name="task-assignment-existing" value="${unit.robot.id}"${selected?' checked':''} onchange="selectExistingTaskUnit(${unit.robot.id})"><span><strong>${escapeHtml(unit.robot.name)}</strong><span>${escapeHtml(toolName)}</span><small>${escapeHtml(data.find(r=>r.id===unit.robot.id)?.area||'Im Einsatz')} · ${queue} Aufgaben eingeplant</small></span></label>`;}).join(''):'<p class="task-assignment-note">Kein passendes aktives Gespann vorhanden.</p>';
  const vehicle=compatibleRobots(task).find(robot=>robot.id===state.robotId),tools=compatibleTaskImplements(task),toolOptions=vehicle?.fixed?'<option value="integrated" selected>Integrierte Hackeinheit</option>':'<option value="">Anbaugerät wählen …</option>'+tools.map(tool=>`<option value="${escapeHtml(tool.id)}"${state.implementId===tool.id?' selected':''}>${escapeHtml(tool.name)}${tool.width?' · '+tool.width:''}</option>`).join('');
  return `<h2>Gespann zuweisen und Auftrag in Einsatzplan eintragen</h2><p class="task-assignment-note">Gespann und Zeit festlegen. Der Vorschlag berücksichtigt Priorität, KI-Planung und die vorhandene Fahrzeugbelegung.</p><div class="task-assignment-modes" role="group" aria-label="Gespannauswahl"><button id="task-unit-mode-existing" type="button" aria-pressed="${!newMode}" onclick="setTaskAssignmentMode('existing')">Aktuelles Gespann</button><button id="task-unit-mode-new" type="button" aria-pressed="${newMode}" onclick="setTaskAssignmentMode('new')">Gespann zusammenstellen</button></div><div class="task-assignment-mode-pane"${newMode?' hidden':''}>${existing}</div><div class="task-assignment-mode-pane"${newMode?'':' hidden'}><label class="task-assignment-label">Zugfahrzeug<select id="task-unit-vehicle" onchange="selectTaskAssignmentVehicle(this.value)"><option value="">Fahrzeug wählen …</option>${compatibleRobots(task).map(robot=>`<option value="${robot.id}"${state.robotId===robot.id?' selected':''}>${escapeHtml(robot.name)} · ${escapeHtml(robot.type)}</option>`).join('')}</select></label><label class="task-assignment-label">Anbaugerät<select id="task-unit-implement" onchange="selectTaskAssignmentImplement(this.value)"${!vehicle||vehicle.fixed?' disabled':''}>${toolOptions}</select></label></div><label class="task-assignment-label">Geplanter Beginn<input id="task-assignment-time" type="time" value="${dispatchTimeValue(state.plannedStart??suggestedDispatchStart(task,state.robotId))}" onchange="updateTaskAssignmentTime(this.value)"></label><p id="task-assignment-summary" class="task-assignment-summary"></p><p id="task-assignment-validation" class="task-assignment-validation" role="status"></p><button id="task-assignment-save" type="button" class="primary" onclick="confirmTaskAssignment()" disabled>In Einsatzplan einplanen</button>`;
}
function openTaskAssignment(){const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(userDemoSignedOut||!task)return;const schedule=task.robot?buildRobotSchedule(dispatchRobots.find(robot=>robot.id===task.robot)):null,work=schedule?.segments.find(segment=>segment.kind==='work'&&segment.task.id===task.id),planned=task.plannedStart??work?.start??suggestedDispatchStart(task,task.robot);taskAssignment={...taskAssignment,taskId:task.id,mode:task.robot?'existing':taskAssignment.mode,robotId:task.robot||taskAssignment.robotId,implementId:task.implementId||taskAssignment.implementId,plannedStart:planned,plannedDate:task.plannedDate||dispatchDateForAbsolute(planned),expanded:true};refreshTaskAssignment();document.getElementById('task-assignment-panel')?.scrollIntoView({block:'start',behavior:userAccount.reduceMotion?'auto':'smooth'});document.getElementById('task-unit-mode-'+taskAssignment.mode)?.focus({preventScroll:true});}
function updateTaskAssignmentTime(value){taskAssignment.plannedStart=dispatchAbsoluteFromDateTime(taskAssignment.plannedDate||dispatchDate,value);updateTaskAssignmentSummary();}
function updateTaskAssignmentDate(value){taskAssignment.plannedDate=value;const input=document.getElementById('task-assignment-time');taskAssignment.plannedStart=dispatchAbsoluteFromDateTime(value,input?.value);updateTaskAssignmentSummary();}
function updateTaskAssignmentSummary(){const task=dispatchTasks.find(job=>job.id===taskOverviewId),button=document.getElementById('task-assignment-save'),summary=document.getElementById('task-assignment-summary'),validation=document.getElementById('task-assignment-validation');if(!task||!button||!summary||!validation)return;const valid=validTaskCombination(task,taskAssignment.robotId,taskAssignment.implementId);button.disabled=!valid;if(!valid){summary.textContent='Wähle ein passendes Gespann für diese Aufgabe.';validation.textContent='';return;}const robot=dispatchRobots.find(item=>item.id===taskAssignment.robotId),tool=taskAssignment.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(item=>item.id===taskAssignment.implementId)?.name||'Passendes Anbaugerät',planned=Number(taskAssignment.plannedStart),conflict=dispatchPlanConflict(task,robot.id,planned,taskAssignment.implementId);summary.textContent=`${robot.name} + ${tool} · ${dispatchTimeValue(planned)} Uhr`;validation.textContent=conflict?`Zeitkollision: ${dispatchTimeValue(planned)} Uhr ist nicht frei. Empfehlung: ${dispatchTimeValue(conflict.recommendation)} Uhr.`:'';}
function confirmTaskAssignment(){const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task||userDemoSignedOut)return;const robotId=taskAssignment.robotId,implementId=taskAssignment.implementId,plannedStart=Number(taskAssignment.plannedStart);if(!validTaskCombination(task,robotId,implementId)){document.getElementById('task-assignment-validation').textContent='Das Gespann passt nicht mehr zur Aufgabe. Bitte erneut auswählen.';return;}task.plannedStart=Number.isFinite(plannedStart)?plannedStart:suggestedDispatchStart(task,robotId);const robot=dispatchRobots.find(item=>item.id===robotId),currentImplement=robot.fixed?'integrated':fleetMountedImplements[robotId],hasAlert=Boolean(robotSystemAlert(robotId));const complete=()=>{taskAssignment.expanded=false;renderTaskOverview(task.id);document.getElementById('task-assignment-status').textContent=`Auftrag um ${dispatchTimeValue(task.plannedStart)} Uhr bei ${robotDisplayName(robotId)} eingeplant.`;};if(hasAlert||currentImplement!==implementId){requestDispatchTaskDrop(task.id,robotId,null,implementId,complete);return;}if(!assignDispatchTask(task.id,robotId,implementId,task.plannedStart)){document.getElementById('task-assignment-validation').textContent='Das Gespann ist nicht mehr verfügbar.';return;}complete();}
function taskAssignmentContents(task){
  const state=taskAssignment,units=activeTaskCombinations(task),newMode=state.mode==='new',selectedRobot=compatibleRobots(task).find(robot=>robot.id===state.robotId),selectedTool=fleetImplements.find(tool=>tool.id===state.implementId),planned=Number.isFinite(Number(state.plannedStart))?Number(state.plannedStart):suggestedDispatchStart(task,state.robotId),date=state.plannedDate||dispatchDateForAbsolute(planned);
  if(!state.plannedDate)state.plannedDate=date;
  if(!Number.isFinite(state.plannedStart))state.plannedStart=planned;
  const existing=units.length?units.map(unit=>{const selected=state.robotId===unit.robot.id&&state.implementId===unit.implementId,toolName=unit.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===unit.implementId)?.name||'Passendes Anbaugerät',queue=dispatchTasks.filter(job=>job.robot===unit.robot.id&&job.id!==task.id).length;return `<label class="task-unit-card"><input type="radio" name="task-assignment-existing" value="${unit.robot.id}"${selected?' checked':''} onchange="selectExistingTaskUnit(${unit.robot.id})"><span><strong>${escapeHtml(unit.robot.name)}</strong><span>${escapeHtml(toolName)}</span><small>${escapeHtml(data.find(r=>r.id===unit.robot.id)?.area||'Im Einsatz')} · ${queue} Aufgaben eingeplant</small></span></label>`;}).join(''):'<p class="task-assignment-note">Kein passendes aktives Gespann vorhanden.</p>';
  const robotOptions=compatibleRobots(task).map(robot=>{const alert=robotSystemAlert(robot.id),busy=dispatchTasks.some(job=>job.id!==task.id&&job.robot===robot.id);return `<button type="button" class="task-choice-option" onclick="selectTaskAssignmentVehicle(${robot.id})"><img src="${escapeHtml(robot.image)}" alt=""><span><strong>${escapeHtml(robot.name)}</strong><small>${escapeHtml(robot.type)} · ${alert?escapeHtml(alert.message):busy?'Belegt · weitere Aufgaben':'Frei'}</small></span></button>`;}).join('');
  const toolOptions=compatibleTaskImplements(task).map(tool=>{const conflict=selectedRobot?taskImplementConflict(task,selectedRobot.id,tool.id):'';return `<button type="button" class="task-choice-option"${conflict?' disabled':''} onclick="selectTaskAssignmentImplement('${escapeHtml(tool.id)}')"><img src="${escapeHtml(tool.image)}" alt=""><span><strong>${escapeHtml(tool.name)}</strong><small>${escapeHtml(tool.type)}${tool.width?' · '+escapeHtml(tool.width):''} · ${conflict?'Belegt':'Frei'}</small></span></button>`;}).join('');
  const picker=(label,value,options,empty)=>`<div class="task-assignment-choice-row"><strong>${label}: ${value?escapeHtml(value):'Noch nicht ausgewählt'}</strong><details class="task-assignment-picker"><summary>${label} wählen</summary><div class="task-choice-popover">${options||`<p>${empty}</p>`}</div></details></div>`;
  const choices=newMode?`<div class="task-assignment-choice-list">${picker('Roboter',selectedRobot?.name,robotOptions,'Kein passender Roboter verfügbar.')}${picker('Anbaugerät',selectedTool?.name,toolOptions,'Kein passendes Anbaugerät verfügbar.')}</div>`:`<div class="task-assignment-mode-pane">${existing}</div>`;
  return `<h2>Gespann zuweisen und Auftrag in Einsatzplan eintragen</h2><p class="task-assignment-note">Gespann, Datum und Zeit festlegen. Der Vorschlag berücksichtigt Priorität, KI-Planung und die vorhandene Fahrzeugbelegung.</p><div class="task-assignment-modes" role="group" aria-label="Gespannauswahl"><button id="task-unit-mode-existing" type="button" aria-pressed="${!newMode}" onclick="setTaskAssignmentMode('existing')">Aktuelles Gespann</button><button id="task-unit-mode-new" type="button" aria-pressed="${newMode}" onclick="setTaskAssignmentMode('new')">Gespann zusammenstellen</button></div>${choices}<label class="task-assignment-label task-assignment-date-label">Geplanter Beginn<input id="task-assignment-date" type="date" value="${date}" onchange="updateTaskAssignmentDate(this.value)"></label><label class="task-assignment-label task-assignment-time-label">Uhrzeit<input id="task-assignment-time" type="time" value="${minuteClock(planned)}" onchange="updateTaskAssignmentTime(this.value)"></label><p id="task-assignment-summary" class="task-assignment-summary"></p><p id="task-assignment-validation" class="task-assignment-validation" role="status"></p><button id="task-assignment-save" type="button" class="primary" onclick="confirmTaskAssignment()" disabled>In Einsatzplan einplanen</button>`;
}
function updateTaskAssignmentSummary(){const task=dispatchTasks.find(job=>job.id===taskOverviewId),button=document.getElementById('task-assignment-save'),summary=document.getElementById('task-assignment-summary'),validation=document.getElementById('task-assignment-validation');if(!task||!button||!summary||!validation)return;const valid=validTaskCombination(task,taskAssignment.robotId,taskAssignment.implementId),planned=Number(taskAssignment.plannedStart),hasDate=validDispatchDate(taskAssignment.plannedDate);button.disabled=!valid||!Number.isFinite(planned)||!hasDate;if(!valid){summary.textContent='Wähle Roboter und Anbaugerät aus.';validation.textContent='';return;}const robot=dispatchRobots.find(item=>item.id===taskAssignment.robotId),tool=taskAssignment.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(item=>item.id===taskAssignment.implementId)?.name||'Passendes Anbaugerät',conflict=dispatchPlanConflict(task,robot.id,planned,taskAssignment.implementId);summary.textContent=`${robot.name} + ${tool} · ${taskAssignment.plannedDate} · ${minuteClock(planned)} Uhr`;validation.textContent=conflict?`Zeitkollision: ${minuteClock(planned)} Uhr ist nicht frei. Empfehlung: ${minuteClock(conflict.recommendation)} Uhr.`:'';}
function confirmTaskAssignment(){const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task||userDemoSignedOut)return;const robotId=taskAssignment.robotId,implementId=taskAssignment.implementId,plannedStart=Number(taskAssignment.plannedStart);if(!validTaskCombination(task,robotId,implementId)||!validDispatchDate(taskAssignment.plannedDate)||!Number.isFinite(plannedStart)){document.getElementById('task-assignment-validation').textContent='Bitte Roboter, Anbaugerät, Datum und Uhrzeit auswählen.';return;}const conflict=dispatchPlanConflict(task,robotId,plannedStart,implementId);if(conflict&&!taskAssignment.conflictConfirmed){taskAssignment.conflictConfirmed=true;openTaskPlanningConflict(task,robotId,plannedStart,conflict);return;}taskAssignment.conflictConfirmed=false;task.plannedStart=plannedStart;task.plannedDate=taskAssignment.plannedDate;const robot=dispatchRobots.find(item=>item.id===robotId),currentImplement=robot.fixed?'integrated':fleetMountedImplements[robotId],hasAlert=Boolean(robotSystemAlert(robotId));const complete=()=>{taskAssignment.expanded=false;renderTaskOverview(task.id);document.getElementById('task-assignment-status').textContent=`Auftrag am ${task.plannedDate} um ${minuteClock(task.plannedStart)} Uhr bei ${robotDisplayName(robotId)} eingeplant.`;};if(hasAlert||currentImplement!==implementId){requestDispatchTaskDrop(task.id,robotId,null,implementId,complete);return;}if(!assignDispatchTask(task.id,robotId,implementId,plannedStart)){document.getElementById('task-assignment-validation').textContent='Das Gespann ist nicht mehr verfügbar.';return;}complete();}
function openTaskPlanningConflict(task,robotId,plannedStart,conflict){
  let dialog=document.getElementById('task-planning-conflict-dialog');
  if(!dialog){dialog=document.createElement('dialog');dialog.id='task-planning-conflict-dialog';dialog.className='task-planning-conflict-dialog';document.body.append(dialog);}
  const blocker=dispatchTasks.filter(item=>item.id!==task.id&&item.robot===robotId).find(item=>{const schedule=buildRobotSchedule(dispatchRobots.find(robot=>robot.id===robotId),[item]);const work=schedule.segments.find(segment=>segment.kind==='work'&&segment.task.id===item.id);return work&&work.start+work.duration>plannedStart;});
  dialog.innerHTML=`<div class="task-planning-conflict-content"><h2>Zeitkollision im Einsatzplan</h2><p><strong>${escapeHtml(taskDisplayName(task))}</strong> überschneidet sich bei ${minuteClock(plannedStart)} Uhr mit einem bestehenden Auftrag${blocker?` <strong>${escapeHtml(taskDisplayName(blocker))}</strong>`:''}.</p><p>Welcher Auftrag soll priorisiert werden?</p><div class="task-planning-conflict-actions"><button type="button" class="task-delete-cancel" onclick="cancelTaskPlanningConflict()">Abbrechen</button><button type="button" class="primary" onclick="confirmTaskPlanningConflict('existing')">Bestehenden Auftrag priorisieren</button><button type="button" class="primary" onclick="confirmTaskPlanningConflict('current')">Diesen Auftrag priorisieren</button></div></div>`;
  dialog._conflict={task,robotId,plannedStart,recommendation:conflict.recommendation};dialog.showModal();
}
function cancelTaskPlanningConflict(){document.getElementById('task-planning-conflict-dialog')?.close();taskAssignment.conflictConfirmed=false;}
function confirmTaskPlanningConflict(priority){const dialog=document.getElementById('task-planning-conflict-dialog'),conflict=dialog?._conflict;if(!conflict)return;dialog.close();taskAssignment.conflictConfirmed=true;if(priority==='existing')taskAssignment.plannedStart=conflict.recommendation;confirmTaskAssignment();}
function taskAssignmentContents(task){
  const state=taskAssignment,units=activeTaskCombinations(task),newMode=state.mode==='new',selectedRobot=compatibleRobots(task).find(robot=>robot.id===state.robotId),selectedTool=state.implementId==='integrated'?{name:'Integrierte Hackeinheit'}:fleetImplements.find(tool=>tool.id===state.implementId),planned=Number.isFinite(Number(state.plannedStart))?Number(state.plannedStart):suggestedDispatchStart(task,state.robotId),date=state.plannedDate||dispatchDateForAbsolute(planned);
  state.plannedDate=state.plannedDate||date;state.plannedStart=Number.isFinite(Number(state.plannedStart))?Number(state.plannedStart):planned;
  const existing=units.length?units.map(unit=>{const selected=state.robotId===unit.robot.id&&state.implementId===unit.implementId,toolName=unit.implementId==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===unit.implementId)?.name||'Passendes Anbaugerät';return `<label class="task-unit-card"><input type="radio" name="task-assignment-existing" value="${unit.robot.id}"${selected?' checked':''} onchange="selectExistingTaskUnit(${unit.robot.id})"><span><strong>${escapeHtml(unit.robot.name)}</strong><span>${escapeHtml(toolName)}</span><small>${escapeHtml(data.find(r=>r.id===unit.robot.id)?.area||'Im Einsatz')}</small></span></label>`;}).join(''):'<p class="task-assignment-note">Kein passendes aktives Gespann vorhanden.</p>';
  const robotLabel=selectedRobot?.name||'Noch nicht ausgewählt',toolLabel=selectedTool?.name||'Noch nicht ausgewählt';
  const choices=newMode?`<div class="task-assignment-choice-list"><div class="task-assignment-choice-row"><strong>Roboter: ${escapeHtml(robotLabel)}</strong><button type="button" class="task-assignment-popup-button" onclick="openTaskAssignmentRobotDialog()">Roboter wählen</button></div><div class="task-assignment-choice-row"><strong>Anbaugerät: ${escapeHtml(toolLabel)}</strong><button type="button" class="task-assignment-popup-button"${selectedRobot?'':' disabled'} onclick="openTaskAssignmentEquipmentDialog()">Anbaugerät wählen</button></div></div>`:`<div class="task-assignment-mode-pane">${existing}</div>`;
  return `<h2>Gespann zuweisen und Auftrag in Einsatzplan eintragen</h2><p class="task-assignment-note">Gespann, Datum und Zeit festlegen. Der Vorschlag berücksichtigt Priorität, KI-Planung und die vorhandene Fahrzeugbelegung.</p><div class="task-assignment-modes" role="group" aria-label="Gespannauswahl"><button id="task-unit-mode-existing" type="button" aria-pressed="${!newMode}" onclick="setTaskAssignmentMode('existing')">Aktuelles Gespann</button><button id="task-unit-mode-new" type="button" aria-pressed="${newMode}" onclick="setTaskAssignmentMode('new')">Gespann zusammenstellen</button></div>${choices}<label class="task-assignment-label task-assignment-date-label">Geplanter Beginn<input id="task-assignment-date" type="date" value="${date}" onchange="updateTaskAssignmentDate(this.value)"></label><label class="task-assignment-label task-assignment-time-label">Uhrzeit<input id="task-assignment-time" type="time" value="${minuteClock(state.plannedStart)}" onchange="updateTaskAssignmentTime(this.value)"></label><p id="task-assignment-summary" class="task-assignment-summary"></p><p id="task-assignment-validation" class="task-assignment-validation" role="status"></p><button id="task-assignment-save" type="button" class="primary" onclick="confirmTaskAssignment()" disabled>In Einsatzplan einplanen</button>`;
}
function openTaskAssignmentEquipmentDialog(){const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task||!taskAssignment.robotId)return;pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,beforeTaskId:null,task,tools:dispatchDropTools(task,taskAssignment.robotId,dispatchTasks.filter(item=>item.id!==task.id)),preferredImplementId:taskAssignment.implementId,onComplete:null,assignment:true,assignmentType:'implement'};openDispatchDropEquipmentDialog();}
function openTaskAssignmentRobotDialog(){const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task)return;const dialog=document.getElementById('dispatch-drop-dialog'),group=document.getElementById('dispatch-drop-equipment-group'),robotOptions=compatibleRobots(task).map(robot=>{const alert=robotSystemAlert(robot.id),busy=dispatchTasks.some(item=>item.id!==task.id&&item.robot===robot.id);return `<button type="button" class="dispatch-robot-choice" onclick="selectTaskAssignmentRobot(${robot.id})"><img src="${escapeHtml(robot.image)}" alt=""><span><strong>${escapeHtml(robot.name)}</strong><small>${escapeHtml(robot.type)} · ${alert?escapeHtml(alert.message):busy?'Belegt · weitere Aufgaben':'Frei'}</small></span></button>`;}).join('');pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,task,assignment:true,assignmentType:'robot'};document.getElementById('dispatch-drop-title').textContent='Roboter auswählen';document.getElementById('dispatch-drop-message').textContent='Wähle einen passenden und verfügbaren Roboter für diesen Auftrag.';group.hidden=false;group.innerHTML=`<div class="dispatch-robot-choice-list">${robotOptions}</div>`;document.getElementById('dispatch-drop-confirm').hidden=true;document.querySelector('.dispatch-confirm-back').textContent='Abbrechen';dialog.showModal();}
function selectTaskAssignmentRobot(robotId){const task=dispatchTasks.find(item=>item.id===taskOverviewId),robot=compatibleRobots(task||{}).find(item=>item.id===robotId);if(!robot)return;taskAssignment.robotId=robot.id;taskAssignment.implementId=robot.fixed?'integrated':null;pendingDispatchDrop=null;document.getElementById('dispatch-drop-dialog')?.close();refreshTaskAssignment();updateTaskAssignmentSummary();}
const originalConfirmDispatchTaskDrop=confirmDispatchTaskDrop;
function confirmDispatchTaskDrop(){if(pendingDispatchDrop?.assignment){if(pendingDispatchDrop.assignmentType==='robot'){selectTaskAssignmentRobot(pendingDispatchDrop.robotId);return;}const implementId=document.getElementById('dispatch-drop-equipment').value;if(!pendingDispatchDrop.tools.includes(implementId))return;taskAssignment.implementId=implementId;pendingDispatchDrop=null;document.getElementById('dispatch-drop-dialog')?.close();refreshTaskAssignment();updateTaskAssignmentSummary();return;}return originalConfirmDispatchTaskDrop();}
function openTaskAssignmentRobotDialog(){const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task)return;const dialog=document.getElementById('dispatch-drop-dialog'),group=document.getElementById('dispatch-drop-equipment-group');let list=document.getElementById('dispatch-drop-robot-list');if(!list){list=document.createElement('div');list.id='dispatch-drop-robot-list';list.className='dispatch-robot-choice-list';group.append(list);}list.innerHTML=compatibleRobots(task).map(robot=>{const alert=robotSystemAlert(robot.id),busy=dispatchTasks.some(item=>item.id!==task.id&&item.robot===robot.id);return `<button type="button" class="dispatch-robot-choice" onclick="selectTaskAssignmentRobot(${robot.id})"><img src="${escapeHtml(robot.image)}" alt=""><span><strong>${escapeHtml(robot.name)}</strong><small>${escapeHtml(robot.type)} · ${alert?escapeHtml(alert.message):busy?'Belegt · weitere Aufgaben':'Frei'}</small></span></button>`;}).join('');[...group.children].forEach(child=>{child.hidden=child!==list;});pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,task,assignment:true,assignmentType:'robot'};document.getElementById('dispatch-drop-title').textContent='Roboter auswählen';document.getElementById('dispatch-drop-message').textContent='Wähle einen passenden und verfügbaren Roboter für diesen Auftrag.';document.getElementById('dispatch-drop-confirm').hidden=true;document.querySelector('.dispatch-confirm-back').textContent='Abbrechen';dialog.showModal();}
function openTaskAssignmentEquipmentDialog(){const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task||!taskAssignment.robotId)return;const group=document.getElementById('dispatch-drop-equipment-group'),list=document.getElementById('dispatch-drop-robot-list');if(list)list.remove();[...group.children].forEach(child=>{child.hidden=false;});pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,beforeTaskId:null,task,tools:dispatchDropTools(task,taskAssignment.robotId,dispatchTasks.filter(item=>item.id!==task.id)),preferredImplementId:taskAssignment.implementId,onComplete:null,assignment:true,assignmentType:'implement'};openDispatchDropEquipmentDialog();}
function copyDispatchTasks(tasks){return tasks.map(task=>({...task}));}
function confirmTaskAssignment(){
  const task=dispatchTasks.find(job=>job.id===taskOverviewId);if(!task||userDemoSignedOut)return;
  const robotId=taskAssignment.robotId,implementId=taskAssignment.implementId,plannedStart=Number(taskAssignment.plannedStart);
  if(!validTaskCombination(task,robotId,implementId)||!validDispatchDate(taskAssignment.plannedDate)||!Number.isFinite(plannedStart)){document.getElementById('task-assignment-validation').textContent='Bitte Roboter, Anbaugerät, Datum und Uhrzeit auswählen.';return;}
  const conflict=dispatchPlanConflict(task,robotId,plannedStart,implementId);
  if(conflict&&!taskAssignment.conflictConfirmed){taskAssignment.conflictConfirmed=true;openTaskPlanningConflict(task,robotId,plannedStart,conflict);return;}
  taskAssignment.conflictConfirmed=false;task.plannedStart=plannedStart;task.plannedDate=taskAssignment.plannedDate;
  const robot=dispatchRobots.find(item=>item.id===robotId),complete=()=>{taskAssignment.expanded=false;renderTaskOverview(task.id);document.getElementById('task-assignment-status').textContent=`Auftrag am ${task.plannedDate} um ${minuteClock(task.plannedStart)} Uhr bei ${robotDisplayName(robotId)} eingeplant.`;};
  const alert=robotSystemAlert(robotId);
  if(alert&&!taskAssignment.faultConfirmed){
    taskAssignment.faultConfirmed=false;
    pendingDispatchDrop={taskId:task.id,robotId,beforeTaskId:null,task,tools:dispatchDropTools(task,robotId,dispatchTasks.filter(item=>item.id!==task.id)),preferredImplementId:implementId,onComplete:complete,equipmentDisposition:'transfer',assignment:true,assignmentType:'fault'};
    document.getElementById('dispatch-drop-title').textContent='Aktive Roboterstörung';
    document.getElementById('dispatch-drop-message').textContent=`${robot.name} hat eine aktive ${alert.severity==='error'?'Störung':'Warnung'}: ${alert.message}. Die Aufgabe kann eingeplant werden, aber der Einsatz kann bis zur Behebung beeinträchtigt oder blockiert sein. Möchtest du trotzdem fortfahren?`;
    document.getElementById('dispatch-drop-equipment-group').hidden=true;document.getElementById('dispatch-drop-confirm').hidden=false;document.getElementById('dispatch-drop-confirm').textContent='Trotzdem zuweisen';document.querySelector('.dispatch-confirm-back').textContent='Abbrechen';document.getElementById('dispatch-drop-dialog').showModal();return;
  }
  const currentImplement=robot.fixed?'integrated':fleetMountedImplements[robotId];
  if(currentImplement!==implementId){pendingDispatchDrop={taskId:task.id,robotId,beforeTaskId:null,task,tools:dispatchDropTools(task,robotId,dispatchTasks.filter(item=>item.id!==task.id)),preferredImplementId:implementId,onComplete:complete,equipmentDisposition:'transfer'};completeDispatchTaskDrop(implementId);return;}
  if(!assignDispatchTask(task.id,robotId,implementId,plannedStart)){document.getElementById('task-assignment-validation').textContent='Das Gespann ist nicht mehr verfügbar.';return;}complete();
}
function taskAssignmentRobotStatus(robotId,taskId){
  const robot=dispatchRobots.find(item=>item.id===Number(robotId));if(!robot)return '';
  const alert=robotSystemAlert(robot.id),jobs=dispatchTasks.filter(item=>item.robot===robot.id&&item.id!==taskId),schedule=buildRobotSchedule(robot,jobs),work=schedule.segments.filter(segment=>segment.kind==='work');
  const planning=work.length?`Verplant: ${work.length} Auftrag${work.length===1?'':'e'} · bis ${dispatchTimeValue(schedule.end)} Uhr`:'Frei für diesen Auftrag';
  return alert?`${alert.severity==='error'?'Fehler':'Warnung'}: ${alert.message} · ${planning}`:planning;
}
function updateTaskAssignmentRobotPreview(){
  const select=document.getElementById('task-assignment-robot-select'),image=document.getElementById('task-assignment-robot-image'),caption=document.getElementById('task-assignment-robot-caption'),status=document.getElementById('task-assignment-robot-status');
  const robot=dispatchRobots.find(item=>item.id===Number(select?.value));if(!robot||!image||!caption||!status)return;
  image.src=robot.image;image.alt=robot.name;caption.textContent=robot.name;status.textContent=taskAssignmentRobotStatus(robot.id,taskOverviewId);
}
function openTaskAssignmentRobotDialog(){
  const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task)return;
  const dialog=document.getElementById('dispatch-drop-dialog'),equipmentGroup=document.getElementById('dispatch-drop-equipment-group');let group=document.getElementById('task-assignment-robot-group');
  if(!group){group=document.createElement('div');group.id='task-assignment-robot-group';group.className='dispatch-robot-dialog-group';group.innerHTML='<label for="task-assignment-robot-select">Roboter für diesen Auftrag</label><select id="task-assignment-robot-select"></select><figure class="dispatch-drop-equipment-preview"><img id="task-assignment-robot-image" src="" alt=""><figcaption id="task-assignment-robot-caption"></figcaption></figure><p id="task-assignment-robot-status" class="dispatch-robot-dialog-status"></p>';equipmentGroup.after(group);}
  const select=group.querySelector('select');select.innerHTML=compatibleRobots(task).map(robot=>`<option value="${robot.id}"${robot.id===taskAssignment.robotId?' selected':''}>${escapeHtml(robot.name)} · ${escapeHtml(robot.type)}</option>`).join('');select.onchange=updateTaskAssignmentRobotPreview;
  equipmentGroup.hidden=true;group.hidden=false;pendingDispatchDrop={taskId:task.id,robotId:Number(select.value),task,assignment:true,assignmentType:'robot'};document.getElementById('dispatch-drop-title').textContent='Roboter auswählen';document.getElementById('dispatch-drop-message').textContent='Wähle einen passenden Roboter für diesen Auftrag.';document.getElementById('dispatch-drop-confirm').hidden=false;document.getElementById('dispatch-drop-confirm').textContent='Roboter auswählen';document.querySelector('.dispatch-confirm-back').textContent='Abbrechen';updateTaskAssignmentRobotPreview();dialog.showModal();
}
function openTaskAssignmentEquipmentDialog(){
  const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task||!taskAssignment.robotId)return;
  document.getElementById('task-assignment-robot-group')?.setAttribute('hidden','');document.getElementById('dispatch-drop-equipment-group').hidden=false;document.getElementById('dispatch-drop-confirm').hidden=false;document.getElementById('dispatch-drop-confirm').textContent='Anbaugerät auswählen und zuweisen';document.querySelector('.dispatch-confirm-back').textContent='Zurück und anderen Roboter zuteilen';
  pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,beforeTaskId:null,task,tools:dispatchDropTools(task,taskAssignment.robotId,dispatchTasks.filter(item=>item.id!==task.id)),preferredImplementId:taskAssignment.implementId,onComplete:null,assignment:true,assignmentType:'implement'};openDispatchDropEquipmentDialog();
}
function openTaskAssignmentRobotDialog(){const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task)return;const dialog=document.getElementById('dispatch-drop-dialog'),group=document.getElementById('dispatch-drop-equipment-group');let list=document.getElementById('dispatch-drop-robot-list');if(!list){list=document.createElement('div');list.id='dispatch-drop-robot-list';list.className='dispatch-robot-choice-list';group.append(list);}list.innerHTML=compatibleRobots(task).map(robot=>{const alert=robotSystemAlert(robot.id),busy=dispatchTasks.some(item=>item.id!==task.id&&item.robot===robot.id);return `<button type="button" class="dispatch-robot-choice" onclick="selectTaskAssignmentRobot(${robot.id})"><img src="${escapeHtml(robot.image)}" alt=""><span><strong>${escapeHtml(robot.name)}</strong><small>${escapeHtml(robot.type)} · ${alert?escapeHtml(alert.message):busy?'Belegt · weitere Aufgaben':'Frei'}</small></span></button>`;}).join('');group.hidden=false;[...group.children].forEach(child=>{child.hidden=child!==list;});pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,task,assignment:true,assignmentType:'robot'};document.getElementById('dispatch-drop-title').textContent='Roboter auswählen';document.getElementById('dispatch-drop-message').textContent='Wähle einen passenden und verfügbaren Roboter für diesen Auftrag.';document.getElementById('dispatch-drop-confirm').hidden=true;document.querySelector('.dispatch-confirm-back').textContent='Abbrechen';dialog.showModal();}
function openTaskAssignmentEquipmentDialog(){const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task||!taskAssignment.robotId)return;const group=document.getElementById('dispatch-drop-equipment-group'),list=document.getElementById('dispatch-drop-robot-list');if(list)list.remove();[...group.children].forEach(child=>{child.hidden=false;});document.getElementById('dispatch-drop-confirm').hidden=false;document.querySelector('.dispatch-confirm-back').textContent='Zurück und anderen Roboter zuteilen';pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,beforeTaskId:null,task,tools:dispatchDropTools(task,taskAssignment.robotId,dispatchTasks.filter(item=>item.id!==task.id)),preferredImplementId:taskAssignment.implementId,onComplete:null,assignment:true,assignmentType:'implement'};openDispatchDropEquipmentDialog();}
function openTaskAssignmentRobotDialog(){
  const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task)return;
  const dialog=document.getElementById('dispatch-drop-dialog'),equipmentGroup=document.getElementById('dispatch-drop-equipment-group');let group=document.getElementById('task-assignment-robot-group');
  if(!group){group=document.createElement('div');group.id='task-assignment-robot-group';group.className='dispatch-robot-dialog-group';group.innerHTML='<label for="task-assignment-robot-select">Roboter für diesen Auftrag</label><select id="task-assignment-robot-select"></select><figure class="dispatch-drop-equipment-preview"><img id="task-assignment-robot-image" src="" alt=""><figcaption id="task-assignment-robot-caption"></figcaption></figure><p id="task-assignment-robot-status" class="dispatch-robot-dialog-status"></p>';equipmentGroup.after(group);}
  const select=group.querySelector('select');select.innerHTML=compatibleRobots(task).map(robot=>`<option value="${robot.id}"${robot.id===taskAssignment.robotId?' selected':''}>${escapeHtml(robot.name)} · ${escapeHtml(robot.type)}</option>`).join('');select.onchange=updateTaskAssignmentRobotPreview;equipmentGroup.hidden=true;group.hidden=false;pendingDispatchDrop={taskId:task.id,robotId:Number(select.value),task,assignment:true,assignmentType:'robot'};document.getElementById('dispatch-drop-title').textContent='Roboter auswählen';document.getElementById('dispatch-drop-message').textContent='Wähle einen passenden Roboter für diesen Auftrag.';document.getElementById('dispatch-drop-confirm').hidden=false;document.getElementById('dispatch-drop-confirm').textContent='Roboter auswählen';document.querySelector('.dispatch-confirm-back').textContent='Abbrechen';updateTaskAssignmentRobotPreview();dialog.showModal();
}
function openTaskAssignmentEquipmentDialog(){
  const task=dispatchTasks.find(item=>item.id===taskOverviewId);if(!task||!taskAssignment.robotId)return;
  document.getElementById('task-assignment-robot-group')?.setAttribute('hidden','');document.getElementById('dispatch-drop-equipment-group').hidden=false;document.getElementById('dispatch-drop-confirm').hidden=false;document.getElementById('dispatch-drop-confirm').textContent='Anbaugerät auswählen und zuweisen';document.querySelector('.dispatch-confirm-back').textContent='Zurück und anderen Roboter zuteilen';pendingDispatchDrop={taskId:task.id,robotId:taskAssignment.robotId,beforeTaskId:null,task,tools:dispatchDropTools(task,taskAssignment.robotId,dispatchTasks.filter(item=>item.id!==task.id)),preferredImplementId:taskAssignment.implementId,onComplete:null,assignment:true,assignmentType:'implement'};openDispatchDropEquipmentDialog();
}
function robotAvailableForSuggestion(robot){const alert=robotSystemAlert(robot.id);return alert?.severity!=='error'&&fleetOperatingStates[robot.id]?.kind!=='maintenance';}
function dispatchSequencePenalty(tasks){
  const arbeitsfolge = task => task.operation === 'Säen' ? 2 : (/^(Grubbern|Hacken)/.test(task.operation) ? 1 : 0);
  const startzeiten = new Map();
  dispatchRobots.forEach(robot => {
    buildRobotSchedule(robot, tasks.filter(task => task.robot === robot.id)).segments
      .filter(segment => segment.kind === 'work')
      .forEach(segment => startzeiten.set(segment.task.id, segment.start));
  });
  let verstosse = 0;
  const felder = [...new Set(tasks.map(task => task.field))];
  felder.forEach(field => {
    const vorbereitungen = tasks.filter(task => task.field === field && arbeitsfolge(task) === 1 && startzeiten.has(task.id));
    const aussaaten = tasks.filter(task => task.field === field && arbeitsfolge(task) === 2 && startzeiten.has(task.id));
    aussaaten.forEach(aussaat => vorbereitungen.forEach(vorbereitung => {
      if (startzeiten.get(aussaat.id) < startzeiten.get(vorbereitung.id)) verstosse++;
    }));
  });
  return verstosse;
}
function dispatchPlanMetrics(tasks){
  let setup=0,drive=0,km=0,work=0,end=480,urgency=0,invalid=0;
  const baseDate=new Date(dispatchDate+'T12:00:00').getTime();
  dispatchRobots.forEach(robot=>{
    const jobs=tasks.filter(task=>task.robot===robot.id);if(!jobs.length)return;
    if(!robotAvailableForSuggestion(robot))invalid+=jobs.length*100000;
    jobs.forEach(task=>{if(!validTaskCombination(task,robot.id,task.implementId,tasks))invalid+=1000000;});
    const schedule=buildRobotSchedule(robot,jobs);end=Math.max(end,schedule.end);
    schedule.segments.forEach(segment=>{
      if(segment.kind==='setup')setup+=segment.duration;
      if(segment.kind==='drive'){drive+=segment.duration;km+=segment.route.km;}
      if(segment.kind==='work'){
        work+=segment.duration;
        urgency+=Math.max(0,segment.start-480)*({immediate:20,week:3,month:1,flexible:.15}[segment.task.priority]??.15);
        const due=taskDeadline(segment.task);
        if(due){const limit=(new Date(due+'T12:00:00').getTime()-baseDate)/86400000*1440+1020;urgency+=Math.max(0,segment.start+segment.duration-limit)*25;}
      }
    });
  });
  const unassigned=tasks.filter(task=>!task.robot).length;
  const reihenfolge=dispatchSequencePenalty(tasks);
  return {setup,drive,km,work,end,unassigned,assigned:tasks.length-unassigned,reihenfolge,score:unassigned*1000000+invalid+reihenfolge*10000000+setup*3+drive+Math.max(0,end-480)*.2+urgency};
}
function candidatePlanTools(task,robot,tasks){
  const ids=robot.fixed?['integrated']:[task.implementId,fleetMountedImplements[robot.id],...tasks.filter(job=>job.robot===robot.id).map(job=>job.implementId),...compatibleTaskImplements(task).map(tool=>tool.id)];
  return [...new Set(ids.filter(Boolean))].filter(id=>validTaskCombination(task,robot.id,id,tasks));
}
function insertDispatchPlanTask(tasks,task,robotId,implementId,index,equipmentWaitRobotIds=[]){
  const next={...task,robot:robotId,implementId};
  if(equipmentWaitRobotIds.length)next.waitForEquipmentRobotIds=[...equipmentWaitRobotIds];else delete next.waitForEquipmentRobotIds;
  const tool=fleetImplements.find(item=>item.id===implementId);if(tool?.width)next.workingWidth=parseFloat(tool.width.replace(',','.'));
  const queue=tasks.filter(job=>job.robot===robotId),before=queue[index];
  const result=[...tasks],position=before?result.findIndex(job=>job.id===before.id):result.length;
  result.splice(position,0,next);return result;
}
function suggestDispatchTasks(source,budget=2200){
  const priorities={immediate:0,week:1,month:2,flexible:3};
  const ordered=copyDispatchTasks(source).sort((a,b)=>(priorities[a.priority]??3)-(priorities[b.priority]??3)||(taskDeadline(a)||'9999').localeCompare(taskDeadline(b)||'9999')||dispatchEquipment(a).localeCompare(dispatchEquipment(b),'de')||a.id-b.id);
  let evaluations=0,greedy=[];
  const robots=dispatchRobots.filter(robotAvailableForSuggestion);
  // Zunächst jede Aufgabe an der günstigsten Stelle eines passenden Gespanns einfügen.
  for(const task of ordered){
    let best=null,bestScore=Infinity;
    for(const robot of robots){
      const count=greedy.filter(job=>job.robot===robot.id).length;
      for(const gear of candidatePlanTools(task,robot,greedy))for(let position=0;position<=count;position++){
        if(evaluations++>=budget)break;
        const candidate=insertDispatchPlanTask(greedy,task,robot.id,gear,position),score=dispatchPlanMetrics(candidate).score;
        if(score<bestScore-.0001){best=candidate;bestScore=score;}
      }
    }
    if(!best&&evaluations>=budget){
      const fallback=[...robots].sort((a,b)=>greedy.filter(job=>job.robot===a.id).length-greedy.filter(job=>job.robot===b.id).length).map(robot=>({robot,gear:candidatePlanTools(task,robot,greedy)[0]})).find(unit=>unit.gear);
      if(fallback)best=insertDispatchPlanTask(greedy,task,fallback.robot.id,fallback.gear,greedy.filter(job=>job.robot===fallback.robot.id).length);
    }
    if(best)greedy=best;else{const pending={...task,robot:null};delete pending.implementId;greedy.push(pending);}
  }
  let best=copyDispatchTasks(source),bestScore=dispatchPlanMetrics(best).score;
  if(dispatchPlanMetrics(greedy).score<bestScore-.0001){best=greedy;bestScore=dispatchPlanMetrics(best).score;}
  // Begrenzte lokale Verbesserung: Reihenfolge, Fahrzeug und konkretes Gerät gemeinsam bewerten.
  for(let pass=0;pass<3&&evaluations<budget;pass++){
    let improved=false;
    for(const id of ordered.map(task=>task.id)){
      const task=best.find(job=>job.id===id),remaining=best.filter(job=>job.id!==id);
      let improvedPlan=null,improvedScore=bestScore;
      for(const robot of robots){
        const count=remaining.filter(job=>job.robot===robot.id).length;
        for(const gear of candidatePlanTools(task,robot,remaining))for(let position=0;position<=count;position++){
          if(evaluations++>=budget)break;
          const candidate=insertDispatchPlanTask(remaining,task,robot.id,gear,position),score=dispatchPlanMetrics(candidate).score;
          if(score<improvedScore-.0001){improvedPlan=candidate;improvedScore=score;}
        }
      }
      if(improvedPlan){best=improvedPlan;bestScore=improvedScore;improved=true;}
      if(evaluations>=budget)break;
    }
    if(!improved)break;
  }
  return best;
}
function syncDispatchPlanControls(){
  document.querySelectorAll('[data-plan-suggestion]').forEach(button=>{
    button.textContent=planProposalSnapshot?'Vorschlag zurücksetzen':'✧ KI-Vorschlag';
    button.setAttribute('aria-pressed',String(Boolean(planProposalSnapshot)));
    button.title=planProposalSnapshot?'Ursprünglichen Plan wiederherstellen':'Vorschlag nach Priorität, Geräten und Fahrwegen erstellen';
  });
  const accept=document.getElementById('accept-plan');
  accept.textContent=planAccepted?'Plan gespeichert ✓':'Einsatzplan übernehmen';
  accept.disabled=planAccepted||(!dispatchTasks.some(task=>task.robot)&&!committedDispatchPlan?.tasks.some(task=>task.robot));

}
function openOverviewAnalysis(){
  const errors=data.filter(robot=>robot.alert?.severity==='error'),warnings=data.filter(robot=>robot.alert?.severity==='warning');
  const tasks=allStorageTasks().filter(task=>!isPastStorageTask(task))
    .sort((a,b)=>(taskDeadline(a)||'9999-12-31').localeCompare(taskDeadline(b)||'9999-12-31'));
  const openTasks=tasks.filter(task=>!task.robot),plannedTasks=tasks.filter(task=>Boolean(task.robot));
  const robotRows=robots=>robots.length?robots.map(robot=>`<li><div><strong>${escapeHtml(robotShortName(robot.id))}</strong><span>${escapeHtml(robot.alert.message)}</span></div><a class="analysis-robot-link" href="#roboter-${robot.id}" onclick="document.getElementById('overview-analysis-dialog').close()">Roboter öffnen ↗</a></li>`).join(''):'<li class="dashboard-analysis-empty">Keine Meldungen vorhanden.</li>';
  const taskRows=tasks.length?tasks.slice(0,6).map(task=>`<li><div><strong>${escapeHtml(taskDisplayName(task))}</strong><span>${task.robot?`Geplant · ${escapeHtml(robotShortName(task.robot))}`:'Offen'}${taskDeadline(task)?` · Fällig ${escapeHtml(formatStorageDate(taskDeadline(task)))}`:''}</span></div></li>`).join(''):'<li class="dashboard-analysis-empty">Derzeit sind keine offenen oder geplanten Aufträge hinterlegt.</li>';
  document.getElementById('overview-analysis-summary').textContent=`${errors.length} Roboter mit Fehlern, ${warnings.length} mit Warnungen sowie ${openTasks.length} offene und ${plannedTasks.length} geplante Aufträge.`;
  document.getElementById('overview-analysis-errors').innerHTML=robotRows(errors);
  document.getElementById('overview-analysis-warnings').innerHTML=robotRows(warnings);
  document.getElementById('overview-analysis-tasks').innerHTML=taskRows;
  const dialog=document.getElementById('overview-analysis-dialog');
  if(!dialog.open)dialog.showModal();
}
function toggleDispatchSuggestion(fromOverview=false){
  if(userDemoSignedOut)return;
  clearPlanEditUndo();
  cancelPlanDrag();
  if(planProposalSnapshot){
    const snapshot=planProposalSnapshot,known=new Set(snapshot.tasks.map(task=>task.id));
    const added=dispatchTasks.filter(task=>!known.has(task.id)).map(task=>{const copy={...task,robot:null};delete copy.implementId;return copy;});
    dispatchTasks.splice(0,dispatchTasks.length,...copyDispatchTasks(snapshot.tasks),...added);
    selectedDispatchRobot=snapshot.selectedRobot;selectedDispatchTask=snapshot.selectedTask;
    scheduleOffset=snapshot.offset;scheduleSpan=snapshot.span;document.getElementById('schedule-scale').value=scheduleSpan;
    planAccepted=snapshot.accepted&&!added.length;planProposalSnapshot=null;
    document.getElementById('plan-status').textContent=added.length?'Ursprünglicher Plan wiederhergestellt · Neue Aufgaben bleiben offen':snapshot.status;
    renderDispatch();
  }else{
    if(!dispatchTasks.length)return;
    planProposalSnapshot={tasks:copyDispatchTasks(dispatchTasks),accepted:planAccepted,selectedRobot:selectedDispatchRobot,selectedTask:selectedDispatchTask,offset:scheduleOffset,span:scheduleSpan,status:document.getElementById('plan-status').textContent};
    const proposed=suggestDispatchTasks(dispatchTasks);
    dispatchTasks.splice(0,dispatchTasks.length,...proposed);
    selectedDispatchRobot=dispatchTasks.find(task=>task.robot)?.robot||selectedDispatchRobot;selectedDispatchTask=null;
    markPlanDraft('KI-Vorschlag · Prioritäten, Gerätewechsel und Fahrwege berücksichtigt');renderDispatch();
  }
  if(fromOverview)location.hash='auftragsverwaltung';
}
function validDispatchDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(new Date(value+'T12:00:00').getTime())&&new Date(value+'T12:00:00').toISOString().slice(0,10)===value;}
function sanitizeStoredDispatchTask(task){
  if(!task||!Number.isInteger(task.id)||task.id<1||!fields.some(field=>field.id===task.field)||!['Grubbern','Grubbern tief','Grubbern flach','Säen','Hacken','Striegeln','Ernte'].includes(task.operation))return null;
  const robot=task.robot==null?null:dispatchRobots.find(robot=>robot.id===task.robot)?.id;
  if(task.robot!=null&&!robot)return null;
  const copy={id:task.id,field:task.field,operation:task.operation,robot};
  if(typeof task.name==='string'&&task.name.trim())copy.name=task.name.trim().slice(0,120);
  if(customerNames.includes(task.customer))copy.customer=task.customer;
  if(robot){if(task.implementId!=='integrated'&&!fleetImplements.some(tool=>tool.id===task.implementId))return null;copy.implementId=task.implementId;}
  if(task.waitForEquipmentRobotIds!==undefined){
    if(!Array.isArray(task.waitForEquipmentRobotIds))return null;
    const waiting=[...new Set(task.waitForEquipmentRobotIds)];
    if(waiting.some(id=>!Number.isInteger(id)||id===robot||!dispatchRobots.some(item=>item.id===id)))return null;
    if(waiting.length)copy.waitForEquipmentRobotIds=waiting;
  }
  const limits={speed:50,depth:100,workingWidth:50,seedRate:100000000,direction:359,bearingDegrees:359,headlandPasses:8,tramlineSpacing:100};
  for(const [key,limit] of Object.entries(limits))if(Number.isFinite(task[key])&&task[key]>=0&&task[key]<=limit)copy[key]=task[key];
  if(typeof task.crop==='string')copy.crop=task.crop.slice(0,100).replace(/[<>&"']/g,'');
  if(Number.isInteger(task.harvestYear)&&recordYears.includes(task.harvestYear))copy.harvestYear=task.harvestYear;
  if(Object.hasOwn(taskPriorities,task.priority))copy.priority=task.priority;
  if(Number.isFinite(task.plannedStart)&&task.plannedStart>=0&&task.plannedStart<scheduleTotalMinutes)copy.plannedStart=Math.round(task.plannedStart);
  if(validDispatchDate(task.plannedDate))copy.plannedDate=task.plannedDate;
  for(const key of ['createdOn','dueDate'])if(validDispatchDate(task[key]))copy[key]=task[key];
  if(validDispatchDate(task.plannedEndDate))copy.plannedEndDate=task.plannedEndDate;
  if(typeof task.applicationMap==='boolean')copy.applicationMap=task.applicationMap;
  else if(task.operation==='Säen')copy.applicationMap=true;
  return copy;
}
function loadDispatchHistory(){
  try{
    const saved=JSON.parse(localStorage.getItem(dispatchHistoryStorageKey)||'null');
    if(!saved||![1,2].includes(saved.version)||!Array.isArray(saved.tasks)||saved.tasks.length>1000)return;
    const tasks=saved.tasks.map(sanitizeStoredDispatchTask).filter(task=>task&&isPastStorageTask(task));
    tasks.forEach(task=>task.customer='Hof Grünpark');
    if(saved.version===2)historicalDispatchTasks.splice(0,historicalDispatchTasks.length,...tasks);
    else{
      const ids=new Set(historicalDispatchTasks.map(task=>task.id));
      tasks.forEach(task=>{if(!ids.has(task.id)){historicalDispatchTasks.push(task);ids.add(task.id);}});
    }
  }catch{return;}
}
function persistDispatchHistory(additionalTasks=[]){
  const byId=new Map();
  [...historicalDispatchTasks,...additionalTasks].forEach(task=>byId.set(task.id,task));
  const tasks=[...byId.values()].map(task=>({...task,customer:'Hof Grünpark'}));
  try{
    localStorage.setItem(dispatchHistoryStorageKey,JSON.stringify({version:2,tasks}));
    historicalDispatchTasks.splice(0,historicalDispatchTasks.length,...tasks);
    return true;
  }catch{return false;}
}
function loadCommittedDispatchPlan(){
  const originalMounts={...fleetMountedImplements};
  try{
    const saved=JSON.parse(localStorage.getItem(dispatchPlanStorageKey)||'null');
    if(!saved||saved.version!==1||!validDispatchDate(saved.date)||!Array.isArray(saved.tasks)||!saved.tasks.length||saved.tasks.length>200)return false;
    if(saved.equipmentMounts!==undefined){
      const mountKeys=Object.keys(fleetMountedImplements),mountValues=saved.equipmentMounts&&typeof saved.equipmentMounts==='object'&&!Array.isArray(saved.equipmentMounts)?Object.values(saved.equipmentMounts):[];
      if(!saved.equipmentMounts||Array.isArray(saved.equipmentMounts)||Object.keys(saved.equipmentMounts).length!==mountKeys.length||mountKeys.some(id=>!Object.hasOwn(saved.equipmentMounts,id))||mountValues.some(id=>id!==null&&!fleetImplements.some(tool=>tool.id===id))||new Set(mountValues.filter(Boolean)).size!==mountValues.filter(Boolean).length)return false;
      Object.assign(fleetMountedImplements,saved.equipmentMounts);
    }
    const tasks=saved.tasks.map(sanitizeStoredDispatchTask);
    if(tasks.some(task=>!task)||new Set(tasks.map(task=>task.id)).size!==tasks.length||tasks.some(task=>task.robot&&!validTaskCombination(task,task.robot,task.implementId,tasks))){Object.assign(fleetMountedImplements,originalMounts);return false;}
    if(!tasks.some(task=>task.robot)&&!(saved.transferMode==='simulation'&&Array.isArray(saved.transmissions)&&saved.transmissions.length)){Object.assign(fleetMountedImplements,originalMounts);return false;}
    tasks.forEach(task=>{if(!task.plannedEndDate&&saved.date<currentBerlinDate())task.plannedEndDate=saved.date;});
    const pastTasks=tasks.filter(isPastStorageTask),activeTasks=tasks.filter(task=>!isPastStorageTask(task));
    const historyStored=!pastTasks.length||persistDispatchHistory(pastTasks);
    if(!historyStored){
      const ids=new Set(historicalDispatchTasks.map(task=>task.id));
      pastTasks.forEach(task=>{if(!ids.has(task.id)){historicalDispatchTasks.push(task);ids.add(task.id);}});
    }
    dispatchTasks.splice(0,dispatchTasks.length,...activeTasks);dispatchDate=saved.date;
    planAccepted=true;committedDispatchPlan={...saved,tasks:activeTasks};planProposalSnapshot=null;
    selectedDispatchRobot=activeTasks.find(task=>task.robot)?.robot||dispatchRobots[0].id;
    document.getElementById('plan-status').textContent=historyStored?'Gespeicherter Plan geladen · An Roboter übertragen':'Gespeicherter Plan geladen · Historie konnte nicht lokal archiviert werden';
    return true;
  }catch{Object.assign(fleetMountedImplements,originalMounts);return false;}
}
function acceptDispatchPlan(){
  if(userDemoSignedOut||planAccepted)return false;
  const tasks=copyDispatchTasks(dispatchTasks),assigned=tasks.filter(task=>task.robot);
  if(!assigned.length&&!committedDispatchPlan?.tasks.some(task=>task.robot))return false;
  if(assigned.some(task=>!validTaskCombination(task,task.robot,task.implementId,tasks))){document.getElementById('plan-status').textContent='Plan nicht übernommen · Gespannzuweisungen prüfen';return false;}
  const acceptedAt=new Date().toISOString();
  const plannedEnds=new Map();
  dispatchRobots.forEach(robot=>buildRobotSchedule(robot,tasks.filter(task=>task.robot===robot.id)).segments.filter(segment=>segment.kind==='work').forEach(segment=>plannedEnds.set(segment.task.id,shiftDispatchDate(dispatchDate,Math.floor((segment.start+segment.duration-1)/1440)))));
  tasks.forEach(task=>{const end=plannedEnds.get(task.id);if(end)task.plannedEndDate=end;else delete task.plannedEndDate;});
  const transmissions=dispatchRobots.filter(robot=>tasks.some(task=>task.robot===robot.id)||committedDispatchPlan?.tasks.some(task=>task.robot===robot.id)).map(robot=>({robotId:robot.id,status:'simulated',tasks:tasks.filter(task=>task.robot===robot.id).map(task=>task.id),segments:buildRobotSchedule(robot,tasks.filter(task=>task.robot===robot.id)).segments.map(segment=>({kind:segment.kind,start:segment.start,duration:segment.duration,taskId:segment.task.id,equipment:dispatchTaskToolName(segment.task),...(segment.route?{route:segment.route}:{} )}))}));
  const saved={version:1,date:dispatchDate,acceptedAt,tasks,equipmentMounts:{...fleetMountedImplements},transferMode:'simulation',transmissions};
  try{localStorage.setItem(dispatchPlanStorageKey,JSON.stringify(saved));}catch{document.getElementById('plan-status').textContent='Plan konnte lokal nicht gespeichert werden · Nicht übernommen';return false;}
  dispatchTasks.forEach(task=>{const updated=tasks.find(item=>item.id===task.id);if(updated?.plannedEndDate)task.plannedEndDate=updated.plannedEndDate;});
  committedDispatchPlan=saved;planAccepted=true;planProposalSnapshot=null;clearPlanEditUndo();
  document.getElementById('plan-status').textContent=`Plan übernommen · An ${transmissions.length} Roboter übertragen`;
  syncDispatchPlanControls();return true;
}
function planDropEquipment(task,robotId,tasks=dispatchTasks){
  const robot=dispatchRobots.find(robot=>robot.id===robotId);if(!robot)return null;
  const preferred=[...tasks.filter(job=>job.robot===robotId&&job.id!==task.id)].reverse().map(job=>job.implementId);
  const ids=robot.fixed?['integrated']:[...preferred,fleetMountedImplements[robotId],task.implementId,...compatibleTaskImplements(task).map(tool=>tool.id)];
  return [...new Set(ids.filter(Boolean))].find(id=>validTaskCombination(task,robotId,id,tasks))||null;
}
function moveTaskInPlan(taskId,robotId,beforeTaskId=null,implementIdOverride=null,equipmentWaitRobotIds=[]){
  if(userDemoSignedOut)return false;
  const task=dispatchTasks.find(task=>task.id===taskId);if(!task)return false;
  if(beforeTaskId===taskId)return true;
  const candidate={...task,waitForEquipmentRobotIds:[...equipmentWaitRobotIds]};
  if(!candidate.waitForEquipmentRobotIds.length)delete candidate.waitForEquipmentRobotIds;
  const remaining=dispatchTasks.filter(job=>job.id!==taskId),gear=implementIdOverride||planDropEquipment(candidate,robotId,remaining);
  if(!gear){document.getElementById('plan-edit-message').textContent='Verschieben nicht möglich: kein passendes freies Gespann für dieses Fahrzeug.';return false;}
  const queue=remaining.filter(job=>job.robot===robotId);
  const index=beforeTaskId===null?queue.length:queue.findIndex(job=>job.id===beforeTaskId);if(index<0)return false;
  const next=insertDispatchPlanTask(remaining,candidate,robotId,gear,index,equipmentWaitRobotIds);
  dispatchTasks.splice(0,dispatchTasks.length,...next);selectedDispatchRobot=robotId;selectedDispatchTask=taskId;
  markPlanDraft('Aufgabe verschoben · Rüstzeiten und Straßenfahrten neu berechnet');renderDispatch();
  document.getElementById('plan-edit-message').textContent=`${fields.find(field=>field.id===task.field).name} → ${robotShortName(robotId)} · Position ${index+1}`;
  return true;
}
let pendingDispatchDrop=null;
function dispatchDropTools(task,robotId,remaining){
  const robot=dispatchRobots.find(item=>item.id===robotId);if(!robot)return [];
  return robot.fixed?['integrated']:compatibleTaskImplements(task).map(tool=>tool.id);
}
function dispatchDropSetupMinutes(task,robotId,implementId,beforeTaskId,equipmentWaitRobotIds=[]){
  const robot=dispatchRobots.find(item=>item.id===robotId);if(!robot)return 0;
  const remaining=dispatchTasks.filter(item=>item.id!==task.id),queue=remaining.filter(item=>item.robot===robotId);
  const beforeIndex=beforeTaskId===null?queue.length:queue.findIndex(item=>item.id===beforeTaskId);
  const planned=insertDispatchPlanTask(remaining,task,robotId,implementId,beforeIndex<0?queue.length:beforeIndex,equipmentWaitRobotIds);
  return buildRobotSchedule(robot,planned.filter(item=>item.robot===robotId)).segments.filter(segment=>segment.kind==='setup').reduce((sum,segment)=>sum+segment.duration,0);
}
function dispatchDropEquipmentName(id){
  return id==='integrated'?'Integrierte Hackeinheit':fleetImplements.find(tool=>tool.id===id)?.name||'Passendes Anbaugerät';
}
function dispatchDropEquipmentOwnerLabel(owner){
  const jobs=owner.tasks.map(taskDisplayName);
  return `${robotShortName(owner.robotId)}${jobs.length?' · '+jobs.join(', '):owner.mounted?' · aktuell angebaut':''}`;
}
function updateDispatchDropConsequence(){
  if(pendingDispatchDrop?.mode!=='equipment')return;
  const implementId=document.getElementById('dispatch-drop-equipment').value,owners=dispatchEquipmentOwnersForTarget(implementId,pendingDispatchDrop.robotId,dispatchTasks.filter(item=>item.id!==pendingDispatchDrop.taskId));
  updateDispatchDropEquipmentPreview(implementId);
  const modeInputs=[...document.querySelectorAll('input[name="dispatch-drop-equipment-mode"]')],waitInput=modeInputs.find(input=>input.value==='wait');
  const modeGroup=document.getElementById('dispatch-drop-equipment-mode'),hasQueuedJobs=owners.some(owner=>owner.tasks.length);
  modeGroup.hidden=!owners.length;
  if(waitInput){waitInput.disabled=!hasQueuedJobs;waitInput.closest('label').hidden=!hasQueuedJobs;if(waitInput.disabled&&waitInput.checked)modeInputs.find(input=>input.value==='transfer').checked=true;}
  const mode=modeInputs.find(input=>input.checked)?.value||'transfer',waitIds=mode==='wait'?owners.map(owner=>owner.robotId):[];
  pendingDispatchDrop.equipmentOwnerRobotIds=owners.map(owner=>owner.robotId);
  pendingDispatchDrop.equipmentDisposition=mode;
  const targetQueue=dispatchTasks.find(item=>item.id!==pendingDispatchDrop.taskId&&item.robot===pendingDispatchDrop.robotId&&item.implementId===implementId);
  const details=owners.length?`Aktuell belegt: ${owners.map(dispatchDropEquipmentOwnerLabel).join('; ')}.`:targetQueue?`Bereits im Einsatzplan von ${robotShortName(pendingDispatchDrop.robotId)} eingeplant.`:'Aktuell frei und keinem anderen Roboter zugewiesen.';
  const displacedCount=owners.reduce((count,owner)=>count+owner.tasks.length,0);
  const effect=mode==='wait'&&owners.length?`Einplanung nach Abschluss der Aufträge von ${owners.map(owner=>robotShortName(owner.robotId)).join(', ')}.`:owners.length?`${displacedCount} bereits geplante ${displacedCount===1?'Aufgabe wird':'Aufgaben werden'} bei sofortiger Übernahme in den Auftragsspeicher zurückgelegt.`:'';
  const minutes=dispatchDropSetupMinutes(pendingDispatchDrop.task,pendingDispatchDrop.robotId,implementId,pendingDispatchDrop.beforeTaskId,waitIds);
  const setup=minutes?`Voraussichtliche Rüstzeit: ${durationLabel(minutes)}.`:'Für dieses Gespann ist aktuell keine Rüstzeit eingeplant.';
  document.getElementById('dispatch-drop-consequence').textContent=[details,effect,setup].filter(Boolean).join(' ');
}
function updateDispatchDropEquipmentPreview(implementId){
  const preview=document.getElementById('dispatch-drop-equipment-preview'),image=document.getElementById('dispatch-drop-equipment-image'),tool=fleetImplements.find(item=>item.id===implementId);
  if(!preview||!image)return;
  if(tool?.image){image.src=tool.image;image.alt=tool.name;preview.hidden=false;}
  else{image.removeAttribute('src');image.alt='';preview.hidden=true;}
}
function openDispatchDropEquipmentDialog(){
  if(!pendingDispatchDrop)return;
  const dialog=document.getElementById('dispatch-drop-dialog');if(dialog.open)dialog.close();
  const {task,robotId,beforeTaskId,tools}=pendingDispatchDrop,robot=dispatchRobots.find(item=>item.id===robotId),current=robot.fixed?'integrated':fleetMountedImplements[robotId];
  const suggested=planDropEquipment(task,robotId,dispatchTasks.filter(item=>item.id!==task.id)),selected=tools.includes(pendingDispatchDrop.preferredImplementId)?pendingDispatchDrop.preferredImplementId:tools.includes(suggested)?suggested:tools[0];
  pendingDispatchDrop.mode='equipment';
  document.getElementById('dispatch-drop-title').textContent='Passendes Anbaugerät auswählen';
  document.getElementById('dispatch-drop-message').textContent=`${robot.name} ist aktuell mit ${current?dispatchDropEquipmentName(current):'keinem Anbaugerät'} ausgerüstet. Wähle ein freies oder bereits zugewiesenes passendes Gerät.`;
  const select=document.getElementById('dispatch-drop-equipment');
  select.innerHTML=tools.map(id=>{
    const remaining=dispatchTasks.filter(item=>item.id!==task.id),owners=dispatchEquipmentOwnersForTarget(id,robotId,remaining),targetQueue=remaining.some(item=>item.robot===robotId&&item.implementId===id);
    const availability=owners.length?'Belegt: '+owners.map(owner=>robotShortName(owner.robotId)).join(', '):targetQueue?'In Einsatzplan':'Frei';
    return `<option value="${escapeHtml(id)}"${id===selected?' selected':''}>${escapeHtml(dispatchDropEquipmentName(id))} · ${escapeHtml(availability)}</option>`;
  }).join('');
  document.querySelectorAll('input[name="dispatch-drop-equipment-mode"]').forEach(input=>{input.checked=input.value==='transfer';});
  document.getElementById('dispatch-drop-equipment-group').hidden=false;
  updateDispatchDropEquipmentPreview(selected);
  document.getElementById('dispatch-drop-confirm').textContent='Anbaugerät auswählen und zuweisen';
  updateDispatchDropConsequence();
  dialog.showModal();
}
function completeDispatchTaskDrop(implementId){
  if(!pendingDispatchDrop)return;
  const {taskId,robotId,beforeTaskId,onComplete}=pendingDispatchDrop,task=dispatchTasks.find(item=>item.id===taskId);
  if(!task)return;
  const owners=dispatchEquipmentOwnersForTarget(implementId,robotId,dispatchTasks.filter(item=>item.id!==taskId)),mode=pendingDispatchDrop.equipmentDisposition||'transfer';
  const waitIds=mode==='wait'?owners.map(owner=>owner.robotId):[],conflicts=mode==='transfer'?dispatchTasks.filter(item=>item.id!==taskId&&item.robot!==robotId&&item.implementId===implementId):[];
  const remaining=dispatchTasks.filter(item=>item.id!==taskId&&!conflicts.includes(item)),candidate={...task,waitForEquipmentRobotIds:mode==='wait'?waitIds:owners.map(owner=>owner.robotId)};
  if(!candidate.waitForEquipmentRobotIds.length)delete candidate.waitForEquipmentRobotIds;
  const valid=validTaskCombination(candidate,robotId,implementId,remaining);
  const positionValid=beforeTaskId===null||remaining.some(item=>item.id===beforeTaskId&&item.robot===robotId);
  if(!valid||!positionValid){
    document.getElementById('dispatch-drop-consequence').textContent='Die Gerätezuweisung hat sich geändert. Bitte wähle ein anderes Anbaugerät oder schließe den Dialog.';
    return;
  }
  const originalConflicts=conflicts.map(item=>({item,robot:item.robot,implementId:item.implementId,waitForEquipmentRobotIds:item.waitForEquipmentRobotIds}));
  const originalMounts=owners.map(owner=>({robotId:owner.robotId,implementId:fleetMountedImplements[owner.robotId]}));
  conflicts.forEach(item=>{item.robot=null;delete item.implementId;delete item.waitForEquipmentRobotIds;});
  owners.forEach(owner=>{if(fleetMountedImplements[owner.robotId]===implementId)fleetMountedImplements[owner.robotId]=null;});
  if(!moveTaskInPlan(taskId,robotId,beforeTaskId,implementId,waitIds)){
    originalConflicts.forEach(({item,robot,implementId:oldImplementId,waitForEquipmentRobotIds})=>{item.robot=robot;item.implementId=oldImplementId;if(waitForEquipmentRobotIds)item.waitForEquipmentRobotIds=waitForEquipmentRobotIds;});
    originalMounts.forEach(({robotId:ownerId,implementId:oldImplementId})=>{fleetMountedImplements[ownerId]=oldImplementId;});
    return;
  }
  pendingDispatchDrop=null;
  const dialog=document.getElementById('dispatch-drop-dialog');if(dialog.open)dialog.close();
  if(conflicts.length)document.getElementById('plan-edit-message').textContent=`${conflicts.length} ${conflicts.length===1?'Auftrag wurde':'Aufträge wurden'} wegen der Geräteübernahme in den Auftragsspeicher zurückgelegt.`;
  onComplete?.();
}
function continueDispatchTaskDrop(){
  if(!pendingDispatchDrop)return;
  const {task,robotId,beforeTaskId,tools,preferredImplementId}=pendingDispatchDrop,robot=dispatchRobots.find(item=>item.id===robotId),mounted=robot.fixed?'integrated':fleetMountedImplements[robotId];
  if(preferredImplementId&&tools.includes(preferredImplementId)){
    if(preferredImplementId===mounted){completeDispatchTaskDrop(preferredImplementId);return;}
    openDispatchDropEquipmentDialog();return;
  }
  if(mounted&&tools.includes(mounted)){completeDispatchTaskDrop(mounted);return;}
  openDispatchDropEquipmentDialog();
}
function requestDispatchTaskDrop(taskId,robotId,beforeTaskId=null,preferredImplementId=null,onComplete=null){
  const task=dispatchTasks.find(item=>item.id===taskId),robot=dispatchRobots.find(item=>item.id===robotId);
  if(!task||!robot)return;
  const remaining=dispatchTasks.filter(item=>item.id!==taskId),tools=dispatchDropTools(task,robotId,remaining);
  if(!tools.length){document.getElementById('plan-edit-message').textContent='Verschieben nicht möglich: kein passendes Anbaugerät für dieses Fahrzeug.';return;}
  pendingDispatchDrop={taskId,robotId,beforeTaskId,task,tools,preferredImplementId,onComplete,mode:'fault',equipmentDisposition:'transfer'};
  const alert=robotSystemAlert(robotId);
  if(alert){
    document.getElementById('dispatch-drop-title').textContent='Aktive Roboterstörung';
    document.getElementById('dispatch-drop-message').textContent=`${robot.name} hat eine aktive ${alert.severity==='error'?'Störung':'Warnung'}: ${alert.message}. Die Aufgabe kann eingeplant werden, aber der Einsatz kann bis zur Behebung beeinträchtigt oder blockiert sein. Möchtest du trotzdem fortfahren?`;
    document.getElementById('dispatch-drop-equipment-group').hidden=true;
    document.getElementById('dispatch-drop-confirm').textContent='Trotzdem zuweisen';
    document.getElementById('dispatch-drop-dialog').showModal();
    return;
  }
  continueDispatchTaskDrop();
}
function confirmDispatchTaskDrop(){
  if(!pendingDispatchDrop)return;
  if(pendingDispatchDrop.assignment){
    if(pendingDispatchDrop.assignmentType==='robot'){const selectedRobotId=Number(document.getElementById('task-assignment-robot-select')?.value);if(selectedRobotId)selectTaskAssignmentRobot(selectedRobotId);return;}
    if(pendingDispatchDrop.assignmentType==='fault'){taskAssignment.faultConfirmed=true;pendingDispatchDrop.assignmentType='implement';completeDispatchTaskDrop(pendingDispatchDrop.preferredImplementId);return;}
    const assignmentImplementId=document.getElementById('dispatch-drop-equipment').value;
    if(!assignmentImplementId)return;
    taskAssignment.implementId=assignmentImplementId;
    pendingDispatchDrop=null;
    document.getElementById('dispatch-drop-dialog')?.close();
    refreshTaskAssignment();
    updateTaskAssignmentSummary();
    return;
  }
  if(pendingDispatchDrop.mode==='fault'){continueDispatchTaskDrop();return;}
  pendingDispatchDrop.equipmentDisposition=document.querySelector('input[name="dispatch-drop-equipment-mode"]:checked')?.value||'transfer';
  const implementId=document.getElementById('dispatch-drop-equipment').value;
  if(!pendingDispatchDrop.tools.includes(implementId))return;
  completeDispatchTaskDrop(implementId);
}
function cancelDispatchTaskDrop(){
  if(pendingDispatchDrop?.assignmentType==='fault')taskAssignment.faultConfirmed=false;
  pendingDispatchDrop=null;
  const dialog=document.getElementById('dispatch-drop-dialog');if(dialog.open)dialog.close();
}
document.getElementById('dispatch-drop-equipment').addEventListener('change',updateDispatchDropConsequence);
document.querySelectorAll('input[name="dispatch-drop-equipment-mode"]').forEach(input=>input.addEventListener('change',updateDispatchDropConsequence));
document.getElementById('dispatch-drop-dialog').addEventListener('cancel',()=>{pendingDispatchDrop=null;});

// Prototyp-Ansicht: Karte ausblenden und Aufgaben per Halten aufnehmen.
function toggleDispatchMap(){
  toggleDispatchLeftView('map');
}
function clearPlanEditUndo(){planEditUndo=null;const feedback=document.getElementById('plan-action-feedback');if(feedback)feedback.hidden=true;}
function applyPlanTaskAction(taskId,action){
  if(userDemoSignedOut||!['storage','delete'].includes(action))return false;
  const index=dispatchTasks.findIndex(task=>task.id===taskId);if(index<0)return false;
  const task=dispatchTasks[index],record={task:{...task},index,accepted:planAccepted,status:document.getElementById('plan-status').textContent,action};
  if(action==='delete')dispatchTasks.splice(index,1);else{task.robot=null;delete task.implementId;}
  selectedDispatchTask=null;
  markPlanDraft(action==='delete'?'Aufgabe gelöscht · Planentwurf geändert':'Aufgabe zurück im Aufgabenspeicher');renderDispatch();
  planEditUndo=record;
  const label=fields.find(field=>field.id===record.task.field).name+' · '+record.task.operation;
  document.getElementById('plan-action-feedback-text').textContent=label+(action==='delete'?' gelöscht.':' im Aufgabenspeicher.');
  document.getElementById('plan-action-feedback').hidden=false;
  document.getElementById('plan-edit-message').textContent=action==='delete'?'Aufgabe gelöscht – Rückgängig möglich.':'Aufgabe in den Aufgabenspeicher zurückgelegt.';
  return true;
}
function undoPlanTaskAction(){
  if(!planEditUndo||userDemoSignedOut)return;
  const undo=planEditUndo,current=dispatchTasks.findIndex(task=>task.id===undo.task.id);
  if(current>=0)dispatchTasks.splice(current,1);
  dispatchTasks.splice(Math.min(undo.index,dispatchTasks.length),0,{...undo.task});
  clearPlanEditUndo();planAccepted=undo.accepted;
  document.getElementById('plan-status').textContent=undo.status;renderDispatch();
  document.getElementById('plan-edit-message').textContent='Letzte Aktion rückgängig gemacht.';
}
function clearPlanDropHighlight(){document.querySelectorAll('.plan-drop-target,.plan-drop-invalid,.plan-drop-before').forEach(node=>node.classList.remove('plan-drop-target','plan-drop-invalid','plan-drop-before'));}
function planTargetAt(x,y,taskId){
  const hit=document.elementFromPoint(x,y),action=hit?.closest('[data-plan-drop-action]');
  if(action&&dispatchTasks.some(task=>task.id===taskId))return {action:action.dataset.planDropAction,element:action,valid:true};
  const row=hit?.closest('[data-drop-robot]');
  if(!row||!document.getElementById('schedule-viewport').contains(row))return null;
  const robotId=Number(row.dataset.dropRobot),task=dispatchTasks.find(task=>task.id===taskId),robot=dispatchRobots.find(robot=>robot.id===robotId);if(!task||!robot)return null;
  const remaining=dispatchTasks.filter(job=>job.id!==taskId),gear=planDropEquipment(task,robotId,remaining);
  const lane=row.querySelector('.timeline-lane'),rect=lane.getBoundingClientRect();
  const minute=(x-rect.left)/Math.max(1,rect.width)*scheduleTotalMinutes;
  const work=buildRobotSchedule(robot).segments.filter(segment=>segment.kind==='work'&&segment.task.id!==taskId);
  const before=hit.closest('.timeline-robot-label')?null:work.find(segment=>minute<segment.start+segment.duration/2)?.task.id??null;
  return {row,robotId,beforeTaskId:before,valid:Boolean(gear)};
}
function updatePlanDragTarget(x,y){
  if(!planDragState)return;
  planDragState.x=x;planDragState.y=y;planDragState.target=planTargetAt(x,y,planDragState.taskId);
  clearPlanDropHighlight();
  const target=planDragState.target;
  if(target){
    (target.element||target.row).classList.add(target.valid?'plan-drop-target':'plan-drop-invalid');
    if(target.valid&&!target.action&&target.beforeTaskId!==null)target.row.querySelector(`[data-drag-task="${target.beforeTaskId}"]`)?.classList.add('plan-drop-before');
  }
  if(planDragState.ghost){
    planDragState.ghost.style.left=Math.min(x+14,Math.max(8,window.innerWidth-240))+'px';
    planDragState.ghost.style.top=Math.max(8,Math.min(y-70,window.innerHeight-90))+'px';
    const caption=target?.action==='storage'?'Zurück in den Aufgabenspeicher':target?.action==='delete'?'Zum Löschen loslassen':target?(target.valid?robotShortName(target.robotId)+' · '+(target.beforeTaskId===null?'ans Listenende':'vor Aufgabe '+target.beforeTaskId):'Kein passendes Gespann'):'Fahrzeug oder Ablagefläche wählen';
    planDragState.ghost.querySelector('small').textContent=caption;
    planDragState.ghost.classList.toggle('is-invalid',Boolean(target&&!target.valid));
    planDragState.ghost.classList.toggle('is-delete',target?.action==='delete');
  }
}
function beginPlanDrag(){
  const drag=planDragState;if(!drag||drag.active)return;
  if(drag.holdTimer)clearTimeout(drag.holdTimer);
  drag.active=true;drag.block?.classList.remove('plan-hold-pending');drag.block?.classList.add('plan-drag-source');
  document.body.classList.add('plan-is-dragging');
  const page=document.getElementById('auftragsverwaltung');
  document.getElementById('plan-drop-dock').hidden=false;
  document.getElementById('plan-edit-message').textContent='Aufgabe aufgenommen · Verschieben, zurücklegen oder löschen';
  if(!drag.native){
    const task=dispatchTasks.find(task=>task.id===drag.taskId),ghost=document.createElement('div');ghost.className='plan-drag-ghost';
    const title=document.createElement('strong'),caption=document.createElement('small');title.textContent=fields.find(field=>field.id===task.field).name+' · '+task.operation;
    ghost.append(title,caption);document.body.append(ghost);drag.ghost=ghost;
  }
  updatePlanDragTarget(drag.x,drag.y);planDragFrame=requestAnimationFrame(planDragAutoScroll);
}
function planDragAutoScroll(){
  planDragFrame=0;if(!planDragState?.active)return;
  const viewport=document.getElementById('schedule-viewport'),box=viewport.getBoundingClientRect(),{x,y}=planDragState;
  if(x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom){
    if(x>box.right-32)viewport.scrollLeft+=12;else if(x<box.left+32)viewport.scrollLeft-=12;
    if(y>box.bottom-32)viewport.scrollTop+=9;else if(y<box.top+32)viewport.scrollTop-=9;
    updatePlanDragTarget(x,y);
  }
  planDragFrame=requestAnimationFrame(planDragAutoScroll);
}
function cancelPlanDrag(blockClick=false){
  const drag=planDragState;planDragState=null;
  if(drag?.holdTimer)clearTimeout(drag.holdTimer);
  if(planDragFrame){cancelAnimationFrame(planDragFrame);planDragFrame=0;}
  if(blockClick)planClickBlockedUntil=performance.now()+450;
  drag?.ghost?.remove();clearPlanDropHighlight();document.body.classList.remove('plan-is-dragging');
  document.getElementById('plan-drop-dock').hidden=true;
  document.querySelectorAll('.plan-drag-source,.plan-hold-pending').forEach(node=>node.classList.remove('plan-drag-source','plan-hold-pending'));
  if(drag?.active)document.getElementById('plan-edit-message').textContent='↔ Wischen · Aufgabe kurz halten zum Verschieben';
  const viewport=document.getElementById('schedule-viewport');
  if(drag?.pointerId!==undefined&&viewport.hasPointerCapture(drag.pointerId))viewport.releasePointerCapture(drag.pointerId);
}
function finishPlanDrop(){
  const drag=planDragState,target=drag?.target;cancelPlanDrag(Boolean(drag?.active));
  if(!drag?.active)return;
  if(!target||!target.valid){document.getElementById('plan-edit-message').textContent=target?'Dieses Fahrzeug hat kein passendes Gespann.':'Verschieben abgebrochen.';return;}
  if(target.action){applyPlanTaskAction(drag.taskId,target.action);return;}
  requestDispatchTaskDrop(drag.taskId,target.robotId,target.beforeTaskId);
}
function setupDispatchDragging(){
  const viewport=document.getElementById('schedule-viewport'),dock=document.getElementById('plan-drop-dock'),storage=document.getElementById('dispatch-storage-panel');
  viewport.addEventListener('click',event=>{if(performance.now()<planClickBlockedUntil&&event.target.closest('.time-block')){event.preventDefault();event.stopImmediatePropagation();}},true);
  viewport.addEventListener('contextmenu',event=>{if(event.target.closest('[data-drag-task]'))event.preventDefault();});
  viewport.addEventListener('dragstart',event=>{
    const block=event.target.closest('[data-drag-task]');if(!block||userDemoSignedOut||planDragState&&!planDragState.native){event.preventDefault();return;}
    cancelPlanDrag();planDragState={taskId:Number(block.dataset.dragTask),native:true,active:false,x:event.clientX,y:event.clientY,target:null,block};
    event.dataTransfer.setData('text/plain',String(planDragState.taskId));event.dataTransfer.effectAllowed='move';beginPlanDrag();
  });
  document.addEventListener('dragstart',event=>{
    const card=event.target.closest('[data-storage-task]');if(!card){return;}event.preventDefault();
    if(userDemoSignedOut)return;
  });
  document.addEventListener('dragover',event=>{if(event.target.closest('#dispatch-storage-panel'))dragover(event);});
  document.addEventListener('drop',event=>{if(event.target.closest('#dispatch-storage-panel'))drop(event);});
  const dragover=event=>{
    if(!planDragState?.active||!planDragState.native)return;
    event.preventDefault();updatePlanDragTarget(event.clientX,event.clientY);event.dataTransfer.dropEffect=planDragState.target?.valid?'move':'none';
  };
  const drop=event=>{if(!planDragState?.active||!planDragState.native)return;event.preventDefault();updatePlanDragTarget(event.clientX,event.clientY);finishPlanDrop();};
  [viewport,dock,storage].filter(Boolean).forEach(node=>{node.addEventListener('dragover',dragover);node.addEventListener('drop',drop);});
  viewport.addEventListener('dragend',()=>cancelPlanDrag(Boolean(planDragState?.active)));
  // Der Griff bleibt als alternative Maus-/Stiftbedienung verfügbar.
  viewport.addEventListener('pointerdown',event=>{
    const block=event.target.closest('[data-drag-task]');
    if(!block||userDemoSignedOut||event.button!==0||!event.isPrimary)return;
    event.preventDefault();cancelPlanDrag();planDragState={taskId:Number(block.dataset.dragTask),pointerId:event.pointerId,active:false,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,target:null,block};viewport.setPointerCapture(event.pointerId);
  });
  storage?.addEventListener('pointerdown',event=>{
    const card=event.target.closest('[data-storage-task]');if(!card||event.target.closest('button')||userDemoSignedOut||event.button!==0||!event.isPrimary)return;
    if(event.pointerType==='touch')return;
    event.preventDefault();cancelPlanDrag();const drag={taskId:Number(card.dataset.storageTask),pointerId:event.pointerId,active:false,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,target:null,block:card};planDragState=drag;card.setPointerCapture?.(event.pointerId);card.classList.add('plan-hold-pending');
    drag.holdTimer=setTimeout(()=>{if(planDragState===drag)beginPlanDrag();},400);
  });
  viewport.addEventListener('pointermove',event=>{
    const drag=planDragState;if(!drag||drag.pointerId!==event.pointerId)return;
    if(!drag.active&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<6)return;
    event.preventDefault();beginPlanDrag();updatePlanDragTarget(event.clientX,event.clientY);
  },{passive:false});
  viewport.addEventListener('pointerup',event=>{if(planDragState?.pointerId===event.pointerId)finishPlanDrop();});
  viewport.addEventListener('pointercancel',event=>{if(planDragState?.pointerId===event.pointerId)cancelPlanDrag(Boolean(planDragState?.active));});
  viewport.addEventListener('lostpointercapture',event=>{if(planDragState?.pointerId===event.pointerId)cancelPlanDrag(Boolean(planDragState?.active));});
  document.addEventListener('pointermove',event=>{
    const drag=planDragState;if(!drag?.block?.dataset.storageTask||drag.pointerId!==event.pointerId)return;
    if(!drag.active){if(Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>6)cancelPlanDrag();return;}
    event.preventDefault();beginPlanDrag();updatePlanDragTarget(event.clientX,event.clientY);
  },{passive:false});
  document.addEventListener('pointerup',event=>{if(planDragState?.block?.dataset.storageTask&&planDragState.pointerId===event.pointerId)finishPlanDrop();});
  // Ein kurzer Tipp öffnet Details; eine Wischbewegung bleibt Scrollen. Erst Halten nimmt die Aufgabe auf.
  viewport.addEventListener('touchstart',event=>{
    if(userDemoSignedOut)return;
    if(event.touches.length!==1){cancelPlanDrag(Boolean(planDragState?.active));return;}
    const block=event.target.closest('[data-drag-task]');if(!block)return;
    cancelPlanDrag();const touch=event.touches[0];
    const drag={taskId:Number(block.dataset.dragTask),touchId:touch.identifier,active:false,startX:touch.clientX,startY:touch.clientY,x:touch.clientX,y:touch.clientY,target:null,block};
    planDragState=drag;block.classList.add('plan-hold-pending');
    drag.holdTimer=setTimeout(()=>{if(planDragState===drag)beginPlanDrag();},400);
  },{passive:true});
  viewport.addEventListener('touchmove',event=>{
    const drag=planDragState;if(!drag||drag.touchId===undefined)return;
    if(event.touches.length!==1){cancelPlanDrag(Boolean(drag.active));return;}
    const touch=[...event.touches].find(touch=>touch.identifier===drag.touchId);if(!touch)return;
    if(!drag.active){if(Math.hypot(touch.clientX-drag.startX,touch.clientY-drag.startY)>6)cancelPlanDrag();return;}
    if(event.cancelable)event.preventDefault();updatePlanDragTarget(touch.clientX,touch.clientY);
  },{passive:false});
  viewport.addEventListener('touchend',event=>{
    const drag=planDragState;if(!drag||drag.touchId===undefined)return;
    const touch=[...event.changedTouches].find(touch=>touch.identifier===drag.touchId);if(!touch)return;
    if(drag.active){if(event.cancelable)event.preventDefault();updatePlanDragTarget(touch.clientX,touch.clientY);finishPlanDrop();}else cancelPlanDrag();
  },{passive:false});
  viewport.addEventListener('touchcancel',()=>{if(planDragState?.touchId!==undefined)cancelPlanDrag(Boolean(planDragState?.active));},{passive:true});
  storage?.addEventListener('touchstart',event=>{
    if(userDemoSignedOut||event.touches.length!==1)return;
    const card=event.target.closest('[data-storage-task]');if(!card||event.target.closest('button'))return;
    cancelPlanDrag();const touch=event.touches[0];
    const drag={taskId:Number(card.dataset.storageTask),touchId:touch.identifier,active:false,startX:touch.clientX,startY:touch.clientY,x:touch.clientX,y:touch.clientY,target:null,block:card};
    planDragState=drag;card.classList.add('plan-hold-pending');
    drag.holdTimer=setTimeout(()=>{if(planDragState===drag)beginPlanDrag();},400);
  },{passive:false});
  document.addEventListener('touchmove',event=>{
    const drag=planDragState;if(!drag?.block?.dataset.storageTask||drag.touchId===undefined)return;
    const touch=[...event.touches].find(item=>item.identifier===drag.touchId);if(!touch)return;
    if(!drag.active){if(Math.hypot(touch.clientX-drag.startX,touch.clientY-drag.startY)>6)cancelPlanDrag();return;}
    if(event.cancelable)event.preventDefault();updatePlanDragTarget(touch.clientX,touch.clientY);
  },{passive:false,capture:true});
  document.addEventListener('touchend',event=>{
    const drag=planDragState;if(!drag?.block?.dataset.storageTask||drag.touchId===undefined)return;
    const touch=[...event.changedTouches].find(item=>item.identifier===drag.touchId);if(!touch)return;
    if(drag.active){if(event.cancelable)event.preventDefault();updatePlanDragTarget(touch.clientX,touch.clientY);finishPlanDrop();}else cancelPlanDrag();
  },{passive:false,capture:true});
  document.addEventListener('touchcancel',()=>{if(planDragState?.block?.dataset.storageTask)cancelPlanDrag(Boolean(planDragState?.active));},{passive:true,capture:true});
  viewport.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&planDragState){event.preventDefault();event.stopPropagation();cancelPlanDrag(true);return;}
    if(userDemoSignedOut)return;
    const block=event.target.closest('[data-drag-task]');if(!block)return;
    const id=Number(block.dataset.dragTask),task=dispatchTasks.find(task=>task.id===id);if(!task)return;
    if(event.key==='Delete'||event.altKey&&event.key==='Backspace'){
      event.preventDefault();event.stopPropagation();applyPlanTaskAction(id,event.key==='Delete'?'delete':'storage');viewport.focus({preventScroll:true});return;
    }
    if(!event.altKey)return;
    if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();event.stopPropagation();moveDispatchTask(id,event.key==='ArrowLeft'?-1:1);}
    else if(['ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault();event.stopPropagation();const options=dispatchRobots.filter(robot=>planDropEquipment(task,robot.id,dispatchTasks.filter(job=>job.id!==id))),index=options.findIndex(robot=>robot.id===task.robot);const robot=options[index+(event.key==='ArrowUp'?-1:1)];if(robot)requestDispatchTaskDrop(id,robot.id);
    }else return;
    viewport.querySelector(`[data-drag-task="${id}"]`)?.focus({preventScroll:true});
  });
  window.addEventListener('blur',()=>cancelPlanDrag());window.addEventListener('pagehide',()=>cancelPlanDrag());window.addEventListener('hashchange',()=>cancelPlanDrag());
}
setupDispatchDragging();
