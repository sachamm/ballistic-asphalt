// SPDX-License-Identifier: GPL-3.0-only
// The draft and the GM each derive the proposed equipment from catalogue keys. Item sources,
// calculated stats, current damage and construction records never come from the request.
import {INSTALLABLE_PRESETS} from "../data/equipment.mjs";
import {BODIES,FACINGS,builtBody,construction,sizeConvertible,weaponSpacesByFacing} from "../rules/construction.mjs";
import {bodyFacings} from "../rules/armor-locations.mjs";
import {isCarTrailer} from "../rules/car-trailers.mjs";
import {isSemiTrailer} from "../rules/big-rigs.mjs";
import {isBusBody} from "../rules/oversized.mjs";
import {isWatercraftFrame} from "../rules/boats.mjs";
import {aeroCounts,cutterWithRamplate} from "../rules/equipment.mjs";
import {IDLE_PLANT,runningPlantType} from "../rules/second-plant.mjs";
import {carriedTires} from "../rules/tire-fit.mjs";
import {fitMagazineHardware,MAGAZINE_HARDWARE} from "../rules/purchases.mjs";
import {boxWeapon} from "../rules/ammo-box.mjs";
import {requireAllowedPreset} from "../rules/publications.mjs";
import {fixedCraftMount,requireCraftFit} from "../rules/craft-equipment.mjs";
import {classifyCatalogPreset} from "./view-models/catalog-categories.mjs";
import {activeFacingsFor,buildVehicleSchematicVM,projectCandidateForPool} from "./view-models/vehicle-schematic-vm.mjs";

const idOf=item=>item._id??item.id;
const builtRecord=system=>system.initialized||Boolean(system.installedPlant);
export const draftItemId=index=>"draft-"+index;
export function resolveDraftHost(request,ids){
  if(!/^draft-\d+$/.test(request.hostItemId))return request;
  if(!ids.has(request.hostItemId))throw new Error("Choose a retained host weapon.");
  return {...request,hostItemId:ids.get(request.hostItemId)};
}
const sections=["armor","sidecarArmor","bedBoxArmor"];
const faces=(design,key)=>key==="armor"?bodyFacings(design.body):
  (key==="sidecarArmor"?design.sidecar:design.bedBox)?FACINGS:[];
const copy=structuredClone;
const remaining=(old,value,max,next)=>Math.max(0,Math.min(next,next-((old?.[max]??0)-(old?.[value]??0))));

export function proposedArmor(system,design,changes={}) {
  return Object.fromEntries(sections.map(key=>{
    const active=faces(design,key),input=changes[key]??{};
    for(const [face,cell] of Object.entries(input)) {
      if(!active.includes(face)||!cell||typeof cell!=="object"||Array.isArray(cell)||
        Object.entries(cell).some(([name,n])=>!["max","metalMax"].includes(name)||!Number.isSafeInteger(n)||n<0))
        throw new Error("Choose an available armor facing and whole, non-negative armor maxima.");
    }
    const board=Object.fromEntries([...new Set([...Object.keys(system[key]??{}),...active])].map(face=>{
      const old=system[key]?.[face],on=active.includes(face);
      const max=on?(input[face]?.max??old?.max??0):0,metalMax=on?(input[face]?.metalMax??old?.metalMax??0):0;
      return [face,{max,metalMax,value:system.initialized?remaining(old,"value","max",max):max,
        metal:system.initialized?remaining(old,"metal","metalMax",metalMax):metalMax}];
    }));
    return [key,board];
  }));
}

// Keep grandfathered mounts separate from new ones. The installed primary plant is already
// counted by construction, apart from its protective fittings.
export function proposedOptions(system,items,{installed=items,save=true,...context}={}) {
  const {design,crew=[],conditions,speed}=system,body=design.body;
  const trailer=isCarTrailer(body)||isSemiTrailer(body),built=builtRecord(system);
  const layer=(key,field)=>Object.fromEntries(faces(design,key).map(face=>[face,system[key]?.[face]?.[field]??0]));
  const virtualItems=items.flatMap(item=>{
    const data=item.system;
    if(data.plantType)return [{...item,system:{...data,kind:IDLE_PLANT}}];
    if(!["plant",IDLE_PLANT].includes(data.kind))return [item];
    if(!data.componentArmor?.max&&!data.fireInsulated)return [];
    return [{id:idOf(item),type:item.type,system:{kind:"plant",location:data.location,gas:data.gas,
      componentArmor:data.componentArmor,fireInsulated:data.fireInsulated}}];
  });
  virtualItems.push(...carriedTires(system.service?.salvaged),...(system.tow?.carriedVehicles??[]).map((entry,i)=>({
    id:"carried-"+i,type:"component",system:{kind:"cargo",location:"cargo",weight:Number(entry.weight??0),spaces:Number(entry.spaces??0),cost:0}
  })));
  return {...design,camperShell:system.originalConstruction?.camperShell,...context,conditions,speed,
    crew:crew.filter(m=>m.role!=="passenger").length||(trailer?0:1),
    passengers:Math.max(0,crew.filter(m=>m.role==="passenger").length-(isBusBody(body)?design.luxuryPassengers??0:0)),
    gunners:crew.filter(m=>["gunner","tripodGunner"].includes(m.role)).length,
    tripodOperators:crew.filter(m=>m.role==="tripodGunner").length,
    armor:layer("armor","max"),metal:layer("armor","metalMax"),
    sidecarArmor:layer("sidecarArmor","max"),sidecarMetal:layer("sidecarArmor","metalMax"),
    bedBoxArmor:layer("bedBoxArmor","max"),bedBoxMetal:layer("bedBoxArmor","metalMax"),
    sidecarAttached:workshopSidecarAttached(system,save),sidecarPassenger:Boolean(design.sidecar&&system.sidecar?.passengerId),
    secondPlantRunning:runningPlantType(items),mountedSpaces:built?weaponSpacesByFacing(installed):{},
    mountedAero:built?aeroCounts(installed):{},mountedCutterRamplate:built&&cutterWithRamplate(installed),
    mountedWatercraftGear:built&&isWatercraftFrame(body)?installed.filter(i=>i.system.location!=="cargo")
      .map(i=>({id:idOf(i),kind:i.system.kind,quantity:i.system.quantity??1})):[],items:virtualItems};
}

export const workshopSidecarAttached=({design,initialized,sidecar},save)=>
  Boolean(design.sidecar&&(save||!initialized||sidecar?.attached!==false));

function presetFor({presetKey,variant},design,publications) {
  const entry=key=>typeof key==="string"&&Object.hasOwn(INSTALLABLE_PRESETS,key)
    ?classifyCatalogPreset(INSTALLABLE_PRESETS[key],{key}):null;
  const key=variant??presetKey,base=entry(presetKey),chosen=entry(key===""?presetKey:key);
  if(!base||!chosen||chosen.variantGroupKey!==base.variantGroupKey||chosen.tabId!==base.tabId)
    throw new Error("Choose a listed vehicle preset and one of its variants.");
  if(chosen.dedicatedCommand)throw new Error("Use the dedicated installation command for this equipment.");
  const preset=INSTALLABLE_PRESETS[key===""?presetKey:key];
  if(publications){requireAllowedPreset(preset,publications);requireCraftFit(preset,design,publications);}
  return sizeConvertible(copy(preset),design);
}

export function stageVehiclePreset(system,items,request,id,{publications,context={}}={}) {
  const {destinationId,hostItemId,presetKey}=request;
  const host=hostItemId?items.find(item=>idOf(item)===hostItemId):null;
  if(hostItemId&&(!host||host.type!=="weapon"||host.system.location==="cargo"||host.system.personal))
    throw new Error("Choose an installed host weapon on this vehicle.");
  if(typeof presetKey==="string"&&Object.hasOwn(MAGAZINE_HARDWARE,presetKey)) {
    if(!host)throw new Error("Choose an installed host weapon on this vehicle.");
    if(request.variant||destinationId&&destinationId!=="host")throw new Error("Fit this hardware directly to its host weapon.");
    const fitted=fitMagazineHardware(host,presetKey,id);
    return items.map(item=>item===host?{...item,system:fitted}:item);
  }
  let part=presetFor(request,system.design,publications);
  if(part.system.kind==="rollCage"&&builtRecord(system))
    throw new Error("A roll cage must be fitted before the vehicle's first build.");
  if(host) {
    if(part.system.kind==="ammoBox"){
      const served=boxWeapon(host);
      if(!served)throw new Error("Choose a weapon that can use a bulk ammunition box.");
      part.system.ammoStore.weapon=served.weapon;
    }
    else if(["weaponLink","smartLink"].includes(part.system.kind))part.system.linkMembers=[hostItemId];
    else throw new Error("This preset does not attach to a host weapon.");
  }
  const destination=destinationId||(part.type==="weapon"?"facing:"+(part.system.mount??"front"):"interior");
  const stats=construction(proposedOptions(system,items,context));
  const vm=buildVehicleSchematicVM({vehicle:{system},items,constructionResult:stats,mode:"edit",hoveredPreset:part});
  const pool=vm.pools.find(row=>row.destinationId===destination);
  if(!pool?.applicable)throw new Error("Choose an available equipment destination.");
  if(!pool.dropCompatibility.valid)throw new Error(pool.dropCompatibility.reasons.join(" "));
  const projected=projectCandidateForPool(pool,part);
  const fixed=fixedCraftMount(part.system.kind);
  if(fixed&&projected.system.mount!==fixed)throw new Error("This weapon has a fixed mount.");
  return [...items,{...projected,_id:id}];
}

export class BlueprintDraft {
  #system;#items;#context;#publications;#version;
  #edits={design:{},installs:[]};#history=[];#review=null;
  constructor({vehicle,items=vehicle.items??[],baseActorVersion,context={},publications}) {
    this.#system=copy(vehicle.system??vehicle);
    this.#items=copy(items);
    this.#version=baseActorVersion;
    this.#context=copy(context);
    this.#publications=publications;
  }
  get dirty(){return this.#history.length>0;}
  get changes(){return copy(this.#edits);}
  get review(){return copy(this.#review?.summary??null);}
  get system(){
    const design={...this.#system.design,...this.#edits.design};
    return {...copy(this.#system),design:copy(design),...proposedArmor(this.#system,design,this.#edits)};
  }
  get virtualItems(){
    const system=this.system,context={...this.#context,installed:this.#items};
    return this.#edits.installs.reduce((items,request,i)=>stageVehiclePreset(system,items,request,draftItemId(i),
      {context,publications:this.#publications}),copy(this.#items));
  }
  get proposedOptions(){return proposedOptions(this.system,this.virtualItems,{...this.#context,installed:copy(this.#items)});}
  validate(){const options=this.proposedOptions;return construction(options);}
  payload(operationId){
    if(this.#review)throw new Error("Finish the proposed-change review first.");
    return {...this.changes,operationId,baseActorVersion:this.#version,targetType:"vehicle"};
  }
  #commit(next){
    if(this.#review)throw new Error("Finish the proposed-change review first.");
    this.#history.push(this.#edits);
    this.#edits=copy(next);
  }
  editDesign(patch){
    if(patch.body!==undefined&&patch.body!==this.system.design.body)return this.proposeBody(patch.body,patch);
    const next={...this.#edits,design:{...this.#edits.design,...patch}};
    if(patch.sidecar==="")delete next.sidecarArmor;
    if(patch.bedBox===false)delete next.bedBoxArmor;
    // Changing a top, bed or conversion can hide a previously armored facing.
    // Clear it in this same undo step so the builder can still validate.
    if(["boatTop","boatDeck","bed","trailerConversion"].some(key=>Object.hasOwn(patch,key))){
      const before=this.system,active=activeFacingsFor({...before.design,...patch});
      for(const face of activeFacingsFor(before.design)){
        const cell=before.armor[face];
        if(!active.includes(face)&&(cell?.max||cell?.metalMax))
          next.armor={...next.armor,[face]:{max:0,metalMax:0}};
      }
    }
    this.#commit(next);
  }
  setArmor(section,face,patch){
    if(!sections.includes(section))throw new Error("Choose an armor section.");
    const board=this.#edits[section]??{};
    const next={...this.#edits,[section]:{...board,[face]:{...board[face],...patch}}};
    proposedArmor(this.#system,this.system.design,next);
    this.#commit(next);
  }
  // Preview and Stage use exactly the same projection. Preview never changes the undo history.
  previewPreset(request){
    const system=this.system,items=this.virtualItems,context={...this.#context,installed:this.#items};
    const next=stageVehiclePreset(system,items,request,draftItemId(this.#edits.installs.length),
      {context,publications:this.#publications});
    return {before:construction(proposedOptions(system,items,context)),after:construction(proposedOptions(system,next,context))};
  }
  stage(request){
    this.previewPreset(request);
    this.#commit({...this.#edits,installs:[...this.#edits.installs,request]});
  }
  // Keep host ids stable across removal. A host must outlive its fittings.
  removeInstall(index){
    const {installs}=this.#edits;
    if(!Number.isInteger(index)||!installs[index])return;
    const ids=new Map(),kept=[];
    for(const [i,request] of installs.entries()){
      if(i===index)continue;
      kept.push(resolveDraftHost(request,ids));
      ids.set(draftItemId(i),draftItemId(kept.length-1));
    }
    this.#commit({...this.#edits,installs:kept});
  }
  proposeBody(body,patch={}) {
    if(!Object.hasOwn(BODIES,body))throw new Error("Choose a vehicle body.");
    const next=this.changes,summary={retained:[],remapped:[],removed:[],unresolved:[]};
    const old=this.system;
    next.design={...next.design,...copy(patch),body};
    const design={...old.design,...next.design};
    if(!body.startsWith("cycle")&&design.sidecar){next.design.sidecar=design.sidecar="";summary.removed.push("sidecar");}
    if(!body.startsWith("cycle")&&design.windShell){next.design.windShell=false;next.design.windShellArmor=0;summary.removed.push("windShell");}
    const wheels=patch.wheels??builtBody({...design,wheels:undefined}).wheels;
    if(design.wheels!==wheels){next.design.wheels=wheels;summary.remapped.push({field:"wheels",from:design.wheels,to:wheels});}
    if(design.bedBox&&!buildVehicleSchematicVM({vehicle:{design}}).bedBoxBoard){
      next.design.bedBox=design.bedBox=false;summary.removed.push("bedBox");
    }
    for(const key of sections)for(const [face,cell] of Object.entries(old[key])) {
      if(!cell.max&&!cell.metalMax&&!next[key]?.[face])continue;
      const keep=key==="armor"?activeFacingsFor(design).includes(face):faces(design,key).includes(face);
      summary[keep?"retained":"removed"].push(key+"."+face);
      if(!keep&&next[key])delete next[key][face];
      if(!keep&&faces(design,key).includes(face))(next[key]??={})[face]={max:0,metalMax:0};
    }
    const system={...old,design:{...design,...next.design},...proposedArmor(this.#system,design,next)};
    const context={...this.#context,installed:this.#items};
    let items=copy(this.#items);
    for(const item of items)summary.retained.push(idOf(item));
    // Count requests, including hardware that modifies an existing Item. Compact
    // references when earlier requests drop out, never retarget a removed host.
    const ids=new Map(),retained=[];
    for(const [index,request] of next.installs.entries()){
      try{
        const translated=resolveDraftHost(request,ids),id=draftItemId(retained.length);
        items=stageVehiclePreset(system,items,translated,id,{context,publications:this.#publications});
        ids.set(draftItemId(index),id);
        retained.push(translated);
        summary.retained.push(request.presetKey);
      }catch(error){summary.removed.push(request.presetKey);}
    }
    next.installs=retained;
    try{summary.unresolved.push(...construction(proposedOptions(system,items,context)).errors);}
    catch(error){summary.unresolved.push(error.message);}
    this.#review={next,summary};
    return this.review;
  }
  accept(){if(!this.#review)return;const {next}=this.#review;this.#review=null;this.#commit(next);}
  cancel(){this.#review=null;}
  undo(){this.cancel();if(this.#history.length)this.#edits=this.#history.pop();}
  discard(){this.cancel();this.#history=[];this.#edits={design:{},installs:[]};}
}
