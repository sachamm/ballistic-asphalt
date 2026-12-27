// SPDX-License-Identifier: GPL-3.0-only
// The GM terrain-Region form (#13): its explanations are the service's own
// refusals, it saves only through the GM-only, snapshot-guarded service, and
// its lifecycle follows the Region it edits.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {configureTerrainRegion,terrainTagRecord,TERRAIN_GM_ONLY,TERRAIN_NOT_REGION,TERRAIN_CHANGED,TERRAIN_UNCONFIRMED,TERRAIN_OVERLAPPED} from "../module/services/terrain-regions.mjs";
import {obstacleRange} from "../module/rules/terrain-scene.mjs";
import {terrainFormData,terrainRegionFormView,applyTerrainFormView,readTerrainForm,describeTerrain} from "../module/sheets/terrain-region-form.mjs";
import {resetGameplay,scene,gm,owner,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
const ellipse={type:"ellipse",x:0,y:0,radiusX:5,radiusY:5};
function region(name,terrain,shapes=[rect(0,0,100,100)]) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";
  Object.assign(document.source,{name,shapes,flags:terrain===undefined?{}:{"ballistic-asphalt":{terrain}}});
  document.update=async update=>{for(const [path,value]of Object.entries(update)){if(value instanceof ForcedDeletion){const keys=path.split("."),last=keys.pop();const parent=keys.reduce((node,key)=>node?.[key],document.source);if(parent)delete parent[last];}else mergePath(document.source,path,value);}return document;};
  document.unsetFlag=async(scope,key)=>{delete document.source.flags?.[scope]?.[key];return document;};
  scene.regions.push(document);return document;
}
const tag=document=>document.source.flags?.["ballistic-asphalt"]?.terrain;
class ForcedDeletion {}
const refusal=async(document,data)=>{try{await configureTerrainRegion(document,data,gm);}catch(error){return error.message;}return "";};

// A small stand-in for the form's own elements.
function formRoot(values={}) {
  const doc={activeElement:null};
  const inputs={kind:{value:values.kind??""},depthFeet:{value:values.depthFeet??""},widthFeet:{value:values.widthFeet??""},hasRamp:{checked:values.hasRamp===true},immovable:{checked:values.immovable===true},dp:{value:values.dp??""}};
  for(const input of Object.values(inputs))input.disabled=false;
  const group=(field,names)=>({hidden:false,dataset:{terrainField:field},querySelectorAll:()=>names.map(name=>inputs[name])});
  const groups=[group("water",["depthFeet"]),group("ditch",["widthFeet","hasRamp"]),group("obstacle",["immovable"]),group("fixedObstacle",["dp"])];
  const make=()=>({focus(){doc.activeElement=this;}});
  const save=make(),clear=make(),problem={textContent:""},status={textContent:""},error={textContent:""},listeners={};
  for(const button of [save,clear])button.disabled=false;
  const header={disabled:false};
  const busy={attributes:{},setAttribute(name,value){this.attributes[name]=value;},removeAttribute(name){delete this.attributes[name];},querySelectorAll:selector=>selector==="select, input, button"?[...Object.values(inputs),save,clear]:[]};
  const all=[...Object.values(inputs),save,clear,problem,status,error];
  const root={ownerDocument:doc,inputs,groups,save,clear,problem,status,error,busy,header,listeners,
    contains:node=>all.includes(node),
    addEventListener:(type,callback)=>{(listeners[type]??=[]).push(callback);},
    querySelector:selector=>{const name=/^\[name="(\w+)"\]$/.exec(selector)?.[1];if(name)return inputs[name]??null;return {"[data-terrain-save]":save,'[data-action="clear"]':clear,"[data-terrain-problem]":problem,"[data-terrain-status]":status,"[data-terrain-error]":error,"[data-terrain-busy]":busy}[selector]??null;},
    querySelectorAll:selector=>selector==="[data-terrain-field]"?groups:selector==="select, input, button"?[...Object.values(inputs),save,clear,header]:[]};
  return root;
}

// A stand-in for ApplicationV2 and the hook registry, set up per test.
let hookList,notices;
class Base {
  static DEFAULT_OPTIONS={};
  constructor(options={}){this.options=options;this.id=options.id;this.renders=0;this.closed=0;this.rendered=false;}
  async _prepareContext(){return {};}
  async _onFirstRender(){}
  async _onRender(){}
  _onClose(){}
  render(){this.element??=formRoot();this.rendering=this.#render();return this.rendering;}
  // Like a template render, each render installs fresh, enabled controls
  // showing the prepared view.
  async #render(){
    this.renders++;if(this.renders===1){await this._onFirstRender({},{});}
    const context=await this._prepareContext({});await this.replacing?.();
    const {inputs}=this.element,view=context.view;
    if(view){inputs.kind.value=view.options.find(option=>option.selected)?.value??"";for(const name of ["depthFeet","widthFeet","dp"])inputs[name].value=String(view.values[name]??"");for(const name of ["hasRamp","immovable"])inputs[name].checked=view.values[name]===true;}
    for(const control of this.element.busy.querySelectorAll("select, input, button"))control.disabled=false;
    this.rendered=true;await this._onRender(context,{});return this;
  }
  async close(){this.closed++;this.rendered=false;this._onClose({});return this;}
}
beforeEach(()=>{
  resetGameplay();
  hookList=[];notices=[];let next=0;
  globalThis.Hooks={on:(name,callback)=>{const id=++next;hookList.push({name,callback,id});return id;},off:(name,id)=>{hookList=hookList.filter(hook=>!(hook.name===name&&hook.id===id));}};
  globalThis.foundry.data.operators.ForcedDeletion=ForcedDeletion;
  globalThis.foundry.applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class},instances:new Map()};
  globalThis.ui={notifications:{warn:message=>notices.push(message),error:message=>notices.push(message)}};
});
// The GM editing the form: values change, then the form's input event fires.
const type=(app,values)=>{for(const [name,value]of Object.entries(values)){if(typeof value==="boolean")app.element.inputs[name].checked=value;else app.element.inputs[name].value=value;}for(const listener of app.element.listeners.input)listener();};
const fire=async(name,...args)=>{for(const hook of hookList.filter(hook=>hook.name===name))await hook.callback(...args);};
const loadApp=()=>import("../module/sheets/terrain-region-config.mjs");
async function openForm(document) {
  const {TerrainRegionConfig}=await loadApp();
  const app=TerrainRegionConfig.open(document);
  await app.rendering;
  return {app,TerrainRegionConfig};
}

test("form data keeps only the chosen kind's inputs and leaves blank numbers for the admission to explain",()=>{
  assert.equal(terrainFormData({kind:""}),null);
  assert.deepEqual(terrainFormData({kind:"water",depthFeet:"1.5",widthFeet:"9",dp:"4"}),{kind:"water",depthFeet:1.5});
  assert.deepEqual(terrainFormData({kind:"water",depthFeet:""}),{kind:"water",depthFeet:undefined});
  assert.deepEqual(terrainFormData({kind:"ditch",widthFeet:"3",hasRamp:"on"}),{kind:"ditch",widthFeet:3,hasRamp:true});
  assert.deepEqual(terrainFormData({kind:"obstacle",immovable:true}),{kind:"obstacle",immovable:true});
  assert.deepEqual(terrainFormData({kind:"obstacle",immovable:false}),{kind:"obstacle"});
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"6"}),{kind:"fixedObstacle",dp:6});
  assert.deepEqual(terrainFormData({kind:"gravel",depthFeet:"2"}),{kind:"gravel"});
});

test("the form's explanation is exactly the service's refusal for the same draft",async()=>{
  const creek=region("Creek"),round=region("Round",undefined,[ellipse]);
  for(const [document,values] of [[creek,{kind:"water",depthFeet:""}],[creek,{kind:"water",depthFeet:"-1"}],[creek,{kind:"ditch",widthFeet:"0"}],[creek,{kind:"fixedObstacle",dp:"1.5"}],[round,{kind:"debris"}]]) {
    const view=terrainRegionFormView({source:document.toObject(true),isGM:true,values});
    assert.ok(view.problem.startsWith("Terrain was not set: "),view.problem);
    assert.equal(view.problem,await refusal(document,terrainFormData(values)));
  }
  assert.equal(tag(creek),undefined);assert.equal(tag(round),undefined);
  assert.equal(terrainRegionFormView({source:creek.toObject(true),isGM:true,values:{kind:"water",depthFeet:"1"}}).problem,"");
  assert.equal(terrainRegionFormView({source:creek.toObject(true),isGM:false,values:{kind:"water",depthFeet:"1"}}).problem,TERRAIN_GM_ONLY);
  assert.equal(await configureTerrainRegion(creek,{kind:"water",depthFeet:1},owner).catch(error=>error.message),TERRAIN_GM_ONLY);
});

test("the view shows the saved tag, flags one movement ignores, and shows only the chosen kind's inputs",()=>{
  const view=terrainRegionFormView({source:region("Ford",{kind:"water",depthFeet:1}).toObject(true),isGM:true});
  assert.equal(view.saved,"Saved: Water, 1 ft deep.");assert.equal(view.ignored,"");
  assert.deepEqual(view.show,{building:false,water:true,ditch:false,obstacle:false,fixedObstacle:false,ramp:false,shoulder:false,curb:false,crashBarrier:false,banked:false,slope:false,climb:false,woods:false,brush:false,hole:false,pit:false,ceiling:false});
  assert.equal(view.options.find(option=>option.selected).value,"water");assert.equal(view.values.depthFeet,1);
  const stale=terrainRegionFormView({source:region("Pond",{kind:"water",depthFeet:1},[ellipse]).toObject(true),isGM:true});
  assert.match(stale.ignored,/^Movement ignores the saved tag: .*ellipse/);
  assert.equal(terrainRegionFormView({source:region("Lot").toObject(true),isGM:true}).saved,"No terrain tag is saved on this Region.");
  assert.equal(describeTerrain({kind:"obstacle",immovable:true}),"Obstacle, cannot be carried");
  assert.equal(describeTerrain({kind:"ditch",widthFeet:3,hasRamp:true}),"Ditch, 3 ft wide, with a ramp");
  assert.equal(describeTerrain({kind:"shoulder"}),"Road shoulder surface");
  const shoulderView=terrainRegionFormView({source:region("Verge",{kind:"shoulder"}).toObject(true),isGM:true});
  assert.equal(shoulderView.saved,"Saved: Road shoulder surface.");assert.equal(shoulderView.show.shoulder,true);assert.equal(shoulderView.problem,"");
  const root=formRoot({kind:"ditch"});
  applyTerrainFormView(root,terrainRegionFormView({source:region("Cut").toObject(true),isGM:true,values:readTerrainForm(root)}));
  assert.deepEqual(root.groups.map(group=>group.hidden),[true,false,true,true]);
  assert.equal(root.inputs.depthFeet.disabled,true);assert.equal(root.inputs.widthFeet.disabled,false);assert.equal(root.inputs.hasRamp.disabled,false);assert.equal(root.inputs.dp.disabled,true);
});

test("the service refuses a save when the Region's shapes or tag changed after the form was shown, and writes nothing",async()=>{
  const creek=region("Creek",{kind:"water",depthFeet:1}),snapshot=terrainTagRecord(creek);
  creek.source.shapes=[rect(0,0,50,50)];
  await assert.rejects(configureTerrainRegion(creek,{kind:"water",depthFeet:2},gm,{snapshot}),error=>error.message===TERRAIN_CHANGED);
  assert.deepEqual(tag(creek),{kind:"water",depthFeet:1});
  const later=terrainTagRecord(creek);creek.source.flags["ballistic-asphalt"].terrain={kind:"debris"};
  await assert.rejects(configureTerrainRegion(creek,null,gm,{snapshot:later}),error=>error.message===TERRAIN_CHANGED);
  assert.deepEqual(tag(creek),{kind:"debris"});
  await assert.rejects(configureTerrainRegion({documentName:"Drawing"},{kind:"debris"},gm),error=>error.message===TERRAIN_NOT_REGION);
});

test("a write that resolves without saving is reported as unconfirmed; a rejected one keeps its own error",async()=>{
  const creek=region("Creek");creek.update=async()=>creek;
  await assert.rejects(configureTerrainRegion(creek,{kind:"water",depthFeet:1},gm),error=>error.message===TERRAIN_UNCONFIRMED);
  creek.update=async()=>{throw new Error("You lack permission to update this Region.");};
  await assert.rejects(configureTerrainRegion(creek,{kind:"debris"},gm),error=>error.message==="You lack permission to update this Region.");
  assert.equal(tag(creek),undefined);
  creek.unsetFlag=async()=>creek;creek.source.flags={"ballistic-asphalt":{terrain:{kind:"debris"}}};
  await assert.rejects(configureTerrainRegion(creek,null,gm),error=>error.message===TERRAIN_UNCONFIRMED);
});

test("only a GM can open the form, from the Region sheet's header menu or the API",async()=>{
  const {TerrainRegionConfig,addTerrainHeaderControl}=await loadApp(),creek=region("Creek");
  assert.equal(TerrainRegionConfig.open(creek,{user:owner}),null);
  assert.equal(TerrainRegionConfig.open({documentName:"Drawing"}),null);
  assert.deepEqual(notices,[TERRAIN_GM_ONLY,TERRAIN_NOT_REGION]);
  const playerControls=[];game.user=owner;addTerrainHeaderControl({document:creek},playerControls);assert.deepEqual(playerControls,[]);
  game.user=gm;const controls=[];addTerrainHeaderControl({document:{documentName:"Drawing"}},controls);assert.deepEqual(controls,[]);
  addTerrainHeaderControl({document:creek},controls);
  assert.equal(controls.length,1);assert.equal(controls[0].label,"Ballistic Asphalt terrain");assert.equal(controls[0].visible(),true);
  const app=controls[0].onClick();await app.rendering;
  assert.ok(app instanceof TerrainRegionConfig);assert.equal(app.region,creek);assert.equal(app.id,`ba-terrain-scene-${creek.id}`);
  foundry.applications.instances.set(app.id,app);
  assert.equal(TerrainRegionConfig.open(creek),app,"a second open brings the same form forward");
});

test("saving from the form stores the admitted tag, reports it and returns focus to Save",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek);
  const context=await app._prepareContext({});
  assert.equal(context.regionName,"Creek");assert.equal(context.ids.problem,`ba-terrain-scene-${creek.id}-problem`);
  type(app,{kind:"water",depthFeet:"1"});
  app.element.ownerDocument.activeElement=app.element.save;
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.deepEqual(tag(creek),{kind:"water",depthFeet:1});
  assert.equal(app.terrainStatus,"Terrain saved: Water, 1 ft deep.");assert.equal(app.terrainError,"");
  assert.equal(app.element.ownerDocument.activeElement,app.element.save);
});

test("a refused save keeps the draft, shows the service's text as the error and returns focus to the control used",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek);
  type(app,{kind:"water"});
  assert.equal(app.element.problem.textContent,"Terrain was not set: Water depth (feet) must be a positive number.");
  assert.equal(app.element.groups[0].hidden,false);
  app.element.ownerDocument.activeElement=app.element.save;
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,"Terrain was not set: Water depth (feet) must be a positive number.");
  assert.deepEqual(app.terrainDraft.kind,"water");assert.equal(tag(creek),undefined);
  assert.equal(app.element.ownerDocument.activeElement,app.element.save);
});

test("a Region changed by someone else after the form was shown is not overwritten",async()=>{
  const creek=region("Creek",{kind:"debris"}),{app,TerrainRegionConfig}=await openForm(creek);
  creek.source.flags["ballistic-asphalt"].terrain={kind:"rubble"};
  type(app,{kind:"gravel"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,TERRAIN_CHANGED);assert.deepEqual(tag(creek),{kind:"rubble"});
  // That failed save re-rendered with a fresh snapshot, so the GM can now save over what they see.
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.deepEqual(tag(creek),{kind:"gravel"});
});

test("removing the tag clears it; the form follows updates to its Region and closes when the Region is deleted",async()=>{
  const creek=region("Creek",{kind:"debris"}),other=region("Other"),{app,TerrainRegionConfig}=await openForm(creek);
  app.element.ownerDocument.activeElement=app.element.clear;
  await TerrainRegionConfig.DEFAULT_OPTIONS.actions.clear.call(app);
  assert.equal(tag(creek),undefined);assert.equal(app.terrainStatus,"Terrain tag removed.");
  assert.equal(app.element.ownerDocument.activeElement,app.element.clear);
  const renders=app.renders;
  await fire("updateRegion",other);assert.equal(app.renders,renders);
  await fire("updateRegion",creek);assert.equal(app.renders,renders+1);
  await fire("deleteRegion",other);assert.equal(app.closed,0);
  await fire("deleteRegion",creek);assert.equal(app.closed,1);
  assert.deepEqual(hookList,[],"closing removes the form's hooks");
});

test("another GM's change while a draft is open re-renders the form but does not bless the draft (pre-review)",async()=>{
  const creek=region("Creek",{kind:"debris"}),{app,TerrainRegionConfig}=await openForm(creek);
  type(app,{kind:"gravel"});
  creek.source.flags["ballistic-asphalt"].terrain={kind:"water",depthFeet:2};await fire("updateRegion",creek);
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,TERRAIN_CHANGED);assert.deepEqual(tag(creek),{kind:"water",depthFeet:2});
  assert.equal(app.terrainDraft.kind,"gravel","the draft is kept for the GM to review");
  // The refusal showed the Region as it now is, so a second save is deliberate.
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,"");assert.deepEqual(tag(creek),{kind:"gravel"});
});

test("Regions with the same id in two scenes get separate forms (pre-review)",async()=>{
  const {TerrainRegionConfig,terrainFormKey}=await loadApp();
  const here=region("Creek"),there=region("Creek copy");there.id=here.id;there.parent={id:"copy"};
  assert.notEqual(terrainFormKey(here),terrainFormKey(there));
  const first=TerrainRegionConfig.open(here);await first.rendering;foundry.applications.instances.set(first.id,first);
  const second=TerrainRegionConfig.open(there);await second.rendering;
  assert.notEqual(second,first);assert.equal(second.region,there);
});

test("a pending save marks the form busy and locks its controls until the write settles (pre-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek),gate=deferred(),update=creek.update;
  creek.update=async data=>{await gate.promise;return update(data);};
  type(app,{kind:"water",depthFeet:"1.25"});
  const saving=TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.element.busy.attributes["aria-busy"],"true");assert.equal(app.element.status.textContent,"Saving terrain…");
  assert.equal(app.element.inputs.kind.disabled,true);assert.equal(app.element.inputs.depthFeet.disabled,true);assert.equal(app.element.save.disabled,true);assert.equal(app.element.clear.disabled,true);
  assert.equal(app.element.header.disabled,false,"the window's own controls stay usable");
  await app.render();
  assert.equal(app.element.inputs.kind.disabled,true,"a render during the save keeps the lock");
  await TerrainRegionConfig.DEFAULT_OPTIONS.actions.clear.call(app);
  gate.resolve();await saving;
  assert.deepEqual(tag(creek),{kind:"water",depthFeet:1.25},"the second request was ignored, not queued");
  assert.equal(app.element.save.disabled,false);assert.equal(app.element.inputs.kind.disabled,false);assert.equal(app.element.busy.attributes["aria-busy"],undefined);
  creek.update=async()=>{throw new Error("You lack permission to update this Region.");};
  type(app,{kind:"rubble"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,"You lack permission to update this Region.");
  assert.equal(app.element.save.disabled,false,"controls unlock after a rejected write too");
});

test("a saved kind this version does not know stays selected, so saving cannot clear it (pre-review)",async()=>{
  const odd=region("Odd",{kind:"quicksand"});
  const view=terrainRegionFormView({source:odd.toObject(true),isGM:true});
  assert.deepEqual(view.options.filter(option=>option.selected),[{value:"quicksand",label:"Unrecognised kind: quicksand",selected:true}]);
  assert.match(view.ignored,/^Movement ignores the saved tag: /);
  assert.equal(view.problem,await refusal(odd,terrainFormData({kind:"quicksand"})));
  assert.ok(view.problem.startsWith("Terrain was not set: "));
  assert.deepEqual(tag(odd),{kind:"quicksand"});
});

test("a shape changed while the tag is being written is reported as a conflict, not a confirmed save (pre-review)",async()=>{
  const creek=region("Creek"),update=creek.update;
  creek.update=async data=>{const result=await update(data);creek.source.shapes=[ellipse];return result;};
  await assert.rejects(configureTerrainRegion(creek,{kind:"debris"},gm),error=>error.message===TERRAIN_CHANGED);
});

test("a refused draft's error clears when the GM corrects it; a conflict stays (pre-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek);
  type(app,{kind:"water"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.match(app.terrainError,/^Terrain was not set: /);
  type(app,{depthFeet:"1"});
  assert.equal(app.terrainError,"");assert.equal(app.element.error.textContent,"");
  app.terrainError=TERRAIN_CHANGED;for(const listener of app.element.listeners.input)listener();
  assert.equal(app.terrainError,TERRAIN_CHANGED);
});

test("another user's change that lands during a save is reported, and the next save is decided afresh (pre-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek),update=creek.update;
  creek.update=async data=>{await fire("updateRegion",creek,{},{},"other-gm");return update(data);};
  type(app,{kind:"debris"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,TERRAIN_OVERLAPPED);
  creek.update=update;
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,"");assert.deepEqual(tag(creek),{kind:"debris"});
});

test("the snapshot takes effect only when the controls showing it are in place (pre-review)",async()=>{
  const creek=region("Creek",{kind:"debris"}),{app,TerrainRegionConfig}=await openForm(creek),gate=deferred();
  // Another GM's change re-renders the form; the old controls are still shown while it renders.
  app.replacing=()=>gate.promise;
  creek.source.flags["ballistic-asphalt"].terrain={kind:"rubble"};
  const rendering=fire("updateRegion",creek,{},{},"other-gm");
  type(app,{kind:"gravel"});
  const saving=TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  app.replacing=null;gate.resolve();await saving;await rendering;
  assert.equal(app.terrainError,TERRAIN_CHANGED);assert.deepEqual(tag(creek),{kind:"rubble"});
});

test("saved tags compare by content, not key order (pre-review)",async()=>{
  const ditch=region("Ditch");
  ditch.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(ditch.source,path,value);const saved=ditch.source.flags["ballistic-asphalt"].terrain;ditch.source.flags["ballistic-asphalt"].terrain={hasRamp:saved.hasRamp,widthFeet:saved.widthFeet,kind:saved.kind};return ditch;};
  await configureTerrainRegion(ditch,{kind:"ditch",widthFeet:3},gm);
  const snapshot=terrainTagRecord(ditch);ditch.source.flags["ballistic-asphalt"].terrain={kind:"ditch",widthFeet:3,hasRamp:false};
  assert.equal(terrainTagRecord(ditch),snapshot);
});

test("a draft started while a newer render is prepared keeps its original base, and its edit survives the render (agent-review)",async()=>{
  const creek=region("Creek",{kind:"debris"}),{app,TerrainRegionConfig}=await openForm(creek),gate=deferred();
  // Another GM's change starts a render while there is no draft; its controls arrive late.
  app.replacing=()=>gate.promise;
  creek.source.flags["ballistic-asphalt"].terrain={kind:"rubble"};
  const rendering=fire("updateRegion",creek,{},{},"other-gm");
  // The GM edits the old controls before they are replaced.
  type(app,{kind:"gravel"});
  app.replacing=null;gate.resolve();await rendering;await app.rendering;
  assert.equal(app.element.inputs.kind.value,"gravel","the visible edit is put back");
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,TERRAIN_CHANGED,"the draft was made against the older Region");
  assert.deepEqual(tag(creek),{kind:"rubble"});
  // The refusal showed the Region as it now is; saving again is deliberate.
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,"");assert.deepEqual(tag(creek),{kind:"gravel"});
});

test("focus is not pulled back when the GM moved to another window during the save (agent-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek),gate=deferred(),update=creek.update;
  creek.update=async data=>{await gate.promise;return update(data);};
  type(app,{kind:"debris"});
  const doc=app.element.ownerDocument,elsewhere={};
  doc.activeElement=app.element.save;
  const saving=TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  doc.activeElement=elsewhere;gate.resolve();await saving;
  assert.equal(doc.activeElement,elsewhere);assert.deepEqual(tag(creek),{kind:"debris"});
});

test("the form's own write is recognised by its operation; any other update during the save is an overlap, even by the same GM (pre-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek),update=creek.update;
  // Foundry calls updateRegion for the form's own write, with the operation it was given.
  creek.update=async(data,options={})=>{const result=await update(data);await fire("updateRegion",creek,data,options,"gm");return result;};
  type(app,{kind:"debris"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,"");assert.deepEqual(tag(creek),{kind:"debris"});
  // The same GM's other operation (a collision, another browser tab) lands during the save.
  creek.update=async(data,options={})=>{await fire("updateRegion",creek,{},{},"gm");const result=await update(data);await fire("updateRegion",creek,data,options,"gm");return result;};
  type(app,{kind:"rubble"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,TERRAIN_OVERLAPPED);
  // Removal carries the operation too.
  creek.update=async(data,options={})=>{const result=await update(data);await fire("updateRegion",creek,data,options,"gm");return result;};
  await TerrainRegionConfig.DEFAULT_OPTIONS.actions.clear.call(app);
  assert.equal(app.terrainError,"");assert.equal(tag(creek),undefined);
});

test("a form closed during its save still watches for overlaps and reports a failure by notification (pre-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek),gate=deferred();
  creek.update=async()=>{await gate.promise;throw new Error("You lack permission to update this Region.");};
  type(app,{kind:"debris"});
  const saving=TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  await app.close();
  assert.ok(hookList.some(hook=>hook.name==="updateRegion"),"still watching while the write is pending");
  const renders=app.renders;
  gate.resolve();await saving;
  assert.deepEqual(notices,["Ballistic Asphalt terrain (Creek): You lack permission to update this Region."]);
  assert.equal(app.renders,renders,"a closed form is not reopened");assert.deepEqual(hookList,[]);
});

test("another user's change clears an earlier success message (pre-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek);
  type(app,{kind:"debris"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainStatus,"Terrain saved: Debris.");
  creek.source.flags["ballistic-asphalt"].terrain={kind:"rubble"};await fire("updateRegion",creek,{},{},"other-gm");await app.rendering;
  assert.equal(app.terrainStatus,"");assert.equal(app.element.status.textContent,"");
});

test("an overlapping write that wins is reported as an overlap, and the next save is decided afresh (pre-review)",async()=>{
  const creek=region("Creek"),{app,TerrainRegionConfig}=await openForm(creek),update=creek.update;
  // Another GM's write lands after the form's, so the read-back finds theirs.
  creek.update=async(data,options={})=>{const result=await update(data);await fire("updateRegion",creek,data,options,"gm");creek.source.flags["ballistic-asphalt"].terrain={kind:"rubble"};await fire("updateRegion",creek,{},{},"other-gm");return result;};
  type(app,{kind:"debris"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,TERRAIN_OVERLAPPED);assert.deepEqual(tag(creek),{kind:"rubble"});
  creek.update=update;type(app,{kind:"debris"});
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(app.terrainError,"");assert.deepEqual(tag(creek),{kind:"debris"});
});

test("tagging an obstacle without a complete elevation range requires a positive height",async()=>{
  for(const data of [{kind:"fixedObstacle",dp:20},{kind:"fixedObstacle",wall:"low",dp:80},{kind:"crashBarrier"}]) {
    const doc=region("Wall"),view=values=>terrainRegionFormView({source:doc.source,isGM:true,values:{...data,...values}});
    assert.equal(view({}).needsHeight,true);
    assert.match(view({}).problem,/obstacle height/);
    await assert.rejects(configureTerrainRegion(doc,data,gm),/obstacle height/);
    assert.match(view({heightFeet:"0"}).problem,/positive/);
    const draft=view({heightFeet:"8.5"});
    assert.equal(draft.problem,"");
    await configureTerrainRegion(doc,terrainFormData({kind:data.kind,...draft.values}),gm);
    assert.deepEqual(tag(doc),{...data,heightFeet:8.5});
    const snapshot=terrainTagRecord(doc);
    doc.source.elevation={bottom:2,top:12};
    await assert.rejects(configureTerrainRegion(doc,data,gm,{snapshot}),{message:TERRAIN_CHANGED});
    assert.equal(view({}).needsHeight,false);
    assert.equal(view({heightFeet:0}).problem,"");
    assert.equal(view({heightFeet:0}).values.heightFeet,"");
    await configureTerrainRegion(doc,data,gm);
    assert.deepEqual(tag(doc),data);
  }
});

test("tag heights complete a lone bottom or top, with full Region ranges taking precedence",()=>{
  assert.deepEqual(obstacleRange({bottom:3},5),{bottom:3,top:8});
  assert.deepEqual(obstacleRange({top:2},5),{bottom:-3,top:2});
  assert.deepEqual(obstacleRange({bottom:3,top:18},5),{bottom:3,top:18});
  assert.deepEqual(obstacleRange({bottom:3,top:3},5),{bottom:3,top:8});
  assert.equal(obstacleRange({top:2}),null);
});

test("selecting No terrain and saving removes the tag via null, validation edits announce via the shared live region, and template uses the single live-region pattern",async()=>{
  const creek=region("Creek",{kind:"debris"}),{app,TerrainRegionConfig}=await openForm(creek);
  assert.equal(app.element.status.textContent,"","initial render does not spam the live announcer");
  type(app,{kind:"water"});
  assert.deepEqual([app.element.problem.textContent,app.element.status.textContent],Array(2).fill("Terrain was not set: Water depth (feet) must be a positive number."));
  type(app,{kind:""});
  assert.deepEqual([app.element.problem.textContent,app.element.status.textContent],["",""]);
  await TerrainRegionConfig.DEFAULT_OPTIONS.form.handler.call(app,{preventDefault(){}});
  assert.equal(tag(creek),undefined);
  assert.equal(app.terrainStatus,"Terrain tag removed.");
  assert.equal(app.terrainError,"");
  type(app,{kind:"water"});type(app,{depthFeet:"1"});
  assert.deepEqual([app.element.problem.textContent,app.element.status.textContent],["","Terrain tag removed."]);
  assert.equal(app.terrainDomScope?.disposed,false);
  await app.close();
  assert.equal(app.terrainDomScope,null);

  const {readFile}=await import("node:fs/promises");
  const template=await readFile(new URL("../templates/terrain-region-config.hbs",import.meta.url),"utf8");
  assert.doesNotMatch(template,/<output\b/i);
  assert.match(template,/data-terrain-problem>\{\{view\.problem\}\}<\/p>/);
  assert.equal((template.match(/aria-live="polite"/g)??[]).length,1,"exactly one polite live region");
  assert.equal((template.match(/role="alert"/g)??[]).length,1,"exactly one urgent alert region");
  assert.match(template,/data-terrain-status data-sheet-announcer role="status" aria-live="polite"/);
  assert.match(template,/data-terrain-error data-sheet-alert role="alert"/);
});
