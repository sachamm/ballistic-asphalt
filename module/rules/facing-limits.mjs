// SPDX-License-Identifier: GPL-3.0-only
// Authoritative per-facing weapon space limits for every vehicle body family.
// Matches construction.mjs verbatim without depending on Foundry globals.
import {BODIES,designBody} from "./construction.mjs";
import {choice} from "./validation.mjs";
import {BASE_FACINGS,bodyFacings,isBedFacing,tallBed} from "./armor-locations.mjs";
import {shapedSpaces} from "./body-options.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {DRAGSTER_FRONT_WEAPON_SPACES,isDragster} from "./drag-racing.mjs";
import {isTruckCab,OPEN_BED_BOX_SPACES,TIPPER_WEAPON_SPACES,TRUCK_BEDS} from "./oversized.mjs";
import {dumperWeaponLimit,FLATBED_BOX_SPACES,isCarTrailer,isFlatbedTrailer,trailerConversionStats} from "./car-trailers.mjs";
import {isSemiFlatbed,isSemiTrailer,SEMI_DUMPER_WEAPON_SPACES,SEMI_FLATBED_BOX_SPACES} from "./big-rigs.mjs";
import {BOAT_HULLS,isBoatHull,isWatercraftFrame,TWIN_HULL_SPEC} from "./boats.mjs";
import {HOVER_BODIES,isHoverBody} from "./hovercraft.mjs";
import {HELICOPTER_BODIES,isHelicopterBody} from "./helicopters.mjs";

const entry=(facing,{limit,applicable=true,exempt=false,reason=""})=>Object.freeze({facing,limit,applicable,exempt,reason});

export function facingLimits(design={}) {
  const body=design?.body??"midsize";
  choice(body,Object.keys(BODIES),"body");
  const {streamlined=false,sloped=false,reversed=false,cabExtension=0,bed="",bedBox=false,trailerConversion="",twinHull=false,boatTop="none",boatDeck=false,mountedSpaces={}}=design??{};
  const facings={};

  if(isWatercraftFrame(body)) {
    const spaces=shapedSpaces(BODIES[body][3],{streamlined,sloped});
    for(const face of bodyFacings(body)) {
      const ok=face==="front"||face==="rear";
      facings[face]=entry(face,ok?{limit:null,applicable:true,exempt:true}:{limit:0,applicable:false,reason:"Personal watercraft weapons mount only on front or rear."});
    }
    return {body,spaces,cargoSpaces:0,exempt:true,facings};
  }

  if(isBoatHull(body)) {
    const [,,,baseSpaces,baseCargo]=BOAT_HULLS[body];
    const twinCut=twinHull?Math.ceil(baseSpaces*TWIN_HULL_SPEC.spaceReduction):0;
    const spaces=shapedSpaces(Math.max(0,baseSpaces-twinCut),{streamlined,sloped});
    const cargoSpaces=shapedSpaces(baseCargo,{streamlined,sloped});
    const cap=Math.floor(spaces/3);
    const hasTop=boatTop==="half"||boatTop==="full";
    const hasDeck=Boolean(boatDeck)||body==="cruiser"||body==="yacht";
    for(const face of bodyFacings(body)) {
      if((face==="top"||face==="topBack")&&!hasTop)facings[face]=entry(face,{limit:0,applicable:false,reason:"Mounting on top requires a half or full boat roof."});
      else if((face==="deck"||face==="deckBack")&&!hasDeck)facings[face]=entry(face,{limit:0,applicable:false,reason:"This boat has no deck."});
      else facings[face]=entry(face,{limit:cap});
    }
    return {body,spaces,cargoSpaces,exempt:false,facings};
  }

  if(isHoverBody(body)) {
    const [,,,baseSpaces,baseCargo]=HOVER_BODIES[body];
    const spaces=shapedSpaces(baseSpaces,{streamlined,sloped});
    const cargoSpaces=shapedSpaces(baseCargo,{streamlined,sloped});
    const cap=spaces/3;
    for(const face of bodyFacings(body))facings[face]=entry(face,{limit:cap});
    return {body,spaces,cargoSpaces,exempt:false,facings};
  }

  if(isHelicopterBody(body)) {
    const [,,spaces,cargoSpaces]=HELICOPTER_BODIES[body];
    const cap=spaces/3;
    for(const face of BASE_FACINGS) {
      if(face==="top")facings[face]=entry(face,{limit:0,applicable:false,reason:"Helicopters cannot mount weapons or turrets on top due to the main rotor; turrets mount on the underbody."});
      else facings[face]=entry(face,{limit:cap});
    }
    return {body,spaces,cargoSpaces,exempt:false,facings};
  }

  const cycle=vehicleFamily(body)==="cycle";
  const trike=vehicleFamily(body)==="trike";
  const truck=isTruckCab(body);
  const smallTrailer=isCarTrailer(body);
  const semiTrailer=isSemiTrailer(body);
  const trailerConv=smallTrailer?trailerConversionStats(body,trailerConversion):null;
  const [,,,rawSpaces,bodyCargo]=designBody({body,cabExtension});
  const bodySpaces=trailerConv?trailerConv.spaces:rawSpaces;
  const spaces=shapedSpaces(bodySpaces,{streamlined,sloped});
  const usableSpaces=spaces-(reversed&&trike?1:0);
  const cargoSpaces=truck?(TRUCK_BEDS[bed]?.[2]??0):shapedSpaces(bodyCargo,{streamlined,sloped});

  if(cycle) {
    for(const face of BASE_FACINGS) {
      const ok=face==="front"||face==="rear";
      facings[face]=entry(face,ok?{limit:null,applicable:true,exempt:true}:{limit:0,applicable:false,reason:"Cycles use front and rear armor and weapon mounts only."});
    }
    return {body,spaces:usableSpaces,cargoSpaces,exempt:true,facings};
  }

  const baseLimit=face=>Math.max(Math.floor(usableSpaces/3),Math.min(Math.floor(spaces/3),mountedSpaces?.[face]??0));

  for(const face of bodyFacings(body)) {
    if(truck) {
      if(face==="bedFront"){facings[face]=entry(face,{limit:0,applicable:false,reason:"A bed mounts no weapon on its front."});continue;}
      if(face==="cabBack"&&tallBed(bed)){facings[face]=entry(face,{limit:0,applicable:false,reason:"A weapon cannot fire from the back of a cab that has a bed standing behind it."});continue;}
      if(isBedFacing(face)) {
        if(!bed||!cargoSpaces){facings[face]=entry(face,{limit:0,applicable:false,reason:"A weapon on the bed needs a load bed."});continue;}
        if(bed==="open"&&!bedBox){facings[face]=entry(face,{limit:0,applicable:false,reason:"Weapons on an open bed require an armored box."});continue;}
        if(bed==="tipper"&&face==="topBack"){facings[face]=entry(face,{limit:0,applicable:false,reason:"A tipping bed has no top to mount a weapon on."});continue;}
        const bedThird=Math.floor(cargoSpaces/3);
        const cap=bed==="open"?Math.min(bedThird,OPEN_BED_BOX_SPACES):bed==="tipper"?Math.min(bedThird,TIPPER_WEAPON_SPACES):bedThird;
        facings[face]=entry(face,{limit:cap});
        continue;
      }
      facings[face]=entry(face,{limit:baseLimit(face)});
      continue;
    }

    if(semiTrailer) {
      if(face==="front"){facings[face]=entry(face,{limit:0,applicable:false,reason:"A 40-foot trailer cannot mount fixed front-firing weapons (use turrets instead)."});continue;}
      if(isSemiFlatbed(body)) {
        if(!bedBox){facings[face]=entry(face,{limit:0,applicable:false,reason:"Weapons on a flatbed trailer require a rear armored box."});continue;}
        facings[face]=entry(face,{limit:Math.min(baseLimit(face),SEMI_FLATBED_BOX_SPACES)});
        continue;
      }
      if(body==="semiDumper"&&(face==="top"||face==="topBack")){facings[face]=entry(face,{limit:0,applicable:false,reason:"A dumper trailer has no top to mount a weapon on."});continue;}
      const cap=body==="semiDumper"?Math.min(baseLimit(face),SEMI_DUMPER_WEAPON_SPACES):baseLimit(face);
      facings[face]=entry(face,{limit:cap});
      continue;
    }

    if(smallTrailer) {
      if(isFlatbedTrailer(body)) {
        if(!bedBox){facings[face]=entry(face,{limit:0,applicable:false,reason:"Weapons on a flatbed trailer require an armored box."});continue;}
        facings[face]=entry(face,{limit:Math.min(baseLimit(face),FLATBED_BOX_SPACES)});
        continue;
      }
      if(trailerConversion==="dumper"&&(face==="top"||face==="topBack")){facings[face]=entry(face,{limit:0,applicable:false,reason:"A dumper trailer has no top to mount a weapon on."});continue;}
      const cap=trailerConversion==="dumper"?Math.min(baseLimit(face),dumperWeaponLimit(spaces)):baseLimit(face);
      facings[face]=entry(face,{limit:cap});
      continue;
    }

    let cap=baseLimit(face);
    if(isDragster(body)&&face==="front")cap=Math.min(cap,DRAGSTER_FRONT_WEAPON_SPACES);
    facings[face]=entry(face,{limit:cap});
  }

  return {body,spaces:usableSpaces,cargoSpaces,exempt:false,facings};
}
