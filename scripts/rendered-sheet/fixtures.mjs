// SPDX-License-Identifier: GPL-3.0-only
// Synthetic Driver contexts, from which window-fixtures.mjs draws the Driver Hub. They are invented for
// layout and style checks: every name, number and sentence is a stand-in, no
// rule is evaluated and nothing here is evidence of game behavior. Each
// context turns on as many template branches as it can, including refusal
// explanations, errors, disabled controls and long text.
import {rulesetContext} from "../../module/sheets/ruleset-view.mjs";
// Ids are slugs: an HTML id holds no space, and aria-describedby splits on them.
const id=key=>`fx-${String(key).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}`;
const LONG="This explanation is deliberately long so that wrapping, clipping and reflow are exercised at narrow widths and at high zoom without any horizontal scrolling.";
const options=(...labels)=>labels.map((label,index)=>({value:`v${index}`,label,selected:index===0}));
const errors=keys=>Object.fromEntries(keys.map(key=>[key,`Enter a valid ${key} value.`]));
const help=key=>({id:id(`${key}-help`),text:`${key} unavailable now: ${LONG}`,label:key});

// The GM's contexts show Deluxe and the players' Classic, so both wordings are laid out.
const base=({gm,editable=true})=>({
  ...rulesetContext(gm?"deluxe-1985":"classic-2014"),
  editable,gm,name:"Synthetic record with a fairly long name",profileLabel:"Classic profile (synthetic)",
  actionStatusHeadingId:id("action-heading"),actionStatusText:"Request accepted. The report is in Chat.",
  sceneTargetHelpId:id("target-help"),sceneTargetStatusId:id("target-status"),
  sceneTargets:{disabled:false,status:"Target: Opponent 2 of 2.",options:options("No target","Opponent 1 of 2","Opponent 2 of 2, with a long descriptive counter name")},
  attackErrorPrefix:id("attack"),notes:"Synthetic notes.\nSecond line.",rulesReference:"Synthetic reference",
  groups:[{label:"Resources",fields:[{label:"Speed (mph)",name:"system.speed",type:"number",value:40,min:0,step:2.5},{label:"Handling status with a long label",name:"system.handling",type:"number",value:2,min:-6,step:1},{label:"Locked field",name:"system.locked",type:"number",value:1,min:0,step:1,locked:true}]},{label:"Armor",fields:[{label:"Front",name:"system.armor.front",type:"number",value:20,min:0,step:1},{label:"Rear",name:"system.armor.rear",type:"number",value:12,min:0,step:1}]}],
  reconcileNotes:gm?[{id:"n1",text:`Hit e:1:1:0 stopped part-way. ${LONG}`,hit:"e:1:1:0"},{id:"n2",text:"A held hit from an earlier build.",upgrade:true}]:[],
  phaseStatus:{headingId:id("phase-heading"),ownId:id("phase-own"),title:"Turn 2, phase 3",own:"This vehicle still has 1″ to move, after Fast car and Walker.",lines:["Next to move: Fast car (2″ left).","Then: Walker (0.5″ left) and this synthetic vehicle (1″ left).","2 hits are queued and will be applied when the phase ends.",`Unresolved, waiting for the GM to reconcile: ${LONG}`,"The phase cannot end until this is resolved: movement by Fast car, Walker and this synthetic vehicle."]}
});

function characterEncounter({gm=true}={}) {
  const gear=key=>({worn:id(`${key}-worn`),carried:id(`${key}-carried`),laidDown:id(`${key}-laid`),move:id(`${key}-move`)});
  return {...base({gm}),combatActor:true,character:true,active:true,encounterActive:true,burning:false,destroyed:false,
    phaseStatus:{...base({gm}).phaseStatus,own:"This character is next to move: 0.5″ still to resolve this phase."},
    phaseLabel:"Turn 2 · Phase 3 · 0.5″ allowance",spent:0.25,pedestrian:{onFoot:true,prone:true,standing:true,speed:12.5,sprintSeconds:2,restSeconds:1,chosenSpeed:12.5},
    driverPaceHelpId:id("driver-pace-help"),pedestrianPaces:options("Run","Sprint","Stationary","Crawl","Rest"),
    pedestrianHelp:Object.fromEntries(["pace","prone","stand","step","finish","climb"].map(key=>[key,help(key)])),
    pedestrianDirections:[{dx:0,dy:-1,label:"north"},{dx:1,dy:-1,label:"north-east"},{dx:1,dy:0,label:"east"},{dx:1,dy:1,label:"south-east"},{dx:0,dy:1,label:"south"},{dx:-1,dy:1,label:"south-west"},{dx:-1,dy:0,label:"west"},{dx:-1,dy:-1,label:"north-west"}],
    pedestrianTerrain:"Standing in rubble: one square a turn.",personalCoverChoices:options("None","Soft cover","Hard cover"),
    obstacleCarry:{carrying:"",pickUpUnavailable:LONG,pickUpHelpId:id("pick-up-help"),resuming:true,resumeName:"Crate",choices:[{sceneId:"s",id:"r1",label:"Crate at 4.125, 6.125"}],cancellable:[{entryId:"e1",label:"Crate"}],adoptable:[{entryId:"e2",label:"Drum"}],reconcilable:[{entryId:"e3",label:"Barrel"}]},
    boardingSeatHelpId:id("seat-help"),boardingDoorHelpId:id("door-help"),boardingJumpHelpId:id("jump-help"),pickingUpCycle:true,boardingPending:"Entering the reserved seat: 3 phases left.",driverExitHelpId:id("exit-help"),tipperOutside:true,
    utilityCommandHelp:{ignition:{vehicleName:"Synthetic car",startUnavailable:LONG,startHelpId:id("ignition-start"),stopUnavailable:"It is not running.",stopHelpId:id("ignition-stop")},extinguishers:{x1:{useHelpId:id("extinguisher-help"),useUnavailable:"No burning vehicle is in reach."}}},
    personalVisionStatus:{night:"−3",paint:"none",gasProtected:true},
    attackInputErrors:errors(["pedestrianSpeed","exitSquareX","exitSquareY","personalTire","personalSearchlight","personalModifier","grenadeX","grenadeY","grenadeModifier","grenadeDelay","injuryAmount"]),
    hasGrenades:true,grenadeTargetHelpId:id("grenade-target"),grenadeTimerHelpId:id("grenade-timer"),grenadePending:"Setting a grenade timer: 4 phases left.",
    liveGrenades:[{id:"lg1",label:"Live timed grenade, 2 seconds left",unavailable:LONG,helpId:id("pick-up-grenade")}],insideGrenades:[{id:"ig1",label:"Grenade inside the vehicle",unavailable:"Movement is not complete.",helpId:id("throw-out")}],
    personalPending:"Reloading: 2 phases left.",hasPortableExtinguisher:true,portableFireHelpId:id("fire-source"),personalPowerPacks:options("Power pack, 6 shots"),medicalHelpers:[{id:"p2",name:"Synthetic medic"}],
    personalEquipment:[
      {id:"pw1",name:"Rifle",weapon:true,ready:true,weaponDisplayName:"Rifle",weaponActionLabel:"Rifle, weapon 1 of 1",weaponOrdinal:"Weapon 1 of 1",ge:2,resource:"8 shots",personalFireUnavailable:LONG,personalFireHelpId:id("personal-fire"),reloadable:true,spares:options("Loaded clip, 8 shots"),reloadError:"Choose a loaded spare.",reloadErrorId:id("reload-error"),reloadUnavailable:"A reload is already under way.",reloadHelpId:id("reload-help")},
      {id:"x1",name:"Portable extinguisher",extinguisher:true,ready:true,ge:1,resource:"3 uses"},
      {id:"gr1",name:"Grenade",grenade:true,ready:true,grenadeOrdinal:"Grenade 1 of 2",grenadeActionLabel:"Smoke grenade, 1 of 2",ge:0,resource:"timer 3 s",timerUnavailable:LONG,timerHelpId:id("timer-help"),throwUnavailable:"Movement is not complete.",throwHelpId:id("throw-help")},
      {id:"la1",name:"Grenade launcher",launcher:true,ready:true,launcherFireable:true,launcherNextFuse:"timer",weaponActionLabel:"Grenade launcher",launcherFireUnavailable:LONG,launcherFireHelpId:id("launcher-help"),launcherRange:8,launcherToHit:9,ge:2,resource:"2 rounds"},
      {id:"tw1",name:"Tripod gun",tripod:true,ready:true,weaponActionLabel:"Tripod gun",tripodLabel:"Tripod gun, weapon 1 of 1",tripodPosition:"deployed",tripodMoveMode:"carried",tripodMoveText:"Pick up tripod",tripodMoveLabel:"Pick up tripod: Tripod gun",tripodMoveUnavailable:LONG,tripodMoveHelpId:id("tripod-move"),tripodFireUnavailable:LONG,tripodFireHelpId:id("tripod-fire"),tripodReloads:true,tripodMagazineNote:"A loaded magazine holds 20 rounds, costs $550 to buy and is 2 GE while carried.",tripodMagazines:options("Tripod magazine, 20 rounds, deployed"),tripodReloadUnavailable:"This tripod weapon is already full.",tripodReloadHelpId:id("tripod-reload"),ge:0,resource:"20 / 20 rounds"},
      {id:"tm1",name:"Tripod magazine",tripodMagazine:true,ready:true,tripodLabel:"Tripod magazine",tripodPosition:"carried",tripodMoveMode:"laidDown",tripodMoveText:"Deploy tripod magazine",tripodMoveLabel:"Deploy tripod magazine: Tripod magazine",ge:2,resource:"20 / 20 rounds"},
      {id:"tb1",name:"Tripod battery",tripodBattery:true,ready:true,rechargeable:true,tripodLabel:"Tripod battery",tripodPosition:"carried",tripodMoveMode:"laidDown",tripodMoveText:"Deploy tripod battery",tripodMoveLabel:"Deploy tripod battery: Tripod battery",tripodMoveUnavailable:LONG,tripodMoveHelpId:id("tripod-battery-move"),ge:3,resource:"12 / 12 power units · 2 / 2 DP"},
      {id:"v1",name:"Goggles",visionGear:true,ready:false,packPosition:"worn",facePainted:true,ge:0,resource:"—",gearHelpFor:gear("v1"),gearHelp:[{id:id("v1-worn"),text:"Wear face equipment unavailable now: already worn."},{id:id("v1-carried"),text:`Remove face equipment unavailable now: ${LONG}`}]},
      {id:"ve1",name:"Vest",vest:true,ready:true,packPosition:"worn",ge:1,resource:"—",gearHelpFor:gear("ve1"),gearHelp:[]},
      {id:"bp1",name:"Backpack",backpack:true,ready:true,packPosition:"laid down",ge:1,resource:"3 GE inside",gearHelpFor:gear("bp1"),gearHelp:[],packable:true,packs:options("Backpack"),stored:"Backpack"},
      {id:"mk1",name:"Medical kit",portableKit:true,ready:true,portableKitDisplayName:"Portable medical kit",portableKitActionLabel:"Portable medical kit, 1 of 1",portableKitOrdinal:"Kit 1 of 1",portableKitHelpId:id("kit-help"),portableKitPosition:"carried by hand",ge:2,resource:"—"},
      {id:"bl1",name:"Knife",blade:true,ready:true,attachment:"Rifle",ge:0,resource:"—"},{id:"ar1",name:"Body armor",armor:true,ready:true,spiked:true,worn:true,ge:0,resource:"2 / 3 DP"}
    ],
    meleeWeapons:options("Rifle","Knife"),meleeUnavailable:LONG,meleeHelpId:id("melee-help"),
    personalEffectRows:[{label:"Stunned",seconds:2}],personalImpairment:{penalty:"−2",crawlOnly:true},medicalStatus:"Conscious, 2 of 3 DP.",personalInjuryHelpId:id("injury-help"),personalInjuryKinds:options("Weapon fire","Fall or collision"),personalInjuryKindSummary:"Weapon fire: body armor applies.",firstAidHelpId:id("first-aid-help"),medicalResponsive:true,
    medicalLog:[{action:"First aid",cause:"Weapon fire",helper:"Synthetic medic",amount:2,dice:"4, 3",total:7,note:"Stabilized."}],
    campaign:{general:10,months:2,prestige:1,skillPoints:[{key:"Gunner",points:20}],log:[{action:"award",kind:"general",amount:10,skill:"—",note:"Arena win",monthsUsed:1}]},campaignFunds:"$3,150",
    characterSkills:options("Driver: 1","Gunner: untrained"),skillVehicles:[{value:"Actor.car",name:"Sample car",handlingClass:3,modifier:"+1"}],climbingTasks:[{value:"wall",label:"Rough wall",modifier:"+2"}],skillCheckUnavailable:"This character cannot act.",skillCheckHelpId:id("skill-help"),
    contestOpponents:[{id:"p2",name:"Synthetic rival"}],contestSkills:options("Driver","Gunner"),contestKinds:options("Simple contest")
  };
}

// Who sees the character, and when.
export const DRIVER_CONTEXTS={
  "character on foot in an encounter (GM)":()=>characterEncounter({gm:true}),
  "character on foot in an encounter (player)":()=>characterEncounter({gm:false}),
  // Between encounters the loadout controls show: the tripod list and a tripod's magazine buttons.
  "character between encounters (GM)":()=>({...characterEncounter({gm:true}),encounterActive:false,active:false,phaseStatus:null,
    tripodPresets:options("Machine gun · 5 GE · $1150","Light laser · 5 GE · $3300 · needs a tripod battery on foot"),
    tripodShields:options("No gunshield","1 point · +$10 · +4 lb · +1 GE","10 points · +$100 · +40 lb · +1 GE")})
};
