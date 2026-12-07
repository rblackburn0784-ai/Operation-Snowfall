import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import path from "node:path";
import vm from "node:vm";
const root=fileURLToPath(new URL("../src/snowfall/",import.meta.url));
const js=readFileSync(path.join(root,"platform/static/app.js"),"utf8");
const html=readFileSync(path.join(root,"platform/static/index.html"),"utf8");
const ctx=vm.createContext({document:{addEventListener(){}},URL});
vm.runInContext(js,ctx);
const run=s=>vm.runInContext(s,ctx);
run(`S.items=[
 {key:"gold_frame",category:"frame",cost:15,name:"Golden Gutter Frame",detail:"Gold",rarity:"Epic"},
 {key:"ice_frame",category:"frame",cost:8,name:"Icy Noir Frame",detail:"Frost",rarity:"Common"},
 {key:"frost_spectre_f",category:"portrait",cost:18,name:"Frost Spectre — Female",detail:"Frost",rarity:"Legendary"},
 {key:"snow_trail",category:"trail",cost:6,name:"Snowstorm Trail",detail:"Snow",rarity:"Common"}];
 S.shop={balance:10,unlocked:["ice_frame","snow_trail"],equipped:{frame:"ice_frame"}};
 S.session={player_id:"42",links:[{provider:"underworld"}]};
 S.me={player_id:"42",registered:true,phase:"live"};
 S.config={staging:true};S.catalogReady=true;`);
test("preview can combine unowned items without changing actual wardrobe",()=>{
 const result=run(`fittingLayers(S.shop,{frame:"gold_frame",portrait:"frost_spectre_f",trail:"snow_trail"},S.items)`);
 assert.equal(result.frame.key,"gold_frame");assert.equal(result.portrait.key,"frost_spectre_f");assert.equal(result.trail.key,"snow_trail");
 assert.equal(run("profileLayers(S.shop).frame.key"),"ice_frame");
 assert.equal(run("profileLayers(S.shop).portrait.key"),null);
 assert.equal(run("S.shop.balance"),10);
 assert.equal(run("S.shop.unlocked.includes('gold_frame')"),false);
});
test("preview rejects unknown items and wrong slots, all existing artwork is committed",()=>{
 for(const src of Object.values(run("COSMETIC_ART")))assert.ok(existsSync(path.join(root,"graphics",src)),src);
 const v=run(`fittingLayers(S.shop,{frame:"frost_spectre_f",portrait:"../../private"},S.items)`);
 assert.equal(v.frame.key,"ice_frame");assert.equal(v.portrait.key,null);
 for(const id of ["fitPortrait","fitFrame","fitBanner","fitGear","fitTrail","fitReset","featuredTry","marketCategory","marketOwnership","marketSearch","craftArtwork","hqPortrait","heroBossArt"])assert.equal([...html.matchAll(new RegExp('id="'+id+'"',"g"))].length,1,id);
});
test("filters combine ownership rarity and price without modifying catalogue",()=>{
 const filter=(f,w="S.shop")=>Array.from(run("filterMarket(S.items,{category:'all',ownership:'all',rarity:'all',sort:'catalogue',search:'',..."+JSON.stringify(f)+"},"+w+").map(i=>i.key)"));
 assert.deepEqual(filter({ownership:"owned",sort:"low"}),["snow_trail","ice_frame"]);
 assert.deepEqual(filter({ownership:"equipped"}),["ice_frame"]);
 assert.deepEqual(filter({rarity:"Legendary",search:"female"}),["frost_spectre_f"]);
 assert.deepEqual(filter({ownership:"affordable"}),[]);
 assert.deepEqual(filter({ownership:"unowned"},"null"),[]);
 assert.equal(run("S.items[0].key"),"gold_frame");
});
test("purchase and equip require current canonical wardrobe and actual eligibility",()=>{
 assert.equal(run("marketEligible(S.items[0],'buy')"),false);
 assert.equal(run("marketEligible(S.items[3],'equip')"),true);
 assert.equal(run("marketEligible(S.items[1],'equip')"),false);
 run("S.shop.balance=20;S.me.phase='paused'");
 assert.equal(run("marketEligible(S.items[0],'buy')"),false);
 assert.equal(run("marketEligible(S.items[3],'equip')"),true);
 run("S.me.phase='live'");
 assert.equal(run("marketEligible(S.items[0],'buy')"),true);
 run("S.session.player_id='43'");
 assert.equal(run("marketEligible(S.items[0],'buy')"),false);
 run("S.session=null");
 assert.equal(run("marketWardrobe()"),null);
});

test("v2.9.12 collection and effect filters use shared metadata and preserve catalogue order",()=>{
 run('S.items[0].collection="speakeasy";S.items[0].effect="visual";S.items[1].collection="winter";S.items[1].effect="visual"');
 const items=run('filterMarket(S.items,{category:"all",ownership:"all",rarity:"all",sort:"catalogue",collection:"speakeasy",effect:"visual"},null)');
 assert.deepEqual(Array.from(items,i=>i.key),["gold_frame"]);
 assert.equal(run('wardrobeEffect({key:"scarf"})'),"arcade");
 assert.equal(run('wardrobeCollection({collection:"constructor"})'),"classic");
 assert.equal(run('knownCosmetic({key:"gold_frame",category:"gear",name:"fake",cost:1})'),false);
});
test("v2.9.12 random fitting previews are slot-safe, ownership-aware and do not spend",()=>{
 run('S.shop={balance:10,unlocked:["ice_frame","snow_trail"],equipped:{frame:"ice_frame"}}');
 const owned=run('randomWardrobePreview(S.items,S.shop,true,()=>0)');
 assert.equal(owned.frame,"ice_frame");assert.equal(owned.trail,"snow_trail");assert.equal(owned.portrait,undefined);
 const all=run('randomWardrobePreview(S.items,S.shop,false,()=>0)');
 assert.equal(all.frame,"gold_frame");assert.equal(all.portrait,"frost_spectre_f");
 assert.equal(run('S.shop.balance'),10);assert.equal(run('S.shop.equipped.frame'),"ice_frame");
 assert.equal(run('Object.keys(randomWardrobePreview(S.items,null,true)).length'),0);
 const invalid=run('fittingLayers(S.shop,{frame:"gold_frame"},[])');
 assert.equal(invalid.frame.key,"ice_frame");
 const stats=run('wardrobeSummary(S.items,S.shop)');
 assert.equal(stats.total,4);assert.equal(stats.owned,2);assert.equal(stats.slots,13);
});
test("v2.9.12 wardrobe collection controls are present without replacing any existing slot",()=>{
 assert.match(html,/snowfall-wardrobe-release" content="2\.9\.12"/);
 for(const id of ["wardrobeVisualCount","wardrobeArcadeCount","wardrobeSlotCount","fitRandomOwned","fitRandomAll","marketCollection","marketEffect"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.equal(run('RARITIES.includes("Uncommon")'),true);
 assert.equal(run('MARKET_SLOTS.length'),13);
});

test("v2.9.12a physical gear layers coexist with one active arcade selection",()=>{
 const w={unlocked:["goggles","scarf","boots"],equipped:{gear:"boots",eyewear:"goggles",neckwear:"scarf",footwear:"boots"}};
 const layers=run("profileLayers("+JSON.stringify(w)+")");
 assert.equal(layers.gear.key,"boots");assert.equal(layers.eyewear.key,"goggles");
 assert.equal(layers.neckwear.key,"scarf");assert.equal(layers.footwear.key,"boots");
 assert.match(layers.neckwear.src,/scarf_worn\.png$/);
 assert.equal(run("layerVisible('gear',"+JSON.stringify(layers)+")"),false);
 assert.equal(run("layerVisible('gear',profileLayers({unlocked:['scarf'],equipped:{gear:'scarf'}}))"),true);
 const forged=run("profileLayers({unlocked:['goggles'],equipped:{neckwear:'goggles',footwear:'boots'}})");
 assert.equal(forged.neckwear.key,null);assert.equal(forged.footwear.key,null);
 const rival=run("rivalWardrobe({gear:'boots',footwear:'boots',eyewear:'goggles',neckwear:'scarf',hat:'goggles'})");
 assert.equal(rival.equipped.hat,undefined);assert.equal(rival.unlocked.length,3);
});
test("v2.9.12a previews combine existing gear without duplicate spend or shared mutation",()=>{
 const items=[{key:"goggles",name:"Goggles",category:"gear",cost:10},{key:"scarf",name:"Scarf",category:"gear",cost:12},{key:"boots",name:"Boots",category:"gear",cost:10}];
 const w={unlocked:["goggles","scarf","boots"],equipped:{gear:"goggles"},balance:0};
 const p=run("randomWardrobePreview("+JSON.stringify(items)+","+JSON.stringify(w)+",true,()=>0)");
 assert.equal(p.eyewear,"goggles");assert.equal(p.neckwear,"scarf");assert.equal(p.footwear,"boots");assert.equal(p.gear,undefined);
 const layers=run("fittingLayers("+JSON.stringify(w)+","+JSON.stringify(p)+","+JSON.stringify(items)+")");
 assert.equal(layers.neckwear.key,"scarf");assert.equal(layers.footwear.key,"boots");assert.equal(layers.gear.key,"goggles");
 assert.equal(w.equipped.footwear,undefined);
});
test("v2.9.12a all four avatar surfaces have eight independent overlay nodes",()=>{
 assert.match(html,/snowfall-equipment-release" content="2\.9\.12a"/);
 for(const prefix of ["hq","fit","rival","alleyPlayer"])for(const slot of ["Background","Coat","Footwear","Gloves","Neckwear","Eyewear","Hat","Accessory"])
  assert.equal((html.match(new RegExp('id="'+prefix+slot+'"','g'))||[]).length,1);
});

test("v2.9.12b six clothing assets have valid slots and frame-aware geometry",()=>{
 const items=[{"key":"midnight_fedora","name":"Midnight Fedora","category":"hat","cost":9,"rarity":"Uncommon"},{"key":"santa_cap","name":"Snowfall Santa Cap","category":"hat","cost":8,"rarity":"Common"},{"key":"cranberry_scarf","name":"Cranberry Club Scarf","category":"neckwear","cost":10,"rarity":"Rare"},{"key":"evergreen_scarf","name":"Evergreen Scarf","category":"neckwear","cost":8,"rarity":"Uncommon"},{"key":"fur_collar_coat","name":"Winter Don Overcoat","category":"coat","cost":16,"rarity":"Epic"},{"key":"driving_gloves","name":"Speakeasy Driving Gloves","category":"gloves","cost":12,"rarity":"Rare"}];
 for(const item of items){
  assert.equal(run("knownCosmetic("+JSON.stringify(item)+")"),true);
  assert.equal(run("wardrobeEffect("+JSON.stringify(item)+")"),"visual");
  for(const portrait of Array.from(run("Object.keys(PORTRAIT_FIT)")))for(const framed of [false,true]){
   const v=run("cosmeticPlacement("+JSON.stringify(portrait)+","+JSON.stringify(item.key)+","+framed+")");
   assert.ok(Number.isFinite(v.left)&&Number.isFinite(v.top)&&v.width>0);
  }
 }
 assert.equal(run('marketState({key:"scarf",category:"gear"},{unlocked:["scarf","evergreen_scarf"],equipped:{gear:"scarf",neckwear:"evergreen_scarf"}})'),"owned");
 const w={unlocked:["scarf"],equipped:{gear:"scarf"}};
 const layers=run("fittingLayers("+JSON.stringify(w)+",{neckwear:'evergreen_scarf',hat:'santa_cap',coat:'fur_collar_coat',gloves:'driving_gloves'},"+JSON.stringify(items)+")");
 assert.equal(layers.hat.key,"santa_cap");assert.equal(layers.coat.key,"fur_collar_coat");
 assert.equal(layers.neckwear.key,"evergreen_scarf");assert.equal(layers.gloves.key,"driving_gloves");
 assert.equal(run("layerVisible('gear',"+JSON.stringify(layers)+")"),false);
 assert.equal(w.equipped.neckwear,undefined);
 assert.match(html,/snowfall-clothing-release" content="2\.9\.12b"/);
});


test("v2.9.12c accessory overlays are separate and frame-aware",()=>{
 const keys=["brass_pocket_watch","holly_brooch","crystal_lapel_pin","gutter_club_badge"];
 for(const key of keys){
  assert.match(html,/snowfall-accessories-release" content="2\.9\.12c"/);
  assert.equal(run("HQ_SLOTS.accessory.includes("+JSON.stringify(key)+")"),true);
  const p=run("cosmeticPlacement('recruit',"+JSON.stringify(key)+",true)");
  assert.ok(p.left>50&&p.left<90&&p.width>0&&p.width<30);
 }
});


test("v2.9.12c1 fifty wearable items and new portrait artwork",()=>{
 const slots=run("HQ_SLOTS");
 assert.equal(["hat","coat","gloves","neckwear","footwear","eyewear","accessory"].reduce((n,k)=>n+slots[k].length,0),50);
 assert.equal(slots.portrait.length,15);
 for(const [slot,keys] of Object.entries(slots))for(const key of keys){
  assert.ok(run("wornCosmeticArt("+JSON.stringify(key)+")"));
  if(["hat","coat","gloves","neckwear","footwear","eyewear","accessory"].includes(slot)){
   const p=run("cosmeticPlacement('frost_agent_f',"+JSON.stringify(key)+",true)");
   assert.ok(p&&p.width>0&&Number.isFinite(p.top));
  }
 }
 assert.match(html,/snowfall-grand-wardrobe-release" content="2\.9\.12c1"/);
});


test("cinematic R2 pack switches product and worn paths and uses measured geometry",()=>{
 const context=vm.createContext({document:{addEventListener(){}},URL,SNOWFALL_CINEMATIC_WARDROBE:{prefix:"/art/cinematic-v2912c2",keys:["scarf"],fit:{recruit:{scarf:[50,40,30,.5,0,0]}}}});
 vm.runInContext(js,context);
 const evalIn=s=>vm.runInContext(s,context);
 assert.equal(evalIn('cosmeticProductArt("scarf")'),"/art/cinematic-v2912c2/cosmetics/gear/scarf.png");
 assert.equal(evalIn('wornCosmeticArt("scarf")'),"/art/cinematic-v2912c2/cosmetics/gear/scarf_worn.png");
 assert.equal(evalIn('profileLayers({}).portrait.src'),"/art/cinematic-v2912c2/portraits/recruit_m.webp");
 assert.equal(evalIn('cosmeticPlacement("recruit","scarf",true).width'),24);
 assert.equal(evalIn('cosmeticProductArt("ice_frame")'),"/art/v290/cosmetics/frames/ice_frame.png");
 assert.equal(run('cosmeticProductArt("scarf")'),"/art/v290/cosmetics/gear/scarf.png");
 assert.match(html,/snowfall-cinematic-wardrobe-release" content="2\.9\.12c2"/);
});


test("v2.9.12c3 framed and unframed anchors and foreground layering",()=>{
 const context=vm.createContext({document:{addEventListener(){}},URL,SNOWFALL_CINEMATIC_WARDROBE:{prefix:"/art/cinematic-v2912c2",keys:["goggles","boots"],layouts:{framed:{recruit:{goggles:[54,40,24,9,.51,.53,8,7],boots:[15,95,23,21,.5,1,0,10]}},unframed:{recruit:{goggles:[55,38,28,10.5,.51,.53,8,7],boots:[15,95,21,19,.5,1,0,10]}}}}});
 vm.runInContext(js,context);
 const evalIn=s=>vm.runInContext(s,context);
 const g=evalIn('cosmeticPlacement("recruit","goggles",true)');
 assert.equal(g.width,24);assert.equal(g.height,9);assert.equal(g.origin,"51% 53%");assert.equal(g.zIndex,7);
 assert.equal(evalIn('cosmeticPlacement("recruit","goggles",false).width'),28);
 assert.equal(evalIn('cosmeticPlacement("recruit","boots",true).zIndex'),10);
 assert.equal(evalIn('cosmeticPlacement("recruit","boots",false).width'),21);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/cinematic-calibrated .gear-layer/);assert.match(css,/aspect-ratio:auto!important/);
 assert.match(html,/snowfall-wardrobe-calibration-release" content="2\.9\.12c3"/);
});


test("v2.9.12c4 trails in front of frames and coat safe window",()=>{
 const ctx4=vm.createContext({document:{addEventListener(){}},URL,SNOWFALL_CINEMATIC_WARDROBE:{prefix:"/art/cinematic-v2912c2",calibration_release:"2.9.12c4",coat_window:[6,5,94,95],trail_z:9,keys:["charcoal_trench"],layouts:{framed:{recruit:{charcoal_trench:[50,75,100,50,.5,.5,0,5]}},unframed:{recruit:{charcoal_trench:[50,75,100,50,.5,.5,0,5]}}}}});
 vm.runInContext(js,ctx4);const ev=s=>vm.runInContext(s,ctx4);
 const coat=ev('cosmeticPlacement("recruit","charcoal_trench",true)');
 assert.equal(coat.zIndex,5);assert.equal(coat.clipPath,"inset(0.000% 6.000% 10.000% 6.000%)");
 assert.equal(ev('cosmeticPlacement("recruit","charcoal_trench",false).clipPath'),"");
 for(const mode of [false,true])for(const trail of ["snow_trail","candy_trail"]){
  const p=ev('cosmeticPlacement("recruit",'+JSON.stringify(trail)+','+mode+',true)');
  assert.equal(p.zIndex,9);assert.equal(p.left,54);assert.equal(p.width,27);
 }
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/cinematic-polished .trail-layer\{z-index:9!important/);
 assert.match(css,/transform:scale\(1\.06\)!important/);
 assert.match(html,/snowfall-frame-polish-release" content="2\.9\.12c4"/);
});


test("v2.9.12d scene preview, departments and pagination preserve the wardrobe",()=>{
 const items=["snowy_alley","christmas_square","winter_market","grand_hotel","dons_office"].map((key,i)=>({key,category:"background",cost:5+i,name:key,rarity:"Common",detail:"Scene"}));
 const w={unlocked:["snowy_alley"],equipped:{background:"snowy_alley"},balance:30};
 const before=JSON.stringify(w);
 const layers=run("fittingLayers("+JSON.stringify(w)+",{background:'dons_office'},"+JSON.stringify(items)+")");
 assert.equal(layers.background.src,"/art/v290/cosmetics/backgrounds/dons_office.webp");
 assert.equal(run("profileLayers("+before+").background.key"),"snowy_alley");
 assert.equal(JSON.stringify(w),before);
 assert.equal(run("collectorBackdrop('../bad')"),null);
 const many=Array.from({length:29},(_,i)=>i);
 assert.equal(run("marketPage("+JSON.stringify(many)+",999).index"),2);
 assert.equal(run("marketPage("+JSON.stringify(many)+",1).items.length"),12);
 assert.equal(run("marketCategoryCounts("+JSON.stringify(items)+").background"),5);
 assert.match(html,/snowfall-winter-market-release" content="2\.9\.12d"/);
});


test("v2.9.12e full outfit snapshots remove slots, preserve locks and reject forged looks",()=>{
 const w={unlocked:["ice_frame","snow_trail"],equipped:{frame:"ice_frame",trail:"snow_trail"},balance:20};
 const expr=JSON.stringify(w);
 const snapshot=run("outfitSnapshot(fittingLayers("+expr+",{frame:null},S.items))");
 assert.equal(snapshot.frame,null);assert.equal(snapshot.trail,"snow_trail");assert.equal(Object.keys(snapshot).length,13);
 assert.equal(run("validOutfit("+JSON.stringify(snapshot)+",S.items)"),true);
 assert.equal(run("validOutfit({hat:'gold_frame'},S.items)"),false);
 const locked=run("lockedRandomPreview(S.items,"+expr+",false,{frame:null},{frame:true},()=>0)");
 assert.equal(locked.frame,null);
 assert.equal(w.equipped.frame,"ice_frame");
 assert.notEqual(run("outfitStorageKey('42')"),run("outfitStorageKey('43')"));
 assert.match(html,/snowfall-outfit-studio-release" content="2\.9\.12e"/);
});


test("v2.9.12f achievement cosmetics are not ordinary free products",()=>{
 const item={key:"reward_midnight_station",category:"background",name:"Midnight Station",cost:0,achievement:"first_flurry",rarity:"Uncommon",collection:"achievement"};
 const w={unlocked:[],equipped:{},balance:0,achievement_rewards:{reward_midnight_station:{progress:0,target:1,eligible:false}}};
 run("S.items=["+JSON.stringify(item)+"];S.shop="+JSON.stringify(w)+";S.session={player_id:'42',links:[{provider:'underworld'}]};S.me={player_id:'42',registered:true,phase:'paused'};S.config={staging:true};S.catalogReady=true;S.busy=false;S.privatePending=false");
 assert.equal(run("marketEligible(S.items[0],'buy')"),false);
 run("S.shop.achievement_rewards.reward_midnight_station={progress:1,target:1,eligible:true}");
 assert.equal(run("marketEligible(S.items[0],'buy')"),true);
 const filter={category:"all",rarity:"all",ownership:"claimable",sort:"catalogue",collection:"all"};
 assert.equal(run("filterMarket(S.items,"+JSON.stringify(filter)+",S.shop).length"),1);
 assert.equal(run("filterMarket(S.items,"+JSON.stringify({...filter,ownership:"affordable"})+",S.shop).length"),0);
 assert.match(html,/snowfall-achievement-cosmetics-release" content="2\.9\.12f"/);
});


test("v2.9.12g legacy gear removal, canonical snapshot and unique outfit estimate",()=>{
 const items=[{key:"goggles",category:"gear",name:"Glacier Goggles",cost:10},{key:"round_spectacles",category:"eyewear",name:"Spectacles",cost:5},{key:"reward_midnight_station",category:"background",name:"Station",cost:0,achievement:"first_flurry"}];
 const w={unlocked:["goggles"],equipped:{gear:"goggles"},balance:10,achievement_rewards:{reward_midnight_station:{eligible:false}}};
 const expr=JSON.stringify(w),catalog=JSON.stringify(items);
 const removed=run("fittingLayers("+expr+",{eyewear:null},"+catalog+")");
 assert.equal(removed.gear.key,null);assert.equal(removed.eyewear.key,null);
 const snapshot=run("outfitSnapshot(profileLayers("+expr+"))");
 assert.equal(snapshot.gear,"goggles");assert.equal(snapshot.eyewear,"goggles");
 const alternate=run("fittingLayers("+expr+",{eyewear:'round_spectacles'},"+catalog+")");
 assert.equal(alternate.gear.key,"goggles");assert.equal(alternate.eyewear.key,"round_spectacles");
 const est=run("outfitEstimate({gear:{key:'goggles'},eyewear:{key:'goggles'},background:{key:'reward_midnight_station'}},{unlocked:[]},"+catalog+")");
 assert.equal(est.cost,10);assert.equal(est.locked,1);assert.equal(est.earned,0);
 assert.match(html,/snowfall-wardrobe-consolidation-release" content="2\.9\.12g"/);
});
