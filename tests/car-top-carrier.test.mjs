// SPDX-License-Identifier: GPL-3.0-only
// Car-top carrier (Compendium 1990, p. 88; issue #27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,saved,scene,gun} from "./support/gameplay-fixture.mjs";
import {construction,BODIES} from "../module/rules/construction.mjs";
import {attackModifiers} from "../module/rules/combat.mjs";
import {insideCargo} from "../module/rules/cargo-racks.mjs";
import {interiorComponents} from "../module/rules/grenade-interior.mjs";
import {CARRIER_SOURCE,CARRIER_KIND,CARRIER_SIZES,CARRIER_FACES,CARRIER_BODIES,bodyCarrierCapacity,carrierConstruction,carrierTopSpeed,carrierErrors,carrierLoadRefusal,carrierAimRefusal,carrierDamage,carrierPanel,carrierSpacesUsed,inCarrier,fittedCarrier} from "../module/rules/car-top-carrier.mjs";
beforeEach(resetGameplay);

const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};
const points=(front=0,rear=0,left=0,right=0,top=0)=>Object.fromEntries(Object.entries({front,rear,left,right,top}).map(([face,max])=>[face,{value:max,max}]));
const carrier=(capacity=4,armor=points(),extra={})=>({id:"carrier",name:"Carrier",type:"component",system:{kind:CARRIER_KIND,location:"equipment",capacity,carrierArmor:armor,quantity:1,weight:0,cost:0,spaces:0,durability:{value:1,max:1},...extra}});
const crate=(id,spaces,extra={})=>({id,name:`Crate ${id}`,type:"component",system:{kind:"carriedGear",location:"cargo",spaces,weight:100,cost:10,quantity:1,durability:{value:2,max:2},...extra}});
const car=(items,extra={})=>construction({body:"midsize",chassis:"heavy",suspension:"heavy",plant:"car5",tire:"resistant",armor:{front:5},crew:1,items,...extra});
const check=(items,body="midsize",options={})=>carrierErrors(items,{body,spaces:BODIES[body][3],...options});

test("the page's numbers: three sizes, their armor prices, five armored sides, cars only",()=>{
  assert.deepEqual(CARRIER_SOURCE,{publication:"compendium-2e-1990",page:88});
  assert.deepEqual(CARRIER_SIZES,{2:{cost:100,weight:50,armorCost:5,armorWeight:2},4:{cost:200,weight:100,armorCost:7,armorWeight:3},6:{cost:400,weight:150,armorCost:11,armorWeight:6}});
  assert.deepEqual([...CARRIER_FACES],["front","rear","left","right","top"]);
  assert.deepEqual([...CARRIER_BODIES],["subcompact","compact","midsize","sedan","luxury","wagon","pickup","camper","van"]);
  assert.equal(attackModifiers({range:4,target:"carrier"}).location,0);
});

test("a carrier holds no more than a third of the body's spaces",()=>{
  const largest=Object.fromEntries(CARRIER_BODIES.map(body=>[body,bodyCarrierCapacity(body,BODIES[body][3])]));
  // 7, 10, 13, 16, 19, 14, 13, 17 and 24 spaces.
  assert.deepEqual(largest,{subcompact:2,compact:2,midsize:4,sedan:4,luxury:6,wagon:4,pickup:4,camper:4,van:6});
  for(const body of ["cycleHeavy","trikeHeavy","formulaOne"])assert.equal(bodyCarrierCapacity(body,BODIES[body][3]),0);
  assert.deepEqual(check([carrier(6)],"midsize"),["A car-top carrier holds no more than a third of the body's spaces."]);
  assert.deepEqual(check([carrier(4)],"trikeHeavy"),["Only a car carries a car-top carrier."]);
  assert.deepEqual(check([carrier(3)],"midsize"),["A car-top carrier holds two, four or six spaces."]);
});

test("price and weight come from the size and each point of armor; the carrier takes a tenth off the top speed",()=>{
  assert.deepEqual(carrierConstruction(carrier(2)),{cost:100,weight:50});
  assert.deepEqual(carrierConstruction(carrier(2,points(1,1,1,1,1))),{cost:125,weight:60});
  assert.deepEqual(carrierConstruction(carrier(4,points(3,0,2,0,0))),{cost:235,weight:115});
  assert.deepEqual(carrierConstruction(carrier(6,points(0,0,0,0,10))),{cost:510,weight:210});
  // Armor already shot away is still paid for and carried.
  const worn=carrier(4,points(3));worn.system.carrierArmor.front.value=0;assert.deepEqual(carrierConstruction(worn),{cost:221,weight:109});
  const bare=car([]),fitted=car([carrier(4,points(3,0,2,0,0))]);
  assert.equal(fitted.cost-bare.cost,235);assert.equal(fitted.weight-bare.weight,115);assert.equal(fitted.usedSpaces,bare.usedSpaces);
  // The same weight carried inside shows the speed before the carrier's own loss.
  const ballast=car([crate("w",0,{weight:115,cost:0})]);assert.equal(ballast.weight,fitted.weight);
  assert.equal(fitted.topSpeed,carrierTopSpeed(ballast.topSpeed));assert.ok(fitted.topSpeed<ballast.topSpeed);
  assert.equal(carrierTopSpeed(100),90);assert.equal(carrierTopSpeed(92.5),82.5);
  assert.deepEqual(fitted.errors,bare.errors);
});

test("it cannot go on a streamlined body, with a turret, with a pod on top, or twice",()=>{
  assert.deepEqual(check([carrier()],"midsize",{streamlined:true}),["A streamlined body cannot carry a car-top carrier."]);
  assert.ok(car([carrier()],{streamlined:true}).errors.includes("A streamlined body cannot carry a car-top carrier."));
  const turret={id:"t",type:"component",system:{kind:"turret",location:"equipment"}};
  assert.deepEqual(check([carrier(),turret]),["A vehicle with a turret cannot carry a car-top carrier."]);
  assert.deepEqual(check([carrier(),{...turret,system:{...turret.system,location:"cargo"}}]),[]);
  assert.deepEqual(check([carrier(),{id:"p",type:"component",system:{kind:"weaponPod",mount:"top",location:"equipment"}}]),["A vehicle with a weapon pod on top cannot carry a car-top carrier."]);
  assert.deepEqual(check([carrier(),{id:"p",type:"component",system:{kind:"weaponPod",mount:"left",location:"equipment"}}]),[]);
  assert.deepEqual(check([carrier(),{...carrier(),id:"second"}]),["Install only one car-top carrier."]);
  assert.deepEqual(check([carrier(4,points(),{onSidecar:true})]),["A car-top carrier goes on a car's roof, not on a sidecar."]);
  const over=carrier(4,points(2));over.system.carrierArmor.front.value=3;assert.deepEqual(check([over]),["Carrier armor exceeds the points it was built with."]);
});

test("cargo in the carrier uses the carrier's spaces, not the body's, and nothing but cargo goes in it",()=>{
  const inside=[carrier(4),crate("a",3),crate("b",1)],packed=[carrier(4),crate("a",3,{inCarrier:true}),crate("b",1,{inCarrier:true})];
  assert.equal(car(inside).cargoUsed,4);assert.equal(car(packed).cargoUsed,0);assert.equal(carrierSpacesUsed(packed),4);
  assert.equal(car(packed).weight,car(inside).weight);
  assert.deepEqual(check(packed),[]);
  assert.deepEqual(check([carrier(4),crate("a",3,{inCarrier:true}),crate("b",2,{inCarrier:true})]),["Car-top carrier capacity exceeded."]);
  assert.deepEqual(check([crate("a",1,{inCarrier:true})]),["Cargo is recorded in a car-top carrier the vehicle does not have."]);
  assert.deepEqual(check([carrier(4),{...crate("a",1),system:{...crate("a",1).system,location:"equipment",inCarrier:true}}]),["A car-top carrier holds only cargo."]);
  assert.deepEqual(check([carrier(4),crate("a",1,{inCarrier:true,onRack:true})]),["Cargo is in the car-top carrier or on the cargo rack, not both."]);
  // A packed spare's extra magazines take a space each.
  const spare=crate("gun",2,{inCarrier:true,magazines:[{id:"m",ammunition:{value:0,max:10}}]});
  assert.equal(carrierSpacesUsed([carrier(4),spare]),3);assert.equal(car([carrier(4),spare]).cargoUsed,0);
  assert.equal(carrierLoadRefusal([carrier(4),spare],crate("b",2)),"The car-top carrier holds 4 spaces.");
  assert.equal(carrierLoadRefusal([carrier(4),spare],crate("b",1)),"");
  assert.equal(carrierLoadRefusal([crate("b",1)],crate("b",1)),"This vehicle has no car-top carrier.");
  assert.equal(carrierLoadRefusal([carrier(4)],carrier(4)),"Choose an item packed as cargo.");
});

test("cargo in the carrier is outside the body: no interior hit or blast inside reaches it",()=>{
  const packed=crate("a",1,{inCarrier:true}),loose=crate("b",1);
  assert.equal(inCarrier(packed),true);assert.equal(insideCargo(packed),false);assert.equal(insideCargo(loose),true);
  assert.deepEqual(interiorComponents([packed,loose]).map(item=>item.id),["b"]);
});

test("a hit takes the armor on the side struck, then the cargo in order; the rest goes nowhere",()=>{
  assert.deepEqual(carrierDamage(3,{armor:5,cargo:[{id:"a",value:2}]}),{armorLost:3,changes:[],excess:0});
  assert.deepEqual(carrierDamage(6,{armor:5,cargo:[{id:"a",value:2},{id:"b",value:2}]}),{armorLost:5,changes:[{id:"a",from:2,value:1}],excess:0});
  assert.deepEqual(carrierDamage(10,{armor:5,cargo:[{id:"a",value:2},{id:"b",value:2}]}),{armorLost:5,changes:[{id:"a",from:2,value:0},{id:"b",from:2,value:0}],excess:1});
  assert.deepEqual(carrierDamage(4,{armor:0,cargo:[]}),{armorLost:0,changes:[],excess:4});
  assert.equal(carrierAimRefusal([carrier()],"left"),"");
  assert.match(carrierAimRefusal([carrier()],"top"),/front, rear, left or right/);
  assert.equal(carrierAimRefusal([],"left"),"The target has no car-top carrier.");
  const panel=carrierPanel([carrier(4,points(2)),crate("a",3,{inCarrier:true}),crate("b",1)],{body:"midsize",spaces:13});
  assert.deepEqual({fitted:panel.fitted,max:panel.max,sizes:panel.sizes,capacity:panel.capacity,used:panel.used,front:panel.faces[0],carried:panel.carried.map(row=>row.id),loose:panel.loose.map(row=>row.id)},
    {fitted:true,max:4,sizes:[{value:2,selected:false},{value:4,selected:true}],capacity:4,used:3,front:{face:"front",value:2,max:2},carried:["a"],loose:["b"]});
});

// A car four inches in front of a parked car with a carrier, fixture dice all 3s. The target faces the firer.
async function standoff({size=4,armor={front:2,rear:1,left:0,right:0,top:0},cargo=[2,1]}={}) {
  allow();
  const p=driver("Shooter"),q=driver("Hauler"),a=vehicle("Gun car",p),b=vehicle("Family car",q);game.actors.push(p,q,a,b);
  const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;
  await gun(a);const weapon=a.items.at(-1);
  await command("configureCarrier",b,{size,armor});const fitted=fittedCarrier(b.items.contents);
  const crates=[];
  for(const [index,spaces] of cargo.entries()){await b.createEmbeddedDocuments("Item",[{name:`Crate ${index+1}`,type:"component",system:{kind:"carriedGear",location:"cargo",spaces,weight:50,cost:10,quantity:1,durability:{value:2,max:2}}}]);crates.push(b.items.at(-1));}
  return {p,q,a,b,source,target,weapon,fitted,crates};
}
const shot=(weapon,target,extra={})=>({itemId:weapon.id,targetUuid:target.uuid,targetType:"carrier",modifier:10,...extra});

test("the carrier is hidden until the GM allows its book; it is fitted, refitted and removed between encounters",async()=>{
  const q=driver("Hauler"),b=vehicle("Family car",q);game.actors.push(q,b);
  await assert.rejects(command("configureCarrier",b,{size:2}),/Compendium|allow/i);
  allow();
  await assert.rejects(command("configureCarrier",b,{size:6}),/third of the body's spaces/);
  await assert.rejects(command("configureCarrier",b,{size:3}),/two, four or six/);
  assert.match(await command("configureCarrier",b,{size:4,armor:{front:3,left:2}}),/4-space car-top carrier, 5 points of armor \(front 3, rear 0, left 2, right 0, top 0\)/);
  const fitted=fittedCarrier(b.items.contents);
  assert.deepEqual(fitted.system.carrierArmor.front,{value:3,max:3});assert.equal(fitted.system.capacity,4);
  assert.deepEqual(fitted.flags["ballistic-asphalt"].source,{publication:"compendium-2e-1990",page:88});
  // Refitted, worn armor stays worn and added points are whole.
  await fitted.update({"system.carrierArmor.front.value":1});
  await command("configureCarrier",b,{size:2,armor:{front:5,left:1}});
  assert.equal(b.items.filter(item=>item.system.kind===CARRIER_KIND).length,1);
  assert.deepEqual(fitted.system.carrierArmor.front,{value:3,max:5});assert.deepEqual(fitted.system.carrierArmor.left,{value:1,max:1});
  // Its cargo comes back inside when it is removed.
  await b.createEmbeddedDocuments("Item",[{name:"Crate",type:"component",system:{kind:"carriedGear",location:"cargo",spaces:1,weight:5,cost:1,quantity:1,durability:{value:1,max:1}}}]);const crate=b.items.at(-1);
  assert.match(await command("loadRack",b,{itemId:crate.id,to:"carrier"}),/in the car-top carrier/);assert.equal(crate.system.inCarrier,true);
  assert.match(await command("configureCarrier",b,{size:0}),/removed; its cargo is inside/);
  assert.equal(fittedCarrier(b.items.contents),null);assert.equal(crate.system.inCarrier,false);
  await assert.rejects(command("configureCarrier",b,{size:0}),/no car-top carrier/);
  await assert.rejects(command("loadRack",b,{itemId:crate.id,to:"carrier"}),/no car-top carrier/);
  await command("start");
  await assert.rejects(command("configureCarrier",b,{size:2}),/between encounters/);
});

test("a turret refuses the carrier, and so does a full carrier refuse more cargo",async()=>{
  const {b,crates:[first,second]}=await standoff({size:2,cargo:[2,1]});
  await command("loadRack",b,{itemId:first.id,to:"carrier"});
  await assert.rejects(command("loadRack",b,{itemId:second.id,to:"carrier"}),/holds 2 spaces/);
  assert.match(await command("loadRack",b,{itemId:first.id,to:"inside"}),/inside the vehicle/);
  await command("configureCarrier",b,{size:0});
  await b.createEmbeddedDocuments("Item",[{name:"Turret",type:"component",system:{kind:"turret",location:"equipment",spaces:0,weight:0,cost:0,quantity:1,durability:{value:1,max:1}}}]);
  await assert.rejects(command("configureCarrier",b,{size:2}),/turret cannot carry a car-top carrier/);
});

test("a shot aimed at the carrier has no modifier of its own and strikes the side in view: armor, then cargo",async()=>{
  const {a,b,target,weapon,fitted,crates:[first,second]}=await standoff();
  await command("loadRack",b,{itemId:first.id,to:"carrier"});
  await command("start");
  const front=b.system.armor.front.value;
  const report=await command("attack",a,shot(weapon,target));
  assert.match(report,/"location":0/);
  assert.equal(saved.pending[0].carrier,fitted.id);assert.equal(saved.pending[0].side,"front");
  const amount=saved.pending[0].amount;assert.ok(amount>=3);
  const resolved=await command("next");
  assert.match(resolved,/struck on its front/);assert.match(resolved,/its armor takes 2 \(0 left\)/);assert.match(resolved,/Crate 1 takes/);
  assert.equal(fitted.system.carrierArmor.front.value,0);assert.equal(fitted.system.carrierArmor.rear.value,1);
  assert.equal(first.system.durability.value,Math.max(0,2-(amount-2)));
  assert.equal(second.system.durability.value,2);
  assert.equal(b.system.armor.front.value,front);assert.equal(saved.pending.length,0);
});

test("a side out of view, the top, a vehicle without a carrier and the ground are refused before any roll",async()=>{
  const {a,b,target,weapon}=await standoff({cargo:[]});
  await command("start");
  await assert.rejects(command("attack",a,shot(weapon,target,{side:"rear"})),/hidden/);
  await assert.rejects(command("attack",a,shot(weapon,target,{side:"top"})),/GM damage tool|front, rear, left or right/);
  assert.equal(weapon.system.ammunition.value,20);assert.equal(saved.pending.length,0);
  await command("end");await command("configureCarrier",b,{size:0});await command("start");
  await assert.rejects(command("attack",a,shot(weapon,target)),/no car-top carrier/);
});

test("a hand weapon that affects vehicles can be aimed at the carrier too",async()=>{
  allow();
  const p=driver("Walker"),q=driver("Hauler"),b=vehicle("Family car",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);
  await command("configureCarrier",b,{size:2,armor:{front:5}});const fitted=fittedCarrier(b.items.contents);
  await command("start");
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"carrier",side:"rear",modifier:10}),/hidden/);
  const report=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"carrier",modifier:10});
  assert.match(report,/"location":0/);assert.equal(saved.pending[0].carrier,fitted.id);
  assert.match(await command("next"),/its armor takes 3 \(2 left\)/);
  assert.equal(fitted.system.carrierArmor.front.value,2);
});

test("the GM's adjudicated damage reaches the carrier's top; the underbody is refused",async()=>{
  const {b,fitted,crates:[first]}=await standoff({armor:{front:2,top:4},cargo:[1]});
  await command("loadRack",b,{itemId:first.id,to:"carrier"});
  await command("start");
  const roof=b.system.armor.top.value;
  assert.match(await command("damage",b,{side:"top",amount:3,carrier:fitted.id}),/struck on its top for 3: its armor takes 3 \(1 left\)/);
  assert.equal(fitted.system.carrierArmor.top.value,1);assert.equal(fitted.system.carrierArmor.front.value,2);assert.equal(b.system.armor.top.value,roof);
  assert.match(await command("damage",b,{side:"top",amount:5,carrier:fitted.id}),/its armor takes 1 \(0 left\); inside it Crate 1 takes 2 and is destroyed; 2 excess not applied/);
  await assert.rejects(command("damage",b,{side:"underbody",amount:1,carrier:fitted.id}),/front, rear, left, right and top/);
});

test("a carrier is not removed while the body has no room for its cargo",async()=>{
  const {b,crates:[first]}=await standoff({cargo:[4]});
  await command("loadRack",b,{itemId:first.id,to:"carrier"});
  await b.createEmbeddedDocuments("Item",[{name:"Ballast",type:"component",system:{kind:"carriedGear",location:"cargo",spaces:1,weight:1,cost:1,quantity:1,durability:{value:1,max:1}}}]);const ballast=b.items.at(-1);
  // Fill the body until the crate no longer fits beside the ballast: the first size at which bringing it in is refused.
  let full=false;
  for(let spaces=1;spaces<=30&&!full;spaces++){await ballast.update({"system.spaces":spaces});full=await command("loadRack",b,{itemId:first.id,to:"inside"}).then(async()=>{await command("loadRack",b,{itemId:first.id,to:"carrier"});return false;},()=>true);}
  assert.equal(full,true);
  await assert.rejects(command("configureCarrier",b,{size:0}),/cannot be removed with its cargo aboard/);
  assert.ok(fittedCarrier(b.items.contents));assert.equal(first.system.inCarrier,true);
  await ballast.update({"system.spaces":1});
  assert.match(await command("configureCarrier",b,{size:0}),/removed; its cargo is inside/);
});
