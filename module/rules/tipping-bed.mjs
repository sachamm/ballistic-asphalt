// SPDX-License-Identifier: GPL-3.0-only
// Ten-wheel truck tipping bed in play (issue #28; Compendium 1990 p. 61).
// Pure rules: seven turns to raise fully, five turns to lower; loose cargo
// starts spilling after two seconds (turns) of elevation and is completely
// empty after ten seconds. Controls sit in the cab and on either side of the
// bed. Integer ticks out of 35 = lcm(7, 5) avoid floating-point drift.
import {choice,finite} from "./validation.mjs";
import {TRUCK_CAB_SHARE} from "./armor-locations.mjs";

export const TIPPER_RAISE_TURNS=7;
export const TIPPER_LOWER_TURNS=5;
export const TIPPER_MAX=TIPPER_RAISE_TURNS*TIPPER_LOWER_TURNS;
export const TIPPER_RAISE_STEP=TIPPER_MAX/TIPPER_RAISE_TURNS;
export const TIPPER_LOWER_STEP=TIPPER_MAX/TIPPER_LOWER_TURNS;
export const TIPPER_SPILL_START_TURNS=2;
export const TIPPER_EMPTY_TURNS=10;
export const TIPPER_SPILL_POSITION=TIPPER_SPILL_START_TURNS*TIPPER_RAISE_STEP;
export const TIPPER_SPILL_STEPS=TIPPER_EMPTY_TURNS-TIPPER_SPILL_START_TURNS;
export const TIPPER_COMMANDS=Object.freeze(["raise","lower","stop"]);
export const TIPPER_CONTROLS=Object.freeze(["cab","left","right"]);
const MODES=["idle","raising","lowering"];

const IDLE=Object.freeze({position:0,mode:"idle",spilling:false,spillSteps:0,dumpTotal:0,dumpedSpaces:0,bedIds:null});

/** Validates and normalises a persisted tipping-bed state (or null -> lowered idle). */
export function readTipper(raw) {
  if(raw==null)return {...IDLE};
  if(typeof raw!=="object"||Array.isArray(raw))throw new RangeError("The saved tipping bed state is malformed.");
  const position=finite(raw.position,"Tipping bed position",{min:0,max:TIPPER_MAX,integer:true});
  const mode=choice(raw.mode,MODES,"tipping bed mode");
  const spilling=Boolean(raw.spilling);
  const spillSteps=finite(raw.spillSteps??0,"Tipping bed spill turns",{min:0,max:TIPPER_SPILL_STEPS,integer:true});
  const dumpTotal=finite(raw.dumpTotal??0,"Tipping bed dump total",{min:0});
  const dumpedSpaces=finite(raw.dumpedSpaces??0,"Tipping bed dumped spaces",{min:0});
  if(raw.bedIds!==undefined&&raw.bedIds!==null&&(!Array.isArray(raw.bedIds)||!raw.bedIds.every(id=>typeof id==="string")))throw new RangeError("The saved tipping bed cargo list is malformed.");
  const bedIds=Array.isArray(raw.bedIds)?[...raw.bedIds]:null;
  return {position,mode,spilling,spillSteps,dumpTotal,dumpedSpaces,bedIds};
}

/** Applies a raise, lower or stop control input to the current tipping-bed state. */
export function tipperCommand(raw,command) {
  const action=choice(command,TIPPER_COMMANDS,"tipping bed command");
  const state=readTipper(raw);
  if(action==="raise") {
    if(state.position>=TIPPER_MAX)throw new Error("The tipping bed is already fully raised.");
    if(state.mode==="raising")throw new Error("The tipping bed is already raising.");
    return {...state,mode:"raising"};
  }
  if(action==="lower") {
    if(state.position<=0)throw new Error("The tipping bed is already lowered.");
    if(state.mode==="lowering")throw new Error("The tipping bed is already lowering.");
    return {...state,mode:"lowering"};
  }
  if(state.mode==="idle")throw new Error("The tipping bed is not moving.");
  return {...state,mode:"idle"};
}

/** Turns left to reach full height (raising) or down (lowering), or 0 when idle. */
export function tipperTurnsLeft(raw) {
  const state=readTipper(raw);
  if(state.mode==="raising")return Math.ceil((TIPPER_MAX-state.position)/TIPPER_RAISE_STEP);
  if(state.mode==="lowering")return Math.ceil(state.position/TIPPER_LOWER_STEP);
  return 0;
}

/**
 * Whether a pedestrian standing at `person` is in an adjacent square beside
 * `side` ("left" or "right") of the truck's bed (the rear two-thirds of the
 * counter), using the same band tolerance as `besideDoor`.
 */
export function besideTipperBed(person,vehicle,side,length=1.5,width=0.5) {
  choice(side,["left","right"],"bed control side");
  const radians=vehicle.rotation*Math.PI/180,dx=person.x-vehicle.x,dy=person.y-vehicle.y;
  const right=dx*Math.cos(radians)+dy*Math.sin(radians),forward=dx*Math.sin(radians)-dy*Math.cos(radians);
  const sign=side==="left"?-1:1,cabJoin=length/2-length*TRUCK_CAB_SHARE;
  return forward>=-length/2-0.125-1e-8&&forward<=cabJoin+0.125+1e-8&&right*sign>=width/2-1e-8&&right*sign<=width/2+0.25+1e-8;
}

/**
 * Selects the loose cargo items that sit inside the tipping bed rather than
 * overflowing into the cab (in item order, up to `bedCapacity` spaces).
 */
export function tipperBedCargo(cargo=[],bedCapacity=Infinity) {
  if(!Number.isFinite(bedCapacity))return [...cargo];
  let used=0;
  const inBed=[];
  for(const row of cargo) {
    if(used+row.spaces<=bedCapacity+1e-9){used+=row.spaces;inBed.push(row);}
  }
  return inBed;
}

/**
 * Advances the tipping bed by one turn (at phase 5 end of turn). `cargo` lists
 * loose cargo items currently inside the vehicle in order, each `{id, spaces}`.
 * `bedCapacity` is the tipping bed's loose-cargo space (30 minus fixed bed
 * weapons), so cab overflow cargo is excluded from tipping-bed dumps.
 * Returns the next persisted record (`null` once back down and idle) and the
 * ids of any loose items that leave the bed this turn.
 */
export function advanceTipperTurn(raw,cargo=[],{bedCapacity=Infinity}={}) {
  const current=readTipper(raw);
  if(current.mode==="idle"&&current.position===0) {
    return {changed:false,next:null,fallen:[],startedSpill:false,emptied:false,reachedTop:false,reachedBottom:false,position:0,mode:"idle"};
  }
  let position=current.position,mode=current.mode;
  let reachedTop=false,reachedBottom=false;
  if(mode==="raising") {
    position=Math.min(TIPPER_MAX,position+TIPPER_RAISE_STEP);
    if(position===TIPPER_MAX){mode="idle";reachedTop=true;}
  } else if(mode==="lowering") {
    position=Math.max(0,position-TIPPER_LOWER_STEP);
    if(position===0){mode="idle";reachedBottom=true;}
  }
  if(position===0&&mode==="idle") {
    return {changed:true,next:null,fallen:[],startedSpill:false,emptied:false,reachedTop:false,reachedBottom,position:0,mode:"idle"};
  }
  let {spilling,spillSteps,dumpTotal,dumpedSpaces,bedIds}=current;
  let startedSpill=false,emptied=false;
  const fallen=[];
  if(position>=TIPPER_SPILL_POSITION) {
    if(!spilling) {
      const inBed=tipperBedCargo(cargo,bedCapacity);
      spilling=true;
      spillSteps=0;
      bedIds=inBed.map(row=>row.id);
      dumpTotal=inBed.reduce((sum,row)=>sum+row.spaces,0);
      dumpedSpaces=0;
      startedSpill=true;
    } else if(spillSteps<TIPPER_SPILL_STEPS) {
      spillSteps+=1;
      const bedCargo=Array.isArray(bedIds)?cargo.filter(row=>bedIds.includes(row.id)):tipperBedCargo(cargo,Math.max(0,bedCapacity-dumpedSpaces));
      if(bedCargo.length) {
        if(spillSteps>=TIPPER_SPILL_STEPS) {
          for(const row of bedCargo){fallen.push(row.id);dumpedSpaces+=row.spaces;}
          emptied=true;
        } else {
          const remaining=bedCargo.reduce((sum,row)=>sum+row.spaces,0);
          const total=Math.max(dumpTotal,dumpedSpaces+remaining);
          dumpTotal=total;
          const target=Math.floor(total*spillSteps/TIPPER_SPILL_STEPS);
          let budget=Math.max(0,target-dumpedSpaces);
          for(const row of bedCargo) {
            if(row.spaces<=budget){fallen.push(row.id);dumpedSpaces+=row.spaces;budget-=row.spaces;}
          }
          if(fallen.length===bedCargo.length)emptied=true;
        }
      }
    }
  }
  const sameIds=JSON.stringify(bedIds)===JSON.stringify(current.bedIds);
  const unchanged=position===current.position&&mode===current.mode&&spilling===current.spilling&&spillSteps===current.spillSteps&&dumpTotal===current.dumpTotal&&dumpedSpaces===current.dumpedSpaces&&sameIds&&!fallen.length;
  return {
    changed:!unchanged,
    next:{position,mode,spilling,spillSteps,dumpTotal,dumpedSpaces,bedIds},
    fallen,startedSpill,emptied,reachedTop,reachedBottom,position,mode
  };
}
