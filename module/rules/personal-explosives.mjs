// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 46-47 and 89-90: limpet mine,
// plastique, shaped plastique, detonators, plunger and contact wire.
// Pure rules only; no Foundry globals.
import {choice,finite} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

export const LIMPET_MINE_KIND="personalLimpetMine";
export const PLASTIQUE_KIND="personalPlastique";
export const DETONATOR_KIND="personalDetonator";
export const PLUNGER_KIND="personalPlunger";
export const CONTACT_WIRE_KIND="personalContactWire";

export const LIMPET_MAX_DELAY=900; // 15 minutes (Compendium p. 46)
export const DETONATOR_MAX_DELAY=86400; // 24 hours (Compendium p. 47)
export const CONTACT_WIRE_COIL_LENGTH=20; // 20" coil (Compendium p. 47)
export const EMPLACE_MAX_REACH=0.5; // Adjacent hand placement in inches
export const LIMPET_BURST_RADIUS=2; // Standard explosive grenade 2" burst (Compendium p. 46)
export const PLASTIQUE_CARGO_WEIGHT=5; // 5 lb per full brick (Compendium p. 47)
export const PLASTIQUE_CARGO_SPACES=0.1; // 10 bricks per space (Compendium p. 47)
export const PLASTIQUE_FULL_QUARTERS=4;
export const PLASTIQUE_BP_PER_QUARTER=0.5; // Full brick = 2 BP, half = 1 BP, quarter = 0.5 BP

export const limpetMineItem=item=>Boolean(item?.system?.personal&&item.system.kind===LIMPET_MINE_KIND);
export const plastiqueItem=item=>Boolean(item?.system?.personal&&item.system.kind===PLASTIQUE_KIND);
export const detonatorItem=item=>Boolean(item?.system?.personal&&item.system.kind===DETONATOR_KIND);
export const plungerItem=item=>Boolean(item?.system?.personal&&item.system.kind===PLUNGER_KIND);
export const contactWireItem=item=>Boolean(item?.system?.personal&&item.system.kind===CONTACT_WIRE_KIND);
export const personalExplosiveItem=item=>limpetMineItem(item)||plastiqueItem(item);

// Limpet mine variants: standard (Compendium pp. 46-47: 1d6+1 direct, throwable),
// thermite (2036 Catalog p. 33: 1d6+1 direct, throwable, fire modifier 3, burn duration 1),
// and heavy (Catalog from Hell p. 141: 3d6 direct, emplacement only — cannot be thrown).
export const LIMPET_PROFILES=Object.freeze({
  standard:Object.freeze({variant:"standard",throwable:true,directFormula:"1d6",directBonus:1,fireModifier:0,burnDuration:0}),
  thermite:Object.freeze({variant:"thermite",throwable:true,directFormula:"1d6",directBonus:1,fireModifier:3,burnDuration:1}),
  heavy:Object.freeze({variant:"heavy",throwable:false,directFormula:"3d6",directBonus:0,fireModifier:0,burnDuration:0})
});

export function limpetVariant(item) {
  const profile=item?.system?.personalProfile??item?.personalProfile??"";
  if(profile==="thermiteLimpetMine")return "thermite";
  if(profile==="heavyLimpetMine")return "heavy";
  return "standard";
}

export const limpetProfile=item=>LIMPET_PROFILES[typeof item==="string"?item:limpetVariant(item)]??LIMPET_PROFILES.standard;
export const limpetThrowable=item=>limpetMineItem(item)&&limpetProfile(item).throwable;

export function plastiqueQuarters(item) {
  const quarters=item?.system?.plastiqueState?.quarters;
  return [1,2,4].includes(quarters)?quarters:PLASTIQUE_FULL_QUARTERS;
}
export const plastiqueShaped=item=>Boolean(item?.system?.plastiqueState?.shaped);
export const plastiqueBlastPoints=item=>plastiqueQuarters(item)*PLASTIQUE_BP_PER_QUARTER;

export const roundToQuarterInch=inches=>Math.round(finite(inches,"Distance",{min:0})*4)/4;

// Compendium p. 89: blast radius = 2 x BP inches rounded to the nearest 1/4".
// Compendium p. 47: shaped plastique halves the burst radius.
export function plastiqueBlastRadius(bp,{shaped=false}={}) {
  const points=finite(bp,"Blast points",{min:0.5});
  const base=roundToQuarterInch(points*2);
  return shaped?roundToQuarterInch(base/2):base;
}

// Compendium pp. 89-90: 4d x BP (round up) within 1/4", 2d x BP within 1/2",
// 1d x BP within 1", halving at each further doubling of distance (rounded up
// to whole dice, matching the p. 89-90 1-BP example: 4d / 2d / 1d out to 2").
export function blastDiceCount(bp,distance,{shaped=false}={}) {
  const points=finite(bp,"Blast points",{min:0.5});
  const range=finite(distance,"Blast distance",{min:0});
  const radius=plastiqueBlastRadius(points,{shaped});
  if(range>radius+1e-8)return 0;
  const band=range<=0.25+1e-8?0:Math.ceil(Math.log2(Math.max(1,(range-1e-8)/0.25)));
  return Math.ceil((4*points)/(2**band));
}

// Compendium p. 47: plastique does full damage to pedestrians and half damage
// to tires and vehicular components. Shaped plastique does 1.5x damage within
// its halved burst radius, and full damage (1.5x) to a vehicle it is placed on
// using limpet-mine rules.
export function plastiqueTargetDamage(rolled,{target="person",shaped=false,placedOnVehicle=false}={}) {
  const amount=finite(rolled,"Blast roll",{min:0,integer:true});
  choice(target,["person","vehicle","tire"],"plastique target");
  const scaled=shaped?Math.floor(amount*1.5):amount;
  if(target==="person")return scaled;
  if(placedOnVehicle&&shaped)return scaled;
  return Math.floor(scaled/2);
}

// Compendium p. 47: a brick may be cut into halves or quarters (not bought that
// way). A half brick can be further cut into two quarters.
export function cutPlastiquePlan(item,pieces) {
  if(!plastiqueItem(item)||item.system.storedIn||(item.system.charges?.value??0)!==1||(item.system.durability?.value??0)<=0||(item.system.quantity??1)!==1) {
    throw new Error("Choose an available unstored individual plastique brick to cut.");
  }
  const quarters=plastiqueQuarters(item);
  const count=finite(pieces,"Cut pieces",{min:2,max:4,integer:true});
  if(quarters===1)throw new Error("A quarter brick of plastique cannot be cut smaller.");
  if(quarters===2&&count!==2)throw new Error("A half brick of plastique can only be cut into 2 quarter bricks.");
  if(quarters===4&&![2,4].includes(count))throw new Error("A full brick of plastique can only be cut into 2 halves or 4 quarters.");
  const nextQuarters=quarters/count,shaped=plastiqueShaped(item);
  const label=nextQuarters===2?"1/2 brick":"1/4 brick";
  const baseName=shaped?"Shaped plastique":"Plastique";
  const cost=Math.round((item.system.cost??0)/count);
  const ge=nextQuarters/PLASTIQUE_FULL_QUARTERS;
  const weight=PLASTIQUE_CARGO_WEIGHT*ge;
  const spaces=PLASTIQUE_CARGO_SPACES*ge;
  return {
    count,
    quarters:nextQuarters,
    bp:nextQuarters*PLASTIQUE_BP_PER_QUARTER,
    name:`${baseName} (${label})`,
    patch:{
      name:`${baseName} (${label})`,
      "system.cost":cost,
      "system.ge":ge,
      "system.weight":weight,
      "system.spaces":spaces,
      "system.plastiqueState":{quarters:nextQuarters,shaped}
    },
    extraPiece:()=>({
      name:`${baseName} (${label})`,
      type:"component",
      img:item.img,
      flags:structuredClone(item.flags??{}),
      system:{
        personal:true,
        kind:PLASTIQUE_KIND,
        personalProfile:item.system.personalProfile||(shaped?"shapedPlastique":"plastique"),
        cost,
        ge,
        weight,
        spaces,
        charges:{value:1,max:1},
        durability:{value:1,max:1},
        plastiqueState:{quarters:nextQuarters,shaped}
      }
    })
  };
}

export function validateExplosiveDelay(kind,delay) {
  const max=kind===LIMPET_MINE_KIND?LIMPET_MAX_DELAY:DETONATOR_MAX_DELAY;
  return finite(delay,"Explosive timer delay",{min:1,max,integer:true});
}

export function availableDetonator(items) {
  return items.find(item=>detonatorItem(item)&&!item.system.storedIn&&(item.system.charges?.value??0)>=1&&(item.system.durability?.value??0)>0&&(item.system.quantity??1)===1)??null;
}

export function availablePlunger(items) {
  return items.find(item=>plungerItem(item)&&!item.system.storedIn&&(item.system.durability?.value??0)>0&&(item.system.quantity??1)===1)??null;
}

export function availableWireCoils(items) {
  return items.filter(item=>contactWireItem(item)&&!item.system.storedIn&&(item.system.charges?.value??0)>0&&(item.system.durability?.value??0)>0&&(item.system.quantity??1)===1);
}

export function availableWireLength(items) {
  return availableWireCoils(items).reduce((sum,item)=>sum+(item.system.charges?.value??0),0);
}

// Plans spending `needed` inches of contact wire across available coils.
export function spendWirePlan(items,needed) {
  const length=finite(needed,"Contact wire length",{min:1,integer:true});
  const coils=availableWireCoils(items);
  const total=coils.reduce((sum,item)=>sum+(item.system.charges?.value??0),0);
  if(total<length)throw new Error(`Not enough contact wire carried (${total}" available, ${length}" needed).`);
  let remaining=length;
  const updates=[];
  for(const coil of coils) {
    if(remaining<=0)break;
    const have=coil.system.charges.value,take=Math.min(have,remaining),left=have-take;
    remaining-=take;
    updates.push({item:coil,left,ge:left>0?1:0});
  }
  return {length,updates};
}

export function explosivePhaseStatus(charge,state,{endPhase=false,ruleset=CLASSIC_RULESET}={}) {
  if(!charge||charge.trigger!=="timer")return {shouldDetonate:false};
  const now=stampFor(state,ruleset);
  return {shouldDetonate:Boolean(endPhase&&now>=charge.detonatesAt)};
}
