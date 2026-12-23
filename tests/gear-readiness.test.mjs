// SPDX-License-Identifier: GPL-3.0-only
// The character sheet's explanations for gear-position controls (#36) are
// the vest, backpack, storage and face-equipment services' own refusals for
// the same saved state.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gearRowHelp} from "../module/sheets/gear-availability.mjs";
import {saved,scene,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");
const row=(person,item)=>personalEquipmentRows(person,{id:"sheet",state:saved,actors:game.actors}).find(entry=>entry.id===item.id);
// The explanation a control's aria-describedby points at, without its label.
function explained(view,key) {
  const id=view.gearHelpFor[key];if(!id)return "";
  return view.gearHelp.find(entry=>entry.id===id).text.replace(/^.*? unavailable now: /,"");
}
async function sameRefusal(view,key,run,label) {
  const text=explained(view,key);
  assert.ok(text,`${label}: explained`);
  await assert.rejects(run(),error=>{assert.equal(error.message,text,label);return true;});
}
// Vests and backpacks are worn as they are added, to stay within the
// six-GE carrying limit (a carried vest is 6 GE, a carried backpack 5).
async function walker(presets=["vest"]) {
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  const items=[];
  for(const preset of presets) {
    await command("setupPersonal",p,{preset});const item=p.items.at(-1);items.push(item);
    if(item.system.kind==="personalVest"&&!p.items.some(other=>other.id!==item.id&&other.system.kind==="personalVest"&&other.system.wearMode==="worn"))await command("changeVest",p,{itemId:item.id,mode:"worn"});
    if(item.system.kind==="personalBackpack"&&!p.items.some(other=>other.id!==item.id&&other.system.kind==="personalBackpack"&&other.system.wearMode==="worn"))await command("changeBackpack",p,{itemId:item.id,mode:"worn"});
  }
  return {p,items};
}
const vestMode=(p,vest,mode)=>()=>command("changeVest",p,{itemId:vest.id,mode});
const packMode=(p,pack,mode)=>()=>command("changeBackpack",p,{itemId:pack.id,mode});
const visionMode=(p,item,mode)=>()=>command("wearPersonalVision",p,{itemId:item.id,mode});
const move=(p,item,packId)=>()=>command("movePersonalStorage",p,{itemId:item.id,packId});

test("ready gear controls get no explanations, and the commands go through",async()=>{
  const {p,items:[pack,vest,mask,pistol]}=await walker(["backpack","vest","nightMask","heavyPistol"]);await command("start");
  const only=(view,keys)=>assert.deepEqual(Object.keys(view.gearHelpFor).sort(),keys.sort());
  // Worn containers are already worn, and carrying either by hand would
  // overload this character; everything else is legal.
  only(row(p,vest),["worn","carried"]);only(row(p,pack),["worn","carried"]);only(row(p,mask),["carried"]);only(row(p,pistol),[]);
  assert.match(row(p,vest).gearHelp[0].text,/^Wear vest unavailable now: This vest is already in that position\.$/);
  await sameRefusal(row(p,vest),"worn",vestMode(p,vest,"worn"),"vest already worn");
  await sameRefusal(row(p,vest),"carried",vestMode(p,vest,"carried"),"carried vest overloads");
  await sameRefusal(row(p,pack),"worn",packMode(p,pack,"worn"),"backpack already worn");
  await sameRefusal(row(p,pack),"carried",packMode(p,pack,"carried"),"carried backpack overloads");
  assert.match(explained(row(p,pack),"carried"),/Make room in the carried load/);
  await move(p,pistol,vest.id)();
  await visionMode(p,mask,"worn")();
});

test("during setup, nothing is explained",async()=>{
  const {p,items:[vest]}=await walker();
  assert.deepEqual(gearRowHelp({sheetId:"sheet",person:p,item:vest,state:{...saved,active:false},actors:game.actors}),{gearHelp:[],gearHelpFor:{}});
});

for(const [label,set] of [
  ["firing action spent",p=>{p.system.lastFired=`${saved.id}:${saved.turn}`;}],
  ["sprinting",p=>{p.system.pedestrian.pace="sprint";}],
  ["busy getting up",p=>{p.system.pedestrian.standingUntil=1e9;}],
  ["not a participant",p=>{saved.participants=saved.participants.filter(uuid=>uuid!==p.uuid);}]
])test(`on foot, ${label} is explained for every position control with the service's refusal`,async()=>{
  const {p,items:[pack,vest,mask]}=await walker(["backpack","vest","gasMask"]);await command("start");set(p);
  const vestView=row(p,vest),packView=row(p,pack),maskView=row(p,mask);
  await sameRefusal(vestView,"carried",vestMode(p,vest,"carried"),`${label}: vest`);
  await sameRefusal(packView,"laidDown",packMode(p,pack,"laidDown"),`${label}: backpack`);
  await sameRefusal(maskView,"worn",visionMode(p,mask,"worn"),`${label}: face equipment`);
  assert.equal(vestView.gearHelp.length,1,"one shared sentence for both vest buttons");
  assert.match(vestView.gearHelp[0].text,/^Wear vest and Carry vest by hand unavailable now: /);
  assert.equal(packView.gearHelpFor.carried,packView.gearHelpFor.laidDown);
  assert.match(maskView.gearHelp[0].text,/^Wear face equipment and Remove face equipment unavailable now: /);
});

test("item-level refusals: armored vest over heavy armor and overlapping face equipment",async()=>{
  // The carried vest under worn impact armor is recorded directly: the setup
  // commands refuse to build this layering within the carrying limit.
  let p,vest;({p,items:[vest]}=await walker(["armoredVest"]));
  await command("start");vest.system.wearMode="carried";p.system.bodyArmorType="impact";
  await sameRefusal(row(p,vest),"worn",vestMode(p,vest,"worn"),"armored vest over impact armor");
  assert.equal(explained(row(p,vest),"worn"),"An armored vest cannot be worn over heavy or impact body armor.");
  resetGameplay();let masks;({p,items:masks}=await walker(["nightMask","gasMask"]));
  await command("wearPersonalVision",p,{itemId:masks[0].id,mode:"worn"});await command("start");
  await sameRefusal(row(p,masks[1]),"worn",visionMode(p,masks[1],"worn"),"overlapping face equipment");
});

test("a laid-down backpack: checks after reaching it are not predicted",async()=>{
  const {p,items:[pack,other]}=await walker(["backpack","backpack"]);
  await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});await command("changeBackpack",p,{itemId:other.id,mode:"worn"});await command("start");
  const view=row(p,pack);
  assert.equal(view.gearHelpFor.worn,undefined,"one worn backpack is checked after reaching the backpack, so it is not explained");
  await sameRefusal(view,"laidDown",packMode(p,pack,"laidDown"),"already laid down");
  await sameRefusal(row(p,other),"worn",packMode(p,other,"worn"),"already worn");
});

test("a second backpack carried by hand: one worn backpack is explained",async()=>{
  const {p,items:[,second]}=await walker(["backpack","backpack"]);await command("start");
  assert.equal(second.system.wearMode,"carried");
  await sameRefusal(row(p,second),"worn",packMode(p,second,"worn"),"one worn backpack");
  assert.equal(explained(row(p,second),"worn"),"This profile permits one worn backpack.");
});

test("Move equipment is explained only when every destination is refused, by destination when they differ",async()=>{
  let {p,items:[vest,pistol]}=await walker(["vest","heavyPistol"]);await command("start");
  assert.equal(row(p,pistol).gearHelpFor.move,undefined,"storing it in the worn vest is legal");
  // A vest-only move uses no firing action, so a spent one refuses nothing.
  p.system.lastFired=`${saved.id}:${saved.turn}`;
  assert.equal(row(p,pistol).gearHelpFor.move,undefined,"a spent firing action does not stop a vest move");
  await move(p,pistol,vest.id)();await move(p,pistol,"")();
  p.system.pedestrian.pace="sprint";
  const view=row(p,pistol);
  // Carried and ready (its current position) and the vest are both refused.
  const text=explained(view,"move");
  assert.match(text,/^Carried and ready: This item is already in that position\. Walker's vest|^Carried and ready: This item is already in that position\./);
  await assert.rejects(move(p,pistol,vest.id)(),error=>{assert.ok(text.includes(error.message),"the vest's refusal is listed");return true;});
  await assert.rejects(move(p,pistol,"")(),error=>{assert.ok(text.includes(error.message),"the current position's refusal is listed");return true;});
  // A laid-down backpack destination is never predicted refused past the encounter checks.
  resetGameplay();let pack;({p,items:[pack,pistol]}=await walker(["backpack","heavyPistol"]));
  await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});await command("start");
  assert.equal(row(p,pistol).gearHelpFor.move,undefined);
  p.system.lastFired=`${saved.id}:${saved.turn}`;
  const spent=explained(row(p,pistol),"move");
  assert.ok(spent.includes("This character has already used this turn's firing action."),spent);
  await assert.rejects(move(p,pistol,pack.id)(),/already used this turn's firing action/);
});

test("seated, vest and face-equipment changes need a recorded vehicle; the backpack needs an on-foot participant",async()=>{
  const p=driver("Seated wearer"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"backpack"});const pack=p.items.at(-1);await command("changeBackpack",p,{itemId:pack.id,mode:"worn"});
  await command("setupPersonal",p,{preset:"vest"});const vest=p.items.at(-1);await command("changeVest",p,{itemId:vest.id,mode:"worn"});
  await command("setupPersonal",p,{preset:"gasMask"});const mask=p.items.at(-1);
  await command("start");
  // Seated, the vest gets as far as the carried-load check.
  assert.equal(explained(row(p,vest),"carried"),"Make room in the carried load before moving this equipment.","a seated character passes the vest's encounter checks");
  await sameRefusal(row(p,vest),"carried",vestMode(p,vest,"carried"),"seated load");
  assert.equal(row(p,mask).gearHelpFor.worn,undefined,"and the face equipment");
  await sameRefusal(row(p,pack),"laidDown",packMode(p,pack,"laidDown"),"seated backpack");
  a.system.crew=a.system.crew.filter(member=>member.actorId!==p.id);p.system.seatedVehicle="";
  await sameRefusal(row(p,vest),"carried",vestMode(p,vest,"carried"),"no recorded vehicle");
  await sameRefusal(row(p,mask),"worn",visionMode(p,mask,"worn"),"no recorded vehicle: face equipment");
  assert.match(explained(row(p,vest),"carried"),/Record an available occupied vehicle before using a vest/);
});

test("the template links each gear control to its explanation and escapes it",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const [action,mode] of [["changeVest","worn"],["changeVest","carried"],["changeBackpack","worn"],["changeBackpack","laidDown"],["changeBackpack","carried"],["wearPersonalVision","worn"],["wearPersonalVision","carried"]])
    assert.match(template,new RegExp(`data-action="${action}"[^>]*data-mode="${mode}"\\{\\{#if gearHelpFor\\.${mode}\\}\\} aria-describedby="\\{\\{gearHelpFor\\.${mode}\\}\\}"\\{\\{/if\\}\\}>`),`${action} ${mode}`);
  assert.match(template,/data-action="movePersonalStorage"[^>]*\{\{#if gearHelpFor\.move\}\} aria-describedby="\{\{gearHelpFor\.move\}\}"\{\{\/if\}\}>/);
  assert.match(template,/\{\{#each gearHelp\}\}<p id="\{\{id\}\}" class="ba-action-unavailable" data-gear-unavailable>\{\{text\}\}<\/p>\{\{\/each\}\}/);
});
