// SPDX-License-Identifier: GPL-3.0-only
// Issue #186: time a linked volley's attack command (its preparation, every
// re-check before each shot's dice and the commit) on the Node test fixture,
// for volleys of 2, 6, 12 and 24 linked guns among several participants.
// Run: node scripts/benchmark-volley.mjs [runs per size, default 15]
import {performance} from "node:perf_hooks";
import {driver,vehicle,token,gun,command,resetGameplay,scene} from "../tests/support/gameplay-fixture.mjs";

const runs=process.argv[2]===undefined?15:Number(process.argv[2]);
if(!Number.isSafeInteger(runs)||runs<1)throw new RangeError("Runs per size must be a positive integer.");
const median=sorted=>sorted.length%2?sorted[(sorted.length-1)/2]:(sorted[sorted.length/2-1]+sorted[sorted.length/2])/2;
async function volley(guns,others) {
  resetGameplay();
  const pilot=driver("Bench gunner"),car=vehicle("Bench car",pilot),targetPilot=driver("Bench target pilot"),target=vehicle("Bench target",targetPilot);
  pilot.system.onFoot=false;pilot.system.seatedVehicle=car.uuid;game.actors.push(pilot,car,targetPilot,target);
  const weapons=[];
  // Weightless, spaceless guns, so a 24-gun link passes the design check.
  for(let i=0;i<guns;i++){await gun(car);const weapon=car.items.at(-1);Object.assign(weapon.system,{spaces:0,weight:0,cost:0,ammoWeight:0});weapons.push(weapon);}
  await command("preset",car,{preset:"weaponLink"});const link=car.items.at(-1);await command("configureLink",car,{itemId:link.id,members:weapons.map(weapon=>weapon.id)});
  // Other participants, off the firing line.
  for(let i=0;i<others;i++){const person=driver(`Bench pilot ${i}`),other=vehicle(`Bench vehicle ${i}`,person);game.actors.push(person,other);token(other,300+i*60,200,90);}
  await command("build",car);
  const source=token(car,0,400,0),aim=token(target,0,0,180);canvas.scene=scene;await command("start");
  return {car,payload:{itemId:link.id,tokenUuid:source.uuid,targetUuid:aim.uuid,person:pilot.id,side:"front",modifier:10}};
}
const rows=[];
for(const [guns,others] of [[2,2],[6,4],[12,6],[24,8]]) {
  const samples=[];
  for(let run=0;run<runs;run++){const {car,payload}=await volley(guns,others);const start=performance.now();await command("attack",car,payload);samples.push(performance.now()-start);}
  samples.sort((a,b)=>a-b);
  rows.push({guns,vehicles:others+2,medianMs:Number(median(samples).toFixed(2)),minMs:Number(samples[0].toFixed(2)),maxMs:Number(samples.at(-1).toFixed(2))});
}
console.log(JSON.stringify({node:process.version,runs,rows},null,2));
