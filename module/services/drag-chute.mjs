// SPDX-License-Identifier: GPL-3.0-only
import {chuteBraking,chuteErrors,chuteSpace,liveChute,openChute} from "../rules/drag-chute.mjs";
import {flameHit} from "../rules/fire-insulation.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {stepBase,stepDone,stepResult,stepUpdate,itemChange,stepDice} from "./component-hits.mjs";

export async function turnChute(actor,state) {
  const loss=chuteBraking(actor.system.speed),turn=fireTurnKey(state);
  if(!loss||actor.system.destroyed||!openChute(actor.items.contents)||actor.system.turnState?.chuteTurn===turn)return [];
  await actor.update({"system.speed":actor.system.speed-loss,"system.turnState.chuteTurn":turn});
  return [actor.name+": drag chute slowed the vehicle by "+loss+" mph."];
}

export async function operateChute(actor,person,token,state,payload,{tokenPose,blockers,placeField,levelData,roll}) {
  const items=actor.items.contents,item=liveChute(items),turn=fireTurnKey(state);
  if(actor.system.destroyed||!item||item.id!==payload.itemId||chuteErrors({...actor.system.design,items}).length)
    throw new Error("Choose an intact, installed rear chute.");
  const prior=item.system.chuteState,release=payload.release===true;
  if(prior!==(release?"open":"packed"))throw new Error("Check the chute's current state.");
  if(person.system.lastFired===turn)throw new Error("This crew member has already acted this turn.");
  const shape=tokenPose(token),space=chuteSpace(shape),{scale}=shape;
  const failure=!release&&payload.checkPacking===true?[3,18].includes((await roll("3d6")).total):false;
  const objects=release||failure?[]:blockers(token,shape,space),torn=objects.length>0;
  const next=release?"detached":failure?"failed":torn?"packed":"open",dp=torn?0:1;
  const save=(chuteState,value)=>item.update({"system.chuteState":chuteState,"system.durability.value":value});
  const matches=(status,value)=>item.system.chuteState===status&&item.system.durability.value===value;
  await startCrewOperation({name:item.name,start:()=>save(next,dp),started:()=>matches(next,dp),
    cancel:()=>save(prior,1),idle:()=>matches(prior,1),
    spend:()=>person.update({"system.lastFired":turn}),spent:()=>person.system.lastFired===turn});
  if(failure)return actor.name+": chute failed to open. Repack it after combat.";
  if(torn) {
    for(const other of objects)if(other?.type==="vehicle")
      await other.update({"system.turnState.paintedUntil":Math.max(other.system.turnState?.paintedUntil??0,state.turn+3)});
    return actor.name+": obstruction tore the chute away. Blocking vehicles take the paint penalty.";
  }
  if(!release)return actor.name+": drag chute open.";
  const {at}=space,size=scale/2;
  const ruleset=activeRuleset(state);
  const result=await placeField({scene:token.parent,name:"Detached drag chute",at,data:{
    x:at.x*scale-size/2,y:at.y*scale-size/2,rotation:shape.pose.rotation,shape:{type:"r",width:size,height:size},
    fillType:1,fillColor:"#eee5cb",fillAlpha:0.6,strokeWidth:2,...levelData,
    flags:{"ballistic-asphalt":{hazard:{kind:"chute",expiresPhase:phaseStamp(state)+5*phasesPerTurn(ruleset),created:state.turn,checked:[]}}}
  }},state);
  return actor.name+": chute detached. "+(result.placed?"Counter lasts five seconds.":result.missed.join(" "));
}

// Record the die and the DP write together. Retrying the armor step must
// still subtract the point already spent on a packed chute.
export async function interceptChute(actor,hit,progress,roll) {
  const key="dragChute";
  if(stepDone(actor,progress,key))return stepResult(progress,key);
  const direct=Boolean(hit.chute);
  if(!direct&&(hit.side!=="rear"||hit.tire!==undefined||hit.turret||hit.directItemId||hit.sidecar||
    hit.rack||hit.station||hit.searchlight||hit.carrier||hit.interior||hit.pintle||hit.pod))return null;
  const read=a=>{
    const unit=liveChute(a.items.contents);
    return unit?{id:unit.id,state:unit.system.chuteState,kind:unit.system.kind}:null;
  };
  const unit=read(actor);
  if(!unit||direct&&hit.chute!==unit.id)return direct?{loss:0,report:"Targeted chute gone."}:null;
  const open=unit.state==="open";
  if(open&&!direct||hit.amount<=0||hit.softOnly)return direct?{loss:0,report:"Chute unaffected."}:null;
  const base=stepBase(actor,read),dice=stepDice(progress,key,roll);
  const face=direct?null:(await dice("1d6")).total;
  await dice.save();
  const proof=unit.kind==="fireproofChute"&&flameHit(hit);
  const loss=proof||open&&!hit.chuteArea||face>2?0:1;
  const result={loss,report:(face?"Rear chute roll "+face+". ":"")+(loss?"Chute destroyed.":"Chute unaffected.")};
  await stepUpdate(actor,progress,key,loss?{items:[itemChange(unit.id,{"system.durability.value":0,"system.chuteState":"packed"})]}:{},
    "Drag chute damage",result,base);
  return result;
}
