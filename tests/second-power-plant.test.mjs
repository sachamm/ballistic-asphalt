// SPDX-License-Identifier: GPL-3.0-only
// A second power plant (Deluxe, 1985, p. 30; issue #27). The rule was read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,resetGameplay,driver,vehicle,token,command,phases,scene} from "./support/gameplay-fixture.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction,performance} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {aimingBonus,beamPowerWorking,electricWorking,plantDependentLosses} from "../module/rules/equipment.mjs";
import {electronicsDrain,electronicsPower} from "../module/rules/laser-reserve.mjs";
import {cellsRefusal} from "../module/rules/plant-boosters.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
import {plantPurchaseRequest} from "../module/services/purchases.mjs";
import {backupCharge,planPlantSwitch,plantGroups,plantServiceRefusal} from "../module/rules/second-plant.mjs";
import {secondPlantPanel} from "../module/services/second-plant.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {interiorComponents} from "../module/rules/grenade-interior.mjs";
beforeEach(resetGameplay);

const part=(key,extra={})=>({id:key,type:"component",system:{...structuredClone(PRESETS[key].system),...extra}});
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("deluxe-1985")||get(scope,key);};
async function twin({second="secondPlantCar1",body="van",plant="car3"}={}) {
  const d=driver("Driver"),car=vehicle("Twin",d);game.actors.push(d,car);allow();
  Object.assign(car.system.design,{body,plant});
  for(const face of Object.keys(car.system.armor))Object.assign(car.system.armor[face],{value:0,max:0});
  await command("preset",car,{preset:second});await command("build",car);
  const own=()=>car.items.find(item=>["plant","reservePlant"].includes(item.system.kind)&&!item.system.plantType),other=()=>car.items.find(item=>item.system.plantType);
  return {d,car,own,other};
}

test("each type keeps its table numbers, and the cargo area adds $500, 200 lb and 4 spaces",()=>{
  for(const type of Object.keys(PLANTS)) {
    const [cost,weight,spaces,dp]=PLANTS[type],name=type[0].toUpperCase()+type.slice(1),beside=PRESETS["secondPlant"+name],cargo=PRESETS["cargoPlant"+name];
    assert.deepEqual([beside.system.cost,beside.system.weight,beside.system.spaces,beside.system.durability.max],[cost,weight,spaces,dp]);
    assert.deepEqual(beside.flags["ballistic-asphalt"].source,{publication:"deluxe-1985",page:30});
    if(type.startsWith("cycle"))assert.equal(cargo,undefined,"no trike has a cargo area");
    else assert.deepEqual([cargo.system.cost,cargo.system.weight,cargo.system.spaces,cargo.system.location],[cost+500,weight+200,spaces+4,"cargoPlant"]);
  }
});
test("a design pays for both plants, and one in the cargo area takes cargo space",()=>{
  const base={body:"pickup",plant:"car3"},plain=construction(base);
  const beside=construction({...base,items:[part("secondPlantCar1")]}),cargo=construction({...base,items:[part("cargoPlantCar1")]});
  const change=stats=>[stats.cost-plain.cost,stats.weight-plain.weight,stats.usedSpaces-plain.usedSpaces,stats.cargoUsed-plain.cargoUsed];
  assert.deepEqual([change(beside),change(cargo)],[[500,500,3,0],[1000,700,0,7]]);
  assert.equal(beside.power,plain.power,"power factors are never added together");
});
test("with the second plant running a design is still judged by its own plant's power",()=>{
  const errors=(plant,secondPlantRunning)=>construction({body:"van",chassis:"extraHeavy",suspension:"heavy",plant,secondPlantRunning,items:[part("secondPlantCar5"),{type:"component",system:{kind:"accessory",location:"cargo",weight:2400,cost:0,spaces:0,durability:{value:1,max:1}}}]}).errors.join(" ");
  assert.match(errors("car1",""),/Insufficient power/);
  assert.match(errors("car1","car5"),/Insufficient power/,"the larger plant does not hide it");
  assert.doesNotMatch(errors("car5","car1"),/Insufficient power/,"and the smaller one is no fault of the design");
});
test("what a second plant does not go with",()=>{
  const errors=(design,...items)=>construction({body:"van",plant:"car3",...design,items}).errors.join(" ");
  assert.match(errors({},part("secondPlantCar1"),part("secondPlantCar2")),/one second power plant/);
  assert.match(errors({body:"cycleHeavy",plant:"cycle3"},part("secondPlantCycle1")),/fits only a car/);
  assert.match(errors({body:"trikeHeavy",plant:"cycle3"},part("secondPlantCar1")),/does not match/);
  assert.doesNotMatch(errors({body:"trikeHeavy",plant:"cycle3"},part("secondPlantCycle1")),/second power plant/i);
  assert.match(errors({body:"midsize"},part("cargoPlantCar1")),/no cargo area/);
  assert.match(errors({extraCells:true},part("secondPlantCar1")),/extra power cells/);
});
test("a shot reaches a cargo-area plant with the cargo and the other with the vehicle's own",()=>{
  const own={id:"own",type:"component",system:{kind:"plant",location:"frontPlant"}},ids=groups=>Object.values(groups).map(list=>list.map(item=>item.id));
  assert.deepEqual(ids(plantGroups([own,part("secondPlantCar1")])),[["own","secondPlantCar1"],[],[]]);
  assert.deepEqual(ids(plantGroups([own,part("cargoPlantCar1")])),[["own"],[],["cargoPlantCar1"]]);
});

test("changing over uses the other plant's charge, damage points and power factors; the design stays the same",async()=>{
  const {car,own,other}=await twin(),before=designFor(car);
  assert.equal(before.valid,true,before.errors.join(" "));
  car.system.power.value=20;
  await command("switchPlant",car,{});
  assert.deepEqual([own().system.kind,own().system.power,other().system.kind,car.system.power],["reservePlant",{value:20,max:250},"plant",{value:150,max:150}]);
  const after=designFor(car),small=performance(PLANTS.car1[4],after.weight);
  assert.deepEqual([after.cost,after.weight,after.usedSpaces,car.system.design.plant],[before.cost,before.weight,before.usedSpaces,"car3"]);
  assert.deepEqual([car.system.acceleration,car.system.topSpeed],[small.acceleration,small.topSpeed]);
  // A recalculation leaves the running plant as it is.
  await command("build",car);
  assert.deepEqual([car.system.power,other().system.durability,own().system.durability],[{value:150,max:150},{value:5,max:5},{value:10,max:10}]);
  await command("switchPlant",car,{});
  assert.deepEqual([own().system.kind,other().system.kind,car.system.power,car.system.acceleration],["plant","reservePlant",{value:20,max:250},before.acceleration]);
});
test("the backup runs when the vehicle's plant is destroyed, and a destroyed one does not",async()=>{
  const {car,own,other}=await twin();
  own().system.durability.value=0;
  assert.deepEqual(plantDependentLosses([...car.items.contents,{id:"x",type:"component",system:{requiresPlant:true,location:"equipment",durability:{value:1}}}]),[],"what needs a plant still has one");
  await command("switchPlant",car,{});
  assert.equal(other().system.kind,"plant");
  // It does not go back to a destroyed one in an encounter. In the garage it can, so that the wreck can be replaced.
  assert.match(secondPlantPanel(car,{active:true}).refusal,/destroyed/);
  assert.equal(secondPlantPanel(car).refusal,"");
  await command("switchPlant",car,{});
  assert.deepEqual([own().system.kind,plantServiceRefusal(car.items.contents)],["plant",""]);
  other().system.durability.value=0;
  assert.throws(()=>planPlantSwitch(car.system,car.items.contents,{service:true}),/destroyed/,"the second one never");
});
test("during an encounter the change is a firing action",async()=>{
  const {d,car,other}=await twin();
  token(car,400,800,0);canvas.scene=scene;await command("start");
  const report=String(await command("switchPlant",car,{person:d.id}));
  assert.match(report,/firing action/);
  assert.deepEqual([other().system.kind,Boolean(d.system.lastFired)],["plant",true]);
  await assert.rejects(command("switchPlant",car,{person:d.id}),/already acted/);
  await assert.rejects(command("feedElectronics",car,{on:true}),/between encounters/);
});
test("the idle plant can feed the electronics, and never the wheels",async()=>{
  const {car,own,other}=await twin();
  assert.equal(electronicsPower(car.system,car.items.contents),250);
  await command("feedElectronics",car,{on:true});
  assert.equal(electronicsPower(car.system,car.items.contents),400);
  const plan=electronicsDrain(car.system,car.items.contents,3,5);
  assert.deepEqual([plan.updates,plan.fields],[[{_id:other().id,system:{power:{value:147}}}],{"system.power.value":245}]);
  assert.equal(secondPlantPanel(car).feeding,true);
  await assert.rejects(command("service",car,{operation:"rechargeReserve",target:other().id}),/./,"it is not charged as a battery");
  other().system.durability.value=0;
  assert.equal(electronicsPower(car.system,car.items.contents),250,"a destroyed one feeds nothing");
  other().system.durability.value=1;own().system.durability.value=0;
  assert.equal(electronicsPower(car.system,car.items.contents),150,"it goes on when the running one is destroyed");
  // After changing over the vehicle's own plant is the one that feeds.
  own().system.durability.value=10;car.system.power.value=60;
  await command("switchPlant",car,{});
  assert.equal(electronicsPower(car.system,car.items.contents),150+60);
});
test("with the running plant destroyed, the electronics work only on an idle one that feeds them",async()=>{
  const {car,own,other}=await twin(),items=()=>car.items.contents,computer={id:"c",type:"component",system:{kind:"aimingComputer",requiresPlant:true,location:"equipment",capacity:1,aimingPosition:"driver",durability:{value:1}}};
  const bonus=()=>aimingBonus({items:[...items(),computer],crew:[{actorId:"d",role:"driver"}],personId:"d",weapon:{id:"w",system:{kind:"gun"}}}),works=()=>[electricWorking(items()),beamPowerWorking(items()),bonus()];
  assert.deepEqual(works(),[true,true,1]);
  car.system.power.value=90;own().system.durability.value=0;
  assert.deepEqual(works(),[false,false,0]);
  other().system.feedsElectronics=true;
  assert.deepEqual(works(),[true,true,1]);
  // The wreck's own charge is out of reach.
  assert.deepEqual(electronicsDrain(car.system,items(),3).updates,[{_id:other().id,system:{power:{value:147}}}]);
  assert.throws(()=>electronicsDrain(car.system,items(),151),/Insufficient/);
  assert.throws(()=>electronicsDrain(car.system,items(),0,1),/Insufficient/,"it never drives the wheels");
  // Both drown out together.
  own().system.durability.value=10;own().system.drowned={wet:true,stamp:"s"};
  assert.deepEqual([electricWorking(items()),electronicsPower(car.system,items()),backupCharge(items())],[false,90,0]);
});
test("a vehicle that can still change over counts as able to move and fire in the fight record",async()=>{
  const {car,own,other}=await twin(),works=()=>saved.fight.now.vehicles.find(entry=>entry.key===car.uuid).working;
  await command("preset",car,{preset:"laser"});
  token(car,400,800,0);canvas.scene=scene;await command("start");await phases(1);
  assert.equal(works(),true);
  own().system.durability.value=0;await phases(1);
  assert.equal(works(),true);
  other().system.power.value=0;await phases(1);
  assert.equal(works(),false);
});
test("either plant is taken out only while the vehicle's own is running",async()=>{
  const {d,car,own,other}=await twin();
  await command("switchPlant",car,{});
  for(const item of [own(),other()])await assert.rejects(command("service",car,{operation:"salvage",target:item.id,person:d.id,tools:"garage",tire:0}),/Switch back/);
  assert.throws(()=>plantPurchaseRequest(car,{}),/Switch back/);
  d.system.mechanic=3;
  const blocked=()=>serviceBlocker({vehicle:car,user:game.user,active:false,operation:"salvage",target:own().id,tire:0,tools:"garage",items:car.items.contents,system:car.system,mechanic:d,designFor:()=>designFor(car),publications:new Set()});
  assert.match(blocked().reason,/Switch back/);
  await command("switchPlant",car,{});
  assert.doesNotMatch(blocked()?.reason??"",/Switch back/);
  assert.match(cellsRefusal(car.system,car.items.contents),/second power plant/);
});
test("neither plant can be the largest with a heavy-duty transmission",()=>{
  const errors=(plant,second)=>construction({body:"van",chassis:"extraHeavy",suspension:"heavy",wheels:6,plant,items:[part(second),part("heavyTransmission")]}).errors.join(" ");
  assert.doesNotMatch(errors("car3","secondPlantCar5"),/transmission/);
  assert.match(errors("car3","secondPlantCar6"),/transmission cannot be used with the largest/);
  assert.match(errors("car6","secondPlantCar3"),/transmission cannot be used with the largest/);
});
test("a blast inside the vehicle reaches both plants, whichever runs",async()=>{
  for(const second of ["secondPlantCar1","cargoPlantCar1"]) {
    resetGameplay();
    const {car,own,other}=await twin({second}),reached=()=>interiorComponents(car.items.contents);
    for(const turn of ["own","second"]) {
      if(turn==="second")await command("switchPlant",car);
      assert.deepEqual([own(),other()].map(item=>reached().includes(item)),[true,true],`${second}, ${turn} running`);
    }
  }
});
test("a plant-shorting rocket empties the plant it damages, running or idle, and not the other",async()=>{
  // The fixture's hit always finds the vehicle's own plant.
  for(const ownRuns of [true,false]) {
    resetGameplay();
    const {car,own,other}=await twin();
    if(!ownRuns)await command("switchPlant",car,{});
    const idle=ownRuns?other():own(),before=[car.system.power.value,idle.system.power.value];
    assert.ok(before.every(units=>units>0));
    await command("start");
    const report=String(await command("damage",car,{side:"front",amount:1,plantShort:true,weapon:true}));
    assert.match(report,ownRuns?/; the power plant is shorted/:/; the idle power plant is shorted/);
    assert.equal(own().system.durability.value,own().system.durability.max-1);
    assert.deepEqual([car.system.power.value,idle.system.power.value],ownRuns?[0,before[1]]:[before[0],0]);
  }
});
test("a plant-shorting rocket's queued hit empties the plant it damages in the same way",async()=>{
  // Every shot hits, the rocket's 1d6-1 comes to 2, and a die of fewer than three sides shows its highest face.
  const Dice=class{constructor(formula){this.formula=formula;}async evaluate(){
    const sides=Number(/^1d(\d+)$/.exec(this.formula)?.[1]??3);
    this.total=this.formula==="2d6"?12:this.formula==="1d6-1"?2:/^\d+$/.test(this.formula)?Number(this.formula):Math.min(3,sides);
    this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;
  }};
  for(const ownRuns of [true,false]) {
    resetGameplay();
    const {car,own,other}=await twin(),gunner=driver("Gunner"),shooter=vehicle("Shooter",gunner);
    if(!ownRuns)await command("switchPlant",car,{});
    game.actors.push(gunner,shooter);canvas.scene=scene;
    await shooter.createEmbeddedDocuments("Item",[structuredClone(PRESETS.plantShortRocket)]);
    const rocket=shooter.items.at(-1),source=token(shooter,400,1200,0),target=token(car,400,800,180);
    await command("start");
    const idle=ownRuns?other():own(),before=[car.system.power.value,idle.system.power.value];
    globalThis.Roll=Dice;
    await command("attack",shooter,{itemId:rocket.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:gunner.id,side:"front",modifier:5});
    assert.deepEqual([car.system.power.value,idle.system.power.value],before,"nothing until the damage is resolved");
    assert.match(String(await phases(1)),ownRuns?/; the power plant is shorted/:/; the idle power plant is shorted/);
    assert.equal(own().system.durability.value,own().system.durability.max-2);
    assert.deepEqual([car.system.power.value,idle.system.power.value],ownRuns?[0,before[1]]:[before[0],0]);
    assert.equal(saved.pending.length,0);
  }
});
