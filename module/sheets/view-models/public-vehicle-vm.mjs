// SPDX-License-Identifier: GPL-3.0-only
// Physically separate zero-tell Public Exterior view-model for vehicles.
// Zero Foundry globals. Neutralizes all 4 real-vs-decoy pairs, groups ports
// across the 8 PORT_CLASSES + 9th "Unclassified weapon" spaced (i+1)/(N+1),
// passes state to knownWeapons(items, state), and scopes seesDecoys strictly
// to fake weapon ports within a 1-inch 3D edge-to-edge gap.
import {counterGap} from "../../rules/explosion-blast.mjs";
import {DECLARATION_CLASSES,PORT_CLASSES,declaredWeaponPorts,knownWeapons} from "../../rules/weapon-declaration.mjs";
import {cornerLabel,isCorner} from "../../rules/corner-mounts.mjs";
import {RAM_FACE_KINDS} from "../../rules/equipment.mjs";
import {HUB_KIND} from "../../rules/armored-hubs.mjs";
import {vehicleFamily,wheelPositions} from "../../rules/vehicles.mjs";
import {bodyFacings,isTruckBody,placeLabel,tallBed} from "../../rules/armor-locations.mjs";
import {OVERSIZED_WHEELS,bedArmorPlaces,isBusBody,isTruckCab} from "../../rules/oversized.mjs";
import {isCarTrailer,isFlatbedTrailer,trailerArmorPlaces} from "../../rules/car-trailers.mjs";
import {isSemiFlatbed,isSemiTrailer,isTractorBody,semiArmorPlaces} from "../../rules/big-rigs.mjs";
import {isBoatHull} from "../../rules/boats.mjs";
import {BACK_TURRET,turretPlace} from "../../rules/turrets.mjs";

const CLASS_ORDER=Object.freeze([...PORT_CLASSES,"unclassified"]);
const BLADE_EXTERIOR_KINDS=Object.freeze(["bodyBlades","fakeBlades"]);
const ONE_INCH_TOLERANCE=1+1e-8;
const FEET_PER_INCH=15;

export function escapeHtml(value) {
  return String(value??"")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll("\"","&quot;")
    .replaceAll("'","&#39;");
}

export function formatKnownLocation({mount="front",sidecar=false},localize=text=>text) {
  const base=isCorner(mount)
    ?localize(cornerLabel(mount))
    :mount==="unrecorded"
      ?localize("unrecorded location")
      :mount===BACK_TURRET
        ?localize("back turret")
        :localize(String(mount));
  return sidecar?`${localize("sidecar")} ${base}`:base;
}

export function formatKnownWeapon(entry,localize=text=>text) {
  const name=String(entry?.name??"");
  const mount=entry?.mount??"unrecorded";
  const sidecar=entry?.sidecar===true;
  const locationLabel=formatKnownLocation({mount,sidecar},localize);
  const escapedName=escapeHtml(name);
  const escapedLocation=escapeHtml(locationLabel);
  return {
    name,
    escapedName,
    mount,
    sidecar,
    locationLabel,
    displayLabel:`${name}, ${locationLabel}`,
    safeHtml:`${escapedName}, ${escapedLocation}`,
    text:entry?.text??`${name}, ${locationLabel}`
  };
}

// Pure 3D edge-to-edge proximity check matching weapon-concealment.mjs seesDecoys:
// visible, non-preview, non-hidden, non-secret owned observer counter on the same
// scene & level within <= 1" 3D gap (horizontal counterGap + vertical elevation/15).
export function computeSeesDecoys({targetToken=null,observerTokens=[],sceneContext=null}={}) {
  if(sceneContext&&sceneContext.ready===false)return false;
  if(!targetToken||targetToken.isPreview||targetToken.isVisible!==true||targetToken.hidden||targetToken.isSecret)return false;
  const sceneId=sceneContext?.sceneId??targetToken.sceneId;
  if(!sceneId||targetToken.sceneId!==sceneId)return false;
  const targetUuid=targetToken.actorUuid;
  if(!targetUuid||!targetToken.pose)return false;
  const targetLevel=targetToken.level??null;
  const targetElev=Number(targetToken.elevation??0);
  for(const viewer of observerTokens??[]) {
    if(!viewer||viewer.isPreview||viewer.isVisible!==true||viewer.hidden||viewer.isSecret)continue;
    if(!viewer.isOwner)continue;
    if(!["driver","vehicle"].includes(viewer.actorType))continue;
    if(!viewer.actorUuid||viewer.actorUuid===targetUuid)continue;
    if(viewer.sceneId!==sceneId)continue;
    if((viewer.level??null)!==targetLevel)continue;
    if(!viewer.pose)continue;
    try {
      const gap=counterGap(viewer.pose,targetToken.pose);
      const dz=(Number(viewer.elevation??0)-targetElev)/FEET_PER_INCH;
      if(Math.hypot(gap,dz)<=ONE_INCH_TOLERANCE)return true;
    } catch {continue;}
  }
  return false;
}

function activeExteriorFacings(design={}) {
  const body=design?.body??"midsize";
  if(vehicleFamily(body)==="cycle")return ["front","rear"];
  if(isTruckCab(body)) {
    const cab=["front","left","right","top","underbody","cabBack"];
    return [...cab,...bedArmorPlaces(design.bed)];
  }
  if(isCarTrailer(body))return trailerArmorPlaces(body,design.trailerConversion??"");
  if(isSemiTrailer(body))return semiArmorPlaces(body);
  if(isBoatHull(body)) {
    const hasTop=design.boatTop==="half"||design.boatTop==="full";
    const hasDeck=Boolean(design.boatDeck)||body==="cruiser"||body==="yacht";
    return bodyFacings(body).filter(face=>((face!=="top"&&face!=="topBack")||hasTop)&&((face!=="deck"&&face!=="deckBack")||hasDeck));
  }
  return [...bodyFacings(body)];
}

// Deterministic exterior attachments with all 4 decoy pairs rendered identically.
function publicExteriorFittings(items) {
  const list=Array.isArray(items)?items.filter(item=>item&&typeof item==="object"&&item.system&&item.system.location!=="cargo"):[];
  const fittings=[];
  const seenTurret=new Set();
  let hasRamPlate=false;
  let hasBodyBlades=false;
  const guards=[];
  const hubs=[];

  for(const item of list) {
    const data=item.system;
    const intact=(data.durability?.value??1)>0;
    if(!intact)continue;
    // 1. Ram plate / fake ram plate -> identical exterior primitive.
    if(RAM_FACE_KINDS.includes(data.kind)) {
      hasRamPlate=true;
      continue;
    }
    // 2. Turret / fake turret -> identical exterior primitive (lowered pop-up turrets stay hidden).
    if(data.kind==="fakeTurret"||(data.kind==="turret"&&!data.onSidecar&&(!data.popUp||data.turretRaised===true))) {
      const mount=turretPlace(item);
      if(!seenTurret.has(mount)) {
        seenTurret.add(mount);
        fittings.push({kind:"turret",label:"Turret",mount,present:true});
      }
      continue;
    }
    // 3. Body blades / fake body blades -> identical exterior primitive.
    if(BLADE_EXTERIOR_KINDS.includes(data.kind)) {
      hasBodyBlades=true;
      continue;
    }
    // 4a. Wheel guards / decoy wheel guards -> identical exterior primitive (no guardFake/decoy field!).
    if(data.kind==="wheelguard") {
      guards.push({kind:"wheelguard",label:"Wheel guard",corner:String(data.guardCorner??""),raised:data.guardRaised!==false});
      continue;
    }
    // 4b. Armored hubs / decoy hubs -> identical exterior primitive.
    if(data.kind===HUB_KIND) {
      hubs.push({kind:"wheelHub",label:"Armored hub",corner:String(data.guardCorner??"")});
    }
  }

  if(hasRamPlate)fittings.push({kind:"ramPlate",label:"Ram plate",mount:"front",present:true});
  if(hasBodyBlades)fittings.push({kind:"bodyBlades",label:"Body blades",mount:"sides",present:true});
  guards.sort((a,b)=>a.corner.localeCompare(b.corner)||Number(b.raised)-Number(a.raised));
  hubs.sort((a,b)=>a.corner.localeCompare(b.corner));
  fittings.push(...guards,...hubs);
  fittings.sort((a,b)=>a.kind.localeCompare(b.kind)||String(a.mount??a.corner??"").localeCompare(String(b.mount??b.corner??"")));
  return fittings;
}

function buildPublicPorts(items,revealDecoys) {
  const rawPorts=declaredWeaponPorts(Array.isArray(items)?items:[],{revealDecoys});
  const byMount=new Map();
  for(const port of rawPorts) {
    if(!port)continue;
    const count=Math.max(1,Number(port.count??1));
    const mountKey=`${port.sidecar?"sidecar:":"main:"}${port.mount}`;
    let list=byMount.get(mountKey);
    if(!list){list=[];byMount.set(mountKey,list);}
    for(let n=0;n<count;n++) {
      list.push({
        category:port.category,
        label:DECLARATION_CLASSES[port.category]??DECLARATION_CLASSES.unclassified,
        mount:port.mount,
        sidecar:port.sidecar===true,
        location:port.location,
        ...(revealDecoys&&port.decoy?{decoyObserved:true}:{})
      });
    }
  }

  const placed=[];
  for(const list of byMount.values()) {
    list.sort((a,b)=>CLASS_ORDER.indexOf(a.category)-CLASS_ORDER.indexOf(b.category));
    const total=list.length;
    for(let i=0;i<total;i++) {
      placed.push({...list[i],index:i,totalOnMount:total,positionFraction:(i+1)/(total+1)});
    }
  }
  placed.sort((a,b)=>Number(a.sidecar)-Number(b.sidecar)||a.mount.localeCompare(b.mount)||a.index-b.index);
  return placed;
}

// Where the wheels are, which anyone can count. A record's own wheel number matters only on a body that has a choice.
function publicWheels(design,body,family) {
  if(isBusBody(body)||isTruckCab(body)||isTractorBody(body))return wheelPositions(design,OVERSIZED_WHEELS);
  if(isCarTrailer(body)||isSemiTrailer(body))return wheelPositions(design);
  return wheelPositions(design,family==="cycle"?2:family==="trike"?3:Number(design.wheels)===6?6:4);
}

export function buildPublicVehicleVM({vehicle={},items=[],state=null,sceneContext=null,targetToken=null,observerTokens=[],seesDecoysOverride=null,localize=text=>text}={}) {
  const system=vehicle?.system??vehicle??{};
  const design=system.design??{};
  const body=design.body??"midsize";
  const family=vehicleFamily(body);
  const closeInspection=typeof seesDecoysOverride==="boolean"
    ?seesDecoysOverride
    :computeSeesDecoys({targetToken,observerTokens,sceneContext});

  const facings=activeExteriorFacings(design).map(face=>({
    facing:face,
    label:placeLabel(face,body),
    hiddenBehindBed:isTruckBody(body)&&face==="cabBack"&&tallBed(design.bed)
  }));

  const ports=buildPublicPorts(items,closeInspection);
  const fired=knownWeapons(items,state).map(entry=>formatKnownWeapon(entry,localize));
  const fittings=publicExteriorFittings(items);

  return {
    view:"public-exterior",
    name:String(vehicle?.name??""),
    body,
    family,
    destroyed:Boolean(system.destroyed),
    speed:Number(system.speed??0),
    seesDecoys:closeInspection,
    portClasses:[...CLASS_ORDER],
    facings,
    wheels:publicWheels({...design,body},body,family),
    bed:isTruckCab(body)?String(design.bed??""):"",
    ports,
    knownWeapons:fired,
    fittings,
    hasSidecar:Boolean(design.sidecar)&&system.sidecar?.attached!==false,
    sidecarSide:system.sidecar?.side||design.sidecarSide||"right",
    hasBedBox:Boolean(design.bedBox)&&((isTruckCab(body)&&design.bed==="open")||isFlatbedTrailer(body)||isSemiFlatbed(body))
  };
}
