import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const js=readFileSync(new URL("../src/snowfall/platform/static/app.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../src/snowfall/platform/static/index.html",import.meta.url),"utf8");
const from=js.indexOf("function districtMarkup("),to=js.indexOf("function comparisonBar(",from);
assert.ok(from>=0&&to>from);
const ctx=vm.createContext({
 esc:v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll("'","&#39;"),
 fmt:v=>String(Number(v)||0),
 knownCity:v=>["New York","Detroit"].includes(v),
 CITY_META:{"New York":{color:"#fff"},Detroit:{color:"#ddd"}},
 districtArt:()=>"",cityAsset:()=>"/crest.webp"
});
vm.runInContext(js.slice(from,to),ctx);
const banner={city:"New York",active:2,pve_hits:3,quests:4,mission_complete:true,rally_marks:18,mission_name:"Fortress Breakers",mission_progress:24,mission_target:24,stronghold_quorum:2};
const match={slot:0,city_a:"Detroit",city_b:"New York",rally_a:20,rally_b:18,hits_a:4,hits_b:4};
const home={key:"home:New York",name:"Midnight Manhattan",kind:"home",owner:"New York",contenders:["New York"]};
const rally={key:"rally:0",name:"North Frostline",kind:"rally",owner:"Detroit",contenders:["Detroit","New York"]};
const duel={key:"duel:0",name:"Midnight Crossing",kind:"duel",owner:null,contenders:["Detroit","New York"]};
const board={day:2,current_day:2,phase:"live",banners:[banner],matches:[match],districts:[home,rally,duel]};

test("guide explains capture, rally arithmetic, ties and reset",()=>{
 for(const text of ["How District Control Works","4 per distinct active scoring member","1 per successful non-echo","Tied frontiers remain neutral","00:00 GMT","no additional championship points or prizes"])assert.ok(html.includes(text),text);
 assert.match(html,/id="cityRallyBreakdown"/);
 assert.match(html,/id="cityDistrictBrief"/);
});
test("Rally breakdown mirrors backend values",()=>{
 const h=ctx.cityRallyBreakdown(banner);
 for(const part of ["2 × 4","+8","+3","+4","Total Rally Marks","18"])assert.ok(h.includes(part),part);
 assert.match(ctx.cityRallyBreakdown(null),/Awaiting city data/);
});
test("home, rally and duel cards show requirements and recorded progress",()=>{
 const h=ctx.renderDistricts(board,"New York","New York");
 for(const text of ["Fortress Breakers: 24 / 24","Active members: 2 / 2 required","More Rally Marks","Detroit 20 · New York 18 marks","More scoring snowball hits","Detroit 4 · New York 4 scoring hits","Neutral"])assert.ok(h.includes(text),text);
 assert.doesNotMatch(ctx.renderDistricts(board,"New York","New York","neutral"),/Fortress Breakers/);
});
test("daily action briefing respects rival orientation and tie",()=>{
 const h=ctx.districtActionBrief(board,"New York");
 for(const text of ["New York vs Detroit","18 vs 20 marks","3 more to take the lead","4 vs 4 scoring hits","1 more to take the lead","Target Detroit","data-nav='cities/siege'"])assert.ok(h.includes(text),text);
 assert.match(ctx.districtActionBrief({...board,matches:[{...match,rally_b:21}]},"New York"),/Leading/);
});
test("archived, stale and nonlive briefings cannot suggest live actions",()=>{
 for(const [b,stale,expected] of [[{...board,current_day:3},false,/Historical report/],[board,true,/Last known data/],[{...board,phase:"paused"},false,/not currently live/]]){
  const h=ctx.districtActionBrief(b,"New York",stale);
  assert.match(h,expected);assert.doesNotMatch(h,/data-nav=|more to take the lead/);
 }
 assert.match(ctx.districtActionBrief(null,"New York"),/once you join a city/);
});
