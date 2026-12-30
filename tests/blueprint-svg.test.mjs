// SPDX-License-Identifier: GPL-3.0-only
// The Vehicle Blueprint's pictures (UI/UX Workbench spec §5.2, §5.3, §7.3, #979): every body, what collapses, and a Public
// Exterior that draws an imitation exactly as it draws the real thing.
import {test} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {firingArcPlan} from "../module/sheets/firing-arc-overlay.mjs";
import {counterDimensions} from "../module/rules/vehicles.mjs";
import {arcInsetSvg,armorState,blueprintLayout,publicExteriorSvg,wireframeFittings,wireframeSvg} from "../module/sheets/blueprint-svg.mjs";
import {buildPublicVehicleVM} from "../module/sheets/view-models/public-vehicle-vm.mjs";
import {buildVehicleSchematicVM} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {staticSvgAndColorIssues} from "../scripts/content-rules.mjs";

const NAMES=Object.keys(BODIES),count=(text,pattern)=>[...text.matchAll(pattern)].length;
const drawn=(design,items=[],{selected="",system={}}={})=>{const vehicle={system:{design,...system}},vm=buildVehicleSchematicVM({vehicle,items}),fittings=wireframeFittings({vehicle,items});return {vm,fittings,svg:wireframeSvg(vm,{fittings,selected})};};
const outside=(design,items=[],{near=false,system={}}={})=>publicExteriorSvg(buildPublicVehicleVM({vehicle:{name:"V",system:{design,...system}},items,state:{},seesDecoysOverride:near}));
const facesOf=svg=>[...svg.matchAll(/data-facing="([^"]+)"/g)].map(match=>match[1]);
const tires=svg=>count(svg,/class="ba-wireframe__tire"/g);
const component=(id,kind,system={})=>({id,name:id,type:"component",system:{kind,location:"equipment",mount:"front",spaces:0,durability:{value:1,max:1},...system}});
function assertStrict(svg,name) {
  assert.match(svg,/^<svg class="[^"]+" viewBox="[-\d. ]+" aria-hidden="true" focusable="false">/,name);
  assert.doesNotMatch(svg,/NaN|undefined|Infinity|null/,name);
  assert.doesNotMatch(svg,/style=|<script|\son\w+=|<use|data:|currentColor|#[0-9a-f]{3,8}\b|\s(?:fill|stroke)=/i,name);
  for(const [,classes] of svg.matchAll(/\sclass="([^"]+)"/g))assert.match(classes,/^(?:ba-blueprint__svg|ba-arc-inset|ba-wireframe__[\w-]+|ba-arc__[\w-]+)$/,name);
  assert.deepEqual([...staticSvgAndColorIssues("drawing.svg",`<!-- SPDX-License-Identifier: GPL-3.0-only -->\n${svg}`)],[],name);
}

test("all 67 bodies in 11 families draw every facing once, every wheel and nothing else, in both pictures",()=>{
  assert.equal(NAMES.length,67);
  const families=new Set();
  for(const body of NAMES)for(const bed of ["cabOverEngine","cabLongHood"].includes(body)?["","open","box","tipper"]:[""]) {
    const design={body,bed,crew:1},{vm,svg}=drawn(design),open=outside(design);
    families.add(vm.family);
    assertStrict(svg,body);assertStrict(open,body);
    assert.deepEqual(facesOf(svg).sort(),vm.facings.map(row=>row.facing).sort(),`${body} ${bed}`);
    assert.equal(tires(svg),vm.wheelCount,body);assert.equal(tires(open),vm.wheelCount,`${body}, outside`);
    assert.equal(count(svg,/class="ba-wireframe__skirt"/g),vm.hoverSkirts.length,body);
    // Inside its own frame, so nothing is cut off.
    const [,x,y,w,h]=svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).map(Number);
    for(const [,left,top,width,height] of svg.matchAll(/<rect [^>]*x="(\S+)" y="(\S+)" width="(\S+)" height="(\S+)"/g))
      assert.ok(+left>=x&&+top>=y&&+left+ +width<=x+w&&+top+ +height<=y+h,`${body}: a shape leaves the picture`);
  }
  assert.deepEqual([...families].sort(),["bigRig","boat","bus","car","carTrailer","cycle","helicopter","hovercraft","racing","trike","truck"]);
});

test("facings a body does not have collapse, and wheels are counted exactly",()=>{
  const faces=design=>facesOf(drawn(design).svg).sort();
  assert.deepEqual(faces({body:"cycleHeavy"}),["front","rear"]);
  assert.equal(faces({body:"cabOverEngine",bed:""}).length,6);
  assert.deepEqual(faces({body:"cabOverEngine",bed:"open"}).filter(face=>!["front","left","right","top","underbody","cabBack"].includes(face)),["underbodyBack"]);
  assert.ok(!faces({body:"cabOverEngine",bed:"tipper"}).includes("topBack"));assert.equal(faces({body:"cabOverEngine",bed:"box"}).length,12);
  assert.equal(faces({body:"minibus"}).length,6);assert.equal(faces({body:"bus30"}).length,10);assert.equal(faces({body:"bus40"}).length,10);
  for(const body of ["minibus","bus30","bus40","cabOverEngine","cabLongHood"])assert.equal(tires(drawn({body,bed:"box"}).svg),10,body);
  assert.equal(tires(drawn({body:"van",wheels:6}).svg),6);assert.equal(tires(outside({body:"van",wheels:6})),6);
  assert.equal(faces({body:"semiFlatbed"}).length,2);assert.equal(faces({body:"semiDualFlatbed"}).length,4);assert.equal(faces({body:"semiDumper"}).length,8);
  assert.deepEqual(faces({body:"yacht",boatTop:"full"}).length,12);
  assert.ok(blueprintLayout({body:"bus40",facings:["front","rear","leftBack"]}).sections.length===2);
});

test("a sidecar and an armored box are drawn apart, each with six facings; a jettisoned sidecar is dashed",()=>{
  const cycle={body:"cycleHeavy",sidecar:"heavySidecar",sidecarSide:"left"},on=drawn(cycle).svg,off=drawn(cycle,[],{system:{sidecar:{attached:false}}}).svg;
  assert.equal(facesOf(on).length,8);assert.match(on,/data-board="sidecar"><rect class="ba-wireframe__hull"/);assert.match(off,/data-board="sidecar"><rect class="ba-wireframe__detached"/);
  assert.match(on,/viewBox="-140 /,"the left side makes room on the left");
  assert.match(on,/data-part="exposed"/);
  const truck=drawn({body:"cabOverEngine",bed:"open",bedBox:true}).svg;assert.match(truck,/data-board="bedBox"/);assert.equal(facesOf(truck).length,7+6);
  assert.match(outside({body:"cycleHeavy",sidecar:"heavySidecar"}),/data-board="sidecar"/);assert.doesNotMatch(outside({body:"cycleHeavy",sidecar:"heavySidecar"},[],{system:{sidecar:{attached:false}}}),/data-board/);
});

test("armor shows its state by its line, metal as a second one, and an empty facing is hatched",()=>{
  assert.deepEqual([[10,10],[5,10],[2,10],[0,10],[0,0]].map(([plastic,plasticMax])=>armorState({plastic,plasticMax})),["ok","warn","danger","zero","zero"]);
  assert.equal(armorState({metal:4,metalMax:4}),"ok");
  const {svg}=drawn({body:"midsize"},[],{selected:"front",system:{armor:{front:{value:10,max:10,metal:2,metalMax:4},rear:{value:0,max:10}}}});
  assert.equal(count(svg,/ba-wireframe__armor--metal/g),1);assert.match(svg,/>10\/10 M2\/4</);assert.match(svg,/data-facing="rear"><path class="ba-wireframe__armor--zero"[^>]*\/><path class="ba-wireframe__hatch"/);
  assert.equal(count(svg,/ba-wireframe__selection/g),1);
});

test("the owner's picture shows what each family carries",()=>{
  const parts=(design,items,system)=>drawn(design,items,{system}).fittings.map(part=>part.kind);
  assert.deepEqual(parts({body:"midsize",hitch:"light",windShell:false},[component("t","turret",{mount:"turret"}),component("p","weaponPod",{mount:"left"}),component("c","carTopCarrier")]),["turret","pod","carrier","hitch"]);
  assert.ok(parts({body:"dragster",enginePosition:"front"}).includes("engine"));
  assert.ok(parts({body:"heliStandard",cacr:true}).includes("coaxialRotor"));assert.ok(parts({body:"heliStandard"}).includes("tailRotor"));
  const wheels=gearState=>drawn({body:"heliStandard",retractableLandingGear:true},[],{system:{turnState:{heli:{gearState}}}}).fittings.find(part=>part.kind==="gear").type;
  assert.equal(wheels("extended"),"wheels");assert.equal(wheels("retracted"),"wheelsRetracted");
  const bus=drawn({body:"bus40",higherTurret:"turretBack"},[component("a","turret",{mount:"turret"}),component("b","turret",{mount:"turretBack"})]);
  assert.equal(count(bus.svg,/ba-wireframe__turret/g),2);assert.match(bus.svg,/>H</);assert.doesNotMatch(drawn({body:"bus40"},[component("a","turret",{mount:"turret"})]).svg,/>H</);
  for(const kind of ["turret","fakeTurret"])assert.equal(wireframeFittings({vehicle:{system:{design:{body:"midsize"}}},items:[component("x",kind,{mount:"turret",location:"cargo"})]}).length,0,"packed as cargo, it is not on the outside");
});

const PAIRS=[["ramplate","decoyRamplate"],["turret","fakeTurret",{mount:"turret"}],["bodyBlades","fakeBlades"],["wheelguard","wheelguard",{guardCorner:"front-left"},{guardFake:true}],["wheelHub","wheelHub",{guardCorner:"rear-right"},{guardFake:true}]];
test("outside, a fake fitting is the same drawing as a real one at any distance",()=>{
  for(const [real,fake,system={},extra={}] of PAIRS)for(const near of [false,true]) {
    const a=outside({body:"midsize"},[component("a",real,system)],{near}),b=outside({body:"midsize"},[component("b",fake,{...system,...extra})],{near});
    assert.equal(a,b,`${real}, ${near?"near":"far"}`);assert.match(a,/data-part=/,real);assert.doesNotMatch(b,/decoy/i);
  }
});

test("ports are spaced evenly, all nine classes have a sign, and only a fake port is ever ringed, only within an inch",()=>{
  const gun=(id,kind,mount="front")=>({id,name:id,type:"weapon",system:{kind,...(kind==="rocket"?{kind:"projectile",repairClass:"rocket"}:{}),mount,location:"equipment",durability:{value:3,max:3}}});
  const classes=["smallBore","largeBore","rocket","laser","flamethrower","droppedSolid","droppedLiquid","droppedGas"],kinds=["grenadeLauncher","rocket","laser","flame","mine","oil","smoke","anything"];
  const vm=buildPublicVehicleVM({vehicle:{system:{design:{body:"van"}}},items:kinds.map((kind,index)=>gun(`g${index}`,kind)),state:{},seesDecoysOverride:false}),svg=publicExteriorSvg(vm);
  assert.deepEqual(vm.ports.map(port=>port.positionFraction),vm.ports.map((port,index,all)=>(index+1)/(all.length+1)));
  const at=[...svg.matchAll(/data-port-class="\w+" transform="translate\((\S+) /g)].map(match=>+match[1]),gaps=at.slice(1).map((x,index)=>x-at[index]);
  assert.equal(at.length,8);assert.ok(Math.max(...gaps)-Math.min(...gaps)<=0.21,"even steps, to a tenth");
  const signs=new Set([...classes,"unclassified"].map(category=>publicExteriorSvg({...vm,ports:[{category,mount:"front",sidecar:false,positionFraction:0.5}]}).match(/data-port-class="\w+"[^>]*><path d="([^"]+)"/)[1]));assert.equal(signs.size,9);
  const real=gun("real","rocket"),fake=component("fake","fakeWeapon",{portClass:"rocket"}),design={body:"midsize"};
  assert.equal(outside(design,[real]),outside(design,[fake]));
  const near=outside(design,[real,fake],{near:true});assert.equal(count(near,/ba-wireframe__decoy/g),1);assert.equal(near.replace(/<circle class="ba-wireframe__decoy"[^>]*>/,""),outside(design,[real,fake]),"the ring is the only difference");
  // Every place a port can be declared has a spot, on every body.
  for(const body of NAMES)for(const mount of ["front","rear","left","right","top","underbody","leftBack","turret","turretBack","frontLeft","rearRight","unrecorded"])assertStrict(publicExteriorSvg({...buildPublicVehicleVM({vehicle:{system:{design:{body}}},items:[],state:{},seesDecoysOverride:false}),ports:[{category:"rocket",mount,sidecar:false,positionFraction:0.5}]}),`${body} ${mount}`);
});

test("the arc inset draws the planned arc, and a turret's blind end as a dashed outline",()=>{
  const user={isGM:true},actor={type:"vehicle",system:{design:{body:"midsize"},speed:0},items:{contents:[]},testUserPermission:()=>true},counter={sceneId:"inset",scale:1,pose:{x:0,y:0,rotation:0},...counterDimensions("midsize")};
  const weapon=mount=>({type:"weapon",name:"Gun",parent:actor,system:{kind:"machineGun",mount,location:"equipment"}});
  for(const mount of ["front","left","turret"]) {
    const plan=firingArcPlan({actor,weapon:weapon(mount),user,counter});assert.equal(plan.ready,true,plan.text);
    const svg=arcInsetSvg(plan.overlay);assertStrict(svg,mount);assert.match(svg,/viewBox="0 0 120 120"/);assert.match(svg,/ba-arc__wedge--active/);
    for(const [,x,y] of svg.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g))assert.ok(+x>=0&&+x<=120&&+y>=0&&+y<=120,mount);
  }
  assert.match(arcInsetSvg({arcs:[[0,0,1,1,1,0]],blocked:[[0,0,-1,-1,-1,0]],zone:null,length:1,width:.5}),/ba-arc__wedge--blocked/);
  assert.equal(arcInsetSvg(null),"");
});
