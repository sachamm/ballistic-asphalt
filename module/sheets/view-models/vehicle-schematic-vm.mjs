// SPDX-License-Identifier: GPL-3.0-only
// The vehicle status schematic's view-model (issue #820; docs/planning/ui-ux-plan.md, sections 3.3, 3.4 and 5.2).
// From a vehicle's saved record and its installed items it derives the armor places the body legally has, the
// running gear and the sub-zones of its family, in plain data a template can lay out. It reads no Foundry global
// and writes nothing.
//
// A viewer who may not inspect the vehicle (neither its owner nor the GM) gets a reduced model: no lowered pop-up
// turret, no weapon behind a closed cover or a patched port, no cargo, no armored hubs, no gunner marker, nothing
// inside a pod or a car-top carrier, and nothing that tells a real turret, ram plate or wheel guard from an
// imitation. This is sheet presentation for trusted-player play (docs/data-visibility.md): Foundry still sends
// the whole record to every client that may view the vehicle.
import {ARMOR_RECORD_FACINGS,BED_FACINGS,CAB_FACINGS,TRUCK_CAB_SHARE,bodyFacings,isBackHalf,isLongBody,isTruckBody,isYachtBody,placeLabel,tallBed} from "../../rules/armor-locations.mjs";
import {isCarTrailer,isFlatbedTrailer,trailerArmorPlaces,trailerTongueDP} from "../../rules/car-trailers.mjs";
import {FIFTH_WHEEL_DP,LANDING_LEG_DP,isFullTrailer,isSemiFlatbed,isSemiTrailer,isSleeperTractor,isTractorBody,semiArmorPlaces,windjammerBlocksFrontTurret} from "../../rules/big-rigs.mjs";
import {boatArmorPlaces,isWaterBody,isWatercraftFrame} from "../../rules/boats.mjs";
import {HOVER_SKIRTS,hoverSkirtPositions,hoverTurretRearBlocked,isHoverBody,isOversizedHover} from "../../rules/hovercraft.mjs";
import {HELICOPTER_SKID_DP,isHelicopterBody} from "../../rules/helicopters.mjs";
import {isRacingBody,vehicleFamily,wheelPositions} from "../../rules/vehicles.mjs";
import {bedArmorPlaces,isBusBody} from "../../rules/oversized.mjs";
import {dragsterEnginePosition,dragsterTurretBlockedEnd,isDragster,isFunnyCar,shellState} from "../../rules/drag-racing.mjs";
import {BACK_TURRET,TURRET_MOUNTS,higherTurret,turretBlockedEnd,turretFace,turretPlace} from "../../rules/turrets.mjs";
import {RAM_FACE_KINDS} from "../../rules/equipment.mjs";
import {knownWeapons,weaponDeclaration} from "../../rules/weapon-declaration.mjs";
import {coverClosed} from "../../rules/weapon-covers.mjs";
import {portPatched} from "../../rules/port-patch.mjs";
import {installedPods,podRows,podWorking} from "../../rules/weapon-pods.mjs";
import {CARRIER_FACES,carrierArmor,carrierArmorMax,carrierCargo,fittedCarrier} from "../../rules/car-top-carrier.mjs";
import {hubRows} from "../../rules/armored-hubs.mjs";
import {isDecoyGuard} from "../../rules/wheelguards.mjs";
import {windShellClosed,windShellDP,windShellFitted} from "../../rules/wind-shell.mjs";
import {TIPPER_MAX,readTipper} from "../../rules/tipping-bed.mjs";
import {afloat,amphibiousHost} from "../../rules/amphibious.mjs";
import {fallbackText,sentenceCase} from "./i18n.mjs";

// The eleven families of docs/planning/ui-ux-plan.md section 5.2, in its order.
export const SCHEMATIC_FAMILIES=Object.freeze(["car","cycle","trike","racing","bus","truck","carTrailer","bigRig","water","hovercraft","helicopter"]);
const FAMILY_NAMES=Object.freeze({car:"Car",cycle:"Cycle",trike:"Trike",racing:"Racing body",bus:"Bus",truck:"Ten-wheel truck",carTrailer:"Car trailer",bigRig:"Big rig",water:"Boat",hovercraft:"Hovercraft",helicopter:"Helicopter"});
// A ten-wheel truck's twelve places, cab first and then bed (the record sheet lists them in this order).
export const TRUCK_GROUP_ORDER=Object.freeze([...CAB_FACINGS,...BED_FACINGS]);
// A cycle is armored at the front and the rear only; a hit from the side strikes what is there.
export const CYCLE_FACINGS=Object.freeze(["front","rear"]);
export const CYCLE_SIDE_LOCATIONS=Object.freeze(["driver","plant","weapon","tire"]);
// The six places of a sidecar and of the armored box on an open bed or a flatbed.
export const SECONDARY_FACINGS=Object.freeze(["front","rear","left","right","top","underbody"]);
export const CONCEALED_TURRET_NAME="Turret";
export const CONCEALED_RAM_PLATE_NAME="Ram plate";
export const CONCEALED_WHEEL_GUARD_NAME="Wheel guard";
export const CONCEALED_POD_NAME="Weapon pod";

const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const text=value=>typeof value==="string"?value:"";
const points=value=>{const number=Number(value);return Number.isFinite(number)&&number>0?Math.floor(number):0;};
// A rule helper that refuses a body it does not know leaves the zone out of the picture; it never breaks the sheet.
const attempt=(work,otherwise)=>{try{return work();}catch{return otherwise;}};
const listOf=items=>(Array.isArray(items)?items:Array.isArray(items?.contents)?items.contents:[]).filter(item=>record(item)&&record(item.system));
const installed=item=>item.system.location!=="cargo";
const idOf=item=>item.id??item._id??"";
const whole=item=>points(item.system.durability?.value)>0;

// A body that is not a helicopter's and flies under rotors all the same: a road and air hybrid. It keeps its own
// family's picture and gains the rotor zone.
const hybrid=design=>design?.grasshopper===true&&!isHelicopterBody(design?.body);

// Which of the eleven families a design belongs to.
export function schematicFamily(design) {
  const body=text(design?.body);
  if(isHelicopterBody(body))return "helicopter";
  if(isHoverBody(body))return "hovercraft";
  if(isWaterBody(body))return "water";
  if(isTractorBody(body)||isSemiTrailer(body))return "bigRig";
  if(isCarTrailer(body))return "carTrailer";
  if(isTruckBody(body))return "truck";
  if(isBusBody(body))return "bus";
  if(isRacingBody(body))return "racing";
  const family=vehicleFamily(body);
  return family==="cycle"||family==="trike"?family:"car";
}

// The armor places a body legally has, in display order. This is the one helper every sheet part uses for a list
// of places (the schematic, the armor table and the GM's direct-damage selector).
export function legalArmorPlaces(design) {
  const body=text(design?.body);
  if(isCarTrailer(body))return trailerArmorPlaces(body,text(design?.trailerConversion));
  if(isSemiTrailer(body))return semiArmorPlaces(body);
  if(isWaterBody(body))return boatArmorPlaces(body,{top:["half","full"].includes(design?.boatTop)?design.boatTop:"none",deck:design?.boatDeck===true});
  if(isTruckBody(body)) {
    // A cab's six places, and the places its bed has: all six, the underbody alone on an open bed, no top on a
    // tipping bed, and none at all on a bare cab.
    const bed=bedArmorPlaces(text(design?.bed));
    return TRUCK_GROUP_ORDER.filter(place=>CAB_FACINGS.includes(place)||bed.includes(place));
  }
  if(vehicleFamily(body)==="cycle")return [...CYCLE_FACINGS];
  return [...bodyFacings(body)];
}

// Whether the design carries the armored box of an open truck bed, a flatbed car trailer or a 40-foot flatbed.
export function hasBedBox(design) {
  if(design?.bedBox!==true)return false;
  const body=text(design?.body);
  return isTruckBody(body)?design.bed==="open":isFlatbedTrailer(body)||isSemiFlatbed(body);
}

const plate=(armor,place)=>{
  const saved=record(armor?.[place])?armor[place]:{};
  return {plastic:{value:points(saved.value),max:points(saved.max)},metal:{value:points(saved.metal),max:points(saved.metalMax)}};
};
const plateStored=({plastic,metal})=>plastic.value+plastic.max+metal.value+metal.max>0;
// The visible text of a place's tile, which its accessible name must contain (WCAG 2.5.3): "Front · P 24/30 M 4/5".
// The metal part is left out where no metal is fitted.
export function plateText(label,{plastic,metal}) {
  return `${label} · P ${plastic.value}/${plastic.max}${metal.max>0||metal.value>0?` M ${metal.value}/${metal.max}`:""}`;
}
function tile(armor,place,label) {
  const points=plate(armor,place),fitted=points.plastic.max+points.metal.max>0;
  return {key:place,label,...points,fitted,breached:fitted&&points.plastic.value+points.metal.value===0,text:plateText(label,points)};
}

// The halves of a long body and the two sections of a truck, as the groups the tiles are laid out in.
function facingGroups(design,places,t) {
  const body=text(design?.body);
  if(isTruckBody(body)) {
    const bed=text(design?.bed),tall=tallBed(bed);
    return {divider:"cabJoin",cabShare:TRUCK_CAB_SHARE,
      groups:[{key:"cab",label:t("BA.Schematic.Cab","Cab"),facings:places.filter(place=>CAB_FACINGS.includes(place))},
        {key:"bed",label:t("BA.Schematic.Bed","Bed"),facings:places.filter(place=>BED_FACINGS.includes(place))}].filter(group=>group.facings.length),
      // A bed taller than the cab shows its front over the cab and hides the cab's back; an open bed or none does neither.
      exposure:{tallBed:tall,cabBack:!tall,bedFront:tall&&places.includes("bedFront")}};
  }
  if(isLongBody(body)||isYachtBody(body)||isOversizedHover(body)) {
    const back=places.filter(place=>isBackHalf(place)||place==="rear");
    return {divider:"midpoint",groups:[{key:"front",label:t("BA.Schematic.FrontHalf","Front half"),facings:places.filter(place=>!back.includes(place))},
      {key:"back",label:t("BA.Schematic.BackHalf","Back half"),facings:back}].filter(group=>group.facings.length)};
  }
  return {divider:null,groups:[{key:"body",label:t("BA.Schematic.Body","Body"),facings:[...places]}]};
}

function secondaryArmor(armor,key,label,t) {
  return {key,label,facings:SECONDARY_FACINGS.map(place=>tile(armor,place,sentenceCase(t(`BA.Schematic.Place.${place}`,place))))};
}

function runningGear(system,design,t) {
  const body=text(design?.body),wheels=Number.isInteger(design?.wheels)?design.wheels:undefined;
  const positions=attempt(()=>wheelPositions(design,wheels),[]);
  const saved=Array.isArray(system?.tires)?system.tires.filter(record):[];
  // The saved tires are what the game tracks; a record not yet built has none, and shows the design's positions.
  const tires=(saved.length?saved:positions.map(corner=>({corner}))).map((tire,index)=>{
    const corner=text(tire.corner)||positions[index]||"",label=text(tire.label)||sentenceCase(corner.replaceAll("-"," "))||t("BA.Schematic.Tire","Tire {number}",{number:index+1});
    const value=points(tire.value),max=points(tire.max),gone=tire.missing===true||tire.wheelLost===true;
    return {index,corner,label,value,max,missing:tire.missing===true,wheelLost:tire.wheelLost===true,burning:tire.burning===true,
      text:`${label} · ${gone?t("BA.Schematic.TireGone","gone"):`${value}/${max}`}`};
  });
  return {kind:tires.length?"wheels":isWaterBody(body)?"hull":isHoverBody(body)?"skirts":isHelicopterBody(body)?"landingGear":"none",positions,tires};
}

// What everyone at the table can see of the turrets, and what the owner and the GM see besides.
function turretRows(items,design,inspector,t) {
  const body=text(design?.body),parts=items.filter(installed);
  const rows=[];
  for(const item of parts) {
    const data=item.system;
    if(data.kind!=="turret"&&data.kind!=="fakeTurret")continue;
    const decoy=data.kind==="fakeTurret",lowered=!decoy&&data.popUp===true&&data.turretRaised!==true;
    const sidecar=data.onSidecar===true,place=sidecar?"turret":turretPlace(item);
    if(!inspector) {
      // A lowered pop-up turret is inside the vehicle; a destroyed imitation is gone (Compendium 1990 p. 83).
      if(lowered||decoy&&!whole(item))continue;
      rows.push({place,sidecar,label:CONCEALED_TURRET_NAME,intact:decoy||whole(item)});
      continue;
    }
    rows.push({id:idOf(item),place,sidecar,label:text(item.name)||CONCEALED_TURRET_NAME,intact:whole(item),decoy,popUp:data.popUp===true,lowered,
      manned:data.manned===true,gunner:data.manned===true&&text(data.assignedCrew)!=="",rocketPlatform:data.rocketPlatform===true,universal:data.universal===true});
  }
  // One turret stands higher than the other only where the viewer can see two: a lone turret, or one whose
  // partner is lowered out of this viewer's sight, carries no marker.
  const dual=[BACK_TURRET,"turret"].every(place=>rows.some(row=>!row.sidecar&&row.place===place));
  return rows.map(row=>{
    if(row.sidecar)return {...row,face:"top",higher:false,blockedEnds:[]};
    const blocked=attempt(()=>turretBlockedEnd(parts,design,row.place),"");
    return {...row,face:turretFace(body,row.place),higher:dual&&higherTurret(design)===row.place,blockedEnds:Array.isArray(blocked)?[...blocked]:blocked?[blocked]:[],
      position:row.place===BACK_TURRET?t("BA.Schematic.BackTurret","Back turret"):t("BA.Schematic.FrontTurret","Turret")};
  });
}

function weaponRows(items) {
  return items.filter(item=>item.type==="weapon"&&item.system.personal!==true).map(item=>({id:idOf(item),name:text(item.name),mount:text(item.system.mount)||"front",
    onSidecar:item.system.onSidecar===true,sponson:item.system.sponson===true,cargo:!installed(item),coverClosed:coverClosed(item.system),portPatched:portPatched(item.system),
    podSide:text(item.system.podSide),destroyed:!whole(item)}));
}

function guardRows(items,inspector) {
  return items.filter(item=>installed(item)&&item.system.kind==="wheelguard").flatMap(item=>{
    const data=item.system,decoy=isDecoyGuard(item),plastic=points(data.guardArmor?.value),metal=points(data.guardMetal?.value);
    if(inspector)return [{id:idOf(item),corner:text(data.guardCorner),label:text(item.name)||CONCEALED_WHEEL_GUARD_NAME,decoy,raised:data.guardRaised!==false,
      plastic:{value:plastic,max:points(data.guardArmor?.max)},metal:{value:metal,max:points(data.guardMetal?.max)}}];
    // A guard shot away is gone, real or imitation; a whole one looks the same either way.
    return plastic+metal>0?[{corner:text(data.guardCorner),label:CONCEALED_WHEEL_GUARD_NAME}]:[];
  });
}

function podZone(items,inspector) {
  if(inspector)return attempt(()=>podRows(items),[]).map(row=>({...row,label:CONCEALED_POD_NAME,
    weapons:items.filter(item=>installed(item)&&text(item.system.podSide)===row.side).map(item=>({id:idOf(item),name:text(item.name)}))}));
  return installedPods(items).filter(podWorking).map(pod=>({side:text(pod.system.mount),label:CONCEALED_POD_NAME}));
}

function carrierZone(items,inspector) {
  const carrier=fittedCarrier(items);
  if(!carrier)return null;
  const faces=CARRIER_FACES.map(face=>({key:face,label:sentenceCase(face),value:points(carrierArmor(carrier,face)),max:points(carrierArmorMax(carrier,face))}));
  return {faces,...(inspector?{id:idOf(carrier),spaces:points(carrier.system.capacity),cargo:carrierCargo(items).map(item=>({id:idOf(item),name:text(item.name)}))}:{})};
}

function ramRows(items,inspector) {
  return items.filter(item=>installed(item)&&RAM_FACE_KINDS.includes(item.system.kind)).map(item=>inspector
    ?{id:idOf(item),label:text(item.name)||CONCEALED_RAM_PLATE_NAME,mount:text(item.system.mount)||"front",sidecar:item.system.onSidecar===true,decoy:item.system.kind==="decoyRamplate"}
    :{label:CONCEALED_RAM_PLATE_NAME,mount:text(item.system.mount)||"front",sidecar:item.system.onSidecar===true});
}

// Rotors, landing gear, weapon wings and foils: a helicopter's zones, and a road and air hybrid's extra ones.
function rotorZone(system,design,craft,t) {
  const body=text(design?.body),turn=record(system?.turnState)?system.turnState:{};
  const heli=record(craft?.helicopter)?craft.helicopter:record(turn.heli)?turn.heli:{},coaxial=design?.cacr===true;
  const rotor=(key,label,value,max,armor)=>({key,label,value:Number.isFinite(value)?value:null,max:Number.isFinite(max)?max:null,armor:points(armor)});
  const rotors=coaxial
    ?[rotor("main",t("BA.Schematic.CoaxialRotors","Coaxial counter-rotating rotors"),heli.mainRotorDP,heli.mainRotorMaxDP,design.mainRotorArmor)]
    :[rotor("main",t("BA.Schematic.MainRotor","Main rotor"),heli.mainRotorDP,heli.mainRotorMaxDP,design?.mainRotorArmor),
      rotor("tail",t("BA.Schematic.TailRotor","Tail rotor"),heli.tailRotorDP,heli.tailRotorMaxDP,design?.tailRotorArmor)];
  const gear=design?.retractableLandingGear===true?{kind:"wheels",wheels:3,retractable:true,state:["extended","retracted","retracting","extending"].includes(heli.gearState)?heli.gearState:"extended"}
    :design?.pontoons===true?{kind:"pontoons",retractable:false,state:"fixed"}
    :isHelicopterBody(body)?{kind:"skids",retractable:false,state:"fixed",dp:HELICOPTER_SKID_DP[body]??null}:null;
  const wingSize=points(design?.weaponWingSize);
  return {coaxial,rotors,landingGear:gear,turretFace:isHelicopterBody(body)?"underbody":"top",
    wings:wingSize?{size:wingSize,armor:points(design.wingArmor),sides:["left","right"]}:null,maneuverFoils:points(design?.maneuverFoils),
    // Rotor craft armor is one material throughout: no plastic and metal on the same craft.
    mixedArmor:false,hybrid:hybrid(design),airborne:heli.airborne===true};
}

// The zones only one family has: skirts and fans, rotors and landing gear, a fifth wheel, a hitch, and so on.
function familyZones(family,system,design,craft,t) {
  const body=text(design?.body),turn=record(system?.turnState)?system.turnState:{};
  if(family==="helicopter")return rotorZone(system,design,craft,t);
  if(family==="cycle") {
    const fitted=windShellFitted(design);
    return {exposedSides:{sides:["left","right"],locations:[...CYCLE_SIDE_LOCATIONS],text:t("BA.Schematic.CycleSides","A cycle has no side armor: a hit from the left or right strikes the driver, the power plant, a weapon or a tire.")},
      windShell:fitted?{closed:windShellClosed(design),dp:windShellDP(design),armor:points(design.windShellArmor)}:null};
  }
  if(family==="trike")return {layout:design?.reversed===true?"twoFront":"oneFront"};
  if(family==="racing") {
    const zones={smallWheels:true,wheelguards:true};
    if(isDragster(body)) {
      const position=dragsterEnginePosition(design);
      zones.enginePosition={value:position,blockedEnd:dragsterTurretBlockedEnd(design),
        text:position==="front"?t("BA.Schematic.EngineFront","Front engine: a turret cannot fire into the front arc."):t("BA.Schematic.EngineRear","Rear engine: a turret cannot fire into the rear arc.")};
    }
    if(isFunnyCar(body))zones.shell={state:shellState(system?.doors)};
    return zones;
  }
  if(family==="bus")return {long:isLongBody(body),higherTurret:higherTurret(design)};
  if(family==="truck") {
    const bed=text(design?.bed),zones={bed,tallBed:tallBed(bed),cabDoors:design?.cabDoors===true};
    if(bed==="tipper") {
      const tipper=attempt(()=>readTipper(turn.tipper),null);
      zones.tipper=tipper?{mode:tipper.mode,percent:Math.round(100*tipper.position/TIPPER_MAX),spilling:tipper.spilling}:{mode:"unknown",percent:null,spilling:false};
    }
    return zones;
  }
  if(family==="carTrailer")return {conversion:text(design?.trailerConversion),flatbed:isFlatbedTrailer(body),
    tongue:{dp:attempt(()=>trailerTongueDP(body,text(design?.chassis)||"standard"),null)}};
  if(family==="bigRig") {
    if(isTractorBody(body))return {tractor:true,fifthWheel:{dp:FIFTH_WHEEL_DP,guard:points(design?.fifthWheelGuard)},
      windjammer:design?.windjammer===true?{armor:points(design.windjammerArmor),retractable:design.windjammerRetract===true,lowered:design.windjammerState?.lowered===true,blocksFrontTurret:windjammerBlocksFrontTurret(design)}:null,
      sleeper:isSleeperTractor(body),sleeperAreas:points(design?.sleeperAreas)};
    return {tractor:false,fullTrailer:isFullTrailer(design),frontWheels:points(design?.trailerFrontWheels),landingLegs:{dp:LANDING_LEG_DP},kingpin:text(design?.kingpin)||"standard",
      emergencyPlate:design?.emergencyPlate===true,wheelRamps:design?.wheelRamps===true,assaultRamp:design?.assaultRamp===true,flatbed:isSemiFlatbed(body)};
  }
  if(family==="water") {
    const boat=record(craft?.boat)?craft.boat:null;
    return {kind:isWatercraftFrame(body)?"watercraft":isYachtBody(body)?"yacht":"boat",top:text(design?.boatTop)||"none",deck:design?.boatDeck===true,
      propellers:points(design?.propellers),jetDrive:design?.jetDrive===true,hydrofoils:design?.hydrofoils===true,foilsRaised:turn.boat?.foilsRaised===true,
      twinHull:design?.twinHull===true,externalKeel:design?.externalKeel===true,weightedKeel:design?.weightedKeel===true,oars:points(design?.oars),status:boat};
  }
  if(family==="hovercraft") {
    const hover=record(craft?.hover)?craft.hover:record(turn.hover)?turn.hover:{},fans=Number.isInteger(design?.thrustFans)?design.thrustFans:3;
    const positions=hoverSkirtPositions(body),guards=Array.isArray(design?.skirtGuards)?design.skirtGuards:[];
    const skirts=positions.map((position,index)=>{
      const type=text(design?.skirts?.[position])||text(design?.skirtType)||"standard",built=points((HOVER_SKIRTS[body]?.[type]??HOVER_SKIRTS[body]?.standard)?.[2]);
      const live=record(hover.skirts?.[position])?hover.skirts[position]:null,guard=guards[index];
      const label=sentenceCase(placeLabel(position,body)),value=live?points(live.value):built,max=live?points(live.max):built;
      return {key:position,label,type,value,max,destroyed:max>0&&value===0,
        guard:typeof guard==="number"?{plastic:points(guard),metal:0}:record(guard)?{plastic:points(guard.plastic),metal:points(guard.metal)}:null,text:`${label} · ${value}/${max}`};
    });
    return {skirts,fireproofSkirts:design?.skirtFireproof===true,
      fans:{lift:{alive:hover.liftFanAlive!==false},thrust:{total:fans,alive:Number.isInteger(hover.thrustFansAlive)?hover.thrustFansAlive:fans},turbofans:design?.turbofans===true,
        armor:(Array.isArray(design?.fanArmor)?design.fanArmor:[]).map(points),armorType:text(design?.fanArmorType)||"plastic"},
      rearTurretBlocked:hoverTurretRearBlocked(fans),plenumCollapsed:hover.plenumCollapsed===true,verticalStabilizer:design?.verticalStabilizer===true};
  }
  return {};
}

function badges(family,system,design,zones,t) {
  const out=[],add=(key,label)=>out.push({key,label});
  if(hybrid(design))add("hybrid",t("BA.Schematic.Badge.Hybrid","Road and air hybrid"));
  if(family==="bigRig"&&zones.sleeper)add("sleeper",t("BA.Schematic.Badge.Sleeper","Sleeper cab"));
  if(family==="truck"&&zones.tipper)add("tipper",zones.tipper.percent===null?t("BA.Schematic.Badge.TipperUnknown","Tipping bed"):t("BA.Schematic.Badge.Tipper","Tipping bed raised {percent}%",{percent:zones.tipper.percent}));
  if(family==="hovercraft"&&zones.plenumCollapsed)add("plenum",t("BA.Schematic.Badge.Plenum","Air cushion collapsed"));
  if(family==="hovercraft"&&zones.rearTurretBlocked)add("rearBlock",t("BA.Schematic.Badge.RearBlock","Top weapons cannot fire to the rear"));
  if(family==="racing"&&zones.shell&&zones.shell.state!=="closed")add("shell",t("BA.Schematic.Badge.Shell","Body shell {state}",{state:zones.shell.state}));
  // An amphibious road body or hovercraft says which hull it is on.
  if(family!=="water"&&amphibiousHost(text(design?.body))&&record(system?.amphibious)&&Object.keys(system.amphibious).length)
    add("hull",afloat(system)?t("BA.Schematic.Badge.Afloat","Amphibious: afloat"):t("BA.Schematic.Badge.OnRoad","Amphibious: on the road"));
  return out;
}

// The whole schematic. `system` is the vehicle's saved system data and `items` its items (an array, or a collection
// with `contents`). `inspector` is whether the viewer may inspect the vehicle (its owner or the GM): pass the
// result of `equipmentInspector`. `revealDecoys` is the live close-range check (`seesDecoys`) and `encounter` the
// encounter state, which names the weapons already seen firing. `craft` may carry the live boat, hovercraft and
// helicopter status the sheet already builds; without it the saved turn state is read.
export function vehicleSchematic({system,items,inspector=false,revealDecoys=false,encounter=null,craft=null,i18n}={}) {
  const t=fallbackText(i18n),design=record(system?.design)?system.design:{},body=text(design.body),all=listOf(items),fitted=all.filter(installed);
  const family=schematicFamily(design),places=attempt(()=>legalArmorPlaces(design),[]);
  const facings=places.map(place=>tile(system?.armor,place,sentenceCase(placeLabel(place,body))));
  // Points saved on a place this body does not have: shown as a fault, never as a tile.
  const invalidFacings=ARMOR_RECORD_FACINGS.filter(place=>!places.includes(place)&&plateStored(plate(system?.armor,place)));
  const zones=familyZones(family,system,design,craft,t),layout=facingGroups(design,places,t);
  if(hybrid(design))zones.rotorcraft=rotorZone(system,design,craft,t);
  const sidecarFitted=family==="cycle"&&text(design.sidecar)!=="";
  const ports=attempt(()=>weaponDeclaration(fitted,{revealDecoys:revealDecoys===true}),[]);
  const model={family,familyLabel:t(`BA.Schematic.Family.${family}`,family==="water"&&zones.kind==="watercraft"?"Personal watercraft":family==="water"&&zones.kind==="yacht"?"Yacht":FAMILY_NAMES[family]),
    body,inspector:inspector===true,facings,invalidFacings,...layout,
    secondary:{
      sidecar:sidecarFitted?{...secondaryArmor(system?.sidecarArmor,"sidecarArmor",t("BA.Schematic.Sidecar","Sidecar"),t),attached:system?.sidecar?.attached!==false,side:design.sidecarSide==="left"?"left":"right"}:null,
      bedBox:hasBedBox(design)?secondaryArmor(system?.bedBoxArmor,"bedBoxArmor",t("BA.Schematic.BedBox","Armored box"),t):null},
    runningGear:runningGear(system,design,t),zones,
    turrets:turretRows(all,design,inspector===true,t),
    pods:podZone(all,inspector===true),carrier:carrierZone(all,inspector===true),
    ramPlates:ramRows(all,inspector===true),wheelGuards:guardRows(all,inspector===true),
    // What the vehicle's description gives everyone: each weapon by the class of its port and where it is.
    declaredPorts:ports.map(port=>({category:port.category,mount:port.mount,sidecar:port.sidecar,count:port.count,text:port.text})),
    weaponsSeenFiring:attempt(()=>knownWeapons(all,encounter),[]).map(weapon=>weapon.text),
    badges:[]};
  model.badges=badges(family,system,design,zones,t);
  if(inspector===true) {
    model.weapons=weaponRows(all);
    model.hubs=attempt(()=>hubRows(design,all),[]).filter(row=>row.fitted>0);
  }
  return model;
}

// What the focused-place inspector shows for one place: its armor, and what is mounted there. A viewer who may not
// inspect the vehicle gets the public armor points, the declared ports and the weapons seen firing, and no more.
// The weapons seen firing are the whole vehicle's list: each entry names its own place.
export function facingInspector(model,place) {
  const facing=model?.facings?.find(entry=>entry.key===place);
  if(!facing)return null;
  const turretFaces=TURRET_MOUNTS.filter(mount=>model.turrets.some(turret=>!turret.sidecar&&turret.place===mount&&turret.face===place));
  const here=mount=>mount===place||turretFaces.includes(mount);
  return {facing,ports:model.declaredPorts.filter(port=>!port.sidecar&&here(port.mount)),seenFiring:[...model.weaponsSeenFiring],
    turrets:model.turrets.filter(turret=>!turret.sidecar&&turret.face===place),ramPlates:model.ramPlates.filter(ram=>!ram.sidecar&&ram.mount===place),
    ...(model.inspector?{weapons:model.weapons.filter(weapon=>!weapon.cargo&&!weapon.onSidecar&&here(weapon.mount))}:{})};
}
