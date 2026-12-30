import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

for(const [file,exportName,limit] of [
 ["arcade-gallery-v299a.js","SnowfallGalleryV299a",45000],
 ["arcade-catch-v299d.js","SnowfallCatchV299d",60000]
]){
 const src=readFileSync(new URL("../src/snowfall/platform/static/"+file,import.meta.url),"utf8");
 const ctx=vm.createContext({window:{}});
 vm.runInContext(src,ctx);
 const {displayClock,finaleProfile}=ctx.window[exportName];
 const view={session_id:"a",status:"active",elapsed_ms:1000,schedule:[{profile:"finale-j10"}]};
 test(file+" delayed replies never snap an active finale clock backwards",()=>{
  const slow=displayClock(view,view,1250,limit);
  assert.equal(slow.base,1250);
  assert.ok(slow.rate>=.85&&slow.rate<1);
  const fast=displayClock({...view,elapsed_ms:1600},view,1250,limit);
  assert.equal(fast.base,1250);assert.ok(fast.rate>1&&fast.rate<=1.15);
  assert.equal(displayClock(view,view,limit+100,limit).base,limit);
  assert.equal(finaleProfile(view),true);
 });
 test(file+" new runs and pause/resume use server time; legacy schedules unchanged",()=>{
  assert.equal(displayClock({...view,session_id:"b",elapsed_ms:0},view,1250,limit).base,0);
  assert.equal(displayClock({...view,status:"paused",elapsed_ms:1100},view,1250,limit).base,1100);
  assert.equal(displayClock(view,{...view,status:"paused"},1250,limit).base,1000);
  const legacy={...view,schedule:[{}]};
  assert.equal(finaleProfile(legacy),false);
  assert.equal(displayClock(legacy,legacy,1250,limit).base,1000);
 });
}
const hub=readFileSync(new URL("../src/snowfall/platform/static/arcade-hub-v299f.js",import.meta.url),"utf8");
test("arcade interface distinguishes arcade prizes, regeneration and overall points",()=>{
 assert.match(hub,/not overall event points/);
 assert.match(hub,/first positive competitive finish in each game today reduces snowball regeneration by 30 seconds/);
 assert.match(hub,/score 80\+ for another 30 seconds/);
 assert.match(hub,/capped at five minutes/);
});
