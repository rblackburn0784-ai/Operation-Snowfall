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
run('const fixture={day:1,current_day:2,phase:"live",banners:[{city:"Chicago"}],matches:[{city_a:"Chicago",city_b:"Los Angeles",rally_owner:"Chicago",duel_owner:null,rally_a:8,rally_b:0,hits_a:0,hits_b:0}],districts:[{kind:"home",owner:"Chicago",contenders:["Chicago"]},{kind:"rally",owner:"Chicago",contenders:["Chicago","Los Angeles"]},{kind:"duel",owner:null,contenders:["Chicago","Los Angeles"]}]};');
test("all six original city art sets and outcome assets are present",()=>{
 for(const city of Object.keys(run("CITY_META")))for(const type of ["skyline","crest","banner"]){
  const src=run("cityAsset("+JSON.stringify(city)+","+JSON.stringify(type)+")");
  assert.ok(existsSync(path.join(root,"graphics",src.slice(1))),src);
 }
 assert.equal(run('cityAsset("../../private","crest")'),"");
 for(const name of ["map/six_city_territory_map.png","outcomes/city_victory_background.png","outcomes/city_defeat_background.png"])assert.ok(existsSync(path.join(root,"graphics/art/v290/cities",name)),name);
 for(const id of ["cityMapOverlay","citySelectors","cityWarBanner","territoryDay","cityDistricts","cityMatches","cityStandings","heroBossArt","fitPortrait"])assert.equal([...html.matchAll(new RegExp('id="'+id+'"',"g"))].length,1,id);
});
test("ties stay neutral and historical outcomes remain distinct",()=>{
 assert.equal(run('territoryView(fixture,"Chicago").held.length'),2);
 assert.equal(run('territoryView(fixture,"Chicago").outcome'),"victory");
 assert.equal(run('territoryView(fixture,"Los Angeles").outcome'),"defeat");
 assert.equal(run('territoryView(fixture,"Detroit").outcome'),"neutral");
 assert.equal(run('territoryView(fixture,"Chicago").archived'),true);
 assert.equal(run('territoryView({...fixture,current_day:1},"Chicago").archived'),false);
 assert.equal(run('territoryView({...fixture,matches:[{...fixture.matches[0],duel_owner:"Los Angeles"}]},"Chicago").outcome'),"mixed");
});
test("map adopts Discord landmarks, escapes names and retains score precision",()=>{
 const map=run('mapMarkup(fixture,"Chicago")');
 assert.match(map,/cx="593" cy="210"/);
 assert.match(map,/x1="593" y1="210" x2="165" y2="347"/);
 assert.match(map,/#f07a74/);
 assert.match(run('districtMarkup({kind:"duel",name:"<script>",owner:null,contenders:["Chicago"]})'),/&lt;script&gt;/);
 assert.match(run('districtMarkup({kind:"duel",name:"Tie",owner:null,contenders:["Chicago"]})'),/Neutral/);
 assert.equal(run("cityScore(12345)"),"123.45");
});

test("city campaign workspaces preserve all six destinations and original controls",()=>{
 for(const sub of ["map","city","siege","districts","rivalries","standings"]){
  assert.match(html,new RegExp('data-nav="cities/'+sub+'"'));
  assert.equal(run('snowfallViewRoute("cities/'+sub+'").sub'),sub);
 }
 assert.equal(run('snowfallViewRoute("cities").sub'),"map");
 assert.equal(run('snowfallViewRoute("cities/invalid").sub'),"map");
 assert.match(html,/data-workspace="siege" hidden class="city-siege"/);
 assert.match(html,/id="cityMapPreview"/);
 assert.match(html,/id="cityReturnHome"/);
 assert.match(js,/el\("cityMapOverlay"\)\.onkeydown/);
 const svg=readFileSync(path.join(root,"platform/static/city-wars-national-map.svg"),"utf8");
 assert.match(svg,/viewBox="0 0 960 540"/);
 assert.doesNotMatch(svg,/data-map-city/);
 const map=run('mapMarkup(fixture,"Chicago","Chicago")');
 assert.equal((map.match(/data-map-city=/g)||[]).length,6);
 assert.equal((map.match(/map-home-ring/g)||[]).length,1);
 assert.equal((map.match(/map-selected-ring/g)||[]).length,1);
 assert.match(map,/tabindex="0" role="button"/);
 assert.match(map,/Chicago · Home district held · Your city/);
});

test("all twelve district artworks are allowlisted and packaged",()=>{
 const art=run("DISTRICT_ART");
 assert.equal(Object.keys(art).length,12);
 for(const [key,info] of Object.entries(art)){
  const src=run("districtArt("+JSON.stringify({key,name:info.name})+")");
  assert.match(src,/^\/static\/adventure-art\/districts\/[a-z-]+\.svg$/);
  assert.ok(existsSync(path.join(root,"platform",src.slice(1))),src);
 }
 assert.equal(run('districtArt({key:"../../private",name:"x"})'),"");
 assert.equal(run('districtArt({key:"home:Chicago",name:"<script>"})'),"");
});
test("district presentation reflects ownership and preserves neutral ties",()=>{
 const d={key:"home:Chicago",kind:"home",name:"The Loop",owner:"Chicago",contenders:["Chicago"]};
 assert.match(run("districtMarkup("+JSON.stringify(d)+',"Chicago",2,false)'),/data-district-status='home-held'/);
 assert.match(run("districtMarkup("+JSON.stringify(d)+',"Detroit",2,false)'),/Held by Chicago/);
 assert.match(run("districtMarkup("+JSON.stringify({...d,owner:null})+',"Chicago",2,false)'),/data-district-status='neutral'/);
 assert.match(run('renderDistricts(fixture,"Chicago","Chicago","held")'),/Home strongholds/);
 assert.match(run('renderDistricts(fixture,"Detroit","Detroit","held")'),/No districts match/);
 assert.match(html,/id="cityDistrictFilter"/);
});

test("rivalry posters preserve neutral frontiers and distinguish archived reports",()=>{
 const m=run("fixture.matches[0]");
 const markup=run("matchMarkup("+JSON.stringify(m)+',"Chicago",fixture,true)');
 assert.match(markup,/1 – 0/);
 assert.match(markup,/1 neutral/);
 assert.match(markup,/Recorded result/);
 assert.match(markup,/rivalry-match-detail' open/);
 assert.match(markup,/Detailed match report/);
 assert.match(run('comparisonBar("Tied",0,0,null,"Chicago","Los Angeles")'),/Neutral/);
});
test("campaign reports are day-scoped and never manufacture a leader",()=>{
 assert.match(run('campaignHistory(fixture)'),/Recorded rivalry results/);
 assert.match(run('campaignHistory(fixture)'),/2 \/ 3/);
 assert.match(run('campaignHistory({...fixture,day:null})'),/after kickoff/);
 assert.match(run('campaignHistory({...fixture,current_day:1})'),/Rivalry snapshot/);
 assert.equal(run('championshipLeaders([{city:"Chicago",score_x100:0}]).length'),0);
 assert.equal(run('championshipLeaders([{city:"Chicago",score_x100:100},{city:"Detroit",score_x100:100}]).length'),2);
 assert.match(html,/id="cityHistoryReport"/);
 for(const file of ["rivalry-poster","championship","battle-report"])assert.ok(existsSync(path.join(root,"platform/static/adventure-art/city-reports",file+".svg")));
});

test("consolidated city workspaces hide unrelated panels and keep six valid routes",()=>{
 const panels=[["map"],["map","city"],["city"],["siege"],["districts"],["rivalries"],["standings"],["map","city","districts","rivalries","standings"]].map(values=>({dataset:{workspace:values.join(" ")},hidden:false}));
 const tabs=["map","city","siege","districts","rivalries","standings"].map(value=>({dataset:{workspaceLink:value},setAttribute(k,v){this[k]=v}}));
 const root={dataset:{},querySelectorAll:s=>s==="[data-workspace]"?panels:tabs};
 const sandbox=vm.createContext({el:()=>root});
 vm.runInContext(js.slice(js.indexOf("function workspaceGroup"),js.indexOf("function section(name")),sandbox);
 for(const tab of tabs){sandbox.applySnowfallWorkspace("cities",tab.dataset.workspaceLink);assert.equal(root.dataset.workspace,tab.dataset.workspaceLink);for(const panel of panels)assert.equal(panel.hidden,!panel.dataset.workspace.split(" ").includes(tab.dataset.workspaceLink));assert.equal(tabs.filter(t=>t["aria-pressed"]==="true").length,1);}
 assert.match(html,/id="cityDistrictCity"/);
 assert.match(html,/class="city-map-scroll"/);
});
test("historical requests reject invalid and mismatched snapshots",()=>{
 const valid={...run("fixture"),honorary_only:true};
 const matches=(board,day)=>run("territorySnapshotMatches("+JSON.stringify(board)+","+JSON.stringify(day)+")");
 assert.equal(matches(valid,"1"),true);
 assert.equal(matches(valid,"2"),false);
 assert.equal(matches(valid,"current"),false);
 assert.equal(matches({...valid,day:2},"current"),true);
 assert.equal(matches({...valid,day:8,current_day:8},"8"),false);
 assert.equal(matches({...valid,day:null,current_day:null},"current"),true);
 assert.equal(matches({...valid,honorary_only:false},"1"),false);
 assert.deepEqual(Array.from(run("territoryDayOptions(fixture)")),["current","1","2"]);
});
test("unchanged city markup does not replace focused controls or reload artwork",()=>{
 const node={dataset:{},writes:0,set innerHTML(v){this.writes++;this.html=v}};
 const sandbox=vm.createContext({node});
 vm.runInContext(js.slice(js.indexOf("function replaceCityMarkup"),js.indexOf("function territoryDayOptions")),sandbox);
 assert.equal(sandbox.replaceCityMarkup(node,"one"),true);
 assert.equal(sandbox.replaceCityMarkup(node,"one"),false);
 assert.equal(node.writes,1);
 assert.equal(sandbox.replaceCityMarkup(node,"two"),true);
 assert.equal(node.writes,2);
});

test("illustrated city wars release ships 37 assets and preserves vector map fallback",()=>{
 for(const name of ["national-map","navigation","war-room","loop","manhattan","motor-yard","liberty-square","neon-boulevard","sunset-district","north-frostline","midnight-crossing","icebound-exchange","winter-rail-yard","snowfall-boulevard","moonlit-docks","fortress-intact","fortress-light","fortress-heavy","fortress-critical","fortress-breached","rivalry-poster","championship","battle-report","frame-controlled","frame-rival","frame-neutral","frame-contested","icon-map","icon-city","icon-districts","icon-rivalries","icon-standings","icon-siege","effect-snowball","effect-impact","effect-ice","victory"])assert.ok(existsSync(path.join(root,"platform/static/adventure-art/city-wars",name+".webp")),name);
 assert.match(html,/snowfall-city-art-release/);
 assert.match(html,/id="cityNationalArt"/);
 assert.match(run('mapMarkup(fixture,"Chicago","Chicago",true)'),/cx="622" cy="193"/);
 assert.match(run('mapMarkup(fixture,"Chicago","Chicago",false)'),/cx="593" cy="210"/);
 assert.match(html,/id="siegePaintedSource"/);
});

test("c6 preserves real fallback icons and versioned assets",()=>{
 assert.match(html,/snowfall-city-art-release" content="2\.9\.10f8c6"/);
 assert.equal((html.match(/class="city-nav-art"/g)||[]).length,6);
 assert.equal((html.match(/class="city-nav-symbol"/g)||[]).length,6);
 assert.match(html,/app\.css\?v=[^"]+2910f8c6-2910f9-2910f9a-2910f9b-2910f9c-2910f9c1-2910f9d-2910f9e-2910f9f-2910f9f1-2910f9f2-2910f9g-2910f9g1-2910f9g2-2910f9g3-2911-2911a-2911a1-2911b1-2911b2-2911b3-2911b4-2911b5-2912-2912a-2912b-2912c-2912c1-2912c2-2912c3-2912c4-2912d-2912e-2912f-2912g-2913-2913a-2913b-2913c-2913c1-2913d-2913e-2913f-2913g-2914-2914a-2914b-2914c-2914d-2914d1-2914e-2914e1-300k-profiles"/);
 assert.match(html,/app\.js\?v=[^"]+2910f8c6-2910f9-2910f9a-2910f9b-2910f9c-2910f9c1-2910f9d-2910f9e-2910f9f-2910f9f1-2910f9f2-2910f9g-2910f9g1-2910f9g2-2910f9g3-2911-2911a-2911a1-2911b1-2911b2-2911b3-2911b4-2911b5-2912-2912a-2912b-2912c-2912c1-2912c2-2912c3-2912c4-2912d-2912e-2912f-2912g-2913-2913a-2913b-2913c-2913c1-2913d-2913e-2913f-2913g-2914-2914a-2914b-2914c-2914d-2914d1-2914e-2914e1-300k-profiles"/);
 assert.match(html,/data-vector-src="\/static\/city-wars-national-map\.svg/);
});
test("broken painted picture falls back without retrying on the next fortress refresh",()=>{
 const result=run(`(()=>{
  const source={dataset:{},value:"/fortress-intact.webp",getAttribute(){return this.value},removeAttribute(){this.value=null},setAttribute(k,v){this.value=v}};
  const img={closest:()=>({querySelector:()=>source})};
  const first=cityPictureFallback(img);
  cityPaintedSource(source,"/fortress-intact.webp");
  const skipped=source.value===null;
  cityPaintedSource(source,"/fortress-heavy.webp");
  return [first,skipped,source.value,source.dataset.failedSrc];
 })()`);
 assert.deepEqual(Array.from(result),[true,true,"/fortress-heavy.webp","/fortress-intact.webp"]);
 assert.equal(run('cityPictureFallback({closest:()=>null})'),false);
});
test("national map falls back once and nav icon status is based on actual image readiness",()=>{
 const result=run(`(()=>{
  const img={dataset:{painted:"true",vectorSrc:"/map.svg"},src:"/map.webp"};
  const a=cityMapFallback(img),b=cityMapFallback(img);
  const icon={dataset:{},complete:true,naturalWidth:0};cityNavArtReady(icon);const missing=icon.dataset.ready;
  icon.naturalWidth=192;cityNavArtReady(icon);
  return [a,b,img.src,img.dataset.painted,missing,icon.dataset.ready];
 })()`);
 assert.deepEqual(Array.from(result),[true,false,"/map.svg","false","false","true"]);
});

test("f9 classifies only confirmed fresh combat outcomes across all three modes",()=>{
 for(const kind of ["throw","boss","siege"]){
  const effect=(result,recovered=false)=>run("combatEffect("+JSON.stringify(kind)+","+JSON.stringify(result)+","+recovered+")");
  assert.equal(effect({hit:true}),"hit");
  assert.equal(effect({hit:false}),"miss");
  assert.equal(effect({hit:true,repeated:true}),"");
  assert.equal(effect({hit:true},true),"");
  assert.equal(effect({}),"");
  assert.equal(effect({hit:"true"}),"");
 }
 assert.equal(run('combatEffect("throw",{hit:true,critical:true})'),"critical");
 assert.equal(run('combatEffect("throw",{hit:true,knocked_out:true})'),"knockout");
 assert.equal(run('combatEffect("boss",{hit:true,final_blow:true})'),"breach");
 assert.equal(run('combatEffect("siege",{hit:true,echo:true,final_blow:true})'),"echo");
 assert.equal(run('combatEffect("boss",{hit:false,final_blow:true})'),"miss");
});
test("f9 shared controller cancels on navigation and never animates repeated or reduced-motion results",async()=>{
 const stage={dataset:{},offsetWidth:100};
 let motion=true,visible=true,timers=new Map(),id=0;
 const sandbox=vm.createContext({el:()=>stage,clearReportReplay(){},motionEnabled:()=>motion,document:{get hidden(){return !visible}},setTimeout:fn=>{timers.set(++id,fn);return id},clearTimeout:k=>timers.delete(k)});
 const code=js.slice(js.indexOf("function siegeEffect("),js.indexOf("// City artwork enhancement"));
 vm.runInContext(code,sandbox);
 vm.runInContext('combatStageVisible=()=>!document.hidden',sandbox);
 const invoke=(kind,result,recovered=false)=>sandbox.playCombatEffect(kind,result,recovered);
 assert.equal(await invoke("throw",{hit:true,repeated:true}),false);
 assert.equal(await invoke("boss",{hit:true},true),false);
 motion=false;assert.equal(await invoke("siege",{hit:true}),false);
 motion=true;visible=false;assert.equal(await invoke("throw",{hit:true}),false);
 visible=true;
 const hit=invoke("throw",{hit:true});assert.equal(stage.dataset.combatEffect,"hit");
 sandbox.clearCombatEffects();assert.equal(await hit,false);assert.equal(stage.dataset.combatEffect,undefined);assert.equal(timers.size,0);
 const miss=invoke("boss",{hit:false});assert.equal(stage.dataset.combatEffect,"miss");
 const [key,finish]=[...timers.entries()][0];timers.delete(key);finish();
 assert.equal(await miss,true);assert.equal(stage.dataset.combatEffect,undefined);
});
test("f9 all combat stages use the same decorative asset layer and motion rules",()=>{
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.equal((html.match(/class="combat-effects"/g)||[]).length,3);
 assert.match(html,/id="bossCombatStage"/);
 assert.match(html,/snowfall-combat-release" content="2\.9\.10f9"/);
 for(const n of ["snowball","impact","ice"])assert.match(css,new RegExp("city-wars/effect-"+n+"\\.webp"));
 assert.match(css,/data-combat-effect=miss/);
 assert.match(css,/prefers-reduced-motion:reduce[^\n]+combat-animation-stage/);
 assert.match(js,/await playCombatEffect\("throw",r,recovered,visuals\)/);
 assert.match(js,/await playCombatEffect\(kind,r,recovered\)/);
});

test("f9a battlefield uses verified own wardrobe, never another account or try-on items",()=>{
 assert.equal(run('alleyPlayerProfile(null,{registered:true,player_id:1},null)'),null);
 assert.equal(run('alleyPlayerProfile({player_id:2},{registered:true,player_id:1},null)'),null);
 assert.equal(run('alleyPlayerProfile({player_id:1},{registered:false,player_id:1},null)'),null);
 const profile=run('alleyPlayerProfile({player_id:"1"},{registered:true,player_id:1,mr_username:"SnowDude",city:"Chicago"},{unlocked:["goggles"],equipped:{gear:"goggles",frame:"gold_frame"}})');
 assert.equal(profile.name,"SnowDude");
 assert.equal(profile.layers.gear.key,"goggles");
 assert.equal(profile.layers.frame.key,null);
 assert.equal(run('alleyPlayerProfile({player_id:1},{registered:true,player_id:1},null).layers.portrait.key'),null);
});
test("f9a projectile geometry tracks rendered player ball and rival portrait on desktop and mobile",()=>{
 const geometry=(stage,ball,rival)=>run("alleyShotCoordinates("+[stage,ball,rival].map(JSON.stringify).join(",")+")");
 const rect=(left,top,width,height)=>({left,top,width,height});
 const a=geometry(rect(10,20,600,300),rect(190,190,30,30),rect(410,80,160,160));
 assert.equal(a.shotX,32.5);assert.ok(Math.abs(a.shotY-185/3)<.001);
 assert.ok(Math.abs(a.hitX-81.0666666667)<.001);
 assert.ok(Math.abs(a.hitY-41.3333333333)<.001);
 const b=geometry(rect(5,10,280,200),rect(80,120,20,20),rect(175,55,100,100));
 assert.ok(b.hitX>b.shotX);assert.ok(b.missX>b.hitX);assert.ok(b.missY<b.hitY);
 assert.equal(geometry(rect(0,0,0,0),rect(0,0,10,10),rect(0,0,10,10)),null);
});
test("f9a one shared battlefield keeps each existing profile/control id unique",()=>{
 assert.equal(run('COMBAT_STAGES.throw'),"alleyBattlefield");
 const start=html.indexOf('id="alleyBattlefield"'),end=html.indexOf('id="combatStatus"',start);
 assert.ok(start>=0&&end>start);
 const field=html.slice(start,end);
 for(const id of ["alleyPlayerAppearance","alleyPlayerPortraitWell","alleyPlayerBanner","alleyPlayerGear","alleyPlayerTrail","alleyPlayerFrame","alleyPlayerSnowball","rivalAppearance","rivalPortraitWell"])assert.equal((field.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.ok(field.indexOf('id="alleyPlayerAppearance"')<field.indexOf('id="rivalAppearance"'));
 assert.equal((field.match(/class="combat-effects"/g)||[]).length,1);
 for(const id of ["targetSelect","throwStyle","throwButton","readyButton","findTargets","combatOutcome"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/alley-rival-recoil/);
 assert.match(css,/data-combat-effect\]:not\(\[data-combat-effect=miss\]\) #rivalPortraitWell/);
 assert.match(css,/prefers-reduced-motion:reduce[^\n]+#alleyBattlefield #rivalPortraitWell/);
});

test("f9b visual plans use four styles, validated trails and distinct flight timings without changing raid defaults",()=>{
 const plan=(kind,effect,options)=>run("combatVisualPlan("+[kind,effect,options].map(JSON.stringify).join(",")+")");
 const styles=["quick","standard","power","golden"];
 const hits=styles.map(style=>plan("throw","hit",{style,trail:"snow_trail"}));
 assert.deepEqual(hits.map(p=>p.flightMs),[280,450,660,520]);
 assert.deepEqual(hits.map(p=>p.arc),[3,15,25,19]);
 assert.ok(hits.every(p=>p.trail==="snow_trail"&&p.duration>p.flightMs));
 assert.equal(plan("throw","miss",{style:"power"}).impactMs,0);
 assert.equal(plan("throw","critical",{style:"golden"}).impactMs,750);
 assert.equal(plan("throw","knockout",{style:"power"}).impactMs,850);
 assert.equal(plan("throw","hit",{style:"invalid",trail:"unknown"}).style,"standard");
 assert.equal(plan("throw","hit",{style:"invalid",trail:"unknown"}).trail,"none");
 assert.equal(plan("boss","hit",{style:"golden",trail:"candy_trail"}).style,"standard");
 assert.equal(plan("siege","breach",{}).duration,1550);
});
test("f9b trail is only drawn from the current player's owned equipped wardrobe",()=>{
 const trail=(session,me,shop)=>run("equippedCombatTrail("+[session,me,shop].map(JSON.stringify).join(",")+")");
 const me={registered:true,player_id:1},wardrobe={unlocked:["snow_trail"],equipped:{trail:"snow_trail"}};
 assert.equal(trail({player_id:"1"},me,wardrobe),"snow_trail");
 assert.equal(trail({player_id:2},me,wardrobe),null);
 assert.equal(trail({player_id:1},me,{unlocked:[],equipped:{trail:"candy_trail"}}),null);
 assert.equal(trail({player_id:1},me,{unlocked:["candy_trail"],equipped:{trail:"candy_trail"}}),"candy_trail");
});
test("f9b visual state and optional sound are cleared on cancel; no sound or effects on recovery",async()=>{
 const properties=new Map(),stage={dataset:{},offsetWidth:1,style:{setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k)}};
 let id=0,sounds=[],timers=new Map();
 const sandbox=vm.createContext({el:()=>stage,motionEnabled:()=>true,document:{hidden:false},setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:k=>timers.delete(k)});
 vm.runInContext(js.slice(js.indexOf("function siegeEffect("),js.indexOf("// City artwork enhancement")),sandbox);
 vm.runInContext('combatStageVisible=()=>true',sandbox);
 const opts={style:"golden",trail:"candy_trail",sound:e=>sounds.push(e)};
 assert.equal(await sandbox.playCombatEffect("throw",{hit:true},true,opts),false);
 assert.equal(timers.size,0);
 const active=sandbox.playCombatEffect("throw",{hit:true,critical:true},false,opts);
 assert.equal(stage.dataset.throwStyle,"golden");assert.equal(stage.dataset.throwTrail,"candy_trail");
 assert.equal(properties.get("--combat-flight"),"520ms");assert.equal(timers.size,2);
 sandbox.clearCombatEffect("throw");assert.equal(await active,false);assert.equal(timers.size,0);assert.equal(properties.size,0);assert.equal(stage.dataset.throwStyle,undefined);assert.deepEqual(sounds,[]);
 const next=sandbox.playCombatEffect("throw",{hit:false},false,opts);
 const sound=[...timers.entries()].find(([,t])=>t.ms===650);timers.delete(sound[0]);sound[1].fn();
 assert.deepEqual(sounds,["miss"]);
 const finish=[...timers.entries()][0];timers.delete(finish[0]);finish[1].fn();
 assert.equal(await next,true);assert.equal(properties.size,0);assert.equal(stage.dataset.throwTrail,undefined);
});
test("f9b assets and accessibility remain present, outcome labels reflect confirmed result",()=>{
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 for(const style of ["quick","power","golden"])assert.ok(css.includes("data-throw-style="+style));
 for(const trail of ["snow_trail","candy_trail"]){assert.ok(css.includes("data-throw-trail="+trail));assert.ok(existsSync(path.join(root,"graphics/art/v290/cosmetics/trails",trail+".png")));}
 assert.match(html,/snowfall-throw-release" content="2\.9\.10f9b"/);
 assert.match(html,/id="combatSoundToggle" aria-pressed="false"/);
 assert.match(html,/class="combat-critical-stamp"/);assert.match(html,/class="combat-knockout-stamp"/);
 assert.equal(run('throwOutcomeLabel({hit:true,knocked_out:true})'),"Rival knocked out!");
 assert.equal(run('throwOutcomeLabel({hit:true,critical:true})'),"Critical hit!");
 assert.equal(run('throwOutcomeLabel({hit:false,critical:true})'),"Snowball missed");
 assert.equal(run('throwOutcomeLabel({hit:true,repeated:true})'),"Previously recorded throw");
});

test("f9c rival filters preserve server order and next selection wraps only within filtered targets",()=>{
 const targets=[{player_id:"1",mr_username:"SnowDude",city:"Chicago"},{player_id:"2",mr_username:"SnowCat",city:"Detroit"},{player_id:"3",mr_username:"Frost",city:"Chicago"}];
 const filter=(q,city)=>run("filterRivals("+[targets,q,city].map(JSON.stringify).join(",")+")");
 assert.deepEqual(Array.from(filter(" SNOW ","all"),t=>t.player_id),["1","2"]);
 assert.deepEqual(Array.from(filter("snow","Chicago"),t=>t.player_id),["1"]);
 assert.equal(filter("missing","all").length,0);
 assert.deepEqual(Array.from(filter("","invalid"),t=>t.player_id),["1","2","3"]);
 const next=(list,current)=>run("nextRivalId("+[list,current].map(JSON.stringify).join(",")+")");
 assert.equal(next(filter("","Chicago"),"1"),"3");
 assert.equal(next(filter("","Chicago"),"3"),"1");
 assert.equal(next(filter("","Chicago"),"2"),"1");
 assert.equal(next([],"1"),"");
});
test("f9c illustrated rival cards escape text and use only whitelisted portrait art",()=>{
 const card=run('rivalCardMarkup({player_id:"7",mr_username:"<img onerror=x>",city:"Chicago",hits_remaining:2,warmth:92,appearance:{portrait:"https://outside.test/x"}},"7",true)');
 assert.match(card,/&lt;img onerror=x&gt;/);
 assert.doesNotMatch(card,/https:\/\/outside/);
 assert.match(card,/recruit_m.webp/);assert.match(card,/92 warmth/);assert.match(card,/2 scoring hits left/);
 assert.match(card,/aria-pressed='true' disabled/);
 const equipped=run('rivalCardMarkup({player_id:"8",mr_username:"Frost",hits_remaining:0,warmth:0,appearance:{portrait:"frost_spectre"}},"7",false)');
 assert.match(equipped,/frost_spectre_m.webp/);assert.match(equipped,/0 warmth/);assert.match(equipped,/0 scoring hits left/);
});
test("f9c cooldown countdown and attack status respect shared freshness, blockers and recovery",()=>{
 const timer=run('alleyCountdown({registered:true,timers:{throw:"2026-12-05T03:00:09Z",snowball:"2026-12-05T03:01:05Z"}},{phase:"live"},Date.parse("2026-12-05T03:00:00Z"),true)');
 assert.equal(timer.cooldown,9);assert.equal(timer.regen,65);assert.equal(timer.knockout,0);
 assert.equal(run('alleyCountdown({registered:true},{phase:"paused"},0,true).cooldown'),null);
 assert.equal(run('alleyCountdown({registered:true},{phase:"live"},0,false).cooldown'),null);
 assert.equal(run('exactCombatTime(65)'),"01:05");
 assert.equal(run('exactCombatTime(3661)'),"1h 01:01");
 assert.equal(run('alleyAttackControls({reason:"Throw cooldown",pending:false,selected:{}}).portraitEnabled'),false);
 assert.equal(run('alleyAttackControls({reason:"",pending:true,selected:null}).retryEnabled'),true);
 assert.equal(run('alleyAttackControls({reason:"",pending:true,selected:{}}).portraitEnabled'),false);
 assert.equal(run('alleyAttackControls({reason:"",pending:false,selected:{}}).portraitEnabled'),true);
});
test("f9c directory, recovery lock, resources and mobile controls preserve native combat inputs",()=>{
 for(const id of ["rivalSearch","rivalCityFilter","rivalCards","rivalClear","nextRival","alleyCooldown","alleyRegen","alleyGoldenCount","rivalPortraitWell","targetSelect","throwStyle","throwButton"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/snowfall-rival-release" content="2\.9\.10f9c"/);
 assert.match(js,/rivalSelectionLocked\(pending\)\|\|!S.targets.some/);
 assert.match(js,/!recovering&&\(!S.targetsReady\|\|!S.targets.some/);
 assert.match(js,/replaceCityMarkup\(root,visible.map/);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/\.rival-card\[aria-pressed=true\]/);
 assert.match(css,/#page-combat #throwButton\{grid-column:1\/-1/);
});

test("f9c1 portrait is the native accessible attack button; retry is the only separate throw control",()=>{
 assert.match(html,/<button type="button" id="rivalPortraitWell"[^>]*disabled>/);
 assert.match(html,/<button[^>]*class="button button-gold hidden"[^>]*id="throwButton"[^>]*disabled/);
 assert.match(html,/id="targetSelect" class="hidden" hidden/);
 assert.match(js,/el\("throwButton"\).onclick=submitAlleyThrow/);
 assert.match(js,/el\("rivalPortraitWell"\).onclick=\(\)=>\{if\(!el\("rivalPortraitWell"\).disabled\)submitAlleyThrow\(\)\}/);
 assert.match(js,/if\(S.busy\|\|S.privatePending\|\|!registered\(\)\)return/);
 assert.match(js,/const block=currentPlayBlock\("throw",body\);if\(block\)return/);
 assert.equal(run('alleyAttackControls({reason:"",pending:false,selected:{}}).message'),"");
 assert.equal(run('alleyAttackControls({reason:"",pending:false,selected:null}).portraitEnabled'),false);
 assert.equal(run('alleyAttackControls({reason:"Updating",pending:true,selected:{}}).retryEnabled'),false);
});
test("f9c1 global status order and freshness are independent of rival directory; duplicated panels removed",()=>{
 const status=html.slice(html.indexOf('id="playStatus"'),html.indexOf('</div>',html.indexOf('id="playStatus"')));
 const ids=["playAmmo","alleyCooldown","alleyRegen","alleyGoldenCount","playWarmth"];
 assert.ok(ids.every(id=>status.includes('id="'+id+'"')));
 for(let i=1;i<ids.length;i++)assert.ok(status.indexOf('id="'+ids[i]+'"')>status.indexOf('id="'+ids[i-1]+'"'));
 const page=html.slice(html.indexOf('id="page-combat"'),html.indexOf('id="page-boss"'));
 for(const text of ['class="alley-intelligence"','id="alleyAmmoMeter"','id="targetDetail"','id="throwStyleHint"','class="alley-resource-strip"','Choose a rival and throw. Standard is a balanced shot; the game handles the rules.'])assert.ok(!page.includes(text),text);
 const clock=run('globalCombatStatus({player_id:"1"},{registered:true,player_id:1,phase:"live",resources:{snowballs:6}},{registered:true,caps:{snowballs:12},timers:{throw:"2026-12-05T03:00:09Z",snowball:"2026-12-05T03:01:05Z"}},{inventory:{golden:2}},Date.parse("2026-12-05T03:00:00Z"),true)');
 assert.equal(clock.cooldown,"00:09");assert.equal(clock.regen,"01:05");assert.equal(clock.golden,"2");
 assert.equal(run('globalCombatStatus({player_id:"2"},{registered:true,player_id:1},null,{inventory:{golden:2}},0,true).golden'),"—");
});

test("f9d health milestones are derived from shared HP, not local actions",()=>{
 const health=run('raidHealthView({state:"wounded",hp:75,max_hp:150})');
 assert.equal(health.percent,50);assert.deepEqual(Array.from(health.milestones),[25,50]);
 assert.deepEqual(Array.from(run('raidHealthView({state:"defeated",hp:0,max_hp:150}).milestones')),[25,50,75,100]);
 assert.equal(run('raidHealthView({state:"disabled",hp:0,max_hp:150}).known'),false);
 assert.equal(run('raidHealthView({state:"healthy",hp:null,max_hp:150}).known'),false);
});
test("f9d personal contribution uses current account, day and authoritative records",()=>{
 const args=[{player_id:"1"},{player_id:1,registered:true,day:2},{day:2,boss_attempts:2,boss_points:13},{registered:true,records:{boss_damage:34}},{boss_limit:6},true];
 const view=(a)=>run("raidContribution("+a.map(JSON.stringify).join(",")+")");
 let v=view(args);assert.equal(v.remaining,4);assert.equal(v.points,13);assert.equal(v.damage,34);
 v=view([args[0],args[1],{...args[2],day:1},...args.slice(3)]);assert.equal(v.remaining,null);assert.equal(v.points,null);
 v=view([{player_id:"2"},...args.slice(1)]);assert.equal(v.damage,null);assert.equal(v.points,null);
 v=view([...args.slice(0,5),false]);assert.equal(v.damage,null);assert.equal(v.remaining,null);
});
test("f9d damage numbers are confirmed, echo-labelled, and no replay effects",()=>{
 assert.equal(run('bossImpactLabel({hit:true,damage:14})'),"−14 HP");
 assert.equal(run('bossImpactLabel({hit:true,damage:7,echo:true})'),"−7 ECHO");
 assert.equal(run('bossImpactLabel({hit:false,damage:14})'),"MISS");
 assert.equal(run('bossImpactLabel({hit:true,damage:14,repeated:true})'),"");
 assert.equal(run('bossImpactLabel({hit:true,damage:null})'),"HIT");
 assert.equal(run('bossImpactLabel({damage:14})'),"");
});
test("f9d public refresh cannot override attack restrictions or exact recovery",()=>{
 assert.equal(run('raidActionBlock("Throw cooldown",{state:"healthy"},false,false)'),"Throw cooldown");
 assert.equal(run('raidActionBlock("",{state:"healthy"},true,false)'),"Refresh to load the shared raid.");
 assert.equal(run('raidActionBlock("",{state:"waiting"},false,false)'),"The Snow Don has not spawned.");
 assert.equal(run('raidActionBlock("",{state:"disabled"},true,true)'),"");
 assert.equal(run('raidActionBlock("",{state:"defeated",season_phase:"live"},false,false)'),"");
 assert.equal(run('raidActionBlock("",{state:"healthy",season_phase:"paused"},false,false)'),"Event paused.");
});
test("f9d new raid scene keeps original art, shared layer and accessible controls",()=>{
 for(const id of ["bossCombatStage","bossPortrait","bossHpBar","bossMilestones","bossNextMilestone","raidPersonalDamage","raidPersonalPoints","raidPersonalAttempts","raidQuota","bossButton","bossRecap"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/snowfall-raid-release" content="2\.9\.10f9d"/);
 assert.match(html,/src="\/art\/boss\/snow_don_100.png"/);
 assert.match(html,/class="boss-floating-damage"/);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/boss-hit-recoil .46s var\(--combat-flight\)/);
 assert.match(css,/prefers-reduced-motion:reduce[^\n]+boss-floating-damage/);
 assert.match(js,/setBossPortrait\(portrait,portraitPath,tier\)/);
});

test("f9e victory report requires matching confirmed daily defeat; stale and reset reports are rejected",()=>{
 const raid={state:"defeated",day:4,hp:0,max_hp:150},report={day:4,enabled:true,defeated:true,remaining_hp:0,max_hp:150,final_hitter:"SnowDude"};
 const check=(r,p,s=false)=>run("verifiedRaidVictory("+[r,p,s].map(JSON.stringify).join(",")+")");
 assert.equal(check(raid,report).final_hitter,"SnowDude");
 assert.equal(check({...raid,day:5},report),null);
 assert.equal(check({...raid,state:"healthy",hp:150},report),null);
 assert.equal(check(raid,{...report,defeated:false}),null);
 assert.equal(check(raid,{...report,max_hp:200}),null);
 assert.equal(check(raid,report,true),null);
});
test("f9e contribution summary selects canonical account and excludes invented damage",()=>{
 const raid={state:"defeated",day:4,hp:0,max_hp:150},report={day:4,enabled:true,defeated:true,remaining_hp:0,max_hp:150,final_hitter:"<SnowDude>",shared_damage:150,hit_count:10,contributors:2,members:[{user_id:"9007199254740993",shared_damage:30,shared_hits:2,echo_attacks:4}]};
 const view=(session,stale=false)=>run("victorySummary("+[raid,report,session,stale].map(JSON.stringify).join(",")+")");
 assert.equal(view({player_id:"9007199254740993"}).personalDamage,30);
 assert.equal(view({player_id:"9007199254740993"}).personalEchoes,4);
 assert.equal(view({player_id:"9007199254740992"}).personalDamage,0);
 assert.equal(view(null).personalDamage,null);
 assert.equal(view(null).finalHitter,"<SnowDude>");
 assert.equal(view(null,true).finalHitter,null);
 assert.equal(view(null,true).damage,null);
});
test("f9e final sequence only for fresh real final hits, not echoes, misses or recovered actions",()=>{
 assert.equal(run('combatEffect("boss",{hit:true,final_blow:true,echo:false})'),"breach");
 assert.equal(run('combatEffect("boss",{hit:true,final_blow:true,echo:true})'),"echo");
 assert.equal(run('combatEffect("boss",{hit:false,final_blow:true})'),"miss");
 assert.equal(run('combatEffect("boss",{hit:true,final_blow:true,repeated:true})'),"");
 assert.equal(run('combatEffect("boss",{hit:true,final_blow:true},true)'),"");
 assert.equal(run('combatVisualPlan("boss","breach").duration'),1950);
 assert.equal(run('combatVisualPlan("siege","breach").duration'),1550);
});
test("f9e victory uses original art, read-only raid report, text-safe winner and reduced motion",()=>{
 for(const id of ["raidFinalHitter","victoryDamage","victoryHits","victoryContributors","victoryPersonalDamage","victoryPersonalHits","victoryPersonalEchoes","raidAftermathWaiting"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/snowfall-victory-release" content="2\.9\.10f9e"/);
 assert.match(html,/class="boss-victory-cinematic"><img src="\/art\/v290\/boss\/victory_screen.webp"/);
 assert.match(js,/get\("\/v1\/game\/raid\?day="\+raid.day\)/);
 assert.match(js,/txt\("raidFinalHitter",v.finalHitter/);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/data-combat-effect=breach\] .boss-victory-cinematic/);
 assert.match(css,/prefers-reduced-motion:reduce[^\n]+boss-victory-cinematic/);
});

test("f9f report only renders records owned by the current registered character",()=>{
 assert.equal(run('confirmedReport({player_id:"1"},{registered:true,player_id:"1"},{registered:true,player_id:"1",recent:[]}).player_id'),"1");
 assert.equal(run('confirmedReport({player_id:"1"},{registered:true,player_id:"1"},{registered:true,player_id:"2",recent:[]})'),null);
 assert.equal(run('confirmedReport(null,null,{registered:true,player_id:"1",recent:[]})'),null);
});
test("f9f recorded encounter cards escape opponent text and distinguish echo and final hits",()=>{
 const card=run('reportEncounterMarkup({kind:"throw",day:1,opponent:"<img onerror=x>",style:"golden",hit:true,critical:true,warmth_damage:8,armour_damage:3,points:10,golden_spent:1},0)');
 assert.match(card,/&lt;img onerror=x&gt;/);assert.match(card,/Critical hit/);assert.match(card,/Warmth 8 · Armour 3/);assert.match(card,/1 golden snowball/);
 assert.equal(run('reportEncounterLabel({kind:"boss",hit:true,echo:true,final_blow:true})'),"Frozen echo hit");
 assert.equal(run('reportEncounterLabel({kind:"boss",hit:false,final_blow:true})'),"Miss");
});
test("f9f replay is isolated from all game mutation endpoints and has a reduced-motion fallback",()=>{
 const replay=js.slice(js.indexOf("function replayReportEncounter("),js.indexOf("function showCombatReport("));
 assert.doesNotMatch(replay,/\b(?:post|act|playCombatEffect|fetch|get)\s*\(/);
 assert.match(replay,/motionEnabled\(\)/);assert.match(replay,/confirmedReport/);
 assert.match(html,/snowfall-report-release" content="2\.9\.10f9f"/);
 for(const id of ["combatReport","combatDailyStats","combatReportList","combatReplayStage","combatReplayClose"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
});

test("f9f1 Snow Don submenus use existing workspace navigation and battle default",()=>{
 for(const sub of ["battle","reports","aftermath"]){
  assert.equal(run('snowfallViewRoute("boss/'+sub+'").sub'),sub);
  assert.match(html,new RegExp('data-nav="boss/'+sub+'" data-workspace-link="'+sub+'"'));
 }
 assert.equal(run('snowfallViewRoute("boss").sub'),"battle");
 assert.equal(run('snowfallViewRoute("boss/invalid").sub'),"battle");
 const panels=["battle","reports","aftermath"].map(v=>({dataset:{workspace:v},hidden:false}));
 const tabs=panels.map(p=>({dataset:{workspaceLink:p.dataset.workspace},setAttribute(k,v){this[k]=v}}));
 const root={dataset:{},querySelectorAll:s=>s==="[data-workspace]"?panels:tabs};
 const sandbox=vm.createContext({el:()=>root});
 vm.runInContext(js.slice(js.indexOf("function workspaceGroup"),js.indexOf("function section(name")),sandbox);
 for(const tab of tabs){sandbox.applySnowfallWorkspace("boss",tab.dataset.workspaceLink);assert.equal(panels.filter(p=>!p.hidden).length,1);assert.equal(panels.find(p=>!p.hidden).dataset.workspace,tab.dataset.workspaceLink);assert.equal(tabs.filter(t=>t["aria-pressed"]==="true").length,1);}
});
test("f9f1 battle art removes overlays and cooldown numbers are not duplicated",()=>{
 const boss=html.slice(html.indexOf('id="page-boss"'),html.indexOf('id="page-shop"'));
 for(const obsolete of ["bossBattleMode","bossBattleCaption","bossTierLabel","Winter raid battlefield","artwork tier"])assert.ok(!boss.includes(obsolete),obsolete);
 const battle=boss.slice(boss.indexOf('class="boss-battle-workspace"'),boss.indexOf('class="boss-reports-workspace"'));
 assert.match(battle,/id="bossPortrait"/);assert.match(battle,/id="bossHpBar"/);assert.match(battle,/id="bossButton"/);
 for(const id of ["raidPersonalDamage","raidHits","bossMilestones","raidFinalHitter","bossRecap"])assert.ok(!battle.includes('id="'+id+'"'),id);
 assert.equal(run('raidStatusPresentation("Throw cooldown · 20s.",false).message'),"");
 assert.equal(run('raidStatusPresentation("Out of snowballs · next in 3 min.",false).message'),"Out of snowballs.");
 assert.equal(run('raidStatusPresentation("Daily attack limit reached.",false).message'),"Daily attack limit reached.");
 assert.match(js,/kind==="boss"&&page.dataset.workspace&&page.dataset.workspace!=="battle"/);
 assert.match(js,/name!=="boss"\|\|view.sub!=="battle"/);
});

test("f9f2 selects every portrait directly from HP, ignoring inconsistent supplied art",()=>{
 for(let tier=100;tier>=10;tier-=10){
  const result=run("bossPortraitSelection("+JSON.stringify({state:"healthy",hp:tier*1.5,max_hp:150,tier:100,portrait:"/art/boss/snow_don_100.png"})+")");
  assert.equal(result.tier,tier);assert.equal(result.path,"/art/boss/snow_don_"+tier+".png");
  assert.ok(existsSync(path.join(root,"graphics",result.path.slice(1))),result.path);
 }
 const defeat=run('bossPortraitSelection({state:"defeated",hp:0,max_hp:150,tier:100})');
 assert.equal(defeat.tier,0);assert.ok(existsSync(path.join(root,"graphics",defeat.path.slice(1))));
 assert.equal(run('bossPortraitSelection({state:"disabled",hp:0,max_hp:150}).tier'),null);
 assert.equal(run('bossPortraitSelection({state:"waiting"}).tier'),null);
 assert.equal(run('bossPortraitSelection({state:"healthy",hp:149,max_hp:150}).tier'),100);
});
test("f9f2 confirmed attack portrait update respects current day, concurrency and recovery",()=>{
 const raid={state:"wounded",day:3,hp:75,max_hp:150},hit={kind:"boss",day:3,hit:true,hp_after:60,max_hp:150,echo:false};
 const select=(r,h,d=3)=>run("confirmedBossPortrait("+[r,h,d].map(JSON.stringify).join(",")+")");
 assert.equal(select(raid,hit).tier,40);
 assert.equal(select({...raid,hp:45},hit).tier,30);
 assert.equal(select(raid,{...hit,hit:false}),null);
 assert.equal(select(raid,{...hit,echo:true}),null);
 assert.equal(select(raid,{...hit,repeated:true}),null);
 assert.equal(select(raid,{...hit,day:2}),null);
 assert.equal(select(raid,{...hit,max_hp:200}),null);
});
test("f9f2 boss portrait native attack shares guarded handler and starts disabled",()=>{
 assert.match(html,/<button type="button" id="bossAttackPortrait"[^>]*disabled><img id="bossPortrait"/);
 assert.match(js,/el\(kind==="boss"\?"bossButton":"siegeButton"\).onclick=submitEncounter/);
 assert.match(js,/el\("bossAttackPortrait"\).onclick=\(\)=>\{if\(!el\("bossAttackPortrait"\).disabled\)submitEncounter\(\)\}/);
 assert.match(js,/target.disabled=!!reason\|\|pending/);
 assert.match(html,/snowfall-boss-portrait-release" content="2\.9\.10f9f2"/);
});

test("f9g fresh raid guard rejects the previous event day, but allows exact recovery",()=>{
 assert.equal(run('raidActionBlock("",{state:"healthy",day:3},false,false,4)'),"Refresh to load the shared raid.");
 assert.equal(run('raidActionBlock("",{state:"healthy",day:3},true,true,4)'),"");
 assert.equal(run('raidActionBlock("",{state:"healthy",day:4},false,false,4)'),"");
 assert.equal(run('raidActionBlock("Updating your game…",{state:"healthy",day:4},false,true,4)'),"Updating your game…");
});
test("f9g confirmed boss damage survives failed refresh and never crosses day or max HP",()=>{
 const raid={state:"wounded",day:3,hp:75,max_hp:150},floor={day:3,max_hp:150,hp:60};
 const view=(r,f)=>run("raidDisplaySnapshot("+[r,f].map(JSON.stringify).join(",")+")");
 assert.equal(view(raid,floor).hp,60);
 assert.equal(view({...raid,hp:45},floor).hp,45);
 assert.equal(view({...raid,day:4,hp:150},floor).hp,150);
 assert.equal(view({...raid,max_hp:200,hp:200},floor).hp,200);
 assert.equal(view({...raid,hp:150},null).hp,150);
 assert.match(js,/\+\+S.bossRequest;S.bossPending=false;S.bossStale=true/);
 assert.match(js,/S.raid=raid;S.confirmedRaidHp=null;S.bossStale=false/);
});
test("f9g reports do not render stale private data and replays close with their view",()=>{
 assert.match(js,/const report=S.privateFresh\?confirmedReport/);
 assert.match(js,/if\(replaceCityMarkup\(list,[^\n]+\)\)clearReportReplay\(\)/);
 assert.match(js,/!el\("combatReport"\)\?\.open/);
 assert.match(js,/el\("combatReport"\).addEventListener\("toggle"/);
 assert.equal((html.match(/data-combat-report-link/g)||[]).length,2);
 assert.match(js,/b.hasAttribute\("data-combat-report-link"\)/);
 assert.match(js,/bossBlocked:bossBlock,throwBlocked:throwBlock/);
 assert.match(js,/targets:S.targetsReady\?S.targets.length:0/);
 assert.match(js,/bossBlock=currentRaidBlock\(\)/);
 assert.match(html,/snowfall-combat-acceptance-release" content="2\.9\.10f9g"/);
});

test("f9g1 Discord and private accounts can play, legacy gate remains opt-in",()=>{
 assert.equal(run('hasPlayIdentity({links:[{provider:"discord"}]},{staging:true,standalone_login:true})'),true);
 assert.equal(run('hasPlayIdentity({links:[],web_access:true},{staging:true,standalone_login:true})'),true);
 assert.equal(run('hasPlayIdentity({links:[{provider:"discord"}]},{staging:true})'),false);
 assert.equal(run('hasPlayIdentity({links:[]},{staging:true,standalone_login:true})'),false);
 assert.equal(run('hasPlayIdentity(null,{staging:true,standalone_login:true})'),false);
});
test("f9g1 guest gate starts closed and invitation links use only a strict fragment",()=>{
 assert.match(html,/<body data-authenticated="false">/);assert.match(html,/<main id="mainContent" inert>/);
 assert.match(html,/id="guestWelcome"/);assert.match(html,/id="underworldLogin" class="hidden" hidden/);
 assert.equal(run('invitationFromHash("#invite=sf-invite-"+"a".repeat(64))'),"sf-invite-"+"a".repeat(64));
 assert.equal(run('invitationFromHash("#invite=attacker")'),"");
 assert.equal(run('invitationFromHash("#play-staff")'),"");
 assert.match(js,/history.replaceState\(null,"",location.pathname\+location.search\);authModal\(\);preparePrivateInvitation/);
 assert.match(js,/if\(S.config\?\.standalone_login&&!S.session\)\{showEntryGate\(\);return;\}/);
});

test("f9g2 dedicated welcome artwork is packaged, landscape and guest-only",()=>{
 const welcome=html.slice(html.indexOf('<section id="guestWelcome"'),html.indexOf('<main id="mainContent"'));
 assert.match(html,/snowfall-welcome-artwork-release" content="2\.9\.10f9g2"/);
 assert.match(welcome,/src="\/static\/snowfall-welcome-f9g2\.webp" alt="" width="1672" height="941"/);
 assert.ok(!welcome.includes("/art/v290/boss/phase_ice.webp"));
 assert.equal((html.match(/snowfall-welcome-f9g2\.webp/g)||[]).length,1);
 const art=readFileSync(path.join(root,"platform/static/snowfall-welcome-f9g2.webp"));
 assert.equal(art.toString("ascii",0,4),"RIFF");
 assert.equal(art.toString("ascii",8,12),"WEBP");
 assert.equal(art.length,221868);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/body\[data-authenticated="true"\] #guestWelcome/);
 assert.match(css,/\.guest-welcome>\.guest-welcome-art\{position:absolute/);
 assert.match(css,/@media\(max-width:720px\)[^\n]+object-fit:contain/);
 assert.match(html,/<body data-authenticated="false">/);
 assert.match(html,/<main id="mainContent" inert>/);
});

test("f9g3 golden snowball uses the new transparent resource artwork in the existing status item",()=>{
 const status=html.slice(html.indexOf('id="playStatus"'),html.indexOf('</div>',html.indexOf('id="playStatus"')));
 assert.match(html,/snowfall-golden-status-release" content="2\.9\.10f9g3"/);
 assert.match(status,/<span class="play-combat-stat play-golden-stat"><img id="playGoldenArt" class="status-inline-icon" src="\/static\/snowfall-golden-f9g3\.webp" alt="" width="256" height="256"><span>Golden snowballs<\/span><b id="alleyGoldenCount">—<\/b>/);
 assert.equal((html.match(/id="playGoldenArt"/g)||[]).length,1);
 assert.equal((html.match(/id="alleyGoldenCount"/g)||[]).length,1);
 assert.ok(status.indexOf('id="alleyRegen"')<status.indexOf('id="playGoldenArt"'));
 assert.ok(status.indexOf('id="alleyGoldenCount"')<status.indexOf('id="playWarmth"'));
 const art=readFileSync(path.join(root,"platform/static/snowfall-golden-f9g3.webp"));
 assert.equal(art.toString("ascii",0,4),"RIFF");
 assert.equal(art.toString("ascii",8,12),"WEBP");
 assert.equal(art.length,21010);
 assert.equal(art.toString("ascii",12,16),"VP8X");
 assert.ok(art[20]&0x10,"WebP alpha flag");
 assert.equal(art.readUIntLE(24,3)+1,256);
 assert.equal(art.readUIntLE(27,3)+1,256);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 assert.match(css,/#playGoldenArt\{width:24px;height:24px;object-fit:contain;flex:none\}/);
 assert.match(css,/@media\(max-width:640px\)\{\.status-art-bar #playGoldenArt\{width:20px;height:20px\}/);
 assert.match(js,/txt\("alleyGoldenCount",state.golden\)/);
});
test("f9g3 artwork does not change authoritative golden inventory or unknown state",()=>{
 const status=(inventory)=>run('globalCombatStatus({player_id:"1"},{registered:true,player_id:1},null,'+JSON.stringify(inventory)+',0,true).golden');
 assert.equal(status({inventory:{golden:0}}),"0");
 assert.equal(status({inventory:{golden:7}}),"7");
 assert.equal(status(null),"—");
 assert.equal(run('globalCombatStatus(null,null,null,{inventory:{golden:7}},0,true).golden'),"—");
});


test("v2.9.14 journey routes use the canonical activity snapshot and never expose stale progress",()=>{
 const sample={player_id:101,day:3,phase:"live",daily_gift:"Ready",bonus_gift:"Opened",quests:[{progress:2,target:2,claimed:false}],case:{solved:false},encounter:{completed:false},adventure:{scene:{title:"<Winter Market>"},npcs:{quests:[{status:"ready"}],rumours:[{found:true}]},casebook:{progress:{collectibles:{done:4,total:39}}}}};
 const model=run("winterJourney("+JSON.stringify(sample)+")");
 assert.equal(model.suggested.route,"home/assignments");
 assert.equal(model.routes.length,13);
 assert.equal(new Set(model.routes.map(r=>r.route)).size,13);
 for(const r of model.routes)assert.equal(run("snowfallViewRoute("+JSON.stringify(r.route)+").route"),r.route);
 const markup=run("renderWinterJourney("+JSON.stringify(sample)+",true)");
 assert.match(markup,/Day 3 of 7 · Live/);
 assert.match(markup,/&lt;Winter Market&gt;/);
 assert.doesNotMatch(markup,/<Winter Market>/);
 assert.match(markup,/4 \/ 39 earned/);
 assert.match(markup,/1 favours ready to return/);
 assert.doesNotMatch(run("renderWinterJourney("+JSON.stringify(sample)+",false)"),/Winter Market|4 \/ 39|data-journey-route/);
 assert.equal(run("winterJourney("+JSON.stringify({...sample,phase:"paused"})+").suggested.route"),"activities/casebook");
 assert.equal(run("winterJourney("+JSON.stringify({...sample,daily_gift:"Opened",quests:[]})+").suggested.route"),"activities/explore");
 assert.doesNotMatch(run("renderWinterJourney(null,true)"),/data-journey-route/);
 assert.equal(run('snowfallViewRoute("home/journey").sub'),"journey");
 assert.match(html,/id="winterJourney" data-workspace="journey"/);
 assert.match(html,/data-nav="home\/journey"/);
 assert.match(html,/snowfall-final-experience-release" content="2\.9\.14"/);
});


test("v2.9.14a optional guide uses bounded steps, reversible preferences and real routes",()=>{
 assert.equal(run("WINTER_GUIDE.length"),8);
 for(const r of run("WINTER_GUIDE.map(s=>s.route)"))assert.equal(run("snowfallViewRoute("+JSON.stringify(r)+").route"),r);
 assert.equal(run('snowfallViewRoute("home/guide").sub'),"guide");
 assert.equal(run("normalizeWinterGuide({step:99,status:'bad'}).step"),7);
 assert.equal(run("normalizeWinterGuide({step:-1}).step"),0);
 assert.equal(run("normalizeWinterGuide({step:'3'}).step"),0);
 assert.equal(run("winterGuideTransition(null,'back').step"),0);
 assert.equal(run("winterGuideTransition(null,'next').step"),1);
 assert.equal(run("winterGuideTransition({step:7,status:'active'},'next').status"),"completed");
 assert.equal(run("winterGuideTransition({step:4,status:'active'},'skip').status"),"skipped");
 assert.equal(run("winterGuideTransition({step:4,status:'skipped'},'next').step"),4);
 assert.equal(run("winterGuideTransition({step:4,status:'skipped'},'restart').step"),0);
 assert.match(run("renderWinterGuide(null)"),/Step 1 of 8/);
 assert.match(run("renderWinterGuide({step:7,status:'active'})"),/Finish guide/);
 assert.match(run("renderWinterGuide({step:2,status:'skipped'})"),/Restart guide/);
 assert.doesNotMatch(run("renderWinterGuide({step:2,status:'skipped'})"),/data-guide-action='visit'/);
 assert.match(html,/id="winterGuide" data-workspace="guide"/);
 assert.match(html,/id="winterGuideInvite"/);
 assert.match(html,/data-nav="home\/guide"/);
 assert.match(html,/snowfall-onboarding-release" content="2\.9\.14a"/);
});

test("v2.9.14a guide scope is isolated to verified character and season",()=>{
 run('S.session={player_id:101,web_access:true}; S.me={player_id:101,registered:true}; S.config={season:"winter",staging:true,standalone_login:true}');
 assert.equal(run("winterGuideScope()"),"snowfall-guide-v2914a:winter:101");
 run('S.config.season="next"');
 assert.equal(run("winterGuideScope()"),"snowfall-guide-v2914a:next:101");
 run('S.session.player_id=102');
 assert.equal(run("winterGuideScope()"),null);
 run('S.me.player_id=102');
 assert.equal(run("winterGuideScope()"),"snowfall-guide-v2914a:next:102");
 run('S.session=null;S.me=null;S.config=null');
 assert.equal(run("winterGuideScope()"),null);
});


test("v2.9.14b daily tracker separates official and seasonal progress",()=>{
 const a={player_id:101,day:2,phase:"live",daily_tracker:{points:17,pvp_points:5,reset_at:"2026-12-08T00:00:00Z"},quests:[{name:"<Ready>",progress:2,target:2,claimed:false},{name:"Done",progress:1,target:1,claimed:true},{name:"Working",progress:0,target:3}],daily_gift:"Ready",bonus_gift:"Opened",case:{solved:false,clues:[{found:true},{found:false}]},encounter:{completed:{souvenir:"Keepsake"}},adventure:{npcs:{quests:[{title:"Favour",status:"ready",giver:"Trader",return_location:"Market"},{title:"Finished",status:"completed"}],rumours:[{title:"Story",found:false,location:"Hotel"},{title:"Hidden result",found:true}]},casebook:{progress:{collectibles:{done:4,total:39}}}}};
 const expr=JSON.stringify(a),m=run("dailyTrackerModel("+expr+")");
 assert.equal(m.claimable,2);
 assert.equal(m.points,17);
 assert.equal(m.pvp,5);
 assert.equal(m.pendingFavours.length,1);
 assert.equal(m.pendingRumours.length,1);
 assert.equal(m.encounterStatus,"Completed");
 const markup=run("renderDailyTracker("+expr+",true)");
 assert.match(markup,/&lt;Ready&gt;/);
 assert.match(markup,/4 \/ 39 earned/);
 assert.match(markup,/Optional exploration · season progress/);
 assert.doesNotMatch(markup,/Hidden result|<Ready>/);
 assert.doesNotMatch(run("renderDailyTracker("+expr+",false)"),/data-daily-route|17|Story/);
 assert.equal(run("dailyTrackerModel("+JSON.stringify({...a,phase:"paused"})+").claimable"),0);
 assert.equal(run("dailyTrackerModel({phase:'live'}).points"),null);
 assert.equal(run('snowfallViewRoute("home/daily").sub'),"daily");
 assert.match(html,/id="dailyTracker" data-workspace="daily"/);
 assert.match(html,/snowfall-daily-tracker-release" content="2\.9\.14b"/);
});


test("v2.9.14c cabinet preserves official trophies and detects only new unlocks",()=>{
 const official={key:"first_flurry",badge:"First Flurry",rarity:"Common",description:"Hit a rival",progress:1,target:1,unlocked:true};
 const personal={key:"first_contact",label:"<Friendly Face>",category:"Neighbourhood",rarity:"Common",description:"Meet a resident",progress:1,target:1,unlocked:true};
 const book={milestones:{items:[personal],total:3,hidden_remaining:2}};
 const expr="milestoneCabinet("+JSON.stringify(book)+","+JSON.stringify([official])+")";
 const m=run(expr);
 assert.equal(m.earned,2);
 assert.equal(m.total,4);
 assert.equal(run("milestoneUnlocks(null,"+expr+").added.length"),0);
 assert.equal(run("milestoneUnlocks(['trophy:first_flurry'],"+expr+").added[0].key"),"first_contact");
 assert.equal(run("milestoneUnlocks(['trophy:first_flurry','personal:first_contact'],"+expr+").added.length"),0);
 const markup=run("renderMilestoneCabinet("+expr+",'Neighbourhood','earned')");
 assert.match(markup,/&lt;Friendly Face&gt;/);
 assert.doesNotMatch(markup,/First Flurry|<Friendly Face>/);
 assert.match(markup,/2 hidden achievements/);
 assert.match(run("renderMilestoneCabinet("+expr+")"),/first_flurry\.png/);
 assert.equal(run('snowfallViewRoute("home/milestones").sub'),"milestones");
 assert.match(html,/id="personalMilestones" data-workspace="milestones"/);
 assert.match(html,/snowfall-milestones-release" content="2\.9\.14c"/);
});


test("v2.9.14d daily editions gate future openings and closing recaps",()=>{
 const days=Array.from({length:7},(_,i)=>({day:i+1,points:12,assignments:1,presents:1,clues:2,mystery_solved:false,encounter_completed:true,secret_completed:false,favours:1,stories:1,dated_keepsakes:2}));
 const expr="chronicleModel("+JSON.stringify({day:2,phase:"live",casebook:{chronicle:days}})+")";
 assert.equal(run("DAILY_CHRONICLE.length"),7);
 assert.equal(run("chronicleEdition("+expr+",3,'opening')"),null);
 assert.equal(run("chronicleEdition("+expr+",2,'closing')"),null);
 assert.equal(run("chronicleDefault("+expr+").kind"),"opening");
 assert.match(run("renderChronicle("+expr+",1,'closing')"),/Your day in review/);
 assert.doesNotMatch(run("renderChronicle("+expr+",2,'opening')"),/Your day in review/);
 const closed="chronicleModel("+JSON.stringify({phase:"closed",casebook:{chronicle:days}})+")";
 assert.equal(run("chronicleDefault("+closed+").final"),true);
 assert.match(run("renderChronicle("+closed+",7,'closing')"),/Merry Christmas/);
 assert.equal(run('snowfallViewRoute("home/chronicle").sub'),"chronicle");
 assert.match(html,/id="winterChronicle" data-workspace="chronicle"/);
 assert.match(html,/snowfall-chronicle-release" content="2\.9\.14d"/);
});


test("v2.9.14d1 uses fourteen exact dedicated art paths with local fallback",()=>{
 const urls=[];
 for(let day=1;day<=7;day++)for(const kind of ["opening","closing"]){
  const url=run("chronicleArt("+day+","+JSON.stringify(kind)+")");
  assert.equal(url,"https://pub-4a64d40ff594486598346c74ef331a0f.r2.dev/chronicle/v2914d1/"+kind+"/day_"+day+".webp");
  urls.push(url);
 }
 assert.equal(new Set(urls).size,14);
 for(const expr of ["chronicleArt(0,'opening')","chronicleArt(8,'closing')","chronicleArt('1','opening')","chronicleArt(1,'../quests')"])assert.equal(run(expr),"");
 const m={through:1,ended:false,days:[{day:1}],day:1,phase:"live"};
 const markup=run("renderChronicle("+JSON.stringify(m)+",1,'opening')");
 assert.match(markup,/chronicle\/v2914d1\/opening\/day_1\.webp/);
 assert.match(markup,/data-chronicle-fallback='\/static\/adventure-art\/scenes\/scene_market\.webp'/);
 assert.equal(run("(()=>{const img={dataset:{chronicleFallback:'/static/adventure-art/scenes/scene_market.webp'},src:'remote',getAttribute(){return this.src}};chronicleArtError(img);return img.src})()"),"/static/adventure-art/scenes/scene_market.webp");
 assert.equal(run("(()=>{const img={dataset:{},src:'failed'};chronicleArtError(img);return img.hidden})()"),true);
 assert.match(html,/snowfall-chronicle-art-release" content="2\.9\.14d1"/);
});


test("v2.9.14e grouped workspaces preserve all fifteen canonical destinations",()=>{
 const groups={home:{today:["overview","daily","assignments"],explore:["journey","chronicle","guide"],character:["profile","inventory","milestones"]},activities:{explore:["explore","mysteries","encounters","secrets"],archive:["casebook","collectibles"]}};
 for(const [page,sets] of Object.entries(groups)){
  for(const [group,subs] of Object.entries(sets)){
   assert.match(html,new RegExp('data-workspace-group="'+group+'"'));
   for(const sub of subs){
    assert.equal(run("workspaceGroup("+JSON.stringify(page)+","+JSON.stringify(sub)+")"),group);
    assert.equal(run("snowfallViewRoute("+JSON.stringify(page+"/"+sub)+").route"),page+"/"+sub);
    assert.match(html,new RegExp('data-nav="'+page+'/'+sub+'" data-workspace-link="'+sub+'"'));
   }
  }
 }
 assert.equal(run("workspaceGroup('boss','battle')"),"");
 assert.match(html,/id="hqTrophyGrid" class="hq-trophy-grid" hidden/);
 assert.match(html,/Open complete achievement cabinet/);
 assert.match(html,/snowfall-navigation-release" content="2\.9\.14e"/);
});
test("v2.9.14e global cooldown tones never imply readiness from unknown values",()=>{
 for(const [value,tone] of [["Ready","ready"],["Full","ready"],["00:09","waiting"],["2h 03:04","waiting"],["—","neutral"],["Refresh due","neutral"],["Paused","neutral"]]){
  assert.equal(run("statusTimerTone("+JSON.stringify(value)+")"),tone);
 }
 for(const id of ["playAmmo","alleyCooldown","alleyRegen","alleyGoldenCount","playWarmth","playFlakes","playPoints"])assert.equal([...html.matchAll(new RegExp('id="'+id+'"',"g"))].length,1);
 assert.match(html,/data-status-timer="throw"/);
 assert.match(html,/data-status-timer="regen"/);
});


test("v2.9.14e grouped navigation applies visibility and selected state to all HQ and adventure sections",()=>{
 const mapping={home:{today:["overview","daily","assignments"],explore:["journey","chronicle","guide"],character:["profile","inventory","milestones"]},activities:{explore:["explore","mysteries","encounters","secrets"],archive:["casebook","collectibles"]}};
 for(const [page,groups] of Object.entries(mapping)){
  const subs=Object.values(groups).flat();
  const panels=subs.map(v=>({dataset:{workspace:v},hidden:false}));
  const tabs=subs.map(v=>({dataset:{workspaceLink:v},setAttribute(k,v){this[k]=v}}));
  const groupPanels=Object.keys(groups).map(v=>({dataset:{workspaceGroup:v},hidden:false}));
  const groupTabs=Object.keys(groups).map(v=>({dataset:{workspaceGroupLink:v},setAttribute(k,v){this[k]=v}}));
  const selectors={"[data-workspace]":panels,"[data-workspace-link]":tabs,"[data-workspace-group]":groupPanels,"[data-workspace-group-link]":groupTabs};
  const root={dataset:{},querySelectorAll:s=>selectors[s]||[],classList:{contains:()=>false}};
  const sandbox=vm.createContext({el:id=>id==="page-"+page?root:null});
  vm.runInContext(js.slice(js.indexOf("function workspaceGroup"),js.indexOf("function section(name")),sandbox);
  for(const [group,members] of Object.entries(groups))for(const sub of members){
   sandbox.applySnowfallWorkspace(page,sub);
   assert.equal(root.dataset.workspace,sub);
   assert.equal(root.dataset.workspaceGroup,group);
   assert.equal(panels.filter(p=>!p.hidden).length,1);
   assert.equal(panels.find(p=>!p.hidden).dataset.workspace,sub);
   assert.equal(groupPanels.filter(p=>!p.hidden).length,1);
   assert.equal(groupPanels.find(p=>!p.hidden).dataset.workspaceGroup,group);
   assert.equal(groupTabs.filter(t=>t["aria-pressed"]==="true").length,1);
   assert.equal(groupTabs.find(t=>t["aria-pressed"]==="true").dataset.workspaceGroupLink,group);
   assert.equal(tabs.filter(t=>t["aria-pressed"]==="true").length,1);
   assert.equal(tabs.find(t=>t["aria-pressed"]==="true").dataset.workspaceLink,sub);
  }
 }
});


test("v2.9.14e1 header removes redundant chat links and keeps desktop navigation on its own row",()=>{
 const header=html.slice(html.indexOf('<header class="topbar">'),html.indexOf('</header>'));
 assert.doesNotMatch(header,/streetsTopLink|data-chat-open|nav-chat-action/);
 for(const id of ["primaryNav","staffShortcut","staffNav","menuToggle","authToggle"])assert.match(header,new RegExp('id="'+id+'"'));
 for(const group of ["navBattles","navWinter","navEntertainment","navCommunity"])assert.match(header,new RegExp('id="'+group+'"'));
 assert.equal([...html.matchAll(/id="streetsChatLauncher"/g)].length,1);
 assert.match(js,/\[data-chat-open\],#streetsChatLauncher/);
 const css=readFileSync(path.join(root,"platform/static/app.css"),"utf8");
 const fix=css.slice(css.indexOf("/* v2.9.14e1: header width"));
 assert.match(fix,/@media\(min-width:1201px\)/);
 assert.match(fix,/\.topbar \.topnav\{grid-column:1\/-1;grid-row:2/);
 assert.match(fix,/\.topbar \.topbar-actions\{grid-column:2;grid-row:1/);
 assert.doesNotMatch(css,/@media\(min-width:1201px\) and \(max-width:1650px\)/);
 assert.match(html,/snowfall-header-release" content="2\.9\.14e1"/);
});
