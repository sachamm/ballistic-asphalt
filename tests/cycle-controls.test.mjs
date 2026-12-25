// SPDX-License-Identifier: GPL-3.0-only
// Issue #36: jettisoning a sidecar and checking blades against a passed
// pedestrian worked by command only. These tests hold the new sheet controls
// and their explanations to the two services' own behavior.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sidecarJettisonOffered,sidecarJettisonBlocker,bladeKind,bladePassOffered,bladePassBlocker} from "../module/rules/cycle-command-readiness.mjs";
import {cycleControlsContext} from "../module/sheets/cycle-controls.mjs";
import {CYCLE_ACCESSORIES} from "../module/data/equipment.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// The explanation's reason must be the service's own refusal for the same state.
async function sameRefusal(explained,run,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
}
// A 60 mph sidecar cycle with a jettison joining and cycle blades, beside a pedestrian.
async function sidecarCycle({start=true,moved=true}={}) {
  const rider=driver("Rider"),ped=driver("Walker"),cycle=vehicle("Sidecar bike",rider);
  ped.system.pedestrian={pace:"stationary"};ped.system.bodyArmor={value:20,max:20};
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"improved",sidecarArmorType:"plastic"};
  for(const face of ["left","right","top","underbody"])cycle.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  cycle.system.armor.front={value:10,max:10,metal:0,metalMax:0};cycle.system.armor.rear={value:10,max:10,metal:0,metalMax:0};
  Object.assign(cycle.system,{speed:60,handling:3,handlingClass:3});
  await cycle.createEmbeddedDocuments("Item",[structuredClone(CYCLE_ACCESSORIES.jettisonJoining),structuredClone(CYCLE_ACCESSORIES.cycleBlades)]);
  await command("build",cycle);
  game.actors.push(rider,ped,cycle);token(cycle,200,500,0);const walker=token(ped,250,300,0);canvas.scene=scene;
  if(start)await command("start");
  if(start&&moved){await command("move",cycle,{kind:"straight",distance:1});await command("move",cycle,{kind:"straight",distance:1});}
  const joining=cycle.items.find(item=>item.system.kind==="jettisonJoining"),blades=cycle.items.find(item=>item.system.kind==="cycleBlades");
  return {rider,ped,cycle,walker,joining,blades,
    jettison:()=>command("jettisonSidecar",cycle,{}),
    pass:()=>command("cycleBladePass",cycle,{targetUuid:walker.uuid}),
    why:()=>sidecarJettisonBlocker({vehicle:cycle,items:cycle.items,state:saved,firer:rider}),
    blade:()=>bladePassBlocker({vehicle:cycle,items:cycle.items,state:saved})};
}

test("the gap: neither command had a handler or control, and both now do",()=>{
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8"),template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(sheet,/\n        jettisonSidecar: function\(\) \{return this\._command\("jettisonSidecar",\{person:this\._input\("firer"\)\}\);\},/);
  assert.match(sheet,/\n        cycleBladePass: function\(\) \{return this\._command\("cycleBladePass",\{targetUuid:/);
  // The blade check names its counter and its map target the way a collision does.
  assert.match(sheet,/\["move","attack","collision","cycleBladePass",/);assert.match(sheet,/"collision","cycleBladePass","door",/);
  for(const [action,block] of [["jettisonSidecar","sidecarJettison"],["cycleBladePass","bladePass"]]) {
    assert.match(template,new RegExp(`\\{\\{#with ${block}\\}\\}<section class="ba-panel" aria-labelledby="\\{\\{headingId\\}\\}"[^>]*><h2 id="\\{\\{headingId\\}\\}">`),`${block} is a labelled region`);
    assert.match(template,new RegExp(`\\{\\{#if unavailable\\}\\}<p id="\\{\\{helpId\\}\\}" class="ba-action-unavailable"[^>]*>[^<]*\\{\\{unavailable\\}\\}</p>\\{\\{/if\\}\\}<div class="ba-buttons"><button type="button" data-action="${action}"\\{\\{#if unavailable\\}\\} aria-describedby="\\{\\{helpId\\}\\}"\\{\\{/if\\}\\}>`),`${action} is a native button tied to its explanation`);
  }
  assert.doesNotMatch(template,/\{\{\{unavailable\}\}\}/);
  // The panels show equipment and crew state, so only a viewer allowed to inspect the vehicle gets them.
  assert.match(sheet,/\.\.\.\(vehicle&&this\._rulesSupported&&inspector\?cycleControlsContext\(/);
});

test("a ready cycle shows no explanations and both commands succeed",async()=>{
  const f=await sidecarCycle();
  assert.equal(sidecarJettisonOffered(f.cycle,f.cycle.items),true);assert.equal(bladePassOffered(f.cycle,f.cycle.items),true);
  assert.equal(f.blade(),null);assert.match(await f.pass(),/3 damage queued/);
  assert.equal(f.why(),null);assert.match(await f.jettison(),/sidecar jettisoned at 60 mph/);
  // Once it is gone the panel is no longer offered, and the service agrees.
  assert.equal(sidecarJettisonOffered(f.cycle,f.cycle.items),false);
  await sameRefusal(f.why(),f.jettison,"already jettisoned");
});

test("Jettison sidecar explanations are the service's refusals",async()=>{
  const cases=[
    ["destroyed cycle",f=>{f.cycle.system.destroyed=true;},null],
    ["broken joining",f=>{f.joining.system.durability.value=0;},/between encounters/],
    ["rider out",f=>{f.rider.system.health.value=1;},/conscious/],
    ["rider already fired",f=>{f.rider.system.lastFired=`${saved.id}:${saved.turn}`;},/next turn/],
  ];
  for(const [label,arrange,remedy] of cases) {
    resetGameplay();const f=await sidecarCycle();arrange(f);
    const explained=f.why();await sameRefusal(explained,f.jettison,label);
    if(remedy)assert.match(explained.remedy,remedy,`${label}: says what would help`);
  }
  resetGameplay();const idle=await sidecarCycle({start:false});
  await sameRefusal(idle.why(),idle.jettison,"no encounter");
  // With no crew record the service's crew lookup refuses, as explained.
  resetGameplay();const g=await sidecarCycle();g.cycle.system.crew=[];
  await sameRefusal(sidecarJettisonBlocker({vehicle:g.cycle,items:g.cycle.items,state:saved,firer:null}),g.jettison,"no crew");
  // Left undefined, the crew checks wait for the command.
  assert.equal(sidecarJettisonBlocker({vehicle:g.cycle,items:g.cycle.items,state:saved}),null);
});

test("blade check explanations are the service's refusals, for cycle and body blades",async()=>{
  // While movement is still due the service asks for it first; the explanation
  // already says the vehicle has to move. Both refuse.
  let f=await sidecarCycle({moved:false});
  assert.match(f.blade().reason,/must move past the pedestrian/);await assert.rejects(f.pass(),/still has movement to resolve/);
  // A stopped cycle has no movement due and none recorded, and the service gives the explained refusal itself.
  resetGameplay();f=await sidecarCycle({start:false});f.cycle.system.speed=0;await command("start");
  await sameRefusal(f.blade(),f.pass,"did not move this phase");
  resetGameplay();f=await sidecarCycle();f.cycle.system.destroyed=true;await sameRefusal(f.blade(),f.pass,"destroyed");
  resetGameplay();f=await sidecarCycle();f.blades.system.durability.value=0;await sameRefusal(f.blade(),f.pass,"broken blades");
  resetGameplay();f=await sidecarCycle();f.cycle.system.speed=15;await sameRefusal(f.blade(),f.pass,"too slow");
  resetGameplay();f=await sidecarCycle({start:false});await sameRefusal(f.blade(),f.pass,"no encounter");
  // A car uses body blades, with the service's own wording.
  resetGameplay();
  const p=driver("Pilot"),ped=driver("Walker"),car=vehicle("Bladed car",p);ped.system.pedestrian={pace:"stationary"};
  await command("preset",car,{preset:"bodyBlades"});car.system.speed=60;game.actors.push(p,ped,car);
  token(car,200,500,0);const walker=token(ped,237.5,312.5,0);canvas.scene=scene;await command("start");
  assert.deepEqual([bladeKind(car).kind,bladeKind(car).title,bladePassOffered(car,car.items),sidecarJettisonOffered(car,car.items)],["bodyBlades","Body blades",true,false]);
  const why=()=>bladePassBlocker({vehicle:car,items:car.items,state:saved}),pass=()=>command("cycleBladePass",car,{targetUuid:walker.uuid});
  assert.match(why().reason,/vehicle must move past the pedestrian .* body blades/);await assert.rejects(pass(),/still has movement to resolve/);
  await command("move",car,{kind:"straight",distance:1});await command("move",car,{kind:"straight",distance:1});
  assert.equal(why(),null);assert.match(await pass(),/body blades -> .*\(hit\)/);
});

test("a path from an earlier phase, or movement the GM waived, is not a pass this phase",async()=>{
  let f=await sidecarCycle();assert.equal(f.blade(),null);
  const earlier=structuredClone(f.cycle.system.turnState);assert.ok(earlier.trace.length>1,"the move recorded a path");
  f.cycle.system.turnState={...earlier,phase:`${saved.id}:${saved.turn}:${saved.phase-1}`};
  // Nothing is due any more in this phase, so the service reaches the check itself.
  f.cycle.system.speed=0;await sameRefusal(f.blade(),f.pass,"only an earlier phase's path");
  // All of the phase's movement waived: the counter never moved.
  resetGameplay();f=await sidecarCycle({moved:false});await command("skipMovement",f.cycle);
  await sameRefusal(f.blade(),f.pass,"movement waived");
  await command("skipMovement",f.cycle);await sameRefusal(f.blade(),f.pass,"waived twice");
  // Part of it moved, the rest waived: that is still a pass.
  resetGameplay();f=await sidecarCycle({moved:false});await command("move",f.cycle,{kind:"straight",distance:1});
  await command("skipMovement",f.cycle);assert.equal(f.blade(),null);
});

test("the sheet view offers each panel only for fitted equipment in an encounter, with unique ids",async()=>{
  const f=await sidecarCycle({moved:false});
  const view=cycleControlsContext({sheetId:"sheet-1",vehicle:f.cycle,items:f.cycle.items,state:saved,crew:[f.rider]});
  assert.deepEqual(view.sidecarJettison,{headingId:"sheet-1-sidecar-jettison-heading",unavailable:"",helpId:""});
  assert.equal(view.bladePass.title,"Cycle blades");assert.equal(view.bladePass.blades,"cycle blades");
  assert.match(view.bladePass.unavailable,/^The cycle must move past the pedestrian in the current phase to strike with cycle blades\. Move this phase/);
  assert.equal(view.bladePass.helpId,"sheet-1-blade-pass-unavailable");assert.notEqual(view.bladePass.headingId,view.sidecarJettison.headingId);
  // One crew member is explained; with several, the Firer choice is checked when sent.
  f.rider.system.health.value=1;
  assert.match(cycleControlsContext({sheetId:"sheet-1",vehicle:f.cycle,items:f.cycle.items,state:saved,crew:[f.rider]}).sidecarJettison.unavailable,/^This crew member cannot act\./);
  assert.equal(cycleControlsContext({sheetId:"sheet-1",vehicle:f.cycle,items:f.cycle.items,state:saved,crew:[f.rider,f.ped]}).sidecarJettison.unavailable,"");
  // Outside an encounter, or for a vehicle not in it, neither panel is shown.
  assert.deepEqual(cycleControlsContext({sheetId:"sheet-1",vehicle:f.cycle,items:f.cycle.items,state:{...saved,active:false},crew:[f.rider]}),{sidecarJettison:null,bladePass:null});
  assert.deepEqual(cycleControlsContext({sheetId:"sheet-1",vehicle:f.cycle,items:f.cycle.items,state:{...saved,participants:[]},crew:[f.rider]}),{sidecarJettison:null,bladePass:null});
  // A vehicle with neither item gets neither panel.
  const plain=vehicle("Plain",driver("Other"));
  assert.deepEqual(cycleControlsContext({sheetId:"s",vehicle:plain,items:plain.items,state:{...saved,participants:[plain.uuid]}}),{sidecarJettison:null,bladePass:null});
});

test("the explanations read records without changing them",async()=>{
  const f=await sidecarCycle();
  const before=JSON.stringify([f.cycle.system,f.cycle.items.map(item=>item.system),f.rider.system,saved]);
  f.why();f.blade();cycleControlsContext({sheetId:"s",vehicle:f.cycle,items:f.cycle.items,state:saved,crew:[f.rider]});
  assert.equal(JSON.stringify([f.cycle.system,f.cycle.items.map(item=>item.system),f.rider.system,saved]),before);
});
