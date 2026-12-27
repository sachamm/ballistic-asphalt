// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PRESETS} from "../module/data/equipment.mjs";
import {knownWeapons} from "../module/rules/weapon-declaration.mjs";
import {formatKnownWeapon} from "../module/sheets/view-models/public-vehicle-vm.mjs";

function collectLeafKeys(node,prefix="",out=[]) {
  for(const [key,value] of Object.entries(node)) {
    const path=prefix?`${prefix}.${key}`:key;
    if(value&&typeof value==="object"&&!Array.isArray(value))collectLeafKeys(value,path,out);
    else out.push([path,value]);
  }
  return out;
}

test("lang/en.json preserves all required baseline keys with valid non-empty localized strings and balanced placeholders",()=>{
  const lang=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
  const leaves=collectLeafKeys(lang);
  const keys=new Set(leaves.map(([k])=>k));
  assert(leaves.length>=90,`Expected at least 90 baseline keys, got ${leaves.length}`);
  const required=[
    "TYPES.Actor.vehicle","TYPES.Actor.driver","TYPES.Item.weapon","TYPES.Item.component",
    "BA.Sheet","BA.Name","BA.Notes","BA.Movement","BA.Speed","BA.Handling",
    "BA.Armor.front","BA.Armor.rear","BA.Armor.left","BA.Armor.right","BA.Armor.top","BA.Armor.underbody",
    "BA.ArmorLong.leftBack","BA.ArmorLong.rightBack","BA.ArmorLong.topBack","BA.ArmorLong.underbodyBack",
    "BA.ArmorTruck.cabBack","BA.ArmorTruck.bedFront","BA.ArmorBedBox.front",
    "BA.Drafts.Resolve","BA.Drafts.Invalid","BA.Drafts.NotSaved","BA.Drafts.Conflict","BA.Drafts.SaveField",
    "BA.PowerPlant.car1","BA.TireType.standard","BA.TireType.plasticCore"
  ];
  for(const req of required)assert(keys.has(req),`Missing required localization key: ${req}`);
  for(const [key,value] of leaves) {
    assert.equal(typeof value,"string",`${key} must be a string`);
    assert(value.trim().length>0,`${key} must be non-empty`);
    const opens=(value.match(/\{/g)??[]).length;
    const closes=(value.match(/\}/g)??[]).length;
    assert.equal(opens,closes,`${key} has unbalanced placeholder braces`);
  }
  assert.match(lang.BA.Drafts.Conflict,/\{field\}.*\{saved\}.*\{draft\}/);
  assert.match(lang.BA.Drafts.SaveField,/\{field\}.*\{saved\}.*\{draft\}/);
});

// R5-N4: 6 explicit knownWeapons regression fixtures verifying structured mount/sidecar
// localization and escaping without parsing .text, while preserving .text compatibility.
test("knownWeapons exposes structured mount and sidecar across all 6 localization regression fixtures",()=>{
  const state={active:true,id:"enc42",turn:2,phase:3};
  const firedWeapon=(id,name,extra={})=>({
    id,name,type:"weapon",
    system:{...structuredClone(PRESETS.gun.system),lastFired:"enc42:2",...extra}
  });
  const pseudoLocalize=text=>`[L:${text}]`;

  // 1. Duplicate identical names on different mounts
  const dupes=knownWeapons([
    firedWeapon("d1","Machine gun",{mount:"front"}),
    firedWeapon("d2","Machine gun",{mount:"rear"})
  ],state);
  assert.equal(dupes.length,2);
  assert.deepEqual(dupes.map(e=>({name:e.name,mount:e.mount,sidecar:e.sidecar,text:e.text})),[
    {name:"Machine gun",mount:"front",sidecar:false,text:"Machine gun, front"},
    {name:"Machine gun",mount:"rear",sidecar:false,text:"Machine gun, rear"}
  ]);
  assert.equal(formatKnownWeapon(dupes[0],pseudoLocalize).displayLabel,"Machine gun, [L:front]");
  assert.equal(formatKnownWeapon(dupes[1],pseudoLocalize).displayLabel,"Machine gun, [L:rear]");

  // 2. Sidecar vs. main vehicle
  const sidecarPair=knownWeapons([
    firedWeapon("s1","Side gun",{mount:"right",onSidecar:false}),
    firedWeapon("s2","Side gun",{mount:"right",onSidecar:true})
  ],state);
  assert.equal(sidecarPair[0].sidecar,false);
  assert.equal(sidecarPair[0].text,"Side gun, right");
  assert.equal(sidecarPair[1].sidecar,true);
  assert.equal(sidecarPair[1].mount,"right");
  assert.equal(sidecarPair[1].text,"Side gun, sidecar right");
  assert.equal(formatKnownWeapon(sidecarPair[1],pseudoLocalize).displayLabel,"Side gun, [L:sidecar] [L:right]");

  // 3. Unrecorded location
  const unrecorded=knownWeapons([firedWeapon("u1","Odd cannon",{mount:"roof"})],state);
  assert.equal(unrecorded[0].mount,"unrecorded");
  assert.equal(unrecorded[0].sidecar,false);
  assert.equal(unrecorded[0].text,"Odd cannon, unrecorded location");
  assert.equal(formatKnownWeapon(unrecorded[0],pseudoLocalize).displayLabel,"Odd cannon, [L:unrecorded location]");

  // 4. Corner mounts
  const corners=knownWeapons([
    firedWeapon("c1","Dropper A",{mount:"frontLeft"}),
    firedWeapon("c2","Dropper B",{mount:"rearRight"})
  ],state);
  assert.equal(corners[0].mount,"frontLeft");
  assert.equal(corners[0].text,"Dropper A, front left corner");
  assert.equal(corners[1].mount,"rearRight");
  assert.equal(corners[1].text,"Dropper B, rear right corner");
  assert.equal(formatKnownWeapon(corners[0],pseudoLocalize).displayLabel,"Dropper A, [L:front left corner]");

  // 5. Back turret
  const backTurret=knownWeapons([firedWeapon("bt1","Rear roof laser",{mount:"turretBack"})],state);
  assert.equal(backTurret[0].mount,"turretBack");
  assert.equal(backTurret[0].sidecar,false);
  assert.equal(backTurret[0].text,"Rear roof laser, back turret");
  assert.equal(formatKnownWeapon(backTurret[0],pseudoLocalize).displayLabel,"Rear roof laser, [L:back turret]");

  // 6. Escaped user names (preserving exact name & .text while safeHtml escapes untrusted markup)
  const rawName='<img src=x onerror="alert(1)"> & "Custom, front"';
  const escaped=knownWeapons([firedWeapon("e1",rawName,{mount:"left"})],state);
  assert.equal(escaped[0].name,rawName);
  assert.equal(escaped[0].mount,"left");
  assert.equal(escaped[0].text,`${rawName}, left`);
  const formatted=formatKnownWeapon(escaped[0],pseudoLocalize);
  assert.equal(formatted.displayLabel,`${rawName}, [L:left]`);
  assert(!formatted.safeHtml.includes("<img"));
  assert(formatted.safeHtml.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &quot;Custom, front&quot;"));
  assert(formatted.safeHtml.endsWith(", [L:left]"));
});
