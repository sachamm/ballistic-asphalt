// SPDX-License-Identifier: GPL-3.0-only
// Mixed loads and the choice of round (Compendium 1990, pp. 80-81 and 84; issue #27). The fixture's die shows 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {MIXED_LOAD_SOURCE,ROUND_SELECTOR,ROUND_FIELDS,catalogueKey,loadableRounds,roundWeapon,roundName,roundLabel,mixRefusal,feedRounds,nextRound,firedData,withoutRound,roundsPrice,parseRounds,loadRoundFeed,listedRounds} from "../module/rules/mixed-loads.mjs";
import {consumeAmmunition,firingRound,roundInUse,magazineFeeds} from "../module/rules/ammunition.mjs";
import {construction} from "../module/rules/construction.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {publicationSettingKey,allowedPublications} from "../module/rules/publications.mjs";
import {weaponRecord,reloadRefusal,firedRecord,reloadedRounds,roundSelectors} from "../module/rules/mixed-loads.mjs";
import {readFileSync} from "node:fs";
import {serviceLogRows} from "../module/sheets/inventory-rows.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const gun=(extra={})=>({...structuredClone(PRESETS.gun.system),...extra});

test("the page's numbers: the round selector is $500 and 10 lb for one feed",()=>{
  assert.deepEqual(MIXED_LOAD_SOURCE,{publication:BOOK,page:84});
  assert.deepEqual(ROUND_SELECTOR,{cost:500,weight:10});
  assert.equal(ITEM_STAT_FIELDS.includes("rounds")&&ITEM_STAT_FIELDS.includes("roundSelector"),true,"a built vehicle's load is changed by buying, not by typing");
});

test("a weapon takes the rounds the catalogue sells for it, and nothing else",()=>{
  const names=key=>loadableRounds(PRESETS[key].system).map(roundName);
  assert.deepEqual(names("gun"),["plain","highDensity","incendiary","antipersonnel","explosiveRounds","tracer","training"]);
  assert.deepEqual(names("antiArmor"),["plain","shapedCharge","sabot","squashHead","training"]);
  assert.deepEqual(names("launcher"),["plain","armorPiercing","incendiaryWarhead","training","distanceSmoke","distanceChaff","smokeRocket","tearGasRocket","hotSmokeRocket","foamRocket","flare"]);
  assert.deepEqual(names("spikes"),["plain","explosiveSpikes","incendiarySpikes"]);
  assert.deepEqual(names("oilGun"),["plain","oilGunFlaming","oilGunIce","oilGunSand"]);
  // A weapon sold with another round takes the same set, its own kind first.
  assert.deepEqual(loadableRounds(PRESETS.gunIncendiary.system).slice(0,2),["gunIncendiary","gun"]);
  assert.equal(roundWeapon("gunIncendiary"),"gun");
  // Single rockets, lasers, the grenade launcher and rocket magazines hold one kind.
  for(const key of ["rocket","rocketIncendiaryWarhead","laser","grenadeLauncher","rocketMagazine1"])assert.deepEqual(loadableRounds(PRESETS[key].system),[],key);
  // A weapon the catalogue does not know (a custom or altered one) holds one kind.
  assert.equal(catalogueKey(gun({damage:"4d6"})),null);
  assert.deepEqual(loadableRounds(gun({damage:"4d6"})),[]);
  assert.deepEqual([roundLabel("gun"),roundLabel("gunIncendiary"),roundLabel("oilGunIce")],["plain rounds","incendiary rounds","ice bags"]);
});

test("every round a magazine weapon is sold with can be loaded: it differs from its weapon only in a round's own fields",()=>{
  const fed=system=>system.ammoCost>0&&!system.disposable&&!system.rocketMagazine&&system.ammunition?.max>1;
  const sold=Object.entries(PRESETS).filter(([key,preset])=>preset.type==="weapon"&&preset.flags["ballistic-asphalt"].ammunition&&fed(preset.system));
  assert.ok(sold.length>=60);
  for(const [key,preset] of sold)assert.ok(loadableRounds(PRESETS[roundWeapon(key)].system).includes(key),key);
  assert.ok(ROUND_FIELDS.includes("damage")&&!ROUND_FIELDS.includes("cost")&&!ROUND_FIELDS.includes("durability"));
});

test("rounds the pages bar from sharing a magazine stay alone (pp. 80-81)",()=>{
  assert.equal(mixRefusal(["gun","gunIncendiary","gunTracer"]),"");
  assert.equal(mixRefusal(["antiArmorSabot","antiArmorSabot"]),"","a whole magazine of them is fine");
  assert.match(mixRefusal(["antiArmor","antiArmorSabot"]),/cannot share a magazine/);
  assert.match(mixRefusal(["paint","paintGlowPaint"]),/cannot share a magazine/);
  assert.match(mixRefusal(["flame","flameHighTemperature"]),/cannot share a magazine/);
  assert.match(mixRefusal(["launcher","launcherIncendiaryWarhead"]),/cannot share a magazine/);
  assert.match(mixRefusal(["paintGun","paintGunGlow"]),/cannot share a magazine/);
  // The pages allow these by name: shaped-charge shells, flare rounds, igniting oil and ice bags.
  assert.equal(mixRefusal(["antiArmor","antiArmorShapedCharge"]),"");
  assert.equal(mixRefusal(["launcher","launcherFlare"]),"");
  assert.equal(mixRefusal(["oilGun","oilGunFlaming","oilGunIce"]),"");
  // The one-die launcher's incendiary round is not barred.
  assert.equal(mixRefusal(["microLauncher","microLauncherIncendiaryWarhead"]),"");
});

test("a weapon saved before this, with no list of rounds, is read and fired exactly as before",()=>{
  // Records as they were saved: no `rounds` and no `roundSelector` anywhere.
  const old=gun({ammunition:{value:7,max:20},magazines:[{id:"m1",ammunition:{value:20,max:20}}],selectedMagazine:"",magazineSwitch:true});
  const variant=structuredClone(PRESETS.gunIncendiary.system);
  for(const data of [old,variant]) {
    assert.equal(feedRounds(data,{ammunition:data.ammunition}),null);
    assert.equal(roundInUse(data),null);
    const fired=firingRound(data);
    assert.equal(fired.data,data,"the record itself, not a view of it");
    assert.equal(fired.round,"");
    const spent=consumeAmmunition(data);
    assert.deepEqual(Object.keys(spent),["ammunition","magazines","selectedMagazine"],"no new field is written");
    assert.equal(spent.ammunition.value,data.ammunition.value-1);
    assert.deepEqual(spent.magazines,data.magazines??[]);
    assert.equal(magazineFeeds(data).length,1+(data.magazines?.length??0));
  }
  // Its price and weight in a design are what they were: the weapon, 20 rounds, and for the first an extra magazine.
  const design=items=>construction({body:"luxury",items});
  const base=design([]),withOld=design([{type:"weapon",system:old}]),withVariant=design([{type:"weapon",system:variant}]);
  assert.equal(withOld.cost-base.cost,1000+20*25+50+20*25+250);
  assert.equal(withOld.weight-base.weight,150+20*2.5+15+20*2.5);
  assert.equal(withVariant.cost-base.cost,1000+20*37.5);
});

test("a list describes the top of the magazine; what lies under it is the weapon's own kind",()=>{
  const data=gun({ammunition:{value:5,max:20},rounds:["gunIncendiary","gunTracer"]});
  const feed={ammunition:data.ammunition,rounds:data.rounds};
  assert.deepEqual(feedRounds(data,feed),["gunIncendiary","gunTracer","gun","gun","gun"]);
  // A list longer than the count, or naming a round the catalogue no longer has, is read safely.
  assert.deepEqual(feedRounds(gun({ammunition:{value:1,max:20}}),{ammunition:{value:1,max:20},rounds:["gunIncendiary","gunTracer"]}),["gunIncendiary"]);
  assert.deepEqual(feedRounds(data,{ammunition:{value:2,max:20},rounds:["gone","gunTracer"]}),["gun","gunTracer"]);
  assert.deepEqual(nextRound(data,feed),{key:"gunIncendiary",index:0});
  assert.deepEqual(nextRound(data,feed,"incendiary"),{key:"gunIncendiary",index:0},"naming the top round needs no selector");
  assert.throws(()=>nextRound(data,feed,"tracer"),/fit a round selector/);
  assert.throws(()=>nextRound(data,feed,"highDensity"),/holds no such round/);
  assert.deepEqual(nextRound(data,{...feed,roundSelector:true},"plain"),{key:"gun",index:2});
  assert.deepEqual(withoutRound(data,feed,1),["gunIncendiary"],"plain rounds at the bottom are not listed");
  assert.deepEqual(withoutRound(data,feed,0),["gunTracer"]);
  assert.equal(listedRounds(feedRounds(data,feed)),"1 incendiary rounds, then 1 tracer rounds, then 3 plain rounds");
});

test("firing takes the top round, or the chosen one with a selector, and the list shrinks with the count",()=>{
  const data=gun({ammunition:{value:3,max:20},rounds:["gunIncendiary","gun","gunIncendiary"]});
  let spent=consumeAmmunition(data);
  assert.deepEqual([spent.ammunition.value,spent.rounds],[2,["gun","gunIncendiary"]]);
  assert.throws(()=>consumeAmmunition({...data,rounds:["gun","gunIncendiary","gun"]},{round:"incendiary"}),/fit a round selector/);
  spent=consumeAmmunition({...data,roundSelector:true,rounds:["gun","gunIncendiary","gun"]},{round:"incendiary"});
  assert.deepEqual([spent.ammunition.value,spent.rounds],[2,[]],"only plain rounds are left, so the list is dropped");
  // An extra magazine keeps its own list; the built-in one is untouched when the extra one fires.
  const two=gun({ammunition:{value:0,max:20},rounds:[],magazines:[{id:"m1",ammunition:{value:2,max:20},rounds:["gunTracer","gunIncendiary"]}],selectedMagazine:"m1"});
  spent=consumeAmmunition(two);
  assert.deepEqual(spent.magazines,[{id:"m1",ammunition:{value:1,max:20},rounds:["gunIncendiary"]}]);
  assert.equal("rounds" in spent,false);
});

test("the weapon as it fires a round: the round's own numbers over the weapon's live record",()=>{
  let record=gun({ammunition:{value:2,max:20},rounds:["gunIncendiary","gunHighDensity"]});
  const {data,round}=firingRound(record,"",()=>record);
  assert.equal(round,"gunIncendiary");
  assert.deepEqual([data.damage,data.fireModifier,data.burnDuration,data.fireproofLess,data.ammoCost],["1d6",2,1,1,37.5]);
  assert.deepEqual([data.toHit,data.kind,data.durability.max,data.areaEffect],[7,"projectile",3,true],"everything else is the weapon's");
  assert.equal("fireModifier" in data,true);assert.equal("burstRadius" in data,false);
  // After the record is replaced by an update, the view shows the new state.
  record={...record,ammunition:{value:1,max:20}};
  assert.equal(data.ammunition.value,1);
  assert.equal(firedData(record,"gunHighDensity").damage,"1d6+1");
  assert.equal(firedData(record,"gun"),record,"its own kind is the record itself");
  assert.equal(firedData(record,"antiArmorSabot"),record,"a round for another weapon is ignored");
  assert.equal(record.fireModifier,undefined,"the record is not changed");
  // The view still knows which weapon it is, so the magazine's bookkeeping is the same through it.
  assert.equal(weaponRecord(data),record);assert.equal(weaponRecord(record),record);
  assert.equal(catalogueKey(data),"gun");
  assert.deepEqual(feedRounds(data,{ammunition:{value:1,max:20},rounds:[]}),null);
  const twoHot=gun({ammunition:{value:20,max:20},rounds:["gunIncendiary","gunIncendiary"]}),view=firingRound(twoHot,"",()=>twoHot).data;
  assert.deepEqual(consumeAmmunition(view).rounds,["gunIncendiary"],"spending through the view keeps the second incendiary round");
  // Copying or listing the view gives the weapon as it fires this round.
  assert.deepEqual([{...view}.damage,{...view}.fireModifier,{...view}.toHit,Object.keys(view).includes("fireModifier"),Object.keys(view).includes("kind")],["1d6",2,7,true,true]);
  assert.deepEqual(firedRecord(twoHot,"gunIncendiary").fireModifier,2);assert.equal(twoHot.fireModifier,undefined);
});

test("a mixed magazine is priced and weighed round by round",()=>{
  const data=gun();
  assert.deepEqual(roundsPrice(data,[],20),{cost:500,weight:50});
  assert.deepEqual(roundsPrice(data,["gunIncendiary","gunHighDensity"],20),{cost:37.5+50+18*25,weight:2.5+5+18*2.5});
  const design=items=>construction({body:"luxury",items});
  const base=design([]),plain=design([{type:"weapon",system:gun()}]);
  const mixed=design([{type:"weapon",system:gun({rounds:["gunIncendiary","gunHighDensity"],roundSelector:true,magazines:[{id:"m1",ammunition:{value:20,max:20},rounds:["gunAntipersonnel"],roundSelector:true}]})}]);
  assert.equal(plain.cost-base.cost,1500);
  // A design's total is kept in whole dollars.
  assert.equal(mixed.cost-base.cost,Math.round(1000+(37.5+50+18*25)+500+50+(125+19*25)+500));
  assert.equal(mixed.weight-base.weight,Math.round(150+(2.5+5+18*2.5)+10+15+20*2.5+10));
  assert.equal(mixed.spaces??0,plain.spaces??0,"a round selector takes no space");
});

test("the list a player types: names, counts and order",()=>{
  const data=gun();
  assert.deepEqual(parseRounds(data,"incendiary x2, plain, Tracer x 2"),["gunIncendiary","gunIncendiary","gun","gunTracer","gunTracer"]);
  assert.deepEqual(parseRounds(data,"gunHighDensity"),["gunHighDensity"]);
  assert.deepEqual(parseRounds(data,""),[]);
  assert.throws(()=>parseRounds(data,"sabot"),/is not a round for this weapon\. It takes: plain, highDensity, incendiary/);
  assert.throws(()=>parseRounds(data,"plain x0"),/count of 1 or more/);
  assert.deepEqual(parseRounds(data,"incendiary\nx2"),["gunIncendiary","gunIncendiary"],"a line break is a space");
  assert.throws(()=>parseRounds(structuredClone(PRESETS.rocket.system),"plain"),/hold one kind/);
});

test("loading: a new vehicle sets the top of a full magazine; a purchase goes under what is there",()=>{
  const data=gun();
  let plan=loadRoundFeed(data,{rounds:["gunIncendiary","gunIncendiary","gunTracer"],mode:"replace"});
  assert.deepEqual([plan.ammunition.value,plan.rounds,plan.nextRounds.length,plan.nextRounds[3]],[20,["gunIncendiary","gunIncendiary","gunTracer"],20,"gun"]);
  assert.deepEqual(loadRoundFeed(data,{rounds:[],mode:"replace"}).rounds,[],"an empty list goes back to plain rounds");
  assert.deepEqual(loadRoundFeed(data,{rounds:Array(20).fill("gun"),mode:"replace"}).rounds,[],"all its own kind keeps no list");
  assert.throws(()=>loadRoundFeed(data,{rounds:Array(21).fill("gunTracer"),mode:"replace"}),/exceeds the magazine's capacity of 20/);
  // A purchase: 5 rounds left, two bought.
  const used=gun({ammunition:{value:5,max:20},rounds:["gunTracer"]});
  plan=loadRoundFeed(used,{rounds:["gunIncendiary","gunHighDensity"],mode:"append"});
  assert.deepEqual([plan.ammunition.value,plan.rounds,plan.addedCost],[7,["gunTracer","gun","gun","gun","gun","gunIncendiary","gunHighDensity"],87.5]);
  assert.deepEqual(loadRoundFeed(used,{rounds:["gun","gun"],mode:"append"}).rounds,["gunTracer"],"plain rounds bought under the list need no listing");
  assert.throws(()=>loadRoundFeed(used,{rounds:Array(16).fill("gunTracer"),mode:"append"}),/exceeds the magazine's 15 empty places/);
  // An extra magazine is loaded by its id; the built-in one is left alone.
  const two=gun({magazines:[{id:"m1",ammunition:{value:0,max:20}}]});
  plan=loadRoundFeed(two,{magazineId:"m1",rounds:["gunIncendiary"],mode:"append"});
  assert.deepEqual([plan.ammunition.value,plan.rounds,plan.magazines[0].ammunition.value,plan.magazines[0].rounds],[20,[],1,["gunIncendiary"]]);
  assert.throws(()=>loadRoundFeed(two,{magazineId:"none",rounds:[],mode:"append"}),/Choose an installed magazine/);
  // Rounds that must stay alone.
  const gunData=structuredClone(PRESETS.antiArmor.system);
  assert.throws(()=>loadRoundFeed(gunData,{rounds:["antiArmorSabot"],mode:"replace"}),/cannot share a magazine/);
  assert.equal(loadRoundFeed(gunData,{rounds:Array(gunData.ammunition.max).fill("antiArmorSabot"),mode:"replace"}).rounds.length,gunData.ammunition.max);
  assert.throws(()=>loadRoundFeed(gunData,{rounds:["gunTracer"],mode:"replace"}),/Choose rounds this weapon takes/);
});

// A gun car facing a target car 3 inches ahead; the gun's hits always land (+20).
async function duel({preset="gun",built=false}={}) {
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  a.system.service={funds:1000,minutes:0,log:[],salvaged:[],replacements:[]};
  await command("preset",a,{preset});const weapon=a.items.at(-1);
  if(built)await command("build",a);
  const fire=async(extra={})=>{
    b.system.turnState.fireEffects=[];const before=b.system.armor.front.value;
    const report=String(await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20,...extra}));
    await phases(5);
    return {report,lost:before-b.system.armor.front.value,fire:b.system.turnState.fireEffects.at(-1)?.modifier??0};
  };
  return {a,b,p,weapon,fire};
}

test("in play each shot is the round on top: an incendiary round, then a high-density one, then plain",async()=>{
  const f=await duel();
  const report=String(await command("loadRounds",f.a,{itemId:f.weapon.id,rounds:"incendiary, highDensity"}));
  assert.match(report,/20 rounds from the top: 1 incendiary rounds, then 1 high-density rounds, then 18 plain rounds/);
  assert.deepEqual([f.weapon.system.rounds,f.weapon.system.ammunition.value],[["gunIncendiary","gunHighDensity"],20]);
  await command("build",f.a);await command("start");
  f.b.system.armor.front.value=40;
  let shot=await f.fire();
  assert.deepEqual([shot.lost,shot.fire],[3,2],"one die, with the incendiary round's fire modifier");
  assert.deepEqual([f.weapon.system.ammunition.value,f.weapon.system.rounds[0]],[19,"gunHighDensity"]);
  shot=await f.fire();
  assert.deepEqual([shot.lost,shot.fire],[4,0],"one die and one, no fire");
  assert.deepEqual([f.weapon.system.ammunition.value,f.weapon.system.rounds],[18,[]],"only plain rounds are left");
  shot=await f.fire();
  assert.deepEqual([shot.lost,shot.fire,f.weapon.system.ammunition.value],[3,0,17]);
});

test("in play a round out of order needs the magazine's round selector",async()=>{
  const f=await duel();
  await command("loadRounds",f.a,{itemId:f.weapon.id,rounds:"plain, incendiary"});
  await assert.rejects(command("magazine",f.a,{itemId:f.weapon.id,operation:"roundSelector",magazineId:"none"}),/Choose an installed magazine/);
  const fitted=f.weapon.id;
  await command("build",f.a);await command("start");
  f.b.system.armor.front.value=40;
  await assert.rejects(f.fire({round:"incendiary",roundFor:fitted}),/fit a round selector/);
  assert.equal(f.weapon.system.ammunition.value,20,"nothing was spent");
  // The choice is for the weapon it names only.
  const other=await f.fire({round:"incendiary",roundFor:"another"});
  assert.deepEqual([other.fire,f.weapon.system.rounds],[0,["gunIncendiary"]],"the top round, plain, was fired");
});

test("in play a round selector lets the firer pick, and is part of the design's price",async()=>{
  const f=await duel();
  const before=construction({body:f.a.system.design.body,items:f.a.items.contents.map(item=>item.toObject?.()??item)});
  await command("loadRounds",f.a,{itemId:f.weapon.id,rounds:"plain x2, incendiary"});
  assert.match(String(await command("magazine",f.a,{itemId:f.weapon.id,operation:"roundSelector",magazineId:""})),/round selector fitted to its built-in magazine; its cost is included in the design/);
  await assert.rejects(command("magazine",f.a,{itemId:f.weapon.id,operation:"roundSelector",magazineId:""}),/already has a round selector/);
  const after=construction({body:f.a.system.design.body,items:f.a.items.contents.map(item=>item.toObject?.()??item)});
  assert.deepEqual([after.cost-before.cost,after.weight-before.weight],[Math.round(500+12.5),10]);
  await command("build",f.a);await command("start");
  f.b.system.armor.front.value=40;
  const shot=await f.fire({round:"incendiary",roundFor:f.weapon.id});
  assert.equal(shot.fire,2);
  assert.deepEqual([f.weapon.system.ammunition.value,f.weapon.system.rounds],[19,[]]);
});

test("a built vehicle buys rounds into its empty places and pays from its service funds",async()=>{
  const f=await duel({built:true});
  await assert.rejects(command("loadRounds",f.a,{itemId:f.weapon.id,rounds:"incendiary"}),/Buy rounds to load a built vehicle's magazine/);
  await assert.rejects(command("loadRounds",f.a,{itemId:f.weapon.id,rounds:"incendiary",paid:true}),/exceeds the magazine's 0 empty places/);
  await assert.rejects(command("magazine",f.a,{itemId:f.weapon.id,operation:"roundSelector",magazineId:""}),/fitted while the vehicle is being designed/);
  f.weapon.system.ammunition.value=17;
  const funds=fundsBalance(f.a.system.service);
  const report=String(await command("loadRounds",f.a,{itemId:f.weapon.id,rounds:"incendiary x2, highDensity",paid:true}));
  assert.match(report,/\(\$125 paid\)/);
  assert.equal(fundsBalance(f.a.system.service),funds-125);
  assert.deepEqual([f.weapon.system.ammunition.value,f.weapon.system.rounds.slice(-4)],[20,["gun","gunIncendiary","gunIncendiary","gunHighDensity"]]);
  assert.equal(f.a.system.service.log.at(-1).operation,"loadRounds");
  // The sheet's service record row reads the target, the outcome and the minutes (#186 live check).
  const {target,success,minutes,cost}=f.a.system.service.log.at(-1);
  assert.deepEqual([target,success,minutes,cost],[f.weapon.name,true,0,125]);
  // An entry saved before that, for a magazine or a grenade launcher, is listed as the paid load it was; the saved entry is untouched.
  const old={operation:"loadRounds",item:"Old gun",magazineId:"",rounds:["gunIncendiary"],cost:50},launcher={...old,operation:"loadGrenadeLauncher"},failed={operation:"repair",target:"Tire",success:false,minutes:30,cost:0};
  const rows=serviceLogRows({system:{service:{log:[old,launcher,failed,f.a.system.service.log.at(-1)]}}});
  assert.deepEqual(rows.map(row=>[row.target,row.success,row.minutes,row.cost]),[["Old gun",true,0,50],["Old gun",true,0,50],["Tire",false,30,0],[f.weapon.name,true,0,125]]);
  assert.equal("success" in old,false);
  assert.deepEqual(serviceLogRows({system:{}}),[]);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.ok(sheet.includes("log:refit?serviceLogRows(document):[]"));
  // Not enough money: nothing is loaded.
  f.weapon.system.ammunition.value=0;f.weapon.system.rounds=[];f.a.system.service.funds=10;
  const poor=fundsBalance(f.a.system.service);
  await assert.rejects(command("loadRounds",f.a,{itemId:f.weapon.id,rounds:"antipersonnel x20",paid:true}),/requires \$2500 from the vehicle's service funds/);
  assert.deepEqual([f.weapon.system.ammunition.value,fundsBalance(f.a.system.service)],[0,poor]);
});

test("a world that has not allowed the book has no mixed loads or selectors, and loading waits for the encounter to end",async()=>{
  const p=driver("Gunner"),a=vehicle("Gun car",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);
  await assert.rejects(command("loadRounds",a,{itemId:weapon.id,rounds:"incendiary"}),/A mixed load comes from .*which this world does not allow/);
  await assert.rejects(command("loadRounds",a,{itemId:weapon.id,rounds:"plain"}),/which this world does not allow/);
  await assert.rejects(command("magazine",a,{itemId:weapon.id,operation:"roundSelector",magazineId:""}),/The round selector comes from .*which this world does not allow/);
  assert.deepEqual([weapon.system.rounds??[],weapon.system.roundSelector??false],[[],false]);
  allow();
  await command("start");
  await assert.rejects(command("loadRounds",a,{itemId:weapon.id,rounds:"incendiary"}),/Load magazines between encounters/);
});

test("in play a spike dropper lays what is on top: explosive spikes, then plain ones",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("preset",a,{preset:"spikes"});const item=a.items.at(-1);
  await command("loadRounds",a,{itemId:item.id,rounds:"explosiveSpikes"});
  await command("build",a);await command("start");
  await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const first=scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard");
  assert.deepEqual([first.kind,first.load,item.system.rounds],["spikes","explosive",[]]);
  await phases(5);
  await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const second=scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard");
  assert.deepEqual([second.kind,second.load??"",item.system.ammunition.value],["spikes","",item.system.ammunition.max-2]);
});

test("the sheet shows the load and offers native controls for it",async()=>{
  const {mixedLoadContext}=await import("../module/sheets/mixed-load-view.mjs");
  const item=system=>({id:"w1",type:"weapon",system});
  const data=gun({rounds:["gunIncendiary","gunTracer"],roundSelector:true,magazines:[{id:"m1",ammunition:{value:0,max:20}}]}),feeds=magazineFeeds(data);
  const allowed=allowedPublications({[BOOK]:true}),base=allowedPublications({});
  const setup=mixedLoadContext(item(data),feeds,{sheetId:"s",active:false,initialized:false,vehicle:true,allowed});
  assert.deepEqual([setup.setup,setup.several,setup.choices,setup.next,setup.helpId,setup.loadable],[true,true,null,"","s-rounds-help-w1",true]);
  // Without the book: a load already aboard is still shown, but nothing is offered; a plain weapon shows nothing.
  assert.equal(mixedLoadContext(item(data),feeds,{sheetId:"s",active:false,initialized:false,vehicle:true,allowed:base}).loadable,false);
  assert.equal(mixedLoadContext(item(gun()),magazineFeeds(gun()),{sheetId:"s",active:false,initialized:false,vehicle:true,allowed:base}),null);
  assert.equal(setup.names,"plain, highDensity, incendiary, antipersonnel, explosiveRounds, tracer, training");
  assert.deepEqual(setup.feeds,[{label:"Built-in",selector:true,rounds:"1 incendiary rounds, then 1 tracer rounds, then 18 plain rounds"},{label:"Extra 1",selector:false,rounds:"empty"}]);
  const fight=mixedLoadContext(item(data),feeds,{sheetId:"s",active:true,initialized:true,vehicle:true,allowed});
  assert.deepEqual([fight.setup,fight.next],[false,"incendiary rounds"]);
  assert.deepEqual(fight.choices,[{value:"",label:"incendiary rounds (top)"},{value:"gunTracer",label:"tracer rounds"},{value:"gun",label:"plain rounds"}]);
  // Without a selector there is nothing to choose; a weapon with one kind of round has no panel at all.
  assert.equal(mixedLoadContext(item({...data,roundSelector:false}),magazineFeeds({...data,roundSelector:false}),{sheetId:"s",active:true,initialized:true,vehicle:true,allowed}).choices,null);
  assert.equal(mixedLoadContext(item(structuredClone(PRESETS.rocket.system)),[{id:"",ammunition:{value:1,max:1}}],{sheetId:"s",active:false,initialized:false,vehicle:true,allowed}),null);
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const control of [`data-action="loadRounds" data-item-id="{{../id}}"`,`data-action="loadRounds" data-paid="true"`,`data-operation="roundSelector"`,`<select data-input="round-{{../id}}"`,`<input type="text" data-input="rounds-{{../id}}"`])assert.ok(template.includes(control),control);
});

test("a round selector is for a weapon with a choice of rounds, and a grenade launcher is not priced for one",async()=>{
  allow();
  const p=driver("Gunner"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("preset",a,{preset:"grenadeLauncher"});const launcher=a.items.at(-1);
  await assert.rejects(command("magazine",a,{itemId:launcher.id,operation:"roundSelector",magazineId:""}),/would have nothing to choose/);
  await assert.rejects(command("loadRounds",a,{itemId:launcher.id,rounds:["toString"]}),/Choose rounds this weapon takes/);
  const design=items=>construction({body:"luxury",items}),data=structuredClone(PRESETS.grenadeLauncher.system);
  assert.equal(design([{type:"weapon",system:{...data,roundSelector:true}}]).cost,design([{type:"weapon",system:data}]).cost,"a stray flag on a launcher costs nothing");
});

test("an ordinary reload does not put plain rounds in with rounds that must stay alone",async()=>{
  const sabot=structuredClone(PRESETS.antiArmor.system),full=sabot.ammunition.max;
  const feed=(value,rounds)=>({ammunition:{value,max:full},rounds});
  assert.match(reloadRefusal({...sabot,rounds:Array(full).fill("antiArmorSabot")},feed(full-1,Array(full).fill("antiArmorSabot"))),/cannot share a magazine with other rounds\. Buy and load matching rounds, or empty the magazine first\./);
  assert.equal(reloadRefusal(sabot,feed(0,Array(full).fill("antiArmorSabot"))),"","an empty magazine takes plain rounds");
  assert.equal(reloadRefusal(sabot,feed(full-1,[])),"");
  assert.equal(reloadRefusal(sabot,feed(full-1,["antiArmorShapedCharge"])),"","rounds that may be mixed are topped up as usual");
  // Through the service command.
  allow();
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  await command("preset",car,{preset:"antiArmor"});const weapon=car.items.at(-1);
  await command("loadRounds",car,{itemId:weapon.id,rounds:`sabot x${full}`});
  weapon.system.ammunition.value=full-2;
  car.system.service={fundsBase:5000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  await assert.rejects(command("service",car,{operation:"reload",target:weapon.id,person:person.id,tools:"basic"}),/cannot share a magazine with other rounds/);
  assert.equal(weapon.system.ammunition.value,full-2);
  car.system.initialized=true;
  await command("loadRounds",car,{itemId:weapon.id,rounds:"sabot x2",paid:true});
  assert.deepEqual([weapon.system.ammunition.value,new Set(weapon.system.rounds).size],[full,1]);
  // An emptied magazine whose list was left behind reloads with plain rounds only: the old entries do not come back.
  weapon.system.ammunition.value=0;
  assert.deepEqual(reloadedRounds(weapon.system,{ammunition:weapon.system.ammunition,rounds:weapon.system.rounds}),[]);
  await command("service",car,{operation:"reload",target:weapon.id,person:person.id,tools:"basic"});
  assert.deepEqual([weapon.system.ammunition.value,weapon.system.rounds],[full,[]]);
  // A magazine of mixable rounds keeps the ones still there, in order, above the plain rounds bought.
  const shaped=structuredClone(PRESETS.antiArmor.system);
  assert.deepEqual(reloadedRounds(shaped,{ammunition:{value:2,max:full},rounds:["antiArmorShapedCharge","antiArmor","antiArmorShapedCharge","antiArmorShapedCharge"]}),["antiArmorShapedCharge"]);
  assert.equal(roundSelectors({roundSelector:true,magazines:[{roundSelector:true},{}]}),2);
});

test("in play a sweep fires the round on top and takes that round from the magazine",async()=>{
  allow();
  const p=driver("Gunner"),w1=driver("Walker A"),w2=driver("Walker B"),a=vehicle("Gun car",p);
  for(const walker of [w1,w2]){walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:40,max:40};}
  game.actors.push(p,w1,w2,a);
  token(a,0,500,0);const t1=token(w1,0,200,0),t2=token(w2,40,200,0);canvas.scene=scene;
  await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);
  await command("loadRounds",a,{itemId:weapon.id,rounds:"antipersonnel x2, incendiary"});
  await command("build",a);await command("start");
  const armor=()=>[w1.system.bodyArmor.value,w2.system.bodyArmor.value],before=armor();
  await command("areaSweep",a,{itemId:weapon.id,person:p.id,targetUuids:[t1.uuid,t2.uuid],modifier:20});await phases(5);
  assert.deepEqual(armor().map((value,index)=>before[index]-value),[3,3],"an antipersonnel sweep does full damage to each");
  assert.deepEqual([weapon.system.ammunition.value,weapon.system.rounds],[19,["gunAntipersonnel","gunIncendiary"]],"one round spent, the rest in order");
});
