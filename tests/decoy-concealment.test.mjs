// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CONCEALED_RAM_FACE_NAME,canInspectEquipment,concealedRamFace,equipmentDisplayName,itemConcealedFrom} from "../module/rules/equipment.mjs";

class BaseSheet {
  constructor(){this.rendered=false;this.isEditable=false;this.events=[];}
  _canRender(){this.events.push("base");return undefined;}
  async close(){this.rendered=false;this.events.push("closed");return this;}
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},utils:{getProperty:(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object)}};
const warnings=[];
globalThis.ui={notifications:{warn:message=>warnings.push(message)}};
const gm={id:"gm",isGM:true},owner={id:"owner",isGM:false},observer={id:"observer",isGM:false};
globalThis.game={i18n:{localize:key=>key},user:observer};
const {BallisticActorSheet,BallisticItemSheet}=await import("../module/sheets/record-sheet.mjs");

// A vehicle Actor whose only OWNER is `owner`; Foundry also grants the GM ownership.
const vehicle=(items=[])=>{
  const actor={documentName:"Actor",type:"vehicle",testUserPermission:(user,level)=>level==="OWNER"&&(user.isGM||user.id==="owner")};
  actor.items=new Map(items.map(item=>[item.id,Object.assign(item,{documentName:"Item",parent:actor})]));
  return actor;
};
const component=(id,kind,name)=>{const made={id,name,type:"component",system:{kind,mount:"front",durability:{value:1,max:1}},opened:0};made.sheet={render(){made.opened++;}};return made;};

// Classic p. 58: a fake ramplate cannot be told from the real thing without a
// close inspection, so an outside viewer sees both under the same neutral name.
test("viewers who cannot inspect see real and decoy ram faces identically",()=>{
  const real=component("real","ramplate","Reinforced ram face"),decoy=component("decoy","decoyRamplate","Decoy ram face"),renamed=component("odd","decoyRamplate","Fake! do not trust");
  for(const face of [real,decoy,renamed]) {
    assert.equal(concealedRamFace(face),true);
    assert.equal(equipmentDisplayName(face),CONCEALED_RAM_FACE_NAME);
  }
  assert.equal(equipmentDisplayName(decoy),equipmentDisplayName(real));
});

test("the owner or GM keeps each ram face's true name, and other equipment is unchanged",()=>{
  const decoy=component("decoy","decoyRamplate","Decoy ram face"),spikes=component("spikes","bumperSpikes","Bumper spikes");
  assert.equal(concealedRamFace(decoy,{inspector:true}),false);
  assert.equal(equipmentDisplayName(decoy,{inspector:true}),"Decoy ram face");
  assert.equal(concealedRamFace(spikes),false);
  assert.equal(equipmentDisplayName(spikes),"Bumper spikes");
});

test("only the vehicle's owner or the GM may inspect its equipment",()=>{
  const actor=vehicle();
  assert.equal(canInspectEquipment(actor,owner),true);
  assert.equal(canInspectEquipment(actor,gm),true);
  assert.equal(canInspectEquipment(actor,observer),false);
  assert.equal(canInspectEquipment(undefined,observer),false);
  assert.equal(canInspectEquipment(actor,undefined),false);
});

test("concealment applies to ram faces carried by a vehicle Actor only",()=>{
  const actor=vehicle([component("decoy","decoyRamplate","Decoy ram face"),component("gun","machineGun","MG")]);
  assert.equal(itemConcealedFrom(actor.items.get("decoy"),observer),true);
  assert.equal(itemConcealedFrom(actor.items.get("decoy"),owner),false);
  assert.equal(itemConcealedFrom(actor.items.get("decoy"),gm),false);
  assert.equal(itemConcealedFrom(actor.items.get("gun"),observer),false);
  // A world Item in the directory is not installed on any vehicle.
  assert.equal(itemConcealedFrom({...component("loose","decoyRamplate","Decoy"),documentName:"Item",parent:null},observer),false);
  const person={documentName:"Actor",type:"driver",testUserPermission:()=>false};
  assert.equal(itemConcealedFrom({...component("held","decoyRamplate","Decoy"),documentName:"Item",parent:person},observer),false);
});

test("a non-owner cannot open a ram face's record from the vehicle sheet",()=>{
  const actor=vehicle([component("decoy","decoyRamplate","Decoy ram face"),component("gun","machineGun","MG")]);
  const sheet=new BallisticActorSheet();sheet.document=actor;
  const editItem=id=>BallisticActorSheet.DEFAULT_OPTIONS.actions.editItem.call(sheet,null,{dataset:{itemId:id}});
  warnings.length=0;game.user=observer;
  editItem("decoy");
  assert.equal(actor.items.get("decoy").opened,0);
  assert.equal(warnings.length,1);
  assert.doesNotMatch(warnings[0],/decoy|fake/i);
  editItem("gun");
  assert.equal(actor.items.get("gun").opened,1);
  game.user=owner;editItem("decoy");
  assert.equal(actor.items.get("decoy").opened,1);
  game.user=observer;
});

test("a ram face's own record does not render for a viewer who cannot inspect it",()=>{
  const actor=vehicle([component("decoy","decoyRamplate","Decoy ram face"),component("real","ramplate","Reinforced ram face")]);
  for(const id of ["decoy","real"]) {
    warnings.length=0;game.user=observer;
    const sheet=new BallisticItemSheet();sheet.document=actor.items.get(id);
    assert.equal(sheet._canRender({}),false);
    assert.deepEqual(sheet.events,[]);
    assert.equal(warnings.length,1);
    // Inspection rights withdrawn while the record is open close it instead.
    sheet.rendered=true;warnings.length=0;
    assert.equal(sheet._canRender({}),false);
    assert.deepEqual(sheet.events,["closed"]);
    assert.equal(warnings.length,0);
    game.user=owner;sheet.events.length=0;
    assert.equal(sheet._canRender({}),undefined);
    assert.deepEqual(sheet.events,["base"]);
  }
  game.user=observer;
});

test("the vehicle sheet shows a concealed ram face as text without its record link",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const row=template.match(/\{\{#each equipment\}\}<li[^>]*>\{\{#if concealed\}\}(.*?)\{\{else\}\}<button class="ba-item" type="button" data-action="editItem"/s);
  assert.ok(row,"equipment rows branch on concealment before the edit button");
  assert.equal(row[1],'<span class="ba-item">{{name}}</span>');
});
