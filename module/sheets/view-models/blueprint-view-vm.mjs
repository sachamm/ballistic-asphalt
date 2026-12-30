// SPDX-License-Identifier: GPL-3.0-only
// What the Vehicle Blueprint's two pages show (UI/UX Workbench spec §5.1, §5.3), worked out from plain data without
// Foundry. blueprintView is the owner's page, over buildVehicleSchematicVM. blueprintPublicView is everyone else's, over
// buildPublicVehicleVM and nothing else: it is given no Items, no totals and no record to read them from.
import {isLongBody,isTruckBody} from "../../rules/armor-locations.mjs";
import {CORNERS,isCorner} from "../../rules/corner-mounts.mjs";
import {isOversizedHover} from "../../rules/hovercraft.mjs";
import {isTruckCab} from "../../rules/oversized.mjs";
import {rulesetBadge} from "../ruleset-view.mjs";
import {armorState,publicExteriorSvg,wireframeSvg} from "../blueprint-svg.mjs";
import {blueprintFamily,formatSpaceFraction} from "./vehicle-schematic-vm.mjs";

const L="BA.Blueprint.",EPS=1e-6;
export const REFIT_TOOLS=Object.freeze(["basic","improvised","mini","portable","garage"]);
const splitBody=body=>isLongBody(body)||isOversizedHover(body)||body==="yacht";
const placeGroup=body=>isTruckBody(body)?"PlaceTruck":splitBody(body)?"PlaceLong":"Place";
// The places each set of names covers.
const PLACES=Object.freeze({Place:["front","rear","left","right","top","underbody","deck"],PlaceLong:["front","rear","left","right","top","underbody","deck","leftBack","rightBack","topBack","underbodyBack","deckBack"],
  PlaceTruck:["front","left","right","top","underbody","cabBack","bedFront","leftBack","rightBack","topBack","underbodyBack","rear"]});

/** The name of a place on this body: a facing, a corner, a turret, or one nobody recorded. */
export function placeText(t,body,place) {
  if(["turret","turretBack"].includes(place))return t(`${L}Mount.${place}`);
  if(isCorner(place)&&CORNERS.includes(place))return t(`${L}Mount.${place}`);
  if(place==="unrecorded"||!place)return t(`${L}Mount.unrecorded`);
  // Something left over from another body can name a place this one lacks: it keeps the name it had there.
  const group=[placeGroup(body),...Object.keys(PLACES)].find(name=>PLACES[name].includes(place));
  return t(group?`${L}${group}.${place}`:`${L}Mount.unrecorded`);
}
/** {text, speech}: the exact fraction to show, and the words that say it. */
export function spacesText(t,value) {
  const text=formatSpaceFraction(value),key={"0":"none","1":"one","1/3":"third","2/3":"twoThirds","0.5":"half"}[text];
  return {text,speech:key?t(`${L}Spaces.${key}`):t(`${L}Spaces.many`,{count:text})};
}
export const poolLabel=(t,vm,pool)=>pool.kind==="facing"?t(`${L}Bay.facing`,{place:placeText(t,vm.body,pool.mount)}):pool.kind==="turret"?placeText(t,vm.body,pool.poolId)
  :pool.kind==="cargo"?t(`${L}Bay.${isTruckCab(vm.body)?"bed":"cargo"}`):pool.kind==="pod"?t(`${L}Bay.pod.${pool.podSide}`):pool.kind==="wing"?t(`${L}Bay.wing.${pool.wingSide}`):t(`${L}Bay.${pool.kind}`);
// The limit in words. A place that can't be used says why, with the rule's own reason where there is one.
export function poolFigures(t,pool) {
  if(pool.used===null)return {text:t(`${L}Bay.Unavailable`),speech:""};
  const used=spacesText(t,pool.used);
  if(pool.exempt)return {text:`${t(`${L}Bay.NoLimit`)} · ${t(`${L}Bay.Used`,{used:used.text})}`,speech:""};
  if(!pool.applicable&&pool.limit!==0)return {text:pool.refusalReasons[0]??t(`${L}Bay.HostNeeded`),speech:""};
  if(pool.limit===0&&pool.used<=EPS)return {text:t(`${L}Bay.ZeroCap`),speech:""};
  return {text:`${used.text} / ${formatSpaceFraction(pool.limit)}`,speech:t(`${L}Bay.UsedOf`,{used:used.speech,limit:formatSpaceFraction(pool.limit)})};
}
// Segments in Item order, then what the vehicle itself takes up, then free room. Past the limit each is marked as over.
function barView(t,pool) {
  if(pool.used===null||pool.limit===0&&pool.used<=EPS)return null;
  const {segments,total,showSixthTicks}=pool.bar,out=[];let at=0;
  const add=(grow,extra)=>{const from=at;at+=grow;out.push({grow:Math.round(grow*1000)/1000,over:pool.limit!==null&&!pool.exempt&&from+grow>pool.limit+EPS,...extra});};
  for(const {id,name,spaces,label} of segments)add(spaces,{id,name,label,ticks:showSixthTicks&&Math.abs(spaces-Math.round(spaces))>EPS?Array.from({length:Math.max(1,Math.round(spaces*6))},(_,index)=>index):[]});
  if(pool.used-at>EPS)add(pool.used-at,{name:t(`${L}Bay.BuiltIn`),label:formatSpaceFraction(pool.used-at),builtIn:true});
  const free=total-at;
  return {segments:out,free:free>EPS?Math.round(free*1000)/1000:0};
}
const hostRows=(t,attachments)=>attachments.map(({kind,label,spaces})=>({label:kind==="magazines"?label:t(`${L}Host.${kind}`),...spacesText(t,spaces)}));

function facingRows(t,vm,rows,{sheetId,selected,prefix=""}) {
  return rows.map(row=>{
    const key=prefix+row.facing,state=armorState(row);
    return {key,domId:`${sheetId}-facing-${key.replace(":","-")}`,label:prefix?t(`${L}Place.${row.facing}`):placeText(t,vm.body,row.facing),selected:selected?.kind==="facing"&&selected.key===key,
      armor:t(`${L}Armor.Plastic`,{now:row.plastic,max:row.plasticMax}),metal:row.hasMetal?t(`${L}Armor.Metal`,{now:row.metal,max:row.metalMax}):"",state,stateText:t(`${L}Armor.State.${state==="zero"&&row.plasticMax+row.metalMax<=0?"none":state}`)};
  });
}
export function crateRows(t,vm,crewName) {
  if(!vm.interiorOrderOffered)return null;
  return vm.interiorCrates.map(({location,items,lockedLast})=>({label:t(`${L}Crate.${location}`),locked:lockedLast===true,
    items:items.map(entry=>entry.role?{name:t(`${L}Crate.Person`,{role:t(`BA.Hub.Role.${entry.role}`),name:crewName(entry.id)})}:entry.id===location||entry.id===undefined?null:{name:entry.name}).filter(Boolean)}));
}

/** What the inspector says of one Item. `item` is {id, name, type, system}. */
function itemFacts(t,vm,item) {
  const data=item.system??{},rows=[],add=(key,value)=>rows.push({label:t(`${L}Fact.${key}`),value:String(value)});
  const pools=vm.pools.filter(pool=>pool.contributingItems.some(entry=>entry.id===item.id));
  add("place",pools.length?pools.map(pool=>poolLabel(t,vm,pool)).join(", "):data.location==="cargo"?t(`${L}Bay.cargo`):t(`${L}Rail.Heading`));
  add("spaces",spacesText(t,data.spaces).text);add("weight",t(`${L}Pounds`,{weight:Number(data.weight??0)*(Number(data.quantity??1)||1)}));
  if(data.durability?.max>0)add("durability",t(`${L}Of`,{now:data.durability.value,max:data.durability.max}));
  if(item.type==="weapon") {
    if(data.toHit)add("toHit",data.toHit);
    if(data.damage)add("damage",data.damage);
    if(data.ammunition?.max>0)add("ammunition",t(`${L}Of`,{now:data.ammunition.value,max:data.ammunition.max}));
  }
  return rows;
}
function inspectorView(input) {
  const {t,vm,selected,items,sheetId,arc}=input;
  if(selected?.kind==="item") {
    const item=items.find(entry=>entry.id===selected.id);
    if(!item)return null;
    const entry=vm.pools.flatMap(pool=>pool.contributingItems).find(row=>row.id===item.id)??vm.zeroSpaceRail.find(row=>row.id===item.id);
    return {kind:"item",heading:item.name,facts:itemFacts(t,vm,item),hosts:hostRows(t,entry?.hostAttachments??[]),itemId:item.id,openId:`${sheetId}-open-item`,arc:arc?{svg:arc.svg,text:arc.text}:null};
  }
  if(selected?.kind==="facing") {
    const [board,face]=selected.key.includes(":")?selected.key.split(":"):["",selected.key];
    const source=board==="sidecar"?vm.sidecarBoard?.facings:board==="bedBox"?vm.bedBoxBoard?.facings:vm.facings,prefix=board?`${board}:`:"";
    const row=facingRows(t,vm,(source??[]).filter(entry=>entry.facing===face),{sheetId,selected,prefix})[0];
    if(!row)return null;
    const pool=board?null:vm.pools.find(entry=>entry.poolId===`facing:${face}`),facts=[{label:t(`${L}Fact.armor`),value:[row.armor,row.metal,row.stateText].filter(Boolean).join(" · ")}];
    if(pool)facts.push({label:t(`${L}Fact.weaponSpaces`),value:poolFigures(t,pool).text},{label:t(`${L}Fact.weapons`),value:pool.contributingItems.map(entry=>entry.name).join(", ")||t(`${L}None`)});
    return {kind:"facing",heading:board?t(`${L}Board.${board}Place`,{place:row.label}):row.label,facts,hosts:[],arc:null};
  }
  return null;
}

/** Whether this vehicle may be refitted now, for the badge. `access` is effectiveWorkshopAccess's answer. */
function workshopView(t,{access,open,gm}) {
  return {badge:access.allowed?"ok":"warn",text:t(`${L}Workshop.${access.mode}`),reason:access.reason??"",
    // Only a policy that locks built vehicles has a lock to open.
    toggle:gm&&access.canToggleWorkshopLock&&access.policy==="campaign-locked"?{open,label:t(`${L}Workshop.${open?"Relock":"Open"}`)}:null};
}
export const stockText=(t,vm,{section,facing,layer,remainingPoints,totalPoints,purchaseCost})=>t(`${L}Paid.Row`,{place:section==="sidecar"?t(`${L}Board.sidecarPlace`,{place:placeText(t,"midsize",facing)}):section==="bedBox"?t(`${L}Board.bedBoxPlace`,{place:placeText(t,"midsize",facing)}):placeText(t,vm.body,facing),
  layer:t(`${L}Paid.Layer.${layer==="metal"?"metal":"plastic"}`),left:remainingPoints,total:totalPoints,cost:purchaseCost??0});
function paidView(input) {
  const {t,vm,sheetId,gm,paid,clear}=input,{stock,log,mechanics,refusal=""}=paid;
  return {refusal,mechanicId:`${sheetId}-mechanic`,toolsId:`${sheetId}-tools`,
    mechanics:mechanics.map(({id,name})=>({value:id,label:name,selected:id===paid.mechanic})),tools:REFIT_TOOLS.map(value=>({value,label:t(`${L}Tools.${value}`),selected:value===paid.tools})),
    mayInstall:!refusal&&mechanics.length>0,noMechanic:!mechanics.length,
    rows:stock.map((entry,index)=>({stock:entry.stockId,text:stockText(t,vm,entry),installId:`${sheetId}-install-${index}`,clearId:`${sheetId}-clear-${index}`,mayClear:gm&&!input.encounterActive})),
    attempts:log.filter(entry=>entry.operation==="installArmor").slice(-5).reverse().map(entry=>t(`${L}Paid.Attempt.${entry.success?"done":"failed"}`,{points:entry.appliedPoints??0,total:entry.total??"?",needed:entry.threshold??"?",minutes:entry.minutes??0})),
    clear:clear?{text:stockText(t,vm,clear.entry),headingId:`${sheetId}-clear-heading`,confirmId:`${sheetId}-clear-confirm`}:null};
}

/**
 * input: {t, sheetId, ruleset, name, bodyName, vm, items, selected:{kind:"item", id}|{kind:"facing", key}|null, arc:{svg, text}|null,
 * fittings, crewName(id), access, workshopOpen, gm, encounterActive, initialized, paid:{stock, log, mechanics, mechanic, tools,
 * refusal}, clear, deploy:{refusal}, busy, status, failed}.
 */
export function blueprintView(input) {
  const {t,sheetId,vm,selected=null}=input,chosen={sheetId,selected},{totals}=vm,railed=new Set(vm.zeroSpaceRail.map(row=>row.id));
  const boards=[];
  if(vm.sidecarBoard)boards.push({key:"sidecar",headingId:`${sheetId}-board-sidecar`,heading:t(`${L}Board.sidecar`),note:t(`${L}Board.${vm.sidecarBoard.attached?"Attached":"Jettisoned"}`),facings:facingRows(t,vm,vm.sidecarBoard.facings,{...chosen,prefix:"sidecar:"})});
  if(vm.bedBoxBoard)boards.push({key:"bedBox",headingId:`${sheetId}-board-bedBox`,heading:t(`${L}Board.bedBox`),note:t(`${L}Board.BoxSpaces`,{used:formatSpaceFraction(vm.bedBoxBoard.weaponUsed),limit:formatSpaceFraction(vm.bedBoxBoard.weaponLimit)}),facings:facingRows(t,vm,vm.bedBoxBoard.facings,{...chosen,prefix:"bedBox:"})});
  const words=svgWords(t),picked=selected?.kind==="facing"?selected.key:"";
  const figure=(key,now,max)=>({label:t(`${L}Total.${key}`),value:now===null||now===undefined?t(`${L}Bay.Unavailable`):max===undefined?String(now):t(`${L}Of`,{now,max})});
  return {
    sheetId,name:input.name,ruleset:rulesetBadge(input.ruleset),summary:t(`${L}Summary`,{family:t(`${L}Family.${vm.family}`),body:input.bodyName}),busy:input.busy===true,status:input.status??"",failed:input.failed===true,
    svg:wireframeSvg(vm,{fittings:input.fittings,selected:picked,words}),
    facings:facingRows(t,vm,vm.facings,chosen),boards,
    notes:[...(vm.centerlineExposed?[t(`${L}Note.Exposed`)]:[]),...(vm.wheelCount?[t(`${L}Note.Wheels`,{count:vm.wheelCount})]:[]),...(vm.hoverSkirts.length?[t(`${L}Note.Skirts`,{count:vm.hoverSkirts.length})]:[]),
      ...(vm.family==="bus"&&["turret","turretBack"].every(place=>vm.pools.some(pool=>pool.poolId===place))?[t(`${L}Note.Higher`,{place:placeText(t,vm.body,vm.higherTurret)})]:[]),...(vm.family==="helicopter"?[t(`${L}Note.Helicopter`,{count:vm.helicopterTurretCap})]:[]),
      ...(input.fittings??[]).filter(part=>part.kind==="gear"&&part.type.startsWith("wheels")).map(part=>t(`${L}Note.${part.type==="wheels"?"GearDown":"GearUp"}`))],
    totals:[figure("weight",totals.weight,totals.maxLoad||undefined),figure("cost",totals.cost)],errors:totals.valid?[]:totals.errors,
    bays:vm.pools.filter(pool=>pool.applicable||pool.contributingItems.length||pool.kind==="facing").map((pool,index)=>({
      key:pool.poolId,headingId:`${sheetId}-bay-${index}`,label:poolLabel(t,vm,pool),...poolFigures(t,pool),over:pool.overage>0?t(`${L}Bay.Over`,{count:formatSpaceFraction(pool.overage)}):"",bar:barView(t,pool),
      notes:[...pool.nonSpaceConstraints,...(pool.applicable?pool.refusalReasons:[])],
      // What takes no space is listed once, in the rail.
      items:pool.contributingItems.filter(entry=>entry.spaces>0||!railed.has(entry.id)).map(entry=>({id:entry.id,domId:`${sheetId}-bay-${index}-${entry.id}`,name:entry.name,...spacesText(t,entry.spaces),hosts:hostRows(t,entry.hostAttachments),selected:selected?.kind==="item"&&selected.id===entry.id}))
    })),
    rail:vm.zeroSpaceRail.map(({id,badge,name,hostAttachments})=>({id,badge,name,domId:`${sheetId}-rail-${id}`,hosts:hostRows(t,hostAttachments),selected:selected?.kind==="item"&&selected.id===id})),
    crates:crateRows(t,vm,input.crewName),inspector:inspectorView(input),
    workshop:workshopView(t,{access:input.access,open:input.workshopOpen,gm:input.gm}),
    // A reset build can still have paid armor waiting, which a GM may want to clear.
    paid:input.initialized||input.paid.stock.length?paidView(input):null,deploy:{refusal:input.deploy.refusal,ready:!input.deploy.refusal}
  };
}
const svgWords=t=>({front:t(`${L}Svg.Front`),left:t(`${L}Svg.Left`),right:t(`${L}Svg.Right`),exposed:t(`${L}Svg.Exposed`)});

/** The Public Exterior. `vm` is buildPublicVehicleVM's result; `bodyName` the body's public name. */
export function blueprintPublicView({t,sheetId,bodyName,vm}) {
  const where=({mount,sidecar})=>sidecar?t(`${L}Board.sidecarPlace`,{place:placeText(t,"midsize",mount)}):placeText(t,vm.body,mount);
  // A corner stored as "front-left" names a wheel place; it is said the same way for a real guard and an imitation.
  const fitting=({kind,mount,corner,raised})=>{
    const place=corner?t(`${L}Corner.${corner}`):kind==="turret"&&mount==="turretBack"?t(`${L}Mount.turretBack`):"",name=t(`${L}Fitting.${kind}`);
    return {name:place?t(`${L}Public.At`,{name,place}):name,note:raised===false?t(`${L}Public.Lowered`):""};
  };
  return {
    sheetId,name:vm.name,summary:t(`${L}Summary`,{family:t(`${L}Family.${blueprintFamily(vm.body)}`),body:bodyName}),destroyed:vm.destroyed,svg:publicExteriorSvg(vm,{words:svgWords(t)}),
    places:vm.facings.filter(row=>!row.hiddenBehindBed).map(row=>placeText(t,vm.body,row.facing)),
    extras:[...(vm.hasSidecar?[t(`${L}Board.sidecar`)]:[]),...(vm.hasBedBox?[t(`${L}Board.bedBox`)]:[])],
    ports:vm.ports.map(port=>({name:t(`${L}Port.${port.category}`),place:where(port),decoy:port.decoyObserved===true})),
    fittings:vm.fittings.map(fitting),known:vm.knownWeapons.map(entry=>t(`${L}Public.At`,{name:entry.name,place:where(entry)}))
  };
}
