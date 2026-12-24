// SPDX-License-Identifier: GPL-3.0-only
// Scene-input checkpoint characterization, not collision/hazard rule oracles.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,gatherVehicleMove,prepareVehicleMove,previewMove,clearPreview,phaseKey} from "../module/services/gameplay.mjs";
import {copyMovementData,sameMovementData} from "../module/services/movement-snapshot.mjs";
import {resetGameplay,documents,saved,scene,driver,vehicle,token,roadDrawing,command,owner,gm,RegionDocument} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture() {
  const pilot=driver("Pilot"),otherPilot=driver("Other pilot"),car=vehicle("Car",pilot),other=vehicle("Other",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);car.system.speed=60;
  const source=token(car,150,500,0),obstacle=token(other,900,900,0),second=token(other,1100,1100,0);
  obstacle.name="First counter";second.name="Second counter";canvas.scene=scene;await command("start");saved.participants=[car.uuid];car.system.equipmentHandling=-1;
  const makeZone=x=>roadDrawing({x,y:1000,rotation:0,shape:{width:100,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[],contacts:{}}}}});
  const zone=makeZone(1000),secondZone=makeZone(1200);
  // Terrain Regions (#13) away from the path, so only the read set can refuse.
  const makeRegion=(x,terrain={kind:"debris"})=>{const region=new RegionDocument();region.name=`Region ${x}`;region.documentName="Region";Object.assign(region.source,{name:region.name,shapes:[{type:"rectangle",x,y:2000,width:100,height:100,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:terrain?{"ballistic-asphalt":{terrain}}:{}});scene.regions.push(region);return region;};
  const region=makeRegion(2000),plainRegion=makeRegion(2200,null);
  return {car,other,source,obstacle,second,zone,secondZone,makeZone,region,plainRegion,makeRegion,payload:{tokenUuid:source.uuid,phase:phaseKey(saved),kind:"straight",distance:1}};
}
const snapshot=()=>JSON.stringify({world:worldSnapshot(),tokens:scene.tokens.map(t=>({id:t.id,name:t.name,actor:t.actor?.uuid,type:t.actor?.type,raw:t.toObject()})),drawings:scene.drawings.map(d=>({id:d.id,x:d.x,y:d.y,rotation:d.rotation,shape:d.shape,flags:d.flags}))});
function observe() {
  const writes=[],rolls=[],restore=[];
  for(const d of new Set(documents.values()))if(d.update){const original=d.update;d.update=async function(...args){writes.push({id:d.id,patch:structuredClone(args[0])});return original.apply(this,args);};restore.push(()=>d.update=original);}
  const set=game.settings.set;game.settings.set=async(...args)=>{writes.push({kind:"Setting"});return set(...args);};restore.push(()=>game.settings.set=set);
  const roll=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return roll.apply(this,args);};restore.push(()=>Roll.prototype.evaluate=roll);
  return {writes,rolls,stop:()=>restore.reverse().forEach(fn=>fn())};
}
function injectAfterCapture(f,stage,inject) {
  let calls=0,injected=false;
  if(stage.endsWith("gather-return")) {
    const resolve=fromUuid,original=f.second.toObject;
    globalThis.fromUuid=async function(uuid,...args){if(uuid===f.source.uuid)calls++;return resolve(uuid,...args);};
    f.second.toObject=function(...args){const result=original.apply(this,args);if(!injected&&calls===(stage.startsWith("final")?2:1)){injected=true;queueMicrotask(inject);}return result;};
    return ()=>{globalThis.fromUuid=resolve;f.second.toObject=original;};
  }
  const original=f.source.constructor,schema=original.schema,rotation=schema.getField("rotation"),field=Object.assign(Object.create(Object.getPrototypeOf(rotation)),rotation,{validate(value){const result=rotation.validate(value);if(++calls===(stage.startsWith("final")?2:1))queueMicrotask(inject);return result;}});
  f.source.constructor={schema:{getField:key=>key==="rotation"?field:schema.getField(key)}};return ()=>f.source.constructor=original;
}
const changes=[
  ["obstacle X",f=>f.obstacle.x++],["obstacle Y",f=>f.obstacle.y++],["obstacle angle",f=>f.obstacle.rotation=15],
  ["obstacle width",f=>f.obstacle.width=.75],["obstacle height",f=>f.obstacle.height=1.25],["obstacle name",f=>f.obstacle.name="Renamed counter"],
  ["obstacle addition",f=>token(f.other,1300,1300,0)],["obstacle removal",f=>scene.tokens.splice(scene.tokens.indexOf(f.obstacle),1)],
  ["obstacle order",()=>scene.tokens.reverse()],["obstacle type",f=>f.other.type="driver"],
  ["zone X",f=>f.zone.x++],["zone Y",f=>f.zone.y++],["zone angle",f=>f.zone.rotation=15],
  ["zone width",f=>f.zone.shape.width++],["zone height",f=>f.zone.shape.height++],
  ["zone kind",f=>f.zone.flags["ballistic-asphalt"].hazard.kind="smoke"],
  ["zone expires",f=>f.zone.flags["ballistic-asphalt"].hazard.expiresPhase=0],
  ["zone addition",f=>f.makeZone(1400)],["zone removal",f=>scene.drawings.splice(scene.drawings.indexOf(f.zone),1)],
  ["zone order",()=>scene.drawings.reverse()],
  ["terrain Region shape",f=>f.region.source.shapes[0].x++],["terrain Region kind",f=>f.region.source.flags["ballistic-asphalt"].terrain={kind:"offroad"}],
  ["terrain Region addition",f=>f.makeRegion(2400,{kind:"gravel"})],["terrain Region removal",f=>scene.regions.splice(scene.regions.indexOf(f.region),1)],
  ["terrain flag on a plain Region",f=>f.plainRegion.source.flags={"ballistic-asphalt":{terrain:{kind:"obstacle"}}}],
  // #245: the scene's unmarked-ground setting decides the surface the move uses.
  ["unmarked ground setting",()=>scene.flags={"ballistic-asphalt":{unmarkedGround:"offroad"}}]
];
async function rejectChange([name,change],stage,preview=false) {
  const f=await fixture(),trace=observe();let after,drawn=0;
  const restore=injectAfterCapture(f,stage,()=>{change(f);after=snapshot();});
  if(preview){globalThis.PIXI={Graphics:class{constructor(){drawn++;}}};canvas.controls={addChild(){throw Error("Unexpected graphic");}};}
  try {
    await assert.rejects(preview?previewMove(f.car,f.payload,owner):execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),/Scene movement inputs changed/);
    assert.notEqual(after,undefined,name);assert.equal(snapshot(),after);assert.equal(drawn,0);assert.deepEqual(trace.rolls,[]);assert.equal(trace.writes.length,stage.startsWith("final")?1:0);
    if(stage.startsWith("final"))assert(Object.hasOwn(trace.writes[0].patch,"system.equipmentHandling"));assert.equal(f.source.y,500);assert.equal(f.car.system.turnState.spent,0);
  }finally{restore();clearPreview();trace.stop();}
}
for(const spec of changes)for(const stage of ["early-gather-return","final-gather-return","early-consumer-return","final-consumer-return"])test(`${spec[0]} at ${stage} stops further movement effects`,()=>rejectChange(spec,stage));
for(const name of ["obstacle X","obstacle removal","zone kind","zone addition"])for(const stage of ["early-gather-return","early-consumer-return"])test(`Preview ${name} at ${stage} stops without drawing or writes`,()=>rejectChange(changes.find(s=>s[0]===name),stage,true));

test("scene expected values, planner input and live geometry have no retained data aliases",async()=>{
  const f=await fixture(),{snapshot:input,sceneInputReadSet}=await gatherVehicleMove(f.car,f.payload,gm),expected=copyMovementData(sceneInputReadSet.expected);
  input.obstacles[0].pose.x++;input.zones[0].pose.y++;
  assert(sameMovementData(sceneInputReadSet.expected,expected));assert.equal(f.obstacle.x,900);assert.equal(f.zone.y,1000);
  f.obstacle.x++;f.zone.y++;assert(sameMovementData(sceneInputReadSet.expected,expected));
});
for(const stage of ["before capture","handling refresh"])test(`scene changes ${stage} enter the fresh final plan`,async()=>{
  const f=await fixture(),resolve=fromUuid,update=f.car.update;let changed=false;
  const change=()=>{f.obstacle.x++;f.zone.x++;changed=true;};
  if(stage==="before capture")globalThis.fromUuid=async uuid=>{if(uuid===f.source.uuid&&!changed)change();return resolve(uuid);};
  else f.car.update=async function(patch,...args){const result=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling"))change();return result;};
  try{await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert(changed);assert.equal(f.source.y,400);assert.equal(f.car.system.turnState.spent,1);}
  finally{globalThis.fromUuid=resolve;f.car.update=update;}
});
for(const [name,change]of [
  ["unrelated Actor note",f=>f.other.system.notes="Changed"],
  ["obstacle destroyed flag",f=>f.other.system.destroyed=true],
  ["same obstacle contribution",f=>f.obstacle.x=900],
  ["hazard processing bookkeeping",f=>Object.assign(f.zone.flags["ballistic-asphalt"].hazard,{checked:[f.car.uuid],contacts:{[f.car.uuid]:{kind:"oil",stamp:0}}})],
  ["nonhazard drawing",()=>roadDrawing({x:1,y:2,shape:{width:10,height:10},flags:{}})],
  ["excluded on-foot counter",()=>token(driver("Foot counter"),300,300,0)]
])test(`unchanged normalized scene inputs accept ${name}`,async()=>{
  const f=await fixture(),restore=injectAfterCapture(f,"early-gather-return",()=>change(f)),trace=observe();
  try{await prepareVehicleMove(f.car,f.payload,gm);assert.deepEqual(trace.writes,[]);assert.deepEqual(trace.rolls,[]);}
  finally{restore();trace.stop();}
});
