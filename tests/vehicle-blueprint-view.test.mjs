// SPDX-License-Identifier: GPL-3.0-only
// The Vehicle Blueprint window (UI/UX Workbench spec §4.3, §5.1–§5.3, #979): the owner's page, the Public Exterior that is
// given nothing private, its commands, and what is dropped the moment inspection is taken away.
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,documents,owner,gm,vehicle} from "./support/gameplay-fixture.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {effectiveWorkshopAccess} from "../module/services/workshop-access.mjs";
import {blueprintPublicView,blueprintView,placeText,spacesText} from "../module/sheets/view-models/blueprint-view-vm.mjs";
import {buildPublicVehicleVM} from "../module/sheets/view-models/public-vehicle-vm.mjs";
import {buildVehicleSchematicVM} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";

const STRINGS=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
const lookup=key=>key.split(".").reduce((at,part)=>at?.[part],STRINGS);
const t=(key,data={})=>{
  const value=lookup(key);
  assert.equal(typeof value,"string",`${key} has a text`);
  return value.replace(/\{(\w+)\}/g,(match,name)=>{assert.ok(name in data,`${key} is given ${name}`);return data[name];});
};
const template=name=>readFileSync(new URL(`../templates/vehicle-blueprint-${name}.hbs`,import.meta.url),"utf8");
const part=(id,kind,system={},type="component")=>({id,name:`${id} name`,type,system:{kind,location:"equipment",mount:"front",spaces:0,weight:10,durability:{value:2,max:2},...system}});
const own=({design={},items=[],system={},...extra}={})=>{
  const record={name:"Car",system:{design:{body:"midsize",crew:1,...design},...system}},vm=extra.vm??buildVehicleSchematicVM({vehicle:record,items});
  return blueprintView({t,sheetId:"bp",name:"Car",bodyName:"Body",vm,items,fittings:[],crewName:id=>`person ${id}`,access:effectiveWorkshopAccess({initialized:true,ownership:"OWNER"}),workshopOpen:false,gm:false,encounterActive:false,initialized:true,
    paid:{stock:[],log:[],mechanics:[],mechanic:"",tools:"basic",refusal:""},clear:null,deploy:{refusal:""},...extra});
};
const outside=(design,items=[],near=false,system={})=>blueprintPublicView({t,sheetId:"bp",bodyName:"Body",vm:buildPublicVehicleVM({vehicle:{name:"Car",system:{design,...system}},items,state:{},seesDecoysOverride:near})});
const bay=(view,key)=>view.bays.find(row=>row.key===key);

test("every body has both pages, with every place, bay and note in words",()=>{
  for(const body of Object.keys(BODIES)) {
    const view=own({design:{body}}),open=outside({body});
    assert.ok(view.facings.length&&view.svg.startsWith("<svg"),body);assert.equal(new Set(view.facings.map(row=>row.label)).size,view.facings.length,`${body}: each facing has its own name`);
    assert.ok(open.places.length,body);assert.equal(view.crates===null,!buildVehicleSchematicVM({vehicle:{system:{design:{body}}}}).interiorOrderOffered,body);
    for(const face of view.facings)assert.ok(!view.svg||view.svg.includes(`data-facing="${face.key}"`),`${body}: the list and the picture show the same facings`);
  }
  assert.equal(placeText(t,"bus40","rear"),"Back");assert.equal(placeText(t,"cabOverEngine","rear"),"Bed back");assert.equal(placeText(t,"midsize","rearLeft"),"Rear left corner");
  // Left over from another body: named as it was there, and never as a bare key.
  assert.equal(placeText(t,"midsize","leftBack"),"Back left");assert.equal(placeText(t,"cabOverEngine","deck"),"Deck");assert.equal(placeText(t,"midsize","cabBack"),"Cab back");assert.equal(placeText(t,"midsize","nowhere"),"Place not recorded");
});

test("exact fractions are shown with words beside them, and sixths only where thirds meet halves",()=>{
  assert.deepEqual(spacesText(t,1/3),{text:"1/3",speech:"one-third of a space"});assert.deepEqual(spacesText(t,3),{text:"3",speech:"3 spaces"});
  const third=part("third","rocket",{spaces:1/3},"weapon"),half=part("half","rocket",{spaces:.5},"weapon"),whole=part("whole","laser",{spaces:2},"weapon");
  const mixed=bay(own({items:[third,half,whole]}),"facing:front").bar.segments;assert.deepEqual(mixed.map(row=>row.ticks.length),[2,3,0]);
  assert.deepEqual(bay(own({items:[third,whole]}),"facing:front").bar.segments.map(row=>row.ticks.length),[0,0]);
  const interior=bay(own({items:[whole]}),"interior");assert.ok(interior.bar.segments.some(row=>row.builtIn));
  const width=interior.bar.segments.reduce((sum,row)=>sum+row.grow,0)+interior.bar.free;assert.ok(Math.abs(width-Number(interior.text.split(" / ")[1]))<0.01,"the bar is as long as the limit");
  const over=bay(own({items:[part("big","laser",{spaces:40},"weapon")]}),"interior");assert.match(over.over,/over the limit/);assert.ok(over.bar.segments.some(row=>row.over));
});

test("a place says when it has no limit, needs a host or holds nothing",()=>{
  const vm=buildVehicleSchematicVM({vehicle:{system:{design:{body:"midsize"}}}}),pool={...vm.pools.find(row=>row.poolId==="facing:front"),used:0,contributingItems:[],refusalReasons:[]};
  const text=extra=>bay(own({vm:{...vm,pools:[{...pool,...extra}]}}),"facing:front").text;
  assert.match(text({exempt:true,limit:null}),/^No facing limit/);assert.equal(text({applicable:false,exempt:false,limit:null}),"Requires host weapon");assert.equal(text({exempt:false,applicable:true,limit:0}),"0 spaces — cannot mount here");assert.equal(text({used:null}),"Not available");
});

test("fittings without space are numbered, attachments sit under their host, and crates name who and what is inside",()=>{
  const items=[part("radio","radio"),part("gun","laser",{spaces:1,weaponCover:"component",stabilized:true},"weapon")],view=own({items,system:{crew:[{actorId:"p1",role:"driver"}]},design:{interiorOrder:undefined}});
  assert.deepEqual(view.rail.map(row=>[row.badge,row.id]),[["01","radio"]]);assert.ok(!view.bays.some(row=>row.items.some(item=>item.id==="radio")),"listed once");
  assert.deepEqual(bay(view,"facing:front").items[0].hosts.map(row=>row.label),["Weapon cover","Weapon stabilizer"]);
  assert.ok(view.crates.some(row=>row.items.some(item=>item.name==="Driver: person p1")));
});

test("sub-boards have six facings of their own, and the inspector follows the chosen Item or facing",()=>{
  const cycle=own({design:{body:"cycleHeavy",sidecar:"heavySidecar"},system:{sidecar:{attached:false}},selected:{kind:"facing",key:"sidecar:front"}});
  assert.equal(cycle.facings.length,2);assert.equal(cycle.boards[0].facings.length,6);assert.equal(cycle.boards[0].note,"Jettisoned");assert.equal(cycle.inspector.heading,"Sidecar Front");assert.ok(cycle.boards[0].facings[0].selected);
  const truck=own({design:{body:"cabOverEngine",bed:"open",bedBox:true}});assert.equal(truck.boards[0].key,"bedBox");assert.equal(truck.boards[0].facings.length,6);
  const items=[part("gun","laser",{spaces:1,toHit:6,damage:"3d6",ammunition:{value:4,max:10}},"weapon")],picked=own({items,selected:{kind:"item",id:"gun"},arc:{svg:"<svg>",text:"Arc"}});
  assert.equal(picked.inspector.heading,"gun name");assert.ok(picked.inspector.facts.some(row=>row.label==="Ammunition"&&row.value==="4 of 10"));assert.equal(picked.inspector.arc.text,"Arc");
  const ids=[...picked.facings,...picked.bays.flatMap(row=>row.items),...picked.rail].map(row=>row.domId);assert.equal(new Set(ids).size,ids.length);for(const id of ids)assert.match(id,/^bp-/);
});

test("paid armor lists what is left and the last attempts, and only a GM between encounters may clear a record",()=>{
  const stock=[{stockId:"s1",facing:"front",layer:"metal",remainingPoints:4,totalPoints:6,purchaseCost:90},{stockId:"s2",section:"sidecar",facing:"rear",layer:"plastic",remainingPoints:1,totalPoints:1}],log=[{operation:"repair"},{operation:"installArmor",success:true,appliedPoints:3,total:9,threshold:7,minutes:60},{operation:"installArmor",success:false,total:3,threshold:7,minutes:60}];
  const paid={stock,log,mechanics:[{id:"m",name:"Mo"}],mechanic:"m",tools:"mini",refusal:""},view=extra=>own({paid,...extra}).paid;
  assert.equal(view().rows[0].text,"Front, metal armor: 4 of 6 points left to fit, paid $90");assert.match(view().rows[1].text,/^Sidecar Rear/);assert.match(view().attempts[0],/^Failed/);assert.equal(view().attempts.length,2);
  assert.equal(view().mayInstall,true);assert.equal(own({paid:{...paid,refusal:"No"}}).paid.mayInstall,false);assert.equal(own({paid:{...paid,mechanics:[]}}).paid.mayInstall,false);
  assert.equal(view().rows[0].mayClear,false);assert.equal(view({gm:true}).rows[0].mayClear,true);assert.equal(view({gm:true,encounterActive:true}).rows[0].mayClear,false);
  assert.equal(own({initialized:false}).paid,null);assert.equal(own({initialized:false,paid}).paid.rows.length,2,"a reset build keeps its waiting armor in sight");
});

test("the Workshop badge follows the policy, and only the GM has a lock to turn",()=>{
  const badge=(input,extra={})=>own({access:effectiveWorkshopAccess({initialized:true,ownership:"OWNER",...input}),...extra}).workshop;
  assert.equal(badge({}).badge,"ok");assert.equal(badge({policy:"campaign-locked"}).badge,"warn");assert.equal(badge({encounterActive:true}).badge,"warn");assert.equal(badge({policy:"campaign-locked"}).toggle,null);
  const locked={policy:"campaign-locked",role:"gm"};assert.equal(badge(locked,{gm:true}).toggle.label,"Open Workshop");assert.equal(badge(locked,{gm:true,workshopOpen:true}).toggle.label,"Relock Workshop");
});

// --- What anyone may see ----------------------------------------------------------------------------------------------------
const PAIRS=[["ramplate","decoyRamplate"],["turret","fakeTurret",{mount:"turret"}],["bodyBlades","fakeBlades"],["wheelguard","wheelguard",{guardCorner:"front-left"},{guardFake:true}],["wheelHub","wheelHub",{guardCorner:"rear-right"},{guardFake:true}]];
test("S5: a real part and its imitation give the same page, far or near, but for the decoy mark on a fake port within an inch",()=>{
  const design={body:"midsize"},rocket=part("r","projectile",{repairClass:"rocket"},"weapon"),fake=part("f","fakeWeapon",{portClass:"rocket"});
  for(const near of [false,true])for(const [real,copy,system={},extra={}] of PAIRS)
    assert.deepEqual(outside(design,[part("a",real,system),rocket],near),outside(design,[part("b",copy,{...system,...extra}),rocket],near),`${real}, ${near?"near":"far"}`);
  assert.deepEqual(outside(design,[rocket]),outside(design,[fake]));assert.deepEqual(outside(design,[rocket],true).ports,outside(design,[rocket]).ports);
  const near=outside(design,[rocket,fake],true),far=outside(design,[rocket,fake]);assert.deepEqual(near.ports.map(row=>row.decoy).sort(),[false,true]);
  assert.deepEqual({...near,svg:"",ports:near.ports.map(row=>({...row,decoy:false}))},{...far,svg:""});
});

test("the public page is given no Item, space, total, crew or command, and its template has none",()=>{
  const page=outside({body:"van"},[part("secret","radio"),part("cargo","rocket",{location:"cargo"},"weapon")],true,{armor:{front:{value:7,max:9}},crew:[{actorId:"p1",role:"driver"}]}),text=JSON.stringify(page);
  assert.deepEqual(Object.keys(page).sort(),["destroyed","extras","fittings","known","name","places","ports","sheetId","summary","svg"]);
  assert.doesNotMatch(text,/secret|cargo name|p1|7\/9|"id"|spaces|weight/i);
  const source=template("public");assert.doesNotMatch(source,/<button|data-action|data-item-id|bays\b.*each|rail|crate|totals|openCatalogue/i);assert.equal([...source.matchAll(/tabindex=/g)].length,1);
});

test("both templates keep the window rules",()=>{
  for(const name of ["view","public"]) {
    const source=template(name);
    assert.match(source.split("\n")[0],/SPDX-License-Identifier: GPL-3\.0-only/);assert.doesNotMatch(source,/<output|currentColor|#[0-9a-f]{6}/i);
    assert.equal([...source.matchAll(/data-sheet-announcer/g)].length,1);assert.equal([...source.matchAll(/data-sheet-alert/g)].length,1);
    for(const [,key] of source.matchAll(/localize ['"]([\w.]+)['"]/g))assert.equal(typeof lookup(key),"string",key);
    for(const [tag] of source.matchAll(/<(?:button|select)\b[^>]*>/g))assert.match(tag,/data-keyboard-focus="true"/);
    for(const [,style] of source.matchAll(/style="([^"]*)"/g))assert.match(style,/^flex-grow: \{\{[\w.]+\}\}$/);
  }
});

// --- The window -------------------------------------------------------------------------------------------------------------
// A stand-in for Foundry's window that draws as it does: one drawing at a time, "not rendered" while it draws, options,
// context, templates (awaited), then the page is replaced. Without `force` a closed window isn't drawn.
let gate=null;
class Page {
  constructor(name,context){this.dataset={applicationPart:name};this.context=context;this.announcer={textContent:"",replaceWith:line=>{this.announcer=line;}};this.alert={textContent:"",replaceWith:line=>{this.alert=line;}};}
  remove(){this.root.pages=this.root.pages.filter(page=>page!==this);}
}
class Root {
  pages=[];dataset={};ownerDocument=null;listeners=[];
  addEventListener(type,listener,options){this.listeners.push({type,listener,options});}
  contains(node){return node==="inside";}
  querySelectorAll(selector) {
    if(selector.startsWith("[data-application-part="))return this.pages.filter(page=>selector.includes(`"${page.dataset.applicationPart}"`));
    if(selector==="[data-application-part]")return [...this.pages];
    return this.pages.flatMap(page=>[page.announcer,page.alert]);
  }
  querySelector(selector){const [page]=this.pages;return page?selector.includes("announcer")?page.announcer:selector.includes("alert")?page.alert:null:null;}
}
const windows=new Set();
afterEach(()=>{for(const app of windows)app._disposeLifecycle();windows.clear();});
class Base {
  constructor(){windows.add(this);}
  static DEFAULT_OPTIONS={};
  rendered=false;element=new Root();parts={};renders=0;submits=0;
  get id(){return "bp";}
  get isEditable(){return this.document.testUserPermission(game.user,"OWNER");}
  _canRender(){if(!this.document.testUserPermission(game.user,"OBSERVER"))throw new Error("private");}
  _configureRenderOptions(options){this.descriptors=this._configureRenderParts(options);options.parts??=Object.keys(this.descriptors);}
  _configureRenderParts(){return {...this.constructor.PARTS};}
  async _prepareContext(){return {document:this.document};}
  _replaceHTML(result){for(const [name,page] of Object.entries(result)){page.root=this.element;this.element.pages=[...this.element.pages.filter(old=>old.dataset.applicationPart!==name),page];}}
  async _onRender(){}
  queue=Promise.resolve();
  _next(task){return this.queue=this.queue.then(task,task);}
  render(options={}){return this._next(()=>this._draw({...options}));}
  async _draw(options) {
    if(!this.rendered&&!options.force)return this;
    if(this._canRender(options)===false)return this;
    this._configureRenderOptions(options);
    const context=await this._prepareContext(options),result=Object.fromEntries(options.parts.map(name=>[name,new Page(name,context)]));
    this.rendered=false;if(gate)await gate;
    this._replaceHTML(result,this.element,options);this.rendered=true;this.renders++;
    await this._onRender(context,options);
    return this;
  }
  async submit(){this.submits++;}
  close(){return this._next(()=>{this.rendered=false;this.element=null;return this;});}
}
const settle=async()=>{for(let turn=0;turn<6;turn++)await new Promise(setImmediate);};
globalThis.foundry??={};
const applications=foundry.applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class,DialogV2:{}},sheets:{ActorSheetV2:Base,ItemSheetV2:Base},instances:new Map()};
const {VEHICLE_REFIT_SHEET,VehicleBlueprintSheet}=await import("../module/sheets/vehicle-blueprint.mjs");
const {refreshRefitNotice}=await import("../module/sheets/record-sheet.mjs");
const {workshopCoordinator}=await import("../module/sheets/workshop-coordinator.mjs");
const act=(app,name,dataset={})=>VehicleBlueprintSheet.DEFAULT_OPTIONS.actions[name].call(app,{},{dataset});
let level,fired;
const LEVELS={OBSERVER:2,OWNER:3};
beforeEach(()=>{
  resetGameplay();gate=null;level=3;fired=new Map();foundry.applications=applications;applications.instances.clear();
  game.i18n={localize:key=>t(key),format:(key,data)=>t(key,data)};
  globalThis.fromUuidSync=uuid=>documents.get(uuid)??null;
  let next=0;
  globalThis.Hooks={...Hooks,on:(event,callback)=>{fired.set(event,[...fired.get(event)??[],callback]);return ++next;},off(){}};
});
const fire=(event,...args)=>{for(const callback of fired.get(event)??[])callback(...args);};
async function open(user=owner) {
  game.user=user;
  const actor=vehicle("Car",driver("Pat"));actor.testUserPermission=(who,asked)=>who.isGM||level>=(LEVELS[asked]??asked);game.actors.push(actor);
  const app=new VehicleBlueprintSheet();app.document=actor;await app.render({force:true});
  return {app,actor,page:()=>app.element.pages.map(row=>row.dataset.applicationPart)};
}

test("the sheet is a 920 by 720 vehicle window, the default with a legacy alternative, and redrawn when a GM comes or goes",async()=>{
  assert.deepEqual(VehicleBlueprintSheet.DEFAULT_OPTIONS.position,{width:920,height:720});
  const main=readFileSync(new URL("../ballistic-asphalt.mjs",import.meta.url),"utf8");assert.match(main,/VehicleBlueprintSheet, \{\s*types: \["vehicle"\], makeDefault: true, label: "BA\.Blueprint\.Title"/);assert.match(main,/BallisticActorSheet, \{\s*types: \["vehicle"\], makeDefault: false/);
  const {app}=await open();assert.equal(app[VEHICLE_REFIT_SHEET],true);
  const before=app.renders;assert.equal(refreshRefitNotice([app],!app._gmConnected),1);await settle();assert.equal(app.renders,before+1);assert.equal(refreshRefitNotice([app],app._gmConnected),0);
});

test("an owner gets the owner's page and an observer only the public one, whichever part is asked for",async()=>{
  const {app,page}=await open();assert.deepEqual(page(),["view"]);
  level=2;const seen=await open();assert.deepEqual(seen.page(),["public"]);
  await seen.app.render({parts:["view"]});assert.deepEqual(seen.page(),["public"]);
  assert.deepEqual(Object.keys(seen.app.element.pages[0].context),["view"],"no document, Items or editing flags beside the view");
  assert.equal(app._canDragStart(),false);assert.equal(app._canDragDrop(),false);
});

test("losing inspection removes the owner's page at once, even in a drag, and leaves the public one",async()=>{
  const {app,actor,page}=await open();
  let closed=0,hidden=0;foundry.applications.instances.set("item",{rendered:true,document:{documentName:"Item",parent:actor},close(){closed++;}});
  game.tooltip={element:"inside",deactivate(){hidden++;}};
  app._selected={kind:"facing",key:"front"};app._paid={tools:"garage"};app._clear={stock:"s"};app._status="Private words";app.element.pages[0].announcer.textContent="Private words";const line=app.element.pages[0].announcer;
  workshopCoordinator.lockTarget(actor.uuid);assert.equal(workshopCoordinator.startDrag(actor.uuid,"laser",{setData(){}}),true);
  const before=app.renders;await app.render();assert.equal(app.renders,before,"an ordinary redraw waits for the drag");
  level=2;fire("updateActor",actor);
  assert.deepEqual(page(),[],"before anything is awaited");assert.equal(line.textContent,"");assert.equal(hidden,1);assert.equal(closed,1);assert.equal(workshopCoordinator.dragFor(actor.uuid),null);assert.equal(workshopCoordinator.targetUuid,"");
  assert.deepEqual([app._selected,app._paid,app._clear,app._status],[null,{},null,""]);
  await settle();assert.deepEqual(page(),["public"]);assert.doesNotMatch(JSON.stringify(app.element.pages[0].context),/Private words/);assert.equal(app.submits,0);
  level=3;fire("updateActor",actor);await settle();assert.deepEqual(page(),["view"],"and it comes back with the right");
});

test("losing sight closes the window without saving, on a change of the record or of the user",async()=>{
  for(const event of ["updateActor","updateUser"]) {
    level=3;fired.clear();const {app,actor,page}=await open();
    level=0;fire(event,event==="updateActor"?actor:owner);assert.deepEqual(page(),[]);await settle();
    assert.equal(app.rendered,false);assert.equal(app.element,null);assert.equal(app.submits,0);
  }
});

test("a counter with its own copy of the vehicle loses the page with the vehicle it was copied from, or with a change of its own",async()=>{
  for(const event of ["updateActor","updateToken"]) {
    level=3;fired.clear();game.user=owner;
    const actor=vehicle("Car",driver("Pat")),token={uuid:"Scene.s.Token.t"};actor.testUserPermission=(who,asked)=>level>=(LEVELS[asked]??asked);
    Object.defineProperties(actor,{uuid:{value:`${token.uuid}.Actor.${actor.id}`},isToken:{value:true},token:{value:token}});
    const app=new VehicleBlueprintSheet();app.document=actor;await app.render({force:true});const page=()=>app.element.pages.map(row=>row.dataset.applicationPart);assert.deepEqual(page(),["view"]);
    level=2;fire("updateToken",{uuid:"Scene.s.Token.other"});assert.deepEqual(page(),["view"],"another counter is not this one");
    fire(event,event==="updateActor"?{id:actor.id,uuid:`Actor.${actor.id}`,type:"vehicle"}:token);assert.deepEqual(page(),[]);await settle();assert.deepEqual(page(),["public"]);
  }
});

test("a page being drawn when the right goes is never shown, and a late answer is dropped",async()=>{
  const {app,actor,page}=await open();let release;
  gate=new Promise(done=>{release=done;});const drawing=app.render({force:true});await settle();
  level=2;fire("updateActor",actor);gate=null;release();await drawing;await settle();assert.deepEqual(page(),["public"]);
  // Losing sight while it is being drawn closes it all the same.
  const other=await open();gate=new Promise(done=>{release=done;});void other.app.render();await settle();level=0;fire("updateActor",other.actor);gate=null;release();await settle();assert.equal(other.app.element,null);level=2;
  // The same without any hook having run: the page is checked again as it is put in.
  level=3;fire("updateActor",actor);await settle();gate=new Promise(done=>{release=done;});const second=app.render({force:true});await settle();
  level=2;gate=null;release();await second;await settle();assert.deepEqual(page(),["public"]);
  level=3;fire("updateActor",actor);await settle();let answer;const running=app._run(()=>new Promise(done=>{answer=done;}));await settle();assert.equal(app._busy,true);
  level=2;fire("updateActor",actor);await settle();answer("Late private answer");await running;await settle();
  assert.equal(app._status,"");assert.equal(app._busy,false);assert.ok(!JSON.stringify(app.element.pages.map(row=>[row.context,row.announcer.textContent])).includes("Late private"));
});

test("an answer that comes while the window is being redrawn still ends the wait and is shown",async()=>{
  const {app}=await open();let answer,release;const running=app._run(()=>new Promise(done=>{answer=done;}));await settle();
  gate=new Promise(done=>{release=done;});void app.render();await settle();assert.equal(app.rendered,false);answer("Done.");await settle();gate=null;release();await running;await settle();
  assert.equal(app._busy,false);assert.equal(app.element.pages[0].context.view.busy,false);assert.equal(app.element.pages[0].context.view.status,"Done.");
});

// The requester's side of a GM query, answered here.
function answering(reply) {
  const sent=[];
  globalThis.ChatMessage={create:async data=>({id:"m",...data})};
  game.users.activeGM=Object.assign(gm,{active:true,query:async(name,data)=>{sent.push(data);return reply(data);}});
  return sent;
}
test("fitting paid armor sends the record, mechanic and tools, and a viewer can send nothing",async()=>{
  const {app}=await open(),sent=answering(()=>({status:"complete",text:"Fitted 3 points."}));
  const pat=driver("Mo");game.actors.push(pat);app._paid={mechanic:pat.id,tools:"mini"};
  await act(app,"installArmor",{stock:"s1"});assert.deepEqual(sent[0].payload,{stock:"s1",person:pat.id,tools:"mini"});assert.equal(app._status,"Fitted 3 points.");assert.equal(app.element.pages[0].announcer.textContent,"Fitted 3 points.");
  level=2;app._checkAccess();await settle();await act(app,"installArmor",{stock:"s1"});await act(app,"deployToken");await act(app,"selectFacing",{facing:"front"});
  assert.equal(sent.length,1);assert.equal(app._selected,null);
});

test("a GM looks at a paid record before clearing it, and with no answer the same request is sent again",async()=>{
  const {app,actor}=await open(gm);actor.system.service={armorStock:[{stockId:"s1",facing:"front",layer:"plastic",remainingPoints:2,totalPoints:3,purchaseCost:30}],log:[]};
  let reply={status:"unconfirmed",text:"No answer."};const sent=[];app._ask=async(action,payload)=>{sent.push([action,payload]);if(reply.status!=="complete")throw Object.assign(new Error(reply.text),{unconfirmed:reply.status==="unconfirmed"});return reply.text;};
  await act(app,"confirmClearArmor");assert.equal(sent.length,0);
  await act(app,"previewClearArmor",{stock:"s1"});assert.equal(sent.length,0);assert.match(app.element.pages[0].context.view.paid.clear.text,/2 of 3 points/);
  await act(app,"confirmClearArmor");assert.equal(app.element.pages[0].alert.textContent,"No answer.");assert.ok(app._clear);
  reply={status:"complete",text:"Cleared."};await act(app,"confirmClearArmor");assert.equal(app._clear,null);assert.deepEqual(sent[0],sent[1]);assert.equal(sent[0][1].confirm,true);assert.ok(sent[0][1].operationId&&sent[0][1].baseActorVersion);
  await act(app,"previewClearArmor",{stock:"gone"});assert.match(app.element.pages[0].alert.textContent,/Choose one pending/);
});

test("the GM opens and relocks the Workshop; a counter's place needs a valid saved build",async()=>{
  const {app,actor}=await open(gm);
  await act(app,"toggleWorkshop");assert.equal(actor.flags["ballistic-asphalt"].workshopOpen,true);await act(app,"toggleWorkshop");assert.equal(actor.flags["ballistic-asphalt"].workshopOpen,false);
  const vm={totals:{valid:true}};app._gmConnected=true;actor.system.initialized=true;assert.equal(app._deployRefusal(false,vm),"");
  actor.system.initialized=false;assert.match(app._deployRefusal(false,vm),/Build a valid design/);actor.system.initialized=true;assert.match(app._deployRefusal(false,{totals:{valid:false}}),/Build a valid design/);
  actor.isToken=true;assert.match(app._deployRefusal(false,vm),/Actors list/);
});
