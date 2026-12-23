/* Official prize management. The server is authoritative for all results. */
(() => {
"use strict";
const el=id=>document.getElementById(id);
let request=null, owner=null, isStaff=false, data=null, group="overall", generation=0, opened=false;
const status=message=>{el("prizeStatus").textContent=message;};
function line(root,tag,text){const n=document.createElement(tag);n.textContent=text;root.append(n);return n;}
function options(node,items){const previous=node.value;node.replaceChildren();for(const [value,label] of items){const o=document.createElement("option");o.value=value;o.textContent=label;node.append(o);}if(items.some(i=>i[0]===previous))node.value=previous;}
function reward(a){return [a.credits?String(a.credits)+" credits":"",...(a.gifts||[])].filter(Boolean).join(" · ");}
function render(){
 const root=el("prizeRows");root.replaceChildren();
 for(const button of document.querySelectorAll("[data-prize-group]"))button.setAttribute("aria-pressed",String(button.dataset.prizeGroup===group));
 if(!data?.published&&!isStaff){el("prizeSummary").textContent="The prize catalogue is awaiting organiser approval.";return;}
 const awards=data.awards||[],sponsors=data.sponsors||[];
 el("prizeSummary").textContent=(data.published?"Published prize fund":"Draft prize fund")+" · "+awards.length+" awards · "+data.credits+" credits including sponsor reserve, plus gifts.";
 if(group==="sponsors"){
  if(!sponsors.length)line(root,"p","No contributions recorded yet.");
  for(const s of sponsors){const target=awards.find(a=>a.id===s.award_id);line(root,"p",s.donor+": "+reward(s)+" — "+(target?.title||"Unallocated reserve"));}
 }else for(const a of awards.filter(x=>x.group===group)){
  const card=document.createElement("article");card.className="prize-award";root.append(card);
  line(card,"h3",(a.day?"Day "+a.day+" — ":"")+a.title);
  line(card,"p",a.criteria+" · "+(a.city||"All cities"));
  const assigned=sponsors.filter(s=>s.award_id===a.id);
  line(card,"p","Total reward: "+reward({credits:a.credits+assigned.reduce((n,s)=>n+s.credits,0),gifts:[...a.gifts,...assigned.flatMap(s=>s.gifts)]}));
  for(const s of sponsors.filter(s=>s.award_id===a.id))line(card,"p","Sponsored by "+s.donor+": "+reward(s));
  const winner=a.winner||a.provisional;
  line(card,"p",winner?(a.winner?"Locked winner: ":"Provisional: ")+winner.name+" ("+winner.city+") — "+winner.value:"No eligible result yet.");
  line(card,"p","Status: "+(a.status==="pending"?(a.closed?"Closed — awaiting review":"Pending"):a.status));
  if(a.my_rank)line(card,"p","Your current rank: "+a.my_rank);
  if(a.leaders?.length){const details=document.createElement("details");card.append(details);line(details,"summary","Top eligible standings");const list=document.createElement("ol");details.append(list);for(const r of a.leaders)line(list,"li",r.name+" · "+r.city+" · "+r.value);}
 }
 if(isStaff){
  options(el("prizeAward"),[["","Unallocated reserve"],...awards.map(a=>[a.id,a.title])]);
  options(el("prizeContribution"),sponsors.map(s=>[s.id,s.donor+" — "+reward(s)]));
  options(el("prizeMetric"),Object.entries(data.metrics||{}));
  options(el("prizeManualPlayer"),[["","Select eligible player"],...(data.manual_candidates||[]).map(p=>[p.player_id,p.name+" · "+p.city])]);
  const audit=el("prizeAudit");audit.replaceChildren();
  for(const a of data.audit||[])line(audit,"p","#"+a.revision+" · "+a.action+" · "+a.recorded_at_utc+" · "+a.reason);
  fields(false);
 }
}
async function refresh(){
 if(!opened||!request)return;
 const g=++generation;
 try{const next=await request(isStaff?"/v1/staff/prizes":"/v1/prizes",undefined,isStaff);
  if(g!==generation||!opened)return;data=next;render();status("");
 }catch(e){if(g===generation)status(e.message||"Prize standings unavailable.");}
}
function fields(prefill=true){
 const action=el("prizeAction").value;
 const editable=action==="edit"||action==="create",rewardFields=editable||action==="sponsor"||action==="split";
 el("prizeTitleField").hidden=!editable;
 el("prizeRuleFields").hidden=action!=="create";
 el("prizeDonorField").hidden=action!=="sponsor";
 el("prizeContributionField").hidden=!["allocate","split"].includes(action);
 el("prizeManualField").hidden=!(action==="lock"&&data?.awards.find(a=>a.id===el("prizeAward").value)?.metric==="spirit");
 el("prizeRewardFields").hidden=!rewardFields;
 el("prizeAward").disabled=["publish","create","expand_2026"].includes(action);
 if(prefill&&action==="edit"){
  const a=data?.awards.find(a=>a.id===el("prizeAward").value);
  if(a){el("prizeEditTitle").value=a.title;el("prizeCredits").value=a.credits;el("prizeGifts").value=a.gifts.join("\n");}
 }
}
function csvCell(v){let s=String(v??"");if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
function exportCsv(){
 if(!isStaff||!data)return;
 const rows=[["Award","Day","City","Credits","Gifts","Sponsors","Winner","Result","Status"]];
 for(const a of data.awards){const assigned=data.sponsors.filter(s=>s.award_id===a.id);rows.push([a.title,a.day||"Event",a.city,a.credits+assigned.reduce((n,s)=>n+s.credits,0),[...a.gifts,...assigned.flatMap(s=>s.gifts)].join("; "),assigned.map(s=>s.donor).join("; "),a.winner?.name,a.winner?.value,a.status]);}
 for(const s of data.sponsors.filter(s=>!s.award_id))rows.push(["Sponsor reserve","","",s.credits,s.gifts.join("; "),s.donor,"","","unallocated"]);
 const blob=new Blob(["\ufeff"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
 const href=URL.createObjectURL(blob),a=document.createElement("a");a.href=href;a.download="snowfall-prize-distribution.csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
function sync(session,config){
 const nextOwner=session?.player_id||null,nextStaff=!!session?.staff_access;
 if(owner!==nextOwner||isStaff!==nextStaff){generation++;data=null;el("prizeRows").replaceChildren();el("prizeAudit").replaceChildren();el("prizeSummary").textContent="";el("prizeActionForm").reset();}
 owner=nextOwner;isStaff=nextStaff;
 el("openPrizeCentre").hidden=!config?.prize_centre;
 el("prizeAdmin").hidden=!isStaff;
 if(!isStaff)el("prizeAdmin").open=false;
 if(opened)void refresh();
}
function setup(api){
 request=api;
 el("openPrizeCentre").onclick=()=>{opened=true;el("prizeCentre").hidden=false;el("prizeTitle").focus();void refresh();};
 el("prizeClose").onclick=()=>{opened=false;generation++;el("prizeCentre").hidden=true;el("openPrizeCentre").focus();};
 el("prizeRefresh").onclick=()=>void refresh();
 for(const b of document.querySelectorAll("[data-prize-group]"))b.onclick=()=>{group=b.dataset.prizeGroup;if(data)render();};
 el("prizeAction").onchange=()=>fields();el("prizeAward").onchange=()=>fields();
 el("prizeExport").onclick=exportCsv;
 el("prizeActionForm").onsubmit=async event=>{
  event.preventDefault();if(!isStaff||!data)return;
  const action=el("prizeAction").value,b=el("prizeSubmit"),actor=owner,gen=generation;
  if(["publish","expand_2026","lock","approve","paid"].includes(action)&&!window.confirm("Confirm "+action+"? The action is recorded in the prize audit."))return;
  if(b.disabled)return;b.disabled=true;
  try{
   await request("/v1/staff/prizes",{action,revision:data.revision,award_id:el("prizeAward").value,
    manual_player_id:el("prizeManualPlayer").value,title:el("prizeEditTitle").value,metric:el("prizeMetric").value,day:Number(el("prizeDay").value),
    donor:el("prizeDonor").value,sponsor_id:el("prizeContribution").value,credits:Number(el("prizeCredits").value),
    gifts:el("prizeGifts").value.split("\n").map(s=>s.trim()).filter(Boolean),reason:el("prizeReason").value},true);
   if(actor!==owner||!isStaff||gen!==generation)return;
   el("prizeReason").value="";await refresh();status("Prize plan updated.");
  }catch(e){if(actor===owner&&isStaff&&gen===generation)status(e.message||"Action refused.");}finally{b.disabled=false;}
 };
}
window.SnowfallPrizes={sync,setup};
})();
