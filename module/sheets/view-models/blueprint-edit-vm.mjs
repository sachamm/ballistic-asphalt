// SPDX-License-Identifier: GPL-3.0-only
// All Builder controls are derived from a plain proposed vehicle. The same descriptors
// constrain change events, including events from controls rendered before a relock.
import {INSTALLABLE_PRESETS} from "../../data/equipment.mjs";
import {bodyDisplayName} from "../../data/stock-designs.mjs";
import {BODIES,PLASTIC_CORE_SOURCE,builtBody} from "../../rules/construction.mjs";
import {PLANTS} from "../../rules/power-plants.mjs";
import {offeredTireTypes} from "../../rules/tire-change.mjs";
import {offeredArmorTypes,RADAR_PROOF_SOURCE} from "../../rules/armor-types.mjs";
import {GAS_SOURCE,GAS_ENGINES,ENGINE_MOD_NAMES,engineTakesMod,isGasEngine,gasEngineName} from "../../rules/gasoline.mjs";
import {isBusBody,isTruckCab,busDesignerChoices,truckDesignerChoices} from "../../rules/oversized.mjs";
import {isCarTrailer,isVanTrailer,isFlatbedTrailer,trailerWheels} from "../../rules/car-trailers.mjs";
import {isTractorBody,isSemiTrailer,isSemiFlatbed,tractorDesignerChoices,semiTrailerDesignerChoices} from "../../rules/big-rigs.mjs";
import {SIDECAR_FRAMES,SIDECAR_SUSPENSIONS,sidecarAllowedForBody} from "../../rules/cycles-trikes.mjs";
import {isDragster} from "../../rules/drag-racing.mjs";
import {boatDesignerChoices,watercraftDesignerChoices,isBoatHull,isWatercraftFrame,BOAT_PLANT_NAMES} from "../../rules/boats.mjs";
import {hoverDesignerChoices,isHoverBody} from "../../rules/hovercraft.mjs";
import {helicopterDesignerChoices,isHelicopterBody,isGrasshopperEligibleBody,GRASSHOPPER_SPEC} from "../../rules/helicopters.mjs";
import {bodyOffered,rulesetBadge} from "../ruleset-view.mjs";
import {constructionFamily} from "../../rules/vehicles.mjs";
import {allowedFamilies} from "../../rules/publications.mjs";
import {isDeluxeRuleset} from "../../rules/ruleset.mjs";
import {isDeluxeSemiTrailer} from "../../rules/deluxe/construction-heavy.mjs";
import {blueprintFamily,formatSpaceFraction} from "./vehicle-schematic-vm.mjs";
import {crateRows,placeText,poolFigures,poolLabel,stockText} from "./blueprint-view-vm.mjs";

const L="BA.Blueprint.",B=L+"Builder.";
const words=value=>String(value).replace(/([a-z])([A-Z])/g,"$1 $2");
const title=(t,value)=>value===""?t(L+"None"):words(value);
const plantLabel=(t,key)=>Object.hasOwn(PLANTS,key)?t("BA.PowerPlant."+key):
  isGasEngine(key)?gasEngineName(key):BOAT_PLANT_NAMES[key]??title(t,key);

function choices(d,ruleset){
  const {body}=d;
  if(isTruckCab(body))return truckDesignerChoices(d);
  if(isBusBody(body))return busDesignerChoices(d);
  if(isTractorBody(body))return tractorDesignerChoices(d,{ruleset});
  // An older design may name a trailer that this edition cannot build. Keep
  // its settings visible until the builder chooses a supported replacement.
  if(isSemiTrailer(body))return semiTrailerDesignerChoices(d,isDeluxeSemiTrailer(body)?{ruleset}:{});
  if(isBoatHull(body))return boatDesignerChoices(d);
  if(isWatercraftFrame(body))return watercraftDesignerChoices(d);
  if(isHoverBody(body))return hoverDesignerChoices(d);
  if(isHelicopterBody(body))return helicopterDesignerChoices(d,{ruleset});
  return {};
}

export function designFields({system,access,publications,ruleset,t}) {
  const d=system.design,{body}=d,family=blueprintFamily(body),allowed=allowedFamilies(publications,ruleset);
  const list=[],c=choices(d,ruleset),deluxe=isDeluxeRuleset(ruleset);
  const bodies=Object.keys(BODIES).filter(key=>deluxe?bodyOffered(key,{ruleset,families:allowed,publications,saved:body}):
    key===body||allowed.has(constructionFamily(key)));
  const field=(key,opts={},step=2,fixed=true)=>list.push({key,step,label:t(B+"Field."+key),
    locked:fixed&&!access.canEditStructure,value:d[key]??0,...opts});
  function select(key,values,step=2,fixed=true,label=v=>title(t,v),fallback=""){
    const current=d[key]||fallback;
    const options=[...new Set([...values,...(current!==""?[current]:[])])].filter(v=>v!=null)
      .map(value=>({value,label:label(value),selected:value===current}));
    field(key,{options},step,fixed);
  }
  const flags=(...keys)=>keys.forEach(key=>field(key,{flag:true,checked:Boolean(d[key])}));
  const count=(key,max)=>field(key,{max});
  const types=key=>select(key,offeredArmorTypes(d[key],publications.has(RADAR_PROOF_SOURCE.publication),{ruleset}),4,false,v=>t("BA.Item.Choice."+v),"plastic");
  field("body",{options:bodies.map(value=>({value,label:t(L+"Summary",{family:t(L+"Family."+blueprintFamily(value)),body:bodyDisplayName(value)}),selected:value===body}))},1);
  field("budget",{},1,false);
  select("chassis",c.chassis??["light","standard","heavy","extraHeavy"]);
  select("suspension",c.suspension??["light","improved","heavy","offroad"]);
  const trailer=isCarTrailer(body)||isSemiTrailer(body),craft=["boat","hovercraft","helicopter"].includes(family);
  if(!trailer){
    const plants=d.grasshopper?GRASSHOPPER_SPEC.allowedPlants:c.plant??[...Object.keys(PLANTS),...Object.keys(GAS_ENGINES)];
    select("plant",plants.filter(k=>!isGasEngine(k)||publications.has(GAS_SOURCE.publication)),2,false,k=>plantLabel(t,k));
    if(isGasEngine(d.plant))for(const [mod,label] of Object.entries(ENGINE_MOD_NAMES)){
      if(engineTakesMod(d.plant,mod))list.push({key:"mod-"+mod,mod,label,step:2,flag:true,checked:d.engineMods?.includes(mod)});
    }
    if(family!=="cycle")select("driverSide",["left","right"],3,true,v=>title(t,v),"left");
  }
  if(!craft){
    if(!trailer&&!c.wheels)count("wheels",6);
    select("tire",c.tire??offeredTireTypes(d.tire,{plasticCoreAllowed:publications.has(PLASTIC_CORE_SOURCE.publication)}),2,false,k=>t("BA.TireType."+k));
    for(const key of ["steelbelt","radial","offroad","tireFireproof","slick","snowTire"]){
      if(!c.flag||c.flag(key))field(key,{flag:true,checked:Boolean(d[key])},2,false);
    }
    if(!trailer&&family!=="bigRig"){
      select("hitch",["","light","standard","heavy","extraHeavy"]);
      if(d.hitch){select("hitchRelease",["","explosive","quickRelease"]);count("hitchArmor");}
    }
  }
  for(const key of ["streamlined","sloped","lightFrame",...(trailer||isGasEngine(d.plant)?[]:["platinumCatalysts","superconductors","extraCells"])]){
    if(!c.flag||c.flag(key))flags(key);
  }
  if(body==="pickup")count("cabExtension");
  if(family==="trike")flags("reversed");
  if(["cycle","trike"].includes(family))flags("highOutputCells");
  if(family==="cycle"){flags("windShell");if(d.windShell)count("windShellArmor");}
  if(sidecarAllowedForBody(body)||d.sidecar){
    select("sidecar",["",...Object.keys(SIDECAR_FRAMES)]);
    if(d.sidecar){
      select("sidecarSide",["left","right"]);
      select("sidecarSuspension",Object.keys(SIDECAR_SUSPENSIONS));
      types("sidecarArmorType");
      if(!deluxe)select("sidecarMetalFinish",["plain","reflective"],4,false);
    }
  }
  if(isDragster(body))select("enginePosition",["rear","front"]);
  if(isTruckCab(body)){select("bed",c.bed);if(d.bed)flags("cabDoors");}
  if(isBusBody(body)){field("luxuryPassengers",{},3);flags("assaultRamp");}
  if(isVanTrailer(body))select("trailerConversion",["","reefer","tanker","dumper"]);
  if(isTractorBody(body)){
    count("fifthWheelGuard");count("sleeperAreas");flags("windjammer","windjammerRetract");count("windjammerArmor",10);
  }
  if(isSemiTrailer(body)){
    select("kingpin",c.kingpin);
    select("trailerFrontWheels",c.frontWheels,2,true,String,0);
    flags("wheelRamps","assaultRamp","emergencyPlate");
  }
  if(isFlatbedTrailer(body)||isSemiFlatbed(body)||isTruckCab(body)&&d.bed==="open")flags("bedBox");
  if(trailer||isBusBody(body)||isTruckCab(body))select("higherTurret",["turret","turretBack"],2,false);
  if(isBoatHull(body)){
    select("boatTop",c.boatTop);count("propellers",2);count("oars");
    flags("boatDeck","jetDrive","twinHull","weightedKeel","externalKeel");
  }
  if(family==="boat"){flags("hydrofoils","metalHydrofoils");count("weaponWingSize");count("wingArmor");}
  if(isHoverBody(body)){
    select("thrustFans",c.thrustFans,2,true,String,3);select("skirtType",c.skirtType);
    flags("turbofans","skirtFireproof","verticalStabilizer");
    types("fanArmorType");
    for(let i=0;i<(d.thrustFans??3);i++)list.push({key:"fan-"+i,fan:i,step:4,label:t(B+"Fan",{n:i+1}),value:d.fanArmor?.[i]??0});
  }
  if(isGrasshopperEligibleBody(body)||d.grasshopper)flags("grasshopper");
  if(isHelicopterBody(body)||d.grasshopper){
    flags("stowaway","pontoons");
    if(!deluxe){
      flags("cacr","improvedTail","retractableLandingGear");
      count("extraMainBlades",3);count("extraTailBlades",3);count("maneuverFoils");
      count("mainRotorArmor",10);count("tailRotorArmor",10);
    }
  }
  types("armorType");
  if(!deluxe)select("metalFinish",["plain","reflective"],4,false);
  return list;
}

export function designPatch(design,field,value){
  const {key,mod,fan}=field;
  if(mod)return {engineMods:value?[...new Set([...(design.engineMods??[]),mod])]:(design.engineMods??[]).filter(k=>k!==mod)};
  if(fan!==undefined)return {fanArmor:Array.from({length:design.thrustFans??3},(_,i)=>i===fan?value:design.fanArmor?.[i]??0)};
  const patch={[key]:value};
  if(key==="plant")patch.engineMods=[];
  if(key==="windShell"&&!value)patch.windShellArmor=0;
  if(key==="bed"){if(value!=="open")patch.bedBox=false;if(!value)patch.cabDoors=false;}
  if(key==="hitch"&&!value)Object.assign(patch,{hitchRelease:"",hitchArmor:0});
  if(key==="body"&&isCarTrailer(value))patch.wheels=trailerWheels(value);
  if(["retractableLandingGear","trailerFrontWheels"].includes(key))patch.wheels=builtBody({...design,...patch,wheels:undefined}).wheels;
  return patch;
}

export function moveCrate(order,from,delta){
  const next=[...order],to=from+delta;
  if(!Number.isInteger(from)||Math.abs(delta)!==1||!next[from]||!next[to])return null;
  [next[from],next[to]]=[next[to],next[from]];
  return next.join("-");
}

export function dropState(pool,hovered){
  const valid=pool.dropCompatibility?.valid;
  return {valid:valid===true,invalid:valid===false,hovered:pool.destinationId===hovered};
}

// Construction currently returns messages, without paths. Prefer a named control,
// then a matching facing, then the equipment section for item-specific refusals.
function problemTarget(message,fields,boards,bays){
  const face=boards.flatMap(board=>board.cells).find(cell=>message.toLowerCase().includes(cell.facing.toLowerCase()));
  if(/armor/i.test(message)&&face)return {step:4,target:face.key+"-max"};
  const field=fields.find(row=>!row.locked&&message.toLowerCase().includes(words(row.key).toLowerCase()));
  if(field)return {step:field.step,target:field.key};
  if(/armor|weight|load/i.test(message))return {step:4,target:boards[0].cells[0]?.key+"-max"};
  if(/power|engine|plant/i.test(message))return {step:2,target:"plant"};
  if(/crew|driver|gunner|passenger/i.test(message))return {step:3,target:"heading"};
  const bay=bays.find(row=>row.over||row.key.startsWith("facing:")&&message.toLowerCase().includes(row.key.slice(7).toLowerCase()));
  return {step:5,target:bay?.id??"catalogue"};
}

function reviewLabel(input,entry){
  const {t,names,vm}=input;
  if(typeof entry!=="string")return t(B+"Remap",{field:t(B+"Field."+entry.field),from:entry.from,to:entry.to});
  if(names?.has(entry))return names.get(entry);
  if(["windShell","sidecar","bedBox"].includes(entry))return t(B+"Field."+entry);
  const armor=/^(armor|sidecarArmor|bedBoxArmor)\.(\w+)$/.exec(entry);
  if(armor){
    const [,section,face]=armor;
    const board=section==="armor"?t(L+"Armor.Heading"):t(L+"Board."+section.replace("Armor",""));
    return board+" · "+placeText(t,section==="armor"?vm.body:"midsize",face);
  }
  return INSTALLABLE_PRESETS[entry]?.name??entry;
}

export function blueprintEditView(input){
  const {t,sheetId,name,system,vm,step,access,changes,review,crewName,ruleset,dirty,busy,blocked,recovery,errors}=input;
  const fields=designFields(input),metal=!isDeluxeRuleset(ruleset);
  const board=(section,heading,rows)=>({section,heading,cells:rows.map(({facing})=>{
    const cell=system[section]?.[facing];
    return {key:section+"-"+facing,section,facing,label:placeText(t,section==="armor"?vm.body:"midsize",facing),
      max:cell?.max??0,metalMax:cell?.metalMax??0,metal:metal||Boolean(cell?.metalMax)};
  })});
  const boards=[board("armor",t(L+"Armor.Heading"),vm.facings)];
  if(vm.sidecarBoard)boards.push(board("sidecarArmor",t(L+"Board.sidecar"),vm.sidecarBoard.facings));
  if(vm.bedBoxBoard)boards.push(board("bedBoxArmor",t(L+"Board.bedBox"),vm.bedBoxBoard.facings));
  const bays=vm.pools.filter(pool=>pool.applicable||pool.kind==="facing").map((pool,i)=>({
    id:"bay-"+i,key:pool.destinationId,label:poolLabel(t,vm,pool),...poolFigures(t,pool),over:pool.overage>0,
    ...dropState(pool,input.hovered),unavailable:!pool.applicable,
    items:pool.contributingItems.map(item=>item.name).join(", ")
  }));
  const readOnly=busy||!!blocked||!!recovery||!access.allowed;
  const steps=Array.from({length:6},(_,i)=>({number:i+1,label:t(B+"Step"+(i+1)),current:i+1===step}));
  const selected=steps[step-1];
  const staged=changes.installs.map(({presetKey,variant,destinationId},index)=>({
    index,name:INSTALLABLE_PRESETS[variant||presetKey]?.name??presetKey,
    destination:bays.find(row=>row.key===destinationId)?.label??destinationId
  }));
  const problems=errors.map(message=>({message,...(message===input.reservationError
    ?{step:4,target:boards[0].cells[0]?.key+"-max"}:problemTarget(message,fields,boards,bays))}));
  return {sheetId,name,ruleset:rulesetBadge(ruleset),steps,heading:selected.label,step,dirty,busy,readOnly,blocked,recovery,
    status:input.status,failed:input.failed,locked:access.originalConstructionLocked,
    summary:t(L+"Summary",{family:t(L+"Family."+vm.family),body:bodyDisplayName(vm.body)}),
    fields:fields.filter(row=>row.step===step),armor:step===4,equipment:step===5,crew:step===3,validate:step===6,
    crewList:(system.crew??[]).map(({actorId,role})=>t(L+"Crate.Person",{role:t("BA.Hub.Role."+role),name:crewName(actorId)})),
    crates:crateRows(t,vm,crewName)?.map((row,index)=>({...row,index,first:index===0,last:index===vm.interiorOrder.length-1})),
    boards,stock:(system.service?.armorStock??[]).map(entry=>stockText(t,vm,entry)),
    bays,staged,problems,canSave:!readOnly&&!problems.length&&!review,canReset:access.canResetBuild&&system.initialized&&!readOnly,
    saveLabel:t(B+(system.initialized?"Save":"Build")),next:step<6?step+1:null,previous:step>1?step-1:null,
    totals:[["weight",vm.totals.weight,vm.totals.maxLoad],["cost",vm.totals.cost],["spaces",input.usedSpaces,input.spaces]]
      .map(([key,n,max])=>({label:t(key==="spaces"?"BA.Spaces":L+"Total."+key),value:n==null?t(L+"Bay.Unavailable"):max==null?String(n):t(L+"Of",{now:formatSpaceFraction(n),max})})),
    review:review?{body:bodyDisplayName(input.proposedBody),groups:["retained","remapped","removed","unresolved"].map(key=>({
      label:t(B+key),entries:review[key].map(entry=>reviewLabel(input,entry))
    }))}:null};
}
