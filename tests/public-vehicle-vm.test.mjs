// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {DECLARATION_CLASSES,PORT_CLASSES} from "../module/rules/weapon-declaration.mjs";
import {buildPublicVehicleVM,computeSeesDecoys} from "../module/sheets/view-models/public-vehicle-vm.mjs";

const item=(id,key,name,extra={})=>{
  const p=structuredClone(PRESETS[key]);
  return {id,name:name??p.name,type:p.type,system:{...p.system,...extra}};
};

test("all 4 real-vs-decoy pairs emit bit-for-bit identical Public Exterior VMs",()=>{
  const vehicle={name:"Sedan Alpha",system:{speed:40,destroyed:false,design:{body:"midsize"}}};
  const realItems=[
    item("r1","ramplate","Heavy steel ram",{mount:"front"}),
    item("t1","turret2","Main roof turret",{mount:"turret"}),
    item("b1","bodyBlades","Razor blades"),
    item("g1","wheelguard","Front left guard",{guardCorner:"front-left",guardRaised:true}),
    {id:"h1",name:"Armored hub",type:"component",system:{kind:"wheelHub",guardCorner:"rear-right",guardFake:false,durability:{value:5,max:5}}},
    item("w1","gun","Secret auto cannon",{mount:"front"})
  ];
  const decoyItems=[
    item("r2","decoyRamplate","Fake front shell",{mount:"front"}),
    item("t2","fakeTurret","Hollow turret shell",{mount:"turret"}),
    item("b2","fakeBlades","Fake body blades"),
    item("g2","decoyWheelguard","Fake wheel guard",{guardCorner:"front-left",guardRaised:true,guardFake:true}),
    {id:"h2",name:"Decoy hub",type:"component",system:{kind:"wheelHub",guardCorner:"rear-right",guardFake:true,durability:{value:1,max:1}}},
    item("w2","fakeWeapon","Cardboard tube",{portClass:"smallBore",mount:"front"})
  ];

  const vmReal=buildPublicVehicleVM({vehicle,items:realItems,seesDecoysOverride:false});
  const vmDecoy=buildPublicVehicleVM({vehicle,items:decoyItems,seesDecoysOverride:false});
  assert.deepEqual(vmReal,vmDecoy);

  const serialized=JSON.stringify(vmDecoy);
  for(const leak of ["Fake","fake","decoy","guardFake","Cardboard","Secret","Hollow"]) {
    assert(!serialized.includes(leak),`Public VM leaked "${leak}"`);
  }
});

test("seesDecoys is strictly <= 1 inch 3D gap and reveals fake weapon ports ONLY",()=>{
  const targetToken={
    actorUuid:"Actor.target",actorType:"vehicle",sceneId:"s1",level:"ground",elevation:0,
    isVisible:true,isPreview:false,hidden:false,isSecret:false,
    pose:{pose:{x:0,y:0,rotation:0},length:1,width:0.5}
  };
  const observerAt=(x,elevation=0,extra={})=>({
    actorUuid:"Actor.obs",actorType:"vehicle",sceneId:"s1",level:"ground",elevation,
    isOwner:true,isVisible:true,isPreview:false,hidden:false,isSecret:false,
    pose:{pose:{x,y:0,rotation:0},length:1,width:0.5},
    ...extra
  });

  // Width 0.5 each -> center distance 1.5 => edge-to-edge gap 1.0" (within <= 1").
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.5,0)],sceneContext:{ready:true,sceneId:"s1"}}),true);
  // Center distance 1.55 => edge-to-edge gap 1.05" (outside 1").
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.55,0)],sceneContext:{ready:true,sceneId:"s1"}}),false);
  // Elevation 15 ft = 1" vertical; combined with 0.5" horizontal gap => hypot(0.5, 1) > 1".
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.0,15)],sceneContext:{ready:true,sceneId:"s1"}}),false);
  // Different level, missing/mismatched sceneId, non-owner, or secret => false.
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.0,0,{level:"roof"})],sceneContext:{ready:true,sceneId:"s1"}}),false);
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.0,0,{sceneId:undefined})],sceneContext:{ready:true,sceneId:"s1"}}),false);
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.0,0,{sceneId:"s2"})],sceneContext:{ready:true,sceneId:"s1"}}),false);
  assert.equal(computeSeesDecoys({targetToken:{...targetToken,sceneId:undefined},observerTokens:[observerAt(1.0,0)],sceneContext:{ready:true,sceneId:"s1"}}),false);
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.0,0,{isOwner:false})],sceneContext:{ready:true,sceneId:"s1"}}),false);
  assert.equal(computeSeesDecoys({targetToken,observerTokens:[observerAt(1.0,0,{isSecret:true})],sceneContext:{ready:true,sceneId:"s1"}}),false);

  // Inside 1": fake weapon port shows decoyObserved: true, while fake ramplate/turret/blades/wheelguard stay neutral!
  const decoyItems=[
    item("r2","decoyRamplate","Fake front shell",{mount:"front"}),
    item("t2","fakeTurret","Hollow turret",{mount:"turret"}),
    item("b2","fakeBlades","Fake body blades"),
    item("g2","decoyWheelguard","Fake wheel guard",{guardCorner:"front-left",guardFake:true}),
    item("w2","fakeWeapon","Fake barrel",{portClass:"rocket",mount:"front"})
  ];
  const closeVm=buildPublicVehicleVM({
    vehicle:{name:"Bait",system:{design:{body:"midsize"}}},
    items:decoyItems,
    targetToken,
    observerTokens:[observerAt(1.2,0)],
    sceneContext:{ready:true,sceneId:"s1"}
  });
  assert.equal(closeVm.seesDecoys,true);
  assert.equal(closeVm.ports[0].decoyObserved,true);
  assert(!JSON.stringify(closeVm.fittings).toLowerCase().includes("fake"));
  assert(!JSON.stringify(closeVm.fittings).toLowerCase().includes("decoy"));
});

test("8 PORT_CLASSES plus 9th Unclassified weapon spaced (i+1)/(N+1) and knownWeapons receives state",()=>{
  const vehicle={name:"Gunboat",system:{design:{body:"midsize"}}};
  const items=[
    item("w1","gun","Front MG",{mount:"front",lastFired:"enc7:1"}),
    item("w2","laser","Front Laser",{mount:"front"}),
    {id:"w3",name:"Custom Torpedo",type:"weapon",system:{kind:"torpedo",mount:"front"}}
  ];
  const vm=buildPublicVehicleVM({vehicle,items,state:{active:true,id:"enc7",turn:1,phase:1},seesDecoysOverride:false});
  assert.deepEqual(vm.portClasses,[...PORT_CLASSES,"unclassified"]);
  assert.equal(vm.ports.length,3);
  assert.deepEqual(vm.ports.map(p=>p.positionFraction),[1/4,2/4,3/4]);
  assert.equal(vm.ports[2].category,"unclassified");
  assert.equal(vm.ports[2].label,DECLARATION_CLASSES.unclassified);
  assert.equal(vm.knownWeapons.length,1);
  assert.equal(vm.knownWeapons[0].name,"Front MG");
  assert.equal(vm.knownWeapons[0].mount,"front");
  assert.equal(vm.knownWeapons[0].sidecar,false);

  // Lowered pop-up turret and cargo items leave zero trace.
  const hiddenVm=buildPublicVehicleVM({
    vehicle,
    items:[
      item("pop","popup1","Pop-up",{turretRaised:false}),
      item("tw","gun","Hidden gun",{mount:"turret"}),
      item("cg","laser","Cargo laser",{location:"cargo"})
    ],
    seesDecoysOverride:false
  });
  assert.equal(hiddenVm.ports.length,0);
  assert.equal(hiddenVm.fittings.length,0);

  // hasBedBox aligns with open-bed trucks and flatbed trailers only.
  assert.equal(buildPublicVehicleVM({vehicle:{name:"Car",system:{design:{body:"midsize",bedBox:true}}},seesDecoysOverride:false}).hasBedBox,false);
  assert.equal(buildPublicVehicleVM({vehicle:{name:"Box",system:{design:{body:"cabOverEngine",bed:"box",bedBox:true}}},seesDecoysOverride:false}).hasBedBox,false);
  assert.equal(buildPublicVehicleVM({vehicle:{name:"Open",system:{design:{body:"cabOverEngine",bed:"open",bedBox:true}}},seesDecoysOverride:false}).hasBedBox,true);
  assert.equal(buildPublicVehicleVM({vehicle:{name:"Flat",system:{design:{body:"semiFlatbed",bedBox:true}}},seesDecoysOverride:false}).hasBedBox,true);
});
