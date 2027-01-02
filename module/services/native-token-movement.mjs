// SPDX-License-Identifier: GPL-3.0-only
import {isSupportedTokenClass} from "./quarter-inch-movement.mjs";

// Point-in-time admission for the default straight API Token update, not a
// transaction, native hook preview, or substitute for the rules movement path.
const unsupported=()=>new Error("This Token's native movement context is unsupported. Ask the GM to review Regions, movement history and Token configuration before moving.");
const constrained=()=>new Error("Foundry cannot preserve this planned endpoint because of a native movement constraint. Shorten the move or ask the GM to review scene bounds and walls.");
const POSITION=["x","y","elevation","width","height","depth","shape","level"];

function verifyInertRegions(token) {
  const scene=token.parent,regions=scene.regions?.contents,Region=globalThis.foundry?.documents?.RegionDocument;
  if(!Array.isArray(regions)||scene.regions.size!==regions.length||!(token.attachments?.regions instanceof Set)||token.attachments.regions.size!==0)throw unsupported();
  for(const region of regions) {
    if(!Region||region.constructor!==Region||region.parent!==scene||region.behaviors?.size!==0)throw unsupported();
    for(const method of ["toObject","includedInLevel","_handleEvent"])if(typeof region[method]!=="function"||region[method]!==Region.prototype[method])throw unsupported();
    const source=region.toObject(true);
    // Check stored IDs as well as prepared document references: a missing
    // attachment target can otherwise prepare as null. Even disabled behaviors
    // and restricted Region geometry remain outside this supported subset.
    if(!Array.isArray(source.behaviors)||source.behaviors.length||source.attachment?.token!==null||region.attachment?.token!==null||source.restriction?.enabled!==false||region.restriction?.enabled!==false||source._shapeConstraints!==null)throw unsupported();
  }
}

export function verifyNativeTokenMovement(token,patch) {
  const object=token.object,Token=globalThis.foundry?.canvas?.placeables?.Token,scene=token.parent;
  if(object&&object.document!==token)throw new Error("Select this vehicle's owned scene token first.");
  if(!globalThis.canvas?.ready||scene!==canvas.scene||!token.rendered||!Token||!isSupportedTokenClass(object?.constructor,Token)||object.document!==token||object.scene!==scene)throw unsupported();
  for(const method of ["createTerrainMovementPath","constrainMovementPath","measureMovementPath","_getMovementCostFunction"])if(typeof object[method]!=="function"||object[method]!==Token.prototype[method])throw unsupported();
  // Private Region checkpoint splitting and continuation history precede the
  // public APIs. Admit only inert Regions; native containment still updates.
  verifyInertRegions(token);
  const source=token.toObject(true),movement=token.movement,action=token.movementAction,config=globalThis.CONFIG?.Token?.movement?.actions?.[action];
  if(!Array.isArray(source._movementHistory)||source._movementHistory.length||token.combatant?.parent?.started||!["completed","stopped"].includes(movement?.state)||!Array.isArray(movement?.pending?.waypoints)||movement.pending.waypoints.length)throw unsupported();
  if(action!=="walk"||!config||config.teleport!==false||config.measure!==true||config.walls!=="move"||config.deriveTerrainDifficulty!==null||typeof config.getCostFunction!=="function")throw unsupported();
  if(!POSITION.slice(0,7).every(key=>Number.isFinite(source[key]))||![source.x,source.y,patch.x,patch.y].every(Number.isInteger)||!Object.values(globalThis.CONST?.TOKEN_SHAPES??{}).includes(source.shape)||source.width<=0||source.height<=0||source.depth<0||typeof source.level!=="string"||!/^[A-Za-z0-9]{16}$/.test(source.level)||!scene.levels?.has(source.level))throw unsupported();
  const origin=Object.fromEntries(POSITION.map(key=>[key,source[key]]));origin.action=action;
  const destination={...origin,x:patch.x,y:patch.y,snapped:false,explicit:false,checkpoint:true};
  let result;
  try {
    const terrain=object.createTerrainMovementPath([{...origin},{...destination}],{preview:false});
    if(!Array.isArray(terrain))throw unsupported();
    result=object.constrainMovementPath(terrain,{preview:false,history:[{...origin,cost:0}],measureOptions:{}});
  }catch(error){throw new Error("Native movement could not be checked. Ask the GM to review the Token and scene before moving.",{cause:error});}
  if(!Array.isArray(result)||result.length!==2||!Array.isArray(result[0])||typeof result[1]!=="boolean")throw unsupported();
  const [path,wasConstrained]=result,end=path.at(-1),start=path[0];
  if(wasConstrained||path.length!==2||!start||!end||[...POSITION,"action"].some(key=>start[key]!==origin[key]||end[key]!==destination[key]))throw constrained();
}
