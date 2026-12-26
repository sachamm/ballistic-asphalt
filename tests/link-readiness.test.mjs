// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fireLinkBlocker,linkDeploymentBlocker} from "../module/rules/link-readiness.mjs";
import {linkAvailabilityContext,linkCommandHelp} from "../module/sheets/link-availability.mjs";
import {saved,scene,driver,vehicle,token,gun,command,resetGameplay,setSaved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const component=async(car,system)=>{await car.createEmbeddedDocuments("Item",[{name:system.kind,type:"component",system:{location:"equipment",durability:{value:1,max:1},...system}}]);return car.items.at(-1);};

// Two identical front guns on an ordinary link, a target dead ahead, encounter started.
async function fireFixture({kind="weaponLink"}={}) {
  const pilot=driver("Link gunner"),otherPilot=driver("Link target driver"),car=vehicle("Link car",pilot),other=vehicle("Link target",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);
  const first=await gun(car);await gun(car);const second=car.items.at(-1);
  const link=await component(car,{kind,linkMembers:[first.id,second.id],linkAimedWeapon:first.id});
  const source=token(car,0,400,0),target=token(other,0,0,180);canvas.scene=scene;await command("start");
  const payload={itemId:link.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:pilot.id,side:"front",modifier:10};
  return {pilot,car,first,second,link,payload};
}
const fireInput=f=>({link:f.link,items:f.car.items.contents,vehicle:f.car.system,state:saved});
const fireLink=f=>()=>command("attack",f.car,f.payload);

// The explanation's reason must be the service's own refusal for the same
// state, and a refused command must not spend the crew member's action.
async function sameRefusal(explained,run,f,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
  assert.equal(f.pilot.system.lastFired,"",`${label}: the crew action is not spent`);
}

test("a ready link has no explanation and the volley fires",async()=>{
  const f=await fireFixture();
  assert.equal(fireLinkBlocker(fireInput(f)),null);
  await command("attack",f.car,f.payload);
  assert.equal(f.pilot.system.lastFired,`${saved.id}:${saved.turn}`);
  const again=fireLinkBlocker(fireInput(f));
  assert.equal(again.reason,"This weapon has already fired this turn.");
  assert.equal(again.memberId,f.first.id);assert.match(again.remedy,/next turn/);
});

const fireCases=[
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},/^$/,""],
  ["disabled link",f=>{f.link.system.durability.value=0;},/Repair the link/,""],
  ["empty later member",f=>{f.second.system.ammunition.value=0;},/loaded magazine/,"second"],
  ["destroyed member",f=>{f.second.system.durability.value=0;},/Repair or replace/,"second"],
  ["member already fired",f=>{f.second.system.lastFired=`${saved.id}:${saved.turn}`;},/next turn/,"second"],
  ["empty member reported before an earlier automatic member",f=>{f.first.system.automatic=true;f.second.system.ammunition.value=0;},/loaded magazine/,"second"],
  ["automatic aimed member",f=>{f.second.system.automatic=true;},/Stop auto/,"second"],
  ["crash prevents aimed fire",f=>{f.car.system.turnState.firePenalty=null;},/next turn/,"first"],
  ["turret members without a turret",f=>{f.first.system.mount=f.second.system.mount="turret";},/Repair or install a turret/,"first"],
  ["pop-up turret",async f=>{f.first.system.mount=f.second.system.mount="turret";await component(f.car,{kind:"turret",popUp:true,turretRaised:false});},/^$/,"first"],
  ["beam member without a power unit",f=>{for(const weapon of [f.first,f.second])Object.assign(weapon.system,{kind:"laser",energyCost:100});},/power unit/,"first"],
  // Magnetic needle guns draw half a power unit a shot (Compendium 1990 p. 76; module/rules/shot-draw.mjs).
  ["a needle gun with no power to draw",async f=>{f.first.system.shotDraw=0.5;f.car.system.power.value=0;await component(f.car,{kind:"plant",durability:{value:10,max:10}});},/Recharge the power unit/,"first"],
  ["two needle guns on one half unit",async f=>{for(const weapon of [f.first,f.second])weapon.system.shotDraw=0.5;Object.assign(f.car.system,{powerCredit:0.5});f.car.system.power.value=0;await component(f.car,{kind:"plant",durability:{value:10,max:10}});},/every other linked weapon that draws power/,""],
  ["combined beam power",async f=>{for(const weapon of [f.first,f.second])Object.assign(weapon.system,{kind:"laser",energyCost:100});f.car.system.power.value=150;await component(f.car,{kind:"plant",durability:{value:10,max:10}});},/every linked laser/,""],
];
test("linked needle guns share a unit",async()=>{
  const f=await fireFixture();
  for(const weapon of [f.first,f.second])weapon.system.shotDraw=0.5;
  f.car.system.power.value=1;await component(f.car,{kind:"plant",durability:{value:10,max:10}});
  assert.equal(fireLinkBlocker(fireInput(f)),null);
  await command("attack",f.car,f.payload);
  assert.deepEqual([f.car.system.power.value,f.car.system.powerCredit],[0,0]);
});

test("linked beams ignore a half unit in hand",async()=>{
  const f=await fireFixture();
  for(const weapon of [f.first,f.second])Object.assign(weapon.system,{kind:"laser",energyCost:2});
  Object.assign(f.car.system,{powerCredit:0.5});f.car.system.power.value=4;await component(f.car,{kind:"plant",durability:{value:10,max:10}});
  assert.equal(fireLinkBlocker(fireInput(f)),null);
  await command("attack",f.car,f.payload);
  assert.deepEqual([f.car.system.power.value,f.car.system.powerCredit],[0,0.5]);
});

for(const [label,prepare,remedy,member] of fireCases)test(`Fire link explains the volley refusal: ${label}`,async()=>{
  const f=await fireFixture();await prepare(f);
  const explained=fireLinkBlocker(fireInput(f));
  assert.match(explained?.remedy??"",remedy);
  assert.equal(explained?.memberId,member?f[member].id:"");
  await sameRefusal(explained,fireLink(f),f,label);
});

test("an unaimed linked weapon on a rotating mount explains the fixed-line refusal",async()=>{
  const f=await fireFixture({kind:"smartLink"});
  f.second.system.damage="2d6";f.second.system.mount="turret";await component(f.car,{kind:"turret"});
  const explained=fireLinkBlocker(fireInput(f));
  assert.equal(explained.memberId,f.second.id);assert.match(explained.remedy,/aimed weapon/);
  await sameRefusal(explained,fireLink(f),f,"unaimed turret");
});

test("a disabled nested link is explained, but design-time aiming problems are left to the link report",async()=>{
  const f=await fireFixture();
  await gun(f.car);const third=f.car.items.at(-1);
  const outer=await component(f.car,{kind:"weaponLink",linkMembers:[f.link.id,third.id]});
  f.link.system.durability.value=0;
  const nested={...f,link:outer,payload:{...f.payload,itemId:outer.id}};
  const explained=fireLinkBlocker(fireInput(nested));
  assert.equal(explained.reason,"A nested weapon link is disabled.");
  await sameRefusal(explained,fireLink(nested),f,"nested disabled");
  f.link.system.durability.value=1;f.second.system.mount="rear";
  assert.equal(fireLinkBlocker(fireInput(f)),null,"an ordinary link across locations is a design-time issue");
  await assert.rejects(fireLink(f)(),/smart link/);
});

async function deployFixture() {
  const pilot=driver("Link operator"),car=vehicle("Mechanism car",pilot);pilot.system.onFoot=false;pilot.system.seatedVehicle=car.uuid;game.actors.push(pilot,car);token(car,0,400,0);
  const mechanisms=[];
  for(const axle of ["front","rear"]) {
    const pair=[];
    for(const side of ["left","right"]){await command("preset",car,{preset:"wheelguard"});const guard=car.items.at(-1);pair.push(guard);await command("configureWheelguard",car,{itemId:guard.id,corner:`${axle}-${side}`,plastic:5,metal:0});}
    await command("preset",car,{preset:"guardActuator"});const actuator=car.items.at(-1);mechanisms.push(actuator);await command("configureGuardPair",car,{itemId:actuator.id,members:pair.map(guard=>guard.id),raised:true});
  }
  await command("preset",car,{preset:"weaponLink"});const link=car.items.at(-1);await command("configureLink",car,{itemId:link.id,members:mechanisms.map(item=>item.id)});
  await command("build",car);await command("start");
  return {pilot,car,link,mechanisms};
}
const deployInput=(f,raised)=>({link:f.link,items:f.car.items.contents,vehicle:f.car.system,state:saved,raised});
const deploy=(f,raised)=>()=>command("deployEquipmentLink",f.car,{itemId:f.link.id,person:f.pilot.id,raised});

test("a ready deployment link has no explanation, plan refusals stay with the link view, and lowering succeeds",async()=>{
  const f=await deployFixture();
  assert.equal(linkDeploymentBlocker(deployInput(f,false)),null);
  assert.equal(linkDeploymentBlocker(deployInput(f,true)),null,"already raised is shown by the deployment link view");
  await assert.rejects(deploy(f,true)(),/already in that position/);
  await command("deployEquipmentLink",f.car,{itemId:f.link.id,person:f.pilot.id,raised:false});
  assert.equal(f.pilot.system.lastFired,`${saved.id}:${saved.turn}`);
});

for(const [label,prepare,remedy] of [
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},/^$/],
  ["mechanism on a detached sidecar",f=>{f.mechanisms[1].system.onSidecar=true;},/attached sidecar/],
])test(`Raise/Lower all linked mechanisms explains the service refusal: ${label}`,async()=>{
  const f=await deployFixture();prepare(f);
  const explained=linkDeploymentBlocker(deployInput(f,false));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,deploy(f,false),f,label);
});

test("the sheet context names the affected weapon and uses unique help ids, only in this vehicle's encounter",async()=>{
  const f=await fireFixture();f.second.system.ammunition.value=0;
  const labels=new Map([[f.second.id,{label:"Test gun (2 of 2)"}]]);
  const view=(sheetId="sheet",state=saved)=>linkAvailabilityContext({sheetId,link:f.link,items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state,labels});
  assert.deepEqual(view(),{fireUnavailable:"The weapon is empty. Affected weapon: Test gun (2 of 2). Select a loaded magazine, or reload between encounters.",fireHelpId:`sheet-link-fire-unavailable-${f.link.id}`,raiseUnavailable:"",raiseHelpId:"",lowerUnavailable:"",lowerHelpId:""});
  assert.notEqual(view("other").fireHelpId,view().fireHelpId,"ids are unique per open sheet");
  assert.equal(view("sheet",{...saved,active:false}).fireUnavailable,"","no commands between encounters");
  assert.equal(view("sheet",{...saved,participants:[]}).fireUnavailable,"","not in this encounter");
  f.link.system.durability=undefined;
  assert.equal(view().fireUnavailable,"","malformed records are left to the service");
});

test("the deployment context uses raise and lower keys, and the help map covers installed links only",async()=>{
  const f=await deployFixture();f.car.system.destroyed=true;
  const help=linkCommandHelp({sheetId:"sheet",items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved,labels:new Map()});
  assert.deepEqual(Object.keys(help),[f.link.id]);
  assert.deepEqual(help[f.link.id],{fireUnavailable:"",fireHelpId:"",raiseUnavailable:"This vehicle is destroyed.",raiseHelpId:`sheet-link-raise-unavailable-${f.link.id}`,lowerUnavailable:"This vehicle is destroyed.",lowerHelpId:`sheet-link-lower-unavailable-${f.link.id}`});
  f.link.system.location="cargo";
  assert.deepEqual(linkCommandHelp({sheetId:"sheet",items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved}),{});
});

test("a nonparticipant vehicle gets no explanation and the service refuses for its own reason",async()=>{
  const f=await fireFixture();setSaved({...saved,participants:[]});
  assert.equal(linkAvailabilityContext({sheetId:"sheet",link:f.link,items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved}).fireUnavailable,"");
  await assert.rejects(fireLink(f)(),/including this vehicle/);
});

test("the record sheet links each unavailable link command to its visible explanation",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const open=String.raw`\{\{#with \(lookup \.\./linkCommandHelp id\) as \|help\|\}\}`;
  for(const [key,label] of [["fire","Fire link"],["raise","Raise all linked mechanisms"],["lower","Lower all linked mechanisms"]])
    assert.match(template,new RegExp(`<p id="\\{\\{help\\.${key}HelpId\\}\\}"[^>]*>${label} unavailable now: \\{\\{help\\.${key}Unavailable\\}\\}</p>`),label);
  assert.match(template,new RegExp(`${open}\\{\\{#if help\\.fireUnavailable\\}\\} aria-describedby="\\{\\{help\\.fireHelpId\\}\\}"\\{\\{/if\\}\\}\\{\\{/with\\}\\}>Fire link</button>`));
  for(const key of ["raise","lower"])
    assert.match(template,new RegExp(`aria-describedby="\\{\\{deploymentHelpId\\}\\}${open}\\{\\{#if help\\.${key}Unavailable\\}\\} \\{\\{help\\.${key}HelpId\\}\\}\\{\\{/if\\}\\}\\{\\{/with\\}\\}"`),key);
  assert.doesNotMatch(template,/\{\{\{help\./,"explanations stay escaped");
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/linkCommandHelp:vehicle&&inspector\?linkCommandHelp\(\{sheetId:this\.id,items:document\.items\.contents,vehicle:document\.system,vehicleUuid:document\.uuid,state,labels:linkLabels\}\):\{\}/);
});

test("every service-owned refusal the sheet explains is still raised by the link commands",()=>{
  const gameplay=readFileSync(new URL("../module/services/gameplay.mjs",import.meta.url),"utf8");
  for(const reason of ["This vehicle is destroyed.","This weapon link is disabled.","Insufficient power for the linked volley.","A turret cannot fire an unaimed fixed-line shot.","Use the grenade launcher firing action to launch mixed grenade rounds.","A detached sidecar's weapons cannot fire.","Install this weapon before firing it.","Split grouped weapons into individual records before firing them.","This pod has no live rockets; replace it."])assert.ok(gameplay.includes(reason),reason);
  // The beam power refusal is shared: the service raises the text the rules module holds (#28).
  assert.ok(gameplay.includes("throw new Error(beamPowerRefusal(actor.items.contents)[0])"));
  assert.ok(readFileSync(new URL("../module/rules/equipment.mjs",import.meta.url),"utf8").includes("Laser fire requires an operational installed power unit."));
  const deployments=readFileSync(new URL("../module/services/linked-deployments.mjs",import.meta.url),"utf8");
  assert.ok(deployments.includes("Equipment on a detached sidecar cannot be deployed."));
});

test("a mixed link explains fire-and-raise and fire-and-lower with the service's own refusal",async()=>{
  const f=await fireFixture(),turret=await component(f.car,{kind:"turret",popUp:true,turretRaised:true,turretOperation:{},quantity:1});
  f.link.system.linkMembers=[f.first.id,turret.id];
  const help=()=>linkCommandHelp({sheetId:"sheet",items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved,labels:new Map()})[f.link.id];
  // Nothing blocks it: no explanation, and the plain fire and deployment keys stay empty.
  assert.deepEqual(help(),{fireUnavailable:"",fireHelpId:"",raiseUnavailable:"",raiseHelpId:"",lowerUnavailable:"",lowerHelpId:""});
  f.first.system.ammunition.value=0;
  const shown=help();
  assert.match(shown.fireLowerUnavailable,/^The weapon is empty\./);assert.equal(shown.fireLowerHelpId,`sheet-link-fireLower-unavailable-${f.link.id}`);
  assert.equal(shown.fireRaiseUnavailable,shown.fireLowerUnavailable);
  await assert.rejects(command("attack",f.car,{...f.payload,raised:false}),/The weapon is empty/);
  f.car.system.destroyed=true;assert.equal(help().fireRaiseUnavailable,"This vehicle is destroyed.");
});
