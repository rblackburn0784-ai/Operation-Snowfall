import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {test} from "node:test";
import vm from "node:vm";
const root=new URL("../src/snowfall/platform/static/",import.meta.url);
const html=readFileSync(new URL("registration.html",root),"utf8");
const css=readFileSync(new URL("registration.css",root),"utf8");
const shared=readFileSync(new URL("app.css",root),"utf8");
const js=readFileSync(new URL("registration.js",root),"utf8");
test("production reuses the original cinematic artwork and atmosphere without gameplay scripts",()=>{
 for(const file of ["snowfall-welcome-f9g2.webp","snowfall-site-icon.webp","snowfall-title.png","snowfall-city-wallpaper.webp","snowfall-header-city.webp"])assert.ok(existsSync(new URL(file,root)),file);
 assert.match(html,/class="topbar has-city-header has-city-title"/);
 assert.match(html,/class="guest-welcome-art" src="\/static\/snowfall-welcome-f9g2.webp"/);
 assert.match(html,/class="has-city-wallpaper registration-shell"/);
 assert.match(html,/class="snow dust-a"/);assert.match(html,/class="snow dust-b"/);
 assert.match(shared,/\.guest-welcome\{/);assert.match(css,/prefers-reduced-motion/);
 assert.doesNotMatch(html,/<script[^>]+src="[^"]*app\.js|arcade-v299|STAGING PLAYGROUND|Closed Alpha/);
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
});
function fixture(hash="",loggedIn=false){
 const nodes=new Map();const calls=[];const focus=[];
 function node(id){if(!nodes.has(id))nodes.set(id,{hidden:false,disabled:false,value:"",textContent:"",open:false,focus(){focus.push(id)},scrollIntoView(){},setAttribute(){},removeAttribute(){},replaceChildren(){},click(){this.onclick?.()},append(){},querySelector(){return {disabled:false}}});return nodes.get(id)}
 const document={getElementById:node,documentElement:{dataset:{}},addEventListener(){},createElement(){return node("dynamic"+nodes.size)}};
 const location={hash,pathname:"/",search:""};
 const fetch=async(path)=>{calls.push(path);let data={},status=200;if(path==="/v1/web/config")data={registration_only:true,streets_url:"https://discord.com/channels/111111111111111/222222222222222"};else if(path==="/v1/auth/session"){status=loggedIn?200:401;data=loggedIn?{player_id:"1",staff_access:false,csrf:"test"}:{};}else if(path==="/v1/game/me")data={registered:false};return {ok:status===200,status,json:async()=>data}};
 const context=vm.createContext({document,window:{matchMedia:()=>({matches:false})},location,history:{replaceState(){location.hash=""}},fetch,URL,setInterval(){},localStorage:{getItem(){return null},setItem(){}}});
 vm.runInContext(js,context);
 return {node,calls,focus,location,run:code=>vm.runInContext(code,context),start:()=>vm.runInContext("init()",context)};
}
test("normal guest sees original splash and can enter or return from registration",async()=>{
 const f=fixture();await f.start();
 assert.equal(f.node("guestWelcome").hidden,false);assert.equal(f.node("entry").hidden,true);
 f.node("guestSignIn").click();assert.equal(f.node("guestWelcome").hidden,true);assert.equal(f.node("entry").hidden,false);
 f.node("password").value="secret";f.node("closeEntry").click();assert.equal(f.node("password").value,"");assert.equal(f.node("guestWelcome").hidden,false);
 f.node("guestStreets").click();assert.equal(f.node("streetsPanel").hidden,false);assert.match(f.node("chat").src,/^https:\/\/e\.widgetbot\.io\/channels\//);
 assert.deepEqual(f.calls,["/v1/web/config","/v1/auth/session"]);
});
test("invitation fragment opens account creation directly and is removed from URL",async()=>{
 const invite="sf-invite-"+"a".repeat(64),f=fixture("#invite="+invite);await f.start();
 assert.equal(f.location.hash,"");assert.equal(f.node("entry").hidden,false);assert.equal(f.node("inviteDetails").open,true);assert.equal(f.node("invite").value,invite);assert.equal(f.node("guestWelcome").hidden,true);assert.equal(f.focus.at(-1),"newUser");
});
test("existing player resumes registration without showing guest splash",async()=>{
 const f=fixture("",true);await f.start();assert.equal(f.node("account").hidden,false);assert.equal(f.node("guestWelcome").hidden,true);assert.equal(f.node("staffPanel").hidden,true);assert.ok(f.calls.includes("/v1/game/me"));
});

test("staff invitation directory uses text rendering and local code hashing",()=>{assert.match(html,/id="registrationDirectory"/);assert.match(js,/crypto\.subtle\.digest\("SHA-256"/);assert.match(js,/\/v1\/staff\/registration-directory/);assert.match(js,/title\.textContent=heading/);assert.match(css,/#enterFullGame\[hidden\]/);});
