import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const source=readFileSync(new URL("../src/snowfall/platform/static/arcade-safe-v299b.js",import.meta.url),"utf8");
const shared=readFileSync(new URL("../src/snowfall/platform/static/arcade-v299.js",import.meta.url),"utf8");
const snapshot={session_id:"safe1",mode:"safe",action_seq:0,status:"active",stage:0,dial:0,travel:0,turn_required:40,signal:"turn",elapsed_ms:1000,mistakes:0,attempts:0,score:0,competitive:true};
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
function setup({move,refresh}={}){
 let opts,now=0;
 const sounds=[],feedback=[],moves=[];
 const window={SnowfallArcadeV299:{loadArt:()=>({complete:false}),mountScene:x=>{opts=x;return {update(){},setFeedback:m=>feedback.push(m),tone:t=>sounds.push(t),dispose(){},pause(){}}}}};
 const ctx=vm.createContext({window,performance:{now:()=>now}});
 vm.runInContext(source,ctx);
 const runtime=window.SnowfallSafecrackerV299b.mount({root:{},session:{...snapshot},start:async()=>snapshot,control:async()=>snapshot,move:async b=>{moves.push(b);return move?move(b):{...snapshot,action_seq:b.action_seq+1,dial:(b.ticks+40)%40,signal:"near"}},refresh:refresh|| (async()=>snapshot)});
 return {opts,runtime,sounds,feedback,moves,setNow:n=>{now=n}};
}
const settle=()=>new Promise(r=>setImmediate(r));
test("drag preview stays at new dial position through delayed server confirmation",async()=>{
 const d=deferred(),x=setup({move:()=>d.promise});
 const {opts}=x;
 const p=(type,angle)=>({type,pointerId:1,x:326+106*Math.cos(angle),y:179+106*Math.sin(angle)});
 opts.onPointer(p("pointerdown",0));x.setNow(100);
 opts.onPointer(p("pointermove",Math.PI/2));
 assert.equal(opts.getHud().dial,"Dial 10");
 assert.match(opts.getHud().signal,/TURNING/);
 opts.onPointer(p("pointerup",Math.PI/2));
 assert.equal(opts.getHud().dial,"Dial 10");
 assert.match(opts.getHud().signal,/CHECKING/);
 assert.equal(x.runtime.getSnapshot().dial,0);
 d.resolve({...snapshot,dial:10,action_seq:1,signal:"near"});await settle();
 assert.equal(opts.getHud().dial,"Dial 10");
 assert.match(opts.getHud().signal,/NEAR/);
 assert.deepEqual(x.sounds,["tick","near"]);
});
test("late refresh cannot overwrite a newer confirmed turn",async()=>{
 const d=deferred(),x=setup({refresh:()=>d.promise});
 x.setNow(6000);x.opts.onTick();
 await x.opts.onExtraAction("cw");
 assert.equal(x.runtime.getSnapshot().dial,4);
 d.resolve(snapshot);await settle();
 assert.equal(x.runtime.getSnapshot().dial,4);
 assert.equal(x.runtime.getSnapshot().action_seq,1);
});
test("fine adjustment previews immediately, and rejects overlapping moves",async()=>{
 const d=deferred(),x=setup({move:()=>d.promise});
 const a=x.opts.onExtraAction("cwFine");
 assert.equal(x.opts.getHud().dial,"Dial 01");
 await x.opts.onExtraAction("cw");
 assert.equal(x.moves.length,1);
 d.resolve({...snapshot,dial:1,action_seq:1,signal:"click"});await a;
 assert.match(x.opts.getHud().signal,/CLEAR CLICK/);
 assert.equal(x.sounds.at(-1),"click");
});
test("definite server rejection restores authoritative dial",async()=>{
 const x=setup({move:async()=>{throw Object.assign(Error("Rejected"),{status:400})}});
 await assert.rejects(x.opts.onExtraAction("cw"),/Rejected/);
 assert.equal(x.opts.getHud().dial,"Dial 00");
 assert.equal(x.runtime.getPending(),null);
});
test("uncertain write preserves preview and retries exactly the same action",async()=>{
 let attempt=0;const x=setup({move:async()=>{if(++attempt===1)throw Error("Network");return {...snapshot,dial:4,action_seq:1,signal:"faint"}}});
 await assert.rejects(x.opts.onExtraAction("cw"),/Network/);
 assert.equal(x.opts.getHud().dial,"Dial 04");
 assert.match(x.opts.getHud().signal,/UNCONFIRMED/);
 await x.opts.onExtraAction("ccw");assert.equal(x.moves.length,1);
 await x.opts.onExtraAction("retry");
 assert.deepEqual(x.moves[0],x.moves[1]);assert.equal(x.runtime.getPending(),null);
 assert.match(x.opts.getHud().signal,/FAINT/);
});
test("audio unlock resumes a suspended context and emits distinct cues; muted is silent",async()=>{
 const start=shared.indexOf(" function unlockAudio(){"),end=shared.indexOf(" function mouse(event){",start);
 assert.ok(start>=0&&end>start);
 const frequencies=[],volumes=[];let resumes=0;
 class AudioContext{
  constructor(){this.state="suspended";this.currentTime=0;this.destination={}}
  resume(){resumes++;this.state="running";return Promise.resolve()}
  createOscillator(){return {frequency:{setValueAtTime:n=>frequencies.push(n),exponentialRampToValueAtTime(){}},connect(){},start(){},stop(){},disconnect(){}}}
  createGain(){return {gain:{setValueAtTime:n=>volumes.push(n),exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}
 }
 const context=vm.createContext({global:{AudioContext},muted:false,disposed:false,audio:null});
 vm.runInContext(shared.slice(start,end),context);
 assert.equal(await context.sound("test"),true);assert.equal(resumes,1);
 for(const cue of ["tick","quiet","faint","near","click"])assert.equal(await context.sound(cue),true);
 assert.equal(new Set(frequencies).size,6);assert.ok(volumes.at(-1)>volumes[1]);
 context.muted=true;assert.equal(await context.sound("click"),false);assert.equal(frequencies.length,6);
});

test("all confirmed proximity states have distinct colours and explicit labels",()=>{
 const window={};vm.runInNewContext(source,{window});
 const {signalPresentation}=window.SnowfallSafecrackerV299b;
 for(const [state,color,level,label] of [["turn","#f06464",0,/FULL TURN/],["quiet","#f06464",1,/SEARCHING/],["faint","#ff9d36",2,/GETTING CLOSER/],["near","#ffe066",3,/ONE NOTCH/],["click","#43ee82",4,/SET TUMBLER/]]){
  const p=signalPresentation(state);assert.equal(p.color,color);assert.equal(p.level,level);assert.match(p.label,label);
 }
 for(const [args,state] of [[["click",true,false,false],"turning"],[["click",false,true,false],"checking"],[["click",false,false,true],"unconfirmed"]]){
  const p=signalPresentation(...args);assert.equal(p.state,state);assert.equal(p.color,"#92a9b8");assert.equal(p.level,0);
 }
});
test("canvas lamp renders beside its matching label with nonflashing green glow",()=>{
 const window={};vm.runInNewContext(source,{window});const {signalPresentation,drawSignal}=window.SnowfallSafecrackerV299b;
 const circles=[],texts=[],ctx={fillStyle:"",shadowBlur:0,save(){},restore(){},fillRect(){},strokeRect(){},beginPath(){},arc(x,y,r){this.circle={x,y,r}},fill(){circles.push({...this.circle,color:this.fillStyle,glow:this.shadowBlur})},fillText(label,x,y){texts.push({label,x,y})}};
 drawSignal(ctx,signalPresentation("click"),false);
 assert.deepEqual(circles.at(-1),{x:143,y:338,r:11,color:"#43ee82",glow:14});
 assert.deepEqual(texts.at(-1),{label:"CLEAR CLICK · SET TUMBLER",x:164,y:343});
 drawSignal(ctx,signalPresentation("click"),true);assert.equal(circles.at(-1).glow,0);
 drawSignal(ctx,signalPresentation("click",false,true),false);assert.equal(circles.at(-1).color,"#92a9b8");assert.match(texts.at(-1).label,/CHECKING/);
});
test("HUD state follows confirmed signal, not unconfirmed dial preview",async()=>{
 const d=deferred(),x=setup({move:()=>d.promise});const a=x.opts.onExtraAction("cw");
 assert.equal(x.opts.getHud().signalState,"checking");d.resolve({...snapshot,dial:4,action_seq:1,signal:"click"});await a;
 assert.equal(x.opts.getHud().signalState,"click");assert.match(x.opts.getHud().signal,/SET TUMBLER/);
});
