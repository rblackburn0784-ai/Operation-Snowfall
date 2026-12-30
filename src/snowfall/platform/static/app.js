/* Operation Snowfall v2.9.8l — status and resource artwork integration. */
"use strict";
const S={staffRole:null,staffDirectory:null,staffDossier:null,staffSelected:null,staffDirectoryBusy:false,staffDossierBusy:false,staffReviewBusy:false,staffDirectorySeq:0,staffDossierSeq:0,staffLab:null,staffLabPending:false,staffAllowed:false,staffCheckedIdentity:null,staffAccessCheckedAt:0,staffData:null,staffPending:false,staffStale:false,streetsDrawerOpen:false,streetsReturnFocus:null,streetsEmbedUrl:null,streetsChatOpen:false,community:null,communityPending:false,communityStale:false,privateQueued:false,arcade:null,arcadeRun:null,arcadePractice:null,arcadePracticeRuntime:null,arcadeGallery:null,arcadeGalleryRuntime:null,arcadeSafe:null,arcadeSafeRuntime:null,arcadeSnowman:null,arcadeSnowmanRuntime:null,arcadeCatch:null,arcadeCatchRuntime:null,arcadeTrivia:null,arcadeTriviaRuntime:null,arcadeHub:null,arcadeHubRuntime:null,arcadeHubSeq:0,arcadeEpoch:0,arcadeHubPending:false,arcadeHubError:null,arcadeHubClassicInitialised:false,arcadeBoard:null,arcadeBoardSeq:0,activities:null,session:null,me:null,world:null,raid:null,raidVictory:null,confirmedRaidHp:null,combatReport:null,bossRequest:0,bossPending:false,bossStale:false,hq:null,hqClock:0,shop:null,items:[],catalogReady:false,market:{identity:undefined,featured:0,page:0,preview:{},locks:{},saved:[],savedAvailable:true,category:'all',ownership:'all',rarity:'all',collection:'all',effect:'all',sort:'catalogue',search:''},board:[],cities:[],citiesReady:false,territory:null,territoryPending:false,territoryStale:false,territoryRequest:0,territoryDay:'current',citySelected:null,cityStandingsRequest:0,wire:null,wireDay:'current',wireRequest:0,wirePending:false,wireStale:false,connection:'loading',targets:[],targetsReady:false,playIdentity:undefined,playSessionKey:undefined,chosenTarget:false,lastThrow:null,privatePending:false,privateFresh:false,config:null,progress:null,discard:null,verification:null,busy:false,pendingActions:new Map()};
const el=id=>document.getElementById(id);
const txt=(id,v)=>{const node=el(id),value=v==null?"—":String(v);if(node&&node.textContent!==value)node.textContent=value};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=v=>Number(v??0).toLocaleString("en-GB");
/* v2.9.8l: All thresholds are client-side visual stages. They never influence
   resource caps, regeneration, purchases, score ledger or combat decisions. */
const STATUS_ART_ROOT="/art/v290/status/v298l/";
const STATUS_ART_KINDS=Object.freeze(["snowballs","warmth","cold","currency","points"]);
const COLD_LABELS=Object.freeze(["Comfortable","Chilly","Cold","Freezing"]);
function resourceStage(kind,value){
 if(!STATUS_ART_KINDS.includes(kind)||value==null||value===""||!Number.isFinite(Number(value))||Number(value)<0)return null;
 const amount=Number(value);
 if(kind==="warmth"||kind==="cold")return amount>=75?1:amount>=50?2:amount>=25?3:4;
 if(kind==="snowballs")return amount<=2?1:amount<=5?2:amount<=9?3:4; // actual 0–12 ammo cap
 if(kind==="currency")return amount<=24?1:amount<=74?2:amount<=149?3:4;
 return amount<=99?1:amount<=299?2:amount<=599?3:4;
}
function resourceArtUrl(kind,value,stageKind=kind){
 const stage=resourceStage(stageKind,value);
 return stage===null||!STATUS_ART_KINDS.includes(kind)?null:STATUS_ART_ROOT+kind+"_"+stage+".webp";
}
function paintResourceArt(id,kind,value,stageKind=kind){
 const node=el(id);
 if(!node)return;
 const path=resourceArtUrl(kind,value,stageKind);
 if(!path){
  node.classList?.add("hidden");node.removeAttribute?.("src");
  delete node.dataset.stage;delete node.dataset.empty;
  return;
 }
 if(node.getAttribute?.("src")!==path)node.setAttribute?.("src",path);
 node.classList?.remove("hidden");
 node.dataset.stage=String(resourceStage(stageKind,value));
 node.dataset.empty=kind==="snowballs"&&Number(value)===0?"true":"false";
}
function showResourceArtwork(resources,score){
 const r=resources||{};
 for(const [id,kind,value,stageKind] of [
  ["playAmmoArt","snowballs",r.snowballs],["hqAmmoArt","snowballs",r.snowballs],
  ["playWarmthArt","warmth",r.warmth],["hqWarmthArt","warmth",r.warmth],
  ["hqColdArt","cold",r.warmth],
  ["playFlakesArt","points",r.snowflakes,"currency"],
  // HQ artwork follows the requested presentation: crystal snowflakes on
  // the left, gold tokens on the right. Stage thresholds still follow the
  // actual snowflake balance and official score respectively.
  ["hqCurrencyArt","points",r.snowflakes,"currency"],
  ["marketCurrencyArt","points",r.snowflakes,"currency"],
  ["playPointsArt","currency",score,"points"],["hqPointsArt","currency",score,"points"]
 ])paintResourceArt(id,kind,value,stageKind);
 const stage=resourceStage("cold",r.warmth),cold=stage===null?"—":COLD_LABELS[stage-1];
 txt("hqColdLabel","Cold status: "+cold);
}
const CITY_SLUG=Object.freeze({
 "Chicago":"chicago","Detroit":"detroit","Las Vegas":"las_vegas",
 "Los Angeles":"los_angeles","New York":"new_york","Philadelphia":"philadelphia"
});
const COSMETIC_ART=Object.freeze({
 "reward_midnight_station":"/art/v290/cosmetics/backgrounds/reward_midnight_station.webp",
 "reward_cipher_vault":"/art/v290/cosmetics/backgrounds/reward_cipher_vault.webp",
 "reward_secret_archive":"/art/v290/cosmetics/backgrounds/reward_secret_archive.webp",
 "reward_golden_vault":"/art/v290/cosmetics/backgrounds/reward_golden_vault.webp",
 "reward_veteran_lantern":"/art/v290/cosmetics/backgrounds/reward_veteran_lantern.webp",
 "snowy_alley":"/art/v290/cosmetics/backgrounds/snowy_alley.webp",
 "christmas_square":"/art/v290/cosmetics/backgrounds/christmas_square.webp",
 "winter_market":"/art/v290/cosmetics/backgrounds/winter_market.webp",
 "grand_hotel":"/art/v290/cosmetics/backgrounds/grand_hotel.webp",
 "dons_office":"/art/v290/cosmetics/backgrounds/dons_office.webp",
 "ice_frame":"/art/v290/cosmetics/frames/ice_frame.png",
 "gold_frame":"/art/v290/cosmetics/frames/gold_frame.png",
 "holly_frame":"/art/v290/cosmetics/frames/holly_frame.png",
 "snow_trail":"/art/v290/cosmetics/trails/snow_trail.png",
 "candy_trail":"/art/v290/cosmetics/trails/candy_trail.png",
 "goggles":"/art/v290/cosmetics/gear/goggles.png",
 "boots":"/art/v290/cosmetics/gear/boots.png",
 "scarf":"/art/v290/cosmetics/gear/scarf.png",
 "midnight_fedora":"/art/v290/cosmetics/gear/midnight_fedora.png",
 "santa_cap":"/art/v290/cosmetics/gear/santa_cap.png",
 "cranberry_scarf":"/art/v290/cosmetics/gear/cranberry_scarf.png",
 "evergreen_scarf":"/art/v290/cosmetics/gear/evergreen_scarf.png",
 "fur_collar_coat":"/art/v290/cosmetics/gear/fur_collar_coat.png",
 "driving_gloves":"/art/v290/cosmetics/gear/driving_gloves.png",
 "brass_pocket_watch":"/art/v290/cosmetics/gear/brass_pocket_watch.png",
 "holly_brooch":"/art/v290/cosmetics/gear/holly_brooch.png",
 "crystal_lapel_pin":"/art/v290/cosmetics/gear/crystal_lapel_pin.png",
 "gutter_club_badge":"/art/v290/cosmetics/gear/gutter_club_badge.png",
 "ivory_fedora":"/art/v290/cosmetics/gear/ivory_fedora.png",
 "burgundy_cloche":"/art/v290/cosmetics/gear/burgundy_cloche.png",
 "emerald_beret":"/art/v290/cosmetics/gear/emerald_beret.png",
 "frost_trilby":"/art/v290/cosmetics/gear/frost_trilby.png",
 "midnight_top_hat":"/art/v290/cosmetics/gear/midnight_top_hat.png",
 "gilded_crown":"/art/v290/cosmetics/gear/gilded_crown.png",
 "charcoal_trench":"/art/v290/cosmetics/gear/charcoal_trench.png",
 "crimson_peacoat":"/art/v290/cosmetics/gear/crimson_peacoat.png",
 "evergreen_overcoat":"/art/v290/cosmetics/gear/evergreen_overcoat.png",
 "ivory_fur_coat":"/art/v290/cosmetics/gear/ivory_fur_coat.png",
 "navy_greatcoat":"/art/v290/cosmetics/gear/navy_greatcoat.png",
 "gilded_don_coat":"/art/v290/cosmetics/gear/gilded_don_coat.png",
 "wool_mittens":"/art/v290/cosmetics/gear/wool_mittens.png",
 "crimson_mittens":"/art/v290/cosmetics/gear/crimson_mittens.png",
 "black_leather_gloves":"/art/v290/cosmetics/gear/black_leather_gloves.png",
 "ivory_silk_gloves":"/art/v290/cosmetics/gear/ivory_silk_gloves.png",
 "gilded_leather_gloves":"/art/v290/cosmetics/gear/gilded_leather_gloves.png",
 "ivory_scarf":"/art/v290/cosmetics/gear/ivory_scarf.png",
 "midnight_scarf":"/art/v290/cosmetics/gear/midnight_scarf.png",
 "plaid_scarf":"/art/v290/cosmetics/gear/plaid_scarf.png",
 "silk_cravat":"/art/v290/cosmetics/gear/silk_cravat.png",
 "aurora_scarf":"/art/v290/cosmetics/gear/aurora_scarf.png",
 "wool_boots":"/art/v290/cosmetics/gear/wool_boots.png",
 "black_oxfords":"/art/v290/cosmetics/gear/black_oxfords.png",
 "burgundy_boots":"/art/v290/cosmetics/gear/burgundy_boots.png",
 "fur_snow_boots":"/art/v290/cosmetics/gear/fur_snow_boots.png",
 "gilded_brogues":"/art/v290/cosmetics/gear/gilded_brogues.png",
 "round_spectacles":"/art/v290/cosmetics/gear/round_spectacles.png",
 "tortoise_spectacles":"/art/v290/cosmetics/gear/tortoise_spectacles.png",
 "silver_aviators":"/art/v290/cosmetics/gear/silver_aviators.png",
 "snow_blind_goggles":"/art/v290/cosmetics/gear/snow_blind_goggles.png",
 "gold_monocle":"/art/v290/cosmetics/gear/gold_monocle.png",
 "candy_cane_pin":"/art/v290/cosmetics/gear/candy_cane_pin.png",
 "silver_tie_clip":"/art/v290/cosmetics/gear/silver_tie_clip.png",
 "ruby_brooch":"/art/v290/cosmetics/gear/ruby_brooch.png",
 "pearl_pin":"/art/v290/cosmetics/gear/pearl_pin.png",
 "diamond_snowflake":"/art/v290/cosmetics/gear/diamond_snowflake.png",
 "railway_courier":"/art/v290/portraits/railway_courier_m.png",
 "railway_courier_f":"/art/v290/portraits/railway_courier_f.png",
 "speakeasy_boss":"/art/v290/portraits/speakeasy_boss_m.png",
 "speakeasy_boss_f":"/art/v290/portraits/speakeasy_boss_f.png",
 "winter_socialite":"/art/v290/portraits/winter_socialite_m.png",
 "winter_socialite_f":"/art/v290/portraits/winter_socialite_f.png",
 "frost_agent":"/art/v290/portraits/frost_agent_m.png",
 "frost_agent_f":"/art/v290/portraits/frost_agent_f.png",
 "midnight_banner":"/art/v290/cosmetics/banners/midnight_banner.png",
 "aurora_banner":"/art/v290/cosmetics/banners/aurora_banner.png",
 "gilded_banner":"/art/v290/cosmetics/banners/gilded_banner.png",
 "noir_detective":"/art/v290/portraits/noir_detective_m.webp",
 "winter_enforcer":"/art/v290/portraits/winter_enforcer_m.webp",
 "frost_spectre":"/art/v290/portraits/frost_spectre_m.webp",
 "recruit_f":"/art/v290/portraits/recruit_f.webp",
 "noir_detective_f":"/art/v290/portraits/noir_detective_f.webp",
 "winter_enforcer_f":"/art/v290/portraits/winter_enforcer_f.webp",
 "frost_spectre_f":"/art/v290/portraits/frost_spectre_f.webp"
});
// Product thumbnails and featured Market art continue to use COSMETIC_ART.
 // The equipped avatar/fitting-room illustration uses the player's supplied
 // transparent neck-wrapped design. Both map to the same existing cosmetic key.
const WORN_COSMETIC_ART=Object.freeze({
 "scarf":"/art/v290/cosmetics/gear/scarf_worn.png"
});
// Calibration is trusted JSON generated by the server from a checksum-pinned ZIP.
const CINEMATIC_CONFIG=globalThis.SNOWFALL_CINEMATIC_WARDROBE||null;
const CINEMATIC_KEYS=new Set(CINEMATIC_CONFIG?.keys||[]);
const CINEMATIC_FIT=CINEMATIC_CONFIG?.fit||null;
const CINEMATIC_LAYOUTS=CINEMATIC_CONFIG?.layouts||null;
const CINEMATIC_POLISHED=CINEMATIC_CONFIG?.calibration_release==='2.9.12c4'||CINEMATIC_CONFIG?.calibration_release==='2.9.16-ALPHA2'||CINEMATIC_CONFIG?.calibration_release==='2.9.16-ALPHA2b'||CINEMATIC_CONFIG?.calibration_release==='2.9.16-ALPHA2c'||CINEMATIC_CONFIG?.calibration_release==='2.9.16-ALPHA2d'||CINEMATIC_CONFIG?.calibration_release==='2.9.16-ALPHA2e'||CINEMATIC_CONFIG?.calibration_release==='2.9.16-ALPHA2f'||CINEMATIC_CONFIG?.calibration_release==='2.9.16-ALPHA2g';
function cinematicPath(src){
 if(!CINEMATIC_CONFIG||!src)return src;
 if(src.startsWith("/art/v290/portraits/"))return CINEMATIC_CONFIG.prefix+src.slice("/art/v290".length);
 return src;
}
function cosmeticProductArt(key){
 if(CINEMATIC_KEYS.has(key))return CINEMATIC_CONFIG.prefix+"/cosmetics/gear/"+key+".png";
 return cinematicPath(COSMETIC_ART[key]||null);
}
function wornCosmeticArt(key){
 if(CINEMATIC_KEYS.has(key)){
  const revision=["2.9.16-ALPHA2b","2.9.16-ALPHA2c","2.9.16-ALPHA2d","2.9.16-ALPHA2e","2.9.16-ALPHA2f","2.9.16-ALPHA2g"].includes(CINEMATIC_CONFIG.calibration_release)&&HQ_SLOTS.coat.includes(key)?"?v=2916alpha2b":"";
  return CINEMATIC_CONFIG.prefix+"/cosmetics/gear/"+key+"_worn.png"+revision;
 }
 return cinematicPath(WORN_COSMETIC_ART[key]||COSMETIC_ART[key]||null);
}
const HQ_SLOTS=Object.freeze({
 portrait:["noir_detective","winter_enforcer","frost_spectre","recruit_f","noir_detective_f","winter_enforcer_f","frost_spectre_f","railway_courier","railway_courier_f","speakeasy_boss","speakeasy_boss_f","winter_socialite","winter_socialite_f","frost_agent","frost_agent_f"],
 frame:["ice_frame","gold_frame","holly_frame"],
 banner:["midnight_banner","aurora_banner","gilded_banner"],
 gear:["goggles","boots","scarf"],
 trail:["snow_trail","candy_trail"],
 background:["snowy_alley","christmas_square","winter_market","grand_hotel","dons_office","reward_midnight_station","reward_cipher_vault","reward_secret_archive","reward_golden_vault","reward_veteran_lantern"],coat:["fur_collar_coat","charcoal_trench","crimson_peacoat","evergreen_overcoat","ivory_fur_coat","navy_greatcoat","gilded_don_coat"],footwear:["boots","wool_boots","black_oxfords","burgundy_boots","fur_snow_boots","gilded_brogues"],gloves:["driving_gloves","wool_mittens","crimson_mittens","black_leather_gloves","ivory_silk_gloves","gilded_leather_gloves"],neckwear:["scarf","cranberry_scarf","evergreen_scarf","ivory_scarf","midnight_scarf","plaid_scarf","silk_cravat","aurora_scarf"],eyewear:["goggles","round_spectacles","tortoise_spectacles","silver_aviators","snow_blind_goggles","gold_monocle"],hat:["midnight_fedora","santa_cap","ivory_fedora","burgundy_cloche","emerald_beret","frost_trilby","midnight_top_hat","gilded_crown"],accessory:["brass_pocket_watch","holly_brooch","crystal_lapel_pin","gutter_club_badge","candy_cane_pin","silver_tie_clip","ruby_brooch","pearl_pin","diamond_snowflake"]
});
const LEGACY_GEAR_APPEARANCE=Object.freeze({goggles:"eyewear",boots:"footwear",scarf:"neckwear"});
const CLOTHING_SLOTS=Object.freeze(["background","coat","footwear","gloves","neckwear","eyewear","hat","accessory"]);
function previewSlot(item){return LEGACY_GEAR_APPEARANCE[item?.key]||item?.category;}
function layerVisible(slot,layers){
 if(slot!=="gear")return true;
 const physical=LEGACY_GEAR_APPEARANCE[layers.gear?.key];
 return !physical||!layers[physical]?.key;
}
function ownedEquipped(wardrobe,slot){
 const key=wardrobe?.equipped?.[slot];
 return Array.isArray(wardrobe?.unlocked)&&wardrobe.unlocked.includes(key)&&
     HQ_SLOTS[slot]?.includes(key)?key:null;
}
function profileLayers(wardrobe){
 const layers={};
 for(const slot of Object.keys(HQ_SLOTS)){
  const key=ownedEquipped(wardrobe,slot);
  layers[slot]={key,src:key?wornCosmeticArt(key):slot==="portrait"?cinematicPath("/art/v290/portraits/recruit_m.webp"):null};
 }
 return layers;
}
const MARKET_TRAIL_NAMES=Object.freeze({snow_trail:"Snowstorm Trail",candy_trail:"Candy Cane Trail"});
function cosmeticName(key){return S.items.find(item=>item.key===key)?.name||
    MARKET_TRAIL_NAMES[key]||(key?key.split("_").map(word=>word[0].toUpperCase()+word.slice(1)).join(" "):"None");}
// Portrait landmarks measured on the original 530 × 549 artwork.
 // Coordinates use the square cover crop (9.5 source pixels removed top/bottom).
const PORTRAIT_FIT=Object.freeze({
 recruit:{eyes:[53.2,22.9,34,9],neck:[50.5,39.7,40]},
 recruit_f:{eyes:[55.8,24.4,32,5],neck:[51.8,45,38]},
 noir_detective:{eyes:[54,22.1,34,10],neck:[51.3,39.5,40]},
 noir_detective_f:{eyes:[55.5,24,32,1],neck:[51.5,43.8,38]},
 winter_enforcer:{eyes:[53.6,19.4,36,7],neck:[50.5,35.3,43]},
 winter_enforcer_f:{eyes:[55,23,33,6],neck:[51.7,41.2,39]},
 frost_spectre:{eyes:[54,22.3,34,11],neck:[51.7,39,40]},
 frost_spectre_f:{eyes:[55.7,24.6,32,5],neck:[52.2,44.1,38]},
 railway_courier:{eyes:[50,33.3,26,0],neck:[50,56,34]},
 railway_courier_f:{eyes:[50,33.3,26,0],neck:[50,56,34]},
 speakeasy_boss:{eyes:[50,33.3,26,0],neck:[50,56,34]},
 speakeasy_boss_f:{eyes:[50,33.3,26,0],neck:[50,56,34]},
 winter_socialite:{eyes:[50,33.3,26,0],neck:[50,56,34]},
 winter_socialite_f:{eyes:[50,33.3,26,0],neck:[50,56,34]},
 frost_agent:{eyes:[50,33.3,26,0],neck:[50,56,34]},
 frost_agent_f:{eyes:[50,33.3,26,0],neck:[50,56,34]}
});
function cosmeticPlacement(portrait,gear,framed,displayGear=false,studioPlacement=null){
 const p=Object.hasOwn(PORTRAIT_FIT,portrait)?PORTRAIT_FIT[portrait]:PORTRAIT_FIT.recruit;
 // Keep faces, gear and trails aligned after reducing the portrait size inside
 // the original frame artwork. These proportions match CSS portrait insets.
 const inset=framed?10:4,scale=(100-2*inset)/100;
 const point=n=>+(inset+n*scale).toFixed(3),size=n=>+(n*scale).toFixed(3);
 const layout=CINEMATIC_LAYOUTS?.[framed?"framed":"unframed"];
 const calibrated=studioPlacement||(layout?.[portrait]||layout?.recruit)?.[gear];
 if(calibrated){
  const [x,y,w,h,ax,ay,a,z]=calibrated;
  const origin=(ax*100)+"% "+(ay*100)+"%";
  let clipPath="";
  if(CINEMATIC_POLISHED&&framed&&HQ_SLOTS.coat.includes(gear)){
   const [l,t,r,b]=CINEMATIC_CONFIG.coat_window||[6,5,94,95],left=x-w*ax,top=y-h*ay;
   const pct=v=>Math.max(0,Math.min(100,v)).toFixed(3)+"%";
   clipPath="inset("+[pct((t-top)/h*100),pct((left+w-r)/w*100),pct((top+h-b)/h*100),pct((l-left)/w*100)].join(" ")+")";
  }
  return {left:x,top:y,width:w,height:h,origin,zIndex:z,clipPath,transform:"translate("+(-ax*100)+"%,"+(-ay*100)+"%) rotate("+a+"deg)"};
 }
 if(CINEMATIC_POLISHED&&(gear==="snow_trail"||gear==="candy_trail")){
  const [x,y,w]=displayGear?[54,66,27]:[66,61,30];
  return {left:x,top:y,width:w,height:w,zIndex:CINEMATIC_CONFIG.trail_z||9,transform:"none"};
 }
 const measured=(CINEMATIC_FIT?.[portrait]||CINEMATIC_FIT?.recruit)?.[gear];
 if(measured){const [x,y,w,ax,ay,a]=measured;return {left:point(x),top:point(y),width:size(w),transform:"translate("+(-ax*100)+"%,"+(-ay*100)+"%) rotate("+a+"deg)"};}
 const [ex,ey,ew,angle]=p.eyes,[nx,ny,nw]=p.neck;
 if(HQ_SLOTS.eyewear.includes(gear))return {left:point(ex),top:point(ey),width:size(ew),transform:"translate(-50%,-49%) rotate("+angle+"deg)"};
 // The worn scarf is tightly cropped transparent art with an opening for the
 // neck. Its top edge starts just below the chin; the hanging tails follow the
 // coat naturally. Catalogue images never use this transform.
 if(gear==="scarf")return {left:point(nx),top:point(ny+3.5),width:size(nw*.9),transform:"translateX(-50%)"};
 if(HQ_SLOTS.hat.includes(gear))return {left:point(ex),top:point(ey-10),width:size(48),transform:"translate(-50%,-50%) rotate("+angle+"deg)"};
 if(HQ_SLOTS.neckwear.includes(gear))return {left:point(nx),top:point(ny-1),width:size(nw*.94),transform:"translateX(-50%)"};
 if(HQ_SLOTS.coat.includes(gear))return {left:point(nx),top:point(ny+1),width:size(93),transform:"translateX(-50%)"};
 if(HQ_SLOTS.accessory.includes(gear))return {left:point(nx+20),top:point(Math.min(ny+27,78)),width:size(24),transform:"translate(-50%,-50%)"};
 if(HQ_SLOTS.gloves.includes(gear))return {left:point(6),top:point(46),width:size(28),transform:"none"};
 if(HQ_SLOTS.footwear.includes(gear))return {left:point(7),top:point(67),width:size(26),transform:"none"};
 if(gear==="snow_trail"||gear==="candy_trail")return {left:point(66),top:point(61),width:size(30),transform:"none"};
 return null;
}
function alignProfileLayer(node,placement){
 for(const prop of ["left","top","width"])node.style[prop]=placement?placement[prop]+"%":"";
 node.style.height=placement?(Number.isFinite(placement.height)?placement.height+"%":"auto"):"";
 node.style.transform=placement?placement.transform:"";
 node.style.transformOrigin=placement?.origin||"";
 node.style.zIndex=Number.isFinite(placement?.zIndex)?String(placement.zIndex):"";
 node.style.clipPath=placement?.clipPath||"";
}
/* The decorated edges of Market banners are not usable writing space.
   These ratios describe their central ribbon, NOT the full PNG bounding box. */
const BANNER_NAME_SAFE_WIDTH=Object.freeze({
 none:.94,midnight_banner:.38,aurora_banner:.37,gilded_banner:.34
});
function fitBannerName(prefix){
 const node=el(prefix+"BannerText"),well=el(prefix+"BannerWell");
 if(!node?.style)return;
 // Never use overflow clipping: it used to silently erase the end of names.
 node.style.fontSize="";
 node.style.overflow="";
 node.style.transform="";
 const banner=well?.dataset?.banner||"none";
 const ratio=BANNER_NAME_SAFE_WIDTH[banner]||BANNER_NAME_SAFE_WIDTH.none;
 const containerWidth=well?.clientWidth||0;
 const available=containerWidth>0?containerWidth*ratio:node.clientWidth||0;
 if(typeof window==="undefined"||typeof window.getComputedStyle!=="function"||
     !Number.isFinite(available)||available<=0)return;
 let size=parseFloat(window.getComputedStyle(node).fontSize);
 if(!Number.isFinite(size)||size<=0)return;
 for(let pass=0;pass<8&&node.scrollWidth>available+.5;pass++){
  const smaller=Math.max(8,size*Math.min(.98,available/node.scrollWidth)*.975);
  if(smaller>=size-.01)break;
  size=smaller;
  node.style.fontSize=size.toFixed(2)+"px";
 }
 // Long character names remain whole and centred even at narrow widths.
 if(node.scrollWidth>available+.5){
  node.style.transform="scaleX("+Math.max(.15,available/node.scrollWidth*.98).toFixed(3)+")";
 }
}
function fitVisibleBannerNames(){
 for(const name of ["hq","fit","rival","alleyPlayer"])fitBannerName(name);
}
function collectorBackdrop(key){
 return HQ_SLOTS.background.includes(key)?COSMETIC_ART[key]:null;
}
function renderCollectorBackdrop(prefix,key){
 const src=collectorBackdrop(key);
 const card=el(prefix+"Collector")||el(prefix+"Appearance");
 if(!card)return;
 const office=card.querySelector?.(".collector-office");
 if(office){
  const next=src||"/art/v290/cosmetics/backgrounds/headquarters.webp";
  if(office.getAttribute("src")!==next)office.setAttribute("src",next);
 }else if(card.style){
  card.style.backgroundImage=src?'linear-gradient(#08182738,#08182776),url("'+src+'")':"";
 }
 if(card.dataset)card.dataset.backdrop=src?key:"default";
}
function renderProfileLayers(prefix,layers,displayName="Winter player"){
 const framed=!!layers.frame.key,portrait=layers.portrait.key||"recruit";
 const well=el(prefix+"PortraitWell"),bannerWell=el(prefix+"BannerWell");
 if(!well||!bannerWell)return;
 well.classList.toggle("has-frame",framed);well.dataset.portrait=portrait;
 well.classList.toggle("cinematic-calibrated",!!CINEMATIC_LAYOUTS);
 well.classList.toggle("cinematic-polished",CINEMATIC_POLISHED);
 const displayGear=["footwear","gloves","gear"].some(slot=>layers[slot]?.key&&layerVisible(slot,layers)&&["footwear","gloves"].some(kind=>HQ_SLOTS[kind].includes(layers[slot].key)));
 well.dataset.displayGear=String(!!CINEMATIC_LAYOUTS&&displayGear);
 well.dataset.trail=layers.trail.key||"none";
 renderCollectorBackdrop(prefix,layers.background?.key);
 bannerWell.classList.remove("hidden");
 bannerWell.classList.toggle("has-banner",!!layers.banner.key);
 bannerWell.dataset.banner=layers.banner.key||"none";
 txt(prefix+"BannerText",displayName);
 fitBannerName(prefix);
 // Layout may not have settled yet when switching tabs or the Market preview;
 // follow up in the next animation frame using the actual available width.
 if(typeof requestAnimationFrame==="function"){
  requestAnimationFrame(()=>fitBannerName(prefix));
 }
 for(const slot of Object.keys(layers)){
  const id=slot[0].toUpperCase()+slot.slice(1),node=el(prefix+id),layer=layers[slot];
  if(!node)continue;
  // The scene is already applied to the collector surroundings. Avoid a second copy under the opaque portrait.
  if(layer.src&&layerVisible(slot,layers)&&!(slot==="background"&&(el(prefix+"Collector")||el(prefix+"Appearance")))){
   if(node.getAttribute("src")!==layer.src)node.setAttribute("src",layer.src);
   node.classList.remove("hidden");
  }else{node.classList.add("hidden");node.removeAttribute("src")}
  node.dataset.cosmetic=layer.key||"";
  if(slot==="gear"||slot==="trail"||CLOTHING_SLOTS.includes(slot))alignProfileLayer(node,cosmeticPlacement(portrait,layer.key,framed,displayGear));
  const name=layer.key?cosmeticName(layer.key):slot==="portrait"?"Recruit":"None";
  if(slot==="portrait")node.alt=displayName+" · "+name+" profile";
  txt(prefix+id+"Name",name);
 }
}
function showWardrobe(){
 const wardrobe=marketWardrobe();
 renderProfileLayers("hq",profileLayers(wardrobe),wardrobe?S.me?.mr_username||"Your character":"Your character");
 txt("hqWardrobeStatus",wardrobe?
     fmt(wardrobe.unlocked?.length||0)+(S.config?.official_game?" cosmetics owned":" cosmetics owned · shared with Discord"):
     "Wardrobe not loaded — refresh to check equipped cosmetics.");
}

/* PvP preview uses the eligible rival's server-supplied equipped items, never
   the viewer's wardrobe or client-side Market try-on selections. */
function rivalWardrobe(appearance){
 const equipped={},unlocked=[];
 if(appearance&&typeof appearance==="object"&&!Array.isArray(appearance)){
  for(const slot of Object.keys(HQ_SLOTS)){
   const key=appearance[slot];
   if(HQ_SLOTS[slot].includes(key)&&Object.hasOwn(COSMETIC_ART,key)){
    equipped[slot]=key;if(!unlocked.includes(key))unlocked.push(key);
   }
  }
 }
 return {unlocked,equipped};
}
function alleyPlayerProfile(session,me,shop){
 if(!session||!me?.registered||String(session.player_id)!==String(me.player_id))return null;
 const wardrobe=Array.isArray(shop?.unlocked)?shop:null;
 return {name:me.mr_username||"Your character",city:me.city||"",wardrobe,layers:profileLayers(wardrobe)};
}
function showAlleyPlayer(){
 const card=el("alleyPlayerAppearance"),empty=el("alleyPlayerEmpty");
 if(!card||!empty)return;
 const profile=alleyPlayerProfile(S.session,S.me,S.shop);
 card.classList.toggle("hidden",!profile);empty.classList.toggle("hidden",!!profile);
 if(!profile)return;
 renderProfileLayers("alleyPlayer",profile.layers,profile.name);
 txt("alleyPlayerVisualStatus",(profile.city?profile.city+" · ":"")+(profile.wardrobe?"Equipped appearance":"Wardrobe unavailable · recruit preview"));
}
function showRivalAppearance(selected){
 if(!el("rivalAppearance"))return;
 const appearance=el("rivalAppearance"),target=selected?String(selected.player_id):"";
 if(appearance.dataset.target!==target){
  clearCombatEffect("throw");
  appearance.dataset.target=target;
 }
 appearance.classList.toggle("hidden",!selected);
 el("rivalEmpty")?.classList.toggle("hidden",!!selected);
 if(!selected)return;
 const wardrobe=rivalWardrobe(selected.appearance),layers=profileLayers(wardrobe);
 renderProfileLayers("rival",layers,selected.mr_username);
 const equipped=[...new Set(Object.values(layers).filter(layer=>layer.key).map(layer=>cosmeticName(layer.key)))];
 txt("rivalVisualStatus",equipped.length
  ?"Equipped: "+equipped.join(" · "):"Default recruit outfit · no equipped cosmetics");
}
const THROW_STYLE_NAMES=Object.freeze({quick:"Quick Shot",standard:"Standard Throw",power:"Power Shot",golden:"Golden Snowball"});
const THROW_STYLE_PRESENTATION=Object.freeze({quick:"Fast, low flight",standard:"Balanced arc",power:"Heavy, high arc",golden:"Golden flight and sparks"});
function equippedCombatTrail(session,me,shop){
 return session&&me?.registered&&String(session.player_id)===String(me.player_id)?ownedEquipped(shop,"trail"):null;
}
function showSnowballLoadout(style){
 const well=el("alleyLoadoutIcon");
 if(!well)return;
 const trail=equippedCombatTrail(S.session,S.me,S.shop);
 const title=Object.hasOwn(THROW_STYLE_NAMES,style)?THROW_STYLE_NAMES[style]:THROW_STYLE_NAMES.standard;
 well.dataset.trail=trail||"none";
 well.dataset.style=Object.hasOwn(THROW_STYLE_NAMES,style)?style:"standard";
 const trailArt=el("alleyLoadoutTrail");
 if(trailArt){
  trailArt.classList.toggle("hidden",!trail);
  if(trail)trailArt.setAttribute("src",COSMETIC_ART[trail]);
  else trailArt.removeAttribute("src");
 }
 txt("alleyLoadoutName","Your snowball · "+title);
 const addon=trail?cosmeticName(trail)+" equipped from Winter Market":
    S.shop?"Default snowball · equip a Snowstorm or Candy Cane Trail in Winter Market":
    "Equip a Snowstorm or Candy Cane Trail in Winter Market";
 const golden=style==="golden"&&Number(S.progress?.inventory?.golden||0)<1;
 txt("alleyLoadoutDetail",THROW_STYLE_PRESENTATION[well.dataset.style]+" · "+addon+(golden?" · Golden Snowball required in inventory":""));
 const ball=el("alleyPlayerPortraitWell");if(ball)ball.dataset.throwStyle=well.dataset.style;
}
const MEDALS=Object.freeze(["first_flurry","deadeye","rival_hunter","critical_ace","knockout_artist","don_destroyer","boss_regular","fort_breaker","quest_master","gift_collector","golden_legend","seven_days","cocoa_club","first_style","collector","full_outfit"]);
const RARITIES=["Common","Uncommon","Rare","Epic","Legendary"];
function hqPercent(value,cap){
 if(value==null||!(Number(cap)>0)||!Number.isFinite(Number(value)))return 0;
 return Math.min(100,Math.max(0,Number(value)*100/Number(cap)));
}
function hqTimer(value,phase,now){
 if(phase==="paused")return "Paused";
 if(phase!=="live"||!value)return "—";
 const until=Date.parse(value);
 if(!Number.isFinite(until))return "—";
 const seconds=Math.ceil((until-now)/1000);
 if(seconds<=0)return "Refresh due";
 const d=Math.floor(seconds/86400),h=Math.floor(seconds/3600)%24,m=Math.floor(seconds/60)%60,s=seconds%60;
 return (d?d+"d ":"")+(d||h?h+"h ":"")+String(m).padStart(2,"0")+"m "+String(s).padStart(2,"0")+"s";
}
function updateHqTimers(){
 updateDailyTrackerClock();
 if(!S.session||!S.hq?.registered)return;
 const now=Date.now()+S.hqClock;
 for(const key of ["snowball","warmth","throw","reset","knockout","shield"])
  txt("hqTimer"+key[0].toUpperCase()+key.slice(1),hqTimer(S.hq.timers?.[key],S.hq.phase,now));
 if(S.hq.timers?.arena&&S.hq.phase==="live")
  txt("hqArenaState",Date.parse(S.hq.timers.arena)>now?"Arena active · "+hqTimer(S.hq.timers.arena,S.hq.phase,now):"Arena status expired · refresh");
}
function hqMedal(t,featured=false){
 if(!MEDALS.includes(t.key))return "";
 const rarity=RARITIES.includes(t.rarity)?t.rarity:"Common",earned=t.unlocked===true;
 return "<article class='hq-medal "+(earned?"earned":"locked")+"' data-rarity='"+rarity+"'>"+
 "<img loading='lazy' src='/art/v290/trophies/medals/"+t.key+".png' alt=''>"+
 "<div><strong>"+esc(t.badge)+"</strong><small>"+esc(rarity)+" · "+(earned?"Earned":"Locked")+"</small>"+
 (featured?"":"<p>"+esc(t.description)+"</p><div class='hq-meter'><span style='width:"+hqPercent(t.progress,t.target)+"%'></span></div><small>"+fmt(t.progress)+" / "+fmt(t.target)+"</small>")+"</div></article>";
}
function showHq(){
 const h=S.session&&S.me?.registered&&S.hq?.registered?S.hq:null;
 const quests=h&&Array.isArray(h.quests)?h.quests:[],trophies=h&&Array.isArray(h.trophies)?h.trophies.filter(t=>MEDALS.includes(t.key)):[];
 const earned=trophies.filter(t=>t.unlocked===true);
 const rarity=h&&RARITIES.includes(h.rarity)?h.rarity:"Common";
 el("hqCollector").dataset.rarity=rarity;
 txt("hqPlayerTitle",h?.title||"Title unavailable");
 txt("hqRarity",h?rarity+" style":"Style unavailable");
 txt("hqRank",h?.rank!=null?"#"+fmt(h.rank):"—");
 txt("hqDailyPoints",h?.daily_points==null?"—":fmt(h.daily_points));
 txt("hqPhase",S.me?.phase?String(S.me.phase).toUpperCase()+" · "+(S.me.day?"Day "+S.me.day+" of 7":"Awaiting event"):"Awaiting event");
 const cap=h?.caps||{};
 el("hqAmmoMeter").style.width=hqPercent(S.me?.resources?.snowballs,cap.snowballs)+"%";
 el("hqWarmthMeter").style.width=hqPercent(S.me?.resources?.warmth,cap.warmth)+"%";
 el("hqPvpMeter").style.width=hqPercent(h?.today_pvp,cap.pvp)+"%";
 txt("hqPvpValue",h?.today_pvp!=null?fmt(h.today_pvp)+" / "+fmt(cap.pvp)+" pts":"—");
 txt("hqArenaState",!h?"Arena status unavailable":h.phase==="paused"?"Event paused":h.phase!=="live"?"Arena not open":h.timers?.arena?"Checking arena timer…":"Arena inactive — enter Snowball Alley");
 for(const key of ["snowball","warmth","throw","reset","knockout","shield"])
  txt("hqTimer"+key[0].toUpperCase()+key.slice(1),"—");
 if(h)updateHqTimers();
 const recommendation=el("hqRecommended");
 const routes={world:["boss","Open raid"],fight:["combat","Find rivals"],player:["combat","Enter arena"],rankings:["cities","View standings"],quests:["missions","View assignments"],arcade:["arcade","Open Winter Arcade"]};
 const next=h?routes[h.next_action_route]:null;
 recommendation.classList.toggle("hidden",!next);
 recommendation.dataset.destination=next?.[0]||"";
 recommendation.textContent=next?.[1]||"Open";
 if(h)txt("hqNextMove",h.next_action+(["guide"].includes(h.next_action_route)?" See Discord for this feature.":""));
 txt("hqQuestCount",h?quests.filter(q=>q.claimed).length+" / "+quests.length+" claimed":"Unavailable");
 el("hqQuestList").innerHTML=quests.length?quests.map(q=>"<article class='hq-quest'><strong>"+esc(q.name)+"</strong><span>"+(q.claimed?"Claimed":Number(q.progress)>=Number(q.target)?"Ready to claim":"In progress")+"</span><div class='hq-meter'><span style='width:"+hqPercent(q.progress,q.target)+"%'></span></div><small>"+fmt(q.progress)+" / "+fmt(q.target)+"</small></article>").join(""):"<p class='subtle'>"+(h?"No daily assignments are available.":"Refresh to load your assignments.")+"</p>";
 txt("hqGiftStatus",h?"Daily gift: "+h.daily_gift+" · Bonus: "+h.bonus_gift+" · Manage gifts in Headquarters.":"Gift status unavailable.");
 txt("hqTrophyCount",h?earned.length+" / "+trophies.length+" collected":"Achievements unavailable — refresh to retry.");
 // Full trophy cards now appear in the unified achievement cabinet only.
 el("hqTrophyGrid").innerHTML="";
 el("hqFeatured").innerHTML=earned.slice().sort((a,b)=>(Number(b.title===h.title)-Number(a.title===h.title))||RARITIES.indexOf(b.rarity)-RARITIES.indexOf(a.rarity)||String(a.badge).localeCompare(String(b.badge))).slice(0,3).map(t=>hqMedal(t,true)).join("");
 const records=[["PvP throws","pvp_throws"],["PvP accuracy","accuracy"],["Critical hits","critical_hits"],["Knockouts","knockouts"],["Best hit","best_hit"],["Boss damage","boss_damage"],["Siege damage","siege_damage"],["Active days","active_days"]];
 el("hqRecordGrid").innerHTML=records.map(([label,key])=>"<div><small>"+label+"</small><strong>"+(h?.records?.[key]==null?"—":fmt(h.records[key])+(key==="accuracy"?"%":""))+"</strong></div>").join("");
}
function configureBranding(branding){
 const banner=el("siteBanner"),icon=el("brandIcon");
 const header=banner.closest(".topbar");
 header?.classList.toggle("has-city-header",Boolean(branding?.city_header));
 header?.classList.toggle("has-city-title",Boolean(branding?.title));
 document.body.classList.toggle("has-city-wallpaper",Boolean(branding?.wallpaper));
 el("wirePaper")?.classList.toggle("has-wire-template",Boolean(branding?.wire_template));
 if(branding?.title||branding?.banner){
  banner.onerror=()=>{banner.classList.add("hidden");el("bannerFallback").classList.remove("hidden")};
  banner.src=branding?.title?"/static/snowfall-title.png?v=297a":"/static/snowfall-site-banner.webp";
  banner.classList.remove("hidden");el("bannerFallback").classList.add("hidden");
 }
 if(branding?.icon){
  icon.onerror=()=>{icon.classList.add("hidden");el("brandFallback").classList.remove("hidden")};
  icon.src="/static/snowfall-site-icon.webp";
  icon.classList.remove("hidden");el("brandFallback").classList.add("hidden");
 }
}
function bossArtTier(hp,max){
 if(!(Number(max)>0))return 100;
 if(Number(hp)<=0)return 0;
 const maximum=Math.trunc(Number(max)),remaining=Math.max(0,Math.min(Math.trunc(Number(hp)),maximum));
 return Math.max(10,Math.floor((remaining*10+maximum-1)/maximum)*10);
}
function safeStreetsUrl(value){
 if(typeof value!=="string")return "";
 try{
  const url=new URL(value);
  if(url.protocol==="https:" && url.host==="discord.com" && !url.search && !url.hash &&
      /^\/channels\/\d{15,25}\/\d{15,25}$/.test(url.pathname))return url.href;
 }catch{}
 return "";
}
function configureStreets(value){
 const url=safeStreetsUrl(value);
 for(const id of ["communityStreetsLink"]){
  const link=el(id);if(!link)continue;
  link.classList.toggle("hidden",!url);
  if(url)link.href=url;else link.removeAttribute("href");
 }
 el("communityStreetsUnavailable")?.classList.toggle("hidden",!!url);
 S.streetsEmbedUrl=streetsEmbedUrl(url);
 updateStreetsChat();
}

function streetsEmbedUrl(channelUrl){
 const valid=safeStreetsUrl(channelUrl);
 if(!valid)return "";
 const p=new URL(valid).pathname;
 return "https://e.widgetbot.io"+p;
}
function updateStreetsChat(){
 const frame=el("streetsChatFrame"),embed=el("streetsChatEmbed"),button=el("streetsChatEnable");
 if(!frame||!embed||!button)return;
 const eligible=!!(S.config?.registration_gates||S.session&&S.me?.registered&&hasPlayIdentity(S.session,S.config));
 const configured=!!S.streetsEmbedUrl;
 if(!eligible||!configured){
   S.streetsChatOpen=false;
   frame.removeAttribute("src");
   embed.classList.add("hidden");
 }
 button.disabled=!configured;
 button.textContent=S.config?.registration_gates?"Enter The Streets chat":!S.session?"Sign in to enter chat":!hasPlayIdentity(S.session,S.config)?"Sign in to Snowfall":!S.me?.registered?"Go to Headquarters":"Enter The Streets chat";
 button.classList.toggle("hidden",S.streetsChatOpen&&eligible);
 el("streetsChatDisconnect")?.classList.toggle("hidden",!S.streetsChatOpen);
 txt("streetsChatStatus",!configured?"The Discord channel isn't configured yet.":!S.session?"Sign in to Snowfall to enter chat.":!eligible?"Register your character in Headquarters before joining.":S.streetsChatOpen?"Chat is open below. Discord members and website visitors can message in the same room.":"Enter chat to connect to WidgetBot. Messages stay here in the Snowfall page.");
}
function openStreetsChat(){
 updateStreetsChat();
 if(!S.streetsEmbedUrl)return;
 if(!S.config?.registration_gates&&!S.session){closeStreetsDock(false);authModal();return}
 if(!S.config?.registration_gates&&!hasPlayIdentity(S.session,S.config)){
  closeStreetsDock(false);section("home");el("accountTools").open=true;
  notice("Sign in with your Snowfall account.","error");return;
 }
 if(!S.config?.registration_gates&&!S.me?.registered){
  closeStreetsDock(false);section("home");notice("Register your character at Headquarters to join chat.","error");return;
 }
 const frame=el("streetsChatFrame");
 if(!S.streetsChatOpen){
   frame.src=S.streetsEmbedUrl;
   S.streetsChatOpen=true;
 }
 el("streetsChatEmbed").classList.remove("hidden");
 updateStreetsChat();
}
function closeStreetsDock(restoreFocus=true){
 if(!S.streetsDrawerOpen)return;
 S.streetsDrawerOpen=false;
 el("streetsChatDock")?.classList.remove("drawer-open");
 el("streetsChatBackdrop")?.classList.add("hidden");
 document.body.classList.remove("streets-drawer-open");
 el("streetsChatLauncher")?.setAttribute("aria-expanded","false");
 if(restoreFocus&&S.streetsReturnFocus?.isConnected)S.streetsReturnFocus.focus({preventScroll:true});
 S.streetsReturnFocus=null;
 // Keep the iframe mounted: closing the mobile drawer is NOT a logout.
}
function openStreetsDock(){
 globalThis.SnowfallRadio?.closePanel();
 const dock=el("streetsChatDock");
 if(!dock)return;
 if(window.matchMedia("(max-width:980px)").matches){
  S.streetsReturnFocus=document.activeElement;
  S.streetsDrawerOpen=true;
  dock.classList.add("drawer-open");
  el("streetsChatBackdrop").classList.remove("hidden");
  document.body.classList.add("streets-drawer-open");
  el("streetsChatLauncher").setAttribute("aria-expanded","true");
  el("streetsChatClose").focus({preventScroll:true});
 }else{
  dock.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
 }
 // The player's explicit click authorizes the opt-in chat connection.
 if(S.streetsEmbedUrl&&(S.config?.registration_gates||S.session&&S.me?.registered&&hasPlayIdentity(S.session,S.config)))openStreetsChat();
 else updateStreetsChat();
}
function disconnectStreetsChat(){
 const frame=el("streetsChatFrame");
 if(frame)frame.removeAttribute("src");
 S.streetsChatOpen=false;
 el("streetsChatEmbed")?.classList.add("hidden");
 updateStreetsChat();
}
let timer;
function notice(message,kind){
 const node=el("toast");node.textContent=String(message);node.className="toast "+(kind||"");
 clearTimeout(timer);timer=setTimeout(()=>node.classList.add("hidden"),5500);
}
function requestKey(path,body){
 // Stable within the current authenticated character for identical inputs.
 return String(S.session?.player_id||"guest")+"|"+path+"|"+JSON.stringify(body??{});
}
function nextActionId(){
 return "web-ui-"+(crypto.randomUUID?crypto.randomUUID():
        String(Date.now())+"-"+Math.random()).replace(/[^A-Za-z0-9_-]/g,"");
}
// Store only pending operation keys and their opaque IDs in this browser tab.
 // No passwords, session cookies, CSRF values or names are persisted.
const RECOVERABLE_ACTIONS=new Set(["/v1/game/throw","/v1/game/boss","/v1/game/siege","/v1/game/craft","/v1/game/wardrobe/purchase","/v1/game/activities/action","/v1/game/adventure/action","/v1/game/arcade/move","/v1/game/arcade/gallery/shot","/v1/game/arcade/safecracker/move","/v1/game/arcade/snowman/place","/v1/game/arcade/catch/update","/v1/game/arcade/trivia/answer","/v1/game/mobsters/action"]);
function pendingStoreKey(){
 const id=String(S.session?.player_id||"");
 return /^[1-9][0-9]{0,18}$/.test(id)?"snowfall-pending-v1:"+String(S.config?.season||"qa")+":"+id:null;
}
function savePending(){
 const storage=pendingStoreKey();if(!storage)return;
 const prefix=String(S.session.player_id)+"|";
 const entries=Array.from(S.pendingActions).filter(([k])=>k.startsWith(prefix)).slice(0,32);
 try{if(entries.length)sessionStorage.setItem(storage,JSON.stringify(entries));else sessionStorage.removeItem(storage)}catch{}
}
function restorePending(){
 const storage=pendingStoreKey();if(!storage)return;
 const prefix=String(S.session.player_id)+"|";
 try{
  const entries=JSON.parse(sessionStorage.getItem(storage)||"[]");
  if(!Array.isArray(entries))return;
  for(const entry of entries.slice(0,32)){
   if(!Array.isArray(entry)||entry.length!==2)continue;
   const [key,id]=entry;
   if(typeof key!=="string"||!key.startsWith(prefix)||key.length>350||typeof id!=="string"||!/^[A-Za-z0-9_-]{12,100}$/.test(id))continue;
   const split=key.indexOf("|",prefix.length),path=key.slice(prefix.length,split);
   if(!RECOVERABLE_ACTIONS.has(path))continue;
   const body=JSON.parse(key.slice(split+1));
   if(!body||Array.isArray(body)||typeof body!=="object")continue;
   S.pendingActions.set(key,id);
   if(path==="/v1/game/throw"&&/^[1-9][0-9]{0,18}$/.test(body.target_player_id)&&["quick","standard","power","golden"].includes(body.style))S.lastThrow={body:{target_player_id:body.target_player_id,style:body.style}};
  }
 }catch{}
}
function clearPending(key){S.pendingActions.delete(key);savePending()}
function uncertainResponse(action=true){const err=Error(action?"Connection interrupted. Your action may have succeeded. Check shared progress, then retry the same action safely.":"Connection interrupted. Refresh to load the latest game data.");err.status=0;return err}
async function request(path,method,body,mutation,unique){
 const requestSession=S.session;
 const headers={"Accept":"application/json"};
 if(body!==undefined)headers["Content-Type"]="application/json";
 if(mutation)headers["X-Snowfall-CSRF"]=S.session?.csrf||"";
 if(S.session?.player_id&&path!=="/v1/auth/session"&&(mutation||path.startsWith("/v1/game/")||path.startsWith("/v1/verification/")))headers["X-Snowfall-Player"]=String(S.session.player_id);
 const key=unique?requestKey(path,body):null;
 if(key){
  if(!S.pendingActions.has(key)){
   if(S.pendingActions.size>=32)throw Error("Resolve earlier unconfirmed actions before starting another.");
   S.pendingActions.set(key,nextActionId());savePending();
  }
  headers["Idempotency-Key"]=S.pendingActions.get(key);
 }
 const abort=new AbortController();
 const clock=setTimeout(()=>abort.abort(),15000);
 let response,data,decoded=false;
 try{
  response=await fetch(path,{
   method:method||"GET",headers,credentials:"same-origin",cache:"no-store",
   body:body===undefined?undefined:JSON.stringify(body),signal:abort.signal
  });
  try{data=await response.json();decoded=data!==null&&typeof data==="object"&&!Array.isArray(data)}catch{}
 }catch{throw uncertainResponse(!!mutation||!!unique)}
 finally{clearTimeout(clock)}
 if(response.ok&&!decoded)throw uncertainResponse(!!mutation||!!unique);
 if(!response.ok){
  if(response.status===401&&S.config?.standalone_login&&requestSession&&S.session===requestSession&&
    (path.startsWith("/v1/game/")||path.startsWith("/v1/web/")||path==="/v1/auth/session")){
   S.session=null;S.me=null;showEntryGate();syncPlayIdentity();
   const signIn=el("authToggle");if(signIn)signIn.textContent="Sign in";
  }
  // A proxy/timeout/auth failure does not establish whether a prior
  // attempt committed. Only explicit game validation rejections end it.
  if(key&&decoded&&[400,409,422].includes(response.status)&&data.detail!=="Account changed in another tab; sign in again")clearPending(key);
  data=decoded?data:{};
  let err=Error(typeof data.detail==="string"?data.detail:
      "Request failed ("+response.status+")");
  err.status=response.status;
  if(response.status>=500||response.status===408||response.status===429)err.message+=". Status uncertain — check progress before retrying.";
  throw err;
 }
 if(key)clearPending(key);
 return data;
}
const get=path=>request(path);
const post=(path,body,mutate,unique)=>request(path,"POST",body,mutate,unique);
/* One menu controller for desktop dropdowns, mobile accordions and keyboard access. */
function closeNavigationMenus({mobile=true,restoreFocus=false}={}){
 const opened=document.querySelector(".nav-group.open .nav-group-trigger");
 const mobileWasOpen=mobile&&el("primaryNav")?.classList.contains("open");
 for(const group of document.querySelectorAll(".nav-group")){
  group.classList.remove("open");
  group.querySelector(".nav-group-trigger")?.setAttribute("aria-expanded","false");
 }
 if(mobile){
  el("primaryNav")?.classList.remove("open");
  el("menuToggle")?.setAttribute("aria-expanded","false");
 }
 if(restoreFocus){
  if(mobileWasOpen)el("menuToggle")?.focus();
  else if(opened)opened.focus();
  else if(mobile)el("menuToggle")?.focus();
 }
}
function reflectNavigationGroup(name){
 for(const group of document.querySelectorAll(".nav-group")){
  const active=(group.dataset.navGroup||"").split(" ").includes(name);
  const trigger=group.querySelector(".nav-group-trigger");
  group.classList.toggle("active",active);
  if(trigger){
   trigger.classList.toggle("active",active);
   if(active)trigger.setAttribute("aria-current","true");
   else trigger.removeAttribute("aria-current");
  }
 }
}
// v2.9.14e — groups are presentation only; all canonical routes remain unchanged.
function workspaceGroup(page,sub){
 if(page==="home"){
  if(["overview","daily","assignments"].includes(sub))return "today";
  if(["journey","chronicle","guide"].includes(sub))return "explore";
  if(["profile","inventory","milestones"].includes(sub))return "character";
  return "today";
 }
 if(page==="activities")return ["casebook","collectibles"].includes(sub)?"archive":"explore";
 return "";
}
function statusTimerTone(value){
 if(["Ready","Full"].includes(value))return "ready";
 if(typeof value==="string"&&/^(?:\d+h )?\d{2}:\d{2}$/.test(value))return "waiting";
 return "neutral";
}
function snowfallViewRoute(name){
 const [page,sub]=String(name||"home").split("/");
 const allowed={activities:["explore","mysteries","encounters","secrets","casebook","collectibles"],home:["overview","journey","guide","daily","milestones","chronicle","assignments","inventory","profile"],cities:["map","city","siege","districts","rivalries","standings"],boss:["battle","reports","aftermath"]};
 return {page,sub:allowed[page]?.includes(sub)?sub:page==="activities"?"explore":page==="home"?"overview":page==="cities"?"map":page==="boss"?"battle":"",route:allowed[page]?.includes(sub)?page+"/"+sub:page};
}
function applySnowfallWorkspace(page,sub){
 const root=el("page-"+page);if(!root)return;
 root.dataset.workspace=sub;
 const group=workspaceGroup(page,sub);
 if(group){
  root.dataset.workspaceGroup=group;
  root.querySelectorAll("[data-workspace-group]").forEach(n=>{n.hidden=n.dataset.workspaceGroup!==group});
  root.querySelectorAll("[data-workspace-group-link]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.workspaceGroupLink===group)));
 }
 root.querySelectorAll("[data-workspace]").forEach(n=>n.hidden=!n.dataset.workspace.split(" ").includes(sub));
 root.querySelectorAll("[data-workspace-link]").forEach(b=>{
  const active=b.dataset.workspaceLink===sub;b.setAttribute("aria-pressed",String(active));
 });
 if(page==="activities"){
  const book=el("casebookContent");
  if(book){if(sub!=="collectibles"&&sub!=="casebook")book.querySelector?.("dialog[open]")?.close();book.hidden=!["casebook","collectibles"].includes(sub)||!book.dataset.owner;book.dataset.archiveView=sub;book.querySelectorAll("[data-book-section]").forEach(d=>{
   if(["daily","city","collection","npc_quests","rumours"].includes(d.dataset.bookSection)){
    d.hidden=sub==="collectibles"?d.dataset.bookSection!=="collection":sub==="casebook"?d.dataset.bookSection==="collection":false;
    if(!d.hidden&&sub==="collectibles")d.open=true;
   }
  });}
  if(sub!=="explore"&&root.classList.contains("active")){stopAdventureAmbient();clearAdventureDiscovery();}
 }
}
function section(name,{record=true,focus=true}={}){
 if(S.config?.standalone_login&&!S.session){showEntryGate();return;}
 globalThis.SnowfallRadio?.closePanel();
 const wasCities=el("page-cities")?.classList.contains("active");
 const view=snowfallViewRoute(name);name=view.page;
 if(!["home","combat","boss","shop","cities","wire","activities","arcade","community","staff"].includes(name))name="home";
 if(name==="staff"&&S.staffAllowed!==true)name="home";
 document.querySelectorAll(".panel").forEach(n=>n.classList.toggle("active",n.id==="page-"+name));
 document.querySelectorAll(".nav-item").forEach(n=>{
  const active=n.dataset.nav===name||n.dataset.nav===view.route;
  n.classList.toggle("active",active);
  n.setAttribute("aria-pressed",String(active));
 });
 closeNavigationMenus();
 reflectNavigationGroup(name);
 if(name==="staff"){void refreshStaffDashboard();void refreshStaffLab();void refreshStaffDirectory(1)}
 if(name!=="activities"){stopAdventureAmbient();clearAdventureDiscovery()}
 if(name!=="arcade"&&S.arcadePracticeRuntime)S.arcadePracticeRuntime.pause();
 if(name!=="arcade"&&S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.pause();
 if(name!=="arcade"&&S.arcadeSafeRuntime)S.arcadeSafeRuntime.pause();
 if(name!=="arcade"&&S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.pause();
 if(name!=="arcade"&&S.arcadeCatchRuntime)S.arcadeCatchRuntime.pause();
 if(name!=="arcade"&&S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.pause();
 if(name==="shop")showShop();
 if(name==="community"){updateStreetsChat();showCommunity();void refreshCommunity()}
 if(name==="arcade"){showArcade();if(S.session){if(S.busy||S.privatePending)S.privateQueued=true;else void loadPrivate().catch(e=>notice(e.message,"error"))}}
 if(name==="home"){showWinterGuide();showActivities();if(S.session&&S.me?.registered&&!S.activities){if(S.busy||S.privatePending)S.privateQueued=true;else void loadPrivate().catch(e=>notice(e.message,"error"))}}
 if(name==="activities"){showActivities();if(S.session){if(S.busy||S.privatePending)S.privateQueued=true;else void loadPrivate().catch(e=>notice(e.message,"error"))}}
 if(name==="cities"){showCities();showBoard();if(!wasCities||!S.territory||S.territoryStale){if(!S.territoryPending&&!S.busy)void refreshTerritory();if(!S.citiesReady&&!S.busy)void refreshCityStandings();}if(S.session&&(!wasCities||!S.privateFresh||view.sub==="siege"&&!S.world)&&!S.privatePending&&!S.busy)void loadPrivate().catch(e=>notice(e.message,"error"))}
 if(name!=="cities"||view.sub!=="siege")clearSiegeEffect();
 if(name!=="combat"){clearCombatEffect("throw");clearReportReplay();}
 if(name!=="boss"||view.sub!=="battle")clearCombatEffect("boss");
 if(name==="boss"){applySnowfallWorkspace("boss",view.sub);showBoss();if(!S.bossPending&&!S.busy)void refreshBossVisual()}
 if(name==="wire"){showWire();if(!S.wirePending&&!S.busy)void refreshWire()}
 if(name==="home"||name==="activities"||name==="cities")applySnowfallWorkspace(name,view.page===name?view.sub:"overview");
 const route=view.page===name?view.route:name;
 const statusBar=el("playStatus");if(statusBar)statusBar.dataset.playRoute=route;
 if(record&&location.hash!=="#play-"+route)history.pushState(null,"",location.pathname+location.search+"#play-"+route);
 const heading=document.querySelector("#page-"+name+" h2");
 if(focus&&heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
 document.querySelector(".page-grid").scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
 updatePlayControls();
 if(typeof requestAnimationFrame==="function")requestAnimationFrame(fitVisibleBannerNames);
}
let authReturnFocus=null;
function authModal(){
 if(S.config?.official_game){location.assign("/");return;}
 if(S.session)return notice("Already signed in.","success");
 authReturnFocus=document.activeElement;el("authDialog").classList.remove("hidden");el("closeAuth").focus();
}
function closeAuth(){
 if(el("authDialog").classList.contains("hidden"))return;
 el("authDialog").classList.add("hidden");authReturnFocus?.focus({preventScroll:true});authReturnFocus=null;
}
function safeUnderworldUrl(raw){
 if(typeof raw!=="string"||!raw)return "";
 try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==="/"?u.origin+"/":""}catch{return ""}
}
function configureUnderworld(raw){
 const url=S.config?.standalone_login?"":safeUnderworldUrl(raw);
 for(const id of ["underworldLogin","underworldResume"]){
  const n=el(id);n.classList.toggle("hidden",!url);if(url)n.href=url;else n.removeAttribute("href");
 }
}
function hasPlayIdentity(session,config){if(config?.registration_gates)return !!(session&&(session.web_access||session.staff_access));return !!session&&(!config?.staging||session.links?.some(l=>l.provider==="underworld"||config?.standalone_login&&l.provider==="discord")||!!(config?.standalone_login&&session.web_access===true))}
function showEntryGate(){
 const signed=!!S.session&&(!S.config?.standalone_login||String(S.me?.player_id)===String(S.session.player_id));
 if(document.body?.dataset)document.body.dataset.authenticated=String(signed);
 const welcome=el("guestWelcome");if(welcome)welcome.hidden=signed;
 const main=el("mainContent");if(main)main.inert=!signed;
 globalThis.SnowfallRadio?.setOwner(signed?String(S.session.player_id):null);
}
function newPrivateKey(){
 return "sf-key-"+Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
}
function preparePrivateInvitation(token=""){
 el("privateInviteDetails").open=true;
 if(token)el("privateInviteCode").value=token;
 if(!el("privateNewKey").value)el("privateNewKey").value=newPrivateKey();
 el("privateKeySaved").checked=false;
}
function invitationFromHash(hash){
 const match=/^#invite=(sf-invite-[0-9a-f]{64})$/.exec(hash);
 return match?match[1]:"";
}
async function finishPrivateLogin(){
 S.session=await get("/v1/auth/session");showEntryGate();
 const authButton=el("authToggle");if(authButton)authButton.textContent="Sign out";
 el("privateLoginKey").value="";el("privateInviteCode").value="";el("privateNewKey").value="";el("privateKeySaved").checked=false;
 closeAuth();await refresh();section("home");notice("Signed in to Snowfall.","success");
}
async function submitPrivateAccess(event,activate){
 event.preventDefault();const button=event.target.querySelector("button[type=submit]");
 if(button.disabled||S.session)return;
 if(activate&&!el("privateKeySaved").checked)return notice("Save your private key before activating.","error");
 button.disabled=true;
 try{
  const key=el(activate?"privateNewKey":"privateLoginKey").value.trim();
  const body=activate?{invite:el("privateInviteCode").value.trim(),key}:{key};
  await post(activate?"/v1/auth/private/activate":"/v1/auth/private/login",body,false);
  await finishPrivateLogin();
 }catch(e){notice(e.message,"error")}finally{button.disabled=false}
}
/* v2.9.9h — reject async arcade responses from old accounts or login epochs.
   An account may log out and return to the SAME ID before a request resolves. */
function arcadeOwner(){
 return {player:String(S.session?.player_id||""),epoch:S.arcadeEpoch};
}
function isArcadeOwner(owner){
 return !!owner&&!!S.session&&
  String(S.session.player_id)===owner.player&&S.arcadeEpoch===owner.epoch;
}
function ensureArcadeOwner(owner){
 if(!isArcadeOwner(owner)){
  const err=Error("Account changed during arcade action; refresh your current character.");
  err.status=409;throw err;
 }
}
function syncPlayIdentity(){
 const id=S.session?String(S.session.player_id):null;
 // Distinguish a fresh sign-in as well as a different character. A single
 // player can log out and back in before an earlier request finishes.
 const sessionKey=id===null?null:id+"|"+String(S.session?.csrf||"");
 if(id===S.playIdentity&&sessionKey===S.playSessionKey)return;
 S.playSessionKey=sessionKey;
 S.citySelected=null;const filter=el("cityDistrictFilter");if(filter)filter.value="all";
 S.privateFresh=false;
 S.playIdentity=id;S.arcadeEpoch++;if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.dispose();S.arcadePracticeRuntime=null;S.arcadePractice=null;el("arcadePractice")?.classList.add("hidden");if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.dispose();S.arcadeGalleryRuntime=null;S.arcadeGallery=null;el("arcadeGallery")?.classList.add("hidden");if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.dispose();S.arcadeSafeRuntime=null;S.arcadeSafe=null;el("arcadeSafe")?.classList.add("hidden");if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.dispose();S.arcadeSnowmanRuntime=null;S.arcadeSnowman=null;el("arcadeSnowman")?.classList.add("hidden");if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.dispose();S.arcadeCatchRuntime=null;S.arcadeCatch=null;el("arcadeCatch")?.classList.add("hidden");if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.dispose();S.arcadeTriviaRuntime=null;S.arcadeTrivia=null;el("arcadeTrivia")?.classList.add("hidden");if(S.arcadeHubRuntime)S.arcadeHubRuntime.dispose();S.arcadeHubRuntime=null;S.arcadeHub=null;S.arcadeHubSeq++;S.arcadeHubPending=false;S.arcadeHubError=null;S.arcadeHubClassicInitialised=false;el("arcadeHub")?.classList.add("hidden");el("arcadeClassic").open=true;S.staffLab=null;S.staffRole=null;S.staffDirectory=null;S.staffDossier=null;S.staffSelected=null;S.staffDirectorySeq++;S.staffDossierSeq++;S.staffDirectoryBusy=false;S.staffDossierBusy=false;S.staffReviewBusy=false;S.staffAllowed=false;S.staffCheckedIdentity=null;S.staffAccessCheckedAt=0;S.staffData=null;updateStaffNavigation();closeStreetsDock(false);disconnectStreetsChat();S.arcade=null;S.arcadeRun=null;S.arcadeBoard=null;S.arcadeBoardSeq++;showArcade();S.activities=null;el("activitiesResult")?.classList.add("hidden");el("hqActivityResult")?.classList.add("hidden");showActivities();S.chosenTarget=false;S.lastThrow=null;S.targetsReady=false;
 // Never show the prior account's selected rival or equipped Market style
 // while the next login's authoritative records are still loading.
 S.targets=[];S.rivalAvailability=null;S.mobsters=null;S.mobsterSelection=null;el("mobsterOutcome")?.classList.add("hidden");S.shop=null;S.combatReport=null;clearReportReplay();showCombatReport();showRivalAppearance(null);showAlleyPlayer();
 const search=el("rivalSearch"),city=el("rivalCityFilter");if(search)search.value="";if(city)city.value="all";
 replaceCityMarkup(el("rivalCards"),"");
 S.pendingActions.clear();restorePending();
 el("targetSelect").value="";el("combatOutcome").classList.add("hidden");el("siegeOutcome").classList.add("hidden");clearCombatEffects();el("bossRecap").classList.add("hidden");el("playFeedback").classList.add("hidden");
}
function timeLeft(value,now){const t=Date.parse(value);return Number.isFinite(t)?Math.max(0,Math.ceil((t-now)/1000)):0}
function shortTime(seconds){const n=Math.max(0,Math.ceil(seconds||0));if(n<60)return n+"s";const m=Math.ceil(n/60);return m<60?m+" min":Math.floor(m/60)+"h "+(m%60)+"m"}
function playBlock({session,me,hq,world,raid,progress,config,kind,style="standard",item,now,fresh=true,pending=false,busy=false}){
 if(busy)return "Updating your game…";
 if(!session)return "Sign in to play.";
 if(!hasPlayIdentity(session,config))return config?.standalone_login?"Sign in with an authorised Snowfall account first.":"Continue through Underworld first.";
 if(!me?.registered)return "Create your character at HQ.";
 if(me.review_state==="disqualified")return "Your character is disqualified from the event.";
 if(pending)return ""; // an exact idempotent replay may already have succeeded
 if(!fresh)return "Refresh your character before playing.";
 if(me.phase!=="live")return me.phase==="paused"?"Event paused.":["closed","finalized"].includes(me.phase)?"Event finished.":"Gameplay opens at kickoff.";
 const rules=config?.play_rules||{},r=me.resources||{},timers=hq?.timers||{},ko=timeLeft(timers.knockout,now);
 if(["throw","boss","siege","ready"].includes(kind)&&ko)return "Recovering from knockout · "+shortTime(ko)+".";
 if(kind==="ready")return "";
 if(kind==="craft"){
  const base=rules.craft_costs?.[item],price=typeof base==="number"?base-(item==="fort"&&me.day===2?2:0):null;
  const count=progress?.inventory?.[item],cap=rules.item_caps?.[item];
  if(typeof count==="number"&&typeof cap==="number"&&count>=cap)return "You already hold the maximum of this item.";
  if(price!=null&&typeof r.snowflakes==="number"&&r.snowflakes<price)return "Need "+price+" Snowflakes to craft.";
  return "";
 }
 if(kind==="boss"&&(raid?.state==="disabled"||world?.boss_enabled===false))return "The Snow Don is disabled.";
 if(kind==="siege"&&(!Number.isInteger(world?.day)||world.day!==me.day||world.city!==me.city||!(world.siege_max_hp>0)))return "Refresh to load your current city fortress.";
 if(kind==="boss"||kind==="siege"){
  const limit=world?.day===me.day?(world?.[kind+"_limit"]??rules[kind+"_limit"]):rules[kind+"_limit"],attempts=world?.[kind+"_attempts"],cap=rules[kind+"_cap"],points=world?.[kind+"_points"];
  if(typeof limit==="number"&&typeof attempts==="number"&&attempts>=limit)return "Daily attack limit reached.";
  if(typeof cap==="number"&&typeof points==="number"&&points>=cap)return "Daily score limit reached.";
 }
 if(kind==="throw"){
  if(typeof rules.pvp_cap==="number"&&typeof r.today_pvp==="number"&&r.today_pvp>=rules.pvp_cap)return "Daily PvP score limit reached.";
  if(style==="golden"&&progress?.inventory&&Number(progress.inventory.golden||0)<1)return "You need a Golden Snowball.";
 }
 if((kind!=="throw"||style!=="golden")&&typeof r.snowballs==="number"&&r.snowballs<1){
  const regen=timeLeft(timers.snowball,now);return "Out of snowballs"+(regen?" · next in "+shortTime(regen):" · refresh for regeneration")+".";
 }
 const cooldown=timeLeft(timers.throw,now);
 return cooldown?"Throw cooldown · "+shortTime(cooldown)+".":"";
}
function currentPlayBlock(kind,body={}){
 if(S.session&&S.me?.registered&&String(S.session.player_id)!==String(S.me.player_id))return "Refresh your character before playing.";
 return playBlock({session:S.session,me:S.me,hq:S.hq,world:S.world,raid:S.raid,progress:S.progress,config:S.config,kind,style:body.style,item:body.item,now:Date.now()+S.hqClock,fresh:S.privateFresh,busy:S.busy||S.privatePending,pending:S.pendingActions.has(requestKey("/v1/game/"+kind,body))});
}
function chooseQuickPlay({phase,bossBlocked,throwBlocked,siegeBlocked,targets,ammo}){
 if(["closed","finalized"].includes(phase))return {route:"wire",label:"Event results",hint:"Review the final editions and standings."};
 if(phase!=="live")return {route:"cities",label:"Explore City Wars",hint:phase==="paused"?"Event paused. Explore the standings while you wait.":"Explore the cities while waiting for kickoff."};
 if(!throwBlocked&&targets)return {route:"combat",label:"Fight rivals",hint:"Choose an available rival and throw a snowball."};
 if(!bossBlocked)return {route:"boss",label:"Join the boss raid",hint:"Attack the shared Snow Don. No rival selection needed."};
 if(siegeBlocked==="")return {route:"cities/siege",label:"Fight the city siege",hint:"Join your city’s shared fortress battle."};
 return {route:"shop",label:"Browse the market",hint:ammo===0?"Snowballs are regenerating. Browse the market while you wait.":"Check your resources and browse the market."};
}
// Local filters never extend or override the server's eligible target list.
function filterRivals(targets,query="",city="all"){
 const q=String(query||"").trim().toLocaleLowerCase("en-GB");
 const selectedCity=Object.hasOwn(CITY_SLUG,city)?city:"all";
 return (Array.isArray(targets)?targets:[]).filter(t=>t&&t.player_id!=null&&
  (!q||String(t.mr_username||"").toLocaleLowerCase("en-GB").includes(q))&&
  (selectedCity==="all"||t.city===selectedCity));
}
function nextRivalId(targets,current){
 if(!targets.length)return "";
 const i=targets.findIndex(t=>String(t.player_id)===String(current));
 return String(targets[(i+1)%targets.length].player_id);
}
function rivalCardMarkup(t,selected,locked){
 const portrait=profileLayers(rivalWardrobe(t.appearance)).portrait.src;
 const warmth=(t.warmth==null?"Warmth unavailable":fmt(t.warmth)+" warmth")+(Number.isInteger(t.hits_remaining)?" · "+fmt(t.hits_remaining)+" scoring hits left":"");
 return "<button type='button' class='rival-card' data-rival-id='"+esc(t.player_id)+"' aria-pressed='"+String(String(t.player_id)===String(selected))+"'"+(locked?" disabled":"")+">"+
 "<img loading='lazy' decoding='async' src='"+esc(portrait)+"' alt=''><span class='rival-card-info'><strong>"+esc(t.mr_username||"Rival")+"</strong><small>"+esc(t.city||"City unavailable")+"</small><span class='rival-card-warmth'>"+esc(warmth)+"</span></span></button>";
}
function visibleRivals(){
 return filterRivals(S.targetsReady?S.targets:[],el("rivalSearch")?.value,el("rivalCityFilter")?.value);
}
function rivalSelectionLocked(pending){
 return !!(pending||S.busy||S.privatePending||!S.session||!S.me?.registered||!S.targetsReady||!S.privateFresh);
}
function selectRival(id){
 const pending=!!S.lastThrow&&S.pendingActions.has(requestKey("/v1/game/throw",S.lastThrow.body));
 if(rivalSelectionLocked(pending)||!S.targets.some(t=>String(t.player_id)===String(id)))return false;
 const select=el("targetSelect");select.value=String(id);S.chosenTarget=true;updatePlayControls();return true;
}
function rivalAvailabilityText(a,day,now){
 if(!a||a.day!==day)return "";
 const parts=[fmt(a.active_rivals)+" active rival-city players",fmt(a.pair_limit)+" scoring hits per rival today"];
 if(a.exhausted)parts.push(fmt(a.exhausted)+" at your hit limit");
 if(a.shielded)parts.push(fmt(a.shielded)+" shielded");
 if(a.knocked_out)parts.push(fmt(a.knocked_out)+" knocked out");
 const wait=timeLeft(a.next_protection_end,now);
 if(wait)parts.push("Next protection expiry in "+shortTime(wait)+" (refresh to check)");
 if(!a.active_rivals)parts.push("No recently active opponents outside your city");
 else if(a.exhausted===a.active_rivals)parts.push("Daily hit limits reset at midnight GMT; new active rivals may appear sooner");
 return parts.join(" · ")+".";
}
function showRivalDirectory(selected,pending){
 const root=el("rivalCards");if(!root)return;
 const locked=rivalSelectionLocked(pending),visible=visibleRivals(),total=S.targetsReady?S.targets.length:0;
 const selectedId=el("targetSelect").value;
 replaceCityMarkup(root,visible.map(t=>rivalCardMarkup(t,selectedId,locked)).join(""));
 // Avoid replacing the cards every one-second timer tick unless their
 // rendered data, selection or availability has actually changed.
 for(const id of ["rivalSearch","rivalCityFilter"])el(id).disabled=locked;
 el("rivalClear").disabled=locked;
 el("nextRival").disabled=locked||!visible.length||(visible.length===1&&String(visible[0].player_id)===selectedId);
 txt("rivalDirectoryCount",!S.session?"Sign in to discover rivals":!S.targetsReady?"Rival list unavailable — refresh":visible.length+" of "+total+" eligible rivals");
 const availability=el("rivalAvailability");if(availability){const text=S.targetsReady&&S.privateFresh?rivalAvailabilityText(S.rivalAvailability,S.me?.day,Date.now()+S.hqClock):"";availability.hidden=!text;txt("rivalAvailability",text);}
 txt("rivalDirectoryNote",pending?"Selection locked while the previous throw is unconfirmed.":selected&&!visible.some(t=>String(t.player_id)===selectedId)?"Selected rival is outside these filters; your selection is retained.":!S.targetsReady?"Refresh to get the server's eligible targets.":!total?"No eligible rivals right now.":!visible.length?"No rivals match these filters.":"");
}
// Day 7 mobsters are independent of human target selection and accounts.
function pendingMobster(){
 const prefix=String(S.session?.player_id||"")+"|/v1/game/mobsters/action|";
 for(const key of S.pendingActions.keys()){
  if(key.startsWith(prefix)){try{return JSON.parse(key.slice(prefix.length))}catch{}}
 }
 return null;
}
function mobsterBlock(body){
 if(!S.mobsters?.active||S.me?.day!==7||S.me?.phase!=="live")return "Mobsters arrive on Day 7.";
 const pending=S.pendingActions.has(requestKey("/v1/game/mobsters/action",body));
 const other=pendingMobster();
 if(other&&!pending)return "Retry your previous mobster action first.";
 const common=playBlock({session:S.session,me:S.me,hq:S.hq,world:S.world,raid:S.raid,progress:S.progress,config:S.config,kind:body.action==="throw"?"throw":"ready",style:body.style,now:Date.now()+S.hqClock,fresh:S.privateFresh,busy:S.busy||S.privatePending,pending});
 if(common||pending)return common;
 if(body.action==="patrol"){
  if(!S.mobsters.attacks_enabled)return "Mobster attacks are disabled.";
  if(S.mobsters.attacks_received>=S.mobsters.attack_limit)return "Daily mobster attack limit reached.";
  const wait=timeLeft(S.mobsters.patrol_at,Date.now()+S.hqClock);
  return wait?"Patrol cooldown · "+shortTime(wait):"";
 }
 const mob=S.mobsters.mobsters.find(m=>m.id===body.mob);
 if(!mob)return "Choose a mobster.";
 if(mob.hits_remaining<=0)return "Both scoring hits landed on this mobster.";
 if(S.mobsters.points>=S.mobsters.point_cap||S.mobsters.combined_remaining<=0)return "Daily mobster or combat score cap reached.";
 return "";
}
function mobsterBody(action){
 return action==="patrol"?{action:"patrol",mob:0,style:"standard"}:{action:"throw",mob:Number(S.mobsterSelection??-1),style:el("mobsterStyle")?.value||"standard"};
}
function showMobsters(){
 const panel=el("mobsterPanel");if(!panel)return;
 const active=!!(S.config?.official_game&&S.session&&S.me?.day===7&&S.me?.phase==="live"&&S.mobsters?.active);
 panel.classList.toggle("hidden",!active);
 if(!active)return;
 const v=S.mobsters,pending=pendingMobster();
 if(pending?.action==="throw"){
  S.mobsterSelection=pending.mob;el("mobsterStyle").value=pending.style;
 }
 const selected=v.mobsters.find(m=>m.id===S.mobsterSelection);
 txt("mobsterBudget",fmt(v.points)+" / "+fmt(v.point_cap)+" mobster points · "+fmt(v.combined_remaining)+" combined combat points left · "+fmt(v.attacks_received)+" / "+fmt(v.attack_limit)+" NPC attacks received"+(!v.attacks_enabled?" · NPC attacks disabled":""));
 const markup=v.mobsters.map(m=>"<button type='button' class='rival-card' data-mobster-id='"+esc(m.id)+"' aria-pressed='"+String(m.id===S.mobsterSelection)+"'"+(pending||S.busy||S.privatePending?" disabled":"")+"><img loading='lazy' alt='' src='"+esc(profileLayers(rivalWardrobe(m.appearance)).portrait.src)+"'><span class='rival-card-info'><strong>"+esc(m.name)+"</strong><small>NPC · "+esc(THROW_STYLE_NAMES[m.style]||m.style)+"</small><span class='rival-card-warmth'>"+fmt(m.warmth)+" warmth · "+fmt(m.hits_remaining)+" hits left</span></span></button>").join("");
 replaceCityMarkup(el("mobsterCards"),markup);
 el("mobsterAppearance").classList.toggle("hidden",!selected);
 if(selected){
  renderProfileLayers("mobster",profileLayers(rivalWardrobe(selected.appearance)),selected.name+" · NPC");
  txt("mobsterVisualStatus",fmt(selected.warmth)+" warmth · "+fmt(selected.hits_remaining)+" scoring hits remaining · "+(selected.personality||"Rogue mobster")+" · Retaliation "+fmt(selected.retaliation_percent)+"% · Ambush "+fmt(selected.ambush_percent)+"% if selected · "+fmt(selected.min_damage)+"–"+fmt(selected.max_damage)+" incoming damage before protection");
 }
 const tb=mobsterBlock(mobsterBody("throw")),pb=mobsterBlock(mobsterBody("patrol"));
 el("mobsterThrow").disabled=!!tb;el("mobsterPortraitWell").disabled=!!tb;el("mobsterPatrol").disabled=!!pb;el("mobsterStyle").disabled=!!pending;
 txt("mobsterThrow",pending?.action==="throw"?"Retry previous throw":"Throw at mobster");
 txt("mobsterPatrol",pending?.action==="patrol"?"Retry patrol":"Patrol alley");
 txt("mobsterStatus",tb||pb||"Ready for mobster mayhem.");
}
function submitMobster(action){
 if(!registered()||S.busy||S.privatePending)return;
 const body=mobsterBody(action),block=mobsterBlock(body);
 if(block)return notice(block,"error");
 act(async()=>{
  const owner=arcadeOwner(),r=await post("/v1/game/mobsters/action",body,true,true);
  if(!isArcadeOwner(owner))return;
  txt("mobsterOutcome",(r.repeated?"Previously recorded: ":"")+r.message);
  el("mobsterOutcome").classList.remove("hidden");notice(r.message,r.hit?"success":"");
 });
}
function bindMobsterControls(){
 if(!el("mobsterPanel"))return;
 el("mobsterCards").onclick=e=>{
  const button=e.target.closest("[data-mobster-id]");
  if(!button||pendingMobster()||S.busy||S.privatePending)return;
  S.mobsterSelection=Number(button.dataset.mobsterId);showMobsters();
 };
 el("mobsterStyle").onchange=showMobsters;
 el("mobsterThrow").onclick=()=>submitMobster("throw");
 el("mobsterPortraitWell").onclick=()=>submitMobster("throw");
 el("mobsterPatrol").onclick=()=>submitMobster("patrol");
}
async function loadMobsterSettings(){
 if(!S.staffAllowed||!S.staffRole?.can_review||!S.config?.official_game)return;
 const owner=String(S.session?.player_id||"");
 try{
  const d=await get("/v1/staff/mobsters");
  if(owner!==String(S.session?.player_id||"")||!S.staffAllowed)return;
  for(let i=0;i<6;i++){
   const n=el("staffMobName"+i);n.value=d.names[i];n.disabled=!!d.names_locked;
  }
  el("staffMobsterEnabled").checked=d.attacks_enabled;
  el("staffMobsterEnabled").disabled=!!d.closed;el("staffMobsterSave").disabled=!!d.closed;
  el("staffMobsterForm").classList.remove("hidden");
  txt("staffMobsterStatus",d.closed?"Finale closed.":d.names_locked?"Day 7 roster locked. Attack switch remains available.":"Edit names before midnight GMT.");
 }catch(e){txt("staffMobsterStatus",e.message)}
}
function bindMobsterStaff(){
 if(!el("staffMobsterPanel"))return;
 el("staffMobsterLoad").onclick=()=>void loadMobsterSettings();
 el("staffMobsterForm").onsubmit=async e=>{
  e.preventDefault();
  if(!S.staffAllowed||!S.staffRole?.can_review||!S.config?.official_game)return;
  if(!window.confirm("Save these finale names and attack safety settings?"))return;
  const owner=String(S.session?.player_id||"");
  el("staffMobsterSave").disabled=true;
  try{
   await post("/v1/staff/mobsters",{names:Array.from({length:6},(_,i)=>el("staffMobName"+i).value.trim()),attacks_enabled:el("staffMobsterEnabled").checked},true);
   if(owner===String(S.session?.player_id||"")){await loadMobsterSettings();notice("Finale settings saved.","success")}
  }catch(e){txt("staffMobsterStatus",e.message)}
  finally{el("staffMobsterSave").disabled=false}
 };
}

function alleyCountdown(hq,me,now,fresh){
 if(!fresh||!hq?.registered||me?.phase!=="live")return {cooldown:null,regen:null,knockout:null};
 const timers=hq.timers||{};
 return {cooldown:timeLeft(timers.throw,now),regen:timeLeft(timers.snowball,now),knockout:timeLeft(timers.knockout,now)};
}
function exactCombatTime(seconds){
 if(seconds==null)return "—";
 const n=Math.max(0,Math.ceil(seconds)),h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60;
 return (h?h+"h ":"")+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
}
// The persistent status bar replaces the duplicate Alley resource panel.
function globalCombatStatus(session,me,hq,progress,now,fresh){
 const own=!!(session&&me?.registered&&String(session.player_id)===String(me.player_id));
 if(!own)return {cooldown:"—",regen:"—",golden:"—"};
 const clock=alleyCountdown(hq,me,now,fresh);
 const cap=hq?.caps?.snowballs,ammo=me.resources?.snowballs,full=typeof cap==="number"&&cap>0&&typeof ammo==="number"&&ammo>=cap;
 return {cooldown:clock.cooldown===null?"—":clock.cooldown?exactCombatTime(clock.cooldown):"Ready",
  regen:clock.regen===null?"—":full?"Full":clock.regen?exactCombatTime(clock.regen):"Refresh due",
  golden:progress?.inventory?fmt(progress.inventory.golden||0):"—"};
}
function showGlobalCombatStatus(){
 const fresh=!!S.privateFresh&&!S.privatePending;
 const state=globalCombatStatus(S.session,S.me,S.hq,fresh?S.progress:null,Date.now()+S.hqClock,fresh);
 txt("alleyCooldown",state.cooldown);txt("alleyRegen",state.regen);txt("alleyGoldenCount",state.golden);
 const bar=el("playStatus");if(bar){bar.dataset.fresh=String(fresh);bar.dataset.phase=S.me?.phase||"unknown";for(const [key,value] of [["throw",state.cooldown],["regen",state.regen]]){const node=bar.querySelector?.("[data-status-timer="+key+"]");if(node)node.dataset.tone=statusTimerTone(value)}}
}
function alleyAttackControls({reason,pending,selected}){
 return {portraitEnabled:!!selected&&!pending&&!reason,retryVisible:!!pending,retryEnabled:!!pending&&!reason,
  message:reason||(pending?"Previous throw unconfirmed — retry safely.":"")};
}
function showAlleyAttackControls(selected,pending,reason){
 const state=alleyAttackControls({reason,pending,selected});
 const portrait=el("rivalPortraitWell"),retry=el("throwButton"),status=el("combatStatus");
 if(portrait){
  portrait.disabled=!state.portraitEnabled;
  const label=selected?"Throw snowball at "+(selected.mr_username||"selected rival"):"Select a rival";
  portrait.setAttribute?.("aria-label",label);
  portrait.title=reason||(pending?"Use the retry button to recover the previous throw.":label);
 }
 if(retry){retry.disabled=!state.retryEnabled;retry.classList.toggle("hidden",!state.retryVisible);}
 if(status){txt("combatStatus",state.message);status.classList.toggle("hidden",!state.message);}
}
function raidActionBlock(base,raid,stale,pending,day=null){
 if(base||pending)return base;
 if(stale||!raid||(Number.isInteger(day)&&raid.day!==day))return "Refresh to load the shared raid.";
 if(raid.state==="waiting")return "The Snow Don has not spawned.";
 if(raid.state==="disabled")return "The Snow Don is disabled.";
 if(["closed","finalized"].includes(raid.season_phase))return "Event finished.";
 if(raid.season_phase==="paused")return "Event paused.";
 return "";
}
// Keep exact blocking reasons for the action guard, but do not duplicate
// the persistent throw and regeneration countdowns beneath the boss.
function raidStatusPresentation(reason,pending){
 if(/^Throw cooldown\b/.test(reason))return {message:"",title:"Waiting for throw cooldown in the status bar."};
 if(/^Out of snowballs\b/.test(reason))return {message:"Out of snowballs.",title:"Check the next snowball in the status bar."};
 return {message:reason||(pending?"Previous raid attempt unconfirmed — retry safely.":""),title:reason};
}
function currentRaidBlock(){
 const pending=S.pendingActions.has(requestKey("/v1/game/boss",{}));
 return raidActionBlock(currentPlayBlock("boss"),S.raid,S.bossStale,pending,S.me?.day);
}
function updateRaidControls(){
 const button=el("bossButton");if(!button)return;
 const pending=S.pendingActions.has(requestKey("/v1/game/boss",{}));
 const reason=currentRaidBlock();
 const presentation=raidStatusPresentation(reason,pending);
 const label=pending?"Retry previous raid":S.raid?.state==="defeated"?"Attack frozen echo":"Attack the Snow Don";
 button.disabled=!!reason;button.title=presentation.title;
 // The portrait and the conventional button share the same guarded handler;
 // uncertain requests use the explicit retry button, never a new portrait shot.
 const target=el("bossAttackPortrait");
 if(target){
  target.disabled=!!reason||pending;
  target.setAttribute?.("aria-label",S.raid?.state==="defeated"?"Throw snowball at the frozen echo":"Throw snowball at the Snow Don");
  target.title=pending?"Use Retry previous raid to recover the earlier attempt.":presentation.title||label;
 }
 txt("bossButton",label);
 const status=el("raidPlayStatus");
 if(status){txt("raidPlayStatus",presentation.message);status.classList.toggle("hidden",!presentation.message);}
 showRaidContribution();
}
function updatePlayControls(){
 if(!el("playStatus"))return;
 const r=S.me?.resources,registered=!!S.session&&!!S.me?.registered&&String(S.session.player_id)===String(S.me.player_id),linked=hasPlayIdentity(S.session,S.config);
 el("playStatus").classList.toggle("hidden",!registered);
 if(registered){
  txt("playPlayer",S.me.mr_username);txt("playGreeting","Ready, "+S.me.mr_username+"?");
  for(const [id,key] of [["playAmmo","snowballs"],["playWarmth","warmth"],["playFlakes","snowflakes"]])txt(id,r?.[key]);
  txt("playPoints",S.me.score);
  showResourceArtwork(r,S.me.score);
 }
 showGlobalCombatStatus();
 const body={target_player_id:el("targetSelect").value,style:el("throwStyle").value};
 const pendingThrow=!!S.lastThrow&&S.pendingActions.has(requestKey("/v1/game/throw",S.lastThrow.body));
 const throwBlock=pendingThrow&&JSON.stringify(body)!==JSON.stringify(S.lastThrow.body)?"Refresh to restore your previous unconfirmed throw.":currentPlayBlock("throw",body),bossBlock=currentRaidBlock(),siegeBlock=currentPlayBlock("siege"),readyBlock=currentPlayBlock("ready"),craftBlock=currentPlayBlock("craft",{item:el("craftChoice").value});
 const restrict=registered&&linked;
 const disabled=(id,reason)=>{const n=el(id);n.disabled=!!(S.busy||S.privatePending||restrict&&reason);n.title=restrict&&reason?reason:""};
 const selected=S.targets.find(t=>String(t.player_id)===body.target_player_id);
 const alleyBlock=(!S.targetsReady&&!pendingThrow&&restrict?"Refresh the rival list first.":"")||throwBlock||(!pendingThrow&&!selected?"Choose an eligible rival.":"");
 showAlleyAttackControls(selected,pendingThrow,alleyBlock);
 el("targetSelect").disabled=!!(S.busy||S.privatePending||pendingThrow);el("throwStyle").disabled=!!(S.busy||S.privatePending||pendingThrow);
 txt("throwButton","Retry previous throw");
 updateRaidControls();showVictoryDetails();disabled("siegeButton",siegeBlock);disabled("readyButton",readyBlock);disabled("craftButton",craftBlock);
 el("findTargets").disabled=!!(S.busy||S.privatePending);el("playRefresh").disabled=!!(S.busy||S.privatePending);
 const rules=S.config?.play_rules||{},w=S.world;
 const siegePending=S.pendingActions.has(requestKey("/v1/game/siege",{}));
 txt("siegePlayStatus",siegeBlock||(siegePending?"Previous siege attempt unconfirmed — retry safely.":w?.siege_hp===0?"Fortress cleared. Frozen echo attempts follow the usual limits.":"Ready to attack · 1 snowball"));
 txt("siegeButton",siegePending?"Retry previous siege":w?.siege_hp===0&&w?.siege_max_hp>0?"Attack fortress echo":"Attack city fortress");
 el("refreshSiege").disabled=!!(S.busy||S.privatePending);
 const arena=timeLeft(S.hq?.timers?.arena,Date.now()+S.hqClock);
 txt("readyButton",arena?"Extend arena readiness":"Enter arena");
 const price=rules.craft_costs?.[el("craftChoice").value],actual=typeof price==="number"?price-(el("craftChoice").value==="fort"&&S.me?.day===2?2:0):null;
 txt("craftHint",(actual!=null?"Cost: "+actual+" Snowflakes. ":"")+(craftBlock||"Crafted items go into your shared inventory."));
 showRivalDirectory(selected,pendingThrow);
 showMobsters();
 showAlleyPlayer();
 showRivalAppearance(selected);
 showSnowballLoadout(body.style);
 el("noRivals").classList.toggle("hidden",!(registered&&linked&&S.me.phase==="live"&&S.targetsReady&&!S.targets.length));
 const q=chooseQuickPlay({phase:S.me?.phase,bossBlocked:bossBlock,throwBlocked:throwBlock,siegeBlocked:siegeBlock,targets:S.targetsReady?S.targets.length:0,ammo:r?.snowballs});
 txt("playCoach",q.hint);txt("playPrimary",q.label);el("playPrimary").dataset.destination=q.route;
 if(registered&&!linked){txt("playCoach","Sign in with your verified Snowfall account.");txt("playPrimary","Account settings");el("playPrimary").dataset.destination="account"}
}
function playFeedback(message,kind){
 el("playFeedback").dataset.kind=kind;txt("playFeedbackText",message);el("playFeedback").classList.remove("hidden");
}
function throwOutcomeLabel(result){
 return result.repeated?"Previously recorded throw":!result.hit?"Snowball missed":result.knocked_out?"Rival knocked out!":result.critical?"Critical hit!":"Direct hit!";
}
const REPORT_KINDS=Object.freeze({throw:"Snowball Alley",boss:"Snow Don",siege:"City fortress"});
function confirmedReport(session,me,report){
 return session?.player_id!=null&&me?.registered&&String(session.player_id)===String(me.player_id)&&report?.registered&&String(report.player_id)===String(session.player_id)&&Array.isArray(report.recent)?report:null;
}
function reportEncounterLabel(r){
 if(!r?.hit)return "Miss";
 if(r.echo)return "Frozen echo hit";
 if(r.final_blow)return r.kind==="boss"?"Final blow":"Fortress breached";
 if(r.knocked_out)return "Knockout";
 if(r.critical)return "Critical hit";
 return "Direct hit";
}
function reportArt(r){
 if(r.kind==="boss")return "/art/v290/boss/phase_ice.webp";
 if(r.kind==="siege")return "/static/adventure-art/city-wars/effect-ice.webp";
 return "/art/v290/combat/snowball_volley.png";
}
function reportEncounterMarkup(r,index){
 const name=REPORT_KINDS[r.kind],damage=r.kind==="throw"?"Warmth "+fmt(r.warmth_damage)+" · Armour "+fmt(r.armour_damage):fmt(r.damage)+(r.echo?" echo damage":" damage");
 const label=r.kind==="throw"?(r.opponent||"Rival")+" · "+(THROW_STYLE_NAMES[r.style]||"Throw"):r.kind==="siege"?(r.city||"City fortress"):name;
 return "<article class='combat-report-entry'><img src='"+reportArt(r)+"' alt='' loading='lazy'><div><small>"+esc(name)+" · Day "+esc(r.day)+"</small><strong>"+esc(label)+" — "+esc(reportEncounterLabel(r))+"</strong><p>"+esc(damage)+" · +"+fmt(r.points)+" pts · "+(r.golden_spent?"1 golden snowball":"1 snowball")+"</p></div><button type='button' class='button button-ghost' data-combat-replay='"+index+"'>Replay</button></article>";
}
function clearReportReplay(){
 const stage=el("combatReplayStage");if(!stage)return;
 delete stage.dataset.replay;stage.classList.add("hidden");txt("combatReplayLabel","");
}
function replayReportEncounter(index){
 const report=confirmedReport(S.session,S.me,S.combatReport),r=Number.isInteger(index)&&index>=0?report?.recent[index]:null,stage=el("combatReplayStage");
 if(!stage||!r||!Object.hasOwn(REPORT_KINDS,r.kind)||!S.privateFresh||S.busy||S.privatePending||document.hidden||!el("page-combat")?.classList.contains("active")||!el("combatReport")?.open)return false;
 clearReportReplay();stage.classList.remove("hidden");
 const art=el("combatReplayArt");if(art)art.src=reportArt(r);
 txt("combatReplayLabel",REPORT_KINDS[r.kind]+" · "+reportEncounterLabel(r)+" · "+(r.kind==="throw"?fmt(r.warmth_damage)+" warmth / "+fmt(r.armour_damage)+" armour":fmt(r.damage)+" damage")+" · +"+fmt(r.points)+" pts");
 // Standalone visual replay: no API call, live battlefield, rewards or timer.
 if(motionEnabled()){void stage.offsetWidth;stage.dataset.replay=r.hit?"hit":"miss";}
 return true;
}
function showCombatReport(){
 const list=el("combatReportList");if(!list)return;
 const report=S.privateFresh?confirmedReport(S.session,S.me,S.combatReport):null,daily=report?.day===S.me?.day?report?.daily:null;
 if(!report)clearReportReplay();
 const metrics=[["PvP accuracy",daily?.accuracy==null?"—":fmt(daily.accuracy)+"%"],["PvP hits / attempts",daily?fmt(daily.pvp_hits)+" / "+fmt(daily.pvp_attempts):"—"],
 ["Critical hits",daily?.critical_hits],["Knockouts",daily?.knockouts],["Warmth damage",daily?.warmth_damage],["Armour damage",daily?.armour_damage],
 ["Combat points",daily?.points],["Snowballs spent",daily?.snowballs_spent],["Golden spent",daily?.golden_spent],
 ["Boss shared damage",daily?.boss_damage],["Boss echo damage",daily?.boss_echo_damage],["Boss points",daily?.boss_points],
 ["Fortress shared damage",daily?.siege_damage],["Fortress echo damage",daily?.siege_echo_damage],["Fortress points",daily?.siege_points]];
 replaceCityMarkup(el("combatDailyStats"),metrics.map(([label,value])=>"<div><small>"+esc(label)+"</small><strong>"+esc(value==null?"—":typeof value==="number"?fmt(value):value)+"</strong></div>").join(""));
 txt("combatReportStatus",!S.session?"Sign in to view your records.":!report?"Combat records unavailable — refresh to retry.":daily?"Day "+report.day+" · confirmed outgoing encounters across web and Discord.":"No current-day statistics available.");
 if(replaceCityMarkup(list,report?.recent.length?report.recent.map((r,i)=>Object.hasOwn(REPORT_KINDS,r.kind)?reportEncounterMarkup(r,i):"").join(""):"<p class='subtle'>"+(report?"No recorded encounters yet.":"No records available.")+"</p>"))clearReportReplay();
}
function showCombatOutcome(result,target,style="standard"){
 const card=el("combatOutcome");card.classList.remove("hidden");
 card.dataset.result=result.repeated?"repeated":combatEffect("throw",result);
 txt("combatOutcomeTitle",throwOutcomeLabel(result));
 const damage=result.hit?[fmt(Number(result.warmth_damage||0))+" warmth damage",fmt(Number(result.armour_damage||0))+" armour damage","+"+fmt(result.points_awarded)+" points"].join(" · "):"No points from this throw";
 txt("combatOutcomeText",(target?.mr_username?target.mr_username+" · ":"")+(Object.hasOwn(THROW_STYLE_NAMES,style)?THROW_STYLE_NAMES[style]:"Standard Throw")+" · "+damage+". "+(result.repeated?"Previously recorded, not a second charge.":"Normal game cooldown applies."));
}
function showMe(){
 const signed=!!S.session,allowed=hasPlayIdentity(S.session,S.config);
 showEntryGate();syncPlayIdentity();
 showWinterJourney(S.activities);
 showDailyTracker(S.activities);
 showMilestones(S.activities);
 showChronicle(S.activities);
 showWinterGuide();
 el("authToggle").textContent=signed?"Sign out":"Sign in";
 txt("identityStatus",signed?"Signed in":"Guest");
 el("loggedOutNotice").classList.toggle("hidden",signed);
 el("registration").classList.toggle("hidden",!signed||!allowed||!!S.me?.registered||!S.me);
 el("underworldRequired").classList.toggle("hidden",!signed||allowed||S.staffAllowed);
 el("playerDashboard").classList.toggle("hidden",!signed||!S.me?.registered);
 el("linkedIdentity").classList.toggle("hidden",!signed);
 el("accountTools").classList.toggle("hidden",!signed);
 if(signed&&!allowed)el("accountTools").open=true;
 showWardrobe();
 if(!signed){el("bossRecap").classList.add("hidden");showHq();}
 if(!signed||S.session?.links?.some(x=>x.provider==="discord")){
   el("discordDiscardPanel").classList.add("hidden");S.discard=null;
 }
 const links=S.session?.links||[];
 const hasDiscord=links.some(x=>x.provider==="discord");
 const hasUnderworld=links.some(x=>x.provider==="underworld");
 txt("canonicalPlayerId",S.session?.player_id);
 txt("providerStatus",S.session?.web_access?"Private Snowfall account":hasDiscord?"Discord connected":hasUnderworld?"Existing linked account":"No verified account");
 el("linkDiscord").classList.toggle("hidden",!!S.config?.standalone_login&&!hasUnderworld&&!hasDiscord);
 el("linkDiscord").disabled=hasDiscord||!S.config?.discord_oauth||!!(S.config?.standalone_login&&!hasUnderworld);
 el("linkDiscord").textContent=hasDiscord?"✓ Discord linked":S.config?.discord_oauth?
      "Link Discord account":"Discord linking not configured";
 if(!S.me?.registered){
   txt("progressSummary",S.config?.official_game?"Register your character to begin the event.":"Register this character to compare your official game progress.");
   showVerification();updatePlayControls();
   return;
 }
 renderProgress();
 showVerification();
 txt("welcomeName",S.me.mr_username);txt("welcomeCity",S.me.city+" · Day "+(S.me.day||"—"));
  txt("hqCityName",S.me.city+" winter headquarters");
  const citySlug=Object.hasOwn(CITY_SLUG,S.me.city)?CITY_SLUG[S.me.city]:null;
  const cityImage=el("hqCityArt");
  if(citySlug){cityImage.src="/art/cities/"+citySlug+".webp";el("hqCityCrest").src="/art/v290/cities/crests/"+citySlug+"_crest.png";}
  else {cityImage.removeAttribute("src");el("hqCityCrest").removeAttribute("src");}
  cityImage.alt="";
  const ammo=Number(S.me.resources?.snowballs||0);
  txt("hqNextMove",ammo>0?
      "You've got "+fmt(ammo)+" snowballs ready. Pick a rival or confront the Snow Don.":
      "Ammunition is low. Explore the Winter Market or check back for regeneration.");
 txt("ammoValue",S.me.resources?.snowballs);txt("warmthValue",S.me.resources?.warmth);
 txt("flakeValue",S.me.resources?.snowflakes);txt("scoreValue",fmt(S.me.score));
 txt("shopBalance",fmt(S.me.resources?.snowflakes));
 showResourceArtwork(S.me.resources,S.me.score);
 const hustle=S.me.winter_hustle;
 txt("ammoSub",hustle?.active?"Winter Hustle · "+fmt(hustle.interval_seconds/60)+" min regeneration":S.me.resources?.next_snowball_at?"Regenerating snowballs":"Ready for action");
 txt("phaseValue",S.me.phase.toUpperCase());txt("sideStatus",S.me.phase.toUpperCase());
 txt("sideStatusDetail","Day "+(S.me.day||"—")+" of 7 · "+S.me.city);
 showHq();showWinterHustle();updatePlayControls();
}
function showVerification(){
 const links=S.session?.links||[];
 const linked=!S.config?.official_game&&!!S.session&&!!S.me?.registered&&
    links.some(x=>x.provider==="discord")&&links.some(x=>x.provider==="underworld");
 el("crossPlatformPanel").classList.toggle("hidden",!linked);
 if(!linked)return;
 const v=S.verification;
 txt("verificationIdentity","✓ Underworld and Discord linked to player "+S.session.player_id+".");
 if(!v||v.state==="not_started"){
   txt("verificationState","Not started. Save a baseline before your Discord move.");
   txt("verificationDiscord","Discord confirmation: waiting for verification.");
   txt("verificationGameplay","Discord gameplay: waiting for an actual game action.");
   txt("verificationReverse","Website → Discord reverse check: optional.");
   txt("verificationCounts","No activity in the current check.");
   txt("verificationDelta","Official progress will be compared after verification starts.");
   return;
 }
 if(v.state==="expired"){
   txt("verificationState","Verification expired after 15 minutes. Start a fresh test.");
   txt("verificationDiscord","No current Discord proof.");
   txt("verificationGameplay","No current gameplay proof.");
   txt("verificationReverse","Reverse check: not completed.");
   txt("verificationCounts","The previous test has expired.");
   txt("verificationDelta","Start a new check to record a fresh baseline.");
   return;
 }
 txt("verificationState",v.discord_gameplay_verified?
     "✓ Discord action recorded in the same official game database.":
     v.discord_confirmed?"✓ Same player verified on Discord. Now perform a game action.":
     "Awaiting the /snowbridge verify Discord command.");
 txt("verificationDiscord",v.discord_confirmed?
     "✓ Discord interaction authenticated as this canonical player.":
     "○ Discord confirmation pending. Run /snowbridge verify.");
 txt("verificationGameplay",v.discord_gameplay_verified?
     "✓ A real Discord crafting, PvP or boss action was recorded after this test started.":
     "○ No verified Discord gameplay yet. Use /snowbridge craft or /snowbridge boss.");
 txt("verificationReverse",v.web_gameplay_seen_by_discord?
     "✓ Discord re-read progress after a website action.":
     "○ Optional: act on this website, then run /snowbridge verify again.");
 txt("verificationCounts","Official events since baseline: Discord "+fmt(v.discord_action_count)+
     " · Website "+fmt(v.web_action_count));
 const d=v.delta||{},pieces=[];
 for(const [key,name] of [["score","points"],["snowballs","snowballs"],["snowflakes","Snowflakes"],
                           ["warmth","warmth"],["boss_hp","Snow Don HP"]]){
   const value=Number(d[key]||0);
   if(value)pieces.push((value>0?"+":"")+fmt(value)+" "+name);
 }
 for(const [item,count] of Object.entries(d.inventory||{})){
   if(count)pieces.push((count>0?"+":"")+fmt(count)+" "+item);
 }
 txt("verificationDelta","Changes from website baseline: "+(
     pieces.length?pieces.join(" · "):"No stable game values changed yet."));
}
function renderProgress(){
 const p=S.progress;
 if(!p?.registered){txt("progressSummary","Loading official shared progress…");return}
 txt("progressSummary","Official score: "+fmt(p.score)+" · "+fmt(p.snowballs)+
     " snowballs · "+fmt(p.snowflakes)+" snowflakes · Snow Don "+
     fmt(p.boss_hp)+"/"+fmt(p.boss_max_hp)+" HP.");
}
function raidHealthView(raid){
 const known=raid?.hp!=null&&Number.isFinite(Number(raid.hp))&&Number(raid.max_hp)>0&&Number.isFinite(Number(raid.max_hp))&&raid.state!=="disabled";
 if(!known)return {known:false,percent:0,damage:0,milestones:[]};
 const percent=Math.max(0,Math.min(100,100*Number(raid.hp)/Number(raid.max_hp)));
 return {known:true,percent,damage:100-percent,milestones:[25,50,75,100].filter(m=>100-percent>=m)};
}
function raidContribution(session,me,world,hq,rules,fresh){
 const own=!!(session&&me?.registered&&session.player_id!=null&&String(session.player_id)===String(me.player_id));
 const daily=own&&world?.day===me.day&&Number.isInteger(me.day)&&fresh;
 const record=own&&hq?.registered&&fresh;
 const num=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
 const attempts=daily?num(world.boss_attempts):null,limit=num(world?.boss_limit??rules?.boss_limit),points=daily?num(world.boss_points):null;
 return {attempts,limit:daily?limit:null,remaining:attempts!==null&&limit!==null?Math.max(0,limit-attempts):null,
  points,damage:record?num(hq.records?.boss_damage):null};
}
function showRaidContribution(){
 const v=raidContribution(S.session,S.me,S.world,S.hq,S.config?.play_rules,S.privateFresh);
 txt("raidPersonalDamage",v.damage==null?"—":fmt(v.damage));
 txt("raidPersonalPoints",v.points==null?"—":fmt(v.points));
 txt("raidPersonalAttempts",v.attempts==null?"—":fmt(v.attempts)+(v.limit==null?"":" / "+fmt(v.limit)));
 txt("raidQuota",v.remaining==null?"Daily attack allowance unavailable":fmt(v.remaining)+" attacks left today");
}
// Always derive the transparent battlefield portrait from confirmed shared HP.
function bossPortraitSelection(raid){
 const known=raidHealthView(raid).known;
 const tier=known?bossArtTier(raid.hp,raid.max_hp):null;
 return {tier,path:tier===0?"/art/v290/boss/snow_don_0.webp":"/art/boss/snow_don_"+(tier??100)+".png"};
}
function confirmedBossPortrait(raid,result,day){
 if(!raid||raid.day!==day||result?.day!==day||result.kind!=="boss"||
  result.repeated||result.echo||result.hit!==true||raid.state==="disabled"||
  !Number.isFinite(result.hp_after)||result.hp_after<0||
  !Number.isFinite(result.max_hp)||result.max_hp<=0||result.max_hp!==raid.max_hp||
  result.hp_after>result.max_hp||!raidHealthView(raid).known)return null;
 // A concurrent shared hit may already have lowered HP further.
 return bossPortraitSelection({...raid,hp:Math.min(raid.hp,result.hp_after)});
}
// Retain a confirmed local hit while a public refresh is unavailable.
 // A successful fresh snapshot always replaces this overlay, including host resets.
function raidDisplaySnapshot(raid,confirmed){
 if(!confirmed||!raidHealthView(raid).known||raid.day!==confirmed.day||raid.max_hp!==confirmed.max_hp)return raid;
 return {...raid,hp:Math.min(raid.hp,confirmed.hp)};
}
function recordConfirmedRaidHp(result,day){
 const raid=raidDisplaySnapshot(S.raid,S.confirmedRaidHp);
 if(!confirmedBossPortrait(raid,result,day))return false;
 S.confirmedRaidHp={day,max_hp:result.max_hp,hp:Math.min(raid.hp,result.hp_after)};
 // Ignore a public request that began before this confirmed hit.
 ++S.bossRequest;S.bossPending=false;S.bossStale=true;S.raidVictory=null;
 return true;
}
function setBossPortrait(portrait,path,tier){
 if(!portrait||el("bossCombatStage")?.dataset.combatEffect)return;
 const old=portrait.getAttribute("src");
 // Error handling must not substitute a misleading undamaged portrait.
 portrait.onerror=()=>{if(portrait.getAttribute("src")===path)el("bossPortraitError")?.classList.remove("hidden")};
 if(old!==path){
  el("bossPortraitError")?.classList.add("hidden");
  portrait.onload=()=>{
   if(portrait.getAttribute("src")!==path)return;
   el("bossPortraitError")?.classList.add("hidden");
   if(old&&motionEnabled()&&el("page-boss")?.classList.contains("active")&&!document.hidden)
    portrait.animate?.([{opacity:.42},{opacity:1}],{duration:330,easing:"ease-out"});
  };
  portrait.src=path;
 }
 portrait.dataset.tier=tier==null?"":String(tier);
}
// Daily shared victory is read-only, independently validated against current raid.
function verifiedRaidVictory(raid,report,stale=false){
 if(stale||raid?.state!=="defeated"||!Number.isInteger(raid.day)||raid.day<1||raid.day>7||
  report?.day!==raid.day||report.enabled!==true||report.defeated!==true||
  report.remaining_hp!==0||raid.hp!==0||report.max_hp!==raid.max_hp||!(report.max_hp>0))return null;
 return report;
}
function victorySummary(raid,report,session,stale=false){
 const r=verifiedRaidVictory(raid,report,stale);
 const num=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
 const name=typeof r?.final_hitter==="string"?r.final_hitter.trim():"";
 const member=r&&session?.player_id!=null&&Array.isArray(r.members)?r.members.find(m=>String(m.user_id)===String(session.player_id)):null;
 return {verified:!!r,finalHitter:name||null,damage:num(r?.shared_damage),hits:num(r?.hit_count),contributors:num(r?.contributors),
  personalDamage:r&&session?.player_id!=null&&Array.isArray(r.members)?num(member?.shared_damage??0):null,
  personalHits:r&&session?.player_id!=null&&Array.isArray(r.members)?num(member?.shared_hits??0):null,
  personalEchoes:r&&session?.player_id!=null&&Array.isArray(r.members)?num(member?.echo_attacks??0):null};
}
function showVictoryDetails(){
 const v=victorySummary(S.raid,S.raidVictory,S.session,S.bossStale);
 txt("raidFinalHitter",v.finalHitter||"Final hitter not recorded or unavailable");
 for(const [id,value] of [["victoryDamage",v.damage],["victoryHits",v.hits],["victoryContributors",v.contributors],
  ["victoryPersonalDamage",v.personalDamage],["victoryPersonalHits",v.personalHits],["victoryPersonalEchoes",v.personalEchoes]])txt(id,value==null?"—":fmt(value));
 const panel=el("victoryPersonal");if(panel)panel.classList.toggle("hidden",!S.session||!v.verified);
 txt("victoryReportStatus",v.verified?"Verified shared raid record. Echo damage is excluded from the defeated boss.":"Shared victory details unavailable — refresh to retry.");
 return v;
}
function showBoss(){
 const raid=raidDisplaySnapshot(S.raid,S.confirmedRaidHp),known=raid?.hp!=null&&Number(raid.max_hp)>0;
 const hp=known?Number(raid.hp):0,max=known?Number(raid.max_hp):0;
 const state=raid?.state||"waiting",defeated=state==="defeated",disabled=state==="disabled";
 const health=raidHealthView(raid),visibleHealth=health.known,percent=health.percent;
 const selection=bossPortraitSelection(raid),tier=selection.tier;
 for(const id of ["snowDonHero","bossScene"])el(id).dataset.bossState=state;
 const art=el("heroBossArt"),portrait=el("bossPortrait");
 const splash=raid?.splash||"/art/v290/boss/phase_ice.webp";
 const portraitPath=selection.path;
 if(art.getAttribute("src")!==splash)art.src=splash;
 setBossPortrait(portrait,portraitPath,tier);
 art.dataset.tier=tier==null?"":String(tier);
 art.alt=defeated?"Original Discord Snow Don final defeat scene":"Original Discord Snow Don cinematic: "+(raid?.title||"awaiting the raid");
 portrait.alt=defeated?"Original Discord defeated Snow Don portrait":tier==null?"Original Snow Don portrait":"Discord Snow Don damage portrait — "+tier+"% health tier";
  showVictoryDetails();
 el("heroLiveTitle").classList.toggle("hidden",defeated);el("heroDefeatTitle").classList.toggle("hidden",!defeated);
 txt("heroLede",defeated?"The shared Snow Don has fallen. The city celebrates. Visit the raid aftermath or continue your permitted daily activities.":"Six cities. Seven days. One very angry Snow Don. Grab your ammunition, pick your city and make a name for yourself.");
 const status=visibleHealth?fmt(hp)+" / "+fmt(max)+" HP · "+(raid?.title||""):(raid?.title||"Awaiting the Snow Don");
 txt("heroBossStatus",status+(S.bossStale?" · Refresh pending":""));
 txt("heroArtCaption",defeated?"THE FINAL SNOWFALL":(raid?.title||(S.config?.official_game?"OPERATION SNOWFALL · CHRISTMAS 2026":"ART FROM THE ORIGINAL DISCORD EVENT")));
 txt("heroBossLink",defeated?"View the aftermath":"Meet the Snow Don");
 txt("hqBossLink",defeated?"View boss aftermath":"🎯 Attack Snow Don");
 for(const id of ["heroBossLink","hqBossLink"]){const link=el(id);if(link)link.dataset.nav=defeated&&!S.bossStale?"boss/aftermath":"boss/battle";}
 txt("bossHeadline",defeated?"Frozen Echo":disabled?"The boss is disabled":visibleHealth&&hp===0&&S.bossStale?"Final hit recorded — awaiting shared status":visibleHealth?"The Snow Don lives.":"The boss awaits.");
 txt("bossPhase",raid?.title||"The city is waiting");
 txt("raidDay",raid?.day?"SNOW DON / DAY "+raid.day+" OF 7":"SNOW DON / CURRENT STATUS");
 txt("bossHpText",visibleHealth?fmt(hp)+" / "+fmt(max)+" HP":"— / — HP");
 txt("bossDamage",visibleHealth?Math.round(100-percent)+"% damage taken":"—");
 const bar=el("bossHpBar");bar.style.width=percent+"%";
 if(visibleHealth)bar.parentElement.setAttribute("aria-valuenow",String(Math.round(percent)));
 else bar.parentElement.removeAttribute("aria-valuenow");
 const markers=el("bossMilestones");if(markers){
  for(const marker of markers.querySelectorAll("[data-damage-milestone]"))marker.classList.toggle("reached",health.milestones.includes(Number(marker.dataset.damageMilestone)));
 }
 const next=health.known?[25,50,75,100].find(n=>!health.milestones.includes(n)):null;
 txt("bossNextMilestone",!health.known?"":next?"Next milestone: "+next+"% damage":"All damage milestones reached");
 for(const [id,key] of [["raidHits","hit_count"],["raidContributors","contributors"],["raidMisses","misses"]])
  txt(id,raid?.[key]==null?"—":fmt(raid[key]));
 txt("raidSummary",raid?.echo_attacks==null?"Raid statistics will appear once the boss spawns.":fmt(raid.echo_attacks)+" frozen-echo attempts · shared raid totals exclude echo damage.");
 txt("bossFreshness",S.bossStale?(raid?"Last known raid status — refresh pending.":"Raid unavailable — refresh pending."):raid?"Synced with the shared raid · refreshes every 30 seconds while this page is visible.":"Waiting for the shared raid.");
 txt("bossActionTitle",defeated?"Frozen Echo":"Raid rules");
 txt("bossActionText",defeated?"The real Don is defeated. The existing frozen-echo action remains available under the normal game rules; it cannot defeat him again.":"Attack the shared Snow Don with your snowballs. Daily limits apply.");
 updateRaidControls();
}
async function refreshBossVisual(){
 const sequence=++S.bossRequest;S.bossPending=true;
 try{
  const raid=await get("/v1/web/boss");
  if(sequence!==S.bossRequest)return;
  if(!["waiting","disabled","healthy","cracked","wounded","critical","defeated"].includes(raid.state))throw Error("Missing raid status");
  S.raid=raid;S.confirmedRaidHp=null;S.bossStale=false;
  S.raidVictory=null;
  // Do not block health updates on a secondary read; only a matching,
  // confirmed report may publish a final hitter or personal summary.
  showBoss();showEvent();
  if(raid.state==="defeated"&&Number.isInteger(raid.day)&&raid.day>=1&&raid.day<=7){
   try{
    const report=await get("/v1/game/raid?day="+raid.day);
    if(sequence!==S.bossRequest)return;
    S.raidVictory=verifiedRaidVictory(S.raid,report,S.bossStale);
   }catch{if(sequence===S.bossRequest)S.raidVictory=null;}
  }
 }catch{
  if(sequence!==S.bossRequest)return;
  S.bossStale=true;S.raidVictory=null;
 }finally{
  if(sequence===S.bossRequest){S.bossPending=false;showBoss();showEvent()}
 }
}
function showBossRecap(r){
 const echo=!!r.echo,final=r.hit===true&&r.final_blow===true&&!echo;
 txt("bossRecapTitle",r.repeated?"Previously recorded raid":final?"The final blow!":echo?"Frozen echo encounter":r.hit?"Direct hit!":"The Don dodged the shot.");
 txt("bossRecapText",(r.hit?(echo?"Echo damage: ":"Damage: ")+fmt(r.damage)+" · "+fmt(r.points)+" points.":"No hit this attempt.")+
    (r.repeated?" Previously recorded action.":""));
 const image=el("bossRecapArt"),tier=bossArtTier(r.hp_after,r.max_hp);
 image.src=final?"/art/v290/boss/victory_screen.webp":tier===0?"/art/v290/boss/snow_don_0.webp":"/art/boss/snow_don_"+tier+".png";
 image.alt=final?"Original Discord final-blow victory artwork":"Snow Don artwork at the recorded encounter's remaining health";
 el("bossRecap").classList.remove("hidden");
}
function showTargets(){
 let node=el("targetSelect"),current=node.value;
 node.innerHTML="<option value=''>"+(!S.session?"Sign in to find rivals":!S.targetsReady?"Refresh to find rivals":S.targets.length?"Choose a rival":"No eligible rivals")+"</option>"+S.targets.map(t=>"<option value='"+esc(t.player_id)+"'>"+esc(t.mr_username)+" — "+esc(t.city)+"</option>").join("");
 if(S.targets.some(t=>String(t.player_id)===current))node.value=current;
 else if(!S.chosenTarget&&S.targets.length){node.value=String(S.targets[0].player_id);S.chosenTarget=true}
 if(S.lastThrow&&S.pendingActions.has(requestKey("/v1/game/throw",S.lastThrow.body))){
  const key=S.lastThrow.body.target_player_id;
  if(!S.targets.some(t=>String(t.player_id)===key))node.insertAdjacentHTML("beforeend","<option value='"+esc(key)+"'>"+esc(S.lastThrow.target?.mr_username||"Previous rival")+" · retry unconfirmed throw</option>");
  node.value=key;el("throwStyle").value=S.lastThrow.body.style;
 }
 updatePlayControls();
}
function showBoard(){
 el("leaderboard").innerHTML=S.board.length?S.board.map((r,i)=>"<div class='score-row'><span class='rank'>"+(i+1)+"</span><div><strong>"+esc(r.mr_username)+"</strong><small>"+esc(r.city)+"</small></div><span class='score-total'><img src='"+resourceArtUrl("points",r.score)+"' alt='' loading='lazy'><strong>"+fmt(r.score)+" pts</strong></span></div>").join(""):"<div class='empty'>The scoreboard is waiting for its first winner.</div>";
}
// Original Discord v290 artwork landmarks and city palette.
const CITY_META=Object.freeze({
 "Chicago":{x:593,y:210,color:"#f07a74",lx:-25,ly:-23},
 "New York":{x:784,y:231,color:"#85bafb",lx:35,ly:-20},
 "Detroit":{x:657,y:202,color:"#c09bea",lx:5,ly:-26},
 "Philadelphia":{x:768,y:244,color:"#edc479",lx:30,ly:25},
 "Las Vegas":{x:208,y:310,color:"#e9a0d2",lx:6,ly:-25},
 "Los Angeles":{x:165,y:347,color:"#84dcbb",lx:-20,ly:28}
});
const knownCity=city=>Object.hasOwn(CITY_META,city);
const cityAsset=(city,type)=>{
 if(!knownCity(city))return "";
 const slug=CITY_SLUG[city];
 return type==="skyline"?"/art/cities/"+slug+".webp":"/art/v290/cities/"+(type==="crest"?"crests/"+slug+"_crest.png":"banners/"+slug+"_district_banner.png");
};
function territoryView(board,city){
 const banner=board?.banners?.find(b=>b.city===city)||null;
 const match=board?.matches?.find(m=>[m.city_a,m.city_b].includes(city))||null;
 const held=board?.districts?.filter(d=>d.owner===city)||[];
 const home=board?.districts?.find(d=>d.kind==="home"&&d.contenders?.includes(city))||null;
 const results=match?[match.rally_owner,match.duel_owner]:[];
 const wins=results.filter(owner=>owner===city).length,losses=results.filter(owner=>knownCity(owner)&&owner!==city).length;
 const archived=board?.day!=null&&(board.day<board.current_day||["closed","finalized"].includes(board.phase));
 return {banner,match,held,home,wins,losses,archived,
  outcome:wins>0&&losses===0?"victory":losses>0&&wins===0?"defeat":wins&&losses?"mixed":"neutral"};
}
// Active siege is pinned to the actual shared world snapshot, never a browsed historical day.
function siegeAssignment(world,me,config){
 if(!me?.registered||!knownCity(me.city)||world?.city!==me.city||!Number.isInteger(world.day)||world.day<1||world.day>7||world.day!==me.day)return null;
 const pair=config?.rival_schedule?.[String(world.day)]?.find(p=>Array.isArray(p)&&p.length===2&&p.includes(me.city)&&p.every(knownCity));
 const rival=pair?.find(city=>city!==me.city)||null;
 const known=Number.isFinite(world.siege_hp)&&world.siege_hp>=0&&Number.isFinite(world.siege_max_hp)&&world.siege_max_hp>0&&world.siege_hp<=world.siege_max_hp;
 return {home:me.city,rival,day:world.day,known,cleared:known&&world.siege_hp===0,percent:known?hqPercent(world.siege_hp,world.siege_max_hp):0};
}
function siegeImage(id,src,alt=""){
 const n=el(id);if(src){if(n.getAttribute("src")!==src)n.src=src;n.alt=alt;n.classList.remove("hidden")}
 else{n.removeAttribute("src");n.alt="";n.classList.add("hidden")}
}
const SIEGE_STAGE_ART=Object.freeze({
 intact:["fortress-intact","Fortress intact"],light:["fortress-light","Light damage"],heavy:["fortress-heavy","Heavy damage"],critical:["fortress-critical","Critical damage"],breached:["fortress-breached","Fortress breached"]
});
function siegeStage(assignment){
 if(!assignment?.known||!Number.isFinite(assignment.percent))return "unknown";
 if(assignment.cleared)return "breached";
 const hp=assignment.percent;
 return hp>75?"intact":hp>50?"light":hp>25?"heavy":"critical";
}
function siegeEffect(result){
 if(!result||result.repeated)return "";
 return result.hit?(result.final_blow&&!result.echo?"breach":result.echo?"echo":"hit"):"miss";
}
// One presentation-only controller for all three confirmed combat actions.
const COMBAT_STAGES=Object.freeze({throw:"alleyBattlefield",boss:"bossCombatStage",siege:"siegeBattleStage"});
const combatAnimations=new Map();
function combatEffect(kind,result,recovered=false){
 if(!Object.hasOwn(COMBAT_STAGES,kind)||recovered||!result||result.repeated||typeof result.hit!=="boolean")return "";
 if(!result.hit)return "miss";
 if(kind==="throw")return result.knocked_out?"knockout":result.critical?"critical":"hit";
 return siegeEffect(result);
}
// Visual timings are separate from authoritative gameplay rules.
const COMBAT_FLIGHTS=Object.freeze({
 quick:Object.freeze({hit:280,miss:400,arc:3}),
 standard:Object.freeze({hit:450,miss:600,arc:15}),
 power:Object.freeze({hit:660,miss:780,arc:25}),
 golden:Object.freeze({hit:520,miss:650,arc:19})
});
function combatVisualPlan(kind,effect,options={}){
 const alley=kind==="throw",style=alley&&Object.hasOwn(COMBAT_FLIGHTS,options?.style)?options.style:"standard";
 const trail=alley&&["snow_trail","candy_trail"].includes(options?.trail)?options.trail:"none";
 const flight=COMBAT_FLIGHTS[style],miss=effect==="miss",flightMs=miss?flight.miss:flight.hit;
 const impactMs=miss?0:effect==="knockout"?850:effect==="critical"?750:620;
 const duration=effect==="breach"&&kind==="boss"?1950:effect==="breach"&&kind==="siege"?1550:flightMs+impactMs+50;
 return {style,trail,flightMs,impactMs,arc:flight.arc,duration};
}
function applyCombatVisualPlan(stage,plan){
 stage.dataset.throwStyle=plan.style;stage.dataset.throwTrail=plan.trail;
 stage.style?.setProperty?.("--combat-flight",plan.flightMs+"ms");
 stage.style?.setProperty?.("--combat-impact-duration",plan.impactMs+"ms");
 stage.style?.setProperty?.("--combat-arc",plan.arc+"%");
}
// Convert the real rendered avatar landmarks to the shared effect layer's
// coordinate space, so mobile and desktop throws land on the same portrait.
function alleyShotCoordinates(stage,ball,rival){
 if(!stage||!ball||!rival||stage.width<=0||stage.height<=0||ball.width<=0||ball.height<=0||rival.width<=0||rival.height<=0)return null;
 const values=[stage.left,stage.top,stage.width,stage.height,ball.left,ball.top,ball.width,ball.height,rival.left,rival.top,rival.width,rival.height];
 if(!values.every(Number.isFinite))return null;
 const px=x=>Math.max(0,Math.min(100,(x-stage.left)/stage.width*100));
 const py=y=>Math.max(0,Math.min(100,(y-stage.top)/stage.height*100));
 return {shotX:px(ball.left+ball.width/2),shotY:py(ball.top+ball.height/2),
  hitX:px(rival.left+rival.width*.54),hitY:py(rival.top+rival.height*.40),
  missX:99,missY:Math.max(2,py(rival.top)-3)};
}
function alignAlleyShot(stage){
 const layer=stage?.querySelector?.(".combat-effects"),ball=el("alleyPlayerSnowball"),rival=el("rivalPortraitWell");
 if(!layer?.style?.setProperty||!ball?.getBoundingClientRect||!rival?.getBoundingClientRect)return;
 const p=alleyShotCoordinates(layer.getBoundingClientRect(),ball.getBoundingClientRect(),rival.getBoundingClientRect());
 if(!p)return;
 for(const [key,value] of Object.entries(p))layer.style.setProperty("--"+key.replace(/[XY]$/,c=>"-"+c.toLowerCase()),value.toFixed(2)+"%");
}
function combatStageVisible(kind){
 if(document.hidden)return false;
 const page=el("page-"+(kind==="throw"?"combat":kind==="boss"?"boss":"cities"));
 if(!page?.classList.contains("active"))return false;
 if(kind==="siege"&&page.dataset.workspace!=="siege")return false;
 if(kind==="boss"&&page.dataset.workspace&&page.dataset.workspace!=="battle")return false;
 if(kind==="throw"&&(el("rivalAppearance")?.classList.contains("hidden")||el("alleyPlayerAppearance")?.classList.contains("hidden")))return false;
 return true;
}
function bossImpactLabel(result){
 if(!result||result.repeated||typeof result.hit!=="boolean")return "";
 if(!result.hit)return "MISS";
 const damage=result.damage;
 return typeof damage==="number"&&Number.isFinite(damage)&&damage>=0?"−"+damage.toLocaleString("en-GB")+(result.echo?" ECHO":" HP"):"HIT";
}
function clearCombatEffect(kind){
 const stage=el(COMBAT_STAGES[kind]),active=combatAnimations.get(kind);
 if(stage){
  delete stage.dataset.combatEffect;delete stage.dataset.effect;delete stage.dataset.throwStyle;delete stage.dataset.throwTrail;
  if(kind==="boss"){const number=stage.querySelector?.(".boss-floating-damage");if(number)number.textContent="";}
  for(const key of ["--combat-flight","--combat-impact-duration","--combat-arc"])stage.style?.removeProperty?.(key);
 }
 if(active){combatAnimations.delete(kind);clearTimeout(active.timer);if(active.soundTimer!=null)clearTimeout(active.soundTimer);active.resolve(false);}
}
function clearCombatEffects(){for(const kind of Object.keys(COMBAT_STAGES))clearCombatEffect(kind);clearReportReplay();}
function clearSiegeEffect(){clearCombatEffect("siege");}
function playCombatEffect(kind,result,recovered=false,options={}){
 const effect=combatEffect(kind,result,recovered);
 if(!effect)return Promise.resolve(false);
 clearCombatEffect(kind);
 const stage=el(COMBAT_STAGES[kind]);
 if(!stage||!motionEnabled()||!combatStageVisible(kind))return Promise.resolve(false);
 // Animation is cosmetic: no API call or mutation. A short, bounded pause
 // keeps the selected target/old portrait visible until the shot arrives.
 if(kind==="throw")alignAlleyShot(stage);
 if(kind==="boss"){const number=stage.querySelector?.(".boss-floating-damage");if(number)number.textContent=bossImpactLabel(result);}
 const plan=combatVisualPlan(kind,effect,options);
 applyCombatVisualPlan(stage,plan);
 void stage.offsetWidth;stage.dataset.combatEffect=effect;
 return new Promise(resolve=>{
  const timer=setTimeout(()=>{
   combatAnimations.delete(kind);clearCombatEffect(kind);resolve(true);
  },plan.duration);
  // Optional sound only for the currently visible, fresh encounter, never a retry.
  const soundTimer=kind==="throw"&&typeof options?.sound==="function"?setTimeout(()=>{
   if(combatStageVisible(kind)&&motionEnabled())try{options.sound(effect)}catch{}
  },plan.flightMs):null;
  combatAnimations.set(kind,{timer,soundTimer,resolve});
 });
}
// City artwork enhancement must never remove the functional vector fallback.
function cityPictureFallback(img){
 const picture=img?.closest?.("picture"),source=picture?.querySelector("source[type='image/webp']");
 const painted=source?.getAttribute("srcset");
 if(!painted)return false;
 source.dataset.failedSrc=painted;
 source.removeAttribute("srcset");
 return true;
}
function cityPaintedSource(source,src){
 if(!source)return;
 if(!src||source.dataset.failedSrc===src){source.removeAttribute("srcset");return;}
 if(source.getAttribute("srcset")!==src)source.setAttribute("srcset",src);
}
function cityNavArtReady(img){
 img.dataset.ready=String(!!img.complete&&img.naturalWidth>0);
}
function cityMapFallback(img){
 if(img?.dataset.painted!=="true")return false;
 img.dataset.painted="false";
 img.src=img.dataset.vectorSrc;
 return true;
}
function bindCityArt(){
 const root=el("page-cities");
 if(!root)return;
 root.addEventListener("error",event=>{
  const img=event.target;
  if(img?.id==="cityNationalArt"){if(cityMapFallback(img))showCities();return;}
  if(img?.classList?.contains("city-nav-art")){img.dataset.ready="false";return;}
  if(img?.id==="siegeFortArt"||img?.classList?.contains("district-art"))cityPictureFallback(img);
 },true);
 root.querySelectorAll(".city-nav-art").forEach(img=>{
  img.addEventListener("load",()=>cityNavArtReady(img));
  cityNavArtReady(img);
 });
 const nationalArt=el("cityNationalArt");
 if(nationalArt&&typeof Image==="function"){
  const painted=new Image();
  painted.onload=()=>{
   if(!painted.naturalWidth||!painted.naturalHeight||Math.abs(painted.naturalWidth/painted.naturalHeight-16/9)>.02)return;
   nationalArt.dataset.painted="true";
   nationalArt.src=nationalArt.dataset.paintedSrc;
   showCities();
  };
  painted.onerror=()=>{nationalArt.dataset.painted="false";};
  painted.src=nationalArt.dataset.paintedSrc;
 }
}
function showSiege(){
 if(!el("citySiege"))return;
 const account=S.session&&S.me?.registered&&String(S.session.player_id)===String(S.me.player_id),world=account?S.world:null,a=siegeAssignment(world,account?S.me:null,S.config),rules=S.config?.play_rules||{};
 txt("siegeSnapshotNote",a?.known&&!S.privateFresh?"Last known fortress status · refresh before attacking.":"");
 const siegeRoot=el("citySiege"),scene=el("siegeBattleStage"),stage=siegeStage(a);
 siegeRoot.dataset.siegeState=!a?.known?"waiting":a.cleared?"cleared":"active";
 if(scene){
  const owner=a?String(S.session?.player_id)+"|"+S.arcadeEpoch+"|"+a.home+"|"+a.day:"";
  if(scene.dataset.owner!==owner){scene.dataset.owner=owner;clearSiegeEffect();el("siegeOutcome")?.classList.add("hidden");}
  const info=SIEGE_STAGE_ART[stage],art=el("siegeFortArt"),src=info?"/static/adventure-art/siege/"+info[0]+".svg":"/art/v290/items/siege.png";
  scene.dataset.fortStage=stage;
  const painted=el("siegePaintedSource"),paintedSrc=info?"/static/adventure-art/city-wars/"+info[0]+".webp":"";
  cityPaintedSource(painted,paintedSrc);
  if(art.getAttribute("src")!==src)art.src=src;
  art.alt=info?info[1]+" · shared city fortress":"Snowfall fortress; awaiting shared health";
  txt("siegeStageLabel",info?info[1]:"Awaiting status");
 }
 el("siegeMatchup").classList.toggle("hidden",!a?.rival);
 siegeImage("siegeRivalSkyline",a?.rival?cityAsset(a.rival,"skyline"):null,a?.rival?a.rival+" daily rival skyline":"");
 siegeImage("siegeHomeCrest",a?cityAsset(a.home,"crest"):null);
 siegeImage("siegeRivalCrest",a?.rival?cityAsset(a.rival,"crest"):null);
 txt("siegeHomeName",a?.home||"");txt("siegeRivalName",a?.rival||"");
 txt("siegeDay",a?"CITY SIEGE · DAY "+a.day+" OF 7":"CITY SIEGE · DAILY ASSIGNMENT");
 txt("siegeTitle",a?.rival?a.home+" vs "+a.rival:a?a.home+" city siege":"Your city's siege");
 txt("siegeRivalNote",a?.rival?"Today's City Wars matchup · separate from the NPC fortress below.":a?"Your daily rival is unavailable.":"Sign in and wait for kickoff to see your city's assignment.");
 txt("siegeFortTitle",a?.known?a.cleared?"Fortress breached · echo available":a.home+" shared fortress":"Awaiting siege status");
 txt("siegeHpText",a?.known?fmt(world.siege_hp)+" / "+fmt(world.siege_max_hp)+" HP":"— / — HP");
 txt("siegeDamage",a?.known?Math.round(100-a.percent)+"% damage taken":"—");
 el("siegeHpBar").style.width=(a?.percent||0)+"%";
 if(a?.known)el("siegeHealthTrack").setAttribute("aria-valuenow",String(Math.round(a.percent)));else el("siegeHealthTrack").removeAttribute("aria-valuenow");
 const siegeLimit=world?.siege_limit??rules.siege_limit;
 txt("siegeAttempts",a&&typeof siegeLimit==="number"&&typeof world.siege_attempts==="number"?Math.max(0,siegeLimit-world.siege_attempts):"—");
 txt("siegePoints",a&&typeof world.siege_points==="number"?fmt(world.siege_points):"—");
}
function showSiegeOutcome(r){
 if(!S.session||!S.me?.registered||r.day!==S.me.day||r.city!==S.me.city)return;
 el("siegeOutcome").classList.remove("hidden");
 const effect=siegeEffect(r);
 el("siegeOutcome").dataset.result=r.repeated?"repeated":effect;
 txt("siegeOutcomeTitle",r.repeated?"Previously recorded siege":r.final_blow&&!r.echo?"Fortress breached!":r.echo?"Fortress echo encounter":r.hit?"Direct hit!":"Snowball missed");
 txt("siegeOutcomeText","Day "+fmt(r.day)+" · "+(r.city||"Your city")+" · "+(r.hit?fmt(r.damage)+" damage · +"+fmt(r.points)+" points.":"No points from this attempt.")+(r.repeated?" Previously recorded, not a second charge.":""));
}
function cityScore(n){return n==null?"—":(Number(n)/100).toLocaleString("en-GB",{maximumFractionDigits:2})}
const CITY_PAINTED_POS=Object.freeze({"Chicago":{x:622,y:193,lx:-35,ly:28},"Detroit":{x:692,y:171,lx:10,ly:-28},"New York":{x:859,y:185,lx:8,ly:-28},"Philadelphia":{x:835,y:208,lx:37,ly:27},"Las Vegas":{x:150,y:282,lx:40,ly:-20},"Los Angeles":{x:101,y:319,lx:35,ly:24}});
function mapMarkup(board,selected,home=null,painted=false){
 const positions=painted?Object.fromEntries(Object.entries(CITY_META).map(([k,m])=>[k,{...m,...CITY_PAINTED_POS[k]}])):CITY_META;
 const lines=(board?.matches||[]).filter(m=>knownCity(m.city_a)&&knownCity(m.city_b)).map(m=>{
  const a=positions[m.city_a],b=positions[m.city_b],color=knownCity(m.rally_owner)?CITY_META[m.rally_owner].color:"#b4bdc2";
  return '<line class="city-rival-route" x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'" stroke="'+color+'" stroke-width="3" stroke-dasharray="8 5" opacity=".85"/>';
 }).join("");
 const pins=Object.entries(positions).map(([city,m])=>{
  const v=territoryView(board,city),owned=v.home?.owner===city,active=selected===city,local=home===city;
  const label=city+" · "+(board?(owned?"Home district held":knownCity(v.home?.owner)?"Home district held by "+v.home.owner:"Neutral home district"):"Awaiting territory")+(local?" · Your city":"");
  const tx=m.x+m.lx,ty=m.y+m.ly,labelWidth=city.length*8+14;
  return '<g class="map-city-marker" data-map-city="'+esc(city)+'" tabindex="0" role="button" aria-pressed="'+active+'" aria-label="'+esc(label)+'"><title>'+esc(label)+'</title>'+
   '<circle class="map-city-pin" cx="'+m.x+'" cy="'+m.y+'" r="13" fill="#0b2031" stroke="'+(owned?m.color:"#a9b5bd")+'" stroke-width="3"/>'+
   (local?'<circle class="map-home-ring" cx="'+m.x+'" cy="'+m.y+'" r="18" fill="none" stroke="#f8cf76" stroke-width="2.5"/>':"")+
   (active?'<circle class="map-selected-ring" cx="'+m.x+'" cy="'+m.y+'" r="22" fill="none" stroke="#fff1c5" stroke-width="2" stroke-dasharray="3 3"/>':"")+
   '<image href="'+cityAsset(city,"crest")+'" x="'+(m.x-10)+'" y="'+(m.y-10)+'" width="20" height="20"/>'+
   '<path class="map-label-leader" d="M'+m.x+' '+m.y+' L'+tx+' '+(ty-5)+'"/>'+
   '<rect class="map-label-hit" x="'+(tx-labelWidth/2)+'" y="'+(ty-14)+'" width="'+labelWidth+'" height="20" rx="5" fill="#102432" fill-opacity=".72"/>'+
   '<text class="map-city-label" x="'+tx+'" y="'+ty+'" text-anchor="middle">'+esc(city)+'</text>'+
   '<circle class="map-city-hit" cx="'+m.x+'" cy="'+m.y+'" r="12" fill="transparent"/></g>';
 }).join("");
 return lines+pins;
}
const DISTRICT_ART=Object.freeze({
 "home:Chicago": {
  "slug": "loop",
  "name": "The Loop"
 },
 "home:New York": {
  "slug": "manhattan",
  "name": "Midnight Manhattan"
 },
 "home:Detroit": {
  "slug": "motor-yard",
  "name": "Motor Yard"
 },
 "home:Philadelphia": {
  "slug": "liberty-square",
  "name": "Liberty Square"
 },
 "home:Las Vegas": {
  "slug": "neon-boulevard",
  "name": "Neon Boulevard"
 },
 "home:Los Angeles": {
  "slug": "sunset-district",
  "name": "Sunset District"
 },
 "rally:0": {
  "slug": "north-frostline",
  "name": "North Frostline"
 },
 "duel:0": {
  "slug": "midnight-crossing",
  "name": "Midnight Crossing"
 },
 "rally:1": {
  "slug": "icebound-exchange",
  "name": "Icebound Exchange"
 },
 "duel:1": {
  "slug": "winter-rail-yard",
  "name": "Winter Rail Yard"
 },
 "rally:2": {
  "slug": "snowfall-boulevard",
  "name": "Snowfall Boulevard"
 },
 "duel:2": {
  "slug": "moonlit-docks",
  "name": "Moonlit Docks"
 }
});
function districtArt(d){
 const info=Object.hasOwn(DISTRICT_ART,d?.key)?DISTRICT_ART[d.key]:null;
 return info&&info.name===d.name?"/static/adventure-art/districts/"+info.slug+".svg":"";
}
function districtMarkup(d,home=null,day=null,archived=false,board=null){
 const banners=Array.isArray(board?.banners)?board.banners:[];
 const match=(Array.isArray(board?.matches)?board.matches:[]).find(m=>d.key==="rally:"+m.slot||d.key==="duel:"+m.slot);
 const banner=banners.find(b=>b.city===d.contenders?.[0]);
 let requirement="";
 if(d.kind==="home"){
  requirement="<p class='district-requirement'><strong>Capture requirement</strong> Complete the city mission and meet the active-member requirement."+
   (banner?"<small>"+esc(banner.mission_name)+": "+fmt(banner.mission_progress)+" / "+fmt(banner.mission_target)+(banner.mission_complete?" · Complete":"")+"<br>Active members: "+fmt(banner.active)+" / "+fmt(banner.stronghold_quorum)+" required</small>":"")+"</p>";
 }else if(d.kind==="rally"||d.kind==="duel"){
  const rally=d.kind==="rally",left=rally?match?.rally_a:match?.hits_a,right=rally?match?.rally_b:match?.hits_b;
  requirement="<p class='district-requirement'><strong>Capture requirement</strong> "+(rally?"More Rally Marks than your daily rival.":"More scoring snowball hits against your daily rival.")+
   (match?"<small>"+esc(match.city_a)+" "+fmt(left)+" · "+esc(match.city_b)+" "+fmt(right)+" "+(rally?"marks":"scoring hits")+"</small>":"")+"</p>";
 }
 const owner=knownCity(d.owner)?d.owner:null,kind=["home","rally","duel"].includes(d.kind)?d.kind:"";
 const status=owner?(owner===home?"home-held":"rival-held"):"neutral",art=districtArt(d);
 const participants=(Array.isArray(d.contenders)?d.contenders:[]).filter(knownCity);
 const contested=kind!=="home"&&participants.length===2&&day!=null&&!archived;
 const label=kind==="home"?"Home stronghold":kind==="rally"?"Rally frontier":"Duel frontier";
 return "<article class='district-card district-illustrated' data-district-kind='"+kind+"' data-district-status='"+status+"'"+(contested?" data-contested='true'":"")+" style='--district-owner:"+(owner?CITY_META[owner].color:"#a8b9c2")+"'>"+
 "<div class='district-scene'>"+(art?"<picture><source type='image/webp' srcset='/static/adventure-art/city-wars/"+DISTRICT_ART[d.key].slug+".webp'><img class='district-art' src='"+art+"' alt='' loading='lazy'></picture>":"")+
 "<span class='district-art-frame' aria-hidden='true'></span><span class='district-type'>"+label+"</span><div class='district-seal'>"+(owner?"<img src='"+cityAsset(owner,"crest")+"' alt='' loading='lazy'>":"<span aria-hidden='true'>◉</span>")+"</div>"+
 "<div class='district-scene-title'><strong>"+esc(d.name)+"</strong></div></div>"+
 "<div class='district-copy'><small>"+participants.map(esc).join(" vs ")+"</small><div class='district-owner'><span class='district-status-dot' aria-hidden='true'></span><span>"+esc(owner?(owner===home?"Held by your city · "+owner:"Held by "+owner):"Neutral")+"</span></div>"+
 (contested?"<span class='district-contested'>Active daily rivalry</span>":"")+requirement+"</div></article>";
}
function renderDistricts(board,home,selected,filter="all"){
 const districts=Array.isArray(board?.districts)?board.districts:[];
 if(!districts.length)return "<p class='empty'>District data is unavailable.</p>";
 const archived=board.day!=null&&(board.day<board.current_day||["closed","finalized"].includes(board.phase));
 const shown=districts.filter(d=>filter==="all"||filter==="home"&&d.kind==="home"||filter==="frontier"&&["rally","duel"].includes(d.kind)||filter==="held"&&home&&d.owner===home||filter==="selected"&&(d.owner===selected||d.contenders?.includes(selected))||filter==="neutral"&&!knownCity(d.owner));
 if(!shown.length)return "<p class='empty'>No districts match this view.</p>";
 return [["home","Home strongholds"],["frontier","Contested frontiers"]].map(([group,title])=>{
  const rows=shown.filter(d=>group==="home"?d.kind==="home":d.kind!=="home");
  return rows.length?"<section class='district-gallery-group'><h4>"+title+" <small>"+rows.length+"</small></h4><div class='district-gallery'>"+rows.map(d=>districtMarkup(d,home,board.day,archived||board.phase!=="live",board)).join("")+"</div></section>":"";
 }).join("");
}
function cityRallyBreakdown(b){
 if(!b)return "<p class='subtle'>Awaiting city data.</p>";
 const rows=[["Active scoring members",fmt(b.active)+" × 4",Number(b.active)*4],
  ["Successful non-echo PvE hits",fmt(b.pve_hits)+" × 1",Number(b.pve_hits)],
  ["Claimed daily assignments",fmt(b.quests)+" × 1",Number(b.quests)],
  ["City mission bonus",b.mission_complete?"Complete":"Not complete",b.mission_complete?3:0]];
 return "<dl class='rally-mark-rows'>"+rows.map(([label,detail,value])=>"<div><dt>"+esc(label)+" <small>"+esc(detail)+"</small></dt><dd>+"+fmt(value)+"</dd></div>").join("")+"<div class='rally-mark-total'><dt>Total Rally Marks</dt><dd>"+fmt(b.rally_marks)+"</dd></div></dl>";
}
function districtActionBrief(board,home,stale=false){
 if(!board||!home||board.day==null)return "<p class='subtle'>Your daily rival and capture progress appear here once you join a city and the event opens.</p>";
 const m=(board.matches||[]).find(x=>x.city_a===home||x.city_b===home),b=(board.banners||[]).find(x=>x.city===home);
 if(!m||!b)return "<p class='subtle'>Awaiting your city matchup.</p>";
 const left=m.city_a===home,rival=left?m.city_b:m.city_a,ourMarks=left?m.rally_a:m.rally_b,theirMarks=left?m.rally_b:m.rally_a,ourHits=left?m.hits_a:m.hits_b,theirHits=left?m.hits_b:m.hits_a;
 const archived=board.day<board.current_day||["closed","finalized"].includes(board.phase),live=!archived&&board.phase==="live"&&!stale;
 const objectiveRoutes={1:"combat",2:"cities/siege",3:"combat",4:"home/assignments",5:"boss/battle",6:"boss/battle",7:"home/assignments"};
 const button=(route,label)=>live?"<button type='button' class='button button-outline button-small' data-nav='"+route+"'>"+label+"</button>":"";
 const advice=board.day===6?" · Snow Don and city siege":"";
 return "<p class='eyebrow'>"+(archived?"RECORDED MATCHUP":stale?"LAST KNOWN MATCHUP":"DAY "+esc(board.day)+" MATCHUP")+"</p><h4>"+esc(home)+" vs "+esc(rival)+"</h4>"+
 "<div class='city-rules-grid'><article><strong>Home stronghold</strong><p>"+esc(b.mission_name)+" · "+fmt(b.mission_progress)+" / "+fmt(b.mission_target)+"<br>"+fmt(b.active)+" / "+fmt(b.stronghold_quorum)+" active members required</p>"+button(objectiveRoutes[board.day]||"home/overview","View city objective")+advice+"</article>"+
 "<article><strong>Rally frontier</strong><p>"+fmt(ourMarks)+" vs "+fmt(theirMarks)+" marks"+(live?" · "+(ourMarks>theirMarks?"Leading":fmt(theirMarks-ourMarks+1)+" more to take the lead"):"")+"</p>"+button("cities/city","View Rally Marks")+"</article>"+
 "<article><strong>Duel frontier</strong><p>"+fmt(ourHits)+" vs "+fmt(theirHits)+" scoring hits"+(live?" · "+(ourHits>theirHits?"Leading":fmt(theirHits-ourHits+1)+" more to take the lead"):"")+"</p>"+button("combat","Open Snowball Alley")+"</article></div>"+
 (live?"<p class='subtle'>Target "+esc(rival)+" in Snowball Alley for duel hits. Leads can change as rivals play.</p>":"<p class='subtle'>"+(archived?"Historical report — no actions change this day's territory.":stale?"Last known data — refresh for current progress.":"Territory actions are not currently live.")+"</p>");
}
function comparisonBar(label,a,b,owner,left,right){
 const sum=Number(a)+Number(b);
 return "<div class='match-metric'><strong>"+esc(label)+"</strong><div class='match-pair-values'><span>"+fmt(a)+"</span><span>"+fmt(b)+"</span></div><div class='match-balance' aria-hidden='true'><span style='width:"+(sum?Math.max(0,Math.min(100,Number(a)/sum*100)):50)+"%;background:"+(sum?CITY_META[left].color:"#758994")+"'></span><span style='background:"+(sum?CITY_META[right].color:"#758994")+"'></span></div><small>"+(knownCity(owner)?"Held by "+esc(owner):"Neutral · tied or no lead")+"</small></div>";
}
function matchMarkup(m,selected,board=null,expanded=false){
 if(!knownCity(m.city_a)||!knownCity(m.city_b))return "";
 const a=m.city_a,b=m.city_b,archived=board?.day!=null&&(board.day<board.current_day||["closed","finalized"].includes(board.phase));
 const owners=[m.rally_owner,m.duel_owner],left=owners.filter(x=>x===a).length,right=owners.filter(x=>x===b).length,neutral=2-left-right;
 const state=archived?"Recorded result":board?.phase==="paused"?"Paused · recorded control":"Current control";
 return "<article class='city-match-card rivalry-poster "+([a,b].includes(selected)?"selected-match":"")+"' data-match-slot='"+esc(m.slot)+"'>"+
 "<div class='rivalry-poster-art' style='--rival-left:"+CITY_META[a].color+";--rival-right:"+CITY_META[b].color+"'><p class='eyebrow'>"+(board?.day!=null?"DAY "+esc(board.day)+" · ":"")+"TERRITORIAL SHOWDOWN</p><div class='match-header'><div><img src='"+cityAsset(a,"crest")+"' alt=''><strong>"+esc(a)+"</strong></div><span>VS</span><div><img src='"+cityAsset(b,"crest")+"' alt=''><strong>"+esc(b)+"</strong></div></div><p class='rivalry-result'>"+left+" – "+right+" <small>frontiers held · "+neutral+" neutral</small></p><p class='rivalry-state'>"+state+"</p></div>"+
 "<div class='rivalry-comparisons'>"+comparisonBar(m.rally_district+" · rally marks",m.rally_a,m.rally_b,m.rally_owner,a,b)+comparisonBar(m.duel_district+" · scored hits",m.hits_a,m.hits_b,m.duel_owner,a,b)+
 "<details class='rivalry-match-detail'"+(expanded?" open":"")+"><summary>Detailed match report</summary><div class='match-extra'><span>Throws: "+fmt(m.throws_a)+" / "+fmt(m.throws_b)+"</span><span>Damage: "+fmt(m.damage_a)+" / "+fmt(m.damage_b)+"</span><span>Knockouts: "+fmt(m.kos_a)+" / "+fmt(m.kos_b)+"</span></div></details></div></article>";
}
function campaignHistory(board){
 if(!board||board.day==null)return "<p class='empty'>Battle reports become available after kickoff.</p>";
 const districts=Array.isArray(board.districts)?board.districts:[],matches=Array.isArray(board.matches)?board.matches:[],held=districts.filter(d=>knownCity(d.owner)).length;
 const archived=board.day<board.current_day||["closed","finalized"].includes(board.phase);
 return "<div class='history-report-summary'><div><small>Territory day</small><strong>"+esc(board.day)+" / 7</strong></div><div><small>Districts held</small><strong>"+held+" / "+districts.length+"</strong></div><div><small>Neutral districts</small><strong>"+(districts.length-held)+"</strong></div></div>"+
 "<div class='history-city-grid'>"+Object.keys(CITY_META).map(city=>{
  const v=territoryView(board,city);
  return "<article class='history-city-entry' style='--city-accent:"+CITY_META[city].color+"'><img src='"+cityAsset(city,"crest")+"' alt='' loading='lazy'><div><strong>"+esc(city)+"</strong><small>"+v.held.length+" held · "+(v.home?.owner===city?"Stronghold held":"Stronghold not held")+"</small><p>"+(v.held.length?v.held.map(d=>esc(d.name||"Unnamed district")).join(" · "):"No districts held")+"</p></div></article>";
 }).join("")+"</div><h4>"+(archived?"Recorded rivalry results":"Rivalry snapshot")+"</h4><div class='history-match-list'>"+(matches.length?matches.filter(m=>knownCity(m.city_a)&&knownCity(m.city_b)).map(m=>"<article><strong>"+esc(m.city_a)+" vs "+esc(m.city_b)+"</strong><p>"+esc(m.rally_district||"Rally frontier")+" · "+(knownCity(m.rally_owner)?esc(m.rally_owner):"Neutral")+"<br>"+esc(m.duel_district||"Duel frontier")+" · "+(knownCity(m.duel_owner)?esc(m.duel_owner):"Neutral")+"</p></article>").join(""):"<p class='empty'>No rivalry results available.</p>")+"</div>";
}
function championshipLeaders(rows){
 const valid=rows.filter(r=>knownCity(r.city)&&Number.isFinite(r.score_x100)),max=Math.max(0,...valid.map(r=>r.score_x100));
 return max>0?valid.filter(r=>r.score_x100===max):[];
}
function cityStandingMarkup(r,index,leaders,home,max){
 const lead=leaders.some(x=>x.city===r.city);
 return "<button class='city-standing championship-row "+(lead?"score-leader":"")+"' data-city='"+esc(r.city)+"' aria-label='View "+esc(r.city)+" war room' style='--city-accent:"+CITY_META[r.city].color+"'><span class='rank'>"+(index+1)+"</span><img class='city-crest' src='"+cityAsset(r.city,"crest")+"' alt=''><div><strong>"+esc(r.city)+"</strong><small>"+(lead?(leaders.length>1?"Joint score leader · ":"Score leader · "):"")+(home===r.city?"Your city · ":"")+fmt(r.active_players)+" active · "+fmt(r.daily_wins)+" daily wins · "+fmt(r.siege_clears)+" siege clears</small><div class='hq-meter'><span style='width:"+hqPercent(r.score_x100,max)+"%;background:"+CITY_META[r.city].color+"'></span></div><small>Current-day score: "+cityScore(r.todays_score_x100)+" · "+(r.provisional?"Provisional":r.qualifying_today?"Qualified":"Not qualified today")+"</small></div><strong>"+cityScore(r.score_x100)+" pts</strong></button>";
}
function cityBriefing({board,city,home,banner,stale=false,siegeReady=false}){
 if(!board||stale)return {title:"Awaiting fresh intelligence",detail:"Refresh the shared territory board.",label:"Territory map",route:"cities/map"};
 if(board.day==null)return {title:"Awaiting kickoff",detail:"Daily missions begin when the event starts.",label:"Explore territory",route:"cities/map"};
 if(board.day<board.current_day||["closed","finalized"].includes(board.phase))return {title:"Historical territory report",detail:"These results do not change the live siege assignment.",label:"View district results",route:"cities/districts"};
 if(board.phase!=="live")return {title:"Campaign paused",detail:"Review the latest recorded territory control.",label:"View district control",route:"cities/districts"};
 if(!home||home!==city)return {title:"City intelligence",detail:"Review this city's frontier and stronghold status.",label:"View district control",route:"cities/districts"};
 if(siegeReady)return {title:"Fortress attack available",detail:"Contribute to your city's shared NPC objective.",label:"Enter city siege",route:"cities/siege"};
 if(banner&&!banner.mission_complete)return {title:"Cooperative mission in progress",detail:"Review your daily assignments and available actions.",label:"HQ assignments",route:"home/assignments"};
 if(banner&&banner.active<banner.stronghold_quorum)return {title:"More active members needed",detail:"Your city must meet its active-member requirement to hold the stronghold.",label:"View daily rivals",route:"cities/rivalries"};
 return {title:"Review today's territory",detail:"Check your current stronghold and daily rivalry.",label:"District control",route:"cities/districts"};
}
function replaceCityMarkup(node,markup){
 if(!node)return false;
 if(node.dataset.rendered===markup)return false;
 node.innerHTML=markup;node.dataset.rendered=markup;return true;
}
function territoryDayOptions(board){
 const count=Math.max(0,Math.min(7,Number.isInteger(board?.current_day)?board.current_day:0));
 return ["current",...Array.from({length:count},(_,i)=>String(i+1))];
}
function territorySnapshotMatches(board,requested){
 if(!board?.honorary_only||!Array.isArray(board.banners)||!Array.isArray(board.matches)||!Array.isArray(board.districts))return false;
 const validDay=day=>Number.isInteger(day)&&day>=1&&day<=7;
 if(board.day!==null&&!validDay(board.day))return false;
 if(board.current_day!==null&&!validDay(board.current_day))return false;
 if(board.day!==null&&(board.current_day===null||board.day>board.current_day))return false;
 return requested==="current"?board.day===board.current_day:String(board.day)===requested;
}
function refreshCityBrief(){
 const board=S.territory,home=S.session&&S.me?.registered&&knownCity(S.me.city)?S.me.city:null;
 const city=knownCity(S.citySelected)?S.citySelected:home||"Chicago",b=territoryView(board,city).banner;
 if(!el("cityBriefAction"))return;
 const brief=cityBriefing({board,city,home,banner:b,stale:S.territoryStale||S.territoryPending,siegeReady:!!S.session&&currentPlayBlock("siege")===""});
 txt("cityBriefObjective",brief.title);txt("cityBriefDetail",brief.detail);txt("cityBriefAction",brief.label);el("cityBriefAction").dataset.destination=brief.route;
}
function showCities(){
 showSiege();
 const board=S.territory,home=S.session&&S.me?.registered&&knownCity(S.me.city)?S.me.city:null;
 const city=knownCity(S.citySelected)?S.citySelected:home||"Chicago",v=territoryView(board,city),b=v.banner;
 const focused=document.activeElement?.dataset?.city||document.activeElement?.dataset?.mapCity;
 const focusGroup=document.activeElement?.closest?.("#citySelectors,#cityStandings,#cityMapOverlay")?.id;
 txt("territoryDayLabel",!board?"Awaiting territory status":board.day==null?"Awaiting kickoff":"Day "+board.day+" of 7 · "+(v.archived?"Historical result":board.phase==="paused"?"Paused":"Current territory"));
 txt("territoryFreshness",S.territoryStale?"Unable to refresh — "+(board?"last known snapshot shown.":"territory unavailable."):S.territoryPending?"Refreshing territory…":board?"Shared Discord territory board · "+(v.archived?"historical view":"updates while this page is open"):"Waiting for territory data");
 const day=el("territoryDay");
 const options=territoryDayOptions(board);
 replaceCityMarkup(day,options.map(d=>'<option value="'+d+'">'+(d==="current"?"Current / latest day":"Day "+d)+'</option>').join(""));
 if(!options.includes(S.territoryDay)&&!S.territoryPending)S.territoryDay="current";
 day.value=S.territoryDay;day.disabled=S.territoryPending;
 replaceCityMarkup(el("cityMapOverlay"),mapMarkup(board,city,home,el("cityNationalArt")?.dataset.painted==="true"));
 const rival=v.match?[v.match.city_a,v.match.city_b].find(n=>n!==city):null;
 if(el("cityPreviewName")){txt("cityPreviewName",city);txt("cityPreviewInfo",board?v.held.length+" districts held · "+(rival?"Daily rival: "+rival:"Awaiting daily rival")+(home===city?" · Your home city":""):"Awaiting territory data");el("cityReturnHome").disabled=!home;}
 replaceCityMarkup(el("citySelectors"),Object.keys(CITY_META).map(name=>{
  const x=territoryView(board,name);
  return "<button class='city-select' data-city='"+esc(name)+"' aria-pressed='"+String(name===city)+"' style='--city-accent:"+CITY_META[name].color+"'><img src='"+cityAsset(name,"crest")+"' alt=''><strong>"+esc(name)+"</strong><small>"+(board?x.held.length+" held":"Awaiting data")+(home===name?" · Your city":"")+"</small></button>";
 }).join(""));
 siegeImage("citySkyline",cityAsset(city,"skyline"));siegeImage("cityWarCrest",cityAsset(city,"crest"));siegeImage("cityWarBanner",cityAsset(city,"banner"));
 el("cityWarBanner").alt=city+" original district banner";
 txt("cityWarTitle",city+" War Room");txt("cityMotto",b?.motto||"");txt("cityHomeLabel",b?.home_district?b.home_district+(home===city?" · Your home city":""):(home===city?"Your home city":""));
 if(el("cityBriefAction")){
  siegeImage("cityBriefRivalCrest",knownCity(rival)?cityAsset(rival,"crest"):null);
  txt("cityBriefRival",rival||"Awaiting fixtures");
  txt("cityBriefDay",board?.day!=null?"Day "+board.day+" of 7"+(v.archived?" · Historical":""):"Awaiting territory data");
  refreshCityBrief();
  el("cityHeldSummary").innerHTML=v.held.length?v.held.map(d=>"<span class='city-held-chip'>"+esc(d.name)+"</span>").join(""):"<span class='subtle'>"+(board?"No districts held on this day.":"Awaiting territory data.")+"</span>";
 }
 txt("cityHeld",board?v.held.length+" / "+board.districts.length:"—");txt("cityRally",b?fmt(b.rally_marks):"—");
 replaceCityMarkup(el("cityRallyBreakdown"),cityRallyBreakdown(b));
 replaceCityMarkup(el("cityDistrictBrief"),districtActionBrief(board,home,!!S.territoryStale));
 txt("cityActivity",b?fmt(b.active)+" / "+fmt(b.registered):"—");txt("cityPve",b?fmt(b.pve_hits):"—");
 txt("cityMissionName",b?.mission_name||"Awaiting city data");
 el("cityMissionMeter").style.width=hqPercent(b?.mission_progress,b?.mission_target)+"%";
 txt("cityMissionProgress",b&&b.mission_target?fmt(b.mission_progress)+" / "+fmt(b.mission_target)+(b.mission_complete?" · Complete":" · In progress"):"No active mission");
 txt("cityQuorum",b&&board.day!=null?"Home stronghold requires the city mission and "+b.stronghold_quorum+" active member"+(b.stronghold_quorum===1?"":"s")+".":"");
 const result=el("cityOutcomeArt"),art=v.archived&&["victory","defeat"].includes(v.outcome);
 result.classList.toggle("hidden",!art);
 if(art){result.src="/art/v290/cities/outcomes/city_"+v.outcome+"_background.png";result.alt=city+" "+v.outcome+" background"}else result.removeAttribute("src");
 txt("cityOutcomeText",!board?"Awaiting territory status":!v.match?"Awaiting daily rivalry":(v.archived?"Recorded result: ":"Current control: ")+v.wins+" frontier"+(v.wins===1?"":"s")+" held · "+v.losses+" held by rival · "+(2-v.wins-v.losses)+" neutral");
 txt("cityWarNote",b?"Claimed city quests: "+fmt(b.quests)+" · "+(v.home?.owner===city?"Home stronghold held.":"Home stronghold neutral."):"Territorial honours never add official points or prizes.");
 const matchesEl=el("cityMatches"),matchDay=String(board?.day??"");
 const openMatches=matchesEl.dataset.reportDay===matchDay?new Set(Array.from(matchesEl.querySelectorAll(".rivalry-match-detail[open]")).map(n=>n.closest("[data-match-slot]")?.dataset.matchSlot)):new Set();
 const matchHtml=board?.matches?.length?board.matches.map(m=>matchMarkup(m,city,board,openMatches.has(String(m.slot)))).join(""):"<p class='empty'>Daily rivalries appear after kickoff.</p>";
 const signature=board?.matches?.length?board.matches.map(m=>matchMarkup(m,city,board,false)).join(""):matchHtml;
 if(matchesEl.dataset.rendered!==signature){matchesEl.innerHTML=matchHtml;matchesEl.dataset.rendered=signature;}
 matchesEl.dataset.reportDay=matchDay;
 if(el("cityFixturesStatus"))txt("cityFixturesStatus",!board||board.day==null?"Awaiting daily fixtures":(S.territoryStale?"Last known snapshot · ":"")+(v.archived?"Recorded day ":"Current snapshot · day ")+board.day+" · Honorary frontiers, not official championship points.");
 if(el("cityHistoryReport")){
  const report=campaignHistory(board),node=el("cityHistoryReport");
  if(node.dataset.rendered!==report){node.innerHTML=report;node.dataset.rendered=report;}
  txt("cityHistoryStatus",!board||board.day==null?"Choose an available territory day above.":(S.territoryStale?"Last known snapshot · ":"")+(v.archived?"Archived day ":"Current day snapshot · day ")+board.day+" · Display-only territorial honours.");
 }
 txt("districtCount",board?board.districts.filter(d=>knownCity(d.owner)).length+" / "+board.districts.length+" held":"—");
 const districtFilter=el("cityDistrictFilter");if(districtFilter){const heldOption=districtFilter.querySelector('option[value="held"]');if(heldOption)heldOption.disabled=!home;if(!home&&districtFilter.value==="held")districtFilter.value="all";}
 if(el("cityDistrictCity")){el("cityDistrictCity").value=city;el("cityDistrictCityLabel").hidden=districtFilter?.value!=="selected";}
 replaceCityMarkup(el("cityDistricts"),renderDistricts(board,home,city,districtFilter?.value||"all"));
 if(el("cityDistrictSummary"))txt("cityDistrictSummary",board?(home?home+" holds "+board.districts.filter(d=>d.owner===home).length+" districts · ":"")+board.districts.filter(d=>!knownCity(d.owner)).length+" neutral · "+(v.archived?"Historical results":"Current control"):"Awaiting territory data");
 const standings=S.cities.filter(r=>knownCity(r.city)),max=Math.max(0,...standings.map(r=>Number(r.score_x100)||0)),leaders=championshipLeaders(standings);
 if(el("cityChampionshipLead"))txt("cityChampionshipLead",!standings.length?"Awaiting official scores.":!leaders.length?"No positive score leader yet.":leaders.map(r=>r.city).join(" & ")+" · "+(leaders.length>1?"Joint score leaders":"Current score leader")+" · "+cityScore(max)+" pts"+(S.citiesReady?"":" · Last known standings"));
 replaceCityMarkup(el("cityStandings"),standings.length?standings.map((r,index)=>cityStandingMarkup(r,index,leaders,home,max)).join(""):"<div class='empty'>City standings are unavailable.</div>");
 txt("cityStandingsStatus",S.citiesReady?"Official season scoreboard · ordered by the shared game.":"Unable to refresh standings"+(standings.length?" · last known scores shown.":"."));
 if(focusGroup&&knownCity(focused))Array.from(el(focusGroup).querySelectorAll("[data-city],[data-map-city]")).find(n=>(n.dataset.city||n.dataset.mapCity)===focused)?.focus({preventScroll:true});
}
async function refreshCityStandings(){
 const seq=++S.cityStandingsRequest;
 try{
  const data=await get("/v1/game/cities");
  if(seq!==S.cityStandingsRequest)return;
  if(!Array.isArray(data.cities))throw Error("Missing city standings");
  S.cities=data.cities;S.citiesReady=true;
 }catch{if(seq!==S.cityStandingsRequest)return;S.citiesReady=false}
 showCities();
}
async function refreshTerritory(){
 const seq=++S.territoryRequest,requested=S.territoryDay;
 S.territoryPending=true;txt("territoryFreshness","Refreshing territory…");el("territoryDay").disabled=true;
 try{
  const q=requested==="current"?"":"?day="+encodeURIComponent(requested);
  const board=await get("/v1/web/territory"+q);
  if(seq!==S.territoryRequest)return;
  if(!territorySnapshotMatches(board,requested))throw Error("Invalid or mismatched territory response");
  S.territory=board;S.territoryStale=false;
 }catch{
  if(seq!==S.territoryRequest)return;
  S.territoryStale=true;
  if(S.territory&&requested!=="current"&&String(S.territory.day)!==requested)S.territoryDay=S.territory.day==null?"current":String(S.territory.day);
 }finally{if(seq===S.territoryRequest){S.territoryPending=false;showCities()}}
}
const MARKET_SLOTS=Object.freeze(["portrait","frame","banner","gear","trail",...CLOTHING_SLOTS]);
const MARKET_FIELDS={marketCategory:"category",marketOwnership:"ownership",marketRarity:"rarity",marketCollection:"collection",marketEffect:"effect",marketSort:"sort",marketSearch:"search"};
const WARDROBE_COLLECTIONS=Object.freeze({classic:"Classic Collection",winter:"Winter Streets",christmas:"Christmas Collection",speakeasy:"Speakeasy Society",achievement:"Achievement Exclusives"});
function wardrobeCollection(item){return Object.hasOwn(WARDROBE_COLLECTIONS,item?.collection)?item.collection:"classic";}
function wardrobeEffect(item){return item?.effect==="arcade"||["goggles","boots","scarf"].includes(item?.key)?"arcade":"visual";}
function knownCosmetic(item){
 return !!item&&MARKET_SLOTS.includes(item.category)&&HQ_SLOTS[item.category].includes(item.key)&&Object.hasOwn(COSMETIC_ART,item.key)&&typeof item.name==="string"&&Number.isFinite(item.cost)&&item.cost>=0;
}
function randomWardrobePreview(items,wardrobe,ownedOnly,random=Math.random){
 if(ownedOnly&&!Array.isArray(wardrobe?.unlocked))return {};
 const preview={};
 for(const slot of MARKET_SLOTS){
  const candidates=items.filter(i=>knownCosmetic(i)&&previewSlot(i)===slot&&(!ownedOnly||wardrobe.unlocked.includes(i.key)));
  if(candidates.length)preview[slot]=candidates[Math.min(candidates.length-1,Math.max(0,Math.floor(random()*candidates.length)))].key;
 }
 return preview;
}
function wardrobeSummary(items,wardrobe){
 const known=items.filter(knownCosmetic);
 return {total:known.length,owned:wardrobe?known.filter(i=>wardrobe.unlocked.includes(i.key)).length:null,
 equipped:wardrobe?MARKET_SLOTS.filter(slot=>ownedEquipped(wardrobe,slot)).length:null,
 slots:MARKET_SLOTS.length,visual:known.filter(i=>wardrobeEffect(i)==="visual").length,
 arcade:known.filter(i=>wardrobeEffect(i)==="arcade").length};
}
function marketItem(key,items=S.items){return items.find(i=>i.key===key&&MARKET_SLOTS.includes(i.category))}
function marketWardrobe(){
 return S.session&&S.me?.registered&&String(S.session.player_id)===String(S.me.player_id)&&Array.isArray(S.shop?.unlocked)?S.shop:null;
}
function marketState(item,wardrobe){
 if(!wardrobe||!item)return "unknown";
 if(ownedEquipped(wardrobe,item.category)===item.key){
  const physical=LEGACY_GEAR_APPEARANCE[item.key];
  if(!physical||!ownedEquipped(wardrobe,physical)||ownedEquipped(wardrobe,physical)===item.key)return "equipped";
 }
 return wardrobe.unlocked.includes(item.key)?"owned":"unowned";
}
function achievementReward(item,w){
 if(!item?.achievement)return null;
 const progress=w?.achievement_rewards?.[item.key];
 return {eligible:progress?.eligible===true,progress:Number(progress?.progress)||0,target:Number(progress?.target)||0};
}
function achievementLabel(item,w){
 const r=achievementReward(item,w);
 return r?r.eligible?"Achievement earned · ready to claim":r.target?r.progress+" / "+r.target+" · achievement locked":"Achievement exclusive":null;
}
function marketEligible(item,kind){
 const w=marketWardrobe();
 if(S.busy||S.privatePending||!w||!S.catalogReady||!knownCosmetic(item)||["flagged","disqualified"].includes(S.me?.review_state))return false;
 if(S.config?.staging&&!hasPlayIdentity(S.session,S.config))return false;
 const state=marketState(item,w);
 if(kind==="buy"&&item.achievement)return state==="unowned"&&achievementReward(item,w).eligible;
 return kind==="equip"?state==="owned":
   kind==="buy"&&state==="unowned"&&S.me.phase==="live"&&Number.isFinite(item.cost)&&item.cost>=0&&Number(w.balance)>=item.cost;
}
function filterMarket(items,filters,wardrobe){
 const search=String(filters.search||"").trim().toLowerCase();
 const list=items.filter(i=>{
  if(!MARKET_SLOTS.includes(i.category))return false;
  if(filters.category!=="all"&&i.category!==filters.category&&previewSlot(i)!==filters.category)return false;
  if(filters.rarity!=="all"&&i.rarity!==filters.rarity)return false;
  if(filters.collection&&filters.collection!=="all"&&wardrobeCollection(i)!==filters.collection)return false;
  if(filters.effect&&filters.effect!=="all"&&wardrobeEffect(i)!==filters.effect)return false;
  const state=marketState(i,wardrobe);
  if(filters.ownership==="owned"&&!["owned","equipped"].includes(state))return false;
  if(["equipped","unowned"].includes(filters.ownership)&&state!==filters.ownership)return false;
  if(filters.ownership==="affordable"&&!(state==="unowned"&&!i.achievement&&Number(wardrobe?.balance)>=i.cost))return false;
  if(filters.ownership==="claimable"&&!(state==="unowned"&&achievementReward(i,wardrobe)?.eligible))return false;
  return !search||[i.name,i.detail,i.category,i.rarity,WARDROBE_COLLECTIONS[wardrobeCollection(i)],wardrobeEffect(i)==="arcade"?"Arcade gear":"Visual only"].some(v=>String(v||"").toLowerCase().includes(search));
 });
 const cmp={low:(a,b)=>a.cost-b.cost,high:(a,b)=>b.cost-a.cost,rarity:(a,b)=>RARITIES.indexOf(b.rarity)-RARITIES.indexOf(a.rarity),name:(a,b)=>a.name.localeCompare(b.name)};
 if(Object.hasOwn(cmp,filters.sort))list.sort(cmp[filters.sort]);
 return list;
}
function fittingLayers(wardrobe,overrides,items){
 const layers=profileLayers(wardrobe);
 for(const slot of MARKET_SLOTS){
  const key=overrides?.[slot],item=marketItem(key,items);
  if(Object.hasOwn(overrides||{},slot)&&key===null){layers[slot]={key:null,src:slot==="portrait"?cinematicPath("/art/v290/portraits/recruit_m.webp"):null};continue}
  if(knownCosmetic(item)&&(item.category===slot||previewSlot(item)===slot))layers[slot]={key,src:wornCosmeticArt(key)};
 }
 // A classic gear-only outfit historically displays that gear in its
 // physical slot. Explicitly removing that wearable must also clear the
 // corresponding active arcade gear, otherwise the legacy image reappears.
 const physical=LEGACY_GEAR_APPEARANCE[layers.gear.key];
 if(physical&&Object.hasOwn(overrides||{},physical)&&overrides[physical]===null){
  layers.gear={key:null,src:null};
 }
 return layers;
}
const OUTFIT_LIMIT=8;
function outfitSnapshot(layers){
 const outfit=Object.fromEntries(MARKET_SLOTS.map(slot=>[slot,layers[slot]?.key||null]));
 const physical=LEGACY_GEAR_APPEARANCE[outfit.gear];
 if(physical&&!outfit[physical])outfit[physical]=outfit.gear;
 return outfit;
}
function validOutfit(outfit,items){
 return !!outfit&&typeof outfit==="object"&&!Array.isArray(outfit)&&
 Object.keys(outfit).length===MARKET_SLOTS.length&&MARKET_SLOTS.every(slot=>{
  if(!Object.hasOwn(outfit,slot))return false;
  const key=outfit[slot],item=marketItem(key,items);
  return key===null||(knownCosmetic(item)&&(item.category===slot||previewSlot(item)===slot));
 });
}
function outfitStorageKey(identity){
 return identity?"snowfall-outfits-v1:"+encodeURIComponent(identity):null;
}
function readSavedOutfits(identity){
 try{
  const key=outfitStorageKey(identity);
  const data=key?JSON.parse(localStorage.getItem(key)||"[]"):[];
  if(!Array.isArray(data))return [];
  return data.filter(x=>x&&typeof x.name==="string"&&x.name.trim().length>0&&x.name.length<=32&&x.outfit&&typeof x.outfit==="object").slice(0,OUTFIT_LIMIT);
 }catch{return []}
}
function persistSavedOutfits(next){
 const key=outfitStorageKey(S.market.identity);
 if(!key)return false;
 try{localStorage.setItem(key,JSON.stringify(next));S.market.saved=next;return true}
 catch{notice("Saved outfits need browser storage. Your game data is unchanged.","error");return false}
}
function lockedRandomPreview(items,w,owned,preview,locks,random=Math.random){
 const current=outfitSnapshot(fittingLayers(w,preview,items));
 const next=randomWardrobePreview(items,w,owned,random);
 for(const slot of MARKET_SLOTS)if(locks[slot])next[slot]=current[slot];
 return next;
}
function canApplyOutfit(outfit,w){
 return !!w&&S.catalogReady&&!S.busy&&!S.privatePending&&
 !["flagged","disqualified"].includes(S.me?.review_state)&&
 (!S.config?.staging||hasPlayIdentity(S.session,S.config))&&
 validOutfit(outfit,S.items)&&Object.values(outfit).every(key=>key===null||w.unlocked.includes(key));
}
function showOutfitStudio(w,layers,changed){
 const slots=el("fitSlotControls");if(!slots)return;
 const snapshot=outfitSnapshot(layers);
 slots.innerHTML=MARKET_SLOTS.map(slot=>{
  const name=slot==="gear"?"Active arcade gear":slot;
  const options=S.items.filter(i=>knownCosmetic(i)&&(i.category===slot||previewSlot(i)===slot));
  return "<div class='outfit-slot'><label>"+esc(name)+"<select data-outfit-slot='"+slot+"'><option value=''>"+(slot==="portrait"?"Default recruit":"None")+"</option>"+options.map(i=>"<option value='"+esc(i.key)+"' "+(snapshot[slot]===i.key?"selected":"")+">"+esc(i.name)+"</option>").join("")+"</select></label><button type='button' class='button button-outline button-small' data-outfit-lock='"+slot+"' aria-pressed='"+!!S.market.locks[slot]+"' aria-label='Lock "+esc(name)+" for randomisation'>"+(S.market.locks[slot]?"Locked":"Lock")+"</button></div>";
 }).join("");
 const select=el("fitSavedSelect"),value=select.value;
 select.innerHTML="<option value=''>Choose a saved outfit</option>"+S.market.saved.map((x,i)=>"<option value='"+i+"'>"+esc(x.name)+"</option>").join("");
 if(Array.from(select.options).some(x=>x.value===value))select.value=value;
 const active=!!w&&S.catalogReady,selected=select.value!==""&&!!S.market.saved[Number(select.value)];
 el("fitSaveOutfit").disabled=!active||S.market.saved.length>=OUTFIT_LIMIT;
 el("fitLoadOutfit").disabled=!active||!selected;
 el("fitDeleteOutfit").disabled=!active||!selected;
 el("fitApplyOutfit").disabled=!changed.length||!canApplyOutfit(snapshot,w);
 txt("fitSavedCount",S.market.saved.length+" / "+OUTFIT_LIMIT+" outfits · saved on this browser");
}
function syncMarketIdentity(){
 const id=S.session?String(S.session.player_id):null;
 if(S.market.identity!==id){
  S.market.identity=id;S.market.preview={};S.market.ownership="all";S.market.featured=0;S.market.page=0;S.market.locks={};S.market.saved=readSavedOutfits(id);
  if(el("fitOutfitName"))el("fitOutfitName").value="";
  if(el("fitSavedSelect"))el("fitSavedSelect").value="";
  el("marketOwnership").value="all";
 }
}
function showFitting(){
 const w=marketWardrobe(),layers=fittingLayers(w,S.market.preview,S.items),actual=profileLayers(w);
 renderProfileLayers("fit",layers,w?S.me?.mr_username||"Winter player":"Guest fitting model");
 const changed=MARKET_SLOTS.filter(slot=>layers[slot].key!==actual[slot].key&&(layers[slot].key===null||knownCosmetic(marketItem(layers[slot].key))));
 // A preview becomes normal equipped state after an explicit successful equip.
 // Retain explicit removals while previewing; the derived gear removal
 // may differ even if the raw legacy physical slot was already empty.
 for(const slot of MARKET_SLOTS)if(!changed.includes(slot)&&S.market.preview[slot]!==null)delete S.market.preview[slot];
 const worn=Object.values(layers).map(layer=>marketItem(layer.key)).filter(Boolean);
 const rarity=worn.reduce((r,i)=>RARITIES.indexOf(i.rarity)>RARITIES.indexOf(r)?i.rarity:r,"Common");
 el("fitCollector").dataset.rarity=rarity;
 txt("fitRarity",rarity+" style preview");
 txt("fitPlayerName",w?S.me.mr_username:"Guest fitting model");
 txt("fitStatus",changed.length?changed.length+" previewed slot"+(changed.length===1?"":"s")+" · Previewing never purchases or equips an item.":"Showing "+(w?"your currently equipped outfit":"the default recruit")+". Try any item for free.");
 el("fitReset").disabled=!changed.length&&!Object.keys(S.market.preview).length;
 const ownedPreview=el("fitRandomOwned"),allPreview=el("fitRandomAll");
 if(ownedPreview)ownedPreview.disabled=!w||!S.catalogReady||!S.items.some(i=>knownCosmetic(i)&&w.unlocked.includes(i.key));
 if(allPreview)allPreview.disabled=!S.catalogReady||!S.items.some(knownCosmetic);
 el("fitChanges").innerHTML=changed.map(slot=>{
  const i=marketItem(layers[slot].key);
  if(!i)return "<div class='fit-change'><strong>"+esc(slot==="portrait"?"Default recruit":"Remove "+slot)+"</strong><button data-fit-remove='"+slot+"' class='button button-outline button-small'>Undo</button></div>";
  const state=marketState(i,w),owned=["owned","equipped"].includes(state);
  const kind=owned?"equip":"buy",ready=marketEligible(i,kind);
  const label=state==="equipped"?"Already selected":owned?"Equip":i.achievement?"Claim reward":i.cost===0?"Unlock free":"Unlock · ✦ "+fmt(i.cost);
  return "<div class='fit-change'><div><strong>"+esc(i.name)+"</strong><small>"+(owned?"Owned":state==="unknown"?"Preview only":i.achievement?esc(achievementLabel(i,w)):"✦ "+fmt(i.cost)+" to unlock")+"</small></div><div class='fit-change-actions'><button data-fit-action='"+kind+"' data-item='"+esc(i.key)+"' class='button button-gold button-small' "+(!ready?"disabled":"")+">"+label+"</button><button data-fit-remove='"+slot+"' class='button button-outline button-small' aria-label='Remove "+esc(slot)+" preview'>✕</button></div></div>";
 }).join("");
 const estimate=outfitEstimate(layers,w,S.items);
 txt("fitCost",w?"Unowned preview items: "+fmt(estimate.cost)+" Snowflakes · "+estimate.earned+" achievement rewards ready · "+estimate.locked+" achievement rewards locked. No automatic spend.":"Sign in to see your owned items and actual purchase eligibility.");
 txt("fitHint",w?"Unlock individual items or apply a completely owned outfit.":"Browsing and previewing are free.");
 showOutfitStudio(w,layers,changed);
}
function outfitEstimate(layers,w,items){
 const unique=new Set(Object.values(layers).map(layer=>layer.key).filter(Boolean));
 const estimate={cost:0,earned:0,locked:0};
 if(!w)return estimate;
 for(const key of unique){
  const item=marketItem(key,items);
  if(!knownCosmetic(item)||w.unlocked.includes(key))continue;
  if(item.achievement){if(achievementReward(item,w).eligible)estimate.earned++;else estimate.locked++}
  else estimate.cost+=item.cost;
 }
 return estimate;
}
function tryMarketItem(key){
 const i=marketItem(key);
 if(!S.catalogReady||!knownCosmetic(i))return false;
 S.market.preview[previewSlot(i)]=key;
 showShop();return true;
}
function focusFitting(){
 el("marketFitting").scrollIntoView({block:"start"});
 el("fittingTitle").focus({preventScroll:true});
}
function showFeatured(){
 const items=S.items.filter(knownCosmetic)
  .sort((a,b)=>RARITIES.indexOf(b.rarity)-RARITIES.indexOf(a.rarity)||a.name.localeCompare(b.name));
 const chosen=items.length?items[((S.market.featured%items.length)+items.length)%items.length]:null;
 const art=el("featuredArt"),button=el("featuredTry");
 if(!chosen){art.classList.add("hidden");art.removeAttribute("src");button.disabled=true;el("featuredPrev").disabled=true;el("featuredNext").disabled=true;txt("featuredIndex","");txt("featuredTitle","Winter collection");txt("featuredDetail","Catalogue unavailable.");txt("featuredCost","");txt("featuredRarity","Featured selection");button.dataset.item="";return}
 art.setAttribute("src",cosmeticProductArt(chosen.key));art.classList.remove("hidden");art.alt=chosen.name;
 txt("featuredTitle",chosen.name);txt("featuredDetail",chosen.detail);
 txt("featuredRarity",chosen.rarity+" · "+chosen.category);el("featuredRarity").dataset.rarity=RARITIES.includes(chosen.rarity)?chosen.rarity:"Common";
 txt("featuredCost",chosen.achievement?"Earn through achievements":chosen.cost===0?"Free to unlock":"✦ "+fmt(chosen.cost)+" Snowflakes");
 txt("featuredIndex",(((S.market.featured%items.length)+items.length)%items.length+1)+" / "+items.length+" · Curated display");
 button.dataset.item=chosen.key;button.disabled=false;el("featuredPrev").disabled=items.length<2;el("featuredNext").disabled=items.length<2;
}
function marketCard(i,w){
 const state=marketState(i,w),owned=["owned","equipped"].includes(state),art=cosmeticProductArt(i.key);
 const rarity=RARITIES.includes(i.rarity)?i.rarity:"Common";
 const preview=S.market.preview[previewSlot(i)]===i.key;
 const effect=wardrobeEffect(i)==="arcade"?"Wearable · one active classic arcade gear · no combat bonus":"Visual only · no combat bonus";
 const label=state==="equipped"?"Equipped":state==="owned"?"Owned":state==="unowned"?(i.achievement?(achievementReward(i,w).eligible?"Ready to claim":"Achievement locked"):"Not owned"):"Browse";
 const pending=owned?"equip":"buy",eligible=marketEligible(i,pending);
 const action=state==="equipped"?"Equipped":state==="owned"?"Equip":i.achievement?"Claim reward":i.cost===0?"Unlock free":"Purchase · ✦ "+fmt(i.cost);
 const reason=eligible||state==="equipped"?"":i.achievement&&state==="unowned"?achievementLabel(i,w):!w?"Sign in or refresh your wardrobe":S.busy?"Action in progress":!S.catalogReady?"Refresh catalogue":pending==="buy"&&S.me.phase!=="live"?"Purchases open during the live event":pending==="buy"&&Number(w.balance)<i.cost?"Not enough Snowflakes":"Currently unavailable";
 return "<article class='catalog-card market-item' data-rarity='"+rarity+"' data-market-key='"+esc(i.key)+"' data-item-state='"+state+"' data-market-category='"+esc(i.category)+"'>"+
 "<div class='market-item-art'>"+(art?"<img class='catalog-thumb' src='"+art+"' loading='lazy' alt='"+esc(i.name)+" artwork'>":"<span>Artwork unavailable</span>")+"<span class='market-state'>"+label+"</span></div>"+
 "<span class='market-rarity' data-rarity='"+rarity+"'>"+esc(rarity)+" · "+esc(previewSlot(i))+"</span><h3>"+esc(i.name)+"</h3><p>"+esc(i.detail)+"</p><div class='wardrobe-tags'><span>"+esc(WARDROBE_COLLECTIONS[wardrobeCollection(i)])+"</span><small>"+esc(effect)+"</small></div>"+
 "<div class='catalog-row'><strong>"+(i.achievement?"Achievement reward":i.cost===0?"Free":"✦ "+fmt(i.cost))+"</strong></div><div class='market-card-actions'>"+
 "<button class='button button-outline' data-try='"+esc(i.key)+"' aria-pressed='"+String(preview)+"' "+(!S.catalogReady||!knownCosmetic(i)?"disabled":"")+">"+(preview?"✓ Previewing":"Try on")+"</button>"+
 "<button class='button button-gold' data-"+pending+"='"+esc(i.key)+"' "+(!eligible?"disabled":"")+">"+action+"</button></div>"+
 (reason?"<small class='subtle'>"+esc(reason)+"</small>":"")+"</article>";
}
const MARKET_PAGE_SIZE=12;
const MARKET_CATEGORY_LABELS=Object.freeze({all:"All",portrait:"Portraits",background:"Backdrops",frame:"Frames",banner:"Banners",hat:"Hats",coat:"Coats",neckwear:"Scarves",eyewear:"Eyewear",footwear:"Boots",gloves:"Gloves",accessory:"Accessories",trail:"Trails",gear:"Arcade gear"});
function marketPage(items,page){
 const pages=Math.max(1,Math.ceil(items.length/MARKET_PAGE_SIZE));
 const index=Math.min(pages-1,Math.max(0,Number.isFinite(page)?Math.floor(page):0));
 return {index,pages,items:items.slice(index*MARKET_PAGE_SIZE,(index+1)*MARKET_PAGE_SIZE)};
}
function marketCategoryCounts(items){
 const valid=items.filter(knownCosmetic);
 return Object.fromEntries(Object.keys(MARKET_CATEGORY_LABELS).map(key=>[key,key==="all"?valid.length:valid.filter(i=>i.category===key||previewSlot(i)===key).length]));
}
function showMarketNavigation(items,page){
 const tabs=el("marketDepartments");
 if(tabs){
  const counts=marketCategoryCounts(items);
  tabs.innerHTML=Object.entries(MARKET_CATEGORY_LABELS).filter(([key])=>key==="all"||counts[key]>0).map(([key,name])=>
   "<button type='button' class='market-department' data-department='"+key+"' aria-pressed='"+String(S.market.category===key)+"'>"+esc(name)+" <small>"+counts[key]+"</small></button>").join("");
 }
 const pager=el("marketPager");
 if(pager){
  pager.hidden=page.pages<=1;
  el("marketPrevPage").disabled=page.index===0;
  el("marketNextPage").disabled=page.index+1>=page.pages;
  txt("marketPageLabel","Page "+(page.index+1)+" of "+page.pages);
 }
}
function showShop(){
 syncMarketIdentity();
 const w=marketWardrobe();
 txt("shopBalance",w?fmt(w.balance):"—");
 const stats=wardrobeSummary(S.items,w),total=stats.total;
 txt("marketOwned",w?stats.owned+" / "+total+" cosmetics owned · "+stats.equipped+" / "+stats.slots+" equipped":"Sign in or refresh to load your wardrobe");
 txt("wardrobeVisualCount",S.catalogReady?stats.visual:"—");txt("wardrobeArcadeCount",S.catalogReady?stats.arcade:"—");
 txt("wardrobeSlotCount",stats.slots);
 const filters=S.market,items=filterMarket(S.items.filter(knownCosmetic),filters,w);
 const page=marketPage(items,filters.page);S.market.page=page.index;
 showMarketNavigation(S.items,page);
 txt("marketCount",!S.catalogReady?"Catalogue unavailable — refresh to try again.":items.length?((page.index*MARKET_PAGE_SIZE+1)+"–"+(page.index*MARKET_PAGE_SIZE+page.items.length)+" of "+items.length+" matching · "+total+" in collection"):"0 of "+total+" items");
 el("catalog").innerHTML=items.length?page.items.map(i=>marketCard(i,w)).join(""):"<p class='empty'>"+(!S.catalogReady?"Market unavailable.":filters.ownership!=="all"&&!w?"Sign in to view your personal collection.":"No items match these filters.")+"</p>";
 showFeatured();showFitting();
}
function marketAction(key,kind){
 const item=marketItem(key);
 if(!marketEligible(item,kind))return;
 if(kind==="buy"&&!window.confirm(item.achievement?"Claim "+item.name+"? No Snowflakes will be spent.":"Unlock "+item.name+" for "+item.cost+" Snowflakes? This does not equip the item."))return;
 act(async()=>{
  const path=kind==="buy"?"purchase":"equip";
  const r=await post("/v1/game/wardrobe/"+path,{item:key},true,kind==="buy");
  notice(r.message,"success");
 });
}
function updateCraftArtwork(){
 const key=el("craftChoice").value;
 const names={cocoa:"Hot Chocolate",fort:"Fort Kit",mittens:"Mittens",bomb:"Blizzard Bomb"};
 if(Object.hasOwn(names,key)){el("craftArtwork").src="/art/items/"+key+".png";el("craftArtwork").alt=names[key]+" artwork"}
}
async function loadPublic(){
 const seq=++S.cityStandingsRequest;
 const results=await Promise.allSettled([get("/v1/game/leaderboard?limit=20"),get("/v1/game/cities"),get("/v1/game/catalog")]);
 if(results[0].status==="fulfilled")S.board=results[0].value.players||[];
 if(seq===S.cityStandingsRequest){S.citiesReady=results[1].status==="fulfilled"&&Array.isArray(results[1].value.cities);
 if(S.citiesReady)S.cities=results[1].value.cities;}
 S.catalogReady=results[2].status==="fulfilled"&&Array.isArray(results[2].value.items);
 S.items=S.catalogReady?results[2].value.items:[];
 showBoard();showCities();showBoss();showShop();
}
async function loadPrivate(){
 if(S.privatePending){S.privateQueued=true;return;}
 S.privatePending=true;updatePlayControls();
 try{await readPrivate();S.privateFresh=!!S.session&&!!S.me}catch(e){S.privateFresh=false;S.combatReport=null;throw e}finally{S.privatePending=false;showCombatReport();updateStreetsChat();showActivities();showArcade();updatePlayControls();if(S.privateQueued&&!S.busy){S.privateQueued=false;if(S.session)void loadPrivate().catch(e=>notice(e.message,"error"))}}
}
async function readPrivate(){
 syncPlayIdentity();
 const owner=arcadeOwner();
 if(!S.session){S.combatReport=null;showCombatReport();S.activities=null;showActivities();S.me=null;S.world=null;S.hq=null;S.shop=null;S.targetsReady=false;S.targets=[];S.rivalAvailability=null;S.mobsters=null;S.mobsterSelection=null;el("mobsterOutcome")?.classList.add("hidden");S.progress=null;S.verification=null;S.pendingActions.clear();showMe();showShop();showTargets();showSiege();return}
 try{
  const playerView=await get("/v1/game/me");
  if(!isArcadeOwner(owner))return;
  S.me=playerView;
  if(String(S.me?.player_id)!==String(S.session?.player_id)){const err=Error("Account changed in another tab; sign in again");err.status=409;throw err}
 }
 catch(e){if(!isArcadeOwner(owner))return;
  if(e.status===401||e.message==="Account changed in another tab; sign in again"){S.combatReport=null;clearReportReplay();showCombatReport();S.session=null;S.me=null;S.world=null;S.hq=null;S.shop=null;S.progress=null;S.targetsReady=false;S.targets=[];S.rivalAvailability=null;S.mobsters=null;S.mobsterSelection=null;el("mobsterOutcome")?.classList.add("hidden");S.verification=null;showMe();showShop();showTargets();showSiege();return}throw e}
 if(S.me.registered){
  const results=await Promise.allSettled([get("/v1/game/world"),get("/v1/game/wardrobe"),get("/v1/game/targets"),get("/v1/game/progress"),get("/v1/game/headquarters"),(el("page-activities")?.classList.contains("active")||el("page-home")?.classList.contains("active"))?get("/v1/game/activities"):Promise.resolve(null),el("page-arcade")?.classList.contains("active")?get("/v1/game/arcade"):Promise.resolve(null),get("/v1/game/combat-report")]);
  if(!isArcadeOwner(owner))return;
  if(results.some(r=>r.status==="rejected"&&(r.reason?.status===401||r.reason?.message==="Account changed in another tab; sign in again"))){
   S.session=null;return readPrivate();
  }
  S.world=results[0].status==="fulfilled"?results[0].value:null;
  S.shop=results[1].status==="fulfilled"?results[1].value:null;
  S.targetsReady=results[2].status==="fulfilled"&&Array.isArray(results[2].value.targets);
  S.targets=S.targetsReady?results[2].value.targets:[];
  S.rivalAvailability=S.targetsReady?results[2].value.availability??null:null;
  S.mobsters=S.targetsReady?results[2].value.mobsters??null:null;
  S.progress=results[3].status==="fulfilled"?results[3].value:null;
  S.hq=results[4].status==="fulfilled"?results[4].value:null;
  S.activities=results[5]?.status==="fulfilled"?results[5].value:null;
  S.arcade=results[6]?.status==="fulfilled"?results[6].value:null;
  S.combatReport=results[7]?.status==="fulfilled"?results[7].value:null;
  if(!S.config?.official_game&&S.arcadeRun&&S.arcade&&String(S.arcade.player_id)===String(S.session.player_id)){
   if(S.arcadeRun.day!==S.arcade.day)S.arcadeRun=null;
   else try{
    const run=await get("/v1/game/arcade/session/"+encodeURIComponent(S.arcadeRun.session_id));
    if(!isArcadeOwner(owner))return;
    S.arcadeRun=run;reconcileArcadeMoves(run);
   }
   catch{S.arcadeRun=null}
  }
  S.hqClock=Number.isFinite(Date.parse(S.hq?.server_time))?Date.parse(S.hq.server_time)-Date.now():0;
  const linked=(S.session.links||[]).some(x=>x.provider==="discord")&&
               (S.session.links||[]).some(x=>x.provider==="underworld");
  if(linked){
    try{
     const verification=await get("/v1/verification/status");
     if(!isArcadeOwner(owner))return;
     S.verification=verification;
    }
    catch{S.verification=null}
  }else S.verification=null;
 }else{S.combatReport=null;S.shop=null;S.world=null;S.hq=null;S.progress=null;S.targetsReady=false;S.targets=[];S.rivalAvailability=null;S.mobsters=null;S.mobsterSelection=null;el("mobsterOutcome")?.classList.add("hidden");S.verification=null;}
 showMe();showTargets();showBoss();showShop();showCities();showActivities();showArcade();
 if(el("page-arcade")?.classList.contains("active")&&hubAllowed())void loadArcadeHub();
 void refreshStaffAccess();
}
function updateDiscardSubmit(){
 el("discardConfirm").disabled=!S.discard||!el("discardAcknowledge").checked||
     el("discardPhrase").value!=="DISCARD DISCORD CHARACTER"||S.busy;
}
function hideDiscardOffer(){
 el("discordDiscardPanel").classList.add("hidden");S.discard=null;
 el("discardPhrase").value="";el("discardAcknowledge").checked=false;
 updateDiscardSubmit();
}
async function loadDiscardOffer(){
 const offer=await get("/v1/auth/discord/discard/preview");
 if(!S.session?.links?.some(x=>x.provider==="underworld"))throw Error("Sign in with Underworld to keep the correct character.");
 S.discard=offer;
 txt("discardKeepName",offer.keep.name);
 txt("discardKeepDetails",(offer.keep.city?offer.keep.city+" · ":"")+
    "Your Underworld player and all its progress are retained. Player ID: "+offer.keep.player_id);
 txt("discardOldName",offer.discard.name);
 txt("discardOldDetails",offer.discard.city+" · "+fmt(offer.discard.score)+" points · "+
    fmt(offer.discard.snowflakes)+" Snowflakes · "+
    fmt(offer.discard.snowballs)+" snowballs · "+fmt(offer.discard.warmth)+" warmth · "+
    fmt(offer.discard.cosmetic_unlocks)+" cosmetics unlocked · "+
    fmt(offer.discard.pvp_attacks)+" PvP attacks · "+fmt(offer.discard.boss_attacks)+" NPC attacks.");
 const owned=Object.entries(offer.discard.inventory||{}).filter(([,qty])=>qty>0)
     .map(([name,qty])=>name+" ×"+qty);
 txt("discardInventory","Inventory that will not transfer: "+(owned.length?owned.join(", "):"no stored items"));
 txt("discardWarning",offer.warning);
 el("discardPhrase").value="";el("discardAcknowledge").checked=false;
 el("discordDiscardPanel").classList.remove("hidden");
 updateDiscardSubmit();
 notice("Choose carefully: your separate Discord character will be retired only if you confirm.","error");
}
async function refresh(){if(S.config?.closed_alpha&&S.session){const access=await get("/v1/alpha/access");if(!access.allowed){S.me=null;showEntryGate();txt("alphaAccessNotice","This account has not been invited. Sign out and use your invitation or approved Discord account.");return;}}showEntryGate();if(S.config?.standalone_login&&!S.session){await loadPrivate();return;}await Promise.all([loadPublic(),loadPrivate()]);await Promise.all([refreshBossVisual(),refreshTerritory(),refreshWire()]);showEvent()}
async function resume(){try{S.session=await get("/v1/auth/session")}catch(e){if(e.status!==401)throw e;S.session=null}const button=el("authToggle");if(button)button.textContent=S.session?"Sign out":"Sign in";await refresh()}
async function act(fn){
 if(S.busy||S.privatePending)return;
 if(!S.session)return authModal();
 S.busy=true;document.querySelectorAll(".actions-inline button,.craft-card button").forEach(b=>b.disabled=true);updatePlayControls();
 try{
  el("playFeedback").classList.add("hidden");
  await fn();
  try{await refresh()}catch(e){S.privateFresh=false;showCombatReport();playFeedback("Action recorded. Refresh to see updated resources.", "warning");notice("Action recorded; refresh failed.","error")}
 }catch(e){playFeedback(e.message,"error");notice(e.message,"error");if(S.lastThrow&&S.pendingActions.has(requestKey("/v1/game/throw",S.lastThrow.body)))showTargets()}

 finally{S.busy=false;document.querySelectorAll(".actions-inline button,.craft-card button").forEach(b=>b.disabled=false);showBoss();showShop();showActivities();showArcade();updatePlayControls();if(S.privateQueued&&!S.privatePending){S.privateQueued=false;if(S.session)void loadPrivate().catch(e=>notice(e.message,"error"))}}
}
function registered(){
 if(!S.session){authModal();return false}
 if(!hasPlayIdentity(S.session,S.config)){section("home");notice("Sign in with an authorised Snowfall account first.","error");return false}
 if(S.me?.registered)return true;
 section("home");notice("Create your character at Headquarters first.","error");return false;
}
// Local presentation preference only.
function motionEnabled(){
 return document.documentElement?.dataset.atmosphere!=="off"&&!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}
// Quiet, opt-in, locally synthesised combat sound. No audio files or autoplay.
let combatAudioContext=null,combatAudioGeneration=0;
function updateCombatSoundButton(){
 const b=el("combatSoundToggle");if(!b)return;
 const on=!!combatAudioContext&&combatAudioContext.state==="running";
 b.setAttribute("aria-pressed",String(on));b.textContent=on?"Combat sound on":"Combat sound off";
 const radio=el("radioCombatSound");if(radio){radio.setAttribute("aria-pressed",String(on));radio.textContent=b.textContent;}
}
async function toggleCombatSound(){
 const generation=++combatAudioGeneration;
 if(combatAudioContext){
  const old=combatAudioContext;combatAudioContext=null;updateCombatSoundButton();
  try{await old.close()}catch{}return;
 }
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio){notice("Combat sound is unavailable in this browser.","error");return;}
 let context;
 try{
  context=new Audio();combatAudioContext=context;await context.resume();
  if(generation!==combatAudioGeneration||combatAudioContext!==context)return;
  updateCombatSoundButton();
 }catch{
  if(combatAudioContext===context)combatAudioContext=null;
  try{await context?.close()}catch{}updateCombatSoundButton();
  notice("Combat sound could not start.","error");
 }
}
function playCombatSound(effect){
 const context=combatAudioContext;
 if(!context||context.state!=="running"||document.hidden)return;
 const length=effect==="miss"?.09:effect==="knockout"?.22:effect==="critical"?.17:.13;
 const sampleCount=Math.max(1,Math.floor(context.sampleRate*length)),buffer=context.createBuffer(1,sampleCount,context.sampleRate),data=buffer.getChannelData(0);
 let last=0;
 for(let i=0;i<sampleCount;i++){last=(last+.3*(Math.random()*2-1))/1.3;data[i]=last*(1-i/sampleCount);}
 const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
 source.buffer=buffer;filter.type="lowpass";filter.frequency.value=effect==="miss"?1600:effect==="critical"?2600:effect==="knockout"?520:1000;
 gain.gain.value=.12;source.connect(filter);filter.connect(gain);gain.connect(context.destination);
 source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()};source.start();
}
function setupAtmosphere(){
 let off=false;
 try{off=localStorage.getItem("snowfall-atmosphere")==="off"}catch{}
 const media=window.matchMedia("(prefers-reduced-motion: reduce)");
 const update=()=>{
  document.documentElement.dataset.atmosphere=off?"off":"on";
  const enabled=!off&&!media.matches;
  if(!enabled)clearCombatEffects();
  el("atmosphereToggle").setAttribute("aria-pressed",String(enabled));
  txt("atmosphereToggle",media.matches?"Motion reduced by system":enabled?"Atmosphere on":"Atmosphere off");
  el("atmosphereToggle").disabled=media.matches;
 };
 el("atmosphereToggle").onclick=()=>{off=!off;try{localStorage.setItem("snowfall-atmosphere",off?"off":"on")}catch{}update()};
 media.addEventListener?.("change",update);update();
}
function eventPresentation(wire,raid,stale=false){
 const phase=wire?.phase||(!stale?raid?.season_phase:null)||"unknown";
 const ended=["closed","finalized"].includes(phase);
 const defeated=raid?.state==="defeated"&&!stale&&(!wire?.current_day||wire.current_day===raid.day);
 return {phase,ended,defeated,kind:ended?phase:phase==="paused"?"paused":defeated?"raid":"normal"};
}
function showEvent(){
 const e=eventPresentation(S.wireStale?null:S.wire,S.raid,S.bossStale);
 const phaseLabels={not_open:"NOT OPEN",registration:"REGISTRATION",ready:"AWAITING START",live:"LIVE",paused:"PAUSED",closed:"CLOSED",finalized:"FINALIZED",unknown:"—"};
 txt("phaseValue",phaseLabels[e.phase]||"—");
 if(!el("eventFinale"))return;
 if(S.connection==="ready"){
  const stale=S.wireStale||S.bossStale||S.territoryStale;
  txt("eventConnectionText",stale?"Some live data could not refresh. Last known status may be shown.":(S.config?.official_game?"Connected to official event · ":"Connected to shared staging game · ")+(phaseLabels[e.phase]||"checking status"));
  el("eventRetry").classList.toggle("hidden",!stale);
 }
 const finale=el("eventFinale"),art=el("finaleArt");
 finale.classList.toggle("hidden",e.kind==="normal");
 finale.dataset.kind=e.kind;
 if(e.kind==="normal"){art.removeAttribute("src")}
 else{
  const src=e.ended?"/art/v290/wire/backgrounds/final_day_edition.png":e.kind==="raid"?"/art/v290/boss/raid_celebration.webp":"/art/v290/wire/backgrounds/newsroom_editorial.png";
  if(art.getAttribute("src")!==src)art.src=src;
  art.alt=e.ended?"Original final-day newspaper artwork":e.kind==="raid"?"Original raid celebration":"Original newsroom artwork";
  txt("finaleKicker",e.ended?"SEVEN-DAY SEASON / ARCHIVE":e.kind==="raid"?"DAILY RAID VICTORY":"EVENT PAUSED");
  txt("eventFinaleTitle",e.kind==="finalized"?"The final edition":e.kind==="closed"?"The streets fall quiet":e.kind==="raid"?"The Snow Don has fallen":"The streets are on hold");
  txt("finaleText",e.kind==="finalized"?(S.config?.official_game?"The season is finalized. View the official prize centre for approved winners.":"The season is finalized. Explore verified editions and standings. This QA event awards no prizes."):e.kind==="closed"?"The seven-day playing window has closed. Review the standings and newspaper while official finalization is pending.":e.kind==="raid"?"Today's shared boss is defeated. This is a daily raid victory, not the end of the season. The usual event rules still apply.":"The event clock is paused. Resume timing is controlled by the host; browse existing records.");
 }
 el("raidCelebration").classList.toggle("hidden",!e.defeated);
 const waiting=el("raidAftermathWaiting");if(waiting)waiting.classList.toggle("hidden",e.defeated);
 const victory=showVictoryDetails();
 if(e.defeated){
  const totals=[S.raid.contributors==null?"":fmt(S.raid.contributors)+" contributors",S.raid.hit_count==null?"":fmt(S.raid.hit_count)+" shared hits"].filter(Boolean);
  txt("raidCelebrationText",["Day "+S.raid.day,...totals,e.ended?"Season archive.":"Daily victory confirmed. The frozen echo follows the existing game rules."].join(" · "));
  if(e.kind==="raid"&&victory.finalHitter)txt("finaleText","Final blow: "+victory.finalHitter+". Today's shared boss is defeated. The event continues under the usual rules.");
 }
 if(e.ended){txt("bossActionText","The event is closed. Raid results are available for review; no further attacks are allowed.");txt("heroPlay","View event records")}
 else txt("heroPlay",S.me?.registered?"Play now ↗":"Enter the event ↗");
 updatePlayControls();
}
function wireHeadlineMarkup(h){
 return "<article class='wire-story'><p class='wire-byline'>"+esc(h.category)+"</p><h4>"+esc(h.title)+"</h4><p>"+esc(h.detail)+"</p></article>";
}
const WIRE_SLOTS=Object.freeze([["streets","Combat"],["boss","Boss"],["cities","Cities"],["community","Community"]]);
function wireSlots(heads){
 return WIRE_SLOTS.map(([key,category])=>heads.find(h=>h?.key===key)||{key,category,title:"Awaiting dispatch",detail:"No verified report for this edition yet."});
}
function showWire(){
 const w=S.wire,heads=Array.isArray(w?.headlines)?w.headlines:[],lead=heads.find(h=>h?.key==="lead");
 const kind=!w?.day?"waiting":w.complete&&w.day===7?"final":w.complete?"archive":"live";
 el("wirePaper").dataset.edition=kind;
 const select=el("wireDay");
 select.innerHTML='<option value="current">Latest edition</option>'+ (w?.available_days||[]).filter(d=>Number.isInteger(d)&&d>=1&&d<=7).map(d=>'<option value="'+d+'">Day '+d+'</option>').join("");
 select.value=S.wireDay;select.disabled=S.wirePending;
 txt("wireEdition",w?.day?"DAY "+w.day+" / 7 · "+(w.complete?"ARCHIVE": "LIVE DISPATCH"):"AWAITING KICKOFF");
 txt("wireTheme",w?.theme||"THE WINTER UNDERWORLD");
 txt("wireLead",lead?.title||"The streets are waiting");txt("wireLeadDetail",lead?.detail||"Verified dispatches appear once the event opens.");
 el("wireHeadlines").innerHTML=wireSlots(heads).map(wireHeadlineMarkup).join("");
 txt("wireNotice",S.wireStale?"Refresh unavailable — "+(w?"last known edition shown.":"no edition loaded."):w?.day?w.complete?"Historical ledger dispatch · review-cleared records as of this refresh. Not a prize announcement.":"Live figures may change until the day closes.":"No edition has opened yet.");
 txt("wireSideTitle",lead?.title||"Special bulletin");
 txt("wireSideDetail",(w?.day?"Day "+w.day+" · ":"")+(lead?.detail||"Verified dispatches from the shared game."));
}
async function refreshWire(){
 const seq=++S.wireRequest,chosen=S.wireDay;S.wirePending=true;el("wireDay").disabled=true;
 try{
  const w=await get("/v1/web/wire"+(chosen==="current"?"":"?day="+encodeURIComponent(chosen)));
  if(seq!==S.wireRequest)return;
  if(w?.verified_only!==true||!Array.isArray(w.headlines)||!Array.isArray(w.available_days))throw Error("Invalid edition");
  S.wire=w;S.wireStale=false;
 }catch{
  if(seq!==S.wireRequest)return;
  S.wireStale=true;
  if(chosen!=="current"&&String(S.wire?.day)!==chosen)S.wireDay=S.wire?.day?String(S.wire.day):"current";
 }finally{if(seq===S.wireRequest){S.wirePending=false;showWire();showEvent()}}
}
function bind(){
 bindActivities();bindArcade();
 el("winterGuide")?.addEventListener("click",handleWinterGuide);
 el("winterChronicle")?.addEventListener("change",event=>{const select=event.target.closest("select[data-chronicle-edition]");if(!select||!S.privateFresh||S.privatePending||!S.session||String(S.activities?.player_id)!==String(S.session.player_id))return;const [day,kind]=select.value.split(":");if(!chronicleEdition(chronicleModel(S.activities),Number(day),kind))return;S.chronicleSelection={day:Number(day),kind};showChronicle(S.activities);});
 el("winterChronicle")?.addEventListener("click",event=>{const b=event.target.closest("button[data-chronicle-route]");if(b&&["home/daily","activities/casebook","wire","home/overview"].includes(b.dataset.chronicleRoute))section(b.dataset.chronicleRoute);});
 el("personalMilestones")?.addEventListener("change",event=>{const select=event.target.closest("select[data-milestone-filter]");if(!select)return;if(select.dataset.milestoneFilter==="category")S.milestoneCategory=select.value;else if(select.dataset.milestoneFilter==="status")S.milestoneStatus=select.value;showMilestones(S.activities);});
 el("dailyTracker")?.addEventListener("click",event=>{const b=event.target.closest("button[data-daily-route]");if(!b||!S.session||!S.me?.registered||!S.privateFresh||S.privatePending||String(S.activities?.player_id)!==String(S.session.player_id))return;const route=b.dataset.dailyRoute;if(["home/assignments","activities/mysteries","activities/encounters","activities/secrets","combat","boss/battle","cities/siege","activities/explore","activities/casebook"].includes(route))section(route);});
 el("winterJourney")?.addEventListener("click",event=>{const b=event.target.closest("button[data-journey-route]");if(!b||!S.session||!S.me?.registered||!S.privateFresh||S.privatePending)return;const route=b.dataset.journeyRoute;if(winterJourney(S.activities)?.routes.some(r=>r.route===route))section(route);});
 el("guestSignIn").onclick=authModal;
 el("privateLoginForm").onsubmit=e=>void submitPrivateAccess(e,false);
 el("privateInviteForm").onsubmit=e=>void submitPrivateAccess(e,true);
 el("privateInviteDetails").addEventListener("toggle",()=>{if(el("privateInviteDetails").open&&!el("privateNewKey").value)preparePrivateInvitation()});
 el("staffInviteCreate").onclick=async()=>{
  if(!S.staffAllowed||(!S.config?.registration_gates&&S.staffRole?.role!=="host")||!S.config?.standalone_login)return;
  const button=el("staffInviteCreate");button.disabled=true;el("staffInviteUrl").value="";
  const owner=arcadeOwner();
  try{const r=await post("/v1/staff/invitations",{},true);if(!isArcadeOwner(owner))return;el("staffInviteUrl").value=r.url;txt("staffInviteStatus","Valid for seven days or until redeemed. Send privately.");}
  catch(e){notice(e.message,"error")}finally{button.disabled=false}
 };
 if(el("communityRefresh"))el("communityRefresh").onclick=()=>void refreshCommunity();
 if(el("staffRefresh"))el("staffRefresh").onclick=()=>void refreshStaffDashboard();
 if(el("staffPlayerSearchForm"))el("staffPlayerSearchForm").onsubmit=e=>{e.preventDefault();void refreshStaffDirectory(1)};
 if(el("staffPlayerPrev"))el("staffPlayerPrev").onclick=()=>void refreshStaffDirectory(Math.max(1,(S.staffDirectory?.page||1)-1));
 if(el("staffPlayerNext"))el("staffPlayerNext").onclick=()=>void refreshStaffDirectory((S.staffDirectory?.page||1)+1);
 if(el("staffPlayerResults"))el("staffPlayerResults").onclick=e=>{const b=e.target.closest("button[data-player-id]");if(b)void inspectStaffPlayer(b.dataset.playerId)};
 if(el("staffReviewForm"))el("staffReviewForm").onsubmit=e=>{e.preventDefault();void submitStaffReview()};
 if(el("staffReviewAction"))el("staffReviewAction").onchange=()=>showStaffPlayerDesk();
 if(el("staffPlayerExport"))el("staffPlayerExport").onclick=downloadStaffPlayerDossier;
 if(el("staffLabRefresh"))el("staffLabRefresh").onclick=()=>void refreshStaffLab();
 if(el("staffLabExport"))el("staffLabExport").onclick=downloadLabResults;
 for(const btn of document.querySelectorAll("[data-lab-action]"))btn.onclick=()=>void staffLabAction(btn.dataset.labAction);
 for(const btn of document.querySelectorAll("[data-staff-copy]"))btn.onclick=()=>navigator.clipboard.writeText(btn.dataset.staffCopy).then(()=>notice("Discord command copied.","success")).catch(()=>notice("Clipboard permission required.","error"));
 if(el("staffExportDiagnostics"))el("staffExportDiagnostics").onclick=downloadStaffDiagnostics;
 if(el("streetsChatEnable"))el("streetsChatEnable").onclick=openStreetsChat;
 if(el("streetsChatDisconnect"))el("streetsChatDisconnect").onclick=disconnectStreetsChat;
 for(const btn of document.querySelectorAll("[data-chat-open],#streetsChatLauncher"))btn.addEventListener("click",()=>{closeNavigationMenus();openStreetsDock()});
 if(el("streetsChatClose"))el("streetsChatClose").onclick=()=>closeStreetsDock();
 if(el("streetsChatBackdrop"))el("streetsChatBackdrop").onclick=()=>closeStreetsDock();
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&S.streetsDrawerOpen)closeStreetsDock()});
 window.addEventListener("resize",()=>{if(S.streetsDrawerOpen&&!window.matchMedia("(max-width:980px)").matches)closeStreetsDock(false)});
 document.querySelectorAll("[data-nav]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.nav==="cities/city"&&b.dataset.workspaceLink==="city"&&S.session&&S.me?.registered&&knownCity(S.me.city))S.citySelected=S.me.city;section(b.dataset.nav);if(b.hasAttribute("data-combat-report-link")){const report=el("combatReport");if(report){report.open=true;report.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});}}}));
 for(const group of document.querySelectorAll(".nav-group")){
  const trigger=group.querySelector(".nav-group-trigger");
  if(!trigger)continue;
  trigger.addEventListener("click",()=>{
   const expand=trigger.getAttribute("aria-expanded")!=="true";
   closeNavigationMenus({mobile:false});
   group.classList.toggle("open",expand);
   trigger.setAttribute("aria-expanded",String(expand));
  });
  trigger.addEventListener("keydown",event=>{
   if(event.key==="ArrowDown"){
    event.preventDefault();
    if(trigger.getAttribute("aria-expanded")!=="true")trigger.click();
    group.querySelector(".nav-popover .nav-item:not(.hidden)")?.focus();
   }
  });
 }
 document.addEventListener("click",event=>{
  if(event.target?.closest?.(".nav-group")||event.target?.closest?.("#menuToggle"))return;
  // Clicking anywhere outside the header dismisses a mobile menu as well.
  const outsideHeader=!event.target?.closest?.(".topbar");
  closeNavigationMenus({mobile:outsideHeader});
 });
 document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&(el("primaryNav")?.classList.contains("open")||document.querySelector(".nav-group.open"))){
   event.preventDefault();closeNavigationMenus({restoreFocus:true});
  }
 });
 window.addEventListener("resize",()=>{
  if(!window.matchMedia("(max-width:1200px)").matches){
   closeNavigationMenus();
  }
  fitVisibleBannerNames();
 });
 document.querySelectorAll("[data-jump]").forEach(b=>b.addEventListener("click",()=>el(b.dataset.jump)?.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"})));
 window.addEventListener("popstate",()=>section(location.hash.startsWith("#play-")?location.hash.slice(6):"home",{record:false}));
 el("playPrimary").onclick=()=>{const dest=el("playPrimary").dataset.destination||"boss";if(dest==="account"){el("accountTools").open=true;el("accountTools").scrollIntoView({block:"start"})}else section(dest)};
 el("playRefresh").onclick=()=>{if(!S.busy&&!S.privatePending)void loadPrivate().catch(e=>{playFeedback(e.message,"error");notice(e.message,"error")})};
 el("playFeedbackClose").onclick=()=>el("playFeedback").classList.add("hidden");
 el("targetSelect").onchange=()=>{S.chosenTarget=true;updatePlayControls()};
 el("rivalSearch").oninput=updatePlayControls;
 el("rivalCityFilter").onchange=updatePlayControls;
 el("rivalClear").onclick=()=>{el("rivalSearch").value="";el("rivalCityFilter").value="all";updatePlayControls()};
 el("nextRival").onclick=()=>{const id=nextRivalId(visibleRivals(),el("targetSelect").value);if(id)selectRival(id)};
 el("rivalCards").onclick=event=>{const card=event.target.closest?.("[data-rival-id]");if(card&&!card.disabled)selectRival(card.dataset.rivalId)};
 el("throwStyle").onchange=updatePlayControls;
 el("combatReportList").onclick=event=>{const button=event.target.closest?.("[data-combat-replay]");if(button)replayReportEncounter(Number(button.dataset.combatReplay));};
 el("combatReplayClose").onclick=clearReportReplay;
 el("combatReport").addEventListener("toggle",()=>{if(!el("combatReport").open)clearReportReplay();});
 el("combatReportRefresh").onclick=()=>{if(!S.busy&&!S.privatePending){clearReportReplay();void loadPrivate().catch(e=>notice(e.message,"error"));}};
 el("menuToggle").onclick=()=>{
  const open=!el("primaryNav").classList.contains("open");
  closeNavigationMenus();
  if(open)el("primaryNav").classList.add("open");
  el("menuToggle").setAttribute("aria-expanded",String(open));
 };
 document.querySelectorAll(".nav-item").forEach(b=>b.setAttribute("aria-pressed",String(b.classList.contains("active"))));
 reflectNavigationGroup("home");
 el("heroPlay").onclick=()=>eventPresentation(S.wireStale?null:S.wire,S.raid,S.bossStale).ended?section("wire"):S.session?section("home"):authModal();
 el("wireDay").onchange=()=>{S.wireDay=el("wireDay").value;void refreshWire()};
 el("refreshWire").onclick=()=>{if(!S.wirePending)void refreshWire()};
 el("eventRetry").onclick=()=>{if(S.connection==="offline")location.reload();else void refresh().catch(e=>notice(e.message,"error"))};
 el("hqRecommended").onclick=()=>{const dest=el("hqRecommended").dataset.destination;if(dest==="missions")section("home/assignments");else if(dest)section(dest)};
 el("loginCTA").onclick=authModal;el("closeAuth").onclick=closeAuth;
 el("authDialog").onclick=e=>{if(e.target===el("authDialog"))closeAuth()};
 document.addEventListener("keydown",e=>{
  if(el("authDialog").classList.contains("hidden"))return;
  if(e.key==="Escape"){closeAuth();return}
  if(e.key==="Tab"){
   const items=Array.from(el("authDialog").querySelectorAll("button,a[href],input,select,textarea,summary")).filter(n=>!n.disabled&&n.getClientRects().length);
   if(!items.length)return;
   if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus()}
   else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}
  }
 });
 el("authToggle").onclick=()=>{if(!S.session)return authModal();act(async()=>{await post("/v1/auth/logout",{},true);S.session=null;S.me=null;showEntryGate();S.pendingActions.clear();if(S.config?.official_game){location.assign("/");return;}notice("Signed out.","success")})};
 el("demoForm").onsubmit=async e=>{
  e.preventDefault();let b=e.target.querySelector("button");b.disabled=true;
  try{
   await post("/v1/auth/demo",{code:el("demoCode").value,slot:Number(el("demoSlot").value)},false);
   S.session=await get("/v1/auth/session");
   el("demoCode").value="";closeAuth();await refresh();notice("Signed in to isolated staging.","success");
  }catch(x){notice(x.message,"error")}finally{b.disabled=false}
 };
 el("underworldForm").onsubmit=async e=>{
  e.preventDefault();
  try{await post("/v1/auth/underworld",{assertion:el("underworldAssertion").value},false);S.session=await get("/v1/auth/session");el("underworldAssertion").value="";closeAuth();await refresh();notice("Underworld assertion verified.","success")}
  catch(x){notice(x.message,"error")}
 };
 el("refreshShared").onclick=async()=>{
  if(!S.session)return authModal();
  try{
   if(S.busy||S.privatePending)return;
   S.session=await get("/v1/auth/session");
   await loadPrivate();
   if(!S.progress?.registered)throw Error("Shared progress could not be verified. Refresh and try again.");
   notice("Progress verified against the authoritative PostgreSQL game.","success");
  }catch(e){notice(e.message,"error")}
 };
 el("verificationStart").onclick=()=>{
   if(!registered())return;
   act(async()=>{
     S.verification=await post("/v1/verification/start",{},true);
     showVerification();
     notice("Baseline saved. Now run /snowbridge verify in Discord.","success");
   });
 };
 el("verificationCheck").onclick=async()=>{
   try{await refresh();notice("Checked canonical progress and Discord receipts.","success")}
   catch(e){notice(e.message,"error")}
 };
 el("discardAcknowledge").onchange=updateDiscardSubmit;
 el("discardPhrase").oninput=updateDiscardSubmit;
 el("discardForm").onsubmit=e=>{
  e.preventDefault();
  if(el("discardConfirm").disabled||!S.discard)return;
  act(async()=>{
   const result=await post("/v1/auth/discord/discard/confirm",{
     acknowledged_loss:el("discardAcknowledge").checked,
     confirmation:el("discardPhrase").value
   },true);
   hideDiscardOffer();
   S.session=await get("/v1/auth/session");
   notice("Discord login now opens your Underworld character. "+
     "The separate Discord character was retired without transferring its progress.","success");
   if(!result.linked)throw Error("Replacement was not verified");
  });
 };
 el("discardCancel").onclick=()=>{
  if(!S.session)return hideDiscardOffer();
  act(async()=>{
   await post("/v1/auth/discord/discard/cancel",{},true);
   hideDiscardOffer();
   notice("Cancelled. Both characters are unchanged.");
  });
 };
 el("linkDiscord").onclick=async()=>{
  if(!S.session)return authModal();
  try{
   const r=await post("/v1/auth/discord/start",{mode:"link"},true);
   if(!r.authorize_url?.startsWith("https://discord.com/"))throw Error("Unexpected OAuth destination");
   location.assign(r.authorize_url);
  }catch(e){notice(e.message,"error")}
 };
 el("discordLogin").onclick=async()=>{
  try{const r=await post("/v1/auth/discord/start",{mode:"login"},false);if(!r.authorize_url?.startsWith("https://discord.com/"))throw Error("Unexpected OAuth destination");location.assign(r.authorize_url)}
  catch(x){notice(x.message,"error")}
 };
 el("registerForm").onsubmit=e=>{
  e.preventDefault();if(!hasPlayIdentity(S.session,S.config))return notice("Sign in with an authorised Snowfall account first.","error");act(async()=>{
   const r=await post("/v1/game/register",{mr_username:el("characterName").value.trim(),city:el("cityChoice").value},true);
   notice("Welcome to "+r.city+", "+r.mr_username+"!","success");
  });
 };
 el("readyButton").onclick=()=>{if(registered())act(async()=>{const r=await post("/v1/game/ready",{},true);if(r.mobster_ambush?.counter&&!r.mobster_ambush.repeated){txt("mobsterOutcome",r.mobster_ambush.message);el("mobsterOutcome")?.classList.remove("hidden");notice(r.mobster_ambush.message)}else notice("You are ready to be targeted.","success")})};
 el("findTargets").onclick=()=>{if(registered()&&!S.busy&&!S.privatePending)void loadPrivate().then(()=>notice(S.targetsReady?"Rival list refreshed.":"Rivals are unavailable right now.")).catch(e=>notice(e.message,"error"))};
 const submitAlleyThrow=()=>{
  if(S.busy||S.privatePending||!registered())return;
  let target=el("targetSelect").value;
  if(!target)return notice("Select a rival first.","error");
  const body={target_player_id:target,style:el("throwStyle").value};
  const recovering=S.pendingActions.has(requestKey("/v1/game/throw",body));
  if(!recovering&&(!S.targetsReady||!S.targets.some(t=>String(t.player_id)===target)))return notice("Refresh and choose an eligible rival.","error");
  if(S.lastThrow&&S.pendingActions.has(requestKey("/v1/game/throw",S.lastThrow.body))&&JSON.stringify(body)!==JSON.stringify(S.lastThrow.body))return notice("Retry the previous throw first.","error");
  const block=currentPlayBlock("throw",body);if(block)return notice(block,"error");
  const chosen=S.targets.find(t=>String(t.player_id)===target)||S.lastThrow?.target;
  S.lastThrow={body,target:chosen};
  act(async()=>{
   const owner=arcadeOwner(),recovered=S.pendingActions.has(requestKey("/v1/game/throw",body));
   const visuals={style:body.style,trail:equippedCombatTrail(S.session,S.me,S.shop),sound:combatAudioContext?.state==="running"?playCombatSound:null};
   const r=await post("/v1/game/throw",body,true,true);
   if(!isArcadeOwner(owner))return;
   showCombatOutcome(r,chosen,body.style);
   if(el("targetSelect").value===target&&el("rivalAppearance")?.dataset.target===target)await playCombatEffect("throw",r,recovered,visuals);
   if(!isArcadeOwner(owner))return;
   notice(throwOutcomeLabel(r)+(r.hit&&!r.repeated?" +"+fmt(r.points_awarded)+" points.":""),r.hit?"success":"");
  });
 };
 bindMobsterControls();bindMobsterStaff();
 el("throwButton").onclick=submitAlleyThrow;
 el("rivalPortraitWell").onclick=()=>{if(!el("rivalPortraitWell").disabled)submitAlleyThrow()};
 for(const kind of ["boss","siege"]){
  const submitEncounter=()=>{
   if(S.busy||S.privatePending||!registered())return;
   const reason=kind==="boss"?currentRaidBlock():currentPlayBlock("siege");if(reason)return notice(reason,"error");
   act(async()=>{
    const owner=arcadeOwner(),day=S.me?.day,city=S.me?.city,path="/v1/game/"+kind;
    const recovered=S.pendingActions.has(requestKey(path,{}));
    const r=await post(path,{},true,true);
    if(!isArcadeOwner(owner)||S.me?.day!==day||S.me?.city!==city)return;
    if(kind==="boss")showBossRecap(r);else showSiegeOutcome(r);
    if(kind==="boss"||r.day===day&&r.city===city)await playCombatEffect(kind,r,recovered);
    if(!isArcadeOwner(owner)||S.me?.day!==day)return;
    if(kind==="boss"){
     if(!recovered&&recordConfirmedRaidHp(r,day)){showBoss();showEvent();}
    }
    notice(r.repeated?"Previously recorded encounter.":kind==="boss"&&r.hit&&r.final_blow&&!r.echo?"The final blow! The Snow Don has fallen.":r.hit?"Hit! "+r.damage+" damage and "+r.points+" points.":"Shot missed.",r.hit?"success":"");
   });
  };
  el(kind==="boss"?"bossButton":"siegeButton").onclick=submitEncounter;
  if(kind==="boss")el("bossAttackPortrait").onclick=()=>{if(!el("bossAttackPortrait").disabled)submitEncounter()};
 }
 el("craftButton").onclick=()=>{if(registered())act(async()=>{let r=await post("/v1/game/craft",{item:el("craftChoice").value},true,true);notice(r.text||"Crafted.","success")})};
 for(const [id,key] of Object.entries(MARKET_FIELDS)){
  const control=el(id);
  control.addEventListener(id==="marketSearch"?"input":"change",()=>{S.market[key]=control.value;S.market.page=0;showShop()});
 }
 el("marketClear").onclick=()=>{
  for(const [id,key] of Object.entries(MARKET_FIELDS)){const value=key==="search"?"":key==="sort"?"catalogue":"all";S.market[key]=value;el(id).value=value}
  S.market.page=0;showShop();
 };
 const departments=el("marketDepartments");
 if(departments)departments.onclick=e=>{
  const button=e.target.closest("button[data-department]"),key=button?.dataset.department;
  if(!Object.hasOwn(MARKET_CATEGORY_LABELS,key))return;
  S.market.category=key;S.market.page=0;el("marketCategory").value=key;showShop();
  departments.querySelector("[aria-pressed=true]")?.focus({preventScroll:true});
 };
 for(const [id,delta] of [["marketPrevPage",-1],["marketNextPage",1]]){
  const button=el(id);if(button)button.onclick=()=>{if(button.disabled)return;S.market.page+=delta;showShop();el("collectionTitle").scrollIntoView({block:"start"});};
 }
 el("featuredPrev").onclick=()=>{S.market.featured--;showFeatured()};
 el("featuredNext").onclick=()=>{S.market.featured++;showFeatured()};
 el("featuredTry").onclick=()=>{if(tryMarketItem(el("featuredTry").dataset.item))focusFitting()};
 el("fitReset").onclick=()=>{S.market.preview={};showShop()};
 for(const [id,owned] of [["fitRandomOwned",true],["fitRandomAll",false]]){
  el(id).onclick=()=>{
   if(!S.catalogReady||el(id).disabled)return;
   const w=marketWardrobe();if(owned&&!w)return;
   S.market.preview=lockedRandomPreview(S.items,w,owned,S.market.preview,S.market.locks);
   showShop();
  };
 }
 const controls=el("fitSlotControls");
 if(controls){
  controls.onchange=e=>{
   const slot=e.target.dataset.outfitSlot,key=e.target.value;
   if(!MARKET_SLOTS.includes(slot))return;
   const item=marketItem(key);
   if(key&&(!knownCosmetic(item)||(item.category!==slot&&previewSlot(item)!==slot)))return;
   S.market.preview[slot]=key||null;showShop();
  };
  controls.onclick=e=>{
   const slot=e.target.closest("button[data-outfit-lock]")?.dataset.outfitLock;
   if(MARKET_SLOTS.includes(slot)){S.market.locks[slot]=!S.market.locks[slot];showShop()}
  };
  el("fitSavedSelect").onchange=()=>showFitting();
  el("fitSaveOutfit").onclick=()=>{
   const w=marketWardrobe(),name=el("fitOutfitName").value.trim();
   if(!w||!S.catalogReady||!name||name.length>32||S.market.saved.length>=OUTFIT_LIMIT)return;
   if(S.market.saved.some(x=>x.name.toLowerCase()===name.toLowerCase())){notice("Choose a unique outfit name.","error");return}
   const outfit=outfitSnapshot(fittingLayers(w,S.market.preview,S.items));
   if(validOutfit(outfit,S.items)&&persistSavedOutfits([...S.market.saved,{name,outfit}])){
    el("fitOutfitName").value="";showFitting();notice("Outfit saved on this browser.","success");
   }
  };
  el("fitLoadOutfit").onclick=()=>{
   const value=el("fitSavedSelect").value,entry=S.market.saved[Number(value)];
   if(!marketWardrobe()||value===""||!entry||!validOutfit(entry.outfit,S.items)){notice("This saved outfit contains unavailable items.","error");return}
   S.market.preview={...entry.outfit};showShop();
  };
  el("fitDeleteOutfit").onclick=()=>{
   const value=el("fitSavedSelect").value,index=Number(value);
   if(!marketWardrobe()||value===""||!S.market.saved[index])return;
   if(persistSavedOutfits(S.market.saved.filter((_,i)=>i!==index))){el("fitSavedSelect").value="";showFitting()}
  };
  el("fitApplyOutfit").onclick=()=>{
   const w=marketWardrobe(),outfit=outfitSnapshot(fittingLayers(w,S.market.preview,S.items));
   if(!canApplyOutfit(outfit,w)||!window.confirm("Equip this complete outfit, including its active arcade gear? No Snowflakes will be spent."))return;
   act(async()=>{const result=await post("/v1/game/wardrobe/outfit",{outfit},true);S.market.preview={};notice(result.message,"success")});
  };
 }
 el("fitBrowse").onclick=()=>el("marketCatalogue").scrollIntoView({block:"start"});
 el("fitChanges").onclick=e=>{
  const b=e.target.closest("button");if(!b||b.disabled)return;
  if(MARKET_SLOTS.includes(b.dataset.fitRemove)){delete S.market.preview[b.dataset.fitRemove];showShop();el("fittingTitle").focus()}
  else if(["buy","equip"].includes(b.dataset.fitAction))marketAction(b.dataset.item,b.dataset.fitAction);
 };
 el("craftChoice").onchange=()=>{updateCraftArtwork();updatePlayControls()};
 el("catalog").onclick=e=>{
  const b=e.target.closest("button");if(!b||b.disabled)return;
  if(b.dataset.try){if(tryMarketItem(b.dataset.try))focusFitting();return}
  if(b.dataset.buy)marketAction(b.dataset.buy,"buy");
  else if(b.dataset.equip)marketAction(b.dataset.equip,"equip");
 };
 const chooseMapCity=e=>{
  const pin=e.target.closest("[data-map-city]");
  if(pin&&knownCity(pin.dataset.mapCity)){S.citySelected=pin.dataset.mapCity;showCities()}
 };
 el("cityMapOverlay").onclick=chooseMapCity;
 el("cityMapOverlay").onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();chooseMapCity(e)}};
 el("cityBriefAction").onclick=()=>section(el("cityBriefAction").dataset.destination||"cities/map");
 el("cityReturnHome").onclick=()=>{if(S.session&&S.me?.registered&&knownCity(S.me.city)){S.citySelected=S.me.city;showCities()}};

 el("territoryDay").onchange=()=>{S.territoryDay=el("territoryDay").value;void refreshTerritory()};
 bindCityArt();
 el("cityDistrictFilter").onchange=()=>showCities();
 el("cityDistrictCity").onchange=()=>{const city=el("cityDistrictCity").value;if(knownCity(city)){S.citySelected=city;showCities()}};
 el("refreshTerritory").onclick=()=>{if(!S.territoryPending&&!S.busy)void Promise.all([refreshTerritory(),refreshCityStandings()])};
 for(const id of ["citySelectors","cityStandings"])el(id).onclick=e=>{const b=e.target.closest("button[data-city]");if(b&&knownCity(b.dataset.city)){S.citySelected=b.dataset.city;showCities();if(id==="cityStandings")section("cities/city");else el("citySelectors").querySelector("[aria-pressed=true]")?.focus({preventScroll:true})}};
 for(const id of ["refreshHome","refreshBoss","refreshShop","refreshSiege"]){el(id).onclick=()=>refresh().then(()=>notice("Game state refreshed.")).catch(e=>notice(e.message,"error"))}
}
async function init(){
 bind();setupAtmosphere();el("combatSoundToggle").onclick=()=>void toggleCombatSound();updateCombatSoundButton();
 globalThis.SnowfallRadio?.mount({toggleCombatSound:()=>void toggleCombatSound()});
 try{
  let [cfg,health]=await Promise.all([get("/v1/web/config"),get("/v1/health")]);
  S.config=cfg;setupAlpha();setupRegistrationGates();configureUnderworld(cfg.underworld_url);configureBranding(cfg.branding);configureStreets(cfg.streets_url);el("discordLogin").disabled=!cfg.discord_oauth;
  if(!cfg.discord_oauth)el("discordLogin").textContent="Discord login (not configured)";
  if(!cfg.underworld_assertions)el("underworldForm").querySelector("button").disabled=true;
  txt("sideStatus",(health.status||"unknown").toUpperCase());txt("sideStatusDetail",(cfg.official_game?"Official event · ":"Isolated staging · ")+cfg.season);
  await resume();await refreshStaffAccess({force:true});S.connection="ready";showEvent();
  if(cfg.official_game&&!S.session){location.assign("/");return;}
  if(cfg.standalone_login){
   const invite=invitationFromHash(location.hash);
   if(invite&&!S.session){
    if(cfg.registration_gates){history.replaceState(null,"",location.pathname+location.search);authModal();el("rcInviteDetails").open=true;el("rcInvite").value=invite;}
    else {history.replaceState(null,"",location.pathname+location.search);authModal();preparePrivateInvitation(invite);}
   }
  }
  if(!location.search.includes("discord=")){
    if(location.hash.startsWith("#play-"))section(location.hash.slice(6),{record:false,focus:false});
    else if(location.search.includes("login=ok")&&S.staffAllowed)section("staff",{record:false,focus:false});
    else if(S.me?.registered)section("home",{record:false,focus:false});
  }
  const reflexArcadeActive=()=>el("page-arcade")?.classList.contains("active")&&
   [S.arcadeGalleryRuntime,S.arcadeCatchRuntime].some(runtime=>runtime?.getSnapshot()?.status==="active");
  const poll=()=>{
   if(document.hidden||S.busy||S.privatePending||reflexArcadeActive()||(S.config?.standalone_login&&!S.session))return;
   if(!S.bossPending)void refreshBossVisual();
   if(el("page-cities").classList.contains("active")){if(!S.territoryPending&&S.territoryDay==="current")void refreshTerritory();if(el("page-cities").dataset.workspace==="standings"||S.territoryDay==="current")void refreshCityStandings();}
   if(!S.wirePending)void refreshWire();
   if(el("page-community").classList.contains("active"))void refreshCommunity();
   if(S.session)void refreshStaffAccess();
   if(S.staffAllowed&&el("page-staff").classList.contains("active")){void refreshStaffDashboard();void refreshStaffLab()}
   if(S.session&&["home","combat","boss","cities","activities","arcade"].some(name=>el("page-"+name).classList.contains("active"))&&!document.activeElement?.matches("input,select,textarea")&&el("authDialog").classList.contains("hidden"))
    void loadPrivate().catch(()=>{});
  };
  setInterval(poll,30000);document.addEventListener("visibilitychange",poll);
  setInterval(()=>{if(!document.hidden&&!reflexArcadeActive()){updateHqTimers();updatePlayControls();updateNPCRotationTimers();if(el("page-cities")?.classList.contains("active")&&el("page-cities").dataset.workspace==="city")refreshCityBrief()}},1000);
  if(location.search.includes("login=ok"))notice("Discord login successful.","success");
  if(location.search.includes("login=staff-only"))notice("Discord sign-in is for authorised staff only.","error");
  if(location.search.includes("linked=discord"))notice("Discord account linked to this character.","success");
  if(location.search.includes("discord=discard-offer")){
    el("accountTools").open=true;
    try{await loadDiscardOffer()}
    catch(e){notice("Cannot load Discord character confirmation: "+e.message,"error")}
  }
  if(location.search.includes("discord=conflict")){
    el("accountTools").open=true;
    const reason=new URLSearchParams(location.search).get("reason")||"manual-review";
    const explanations={
      "gameplay":"That Discord login already has its own registered Snowfall player. For safety, its game progress cannot be automatically merged with your Underworld character.",
      "activity":"That Discord login already has recorded Snowfall activity, such as rewards or event history. A manual review is required before linking.",
      "linked-elsewhere":"That Discord account is already connected to a different Underworld character. Snowfall will not transfer it automatically.",
      "character-occupied":"This Underworld character already has a different Discord account connected.",
      "reserved":"That Discord account has a previously reserved identity requiring manual review.",
      "underworld-required":"Sign into Snowfall through Underworld first, then use Link Discord account.",
      "manual-review":"The link could not be completed safely. No accounts or progress were changed."
    };
    const explanation=explanations[reason]||explanations["manual-review"];
    const details=el("linkConflictDetail");
    if(details){details.textContent=explanation;details.classList.remove("hidden")}
    notice(explanation,"error");
  }
  if(location.search.includes("linked=discord")||location.search.includes("discord=conflict")||location.search.includes("discord=discard-offer"))
    history.replaceState(null,"",location.pathname+location.hash);
 }catch(e){S.connection="offline";txt("eventConnectionText","Connection unavailable. Retry to reconnect.");el("eventRetry").classList.remove("hidden");txt("sideStatus","OFFLINE");txt("sideStatusDetail",e.message);notice((S.config?.official_game?"Game service unavailable: ":"Staging service unavailable: ")+e.message,"error")}
}
document.addEventListener("DOMContentLoaded",init);

/* v2.9.8 — server-authoritative player activities. */
function activityButton(action,item,label,disabled=false){
 return "<button type='button' class='button button-outline' data-activity='"+esc(action)+"' data-item='"+esc(item)+"'"+(disabled?" disabled":"")+">"+esc(label)+"</button>";
}
function activityCard(title,body,art=""){
 return "<article class='activity-card'>"+(art?"<img class='activity-art' src='"+esc(art)+"' alt='' loading='lazy'>":"")+"<h3>"+esc(title)+"</h3>"+body+"</article>";
}
// v2.9.14 — a read-only route directory, using the existing private activity snapshot.
function winterJourney(a,official=false){
 if(!a)return null;
 const live=a.phase==="live", adv=a.adventure, book=adv?.casebook||a.casebook;
 const quests=Array.isArray(a.quests)?a.quests:null;
 const ready=quests?.filter(q=>!q.claimed&&Number(q.progress)>=Number(q.target)).length;
 const npc=Array.isArray(adv?.npcs?.quests)?adv.npcs.quests:null;
 const rumours=Array.isArray(adv?.npcs?.rumours)?adv.npcs.rumours:null;
 const count=(n,label)=>n===undefined||n===null?"Status unavailable":n+" "+label;
 const mission=ready==null?"Assignments unavailable":ready+" ready to claim";
 const gift=[a.daily_gift,a.bonus_gift].filter(v=>v==="Ready").length;
 const routes=[
  {route:"home/assignments",title:"Assignments & presents",group:"Daily essentials",status:mission+(gift?" · "+gift+" present"+(gift===1?"":"s")+" ready":""),action:"Open assignments",priority:live&&(ready>0||gift>0)?0:5},
  {route:"activities/explore",title:"Winter Underworld",group:"Explore the city",status:adv?.scene?.title?"Continue at "+adv.scene.title:"Explore the city when the event opens",action:"Continue exploration",priority:1},
  {route:"activities/mysteries",title:"Christmas mysteries",group:"Explore the city",status:a.case?.solved?"Today's case solved":a.case?.locked?"No accusations remain":a.case?"Today's case available":"Case unavailable",action:"Open mysteries",priority:2},
  {route:"activities/encounters",title:"Winter encounters",group:"Explore the city",status:adv?.encounter?.souvenir||a.encounter?.completed?"Today's encounter completed":a.encounter?"Today's encounter available":"Encounter unavailable",action:"Open encounters",priority:3},
  {route:"activities/casebook",title:"Casebook & local stories",group:"Explore the city",status:count(npc?.filter(q=>q.status==="ready").length,"favours ready to return")+" · "+count(rumours?.filter(r=>r.found).length,"stories discovered"),action:"Review casebook",priority:4},
  {route:"activities/collectibles",title:"Collectible showcase",group:"Explore the city",status:book?.progress?.collectibles?book.progress.collectibles.done+" / "+book.progress.collectibles.total+" earned":"Collection unavailable",action:"View collection",priority:6},
  {route:"combat",title:"Snowball Alley",group:"Competitive play",status:live?"Check rivals and arena readiness":"Event actions require a live day",action:"Open alley",priority:7},
  {route:"boss/battle",title:"Snow Don raid",group:"Competitive play",status:"Check current raid status",action:"Open raid",priority:8},
  {route:"cities/siege",title:"City Wars",group:"Competitive play",status:"Check your city and siege status",action:"Open City Wars",priority:9},
  {route:"arcade",title:"Winter Arcade",group:"More of the city",status:official?"Competitive mini-games":"Games and practice",action:"Open arcade",priority:10},
  {route:"shop",title:"Winter wardrobe & shop",group:"More of the city",status:"Browse equipment and cosmetics",action:"Open shop",priority:11},
  {route:"community",title:"The Streets",group:"More of the city",status:"Visit the community",action:"Open community",priority:12},
  {route:"wire",title:"Snowfall Wire",group:"More of the city",status:"Read the latest city edition",action:"Read newspaper",priority:13}
 ];
 const suggested=live?routes.slice().sort((x,y)=>x.priority-y.priority)[0]:routes.find(r=>r.route==="activities/casebook");
 return {day:Number.isInteger(a.day)&&a.day>=1&&a.day<=7?a.day:null,phase:a.phase,suggested,routes};
}
function renderWinterJourney(a,fresh,official=false){
 const model=winterJourney(a,official);
 if(!model)return "<p class='subtle'>Refresh Headquarters to load your journey.</p>";
 if(!fresh)return "<p class='subtle' role='status'>Syncing your journey. Progress will appear when the latest activity snapshot is available.</p>";
 const phase={live:"Live",paused:"Paused",closed:"Closed",finalized:"Finalized",ready:"Awaiting start",registration:"Registration",not_open:"Not open"}[model.phase]||"Status unavailable";
 const button=r=>"<button type='button' class='button button-outline' data-journey-route='"+esc(r.route)+"'>"+esc(r.action)+"</button>";
 const groups=[...new Set(model.routes.map(r=>r.group))];
 return "<div class='journey-heading'><p class='eyebrow'>THE WINTER UNDERWORLD</p><h3>Your event journey</h3><p>"+(model.day?"Day "+model.day+" of 7 · ":"")+esc(phase)+"</p></div>"+(model.suggested?"<section class='journey-next'><h4>"+(model.phase==="live"?"Suggested next stop":"Review your progress")+"</h4><strong>"+esc(model.suggested.title)+"</strong><p>"+esc(model.suggested.status)+"</p>"+button(model.suggested)+"</section>":"")+groups.map(group=>"<section class='journey-group'><h4>"+esc(group)+"</h4><div class='journey-grid'>"+model.routes.filter(r=>r.group===group).map(r=>"<article class='journey-card'><h5>"+esc(r.title)+"</h5><p>"+esc(r.status)+"</p>"+button(r)+"</article>").join("")+"</div></section>").join("")+"<p class='subtle'>These are shortcuts to existing game screens. Availability, rewards and actions are checked by the destination.</p>";
}
function showWinterJourney(a){
 const root=el("winterJourney");if(!root)return;
 const owns=!!S.session&&!!S.me?.registered&&!!a&&String(a.player_id)===String(S.session.player_id);
 const markup=renderWinterJourney(owns?a:null,!!S.privateFresh&&!S.privatePending,!!S.config?.official_game);
 if(root.innerHTML!==markup)root.innerHTML=markup;
}
// v2.9.14a — optional, device-local guide; never performs gameplay actions.
const WINTER_GUIDE=Object.freeze([
 {title:"Welcome to Operation Snowfall",text:"Your registered character and home city are shared with the event. Discord linking is optional. Headquarters shows snowballs, warmth, snowflakes and official points.",route:"home/overview",label:"Visit Headquarters"},
 {title:"Daily assignments and presents",text:"Check your assignments and claim completed rewards. Open available presents and review your inventory. Event actions are only available while the relevant day is live.",route:"home/assignments",label:"View assignments"},
 {title:"Snowball Alley",text:"Choose a rival, check your warmth, snowballs and cooldown, then decide whether to throw. The server checks eligibility and scores every valid action. You can explore this screen without throwing.",route:"combat",label:"Visit Snowball Alley"},
 {title:"The Snow Don and City Wars",text:"The Snow Don raid is a shared challenge. Check the boss health and your readiness before attacking. City Wars has its own city and siege screens; look at the map before joining.",route:"boss/battle",label:"View the raid"},
 {title:"Explore the Winter Underworld",text:"Open the city map and travel to an open location. Inspect illustrated objects or use the accessible object lists. New districts open throughout the seven days; mysteries and encounters have their own rules.",route:"activities/explore",label:"Explore the city"},
 {title:"Meet the neighbours",text:"Tap an NPC portrait or use the conversation buttons. Learn their topics to build familiarity, check their daily schedule, and look for favours or rumours. Follow the journal directions to investigate or return a favour.",route:"activities/explore",label:"Meet the residents"},
 {title:"Winter Arcade",text:"Choose a mini-game and learn its controls in practice when available. Official attempts and rewards follow the game's own limits. Practice is a safe way to learn without claiming official rewards.",route:"arcade",label:"Open the arcade"},
 {title:"Your personal winter story",text:"Review your casebook and collectible showcase. Visit the Event journey tab whenever you want a quick route to any activity. You can replay this guide whenever you need it.",route:"home/journey",label:"Open Event journey"}
]);
function normalizeWinterGuide(raw){
 const step=Number.isInteger(raw?.step)?Math.max(0,Math.min(WINTER_GUIDE.length-1,raw.step)):0;
 return {step,status:["active","skipped","completed"].includes(raw?.status)?raw.status:"active"};
}
function winterGuideTransition(raw,action){
 const g=normalizeWinterGuide(raw);
 if(action==="restart")return {step:0,status:"active"};
 if(action==="skip")return {...g,status:"skipped"};
 if(g.status!=="active")return g;
 if(action==="back")return {...g,step:Math.max(0,g.step-1)};
 if(action==="next")return g.step===WINTER_GUIDE.length-1?{...g,status:"completed"}:{...g,step:g.step+1};
 return g;
}
function winterGuideScope(){
 if(!S.session||!S.me?.registered||String(S.me.player_id)!==String(S.session.player_id)||!hasPlayIdentity(S.session,S.config))return null;
 return "snowfall-guide-v2914a:"+encodeURIComponent(String(S.config?.season||"default"))+":"+encodeURIComponent(String(S.session.player_id));
}
function winterGuideState(scope){
 if(!scope)return null;
 if(S.guideScope!==scope){S.guideScope=scope;try{S.guideState=normalizeWinterGuide(JSON.parse(localStorage.getItem(scope)||"null"))}catch{S.guideState=normalizeWinterGuide(null)}}
 return S.guideState;
}
function renderWinterGuide(raw,official=false){
 const g=normalizeWinterGuide(raw),step=WINTER_GUIDE[g.step];
 const guideText=official?({"home/overview":"Start with your daily routine: check your three assignments, enter the arena, attack the Snow Don and your city fortress, then choose eligible rivals. Each normal attack spends one snowball, even if it misses. Claim completed assignments and presents. Use investigations, encounters and arcade while waiting for regeneration.","home/assignments":"Claim each completed assignment for points and Snowflakes. One claimed assignment unlocks the daily present; all three unlock the bonus on Days 4–7. Check your supplies before attacking.","combat":"Enter the arena, choose an eligible rival and check the hit allowance. Friendly fire is disabled; shields, knockouts and daily limits may temporarily leave no targets. Try the Snow Don or siege if their daily budgets remain.","boss/battle":"Attack the shared Snow Don or your city fortress. Both have daily attempt and point limits; check the displayed attacks remaining before spending snowballs.",arcade:"Choose one of five competitive games. You have three starts per game per day; your best completed score counts."}[step.route]||step.text):step.text;
 const button=(action,label,disabled=false)=>"<button type='button' class='button button-outline' data-guide-action='"+action+"'"+(disabled?" disabled":"")+">"+label+"</button>";
 if(g.status!=="active")return "<div class='guide-intro'><h3>"+(g.status==="completed"?"Guide completed":"Guide skipped")+"</h3><p>You can explore freely. Replay the guide whenever you need a refresher.</p>"+button("restart","Restart guide")+"</div>";
 return "<div class='guide-intro'><p class='eyebrow'>OPTIONAL PLAYER GUIDE</p><h3 tabindex='-1' data-guide-heading>"+esc(step.title)+"</h3><p>Step "+(g.step+1)+" of "+WINTER_GUIDE.length+"</p><progress value='"+(g.step+1)+"' max='"+WINTER_GUIDE.length+"' aria-label='Guide step'></progress><p>"+esc(guideText)+"</p><button type='button' class='button button-gold' data-guide-action='visit'>"+esc(step.label)+"</button><p class='subtle'>Visiting a screen is optional. The guide never spends resources or awards points. Return to Headquarters → Player guide to continue.</p><div class='guide-controls'>"+button("back","Previous",g.step===0)+button("next",g.step===WINTER_GUIDE.length-1?"Finish guide":"Next step")+button("skip","Skip guide")+"</div></div>";
}
function showWinterGuide(){
 const root=el("winterGuide"),invite=el("winterGuideInvite");
 if(!root)return;
 const scope=winterGuideScope(),g=winterGuideState(scope);
 if(!scope){S.guideScope=null;S.guideState=null;root.innerHTML="";if(invite)invite.hidden=true;return}
 const markup=renderWinterGuide(g,!!S.config?.official_game);
 if(root.innerHTML!==markup)root.innerHTML=markup;
 if(invite)invite.hidden=g.status!=="active";
}
function handleWinterGuide(event){
 const b=event.target.closest("button[data-guide-action]"),scope=winterGuideScope();
 if(!b||b.disabled||!scope)return;
 const g=winterGuideState(scope),action=b.dataset.guideAction;
 if(action==="visit"&&g.status==="active"){section(WINTER_GUIDE[g.step].route);return}
 if(!["back","next","skip","restart"].includes(action))return;
 S.guideState=winterGuideTransition(g,action);
 try{localStorage.setItem(scope,JSON.stringify(S.guideState))}catch{}
 showWinterGuide();
 el("winterGuide")?.querySelector("[data-guide-heading],button[data-guide-action='restart']")?.focus({preventScroll:true});
}
// v2.9.14b — read-only daily activity dashboard from authenticated state.
function dailyTrackerModel(a){
 if(!a)return null;
 const adv=a.adventure,book=adv?.casebook||a.casebook;
 const live=a.phase==="live",day=Number.isInteger(a.day)&&a.day>=1&&a.day<=7?a.day:null;
 const quests=Array.isArray(a.quests)?a.quests:null;
 const assignments=quests?.map(q=>({name:q.name,progress:q.progress,target:q.target,status:q.claimed?"Claimed":Number.isFinite(q.progress)&&Number.isFinite(q.target)&&q.progress>=q.target?"Ready to claim":"In progress"}))??null;
 const gifts=[{name:"Daily present",status:a.daily_gift||"Unavailable"},{name:"Bonus present",status:a.bonus_gift||"Unavailable"}];
 const favours=Array.isArray(adv?.npcs?.quests)?adv.npcs.quests:null;
 const rumours=Array.isArray(adv?.npcs?.rumours)?adv.npcs.rumours:null;
 const pendingFavours=favours?.filter(q=>q.status==="active"||q.status==="ready")??null;
 const pendingRumours=rumours?.filter(r=>!r.found)??null;
 const caseStatus=a.case?.solved?"Solved":a.case?.locked?"No accusations remain":a.case?"Open":"Unavailable";
 const encounterStatus=a.encounter?.completed||adv?.encounter?.souvenir?"Completed":a.encounter?"Open":"Unavailable";
 const secretStatus=a.case?.secret?"Collected":a.case?.secret_ready?"Available":"Not yet available";
 return {day,live,phase:a.phase,assignments,gifts,claimable:live?(assignments?.filter(q=>q.status==="Ready to claim").length??0)+gifts.filter(g=>g.status==="Ready").length:0,
  points:a.daily_tracker?.points??null,pvp:a.daily_tracker?.pvp_points??null,
  reset:a.daily_tracker?.reset_at??null,serverTime:a.daily_tracker?.server_time??null,
  caseStatus,encounterStatus,secretStatus,clues:Array.isArray(a.case?.clues)?a.case.clues.filter(c=>c.found).length:null,
  pendingFavours,pendingRumours,collection:book?.progress?.collectibles??null};
}
function renderDailyTracker(a,fresh){
 if(!a||!fresh)return "<p class='subtle' role='status'>"+(a?"Syncing your daily activity tracker…":"Refresh Headquarters to load your daily activity tracker.")+"</p>";
 const m=dailyTrackerModel(a),phase={live:"Live",paused:"Paused",closed:"Closed",finalized:"Finalized",ready:"Awaiting start",registration:"Registration",not_open:"Not open"}[m.phase]||"Unavailable";
 const route=(r,label)=>"<button type='button' class='button button-outline' data-daily-route='"+esc(r)+"'>"+esc(label)+"</button>";
 const row=(label,status)=>"<div class='daily-tracker-row'><strong>"+esc(label)+"</strong><span>"+esc(status)+"</span></div>";
 const n=v=>v==null?"Unavailable":fmt(v);
 const reset=m.phase==="paused"?"Paused":m.live&&m.reset?"Checking reset…":"Not running";
 const assignments=m.assignments===null?"<p class='subtle'>Assignments unavailable.</p>":m.assignments.map(q=>row(q.name,n(q.progress)+" / "+n(q.target)+" · "+q.status)).join("")||"<p>No assignments for this day.</p>";
 const gifts=m.gifts.map(g=>row(g.name,g.status)).join("");
 const favours=m.pendingFavours===null?"<p class='subtle'>Favour status unavailable.</p>":m.pendingFavours.map(q=>row(q.title,q.status==="ready"?"Return to "+q.giver+" · "+q.return_location:q.task+" · "+q.destination)).join("")||"<p>No outstanding accepted favours.</p>";
 const rumours=m.pendingRumours===null?"<p class='subtle'>Rumour status unavailable.</p>":m.pendingRumours.map(r=>row(r.title,"Investigate at "+r.location)).join("")||"<p>No outstanding heard rumours.</p>";
 return "<div class='daily-tracker-heading'><p class='eyebrow'>YOUR EVENT DAY</p><h3>Daily activity tracker</h3><p>"+(m.day?"Day "+m.day+" of 7 · ":"")+esc(phase)+"</p><div class='daily-tracker-metrics'>"+row("Today's official points",n(m.points))+row("Today's PvP points",n(m.pvp))+row("Claimable now",m.live?String(m.claimable):"Event not live")+"<div class='daily-tracker-row'><strong>Next daily reset / event end</strong><span id='dailyTrackerReset'>"+esc(reset)+"</span></div></div></div>"+
 "<section class='daily-tracker-group'><h4>Daily assignments & presents</h4>"+assignments+gifts+route("home/assignments","Open assignments")+"</section>"+
 "<section class='daily-tracker-group'><h4>Shared daily activities</h4>"+row("Christmas mystery",m.caseStatus+(m.clues!==null?" · "+m.clues+" clues found":""))+route("activities/mysteries","View mystery")+row("Winter encounter",m.encounterStatus)+route("activities/encounters","View encounter")+row("Secret encounter",m.secretStatus)+route("activities/secrets","View secret encounter")+"</section>"+
 "<section class='daily-tracker-group'><h4>Combat & raid readiness</h4>"+row("Snowball Alley","Check eligible rivals and resources")+route("combat","Open alley")+row("Snow Don","Check current raid and cooldown")+route("boss/battle","Open raid")+route("cities/siege","Open City Wars")+"</section>"+
 "<section class='daily-tracker-group'><h4>Optional exploration · season progress</h4><p class='subtle'>These NPC stories and favours are not official scoring tasks and do not reset each day.</p>"+favours+rumours+(m.collection?row("Collectibles",m.collection.done+" / "+m.collection.total+" earned"):"")+route("activities/explore","Continue exploration")+route("activities/casebook","View casebook")+"</section>";
}
function showWinterHustle(){
 const panel=el("winterHustlePanel");if(!panel)return;
 const h=S.session&&S.me?.registered&&String(S.me.player_id)===String(S.session.player_id)?S.me.winter_hustle:null;
 panel.hidden=!h||S.me.phase!=="live";if(panel.hidden)return;
 const duration=seconds=>Math.floor(seconds/60)+"m "+String(seconds%60).padStart(2,"0")+"s";
 txt("winterHustleStatus",h.active?"Regeneration: "+duration(h.interval_seconds)+" · "+duration(h.reduction_seconds)+" / 5m daily reduction earned.":"Unlocks automatically on Day 2 · 26 December, 00:00 GMT.");
 const meter=el("winterHustleMeter");if(meter)meter.value=h.reduction_seconds||0;
}
function showDailyTracker(a){
 showWinterHustle();
 const root=el("dailyTracker");if(!root)return;
 const owns=!!S.session&&!!S.me?.registered&&!!a&&String(a.player_id)===String(S.session.player_id)&&String(S.me.player_id)===String(S.session.player_id);
 const markup=renderDailyTracker(owns?a:null,!!S.privateFresh&&!S.privatePending);
 if(root.dataset.markup!==markup){root.innerHTML=markup;root.dataset.markup=markup}
 updateDailyTrackerClock();
}
function updateDailyTrackerClock(){
 const node=el("dailyTrackerReset"),a=S.activities;
 if(!node)return;
 if(!S.session||String(a?.player_id)!==String(S.session.player_id)||!S.privateFresh||S.privatePending){node.textContent="Syncing";return}
 if(a.phase==="paused"){node.textContent="Paused";return}
 if(a.phase!=="live"){node.textContent="Not running";return}
 node.textContent=hqTimer(a.daily_tracker?.reset_at,a.phase,Date.now()+(Number.isFinite(S.hqClock)?S.hqClock:0));
}
// v2.9.14c — display-only cabinet, no new title or reward authority.
function milestoneCabinet(book,trophies){
 const personal=book?.milestones;
 const official=Array.isArray(trophies)?trophies.filter(t=>MEDALS.includes(t.key)).map(t=>({...t,label:t.badge,category:["first_flurry","deadeye","rival_hunter","critical_ace","knockout_artist","don_destroyer","boss_regular","fort_breaker"].includes(t.key)?"Combat & city wars":"Event trophies",official:true})):null;
 const items=[...(official||[]),...(Array.isArray(personal?.items)?personal.items:[])];
 return {items,officialAvailable:official!==null,personalAvailable:!!personal,hidden:personal?.hidden_remaining??0,earned:items.filter(t=>t.unlocked===true).length,total:(official?.length??0)+(personal?.total??0)};
}
function renderMilestoneCabinet(model,category="all",status="all"){
 if(!model)return "<p class='subtle' role='status'>Refresh Headquarters to load your personal milestones.</p>";
 const groups=[...new Set(model.items.map(t=>t.category))];
 const filtered=model.items.filter(t=>(category==="all"||t.category===category)&&(status==="all"||(status==="earned"?t.unlocked===true:t.unlocked!==true)));
 const row=t=>{
  const rarity=RARITIES.includes(t.rarity)?t.rarity:"Common",earned=t.unlocked===true,target=Math.max(1,Number(t.target)||1),progress=Math.min(target,Math.max(0,Number(t.progress)||0));
  return "<article class='milestone-card "+(earned?"earned":"locked")+"' data-rarity='"+esc(rarity)+"'>"+(t.official?"<img loading='lazy' alt='' src='/art/v290/trophies/medals/"+esc(t.key)+".png'>":"<span class='milestone-emblem' aria-hidden='true'>"+(earned?"✦":"◇")+"</span>")+"<div><h5>"+esc(t.label)+"</h5><p class='subtle'>"+esc(rarity)+" · "+(earned?"Earned":"In progress")+"</p><p>"+esc(t.description)+"</p><progress value='"+progress+"' max='"+target+"' aria-label='"+esc(t.label)+" progress'></progress><small>"+progress+" / "+target+"</small></div></article>";
 };
 return "<p class='eyebrow'>YOUR WINTER LEGACY</p><h3>Achievements &amp; personal milestones</h3><p>"+model.earned+" / "+model.total+" earned from available records</p>"+(!model.officialAvailable||!model.personalAvailable?"<p class='subtle'>Some records are unavailable. Refresh to retry.</p>":"")+"<p>Existing trophies retain their titles. Personal milestones are honorary, with no points, prizes or equipment rewards.</p><div class='milestone-filters'><label>Category<select data-milestone-filter='category'><option value='all'>All categories</option>"+groups.map(g=>"<option value='"+esc(g)+"'"+(g===category?" selected":"")+">"+esc(g)+"</option>").join("")+"</select></label><label>Status<select data-milestone-filter='status'>"+[["all","All"],["earned","Earned"],["locked","In progress"]].map(([v,l])=>"<option value='"+v+"'"+(v===status?" selected":"")+">"+l+"</option>").join("")+"</select></label></div>"+groups.filter(g=>filtered.some(t=>t.category===g)).map(g=>"<section class='milestone-group'><h4>"+esc(g)+"</h4><div class='milestone-grid'>"+filtered.filter(t=>t.category===g).map(row).join("")+"</div></section>").join("")+(!filtered.length?"<p>No matching milestones.</p>":"")+(model.hidden?"<p class='subtle'>"+model.hidden+" hidden achievements remain undiscovered.</p>":"");
}
function milestoneUnlocks(previous,model){
 const current=model.items.filter(t=>t.unlocked===true).map(t=>(t.official?"trophy:":"personal:")+t.key);
 const added=previous===null?[]:model.items.filter(t=>t.unlocked===true&&!previous.includes((t.official?"trophy:":"personal:")+t.key));
 return {current,added};
}
function showMilestones(a){
 const root=el("personalMilestones");if(!root)return;
 const owns=!!S.session&&!!S.me?.registered&&String(S.me.player_id)===String(S.session.player_id)&&String(a?.player_id)===String(S.session.player_id);
 const fresh=owns&&S.privateFresh&&!S.privatePending;
 const scope=owns?String(S.session.player_id)+"|"+String(a.adventure?.epoch??"archive"):null;
 if(S.milestoneScope!==scope){S.milestoneScope=scope;S.milestoneSeen=null;S.milestoneCategory="all";S.milestoneStatus="all"}
 const model=fresh?milestoneCabinet(a.adventure?.casebook||a.casebook,S.hq?.registered&&S.hq.day===a.day&&S.hq.phase===a.phase?S.hq.trophies:null):null;
 if(model&&model.officialAvailable&&model.personalAvailable){
  const delta=milestoneUnlocks(S.milestoneSeen??null,model);
  // Never re-notify on ordinary polling, day rewinds, or first load.
  S.milestoneSeen=[...new Set([...(S.milestoneSeen||[]),...delta.current])];
  if(delta.added.length)notice("Milestone earned: "+delta.added[0].label+(delta.added.length>1?" + "+(delta.added.length-1)+" more":""),"success");
 }
 const category=S.milestoneCategory||"all",status=S.milestoneStatus||"all";
 const markup=renderMilestoneCabinet(model,model?.items.some(t=>t.category===category)?category:"all",status);
 if(root.dataset.markup!==markup){root.innerHTML=markup;root.dataset.markup=markup}
}
// v2.9.14d — optional illustrated daily editions, no automatic gameplay actions.
const DAILY_CHRONICLE=Object.freeze([
 ["A City Awakes","Fresh snow settles over the streets. A mysterious dispatch awaits, and the market and hotel open their doors.","The first lanterns burn low. The city's first stories are already taking shape.","market","hotel"],
 ["The Midnight Express","The railway welcomes winter travellers. New faces and festive errands bring the city to life.","The last whistle echoes across the snow as travellers settle in for the night.","station","station"],
 ["The Frost Beneath","The ice house opens. Beyond its frozen doors, another chapter of the winter story begins.","Frost gathers on the windows. The workers put away their tools and the city rests.","ice_house","ice_house"],
 ["Letters Across the Snow","Seasonal greetings fill the post office. Neighbours carry news and little kindnesses from door to door.","The last letters are sorted. Warm wishes travel out into the winter night.","post_office","post_office"],
 ["A City in Print","The presses turn at the Snowfall Wire. The city has a fresh edition and more stories to tell.","The presses fall quiet, leaving tomorrow's headlines to the imagination.","press_room","press_room"],
 ["Signals in the Night","The telegraph office comes alive with distant greetings. Winter's final chapter draws closer.","The last messages cross the wires as the city prepares for its celebration.","telegraph","telegraph"],
 ["Christmas in the Underworld","The square opens for a festive celebration. Take one last walk through the city and finish your winter story.","The lanterns glow in the square one final time. Thank you for being part of Operation Snowfall.","square","square"]
]);
function chronicleModel(a){
 if(!a)return null;
 const book=a.adventure?.casebook||a.casebook;
 const days=(Array.isArray(book?.chronicle)?book.chronicle:[]).filter(r=>Number.isInteger(r.day)&&r.day>=1&&r.day<=7);
 const day=Number.isInteger(a.day)&&a.day>=1&&a.day<=7?a.day:null;
 const ended=["closed","finalized"].includes(a.phase);
 const latest=days.reduce((n,r)=>Math.max(n,r.day),0);
 const through=ended?latest:day??0;
 return {day,ended,phase:a.phase,days:days.filter(r=>r.day<=through),through,epoch:a.adventure?.epoch??"archive"};
}
function chronicleEdition(m,day,kind){
 if(!m||!Number.isInteger(day)||day<1||day>m.through||!["opening","closing"].includes(kind))return null;
 if(kind==="closing"&&!m.ended&&day>=m.through)return null;
 const r=m.days.find(x=>x.day===day);
 if(!r)return null;
 const spec=DAILY_CHRONICLE[day-1];
 return {day,kind,title:spec[0],text:spec[kind==="opening"?1:2],scene:spec[kind==="opening"?3:4],recap:kind==="closing"?r:null,final:kind==="closing"&&day===7&&m.ended};
}
function chronicleDefault(m){
 if(!m||!m.through)return null;
 return chronicleEdition(m,m.through,m.ended?"closing":"opening");
}
// v2.9.14d1 — only fourteen exact edition artwork paths on the approved R2 origin.
function chronicleArt(day,kind){
 if(!Number.isInteger(day)||day<1||day>7||!["opening","closing"].includes(kind))return "";
 return "https://pub-4a64d40ff594486598346c74ef331a0f.r2.dev/chronicle/v2914d1/"+kind+"/day_"+day+".webp";
}
function chronicleArtError(img){
 const fallback=adventureArtUrl(img.dataset.chronicleFallback);
 delete img.dataset.chronicleFallback;
 if(fallback&&img.getAttribute("src")!==fallback){img.src=fallback;return}
 img.hidden=true;
}
function renderChronicle(m,day,kind){
 if(!m||!m.through)return "<p class='subtle'>The first edition will open at event kickoff.</p>";
 const e=chronicleEdition(m,day,kind)||chronicleDefault(m);
 if(!e)return "<p class='subtle'>Daily editions unavailable. Refresh Headquarters.</p>";
 const opts=m.days.flatMap(r=>["opening","closing"].map(k=>chronicleEdition(m,r.day,k)).filter(Boolean)).map(x=>"<option value='"+x.day+":"+x.kind+"'"+(x.day===e.day&&x.kind===e.kind?" selected":"")+">Day "+x.day+" · "+(x.kind==="opening"?"Opening":"Closing")+"</option>").join("");
 const fallback=adventureArtUrl("/static/adventure-art/scenes/scene_"+e.scene+".webp");
 const art=chronicleArt(e.day,e.kind)||fallback;
 const recap=e.recap;
 const metrics=recap?[["Official points",recap.points],["Assignments claimed",recap.assignments],["Presents opened",recap.presents],["Mystery",recap.mystery_solved?"Solved":recap.clues+" clues found"],["Winter encounter",recap.encounter_completed?"Completed":"Not completed"],["Secret encounter",recap.secret_completed?"Discovered":"Not discovered"],["Favours completed",recap.favours],["Stories discovered",recap.stories],["Dated keepsakes earned",recap.dated_keepsakes]]:[];
 return "<div class='chronicle-edition'><label>Daily edition<select data-chronicle-edition>"+opts+"</select></label><div class='chronicle-hero'><img src='"+esc(art)+"' alt='' width='1440' height='810' loading='lazy' decoding='async' data-chronicle-art data-chronicle-fallback='"+esc(fallback)+"'><div class='chronicle-copy'><p class='eyebrow'>DAY "+e.day+" / 7 · "+(e.kind==="opening"?"MORNING EDITION":"EVENING EDITION")+"</p><h3>"+esc(e.title)+"</h3><p>"+esc(e.text)+"</p></div></div>"+(recap?"<h4>Your day in review</h4><div class='chronicle-metrics'>"+metrics.map(([k,v])=>"<div><small>"+esc(k)+"</small><strong>"+esc(v)+"</strong></div>").join("")+"</div><p class='subtle'>Recaps reflect canonical records at refresh. Undated discoveries and season-wide trophies are not attributed to a specific day.</p>":"<p class='subtle'>Explore the city at your own pace. Daily editions do not grant rewards or start actions.</p>")+(e.final?"<p class='chronicle-finale'>Merry Christmas from the Winter Underworld. Review your final casebook and personal milestones.</p>":"")+"<div class='chronicle-actions'><button type='button' class='button button-gold' data-chronicle-route='"+(e.kind==="opening"?"home/daily":"activities/casebook")+"'>"+(e.kind==="opening"?"Continue to daily tracker":"Review casebook")+"</button><button type='button' class='button button-outline' data-chronicle-route='wire'>Read Snowfall Wire</button><button type='button' class='button button-outline' data-chronicle-route='home/overview'>Skip / return to Headquarters</button></div></div>";
}
function showChronicle(a){
 const root=el("winterChronicle"),invite=el("chronicleInvite");if(!root)return;
 const owns=!!S.session&&!!S.me?.registered&&String(S.me.player_id)===String(S.session.player_id)&&String(a?.player_id)===String(S.session.player_id);
 const fresh=owns&&S.privateFresh&&!S.privatePending;
 const m=fresh?chronicleModel(a):null;
 const scope=owns?String(S.session.player_id)+"|"+String(a.adventure?.epoch??"archive"):null;
 if(S.chronicleScope!==scope){S.chronicleScope=scope;S.chronicleSelection=null}
 const selection=S.chronicleSelection;
 const e=chronicleDefault(m);
 const markup=fresh?renderChronicle(m,selection?.day,selection?.kind):"<p class='subtle' role='status'>"+(owns?"Syncing daily editions…":"Refresh Headquarters to load daily editions.")+"</p>";
 if(root.dataset.markup!==markup){
  root.innerHTML=markup;root.dataset.markup=markup;
  const art=root.querySelector?.("[data-chronicle-art]");if(art){art.onerror=()=>chronicleArtError(art);if(art.complete&&art.naturalWidth===0)chronicleArtError(art)}
 }
 if(invite){invite.hidden=!e;const label=invite.querySelector?.("[data-chronicle-label]");if(label)label.textContent=e?"Day "+e.day+" · "+e.title:""}
}
function showActivities(){
 const root=el("activitiesContent"),hq=el("hqActivityActions");if(!root||!hq)return;
 const a=S.session&&S.me?.registered&&String(S.activities?.player_id)===String(S.session.player_id)?S.activities:null;
 showWinterJourney(a);
 showDailyTracker(a);
 showMilestones(a);
 showChronicle(a);
 const locked=!!(S.busy||S.privatePending||!S.privateFresh||a?.phase!=="live"||!hasPlayIdentity(S.session,S.config));
 if(S.config?.official_game){el("arcadeClassic").hidden=false;el("arcadeLobby").hidden=true;el("arcadeRun").hidden=true;el("arcadeStamps").closest?.(".arcade-passport")?.setAttribute("hidden","");}
 txt("activitiesStatus",!S.session?"Sign in to open your dossier.":!S.me?.registered?"Register at Headquarters first.":!a?"Refresh to load today's activities.":("Day "+(a.day??"—")+" / 7 · "+String(a.phase).toUpperCase()+(S.config?.official_game?" · Official event":" · Shared with Discord")));
 const adventureRoot=el("adventureContent");
 const owner=a?String(a.player_id):"";
 if(adventureRoot&&adventureRoot.dataset.adventureOwner!==owner){
  stopAdventureAmbient();clearAdventureDiscovery();
  delete adventureRoot.dataset.assist;delete adventureRoot.dataset.renderKey;
  adventureRoot.dataset.adventureOwner=owner;
 }
 showAdventure(a?.adventure||null,locked,!!S.config?.official_game);
 showCasebook(a?.adventure?.casebook||a?.casebook||null,a?.player_id||null);
 if(!a){root.innerHTML="";hq.innerHTML="<section data-workspace=\'assignments inventory profile\'><p class=\'play-action-status\' role=\'status\'>"+(S.privatePending?"Loading your headquarters…":"Refresh Headquarters to load your assignments and inventory.")+"</p></section>";const home=el("page-home");if(home?.dataset.workspace)applySnowfallWorkspace("home",home.dataset.workspace);stopAdventureAmbient();clearAdventureDiscovery();return}
 const list=Array.isArray(a.quests)?a.quests:[];
 const quests=list.map(q=>"<div class='activity-line'><div><strong>"+esc(q.name)+"</strong><p>"+fmt(q.progress)+" / "+fmt(q.target)+(q.claimed?" · Claimed":"")+"</p></div>"+activityButton("quest",q.key,q.claimed?"Claimed":"Claim reward",locked||q.claimed||Number(q.progress)<Number(q.target))+"</div>").join("");
 const bonusName=a.bonus_gift_name||"Bonus present";
 const giftHelp=bonusName==="Bonus present"?"":(a.day<4?"<p>Bonus presents begin on Day 4. Claim all three daily assignments on Days 4–7 to unlock your extra present.</p>":a.day===4?"<p>Deluxe gifts include rare wardrobe items and extra supplies, with a chance of a Golden Snowball. Claim all three assignments to unlock.</p>":"<p>Claim all three daily assignments to unlock an unowned cosmetic. No combat items or points.</p>");
 const goldenHelp=S.config?.official_game&&a.day===7?"<p>Finale special: daily presents have a 10% Golden Snowball chance for players who have not already received one and have none in inventory.</p>":"";
 const gifts="<p>Daily present: "+esc(a.daily_gift)+" · "+esc(bonusName)+": "+esc(a.bonus_gift)+"</p>"+goldenHelp+giftHelp+"<div class='activity-actions'>"+activityButton("gift","daily","Open daily present",locked||a.daily_gift!=="Ready")+activityButton("gift","bonus","Open "+bonusName,locked||a.bonus_gift!=="Ready")+"</div>";
 const inv=a.inventory||{};
 const items=["cocoa","fort","mittens","bomb","golden"].map(k=>{
  const n=Number(inv.quantities?.[k]||0),used=Number(inv.uses_today?.[k]||0),cap=Number(a.use_caps?.[k]||0);
  return "<div class='activity-line'><div><strong>"+esc(a.item_names?.[k]||k)+" × "+fmt(n)+"</strong><p>"+(k==="golden"?"Use through Snowball Alley":used+" / "+cap+" used today")+"</p></div>"+(k==="golden"?"":activityButton("use",k,"Use",locked||n<1||used>=cap))+"</div>";
 }).join("");
 const guard="<p>Guard: "+(inv.guard_active?"Active":"Inactive")+" · Armour: "+fmt(inv.armour_hp)+" · Mittens: "+(inv.mittens_armed?"Armed":"Not armed")+" · Bomb: "+(inv.bomb_armed?"Armed":"Not armed")+"</p>"+activityButton("guard",inv.guard_active?"off":"on",inv.guard_active?"Lower guard":"Activate guard",locked);
 const titles="<p>Equipped: "+esc(a.equipped_title)+"</p><div class='activity-actions'>"+activityButton("title","none","Default title",S.busy||S.privatePending||!S.privateFresh||!hasPlayIdentity(S.session,S.config))+(a.titles||[]).map(t=>activityButton("title",t.key,t.label,S.busy||S.privatePending||!S.privateFresh||!hasPlayIdentity(S.session,S.config)||t.label===a.equipped_title)).join("")+"</div>";
 const c=a.case,e=a.encounter;
 let caseBody="<p>Today's case is not open.</p>";
 if(c){
  const clues=(c.clues||[]).map(x=>"<div class='activity-line'><div><strong>"+esc(x.label)+"</strong><p>"+esc(x.found?x.text:"Evidence not yet examined")+"</p></div>"+activityButton("clue",x.key,x.found?"Found":"Investigate",locked||x.found)+"</div>").join("");
  const count=(c.clues||[]).filter(x=>x.found).length;
  caseBody="<p>"+esc(c.scene)+"</p>"+clues+"<p>"+(c.solved?"Case closed":c.locked?"No accusations remain":fmt(c.guesses)+" / "+fmt(c.max_guesses)+" accusations used · Find two clues first")+"</p>"+(c.conclusion?"<p>"+esc(c.conclusion)+"</p>":"")+"<div class='activity-actions'>"+(c.suspects||[]).map(x=>activityButton("accuse",x.key,x.label,locked||count<2||c.solved||c.locked)).join("")+"</div>";
 }
 if(c&&a.adventure?.investigation){
  const f=a.adventure.investigation;
  caseBody="<p>"+esc(c.scene)+"</p><p>"+(c.solved?"Case solved":c.locked?"No accusations remain":"Visit "+esc((a.adventure.city?.locations||[]).find(l=>l.key===f.location)?.title||"today's marked location")+" in the city atlas to investigate.")+"</p>"+(c.conclusion?"<p>"+esc(c.conclusion)+"</p>":"")+(S.config?.official_game?"<p class='subtle'>Your clues and accusations are saved to your event character.</p>":"<p class='subtle'>Clues and accusation attempts are shared with Discord.</p>");
 }
 const dayArt=Number.isInteger(a.day)&&a.day>=1&&a.day<=7?"/art/v290/mysteries/day_"+a.day+".webp":"/art/v290/mysteries/classified_dossier.webp";
 let encounter=e?"<p>"+esc(e.scene)+"</p>"+(e.completed?"<p>Collected: "+esc(e.completed.souvenir)+"</p>":"<div class='activity-actions'>"+(e.choices||[]).map(x=>activityButton("encounter",x.key,x.label,locked)).join("")+"</div>"):"<p>Available once the event opens.</p>";
 if(e&&a.adventure?.encounter){
  const f=a.adventure.encounter;
  encounter="<p>"+esc(e.scene)+"</p>"+(f.souvenir?"<p>Collected: "+esc(f.souvenir)+"</p>":"<p>Visit "+esc((a.adventure.city?.locations||[]).find(l=>l.key===f.location)?.title||"today’s marked location")+" to begin the side adventure.</p>")+(S.config?.official_game?"<p class='subtle'>One souvenir per event day.</p>":"<p class='subtle'>One shared daily souvenir with Discord.</p>");
 }
 const secret=c?.secret?"<p>"+esc(c.secret.scene)+"</p><p>Collected: "+esc(c.secret.souvenir)+"</p>":c?.secret_ready?"<p>"+esc(c.secret_title)+" · "+esc(c.secret_scene)+"</p><div class='activity-actions'>"+(c.secret_choices||[]).map(x=>activityButton("secret",x.key,x.label,locked)).join("")+"</div>":"<p>Find two clues and earn daily points or complete today's surprise encounter.</p>";
 const history=(a.history||[]).map(x=>"<div class='activity-line'><div><strong>Day "+fmt(x.day)+" · "+esc(x.title)+"</strong><p>"+fmt(x.clues)+" / 3 clues · "+(x.solved?"Solved":"Unsolved")+(x.secret?" · "+esc(x.secret):"")+"</p></div></div>").join("")||"<p>No case history yet.</p>";
 hq.innerHTML="<section data-workspace='assignments'>"+activityCard("Daily assignments & presents",quests+gifts)+"</section><section data-workspace='inventory'>"+activityCard("Inventory & protection",items+guard)+"</section><section data-workspace='profile'>"+activityCard("Earned titles",titles)+"</section>";
 const explore="<div class='activity-actions'><button type='button' class='button button-gold' data-workspace-go='activities/explore'>Explore the Winter Underworld</button></div>";
 root.innerHTML="<section data-workspace='mysteries'>"+activityCard(c?.title||"Christmas mysteries",caseBody+explore,dayArt)+"</section><section data-workspace='encounters'>"+activityCard(e?.title||"Surprise encounter",encounter+explore)+"</section><section data-workspace='secrets'>"+activityCard("Secret encounter",secret+explore,"/art/v290/mysteries/secret_encounter.webp")+"<p class='subtle'>Treasure trails and secret rooms are available through exploration and your casebook.</p><button type='button' class='button button-outline' data-workspace-go='activities/casebook'>Review trails in casebook</button></section>"+(!a.casebook&&!a.adventure?.casebook?"<section data-workspace='casebook'>"+activityCard("Casebook",history,"/art/v290/mysteries/classified_dossier.webp")+"</section>":"");
 for(const page of ["home","activities"]){const panel=el("page-"+page);if(panel?.dataset.workspace)applySnowfallWorkspace(page,panel.dataset.workspace);}

}
// Audio is opt-in and generated locally: quiet filtered wind, no network assets.
function stopAdventureAmbient(){
 S.adventureAudioGeneration=(S.adventureAudioGeneration||0)+1;S.adventureAudioPending=false;
 const ambient=S.adventureAmbient;S.adventureAmbient=null;
 if(ambient){try{ambient.source.stop();void ambient.context.close().catch(()=>{})}catch{}}
 const b=el("adventureContent")?.querySelector("[data-adventure-audio]");
 if(b){b.setAttribute("aria-pressed","false");b.textContent="Ambient sound off";}
}
async function toggleAdventureAmbient(){
 if(S.adventureAmbient||S.adventureAudioPending){stopAdventureAmbient();return;}
 if(!S.session||!S.activities?.adventure||document.hidden||!el("page-activities")?.classList.contains("active"))return;
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio){notice("Ambient audio is unavailable on this browser.","error");return;}
 const owner=String(S.session.player_id),generation=S.adventureAudioGeneration=(S.adventureAudioGeneration||0)+1;let context;
 S.adventureAudioPending=true;
 try{
  context=new Audio();
  await context.resume();
  if(generation!==S.adventureAudioGeneration||!S.session||String(S.session.player_id)!==owner||document.hidden||!el("page-activities")?.classList.contains("active")||S.adventureAmbient){await context.close();return;}
  const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate),samples=buffer.getChannelData(0);
  let previous=0;for(let i=0;i<samples.length;i++){previous=(previous+.035*(Math.random()*2-1))/1.035;samples[i]=previous*2;}
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
  source.buffer=buffer;source.loop=true;filter.type="lowpass";filter.frequency.value=420;gain.gain.value=.09;
  source.connect(filter);filter.connect(gain);gain.connect(context.destination);source.start();
  S.adventureAmbient={context,source};const b=el("adventureContent")?.querySelector("[data-adventure-audio]");
  if(b){b.setAttribute("aria-pressed","true");b.textContent="Ambient sound on";}
 }catch{if(context)try{await context.close()}catch{}if(generation===S.adventureAudioGeneration)notice("Ambient audio could not start.","error");}finally{if(generation===S.adventureAudioGeneration)S.adventureAudioPending=false;}
}
function showAdventureDiscovery(item){
 const n=el("adventureDiscovery");if(!n)return;
 n.innerHTML=adventureDiscoveryMarkup(item);n.hidden=false;
}
function clearAdventureDiscovery(){
 const n=el("adventureDiscovery");if(n){n.hidden=true;n.innerHTML="";}
}
function bindActivities(){
 const root=el("activitiesContent"),refreshButton=el("activitiesRefresh");
 if(!root||!refreshButton)return;
 el("adventureContent")?.addEventListener("error",adventureArtError,true);
 el("adventureDiscovery")?.addEventListener("error",adventureArtError,true);
 el("adventureDiscovery")?.addEventListener("click",event=>{if(event.target.closest("[data-adventure-dismiss]")){clearAdventureDiscovery();el("adventureContent")?.querySelector(".adventure-context")?.focus({preventScroll:true})}});
 document.addEventListener("visibilitychange",()=>{if(document.hidden){stopAdventureAmbient();clearCombatEffects()}});
 window.addEventListener("pagehide",stopAdventureAmbient);
 el("casebookContent")?.addEventListener("error",adventureArtError,true);
 refreshButton.onclick=()=>{if(registered()&&!S.busy&&!S.privatePending)void loadPrivate().catch(e=>notice(e.message,"error"))};
 el("adventureContent")?.addEventListener("click",event=>{
  const panel=el("adventureContent");
  if(event.target.closest("[data-adventure-assist]")){
   const on=panel.dataset.assist!=="on";panel.dataset.assist=on?"on":"off";
   panel.querySelector("[data-adventure-assist]").setAttribute("aria-pressed",String(on));
   panel.querySelectorAll(".environment-accessible,.mystery-accessible").forEach(d=>d.open=on);
   return;
  }
  if(event.target.closest("[data-adventure-audio]")){void toggleAdventureAmbient();return;}
  const b=event.target.closest("button[data-adventure]");
  const a=S.activities?.adventure;
  if(!b||b.disabled||!a||!S.session||String(S.activities.player_id)!==String(S.session.player_id)||S.busy||S.privatePending||!registered())return;
  const body={day:a.day,epoch:a.epoch,revision:a.revision,action:b.dataset.adventure,target:b.dataset.target};
  if(body.action==="case_accuse"&&!window.confirm(b.textContent.replace(/^Accuse /,"Accuse ")+"? A valid accusation uses one of your limited shared attempts."))return;
  const keyboard=event.detail===0,owner=String(S.session.player_id);
  void (async()=>{
   const pending=act(async()=>{
    const result=await post("/v1/game/adventure/action",body,true,true);
    if(S.activities?.adventure?.epoch===body.epoch&&String(S.activities.player_id)===owner&&String(S.session?.player_id)===owner){
     const discovery=adventureDiscovery(a,result);
     S.activities.adventure=result;showAdventure(result,true,!!S.config?.official_game);showCasebook(result.casebook||null,S.activities.player_id);
     if(discovery)showAdventureDiscovery(discovery);
    }
   });
   showAdventure(a,true,!!S.config?.official_game);
   await pending;
   if(keyboard&&String(S.session?.player_id)===owner&&el("page-activities")?.classList.contains("active")){
    const panel=el("adventureContent");const destination=panel?.querySelector(".adventure-message")||panel?.querySelector(".adventure-context");destination?.focus({preventScroll:true});
   }
  })();
 });
 for(const surface of [root,el("hqActivityActions")])surface?.addEventListener("click",event=>{
  const go=event.target.closest("[data-workspace-go]");if(go){section(go.dataset.workspaceGo);return;}
  const b=event.target.closest("button[data-activity]");
  if(!b||!surface.contains(b)||b.disabled||!registered()||S.busy||S.privatePending||!S.privateFresh||!hasPlayIdentity(S.session,S.config))return;
  const body={action:b.dataset.activity,item:b.dataset.item,day:S.activities?.day??null};
  if(!S.activities||String(S.activities.player_id)!==String(S.session.player_id))return;
  if(body.action==="accuse"&&!window.confirm("Accuse "+b.textContent+"? This uses one of today's limited guesses."))return;
  const owner=String(S.session.player_id);
  act(async()=>{
   const result=await post("/v1/game/activities/action",body,true,true);
   if(String(S.session?.player_id)!==owner||String(S.activities?.player_id)!==owner)return;
   const n=surface===root?el("activitiesResult"):el("hqActivityResult");if(n){n.textContent=result.message||"Activity recorded.";n.classList.remove("hidden");}
   notice(result.message||"Activity recorded.","success");
  });
  showActivities();
 });
}

/* v2.9.10 — adventure rendering, no client-owned state or hidden solutions. */
function adventureButton(action,target,label,disabled,extra=""){
 return "<button type='button' class='button button-outline "+extra+"' data-adventure='"+esc(action)+"' data-target='"+esc(target)+"'"+(disabled?" disabled":"")+">"+esc(label)+"</button>";
}
// Shared artwork boundary: only local packaged image paths.
function adventureArtUrl(path){
 if(typeof path==="string"&&/^https:\/\/pub-4a64d40ff594486598346c74ef331a0f\.r2\.dev\/quests\/v2913c1\/(?:(?:collectibles|objects|outcomes)\/(?:market_trader|florist|concierge|bellhop|porter|street_vendor|bartender|parade_clerk|photographer|operator|caroler|volunteer)|interface\/(?:journal_cover|journal_pages|available|turn_in|completed|showcase))\.webp$/.test(path))return path;
 return typeof path==="string"&&/^\/(?:static\/adventure-(?:office|alley)\.svg|static\/snowfall-city-wallpaper\.webp|art\/v290\/mysteries\/(?:day_[1-7]|classified_dossier|secret_encounter)\.webp|static\/adventure-art\/(?:scenes|maps|mysteries|encounters|portraits|objects|collectibles|puzzles|interface|layers|banners)\/[a-z0-9][a-z0-9_-]*\.(?:png|webp|svg))$/.test(path)?path:"";
}
function adventureGraphic(path,kind="object"){
 const url=adventureArtUrl(path);
 return url?"<img class='adventure-graphic graphic-"+esc(kind)+"' src='"+esc(url)+"' alt='' loading='lazy' decoding='async' draggable='false' data-art-optional='1'>":"";
}
function adventureScene(visual,fallback,label,hotspots){
 const safeFallback=adventureArtUrl(visual?.fallback)||adventureArtUrl(fallback)||"/static/adventure-office.svg";
 const art=adventureArtUrl(visual?.background)||safeFallback;
 const layers=(visual?.layers||[]).slice(0,8).map(layer=>adventureGraphic(layer.src,"layer")).join("");
 return "<div class='adventure-scene'><div class='adventure-canvas"+(visual?.closeup?" adventure-closeup":"")+"'><img class='adventure-background' src='"+esc(art)+"' data-art-fallback='"+esc(safeFallback)+"' alt='"+esc(label)+"' decoding='async' draggable='false'>"+layers+"<div class='adventure-hit-layer'>"+hotspots+"</div></div></div>";
}
function adventureArtError(event){
 const img=event.target;
 if(!img||img.tagName!=="IMG")return;
 if(img.dataset.artFallback){
  const fallback=adventureArtUrl(img.dataset.artFallback);
  delete img.dataset.artFallback;
  if(fallback&&img.getAttribute("src")!==fallback){
   const canvas=img.closest(".adventure-canvas");
   canvas?.querySelectorAll(".graphic-layer").forEach(layer=>layer.hidden=true);
   canvas?.querySelector?.(".npc-scene-markers")?.setAttribute("hidden","");
   const regions=canvas?.querySelector?.(".mystery-regions, .environment-regions");
   if(regions){
    regions.setAttribute("hidden","");
    const parent=canvas.closest?.(".adventure-scene")?.parentElement;
    parent?.querySelectorAll(".mystery-accessible, .environment-accessible").forEach(list=>list.open=true);
   }
   canvas?.querySelectorAll("[data-fallback-x]").forEach(button=>{
    button.style.left=Math.max(8,Math.min(92,Number(button.dataset.fallbackX)||50))+"%";
    button.style.top=Math.max(10,Math.min(90,Number(button.dataset.fallbackY)||50))+"%";
   });
   img.src=fallback;return;
  }
  img.hidden=true;return;
 }
 if(img.dataset.artOptional){
  img.hidden=true;
  if(img.classList?.contains("graphic-atlas")){const atlas=img.closest(".illustrated-city-atlas");if(atlas)atlas.hidden=true}
 }
}
function adventureHotspot(h,action,disabled,marker,extra=""){
 const x=Math.max(8,Math.min(92,Number(h.x)||50)),y=Math.max(10,Math.min(90,Number(h.y)||50));
 const label=action==="inspect"?"Inspect "+h.label:action==="trail_search"?"Search "+h.label:h.label;
 const icons={examine:"⌕",speak:"⋯",enter:"↪",collect:"✦",search:"?"};
 const symbol=h.found?"✓":icons[h.icon]||marker;
 return "<button type='button' class='adventure-hotspot"+(extra?" "+extra:"")+"' data-adventure='"+esc(action)+"' data-target='"+esc(h.key)+"' style='left:"+x+"%;top:"+y+"%' data-fallback-x='"+esc(h.fallback_x??x)+"' data-fallback-y='"+esc(h.fallback_y??y)+"' aria-label='"+esc(label)+"' title='"+esc(h.label)+"'"+(disabled?" disabled":"")+"><span>"+esc(symbol)+"</span></button>";
}
// Atlas regions are transparent, responsive SVG silhouettes. All navigation
// continues through the existing server-authorized adventure action handler.
function atlasRegionPoints(region){
 if(!Array.isArray(region)||region.length<3||region.length>100)return "";
 if(!region.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=960&&p[1]>=0&&p[1]<=720))return "";
 return region.map(p=>p.join(",")).join(" ");
}
function atlasStatus(l,investigation,encounter,disabled){
 if(l.status!=="open")return l.reason||"Locked";
 if(disabled)return "Exploration unavailable";
 const m=l.key===investigation?.location,e=l.key===encounter?.location;
 if(m&&e)return "Open · "+(investigation.solved?"Mystery solved":investigation.locked?"Mystery closed":"Today's mystery")+" & "+(encounter.souvenir?"encounter complete":"encounter");
 if(m)return "Open · "+(investigation.solved?"Mystery solved":investigation.locked?"Mystery closed":"Today's mystery");
 if(e)return "Open · "+(encounter.souvenir?"Encounter complete":"Today's encounter");
 return l.visited?"Open · Visited":"Open · Explore";
}
function renderIllustratedAtlas(visual,locations,disabled,investigation,encounter){
 const image=visual?.custom?adventureGraphic(visual.background,"atlas"):"";
 const regions=locations.map(l=>{
  const points=atlasRegionPoints(l.map_region);if(!points)return "";
  const unavailable=disabled||l.status!=="open",label=l.title+" · "+atlasStatus(l,investigation,encounter,disabled);
  return "<polygon class='atlas-region"+(unavailable?" atlas-region-locked":"")+"' points='"+esc(points)+"' data-atlas-region='"+esc(l.key)+"' tabindex='0' role='button' aria-label='"+esc(label)+"' aria-disabled='"+unavailable+"' aria-pressed='false'></polygon>";
 }).join("");
 const option=l=>"<option value='"+esc(l.key)+"'>"+esc(l.title+" · "+atlasStatus(l,investigation,encounter,disabled))+"</option>";
 const publicOptions=locations.filter(l=>!l.map_parent).map(option).join("");
 const secretOptions=locations.filter(l=>l.map_parent).map(option).join("");
 return "<section class='atlas-navigation' aria-label='Interactive winter city map'>"+
 (image?"<div class='illustrated-city-atlas' aria-label='Illustrated winter city atlas'>"+image+"<svg class='atlas-regions' viewBox='0 0 960 720' preserveAspectRatio='none' aria-label='Explore the city buildings'>"+regions+"</svg></div>":"")+
 "<p class='subtle'>Hover to preview a building. Click or tap once to select it, then choose Enter location or a discovered entrance. Click or tap the selected building again to enter. Keyboard: focus a building and press Enter to enter.</p>"+
 "<div class='atlas-preview' aria-live='polite' aria-atomic='true'><p>Choose a location to explore the Winter Underworld.</p></div>"+
 "<label class='atlas-location-label'>Choose a location <select class='atlas-location-select'><option value=''>Select a location…</option><optgroup label='City locations'>"+publicOptions+"</optgroup>"+(secretOptions?"<optgroup label='Discovered secret locations'>"+secretOptions+"</optgroup>":"")+"</select></label></section>";
}
function renderAtlasPreview(l,locations,disabled,investigation,encounter){
 if(!l)return "<p>Choose a location to explore the Winter Underworld.</p>";
 const host=locations.find(item=>item.key===l.map_parent);
 const secretLinks=locations.filter(item=>item.map_parent===l.key).map(item=>adventureButton("travel",item.key,item.title,disabled||item.status!=="open")).join("");
 return adventureGraphic(l.image,"atlas-preview")+"<div class='atlas-preview-copy'><h4>"+esc(l.title)+"</h4><p>"+esc(atlasStatus(l,investigation,encounter,disabled))+"</p>"+(host?"<p class='subtle'>Access via "+esc(host.title)+"</p>":"")+adventureButton("travel",l.key,"Enter location",disabled||l.status!=="open")+(secretLinks?"<div class='atlas-secret-links'><p>Discovered entrances</p>"+secretLinks+"</div>":"")+"</div>";
}
function bindIllustratedAtlas(root,locations,disabled,investigation,encounter){
 const map=root.querySelector?.(".atlas-navigation");if(!map)return;
 const preview=map.querySelector(".atlas-preview"),select=map.querySelector(".atlas-location-select");
 if(!preview||!select)return;
 const regions=[...map.querySelectorAll("[data-atlas-region]")];
 let active="",armed="";
 const choose=(key,pin=false)=>{
  const l=locations.find(item=>item.key===key);
  active=l?.key||"";
  armed=pin?active:"";
  select.value=active;
  root.atlasSelection={key:active,pinned:!!armed};
  for(const region of regions){
   const on=region.dataset.atlasRegion===active;
   region.classList.toggle("atlas-active",on);
   region.setAttribute("aria-pressed",String(on));
  }
  preview.innerHTML=renderAtlasPreview(l,locations,disabled,investigation,encounter);
 };
 const enter=key=>{
  const l=locations.find(item=>item.key===key);
  if(disabled||l?.status!=="open")return;
  if(active!==key)choose(key,true);
  // Keep the existing delegated adventure action and its server-side guards.
  const button=preview.querySelector("button[data-adventure='travel']");
  if(button&&!button.disabled&&button.dataset.target===key)button.click();
 };
 const saved=root.atlasSelection;
 if(saved?.key&&locations.some(l=>l.key===saved.key))choose(saved.key,saved.pinned);
 else root.atlasSelection=null;
 for(const region of regions){
  const key=region.dataset.atlasRegion;
  region.addEventListener("pointerenter",event=>{
   if(event.pointerType==="mouse"&&!armed&&active!==key)choose(key);
  });
  // Do not erase a preview on pointerleave: its entrances are outside the map.
  region.addEventListener("focus",()=>{if(active!==key)choose(key)});
  region.addEventListener("click",()=>{
   if(armed===key&&active===key){enter(key);return}
   choose(key,true);
  });
  region.addEventListener("keydown",event=>{
   if(event.key==="Enter"||event.key===" "){event.preventDefault();choose(key,true);enter(key)}
  });
 }
 select.addEventListener("change",()=>choose(select.value,true));
}
// Native-coordinate regions stay transparent until an authorized inspection succeeds.
function renderEnvironmentRegions(visual,objects,history=[]){
 if(!visual?.custom||!adventureArtUrl(visual.background)||!objects.length||!objects.every(h=>mysteryRegionPoints(h.region)))return "";
 return "<svg class='environment-regions' viewBox='0 0 1920 1080' preserveAspectRatio='none' aria-label='Explore the illustrated location'>"+history.filter(r=>mysteryRegionPoints(r)).map(r=>"<polygon class='environment-region environment-investigated environment-history' points='"+esc(mysteryRegionPoints(r))+"' aria-hidden='true'></polygon>").join("")+objects.map(h=>{
  const label=(h.action==="inspect"?"Inspect ":"Search ")+h.label+(h.unlocked?" — unlocked":h.found?" — investigated":"");
  return "<polygon class='environment-region"+(h.found?" environment-investigated":"")+(h.unlocked?" environment-unlocked":"")+"' points='"+esc(mysteryRegionPoints(h.region))+"' data-environment-action='"+esc(h.action)+"' data-environment-target='"+esc(h.key)+"' role='button' tabindex='"+(h.disabled?"-1":"0")+"' aria-disabled='"+!!h.disabled+"' aria-label='"+esc(label)+"' aria-pressed='"+!!(h.found||h.unlocked)+"'></polygon>";
 }).join("")+"</svg>";
}
function bindEnvironmentRegions(root){
 const layer=root.querySelector?.(".environment-regions");if(!layer)return;
 const buttons=[...root.querySelectorAll("button[data-adventure]")];
 for(const region of layer.querySelectorAll("[data-environment-action]")){
  const inspect=()=>{
   if(region.getAttribute("aria-disabled")==="true")return;
   const button=buttons.find(b=>b.dataset.adventure===region.dataset.environmentAction&&b.dataset.target===region.dataset.environmentTarget);
   if(button&&!button.disabled)button.click();
  };
  region.addEventListener("click",inspect);
  region.addEventListener("keydown",event=>{
   if(event.key==="Enter"||event.key===" "){event.preventDefault();inspect()}
  });
 }
}

/* v2.9.10f7 — atmosphere and guidance; never changes canonical actions. */
function adventureContext(a){
 const scene=a.scene||{},c=a.investigation,e=a.encounter;
 const key=scene.key||"office";
 const outdoor=["alley","market","square","city","station"].includes(key);
 const secret=["archive","cipher_room","safe_room","lantern_room"].includes(key);
 let objective="Explore the location and review your notebook.";
 if(c?.active) objective=c.solved?"Review the solved investigation.":c.locked?"Review the evidence; no accusations remain.":!c.puzzle?.solved?"Recover evidence, interview suspects and solve the evidence puzzle.":!c.ready?"Review remaining evidence and select supporting proof.":"Review your proof before making an accusation.";
 else if(e?.active) objective=({search:"Observe the scene.",approach:"Choose your approach.",task:"Complete your chosen task.",complete:"Review your souvenir."})[e.stage]||"Review the encounter.";
 else if(!a.complete) objective="Recover the winter dispatch by exploring and examining objects.";
 else if(key==="city") objective="Choose an open location in the atlas.";
 else if(c&&c.location===key&&!c.solved&&!c.locked) objective="Today's investigation is available here.";
 else if(e&&e.location===key&&!e.souvenir) objective="Today's winter encounter is available here.";
 return {location:scene.title||"Winter Underworld",objective,atmosphere:c?.active||e?.active?"interior":secret?"secret":outdoor?"outdoor":"interior",mode:c?.active?"case":e?.active?"encounter":"explore"};
}
function adventureContextBar(a){
 const c=adventureContext(a),city=a.city||{},m=a.investigation,e=a.encounter;
 const facts=[m&&!m.solved&&!m.locked?"Mystery unfinished":m?.solved?"Mystery solved":"",e&&!e.souvenir?"Encounter unfinished":e?.souvenir?"Encounter complete":""].filter(Boolean);
 return "<aside class='adventure-context' tabindex='-1' aria-label='Current adventure objective'><div><span class='eyebrow'>CURRENT LOCATION</span><strong>"+esc(c.location)+"</strong><p>"+esc(c.objective)+"</p></div><div class='adventure-context-meta'>"+(Number.isFinite(city.visible)?"<span>"+esc(city.visited||0)+" / "+esc(city.visible)+" locations visited</span>":"")+facts.map(x=>"<span>"+esc(x)+"</span>").join("")+"</div><div class='adventure-local-controls'><button type='button' class='button button-outline' data-adventure-assist aria-pressed='false'>Exploration assistance</button><button type='button' class='button button-outline' data-adventure-audio aria-pressed='false'>Ambient sound off</button></div></aside>";
}
function adventureDiscovery(before,after){
 if(!before||!after||before.epoch!==after.epoch||before.day!==after.day||after.repeated)return null;
 const old=before.casebook||{},now=after.casebook||{};
 const fresh=(now.collectibles||[]).find(x=>!(old.collectibles||[]).some(y=>y.key===x.key));
 if(fresh)return {title:"Collectible discovered",label:fresh.label,image:fresh.image};
 const open=(now.locations||[]).find(x=>x.status==="open"&&!(old.locations||[]).some(y=>y.key===x.key&&y.status==="open"));
 if(open)return {title:"Location unlocked",label:open.title,image:open.image};
 const solved=(now.trails||[]).find(x=>x.solved&&!(old.trails||[]).some(y=>y.key===x.key&&y.solved));
 if(solved)return {title:"Trail solved",label:solved.title,image:solved.open_image};
 const c=after.investigation,b=before.investigation;
 if(c&&b&&c.day===b.day){
  if(c.solved&&!b.solved)return {title:"Investigation completed",label:c.title};
  if(c.puzzle?.solved&&!b.puzzle?.solved)return {title:"Puzzle solved",label:c.title};
  const clue=(c.clues||[]).find(x=>x.found&&!(b.clues||[]).some(y=>y.key===x.key&&y.found));
  if(clue)return {title:"Evidence recovered",label:clue.label,image:clue.image};
 }
 const ev=(after.evidence||[]).find(x=>!(before.evidence||[]).some(y=>(x.key!=null&&y.key===x.key)||y.label===x.label));
 if(ev)return {title:"Evidence recovered",label:ev.label};
 const encounter=after.encounter,previous=before.encounter;
 if(encounter&&previous&&encounter.day===previous.day){
  const observation=(encounter.observations||[]).find(x=>!(previous.observations||[]).some(y=>(x.key!=null&&y.key===x.key)||y.label===x.label));
  if(observation)return {title:"Observation recorded",label:observation.label,image:observation.image};
 }
 return null;
}
function adventureDiscoveryMarkup(item){
 return "<div class='adventure-discovery-art'>"+(adventureGraphic(item.image,"collectible")||"<span aria-hidden='true'>✦</span>")+"</div><div><span class='eyebrow'>"+esc(item.title)+"</span><strong>"+esc(item.label)+"</strong><p>Recorded in your adventure.</p></div><button type='button' class='button button-outline' data-adventure-dismiss aria-label='Dismiss discovery'>×</button>";
}
function adventurePresentation(root,a){
 const context=adventureContext(a);
 root.dataset.adventureAtmosphere=context.atmosphere;
 root.dataset.adventureMode=context.mode;
 root.dataset.adventureScene=a.scene?.key||"office";
 root.dataset.adventurePeriod=["morning","afternoon","evening"].includes(a.npcs?.period)?a.npcs.period:"morning";
 root.dataset.adventureLive=a.phase==="live"?"yes":"no";
 // No motion or audio is necessary to operate any action.
 const canvas=root.querySelector?.(".adventure-canvas");
 if(canvas&&canvas.ownerDocument){
  const layer=canvas.ownerDocument.createElement("div");
  layer.className="adventure-atmosphere-layer";
  layer.setAttribute("aria-hidden","true");canvas.appendChild(layer);
 }
 root.querySelector?.("[data-adventure-assist]")?.setAttribute("aria-pressed",String(root.dataset.assist==="on"));
 if(root.dataset.assist==="on")root.querySelectorAll(".environment-accessible,.mystery-accessible").forEach(d=>d.open=true);
 const sound=root.querySelector?.("[data-adventure-audio]");
 if(sound&&typeof S!=="undefined"){
  const on=!!S.adventureAmbient; sound.setAttribute("aria-pressed",String(on));sound.textContent=on?"Ambient sound on":"Ambient sound off";
 }
}

// v2.9.13f — presentation only. Never retain an actionable departed marker.
function npcMotionSnapshot(a){
 if(!a||a.phase!=="live"||a.investigation?.active||a.encounter?.active||a.dialogue||a.npcs?.conversation||!a.scene?.visual?.custom||a.scene.visual.closeup)return null;
 const people=(Array.isArray(a.npcs?.people)?a.npcs.people:[]).filter(p=>{
  const q=p.placement;
  return p.character?.key&&q&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=12&&q.x<=88&&q.y>=15&&q.y<=85;
 }).slice(0,12);
 return {epoch:a.epoch,day:a.day,scene:a.scene.key,period:a.npcs?.period,people};
}
function npcMotionChanges(previous,current){
 if(!previous||!current||previous.epoch==null||previous.epoch!==current.epoch||previous.scene!==current.scene||previous.day!==current.day||previous.period===current.period)return {arriving:[],departing:[]};
 const oldKeys=new Set(previous.people.map(p=>p.character.key)),newKeys=new Set(current.people.map(p=>p.character.key));
 return {arriving:current.people.filter(p=>!oldKeys.has(p.character.key)).map(p=>p.character.key),departing:previous.people.filter(p=>!newKeys.has(p.character.key))};
}
function renderNPCDepartures(changes){
 return (changes?.departing||[]).map(p=>"<span class='npc-departure' aria-hidden='true' style='left:"+p.placement.x+"%;top:"+p.placement.y+"%'>"+characterPortrait(p.character)+"</span>").join("");
}
// v2.9.13a — visual NPC markers reuse the same authenticated conversation action.
function renderNPCSceneMarkers(data,scene,disabled,changes){
 if(!scene?.visual?.custom||scene.visual.closeup||!adventureArtUrl(scene.visual.background)||data?.conversation||disabled)return "";
 const people=Array.isArray(data?.people)?data.people:[];
 const markers=people.filter(p=>{
  const q=p.placement;
  return p.character?.key&&q&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=12&&q.x<=88&&q.y>=15&&q.y<=85;
 }).map(p=>{
  const c=p.character,q=p.placement,label="Speak to "+c.name+(p.quest_marker==="available"?" · Favour available":p.quest_marker==="turn_in"?" · Favour ready":p.quest_marker==="completed"?" · Favour completed":"");
  const marker=p.quest_marker_image?adventureGraphic(p.quest_marker_image,"quest-marker"):"";
  const stateClass=["available","turn_in","completed"].includes(p.quest_marker)?" npc-quest-"+p.quest_marker:"";
  const arrival=changes?.arriving?.includes(c.key)?" npc-arriving":"";
  return "<button type='button' class='npc-scene-marker"+(p.met?" npc-met":"")+stateClass+arrival+"' style='left:"+q.x+"%;top:"+q.y+"%' data-adventure='npc_talk' data-target='"+esc(c.key)+"' aria-label='"+esc(label)+"' title='"+esc(label)+"'>"+characterPortrait(c)+marker+"<span class='npc-scene-marker-label'>"+esc(c.name)+"</span></button>";
 }).join("");
 const departures=renderNPCDepartures(changes);
 return markers||departures?"<div class='npc-scene-markers' aria-label='People in this illustration'>"+markers+departures+"</div>":"";
}
// v2.9.13c — quest progress and task availability are server-owned.
function renderNPCQuestJournal(rows,disabled=false,archive=false,art=null){
 const quests=Array.isArray(rows)?rows:[];
 const priority=q=>q.can_work&&q.status==="active"?0:q.status==="ready"?1:q.status==="active"?2:3;
 const entries=[...quests].sort((a,b)=>priority(a)-priority(b)).map(q=>{
  const status=q.status==="completed"?"Completed":q.status==="ready"?"Return to "+q.giver:"Task in progress";
  const instruction=q.status==="completed"?"Keepsake: "+q.reward:q.status==="ready"?"Return to "+q.giver+" at "+q.return_location:q.task+" · "+q.destination;
  const object=adventureGraphic(q.object_image,"quest-object");
  const task=!archive&&q.status==="active"&&q.can_work?(object?"<button type='button' class='quest-object-button' data-adventure='npc_quest_task' data-target='"+esc(q.key)+"'"+(disabled?" disabled":"")+">"+object+"<span>Complete favour task</span></button>":adventureButton("npc_quest_task",q.key,"Complete favour task",disabled)):"";
  const illustration=q.status==="active"?(task?"":object):adventureGraphic(q.outcome_image,"quest-outcome");
  const earned=q.status==="completed"?adventureGraphic(q.reward_image,"quest-reward")+adventureGraphic(q.seal_image,"quest-seal"):"";
  return "<article class='npc-quest-entry'><h5>"+esc(q.title)+"</h5><p class='npc-relationship'>"+esc(status)+" · "+esc(q.giver)+"</p><p>"+esc(instruction)+"</p>"+illustration+task+earned+"</article>";
 }).join("");
 return "<div class='npc-quest-journal'>"+(art?adventureGraphic(art.journal_pages,"quest-pages"):"")+(entries||"<p class='subtle'>Get to know the city's people to unlock neighbourhood favours.</p>")+"</div>";
}
// v2.9.13d — server-owned public schedules; no client time calculation.
function npcRotationText(value,now=Date.now()){
 const end=Date.parse(value);
 if(!Number.isFinite(end))return "Routine timing unavailable";
 const seconds=Math.max(0,Math.ceil((end-now)/1000));
 if(seconds===0)return "Routine changing — refreshing schedule";
 const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
 return "Next routine in "+h+"h "+String(m).padStart(2,"0")+"m "+String(s).padStart(2,"0")+"s";
}
function updateNPCRotationTimers(){
 const root=el("adventureContent");
 if(!root)return;
 const now=Date.now()+(Number(S.hqClock)||0);
 root.querySelectorAll?.("[data-npc-rotation-at]").forEach(n=>{n.textContent=npcRotationText(n.dataset.npcRotationAt,now)});
}
function renderNPCSchedule(data){
 if(!data?.period_label||!Array.isArray(data.schedule)||!data.schedule.length)return "";
 const windows=Array.isArray(data.windows)?data.windows:[];
 const hours=data.rotation_hours===4?4:8;
 const now=Date.now()+(typeof S!=="undefined"?Number(S.hqClock)||0:0);
 const timing=data.next_rotation_at?"<span class='npc-rotation-timer' data-npc-rotation-at='"+esc(data.next_rotation_at)+"'>"+esc(npcRotationText(data.next_rotation_at,now))+"</span>":data.paused?"<span class='subtle'>Routine clock paused</span>":"";
 const rows=data.schedule.map(p=>{
  const routines=Array.isArray(p.routine)?p.routine:[];
  const timeLabel=w=>w.start+"–"+w.end+" GMT";
  const routine=windows.length?windows.map(w=>{
   const r=routines.find(x=>x.period===w.period);
   if(!r)return "";
   return "<li"+(w.slot===data.current_slot?" class='npc-routine-current'":"")+">"+esc(timeLabel(w))+" · "+esc(r.label)+" · "+esc(r.location_title)+(r.offers_favours?" · Favours offered":"")+(w.slot===data.current_slot?" · Now":"")+"</li>";
  }).join(""):routines.map(r=>"<li"+(r.period===data.period?" class='npc-routine-current'":"")+">"+esc(r.label)+" · "+esc(r.location_title)+(r.offers_favours?" · Favours offered":"")+"</li>").join("");
  const next=windows.find(w=>w.slot>data.current_slot&&routines.some(r=>r.period===w.period&&r.offers_favours));
  const favour=p.offers_favours?"Favours offered at this stop (if eligible).":next?"Next favour window today: "+timeLabel(next)+".":"No further favour window shown today; check the next day's schedule.";
  return "<details class='npc-schedule-person' data-npc-panel='schedule-"+esc(p.character?.key)+"'><summary>"+esc(p.character?.name)+" · "+esc(p.location_title)+"</summary><p>"+esc(p.activity)+"</p>"+(windows.length?"<p class='npc-favour-window'>"+esc(favour)+"</p>":"")+"<ul>"+routine+"</ul></details>";
 }).join("");
 const cadence=hours===4?"Routines change every four event hours and repeat twice each day.":"Routines change every eight event hours.";
 const notice=data.day3_change?" From Day 3 (27 December, 00:00 GMT), routines repeat every four hours.":"";
 return "<section class='npc-schedule'><p class='npc-city-period'>"+esc(data.period_label)+" in the Winter Underworld</p>"+timing+"<details class='npc-journal' data-npc-panel='schedule'><summary>City schedule · "+esc(data.schedule.length)+" people</summary><p>"+cadence+notice+" Get to know characters before accepting favours; completed tasks can be turned in at their current stop.</p>"+rows+"</details></section>";
}
// v2.9.13e — only server-disclosed leads and findings are rendered.
function renderRumourNotebook(rows,disabled=false,archive=false){
 const records=Array.isArray(rows)?[...rows]:[];
 const priority=r=>r.can_search&&!r.found?0:!r.found?1:2;
 records.sort((a,b)=>priority(a)-priority(b));
 return "<div class='rumour-notebook'>"+(records.length?records.map(r=>{
  const action=!archive&&!r.found&&r.can_search?adventureButton("npc_rumour_search",r.key,"Investigate rumour",disabled):"";
  return "<article class='rumour-note'><h5>"+esc(r.title)+"</h5><p class='rumour-status'>"+(r.found?"Story discovered":"Unconfirmed rumour")+" · "+esc(r.source)+" · "+esc(r.location)+"</p><p>"+esc(r.lead)+"</p>"+(r.found&&r.discovery?"<p class='rumour-discovery'>"+esc(r.discovery)+"</p>":"")+action+"</article>";
 }).join(""):"<p class='subtle'>Get to know the people of the city. Some will share stories in confidence.</p>")+"</div>";
}
function renderStreetNPCs(data,disabled,inMap=false){
 if(!data)return "";
 const people=Array.isArray(data.people)?data.people:[],journal=Array.isArray(data.journal)?data.journal:[];
 const conversation=data.conversation,rep=data.reputation,schedule=renderNPCSchedule(data);
 const rumours=Array.isArray(data.rumours)?"<details class='npc-journal' data-npc-panel='rumours'"+(data.rumours.some(r=>r.can_search)&&!conversation?" open":"")+"><summary>Rumours &amp; secrets · "+esc(data.rumours.filter(r=>r.found).length)+" discovered</summary>"+renderRumourNotebook(data.rumours,disabled||!!conversation)+"</details>":"";
 const favours=Array.isArray(data.quests)?"<details class='npc-journal' data-npc-panel='favours'"+(!conversation&&data.quests.some(q=>q.can_work||q.status==="ready")?" open":"")+"><summary>Neighbourhood favours · "+esc(data.quests.filter(q=>q.status==="completed").length)+" completed</summary>"+(data.quest_interface?adventureGraphic(data.quest_interface.journal_cover,"quest-cover"):"")+renderNPCQuestJournal(data.quests,disabled||!!conversation,false,data.quest_interface)+"</details>":"";
 const reputation=rep?"<p class='npc-reputation'><strong>"+esc(rep.level)+"</strong> · "+esc(rep.known)+" met · "+esc(rep.familiar)+" familiar · "+esc(rep.trusted)+" trusted</p>":"";
 const profile=p=>p?.relationship?"<p class='npc-relationship'>"+esc(p.relationship.level)+" · "+esc(p.personality||"")+"</p>":"";
 const contacts="<details class='npc-journal' data-npc-panel='contacts'><summary>Contact book · "+esc(data.met_count||0)+" met</summary>"+(journal.length?"<ul>"+journal.map(c=>"<li>"+esc(c.name)+" · "+esc(c.role)+profile(c)+"</li>").join("")+"</ul>":"<p class='subtle'>Introduce yourself to people around the city.</p>")+"</details>";
 if(inMap)return "<section class='npc-district'><h4>People of the Winter Underworld</h4><p>Visit open locations and meet the people who keep the city moving.</p>"+schedule+reputation+contacts+favours+rumours+"</section>";
 if(!people.length&&!conversation)return schedule+(data.schedule?.length?"<p class='subtle'>No street contacts here right now. Check the city schedule.</p>":"")+favours+rumours;
 const content=conversation?profile(conversation)+(conversation.activity?"<p class='npc-activity'>"+esc(conversation.activity)+"</p>":"")+adventureGraphic(conversation.quest_outcome,"quest-outcome")+adventureGraphic(conversation.quest_reward,"quest-reward")+characterDialogue(conversation.character,conversation.character?.name,conversation.text,"<div class='adventure-options'>"+(conversation.choices||[]).map(c=>adventureButton("npc_choose",c.key,c.label+(c.heard?" · Heard":""),disabled)).join("")+"</div>"):
 "<div class='npc-grid'>"+people.map(p=>"<article class='npc-card'>"+characterPortrait(p.character)+"<div><h4>"+adventureGraphic(p.quest_marker_image,"quest-card-marker")+esc(p.character?.name)+"</h4><p class='character-role'>"+esc(p.character?.role)+"</p>"+profile(p)+(p.activity?"<p class='npc-activity'>"+esc(p.activity)+(p.offers_favours===false?" · Favours offered at another stop":"")+"</p>":"")+"<p class='subtle'>"+(p.met?"Previously met":"New face")+" · "+esc(p.topics_heard)+" / "+esc(p.topics_total)+" topics today</p>"+adventureButton("npc_talk",p.character?.key,p.met?"Speak again":"Introduce yourself",disabled)+"</div></article>").join("")+"</div>";
 return "<section class='npc-district'><p class='eyebrow'>THE CITY HAS A STORY</p><h4>People here today</h4>"+content+schedule+reputation+contacts+favours+rumours+"</section>";
}
function showAdventure(a,locked,official=false){
 const root=el("adventureContent");if(!root)return;
 const renderKey=JSON.stringify([a,!!locked,official]);
 if(root.dataset.renderKey===renderKey)return;
 root.dataset.renderKey=renderKey;
 const atlasScope=a&&a.scene?.key==="city"?JSON.stringify([root.dataset.adventureOwner||"",a.epoch,a.day]):null;
 if(root.atlasScope!==atlasScope){root.atlasScope=atlasScope;root.atlasSelection=null;}
 const sameJournal=!!a&&root.npcJournalEpoch===a.epoch;
 const journalOpen=sameJournal?new Map(Array.from(root.querySelectorAll?.("details[data-npc-panel]")||[],d=>[d.dataset.npcPanel,d.open])):new Map();
 root.npcJournalEpoch=a?.epoch;
 const currentMotion=npcMotionSnapshot(a);
 const motionChanges=locked?null:npcMotionChanges(root.npcMotion,currentMotion);
 if(!locked||!currentMotion)root.npcMotion=currentMotion;
 if(!a){delete root.npcJournalEpoch;delete root.npcMotion;delete root.dataset.adventurePeriod;delete root.dataset.adventureLive;root.innerHTML="<h3>Winter Adventure</h3><p>Sign in, register and start the event to explore.</p>";delete root.dataset.assist;delete root.dataset.adventureAtmosphere;delete root.dataset.adventureMode;delete root.dataset.adventureScene;return}
 const travelDisabled=locked||a.phase!=="live";
 const availability=travelDisabled?"<p class='adventure-availability' role='status'>"+(a.phase==="live"?"Actions are temporarily unavailable while your adventure syncs.":"Exploration actions are unavailable while the event is not live.")+"</p>":"";
 if(a.investigation?.active){root.innerHTML=adventureContextBar(a)+availability+renderChristmasCase(a.investigation,travelDisabled,official);bindMysteryRegions(root);adventurePresentation(root,a);return}
 if(a.encounter?.active){root.innerHTML=adventureContextBar(a)+availability+renderWinterEncounter(a.encounter,travelDisabled,official);bindEnvironmentRegions(root);adventurePresentation(root,a);return}
 const scene=a.scene||{};
 const inMap=scene.key==="city";
 const trailData=a.trails||{trails:[],objects:[],locks:[]};
 const caseFinished=a.complete&&(!a.city||["office","alley"].includes(scene.key));
 const disabled=travelDisabled||caseFinished;
 const spots=Array.isArray(scene.hotspots)?scene.hotspots:[];
 const focus=document.activeElement?.closest?.("button[data-adventure]");
 const focusKey=focus&&root.contains(focus)?[focus.dataset.adventure,focus.dataset.target]:null;
 const regions=renderEnvironmentRegions(scene.visual,[
  ...spots.map(h=>({...h,action:"inspect",disabled:disabled||!!a.dialogue})),
  ...(trailData.objects||[]).map(h=>({...h,action:"trail_search",disabled:travelDisabled||!!a.dialogue}))
 ]);
 const trailPanel=renderCityTrails(trailData,travelDisabled||!!a.dialogue,a.city,!!regions);
 const conversations=spots.filter(h=>["courier","concierge"].includes(h.key)).map(h=>adventureButton("inspect",h.key,"Speak to "+h.label,disabled||!!a.dialogue)).join("");
 const choices=a.dialogue?"<section class='adventure-dialogue'>"+characterDialogue(a.dialogue.character,a.dialogue.speaker,a.dialogue.text,"<div class='adventure-options'>"+(a.dialogue.choices||[]).map(c=>adventureButton("choose",c.key,c.label,disabled)).join("")+"</div>")+"</section>":"<details class='environment-accessible'"+(regions?"":" open")+"><summary>Accessible scene objects</summary><div class='adventure-options' aria-label='Accessible scene objects'>"+spots.map(h=>adventureButton("inspect",h.key,h.label+(h.unlocked?" · Unlocked":h.found?" · Investigated":""),disabled)).join("")+"</div></details>";
 const city=a.city;
 const investigation=a.investigation;
 const caseEntry=investigation&&scene.key===investigation.location?"<section class='case-entry'><h4>Today's Christmas mystery</h4><p>"+esc(investigation.title)+" · "+(investigation.solved?"Solved":investigation.locked?"No accusations remain":"Investigation open")+"</p>"+adventureButton("case_open","today",investigation.solved?"Review case":"Investigate",travelDisabled)+"</section>":"";
 const encounter=a.encounter;
 const encounterEntry=encounter&&scene.key===encounter.location?"<section class='case-entry'><h4>Today's winter encounter</h4><p>"+esc(encounter.title)+" · "+(encounter.souvenir?"Completed":"Side adventure")+"</p>"+adventureButton("encounter_open","today",encounter.souvenir?"Review encounter":"Meet character",travelDisabled)+"</section>":"";
 const cityNav=city&&!inMap?"<div class='adventure-city-nav'>"+adventureButton("travel","city","Open city map",travelDisabled)+"<span>"+esc(city.visited)+" / "+esc(city.visible)+" locations visited</span></div>":"";
 const map=inMap&&city?renderIllustratedAtlas(scene.visual,city.locations||[],travelDisabled,investigation,encounter):"";
 const discoveries=city?"<section class='adventure-discoveries'><h4>City discoveries · "+esc((city.discoveries||[]).length)+"</h4><ul>"+((city.discoveries||[]).map(d=>"<li><strong>"+esc(d.label)+"</strong><p>"+esc(d.description)+"</p></li>").join("")||"<li>No city souvenirs found yet.</li>")+"</ul></section>":"";
 const inventory=(a.inventory||[]).map(i=>"<li>"+adventureGraphic(i.image)+"<strong>"+esc(i.label)+"</strong><p>"+esc(i.description)+"</p>"+(i.use?adventureButton("use",i.key,i.use,disabled||!!a.dialogue):"")+"</li>").join("");
 const evidence=(a.evidence||[]).map(e=>"<li><strong>"+esc(e.label)+"</strong><p>"+esc(e.text)+"</p></li>").join("");
 root.innerHTML=adventureContextBar(a)+availability+"<header class='adventure-heading'><div><p class='eyebrow'>WINTER ACTIVITIES 2.0 · EXPLORATION</p><h3>"+esc(city?"The Winter Underworld":a.title)+"</h3></div><span class='pill'>"+(a.complete?"DISPATCH SOLVED":"PROGRESS SAVED")+"</span></header><p>Explore the illustration or use Exploration assistance to open the object lists. Examine objects and speak to characters; progress saves automatically. Your adventure satchel is separate from combat inventory.</p>"+cityNav+"<h4>"+esc(scene.title)+"</h4><p>"+esc(scene.description)+"</p>"+caseEntry+encounterEntry+(inMap?map:adventureScene(scene.visual,scene.art||(scene.key==="office"?"/static/adventure-office.svg":"/static/adventure-alley.svg"),scene.title+" illustration",regions+renderNPCSceneMarkers(a.npcs,scene,travelDisabled||!!a.dialogue,motionChanges))+"<p class='subtle'>"+(regions?"Tap or click objects and character portraits in the scene. Investigated objects remain illuminated.":"Use the object list below to explore.")+" No timer or snowball cost.</p>")+"<p class='adventure-message' role='status' aria-live='polite' tabindex='-1'>"+esc(a.message)+"</p>"+(a.complete?"<p class='adventure-complete'>Case complete · Collectible earned: "+esc(a.souvenir)+"</p>":"")+(!caseFinished&&!inMap?(!a.dialogue&&conversations?"<div class='adventure-options'>"+conversations+"</div>":"")+choices:"")+renderStreetNPCs(a.npcs,travelDisabled||!!a.dialogue,inMap)+trailPanel+"<div class='adventure-dossier'><section><h4>Satchel</h4><ul>"+(inventory||"<li>Nothing collected yet.</li>")+"</ul></section><section><h4>Evidence notebook</h4><ul>"+(evidence||"<li>No evidence discovered yet.</li>")+"</ul></section></div>"+discoveries+(official?"<p class='subtle'>Your adventure progress is saved automatically. Eligible daily completions earn Winter Hustle regeneration reductions from Day 2; exploration does not directly award championship points.</p>":"<p class='subtle'>Adventure progress is saved on your character. This preview is honorary and does not award official points or prizes.</p>");
 for(const d of root.querySelectorAll?.("details[data-npc-panel]")||[]){if(journalOpen.has(d.dataset.npcPanel))d.open=journalOpen.get(d.dataset.npcPanel)}
 if(inMap&&city)bindIllustratedAtlas(root,city.locations||[],travelDisabled,investigation,encounter);
 if(!inMap)bindEnvironmentRegions(root);
 adventurePresentation(root,a);
 if(focusKey&&!disabled){const buttons=[...root.querySelectorAll("button[data-adventure]")];const next=buttons.find(b=>!b.disabled&&b.dataset.adventure===focusKey[0]&&b.dataset.target===focusKey[1])||(focusKey[0]==="npc_talk"&&a.npcs?.conversation?buttons.find(b=>!b.disabled&&b.dataset.adventure==="npc_choose"):null);next?.focus({preventScroll:true})}
}

// Mystery objects use the same responsive polygon technique as the city atlas.
function mysteryRegionPoints(region){
 if(!Array.isArray(region)||region.length<3||region.length>100)return "";
 if(!region.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=1920&&p[1]>=0&&p[1]<=1080))return "";
 return region.map(p=>p.join(",")).join(" ");
}
function renderMysteryRegions(c,objects,disabled){
 if(!c.visual?.custom||!adventureArtUrl(c.visual.background)||!objects.every(h=>mysteryRegionPoints(h.region)))return "";
 return "<svg class='mystery-regions' viewBox='0 0 1920 1080' preserveAspectRatio='none' aria-label='Search the illustrated scene'>"+objects.map(h=>{
  const blocked=disabled||!h.accessible;
  return "<polygon class='mystery-region"+(h.found?" mystery-investigated":"")+"' points='"+esc(mysteryRegionPoints(h.region))+"' data-case-region='"+esc(h.key)+"' role='button' tabindex='"+(blocked?"-1":"0")+"' aria-label='"+esc(h.label+(h.found?" — investigated":""))+"' aria-disabled='"+!!blocked+"' aria-pressed='"+!!h.found+"'></polygon>";
 }).join("")+"</svg>";
}
function bindMysteryRegions(root){
 const regions=root.querySelector?.(".mystery-regions");if(!regions)return;
 const buttons=[...root.querySelectorAll("button[data-adventure='case_search']")];
 for(const region of regions.querySelectorAll("[data-case-region]")){
  const inspect=()=>{
   if(region.getAttribute("aria-disabled")==="true")return;
   const button=buttons.find(b=>b.dataset.target===region.dataset.caseRegion);
   if(button&&!button.disabled)button.click();
  };
  region.addEventListener("click",inspect);
  region.addEventListener("keydown",event=>{
   if(event.key==="Enter"||event.key===" "){event.preventDefault();inspect()}
  });
 }
}

/* v2.9.10b — current-day case overlay, canonical shared evidence and attempts. */
// Shared character cards use trusted local art, with a CSS silhouette on failure.
function characterPortrait(profile,fallback=""){
 const url=adventureArtUrl(profile?.image)||adventureArtUrl(fallback);
 return "<span class='character-portrait' aria-hidden='true'><span class='character-silhouette'></span>"+(url?"<img src='"+esc(url)+"' alt='' loading='lazy' decoding='async' draggable='false' data-art-optional='1'>":"")+"</span>";
}
function characterDialogue(profile,name,dialogue,actions="",fallback=""){
 return "<div class='character-dialogue'>"+characterPortrait(profile,fallback)+"<div class='character-dialogue-copy'><span class='eyebrow dialogue-kicker'>CONVERSATION</span><h4>"+esc(name||profile?.name||"Character")+"</h4>"+(profile?.role?"<p class='character-role'>"+esc(profile.role)+"</p>":"")+"<p class='character-speech'>"+esc(dialogue||"")+"</p>"+(actions?"<div class='dialogue-responses'><span class='eyebrow'>YOUR RESPONSE</span>"+actions+"</div>":"")+"</div></div>";
}
function suspectCard(s,c,disabled,mode){
 const status=c.solved&&c.culprit_key===s.key?"Culprit revealed":s.ruled_out?"Ruled out":s.statement?"Interviewed":"Not interviewed";
 const classes="suspect-card"+(s.ruled_out?" suspect-ruled-out":"")+(c.solved&&c.culprit_key===s.key?" suspect-revealed":"");
 const action=mode==="accuse"?adventureButton("case_accuse",s.key,"Accuse "+s.label,disabled||!c.ready||s.ruled_out):adventureButton("case_interview",s.key,s.statement?"Review statement":"Interview",disabled);
 return "<article class='"+classes+"'>"+characterPortrait(s.character,s.image)+"<h4>"+esc(s.label)+"</h4>"+(s.character?.role?"<p class='character-role'>"+esc(s.character.role)+"</p>":"")+"<span class='suspect-state'>"+esc(status)+"</span>"+(mode==="interview"&&s.statement?"<p class='character-speech'>"+esc(s.statement)+"</p>":"")+action+"</article>";
}

// f5 — presentation-only mechanisms. Every key still submits the existing
// server action; the dial never evaluates a combination or grants an unlock.
function renderPuzzleMechanism(l,disabled){
 const type=["cipher","safe","lantern"].includes(l.key)?l.key:"plain";
 const buffer=Array.isArray(l.buffer)?l.buffer:[];
 const length=Math.max(1,Math.min(12,Number(l.length)||3));
 const keys=Array.isArray(l.keys)?l.keys:[];
 const blocked=disabled||buffer.length>=length;
 const glyphs={Star:"✦",Bell:"🔔",Moon:"☾",Tree:"🌲",Snowflake:"❄"};
 const slots=Array.from({length},(_,i)=>"<span class='trail-slot'>"+esc(buffer[i]||"—")+"</span>").join("");
 const art=adventureGraphic(l.image,"puzzle");
 if(!l.ready)return "<div class='puzzle-console puzzle-console-"+type+" puzzle-unready'>"+art+"<div class='puzzle-lock-face' aria-hidden='true'>◆</div><p>Find every clue before the lock becomes available.</p></div>";
 const last=buffer.length?String(buffer[buffer.length-1]):"";
 const selected=keys.findIndex(k=>k.label===last);
 const ringCount=type==="cipher"?Math.ceil(keys.length/2):keys.length;
 const angle=selected<0?0:360*(selected%Math.max(1,ringCount))/Math.max(1,ringCount);
 const dial=type==="cipher"||type==="safe";
 const controls=keys.map((k,i)=>{
  const label=String(k.label);
  const glyph=type==="lantern"?(glyphs[label]||""):"";
  const btn=adventureButton("trail_input",k.key,label,blocked,"trail-key puzzle-key"+(label===last?" puzzle-last":""));
  if(!dial)return "<div class='puzzle-emblem'>"+(glyph?"<span aria-hidden='true'>"+glyph+"</span>":"")+btn+"</div>";
  // Two rings keep 26 letters distinct. On compact screens the same controls
  // become a regular grid; no duplicated IDs or hidden actionable buttons.
  const rings=type==="cipher"?2:1,count=Math.ceil(keys.length/rings);
  const ring=Math.floor(i/count),idx=i%count;
  const radians=2*Math.PI*idx/count-Math.PI/2;
  const radius=ring===0?42:27;
  const x=50+Math.cos(radians)*radius,y=50+Math.sin(radians)*radius;
  return "<div class='puzzle-dial-position' style='--dial-x:"+x.toFixed(3)+"%;--dial-y:"+y.toFixed(3)+"%'>"+btn+"</div>";
 }).join("");
 const mechanism=dial?"<div class='puzzle-dial' role='group' aria-label='"+(type==="cipher"?"Cipher letter wheel":"Safe combination dial")+"'><div class='puzzle-dial-face' aria-hidden='true'><span class='puzzle-dial-needle' style='transform:rotate("+angle.toFixed(2)+"deg)'></span><strong>"+esc(last||"◆")+"</strong></div>"+controls+"</div>":"<div class='puzzle-emblems' role='group' aria-label='Lantern emblems'>"+controls+"</div>";
 const description=type==="cipher"?"Select letters on the cipher wheel in the order you decoded.":type==="safe"?"Turn the dial by selecting each number in sequence.":"Select the emblems in the order shown by your recovered clues.";
 return "<div class='puzzle-console puzzle-console-"+type+"'>"+art+"<p class='subtle'>"+description+"</p><div class='trail-slots' aria-label='Current lock entry' role='status'>"+slots+"</div>"+mechanism+"<div class='adventure-options puzzle-actions'>"+adventureButton("trail_clear",l.key,"Clear",disabled||!buffer.length)+adventureButton("trail_submit",l.key,"Unlock",disabled||buffer.length!==length)+"</div></div>";
}
function renderEvidencePuzzle(puzzle,disabled){
 const options=(puzzle.choices||[]).map(x=>adventureButton("case_puzzle",x.key,x.label,disabled||puzzle.solved,"puzzle-answer")).join("");
 return "<section class='case-section evidence-puzzle"+(puzzle.solved?" puzzle-completed":"")+"'><h4>Evidence puzzle</h4>"+adventureGraphic(puzzle.image,"evidence-puzzle")+"<p class='puzzle-question'>"+esc(puzzle.prompt)+"</p>"+(puzzle.solved?"<p class='puzzle-unlocked' role='status'>✓ Puzzle solved — final evidence accessible</p>":"<div class='adventure-options puzzle-answers'>"+options+"</div>")+"</section>";
}

function renderChristmasCase(c,disabled,official=false){
 const day=Math.max(1,Math.min(7,Number(c.day)||1));
 const clues=c.clues||[],suspects=c.suspects||[],puzzle=c.puzzle||{};
 const closed=c.solved||c.locked;
 const distraction=c.distraction||{key:"distraction",label:"Unusual object",x:90,y:85};
 const spots=renderMysteryRegions(c,[...clues,{...distraction,found:!!c.red_herring,accessible:true}],disabled);
 const objects=clues.map(h=>adventureButton("case_search",h.key,h.label+(h.found?" ✓":h.accessible?"":" · Puzzle locked"),disabled||!h.accessible)).join("")+adventureButton("case_search","distraction","Inspect unusual object",disabled);
 const interviews=suspects.map(s=>suspectCard(s,c,disabled,"interview")).join("");
 const history=suspects.filter(s=>s.statement).map(s=>"<li><strong>"+esc(s.label)+"</strong><p>"+esc(s.statement)+"</p></li>").join("");
 const evidence=clues.map(h=>"<article>"+(h.found?adventureGraphic(h.image):"")+"<strong>"+esc(h.label)+"</strong><p>"+esc(h.found?h.text:"Not discovered")+"</p>"+(h.found?adventureButton("case_proof",h.key,h.selected?"✓ Selected — remove":"Select as proof",disabled||closed):"")+"</article>").join("");
 const selected=clues.filter(h=>h.selected).length;
 const reward=official?"<p class='subtle'><strong>Winter Hustle"+(day===1?" · Starts Day 2":"")+"</strong> — Solve the evidence puzzle for a 30-second snowball regeneration reduction and correctly solve the daily mystery for a further 60 seconds. "+(day===1?"Rewards begin on Day 2; Day 1 completions do not qualify. ":"")+"Both count towards the five-minute daily reduction cap. These bonuses do not award championship points or directly change prizes.</p>":"";
 return "<header class='adventure-heading'><div><p class='eyebrow'>CHRISTMAS MYSTERIES 2.0 · DAY "+day+"</p><h3>"+esc(c.title)+"</h3></div>"+adventureButton("case_close","today","Return to location",disabled)+"</header><p>"+esc(c.intro)+"</p>"+reward+"<p class='case-progress'>"+clues.filter(h=>h.found).length+" / "+clues.length+" clues · "+suspects.filter(s=>s.statement).length+" / "+suspects.length+" interviews · "+esc(c.attempts)+" / "+esc(c.max_attempts)+" accusations used</p>"+adventureScene(c.visual,"/art/v290/mysteries/day_"+day+".webp","Illustrated investigation scene",spots)+"<p class='subtle'>Search the illustration by tapping or clicking an object. Investigated objects stay illuminated.</p><p class='adventure-message' role='status' aria-live='polite' tabindex='-1'>"+esc(c.message)+"</p><details class='mystery-accessible'"+(spots?"":" open")+"><summary>Accessible object list</summary><div class='adventure-options'>"+objects+"</div></details>"+(c.red_herring?"<section class='case-section'><h4>Unrelated object</h4><div class='case-grid'><article>"+adventureGraphic(distraction.image)+"<p>"+esc(c.red_herring)+"</p></article></div></section>":"")+renderEvidencePuzzle(puzzle,disabled)+"<section class='case-section'><h4>Suspect interviews</h4><div class='suspect-grid'>"+interviews+"</div>"+(history?"<details class='dialogue-history'><summary>Recorded interview history</summary><ul>"+history+"</ul></details>":"")+"</section><section class='case-section'><h4>Evidence board · "+selected+" / 2 selected</h4><p>Choose the two clues that establish method and responsibility.</p><div class='case-grid'>"+evidence+"</div></section><section class='case-section'><h4>Make your accusation</h4>"+(c.solved?"<p class='adventure-complete'>Case closed! "+esc(c.conclusion)+"</p>"+(c.culprit?characterDialogue(c.culprit,c.culprit.name,"Culprit revealed."):""):c.locked?"<p>No shared accusations remain today.</p>":"<p>Find all three clues, interview every suspect, solve the puzzle and select two supporting clues.</p><div class='suspect-grid'>"+suspects.map(s=>suspectCard(s,c,disabled,"accuse")).join("")+"</div>")+"</section>"+(official?"<p class='subtle'>Progress and accusations are saved automatically to your event character.</p>":"<p class='subtle'>Progress and accusations are saved to your shared mystery record. No official points or prizes.</p>");
}

/* v2.9.10c — branching encounters, one shared outcome per day. */
// f4: visually distinct routes, with the server owning all available actions.
function encounterRouteClass(key){
 return ["help","investigate","prank"].includes(key)?key:"neutral";
}
function renderWinterEncounter(e,disabled,official=false){
 const day=Math.max(1,Math.min(7,Number(e.day)||1)),closed=e.stage==="complete";
 const objects=e.objects||[],route=encounterRouteClass(e.route_key);
 const routeNames={help:"Help",investigate:"Investigate",prank:"Prank",neutral:"Winter encounter"};
 const routeSymbols={help:"✦",investigate:"⌕",prank:"❄",neutral:"✧"};
 const spots=closed?"":renderEnvironmentRegions(e.visual,objects.map(h=>({...h,action:"encounter_search",disabled})),e.history_regions||[]);
 const search=objects.map(h=>adventureButton("encounter_search",h.key,h.label+(h.found?" ✓":""),disabled)).join("");
 const observation=(e.observations||[]).map(o=>"<li>"+adventureGraphic(o.image)+"<div><strong>"+esc(o.label)+"</strong><p>"+esc(o.text)+"</p></div></li>").join("");
 const approaches=(e.approaches||[]).map(o=>{
  const k=encounterRouteClass(o.key);
  return "<article class='encounter-route encounter-route-"+k+"'><span class='encounter-route-symbol' aria-hidden='true'>"+routeSymbols[k]+"</span><strong>"+routeNames[k]+"</strong>"+adventureButton("encounter_choose",o.key,o.label,disabled)+"</article>";
 }).join("");
 const resolutions=(e.resolutions||[]).map(o=>adventureButton("encounter_finish",o.key,o.label,disabled)).join("");
 const stages=[["search","Search"],["approach","Choose approach"],["task","Carry out task"],["complete","Outcome"]];
 const active=stages.findIndex(x=>x[0]===e.stage);
 const progress=stages.map((x,i)=>"<span class='"+(i===active?"current":i<active?"done":"")+"'"+(i===active?" aria-current='step'":"")+">"+esc(x[1])+"</span>").join("");
 const fallback=e.visual?.fallback||"/static/adventure-office.svg";
 const scene=adventureScene(e.visual,fallback,closed?"Winter encounter outcome":"Illustrated winter encounter",spots);
 const options=closed?"<section class='case-section encounter-outcome encounter-route-"+route+"'><h4>Encounter complete</h4><p class='encounter-route-label'>"+routeSymbols[route]+" "+routeNames[route]+"</p>"+characterDialogue(e.character_profile,e.character,e.outcome,"",e.portrait)+"<p class='adventure-complete'>Souvenir: "+esc(e.souvenir)+"</p></section>":
  "<section class='case-section'>"+characterDialogue(e.character_profile,e.character,e.dialogue||e.opening,"",e.portrait)+(approaches?"<h4>Choose your approach</h4><div class='encounter-route-grid'>"+approaches+"</div>":"")+(e.route_label?"<p class='encounter-route-label encounter-route-"+route+"'>"+routeSymbols[route]+" "+routeNames[route]+" · "+esc(e.route_label)+"</p>":"")+(resolutions?"<h4>Decide what to do</h4><div class='adventure-options'>"+resolutions+"</div>":"")+(e.can_reconsider?adventureButton("encounter_reconsider","today","Choose a different approach",disabled):"")+"</section>";
 const objectsPanel=closed||!search?"":"<details class='environment-accessible'"+(spots?"":" open")+"><summary>Search objects — accessible list</summary><div class='adventure-options'>"+search+"</div></details>";
 return "<header class='adventure-heading'><div><p class='eyebrow'>WINTER ENCOUNTERS · DAY "+day+"</p><h3>"+esc(e.title)+"</h3></div>"+adventureButton("encounter_close","today","Return to location",disabled)+"</header><p>"+esc(e.opening)+"</p><div class='encounter-progress' aria-label='Encounter stages'>"+progress+"</div>"+scene+(!closed?"<p class='subtle'>"+(spots?(e.visual?.closeup?"Inspect the close-up to examine this object.":"Tap or click objects to inspect them. Discovered objects stay illuminated."):"Use the object list to inspect the scene.")+"</p>":"")+objectsPanel+"<p class='adventure-message' role='status' aria-live='polite' tabindex='-1'>"+esc(e.message)+"</p>"+options+"<section class='case-section'><h4>Recorded observations &amp; conversation</h4><ul class='encounter-observations'>"+(observation||"<li>No observations yet.</li>")+"</ul></section>"+(official?"<p class='subtle'>One souvenir per event day. From Day 2, completing the daily encounter earns a 30-second snowball regeneration reduction, subject to the five-minute daily Winter Hustle cap.</p>":"<p class='subtle'>Progress is saved on your character. One honorary souvenir per day is shared with Discord; no official points or prizes.</p>");
}

/* v2.9.10d — optional city trails and server-owned keypads. */
function renderCityTrails(data,disabled,city,hasRegions=false){
 const trails=data.trails||[];
 if(!trails.length)return "";
 const locations=city?.locations||[];
 const locationName=key=>locations.find(x=>x.key===key)?.title||key;
 const local=(data.objects||[]).map(h=>adventureButton("trail_search",h.key,h.label+(h.found?" ✓":""),disabled)).join("");
 const locks=(data.locks||[]).map(l=>"<section class='case-section trail-lock'><h4>"+esc(l.title)+" · Locked</h4><p>"+esc(l.prompt)+"</p>"+renderPuzzleMechanism(l,disabled)+"<p class='subtle' role='status'>"+esc(l.message||"")+"</p></section>").join("");
 const notebook=trails.map(t=>"<article class='trail-card'><h4>"+esc(t.title)+"</h4><p>"+esc(t.hint)+"</p><p>"+esc(t.found.length)+" / "+esc(t.total)+" clues · "+(t.solved?"Solved — secret room unlocked":t.ready?"Ready at "+esc(locationName(t.lock_location)):"Searching")+"</p>"+(t.solved?"<div class='puzzle-unlocked' role='status'>◆ Secret room unlocked"+adventureGraphic(t.open_image,"puzzle-open")+"</div>":"")+(t.found.length?"<ul>"+t.found.map(f=>"<li>"+adventureGraphic(f.image)+"<strong>"+esc(f.label)+"</strong><p>"+esc(f.text)+"</p></li>").join("")+"</ul>":"<p class='subtle'>No clues recovered yet.</p>")+"</article>").join("");
 return "<section class='case-section city-trails'><h4>Treasure trails & secret rooms</h4><p>Follow clues across the city. Secret rooms only appear after a correct solution.</p>"+(local?"<details class='environment-accessible'"+(hasRegions?"":" open")+"><summary>Hidden objects nearby — accessible list</summary><div class='adventure-options'>"+local+"</div></details>":"")+locks+"<div class='trail-notebook'>"+notebook+"</div></section>";
}

/* v2.9.10e — read-only personal archive, no new reward ledger. */
/* v2.9.10f6 — read-only souvenir gallery. Locked cards contain no item identity. */
function renderCollectibleShowcase(book){
 const categories=book.categories||[],items=book.collectibles||[];
 const rarity={dispatch:"Rare",city:"Common",encounter:"Uncommon",secret:"Epic",npc_quest:"Uncommon"};
 const categoryOptions=categories.map(c=>"<option value='"+esc(c.key)+"'>"+esc(c.label)+"</option>").join("");
 const total=categories.reduce((n,c)=>n+Math.max(0,Number(c.total)||0),0);
 const earned=categories.reduce((n,c)=>n+Math.max(0,Number(c.earned)||0),0);
 const groups=categories.map(c=>{
  const owned=items.filter(item=>item.category===c.key);
  const cards=owned.map(item=>{
   const tier=item.rarity||rarity[c.key]||"Common";
   const image=adventureGraphic(item.image,"collectible");
   const index=items.indexOf(item);
   return "<button type='button' class='souvenir-card' data-souvenir-index='"+index+"' data-ownership='collected' data-rarity='"+esc(tier)+"'><span class='souvenir-art'>"+(image||"<span aria-hidden='true'>✦</span>")+"</span><span class='souvenir-copy'><strong>"+esc(item.label)+"</strong><span class='souvenir-tier'>"+esc(tier)+" · Collected</span></span></button>";
  });
  const missing=Math.max(0,Math.min(100,(Number(c.total)||0)-owned.length));
  for(let i=0;i<missing;i++)cards.push("<article class='souvenir-card souvenir-locked' data-ownership='undiscovered' data-rarity=''><span class='souvenir-art' aria-hidden='true'>◆</span><span class='souvenir-copy'><strong>Undiscovered</strong><span>Locked keepsake</span></span></article>");
  return "<section class='casebook-collection' data-souvenir-category='"+esc(c.key)+"'><h4>"+esc(c.label)+" · "+esc(c.earned)+" / "+esc(c.total)+"</h4><div class='souvenir-grid'>"+cards.join("")+"</div></section>";
 }).join("");
 return "<div class='souvenir-showcase'><div class='souvenir-progress'><strong>"+earned+" / "+total+" collected · "+(total?Math.round(100*earned/total):0)+"%</strong><progress max='"+Math.max(1,total)+"' value='"+Math.min(earned,total)+"' aria-label='Collection completion'></progress></div><div class='souvenir-filters'><label>Ownership<select data-souvenir-filter='ownership'><option value='all'>All keepsakes</option><option value='collected'>Collected</option><option value='undiscovered'>Undiscovered</option></select></label><label>Collection<select data-souvenir-filter='category'><option value='all'>All collections</option>"+categoryOptions+"</select></label><label>Rarity<select data-souvenir-filter='rarity'><option value='all'>All rarities</option><option>Common</option><option>Uncommon</option><option>Rare</option><option>Epic</option></select></label></div><p class='subtle'>Rarity describes the collection category; it does not affect rewards.</p><p data-souvenir-empty hidden role='status'>No keepsakes match these filters.</p>"+groups+"<dialog class='souvenir-dialog' aria-labelledby='souvenir-inspection-title'><div data-souvenir-detail></div><form method='dialog'><button type='submit' class='button button-outline'>Close inspection</button></form></dialog></div>";
}
function bindCollectibleShowcase(root,book,previous={}){
 const gallery=root.querySelector?.(".souvenir-showcase");
 if(!gallery)return;
 const ownership=gallery.querySelector("[data-souvenir-filter=ownership]"),category=gallery.querySelector("[data-souvenir-filter=category]"),rarity=gallery.querySelector("[data-souvenir-filter=rarity]");
 for(const [key,select] of Object.entries({ownership,category,rarity})){
  if([...select.options].some(o=>o.value===previous[key]))select.value=previous[key];
 }
 function filter(){
  let visible=0;
  gallery.querySelectorAll("[data-souvenir-category]").forEach(group=>{
   let count=0;
   group.querySelectorAll(".souvenir-card").forEach(card=>{
    card.hidden=!(category.value==="all"||category.value===group.dataset.souvenirCategory)||!(ownership.value==="all"||ownership.value===card.dataset.ownership)||!(rarity.value==="all"||rarity.value===card.dataset.rarity);
    if(!card.hidden)count++;
   });
   group.hidden=count===0;visible+=count;
  });
  gallery.querySelector("[data-souvenir-empty]").hidden=visible!==0;
 }
 gallery.addEventListener("change",filter);
 const dialog=gallery.querySelector("dialog"),detail=gallery.querySelector("[data-souvenir-detail]");
 let trigger=null;
 gallery.addEventListener("click",event=>{
  const button=event.target.closest?.("button[data-souvenir-index]");
  if(!button||!gallery.contains(button))return;
  const item=(book.collectibles||[])[Number(button.dataset.souvenirIndex)];
  if(!item)return;
  trigger=button;
  const categoryLabel=(book.categories||[]).find(c=>c.key===item.category)?.label||"Keepsake";
  detail.innerHTML="<h4 id='souvenir-inspection-title'>"+esc(item.label)+"</h4><div class='souvenir-inspection-art'>"+(adventureGraphic(item.image,"collectible")||"<span aria-hidden='true'>✦</span>")+"</div><p>"+esc(item.description)+"</p><p>"+esc(categoryLabel)+(item.day?" · Day "+esc(item.day):"")+"</p><p>"+esc(button.dataset.rarity)+" · Collected</p>";
  if(!dialog.open)dialog.showModal();
 });
 dialog.addEventListener("close",()=>{trigger?.focus();trigger=null;detail.innerHTML="";});
 filter();
}

function renderCasebook(book,openSections=null){
 if(!book)return "";
 const statuses={solved:"Solved",exhausted:"No attempts remain",unfinished:"Unfinished",open:"Open",completed:"Completed",in_progress:"In progress",upcoming:"Not yet open",locked:"Locked"};
 const status=value=>statuses[value]||String(value||"");
 const progress=book.progress||{};
 const names={mysteries:"Mysteries solved",encounters:"Encounters completed",locations:"Known locations visited",trails:"Trails solved",secret_rooms:"Secret rooms discovered",collectibles:"Collectibles earned"};
 const metrics=Object.entries(names).map(([key,label])=>{
  const item=progress[key]||{done:0},total=Number(item.total),done=Math.max(0,Number(item.done)||0);
  const hasTotal=Number.isFinite(total)&&total>0;
  return "<article class='casebook-metric'><span>"+esc(label)+"</span><strong>"+esc(done)+(hasTotal?" / "+esc(total):"")+"</strong>"+(hasTotal?"<progress value='"+Math.min(done,total)+"' max='"+total+"' aria-label='"+esc(label)+"'></progress>":"")+"</article>";
 }).join("");
 const notes=(items,empty)=>items?.length?"<ul class='casebook-notes'>"+items.map(n=>"<li>"+(n.character?characterPortrait(n.character):adventureGraphic(n.image))+"<strong>"+esc(n.label)+"</strong><p>"+esc(n.text)+(n.selected?" · Selected as proof":"")+"</p></li>").join("")+"</ul>":"<p class='subtle'>"+esc(empty)+"</p>";
 const detail=(key,title,body,defaultOpen=false)=>"<details class='casebook-section' data-book-section='"+esc(key)+"'"+((openSections?openSections.includes(key):defaultOpen)?" open":"")+"><summary>"+esc(title)+"</summary><div class='casebook-section-body'>"+body+"</div></details>";
 const dayFiles=(book.days||[]).map(d=>{
  if(d.status==="upcoming")return "<article class='casebook-locked'><strong>Day "+esc(d.day)+"</strong><span>Opens on day "+esc(d.day)+"</span></article>";
  const m=d.mystery||{},e=d.encounter||{};
  const body="<div class='casebook-daily-grid'><article><h4>"+esc(m.title)+"</h4><p class='casebook-state'>"+esc(status(m.status))+" · "+esc((m.evidence||[]).length)+" / "+esc(m.clues_total)+" clues · "+esc(m.attempts)+" / "+esc(m.max_attempts)+" accusations</p><h5>Recovered evidence</h5>"+notes(m.evidence,"No evidence recovered.")+"<h5>Interview notes · "+esc((m.interviews||[]).length)+" / "+esc(m.interviews_total)+"</h5>"+notes(m.interviews,"No interviews recorded.")+"<p>"+(m.puzzle_solved?"Puzzle solved":"Puzzle not completed")+"</p>"+(m.conclusion?"<p class='adventure-complete'>"+esc(m.conclusion)+"</p>"+(m.culprit?characterDialogue(m.culprit,m.culprit.name,"Culprit revealed."):""):"")+"</article><article><h4>"+esc(e.title)+"</h4><p class='casebook-state'>"+esc(status(e.status))+"</p><p>Initial observations: "+esc(e.observations)+" / 2</p>"+notes(e.notes,"No observations recorded.")+(e.route?"<p>Approach: "+esc(e.route)+"</p>":"")+(e.outcome_image?adventureGraphic(e.outcome_image,"encounter-outcome"):"")+(e.outcome?(e.character?characterDialogue(e.character,e.character.name,e.outcome):"<p>"+esc(e.outcome)+"</p>"):"")+(e.souvenir?"<p class='adventure-complete'>Souvenir: "+esc(e.souvenir)+"</p>":"")+(d.secret?"<h5>"+esc(d.secret.title)+"</h5><p>Secret souvenir: "+esc(d.secret.souvenir)+"</p>":"<p class='subtle'>Secret encounter not collected.</p>")+"</article></div>";
  return detail("day_"+d.day,"Day "+d.day+" · "+(d.status==="current"?"Today":"Archive")+" · "+status(m.status),body,d.status==="current");
 }).join("");
 const locations=(book.locations||[]).map(l=>"<li>"+adventureGraphic(l.image,"location")+"<strong>"+esc(l.title)+"</strong><span>"+esc(l.visited?"Visited":l.status==="locked"?"Locked":"Not visited")+(l.secret?" · Secret room":"")+"</span></li>").join("");
 const trails=(book.trails||[]).map(t=>"<article class='trail-card'><h4>"+esc(t.title)+"</h4><p>"+esc(t.found.length)+" / "+esc(t.total)+" clues · "+(t.solved?"Solved":"Unfinished")+"</p>"+(t.solved?adventureGraphic(t.open_image,"puzzle-open"):"")+notes(t.found,"No clues recovered.")+"</article>").join("");
 const groups=(book.quest_interface?adventureGraphic(book.quest_interface.showcase,"quest-showcase"):"")+renderCollectibleShowcase(book);
 return "<header class='adventure-heading'><div><p class='eyebrow'>YOUR WINTER UNDERWORLD ARCHIVE</p><h3>Casebook & Collectibles</h3></div><span class='pill'>PERSONAL RECORD</span></header><p>Review your discoveries, shared investigations and souvenirs. Earlier daily files are read-only. Undiscovered secrets remain hidden.</p><div class='casebook-metrics'>"+metrics+"</div>"+detail("daily","Daily casebook",dayFiles)+detail("city","City atlas & treasure trails","<p>Opening dispatch: "+(book.dispatch?"Solved":"Unfinished")+"</p><h4>Known locations</h4><ul class='casebook-locations'>"+locations+"</ul><h4>Treasure trails</h4><div class='trail-notebook'>"+(trails||"<p>No trails open yet.</p>")+"</div>")+(Array.isArray(book.npc_quests)?detail("npc_quests","Neighbourhood favours",renderNPCQuestJournal(book.npc_quests,true,true,book.quest_interface)):"")+(Array.isArray(book.rumours)?detail("rumours","Rumours & secrets",renderRumourNotebook(book.rumours,true,true)):"")+detail("collection","Collectible showcase",groups,true)+"<p class='subtle'>One daily outcome counts as one slot. These are honorary keepsakes, not official scores, currency or prizes.</p>";
}
function showCasebook(book,owner){
 const root=el("casebookContent");if(!root)return;
 if(!book||!owner){delete root.pendingCasebook;root.querySelector?.("dialog[open]")?.close();root.innerHTML="";root.hidden=true;root.dataset.owner="";root.dataset.renderKey="";return}
 const key=JSON.stringify(book);
 if(root.dataset.owner===String(owner)&&root.dataset.renderKey===key){delete root.pendingCasebook;return;}
 const current=root.querySelector?.("dialog[open]");
 if(current&&root.dataset.owner===String(owner)){
  root.pendingCasebook={book,owner};
  if(!current.dataset.refreshBound){current.dataset.refreshBound="1";current.addEventListener("close",()=>{
   delete current.dataset.refreshBound;
   const pending=root.pendingCasebook;delete root.pendingCasebook;
   if(pending&&root.dataset.owner===String(pending.owner))showCasebook(pending.book,pending.owner);
  },{once:true});}
  return;
 }
 delete root.pendingCasebook;
 const open=root.dataset.owner===String(owner)?[...root.querySelectorAll("details[data-book-section][open]")].map(x=>x.dataset.bookSection):null;
 const previous={};
 if(root.dataset.owner===String(owner))root.querySelectorAll("[data-souvenir-filter]").forEach(s=>previous[s.dataset.souvenirFilter]=s.value);
 if(root.dataset.owner!==String(owner))root.querySelector?.("dialog[open]")?.close();
 root.dataset.owner=String(owner);root.dataset.renderKey=key;
 root.hidden=false;root.innerHTML=renderCasebook(book,open);
 bindCollectibleShowcase(root,book,previous);
 const panel=el("page-activities");
 if(panel?.dataset.workspace)applySnowfallWorkspace("activities",panel.dataset.workspace);
}

/* v2.9.8a — five shared arcade games, with server-owned puzzle sessions. */
const ARCADE_ART=Object.freeze(Object.fromEntries(["gallery","safe","snowman","catch","trivia"].map(k=>[k,"/art/v290/arcade/"+k+".webp"])));
function returnToArcadeHub(){
 if(hubAllowed()){
  void loadArcadeHub();
  el("arcadeHub")?.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
 }
}
function arcadeAllowed(){
 return !!(S.session&&S.me?.registered&&S.arcade&&String(S.arcade.player_id)===String(S.session.player_id));
}
function arcadeButton(action,value,label,disabled=false){
 return "<button type='button' class='button button-outline' data-arcade='"+esc(action)+"' data-value='"+esc(value)+"'"+(disabled?" disabled":"")+">"+esc(label)+"</button>";
}
function showArcade(){
 const lobby=el("arcadeLobby"),runNode=el("arcadeRun"),stamps=el("arcadeStamps"),board=el("arcadeBoard");
 if(!lobby||!runNode||!stamps||!board)return;
 const a=arcadeAllowed()?S.arcade:null;
 if(a)mountArcadeHub();
 const locked=!!(S.busy||S.privatePending||!S.privateFresh||a?.phase!=="live"||!hasPlayIdentity(S.session,S.config));
 txt("arcadeStatus",!S.session?"Sign in to play.":!S.me?.registered?"Register at Headquarters to play.":!a?"Refresh to load your arcade.":("Day "+(a.day??"—")+" / 7 · "+String(a.phase).toUpperCase()+(S.config?.official_game?" · Competitive Arcade":" · Website practice")));
 el("arcadeRefresh").disabled=!!(S.busy||S.privatePending);
 el("arcadeBoardRefresh").disabled=!a||S.busy||S.privatePending;
 if(!a){if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.dispose();S.arcadePracticeRuntime=null;S.arcadePractice=null;el("arcadePractice")?.classList.add("hidden");if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.dispose();S.arcadeGalleryRuntime=null;S.arcadeGallery=null;el("arcadeGallery")?.classList.add("hidden");if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.dispose();S.arcadeSafeRuntime=null;S.arcadeSafe=null;el("arcadeSafe")?.classList.add("hidden");if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.dispose();S.arcadeSnowmanRuntime=null;S.arcadeSnowman=null;el("arcadeSnowman")?.classList.add("hidden");if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.dispose();S.arcadeCatchRuntime=null;S.arcadeCatch=null;el("arcadeCatch")?.classList.add("hidden");if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.dispose();S.arcadeTriviaRuntime=null;S.arcadeTrivia=null;el("arcadeTrivia")?.classList.add("hidden");if(S.arcadeHubRuntime)S.arcadeHubRuntime.dispose();S.arcadeHubRuntime=null;S.arcadeHub=null;S.arcadeHubSeq++;S.arcadeHubPending=false;el("arcadeHub")?.classList.add("hidden");lobby.innerHTML="";stamps.innerHTML="";board.innerHTML="";runNode.classList.add("hidden");runNode.innerHTML="";return}
 const run=!S.config?.official_game&&S.arcadeRun&&S.arcadeRun.day===a.day&&ARCADE_ART[S.arcadeRun.mode]?S.arcadeRun:null;
 runNode.classList.toggle("hidden",!run);
 if(run){
  const round=run.current;
  const choices=Array.isArray(round?.choices)?round.choices:[];
  runNode.innerHTML="<img class='arcade-run-art' src='"+ARCADE_ART[run.mode]+"' alt=''><div class='arcade-run-copy'><p class='eyebrow'>"+esc(run.title)+" · Run "+fmt(run.attempt)+"</p><h3>"+(run.finished?"Run complete!":"Round "+fmt(round?.index)+" / "+fmt(run.total_rounds))+"</h3><div class='arcade-meter' aria-label='Score'><span style='width:"+Math.max(0,Math.min(100,Number(run.score)||0))+"%'></span></div><p><strong>"+fmt(run.score)+" / 100</strong> arcade points</p>"+(run.feedback?"<p class='arcade-feedback' role='status'>"+esc(run.feedback)+"</p>":"")+(run.finished?"<p>Personal records and stamps are saved to your shared passport.</p>":"<p class='arcade-prompt'>"+esc(round?.prompt)+"</p><div class='arcade-choices'>"+choices.map(v=>arcadeButton("move",v,v,locked)).join("")+"</div>")+"</div>";
 }
 else runNode.innerHTML="";
 const records=Array.isArray(a.records)?a.records:[];
 const practiceHubLive=!!(S.config?.hub_v299f_enabled&&S.arcadeHub&&!S.arcadeHubError);
 lobby.innerHTML=(a.games||[]).filter(g=>ARCADE_ART[g.key]).map(g=>{
  const r=records.find(x=>x.mode===g.key)||{},used=Number(r.attempts_today||0),cap=Number(a.daily_cap||3);
  const canResume=!!r.active_id;
  return "<article class='arcade-card'><img src='"+ARCADE_ART[g.key]+"' alt='' loading='lazy'><div><p class='eyebrow'>"+fmt(g.rounds)+" rounds · "+esc(g.award_name)+"</p><h3>"+esc(g.title)+"</h3><p>"+esc(g.description)+"</p><p>Personal best: <strong>"+fmt(r.personal_best)+" / 100</strong> · "+fmt(r.games_played)+" finished</p><p>"+fmt(used)+" / "+fmt(cap)+" starts used today</p>"+arcadeButton("start",g.key,canResume?"Resume game":used>=cap?"Daily limit reached":"Play game",locked||(!canResume&&used>=cap))+
  (practiceHubLive?"":arcadeButton("practice",g.key,S.config?.interactive_arcade_enabled?"Interactive practice · free":"Interactive practice · coming soon",!S.config?.interactive_arcade_enabled||S.busy||S.privatePending||!S.privateFresh||!hasPlayIdentity(S.session,S.config)))+(practiceHubLive?"":(g.key==="gallery"?arcadeButton("gallery-full",g.key,S.config?.gallery_v299a_enabled?(S.config?.official_game?"Play full Target Gallery · practice":"Play full Target Gallery · QA"):"Full Target Gallery · coming soon",!S.config?.gallery_v299a_enabled||locked):"")+(g.key==="safe"?arcadeButton("safe-full",g.key,S.config?.safe_v299b_enabled?"Crack the Frozen Safe · QA":"Frozen Safecracker · coming soon",!S.config?.safe_v299b_enabled||locked):"")+(g.key==="snowman"?arcadeButton("snowman-full",g.key,S.config?.snowman_v299c_enabled?"Build a Snowman · QA":"Snowman Builder · coming soon",!S.config?.snowman_v299c_enabled||locked):"")+(g.key==="catch"?arcadeButton("catch-full",g.key,S.config?.catch_v299d_enabled?"Play Snowflake Catch · QA":"Full Snowflake Catch · coming soon",!S.config?.catch_v299d_enabled||locked):"")+(g.key==="trivia"?arcadeButton("trivia-full",g.key,S.config?.trivia_v299e_enabled?"Play Christmas Trivia · QA":"Full Christmas Trivia · coming soon",!S.config?.trivia_v299e_enabled||locked):""))+"</div></article>";
 }).join("");
 const collected=new Set(a.stamps||[]);
 stamps.innerHTML=Object.entries(a.stamp_labels||{}).map(([key,name])=>"<div class='arcade-stamp"+(collected.has(key)?" earned":"")+"'><span>"+(collected.has(key)?"✓":"◇")+"</span> "+esc(name)+"</div>").join("");
 renderArcadeBoard();
}

/* v2.9.9f — one read-only web-practice hub, never Classic gameplay ledger. */
const FULL_ARCADE_HUB=Object.freeze({
 gallery:{path:"gallery",flag:"gallery_v299a_enabled",state:"arcadeGallery",
  mount:mountArcadeGallery,reconcile:reconcileGalleryPending},
 safe:{path:"safecracker",flag:"safe_v299b_enabled",state:"arcadeSafe",
  mount:mountArcadeSafe,reconcile:reconcileSafePending},
 snowman:{path:"snowman",flag:"snowman_v299c_enabled",state:"arcadeSnowman",
  mount:mountArcadeSnowman,reconcile:reconcileSnowmanPending},
 catch:{path:"catch",flag:"catch_v299d_enabled",state:"arcadeCatch",
  mount:mountArcadeCatch,reconcile:reconcileCatchPending},
 trivia:{path:"trivia",flag:"trivia_v299e_enabled",state:"arcadeTrivia",
  mount:mountArcadeTrivia,reconcile:reconcileTriviaPending},
});
function hubAllowed(){
 return !!(S.config?.hub_v299f_enabled&&window.SnowfallArcadeHubV299f&&
  arcadeAllowed()&&hasPlayIdentity(S.session,S.config));
}
function openClassicArcade(){
 const classic=el("arcadeClassic");
 if(!classic)return;
 classic.open=true;
 classic.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
 classic.querySelector("summary")?.focus({preventScroll:true});
}
async function launchArcadeHubGame(key){
 const spec=Object.hasOwn(FULL_ARCADE_HUB,key)?FULL_ARCADE_HUB[key]:null;
 if(!hubAllowed()||!spec||!S.config?.[spec.flag]||S.busy||S.privatePending||
    !S.privateFresh||S.arcade?.phase!=="live")
  throw Error("That game is not ready for this player.");
 const owner=arcadeOwner();
 // An existing, server-owned paused game is automatically reused by start().
 const view=await post("/v1/game/arcade/"+spec.path+"/start",{competitive:S.config?.official_game===true},true);
 ensureArcadeOwner(owner);
 if(view.mode!==key||typeof view.session_id!=="string")
  throw Error("Unexpected game session. Refresh the arcade.");
 S[spec.state]=view;
 spec.reconcile(view);
 spec.mount();
 // Update saved/playing state without resetting this mini-game.
 void loadArcadeHub();
}
function mountArcadeHub(){
 const root=el("arcadeHub");
 if(!root)return;
 if(!hubAllowed()){
  if(S.arcadeHubRuntime)S.arcadeHubRuntime.dispose();
  S.arcadeHubRuntime=null;root.classList.add("hidden");return;
 }
 if(!S.arcadeHubRuntime){
  S.arcadeHubRuntime=window.SnowfallArcadeHubV299f.mount({
   root,onLaunch:launchArcadeHubGame,onRefresh:loadArcadeHub,official:!!S.config?.official_game,
   onClassic:openClassicArcade,
  });
 }
 if(S.arcadeHub&&String(S.arcadeHub.player_id)===String(S.session?.player_id)){
  try{S.arcadeHubRuntime.update(S.arcadeHub)}
  catch(e){S.arcadeHubError=e;S.arcadeHubRuntime.setError(e)}
 }
 if(S.arcadeHubError)S.arcadeHubRuntime.setError(S.arcadeHubError);
}
async function loadArcadeHub(){
 if(!hubAllowed())return;
 if(S.arcadeHubPending)return;
 const id=String(S.session.player_id),sequence=++S.arcadeHubSeq;
 S.arcadeHubPending=true;
 mountArcadeHub();S.arcadeHubRuntime?.setLoading(true);
 try{
  const hub=await get("/v1/game/arcade/hub");
  if(sequence!==S.arcadeHubSeq||id!==String(S.session?.player_id))return;
  if(hub.player_id!==id||hub.version!=="2.9.9f"||
     !Array.isArray(hub.modes)||hub.modes.length!==5)
   throw Error("Practice records did not match your signed-in character.");
  S.arcadeHub=hub;S.arcadeHubError=null;
  S.arcadeHubRuntime?.update(hub);
  if(!S.arcadeHubClassicInitialised){
   S.arcadeHubClassicInitialised=true;
   if(!S.config?.official_game&&!S.arcadeRun)el("arcadeClassic").open=false;
  }
  showArcade();
 }catch(e){
  if(sequence!==S.arcadeHubSeq||id!==String(S.session?.player_id))return;
  S.arcadeHubError=e;
  S.arcadeHubRuntime?.setError(e);
  // Keep all previous full-game buttons as a fallback if the hub fails.
  showArcade();
 }finally{
  if(sequence===S.arcadeHubSeq){
   S.arcadeHubPending=false;
   if(!S.arcadeHubError)S.arcadeHubRuntime?.setLoading(false);
  }
 }
}
function renderArcadeBoard(){
 const root=el("arcadeBoard");if(!root||!arcadeAllowed())return;
 const b=S.arcadeBoard;
 if(!b){root.textContent="Choose a game and period to view the rankings.";return}
 const row=(label,detail)=>"<div class='activity-line'><strong>"+esc(label)+"</strong><span>"+esc(detail)+"</span></div>";
 root.innerHTML="<div class='arcade-boards'><div><h4>Player high scores</h4>"+((b.players||[]).map((p,i)=>row((i+1)+". "+p.name+" · "+p.city,fmt(p.best)+(b.mode==="all"?" / 500 · ":" / 100 · ")+fmt(p.games)+" runs")).join("")||"<p>No finished runs yet.</p>")+"</div><div><h4>City Cup · all games</h4>"+((b.cities||[]).map((c,i)=>row((i+1)+". "+c.city,fmt(c.score)+" · "+fmt(c.players)+" players")).join("")||"<p>No city records yet.</p>")+"</div></div>";
}
async function loadArcadeBoard(){
 if(!arcadeAllowed()||S.busy||S.privatePending)return;
 const seq=++S.arcadeBoardSeq,identity=String(S.session.player_id),mode=el("arcadeBoardMode").value,daily=el("arcadeBoardPeriod").value==="daily";
 S.arcadeBoard=null;txt("arcadeBoard","Loading rankings…");
 try{
  const b=await get("/v1/game/arcade/board?mode="+encodeURIComponent(mode)+"&daily="+daily);
  if(seq!==S.arcadeBoardSeq||identity!==String(S.session?.player_id))return;
  if(b.mode!==mode||b.daily!==daily)throw Error("Unexpected arcade rankings");
  S.arcadeBoard=b;renderArcadeBoard();
 }catch(e){if(seq===S.arcadeBoardSeq)txt("arcadeBoard",e.message)}
}
// v2.9.9 isolated canvas drills: no social-arcade attempts or records are touched.
function mountArcadePractice(){
 const root=el("arcadePractice");
 if(!root||!S.arcadePractice||!window.SnowfallArcadeV299)return;
 if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.dispose();
 if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.pause();
 if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.pause();
 if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.pause();
 if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.pause();
 if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.pause();
 S.arcadePracticeRuntime=window.SnowfallArcadeV299.mount({
  root,session:S.arcadePractice,
  save:async body=>{
   const result=await post("/v1/game/arcade/practice/save",body,true);
   S.arcadePractice=result;
   return result;
  },
  onExit:()=>{
   S.arcadePracticeRuntime=null;root.classList.add("hidden");root.innerHTML="";
   S.arcadePractice=null;returnToArcadeHub();
  }
 });
 root.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
}
/* v2.9.9a: independent, server-verified interactive practice gallery.
   Never modifies the classic Discord arcade passport or daily starts. */
function reconcileGalleryPending(view){
 const prefix=String(S.session?.player_id)+"|/v1/game/arcade/gallery/shot|";
 let changed=false;
 for(const key of S.pendingActions.keys()){
  if(!key.startsWith(prefix))continue;
  try{
   const body=JSON.parse(key.slice(prefix.length));
   if((body.session_id!==view.session_id||body.shot_index<view.shots_used)){
    S.pendingActions.delete(key);changed=true;
   }
  }catch{}
 }
 if(changed)savePending();
}
function mountArcadeGallery(){
 const owner=arcadeOwner();ensureArcadeOwner(owner);
 const root=el("arcadeGallery");
 if(!root||!S.arcadeGallery||!window.SnowfallGalleryV299a)return;
 if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.dispose();
 if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.pause();
 if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.pause();
 if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.pause();
 if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.pause();
 if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.pause();
 const accepted=view=>{ensureArcadeOwner(owner);S.arcadeGallery=view;reconcileGalleryPending(view);return view};
 S.arcadeGalleryRuntime=window.SnowfallGalleryV299a.mount({
  root,session:S.arcadeGallery,
  start:async()=>accepted(await post("/v1/game/arcade/gallery/start",{competitive:S.config?.official_game===true},true)),
  control:async(session_id,action)=>accepted(await post("/v1/game/arcade/gallery/control",{session_id,action},true)),
  shot:async body=>accepted(await post("/v1/game/arcade/gallery/shot",body,true,true)),
  refresh:async session_id=>accepted(await get("/v1/game/arcade/gallery/session/"+encodeURIComponent(session_id))),
  fetchRecord:async()=>get("/v1/game/arcade/gallery/record"),
  onExit:()=>{if(!isArcadeOwner(owner))return;S.arcadeGalleryRuntime=null;S.arcadeGallery=null;root.classList.add("hidden");root.innerHTML="";returnToArcadeHub()}
 });
 root.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
}
/* v2.9.9b isolated Frozen Safecracker — no changes to Discord choice games. */
function reconcileSafePending(view){
 const prefix=String(S.session?.player_id)+"|/v1/game/arcade/safecracker/move|";
 let recovered=null,changed=false;
 for(const key of S.pendingActions.keys()){
  if(!key.startsWith(prefix))continue;
  try{
   const body=JSON.parse(key.slice(prefix.length));
   if(body.session_id!==view.session_id||body.action_seq<view.action_seq){
    S.pendingActions.delete(key);changed=true;
   }else if(body.action_seq===view.action_seq&&
    ["turn","set"].includes(body.action)&&Number.isInteger(body.ticks)){
    recovered=body;
   }
  }catch{}
 }
 if(changed)savePending();
 return recovered;
}
function mountArcadeSafe(){
 const owner=arcadeOwner();ensureArcadeOwner(owner);
 const root=el("arcadeSafe");
 if(!root||!S.arcadeSafe||!window.SnowfallSafecrackerV299b)return;
 if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.dispose();
 if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.pause();
 if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.pause();
 if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.pause();
 if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.pause();
 if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.pause();
 const accepted=view=>{ensureArcadeOwner(owner);S.arcadeSafe=view;reconcileSafePending(view);return view};
 S.arcadeSafeRuntime=window.SnowfallSafecrackerV299b.mount({
  root,session:S.arcadeSafe,
  recoveredAction:reconcileSafePending(S.arcadeSafe),
  start:async()=>accepted(await post("/v1/game/arcade/safecracker/start",{competitive:S.config?.official_game===true},true)),
  control:async(session_id,action)=>accepted(await post(
   "/v1/game/arcade/safecracker/control",{session_id,action},true)),
  move:async body=>accepted(await post("/v1/game/arcade/safecracker/move",body,true,true)),
  refresh:async session_id=>accepted(await get(
   "/v1/game/arcade/safecracker/session/"+encodeURIComponent(session_id))),
  fetchRecord:async()=>get("/v1/game/arcade/safecracker/record"),
  onExit:()=>{if(!isArcadeOwner(owner))return;S.arcadeSafeRuntime=null;S.arcadeSafe=null;
   root.classList.add("hidden");root.innerHTML="";returnToArcadeHub()}
 });
 root.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
}
/* v2.9.9c: Snowman Builder is isolated from Discord competition. */
function reconcileSnowmanPending(view){
 const prefix=String(S.session?.player_id)+"|/v1/game/arcade/snowman/place|";
 let recovered=null,changed=false;
 for(const key of S.pendingActions.keys()){
  if(!key.startsWith(prefix))continue;
  try{
   const body=JSON.parse(key.slice(prefix.length));
   if(body.session_id!==view.session_id||body.action_seq<view.action_seq){
    S.pendingActions.delete(key);changed=true;
   }else if(body.action_seq===view.action_seq&&
    /^[a-z_]{3,24}$/.test(body.piece_id)&&
    Number.isInteger(body.x)&&Number.isInteger(body.y)){
    recovered=body;
   }
  }catch{}
 }
 if(changed)savePending();
 return recovered;
}
function mountArcadeSnowman(){
 const owner=arcadeOwner();ensureArcadeOwner(owner);
 const root=el("arcadeSnowman");
 if(!root||!S.arcadeSnowman||!window.SnowfallSnowmanV299c)return;
 if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.dispose();
 if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.pause();
 if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.pause();
 if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.pause();
 if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.pause();
 if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.pause();
 const accepted=view=>{
  ensureArcadeOwner(owner);S.arcadeSnowman=view;reconcileSnowmanPending(view);return view;
 };
 S.arcadeSnowmanRuntime=window.SnowfallSnowmanV299c.mount({
  root,session:S.arcadeSnowman,
  recoveredAction:reconcileSnowmanPending(S.arcadeSnowman),
  start:async()=>accepted(await post("/v1/game/arcade/snowman/start",{competitive:S.config?.official_game===true},true)),
  control:async(session_id,action)=>accepted(await post(
   "/v1/game/arcade/snowman/control",{session_id,action},true)),
  place:async body=>accepted(await post("/v1/game/arcade/snowman/place",body,true,true)),
  refresh:async session_id=>accepted(await get(
   "/v1/game/arcade/snowman/session/"+encodeURIComponent(session_id))),
  fetchRecord:async()=>get("/v1/game/arcade/snowman/record"),
  onExit:()=>{if(!isArcadeOwner(owner))return;S.arcadeSnowmanRuntime=null;S.arcadeSnowman=null;
   root.classList.add("hidden");root.innerHTML="";returnToArcadeHub()}
 });
 root.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
}
/* v2.9.9d — separate, speed-limited Snowflake Catch with replay recovery. */
function reconcileCatchPending(view){
 const prefix=String(S.session?.player_id)+"|/v1/game/arcade/catch/update|";
 let recovered=null,changed=false;
 for(const key of S.pendingActions.keys()){
  if(!key.startsWith(prefix))continue;
  try{
   const body=JSON.parse(key.slice(prefix.length));
   if(body.session_id!==view.session_id||body.action_seq<view.action_seq){
    S.pendingActions.delete(key);changed=true;
   }else if(body.action_seq===view.action_seq&&
            Number.isInteger(body.x)&&body.x>=66&&body.x<=574){
    recovered=body;
   }
  }catch{}
 }
 if(changed)savePending();
 return recovered;
}
function mountArcadeCatch(){
 const owner=arcadeOwner();ensureArcadeOwner(owner);
 const root=el("arcadeCatch");
 if(!root||!S.arcadeCatch||!window.SnowfallCatchV299d)return;
 if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.dispose();
 if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.pause();
 if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.pause();
 if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.pause();
 if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.pause();
 if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.pause();
 const accepted=view=>{ensureArcadeOwner(owner);S.arcadeCatch=view;reconcileCatchPending(view);return view};
 S.arcadeCatchRuntime=window.SnowfallCatchV299d.mount({
  root,session:S.arcadeCatch,
  recoveredAction:reconcileCatchPending(S.arcadeCatch),
  start:async()=>accepted(await post("/v1/game/arcade/catch/start",{competitive:S.config?.official_game===true},true)),
  control:async(session_id,action)=>accepted(await post(
   "/v1/game/arcade/catch/control",{session_id,action},true)),
  update:async body=>accepted(await post("/v1/game/arcade/catch/update",body,true,true)),
  refresh:async session_id=>accepted(await get(
   "/v1/game/arcade/catch/session/"+encodeURIComponent(session_id))),
  fetchRecord:async()=>get("/v1/game/arcade/catch/record"),
  onExit:()=>{if(!isArcadeOwner(owner))return;S.arcadeCatchRuntime=null;S.arcadeCatch=null;
   root.classList.add("hidden");root.innerHTML="";returnToArcadeHub()}
 });
 root.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
}
/* v2.9.9e — Christmas Trivia reuses the Arcade 2.0 scene and official login. */
function reconcileTriviaPending(view){
 const prefix=String(S.session?.player_id)+"|/v1/game/arcade/trivia/answer|";
 let recovered=null,changed=false;
 for(const key of S.pendingActions.keys()){
  if(!key.startsWith(prefix))continue;
  try{
   const body=JSON.parse(key.slice(prefix.length));
   if(body.session_id!==view.session_id||body.step<view.step){
    S.pendingActions.delete(key);changed=true;
   }else if(body.step===view.step&&
    typeof body.answer==="string"&&body.answer.length<=64){
    recovered=body;
   }
  }catch{}
 }
 if(changed)savePending();
 return recovered;
}
function mountArcadeTrivia(){
 const owner=arcadeOwner();ensureArcadeOwner(owner);
 const root=el("arcadeTrivia");
 if(!root||!S.arcadeTrivia||!window.SnowfallTriviaV299e)return;
 if(S.arcadeTriviaRuntime)S.arcadeTriviaRuntime.dispose();
 if(S.arcadePracticeRuntime)S.arcadePracticeRuntime.pause();
 if(S.arcadeGalleryRuntime)S.arcadeGalleryRuntime.pause();
 if(S.arcadeSafeRuntime)S.arcadeSafeRuntime.pause();
 if(S.arcadeSnowmanRuntime)S.arcadeSnowmanRuntime.pause();
 if(S.arcadeCatchRuntime)S.arcadeCatchRuntime.pause();
 const accepted=view=>{ensureArcadeOwner(owner);S.arcadeTrivia=view;reconcileTriviaPending(view);return view};
 S.arcadeTriviaRuntime=window.SnowfallTriviaV299e.mount({
  root,session:S.arcadeTrivia,
  recoveredAction:reconcileTriviaPending(S.arcadeTrivia),
  start:async()=>accepted(await post("/v1/game/arcade/trivia/start",{competitive:S.config?.official_game===true},true)),
  control:async(session_id,action)=>accepted(await post(
   "/v1/game/arcade/trivia/control",{session_id,action},true)),
  answer:async body=>accepted(await post("/v1/game/arcade/trivia/answer",body,true,true)),
  refresh:async session_id=>accepted(await get(
   "/v1/game/arcade/trivia/session/"+encodeURIComponent(session_id))),
  fetchRecord:async()=>get("/v1/game/arcade/trivia/record"),
  onExit:()=>{if(!isArcadeOwner(owner))return;S.arcadeTriviaRuntime=null;S.arcadeTrivia=null;
   root.classList.add("hidden");root.innerHTML="";returnToArcadeHub()}
 });
 root.scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"});
}
function bindArcade(){
 const page=el("page-arcade");if(!page)return;
 el("arcadeRefresh").onclick=()=>{if(registered()&&!S.busy&&!S.privatePending)void loadPrivate().catch(e=>notice(e.message,"error"))};
 el("arcadeBoardRefresh").onclick=()=>void loadArcadeBoard();
 for(const id of ["arcadeBoardMode","arcadeBoardPeriod"])el(id).onchange=()=>{S.arcadeBoardSeq++;S.arcadeBoard=null;renderArcadeBoard()};
 page.addEventListener("click",event=>{
  const b=event.target.closest("button[data-arcade]");
  if(!b||b.disabled||!registered()||!arcadeAllowed()||S.busy||S.privatePending)return;
  const a=S.arcade,action=b.dataset.arcade,value=b.dataset.value;
  const owner=arcadeOwner();
  if(action==="trivia-full"&&value==="trivia"&&S.config?.trivia_v299e_enabled){
   act(async()=>{
    const view=await post("/v1/game/arcade/trivia/start",{competitive:S.config?.official_game===true},true);
    ensureArcadeOwner(owner);
    S.arcadeTrivia=view;reconcileTriviaPending(view);mountArcadeTrivia();
    notice("Christmas Trivia ready — unwrap 15 festive challenges!","success");
   });
  }else if(action==="catch-full"&&value==="catch"&&S.config?.catch_v299d_enabled){
   act(async()=>{
    const view=await post("/v1/game/arcade/catch/start",{competitive:S.config?.official_game===true},true);
    ensureArcadeOwner(owner);
    S.arcadeCatch=view;reconcileCatchPending(view);mountArcadeCatch();
    notice("Snowflake Catch ready — avoid hazards, catch falling bonuses!","success");
   });
  }else if(action==="snowman-full"&&value==="snowman"&&S.config?.snowman_v299c_enabled){
   act(async()=>{
    const view=await post("/v1/game/arcade/snowman/start",{competitive:S.config?.official_game===true},true);
    ensureArcadeOwner(owner);
    S.arcadeSnowman=view;reconcileSnowmanPending(view);mountArcadeSnowman();
    notice("Snowman Builder ready — drag parts onto the blueprints!","success");
   });
  }else if(action==="safe-full"&&value==="safe"&&S.config?.safe_v299b_enabled){
   act(async()=>{
    const view=await post("/v1/game/arcade/safecracker/start",{competitive:S.config?.official_game===true},true);
    ensureArcadeOwner(owner);
    S.arcadeSafe=view;reconcileSafePending(view);mountArcadeSafe();
    notice("Frozen Safecracker ready: clockwise, anticlockwise, clockwise!","success");
   });
  }else if(action==="gallery-full"&&value==="gallery"&&S.config?.gallery_v299a_enabled){
   act(async()=>{
    const view=await post("/v1/game/arcade/gallery/start",{competitive:S.config?.official_game===true},true);
    ensureArcadeOwner(owner);
    S.arcadeGallery=view;reconcileGalleryPending(view);mountArcadeGallery();
    notice(S.config?.official_game?"Target Gallery ready — competitive scoring.":"Target Gallery ready — 3 waves, 45 seconds, practice-only scoring.","success");
   });
  }else if(action==="practice"&&ARCADE_ART[value]){
   act(async()=>{
    const practice=await post("/v1/game/arcade/practice/start",{mode:value},true);
    ensureArcadeOwner(owner);
    S.arcadePractice=practice;
    mountArcadePractice();
    notice("Unranked interactive practice ready. No daily start used.","success");
   });
  }else if(action==="start"&&ARCADE_ART[value]){
   const record=a.records.find(r=>r.mode===value);if(!record)return;
   act(async()=>{
    const run=record.active_id?await get("/v1/game/arcade/session/"+encodeURIComponent(record.active_id)):
      await post("/v1/game/arcade/start",{mode:value,day:a.day,attempts_today:record.attempts_today},true);
    ensureArcadeOwner(owner);
    S.arcadeRun=run;S.arcadeBoard=null;el("arcadeRun").classList.remove("hidden");
    notice(run.finished?"Run already completed.":"Arcade run ready.","success");
   }).then(()=>{if(S.arcadeRun&&el("page-arcade").classList.contains("active"))el("arcadeRun").scrollIntoView({block:"start",behavior:motionEnabled()?"smooth":"auto"})});
  }else if(action==="move"&&S.arcadeRun&&!S.arcadeRun.finished&&S.arcadeRun.current?.choices?.includes(value)){
   const body={session_id:S.arcadeRun.session_id,step:S.arcadeRun.step,choice:value};
   act(async()=>{
    const result=await post("/v1/game/arcade/move",body,true,true);
    ensureArcadeOwner(owner);
    S.arcadeRun=result.session;S.arcadeBoard=null;notice(result.feedback||"Turn recorded.","success");
   });
  }
  showArcade();
 });
}

function reconcileArcadeMoves(run){
 const prefix=String(S.session?.player_id)+"|/v1/game/arcade/move|";
 let changed=false;
 for(const key of S.pendingActions.keys()){
  if(!key.startsWith(prefix))continue;
  try{const b=JSON.parse(key.slice(prefix.length));if(b.session_id===run.session_id&&b.step<run.step){S.pendingActions.delete(key);changed=true}}catch{}
 }
 if(changed)savePending();
}

/* v2.9.8b — read-only community dispatch. No message relay. */
function showCommunity(){
 const c=S.community,root=el("communityCities");if(!root)return;
 el("communityRefresh").disabled=S.communityPending;
 txt("communityStatus",S.communityPending?"Refreshing verified dispatch…":S.communityStale?"Update unavailable — "+(c?"showing last known community totals.":"retry when connected."):!c?"The streets are awaiting a dispatch.":("Day "+(c.day??"—")+" / 7 · "+String(c.phase).toUpperCase()+" · "+c.theme));
 if(!c){for(const id of ["communityTotals","communityFeed","communityCities"])el(id).innerHTML="";txt("communityMilestones","No verified milestones yet.");return}
 const t=c.totals||{};
 el("communityTotals").innerHTML=[["Snowballs thrown","throws"],["Snow Don damage","boss_damage"],["Siege damage","siege_damage"],["Assignments","quests"],["Presents","gifts"],["Arcade runs","arcade"]].map(([label,key])=>"<div class='activity-card'><span class='subtle'>"+esc(label)+"</span><strong>"+fmt(t[key])+"</strong></div>").join("");
 const labels={combat:"Snowball Alley",boss:"Snow Don",siege:"City siege",quests:"Assignments",gifts:"Presents",arcade:"Arcade"};
 el("communityFeed").innerHTML=(c.updates||[]).map(x=>"<div class='activity-line'><div><strong>"+esc(x.city)+" · "+esc(labels[x.kind]||"Activity")+"</strong><p>"+fmt(x.count)+" "+esc(x.unit)+" today</p></div></div>").join("")||"<p>No eligible activity recorded for this edition yet.</p>";
 txt("communityMilestones",fmt(c.objectives_met)+" / 6 cities met today's cooperative objective · "+fmt(t.hits)+" successful hits · "+fmt(t.arcade)+" arcade runs completed.");
 root.innerHTML=(c.cities||[]).map(x=>{
  const o=x.objective,slug=CITY_SLUG[x.city];
  return "<article class='activity-card'><div class='community-city-head'>"+(slug?"<img alt='' src='/art/v290/cities/crests/"+slug+"_crest.png'>":"")+"<div><h3>"+esc(x.city)+"</h3><p>"+fmt(x.members)+" registered members · "+esc(x.rival?"Rival: "+x.rival:"Awaiting daily pairing")+"</p></div></div>"+(o?"<p><strong>"+esc(o.name)+"</strong> · "+esc(o.detail)+"</p><div class='hq-meter'><span style='width:"+hqPercent(o.progress,o.target)+"%'></span></div><p>"+fmt(o.progress)+" / "+fmt(o.target)+" "+esc(o.unit)+(o.completed?" · Objective complete":"")+"</p>":"<p>Daily objectives open with the event.</p>")+"<p class='subtle'>"+fmt(x.activity?.throws)+" throws · "+fmt(x.activity?.quests)+" assignments · "+fmt(x.activity?.arcade)+" arcade runs</p></article>";
 }).join("");
}
async function refreshCommunity(){
 if(S.communityPending)return;
 S.communityPending=true;showCommunity();
 try{const c=await get("/v1/web/community");if(c.verified_only!==true||c.chat_relay!==false||!Array.isArray(c.cities))throw Error("Invalid community dispatch");S.community=c;S.communityStale=false}
 catch{S.communityStale=true}
 finally{S.communityPending=false;showCommunity()}
}

/* Staff-only read-only control centre, v2.9.8c. */
function staffScope(){return S.config?.official_game?"OFFICIAL_EVENT_STAFF":"ISOLATED_QA_ONLY";}
function staffReviewPhrase(action){return S.config?.official_game?(action==="flag"?"FLAG OFFICIAL PLAYER":"CLEAR OFFICIAL PLAYER"):(action==="flag"?"FLAG QA PLAYER":"CLEAR QA PLAYER");}
function updateStaffNavigation(){
 const allowed=S.staffAllowed===true;
 const qaAllowed=allowed&&!S.config?.official_game;
 const mobPanel=el("staffMobsterPanel");if(mobPanel){const host=allowed&&S.config?.official_game&&S.staffRole?.can_review;mobPanel.classList.toggle("hidden",!host);if(!host)el("staffMobsterForm")?.classList.add("hidden");}
 updateWardrobeAudit(qaAllowed);
 updateWardrobeStudio(qaAllowed);
 updateRecoveryPanel(qaAllowed);
 const invites=el("staffInvites");if(invites){const host=qaAllowed&&(S.config?.registration_gates||S.staffRole?.role==="host")&&S.config?.standalone_login;invites.classList.toggle("hidden",!host);if(!host&&el("staffInviteUrl"))el("staffInviteUrl").value="";}
 for(const id of ["staffNav","staffShortcut"]){
   const item=el(id);if(item)item.classList.toggle("hidden",!allowed);
 }
 if(el("staffOnlyNotice"))el("staffOnlyNotice").classList.toggle("hidden",!allowed||!S.session||hasPlayIdentity(S.session,S.config));
 if(allowed&&el("underworldRequired"))el("underworldRequired").classList.add("hidden");
 if(!allowed&&S.session&&!hasPlayIdentity(S.session,S.config)&&el("underworldRequired"))el("underworldRequired").classList.remove("hidden");
 if(!allowed&&el("page-staff")?.classList.contains("active"))section("home",{record:false,focus:false});
}
async function refreshStaffAccess({force=false}={}){

 const id=S.session?String(S.session.player_id):null;
 if(!id){S.staffCheckedIdentity=null;S.staffAccessCheckedAt=0;S.staffAllowed=false;S.staffRole=null;S.staffData=null;S.staffDirectory=null;S.staffDossier=null;updateStaffNavigation();showStaffPlayerDesk();return}
 if(!force&&id===S.staffCheckedIdentity&&Date.now()-S.staffAccessCheckedAt<90000)return;
 S.staffCheckedIdentity=id;
 S.staffAccessCheckedAt=Date.now();
 try{
   const a=await get("/v1/staff/access");
   if(String(S.session?.player_id)!==id)return;
   S.staffAllowed=a.allowed===true;
   if(!S.staffAllowed){S.staffData=null;S.staffRole=null;S.staffDirectory=null;S.staffDossier=null}
   else {
     const role=await get("/v1/staff/role");
     if(String(S.session?.player_id)!==id)return;
     if(role.scope!==staffScope()||!["host","organiser"].includes(role.role))throw Error("Unexpected staff role");
     S.staffRole=role;
   }
 }catch{
   if(String(S.session?.player_id)!==id)return;
   S.staffAllowed=false;S.staffRole=null;S.staffData=null;S.staffDirectory=null;S.staffDossier=null;
 }
 updateStaffNavigation();showStaffPlayerDesk();showStaffLifecycle();if(S.config?.closed_alpha&&el("alphaStaffFeedback"))el("alphaStaffFeedback").classList.toggle("hidden",!S.staffAllowed);
}
function staffTime(v){
 const t=Date.parse(v);return Number.isFinite(t)?new Date(t).toLocaleString([],{dateStyle:"medium",timeStyle:"short"}):"—";
}
function staffRow(label,value){
 return "<div class='activity-line'><strong>"+esc(label)+"</strong><span>"+esc(value??"—")+"</span></div>";
}
function showStaffDashboard(){
 const d=S.staffAllowed?S.staffData:null;
 if(!el("staffStatus"))return;
 showStaffLifecycle();
 el("staffRefresh").disabled=!!(S.staffPending||!S.staffAllowed);
 txt("staffStatus",!S.staffAllowed?"Authorised staff only.":S.staffPending?"Refreshing audited game records…":S.staffStale?"Refresh failed — showing last retrieved data.":!d?"Select Refresh control centre to load records.":("Verified "+staffTime(d.server_time)+" · "+String(d.phase).toUpperCase()+" · Day "+(d.game_day??"—")+" / 7 · "+(S.config?.official_game?"OFFICIAL":"QA")+" · "+(S.staffRole?.can_review?"Host review enabled":"Organiser view")));
 if(!d){
  for(const id of ["staffMetrics","staffSchedule","staffRisks","staffBoss","staffPlayers","staffDaily","staffAudit","staffPrizes"])el(id).innerHTML="";
  txt("staffPlayersStatus","");txt("staffPrizeNote","");return;
 }
 const t=d.totals||{},risk=d.risks||{},times=d.schedule||{};
 el("staffMetrics").innerHTML=[["Registered",t.players],["Flagged",t.flagged],["Ledger entries",t.score_rows],["Snowball attacks",t.combat],["Boss & siege actions",t.boss_siege],["Arcade finishes",t.arcade],["Recorded awards",t.award_rows]].map(([k,v])=>"<div class='activity-card'><small>"+esc(k)+"</small><strong>"+fmt(v)+"</strong></div>").join("");
 el("staffSchedule").innerHTML=staffRow("Current phase",String(d.phase).toUpperCase())+staffRow("Registration opens",staffTime(times.registration_opens))+staffRow("Scheduled kickoff",staffTime(times.planned_start))+staffRow("Actual kickoff",staffTime(times.started_at))+staffRow("Projected completion",staffTime(times.projected_end))+(S.config?.official_game?"":staffRow("Paused since",staffTime(times.paused_at))+staffRow("Accumulated pause",fmt(times.pause_seconds)+" seconds")+staffRow("QA extension",fmt(times.qa_extension_seconds||0)+" seconds"));
 const risks=[["Flagged players","flagged_players"],["Invalid resource balances","invalid_balances"],["Combat–ledger mismatches","pvp_ledger_mismatches"],["PvP over-cap days","pvp_over_cap"],["Quest over-cap days","quest_over_cap"],["Unbacked quest credits","quest_unbacked"],["Missing quest credits","quest_missing"],["Defense mismatches","defense_mismatches"],["Arcade attempt violations","arcade_over_limit"],["Mobster audit violations","mobster_violations"]];
 el("staffRisks").innerHTML="<p><strong>Reconciliation: "+(d.reconciliation_ok?"PASS":"REVIEW REQUIRED")+"</strong></p>"+risks.map(([name,key])=>staffRow(name,fmt(risk[key]))).join("")+(S.config?.official_game?"":"<p class='subtle'>"+fmt(t.unlinked)+" QA characters without Underworld links (may include intentional fixtures).</p>");
 const boss=d.boss;
 const bs=boss?"<p>"+esc(boss.theme)+" · Day "+fmt(boss.day)+"</p>"+staffRow("Snow Don HP",fmt(boss.boss_hp)+" / "+fmt(boss.boss_initial_hp)):"<p>The Snow Don has not been initialised for this event day.</p>";
 el("staffBoss").innerHTML=bs+(d.sieges||[]).map(s=>staffRow(s.city,fmt(s.hp)+" / "+fmt(s.initial_hp)+" HP")).join("");
 el("staffPlayers").innerHTML=(d.players||[]).map(p=>"<tr><td>"+esc(p.mr_username)+"</td><td>"+esc(p.city)+"</td><td>"+fmt(p.score)+"</td><td>"+esc(p.review_state)+"</td></tr>").join("")||"<tr><td colspan='4'>No registered characters.</td></tr>";
 txt("staffPlayersStatus",fmt((d.players||[]).length)+" shown · "+fmt(t.players)+" registered · "+fmt(t.disqualified)+" disqualified. No automatic sanctions.");
 el("staffDaily").innerHTML=(d.days||[]).map(x=>staffRow("Day "+fmt(x.day)+" · "+x.category,fmt(x.points)+" points · "+fmt(x.entries)+" entries")).join("")||"<p>No ledger entries yet.</p>";
 el("staffAudit").innerHTML=(d.audit||[]).map(x=>"<div class='staff-audit-line'><strong>"+esc(x.action)+"</strong><span>"+staffTime(x.created_at_utc)+"</span><p>"+esc(x.reason)+"</p></div>").join("")||"<p>No staff audit events recorded.</p>";
 el("staffPrizes").innerHTML=(d.prize_preview||[]).map(x=>staffRow("Place "+fmt(x.place)+" · "+x.name+" ("+x.city+")",fmt(x.points)+" points")).join("")||"<p>No eligible positive-score candidates yet.</p>";
 txt("staffPrizeNote",d.prize_policy+" · "+fmt(t.award_rows)+" existing award rows.");
}
async function refreshStaffDashboard(){
 if(!S.staffAllowed||S.staffPending)return;
 const id=String(S.session?.player_id||"");
 S.staffPending=true;showStaffDashboard();
 try{
  const data=await get("/v1/staff/control");
  if(String(S.session?.player_id)!==id||!S.staffAllowed)return;
  if(data.read_only!==true||data.scope!==staffScope()||data.official_prizes_enabled!==false)throw Error("Unexpected control centre permissions");
  S.staffData=data;S.staffStale=false;
  if(S.config?.registration_gates&&!S.config?.official_game)void refreshRecoveryRequests();
 }catch(e){
  if(String(S.session?.player_id)===id){
   S.staffStale=true;
   if(e.status===401||e.status===403){S.staffAllowed=false;S.staffData=null;updateStaffNavigation()}
  }
 }finally{S.staffPending=false;showStaffDashboard()}
}


/* v2.9.8d — isolated disposable staff test lab, never a shared-game mutation. */
function showStaffLab(){
 const root=el("staffLabStatus");if(!root)return;
 const d=S.staffAllowed?S.staffLab:null,active=!!d?.active;
 txt("staffLabStatus",S.staffLabPending?"Running or refreshing your private test…":!S.staffAllowed?"Staff sign-in required.":!d?"Press Refresh lab to retrieve your session.":active?"WEB TEST ONLY · Day "+d.day+"/7 · "+d.theme+" · "+d.last_action:"No disposable web test is running.");
 for(const btn of document.querySelectorAll("[data-lab-action]")){
  const action=btn.dataset.labAction;
  const standalone=["simulate_week","reset_all"].includes(action);
  btn.disabled=S.staffLabPending||!S.staffAllowed||(!standalone&&(action==="start"?active:!active));
 }
 el("staffLabRefresh").disabled=S.staffLabPending||!S.staffAllowed;
 el("staffLabDay").disabled=active&&S.staffLabPending;
 el("staffLabExport").disabled=!S.staffAllowed||S.staffLabPending||!d;
 if(!d){for(const id of ["staffLabStats","staffLabPlayers","staffLabHistory","staffLabWeekSummary","staffLabComparisons"])el(id).innerHTML="";return}
 const totals=d.totals||{};
 el("staffLabStats").innerHTML=(active?[
  ["Test Day",d.day+"/7"],["Snow Don HP",d.boss?fmt(d.boss.boss_hp)+" / "+fmt(d.boss.boss_initial_hp):"—"],
  ["PvP throws",fmt(totals.pvp)],["Boss & siege actions",fmt(totals.pve)],
  ["Test ledger rows",fmt(totals.ledger)],["Test awards",fmt(totals.awards)]
 ]:[["Test Lab", "Inactive"],["Shared QA", "Unchanged"]]).map(([label,value])=>"<div class='activity-card'><small>"+esc(label)+"</small><strong>"+esc(value)+"</strong></div>").join("");
 el("staffLabPlayers").innerHTML=(d.players||[]).map(x=>staffRow(x.mr_username+" · "+x.city,fmt(x.score)+" pts")).join("")||"<p>No active fictional test players.</p>";
 el("staffLabHistory").innerHTML=(d.history||[]).slice(0,10).map(x=>"<div class='staff-audit-line'><strong>"+esc(x.action)+"</strong><span>"+staffTime(x.at)+"</span><p>"+esc(x.detail)+" · "+esc(x.reason)+"</p></div>").join("")||"<p>No test actions yet.</p>";
 const rows=d.comparisons||[];
 el("staffLabComparisons").innerHTML=rows.slice(0,35).map(x=>"<tr><td>"+esc(x.kind+(x.mode?" · "+x.mode:"")+(x.quest?" · "+x.quest:""))+"</td><td>"+fmt(x.day)+"</td><td>"+fmt(x.expected_points)+"</td><td>"+fmt(x.actual_points)+"</td><td>"+fmt(x.difference)+"</td><td>"+(x.passed&&x.arcade_passed!==false?"PASS":"REVIEW")+"</td></tr>").join("")||"<tr><td colspan='6'>No scoring checks recorded.</td></tr>";
 const week=d.weekly_report;
 el("staffLabWeekSummary").innerHTML=week?("<p><strong>"+(week.passed?"PASS":"REVIEW")+"</strong> · "+fmt(week.days_tested)+" days · "+fmt(week.total_points)+" temporary ledger points · "+fmt(week.official_awards)+" real awards</p><div class='staff-table-wrap'><table><thead><tr><th>Day</th><th>Theme</th><th>Checks</th><th>Score</th><th>Result</th></tr></thead><tbody>"+week.days.map(x=>"<tr><td>"+fmt(x.day)+"</td><td>"+esc(x.theme)+"</td><td>"+fmt(x.checks.length)+"</td><td>"+fmt(x.ledger_points)+"</td><td>"+(x.checks_passed?"PASS":"REVIEW")+"</td></tr>").join("")+"</tbody></table></div>"):"<p class='subtle'>No seven-day simulation recorded yet.</p>";
}
async function refreshStaffLab(){
 if(S.config?.official_game||!S.staffAllowed||S.staffLabPending)return;
 const id=String(S.session?.player_id||"");
 S.staffLabPending=true;showStaffLab();
 try{
  const data=await get("/v1/staff/lab");
  if(String(S.session?.player_id)!==id||!S.staffAllowed)return;
  if(data.scope!=="DISPOSABLE_WEB_TEST_LAB"||data.shared_game_unchanged!==true||data.official_prizes_enabled!==false)throw Error("Unrecognised QA lab scope");
  S.staffLab=data;
 }catch(e){if(String(S.session?.player_id)===id)notice("Test Lab: "+e.message,"error")}
 finally{S.staffLabPending=false;showStaffLab()}
}
async function staffLabAction(action){
 if(S.config?.official_game||!S.staffAllowed||S.staffLabPending)return;
 const active=!!S.staffLab?.active;
 if(action==="start"&&active)return notice("End the existing test first.","error");
 if(!["start","simulate_week","reset_all"].includes(action)&&!active)return notice("Start a disposable test day first.","error");
 const reason=el("staffLabReason").value.trim();
 if(reason.length<8)return notice("Add a staff reason of at least 8 characters.","error");
 const confirms={start:"START TEST",day:"RESET TEST DAY",resupply:"RESUPPLY TEST",end:"END TEST",simulate_week:"SIMULATE 7 DAYS",reset_all:"RESET ALL TEST DATA"};
 const expected=confirms[action]||"";
 if(expected&&el("staffLabConfirm").value.trim().toUpperCase()!==expected)return notice("Type "+expected+" to confirm this test-only action.","error");
 const day=["start","day"].includes(action)?Number(el("staffLabDay").value):null;
 const sessionId=["start","simulate_week","reset_all"].includes(action)?null:S.staffLab?.session_id;
 const identity=String(S.session?.player_id||"");
 const options={};
 if(action==="configure"){
  options.player_index=Number(el("staffLabPlayer").value);
  for(const [id,key] of [["staffLabSnowballs","snowballs"],["staffLabWarmth","warmth"],["staffLabArmour","armour_hp"],["staffLabCooldown","cooldown_seconds"],["staffLabBossHp","boss_hp"]]){
    const raw=el(id).value.trim();
    if(raw!==""){if(!/^\d+$/.test(raw))return notice("Use nonnegative whole numbers for test resources.","error");options[key]=Number(raw)}
  }
  if(Object.keys(options).length===1)return notice("Enter at least one resource or boss HP value.","error");
 }
 if(["pvp","boss","siege"].includes(action))options.outcome=el("staffLabOutcome").value;
 if(action==="arcade"){options.mode=el("staffLabArcade").value;options.scenario=el("staffLabArcadeOutcome").value}
 if(action==="mission")options.quest=el("staffLabMission").value;
 const body={action,day,reason,confirmation:expected,request_id:nextActionId(),session_id:sessionId,options};
 S.staffLabPending=true;showStaffLab();
 try{
  const result=await post("/v1/staff/lab/action",body,true);
  if(String(S.session?.player_id)!==identity||!S.staffAllowed)return;
  if(result.scope!=="DISPOSABLE_WEB_TEST_LAB"||result.shared_game_unchanged!==true)throw Error("Unexpected staff lab scope");
  S.staffLab=result;
  el("staffLabConfirm").value="";
  if(action==="configure"){for(const name of ["staffLabSnowballs","staffLabWarmth","staffLabArmour","staffLabCooldown","staffLabBossHp"])el(name).value=""}
  notice(result.action_result?.message||"Test action completed.","success");
 }catch(e){
  notice("Test Lab: "+e.message+" Refresh lab before another action.","error");
 }finally{S.staffLabPending=false;showStaffLab()}
}
function downloadStaffDiagnostics(){
 if(!S.staffAllowed||!S.staffData)return notice("Refresh Event Control first.","error");
 const d=S.staffData;
 const report={scope:S.config?.official_game?"PRIVATE_OFFICIAL_DIAGNOSTICS":"PRIVATE_QA_DIAGNOSTICS",exported_at:new Date().toISOString(),
  season:d.season,phase:d.phase,game_day:d.game_day,totals:d.totals,
  risks:d.risks,reconciliation_ok:d.reconciliation_ok,players:d.players,
  audit:d.audit,prize_preview:d.prize_preview,
  notice:S.config?.official_game?"STAFF PRIVATE · OFFICIAL EVENT · DO NOT POST IN PUBLIC CHAT":"STAFF PRIVATE · QA ONLY · NO OFFICIAL PRIZES · DO NOT POST IN PUBLIC CHAT"};
 const blob=new Blob([JSON.stringify(report,null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob);
 try{const a=document.createElement("a");a.href=url;a.download=S.config?.official_game?"snowfall-private-official-report.json":"snowfall-private-qa-report.json";a.click()}
 finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
 notice("Private event report prepared. Do not share publicly.","success");
}

function downloadLabResults(){
 if(!S.staffAllowed||!S.staffLab)return notice("Open an authorised Test Lab first.","error");
 const result={...S.staffLab,exported_at:new Date().toISOString(),
  notice:"DISPOSABLE TEST-ONLY DATA · NOT A REAL GAME OR PRIZE REPORT"};
 const blob=new Blob([JSON.stringify(result,null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob);
 try{const a=document.createElement("a");a.href=url;a.download="snowfall-test-lab-v298e.json";a.click()}
 finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
 notice("Your private Test Lab report was downloaded.","success");
}

/* v2.9.8f — staff-only player search, investigation and audited host review. */
function showStaffPlayerDesk(){
 const allowed=S.staffAllowed===true,d=allowed?S.staffDirectory:null;
 const p=allowed?S.staffDossier:null,host=S.staffRole?.can_review===true;
 const role=allowed?(host?(S.config?.official_game?"Host · may flag or clear official player reviews":"Host · may flag or clear QA player reviews"):(S.config?.official_game?"Organiser · search, audit and inspect only":"Organiser · search, audit, inspect and test only")):"Sign in with an authorised Discord staff account.";
 txt("staffRoleStatus",role+" · No direct score edits, event resets or prizes.");
 txt("staffPlayerSearchStatus",S.staffDirectoryBusy?(S.config?.official_game?"Searching official player records…":"Searching QA player records…"):!d?"Search by name, player ID, city or review state.":fmt(d.total)+" matching · "+fmt(d.players?.length||0)+" on page "+d.page);
 const rows=d?.players||[];
 el("staffPlayerResults").innerHTML=rows.map(x=>"<tr><td>"+esc(x.mr_username)+"</td><td>"+esc(x.city)+"</td><td>"+fmt(x.score)+"</td><td>"+esc(x.review_state)+"</td><td><button class='button button-outline button-small' type='button' data-player-id='"+esc(x.player_id)+"'>Inspect</button></td></tr>").join("")||"<tr><td colspan='5'>"+(d?(S.config?.official_game?"No matching official characters.":"No matching QA characters."):"Run a player search to see results.")+"</td></tr>";
 txt("staffPlayerPage",d?"Page "+d.page+" · "+fmt(d.total)+" total":"Page —");
 el("staffPlayerPrev").disabled=!allowed||S.staffDirectoryBusy||!d||d.page<=1;
 el("staffPlayerNext").disabled=!allowed||S.staffDirectoryBusy||!d||!d.has_more;
 el("staffPlayerExport").disabled=!allowed||!p||S.staffDossierBusy;
 const review=el("staffReviewForm");
 review.classList.toggle("hidden",!host||!p||p.profile.review_state==="disqualified");
 el("staffReviewSubmit").disabled=!host||!p||S.staffReviewBusy;
 if(!p){
  el("staffPlayerDossier").innerHTML="<p class='subtle'>"+(S.staffDossierBusy?(S.config?.official_game?"Loading verified official player history…":"Loading verified QA player history…"):"Select Inspect beside a character to see their dossier.")+"</p>";
  return;
 }
 const x=p.profile,links=p.links||{},activity=p.score_history||[];
 const linkName=v=>v===true?"Linked":v===false?"Not linked":"Not checked on this database";
 const issues=p.alerts||[];
 const history=(p.review_history||[]).map(h=>"<div class='staff-audit-line'><strong>"+esc(h.action)+"</strong><span>"+staffTime(h.created_at_utc)+"</span><p>"+esc(h.reason)+"</p></div>").join("");
 const combat=(p.combat_history||[]).map(a=>"<div class='staff-audit-line'>Day "+fmt(a.day)+" · "+esc(a.style)+" · "+(a.hit?"Hit":"Miss")+" · "+fmt(a.points_awarded)+" pts · "+staffTime(a.happened_at_utc)+"</div>").join("");
 const pve=(p.pve_history||[]).map(a=>"<div class='staff-audit-line'>Day "+fmt(a.day)+" · "+esc(a.kind)+" · "+(a.hit?"Hit":"Miss")+" · "+fmt(a.damage)+" damage · "+fmt(a.points_awarded)+" pts</div>").join("");
 el("staffPlayerDossier").innerHTML="<div class='staff-dossier-header'><div><p class='eyebrow'>VERIFIED SEASON RECORD</p><h4>"+esc(x.mr_username)+"</h4><p>"+esc(x.city)+" · "+esc(x.review_state)+" · #"+esc(x.player_id)+"</p></div><strong>"+fmt(x.score)+" points</strong></div>"+
 "<div class='staff-dossier-facts'>"+
 staffRow("Registered",staffTime(x.joined_at_utc))+
 (S.config?.official_game?"":staffRow("Underworld character",linkName(links.underworld))+staffRow("Discord account",linkName(links.discord)))+
 staffRow("Snowballs / warmth",fmt(x.snowballs)+" / "+fmt(x.warmth))+
 staffRow("Snowflakes / armour",fmt(x.snowflakes)+" / "+fmt(x.armour_hp))+
 staffRow("Last throw",staffTime(x.last_throw_at))+"</div>"+
 "<h4>Integrity signals</h4>"+(issues.length?"<ul class='staff-alerts'>"+issues.map(a=>"<li>"+esc(a)+"</li>").join("")+"</ul>":"<p class='subtle'>No account-specific alert detected. This is not proof of clean play.</p>")+
 "<div class='staff-dossier-columns'><section><h4>Recent score ledger</h4>"+(activity.map(v=>staffRow("Day "+fmt(v.day)+" · "+v.category,fmt(v.points)+" pts · "+staffTime(v.created_at_utc))).join("")||"<p class='subtle'>No points yet.</p>")+"</section>"+
 "<section><h4>Combat history</h4>"+(combat||"<p class='subtle'>No PvP actions yet.</p>")+"<h4>Snow Don &amp; siege history</h4>"+(pve||"<p class='subtle'>No boss or siege actions yet.</p>")+"</section></div>"+
 "<details class='staff-review-history'><summary>Administrative history ("+fmt((p.review_history||[]).length)+")</summary>"+(history||"<p class='subtle'>No prior player-review actions.</p>")+"</details>";
 if(host&&x.review_state!=="disqualified"){
  const action=el("staffReviewAction");
  if(x.review_state==="flagged"&&action.value==="flag")action.value="clear";
  if(x.review_state!=="flagged"&&action.value==="clear")action.value="flag";
  txt("staffReviewHelp","Type "+staffReviewPhrase(action.value)+" exactly, then confirm.");
 }
}
async function refreshStaffDirectory(page=1){
 if(!S.staffAllowed||S.staffDirectoryBusy)return;
 if(!Number.isInteger(page)||page<1||page>100)return;
 const who=String(S.session?.player_id||""),seq=++S.staffDirectorySeq;
 S.staffDirectoryBusy=true;showStaffPlayerDesk();
 try{
  const params=new URLSearchParams({q:el("staffPlayerQuery").value.trim(),
   city:el("staffPlayerCity").value,state:el("staffPlayerState").value,page:String(page)});
  const result=await get("/v1/staff/players?"+params.toString());
  if(seq!==S.staffDirectorySeq||String(S.session?.player_id)!==who||!S.staffAllowed)return;
  if(result.scope!==staffScope()||result.read_only!==true||!Array.isArray(result.players))throw Error("Unexpected player directory scope");
  S.staffDirectory=result;
 }catch(e){notice(e.message||"Player search failed.","error")}
 finally{if(seq===S.staffDirectorySeq){S.staffDirectoryBusy=false;showStaffPlayerDesk()}}
}
async function inspectStaffPlayer(id){
 if(!S.staffAllowed||!/^\d{1,19}$/.test(String(id)))return;
 const who=String(S.session?.player_id||""),seq=++S.staffDossierSeq;
 S.staffSelected=String(id);S.staffDossier=null;S.staffDossierBusy=true;showStaffPlayerDesk();
 try{
  const result=await get("/v1/staff/players/"+encodeURIComponent(id));
  if(seq!==S.staffDossierSeq||String(S.session?.player_id)!==who||!S.staffAllowed)return;
  if(result.scope!==staffScope()||result.read_only!==true||result.profile?.player_id!==id)throw Error("Invalid player dossier");
  S.staffDossier=result;
  el("staffReviewReason").value="";el("staffReviewConfirm").value="";
 }catch(e){notice(e.message||"Dossier unavailable.","error")}
 finally{if(seq===S.staffDossierSeq){S.staffDossierBusy=false;showStaffPlayerDesk()}}
}
async function submitStaffReview(){
 if(!S.staffAllowed||!S.staffRole?.can_review||!S.staffDossier||S.staffReviewBusy)return;
 const x=S.staffDossier.profile,action=el("staffReviewAction").value;
 const phrase=staffReviewPhrase(action);
 const reason=el("staffReviewReason").value.trim(),confirmation=el("staffReviewConfirm").value.trim();
 if(reason.length<12)return notice("Provide a specific reason of at least 12 characters.","error");
 if(confirmation!==phrase)return notice("Type "+phrase+" exactly to confirm this player review.","error");
 if(!window.confirm((action==="flag"?"Flag":"Clear")+" "+x.mr_username+"? This changes the event eligibility review state and writes to the audit log."))return;
 const who=String(S.session?.player_id||"");
 S.staffReviewBusy=true;showStaffPlayerDesk();
 try{
  const result=await post("/v1/staff/players/review",{
   player_id:x.player_id,action,expected_state:x.review_state,reason,confirmation,
   request_id:nextActionId()
  },true);
  if(String(S.session?.player_id)!==who||!S.staffAllowed)return;
  if(result.scope!==staffScope()||result.player_id!==x.player_id)throw Error("Unexpected review response");
  notice(result.replayed?"Previously recorded review confirmed.":"Player review audited.","success");
  await inspectStaffPlayer(x.player_id);
  await refreshStaffDirectory(S.staffDirectory?.page||1);
  void refreshStaffDashboard();
 }catch(e){notice(e.message||"Review action was not applied.","error")}
 finally{S.staffReviewBusy=false;showStaffPlayerDesk()}
}
function downloadStaffPlayerDossier(){
 if(!S.staffAllowed||!S.staffDossier)return;
 const result={...S.staffDossier,exported_at:new Date().toISOString(),
  notice:S.config?.official_game?"CONFIDENTIAL OFFICIAL STAFF RECORD · DO NOT SHARE PUBLICLY":"CONFIDENTIAL QA STAFF RECORD · NO OFFICIAL PRIZES · DO NOT SHARE PUBLICLY"};
 const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));
 try{const a=document.createElement("a");a.href=url;
  a.download=(S.config?.official_game?"snowfall-official-player-":"snowfall-qa-player-")+S.staffDossier.profile.player_id+".json";a.click()}
 finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
 notice("Private player dossier exported.","success");
}


/* v2.9.9k8a: separate, host-only shared event lifecycle controls. */
const QA_LIFECYCLE = {
 restart:["RESTART QA EVENT","Restart QA Event"],
 day:["SELECT QA DAY","Select event day"],
 extend:["EXTEND QA EVENT","Extend QA Event"],
 reset:["RESET QA GAMEPLAY","Reset QA gameplay"]
};
let qaLifecycleBusy=false, qaLifecyclePending=null;
function showStaffLifecycle(){
 const root=el("staffLifecycle");if(!root)return;
 const allowed=!!(S.staffAllowed&&S.staffRole?.can_manage_qa_event);
 root.classList.toggle("hidden",!allowed);
 if(!allowed){qaLifecyclePending=null;return}
 const action=el("staffLifecycleAction").value;
 const pair=QA_LIFECYCLE[action];if(!pair)return;
 el("staffLifecycleDayLabel").classList.toggle("hidden",action!=="day");
 el("staffLifecycleExtensionLabel").classList.toggle("hidden",action!=="extend");
 txt("staffLifecycleHelp","Type "+pair[0]+" to confirm.");
 const button=el("staffLifecycleSubmit");
 button.textContent=qaLifecycleBusy?"Applying…":pair[1];
 button.disabled=qaLifecycleBusy||!S.staffData||S.staffStale;
}
async function submitStaffLifecycle(){
 if(!S.staffAllowed||!S.staffRole?.can_manage_qa_event||qaLifecycleBusy||!S.staffData||S.staffStale)return;
 const id=String(S.session?.player_id||"");
 const action=el("staffLifecycleAction").value, expected=QA_LIFECYCLE[action]?.[0];
 const reason=el("staffLifecycleReason").value.trim();
 if(!expected||el("staffLifecycleConfirm").value.trim()!==expected||reason.length<8){
   txt("staffLifecycleStatus","Enter the exact confirmation and a reason of at least 8 characters.");return;
 }
 const fields={action,reason,confirmation:expected,
   day:action==="day"?Number(el("staffLifecycleDay").value):null,
   extension_days:action==="extend"?Number(el("staffLifecycleExtension").value):null};
 const key=JSON.stringify([id,fields]);
 if(qaLifecyclePending?.key!==key)qaLifecyclePending={key,request_id:nextActionId()};
 qaLifecycleBusy=true;showStaffLifecycle();
 try{
   const result=await post("/v1/staff/lifecycle",{...fields,request_id:qaLifecyclePending.request_id},true);
   if(String(S.session?.player_id||"")!==id||!S.staffAllowed)return;
   if(result.scope!==staffScope())throw Error("Unexpected lifecycle response");
   qaLifecyclePending=null;el("staffLifecycleConfirm").value="";
   txt("staffLifecycleStatus",QA_LIFECYCLE[action][1]+" complete · "+result.event.phase+" · Day "+(result.event.day??"—")+".");
   // Dispose any client game session when the shared clock or game state
   // changes. The next arcade visit will fetch authoritative server state.
   S.arcadeEpoch++;S.arcadeHubSeq++;S.arcadeBoardSeq++;
   for(const key of ["Practice","Gallery","Safe","Snowman","Catch","Trivia","Hub"]){
     S["arcade"+key+"Runtime"]?.dispose();S["arcade"+key+"Runtime"]=null;
     S["arcade"+key]=null;el("arcade"+key)?.classList.add("hidden");
   }
   S.arcadeRun=null;S.arcadeBoard=null;S.arcadeHubPending=false;
   S.lastThrow=null;S.pendingActions.clear();savePending();
   await refreshStaffDashboard();
   await refresh();
 }catch(e){
   if(String(S.session?.player_id||"")===id){
     if([400,401,403,409,422].includes(e.status))qaLifecyclePending=null;
     txt("staffLifecycleStatus",e.message);
   }
 }finally{qaLifecycleBusy=false;showStaffLifecycle()}
}
document.addEventListener("DOMContentLoaded",()=>{
 const form=el("staffLifecycleForm");if(!form)return;
 form.addEventListener("submit",e=>{e.preventDefault();void submitStaffLifecycle()});
 el("staffLifecycleAction").addEventListener("change",()=>{
   el("staffLifecycleConfirm").value="";showStaffLifecycle();
 });
});

function setupAlpha(){
 if(!S.config?.closed_alpha)return;
 el("alphaBanner")?.classList.remove("hidden");
 el("alphaFeedbackPanel")?.classList.remove("hidden");
 txt("alphaAccessNotice","Invited testers can play normally during the active QA event. All progress is test-only.");
 const form=el("alphaFeedbackForm");
 if(form)form.onsubmit=async event=>{
  event.preventDefault();const button=form.querySelector("button");button.disabled=true;
  try{await post("/v1/web/alpha/feedback",{kind:el("alphaFeedbackKind").value,message:el("alphaFeedbackMessage").value.trim(),request_id:nextActionId()},true);el("alphaFeedbackMessage").value="";txt("alphaFeedbackStatus","Feedback saved. Thank you.");}
  catch(e){txt("alphaFeedbackStatus",e.message||"Could not save feedback.");}
  finally{button.disabled=false;}
 };
 if(el("alphaStaffRefresh"))el("alphaStaffRefresh").onclick=async()=>{
  const owner=String(S.session?.player_id||"");
  try{const d=await get("/v1/staff/alpha/feedback");if(!S.staffAllowed||String(S.session?.player_id||"")!==owner)return;
   txt("alphaStaffSummary",d.total+" reports · "+d.bugs+" bugs · "+d.reporters+" reporters");
   el("alphaStaffReports").innerHTML=(d.reports||[]).map(r=>"<div class='staff-audit-line'><strong>"+esc(r.kind)+" · "+esc(r.player_id)+"</strong><span>"+staffTime(r.created_at)+"</span><p>"+esc(r.message)+"</p></div>").join("");
  }catch(e){txt("alphaStaffSummary",e.message||"Feedback unavailable.");}
 };
}

/* ALPHA2: private fitting audit using real server-side artwork, no purchases. */
function updateWardrobeAudit(allowed){
 const panel=el("wardrobeAuditPanel"),select=el("wardrobeAuditItem"),image=el("wardrobeAuditImage"),button=el("wardrobeAuditLoad");
 if(!panel||!select||!image||!button)return;
 const available=allowed&&CINEMATIC_KEYS.size>0;
 panel.classList.toggle("hidden",!available);
 if(!available){image.removeAttribute("src");image.classList.add("hidden");return;}
 if(!select.dataset.ready){
  for(const [slot,keys] of Object.entries(HQ_SLOTS)){
   if(!CLOTHING_SLOTS.includes(slot)||slot==="background")continue;
   for(const key of keys.filter(k=>CINEMATIC_KEYS.has(k))){
    const opt=document.createElement("option");opt.value=key;opt.textContent=cosmeticName(key);select.append(opt);
   }
  }
  select.dataset.ready="true";
 }
 button.onclick=()=>{
  if(!S.staffAllowed||!CINEMATIC_KEYS.has(select.value))return;
  const frame=el("wardrobeAuditFrame").value;
  txt("wardrobeAuditStatus","Rendering all 16 portraits…");
  image.onload=()=>txt("wardrobeAuditStatus","16 portraits · framed and unframed");
  image.onerror=()=>{image.classList.add("hidden");txt("wardrobeAuditStatus","Could not render contact sheet.");};
  image.classList.remove("hidden");
  image.src="/v1/staff/wardrobe/contact-sheet?item="+encodeURIComponent(select.value)+"&frame="+encodeURIComponent(frame);
 };
}

/* ALPHA2f — preview-only calibration, saved locally by verified staff identity.
   Export contains only geometry; approved JSON is committed for both renderers. */
const STUDIO_DEFAULT=Object.freeze([0,0,1,0]);
const STUDIO_FIELDS=["studioX","studioY","studioSize","studioAngle"];
const STUDIO_SLOTS=["coat","footwear","gloves","neckwear","eyewear","hat","accessory"];
let studioOwner=null,studioDraft={},studioSaved=false;
function studioProfiles(){
 return Object.keys((CINEMATIC_CONFIG?.studio_base_layouts||CINEMATIC_LAYOUTS)?.unframed||{});
}
function studioItems(){
 return STUDIO_SLOTS.flatMap(slot=>HQ_SLOTS[slot].filter(k=>CINEMATIC_KEYS.has(k)));
}
function studioSlot(item){return STUDIO_SLOTS.find(slot=>HQ_SLOTS[slot].includes(item));}
function studioPair(profile,item){return profile+":"+item;}
function studioMaxScale(item){return ["cranberry_scarf","evergreen_scarf","ivory_scarf","midnight_scarf","plaid_scarf","aurora_scarf"].includes(item)?1.6:1.5;}
function studioValidDelta(item,delta){
 return Array.isArray(delta)&&delta.length===4&&delta.every(Number.isFinite)&&
 delta[0]>=-15&&delta[0]<=15&&delta[1]>=-15&&delta[1]<=15&&delta[2]>=.6&&delta[2]<=studioMaxScale(item)&&
 delta[3]>=-30&&delta[3]<=30&&(studioSlot(item)!=="coat"||delta[3]===0);
}
function studioValidPairs(pairs){
 if(!pairs||typeof pairs!=="object"||Array.isArray(pairs)||Object.keys(pairs).length>800)return false;
 const profiles=studioProfiles(),items=studioItems();
 return Object.entries(pairs).every(([pair,delta])=>{
  const parts=pair.split(":");return parts.length===2&&profiles.includes(parts[0])&&items.includes(parts[1])&&studioValidDelta(parts[1],delta);
 });
}
function studioTransform(placement,delta,inset){
 const [x,y,w,h,ax,ay,a,z]=placement,[dx,dy,scale,da]=delta,well=1-2*inset/100;
 return [x+dx*well,y+dy*well,w*scale,h*scale,ax,ay,a+da].map(v=>+v.toFixed(4)).concat(z);
}
function studioPlacement(profile,item,framed,delta){
 const mode=framed?"framed":"unframed",base=CINEMATIC_CONFIG.studio_base_layouts||CINEMATIC_LAYOUTS;
 const placement=base?.[mode]?.[profile]?.[item];
 return placement?studioTransform(placement,delta,CINEMATIC_CONFIG.insets[mode]):null;
}
function studioStorageKey(){return "snowfall-wardrobe-studio:"+CINEMATIC_CONFIG.studio_base+":"+CINEMATIC_CONFIG.calibration_release+":"+studioOwner;}
function studioActive(){return S.staffAllowed===true&&!!studioOwner&&String(S.session?.player_id||"")===studioOwner;}
function studioRead(){
 const values=STUDIO_FIELDS.map(id=>Number(el(id).value));
 values[2]/=100;
 if(studioSlot(el("studioItem").value)==="coat")values[3]=0;
 return values;
}
function studioWrite(delta){
 el("studioSize").max=String(studioMaxScale(el("studioItem").value)*100);
 const values=[delta[0],delta[1],+(delta[2]*100).toFixed(2),delta[3]];
 STUDIO_FIELDS.forEach((id,i)=>{el(id).value=String(values[i]);txt(id+"Value",values[i]+(i===2?"%":i===3?"°":"%"));});
 el("studioAngle").disabled=studioSlot(el("studioItem").value)==="coat";
}
function studioSelectOptions(node,options,empty=false){
 node.replaceChildren();
 if(empty){const opt=document.createElement("option");opt.value="";opt.textContent="None";node.append(opt);}
 for(const value of options){const opt=document.createElement("option");opt.value=value;opt.textContent=cosmeticName(value);node.append(opt);}
}
function studioLoadPair(){
 const item=el("studioItem").value,profile=el("studioPortrait").value;
 studioWrite(studioDraft[studioPair(profile,item)]||STUDIO_DEFAULT);
 studioDraw();
}
function studioSetImage(node,src){
 if(src){if(node.getAttribute("src")!==src)node.setAttribute("src",src);node.classList.remove("hidden");}
 else {node.removeAttribute("src");node.classList.add("hidden");}
}
function studioDraw(){
 if(!studioActive())return;
 const profile=el("studioPortrait").value,item=el("studioItem").value,delta=studioRead(),frame=el("studioFrame").value;
 if(!studioValidDelta(item,delta))return;
 const equipped={};
 for(const slot of STUDIO_SLOTS)equipped[slot]=el("studioContext_"+slot).value;
 equipped[studioSlot(item)]=item;
 const displayGear=!!(equipped.footwear||equipped.gloves);
 for(const [prefix,framed] of [["studioPlain",false],["studioFramed",true]]){
  const well=el(prefix+"Well");
  well.classList.toggle("has-frame",framed);
  well.dataset.displayGear=String(displayGear);
  const name=profile.endsWith("_f")?profile:profile+"_m";
  studioSetImage(el(prefix+"Portrait"),CINEMATIC_CONFIG.prefix+"/portraits/"+name+".webp");
  studioSetImage(el(prefix+"Frame"),framed?wornCosmeticArt(frame):null);
  for(const slot of STUDIO_SLOTS){
   const node=el(prefix+"_"+slot),key=equipped[slot];
   studioSetImage(node,key?wornCosmeticArt(key):null);
   if(!key)continue;
   const change=key===item?delta:(studioDraft[studioPair(profile,key)]||STUDIO_DEFAULT);
   const raw=studioPlacement(profile,key,framed,change);
   alignProfileLayer(node,cosmeticPlacement(profile,key,framed,displayGear,raw));
  }
 }
 studioWrite(delta);
}
function studioPersist(){
 try{localStorage.setItem(studioStorageKey(),JSON.stringify(studioDraft));studioSaved=true;}
 catch{studioSaved=false;}
 txt("studioStatus",studioSaved?"Saved in this browser. Export when finished; live players unchanged.":"Saved for this session only. Browser storage unavailable; export before leaving.");
 txt("studioCount",Object.keys(studioDraft).length+" saved adjustments");
}
function studioStorePair(profile,item,delta){
 if(!studioActive()||!studioValidDelta(item,delta)||!studioProfiles().includes(profile)||!studioItems().includes(item))return;
 const key=studioPair(profile,item);
 if(delta.every((v,i)=>v===STUDIO_DEFAULT[i]))delete studioDraft[key];else studioDraft[key]=delta.slice();
 studioPersist();
}
function studioExport(){
 return JSON.stringify({schema:1,base:CINEMATIC_CONFIG.studio_base,pairs:studioDraft},null,2);
}
function updateWardrobeStudio(allowed){
 const panel=el("wardrobeStudio");
 if(!panel)return;
 const owner=allowed&&CINEMATIC_CONFIG?.studio_base&&studioProfiles().length&&String(S.session?.player_id||"");
 panel.classList.toggle("hidden",!owner);
 if(!owner){studioOwner=null;studioDraft={};studioSaved=false;el("studioExportText").value="";return;}
 if(studioOwner===owner)return;
 studioOwner=owner;
 studioDraft={...(CINEMATIC_CONFIG.studio_overrides||{})};studioSaved=false;
 try{const saved=JSON.parse(localStorage.getItem(studioStorageKey())||"null");if(studioValidPairs(saved))studioDraft=saved;}catch{}
 const profiles=studioProfiles();
 studioSelectOptions(el("studioPortrait"),profiles);
 studioSelectOptions(el("studioCopyPortrait"),profiles);
 studioSelectOptions(el("studioItem"),studioItems());
 el("studioItem").value=studioItems().includes("midnight_fedora")?"midnight_fedora":studioItems()[0];
 for(const slot of STUDIO_SLOTS)studioSelectOptions(el("studioContext_"+slot),HQ_SLOTS[slot].filter(k=>CINEMATIC_KEYS.has(k)),true);
 for(const id of ["studioPortrait","studioItem"])el(id).onchange=()=>{if(studioActive()){studioLoadPair();txt("studioStatus","Loaded saved pair. Save your adjustments before switching pairs.");}};
 for(const id of ["studioFrame",...STUDIO_SLOTS.map(s=>"studioContext_"+s)])el(id).onchange=studioDraw;
 for(const id of STUDIO_FIELDS)el(id).oninput=()=>{studioDraw();txt("studioStatus","Unsaved preview — save this pair to keep it.");};
 el("studioSave").onclick=()=>studioStorePair(el("studioPortrait").value,el("studioItem").value,studioRead());
 el("studioReset").onclick=()=>{if(!studioActive())return;studioWrite(STUDIO_DEFAULT);studioDraw();txt("studioStatus","Original base fit previewed. Save to remove this pair’s override.");};
 el("studioCopy").onclick=()=>studioStorePair(el("studioCopyPortrait").value,el("studioItem").value,studioRead());
 el("studioExport").onclick=()=>{if(!studioActive())return;el("studioExportText").value=studioExport();txt("studioStatus","Exported saved pairs only. Copy or download the JSON to commit the approved geometry.");};
 el("studioDownload").onclick=()=>{
  if(!studioActive())return;
  const payload=studioExport();el("studioExportText").value=payload;
  const url=URL.createObjectURL(new Blob([payload],{type:"application/json"})),link=document.createElement("a");
  link.href=url;link.download="studio_corrections.json";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 el("studioImport").onclick=()=>{
  if(!studioActive())return;
  try{const data=JSON.parse(el("studioExportText").value);
   if(data.schema!==1||data.base!==CINEMATIC_CONFIG.studio_base||!studioValidPairs(data.pairs))throw Error("Invalid export");
   if(!window.confirm("Replace this browser’s saved wardrobe calibration draft with the imported pairs?"))return;
   studioDraft=data.pairs;studioPersist();studioLoadPair();
  }catch{txt("studioStatus","Import refused: invalid geometry, portrait/item or calibration base.");}
 };
 txt("studioCount",Object.keys(studioDraft).length+" saved adjustments");
 txt("studioStatus","Adjust and save each pair; export approved geometry when finished.");
 el("studioExportText").value="";
 studioLoadPair();
}

/* RC1 username/password flows; no credential stored in browser storage. */
function setupRegistrationGates(){
 if(!S.config?.registration_gates)return;
 for(const id of ["privateLoginForm","privateInviteDetails","rcLegacyLabel","linkDiscord"])el(id)?.classList.add("hidden");
 el("rcPlayerForms").classList.remove("hidden");
 txt("rcDiscordLabel","STAFF ONLY");txt("discordLogin","Staff sign-in with Discord");
 const help=document.querySelector(".staff-oauth-help");if(help)help.textContent="Reserved for the two authorised event staff.";
 txt("authHelp","Keep invitations and passwords private.");txt("rcWelcomeText","Invitation-only player registration · Staff access");
 el("rcGuestChat").classList.remove("hidden");
 el("rcGuestChat").onclick=()=>{if(!S.streetsEmbedUrl)return notice("Chat is not configured.","error");el("rcGuestChatFrame").src=S.streetsEmbedUrl;el("rcGuestChatBox").classList.remove("hidden");};
 el("rcGuestChatClose").onclick=()=>{el("rcGuestChatFrame").removeAttribute("src");el("rcGuestChatBox").classList.add("hidden");};
 function clearPasswords(){for(const id of ["rcPassword","rcNewPassword","rcConfirm","rcReplacement","rcReplacementConfirm","rcInvite"])el(id).value="";}
 async function send(event,path,body,done){
  event.preventDefault();const b=event.target.querySelector("button[type=submit]");if(b.disabled||S.session)return;b.disabled=true;
  try{const result=await post(path,body,false);await done(result);}
  catch(e){txt("rcAuthStatus",e.message||"Request failed.");}finally{b.disabled=false;}
 }
 el("rcLogin").onsubmit=e=>void send(e,"/v1/auth/player/login",{username:el("rcUser").value.trim(),password:el("rcPassword").value},async result=>{
  if(result.password_change_required){el("rcChange").classList.remove("hidden");txt("rcAuthStatus","Choose a new password before continuing.");return;}
  clearPasswords();await finishPrivateLogin();
 });
 el("rcRegister").onsubmit=e=>{e.preventDefault();if(el("rcNewPassword").value!==el("rcConfirm").value){txt("rcAuthStatus","Passwords do not match.");return;}
  void send(e,"/v1/auth/player/register",{username:el("rcNewUser").value.trim(),password:el("rcNewPassword").value,invite:el("rcInvite").value.trim()},async()=>{clearPasswords();await finishPrivateLogin();});};
 el("rcForgot").onsubmit=e=>void send(e,"/v1/auth/player/forgot",{username:el("rcForgotUser").value.trim()},async result=>txt("rcAuthStatus",result.message));
 el("rcChange").onsubmit=e=>{e.preventDefault();if(el("rcReplacement").value!==el("rcReplacementConfirm").value){txt("rcAuthStatus","Passwords do not match.");return;}
  void send(e,"/v1/auth/player/change-temporary",{username:el("rcUser").value.trim(),password:el("rcPassword").value,replacement:el("rcReplacement").value},async()=>{clearPasswords();el("rcChange").classList.add("hidden");await finishPrivateLogin();});};
 el("rcRecoveryRefresh").onclick=()=>void refreshRecoveryRequests();
 el("rcClearTemporary").onclick=()=>{el("rcTemporaryPassword").value="";};
}
function updateRecoveryPanel(allowed){
 const panel=el("rcRecoveryPanel");if(!panel)return;
 const active=allowed&&S.config?.registration_gates;
 panel.classList.toggle("hidden",!active);
 if(!active&&el("rcTemporaryPassword"))el("rcTemporaryPassword").value="";
}
async function refreshRecoveryRequests(){
 if(!S.staffAllowed||!S.config?.registration_gates)return;
 const owner=arcadeOwner();
 try{
  const data=await get("/v1/staff/password-requests");if(!isArcadeOwner(owner)||!S.staffAllowed)return;
  txt("rcRecoveryCount",data.requests.length+" pending password recovery requests");
  const root=el("rcRecoveryList");root.replaceChildren();
  for(const req of data.requests){
   const line=document.createElement("div"),button=document.createElement("button");
   line.textContent=req.username+" · "+staffTime(req.requested_at)+" ";
   button.textContent="Issue temporary password";button.type="button";button.className="button button-outline";
   button.onclick=async()=>{if(!isArcadeOwner(owner)||!S.staffAllowed||!window.confirm("Have you independently verified this player's identity? Reset invalidates all old sessions."))return;
    button.disabled=true;try{const result=await post("/v1/staff/password-reset",{username:req.username,confirmed:true},true);
     if(!isArcadeOwner(owner)||!S.staffAllowed)return;
     el("rcTemporaryPassword").value=result.temporary_password;await refreshRecoveryRequests();
    }catch(e){notice(e.message,"error")}finally{button.disabled=false;}};
   line.append(button);root.append(line);
  }
 }catch(e){txt("rcRecoveryCount","Recovery requests unavailable.");}
}
