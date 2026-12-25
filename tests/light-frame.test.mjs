// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 50: the lightweight frame (#27 step 9). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,originalConstruction,BODIES} from "../module/rules/construction.mjs";
import {LIGHT_FRAME_SOURCE,LIGHT_FRAME_COST,LIGHT_FRAME_WEIGHT,LIGHT_FRAME_DAMAGE,FRAME_LOCKED,frameDamage} from "../module/rules/body-options.mjs";
import {suspensionUpgradeQuote} from "../module/rules/purchases.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("the page's figures: four times the price, half the weight, double damage",()=>{
  assert.deepEqual(LIGHT_FRAME_SOURCE,{publication:BOOK,page:50});
  assert.deepEqual([LIGHT_FRAME_COST,LIGHT_FRAME_WEIGHT,LIGHT_FRAME_DAMAGE],[4,0.5,2]);
  assert.deepEqual([frameDamage(7,{lightFrame:true}),frameDamage(7,{}),frameDamage(0,{lightFrame:true}),frameDamage(7,undefined)],[14,7,0,7]);
});

test("the body costs four times as much and weighs half; the maximum load and space stay",()=>{
  for(const body of ["subcompact","midsize","van","cycleMedium"]) {
    const plant=body.startsWith("cycle")?"cycle3":"car3",suspension="light";
    const plain=construction({body,plant,suspension,items:[]}),light=construction({body,plant,suspension,lightFrame:true,items:[]});
    assert.equal(light.cost-plain.cost,BODIES[body][0]*3,body);
    assert.equal(plain.weight-light.weight,BODIES[body][1]/2,body);
    assert.deepEqual([light.maxLoad,light.spaces,light.cargoSpaces,light.handlingClass],[plain.maxLoad,plain.spaces,plain.cargoSpaces,plain.handlingClass],body);
    assert.ok(light.topSpeed>=plain.topSpeed,body);
  }
});

test("the chassis and suspension are priced from the dearer body",()=>{
  // A mid-sized body is $600: $2,400 on a lightweight frame. A heavy chassis is half of that again and a heavy suspension one and a half times.
  const plain=construction({body:"midsize",chassis:"standard",suspension:"light",lightFrame:true,items:[]});
  const strong=construction({body:"midsize",chassis:"heavy",suspension:"heavy",lightFrame:true,items:[]});
  assert.equal(strong.cost-plain.cost,2400*0.5+2400*1.5);
  // Streamlining stays at half the body's listed price.
  const streamlined=construction({body:"midsize",chassis:"standard",suspension:"light",lightFrame:true,streamlined:true,items:[]});
  assert.equal(streamlined.cost-plain.cost,300);
  assert.ok(construction({body:"formulaOne",lightFrame:true,items:[]}).errors.includes("A racing body cannot take a lightweight frame."));
  // A reversed trike's extra half is on the listed price too.
  const trike=extra=>construction({body:"trikeMedium",plant:"cycle3",suspension:"light",...extra,items:[]}).cost;
  assert.equal(trike({reversed:true,lightFrame:true})-trike({lightFrame:true}),trike({reversed:true})-trike({}));
  // A cycle's suspension kit bought later is priced from the dearer body; its sidecar's is not.
  const cycle={body:"cycleMedium",suspension:"light",sidecar:"lightSidecar",sidecarSuspension:"light"};
  const kit=(extra,target)=>suspensionUpgradeQuote({design:{...cycle,...extra},target,suspension:"heavy"}).base;
  assert.equal(kit({lightFrame:true},"cycle"),kit({},"cycle")*4);
  assert.equal(kit({lightFrame:true},"sidecar"),kit({},"sidecar"));
});

test("it is part of the original design: recorded at the first build and locked after it",()=>{
  const design={body:"midsize",chassis:"standard",suspension:"heavy",wheels:4,lightFrame:true};
  const first=originalConstruction(design);
  assert.deepEqual([first.frameRecorded,first.lightFrame],[true,true]);
  assert.deepEqual(originalConstruction(design,first),first);
  assert.throws(()=>originalConstruction({...design,lightFrame:false},first),error=>error.message===FRAME_LOCKED);
  const {frameRecorded,lightFrame,...old}=originalConstruction({...design,lightFrame:false});
  assert.deepEqual(originalConstruction({...design,lightFrame:false},old),{...old,frameRecorded:true,lightFrame:false});
  assert.throws(()=>originalConstruction(design,old),error=>error.message===FRAME_LOCKED);
});

test("in play the first build needs the book; a built vehicle cannot gain the frame",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p),b=vehicle("B",driver("Other"));game.actors.push(p,a,b);token(a,0,400,0);token(b,0,800,0);canvas.scene=scene;
  await command("build",a);
  b.system.design.lightFrame=true;
  await assert.rejects(command("build",b),/lightweight frame/);
  allow();
  await command("build",b);
  assert.deepEqual([b.system.originalConstruction.frameRecorded,b.system.originalConstruction.lightFrame],[true,true]);
  a.system.design.lightFrame=true;
  await assert.rejects(command("build",a),error=>error.message===FRAME_LOCKED);
});

// A 40 mph t-bone with every die showing 3: the rammer's front against the crossing car's right.
async function tbone(light) {
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const count=Number(/^(\d+)d6/.exec(this.formula)?.[1]??0);this.total=count?count*3:/^\d+$/.test(this.formula)?Number(this.formula):3;this.dice=count?[{results:Array.from({length:count},()=>({result:3,active:true}))}]:[];return this;}};
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Rammer",p),b=vehicle("Crossing car",q);game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,400,380,90);canvas.scene=scene;await command("start");
  a.system.speed=40;b.system.speed=20;a.system.handling=6;b.system.handling=6;
  if(light)b.system.design.lightFrame=true;
  const report=String(await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"}));
  const [,damageA,damageB]=/; (\d+)\/(\d+) damage/.exec(report);
  return {a,b,damageA:Number(damageA),damageB:Number(damageB)};
}

test("in play a vehicle on a lightweight frame takes double damage in a collision; the other vehicle does not",async()=>{
  const plain=await tbone(false);
  const plainLoss=20-plain.b.system.armor.right.value;
  resetGameplay();
  const light=await tbone(true);
  assert.ok(plain.damageB>0);
  assert.equal(light.damageB,plain.damageB*2);
  assert.equal(light.damageA,plain.damageA);
  assert.equal(20-light.a.system.armor.front.value,20-plain.a.system.armor.front.value);
  assert.ok(20-light.b.system.armor.right.value>=plainLoss);
});
