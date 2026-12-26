// SPDX-License-Identifier: GPL-3.0-only
// Someone on foot looks for cover in open ground (AADA Atlas 4 p. 54; #15): an optional rule, off by default. What they
// find is kept on their own record with the square it is in, and counts for fire at them while they stay there.
import {LOOK_CARE,coverFound,lookCare,lookLimit} from "../rules/open-cover.mjs";
import {climbRecord,climbText} from "../rules/climbing.mjs";
import {stairsBlockingFloor} from "../rules/pedestrian-stairs.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {normalRunningSpeed,resting} from "../rules/pedestrians.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
const ID="ballistic-asphalt",KEY="openGroundCover";
const replace=value=>new foundry.data.operators.ForcedReplacement(value),facts=value=>JSON.parse(JSON.stringify(value??null));

export function registerOpenGroundCover() {
  game.settings.register(ID,KEY,{
    name:"Looking for cover in open ground (optional rule)",
    hint:"When on, someone on foot can roll one die each turn to find cover where they stand, which makes them harder to hit until they move. Looking carefully helps, but slows them that turn. Turn it off where there is nothing to hide behind.",
    scope:"world",config:true,type:Boolean,default:false
  });
}
// A setting that cannot be read counts as off.
export function openGroundCoverOn(){try{return game.settings.get(ID,KEY)===true;}catch{return false;}}

const inSquare=(look,token,{pose,scale})=>look.scene===token.parent?.id&&Math.hypot(look.x-pose.x,look.y-pose.y)<=savedPositionTolerance(scale);
/** What fire at this person takes for the cover they found: 0 once they leave its square, or up a climb. */
export function foundCover(token,{tokenPose}) {
  const data=token.actor?.system.pedestrian,look=data?.search;
  if(!look?.modifier||climbRecord(data,{active:true,id:look.encounter}))return 0;
  return inSquare(look,token,tokenPose(token))?look.modifier:0;
}

/** The sheet's choices for looking for cover and what was found here, or null while the rule is off. */
export function openCoverContext(token,{tokenPose}) {
  if(!openGroundCoverOn())return null;
  const found=token?.actor?foundCover(token,{tokenPose}):0;
  return {choices:Object.entries(LOOK_CARE).map(([value,{label}])=>({value,label})),text:found?`Cover found here: fire at this character is at ${found} until they move.`:""};
}

/** Rolls for cover where this person stands. The shared on-foot refusals were checked before this. */
export async function lookForCover(actor,token,payload,state,{tokenPose,inRubble,roll,rollReport,encounter}) {
  if(!openGroundCoverOn())throw new Error("Looking for cover in open ground is an optional rule, and this world has it off.");
  const care=lookCare(payload.care??"quick"),{bonus}=LOOK_CARE[care],turn=`${state.id}:${state.turn}`;
  const refusal=()=>{
    const data=actor.system.pedestrian??{},look=data.search,up=climbRecord(data,state);
    if(!controlsAvailable(actor.system))return "This character can't look for cover now.";
    if(up)return `${climbText(up)}. Climb down before looking for cover.`;
    if(resting(data))return "Finish resting before looking for cover.";
    if(stairsBlockingFloor(data,state))return "Leave the stairs before looking for cover.";
    if((data.cover??"open")!=="open"||inRubble(token,{tokenPose}))return "This character already has cover here.";
    if(look?.turn===turn)return "This character has already looked for cover this turn.";
    if(look?.encounter===state.id&&inSquare(look,token,tokenPose(token)))return "This character has already looked for cover in this square. Move first.";
    return null;
  };
  const refused=refusal();if(refused)throw new Error(refused);
  const data=facts(actor.system.pedestrian)??{},limit=lookLimit(care,normalRunningSpeed(actor.system)),moved=data.movementTurn===turn?data.turnMoved??0:0;
  if(limit!=null&&moved>limit*0.25+1e-9)throw new Error(`${actor.name} has already moved ${moved} in this turn, more than the ${limit*0.25} in that look allows.`);
  const read=()=>facts([actor.system,tokenPose(token).pose,encounter()]),seen=read();
  const dice=await roll("1d6");
  if(!sameFacts(read(),seen)||refusal())throw new Error("Something changed while this look was rolled; nothing was applied. Try again.");
  const total=dice.total+bonus,modifier=coverFound(total),{x,y}=tokenPose(token).pose;
  const next={...data,search:{encounter:state.id,turn,scene:token.parent.id,x,y,limit,modifier}};
  const {saved}=await confirmedWrite(()=>actor.update({"system.pedestrian":replace(facts(next))}),()=>sameFacts(facts(actor.system.pedestrian),facts(next)));
  if(!saved)throw new Error(`${actor.name}'s look for cover could not be saved; the GM checks it before anyone tries again.`);
  const slow=limit==null?"":` No more than ${limit*0.25} in of movement this turn, ${moved} in already made.`;
  return `${actor.name} looks for cover: ${rollReport("1d6",dice)}${bonus?`, +${bonus} for care, total ${total}`:""}; ${modifier?`fire at them is at ${modifier} until they leave this square`:"nothing here"}.${slow}`;
}
