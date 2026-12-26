// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {webWeapons,webCovered,bodyLaserHit,beamContacts,externalWebLocations} from "../module/rules/laser-web.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";

beforeEach(resetGameplay);
const add=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};
async function pair({source="targetingLaser",response="smoke",side="front",facing="front",guided=true,start=true,rotation=180}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  const p=driver("Pilot"),q=driver("Defender"),a=vehicle("Emitter",p),b=vehicle("Receiver",q);
  game.actors.push(p,q,a,b);
  for(const actor of [a,b])await actor.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:8,max:8}}}]);
  const beam=await add(a,source),web=await add(b,"laserWeb"),weapon=await add(b,response);
  weapon.system.mount=facing;
  const configure=(members,side="front")=>command("configureLaserWeb",b,{itemId:web.id,side,members});
  await configure([weapon.id],side);
  let rocket,link;
  if(guided){
    rocket=await add(a,"mediumRocket");
    link=await add(a,"weaponLink");
    for(const item of [beam,rocket])await command("configureLaserGuidance",a,{itemId:item.id,guided:true});
    await command("configureLink",a,{itemId:link.id,members:[rocket.id,beam.id]});
  }
  const from=token(a,400,1200,0),to=token(b,400,800,rotation);
  canvas.scene=scene;
  if(start)await command("start");
  const fire=(extra={})=>command("attack",a,{itemId:link?.id??beam.id,tokenUuid:from.uuid,targetUuid:to.uuid,person:p.id,side:"front",modifier:4,...extra,...(link?{aimedWeaponId:beam.id}:{})});
  return {a,b,p,q,beam,web,weapon,rocket,configure,fire};
}

test("the p. 86 sensor is assigned to armor and installed responses between encounters",async()=>{
  const {web,b,weapon,configure}=await pair({start:false});
  assert.deepEqual([web.system.cost,web.system.weight,web.system.spaces],[100,0,0]);
  assert.equal(PRESETS.laserWeb.flags["ballistic-asphalt"].source.page,86);
  assert.deepEqual(equipmentGateFor("laserWeb").readyActions,["configureLaserWeb"]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[weapon.id]);
  await assert.rejects(configure([web.id]),/installed response/);
  await assert.rejects(configure(["missing"]),/installed response/);
  await assert.rejects(configure([weapon.id,weapon.id]),/once each/);
  b.system.armor.left.value=0;
  await assert.rejects(configure([weapon.id],"left"),/with armor/);
  b.system.armor.left.metal=1;
  assert.equal(webCovered(b.system,"left"),true);
  await configure([weapon.id],"left");
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"left"),[weapon.id]);
  await command("start");
  await assert.rejects(configure([]),/between encounters/);
});

test("a screen intercepts the beam before a rocket listed first in the link, without refunding it",async()=>{
  const {b,q,weapon,rocket,fire}=await pair();
  const rounds=weapon.system.ammunition.value,prior=q.system.lastFired;
  await fire();
  assert.equal(rocket.system.ammunition.value,0);
  assert.equal(weapon.system.ammunition.value,rounds);
  assert.equal(encounter().pending[0].webLight,true);
  const report=await command("next");
  assert.match(report,/Laser response:.*smoke/i);
  assert.match(report,/screen breaks guidance/);
  assert.equal(b.system.armor.front.value,20);
  assert.equal(weapon.system.ammunition.value,rounds-1);
  assert.equal(q.system.lastFired,prior);
  assert.equal(encounter().pending.length,0);
});

test("the damaging beam lands before the reply, and smoke off the beam does not save the target",async()=>{
  for(const facing of ["front","rear"]) {
    resetGameplay();
    const {b,fire,weapon}=await pair({source:"laser",facing});
    const rounds=weapon.system.ammunition.value;
    await fire();
    assert.equal(encounter().pending[0].laser,true);
    const [laser,rocket]=encounter().pending;
    const report=await command("next");
    assert.equal(weapon.system.ammunition.value,rounds-1,report);
    assert.equal(b.system.armor.front.value,20-laser.amount-(facing==="front"?0:rocket.amount),report);
  }
});

test("losing the facing destroys the sensor before its weapon can respond",async()=>{
  const {b,web,weapon,fire}=await pair({source:"laser",guided:false});
  b.system.armor.front.value=1;
  const rounds=weapon.system.ammunition.value;
  await fire();await command("next");
  assert.equal(web.system.durability.value,0);
  assert.equal(weapon.system.ammunition.value,rounds);
});

test("a web can fire a fixed gun without using the crew and stamps the weapon",async()=>{
  const {b,q,weapon,fire}=await pair({source:"laser",response:"gun",guided:false});
  const rounds=weapon.system.ammunition.value,prior=q.system.lastFired;
  await fire();
  const report=await command("next");
  assert.equal(weapon.system.ammunition.value,rounds-1,report);
  assert.equal(q.system.lastFired,prior);
  assert.ok(weapon.system.lastFired);
  assert.ok(b.system.armor.front.value<20);
});

test("a computer gunner and a direct connection to its gun produce one response",async()=>{
  const {b,weapon,configure,fire}=await pair({start:false,response:"gun",guided:false});
  const gunner=await add(b,"computerGunner");
  await command("linkComputerGunner",b,{itemId:gunner.id,weaponId:weapon.id});
  await configure([gunner.id]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[weapon.id]);
  await configure([gunner.id,weapon.id]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[weapon.id]);
  await command("start");
  const rounds=weapon.system.ammunition.value;
  await fire();await command("next");
  assert.equal(weapon.system.ammunition.value,rounds-1);
});

test("a spent weapon, an empty dispenser or a refused placement cannot break guidance",async()=>{
  for(const mode of ["spent","empty","refused"]) {
    resetGameplay();
    const {b,weapon,fire}=await pair();
    if(mode==="spent")weapon.system.lastFired=encounter().id+":"+encounter().turn;
    if(mode==="empty")weapon.system.ammunition.value=0;
    const place=scene.createEmbeddedDocuments;
    if(mode==="refused")scene.createEmbeddedDocuments=async()=>[];
    const rounds=weapon.system.ammunition.value;
    try{
      await fire();
      const report=await command("next");
      assert.doesNotMatch(report,/screen breaks guidance/);
      assert.ok(b.system.armor.front.value<20,mode);
      assert.equal(weapon.system.ammunition.value,rounds-(mode==="refused"?1:0));
    }finally{scene.createEmbeddedDocuments=place;}
  }
});

test("a designator lighting a carrier, turret or searchlight does not signal the armor underneath",async()=>{
  for(const part of ["carrier","trikeRoof","turret","searchlight"]){
    resetGameplay();
    const roof=part==="trikeRoof",side=roof?"top":"front";
    const {b,weapon,fire}=await pair({start:false,side,guided:false});
    if(roof)b.system.design.body="trikeHeavy";
    if(part==="carrier")await command("configureCarrier",b,{size:2,armor:{front:2,rear:0,left:0,right:0,top:0}});
    else await add(b,part==="searchlight"?"searchlight":"turret1");
    await command("start");
    const rounds=weapon.system.ammunition.value;
    const report=await fire({side,targetType:roof?"body":part,modifier:20});
    assert.match(report,/hit/i,part);
    assert.equal(encounter().pending.length,0,part);
    await command("next");
    assert.equal(weapon.system.ammunition.value,rounds,part);
  }
});

test("wrong facing, non-laser hits and external parts do not trigger armor sensors",async()=>{
  for(const flag of ["pod","wheelDamage","sidecar","turret","searchlight","rack","station","carrier","rider","bedBox"])
    assert.equal(bodyLaserHit({laser:true,[flag]:true}),false);
  for(const flag of ["interior","personalBurst"])
    assert.deepEqual(beamContacts({},[],{laser:true,side:"front",[flag]:true}),[]);
  for(const opts of [{side:"rear"},{source:"gun",guided:false}]) {
    resetGameplay();
    const {b,fire,weapon}=await pair(opts);
    const rounds=weapon.system.ammunition.value;
    await fire();await command("next");
    assert.equal(weapon.system.ammunition.value,rounds);
    assert.ok(b.system.armor.front.value<20);
  }
});

test("external choices bind to a particular installed item and a carrier's armored face",async()=>{
  const {b,weapon,configure,web}=await pair({start:false});
  const light=await add(b,"searchlight");
  await command("configureCarrier",b,{size:2,armor:{front:2,rear:0,left:0,right:0,top:0}});
  const carrier=b.items.find(item=>item.system.kind==="carTopCarrier");
  const locations=()=>externalWebLocations(b.system,b.items.contents).map(entry=>entry.value);
  assert.deepEqual(locations(),["external:"+light.id,"external:"+carrier.id+":front"]);
  for(const side of ["external:"+carrier.id+":left","external:"+weapon.id,"external:missing","external:"+web.id])
    await assert.rejects(configure([weapon.id],side),/intact external/);
  await configure([weapon.id],"external:"+light.id);
  light.system.location="cargo";
  await add(b,"searchlight");
  assert.deepEqual(webWeapons(b.system,b.items.contents,web.system.mount),[]);
  await assert.rejects(configure([weapon.id],web.system.mount),/intact external/);
});

test("a designator can light external equipment without a damage roll or a second signal underneath",async()=>{
  for(const targetType of ["carrier","searchlight","turret","topPod"]) {
    resetGameplay();
    const {b,weapon,configure,fire}=await pair({start:false,guided:false});
    if(targetType==="carrier")await command("configureCarrier",b,{size:2,armor:{front:2,rear:0,left:0,right:0,top:0}});
    else if(targetType==="topPod")await command("configureWeaponPods",b,{mount:"top",size:1,armor:3});
    else await add(b,targetType==="turret"?"turret1":"searchlight");
    const [{value}]=externalWebLocations(b.system,b.items.contents);
    await configure([weapon.id],value);
    await command("start");
    const rounds=weapon.system.ammunition.value;
    await fire({targetType:targetType==="topPod"?"turret":targetType,modifier:20});
    assert.equal(encounter().pending[0]?.webLocation,value,targetType);
    await command("next");
    assert.equal(weapon.system.ammunition.value,rounds-1,targetType);
  }
});

test("an external sensor can put a screen in the path of guided rockets",async()=>{
  const {b,weapon,configure,fire,rocket}=await pair({start:false});
  const turret=await add(b,"turret1");
  await configure([weapon.id],"external:"+turret.id);
  await command("start");
  await fire({targetType:"turret",modifier:20});
  assert.match(await command("next"),/screen breaks guidance/);
  assert.equal(rocket.system.ammunition.value,0);
  assert.equal(b.system.armor.top.value,20);
});

test("a wheel sensor reads the actual shroud or hub interception and dies with that part",async()=>{
  for(const kind of ["wheelguard","wheelHub"])for(const source of ["targetingLaser","laser","gun"]) {
    resetGameplay();
    const {b,weapon,web,beam,fire,configure}=await pair({rotation:270,start:false,guided:false,source});
    if(kind==="wheelguard") {
      const guard=await add(b,"wheelguard");
      await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});
    } else await command("configureWheelHub",b,{corner:"front-left",points:5});
    const part=b.items.find(item=>item.system.kind===kind);
    await configure([weapon.id],"external:"+part.id);
    if(source==="laser")beam.system.damage="3";
    if(source==="gun")beam.system.damage="5";
    await command("start");
    const rounds=weapon.system.ammunition.value;
    await fire({targetType:"tire",side:"left",tire:0,modifier:20});
    const report=await command("next");
    assert.equal(part.system.guardArmor.value,source==="laser"?2:source==="gun"?0:5,report);
    assert.equal(web.system.durability.value,source==="gun"?0:1,report);
    assert.equal(weapon.system.ammunition.value,rounds-(source==="gun"?0:1),report);
  }
});

test("side pods intercept a beam before side armor, including a designator, without a second response",async()=>{
  for(const [source,size,aimed] of [["laser",3,false],["laser",2,false],["targetingLaser",3,false],["targetingLaser",2,false],["laser",1,true]]) {
    resetGameplay();
    const {b,weapon,beam,fire,configure}=await pair({rotation:270,start:false,guided:false,source});
    b.system.design.body="van";
    await command("configureWeaponPods",b,{size,armor:5});
    const pod=b.items.find(item=>item.system.kind==="weaponPod"&&item.system.mount==="left");
    await configure([weapon.id],"external:"+pod.id);
    const armorWeb=await add(b,"laserWeb"),other=await add(b,"gun");
    await command("configureLaserWeb",b,{itemId:armorWeb.id,side:"left",members:[other.id]});
    if(source==="laser")beam.system.damage="3";
    await command("start");
    const rounds=weapon.system.ammunition.value,ammo=other.system.ammunition.value;
    await fire({side:"left",targetType:aimed?"pod":"body",modifier:20});
    const report=await command("next"),struck=aimed||size===3;
    assert.equal(pod.system.guardArmor.value,struck&&source==="laser"?2:5,report);
    assert.equal(weapon.system.ammunition.value,rounds-Number(struck),report);
    assert.equal(other.system.ammunition.value,ammo-Number(!struck),report);
  }
});

test("a carrier losing its covered armor to the beam loses the sensor before firing",async()=>{
  const {b,web,fire,weapon,configure}=await pair({start:false,source:"laser",guided:false});
  await command("configureCarrier",b,{size:2,armor:{front:2,rear:0,left:0,right:0,top:0}});
  await configure([weapon.id],externalWebLocations(b.system,b.items.contents)[0].value);
  const rounds=weapon.system.ammunition.value;
  await command("start");
  await fire({targetType:"carrier",modifier:20});
  await command("next");
  assert.equal(web.system.durability.value,0);
  assert.equal(weapon.system.ammunition.value,rounds);
});

test("ejecting a pod takes its sensor with it",async()=>{
  const {b,q,web,weapon,configure}=await pair({start:false,guided:false});
  await command("configureWeaponPods",b,{mount:"top",size:1,ejection:true});
  await configure([weapon.id],externalWebLocations(b.system,b.items.contents)[0].value);
  await command("start");
  await command("ejectPods",b,{person:q.id});
  assert.equal(web.system.durability.value,0);
});

test("a whole-cycle designator split onto the sidecar leaves the cycle's sensors quiet",async()=>{
  const {b,fire}=await pair({start:false,guided:false,rotation:90,side:"right"});
  Object.assign(b.system.design,{body:"cycleHeavy",sidecar:"heavySidecar",wheels:2,plant:"cycle3"});
  b.system.sidecar={attached:true,side:"right",frame:"heavySidecar",spaces:2};
  await command("start");
  const Original=globalThis.Roll;
  try{
    globalThis.Roll=class extends Original {
      async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=5;return this;}
    };
    assert.match(await fire({side:"right",modifier:20}),/hit/i);
    assert.equal(encounter().pending.length,0);
  }finally{globalThis.Roll=Original;}
});

test("an exposed cycle or trike wheel struck instead of front armor signals the wheelguard",async()=>{
  for(const trike of [false,true])for(const source of ["targetingLaser","laser"]){
    resetGameplay();
    const {b,beam,weapon,configure,fire}=await pair({start:false,guided:false,source});
    Object.assign(b.system.design,{body:trike?"trikeLight":"cycleHeavy",wheels:trike?3:2,plant:"cycle3"});
    const corners=trike?["front","rear-left","rear-right"]:["front","rear"];
    b.system.tires=corners.map(corner=>({corner,value:4,max:4}));
    const guard=await add(b,"wheelguard");
    await command("configureWheelguard",b,{itemId:guard.id,corner:"front",plastic:5,metal:0});
    await configure([weapon.id],"external:"+guard.id);
    if(source==="laser")beam.system.damage="3";
    await command("start");
    const rounds=weapon.system.ammunition.value,Original=globalThis.Roll;
    try{
      globalThis.Roll=class extends Original {
        async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=11;return this;}
      };
      await fire({modifier:20});
      const report=await command("next");
      assert.equal(weapon.system.ammunition.value,rounds-1,report);
      assert.equal(b.system.armor.front.value,20);
    }finally{globalThis.Roll=Original;}
  }
});

test("a damaging laser aimed at a top pod signals it only if its armor survives",async()=>{
  for(const armor of [3,4]) {
    resetGameplay();
    const {b,beam,web,weapon,configure,fire}=await pair({start:false,guided:false,source:"laser"});
    await command("configureWeaponPods",b,{mount:"top",size:1,armor});
    const pod=b.items.find(item=>item.system.kind==="weaponPod");
    await configure([weapon.id],"external:"+pod.id);
    beam.system.damage="3";
    await command("start");
    const rounds=weapon.system.ammunition.value;
    await fire({targetType:"turret",modifier:20});
    const report=await command("next");
    assert.equal(pod.system.guardArmor.value,armor-3,report);
    assert.equal(web.system.durability.value,Number(armor>3),report);
    assert.equal(weapon.system.ammunition.value,rounds-Number(armor>3),report);
  }
});

test("a designator lighting a convertible occupant does not signal the vehicle's armor",async()=>{
  const {b,q,weapon,fire}=await pair({start:false,guided:false});
  await add(b,"convertibleTop");
  await command("start");
  await command("moveConvertible",b,{down:true,person:q.id});
  await phases(5);
  const rounds=weapon.system.ammunition.value;
  assert.match(await fire({targetType:"convertible",crewPosition:1,modifier:20}),/hit/i);
  assert.equal(encounter().pending.length,0);
  await command("next");
  assert.equal(weapon.system.ammunition.value,rounds);
});

async function cycleWheelShot({source="laser",side="left",guided=false,hub=false}={}) {
  const setup=await pair({source,start:false,guided,rotation:side==="front"?180:270,facing:"left"});
  const {b,beam,weapon,configure}=setup;
  Object.assign(b.system.design,{body:"cycleHeavy",wheels:2,plant:"cycle3"});
  b.system.tires=["front","rear"].map(corner=>({corner,value:4,max:4}));
  if(hub)await command("configureWheelHub",b,{corner:"front-left",points:5});
  else {
    const guard=await add(b,"wheelguard");
    await command("configureWheelguard",b,{itemId:guard.id,corner:"front",plastic:5,metal:0});
  }
  const part=b.items.find(item=>item.system.kind===(hub?"wheelHub":"wheelguard"));
  await configure([weapon.id],"external:"+part.id);
  if(source==="laser")beam.system.damage="3";
  if(side==="front")b.system.armor.front.value=1;
  await command("start");
  return {...setup,part};
}

async function withLocationRolls(pairs,run) {
  const Original=globalThis.Roll;
  try{
    globalThis.Roll=class extends Original {
      async evaluate(){
        await super.evaluate();
        if(this.formula==="2d6"&&pairs.length)this.total=pairs.shift();
        if(this.formula==="1d2")this.total=1;
        return this;
      }
    };
    return await run();
  }finally{globalThis.Roll=Original;}
}

test("a direct cycle side hit can signal the selected tire's wheelguard or hub",async()=>{
  for(const source of ["laser","targetingLaser"])for(const hub of [false,true]) {
    resetGameplay();
    const {part,weapon,fire}=await cycleWheelShot({source,hub});
    const rounds=weapon.system.ammunition.value;
    await withLocationRolls([12,11],async()=>{
      await fire({side:"left",modifier:20});
      const report=await command("next");
      assert.equal(part.system.guardArmor.value,source==="laser"?2:5,report);
      assert.equal(weapon.system.ammunition.value,rounds-1,report);
    });
  }
});

test("a cycle end hit that penetrates to a tire does not light its guard",async()=>{
  const {part,weapon,fire}=await cycleWheelShot({side:"front"});
  const rounds=weapon.system.ammunition.value;
  await withLocationRolls([12,6,11],async()=>{
    await fire({modifier:20});
    const report=await command("next");
    assert.equal(part.system.guardArmor.value,3,report);
    assert.equal(weapon.system.ammunition.value,rounds,report);
  });
});

test("a cycle side hit on a guard can break guidance before the rocket arrives",async()=>{
  const {fire,part}=await cycleWheelShot({guided:true});
  await fire({side:"left",modifier:20});
  await withLocationRolls([11],async()=>{
    const report=await command("next");
    assert.equal(part.system.guardArmor.value,2,report);
    assert.match(report,/screen breaks guidance/);
  });
});

test("pod designations distinguish direct hits, side interceptions, side armor and outright misses",async()=>{
  for(const [modifier,size,expected] of [[0,2,"pod"],[-1,2,"left"],[-2,3,"pod"],[-3,3,null]]) {
    resetGameplay();
    const {b,weapon,configure,fire}=await pair({rotation:270,start:false,guided:false});
    b.system.design.body="van";
    await command("configureWeaponPods",b,{size,armor:5});
    const pod=b.items.find(item=>item.system.kind==="weaponPod"&&item.system.mount==="left");
    await configure([weapon.id],"external:"+pod.id);
    const armorWeb=await add(b,"laserWeb"),other=await add(b,"gun");
    await command("configureLaserWeb",b,{itemId:armorWeb.id,side:"left",members:[other.id]});
    await command("start");
    const rounds=weapon.system.ammunition.value,ammo=other.system.ammunition.value;
    const report=await fire({side:"left",targetType:"pod",modifier});
    assert.match(report,modifier===0?/the pod is hit/:expected?/the pod is missed and the side is struck/:/vs 6: miss/);
    assert.equal(encounter().pending.length,Number(Boolean(expected)),report);
    await command("next");
    assert.equal(weapon.system.ammunition.value,rounds-Number(expected==="pod"),report);
    assert.equal(other.system.ammunition.value,ammo-Number(expected==="left"),report);
    assert.equal(pod.system.guardArmor.value,5);
    assert.equal(b.system.armor.left.value,20);
  }
});

test("a mounted rocket or streamer fires its line straight out, without a crew action or schedule",async()=>{
  for(const [response,kind,count] of [
    ["mediumRocketSmokeRocket","smoke",4],["mediumRocketTearGasRocket","irritant",4],
    ["smokeStreamer","smoke",5],["paintStreamer","paint",5],
    ["tearGasStreamer","irritant",5],["flameStreamer","flameCloud",5]
  ]) {
    resetGameplay();
    const {b,q,weapon,fire}=await pair({response});
    const before=weapon.system.ammunition.value,prior=q.system.lastFired;
    await fire();
    const report=await command("next");
    assert.match(report,/Laser response:.*line of .* counters.*placed/i);
    assert.match(report,/screen breaks guidance/);
    // A flame cloud can still burn the vehicle where the line touches it.
    assert.equal(b.system.armor.front.value,kind==="flameCloud"?18:20,report);
    const line=scene.drawings.filter(d=>d.flags["ballistic-asphalt"]?.hazard?.kind===kind);
    assert.equal(line.length,count,response);
    assert.ok(line.every(d=>d.rotation===180),response);
    assert.equal(weapon.system.ammunition.value,before-1);
    assert.equal(q.system.lastFired,prior);
    assert.ok(weapon.system.lastFired);
    assert.ok(!weapon.system.automatic);
  }
});

test("a line aimed away from the beam or a spent launcher cannot interrupt guidance",async()=>{
  for(const spent of [false,true]) {
    resetGameplay();
    const {b,weapon,fire}=await pair({response:"smokeStreamer",facing:spent?"front":"rear"});
    if(spent)weapon.system.lastFired=encounter().id+":"+encounter().turn;
    await fire();
    const report=await command("next");
    assert.doesNotMatch(report,/screen breaks guidance/);
    assert.equal(scene.drawings.length,spent?0:5,report);
    assert.equal(weapon.system.ammunition.value,spent?2:1);
    assert.ok(b.system.armor.front.value<20,report);
  }
});

test("a sensor uses the top round of a mixed launcher for line or direct fire",async()=>{
  for(const line of [true,false]) {
    resetGameplay();
    const {b,weapon,fire}=await pair({start:false,response:line?"launcher":"launcherSmokeRocket"});
    await command("loadRounds",b,{itemId:weapon.id,rounds:line?"smokeRocket":"plain"});
    const before=weapon.system.ammunition.value;
    await command("start");
    await fire();
    const report=await command("next");
    assert.equal(/screen breaks guidance/.test(report),line,report);
    assert.equal(scene.drawings.length,line?4:0,report);
    assert.equal(weapon.system.ammunition.value,before-1);
    assert.deepEqual(weapon.system.rounds,[]);
  }
});

test("an illumination shell needs no target and does not screen the beam",async()=>{
  for(const facing of ["top","turret"]) {
    resetGameplay();
    const {b,q,weapon,fire}=await pair({start:false,response:"illuminationLauncher",facing});
    if(facing==="turret")await add(b,"turret1");
    await command("start");
    const prior=q.system.lastFired;
    await fire();
    const report=await command("next");
    assert.match(report,/Laser response:.*illumination shell fired/);
    assert.doesNotMatch(report,/screen breaks guidance/);
    assert.ok(b.system.armor.front.value<20,report);
    assert.equal(scene.drawings.filter(d=>d.flags["ballistic-asphalt"]?.flare?.whole).length,1);
    assert.equal(weapon.system.ammunition.value,4);
    assert.equal(q.system.lastFired,prior);
    assert.ok(!weapon.system.automatic);
  }
});

test("the response needs a legal mount and cannot pick a direction or ground target",async()=>{
  const {b,configure,fire}=await pair({start:false,guided:false});
  const light=await add(b,"illuminationLauncher"),stream=await add(b,"smokeStreamer"),mine=await add(b,"mineThrower");
  light.system.mount="front";
  stream.system.mount="turret";
  for(const item of [light,stream,mine])await assert.rejects(configure([item.id]),/installed response/);
  light.system.mount="turret";
  const turret=await add(b,"turret1");
  await configure([light.id]);
  await command("start");
  await fire();
  turret.system.durability.value=0;
  const report=await command("next");
  assert.match(report,/operational installed mount/);
  assert.equal(light.system.ammunition.value,5);
  assert.equal(scene.drawings.length,0);
});

test("a cancelled line spends its round but leaves guidance intact",async()=>{
  const {b,weapon,fire}=await pair({response:"mediumRocketSmokeRocket"});
  const create=scene.createEmbeddedDocuments;
  try {
    await fire();
    scene.createEmbeddedDocuments=async()=>[];
    const report=await command("next");
    assert.doesNotMatch(report,/screen breaks guidance/);
    assert.ok(b.system.armor.front.value<20,report);
    assert.equal(scene.drawings.length,0);
    assert.equal(weapon.system.ammunition.value,0);
  }finally{scene.createEmbeddedDocuments=create;}
});

test("a corner response uses the fixed diagonal or drops at the corner without starting automatic fire",async()=>{
  for(const response of ["smokeStreamer","oil"]) {
    resetGameplay();
    const {weapon,fire}=await pair({response,facing:"frontLeft",guided:false});
    await fire();
    const report=await command("next"),stream=response==="smokeStreamer";
    assert.equal(scene.drawings.length,stream?5:1,report);
    const first=scene.drawings[0];
    // The receiver faces down the page. Its front left corner is at (450,900).
    if(stream){
      assert.equal(Math.round(first.rotation),135);
      assert.ok(Math.abs(first.x+25-(450+50*Math.SQRT1_2))<1e-6);
      assert.ok(Math.abs(first.y+50-(900+50*Math.SQRT1_2))<1e-6);
    }else{
      assert.ok(Math.abs(first.x-450)<1e-6);
      assert.ok(Math.abs(first.y-900)<1e-6);
    }
    assert.ok(!weapon.system.automatic);
    const rounds=weapon.system.ammunition.value;
    await phases(5);
    assert.equal(weapon.system.ammunition.value,rounds);
  }
});

test("a sensor refuses illegal or overloaded corners and rechecks the mount before responding",async()=>{
  const {b,configure,weapon}=await pair({response:"smokeStreamer",facing:"frontRight",start:false});
  const extra=await add(b,"paintStreamer");
  extra.system.mount="frontRight";
  await configure([weapon.id]);
  const rocket=await add(b,"mediumRocketSmokeRocket");
  rocket.system.mount="frontRight";
  await assert.rejects(configure([rocket.id]),/installed response/);
  rocket.system.mount="front";
  const third=await add(b,"smokeStreamer");
  third.system.mount="frontRight";
  await assert.rejects(configure([weapon.id]),/installed response/);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[]);
  third.system.mount="rear";
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[weapon.id]);
});

async function mechanismPair(options={}) {
  const setup=await pair({start:false,guided:false,...options});
  const {b,web}=setup;
  const turret=await add(b,"popup1");
  await command("configureTurret",b,{itemId:turret.id,raised:false});
  const connect=(deployments,members=[],sensor=web)=>command("configureLaserWeb",b,
    {itemId:sensor.id,side:"front",members,deployments});
  return {...setup,turret,connect,raise:{itemId:turret.id,raised:true}};
}

async function guardsOn(car) {
  const guards=[];
  for(const corner of ["front-left","front-right"]) {
    const guard=await add(car,"wheelguard");
    await command("configureWheelguard",car,{itemId:guard.id,corner,plastic:5,metal:0});
    guards.push(guard);
  }
  const actuator=await add(car,"guardActuator");
  await command("configureGuardPair",car,{itemId:actuator.id,members:guards.map(item=>item.id),raised:true});
  return {guards,actuator,retract:{itemId:actuator.id,raised:false}};
}

test("a designator alone starts opposing preset movements without a crew action",async()=>{
  const {b,q,turret,connect,raise,fire}=await mechanismPair();
  const {guards,actuator,retract}=await guardsOn(b);
  await connect([raise,retract]);
  await command("start");
  q.system.lastFired=encounter().id+":"+encounter().turn;
  const prior=q.system.lastFired;
  await fire();
  assert.equal(encounter().pending[0].webLight,true);
  const report=await command("next");
  assert.match(report,/raising, due in five phases/);
  assert.match(report,/lowering, due in five phases/);
  assert.equal(q.system.lastFired,prior);
  assert.deepEqual(turret.system.turretOperation,{encounter:encounter().id,at:5,raised:true});
  assert.deepEqual(actuator.system.guardOperation,{encounter:encounter().id,at:5,raised:false});
  await phases(3);
  assert.equal(turret.system.turretRaised,false);
  assert.ok(guards.every(item=>item.system.guardRaised));
  await command("next");
  assert.equal(turret.system.turretRaised,true);
  assert.ok(guards.every(item=>!item.system.guardRaised));
});

test("two sensors can agree on one movement while a smoke response interrupts guidance",async()=>{
  const {b,turret,connect,raise,weapon,fire}=await mechanismPair({guided:true});
  await connect([raise],[weapon.id]);
  const other=await add(b,"laserWeb");
  await assert.rejects(connect([{...raise,raised:false}],[],other),/must agree/);
  await connect([raise],[],other);
  await command("start");
  await fire();
  const report=await command("next");
  assert.equal(report.match(/raising, due in five phases/g)?.length,1);
  assert.match(report,/screen breaks guidance/);
  assert.equal(b.system.armor.front.value,20);
  assert.equal(turret.system.turretOperation.at,5);
});

test("sensor configuration validates each mechanism and supports disconnecting it",async()=>{
  const {b,turret,connect,raise,weapon,web}=await mechanismPair();
  const fixed=await add(b,"turret1"),loose=await add(b,"guardActuator");
  for(const orders of [null,[null],[raise,raise],[{...raise,raised:1}],...[fixed.id,loose.id,weapon.id,"gone"].map(itemId=>[{itemId,raised:false}])])
    await assert.rejects(connect(orders),/one position/);
  for(const values of [{location:"cargo"},{onSidecar:true},{quantity:2}]) {
    const original={...turret.system};
    Object.assign(turret.system,values);
    await assert.rejects(connect([raise]),/one position/);
    turret.system=original;
  }
  await connect([raise]);
  await command("configureLaserWeb",b,{itemId:web.id,side:"rear",members:[weapon.id]});
  assert.deepEqual(web.system.webDeployments,[raise]);
  await connect([]);
  assert.deepEqual(web.system.webDeployments,[]);
});

test("the laser destroys a sensor with its armor before it can start a mechanism",async()=>{
  const {b,web,turret,connect,raise,fire}=await mechanismPair({source:"laser"});
  b.system.armor.front.value=1;
  await connect([raise]);
  await command("start");
  await fire();await command("next");
  assert.equal(web.system.durability.value,0);
  assert.ok(!turret.system.turretOperation?.encounter);
});

test("a destroyed guard blocks its pair alone and a disabled turret cannot finish",async()=>{
  const {b,turret,connect,raise,fire}=await mechanismPair();
  const {guards,actuator,retract}=await guardsOn(b);
  await connect([raise,retract]);
  await command("start");
  await fire();
  guards[0].system.durability.value=0;
  await command("next");
  assert.ok(!actuator.system.guardOperation?.encounter);
  assert.equal(turret.system.turretOperation.at,5);
  turret.system.durability.value=0;
  await phases(4);
  assert.equal(turret.system.turretRaised,false);
  assert.ok(!turret.system.turretOperation?.encounter);
});

test("a later contact cannot restart a moving mechanism or reverse one already in position",async()=>{
  for(const moving of [false,true]) {
    resetGameplay();
    const {turret,connect,raise,fire}=await mechanismPair();
    await connect([raise]);
    await command("start");
    await fire();
    if(moving)turret.system.turretOperation={encounter:encounter().id,at:8,raised:false};
    else turret.system.turretRaised=true;
    const before=structuredClone(turret.system.turretOperation);
    await command("next");
    assert.deepEqual(turret.system.turretOperation,before);
  }
});

test("a cancelled mechanism start is reported and does not prevent the weapon response",async()=>{
  const {b,turret,connect,raise,weapon,fire}=await mechanismPair({guided:true});
  await connect([raise],[weapon.id]);
  await command("start");
  await fire();
  const update=b.update.bind(b);
  b.update=patch=>patch.items?.some(item=>item._id===turret.id)?undefined:update(patch);
  const report=await command("next");
  assert.match(report,/GM to check the laser response mechanisms/);
  assert.match(report,/screen breaks guidance/);
  assert.ok(!turret.system.turretOperation?.encounter);
});

test("the sheet sends the selected positions and weapons from just the saved sensor row",async t=>{
  const {b,web,weapon,turret}=await mechanismPair();
  const {actuator}=await guardsOn(b);
  const selections=[[turret.id,"raise"],[actuator.id,"lower"],["ignore",""]];
  const row={
    querySelector:selector=>selector==="[data-web-side]"?{value:"front"}:null,
    querySelectorAll:selector=>selector==="[data-web-mechanism]"?
      selections.map(([webMechanism,value])=>({dataset:{webMechanism},value})):
      selector==="[data-web-member]:checked"?[{value:weapon.id}]:[]
  };
  class Sheet {}
  const applications=foundry.applications;
  t.after(()=>{foundry.applications=applications;});
  foundry.applications={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:Sheet,ItemSheetV2:Sheet}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet={_command:(action,payload)=>command(action,b,payload)};
  const target={dataset:{itemId:web.id},closest:selector=>selector==="[data-web]"?row:null};
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.configureLaserWeb.call(sheet,{},target);
  assert.deepEqual(web.system.linkMembers,[weapon.id]);
  assert.deepEqual(web.system.webDeployments,[{itemId:turret.id,raised:true},{itemId:actuator.id,raised:false}]);
});
