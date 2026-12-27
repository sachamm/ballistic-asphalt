// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PRESETS} from "../module/data/equipment.mjs";
import {equipmentInspector,LINK_KINDS,AIMING_KINDS} from "../module/rules/equipment.mjs";
import {declaredWeaponPorts,weaponDeclaration} from "../module/rules/weapon-declaration.mjs";
import {WEAPON_CONCEALMENT_NOTICE,seesDecoys,weaponConcealedFrom,concealEquipmentRows,concealWheelguardRows,concealArmoredHubRows,neutralizeDecoyName,weaponsConcealed} from "../module/sheets/weapon-concealment.mjs";

class BaseSheet {
  constructor(){this.rendered=false;this.isEditable=false;this.events=[];}
  _canRender(){this.events.push("base");return undefined;}
  async close(){this.rendered=false;this.events.push("closed");return this;}
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},utils:{getProperty:(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object)}};
const warnings=[];
globalThis.ui={notifications:{warn:message=>warnings.push(message)}};
// Foundry's LIMITED and OBSERVER viewers both fall short of OWNER.
const gm={id:"gm",isGM:true},owner={id:"owner",isGM:false},observer={id:"observer",isGM:false},limited={id:"limited",isGM:false};
globalThis.game={i18n:{localize:key=>key},user:observer};
const {BallisticActorSheet,BallisticItemSheet,closeConcealedRecords}=await import("../module/sheets/record-sheet.mjs");

const LEVELS={limited:1,observer:2};
const vehicle=(items=[])=>{
  const actor={documentName:"Actor",type:"vehicle",testUserPermission:(user,level)=>level==="OWNER"?Boolean(user?.isGM||user?.id==="owner"):Boolean(user?.isGM||user?.id==="owner"||LEVELS[user?.id]>=(level==="OBSERVER"?2:1))};
  actor.items=new Map(items.map(item=>[item.id,Object.assign(item,{documentName:"Item",parent:actor})]));
  actor.items[Symbol.iterator]=actor.items.values;
  actor.items.contents=items;
  return actor;
};
const record=(id,type,key,name,extra={})=>{const made={id,name,type,system:{...structuredClone(PRESETS[key].system),...extra},opened:0};made.sheet={render(){made.opened++;}};return made;};
const weapon=(id,key,name,extra)=>record(id,"weapon",key,name,extra);
const component=(id,key,name,extra)=>record(id,"component",key,name,extra);
// The sheet's own row shape, reduced to the fields concealment inspects.
// Link and aiming rows carry the weapon names the sheet would put in them.
const row=item=>{const explicitLink=LINK_KINDS.includes(item.system.kind),aimingAid=AIMING_KINDS.includes(item.system.kind);return {id:item.id,name:item.name,weapon:item.type==="weapon",weaponDisplayName:item.type==="weapon"?item.name:undefined,explicitLink,aimingAid,
  ...(explicitLink?{linkSummary:"Machine gun, Secret rocket",hasLinkControls:true,linkAimChoices:[{label:"Machine gun · front"}],linkChoices:[{label:"Machine gun"}],linkAimNotes:["Aiming Machine gun together is unavailable"],linkIssue:"Machine gun is missing",weaponLink:true}:{}),
  ...(aimingAid?{aimingWeapons:[{label:"Machine gun · front"}],aimingNeedsWeapon:true,aimingSummary:"Assigned: Ace, front"}:{})};};
const rowsFor=items=>items.map(row);
const visibleText=rows=>JSON.stringify(rows);

test("a fake port shares its declaration with a real one and never exposes the fitting",()=>{
  const fake=component("fake","fakeWeapon","Secret decoy",{portClass:"rocket",mount:"rear",quantity:2});
  const items=[fake,weapon("real","rocket","Real rocket",{mount:"rear"})],actor=vehicle(items);
  assert.deepEqual(weaponDeclaration(items),weaponDeclaration([weapon("three","rocket","Three",{mount:"rear",quantity:3})]));
  assert.deepEqual(weaponDeclaration(items,{revealDecoys:true}).map(port=>port.text),["3 × rocket, rear (2 fake)"]);
  assert.equal(weaponsConcealed([fake]),true);
  assert.deepEqual(concealEquipmentRows(rowsFor(items),items),[]);
  assert.equal(weaponConcealedFrom(fake,observer),true);
  assert.equal(weaponConcealedFrom(fake,owner),false);
  assert.equal(weaponConcealedFrom(fake,gm),false);
  const link=component("link","weaponLink","Link",{linkMembers:["fake"]});
  assert.equal(concealEquipmentRows(rowsFor([link,fake]),[link,fake])[0].linkSummary,"rocket, rear");
  const sheet=new BallisticActorSheet();sheet.document=actor;sheet._sceneTargetState=()=>({ready:false});
  assert.equal(sheet._declaredPorts()[0].text,"3 × rocket, rear");
});

test("only a visible owned counter at most one inch away identifies a fake port",async()=>{
  const {tokenPose}=await import("../module/services/gameplay.mjs");
  const token=(uuid,x,isOwner)=>({actor:{uuid,type:"vehicle"},isOwner,isVisible:true,document:{
    parent:{id:"arena",grid:{size:100,distance:15}},x,level:"road",elevation:0,
    toObject(){return {x:this.x,y:0,width:0.5,height:1,rotation:0,level:this.level,elevation:this.elevation};}
  }});
  const target=token("car",0,false),viewer=token("viewer",150,true),view={ready:true,sceneId:"arena",tokens:[target,viewer]};
  const seen=()=>seesDecoys(target.actor,view,tokenPose);
  assert.equal(seen(),true);
  const sheet=new BallisticActorSheet(),items=[component("fake","fakeWeapon","Decoy")];
  sheet.document=Object.assign(vehicle(items),{uuid:"car"});sheet._sceneTargetState=()=>view;
  const list={children:[],ownerDocument:{createElement:()=>({})},replaceChildren(...rows){this.children=rows;}};
  sheet.element={querySelector:()=>list};sheet._refreshDeclaredPorts();
  assert.equal(list.children[0].textContent,"small-bore projectile, front (1 fake)");
  viewer.document.x=151;assert.equal(seen(),false);
  sheet._refreshDeclaredPorts();
  assert.equal(list.children[0].textContent,"small-bore projectile, front");
  viewer.document.x=149;viewer.actor.type="driver";assert.equal(seen(),true);
  for(const [object,key,bad] of [[viewer,"isOwner",false],[target,"isVisible",false],[viewer,"isPreview",true],[target.document,"hidden",true],[target.document,"isSecret",true],[viewer.document,"level","bridge"],[viewer.document,"elevation",15],[view,"sceneId","other"],[view,"ready",false]]) {
    const previous=object[key];object[key]=bad;assert.equal(seen(),false,key);object[key]=previous;
  }
  assert.equal(seen(),true);
});

test("only the vehicle's owner or the GM sees its exact weapons",()=>{
  const actor=vehicle([weapon("gun","gun","Machine gun")]);
  assert.equal(equipmentInspector(actor,owner),true);
  assert.equal(equipmentInspector(actor,gm),true);
  assert.equal(equipmentInspector(actor,observer),false);
  assert.equal(equipmentInspector(actor,limited),false);
  for(const user of [observer,limited])assert.equal(weaponConcealedFrom(actor.items.get("gun"),user),true);
  for(const user of [owner,gm])assert.equal(weaponConcealedFrom(actor.items.get("gun"),user),false);
});

test("an owner's or GM's equipment rows are unchanged",()=>{
  const actor=vehicle([weapon("gun","gun","Machine gun"),component("link","weaponLink","Link")]);
  const rows=rowsFor(actor.items.contents);
  assert.equal(concealEquipmentRows(rows,actor.items.contents,{inspector:true}),rows);
  assert.equal(weaponsConcealed(actor.items.contents,{inspector:true}),false);
});

// Classic p. 55: other players are told only each weapon's port class and location.
test("an outside viewer sees no weapon row and no weapon name in other rows",()=>{
  const items=[weapon("gun","gun","Machine gun"),weapon("rocket","rocket","Secret rocket",{mount:"rear"}),weapon("packed","laser","Spare laser",{location:"cargo"}),
    component("link","weaponLink","Fire link",{linkMembers:["gun","rocket","packed","ext","gone"]}),component("computer","singleComputer","Targeting computer"),component("ext","extinguisher","Extinguisher")];
  const actor=vehicle(items);
  const rows=concealEquipmentRows(rowsFor(items),items);
  assert.deepEqual(rows.map(entry=>entry.id),["link","computer","ext"]);
  const shown=visibleText(rows);
  for(const secret of ["Machine gun","Secret rocket","Spare laser"])assert(!shown.includes(secret),secret);
  const link=rows.find(entry=>entry.id==="link");
  // Linked weapons appear as their declared ports; a packed weapon declares none and is left out.
  assert.equal(link.linkSummary,"small-bore projectile, front, rocket, rear, Extinguisher, Missing installed item");
  assert.deepEqual([link.hasLinkControls,link.linkAimChoices,link.linkChoices,link.linkAimNotes,link.linkIssue,link.weaponLink],[false,[],[],[],"",false]);
  const computer=rows.find(entry=>entry.id==="computer");
  assert.deepEqual([computer.aimingWeapons,computer.aimingNeedsWeapon,computer.aimingSummary],[[],false,"Assigned: Ace, front"]);
  // The extinguisher row is untouched.
  assert.deepEqual(rows.find(entry=>entry.id==="ext"),row(actor.items.get("ext")));
  assert.equal(weaponsConcealed(items),true);
  assert.equal(weaponsConcealed([component("ext","extinguisher","Extinguisher")]),false);
});

// Page 58: a lowered pop-up turret hides inside the vehicle, so the opponent may
// think it lightly armed. Hidden weapons must not show up indirectly either.
test("weapons with no declared port leave no trace for an outside viewer",()=>{
  const turret=component("popup","popup1","Pop-up turret",{turretRaised:false});
  const hidden=weapon("hidden","gun","Turret gun",{mount:"turret"}),packed=weapon("packed","laser","Spare laser",{location:"cargo"});
  const link=component("link","weaponLink","Fire link",{linkMembers:["hidden","packed"]});
  const items=[turret,hidden,packed,link];
  vehicle(items);
  // No concealment note: the vehicle looks the same as an unarmed one.
  assert.equal(weaponsConcealed(items),false);
  assert.equal(weaponsConcealed([component("ext","extinguisher","Extinguisher")]),false);
  const rows=concealEquipmentRows(rowsFor(items),items);
  assert.deepEqual(rows.map(entry=>entry.id),["popup","link"]);
  assert.equal(rows.find(entry=>entry.id==="link").linkSummary,"No declared linked items");
  for(const secret of ["Turret gun","Spare laser","Undeclared"])assert(!visibleText(rows).toLowerCase().includes(secret.toLowerCase()),secret);
  // Raising the turret declares its weapon, and the note appears.
  turret.system.turretRaised=true;
  assert.equal(weaponsConcealed(items),true);
  assert.equal(concealEquipmentRows(rowsFor(items),items).find(entry=>entry.id==="link").linkSummary,"small-bore projectile, turret");
});

test("concealment does not change the declared ports themselves",()=>{
  const items=[weapon("gun","gun","Machine gun"),weapon("pod","rocketPod","Pod"),component("ext","extinguisher","Extinguisher"),weapon("side","gun","Sidecar gun",{onSidecar:true,mount:"right"})];
  assert.deepEqual(declaredWeaponPorts(items).map(port=>port&&`${port.label}|${port.location}|${port.count}`),["Small-bore projectile|front|1","Rocket|front|1",null,"Small-bore projectile|sidecar right|1"]);
  assert.deepEqual(weaponDeclaration(items).map(entry=>entry.text),["small-bore projectile, front","small-bore projectile, sidecar right","rocket, front"]);
});

test("malformed items and rows are concealed without exposing or crashing",()=>{
  const broken={id:"broken",type:"weapon",name:"Hidden prototype",system:null};
  const odd={id:"odd",type:"weapon",name:"Odd gun",system:{kind:"projectile",mount:"roof"}};
  const link={id:"link",type:"component",name:"Link",system:{kind:"link",linkMembers:"broken"}};
  const items=[broken,odd,link,null,"junk"];
  assert.deepEqual(declaredWeaponPorts(items).map(port=>port&&port.location),[null,"unrecorded location",null,null,null]);
  const rows=concealEquipmentRows([{id:"broken",name:"Hidden prototype"},{id:"odd",name:"Odd gun"},{id:"link",name:"Link",explicitLink:true,linkSummary:"Hidden prototype"},null].filter(Boolean),items);
  assert.deepEqual(rows.map(entry=>entry.id),["link"]);
  assert.equal(rows[0].linkSummary,"No declared linked items");
  assert.deepEqual(concealEquipmentRows(undefined,undefined),[]);
  // Null rows, id-less items and a weapon row whose item is missing are dropped or ignored.
  const linkWithGap={id:"link",type:"component",name:"Link",system:{kind:"weaponLink",linkMembers:[undefined,"gone"]}};
  assert.deepEqual(concealEquipmentRows([null,{id:"ghost",weapon:true,name:"Ghost gun"},{id:"link",explicitLink:true}],[{type:"weapon",name:"No id"},linkWithGap,null]).map(entry=>[entry.id,entry.linkSummary]),
    [["link","Missing installed item, Missing installed item"]]);
  assert.equal(weaponsConcealed(undefined),false);
  assert.throws(()=>declaredWeaponPorts("items"),/installed items/);
});

test("an outside viewer cannot open a vehicle weapon's record",()=>{
  const actor=vehicle([weapon("gun","gun","Machine gun"),component("ext","extinguisher","Extinguisher")]);
  const sheet=new BallisticActorSheet();sheet.document=actor;
  const editItem=id=>BallisticActorSheet.DEFAULT_OPTIONS.actions.editItem.call(sheet,null,{dataset:{itemId:id}});
  for(const user of [observer,limited]) {
    warnings.length=0;game.user=user;
    editItem("gun");
    assert.equal(actor.items.get("gun").opened,0);
    assert.deepEqual(warnings,[WEAPON_CONCEALMENT_NOTICE]);
  }
  editItem("ext");
  assert.equal(actor.items.get("ext").opened,1);
  for(const user of [owner,gm]){game.user=user;editItem("gun");}
  assert.equal(actor.items.get("gun").opened,2);
  game.user=observer;
});

test("a vehicle weapon's own record does not render for an outside viewer, and closes when rights are lost",()=>{
  const actor=vehicle([weapon("gun","gun","Machine gun")]);
  const sheet=new BallisticItemSheet();sheet.document=actor.items.get("gun");
  warnings.length=0;game.user=observer;
  assert.equal(sheet._canRender({force:true}),false);
  assert.deepEqual(warnings,[WEAPON_CONCEALMENT_NOTICE]);
  assert.doesNotMatch(warnings[0],/machine|gun/i);
  sheet.rendered=true;sheet.events.length=0;
  assert.equal(sheet._canRender({}),false);
  assert.deepEqual(sheet.events,["closed"]);
  game.user=gm;sheet.events.length=0;
  assert.equal(sheet._canRender({force:true}),undefined);
  // A personal weapon carried by a driver is not a vehicle weapon.
  const person={documentName:"Actor",type:"driver",testUserPermission:()=>false};
  assert.equal(weaponConcealedFrom({...weapon("pistol","gun","Pistol"),documentName:"Item",parent:person},observer),false);
  const open=new BallisticItemSheet();open.document=actor.items.get("gun");open.rendered=true;
  assert.equal(closeConcealedRecords(owner,[open]),0);
  assert.equal(closeConcealedRecords(limited,[open]),1);
  game.user=observer;
});

test("the vehicle sheet routes its equipment rows through concealment and explains it",()=>{
  const source=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(source,/equipment: concealEquipmentRows\(document\.items\?\.contents\.map\(/);
  assert.match(source,/\}\) \?\? \[\],document\.items\?\.contents\?\?\[\],\{inspector\}\),/);
  assert.match(source,/automaticGroundProfiles:vehicle&&inspector\?/);
  assert.match(source,/linkCommandHelp:vehicle&&inspector\?linkCommandHelp\(/);
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{#if weaponsConcealed\}\}<p data-weapons-concealed>Only this vehicle's owner and the GM see its exact weapons\./);
});

// A deployment-only link keeps its mechanism list; a mixed link's is cleared with its weapons.
test("an outside viewer sees a deployment-only link's mechanisms, but not a mixed link's",()=>{
  const items=[weapon("gun","gun","Machine gun"),component("act","guardActuator","Shroud actuators"),component("act2","guardActuator","Rear actuators"),
    component("deploy","weaponLink","Deployment link",{linkMembers:["act2"]}),component("mixed","weaponLink","Mixed link",{linkMembers:["gun","act"]})];
  const rows=rowsFor(items).map(entry=>entry.id==="deploy"?{...entry,deploymentLink:true,mixedLink:false,deploymentMembers:[{label:"Rear actuators",state:"raised"}]}:entry.id==="mixed"?{...entry,mixedLink:true,deploymentMembers:[{label:"Shroud actuators",state:"raised"}]}:entry);
  const concealed=concealEquipmentRows(rows,items),deploy=concealed.find(entry=>entry.id==="deploy"),mixed=concealed.find(entry=>entry.id==="mixed");
  assert.deepEqual([deploy.deploymentLink,deploy.mixedLink,deploy.deploymentMembers],[true,false,[{label:"Rear actuators",state:"raised"}]]);
  assert.deepEqual([mixed.mixedLink,mixed.deploymentMembers],[false,[]]);
  assert(!visibleText(concealed).includes("Machine gun"));
});

test("all four real-vs-decoy pairs neutralize identically for non-inspectors and remain intact for inspectors",()=>{
  const realRam=component("r1","ramplate","Ram plate");
  const fakeRam=component("r2","decoyRamplate","Fake ram plate");
  const realTurret=component("t1","turret1","Turret");
  const fakeTurret=component("t2","fakeTurret","Fake turret");
  const realBlades=component("b1","bodyBlades","Body blades");
  const fakeBlades=component("b2","fakeBlades","Fake body blades");
  const realGuard=component("g1","wheelguard","Wheel guard",{guardCorner:"front-left",guardArmor:{value:5,max:5},guardMetal:{value:0,max:0},guardFake:false});
  const fakeGuard=component("g2","decoyWheelguard","Fake wheel guard",{guardCorner:"front-left",guardArmor:{value:1,max:1},guardMetal:{value:0,max:0},guardFake:true});
  const realHub={id:"h1",name:"Armored hub (front-left)",type:"component",system:{kind:"wheelHub",location:"equipment",guardCorner:"front-left",guardArmor:{value:4,max:4},guardMetal:{value:0,max:0},guardFake:false,durability:{value:1,max:1}}};
  const fakeHub={id:"h2",name:"Decoy hub (front-left)",type:"component",system:{kind:"wheelHub",location:"equipment",guardCorner:"front-left",guardArmor:{value:1,max:1},guardMetal:{value:0,max:0},guardFake:true,durability:{value:1,max:1}}};
  const pairs=[[realRam,fakeRam],[realTurret,fakeTurret],[realBlades,fakeBlades],[realGuard,fakeGuard],[realHub,fakeHub]];
  const all=pairs.flat();
  vehicle(all);

  for(const [real,decoy] of pairs) {
    assert.equal(weaponConcealedFrom(real,observer),true,real.id);
    assert.equal(weaponConcealedFrom(decoy,observer),true,decoy.id);
    assert.equal(weaponConcealedFrom(real,owner),false,real.id);
    assert.equal(weaponConcealedFrom(decoy,gm),false,decoy.id);
    assert.equal(neutralizeDecoyName(real),neutralizeDecoyName(decoy));
    assert.equal(neutralizeDecoyName(decoy,{inspector:true}),decoy.name);
    const [realRow]=concealEquipmentRows([row(real)],[real]);
    const [decoyRow]=concealEquipmentRows([row(decoy)],[decoy]);
    assert.deepEqual({...realRow,id:"same"},{...decoyRow,id:"same"});
    assert.equal(realRow.concealed,true);
    assert.doesNotMatch(JSON.stringify(decoyRow),/fake|decoy/i);
  }

  // Wheelguard panel rows neutralize `decoy: true`, `"decoy, whole"`, and real armor totals.
  const panelRows=[
    {id:"g1",name:"Wheel guard",decoy:false,corner:"front-left",plastic:5,metal:0,remaining:"5 armor + 0 metal remaining",positions:[]},
    {id:"g2",name:"Fake wheel guard",decoy:true,corner:"front-left",plastic:1,metal:0,remaining:"decoy, whole",positions:[]}
  ];
  assert.equal(concealWheelguardRows(panelRows,[realGuard,fakeGuard],{inspector:true}),panelRows);
  const publicGuards=concealWheelguardRows(panelRows,[realGuard,fakeGuard]);
  assert.deepEqual({...publicGuards[0],id:"same"},{...publicGuards[1],id:"same"});
  assert.equal(publicGuards[1].decoy,false);
  assert.equal(publicGuards[1].remaining,"whole");
  assert.doesNotMatch(publicGuards.map(entry=>`${entry.name} ${entry.remaining}`).join(" "),/fake|decoy/i);

  // Armored hub panel rows neutralize real vs decoy hubs identically.
  const hubPanel=[
    {corner:"front-left",decoy:false,fitted:4,left:4,max:10,metal:true},
    {corner:"front-left",decoy:true,fitted:1,left:1,max:10}
  ];
  assert.equal(concealArmoredHubRows(hubPanel,{inspector:true}),hubPanel);
  const publicHubs=concealArmoredHubRows(hubPanel);
  assert.deepEqual(publicHubs[0],publicHubs[1]);
  assert.equal(publicHubs[1].decoy,false);
});
