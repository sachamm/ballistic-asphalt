// SPDX-License-Identifier: GPL-3.0-only
// Synthetic contexts for the system's windows: the Vehicle Blueprint, item
// sheets, Driver Hub, Tactical Bar, tool windows and chat cards. Like
// fixtures.mjs, everything here is invented for layout and style checks; no
// rule is evaluated and nothing is evidence of game behavior.
import {buildSideElevation} from "../../module/sheets/view-models/side-elevation-vm.mjs";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../../module/data/personal-equipment.mjs";
import {INSTALLABLE_PRESETS} from "../../module/data/equipment.mjs";
import {PUBLICATIONS} from "../../module/rules/publications.mjs";
import {catalogueView,takesFuse} from "../../module/sheets/view-models/catalogue-vm.mjs";
import {blueprintPublicView,blueprintView} from "../../module/sheets/view-models/blueprint-view-vm.mjs";
import {buildPublicVehicleVM} from "../../module/sheets/view-models/public-vehicle-vm.mjs";
import {blueprintEditView,designFields,designPatch} from "../../module/sheets/view-models/blueprint-edit-vm.mjs";
import {BlueprintDraft} from "../../module/sheets/blueprint-draft.mjs";
import {buildVehicleSchematicVM} from "../../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {arcInsetSvg,wireframeFittings} from "../../module/sheets/blueprint-svg.mjs";
import {effectiveWorkshopAccess} from "../../module/services/workshop-access.mjs";
import {gearView,hubTabs,teamView} from "../../module/sheets/view-models/driver-hub-vm.mjs";
import {practiceArena} from "../../module/sheets/view-models/practice-vm.mjs";
import {pendingCard,resultCard,refusalCard} from "../../module/services/chat-cards.mjs";
import {rulesetContext,rulesetSetupView} from "../../module/sheets/ruleset-view.mjs";
import {halfMoveChoice} from "../../module/sheets/movement-inputs.mjs";
import {moveInputs} from "../../module/sheets/tactical-bar-inputs.mjs";
import {computeRow1Folding} from "../../module/sheets/tactical-bar-layout.mjs";
import {DRIVER_CONTEXTS} from "./fixtures.mjs";

const id=key=>`fw-${String(key).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}`;
const LONG="This explanation is deliberately long so that wrapping, clipping and reflow are exercised at narrow widths and at high zoom without any horizontal scrolling.";
const LONG_ID="Actor.syntheticIdentifier0123456789.Item.anotherSyntheticIdentifier0123456789";
const options=(...labels)=>labels.map((label,index)=>({value:`v${index}`,label,selected:index===0}));
const RECORD_SHEET="sheet ballistic-asphalt record-sheet";

// What every item sheet shows.
const item=({editable=true,...extra}={})=>({
  editable,gm:true,name:"Synthetic component with a fairly long name",profileLabel:"Classic profile (synthetic)",notes:"Synthetic notes.\nSecond line.",rulesReference:"Synthetic reference",
  groups:[
    {label:"Statistics",fields:[{label:"Cost ($)",name:"system.cost",type:"number",value:1000,min:0,step:1},{label:"Weight (lb)",name:"system.weight",type:"number",value:150,min:0,step:1},{label:"Spaces with a long label",name:"system.spaces",type:"number",value:1,min:0,step:1},{label:"Locked during an encounter",name:"system.locked",type:"number",value:1,min:0,step:1,locked:true}]},
    {label:"Durability",fields:[{label:"Damage points",name:"system.durability.value",type:"number",value:3,min:0,step:1},{label:"Maximum",name:"system.durability.max",type:"number",value:3,min:0,step:1}]},
    {label:"Details",fields:[{label:"Damage",name:"system.damage",type:"text",value:"1d6"},{label:"Automatic",name:"system.automatic",type:"checkbox",value:true}]}
  ],
  ...extra
});

const FAKE_PORTS=()=>options("Small-bore projectile","Large-bore projectile","Dropped liquid","Rocket");
function itemWindow(type,mode,extra={}) {
  const weapon=type==="weapon",editable=mode!=="observer",locked=mode==="encounter";
  return {template:"item-sheet.hbs",classes:RECORD_SHEET+" ba-item-sheet",form:true,width:520,context:()=>{
    const view=item({editable,gm:mode==="GM",sheetId:id(type+"-"+mode),encounterActive:locked,resourcesLocked:locked,
      parentLabel:weapon?"Open Vehicle Blueprint":"Open Driver Hub",weapon,hostLocked:locked||!editable,
      host:{name:"Primary rifle",hasSelection:true,options:options("Primary rifle","Spare rifle"),command:"attachBayonet"},
      itemFlags:[{name:"onSidecar",label:"Mount on sidecar",checked:false},...(weapon?[{name:"sponson",label:"Sponson mount",checked:true}]:[])]});
    if(weapon&&editable&&!locked)view.configurations=[{key:"loadGrenadeLauncher",label:"Replace grenade load",
      hint:"Separate grenades with commas.",fields:[{key:"magazineId",label:"Feed",options:options("Feed 1","Feed 2")},{key:"rounds",label:"Rounds in firing order"}]},
      {key:"configureWeaponCover",label:"Fit or remove cover",fields:[{key:"fitted",label:"Cover fitted",checkbox:true}]}];
    view.groups[0].fields.push({label:"Mount",name:"system.mount",value:"front",options:options("Front","Back turret","Legacy mount")});
    view.groups[2].fields.pop();
    for(const group of view.groups)for(const field of group.fields){field.display=field.value;field.locked=Boolean(locked||field.locked);}
    if(weapon)Object.assign(view,{burstReference:"1 inch",magazines:[{number:1,value:3,max:10,selected:true}]});
    else if(editable)Object.assign(view,{aerodynamicItem:true,aeroMaterials:options("Plastic","Fireproof"),aeroMetal:true,bodyPriced:true,bodyPrice:{weight:42,cost:550},hardwareStatus:"Installed"});
    else Object.assign(view,{wornArmorItem:true,personalFullLoad:true});
    return {...view,...extra};
  }};
}

const fightAwards=()=>({
  reports:options("1. Synthetic arena: Red car, Blue car","2. A road with a long name: Red car, Blue car, Green car"),
  fight:{id:"synthetic",scene:"Synthetic arena with a long name",road:true,showChance:true,chance:2,winner:"Winner: Red car.",counted:`The TV crew roll was 2. ${LONG}`,
    kinds:options("Arena event","Road fight"),seen:options("By the TV crew roll","Seen","Not seen"),
    vehicles:["Red car","Blue car with a fairly long name"].map((name,index)=>({index,name,side:index?"":"friendly",results:options("Still in the fight","Beaten: can neither move nor fire"),credits:options("Nobody","Red car")})),
    people:["Ann","Bob"].map((name,index)=>({index,name,side:"",foot:index===1,open:index===1,totals:"prestige +5, +4 general, +2 Driving, 1 confirmed kill",
      lines:[{ref:"combat|1",kept:true,text:"Entered combat: +1 prestige"},{ref:"kill|1",kept:false,text:`Beat Blue car. ${LONG}`}],
      results:options("Still in the fight","Downed"),credits:options("Nobody","Red car"),fates:options("Alive","Ordinary combat death"),
      judged:[{key:"bravery",label:"Conspicuous bravery (+2 general)",fixed:true,max:2,value:2},{key:"mission",label:"Completing a mission or adventure (5 to 15 general)",fixed:false,max:15,value:5}],
      table:1,tableMax:3,adjust:{prestige:0,general:-1,specific:0,skills:options("Driving","Gunnery")}}))}
});

const terrain=({pending=false}={})=>({
  ids:Object.fromEntries(["heading","saved","ignored","kind","problem","heightFeet","depthFeet","widthFeet","hasRamp","immovable","dp","wall","collapseAt","dm","climb","climbFeet","angle","direction","steep","bankHint","downhill","slopeMph","steepSideways","slopeHint","climbGrade","climbHeight","ceilingDp","status","error"].map(key=>[key,id(`terrain-${key}`)])),
  regionName:"Synthetic region with a long name",pending,status:"Saved.",error:"The terrain tag could not be saved. Try again.",
  view:{needsHeight:true,saved:"Saved terrain: a ditch 10 feet wide with a ramp.",ignored:`One saved value was ignored. ${LONG}`,problem:"Enter a width of 0 feet or more.",
    options:options("No terrain","Road shoulder surface","Water","Ditch","Loose obstacle","Fixed obstacle","Ramp","Curb","Crash barrier","Banked turn","Slope","Something to climb","Dense wet woods","Light brush","Road hole","Pool or pit edge","Shootable ceiling"),
    show:{building:true,water:true,ditch:true,obstacle:true,fixedObstacle:true,ramp:true,shoulder:true,curb:true,crashBarrier:true,banked:true,slope:true,climb:true,woods:true,brush:true,hole:true,pit:true,ceiling:true},
    values:{heightFeet:15,depthFeet:2,widthFeet:10,hasRamp:true,immovable:false,dp:80,collapseAt:15,wallOptions:options("Not a wall","Low wall","Heavy wall","Building footprint"),dmOptions:options("1 (default)","2","1/2"),climbOptions:options("Not climbable","Tree","Hard building"),climbFeet:15,angle:30,direction:90,steep:true,downhill:180,slopeMph:5,steepSideways:true,climbGradeOptions:options("Choose a grade","Tree","Hard building"),climbHeight:30,ceilingDp:5}}
});

// The chat cards the system writes, built by its own card builder (services/chat-cards.mjs): one finished report
// of each kind, a refusal, an interrupted request and a waiting one, inside a stand-in for the chat log.
// Foundry's own message markup is not reproduced.
const card=(content,author)=>`<li class="chat-message message" data-host><header class="message-header" data-host><h4 class="message-sender" data-host>${author}</h4></header><div class="message-content" data-host>${content}</div></li>`;
const chat=()=>`<ol class="chat-log" data-audit-root data-host style="list-style:none;margin:0;padding:0.5rem;">${[
  card(resultCard({summary:`Synthetic car fires at Opponent: 2d6 = 7 against 9 (miss). ${LONG}`,details:["To hit 7, range -1, target speed -1.",`Reference: Actor.${LONG_ID}`]},{action:"attack",timing:"Turn 3, phase 2"}),"Synthetic GM"),
  card(resultCard(`Synthetic car moves straight 1 inch at 40 mph. ${LONG}`,{action:"move"}),"Synthetic GM"),
  card(resultCard(["First line of a phase report.",`Second line: Actor.${LONG_ID}`],{action:"next"}),"Synthetic GM"),
  card(resultCard("Synthetic car hits Opponent: a t-bone on the front at 40 mph.",{action:"collision"}),"Synthetic GM"),
  card(resultCard(["A synthetic power plant has dried out.","A second synthetic power plant has dried out."],{variant:"service"}),"Synthetic GM"),
  card(refusalCard(`The phase has changed; refresh before advancing. ${LONG}`),"Synthetic player"),
  card(refusalCard(`attack: the GM's client stopped while it resolved this request. ${LONG}`,{interrupted:true}),"Synthetic player"),
  card(pendingCard("personalAttack"),"Synthetic player")
].join("")}</ol>`;

const participantDrawer=()=>({
  sheetId:id("participant-drawer"),
  heading:"Turn order",
  phaseLabel:"Turn 1 · Phase 2",
  nextOwedMover:{uuid:"Actor.red",tokenUuid:"Scene.s.Token.red",name:"Red car"},
  blocker:{
    id:"next-phase-blocker",
    summary:"Red car still has movement to resolve. The GM may explicitly waive it.",
    actionable:true,
    action:"openMove",
    actionLabel:"Open move",
    hasDetails:true,
    expanded:false,
    items:[
      {summary:"Red car still has movement to resolve."},
      {summary:`Blue car with a fairly long name still has movement to resolve. ${LONG}`}
    ]
  },
  showHiddenNotice:true,
  hiddenNotice:"GM is resolving an action first.",
  rows:[
    {position:1,uuid:"Actor.red",tokenUuid:"Scene.s.Token.red",name:"Red car",metaLabel:"50 mph",statusLabel:'Owed 1"',isActive:true,isTargeted:false,owesMovement:true},
    {position:2,uuid:"Actor.blue",tokenUuid:"Scene.s.Token.blue",name:"Blue car with a fairly long name",metaLabel:"30 mph",statusLabel:'Owed 0.5"',isActive:false,isTargeted:true,owesMovement:true}
  ],
  emptyMessage:"No participants in turn order."
});

const tacticalBar=()=>({
  sheetId:id("tactical-bar"),active:true,isGM:true,mode:"move",isDesktop:true,
  specializedGroups:[{label:"Scenario and race",rows:[{key:"race",label:"Start race",fields:[
    {key:"regionId",label:"Finish line",options:[{value:"line",label:"East gate"}]},
    {key:"laps",label:"Laps",value:1,min:1,step:1},{key:"tieBreak",label:"Break ties",checkbox:true}
  ]}]},{label:"Vehicle systems",rows:[{key:"boost",label:"Fire boosters",fields:[
    {key:"ids.booster",label:"Rear booster",checkbox:true}
  ]}]}],
  trayOpen:true,showPanelContainer:true,showTraySection:true,showRestingBarContent:true,
  row1:{
    shortName:"Red car",fullName:"Red car with a fairly long name",
    gateBadge:{clockLabel:"T1·P1 · M",status:"ready",statusLabel:"Move",badgeClass:"ba-badge--info"},
    orderButton:{label:"Order",ariaLabel:"Order — Toggle turn order",expanded:false},
    showGmTrigger:true,gmMenuOpen:false,showPhasePips:true,showWireframe:true,showStatusChip:true,
    phasePips:{
      caption:"at current speed",summary:'P1 1", P2 0", P3 1", P4 0", P5 1" at current speed',
      pips:[1,2,3,4,5].map(p=>({phase:p,dotClass:p%2?"ba-phase-pip__dot--move":"ba-phase-pip__dot--zero",label:`Phase ${p}: ${p%2?1:0}"`}))
    },
    statusChipText:'30 mph · HS 3 · Rem 1"'
  },
  row2:{
    crewTabs:{visibleTabs:[{id:"driver1",tabId:id("tactical-bar-crew-driver1"),name:"Ann",selected:true,tabIndex:0}]},
    verbs:[
      {id:"speed",label:"Speed",traySection:"speed",action:"barOpenTraySection"},
      {id:"move",label:"Move",traySection:"move",action:"barOpenTraySection"},
      {id:"fire",label:"Fire",traySection:"fire",action:"barOpenTraySection",disabled:true,disabledReason:"Complete all movement for this phase before firing."}
    ],
  },
  tray:{
    heading:"Red car",isMove:true,
    move:{
      slots:[
        {id:"straight",label:"Straight",action:"barSelectMoveSlot",selected:true},
        {id:"bend",label:"Bend",action:"barSelectMoveSlot",selected:false}
      ],
      canCommit:true
    }
  },
});

// The Fire tray with one weapon's firing arc switched on and its readout beside the control.
const fireTray=()=>{
  const weapon=(key,name,extra={})=>({id:key,name,ammoLabel:"12/20",mapChips:['Range 6.5" (Read from map)',"Mount: turret"],modifier:{field:"modifier",label:`Exact modifier for ${name}`,value:0,step:1,weaponId:key},canShowArc:true,...extra});
  return {...tacticalBar(),mode:"fire",tray:{heading:"Red car",isFire:true,fire:{available:true,targetLabel:"Blue car with a fairly long name",aim:{parts:options("Body","Tire"),fields:[]},hasWeapons:true,salvo:{},overrides:{},weapons:[
    weapon("gun","Synthetic turret gun with a fairly long name",{arcPressed:true,arcText:`Preview only: the attack itself checks arc, range and line of fire. Synthetic turret gun, turret: at 12 in. the arc covers 270° (45° to 315° clockwise from the nose). ${LONG}`}),
    weapon("oil","Synthetic oil jet",{disabled:true,showReason:true,disabledReason:"Out of ammunition."})]}}};
};

// The Move tray in Deluxe: ten pips, the edition's badge, set maneuvers and the odd-speed half move. The first row folds
// by the width it is drawn at, as in the bar, since ten pips fit only a wide one.
const deluxeTray=({width,viewportPx=1280,rootPx=16,isCompact=false})=>{
  const {visible,showMore}=computeRow1Folding({availableWidthPx:Math.min(width,viewportPx-16),rootPx,isGM:true,phases:10}),shows=name=>visible.includes(name);
  const base=tacticalBar(),phases=[1,2,3,4,5,6,7,8,9,10],choice=halfMoveChoice({speed:35,state:{active:true,id:"e",turn:1,phase:2},ruleset:"deluxe-1985",elected:true});
  return {...base,isCompact,...rulesetContext("deluxe-1985"),row1:{...base.row1,showPhasePips:shows("phasePips"),showWireframe:shows("wireframe"),showStatusChip:shows("statusChip"),showMore,gateBadge:{...base.row1.gateBadge,clockLabel:"T1·P2/10 · M"},
    phasePips:{caption:"at current speed",summary:"Ten phases at current speed",pips:phases.map(p=>({phase:p,dotClass:p%3?"ba-phase-pip__dot--zero":"ba-phase-pip__dot--move",label:`Phase ${p}: ${p%3?0:1}"`}))}},
    tray:{...base.tray,move:{...base.tray.move,halfMoveChoice:choice,inputs:moveInputs({kind:"bend",move:{distance:1,angle:45},deluxe:true})}}};
};

// The Move tray with everything the side view can show, as the bar's own view model draws it.
const sideView=(isCompact=false)=>{
  const at=(kind,from,to,extra={})=>({id:kind+from,kind,from,to,...extra});
  const elevation=buildSideElevation({counter:"t",length:1,reach:3,flight:isCompact?{kind:"heli",feet:45}:null,climbing:null,features:[
    at("slope",-.5,.4,{turn:180}),at("ramp",.7,1.3,{angle:30}),at("water",1.5,2,{depthFeet:2}),at("ditch",2.2,2.6,{widthFeet:6,hasRamp:true}),
    at("ceiling",1,2.4,{heightFeet:20}),at("climb",2.8,3,{climbFeet:12}),at("edge",3.2,3.2,{heightFeet:15,down:true})]});
  const base=tacticalBar();
  return {...base,isCompact,tray:{...base.tray,elevation}};
};

// The Equipment Catalogue draws its own view model over a short list of the system's presets.
const STRINGS=JSON.parse(readFileSync(new URL("../../lang/en.json",import.meta.url),"utf8"));
const t=(key,data={})=>key.split(".").reduce((value,part)=>value?.[part],STRINGS).replace(/\{(\w+)\}/g,(match,name)=>data[name]??match);
const CATALOGUE_PRESETS=Object.fromEntries(Object.entries(PERSONAL_PRESETS).filter(([,preset],index)=>index%16===0||preset.system.kind==="personalGrenade").slice(0,18));
const catalogue=input=>()=>catalogueView({t,sheetId:id(input.name),ruleset:"deluxe-1985",presets:CATALOGUE_PRESETS,publications:new Set(Object.keys(PUBLICATIONS)),delay:0,radioAllowed:true,target:{state:"ready",name:"Synthetic driver with a fairly long name"},...input});
const GRENADE=Object.keys(CATALOGUE_PRESETS).find(key=>takesFuse(PERSONAL_PRESETS[key]));
const vehicleCatalogue=(name,target)=>catalogue({name,target,targetType:"vehicle",
  presets:Object.fromEntries(["gun","gunTraining","heavyCannon","safetySeat","secondPlantCar1","cargoPlantCar1"].map(key=>[key,INSTALLABLE_PRESETS[key]])),
  expanded:new Set(["gun"]),selected:"gunTraining",pinned:["gun","gunTraining"],destinationId:"facing:rear",
  bays:[{value:"facing:rear",label:"Rear"},{value:"cargo",label:"Cargo"}]});
const CATALOGUE={parts:["tabs","search","results","footer"].map(name=>`catalogue-${name}.hbs`),partsClasses:"ba-catalogue",classes:"ballistic-asphalt",form:false,hostSized:true,title:"Equipment Catalogue"};
const queued=(label,status,text="")=>({operationId:label,label,status,text});

// The Vehicle Blueprint draws its own view models over a synthetic vehicle.
const BLUEPRINT={partsClasses:"ba-blueprint",classes:"sheet ballistic-asphalt ba-blueprint-window",form:false,width:1000,title:"Synthetic vehicle"};
const part=(id,name,type,system)=>({id,name,type,system:{location:"equipment",mount:"front",spaces:0,weight:0,durability:{value:2,max:2},...system}});
const BLUEPRINT_ITEMS=[part("gun","Synthetic turret gun with a fairly long name","weapon",{kind:"machineGun",mount:"turret",spaces:1,weight:150,toHit:7,damage:"1d6",ammunition:{value:12,max:20},weaponCover:"component"}),
  part("tube","Synthetic tube","weapon",{kind:"rocket",spaces:1/3,weight:50}),part("half","Synthetic half-space launcher","weapon",{kind:"rocket",spaces:0.5,weight:50}),
  part("turret","Synthetic turret","component",{kind:"turret",mount:"turret",capacity:2,weight:200}),part("fake","Synthetic imitation port","component",{kind:"fakeWeapon",mount:"rear",portClass:"rocket"}),
  part("plate","Synthetic plate","component",{kind:"decoyRamplate"}),part("radio","Synthetic radio with a fairly long name","component",{kind:"radio"})];
const POINTS=Object.fromEntries(["front","rear","left","right","top","underbody","cabBack","leftBack","rightBack","topBack","underbodyBack"].map((face,index)=>[face,{value:[10,5,2,0][index%4],max:10,metal:index%2,metalMax:index%2*2}]));
const STOCK={stockId:"stock1",facing:"front",layer:"plastic",remainingPoints:7,totalPoints:10,purchaseCost:140};
const ARC={arcs:[[-12,-12,0,0,12,-12,0,-16]],blocked:[[-6,10,0,0,6,10]],zone:null,length:1,width:0.5};
const vehicle=design=>({name:LONG_NAME,system:{initialized:true,design:{body:"midsize",crew:1,...design},armor:POINTS,sidecarArmor:design.sidecar?POINTS:{},bedBoxArmor:design.bedBox?POINTS:{},crew:[{actorId:"p1",role:"driver"}]}});
const plainJson=value=>JSON.parse(JSON.stringify(value));
const blueprint=({name,design={},selected=null,gm=true,active=false,clear=false,policy="theatre-of-mind",status="",failed=false})=>()=>{
  const record=vehicle(design),vm=buildVehicleSchematicVM({vehicle:record,items:BLUEPRINT_ITEMS});
  const view=blueprintView({t,sheetId:id(name),ruleset:"deluxe-1985",name:LONG_NAME,bodyName:"Synthetic body",vm,items:BLUEPRINT_ITEMS,selected,arc:selected?.kind==="item"?{svg:arcInsetSvg(ARC),text:LONG}:null,fittings:wireframeFittings({vehicle:record,items:BLUEPRINT_ITEMS}),crewName:()=>"Synthetic driver",
    access:effectiveWorkshopAccess({policy,initialized:true,encounterActive:active,role:{isGM:gm},ownership:"OWNER"}),workshopOpen:false,gm,encounterActive:active,initialized:true,
    paid:{stock:[STOCK],log:[{operation:"installArmor",success:true,appliedPoints:3,total:9,threshold:7,minutes:60}],mechanics:[{id:"p1",name:"Synthetic mechanic with a long name"}],mechanic:"p1",tools:"basic",refusal:active?"Armor is fitted between encounters.":""},
    clear:clear?{entry:STOCK}:null,deploy:{refusal:active?"Place counters between encounters.":""},busy:false,status,failed});
  if(!active){
    const options=[{value:"gun",label:LONG_NAME,selected:true}];
    view.configOpen=true;
    view.configuration=[{key:"synthetic",title:"Configure "+LONG_NAME,open:true,fields:[
      {key:"members",many:true,label:"Connected items",options},{key:"weaponId",select:true,label:"Weapon",options},
      {key:"raised",flag:true,label:"Raised"},{key:"armor",number:true,label:"Armor",value:1,min:0,step:1}]}];
  }
  return plainJson({view});
};
const builder=(step,{review=null,width=920,drag=false,...state}={})=>({...BLUEPRINT,width,parts:["vehicle-blueprint-edit.hbs"],context:()=>{
  const record=vehicle({chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",wheels:4,armorType:"plastic"});
  record.system.service={armorStock:[STOCK]};
  const vm=buildVehicleSchematicVM({vehicle:record,items:[],mode:"edit",activeDrag:drag?{preset:INSTALLABLE_PRESETS.gun}:null});
  return plainJson({view:blueprintEditView({t,sheetId:id("builder-"+step),ruleset:"deluxe-1985",name:LONG_NAME,system:record.system,vm,step,
    crewName:()=>"Synthetic driver",access:effectiveWorkshopAccess({role:{isGM:true}}),publications:new Set(["compendium-2e-1990"]),
    dirty:true,changes:{installs:[{presetKey:"gun",destinationId:"facing:front"}]},review,proposedBody:"pickup",
    usedSpaces:vm.totals.usedSpaces,spaces:vm.totals.spaces,hovered:drag?"facing:front":"",errors:step===6?["Check front armor. "+LONG]:[],...state})});
}});
/**
 * The Builder over a real draft, for the check that works it by keyboard. `change` and `go` do what the sheet's own
 * handlers do with a field and a step button, and `page` is the window as it then stands.
 */
export function builderSession() {
  const record=vehicle({chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",wheels:4,armorType:"plastic"}),sheetId=id("builder-keys");
  record.system.initialized=false;
  const draft=new BlueprintDraft({vehicle:record,items:[]});
  const input=()=>({t,ruleset:"deluxe-1985",system:draft.system,access:effectiveWorkshopAccess({role:{isGM:true}}),publications:new Set(["compendium-2e-1990"])});
  let step=1;
  return {sheetId,
    go(next){step=next;},
    change({key,value,checked}) {
      const fields=input(),spec=designFields(fields).find(row=>row.key===key&&row.step===step&&!row.locked);
      if(!spec||spec.options)throw new Error(`The step has no open number or check box: ${key}`);
      draft.editDesign(designPatch(fields.system.design,spec,spec.flag?checked:value));
    },
    page:()=>({...BLUEPRINT,width:920,parts:["vehicle-blueprint-edit.hbs"],context:()=>{
      const {errors}=draft.validate(),vm=buildVehicleSchematicVM({vehicle:{system:draft.system},items:draft.virtualItems,constructionResult:draft.validate(),mode:"edit"});
      return plainJson({view:blueprintEditView({...input(),sheetId,name:LONG_NAME,vm,step,crewName:()=>"Synthetic driver",dirty:draft.dirty,changes:draft.changes,review:draft.review,usedSpaces:vm.totals.usedSpaces,spaces:vm.totals.spaces,errors})});
    }})};
}
const exterior=({name,near=false})=>()=>plainJson({view:blueprintPublicView({t,sheetId:id(name),bodyName:"Synthetic body",vm:buildPublicVehicleVM({vehicle:vehicle({}),items:BLUEPRINT_ITEMS,state:{known:{}},seesDecoysOverride:near})})});

// The Driver Hub draws its own team view over the Driver contexts of fixtures.mjs.
const HUB={parts:["head","team","gear","health","notes"].map(name=>`driver-hub-${name}.hbs`),partsClasses:"ba-driver-hub",classes:"sheet ballistic-asphalt record-sheet ba-driver-hub-window",form:true,width:820,title:"Synthetic driver"};
const LONG_NAME="Synthetic roadster with a fairly long name";
const HUB_TEAM={driver:{},owner:true,locked:false,mayCreate:true,mayPlace:true,employer:{uuid:"Actor.boss",name:"Synthetic employer"},
  team:[{id:"p2",uuid:"Actor.p2",name:"Synthetic gunner with a long name",owner:true,direct:true,place:"reserved",vehicle:LONG_NAME},{id:"p3",uuid:"Actor.p3",name:"Synthetic mechanic",owner:false,direct:false,place:"foot"}],
  garage:[{id:"v1",uuid:"Actor.v1",name:LONG_NAME,body:"Midsize",destroyed:false,inspect:true,owner:true,handlingClass:3,topSpeed:115,sidecarSeat:false,crew:[{id:"p1",name:"Synthetic driver",role:"driver"},{id:"p2",name:"Synthetic gunner with a long name",role:"gunner"}]},
    {id:"v2",uuid:"Actor.v2",name:"Synthetic hauler",body:"Pickup",destroyed:true,inspect:false,owner:false,exterior:{sidecar:true,known:["Machine gun, front"],fittings:["Ram plate","Turret"]}}],
  people:[{id:"p1",name:"Synthetic driver"},{id:"p2",name:"Synthetic gunner with a long name"}],parentsOf:()=>[{id:"p2",name:"Synthetic gunner with a long name"}],
  linkable:{vehicles:[{id:"Actor.v3",name:"Synthetic cycle"}],drivers:[{id:"Actor.p4",name:"Synthetic passenger"}]},
  repair:{revision:"r1",repairs:[{text:`Synthetic roadster: remove an empty gunner seat. ${LONG}`,allowed:true},{text:"Synthetic mechanic: clear a link to an employer who no longer exists.",allowed:false}],kept:[{personName:"Synthetic driver",vehicleName:LONG_NAME,role:"driver"}]},busy:false,status:"Synthetic gunner is assigned as gunner."};
const hub=({name,tab,from,team={}})=>()=>{
  const context=JSON.parse(JSON.stringify(DRIVER_CONTEXTS[from]())),sheetId=id(name);
  return {...context,hub:{sheetId,driverUuid:"Actor.p1",summary:t("BA.Hub.Summary",{vehicles:2,people:2}),...hubTabs({t,sheetId,tab}),
    gear:gearView({t,load:4,capacity:6,items:[{name:"Synthetic pistol with a long name",quantity:1,worn:false,stored:true},{name:"Synthetic vest",quantity:1,worn:true,stored:false}]}),
    team:JSON.parse(JSON.stringify(teamView({t,sheetId,...HUB_TEAM,...team})))}};
};
const READ_ONLY={editable:false,gm:false};
const observed=(name,tab)=>()=>({...hub({name,tab,from:"character between encounters (GM)",team:{owner:false,repair:null}})(),...READ_ONLY});

// The rules-edition window: the first choice, a change with records it would touch, and one closed by an encounter.
const rulesetSetup=(name,view)=>rulesetSetupView({t:(key,data)=>t(`BA.Ruleset.${key}`,data),sheetId:id(name),current:"deluxe-1985",target:"classic-2014",impact:{checked:12,rows:[],compatible:true},...view});
const RULESET_IMPACT={checked:12,compatible:false,rows:[
  {uuid:"Actor.a",name:"Synthetic vehicle with a fairly long name",type:"vehicle",place:"counter on Synthetic arena",blocked:true,notices:[{code:"disallowed-body",text:'Body "sedan" is not available in Original (Deluxe 1985).'},{code:"derived-stat-drift",text:LONG}]},
  {uuid:"Actor.b",name:"Synthetic character",type:"driver",place:"",blocked:false,notices:[{code:"phase-counter",text:"Resting time is saved as 7 phases. The number stays and will count at 10 phases a turn."}]}]};
const practice=({name,pending=false,status="",error="",arena=null})=>{
  const sheetId=id(name),designs=options("Tarmac Pacer · Midsize · $8,274 · HC 3 · 115 mph","Pewter Pinion · Light cycle · $2,870 · HC 2 · 120 mph");
  return {...rulesetContext("deluxe-1985"),sheetId,practice:{pending,locked:pending,status,error},sides:["First","Second"].map(slot=>({label:t(`BA.Practice.${slot}`),designs,owners:options("Nobody (GM only)","Synthetic player with a long name"),
    slot:slot.toLowerCase(),designInput:`practice${slot}`,ownerInput:`practice${slot}Owner`})),
    arena:arena&&practiceArena({t,scene:{id:"s1",name:"Practice arena"},vehicles:[{uuid:"Actor.a",name:"Amber runner"},{uuid:"Actor.b",name:"Slate runner"}],...arena})};
};

export const WINDOWS={
  "vehicle blueprint: family and body":builder(1),
  "vehicle blueprint: proposed changes, narrow":builder(1,{width:320,review:{retained:["Synthetic gun"],removed:["Synthetic fitting"],remapped:[{field:"wheels",from:6,to:4}],unresolved:[LONG]}}),
  "vehicle blueprint: chassis and plant":builder(2),
  "vehicle blueprint: crew":builder(3),
  "vehicle blueprint: armor, narrow":builder(4,{width:320}),
  "vehicle blueprint: equipment, valid and invalid drop targets":builder(5,{drag:true}),
  "vehicle blueprint: validation":builder(6),
  "vehicle blueprint: a save the GM did not confirm":builder(6,{failed:true,status:LONG,recovery:{label:"Synthetic recovery",text:LONG,retry:true,finish:true}}),
  "vehicle blueprint: equipment, closed to changes":builder(5,{blocked:LONG}),
  "vehicle blueprint: view":{...BLUEPRINT,parts:["vehicle-blueprint-view.hbs"],context:blueprint({name:"blueprint-view",selected:{kind:"item",id:"gun"}})},
  "vehicle blueprint: view, clearing a paid record, narrow":{...BLUEPRINT,width:420,parts:["vehicle-blueprint-view.hbs"],context:blueprint({name:"blueprint-narrow",design:{body:"cabOverEngine",bed:"open",bedBox:true},selected:{kind:"facing",key:"bedBox:front"},clear:true,policy:"campaign-locked",failed:true,status:LONG})},
  "vehicle blueprint: view in an encounter":{...BLUEPRINT,parts:["vehicle-blueprint-view.hbs"],context:blueprint({name:"blueprint-encounter",design:{body:"cycleHeavy",sidecar:"heavySidecar"},gm:false,active:true})},
  "vehicle blueprint: public exterior":{...BLUEPRINT,parts:["vehicle-blueprint-public.hbs"],context:exterior({name:"blueprint-public"})},
  "vehicle blueprint: public exterior beside a decoy, narrow":{...BLUEPRINT,width:320,parts:["vehicle-blueprint-public.hbs"],context:exterior({name:"blueprint-decoy",near:true})},
  "driver hub: team and garage":{...HUB,context:hub({name:"hub-team",tab:"team",from:"character between encounters (GM)"})},
  "driver hub: team and garage, working in an encounter, narrow":{...HUB,width:420,context:hub({name:"hub-locked",tab:"team",from:"character on foot in an encounter (player)",team:{locked:true,busy:true,team:[],garage:[],employer:null,repair:null}})},
  "driver hub: gear":{...HUB,context:hub({name:"hub-gear",tab:"gear",from:"character between encounters (GM)"})},
  "driver hub: gear in an encounter (GM)":{...HUB,context:hub({name:"hub-gear-encounter",tab:"gear",from:"character on foot in an encounter (GM)"})},
  "driver hub: gear in an encounter (player)":{...HUB,context:hub({name:"hub-gear-player",tab:"gear",from:"character on foot in an encounter (player)"})},
  "driver hub: health":{...HUB,context:hub({name:"hub-health-idle",tab:"health",from:"character between encounters (GM)"})},
  "driver hub: health in an encounter":{...HUB,context:hub({name:"hub-health",tab:"health",from:"character on foot in an encounter (GM)"})},
  "driver hub: notes":{...HUB,context:hub({name:"hub-notes",tab:"notes",from:"character between encounters (GM)"})},
  "driver hub: team (observer)":{...HUB,context:observed("hub-observer","team")},
  "driver hub: gear (observer)":{...HUB,context:observed("hub-observer-gear","gear")},
  "driver hub: health (observer)":{...HUB,context:observed("hub-observer-health","health")},
  "driver hub: notes (observer)":{...HUB,context:observed("hub-observer-notes","notes")},
  "equipment catalogue":{...CATALOGUE,width:620,context:catalogue({name:"catalogue",selected:GRENADE,fuse:"timer",expanded:new Set(Object.keys(CATALOGUE_PRESETS)),pinned:Object.keys(CATALOGUE_PRESETS).slice(0,3),queue:{busy:true,entries:[queued("Synthetic radio","sending"),queued("Synthetic goggles","queued")]}})},
  "equipment catalogue: a stopped install, narrow":{...CATALOGUE,width:420,context:catalogue({name:"catalogue-stopped",vertical:true,selected:Object.keys(CATALOGUE_PRESETS)[0],queue:{block:{text:`Synthetic driver: adding a radio was only partly saved. ${LONG}`},canAccept:true,entries:[queued("Synthetic radio","partial",LONG),queued("Synthetic goggles","cancelled","Not sent: an earlier install did not finish.")]}})},
  "equipment catalogue: nothing found, target closed":{...CATALOGUE,width:620,context:catalogue({name:"catalogue-closed",query:"zzz",target:{state:"closed",name:""}})},
  "vehicle catalogue: immediate":{...CATALOGUE,width:620,context:vehicleCatalogue("vehicle-catalogue",{state:"ready",name:"Synthetic coupe"})},
  "vehicle catalogue: staging, narrow":{...CATALOGUE,width:420,context:vehicleCatalogue("vehicle-stage",{state:"draft",staging:true,name:"Synthetic van"})},
  "vehicle catalogue: browse only":{...CATALOGUE,width:620,context:vehicleCatalogue("vehicle-browse",{state:"observer"})},
  "tactical bar":{template:"tactical-bar.hbs",classes:"ballistic-asphalt ba-tactical-bar",form:false,frameless:true,atBottom:true,width:680,context:tacticalBar},
  "tactical bar: fire tray with a firing arc":{template:"tactical-bar.hbs",classes:"ballistic-asphalt ba-tactical-bar",form:false,frameless:true,atBottom:true,width:680,context:fireTray},
  "tactical bar: Deluxe move tray":{template:"tactical-bar.hbs",classes:"ballistic-asphalt ba-tactical-bar",form:false,frameless:true,atBottom:true,width:960,context:view=>deluxeTray({...view,width:960})},
  "tactical bar: Deluxe move tray, compact":{template:"tactical-bar.hbs",classes:"ballistic-asphalt ba-tactical-bar ba-density-compact",form:false,frameless:true,atBottom:true,width:480,context:view=>deluxeTray({...view,width:480,isCompact:true})},
  "tactical bar: side view":{template:"tactical-bar.hbs",classes:"ballistic-asphalt ba-tactical-bar",form:false,frameless:true,atBottom:true,width:680,context:()=>sideView()},
  "tactical bar: side view, compact":{template:"tactical-bar.hbs",classes:"ballistic-asphalt ba-tactical-bar ba-density-compact",form:false,frameless:true,atBottom:true,width:480,context:()=>sideView(true)},
  "participant drawer":{template:"participant-drawer.hbs",classes:"ballistic-asphalt ba-participant-drawer",form:false,frameless:true,width:300,context:()=>participantDrawer()},
  "WeaponSheet (GM)":itemWindow("weapon","GM"),
  "WeaponSheet (encounter)":itemWindow("weapon","encounter"),
  "WeaponSheet (observer)":itemWindow("weapon","observer"),
  "ComponentSheet (GM)":itemWindow("component","GM"),
  "ComponentSheet (encounter)":itemWindow("component","encounter"),
  "ComponentSheet (observer)":itemWindow("component","observer"),
  // An imitation weapon, fitted in a built vehicle: its port, and a host that needs its crew chosen first.
  "ComponentSheet: imitation weapon (player)":itemWindow("component","player",{fakePorts:FAKE_PORTS(),fakeTurret:true,partStatsLocked:true,aerodynamicItem:false,host:{name:"",needsCrew:true,command:"attachBayonet",options:options("Primary rifle")}}),
  "ComponentSheet: imitation weapon (observer)":itemWindow("component","observer",{fakePorts:FAKE_PORTS(),wornArmorItem:false,personalFullLoad:false}),
  "ComponentSheet: raised turret and an unset guard":itemWindow("component","GM",{turretElevation:"Turret elevation: raised by 1 foot.",bodyPriced:true,guardNeedsConfiguration:true}),
  "ruleset setup: first launch":{template:"ruleset-setup.hbs",classes:"ballistic-asphalt",form:false,width:560,context:()=>rulesetSetup("ruleset-first",{first:true,target:"deluxe-1985"})},
  "ruleset setup: change with impact":{template:"ruleset-setup.hbs",classes:"ballistic-asphalt",form:false,width:560,context:()=>rulesetSetup("ruleset-change",{current:"classic-2014",target:"deluxe-1985",impact:RULESET_IMPACT,error:`The rules edition was not changed: ${LONG}`})},
  "ruleset setup: encounter running":{template:"ruleset-setup.hbs",classes:"ballistic-asphalt",form:false,width:560,context:()=>rulesetSetup("ruleset-locked",{running:"deluxe-1985",legacy:true})},
  "practice setup":{template:"practice-setup.hbs",classes:"ballistic-asphalt",form:false,width:460,context:()=>practice({name:"practice",status:"Practice scene and records created.",error:`The practice records could not be created. ${LONG}`,arena:{viewed:true,missing:["Slate runner"],launcher:{canStart:true,refusals:[]}}})},
  "practice setup: ready to start":{template:"practice-setup.hbs",classes:"ballistic-asphalt",form:false,width:460,context:()=>practice({name:"practice-ready",arena:{viewed:true,launcher:{canStart:true,refusals:[]}}})},
  "practice setup: working":{template:"practice-setup.hbs",classes:"ballistic-asphalt",form:false,width:460,context:()=>practice({name:"practice-working",pending:true,status:"Creating the practice scene and records."})},
  "fight awards":{template:"fight-awards.hbs",classes:"ballistic-asphalt",form:true,width:620,context:()=>fightAwards()},
  "fight awards: nothing waiting":{template:"fight-awards.hbs",classes:"ballistic-asphalt",form:true,width:620,context:()=>({fight:null,reports:null})},
  "terrain for a region":{template:"terrain-region-config.hbs",classes:"ballistic-asphalt",form:true,width:420,context:()=>terrain()},
  "terrain for a region: saving":{template:"terrain-region-config.hbs",classes:"ballistic-asphalt",form:true,width:420,context:()=>terrain({pending:true})},
  // The chat log belongs to Foundry, which sizes and scrolls it; the stand-in does the same.
  "chat cards":{html:chat,classes:"sidebar-tab chat",form:false,hostSized:true,width:300,title:"Synthetic chat log"}
};
