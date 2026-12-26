// SPDX-License-Identifier: GPL-3.0-only
import{test}from"node:test";import assert from"node:assert/strict";
import{participantLabel,sceneTargetView,chooseSceneTarget,requireSceneTarget}from"../module/sheets/scene-targets.mjs";
const displayModes={NONE:0,CONTROL:10,OWNER_HOVER:20,HOVER:30,OWNER:40,ALWAYS:50};
const token=(id,options={})=>({isVisible:true,isOwner:false,actor:{type:"vehicle"},document:{id,uuid:`Scene.s.Token.${id}`,parent:{id:"s"},name:id,displayName:50,x:0,y:0,...options.document},...Object.fromEntries(Object.entries(options).filter(([key])=>key!=="document"))});
const snapshot=(tokens,options={})=>({ready:true,sceneId:"s",tokens,targeted:[],isGM:false,displayModes,...options});

test("hidden, unseen, preview and other-scene tokens never expose their names",()=>{
  const hidden=token("hidden",{document:{hidden:true}}),unseen=token("unseen",{isVisible:false}),preview=token("preview",{isPreview:true}),elsewhere=token("elsewhere",{document:{parent:{id:"other"}}});
  for(const t of [hidden,unseen,preview,elsewhere])Object.defineProperty(t.document,"name",{get(){throw Error("Private name read");}});
  assert.deepEqual(sceneTargetView(snapshot([hidden,unseen,preview,elsewhere])).options,[{value:"",label:"No target",selected:true}]);
});
test("secret and withheld names use generic labels without reading the name",()=>{
  const secret=token("secret",{document:{isSecret:true}}),withheld=token("withheld",{document:{displayName:0}});
  for(const t of [secret,withheld])Object.defineProperty(t.document,"name",{get(){throw Error("Withheld name read");}});
  assert.deepEqual(sceneTargetView(snapshot([secret,withheld])).options.slice(1).map(r=>r.label),["Unidentified token","Vehicle"]);
});
test("keyboard hover-equivalent names honor public, owner and controlled display modes",()=>{
  for(const [mode,owner,controlled,named]of [[30,false,false,true],[50,false,false,true],[20,false,false,false],[20,true,false,true],[40,true,false,true],[10,false,false,false],[10,false,true,true],[99,true,true,false]]){
    const t=token("Alias",{isOwner:owner,controlled,document:{displayName:mode}}),label=sceneTargetView(snapshot([t])).options[1].label;assert.equal(label,named?"Alias · Vehicle":"Vehicle");
  }
});
test("missing display-mode metadata never grants access to a name",()=>{
  const t=token("private",{document:{displayName:undefined}});Object.defineProperty(t.document,"name",{get(){throw Error("Private name read");}});
  assert.equal(sceneTargetView(snapshot([t],{displayModes:{}})).options[1].label,"Vehicle");
});
test("only a GM gets hidden scene-token choices with an explicit hidden label",()=>{
  const t=token("Hidden car",{document:{hidden:true}});assert.equal(sceneTargetView(snapshot([t])).options.length,1);
  assert.equal(sceneTargetView(snapshot([t],{isGM:true})).options[1].label,"Hidden car · Vehicle · hidden from players");
});
test("duplicate labels are disambiguated in stable map order, without actor names or IDs in labels",()=>{
  const a=token("a",{document:{name:"Runner",x:20,y:10}}),b=token("b",{document:{name:"Runner",x:10,y:10}}),c=token("c",{document:{name:"Runner",x:30,y:0}});
  Object.defineProperty(a.actor,"name",{get(){throw Error("Actor name read");}});
  const rows=sceneTargetView(snapshot([a,b,c])).options.slice(1);assert.deepEqual(rows.map(r=>r.value),[c.document.uuid,b.document.uuid,a.document.uuid]);assert.deepEqual(rows.map(r=>r.label),[1,2,3].map(i=>`Runner · Vehicle (${i} of 3)`));
});
test("current unavailable or multiple targets do not leak names or pretend the target is clear",()=>{
  const hidden=token("Hidden",{document:{hidden:true}});Object.defineProperty(hidden.document,"name",{get(){throw Error("Hidden name read");}});
  const unavailable=sceneTargetView(snapshot([hidden],{targeted:[hidden]}));assert.equal(unavailable.value,"unavailable");assert.equal(unavailable.options[1].disabled,true);assert(!JSON.stringify(unavailable).includes("Hidden"));
  const multiple=sceneTargetView(snapshot([],{targeted:[hidden,hidden]}));assert.equal(multiple.value,"multiple");assert.equal(multiple.options[1].disabled,true);
});
test("selection rechecks live visibility and scene membership before changing core targets",()=>{
  const t=token("a"),calls=[],state=snapshot([t]);chooseSceneTarget(t.document.uuid,state,ids=>calls.push(ids));assert.deepEqual(calls,[["a"]]);
  t.isVisible=false;assert.throws(()=>chooseSceneTarget(t.document.uuid,state,ids=>calls.push(ids)),/no longer visible/);t.isVisible=true;t.document.parent.id="other";assert.throws(()=>chooseSceneTarget(t.document.uuid,state,ids=>calls.push(ids)),/no longer visible/);assert.equal(calls.length,1);
});
test("clearing targets is explicit and never requires access to a hidden target",()=>{
  const calls=[];chooseSceneTarget("",snapshot([]),ids=>calls.push(ids));assert.deepEqual(calls,[[]]);
});
test("a scene that is not ready exposes no options and admits no target change",()=>{
  const t=token("a");Object.defineProperty(t,"document",{get(){throw Error("Token read before ready");}});const state=snapshot([t],{ready:false});assert.equal(sceneTargetView(state).disabled,true);assert.equal(sceneTargetView(state).options.length,1);assert.throws(()=>chooseSceneTarget("",state,()=>assert.fail()),/Open a scene/);
});
test("selection identity does not depend on option order or duplicate names",()=>{
  const a=token("a",{document:{name:"Runner"}}),b=token("b",{document:{name:"Runner",x:20}}),calls=[];chooseSceneTarget(b.document.uuid,snapshot([b,a]),ids=>calls.push(ids));assert.deepEqual(calls,[["b"]]);
});
test("untrusted display text is returned as text data without being interpreted as markup",()=>{
  const name='<img src=x onerror="fail()">',row=sceneTargetView(snapshot([token("a",{document:{name}})])).options[1];assert.equal(row.label,`${name} · Vehicle`);
});

test("a player's label for a participant is its token's name as Scene target would show it, never the Actor's",()=>{
  const actor=(uuid,extra={})=>Object.defineProperty({uuid,type:"vehicle",...extra},"name",{get(){throw Error("Actor name read");}});
  const mark=(name,who,options={})=>token(name,{...options,actor:who});
  const a=actor("A");
  assert.equal(participantLabel(a,snapshot([mark("Red coupe",a)])),"Red coupe");
  assert.equal(participantLabel(a,snapshot([mark("Red coupe",a,{document:{displayName:0}})])),"a vehicle");
  assert.equal(participantLabel({...{uuid:"P",type:"driver"}},snapshot([mark("Bob",{uuid:"P",type:"driver"},{document:{displayName:0}})])),"a person");
  for(const options of [{document:{hidden:true}},{isVisible:false},{document:{isSecret:true}},{document:{parent:{id:"other"}}},{isPreview:true}])assert.equal(participantLabel(a,snapshot([mark("Ambush",a,options)])),"another participant",JSON.stringify(options));
  assert.equal(participantLabel(a,snapshot([],{ready:false})),"another participant");
  // The owner keeps their own token's name whatever others may see of it.
  const mine=actor("M",{isOwner:true});assert.equal(participantLabel(mine,snapshot([mark("My van",mine,{isVisible:false,document:{displayName:0}})])),"My van");
  assert.equal(participantLabel({uuid:"N",type:"vehicle",isOwner:true,name:"Parked van"},snapshot([])),"Parked van");
});

test("token-targeted actions admit exactly one currently visible target",()=>{
  const a=token("a"),b=token("b");assert.equal(requireSceneTarget(snapshot([a],{targeted:[a]})),a.document.uuid);
  for(const state of [snapshot([a]),snapshot([a,b],{targeted:[a,b]}),snapshot([a],{targeted:[b]}),snapshot([a],{targeted:[a],ready:false})])assert.throws(()=>requireSceneTarget(state),/Choose one visible/);
  a.document.hidden=true;assert.throws(()=>requireSceneTarget(snapshot([a],{targeted:[a]})),/Choose one visible/);
});
test("a target changed during a save is never silently substituted",()=>{
  const a=token("a"),b=token("b"),state=snapshot([a,b],{targeted:[a]}),intended=requireSceneTarget(state);
  state.targeted=[b];assert.throws(()=>requireSceneTarget(state,intended),/target changed while saving/);assert.equal(requireSceneTarget(snapshot([a,b],{targeted:[a]}),intended),intended);
});

test("a disabled scene chooser ignores stale single and multiple targets during teardown",()=>{
  const stale={get document(){throw Error("Target document accessed during teardown");}};
  for(const targeted of [[stale],[stale,stale]]) {
    const state=snapshot([],{ready:false,targeted});
    assert.deepEqual(sceneTargetView(state),sceneTargetView(snapshot([],{ready:false})));
    assert.throws(()=>chooseSceneTarget("",state,()=>assert.fail()),/Open a scene/);
  }
});
