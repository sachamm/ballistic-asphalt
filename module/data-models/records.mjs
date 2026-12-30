// SPDX-License-Identifier: GPL-3.0-only
import {PORT_CLASSES} from "../rules/weapon-declaration.mjs";
import {legacyRules} from "../rules/profiles.mjs";
import {RawRulesField} from "./rules-field.mjs";
import {RawLedgerField} from "./ledger-field.mjs";
import {FUNDS_LEDGER_VERSION,migrateFundsRecord} from "../rules/funds-ledger.mjs";
import {checkVehicleSave,clearCreatedService} from "../services/record-locks.mjs";
import {checkActorPointerSave,sanitizeCreatedPointer} from "../services/driver-pointers.mjs";
import {checkSeatSave,sanitizeCreatedSeats} from "../services/seat-guard.mjs";
import {INTERIOR_ORDERS} from "../rules/interior-layout.mjs";
import {ARMOR_RECORD_FACINGS} from "../rules/armor-locations.mjs";
import {ARMOR_TYPES} from "../rules/armor-types.mjs";
import {PORT_PATCH_STATES} from "../rules/port-patch.mjs";
const { NumberField, StringField, SchemaField, ArrayField, BooleanField, ObjectField, AnyField } = foundry.data.fields;

const number = (options = {}) => new NumberField({
  required: true, nullable: false, initial: 0, ...options
});
const count = () => number({ integer: true, min: 0 });
const text = () => new StringField({ required: true, nullable: false, initial: "", blank: true });
const resource = (initial = 0) => new SchemaField({ value: number({min: 0,integer: true,initial}), max: number({min: 0,integer: true,initial}) });
const flag = () => new BooleanField({initial: false});
const state = () => new ObjectField({initial: () => ({})});
// Only absence receives legacy defaults. Preserve present malformed/future JSON
// for export and reject it in rules admission rather than cleaning it to legacy.
const rules = () => new RawRulesField({required:true,nullable:true,initial:legacyRules});
// Keyed funds ledger (issue #141): an opening base plus one entry per
// transaction id. The balance is derived by fundsBalance and never stored.
const fundsFields = () => ({
  fundsBase:number({min:0}),
  ledger:new RawLedgerField({required:true,nullable:true,initial:() => ({})}),
  ledgerVersion:number({integer:true,min:0,initial:FUNDS_LEDGER_VERSION})
});
// Moves a stored legacy `funds` total into the opening base. Foundry also runs
// migrateData on partial update diffs; those carry no complete funds record, so
// only full sources are migrated. migrateFundsRecord is version-gated.
const migrateFunds = (source,key,options) => {
  if(!options?.partial&&source&&typeof source==="object")migrateFundsRecord(source[key]);
  return source;
};

export class VehicleData extends foundry.abstract.TypeDataModel {
  static migrateData(source,options) {return super.migrateData(migrateFunds(source,"service",options),options);}
  // Service money and stock on new copies and imports (module/services/record-locks.mjs). These run with or without
  // noHook; the preUpdateActor hook applies the same locks to ordinary saves, so here they only cover noHook saves.
  async _preCreate(data,options,user) {
    if((await super._preCreate?.(data,options,user))===false)return false;
    clearCreatedService(this.parent,user);
    sanitizeCreatedPointer(this.parent,user);
    sanitizeCreatedSeats(this.parent,user);
  }
  async _preUpdate(changes,options,user) {
    if((await super._preUpdate?.(changes,options,user))===false)return false;
    if(checkActorPointerSave(this.parent,changes,options,user)===false)return false;
    if(checkSeatSave(this.parent,changes,options,user)===false)return false;
    return checkVehicleSave(this.parent,changes,options,user);
  }
  static defineSchema() {
    return {
      rules:rules(),
      ownerDriverId: text(),
      speed: number(),
      handling: number({ integer: true }),
      handlingClass: number({integer: true}),
      equipmentHandling:number({integer:true}),
      activeSuspension:flag(),
      reflex: number({integer: true}),
      acceleration: number({min: 0}),
      topSpeed: number({min: 0}),
      power: resource(),
      // Half a power unit already taken from the store and not yet used (module/rules/shot-draw.mjs).
      powerCredit: number({min: 0, max: 0.5, step: 0.5, initial: 0}),
      burning: flag(),
      destroyed: flag(),
      // Destroyed by an exploding fire: a burned-out wreck has no salvage value (Classic p. 52, module/rules/burned-wreck.mjs).
      burnedOut: flag(),
      initialized: flag(),
      // The vehicle keeps its breach and spent person-minutes across encounters and refits.
      sealBreached: flag(), reserveAirUsed: count(),
      originalConstruction:new SchemaField({ruleset:text(),camperShell:flag(),chassis:text(),suspension:text(),origin:text(),sidecarRecorded:flag(),sidecar:text(),sidecarSuspension:text(),sidecarSideRecorded:flag(),sidecarSide:text(),bodyRecorded:flag(),body:text(),wheels:count(),reversed:flag(),shapeRecorded:flag(),streamlined:flag(),sloped:flag(),boostersRecorded:flag(),platinumCatalysts:flag(),superconductors:flag(),cellsRecorded:flag(),extraCells:flag(),highOutputRecorded:flag(),highOutputCells:flag(),frameRecorded:flag(),cabExtension:count(),lightFrame:flag(),windShell:flag(),windShellArmor:count(),driverSideRecorded:flag(),driverSide:text(),truckRecorded:flag(),bed:text(),cabDoors:flag(),bedBox:flag(),rigRecorded:flag(),trailerFrontWheels:count(),kingpin:text(),fifthWheelGuard:count(),sleeperAreas:count(),wheelRamps:flag(),assaultRamp:flag(),emergencyPlate:flag(),windjammer:flag(),windjammerArmor:count(),windjammerRetract:flag(),boatRecorded:flag(),boatTop:text(),boatDeck:flag(),jetDrive:flag(),hydrofoils:flag(),metalHydrofoils:flag(),twinHull:flag(),externalKeel:flag(),weaponWingSize:count(),wingArmor:count(),weightedKeel:flag(),hoverRecorded:flag(),thrustFans:count(),turbofans:flag(),skirtType:text(),skirts:state(),skirtFireproof:flag(),verticalStabilizer:flag(),heliRecorded:flag(),stowaway:flag(),cacr:flag(),extraMainBlades:count(),extraTailBlades:count(),improvedTail:flag(),maneuverFoils:count(),pontoons:flag(),retractableLandingGear:flag(),grasshopper:flag()}),
      // The power unit type the vehicle was built or last refitted with (installedPlantType).
      installedPlant:text(),
      // The plastic armor types (body, sidecar) and metal finishes (bodyMetal, sidecarMetal) the vehicle was built or
      // refitted with (builtArmorTypes).
      armorTypes:new SchemaField({body:text(),sidecar:text(),bodyMetal:text(),sidecarMetal:text()}),
      // The armor points built and paid for, per section, facing and layer (builtArmor); unrecorded until the first build.
      installedArmor:state(),
      // The tire type and options the vehicle was built or last refitted with (builtTires); an empty tire means unrecorded.
      installedTires:new SchemaField({rearTires:state(),wheelTires:new ArrayField(new ObjectField()),tire:text(),steelbelt:flag(),radial:flag(),offroad:flag(),tireFireproof:flag(),slick:flag(),snowTire:flag()}),
      // The original design's power unit type, for the p. 52 retrofit charge after a type change.
      originalPlant:text(),
      originalWeapons:new SchemaField({recorded:flag(),origin:text(),sidecarKeys:flag(),slots:new ArrayField(new SchemaField({key:text(),count:count()}))}),
      originalAccessories:new SchemaField({recorded:flag(),origin:text(),sidecarKeys:flag(),slots:new ArrayField(new SchemaField({key:text(),count:count()}))}),
      originalGear:state(),
      originalMagazines:new SchemaField({recorded:flag(),origin:text(),slots:new ArrayField(new SchemaField({key:text(),count:count()}))}),
      // armorPlan stores the vehicle body key for pricing in body, and the original material in armorType.
      originalArmor:new SchemaField({recorded:flag(),origin:text(),body:text(),armorType:text(),metalFinish:text(),facings:new SchemaField(Object.fromEntries(ARMOR_RECORD_FACINGS.map(side=>[side,new SchemaField({plastic:count(),metal:count()})])))}),
      originalSidecarArmor:new SchemaField({recorded:flag(),origin:text(),frame:text(),armorType:text(),metalFinish:text(),facings:new SchemaField(Object.fromEntries(["front","rear","left","right","top","underbody"].map(side=>[side,new SchemaField({plastic:count(),metal:count()})])))}),
      originalBedBoxArmor:new SchemaField({recorded:flag(),origin:text(),body:text(),armorType:text(),metalFinish:text(),facings:new SchemaField(Object.fromEntries(["front","rear","left","right","top","underbody"].map(side=>[side,new SchemaField({plastic:count(),metal:count()})])))}),
      // Preserve unsupported JSON values for export and fail-closed admission.
      // ObjectField casts malformed nonobjects to {}, which would imply legacy.
      tripMass:new AnyField({required:true,nullable:true,initial:()=>({})}),
      service: new SchemaField({...fundsFields(),minutes:count(),log:new ArrayField(new ObjectField()),salvaged:new ArrayField(new ObjectField()),replacements:new ArrayField(new ObjectField()),armorStock:new ArrayField(new ObjectField()),pitCrew:new ArrayField(new ObjectField())}),
      turnState: state(), amphibious: state(), rocketFrameBent:flag(),
      // Towing link state (attached trailer UUID, hitch DP/armor, jackknife count, loose trailer state; Compendium pp. 16-18, 58-59).
      tow: state(),
      sidecar: state(),
      doors:state(),
      guidance:new SchemaField({senderId:text(),operatorId:text()}),
      guidanceMeter:new SchemaField({phase:text(),remainder:count()}),
      autopilot:new SchemaField({engaged:flag(),route:text(),cruise:number({min:0}),passing:number({min:0}),turning:number({min:0})}),
      ignition:new SchemaField({running:new BooleanField({initial:true}),operation:state()}),
      conditions:new SchemaField({surface:new StringField({initial:"paved"}),weather:new StringField({initial:"dry"}),bank:new StringField({initial:"flat"})}),
      // Whether the counter's wheels ended its last move on different surfaces (#245).
      straddling:flag(),
      design: new SchemaField({
        body: new StringField({initial: "midsize"}),
        chassis: new StringField({initial: "standard"}),
        suspension: new StringField({initial: "heavy"}),
        plant: new StringField({initial: "car3"}),
        tire: new StringField({initial: "resistant"}),
        rearTires:new SchemaField({tire:text(),steelbelt:flag(),radial:flag(),offroad:flag(),tireFireproof:flag(),slick:flag(),snowTire:flag()}),
        wheelTires:new ArrayField(new ObjectField()),
        // A combustion engine's modifications (Compendium 1990 pp. 52-53); empty for an electric plant.
        engineMods: new ArrayField(new StringField()),
        armorType: new StringField({initial: "plastic"}),
        metalFinish: new StringField({initial: "plain", choices: ["plain", "reflective"]}),
        wheels: number({integer: true,min: 0,max: 12,initial: 4}),
        // The side the driver sits on (Classic p. 51); no rule reads it. Blank is left-seated, or a cycle, which has none.
        driverSide: new StringField({initial: "", blank: true, choices: ["", "left", "right"]}),
        budget: number({min: 0}),
        steelbelt: flag(), radial: flag(), offroad: flag(), tireFireproof: flag(), slick: flag(), snowTire: flag(), reversed: flag(), streamlined: flag(), sloped: flag(), cabExtension:count(),lightFrame:flag(), windShell: flag(), windShellArmor: count(), windShellState: state(), platinumCatalysts: flag(), superconductors: flag(), extraCells: flag(), highOutputCells: flag(),
        // The front-to-back order of power plant, crew and cargo (Classic p. 29). Blank is the order used before it could be chosen.
        interiorOrder: new StringField({initial: "", blank: true, choices: ["", ...INTERIOR_ORDERS]}),
        // Which of a bus's two turrets is set higher (Compendium 1990 p. 64): the front one unless the builder says the back.
        higherTurret: new StringField({initial: "turret", choices: ["turret", "turretBack"]}),
        // Luxury bus passenger seats (Truck Stop 1983 sec. 3: 3 spaces, 200 lb, $500 each).
        luxuryPassengers: count(),
        // Rail dragster engine placement (Compendium 1990 p. 75): rear (default) or front, setting turret arc block and plant location.
        enginePosition: new StringField({initial: "rear", choices: ["rear", "front"]}),
        // The load bed behind a ten-wheel truck's cab (Compendium 1990 p. 61); blank for no bed and on every other body.
        bed: new StringField({initial: "", blank: true}),
        // Doors in the back of a truck's cab, into its bed (p. 61).
        cabDoors: flag(),
        // Small armored weapon box on the back of an open bed (p. 62) or flatbed trailer (p. 58).
        bedBox: flag(),
        // Car trailer van conversion (Compendium 1990 p. 58): blank, reefer, tanker or dumper.
        trailerConversion: new StringField({initial: "", blank: true, choices: ["", "reefer", "tanker", "dumper"]}),
        // Trailer hitch mounted on a towing vehicle (Compendium 1990 p. 59).
        hitch: new StringField({initial: "", blank: true, choices: ["", "light", "standard", "heavy", "extraHeavy"]}),
        hitchRelease: new StringField({initial: "", blank: true, choices: ["", "explosive", "quickRelease"]}),
        hitchArmor: count(),
        // Tractor and 40-foot trailer options (Compendium 1990 pp. 62-64); unused on other bodies.
        trailerFrontWheels: number({integer: true, min: 0, max: 4, initial: 0, choices: [0, 2, 4]}),
        kingpin: new StringField({initial: "standard", choices: ["standard", "explosive", "quickRelease"]}),
        fifthWheelGuard: count(),
        sleeperAreas: count(),
        wheelRamps: flag(),
        assaultRamp: flag(),
        emergencyPlate: flag(),
        windjammer: flag(),
        windjammerArmor: number({integer: true, min: 0, max: 10, initial: 0}),
        windjammerRetract: flag(),
        windjammerState: state(),
        // Boat & personal watercraft hull options (Compendium 1990 pp. 65-68); unused on land bodies.
        boatTop: new StringField({initial: "none", choices: ["none", "half", "full"]}),
        boatDeck: flag(),
        propellers: number({integer: true, min: 0, max: 2, initial: 0}),
        jetDrive: flag(),
        hydrofoils: flag(),
        metalHydrofoils: flag(),
        twinHull: flag(),
        externalKeel: flag(), weaponWingSize: count(), wingArmor: count(),
        weightedKeel: flag(),
        oars: count(),
        // Hovercraft hull options (Compendium 1990 pp. 69-71); unused on land and water bodies.
        thrustFans: number({integer: true, min: 2, max: 4, initial: 3}),
        turbofans: flag(),
        skirtType: new StringField({initial: "standard", choices: ["standard", "heavy", "extraHeavy"]}),
        skirts: state(),
        skirtFireproof: flag(),
        skirtGuards: new ArrayField(new ObjectField()),
        fanArmor: new ArrayField(count()),
        fanArmorType: new StringField({initial: "plastic", choices: [...ARMOR_TYPES]}),
        verticalStabilizer: flag(),
        // Helicopter and grasshopper options (Compendium 1990 pp. 72-74); unused on other bodies.
        stowaway: flag(),
        cacr: flag(),
        extraMainBlades: number({integer: true, min: 0, max: 3, initial: 0}),
        extraTailBlades: number({integer: true, min: 0, max: 3, initial: 0}),
        improvedTail: flag(),
        maneuverFoils: count(),
        pontoons: flag(),
        retractableLandingGear: flag(),
        mainRotorArmor: number({integer: true, min: 0, max: 10, initial: 0}),
        tailRotorArmor: number({integer: true, min: 0, max: 10, initial: 0}),
        grasshopper: flag(),
        sidecar: new StringField({initial: "", blank: true}),
        sidecarSide: new StringField({initial: "right", choices: ["left", "right"]}),
        sidecarSuspension: new StringField({initial: "light", choices: ["light", "improved", "heavy", "offroad"]}),
        sidecarArmorType: new StringField({initial: "plastic"}),
        sidecarMetalFinish: new StringField({initial: "plain", choices: ["plain", "reflective"]})
      }),
      crew: new ArrayField(new SchemaField({actorId: text(),role: new StringField({initial: "driver"})})),
      tires: new ArrayField(new SchemaField({label: text(),corner: text(),value: count(),max: count(),missing:flag(),wheelLost:flag(),burning:flag()})),
      // A long vehicle is armored in ten places (module/rules/armor-locations.mjs; issue #28). The four back halves are
      // extra fields that stay at zero on every other vehicle; nothing is migrated. A ten-wheel truck has two more,
      // the back of its cab and the front of its bed, added the same way.
      armor: new SchemaField(Object.fromEntries(
        ARMOR_RECORD_FACINGS.map(side => [side, new SchemaField({value: count(),max: count(),metal: count(),metalMax: count()})])
      )),
      sidecarArmor: new SchemaField(Object.fromEntries(
        ["front", "rear", "left", "right", "top", "underbody"].map(side => [side, new SchemaField({value: count(),max: count(),metal: count(),metalMax: count()})])
      )),
      bedBoxArmor: new SchemaField(Object.fromEntries(
        ["front", "rear", "left", "right", "top", "underbody"].map(side => [side, new SchemaField({value: count(),max: count(),metal: count(),metalMax: count()})])
      )),
      notes: text()
    };
  }
}

export class DriverData extends foundry.abstract.TypeDataModel {
  static migrateData(source,options) {return super.migrateData(migrateFunds(source,"campaign",options),options);}
  async _preCreate(data,options,user) {
    if((await super._preCreate?.(data,options,user))===false)return false;
    sanitizeCreatedPointer(this.parent,user);
  }
  async _preUpdate(changes,options,user) {
    if((await super._preUpdate?.(changes,options,user))===false)return false;
    return checkActorPointerSave(this.parent,changes,options,user);
  }
  static defineSchema() {
    return {
      rules:rules(),
      employerId: text(),
      driving: number({ integer: true }),
      gunnery: number({ integer: true }),
      health: new SchemaField({value:number({integer:true,initial:3}),max:number({min:0,integer:true,initial:3})}),
      medical:state(),
      onFoot:new BooleanField({initial:true}),
      pedestrian:state(),
      boarding:state(),
      personalOperation:state(),
      carriedObstacle:state(),
      personalEffects:new SchemaField(Object.fromEntries(["unconscious","stunned","blind","gasSevere","gasMild"].map(key=>[key,count()]))),personalEffectLog:new ArrayField(new ObjectField()),
      escapeFlight:state(),parachuteLandings:count(),
      needleDrug:state(),
      seatedVehicle:text(),sunroofSeat:state(),
      bodyArmor: resource(),
      bodyArmorType:new StringField({initial:"legacy",choices:["legacy","standard","improved","impact","blended","blendedImproved"]}),wornArmor:text(),
      wornFireSuit:text(),waterExposure:state(),
      clone:state(),
      encumbranceMode:new StringField({initial:"ge",choices:["ge","weight"]}),
      holsters:number({integer:true,min:0,max:6,initial:0}),
      slings:number({integer:true,min:0,max:2,initial:0}),
      lastFired: text(),
      computer: number({min: 0,max: 3,integer: true}),
      mechanic: number({min:-1,max:3,integer:true,initial:-1}),
      campaign:new SchemaField({general:count(),...fundsFields(),prestige:number({integer:true}),months:count(),skillPoints:new ArrayField(new SchemaField({key:text(),points:count()})),skills:new ArrayField(new SchemaField({key:text(),level:number({min:-1,integer:true})})),log:new ArrayField(new ObjectField())}),
      notes: text()
    };
  }
}

function equipmentFields() {
  return {
    rules:rules(),
    weight: number({ min: 0 }),
    cost: number({ min: 0 }),
    spaces: number({ min: 0 }),
    durability: resource(),
    mount: new StringField({initial: "front"}),
    wingSide: text(), naval: state(),
    location: new StringField({initial: "equipment"}),
    kind: new StringField({initial: "accessory"}),
    quantity: number({min: 1,integer: true,initial: 1}),
    storedIn:text(),storagePose:state(),attachedTo:text(),onSidecar:flag(),onRack:flag(),dropped:flag(),inCarrier:flag(),carrierArmor:state(),stationSetUp:state(),ammoStore:state(),panelDeploy:state(),plastiqueState:state(),personalMelee:flag(),paintProof:flag(),armorSpikes:flag(),vestArmored:flag(),personalVision:text(),painted:flag(),grenadeType:text(),grenadeFuse:new StringField({initial:"timer",choices:["timer","impact","radio"]}),grenadeDelay:number({min:0,max:5,integer:true,initial:1}),personal:flag(),ge:number({min:0}),fullLoad:flag(),personalProfile:text(),clipType:text(),power:resource(),charges:resource(),armorProtection:text(),thermalExposure:state(),divingSet:flag(),leaking:flag(),airPhases:number({min:0,max:144000}),airPhasesPerSecond:number({integer:true,choices:[0,5,10]}),wearMode:new StringField({initial:"carried",choices:["carried","worn","laidDown"]}),
    capacity: count(),
    // Laser guidance (module/rules/laser-guidance.mjs): a beam that does no damage, a laser tuned to guide, a rocket
    // built to be guided, and what the tuning or building added to the item's price.
    targetingLaser: flag(), guidanceLink: flag(), laserGuided: flag(), guidanceCost: number({min: 0,initial: 0}),
    // Radar-seeking rockets (module/rules/radar-seeking.mjs): fitted, switched on, and what they added to the price.
    radarSeeking: flag(), seekerArmed: flag(), seekerCost: number({min: 0,initial: 0}),
    // A guided missile (module/rules/guided-missiles.mjs): "radar" or "wire"; blank for every other weapon.
    missileGuidance: text(),
    // Automatic targeting (module/rules/automatic-targeting.mjs): the inches this weapon's sensor watches; -1 when it
    // is not connected.
    atadRange: number({min: -1,max: 10,initial: -1}),
    // Component armor fitted around this part (module/rules/component-armor.mjs): points installed and points left.
    componentArmor: resource(),
    // A fire-resistant jacket around this part (module/rules/fire-insulation.mjs).
    fireInsulated: flag(), fireproofCase: flag(),
    repairClass: new StringField({initial:"standard"}),
    juryRigged: flag(),
    notes: text()
  };
}

export class WeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      ...equipmentFields(), damage: new StringField({initial: "1d6"}), ammunition: resource(),
      vehicleEffect:new StringField({initial:"none",choices:["none","half","full"]}),doubleBarrel:flag(),
      personalBeam:flag(),powerPerShot:count(),personalPower:resource(),
      magazines:new ArrayField(new SchemaField({id:text(),ammunition:resource(),grenadeRounds:new ArrayField(new StringField({blank:false})),
        // Mixed loads (Compendium 1990 p. 84): the rounds from the top down, by catalogue key, and the feed's round selector.
        rounds:new ArrayField(new StringField({blank:false})),roundSelector:flag(),burstRanges:new ArrayField(number({min:1,max:10,initial:3}))})),
      rounds:new ArrayField(new StringField({blank:false})),roundSelector:flag(),
      selectedMagazine:text(),magazineSwitch:flag(),disposable:flag(),
      magazineOrder:new ArrayField(new StringField({blank:true})),
      grenadeRounds:new ArrayField(new StringField({blank:false})),
      toHit: number({min: 2,integer: true,initial: 7}),
      requiresPlant:flag(),commLaser:flag(),ammoEjector:flag(),ejectorTurn:text(),stabilized:flag(),sponson:flag(),protectedAmmo:flag(),ammoCost: number({min: 0}), ammoWeight: number({min: 0}),
      maxRange: number({min: 0,initial: 1000}),
      energyCost: count(), shotDraw: number({min: 0, step: 0.5}), fireModifier: number({min: 0, step: 0.5}), burnDuration: count(), fireproofLess: count(), metalLossFrom: number({min: 0, max: 6, integer: true}), rockets: count(),
      rocketMagazine: flag(), podSide: text(),
      timer: new SchemaField({device:text(),at:count(),remaining:count()}),
      automatic: flag(), pulse: flag(), twin: flag(), explosive: flag(), burst: flag(), antipersonnel: flag(), hollowPoint: flag(), foldingStock: flag(), stockFolded: flag(), laserScope: flag(), softOnly: flag(), tracer: flag(), training: flag(), areaEffect: new BooleanField({required: false, nullable: true, initial: null}), infrared: flag(), rocketPod: flag(), variablePod: flag(),
      heavyRotary: flag(), tankGun: flag(), autoGrenadeLauncher: flag(),
      automaticGroundRange:number({min:0}),
      silencer:flag(),
      rifleGrenadeAdapter:flag(),
      rifleGrenade:state(),
      needleDrug:new StringField({initial:"",blank:true,choices:["","soporific","neurotoxin"]}),
      stunGun:flag(),
      streamerPhase:number({integer:true,min:0,max:10}),
      mineTrigger:new StringField({initial:"contact",choices:["contact","remote","dual"]}),
      // A smoke dispenser loaded with tear gas (Classic p. 33), or a rocket that lays tear gas (smokeLine).
      gasLoad:flag(),
      // A rocket that lays this many smoke counters in a line and does no damage (module/rules/smoke-rockets.mjs).
      smokeLine:count(),
      burstCloud:new StringField({initial:"",blank:true,choices:["","smoke","chaff"]}),
      burstRanges:new ArrayField(number({min:1,max:10,initial:3})),
      // A cloud streamer's load, the field its line is made of: smoke, irritant, paint or a flame cloud (Compendium 1990, p. 79).
      // Blank for a rocket, whose line is smoke, or tear gas with gasLoad.
      lineKind:new StringField({initial:"",blank:true,choices:["","smoke","irritant","paint","flameCloud"]}),
      // A round that can be fired at a ground point to light an area at night (module/rules/flares.mjs).
      flare:flag(),
      // Explosive rounds (Compendium 1990 p. 80): a half-die burst around the point struck (module/rules/explosive-rounds.mjs).
      halfBurst:flag(),
      // A plant-shorting rocket (Compendium 1990 p. 77): damage to an electric plant empties it (module/rules/plant-short.mjs).
      plantShort:flag(),
      // An illumination launcher (Compendium 1990 p. 77): its shell lights the whole play area (module/rules/flares.mjs).
      areaLight:flag(),
      // What a mine, spike or burning-oil layer holds in place of its plain round (module/rules/hazards.mjs).
      fieldLoad:text(),
      // A mine layer whose mines carry proximity fuses (module/rules/proximity-fuses.mjs).
      proximityFuse:flag(),
      // Phases after laying before this layer's fused mines arm; 0 is the usual 2 (set by a mechanic between fights).
      fuseArming:count(),
      // A heavy-duty dispenser, whose counter is twice as long and wide (module/rules/equipment.mjs).
      heavyField:flag(), cloudBomb:flag(), groundField:text(), fieldGun:text(), thrownField:text(), foamSize:text(),
      // A one-shot discharger fixed to the outside of its facing (module/rules/dischargers.mjs).
      discharger:flag(),
      // A discharger that bursts where it sits: the grenade payload it bursts as (module/rules/dischargers.mjs).
      burstCharge:text(),
      // Trigger record for a deployed pedestrian discharger mount (Catalog from Hell p. 141).
      dischargerTrigger:state(),
      burstRadius:number({min:0}),
      tripodShield:resource(),
      tripodLinked:new ArrayField(new SchemaField({profile:text(),rounds:count(),lastFired:text(),lastTarget:text(),sustained:count()})),
      pintle: flag(), weaponCover: flag(), coverClosed: flag(), coverTurn: text(), portPatch: new StringField({required:true,nullable:false,initial:"",blank:true,choices:PORT_PATCH_STATES}), link: text(), lastFired: text(), lastTarget: text(), sustained: count()
    };
  }
}

export class ComponentData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    // grenadeRounds: the load order of a hand-held launcher's spare clip.
    return {...equipmentFields(),plantType:text(),feedsElectronics:flag(),cargoDoorMove:state(),sunroofMove:state(),topMove:state(),portClass:new StringField({initial:"",blank:true,choices:["",...PORT_CLASSES]}),ammunition:resource(),grenadeRounds:new ArrayField(new StringField({blank:false})),requiresPlant:flag(),manned:flag(),aimingPosition:text(),assignedCrew:text(),assignedWeapon:text(),sensor:text(),passcode:text(),scrambled:flag(),surgeHeld:number({min:0,max:999,initial:0}),packBurning:flag(),fireChecks:number({min:0,max:99,initial:0}),fireTurn:text(),aimingWeaponType:text(),aimingMount:text(),seatHarness:flag(),armorType:new StringField({initial:"plastic"}),aeroMetal:flag(),impactDamage:count(),guardCorner:text(),guardSlot:number({integer:true,min:0,max:1,initial:0}),guardArmor:resource(),guardMetal:resource(),guardRaised:new BooleanField({initial:true}),guardConfigured:flag(),guardFake:flag(),guardMembers:new ArrayField(new StringField({blank:false})),guardOperation:state(),popUp:flag(),universal:flag(),rocketPlatform:flag(),laserTurret:flag(),rocketOnly:flag(),ejector:flag(),retractableBlade:flag(),turretRaised:new BooleanField({initial:true}),turretOperation:state(),searchlightState:state(),linkMembers:new ArrayField(new StringField({blank:false})),linkAimedWeapon:text(),linkBroken:flag(),
      sharedMagazine:new SchemaField({max:count(),value:count(),lost:flag(),selected:flag(),pair:new ArrayField(text())}),
      rocketBurn:count(),rocketSpent:count(),rocketPhase:count(),rocketEncounter:text(),podSide:text(),
      antiTheftArmed:flag(),triggerArmed:flag(),watchTarget:text(),chuteState:text(),foilNumber:count(),foilArmor:resource(),
      ignitionReceiver:text(),
      bombSpent:flag(),
      escapeMode:new StringField({initial:"",blank:true,choices:["","glider","parachute","none"]}),
      ejectionState:state(),
      // The position each connected mechanism should take on a laser hit.
      webDeployments:new ArrayField(new SchemaField({itemId:new StringField({blank:false}),raised:flag()})),
      // A combustion engine's or fuel tank's own state (issue #28; module/rules/gasoline.mjs): engine {engine, hits},
      // tank {tank, gallons, fuel, breached, hits}. Empty on every other component.
      gas:state(),
      // A surge capacitor's {spent}, and on a power unit {damage, fitted}: the damage its capacitors did and how many
      // its damage points count (module/rules/capacitor.mjs). Empty on every other component.
      capacitor:state(),
      // A power unit's drowned state (Classic p. 24; module/rules/drowning.mjs).
      drowned:new SchemaField({wet:flag(),hours:count(),dryAt:new NumberField({required:true,nullable:true,initial:null}),stamp:text()})};
  }
}
