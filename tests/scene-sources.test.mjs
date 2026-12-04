// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {sceneSourceView,chooseSceneSource,requireSceneSource} from "../module/sheets/scene-sources.mjs";
const token=(id,options={})=>{
  const saved={x:0,y:100,width:.5,height:1,rotation:0,...options.saved},document={id,uuid:`Scene.s.Token.${id}`,parent:{id:"s",tokens:{get:key=>key===id?document:undefined}},name:"Runner",displayName:50,x:saved.x,y:saved.y,toObject:source=>{assert.equal(source,true);return {...saved};},...options.document};
  return {isVisible:true,isOwner:true,controlled:false,actor:{type:"vehicle",uuid:"Actor.a"},...options,document};
};
const state=(tokens,options={})=>({ready:true,permitted:true,actorUuid:"Actor.a",sceneId:"s",grid:{size:100,distance:15},tokens,displayModes:{ALWAYS:50,NONE:0},...options});
test("zero eligible and ambiguous counters require a local choice",()=>{
  const a=token("a"),b=token("b");assert.equal(sceneSourceView(state([])).uuid,undefined);assert.equal(sceneSourceView(state([a,b])).uuid,undefined);assert.throws(()=>requireSceneSource(state([a,b])),/Several counters/);
});
test("only the sole or exactly one controlled eligible counter is selected automatically",()=>{
  const a=token("a"),b=token("b"),unrelated=token("other",{controlled:true,actor:{type:"vehicle",uuid:"Actor.other"}});
  assert.equal(requireSceneSource(state([a])),a.document.uuid);b.controlled=true;assert.equal(requireSceneSource(state([a,b,unrelated])),b.document.uuid);a.controlled=true;assert.throws(()=>requireSceneSource(state([a,b])),/Several counters/);
});
test("explicit choice wins over controlled state and explicit clearing stays empty",()=>{
  const a=token("a"),b=token("b",{controlled:true});assert.equal(requireSceneSource(state([a,b],{choice:a.document.uuid})),a.document.uuid);assert.equal(chooseSceneSource("",state([a])),"");assert.throws(()=>requireSceneSource(state([a],{choice:""})),/Choose a source/);
});
for(const [name,change]of [
  ["hidden",t=>{t.document.hidden=true;}],["unseen",t=>{t.isVisible=false;}],["unowned",t=>{t.isOwner=false;}],["preview",t=>{t.isPreview=true;}],["off-scene",t=>{t.document.parent.id="other";}],["reassociated",t=>{t.actor.uuid="Actor.other";}]
])test(`an explicitly selected ${name} source never falls back to the other sole candidate`,()=>{
  const a=token("a"),b=token("b");change(a);const snapshot=state([a,b],{choice:a.document.uuid}),view=sceneSourceView(snapshot);assert.equal(view.uuid,undefined);assert.equal(view.value,"unavailable");assert.throws(()=>requireSceneSource(snapshot),/not available/);assert.equal(chooseSceneSource(b.document.uuid,snapshot),b.document.uuid);
});
test("deleted explicit choice retains an unnamed sentinel and the same UUID may return",()=>{
  const a=token("a"),b=token("b"),snapshot=state([b],{choice:a.document.uuid});assert.equal(sceneSourceView(snapshot).value,"unavailable");assert(!sceneSourceView(snapshot).options.some(r=>r.label.includes(a.document.uuid)));snapshot.tokens.push(a);assert.equal(requireSceneSource(snapshot),a.document.uuid);
});
test("a stale canvas placeable is excluded after its canonical Token is removed or replaced",()=>{
  const a=token("a"),b=token("b");a.document.parent.tokens.get=()=>undefined;assert.equal(sceneSourceView(state([a,b],{choice:a.document.uuid})).uuid,undefined);a.document.parent.tokens.get=()=>({...a.document});assert.equal(sceneSourceView(state([a,b],{choice:a.document.uuid})).uuid,undefined);
});
test("bound synthetic sheets use only their bound counter and never another clone",()=>{
  const a=token("a",{actor:{type:"vehicle",uuid:"Scene.s.Token.a.Actor.a"}}),b=token("b",{actor:{type:"vehicle",uuid:"Scene.s.Token.b.Actor.a"}}),snapshot=state([a,b],{actorUuid:a.actor.uuid,boundUuid:a.document.uuid,choice:b.document.uuid});
  assert.equal(requireSceneSource(snapshot),a.document.uuid);assert.equal(sceneSourceView(snapshot).disabled,true);assert.throws(()=>chooseSceneSource(b.document.uuid,snapshot),/bound counter/);snapshot.tokens=[b];assert.throws(()=>requireSceneSource(snapshot),/sheet's counter/);
});
test("a world Actor sheet excludes unlinked clones even when their base Actor id matches",()=>{
  const a=token("a",{actor:{type:"vehicle",uuid:"Scene.s.Token.a.Actor.a"}});assert.equal(sceneSourceView(state([a])).options.length,1);
});
for(const snapshot of [{ready:false},{permitted:false}])test(`unavailable ${Object.keys(snapshot)[0]} state reads no counter details`,()=>{
  const a={};Object.defineProperty(a,"document",{get(){throw Error("Unavailable document read");}});const view=sceneSourceView(state([a],snapshot));assert.equal(view.disabled,true);assert.equal(view.uuid,undefined);assert.equal(view.options.length,1);assert.throws(()=>requireSceneSource(state([a],snapshot)));
});
test("ineligible and withheld labels/geometry are never read",()=>{
  const hidden=token("hidden",{document:{hidden:true}}),unowned=token("unowned",{isOwner:false}),elsewhere=token("elsewhere",{document:{parent:{id:"other"}}});
  for(const t of [hidden,unowned,elsewhere]){Object.defineProperty(t.document,"name",{get(){throw Error("Private name read");}});t.document.toObject=()=>{throw Error("Private geometry read");};}
  assert.equal(sceneSourceView(state([hidden,unowned,elsewhere])).options.length,1);
  for(const doc of [{isSecret:true},{displayName:0}]){const a=token("a",{document:doc});Object.defineProperty(a.document,"name",{get(){throw Error("Withheld name read");}});Object.defineProperty(a.actor,"name",{get(){throw Error("Actor name read");}});assert.equal(requireSceneSource(state([a])),a.document.uuid);}
});
test("source labels and duplicate ordering use saved geometry rather than animated properties",()=>{
  const a=token("a",{saved:{x:200,y:300,rotation:90}}),b=token("b",{saved:{x:0,y:100}});
  for(const t of [a,b])for(const key of ["x","y"])Object.defineProperty(t.document,key,{get(){throw Error("Animated geometry read");}});
  const rows=sceneSourceView(state([a,b])).options.slice(1);assert.deepEqual(rows.map(r=>r.value),[b.document.uuid,a.document.uuid]);assert.match(rows[0].label,/\(1 of 2\).*center X 0.25, Y 1.5 inches; facing 0 degrees/);assert.match(rows[1].label,/\(2 of 2\).*center X 2.25, Y 3.5 inches; facing 90 degrees/);
});
test("saved position formatting handles grid scale, fractions and invalid geometry without fabricated coordinates",()=>{
  const a=token("a",{saved:{x:25,y:50,rotation:12.5}});assert.match(sceneSourceView(state([a],{grid:{size:100,distance:30}})).status,/center X 1, Y 2 inches; facing 12.5 degrees/);
  assert.match(sceneSourceView(state([a],{grid:{size:0,distance:15}})).status,/Position unavailable/);a.document.toObject=()=>({x:NaN});assert.match(sceneSourceView(state([a])).status,/Position unavailable/);
});
test("literal markup stays text data and hidden GM sources are explicitly identified",()=>{
  const a=token("a",{document:{name:'<img src=x onerror="fail()">',hidden:true}}),view=sceneSourceView(state([a],{isGM:true}));assert.match(view.status,/<img src=x onerror="fail\(\)">/);assert.match(view.status,/hidden from players/);
});
test("after-save validation compares current selection, including an automatic A to B switch",()=>{
  const a=token("a",{controlled:true}),b=token("b"),snapshot=state([a,b]),uuid=requireSceneSource(snapshot);a.controlled=false;b.controlled=true;assert.throws(()=>requireSceneSource(snapshot,uuid),/source counter changed while saving/);snapshot.choice=a.document.uuid;assert.equal(requireSceneSource(snapshot,uuid),uuid);
});
test("choosing a source changes no snapshot and invokes no document, target or control methods",()=>{
  const a=token("a"),b=token("b"),snapshot=state([a,b]),before=JSON.stringify(snapshot);for(const t of [a,b]){t.update=t.control=t.setTarget=()=>assert.fail("Selection must be local");}assert.equal(chooseSceneSource(b.document.uuid,snapshot),b.document.uuid);assert.equal(JSON.stringify(snapshot),before);
});
