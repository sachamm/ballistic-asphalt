// SPDX-License-Identifier: GPL-3.0-only
import {BOOSTER_SOURCE,booster,boosterErrors,burning,frameRisk,impulse,readyRocket,remaining,rocketDesign,selectRockets,unevenThrust} from "../rules/rocket-boosters.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {readAirborne,flightAtSpeed} from "../rules/airborne.mjs";
import {catalogFlightOver,isCatalogFlight} from "../rules/catalog-airborne.mjs";
import {flightPitch,jetFlight} from "../rules/jet-flight.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {catalogJumpsOn} from "./catalog-jumps.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {activeRuleset} from "./ruleset.mjs";

export async function configureRocket(actor,payload,state) {
  if(actor.type!=="vehicle"||state.active||actor.system.initialized)throw new Error("Set a rocket's fixed burn before building the vehicle.");
  requireAllowedSource("Rocket booster",BOOSTER_SOURCE,worldPublications());
  const item=actor.items.get(payload.itemId);
  if(!booster(item)||item.system.rocketSpent||item.system.durability.value!==item.system.durability.max)
    throw new Error("Select an unused, intact booster.");
  const design=rocketDesign(payload);
  const saved=await confirmedWrite(()=>item.update({system:design}),()=>Object.entries(design).every(([k,v])=>
    k==="durability"?item.system.durability.max===v.max&&item.system.durability.value===v.value:item.system[k]===v));
  if(!saved.saved)throw new Error("The rocket design was not saved.");
  return actor.name+": "+design.mount+" booster, "+design.rocketBurn+" lb per turn for "+design.weight/design.rocketBurn+" turns.";
}

const ongoing=(actor,state)=>actor.items.contents.filter(i=>burning(i)&&readyRocket(i,actor.items.contents)&&i.system.rocketEncounter===state.id);
// Off the encounter clock a lit charge cannot be saved for another fight.
export async function exhaustRockets(actors,state) {
  for(const actor of new Set(actors)) {
    if(actor.type!=="vehicle")continue;
    const lit=actor.items.contents.filter(i=>booster(i)&&i.system.rocketEncounter===state.id&&i.system.rocketSpent>0&&remaining(i)>0);
    if(!lit.length)continue;
    const result=await confirmedWrite(()=>actor.updateEmbeddedDocuments("Item",lit.map(i=>({_id:i.id,"system.rocketSpent":i.system.weight}))),
      ()=>lit.every(i=>remaining(actor.items.get(i.id))===0));
    if(!result.saved)throw new Error(actor.name+": check remaining rocket fuel after ending the encounter.");
  }
}

export function checkRocketLanding(actor,state,next,flight) {
  if(!isCatalogFlight(flight)||!catalogFlightOver(flight,phaseStamp(next)))return;
  if(ongoing(actor,state).some(i=>i.system.rocketPhase===next.phase))
    throw new Error(actor.name+": resolve the landing before advancing into the next rocket burn.");
}

export async function continueRockets(actor,state,deps) {
  if(actor.system.destroyed||actor.system.turnState?.boost?.turn===fireTurnKey(state))return "";
  const active=ongoing(actor,state).filter(i=>i.system.rocketPhase===state.phase);
  if(!active.length)return "";
  return burn(actor,state,active,null,deps);
}

export async function fireRockets(actor,payload,state,person,deps) {
  if(actor.type!=="vehicle"||!actor.system.initialized||actor.system.destroyed)throw new Error("Choose a built vehicle in play.");
  if(state.movementStarted)throw new Error("Fire boosters before movement starts in this phase.");
  requireAllowedSource("Rocket booster",BOOSTER_SOURCE,worldPublications());
  if(person.system.lastFired===fireTurnKey(state))throw new Error("This crew member has already acted this turn.");
  const errors=boosterErrors(actor.items.contents);
  if(errors.length)throw new Error(errors[0]);
  const selected=selectRockets(actor.items.contents,payload.ids);
  const previous=actor.system.turnState?.boost;
  if((previous?.turn===fireTurnKey(state)&&(!previous.automatic||previous.phase!==state.phase))||
    ongoing(actor,state).some(i=>i.system.rocketPhase!==state.phase))
    throw new Error("Boost only once per turn, in the same phase as any continuing burn.");
  return burn(actor,state,selected,person,deps);
}

async function burn(actor,state,active,person,{weight,roll,control,replace}) {
  const local=actor.system.turnState,items=actor.items.contents,turn=fireTurnKey(state),ruleset=activeRuleset(state),stamp=phaseStamp(state);
  const prior=local.boost?.turn===turn?local.boost:null;
  const flight=readAirborne(local.airborne,{ruleset}),cycle=vehicleFamily(actor.system.design.body)==="cycle";
  const mount=active[0].system.mount;
  if(prior&&prior.mount!==mount)throw new Error("Add thrust on the continuing burn's facing.");
  const timed=isCatalogFlight(flight);
  if(timed&&catalogFlightOver(flight,stamp))
    throw new Error("Resolve the outstanding landing before using rockets.");
  if(person&&(local.special||local.crash||local.rolledTo||local.upsideDown||local.fallenCycle))
    throw new Error("Resolve the crash or special maneuver before firing rockets.");
  const lbs=active.reduce((sum,i)=>sum+i.system.rocketBurn,0)+(prior?.lbs??0);
  const uneven=unevenThrust(items,active)||Boolean(prior?.uneven);
  const pitch=timed?flightPitch(flight,stamp,cycle,{ruleset}):0;
  const plan=impulse({continuing:!person,weight:weight(actor),burn:lbs,mount,pitch,ground:prior?.ground??(!flight&&!local.falling),uneven});
  const speed=Math.max(-300,Math.min(300,actor.system.speed+plan.delta-(prior?.delta??0)));
  const manualVertical=plan.vertical&&(local.falling||flight&&!timed||!flight&&plan.climb>0&&!catalogJumpsOn());
  if(manualVertical&&person)throw new Error("Jump jets need the optional Catalog jumps and falls rules for phase-based climb.");
  let airborne=flight&&!timed?flightAtSpeed(flight,speed):flight;
  if(plan.vertical&&!manualVertical&&(flight||plan.climb>0)) {
    // An extra launch in this phase replaces the current impulse with the combined one.
    const base=prior?prior.beforeJet:flight;
    airborne={...jetFlight(base,{at:state,speed:Math.abs(speed),change:plan.climb,cycle,ruleset}),id:flight?.id??foundry.utils.randomID()};
  }
  const risk=frameRisk(actor.system.design.chassis,plan.mph);
  const die=prior?.die??(risk>0&&risk<6?(await roll("1d6")).total:null);
  const bent=risk===6||risk>0&&die<=risk;
  const boost={turn,phase:state.phase,lbs,mount,ground:prior?.ground??(!flight&&!local.falling),
    ...(plan.vertical&&!person?{beforeJet:flight}:{}),automatic:!person,uneven,die,delta:plan.delta,hazard:plan.hazard};
  const changes=active.map(({id,system})=>({_id:id,"system.rocketSpent":(system.rocketSpent??0)+system.rocketBurn,
    "system.rocketPhase":state.phase,"system.rocketEncounter":state.id}));
  const patch={items:changes,"system.turnState.boost":replace(boost),"system.speed":speed};
  if(speed!==actor.system.speed)Object.assign(patch,{"system.turnState.lastDirection":Math.sign(speed)||Math.sign(actor.system.speed),
    "system.turnState.stoppedTurn":false,"system.turnState.stopStamp":speed===0?state.turn*phasesPerTurn(ruleset)+state.phase-1:null});
  if(airborne!==flight)patch["system.turnState.airborne"]=replace(airborne);
  if(bent)Object.assign(patch,{"system.rocketFrameBent":true,"system.handlingClass":-6,"system.handling":-6});
  const write=()=>actor.update(patch);
  const saved=()=>actor.system.speed===speed&&actor.system.turnState.boost?.turn===turn&&actor.system.turnState.boost.lbs===lbs&&
    (!bent||actor.system.rocketFrameBent)&&(!airborne||actor.system.turnState.airborne?.id===airborne.id)&&
    changes.every(row=>actor.items.get(row._id)?.system.rocketSpent===row["system.rocketSpent"]);
  if(person) {
    const last=person.system.lastFired??"";
    await startCrewOperation({name:"Rocket firing action",start:()=>person.update({"system.lastFired":turn}),
      started:()=>person.system.lastFired===turn,cancel:()=>person.update({"system.lastFired":last}),
      idle:()=>person.system.lastFired===last,spend:write,spent:saved});
  } else if(!(await confirmedWrite(write,saved)).saved)throw new Error(actor.name+": continuing rocket burn was not saved.");
  const hazard=plan.hazard-(prior?.hazard??0);
  const note=hazard?await control(actor,hazard,state):"";
  const landing=airborne?.expectedLanding;
  return actor.name+": "+(person?person.name+" fires":"continuing burn")+", "+lbs+" lb total, "+plan.mph.toFixed(2)+" mph thrust, D"+plan.hazard+
    (uneven?" uneven thrust":"")+". Speed "+speed+" mph. "+(plan.vertical?"Climb change "+plan.climb.toFixed(3)+" inches. ":"")+
    (manualVertical?"GM applies the climb change to this Classic flight. ":"")+(landing?"Land T"+landing.turn+" P"+landing.phase+". ":"")+(risk?"Frame "+(die?"die "+die+", ":"")+(bent?"bent, no steering or braking. ":"held. "):"")+
    active.reduce((n,i)=>n+remaining(actor.items.get(i.id)),0)+" lb left in this group. "+note;
}
