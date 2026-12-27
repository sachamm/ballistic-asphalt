// SPDX-License-Identifier: GPL-3.0-only
// What a vehicle's size adds to a roll to hit it (Classic p. 27; Sacha's rulings of 2026-12-26 on #293).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {attackModifiers,attackResult} from "../module/rules/combat.mjs";
import {TARGET_SIZES,targetSizeModifier} from "../module/rules/target-size.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// Written out here, not read from the module: [front, side, rear] for every body in the system.
const EXPECTED={
  subcompact:[-2,-1,-2],compact:[-2,-1,-2],
  midsize:[-1,0,-1],sedan:[-1,0,-1],luxury:[-1,0,-1],wagon:[-1,0,-1],pickup:[-1,0,-1],camper:[-1,0,-1],van:[-1,0,-1],
  formulaOne:[-1,0,-1],canAm:[-1,0,-1],sprint:[-1,0,-1],
  cycleLight:[-3,-2,-3],cycleMedium:[-3,-2,-3],cycleHeavy:[-3,-2,-3],
  trikeLight:[-3,-2,-3],trikeMedium:[-2,-1,-2],trikeHeavy:[-1,-1,-1],trikeXL:[-1,0,-1],
  minibus:[0,1,0],bus30:[0,2,0],bus40:[0,2,0],
  cabOverEngine:[0,1,0],cabLongHood:[0,1,0],tractorCabover:[0,1,0],tractorLongnose:[0,1,0],tractorSleeperCabover:[0,1,0],
  tractorSleeperLongnose:[0,1,0],funnyCar:[-1,0,-1],trailer6Van:[-1,0,-1],trailer6Flatbed:[-1,0,-1],trailer10Van:[-1,0,-1],
  trailer10Flatbed:[-1,0,-1],trailer15Van:[-1,0,-1],trailer15Flatbed:[-1,0,-1],dragster:[-1,1,-1],trailerMini:[-2,-1,-2],
  trailer20Van:[0,2,0],trailer20Flatbed:[0,2,0],trailer25Van:[0,2,0],trailer25Flatbed:[0,2,0],trailer30Van:[0,2,0],
  trailer30Flatbed:[0,2,0],semiFlatbed:[0,2,0],semiDualFlatbed:[0,2,0],semiVan:[0,2,0],semiReefer:[0,2,0],semiTanker:[0,2,0],
  semiDumper:[0,2,0],rowboat:[-4,-2,-3],dinghy:[-2,0,-1],speedboat:[-1,0,0],cruiser:[0,1,0],yacht:[0,3,1],
  watercraftLight:[-3,-2,-3],watercraftMedium:[-3,-2,-3],watercraftHeavy:[-3,-2,-3],hoverOneMan:[-2,-1,-2],hoverSmall:[-1,0,-1],
  hoverStandard:[-1,0,-1],hoverLarge:[0,1,0],hoverSmallCargo:[1,2,1],hoverCargo:[2,3,2],heliOneMan:[-1,1,-1],heliSmall:[-1,1,-1],
  heliStandard:[0,2,0],heliTransport:[0,2,0]
};
const PARTS=["tire","turret","searchlight","pod","rack","carrier","station"];

test("every body that can be built has its size from the front, side and rear, whatever part is aimed at",()=>{
  assert.deepEqual(Object.keys(TARGET_SIZES).sort(),Object.keys(BODIES).sort());
  assert.deepEqual(Object.keys(EXPECTED).sort(),Object.keys(BODIES).sort());
  for(const [body,[front,side,rear]] of Object.entries(EXPECTED))for(const targetType of ["body",...PARTS]) {
    assert.deepEqual(["front","left","right","rear"].map(firerArc=>targetSizeModifier({body,firerArc,targetType})),[front,side,side,rear],`${body} ${targetType}`);
  }
});

test("the facing picked as the target decides the size; without one, the arc the firer is in does",()=>{
  // Sacha, 2026-12-25: a midsize's front is -1 and its side 0, wherever in view the firer stands.
  for(const targetType of ["body","tire","sidecar","pod","carrier"]) {
    const body=targetType==="sidecar"?"cycleHeavy":"midsize",[end,side]=EXPECTED[body];
    assert.deepEqual([["front","right"],["right","front"],["left","rear"],["rear","left"]].map(([firerArc,picked])=>targetSizeModifier({body,firerArc,side:picked,targetType})),[side,end,end,side],targetType);
  }
  // Parts that have no facing.
  for(const targetType of ["turret","searchlight","rack","station"])assert.deepEqual([["front","right"],["right","front"]].map(([firerArc,side])=>targetSizeModifier({body:"midsize",firerArc,side,targetType})),[-1,0],targetType);
  // The top is not a front, side or rear.
  assert.deepEqual(["front","left"].map(firerArc=>targetSizeModifier({body:"trikeLight",firerArc,side:"top"})),[-5,-4]);
  // Either half of a long bus's side is its side.
  for(const side of ["right","rightBack"])assert.equal(targetSizeModifier({body:"bus40",firerArc:"front",side}),2);
  assert.equal(targetSizeModifier({body:"bus40",firerArc:"right",side:"front"}),0);
});

test("a sidecar has a cycle's size, a trike's top is -2 more, and an unknown body adds nothing",()=>{
  assert.deepEqual(["front","right","rear"].map(firerArc=>targetSizeModifier({body:"cycleHeavy",firerArc,targetType:"sidecar"})),[-3,-2,-3]);
  // The page's own example: a light trike's top from the front is -5.
  assert.equal(targetSizeModifier({body:"trikeLight",firerArc:"front",side:"top"}),-5);
  assert.deepEqual(["trikeMedium","trikeHeavy","trikeXL"].map(body=>targetSizeModifier({body,firerArc:"left",side:"top"})),[-3,-3,-2]);
  // The top's extra is for the armor, not for a turret on it.
  assert.equal(targetSizeModifier({body:"trikeLight",firerArc:"front",side:"top",targetType:"turret"}),-3);
  assert.equal(targetSizeModifier({body:"midsize",firerArc:"left",side:"top"}),0);
  for(const body of ["","tank","constructor"])assert.equal(targetSizeModifier({body,firerArc:"front"}),0);
});

test("the p. 27 example: a cycle's tire at point-blank range at night with a computer is -3 in all, so a 7 needs a 10",()=>{
  // The example leaves out the bonuses for a firer or target that isn't moving, so both move, slowly.
  const modifiers=attackModifiers({range:0.5,firerSpeed:10,targetSpeed:10,computer:1,target:"tire",visibility:-3,size:targetSizeModifier({body:"cycleMedium",firerArc:"left",targetType:"tire"})});
  assert.equal(Object.values(modifiers).reduce((sum,value)=>sum+value,0),-3);
  assert.deepEqual([9,10].map(dice=>attackResult({dice,toHit:7,modifiers,range:0.5}).hit),[false,true]);
});

const modifiersOf=report=>JSON.parse(/modifiers (\{[^}]*\})/.exec(report)[1]);
const total=report=>Number(/total (-?\d+) vs/.exec(report)[1]);
// Every to-hit roll is a 2: a sure miss, so only the sum is under test.
const allMiss=()=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=2;this.dice=[{results:[{result:1,active:true},{result:1,active:true}]}];return this;}};};
const HEADING={front:180,side:90,rear:0};

// The firer is 4 inches from the target, which shows it the chosen side.
async function range(path,body,from,{parts=[]}={}) {
  const p=driver("Firer"),q=driver("Target driver"),b=vehicle("Target",q);b.system.design.body="pickup";
  const afoot=["hand","tripod"].includes(path),a=afoot?null:vehicle("Firer's car",p);
  if(afoot)p.system.pedestrian={pace:"stationary"};
  game.actors.push(...[p,q,a,b].filter(Boolean));
  for(const preset of parts)await command("preset",b,{preset});
  b.system.design.body=body;
  const source=token(a??p,0,400,0),target=token(b,0,0,HEADING[from]);canvas.scene=scene;
  let fire;
  if(path==="vehicle"){const weapon=await gun(a);fire=extra=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,...extra});}
  if(path==="searchlight"){await command("preset",a,{preset:"searchlight"});const lamp=a.items.at(-1);await command("setNightCombat",null,{enabled:true});fire=extra=>command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid,...extra});}
  if(path==="hand"){await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);fire=extra=>command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,...extra});}
  if(path==="tripod"){await command("setupTripod",p,{preset:"gun"});const weapon=p.items.at(-1);await command("changeTripod",p,{itemId:weapon.id,mode:"laidDown"});fire=extra=>command("fireTripod",p,{itemId:weapon.id,targetUuid:target.uuid,...extra});}
  await command("start");allMiss();
  return {p,q,a,b,source,target,fire:(extra={})=>fire(extra)};
}

for(const path of ["vehicle","hand","tripod","searchlight"]) {
  test(`${path}: each body's size is in the roll from the front, side and rear`,async()=>{
    for(const [body,sizes] of Object.entries(EXPECTED))for(const [index,from] of ["front","side","rear"].entries()) {
      resetGameplay();
      const f=await range(path,body,from),report=await f.fire();
      assert.equal(modifiersOf(report).size,sizes[index],`${body} from the ${from}`);
    }
  });

  test(`${path}: a GM's own modifier is added to the size, not replaced by it`,async()=>{
    const plain=total(await (await range(path,"compact","front")).fire());
    resetGameplay();
    const report=await (await range(path,"compact","front")).fire({modifier:2});
    assert.equal(modifiersOf(report).size,-2);assert.equal(modifiersOf(report).other,2);assert.equal(total(report),plain+2);
  });
}

for(const path of ["vehicle","hand","tripod"])test(`${path}: a shot at a tire or turret has the part's modifier and the size, each once`,async()=>{
  for(const [body,size] of [["compact",-2],["van",-1],["cycleHeavy",-3]])for(const [targetType,location,parts] of [["tire",-3,[]],["turret",-2,["turret1"]]]) {
    if(body==="cycleHeavy"&&targetType==="turret")continue;
    resetGameplay();
    const found=modifiersOf(await (await range(path,body,"front",{parts})).fire({targetType}));
    assert.deepEqual([found.location,found.size],[location,size],`${body} ${targetType}`);
  }
});

// The target turned 20 degrees off the firer: the firer is inside its 1"x0.5" ±26.565° front diagonal arc and sees its left side too (issue #839).
for(const path of ["vehicle","hand","tripod"])test(`${path}: from the front arc, a shot at the side has the side's size`,async()=>{
  for(const [extra,size] of [[{side:"front"},-2],[{side:"left"},-1],[{},-2],[{side:"left",targetType:"tire"},-1],[{side:"left",targetType:"turret"},-2]]) {
    resetGameplay();
    const f=await range(path,"compact","front",{parts:extra.targetType==="turret"?["turret1"]:[]});f.target.rotation=200;
    const found=modifiersOf(await f.fire(extra));
    assert.equal(found.size,size,JSON.stringify(extra));
    // The -2 for a facing seen at an angle is unchanged.
    if(extra.targetType!=="turret")assert.equal(found.other,extra.side==="left"?-2:0,JSON.stringify(extra));
  }
});

for(const path of ["vehicle","hand"])test(`${path}: a shot at a searchlight has -3 and the size, each once`,async()=>{
  const found=modifiersOf(await (await range(path,"compact","side",{parts:["searchlight"]})).fire({targetType:"searchlight"}));
  assert.deepEqual([found.location,found.size],[-3,-1]);
});

test("a person on foot has no vehicle size",async()=>{
  const f=await range("vehicle","compact","front");
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);saved.participants.push(walker.uuid);
  const person=token(walker,0,100,0);f.target.x=900;
  assert.equal(modifiersOf(await f.fire({targetUuid:person.uuid})).size,0);
});
