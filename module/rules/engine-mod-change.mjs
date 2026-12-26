// SPDX-License-Identifier: GPL-3.0-only
// Changing one modification of an installed combustion engine (issue #28; Compendium 1990 pp. 52-53, in our words).
// The page prices each modification against the engine and gives a job for the carburetors only: fitting either is a
// Medium job, and going from the single carburetor to the multi-barrel one is an Easy job. Pure: no record is read.
import {choice} from "./validation.mjs";
import {ENGINE_MODS,ENGINE_MOD_NAMES,gasEngine,isGasEngine} from "./gasoline.mjs";

export const ENGINE_MOD_CHANGE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:52});
// The carburetors replace each other: fitting one takes the other out in the same job.
const CARBURETORS=["carburetor","multibarrel"];
const round=value=>Math.round(value*100)/100;

// The plan for fitting (`fit` true) or taking off one modification. `mods` are the engine's now; `original` the
// modifications of the engine the vehicle was built with, or null when that engine was another one.
// Returns the new list, the price, the retrofit charge and the job.
export function engineModChange({engine,mods=[],mod,fit=true,original=null}) {
  if(!isGasEngine(engine))throw new Error("Only a combustion engine takes engine modifications.");
  choice(mod,Object.keys(ENGINE_MODS),"engine modification");
  const now=[...mods],name=ENGINE_MOD_NAMES[mod];
  if(fit&&now.includes(mod))throw new Error(`${name} is already fitted.`);
  if(!fit&&!now.includes(mod))throw new Error(`${name} is not fitted.`);
  // Fitting one carburetor takes out the other.
  const replaced=fit&&CARBURETORS.includes(mod)?now.find(other=>other!==mod&&CARBURETORS.includes(other))??null:null;
  const next=(fit?[...now.filter(other=>other!==replaced),mod]:now.filter(other=>other!==mod)).sort();
  const before=gasEngine(engine,now),after=gasEngine(engine,next);
  if(after.errors.length)throw new Error(after.errors.join(" "));
  // The engine with the new list costs this much more. A cheaper engine gives nothing back.
  const base=Math.max(0,round(after.cost-before.cost));
  const same=Array.isArray(original)&&[...original].sort().join()===next.join();
  const surcharge=same?0:round(base*0.1);
  // The page's jobs for the carburetors; any other change is engine work, as hard as fitting the engine.
  const difficulty=fit&&mod==="multibarrel"&&replaced==="carburetor"?"easy":CARBURETORS.includes(mod)?"medium":"hard";
  return {engine,mod,fit,replaced,mods:next,base,surcharge,total:round(base+surcharge),difficulty,
    label:`${fit?"fit":"take off"} ${name.toLowerCase()}${replaced?` in place of the ${ENGINE_MOD_NAMES[replaced].toLowerCase()}`:""}`};
}
