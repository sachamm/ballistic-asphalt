// SPDX-License-Identifier: GPL-3.0-only
// Lift-body drag racer (funny car) and rail dragster rules (issue #28; Compendium, second edition, 1990, pp. 54, 75;
// Dueltrack 1986 p. 23). Pure deterministic rules with no Foundry globals.
import {choice,finite,nonnegative} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {isMiniTrailer} from "./car-trailers.mjs";

// Whether the designer offers the lift-body drag racer and rail dragster bodies.
export const DRAG_RACERS_OFFERED=true;

const rows=table=>Object.freeze(Object.fromEntries(Object.entries(table).map(([key,row])=>[key,Object.freeze(row)])));

// Compendium 1990 p. 75: [price $, weight lb, max load lb, spaces, cargo spaces, armor $/pt, armor lb/pt].
export const DRAG_BODIES=rows({
  funnyCar:[6600,700,4500,20,0,26,13],
  dragster:[6200,600,4000,16,0,20,8]
});
// Fixed racing suspension handling class, additional seats beyond driver (0), and wheelguard eligibility.
export const DRAG_BODY_SPECS=Object.freeze({
  funnyCar:Object.freeze({handling:5,others:0,wheelguards:true}),
  dragster:Object.freeze({handling:5,others:0,wheelguards:false})
});
// Original neutral display names.
export const DRAG_BODY_NAMES=Object.freeze({
  funnyCar:"lift-body drag racer",
  dragster:"rail dragster"
});

// Rail dragster counter length in feet (1.5 in x 0.5 in at 15 ft/in; Compendium 1990 p. 75).
export const DRAGSTER_LENGTH=22.5;
// Maximum spaces of weaponry in a rail dragster's front arc (Compendium 1990 p. 75).
export const DRAGSTER_FRONT_WEAPON_SPACES=2;
// High power-to-weight acceleration step for both drag-racing bodies (Compendium 1990 p. 75).
export const DRAG_ACCELERATION=20;
// Repair roll bonus from the lift-off hinged body shell (Compendium 1990 p. 75).
export const FUNNY_CAR_REPAIR_BONUS=1;
// Time to raise or lower the hinged body shell: 5 full seconds (25 phases in Classic, 50 in Deluxe; Compendium 1990 p. 75).
export const SHELL_PHASES=25;
export const shellPhases=({ruleset=CLASSIC_RULESET}={})=>5*phasesPerTurn(ruleset);
export const SHELL_STATES=Object.freeze(["closed","raising","open","lowering"]);
// Facings that have no armor while the hinged body shell is raised or in motion (Compendium 1990 p. 75).
export const SHELL_EXPOSED_FACINGS=Object.freeze(["front","left","right"]);
export const ENGINE_POSITIONS=Object.freeze(["rear","front"]);

export const FRONT_SLICK_REFUSAL="A lift-body drag racer or rail dragster can mount racing slicks on the rear wheels only.";
export const DRAGSTER_FRONT_WEAPON_REFUSAL=`A rail dragster can mount at most ${DRAGSTER_FRONT_WEAPON_SPACES} spaces of weaponry in its front arc.`;
export const DRAG_BOOTLEGGER_REFUSAL="A lift-body drag racer or rail dragster cannot perform a bootlegger reversal.";

export const isFunnyCar=body=>body==="funnyCar";
export const isDragster=body=>body==="dragster";
export const isDragRacer=body=>isFunnyCar(body)||isDragster(body);

// A drag-racing body as a row of the designer's body table (matches busBodyRow / truckCabRow).
export function dragBodyRow(body) {
  return [...DRAG_BODIES[choice(body,Object.keys(DRAG_BODIES),"drag racing body")]];
}

// Whether wheel `index` uses half-weight small (cycle/trike) tire weights.
// Compendium 1990 p. 75: rail dragsters use motorcycle tires in front (indices 0, 1) and car tires in back (2, 3).
export function isSmallWheel(body,index=0) {
  const name=String(body??"");
  return name.startsWith("cycle")||name.startsWith("trike")||isMiniTrailer(name)||(isDragster(name)&&index<2);
}

// Compendium 1990 p. 75: if engine power factors exceed twice the loaded vehicle weight in pounds,
// base acceleration is 20 mph/turn for a lift-body drag racer or rail dragster.
export function dragRacerAcceleration(body,power,weight,baseAcceleration) {
  if(!isDragRacer(body))return baseAcceleration;
  nonnegative(power,"Power factors");
  finite(weight,"Weight",{min:Number.EPSILON});
  nonnegative(baseAcceleration,"Base acceleration");
  return power>2*weight?DRAG_ACCELERATION:baseAcceleration;
}

// Compendium 1990 p. 75 maneuver limits (unmodified difficulty).
// - Rail dragster: at >= 20 mph, max unmodified D1; at < 20 mph, max unmodified D3; never bootlegger.
// - Lift-body drag racer: at >= 20 mph, max unmodified D3; at < 20 mph, any maneuver except bootlegger.
export function dragManeuverLimit(body,speed) {
  if(!isDragRacer(body))return null;
  const magnitude=Math.abs(finite(speed,"Speed"));
  if(isDragster(body))return Object.freeze({maxDifficulty:magnitude>=20?1:3,noBootlegger:true});
  return Object.freeze({maxDifficulty:magnitude>=20?3:Infinity,noBootlegger:true});
}

// Returns "" when allowed, or a refusal message when the body's maneuver limit blocks this maneuver.
export function dragManeuverRefusal(body,speed,{kind="straight",baseDifficulty=0}={}) {
  if(kind==="straight")return "";
  const limit=dragManeuverLimit(body,speed);
  if(!limit)return "";
  finite(baseDifficulty,"Unmodified difficulty",{min:0,integer:true});
  if(kind==="bootlegger"&&limit.noBootlegger)return DRAG_BOOTLEGGER_REFUSAL;
  if(baseDifficulty>limit.maxDifficulty) {
    const name=DRAG_BODY_NAMES[body];
    const band=Math.abs(speed)>=20?"At 20 mph or faster":"Below 20 mph";
    return `${band}, a ${name} cannot attempt a maneuver with an unmodified difficulty above D${limit.maxDifficulty} (this maneuver is D${baseDifficulty}).`;
  }
  return "";
}

// Engine placement on a rail dragster: rear (default) or front.
// Rear engine -> turret sits ahead of driver, blocked from firing into rear arc.
// Front engine -> turret sits behind driver, blocked from firing into front arc.
export const dragsterEnginePosition=design=>design?.enginePosition==="front"?"front":"rear";
export const dragsterTurretBlockedEnd=design=>dragsterEnginePosition(design)==="front"?"front":"rear";
export function dragsterTurretBlockedMessage(design) {
  return dragsterEnginePosition(design)==="front"
    ?"With a front engine, the rail dragster's turret sits behind the driver and cannot fire into the front arc."
    :"With a rear engine, the rail dragster's turret sits ahead of the driver and cannot fire into the rear arc.";
}

// Hinged lift-off body shell state stored on vehicle.system.doors.shell.
export function shellState(doors) {
  const value=doors?.shell;
  return SHELL_STATES.includes(value)?value:"closed";
}
export const shellOpen=doors=>shellState(doors)==="open";
// Raising, open, or lowering all expose front and side armor (Compendium 1990 p. 75).
export const shellExposed=doors=>shellState(doors)!=="closed";
export const shellArmorExposed=(body,doors,facing)=>isFunnyCar(body)&&shellExposed(doors)&&SHELL_EXPOSED_FACINGS.includes(facing);

// +1 to mechanic repair rolls on a lift-body drag racer (Compendium 1990 p. 75).
export const funnyCarRepairBonus=body=>isFunnyCar(body)?FUNNY_CAR_REPAIR_BONUS:0;
