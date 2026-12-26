// SPDX-License-Identifier: GPL-3.0-only
// Cargo rack for a pickup (Catalog from Hell 1992, p. 79; issue #27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,saved,scene,gun} from "./support/gameplay-fixture.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {attackModifiers} from "../module/rules/combat.mjs";
import {RACK_SOURCE,RACK_KIND,RACK_SPACES,RACK_AIM_MODIFIER,rackErrors,rackDamage,rackLoadRefusal,rackPanel,rackSpacesUsed,cargoSpacesOf,onRack,insideCargo,droppedCargo,workingRack} from "../module/rules/cargo-racks.mjs";
beforeEach(resetGameplay);

const ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-catalog-from-hell-1992"?true:get(scope,key);};
const rack=(extra={})=>({id:"rack",name:"Rack",type:"component",system:{...structuredClone(PRESETS.cargoRack.system),location:"equipment",quantity:1,...extra}});
const crate=(id,spaces,extra={})=>({id,name:`Crate ${id}`,type:"component",system:{kind:"carriedGear",location:"cargo",spaces,weight:100,cost:10,quantity:1,durability:{value:1,max:1},...extra}});
const pickup=items=>construction({body:"pickup",chassis:"heavy",suspension:"heavy",plant:"car5",tire:"resistant",armor:{front:5},crew:1,items});

test("the catalogue entry carries the page's numbers and its source",()=>{
  const preset=PRESETS.cargoRack;
  assert.deepEqual(preset.flags[ID].source,{publication:"catalog-from-hell-1992",page:79});
  assert.deepEqual(RACK_SOURCE,{publication:"catalog-from-hell-1992",page:79});
  assert.deepEqual({kind:preset.system.kind,cost:preset.system.cost,weight:preset.system.weight,spaces:preset.system.spaces,dp:preset.system.durability},{kind:RACK_KIND,cost:150,weight:25,spaces:0,dp:{value:3,max:3}});
  assert.equal(RACK_SPACES,8);assert.equal(RACK_AIM_MODIFIER,-4);
  assert.equal(attackModifiers({range:4,target:"rack"}).location,-4);
});

test("a rack adds its price and weight and takes no space; it fits only a pickup, and only one",()=>{
  const bare=pickup([]),fitted=pickup([rack()]);
  assert.equal(fitted.cost-bare.cost,150);assert.equal(fitted.weight-bare.weight,25);assert.equal(fitted.usedSpaces,bare.usedSpaces);
  assert.deepEqual(rackErrors([rack()],"pickup"),[]);
  assert.deepEqual(rackErrors([rack()],"van"),["A cargo rack fits only a pickup."]);
  assert.deepEqual(rackErrors([rack(),{...rack(),id:"second"}],"pickup"),["Install only one cargo rack."]);
  assert.deepEqual(rackErrors([rack({quantity:2})],"pickup"),["Install only one cargo rack."]);
  assert.deepEqual(rackErrors([rack({onSidecar:true})],"pickup"),["A cargo rack is fitted to the pickup itself, not to a sidecar."]);
  // A rack packed as cargo is only a spare part: it carries nothing and breaks no rule.
  assert.deepEqual(rackErrors([rack({location:"cargo"})],"van"),[]);
  assert.ok(construction({body:"van",items:[rack()]}).errors.includes("A cargo rack fits only a pickup."));
});

test("cargo on the rack uses the rack's eight spaces, not the body's",()=>{
  // A pickup has 11 cargo spaces and 13 inside; 19 spaces of cargo spill 8 into the body.
  const inside=[crate("a",11),crate("b",8)],hung=[rack(),crate("a",11),crate("b",8,{onRack:true})];
  assert.equal(pickup(inside).cargoUsed,19);
  assert.equal(pickup(hung).cargoUsed,11);
  assert.equal(rackSpacesUsed(hung),8);
  assert.deepEqual(rackErrors(hung,"pickup"),[]);
  assert.deepEqual(rackErrors([rack(),crate("a",5,{onRack:true}),crate("b",4,{onRack:true})],"pickup"),["Cargo rack capacity exceeded."]);
  assert.deepEqual(rackErrors([crate("a",2,{onRack:true})],"pickup"),["Cargo is recorded on a cargo rack the vehicle does not have."]);
  assert.deepEqual(rackErrors([rack({durability:{value:0,max:3}}),crate("a",2,{onRack:true})],"pickup"),["Cargo is recorded on a cargo rack the vehicle does not have."]);
  assert.deepEqual(rackErrors([rack(),{...crate("a",1,{onRack:true}),system:{...crate("a",1).system,location:"equipment",onRack:true}}],"pickup"),["Only cargo is carried on a cargo rack."]);
  // The weight on the rack still loads the chassis.
  assert.equal(pickup(hung).weight,pickup(inside).weight+25);
});

test("a packed spare's extra magazines take rack space with it",()=>{
  const spare=crate("gun",2,{onRack:true,magazines:[{id:"m1",ammunition:{value:0,max:10}},{id:"m2",ammunition:{value:0,max:10}}]});
  assert.equal(cargoSpacesOf(spare),4);
  assert.equal(rackSpacesUsed([rack(),spare]),4);
  assert.equal(pickup([rack(),spare]).cargoUsed,0);
  assert.equal(pickup([rack(),{...spare,system:{...spare.system,onRack:false}}]).cargoUsed,4);
  assert.deepEqual(rackErrors([rack(),spare,crate("b",5,{onRack:true})],"pickup"),["Cargo rack capacity exceeded."]);
  assert.equal(rackLoadRefusal([rack(),crate("b",5,{onRack:true})],{...spare,system:{...spare.system,onRack:false}}),"The cargo rack holds 8 spaces.");
  assert.equal(rackPanel([rack(),spare]).carried[0].spaces,4);
});

test("cargo that fell off is no longer on the vehicle: no weight, no space, not on the rack, not inside",()=>{
  const fallen=crate("a",4,{dropped:true});
  assert.equal(droppedCargo(fallen),true);assert.equal(onRack({...fallen,system:{...fallen.system,onRack:true}}),false);assert.equal(insideCargo(fallen),false);
  assert.equal(insideCargo(crate("b",1)),true);assert.equal(insideCargo(crate("b",1,{onRack:true})),false);
  const without=pickup([rack({durability:{value:0,max:3}})]),withFallen=pickup([rack({durability:{value:0,max:3}}),fallen]);
  assert.equal(withFallen.weight,without.weight);assert.equal(withFallen.cargoUsed,0);assert.equal(withFallen.cost,without.cost);
});

test("the rack's damage points take the hit and nothing passes on",()=>{
  assert.deepEqual(rackDamage({durability:3,amount:2}),{value:1,absorbed:2,excess:0,destroyed:false});
  assert.deepEqual(rackDamage({durability:3,amount:7}),{value:0,absorbed:3,excess:4,destroyed:true});
  assert.deepEqual(rackDamage({durability:0,amount:2}),{value:0,absorbed:0,excess:2,destroyed:false});
  assert.throws(()=>rackDamage({durability:3,amount:-1}),/damage/);
});

test("loading is refused without a working rack, beyond eight spaces, and for anything not packed as cargo",()=>{
  const items=[rack(),crate("a",6,{onRack:true}),crate("b",3),crate("c",2)];
  assert.equal(rackLoadRefusal(items,items[2]),"The cargo rack holds 8 spaces.");
  assert.equal(rackLoadRefusal(items,items[3]),"");
  assert.equal(rackLoadRefusal(items,items[1]),"");
  assert.equal(rackLoadRefusal(items,items[0]),"Choose an item packed as cargo.");
  assert.equal(rackLoadRefusal([crate("a",1)],crate("a",1)),"This vehicle has no working cargo rack.");
  // Cargo that fell off goes straight back on a working rack with room for it.
  assert.equal(rackLoadRefusal(items,crate("d",1,{dropped:true})),"");
  assert.equal(rackLoadRefusal(items,crate("d",3,{dropped:true})),"The cargo rack holds 8 spaces.");
  const panel=rackPanel(items);
  assert.deepEqual({fitted:panel.fitted,working:panel.working,used:panel.used,capacity:panel.capacity,carried:panel.carried.map(row=>row.id),loose:panel.loose.map(row=>row.id)},{fitted:true,working:true,used:6,capacity:8,carried:["a"],loose:["b","c"]});
  assert.equal(rackPanel([crate("a",1)]),null);
  // Cargo left on a rack that was taken off is still shown, so that it can be brought inside.
  assert.deepEqual(rackPanel([crate("a",1,{onRack:true})]).carried.map(row=>row.id),["a"]);
  assert.deepEqual(rackPanel([crate("a",1,{dropped:true})]).fallen.map(row=>row.id),["a"]);
});

// A car four inches in front of a parked pickup with a rack, fixture dice all 3s.
async function standoff({cargo=[2,3]}={}) {
  allow();
  const p=driver("Shooter"),q=driver("Hauler"),a=vehicle("Gun car",p),b=vehicle("Pickup",q);b.system.design.body="pickup";game.actors.push(p,q,a,b);
  const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;
  await gun(a);const weapon=a.items.at(-1);
  await command("preset",b,{preset:"cargoRack"});const fitted=b.items.at(-1);
  const crates=[];
  for(const [index,spaces] of cargo.entries()){await b.createEmbeddedDocuments("Item",[{name:`Crate ${index+1}`,type:"component",system:{kind:"carriedGear",location:"cargo",spaces,weight:50,cost:10,quantity:1,durability:{value:1,max:1}}}]);crates.push(b.items.at(-1));}
  return {p,q,a,b,source,target,weapon,fitted,crates};
}
const shot=(weapon,target,extra={})=>({itemId:weapon.id,targetUuid:target.uuid,targetType:"rack",modifier:10,...extra});

test("cargo is hung on the rack and brought back inside between encounters",async()=>{
  const {b,crates:[first,second]}=await standoff({cargo:[6,3]});
  assert.match(await command("loadRack",b,{itemId:first.id,to:"rack"}),/on the cargo rack/);
  assert.equal(first.system.onRack,true);
  await assert.rejects(command("loadRack",b,{itemId:second.id,to:"rack"}),/holds 8 spaces/);
  assert.match(await command("loadRack",b,{itemId:first.id,to:"rack"}),/already on the cargo rack/);
  assert.match(await command("loadRack",b,{itemId:first.id,to:"inside"}),/inside the vehicle/);
  assert.equal(first.system.onRack,false);
  await assert.rejects(command("loadRack",b,{itemId:first.id,to:"roof"}),/on the rack, in the carrier or inside/);
  await assert.rejects(command("loadRack",b,{itemId:workingRack(b.items.contents).id,to:"rack"}),/packed as cargo/);
  await command("start");
  await assert.rejects(command("loadRack",b,{itemId:first.id,to:"rack"}),/between encounters/);
});

test("a shot aimed at the rack is at -4; a hit that does not destroy it leaves the cargo on it",async()=>{
  const {a,b,target,weapon,fitted,crates:[first]}=await standoff();
  await command("loadRack",b,{itemId:first.id,to:"rack"});
  await fitted.update({"system.durability":{value:9,max:9}});
  await command("start");
  const front=b.system.armor.front.value;
  const report=await command("attack",a,shot(weapon,target));
  assert.match(report,/"location":-4/);
  assert.equal(saved.pending[0].rack,fitted.id);assert.equal(saved.pending[0].turret,false);
  const resolved=await command("next");
  assert.match(resolved,/Rack|rack/);assert.match(resolved,/took \d+ of \d+ damage/);assert.doesNotMatch(resolved,/falls behind/);
  assert.ok(fitted.system.durability.value<9&&fitted.system.durability.value>0);
  assert.equal(first.system.onRack,true);assert.equal(first.system.dropped??false,false);
  assert.equal(b.system.armor.front.value,front);assert.equal(saved.pending.length,0);
});

test("the hit that destroys the rack drops everything on it in the same write; cargo inside stays",async()=>{
  const {a,b,target,weapon,fitted,crates:[first,second]}=await standoff();
  await command("loadRack",b,{itemId:first.id,to:"rack"});
  await command("start");
  const front=b.system.armor.front.value;
  await command("attack",a,shot(weapon,target));
  const resolved=await command("next");
  assert.match(resolved,/is destroyed/);assert.match(resolved,/Its cargo falls behind the vehicle: Crate 1\./);assert.match(resolved,/Rack cargo obstacle placed behind the vehicle/);
  assert.equal(scene.regions.size,1);
  assert.deepEqual(scene.regions[0].flags[ID].terrain,{kind:"obstacle"});
  assert.equal(scene.regions[0].flags[ID].producedBy.placement,"rear");
  assert.equal(fitted.system.durability.value,0);
  assert.equal(first.system.dropped,true);assert.equal(first.system.onRack,false);
  assert.equal(second.system.dropped??false,false);
  assert.equal(b.system.armor.front.value,front);
  // A destroyed rack is no target, and nothing can be hung on it.
  for(let i=0;i<5;i++)await command("next");
  await assert.rejects(command("attack",a,shot(weapon,target)),/no working cargo rack/);
  await command("end");
  await assert.rejects(command("loadRack",b,{itemId:second.id,to:"rack"}),/no working cargo rack/);
  // Picked up again, the fallen cargo goes back inside.
  assert.match(await command("loadRack",b,{itemId:first.id,to:"inside"}),/inside the vehicle/);
  assert.equal(first.system.dropped,false);
});

test("cargo left on a rack that was taken off is brought inside one item at a time",async()=>{
  const {b,fitted,crates:[first,second]}=await standoff({cargo:[2,3]});
  await command("loadRack",b,{itemId:first.id,to:"rack"});await command("loadRack",b,{itemId:second.id,to:"rack"});
  await b.deleteEmbeddedDocuments("Item",[fitted.id]);
  assert.match(await command("loadRack",b,{itemId:first.id,to:"inside"}),/inside the vehicle/);
  assert.match(await command("loadRack",b,{itemId:second.id,to:"inside"}),/inside the vehicle/);
  assert.equal(first.system.onRack,false);assert.equal(second.system.onRack,false);
});

test("cargo that fell off goes back on a new rack, and is refused inside a body with no room for it",async()=>{
  const {a,b,target,weapon,fitted,crates:[first]}=await standoff({cargo:[8]});
  await command("loadRack",b,{itemId:first.id,to:"rack"});
  // Fill the bed and the body: 11 cargo spaces and what the body has left.
  await b.createEmbeddedDocuments("Item",[{name:"Ballast",type:"component",system:{kind:"carriedGear",location:"cargo",spaces:14,weight:10,cost:1,quantity:1,durability:{value:1,max:1}}}]);
  await command("start");
  await command("attack",a,shot(weapon,target));await command("next");
  assert.equal(first.system.dropped,true);
  await command("end");
  await assert.rejects(command("loadRack",b,{itemId:first.id,to:"inside"}),/cannot go inside: Interior space exceeded/);
  assert.equal(first.system.dropped,true);
  await assert.rejects(command("loadRack",b,{itemId:first.id,to:"rack"}),/no working cargo rack/);
  await fitted.update({"system.durability.value":3});
  assert.match(await command("loadRack",b,{itemId:first.id,to:"rack"}),/on the cargo rack/);
  assert.equal(first.system.dropped,false);assert.equal(first.system.onRack,true);
});

test("a queued hit that finds the rack already destroyed changes nothing and drops nothing twice",async()=>{
  const {a,b,target,weapon,fitted,crates:[first]}=await standoff();
  await command("loadRack",b,{itemId:first.id,to:"rack"});
  await command("start");
  await command("attack",a,shot(weapon,target));
  await fitted.update({"system.durability.value":0});
  const resolved=await command("next");
  assert.match(resolved,/took 0 of \d+ damage; \d+ excess not applied/);assert.doesNotMatch(resolved,/falls behind/);
  assert.equal(first.system.dropped??false,false);assert.ok(b);
});

test("a vehicle with no working rack is refused before any roll or write",async()=>{
  const {a,b,target,weapon,fitted}=await standoff({cargo:[]});
  await fitted.update({"system.durability.value":0});
  await command("start");
  await assert.rejects(command("attack",a,shot(weapon,target)),/no working cargo rack/);
  assert.equal(weapon.system.ammunition.value,20);assert.equal(saved.pending.length,0);
  assert.ok(b);
});

test("cargo on the rack is not among the cargo an interior hit reaches",async()=>{
  const {a,b,target,weapon,crates:[first,second]}=await standoff();
  await command("loadRack",b,{itemId:first.id,to:"rack"});
  for(const side of ["front","rear","left","right","top","underbody"])b.system.armor[side].value=0;
  await command("start");
  for(let turn=0;turn<6&&second.system.durability.value>0;turn++) {
    await command("attack",a,{itemId:weapon.id,targetUuid:target.uuid,targetType:"body",modifier:10});
    for(let i=0;i<5;i++)await command("next");
    if(b.system.destroyed)break;
  }
  assert.equal(second.system.durability.value,0);assert.equal(first.system.durability.value,1);
});

test("one cargo obstacle survives a cancelled creation and a control retry at the targeted pickup's original position",async()=>{
  const {a,b,target,weapon,crates}=await standoff();
  for(const item of crates)await command("loadRack",b,{itemId:item.id,to:"rack"});
  await command("start");
  await command("attack",a,shot(weapon,target));
  assert.equal(saved.pending[0].rackToken,target.uuid);
  token(b,900,900,0);
  target.elevation=15;
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async()=>[];
  await assert.rejects(command("next"),/not confirmed/);
  assert.ok(crates.every(item=>item.system.dropped));
  assert.equal(saved.pending.length,1);
  target.x=600;
  let attempts=0;
  scene.createEmbeddedDocuments=async(...args)=>{attempts++;await create(...args);throw new Error("response lost");};
  const update=b.update.bind(b);
  b.update=async patch=>{if("system.handling" in patch)throw new Error("control failed");return update(patch);};
  await assert.rejects(command("next"),/control failed/);
  b.update=update;
  assert.match(await command("next"),/damage was already recorded/);
  assert.equal(attempts,1);
  assert.equal(saved.pending.length,0);
  assert.equal(scene.regions.size,1);
  const {shapes,elevation,levels}=scene.regions[0].source;
  assert.deepEqual(elevation,{bottom:15,top:15,topInclusive:true});
  assert.deepEqual(levels,[target.level]);
  const points=shapes[0].points.map(n=>Math.round(n)||0);
  assert.deepEqual(points.filter((_,i)=>i%2===0).sort((a,b)=>a-b),[0,0,50,50]);
  assert.deepEqual(points.filter((_,i)=>i%2).sort((a,b)=>a-b),[-50,-50,0,0]);
});

test("a hand weapon that affects vehicles can be aimed at the rack too",async()=>{
  allow();
  const p=driver("Walker"),q=driver("Hauler"),b=vehicle("Pickup",q);b.system.design.body="pickup";p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);
  await command("preset",b,{preset:"cargoRack"});const fitted=b.items.at(-1);
  await command("start");
  const report=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"rack",modifier:10});
  assert.match(report,/"location":-4/);assert.equal(saved.pending[0].rack,fitted.id);
  assert.equal(saved.pending[0].rackToken,target.uuid);
  assert.match(await command("next"),/took 3 of 3 damage and is destroyed/);
  assert.equal(fitted.system.durability.value,0);
});
