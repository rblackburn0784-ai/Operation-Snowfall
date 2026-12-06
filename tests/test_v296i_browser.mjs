import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {test} from "node:test";
import vm from "node:vm";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../src/snowfall/",import.meta.url));
const js=readFileSync(path.join(root,"platform/static/app.js"),"utf8");
const html=readFileSync(path.join(root,"platform/static/index.html"),"utf8");
const ctx=vm.createContext({document:{addEventListener(){}},URL});
vm.runInContext(js,ctx);
const run=s=>vm.runInContext(s,ctx);
run('const siegeWorld={city:"Chicago",day:2,siege_hp:42,siege_max_hp:72,siege_attempts:1,siege_points:8};const siegeMe={city:"Chicago",registered:true,day:2};const siegeConfig={rival_schedule:{"1":[["Chicago","Los Angeles"]],"2":[["Chicago","Detroit"]]}};');
test("siege is in City Wars only and uses original artwork",()=>{
 const boss=html.split('id="page-boss"')[1].split('id="page-shop"')[0];
 const cities=html.split('id="page-cities"')[1].split('id="page-wire"')[0];
 assert.doesNotMatch(boss,/id="siegeButton"/);
 assert.match(cities,/id="siegeButton"/);
 assert.equal([...html.matchAll(/id="siegeButton"/g)].length,1);
 assert.ok(existsSync(path.join(root,"graphics/art/v290/items/siege.png")));
});
test("actual shared world day selects rival independent of map selection and archive",()=>{
 assert.equal(run("siegeAssignment(siegeWorld,siegeMe,siegeConfig).rival"),"Detroit");
 assert.equal(run("S.territoryDay='1';S.citySelected='Philadelphia';siegeAssignment(siegeWorld,siegeMe,siegeConfig).rival"),"Detroit");
 assert.equal(run('siegeAssignment({...siegeWorld,city:"New York"},siegeMe,siegeConfig)'),null);
 assert.equal(run('siegeAssignment({...siegeWorld,day:1},siegeMe,siegeConfig)'),null);
 assert.equal(run('siegeAssignment(siegeWorld,null,siegeConfig)'),null);
 assert.equal(run('siegeAssignment({...siegeWorld,siege_hp:0},siegeMe,siegeConfig).cleared'),true);
 assert.equal(run('siegeAssignment({...siegeWorld,siege_max_hp:0},siegeMe,siegeConfig).known'),false);
});
test("all portraits have calibrated gear and side trail placements",()=>{
 assert.equal(run("Object.keys(PORTRAIT_FIT).length"),16);
 for(const key of Array.from(run("Object.keys(PORTRAIT_FIT)"))){
  for(const framed of [true,false]){
   const calc=gear=>run("cosmeticPlacement("+JSON.stringify(key)+","+JSON.stringify(gear)+","+framed+")");
   const eyes=calc("goggles"),neck=calc("scarf"),trail=calc("snow_trail");
   const expanded=/^(railway_courier|speakeasy_boss|winter_socialite|frost_agent)(_f)?$/.test(key);
   if(expanded){
    const inset=framed?10:4,scale=(100-2*inset)/100;
    assert.ok(Math.abs(eyes.top-(inset+33.3*scale))<.002,key);
    assert.ok(Math.abs(eyes.width-26*scale)<.002,key);
    assert.ok(Math.abs(neck.top-(inset+59.5*scale))<.002,key);
   }else{
    assert.ok(eyes.top>=19&&eyes.top<=30,key);
    assert.ok(eyes.width<37&&eyes.width>24,key);
   }
   assert.ok(eyes.left>49&&eyes.left<58,key);
   // v2.9.8h reduces the portrait under its frame (10% rather than 6%
   // inset), so eye-aligned goggles shrink proportionally without drifting.
   // v2.9.8j brings the scarf closer to the collar, without covering eyes.
   assert.ok(neck.top>eyes.top+5&&neck.top<eyes.top+(expanded?25:24),key);
   assert.ok(neck.width<38&&neck.width>20,key);
   assert.ok(trail.left>60&&trail.left+trail.width<=100,key);
   assert.deepEqual(calc("candy_trail"),trail);
  }
 }
 assert.notEqual(run('cosmeticPlacement("winter_enforcer","goggles",true).top'),run('cosmeticPlacement("recruit_f","goggles",true).top'));
 assert.equal(run('cosmeticPlacement("recruit","invalid",true)'),null);
});

test("siege health stages use actual shared state and all five matching assets",()=>{
 assert.equal(run('siegeStage(null)'),"unknown");
 assert.equal(run('siegeStage({known:false,percent:0})'),"unknown");
 for(const [hp,stage] of [[100,"intact"],[76,"intact"],[75,"light"],[51,"light"],[50,"heavy"],[26,"heavy"],[25,"critical"],[1,"critical"],[0,"breached"]]){
  assert.equal(run('siegeStage({known:true,percent:'+hp+',cleared:'+(hp===0)+'})'),stage);
 }
 for(const info of Object.values(run("SIEGE_STAGE_ART"))){
  assert.ok(existsSync(path.join(root,"platform/static/adventure-art/siege",info[0]+".svg")));
 }
 assert.match(html,/id="siegeBattleStage"/);
 assert.match(html,/id="siegeFortArt"/);
});
test("battle effects distinguish repeat, echo, miss and confirmed breach",()=>{
 assert.equal(run('siegeEffect({repeated:true,hit:true,final_blow:true})'),"");
 assert.equal(run('siegeEffect({hit:true,final_blow:true,echo:true})'),"echo");
 assert.equal(run('siegeEffect({hit:true,final_blow:true})'),"breach");
 assert.equal(run('siegeEffect({hit:true})'),"hit");
 assert.equal(run('siegeEffect({hit:false})'),"miss");
});
test("war room recommendations do not mistake archived rivals for live fortress attacks",()=>{
 const base={city:"Chicago",home:"Chicago",siegeReady:true};
 assert.equal(run("cityBriefing("+JSON.stringify({...base,board:{day:1,current_day:2,phase:"live"}})+").route"),"cities/districts");
 assert.equal(run("cityBriefing("+JSON.stringify({...base,board:{day:2,current_day:2,phase:"live"}})+").route"),"cities/siege");
 assert.equal(run("cityBriefing("+JSON.stringify({...base,city:"Detroit",board:{day:2,current_day:2,phase:"live"}})+").route"),"cities/districts");
 assert.equal(run("cityBriefing("+JSON.stringify({...base,stale:true,board:{day:2,current_day:2,phase:"live"}})+").route"),"cities/map");
 assert.match(html,/id="cityBriefAction"/);
});

test("siege invalid health cannot produce a plausible damage stage",()=>{
 for(const invalid of [NaN,Infinity,-1,73]){
  const code=Number.isFinite(invalid)?String(invalid):String(invalid);
  assert.equal(run("siegeAssignment({...siegeWorld,siege_hp:"+code+"},siegeMe,siegeConfig).known"),false);
 }
 assert.equal(run("siegeAssignment({...siegeWorld,siege_max_hp:Infinity},siegeMe,siegeConfig).known"),false);
});
