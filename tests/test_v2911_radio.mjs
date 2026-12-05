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
test("signed-out gate, independent effects, persistent audio and empty manifest are wired",()=>{
 const html=readFileSync(new URL("index.html",root),"utf8"),css=readFileSync(new URL("app.css",root),"utf8"),app=readFileSync(new URL("app.js",root),"utf8");
 for(const id of ["snowfallRadio","radioAudio","radioPanel","radioToggle","radioPlay","radioVolume","radioRepeat","radioShuffle","radioTracks","radioFiles","radioCombatSound"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/id="radioAudio" preload="none"/);assert.doesNotMatch(html,/<audio[^>]+autoplay/);
 assert.match(html,/snowfall-radio-release" content="2\.9\.11"/);
 assert.match(css,/body\[data-authenticated="false"\] #snowfallRadio/);
 assert.match(app,/SnowfallRadio\?\.setOwner\(signed\?String\(S.session.player_id\):null\)/);
 assert.match(app,/SnowfallRadio\?\.mount/);assert.match(app,/radioCombatSound/);
 const m=vm.createContext({});vm.runInContext(readFileSync(new URL("radio-playlist.js",root),"utf8"),m);assert.equal(m.SnowfallRadioPlaylist.length,0);
});
