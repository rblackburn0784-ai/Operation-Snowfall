/* v2.9.11 — persistent opt-in soundtrack, separate from game and effects. */
(function(){
"use strict";
const DEFAULTS={enabled:true,volume:35,muted:false,shuffle:false,repeat:"off"};
const STORAGE="snowfall-radio-v1";
const AUDIO_EXT=/\.(mp3|ogg|opus|m4a|aac|wav|flac|webm)$/i;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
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
    !/^\/static\/music\/[a-z0-9_-]+\.(mp3|ogg|opus|m4a|aac|wav|flac|webm)$/i.test(t.src))continue;
  seen.add(t.id);result.push({id:t.id,title:t.title.trim().slice(0,120),artist:typeof t.artist==="string"?t.artist.trim().slice(0,100):"",src:t.src,local:false});
 }
 return result;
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
 const shared=catalogue(tracks);let local=[],serial=0,owner=null,current=null,order=[],generation=0,starting=false,message="";
 let settings=prefs(DEFAULTS);
 try{settings=prefs(JSON.parse(storage?.getItem(STORAGE)||"null"))}catch{}
 const all=()=>[...shared,...local];
 const selected=()=>all().find(t=>t.id===current)||null;
 const state=()=>({owner,tracks:all(),current:selected(),settings:{...settings},playing:!!owner&&settings.enabled&&!audio.paused,starting,message,
  elapsed:Number.isFinite(audio.currentTime)?audio.currentTime:0,duration:Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:0});
 const emit=()=>notify(state());
 function rebuild(){order=makeOrder(all(),current,settings.shuffle,random);}
 function volume(){try{audio.volume=settings.volume/100;audio.muted=settings.muted;}catch{}}
 function pause(){generation++;starting=false;audio.pause();emit();}
 function unload(){pause();audio.removeAttribute("src");audio.load();current=null;}
 function releaseLocal(){for(const t of local)try{urls?.revokeObjectURL(t.src)}catch{}local=[];}
 function setOwner(value){
  const next=value==null?null:String(value);
  if(next===owner)return;
  owner=next;unload();releaseLocal();message="";rebuild();emit();
 }
 async function play(id){
  if(!owner||!settings.enabled)return false;
  let track=all().find(t=>t.id===(id||current))||(!id?all()[0]:null);
  if(!track)return false;
  if(current!==track.id){pause();current=track.id;audio.src=track.src;audio.load();}
  if(!order.includes(current))rebuild();
  const attempt=++generation;starting=true;message="";volume();emit();
  try{await audio.play();if(attempt!==generation||!owner||!settings.enabled)return false;starting=false;emit();return true;}
  catch{if(attempt===generation){starting=false;message="Playback could not start. Try Play again or choose another track.";emit();}return false;}
 }
 function toggle(){if(starting||!audio.paused){pause();return Promise.resolve(false);}return play();}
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
   try{const src=urls.createObjectURL(f);local.push({id:"local:"+ ++serial,title:f.name.replace(AUDIO_EXT,"").slice(0,120),artist:"Local preview",src,local:true});count++;}catch{}
  }
  rebuild();message=count?count+" local track"+(count===1?"":"s")+" added. Select one to play.":"No supported files added. Limit: 20 tracks, 50 MB each.";emit();return count;
 }
 function clearLocal(){if(selected()?.local)unload();releaseLocal();rebuild();message="Local preview cleared.";emit();}
 function mediaEvent(type){
  if(type==="play"&&(!owner||!settings.enabled)){audio.pause();return;}
  if(type==="ended"){if(owner&&current&&settings.enabled)void step(1,true);return;}
  if(type==="error"&&current&&audio.error){generation++;starting=false;message="This audio file is unavailable or unsupported. Choose another track.";audio.pause();}
  emit();
 }
 for(const e of ["play","pause","ended","loadedmetadata","durationchange","timeupdate","error","volumechange"])audio.addEventListener(e,()=>mediaEvent(e));
 rebuild();volume();
 return {state,setOwner,play,pause,toggle,next:()=>step(1),previous,seek,change,addLocal,clearLocal};
}
let controller=null,mounted=false,panelOpen=false,desiredOwner=null,trackKey="";
function mount({toggleCombatSound=()=>{}}={}){
 if(mounted)return;const el=id=>document.getElementById(id),audio=el("radioAudio"),root=el("snowfallRadio");
 if(!audio||!root)return;mounted=true;
 let storage=null;try{storage=globalThis.localStorage}catch{}
 const panel=el("radioPanel"),expand=el("radioExpand");
 function setPanel(open,restore=false){
  panelOpen=!!open;panel.hidden=!panelOpen;expand.setAttribute("aria-expanded",String(panelOpen));
  if(restore)expand.focus();
 }
 function render(s){
  root.hidden=!s.owner;
  if(!s.owner&&panelOpen)setPanel(false);
  el("radioNow").textContent=s.current?s.current.title:s.tracks.length?"Choose a track":"Soundtrack coming soon";
  const blocked=!s.owner||!s.settings.enabled||!s.tracks.length;
  for(const id of ["radioToggle","radioPlay","radioPrevious","radioNext"])el(id).disabled=blocked;
  const active=s.playing||s.starting;
  el("radioToggle").textContent=active?"Ⅱ":"▶";el("radioToggle").setAttribute("aria-label",active?"Pause music":"Play music");
  el("radioPlay").textContent=active?"Pause":"Play";
  const status=s.message||(!s.settings.enabled?"Music disabled. Enable it to play.":!s.tracks.length?"The original soundtrack has not been added yet. Preview your own audio below.":s.starting?"Starting playback…":s.playing?"Playing":s.current?"Paused":"Select a track or press Play.");
  if(el("radioStatus").textContent!==status)el("radioStatus").textContent=status;
  el("radioEnabled").checked=s.settings.enabled;el("radioVolume").value=s.settings.volume;el("radioVolumeValue").textContent=s.settings.volume+"%";
  el("radioMute").setAttribute("aria-pressed",String(s.settings.muted));el("radioMute").textContent=s.settings.muted?"Unmute":"Mute";
  el("radioShuffle").checked=s.settings.shuffle;el("radioRepeat").value=s.settings.repeat;
  el("radioElapsed").textContent=formatTime(s.elapsed);el("radioDuration").textContent=formatTime(s.duration);
  el("radioSeek").disabled=!s.duration||blocked;el("radioSeek").value=s.duration?Math.round(clamp(s.elapsed/s.duration,0,1)*1000):0;
  el("radioClearLocal").disabled=!s.tracks.some(t=>t.local);
  const key=JSON.stringify([s.tracks.map(t=>[t.id,t.title,t.artist]),s.current?.id,blocked]);
  if(key!==trackKey){
   trackKey=key;const list=el("radioTracks");list.replaceChildren();
   if(!s.tracks.length){const li=document.createElement("li");li.className="subtle";li.textContent="No shared soundtrack tracks yet.";list.append(li);}
   for(const t of s.tracks){
    const li=document.createElement("li"),button=document.createElement("button");button.type="button";button.textContent=t.title+(t.artist?" · "+t.artist:"");button.disabled=blocked;
    button.setAttribute("aria-current",String(t.id===s.current?.id));button.onclick=()=>void controller.play(t.id);li.append(button);list.append(li);
   }
  }
 }
 controller=createController({audio,tracks:globalThis.SnowfallRadioPlaylist,storage,urls:globalThis.URL,notify:render});
 const click=(id,fn)=>el(id).addEventListener("click",fn);
 click("radioToggle",()=>void controller.toggle());click("radioPlay",()=>void controller.toggle());
 click("radioPrevious",()=>void controller.previous());click("radioNext",()=>void controller.next());
 click("radioExpand",()=>setPanel(!panelOpen));click("radioClose",()=>setPanel(false,true));
 click("radioMute",()=>controller.change({muted:!controller.state().settings.muted}));
 click("radioClearLocal",()=>controller.clearLocal());click("radioCombatSound",toggleCombatSound);
 el("radioEnabled").onchange=e=>controller.change({enabled:e.target.checked});
 el("radioShuffle").onchange=e=>controller.change({shuffle:e.target.checked});
 el("radioRepeat").onchange=e=>controller.change({repeat:e.target.value});
 el("radioVolume").oninput=e=>controller.change({volume:Number(e.target.value)});
 el("radioSeek").oninput=e=>controller.seek(Number(e.target.value)/1000);
 el("radioFiles").onchange=e=>{controller.addLocal(e.target.files);e.target.value="";};
 root.addEventListener("keydown",e=>{if(e.key==="Escape"&&panelOpen){e.preventDefault();setPanel(false,true);}});
 globalThis.addEventListener?.("pagehide",()=>{controller.pause();controller.clearLocal();});
 controller.setOwner(desiredOwner);render(controller.state());
}
globalThis.SnowfallRadioCore=Object.freeze({prefs,catalogue,formatTime,makeOrder,nextTrack,createController});
globalThis.SnowfallRadio=Object.freeze({mount,setOwner(owner){desiredOwner=owner;controller?.setOwner(owner);}});
})();
