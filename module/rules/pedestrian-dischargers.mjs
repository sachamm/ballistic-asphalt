// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), p. 141: pedestrian discharger mounts (+$25, 2 GE, 2s setup, wired/remote).
import {PRESETS} from "../data/equipment.mjs";
import {isDischarger,burstChargeOf} from "./dischargers.mjs";
import {isFakeDischarger} from "./foam-and-dischargers.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {choice,finite} from "./validation.mjs";

export const PEDESTRIAN_DISCHARGER_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:141});
export const PEDESTRIAN_DISCHARGER_KIND="pedestrianDischarger";
export const PEDESTRIAN_DISCHARGER_SETUP_OP="pedestrianDischargerSetup";
export const PEDESTRIAN_DISCHARGER_MOUNT_COST=25;
export const PEDESTRIAN_DISCHARGER_GE=2;
export const PEDESTRIAN_DISCHARGER_SETUP_PHASES=10;
export const pedestrianDischargerSetupPhases=({ruleset=CLASSIC_RULESET}={})=>2*phasesPerTurn(ruleset);
export const PEDESTRIAN_DISCHARGER_TRIGGERS=Object.freeze(["wired","remote"]);
export const REMOTE_DETONATOR_BASE_TO_HIT=4;
export const REMOTE_DETONATOR_RANGE_STEP=20;
export const REMOTE_DETONATOR_RETRY_TURNS=2;

export const pedestrianDischargerItem=item=>Boolean(item?.system?.personal&&item.system.kind===PEDESTRIAN_DISCHARGER_KIND);
export const eligiblePedestrianDischargers=()=>Object.entries(PRESETS).filter(([,p])=>p.type==="weapon"&&isDischarger(p.system)&&!isFakeDischarger(p.system)).map(([k])=>k);

export function pedestrianDischargerSpec(presetKey) {
  const key=choice(presetKey,eligiblePedestrianDischargers(),"pedestrian discharger preset"),base=PRESETS[key];
  const baseCost=finite(base.system.cost??0,"Discharger base cost",{min:0});
  return {key,base,baseCost,mountCost:PEDESTRIAN_DISCHARGER_MOUNT_COST,totalCost:baseCost+PEDESTRIAN_DISCHARGER_MOUNT_COST,ge:PEDESTRIAN_DISCHARGER_GE,weight:finite(base.system.weight??5,"Discharger weight",{min:0}),burstCharge:burstChargeOf(base.system),payloadKind:base.system.kind};
}

export function pedestrianDischargerItemData(presetKey,{wearMode="carried"}={}) {
  choice(wearMode,["carried","laidDown"],"pedestrian discharger position");
  const spec=pedestrianDischargerSpec(presetKey),base=spec.base,baseSrc=base.flags?.["ballistic-asphalt"]?.source;
  const {kind:_k,mount:_m,...mech}=structuredClone(base.system);
  return {
    name:`Pedestrian ${base.name.toLowerCase()}`,type:"weapon",img:base.img,
    flags:{"ballistic-asphalt":{source:structuredClone(PEDESTRIAN_DISCHARGER_SOURCE),...(baseSrc?{supplementalSources:[structuredClone(baseSrc)]}:{})}},
    system:{...mech,personal:true,kind:PEDESTRIAN_DISCHARGER_KIND,personalProfile:spec.key,discharger:true,disposable:true,cost:spec.totalCost,weight:spec.weight,spaces:0,ge:wearMode==="laidDown"?0:PEDESTRIAN_DISCHARGER_GE,wearMode,ammunition:{value:1,max:1},durability:{value:1,max:1}}
  };
}

export function pedestrianDischargerBulk(item) {
  if(!pedestrianDischargerItem(item))return finite(item?.system?.ge??0,"Equipment bulk",{min:0});
  return choice(item.system.wearMode??"carried",["carried","laidDown"],"pedestrian discharger position")==="laidDown"?0:PEDESTRIAN_DISCHARGER_GE;
}

export const remoteDetonatorRequired=d=>REMOTE_DETONATOR_BASE_TO_HIT+Math.floor(finite(d,"Remote trigger distance",{min:0})/REMOTE_DETONATOR_RANGE_STEP);
export function remoteDetonatorRoll({dice,distance}) {
  const rolled=finite(dice,"Remote trigger roll",{min:2,max:12,integer:true}),required=remoteDetonatorRequired(distance);
  return {dice:rolled,required,detonated:rolled!==2&&rolled>=required};
}
export const remoteDetonatorRetryBlocked=(last,cur)=>Number.isSafeInteger(last)&&last>0&&finite(cur,"Current turn",{min:1,integer:true})-last<REMOTE_DETONATOR_RETRY_TURNS;
