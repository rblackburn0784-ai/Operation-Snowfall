/* v2.9.11 — persistent opt-in soundtrack, separate from game and effects. */
(function(){
"use strict";
const DEFAULTS={enabled:true,volume:35,muted:false,shuffle:false,repeat:"off"};
const STORAGE="snowfall-radio-v1";
const AUDIO_EXT=/\.(mp3|ogg|opus|m4a|aac|wav|flac|webm)$/i;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const R2_ORIGIN="https://pub-7fff57b508884e0aa219f95ff6531eac.r2.dev";
// Permit only exact file paths in the committed host-controlled soundtrack bucket.
// No arbitrary domains, query strings, fragments, traversal or injected HTML.
function allowedMedia(value,kind){
 if(typeof value!=="string")return false;
 const prefix=value.startsWith(R2_ORIGIN+"/")?R2_ORIGIN+"/":value.startsWith("/static/music/")?"/static/music/":null;
 if(!prefix)return false;
 const file=value.slice(prefix.length);
 return kind==="cover"?/^[a-z0-9_-]+\.(png|webp|jpg|jpeg)$/i.test(file):/^[a-z0-9_-]+\.(mp3|ogg|opus|m4a|aac|wav|flac|webm)$/i.test(file);
}
function matchingCover(src,cover){
 return allowedMedia(cover,"cover")&&cover.replace(/\.[^.]+$/,"")===src.replace(/\.[^.]+$/,"")?cover:null;
}
function prefs(raw){
 const p=raw&&typeof raw==="object"?raw:{};
 return {enabled:typeof p.enabled==="boolean"?p.enabled:true,
 volume:typeof p.volume==="number"&&Number.isFinite(p.volume)?Math.round(clamp(p.volume,0,100)):35,
 muted:p.muted===true,shuffle:p.shuffle===true,repeat:["off","all","one"].includes(p.repeat)?p.repeat:"off"};
}
function catalogue(raw){
 const result=[],seen=new Set();
 for(const t of Array.isArray(raw)?raw:[]){
  if(!t||typeof t.id!=="string"||! /^[a-z0-9_-]{1,64}$/i.test(t.id)||seen.has(t.id)||
    typeof t.title!=="string"||!t.title.trim()||typeof t.src!=="string"||
    !allowedMedia(t.src,"audio"))continue;
  seen.add(t.id);result.push({id:t.id,title:t.title.trim().slice(0,120),artist:typeof t.artist==="string"?t.artist.trim().slice(0,100):"",src:t.src,cover:matchingCover(t.src,t.cover),local:false});
 }
 return result;
}
// Presentation only: never show an on-air lamp for a paused, muted or failed broadcast.
function programmeSummary(tracks,current){
 const shared=tracks.filter(t=>!t.local),local=tracks.length-shared.length;
 const i=shared.findIndex(t=>t.id===current?.id);
 const recordCount=shared.length+" original record"+(shared.length===1?"":"s");
 return {count:recordCount+(local?" · "+local+" local preview"+(local===1?"":"s"):""),
 position:current?.local?"Local preview":i>=0?"Record "+String(i+1).padStart(2,"0")+" of "+String(shared.length).padStart(2,"0"):"Choose a record"};
}
function broadcastState(s){
 if(!s.owner||!s.settings.enabled)return "off";
 if(s.starting||s.buffering)return "tuning";
 if(s.playing)return s.settings.muted||s.settings.volume===0?"muted":"on-air";
 return s.current?"paused":"standby";
}
function volumeAngle(volume){
 const n=Number.isFinite(volume)?clamp(volume,0,100):0;
 return -135+n*2.7;
}
function volumeStep(volume,delta){
 return clamp((Number.isFinite(volume)?Math.round(volume):0)+delta,0,100);
}
function formatTime(n){if(!Number.isFinite(n)||n<0)return "0:00";n=Math.floor(n);return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");}
function makeOrder(tracks,current,shuffle,random=Math.random){
 const ids=tracks.map(t=>t.id);
 if(!shuffle)return ids;
 const rest=ids.filter(id=>id!==current);
 for(let i=rest.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]];}
 return ids.includes(current)?[current,...rest]:rest;
}
function nextTrack(order,current,delta,automatic,repeat){
 if(!order.length)return null;
 const i=order.indexOf(current);
 if(automatic&&repeat==="one"&&i>=0)return current;
 if(i<0)return order[0];
 const n=i+delta;
 if(n>=0&&n<order.length)return order[n];
 if(automatic&&repeat==="off")return null;
 return order[(n+order.length)%order.length];
}
function createController({audio,tracks=[],storage=null,notify=()=>{},urls=null,random=Math.random}){
 const shared=catalogue(tracks);let local=[],serial=0,owner=null,current=null,order=[],generation=0,starting=false,buffering=false,wanted=false,volumeLimited=false,message="";
 let settings=prefs(DEFAULTS);
 try{settings=prefs(JSON.parse(storage?.getItem(STORAGE)||"null"))}catch{}
 const all=()=>[...shared,...local];
 const selected=()=>all().find(t=>t.id===current)||null;
 const state=()=>({owner,tracks:all(),current:selected(),settings:{...settings},playing:!!owner&&settings.enabled&&wanted&&!audio.paused&&!buffering,starting,buffering,volumeLimited,message,
  elapsed:current&&Number.isFinite(audio.currentTime)?audio.currentTime:0,duration:current&&Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:0});
 const emit=()=>notify(state());
 function rebuild(){order=makeOrder(all(),current,settings.shuffle,random);}
 function volume(){
  try{audio.volume=settings.volume/100;volumeLimited=Math.abs(audio.volume-settings.volume/100)>.01;}catch{volumeLimited=true;}
  try{audio.muted=settings.muted;}catch{}
 }
 function pause(){generation++;wanted=false;starting=false;buffering=false;audio.pause();emit();}
 function unload(){current=null;pause();audio.removeAttribute("src");audio.load();}
 function releaseLocal(){for(const t of local)try{urls?.revokeObjectURL(t.src)}catch{}local=[];}
 function setOwner(value){
  const next=value==null?null:String(value);
  if(next===owner)return;
  owner=next;unload();releaseLocal();message="";rebuild();emit();
 }
 async function play(id){
  if(!owner||!settings.enabled)return false;
  let track=all().find(t=>t.id===(id||current))||(!id?all().find(t=>t.id===order[0])||all()[0]:null);
  if(!track)return false;
  if(current!==track.id||audio.error){pause();current=track.id;audio.src=track.src;audio.load();}
  if(!order.includes(current))rebuild();
  const attempt=++generation;wanted=true;starting=true;buffering=false;message="";volume();emit();
  try{
   if(audio.ended)audio.currentTime=0;
   await audio.play();
   if(attempt!==generation||!owner||!settings.enabled||!wanted)return false;
   starting=false;emit();return true;
  }catch{if(attempt===generation){message="Playback could not start. Try Play again or choose another track.";pause();}return false;}
 }
 function toggle(){if(wanted||starting||!audio.paused){pause();return Promise.resolve(false);}return play();}
 function step(delta,automatic=false){
  if(!owner||!settings.enabled)return Promise.resolve(false);
  const id=nextTrack(order,current,delta,automatic,settings.repeat);
  if(!id){pause();return Promise.resolve(false);}
  if(id===current){try{audio.currentTime=0;}catch{}}
  return play(id);
 }
 function previous(){if(audio.currentTime>3&&current){seek(0);return Promise.resolve(true);}return step(-1);}
 function seek(fraction){if(!owner||!current||!Number.isFinite(fraction)||!Number.isFinite(audio.duration)||audio.duration<=0)return;try{audio.currentTime=clamp(fraction,0,1)*audio.duration;}catch{}emit();}
 function change(patch){
  const before=settings;settings=prefs({...settings,...patch});
  if(before.shuffle!==settings.shuffle)rebuild();
  if(!settings.enabled)pause();volume();
  try{storage?.setItem(STORAGE,JSON.stringify(settings))}catch{}emit();
 }
 function addLocal(files){
  if(!owner||!urls)return 0;
  let count=0;
  for(const f of Array.from(files||[])){
   if(local.length>=20)break;
   if(!f||typeof f.name!=="string"||!AUDIO_EXT.test(f.name)||!Number.isFinite(f.size)||f.size<=0||f.size>50*1024*1024||
     (f.type&&!f.type.startsWith("audio/")&&!["application/ogg","video/webm","application/octet-stream"].includes(f.type)))continue;
   try{const src=urls.createObjectURL(f);local.push({id:"local:"+ ++serial,title:f.name.replace(AUDIO_EXT,"").slice(0,120),artist:"Local preview",src,cover:null,local:true});count++;}catch{}
  }
  rebuild();message=count?count+" local track"+(count===1?"":"s")+" added. Select one to play.":"No supported files added. Limit: 20 tracks, 50 MB each.";emit();return count;
 }
 function clearLocal(){if(!local.length)return;if(selected()?.local)unload();releaseLocal();rebuild();message="Local preview cleared.";emit();}
 function mediaEvent(type){
  if((type==="play"||type==="playing")&&(!owner||!settings.enabled||!wanted)){audio.pause();return;}
  if(type==="ended"){if(owner&&current&&settings.enabled&&wanted&&audio.ended!==false)void step(1,true);return;}
  if(type==="waiting"&&wanted&&!audio.paused)buffering=true;
  if(type==="playing")buffering=false;
  if(type==="pause"&&audio.paused&&!audio.ended&&!starting){wanted=false;buffering=false;}
  if(type==="error"&&current&&audio.error){message="This audio file is unavailable or unsupported. Choose another track.";pause();return;}
  emit();
 }
 for(const e of ["play","playing","waiting","pause","ended","loadedmetadata","durationchange","timeupdate","error","volumechange"])audio.addEventListener(e,()=>mediaEvent(e));
 rebuild();volume();
 return {state,setOwner,play,pause,toggle,next:()=>step(1),previous,seek,change,addLocal,clearLocal};
}
let controller=null,mounted=false,panelOpen=false,desiredOwner=null,trackKey="",closeMountedPanel=null;
function mount({toggleCombatSound=()=>{}}={}){
 if(mounted)return;const el=id=>document.getElementById(id),audio=el("radioAudio"),root=el("snowfallRadio");
 if(!audio||!root)return;mounted=true;
 let storage=null;try{storage=globalThis.localStorage}catch{}
 const panel=el("radioPanel"),expand=el("radioExpand");
 function setPanel(open,restore=false){
  panelOpen=!!open;panel.hidden=!panelOpen;expand.setAttribute("aria-expanded",String(panelOpen));
  root.dataset.expanded=String(panelOpen);
  if(panelOpen){
   panel.scrollTop=0;
   if(globalThis.matchMedia?.("(max-width:980px)").matches)el("radioClose").focus({preventScroll:true});
  }else if(restore)expand.focus({preventScroll:true});
 }
 closeMountedPanel=()=>{if(panelOpen){setPanel(false);render(controller.state());}};
 // Use a single scroll surface on mobile; move focus to the destination for keyboard users.
 for(const button of root.querySelectorAll("[data-radio-jump]"))button.addEventListener("click",()=>{
  const target=el(button.dataset.radioJump);
  if(!panelOpen||!target||!panel.contains(target))return;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"start",behavior:"auto"});
 });
 function showCover(image,url){
  const next=url||"";
  if((image.dataset.cover||"")===next)return;
  image.dataset.cover=next;image.hidden=!next;
  if(next)image.src=next;else image.removeAttribute("src");
 }
 function render(s){
  root.hidden=!s.owner;
  const broadcast=broadcastState(s);
  root.dataset.broadcast=broadcast;
  const broadcastLabel=el("radioBroadcastStatus");
  const broadcastText={"off":"Off","tuning":"Tuning…","muted":"Muted","on-air":"On air","paused":"Paused","standby":"Standby"}[broadcast];
  if(broadcastLabel.textContent!==broadcastText)broadcastLabel.textContent=broadcastText;
  if(!s.owner&&panelOpen)setPanel(false);
  el("radioNow").textContent=s.current?s.current.title:s.tracks.length?"Original Christmas soundtrack":"Soundtrack coming soon";
  const art=s.owner?s.current?.cover:null;
  showCover(el("radioMiniCover"),art);
  showCover(el("radioLargeCover"),panelOpen?art:null);
  el("radioTrackTitle").textContent=s.current?.title||"Operation Snowfall";
  el("radioTrackArtist").textContent=s.current?.artist||"Original Christmas soundtrack";
  const programme=programmeSummary(s.tracks,s.current);
  el("radioTrackPosition").textContent=programme.position;
  el("radioProgrammeCount").textContent=programme.count;
  const blocked=!s.owner||!s.settings.enabled||!s.tracks.length;
  for(const id of ["radioToggle","radioPlay","radioPrevious","radioNext"])el(id).disabled=blocked;
  const active=s.playing||s.starting||s.buffering;
  el("radioToggle").textContent=active?"Ⅱ":"▶";el("radioToggle").setAttribute("aria-label",active?"Pause music":"Play music");
  el("radioPlay").textContent=active?"Pause":"Play";
  const status=s.message||(!s.settings.enabled?"Music disabled. Enable it to play.":!s.tracks.length?"The original soundtrack has not been added yet. Preview your own audio below.":s.starting?"Starting playback…":s.buffering?"Buffering broadcast…":s.playing?"Playing":s.current?"Paused":"Select a track or press Play.");
  if(el("radioStatus").textContent!==status)el("radioStatus").textContent=status;
  el("radioEnabled").checked=s.settings.enabled;el("radioVolume").value=s.settings.volume;el("radioVolumeValue").textContent=s.settings.volume+"%";
  el("radioVolumeNeedle").setAttribute("transform","rotate("+volumeAngle(s.settings.volume)+" 50 50)");
  el("radioVolume").disabled=s.volumeLimited;
  el("radioVolumeHelp").hidden=!s.volumeLimited;
  el("radioVolumeDown").disabled=s.volumeLimited||s.settings.volume<=0;el("radioVolumeUp").disabled=s.volumeLimited||s.settings.volume>=100;
  el("radioVolume").setAttribute("aria-valuetext",s.settings.volume+" percent"+(s.settings.muted?", muted":""));
  el("radioMute").setAttribute("aria-pressed",String(s.settings.muted));el("radioMute").textContent=s.settings.muted?"Unmute":"Mute";
  root.dataset.musicMuted=String(s.settings.muted);
  el("radioShuffle").checked=s.settings.shuffle;el("radioRepeat").value=s.settings.repeat;
  el("radioElapsed").textContent=formatTime(s.elapsed);el("radioDuration").textContent=formatTime(s.duration);
  el("radioSeek").disabled=!s.duration||blocked;el("radioSeek").value=s.duration?Math.round(clamp(s.elapsed/s.duration,0,1)*1000):0;
  el("radioSeek").setAttribute("aria-valuetext",formatTime(s.elapsed)+" of "+formatTime(s.duration));
  el("radioClearLocal").disabled=!s.tracks.some(t=>t.local);
  const key=JSON.stringify([s.tracks.map(t=>[t.id,t.title,t.artist,t.cover]),s.current?.id,blocked,!!s.owner,panelOpen]);
  if(key!==trackKey){
   trackKey=key;const list=el("radioTracks"),previousFocus=document.activeElement;
   const focusedId=list.contains(previousFocus)?previousFocus?.dataset?.recordId:null;
   const previousScroll=list.scrollTop;
   list.replaceChildren();
   if(!s.tracks.length){const li=document.createElement("li");li.className="subtle";li.textContent="No shared soundtrack tracks yet.";list.append(li);}
   for(const [index,t] of s.tracks.entries()){
    const li=document.createElement("li"),button=document.createElement("button");button.type="button";button.disabled=blocked;button.dataset.recordId=t.id;
    const tile=document.createElement("span");tile.className="radio-track-art";tile.textContent="♫";tile.setAttribute("aria-hidden","true");
    if(s.owner&&panelOpen&&t.cover){
     const image=document.createElement("img");image.alt="";image.width=44;image.height=44;image.loading="lazy";image.decoding="async";image.referrerPolicy="no-referrer";
     image.addEventListener("error",()=>{image.hidden=true;},{once:true});image.src=t.cover;tile.append(image);
    }
    const number=document.createElement("span");number.className="radio-record-number";number.textContent=String(index+1).padStart(2,"0");number.setAttribute("aria-hidden","true");
    const label=document.createElement("span");label.className="radio-track-label";
    const title=document.createElement("strong");title.textContent=t.title;label.append(title);
    if(t.local){const local=document.createElement("small");local.textContent="Local preview";label.append(local);}
    const selected=t.id===s.current?.id;
    if(selected){const marker=document.createElement("small");marker.className="radio-record-selected";marker.textContent="Selected record";label.append(marker);}
    button.append(number,tile,label);button.setAttribute("aria-current",String(selected));button.onclick=()=>void controller.play(t.id);li.append(button);list.append(li);
    if(focusedId===t.id&&!blocked&&panelOpen)button.focus({preventScroll:true});
   }
   list.scrollTop=previousScroll;
  }
 }
 controller=createController({audio,tracks:globalThis.SnowfallRadioPlaylist,storage,urls:globalThis.URL,notify:render});
 const click=(id,fn)=>el(id).addEventListener("click",fn);
 click("radioToggle",()=>void controller.toggle());click("radioPlay",()=>void controller.toggle());
 click("radioPrevious",()=>void controller.previous());click("radioNext",()=>void controller.next());
 for(const id of ["radioMiniCover","radioLargeCover"])el(id).addEventListener("error",e=>{e.currentTarget.hidden=true;});
 click("radioExpand",()=>{setPanel(!panelOpen,panelOpen);render(controller.state());});click("radioClose",()=>{setPanel(false,true);render(controller.state());});
 click("radioMute",()=>controller.change({muted:!controller.state().settings.muted}));
 click("radioVolumeDown",()=>controller.change({volume:volumeStep(controller.state().settings.volume,-5)}));
 click("radioVolumeUp",()=>controller.change({volume:volumeStep(controller.state().settings.volume,5)}));
 click("radioClearLocal",()=>controller.clearLocal());click("radioCombatSound",toggleCombatSound);
 el("radioEnabled").onchange=e=>controller.change({enabled:e.target.checked});
 el("radioShuffle").onchange=e=>controller.change({shuffle:e.target.checked});
 el("radioRepeat").onchange=e=>controller.change({repeat:e.target.value});
 el("radioVolume").oninput=e=>controller.change({volume:Number(e.target.value)});
 el("radioSeek").oninput=e=>controller.seek(Number(e.target.value)/1000);
 el("radioFiles").onchange=e=>{controller.addLocal(e.target.files);e.target.value="";};
 root.addEventListener("keydown",e=>{if(e.key==="Escape"&&panelOpen){e.preventDefault();setPanel(false,true);render(controller.state());}});
 globalThis.addEventListener?.("pagehide",()=>{controller.pause();controller.clearLocal();});
 controller.setOwner(desiredOwner);render(controller.state());
}
globalThis.SnowfallRadioCore=Object.freeze({prefs,catalogue,allowedMedia,matchingCover,programmeSummary,broadcastState,volumeAngle,volumeStep,formatTime,makeOrder,nextTrack,createController});
globalThis.SnowfallRadio=Object.freeze({mount,setOwner(owner){if(owner!==desiredOwner)closeMountedPanel?.();desiredOwner=owner;controller?.setOwner(owner);},closePanel(){closeMountedPanel?.();}});
})();
