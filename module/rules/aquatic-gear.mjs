// SPDX-License-Identifier: GPL-3.0-only
// 2039 Update pp. 30–31. Count phases at the fill rate so an encounter does
// not accumulate floating point error over the tank's four-hour supply.
// Retain any fractional final phase when a leak shortens that supply.
import {sledItem} from "./personal-storage.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {die,finite} from "./validation.mjs";

export const TANK_PHASES=4*3600*5;
export const tankPhases=({ruleset=CLASSIC_RULESET}={})=>4*3600*phasesPerTurn(ruleset);
// Legacy tanks have no recorded rate. Keep their phase balance in the current edition.
export const tankRate=(tank,ruleset)=>tank.airPhasesPerSecond||phasesPerTurn(ruleset);
export const fullTank=ruleset=>({airPhases:tankPhases({ruleset}),airPhasesPerSecond:phasesPerTurn(ruleset)});
export const lifeJacket=item=>item?.system.personal&&item.system.kind==="personalLifeJacket";
export const divingGear=item=>item?.system.personal&&item.system.divingSet===true;
export const aquaticItem=item=>sledItem(item)||lifeJacket(item)||divingGear(item);
export function gearWorn(item,system) {
  return aquaticItem(item)&&!item.system.storedIn&&!item.system.dropped&&
    (item.system.kind==="personalArmor"?Boolean(item.id&&system.wornArmor===item.id):item.system.wearMode==="worn");
}
export const deployedSled=items=>items.find(i=>sledItem(i)&&gearWorn(i)&&i.system.durability.value>0);
export function sledThrottle(exposure,speed,turn) {
  const limit=exposure.mode==="diving"?30:exposure.mode==="surface"?15:0;
  if(!limit)throw new Error("Enter the water first.");
  if(turn&&turn===exposure.sledTurn)throw new Error("The sled speed was already set this turn.");
  const before=exposure.sledSpeed??0;
  finite(speed,"Sled speed",{min:Math.max(0,before-10),max:Math.min(limit,before+5)});
  if(speed%2.5)throw new Error("Use 2.5 mph increments.");
  return {...exposure,sledTurn:turn,sledSpeed:speed};
}
export const wornTank=(items,system)=>items.find(item=>divingGear(item)&&gearWorn(item,system));
export const wornJacket=(items,system)=>items.find(item=>lifeJacket(item)&&gearWorn(item,system)&&item.system.durability.value>0);
export function swimmerTank(actor) {
  const {system}=actor;
  if(system.onFoot===false||!["diving","surface"].includes(system.waterExposure?.mode))return null;
  const tank=wornTank(actor.items.contents,system);
  return tank?.system.airPhases?tank:null;
}
export function tankFacts(actor) {
  const tank=swimmerTank(actor);
  return tank?{tank:{id:tank.id,air:tank.system.airPhases,leaking:tank.system.leaking}}:{};
}
export function rupture(tank,damage,roll,{ruleset=CLASSIC_RULESET}={}) {
  finite(damage,"Tank hit",{min:0,integer:true});
  if(!damage||!tank.airPhases||die(roll)!==1)return null;
  return {leaking:true,airPhases:Math.min(tank.airPhases,(20*tankRate(tank,ruleset))/damage)};
}
export function jacketInterval(trained,weather,{ruleset=CLASSIC_RULESET}={}) {
  const perTurn=phasesPerTurn(ruleset);
  if(!trained)return 3600*perTurn;
  return ["majorStorm","hurricane"].includes(weather)?60*perTurn:0;
}
export function waterTime(system,items,phases,{trained,weather,ruleset=CLASSIC_RULESET}) {
  finite(phases,"Time in phases",{min:1,max:tankPhases({ruleset}),integer:true});
  const state=system.waterExposure??{},mode=system.onFoot===false?"dry":state.mode??"dry",diving=mode==="diving",spent=[];
  const using=diving?wornTank(items,system):null;
  const cost=unit=>phases*tankRate(unit.system,ruleset)/phasesPerTurn(ruleset);
  for(const unit of items.filter(divingGear)) {
    const {leaking,airPhases}=unit.system;
    if(!airPhases||!leaking&&unit!==using)continue;
    spent.push({id:unit.id,left:Math.max(0,airPhases-cost(unit))});
  }
  const active=!state.drowning&&mode==="surface"&&wornJacket(items,system);
  const interval=active?jacketInterval(trained,weather,{ruleset}):0;
  const elapsed=interval&&state.interval===interval?(state.elapsed??0)+phases:phases;
  const due=interval?Math.floor(elapsed/interval):0;
  return {spent,due,interval,elapsed:interval?elapsed%interval:0,
    out:diving&&!state.airEmpty&&(!using||(using.system.airPhases??0)<=cost(using))};
}
