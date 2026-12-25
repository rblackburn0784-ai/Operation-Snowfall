import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";

const root="src/snowfall/platform/static/";
const app=readFileSync(root+"app.js","utf8");
const html=readFileSync(root+"index.html","utf8");
const css=readFileSync(root+"app.css","utf8");
const start=app.indexOf("function adventureButton(");
const end=app.indexOf("/* v2.9.8a",start);
function renderer(){
 const node={dataset:{},innerHTML:"",contains:()=>false,querySelectorAll:()=>[]};
 const bookNode={dataset:{},innerHTML:"",querySelectorAll:()=>[]};
 const context={el:id=>id==="adventureContent"?node:id==="casebookContent"?bookNode:null,document:{activeElement:null},
   esc:v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll("'","&#39;").replaceAll('"',"&quot;")};
 vm.createContext(context);
 vm.runInContext(app.slice(start,end),context);
 return {node,render:context.showAdventure,bookNode,showBook:context.showCasebook,artError:context.adventureArtError,bindAtlas:context.bindIllustratedAtlas,previewAtlas:context.renderAtlasPreview,bindMystery:context.bindMysteryRegions,bindEnvironment:context.bindEnvironmentRegions};
}
const scene={key:"office",title:"Office",description:"Find the dispatch",
 hotspots:[{key:"drawer",label:"Desk drawer",x:43,y:75}]};
const state={title:"The dispatch",scene,phase:"live",message:"Search",complete:false,
 inventory:[],evidence:[],dialogue:null};
test("adventure panel and bundled artwork are present, touch and keyboard accessible",()=>{
 assert.match(html,/snowfall-adventure-release" content="2\.9\.10f1a"/);
 assert.match(html,/snowfall-interactive-arcade-release" content="2\.9\.10f1a"/);
 assert.match(html,/id="adventureContent"/);
 for(const name of ["office","alley"])assert.match(readFileSync(root+"adventure-"+name+".svg","utf8"),/viewBox="0 0 960 540"/);
 assert.match(css,/\.adventure-hotspot\{[^}]*width:44px;height:44px/);
 assert.match(css,/\.adventure-dossier\{grid-template-columns:1fr\}/);
 assert.ok(app.includes('"/v1/game/adventure/action"'));
});
test("scene renders actual hotspots and accessible action buttons, escapes text",()=>{
 const {node,render}=renderer();
 render({...state,message:"<script>unsafe</script>"},false);
 assert.doesNotMatch(node.innerHTML,/class='adventure-hotspot/);
 assert.match(node.innerHTML,/class='environment-accessible' open/);
 assert.match(node.innerHTML,/data-target='drawer'>Desk drawer/);
 assert.match(node.innerHTML,/&lt;script&gt;/);
 assert.doesNotMatch(node.innerHTML,/<script>/);
 assert.match(node.innerHTML,/Nothing collected yet/);
});
test("dialogue gates scene actions, completed and offline views disable input",()=>{
 const {node,render}=renderer();
 render({...state,dialogue:{speaker:"Courier",text:"Hello",choices:[{key:"leave",label:"Leave"}]}},false);
 assert.match(node.innerHTML,/data-adventure='choose' data-target='leave'>Leave/);
 assert.doesNotMatch(node.innerHTML,/class='adventure-hotspot/);
 render({...state,phase:"closed"},false);
 assert.match(node.innerHTML,/data-target='drawer' disabled>/);
 render({...state,complete:true,souvenir:"Detective"},false);
 assert.match(node.innerHTML,/Case complete/);
 assert.match(node.innerHTML,/Collectible earned: Detective/);
 assert.doesNotMatch(node.innerHTML,/aria-label='Accessible scene objects'/);
 render(null,false);
 assert.doesNotMatch(node.innerHTML,/Detective/);
});

test("city map displays open, visited and locked locations without hidden names",()=>{
 const {node,render}=renderer();
 const city={visited:1,visible:2,discoveries:[],locations:[
  {key:"office",title:"Detective office",status:"open",visited:true,column:1,row:1},
  {key:"station",title:"Station",status:"locked",reason:"Opens on day 2",column:3,row:1}
 ]};
 render({...state,scene:{key:"city",title:"City",description:"Explore",hotspots:[]},city},false);
 assert.match(node.innerHTML,/aria-label='Interactive winter city map'/);
 assert.match(node.innerHTML,/value='office'>Detective office/);
 assert.match(node.innerHTML,/Visited/);
 assert.match(node.innerHTML,/value='station'>Station/);
 assert.match(node.innerHTML,/Opens on day 2/);
 assert.doesNotMatch(node.innerHTML,/archive/);
 assert.doesNotMatch(node.innerHTML,/Accessible scene objects/);
 render({...state,city,complete:true,souvenir:"Detective"},false);
 assert.match(node.innerHTML,/data-target='city'>Open city map/);
 assert.match(node.innerHTML,/Case complete/);
 render({...state,city,complete:true,souvenir:"Detective",scene:{key:"market",title:"Market",
  description:"Explore",art:"/art/v290/mysteries/day_4.webp",
  hotspots:[{key:"stall",label:"Stall",x:20,y:40}]}},false);
 assert.match(node.innerHTML,/data-target='stall'>Stall/);
 assert.match(node.innerHTML,/src='\/art\/v290\/mysteries\/day_4.webp'/);
 assert.match(node.innerHTML,/City discoveries/);
});


test("daily mystery overlay uses gated evidence, shared attempts and safe text",()=>{
 const {node,render}=renderer();
 const investigation={day:1,title:"Case <test>",intro:"Search",location:"office",
  active:true,solved:false,locked:false,attempts:0,max_attempts:2,
  clues:[{key:"window",label:"Window",x:20,y:30,found:false,accessible:true},
         {key:"door",label:"Door",x:80,y:50,found:false,accessible:false}],
  suspects:[{key:"courier",label:"Courier",statement:null}],
  puzzle:{prompt:"Solve the puzzle",choices:[{key:"option_a",label:"A"}],solved:false},
  message:"Investigate",ready:false};
 render({...state,investigation},false);
 assert.match(node.innerHTML,/Case &lt;test&gt;/);
 assert.match(node.innerHTML,/data-adventure='case_search' data-target='window'/);
 assert.match(node.innerHTML,/data-target='door'[^>]* disabled>/);
 assert.match(node.innerHTML,/data-adventure='case_interview'/);
 assert.match(node.innerHTML,/data-adventure='case_puzzle'/);
 assert.match(node.innerHTML,/data-adventure='case_accuse' data-target='courier' disabled>/);
 assert.match(node.innerHTML,/Return to location/);
 render({...state,investigation:{...investigation,solved:true,conclusion:"Resolved"}},false);
 assert.match(node.innerHTML,/Case closed! Resolved/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='case_accuse'/);
 render({...state,investigation:{...investigation,active:false}},false);
 assert.match(node.innerHTML,/data-adventure='case_open' data-target='today'/);
});


test("branching encounter overlay displays current stage and only eligible actions",()=>{
 const {node,render}=renderer();
 const encounter={day:1,title:"Stray reindeer <test>",location:"market",active:true,
  character:"Trader",opening:"Find the owner",stage:"search",message:"Search",
  objects:[{key:"first",label:"Tracks",x:28,y:65,found:false}],observations:[],
  approaches:[],resolutions:[],souvenir:null};
 render({...state,encounter},false);
 assert.match(node.innerHTML,/Stray reindeer &lt;test&gt;/);
 assert.match(node.innerHTML,/aria-current='step'>Search/);
 assert.match(node.innerHTML,/data-adventure='encounter_search' data-target='first'/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='encounter_finish'/);
 render({...state,encounter:{...encounter,stage:"approach",approaches:[{key:"help",label:"Guide home"}]}},false);
 assert.match(node.innerHTML,/data-adventure='encounter_choose' data-target='help'/);
 render({...state,encounter:{...encounter,stage:"task",dialogue:"Follow the ribbon",
  can_reconsider:true,resolutions:[{key:"option_a",label:"Contact keeper"}]}},false);
 assert.match(node.innerHTML,/data-adventure='encounter_finish' data-target='option_a'/);
 assert.match(node.innerHTML,/data-adventure='encounter_reconsider'/);
 render({...state,encounter:{...encounter,stage:"complete",objects:[],souvenir:"Postcard",outcome:"Home safely"}},false);
 assert.match(node.innerHTML,/Encounter complete/);
 assert.match(node.innerHTML,/Souvenir: Postcard/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='encounter_search'/);
 render({...state,scene:{key:"market",title:"Market",description:"Explore",hotspots:[]},
  encounter:{...encounter,active:false}},false);
 assert.match(node.innerHTML,/data-adventure='encounter_open' data-target='today'/);
});


test("city trail renders separate hotspots and a gated accessible keypad",()=>{
 const {node,render}=renderer();
 const trail={key:"cipher",title:"Frost Cipher",hint:"Find scraps",found:[],total:2,solved:false,ready:false,lock_location:"hotel"};
 const lock={key:"cipher",title:"Frost Cipher",prompt:"Decode",ready:false,length:3,buffer:[],keys:[],message:""};
 const data={trails:[trail],objects:[{key:"cipher_hotel",label:"Folded note",x:18,y:32,found:false}],locks:[lock]};
 render({...state,trails:data},false);
 assert.match(node.innerHTML,/data-adventure='trail_search' data-target='cipher_hotel'/);
 assert.match(node.innerHTML,/Hidden objects nearby/);
 assert.match(node.innerHTML,/Find every clue/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='trail_input'/);
 render({...state,trails:{...data,locks:[{...lock,ready:true,keys:[{key:"cipher_letter_a",label:"A"}],buffer:["B"]}]}},false);
 assert.match(node.innerHTML,/trail-slot'>B/);
 assert.match(node.innerHTML,/data-adventure='trail_input' data-target='cipher_letter_a'/);
 assert.match(node.innerHTML,/data-adventure='trail_submit' data-target='cipher' disabled>/);
 render({...state,trails:{...data,locks:[{...lock,ready:true,keys:[{key:"cipher_letter_a",label:"A"}],buffer:["A","B","C"]}]}},false);
 assert.match(node.innerHTML,/data-target='cipher_letter_a' disabled>/);
 assert.match(node.innerHTML,/data-adventure='trail_submit' data-target='cipher'>Unlock/);
 render({...state,trails:{trails:[{...trail,solved:true}],objects:[],locks:[]}},false);
 assert.match(node.innerHTML,/Solved — secret room unlocked/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='trail_submit'/);
});


test("casebook renders earned-only showcase and clears private data on account change",()=>{
 assert.match(html,/id="casebookContent"/);
 const {bookNode,showBook}=renderer();
 const book={dispatch:false,days:[{day:1,status:"current",mystery:{title:"Case <test>",status:"open",
  evidence:[{label:"Window",text:"Recovered evidence"}],clues_total:3,interviews:[],interviews_total:3,attempts:0,max_attempts:2},
  encounter:{title:"Reindeer",status:"completed",observations:0,souvenir:"Postcard"},secret:null},
  {day:2,status:"upcoming"}],locations:[{title:"Market",status:"open",visited:true,secret:false}],
  trails:[],collectibles:[{category:"city",label:"Token <unsafe>",description:"Earned at market"}],
  categories:[{key:"city",label:"City discoveries",earned:1,total:12}],
  progress:{collectibles:{done:1,total:27},locations:{done:1,total:10}}};
 showBook(book,"101");
 assert.match(bookNode.innerHTML,/Casebook & Collectibles/);
 assert.match(bookNode.innerHTML,/value='1' max='27'/);
 assert.match(bookNode.innerHTML,/Case &lt;test&gt;/);
 assert.match(bookNode.innerHTML,/Token &lt;unsafe&gt;/);
 assert.match(bookNode.innerHTML,/Opens on day 2/);
 assert.match(bookNode.innerHTML,/Recovered evidence/);
 assert.doesNotMatch(bookNode.innerHTML,/<unsafe>/);
 assert.doesNotMatch(bookNode.innerHTML,/Cipher Chamber/);
 assert.equal(bookNode.hidden,false);
 showBook(null,null);
 assert.equal(bookNode.innerHTML,"");
 assert.equal(bookNode.hidden,true);
 showBook({...book,collectibles:[],categories:[{key:"city",label:"City discoveries",earned:0,total:12}]},"102");
 assert.doesNotMatch(bookNode.innerHTML,/Token/);
 assert.equal(bookNode.dataset.owner,"102");
});


test("artwork foundation renders a single canvas, optional layers and safe local paths",()=>{
 const {node,render,artError}=renderer();
 const primary="/static/adventure-art/scenes/scene_office.webp";
 const layer="/static/adventure-art/layers/office_drawer_open.png";
 const visual={background:primary,fallback:"/static/adventure-office.svg",layers:[{src:layer}],custom:true};
 render({...state,scene:{...scene,visual,hotspots:[{...scene.hotspots[0],x:55,y:66,
   fallback_x:43,fallback_y:75,icon:"collect"}]}},false);
 assert.match(node.innerHTML,/adventure-canvas/);
 assert.match(node.innerHTML,/adventure-hit-layer/);
 assert.ok(node.innerHTML.includes(primary));
 assert.ok(node.innerHTML.includes(layer));
 assert.match(node.innerHTML,/class='environment-accessible' open/);
 assert.match(node.innerHTML,/data-target='drawer'>Desk drawer/);
 const button={dataset:{fallbackX:"43",fallbackY:"75"},style:{}};
 const overlay={hidden:false};
 const canvas={querySelectorAll:s=>s===".graphic-layer"?[overlay]:[button]};
 const img={tagName:"IMG",dataset:{artFallback:visual.fallback},getAttribute:()=>primary,closest:()=>canvas};
 artError({target:img});
 assert.equal(img.src,visual.fallback);
 assert.equal(button.style.left,"43%");
 assert.equal(button.style.top,"75%");
 assert.equal(overlay.hidden,true);
 render({...state,scene:{...scene,visual:{background:"https://evil.example/x.png",fallback:visual.fallback,
   layers:[{src:"/static/adventure-art/layers/../secret.png"}]}}},false);
 assert.doesNotMatch(node.innerHTML,/evil\.example|\.\.\/secret/);
 assert.match(node.innerHTML,/src='\/static\/adventure-office.svg'/);
 const optional={tagName:"IMG",dataset:{artOptional:"1"}};
 artError({target:optional});
 assert.equal(optional.hidden,true);
});



test("painted atlas uses invisible outlines and a single preview, never numbered pins or a thumbnail grid",()=>{
 const {node,render,artError,previewAtlas}=renderer();
 const city={visited:1,visible:2,discoveries:[],locations:[
  {key:"office",title:"Detective office",status:"open",visited:true,map_region:[[10,20],[80,20],[80,90],[10,90]],image:"/static/adventure-art/maps/map_office.webp"},
  {key:"station",title:"Station",status:"locked",reason:"Opens on day 2",map_region:[[800,20],[900,20],[900,90]],image:"/static/adventure-art/maps/map_station.webp"}
 ]};
 const scene={key:"city",title:"City",description:"Explore",hotspots:[],visual:{custom:true,background:"/static/adventure-art/maps/winter_underworld_map.webp"}};
 render({...state,scene,city},false);
 assert.match(node.innerHTML,/class='illustrated-city-atlas'/);
 assert.match(node.innerHTML,/viewBox='0 0 960 720'/);
 assert.match(node.innerHTML,/points='10,20 80,20 80,90 10,90'/);
 assert.match(node.innerHTML,/atlas-region-locked[^>]*data-atlas-region='station'[^>]*aria-disabled='true'/);
 assert.match(node.innerHTML,/class='atlas-preview'/);
 assert.doesNotMatch(node.innerHTML,/atlas-pin|illustrated-location-grid|map_office.webp|map_station.webp|map_archive/);
 const selected=previewAtlas(city.locations[0],city.locations,false);
 assert.match(selected,/map_office.webp/);
 assert.doesNotMatch(selected,/map_station.webp/);
 assert.match(selected,/data-target='office'>Enter location/);
 const locked=previewAtlas(city.locations[1],city.locations,false);
 assert.match(locked,/Opens on day 2/);
 assert.match(locked,/data-target='station' disabled>/);
 const secret={key:"archive",title:"Hidden archive",status:"open",map_parent:"office",image:"/static/adventure-art/maps/map_archive.webp"};
 const locations=[...city.locations,secret];
 render({...state,scene,city:{...city,locations}},false);
 assert.match(node.innerHTML,/Discovered secret locations/);
 assert.doesNotMatch(node.innerHTML,/data-atlas-region='archive'/);
 assert.match(previewAtlas(locations[0],locations,false),/data-target='archive'/);
 assert.match(previewAtlas(secret,locations,false),/Access via Detective office/);
 assert.match(css,/\.atlas-region\{[^}]*fill:transparent;stroke:transparent/);
 assert.match(css,/\.atlas-location-select\{[^}]*min-height:44px/);
 const atlasNode={hidden:false};
 const img={tagName:"IMG",dataset:{artOptional:"1"},classList:{contains:k=>k==="graphic-atlas"},closest:()=>atlasNode};
 artError({target:img});assert.equal(atlasNode.hidden,true);
});

test("atlas hover, touch double tap, keyboard and select share one guarded navigation action",()=>{
 const {bindAtlas}=renderer(),calls=[];
 function eventNode(key){
  return {dataset:{atlasRegion:key},events:{},classList:{toggle(){}},setAttribute(){},
   addEventListener(name,fn){this.events[name]=fn}};
 }
 const office=eventNode("office"),station=eventNode("station");
 const locations=[{key:"office",title:"Office",status:"open",image:"/static/adventure-art/maps/map_office.webp"},
  {key:"station",title:"Station",status:"locked",reason:"Day 2"}];
 const select=eventNode("");select.value="";
 const preview={innerHTML:"",querySelector(){const m=this.innerHTML.match(/data-target='([^']+)'( disabled)?>Enter location/);return m?{dataset:{target:m[1]},disabled:!!m[2],click:()=>calls.push(m[1])}:null}};
 const map={querySelector:s=>s===".atlas-preview"?preview:select,querySelectorAll:()=>[office,station]};
 bindAtlas({querySelector:()=>map},locations,false);
 office.events.pointerenter({pointerType:"mouse"});
 assert.match(preview.innerHTML,/map_office.webp/);assert.equal(select.value,"office");
 office.events.pointerleave?.({pointerType:"mouse"});
 assert.equal(select.value,"office");assert.match(preview.innerHTML,/map_office.webp/);
 office.events.click({pointerType:"touch"});assert.equal(calls.length,0);
 assert.equal(select.value,"office");
 office.events.click({pointerType:"touch"});assert.deepEqual(calls,["office"]);
 station.events.click({pointerType:"mouse"});assert.equal(calls.length,1);
 assert.match(preview.innerHTML,/Day 2/);
 office.events.keydown({key:"Enter",preventDefault(){}});assert.deepEqual(calls,["office","office"]);
 select.value="station";select.events.change();assert.match(preview.innerHTML,/Day 2/);
 office.events.pointerenter({pointerType:"mouse"});office.events.click({pointerType:"mouse"});
 assert.deepEqual(calls,["office","office"]);
 assert.equal(select.value,"office");
 office.events.click({pointerType:"mouse"});
 assert.deepEqual(calls,["office","office","office"]);
});

test("mystery scene has no pins, highlights only saved discoveries and keeps locked objects gated",()=>{
 const {node,render}=renderer();
 const region=[[10,20],[90,20],[90,100],[10,100]];
 const c={day:1,title:"Case",intro:"Search",active:true,attempts:0,max_attempts:2,message:"Clue information",
  visual:{custom:true,background:"/static/adventure-art/mysteries/mystery_day_1.webp"},
  clues:[{key:"window",label:"Window",region,found:false,accessible:true},
   {key:"counter",label:"Counter",region,found:true,accessible:true,text:"Saved clue"},
   {key:"door",label:"Door",region,found:false,accessible:false}],
  distraction:{key:"distraction",label:"Unusual object",region},red_herring:null,
  suspects:[],puzzle:{choices:[]}};
 render({...state,investigation:c},false);
 assert.match(node.innerHTML,/class='mystery-regions' viewBox='0 0 1920 1080'/);
 assert.doesNotMatch(node.innerHTML,/class='adventure-hotspot/);
 assert.match(node.innerHTML,/class='mystery-region'[^>]*data-case-region='window'[^>]*aria-pressed='false'/);
 assert.match(node.innerHTML,/class='mystery-region mystery-investigated'[^>]*data-case-region='counter'[^>]*aria-pressed='true'/);
 assert.match(node.innerHTML,/data-case-region='door'[^>]*aria-disabled='true'/);
 assert.match(node.innerHTML,/class='mystery-accessible'>/);
 assert.match(node.innerHTML,/Clue information/);
 assert.doesNotMatch(node.innerHTML,/mystery-investigated'[^>]*data-case-region='distraction'/);
 render({...state,investigation:{...c,red_herring:"Examined"}},false);
 assert.match(node.innerHTML,/mystery-investigated'[^>]*data-case-region='distraction'/);
 render({...state,investigation:{...c,visual:{custom:false}}},false);
 assert.doesNotMatch(node.innerHTML,/class='mystery-regions'/);
 assert.match(node.innerHTML,/class='mystery-accessible' open/);
 assert.doesNotMatch(node.innerHTML,/class='adventure-hotspot/);
 assert.match(css,/\.mystery-region\{[^}]*fill:transparent;stroke:transparent/);
 assert.match(css,/\.mystery-region\.mystery-investigated\{[^}]*stroke:#ffdc87/);
});
test("mystery region click and keyboard use the existing guarded action button once",()=>{
 const {bindMystery}=renderer(),calls=[];
 const make=(key,disabled)=>({dataset:{caseRegion:key},events:{},
  getAttribute:()=>String(disabled),addEventListener(n,f){this.events[n]=f}});
 const open=make("window",false),locked=make("door",true);
 const btn=key=>({dataset:{target:key},disabled:false,click:()=>calls.push(key)});
 const root={querySelector:()=>({querySelectorAll:()=>[open,locked]}),querySelectorAll:()=>[btn("window"),btn("door")]};
 bindMystery(root);open.events.click();locked.events.click();
 open.events.keydown({key:"Enter",preventDefault(){}});open.events.keydown({key:"Tab",preventDefault(){}});
 assert.deepEqual(calls,["window","window"]);
});

test("environment regions render unmarked with saved inspection and unlocked door states",()=>{
 const {node,render}=renderer(),region=[[10,10],[180,10],[180,140],[10,140]];
 const visual={custom:true,background:"/static/adventure-art/scenes/scene_office.webp"};
 const spots=[{key:"drawer",label:"Drawer",region,found:false},{key:"door",label:"Door",region,found:true,unlocked:true}];
 const trails={trails:[{key:"cipher",title:"Cipher",hint:"Search",found:[],total:2}],objects:[{key:"cipher_market",label:"Paper",region,found:true}],locks:[]};
 render({...state,scene:{...scene,visual,hotspots:spots},trails},false);
 assert.match(node.innerHTML,/class='environment-regions' viewBox='0 0 1920 1080'/);
 assert.match(node.innerHTML,/class='environment-region'[^>]*data-environment-target='drawer'[^>]*aria-pressed='false'/);
 assert.match(node.innerHTML,/environment-investigated environment-unlocked'[^>]*data-environment-target='door'/);
 assert.match(node.innerHTML,/environment-investigated'[^>]*data-environment-action='trail_search'/);
 assert.doesNotMatch(node.innerHTML,/class='adventure-hotspot/);
 assert.match(node.innerHTML,/class='environment-accessible'>/);
 render({...state,scene:{...scene,visual,hotspots:spots},trails,dialogue:{speaker:"Courier",text:"Hello",choices:[]}},false);
 assert.match(node.innerHTML,/data-environment-target='drawer'[^>]*aria-disabled='true'/);
 assert.match(css,/\.environment-region\{[^}]*fill:transparent;stroke:transparent/);
 assert.match(css,/\.environment-region\.environment-investigated\{[^}]*stroke:#ffdc87/);
});
test("environment pointer and keyboard dispatch exactly one matching authorized action",()=>{
 const {bindEnvironment}=renderer(),calls=[];
 const make=(action,target,disabled)=>({dataset:{environmentAction:action,environmentTarget:target},events:{},getAttribute:()=>String(disabled),addEventListener(n,f){this.events[n]=f}});
 const a=make("inspect","same",false),b=make("trail_search","same",false),c=make("inspect","locked",true);
 const button=(action,target)=>({dataset:{adventure:action,target},disabled:false,click:()=>calls.push(action+":"+target)});
 const root={querySelector:()=>({querySelectorAll:()=>[a,b,c]}),querySelectorAll:()=>[button("inspect","same"),button("trail_search","same"),button("inspect","locked")]};
 bindEnvironmentRegionsForTest();
 function bindEnvironmentRegionsForTest(){bindEnvironment(root);a.events.click();b.events.keydown({key:" ",preventDefault(){}});c.events.click()}
 assert.deepEqual(calls,["inspect:same","trail_search:same"]);
});

test("character portraits and suspect states respect solved and interview gates",()=>{
 const {node,render}=renderer();
 const profile={key:"courier",name:"Midnight Courier",role:"Messenger",image:"/static/adventure-art/portraits/character_courier.svg"};
 const c={day:1,title:"Case",intro:"Search",active:true,attempts:0,max_attempts:2,message:"Investigate",clues:[],suspects:[{key:"courier",label:"Courier",character:profile,statement:null,ruled_out:false}],puzzle:{choices:[]},ready:false};
 render({...state,investigation:c},false);
 assert.match(node.innerHTML,/character_courier.svg/);
 assert.match(node.innerHTML,/Not interviewed/);
 assert.match(node.innerHTML,/data-target='courier' disabled>/);
 assert.doesNotMatch(node.innerHTML,/Culprit revealed/);
 render({...state,investigation:{...c,solved:true,culprit_key:"courier",culprit:profile,conclusion:"Resolved"}},false);
 assert.match(node.innerHTML,/Culprit revealed/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='case_accuse'/);
 render({...state,dialogue:{speaker:"Courier",character:profile,text:"Hello <safe>",choices:[]}},false);
 assert.match(node.innerHTML,/character-dialogue/);
 assert.match(node.innerHTML,/Hello &lt;safe&gt;/);
 assert.match(node.innerHTML,/character-silhouette/);
});

test("encounter artwork uses verified invisible regions and distinct available routes",()=>{
 const {node,render}=renderer();
 const region=[[10,10],[100,10],[100,100],[10,100]];
 const visual={custom:true,background:"/static/adventure-art/encounters/encounter_day_1.webp",fallback:"/static/adventure-art/scenes/scene_market.webp"};
 const e={day:1,title:"Reindeer",character:"Trader",opening:"Search",active:true,stage:"approach",message:"Found",visual,
  objects:[{key:"first",label:"Tracks",region,found:true},{key:"second",label:"Collar",region,found:false}],observations:[],
  approaches:[{key:"help",label:"Guide home"},{key:"investigate",label:"Trace owner"},{key:"prank",label:"Surprise"}],resolutions:[]};
 render({...state,encounter:e},false);
 assert.match(node.innerHTML,/class='environment-regions'/);
 assert.match(node.innerHTML,/environment-investigated'[^>]*data-environment-action='encounter_search'[^>]*data-environment-target='first'/);
 assert.doesNotMatch(node.innerHTML,/class='adventure-hotspot/);
 for(const route of ["help","investigate","prank"])assert.match(node.innerHTML,new RegExp("encounter-route-"+route));
 assert.match(node.innerHTML,/class='environment-accessible'>/);
 render({...state,encounter:{...e,visual:{...visual,custom:false}}},false);
 assert.doesNotMatch(node.innerHTML,/class='environment-regions'/);
 assert.match(node.innerHTML,/class='environment-accessible' open/);
 render({...state,encounter:{...e,stage:"complete",objects:[],approaches:[],route_key:"help",souvenir:"Pin",outcome:"Home"}},false);
 assert.match(node.innerHTML,/Encounter complete/);
 assert.match(node.innerHTML,/encounter-outcome encounter-route-help/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='encounter_search'/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='encounter_choose'/);
});

test("encounter close-ups and retained leads do not introduce unauthorized controls",()=>{
 const {node,render}=renderer();
 const region=[[10,10],[100,10],[100,100],[10,100]];
 const visual={custom:true,background:"/static/adventure-art/encounters/encounter_day_1.webp",fallback:"/static/adventure-art/scenes/scene_market.webp"};
 const e={day:1,title:"Reindeer",character:"Trader",opening:"Search",active:true,stage:"task",message:"Inspect",visual,route_key:"help",
  objects:[{key:"task",label:"Feed basket",region,found:false}],history_regions:[region,region],observations:[],approaches:[],resolutions:[]};
 render({...state,encounter:e},false);
 assert.equal((node.innerHTML.match(/environment-history/g)||[]).length,2);
 assert.equal((node.innerHTML.match(/data-environment-action='encounter_search'/g)||[]).length,1);
 assert.match(node.innerHTML,/data-environment-target='task'/);
 assert.doesNotMatch(node.innerHTML,/data-environment-target='first'/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='encounter_finish'/);
 render({...state,encounter:{...e,visual:{...visual,closeup:true,background:"/static/adventure-art/objects/encounter_day_1_help.webp"},history_regions:[]}},false);
 assert.match(node.innerHTML,/adventure-canvas adventure-closeup/);
 assert.match(node.innerHTML,/Inspect the close-up/);
 assert.doesNotMatch(node.innerHTML,/environment-history/);
 assert.match(css,/\.environment-region\.environment-history\{pointer-events:none/);
});

test("f5 mechanisms render only server-provided keys, saved slots and gated submission",()=>{
 const {node,render}=renderer();
 for(const [key,labels] of [["cipher",Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ")],["safe",Array.from("0123456789")],["lantern",["Star","Bell","Moon","Tree","Snowflake"]]]){
  const trail={key,title:"Trail",hint:"Clues",found:[],total:2,solved:false};
  const lock={key,title:"Lock",prompt:"Read clues",ready:true,length:3,buffer:[labels[0]],keys:labels.map((label,i)=>({key:key+"_"+i,label}))};
  const data={trails:[trail],objects:[],locks:[lock]};
  render({...state,trails:data},false);
  assert.match(node.innerHTML,new RegExp("puzzle-console-"+key));
  assert.equal((node.innerHTML.match(/data-adventure='trail_input'/g)||[]).length,labels.length);
  assert.match(node.innerHTML,/data-adventure='trail_submit'[^>]* disabled>/);
  assert.match(node.innerHTML,/trail-slot'>/);
  render({...state,trails:{...data,locks:[{...lock,ready:false,keys:[]}]}},false);
  assert.doesNotMatch(node.innerHTML,/data-adventure='trail_input'/);
  assert.doesNotMatch(node.innerHTML,/data-adventure='trail_submit'/);
  render({...state,trails:{...data,locks:[{...lock,buffer:labels.slice(0,3)}]}},false);
  assert.equal((node.innerHTML.match(/data-adventure='trail_input'[^>]* disabled>/g)||[]).length,labels.length);
  assert.match(node.innerHTML,new RegExp("data-adventure='trail_submit' data-target='"+key+"'>Unlock"));
  render({...state,phase:"closed",trails:data},false);
  assert.equal((node.innerHTML.match(/data-adventure='trail_input'[^>]* disabled>/g)||[]).length,labels.length);
 }
 assert.match(css,/prefers-reduced-motion:reduce[^}]*\{[^}]*\.puzzle-unlocked/);
});
test("f5 evidence puzzle art is optional and solved panels expose no answer actions",()=>{
 const {node,render}=renderer();
 const c={day:1,title:"Case",intro:"Search",active:true,attempts:0,max_attempts:2,message:"Find",clues:[],suspects:[],puzzle:{prompt:"Question <safe>",image:"/static/adventure-art/puzzles/case_day_1.webp",choices:[{key:"option_a",label:"First"}],solved:false}};
 render({...state,investigation:c},false);
 assert.match(node.innerHTML,/case_day_1.webp/);
 assert.match(node.innerHTML,/Question &lt;safe&gt;/);
 assert.match(node.innerHTML,/data-adventure='case_puzzle'/);
 render({...state,investigation:{...c,puzzle:{...c.puzzle,solved:true}}},false);
 assert.match(node.innerHTML,/final evidence accessible/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='case_puzzle'/);
});

test("f6a gallery includes only earned artwork and anonymous locked slots",()=>{
 const {bookNode,showBook}=renderer();
 const image="/static/adventure-art/collectibles/collectible_market_token.webp";
 const book={days:[],locations:[],trails:[],progress:{},categories:[
   {key:"city",label:"City discoveries",earned:1,total:12},
   {key:"secret",label:"Secret encounters",earned:0,total:7}],
   collectibles:[{key:"city:market_token",category:"city",label:"Market token",description:"Keepsake",image}]};
 showBook(book,"101");
 assert.match(html,/snowfall-collectibles-release" content="2\.9\.10f6a"/);
 assert.ok(bookNode.innerHTML.includes(image));
 assert.match(bookNode.innerHTML,/loading='lazy'/);
 assert.equal((bookNode.innerHTML.match(/data-souvenir-index=/g)||[]).length,1);
 assert.equal((bookNode.innerHTML.match(/data-ownership='undiscovered'/g)||[]).length,18);
 assert.doesNotMatch(bookNode.innerHTML,/collectible_secret_|collectible_cipher_medal/);
 assert.match(bookNode.innerHTML,/data-souvenir-detail/);
 assert.match(css,/\.souvenir-grid\{display:grid/);
 assert.match(css,/@media\(max-width:420px\)\{\.souvenir-grid/);
 showBook(null,null);
 assert.equal(bookNode.innerHTML,"");
});

 test("f7 context, assistance, safe discovery diffs and motion policy",()=>{
 const {node,render}=renderer();
 render({...state,scene:{...scene,key:"alley",title:"Snowy alley"}},false);
 assert.match(node.innerHTML,/CURRENT LOCATION/);
 assert.match(node.innerHTML,/Snowy alley/);
 assert.match(node.innerHTML,/data-adventure-assist/);
 assert.match(node.innerHTML,/Ambient sound off/);
 assert.equal(node.dataset.adventureAtmosphere,"outdoor");
 assert.match(html,/snowfall-atmosphere-release" content="2\.9\.10f7"/);
 assert.match(css,/\.adventure-atmosphere-layer\{[^}]*pointer-events:none!important/);
 assert.match(css,/html\[data-atmosphere=off\] \.adventure-atmosphere-layer/);
 const context={};vm.createContext(context);vm.runInContext(app.slice(app.indexOf("function adventureDiscovery(before"),app.indexOf("function adventureDiscoveryMarkup")),context);
 const before={epoch:"a",day:1,casebook:{collectibles:[]}};
 const after={epoch:"a",day:1,casebook:{collectibles:[{key:"city:token",label:"Token",image:"/static/adventure-art/collectibles/collectible_market_token.webp"}]}};
 assert.equal(context.adventureDiscovery(before,after).label,"Token");
 assert.equal(context.adventureDiscovery(after,after),null);
 assert.equal(context.adventureDiscovery(before,{...after,repeated:true}),null);
 assert.equal(context.adventureDiscovery(before,{...after,epoch:"b"}),null);
 render(null,false);assert.equal(node.dataset.adventureAtmosphere,undefined);
});

test("f8 guidance, inactive status and focus target",()=>{
 const {node,render}=renderer();
 render({...state,phase:"closed"},false);
 assert.match(node.innerHTML,/Exploration actions are unavailable/);
 assert.match(node.innerHTML,/class='adventure-context' tabindex='-1'/);
 assert.match(node.innerHTML,/progress saves automatically/);
 render(state,false);
 assert.doesNotMatch(node.innerHTML,/adventure-availability/);
 assert.match(html,/snowfall-usability-release" content="2\.9\.10f8"/);
});
test("f8 discovery handles distinct unkeyed evidence and rejects replay",()=>{
 const context={};vm.createContext(context);
 vm.runInContext(app.slice(app.indexOf("function adventureDiscovery(before"),app.indexOf("function adventureDiscoveryMarkup")),context);
 const before={day:1,epoch:"a",evidence:[{label:"First"}]};
 const after={...before,evidence:[{label:"First"},{label:"Second"}]};
 assert.equal(context.adventureDiscovery(before,after).label,"Second");
 assert.equal(context.adventureDiscovery(after,after),null);
 assert.equal(context.adventureDiscovery(before,{...after,repeated:true}),null);
});
test("f8 casebook refresh defers while inspecting and clears on logout",()=>{
 const {bookNode,showBook}=renderer();
 const initial={days:[],locations:[],trails:[],collectibles:[],categories:[],progress:{}};
 showBook(initial,"101");
 let callback,closed=false;
 const dialog={dataset:{},addEventListener:(type,fn)=>{callback=fn},close:()=>{closed=true}};
 bookNode.querySelector=selector=>selector==="dialog[open]"&&!closed?dialog:null;
 const changed={...initial,progress:{collectibles:{done:1,total:27}}};
 showBook(changed,"101");
 assert.equal(bookNode.pendingCasebook.book,changed);
 closed=true;callback();
 assert.equal(bookNode.pendingCasebook,undefined);
 assert.match(bookNode.innerHTML,/1 \/ 27/);
 showBook(null,null);
 assert.equal(bookNode.innerHTML,"");
});

test("f8a workspaces preserve canonical routes and reject unknown suffixes",()=>{
 const context={};vm.createContext(context);
 vm.runInContext(app.slice(app.indexOf("function snowfallViewRoute"),app.indexOf("function applySnowfallWorkspace")),context);
 assert.equal(context.snowfallViewRoute("activities/collectibles").sub,"collectibles");
 assert.equal(context.snowfallViewRoute("home/inventory").route,"home/inventory");
 assert.equal(context.snowfallViewRoute("activities/not-real").sub,"explore");
 assert.equal(context.snowfallViewRoute("staff").page,"staff");
 assert.match(html,/id="hqActivityActions"/);
 assert.match(html,/id="activitiesContent"/);
 assert.match(html,/data-nav="activities\/collectibles"/);
 assert.match(app,/for\(const surface of \[root,el\("hqActivityActions"\)\]\)/);
 assert.match(css,/\[data-workspace\]\[hidden\]\{display:none!important/);
});

test("f8b art, headquarters data and simplified arcade contracts",()=>{
 assert.match(html,/snowfall-ui-art-release" content="2\.9\.10f8b"/);
 assert.match(app,/page-home[^\n]*get\("\/v1\/game\/activities"\)/);
 assert.match(app,/\["playFlakesArt","points",r.snowflakes,"currency"\]/);
 assert.match(app,/\["playPointsArt","currency",score,"points"\]/);
 assert.match(html,/id="arcadeClassic" class="arcade-classic" hidden/);
 assert.doesNotMatch(css,/\.atlas-navigation:has\(\.illustrated-city-atlas:not\(\[hidden\]\)\)[^\n]*\.atlas-location-label\s*\{\s*display\s*:\s*none/);
 assert.match(css,/\.atlas-location-label\{display:flex/);
 for(const name of ["skyline","showcase","ledger"])assert.match(css,new RegExp("workspace_"+name+"\\.webp"));
 const hub=readFileSync(root+"arcade-hub-v299f.js","utf8");
 assert.doesNotMatch(hub,/<input type='search'/);
 assert.doesNotMatch(hub,/Open Classic Arcade<\/button>/);
});


test("v2.9.13 street NPC cards and dialogue render safe accessible actions",()=>{
 const {node,render}=renderer();
 const c={key:"market_trader",name:"Trader <test>",role:"Market trader"};
 const data={people:[{character:c,met:false,topics_heard:0,topics_total:2}],journal:[],met_count:0,conversation:null};
 render({...state,npcs:data},false);
 assert.match(node.innerHTML,/Trader &lt;test&gt;/);
 assert.match(node.innerHTML,/data-adventure='npc_talk' data-target='market_trader'/);
 render({...state,npcs:{...data,conversation:{character:c,text:"Warm lanterns",choices:[{key:"local",label:"Ask",heard:false}]}}},true);
 assert.match(node.innerHTML,/data-adventure='npc_choose' data-target='local' disabled/);
 assert.match(node.innerHTML,/Warm lanterns/);
 assert.match(html,/snowfall-npc-release" content="2\.9\.13"/);
});


test("v2.9.13a scene markers reuse authorized actions and preserve fallback list",()=>{
 const {node,render}=renderer();
 const c={key:"market_trader",name:"Trader <test>",role:"Market trader",image:"/static/adventure-art/portraits/character_market_trader.webp"};
 const data={people:[{character:c,placement:{x:46,y:58},met:true,topics_heard:1,topics_total:2}],journal:[],met_count:1,conversation:null};
 const market={...scene,key:"market",visual:{custom:true,background:"/static/adventure-art/scenes/scene_market.webp"},hotspots:[]};
 const current={...state,scene:market,npcs:data};
 render(current,false);
 assert.match(node.innerHTML,/class='npc-scene-marker npc-met' style='left:46%;top:58%' data-adventure='npc_talk' data-target='market_trader'/);
 assert.match(node.innerHTML,/aria-label='Speak to Trader &lt;test&gt;'/);
 assert.match(node.innerHTML,/class='npc-card'/);
 render(current,true);
 assert.doesNotMatch(node.innerHTML,/class='npc-scene-marker/);
 assert.match(node.innerHTML,/class='npc-card'/);
 render({...current,scene:{...market,visual:{custom:false}}},false);
 assert.doesNotMatch(node.innerHTML,/class='npc-scene-marker/);
 assert.match(node.innerHTML,/class='npc-card'/);
 render({...current,npcs:{...data,conversation:{character:c,text:"Hello",choices:[]}}},false);
 assert.doesNotMatch(node.innerHTML,/class='npc-scene-marker/);
 render({...current,npcs:{...data,people:[{...data.people[0],placement:{x:-1,y:100}}]}},false);
 assert.doesNotMatch(node.innerHTML,/class='npc-scene-marker/);
 assert.match(node.innerHTML,/class='npc-card'/);
 assert.match(html,/snowfall-npc-placement-release" content="2\.9\.13a"/);
 assert.match(css,/\.npc-scene-markers\{[^}]*pointer-events:none/);
 assert.match(css,/\.npc-scene-markers \.npc-scene-marker\{[^}]*min-width:44px/);
});


test("v2.9.13b personality and relationship appear in NPC cards and journal safely",()=>{
 const {node,render}=renderer();
 const c={key:"market_trader",name:"Trader",role:"Market trader"};
 const profile={personality:"Kind <friend>",relationship:{level:"Familiar face",days_met:1,topics:2}};
 const npcs={people:[{character:c,met:true,topics_heard:2,topics_total:3,...profile}],journal:[{...c,...profile}],met_count:1,conversation:null,reputation:{level:"Friendly newcomer",known:1,familiar:1,trusted:0}};
 render({...state,npcs},false);
 assert.match(node.innerHTML,/Familiar face/);
 assert.match(node.innerHTML,/Kind &lt;friend&gt;/);
 assert.match(node.innerHTML,/Friendly newcomer/);
 assert.match(node.innerHTML,/2 \/ 3 topics today/);
 render({...state,npcs:{...npcs,conversation:{character:c,...profile,text:"Hello",choices:[{key:"personal",label:"Personal question",heard:true}]}}},false);
 assert.match(node.innerHTML,/data-adventure='npc_choose' data-target='personal'/);
 assert.match(node.innerHTML,/Personal question · Heard/);
 assert.match(html,/snowfall-npc-relationship-release" content="2\.9\.13b"/);
});


test("v2.9.13c quests show destination tasks, locked controls and read-only archive",()=>{
 const {node,render,bookNode,showBook}=renderer();
 const q={key:"market_trader",title:"Welcome <test>",status:"active",giver:"Trader",destination:"Grand Hotel",return_location:"Winter Market",task:"Deliver notice",can_work:true};
 const npcs={people:[],journal:[],met_count:0,conversation:null,quests:[q]};
 render({...state,npcs},false);
 assert.match(node.innerHTML,/Welcome &lt;test&gt;/);
 assert.match(node.innerHTML,/data-adventure='npc_quest_task' data-target='market_trader'/);
 render({...state,npcs},true);
 assert.match(node.innerHTML,/data-adventure='npc_quest_task' data-target='market_trader' disabled/);
 render({...state,npcs:{...npcs,quests:[{...q,can_work:false}]}},false);
 assert.doesNotMatch(node.innerHTML,/data-adventure='npc_quest_task'/);
 render({...state,npcs:{...npcs,quests:[{...q,status:"completed",reward:"Brass token"}]}},false);
 assert.match(node.innerHTML,/Keepsake: Brass token/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='npc_quest_task'/);
 showBook({days:[],locations:[],trails:[],categories:[],collectibles:[],progress:{},npc_quests:[q]},"101");
 assert.match(bookNode.innerHTML,/Neighbourhood favours/);
 assert.doesNotMatch(bookNode.innerHTML,/data-adventure='npc_quest_task'/);
 assert.match(html,/snowfall-npc-quest-release" content="2\.9\.13c"/);
});


test("v2.9.13c1 allows only exact R2 quest paths and preserves accessible task fallback",()=>{
 const {node,render}=renderer();
 const root="https://pub-4a64d40ff594486598346c74ef331a0f.r2.dev/quests/v2913c1/";
 const q={key:"market_trader",title:"Welcome",status:"active",giver:"Trader",destination:"Grand Hotel",task:"Deliver notice",can_work:true,object_image:root+"objects/market_trader.webp"};
 const npcs={people:[],journal:[],met_count:0,conversation:null,quests:[q]};
 render({...state,npcs},false);
 assert.match(node.innerHTML,/class='quest-object-button' data-adventure='npc_quest_task'/);
 assert.ok(node.innerHTML.includes(q.object_image));
 assert.match(node.innerHTML,/Complete favour task/);
 render({...state,npcs:{...npcs,quests:[{...q,object_image:"https://evil.invalid/objects/market_trader.webp"}]}},false);
 assert.doesNotMatch(node.innerHTML,/evil\.invalid/);
 assert.match(node.innerHTML,/data-adventure='npc_quest_task' data-target='market_trader'/);
 render({...state,npcs:{...npcs,quests:[{...q,object_image:root+"objects/unknown.webp"}]}},false);
 assert.doesNotMatch(node.innerHTML,/unknown\.webp/);
 assert.match(html,/snowfall-quest-art-release" content="2\.9\.13c1"/);
});


test("v2.9.13d schedule directory shows current period, public stops and escaped activities",()=>{
 const {node,render}=renderer();
 const p={character:{key:"market_trader",name:"Trader <test>",role:"Trader"},location:"hotel",location_title:"Grand Hotel",activity:"Delivering <supplies>",offers_favours:false,routine:[{period:"morning",label:"Morning",location_title:"Winter Market",offers_favours:true},{period:"afternoon",label:"Afternoon",location_title:"Grand Hotel",offers_favours:false}]};
 const npcs={period:"afternoon",period_label:"Afternoon",schedule:[p],people:[],journal:[],quests:[]};
 render({...state,npcs},false);
 assert.match(node.innerHTML,/Afternoon in the Winter Underworld/);
 assert.match(node.innerHTML,/Trader &lt;test&gt; · Grand Hotel/);
 assert.match(node.innerHTML,/Delivering &lt;supplies&gt;/);
 assert.match(node.innerHTML,/npc-routine-current'>Afternoon · Grand Hotel/);
 assert.match(node.innerHTML,/Morning · Winter Market · Favours offered/);
 assert.match(node.innerHTML,/No street contacts here right now/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='npc_talk'/);
 render({...state,npcs:{...npcs,people:[{...p,met:true,topics_heard:1,topics_total:3}]}},false);
 assert.match(node.innerHTML,/Favours offered at another stop/);
 assert.match(node.innerHTML,/data-adventure='npc_talk'/);
 assert.match(html,/snowfall-npc-schedule-release" content="2\.9\.13d"/);
});


test("v2.9.13e notebook hides undiscovered outcomes, escapes leads and keeps archive read only",()=>{
 const {node,render,bookNode,showBook}=renderer();
 const r={key:"market_trader",title:"Bell <test>",source:"Trader",location:"Winter Market",lead:"Look <here>",found:false,can_search:true,discovery:"Hidden answer"};
 const npcs={people:[],journal:[],quests:[],rumours:[r]};
 render({...state,npcs},false);
 assert.match(node.innerHTML,/Bell &lt;test&gt;/);
 assert.match(node.innerHTML,/Look &lt;here&gt;/);
 assert.doesNotMatch(node.innerHTML,/Hidden answer/);
 assert.match(node.innerHTML,/data-adventure='npc_rumour_search' data-target='market_trader'/);
 render({...state,npcs},true);
 assert.match(node.innerHTML,/data-adventure='npc_rumour_search' data-target='market_trader' disabled/);
 render({...state,npcs:{...npcs,rumours:[{...r,can_search:false}]}},false);
 assert.doesNotMatch(node.innerHTML,/data-adventure='npc_rumour_search'/);
 render({...state,npcs:{...npcs,rumours:[{...r,found:true}]}},false);
 assert.match(node.innerHTML,/Hidden answer/);
 assert.doesNotMatch(node.innerHTML,/data-adventure='npc_rumour_search'/);
 showBook({days:[],locations:[],trails:[],categories:[],collectibles:[],progress:{},rumours:[r]},"101");
 assert.match(bookNode.innerHTML,/Rumours &amp; secrets/);
 assert.doesNotMatch(bookNode.innerHTML,/Hidden answer|data-adventure='npc_rumour_search'/);
 assert.match(html,/snowfall-rumour-release" content="2\.9\.13e"/);
});


test("v2.9.13f period transitions never retain actionable departed NPCs",()=>{
 const {node,render}=renderer();
 const person=(key,x)=>({character:{key,name:key,role:"Trader"},placement:{x,y:45},met:true,quest_marker:"available"});
 const scene={...state.scene,key:"market",visual:{custom:true,background:"/static/adventure-art/scenes/scene_market.webp"}};
 const base={...state,scene,epoch:"test-epoch",day:1,npcs:{period:"morning",people:[person("florist",30)],journal:[]}};
 render(base,false);
 assert.equal(node.dataset.adventurePeriod,"morning");
 assert.doesNotMatch(node.innerHTML,/npc-arriving|class='npc-departure'/);
 render({...base,npcs:{...base.npcs,period:"afternoon",people:[person("porter",60)]}},false);
 assert.equal(node.dataset.adventurePeriod,"afternoon");
 assert.match(node.innerHTML,/npc-quest-available npc-arriving/);
 assert.match(node.innerHTML,/class='npc-departure' aria-hidden='true'/);
 assert.doesNotMatch(node.innerHTML,/data-target='florist'/);
 assert.match(node.innerHTML,/data-target='porter'/);
 render({...base,epoch:"another-epoch",npcs:{...base.npcs,period:"evening"}},false);
 assert.doesNotMatch(node.innerHTML,/class='npc-departure'/);
 render({...base,phase:"paused"},false);
 assert.equal(node.dataset.adventureLive,"no");
 assert.doesNotMatch(node.innerHTML,/class='npc-departure'/);
 render(null,false);
 assert.equal(node.dataset.adventurePeriod,undefined);
 assert.equal(node.npcMotion,undefined);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.npc-departure\{display:none!important\}/);
 assert.match(css,/html\[data-atmosphere=off\] \.npc-departure/);
 assert.match(html,/snowfall-character-atmosphere-release" content="2\.9\.13f"/);
});


test("v2.9.13g puts local actions first and preserves source order",()=>{
 const {node,render}=renderer();
 const q=(key,status,can_work=false)=>({key,title:key,status,can_work,giver:"Trader",destination:"Winter Market",return_location:"Grand Hotel",task:"Help",reward:"Keepsake"});
 const r=(key,found,can_search)=>({key,title:key,source:"Trader",location:"Winter Market",lead:"Look here",found,can_search,discovery:found?"Found":null});
 const quests=[q("Completed favour","completed"),q("Distant favour","active"),q("Local favour","active",true),q("Return favour","ready")];
 const rumours=[r("Found story",true,false),r("Distant story",false,false),r("Local story",false,true)];
 render({...state,npcs:{people:[],journal:[],quests,rumours}},false);
 assert.ok(node.innerHTML.indexOf("Local favour")<node.innerHTML.indexOf("Return favour"));
 assert.ok(node.innerHTML.indexOf("Return favour")<node.innerHTML.indexOf("Completed favour"));
 assert.ok(node.innerHTML.indexOf("Local story")<node.innerHTML.indexOf("Found story"));
 assert.equal(quests[0].title,"Completed favour");
 assert.equal(rumours[0].title,"Found story");
 assert.match(node.innerHTML,/data-npc-panel='favours'/);
 assert.match(node.innerHTML,/data-npc-panel='rumours'/);
 assert.match(html,/snowfall-underworld-consolidation-release" content="2\.9\.13g"/);
});


test("official investigation explains Winter Hustle rewards without promising Day 1 credit",()=>{
 const {node,render}=renderer();
 const investigation={day:1,title:"Case",intro:"Search",active:true,attempts:0,max_attempts:2,message:"Clue information",clues:[],suspects:[],puzzle:{choices:[]}};
 render({...state,investigation},false,true);
 assert.match(node.innerHTML,/Winter Hustle · Starts Day 2/);
 assert.match(node.innerHTML,/30-second snowball regeneration reduction/);
 assert.match(node.innerHTML,/further 60 seconds/);
 assert.match(node.innerHTML,/Day 1 completions do not qualify/);
 assert.match(node.innerHTML,/five-minute daily reduction cap/);
 assert.doesNotMatch(node.innerHTML,/No official points or prizes/);
 render({...state,investigation:{...investigation,day:2}},false,true);
 assert.match(node.innerHTML,/Winter Hustle/);
 assert.doesNotMatch(node.innerHTML,/Day 1 completions do not qualify/);
 render({...state,investigation},false,false);
 assert.match(node.innerHTML,/No official points or prizes/);
 assert.doesNotMatch(node.innerHTML,/Winter Hustle/);
});
