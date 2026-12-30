import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const src=readFileSync(new URL("../src/snowfall/platform/static/app.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../src/snowfall/platform/static/index.html",import.meta.url),"utf8");
const a=src.indexOf("function pendingMobster("),b=src.indexOf("function mobsterBody(",a);
const S={session:{player_id:"12"},me:{day:7,phase:"live"},pendingActions:new Map(),
 mobsters:{active:true,attacks_enabled:true,attacks_received:0,attack_limit:3,
 points:0,point_cap:60,combined_remaining:300,mobsters:[{id:0,hits_remaining:2}]}};
const key=(path,body)=>"12|"+path+"|"+JSON.stringify(body);
const ctx=vm.createContext({S,requestKey:key,playBlock:()=>"",timeLeft:()=>0,shortTime:String});
vm.runInContext(src.slice(a,b),ctx);
const throwBody={action:"throw",mob:0,style:"quick"},patrol={action:"patrol",mob:0,style:"standard"};
test("mobster action guards use day, independent hit limit and combined score",()=>{
 assert.equal(ctx.mobsterBlock(throwBody),"");
 S.mobsters.mobsters[0].hits_remaining=0;
 assert.match(ctx.mobsterBlock(throwBody),/Both scoring hits/);
 S.mobsters.mobsters[0].hits_remaining=2;S.mobsters.combined_remaining=0;
 assert.match(ctx.mobsterBlock(throwBody),/cap reached/);
 S.mobsters.combined_remaining=300;S.me.day=6;
 assert.match(ctx.mobsterBlock(throwBody),/Day 7/);S.me.day=7;
});
test("pending mobster action is replayable and blocks a different action",()=>{
 S.pendingActions.set(key("/v1/game/mobsters/action",throwBody),"request-key");
 assert.equal(ctx.pendingMobster().mob,0);
 S.mobsters.mobsters[0].hits_remaining=0;
 assert.equal(ctx.mobsterBlock(throwBody),"");
 assert.match(ctx.mobsterBlock(patrol),/Retry your previous/);
 S.pendingActions.clear();S.mobsters.mobsters[0].hits_remaining=2;
 S.mobsters.attacks_enabled=false;
 assert.match(ctx.mobsterBlock(patrol),/disabled/);
 S.mobsters.attacks_enabled=true;
});
test("six host name controls and complete layered mobster portrait",()=>{
 for(let i=0;i<6;i++)assert.match(html,new RegExp('id="staffMobName'+i+'"'));
 for(const slot of ["Portrait","Coat","Hat","Eyewear","Neckwear","Gloves","Accessory","Footwear"])assert.match(html,new RegExp('id="mobster'+slot+'"'));
 assert.match(src,/renderProfileLayers\("mobster",profileLayers\(rivalWardrobe\(selected.appearance\)\)/);
 assert.match(src,/post\("\/v1\/game\/mobsters\/action",body,true,true\)/);
});
