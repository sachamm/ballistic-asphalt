// SPDX-License-Identifier: GPL-3.0-only
// Synthetic contexts for templates/record-sheet.hbs. They are invented for
// layout and style checks: every name, number and sentence is a stand-in, no
// rule is evaluated and nothing here is evidence of game behavior. Each
// context turns on as many template branches as it can, including refusal
// explanations, errors, disabled controls and long text.
// Ids are slugs: an HTML id holds no space, and aria-describedby splits on them.
const id=key=>`fx-${String(key).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}`;
const LONG="This explanation is deliberately long so that wrapping, clipping and reflow are exercised at narrow widths and at high zoom without any horizontal scrolling.";
const options=(...labels)=>labels.map((label,index)=>({value:`v${index}`,label,selected:index===0}));
const errors=keys=>Object.fromEntries(keys.map(key=>[key,`Enter a valid ${key} value.`]));
const help=key=>({id:id(`${key}-help`),text:`${key} unavailable now: ${LONG}`,label:key});

const base=({gm,editable=true})=>({
  editable,gm,name:"Synthetic record with a fairly long name",profileLabel:"Classic profile (synthetic)",
  actionStatusHeadingId:id("action-heading"),actionStatusText:"Request accepted. The report is in Chat.",
  sceneTargetHelpId:id("target-help"),sceneTargetStatusId:id("target-status"),
  sceneTargets:{disabled:false,status:"Target: Opponent 2 of 2.",options:options("No target","Opponent 1 of 2","Opponent 2 of 2, with a long descriptive counter name")},
  attackErrorPrefix:id("attack"),notes:"Synthetic notes.\nSecond line.",rulesReference:"Synthetic reference",
  groups:[{label:"Resources",fields:[{label:"Speed (mph)",name:"system.speed",type:"number",value:40,min:0,step:2.5},{label:"Handling status with a long label",name:"system.handling",type:"number",value:2,min:-6,step:1},{label:"Locked field",name:"system.locked",type:"number",value:1,min:0,step:1,locked:true}]},{label:"Armor",fields:[{label:"Front",name:"system.armor.front",type:"number",value:20,min:0,step:1},{label:"Rear",name:"system.armor.rear",type:"number",value:12,min:0,step:1}]}],
  reconcileNotes:gm?[{id:"n1",text:`Hit e:1:1:0 stopped part-way. ${LONG}`,hit:"e:1:1:0"},{id:"n2",text:"A held hit from an earlier build.",upgrade:true}]:[],
  phaseStatus:{headingId:id("phase-heading"),ownId:id("phase-own"),title:"Turn 2, phase 3",own:"This vehicle still has 1″ to move, after Fast car and Walker.",lines:["Next to move: Fast car (2″ left).","Then: Walker (0.5″ left) and this synthetic vehicle (1″ left).","2 hits are queued and will be applied when the phase ends.",`Unresolved, waiting for the GM to reconcile: ${LONG}`,"The phase cannot end until this is resolved: movement by Fast car, Walker and this synthetic vehicle."]}
});

export function vehicleEncounter({gm=true}={}) {
  const crewHelp=key=>({raiseHelpId:id(`${key}-raise`),raiseUnavailable:LONG,concealHelpId:id(`${key}-conceal`),concealUnavailable:"The turret is already concealed.",retractHelpId:id(`${key}-retract`),retractUnavailable:"The pair is already retracted."});
  return {...base({gm}),combatActor:true,vehicle:true,active:true,encounterActive:true,initialized:true,hasEquipment:true,burning:true,destroyed:false,
    phaseLabel:"Turn 2 · Phase 3 · 1″ allowance",spent:0,pending:2,reflexEvidence:"Reflex roll 4 recorded this turn.",
    sceneSourceHelpId:id("source-help"),sceneSourceStatusId:id("source-status"),sceneSources:{disabled:false,invalid:true,status:"Two counters share this vehicle. Choose one.",options:options("Choose a counter","Counter at 12.5, 8 facing 90","Counter at 30, 14.25 facing 270")},
    tripStatusId:id("trip-status"),tripHelpId:id("trip-help"),tripErrorId:id("trip-error"),tripStatus:"Confirmed departure mass: 5,480 lb.",tripWritable:false,tripInputError:"Enter whole pounds.",tripBlocked:"A new departure mass waits until the encounter ends.",
    hardwareStatus:"active suspension installed",turretElevation:"Turret elevation: level.",
    nightCombat:true,gmEncounterHelp:gm?{next:help("Resolve damage & next phase"),end:{...help("End encounter"),text:""}}:{},phaseEndUnconfirmed:gm,debrisRecordDamaged:gm,
    ignitionStatus:"running",plantDrowned:"Drowned in 2 ft of water",openDoors:"left",
    speedUnavailable:LONG,speedHelpId:id("speed-help"),accelerationUnavailable:"The driver cannot act.",accelerationHelpId:id("acceleration-help"),waterLimit:"In water: straight movement only.",waterHelpId:id("water-help"),
    maneuverUnavailable:LONG,maneuverHelpId:id("maneuver-help"),moveUnavailable:"Another participant must finish moving first.",moveHelpId:id("move-help"),hazardUnavailable:"No hazard is pending.",hazardHelpId:id("hazard-help"),
    movementInputs:{options:options("Straight","Bend","Drift","Swerve","Controlled skid","Bootlegger reversal"),angleLabel:"Bend angle (degrees; + right / - left)",hint:"Straight: distance only. Bend: distance and angle.",fields:{distance:{min:0.25,max:3,step:0.25},angle:{min:-90,max:90,step:15},drift:{min:-0.5,max:0.5,step:0.25,disabled:true},skid:{min:0.25,max:1,step:0.25,disabled:true},road:{step:1}}},
    attackInputErrors:errors(["speed","distance","angle","drift","skid","road","difficulty","groundX","groundY","tire","searchlightNumber","modifier","grenadeDelay"]),
    movementPreviewHelpId:id("preview-help"),movementPreviewStatusId:id("preview-status"),movementPreviewText:"Preview: straight 1 inch to 13.5, 8.000 facing 90 degrees. No contact found. Preview again before committing if anything moves.",
    maneuverCommandHelp:{waive:{unavailable:"No movement remains to waive.",helpId:id("waive-help")},continueSpecial:{unavailable:"Continue in the next phase with movement.",helpId:id("special-help")},crash:{unavailable:"The crash movement resolves next phase.",helpId:id("crash-help")}},
    jumpMarkerAngle:30,airborne:"Airborne: 2 of 4 inches flown.",falling:"Falling: impact in phase 4.",specialManeuver:"Bootlegger reversal",edgeCorner:"One corner hangs over an edge.",edgeLanding:"Landed on its side after an edge drop.",crash:"skid",
    conditionLabel:"Dry road, level.",conditionChoices:[{label:"Surface",input:"surface",options:options("Dry","Wet","Oil")},{label:"Bank",input:"bank",options:options("Level","Banked left","Banked right")}],
    rearChoice:{types:options("Standard","Solid"),options:[{key:"radial",label:"Radial"}]},
    designChoices:[{label:"Body",name:"body",locked:true,options:options("Midsize")},{label:"Tires",name:"tire",options:options("Puncture resistant")}],designFlags:[{name:"streamlined",label:"Streamlined",checked:true},{name:"reversed",label:"Reversed layout",locked:true}],
    design:{wheels:4,budget:0},stats:{weight:5480,maxLoad:5760,cost:18250,usedSpaces:13,spaces:13,acceleration:5,topSpeed:120,handlingClass:3,errors:["Interior space exceeded.","Budget exceeded."]},designStatus:"2 design problems.",
    crew:[{id:"p1",name:"Synthetic driver",role:"driver"},{id:"p2",name:"Synthetic gunner with a long name",role:"gunner"}],people:[{id:"p1",name:"Synthetic driver"}],
    serviceFunds:"$4,200",weapon:false,tires:[{label:"Front left",value:6,max:9,index:0},{label:"Front right",value:0,max:9,index:1,missing:true},{label:"Rear left",value:0,max:9,index:2,wheelLost:true}],
    weaponsConcealed:!gm,facings:options("Front","Rear","Left","Right","Top","Underbody"),
    automaticGroundProfiles:[{name:"Spike dropper",configured:true,distance:4,automatic:true}],
    linkCommandHelp:{link1:{fireUnavailable:LONG,fireHelpId:id("link-fire"),fireRaiseUnavailable:"A member is moving.",fireRaiseHelpId:id("link-fire-raise"),fireLowerUnavailable:LONG,fireLowerHelpId:id("link-fire-lower")},link2:{raiseUnavailable:"Already raised.",raiseHelpId:id("link-raise"),lowerUnavailable:LONG,lowerHelpId:id("link-lower")}},
    utilityCommandHelp:{feeds:{w1:{selectHelpId:id("feed-help"),selectUnavailable:"The firer has acted this turn.",selectAll:false}}},
    salvoOptions:options("Other vehicle","Person on foot"),
    equipment:[
      {id:"w1",name:"Machine gun",weapon:true,weaponDisplayName:"Machine gun (front)",weaponActionLabel:"Machine gun, front mount, weapon 1 of 3",weaponOrdinal:"Weapon 1 of 3",mount:"front",durability:3,ammo:20,magazineCompatible:true,feeds:options("Standard rounds, 20","High-density rounds, 10"),fireUnavailable:LONG,fireHelpId:id("fire-help"),automaticUnavailable:"No target is in the arc.",automaticHelpId:id("auto-help"),legacyLink:true,groupFireUnavailable:"The linked partner is destroyed.",groupFireHelpId:id("group-help")},
      {id:"w2",name:"Laser",weapon:true,weaponDisplayName:"Laser (turret)",weaponActionLabel:"Laser, turret, weapon 2 of 3",weaponOrdinal:"Weapon 2 of 3",mount:"turret",durability:2,energy:true,automatic:true},
      {id:"w3",name:"Variable rocket pod",weapon:true,variablePod:true,salvoRows:[2,3,4,5,6],weaponActionLabel:"Variable rocket pod, rear mount, weapon 3 of 3",weaponOrdinal:"Weapon 3 of 3",mount:"rear",durability:5,ammo:30},
      {id:"link1",name:"Link",explicitLink:true,linkDisplayName:"Link A",linkActionLabel:"Link A: machine gun and smokescreen",linkSummary:"Machine gun + smokescreen",hasLinkControls:true,linkAimChoices:options("Machine gun"),linkIssue:"One member is disabled.",linkAimNotes:["The aimed type falls back to the first direct-fire weapon."],mixedLink:true,deploymentHelpId:id("deploy1"),deploymentMembers:[{label:"Wheelguard pair",position:"raised",pending:true}],canFireRaise:false,fireRaiseIssue:"already raised",canFireLower:true,mount:"—",durability:1,statusComponent:true},
      {id:"link2",name:"Link",explicitLink:true,linkDisplayName:"Link B",linkActionLabel:"Link B: turret and guards",linkSummary:"Turret + guards",deploymentLink:true,deploymentHelpId:id("deploy2"),deploymentMembers:[{label:"Pop-up turret",position:"concealed"}],canRaise:true,canLower:false,lowerIssue:"already lowered",mount:"—",durability:1,statusComponent:true},
      {id:"gl1",name:"Grenade launcher",weapon:true,weaponDisplayName:"Grenade launcher (left)",weaponActionLabel:"Grenade launcher, left mount",weaponOrdinal:"",mount:"left",durability:2,ammo:3,automatic:true,vehicleLauncher:true,launcherSeveral:true,launcherSetup:true,launcherFeeds:[{value:"",label:"Built-in",count:3,capacity:10,rounds:"smoke, fragmentation (impact), burningOil",selected:true},{value:"m1",label:"Extra 1",count:0,capacity:10,rounds:"empty"}],launcherNext:"smoke",launcherFuse:"timer",launcherHelpId:id("vehicle-launcher-help"),launcherUnavailable:LONG,launcherUnavailableId:id("vehicle-launcher-unavailable"),launcherLoadUnavailable:LONG,launcherLoadUnavailableId:id("vehicle-launcher-load"),launcherPayloads:"smoke $20, fragmentation $25, burningOil $75; an impact fuse adds $50"},
      {id:"c1",name:"A concealed component",concealed:true,mount:"rear",durability:2}
    ],
    fixedObstacles:{available:true,statusId:id("obstacle-status"),previewId:id("obstacle-preview"),helpId:id("obstacle-help"),status:"1 obstacle in contact.",options:options("Concrete block"),dms:["0","1/3","2/3","1"],notes:["Head-on uses the leading face.","A ramplate changes the damage."]},
    ditchFalls:{available:false,statusId:id("ditch-status"),previewId:id("ditch-preview"),helpId:id("ditch-help"),status:"No ditch is under the counter.",options:[],notes:["A fall into a ditch is resolved once."]},
    rubbleCollisions:{available:true,statusId:id("rubble-status"),previewId:id("rubble-preview"),helpId:id("rubble-help"),status:"1 rubble Region in contact.",options:options("Rubble pile"),notes:["Rubble is a fixed obstacle for a vehicle."]},
    collisionPreviewId:id("collision-preview"),vehicleLaunchers:true,
    areaSweep:{helpId:id("area-sweep-help"),weapons:[{id:"w1",label:"Machine gun (front), front",unavailable:LONG,unavailableId:id("area-sweep-w1")},{id:"w2",label:"Laser (turret), turret",unavailable:"",unavailableId:""}]},
    sidecarJettison:{headingId:id("sidecar-jettison-heading"),unavailable:LONG,helpId:id("sidecar-jettison-help")},
    bladePass:{headingId:id("blade-pass-heading"),title:"Cycle blades",blades:"cycle blades",unavailable:LONG,helpId:id("blade-pass-help")},
    safetySeats:[{id:"s1",name:"Impact seat",occupant:"Synthetic driver",harness:true}],wheelguards:[{id:"g1",name:"Wheelguard",corner:"front left",remaining:4}],
    stealth:{on:gm,topSpeed:52.5,acceleration:2.5,driveNoise:"Drive noise carries up to 2 inches in the open. A wall or closed door blocks it."},
    weaponDeclaration:[{text:"Front: one small-bore port."},{text:"Turret: one energy port."}],
    popupTurrets:[{id:"t1",name:"Pop-up turret",raised:false},{id:"t2",name:"Second pop-up turret",raised:true,pending:true}],crewMechanismHelp:{t1:crewHelp("t1"),a1:crewHelp("a1")},
    remoteMineFields:[{id:"m1",label:"Mine field at 14, 9"}],searchlights:[{id:"l1",number:1,name:"Searchlight",condition:"working",last:"tracked Opponent 1"}],
    guardActuators:[{id:"a1",name:"Front guard pair",configured:true,raised:true}],
    tipper:{percent:29,mode:"raising",spilling:true,status:"Raising (29%, 5 turns to full height); loose cargo spilling out."}
  };
}

export function vehicleIdle() {
  const view=vehicleEncounter({gm:true});
  return {...view,active:false,encounterActive:false,phaseStatus:null,phaseLabel:"Between encounters",burning:false,destroyed:true,gmEncounterHelp:{start:help("Start scene encounter")},phaseEndUnconfirmed:false,debrisRecordDamaged:false,tripWritable:true,tripBlocked:"",
    refitAllowed:true,gmConnected:false,addAllowed:false,presetAllowed:true,removeAllowed:true,presets:options("Machine gun","Smokescreen"),stockDesignAllowed:true,stockDesigns:options("Tarmac Pacer · Midsize · $8,274 · HC 3 · 115 mph","Copper Rivet · Subcompact · $3,912 · HC 4 · 92.5 mph"),purchaseHelpIds:{weapon:id("buy-weapon"),accessory:id("buy-accessory")},purchaseCorners:["front left","front right"],
    plantPurchase:{available:false,reason:LONG},plantPurchaseHelpId:id("plant-help"),tireChange:{types:options("Standard","Solid"),options:[{key:"steelbelted",label:"Steelbelting",checked:true}],quote:"Four tires: $1,600."},
    suspensionUpgrade:null,sidecarRemoval:{refusal:LONG},sidecarRemovalHelpId:id("sidecar-help"),serviceHelpId:id("service-help"),
    service:{minutes:90,armorStock:[{facing:"front",layer:"plastic",remainingPoints:3,totalPoints:6,purchaseCost:120,stockId:"k1"}],log:[{operation:"repair",target:"Front armor",success:true,minutes:30,cost:50}],replacements:[{name:"Rocket launcher"}],salvaged:[{name:"Rear spare",tireSpec:{size:"midsize"},carried:true,system:{durability:{value:4,max:6}},inventoryId:"i3",sale:{refusal:"Unload the spare before selling it."}},{name:"Spare tire",system:{durability:{value:4,max:9}},purchaseCost:200,inventoryId:"i1",transfer:true,sale:{refusal:"A transfer is unfinished."}},{name:"Laser",system:{durability:{value:2,max:2}},inventoryId:"i2",sale:{price:1500}}]},
    armorSections:[{value:"body",label:"Vehicle body"},{value:"bedBox",label:"Open-bed armored box (6 base facings)"}],tipper:null,
    mechanics:[{id:"p1",name:"Synthetic mechanic"}],serviceTargets:options("Front armor","Machine gun"),serviceDestinations:options("Parts inventory"),armorTypeChange:{types:options("Fireproof"),text:"Changing costs $900."},metalFinishChange:null,
    equipment:view.equipment.map(item=>({...item,aimingAid:item.id==="w2",aimingSummary:"Aided by the gunner",aimingPeople:options("Synthetic gunner"),linkChoices:[{value:"w1",label:"Machine gun (front)",checked:true},{value:"w2",label:"Laser (turret)"}],paidHardware:[{hardware:"switch",label:"magazine switch",total:250}]})),
    safetySeats:[{id:"s1",name:"Impact seat",occupant:"Synthetic driver",harness:true,people:options("Synthetic driver")}],wheelguards:[{id:"g1",name:"Wheelguard",corner:"front left",remaining:4,plastic:4,metal:0,positions:options("Front left","Front right")}],
    guardActuators:[{id:"a1",name:"Front guard pair",configured:false,members:[{value:"g1",label:"Front left guard",checked:true},{value:"g2",label:"Front right guard"}]}]
  };
}

export function characterEncounter({gm=true}={}) {
  const gear=key=>({worn:id(`${key}-worn`),carried:id(`${key}-carried`),laidDown:id(`${key}-laid`),move:id(`${key}-move`)});
  return {...base({gm}),combatActor:true,character:true,active:true,encounterActive:true,burning:false,destroyed:false,
    phaseStatus:{...base({gm}).phaseStatus,own:"This character is next to move: 0.5″ still to resolve this phase."},
    phaseLabel:"Turn 2 · Phase 3 · 0.5″ allowance",spent:0.25,pedestrian:{onFoot:true,prone:true,standing:true,speed:12.5,sprintSeconds:2,restSeconds:1,chosenSpeed:12.5},
    gmEncounterHelp:gm?{next:help("Resolve damage & next phase"),end:help("End encounter")}:{},
    driverPaceHelpId:id("driver-pace-help"),pedestrianPaces:options("Run","Sprint","Stationary","Crawl","Rest"),
    pedestrianHelp:Object.fromEntries(["pace","prone","stand","step","finish","climb"].map(key=>[key,help(key)])),
    pedestrianDirections:[{dx:0,dy:-1,label:"north"},{dx:1,dy:-1,label:"north-east"},{dx:1,dy:0,label:"east"},{dx:1,dy:1,label:"south-east"},{dx:0,dy:1,label:"south"},{dx:-1,dy:1,label:"south-west"},{dx:-1,dy:0,label:"west"},{dx:-1,dy:-1,label:"north-west"}],
    pedestrianTerrain:"Standing in rubble: one square a turn.",personalCoverChoices:options("None","Soft cover","Hard cover"),
    obstacleCarry:{carrying:"",pickUpUnavailable:LONG,pickUpHelpId:id("pick-up-help"),resuming:true,resumeName:"Crate",choices:[{sceneId:"s",id:"r1",label:"Crate at 4.125, 6.125"}],cancellable:[{entryId:"e1",label:"Crate"}],adoptable:[{entryId:"e2",label:"Drum"}],reconcilable:[{entryId:"e3",label:"Barrel"}]},
    boardingSeatHelpId:id("seat-help"),boardingDoorHelpId:id("door-help"),boardingJumpHelpId:id("jump-help"),pickingUpCycle:true,boardingPending:"Entering the reserved seat: 3 phases left.",driverExitHelpId:id("exit-help"),tipperOutside:true,
    utilityCommandHelp:{ignition:{vehicleName:"Synthetic car",startUnavailable:LONG,startHelpId:id("ignition-start"),stopUnavailable:"It is not running.",stopHelpId:id("ignition-stop")},extinguishers:{x1:{useHelpId:id("extinguisher-help"),useUnavailable:"No burning vehicle is in reach."}}},
    personalVisionStatus:{night:"−3",paint:"none",gasProtected:true},personalLoad:5,personalCapacity:6,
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

export const observerVehicle=()=>({...vehicleEncounter({gm:false}),editable:false});

export const FIXTURES={
  "fake weapon fitting":()=>({...base({gm:false}),phaseStatus:null,sceneTargets:null,
    groups:[{label:"Construction",fields:[{name:"system.mount",label:"Weapon facing / turret",type:"text",value:"front"}]}],
    fakePorts:options("Small-bore projectile","Large-bore projectile","Dropped liquid","Rocket")}),
  "vehicle in an encounter (GM)":()=>vehicleEncounter({gm:true}),
  "vehicle in an encounter (player)":()=>vehicleEncounter({gm:false}),
  "vehicle in an encounter (observer, read-only)":observerVehicle,
  "vehicle between encounters (GM)":vehicleIdle,
  "character on foot in an encounter (GM)":()=>characterEncounter({gm:true}),
  "character on foot in an encounter (player)":()=>characterEncounter({gm:false}),
  // Between encounters the loadout controls show: equipment and tripod lists, and a tripod's magazine buttons.
  "character between encounters (GM)":()=>({...characterEncounter({gm:true}),encounterActive:false,active:false,phaseStatus:null,
    personalPresets:options("Heavy pistol · 1 GE · $100","Rifle with a long descriptive synthetic name · 2 GE · $120"),
    tripodPresets:options("Machine gun · 5 GE · $1150","Light laser · 5 GE · $3300 · needs a tripod battery on foot"),
    tripodShields:options("No gunshield","1 point · +$10 · +4 lb · +1 GE","10 points · +$100 · +40 lb · +1 GE")})
};
