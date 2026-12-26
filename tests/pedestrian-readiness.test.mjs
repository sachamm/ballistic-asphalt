// SPDX-License-Identifier: GPL-3.0-only
// The character sheet's explanations for on-foot controls (#36) are the
// pedestrian service's own refusals for the same saved state.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pedestrianControlsContext,rubbleOnScene} from "../module/sheets/pedestrian-availability.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,driver,token,command,scene,saved,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const PACES=[["run","Run"],["sprint","Sprint"],["stationary","Stay still"],["crawl","Crawl"],["rest","Rest"]].map(([value,label])=>({value,label}));
const help=(p,extra={})=>pedestrianControlsContext({sheetId:"sheet",person:p,state:saved,paces:PACES,...extra}).pedestrianHelp;
// Each control with the command it explains.
const commands={
  pace:p=>command("pedestrianPace",p,{pace:"stationary"}),
  step:p=>command("movePedestrian",p,{dx:1,dy:0}),
  finish:p=>command("finishPedestrianMove",p),
  prone:p=>command("dropProne",p),
  stand:p=>command("standUp",p),
  climb:p=>command("climbDitch",p)
};
async function sameRefusal(p,key,label) {
  const text=help(p)[key].text;
  assert.ok(text,`${label}: ${key} is explained`);
  await assert.rejects(commands[key](p),error=>{assert.equal(error.message,text,`${label}: ${key}`);return true;});
}
async function walker({start=true}={}) {
  const p=driver("Walker");p.system.pedestrian={pace:"run",speed:5};game.actors.push(p);token(p,100,400,0);canvas.scene=scene;
  if(start)await command("start");
  return p;
}

test("a ready pedestrian gets no explanations (a standing one is told it already stands), and each command goes through",async()=>{
  const p=await walker();
  assert.deepEqual(Object.values(help(p)).map(entry=>entry.text),["","","","","This character is already standing.","","",""]);
  assert.deepEqual(Object.keys(help(p)),["pace","step","finish","prone","stand","climb","climbObject","jump"]);
  assert.equal(help(p).step.id,"sheet-pedestrian-step-unavailable");
  await commands.pace(p);await commands.prone(p);
  assert.equal(help(p).stand.text,"");await commands.stand(p);
  resetGameplay();const q=await walker();await commands.step(q);await commands.finish(q);
});

for(const [label,set] of [
  ["unconscious",p=>{p.system.health.value=1;}],
  ["a pending door or boarding action",p=>{p.system.boarding={encounter:saved.id};}],
  ["a pending personal equipment action",p=>{p.system.personalOperation={encounter:saved.id,owner:p.uuid,at:phaseStamp(saved)+5};}]
])test(`${label} explains every on-foot control with the service's refusal`,async()=>{
  for(const key of Object.keys(commands)) {
    resetGameplay();const p=await walker();set(p);
    if(key==="stand")p.system.pedestrian.prone=true;
    await sameRefusal(p,key,label);
  }
});

test("a pedestrian outside the encounter is told to join it first",async()=>{
  const p=await walker({start:false});
  const other=driver("Other");game.actors.push(other);token(other,400,400,0);await command("start");
  saved.participants=saved.participants.filter(uuid=>uuid!==p.uuid);
  for(const key of Object.keys(commands))await sameRefusal(p,key,"not a participant");
});

test("Stand up explains standing, getting up, resting and irritant exposure",async()=>{
  let p=await walker();
  await sameRefusal(p,"stand","standing");
  assert.equal(help(p).stand.text,"This character is already standing.");
  resetGameplay();p=await walker();await commands.prone(p);await commands.stand(p);
  // Getting up is still under way; pace and the standing command both explain it.
  await sameRefusal(p,"stand","getting up");await sameRefusal(p,"pace","getting up");
  resetGameplay();p=await walker();Object.assign(p.system.pedestrian,{prone:true,pace:"rest",sprintPhases:4,restPhases:0});
  await sameRefusal(p,"stand","resting");await sameRefusal(p,"prone","resting");
  assert.equal(help(p).pace.text,"","resting can still choose Rest");
  resetGameplay();p=await walker();p.system.pedestrian.prone=true;p.system.personalEffects={...p.system.personalEffects,gasSevere:300};
  const offered=PACES.filter(pace=>!["run","sprint"].includes(pace.value));
  await sameRefusal(p,"stand","irritant");
  assert.equal(help(p).stand.text,"Irritant exposure permits only crawling or remaining prone.");
  assert.equal(pedestrianControlsContext({sheetId:"s",person:p,state:saved,paces:offered}).pedestrianHelp.pace.text,"");
});

test("Set pace is explained only when every offered pace is refused; different refusals are listed by pace",async()=>{
  const p=await walker();
  await commands.step(p);
  await sameRefusal(p,"pace","moved this phase");
  assert.equal(help(p).pace.text,"Choose pace before moving in this phase.");
  // Fired this turn too: moving paces wait for next turn, the others for the next phase.
  p.system.lastFired=`${saved.id}:${saved.turn}`;
  assert.equal(help(p).pace.text,"No pace can be set now. Run: Movement resumes next turn after firing. Sprint: Movement resumes next turn after firing. Stay still: Choose pace before moving in this phase. Crawl: Movement resumes next turn after firing. Rest: Choose pace before moving in this phase.");
  for(const pace of ["run","stationary"])await assert.rejects(command("pedestrianPace",p,{pace,speed:5}),new RegExp(pace==="run"?"after firing":"before moving"));
  // Fired, but not moved: staying still is still possible, so nothing is said.
  resetGameplay();const q=await walker();q.system.lastFired=`${saved.id}:${saved.turn}`;
  assert.equal(help(q).pace.text,"");await commands.pace(q);
});

test("a used-up allowance explains the steps, except on a scene with rubble",async()=>{
  const p=await walker();
  await command("pedestrianPace",p,{pace:"stationary"});
  await sameRefusal(p,"step","no allowance");
  assert.equal(help(p).step.text,"No quarter-inch step remains this phase.");
  assert.equal(help(p,{rubbleOnScene:true}).step.text,"");
  assert.equal(help(p).finish.text,"");
});

test("outside an encounter, or seated, nothing is explained",async()=>{
  const p=await walker({start:false});
  assert.deepEqual(Object.values(help(p)).map(entry=>entry.text),["","","","","","","",""]);
  await command("start");p.system.onFoot=false;
  assert.deepEqual(Object.values(help(p)).map(entry=>entry.text),["","","","","","","",""]);
});

test("the template describes each control by its explanation and escapes it",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const [key,action] of [["pace","pedestrianPace"],["prone","dropProne"],["stand","standUp"],["finish","finishPedestrianMove"],["climb","climbDitch"]]) {
    assert.match(template,new RegExp(`data-action="${action}"\\{\\{#if pedestrianHelp\\.${key}\\.text\\}\\} aria-describedby="\\{\\{pedestrianHelp\\.${key}\\.id\\}\\}"`));
    assert.match(template,new RegExp(`<p id="\\{\\{pedestrianHelp\\.${key}\\.id\\}\\}" class="ba-action-unavailable" data-pedestrian-unavailable="${key}">\\{\\{pedestrianHelp\\.${key}\\.label\\}\\} unavailable now: \\{\\{pedestrianHelp\\.${key}\\.text\\}\\}</p>`));
  }
  assert.match(template,/data-action="movePedestrian" data-dx="\{\{dx\}\}" data-dy="\{\{dy\}\}"\{\{#if \.\.\/pedestrianHelp\.step\.text\}\} aria-describedby="\{\{\.\.\/pedestrianHelp\.step\.id\}\}"/);
  assert.match(template,/data-pedestrian-unavailable="step">\{\{pedestrianHelp\.step\.label\}\} unavailable now: \{\{pedestrianHelp\.step\.text\}\}/);
  assert.doesNotMatch(template,/\{\{\{pedestrianHelp/);
});

test("the sheet's rubble lookup reads the counter's scene; no counter or unreadable Regions count as rubble",async()=>{
  const p=await walker(),counter=p.getActiveTokens(false,true)[0];
  const region=(name,terrain)=>{const document=new RegionDocument();document.name=name;document.documentName="Region";Object.assign(document.source,{name,shapes:[{type:"rectangle",x:2000,y:2000,width:100,height:100,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain}}});scene.regions.push(document);return document;};
  assert.equal(rubbleOnScene(counter),false,"no Regions");
  region("Ford",{kind:"water",depthFeet:1});
  assert.equal(rubbleOnScene(counter),false,"other terrain only");
  region("Collapsed store",{kind:"rubble"});
  assert.equal(rubbleOnScene(counter),true);
  assert.equal(rubbleOnScene(null),true,"no counter");
  assert.equal(rubbleOnScene({parent:{get regions(){throw new Error("unreadable");}}}),true,"unreadable Regions");
});
