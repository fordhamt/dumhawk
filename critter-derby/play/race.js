import {createDriver} from './webgl.js?v=3';
import {Sound} from './sound.js?mix=2';
import {load} from './runtime.js';

const el=id=>document.getElementById(id);
const root=new URL('./',import.meta.url);
const resource=name=>new URL('res/'+name,root).href;
const clip=(n,a,b)=>Math.max(a,Math.min(n,b));
const time=cs=>(cs/100).toFixed(2)+'s';
const ordinal=n=>n+((n%100>10&&n%100<14)?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
const courses={
  ocean_reef:['Ocean Reef','ocean'],glacier_slide:['Glacier Slide','glacier'],
  carnival_pier:['Carnival Pier','carnival'],sunlit_maple:['Sunlit Maple','maple'],
  honeycomb_hive:['Honeycomb Hive','hive'],waterfall_canyon:['Waterfall Canyon','waterfall'],
  volcano_gauntlet:['Volcano Gauntlet','volcano'],christmas_workshop:['Christmas Workshop','christmas'],
  forest_canopy:['Forest Canopy','forest']
};
const conditions={CLEAR_SKIES:'☀ Clear Skies',CROSSWIND_GALE:'🌬 Crosswinds',LOW_GRAV_BOUNCE:'🌙 Low-Grav Bounce',
 STICKY_SURGE:'🍯 Sticky Surge',ICE_FRENZY:'🧊 Black-Ice Drift',OVERDRIVE_BLITZ:'⚡ Hyper Overdrive',
 SHOCKWAVE_STORM:'💥 Shockwave Storm',TREMOR_RUMBLE:'🌋 Track Tremors'};
const views={MY_CRITTER:'Chase 3D',DIRECTOR_AUTO:'Director TV',FIRST_PLACE:'1st Place',LAST_MARBLE:'Last Home',HIGH_OVERVIEW:'High View'};
const cup=/^\/critter-derby\/cup(?:-(?:run|rematch|coast|score|final))?\/?$/.test(location.pathname);
const params=new URLSearchParams(cup?'biome=glacier_slide&grid=42&beat=2614&utm_source=cup&utm_medium=referral&utm_campaign=derby_cup_v2':location.search);
const raw=(params.get('biome')||params.get('c')||'').trim().toLowerCase().replace(/^(sumo_|tilt_)/,'').replaceAll('-','_');
const mapped=({sunlit_maple_grand:'sunlit_maple',helter_skelter_pier:'carnival_pier',santas_toy_workshop:'christmas_workshop'})[raw]||raw;
const original=Object.hasOwn(courses,mapped)?mapped:'glacier_slide';
const grid=params.get('grid'), beat=params.get('beat');
const challenge=Object.hasOwn(courses,mapped)&&['biome','beat','grid'].every(k=>params.getAll(k).length===1)&&
  /^[1-9]\d{0,9}$/.test(grid)&&Number(grid)<=0xffffffff&&/^[1-9]\d{3,4}$/.test(beat)&&Number(beat)<=18000;
// Published v2 times and the two Cup rounds have a fixed offline field.
// New invitations pair the course and the app's solo lobby with the same seed.
const originalField=challenge&&(params.getAll('race').length!==1||params.get('race')!=='v3');
const fixedField=()=>track===original&&originalField;
const referral=new URLSearchParams();
referral.set('utm_source',params.get('utm_source')||(challenge?'derby_friend':'playable'));
referral.set('utm_campaign',params.get('utm_campaign')||(challenge?'beat_my_time_v2':'instant_race_v2'));
if(params.has('utm_medium')||challenge)referral.set('utm_medium',params.get('utm_medium')||'referral');
referral.set('starter','loki');
for(const key of ['ref','room','track','n','ghost','c','s','t','k','gift','club','creator']) {
  const v=params.get(key);if(v&&v.length<=256)referral.set(key,v);
}
const clipMode=!cup&&location.pathname==='/critter-derby/play/'&&window.derbyShortMode?.(params);
const playLink=typeof window.derbyPlayUrl==='function'?window.derbyPlayUrl(referral,clipMode?params:null):
 'https://play.google.com/store/apps/details?id=com.critterderby.app&referrer='+encodeURIComponent(referral);
for(const a of document.querySelectorAll('.store'))a.href=playLink;
if(clipMode){
  const sumo=clipMode==='sumo';
  el('clipTitle').textContent=sumo?'Sumo Royale':'Pick your critter';
  el('clipDetail').textContent=sumo?
    'Knock your rivals out of the shrinking ring in the Android game.':
    'Choose your racer in the Android game and take on your friends in a private room.';
  for(const id of sumo?['griffin','dolphin']:['boba','loki','yuzu']){
    const racer=new Image();
    racer.alt='';
    racer.src=resource('critter_'+id+'.webp');
    el('clipCast').append(racer);
  }
  el('clipCopy').append(el('playStoreLink'));
  el('loki').hidden=true;
  el('lobby').classList.add('from-clip');
  el('clip').hidden=false;
}
const sound=new Sound(), view=el('view'), stage=el('stage');
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
const byId=new Map(),art=new Map();
let engine,gl,driver,attached=false,track=original,seed,mode='lobby',dialog='',stats,cam=0,raf=0;
let scores=[],currentTarget=0,selectedRound=1,playerInput=false;
let clock=0,accum=0,lastHUD=0,lastDigit=0,alertUntil=0,hintDismissed=false,highlighted='';
let lastRank=null;
const pacePin=document.createElement('i');
pacePin.id='pacePin';
let pointer=null,steer=0,keys=new Set(),steered=0,tiltEnabled=false,tilt=0,rotation=null;
let renderScale=1,drawCount=0,drawTime=0;
let detailed=false,keepLight=false;
const svgSound = document.querySelectorAll('.audio');
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const renderedHUD=()=>JSON.parse(engine.hud());
const fixed=1/60;
const qualifies=()=>playerInput||steered>=9;
const goodTimes=()=>scores.filter(x=>x.played).map(x=>x.cs);
const best=()=>goodTimes().length?Math.min(...goodTimes()):0;
const goal=()=>track===original&&challenge?Number(beat):best();
const randomGrid=()=>1+Math.floor(Math.random()*0x7ffffffe);
function setTrack(key){
  track=key;seed=track===original&&challenge?Number(grid):randomGrid();
  scores=[];selectedRound=1;
  el('track').textContent=courses[track][0];
  el('target').textContent=cup?'Chat Cup • Beat 26.14s':goal()?'Beat '+time(goal()):clipMode?'Turbo Chaos in your browser':'⚡ Turbo Chaos';
  el('instructions').textContent=cup?'Two runs, same grid. After GO, tap HOP or steer to score.':'Drag to steer. Tap to hop. Or use ← → and Space.';
  if(clipMode)el('instructions').textContent='Race as Loki. Drag to steer and tap to hop.';
}

function notice(text,sticky=false){
  el('notice').textContent=text;el('notice').hidden=false;
  if(!sticky)setTimeout(()=>{if(el('notice').textContent===text)el('notice').hidden=true;},3600);
}
function setAudio(){
  for(const b of svgSound){b.setAttribute('aria-label',sound.enabled?'Mute sound':'Enable sound');b.setAttribute('aria-pressed',sound.enabled);}
}
for(const b of svgSound)b.onclick=()=>{sound.toggle();setAudio();};
// Device orientation supplies the gravity direction. Apply Android's display remap and
// pass gravity and (when available) angular velocity into the app's own TiltInputShaper.
const radians=Math.PI/180;
function axes(x,y,gyro){
  const a=((screen.orientation?.angle??window.orientation??0)+360)%360;
  if(rotation!==a){rotation=a;engine.resetTilt();tilt=0;}
  const [rx,ry]=a===90?[-y,x]:a===180?[-x,-y]:a===270?[y,-x]:[x,y];
  return gyro?[rx,ry]:[-rx,-ry];
}
function orientation(e){
  if(!tiltEnabled||mode!=='race'||dialog||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
  const pitch=e.beta*radians,roll=e.gamma*radians;
  const [x,y]=axes(-Math.cos(pitch)*Math.sin(roll),Math.sin(pitch),false);
  tilt=engine.gravity(x,y,Math.cos(pitch)*Math.cos(roll),e.timeStamp,stats.canPickLane);
}
function motion(e){
  const r=e.rotationRate;
  if(!tiltEnabled||mode!=='race'||dialog||!r||![r.alpha,r.beta,r.gamma].every(Number.isFinite))return;
  const [x,y]=axes(r.beta*radians,r.gamma*radians,true);
  tilt=engine.gyro(x,y,r.alpha*radians,e.timeStamp,stats.canPickLane);
}
el('tilt').onclick=async()=>{
  try{
    if(!tiltEnabled){
      if(!window.DeviceOrientationEvent)throw new Error();
      if(typeof DeviceOrientationEvent.requestPermission==='function'&&await DeviceOrientationEvent.requestPermission()!=='granted')throw new Error();
      addEventListener('deviceorientation',orientation);addEventListener('devicemotion',motion);
      tiltEnabled=true;
      notice('Hold your phone comfortably during the countdown. Tilt to steer after GO!');
    }else{
      tiltEnabled=false;tilt=0;
      removeEventListener('deviceorientation',orientation);removeEventListener('devicemotion',motion);
    }
    el('tilt').textContent=tiltEnabled?'Tilt on ✓':'Tilt steering';
  }catch{notice('Tilt is unavailable here. Drag left or right to steer.');}
};

function size(){
  if(!gl)return;
  tagWidth=stage.clientWidth;tagHeight=stage.clientHeight;
  const scale=Math.min(devicePixelRatio||1,2,900/stage.clientWidth,1650/stage.clientHeight)*renderScale;
  const w=Math.max(2,Math.round(stage.clientWidth*scale)),h=Math.max(2,Math.round(stage.clientHeight*scale));
  if(view.width===w&&view.height===h)return;
  view.width=w;view.height=h;
  if(attached)engine.resize(w,h);
}
function discard(){
  cancelAnimationFrame(raf);raf=0;
  if(attached)engine.detach();
  attached=false;driver?.close();driver=null;
  sound.stop();clearControls();
}
function fail(e){
  console.warn('Race initialization',e?.message||'Unknown error');
  try{discard();}catch{}
  mode='lobby';el('loading').hidden=el('racing').hidden=el('results').hidden=el('panel').hidden=true;
  el('lobby').hidden=false;el('race').disabled=false;el('race').textContent='RETRY';
  notice('The 3D race needs a recent browser with WebGL 2 and WebAssembly. Try reloading, or open Critter Derby on Google Play.',true);
}
view.addEventListener('webglcontextlost',e=>{e.preventDefault();keepLight=true;fail(new Error('Graphics context lost'));});
new ResizeObserver(()=>size()).observe(stage);

function openScene(rich){
  detailed=rich;
  driver=createDriver(gl,art);globalThis.derbyGL=driver;
  engine.sceneDetail?.(rich);
  engine.attach(stats.playerId,view.width,view.height);attached=true;
  // Match RaceGLRenderer's first frame before a previous timestamp exists.
  engine.reduce(reduce.matches);engine.draw(.0083);
}
function prepareScene(){
  // Use mobile MID only where the floating-point scene targets are supported.
  // Keep the original mobile LOW path for older engines and slower devices.
  if(!keepLight&&engine.sceneDetail&&gl.getExtension('EXT_color_buffer_float')){
    try{
      openScene(true);
      if(gl.getError()===gl.NO_ERROR)return;
    }catch(e){
      if(gl.isContextLost())throw e;
    }
    keepLight=true;
    engine.detach();attached=false;driver?.close();driver=null;
    if(gl.isContextLost())throw new Error('Graphics context lost');
  }
  openScene(false);
}
async function loadRace(){
  gl??=view.getContext('webgl2',{alpha:false,antialias:false,depth:true,powerPreference:'high-performance'});
  if(!gl||gl.isContextLost())throw new Error('WebGL 2 unavailable');
  size();
  const module=engine?Promise.resolve(engine):load(new URL('derby.wasm?mix=3',root).href).then(v=>v.exports);
  const atlas=fetch(new URL('art.json?field=1',root)).then(r=>{
    if(!r.ok)throw new Error('Missing race art');
    return r.json();
  });
  // Start the surface textures in parallel with Wasm. Wait for the mobile
  // matchmaking queue before decoding the artwork for individual racers.
  async function decode(files,start,span){
    let done=0;
    await Promise.all(files.map(async({id,src})=>{
      if(!art.has(id)){
        const img=new Image();img.src=resource(src);await img.decode();art.set(id,img);
      }
      el('meter').value=Math.max(el('meter').value,start+span*(++done)/files.length);
    }));
  }
  const scenery=atlas.then(data=>decode(Object.entries(data).filter(([name])=>!name.startsWith('critter_')).map(([,entry])=>entry),8,39));
  const field=Promise.all([module,atlas]).then(async([app,data])=>{
    engine=app;
    const seats=JSON.parse(app.startField(track,seed|0,true,fixedField()?42:seed|0));
    byId.clear();
    const chosen=new Set();
    for(const entry of seats){
      byId.set(entry.id,entry);
      if(!data[entry.texture])throw new Error('Missing racer');
      chosen.add(entry.texture);
    }
    for(const [name,{id}] of Object.entries(data)){
      if(name.startsWith('critter_')&&!chosen.has(name))art.delete(id);
    }
    await decode(Array.from(chosen,name=>data[name]),47,28);
  });
  await Promise.all([scenery,field]);
  el('meter').value=79;await nextFrame();
  stats=renderedHUD();
  resetNames();
  el('loadName').textContent=stats.courseName;
  el('loadDetail').textContent=stats.layout+' • '+stats.count+' racers';
  el('meter').value=85;await nextFrame();
  engine.resetTilt();tilt=0;rotation=null;drawCount=drawTime=0;
  prepareScene();el('meter').value=100;
  await nextFrame();
}
function cupState(page){
  if(!cup)return;
  try{history.replaceState(null,'','/critter-derby/cup'+(page?'-'+page:'')+'/');}catch{}
}
async function start(){
  if(mode!=='lobby'&&mode!=='results')return;
  discard();
  mode='loading';
  el('loading').hidden=false;el('notice').hidden=el('results').hidden=el('panel').hidden=true;
  el('loadName').textContent=courses[track][0];el('loadDetail').textContent='Setting the grid…';el('meter').value=3;
  sound.open(track);sound.play('ui_tap');
  if(cup&&scores.length===2)scores=[];
  selectedRound=scores.length+1;
  currentTarget=goal();steered=0;playerInput=false;
  lastHUD=lastDigit=cam=accum=alertUntil=0;highlighted='';hintDismissed=false;lastRank=null;
  try{
    await nextFrame();await loadRace();
    mode='race';cupState(selectedRound===1?'run':'rematch');
    el('loading').hidden=el('lobby').hidden=true;el('racing').hidden=false;
    el('mini').replaceChildren(Object.assign(document.createElement('span'),{textContent:'🏁'}));
    if(currentTarget>100)el('mini').append(pacePin);
    el('condition').classList.remove('timed');
    el('condition').textContent='⚡ TURBO CHAOS • '+('★'.repeat(({CHILL:1,CLASSIC:2,WILD:3,MAYHEM:4})[stats.difficulty]||2))+' • '+(conditions[stats.condition]||'');
    sound.resume();updateStats(performance.now());position();
    clock=0;raf=requestAnimationFrame(frame);
    if(document.hidden)panel('pause');
  }catch(e){fail(e);}
}
const lane=el('lane'),startGate=el('startGate');
let lanePointer=null;
function clearControls(){lanePointer=null;pointer=null;keys.clear();steer=0;tilt=0;}
function showLane(fraction){
  const percent=clip(fraction,0,1)*100;
  lane.style.setProperty('--pos',percent+'%');
  lane.setAttribute('aria-valuenow',String(Math.round(percent)));
}
function chooseLane(fraction){
  if(mode!=='race'||dialog||!stats?.canPickLane||!Number.isFinite(fraction))return;
  const position=clip(fraction,0,1);
  if(engine.lane(position)){
    stats.lane=position;
    showLane(position);
  }
}
function pickAt(e){
  const box=lane.getBoundingClientRect();
  if(box.width)chooseLane((e.clientX-box.left)/box.width);
}
lane.addEventListener('pointerdown',e=>{
  if(e.button!==0||lanePointer!==null||pointer||dialog||!stats?.canPickLane)return;
  lanePointer=e.pointerId;lane.setPointerCapture(e.pointerId);pickAt(e);
});
lane.addEventListener('pointermove',e=>{if(e.pointerId===lanePointer)pickAt(e);});
for(const type of ['pointerup','pointercancel','lostpointercapture']){
  lane.addEventListener(type,e=>{if(e.pointerId===lanePointer)lanePointer=null;});
}
lane.addEventListener('keydown',e=>{
  if(!stats?.canPickLane||e.altKey||e.ctrlKey||e.metaKey)return;
  const step={ArrowLeft:-.075,ArrowRight:.075,ArrowUp:.075,ArrowDown:-.075,PageUp:.25,PageDown:-.25}[e.code];
  if(step===undefined&&!['Home','End'].includes(e.code))return;
  e.preventDefault();e.stopPropagation();
  chooseLane(e.code==='Home'?0:e.code==='End'?1:stats.lane+step);
});
function callout(text,duration=1300){
  const banner=el('callout');
  alertUntil=performance.now()+duration;
  if(banner.textContent!==text)banner.textContent=text;
  banner.hidden=false;
}
function hop(){
  if(mode!=='race'||dialog||!stats?.canSteer)return;
  if(engine.hop()){
    playerInput=true;stats=renderedHUD();sound.play('tap_wood_1',stats.action==='PARRY'?.675:.6425);
    callout(stats.action==='PARRY'?'⚡ PERFECT BOING! NICE NUDGE!':'⚡ TURBO HOP BOOST!');
    updateStats(performance.now());
  }
}
function shift(direction){
  if(!engine.juke(direction))return false;
  playerInput=true;callout(direction>0?'💨 SIDE JUKE RIGHT!':'💨 SIDE JUKE LEFT!');return true;
}
view.addEventListener('pointerdown',e=>{
  if(mode!=='race'||dialog||pointer||lanePointer!==null||e.button!==0)return;
  view.setPointerCapture(e.pointerId);
  pointer={id:e.pointerId,x:e.clientX,start:e.clientX,y:e.clientY,when:e.timeStamp,last:e.timeStamp,drag:false,flick:false,gate:stats.canPickLane};
});
view.addEventListener('pointermove',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;
  const dx=e.clientX-pointer.x,dist=e.clientX-pointer.start,dt=Math.max(1,e.timeStamp-pointer.when);
  const rect=stage.getBoundingClientRect();
  if(!pointer.drag&&Math.hypot(dist,e.clientY-pointer.y)<5)return;
  pointer.drag=true;pointer.x=e.clientX;
  // A drag that began before Go can never turn into a juke.
  if(pointer.gate){chooseLane((e.clientX-rect.left)/rect.width);return;}
  if(!stats.canSteer)return;
  const velocity=Math.abs(dx)*devicePixelRatio/Math.max(1,e.timeStamp-pointer.last);pointer.last=e.timeStamp;
  if(!pointer.flick&&Math.abs(dist)>=rect.width*.075&&(dt<=210||velocity>=1.35)){
    if(shift(Math.sign(dist))){pointer.flick=true;steer=Math.sign(dist)*.55;}
  }
  steer=clip(steer+dx/(rect.width*.22),-1,1);
});
function endPointer(e){
  if(!pointer||pointer.id!==e.pointerId)return;
  const tapped=!pointer.drag&&!pointer.gate&&e.type==='pointerup'&&e.timeStamp-pointer.when<450;
  pointer=null;if(tapped)hop();
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(name,endPointer);
addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(dialog)closePanel();else if(mode==='race')panel('pause');
    return;
  }
  if(dialog||mode!=='race'||e.metaKey||e.ctrlKey||e.altKey)return;
  if(['Space','ArrowLeft','ArrowRight','KeyA','KeyD','KeyC','KeyP'].includes(e.code)){
    if(e.target instanceof HTMLButtonElement&&e.code==='Space'&&e.target.matches(':focus-visible'))return;
    e.preventDefault();if(e.repeat)return;
    const dir=({ArrowLeft:-1,KeyA:-1,ArrowRight:1,KeyD:1})[e.code];
    if(dir&&stats.canPickLane){chooseLane(stats.lane+dir*.075);return;}
    if(dir&&e.shiftKey&&stats.canSteer)shift(dir);
    keys.add(e.code);
    if(e.code==='Space')hop();
    if(e.code==='KeyC')camera();
    if(e.code==='KeyP')panel('pause');
  }
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',clearControls);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='race'&&!dialog)panel('pause');});
function camera(){
  if(mode!=='race'||dialog)return;
  cam=(cam+1)%Object.keys(views).length;
  const name=Object.keys(views)[cam];engine.mode(name);callout(views[name]);sound.play('ui_tap');
}
el('camera').onclick=camera;
el('fireworks').onclick=()=>{if(mode==='race'&&!dialog){engine.celebrate();sound.play('ui_tap');}};
el('hop').onclick=hop;
el('hint').onclick=()=>{el('hint').hidden=true;hintDismissed=true;};

function step(){
  if(!pointer){steer*=.8;if(Math.abs(steer)<.015)steer=0;}
  const keydir=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
  const input=clip(keydir||(steer+(tiltEnabled?tilt:0)),-1,1);
  if(stats.canSteer&&Math.abs(input)>.15)steered++;
  engine.advance(fixed,input);
}
function frame(now){
  if(dialog||mode!=='race')return;
  try{
    const dt=clock?clip((now-clock)/1000,0,.45):fixed;
    // Change graphics only. Preserve 60 Hz physics and the current camera.
    drawCount++;drawTime+=dt;
    if(drawTime>=1.4){
      if(detailed&&drawCount/drawTime<36){
        engine.sceneDetail(false);detailed=false;keepLight=true;
      }
      if(drawCount/drawTime<24&&renderScale>.66){renderScale=Math.max(.66,renderScale*.82);size();}
      drawCount=drawTime=0;
    }
    accum+=dt;clock=now;
    let event=false,cue='';
    while(accum+1e-10>=fixed){
      step();accum-=fixed;
      sound.frame(engine);
      if(engine.hasEvents()){
        event=true;
        // Read every fixed step, including steps between draws. The camera
        // and the course determine which mobile alerts belong on screen.
        cue=engine.sceneCue?.()||cue;
      }
      if(engine.finished())break;
    }
    if(event||now-lastHUD>=110||engine.finished()){
      stats=renderedHUD();
      if(cue&&!stats.canPickLane&&!stats.finished)callout(cue);
      lastHUD=now;updateStats(now);
    }
    // Match the app's animation clock. CameraDirector uses race time to catch
    // up on delayed frames. Keep every physics step and sound command above.
    engine.draw(clip(dt,.001,.05));position();
    if(stats.finished){settle();return;}
    raf=requestAnimationFrame(frame);
  }catch(e){fail(e);}
}
// The mobile overlay favors the player, then the leader and nearby racers.
// Keep last frame's names until a newcomer is 2.5 m closer to avoid flicker.
const rivals=new Map();
let tagWidth=0,tagHeight=0,lastLeader='';
function resetNames(){
  for(const r of rivals.values())r.node.remove();
  rivals.clear();lastLeader='';
  for(const entry of byId.values()){
    if(entry.player)continue;
    const node=document.createElement('span');
    node.className='rival';node.textContent=entry.name;node.hidden=true;
    el('tags').append(node);
    rivals.set(entry.id,{node,id:entry.id});
  }
  el('lead').hidden=true;el('tags').setAttribute('aria-hidden','true');
}
function position(){
  const w=tagWidth,h=tagHeight;
  if(!w||!h)return;
  const you=el('you'),lead=el('lead'),marked=[];
  const scale=clip(Math.min(w/390,h/800),.88,1.3);
  if(engine.project(stats.playerId)){
    const sx=engine.x(),sy=engine.y();
    you.hidden=sx<0||sx>1||sy<.07||sy>1;
    if(!you.hidden){
      const x=clip(sx*w,55,w-55),y=clip((sy-.044)*h,Math.max(58,h*.115),h*.88);
      you.style.left=x+'px';you.style.top=y+'px';
      marked.push({x,y:y-13*scale,width:116*scale});
      // The YOU tag is raised and clamped. Keep rival names clear of the
      // projected racer and pointer as well, even near an edge of the screen.
      marked.push({x:sx*w,y:sy*h+6*scale,width:36*scale,clearance:31*scale});
    }
  }else you.hidden=true;
  if(stats.canPickLane){
    lead.hidden=true;
    for(const r of rivals.values())r.node.hidden=true;
    return;
  }
  const candidates=[];
  for(const r of rivals.values()){
    const first=r.id===stats.leaderId;
    if(engine.project(r.id)){
      r.x=engine.x()*w;r.y=engine.y()*h-5*scale;
      r.d=first?-1e5:engine.depth()-(r.node.hidden?0:2.5);
      r.width=Math.max(96,(r.node.textContent.length+(first?3:0))*9+10)*scale;
      if(r.x>r.width*.5+2&&r.x<w-r.width*.5-2&&r.y<h*.82)candidates.push(r);
    }
  }
  candidates.sort((a,b)=>a.d-b.d);
  const shown=new Set();
  let showLeader=false;
  for(const r of candidates.slice(0,12)){
    const first=r.id===stats.leaderId;
    const x=r.x, width=r.width, lift=23*scale;
    let y=r.y;
    const overlaps=()=>marked.some(tag=>Math.abs(x-tag.x)<(width+tag.width)*.5&&Math.abs(y-tag.y)<(tag.clearance??lift));
    if(overlaps()){y-=lift;if(overlaps())continue;}
    // Leave the standings, countdown, temporary callouts and minimap clear.
    if(y<Math.max(.115*h,88)||y<.44*h&&x<.45*w||
       y<h*.22&&!el('callout').hidden||y>.37*h&&y<.72*h&&x+width*.5>.88*w)continue;
    marked.push({x,y,width});
    const node=first?lead:r.node;
    if(first)showLeader=true;else shown.add(r.id);
    node.style.left=x.toFixed(1)+'px';node.style.top=y.toFixed(1)+'px';
  }
  lead.hidden=!showLeader;
  for(const r of rivals.values()){
    const hide=!shown.has(r.id);
    if(r.node.hidden!==hide)r.node.hidden=hide;
  }
}
function chip(racer,full=false){
  const row=document.createElement('div'),entry=byId.get(racer.id);
  row.className='racer'+(entry.player?' me':'');
  const rank=document.createElement('i');rank.textContent=racer.rank;
  const icon=new Image();icon.src=resource(entry.texture+'.webp');icon.alt='';
  const name=document.createElement('span');name.textContent=full?entry.name:entry.name.slice(0,8);
  if(full||!entry.player)row.append(rank);
  row.append(icon,name);
  if(full){
    const right=document.createElement('b');right.textContent=racer.finishTime?time(Math.round(racer.finishTime*100)):Math.round(racer.progress*100)+'%';row.append(right);
  }else if(entry.player){
    const place=document.createElement('strong'),total=document.createElement('small');
    place.textContent=ordinal(racer.rank).toUpperCase();
    total.textContent=' / '+stats.count;
    if(lastRank!==null&&lastRank!==racer.rank)place.className=racer.rank<lastRank?'gained':'lost';
    place.append(total);row.append(place);
  }
  return row;
}
// Timed links contain a goal, not a recording. Match GhostPaceEvaluator's
// TargetPace fallback using the simulation clock, even when rendering stalls.
function paceProgress(elapsed,centiseconds){
  const seconds=Math.fround(centiseconds/100);
  if(!Number.isFinite(elapsed)||elapsed<=0||!Number.isFinite(seconds)||seconds<=.1)return 0;
  return Math.min(1,Math.fround(Math.fround(elapsed)/seconds));
}
function updateStats(now){
  const h=stats, line=el('rank');
  const racing=cup&&qualifies()?'🏆 CUP RUN':'🏆 RACING';
  el('phase').textContent=h.canPickLane?'🏆 GET READY':h.finishTime?'🏆 FINISHED':h.phase==='PHOTO_FINISH'?'📸 PHOTO':racing;
  el('timer').textContent=h.canPickLane?(cup?selectedRound+'/2':''):(h.finishTime??h.elapsed).toFixed(1)+'s';
  if(h.countdownDigit!==lastDigit){
    if(!h.countdownDigit){sound.play('countdown_go',1);callout('GO! GO! GO!',2000);}
    else sound.play('countdown_tick',.9025);
    lastDigit=h.countdownDigit;
    el('lights').dataset.step=String(lastDigit);
    Array.from(el('pips').children).forEach((pip,i)=>pip.classList.toggle('on',lastDigit<=4-i));
  }
  if(!h.canPickLane&&!startGate.hidden){
    lanePointer=null;
    if(document.activeElement===lane)lane.blur();
  }
  startGate.hidden=!h.canPickLane;
  if(h.canPickLane)showLane(h.lane);
  el('count').textContent=h.countdownDigit||'';
  el('condition').hidden=h.elapsed>2.8&&!currentTarget;
  if(currentTarget>100){
    pacePin.style.top=(8+paceProgress(h.elapsed,currentTarget)*84)+'%';
    if(h.elapsed>2.8&&!el('condition').classList.contains('timed')){
      el('condition').classList.add('timed');
      el('condition').textContent='TARGET PACE • '+time(currentTarget);
    }
  }
  const sorted=h.runners.slice().sort((a,b)=>a.rank-b.rank);
  const from=clip(h.rank-2,0,sorted.length-3),close=sorted.slice(from,from+3);
  const key=close.map(r=>r.id+r.rank).join('|');
  if(key!==highlighted){
    highlighted=key;line.replaceChildren(...close.map(r=>chip(r)));
    lastRank=h.rank;
    const more=document.createElement('div');more.textContent='▾ +'+(sorted.length-3);
    more.style.cssText='padding:.25em .6em;font-size:.9em;color:#a2c0e5';line.append(more);
  }
  if(lastLeader!==h.leaderId){
    el('lead').textContent='👑 '+h.leaderName;
    if(lastLeader&&!h.canPickLane&&!h.finished&&!h.finishTime&&h.elapsed>2.8&&now>alertUntil)
      callout(h.leaderId===h.playerId?'YOU TAKE THE LEAD!':h.leaderName+' TAKES THE LEAD!',1450);
    lastLeader=h.leaderId;
  }
  const mini=el('mini');
  for(const r of sorted){
    let p=el('pin'+r.id);
    const me=r.id===h.playerId,first=r.rank===1;
    if(!p){p=document.createElement('div');p.id='pin'+r.id;mini.append(p);}
    p.hidden=r.rank>18&&!me;
    p.className='pin'+(me?' hero':'')+(first?' first':'');
    p.style.top=(8+clip(r.progress,0,1)*84)+'%';
    if(me&&!p.firstChild){const img=new Image();img.src=resource(byId.get(r.id).texture+'.webp');img.alt='';p.append(img);}
  }
  if(now>alertUntil)el('callout').hidden=true;
  el('hop').disabled=!h.canSteer;el('hop').querySelector('span').textContent=h.hopCooldown>.01?h.hopCooldown.toFixed(1):'HOP!';
  const carving=h.canSteer&&Math.abs(steer)>.08;
  el('carve').hidden=!carving;
  if(carving){
    const amount=Math.trunc(Math.abs(steer)*100)+'%';
    el('carve').textContent=steer<0?'◀ CARVING LEFT • '+amount:'CARVING RIGHT • '+amount+' ▶';
  }
  if(cup){
    el('hint').hidden=!h.canSteer||!!h.finishTime||carving||hintDismissed||qualifies();
    el('hint').querySelector('span').textContent='Tap HOP or steer for a Cup time';
  }else{
    el('hint').hidden=h.canPickLane||carving||hintDismissed||h.elapsed>6;
    el('hint').querySelector('span').textContent=h.canPickLane?'Drag to choose your starting lane':tiltEnabled?'Tilt to steer • tap anywhere to hop':'Drag to steer • tap anywhere to hop';
  }
}

function panel(kind){
  if(dialog||mode==='loading')return;
  dialog=kind;
  if(mode==='race'){cancelAnimationFrame(raf);sound.pause();clearControls();}
  const list=el('choices');list.replaceChildren();list.className=kind==='tracks'?'':'list';
  el('heading').textContent=kind==='tracks'?'CHOOSE A COURSE':kind==='pause'?'PAUSED':'STANDINGS';
  el('quit').hidden=mode!=='race';el('close').textContent=mode==='race'?'RESUME':'BACK';
  if(kind==='tracks'){
    for(const [key,[name,photo]] of Object.entries(courses)){
      const b=document.createElement('button'),img=new Image();
      img.src=new URL('../assets/courses/'+photo+'.jpg',root).href;img.alt='';img.className='course';
      b.append(img,document.createTextNode(name));b.setAttribute('aria-current',key===track);
      b.onclick=()=>{
        if(cup){location.assign('/critter-derby/play/?biome='+key);return;}
        closePanel();home();setTrack(key);
      };list.append(b);
    }
  }else if(kind==='pause'){
    const p=document.createElement('p');p.textContent=stats.courseName+' • '+stats.layout;
    const tip=document.createElement('p');tip.style.cssText='margin:1em .4em;color:#b1d5ff';
    tip.textContent='Drag to steer. Flick sideways to juke. Tap to hop or parry a bumper. On a keyboard use the arrow keys, Shift + arrow and Space.';
    list.append(p,tip);
  }else{
    const rows=stats.finished?stats.results:[...stats.runners].sort((a,b)=>a.rank-b.rank);
    list.append(...rows.map(r=>chip(r,true)));
  }
  el('panel').hidden=false;el('panel').style.zIndex=5;el('close').focus({preventScroll:true});
}
function closePanel(){
  dialog='';el('panel').hidden=true;
  if(mode==='race'){clock=0;sound.resume();raf=requestAnimationFrame(frame);}
}
function home(){
  discard();dialog='';mode='lobby';cupState('');
  el('racing').hidden=el('panel').hidden=el('results').hidden=true;
  el('lobby').hidden=false;el('notice').hidden=true;el('race').textContent='RACE!';
  setTrack(track);
}
function settle(){
  mode='results';sound.stop();sound.play('podium_fanfare',stats.rank<=3?1:.857);
  el('racing').hidden=true;
  const me=stats.results.find(r=>r.id===stats.playerId);
  if(!me||stats.results.length!==stats.count)throw new Error('Incomplete finish');
  const cs=Math.round(me.finishTime*100),played=qualifies();
  scores.push({cs,played,rank:me.rank});
  cupState(!played?'coast':scores.length===1?'score':'final');
  el('place').textContent=cup?(played?'CUP TIME RECORDED':'NO CUP TIME'):'FINISHED #'+me.rank+'!';
  const label=cup?'Run '+selectedRound+'/2 • '+ordinal(me.rank)+' place':courses[track][0];
  el('stats').replaceChildren(Object.assign(document.createElement('span'),{textContent:label}),
    Object.assign(document.createElement('span'),{textContent:'🏁 '+time(cs)}));
  const stage=el('winners');stage.replaceChildren();
  const results=[...stats.results].sort((a,b)=>a.rank-b.rank);
  const plinthFiles=['podium_plinth_gold_1st.webp','podium_plinth_silver_2nd.webp','podium_plinth_bronze_3rd.webp'];
  const trophyFiles=['ic_podium_trophy_1st_3d.webp','ic_podium_trophy_2nd_3d.webp','ic_podium_trophy_3rd_3d.webp'];
  for(const i of [1,0,2]){
    const r=results[i],w=byId.get(r.id),tile=document.createElement('div');
    tile.className='winner'+(i===0?' champ':i===2?' third':'')+(r.id===stats.playerId?' me':'');
    const namePill=document.createElement('span');namePill.className='winner-name';
    namePill.textContent=(i===0?'👑 ':'')+w.name;
    const face=new Image();face.className='winner-marble';face.src=resource(w.texture+'.webp');face.alt=w.species;
    const plinthWrap=document.createElement('div');plinthWrap.className='plinth-wrap';
    const plinthArt=new Image();plinthArt.className='plinth-art';plinthArt.alt='';plinthArt.src=resource(plinthFiles[i]);
    const plaque=document.createElement('div');plaque.className='plinth-plaque';
    const badge=new Image();badge.alt='';badge.src=resource(trophyFiles[i]);
    const rankNum=document.createElement('em');rankNum.textContent='#'+(i+1);
    const finishLbl=document.createElement('small');finishLbl.textContent=time(Math.round(r.finishTime*100));
    plaque.append(badge,rankNum,finishLbl);
    plinthWrap.append(plinthArt,plaque);
    tile.append(namePill,face,plinthWrap);stage.append(tile);
  }
  let result=el('summary'),detail=document.createElement('b');
  const target=currentTarget;
  if(cup&&!played){
    detail.textContent='Picking a lane alone doesn’t count.';
    result.replaceChildren(detail,document.createElement('br'),'After GO, tap HOP or steer.'+(best()?' Best '+time(best()):''));
  }else if(!played){
    detail.textContent='Coast run • no challenge time';
    result.replaceChildren(detail,document.createElement('br'),'Hop or steer during the race to post a time.');
  }else{
    const message=target?(cs===target?'Tied '+time(target):cs<target?'Beat '+time(target)+' by '+time(target-cs):time(cs-target)+' behind '+time(target)):'Time to beat • '+time(cs);
    detail.textContent=message;
    result.replaceChildren(detail,document.createElement('br'),cup?'Cup best • '+time(best()):'Best on this grid • '+time(best()));
  }
  el('manual').hidden=true;el('challenge').textContent=best()?'Challenge':'Share track';
  el('retry').textContent=cup?(scores.length===1?'↻ RUN 2 OF 2':'↻ NEW CUP'):'↻ RUN IT BACK!';
  el('results').hidden=false;
}
async function share(){
  const link=new URL('https://dumhawk.com/critter-derby/play/');
  link.searchParams.set('biome',track);
  link.searchParams.set('race',fixedField()?'v2':'v3');
  const value=best(), count=scores.length;
  if(value>=1000&&value<=18000){link.searchParams.set('beat',value);link.searchParams.set('grid',seed);}
  const text=link.searchParams.has('beat')?'Can you beat my '+time(value)+' on '+courses[track][0]+' in Critter Derby?':'Race Loki on '+courses[track][0]+' in Critter Derby.';
  if(navigator.share){
    try{await navigator.share({title:'Critter Derby',text,url:link.href});return;}
    catch(e){if(e.name==='AbortError')return;}
  }
  if(mode!=='results'||count!==scores.length)return;
  try{
    await navigator.clipboard.writeText(text+' '+link.href);
    el('challenge').textContent='Copied!';
  }catch{
    const box=el('manual');box.value=link.href;box.hidden=false;box.focus();box.select();
  }
}
el('pause').onclick=()=>panel('pause');el('board').onclick=el('times').onclick=()=>panel('standings');
el('courses').onclick=el('change').onclick=()=>panel('tracks');
el('close').onclick=closePanel;el('quit').onclick=el('home').onclick=home;
el('challenge').onclick=share;el('race').onclick=el('retry').onclick=start;
el('race').disabled=false;
setTrack(original);setAudio();
if(cup){el('courses').disabled=true;el('courses').textContent='❄ Glacier Slide';}
