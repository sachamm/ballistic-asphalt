// SPDX-License-Identifier: GPL-3.0-only
import {resetSecretSpeedStore} from "../../module/services/secret-speed-store.mjs";
import {execute,encounter,phaseKey} from "../../module/services/gameplay.mjs";
import {watchCounterEdits} from "../../module/services/evening-out.mjs";
import {legacyRules} from "../../module/rules/profiles.mjs";
import {RULESET_SETTING,RULESET_CONFIGURED_SETTING,DELUXE_FIRE_TABLE_SETTING} from "../../module/rules/ruleset.mjs";
export const documents=new Map();export let saved;let carried={},phaseDebris={},operations={},worldRulesetValue="classic-2014",worldRulesetConfigured=true,worldDeluxeFireTable=false;export let scene;export let hooks;let sequence=0;
export function setSaved(value){saved=structuredClone(value);}
export function setRuleset(value){worldRulesetValue=value;}
export function setRulesetConfigured(value){worldRulesetConfigured=Boolean(value);}
export function setDeluxeFireTable(value){worldDeluxeFireTable=Boolean(value);}
export const gm={id:"gm",isGM:true};export const owner={id:"owner",isGM:false};export const observer={id:"observer",isGM:false};
// Collects the executing client's GM notices (reasons kept out of public reports) until the next reset.
export const gmNotices=()=>{const list=[];ui.notifications.warn=text=>list.push(text);return list;};
export class ForcedReplacement {constructor(value){this.value=value;}}
// Foundry's operator that removes a key in an update.
export class ForcedDeletion {}
// Every document double here saves through these, as Foundry 14.371 saves (checked against the installed core for #186): a
// dot in an object key starts a nested object, at any depth, inside a list and under ForcedReplacement too. An object
// merges into the one already saved, so a key left out stays; a list or any other value replaces it.
const plainObject=value=>value!==null&&typeof value==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
export function expandKeys(value) {
  if(value instanceof ForcedReplacement)return new ForcedReplacement(expandKeys(value.value));
  if(Array.isArray(value))return value.map(expandKeys);
  if(!plainObject(value))return value;
  const out={};
  for(const [key,inner] of Object.entries(value)) {
    const keys=key.split(".");let target=out;
    for(const part of keys.slice(0,-1))target=target[part]!==null&&typeof target[part]==="object"?target[part]:target[part]={};
    target[keys.at(-1)]=expandKeys(inner);
  }
  return out;
}
function mergeInto(target,key,value) {
  if(value instanceof ForcedDeletion){delete target[key];return;}
  if(value instanceof ForcedReplacement){target[key]=structuredClone(value.value);return;}
  if(!plainObject(value)){target[key]=structuredClone(value);return;}
  const merged=plainObject(target[key])?structuredClone(target[key]):{};
  for(const [inner,entry] of Object.entries(value))mergeInto(merged,inner,entry);
  target[key]=merged;
}
export function mergePath(object,path,value) {
  const keys=path.split(".");let target=object;
  for(const key of keys.slice(0,-1))target=target[key]??={};
  mergeInto(target,keys.at(-1),expandKeys(value));
}
// A whole update, path by path: its own keys are paths. Use this or mergePath for any new document double.
export function saveAsFoundry(document,update){for(const [path,value] of Object.entries(update))mergePath(document,path,value);}
// A record as Foundry creates it.
const created=data=>structuredClone(expandKeys(data));
export class Collection extends Array {
  get contents(){return [...this];} get size(){return this.length;} get(id){return this.find(item=>item.id===id);}
}
// Narrow doubles for the public stock Token scalar-cleaning API. Installed-core
// equivalence is checked separately; these are not source-rule oracles.
export class NumberField {
  constructor(){Object.assign(this,{integer:true,positive:false,required:true,nullable:false,readonly:false,gmOnly:false});}
  clean(value){return Math.round(value);}
  validate(value){return Number.isFinite(value)&&Number.isInteger(value)?undefined:{unresolved:true};}
}
export class AngleField {
  constructor(){Object.assign(this,{integer:false,positive:false,required:true,nullable:false,readonly:false,gmOnly:false,normalize:true,min:0,max:360});}
  clean(value){const angle=value%360;return angle<0?angle+360:angle;}
  validate(value){return Number.isFinite(value)&&value>=0&&value<360?undefined:{unresolved:true};}
}
const positionFields={x:new NumberField(),y:new NumberField(),rotation:new AngleField()};
class TokenDocument {static schema={getField:key=>positionFields[key]};}
export class RegionDocument {
  constructor({hidden=false}={}){this.id=`r${++sequence}`;this.parent=scene;this.hidden=hidden;this.behaviors=new Collection();this.attachment={token:null};this.restriction={enabled:false};this.source={behaviors:[],attachment:{token:null},restriction:{enabled:false},_shapeConstraints:null};}
  toObject(){return structuredClone(this.source);}
  // As a Foundry document, its flags are read from its source.
  get flags(){return this.source?.flags;}
  set flags(value){this.source={...this.source,flags:value};}
  includedInLevel(){return true;}
  async _handleEvent(){}
}
// Native-boundary adapter: ordinary calls preserve their supplied path. Focused
// tests inject explicit constraints; this stub is not evidence about Foundry.
class Token {
  constructor(document){this.document=document;this.scene=document.parent;}
  createTerrainMovementPath(path){return path.map(point=>({...point}));}
  constrainMovementPath(path){return this.constraint??[path.map(point=>({...point})),false];}
  measureMovementPath(){return {cost:0};}
  _getMovementCostFunction(){return cost=>cost;}
}
export class Document {
  constructor(type,name,system){this.id=`d${++sequence}`;this.uuid=`Actor.${this.id}`;this.type=type;this.name=name;this.documentName="Actor";this.system=created(system);this.items=new Collection();this.apps={};documents.set(this.uuid,this);}
  testUserPermission(user,level){return user.isGM||user.id==="owner"||level==="OBSERVER";}
  // Foundry's batch: every embedded change is checked before any applies.
  async update(update){
    const replace=update.items instanceof ForcedReplacement,rows=replace?update.items.value:update.items??[];
    const changed=[],added=[];
    for(const row of rows){
      const {_id,...change}=row;
      if(!_id&&row.type&&row.name){added.push(row);continue;}
      const item=this.items.get(_id);if(!item)throw new Error(`No item ${_id}`);
      changed.push([item,change]);
    }
    for(const [path,value]of Object.entries(update))if(path!=='items')mergePath(this,path,value);
    if(replace)for(const item of this.items.contents)if(!rows.some(row=>row._id===item.id))this.items.splice(this.items.indexOf(item),1);
    for(const [item,change] of changed)saveAsFoundry(item,change);
    if(added.length)await this.createEmbeddedDocuments("Item",added);
    return this;
  }
  toObject(){return {_id:this.id,name:this.name,type:this.type,system:structuredClone(this.system),flags:structuredClone(this.flags??{})};}
  async createEmbeddedDocuments(type,items,options={}){for(const data of items){const item=new Document(data.type,data.name,{mount:"front",location:"equipment",...data.system});if(options.keepId&&data._id)item.id=data._id;item.flags=created(data.flags??{});item.uuid=`${this.uuid}.Item.${item.id}`;item.parent=this;item.documentName="Item";documents.set(item.uuid,item);this.items.push(item);}return this.items;}
  async updateEmbeddedDocuments(type,updates){for(const update of updates)await this.items.get(update._id).update(Object.fromEntries(Object.entries(update).filter(([key])=>key!=="_id")));}
  async deleteEmbeddedDocuments(type,ids){for(let i=this.items.length-1;i>=0;i--)if(ids.includes(this.items[i].id))this.items.splice(i,1);}
  async getTokenDocument(data={}){const actor=this;return {toObject:()=>({...structuredClone(data),actorId:actor.id,fixtureActor:actor})};}
  getActiveTokens(linked=false){return [...documents.values()].filter(value=>value.documentName==="Token"&&value.actor===this&&(!linked||value.actorLink!==false));}
  // Foundry's Actor#getDependentTokens: this actor's counters on the given scenes, viewed or not.
  getDependentTokens({scenes,linked=false}={}){const list=scenes?[scenes].flat():null;return [...documents.values()].filter(token=>token.documentName==="Token"&&token.actor===this&&(!linked||token.actorLink!==false)&&(!list||list.includes(token.parent)));}
}
export function driver(name){return new Document("driver",name,{health:{value:3,max:3},bodyArmor:{value:0,max:0},driving:0,gunnery:0,computer:0,lastFired:""});}
export function vehicle(name,person){return new Document("vehicle",name,{design:{body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"resistant",armorType:"plastic",wheels:4,budget:0},speed:0,handling:3,handlingClass:3,reflex:0,acceleration:5,topSpeed:100,power:{value:250,max:250},crew:[{actorId:person.id,role:"driver"}],tires:[{label:"Tire 1",corner:"front-left",value:9,max:9}],armor:Object.fromEntries(["front","rear","left","right","top","underbody"].map(side=>[side,{value:20,max:20,metal:0,metalMax:0}])),bedBoxArmor:Object.fromEntries(["front","rear","left","right","top","underbody"].map(side=>[side,{value:0,max:0,metal:0,metalMax:0}])),turnState:{},burning:false,destroyed:false});}
export function token(actor,x,y,rotation){const data={constructor:TokenDocument,id:`t${++sequence}`,documentName:"Token",actorLink:true,actor,parent:scene,x:positionFields.x.clean(x),y:positionFields.y.clean(y),rotation:positionFields.rotation.clean(rotation),width:0.5,height:1,elevation:0,depth:1,shape:4,level:"defaultLevel0000",_movementHistory:[],attachments:{regions:new Set()},rendered:true,movementAction:"walk",movement:{state:"completed",pending:{waypoints:[]}},toObject(){return Object.fromEntries(["x","y","rotation","width","height","elevation","depth","shape","level","_movementHistory"].map(key=>[key,structuredClone(this[key])]));},testUserPermission:user=>actor.testUserPermission(user,"OWNER"),async update(update){for(const [path,value]of Object.entries(update))mergePath(this,path,positionFields[path]?.clean(value)??value);hooks.updateToken?.(this,update);return this;}};data.object=new Token(data);data.uuid=`Scene.scene.Token.${data.id}`;documents.set(data.uuid,data);scene.tokens.push(data);return data;}
export async function gun(actor){await actor.createEmbeddedDocuments("Item",[{name:"Test gun",type:"weapon",system:{kind:"projectile",mount:"front",location:"equipment",weight:150,cost:1000,spaces:1,quantity:1,durability:{value:3,max:3},ammunition:{value:20,max:20},ammoCost:25,ammoWeight:2.5,toHit:7,damage:"1d6",maxRange:100,energyCost:0,fireModifier:0,burnDuration:0,automatic:false,burst:false,lastFired:"",lastTarget:"",sustained:0}}]);return actor.items[0];}
export function command(action,actor,payload={}){
  // The native movement adapter requires its synthetic scene to be viewed.
  if(action==="move"&&!canvas.scene)canvas.scene=scene;
  return execute({action,actorUuid:actor?.uuid,payload:{phase:phaseKey(encounter()),...payload}},gm);
}
export async function retractableGuards(actor,{raised=true}={}) {
  const guards=[];
  for(const corner of ["front-left","front-right"]) {
    await command("preset",actor,{preset:"wheelguard"});const guard=actor.items.at(-1);guards.push(guard);
    await command("configureWheelguard",actor,{itemId:guard.id,corner,plastic:5,metal:0});
  }
  await command("preset",actor,{preset:"guardActuator"});const actuator=actor.items.at(-1);
  await command("configureGuardPair",actor,{itemId:actuator.id,members:guards.map(guard=>guard.id),raised});
  return {guards,actuator};
}
// A gunner's car whose link joins its weapons, dropper and mechanisms, facing a target car.
export async function mixedLinkCar(name,{guns=1,turret=false,turretRaised=false,guardsRaised=true,oil=false,projector=false,linkPreset="weaponLink"}={}) {
  const p=driver(`${name} gunner`),a=vehicle(`${name} car`,p),q=driver(`${name} target pilot`),b=vehicle(`${name} target`,q);
  p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a,q,b);
  const {guards,actuator}=await retractableGuards(a,{raised:guardsRaised});
  let popup=null;if(turret){await command("preset",a,{preset:"popup1"});popup=a.items.at(-1);await command("configureTurret",a,{itemId:popup.id,raised:turretRaised});}
  const weapons=[];for(let i=0;i<guns;i++){await gun(a);weapons.push(a.items.at(-1));}
  if(projector){await command("preset",a,{preset:"spikeProjector"});weapons.push(a.items.at(-1));}
  let dropper=null;if(oil){await command("preset",a,{preset:"oil"});dropper=a.items.at(-1);}
  await command("preset",a,{preset:linkPreset});const link=a.items.at(-1);await command("configureLink",a,{itemId:link.id,members:[...weapons.map(w=>w.id),...(dropper?[dropper.id]:[]),actuator.id,...(popup?[popup.id]:[])]});
  await command("build",a);
  const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;await command("start");
  return {a,p,b,link,weapon:weapons[0],weapons,dropper,actuator,popup,guards,source,target};
}
export async function boardingFixture({harness=true}={}) {
  const p=driver("Boarding crew"),a=vehicle("Car",p);p.system.pedestrian={pace:"stationary"};game.actors.push(p,a);
  const car=token(a,400,400,0),foot=token(p,375,425,0);canvas.scene=scene;
  await command("preset",a,{preset:"safetySeat"});const seat=a.items.at(-1);await command("configureSeat",a,{itemId:seat.id,person:p.id,harness});await command("build",a);await command("start");foot.x=375;foot.y=425;
  return {p,a,car,foot,seat,payload:{targetUuid:car.uuid,side:"left"}};
}
export async function phases(count){let report;for(let i=0;i<count;i++)report=await command("next");return report;}
export function roadDrawing(data) {
  const drawing={id:`road${++sequence}`,...created(data),
    getFlag(scope,key){return this.flags?.[scope]?.[key];},
    async setFlag(scope,key,value){saveAsFoundry(this,{flags:{[scope]:{[key]:value}}});},
    async update(update){saveAsFoundry(this,update);return this;}};
  scene.drawings.push(drawing);return drawing;
}

const lookupHooks=new Map();
// Runs `hook` (awaited) once, the next time the command path looks up `uuid`.
export function beforeLookup(uuid,hook){lookupHooks.set(uuid,hook);}
// A journal entry as GM-only storage reads it: flags, and ownership by level.
export class JournalDocument {
  constructor(data){Object.assign(this,created(data));this.id=`j${++sequence}`;this.flags??={};}
  getFlag(scope,key){return this.flags[scope]?.[key];}
  async update(update){saveAsFoundry(this,update);return this;}
  async delete(){const index=game.journal.indexOf(this);if(index>=0)game.journal.splice(index,1);return this;}
}
// Foundry's FIFO semaphore (common/utils/semaphore.mjs): add(fn) runs fn after the ones before it.
class Semaphore {
  constructor(max=1){this.max=max;this.queue=Promise.resolve();}
  add(fn,...args){const run=this.queue.then(()=>fn(...args));this.queue=run.catch(()=>{});return run;}
}
let hitIds=0,operationIds=10000000;
export function resetGameplay(options={}){
  resetSecretSpeedStore();
  const hasRuleset=Boolean(options&&typeof options==="object"&&Object.hasOwn(options,"ruleset"));
  const ruleset=hasRuleset?options.ruleset:"classic-2014";
  const rulesetConfigured=options?.rulesetConfigured??true;
  const deluxeFireTable=options?.deluxeFireTable??false;
  documents.clear();sequence=0;carried={};phaseDebris={};operations={};
  worldRulesetValue=ruleset;worldRulesetConfigured=rulesetConfigured;worldDeluxeFireTable=deluxeFireTable;
  saved={active:false,id:"",turn:1,phase:1,pending:[],participants:[],...(ruleset!==undefined?{rules:{...legacyRules(),options:{},informationMode:"public",ruleset}}:{})};
  globalThis.CONST={TOKEN_SHAPES:{RECTANGLE:4}};
  globalThis.foundry={documents:{RegionDocument},canvas:{placeables:{Token}},data:{fields:{NumberField,AngleField},operators:{ForcedReplacement,ForcedDeletion}},utils:{deepClone:structuredClone,Semaphore,randomID:length=>length===16?`hit${++hitIds}`:length===20?`operation${++operationIds}`:"duel",escapeHTML:value=>value,fromUuidSync:uuid=>documents.get(uuid)}};
  globalThis.game={user:gm,users:{activeGM:gm,get:id=>[gm,owner,observer].find(user=>user.id===id)},actors:new Collection(),settings:{get:(scope,key)=>key==="carriedObstacles"?structuredClone(carried):key==="phaseDebris"?structuredClone(phaseDebris):key==="personalOperations"?structuredClone(operations):key===RULESET_SETTING?worldRulesetValue:key===RULESET_CONFIGURED_SETTING?worldRulesetConfigured:key===DELUXE_FIRE_TABLE_SETTING?worldDeluxeFireTable:saved,set:async(scope,key,value)=>{const text=value===undefined?undefined:JSON.parse(JSON.stringify(value));if(key==="carriedObstacles")carried=text;else if(key==="phaseDebris")phaseDebris=text;else if(key==="personalOperations")operations=text;else if(key===RULESET_SETTING)worldRulesetValue=text;else if(key===RULESET_CONFIGURED_SETTING)worldRulesetConfigured=text;else if(key===DELUXE_FIRE_TABLE_SETTING)worldDeluxeFireTable=text;else saved=text;},register:()=>{}},ballisticAsphalt:{},journal:new Collection()};
  // Foundry's batch over world actors: every id is looked up before anything is saved.
  globalThis.Actor={implementation:{updateDocuments:async updates=>{const rows=updates.map(({_id,...change})=>{const actor=game.actors.get(_id);if(!actor)throw new Error(`No actor ${_id}`);return [actor,change];});for(const [actor,change] of rows)await actor.update(change);return rows.map(([actor])=>actor);}}};
  globalThis.JournalEntry={create:async data=>{const entry=new JournalDocument(data);game.journal.push(entry);return entry;}};
  scene={id:"scene",grid:{size:100,distance:15},tokens:new Collection(),drawings:new Collection(),regions:new Collection(),levels:new Map([["defaultLevel0000",{}]]),testUserPermission:(user,level)=>Boolean(user)&&level==="LIMITED"};
  scene.createEmbeddedDocuments=async(type,records,options={})=>type==="Region"?records.map(record=>{const region=new RegionDocument();if(record._id&&options.keepId)region.id=record._id;region.documentName="Region";region.name=record.name;region.source=created(record);scene.regions.push(region);return region;}):type==="Token"?records.map(({fixtureActor,x,y,width,height,hidden,actorLink,rotation=0})=>Object.assign(token(fixtureActor,x,y,rotation),{width,height,hidden,actorLink})):records.map(roadDrawing);
  scene.updateEmbeddedDocuments=async(type,updates)=>{for(const {_id,...change} of updates)await scene.tokens.get(_id).update(change);};
  scene.deleteEmbeddedDocuments=async(type,ids)=>{
    if(type==="Region"){for(const id of ids){const found=scene.regions.find(region=>region.id===id);if(found)scene.regions.splice(scene.regions.indexOf(found),1);}return;}
    if(type==="Token"){for(const id of ids){const found=scene.tokens.find(token=>token.id===id);if(found){documents.delete(found.uuid);scene.tokens.splice(scene.tokens.indexOf(found),1);}}return;}
    for(let i=scene.drawings.length-1;i>=0;i--)if(ids.includes(scene.drawings[i].id))scene.drawings.splice(i,1);
  };
  globalThis.canvas={ready:true,scene:null};globalThis.CONFIG={queries:{},Token:{movement:{actions:{walk:{teleport:false,measure:true,walls:"move",deriveTerrainDifficulty:null,getCostFunction:()=>cost=>cost}}}},Canvas:{polygonBackends:{sight:{testCollision:()=>false}}}};
  lookupHooks.clear();
  // A test can run one async step before a document is next looked up (beforeLookup).
  globalThis.fromUuid=async uuid=>{const hook=lookupHooks.get(uuid);if(hook){lookupHooks.delete(uuid);await hook();}return documents.get(uuid);};
  hooks={};globalThis.Hooks={on:(name,callback)=>{hooks[name]=callback;}};
  watchCounterEdits();
  globalThis.ui={notifications:{error:()=>{}}};
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const match=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);const values=match?Array(Number(match[1])).fill(Math.min(3,Number(match[2]))):[];this.total=match?values.reduce((a,b)=>a+b,0)+Number(match[3]??0):Number(this.formula);this.dice=values.length?[{results:values.map(result=>({result,active:true}))}]:[];return this;}};
}
