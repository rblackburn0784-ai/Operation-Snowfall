import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const root=new URL("../src/snowfall/platform/static/",import.meta.url);
const source=readFileSync(new URL("radio-v2911.js",root),"utf8");
const context=vm.createContext({});vm.runInContext(source,context);
const core=context.SnowfallRadioCore;
const tracks=[{id:"a",title:"First",src:"/static/music/first.mp3"},{id:"b",title:"Second",src:"/static/music/second.ogg"}];
class Media{
 paused=true;currentTime=0;duration=120;src="";volume=1;muted=false;listeners={};plays=0;error=null;
 addEventListener(e,fn){this.listeners[e]=fn}
 fire(e){this.listeners[e]?.()}
 pause(){this.paused=true;this.fire("pause")}
 play(){this.plays++;this.paused=false;this.fire("play");return Promise.resolve()}
 load(){this.currentTime=0}
 removeAttribute(name){if(name==="src")this.src=""}
}
const flush=()=>new Promise(r=>setImmediate(r));
test("only explicitly supplied local catalogue paths accepted, defaults and corrupt preferences safe",()=>{
 const list=core.catalogue([...tracks,{id:"a",title:"dup",src:"/static/music/dup.mp3"},{id:"x",title:"remote",src:"https://example.com/a.mp3"},{id:"y",title:"escape",src:"/static/music/../a.mp3"}]);
 assert.equal(list.length,2);assert.equal(core.prefs({volume:999,repeat:"bad"}).volume,100);
 assert.equal(core.prefs({volume:"80",repeat:"bad"}).volume,35);assert.equal(core.prefs({repeat:"bad"}).repeat,"off");
 assert.equal(core.formatTime(125.9),"2:05");assert.equal(core.formatTime(Infinity),"0:00");
});
test("no autoplay, explicit play, seek, pause, repeat and owner isolation",async()=>{
 const audio=new Media(),c=core.createController({audio,tracks});
 assert.equal(await c.play(),false);c.setOwner("1");assert.equal(audio.plays,0);
 assert.equal(await c.play(),true);assert.equal(audio.src,tracks[0].src);assert.equal(c.state().playing,true);
 c.seek(.5);assert.equal(audio.currentTime,60);await c.previous();assert.equal(audio.currentTime,0);
 await c.next();assert.equal(c.state().current.id,"b");audio.fire("ended");await flush();assert.equal(c.state().playing,false);
 c.change({repeat:"all"});await c.play("b");audio.fire("ended");await flush();assert.equal(c.state().current.id,"a");
 c.change({repeat:"one"});audio.fire("ended");await flush();assert.equal(c.state().current.id,"a");
 c.setOwner("2");assert.equal(audio.src,"");assert.equal(c.state().playing,false);assert.equal(c.state().current,null);
 c.setOwner(null);assert.equal(await c.play(),false);
});
test("shuffle visits each track before ending, manual next wraps, previous works",()=>{
 const order=core.makeOrder([...tracks,{id:"c"}],"b",true,()=>0);
 assert.equal(order[0],"b");assert.equal(new Set(order).size,3);
 assert.equal(core.nextTrack(order,order[2],1,true,"off"),null);
 assert.equal(core.nextTrack(order,order[2],1,true,"all"),"b");
 assert.equal(core.nextTrack(order,order[2],1,false,"off"),"b");
 assert.equal(core.nextTrack(order,order[1],-1,false,"off"),"b");
});
test("preferences persisted independently and playback is not persisted",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const audio=new Media(),c=core.createController({audio,tracks,storage});c.setOwner("1");await c.play();
 c.change({volume:60,muted:true,shuffle:true,repeat:"all"});assert.equal(audio.volume,.6);assert.equal(audio.muted,true);
 c.change({enabled:false});assert.equal(audio.paused,true);assert.equal(await c.play(),false);
 c.change({enabled:true});assert.equal(audio.paused,true);
 const second=new Media(),d=core.createController({audio:second,tracks,storage});d.setOwner("1");
 assert.equal(d.state().settings.volume,60);assert.equal(d.state().settings.muted,true);assert.equal(second.plays,0);
});
test("local audio previews never use network, rejected files ignored and URLs revoked on logout",async()=>{
 const made=[],revoked=[],urls={createObjectURL:f=>{made.push(f.name);return "blob:local/"+made.length},revokeObjectURL:s=>revoked.push(s)};
 const audio=new Media(),c=core.createController({audio,tracks:[],urls});c.setOwner("1");
 assert.equal(c.addLocal([{name:"song.mp3",size:1024,type:"audio/mpeg"},{name:"script.html",size:100,type:"text/html"},{name:"big.wav",size:51*1024*1024,type:"audio/wav"}]),1);
 assert.equal(audio.plays,0);await c.play();assert.equal(audio.src,"blob:local/1");c.setOwner(null);
 assert.deepEqual(revoked,["blob:local/1"]);assert.equal(c.state().tracks.length,0);assert.equal(audio.src,"");
});
test("blocked playback remains recoverable and late play promise cannot restore state",async()=>{
 const audio=new Media();audio.play=()=>Promise.reject(Error("blocked"));
 const c=core.createController({audio,tracks});c.setOwner("1");
 assert.equal(await c.play(),false);assert.match(c.state().message,/could not start/);
 let resolve;audio.play=()=>new Promise(r=>{resolve=r});const pending=c.play();c.setOwner(null);resolve();
 assert.equal(await pending,false);assert.equal(c.state().playing,false);assert.equal(c.state().starting,false);
});
test("signed-out gate, independent effects, persistent audio and shared manifest are wired",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8"),css=readFileSync(new URL("app.css",root),"utf8"),app=readFileSync(new URL("app.js",root),"utf8");
 for(const id of ["snowfallRadio","radioAudio","radioPanel","radioToggle","radioPlay","radioVolume","radioRepeat","radioShuffle","radioTracks","radioFiles","radioCombatSound"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/id="radioAudio" preload="none"/);assert.doesNotMatch(html,/<audio[^>]+autoplay/);
 assert.match(html,/snowfall-radio-release" content="2\.9\.11"/);
 assert.match(css,/body\[data-authenticated="false"\] #snowfallRadio/);
 assert.match(app,/SnowfallRadio\?\.setOwner\(signed\?String\(S.session.player_id\):null\)/);
 assert.match(app,/SnowfallRadio\?\.mount/);assert.match(app,/radioCombatSound/);
 const m=vm.createContext({});vm.runInContext(readFileSync(new URL("radio-playlist.js",root),"utf8"),m);assert.equal(m.SnowfallRadioPlaylist.length,10);
});

const R2="https://pub-7fff57b508884e0aa219f95ff6531eac.r2.dev";
const expected=["01-christmas-in-the-underworld","02-the-snow-dons-coming-to-town","03-jingle-bell-heist","04-a-white-christmas-in-chicago","05-snowballs-and-tommy-guns","06-christmas-at-the-speakeasy","07-the-ballad-of-the-midnight-courier","08-santas-on-the-payroll","09-one-more-christmas-with-the-boys","10-goodnight-wise-guys"];
test("v2.9.11a all ten exact MP3 and cover pairs are in numbered order",()=>{
 const m=vm.createContext({});vm.runInContext(readFileSync(new URL("radio-playlist.js",root),"utf8"),m);
 const list=core.catalogue(m.SnowfallRadioPlaylist);assert.equal(list.length,10);
 for(const [i,stem] of expected.entries()){
  assert.equal(list[i].id,stem);assert.equal(list[i].src,R2+"/"+stem+".mp3");assert.equal(list[i].cover,R2+"/"+stem+".png");
 }
 const audio=new Media(),c=core.createController({audio,tracks:list});c.setOwner("1");assert.equal(audio.src,"");assert.equal(audio.plays,0);
});
test("approved R2 media only, mismatched cover or unsafe URL rejected",()=>{
 for(const url of [R2+".evil.test/a.mp3",R2+"/../a.mp3",R2+"/a.mp3?bad=1",R2+"/a.mp3#x","http://"+R2.slice(8)+"/a.mp3","https://other.r2.dev/a.mp3","javascript:alert(1)",R2+"/a.png"]){
  assert.equal(core.allowedMedia(url,"audio"),false,url);
 }
 assert.equal(core.allowedMedia(R2+"/a.mp3","audio"),true);
 assert.equal(core.matchingCover(R2+"/a.mp3",R2+"/a.png"),R2+"/a.png");
 assert.equal(core.matchingCover(R2+"/a.mp3",R2+"/b.png"),null);
 assert.equal(core.matchingCover(R2+"/a.mp3","https://other.r2.dev/a.png"),null);
});
test("stream failure is recoverable, and shuffle starts with the shuffled order",async()=>{
 const audio=new Media(),remote=expected.map(id=>({id,title:id,src:R2+"/"+id+".mp3",cover:R2+"/"+id+".png"}));
 const c=core.createController({audio,tracks:remote,random:()=>0});c.setOwner("1");c.change({shuffle:true});
 await c.play();assert.notEqual(c.state().current.id,expected[0]);assert.equal(audio.src,c.state().current.src);
 audio.error={code:2};audio.fire("error");assert.match(c.state().message,/unavailable/);
 audio.error=null;assert.equal(await c.next(),true);assert.equal(c.state().playing,true);
 c.setOwner(null);assert.equal(audio.src,"");
});
test("cover art is deferred, safely rendered, and has fallback",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8");
 assert.match(html,/snowfall-soundtrack-release" content="2\.9\.11a"/);
 for(const id of ["radioMiniCover","radioLargeCover"]){
  const tag=html.match(new RegExp('<img id="'+id+'"[^>]*>'))?.[0];
  assert.ok(tag);assert.doesNotMatch(tag,/\bsrc=/);assert.match(tag,/hidden/);
 }
 assert.match(source,/s.owner&&panelOpen&&t.cover/);
 assert.match(source,/image.loading="lazy"/);assert.match(source,/image.referrerPolicy="no-referrer"/);
 assert.match(source,/image.addEventListener\("error"/);
 assert.match(source,/showCover\(el\("radioMiniCover"\),art\)/);
});

test("v2.9.11a1 retrying the same failed track reloads its media source",async()=>{
 const audio=new Media(),c=core.createController({audio,tracks});
 let loads=0;const original=audio.load.bind(audio);audio.load=()=>{loads++;original();audio.error=null};
 c.setOwner("1");await c.play("a");const before=loads;
 audio.error={code:2};audio.fire("error");
 assert.equal(await c.play("a"),true);assert.equal(loads,before+1);
 assert.equal(audio.src,tracks[0].src);assert.equal(c.state().playing,true);
});

test("v2.9.11b1 cabinet indicator follows playback state without changing audio",async()=>{
 const audio=new Media(),c=core.createController({audio,tracks});
 assert.equal(core.broadcastState(c.state()),"off");c.setOwner("1");
 assert.equal(core.broadcastState(c.state()),"standby");assert.equal(audio.plays,0);
 const pending=c.play();assert.equal(core.broadcastState(c.state()),"tuning");await pending;
 assert.equal(core.broadcastState(c.state()),"on-air");
 c.change({muted:true});assert.equal(core.broadcastState(c.state()),"muted");
 c.change({muted:false,volume:0});assert.equal(core.broadcastState(c.state()),"muted");
 c.change({volume:35});c.pause();assert.equal(core.broadcastState(c.state()),"paused");
 c.change({enabled:false});assert.equal(core.broadcastState(c.state()),"off");
 c.setOwner(null);assert.equal(core.broadcastState(c.state()),"off");
});
test("v2.9.11b1 period cabinet preserves controls and authenticated visibility",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8"),css=readFileSync(new URL("app.css",root),"utf8");
 assert.match(html,/snowfall-radio-cabinet-release" content="2\.9\.11b1"/);
 assert.match(html,/id="snowfallRadio"[^>]+data-broadcast="standby" hidden/);
 assert.match(html,/WOSF · EST\. 1936/);
 assert.match(html,/id="radioExpand"[^>]+aria-controls="radioPanel" aria-expanded="false" aria-label="Music settings and playlist"/);
 for(const id of ["radioBroadcastStatus","radioToggle","radioMiniCover","radioNow","radioExpand","radioHeading","radioClose","radioPanel","radioLargeCover","radioSeek","radioPlay","radioTracks","radioCombatSound"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(css,/\.snowfall-radio \.radio-power\{width:44px;min-width:44px;height:44px;border-radius:50%/);
 assert.match(css,/\.snowfall-radio\[data-broadcast="on-air"\] \.radio-broadcast-lamp/);
 assert.match(css,/body\[data-authenticated="false"\] #snowfallRadio/);
 assert.match(source,/root.dataset.broadcast=broadcast/);
});

test("v2.9.11b2 programme numbering is stable and local previews stay separate",()=>{
 const records=[...tracks,{id:"local:1",title:"Local",local:true}];
 assert.equal(core.programmeSummary(records,tracks[1]).position,"Record 02 of 02");
 assert.equal(core.programmeSummary(records,tracks[1]).count,"2 original records · 1 local preview");
 assert.equal(core.programmeSummary(records,records[2]).position,"Local preview");
 assert.equal(core.programmeSummary(records,null).position,"Choose a record");
 assert.equal(core.programmeSummary([],null).count,"0 original records");
 assert.equal(core.programmeSummary([tracks[0]],tracks[0]).count,"1 original record");
});
test("v2.9.11b2 expanded console retains actual media and accessible controls",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8"),css=readFileSync(new URL("app.css",root),"utf8");
 assert.match(html,/snowfall-radio-console-release" content="2\.9\.11b2"/);
 assert.match(html,/class="radio-speaker" aria-hidden="true"/);
 assert.match(html,/class="radio-station-scale" aria-hidden="true"/);
 assert.match(html,/class="radio-record-frame"><div class="radio-large-art"/);
 assert.match(html,/id="radioProgrammeHeading">Tonight's Broadcast/);
 for(const id of ["radioPanel","radioLargeCover","radioTrackPosition","radioProgrammeCount","radioTracks","radioAudio","radioEnabled","radioSeek","radioPrevious","radioPlay","radioNext","radioVolume","radioMute","radioShuffle","radioRepeat","radioFiles","radioCombatSound"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(css,/radio-programme \.radio-tracks button\[aria-current=true\]/);
 assert.match(css,/radio-programme \.radio-tracks button:focus-visible/);
 assert.match(css,/radio-station-scale i::after/);
 assert.match(source,/title.textContent=t.title/);
 assert.match(source,/marker.textContent="Selected record"/);
 assert.match(source,/button.onclick=\(\)=>void controller.play\(t.id\)/);
 assert.match(source,/s.owner&&panelOpen&&t.cover/);
});

test("v2.9.11b3 volume dial and five-percent adjustment are bounded and preserve audio settings",async()=>{
 assert.equal(core.volumeAngle(0),-135);assert.equal(core.volumeAngle(50),0);assert.equal(core.volumeAngle(100),135);
 assert.equal(core.volumeAngle(-2),-135);assert.equal(core.volumeAngle(200),135);assert.equal(core.volumeAngle(NaN),-135);
 assert.equal(core.volumeStep(98,5),100);assert.equal(core.volumeStep(2,-5),0);
 const audio=new Media(),c=core.createController({audio,tracks});
 c.setOwner("1");await c.play();
 c.change({volume:core.volumeStep(c.state().settings.volume,5)});
 assert.equal(c.state().settings.volume,40);assert.equal(audio.volume,.4);assert.equal(audio.plays,1);
 c.change({muted:true});c.change({volume:core.volumeStep(c.state().settings.volume,-5)});
 assert.equal(c.state().settings.volume,35);assert.equal(audio.muted,true);assert.equal(audio.plays,1);
 c.seek(.75);assert.equal(audio.currentTime,90);
});
test("v2.9.11b3 mechanical controls use native ranges and real accessible buttons",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8"),css=readFileSync(new URL("app.css",root),"utf8");
 assert.match(html,/snowfall-radio-controls-release" content="2\.9\.11b3"/);
 assert.match(html,/id="radioSeek" type="range" min="0" max="1000"/);
 assert.match(html,/id="radioVolume" min="0" max="100" step="1"/);
 assert.match(html,/class="radio-volume-dial" aria-hidden="true"/);
 assert.match(html,/id="radioVolumeDown"[^>]+aria-label="Decrease music volume by 5 percent"/);
 assert.match(html,/id="radioVolumeUp"[^>]+aria-label="Increase music volume by 5 percent"/);
 assert.match(source,/el\("radioVolumeNeedle"\).setAttribute\("transform","rotate\("\+volumeAngle/);
 assert.match(source,/click\("radioVolumeDown",\(\)=>controller.change/);
 assert.match(source,/click\("radioVolumeUp",\(\)=>controller.change/);
 assert.match(source,/el\("radioSeek"\).setAttribute\("aria-valuetext"/);
 assert.match(css,/::-webkit-slider-thumb/);assert.match(css,/::-moz-range-thumb/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 for(const id of ["radioAudio","radioPlay","radioSeek","radioVolume","radioVolumeNeedle","radioVolumeUp","radioVolumeDown","radioMute","radioShuffle","radioRepeat","radioEnabled"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
});

test("v2.9.11b4 mobile drawer has real shortcuts, single scrolling region and independent playback",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8"),css=readFileSync(new URL("app.css",root),"utf8"),app=readFileSync(new URL("app.js",root),"utf8");
 assert.match(html,/snowfall-radio-mobile-release" content="2\.9\.11b4"/);
 for(const id of ["radioControlDeck","radioProgramme","radioExtraSettings"]){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(html,new RegExp('data-radio-jump="'+id+'"'));
 }
 assert.match(css,/@media\(max-width:980px\)/);
 assert.match(css,/--radio-chat-reserve:104px/);
 assert.match(css,/--radio-dock-offset:64px/);
 assert.match(css,/env\(safe-area-inset-top,0px\)/);
 assert.match(css,/radio-programme \.radio-tracks\{max-height:none;overflow:visible\}/);
 assert.match(css,/radio-panel input\[type=range\]\{height:44px;min-height:44px\}/);
 assert.match(css,/radio-heading\{position:sticky;top:0/);
 assert.match(css,/@media\(max-width:980px\) and \(max-height:480px\)/);
 assert.match(source,/target.scrollIntoView\(\{block:"start",behavior:"auto"\}\)/);
 assert.match(source,/closeMountedPanel=\(\)=>\{if\(panelOpen\)\{setPanel\(false\);render\(controller.state\(\)\);\}\}/);
 assert.match(source,/button.focus\(\{preventScroll:true\}\)/);
 assert.match(app,/function openStreetsDock\(\)\{\s*globalThis.SnowfallRadio\?\.closePanel\(\)/);
 assert.match(app,/function section\(name,\{record=true,focus=true\}=\{\}\)\{[^]*?globalThis.SnowfallRadio\?\.closePanel\(\)/);
});

test("v2.9.11b5 late ended and play events cannot restart a paused broadcast",async()=>{
 const audio=new Media(),c=core.createController({audio,tracks});c.setOwner("1");await c.play("a");
 c.pause();const plays=audio.plays;audio.fire("ended");await flush();assert.equal(audio.plays,plays);assert.equal(c.state().current.id,"a");
 audio.paused=false;audio.fire("play");assert.equal(audio.paused,true);
 c.change({repeat:"all"});await c.play("b");c.change({enabled:false});audio.fire("ended");await flush();assert.equal(c.state().current.id,"b");assert.equal(c.state().playing,false);
 c.setOwner(null);audio.paused=false;audio.fire("playing");assert.equal(audio.paused,true);assert.equal(c.state().duration,0);
});
test("v2.9.11b5 buffering is distinct from on-air playback and remains cancellable",async()=>{
 const audio=new Media(),c=core.createController({audio,tracks});c.setOwner("1");await c.play("a");
 audio.fire("waiting");assert.equal(c.state().buffering,true);assert.equal(core.broadcastState(c.state()),"tuning");assert.equal(c.state().playing,false);
 audio.fire("playing");assert.equal(core.broadcastState(c.state()),"on-air");
 audio.fire("waiting");await c.toggle();assert.equal(c.state().buffering,false);assert.equal(audio.paused,true);
 audio.fire("ended");await flush();assert.equal(c.state().current.id,"a");
});
test("v2.9.11b5 hardware-only volume is detected without disabling mute",async()=>{
 const audio=new Media();Object.defineProperty(audio,"volume",{get:()=>1,set:()=>{}});
 const c=core.createController({audio,tracks});c.setOwner("1");assert.equal(c.state().volumeLimited,true);
 await c.play("a");c.change({muted:true});assert.equal(audio.muted,true);assert.equal(c.state().settings.volume,35);
 c.change({muted:false});assert.equal(audio.muted,false);assert.equal(audio.plays,1);
});
test("v2.9.11b5 switching accounts and clearing empty local previews leave no stale media state",async()=>{
 const audio=new Media(),c=core.createController({audio,tracks});c.setOwner("1");await c.play("b");c.seek(.5);
 c.setOwner("2");assert.equal(c.state().current,null);assert.equal(c.state().elapsed,0);assert.equal(c.state().duration,0);assert.equal(audio.src,"");assert.equal(c.state().message,"");
 c.clearLocal();assert.equal(c.state().message,"");assert.equal(c.state().playing,false);
});
test("v2.9.11b5 consolidated UI exposes device-volume fallback and closes panel on identity switch",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8"),css=readFileSync(new URL("app.css",root),"utf8");
 assert.match(html,/snowfall-radio-consolidation-release" content="2\.9\.11b5"/);
 assert.match(html,/aria-describedby="radioVolumeHelp"/);assert.match(html,/id="radioVolumeHelp" class="subtle" hidden/);
 assert.match(source,/el\("radioVolume"\).disabled=s.volumeLimited/);
 assert.match(source,/if\(owner!==desiredOwner\)closeMountedPanel\?\.\(\)/);
 assert.match(css,/forced-colors:active/);
});
