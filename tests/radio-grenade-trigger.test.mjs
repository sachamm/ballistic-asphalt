// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  GRENADE_RADIO_TRIGGER_COST,GRENADE_RADIO_TRIGGER_SOURCE,
  grenadeFuseConfig,grenadeTimerSetting,grenadeSchedule,grenadePhaseStatus,grenadeBounce
} from "../module/rules/grenades.mjs";
import {grenadePickupRefusal} from "../module/rules/grenade-pickup.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {driver,vehicle,token,scene,command,resetGameplay,saved,observer} from "./support/gameplay-fixture.mjs";

const allowBooks=(books=[])=>{
  const set=new Set(books.map(publicationSettingKey));
  const orig=game.settings.get;
  game.settings.get=(scope,key)=>set.has(key)?true:orig(scope,key);
};

const queueRolls=totals=>{
  const queue=[...totals];
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      const total=queue.length?queue.shift():6;
      this.total=total;
      this.dice=[{results:[{result:total,active:true}]}];
      return this;
    }
  };
};

async function nextTurn(...people) {
  saved.turn++;
  saved.phase=1;
  for(const person of people)await command("finishPedestrianMove",person);
}

beforeEach(()=>{resetGameplay();canvas.scene=scene;});

test("radio trigger pure rules add $50, replace the timer, bounce normally, and never self-detonate",()=>{
  assert.equal(GRENADE_RADIO_TRIGGER_COST,50);
  assert.deepEqual(GRENADE_RADIO_TRIGGER_SOURCE,{publication:"catalog-2039-1989",page:32});
  const cfg=grenadeFuseConfig({fuse:"radio",baseCost:25});
  assert.equal(cfg.fuse,"radio");
  assert.equal(cfg.radioTriggerCost,50);
  assert.equal(cfg.impactFuseCost,0);
  assert.equal(cfg.totalCost,75);

  assert.throws(()=>grenadeTimerSetting({turn:1,phase:1},{fuse:"radio",delay:2}),/radio trigger replaces the timer/i);

  const sched=grenadeSchedule({turn:1,phase:1},{fuse:"radio",placed:false});
  assert.equal(sched.detonatesAt,null);
  assert.equal(sched.landsAt,sched.activatedAt+5);

  const flying=grenadePhaseStatus({status:"flying",fuse:"radio",landsAt:10,detonatesAt:null},{turn:1,phase:1},{endPhase:true});
  assert.equal(flying.shouldLand,false);assert.equal(flying.shouldDetonate,false);
  const landed=grenadePhaseStatus({status:"landed",fuse:"radio",landsAt:5,detonatesAt:null},{turn:9,phase:5},{endPhase:true});
  assert.equal(landed.shouldDetonate,false);

  const bounced=grenadeBounce({x:2,y:2},{incoming:{x:1,y:0},normal:{x:-1,y:0},distanceDie:3,fuse:"radio"});
  assert.equal(bounced.x,1.5);
  assert.match(grenadePickupRefusal({status:"landed",fuse:"radio",scene:"s",position:{x:1,y:1}},{scene:"s",center:{x:1,y:1}}),/Only a timed grenade/);
});

test("buying and setting up a radio-triggered grenade requires both 2039 Catalog and Compendium and charges +$50",async()=>{
  const ped=driver("Grenadier");
  ped.system.campaign={fundsBase:500,ledger:{},ledgerVersion:1,log:[],skills:[],skillPoints:[],general:0,prestige:0,months:0};
  game.actors.push(ped);

  // Refused when 2039 Catalog or Compendium is disabled.
  await assert.rejects(command("setupPersonal",ped,{preset:"blastGrenade",radioTrigger:true}),/2039 Catalog/);
  allowBooks(["catalog-2039-1989"]);
  await assert.rejects(command("setupPersonal",ped,{preset:"blastGrenade",radioTrigger:true}),/Compendium/);

  // Both allowed; impact + radio together is refused.
  allowBooks(["catalog-2039-1989","compendium-2e-1990"]);
  await assert.rejects(command("setupPersonal",ped,{preset:"blastGrenade",impactFuse:true,radioTrigger:true}),/not both/);

  // Purchase adds $50 ($25 base + $50 radio trigger = $75).
  const text=await command("buyPersonal",ped,{preset:"blastGrenade",radioTrigger:true});
  assert.match(text,/for \$75/);
  const gren=ped.items.at(-1);
  assert.equal(gren.system.grenadeFuse,"radio");
  assert.equal(gren.system.cost,75);
});

test("a placed radio-triggered grenade waits across phase ends, honors radio roll/retry cooldown, and detonates on signal",async()=>{
  allowBooks(["catalog-2039-1989","compendium-2e-1990"]);
  const op=driver("Demolitions"),foe=driver("Target");
  game.actors.push(op,foe);
  const tOp=token(op,200,200,0),tFoe=token(foe,225,200,0);
  await command("setupPersonal",op,{preset:"radioSender"});
  await command("setupPersonal",op,{preset:"blastGrenade",radioTrigger:true});
  const gren=op.items.find(i=>i.system.kind==="personalGrenade");

  await command("start");
  await command("finishPedestrianMove",op);
  await command("finishPedestrianMove",foe);

  // Place adjacent to operator's center (2.25", 2.50"): lands immediately without detonating.
  const placedText=await command("throwGrenade",op,{itemId:gren.id,tokenUuid:tOp.uuid,x:2.25,y:2.5});
  assert.match(placedText,/radio trigger/);
  assert.equal(saved.grenades.length,1);
  assert.equal(saved.grenades[0].status,"landed");
  assert.equal(saved.grenades[0].fuse,"radio");
  const grenadeId=saved.grenades[0].id;

  // Advancing phase/turn does NOT detonate it.
  await command("next");
  assert.equal(saved.grenades.length,1);
  assert.equal(saved.pending.length,0);

  // Non-owner cannot trigger it.
  await nextTurn(op,foe);
  await assert.rejects(execute({actorUuid:op.uuid,action:"radioSignal",payload:{grenadeId,phase:phaseKey(saved)}},observer),/own/i);

  // Miss on radio roll (roll 3 vs 4 at close range) leaves grenade intact and enforces retry cooldown next turn.
  queueRolls([3]);
  const miss=await command("radioSignal",op,{grenadeId});
  assert.match(miss,/Miss\. Retry from turn/);
  assert.equal(saved.grenades.length,1);

  await nextTurn(op,foe);
  await assert.rejects(command("radioSignal",op,{grenadeId}),/full turn/);

  // Two turns later, roll 6 hits and detonates the fragmentation grenade onto Target!
  await nextTurn(op,foe);
  queueRolls([6,4]); // radio roll 6 >= 4, blast roll 4
  const boom=await command("radioSignal",op,{grenadeId});
  assert.match(boom,/radio roll 6 against 4/);
  assert.equal(saved.grenades.length,0);
  assert.equal(saved.grenadeHistory.at(-1).id,grenadeId);
  assert.ok(saved.pending.some(hit=>hit.actorUuid===foe.uuid));
});

test("a radio-triggered grenade in flight cannot be signaled until it lands, and throwing it out preserves radioOwner",async()=>{
  allowBooks(["catalog-2039-1989","compendium-2e-1990"]);
  const op=driver("Thrower"),mate=driver("Passenger");
  const car=vehicle("Van",op);
  car.system.crew.push({actorId:mate.id,role:"passenger"});
  game.actors.push(op,mate,car);
  await command("build",car);
  token(car,300,300,0);
  await command("setupPersonal",op,{preset:"radioSender"});
  await command("setupPersonal",op,{preset:"smokeGrenade",radioTrigger:true});
  const gren=op.items.find(i=>i.system.kind==="personalGrenade");

  await command("start");
  // Throw from stationary vehicle: in flight for 5 phases.
  await command("throwGrenade",op,{itemId:gren.id,firingSide:"left",x:1.5,y:3.0});
  const grenadeId=saved.grenades[0].id;
  saved.turn++;saved.phase=1;
  saved.grenades[0].landsAt=999;
  await assert.rejects(command("radioSignal",op,{grenadeId}),/Wait for the radio-triggered grenade to land/);

  // Simulate natural 2-3 drop inside vehicle, then passenger throws it out: original thrower retains radioOwner and can detonate it after landing!
  saved.grenades[0].status="landed";
  saved.grenades[0].insideVehicle=car.uuid;
  saved.grenades[0].position={x:3.0,y:3.0};
  const outText=await command("throwOutGrenade",mate,{grenadeId,firingSide:"left",x:1.5,y:3.0});
  assert.match(outText,/radio trigger remains live/);
  assert.equal(saved.grenades[0].radioOwner,op.uuid);
  // Once landed, original owner signals and detonates the smoke grenade, placing a smoke cloud!
  saved.grenades[0].status="landed";
  saved.grenades[0].position={x:1.5,y:3.0};
  queueRolls([6]);
  const smokeBoom=await command("radioSignal",op,{grenadeId});
  assert.match(smokeBoom,/smoke grenade: 1-inch field placed/);
  assert.equal(saved.grenades.length,0);
  assert.equal(scene.drawings.contents.length,1);
});
