// SPDX-License-Identifier: GPL-3.0-only
// The rules edition reaches the services and the sheets alike (#828): what a sheet announces is what the service does.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {beforeEach,test} from "node:test";
import {driver,vehicle,command,resetGameplay,setRuleset} from "./support/gameplay-fixture.mjs";
import {CLASSIC_RULESET,DELUXE_RULESET} from "../module/rules/ruleset.mjs";
import {rechargeCost} from "../module/rules/power-supply.mjs";
import {constructionFamily,rechargeFamily,vehicleFamily} from "../module/rules/vehicles.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {currentRuleset} from "../module/services/ruleset.mjs";
import {bodyOffered,damageTiming,grenadeDelayMin,phaseWords,rechargePreview,rulesetBadge,rulesetContext,stampLabel,turnPhaseLabel} from "../module/sheets/ruleset-view.mjs";
import {attackNumberError} from "../module/sheets/attack-inputs.mjs";
import {actionFeedbackText} from "../module/sheets/action-feedback.mjs";
import {deluxeStep,halfMoveChoice,movementInputPayload,movementInputView} from "../module/sheets/movement-inputs.mjs";
import {insideGrenadeRows} from "../module/sheets/grenade-availability.mjs";
import {phaseStatusContext} from "../module/sheets/phase-status.mjs";
import {movementWarnings} from "../module/sheets/view-models/encounter-actions.mjs";
import {computeRow1Folding} from "../module/sheets/tactical-bar-layout.mjs";
import {phaseEndRecoveryControls} from "../module/sheets/tactical-bar-state.mjs";
import {buildGateBadgeContext,buildPhasePipsContext} from "../module/sheets/tactical-bar-vm.mjs";

beforeEach(()=>resetGameplay());
const TRUCKS=["cabOverEngine","cabLongHood"];
const active=(ruleset,extra={})=>({active:true,id:"e",turn:1,phase:1,participants:["Actor.v"],rules:{ruleset},...extra});

// --- Which edition ----------------------------------------------------------------------------------------------------
test("a running encounter keeps its own edition and the world's rules everything between encounters",()=>{
  setRuleset(DELUXE_RULESET);
  assert.equal(currentRuleset(active(CLASSIC_RULESET)),CLASSIC_RULESET);
  assert.equal(currentRuleset({active:false,rules:{ruleset:CLASSIC_RULESET}}),DELUXE_RULESET,"a finished fight's edition no longer counts");
  assert.equal(currentRuleset({active:true}),DELUXE_RULESET,"an old encounter without one follows the world");
});

test("the badge and the clock name the edition and its phases",()=>{
  assert.deepEqual([rulesetBadge(DELUXE_RULESET).label,rulesetBadge(DELUXE_RULESET).phases],["Original (Deluxe 1985)",10]);
  assert.deepEqual([rulesetBadge(CLASSIC_RULESET).label,rulesetBadge(CLASSIC_RULESET).phases],["Classic (2014)",5]);
  assert.equal(turnPhaseLabel({turn:2,phase:7},DELUXE_RULESET),"Turn 2, phase 7 of 10");
  assert.equal(turnPhaseLabel({turn:2,phase:3},CLASSIC_RULESET),"Turn 2, phase 3");
  assert.equal(stampLabel(19,DELUXE_RULESET),"turn 2, phase 10");assert.equal(stampLabel(9,CLASSIC_RULESET),"turn 2, phase 5");
  assert.deepEqual([phaseWords(DELUXE_RULESET).one,phaseWords(CLASSIC_RULESET).one],["ten","five"]);
  assert.deepEqual([phaseWords(DELUXE_RULESET).last,phaseWords(CLASSIC_RULESET).last],[10,5]);
});

// --- Recharges (#926) -------------------------------------------------------------------------------------------------
async function charged(body,{value=50,extraCells}={}) {
  const p=driver("Driver"),a=vehicle("Truck",p);game.actors.push(p,a);
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  Object.assign(a.system.design,{body},extraCells===undefined?{}:{extraCells});
  a.system.power={value,max:250};a.system.service={minutes:0,log:[],salvaged:[],replacements:[]};
  await command("adjustServiceFunds",a,{amount:5000,note:"Start"});
  return a;
}
const recharged=async a=>{const before=fundsBalance(a.system.service);await command("service",a,{operation:"recharge"});assert.equal(a.system.power.value,250);return Math.round((before-fundsBalance(a.system.service))*100)/100;};

for(const ruleset of [DELUXE_RULESET,CLASSIC_RULESET])for(const body of [...TRUCKS,"midsize","lightCycle","van"])test(`the ${body} recharge shown is the one charged, ${ruleset}`,async()=>{
  setRuleset(ruleset);
  const a=await charged(body),shown=rechargePreview({design:a.system.design,power:a.system.power,ruleset});
  assert.equal(shown.unavailable,"");
  assert.equal(await recharged(a),shown.cost);
  if(ruleset===CLASSIC_RULESET)assert.equal(shown.cost,40,"a dollar for each five units, whatever the body");
  else if(TRUCKS.includes(body))assert.equal(shown.cost,100,"the flat price of a truck, not a car's");
  else assert.ok(shown.cost<100);
});

test("a truck's recharge family is its own, and a body the edition does not price says so in place of a price",()=>{
  for(const body of TRUCKS){assert.equal(rechargeFamily(body),"truck");assert.equal(constructionFamily(body),"truck");}
  assert.equal(rechargeFamily("midsize"),vehicleFamily("midsize"));
  const boat=body=>rechargePreview({design:{body},power:{value:0,max:100},ruleset:DELUXE_RULESET});
  const refused=["runabout","hoverCargo","smallHelicopter"].map(boat).filter(row=>row.unavailable);
  assert.ok(refused.length>0);
  for(const row of refused){assert.equal(row.cost,null);assert.match(row.unavailable,/^Original \(Deluxe 1985\) has no recharge price for a \w+\.$/);}
  const design={body:"midsize"},power={value:0,max:200};
  assert.equal(rechargePreview({design,power,ruleset:CLASSIC_RULESET}).cost,rechargeCost({...power,ruleset:CLASSIC_RULESET}));
});

// --- Designs ----------------------------------------------------------------------------------------------------------
test("a design can be worked out under a named edition without touching the world's",()=>{
  setRuleset(CLASSIC_RULESET);
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);
  a.system.design.body="sedan";
  const before=structuredClone(a.system),has=result=>result.errors.join(" ");
  assert.equal(has(designFor(a)),has(designFor(a,undefined,{ruleset:CLASSIC_RULESET})));
  assert.notEqual(has(designFor(a,undefined,{ruleset:DELUXE_RULESET})),has(designFor(a)));
  assert.deepEqual(a.system,before);
});

test("the Deluxe body list offers what a first build accepts and never drops a saved body",()=>{
  const families=new Set(["car","cycle","trike","truck"]);
  const offered=(body,saved="")=>bodyOffered(body,{ruleset:DELUXE_RULESET,families,saved});
  assert.equal(offered("midsize"),true);assert.equal(offered("sedan"),false);assert.equal(offered("sedan","sedan"),true);
  for(const body of TRUCKS){assert.equal(offered(body),true);assert.equal(bodyOffered(body,{ruleset:DELUXE_RULESET,families:new Set(["car"])}),false);}
  assert.equal(bodyOffered("sedan",{ruleset:CLASSIC_RULESET,families:new Set()}),true,"Classic keeps its own source checks");
});

// --- Grenades and damage ----------------------------------------------------------------------------------------------
test("a grenade may be set for this turn in Deluxe and for one second or more in Classic",()=>{
  assert.equal(grenadeDelayMin(DELUXE_RULESET),0);assert.equal(grenadeDelayMin(CLASSIC_RULESET),1);
  const input={value:"0",matches:()=>false,validity:{valid:true,badInput:false}};
  assert.equal(attackNumberError(input,"grenadeDelay",{grenadeDelayMin:0}),null);
  assert.match(attackNumberError(input,"grenadeDelay",{grenadeDelayMin:1}),/enter 1 or more\.$/);
  for(const name of ["record-sheet","driver-hub-gear"]) {
    const source=readFileSync(new URL(`../templates/${name}.hbs`,import.meta.url),"utf8"),fields=source.match(/<input[^>]*data-input="grenadeDelay"[^>]*>/g)??[];
    assert.ok(fields.length>0,name);
    for(const field of fields)assert.match(field,/min="\{\{(@root\.)?grenadeDelayMin\}\}"/,name);
  }
});

test("a live grenade's end is told in the encounter's own phases",()=>{
  const car={uuid:"Actor.v",name:"Car",type:"vehicle",system:{crew:[{actorId:"d",role:"driver"}]}},person={id:"d",uuid:"Actor.d",type:"driver",name:"Ann",system:{seatedVehicle:"Actor.v",health:{value:3,max:3}}};
  const label=ruleset=>insideGrenadeRows({sheetId:"s",person,actors:[car,person],state:active(ruleset,{grenades:[{id:"g",type:"smoke",fuse:"timer",insideVehicle:"Actor.v",detonatesAt:19}]})})[0]?.label;
  assert.match(label(DELUXE_RULESET),/timer ends turn 2, phase 10$/);assert.match(label(CLASSIC_RULESET),/timer ends turn 4, phase 5$/);
});

test("damage wording is true of each edition and Classic's is unchanged",()=>{
  assert.equal(damageTiming(CLASSIC_RULESET).fire,"damage resolves at phase end");
  assert.match(damageTiming(DELUXE_RULESET).sentence,/^Damage is rolled at once and applied as this phase ends/);
  const text=ruleset=>actionFeedbackText({action:"attack",actorUuid:"Actor.v"},"complete",{ruleset});
  assert.ok(text(DELUXE_RULESET).endsWith(damageTiming(DELUXE_RULESET).feedback));
  assert.equal(text(CLASSIC_RULESET),actionFeedbackText({action:"attack",actorUuid:"Actor.v"},"complete"));
  assert.deepEqual(Object.keys(rulesetContext(DELUXE_RULESET)).sort(),["damageTiming","grenadeDelayMin","phaseWords","ruleset"]);
});

// At 35 mph the short phase falls due in phase 8; phase 2 is the first that moves.
const ODD={phase:2};
test("no sheet template writes a turn's phases as a fixed number",()=>{
  for(const name of ["record-sheet","driver-hub-gear","driver-hub-health","tactical-bar"])
    assert.doesNotMatch(readFileSync(new URL(`../templates/${name}.hbs`,import.meta.url),"utf8"),/\b(five|ten|fifteen|5|10|15)[ -]phases?\b/i,name);
});

// --- Movement ---------------------------------------------------------------------------------------------------------
test("Deluxe names a maneuver by its set amount, and Classic keeps its free ones",()=>{
  assert.deepEqual(deluxeStep("bend",{angle:-90}),{key:"angle",kind:"tightBend",value:-90});
  assert.equal(deluxeStep("drift",{drift:.5}).kind,"steepDrift");assert.equal(deluxeStep("straight"),null);
  const values={distance:1,angle:30,skid:.25};
  const deluxe=movementInputPayload("swerve",values,{ruleset:DELUXE_RULESET});
  assert.deepEqual([deluxe.kind,deluxe.angle,"skid" in deluxe],["hardSwerve",30,false]);
  const free=movementInputPayload("swerve",values);
  assert.deepEqual(free,movementInputPayload("swerve",values,{ruleset:CLASSIC_RULESET}));assert.equal(free.kind,"swerve");
  const kinds=options=>movementInputView("straight",options).options.map(option=>option.value);
  assert.ok(kinds().includes("controlledSkid")&&kinds().includes("tStop"));
  for(const kind of ["controlledSkid","controlledSwerve","tStop"])assert.ok(!kinds({ruleset:DELUXE_RULESET}).includes(kind),kind);
});

test("the odd-speed half move is offered only in Deluxe, at an odd speed, once a turn and before it falls due",()=>{
  const choice=(speed,extra=ODD,ruleset=DELUXE_RULESET)=>halfMoveChoice({speed,state:active(ruleset,extra),turnState:{}});
  const offered=choice(35);
  assert.equal(offered.offered,true);assert.match(offered.label,/short move now: 0\.5" instead of 1"/);
  assert.equal(halfMoveChoice({speed:35,state:active(DELUXE_RULESET,ODD),elected:true}).allowance,.5);
  assert.equal(choice(30),null,"an even speed has none");assert.equal(choice(35,ODD,CLASSIC_RULESET),null);
  assert.equal(halfMoveChoice({speed:35,state:{...active(DELUXE_RULESET,ODD),active:false}}),null);
  assert.equal(halfMoveChoice({speed:35,state:active(DELUXE_RULESET,{phase:4}),turnState:{halfMovePhase:"e:1:2"}})?.offered??false,false,"taken already this turn");
  assert.equal(movementInputPayload("straight",{distance:.5},{ruleset:DELUXE_RULESET,halfMove:true}).halfMove,true);
  assert.ok(!("halfMove" in movementInputPayload("straight",{distance:.5},{ruleset:CLASSIC_RULESET,halfMove:true})));
  const codes=halfMove=>movementWarnings({vehicle:{speed:35,turnState:{}},state:active(DELUXE_RULESET,ODD),kind:"bend",distance:.5,halfMove}).map(row=>row.code);
  assert.ok(codes(true).includes("half-move-straight"));assert.ok(!codes(false).includes("half-move-straight"));
});

// --- The bar and the phase summary ------------------------------------------------------------------------------------
test("the bar draws one pip for each phase and moves the short phase to where it was taken",()=>{
  const actor=(turnState={})=>({type:"vehicle",uuid:"Actor.v",system:{speed:35,turnState}});
  const pips=(ruleset,turnState)=>buildPhasePipsContext({actor:actor(turnState),state:active(ruleset)}).pips;
  assert.equal(pips(DELUXE_RULESET).length,10);assert.equal(pips(CLASSIC_RULESET).length,5);
  assert.notDeepEqual(pips(DELUXE_RULESET,{halfMovePhase:"e:1:2"}).map(pip=>pip.label),pips(DELUXE_RULESET).map(pip=>pip.label));
  const width=phases=>computeRow1Folding({availableWidthPx:5000,phases}).usedWidthPx;
  assert.equal(width(10)-width(5),100);assert.equal(width(5),computeRow1Folding({availableWidthPx:5000}).usedWidthPx);
  const clock=(ruleset,phase)=>buildGateBadgeContext({state:active(ruleset,{phase})}).clockLabel;
  assert.match(clock(DELUXE_RULESET,8),/^T1·P8\/10 /);assert.match(clock(CLASSIC_RULESET,3),/^T1·P3 /);
});

test("the end-of-turn warning comes with the edition's last phase",()=>{
  const warning=(ruleset,phase)=>phaseEndRecoveryControls(active(ruleset,{phase}),{id:"gm",isGM:true},{phaseDebrisStatusValue:"damaged"}).phase5Warning;
  assert.match(warning(DELUXE_RULESET,10),/^Phase 10 warning/);assert.equal(warning(DELUXE_RULESET,5),"");
  assert.match(warning(CLASSIC_RULESET,5),/^Phase 5 warning/);
});

test("the phase summary counts to ten in Deluxe",()=>{
  const title=(ruleset,phase)=>phaseStatusContext({sheetId:"s",state:active(ruleset,{phase,participants:[]}),record:{uuid:"Actor.v",type:"vehicle",system:{}},resolve:()=>null}).title;
  assert.equal(title(DELUXE_RULESET,9),"Turn 1, phase 9 of 10");assert.equal(title(CLASSIC_RULESET,4),"Turn 1, phase 4");
});
