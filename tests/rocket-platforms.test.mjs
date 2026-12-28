// SPDX-License-Identifier: GPL-3.0-only
// Rocket platforms (Compendium 1990, pp. 82 and 84; issue #27).
import {test} from "node:test";
import assert from "node:assert/strict";
import {construction,BODIES} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {accessoryDesignKey,partPurchaseQuote} from "../module/rules/purchases.mjs";
import {bodyPlatformCapacity,platformRocket,rocketPlatform,turretElevationLimit} from "../module/rules/turrets.mjs";

const part=key=>({type:PRESETS[key].type,system:structuredClone(PRESETS[key].system)});
const onTop=key=>{const item=part(key);item.system.mount="turret";return item;};
const PLATFORM="Rocket platform capacity exceeded for this body.";
const ROCKETS="A rocket platform holds only rockets that are fired once.";

test("the three platforms carry the page's price, weight and capacity and take no space",()=>{
  for(const [key,cost,weight,capacity] of [["rocketPlatform1",75,50,1],["rocketPlatform2",100,100,2],["rocketPlatform3",150,200,3]]) {
    const {system,flags,type}=PRESETS[key];
    assert.equal(type,"component");
    assert.deepEqual([system.kind,system.rocketPlatform,system.cost,system.weight,system.spaces,system.capacity],["turret",true,cost,weight,0,capacity],key);
    assert.equal(system.popUp??false,false);
    assert.deepEqual(flags["ballistic-asphalt"].source,{publication:"compendium-2e-1990",page:84});
    assert.equal(rocketPlatform(system),true);
    const universal=PRESETS[`universalR${key.slice(1)}`];
    assert.deepEqual([universal.system.cost,universal.system.weight,universal.system.spaces,universal.system.capacity,universal.system.universal],[cost+1000,weight,0,capacity,true],key);
    assert.equal(turretElevationLimit(universal.system),90);
    assert.equal(turretElevationLimit(system),45);
    assert.notEqual(universal.name,PRESETS[key].name);
  }
  assert.equal(rocketPlatform(PRESETS.turret1.system),false);
});

test("Deluxe van quotes accept only three-space rocket platforms",()=>{
  const options={design:{body:"van",chassis:"standard",suspension:"standard",plant:"large",tire:"standard",tires:4},ruleset:"deluxe-1985"};
  for(const size of [1,2])assert.throws(()=>partPurchaseQuote(part(`rocketPlatform${size}`),options),/3-space/);
  assert.equal(partPurchaseQuote(part("rocketPlatform3"),options).installSupported,true);
});

test("each body takes the largest platform the table gives it",()=>{
  const expected={subcompact:1,trikeLight:1,compact:2,midsize:2,sedan:2,luxury:2,wagon:2,pickup:2,trikeMedium:2,trikeHeavy:2,trikeXL:2,camper:3,van:3,
    minibus:3,bus30:3,bus40:3,
    cabOverEngine:3,cabLongHood:3,tractorCabover:3,tractorLongnose:3,tractorSleeperCabover:3,tractorSleeperLongnose:3,funnyCar:0,
    trailer6Van:0,trailer6Flatbed:0,trailer10Van:0,trailer10Flatbed:0,trailer15Van:0,trailer15Flatbed:0,dragster:0,trailerMini:0,
    trailer20Van:0,trailer20Flatbed:0,trailer25Van:0,trailer25Flatbed:0,trailer30Van:0,trailer30Flatbed:0,semiFlatbed:0,
    semiDualFlatbed:0,semiVan:3,semiReefer:3,semiTanker:3,semiDumper:0,rowboat:0,dinghy:0,speedboat:0,cruiser:0,yacht:0,
    watercraftLight:0,watercraftMedium:0,watercraftHeavy:0,hoverOneMan:1,hoverSmall:2,hoverStandard:2,hoverLarge:3,
    hoverSmallCargo:3,hoverCargo:3,heliOneMan:1,heliSmall:2,heliStandard:3,heliTransport:3,
    cycleLight:0,cycleMedium:0,cycleHeavy:0,formulaOne:0,canAm:0,sprint:0};
  assert.deepEqual(Object.keys(BODIES).sort(),Object.keys(expected).sort());
  for(const [body,limit] of Object.entries(expected))assert.equal(bodyPlatformCapacity(body),limit,body);
  assert.equal(bodyPlatformCapacity("unknown"),0);
  assert.equal(bodyPlatformCapacity(undefined),0);
});

test("a design accepts a platform within the body's limit and refuses a larger one",()=>{
  for(const [body,key,ok] of [["subcompact","rocketPlatform1",true],["subcompact","rocketPlatform2",false],["compact","rocketPlatform2",true],
    ["midsize","rocketPlatform3",false],["van","rocketPlatform3",true],["pickup","rocketPlatform2",true]]) {
    const {errors}=construction({body,items:[part(key)]});
    assert.equal(errors.includes(PLATFORM),!ok,`${body}/${key}`);
    assert.equal(errors.includes("Turret capacity exceeded or no suitable turret is installed."),false,`${body}/${key}`);
  }
  // A subcompact takes no turret at all, and a compact only a one-space turret: the platform row is separate.
  assert.ok(construction({body:"subcompact",items:[part("turret1")]}).errors.includes("Turret capacity exceeded or no suitable turret is installed."));
});

test("a platform adds its price and weight and no interior space, and neither do its rockets",()=>{
  const bare=construction({body:"midsize",items:[]});
  const fitted=construction({body:"midsize",items:[part("rocketPlatform2")]});
  assert.deepEqual(fitted.errors,[]);
  assert.equal(fitted.cost-bare.cost,100);
  assert.equal(fitted.weight-bare.weight,100);
  assert.equal(fitted.usedSpaces,bare.usedSpaces);
  const armed=construction({body:"midsize",items:[part("rocketPlatform2"),onTop("rocket"),onTop("mediumRocket")]});
  assert.deepEqual(armed.errors,[]);
  assert.equal(armed.usedSpaces,bare.usedSpaces);
  assert.equal(armed.cost-fitted.cost,340);
  assert.equal(armed.weight-fitted.weight,150);
});

test("the rockets on a platform may not exceed its spaces",()=>{
  const two=[onTop("rocket"),onTop("mediumRocket")];
  assert.ok(construction({body:"midsize",items:[part("rocketPlatform1"),...two]}).errors.includes(PLATFORM));
  assert.deepEqual(construction({body:"midsize",items:[part("rocketPlatform2"),...two]}).errors,[]);
  assert.ok(construction({body:"midsize",items:[part("rocketPlatform2"),...two,onTop("miniRocket")]}).errors.includes(PLATFORM));
  // Six compact rockets fill two spaces exactly.
  assert.deepEqual(construction({body:"midsize",items:[part("rocketPlatform2"),...Array.from({length:6},()=>onTop("miniRocket"))]}).errors,[]);
});

test("only rockets that are fired once ride a platform",()=>{
  for(const key of ["rocket","lightRocket","mediumRocket","miniRocket"])assert.equal(platformRocket(part(key)),true,key);
  for(const key of ["gun","launcher","laser"]) {
    assert.equal(platformRocket(part(key)),false,key);
    assert.ok(construction({body:"van",items:[part("rocketPlatform3"),onTop(key)]}).errors.includes(ROCKETS),key);
  }
  const pods=Object.entries(PRESETS).filter(([,preset])=>preset.system.rocketPod===true);
  assert.ok(pods.length>0);
  for(const [key] of pods)assert.equal(platformRocket(part(key)),false,key);
  // A stowed weapon in cargo is not on the platform.
  const stowed=onTop("gun");stowed.system.location="cargo";
  assert.equal(construction({body:"van",items:[part("rocketPlatform3"),stowed]}).errors.includes(ROCKETS),false);
  // An ordinary turret is unaffected.
  assert.equal(construction({body:"van",items:[part("turret2"),onTop("gun")]}).errors.includes(ROCKETS),false);
});

test("a platform cannot be built as a concealed mount",()=>{
  const hidden=part("rocketPlatform1");hidden.system.popUp=true;
  assert.ok(construction({body:"midsize",items:[hidden]}).errors.includes("A rocket platform cannot be a pop-up turret."));
});

test("buying a platform checks the body and keeps its own design key",()=>{
  const design={body:"subcompact",chassis:"standard",suspension:"standard",plant:"small",tire:"standard",tires:4};
  assert.equal(partPurchaseQuote(part("rocketPlatform1"),{design}).base,75);
  assert.throws(()=>partPurchaseQuote(part("rocketPlatform2"),{design}),/Rocket platform capacity exceeds this body profile/);
  assert.equal(partPurchaseQuote(part("rocketPlatform3"),{design:{...design,body:"van",plant:"large"}}).base,150);
  assert.equal(partPurchaseQuote(part("universalRocketPlatform1"),{design}).base,1075);
  const hidden=part("rocketPlatform1");hidden.system.popUp=true;
  assert.throws(()=>partPurchaseQuote(hidden,{design}),/cannot be a pop-up turret/);
  const keys=["rocketPlatform1","universalRocketPlatform1","turret1","universalTurret1"].map(key=>accessoryDesignKey(part(key),design));
  assert.equal(new Set(keys).size,4);
});
