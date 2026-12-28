// SPDX-License-Identifier: GPL-3.0-only
import {sledItem} from "../rules/personal-storage.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {deployedSled,sledThrottle,aquaticItem,gearWorn,divingGear,lifeJacket,wornTank,wornJacket,jacketInterval,waterTime,fullTank,tankRate} from "../rules/aquatic-gear.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {COMPENDIUM_PUBLICATION,breathHoldStatus,characterBodyWeight,compendiumSkillSource,swimStatus,waterEncumbranceGE} from "../rules/compendium-skills.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {wearsSwimFins} from "../rules/swim-fins.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";
import {worldPublications} from "./publications.mjs";
import {characterUsesWeightEncumbrance,characterWeightLoadout} from "./weight-encumbrance.mjs";

// Ended encounters retain their old rules even after the world edition changes.
const waterRuleset=state=>state?.active?activeRuleset(state):worldRuleset();
const swimmer=actor=>characterSkill(actor.system,"swimming")>=0;
const compendiumSwimming=()=>worldPublications().has(COMPENDIUM_PUBLICATION);
const weather=(state,system)=>state.seaState??system.waterExposure?.weather??"calm";
const elapsedKey=state=>state.active?state.id+":"+phaseStamp(state):"";

const wornSled=items=>items.find(i=>sledItem(i)&&i.system.wearMode==="worn");
export function drySled(actor) {
  const items=actor.items.contents,sled=wornSled(items);
  if(!sled)return;
  if(items.some(i=>i.system.storedIn===sled.id))throw new Error("Empty the sled before going ashore.");
  const limit=personalCarryLimit(actor.system);
  if(personalLoad(items,limit)+6-sled.system.ge>limit)throw new Error("Make room for the carried sled first.");
  return sled;
}

export function characterSwimProfile(actor,ruleset=worldRuleset()) {
  const system=actor.system,items=actor.items.contents;
  const level=characterSkill(system,"swimming");
  const fins=wearsSwimFins(items)||Boolean(wornTank(items,system));
  const ge=waterEncumbranceGE(system,items);
  const bodyWeightLbs=characterBodyWeight(system);
  const weightMode=characterUsesWeightEncumbrance(system);
  const weightLbs=weightMode?characterWeightLoadout(actor).totalWeightLbs:null;
  const status=swimStatus({level,fins,ge,weightLbs,bodyWeightLbs,ruleset});
  return {...status,level,fins,ge,weightLbs,weightMode,bodyWeightLbs};
}

export function aquaticPanel(actor,state) {
  const system=actor.system,items=actor.items.contents,gear=items.filter(aquaticItem);
  const ruleset=waterRuleset(state);
  const compendium=compendiumSwimming(),trained=swimmer(actor);
  const mode=system.waterExposure?.mode??"dry";
  if(!gear.length&&mode==="dry"&&!(compendium&&trained))return null;
  const conditions=weather(state,system);
  const jacket=wornJacket(items,system),tank=wornTank(items,system);
  const interval=jacketInterval(trained,conditions,{ruleset});
  const swim=compendium?characterSwimProfile(actor,ruleset):null;
  const breath=compendium&&trained?breathHoldStatus({level:swim.level,elapsedPhases:system.waterExposure?.breathElapsed??0,ruleset}):null;
  return {mode,conditions,trained,sled:mode!=="dry"&&deployedSled(items),speed:system.waterExposure?.sledSpeed??0,drowning:system.waterExposure?.drowning,empty:system.waterExposure?.airEmpty,
    majorStorm:conditions==="majorStorm",hurricane:conditions==="hurricane",wet:mode!=="dry",
    canDive:Boolean(tank?.system.airPhases),
    canFloat:Boolean(jacket||tank||deployedSled(items)||compendium),
    canHoldBreath:Boolean(compendium&&trained&&!swim?.sinking),
    swim,
    breath,
    breathEmpty:Boolean(system.waterExposure?.breathEmpty),
    protection:jacket?(interval?trained?"Roll every minute. Drowning on 2.":"Hourly drowning check for the GM.":"No drowning check in these conditions."):"",
    rows:gear.map(item=>({id:item.id,name:item.name,worn:gearWorn(item,system),armor:item.system.kind==="personalArmor",
      tank:divingGear(item),leaking:item.system.leaking,seconds:Number(((item.system.airPhases??0)/tankRate(item.system,ruleset)).toFixed(2))}))};
}

export async function waterGear(actor,payload,state,user,{roll,requireEncounter,phaseKey}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own the character using this equipment.");
  const items=actor.items.contents,system=actor.system,unit=actor.items.get(payload.itemId);
  if(state.active) {
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("This water action belongs to an earlier phase.");
  }
  if(payload.job==="throttle") {
    if(!deployedSled(items)||system.onFoot===false)throw new Error("Deploy a working sled first.");
    const turn=state.active?state.id+":"+state.turn:"";
    const next=sledThrottle(system.waterExposure??{},payload.speed,turn);
    await savePerson(actor,{"system.waterExposure":next},()=>actor.system.waterExposure.sledSpeed===next.sledSpeed&&
      actor.system.waterExposure.sledTurn===turn,"sled speed");
    return actor.name+" sled at "+next.sledSpeed+" mph.";
  }
  if(payload.job==="wear") {
    if(state.active||system.waterExposure?.mode&&system.waterExposure.mode!=="dry")
      throw new Error("Change water gear ashore between encounters.");
    if(!aquaticItem(unit)||unit.system.kind==="personalArmor"||unit.system.storedIn||unit.system.dropped||(unit.system.quantity??1)!==1)
      throw new Error("Choose a carried life jacket or diving set. Armored sets use the body armor controls.");
    const mode=choice(payload.mode,["carried","worn"],"gear position");
    if(sledItem(unit)) {
      if(mode==="worn"&&items.some(i=>sledItem(i)&&i.system.wearMode==="worn"))throw new Error("Only one sled at a time.");
      const ge=6; // Readied ashore, deployed on entering water.
      if(mode==="carried"&&items.some(i=>i.system.storedIn===unit.id))throw new Error("Empty the sled first.");
      if(mode==="carried"&&personalLoad(items,personalCarryLimit(system))+ge-unit.system.ge>personalCarryLimit(system))throw new Error("Make room for the carried sled first.");
      await savePerson(actor,{items:[itemPatch(unit,{"system.wearMode":mode,"system.ge":ge})]},()=>unit.system.wearMode===mode&&unit.system.ge===ge,"sled position");
      return unit.name+" "+mode+".";
    }
    if(mode==="worn"&&(lifeJacket(unit)?wornJacket(items,system):wornTank(items,system)))throw new Error("Only one of this type may be worn.");
    await savePerson(actor,{items:[itemPatch(unit,{"system.wearMode":mode})]},()=>unit.system.wearMode===mode,"water gear");
    return actor.name+": "+unit.name+" "+mode+".";
  }
  if(payload.job==="immersion") {
    if(system.waterExposure?.drowning&&!user.isGM)throw new Error("The GM must resolve drowning before changing position.");
    const mode=choice(payload.mode,["dry","surface","diving","underwater"],"water position");
    if(mode!=="dry"&&system.onFoot===false)throw new Error("Leave the vehicle before swimming.");
    const compendium=compendiumSwimming(),ruleset=waterRuleset(state);
    if(mode==="underwater") {
      requireAllowedSource("Underwater swimming and breath holding",compendiumSkillSource("swimming"),worldPublications());
      const profile=characterSwimProfile(actor,ruleset);
      if(!profile.trained)throw new Error("Swimming skill at base level or better is required to swim underwater.");
      if(profile.sinking)throw new Error("Drop encumbrance before swimming underwater; current load causes sinking.");
    }
    if(mode==="diving"&&!wornTank(items,system)?.system.airPhases)throw new Error("Wear a diving set with air remaining.");
    if(mode==="surface"&&!deployedSled(items)&&!wornJacket(items,system)&&!wornTank(items,system)&&!compendium)throw new Error("Wear the water gear first.");
    if(!system.waterExposure?.drowning&&mode===(system.waterExposure?.mode??"dry"))throw new Error("Already in that position.");
    const powered=Boolean(deployedSled(items)),speed=powered?(system.waterExposure?.sledSpeed??0):0;
    if(speed>(mode==="dry"?0:mode==="surface"?15:30))throw new Error("Slow the sled first.");
    const profile=compendium?characterSwimProfile(actor,ruleset):null;
    const next={mode,sledSpeed:speed,sledTurn:powered?(system.waterExposure?.sledTurn??""):"",elapsed:0,interval:0,airEmpty:false,drowning:false,breathElapsed:0,breathEmpty:false};
    const sled=mode==="dry"?drySled(actor):wornSled(items),ge=mode==="dry"?6:2;
    await savePerson(actor,{"system.waterExposure":next,...(sled?{items:[itemPatch(sled,{"system.ge":ge})]}:{})},
      ()=>actor.system.waterExposure?.mode===mode&&(!sled||sled.system.ge===ge),"water position");
    if(mode==="underwater")return `${actor.name}: swimming underwater (holding breath up to ${profile.breathMaxSeconds} s, ${profile.speed} mph).`;
    if(mode==="surface"&&compendium&&!deployedSled(items)&&!wornJacket(items,system)&&!wornTank(items,system)) {
      return `${actor.name}: surface (${profile.sinking?"sinking — drop encumbrance!":profile.treading?"treading water (0 mph)":`swimming at ${profile.speed} mph`}, ${profile.ge} GE water encumbrance).`;
    }
    return actor.name+": "+mode+".";
  }
  if(!user.isGM||state.active)throw new Error("The GM advances water time and services tanks between encounters.");
  if(payload.job==="refill"&&divingGear(unit)) {
    if(gearWorn(unit,system)&&system.waterExposure?.mode!=="dry"&&system.waterExposure?.mode)throw new Error("Service the tank ashore.");
    const {airPhases,airPhasesPerSecond}=fullTank(waterRuleset(state));
    await savePerson(actor,{items:[itemPatch(unit,{"system.airPhases":airPhases,"system.airPhasesPerSecond":airPhasesPerSecond,"system.leaking":false})]},
      ()=>unit.system.airPhases===airPhases&&unit.system.airPhasesPerSecond===airPhasesPerSecond&&!unit.system.leaking,"restored tank");
    return actor.name+": serviced tank recorded.";
  }
  if(payload.job!=="time")throw new Error("Choose a water action.");
  const seconds=finite(payload.seconds,"Elapsed seconds",{integer:true,min:1,max:14400});
  const seaState=choice(payload.weather,["calm","majorStorm","hurricane"],"water conditions");
  const perTurn=phasesPerTurn(waterRuleset(state));
  return (await advanceWaterGear(actor,{...state,seaState},roll,seconds*perTurn)).join(" ")||actor.name+": no check due.";
}

export async function advanceWaterGear(actor,state,roll,phases=1) {
  const items=actor.items.contents,system=actor.system,exposure=system.waterExposure??{};
  const ruleset=waterRuleset(state),perTurn=phasesPerTurn(ruleset);
  const key=elapsedKey(state);
  if(key&&key===exposure.lastPhase)return [];
  if((!exposure.mode||exposure.mode==="dry")&&!items.some(i=>divingGear(i)&&i.system.leaking&&i.system.airPhases))return [];
  const trained=swimmer(actor),conditions=weather(state,system),compendium=compendiumSwimming();
  const sled=system.onFoot===false?drySled(actor):null;
  const plan=waterTime(system,items,phases,{trained,weather:conditions,ruleset});
  const reports=[],changes=plan.spent.map(({id,left})=>itemPatch(actor.items.get(id),{"system.airPhases":left}));
  if(sled)changes.push(itemPatch(sled,{"system.ge":6}));
  let failed=false,jacketFailed=false,breathElapsed=exposure.breathElapsed??0,breathEmpty=Boolean(exposure.breathEmpty);
  if(plan.out)reports.push(actor.name+": no tank air remains. Resolve surfacing or breath holding.");
  if(compendium&&system.onFoot!==false&&exposure.mode==="underwater") {
    breathElapsed+=phases;
    const breath=breathHoldStatus({level:characterSkill(system,"swimming"),elapsedPhases:breathElapsed,ruleset});
    if(breath.exhausted&&!breathEmpty) {
      breathEmpty=true;failed=true;
      reports.push(`${actor.name}: breath exhausted after ${breath.maxSeconds} s underwater. Drowning; the GM resolves surfacing or drowning.`);
    } else if(!breath.exhausted&&(phases>1||breathElapsed%perTurn===0)) {
      reports.push(`${actor.name}: holding breath underwater (${breath.remainingSeconds} s of ${breath.maxSeconds} s left).`);
    }
  }
  if(compendium&&system.onFoot!==false&&exposure.mode==="surface"&&!wornJacket(items,system)&&!deployedSled(items)) {
    const profile=characterSwimProfile(actor,ruleset);
    if(profile.sinking&&!exposure.drowning) {
      failed=true;
      reports.push(`${actor.name}: water encumbrance (${profile.ge} GE) exceeds swimming capacity; sinking! Drop encumbrance or drown.`);
    }
  }
  if(plan.due&&!trained)reports.push(actor.name+": GM resolves "+plan.due+" hourly nonswimmer drowning check(s) using Boat Wars p. 20.");
  if(trained&&plan.due) {
    const rolls=[];
    for(let n=0;n<plan.due&&!jacketFailed;n++) {
      const total=(await roll("2d6")).total;
      rolls.push(total);jacketFailed=total===2;
    }
    if(jacketFailed)failed=true;
    reports.push(actor.name+": life jacket rolls "+rolls.join(", ")+(jacketFailed?". Drowning. The GM resolves the outcome.":". Safe."));
  }
  const next={...exposure,...(system.onFoot===false?{mode:"dry",sledSpeed:0,sledTurn:"",airEmpty:false,breathEmpty:false}:{}),weather:conditions,interval:plan.interval,elapsed:plan.elapsed,lastPhase:key,
    breathElapsed:system.onFoot===false?0:breathElapsed,
    ...(breathEmpty&&system.onFoot!==false?{breathEmpty:true}:{}),
    ...(plan.out?{airEmpty:true}:{}),...(failed?{drowning:true}:{})};
  await savePerson(actor,{"system.waterExposure":next,...(changes.length?{items:changes}:{})},
    ()=>actor.system.waterExposure?.lastPhase===key&&actor.system.waterExposure?.elapsed===plan.elapsed&&
      (!sled||sled.system.ge===6&&actor.system.waterExposure.mode==="dry"&&actor.system.waterExposure.sledSpeed===0&&actor.system.waterExposure.sledTurn==="")&&
      (!failed||actor.system.waterExposure.drowning)&&(!plan.out||actor.system.waterExposure.airEmpty)&&
      plan.spent.every(({id,left})=>actor.items.get(id)?.system.airPhases===left),"elapsed water time");
  return reports;
}
