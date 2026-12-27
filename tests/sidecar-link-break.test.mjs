// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 53: a link between a cycle weapon and a sidecar weapon breaks when
// the sidecar comes loose and must be replaced. p. 58: a type-limited aid is set
// to one weapon type in one position; a sidecar's mounts are its own.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,CYCLE_ACCESSORIES} from "../module/data/equipment.mjs";
import {aimingBonus,planAimingAssignment,sidecarSpanningLinks,sidecarLossUpdates,brokenLink,weaponType,BROKEN_LINK_MESSAGE} from "../module/rules/equipment.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
import {fireLinkBlocker} from "../module/rules/link-readiness.mjs";
import {scene,saved,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());

const weapon=(id,onSidecar=false,kind="oil",mount="rear")=>({id,type:"weapon",system:{kind,mount,onSidecar,location:"equipment",durability:{value:1,max:1}}});
const link=(id,linkMembers,kind="weaponLink")=>({id,type:"component",system:{kind,linkMembers,location:"equipment",durability:{value:1,max:1}}});

test("only links that join cycle and sidecar weapons span the sidecar, through nesting too",()=>{
  const items=[weapon("a"),weapon("b"),weapon("c",true),weapon("d",true),link("cycle",["a","b"]),link("side",["c","d"]),link("both",["a","c"]),link("outer",["cycle","side"],"smartLink"),link("loop",["loop","a"])];
  assert.deepEqual(sidecarSpanningLinks(items),["both","outer"]);
});

async function bike() {
  const rider=driver("Rider"),cycle=vehicle("Bike",rider);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"improved",sidecarArmorType:"plastic"};
  for(const face of ["left","right","top","underbody"])cycle.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  for(const face of ["front","rear"])cycle.system.armor[face]={value:10,max:10,metal:0,metalMax:0};
  Object.assign(cycle.system,{speed:0,handling:3,handlingClass:3});
  const part=(preset,system={})=>{const data=structuredClone(preset);Object.assign(data.system,system);return data;};
  await cycle.createEmbeddedDocuments("Item",[part(PRESETS.smoke),part(PRESETS.smoke),part(PRESETS.smoke,{onSidecar:true}),part(CYCLE_ACCESSORIES.jettisonJoining),part(PRESETS.weaponLink),part(PRESETS.weaponLink)]);
  const [own1,own2,side,,spanning,kept]=cycle.items.contents;
  await command("configureLink",cycle,{itemId:spanning.id,members:[own1.id,side.id]});
  await command("configureLink",cycle,{itemId:kept.id,members:[own1.id,own2.id]});
  await command("build",cycle);
  game.actors.push(rider,cycle);token(cycle,200,500,0);canvas.scene=scene;
  return {rider,cycle,own1,own2,side,spanning,kept};
}

test("jettisoning breaks the spanning link in the vehicle update that drops the sidecar, and it stays broken",async()=>{
  const {rider,cycle,own1,own2,side,spanning,kept}=await bike();
  await command("start");
  const updates=[],update=cycle.update.bind(cycle);
  cycle.update=async change=>{updates.push(change);return update(change);};
  await command("jettisonSidecar",cycle,{});
  cycle.update=update;
  const drop=updates.find(change=>change["system.sidecar.attached"]===false);
  assert.deepEqual(drop.items.map(item=>item._id),[spanning.id],"one update detaches the sidecar and breaks its link");
  assert.equal(brokenLink(spanning),true);
  assert.equal(spanning.system.durability.max,1);
  assert.deepEqual(kept.system.linkMembers,[own1.id,own2.id]);
  assert.equal(kept.system.durability.value,1);
  await command("end");
  await command("build",cycle);
  assert.equal(cycle.system.sidecar.attached,true);
  await assert.rejects(command("configureLink",cycle,{itemId:spanning.id,members:[own1.id,side.id]}),{message:BROKEN_LINK_MESSAGE});
  rider.system.skills={...rider.system.skills,mechanic:3};
  // A repair fits a new link and is paid for (Classic p. 41); nothing less mends it.
  await assert.rejects(command("service",cycle,{operation:"repair",target:spanning.id,person:rider.id,tools:"garage"}),/Repair parts require \$50/);
  await assert.rejects(command("service",cycle,{operation:"juryRig",target:spanning.id,person:rider.id,tools:"garage"}),{message:BROKEN_LINK_MESSAGE});
  assert.equal(spanning.system.durability.value,0);
});

test("a cancelled detachment leaves the link whole",async()=>{
  const {cycle,own1,side,spanning}=await bike();
  await command("start");
  const update=cycle.update.bind(cycle);
  cycle.update=async change=>{if(change["system.sidecar.attached"]===false)throw new Error("refused");return update(change);};
  await assert.rejects(command("jettisonSidecar",cycle,{}),/refused/);
  assert.deepEqual(spanning.system.linkMembers,[own1.id,side.id]);
  assert.equal(spanning.system.durability.value,1);
});

test("the sheet explains a broken link by its replacement, and an ordinary disabled link as before",()=>{
  const vehicle={destroyed:false,power:{value:10}},broken=link("x",[]);Object.assign(broken.system,{linkBroken:true});broken.system.durability.value=0;
  const disabled=link("y",["a","b"]);disabled.system.durability.value=0;
  assert.equal(fireLinkBlocker({link:broken,items:[broken],vehicle,state:{}}).remedy,BROKEN_LINK_MESSAGE);
  // Damage to a link that never had members, or lost them, doesn't mark it broken.
  const empty=link("z",[]);empty.system.durability.value=0;
  assert.equal(brokenLink(empty),false);
  const service=(item)=>serviceBlocker({vehicle:{isOwner:true,testUserPermission:()=>true},user:{isGM:true},active:false,operation:"juryRig",target:item.id,tools:"garage",items:[item],system:{service:{}},mechanic:{type:"driver",system:{health:{value:3,max:3},skills:{mechanic:3}},items:[]}});
  assert.equal(service(broken)?.reason,BROKEN_LINK_MESSAGE);
  assert.notEqual(service(empty)?.reason,BROKEN_LINK_MESSAGE);
  assert.match(fireLinkBlocker({link:disabled,items:[disabled],vehicle,state:{}}).remedy,/Repair the link/);
});

test("a type-limited aid set to a cycle mount doesn't aid the same weapon on the sidecar, or the reverse",()=>{
  const gun=(id,onSidecar)=>({id,type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"front",location:"equipment",onSidecar}});
  const body=gun("body",false),side=gun("side",true),crew=[{actorId:"r",role:"driver"}];
  const aid={id:"aid",type:"component",system:{kind:"singleComputer",location:"equipment",capacity:1,durability:{value:1,max:1}}};
  const bonus=(items,target)=>aimingBonus({items,crew,personId:"r",weapon:target});
  for(const [chosen,other,mount] of [[body,side,"front"],[side,body,"sidecar front"]]) {
    const {update}=planAimingAssignment([aid,body,side],crew,{itemId:"aid",person:"r",weaponId:chosen.id});
    assert.equal(update["system.aimingMount"],mount);
    const set={...aid,system:{...aid.system,...Object.fromEntries(Object.entries(update).map(([key,value])=>[key.slice(7),value]))}};
    assert.equal(bonus([set,body,side],chosen),1);
    assert.equal(bonus([set,body,side],other),0);
  }
  // Saved before sidecar positions were told apart: a bare mount, set up with the sidecar gun.
  const legacy={...aid,system:{...aid.system,aimingPosition:"driver",assignedCrew:"r",assignedWeapon:"side",aimingWeaponType:weaponType(side.system),aimingMount:"front"}};
  assert.equal(bonus([legacy,body,side],side),1);
  assert.equal(bonus([legacy,body,side],body),0);
  // Losing the sidecar saves that position, so the aid doesn't move to the cycle's gun.
  assert.deepEqual(sidecarLossUpdates([legacy,body,side]),[{_id:"aid",system:{aimingMount:"sidecar front"}}]);
  assert.equal(bonus([{...legacy,system:{...legacy.system,aimingMount:"sidecar front"}},body],body),0);
});

// Classic p. 58 aids work for their crew position; one mounted on a sidecar goes with it.
const aid=onSidecar=>({name:"Aid",type:"component",system:{...structuredClone(PRESETS.aimComputer.system),location:"equipment",onSidecar,aimingPosition:"driver"}});
const plant=()=>({name:"Plant",type:"component",system:{kind:"plant",location:"equipment",durability:{value:10,max:10}}});
const loseSidecar=a=>{a.system.design={...a.system.design,sidecar:"heavySidecar"};a.system.sidecar={attached:false,side:"right"};};

test("the grenade launcher gets no bonus from an aid on a lost sidecar",async()=>{
  const bonus=async onSidecar=>{
    resetGameplay();
    const rider=driver("Rider"),bike=vehicle("Bike",rider);game.actors.push(rider,bike);
    await bike.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher),plant(),aid(onSidecar)]);
    const launcher=bike.items.find(item=>item.system.kind==="grenadeLauncher");
    token(bike,0,500,0);canvas.scene=scene;
    await command("loadGrenadeLauncher",bike,{itemId:launcher.id,rounds:["smoke:impact"]});
    await command("start");loseSidecar(bike);
    await command("fireGrenadeLauncher",bike,{itemId:launcher.id,x:0.25,y:2});
    return saved.grenades[0].modifiers.computer;
  };
  assert.equal(await bonus(false),1);
  assert.equal(await bonus(true),0);
});

test("an area sweep gets no bonus from an aid on a lost sidecar",async()=>{
  // The lowest 2d6 total hitting both pedestrians.
  const threshold=async onSidecar=>{
    for(let total=2;total<=12;total++) {
      resetGameplay();
      const rider=driver("Rider"),peds=[driver("P1"),driver("P2")],bike=vehicle("Bike",rider);
      for(const p of peds)Object.assign(p.system,{pedestrian:{pace:"stationary"},bodyArmor:{value:20,max:20}});
      bike.system.power={value:50,max:50};
      await bike.createEmbeddedDocuments("Item",[plant(),structuredClone(PRESETS.laser),aid(onSidecar)]);
      game.actors.push(rider,...peds,bike);token(bike,0,500,0);const targets=peds.map((p,i)=>token(p,30*i,200,0).uuid);canvas.scene=scene;
      await command("start");loseSidecar(bike);
      globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?total:6;this.dice=[{results:[{result:this.total}]}];return this;}};
      if(/2\/2 hits/.test(await command("areaSweep",bike,{itemId:bike.items.find(item=>item.system.kind==="laser").id,targetUuids:targets})))return total;
    }
  };
  const aided=await threshold(false);
  assert.equal(await threshold(true),aided+1);
});
