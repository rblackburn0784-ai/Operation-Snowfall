import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import vm from "node:vm";
const root=new URL("../src/snowfall/platform/static/",import.meta.url);
const js=readFileSync(new URL("app.js",root),"utf8");
const html=readFileSync(new URL("index.html",root),"utf8");
const sample=[50,30,40,20,.5,.6,10,6];
const config={calibration_release:"2.9.16-ALPHA2f",studio_base:"2.9.16-ALPHA2f",
 prefix:"/art/cinematic-v2912c2",keys:["midnight_fedora","scarf","charcoal_trench","cranberry_scarf"],
 insets:{unframed:4,framed:8},layouts:{unframed:{recruit:{midnight_fedora:sample}},framed:{recruit:{midnight_fedora:sample}}}};
const ctx=vm.createContext({document:{addEventListener(){},getElementById(){return null;}},URL,SNOWFALL_CINEMATIC_WARDROBE:config});
vm.runInContext(js,ctx);
const run=s=>vm.runInContext(s,ctx);
test("studio preview translates relative to the crop and keeps anchor and z-order",()=>{
 const result=run('studioPlacement("recruit","midnight_fedora",false,[2,-3,1.1,-6])');
 assert.deepEqual(Array.from(result),[51.84,27.24,44,22,.5,.6,4,6]);
 const framed=run('studioPlacement("recruit","midnight_fedora",true,[2,-3,1.1,-6])');
 assert.deepEqual(Array.from(framed),[51.68,27.48,44,22,.5,.6,4,6]);
 const placement=run('cosmeticPlacement("recruit","midnight_fedora",true,false,studioPlacement("recruit","midnight_fedora",true,[2,-3,1.1,-6]))');
 assert.equal(placement.top,27.48);assert.equal(placement.width,44);
 assert.equal(placement.zIndex,6);assert.match(placement.transform,/rotate\(4deg\)/);
 assert.match(run('wornCosmeticArt("charcoal_trench")'),/\?v=2916alpha2b$/);
});
test("studio rejects unknown pairs and out-of-bounds geometry",()=>{
 assert.equal(run('studioValidPairs({"recruit:midnight_fedora":[2,-3,1.1,-6]})'),true);
 assert.equal(run('studioValidPairs({"recruit:unknown":[0,0,1,0]})'),false);
 assert.equal(run('studioValidPairs({"recruit:midnight_fedora":[99,0,1,0]})'),false);
 assert.equal(run('studioValidPairs({"recruit:charcoal_trench":[0,0,1,1]})'),false);
 assert.equal(run('studioActive()'),false);
});
test("studio contains both previews, editable controls and export",()=>{
 for(const id of ["wardrobeStudio","studioPlainWell","studioFramedWell","studioX","studioY","studioSize","studioAngle","studioSave","studioReset","studioCopy","studioExport","studioDownload","studioImport"])assert.ok(html.includes('id="'+id+'"'),id);
});

test("expanded scarf matching allows 160 percent only for expanded scarves",()=>{
 assert.equal(run('studioValidDelta("cranberry_scarf",[0,0,1.5789,0])'),true);
 assert.equal(run('studioValidDelta("midnight_fedora",[0,0,1.5789,0])'),false);
 assert.equal(run('studioValidDelta("cranberry_scarf",[0,0,1.61,0])'),false);
 assert.match(html,/id="studioSize"[^>]+step="\.01"/);
});
