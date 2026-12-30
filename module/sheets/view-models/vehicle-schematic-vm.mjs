// SPDX-License-Identifier: GPL-3.0-only
// Pure zero-Foundry view-model for the 11-family Vehicle Wireframe Blueprint.
// Covers all 67 BODIES, authoritative per-pool accounting, proportional bars
// with conditional 1/6 ticks, 0-space rails (01-99 / 100+), host-attached gear,
// sidecarArmor/bedBoxArmor sub-boards, 10-wheel buses, truck bed collapse, and
// 45 interiorOrderOffered bodies via interiorGroups().
import {BODIES,construction,weaponSpacesByFacing} from "../../rules/construction.mjs";
import {facingLimits} from "../../rules/facing-limits.mjs";
import {interiorGroups,interiorOrder,interiorOrderOffered} from "../../rules/interior-layout.mjs";
import {BASE_FACINGS,CAB_FACINGS,bodyFacings,isBedFacing,isLongBody,isTruckBody,placeLabel,tallBed} from "../../rules/armor-locations.mjs";
import {rearCorner} from "../../rules/corner-mounts.mjs";
import {isRacingBody,vehicleFamily,wheelPositions} from "../../rules/vehicles.mjs";
import {OVERSIZED_WHEELS,OPEN_BED_BOX_SPACES,TIPPER_WEAPON_SPACES,bedArmorPlaces,isBusBody,isTruckCab} from "../../rules/oversized.mjs";
import {FLATBED_BOX_SPACES,isCarTrailer,isFlatbedTrailer,trailerArmorPlaces} from "../../rules/car-trailers.mjs";
import {SEMI_FLATBED_BOX_SPACES,isSemiFlatbed,isSemiTrailer,isTractorBody,semiArmorPlaces} from "../../rules/big-rigs.mjs";
import {isBoatHull,isWatercraftFrame,boatWeaponMountError} from "../../rules/boats.mjs";
import {hoverSkirtPositions,hoverWeaponMountError,isHoverBody,isOversizedHover} from "../../rules/hovercraft.mjs";
import {HELICOPTER_TURRET_CAPACITY,helicopterWeaponMountError,isHelicopterBody} from "../../rules/helicopters.mjs";
import {restrictedMountRefusal} from "../../rules/restricted-mounts.mjs";
import {booster} from "../../rules/rocket-boosters.mjs";
import {wingLimits} from "../../rules/air-marine-fittings.mjs";
import {BACK_TURRET,GUNNER_TURRET,TURRET_MOUNTS,higherTurret,isTurretMount,platformRocket,rocketPlatform,turretPlace} from "../../rules/turrets.mjs";
import {POD_KIND,POD_MOUNTS,POD_SIDES,installedPods,podWeapons,podded} from "../../rules/weapon-pods.mjs";
import {SIDECAR_FRAMES} from "../../rules/cycles-trikes.mjs";
import {installedCover} from "../../rules/weapon-covers.mjs";
import {componentArmorFitted,componentArmorShared} from "../../rules/component-armor.mjs";
import {fireInsulated} from "../../rules/fire-insulation.mjs";
import {CARGO_PLANT} from "../../rules/second-plant.mjs";

const EPS=1e-6;
const itemId=item=>item?.id??item?._id??"";
const isThird=value=>Math.abs(value*3-Math.round(value*3))<EPS&&Math.abs(value-Math.round(value))>EPS;
const isHalf=value=>Math.abs(value*2-Math.round(value*2))<EPS&&Math.abs(value-Math.round(value))>EPS;

export function formatSpaceFraction(value) {
  const n=Number(value??0);
  if(!Number.isFinite(n))return "0";
  const rounded=Math.round(n*6)/6;
  const whole=Math.floor(rounded+EPS);
  const frac=rounded-whole;
  if(frac<EPS)return String(whole);
  if(Math.abs(frac-1/3)<EPS)return whole?`${whole} 1/3`:"1/3";
  if(Math.abs(frac-2/3)<EPS)return whole?`${whole} 2/3`:"2/3";
  if(Math.abs(frac-0.5)<EPS)return whole?`${whole}.5`:"0.5";
  return String(Math.round(n*100)/100);
}

export function spaceFractionSpeech(value) {
  const text=formatSpaceFraction(value);
  if(text==="1/3")return "one-third space";
  if(text==="2/3")return "two-thirds space";
  if(text==="0.5")return "half space";
  if(text==="1")return "1 space";
  return `${text} spaces`;
}

export function formatRailBadge(index) {
  const num=index+1;
  return num<100?String(num).padStart(2,"0"):String(num);
}

export function blueprintFamily(body) {
  if(isHelicopterBody(body))return "helicopter";
  if(isHoverBody(body))return "hovercraft";
  if(isBoatHull(body)||isWatercraftFrame(body))return "boat";
  if(isTractorBody(body)||isSemiTrailer(body))return "bigRig";
  if(isCarTrailer(body))return "carTrailer";
  if(isTruckCab(body))return "truck";
  if(isBusBody(body))return "bus";
  if(isRacingBody(body))return "racing";
  if(vehicleFamily(body)==="trike")return "trike";
  if(vehicleFamily(body)==="cycle")return "cycle";
  return "car";
}

export function activeFacingsFor(design) {
  const body=design.body??"midsize";
  if(vehicleFamily(body)==="cycle")return ["front","rear"];
  if(isTruckCab(body))return [...CAB_FACINGS,...bedArmorPlaces(design.bed)];
  if(isCarTrailer(body))return trailerArmorPlaces(body,design.trailerConversion??"");
  if(isSemiTrailer(body))return semiArmorPlaces(body);
  if(isBoatHull(body)) {
    const hasTop=design.boatTop==="half"||design.boatTop==="full";
    const hasDeck=Boolean(design.boatDeck)||body==="cruiser"||body==="yacht";
    return bodyFacings(body).filter(face=>((face!=="top"&&face!=="topBack")||hasTop)&&((face!=="deck"&&face!=="deckBack")||hasDeck));
  }
  return [...bodyFacings(body)];
}

function hostAttachmentsFor(item) {
  const data=item?.system??item??{};
  const list=[];
  if(data.weaponCover)list.push({kind:"weaponCover",label:"Weapon cover",spaces:installedCover(data).space});
  if(Array.isArray(data.magazines)&&data.magazines.length)list.push({kind:"magazines",label:`Extra magazine${data.magazines.length===1?"":"s"} (${data.magazines.length})`,spaces:data.magazines.length});
  if(componentArmorFitted(data))list.push({kind:"componentArmor",label:"Component armor",spaces:1});
  if(fireInsulated(data))list.push({kind:"fireInsulation",label:"Fire insulation",spaces:1});
  if(data.ammoEjector)list.push({kind:"ammoEjector",label:"Ammo ejector",spaces:0});
  if(data.protectedAmmo)list.push({kind:"protectedAmmo",label:"Protected ammo storage",spaces:1});
  if(data.stabilized)list.push({kind:"stabilized",label:"Weapon stabilizer",spaces:0});
  if(data.silencer)list.push({kind:"silencer",label:"Weapon silencer",spaces:0});
  return list;
}

function buildBar({limit,used,contributingItems}) {
  const segments=contributingItems.filter(entry=>entry.spaces>0).map(entry=>({
    id:entry.id,
    name:entry.name,
    spaces:entry.spaces,
    label:formatSpaceFraction(entry.spaces),
    speech:spaceFractionSpeech(entry.spaces)
  }));
  const hasThird=segments.some(seg=>isThird(seg.spaces));
  const hasHalf=segments.some(seg=>isHalf(seg.spaces));
  const showSixthTicks=hasThird&&hasHalf;
  const total=limit===null?Math.max(used,1):Math.max(limit,used,0);
  return {
    segments,
    total,
    used,
    overage:limit===null?0:Math.max(0,used-limit),
    showSixthTicks,
    tickStep:showSixthTicks?1/6:null
  };
}

function makePool({poolId,label,kind,limit,used,applicable=true,exempt=false,rocketOnly=false,mount=null,podSide=null,wingSide=null,sharedCap=null,contributingItems=[],nonSpaceConstraints=[],refusalReasons=[]}) {
  const rawUsed=used===null?null:Number(used),rawOver=rawUsed===null||exempt||limit===null?0:rawUsed-limit,overage=rawOver>EPS?rawOver:0;
  const remaining=rawUsed===null||exempt||limit===null?null:(Math.abs(limit-rawUsed)<=EPS?0:limit-rawUsed);
  const statusLabel=exempt?"No facing limit":rawUsed===null?(refusalReasons[0]||"Totals unavailable"):!applicable?(refusalReasons[0]||"0 spaces — cannot mount here"):limit===0?"0 spaces — cannot mount here":`${formatSpaceFraction(rawUsed)} / ${formatSpaceFraction(limit)}`;
  return {poolId,destinationId:poolId,label,kind,limit,used:rawUsed,remaining,overage,applicable,exempt,rocketOnly,mount,podSide,wingSide,sharedCap,statusLabel,contributingItems,nonSpaceConstraints,refusalReasons,bar:buildBar({limit,used:rawUsed??0,contributingItems})};
}

export function itemSpaceUsage(item) {
  const data=item?.system??item??{},qty=Number(data.quantity??1)||1,raw=Number.isFinite(Number(data.spaces))?Number(data.spaces):0;
  return (raw+(item?.type==="weapon"?installedCover(data).space:0))*qty;
}

function itemSpaceParts(item,{allItems=[]}={}) {
  const data=item?.system??item??{},qty=Number(data.quantity??1)||1,inCargo=data.location==="cargo";
  const baseAndCover=itemSpaceUsage(item),magSpaces=(Array.isArray(data.magazines)?data.magazines.length:0)*qty,protectedSpace=!inCargo&&data.protectedAmmo?1:0;
  let armorSpace=0;
  if(!inCargo&&componentArmorFitted(data)) {
    const id=itemId(item),shared=id&&allItems.length?componentArmorShared(allItems,item):null;
    if(!shared||itemId(shared[0])===id)armorSpace=1;
  }
  return {baseAndCover,magSpaces,protectedSpace,shieldSpace:armorSpace+(!inCargo&&fireInsulated(data)?1:0)};
}

function destinationSpaceUsage(item,kind,{allItems=[]}={}) {
  const p=itemSpaceParts(item,{allItems});
  if(kind==="turret")return p.baseAndCover+(item?.type==="weapon"?p.shieldSpace:0);
  if(kind==="facing")return p.baseAndCover+p.protectedSpace;
  if(kind==="pod"||kind==="sidecarTurret")return p.baseAndCover;
  if(kind==="wing"||kind==="sidecar"||kind==="cargo")return p.baseAndCover+p.magSpaces;
  return p.baseAndCover+p.magSpaces+p.protectedSpace+p.shieldSpace;
}

function itemSummary(item,{kind="interior",allItems=[]}={}) {
  const data=item?.system??item??{},qty=Number(data.quantity??1)||1;
  return {id:itemId(item),name:String(item?.name??""),type:item?.type??"component",kind:String(data.kind??""),mount:String(data.mount??"front"),spaces:destinationSpaceUsage(item,kind,{allItems}),weight:(Number(data.weight??0)||0)*qty,hostAttachments:hostAttachmentsFor(item)};
}

export function projectCandidateForPool(pool,candidate) {
  const raw=candidate?.system??candidate??{},loc=raw.location==="cargo"?"equipment":(raw.location??"equipment");
  const base={...raw,location:loc,podSide:"",wingSide:"",onSidecar:false};
  const patch=pool.kind==="cargo"?{location:"cargo"}
    :pool.kind==="pod"?{mount:["front","rear"].includes(raw.mount)?raw.mount:"front",podSide:pool.podSide??""}
      :pool.kind==="turret"?{mount:pool.mount??pool.poolId}
        :pool.kind==="facing"?{mount:pool.mount??raw.mount??"front"}
          :pool.kind==="wing"?{wingSide:pool.wingSide??""}
            :pool.kind==="sidecarTurret"?{onSidecar:true,mount:"turret"}
              :pool.kind==="sidecar"?{onSidecar:true}:{};
  return {...candidate,type:candidate?.type??"component",system:{...base,...patch}};
}

function evaluateDrop(pool,candidate,mode,{body,design={},interiorPool=null,cargoPool=null,sidecarPool=null,constructionUnavailable=false}={}) {
  if(mode!=="edit"||!candidate)return null;
  if(constructionUnavailable||pool.used===null)return {valid:false,reasons:["Construction totals are unavailable; resolve design errors before adding items."],projectedUsed:null,projectedOverage:null};
  const projected=projectCandidateForPool(pool,candidate),data=projected.system,parts=itemSpaceParts(projected),addSpace=destinationSpaceUsage(projected,pool.kind),reasons=[];
  if(!pool.applicable)reasons.push(...(pool.refusalReasons.length?pool.refusalReasons:["Cannot mount here."]));
  if(pool.kind==="interior"&&projected.type==="weapon")reasons.push("Choose a weapon mount or the cargo bay.");
  if(data.personal===true)reasons.push("Assign carried personal equipment to character loadouts, rather than vehicle mounts.");
  if(pool.rocketOnly&&!platformRocket(projected))reasons.push("A rocket platform or rocket pod holds only rockets that are fired once.");
  if(["facing","turret","pod","sidecarTurret"].includes(pool.kind)) {
    const isWeapon=projected.type==="weapon",isSponson=data.kind==="sponson"&&pool.kind==="facing";
    if(!isWeapon&&!isSponson&&!(booster(projected)&&!["turret","sidecarTurret"].includes(pool.kind)))reasons.push("Only weapons can mount in this weapon bay.");
    else if(isSponson&&!["left","right","rear"].includes(pool.mount))reasons.push("A side turret goes on the left, right or rear, with ordinary elevation.");
    else if(isWeapon) {
      const restricted=restrictedMountRefusal(data,pool.kind==="sidecarTurret"?"cycleHeavy":body);
      if(restricted)reasons.push(restricted);
      if(pool.kind!=="pod"&&pool.kind!=="sidecarTurret") {
        const craftErr=boatWeaponMountError(body,data.kind,data.mount)||hoverWeaponMountError(body,data.kind,data.mount)||helicopterWeaponMountError(body,data.kind,data.mount);
        if(craftErr)reasons.push(craftErr);
      }
    }
  } else if(pool.kind==="sidecar"&&projected.type==="weapon") {
    const restricted=restrictedMountRefusal(data,"cycleHeavy");
    if(restricted)reasons.push(restricted);
  }
  if(pool.kind==="wing"&&(!addSpace||["plant","turret","rotorCamera"].includes(data.kind)||isTurretMount(data.mount)))reasons.push("Only space-taking equipment and fixed weapons fit in a wing.");
  const projectedUsed=pool.used+addSpace,rawOver=pool.exempt||pool.limit===null?0:projectedUsed-pool.limit,projectedOverage=rawOver>EPS?rawOver:0;
  if(projectedOverage>0)reasons.push("Exceeds available space in this pool.");
  const totalBody=parts.baseAndCover+parts.magSpaces+parts.protectedSpace+parts.shieldSpace;
  let interiorDelta=0,cargoDelta=0,sharedCapDelta=addSpace;
  if(pool.kind==="facing") {
    if(isTruckCab(body)&&isBedFacing(pool.mount)){cargoDelta=totalBody;sharedCapDelta=totalBody;}
    else if(isHelicopterBody(body)&&pool.mount==="rear"&&(cargoPool?.limit??0)>0){cargoDelta=parts.baseAndCover+parts.magSpaces+parts.protectedSpace;interiorDelta=parts.shieldSpace;}
    else {interiorDelta=totalBody;sharedCapDelta=totalBody;}
  } else if(pool.kind==="turret") {
    if(isTruckCab(body)&&pool.mount===BACK_TURRET){cargoDelta=parts.magSpaces+parts.protectedSpace;sharedCapDelta=cargoDelta;}
    else interiorDelta=parts.magSpaces+parts.protectedSpace;
  } else if(pool.kind==="pod")interiorDelta=parts.magSpaces+parts.protectedSpace+parts.shieldSpace;
  else if(pool.kind==="wing")interiorDelta=parts.shieldSpace;
  if(pool.sharedCap&&sharedCapDelta>0&&pool.sharedCap.used+sharedCapDelta>pool.sharedCap.limit+EPS)reasons.push(`Exceeds shared ${pool.sharedCap.label} capacity (${formatSpaceFraction(pool.sharedCap.limit)} spaces).`);
  if(pool.kind!=="interior"&&interiorDelta>0&&interiorPool?.limit!==null&&interiorPool?.used!==null&&interiorPool.used+interiorDelta>interiorPool.limit+EPS)reasons.push("Exceeds available interior space.");
  const softCargo=(isTruckCab(body)&&design.bed==="open")||isSemiFlatbed(body);
  if(pool.kind!=="cargo"&&cargoDelta>0&&!softCargo&&cargoPool?.limit!==null&&cargoPool?.used!==null&&cargoPool.used+cargoDelta>cargoPool.limit+EPS)reasons.push("Exceeds available cargo space.");
  if(pool.kind==="sidecarTurret"&&parts.magSpaces>0&&sidecarPool?.limit!==null&&sidecarPool?.used!==null&&sidecarPool.used+parts.magSpaces>sidecarPool.limit+EPS)reasons.push("Exceeds available sidecar body space.");
  return {valid:reasons.length===0,reasons,projectedUsed,projectedOverage};
}

function armorBoard(facings,armorData={},body) {
  return facings.map(face=>{
    const cell=armorData?.[face]??{};
    const plastic=Number(cell.value??0),plasticMax=Number(cell.max??plastic);
    const metal=Number(cell.metal??0),metalMax=Number(cell.metalMax??metal);
    return {
      facing:face,
      label:body?placeLabel(face,body):face,
      plastic,plasticMax,metal,metalMax,
      hasMetal:metalMax>0||metal>0,
      breached:plastic+metal<=0&&(plasticMax>0||metalMax>0)
    };
  });
}

export function buildVehicleSchematicVM({vehicle={},items=[],constructionResult=null,facingLimitsResult=null,mode="view",activeDrag=null,hoveredPreset=null}={}) {
  const system=vehicle?.system??vehicle??{};
  const design=system.design??{};
  const body=design.body??"midsize";
  if(!Object.hasOwn(BODIES,body))throw new RangeError(`Unknown vehicle body: ${body}`);

  const family=blueprintFamily(body);
  const list=Array.isArray(items)?items.filter(item=>item&&typeof item==="object"):[];
  const limits=facingLimitsResult??facingLimits(design);
  let stats=constructionResult;
  let constructionUnavailable=false;
  let constructionFailure="";
  if(!stats) {
    try {
      const mapPoints=(places,src,key)=>Object.fromEntries(places.map(f=>[f,Number(src?.[f]?.[key]??0)]));
      const fullFacings=bodyFacings(body),trailerBody=isCarTrailer(body)||isSemiTrailer(body),roster=Array.isArray(system.crew)?system.crew:[];
      const nonPass=roster.filter(m=>m?.role!=="passenger").length,pass=roster.filter(m=>m?.role==="passenger").length;
      const crewInputs=roster.length
        ?{crew:trailerBody?nonPass:(nonPass||1),gunners:roster.filter(m=>["gunner","tripodGunner"].includes(m?.role)).length,tripodOperators:roster.filter(m=>m?.role==="tripodGunner").length,passengers:isBusBody(body)?Math.max(0,pass-Number(design.luxuryPassengers??0)):pass}
        :(trailerBody&&design.crew===undefined?{crew:0}:{});
      const sidecarInputs=design.sidecar?{sidecarPassenger:Boolean(system.sidecar?.passengerId),sidecarAttached:system.sidecar?.attached!==false}:{};
      stats=construction({...design,...crewInputs,...sidecarInputs,armor:mapPoints(fullFacings,system.armor,"max"),metal:mapPoints(fullFacings,system.armor,"metalMax"),sidecarArmor:mapPoints(BASE_FACINGS,system.sidecarArmor,"max"),sidecarMetal:mapPoints(BASE_FACINGS,system.sidecarArmor,"metalMax"),bedBoxArmor:mapPoints(BASE_FACINGS,system.bedBoxArmor,"max"),bedBoxMetal:mapPoints(BASE_FACINGS,system.bedBoxArmor,"metalMax"),items:list});
    } catch(error) {
      constructionUnavailable=true;
      constructionFailure=error?.message||"Construction totals could not be calculated.";
      stats={spaces:limits.spaces,usedSpaces:null,cargoSpaces:limits.cargoSpaces,cargoUsed:null,weight:null,maxLoad:null,cost:null,wheels:isBusBody(body)?OVERSIZED_WHEELS:0,errors:[constructionFailure],valid:false};
    }
  }

  const activeFacings=activeFacingsFor(design);
  const hullFacings=bodyFacings(body);
  const facingUsed={...weaponSpacesByFacing(list.filter(item=>{const d=item.system??item;return !d.wingSide&&!(item.type==="weapon"&&d.sponson);}))};
  for(const item of list) {
    const d=item.system??item;
    if(d.location==="cargo"||d.onSidecar||podded(item)||d.wingSide)continue;
    const face=d.mount??"front";
    if(d.kind==="sponson")facingUsed[face]=(facingUsed[face]??0)+itemSpaceUsage(item);
    else if(item.type==="weapon"&&d.sponson&&Array.isArray(d.magazines)&&d.magazines.length)facingUsed[face]=(facingUsed[face]??0)+d.magazines.length;
    if(item.type==="weapon"&&d.protectedAmmo&&hullFacings.includes(face))facingUsed[face]=(facingUsed[face]??0)+1;
  }
  const weaponFacings=[...activeFacings];
  for(const face of Object.keys(limits.facings)) {
    if(weaponFacings.includes(face))continue;
    if(limits.facings[face]?.applicable||(facingUsed[face]??0)>0)weaponFacings.push(face);
  }
  const hasBedBox=Boolean(design.bedBox)&&((isTruckCab(body)&&design.bed==="open")||isFlatbedTrailer(body)||isSemiFlatbed(body));
  const bedBoxLimit=isTruckCab(body)?OPEN_BED_BOX_SPACES:isSemiFlatbed(body)?SEMI_FLATBED_BOX_SPACES:FLATBED_BOX_SPACES;
  const bedBoxUsed=hasBedBox
    ?list.filter(item=>{
      const d=item.system??item;
      return item.type==="weapon"&&d.location!=="cargo"&&!d.onSidecar&&!podded(item)&&(isTruckCab(body)?(isBedFacing(d.mount)||d.mount===BACK_TURRET):true);
    }).reduce((sum,entry)=>{
      const d=entry.system??entry;
      const parts=itemSpaceParts(entry,{allItems:list});
      if(isTurretMount(d.mount))return sum+(isTruckCab(body)?parts.magSpaces+parts.protectedSpace:parts.baseAndCover+parts.shieldSpace);
      return sum+parts.baseAndCover+parts.magSpaces+parts.protectedSpace+parts.shieldSpace;
    },0)
    :0;
  const pools=[];

  // 1. Interior & Cargo pools.
  const cargoLimit=stats.cargoSpaces??limits.cargoSpaces??0;
  const softCargo=(isTruckCab(body)&&design.bed==="open")||isSemiFlatbed(body);
  const isGround=!isBoatHull(body)&&!isWatercraftFrame(body)&&!isHoverBody(body)&&!isHelicopterBody(body);
  const cargoOverflow=!constructionUnavailable&&isGround&&!softCargo
    ?Math.max(0,(stats.cargoUsed??0)-Math.max(cargoLimit,stats.bedFixed??0))
    :0;
  const interiorUsed=constructionUnavailable?null:(stats.usedSpaces??0)+cargoOverflow;
  const interiorItems=[],cargoItems=[];
  for(const item of list) {
    const d=item.system??item;
    if(d.location==="cargo"||d.location===CARGO_PLANT){cargoItems.push(itemSummary(item,{kind:"cargo",allItems:list}));continue;}
    if(d.onSidecar||podded(item)||d.wingSide)continue;
    const isBed=isTruckCab(body)&&((item.type==="weapon"||d.kind==="sharedMagazine")?!(item.type==="weapon"&&(isTurretMount(d.mount)||d.sponson))&&(isBedFacing(d.mount)||rearCorner(d.mount)):d.kind==="turret"&&d.mount===BACK_TURRET);
    if(isBed){cargoItems.push(itemSummary(item,{kind:"interior",allItems:list}));continue;}
    if(isHelicopterBody(body)&&cargoLimit>0&&item.type==="weapon"&&d.mount==="rear") {
      const p=itemSpaceParts(item,{allItems:list});
      cargoItems.push({...itemSummary(item,{kind:"cargo",allItems:list}),spaces:p.baseAndCover+p.magSpaces+p.protectedSpace});
      if(p.shieldSpace>0)interiorItems.push({...itemSummary(item,{kind:"interior",allItems:list}),spaces:p.shieldSpace});
      continue;
    }
    if(item.type==="weapon"&&(isTurretMount(d.mount)||d.sponson))continue;
    interiorItems.push(itemSummary(item,{kind:"interior",allItems:list}));
  }
  const interiorPool=makePool({
    poolId:"interior",
    label:"Interior",
    kind:"interior",
    limit:stats.spaces??limits.spaces,
    used:interiorUsed,
    applicable:!constructionUnavailable,
    contributingItems:interiorItems,
    nonSpaceConstraints:cargoOverflow>0?[`Includes ${formatSpaceFraction(cargoOverflow)} spaces of cargo overflow`]:[],
    refusalReasons:constructionUnavailable?[constructionFailure]:[]
  });
  pools.push(interiorPool);

  const cargoPool=makePool({
    poolId:"cargo",
    label:isTruckCab(body)?"Load bed":"Cargo",
    kind:"cargo",
    limit:cargoLimit,
    used:constructionUnavailable?null:(stats.cargoUsed??0),
    applicable:!constructionUnavailable&&cargoLimit>0,
    contributingItems:cargoItems,
    refusalReasons:constructionUnavailable?[constructionFailure]:cargoLimit>0?[]:["0 spaces — cannot mount here"]
  });
  pools.push(cargoPool);

  // 2. Per-facing pools (independent from active armor facings so open-bed boxes & flatbeds expose valid weapon destinations).
  for(const face of weaponFacings) {
    const lim=limits.facings[face]??{limit:0,applicable:false,exempt:false,reason:""};
    const faceItems=[];
    for(const item of list) {
      const d=item.system??item;
      if(d.location==="cargo"||d.onSidecar||podded(item)||d.wingSide||(d.mount??"front")!==face)continue;
      if((item.type==="weapon"&&!d.sponson)||booster(item)||d.kind==="sponson") {
        faceItems.push(itemSummary(item,{kind:"facing",allItems:list}));
      } else if(item.type==="weapon"&&d.sponson) {
        const extra=(Array.isArray(d.magazines)?d.magazines.length:0)+(d.protectedAmmo&&hullFacings.includes(face)?1:0);
        if(extra>0)faceItems.push({...itemSummary(item,{kind:"facing",allItems:list}),spaces:extra});
      }
    }
    const usesBoxCap=hasBedBox&&(isTruckCab(body)?isBedFacing(face):true);
    pools.push(makePool({
      poolId:`facing:${face}`,
      label:placeLabel(face,body),
      kind:"facing",
      mount:face,
      limit:lim.limit,
      used:facingUsed[face]??0,
      applicable:lim.applicable,
      exempt:lim.exempt,
      sharedCap:usesBoxCap?{label:"armored box",used:bedBoxUsed,limit:bedBoxLimit}:null,
      contributingItems:faceItems,
      nonSpaceConstraints:usesBoxCap?[`Shares ${bedBoxLimit}-space armored box capacity (${formatSpaceFraction(bedBoxUsed)}/${bedBoxLimit} used)`]:[],
      refusalReasons:lim.reason?[lim.reason]:[]
    }));
  }

  // 3. Turret pools (main & back turret when present or supported).
  const installedTurrets=list.filter(item=>{
    const d=item.system??item;
    return d.kind==="turret"&&d.location!=="cargo"&&!d.onSidecar;
  });
  for(const place of TURRET_MOUNTS) {
    const turret=installedTurrets.find(item=>turretPlace(item)===place);
    if(!turret&&place===BACK_TURRET)continue;
    if(!turret)continue;
    const tData=turret.system??turret;
    const manned=tData.manned===true;
    const platform=rocketPlatform(tData);
    const totalCap=Number(tData.capacity??0);
    const weaponCap=Math.max(0,totalCap-(manned?GUNNER_TURRET.gunnerSpaces:0));
    const tItems=list.filter(item=>{
      const d=item.system??item;
      return item.type==="weapon"&&d.location!=="cargo"&&!d.onSidecar&&!podded(item)&&d.mount===place;
    }).map(item=>itemSummary(item,{kind:"turret",allItems:list}));
    const usedTurret=tItems.reduce((sum,e)=>sum+e.spaces,0);
    const constraints=[];
    if(manned)constraints.push(`Gunner reserves ${GUNNER_TURRET.gunnerSpaces} turret spaces`);
    if(platform)constraints.push("Single-shot rockets only");
    if(isHelicopterBody(body))constraints.push("Underbody mount only");
    const refusals=[];
    if(platform&&tItems.some(e=>!platformRocket(list.find(i=>itemId(i)===e.id))))refusals.push("A rocket platform holds only rockets that are fired once.");
    const turretUsesBoxCap=hasBedBox&&(!isTruckCab(body)||place===BACK_TURRET);
    pools.push(makePool({
      poolId:place,
      label:place===BACK_TURRET?"Back turret":"Turret",
      kind:"turret",
      mount:place,
      limit:weaponCap,
      used:usedTurret,
      applicable:weaponCap>0,
      rocketOnly:platform,
      sharedCap:turretUsesBoxCap?{label:"armored box",used:bedBoxUsed,limit:bedBoxLimit}:null,
      contributingItems:tItems,
      nonSpaceConstraints:constraints,
      refusalReasons:refusals
    }));
  }

  // 4. Sidecar pool(s) & 6-facing sub-board.
  let sidecarBoard=null,sidecarPool=null;
  if(design.sidecar&&Object.hasOwn(SIDECAR_FRAMES,design.sidecar)) {
    const spec=SIDECAR_FRAMES[design.sidecar];
    const rawSidecar=list.filter(item=>(item.system??item).onSidecar===true&&(item.system??item).location!=="cargo");
    if(spec.capacity) {
      const isScTurret=item=>item.type==="weapon"&&(item.system??item).mount==="turret";
      const turretItems=rawSidecar.filter(isScTurret).map(item=>itemSummary(item,{kind:"sidecarTurret",allItems:list}));
      const bodyItems=rawSidecar.filter(item=>!isScTurret(item)).map(item=>itemSummary(item,{kind:"sidecar",allItems:list}));
      const turretUsed=turretItems.reduce((sum,e)=>sum+e.spaces,0);
      const bodyUsed=stats.sidecar
        ?Math.max(0,(stats.sidecar.usedSpaces??0)-turretUsed)
        :rawSidecar.reduce((sum,item)=>sum+(isScTurret(item)?itemSpaceParts(item,{allItems:list}).magSpaces:destinationSpaceUsage(item,"sidecar",{allItems:list})),0);
      sidecarPool=makePool({
        poolId:"sidecar",
        label:"Sidecar body",
        kind:"sidecar",
        limit:1,
        used:bodyUsed,
        contributingItems:bodyItems,
        nonSpaceConstraints:["Turret sidecar has 1 body space and no passenger seat"]
      });
      pools.push(sidecarPool);
      pools.push(makePool({
        poolId:"sidecarTurret",
        label:"Sidecar turret",
        kind:"sidecarTurret",
        mount:"turret",
        limit:spec.capacity,
        used:turretUsed,
        contributingItems:turretItems,
        nonSpaceConstraints:[spec.universal?"Universal elevation; outward half-circle arc":"Outward half-circle arc"]
      }));
    } else {
      const sidecarItems=rawSidecar.map(item=>itemSummary(item,{kind:"sidecar",allItems:list}));
      const scUsed=stats.sidecar?.usedSpaces??sidecarItems.reduce((sum,e)=>sum+e.spaces,0);
      sidecarPool=makePool({
        poolId:"sidecar",
        label:"Sidecar",
        kind:"sidecar",
        limit:spec.spaces,
        used:scUsed,
        contributingItems:sidecarItems
      });
      pools.push(sidecarPool);
    }
    const attached=system.sidecar?.attached!==false;
    sidecarBoard={
      frame:design.sidecar,
      side:design.sidecarSide||"right",
      attached,
      statusLabel:attached?"Attached":"Jettisoned",
      facings:armorBoard(BASE_FACINGS,system.sidecarArmor)
    };
  }

  // 5. External weapon pods (+ matched weight balance constraint).
  const pods=installedPods(list);
  const sidePods=pods.filter(p=>POD_SIDES.includes((p.system??p).mount));
  for(const side of POD_MOUNTS) {
    const pod=pods.find(p=>(p.system??p).mount===side);
    if(!pod)continue;
    const pData=pod.system??pod;
    const inside=podWeapons(list,side).map(item=>itemSummary(item,{kind:"pod",allItems:list}));
    const usedPod=inside.reduce((sum,e)=>sum+e.spaces,0);
    const constraints=[];
    if(POD_SIDES.includes(side))constraints.push("Matched pod size and weight balance across left and right sides");
    if(pData.rocketOnly)constraints.push("Single-shot rockets only");
    pools.push(makePool({
      poolId:`pod:${side}`,
      label:`Weapon pod (${side})`,
      kind:"pod",
      podSide:side,
      limit:Number(pData.capacity??0),
      used:usedPod,
      rocketOnly:Boolean(pData.rocketOnly),
      contributingItems:inside,
      nonSpaceConstraints:constraints
    }));
  }

  // 6. Helicopter weapon wings (independent left/right pools + matched pod weight balance).
  if(isHelicopterBody(body)&&Number(design.weaponWingSize??0)>0) {
    const wingCap=Math.min(Number(design.weaponWingSize),wingLimits[body]??0);
    for(const side of ["left","right"]) {
      const wingItems=list.filter(item=>{
        const d=item.system??item;
        return d.location!=="cargo"&&d.wingSide===side&&d.kind!==POD_KIND&&!d.podSide;
      }).map(item=>itemSummary(item,{kind:"wing",allItems:list}));
      const wingUsed=wingItems.reduce((sum,e)=>sum+e.spaces,0);
      pools.push(makePool({
        poolId:`wing:${side}`,
        label:`Weapon wing (${side})`,
        kind:"wing",
        wingSide:side,
        limit:wingCap,
        used:wingUsed,
        contributingItems:wingItems,
        nonSpaceConstraints:["Balance loaded pods at equal weight under both wings"]
      }));
    }
  }

  // 7. Armored weapon box secondary 6-facing sub-board (open-bed truck / flatbed trailer).
  const bedBoxBoard=hasBedBox?{
    weaponLimit:bedBoxLimit,
    weaponUsed:bedBoxUsed,
    facings:armorBoard(BASE_FACINGS,system.bedBoxArmor)
  }:null;

  // 8. 0-space rails (01-99 padded, 100+ unpadded). Missing spaces treated as 0.
  const zeroSpaceRail=list.filter(item=>{
    const d=item.system??item;
    if(d.location==="cargo")return false;
    const sp=Number.isFinite(Number(d.spaces))?Number(d.spaces):0;
    return sp===0;
  }).map((item,index)=>({
    id:itemId(item),
    badge:formatRailBadge(index),
    name:String(item.name??""),
    kind:String((item.system??item).kind??""),
    hostAttachments:hostAttachmentsFor(item)
  }));

  // 9. Interior order & front-to-back interiorGroups() crates (45 of 67 bodies).
  const offersInteriorOrder=interiorOrderOffered(design);
  const order=interiorOrder(design);
  const plantGroup=list.filter(item=>(item.system??item).kind==="plant"&&(item.system??item).location!=="cargo").map(item=>itemSummary(item,{kind:"interior",allItems:list}));
  const rearPlantGroup=list.filter(item=>(item.system??item).kind==="reservePlant"&&(item.system??item).location===CARGO_PLANT).map(item=>itemSummary(item,{kind:"cargo",allItems:list}));
  const cargoCrateItems=list.filter(item=>(item.system??item).location==="cargo").map(item=>itemSummary(item,{kind:"cargo",allItems:list}));
  const crewGroup=Array.isArray(system.crew)?system.crew.map((member,i)=>({id:member.actorId??`crew-${i}`,role:member.role??"crew"})):[];
  const groups={
    powerPlant:plantGroup.length?plantGroup:[{id:"powerPlant",name:"Power plant"}],
    crew:crewGroup.length?crewGroup:[{id:"crew",name:"Crew compartment"}],
    cargo:cargoCrateItems.length?cargoCrateItems:[{id:"cargo",name:"Cargo bay"}],
    rearPlant:rearPlantGroup
  };
  const crateEntries=interiorGroups(design,{
    powerPlant:[{location:"powerPlant",label:"Power plant",items:groups.powerPlant,lockedLast:false}],
    crew:[{location:"crew",label:"Crew",items:groups.crew,lockedLast:false}],
    cargo:[{location:"cargo",label:"Cargo",items:groups.cargo,lockedLast:false}],
    rearPlant:rearPlantGroup.length?[{location:"rearPlant",label:"Rear power plant",items:rearPlantGroup,lockedLast:true}]:[]
  }).flat();

  // 10. Wheel layout (exact 10 wheels on every bus & truck; 2+4+4).
  const wheelCount=isBusBody(body)||isTruckCab(body)||isTractorBody(body)
    ?OVERSIZED_WHEELS
    :(stats.wheels??wheelPositions(design,design.wheels).length);
  const wheels=wheelPositions(design,wheelCount);

  // 11. Optional drag/hover drop compatibility preview.
  const previewCandidate=activeDrag?.preset??hoveredPreset??null;
  const finalPools=previewCandidate
    ?pools.map(pool=>({...pool,dropCompatibility:evaluateDrop(pool,previewCandidate,mode,{body,design,interiorPool,cargoPool,sidecarPool,constructionUnavailable})}))
    :pools;

  return {
    body,
    family,
    mode,
    longBody:isLongBody(body)||isOversizedHover(body),
    truck:isTruckBody(body),
    truckBed:isTruckCab(body)?(design.bed??""):"",
    tallBed:isTruckCab(body)&&tallBed(design.bed),
    tipperWeaponCap:isTruckCab(body)&&design.bed==="tipper"?TIPPER_WEAPON_SPACES:null,
    centerlineExposed:family==="cycle",
    wheelCount,
    wheels,
    dualTurret:isBusBody(body)||isTruckCab(body)||isOversizedHover(body),
    higherTurret:higherTurret(design),
    hoverSkirts:isHoverBody(body)?hoverSkirtPositions(body):[],
    helicopterTurretCap:isHelicopterBody(body)?(HELICOPTER_TURRET_CAPACITY[body]??0):0,
    facings:armorBoard(activeFacings,system.armor,body),
    sidecarBoard,
    bedBoxBoard,
    pools:finalPools,
    zeroSpaceRail,
    interiorOrderOffered:offersInteriorOrder,
    interiorOrder:order,
    interiorCrates:crateEntries,
    sidePodCount:sidePods.length,
    totals:{
      unavailable:constructionUnavailable,
      weight:constructionUnavailable?null:(stats.weight??0),
      maxLoad:constructionUnavailable?null:(stats.maxLoad??0),
      cost:constructionUnavailable?null:(stats.cost??0),
      spaces:stats.spaces??limits.spaces,
      usedSpaces:interiorUsed,
      cargoSpaces:stats.cargoSpaces??limits.cargoSpaces,
      cargoUsed:constructionUnavailable?null:(stats.cargoUsed??0),
      valid:Boolean(stats.valid)&&!constructionUnavailable,
      errors:Array.isArray(stats.errors)?[...stats.errors]:[]
    }
  };
}
