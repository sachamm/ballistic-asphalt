// SPDX-License-Identifier: GPL-3.0-only
// The awards proposed after a fight, the GM's corrections, and recording them (issue #590).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,vehicle,token,gun,command,phases,scene,saved,setSaved,setRuleset,owner} from "./support/gameplay-fixture.mjs";
import {proposeAwards,recordedCorrections,correctionsFrom} from "../module/rules/fight-proposal.mjs";
import {confirmedKills} from "../module/rules/fight-record.mjs";
import {fightReports,currentReport} from "../module/services/fight-awards.mjs";
import {fightAwardsView} from "../module/sheets/fight-awards-view.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {driverTemplates} from "./support/driver-templates.mjs";
beforeEach(resetGameplay);

const by=(vehicle,person)=>({vehicle,person,skill:"gunnery",hand:false});
const car=(id,crew,more={})=>({id,name:id,side:"",crew,driver:{person:crew[0],skill:"driving"},gunners:[],out:null,left:false,working:true,salvageable:false,foe:null,...more});
const body=(id,more={})=>({id,name:id,side:"",prestige:0,kills:0,hurt:false,dead:false,death:"ordinary",onFoot:false,footAttack:false,out:null,left:false,quit:false,foot:false,foe:null,...more});
const report=(more={})=>({id:"f1",scene:"Pit",kind:"arena",crewDie:2,vehicles:[car("A",["ann"],{gunners:["ann"]}),car("B",["bob"],{working:false,salvageable:true,foe:by("A","ann"),out:{reason:"helpless",by:{...by("A","ann"),driver:{person:"ann",skill:"driving"},crew:["ann"]}}})],people:[body("ann"),body("bob")],attacks:[{from:"A",to:"B"}],...more});
const row=(proposal,id)=>proposal.people.find(entry=>entry.id===id);
const change=(facts,edit)=>{const corrections=recordedCorrections(facts);edit(corrections);return corrections;};

test("with no correction the proposal is what the facts earn",()=>{
  const facts=report(),plain=proposeAwards(facts);
  assert.deepEqual(row(plain,"ann").totals,{prestige:5,general:4,specific:{driving:2,gunnery:2}});
  assert.deepEqual(proposeAwards(facts,recordedCorrections(facts)),plain);
});

test("a road fight goes by the saved crew roll, unless the GM says",()=>{
  const facts=report({kind:"road"});
  assert.equal(proposeAwards(facts).counts,true);
  assert.equal(proposeAwards(facts,{chance:1}).counts,false);
  assert.equal(proposeAwards(facts,{seen:"no"}).counts,false);
  const unrolled=report({kind:"road",crewDie:null});
  assert.equal(proposeAwards(unrolled).counts,false);assert.equal(proposeAwards(unrolled,{seen:"yes"}).counts,true);
  assert.throws(()=>proposeAwards(unrolled,{seen:"roll"}),/No TV crew roll/);
});

test("a corrected result changes every award that hangs on it",()=>{
  const facts=report();
  const away=proposeAwards(facts,change(facts,edit=>{edit.vehicles[1].result="escaped";}));
  assert.equal(row(away,"ann").kills,0);assert.equal(row(away,"ann").winner,true);
  assert.deepEqual(row(away,"ann").totals.specific,{driving:1,gunnery:1});
  // A surrender with nothing recorded goes to the last foe that struck.
  const standing=report();standing.vehicles[1].out=null;
  const gaveUp=proposeAwards(standing,change(standing,edit=>{edit.vehicles[1].result="surrendered";}));
  assert.equal(row(gaveUp,"ann").kills,1);assert.equal(row(gaveUp,"bob").totals.prestige,0);
  // Nobody gets the credit when the GM says so.
  assert.equal(row(proposeAwards(facts,change(facts,edit=>{edit.vehicles[1].by="";})),"ann").kills,0);
  assert.throws(()=>proposeAwards(facts,change(facts,edit=>{edit.vehicles[1].by="nobody";})),/Choose who gets the credit/);
});

test("sides given to vehicles hold for their crews",()=>{
  const facts=report({vehicles:[...report().vehicles,car("C",["cat"])],people:[...report().people,body("cat")],attacks:[{from:"A",to:"B"},{from:"C",to:"B"}]});
  assert.equal(proposeAwards(facts).winner,null);
  const allied=proposeAwards(facts,change(facts,edit=>{edit.vehicles[0].side="red";edit.vehicles[2].side="red";}));
  assert.equal(allied.winner,"red");assert.equal(row(allied,"cat").winner,true);
});

test("a line left out, a judged award, the table's vote and an adjustment",()=>{
  const facts=report(),kill=row(proposeAwards(facts),"ann").lines.find(line=>line.key==="kill");
  const proposal=proposeAwards(facts,{dropped:[{person:"ann",ref:kill.ref}],extra:[{person:"ann",key:"mission",amount:5},{person:"ann",key:"table",amount:3},{person:"bob",key:"adjust",type:"specific",skill:"gunnery",amount:1}]});
  assert.deepEqual(row(proposal,"ann").totals,{prestige:6,general:9,specific:{driving:2,gunnery:2}});assert.equal(row(proposal,"ann").kills,0);
  assert.equal(row(proposal,"bob").totals.specific.gunnery,1);
  assert.throws(()=>proposeAwards(facts,{extra:[{person:"ann",key:"mission",amount:4}]}),/mission/i);
  assert.throws(()=>proposeAwards(facts,{extra:[{person:"ann",key:"table",amount:4}]}),/vote/);
  assert.throws(()=>proposeAwards(facts,{extra:[{person:"zed",key:"table",amount:1}]}),/people of this fight/);
});

test("the form shows the corrections and reads them back",()=>{
  const facts=report(),view=fightAwardsView(facts,{});
  assert.match(view.people[0].totals,/^prestige \+5, \+4 general, \+2 Driving, \+2 Gunnery, 1 confirmed kill$/);
  const ref=view.people[0].lines.find(line=>line.text.startsWith("Beat B")).ref;
  const read=correctionsFrom(facts,{kind:"road",seen:"yes","vehicle.1.result":"destroyed","vehicle.1.side":"blue",[`keep.0.${ref}`]:false,"judged.0.bravery":true,"judged.0.mission":"","table.1":"2","adjust.0.general":"-1","adjust.0.specific":0,"adjust.0.skill":"driving","person.1.fate":"heroic"});
  assert.equal(read.vehicles[1].result,"destroyed");assert.equal(read.vehicles[1].by,"A");assert.equal(read.people[1].fate,"heroic");
  assert.deepEqual(read.dropped,[{person:"ann",ref}]);
  assert.deepEqual(read.extra,[{person:"ann",key:"bravery",amount:2},{person:"ann",key:"adjust",type:"general",amount:-1},{person:"bob",key:"table",amount:2}]);
  const again=fightAwardsView(facts,read);
  assert.equal(again.road,true);assert.equal(again.vehicles[1].side,"blue");assert.equal(again.people[0].judged.find(entry=>entry.key==="bravery").value,2);
  assert.equal(again.people[0].lines.find(line=>line.ref===ref).kept,false);
  assert.throws(()=>correctionsFrom(facts,{"table.0":"1.5"}),/whole number/);
});

test("a recorded result with no credit stays so, and only the GM gives it to the last foe that struck",()=>{
  const facts=report();facts.vehicles[1].out={reason:"abandoned",by:null};
  assert.equal(row(proposeAwards(facts),"ann").kills,0);
  assert.equal(row(proposeAwards(facts,change(facts,edit=>{edit.vehicles[1].by="A";})),"ann").kills,1);
});

test("what is left to salvage follows the corrected result",()=>{
  const salvage=(facts,result)=>row(proposeAwards(facts,change(facts,edit=>{edit.vehicles[1].result=result;})),"ann").lines.some(line=>line.key==="salvage");
  assert.deepEqual([salvage(report(),"helpless"),salvage(report(),"destroyed")],[true,false]);
  const wreck=report();wreck.vehicles[1].out.reason="destroyed";wreck.vehicles[1].salvageable=false;
  assert.deepEqual([salvage(wreck,"destroyed"),salvage(wreck,"surrendered")],[false,true]);
});

test("a skill picked before its amount stays picked and awards nothing",()=>{
  const facts=report(),read=correctionsFrom(facts,{"adjust.0.specific":0,"adjust.0.skill":"gunnery"});
  assert.equal(fightAwardsView(facts,read).people[0].adjust.skills.find(entry=>entry.selected).value,"gunnery");
  assert.deepEqual(row(proposeAwards(facts,read),"ann").totals,row(proposeAwards(facts),"ann").totals);
});

test("leaving out the kill that made an ace takes the ace away",()=>{
  const facts=report();facts.people[0].kills=4;
  const lines=row(proposeAwards(facts),"ann").lines;assert.ok(lines.some(line=>line.key==="ace"));
  const without=row(proposeAwards(facts,{dropped:[{person:"ann",ref:lines.find(line=>line.key==="kill").ref}]}),"ann");
  assert.ok(!without.lines.some(line=>line.key==="ace"));assert.equal(without.kills,0);
});

test("a crew follows its vehicle's corrected side, and one member can be given another",()=>{
  const facts=report();for(const [index,side] of ["friendly","hostile"].entries()){facts.vehicles[index].side=side;facts.people[index].side=side;facts.people[index].ride=facts.vehicles[index].id;}
  const read=correctionsFrom(facts,{"vehicle.0.side":"red"});
  assert.equal(fightAwardsView(facts,read).people[0].side,"","shown as their vehicle's");
  assert.equal(proposeAwards(facts,read).winner,"red");assert.equal(row(proposeAwards(facts,read),"ann").winner,true);
  assert.equal(row(proposeAwards(facts,correctionsFrom(facts,{"vehicle.0.side":"red","person.0.side":"friendly"})),"ann").winner,false);
});

test("the form gives back the credit of someone who got out and won on foot",()=>{
  const by={vehicle:null,person:"ann",skill:"martialArts",hand:true},facts=report();
  Object.assign(facts.vehicles[0],{aboard:[]});Object.assign(facts.vehicles[1],{foe:by,out:{reason:"abandoned",by:{...by,driver:null,crew:[]}}});
  Object.assign(facts.people[0],{ride:"A",footAttack:true});
  const view=fightAwardsView(facts,{}),picked=list=>list.find(entry=>entry.selected)?.value??"",values={};
  assert.equal(view.people[0].foot,true,"how she came out on foot can be corrected");
  for(const row of view.vehicles)Object.assign(values,{[`vehicle.${row.index}.side`]:row.side,[`vehicle.${row.index}.result`]:picked(row.results),[`vehicle.${row.index}.by`]:picked(row.credits)});
  for(const row of view.people)Object.assign(values,{[`person.${row.index}.side`]:row.side,[`person.${row.index}.fate`]:picked(row.fates),...(row.foot?{[`person.${row.index}.result`]:picked(row.results),[`person.${row.index}.by`]:picked(row.credits)}:{})});
  assert.equal(values["vehicle.1.by"],"ann");
  const proposal=proposeAwards(facts,correctionsFrom(facts,values));
  assert.deepEqual(proposal,proposeAwards(facts));assert.equal(row(proposal,"ann").kills,1);
});

test("every field the window reads is in its template, and the settings menu offers the window",()=>{
  const template=readFileSync(new URL("../templates/fight-awards.hbs",import.meta.url),"utf8"),main=readFileSync(new URL("../ballistic-asphalt.mjs",import.meta.url),"utf8");
  for(const name of ["kind","seen","chance","fight","vehicle.{{index}}.side","vehicle.{{index}}.result","vehicle.{{index}}.by","person.{{index}}.side","person.{{index}}.fate","person.{{index}}.result","person.{{index}}.by","keep.{{../index}}.{{ref}}","judged.{{../index}}.{{key}}","table.{{index}}","adjust.{{index}}.prestige","adjust.{{index}}.general","adjust.{{index}}.specific","adjust.{{index}}.skill"])assert.ok(template.includes(`name="${name}"`),name);
  assert.match(template,/data-fight-error role="alert"/);assert.doesNotMatch(template,/style=/);
  assert.match(main,/registerMenu\(SYSTEM_ID,"fightAwards",\{/);assert.match(driverTemplates(),/<option value="kills">/);
});

async function finishedDuel({arena=false}={}) {
  const ann=driver("Ann"),bob=driver("Bob"),a=vehicle("Red",ann),b=vehicle("Blue",bob);scene.name="Pit";
  if(arena)scene.regions.push({id:"wall",flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:80,wall:"low"}}},toObject(){return {flags:this.flags,shapes:[]};},shapes:[]});
  for(const [person,ride] of [[ann,a],[bob,b]]){person.system.onFoot=false;person.system.seatedVehicle=ride.uuid;person.system.campaign={general:1,prestige:0,months:0,skillPoints:[{key:"driving",points:3}],skills:[],log:[{action:"recordCampaign",kind:"general",amount:1,note:"earlier"}],ledger:{kept:{delta:5}}};game.actors.push(person,ride);}
  await gun(a);await gun(b);await command("build",a);await command("build",b);
  const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;
  const weapon=a.items.find(item=>item.type==="weapon");weapon.system.damage="1d6-1";
  b.system.armor.front.value=0;b.items.find(item=>item.type==="weapon").system.durability.value=0;b.items.find(item=>item.system.kind==="plant").system.durability.value=1;
  await command("start");await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,targetType:"body",modifier:5});await phases(1);
  const text=await command("end");
  return {ann,bob,text};
}

test("an ended fight keeps its edition when the world switches before recording",async()=>{
  const {ann}=await finishedDuel({arena:true}),[facts]=fightReports();
  assert.equal(facts.ruleset,"classic-2014");
  setRuleset("deluxe-1985");
  await command("recordFightAwards",null,{fight:facts.id});
  assert.equal(ann.system.campaign.prestige,5);
});

test("Deluxe preview and recording use the same award references for legacy reports",async()=>{
  const {ann,bob}=await finishedDuel({arena:true}),[facts]=fightReports();
  const legacy=structuredClone(facts);
  delete legacy.ruleset;
  legacy.people.find(person=>person.id===bob.uuid).prestige=18;
  setSaved({...saved,fight:{reports:[legacy]}});
  setRuleset("deluxe-1985");
  const pending=currentReport(facts.id),view=fightAwardsView(pending,{});
  const ref=view.people[0].lines.find(line=>line.text.includes("over 15")).ref;
  const corrections=correctionsFrom(pending,{[`keep.0.${ref}`]:false});
  assert.match(fightAwardsView(pending,corrections).people[0].totals,/^prestige \+3,/);
  await command("recordFightAwards",null,{fight:facts.id,corrections});
  assert.equal(ann.system.campaign.prestige,3);
});

test("in play: the end of a fight saves its report with the crew roll, and one step records it once",async()=>{
  const ended=[];Hooks.callAll=(name,...rest)=>ended.push([name,...rest]);
  const {ann,bob,text}=await finishedDuel(),[facts]=fightReports();
  assert.match(text,/The GM can now check and record/);assert.deepEqual(ended,[["ballistic-asphalt.fightEnded",facts.id]]);
  assert.deepEqual([facts.scene,facts.kind,facts.crewDie],["Pit","road",3]);
  // The roll was 3: nobody saw it. The GM knows better.
  const corrections=change(facts,edit=>{edit.seen="yes";}),payload={fight:facts.id,corrections};
  await assert.rejects(execute({action:"recordFightAwards",actorUuid:null,payload},owner),/Only the GM/);
  await command("end");assert.equal(ended.length,1,"ending it again opens nothing");
  const report=await command("recordFightAwards",null,payload);
  assert.match(report,/Awards recorded for the road fight on Pit\. Ann: prestige \+5, \+2 general, \+2 Driving, \+2 Gunnery, 1 confirmed kill; Bob:/);
  assert.equal(ann.system.campaign.prestige,5);assert.equal(ann.system.campaign.general,3);
  assert.deepEqual(ann.system.campaign.skillPoints,[{key:"driving",points:5},{key:"gunnery",points:2}]);
  assert.equal(confirmedKills(ann.system),1);assert.equal(ann.system.campaign.log.length,2);assert.equal(ann.system.campaign.log[1].fight,facts.id);
  assert.deepEqual(ann.system.campaign.ledger,{kept:{delta:5}},"funds are left alone");
  assert.equal(bob.system.campaign.prestige,-1);
  assert.deepEqual(fightReports(),[]);
  await assert.rejects(command("recordFightAwards",null,payload),/already recorded or dropped/);
  assert.equal(ann.system.campaign.prestige,5);
});

test("in play: a scene with arena walls is an arena",async()=>{
  await finishedDuel({arena:true});assert.equal(fightReports()[0].kind,"arena");
});

test("in play: a save that fails part-way is completed by recording again, never doubled",async()=>{
  const {ann,bob}=await finishedDuel(),[facts]=fightReports(),payload={fight:facts.id,corrections:{seen:"yes"}},batch=Actor.implementation.updateDocuments;
  Actor.implementation.updateDocuments=async updates=>{await batch(updates.slice(0,1));throw new Error("connection lost");};
  await assert.rejects(command("recordFightAwards",null,payload),error=>{
    assert.match(error.message,/not confirmed saved for Bob \(connection lost\)/);
    assert.match(error.publicMessage,/not confirmed saved for Bob \(the GM has the reason\)/,"the shared chat card leaves the reason out");return true;
  });
  assert.equal(ann.system.campaign.prestige,5);assert.equal(fightReports().length,1);
  Actor.implementation.updateDocuments=batch;
  assert.match(await command("recordFightAwards",null,payload),/Recorded before: Ann/);
  assert.equal(ann.system.campaign.prestige,5);assert.equal(bob.system.campaign.prestige,-1);assert.deepEqual(fightReports(),[]);
});

test("in play: a report that cannot be removed keeps the reason off the shared card, and nobody is awarded twice",async()=>{
  const {ann}=await finishedDuel(),[facts]=fightReports(),payload={fight:facts.id,corrections:{seen:"yes"}},set=game.settings.set;
  const hidden=pattern=>error=>{assert.match(error.message,/setting refused/);assert.match(error.publicMessage,pattern);assert.doesNotMatch(error.publicMessage,/setting refused/);return true;};
  game.settings.set=async()=>{throw new Error("setting refused");};
  try {
    await assert.rejects(command("dropFightReport",null,{fight:facts.id}),hidden(/could not be confirmed dropped \(the GM has the reason\)/));
    await assert.rejects(command("recordFightAwards",null,payload),hidden(/awards are saved, but .*\(the GM has the reason\)/));
  } finally{game.settings.set=set;}
  assert.equal(ann.system.campaign.prestige,5);assert.equal(fightReports().length,1);
  assert.match(await command("recordFightAwards",null,payload),/Recorded before: Ann/);
  assert.equal(ann.system.campaign.prestige,5);assert.deepEqual(fightReports(),[]);
});

test("in play: a balance may not go below 0, and then nobody is changed",async()=>{
  const {ann,bob}=await finishedDuel(),[facts]=fightReports(),before=JSON.stringify([ann.system.campaign,bob.system.campaign]);
  await assert.rejects(command("recordFightAwards",null,{fight:facts.id,corrections:{extra:[{person:bob.uuid,key:"adjust",type:"general",amount:-9}]}}),/Bob: the general skill points cannot go below 0/);
  assert.equal(JSON.stringify([ann.system.campaign,bob.system.campaign]),before);assert.equal(fightReports().length,1);
});

test("in play: a report can be dropped between encounters, and earlier kills count toward an ace",async()=>{
  const {ann}=await finishedDuel(),[facts]=fightReports();
  await command("recordCampaign",ann,{kind:"kills",amount:4,note:"before the count"});
  assert.equal(confirmedKills(ann.system),4);assert.equal(currentReport(facts.id).people.find(entry=>entry.id===ann.uuid).kills,4);
  assert.ok(row(proposeAwards(currentReport(facts.id),{seen:"yes"}),ann.uuid).lines.some(line=>line.key==="ace"));
  await assert.rejects(command("recordCampaign",ann,{kind:"kills",amount:-5,note:"wrong"}),/cannot be negative/);
  const idle=structuredClone(saved);setSaved({...idle,active:true});
  await assert.rejects(command("dropFightReport",null,{fight:facts.id}),/between encounters/);
  setSaved(idle);
  assert.match(await command("dropFightReport",null,{fight:facts.id}),/dropped/);assert.deepEqual(fightReports(),[]);
  assert.equal(ann.system.campaign.prestige,0);
});

test("the window reads its form, keeps corrections when closed, and explains an entry it cannot use",async()=>{
  const {ann}=await finishedDuel(),[facts]=fightReports(),sent=[];
  class Base {rendered=true;closed=0;renders=0;async _prepareContext(){return {};}async render(){this.renders++;}async close(){this.closed++;}}
  const instances=new Map(),error={textContent:""};
  foundry.applications={instances,api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class,DialogV2:{confirm:async()=>false}},ux:{FormDataExtended:class{constructor(form){this.object=form.values;}}}};
  globalThis.ChatMessage={create:async data=>{sent.push(data.flags["ballistic-asphalt"].command);return {id:"m"};}};
  const {FightAwards}=await import("../module/sheets/fight-awards-window.mjs"),{form,actions}=FightAwards.DEFAULT_OPTIONS;
  const app=FightAwards.open(facts.id);assert.equal(app.fight,facts.id);
  const element=values=>({values,querySelector:selector=>selector==="[data-fight-error]"?error:null,querySelectorAll:()=>[{dataset:{person:"0"}}]});
  assert.equal((await app._prepareContext({})).fight.road,true);
  app.element=element({seen:"yes","table.0":2});await form.handler.call(app,{},app.element,{object:app.element.values});
  const context=await app._prepareContext({});
  assert.equal(context.fight.people[0].table,2);assert.equal(context.fight.people[0].open,true);assert.equal(context.reports,null);
  app.element=element({seen:"yes","table.0":9});await form.handler.call(app,{},app.element,{object:app.element.values});
  assert.match(error.textContent,/vote/);
  await actions.record.call(app);assert.equal(sent.length,0,"an entry that cannot be used is not sent");
  assert.equal((await new FightAwards()._prepareContext({})).fight.people[0].table,2,"another window keeps the last good corrections");
  await actions.drop.call(app);assert.equal(sent.length,0,"not confirmed");
  app.element=element({seen:"yes","table.0":2});await actions.record.call(app);
  assert.equal(app.closed,1);assert.equal(sent[0].action,"recordFightAwards");
  await command("recordFightAwards",null,sent[0].payload);assert.equal(ann.system.campaign.prestige,7);
  assert.equal((await app._prepareContext({})).fight,null);
  delete globalThis.ChatMessage;
});
