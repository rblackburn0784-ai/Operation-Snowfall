import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const js=readFileSync(new URL("../src/snowfall/platform/static/app.js",import.meta.url),"utf8");
const from=js.indexOf("function npcRotationText("),to=js.indexOf("// v2.9.13e",from);
assert.ok(from>=0&&to>from);
const ctx=vm.createContext({esc:v=>String(v??""),S:{hqClock:0}});
vm.runInContext(js.slice(from,to),ctx);
const periods=["morning","afternoon","evening"];
const windows=Array.from({length:6},(_,i)=>({period:periods[i%3],start:String(i*4).padStart(2,"0")+":00",end:String((i+1)*4%24).padStart(2,"0")+":00",slot:i}));
const routine=periods.map((p,i)=>({period:p,label:p,location_title:["Railway Station","Market","Grand Hotel"][i],offers_favours:i===0}));
const data={period:"evening",period_label:"Evening",rotation_hours:4,windows,current_slot:2,next_rotation_at:"2026-12-27T12:00:00+00:00",schedule:[{character:{key:"street_vendor",name:"Street Vendor"},activity:"Delivering refreshments",location_title:"Grand Hotel",offers_favours:false,routine}]};

test("six exact GMT windows and next favour opportunity are displayed",()=>{
 const html=ctx.renderNPCSchedule(data);
 for(const text of ["every four event hours","repeat twice each day","00:00–04:00 GMT","12:00–16:00 GMT","20:00–00:00 GMT","Next favour window today: 12:00–16:00 GMT","data-npc-rotation-at="])assert.ok(html.includes(text),text);
 assert.equal((html.match(/npc-routine-current/g)||[]).length,1);
});
test("current offer and last stop messages are clear",()=>{
 const current={...data,current_slot:3,period:"morning",schedule:[{...data.schedule[0],offers_favours:true}]};
 assert.match(ctx.renderNPCSchedule(current),/Favours offered at this stop/);
 assert.match(ctx.renderNPCSchedule({...data,current_slot:5}),/No further favour window shown today/);
});
test("Day 2 retains legacy cadence and announces transition",()=>{
 const html=ctx.renderNPCSchedule({...data,rotation_hours:8,windows:[],day3_change:true});
 assert.match(html,/every eight event hours/);
 assert.match(html,/27 December, 00:00 GMT/);
});
test("countdown is clamped at the server-supplied rotation time",()=>{
 const end="2026-12-27T12:00:00Z";
 assert.equal(ctx.npcRotationText(end,Date.parse("2026-12-27T10:59:59Z")),"Next routine in 1h 00m 01s");
 assert.match(ctx.npcRotationText(end,Date.parse(end)),/Routine changing/);
 assert.match(ctx.npcRotationText(end,Date.parse("2026-12-27T12:01:00Z")),/Routine changing/);
});
