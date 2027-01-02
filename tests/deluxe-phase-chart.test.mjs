// SPDX-License-Identifier: GPL-3.0-only
// Focused behavioral tests for Original (Deluxe 1985) Live Phase Chart Matrix,
// 11-beat HUD strip, secret ACC speed lock/reveal, reflex Jump-In hierarchy,
// Phase Stops, empty-phase fast-forward, and immediate before/after-movement firing (#1029).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CLASSIC_RULESET as classic,DELUXE_RULESET as deluxe} from "../module/rules/ruleset.mjs";
import {buildPhaseChart,nextActivePhase} from "../module/rules/phase-chart.mjs";
import {canReclaimPriority,reflexRankMap} from "../module/rules/movement-order.mjs";
import {buildParticipantDrawerContext} from "../module/sheets/participant-drawer.mjs";
import {buildTacticalBarContext} from "../module/sheets/tactical-bar-vm.mjs";
import {createTacticalBarDispatch} from "../module/sheets/tactical-bar-actions.mjs";
import {legacyRules} from "../module/rules/profiles.mjs";
import {command,driver,vehicle,token,gun,scene,resetGameplay,saved,gm,owner,observer,hooks} from "./support/gameplay-fixture.mjs";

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

test("buildPhaseChart builds 11-beat Deluxe chart, odd-speed deadlines, and strict hidden redaction",()=>{
  const viper=mockCar("v1","Viper",{speed:60,reflexTotal:6,die:6,isOwner:true});
  const anvil=mockCar("v2","Anvil",{speed:45,reflexTotal:5,die:5});
  const shadow=mockCar("v3","Shadow",{speed:25,reflexTotal:2,die:2,hidden:true});
  const state={active:true,id:"e1",turn:1,phase:1,movementStarted:false,rules:rulesOf(deluxe),
    participants:[viper.uuid,anvil.uuid,shadow.uuid],
    accStage:{turn:"e1:1",open:true,locked:{[viper.uuid]:{speed:70},[shadow.uuid]:{speed:30}}},
    phaseStops:{"4":[viper.uuid],"7":[shadow.uuid]}};

  const gmChart=buildPhaseChart({state,participants:[viper,anvil,shadow],viewerIsGM:true});
  assert.equal(gmChart.isDeluxe,true);
  assert.equal(gmChart.beats.length,11);
  assert.equal(gmChart.beats[0].label,"ACC");
  assert.equal(gmChart.rows.length,3);
  assert.equal(gmChart.accLockedCount,2);
  assert.equal(gmChart.rows.find(r=>r.uuid===anvil.uuid).cells[8].isOddDeadline,true,"45 mph deadline on phase 9");
  assert.equal(gmChart.rows.find(r=>r.uuid===shadow.uuid).cells[2].moves,true,"25 mph moves on phase 3");

  const playerChart=buildPhaseChart({state,participants:[viper,anvil,shadow],viewerIsGM:false,viewerActorUuids:new Set([viper.uuid])});
  assert.equal(playerChart.rows.length,2,"hidden vehicle excluded from player matrix");
  assert.equal(playerChart.rows.some(r=>r.name==="Shadow"),false);
  assert.equal(playerChart.accLockedCount,1,"hidden lock excluded from player ACC count");
  assert.equal(playerChart.beats[7].hasStop,false,"hidden phase stop excluded from player timeline");
  assert.equal(playerChart.beats[4].hasStop,true,"own phase stop visible on phase 4");
  const viperRow=playerChart.rows.find(r=>r.uuid===viper.uuid);
  const anvilRow=playerChart.rows.find(r=>r.uuid===anvil.uuid);
  assert.equal(viperRow.reflex.total,6,"owner sees own reflex total");
  assert.equal(anvilRow.reflex.total,null,"opponent exact roll hidden");
  assert.equal(anvilRow.reflex.rank,2,"opponent public reflex rank shown");
});

test("canReclaimPriority and reflexRankMap enforce multi-tier reflex hierarchy",()=>{
  const a=mockCar("v1","A",{speed:60,reflexTotal:6});
  const b=mockCar("v2","B",{speed:60,reflexTotal:5});
  const c=mockCar("v3","C",{speed:60,reflexTotal:2});
  const state={id:"e1",turn:1,phase:1,participants:[a.uuid,b.uuid,c.uuid]};
  const ranks=reflexRankMap([a,b,c],state);
  assert.deepEqual([ranks.get(a.uuid),ranks.get(b.uuid),ranks.get(c.uuid)],[1,2,3]);

  const mA={speed:60,onFoot:false,reflexes:6,held:true,remaining:1};
  const mB={speed:60,onFoot:false,reflexes:5,held:true,remaining:1};
  const mC={speed:60,onFoot:false,reflexes:2,held:false,remaining:1};
  assert.equal(canReclaimPriority(mA,[mB,mC]),true,"R1 can jump in over R2 and R3");
  assert.equal(canReclaimPriority(mB,[mA,mC]),true,"R2 can jump in over R3 while R1 is holding");
  assert.equal(canReclaimPriority(mB,[{...mA,held:false},mC]),false,"R2 cannot override active R1");
  assert.equal(canReclaimPriority(mC,[mA,mB]),false,"R3 cannot jump in over R1 or R2");
});

test("Deluxe secret ACC lock and simultaneous reveal apply pre-deceleration braking checks",async()=>{
  const p1=driver("Kira"),p2=driver("Jax");
  const c1=vehicle("Viper",p1),c2=vehicle("Anvil",p2);
  game.actors.push(p1,p2,c1,c2);
  await command("build",c1);await command("build",c2);
  c1.system.speed=50;
  c2.system.speed=40;
  token(c1,300,600,0);token(c2,500,600,0);
  canvas.scene=scene;
  await command("start");
  c2.system.handling=-6;

  const target1=50+c1.system.acceleration;
  const lock1=await command("lockSpeed",c1,{speed:target1});
  assert.match(lock1,/locked in a speed choice/i);
  assert.doesNotMatch(lock1,new RegExp(String(target1)),"public lock notice must not leak secret speed");
  assert.equal(saved.accStage.locked[c1.uuid],true,"shared encounter state stores only boolean locked marker");
  assert.equal(c1.system.speed,50,"speed unchanged until reveal");

  await command("lockSpeed",c2,{speed:20});
  assert.equal(Object.keys(saved.accStage.locked).length,2);
  await assert.rejects(command("move",c1,{kind:"straight",distance:1}),/Reveal locked turn speeds/i,"cannot move in Phase 1 while unrevealed locks exist");
  await assert.rejects(command("next"),/Reveal locked turn speeds/i,"cannot advance Phase 1 while unrevealed locks exist");

  const reveal=await command("revealSpeeds");
  assert.match(reveal,/Simultaneous speed reveal/i);
  assert.equal(c1.system.speed,target1);
  assert.equal(c2.system.speed,20);
  assert.equal(Object.keys(saved.accStage.locked).length,0);
  assert.equal(saved.accStage.revealedTurn,`${saved.id}:1`);
  await assert.rejects(command("lockSpeed",c1,{speed:50}),/already been revealed/i,"cannot re-lock after reveal");
  // Anvil dropped 20 mph (D3) at -6 handling -> control target 5 (pre-deceleration 40 mph, vs target 2 at 20 mph).
  assert.ok(c2.system.turnState.crash,"20 mph Deluxe rapid decel triggers control check");
  assert.match(reveal,/control target 5/,"Deluxe rapid decel control check uses pre-deceleration speed (40 mph -> target 5)");

  await command("skipMovement",c1);
  await command("next");
  await assert.rejects(command("lockSpeed",c1,{speed:60}),/Phase 1/);
});

test("revealSpeeds isolates per-vehicle failures without losing other locked speeds",async()=>{
  const p1=driver("Kira"),p2=driver("Jax");
  const c1=vehicle("Viper",p1),c2=vehicle("Anvil",p2);
  game.actors.push(p1,p2,c1,c2);
  await command("build",c1);await command("build",c2);
  c1.system.speed=40;c2.system.speed=40;
  token(c1,300,600,0);token(c2,500,600,0);
  canvas.scene=scene;
  await command("start");

  await command("lockSpeed",c1,{speed:40+c1.system.acceleration});
  await command("lockSpeed",c2,{speed:30});
  // Disable Viper's power unit before reveal so Viper's acceleration fails while Anvil's braking still succeeds.
  const plant=c1.items.find(i=>i.system.kind==="plant");
  plant.system.durability.value=0;

  const reveal=await command("revealSpeeds");
  assert.match(reveal,/Failed to apply — Viper/i);
  assert.equal(c2.system.speed,30,"Anvil still applied despite Viper failure");
  assert.equal(Object.keys(saved.accStage.locked).length,0,"failed lock cleared so Phase 1 is not wedged");
  assert.equal(saved.accStage.revealedTurn,`${saved.id}:1`);
  // Phase 1 movement can now proceed normally.
  await command("skipMovement",c1);
  await command("next");
  assert.equal(saved.phase,2);
});

test("non-GM redacted participants preserve accurate public reflex ranks without leaking opponent rolls",()=>{
  const opponentRedacted={
    id:"v1",uuid:"Actor.v1",tokenUuid:"Scene.s.Token.v1",name:"Opponent",type:"vehicle",hidden:false,isOwner:false,
    publicReflexRank:1,
    system:{speed:60,destroyed:false,turnState:{phase:"e1:1:1",spent:0,heldMove:null,heli:null,halfMovePhase:null}}
  };
  const ownCar=mockCar("v2","OwnCar",{speed:60,reflexTotal:3,die:3,isOwner:true});
  ownCar.publicReflexRank=2;
  const state={active:true,id:"e1",turn:1,phase:1,movementStarted:false,rules:rulesOf(deluxe),
    participants:[opponentRedacted.uuid,ownCar.uuid]};
  const chart=buildPhaseChart({state,participants:[opponentRedacted,ownCar],viewerIsGM:false,viewerActorUuids:new Set([ownCar.uuid])});
  const oppRow=chart.rows.find(r=>r.uuid===opponentRedacted.uuid);
  const ownRow=chart.rows.find(r=>r.uuid===ownCar.uuid);
  assert.equal(oppRow.reflex.rank,1);
  assert.equal(oppRow.reflex.label,"R1");
  assert.equal(oppRow.reflex.total,null);
  assert.equal(oppRow.canToggleStop,false);
  assert.equal(ownRow.reflex.rank,2);
  assert.equal(ownRow.reflex.label,"R2 · Ref 3");
  assert.equal(ownRow.canToggleStop,true);
});

test("reclaimMovement lets a holding higher-reflex driver jump back in ahead of equal-speed peers",async()=>{
  const p1=driver("Kira"),p2=driver("Sera");
  const c1=vehicle("Viper",p1),c2=vehicle("Jackal",p2);
  c1.system.speed=60;c2.system.speed=60;
  game.actors.push(p1,p2,c1,c2);
  const t1=token(c1,300,600,0),t2=token(c2,500,600,0);
  canvas.scene=scene;
  await command("start");
  c1.system.turnState.reflexCheck.total=6;
  c2.system.turnState.reflexCheck.total=2;

  await assert.rejects(command("move",c2,{tokenUuid:t2.uuid,kind:"straight",distance:1}),/Viper is at the same speed/);
  await command("holdMovement",c1);
  // Viper reclaims priority before Jackal moves.
  const jumpReport=await command("reclaimMovement",c1);
  assert.match(jumpReport,/jumps in ahead/i);
  await assert.rejects(command("move",c2,{tokenUuid:t2.uuid,kind:"straight",distance:1}),/Viper is at the same speed/);
  await command("move",c1,{tokenUuid:t1.uuid,kind:"straight",distance:1});
  await command("move",c2,{tokenUuid:t2.uuid,kind:"straight",distance:1});
});

test("togglePhaseStop, togglePriorityPause, and skipEmptyPhases fast-forward empty Deluxe phases",async()=>{
  const p1=driver("Taro"),c1=vehicle("Brick",p1);
  c1.system.speed=20; // Deluxe 20 mph moves only on phases 4 and 7.
  game.actors.push(p1,c1);
  token(c1,400,600,0);
  canvas.scene=scene;
  await command("start");

  const plan=nextActivePhase({state:saved,participants:[c1],viewerIsGM:true});
  assert.equal(plan.phase,4);
  assert.deepEqual(plan.skippedPhases,[2,3]);

  await command("togglePriorityPause");
  assert.equal(saved.priorityPause,true);
  await command("togglePhaseStop",c1,{stopPhase:3});
  assert.deepEqual(saved.phaseStops["3"],[c1.uuid]);

  // Skipping from phase 1 must stop at pinned Phase 3 instead of jumping to Phase 4.
  await command("skipEmptyPhases");
  assert.equal(saved.phase,3);

  // Clear stop on Phase 3; next skip from Phase 4 after moving stops at Phase 7.
  await command("togglePhaseStop",c1,{stopPhase:3});
  await command("next");
  assert.equal(saved.phase,4);
  await command("skipMovement",c1);
  await command("skipEmptyPhases");
  assert.equal(saved.phase,7);
});

test("Deluxe 1985 allows immediate sequential firing before movement, never mid-move, while Classic stays phase-end",async()=>{
  // Deluxe: fire before moving and apply damage immediately.
  const p1=driver("Kira"),p2=driver("TargetPilot");
  const attacker=vehicle("Viper",p1),defender=vehicle("Target",p2);
  attacker.system.speed=60;defender.system.speed=0;
  game.actors.push(p1,p2,attacker,defender);
  const t1=token(attacker,400,800,0),t2=token(defender,400,500,0);
  canvas.scene=scene;
  const weapon=await gun(attacker);
  weapon.system.toHit=5;
  await command("start");

  const report=await command("attack",attacker,{person:p1.id,itemId:weapon.id,tokenUuid:t1.uuid,targetUuid:t2.uuid,side:"rear"});
  assert.ok(report);
  assert.equal(saved.pending.length,0,"Deluxe weapon damage settles immediately, not left in pending");
  assert.ok(defender.system.armor.rear.value<20,"target armor reduced immediately before phase advance");

  // Mid-move refusal in Deluxe: 105 mph moves 1.5" in phase 5; spending 1" leaves 0.5" mid-move.
  const p3=driver("Gunner2"),c3=vehicle("FastCar",p3);
  c3.system.speed=105;
  game.actors.push(p3,c3);
  const t3=token(c3,600,800,0);
  const w3=await gun(c3,{toHit:2,damage:"1d6"});
  await command("end");
  await command("start");
  saved.phase=5;
  await command("move",c3,{tokenUuid:t3.uuid,kind:"straight",distance:1});
  await assert.rejects(
    command("attack",c3,{person:p3.id,itemId:w3.id,tokenUuid:t3.uuid,targetUuid:t2.uuid,side:"rear"}),
    /mid-move/i
  );

  // Classic: firing before movement still refused and damage still queues to phase end.
  resetGameplay({ruleset:classic});
  const cp1=driver("P1"),cp2=driver("P2");
  const ca=vehicle("A",cp1),cd=vehicle("D",cp2);
  ca.system.speed=50;cd.system.speed=0;
  game.actors.push(cp1,cp2,ca,cd);
  const ct1=token(ca,400,800,0),ct2=token(cd,400,500,0);
  canvas.scene=scene;
  const cw=await gun(ca);
  cw.system.toHit=5;
  await command("start");
  await assert.rejects(
    command("attack",ca,{person:cp1.id,itemId:cw.id,tokenUuid:ct1.uuid,targetUuid:ct2.uuid,side:"rear"}),
    /still has movement/i
  );
  await command("move",ca,{tokenUuid:ct1.uuid,kind:"straight",distance:1});
  await command("attack",ca,{person:cp1.id,itemId:cw.id,tokenUuid:ct1.uuid,targetUuid:ct2.uuid,side:"rear"});
  assert.equal(saved.pending.length,1,"Classic keeps attack hit queued until phase end");
  assert.equal(cd.system.armor.rear.value,20,"Classic target armor unchanged until phase end");
});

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
  assert.deepEqual(queried.map(q=>q.action),["lockSpeed"],"lockSpeed dispatches through private GM query transport");
  assert.deepEqual(sent.map(s=>s.action),["revealSpeeds","reclaimMovement","togglePhaseStop","togglePriorityPause"]);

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

test("live-regression: non-GM owner can toggle own phase stops, non-owner is rejected, and lockSpeed chat command is whispered and scrubbed",async()=>{
  const aDrv=driver("Driver A"),bDrv=driver("Driver B");
  const carA=vehicle("Anvil",aDrv),carB=vehicle("Taro",bDrv);
  carB.testUserPermission=u=>Boolean(u?.isGM);
  game.actors.push(aDrv,bDrv,carA,carB);
  await command("build",carA);await command("build",carB);
  carA.system.speed=40;carB.system.speed=40;
  token(carA,200,200,0);token(carB,500,200,180);
  canvas.scene=scene;
  const {execute,requestAction}=await import("../module/services/gameplay.mjs");

  await command("start");
  const phase=`${saved.id}:${saved.turn}:${saved.phase}`;

  // Non-GM owner can pin and clear their own phase stop (previously failed due to inverted !owned() assertion).
  const pinMsg=await execute({action:"togglePhaseStop",actorUuid:carA.uuid,payload:{stopPhase:3,phase}},owner);
  assert.match(pinMsg,/pinned a phase stop on Phase 3/);
  assert.deepEqual(saved.phaseStops["3"],[carA.uuid]);
  const clearMsg=await execute({action:"togglePhaseStop",actorUuid:carA.uuid,payload:{stopPhase:3,phase}},owner);
  assert.match(clearMsg,/cleared its phase stop on Phase 3/);
  assert.equal(saved.phaseStops["3"],undefined);

  // Non-GM non-owner is still rejected from toggling an opponent's phase stop.
  await assert.rejects(()=>execute({action:"togglePhaseStop",actorUuid:carB.uuid,payload:{stopPhase:3,phase}},owner),/own/i);
  await assert.rejects(()=>execute({action:"togglePhaseStop",actorUuid:carA.uuid,payload:{stopPhase:3,phase}},observer),/own/i);

  // lockSpeed must route via private GM query (never a public ChatMessage carrying speed) and omit secret speed from the report card flags.
  const {usesGmQuery}=await import("../module/services/gameplay.mjs");
  assert.equal(usesGmQuery("lockSpeed"),true,"lockSpeed must use point-to-point GM query transport");
  const prevUser=globalThis.game.user;
  const prevChatMessage=globalThis.ChatMessage;
  const prevActiveGM=globalThis.game.users.activeGM;
  globalThis.game.user=owner;
  globalThis.game.users.activeGM={...gm,query:async(_name,data)=>{
    const caller=globalThis.game.user;
    globalThis.game.user=gm;
    try { return await execute({action:data.action,actorUuid:data.actorUuid,payload:data.payload},owner); }
    finally { globalThis.game.user=caller; }
  }};
  globalThis.ChatMessage={create:async data=>({id:"m-lock",...structuredClone(data)})};
  let createdMsg;
  try {
    createdMsg=await requestAction("lockSpeed",carA.uuid,{speed:30,phase});
  } finally {
    globalThis.game.user=prevUser;
    globalThis.game.users.activeGM=prevActiveGM;
    if(prevChatMessage===undefined)delete globalThis.ChatMessage;else globalThis.ChatMessage=prevChatMessage;
  }
  const payloadAfter=createdMsg.flags?.["ballistic-asphalt"]?.command?.payload;
  assert.equal(payloadAfter?.speed,undefined,"Secret target speed must never be written to lockSpeed ChatMessage flags");
  assert.equal(payloadAfter?.pushPlant,undefined,"Secret pushPlant flag must never be written to lockSpeed ChatMessage flags");
  assert.equal(saved.accStage.locked[carA.uuid],true,"GM query still recorded boolean locked marker");
});
