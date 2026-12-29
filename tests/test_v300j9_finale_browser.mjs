import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const src=readFileSync(new URL("../src/snowfall/platform/static/app.js",import.meta.url),"utf8");
const slice=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const context=vm.createContext({fmt:String,hasPlayIdentity:()=>true,timeLeft:(stamp,now)=>stamp?Math.max(0,(Date.parse(stamp)-now)/1000):null,shortTime:s=>s+"s"});
vm.runInContext(slice("function playBlock(","function currentPlayBlock(")+slice("function rivalAvailabilityText(","function showRivalDirectory(")+slice("function raidContribution(","function showRaidContribution("),context);
const now=Date.parse("2026-12-30T00:00:00Z");
const session={player_id:"1"},me={player_id:"1",registered:true,day:6,city:"Chicago",phase:"live",resources:{snowballs:12,today_pvp:0}};
const config={play_rules:{boss_limit:6,siege_limit:4,boss_cap:50,siege_cap:50,pvp_cap:300}};
const world={day:6,city:"Chicago",boss_enabled:true,boss_limit:8,siege_limit:6,boss_attempts:6,siege_attempts:4,boss_points:30,siege_points:20,siege_max_hp:100};
const base={session,me,world,config,now,hq:{timers:{}}};
test("finale world allowances supersede old config without changing score caps",()=>{
 assert.equal(context.playBlock({...base,kind:"boss"}),"");
 assert.equal(context.playBlock({...base,kind:"siege"}),"");
 assert.match(context.playBlock({...base,kind:"boss",world:{...world,boss_attempts:8}}),/Daily attack limit/);
 assert.match(context.playBlock({...base,kind:"siege",world:{...world,siege_attempts:6}}),/Daily attack limit/);
 assert.match(context.playBlock({...base,kind:"boss",world:{...world,boss_points:50}}),/Daily score limit/);
 assert.match(context.playBlock({...base,kind:"throw",me:{...me,resources:{snowballs:12,today_pvp:300}}}),/Daily PvP score limit/);
 assert.match(context.playBlock({...base,kind:"boss",me:{...me,day:5},world:{...world,day:5,boss_limit:6}}),/Daily attack limit/);
 const contribution=context.raidContribution(session,me,world,{registered:true,records:{}},config.play_rules,true);
 assert.equal(contribution.limit,8);assert.equal(contribution.remaining,2);
});
test("availability reasons and timer reflect server data, not stale days",()=>{
 const a={day:6,active_rivals:5,pair_limit:4,exhausted:2,shielded:2,knocked_out:1,next_protection_end:"2026-12-30T00:05:00Z"};
 const label=context.rivalAvailabilityText(a,6,now);
 assert.match(label,/5 active rival-city players/);assert.match(label,/4 scoring hits/);
 assert.match(label,/2 at your hit limit/);assert.match(label,/2 shielded/);assert.match(label,/1 knocked out/);assert.match(label,/300s/);
 assert.equal(context.rivalAvailabilityText(a,7,now),"");
 assert.match(context.rivalAvailabilityText({...a,exhausted:5},6,now),/midnight GMT/);
});
