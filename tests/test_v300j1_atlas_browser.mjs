import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import vm from "node:vm";
const js=readFileSync(new URL("../src/snowfall/platform/static/app.js",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/snowfall/platform/static/app.css",import.meta.url),"utf8");
const ctx=vm.createContext({document:{addEventListener(){}},URL});
vm.runInContext(js,ctx);
const bind=vm.runInContext("bindIllustratedAtlas",ctx);
const render=vm.runInContext("renderIllustratedAtlas",ctx);
const locations=[
 {key:"hotel",title:"Grand Hotel",status:"open",map_region:[[1,1],[2,2],[3,1]]},
 {key:"market",title:"Winter Market",status:"open"},
 {key:"archive",title:"Hidden Hotel Archive",status:"open",map_parent:"hotel"},
 {key:"station",title:"Station",status:"locked",reason:"Opens tomorrow"}
];
function node(key){
 const handlers={},attrs={};
 return {handlers,attrs,value:"",dataset:{atlasRegion:key},classList:{toggle(){}},
  setAttribute(k,v){attrs[k]=v},addEventListener(k,fn){handlers[k]=fn},
  fire(k,e={}){handlers[k]?.(e)}};
}
function atlas(saved=null,disabled=false,rows=locations){
 const regions=rows.filter(r=>!r.map_parent).map(r=>node(r.key)),select=node(),entered=[];
 const preview={innerHTML:"",querySelector(){
  const match=this.innerHTML.match(/<button[^>]*data-adventure='travel' data-target='([^']+)'([^>]*)>/);
  return match?{dataset:{target:match[1]},disabled:match[2].includes("disabled"),click(){entered.push(match[1])}}:null;
 }};
 const map={querySelector:s=>s===".atlas-preview"?preview:select,querySelectorAll:()=>regions};
 const root={atlasSelection:saved,querySelector:()=>map};
 bind(root,rows,disabled,null,null);
 return {root,regions,select,preview,entered};
}
test("mouse can move from hotel to discovered entrance without losing preview",()=>{
 const {root,regions,preview,entered}=atlas();
 regions[0].fire("pointerenter",{pointerType:"mouse"});
 assert.match(preview.innerHTML,/Hidden Hotel Archive/);
 regions[0].fire("pointerleave",{pointerType:"mouse"});
 assert.match(preview.innerHTML,/data-target='archive'/);
 regions[0].fire("click");
 assert.equal(root.atlasSelection.pinned,true);
 assert.deepEqual(entered,[]);
 regions[1].fire("pointerenter",{pointerType:"mouse"});
 assert.match(preview.innerHTML,/data-target='archive'/);
 regions[0].fire("click");
 assert.deepEqual(entered,["hotel"]);
});
test("touch selects then enters; keyboard activates open buildings directly",()=>{
 const {regions,entered}=atlas();
 regions[0].fire("click",{pointerType:"touch"});
 assert.deepEqual(entered,[]);
 regions[0].fire("click",{pointerType:"touch"});
 assert.deepEqual(entered,["hotel"]);
 regions[1].fire("focus");
 regions[1].fire("keydown",{key:"Enter",preventDefault(){}});
 assert.deepEqual(entered,["hotel","market"]);
 regions[2].fire("keydown",{key:"Enter",preventDefault(){}});
 assert.deepEqual(entered,["hotel","market"]);
});
test("location selector can select discovered secret rooms and survive redraw",()=>{
 const a=atlas();
 a.select.value="archive";
 a.select.fire("change");
 assert.match(a.preview.innerHTML,/data-target='archive'/);
 const b=atlas(a.root.atlasSelection);
 assert.equal(b.select.value,"archive");
 assert.match(b.preview.innerHTML,/Hidden Hotel Archive/);
 const c=atlas(a.root.atlasSelection,false,locations.filter(l=>l.key!=="archive"));
 assert.equal(c.root.atlasSelection,null);
 assert.doesNotMatch(c.preview.innerHTML,/Hidden Hotel Archive/);
 const disabled=atlas(a.root.atlasSelection,true);
 assert.match(disabled.preview.innerHTML,/data-target='archive' disabled/);
});
test("location chooser remains visible with illustrated map and only lists supplied locations",()=>{
 assert.doesNotMatch(css,/\.atlas-navigation:has\([^\n]+\.atlas-location-label\{display:none/);
 const markup=render(null,locations,false,null,null);
 assert.match(markup,/Discovered secret locations/);
 assert.match(markup,/value='archive'/);
 assert.doesNotMatch(render(null,locations.filter(l=>l.key!=="archive"),false,null,null),/Hidden Hotel Archive/);
});
