// SPDX-License-Identifier: GPL-3.0-only
// Solar panel (Compendium 1990, p. 91; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {attackModifiers} from "../module/rules/combat.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {allowedPublications} from "../module/rules/publications.mjs";
import {targetSizeModifier} from "../module/rules/target-size.mjs";
import {PANEL_SOURCE,PANEL_KIND,PANEL_AIM_MODIFIER,PANEL_MOVE_PHASES,PANEL_UNITS_PER_HOUR,PANEL_SKIES,PANEL_MAX_HOURS,fittedPanels,workingPanels,panelStatus,panelExposed,panelPhasesLeft,panelMoveRecord,exposedPanel,panelErrors,panelCharge,solarPanelView} from "../module/rules/solar-panel.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene,gun,phases} from "./support/gameplay-fixture.mjs";
import {actorTemplates} from "./support/driver-templates.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===`publication-${BOOK}`?true:get(scope,key);};
const panel=(extra={},id="panel")=>({id,name:"Solar panel",type:"component",system:{kind:PANEL_KIND,location:"equipment",cost:1000,weight:100,spaces:2,quantity:1,durability:{value:1,max:1},...extra}});
const at=(turn,phase,id="e1")=>({active:true,id,turn,phase});
const fitted=()=>structuredClone({...PRESETS.solarPanel,system:{...PRESETS.solarPanel.system,location:"equipment",quantity:1}});

test("the page's numbers: $1,000, 100 lb, 2 spaces, 1 DP, -2 to hit, one turn to move, 20 units an hour",()=>{
  const preset=PRESETS.solarPanel;
  assert.deepEqual(preset.flags["ballistic-asphalt"].source,{publication:BOOK,page:91});
  assert.deepEqual([preset.name,preset.type,preset.system.kind,preset.system.cost,preset.system.weight,preset.system.spaces,preset.system.durability],["Solar panel","component",PANEL_KIND,1000,100,2,{value:1,max:1}]);
  assert.deepEqual(PANEL_SOURCE,{publication:BOOK,page:91});
  assert.deepEqual([PANEL_AIM_MODIFIER,PANEL_MOVE_PHASES,PANEL_UNITS_PER_HOUR,PANEL_SKIES.clear.share,PANEL_SKIES.partlyCloudy.share,PANEL_MAX_HOURS],[-2,5,20,1,0.5,24]);
  assert.equal(attackModifiers({range:4,target:"solarPanel"}).location,-2);
  assert.deepEqual([...equipmentGateFor("solarPanel").readyActions],["deployPanels","solarCharge","passive"]);
  const bare=construction({body:"van",items:[]}),one=construction({body:"van",items:[panel()]}),two=construction({body:"van",items:[panel(),panel({},"second")]});
  assert.deepEqual([one.cost-bare.cost,one.weight-bare.weight,one.usedSpaces-bare.usedSpaces],[1000,100,2]);
  assert.deepEqual([two.cost-bare.cost,two.weight-bare.weight,two.usedSpaces-bare.usedSpaces],[2000,200,4],"a vehicle may carry more than one");
  assert.deepEqual([one.errors,two.errors],[bare.errors,bare.errors]);
  // Like a turret, its size is judged from where the firer is, not from a chosen facing.
  assert.equal(targetSizeModifier({body:"midsize",firerArc:"front",side:"right",targetType:"solarPanel"}),targetSizeModifier({body:"midsize",firerArc:"front",side:"right",targetType:"turret"}));
});

test("it is listed only in a world that allows the Compendium",()=>{
  assert.equal(searchEquipment("solar").length,0);
  assert.deepEqual(searchEquipment("solar","component",{allowed:allowedPublications({[BOOK]:true})}),[{value:"solarPanel",label:"Solar panel · Compendium 1990 p. 91"}]);
});

test("it goes on any vehicle that can carry a turret, and nowhere else",()=>{
  assert.deepEqual(panelErrors([panel()]),[]);assert.deepEqual(panelErrors([],{turret:false}),[],"no panel, nothing to say");
  assert.deepEqual(panelErrors([panel()],{turret:false}),["A solar panel needs a vehicle that can carry a turret."]);
  assert.deepEqual(panelErrors([panel({location:"cargo"})],{turret:false}),[],"a spare packed as cargo is not fitted");
  assert.deepEqual(panelErrors([panel({onSidecar:true})]),["A solar panel goes under a vehicle's roof, not on a sidecar."]);
  assert.deepEqual(panelErrors([panel({quantity:2})]),["Record each solar panel as a single item."]);
  const refusal="A solar panel needs a vehicle that can carry a turret.";
  for(const body of ["compact","midsize","van","pickup"])assert.equal(construction({body,items:[panel()]}).errors.includes(refusal),false,body);
  for(const body of ["subcompact","trikeLight"])assert.equal(construction({body,items:[panel()]}).errors.includes(refusal),true,body);
  // Unlike the satellite station, it shares the roof with a turret: the page asks only that the vehicle could carry one.
  const turret={id:"turret",type:"component",system:{kind:"turret",location:"equipment",spaces:0,weight:0,cost:0,capacity:2,quantity:1,durability:{value:1,max:1}}};
  assert.deepEqual(construction({body:"van",items:[panel(),turret]}).errors,construction({body:"van",items:[turret]}).errors);
});

test("putting out and taking in each take five phases; a panel is exposed from fully out until fully in",()=>{
  const out=panelMoveRecord(at(2,3),true),back=panelMoveRecord(at(4,3),false);
  assert.deepEqual([out,back],[{encounter:"e1",at:12,out:true},{encounter:"e1",at:22,out:false}]);
  const going=panel({panelDeploy:out}),coming=panel({panelDeploy:back});
  assert.deepEqual([panelStatus(panel(),at(2,3)),panelExposed(panel(),at(2,3))],["stowed",false]);
  assert.deepEqual([panelStatus(going,at(2,3)),panelPhasesLeft(going,at(2,3)),panelExposed(going,at(2,3))],["deploying",5,false]);
  assert.deepEqual([panelStatus(going,at(3,2)),panelPhasesLeft(going,at(3,2))],["deploying",1]);
  assert.deepEqual([panelStatus(going,at(3,3)),panelPhasesLeft(going,at(3,3)),panelExposed(going,at(3,3))],["deployed",0,true]);
  assert.deepEqual([panelStatus(coming,at(4,3)),panelPhasesLeft(coming,at(4,3)),panelExposed(coming,at(4,3))],["retracting",5,true]);
  assert.deepEqual([panelStatus(coming,at(5,2)),panelExposed(coming,at(5,2))],["retracting",true]);
  assert.deepEqual([panelStatus(coming,at(5,3)),panelExposed(coming,at(5,3))],["stowed",false]);
  assert.equal(panelStatus(going,at(9,1,"e2")),"stowed","another encounter");
  assert.equal(panelStatus(going,{active:false,id:"e1",turn:9,phase:1}),"stowed","between encounters");
  for(const bad of [{},{encounter:"e1",at:12},{encounter:"e1",at:1.5,out:true},{encounter:"",at:12,out:true}])assert.equal(panelStatus(panel({panelDeploy:bad}),at(9,1)),"stowed");
  const broken=panel({panelDeploy:out,durability:{value:0,max:1}},"broken"),spare=panel({location:"cargo"},"spare");
  assert.deepEqual([fittedPanels([going,broken,spare]).length,workingPanels([going,broken,spare]).length],[2,1]);
});

test("a shot at the panels strikes the first working one that is out",()=>{
  const out={encounter:"e1",at:12,out:true};
  const stowed=panel({},"stowed"),broken=panel({panelDeploy:out,durability:{value:0,max:1}},"broken"),first=panel({panelDeploy:out},"first"),second=panel({panelDeploy:out},"second");
  assert.equal(exposedPanel([stowed,broken,first,second],at(3,3)).id,"first");
  assert.equal(exposedPanel([stowed,broken],at(3,3)),null);
  assert.equal(exposedPanel([first],at(3,2)),null,"still coming out");
});

test("20 units a panel an hour by day, half under a partly cloudy sky, whole units, never past full",()=>{
  assert.deepEqual(panelCharge({panels:1,hours:1,value:0,max:200}),{made:20,units:20,value:20,minutes:60});
  assert.deepEqual(panelCharge({panels:1,hours:1,sky:"partlyCloudy",value:0,max:200}),{made:10,units:10,value:10,minutes:60});
  assert.deepEqual(panelCharge({panels:3,hours:2.5,value:40,max:200}),{made:150,units:150,value:190,minutes:150});
  assert.deepEqual(panelCharge({panels:2,hours:8,value:150,max:200}),{made:320,units:50,value:200,minutes:480},"stops at full");
  assert.deepEqual(panelCharge({panels:1,hours:0.33,value:0,max:200}),{made:6,units:6,value:6,minutes:20},"6.6 rounds down");
  assert.deepEqual(panelCharge({panels:1,hours:0.25,sky:"partlyCloudy",value:0,max:200}),{made:2,units:2,value:2,minutes:15},"2.5 rounds down");
  assert.equal(panelCharge({panels:1,hours:0.04,value:0,max:200}).units,0);
  assert.equal(panelCharge({panels:1,hours:0.05,value:0,max:200}).units,1,"an exact unit is not lost to rounding");
  for(const bad of [{panels:0},{panels:1.5},{hours:0},{hours:-1},{hours:NaN},{hours:24.5},{sky:"overcast"},{sky:"night"},{value:-1},{value:1.5}])assert.throws(()=>panelCharge({panels:1,hours:1,sky:"clear",value:0,max:200,...bad}),JSON.stringify(bad));
});

test("the sheet's view lists each panel and what can be done",()=>{
  assert.equal(solarPanelView([],at(1,1)),null);assert.equal(solarPanelView([panel({location:"cargo"})],at(1,1)),null);
  const out={encounter:"e1",at:12,out:true};
  const view=solarPanelView([panel({},"a"),panel({panelDeploy:out},"b"),panel({durability:{value:0,max:1},panelDeploy:out},"c")],at(3,2));
  assert.deepEqual(view.rows.map(row=>[row.id,row.status,row.text]),[["a","stowed","stowed"],["b","deploying","being put out, 1 phase left"],["c","stowed","destroyed"]]);
  assert.deepEqual([view.working,view.canDeploy,view.canRetract,view.perHour],[2,true,false,40]);
  const later=solarPanelView([panel({panelDeploy:out},"b"),panel({panelDeploy:{encounter:"e1",at:17,out:false}},"d")],at(3,4));
  assert.deepEqual(later.rows.map(row=>row.text),["out","being taken in, 4 phases left"]);
  assert.deepEqual([later.canDeploy,later.canRetract],[false,true]);
  assert.deepEqual(solarPanelView([panel({panelDeploy:out})],{active:false}).rows[0].status,"stowed");
});

// A gun car four inches in front of a parked van that carries two panels; the van faces the firer.
async function standoff(count=2) {
  allow();
  const p=driver("Shooter"),q=driver("Operator"),a=vehicle("Gun car",p),b=vehicle("Sun van",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await gun(a);const weapon=a.items.at(-1);
  await b.createEmbeddedDocuments("Item",Array.from({length:count},fitted));
  return {p,q,a,b,target,weapon,panels:b.items.contents.filter(item=>item.system.kind===PANEL_KIND)};
}
const shot=(weapon,target,extra={})=>({itemId:weapon.id,targetUuid:target.uuid,targetType:"solarPanel",modifier:10,...extra});

test("in play a crew member puts every panel out in one turn and takes them in in another",async()=>{
  const {q,b,panels}=await standoff();
  await assert.rejects(command("deployPanels",b,{person:q.id,out:true}),/encounter/i);
  await command("start");
  await assert.rejects(command("deployPanels",b,{person:q.id}),/Choose put out or take in/);
  await assert.rejects(command("deployPanels",b,{person:q.id,out:false}),/already stowed/);
  assert.match(await command("deployPanels",b,{person:q.id,out:true}),/Operator starts putting out 2 solar panels; in one turn they are out, and then can be aimed at \(-2\)/);
  for(const item of panels)assert.deepEqual(item.system.panelDeploy,{encounter:saved.id,at:5,out:true});
  await assert.rejects(command("deployPanels",b,{person:q.id,out:true}),/still moving/);
  await assert.rejects(command("deployPanels",b,{person:q.id,out:false}),/still moving/);
  await phases(4);assert.equal(panelStatus(panels[0],saved),"deploying");
  await phases(1);assert.deepEqual(panels.map(item=>panelStatus(item,saved)),["deployed","deployed"]);
  await assert.rejects(command("deployPanels",b,{person:q.id,out:true}),/already out/);
  assert.match(await command("deployPanels",b,{person:q.id,out:false}),/Operator starts taking in 2 solar panels; they are behind the top armor again in one turn/);
  assert.deepEqual(panels.map(item=>panelStatus(item,saved)),["retracting","retracting"]);
  await phases(5);assert.deepEqual(panels.map(item=>panelStatus(item,saved)),["stowed","stowed"]);
  // Stowed again, they can be put out again.
  assert.match(await command("deployPanels",b,{person:q.id,out:true}),/2 solar panels/);
});

test("in play a destroyed panel is not moved, and with none working there is nothing to move",async()=>{
  const {q,b,panels}=await standoff();
  await command("start");
  panels[1].system.durability.value=0;
  assert.match(await command("deployPanels",b,{person:q.id,out:true}),/starts putting out Solar panel; in one turn it is out/);
  assert.ok(!panels[1].system.panelDeploy?.encounter,"the destroyed one was not moved");
  panels[0].system.durability.value=0;
  await assert.rejects(command("deployPanels",b,{person:q.id,out:false}),/no working solar panel/);
});

test("in play stowed or coming out a panel cannot be aimed at; out it is hit at -2, loses its one DP, and nothing else is touched",async()=>{
  const {q,a,b,target,weapon,panels}=await standoff();
  await command("start");
  await assert.rejects(command("attack",a,shot(weapon,target)),/not out: stowed, they are behind the top armor/);
  await command("deployPanels",b,{person:q.id,out:true});
  await phases(4);
  await assert.rejects(command("attack",a,shot(weapon,target)),/not out/);
  assert.equal(weapon.system.ammunition.value,20,"nothing was spent");
  await phases(1);
  const armor=()=>[b.system.armor.top.value,b.system.armor.front.value];const before=armor();
  const report=await command("attack",a,shot(weapon,target));
  assert.match(report,/"location":-2/);
  assert.deepEqual([saved.pending[0].station,saved.pending[0].panel],[panels[0].id,true]);
  const resolved=await command("next");
  assert.match(resolved,/Solar panel took 1 of \d+ damage and is destroyed; \d+ excess not applied/);
  assert.deepEqual([panels[0].system.durability.value,panels[1].system.durability.value],[0,1]);
  assert.deepEqual(armor(),before);
  // Repaired in the same encounter, the struck panel is stowed and has to be put out again.
  panels[0].system.durability.value=1;assert.equal(panelStatus(panels[0],saved),"stowed");panels[0].system.durability.value=0;
  // The next shot strikes the second panel; with it gone there is nothing left to aim at.
  await phases(5);
  await command("attack",a,shot(weapon,target));assert.equal(saved.pending[0].station,panels[1].id);
  await command("next");assert.equal(panels[1].system.durability.value,0);
  await phases(5);
  await assert.rejects(command("attack",a,shot(weapon,target)),/no working solar panel/);
});

test("in play a panel being taken in can still be hit until it is in",async()=>{
  const {q,a,b,target,weapon,panels}=await standoff(1);
  await command("start");
  await command("deployPanels",b,{person:q.id,out:true});await phases(5);
  await command("deployPanels",b,{person:q.id,out:false});await phases(4);
  await command("attack",a,shot(weapon,target));assert.equal(saved.pending[0].station,panels[0].id);
  await command("next");assert.equal(panels[0].system.durability.value,0);
});

test("in play a ground square or a person on foot has no solar panel, and neither has a vehicle without one",async()=>{
  const {a,target,weapon,b,panels}=await standoff(1);
  await b.deleteEmbeddedDocuments("Item",[panels[0].id]);
  await command("start");
  await assert.rejects(command("attack",a,shot(weapon,target)),/no working solar panel/);
  await assert.rejects(command("attack",a,{itemId:weapon.id,targetType:"solarPanel",groundX:1,groundY:1,modifier:0}),/solar panel|target/i);
});

test("in play a hand weapon cannot aim at panels that are missing or stowed, and strikes one that is out",async()=>{
  allow();
  const p=driver("Walker"),q=driver("Operator"),b=vehicle("Sun van",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);
  await command("start");
  const fire=()=>command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"solarPanel",modifier:10});
  await assert.rejects(fire(),/no working solar panel/);
  await b.createEmbeddedDocuments("Item",[fitted()]);const item=b.items.at(-1);
  await assert.rejects(fire(),/not out/);
  await command("deployPanels",b,{person:q.id,out:true});await phases(5);
  const report=await fire();
  assert.match(report,/"location":-2/);assert.deepEqual([saved.pending[0].station,saved.pending[0].panel],[item.id,true]);
  assert.match(await command("next"),/is destroyed/);assert.equal(item.system.durability.value,0);
});

// A parked electric car with a 200-unit plant.
async function electric({value=100,count=1,plant=10}={}) {
  allow();
  const p=driver("Driver"),a=vehicle("Sun car",p);game.actors.push(p,a);
  if(plant!=null)await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:plant,max:10}}}]);
  if(count)await a.createEmbeddedDocuments("Item",Array.from({length:count},fitted));
  a.system.topSpeed=100;a.system.power={value,max:200};a.system.service={minutes:0,log:[],salvaged:[],replacements:[]};
  await command("adjustServiceFunds",a,{amount:50,note:"Start"});
  return {p,a,charge:(hours,sky)=>command("service",a,{operation:"solarCharge",hours,...(sky?{sky}:{})}),panels:a.items.contents.filter(item=>item.system.kind===PANEL_KIND)};
}

test("between fights hours of daylight add charge for free, and the service record says so",async()=>{
  const f=await electric();
  assert.match(await f.charge(2),/Sun car: 40 power units from 1 solar panel, 2 hours of daylight, clear sky; 140 of 200 now\. 20 power units an hour\./);
  assert.equal(f.a.system.power.value,140);assert.equal(fundsBalance(f.a.system.service),50);assert.equal(f.a.system.service.minutes,0,"waiting is not a mechanic's time");
  assert.deepEqual(f.a.system.service.log.at(-1),{operation:"solarCharge",target:"40 power units from 1 solar panel, 2 hours of daylight, clear sky",cost:0,minutes:120,success:true});
  assert.match(await f.charge(0.1,"partlyCloudy"),/Sun car: 1 power unit from 1 solar panel, 0\.1 hours of daylight, partly cloudy sky; 141 of 200 now/);
  f.a.system.power.value=140;
  assert.match(await f.charge(1,"partlyCloudy"),/10 power units from 1 solar panel, 1 hour of daylight, partly cloudy sky; 150 of 200 now\. 10 power units an hour\./);
  assert.match(await f.charge(8),/50 power units .* 200 of 200 now \(full\)/);assert.equal(f.a.system.power.value,200);
  await assert.rejects(f.charge(1),/fully charged/);
});

test("between fights each working panel counts, and bad entries change nothing",async()=>{
  const f=await electric({count:3,value:0});
  f.panels[2].system.durability.value=0;
  assert.match(await f.charge(1.5),/60 power units from 2 solar panels, 1\.5 hours of daylight/);assert.equal(f.a.system.power.value,60);
  const log=f.a.system.service.log.length;
  for(const [hours,sky,refusal] of [[0,undefined,/Hours of daylight/],[25,undefined,/Hours of daylight/],["2",undefined,/Hours of daylight/],[1,"overcast",/Invalid sky/],[0.02,undefined,/0\.02 hours under a clear sky gives less than one power unit; record a longer stretch/]])await assert.rejects(f.charge(hours,sky),refusal);
  assert.deepEqual([f.a.system.power.value,f.a.system.service.log.length],[60,log]);
  f.panels[0].system.durability.value=0;f.panels[1].system.durability.value=0;
  await assert.rejects(f.charge(1),/no working solar panel/);
});

test("between fights it needs something to charge, and no encounter running",async()=>{
  const none=await electric({count:0});
  await assert.rejects(none.charge(1),/no working solar panel/);
  resetGameplay();
  const dead=await electric({plant:0});
  await assert.rejects(dead.charge(1),/no working power unit/);
  resetGameplay();
  const f=await electric();
  token(f.a,0,0,0);canvas.scene=scene;await command("start");
  await assert.rejects(f.charge(1),/between encounters/);assert.equal(f.a.system.power.value,100);
});

test("between fights a combustion-engined vehicle's panels charge its laser batteries",async()=>{
  allow();
  const p=driver("Driver"),a=vehicle("Gas car",p);game.actors.push(p,a);
  const part=async(name,system)=>{await a.createEmbeddedDocuments("Item",[{name,type:"component",system:{quantity:1,...system}}]);return a.items.at(-1);};
  a.system.topSpeed=100;a.system.power={value:0,max:0};a.system.service={minutes:0,log:[],salvaged:[],replacements:[]};
  await part("Engine",{kind:"plant",location:"frontPlant",durability:{value:14,max:14},gas:{engine:"gas250"}});
  await a.createEmbeddedDocuments("Item",[fitted()]);
  const charge=hours=>command("service",a,{operation:"solarCharge",hours});
  await assert.rejects(charge(1),/charge its laser batteries, and it has none working/);
  const battery=await part("Laser battery",{kind:"laserBattery",location:"equipment",durability:{value:1,max:1}});a.system.power={value:40,max:100};
  assert.match(await charge(2),/40 power units from 1 solar panel, 2 hours of daylight, clear sky; 80 of 100 now/);assert.equal(a.system.power.value,80);
  battery.system.durability.value=0;
  await assert.rejects(charge(1),/none working/);
});

test("the sheet offers the panel as a target, its controls and the charge step",()=>{
  const sheet=actorTemplates(),code=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.equal(sheet.split('<option value="solarPanel">Solar panel (out)</option>').length-1,2,"vehicle and hand weapon target lists");
  // The charge step sits with the other between-encounters power steps, inside Campaign service, which is itself
  // hidden while any encounter runs.
  const service=sheet.indexOf('{{#unless encounterActive}}<details class="ba-panel"><summary data-focus-key="campaign-service">'),charge=sheet.indexOf('data-solar-charge'),closed=sheet.indexOf('</details>',service);
  assert.ok(service>0&&charge>service&&charge<closed&&charge>sheet.indexOf('data-capacitor-recharge'),"inside Campaign service");
  for(const text of ['data-solar-panels','data-action="deployPanels" data-out="true"','data-action="deployPanels" data-out="false"','data-solar-charge','data-input="solarHours"','data-input="solarSky"','data-action="solarCharge"'])assert.ok(sheet.includes(text),text);
  assert.match(code,/deployPanels: function\(event,target\) \{return this\._command\("deployPanels",\{person:this\._input\("firer"\),out:target\.dataset\.out==="true"\}\);\}/);
  assert.match(code,/solarCharge: function\(\) \{return this\._command\("service",\{operation:"solarCharge",hours:this\._input\("solarHours",true\),sky:this\._input\("solarSky"\)\}\);\}/);
});
