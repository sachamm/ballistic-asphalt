// SPDX-License-Identifier: GPL-3.0-only
import {stockDesignChoices} from "../../data/stock-designs.mjs";
import {AIMING_KINDS,DROPPED_KINDS,isLinkKind} from "../../rules/equipment.mjs";
import {bodyFacings} from "../../rules/armor-locations.mjs";
import {alarmCharge,antiTheft} from "../../rules/anti-theft.mjs";
import {atadConnected,atadWeapon} from "../../rules/automatic-targeting.mjs";
import {bumperSides,bumperTrigger,bumperWeapon} from "../../rules/bumper-trigger.mjs";
import {gunnerWeapon,isComputerGunner} from "../../rules/computer-gunner.mjs";
import {responseLink} from "../../rules/gunner-response.mjs";
import {externalWebLocations,laserWeb,responseWeapon,webChoice,webCovered,webMechanism} from "../../rules/laser-web.mjs";
import {lossTrigger,sensorTargets} from "../../rules/loss-triggers.mjs";
import {radarLink,radarSeeker} from "../../rules/radar.mjs";
import {pintleCandidate} from "../../rules/pintle.mjs";
import {POD_MOUNTS,workingPodOn} from "../../rules/weapon-pods.mjs";
import {isTurretMount} from "../../rules/turrets.mjs";
import {carrierPanel,CARRIER_SOURCE} from "../../rules/car-top-carrier.mjs";
import {foilCount,fittedFoils,FOIL_SOURCE} from "../../rules/oversized-foils.mjs";
import {FUEL_TANK_NAMES,isGasEngine,GAS_SOURCE} from "../../rules/gasoline.mjs";
import {accessoryRows} from "../../rules/combat-accessories.mjs";
import {MOUNT_BOOK,mountChange} from "../../rules/vehicle-mounts.mjs";
import {patchChange} from "../../rules/port-patch.mjs";
import {suppressorChange} from "../../rules/catalog-refits.mjs";
import {CATALOG,wingLimits} from "../../rules/air-marine-fittings.mjs";
import {TORPEDO_TYPES} from "../../rules/boats.mjs";
import {craftView} from "../../services/air-marine-fittings.mjs";
import {validateRulesContext} from "../../rules/profiles.mjs";
import {builtTires,checkTireBody} from "../../rules/tire-change.mjs";
import {placeText} from "./blueprint-view-vm.mjs";

const prefix="BA.Blueprint.Config.";
const option=({id,name})=>({value:id,label:name});
const choices=rows=>rows.map(option);
const select=(key,options,value="",label)=>({key,label,select:true,options:options.map(o=>({...o,selected:o.value===value}))});
const flag=(key,checked=false)=>({key,checked,flag:true});
const number=(key,value=0,label)=>({key,number:true,value,label,min:key==="gallons"?1:0,step:["range","depth"].includes(key)?"any":1});
const members=(items,ids=[])=>({key:"members",many:true,options:items.map(item=>({...option(item),selected:ids.includes(item.id)}))});

// A row owns its route and any fixed arguments. Never take an action, job or payload key from the markup.
export function configurationRows({actor,actors,user,publications,ruleset,spaces,t}){
  const {system}=actor,{design,initialized}=system,{body}=design;
  const items=actor.items.contents.filter(i=>i.system.location!=="cargo"&&!i.system.dropped);
  const weapons=items.filter(i=>i.type==="weapon"&&!i.system.personal);
  const canFit=!initialized||user.isGM,has=kind=>items.some(i=>i.system.kind===kind);
  const person=id=>actors.find(a=>a.id===id);
  const crew=(system.crew??[]).map(({actorId,role})=>({id:actorId,name:person(actorId)?.name,role})).filter(c=>c.name);
  const gunners=crew.filter(c=>c.role==="gunner"),operators=crew.filter(c=>["driver","gunner"].includes(c.role));
  const label=key=>t(prefix+key),named=keys=>keys.map(value=>({value,label:label(value)}));
  const optional=options=>[{value:"",label:t("BA.Blueprint.None")},...options];
  const sides=keys=>keys.map(value=>({value,label:placeText(t,body,value)}));
  const rows=[];
  function add(action,fields=[],item=null,fixed={},title=action,convert=data=>data){
    if(fields.some(f=>f.select&&!f.options.length))return;
    const key=[action,item?.id,title].join("-");
    rows.push({key,action,title:label(title)+(item?" · "+item.name:""),
      fields:fields.map(f=>({...f,label:f.label??label(f.key)})),
      payload:data=>({...convert(data),...fixed,...(item?{itemId:item.id}:{})})});
  }
  const drivers=actors.filter(a=>a.type==="driver"&&a.testUserPermission?.(user,"OWNER"));
  add("crew",[select("person",choices(drivers)),select("role",named(["driver","gunner","tripodGunner","passenger",...(design.sidecar?["sidecarPassenger"]:[])]))]);
  if(!initialized&&!system.originalConstruction?.chassis&&!actor.items.contents.some(i=>i.system.kind==="plant"))
    add("stockDesign",[select("design",stockDesignChoices({allowed:publications,ruleset})),flag("replace")],null,{},"stockDesign",({design})=>({design}));
  if(system.guidance?.senderId)add("pairGuidance",[],null,{senderId:"",operatorId:""},"disconnect");
  else if(initialized&&has("guidanceReceiver")&&!crew.length){
    const pairs=actors.filter(a=>a!==actor&&a.type==="vehicle"&&a.testUserPermission?.(user,"OWNER")&&a.system.initialized&&
      a.items.contents.some(i=>i.system.kind==="guidanceSender"&&i.system.location!=="cargo"))
      .flatMap(a=>(a.system.crew??[]).filter(c=>["driver","gunner"].includes(c.role)&&person(c.actorId)?.name)
        .map(c=>({value:a.id+"/"+c.actorId,label:a.name+" · "+person(c.actorId).name})));
    add("pairGuidance",[select("operator",pairs)],null,{},"pairGuidance",({operator})=>{
      const [senderId,operatorId]=operator.split("/");return {senderId,operatorId};
    });
  }
  const pods=POD_MOUNTS.filter(side=>workingPodOn(items,side));
  for(const item of items){
    const s=item.system,{kind,assignedCrew,assignedWeapon,linkMembers}=s;
    const seat=(people,empty=false)=>select("person",empty?optional(choices(people)):choices(people),assignedCrew);
    if(AIMING_KINDS.includes(kind)){
      const fields=[seat(operators)];
      if(["singleComputer","neuralAim"].includes(kind))fields.push(select("weaponId",choices(weapons.filter(w=>!DROPPED_KINDS.includes(w.system.kind))),assignedWeapon));
      add("assignAiming",fields,item);
    }
    if(kind==="secondDriver")add("assignSecondDriver",[seat(gunners)],item);
    if(kind==="turret"&&s.manned)add("assignTurretGunner",[seat(gunners,true)],item);
    if(kind==="safetySeat"&&!s.onSidecar)add("configureSeat",[seat(crew),flag("harness",s.seatHarness)],item);
    if(kind==="ejectionSeat")add("configureEjectionSeat",[seat(crew,true)],item);
    if(isLinkKind(kind)&&!s.linkBroken)add("configureLink",[
      members([...weapons,...items.filter(i=>i!==item&&isLinkKind(i.system.kind))],linkMembers),
      select("aimedWeaponId",optional(choices(weapons)),s.linkAimedWeapon)],item);
    if(kind==="turret"&&s.popUp||kind==="brushcutter"&&s.retractableBlade)add("configureTurret",[flag("raised",s.turretRaised)],item);
    if(kind==="guardActuator"){
      const guards=items.filter(i=>i.system.kind==="wheelguard");
      if(guards.length>=2)add("configureGuardPair",[members(guards,s.guardMembers),flag("raised",guards.find(g=>s.guardMembers?.includes(g.id))?.system.guardRaised)],item);
    }
    if(antiTheft(item))add("configureAntiTheft",[members(items.filter(alarmCharge),linkMembers)],item);
    if(bumperTrigger(item))add("connectBumper",[select("side",sides(bumperSides(body)),s.mount),
      members(items.filter(i=>bumperWeapon(i,system,items)),linkMembers)],item);
    if(lossTrigger(item))add("wireTrigger",[select("target",optional(choices(sensorTargets(item,system,items,person))),s.watchTarget),
      members(weapons.filter(i=>responseWeapon(i,system,items)),linkMembers)],item);
    if(radarLink(item))add("connectRadar",[select("weaponId",optional(choices(weapons.filter(i=>radarSeeker(i)||responseWeapon(i,system,items)))),linkMembers?.[0])],item);
    if(responseLink(item))add("connectGunnerResponse",[select("gunnerId",optional(choices(items.filter(isComputerGunner))),linkMembers?.[0])],item);
    if(isComputerGunner(item)&&canFit)add("linkComputerGunner",[select("weaponId",optional(choices(weapons.filter(gunnerWeapon))),assignedWeapon)],item);
    if(canFit&&laserWeb(item)){
      const places=[...sides(bodyFacings(body).filter(face=>webCovered(system,face))),...externalWebLocations(system,items)];
      const mechanisms=items.filter(i=>webMechanism(i,system,items));
      const orders=mechanisms.map(i=>{
        const current=s.webDeployments?.find(d=>d.itemId===i.id);
        return select("deploy-"+i.id,optional(named(["raise","lower"])),current?(current.raised?"raise":"lower"):"",i.name);
      });
      add("configureLaserWeb",[select("side",places,s.mount),members(items.filter(i=>webChoice(i,system,items)),linkMembers),...orders],item,{},"configureLaserWeb",
        ({side,members,...data})=>({side,members,deployments:mechanisms.flatMap(({id})=>{
          const value=data["deploy-"+id];return value?[{itemId:id,raised:value==="raise"}]:[];
        })}));
    }
    if(!weapons.includes(item))continue;
    if(has("atad")&&atadWeapon(item)&&(canFit||atadConnected(item)))
      add("connectAtad",[...(canFit?[flag("connected",atadConnected(item))]:[]),number("range",atadConnected(item)?s.atadRange:1)],item,canFit?{}:{connected:true});
    if(canFit&&(s.podSide||pods.length&&!s.pintle&&!isTurretMount(s.mount)))add("podWeapon",[select("side",optional(sides(pods)),s.podSide)],item);
    if(initialized)continue;
    if(s.pintle||pintleCandidate(item,items))add("configurePintle",s.pintle?[]:[number("shield")],item,{fitted:!s.pintle},s.pintle?"removePintle":"configurePintle");
    const enabled=publications.has(MOUNT_BOOK);
    // Use the same initial-build planners as the service. An ineligible fitting
    // or an incomplete saved weapon must not stop the rest of the sheet opening.
    try{
      for(const {job} of accessoryRows(item,false,enabled))if(job)add("refitGear",[],item,{job},job);
    }catch{/* Missing ammunition data. */}
    const fitting=(job,plan)=>{
      try{plan();}catch{return;}
      add("refitGear",[],item,{job},job);
    };
    for(const job of ["mountSide","unmountSide","protectAmmo","unprotectAmmo"])fitting(job,()=>mountChange(item,job,enabled));
    for(const job of ["fitPortPatch","removePortPatch"])fitting(job,()=>patchChange(item,job,publications));
    fitting(s.silencer?"removeSuppressor":"fitSuppressor",()=>suppressorChange(item,!s.silencer,publications));
  }
  if(canFit){
    add("addGrenadeBox",[{key:"rounds",text:true}],null,{paid:false},"addGrenadeBox",({rounds})=>({rounds:rounds.split(",").map(r=>r.trim()).filter(Boolean)}));
    if(isGasEngine(design.plant)&&publications.has(GAS_SOURCE.publication)){
      add("fuelTank",[select("tank",Object.entries(FUEL_TANK_NAMES).map(([value,label])=>({value,label}))),number("gallons",1)]);
      add("beamBattery");add("boostBottle");
    }
    if(publications.has(CARRIER_SOURCE.publication)){
      const panel=carrierPanel(items,{body,spaces:Number.isFinite(spaces)?spaces:0});
      if(panel.sizes.length)add("configureCarrier",[select("size",panel.sizes.map(({value})=>({value:String(value),label:String(value)})),String(panel.capacity)),
        ...panel.faces.map(({face,max})=>number(face,max,placeText(t,body,face)))],null,{},"configureCarrier",({size,...armor})=>({size:Number(size),armor}));
      if(panel.fitted)add("configureCarrier",[],null,{size:0},"removeCarrier");
    }
  }
  // Only initial-build jobs use refitGear without a paid mechanic order.
  if(!initialized){
    const count=foilCount(body),foils=fittedFoils(items);
    if(count&&publications.has(FOIL_SOURCE.publication)){
      const fields=Array.from({length:count},(_,i)=>number("foil"+i,foils.find(f=>f.system.foilNumber===i+1)?.system.foilArmor?.max??0,label("foil")+" "+(i+1)));
      add("refitGear",fields,null,{job:"configureAirfoils"},"configureAirfoils",data=>({points:fields.map(f=>data[f.key])}));
      if(foils.length)add("refitGear",[],null,{job:"configureAirfoils",remove:true},"removeFoils");
    }
    if(body==="pickup"&&publications.has(MOUNT_BOOK))
      add("refitGear",[select("job",named(["cabStandard","cabOne","cabTwo"]))],null,{},"cab");
    const craft=craftView(actor,{active:false},publications,user.isGM);
    const fit=(job,fields=[])=>add("craftFitting",fields,null,{job},job);
    if(craft?.edit&&craft.heli){
      if(wingLimits[body])fit("wings",[number("size",design.weaponWingSize),number("armor",design.wingArmor)]);
      if(design.weaponWingSize)fit("assignWing",[select("itemId",choices(items)),select("side",optional(sides(["left","right"])))]);
      if(!craft.camera)fit("camera",[flag("laser"),flag("infrared"),flag("intensification")]);
    }
    if(craft?.boat){
      if(craft.edit){
        if(!["dinghy","rowboat"].includes(body))fit("keel");
        if(!craft.silencer)fit("silencer");
        fit("charge",[select("size",named(["small","large"])),number("depth",1),flag("proximity"),flag("floating")]);
      }
      if(craft.navalEdit)fit("tune",[select("itemId",choices(craft.tunable))]);
      if(craft.navalEdit)fit("torpedo",[select("type",named(Object.keys(TORPEDO_TYPES))),
        select("laserId",optional(choices(craft.lasers))),flag("highVelocity"),flag("homing"),flag("wireGuided"),flag("proximity"),
        ...(craft.navalEdit?[flag("armorPiercing"),flag("compendium",!craft.edit)]:[])]);
    }
  }
  if(initialized){
    const spares=(system.service?.salvaged??[]).filter(part=>part?.inventoryId&&part.system?.kind==="tire"&&!part.installing&&!part.transfer&&!part.removing);
    if(spares.length){
      let canUseTires=true;
      try{checkTireBody(system);builtTires(design,system.installedTires);}
      catch{canUseTires=false;}
      if(canUseTires){
        for(const spare of spares){
          try{validateRulesContext(spare.system.rules);}catch{continue;}
          const nextCarry=!spare.carried;
          const titleKey=nextCarry?"carrySpare":"unloadSpare";
          rows.push({
            key:`carrySpare-${spare.inventoryId}`,
            action:"carrySpare",
            title:`${label(titleKey)} · ${spare.name||label("spareTire")}`,
            fields:[],
            payload:()=>({stock:spare.inventoryId,carry:nextCarry})
          });
        }
      }
    }
  }
  return rows;
}

export function readConfiguration(row,root,t){
  const data={};
  for(const field of row.fields){
    const controls=[...root.querySelectorAll("[data-config-field]")].filter(input=>input.dataset.configField===field.key);
    const [input]=controls;
    const invalid=()=>{throw new Error(t(prefix+"invalid"));};
    if(field.many){
      data[field.key]=controls.filter(c=>c.checked).map(c=>c.value);
      if(data[field.key].some(value=>!field.options.some(o=>o.value===value)))invalid();
      continue;
    }
    if(!input||input.validity?.valid===false)invalid();
    if(field.select&&!field.options.some(o=>o.value===input.value))invalid();
    if(field.number&&(!Number.isFinite(input.valueAsNumber)||input.valueAsNumber<field.min||
      field.step===1&&!Number.isSafeInteger(input.valueAsNumber)||field.key==="depth"&&!input.valueAsNumber))invalid();
    if(field.key==="replace"&&!input.checked)invalid();
    data[field.key]=field.flag?input.checked:field.number?input.valueAsNumber:input.value;
  }
  return row.payload(data);
}
