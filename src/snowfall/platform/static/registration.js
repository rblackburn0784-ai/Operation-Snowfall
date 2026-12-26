"use strict";
const el=id=>document.getElementById(id);
let session=null,config=null,changing=false,entryOpen=false,registered=false,eventState=null,hostAllowed=false;
let directoryData=null,resetBusy=false,inviteDeleteBusy=false;
const say=message=>{el("notice").textContent=message;};
function syncShell(){
 el("guestWelcome").hidden=!!session||entryOpen;
 el("entry").hidden=!!session||!entryOpen;
 el("account").hidden=!session;
 el("staffPanel").hidden=!session?.staff_access;
 el("openEventControl").hidden=!(session?.staff_access&&config?.official_game);
 directoryData=null;el("manualResetUsername").value="";el("temporary").value="";el("directoryPlayers").replaceChildren();el("directoryInvites").replaceChildren();el("directoryCode").value="";el("directorySearch").value="";el("directoryStatus").textContent="Open this section to load the staff directory.";
 registered=false;
 hostAllowed=false;
 el("launchReadiness").hidden=!(session?.staff_access&&config?.official_game);
 el("launchReadinessResults").replaceChildren();
 el("launchReadinessStatus").textContent="Select refresh to inspect the live database.";
 el("enterFullGame").hidden=true;
 el("officialEventControls").hidden=true;
 el("headerEntry").textContent=session?"Your registration":"Sign in";
 window.SnowfallPrizes?.sync(session,config);
}
function openEntry(){
 if(session){el("account").scrollIntoView({block:"start"});return;}
 entryOpen=true;syncShell();el("entryTitle").focus();
}
function closeEntry(){
 entryOpen=false;changing=false;
 for(const id of ["password","newPassword","confirmPassword","replacement","confirmReplacement"])el(id).value="";
 el("change").hidden=true;say("");syncShell();el("guestSignIn").focus();
}
function configureSnow(){
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 let enabled=!reduced;
 try{const saved=localStorage.getItem("snowfall-registration-snow");if(saved!==null)enabled=saved==="on"&&!reduced;}catch{}
 function update(){document.documentElement.dataset.atmosphere=enabled?"on":"off";el("snowToggle").setAttribute("aria-pressed",String(enabled));el("snowToggle").textContent=enabled?"Snow: on":"Snow: off";}
 update();
 el("snowToggle").onclick=()=>{enabled=!enabled&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches;try{localStorage.setItem("snowfall-registration-snow",enabled?"on":"off");}catch{}update();};
}
function clearSecrets(){for(const id of ["password","newPassword","confirmPassword","replacement","confirmReplacement","invite","temporary","inviteUrl"])el(id).value="";changing=false;el("change").hidden=true;}
async function api(path,body,auth=false){
 const headers={Accept:"application/json"};
 if(body!==undefined)headers["Content-Type"]="application/json";
 if(auth&&session){headers["X-Snowfall-CSRF"]=session.csrf;headers["X-Snowfall-Player"]=session.player_id;}
 const response=await fetch(path,{method:body===undefined?"GET":"POST",credentials:"same-origin",cache:"no-store",headers,body:body===undefined?undefined:JSON.stringify(body)});
 const data=await response.json();
 if(!response.ok){const e=Error(typeof data.detail==="string"?data.detail:"Request failed");e.status=response.status;throw e;}
 return data;
}
function form(id,handler){el(id).onsubmit=async event=>{event.preventDefault();const b=event.target.querySelector("button");if(b.disabled)return;b.disabled=true;try{await handler();}catch(e){say(e.message);}finally{b.disabled=false;}};}
async function refresh(){
 try{session=await api("/v1/auth/session");}catch(e){if(e.status!==401)throw e;session=null;}
 if(session)entryOpen=false;
 syncShell();
 if(session){
  el("streetsPanel").hidden=false;
  const p=await api("/v1/game/me",undefined,true);
  registered=!!p.registered;
  el("character").hidden=registered;
  el("characterStatus").textContent=p.registered?"Registered: "+p.mr_username+" · "+p.city:"Choose a character name and home city.";
  if(session.staff_access)await recovery();
 }
 if(config?.official_game)await refreshOfficialEvent();
}
async function signedIn(){clearSecrets();await refresh();say("Signed in. Complete character registration if needed.");}
async function issuePasswordReset(username,manual=false){
 if(!session?.staff_access||resetBusy)return;
 const owner=session.player_id;
 if(!window.confirm("Reset password for "+username+"? Confirm you have independently verified their identity. The old password and all sessions will be revoked."))return;
 resetBusy=true;
 el("temporary").value="";
 try{
  const result=await api("/v1/staff/password-reset",{username,confirmed:true,manual},true);
  if(session?.player_id!==owner||!session?.staff_access)return;
  el("temporary").value=result.temporary_password;
  el("manualResetUsername").value="";
  say("Temporary password issued for "+username+". Share privately; expires in 24 hours. Player must choose a new password.");
  await recovery();
  if(el("registrationDirectory").open)await loadDirectory();
 }finally{resetBusy=false;}
}
async function recovery(){
 if(!session?.staff_access)return;
 const owner=session.player_id;
 const [status,list]=await Promise.all([api("/v1/staff/registration-status",undefined,true),api("/v1/staff/password-requests",undefined,true)]);
 if(session?.player_id!==owner)return;
 hostAllowed=!!status.can_manage_event;
 el("officialEventControls").hidden=!(hostAllowed&&config?.official_game);
 if(config?.official_game&&eventState)officialEventFields();
 el("stats").textContent=status.players+" registered characters · "+status.accounts+" player accounts · "+status.outstanding_invites+" invitations awaiting redemption · "+status.pending_recovery+" recovery requests";
 el("requests").replaceChildren();
 for(const item of list.requests){
  const row=document.createElement("div"),name=document.createElement("span"),button=document.createElement("button");
  name.textContent=item.username+" · "+new Date(item.requested_at).toLocaleString();
  button.textContent="Issue temporary password";button.type="button";
  button.onclick=async()=>{if(session?.player_id!==owner||!session?.staff_access)return;
   button.disabled=true;try{await issuePasswordReset(item.username);}catch(e){say(e.message);}finally{button.disabled=false;}};
  row.append(name,button);el("requests").append(row);
 }
}
function directoryDate(value){return value?new Date(value).toLocaleString("en-GB"):"—";}
function renderDirectory(){
 if(!session?.staff_access||!directoryData)return;
 const q=el("directorySearch").value.trim().toLowerCase(),filter=el("directoryFilter").value;
 function add(root,heading,details){
  const row=document.createElement("article"),title=document.createElement("strong"),body=document.createElement("p");
  title.textContent=heading;body.textContent=details;row.append(title,body);root.append(row);return row;
 }
 const players=el("directoryPlayers"),invites=el("directoryInvites");players.replaceChildren();invites.replaceChildren();
 const matches=values=>values.filter(Boolean).join(" ").toLowerCase().includes(q);
 let pc=0,ic=0;
 for(const p of directoryData.players){
  if(!matches([p.character,p.username,p.city,p.reference,p.kind]))continue;
  const row=add(players,(p.character||p.username||"Unregistered account")+" · "+p.kind,
      "Login: "+(p.username||"Staff Discord")+" · City: "+(p.city||"Not chosen")+" · "+(p.character?"Registered "+directoryDate(p.joined_at):"Character registration pending")+" · Invite: "+(p.reference||"None (staff)")+(p.recovery_required?" · Password reset pending":""));
  if(p.username&&p.kind==="Player"){
   const button=document.createElement("button");button.type="button";button.className="secondary";
   button.textContent="Reset password";
   button.onclick=()=>{if(!session?.staff_access)return;el("manualResetUsername").value=p.username;el("manualResetUsername").scrollIntoView({block:"center"});el("manualResetUsername").focus();};
   row.append(button);
  }
  pc++;
 }
 for(const i of directoryData.invitations){
  if(filter!=="all"&&i.status!==filter)continue;
  if(!matches([i.reference,i.username,i.character,i.city,i.status,i.issuer]))continue;
  const row=add(invites,i.reference+" · "+i.status.toUpperCase(),
      "Issued "+directoryDate(i.issued_at)+" by "+i.issuer+" · Expires "+directoryDate(i.expires_at)+(i.status==="used"?" · Redeemed "+directoryDate(i.redeemed_at)+" · "+(i.character||i.username||"Account created")+(i.character&&i.username?" ("+i.username+")":""):""));ic++;
  if(i.status==="unused"){
   const button=document.createElement("button");button.type="button";button.className="secondary";
   button.textContent="Delete unused invitation";button.disabled=inviteDeleteBusy;
   button.onclick=()=>void deleteInvitation(i.reference,button);row.append(button);
  }
 }
 if(!pc)add(players,"No matching users","");
 if(!ic)add(invites,"No matching invitations","");
 const s=directoryData.summary;
 el("directoryStatus").textContent=s.registered+" registered · "+s.accounts+" player accounts · "+s.used+" used · "+s.unused+" unused · "+s.expired+" expired invitations. Showing "+pc+" users and "+ic+" invitations.";
}
async function loadDirectory(){
 if(!session?.staff_access)return;
 const owner=session.player_id,b=el("directoryRefresh");b.disabled=true;
 try{
  const result=await api("/v1/staff/registration-directory",undefined,true);
  if(session?.player_id!==owner||!session?.staff_access)return;
  if(result.scope!=="OFFICIAL_STAFF_DIRECTORY")throw Error("Unexpected directory response");
  directoryData=result;renderDirectory();
 }catch(e){if(session?.player_id===owner){directoryData=null;el("directoryPlayers").replaceChildren();el("directoryInvites").replaceChildren();el("directoryStatus").textContent=e.message;}}
 finally{b.disabled=false;}
}
async function deleteInvitation(reference,button){
 if(!session?.staff_access||inviteDeleteBusy||button.disabled)return;
 const owner=session.player_id;
 if(!window.confirm("Delete unused invitation "+reference+"? Its link will stop working immediately. Existing accounts are unaffected."))return;
 inviteDeleteBusy=true;button.disabled=true;
 try{
  await api("/v1/staff/invitations/delete",{reference,confirmed:true},true);
  if(session?.player_id!==owner||!session?.staff_access)return;
  el("inviteUrl").value="";
  say("Unused invitation "+reference+" deleted.");
  await loadDirectory();
  await recovery();
 }catch(e){
  if(session?.player_id===owner&&session?.staff_access){say(e.message);await loadDirectory();}
 }finally{
  inviteDeleteBusy=false;
  if(session?.player_id===owner&&session?.staff_access)renderDirectory();
 }
}
async function matchInvitation(){
 const owner=session?.player_id,raw=el("directoryCode").value.trim();el("directoryCode").value="";
 const match=/(?:^|#invite=)(sf-invite-[0-9a-f]{64})$/.exec(raw);
 if(!session?.staff_access||!match){say("Paste a valid invitation code or link.");return;}
 try{
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(match[1]));
  const reference=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("").slice(0,16);
  if(session?.player_id!==owner||!session?.staff_access)return;
  el("directoryFilter").value="all";el("directorySearch").value=reference;
  await loadDirectory();
 }catch(e){say("Could not match invitation locally.");}
}
async function refreshOfficialEvent(){
 if(!config?.official_game)return;
 const data=await api("/v1/event/status");
 eventState=data;
 const active=data.started&&["live","closed","finalized"].includes(data.phase);
 el("enterFullGame").hidden=!(session&&registered&&active);
 el("enterFullGame").textContent=data.phase==="live"?"Enter the Winter Underworld":"View event archive";
 el("officialPlayingStatus").textContent=data.phase==="live"?"The official event is live · Day "+data.day+" / 7":active?"The playing window has closed; browse the archive.":"The event is awaiting official kickoff.";
 el("officialEventStatus").textContent="Phase: "+data.phase+" · "+(data.day?"Day "+data.day+" / 7":"25 December – 1 January");
 if(session?.staff_access)officialEventFields();
}
function officialEventFields(){
 const action=el("officialEventAction").value;
 const phrase=action==="start"?"START OFFICIAL EVENT":"FINALIZE OFFICIAL EVENT";
 el("officialEventPhrase").textContent="Type "+phrase+" exactly.";
 el("officialEventSubmit").disabled=!(session?.staff_access&&hostAllowed&&eventState&&(action==="start"?eventState.can_start:eventState.can_finalize));
}
async function refreshLaunchReadiness(){
 const owner=session?.player_id,b=el("launchReadinessRefresh");
 if(!session?.staff_access||!config?.official_game||b.disabled)return;
 b.disabled=true;
 const status=el("launchReadinessStatus"),root=el("launchReadinessResults");
 status.textContent="Inspecting official production records…";root.replaceChildren();
 try{
  const result=await api("/v1/staff/launch-readiness",undefined,true);
  if(session?.player_id!==owner||!session?.staff_access)return;
  if(result.scope!=="OFFICIAL_READ_ONLY")throw Error("Unexpected readiness report scope");
  status.textContent=(result.status==="blocked"?"Blocked checks require attention.":"Automated checks complete; manual acceptance remains required.")+" · "+result.players+" characters · "+result.eligible+" eligible · "+result.awards+" prizes · "+result.credits+" credits";
  for(const c of result.checks){
   const row=document.createElement("p");row.textContent=c.status.toUpperCase()+" — "+c.label+": "+c.detail;root.append(row);
  }
  const heading=document.createElement("h4");heading.textContent="Manual checks (not automatically verified)";root.append(heading);
  for(const c of result.manual_checks){const row=document.createElement("p");row.textContent="☐ "+c;root.append(row);}
 }catch(e){if(session?.player_id===owner)status.textContent=e.message||"Readiness check failed.";}
 finally{b.disabled=false;}
}
function setup(){
 el("registrationDirectory").ontoggle=()=>{if(el("registrationDirectory").open&&session?.staff_access)void loadDirectory();};
 el("directoryRefresh").onclick=()=>void loadDirectory();
 el("directorySearch").oninput=renderDirectory;el("directoryFilter").onchange=renderDirectory;
 el("directoryMatch").onclick=()=>void matchInvitation();
 el("launchReadinessRefresh").onclick=()=>void refreshLaunchReadiness();
 el("officialEventAction").onchange=officialEventFields;
 form("officialEventForm",async()=>{
  if(!session?.staff_access||!hostAllowed||!config?.official_game)return;
  const action=el("officialEventAction").value,phrase=action==="start"?"START OFFICIAL EVENT":"FINALIZE OFFICIAL EVENT";
  if(el("officialEventConfirm").value!==phrase)throw Error("Type the exact confirmation phrase.");
  if(!window.confirm("Confirm "+action+" of the official event? This is audited and cannot be undone."))return;
  await api("/v1/staff/event",{action,confirmation:phrase,reason:el("officialEventReason").value},true);
  el("officialEventConfirm").value="";await refresh();say("Official event action recorded.");
 });
 el("guestSignIn").onclick=openEntry;el("headerEntry").onclick=openEntry;el("closeEntry").onclick=closeEntry;
 el("guestStreets").onclick=()=>{el("streetsPanel").hidden=false;el("streetsTitle").focus();el("chatOpen").click();};
 el("backFromStreets").onclick=()=>{el("chatClose").click();el("streetsPanel").hidden=true;if(!session&&!entryOpen)el("guestStreets").focus();else el("headerEntry").focus();};
 form("login",async()=>{const r=await api("/v1/auth/player/login",{username:el("username").value.trim(),password:el("password").value});if(r.password_change_required){changing=true;el("change").hidden=false;say("Choose a new password before continuing.");return;}await signedIn();});
 form("signup",async()=>{if(el("newPassword").value!==el("confirmPassword").value)throw Error("Passwords do not match.");await api("/v1/auth/player/register",{username:el("newUser").value.trim(),password:el("newPassword").value,invite:el("invite").value.trim()});await signedIn();});
 form("forgot",async()=>{const r=await api("/v1/auth/player/forgot",{username:el("forgotUser").value.trim()});say(r.message);});
 form("change",async()=>{if(!changing||el("replacement").value!==el("confirmReplacement").value)throw Error("Passwords do not match.");await api("/v1/auth/player/change-temporary",{username:el("username").value.trim(),password:el("password").value,replacement:el("replacement").value});await signedIn();});
 form("character",async()=>{await api("/v1/game/register",{mr_username:el("characterName").value.trim(),city:el("city").value},true);await refresh();say("Registration confirmed. See you at the event!");});
 el("staffLogin").onclick=async()=>{try{const r=await api("/v1/auth/discord/start",{mode:"login"});if(!r.authorize_url?.startsWith("https://discord.com/"))throw Error("Unexpected OAuth destination");location.assign(r.authorize_url);}catch(e){say(e.message);}};
 el("logout").onclick=async()=>{try{await api("/v1/auth/logout",{},true);session=null;entryOpen=false;clearSecrets();await refresh();say("Signed out.");el("guestSignIn").focus();}catch(e){say(e.message);}};
 el("issue").onclick=async()=>{const b=el("issue");if(b.disabled||!session?.staff_access)return;b.disabled=true;try{const r=await api("/v1/staff/invitations",{},true);el("inviteUrl").value=r.url;say("Invitation valid for seven days or one use. Reference: "+r.reference);await recovery();if(el("registrationDirectory").open)await loadDirectory();}catch(e){say(e.message);}finally{b.disabled=false;}};
 form("manualPasswordReset",async()=>{if(!session?.staff_access)return;await issuePasswordReset(el("manualResetUsername").value.trim(),true);});
 el("refresh").onclick=()=>void recovery().catch(e=>say(e.message));
 el("clear").onclick=()=>{el("temporary").value="";};
 el("chatOpen").onclick=()=>{const raw=config?.streets_url||"";try{const url=new URL(raw);if(url.origin!=="https://discord.com"||!/^\/channels\/\d{15,25}\/\d{15,25}$/.test(url.pathname)||url.search||url.hash)throw Error();el("chat").src="https://e.widgetbot.io"+url.pathname;el("chat").hidden=false;el("chatClose").hidden=false;}catch{say("Chat is not configured.");}};
 el("chatClose").onclick=()=>{el("chat").removeAttribute("src");el("chat").hidden=true;el("chatClose").hidden=true;};
}
async function init(){
 try{configureSnow();config=await api("/v1/web/config");if(!config.registration_only&&!config.official_game)throw Error("Official registration is not active.");setup();window.SnowfallPrizes?.setup(api);await refresh();
 el("guestSignIn").disabled=false;el("headerEntry").disabled=false;el("chatOpen").disabled=!config.streets_url;el("guestStreets").disabled=!config.streets_url;
 if(session)el("streetsPanel").hidden=false;
  const match=/^#invite=(sf-invite-[0-9a-f]{64})$/.exec(location.hash);
  if(match&&!session){history.replaceState(null,"",location.pathname+location.search);openEntry();el("inviteDetails").open=true;el("invite").value=match[1];el("newUser").focus();}
  if(location.hash==="#prizes"&&config.prize_centre)el("openPrizeCentre").click();
  if(location.search.includes("login=staff-only")){if(!session)openEntry();say("Discord sign-in is reserved for event staff.");}
  setInterval(()=>{if(document.hidden)return;if(session?.staff_access)void recovery().catch(()=>{});if(config?.official_game)void refreshOfficialEvent().catch(()=>{});},30000);
 }catch(e){say(e.message||"Registration is unavailable.");}
}
document.addEventListener("DOMContentLoaded",()=>void init());
