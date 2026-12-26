// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), p. 141: pedestrian discharger mounts.
// Tripod-mounted versions of single-shot vehicle dischargers: base discharger
// cost + $25, 2 GE carried (0 GE deployed), 2 seconds (10 phases) to set up,
// firing action to take down, triggered by wired plunger or remote detonator.
// Pure rules only; no Foundry globals.
import {PRESETS} from "../data/equipment.mjs";
import {isDischarger,burstChargeOf} from "./dischargers.mjs";
import {choice,finite} from "./validation.mjs";

export const PEDESTRIAN_DISCHARGER_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:141});
export const PEDESTRIAN_DISCHARGER_KIND="pedestrianDischarger";
export const PEDESTRIAN_DISCHARGER_SETUP_OP="pedestrianDischargerSetup";
export const PEDESTRIAN_DISCHARGER_MOUNT_COST=25;
export const PEDESTRIAN_DISCHARGER_GE=2;
export const PEDESTRIAN_DISCHARGER_SETUP_PHASES=10; // 2 seconds (10 phases)
export const PEDESTRIAN_DISCHARGER_TRIGGERS=Object.freeze(["wired","remote"]);

// Catalog from Hell p. 81 / Compendium pp. 90-91 remote detonation roll:
// 4 or better on 2d6, -1 per full 20" of distance; retryable every other turn.
export const REMOTE_DETONATOR_BASE_TO_HIT=4;
export const REMOTE_DETONATOR_RANGE_STEP=20;
export const REMOTE_DETONATOR_RETRY_TURNS=2;

export const pedestrianDischargerItem=item=>Boolean(item?.system?.personal&&item.system.kind===PEDESTRIAN_DISCHARGER_KIND);

export function eligiblePedestrianDischargers() {
  return Object.entries(PRESETS)
    .filter(([,preset])=>preset.type==="weapon"&&isDischarger(preset.system))
    .map(([key])=>key);
}

export function pedestrianDischargerSpec(presetKey) {
  const valid=choice(presetKey,eligiblePedestrianDischargers(),"pedestrian discharger preset");
  const base=PRESETS[valid];
  const baseCost=finite(base.system.cost??0,"Discharger base cost",{min:0});
  return {
    key:valid,
    base,
    baseCost,
    mountCost:PEDESTRIAN_DISCHARGER_MOUNT_COST,
    totalCost:baseCost+PEDESTRIAN_DISCHARGER_MOUNT_COST,
    ge:PEDESTRIAN_DISCHARGER_GE,
    weight:finite(base.system.weight??5,"Discharger weight",{min:0}),
    burstCharge:burstChargeOf(base.system),
    payloadKind:base.system.kind
  };
}

export function pedestrianDischargerItemData(presetKey,{wearMode="carried"}={}) {
  choice(wearMode,["carried","laidDown"],"pedestrian discharger position");
  const spec=pedestrianDischargerSpec(presetKey);
  const base=spec.base;
  const baseSource=base.flags?.["ballistic-asphalt"]?.source;
  const {kind:_kind,mount:_mount,...weaponMechanics}=structuredClone(base.system);
  return {
    name:`Pedestrian ${base.name.toLowerCase()}`,
    type:"weapon",
    img:base.img,
    flags:{
      "ballistic-asphalt":{
        source:structuredClone(PEDESTRIAN_DISCHARGER_SOURCE),
        ...(baseSource?{supplementalSources:[structuredClone(baseSource)]}:{})
      }
    },
    system:{
      ...weaponMechanics,
      personal:true,
      kind:PEDESTRIAN_DISCHARGER_KIND,
      personalProfile:spec.key,
      discharger:true,
      disposable:true,
      cost:spec.totalCost,
      weight:spec.weight,
      spaces:0,
      ge:wearMode==="laidDown"?0:PEDESTRIAN_DISCHARGER_GE,
      wearMode,
      ammunition:{value:1,max:1},
      durability:{value:1,max:1}
    }
  };
}

export function pedestrianDischargerBulk(item) {
  if(!pedestrianDischargerItem(item))return finite(item?.system?.ge??0,"Equipment bulk",{min:0});
  const mode=choice(item.system.wearMode??"carried",["carried","laidDown"],"pedestrian discharger position");
  return mode==="laidDown"?0:PEDESTRIAN_DISCHARGER_GE;
}

export function remoteDetonatorRequired(distance) {
  const range=finite(distance,"Remote trigger distance",{min:0});
  return REMOTE_DETONATOR_BASE_TO_HIT+Math.floor(range/REMOTE_DETONATOR_RANGE_STEP);
}

export function remoteDetonatorRoll({dice,distance}) {
  const rolled=finite(dice,"Remote trigger roll",{min:2,max:12,integer:true});
  const required=remoteDetonatorRequired(distance);
  return {dice:rolled,required,detonated:rolled!==2&&rolled>=required};
}

export function remoteDetonatorRetryBlocked(lastFailedTurn,currentTurn) {
  if(!Number.isSafeInteger(lastFailedTurn)||lastFailedTurn<=0)return false;
  return finite(currentTurn,"Current turn",{min:1,integer:true})-lastFailedTurn<REMOTE_DETONATOR_RETRY_TURNS;
}
