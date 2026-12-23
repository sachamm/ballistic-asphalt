// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {linkDesignReport,isMixedLink,linkAncestors,brokenAncestorLinks,defaultLinkAim,linkActivatesAsSaved} from "../module/rules/link-validation.mjs";
import {MIXED_DEPLOY_MESSAGE,planLinkedDeployment} from "../module/rules/linked-deployments.mjs";
import {deploymentLinkContext} from "../module/sheets/deployment-links.mjs";
import {itemActionLabels} from "../module/sheets/item-labels.mjs";
import {driver,vehicle,token,gun as addGun,command,saved,resetGameplay} from "./support/gameplay-fixture.mjs";

// Expectations come from Classic pp. 33, 54, 57 and 58 as recorded in
// docs/rules-sources.md ("Design-time link validation").
const gun=(id,mount="front",extra={})=>({id,name:id,type:"weapon",system:{kind:"projectile",location:"equipment",mount,damage:"1d6",toHit:7,...extra}});
const rocket=(id,mount="front")=>gun(id,mount,{damage:"2d6"});
const link=(id,members,smart=false,extra={})=>({id,name:id,type:"component",system:{kind:smart?"smartLink":"weaponLink",location:"equipment",quantity:1,linkMembers:members,linkAimedWeapon:"",durability:{value:1},...extra}});
const turret=id=>({id,name:id,type:"component",system:{kind:"turret",popUp:true,turretRaised:true,turretOperation:{},location:"equipment",quantity:1,durability:{value:1}}});

test("identical weapons in one location form a usable ordinary link with one aimed choice",()=>{
  const report=linkDesignReport([gun("a"),gun("b"),link("pair",["a","b"])],"pair");
  assert.equal(report.mode,"weapons");assert.equal(report.usable,true);assert.equal(report.issue,"");
  assert.deepEqual(report.aimOptions,[{weaponId:"a",typeWeaponIds:["a","b"],valid:true,issue:"",trikeFront:false}]);
});

test("identical weapons in different locations need a smart link before an encounter",()=>{
  const ordinary=linkDesignReport([gun("a"),gun("b","rear"),link("pair",["a","b"])],"pair");
  assert.equal(ordinary.usable,false);assert.match(ordinary.issue,/smart link/);
  const smart=linkDesignReport([gun("a"),gun("b","turret"),link("pair",["a","b"],true)],"pair");
  assert.equal(smart.usable,true);
});

test("each distinct aimed type is checked separately, so one bad choice leaves the others usable",()=>{
  const items=[gun("a"),gun("b","rear"),rocket("r"),link("root",["a","b","r"])];
  const report=linkDesignReport(items,"root");
  assert.equal(report.usable,true);
  assert.deepEqual(report.aimOptions.map(option=>[option.weaponId,option.valid]),[["a",false],["r",true]]);
  assert.match(report.aimOptions[0].issue,/smart link/);
});

test("unlike weapons in different locations stay usable because only one type is aimed",()=>{
  const report=linkDesignReport([gun("a"),rocket("r","rear"),link("root",["a","r"])],"root");
  assert.equal(report.usable,true);assert(report.aimOptions.every(option=>option.valid));
});

test("trike side and front weapons report the common-front-arc condition",()=>{
  const items=[gun("l","left"),gun("r","right"),link("pair",["l","r"])];
  assert.equal(linkDesignReport(items,"pair").usable,false);
  const trike=linkDesignReport(items,"pair",{trike:true});
  assert.equal(trike.usable,true);assert.equal(trike.aimOptions[0].trikeFront,true);
});

test("all-dropped links have no aimed choice and remain usable across locations",()=>{
  const report=linkDesignReport([gun("m","rear",{kind:"mine"}),gun("s","left",{kind:"smoke"}),link("drop",["m","s"])],"drop");
  assert.equal(report.usable,true);assert.deepEqual(report.aimOptions,[{weaponId:"",typeWeaponIds:[],valid:true,issue:"",trikeFront:false}]);
});

test("a stale saved aimed weapon does not make an otherwise valid link unusable",()=>{
  assert.equal(linkDesignReport([gun("a"),gun("b"),link("pair",["a","b"],false,{linkAimedWeapon:"gone"})],"pair").usable,true);
});

test("a graph that mixes weapons with mechanisms is a usable mixed link, its weapons aimed as an ordinary link (p. 57)",()=>{
  const items=[gun("a"),turret("t"),link("pair",["a","t"])],before=structuredClone(items);
  const report=linkDesignReport(items,"pair");
  assert.equal(report.mode,"mixed");assert.equal(report.usable,true);assert.equal(report.issue,"");
  assert.deepEqual(report.aimOptions,[{weaponId:"a",typeWeaponIds:["a"],valid:true,issue:"",trikeFront:false}]);
  assert.deepEqual(report.weaponIds,["a"]);assert.deepEqual(report.mechanismIds,["t"]);
  assert.equal(defaultLinkAim(items,"pair"),"a");assert.deepEqual(linkActivatesAsSaved(items,"pair"),{ok:true,issue:""});
  // Its weapons keep the ordinary location rule: different locations still need a smart link.
  const apart=linkDesignReport([gun("a"),gun("b","rear"),turret("t"),link("trio",["a","b","t"])],"trio");
  assert.equal(apart.usable,false);assert.match(apart.issue,/smart link/);
  // A smart link may hold mechanisms too (Sacha, 2026-12-23), and its weapons
  // keep the smart-link rule: they can bridge locations.
  const smart=linkDesignReport([gun("a"),gun("b","rear"),turret("t"),link("smart",["a","b","t"],true)],"smart");
  assert.equal(smart.mode,"mixed");assert.equal(smart.usable,true);assert.equal(smart.issue,"");assert.deepEqual(smart.mechanismIds,["t"]);
  // So may a smart sublink, inside an ordinary link whose group shares a location.
  const nested=linkDesignReport([gun("a"),gun("b"),turret("t"),link("smart",["b","t"],true),link("root",["a","smart"])],"root");
  assert.equal(nested.mode,"mixed");assert.equal(nested.usable,true);assert.deepEqual(nested.mechanismIds,["t"]);
  // Grouped quantities stay refused, as for ordinary links.
  assert.match(linkDesignReport([gun("a"),turret("t"),link("smart",["a","t"],true,{quantity:2})],"smart").issue,/one piece/);
  const beside=linkDesignReport([gun("a"),gun("b","rear"),turret("t"),link("smart",["a","b"],true),link("root",["smart","t"])],"root");
  assert.equal(beside.mode,"mixed");assert.equal(beside.usable,true);assert.equal(beside.issue,"");assert.deepEqual(beside.mechanismIds,["t"]);
  // Its mechanisms move only when it is fired.
  assert.throws(()=>planLinkedDeployment(items,"pair",{design:{body:"midsize",wheels:4},encounterId:"e",stamp:0,raised:false}),{message:MIXED_DEPLOY_MESSAGE});
  assert.equal(planLinkedDeployment(items,"pair",{design:{body:"midsize",wheels:4},encounterId:"e",stamp:0,raised:false,withWeapons:true}).updates.length,1);
  assert.deepEqual(items,before);
  assert.equal(isMixedLink(items,"pair"),true);
  // A nested weapon link joined with a mechanism is mixed as well.
  assert.equal(isMixedLink([gun("a"),gun("b"),turret("t"),link("guns",["a","b"]),link("root",["guns","t"])],"root"),true);
});

test("malformed, weapon-only and mechanism-only graphs are not called mixed",()=>{
  assert.equal(isMixedLink([gun("a"),link("pair",["a","missing"])],"pair"),false);
  assert.equal(isMixedLink([gun("a"),gun("b"),link("pair",["a","b"])],"pair"),false);
  assert.equal(isMixedLink([turret("t"),turret("u"),link("pair",["t","u"])],"pair"),false);
  assert.equal(linkDesignReport([turret("t"),turret("u"),link("pair",["t","u"])],"pair").mode,"deployment");
  const missing=linkDesignReport([gun("a"),link("pair",["a","missing"])],"pair");
  assert.equal(missing.mode,"invalid");assert.match(missing.issue,/missing/);
});

test("ancestors are found through nested memberships without looping on saved cycles",()=>{
  const items=[gun("a"),gun("b"),link("child",["a","b"]),link("parent",["child","a"]),link("top",["parent","b"]),link("other",["a","b"])];
  assert.deepEqual(linkAncestors(items,"child").sort(),["parent","top"]);
  assert.deepEqual(linkAncestors([link("x",["y","a"]),link("y",["x","b"])],"x"),["y"]);
});

test("reconfiguring a child reports each containing link it would newly break",()=>{
  const before=[gun("a"),gun("b"),gun("c"),gun("d","rear"),gun("e","rear"),turret("t"),link("child",["a","b"]),link("parent",["child","c"])];
  const moved=before.map(item=>item.id==="child"?link("child",["d","e"]):item);
  assert.equal(linkDesignReport(moved,"child").usable,true);
  assert.deepEqual(brokenAncestorLinks(before,moved,"child").map(entry=>entry.id),["parent"]);
  assert.match(brokenAncestorLinks(before,moved,"child")[0].issue,/smart link/);
  // A child that now also starts a mechanism leaves its parent usable; one
  // whose weapon moved still breaks it.
  const mixed=before.map(item=>item.id==="child"?link("child",["a","t"]):item);
  assert.deepEqual(brokenAncestorLinks(before,mixed,"child"),[]);
  const mixedApart=before.map(item=>item.id==="child"?link("child",["d","t"]):item);
  assert.match(brokenAncestorLinks(before,mixedApart,"child")[0].issue,/smart link/);
  const harmless=before.map(item=>item.id==="child"?link("child",["a","c"]):item);
  assert.deepEqual(brokenAncestorLinks(before,harmless,"child"),[]);
  // A containing link that was already unusable is left for its own reconfiguration.
  const broken=before.map(item=>item.id==="parent"?link("parent",["child","d"]):item);
  assert.deepEqual(brokenAncestorLinks(broken,broken.map(item=>item.id==="child"?link("child",["d","e"]):item),"child"),[]);
});

test("a containing link that would join cycle and sidecar direct-fire weapons is reported (p. 54)",()=>{
  const side=(id,mount="front")=>gun(id,mount,{onSidecar:true});
  const before=[gun("c1"),gun("c2"),rocket("c3"),side("s1"),side("s2"),link("child",["c1","c2"]),link("parent",["child","c3"])];
  assert.equal(linkDesignReport(before,"parent").usable,true);
  const after=before.map(item=>item.id==="child"?link("child",["s1","s2"]):item);
  assert.equal(linkDesignReport(after,"child").usable,true);
  const report=linkDesignReport(after,"parent");
  assert.equal(report.usable,false);assert.match(report.issue,/sidecar/);
  assert.match(brokenAncestorLinks(before,after,"child")[0].issue,/sidecar/);
});

test("a saved aimed choice is kept while it passes, otherwise the first passing type is chosen",()=>{
  const items=[gun("a"),gun("b","rear"),rocket("r"),rocket("s"),link("root",["a","b","r","s"],false,{linkAimedWeapon:"s"})];
  assert.equal(defaultLinkAim(items,"root"),"s");
  items.at(-1).system.linkAimedWeapon="gone";assert.equal(defaultLinkAim(items,"root"),"r");
  items.at(-1).system.linkAimedWeapon="a";assert.equal(defaultLinkAim(items,"root"),"r");
  assert.equal(defaultLinkAim([gun("a"),gun("b","rear"),link("pair",["a","b"])],"pair"),undefined);
  assert.equal(defaultLinkAim([gun("m","rear",{kind:"mine"}),gun("s","left",{kind:"smoke"}),link("drop",["m","s"])],"drop"),"");
});

test("a child change that invalidates only a containing link's saved aimed choice is reported",()=>{
  const before=[gun("a1"),gun("a2"),gun("a3"),rocket("r"),gun("b1","rear"),gun("b2","rear"),link("child",["a1","a2"]),link("parent",["child","a3","r"],false,{linkAimedWeapon:"a3"})];
  assert.equal(linkActivatesAsSaved(before,"parent").ok,true);
  const after=before.map(item=>item.id==="child"?link("child",["b1","b2"]):item);
  // Aiming the rocket still passes, so the parent stays usable on the sheet...
  assert.equal(linkDesignReport(after,"parent").usable,true);
  // ...but firing it as saved would fail, so the save is reported.
  const [broken]=brokenAncestorLinks(before,after,"child");
  assert.equal(broken.id,"parent");assert.match(broken.issue,/smart link/);
  const rocketAim=before.map(item=>item.id==="parent"?link("parent",["child","a3","r"],false,{linkAimedWeapon:"r"}):item);
  assert.deepEqual(brokenAncestorLinks(rocketAim,rocketAim.map(item=>item.id==="child"?link("child",["b1","b2"]):item),"child"),[]);
});

test("an empty saved aim on a direct-fire link defaults to the first passing weapon, not the empty choice",()=>{
  const items=[gun("a"),gun("b"),link("pair",["a","b"])];
  assert.equal(items.at(-1).system.linkAimedWeapon,"");
  assert.equal(defaultLinkAim(items,"pair"),"a");
});

test("a stale aim left on an all-dropped link is not kept",()=>{
  const items=[gun("m","rear",{kind:"mine"}),gun("s","left",{kind:"smoke"}),link("drop",["m","s"],false,{linkAimedWeapon:"old-gun"})];
  assert.equal(linkDesignReport(items,"drop").usable,true);
  assert.equal(defaultLinkAim(items,"drop"),"");
});

const view=(items,design={body:"midsize",wheels:4})=>deploymentLinkContext({sheetId:"sheet",link:items.at(-1),items,design,state:{id:"",active:false,turn:0,phase:0},labels:itemActionLabels(items,{noun:"Equipment",fallback:"Unnamed equipment"})});

test("the record sheet shows a design-time location issue and offers no misleading fire action",()=>{
  const result=view([gun("a"),gun("b","rear"),link("pair",["a","b"])]);
  assert.equal(result.weaponLink,false);assert.equal(result.deploymentLink,false);assert.match(result.linkIssue,/smart link/);
});

test("the record sheet names unavailable aimed choices and the trike front-arc condition",()=>{
  const partial=view([gun("a"),gun("b","rear"),rocket("r"),link("root",["a","b","r"])]);
  assert.equal(partial.weaponLink,true);assert.equal(partial.linkIssue,"");
  assert.equal(partial.linkAimNotes.length,1);assert.match(partial.linkAimNotes[0],/^Aiming [^:]*\ba\b[^:]*, [^:]*\bb\b[^:]* together is unavailable: .*smart link/);
  const trike=view([gun("l","left"),gun("r","right"),link("pair",["l","r"])],{body:"trikeStandard",wheels:3});
  assert.equal(trike.weaponLink,true);assert.match(trike.linkAimNotes.at(-1),/common front arc/);
});

test("the record sheet offers a mixed link's fire-and-raise and fire-and-lower, with its mechanisms",()=>{
  const result=view([gun("a"),turret("t"),link("pair",["a","t"])]);
  assert.equal(result.mixedLink,true);assert.equal(result.weaponLink,false);assert.equal(result.deploymentLink,false);assert.equal(result.linkIssue,"");
  assert.deepEqual(result.deploymentMembers.map(member=>[member.id,member.position]),[["t","raised"]]);
  // The turret is raised: it can be lowered with the volley, not raised.
  assert.equal(result.canFireLower,true);assert.equal(result.canFireRaise,false);assert.match(result.fireRaiseIssue,/already in that position/);
});

beforeEach(resetGameplay);

test("saving a child link that would break its containing link is refused without writing",async()=>{
  const p=driver("A"),a=vehicle("A",p);game.actors.push(p,a);
  for(let i=0;i<5;i++)await addGun(a);
  const weapons=[...a.items];weapons[3].system.mount="rear";weapons[4].system.mount="rear";
  const links=[];for(let i=0;i<2;i++){await command("preset",a,{preset:"weaponLink"});links.push(a.items.at(-1));}
  await command("configureLink",a,{itemId:links[0].id,members:[weapons[0].id,weapons[1].id]});
  await command("configureLink",a,{itemId:links[1].id,members:[links[0].id,weapons[2].id],aimedWeaponId:weapons[2].id});
  const before=JSON.stringify(links.map(item=>item.toObject()));let writes=0;const original=links[0].update.bind(links[0]);links[0].update=async patch=>{writes++;return original(patch);};
  await assert.rejects(command("configureLink",a,{itemId:links[0].id,members:[weapons[3].id,weapons[4].id],aimedWeaponId:weapons[3].id}),/would break .*smart link/);
  assert.equal(writes,0);assert.equal(JSON.stringify(links.map(item=>item.toObject())),before);
  // A change that keeps the containing link valid still saves, choosing a
  // passing aimed weapon when the saved one is no longer a member.
  await command("configureLink",a,{itemId:links[0].id,members:[weapons[1].id,weapons[2].id]});
  assert.equal(writes,1);assert.deepEqual(links[0].system.linkMembers,[weapons[1].id,weapons[2].id]);assert.equal(links[0].system.linkAimedWeapon,weapons[1].id);
  // Joining the child to a mechanism makes its containing link mixed, which
  // still fires as saved (p. 57), so it saves.
  await command("preset",a,{preset:"popup1"});const popup=a.items.at(-1);await command("configureTurret",a,{itemId:popup.id,raised:true});
  await command("configureLink",a,{itemId:links[0].id,members:[weapons[1].id,popup.id]});
  assert.equal(writes,2);assert.deepEqual(links[0].system.linkMembers,[weapons[1].id,popup.id]);
});

test("deselecting the saved aimed weapon in favour of invalid members shows the real refusal",async()=>{
  const p=driver("A"),a=vehicle("A",p);game.actors.push(p,a);
  for(let i=0;i<4;i++)await addGun(a);
  const weapons=[...a.items];weapons[2].system.mount="rear";weapons[3].system.mount="rear";weapons[3].system.damage="2d6";
  await command("preset",a,{preset:"weaponLink"});const root=a.items.at(-1);
  await command("configureLink",a,{itemId:root.id,members:[weapons[0].id,weapons[1].id]});
  assert.equal(root.system.linkAimedWeapon,weapons[0].id);
  // weapons[1] front and weapons[2] rear are identical: only a smart link may aim them together.
  await assert.rejects(command("configureLink",a,{itemId:root.id,members:[weapons[1].id,weapons[2].id]}),/smart link/);
  assert.deepEqual(root.system.linkMembers,[weapons[0].id,weapons[1].id]);assert.equal(root.system.linkAimedWeapon,weapons[0].id);
  // Repeated members are validated and saved once.
  await command("configureLink",a,{itemId:root.id,members:[weapons[1].id,weapons[0].id,weapons[1].id]});
  assert.deepEqual(root.system.linkMembers,[weapons[1].id,weapons[0].id]);assert.equal(root.system.linkAimedWeapon,weapons[0].id);
});

test("saving a partly usable link without an aimed choice stores a passing aimed weapon",async()=>{
  const p=driver("A"),a=vehicle("A",p);game.actors.push(p,a);
  for(let i=0;i<3;i++)await addGun(a);
  const weapons=[...a.items];weapons[1].system.mount="rear";weapons[2].system.damage="2d6";
  await command("preset",a,{preset:"weaponLink"});const root=a.items.at(-1);
  await command("configureLink",a,{itemId:root.id,members:weapons.map(item=>item.id)});
  assert.equal(root.system.linkAimedWeapon,weapons[2].id);
});

test("a saved mixed link fires only with a direction for its mechanisms, which never move on their own",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  await addGun(a);const weapon=a.items.at(-1);
  await command("preset",a,{preset:"popup1"});const popup=a.items.at(-1);await command("configureTurret",a,{itemId:popup.id,raised:true});
  await command("preset",a,{preset:"weaponLink"});const mixed=a.items.at(-1);
  await command("configureLink",a,{itemId:mixed.id,members:[weapon.id,popup.id]});
  assert.deepEqual(mixed.system.linkMembers,[weapon.id,popup.id]);
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  const ammo=weapon.system.ammunition.value;
  await assert.rejects(command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:mixed.id,person:p.id,side:"front"}),/Choose raise or lower/);
  assert.equal(weapon.system.ammunition.value,ammo);assert.equal(saved.pending.length,0);assert.equal(p.system.lastFired,"");
  p.system.onFoot=false;p.system.seatedVehicle=a.uuid;
  await assert.rejects(command("deployEquipmentLink",a,{itemId:mixed.id,person:p.id,raised:false}),/also fires weapons/);
  assert.deepEqual(popup.system.turretOperation??{},{});assert.equal(popup.system.turretRaised,true);assert.equal(p.system.lastFired,"");
});

test("a mixed link's nested mechanism-only link sets no aimed location, and the sheet has a fire button per direction",()=>{
  const actuator=id=>({id,name:id,type:"component",system:{kind:"guardActuator",location:"equipment",quantity:1,durability:{value:1},guardMembers:[]}});
  const items=[gun("a"),gun("b"),actuator("g1"),actuator("g2"),link("guards",["g1","g2"]),link("root",["a","b","guards"])];
  const report=linkDesignReport(items,"root");
  assert.equal(report.mode,"mixed");assert.equal(report.usable,true);assert.deepEqual(report.mechanismIds,["g1","g2"]);
  assert.deepEqual(report.aimOptions.map(option=>[option.weaponId,option.valid]),[["a",true]]);
  // The record sheet's two buttons carry the direction for the fire command.
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/data-action="fire" data-item-id="\{\{id\}\}" data-raised="true"[^>]*>Fire link and raise mechanisms</);
  assert.match(template,/data-action="fire" data-item-id="\{\{id\}\}" data-raised="false"[^>]*>Fire link and lower mechanisms</);
});
