// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 47: speargun, lined spear and swim fins (#27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalClip,personalLoad,personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {boxMagazineSpec} from "../module/rules/ammo-box.mjs";
import {wearsSwimFins,swimFinsChange,SWIM_FINS_PUT_ON_PHASES,SWIM_FINS_REMOVE_PHASES,SWIM_FINS_SPEED} from "../module/rules/swim-fins.mjs";
import {waterStepEffect} from "../module/rules/pedestrian-water.mjs";
import {pedestrianAllowance} from "../module/rules/pedestrians.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,token,command,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const waterRegion=(name,depthFeet,x,y,width,height)=>{
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";region.uuid=`Scene.scene.Region.${region.id}`;
  Object.assign(region.source,{name,shapes:[{type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet}}}});
  region.update=async update=>{for(const [path,value] of Object.entries(update))mergePath(region.source,path,value);return region;};
  scene.regions.push(region);return region;
};
const fixedRoll=value=>{
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      if(/^\d+$/.test(this.formula)){this.total=Number(this.formula);this.dice=[];return this;}
      const m=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);
      const count=m?Number(m[1]):1,sides=m?Number(m[2]):6,mod=Number(m?.[3]??0);
      const values=Array(count).fill(Math.min(value,sides));
      this.total=values.reduce((a,b)=>a+b,0)+mod;
      this.dice=[{results:values.map(result=>({result,active:true}))}];
      return this;
    }
  };
};

beforeEach(resetGameplay);

test("Compendium presets carry exact printed values and publication gating",async()=>{
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.speargun),{publication:BOOK,page:47});
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.linedSpear),{publication:BOOK,page:47});
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.swimFins),{publication:BOOK,page:47});
  assert.deepEqual([PERSONAL_PRESETS.speargun.system.cost,PERSONAL_PRESETS.speargun.system.ge,PERSONAL_PRESETS.speargun.system.toHit,PERSONAL_PRESETS.speargun.system.damage,PERSONAL_PRESETS.speargun.system.ammunition.max,PERSONAL_PRESETS.speargun.system.ammoCost],[200,2,8,"2",1,15]);
  assert.equal(personalLoadedPrice(PERSONAL_PRESETS.speargun),215);
  assert.deepEqual([PERSONAL_PRESETS.linedSpear.system.cost,PERSONAL_PRESETS.linedSpear.system.ge],[20,1/3]);
  assert.deepEqual([PERSONAL_PRESETS.swimFins.system.cost,PERSONAL_PRESETS.swimFins.system.ge],[50,1]);

  const spare=personalClip("speargun","standard");
  assert.deepEqual([spare.name,spare.system.kind,spare.system.cost,spare.system.ge,spare.system.ammunition.max],["Spare spear","personalShell",15,1/3,1]);
  assert.throws(()=>personalClip("speargun","extended"),/no extended clip/);
  assert.throws(()=>boxMagazineSpec("speargun","standard"),/not single spears/);

  const diver=driver("Diver");game.actors.push(diver);
  await assert.rejects(command("setupPersonal",diver,{preset:"speargun"}),/which this world does not allow/);
  await assert.rejects(command("setupPersonal",diver,{preset:"swimFins"}),/which this world does not allow/);
});

test("speargun fires 1 shot for 2 damage at to-hit 8 and reloads over 2 seconds (10 phases) without helper shortening",async()=>{
  allow();
  const diver=driver("Diver"),target=driver("Swimmer"),helper=driver("Buddy");
  diver.system.campaign={general:0,fundsBase:1000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:2}],log:[]};
  game.actors.push(diver,target,helper);
  await command("setupPersonal",diver,{preset:"speargun"});
  const gun=diver.items.at(-1);
  await command("setupPersonalClip",diver,{itemId:gun.id,clipType:"standard"});
  const spear=diver.items.at(-1);
  await command("setupPersonal",diver,{preset:"linedSpear"});
  const lined=diver.items.at(-1);
  assert.ok(Math.abs(personalLoad(diver.items.contents)-(2+2/3))<1e-9);

  token(diver,200,200,0);
  const targetTok=token(target,400,200,0);
  token(helper,200,225,0);
  canvas.scene=scene;
  fixedRoll(5); // 2d6 = 10 + 2 handgunner vs 8 -> hit for 2 damage
  await command("start");
  await command("pedestrianPace",target,{pace:"stationary"});
  await command("pedestrianPace",helper,{pace:"stationary"});
  await command("finishPedestrianMove",diver);
  await command("finishPedestrianMove",target);
  await command("finishPedestrianMove",helper);

  // Refuses reloading while already loaded
  await assert.rejects(command("reloadPersonal",diver,{itemId:gun.id,clipId:spear.id}),/speargun is already loaded/);

  await command("personalAttack",diver,{itemId:gun.id,targetUuid:targetTok.uuid});
  assert.equal(gun.system.ammunition.value,0);
  for(let i=0;i<5;i++)await command("next");
  assert.equal(target.system.health.value,1,"speargun deals 2 personal damage (3 -> 1)");

  // Refuses helper shortening on speargun
  await command("finishPedestrianMove",diver);
  await assert.rejects(command("reloadPersonal",diver,{itemId:gun.id,clipId:lined.id,person:helper.id}),/only the bazooka reload/);

  // Reloading with lined spear takes 10 phases (2 seconds) and consumes the spare
  const started=await command("reloadPersonal",diver,{itemId:gun.id,clipId:lined.id});
  assert.match(started,/completes in 10 phases/);
  for(let i=0;i<9;i++)await command("next");
  assert.equal(gun.system.ammunition.value,0,"still reloading after 9 phases");
  await command("next");
  assert.equal(gun.system.ammunition.value,1,"loaded after 10 phases");
  assert.equal(diver.items.get(lined.id),undefined,"spare lined spear consumed on reload");
});

test("swim fins are 1 GE carried / 0 GE worn, take 2 s (10 phases) to put on and 1 s (5 phases) to remove",async()=>{
  allow();
  const diver=driver("Diver");
  game.actors.push(diver);
  await command("setupPersonal",diver,{preset:"swimFins"});
  const fins=diver.items.at(-1);
  assert.equal(personalLoad(diver.items.contents),1);
  assert.equal(wearsSwimFins(diver.items.contents),false);
  assert.equal(swimFinsChange(diver.items.contents,fins.id,"worn").phases,SWIM_FINS_PUT_ON_PHASES);

  // Between encounters: immediate wear/remove
  await command("changeSwimFins",diver,{itemId:fins.id,mode:"worn"});
  assert.equal(fins.system.wearMode,"worn");
  assert.equal(personalLoad(diver.items.contents),0);
  assert.equal(wearsSwimFins(diver.items.contents),true);
  await assert.rejects(command("removePersonal",diver,{itemId:fins.id}),/Remove these swim fins/);
  assert.equal(swimFinsChange(diver.items.contents,fins.id,"carried").phases,SWIM_FINS_REMOVE_PHASES);

  // During encounter: 5 phases to remove, 10 phases to put on
  token(diver,200,200,0);
  canvas.scene=scene;
  await command("start");
  await command("finishPedestrianMove",diver);
  const removing=await command("changeSwimFins",diver,{itemId:fins.id,mode:"carried"});
  assert.match(removing,/completes in 5 phases/);
  for(let i=0;i<5;i++)await command("next");
  assert.equal(fins.system.wearMode,"carried");
  assert.equal(personalLoad(diver.items.contents),1);

  await command("finishPedestrianMove",diver);
  const puttingOn=await command("changeSwimFins",diver,{itemId:fins.id,mode:"worn"});
  assert.match(puttingOn,/completes in 10 phases/);
  for(let i=0;i<9;i++)await command("next");
  assert.equal(fins.system.wearMode,"carried","still putting on after 9 phases");
  await command("next");
  assert.equal(fins.system.wearMode,"worn","worn after 10 phases");
  assert.equal(personalLoad(diver.items.contents),0);
});

test("wearing swim fins enables entering and swimming in deep water (>3 ft) at 7.5 mph",async()=>{
  allow();
  const diver=driver("Diver");
  game.actors.push(diver);
  await command("setupPersonal",diver,{preset:"swimFins"});
  const fins=diver.items.at(-1);

  // Pure water rules check
  const shore={depthFeet:0,water:[],ditches:[]};
  const deep={depthFeet:6,water:[{id:"w1",name:"Channel",depthFeet:6}],ditches:[]};
  assert.ok(waterStepEffect(shore,deep,{swimFins:false}).refusal);
  assert.deepEqual(waterStepEffect(shore,deep,{swimFins:true}),{refusal:null,halved:false,swimming:true,water:deep.water});

  // 7.5 mph schedule: 3 squares per turn (phases 1, 3, 5 = 0.25" each; phases 2, 4 = 0)
  const phases=[1,2,3,4,5].map(phase=>pedestrianAllowance({onFoot:true,health:{value:3,max:3},pedestrian:{pace:"run",speed:12.5}},{id:"e",turn:1,phase},{swimSpeed:SWIM_FINS_SPEED}));
  assert.deepEqual(phases,[0.25,0,0.25,0,0.25]);

  // Live movement into a 6-ft deep water Region
  token(diver,150,200,0); // center (175, 250) = (1.75", 2.50") -> right next to water at x=200 (2.00")
  waterRegion("Channel",6,200,0,400,600);
  canvas.scene=scene;
  await command("start");

  // Without wearing swim fins: refused entry into 6-ft deep water
  await assert.rejects(command("movePedestrian",diver,{dx:1,dy:0}),/can't enter water over 3 ft deep/);

  // Put on swim fins between encounters and retry
  await command("end");
  await command("changeSwimFins",diver,{itemId:fins.id,mode:"worn"});
  await command("start");

  // Phase 1 (7.5 mph has 1 step): enters 6-ft water cleanly!
  const step1=await command("movePedestrian",diver,{dx:1,dy:0});
  assert.match(step1,/swimming at 7\.5 mph with swim fins/);

  // Phase 2 (7.5 mph has 0 steps): refuses step in deep water
  await command("next");
  await assert.rejects(command("movePedestrian",diver,{dx:1,dy:0}),/Swimming at 7\.5 mph with swim fins leaves no step/);
  await command("finishPedestrianMove",diver);

  // Phase 3 (7.5 mph has 1 step): swims another square!
  await command("next");
  const step3=await command("movePedestrian",diver,{dx:1,dy:0});
  assert.match(step3,/swimming at 7\.5 mph with swim fins/);
});

test("swim fins respect carrying cap on removal, destroyed fins block deep water, slow pace caps swim speed, and collisions read target actor fins & stationary 0 mph",async()=>{
  allow();
  const swimmer=driver("Swimmer"),treader=driver("Treader");
  game.actors.push(swimmer,treader);
  await command("setupPersonal",swimmer,{preset:"swimFins",initialMode:"worn"});
  const fins=swimmer.items.at(-1);
  assert.equal(fins.system.wearMode,"worn");
  assert.equal(personalLoad(swimmer.items.contents),0);

  // Fill carrying load to 6 GE: removing swim fins (which adds 1 GE) is refused
  await command("setupPersonal",swimmer,{preset:"tools"}); // 6 GE
  assert.equal(personalLoad(swimmer.items.contents),6);
  await assert.rejects(command("changeSwimFins",swimmer,{itemId:fins.id,mode:"carried"}),/Make room in the carried load/);
  await command("removePersonal",swimmer,{itemId:swimmer.items.at(-1).id});

  // Slow pace (2.5 mph) caps swimming speed at 2.5 mph (only phase 1, matching land schedule)
  const slowPhases=[1,2,3,4,5].map(phase=>pedestrianAllowance({onFoot:true,health:{value:3,max:3},pedestrian:{pace:"run",speed:2.5}},{id:"e",turn:1,phase},{swimSpeed:SWIM_FINS_SPEED}));
  assert.deepEqual(slowPhases,[0.25,0,0,0,0]);

  // Destroyed fins do not grant deep-water entry
  fins.system.durability.value=0;
  assert.equal(wearsSwimFins(swimmer.items.contents),false);
  fins.system.durability.value=1;

  // Collision in deep water with a stationary finned target: target speed is 0 mph (not phantom 7.5 mph)
  await command("setupPersonal",treader,{preset:"swimFins",initialMode:"worn"});
  waterRegion("Pool",6,100,100,400,400);
  token(swimmer,200,200,0);
  token(treader,225,200,0);
  canvas.scene=scene;
  fixedRoll(3);
  await command("start");
  await command("pedestrianPace",treader,{pace:"stationary"});
  await command("finishPedestrianMove",treader);
  const bump=await command("movePedestrian",swimmer,{dx:1,dy:0});
  assert.match(bump,/collision|ran into|Treader/i);
  assert.doesNotMatch(bump,/15 mph/,"stationary finned pedestrian does not contribute phantom 7.5 mph");
});
