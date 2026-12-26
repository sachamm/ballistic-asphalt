// SPDX-License-Identifier: GPL-3.0-only
import {aquaticItem,gearWorn,divingGear,lifeJacket,wornTank,wornJacket,jacketInterval,waterTime,TANK_PHASES} from "../rules/aquatic-gear.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";

const swimmer=actor=>characterSkill(actor.system,"swimming")>=0;
const weather=(state,system)=>state.seaState??system.waterExposure?.weather??"calm";
const elapsedKey=state=>state.active?state.id+":"+phaseStamp(state):"";

export function aquaticPanel(actor,state) {
  const system=actor.system,items=actor.items.contents,gear=items.filter(aquaticItem);
  if(!gear.length&&(!system.waterExposure?.mode||system.waterExposure.mode==="dry"))return null;
  const mode=system.waterExposure?.mode??"dry",trained=swimmer(actor),conditions=weather(state,system);
  const jacket=wornJacket(items,system),tank=wornTank(items,system);
  const interval=jacketInterval(trained,conditions);
  return {mode,conditions,trained,drowning:system.waterExposure?.drowning,empty:system.waterExposure?.airEmpty,
    majorStorm:conditions==="majorStorm",hurricane:conditions==="hurricane",wet:mode!=="dry",canDive:Boolean(tank?.system.airPhases),canFloat:Boolean(jacket||tank),
    protection:jacket?(interval?trained?"Roll every minute. Drowning on 2.":"Hourly drowning check for the GM.":"No drowning check in these conditions."):"",
    rows:gear.map(item=>({id:item.id,name:item.name,worn:gearWorn(item,system),armor:item.system.kind==="personalArmor",
      tank:divingGear(item),leaking:item.system.leaking,seconds:Number(((item.system.airPhases??0)/5).toFixed(2))}))};
}

export async function waterGear(actor,payload,state,user,{roll,requireEncounter,phaseKey}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own the character using this equipment.");
  const items=actor.items.contents,system=actor.system,unit=actor.items.get(payload.itemId);
  if(state.active) {
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("This water action belongs to an earlier phase.");
  }
  if(payload.job==="wear") {
    if(state.active||system.waterExposure?.mode&&system.waterExposure.mode!=="dry")
      throw new Error("Change water gear ashore between encounters.");
    if(!aquaticItem(unit)||unit.system.kind==="personalArmor"||unit.system.storedIn||unit.system.dropped||(unit.system.quantity??1)!==1)
      throw new Error("Choose a carried life jacket or diving set. Armored sets use the body armor controls.");
    const mode=choice(payload.mode,["carried","worn"],"gear position");
    if(mode==="worn"&&(lifeJacket(unit)?wornJacket(items,system):wornTank(items,system)))throw new Error("Only one of this type may be worn.");
    await savePerson(actor,{items:[itemPatch(unit,{"system.wearMode":mode})]},()=>unit.system.wearMode===mode,"water gear");
    return actor.name+": "+unit.name+" "+mode+".";
  }
  if(payload.job==="immersion") {
    if(system.waterExposure?.drowning&&!user.isGM)throw new Error("The GM must resolve drowning before changing position.");
    const mode=choice(payload.mode,["dry","surface","diving"],"water position");
    if(mode!=="dry"&&system.onFoot===false)throw new Error("Leave the vehicle before swimming.");
    if(mode==="diving"&&!wornTank(items,system)?.system.airPhases)throw new Error("Wear a diving set with air remaining.");
    if(mode==="surface"&&!wornJacket(items,system)&&!wornTank(items,system))throw new Error("Wear the water gear first.");
    if(!system.waterExposure?.drowning&&mode===(system.waterExposure?.mode??"dry"))throw new Error("Already in that position.");
    const next={mode,elapsed:0,interval:0,airEmpty:false,drowning:false};
    await savePerson(actor,{"system.waterExposure":next},()=>actor.system.waterExposure?.mode===mode,"water position");
    return actor.name+": "+mode+".";
  }
  if(!user.isGM||state.active)throw new Error("The GM advances water time and services tanks between encounters.");
  if(payload.job==="refill"&&divingGear(unit)) {
    if(gearWorn(unit,system)&&system.waterExposure?.mode!=="dry"&&system.waterExposure?.mode)throw new Error("Service the tank ashore.");
    await savePerson(actor,{items:[itemPatch(unit,{"system.airPhases":TANK_PHASES,"system.leaking":false})]},
      ()=>unit.system.airPhases===TANK_PHASES&&!unit.system.leaking,"restored tank");
    return actor.name+": serviced tank recorded.";
  }
  if(payload.job!=="time")throw new Error("Choose a water action.");
  const seconds=finite(payload.seconds,"Elapsed seconds",{integer:true,min:1,max:14400});
  const seaState=choice(payload.weather,["calm","majorStorm","hurricane"],"water conditions");
  return (await advanceWaterGear(actor,{...state,seaState},roll,seconds*5)).join(" ")||actor.name+": no check due.";
}

export async function advanceWaterGear(actor,state,roll,phases=1) {
  const items=actor.items.contents,system=actor.system,exposure=system.waterExposure??{};
  const key=elapsedKey(state);
  if(key&&key===exposure.lastPhase)return [];
  if((!exposure.mode||exposure.mode==="dry")&&!items.some(i=>divingGear(i)&&i.system.leaking&&i.system.airPhases))return [];
  const trained=swimmer(actor),conditions=weather(state,system);
  const plan=waterTime(system,items,phases,{trained,weather:conditions});
  const reports=[],changes=plan.spent.map(({id,left})=>itemPatch(actor.items.get(id),{"system.airPhases":left}));
  let failed=false;
  if(plan.out)reports.push(actor.name+": no tank air remains. Resolve surfacing or breath holding.");
  if(plan.due&&!trained)reports.push(actor.name+": GM resolves "+plan.due+" hourly nonswimmer drowning check(s) using Boat Wars p. 20.");
  if(trained&&plan.due) {
    const rolls=[];
    for(let n=0;n<plan.due&&!failed;n++) {
      const total=(await roll("2d6")).total;
      rolls.push(total);failed=total===2;
    }
    reports.push(actor.name+": life jacket rolls "+rolls.join(", ")+(failed?". Drowning. The GM resolves the outcome.":". Safe."));
  }
  const next={...exposure,...(system.onFoot===false?{mode:"dry",airEmpty:false}:{}),weather:conditions,interval:plan.interval,elapsed:plan.elapsed,lastPhase:key,
    ...(plan.out?{airEmpty:true}:{}),...(failed?{drowning:true}:{})};
  await savePerson(actor,{"system.waterExposure":next,...(changes.length?{items:changes}:{})},
    ()=>actor.system.waterExposure?.lastPhase===key&&actor.system.waterExposure?.elapsed===plan.elapsed&&
      (!failed||actor.system.waterExposure.drowning)&&(!plan.out||actor.system.waterExposure.airEmpty)&&
      plan.spent.every(({id,left})=>actor.items.get(id)?.system.airPhases===left),"elapsed water time");
  return reports;
}
