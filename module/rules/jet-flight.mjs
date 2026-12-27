// SPDX-License-Identifier: GPL-3.0-only
// A jet adds to the current vertical rate, leaving the already flown phases intact.
// The level launch has already paid for gravity in the Compendium p. 89 calculation.
import {CATALOG_FLIGHT,altitudeAfter,fallRate,pitchAfter} from "./catalog-flight.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

export function flightPitch(record,stamp,cycle=false,{ruleset=CLASSIC_RULESET}={}) {
  return record.jets?.[0]?.pitch??pitchAfter({pitch:record.angle,speed:record.speed,
    phases:Math.max(0,stamp-stampFor(record.takeoff,ruleset)),cycle});
}

export function jetHeight(record,done) {
  const fromLaunch=altitudeAfter(record.climb,done);
  return (record.jets??[]).reduce((height,jet)=>height+jet.change*Math.max(0,done-jet.done),fromLaunch);
}

export function jetFlight(record,{at,speed,change,cycle=false,ruleset=CLASSIC_RULESET}) {
  if(isDeluxeRuleset(ruleset))throw new Error("Catalog From Hell jump and jet-flight rules are not used under Original (Deluxe 1985).");
  const perTurn=phasesPerTurn(ruleset);
  const start=stampFor(at,ruleset);
  finite(change,"Climb change",{min:-15,max:15});
  if(!record) {
    finite(speed,"Launch speed",{min:0,max:300});
    if(change<=0)throw new Error("A level launch needs positive climb.");
    record={kind:"jump",rules:CATALOG_FLIGHT,angle:0,launchSpeed:speed,speed,climb:fallRate(1),drop:0,
      takeoff:{turn:at.turn,phase:at.phase}};
  }
  const done=start-stampFor(record.takeoff,ruleset);
  if(done<0||done>=record.phases)throw new Error("Resolve the previous landing before firing jump jets.");
  const pitch=record.angle===0&&record.kind==="jump"?0:flightPitch(record,start,cycle,{ruleset});
  const jets=[...(record.jets??[]),{done,change,pitch,cycle}];
  const next={...record,jets};
  const climb=jets.reduce((rate,jet)=>rate+jet.change,record.climb);
  let height=jetHeight(record,done);
  for(let phase=done+1;phase<=1000;phase++) {
    const rate=climb-fallRate(phase);
    height+=rate;
    if(rate>0||height>-record.drop+1e-8)continue;
    if(-rate>15)throw new Error("Jet descent exceeds the landing table.");
    const stamp=stampFor(record.takeoff,ruleset)+phase-1;
    return {...next,phases:phase,downward:Math.max(0,-rate),expectedLanding:{turn:Math.floor(stamp/perTurn)+1,phase:stamp%perTurn+1}};
  }
  throw new Error("Jet flight exceeds the landing table.");
}

export function replayJets(value,base,{ruleset=CLASSIC_RULESET}={}) {
  if(!Array.isArray(value.jets)||!value.jets.length||value.jets.length>1000)throw new Error("Invalid jet history.");
  const perTurn=phasesPerTurn(ruleset);
  let previous=-1;
  for(const {done,change,cycle} of value.jets) {
    finite(done,"Elapsed phases",{min:previous+1,max:999,integer:true});
    if(typeof cycle!=="boolean"||(!base&&done!==0))throw new Error("Invalid jet launch.");
    const stamp=stampFor(value.takeoff,ruleset)+done;
    base=jetFlight(base,{at:{turn:Math.floor(stamp/perTurn)+1,phase:stamp%perTurn+1},speed:value.launchSpeed,change,cycle,ruleset});
    previous=done;
  }
  return base;
}
