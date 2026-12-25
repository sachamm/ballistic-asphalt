// SPDX-License-Identifier: GPL-3.0-only
import {planVehicleMove,MovePlanRejection} from "../../module/rules/move-plan.mjs";


export const warmups=20;
export const samples=200;
const pose=({x,y,rotation})=>({x,y,rotation});

// Audience is supplied by this lab, never taken from the action payload.
// No private inputs. Only the entitled actor gets a prospective route.
export function publicMovement({snapshot,payload},operation,audience){
  if(!["legality","preview"].includes(operation))throw new Error("Unknown operation");
  if(audience!=="gm"&&audience!=="owner")return {available:false};
  let plan;
  try {
    plan=planVehicleMove(snapshot,payload);
  } catch(error){
    if(error instanceof MovePlanRejection)return {available:false,reason:error.code};
    throw error;
  }
  const result={available:true,spent:plan.spent,difficulty:plan.difficulty};
  if(operation==="preview"){
    result.destination=pose(plan.preview);
    result.path=plan.path.map(pose);
  }
  return result;
}

function freeze(value){
  if(value&&typeof value==="object"){
    for(const entry of Object.values(value))freeze(entry);
    Object.freeze(value);
  }
  return value;
}
export function measure({fixture,mode,operation,audience,expected}){
  freeze(fixture);
  const reference=JSON.stringify(expected);
  if(!["cold","warm"].includes(mode))throw new Error("Unknown input mode");
  if(JSON.stringify(publicMovement(fixture,operation,"observer"))!==JSON.stringify({available:false}))throw new Error("Observer accepted");
  const samplesMilliseconds=[];
  for(let i=-warmups;i<samples;i++){
    // No application cache. Exclude cloning and output comparison in both modes.
    const input=mode==="cold"?structuredClone(fixture):fixture;
    const start=performance.now();
    const projection=publicMovement(input,operation,audience);
    const elapsed=performance.now()-start;
    if(JSON.stringify(projection)!==reference)throw new Error("Projection changed");
    if(i>=0)samplesMilliseconds.push(elapsed);
  }
  return {operation,audience,mode,samplesMilliseconds};
}
