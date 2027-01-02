// SPDX-License-Identifier: GPL-3.0-only
// Tactical Bar, phase forecasts and participant drawer controls (#1029).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CLASSIC_RULESET as classic,DELUXE_RULESET as deluxe} from "../module/rules/ruleset.mjs";
import {buildParticipantDrawerContext} from "../module/sheets/participant-drawer.mjs";
import {encounterActionDescriptors} from "../module/sheets/view-models/encounter-actions.mjs";
import {buildPhasePipsContext,buildTacticalBarContext} from "../module/sheets/tactical-bar-vm.mjs";
import {createTacticalBarDispatch} from "../module/sheets/tactical-bar-actions.mjs";
import {legacyRules} from "../module/rules/profiles.mjs";
import {command,driver,vehicle,token,scene,resetGameplay,saved,gm,owner} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay({ruleset:deluxe}));

const rulesOf=ruleset=>({...legacyRules(),options:{},informationMode:"public",ruleset});

function mockCar(id,name,{speed=40,reflexTotal=4,die=4,modifier=0,heldMove=null,halfMovePhase=null,lastFired="",hidden=false,isOwner=false,phase="e1:1:1"}={}) {
  const person={id:`d-${id}`,uuid:`Actor.d-${id}`,name:`${name} Driver`,type:"driver",system:{health:{value:3,max:3},lastFired,seatedVehicle:`Actor.${id}`}};
  return {
    id,uuid:`Actor.${id}`,tokenUuid:`Scene.s.Token.${id}`,name,type:"vehicle",hidden,isOwner,driver:person,crewActors:[person],
    system:{
      speed,acceleration:10,topSpeed:100,handling:3,handlingClass:3,destroyed:false,
      power:{value:100,max:100},
      tires:["front-left","front-right","rear-left","rear-right"].map(corner=>({label:corner,corner,value:6,max:6,missing:false})),
      design:{body:"midsize"},crew:[{actorId:person.id,role:"driver"}],
      turnState:{
        phase,spent:0,maneuvered:false,heldMove,halfMovePhase,
        reflexCheck:{version:1,status:"rolled",encounterId:"e1",driverUuid:person.uuid,formula:"1d6",dice:[die],die,modifier,total:reflexTotal,handlingBonus:reflexTotal>=6?2:reflexTotal===5?1:0}
      }
    }
  };
}

test("Tactical Bar VM and Participant Drawer render 11-beat strip, Master Phase Matrix, Deluxe brake ladder, and new actions",async()=>{
  const viper=mockCar("v1","Viper",{speed:60,reflexTotal:6,die:6,heldMove:"e1:1:1@60",isOwner:true});
  const jackal=mockCar("v2","Jackal",{speed:60,reflexTotal:2,die:2});
  const state={active:true,id:"e1",turn:1,phase:1,movementStarted:false,rules:rulesOf(deluxe),
    participants:[viper.uuid,jackal.uuid],accStage:{turn:"e1:1",open:true,locked:{[viper.uuid]:{speed:65}}}};

  const plantItem={id:"plant1",type:"component",system:{kind:"plant",location:"equipment",durability:{value:10,max:10}}};
  const ctx=buildTacticalBarContext({
    state,user:gm,actor:viper,items:[plantItem],actors:[viper.driver,jackal.driver],crewActors:[viper.driver],participants:[viper,jackal],
    actingToken:{uuid:viper.tokenUuid,name:viper.name,isOwner:true},
    isVehicleOwner:true,activeTraySection:"speed",trayOpen:true
  });
  assert.equal(ctx.phaseStrip.visible,true);
  assert.equal(ctx.phaseStrip.beats.length,11);
  assert.equal(ctx.phaseStrip.canRevealSpeeds,true);
  assert.equal(ctx.phaseStrip.canJumpIn,true);
  assert.equal(ctx.tray.speed.canLockSpeed,true);
  assert.equal(ctx.tray.speed.brakeLadder.rows.some(r=>r.difficulty==="Crash Table 1"),true,"Deluxe direct-crash brake row formatted cleanly");
  assert.equal(ctx.tray.speed.brakeLadder.rows.some(r=>r.difficulty.includes("null")),false);

  const p2Ctx=buildTacticalBarContext({
    state:{...state,phase:2,movementStarted:true},user:owner,actor:viper,participants:[viper,jackal],
    actingToken:{uuid:viper.tokenUuid,name:viper.name,isOwner:true},isVehicleOwner:true
  });
  assert.equal(p2Ctx.row2.verbs.some(v=>v.id==="speed"),false,"Speed verb moved out of primary Row 2 in Deluxe Phase 2+");
  assert.match(p2Ctx.tray.speed.disabledReason,/Phase 1/);

  const drawerCtx=buildParticipantDrawerContext({state,participants:[viper,jackal],viewerIsGM:true,activeActorUuid:viper.uuid});
  assert.equal(drawerCtx.phaseLabel,"Turn 1 · Phase 1 / 10");
  assert.equal(drawerCtx.phaseChart.visible,true);
  assert.equal(drawerCtx.phaseChart.beats.length,11);
  assert.equal(drawerCtx.rows.find(r=>r.uuid===viper.uuid).canJumpIn,true);

  const sent=[],queried=[];
  const dispatch=createTacticalBarDispatch({
    requestAction:async(action,actorUuid,payload)=>{sent.push({action,actorUuid,payload});return {id:`m-${sent.length}`,flags:{"ballistic-asphalt":{request:{status:"complete"}}}};},
    requestGmQueryReport:async(action,actorUuid,payload)=>{queried.push({action,actorUuid,payload});return {id:`q-${queried.length}`,flags:{"ballistic-asphalt":{status:"complete"}}};}
  });
  const baseArgs=()=>({ui:{},app:{},input:{state,user:gm,actor:viper,actingToken:{uuid:viper.tokenUuid,actorUuid:viper.uuid,isOwner:true},participants:[viper,jackal]},context:ctx});
  await dispatch({...baseArgs(),action:"barLockSpeed",target:{dataset:{}}});
  await dispatch({...baseArgs(),action:"barRevealSpeeds",target:{dataset:{}}});
  await dispatch({...baseArgs(),action:"barReclaimMovement",target:{dataset:{}}});
  await dispatch({...baseArgs(),action:"barTogglePhaseStop",target:{dataset:{phase:"4"}}});
  await dispatch({...baseArgs(),action:"barTogglePriorityPause",target:{dataset:{}}});
  assert.deepEqual(queried.map(q=>q.action),["lockSpeed","togglePhaseStop"]);
  assert.deepEqual(sent.map(s=>s.action),["revealSpeeds","reclaimMovement","togglePriorityPause"]);

  const drawerHbs=readFileSync(new URL("../templates/participant-drawer.hbs",import.meta.url),"utf8");
  assert.match(drawerHbs,/data-drawer-matrix/);
  assert.match(drawerHbs,/data-action="drawerJumpIn"/);

  // Non-GM viewer must never get Hold or Jump in controls for unowned opponents in the Order drawer.
  const playerDrawer=buildParticipantDrawerContext({
    state,
    participants:[{...viper,isOwner:false},{...jackal,isOwner:true}],
    viewerIsGM:false,
    activeActorUuid:jackal.uuid
  });
  const opponentRow=playerDrawer.rows.find(r=>r.uuid===viper.uuid);
  const opponentChartRow=playerDrawer.phaseChart.rows.find(r=>r.uuid===viper.uuid);
  assert.equal(opponentRow.canHold,false,"Non-GM viewer cannot Hold an unowned opponent");
  assert.equal(opponentRow.canJumpIn,false,"Non-GM viewer cannot Jump in an unowned opponent");
  assert.equal(opponentChartRow.canToggleStop,false,"Non-GM viewer cannot toggle stops on an unowned opponent");
});

test("reveal closes the Speed descriptor and tray for an unlocked vehicle",async()=>{
  const cars=[];
  for(const name of ["Viper","Anvil"]) {
    const pilot=driver(name+" pilot"),car=vehicle(name,pilot);
    game.actors.push(pilot,car);
    await command("build",car);
    car.system.speed=0;
    token(car,300+cars.length*200,600,0);
    cars.push(car);
  }
  canvas.scene=scene;
  await command("start");
  const [a,b]=cars;
  await command("lockSpeed",a,{speed:5});
  await command("revealSpeeds");
  await assert.rejects(command("speed",b,{speed:5}),/already been revealed/i);
  assert.equal(a.system.speed,5);
  assert.equal(b.system.speed,0);
  const input={state:saved,actor:b,participants:[a,b],items:b.items.contents,user:gm,gm:true,isVehicleOwner:true};
  const speed=encounterActionDescriptors(input).actions.find(action=>action.id==="speed");
  assert.equal(speed.available,false);
  assert.match(speed.availability.reason,/already been revealed/i);
  const tray=buildTacticalBarContext(input).tray.speed;
  assert.equal(tray.available,false);
  assert.match(tray.disabledReason,/already been revealed/i);
  assert.equal(tray.canLockSpeed,false);
});

test("pedestrian pips forecast the full turn for runners, crawlers and redacted opponents",()=>{
  const person=driver("Walker");
  const state={active:true,id:"e",turn:1,phase:1,participants:[person.uuid],rules:rulesOf(deluxe)};
  person.system.onFoot=true;
  person.system.pedestrian={pace:"run",speed:12.5};
  function verify(actor,phases) {
    assert.deepEqual(buildPhasePipsContext({actor,state}).pips.filter(p=>p.inches>0).map(p=>p.phase),phases);
  }
  verify(person,[1,3,5,7,9]);
  const publicRow={type:"driver",uuid:person.uuid,system:{},footSpeed:12.5,footAllowance:.25};
  verify(publicRow,[1,3,5,7,9]);
  person.system.pedestrian={pace:"crawl",prone:true};
  verify(person,[4,7]);
  verify({...publicRow,footAllowance:0,footSchedule:[0,0,0,.25,0,0,.25,0,0,0]},[4,7]);
});

function walker() {
  const person=driver("Walker");
  person.system.onFoot=true;
  person.isOwner=true;
  return person;
}

test("silent phase stop successes and refusals release the same command gate without a chat card",async()=>{
  const actor=walker(),ui={};
  const state={id:"e1",turn:1,phase:1,active:true,participants:[actor.uuid],rules:rulesOf(deluxe)};
  const input={user:gm,state,actor,participants:[actor]};
  const context=buildTacticalBarContext(input);
  for(const status of ["complete","failed","complete"]) {
    const dispatch=createTacticalBarDispatch({requestGmQueryReport:async()=>({silent:true,status})});
    const result=await dispatch({action:"barTogglePhaseStop",target:{dataset:{phase:"7"}},ui,app:{},input,context});
    assert.equal(result.terminal,true);
    assert.equal(result.released,true);
    assert.equal(result.entry.status,status);
    assert.equal(ui.commandGate.allEntries()[0].status,status);
  }
});

test("owners and GMs can pin a pedestrian stop from the strip and matrix",async()=>{
  const person=walker();
  const state={id:"e1",turn:1,phase:1,active:true,participants:[person.uuid],rules:rulesOf(deluxe)};
  const sent=[];
  const dispatch=createTacticalBarDispatch({requestGmQueryReport:async(action,uuid,payload)=>{
    sent.push({action,uuid,payload});
    return {id:"stop",flags:{"ballistic-asphalt":{status:"complete"}}};
  }});
  for(const user of [owner,gm]) {
    const actor={...person,isOwner:user===owner};
    const input={user,state,actor,participants:[actor],isVehicleOwner:actor.isOwner};
    const context=buildTacticalBarContext(input);
    assert.equal(context.phaseStrip.canPinStop,true);
    const drawer=buildParticipantDrawerContext({state,participants:[actor],viewerIsGM:user.isGM});
    assert.equal(drawer.phaseChart.rows[0].canToggleStop,true);
    const result=await dispatch({action:"barTogglePhaseStop",target:{dataset:{phase:"7"}},ui:{},app:{},input,context});
    assert.equal(result.ok,true);
    assert.deepEqual(sent.at(-1),{action:"togglePhaseStop",uuid:actor.uuid,payload:{phase:"e1:1:1",stopPhase:7}});
  }
  assert.equal(sent.length,2);
});

for(const type of ["vehicle","pedestrian"])test(`drawer ${type} actions use row permissions and obligations independently of selection`,async()=>{
  const row=type==="vehicle"?mockCar("v1","Viper",{isOwner:true}):walker();
  const other=mockCar("v2","Other");
  const sent=[];
  const record=async(action,uuid,payload)=>{
    sent.push({action,uuid,payload});
    return {id:"m"+sent.length,flags:{"ballistic-asphalt":{status:"complete"}}};
  };
  const dispatch=createTacticalBarDispatch({requestAction:record,requestGmQueryReport:record});
  const state={id:"e1",turn:1,phase:1,active:true,participants:[row.uuid,other.uuid],rules:rulesOf(deluxe)};
  const allowed=uuid=>uuid===row.uuid;
  const obligations={mayHold:allowed,mayReclaim:allowed};
  async function click(action,{user=owner,actor=null,participant=row,phase="4",permitted=obligations,encounter=state}={}) {
    const input={state:encounter,user,actor,participants:[participant,other],
      actingToken:actor?{uuid:actor.tokenUuid,actorUuid:actor.uuid}:null,obligations:{orderRefusalFor:()=>null,...permitted}};
    const context=buildTacticalBarContext(input);
    const ui={};
    const result=await dispatch({action,target:{dataset:{participantUuid:participant.uuid,phase}},ui,app:{},input,context});
    if(result.ok)assert.equal(ui.commandGate.allEntries()[0].sourceActorUuid,participant.uuid);
    return result;
  }
  for(const [button,command] of [["barTogglePhaseStop","togglePhaseStop"],["barHoldMovement","holdMovement"],["barReclaimMovement","reclaimMovement"]]) {
    if(type==="pedestrian"&&command!=="togglePhaseStop") {
      const count=sent.length;
      assert.equal((await click(button)).ok,false);
      assert.equal(sent.length,count);
      continue;
    }
    const unowned={...row,isOwner:false};
    for(const options of [{user:gm,participant:unowned},{user:owner},{actor:other}]) {
      assert.equal((await click(button,options)).ok,true);
      assert.deepEqual(sent.at(-1),{action:command,uuid:row.uuid,payload:{phase:"e1:1:1",...(command==="togglePhaseStop"?{stopPhase:4}:{})}});
    }
    other.system.destroyed=true;
    assert.equal((await click(button,{actor:other})).ok,true);
    other.system.destroyed=false;
    const count=sent.length;
    assert.equal((await click(button,{participant:unowned})).ok,false);
    assert.equal((await click(button,{participant:{...row,system:{...row.system,destroyed:true}}})).ok,false);
    assert.equal((await click(button,{encounter:{...state,participants:[other.uuid]}})).ok,false);
    if(command==="togglePhaseStop") {
      assert.equal((await click(button,{phase:"11"})).ok,false);
      assert.equal((await click(button,{phase:"6",encounter:{...state,rules:rulesOf(classic)}})).ok,false);
    } else {
      assert.equal((await click(button,{permitted:{mayHold:()=>false,mayReclaim:()=>false}})).ok,false);
    }
    assert.equal(sent.length,count);
  }
});
