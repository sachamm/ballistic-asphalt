// SPDX-License-Identifier: GPL-3.0-only
import {isAutoGrenadeLauncher} from "../rules/grenade-launcher.mjs";
import {readyRocket} from "../rules/rocket-boosters.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {isCatalogFall,isCatalogFlight,CATALOG_LANDING_SLOPES,MAX_JUMP_DROP} from "../rules/catalog-airborne.mjs";
import {fittedCarrier} from "../rules/car-top-carrier.mjs";
import {bodyFacings,placeLabel} from "../rules/armor-locations.mjs";
import {plantDrowned} from "../rules/drowning.mjs";
import {sealFitted} from "../rules/crew-seal.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {PURSUIT_AHEAD} from "../rules/pursuit.mjs";
import {cycleFallMarkOffered,edgeLandingSummary} from "./edge-status.mjs";
import {inspectEquipmentLink} from "../rules/linked-deployments.mjs";
import {overdriveEngaged} from "../rules/overdrive.mjs";
import {jammerRecordOn} from "../rules/guided-missiles.mjs";
import {ENCOUNTER_ACTION_CATALOG} from "./view-models/encounter-actions.mjs";
import {liveBomb} from "../rules/ramming-bomb.mjs";
import {ejectable} from "../rules/combat-accessories.mjs";
import {cargoDoorStatus} from "../rules/cargo-door.mjs";
import {convertibleStatus} from "../rules/convertible-top.mjs";
import {roofRole,sunroofStatus} from "../rules/sunroof.mjs";
import {panelStatus} from "../rules/solar-panel.mjs";
import {fullBottles} from "../rules/engine-boost.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {barredPassenger} from "../rules/substitute-driver.mjs";
import {SURFACES,WEATHER,BANKS} from "../rules/conditions.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {FIRING_WEATHER} from "../rules/shot-conditions.mjs";
import {MAX_CHECKPOINTS} from "../rules/race-laps.mjs";
import {SENSORS,workingSensors} from "../rules/vehicle-sensors.mjs";
import {isPhaseEndBlockingAction,ENCOUNTER_GATE_KEY} from "./tactical-bar-state.mjs";

const number=(key,label,value="",min=0,step=1)=>({key,label,value,min,step});
const checkbox=(key,label,value=false)=>({key,label,checkbox:true,value});
const select=(key,label,values,current)=>({key,label,options:(Array.isArray(values)?values:
  Object.entries(values).map(([value,label])=>({value,label}))).map(o=>({...o,selected:current===undefined?o.selected:o.value===current}))});

function records({departure:d},add) {
  if(!d)return;
  const {uuid,name,mass,units=[],plant,transfers=[],items=[]}=d;
  const record=(id,label,payload={},fields=[],command=id)=>add(id,name+" · "+label,payload,fields,uuid,command);
  for(const [tire,wheel] of (d.tires??[]).entries())if(wheel.wheelLost)
    record("wheel","Record replacement wheel · "+(wheel.label||tire+1),{tire,present:true});
  if(items.some(sealFitted)) {
    if(d.reserveAirUsed)record("crewAir","Refill reserve air",{operation:"refill"});
    if(d.sealBreached)record("crewAir","Restore seal",{operation:"reseal"});
  }
  if(d.canWeigh)record("recordTripMass","Record departure mass",{},[number("mass","Weight (lb)",mass,1)]);
  if(d.canTravel)record("recordTrip","Record trip",{operation:"trip"},[
    number("miles","Miles","","0.01","any"),number("speed","Speed (mph)","",1),
    ...workingSensors(items).map(kind=>checkbox("sensor."+kind,SENSORS[kind].label))],"service");
  for(const unit of units) {
    if(unit.body)record("thawBody","Remove "+unit.body+" from "+unit.name,{itemId:unit.id});
    else if(unit.people.length)record("freezeBody","Store body in "+unit.name,{itemId:unit.id},[select("person","Deceased",unit.people)]);
  }
  if(plant)record("feedElectronics","Power electronics from "+(plant.feeds?"running":"idle")+" plant",{on:!plant.feeds});
  for(const entry of transfers)record("clearStuckTransfer","Clear stalled transfer of "+entry.name,{target:"stock:"+entry.inventoryId});
}

function scenario({state:s,ruleset,actor,raceLines=[],correction},add) {
  add("setNightCombat",s.nightCombat?"End night combat":"Start night combat",{enabled:!s.nightCombat});
  add("setBuildingScenario",s.buildingScenario?"Disable building scenario":"Enable building scenario",{enabled:!s.buildingScenario});
  const weather=isDeluxeRuleset(ruleset??s.rules?.ruleset)?{...FIRING_WEATHER,heavyRain:"Heavy rain (-3)",fog:"Fog (-3)"}:FIRING_WEATHER;
  add("setFiringWeather","Apply firing weather",{},[select("weather","Visibility",weather,s.firingWeather??"clear")]);
  if(actor?.type==="vehicle") {
    const c=actor.system?.conditions??{};
    add("conditions","Set road conditions for "+actor.name,{},[select("surface","Surface",SURFACES,c.surface),
      select("weather","Weather",WEATHER,c.weather),select("bank","Bank",BANKS,c.bank)],actor.uuid);
  }
  if(s.race) {
    if(correction?.vehicles?.length)add("correctRace","Correct laps",{},[select("vehicle","Entrant",correction.vehicles),select("standing","Standing",correction.standings)]);
    add("endRace","End race");
  } else if(raceLines.length) {
    add("startRace","Start race",{},[select("regionId","Finish line",raceLines),number("laps","Laps",1,1),
      number("heading","Heading (degrees)",0),checkbox("tieBreak","Break ties"),
      ...Array.from({length:raceLines.length>1?MAX_CHECKPOINTS:0},(_,i)=>
        select("checkpoint."+i,"Checkpoint "+(i+1),[{value:"",label:"None"},...raceLines]))]);
  }
}

function movementTools(input,offer,ready) {
  const {actor,items=[],state,user,targetSnapshot,terrain={},catalogJumps}=input;
  const {design={},turnState:t={},tires=[],speed}=actor.system;
  const flight=t.airborne,fall=t.falling??(isCatalogFall(flight)?flight:null);
  if(t.crash?.kind==="spin"&&t.crash.started&&!flight&&!fall&&!(t.crash.notBefore>phaseStamp(state)))
    offer("recoverSpin","Recover from spin");
  if(t.special?.kind==="tStop"&&t.special.fromSpin&&!(t.special.notBefore>phaseStamp(state)))
    offer("turnIntoSkid","Turn into skid",{kind:"turnIntoSkid",distance:1},[],"move");
  if(ready&&!t.crash&&!t.special&&targetSnapshot?.uuid&&items.some(i=>["cycleBlades","bodyBlades"].includes(i.system.kind)&&
    i.system.location!=="cargo"&&i.system.durability?.value>0))
    offer("cycleBladePass","Pass "+targetSnapshot.name+" with blades",{targetUuid:targetSnapshot.uuid});
  if(!user.isGM)return;
  const slope=select("landingSlope","Landing slope (degrees)",CATALOG_LANDING_SLOPES.map(value=>({value,label:String(value)})),0);
  if(fall)offer("fallImpact","Resolve fall",{fall:fall.id},isCatalogFall(fall)?[slope]:[]);
  else if(flight) {
    const launch=flight.takeoff;
    const id=flight.id??(launch?.turn&&launch?.phase?launch.turn+":"+launch.phase:null);
    if(id)offer("jumpLanding","Resolve landing",{flight:id},
      [isCatalogFlight(flight)?slope:select("slope","Landing surface",{level:"Level",upward:"Uphill",downward:"Downhill"})]);
  }
  else if(!t.crash&&!t.special) {
    if(speed)offer("jumpTakeoff","Launch jump",{},[
      {...number("angle","Ramp angle (blank uses map)","",0,"any"),optional:true},
      ...(catalogJumps?[number("drop","Drop (inches)",0,-MAX_JUMP_DROP,"any")]:[])]);
    offer("fallStart","Start fall",{},[number("height","Fall height (inches)","",0.01,"any")]);
  }
  if(t.edgeCorner||t.edgeWheels)offer("edgeCornerClear",t.edgeCorner?"Clear overhanging corner":"Clear overhanging wheels");
  if(t.rolledTo||edgeLandingSummary(t))offer("edgeLandingClear","Clear landing state");
  if(design.body&&vehicleFamily(design.body)==="cycle"&&cycleFallMarkOffered(vehicleFamily(design.body),actor.system))offer("cycleFallMark","Mark fallen cycle");
  if(speed&&!flight&&!fall&&!t.crash&&!t.special) {
    if(terrain.ditch?.length)offer("ditchFall","Fall into ditch",{},[select("regionId","Ditch",terrain.ditch)]);
    for(const [kind,label] of [["rubble","Rubble"],["obstacle","Obstacle"]])if(terrain[kind]?.length)
      offer(kind+"Collision",label+" collision",{},[select("regionId",label,terrain[kind]),
        select("type","Impact",{"head-on":"Head-on",sideswipe:"Sideswipe"}),select("side","Contact side",{auto:"Automatic",left:"Left",right:"Right"})]);
    for(const difficulty of [2,3])offer("smallTreeHazard","Small tree D"+difficulty,{difficulty,smallTree:true},[],"hazard");
    offer("roadFork","Resolve fork",{},[number("angle","Fork angle (degrees)","",1)]);
    offer("pursuitDebris","Drop pursuit debris",{},[number("ahead","Inches ahead",PURSUIT_AHEAD,0,"any")]);
  }
  for(const [tire,wheel] of tires.entries()) {
    const label=wheel.label||"Wheel "+(tire+1);
    if(wheel.burning||(!wheel.wheelLost&&!wheel.missing&&wheel.value>0))
      offer("tireFire",(wheel.burning?"Extinguish ":"Ignite ")+label,{tire,burning:!wheel.burning});
    if(!wheel.wheelLost)offer("wheel","Destroy "+label+" wheel",{tire,present:false});
  }
  if(design.body) {
    const damage=[select("side","Facing",bodyFacings(design.body).map(value=>({value,label:placeLabel(value,design.body)}))),number("amount","Damage","",1)];
    offer("damage","Apply damage",{},damage);
    const carrier=fittedCarrier(items);
    if(carrier)offer("damageCarrierSide","Damage "+carrier.name,{carrier:carrier.id},damage,"damage");
  }
  if(items.some(plantDrowned))offer("clearDrowned","Clear drowned power unit");
  if(items.some(sealFitted))offer("crewAir","Resolve air exposure",{operation:"exposure"},[
    select("hazard","Air hazard",{filtered:"Filtered",gas:"Gas",chemical:"Chemical",biological:"Biological",radiation:"Radiation"}),
    number("minutes","Minutes","",1)]);
  for(const round of state.navalRounds??[])if(round.source===actor.uuid) {
    const charge=round.kind==="depthCharge";
    if(!charge||round.proximity)offer("navalContact","Resolve "+round.name,{id:round.id},
      [number(charge?"distance":"depth",charge?"Sonar distance":"Obstacle depth","",0,"any")]);
    if(round.wireGuided&&Math.abs(speed)<=50)offer("navalContact","Steer "+round.name,{id:round.id,steer:true},[number("bearing","Bearing",round.order)]);
    offer("navalContact","Discard "+round.name,{id:round.id,discard:true});
  }
}


// These services accept an occupant without the vehicle weapon-control role.
const passengerActions=new Set(["sunroof","moveConvertible","fireEjectionSeat","jettisonSidecar",
  "orderComputerGunner","switchBumper","operateChute"]);

function equipmentTools(input,offer,{movementComplete,person}) {
  const {actor,state,items=[],user,targetSnapshot:target,nightCombat,mines=[]}=input;
  const {design={},turnState:t={}}=actor.system;
  const active=items.filter(({system:d})=>d&&d.location!=="cargo"&&(!d.onSidecar||actor.system.sidecar?.attached)&&d.durability?.value!==0);
  const has=kind=>active.some(i=>i.system.kind===kind);
  const used=person?.system.lastFired===state.id+":"+state.turn;
  const passenger=person&&barredPassenger(actor.system,person.id);
  const operate=(id,label,payload={},fields=[],key=id)=>{
    const def=ENCOUNTER_ACTION_CATALOG[key];
    if(!person||used&&def?.spendsFiringAction!==false)return;
    if(passenger&&!passengerActions.has(id))return;
    if(def?.timing==="before-movement"&&state.movementStarted)return;
    if((def?.timing==="after-movement"||id==="detonateMines")&&!movementComplete)return;
    offer(id,label,{person:person.id,...payload},fields);
  };
  const modifier=number("modifier","Modifier",0,-99);
  const toggle=(id,label,field,on,extra={})=>operate(id,(on?"Disable ":"Enable ")+label,{...extra,[field]:!on});
  const options={ruleset:input.ruleset??state.rules?.ruleset};
  const rockets=active.filter(i=>readyRocket(i,items)&&!i.system.rocketSpent);
  const bombs=active.filter(liveBomb);
  for(const [id,label,list] of [["fireRockets","Fire boosters",rockets],["detonateBomb","Detonate bombs",bombs]]) {
    if(list.length)operate(id,label,{},list.map(i=>checkbox("ids."+i.id,i.name,list.length===1)));
  }
  for(const field of mines)operate("detonateMines",field.label,{fieldId:field.id});
  if(has("radar")||has("longRadar"))offer("scanRadar","Scan radar");
  if(user.isGM&&has("hazardDetector"))offer("detectHazard","Check detector",{},[
    select("hazard","Hazard",{gas:"Gas",chemical:"Chemical",radiation:"Radiation"}),
    number("distance","Distance (inches)","",0,"any"),...(has("crewSeal")?[checkbox("linked","Linked to crew seal")]:[])]);
  if(user.isGM&&has("antiTheft"))offer("intrusion","Resolve intrusion",{},[select("event","Event",{entry:"Entry",pry:"Pry",dismantle:"Dismantle"})]);
  if(has("capacitor"))operate("triggerCapacitors","Trigger capacitors",{},[number("count","Count",1,1)]);
  if(design.bed==="tipper")operate("tipBed","Operate tipping bed",{control:"cab"},[select("mode","Movement",{raise:"Raise",lower:"Lower",stop:"Stop"})]);
  if(has("jettisonJoining")&&actor.system.sidecar?.attached)operate("jettisonSidecar","Detach sidecar");
  if(fullBottles(active).length)operate("openBoostBottle","Open boost bottle");
  if(has("reservePlant"))operate("switchPlant","Switch power plant");
  if(has("stealthCar")||has("stealthCycle"))offer("switchStealth",t.stealth===state.id?"Disable stealth":"Enable stealth",{on:t.stealth!==state.id});
  if(has("convertibleTop")) {
    const top=convertibleStatus(active,state,options);
    if(!top.moving)operate("moveConvertible",top.down?"Raise top":"Lower top",{down:!top.down});
  }
  if(has("sunroof")) {
    const roof=sunroofStatus(active,state,options);
    if(!roof.moving)operate("sunroof",roof.open?"Close sunroof":"Open sunroof",{operation:roof.open?"close":"open"},[],"sunroofHatch");
    if(roof.open&&!roof.moving&&person&&roofRole(actor.system,person.id)) {
      const seat=person.system.sunroofSeat;
      const standing=seat?.vehicle===actor.uuid&&seat.encounter===state.id;
      operate("sunroof",standing?"Sit down":"Stand in sunroof",{operation:standing?"sit":"stand"},[],"sunroofStance");
    }
  }
  if(t.heli&&design.retractableLandingGear&&t.heli.airborne&&["extended","retracted"].includes(t.heli.gearState)) {
    const up=t.heli.gearState==="retracted";
    operate("heliSystemToggle",up?"Extend gear":"Retract gear",{system:"landingGear",action:up?"extend":"retract"});
  }
  if(has("bombBay")&&["open","closed"].includes(t.heli?.bombBayState)) {
    const open=t.heli.bombBayState==="open";
    operate("heliSystemToggle",open?"Close bomb bay":"Open bomb bay",{system:"bombBay",action:open?"close":"open"});
  }
  for(const group of ["top","sides"])if(active.some(i=>i.system.kind==="weaponPod"&&(i.system.mount==="top")===(group==="top")))
    operate("ejectPods","Eject pods · "+group,{group});
  for(const item of active) {
    const {id:itemId,name,system:d}=item;
    const run=(id,verb,extra={},fields=[])=>operate(id,verb+" · "+name,{itemId,...extra},fields);
    if(ejectable(item))run("ejectAmmunition","Eject ammunition");
    if(d.weaponCover)run("moveWeaponCover",d.coverClosed?"Open cover":"Close cover",{closed:!d.coverClosed});
    if(d.radarSeeking)run("switchSeeker",d.seekerArmed?"Disarm seeker":"Arm seeker",{armed:!d.seekerArmed});
    switch(d.kind) {
      case "overdrive":toggle("switchOverdrive",name,"on",overdriveEngaged(t.overdrive,state.id));break;
      case "radarJammer":case "radioBlocker":
        toggle("switchJammer",name,"on",jammerRecordOn(t[d.kind==="radarJammer"?"jammer":"radioBlocker"],state.id),{device:d.kind});
        break;
      case "turret":
        if(d.popUp)run("deployTurret",d.turretRaised?"Lower":"Raise",{raised:!d.turretRaised});
        break;
      case "guardActuator":
        if(d.guardMembers?.length&&!d.guardOperation?.encounter) {
          const raised=d.guardMembers.every(id=>active.find(i=>i.id===id)?.system.guardRaised);
          run("deployGuardPair",raised?"Retract guards":"Raise guards",{raised:!raised});
        }
        break;
      case "weaponLink":case "smartLink": {
        let link;
        try {link=inspectEquipmentLink(active,itemId,{operational:true});}catch {break;}
        if(link.mode==="deployment"&&link.mechanisms.length)for(const raised of [true,false])
          run("deployEquipmentLink",raised?"Raise linked equipment":"Lower linked equipment",{raised});
        break;
      }
      case "grenadeLauncher":
        if(!(d.ammunition?.value>0)&&!d.magazines?.some(m=>m.ammunition?.value>0))break;
        run("fireGrenadeLauncher","Launch",isAutoGrenadeLauncher(d)?{}:{salvo:1},[number("x","Map X",target?.pose?.x,0,"any"),number("y","Map Y",target?.pose?.y,0,"any"),
          modifier,...(isAutoGrenadeLauncher(d)?[number("salvo","Rounds",1,1)]:[]),number("delay","Delay",1,isDeluxeRuleset(options.ruleset)?0:1)]);
        break;
      case "torpedo":case "depthCharge":
        if(d.ammunition?.value!==1||!d.naval)break;
        run("fireNaval","Fire",{resetDepth:false},[number("bearing","Bearing",input.actingToken.pose?.rotation,0,"any"),
          ...(d.kind==="depthCharge"?[number("range","Range (2–6 inches)",target?.range,2,"any"),modifier]:[])]);
        if(d.kind==="depthCharge"&&!d.naval.floating)run("fireNaval","Reset depth",{resetDepth:true},[number("depth","Depth",d.naval?.depth,0,"any")]);
        break;
      case "ejectionSeat":
        if(person&&d.assignedCrew===person.id&&!d.ejectionState?.spent&&d.ejectionState?.pending?.encounter!==state.id)
          run("fireEjectionSeat","Eject");
        break;
      case "computerGunner":
        if(target)run("orderComputerGunner","Target "+target.name,{targetUuid:target.uuid});
        run("orderComputerGunner","Stop orders",{stop:true});
        if(movementComplete)offer("computerGunnerFire","Fire · "+name,{itemId});
        break;
      case "searchlight":
        if(target&&nightCombat)run("operateSearchlight","Illuminate "+target.name,{targetUuid:target.uuid},[select("mode","Use",{track:"Track",blind:"Blind"}),modifier]);
        break;
      case "antiTheft":offer("switchAntiTheft",(d.antiTheftArmed?"Disarm ":"Arm ")+name,{itemId,armed:!d.antiTheftArmed});break;
      case "bumperTrigger":run("switchBumper",d.triggerArmed?"Disarm":"Arm",{armed:!d.triggerArmed});break;
      case "dragChute":case "fireproofChute":
        if(d.chuteState==="open")run("operateChute","Release",{release:true});
        if(d.chuteState==="packed")run("operateChute","Deploy",{release:false},[checkbox("checkPacking","Check packing")]);
        break;
      case "cargoDoor": {
        const door=cargoDoorStatus(item,state);
        if(!door.moving)run("moveCargoDoor",door.open?"Close":"Open",{open:!door.open});
        break;
      }
      case "solarPanel": {
        const status=panelStatus(item,state,options);
        if(["stowed","deployed"].includes(status))operate("deployPanels",status==="stowed"?"Deploy panels":"Stow panels",{out:status==="stowed"});
        break;
      }
      case "earthStation": {
        const setUp=d.stationSetUp?.encounter!==state.id;
        run("deployStation",setUp?"Set up":"Stow",{setUp});
        break;
      }
    }
  }
}

// Descriptors are rebuilt from the current snapshot on click. DOM values may
// select an offered option but cannot supply commands, actors or fixed payloads.
export function specializedRows(input,{summary,operator,crew,locked,mode,hiddenBlocking}={}) {
  const {state,user,hasActiveGM,gmViewingOtherScene,commandGate,phaseDebrisStatusValue}=input;
  if(!user||!hasActiveGM||gmViewingOtherScene||!state)return [];
  const rows=[],seen=new Set();
  let group=state.active?"Scenario and race":"Vehicle records";
  function add(id,label,payload={},fields=[],actorUuid="",command=id) {
    if(isPhaseEndBlockingAction(phaseDebrisStatusValue,command))return;
    const key=JSON.stringify([state.id,state.turn,state.phase,input.actingToken?.uuid,actorUuid,id,payload,fields.map(f=>f.key)]);
    if(seen.has(key))return;
    seen.add(key);
    const disabled=Boolean(commandGate?.isLocked?.(actorUuid||ENCOUNTER_GATE_KEY));
    rows.push({group,id,key,label,command,payload,fields,actorUuid,disabled});
  }
  if(user.isGM) {
    if(state.active)scenario(input,add);
    else records(input,add);
  }
  const {actor,actingToken:token}=input;
  if(!state.active||actor?.type!=="vehicle"||actor.system.destroyed||summary?.status!=="ready"||
    !state.participants?.includes(actor.uuid)||!token?.uuid||token.actorUuid!==actor.uuid||
    token.visible===false||(!user.isGM&&(token.hidden||!token.isOwner||!operator?.authorized))||
    (state.scene&&state.scene!==input.scene?.id)||operator?.remoteLinked||locked||
    ["gm-recovery","pending-push"].includes(mode))return rows;
  const offer=(id,label,payload,fields,command)=>add(id,label,payload,fields,actor.uuid,command);
  const movementComplete=summary.movementComplete&&!hiddenBlocking;
  group="Movement and damage";
  movementTools(input,offer,movementComplete);
  if(mode!=="forced-state") {
    group="Vehicle systems";
    const person=crew&&controlsAvailable(crew.system,{ruleset:input.ruleset??state.rules?.ruleset})?crew:null;
    equipmentTools(input,offer,{movementComplete,person});
  }
  return rows;
}

export function specializedRequest(rows,target) {
  const row=rows.find(r=>r.key===target.dataset.specialKey);
  if(!row||row.disabled)return null;
  const group=target.closest("[data-special-row]");
  const {command,actorUuid}=row,payload={...row.payload};
  for(const field of row.fields) {
    const control=group?.querySelector('[data-special-field="'+field.key+'"]');
    if(!control)return null;
    let value=control.value;
    if(field.checkbox)value=control.checked;
    else if(field.options) {
      const selected=field.options.find(o=>String(o.value)===value);
      if(!selected)return null;
      value=selected.value;
    } else {
      if(field.optional&&!value.trim())continue;
      if(!value.trim()||!Number.isFinite(Number(value))||Number(value)<Number(field.min)||
        (field.step===1&&!Number.isSafeInteger(Number(value))))return null;
      value=Number(value);
    }
    if(field.key.startsWith("ids.")) {
      if(value)(payload.ids??=[]).push(field.key.slice(4));
    } else if(field.key.startsWith("checkpoint.")) {
      if(value)(payload.checkpoints??=[]).push(value);
    } else if(field.key.startsWith("sensor.")) {
      if(value)(payload.sensors??=[]).push(field.key.slice(7));
    } else payload[field.key]=value;
  }
  if(["fireRockets","detonateBomb"].includes(command)&&!payload.ids?.length)return null;
  if(payload.checkpoints?.some((id,i,list)=>id===payload.regionId||id===list[i-1]))return null;
  return {command,actorUuid,payload};
}
