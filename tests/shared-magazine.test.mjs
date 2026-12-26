// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {fireLinkBlocker} from "../module/rules/link-readiness.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {newSharedMagazine,sharedVolley,SHARED_SOURCE} from "../module/rules/shared-magazine.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,gun,command,token,saved,scene,observer,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

function allow(){
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey(SHARED_SOURCE.publication)?true:get(s,k);
}
async function setup({fit=true,preset=""}={}){
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);
  game.actors.push(p,q,a,b);
  for(let i=0;i<2;i++)if(preset)await command("preset",a,{preset});else await gun(a);
  const [left,right]=a.items.contents;
  await command("preset",a,{preset:"weaponLink"});
  const link=a.items.at(-1),items=a.items.contents;
  await command("configureLink",a,{itemId:link.id,members:[left.id,right.id]});
  const mag=operation=>command("magazine",a,{itemId:link.id,operation});
  if(fit){allow();await mag("fitShared");}
  const source=token(a,0,400,0),target=token(b,0,0,180);
  canvas.scene=scene;
  const shoot=(weapon=link)=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:10});
  return {a,p,left,right,items,link,shoot,mag,feed:()=>link.system.sharedMagazine};
}

test("one space and one load for the pair, no extra weapon DP",async()=>{
  const {items,mag,left,right,feed}=await setup({fit:false});
  const stats=()=>construction({body:"van",items});
  const before=stats();
  await assert.rejects(mag("fitShared"),/shared magazine/i);
  allow();await mag("fitShared");
  const after=stats();
  assert.equal(after.valid,true,after.errors.join(", "));
  assert.deepEqual([after.cost-before.cost,after.weight-before.weight,after.usedSpaces-before.usedSpaces],[650,100,1]);
  assert.deepEqual([feed().value,feed().max,left.system.durability.max,right.system.durability.max],[20,20,3,3]);
  await mag("removeShared");
  assert.equal(stats().cost,before.cost);
});

test("only an identical same-facing pair can share, never rocket magazines",async()=>{
  const {items,right,link}=await setup({fit:false});
  for(const change of [{mount:"left"},{onSidecar:true},{damage:"2d6"},{quantity:2},{location:"cargo"},{rocketMagazine:true},{disposable:true},{kind:"laser"}]){
    const changed=items.map(item=>item===right?{...item,system:{...item.system,...change}}:item);
    assert.throws(()=>newSharedMagazine(changed,link),/shared|identical|reloadable/i);
  }
  link.system.linkMembers.pop();
  assert.throws(()=>newSharedMagazine(items,link),/two weapons/);
});

test("exhausted private feeds use one shared pair in the same vehicle save",async()=>{
  const {a,p,items,link,left,right,feed,shoot}=await setup();
  left.system.ammunition.value=right.system.ammunition.value=0;
  await command("start");
  assert.equal(fireLinkBlocker({link,items,vehicle:a.system,state:saved}),null);
  await assert.rejects(shoot(left),/empty/);
  const report=await shoot();
  assert.match(report,/Shared magazine: 18/);
  assert.equal(saved.pending.length,2);
  assert.equal(feed().value,18);
  for(const gun of [left,right]){
    assert.equal(gun.system.ammunition.value,0);
    assert.equal(gun.system.lastFired,p.system.lastFired);
  }
  await assert.rejects(shoot(),/already/);
  assert.equal(feed().value,18);
});

test("switches let the pair fire together without disturbing private magazines",async()=>{
  const {a,p,link,left,right,mag,feed,shoot}=await setup();
  await command("magazine",a,{itemId:left.id,operation:"add"});
  await command("magazine",a,{itemId:left.id,operation:"selector"});
  await assert.rejects(mag("useShared"),/switch/);
  await command("magazine",a,{itemId:right.id,operation:"selector"});
  await command("start");
  await assert.rejects(mag("removeShared"),/between/);
  await mag("useShared");
  assert.ok(!p.system.lastFired);
  await mag("usePrivate");
  await mag("useShared");
  const extra=structuredClone(left.system.magazines);
  await shoot(link);
  assert.deepEqual(left.system.magazines,extra);
  assert.deepEqual([left.system.ammunition.value,right.system.ammunition.value,feed().value],[20,20,18]);
});

test("the last unpaired round and a blocked partner spend nothing",async()=>{
  const {left,right,feed,p,shoot}=await setup();
  left.system.ammunition.value=right.system.ammunition.value=0;
  await command("start");
  feed().value=1;
  await assert.rejects(shoot(),/two rounds/);
  feed().value=2;
  Object.assign(right.system,{weaponCover:true,coverClosed:true});
  await assert.rejects(shoot(),/Reveal/);
  assert.equal(feed().value,2);
  assert.ok(!p.system.lastFired);
  right.system.coverClosed=false;
  await shoot();
  assert.equal(feed().value,0);
});

test("source and ownership are checked before fitting or building",async()=>{
  const {a,items,link}=await setup({fit:false});
  const message={action:"magazine",actorUuid:a.uuid,payload:{itemId:link.id,operation:"fitShared"}};
  await assert.rejects(execute(message,observer),/owner|own/i);
  link.system.sharedMagazine=newSharedMagazine(items,link);
  await assert.rejects(command("build",a),/shared magazine/i);
  allow();
  await command("build",a);
  await assert.rejects(execute({...message,payload:{...message.payload,operation:"removeShared"}},owner),/GM/);
});

test("a cancelled vehicle update does not spend either weapon or the magazine",async()=>{
  const {a,shoot,feed,left,right}=await setup();
  left.system.ammunition.value=right.system.ammunition.value=0;
  await command("start");
  const update=a.update.bind(a);
  a.update=async patch=>patch.items?.some(item=>item.system?.sharedMagazine)?undefined:update(patch);
  await assert.rejects(shoot(),/cancelled/);
  assert.equal(feed().value,20);
  assert.equal(saved.pending.length,0);
  assert.ok(!left.system.lastFired&&!right.system.lastFired);
});

test("the two private magazines stay usable without switches",async()=>{
  const {left,right,feed,shoot}=await setup();
  await command("start");
  await shoot();
  assert.deepEqual([left.system.ammunition.value,right.system.ammunition.value,feed().value],[19,19,20]);
});

test("a shared drop places two fields but spends just one pair",async()=>{
  const {left,right,feed,shoot}=await setup({preset:"smoke"});
  left.system.ammunition.value=right.system.ammunition.value=0;
  await command("start");
  await shoot();
  assert.equal(feed().value,feed().max-2);
  assert.equal(scene.drawings.length,2);
});

test("weapon loss destroys the shared magazine permanently, even after repair",async()=>{
  const {a,left,right,link,feed,items}=await setup();
  await assert.rejects(command("configureLink",a,{itemId:link.id,members:[left.id]}),/Remove the shared/);
  await command("start");
  saved.pending.push({actorUuid:a.uuid,directItemId:right.id,side:"front",amount:4,burst:true,travelHeading:0});
  await command("next");
  assert.equal(right.system.durability.value,0);
  assert.deepEqual([feed().lost,feed().value],[true,0]);
  right.system.durability.value=3;
  assert.equal(sharedVolley(items,link),null);
  assert.equal(left.system.ammunition.value,20);
});

test("service reload charges only for missing rounds and refuses a lost feed",async()=>{
  const {a,p,link,feed}=await setup();
  p.system.mechanic=3;a.system.service={fundsBase:100,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  const reload=()=>command("service",a,{operation:"reload",target:link.id,person:p.id,tools:"basic"});
  await assert.rejects(reload(),/full/);
  feed().value=18;
  await reload();
  assert.equal(feed().value,20);
  assert.equal(fundsBalance(a.system.service),50);
  feed().lost=true;
  await assert.rejects(reload(),/destroyed/);
});
