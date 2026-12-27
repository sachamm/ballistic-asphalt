// SPDX-License-Identifier: GPL-3.0-only
import {fixedCraftMount} from "../rules/craft-equipment.mjs";
import {hullControl} from "../services/amphibious.mjs";
import {sailingBody} from "../rules/amphibious.mjs";
import {reserveItem,workingReserves,reserveCharge,reserveOrder} from "../rules/laser-reserve.mjs";
import {aquaticPanel} from "../services/aquatic-gear.mjs";
import {clonePanel} from "../services/clones.mjs";
import {characterUsesWeightEncumbrance,characterWeightLoadout,weightSpeedPenaltyMph} from "../services/weight-encumbrance.mjs";
import {SUNDAY_DRIVERS_PUBLICATION} from "../rules/sunday-drivers-gm.mjs";
const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;
const LOCAL_INPUT_CODES={__proto__:null,move:"movement-input",speed:"speed-input",hazard:"hazard-input",throwGrenade:"grenade-input",throwOutGrenade:"grenade-input",pickUpGrenade:"grenade-input",firePersonalGrenadeLauncher:"grenade-input",setGrenadeTimer:"grenade-input",pedestrianPace:"driver-input",disembark:"driver-input",jumpFromVehicle:"driver-input",injurePerson:"injury-input"};
import {surgeHeld} from "../rules/surge-protector.mjs";
import {powerSupplyRefusal,rechargeCost,rechargeMinutes} from "../rules/power-supply.mjs";
import {TRUCK_STOP_SOURCE,luxurySeatSources,truckStopRechargeCost} from "../rules/truck-stop.mjs";
import {fuelSupplyView} from "../rules/fuel-supply.mjs";
import {DUELTRACK,engineCareView} from "../rules/engine-repair.mjs";
import {gasEngineOf,LASER_BATTERY} from "../rules/gasoline.mjs";
import {plantPrice} from "../rules/construction.mjs";
import {METAL_FINISHES} from "../rules/metal-finish.mjs";
import {showCollisionOverlay,clearCollisionOverlay} from "./collision-overlay.mjs";
import { requestAction, requestGmQueryReport, usesGmQuery, encounter, phaseKey, designFor, previewMove, clearPreview, movementPreviewFeedback, obstacleChoices, openCoverHere, pedestrianTerrainHere, liveGrenadeChoices, vehicleWaterNames, takeoffMarkerAngle, collisionPreview, fixedObstaclePreview, tokenPose } from "../services/gameplay.mjs";
import {obstacleCarryContext} from "./obstacle-availability.mjs";
import {stopDetails} from "../services/hit-store.mjs";
import {mayAddEquipment,mayRemoveEquipment} from "../services/wheelguards.mjs";
import {CALCULATED_VEHICLE_FIELDS,ITEM_STAT_FIELDS} from "../rules/record-locks.mjs";
// The records panel after the first build (issue #23; Sacha, 2026-12-24): fields calculated from the design are
// read-only for everyone; a built vehicle's armor and live state, and the stats of a part on it, are the GM's to correct.
const builtVehicle=document=>document?.type==="vehicle"&&Boolean(document.system?.initialized);
function recordFieldLocked(document,path,user) {
  if(document.documentName==="Actor"&&document.type==="vehicle"&&CALCULATED_VEHICLE_FIELDS.includes(path))return true;
  if(user?.isGM)return false;
  if(document.documentName==="Actor")return builtVehicle(document);
  return builtVehicle(document.parent)&&ITEM_STAT_FIELDS.some(field=>path===field||path.startsWith(`${field}.`));
}
const partStatsLocked=(document,user)=>document.documentName==="Item"&&!user?.isGM&&builtVehicle(document.parent);
import {carriedStatus,obstacleCorrections,locatedChoices,locatedCorrections,offEncounterScene,NO_OBSTACLE_IN_REACH} from "../services/obstacle-carrying.mjs";
import {movementPreviewText} from "./movement-preview.mjs";
import {movementAvailabilityContext} from "./movement-availability.mjs";
import {controllerId,substituteOf,takeControlView} from "../rules/substitute-driver.mjs";
import {driverSwitch,secondDriver,secondDriverId} from "../rules/second-driver.mjs";
import {bodyFreezerPanel} from "../services/body-freezer.mjs";
import {secondPlantPanel} from "../services/second-plant.mjs";
import {maneuverCommandContext} from "./maneuver-availability.mjs";
import {actionReportView,actionFeedbackText} from "./action-feedback.mjs";
import {ATTACK_NUMBERS,attackNumberGroup,attackNumberKeys,attackNumberError,grenadeActionLabels,PERSONAL_INJURY_DEFAULT,PERSONAL_INJURY_KINDS,personalInjuryKindView} from "./attack-inputs.mjs";
import {MOVEMENT_NUMBERS,movementNumberKeys,movementValueError,movementInputPayload,movementInputView} from "./movement-inputs.mjs";
import {assignRecordFocusIds,restoreRecordFocus} from "./record-focus.mjs";
import {itemActionLabels} from "./item-labels.mjs";
import {deploymentLinkContext} from "./deployment-links.mjs";
import {weaponAvailabilityContext} from "./weapon-availability.mjs";
import {personalWeaponAvailabilityContext,skillCheckAvailabilityContext} from "./personal-availability.mjs";
import {tripodRowContext,tripodPurchaseContext,tripodPurchase,tripodSelection} from "./tripod-controls.mjs";
import {pedestrianControlsContext,rubbleOnScene} from "./pedestrian-availability.mjs";
import {LIMPET_MINE_KIND,PLASTIQUE_KIND,DETONATOR_KIND,PLUNGER_KIND,CONTACT_WIRE_KIND,limpetProfile,limpetThrowable,plastiqueQuarters,plastiqueShaped,plastiqueBlastPoints,plastiqueBlastRadius} from "../rules/personal-explosives.mjs";
import {LIMPET_BEACON_KIND} from "../rules/limpet-beacon.mjs";
import {PEDESTRIAN_DISCHARGER_SOURCE,PEDESTRIAN_DISCHARGER_KIND,PEDESTRIAN_DISCHARGER_SETUP_OP,PEDESTRIAN_DISCHARGER_GE,eligiblePedestrianDischargers,pedestrianDischargerSpec} from "../rules/pedestrian-dischargers.mjs";
import {SWIM_FINS_KIND} from "../rules/swim-fins.mjs";
import {isAvCrossbow,isFireBomb,isPike} from "../rules/dueltrack-weapons.mjs";
import {GYROSLUGGER_KIND,GYRO_SHELL_KIND,GYRO_RELOAD_KIND,GYRO_SHELLS,underRifleItem,underRifleHostEligible,gyroSummary} from "../rules/gyrosluggers.mjs";
import {activeEscapeFlight,ejectionSeatItem,ejectionSeatMode,ejectionSeatPending,personalHangGliderItem} from "../rules/escape-gear.mjs";
// The pace choices offered: irritant exposure leaves only crawling or staying still.
const offeredPaces=system=>[["run","Run"],["sprint","Sprint"],["stationary","Stay still"],["crawl","Crawl"],["rest","Rest"]].filter(([value])=>!personalImpairment(system).crawlOnly||!["run","sprint"].includes(value)).map(([value,label])=>({value,label}));

import {crewMechanismHelp} from "./crew-availability.mjs";
import {utilityCommandHelp,occupiedVehicleId} from "./utility-availability.mjs";
import {cycleControlsContext} from "./cycle-controls.mjs";
import {vehicleLauncherItem} from "../rules/crew-weapon-readiness.mjs";
import {vehicleLauncherContext} from "./vehicle-launcher.mjs";
import {areaSweepContext,sweepCandidates,sweepTargets} from "./area-sweep-controls.mjs";
import {grenadeRowHelp,insideGrenadeRows,liveGrenadeRows} from "./grenade-availability.mjs";
import {gearRowHelp} from "./gear-availability.mjs";
import {serviceAvailabilityText,SERVICE_INPUTS,SERVICE_NEW_HOUR} from "./service-availability.mjs";
import {sidecarRemovalRefusal} from "../rules/sidecar-removal.mjs";
import {holdsFusedMines,fuseArmingPhases,FUSE_ARMING_LIMITS} from "../rules/proximity-fuses.mjs";
import {fusedRound} from "../services/fuse-arming.mjs";
import {purchaseAvailabilityText,PURCHASE_INPUTS,PURCHASE_ACTIONS} from "./purchase-availability.mjs";
import {meleeAvailabilityContext,firstAidAvailabilityText,FIRST_AID_INPUTS} from "./melee-aid-availability.mjs";
import {confirmedKills} from "../rules/fight-record.mjs";
import {gmEncounterHelpContext,gmEncounterControlText} from "./gm-encounter-availability.mjs";
import {sweepCasualtyViews,sweepCasualtyPayload} from "./sweep-casualties.mjs";
import {personalFiringVehicles} from "../rules/personal-readiness.mjs";
import {deploymentMechanism} from "../rules/linked-deployments.mjs";
import {participantLabel,sceneTargetView,sceneTokenCandidates,chooseSceneTarget,requireSceneTarget} from "./scene-targets.mjs";
import {sceneSourceView,chooseSceneSource,requireSceneSource} from "./scene-sources.mjs";
import {collisionRegionSources,terrainRegionSources} from "../services/terrain-regions.mjs";
import {phaseEndRecoveryControls,phaseEndInProgress} from "../services/debris-production.mjs";
import {phaseStatusContext,phaseStatusSignature} from "./phase-status.mjs";
import {rubbleChoices,CHOOSE_RUBBLE,RUBBLE_SIDESWIPE_SIDE,STATIONARY_RUBBLE} from "../rules/rubble-vehicles.mjs";
import {fixedObstacleChoices,ditchFallChoices,STATIONARY_DITCH,CHOOSE_DITCH,CHOOSE_OBSTACLE,SIDESWIPE_SIDE_REQUIRED,STATIONARY_VEHICLE,RAMPLATE_NOT_AUTOMATED} from "../rules/fixed-obstacle-collision.mjs";
import { BODIES, FACINGS,installedPlantType,PLASTIC_CORE_SOURCE,builtDriverSide,fixedDriverSide } from "../rules/construction.mjs";
import {PLANTS} from "../rules/power-plants.mjs";
import {ARMOR,RADAR_PROOF_SOURCE,offeredArmorTypes} from "../rules/armor-types.mjs";
import {LONG_FACINGS,TRUCK_FACINGS,bodyFacings,facingLabel,isLongBody,isTruckBody,placeLabel} from "../rules/armor-locations.mjs";
import {isCorner,cornerLabel} from "../rules/corner-mounts.mjs";
import {BACK_TURRET,occupiesTurretPosition,higherTurret,isTurretMount,vehiclePurchaseMounts} from "../rules/turrets.mjs";
import {guardsAtPosition,guardPair} from "../rules/wheelguards.mjs";
import {BUS_BODY_NAMES,OVERSIZED_SOURCE,TRUCK_BED_NAMES,TRUCK_CAB_NAMES,TRUCK_PLANT_NAMES,TRUCKS_OFFERED,busDesignerChoices,isBusBody,isOversizedBody,isTruckCab,isTruckPlant,truckDesignerChoices} from "../rules/oversized.mjs";
import {CAR_TRAILER_SOURCE,HITCH_NAMES,HITCH_RELEASE_NAMES,TRAILERS_OFFERED,TRAILER_BODY_NAMES,TRAILER_CONVERSION_NAMES,isCarTrailer,isFlatbedTrailer,isLongCarTrailer,isVanTrailer,trailerWheels} from "../rules/car-trailers.mjs";
import {BIG_RIG_SOURCE,KINGPIN_NAMES,RIGS_OFFERED,SEMI_TRAILER_NAMES,TRACTOR_BODY_NAMES,TRACTOR_GAS_ENGINES,TRACTOR_PLANTS,isBigRigBody,isSemiFlatbed,isSemiTrailer,isSemiVanLike,isSleeperTractor,isTractorBody,semiMaxTurrets,semiTrailerDesignerChoices,semiTrailerWheels,tractorDesignerChoices} from "../rules/big-rigs.mjs";
import {SEA_STATES,boatDesignerChoices,boatDraft,isBoatHull,isWaterBody,isWatercraftFrame,watercraftDesignerChoices} from "../rules/boats.mjs";
import {hoverDesignerChoices,isHoverBody} from "../rules/hovercraft.mjs";
import {applyCraftDesigner,setCraftWheels} from "./craft-designer.mjs";
import {hoverSheetStatus} from "../services/hovercraft.mjs";
import {helicopterDesignerChoices,isHelicopterBody} from "../rules/helicopters.mjs";
import {helicopterSheetStatus,isAirCapable} from "../services/helicopters.mjs";
import {TIPPER_MAX,tipperTurnsLeft} from "../rules/tipping-bed.mjs";
import {tireStripped} from "../rules/tires.mjs";
import {splitAxles,wheelSpec} from "../rules/tire-fit.mjs";
import {TIRE_OPTION_LABELS,rearTireOffer,tireChangeOffer,tireChangeQuote,offeredTireTypes} from "../rules/tire-change.mjs";
import {plantLabel,plantChoiceLabel,tireLabel,partLabel} from "../services/design-labels.mjs";
import {buyListOrder} from "../rules/buy-list.mjs";
import { movementSchedule } from "../rules/movement.mjs";
import { searchEquipment,PRESETS,campaignPreset } from "../data/equipment.mjs";
import { stockDesignChoices } from "../data/stock-designs.mjs";
import {SUSPENSION_LABELS,weaponPlan,weaponPurchaseQuote} from "../rules/purchases.mjs";
import {inventoryRows,serviceLogRows} from "./inventory-rows.mjs";
import {armorReplacementPlan} from "../rules/armor-replacement.mjs";
import {repairablePartArmorTargets} from "../rules/part-armor-repair.mjs";
import {mechanicRefusal,refitRefusal} from "../rules/refit-access.mjs";
import {usedPart,engineModChangeRequest,armorTypeChangeRequest,accessoryPurchasePart,accessoryPurchaseQuote,armorPurchaseRequest,magazinePurchaseRequest,plantPurchaseRequest,sidecarFrameRequest,suspensionUpgradeRequest} from "../services/purchases.mjs";
import {turretFrame,sidecarName,SIDECAR_TURRET_SOURCE} from "../rules/sidecar-turrets.mjs";
import {SIDECAR_FRAMES,SIDECAR_SUSPENSIONS,sidecarAllowedForBody} from "../rules/cycles-trikes.mjs";
import {fittedFeed,newSharedMagazine,SHARED_SOURCE,sharedQuote,magazinePair} from "../rules/shared-magazine.mjs";
import {magazineFeeds} from "../rules/ammunition.mjs";
import {mixedLoadContext} from "./mixed-load-view.mjs";
import {drownedText} from "../rules/drowning.mjs";
import {secondsPerHour} from "../services/drowning.mjs";
import {linkCommandHelp,legacyLinkAvailabilityContext} from "./link-availability.mjs";
import {isMixedLink} from "../rules/link-validation.mjs";
import {skillVehicleOptions} from "../services/vehicle-skill.mjs";
import {SKILLS,VEHICLE_SKILLS,CLIMBING_TASKS,CONTEST_KINDS,characterSkill,offeredSkills,usableSkills,skillSource} from "../rules/characters.mjs";
import {COMPENDIUM_PUBLICATION,STEALTH_LIGHTING,STEALTH_TERRAIN,acrobaticsDefenseModifier,acrobaticsJumpBonus,bodybuildingBenefits,hasParryBlade} from "../rules/compendium-skills.mjs";
import {SURFACES,WEATHER,BANKS,roadConditions} from "../rules/conditions.mjs";
import {FIRING_WEATHER} from "../rules/shot-conditions.mjs";
import {installedLights} from "../services/searchlights.mjs";
import {searchlightStatus} from "../rules/searchlights.mjs";
import {ramplateAtContact,AIMING_KINDS,LINK_KINDS,DROPPED_KINDS,STATUS_KINDS,AERO_KINDS,crewPosition,weaponPosition,aidPosition,linkedWeapons,equipmentInspector,concealedRamFace,equipmentDisplayName,itemConcealedFrom} from "../rules/equipment.mjs";
import {INTERIOR_ORDERS,interiorOrder,interiorOrderLabel,interiorOrderOffered} from "../rules/interior-layout.mjs";
import {burningTires} from "../rules/tire-fire.mjs";
import {pushesAgainst,PIVOT_LABELS} from "../rules/vehicle-impact.mjs";
import {wheelPositions,vehicleFamily} from "../rules/vehicles.mjs";
import {medicalStatus} from "../rules/medical.mjs";
import {pedestrianAllowance,pedestrianSpent,pedestrianSpeed,restRequired,normalRunningSpeed} from "../rules/pedestrians.mjs";
import {freeTimer,timerText} from "../rules/weapon-timer.mjs";
import {autopilotRefusal,pilotPenalty,pilotPackage,PILOT_SOFTWARE} from "../rules/autopilot.mjs";
import {operationalItems} from "../services/equipment.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {guidanceOperator} from "../services/remote-guidance.mjs";
import {carriedRadio,guidanceSet,operatorCounter,RADIO_SOURCE} from "../rules/radio-control.mjs";
import {GRENADE_RADIO_TRIGGER_SOURCE} from "../rules/grenades.mjs";
import {remoteMineFields} from "./remote-mine-fields.mjs";

import {burstSpecification} from "../rules/weapon-effects.mjs";
import {turretElevationText} from "./turret-elevation.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {BURNED_WRECK} from "../rules/burned-wreck.mjs";
import {sourceLabel,presetAllowed,presetListLabel} from "../rules/publications.mjs";
import {OVERSPEED_SOURCE} from "../rules/plant-overspeed.mjs";
import {alarmCharge,antiTheft,motorRunning} from "../rules/anti-theft.mjs";
import {responseWeapon,laserWeb,webChoice,webMechanism,webCovered,externalWebLocations} from "../rules/laser-web.mjs";
import {worldPublications} from "../services/publications.mjs";
import {SLICK_SOURCE} from "../rules/racing-slicks.mjs";
import {SNOW_TIRE_SOURCE} from "../rules/snow-tires.mjs";
import {RACING_BODY_NAMES,RACING_SOURCE,isRacingBody} from "../rules/vehicles.mjs";
import {windShellDP,windShellFitted} from "../rules/wind-shell.mjs";
import {dragsterEnginePosition,isDragster,isFunnyCar,shellState} from "../rules/drag-racing.mjs";
import {GAS_ENGINES,TRUCK_GAS_ENGINES,ENGINE_MODS,ENGINE_MOD_NAMES,FUEL_TANKS,FUEL_TANK_NAMES,GAS_SOURCE,engineModSource,engineTakesMod,gasEngineName,isGasEngine,isTruckEngine} from "../rules/gasoline.mjs";
import {RACING_SOURCE as PIT_SOURCE,pitView} from "../rules/racing.mjs";
import {raceView,raceLineChoices} from "../services/race-laps.mjs";
import {MAX_CHECKPOINTS} from "../rules/race-laps.mjs";
import {PURSUIT_AHEAD,PURSUIT_AHEAD_MAX,PURSUIT_CLEARANCE} from "../rules/pursuit.mjs";
import {encounterSceneId} from "../services/encounter-scene.mjs";
import {overdriveEngaged,overdriveFitted,overdriveSlowing,overdriveSlowingDue} from "../rules/overdrive.mjs";
import {BOOST_REFILL,boostBottleItem,bottleSpent,boostPhase,boostTurnsLeft,directionLimit,fullBottles} from "../rules/engine-boost.mjs";
import {stealthFitted,stealthOn,driveNoise} from "../rules/stealth.mjs";
import {ownLimits,speedLimits} from "../services/engine-boost.mjs";
import {CAPACITOR,capacitorsFitted,chargedCapacitors,spentCapacitors,surgeDamage,surgePhase,surgeTurnsLeft} from "../rules/capacitor.mjs";
import {conscious,personalImpairment,effectDurations} from "../rules/personal-effects.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {vestSlot,containerItem,containerBulk} from "../rules/personal-storage.mjs";
import {baseProfile} from "../rules/personal-rounds.mjs";
import {carriedGE,personalLoadedPrice,personalPresetAmmoNote,NO_SPARE_LOAD,spareForProfile} from "../rules/personal-equipment.mjs";
import {tripodLauncherItem,tripodLauncherMagazineItem} from "../rules/personal-tripods.mjs";
import {launcherSpare,personalLauncherClip,personalLauncherSummary,personalLauncherLimits,personalLauncherFireable,personalLauncherNextFuse,personalLauncherHasRoom} from "../rules/personal-grenade-launcher.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {RecordDrafts} from "./record-drafts.mjs";
import {reflexEvidence} from "./reflex-evidence.mjs";
import {validateRulesContext} from "../rules/profiles.mjs";
import {readTripMass} from "../rules/trip-mass.mjs";
import {damageModifier} from "../rules/collision.mjs";
import {airborneSummary,fallingSummary} from "./airborne-status.mjs";
import {edgeCornerSummary,edgeWheelsSummary,edgeLandingSummary,cycleFallMarkOffered} from "./edge-status.mjs";
import {jumpAngleValue} from "./jump-angle.mjs";
import {catalogJumpsOn} from "../services/catalog-jumps.mjs";
import {isCatalogFlight} from "../rules/catalog-airborne.mjs";
import {weaponDeclaration,knownWeapons,PORT_CLASSES,DECLARATION_CLASSES} from "../rules/weapon-declaration.mjs";
import {WEAPON_CONCEALMENT_NOTICE,weaponConcealedFrom,concealEquipmentRows,concealWheelguardRows,neutralizeDecoyName,weaponsConcealed,seesDecoys} from "./weapon-concealment.mjs";
import {announceLiveText} from "./sheet-lifecycle.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {repairableArmorTargets} from "../rules/armor-repair.mjs";
import {bindDesignTotals,bindEquipmentKeys,designStatus,goToDesignCause} from "./design-totals.mjs";
import {bindBuyListSearches} from "./buy-list-search.mjs";
import {MAX_FALL_INCHES} from "../rules/jumping.mjs";
import {distanceRows} from "../rules/distance-rockets.mjs";
import {craftView} from "../services/air-marine-fittings.mjs";
import {accessoryJobs,detectorRange,ejectable,disarmed} from "../rules/combat-accessories.mjs";
import {catalogFittings} from "../rules/catalog-refits.mjs";
import {gearRefitPlan} from "../rules/gear-refit.mjs";
import {COMPONENT_ARMOR_MAX,COMPONENT_ARMOR_SOURCE,componentArmorFits,componentArmorFitted,componentArmorLeft,componentArmorSet} from "../rules/component-armor.mjs";
import {COVER_SOURCE,coverFamily,coverCandidate,coverQuote,coverClosed} from "../rules/weapon-covers.mjs";
import {FIRE_INSULATION_SOURCE,fireInsulated,fireInsulationFits} from "../rules/fire-insulation.mjs";
import {GUIDANCE_SOURCE,canGuide,canBeGuided,guidingLaser,guidedRocket} from "../rules/laser-guidance.mjs";
import {HUB_SOURCE,hubRows,metalHubMax} from "../rules/armored-hubs.mjs";
import {BODY_OPTIONS_SOURCE,LIGHT_FRAME_SOURCE} from "../rules/body-options.mjs";
import {PLANT_BOOSTER_SOURCE,HIGH_OUTPUT_SOURCE} from "../rules/plant-boosters.mjs";
import {POD_SOURCE,POD_ARMOR_MAX,bodyPodCapacity,podRows,podded} from "../rules/weapon-pods.mjs";
import {boxPanel,takeRows,vehiclesAboard} from "../rules/grenade-box.mjs";
import {rackPanel} from "../rules/cargo-racks.mjs";
import {stationPanel} from "../rules/earth-station.mjs";
import {convertibleOf,convertibleStatus} from "../rules/convertible-top.mjs";
import {pintleOf,pintleCandidate,PINTLE_SOURCE} from "../rules/pintle.mjs";
import {sunroofOf,sunroofStatus,throughSunroof} from "../rules/sunroof.mjs";
import {cargoDoorView} from "../rules/cargo-door.mjs";
import {crewSealView} from "../rules/crew-seal.mjs";
import {solarPanelView} from "../rules/solar-panel.mjs";
import {ammoBoxView,magazineBoxTakeRows} from "../rules/ammo-box.mjs";
import {FOLDING_STOCK_SOURCE,foldingStockClass,foldingStockSummary,hasFoldingStock} from "../rules/folding-stock.mjs";
import {LASER_SCOPE_SOURCE,canFitLaserScope,hasLaserScope,canGuidePersonalLaser,canBePersonallyGuided} from "../rules/laser-scope.mjs";
import {SILENCER_SOURCE,canFitSilencer,hasSilencer,silencerCost,silencerSummary} from "../rules/silencer.mjs";
import {RIFLE_GRENADE_SOURCE,canFitRifleGrenadeAdapter,hasRifleGrenadeAdapter,attachedRifleGrenade,isStunGun,isNeedleWeapon,needleDrugType} from "../rules/cfh-personal-weapons.mjs";
import {PERSONAL_SEARCHLIGHT_KIND} from "../rules/searchlights.mjs";
import {RIOT_SHIELD_KIND} from "../rules/riot-shield.mjs";
import {flareCoordinate} from "../rules/flares.mjs";
import {CARRIER_SOURCE,carrierPanel,fittedCarrier} from "../rules/car-top-carrier.mjs";
import {SENSORS,workingSensors} from "../rules/vehicle-sensors.mjs";
import {SWITCHED_DEVICES,jammerPowered,radarDown} from "../services/radar-jammer.mjs";
import {deviceFitted,jammerFitted,MISSILE_PHASES} from "../rules/guided-missiles.mjs";
import {BLOCKER_KIND} from "../rules/radio-blocker.mjs";
import {SEEKER_SOURCE,canSeekRadar,seekingRocket} from "../rules/radar-seeking.mjs";
import {ATAD,ATAD_KIND,IFF_KIND,atadWeapon,atadConnected,atadCost} from "../rules/automatic-targeting.mjs";
import {ignitionRows} from "./remote-ignition.mjs";
import {booster,boosterMounts,remaining} from "../rules/rocket-boosters.mjs";
import {FOIL_TARGETS} from "../rules/oversized-foils.mjs";
import {foilPanel} from "../services/oversized-foils.mjs";
import {isChute} from "../rules/drag-chute.mjs";
import {triggerRows} from "../services/loss-triggers.mjs";
import {rammingBomb,liveBomb} from "../rules/ramming-bomb.mjs";
import {bumperTrigger,bumperSides,bumperWeapon} from "../rules/bumper-trigger.mjs";
import {radarMiles,radarLink,radarSeeker,radarWeaponId} from "../rules/radar.mjs";
import {responseLink,responseTarget} from "../rules/gunner-response.mjs";
import {isComputerGunner,gunnerWeapon,joinedWeapon,gunnerWeapons,gunnerOrder,gunnerFireRefusal,sharedSetRefusal,softwareFor,softwareModifier,softwareFitted,softwareGunner} from "../rules/computer-gunner.mjs";
// The derived ledger balance; a malformed ledger is shown, not hidden.
const fundsDisplay=record=>{try{return `$${fundsBalance(record)}`;}catch(error){return `unavailable (${error.message})`;}};
// Whether an obstacle choice offers any obstacle (beyond its empty option).
const offersObstacle=select=>[...(select?.options??[])].some(option=>option.value);

const RAM_FACE_INSPECTION_NOTICE="Only a close inspection shows how this ram plate is built.";
// Stable non-localized disclosure key for <details> open-state persistence.
const detailsStateKey=details=>{const summary=details?.querySelector?.("summary");return summary?.dataset?.focusKey||summary?.getAttribute?.("data-focus-key")||summary?.textContent||"";};
// Records hidden from this viewer: a ram face (p. 58) or a vehicle weapon (p. 55).
const concealmentNotice=(item,user)=>itemConcealedFrom(item,user)?RAM_FACE_INSPECTION_NOTICE:weaponConcealedFrom(item,user)?WEAPON_CONCEALMENT_NOTICE:"";
const resourceRows = path => [
  [`${path}.value`, "BA.Current", "number", 0, 1],
  [`${path}.max`, "BA.Maximum", "number", 0, 1]
];
// One armor place's fields: plastic current and maximum, metal current and installed.
const armorRows = (side, field = "armor") => [...resourceRows(`${field}.${side}`),
  [`${field}.${side}.metal`, "Metal current", "number", 0, 1],
  [`${field}.${side}.metalMax`, "Metal installed", "number", 0, 1]];
const equipmentGroups = [
  { label: "BA.Construction", rows: [
    ["weight", "BA.Weight", "number", 0, "any"],
    ["cost", "BA.Cost", "number", 0, "any"],
    ["spaces", "BA.Spaces", "number", 0, "any"],
    ["quantity", "Quantity", "number", 1, 1],
    ["mount", "Weapon facing / turret (turretBack: a bus's back turret) or drop corner (frontLeft, frontRight, rearLeft, rearRight)", "text"],
    ["location", "equipment / cargo / frontPlant / rearPlant", "text"],
    ["kind", "Equipment kind", "text"],
    ["repairClass", "Repair category (standard, rocket, laser, radio, computer, tire)", "text"],
    ["capacity", "Capacity / extinguisher threshold", "number", 0, 1]
  ] },
  { label: "BA.Durability", rows: resourceRows("durability") }
];
// A long vehicle's record lists its ten armor places in place of the six (Compendium 1990 p. 63; issue #28);
// a ten-wheel truck lists its twelve places (cab + bed, pp. 60-62) plus the open-bed armored box when fitted.
const TRUCK_GROUP_ORDER=["front","left","right","top","underbody","cabBack","bedFront","leftBack","rightBack","topBack","underbodyBack","rear"];
const vehicleGroups = document => {
  const groups = groupsByType.vehicle, design = document.system?.design;
  if(design?.sidecar&&sidecarAllowedForBody(design.body))return [...groups,...FACINGS.map(side=>({label:"Sidecar "+side,rows:armorRows(side,"sidecarArmor")}))];
  const first = groups.findIndex(group => group.label === "BA.Armor.front");
  if(isWaterBody(design?.body)||isHoverBody(design?.body)) {
    const armor=bodyFacings(design.body).map(side=>({label:placeLabel(side,design.body)+" armor",rows:armorRows(side)}));
    return [...groups.slice(0,first),...armor,...groups.slice(first+FACINGS.length)];
  }
  const flatbedBox = (isFlatbedTrailer(design?.body)||isSemiFlatbed(design?.body)) && design?.bedBox ? FACINGS.map(side => ({label: `BA.ArmorBedBox.${side}`, rows: armorRows(side, "bedBoxArmor")})) : [];
  if (!isLongBody(design?.body)) {
    return flatbedBox.length ? [...groups.slice(0, first + FACINGS.length), ...flatbedBox, ...groups.slice(first + FACINGS.length)] : groups;
  }
  if (isTruckBody(design?.body)) {
    const truckPlaces = TRUCK_GROUP_ORDER.map(side => ({label: `BA.ArmorTruck.${side}`, rows: armorRows(side)}));
    const boxPlaces = design?.bed === "open" && design?.bedBox ? FACINGS.map(side => ({label: `BA.ArmorBedBox.${side}`, rows: armorRows(side, "bedBoxArmor")})) : [];
    return [...groups.slice(0, first), ...truckPlaces, ...boxPlaces, ...groups.slice(first + FACINGS.length)];
  }
  return [...groups.slice(0, first), ...LONG_FACINGS.map(side => ({label: `BA.ArmorLong.${side}`, rows: armorRows(side)})), ...flatbedBox, ...groups.slice(first + FACINGS.length)];
};
// The aim list names a bus's back turret as its own choice; the command carries it as a turret and its place.
const aimPart = (value,sheet) => ["building","lamppost"].includes(value)?{targetType:"ground",structure:value,...(sheet._input("personalTarget")===value&&sheet.document?.type==="driver"?{groundX:sheet._input("grenadeX",true),groundY:sheet._input("grenadeY",true)}:{})}:value==="convertible"
  ? {targetType:value,crewPosition:sheet._input("targetCrewPosition",true)}
  : value?.startsWith("sponson-") ? {targetType:"turret",turretPlace:value.slice(8)}
  : value === BACK_TURRET ? {targetType: "turret", turretPlace: BACK_TURRET} : {targetType: value};
// Armor facing choices for Paid armor / Take armor off: body uses the body's places, while sidecar and open-bed
// armored box each use the six base facings with section-specific labels.
export function armorFacingChoices(body,section="body") {
  if(section==="bedBox")return FACINGS.map(value=>({value,label:`armored box ${value}`}));
  if(section==="sidecar")return FACINGS.map(value=>({value,label:`sidecar ${value}`}));
  return bodyFacings(body).map(value=>({value,label:placeLabel(value,body)}));
}
const longVehicleInWorld = () => Boolean(game.actors?.some?.(actor => actor.type === "vehicle" && isLongBody(actor.system?.design?.body)));
const truckInWorld = () => Boolean(game.actors?.some?.(actor => actor.type === "vehicle" && isTruckBody(actor.system?.design?.body)));
const tipperInWorld = () => Boolean(game.actors?.some?.(actor => actor.type === "vehicle" && isTruckBody(actor.system?.design?.body) && actor.system?.design?.bed === "tipper"));
const groupsByType = {
  vehicle: [
    { label: "BA.Movement", rows: [
      ["speed", "BA.Speed", "number", undefined, "any"],
      ["handling", "BA.Handling", "number", -6, 1],
      ["handlingClass", "Handling class", "number", undefined, 1],
      ["acceleration", "Acceleration (mph)", "number", 0, 2.5],
      ["topSpeed", "Top speed (mph)", "number", 0, 2.5]
    ] },
    ...["front", "rear", "left", "right", "top", "underbody"].map(side => ({label: `BA.Armor.${side}`, rows: armorRows(side)})),
    {label:"Power units",rows:resourceRows("power")},
    // Service funds change only through ledger transactions (issue #141); the GM
    // adjusts them with the Campaign service funds adjustment command.
  ],
  driver: [
    { label: "BA.Skills", rows: [
      ["driving", "BA.Driving", "number", undefined, 1],
      ["gunnery", "BA.Gunnery", "number", undefined, 1],
      ["mechanic", "Mechanic level (-1 = untrained)", "number", -1, 1]
    ] },
    { label: "BA.Health", rows: [["health.value","BA.Current","number",undefined,1],["health.max","BA.Maximum","number",0,1]] },
    { label: "Body armor", rows: resourceRows("bodyArmor") },
    { label: "Aiming override", rows: [["computer","Manual aiming modifier (no installed aid)","number",0,1]] }
  ],
  weapon: [
    ...equipmentGroups,
    { label: "BA.Weapon", rows: [
      ["damage", "BA.Damage", "text"], ["toHit","To-hit threshold","number",2,1],
      ["maxRange","Maximum range (inches)","number",0,"any"],
      ["ammoCost","Cost per round","number",0,"any"],
      ["ammoWeight","Weight per round (lb)","number",0,"any"],
      ["energyCost","Power units per shot","number",0,1],
      ["shotDraw","Power units drawn with each round","number",0,0.5],
      ["burstRadius","Override burst radius (inches; 0 = matching profile)","number",0,"any"],
      ["rockets","Live rockets in disposable pod","number",0,1],
      ["fireModifier","Ignition modifier","number",0,0.5],
      ["burnDuration","Ignition duration (turns)","number",0,1],
      ["fireproofLess","Damage lost against fireproof armor","number",0,1],
      ["metalLossFrom","Die that costs metal armor a point (0 = usual)","number",0,1],
      ["link","Linked fire group","text"]
    ] },
    { label: "BA.Ammunition", rows: resourceRows("ammunition") }
  ],
  component: equipmentGroups
};

function personalItemGroups(document) {
  const data=document.system,armor=data.kind==="personalArmor",suit=data.kind==="personalFireSuit",pack=["personalPowerPack","tripodBattery"].includes(data.kind),uses=["personalExtinguisher","personalGrenade"].includes(data.kind),gear=document.type!=="weapon"&&!["personalClip","personalShell"].includes(data.kind);
  const resourceLabel=armor?"Body armor":suit?"Fire suit exposure":data.personalBeam?"Internal laser shots":pack?(data.kind==="tripodBattery"?"Battery charge (power units)":"Shared pack charge (300 = full)"):uses?(data.kind==="personalGrenade"?"Unused grenade (1 = available)":"Extinguisher uses"):gear?"Gear condition":"BA.Ammunition";
  const resourcePath=armor?"durability":data.personalBeam?"personalPower":pack?"power":uses?"charges":gear?"durability":"ammunition";
  return [{label:"Personal equipment",rows:[["cost",document.type==="weapon"?"Unloaded price":"Equipment price","number",0,"any"],...(data.fullLoad?[]:[["ge","Bulk (GE)","number",0,0.5]]),...(document.type==="weapon"?[["damage","Damage","text"],["toHit","To-hit threshold","number",2,1],["vehicleEffect","Vehicle damage (none / half / full)","text"]]:[])]},
    ...(!suit&&!uses&&!data.vestArmored&&gear&&STATUS_KINDS.includes(data.kind)?[]:[{label:resourceLabel,rows:suit?[["thermalExposure.turns","Cumulative environmental fire turns","number",0,1]]:resourceRows(resourcePath)}])];
}
function personalReloadSpares(items,weapon) {
  return weapon?items.filter(clip=>!clip.system.storedIn&&["personalClip","personalShell"].includes(clip.system.kind)&&spareForProfile(clip.system.personalProfile)===weapon.system.personalProfile&&clip.system.ammunition.value>0):[];
}
// Effective launcher limits for the sheet; an invalid record shows no firing text.
// Stored, destroyed or stacked launchers are refused by the service, so they offer no actions.
function launcherLimits(launcher,data) {
  if(!launcher)return {};
  const launcherUsable=!data.storedIn&&(data.quantity??1)===1&&data.durability?.value>0;
  // A spare clip is loaded like the launcher but has no firing values.
  if(launcherSpare({system:data}))return {launcherUsable,launcherPurchasable:launcherUsable&&personalLauncherHasRoom(data),launcherCapacity:data.ammunition?.max,launcherFireable:false};
  try{const {toHit,maxRange}=personalLauncherLimits(data);return {launcherUsable,launcherPurchasable:launcherUsable&&personalLauncherHasRoom(data),launcherToHit:toHit,launcherRange:maxRange,launcherCapacity:data.ammunition?.max,launcherFireable:launcherUsable&&personalLauncherFireable(data),launcherNextFuse:personalLauncherNextFuse(data)};}catch{return {launcherUsable,launcherCapacity:data.ammunition?.max,launcherFireable:false};}
}

// The GM's paid magazine hardware for a weapon (Classic p. 57): each available kind with its quote total.
const salvoRows=[2,3,4,5,6];
function salvoInput(sheet,target) {
  const row=target.closest("li"),id=target.dataset.itemId;
  if(!row.querySelector("[data-salvo]")||target.dataset.single!=="true"&&!row.hasAttribute("data-equipment-link"))return {};
  const salvo=sheet._input(`salvo-${id}`,true),salvoTargets=[];
  for(const index of salvoRows) {
    const targetUuid=sheet._input(`salvoTarget-${id}-${index}`),count=sheet._input(`salvoCount-${id}-${index}`,true);
    if(targetUuid||count)salvoTargets.push({targetUuid,count});
  }
  // An untouched link still allows its ordinary choice of aimed weapon.
  if(target.dataset.single!=="true"&&salvo===1&&!salvoTargets.length)return {};
  return salvoTargets.length?{salvo,salvoTargets}:{salvo};
}
function checkSalvoTargets(payload,snapshot) {
  const visible=sceneTokenCandidates(snapshot);
  for(const row of payload.salvoTargets)if(!visible.some(option=>option.value===row.targetUuid))
    throw new Error("Choose a visible target for each extra group of rockets.");
}
function guidedPodLink(actor,item) {
  try {
    const {weapons}=linkedWeapons(actor.items.contents,item.id,{trike:vehicleFamily(actor.system.design.body)==="trike",withMechanisms:true});
    const pods=weapons.filter(weapon=>weapon.system.variablePod);
    return pods.length===1&&guidedRocket(pods[0].system)&&weapons.some(weapon=>guidingLaser(weapon.system));
  } catch {return false;}
}

function paidHardwareContext(actor,weapon) {
  const quotes=[];
  for(const [hardware,label] of [["magazine","magazine"],["selector","selector"]]) {
    try{quotes.push({hardware,label,total:magazinePurchaseRequest(actor,{itemId:weapon.id,hardware}).quote.total});}catch{}
  }
  return quotes.length?quotes:null;
}

export function personalEquipmentRows(document,{reloadErrors,id,state=encounter(),actors=game.actors}={}) {
  const rows=document.items.filter(item=>item.system.personal),grenadeLabels=grenadeActionLabels(rows),weaponLabels=itemActionLabels(rows.filter(item=>item.type==="weapon"),{noun:"Weapon",fallback:"Unnamed weapon"});
  const kitLabels=itemActionLabels(rows.filter(item=>item.system.kind==="personalPortableMedikit"),{noun:"Medical kit",fallback:"Unnamed medical kit"});
  // A field radio is worn and taken off the same way (Compendium 1990 p. 47).
  for(const [id,label] of itemActionLabels(rows.filter(item=>item.system.kind==="personalFieldRadio"),{noun:"Field radio",fallback:"Unnamed field radio"}))kitLabels.set(id,label);
  const clipLabels=itemActionLabels(rows.filter(personalLauncherClip),{noun:"Clip",fallback:"Unnamed clip"});
  const magazineLabels=itemActionLabels(rows.filter(item=>item.system.kind==="tripodMagazine"),{noun:"Magazine",fallback:"Unnamed magazine"});
  const batteryLabels=itemActionLabels(rows.filter(item=>item.system.kind==="tripodBattery"),{noun:"Battery",fallback:"Unnamed battery"});
  const tripodLabels=new Map([...rows.filter(item=>item.system.kind==="tripodWeapon").map(item=>[item.id,weaponLabels.get(item.id)?.label]),...[...magazineLabels,...batteryLabels].map(([key,value])=>[key,value.label])]);
  return rows.map(item=>{
    const spares=personalReloadSpares(document.items.contents,item);
    const spareLabels=itemActionLabels(spares,{noun:"Spare",fallback:"Unnamed spare"});
    // Tripod gear has its own fire, position and reload commands (tripodRowContext); the hand-weapon ones refuse it.
    const data=item.system,tripodGear=["tripodWeapon","tripodMagazine"].includes(data.kind),launcher=data.kind==="personalGrenadeLauncher",gyroslugger=data.kind===GYROSLUGGER_KIND,gyroShell=data.kind===GYRO_SHELL_KIND,underRifle=underRifleItem(item),launcherClip=personalLauncherClip(item),tripodLoads=tripodLauncherItem(item)||tripodLauncherMagazineItem(item),launcherLoad=launcher||launcherClip||tripodLoads,vest=data.kind==="personalVest",blade=Boolean(data.personalMelee),attachment=data.attachedTo?document.items.get(data.attachedTo)?.name:null,backpack=data.kind==="personalBackpack",stored=data.storedIn?document.items.get(data.storedIn)?.name:null,armor=data.kind==="personalArmor",fireSuit=data.kind==="personalFireSuit",flakJacket=data.kind==="personalFlakJacket",fieldRadio=data.kind==="personalFieldRadio",portableKit=data.kind==="personalPortableMedikit"||fieldRadio,swimFins=data.kind===SWIM_FINS_KIND,worn=document.system.wornArmor===item.id||document.system.wornFireSuit===item.id||(portableKit||flakJacket||swimFins)&&data.wearMode==="worn";
    const resource=launcherLoad?personalLauncherSummary(data):gyroslugger?gyroSummary(data):gyroShell?`Spare ${GYRO_SHELLS[data.clipType]?.label??data.clipType} shell (1/2 GE)`:isStunGun(item)?"Unlimited charges (max 5\", −2 vs riot shield)":data.kind==="personalGrenade"?data.charges.value?data.grenadeFuse==="impact"?"Impact fuse":data.grenadeFuse==="radio"?"Radio trigger":`${data.grenadeDelay}-second timer`:"Expended grenade":data.kind===LIMPET_MINE_KIND?data.charges.value?(()=>{const lp=limpetProfile(item);return lp.variant==="heavy"?"Heavy limpet mine (emplacement only, 3d6 direct, up to 15-min timer)":lp.variant==="thermite"?`Thermite limpet mine (${data.grenadeDelay}-s throw / 15-min emplace, fire 3 / 1)`:`Limpet mine (${data.grenadeDelay}-s throw timer / up to 15-min emplace)`;})():"Expended limpet mine":data.kind===PLASTIQUE_KIND?data.charges.value?`${plastiqueShaped(item)?"Shaped plastique":"Plastique"} · ${plastiqueBlastPoints(item)} BP (${plastiqueBlastRadius(plastiqueBlastPoints(item),{shaped:plastiqueShaped(item)})}" radius)`:"Expended plastique":data.kind===DETONATOR_KIND?data.charges.value?"Ready detonator (up to 24-h timer or wired)":"Expended detonator":data.kind===PLUNGER_KIND?"Triggers wired explosives (no roll)":data.kind===CONTACT_WIRE_KIND?`${data.charges.value} / ${data.charges.max} in contact wire`:swimFins?`${data.wearMode==="worn"?"Worn (0 GE, 7.5 mph swim)":"Carried (1 GE)"} · 2 s on / 1 s off`:data.vestArmored?`${data.durability.value} / ${data.durability.max} vest DP`:flakJacket?`${data.durability.value} / ${data.durability.max} jacket DP, struck on 1 to 4`:data.kind===RIOT_SHIELD_KIND?`${data.durability.value} / ${data.durability.max} shield DP, front 1 to 4, −1 to hand-weapon fire on foot`:data.kind===PERSONAL_SEARCHLIGHT_KIND?`${data.charges.value} / ${data.charges.max} s full intensity (to hit 7)`:blade?"Melee only":armor?`${worn?document.system.bodyArmor.value:data.durability.value} / ${data.durability.max} armor DP`:fireSuit?`${data.thermalExposure?.turns??0} environmental fire turns`:data.personalBeam?`${data.personalPower.value} internal shots`:data.kind==="personalRadio"?"Voice contact within 3 miles":data.kind==="personalFieldRadio"?`Voice contact within 25 miles · ${data.durability.value} / ${data.durability.max} DP`:data.kind==="personalPowerPack"?`${Math.round(data.power.value/3)}% shared charge`:data.kind==="tripodBattery"?`${data.power.value} / ${data.power.max} power units · ${data.durability.value} / ${data.durability.max} DP`:data.kind==="personalExtinguisher"?`${data.charges.value} / 20 uses`:item.type==="component"&&!["personalClip","personalShell","tripodMagazine"].includes(data.kind)?(STATUS_KINDS.includes(data.kind)?"Available gear":`${data.durability.value} / ${data.durability.max} gear DP`):`${data.ammunition?.value} / ${data.ammunition?.max} rounds${isNeedleWeapon(item)?` (${needleDrugType(item)})`:""}`;
    const compendiumOn=worldPublications().has(LASER_SCOPE_SOURCE.publication);
    const silencerOn=worldPublications().has(SILENCER_SOURCE.publication);
    const cfhOn=worldPublications().has(RIFLE_GRENADE_SOURCE.publication);
    const attachedRg=attachedRifleGrenade(item);
    const rgChoices=hasRifleGrenadeAdapter(item)&&!attachedRg?document.items.filter(g=>g.system.kind==="personalGrenade"&&!g.system.storedIn&&(g.system.charges?.value??0)===1&&(g.system.durability?.value??0)>0&&(g.system.quantity??1)===1).map(g=>({value:g.id,label:g.name})):[];
    const limpetMine=data.kind===LIMPET_MINE_KIND,limpetThrow=limpetMine&&limpetThrowable(item),plastique=data.kind===PLASTIQUE_KIND,plastiqueQuarterCount=plastique?plastiqueQuarters(item):0;
    const gyroSpares=gyroslugger?document.items.filter(entry=>entry.system.kind===GYRO_SHELL_KIND&&!entry.system.storedIn&&entry.system.durability.value>0&&entry.system.ammunition.value>0).map(entry=>({value:entry.id,label:`${entry.name} ($${entry.system.cost})`})):[];
    const row={id:item.id,name:item.name,flareLight:item.type==="weapon"&&data.flare===true&&!tripodGear,weaponOrdinal:weaponLabels.get(item.id)?.ordinal,weaponDisplayName:weaponLabels.get(item.id)?.name,weaponActionLabel:weaponLabels.get(item.id)?.label,grenade:data.kind==="personalGrenade"||limpetThrow,limpetMine,plastique,swimFins,gyroslugger,gyroShell,underRifle,gyroSpares,gyroNextShell:gyroslugger?(data.rounds?.[0]??""):"",urHosts:underRifle?document.items.filter(host=>underRifleHostEligible(host)&&host.id!==item.id).map(host=>({value:host.id,label:host.name})):[],canCutHalves:plastique&&plastiqueQuarterCount===4,canCutQuarters:plastique&&(plastiqueQuarterCount===4||plastiqueQuarterCount===2),launcher,launcherLoad,launcherNoun:tripodLauncherMagazineItem(item)?"magazine":launcherClip?"clip":"launcher",launcherLoadLabel:(launcherClip?clipLabels:data.kind==="tripodMagazine"?magazineLabels:weaponLabels).get(item.id)?.label,...launcherLimits(launcherLoad,data),grenadeOrdinal:grenadeLabels.get(item.id)?.ordinal,grenadeActionLabel:grenadeLabels.has(item.id)?`${grenadeLabels.get(item.id).label} · ${resource}`:limpetThrow?`${item.name} · ${resource}`:undefined,visionGear:Boolean(data.personalVision),facePainted:data.painted,visionCleanable:Boolean(data.personalVision)||data.armorProtection==="improved",vest,blade,attachment,spiked:data.armorSpikes,hasFoldingStock:hasFoldingStock(item),stockFolded:Boolean(data.stockFolded),foldingStockLabel:foldingStockSummary(item),foldingStockOffered:!hasFoldingStock(item)&&Boolean(foldingStockClass(item))&&worldPublications().has(FOLDING_STOCK_SOURCE.publication),hasLaserScope:hasLaserScope(item),laserScopeOffered:!hasLaserScope(item)&&canFitLaserScope(item)&&compendiumOn,hasSilencer:hasSilencer(item),silencerLabel:silencerSummary(item),silencerOffered:!hasSilencer(item)&&canFitSilencer(item)&&silencerOn&&(data.quantity??1)===1&&!data.storedIn&&(data.durability?.value??0)>0,silencerCost:canFitSilencer(item)?(()=>{const c=silencerCost(item);return Number.isInteger(c)?String(c):c.toFixed(2);})():"0",hasRifleGrenadeAdapter:hasRifleGrenadeAdapter(item),rifleGrenadeAdapterOffered:!hasRifleGrenadeAdapter(item)&&canFitRifleGrenadeAdapter(item)&&cfhOn&&(data.quantity??1)===1&&!data.storedIn&&(data.durability?.value??0)>0,attachedRifleGrenade:attachedRg,rifleGrenadeChoices:rgChoices,personalGuidanceLaser:Boolean(data.guidanceLink),personalGuidanceRocket:Boolean(data.laserGuided),personalGuideTuneOffered:!data.guidanceLink&&canGuidePersonalLaser(item)&&compendiumOn,personalGuidedAmmoOffered:!data.laserGuided&&canBePersonallyGuided(item)&&compendiumOn,portableSearchlight:data.kind===PERSONAL_SEARCHLIGHT_KIND,portableSearchlightStatus:data.kind===PERSONAL_SEARCHLIGHT_KIND?searchlightStatus(data.searchlightState,{active:state.active,turn:`${state.id}:${state.turn}`}):"",rifles:document.items.filter(rifle=>["rifle","antiVehicleRifle","heavyAntiVehicleRifle","assaultRifle","laserRifle","gaussRifle"].includes(baseProfile(rifle.system.personalProfile))&&!rifle.system.storedIn).map(rifle=>({value:rifle.id,label:rifle.name})),backpack,stored,packPosition:data.wearMode==="laidDown"?"laid down":data.wearMode,packable:item.type==="weapon"||Boolean(vestSlot(item)),packs:document.items.filter(pack=>pack.system.kind==="personalBackpack"&&pack.system.wearMode==="laidDown"||(pack.system.kind==="personalVest"||pack.system.kind==="diverSled"&&pack.system.ge===2)&&pack.system.wearMode==="worn").map(pack=>({value:pack.id,label:pack.name})),ge:containerItem(item)?containerBulk(item):data.fullLoad?personalCarryLimit(document.system):data.ge,armor,fireSuit,flakJacket,portableKit,extinguisher:data.kind==="personalExtinguisher",worn,resource,weapon:item.type==="weapon"&&!blade&&!launcher&&!gyroslugger&&!tripodGear,rechargeable:(data.personalBeam&&!data.disposable)||["personalPowerPack","tripodBattery"].includes(data.kind),refillable:!launcher&&!launcherClip&&!gyroslugger&&!gyroShell&&!tripodGear&&!data.disposable&&!data.personalBeam&&!isStunGun(item)&&data.ammunition?.max>0,reloadable:item.type==="weapon"&&!blade&&!gyroslugger&&!tripodGear&&!data.disposable&&!data.personalBeam&&!isStunGun(item)&&data.personalProfile!=="underRifleGrenadeLauncher",clipsOffered:item.type==="weapon"&&!blade&&!gyroslugger&&!tripodGear&&!data.disposable&&!data.personalBeam&&!isStunGun(item)&&!NO_SPARE_LOAD.includes(data.personalProfile)&&data.personalProfile!=="underRifleGrenadeLauncher"&&(!launcher||launcherLimits(launcher,data).launcherUsable),ready:(data.vestArmored||data.durability.value>0)&&!data.storedIn&&(!["personalGrenade",LIMPET_MINE_KIND,PLASTIQUE_KIND,DETONATOR_KIND,CONTACT_WIRE_KIND].includes(data.kind)||data.charges.value>0),doubleBarrel:data.doubleBarrel,
      reloadError:reloadErrors?.get(item.id)??"",reloadErrorId:`${id}-reload-${item.id}-error`,
      portableKitDisplayName:kitLabels.get(item.id)?.name,portableKitActionLabel:kitLabels.get(item.id)?.label,portableKitOrdinal:kitLabels.get(item.id)?.ordinal,
      portableKitPosition:data.wearMode==="worn"?"worn":data.wearMode==="carried"?"carried by hand":"unrecorded",portableKitHelpId:`${id}-portable-kit-${item.id}-help`,portableKitNoun:fieldRadio?"field radio":"medical kit",portableKitBulkLabel:fieldRadio?"Radio":"Kit",
      spares:spares.map(clip=>{const label=spareLabels.get(clip.id);return {value:clip.id,label:`${label.ordinal?`${label.ordinal}: `:""}${label.name} · ${clip.system.ammunition.value} rounds`};}),
      ...tripodRowContext({sheetId:id,person:document,item,items:document.items.contents,state,actors,labels:tripodLabels}),
      ...(item.type==="weapon"&&!data.personalMelee&&!tripodGear?personalWeaponAvailabilityContext({sheetId:id,person:document,weapon:item,items:document.items.contents,spares,state,actors,reloadable:!data.disposable&&!data.personalBeam}):{})};
    if(data.kind===LIMPET_BEACON_KIND)Object.assign(row,{limpetBeacon:true,ready:row.ready&&data.charges.value>0});
    if(data.kind===PEDESTRIAN_DISCHARGER_KIND){const deployed=data.wearMode==="laidDown",trig=data.dischargerTrigger??{};Object.assign(row,{pedDischarger:true,pedDischargerDeployed:deployed,pedDischargerArmed:deployed&&(data.ammunition?.value??0)>0&&Boolean(trig.trigger),pedDischargerTriggerLabel:deployed?(trig.trigger==="wired"?`wired (${trig.wireLength??0}" wire)`:trig.trigger==="remote"?"remote trigger":"unarmed"):"",flareLight:false,packable:false,weapon:false,refillable:false,reloadable:false,clipsOffered:false});}
    // Dueltrack p. 16 adjustments: AV crossbow weapon uses tripod deploy/fire with single-bolt personal reload; fire bomb uses built-in impact ignition.
    if(item.type==="weapon"&&isAvCrossbow(item))Object.assign(row,{packable:false,refillable:data.ammunition?.max>0,reloadable:true,clipsOffered:true,...personalWeaponAvailabilityContext({sheetId:id,person:document,weapon:item,items:document.items.contents,spares,state,actors,reloadable:true})});
    if(isFireBomb(item))Object.assign(row,{fireBomb:true,resource:data.charges.value?'Impact ignition (3/4" burning square, +4 fire vs engine/tank)':"Expended fire bomb",...(grenadeLabels.has(item.id)?{grenadeActionLabel:`${grenadeLabels.get(item.id).label} · ${data.charges.value?'Impact ignition (3/4" burning square, +4 fire vs engine/tank)':"Expended fire bomb"}`}:{})});
    // Only controls the row shows are explained: a grenade's when it is ready,
    // the launcher's Fire when it is ready and loaded. Otherwise the row says
    // Unavailable and the item's own state explains it.
    return {...row,...grenadeRowHelp({sheetId:id,person:document,item,state,actors,shown:{grenade:Boolean(row.grenade&&row.ready),launcher:Boolean(row.launcherLoad&&row.ready&&row.launcherFireable)}}),
      ...gearRowHelp({sheetId:id,person:document,item,state,actors,destinations:row.packable?[["","Carried and ready"],...row.packs.map(pack=>[pack.value,pack.label])]:[]})};
  });
}

function recordSheet(Base) {
  return class extends HandlebarsApplicationMixin(Base) {
    static DEFAULT_OPTIONS = {
      classes: ["ballistic-asphalt", "record-sheet"],
      tag: "form",
      position: { width: 720, height: 820 },
      form: { submitOnChange: true, closeOnSubmit: false },
      actions: {
        viewActionReport: function() {return this._openActionReport();},
        goToDesignField(event,target) {goToDesignCause(target);},
        async retryRecordSave() {
          if(!this.isEditable||this._rulesSupported===false||this._recordSavePending)return;
          for(const input of this.element.querySelectorAll("input[name],select[name],textarea[name]"))if(!input.matches(":disabled")&&this._recordDrafts?.entries.has(input.name)&&!input.checkValidity()){this._recordInvalidFields??=new Set();this._recordInvalidFields.add(input.name);this._markRecordSaveFailure({});input.reportValidity();return;}
          try{await this.submit();}catch{/* The save path retains the field-associated recovery notice. */}
        },
        async restoreRecordField(event,target) {
          if(!this.isEditable||this._rulesSupported===false||this._recordSavePending)return;
          const name=target.dataset.field,input=[...this.element.querySelectorAll("input[name],select[name],textarea[name]")].find(input=>input.name===name);
          if(!input||input.disabled||input.closest("fieldset[disabled]"))return;
          const saved=foundry.utils.getProperty(this.document,name);
          this._recordDrafts?.resolve(name,saved,false);this._recordSaveErrors?.delete(name);this._recordInvalidFields?.delete(name);
          if(input.type==="checkbox")input.checked=Boolean(saved);else input.value=saved??"";
          this._recordBaselines?.set(name,saved);this._renderedRecordValues?.set(name,input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value);
          input.setCustomValidity("");
          await this.render({force:true});
        },
        async resolveRecordDraft(event,target) {
          const name=target.dataset.field;
          this._recordDrafts.resolve(name,foundry.utils.getProperty(this.document,name),target.dataset.keep==="true");
          const input=[...this.element.querySelectorAll("[name]")].find(input=>input.name===name);
          if(input){input.setCustomValidity("");if(target.dataset.keep!=="true"){const saved=foundry.utils.getProperty(this.document,name);if(input.type==="checkbox")input.checked=saved;else input.value=saved??"";}}
          const permitted=this._permittedRecordNames();
          if(!this._recordDrafts.changes(path=>foundry.utils.getProperty(this.document,path),name=>permitted.has(name)).conflicts.length)await this.submit();
          await this.render({force:true});
        },
        editItem(event, target) {
          const item=this.document.items?.get(target.dataset.itemId);
          const notice=concealmentNotice(item,game.user);if(notice){ui.notifications?.warn(notice);return;}
          item?.sheet.render({ force: true });
        },
        start: function() {return this._command("start");},
        next: function() {return this._command("next");},
        end: function() {return this._command("end");},
        // The window is loaded when it is first needed: it brings Foundry's own form classes with it.
        fightAwards: async function() {const {FightAwards}=await import("./fight-awards-window.mjs");FightAwards.open();},
        discardPhaseDebris: function() {return this._command("discardPhaseDebris");},
        confirmPhaseEnd: function() {return this._command("confirmPhaseEnd");},
        build: function() {return this._command("build");},
        recordTripMass: function() {const mass=this._tripMassInput();if(mass!==undefined)return this._command("recordTripMass",{mass});},
        // A shop's repair takes no mechanic of the owner's (Classic p. 52): none is sent, so none is admitted.
        service: function() {const venue=this._input("serviceVenue")||"own";return this._command("service",{operation:this._input("serviceOperation"),target:this._input("serviceTarget"),...(venue==="shop"?{}:{person:this._input("mechanic")}),tools:this._input("serviceTools"),venue,tire:this._input("serviceTire",true)-1,destinationUuid:this._input("serviceDestination")});},
        replaceAllArmor: function() {return this._command("service",{operation:"replaceAllArmor"});},
        raceAward: function() {return this._command("raceAward",{finish:this._input("raceFinish"),totalValue:this._input("raceValue",true),gasEvent:this._checked("raceGas"),escapedFire:this._checked("raceFire")});},
        recordCampaign: function() {return this._command("recordCampaign",{kind:this._input("campaignKind"),amount:this._input("campaignAmount",true),skill:this._input("characterSkill"),note:this._input("campaignNote")});},
        adjustServiceFunds: function() {return this._command("adjustServiceFunds",{amount:this._input("serviceFundsAmount",true),note:this._input("serviceFundsNote")});},
        improveSkill: function() {return this._command("improveSkill",{skill:this._input("characterSkill")});},
        startingSkills: function() {return this._command("startingSkills",{allocations:Object.fromEntries([...this.element.querySelectorAll('[data-starting-skill]')].map(input=>[input.dataset.startingSkill,Number(input.value)]))});},
        skillCheck: function() {const skill=this._input("characterSkill"),task=skill==="climbing"&&game.user.isGM?this._input("climbingTask"):"",vehicle=this._skillVehicle(skill),stealth=skill==="stealth"?{stealthLighting:this._input("stealthLighting")||"poor",stealthTerrain:this._input("stealthTerrain")||"standard",stealthCamouflage:this._checked("stealthCamouflage"),underObservation:this._checked("stealthObserved")}:{};return this._command("skillCheck",{skill,...(vehicle?{skillVehicle:vehicle}:{}),modifier:this._input("skillModifier",true),...(task?{climbingTask:task}:{}),...stealth});},
        bladeParry: function() {return this._command("bladeParry",{attackMargin:this._input("parryMargin",true)||0,modifier:this._input("skillModifier",true)||0});},
        cloneService: function(event,target) {const job=target.dataset.job;const cloneId=job==="grow"?"":(target.dataset.cloneId||this._input("cloneId")||"");return this._command("cloneService",{job,...(cloneId?{cloneId}:{}),monthlyAction:target.dataset.monthlyAction||this._input("cloneMonthlyAction")||"",source:this._input("cloneReviveSource")||"programmedClone",burned:this._checked("cloneBodyBurned"),damageTaken:this._input("cloneBodyDamage",true)||0,hoursSinceDeath:this._input("cloneBodyHours",true)||0,frozenWithin24h:this._checked("cloneBodyFrozen"),transportFee:this._input("cloneTransportFee",true)||0});},
        setEncumbranceMode: function(event,target) {return this._command("setEncumbranceMode",{...(target.dataset.mode?{mode:target.dataset.mode}:{}),holsters:this._input("encumbranceHolsters",true)??0,slings:this._input("encumbranceSlings",true)??0});},
        boardMovingVehicle: function(event,target) {const mode=target.dataset.mode||this._input("movingBoardMode")||"climb";return this._command("boardMovingVehicle",{mode,targetUuid:game.user.targets.first()?.document.uuid,fromSide:this._checked("movingBoardFromSide"),modifier:this._input("movingBoardModifier",true)||0,squaresPerTurn:this._input("rooftopRate",true)||1,dForward:Number(target.dataset.df??0),dRight:Number(target.dataset.dr??0),hazard:this._input("rooftopHazard",true)||0,maneuver:this._input("rooftopManeuver",true)||0,targetItemId:this._input("rooftopWeaponId")||""});},
        hiddenFootMovement: function(event,target) {const job=target.dataset.job||"check";return this._command("hiddenFootMovement",{job,...(job==="setZone"?{zone:this._input("hiddenFootZone")||"open"}:{})});},
        fastForwardOutOfContact: function() {return this._command("fastForwardOutOfContact",{maxTurns:this._input("fastForwardTurns",true)||5});},
        luckRoll: function() {return this._command("luckRoll",{modifier:this._input("skillModifier",true)});},
        skillContest: function() {const vehicle=this._skillVehicle(this._input("characterSkill")),other=this._skillVehicle(this._input("contestOpponentSkill"),"contestOpponentVehicle");return this._command("skillContest",{kind:this._input("contestKind"),skill:this._input("characterSkill"),modifier:this._input("skillModifier",true),opponent:this._input("contestOpponent"),opponentSkill:this._input("contestOpponentSkill"),opponentModifier:this._input("contestOpponentModifier",true),...(vehicle?{skillVehicle:vehicle}:{}),...(other?{opponentVehicle:other}:{})});},
        injurePerson: function() {return this._command("injurePerson",{bypassArmor:this.element.querySelector('[data-input="bypassBodyArmor"]').checked,kind:this._input("personalInjuryKind")});},
        firstAid: function() {return this._command("firstAid",{person:this._input("medicalHelper"),inContact:this.element.querySelector('[data-input="medicalContact"]').checked});},
        fallPerson: function() {return this._command("fallPerson",{feet:this._input("fallFeet",true)});},
        recoverPerson: function() {return this._command("recoverPerson",{days:this._input("recoveryDays",true)});},
        adjudicateMedical: function() {return this._command("adjudicateMedical",{outcome:this._input("medicalOutcome"),note:this._input("medicalReason")});},
        endResponsiveness: function() {return this._command("endResponsiveness");},
        pedestrianPace: function() {return this._command("pedestrianPace",{pace:this._input("pedestrianPace")});},
        // Area-sweep casualty choice (#36): the boxes ticked in that sweep's panel, sent as the service expects them.
        selectSweepCasualties: function(event,target) {
          const view=this._sweepCasualtyViews().find(entry=>entry.id===target.dataset.sweepId);if(!view?.choose)return ui.notifications.error("This area sweep no longer waits on a choice here.");
          const selected=[...this.element.querySelectorAll("[data-sweep] input[data-sweep-target]")].filter(input=>input.closest("[data-sweep]").dataset.sweep===view.id&&input.checked).map(input=>input.dataset.sweepTarget);
          return this._command("selectSweepCasualties",sweepCasualtyPayload(view,selected));
        },
        // Starting an area sweep and the vehicle grenade launcher (#36).
        areaSweep: function(event,target) {
          let targetUuids;try{targetUuids=sweepTargets(this._sweepTicked(),this._sceneTargetState(),encounter());}catch(error){return ui.notifications.error(error.message);}
          return this._command("areaSweep",{itemId:target.dataset.itemId,person:this._input("firer"),targetUuids,modifier:this._input("modifier",true)});
        },
        loadRounds: function(event,target) {const itemId=target.dataset.itemId;return this._command("loadRounds",{itemId,magazineId:target.closest("li").querySelector("[data-magazine-select]")?.value??"",paid:target.dataset.paid==="true",rounds:this._input(`rounds-${itemId}`)});},
        loadGrenadeLauncher: function(event,target) {const itemId=target.dataset.itemId;return this._command("loadGrenadeLauncher",{itemId,magazineId:this._input(`launcherFeed-${itemId}`),paid:target.dataset.paid==="true",rounds:this._launcherRounds(itemId)});},
        fireGrenadeLauncher: function(event,target) {const itemId=target.dataset.itemId,fuse=target.dataset.fuse||undefined,salvo=this._input(`launcherSalvo-${itemId}`,true),pick=String(this._input(`launcherPick-${itemId}`)??"").split(",").map(entry=>entry.trim()).filter(Boolean);return this._command("fireGrenadeLauncher",{itemId,person:this._input("firer"),x:this._input("groundX",true),y:this._input("groundY",true),modifier:this._input("modifier",true),fuse,...(fuse==="impact"?{}:{delay:this._input("grenadeDelay",true)}),...(pick.length?{rounds:pick}:salvo?{salvo}:{})});},
        authorizeSweepAttacker: function(event,target) {return this._command("selectSweepCasualties",{sweepId:target.dataset.sweepId,authorizeContested:true});},
        cancelSweep: function(event,target) {return this._command("selectSweepCasualties",{sweepId:target.dataset.sweepId,cancel:true});},
        movePedestrian: function(event,target) {return this._command("movePedestrian",{dx:Number(target.dataset.dx),dy:Number(target.dataset.dy)});},
        finishPedestrianMove: function() {return this._command("finishPedestrianMove");},
        dropProne: function() {return this._command("dropProne");},
        // Options are "scene id/Region id", so a choice kept from another scene
        // with a same-id Region is no longer offered and is cleared; one sent
        // before the sheet rerenders carries its scene, which the command checks.
        pickUpObstacle: function() {const [sceneId,regionId]=String(this._input("obstacleRegion")??"").includes("/")?String(this._input("obstacleRegion")).split("/"):[undefined,String(this._input("obstacleRegion")??"")];return this._command("pickUpObstacle",{regionId,...(sceneId?{sceneId}:{})});},
        putDownObstacle: function() {return this._command("putDownObstacle");},
        releaseObstacle: function() {return this._command("putDownObstacle",{release:true});},
        cancelObstaclePickUp: function(event,target) {return this._command("cancelObstaclePickUp",{entryId:target.dataset.entryId});},
        adoptCarriedObstacle: function(event,target) {return this._command("adoptCarriedObstacle",{entryId:target.dataset.entryId});},
        reconcileObstaclePutDown: function(event,target) {return this._command("reconcileObstaclePutDown",{entryId:target.dataset.entryId});},
        standUp: function() {return this._command("standUp");},
        climbDitch: function() {return this._command("climbDitch");},
        climb: function(event,target) {return this._command("climb",{direction:target.dataset.direction});},
        lookForCover: function() {return this._command("lookForCover",{care:this._input("lookCare")});},
        personalCover: function() {return this._command("personalCover",{cover:this._input("personalCover")});},
        meleeAttack: function() {
          const targetKind=this._input("meleeTarget"),pikeMode=this._input("meleePikeMode"),speedRaw=String(this._input("meleeCollisionSpeed")??"").trim();
          return this._command("meleeAttack",{targetUuid:game.user.targets.first()?.document.uuid,mode:this._input("meleeMode"),itemId:this._input("meleeWeapon"),...(targetKind==="tire"?{tire:this._input("meleeTire",true)-1}:targetKind==="rider"?{targetType:"rider"}:{}),...(pikeMode&&pikeMode!=="standard"?{pikeMode}:{}),...(speedRaw!==""?{collisionSpeed:this._input("meleeCollisionSpeed",true)}:{}),modifier:this._input("meleeModifier",true),objectAvailable:this.element.querySelector('[data-input="meleeObjectAvailable"]')?.checked});
        },
        setupPersonal: function() {return this._command("setupPersonal",{preset:this._input("personalPreset"),initialMode:this._input("personalInitialMode"),grenadeDelay:this._input("grenadeDelay",true),impactFuse:this.element.querySelector('[data-input="grenadeImpactFuse"]')?.checked,radioTrigger:this.element.querySelector('[data-input="grenadeRadioTrigger"]')?.checked});},
        buyPersonal: function() {return this._command("buyPersonal",{preset:this._input("personalPreset"),initialMode:this._input("personalInitialMode"),grenadeDelay:this._input("grenadeDelay",true),impactFuse:this.element.querySelector('[data-input="grenadeImpactFuse"]')?.checked,radioTrigger:this.element.querySelector('[data-input="grenadeRadioTrigger"]')?.checked});},
        removePersonal: function(event,target) {return this._command("removePersonal",{itemId:target.dataset.itemId});},
        wearPersonalArmor: function(event,target) {return this._command("wearPersonalArmor",{itemId:target.dataset.itemId});},
        wearFlakJacket: function(event,target) {return this._command("wearFlakJacket",{itemId:target.dataset.itemId,worn:target.dataset.worn!=="false"});},
        removeWornArmor: function() {return this._command("wearPersonalArmor");},
        wearFireSuit: function(event,target) {return this._command("wearFireSuit",{itemId:target.dataset.itemId});},
        removeFireSuit: function() {return this._command("wearFireSuit");},
        attachBayonet: function(event,target) {return this._command("attachBayonet",{itemId:target.dataset.itemId,rifleId:this._input(`rifle-${target.dataset.itemId}`)});},
        setupArmorSpikes: function(event,target) {return this._command("setupArmorSpikes",{itemId:target.dataset.itemId});},
        buyArmorSpikes: function(event,target) {return this._command("buyArmorSpikes",{itemId:target.dataset.itemId});},
        setupFoldingStock: function(event,target) {return this._command("setupFoldingStock",{itemId:target.dataset.itemId});},
        buyFoldingStock: function(event,target) {return this._command("buyFoldingStock",{itemId:target.dataset.itemId});},
        toggleFoldingStock: function(event,target) {return this._command("toggleFoldingStock",{itemId:target.dataset.itemId});},
        setupLaserScope: function(event,target) {return this._command("setupLaserScope",{itemId:target.dataset.itemId});},
        buyLaserScope: function(event,target) {return this._command("buyLaserScope",{itemId:target.dataset.itemId});},
        setupSilencer: function(event,target) {return this._command("setupSilencer",{itemId:target.dataset.itemId});},
        buySilencer: function(event,target) {return this._command("buySilencer",{itemId:target.dataset.itemId});},
        setupRifleGrenadeAdapter: function(event,target) {return this._command("setupRifleGrenadeAdapter",{itemId:target.dataset.itemId});},
        buyRifleGrenadeAdapter: function(event,target) {return this._command("buyRifleGrenadeAdapter",{itemId:target.dataset.itemId});},
        attachRifleGrenade: function(event,target) {const row=target.closest("li");return this._command("attachRifleGrenade",{itemId:target.dataset.itemId,grenadeId:row?.querySelector("[data-rg-grenade]")?.value??"",paid:target.dataset.paid==="true"});},
        removeRifleGrenade: function(event,target) {return this._command("removeRifleGrenade",{itemId:target.dataset.itemId});},
        fireRifleGrenade: function(event,target) {return this._command("fireRifleGrenade",{itemId:target.dataset.itemId,x:this._input("grenadeX",true),y:this._input("grenadeY",true),delay:this._input("grenadeDelay",true),modifier:this._input("grenadeModifier",true),firingSide:this._input("grenadeFiringSide")});},
        configurePersonalGuidance: function(event,target) {return this._command("configurePersonalGuidance",{itemId:target.dataset.itemId,role:target.dataset.role,paid:target.dataset.paid==="true"});},
        aimLaserScope: function(event,target) {return this._command("aimLaserScope",{itemId:target.dataset.itemId,guide:target.dataset.guide==="true",targetUuid:game.user.targets.first()?.document.uuid,firingSide:this._input("personalFiringSide"),powerPackId:this._input("personalPowerPack"),modifier:this._input("personalModifier",true)});},
        operatePortableSearchlight: function(event,target) {return this._command("operatePortableSearchlight",{itemId:target.dataset.itemId,mode:target.dataset.mode,targetUuid:game.user.targets.first()?.document.uuid,firingSide:this._input("personalFiringSide"),modifier:this._input("personalModifier",true)});},
        rechargePortableSearchlight: function(event,target) {return this._command("rechargePortableSearchlight",{itemId:target.dataset.itemId});},
        applyPersonalExposure: function() {return this._command("applyPersonalExposure",{kind:this._input("personalExposure"),cover:this._input("concussionCover")});},
        elapsePersonalEffects: function() {return this._command("elapsePersonalEffects",{seconds:this._input("personalEffectSeconds",true)});},
        throwGrenade: function(event,target) {return this._command("throwGrenade",{itemId:target.dataset.itemId,x:this._input("grenadeX",true),y:this._input("grenadeY",true),...(this._input("throwOffset",true)?{targetOffset:this._input("throwOffset",true)}:{}),modifier:this._input("grenadeModifier",true),firingSide:this._input("grenadeFiringSide")});},
        cutPlastique: function(event,target) {return this._command("cutPlastique",{itemId:target.dataset.itemId,pieces:Number(target.dataset.pieces)});},
        emplaceExplosive: function(event,target) {
          const targeted=game.user.targets.first()?.document?.actor;
          const onVehicle=targeted?.type==="vehicle";
          const trigger=target.dataset.trigger||"timer";
          const weaponId=this._input("explosiveTargetItemId")||undefined;
          const xText=String(this._input("explosiveX")??"").trim(),yText=String(this._input("explosiveY")??"").trim();
          const rawX=xText===""?NaN:Number(xText),rawY=yText===""?NaN:Number(yText);
          return this._command("emplaceExplosive",{
            itemId:target.dataset.itemId,
            trigger,
            ...(this._checked("explosivesSkillCheck")?{explosivesCheck:true}:{}),
            ...(trigger==="timer"?{delay:this._input("explosiveDelay",true)||1}:{wireLength:this._input("explosiveWireLength",true)||20}),
            ...(onVehicle?{targetVehicleUuid:targeted.uuid,side:this._input("explosiveFacing")||"front",...(weaponId?{targetItemId:weaponId}:{})}:{...(Number.isFinite(rawX)?{x:rawX}:{}),...(Number.isFinite(rawY)?{y:rawY}:{})})
          });
        },
        radioSignal: function(event,target) {
          const {chargeId,grenadeId,vehicleId,fieldId,itemId,vehicleToken}=target.dataset;
          return this._command("radioSignal",{chargeId,grenadeId,vehicleId,fieldId,itemId,vehicleToken});
        },
        triggerPlunger: function(event,target) {return this._command("triggerPlunger",{chargeId:target.dataset.chargeId});},
        emplaceLimpetBeacon(event,target){const t=game.user.targets.first()?.document?.actor;return this._command("emplaceLimpetBeacon",{itemId:target.dataset.itemId,targetVehicleUuid:t?.type==="vehicle"?t.uuid:undefined,side:this._input("explosiveFacing")||"front",active:target.dataset.active!=="false"});},
        toggleLimpetBeacon(event,target){return this._command("toggleLimpetBeacon",{beaconId:target.dataset.beaconId});},
        setupPedestrianDischarger(){return this._command("setupPedestrianDischarger",{preset:this._input("pedestrianDischargerPreset")});},
        buyPedestrianDischarger(){return this._command("buyPedestrianDischarger",{preset:this._input("pedestrianDischargerPreset")});},
        changePedestrianDischarger(event,target){const mode=target.dataset.mode,trigger=target.dataset.trigger||"wired";return this._command("changePedestrianDischarger",{itemId:target.dataset.itemId,mode,...(mode==="laidDown"?{trigger,...(trigger==="wired"?{wireLength:this._input("explosiveWireLength",true)||20}:{})}:{})});},
        triggerPedestrianDischarger(event,target){return this._command("triggerPedestrianDischarger",{itemId:target.dataset.itemId});},
        loadPersonalGrenadeLauncher: function(event,target) {return this._command("loadPersonalGrenadeLauncher",{itemId:target.dataset.itemId,paid:target.dataset.paid==="true",rounds:this._launcherRounds(target.dataset.itemId)});},
        firePersonalGrenadeLauncher: function(event,target) {const fuse=target.dataset.fuse||undefined;return this._command("firePersonalGrenadeLauncher",{itemId:target.dataset.itemId,x:this._input("grenadeX",true),y:this._input("grenadeY",true),modifier:this._input("grenadeModifier",true),firingSide:this._input("grenadeFiringSide"),fuse,...(fuse==="impact"?{}:{delay:this._input("grenadeDelay",true)})});},
        pickUpGrenade: function(event,target) {return this._command("pickUpGrenade",{grenadeId:target.dataset.grenadeId,x:this._input("grenadeX",true),y:this._input("grenadeY",true),...(this._input("throwOffset",true)?{targetOffset:this._input("throwOffset",true)}:{}),modifier:this._input("grenadeModifier",true)});},
        throwOutGrenade: function(event,target) {return this._command("throwOutGrenade",{grenadeId:target.dataset.grenadeId,x:this._input("grenadeX",true),y:this._input("grenadeY",true),...(this._input("throwOffset",true)?{targetOffset:this._input("throwOffset",true)}:{}),modifier:this._input("grenadeModifier",true),firingSide:this._input("grenadeFiringSide")});},
        setGrenadeTimer: function(event,target) {return this._command("setGrenadeTimer",{itemId:target.dataset.itemId,delay:this._input("grenadeDelay",true)});},
        wearPersonalVision: function(event,target) {return this._command("wearPersonalVision",{itemId:target.dataset.itemId,mode:target.dataset.mode});},
        recordPersonalPaint: function() {return this._command("recordPersonalPaint");},
        cleanPersonalVision: function(event,target) {return this._command("cleanPersonalVision",{itemId:target.dataset.itemId,note:this._input("personalFaceCleanReason")});},
        setBuildingScenario: function() {return this._command("setBuildingScenario",{enabled:this._checked("buildingScenario")});},
        setFiringWeather: function() {return this._command("setFiringWeather",{weather:this._input("firingWeather")});},
        startRace: function() {return this._command("startRace",{regionId:this._input("raceLine"),laps:this._input("raceLaps",true),heading:this._input("raceHeading",true),tieBreak:this._checked("raceTieBreak"),checkpoints:[...this.element.querySelectorAll("[data-race-checkpoint]")].map(input=>input.value).filter(Boolean)});},
        roadFork: function() {return this._command("roadFork",{angle:this._input("forkAngle",true)});},
        pursuitDebris: function() {return this._command("pursuitDebris",{ahead:this._input("pursuitAhead",true)});},
        endRace: function() {return this._command("endRace",{});},
        correctRace: function() {return this._command("correctRace",{vehicle:this._input("raceVehicle"),standing:this._input("raceStanding")});},
        setNightCombat: function() {return this._command("setNightCombat",{enabled:this.element.querySelector('[data-input="nightCombat"]').checked});},
        acknowledgeReconciliation: function(event,target) {return this._command("acknowledgeReconciliation",{id:target.dataset.note});},
        discardPendingHit: function(event,target) {return this._command("discardPendingHit",{key:target.dataset.key});},
        changeVest: function(event,target) {return this._command("changeVest",{itemId:target.dataset.itemId,mode:target.dataset.mode});},
        changeBackpack: function(event,target) {return this._command("changeBackpack",{itemId:target.dataset.itemId,mode:target.dataset.mode});},
        movePersonalStorage: function(event,target) {return this._command("movePersonalStorage",{itemId:target.dataset.itemId,packId:this._input(`pack-${target.dataset.itemId}`)});},
        changePortableKit: function(event,target) {return this._command("changePortableKit",{itemId:target.dataset.itemId,mode:target.dataset.mode});},
        waterGear: function(event,target) {
          const panel=target.closest("[data-water-gear]"),{job,itemId,mode}=target.dataset;
          return this._command("waterGear",{job,itemId,mode,...(job==="throttle"?{speed:this._input("sledSpeed",true)}:{}),...(job==="time"?{
            seconds:Number(panel.querySelector("[data-water-seconds]").value),
            weather:panel.querySelector("[data-water-weather]").value}:{} )});
        },
        changeSwimFins: function(event,target) {return this._command("changeSwimFins",{itemId:target.dataset.itemId,mode:target.dataset.mode});},
        attachUnderRifle: function(event,target) {return this._command("attachUnderRifle",{itemId:target.dataset.itemId,hostId:this._input(`urHost-${target.dataset.itemId}`)});},
        setupGyroShell: function(event,target) {return this._command("setupGyroShell",{shellType:this._input(`gyroShellType-${target.dataset.itemId}`)});},
        buyGyroShell: function(event,target) {return this._command("buyGyroShell",{shellType:this._input(`gyroShellType-${target.dataset.itemId}`)});},
        loadGyroslugger: function(event,target) {
          const raw=String(this._input(`gyroRounds-${target.dataset.itemId}`)??"").trim();
          const shells=raw?raw.split(",").map(s=>s.trim()).filter(Boolean):[];
          return this._command("loadGyroslugger",{itemId:target.dataset.itemId,paid:target.dataset.paid==="true",shells});
        },
        reloadGyroslugger: function(event,target) {
          const id=this._input(`gyroSpare-${target.dataset.itemId}`);
          return this._command("reloadGyroslugger",{itemId:target.dataset.itemId,shellIds:id?[id]:[]});
        },
        fireGyroslugger: function(event,target) {
          const mode=target.dataset.mode||"";
          return this._command("fireGyroslugger",{
            itemId:target.dataset.itemId,
            targetUuid:game.user.targets.first()?.document.uuid,
            targetType:this._input("personalTarget"),
            side:this._input("personalFacing"),
            tire:Math.max(0,(this._input("personalTire",true)||1)-1),
            firingSide:this._input("personalFiringSide"),
            modifier:this._input("personalModifier",true),
            ...(mode==="light"?{mode:"light",x:this._input(`gyroX-${target.dataset.itemId}`,true),y:this._input(`gyroY-${target.dataset.itemId}`,true)}:{}),
            ...(mode==="ground"?{ground:true,x:this._input(`gyroX-${target.dataset.itemId}`,true),y:this._input(`gyroY-${target.dataset.itemId}`,true)}:{})
          });
        },
        usePortableExtinguisher: function(event,target) {return this._command("usePortableExtinguisher",{itemId:target.dataset.itemId,targetUuid:game.user.targets.first()?.document.uuid,fireType:this._input("portableFireType")});},
        refillPortableExtinguisher: function(event,target) {return this._command("refillPortableExtinguisher",{itemId:target.dataset.itemId});},
        setupPersonalClip: function(event,target) {return this._command("setupPersonalClip",this._clipInput(target));},
        buyPersonalClip: function(event,target) {return this._command("buyPersonalClip",this._clipInput(target));},
        refillPersonal: function(event,target) {return this._command("refillPersonal",{itemId:target.dataset.itemId});},
        recordPersonalCharge: function(event,target) {return this._command("recordPersonalCharge",{itemId:target.dataset.itemId,note:this._input("personalChargeReason")});},
        reloadPersonal: function(event,target) {return this._command("reloadPersonal",{itemId:target.dataset.itemId,clipId:this._input(`personalSpare_${target.dataset.itemId}`),person:this._input("personalReloadHelper")});},
        setupTripod: function() {return this._command("setupTripod",tripodPurchase(this));},
        buyTripod: function() {return this._command("buyTripod",tripodPurchase(this));},
        setupTripodMagazine: function(event,target) {return this._command("setupTripodMagazine",tripodSelection(target));},
        buyTripodMagazine: function(event,target) {return this._command("buyTripodMagazine",tripodSelection(target));},
        fireTripod: function(event,target) {return this._command("fireTripod",{itemId:target.dataset.itemId,targetUuid:game.user.targets.first()?.document.uuid,...aimPart(this._input("personalTarget"),this),side:this._input("personalFacing"),firingSide:this._input("personalFiringSide"),tire:this._input("personalTire",true)-1,...(this._checked("personalCarryMiss")?{carryMiss:true}:{}),modifier:this._input("personalModifier",true)});},
        changeTripod: function(event,target) {return this._command("changeTripod",{itemId:target.dataset.itemId,mode:target.dataset.mode});},
        reloadTripod: function(event,target) {return this._command("reloadTripod",{...tripodSelection(target),magazineId:this._input(`tripodMagazine_${target.dataset.suffix??target.dataset.itemId}`)});},
        personalFlare: function(event,target) {const row=target.closest("li"),coordinate=selector=>flareCoordinate(row?.querySelector(selector)?.value);return this._command("personalFlare",{itemId:target.dataset.itemId,x:coordinate("[data-flare-x]"),y:coordinate("[data-flare-y]")});},
        personalAttack: function(event,target) {return this._command("personalAttack",{itemId:target.dataset.itemId,powerPackId:this._input("personalPowerPack"),targetUuid:game.user.targets.first()?.document.uuid,...aimPart(this._input("personalTarget"),this),side:this._input("personalFacing"),firingSide:this._input("personalFiringSide"),tire:this._input("personalTire",true)-1,searchlight:this._input("personalSearchlight",true)-1,barrels:this._input("personalBarrels",true),...(this._checked("personalCarryMiss")?{carryMiss:true}:{}),modifier:this._input("personalModifier",true)});},
        jettisonWindShell: function() {return this._command("jettisonWindShell",this._boardingInput());},
        openDoor: function() {return this._command("door",{...this._boardingInput(),open:true});},
        closeDoor: function() {return this._command("door",{...this._boardingInput(),open:false});},
        board: function() {return this._command("board",this._boardingInput());},
        disembark: function() {return this._command("disembark",this._boardingInput());},
        changeDriver: function() {return this._command("changeDriver",this._boardingInput());},
        pickUpCycle: function() {return this._command("pickUpCycle",this._boardingInput());},
        walkCycle: function(event,target) {return this._command("walkCycle",{targetUuid:game.user.targets.first()?.document.uuid,direction:target.dataset.direction});},
        stopPickUp: function() {return this._command("stopPickUp",{});},
        jumpFromVehicle: function() {return this._command("jumpFromVehicle",this._boardingInput());},
        pairIgnition: function(event,target) {
          const itemId=target.dataset.itemId;
          return this._command("pairIgnition",{itemId,receiverUuid:this._input("ignitionPair_"+itemId)});
        },
        sendIgnition: function(event,target) {
          const itemId=target.dataset.itemId;
          return this._command("sendIgnition",{itemId,command:this._input("ignitionSignal_"+itemId)});
        },
        startVehicle: function() {return this._command("startVehicle",this._boardingInput());},
        stopVehicle: function() {return this._command("stopVehicle",this._boardingInput());},
        campaignTransaction: function() {return this._command("campaignTransaction",{kind:this._input("transactionKind"),amount:this._input("transactionAmount",true),personalUse:this.element.querySelector('[data-input="personalUse"]').checked});},
        speed: function() {return this._command("speed",{speed:this._input("speed",true),...(this._checked("pushPlant")?{pushPlant:true}:{})});},
        jettisonSidecar: function() {return this._command("jettisonSidecar",{person:this._input("firer")});},
        cycleBladePass: function() {return this._command("cycleBladePass",{targetUuid:game.user.targets.first()?.document.uuid});},
        switchDriver: function(event,target) {return this._command("switchDriver",{person:target.dataset.person});},
        switchPlant: function() {return this._command("switchPlant",{person:this._input("firer")});},
        feedElectronics: function(event,target) {return this._command("feedElectronics",{on:target.dataset.on==="true"});},
        freezeBody: function(event,target) {return this._command("freezeBody",{itemId:target.dataset.itemId,person:target.closest("li").querySelector("[data-body]")?.value??""});},
        thawBody: function(event,target) {return this._command("thawBody",{itemId:target.dataset.itemId});},
        assignSecondDriver: function(event,target) {return this._command("assignSecondDriver",{itemId:target.dataset.itemId,person:target.closest("section").querySelector("[data-second-driver]")?.value??""});},
        takeControl: function() {return this._command("takeControl",{person:this._input("substitute")});},
        hazard: function() {return this._command("hazard",{difficulty:this._input("difficulty",true)});},
        jumpTakeoff: function() {return this._command("jumpTakeoff",{angle:jumpAngleValue(this.element.querySelector(`[data-input="jumpAngle"]`)),...(input=>input?{drop:input.value}:{})(this.element.querySelector(`[data-input="jumpDrop"]`)),tokenUuid:this._tokenUuid()||undefined});},
        smallTreeHazard: function() {return this._command("hazard",{difficulty:this._input("difficulty",true),smallTree:true});},
        jumpLanding: function() {
          // Name the recorded flight, if any, so a repeated request after it lands is refused.
          const airborne=this.document.system.turnState?.airborne,takeoff=airborne?.takeoff;
          return this._command("jumpLanding",{angle:jumpAngleValue(this.element.querySelector(`[data-input="jumpAngle"]`)),slope:this._input("jumpSlope"),...(input=>input?{landingSlope:input.value}:{})(this.element.querySelector(`[data-input="jumpLandingSlope"]`)),flight:airborne?.id??(takeoff?`${takeoff.turn}:${takeoff.phase}`:null)});
        },
        fallStart: function() {return this._command("fallStart",{height:this._input("fallHeight",true)});},
        // Name the recorded fall, so a repeated request after its impact is refused.
        // A fall saved under the Catalog From Hell rules (#37) is a flight: its landing takes the landing ground's slope.
        fallImpact: function() {const {falling,airborne}=this.document.system.turnState??{};return this._command("fallImpact",{fall:falling?.id??airborne?.id??null,...(input=>input?{landingSlope:input.value}:{})(this.element.querySelector(`[data-input="jumpLandingSlope"]`))});},
        edgeCornerClear: function() {return this._command("edgeCornerClear",{});},
        edgeLandingClear: function() {return this._command("edgeLandingClear",{});},
        cycleFallMark: function() {return this._command("cycleFallMark",{});},
        evenOut: function() {return this._command("evenOut",{dx:this._input("evenOutX",true),dy:this._input("evenOutY",true)});},
        conditions: function() {return this._command("conditions",{surface:this._input("conditionSurface"),weather:this._input("conditionWeather"),bank:this._input("conditionBank")});},
        move: function() {return this._command("move",this._moveInput());},
        turnIntoSkid: function() {return this._command("move",{kind:"turnIntoSkid",distance:1});},
        crash: function() {return this._command("crash");},
        recoverSpin: function() {return this._command("recoverSpin");},
        continueSpecial: function() {return this._command("continueSpecial");},
        conformPivot: function(event,target) {return this._command("conformPivot",{contact:target.dataset.contact,pivot:target.closest("[data-push-pivot]").querySelector("select").value});},
        holdMovement: function() {return this._command("holdMovement");},
        skip: function() {return this._command("skipMovement");},
        preview: async function() {
          if(this._closing||!this.rendered)return;
          const attempt=this._movementPreviewAttempt={};this._movementInputPreviewError=undefined;
          if(movementPreviewFeedback(this.document?.uuid,{origin:this.id}))clearPreview("Preview choices replaced. Preview again.",{origin:this.id});
          try{const payload=this._moveInput();this._validateAttackInputs("move",payload);const tokenUuid=this.document.type==="vehicle"?this._requireSourceCounter():this._tokenUuid();await previewMove(this.document,{...payload,tokenUuid,phase:phaseKey(encounter())},game.user,{origin:this.id,isCurrent:()=>this._movementPreviewAttempt===attempt&&this.rendered&&!this._closing&&this.isEditable&&this._rulesSupported!==false&&this._tokenUuid()===tokenUuid});}
          catch(error){if(error.code==="movement-input"&&this._movementPreviewAttempt===attempt&&this.rendered&&!this._closing){clearPreview(error.message,{origin:this.id,status:"rejected"});this._movementInputPreviewError={attempt,message:error.message};this._refreshMovementPreview();const status=this.element?.querySelector("[data-movement-preview]");if(!(error.fieldPresented&&this._actionControlsWritable())&&!(status?.textContent.includes(error.message)&&this._focusErrorControl(status)))ui.notifications.error(error.message);}/* Other rejections supply shared preview/source feedback. */}
        },
        clearPreview: function() {this._movementPreviewAttempt=undefined;this._movementInputPreviewError=undefined;clearPreview("Preview cleared. No movement committed.",{status:"cleared"});this._refreshMovementPreview();},
        install: function() {return this._command("preset",{preset:this._input("preset")});},
        loadStockDesign: function() {return this._command("stockDesign",{design:this._input("stockDesign")});},
        addBeamBattery: function() {return this._command("beamBattery");},
        addBoostBottle: function() {return this._command("boostBottle");},
        hirePitCrew: function() {return this._command("pitCrew",{operation:"hire",count:this._input("pitCrewCount",true),mechanic:this._input("pitCrewSkill",true)});},
        dismissPitCrew: function() {return this._command("pitCrew",{operation:"dismiss"});},
        takePitStop: function() {const fuel=this._input("pitFuel");return this._command("pitStop",{fuel:this._checked("pitFill")?"fill":fuel,tires:[...this.element.querySelectorAll('[data-input="pitTire"]:checked')].map(box=>Number(box.value))});},
        purchaseBoostBottle: function() {return this._command("purchaseEnginePart",{person:this._input("mechanic"),tools:this._input("serviceTools"),part:"boostBottle"});},
        openBoostBottle: function() {return this._command("openBoostBottle",{person:this._input("firer")});},
        triggerCapacitors: function() {return this._command("triggerCapacitors",{person:this._input("firer"),count:this._input("capacitorCount",true)});},
        rechargeReserve: function(event,target) {return this._command("service",{operation:"rechargeReserve",target:target.dataset.itemId});},
        rechargeCapacitors: function() {return this._command("service",{operation:"rechargeCapacitor"});},
        ejectPods: function(event,target) {return this._command("ejectPods",{person:this._input("firer"),group:target.dataset.group==="top"?"top":"sides"});},
        switchJammer: function(event,target) {return this._command("switchJammer",{person:this._input("firer"),on:target.dataset.on==="true",...(target.dataset.device?{device:target.dataset.device}:{})});},
        switchStealth: function(event,target) {return this._command("switchStealth",{on:target.dataset.on==="true"});},
        switchOverdrive: function(event,target) {return this._command("switchOverdrive",{person:this._input("firer"),on:target.dataset.on==="true"});},
        tipBed: function(event,target) {return this.document.type==="driver"?this._command("tipBed",{targetUuid:game.user.targets.first()?.document.uuid,mode:target.dataset.mode}):this._command("tipBed",{control:"cab",person:this._input("firer"),mode:target.dataset.mode});},
        refillBoostBottles: function() {return this._command("service",{operation:"refillBoost"});},
        addFuelTank: function() {return this._command("fuelTank",{tank:this._input("fuelTankType"),gallons:this._input("fuelTankGallons",true)});},
        purchaseWeapon: function() {return this._command("purchaseWeapon",{preset:this._input("preset"),mount:this._input("purchaseMount"),sidecar:this._checked("purchaseSidecar"),dpLost:this._input("purchaseDpLost"),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        purchaseAccessory: function() {return this._command("purchaseAccessory",{preset:this._input("preset"),corner:this._input("purchaseCorner"),sidecar:this._checked("purchaseSidecar"),dpLost:this._input("purchaseDpLost"),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        purchaseMagazine: function(event,target) {return this._command("purchaseMagazine",{itemId:target.dataset.itemId,hardware:target.dataset.hardware,person:this._input("mechanic"),tools:this._input("serviceTools")});},
        clearDrowned: function() {return this._command("clearDrowned");},
        changeArmorType: function() {return this._command("changeArmorType",{section:this._input("armorChangeSection")||"body",armorType:this._input("armorChangeType"),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        changeMetalFinish: function() {return this._command("changeArmorType",{section:this._input("metalChangeSection")||"body",layer:"metal",armorType:this._input("metalChangeFinish"),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        purchasePlant: function() {const mods=this.element.querySelector('[data-input="purchasePlantMods"]');return this._command("purchasePlant",{dpLost:this._input("purchaseDpLost"),person:this._input("mechanic"),tools:this._input("serviceTools"),plant:this._input("purchasePlantType"),...(mods?{mods:[...mods.selectedOptions].map(option=>option.value)}:{})});},
        purchaseFuelTank: function() {return this._command("purchaseEnginePart",{person:this._input("mechanic"),tools:this._input("serviceTools"),part:"fuelTank",tank:this._input("purchaseTankType"),gallons:this._input("purchaseTankGallons",true)});},
        purchaseBeamBattery: function() {return this._command("purchaseEnginePart",{person:this._input("mechanic"),tools:this._input("serviceTools"),part:"beamBattery"});},
        changeEngineMod: function() {const [fit,mod]=String(this._input("engineModChange")).split(":");return this._command("changeEngineMod",{person:this._input("mechanic"),tools:this._input("serviceTools"),mod,fit:fit==="fit"});},
        changeTireType: function() {return this._command("changeTireType",{person:this._input("mechanic"),tools:this._input("serviceTools"),...this._tireChangeRequest()});},
        rechargePower: function() {return this._command("service",{operation:"recharge"});},
        rechargePowerTruckStop: function() {return this._command("service",{operation:"recharge",pricing:"truckStop"});},
        repairEngineFault: function() {return this._command("service",{operation:"repairFault",target:this._input("engineFaultEngine"),fault:this._input("engineFault"),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        payEngineUpkeep: function() {return this._command("service",{operation:"upkeep",months:this._input("upkeepMonths",true)});},
        refuelTanks: function() {return this._command("service",{operation:"refuel",gallons:this._input("refuelGallons")});},
        recordTrip: function(event,target) {const sensors=[...(target.closest("[data-power-supply]")?.querySelectorAll("[data-trip-sensor]:checked")??[])].map(input=>input.value);return this._command("service",{operation:"trip",miles:this._input("tripMiles",true),speed:this._input("tripSpeed",true),...(sensors.length?{sensors}:{})});},
        removeSidecar: function() {return this._command("service",{operation:"removeSidecar",person:this._input("mechanic"),tools:this._input("serviceTools")});},
        setFuseArming: function() {return this._command("service",{operation:"setFuseArming",target:this._input("fuseLayer"),phases:this._input("fuseArming",true),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        purchaseSidecar: function() {return this._command("purchaseSidecar",{person:this._input("mechanic"),tools:this._input("serviceTools"),...this._sidecarFrameRequest()});},
        purchaseSuspension: function() {return this._command("purchaseSuspension",{person:this._input("mechanic"),tools:this._input("serviceTools"),...this._suspensionRequest()});},
        removeArmor: function() {return this._command("service",{operation:"removeArmor",section:this._input("armorSection"),facing:this._input("armorFacing"),layer:this._input("armorLayer"),points:this._input("armorPoints",true),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        purchaseArmor: function() {return this._command("purchaseArmor",{section:this._input("armorSection"),facing:this._input("armorFacing"),layer:this._input("armorLayer"),points:this._input("armorPoints",true),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        carrySpare: function(event,target) {return this._command("carrySpare",{stock:target.dataset.stock,carry:target.dataset.carry==="true"});},
        sellInventory: function(event,target) {return this._command("sellInventory",{target:`stock:${target.dataset.stock}`});},
        clearStuckTransfer: function(event,target) {return this._command("clearStuckTransfer",{target:`stock:${target.dataset.stock}`});},
        installArmor: function(event,target) {return this._command("installArmor",{stock:target.dataset.stock,person:this._input("mechanic"),tools:this._input("serviceTools")});},
        assignAiming: function(event,target) {const row=target.closest("li");return this._command("assignAiming",{itemId:target.dataset.itemId,person:row.querySelector('[data-aiming-person]')?.value,weaponId:row.querySelector('[data-aiming-weapon]')?.value});},
        connectAtad: function(event,target) {return this._orderFitting("connectAtad",{itemId:target.dataset.itemId,connected:target.dataset.off!=="true",range:rangeEntered(target)});},
        setAtadRange: function(event,target) {return this._command("setAtadRange",{itemId:target.dataset.itemId,person:this._input("firer"),range:rangeEntered(target)});},
        setIffCode: function(event,target) {return this._command("setIffCode",{itemId:target.dataset.itemId,code:target.closest("li").querySelector("[data-iff-code]")?.value??""});},
        douseBattery: function(event,target) {return this._command("douseBattery",{itemId:target.dataset.itemId});},
        pairGuidance: function(event,target) {
          const {senderId="",operatorId=""}=target.dataset;
          return this._command("pairGuidance",{senderId,operatorId});
        },
        programAutopilot: function(event,target) {
          return this._command("programAutopilot",target.dataset.stop?{engaged:false}:{
            route:this._input("pilotRoute"),positionFix:this._checked("positionFix"),
            cruise:this._input("cruise",true),turning:this._input("turning",true),passing:this._input("passing",true)
          });
        },
        restoreSoftware: function(event,target) {return this._command("restoreSoftware",{itemId:target.dataset.itemId});},
        configureAntiTheft: function(event,target) {
          const row=target.closest("[data-anti-theft]");
          return this._command("configureAntiTheft",{itemId:target.dataset.itemId,
            members:[...row.querySelectorAll("[data-alarm-charge]:checked")].map(input=>input.value)});
        },
        disarmAntiTheft: function(event,target) {
          return this._command("service",{operation:"disarmAntiTheft",target:target.dataset.itemId,
            person:this._input("mechanic"),tools:this._input("serviceTools")});
        },
        switchAntiTheft: function(event,target) {
          return this._command("switchAntiTheft",{itemId:target.dataset.itemId,armed:target.dataset.arm==="true"});
        },
        intrusion: function(event,target) {return this._command("intrusion",{event:target.dataset.event});},
        configureLaserWeb: function(event,target) {
          const row=target.closest("[data-web]");
          return this._command("configureLaserWeb",{itemId:target.dataset.itemId,side:row.querySelector("[data-web-side]").value,
            members:[...row.querySelectorAll("[data-web-member]:checked")].map(input=>input.value),
            deployments:[...row.querySelectorAll("[data-web-mechanism]")].filter(input=>input.value)
              .map(input=>({itemId:input.dataset.webMechanism,raised:input.value==="raise"}))});
        },
        configureRocket: function(event,target) {
          const row=target.closest("[data-rocket]"),read=key=>row.querySelector("[data-rocket-"+key+"]").value;
          return this._command("configureRocket",{itemId:target.dataset.itemId,weight:Number(read("weight")),
            burn:Number(read("burn")),mount:read("mount"),podSide:read("pod")});
        },
        fireRockets: function(event,target) {
          const ids=[...target.closest("[data-rockets]").querySelectorAll("[data-ignite]:checked")].map(input=>input.value);
          return this._command("fireRockets",{person:this._input("firer"),ids});
        },
        configureAirfoils: function(event,target) {
          const points=[...target.closest("[data-foils]").querySelectorAll("input")].map(input=>Number(input.value));
          return this._orderFitting("configureAirfoils",{points,remove:target.dataset.remove==="true"});
        },
        operateChute: function(event,target) {
          return this._command("operateChute",{itemId:target.dataset.itemId,person:this._input("firer"),
            release:target.dataset.release==="true",checkPacking:Boolean(target.closest("[data-chute]").querySelector("input")?.checked)});
        },
        wireTrigger: function(event,target) {
          const row=target.closest("[data-sensor]");
          return this._command("wireTrigger",{itemId:target.dataset.itemId,target:row.querySelector("select").value,
            members:[...row.querySelectorAll("input:checked")].map(input=>input.value)});
        },
        detonateBomb: function(event,target) {
          const ids=[...target.closest("[data-bombs]").querySelectorAll("[data-bomb]:checked")].map(input=>input.value);
          return this._command("detonateBomb",{ids,person:this._input("firer")});
        },
        connectBumper: function(event,target) {
          const row=target.closest("[data-bumper]");
          return this._command("connectBumper",{itemId:target.dataset.itemId,side:row.querySelector("select").value,
            members:[...row.querySelectorAll("[data-bumper-gun]:checked")].map(input=>input.value)});
        },
        switchBumper: function(event,target) {
          return this._command("switchBumper",{itemId:target.dataset.itemId,person:this._input("firer"),armed:target.dataset.arm==="true"});
        },
        configureRadarSeeking: function(event,target) {return this._command("configureRadarSeeking",{itemId:target.dataset.itemId,seeking:target.dataset.seeking==="true"});},
        switchSeeker: function(event,target) {return this._command("switchSeeker",{itemId:target.dataset.itemId,person:this._input("firer"),armed:target.dataset.arm==="true"});},
        scanRadar: function() {return this._command("scanRadar");},
        connectRadar: function(event,target) {
          return this._command("connectRadar",{itemId:target.dataset.itemId,weaponId:this._input("radarWeapon_"+target.dataset.itemId)});
        },
        connectGunnerResponse: function(event,target) {
          const gunnerId=this._input("responseGunner_"+target.dataset.itemId);
          return this._command("connectGunnerResponse",{itemId:target.dataset.itemId,gunnerId});
        },
        linkComputerGunner: function(event,target) {return this._command("linkComputerGunner",{itemId:target.dataset.itemId,weaponId:target.closest("li").querySelector("[data-gunner-weapon]")?.value??""});},
        orderComputerGunner: function(event,target) {return this._command("orderComputerGunner",{itemId:target.dataset.itemId,person:this._input("firer"),...(target.dataset.stop?{stop:true}:{targetUuid:game.user.targets.first()?.document.uuid??""})});},
        computerGunnerFire: function(event,target) {return this._command("computerGunnerFire",{itemId:target.dataset.itemId});},
        assignTurretGunner: function(event,target) {return this._command("assignTurretGunner",{itemId:target.dataset.itemId,person:target.closest("li").querySelector('[data-turret-gunner]')?.value??""});},
        configureSeat: function(event,target) {const row=target.closest("li");return this._command("configureSeat",{itemId:target.dataset.itemId,person:row.querySelector('[data-seat-person]')?.value,harness:row.querySelector('[data-seat-harness]')?.checked});},
        configureEjectionSeat: function(event,target) {const row=target.closest("li");return this._command("configureEjectionSeat",{itemId:target.dataset.itemId,person:row.querySelector('[data-ejection-person]')?.value??""});},
        fireEjectionSeat: function(event,target) {return this._command("fireEjectionSeat",{itemId:target.dataset.itemId,person:this._input("firer")});},
        replaceEjectionSeat: function(event,target) {return this._command("service",{operation:"replaceEjectionSeat",target:target.dataset.itemId});},
        launchHangGlider: function() {const feet=this._input("gliderLaunchFeet");return this._command("launchHangGlider",{...(feet!==""&&feet!==undefined?{altitudeFeet:Number(feet)}:{}),heading:this._input("gliderLaunchHeading",true)});},
        maneuverHangGlider: function() {const updraft=this._input("gliderUpdraft");return this._command("maneuverHangGlider",{maneuver:this._input("gliderManeuver"),difficulty:this._input("gliderDifficulty",true),altitudeChange:this._input("gliderAltitudeChange",true),...(updraft!==""&&updraft!==undefined?{updraft:Number(updraft)}:{}),forwardDistance:this._input("gliderForward",true),headingChange:this._input("gliderHeadingChange",true)});},
        gliderTurbulence: function() {return this._command("gliderTurbulence",{helicopterBody:this._input("turbulenceHeliBody"),heliAltitude:this._input("turbulenceHeliAltitude",true)});},
        configurePintle: function(event,target) {
          const itemId=target.dataset.itemId,fitted=target.dataset.fitted==="true";
          return this._command("configurePintle",{itemId,fitted,shield:fitted?this._input("pintleShield_"+itemId,true):0});
        },
        configureWeaponCover: function(event,target) {return this._command("configureWeaponCover",{itemId:target.dataset.itemId,fitted:target.dataset.fitted==="true"});},
        setWeaponCover: function(event,target) {return this._command("setWeaponCover",{itemId:target.dataset.itemId,closed:target.dataset.closed==="true"});},
        moveWeaponCover: function(event,target) {return this._command("moveWeaponCover",{itemId:target.dataset.itemId,person:this._input("firer"),closed:target.dataset.closed==="true"});},
        setRocketRange: function(event,target) {
          const {itemId,feed,index}=target.dataset;
          return this._orderFitting("setRocketRange",{itemId,feed,index:Number(index),range:Number(target.closest("li").querySelector("input").value)});
        },
        catalogFitting: function(event,target) {return this._orderFitting(target.dataset.job,{itemId:target.dataset.itemId});},
        configureFireInsulation: function(event,target) {return this._orderFitting("configureFireInsulation",{itemId:target.dataset.itemId,insulated:target.dataset.insulated==="true"});},
        configureWeaponPods: function(event,target) {const panel=target.closest("section");if(target.dataset.mount==="top")return this._orderFitting("configureWeaponPods",target.dataset.remove?{mount:"top",size:0}:{mount:"top",size:Number(panel.querySelector("[data-top-pod-size]")?.value),armor:Number(panel.querySelector("[data-top-pod-armor]")?.value??0),rocketOnly:Boolean(panel.querySelector("[data-top-pod-rockets]")?.checked),ejection:Boolean(panel.querySelector("[data-top-pod-ejection]")?.checked)});if(target.dataset.remove)return this._orderFitting("configureWeaponPods",{size:0});return this._orderFitting("configureWeaponPods",{size:Number(panel.querySelector("[data-pod-size]")?.value),armor:Number(panel.querySelector("[data-pod-armor]")?.value??0),rocketOnly:Boolean(panel.querySelector("[data-pod-rockets]")?.checked),ejection:Boolean(panel.querySelector("[data-pod-ejection]")?.checked)});},
        podWeapon: function(event,target) {return this._orderFitting("podWeapon",{itemId:target.dataset.itemId,side:target.dataset.side??""});},
        addGrenadeBox: function(event,target) {return this._command("addGrenadeBox",{paid:target.dataset.paid==="true",rounds:String(this._input("grenadeBoxRounds")).split(",").filter(entry=>entry.trim())});},
        takeGrenadeFromBox: function(event,target) {return this._command("takeGrenadeFromBox",{vehicleUuid:target.dataset.vehicleUuid,itemId:target.dataset.itemId,round:target.dataset.round});},
        takeMagazineFromBox: function(event,target) {return this._command("takeMagazineFromBox",{vehicleUuid:target.dataset.vehicleUuid,itemId:target.dataset.itemId,profile:target.dataset.profile,clipType:target.dataset.clipType});},
        loadRack: function(event,target) {return this._command("loadRack",{itemId:target.dataset.itemId,to:target.dataset.to});},
        configureCarrier: function(event,target) {const panel=target.closest("section");if(target.dataset.remove)return this._orderFitting("configureCarrier",{size:0});return this._orderFitting("configureCarrier",{size:Number(panel.querySelector("[data-carrier-size]").value),armor:Object.fromEntries([...panel.querySelectorAll("[data-carrier-armor]")].map(input=>[input.dataset.carrierArmor,Number(input.value)]))});},
        configureWheelHub: function(event,target) {return this._orderFitting("configureWheelHub",{corner:target.dataset.corner,points:Number(target.closest("li").querySelector('[data-hub-points]')?.value),decoy:target.closest("li").querySelector('[data-hub-decoy]')?.checked===true,metal:target.closest("li").querySelector('[data-hub-metal]')?.checked===true});},
        configureLaserGuidance: function(event,target) {return this._command("configureLaserGuidance",{itemId:target.dataset.itemId,guided:target.dataset.guided==="true"});},
        configureComponentArmor: function(event,target) {return this._orderFitting("configureComponentArmor",{itemId:target.dataset.itemId,points:Number(target.closest("li").querySelector('[data-component-armor]')?.value),...(target.dataset.linked?{linked:true}:{})});},
        configureWheelguard: function(event,target) {const row=target.closest("li");return this._command("configureWheelguard",{itemId:target.dataset.itemId,corner:row.querySelector('[data-guard-corner]')?.value,plastic:Number(row.querySelector('[data-guard-plastic]')?.value),metal:Number(row.querySelector('[data-guard-metal]')?.value)});},
        configureGuardPair: function(event,target) {const row=target.closest("li");return this._command("configureGuardPair",{itemId:target.dataset.itemId,members:[...row.querySelectorAll('[data-guard-member]:checked')].map(input=>input.value),raised:row.querySelector('[data-guard-initial]')?.checked});},
        deployGuardPair: function(event,target) {return this._command("deployGuardPair",{itemId:target.dataset.itemId,person:this._input("firer"),raised:target.dataset.raised==="true"});},
        configureTurret: function(event,target) {return this._command("configureTurret",{itemId:target.dataset.itemId,raised:target.closest("li,section").querySelector('[data-turret-initial]')?.checked});},
        detonateMines: function() {return this._command("detonateMines",{fieldId:this._input("mineField"),person:this._input("firer")});},
        operateSearchlight: function(event,target) {return this._command("operateSearchlight",{itemId:target.dataset.itemId,mode:target.dataset.mode,person:this._input("firer"),targetUuid:game.user.targets.first()?.document.uuid,modifier:this._input("modifier",true)});},
        moveConvertible: function(event,target) {return this._command("moveConvertible",{person:this._input("firer"),down:target.dataset.down==="true"});},
        sunroof: function(event,target) {return this._command("sunroof",{person:this._input("firer"),operation:target.dataset.operation});},
        moveCargoDoor: function(event,target) {return this._command("moveCargoDoor",{person:this._input("firer"),itemId:target.dataset.itemId,open:target.dataset.open==="true"});},
        deployPanels: function(event,target) {return this._command("deployPanels",{person:this._input("firer"),out:target.dataset.out==="true"});},
        fillAmmoBox: function() {return this._command("service",{operation:"fillAmmoBox",target:this._input("ammoBox"),weapon:this._input("ammoBoxWeapon"),round:this._input("ammoBoxRound"),count:this._input("ammoBoxCount",true)});},
        fillAmmoBoxMagazines: function() {return this._command("service",{operation:"fillAmmoBoxMagazines",target:this._input("ammoBoxMagBox"),profile:this._input("ammoBoxMagProfile"),clipType:this._input("ammoBoxMagType"),count:this._input("ammoBoxMagCount",true)});},
        reloadFromBox: function() {return this._command("service",{operation:"reloadFromBox",box:this._input("ammoBox"),target:this._input("ammoBoxWeapon"),round:this._input("ammoBoxRound"),person:this._input("mechanic"),tools:this._input("serviceTools")});},
        changeHull: function(){return this._command("changeHull",{});},
        heliSystemToggle: function(event,target) {
          return this._command("heliSystemToggle",{system:"bombBay",action:target.dataset.mode,person:this._input("firer")});
        },
        craftFitting: function(event,target) {
          const job=target.dataset.job,num=key=>this._input(key,true);
          const fields={
            wings:()=>({size:num("wingSize"),armor:num("wingArmor")}),
            assignWing:()=>({itemId:this._input("wingPart"),side:this._input("wingSide")}),
            camera:()=>({laser:this._checked("mastLaser"),infrared:this._checked("mastInfrared"),intensification:this._checked("mastLight")}),
            observe:()=>Object.fromEntries(["altitude","targetHeight","range","coverDistance","coverHeight"].map(key=>[key,num("mast"+key)])),
            blast:()=>({size:this._input("blastSize"),distance:num("blastRange"),surface:this._checked("blastSurface"),directlyOver:this._checked("blastAbove")}),
            listen:()=>({range:num("noiseRange")}),
            tune:()=>({itemId:this._input("tuningLaser")}),
            charge:()=>({size:this._input("chargeSize"),depth:num("chargeDepth"),proximity:this._checked("chargeProximity"),floating:this._checked("chargeFloat")}),
            torpedo:()=>({type:this._input("torpedoType"),laserId:this._input("torpedoLaser"),highVelocity:this._checked("torpedoFast"),homing:this._checked("torpedoHoming"),
              wireGuided:this._checked("torpedoWire"),proximity:this._checked("torpedoProximity"),compendium:this._checked("torpedoCompendium"),armorPiercing:this._checked("torpedoAP")})
          };
          return this._command("craftFitting",{job,...fields[job]?.()});
        },
        fireNaval: function(event,target) {
          const resetDepth=target.dataset.job==="depth";
          return this._command("fireNaval",{person:this._input("firer"),itemId:this._input("navalWeapon"),resetDepth,
            ...(resetDepth?{depth:this._input("resetDepth",true)}:{range:this._input("chargeRange",true),bearing:this._input("navalHeading",true),modifier:this._input("navalModifier",true)})});
        },
        navalContact: function(event,target) {
          if(target.dataset.job==="steer")return this._command("navalContact",{id:target.dataset.counterId,steer:true,bearing:this._input("wireOrder",true)});
          const distance=this._input("navalContactDistance",true);
          return this._command("navalContact",{id:target.dataset.counterId,depth:distance,distance,discard:target.dataset.job==="discard"});
        },
        detectHazard: function() {return this._command("detectHazard",{hazard:this._input("detectorHazard"),distance:this._input("detectorDistance",true),linked:this.element.querySelector('[data-input="detectorLinked"]')?.checked});},
        ejectAmmunition: function(event,target) {return this._command("ejectAmmunition",{itemId:target.dataset.itemId,person:this._input("firer")});},
        crewAir: function(event,target) {
          const operation=target.dataset.operation;
          return this._command("crewAir",operation==="exposure"
            ?{operation,hazard:this._input("airHazard"),minutes:this._input("airMinutes",true)}:{operation});
        },
        solarCharge: function() {return this._command("service",{operation:"solarCharge",hours:this._input("solarHours",true),sky:this._input("solarSky")});},
        deployStation: function(event,target) {return this._command("deployStation",{itemId:target.dataset.itemId,person:this._input("firer"),setUp:target.dataset.setUp==="true"});},
        deployTurret: function(event,target) {return this._command("deployTurret",{itemId:target.dataset.itemId,person:this._input("firer"),raised:target.dataset.raised==="true"});},
        configureLink: function(event,target) {return this._command("configureLink",{itemId:target.dataset.itemId,aimedWeaponId:target.closest("li").querySelector('[data-link-aimed]')?.value,members:[...target.closest("li").querySelectorAll('[data-link-member]:checked')].map(input=>input.value)});},
        deployEquipmentLink: function(event,target) {return this._command("deployEquipmentLink",{itemId:target.dataset.itemId,person:this._input("firer"),raised:target.dataset.raised==="true"});},
        magazine: function(event,target) {return this._command("magazine",{itemId:target.dataset.itemId,operation:target.dataset.operation,magazineId:target.closest("li").querySelector("[data-magazine-select]")?.value});},
        assign: function() {return this._command("crew",{person:this._input("person"),role:this._input("role")});},
        removeCrew: function(event,target) {return this._command("removeCrew",{person:target.dataset.person});},
        fire: function(event,target) {return this._command("attack",{itemId:target.dataset.itemId,single:target.dataset.single==="true",...salvoInput(this,target),...(target.dataset.single==="true"&&this._input(`round-${target.dataset.itemId}`)?{round:this._input(`round-${target.dataset.itemId}`),roundFor:target.dataset.itemId}:{}),...(target.dataset.raised===undefined?{}:{raised:target.dataset.raised==="true"}),aimedWeaponId:target.closest("li").querySelector('[data-link-aimed]')?.value,person:this._input("firer"),...(this._checked("carryMiss")?{carryMiss:true}:{}),...(this._input("targetType")==="ground"&&this._checked("burstReference")?{burstReference:true}:{}),targetUuid:game.user.targets.first()?.document.uuid,side:this._input("facing"),...aimPart(this._input("targetType"),this),tire:this._input("tire",true)-1,searchlight:this._input("searchlightNumber",true)-1,modifier:this._input("modifier",true),dropMount:this._input("dropMount"),groundX:this._input("groundX",true),groundY:this._input("groundY",true)});},
        automatic: function(event,target) {
          const payload={itemId:target.dataset.itemId,person:this._input("firer"),groundRange:this._input("automaticGroundRange",true)};
          if(target.dataset.timer) {
            const mode=this._input("timerMode");
            payload.timer={mode,...(mode==="delay"?{delay:this._input("timerDelay",true)}:{turn:this._input("timerTurn",true),phase:this._input("timerPhase",true)}),
              shots:this._input("timerLimit")==="empty"?"empty":this._input("timerShots",true)};
          }
          return this._command("automatic",payload);
        },
        damage: function() {return this._command("damage",{side:this._input("facing"),amount:this._input("damage",true)});},
        damageCarrierSide: function() {const carrier=fittedCarrier(this.document.items.contents);if(!carrier)throw new Error("This vehicle has no car-top carrier.");return this._command("damage",{side:this._input("facing"),amount:this._input("damage",true),carrier:carrier.id});},
        tireFire: function(event,target) {return this._command("tireFire",{tire:Number(target.dataset.tire),burning:target.dataset.burning==="true"});},
        wheel: function(event,target) {return this._command("wheel",{tire:Number(target.dataset.tire),present:target.dataset.present==="true"});},
        collision: function() {
          // The border-case rammer confirmation applies to one submission only.
          const rammerBox=this.element.querySelector('[data-input="collisionRammerConfirmed"]'),rammerConfirmed=Boolean(rammerBox?.checked);
          if(rammerBox)rammerBox.checked=false;
          this._controlValues?.set("collisionRammerConfirmed",false);
          // The cleared box changes the plan even if the command is refused.
          this._refreshCollisionPreview();
          return this._command("collision",{...this._collisionSelection(),rammerConfirmed});},
        ditchFall: function() {return this._command("ditchFall",this._ditchSelection());},
        rubbleCollision: function() {return this._command("rubbleCollision",this._rubbleSelection());},
        obstacleCollision: function() {return this._command("obstacleCollision",this._obstacleSelection());},
        removeItem: function(event,target) {return this._command("removeEquipment",{itemId:target.dataset.itemId});}
      }
    };

    static PARTS = {
      record: { template: "systems/ballistic-asphalt/templates/record-sheet.hbs",scrollable:[""] }
    };

    // A ram face's own record would reveal whether it is a decoy (Classic p. 58),
    // and a vehicle weapon's record would name more than its declared port (p. 55),
    // so neither renders for a viewer who cannot inspect its vehicle. A record
    // left open when inspection rights are withdrawn closes instead of refreshing.
    // Only an explicit open by someone Foundry would otherwise let view the record
    // explains the refusal; background refreshes and unviewable records stay silent.
    _canRender(options) {
      const notice=concealmentNotice(this.document,game.user);
      if(notice) {
        if(this.rendered)this.close();
        else if(options?.force&&super._canRender?.(options)!==false)ui.notifications?.warn(notice);
        return false;
      }
      return super._canRender?.(options);
    }

    async close(options={}) {
      this._rememberRecordDrafts();
      // A deleted record has nowhere to save a draft. Trying to would fail and
      // leave the sheet on screen with no way to close it.
      // The same holds for an item whose owner is gone, and for a counter's
      // own record once the counter or its scene is deleted.
      let deleted=false;
      for(let record=this.document;record&&!deleted;record=record.parent)deleted=Boolean(record.id&&record.collection?.has&&!record.collection.has(record.id));
      if(!deleted&&this.isEditable&&this._rulesSupported!==false) {
        const permitted=this._permittedRecordNames();
        if(this._recordDrafts?.changes(path=>foundry.utils.getProperty(this.document,path),name=>permitted.has(name)).conflicts.length){this.element.querySelector("[data-record-conflicts] button")?.focus();throw new Error(game.i18n.localize("BA.Drafts.Resolve"));}
        for(const input of this.element?.querySelectorAll("input[name],select[name],textarea[name]")??[])if(permitted.has(input.name)&&this._recordDrafts?.entries.has(input.name)&&input.checkValidity&&!input.checkValidity()){this._recordInvalidFields??=new Set();this._recordInvalidFields.add(input.name);this._markRecordSaveFailure({});input.reportValidity();throw new Error(game.i18n.localize("BA.Drafts.Invalid"));}
      }
      this._closing=true;
      this._movementPreviewAttempt=undefined;this._movementInputPreviewError=undefined;
      this._recordFocus=null;this._recordSelection=null;
      this._renderGeneration=(this._renderGeneration??0)+1;
      this._controlListeners?.abort();this._recordEarlyListeners?.abort();
      if(this._movementPreviewHook!==undefined){Hooks.off("ballisticAsphaltMovementPreview",this._movementPreviewHook);this._movementPreviewHook=undefined;}
      if(this.document?.uuid&&movementPreviewFeedback(this.document.uuid,{origin:this.id}))clearPreview("Preview closed. Preview again before committing.",{origin:this.id});
      clearCollisionOverlay({origin:this.id});
      for(const [event,id]of this._sceneTargetHooks??[])Hooks.off(event,id);
      this._sceneTargetHooks=undefined;
      for(const [event,id]of this._sceneSourceHooks??[])Hooks.off(event,id);
      this._sceneSourceHooks=undefined;
      for(const [event,id]of this._actionFeedbackHooks??[])Hooks.off(event,id);
      this._actionFeedbackHooks=undefined;
      for(const [event,id]of this._movementAvailabilityHooks??[])Hooks.off(event,id);
      this._movementAvailabilityHooks=undefined;
      for(const [event,id]of this._utilityHelpHooks??[])Hooks.off(event,id);
      this._utilityHelpHooks=undefined;
      for(const [event,id]of this._phaseStatusHooks??[])Hooks.off(event,id);
      this._phaseStatusHooks=undefined;
      try {
        if(!deleted&&this.rendered&&this.isEditable&&this._rulesSupported!==false&&this.form)await this.submit();
        const result=await super.close(options);
        this._lastActionRequest=undefined;this._actionFeedbackAnnounced=undefined;this._actionReportOpenError=false;
        this._sourceChoice=undefined;this._sourceError=undefined;this._sourceErrorKind=undefined;this._sourceKnown=false;this._lastSourceUuid=undefined;
        return result;
      } catch(error) {
        this._closing=false;
        if(this.rendered)await this.render({force:true});
        throw error;
      } finally {this._closing=false;}
    }

    _rememberControls() {
      if(!this.element)return;
      if(this._actionControlsWritable()){
        const values=new Map(this._controlValues??[]);
        for(const input of this.element.querySelectorAll("[data-input]"))if(!input.matches(":disabled"))values.set(input.dataset.input,input.type==="checkbox"?input.checked:input.value);
        // An obstacle choice records the player's intent, not the rendered
        // default: it is remembered only once chosen by hand (`_obstacleChosen`,
        // the empty option included, or cleared because that choice is no
        // longer offered), and forgotten when no obstacle is offered.
        const choice=this.element.querySelector?.('[data-input="obstacleRegion"]');
        if(choice?choice.dataset?.clearMissing!==undefined:this.document?.type==="driver"){
          if(!offersObstacle(choice))this._forgetObstacleChoice(values);
          else if(this._obstacleChosen)values.set("obstacleRegion",choice.value);
          else values.delete("obstacleRegion");
        }
        // The takeoff angle starts from the ramp marker under the counter and
        // follows it until the GM types their own value (`_jumpAngleEdited`).
        if(!this._jumpAngleEdited)values.delete("jumpAngle");
        this._controlValues=values;
      }
      this._detailsState=new Map([...this.element.querySelectorAll("details")].map(details=>[detailsStateKey(details),details.open]).filter(([key])=>Boolean(key)));
    }
    _forgetObstacleChoice(values=this._controlValues) {values?.delete("obstacleRegion");this._obstacleChosen=this._obstacleLost=false;}
    _actionControlsWritable() {
      if(!this.isEditable||this._rulesSupported===false||this.document?.testUserPermission?.(game.user,"OWNER")===false)return false;
      try{validateRulesContext(this.document?.system?.rules);return true;}catch{return false;}
    }
    _projectActionControls(rendered) {
      const writable=this._actionControlsWritable();
      for(const input of this.element.querySelectorAll("[data-input]")){
        if(!input.id)input.id=`${this.id}-action-${input.dataset.input}`;
        // This choice is an action draft, not saved Actor state. Its seeded
        // cached option must never become the unavailable view's true default.
        if(!rendered.has(input))rendered.set(input,input.dataset.input==="personalInjuryKind"?PERSONAL_INJURY_DEFAULT:input.type==="checkbox"?input.checked:input.value);
        const available=writable&&!input.matches(":disabled");
        // With no obstacle offered there is nothing to keep or call lost.
        if(available&&input.dataset.input==="obstacleRegion"&&input.dataset.clearMissing!==undefined&&!offersObstacle(input)){this._forgetObstacleChoice();continue;}
        const value=available?this._controlValues?.get(input.dataset.input):rendered.get(input);
        // A chosen spare or obstacle that is no longer offered clears the
        // choice rather than silently becoming another one.
        if(available&&(input.dataset.reloadSpare||input.dataset.clearMissing!==undefined)&&value!==undefined&&![...input.options].some(option=>option.value===value)){
          input.value="";this._controlValues.set(input.dataset.input,"");
          // A pick-up then says the obstacle the player chose is gone, until
          // they choose again; only a hand-made choice is ever remembered.
          if(input.dataset.input==="obstacleRegion")this._obstacleLost=true;
          continue;
        }
        if(value!==undefined){if(input.type==="checkbox"){if(input.checked!==Boolean(value))input.checked=value;}else if((input.tagName!=="SELECT"||[...input.options].some(option=>option.value===value))&&input.value!==String(value))input.value=value;}
      }
      this._restoreDetails(this.element);
      this._refreshPersonalInjuryKind();
    }
    _refreshPersonalInjuryKind() {
      const select=this.element?.querySelector('[data-input="personalInjuryKind"]'),note=this.element?.querySelector('[data-personal-injury-kind-label]');if(!select||!note)return;
      const option=select.selectedOptions?.[0],label=option?.textContent?.trim();
      const text=label&&PERSONAL_INJURY_KINDS.some(row=>row.value===option.value)?`Selected injury kind: ${label}`:"Choose an injury kind.";
      if(note.textContent!==text)note.textContent=text;
    }
    _bindActionControlDrafts(options) {
      for(const input of this.element.querySelectorAll("[data-input]")){
        // Choosing an obstacle by hand, the empty option included, is the
        // player's choice and ends the "no longer offered" notice.
        const remember=()=>{this._recordSelection=null;if(input.dataset.input==="jumpAngle")this._jumpAngleEdited=true;if(input.dataset.input==="obstacleRegion"){this._obstacleLost=false;this._obstacleChosen=true;}this._rememberControls();if(input.dataset.input==="personalInjuryKind")this._refreshPersonalInjuryKind();};
        input.addEventListener("input",remember,options);if(input.dataset.input==="personalInjuryKind")input.addEventListener("change",remember,options);
      }
      for(const details of this.element.querySelectorAll("details")){const key=detailsStateKey(details);if(key)details.addEventListener("toggle",()=>this._detailsState.set(key,details.open),options);}
    }

    _reloadInputPair(itemId) {
      return {input:[...this.element?.querySelectorAll("[data-reload-spare]")??[]].find(input=>input.dataset.reloadSpare===itemId),notice:[...this.element?.querySelectorAll("[data-reload-error]")??[]].find(notice=>notice.dataset.reloadError===itemId)};
    }
    _refreshReloadErrors() {
      const writable=this._actionControlsWritable();
      for(const input of this.element?.querySelectorAll("[data-reload-spare]")??[]) {
        const {notice}=this._reloadInputPair(input.dataset.reloadSpare);if(!notice)continue;
        if(!notice.id)notice.id=`${this.id}-reload-${input.dataset.reloadSpare}-error`;
        const described=new Set((input.getAttribute("aria-describedby")??"").split(/\s+/).filter(Boolean));
        if(!described.has(notice.id)){described.add(notice.id);input.setAttribute("aria-describedby",[...described].join(" "));}
        const message=writable&&!input.matches(":disabled")?this._reloadInputErrors?.get(input.dataset.reloadSpare)??"":"";
        if(notice.textContent!==message)notice.textContent=message;
        if(message)input.setAttribute("aria-invalid","true");else input.removeAttribute("aria-invalid");
      }
    }
    // Campaign service: explains the current selection's refusal on the
    // Attempt service button. View-only; the command stays enabled.
    _refreshServiceAvailability() {
      const help=this.element?.querySelector("[data-service-unavailable]"),button=this.element?.querySelector('[data-action="service"]');
      if(!help||!button)return;
      const document=this.document,selection=Object.fromEntries(Object.entries(SERVICE_INPUTS).map(([key,input])=>[key,this._input(input)]));
      selection.newHour=this._checked(SERVICE_NEW_HOUR);
      const state=encounter(),text=serviceAvailabilityText({vehicle:document,user:game.user,active:state.active,encounterRules:state.rules,selection,actors:game.actors,resolveUuid:uuid=>foundry.utils.fromUuidSync(uuid),designFor:(items,options)=>designFor(document,items,options),publications:worldPublications()});
      if(help.textContent!==text)help.textContent=text;
      help.hidden=!text;
      if(text)button.setAttribute("aria-describedby",help.id);else button.removeAttribute("aria-describedby");
    }
    // GM encounter controls: the phase advance depends on every participant,
    // whose records can change without rendering this sheet, so the panel
    // re-checks every sentence when one of its controls gains focus or the
    // pointer. Sentences sit below the buttons, so showing or hiding one never
    // moves a button under the pointer. View-only; the commands stay enabled
    // and the services stay authoritative.
    _gmEncounterSources() {
      return {actors:game.actors,scenes:game.scenes?.contents??[canvas.scene].filter(Boolean),viewed:canvas.scene??null,resolve:uuid=>foundry.utils.fromUuidSync(uuid)};
    }
    // GM recovery controls for a phase end that stopped part-way.
    _phaseEndRecovery(state) {return phaseEndRecoveryControls(state,game.user);}
    _gmEncounterHelp(state=encounter()) {
      if(this._rulesSupported===false)return {};
      return gmEncounterHelpContext({sheetId:this.id,user:game.user,state,...this._gmEncounterSources()});
    }
    _refreshGmEncounterHelp(action) {
      const help=this.element?.querySelector(`[data-gm-encounter-unavailable="${action}"]`),button=this.element?.querySelector(`[data-action="${action}"]`);
      if(!help||!button)return;
      const text=this._rulesSupported===false?"":gmEncounterControlText(action,{user:game.user,state:encounter(),...this._gmEncounterSources()});
      if(help.textContent!==text)help.textContent=text;
      help.hidden=!text;
      if(text)button.setAttribute("aria-describedby",help.id);else button.removeAttribute("aria-describedby");
    }
    _bindGmEncounterHelp(options) {
      const actions=[...this.element?.querySelectorAll("[data-gm-encounter-unavailable]")??[]].map(help=>help.dataset.gmEncounterUnavailable);
      const refresh=()=>{for(const action of actions)this._refreshGmEncounterHelp(action);};
      for(const action of actions) {
        const button=this.element.querySelector(`[data-action="${action}"]`);
        button?.addEventListener("focus",refresh,options);button?.addEventListener("pointerenter",refresh,options);
      }
    }
    _bindServiceAvailability(options) {
      if(!this.element?.querySelector("[data-service-unavailable]"))return;
      this._refreshServiceAvailability();
      const refresh=()=>this._refreshServiceAvailability();
      for(const key of [...Object.values(SERVICE_INPUTS),SERVICE_NEW_HOUR])for(const input of this.element.querySelectorAll(`[data-input="${key}"]`)){input.addEventListener("input",refresh,options);input.addEventListener("change",refresh,options);}
      // Records outside this sheet (the mechanic) can change without a render.
      this.element.querySelector('[data-action="service"]')?.addEventListener("focus",refresh,options);
    }
    // Campaign weapon and accessory purchases: explain the current selection's
    // refusal on its Buy button. View-only; the buttons keep their behavior.
    _refreshPurchaseAvailability() {
      const helps=[...this.element?.querySelectorAll("[data-purchase-unavailable]")??[]];
      if(!helps.length)return;
      const document=this.document,selection=Object.fromEntries(Object.entries(PURCHASE_INPUTS).map(([key,input])=>[key,this._input(input)]));
      selection.sidecar=this._checked("purchaseSidecar");
      const texts=purchaseAvailabilityText({vehicle:document,user:game.user,state:encounter(),selection,actors:game.actors,resolveUuid:uuid=>foundry.utils.fromUuidSync(uuid),designFor:items=>designFor(document,items),accessoryPart:payload=>accessoryPurchasePart(document,payload),accessoryQuote:part=>accessoryPurchaseQuote(document,part)});
      for(const help of helps) {
        const kind=help.dataset.purchaseUnavailable,text=texts[kind]??"",button=this.element.querySelector(`[data-action="${PURCHASE_ACTIONS[kind]}"]`);
        if(help.textContent!==text)help.textContent=text;
        help.hidden=!text;
        if(!button)continue;
        if(text)button.setAttribute("aria-describedby",help.id);else button.removeAttribute("aria-describedby");
      }
    }
    // Bound after the equipment filter, so a filtered preset change is seen.
    _bindPurchaseAvailability(options) {
      if(!this.element?.querySelector("[data-purchase-unavailable]"))return;
      this._refreshPurchaseAvailability();
      const refresh=()=>this._refreshPurchaseAvailability();
      for(const key of [...Object.values(PURCHASE_INPUTS),"purchaseSidecar","equipmentSearch","equipmentType"])for(const input of this.element.querySelectorAll(`[data-input="${key}"]`)){input.addEventListener("input",refresh,options);input.addEventListener("change",refresh,options);}
      // Records outside this sheet (the mechanic) can change without a render.
      for(const action of Object.values(PURCHASE_ACTIONS))this.element.querySelector(`[data-action="${action}"]`)?.addEventListener("focus",refresh,options);
    }
    // Attempt first aid: explains the current helper and contact selection's
    // refusal. View-only; the command stays enabled.
    _refreshFirstAidAvailability() {
      const help=this.element?.querySelector("[data-first-aid-unavailable]"),button=this.element?.querySelector('[data-action="firstAid"]');
      if(!help||!button)return;
      const text=firstAidAvailabilityText({patient:this.document,helperId:this._input(FIRST_AID_INPUTS.helper),inContact:this.element.querySelector(`[data-input="${FIRST_AID_INPUTS.contact}"]`)?.checked===true,state:encounter(),actors:game.actors});
      if(help.textContent!==text)help.textContent=text;
      help.hidden=!text;
      if(text)button.setAttribute("aria-describedby",help.id);else button.removeAttribute("aria-describedby");
    }
    _bindFirstAidAvailability(options) {
      if(!this.element?.querySelector("[data-first-aid-unavailable]"))return;
      this._refreshFirstAidAvailability();
      const refresh=()=>this._refreshFirstAidAvailability();
      for(const key of Object.values(FIRST_AID_INPUTS))for(const input of this.element.querySelectorAll(`[data-input="${key}"]`)){input.addEventListener("input",refresh,options);input.addEventListener("change",refresh,options);}
      // The helper's own record can change without a render of this sheet.
      this.element.querySelector('[data-action="firstAid"]')?.addEventListener("focus",refresh,options);
    }
    _bindReloadInputs(options) {
      this._refreshReloadErrors();
      for(const input of this.element?.querySelectorAll("[data-reload-spare]")??[])input.addEventListener("input",()=>{this._reloadInputErrors?.delete(input.dataset.reloadSpare);this._refreshReloadErrors();},options);
    }
    _validateReloadInput(action,payload) {
      if(action!=="reloadPersonal")return;
      const {input}=this._reloadInputPair(payload.itemId);
      const unavailable=!this._actionControlsWritable()||!input||input.isConnected===false||input.matches(":disabled");
      const eligible=personalReloadSpares(this.document.items?.contents??[],this.document.items?.get(payload.itemId));
      const selectedAvailable=!unavailable&&input.value&&[...input.options].some(option=>option.value===input.value&&!option.disabled)&&eligible.some(item=>item.id===input.value);
      const message=unavailable?"Loaded spare: this control is unavailable. Reopen the editable character before trying again.":!selectedAvailable||input.value!==payload.clipId?"Loaded spare: choose an available spare before starting the reload. Choose again if your previous spare became unavailable.":null;
      if(!message){this._reloadInputErrors?.delete(payload.itemId);this._refreshReloadErrors();return;}
      if(!unavailable&&!selectedAvailable){input.value="";this._controlValues??=new Map();this._controlValues.set(input.dataset.input,"");}
      this._reloadInputErrors??=new Map();this._reloadInputErrors.set(payload.itemId,message);this._refreshReloadErrors();
      throw Object.assign(new Error(message),{code:"spare-input",itemId:payload.itemId});
    }

    _rememberRecordDrafts() {
      if(!this.element||!this.isEditable||this._rulesSupported===false)return;
      this._recordDrafts??=new RecordDrafts();
      for(const input of this.element.querySelectorAll("input[name],select[name],textarea[name]")) {
        // A queued write can resume after core replaces the part but before
        // _onRender projects local drafts. Raw saved markup is not user intent.
        if(!this._recordRenderedControls?.has(input)||input.disabled||input.closest("fieldset[disabled]"))continue;
        const value=input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value;
        if(this._renderedRecordValues?.has(input.name)&&(this._recordDrafts.entries.has(input.name)||this._recordDrafts.pending.has(input.name)||!Object.is(value,this._renderedRecordValues.get(input.name))))this._recordDrafts.remember(input.name,value,this._recordBaselines.get(input.name));
      }
    }

    _permittedRecordNames(root=this.element) {
      return new Set(this.isEditable&&this._rulesSupported!==false?[...root?.querySelectorAll("input[name],select[name],textarea[name]")??[]].filter(input=>!input.disabled&&!input.closest("fieldset[disabled]")).map(input=>input.name):[]);
    }

    _projectRecordInput(input) {
      const saved=foundry.utils.getProperty(this.document,input.name),draft=this.isEditable&&this._rulesSupported!==false&&!input.disabled&&!input.closest("fieldset[disabled]")?this._recordDrafts.project(input.name,saved):{value:saved,conflict:false};
      this._recordBaselines.set(input.name,saved);
      if(input.type==="checkbox")input.checked=Boolean(draft.value);
      else if(draft.value!==undefined)input.value=draft.value??"";
      this._renderedRecordValues.set(input.name,input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value);
      this._recordRenderedControls.add(input);return {saved,draft};
    }

    _onRecordInput(input) {
      this._rememberRecordDrafts();this._recordSelection=null;this._recordInvalidFields?.delete(input.name);
      if(input.dataset.recordSaveInvalid){input.removeAttribute("aria-invalid");delete input.dataset.recordSaveInvalid;}
      if(this._recordSaveErrors?.has(input.name))this._refreshRecordSaveRecovery();
    }

    async _preRender(context,options) {
      this._rememberControls();this._rememberRecordDrafts();
      return super._preRender(context,options);
    }

    _preSyncPartState(partId,newElement,priorElement,state) {
      // Foundry restores focus during part replacement, before _onRender. IDs
      // must already exist in the replacement markup at that boundary.
      assignRecordFocusIds(priorElement,this.id);assignRecordFocusIds(newElement,this.id);
      super._preSyncPartState(partId,newElement,priorElement,state);
      const focus=priorElement.ownerDocument.activeElement;
      if(priorElement.contains(focus)&&["resolveRecordDraft","restoreRecordField","retryRecordSave"].includes(focus.dataset.action))state.recordFocusField=focus.dataset.field;
      if(priorElement.contains(focus)&&Number.isInteger(focus.selectionStart))state.recordSelection={start:focus.selectionStart,end:focus.selectionEnd,direction:focus.selectionDirection,scrollTop:focus.scrollTop,scrollLeft:focus.scrollLeft};
    }

    _restoreDetails(root) {
      this._detailsState??=new Map();
      for(const details of root.querySelectorAll("details")){const key=detailsStateKey(details);if(key&&this._detailsState.has(key))details.open=this._detailsState.get(key);}
    }

    _syncPartState(partId,newElement,priorElement,state) {
      // Sections reopen before Foundry puts the scroll position back. Opened
      // afterwards, each one above the reader's place moves the page down by
      // its own height on every re-render.
      this._restoreDetails(newElement);
      super._syncPartState(partId,newElement,priorElement,state);
      this._recordSelection=state.recordSelection?{selector:state.focus,...state.recordSelection}:null;
      this._recordFocus=state.focus?{selector:state.focus,field:state.recordFocusField,expected:newElement.ownerDocument.activeElement}:null;
    }

    _restoreRecordFocus() {
      const pending=this._recordFocus;this._recordFocus=null;
      const dom=this.element.ownerDocument,active=dom?.activeElement;
      // When focus recovery yields to a newer connected control, its current
      // text selection wins too, including when it is the replacement target.
      if(pending?.selector&&active&&active!==dom.body&&active!==pending.expected&&active.isConnected)this._recordSelection=null;
      restoreRecordFocus(this.element,pending);
    }

    _restoreRecordSelection({namedOnly=false,deferIfInactive=false}={}) {
      const selection=this._recordSelection;if(!selection?.selector)return;
      const input=this.element.querySelector(selection.selector);
      if(namedOnly&&!input?.name)return;
      if(deferIfInactive&&input&&this.element.ownerDocument.activeElement!==input)return;
      this._recordSelection=null;
      if(input&&this.element.ownerDocument.activeElement===input)try{
        input.setSelectionRange(selection.start,selection.end,selection.direction);
        for(const axis of ["scrollTop","scrollLeft"])if(Number.isFinite(selection[axis]))input[axis]=selection[axis];
      }catch{/* Number/select controls do not expose text selection. */}
    }

    _processFormData(event,form,formData) {
      validateRulesContext(this.document.system.rules);
      this._rememberRecordDrafts();
      const permitted=this._permittedRecordNames(form),{changes,conflicts}=(this._recordDrafts??=new RecordDrafts()).changes(path=>foundry.utils.getProperty(this.document,path),name=>permitted.has(name));
      if(conflicts.length)throw new Error(game.i18n.localize("BA.Drafts.Resolve"));
      // Submit only changed, currently permitted form controls. A stale form must
      // never resubmit untouched fields over a remote document update.
      return super._processFormData(event,form,{object:Object.fromEntries(Object.entries(changes).filter(([name])=>permitted.has(name)&&Object.hasOwn(formData.object,name)))});
    }

    _prepareSubmitData(event,form,formData,updateData) {
      try{return super._prepareSubmitData(event,form,formData,updateData);}
      catch(error){this._markRecordSaveFailure(error,Object.fromEntries([...this._recordDrafts?.entries??[]].map(([name,draft])=>[name,draft.value])));throw error;}
    }

    _markRecordSaveFailure(error,attempted={}) {
      this._recordSaveErrors??=new Set();this._recordInvalidFields??=new Set();
      for(const name of this._recordDrafts?.entries.keys()??[])this._recordSaveErrors.add(name);
      // Validation errors expose field paths. Never parse messages or serialize
      // their potentially sensitive invalidValue/stack into the sheet.
      for(const name of Object.keys(error.getAllFailures?.()??{}))if(Object.hasOwn(attempted,name)&&Object.is(this._recordDrafts?.entries.get(name)?.value,attempted[name]))this._recordInvalidFields.add(name);
      this._refreshRecordSaveRecovery();
    }

    _refreshRecordSaveRecovery() {
      if(!this.element||!this.rendered||this._closing)return;
      this._recordSaveErrors??=new Set();
      for(const name of this._recordSaveErrors)if(!this._recordDrafts?.entries.has(name)){this._recordSaveErrors.delete(name);this._recordInvalidFields?.delete(name);}
      const notice=this.element.querySelector("[data-record-save-errors]"),status=this.element.querySelector("[data-record-save-status]");
      if(!notice||!status)return;
      const dom=this.element.ownerDocument,active=dom.activeElement,editable=this.isEditable&&this._rulesSupported!==false;
      const focus=notice.contains(active)&&active.id?{selector:`#${CSS.escape(active.id)}`,field:active.dataset.field,expected:dom.body}:null;
      const hadErrors=this._recordHadSaveErrors||notice.childElementCount>0,inputs=[...this.element.querySelectorAll("input[name],select[name],textarea[name]")];
      notice.replaceChildren();
      for(const input of inputs){const ownId=`${this.id}-save-error-${input.name}`,description=(input.getAttribute("aria-describedby")??"").split(/\s+/).filter(id=>id&&id!==ownId);if(description.length)input.setAttribute("aria-describedby",description.join(" "));else input.removeAttribute("aria-describedby");if(input.dataset.recordSaveInvalid){input.removeAttribute("aria-invalid");delete input.dataset.recordSaveInvalid;}}
      const failed=editable?inputs.filter(input=>!input.matches(":disabled")&&this._recordSaveErrors.has(input.name)):[];
      this._recordHadSaveErrors=failed.length>0;
      for(const input of failed) {
        const row=dom.createElement("div"),text=dom.createElement("p"),button=dom.createElement("button"),group=input.closest("fieldset")?.querySelector(":scope > legend")?.textContent.trim(),labelElement=input.closest("label"),label=labelElement?.querySelector(":scope > span")?.textContent.trim()||[...labelElement?.childNodes??[]].filter(node=>node.nodeType===3).map(node=>node.textContent).join(" ").trim()||input.name;
        text.id=`${this.id}-save-error-${input.name}`;text.textContent=game.i18n.format("BA.Drafts.SaveField",{field:group?`${group}: ${label}`:label,saved:String(foundry.utils.getProperty(this.document,input.name)??""),draft:String(input.type==="checkbox"?input.checked:input.value)});
        input.setAttribute("aria-describedby",[input.getAttribute("aria-describedby"),text.id].filter(Boolean).join(" "));
        if(this._recordInvalidFields?.has(input.name)&&input.getAttribute("aria-invalid")!=="true"){input.setAttribute("aria-invalid","true");input.dataset.recordSaveInvalid="true";}
        button.type="button";button.dataset.action="restoreRecordField";button.dataset.field=input.name;button.disabled=Boolean(this._recordSavePending);button.textContent=game.i18n.localize("BA.Drafts.UseSaved");button.setAttribute("aria-describedby",text.id);row.append(text,button);notice.append(row);
      }
      if(failed.length){const retry=dom.createElement("button");retry.type="button";retry.dataset.action="retryRecordSave";retry.dataset.field=failed[0].name;retry.disabled=Boolean(this._recordSavePending);retry.textContent=game.i18n.localize("BA.Drafts.Retry");notice.append(retry);}
      const message=failed.length?game.i18n.localize(this._recordSavePending?"BA.Drafts.Saving":"BA.Drafts.SaveFailed"):editable&&!this._recordSaveErrors.size&&this._recordSaveStatus?game.i18n.localize("BA.Drafts.Resolved"):"";
      // Full values stay outside the live region. Suppress unchanged notices
      // when Foundry replaces the part during a synchronized render.
      status.setAttribute("aria-live",message===this._recordSaveStatus?"off":"polite");if(status.textContent!==message)status.textContent=message;this._recordSaveStatus=message;
      assignRecordFocusIds(this.element,this.id);
      restoreRecordFocus(this.element,focus);
      if((failed.length||hadErrors)&&active&&this.element.contains(active)){const port=this.element.querySelector(".record-body"),a=active.getBoundingClientRect(),p=port?.getBoundingClientRect();if(p&&(a.top<p.top||a.bottom>p.bottom))active.scrollIntoView({block:"nearest"});}
    }

    async _processSubmitData(event,form,submitData,options={}) {
      const save=async()=>{
        if(!this.isEditable||this._rulesSupported===false)return {};
        validateRulesContext(this.document.system.rules);this._rememberRecordDrafts();
        const read=path=>foundry.utils.getProperty(this.document,path),drafts=this._recordDrafts??=new RecordDrafts(),controls=this.element??form,permitted=this._permittedRecordNames(controls),{changes,conflicts}=drafts.changes(read,name=>permitted.has(name));
        if(conflicts.length)throw new Error(game.i18n.localize("BA.Drafts.Resolve"));
        const submitted=Object.fromEntries(Object.entries(changes).filter(([name])=>permitted.has(name)));
        if(!Object.keys(submitted).length)return {};
        try{const patch=foundry.utils.expandObject(submitted);
        if(this.document.type==="vehicle"&&!this.document.system.initialized)setCraftWheels(this.document.system.design,patch.system?.design);
        this.document.validate?.({changes:patch,clean:{addTypes:true,copy:false},fallback:false});
        const canonical=Object.fromEntries(Object.keys(submitted).map(name=>[name,foundry.utils.getProperty(patch,name)]));drafts.begin(submitted,canonical);
        const result=await super._processSubmitData(event,form,patch,options);drafts.acknowledge(submitted,read,canonical);for(const [name,value]of Object.entries(canonical))if(Object.is(read(name),value)){this._recordBaselines?.set(name,value);const input=[...controls.querySelectorAll("input[name],select[name],textarea[name]")].find(input=>input.name===name);if(input){const current=input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value;if(Object.is(current,submitted[name]))this._renderedRecordValues?.set(name,current);}}if(Object.entries(canonical).some(([name,value])=>!Object.is(read(name),value)))throw new Error(game.i18n.localize("BA.Drafts.NotSaved"));return result;}
        catch(error){drafts.fail(submitted);this._markRecordSaveFailure(error,submitted);throw error;}
      };
      this._recordSavePending=(this._recordSavePending??0)+1;this._refreshRecordSaveRecovery();
      const result=(this._recordSave??Promise.resolve()).catch(()=>{}).then(save).catch(error=>{this._markRecordSaveFailure(error);throw error;}).finally(()=>{this._recordSavePending--;this._refreshRecordSaveRecovery();});this._recordSave=result;return result;
    }

    _onChangeForm(formConfig,event) {
      if(event.target?.matches?.("[data-scene-source]"))return;
      this._rememberControls();
      if(event.target?.matches?.("[data-input], [data-magazine-select], [data-scene-target], [data-sweep-candidate]"))return;
      return super._onChangeForm(formConfig,event);
    }

    _sceneTargetState() {
      const view=globalThis.canvas,user=globalThis.game?.user;
      return {ready:Boolean(view?.ready&&view.scene?.id&&view.tokens),sceneId:view?.scene?.id,
        tokens:view?.tokens?.placeables??[],targeted:[...(user?.targets??[])],isGM:Boolean(user?.isGM),
        displayModes:globalThis.CONST?.TOKEN_DISPLAY_MODES??{}};
    }

    _sceneSourceState() {
      let supported=this._rulesSupported!==false;try{validateRulesContext(this.document?.system?.rules);}catch{supported=false;}
      return {...this._sceneTargetState(),actorUuid:this.document?.uuid,boundUuid:this.document?.token?.uuid,choice:this._sourceChoice,grid:globalThis.canvas?.scene?.grid,
        permitted:Boolean(this.isEditable&&supported&&this.document?.testUserPermission?.(game.user,"OWNER"))};
    }
    _usesSceneSource(action) {return this.document?.type==="vehicle"&&["move","attack","collision","cycleBladePass","ejectPods","obstacleCollision","ditchFall","rubbleCollision","evenOut","crash","continueSpecial","operateSearchlight","detonateMines","detonateBomb","areaSweep","fireGrenadeLauncher"].includes(action);}
    // Fixed obstacles on the selected source counter's scene and level. When
    // none is listed the control is disabled with the command's own refusal;
    // the help repeats the refusals the command gives before any dice.
    _fixedObstacleView() {
      const ids={helpId:`${this.id}-obstacle-help`,statusId:`${this.id}-obstacle-status`,previewId:`${this.id}-obstacle-preview`};
      let token=null;
      try{const uuid=this._tokenUuid();token=uuid?foundry.utils.fromUuidSync(uuid):null;}catch{token=null;}
      let view={options:[],available:false,status:"Choose your counter on this scene to list its fixed obstacles."};
      if(token?.parent)try{view=fixedObstacleChoices(collisionRegionSources(token.parent,token));}catch(error){view={options:[],available:false,status:`Fixed obstacles could not be read: ${error.message}`};}
      const notes=["Head-on: the obstacle's damage modifier (DM) is the one set on its Region, 1 unless the GM set another; it sets the vehicle's Temporary Speed if the obstacle is destroyed.",`Sideswipe: ${SIDESWIPE_SIDE_REQUIRED}`];
      if((view.options??[]).some(option=>option.unbreakable))notes.push("Crash barrier: it never breaks, so no DM is used; the vehicle takes half its crash damage.");
      if(this.document?.system?.speed===0)notes.push(STATIONARY_VEHICLE);
      if(ramplateAtContact(this.document?.items?.contents??[],"front"))notes.push("Front head-on: the working front ram plate doubles the damage to the obstacle and halves the vehicle's.");
      notes.push(...(view.unsupported??[]).map(reason=>`Not usable: ${reason}`));
      return {...ids,...view,sceneId:token?.parent?.id??null,notes};
    }
    // Ditch Regions the selected counter could fall into (Classic p. 24). The
    // command gives the reason when this speed and width do not make a fall.
    _ditchFallView() {
      const ids={helpId:`${this.id}-ditch-help`,statusId:`${this.id}-ditch-status`,previewId:`${this.id}-ditch-preview`};
      let token=null;
      try{const uuid=this._tokenUuid();token=uuid?foundry.utils.fromUuidSync(uuid):null;}catch{token=null;}
      let view={options:[],available:false,status:"Choose your counter on this scene to list its ditches."};
      if(token?.parent)try{view=ditchFallChoices(terrainRegionSources(token.parent,token));}catch(error){view={options:[],available:false,status:`Ditches could not be read: ${error.message}`};}
      const notes=["A vehicle under 25 mph at a 2–4 ft ditch, or at any speed at a ditch over 4 ft without a ramp, falls in; it hits the far wall head-on with its leading face."];
      if(this.document?.system?.speed===0)notes.push(STATIONARY_DITCH);
      notes.push(...(view.unsupported??[]).map(reason=>`Not usable: ${reason}`));
      return {...ids,...view,sceneId:token?.parent?.id??null,notes};
    }
    // Rubble Regions the selected counter's forced movement may have reached
    // (Classic p. 37, #13): an immovable object that never breaks.
    _rubbleCollisionView() {
      const ids={helpId:`${this.id}-rubble-help`,statusId:`${this.id}-rubble-status`,previewId:`${this.id}-rubble-preview`};
      let token=null;
      try{const uuid=this._tokenUuid();token=uuid?foundry.utils.fromUuidSync(uuid):null;}catch{token=null;}
      let view={options:[],available:false,status:"Choose your counter on this scene to list its rubble."};
      if(token?.parent)try{view=rubbleChoices(collisionRegionSources(token.parent,token));}catch(error){view={options:[],available:false,status:`Rubble could not be read: ${error.message}`};}
      const notes=["Vehicles cannot enter rubble: forced movement stops at its edge. The rubble never breaks, so the vehicle takes all the ram damage it gives; a Head-On stops it.",`Sideswipe: ${RUBBLE_SIDESWIPE_SIDE}`];
      if(this.document?.system?.speed===0)notes.push(STATIONARY_RUBBLE);
      if(ramplateAtContact(this.document?.items?.contents??[],"front"))notes.push(`Front impact: ${RAMPLATE_NOT_AUTOMATED}`);
      notes.push(...(view.unsupported??[]).map(reason=>`Not usable: ${reason}`));
      return {...ids,...view,sceneId:token?.parent?.id??null,notes};
    }
    _sourcePresentation() {
      const view=sceneSourceView(this._sceneSourceState());
      if(view.uuid&&this._sourceErrorKind==="source-unavailable"){this._sourceError=undefined;this._sourceErrorKind=undefined;}
      return {...view,invalid:Boolean(this._sourceError),status:this._sourceError&&this._sourceError!==view.status?`${this._sourceError} ${view.status}`:view.status};
    }
    _requireSourceCounter(expectedUuid,{request}={}) {
      if(request&&this._lastActionRequest!==request)return requireSceneSource(this._sceneSourceState(),expectedUuid);
      this._sourceError=undefined;this._sourceErrorKind=undefined;
      try{const uuid=requireSceneSource(this._sceneSourceState(),expectedUuid);this._refreshSceneSources();return uuid;}
      catch(error){this._sourceError=error.message;this._sourceErrorKind=error.code;this._refreshSceneSources();if(movementPreviewFeedback(this.document?.uuid,{origin:this.id}))clearPreview("Source counter unavailable. Choose a counter and preview again.",{origin:this.id});this._refreshMovementPreview();if(!request){const select=this.element?.querySelector("[data-scene-source]");this._focusErrorControl(select&&!select.disabled?select:this.element?.querySelector("[data-scene-source-status]"));}throw error;}
    }

    _movementPreviewText() {
      const permitted=this.isEditable&&this._rulesSupported!==false&&this.document?.testUserPermission?.(game.user,"OWNER")!==false;
      if(!permitted)return "Movement preview is unavailable for this record.";
      try{validateRulesContext(this.document?.system?.rules);}catch{return "Movement preview is unavailable for this record.";}
      if(this._movementInputPreviewError?.attempt===this._movementPreviewAttempt&&this._movementInputPreviewError)return movementPreviewText({status:"rejected",message:this._movementInputPreviewError.message});
      if(this.document?.type==="vehicle"&&!this._tokenUuid())return `${sceneSourceView(this._sceneSourceState()).status} No movement preview available.`;
      const feedback=this.document?.uuid?movementPreviewFeedback(this.document.uuid,{tokenUuid:this._tokenUuid(),origin:this.id}):null;
      if(feedback?.status==="ready"&&(!globalThis.canvas?.ready||canvas.scene?.id!==feedback.sceneId))return "Open the vehicle's scene and preview again.";
      return movementPreviewText(feedback);
    }
    _tripMassInput() {
      const input=this.element?.querySelector('[data-input="tripMass"]');if(!input||input.matches(":disabled"))return;
      const mass=Number(input.value);
      this._tripMassError=input.value.trim()&&Number.isSafeInteger(mass)&&mass>0?"":"Enter a whole number of pounds greater than zero.";
      this._refreshTripMassError();
      if(this._tripMassError){input.focus();return;}
      return mass;
    }
    _refreshTripMassError() {
      const input=this.element?.querySelector('[data-input="tripMass"]'),error=this.element?.querySelector("[data-trip-input-error]");if(!input)return;
      if(input.matches(":disabled"))this._tripMassError="";
      if(this._tripMassError)input.setAttribute("aria-invalid","true");else input.removeAttribute("aria-invalid");
      if(error&&error.textContent!==(this._tripMassError??""))error.textContent=this._tripMassError??"";
    }
    _bindTripMass(options) {
      const input=this.element?.querySelector('[data-input="tripMass"]');if(!input)return;
      this._refreshTripMassError();input.addEventListener("input",()=>{this._tripMassError="";this._refreshTripMassError();this._controlValues??=new Map();this._controlValues.set("tripMass",input.value);},options);
    }
    _refreshMovementPreview() {
      const status=this.element?.querySelector("[data-movement-preview]");if(!status)return;
      const text=this._movementPreviewText();if(status.textContent!==text)status.textContent=text;
    }
    _bindMovementPreview(options) {
      if(!this.element?.querySelector("[data-movement-preview]"))return;
      this._refreshMovementPreview();
      this.element.addEventListener("input",event=>{
        const key=event.target?.dataset?.input;
        if(event.target?.name||["maneuver","distance","angle","drift","skid","road"].includes(key)){this._movementPreviewAttempt=undefined;this._movementInputPreviewError=undefined;if(movementPreviewFeedback(this.document?.uuid,{origin:this.id}))clearPreview("Movement choices changed. Preview again.",{origin:this.id});this._refreshMovementPreview();}
      },options);
      if(this._movementPreviewHook===undefined)this._movementPreviewHook=Hooks.on("ballisticAsphaltMovementPreview",()=>{if(!this._closing&&this.rendered)this._refreshMovementPreview();});
    }

    _refreshSceneTargets() {
      const select=this.element?.querySelector("[data-scene-target]");if(!select)return;
      const focused=select.ownerDocument.activeElement===select;
      const view=sceneTargetView(this._sceneTargetState()),signature=JSON.stringify(view.options.map(({value,label,disabled})=>({value,label,disabled})));
      if(select._baTargetSignature!==signature) {
        const dom=select.ownerDocument;
        select.replaceChildren(...view.options.map(row=>{const option=dom.createElement("option");option.value=row.value;option.textContent=row.label;option.disabled=Boolean(row.disabled);return option;}));
        select._baTargetSignature=signature;
      }
      select.disabled=view.disabled;select.value=view.value;
      const status=this.element.querySelector("[data-scene-target-status]");
      if(status&&status.textContent!==view.status)status.textContent=view.status;
      if(focused&&view.disabled)status?.focus();
      this._refreshSweepCandidates();
      this._refreshCollisionPreview();
    }
    // The counters ticked in the Area-effect sweep panel.
    _sweepTicked() {return [...this.element?.querySelectorAll?.("input[data-sweep-candidate]")??[]].filter(input=>input.checked).map(input=>input.dataset.sweepCandidate);}
    // Lists the pedestrians in view as native checkboxes. Rebuilt only when
    // the list changes, keeping the ticks of those still listed and the focus.
    _refreshSweepCandidates() {
      const list=this.element?.querySelector?.("[data-sweep-candidates]");if(!list)return;
      const rows=sweepCandidates(this._sceneTargetState(),encounter()),signature=JSON.stringify(rows);
      if(list._baSweepSignature===signature)return;
      const dom=list.ownerDocument,focused=list.contains(dom.activeElement)?dom.activeElement.dataset?.sweepCandidate:undefined;
      const ticked=list._baSweepSignature===undefined?this._sweepChosen??new Set():new Set(this._sweepTicked());
      list.replaceChildren(...rows.map(row=>{
        const label=dom.createElement("label"),input=dom.createElement("input");
        input.type="checkbox";input.dataset.sweepCandidate=row.value;input.checked=ticked.has(row.value);input.disabled=!this._actionControlsWritable();
        label.append(input,` ${row.label}`);return label;
      }));
      list._baSweepSignature=signature;this._sweepChosen=new Set(this._sweepTicked());
      const empty=this.element.querySelector("[data-sweep-empty]");if(empty)empty.hidden=rows.length>0;
      if(focused!==undefined)([...list.querySelectorAll("input")].find(input=>input.dataset.sweepCandidate===focused)??list).focus();
    }
    _bindSweepCandidates(options) {
      const list=this.element?.querySelector?.("[data-sweep-candidates]");
      if(!list){this._sweepChosen=undefined;return;}
      this._refreshSweepCandidates();
      // Ticks survive a re-render of the sheet.
      list.addEventListener("change",()=>{this._sweepChosen=new Set(this._sweepTicked());},options);
    }
    // The vehicle collision control's target and selection, as the command reads them.
    _collisionSelection() {
      return {targetUuid:game.user.targets.first()?.document.uuid,type:this._input("collision"),sideA:this._input("collisionSideA"),sideB:this._input("collisionSideB"),opposite:{auto:"auto",same:false,opposite:true}[this._input("collisionDirection")]??"auto"};
    }
    // The collision command's plan or refusal for the targeted counter, before any dice.
    // A plan is also drawn on the canvas while the GM panel holding it is open.
    _refreshCollisionPreview() {
      const node=this.element?.querySelector?.("[data-collision-preview]");
      if(!node||this._closing){clearCollisionOverlay({origin:this.id});return;}
      let preview;
      try{const rammerConfirmed=Boolean(this.element.querySelector('[data-input="collisionRammerConfirmed"]')?.checked);preview=this._collisionPreview({tokenUuid:this._tokenUuid(),...this._collisionSelection(),rammerConfirmed});}
      catch(error){preview={ready:false,text:`The collision could not be previewed: ${error?.message??error}`};}
      if(node.textContent!==preview.text)node.textContent=preview.text;
      const open=node.closest?.("details")?.open!==false;
      if(preview.overlay&&open)showCollisionOverlay(preview.overlay,{origin:this.id});
      else clearCollisionOverlay({origin:this.id});
    }
    _collisionPreview(request) {return collisionPreview(this.document,request);}
    _bindCollisionPreview(options) {
      const group=this.element?.querySelector?.("[data-collision-group]");
      if(!group){clearCollisionOverlay({origin:this.id});return;}
      group.addEventListener("change",()=>this._refreshCollisionPreview(),options);
      // Opening or closing the GM panel shows or removes the canvas overlay.
      group.closest?.("details")?.addEventListener?.("toggle",()=>this._refreshCollisionPreview(),options);
      this._refreshCollisionPreview();
    }

    _bindSceneTargets(options) {
      const select=this.element?.querySelector("[data-scene-target]");if(!select)return;
      this._refreshSceneTargets();
      select.addEventListener("change",()=>{
        try{chooseSceneTarget(select.value,this._sceneTargetState(),ids=>canvas.tokens.setTargets(ids,{mode:"replace"}));}
        catch(error){ui.notifications.warn(error.message);}
        this._refreshSceneTargets();
      },options);
      if(this._sceneTargetHooks)return;
      const schedule=()=>{
        if(this._sceneTargetRefreshQueued)return;this._sceneTargetRefreshQueued=true;
        queueMicrotask(()=>{this._sceneTargetRefreshQueued=false;if(!this._closing&&this.rendered)this._refreshSceneTargets();});
      };
      this._sceneTargetHooks=["canvasReady","canvasTearDown","visibilityRefresh","sightRefresh","createToken","updateToken","deleteToken","controlToken","updateActor","updateUser"].map(event=>[event,Hooks.on(event,schedule)]);
      this._sceneTargetHooks.push(["targetToken",Hooks.on("targetToken",user=>{if(user.id===game.user.id)schedule();})]);
    }

    _refreshSceneSources() {
      const select=this.element?.querySelector("[data-scene-source]");if(!select)return;
      const view=this._sourcePresentation(),signature=JSON.stringify(view.options),focused=select.ownerDocument.activeElement===select;
      if(select._baSourceSignature!==signature){const dom=select.ownerDocument;select.replaceChildren(...view.options.map(row=>{const option=dom.createElement("option");option.value=row.value;option.textContent=row.label;option.disabled=Boolean(row.disabled);return option;}));select._baSourceSignature=signature;}
      select.disabled=view.disabled;select.value=view.value;
      if(view.invalid)select.setAttribute("aria-invalid","true");else select.removeAttribute("aria-invalid");
      const status=this.element.querySelector("[data-scene-source-status]");
      if(status&&status.textContent!==view.status)status.textContent=view.status;
      // Another source counter: the takeoff angle follows its marker again.
      if(this._sourceKnown&&this._lastSourceUuid!==view.uuid){this._jumpAngleEdited=false;this._controlValues?.delete("jumpAngle");}
      if(this._sourceKnown&&this._lastSourceUuid!==view.uuid){this._movementPreviewAttempt=undefined;this._movementInputPreviewError=undefined;if(movementPreviewFeedback(this.document?.uuid,{origin:this.id}))clearPreview("Source counter changed. Preview again.",{origin:this.id});}
      this._sourceKnown=true;this._lastSourceUuid=view.uuid;
      if(focused&&select.disabled)status?.focus();
      this._refreshFixedObstacles();
      this._refreshJumpMarkerAngle();
      this._refreshCollisionPreview();
    }
    // The ramp marker angle under the chosen counter, the takeoff's default.
    _jumpMarkerAngle() {
      try{const uuid=this._tokenUuid();return uuid?takeoffMarkerAngle(foundry.utils.fromUuidSync(uuid)):"";}catch{return "";}
    }
    // Until the GM edits the angle, it follows the counter and its markers.
    _refreshJumpMarkerAngle() {
      const input=this.element?.querySelector?.('[data-input="jumpAngle"]');
      if(!input||this._jumpAngleEdited)return;
      const value=String(this._jumpMarkerAngle());
      if(input.value!==value)input.value=value;
    }
    // Keeps the fixed-obstacle and ditch-fall controls in step with the chosen
    // source counter and its scene's Regions without a full render.
    _refreshFixedObstacles() {
      this._refreshRegionGroup({key:"obstacle",group:"[data-obstacle-group]",input:"obstacleRegion",action:"obstacleCollision",view:()=>this._fixedObstacleView(),placeholder:"Choose an obstacle",choose:CHOOSE_OBSTACLE,lost:"The chosen obstacle is no longer available. "});
      this._refreshRegionGroup({key:"ditch",group:"[data-ditch-group]",input:"ditchRegion",action:"ditchFall",view:()=>this._ditchFallView(),placeholder:"Choose a ditch",choose:CHOOSE_DITCH,lost:"The chosen ditch is no longer available. "});
      this._refreshRegionGroup({key:"rubble",group:"[data-rubble-group]",input:"rubbleRegion",action:"rubbleCollision",view:()=>this._rubbleCollisionView(),placeholder:"Choose rubble",choose:CHOOSE_RUBBLE,lost:"The chosen rubble is no longer available. "});
      this._refreshObstaclePreviews();
    }
    // The fixed-obstacle and ditch selections, as the commands read them.
    _obstacleSelection() {
      return {regionId:this._input("obstacleRegion"),type:this._input("obstacleType"),side:this._input("obstacleSide")||"auto"};
    }
    _ditchSelection() {return {regionId:this._input("ditchRegion")};}
    _rubbleSelection() {return {regionId:this._input("rubbleRegion"),type:this._input("rubbleType"),side:this._input("rubbleSide")||"auto"};}
    // The command's own plan or refusal for the chosen obstacle or ditch, before
    // any dice. Nothing is shown until a Region is chosen: the status says why.
    _refreshObstaclePreviews() {
      for(const [mode,groupSelector,key,select] of [["obstacle","[data-obstacle-group]","obstacle",()=>this._obstacleSelection()],["ditch","[data-ditch-group]","ditch",()=>this._ditchSelection()],["rubble","[data-rubble-group]","rubble",()=>this._rubbleSelection()]]) {
        const node=this.element?.querySelector?.(`${groupSelector} [data-${key}-preview]`);if(!node)continue;
        let text="";
        try{const selection=select();if(selection.regionId)text=this._obstaclePreview({tokenUuid:this._tokenUuid(),mode,...selection}).text;}
        catch(error){text=`The ${mode==="ditch"?"ditch fall":"collision"} could not be previewed: ${error?.message??error}`;}
        if(node.textContent!==text)node.textContent=text;
      }
    }
    _obstaclePreview(request) {return fixedObstaclePreview(this.document,request);}
    _refreshRegionGroup({key,group:groupSelector,input,action,view:read,placeholder,choose,lost,changed}) {
      const group=this.element?.querySelector?.(groupSelector);if(!group)return;
      this._regionScenes??={};this._regionIdentities??={};
      const view=read(),select=group.querySelector(`[data-input="${input}"]`),button=group.querySelector(`[data-action="${action}"]`);
      // Read focus before disabling: a browser blurs a control as it is disabled.
      const active=group.ownerDocument?.activeElement;
      if(select) {
        // Region ids are per scene: a different scene is a different list.
        const signature=JSON.stringify([view.sceneId,view.options]);
        if(select._baRegionSignature!==signature) {
          // A selection that disappears is never replaced by another Region:
          // the placeholder is selected and the command refuses it.
          // A freshly rendered select starts on the placeholder; its cached choice is the previous one.
          const fresh=select._baRegionSignature===undefined;
          const previous=(fresh&&!select.value?this._controlValues?.get(input):select.value)??"",dom=select.ownerDocument,option=(value,label)=>{const node=dom.createElement("option");node.value=value;node.textContent=label;return node;};
          select.replaceChildren(option("",placeholder),...view.options.map(row=>option(row.value,row.label)));
          select._baRegionSignature=signature;
          // Scene identity lives on the sheet so a re-rendered select keeps a valid choice.
          const kept=(this._regionScenes[key]===undefined||this._regionScenes[key]===view.sceneId)&&view.options.some(row=>row.value===previous);
          this._regionScenes[key]=view.sceneId;
          select.value=kept?previous:"";
          // Keep the cached control value in step so a later render cannot restore it.
          if(!kept&&this._controlValues)this._controlValues.set(input,"");
          if(previous&&!kept&&view.available)select._baRegionLost=true;
        }
        if(select.value||!view.available)select._baRegionLost=false;
        const identity=`${view.sceneId}|${select.value}`;
        if(changed&&this._regionIdentities[key]!==undefined&&this._regionIdentities[key]!==identity)changed(group);
        this._regionIdentities[key]=identity;
        if(view.available&&!select.value)view.status=`${select._baRegionLost?lost:""}${view.status} ${choose}`;
        select.disabled=!view.available;
      }
      if(button)button.disabled=!view.available;
      const status=group.querySelector(`[data-${key}-status]`);if(status&&status.textContent!==view.status)status.textContent=view.status;
      // As for the source select: focus on a control that just became disabled
      // moves to the status that explains why.
      if(!view.available&&status&&(active===select||active===button)){status.tabIndex=-1;status.focus?.();}
      const help=group.querySelector(`[data-${key}-help]`);
      if(help&&help._baRegionNotes!==JSON.stringify(view.notes)){const dom=help.ownerDocument;help.replaceChildren(...view.notes.map(note=>{const item=dom.createElement("li");item.textContent=note;return item;}));help._baRegionNotes=JSON.stringify(view.notes);}
    }
    _bindSceneSources(options) {
      // The obstacle select's status follows the GM's own choice too.
      this.element?.querySelector?.('[data-obstacle-group] [data-input="obstacleRegion"]')?.addEventListener?.("change",()=>this._refreshFixedObstacles(),options);
      this.element?.querySelector?.('[data-ditch-group] [data-input="ditchRegion"]')?.addEventListener?.("change",()=>this._refreshFixedObstacles(),options);
      this.element?.querySelector?.('[data-rubble-group] [data-input="rubbleRegion"]')?.addEventListener?.("change",()=>this._refreshFixedObstacles(),options);
      // The type, facing and DM choices change only the preview; a Region
      // change has already refreshed it above.
      const regionInputs=new Set(["obstacleRegion","ditchRegion","rubbleRegion"]);
      for(const group of ["[data-obstacle-group]","[data-ditch-group]","[data-rubble-group]"])this.element?.querySelector?.(group)?.addEventListener?.("change",event=>{if(!regionInputs.has(event?.target?.dataset?.input))this._refreshObstaclePreviews();},options);
      const select=this.element?.querySelector("[data-scene-source]");if(!select)return;
      this._refreshSceneSources();
      select.addEventListener("change",()=>{
        this._movementPreviewAttempt=undefined;this._movementInputPreviewError=undefined;
        try{this._sourceChoice=chooseSceneSource(select.value,this._sceneSourceState());this._sourceError=undefined;this._sourceErrorKind=undefined;}
        catch(error){this._sourceError=error.message;this._sourceErrorKind="source-choice";}
        if(movementPreviewFeedback(this.document?.uuid,{origin:this.id}))clearPreview("Source counter changed. Preview again.",{origin:this.id});
        this._refreshSceneSources();this._refreshMovementPreview();
      },options);
      if(this._sceneSourceHooks)return;
      const schedule=()=>{if(this._sceneSourceRefreshQueued)return;this._sceneSourceRefreshQueued=true;queueMicrotask(()=>{this._sceneSourceRefreshQueued=false;if(!this._closing&&this.rendered){this._refreshSceneSources();this._refreshMovementPreview();}});};
      this._sceneSourceHooks=["canvasReady","canvasTearDown","visibilityRefresh","sightRefresh","createToken","updateToken","deleteToken","controlToken","updateActor","updateUser","updateScene","createRegion","updateRegion","deleteRegion"].map(event=>[event,Hooks.on(event,schedule)]);
    }

    _actionFeedbackView() {
      const request=this._lastActionRequest;
      const report=request?.messageId?actionReportView(request.reportDeleted?null:game.messages?.get(request.messageId),request):{status:request?.stage,canOpen:false};
      return {...report,text:actionFeedbackText(request,report.status)+(this._actionReportOpenError?" The report could not be opened here. Use Chat to inspect it.":"")};
    }
    _attackErrorView() {if(!this.isEditable||this._rulesSupported===false||this.document?.testUserPermission?.(game.user,"OWNER")===false)return {};try{validateRulesContext(this.document?.system?.rules);}catch{return {};}return Object.fromEntries(this._attackInputErrors??[]);}
    _refreshAttackErrors() {
      const errors=this._attackErrorView();
      for(const [key]of Object.entries(ATTACK_NUMBERS)) {
        const input=this.element?.querySelector(`[data-input="${key}"]`),notice=this.element?.querySelector(`[data-attack-error="${key}"]`);
        if(!input||!notice)continue;
        const message=input.matches(":disabled")?"":errors[key]??"";
        if(notice.textContent!==message)notice.textContent=message;
        if(message)input.setAttribute("aria-invalid","true");else input.removeAttribute("aria-invalid");
      }
    }
    _bindAttackInputs(options) {
      if(!this.element?.querySelector("[data-attack-error]"))return;
      this._refreshAttackErrors();
      this.element.addEventListener("input",event=>{
        const key=event.target?.dataset?.input;
        if(Object.hasOwn(ATTACK_NUMBERS,key)) {
          this._attackInputErrors?.delete(key);this._attackBadInputs??=new Set();
          if(event.target.validity.badInput)this._attackBadInputs.add(key);else this._attackBadInputs.delete(key);
          if(["exitSquareX","exitSquareY"].includes(key))for(const field of attackNumberGroup("disembark"))this._attackInputErrors?.delete(field);
        }
        else if(["targetType","personalTarget","maneuver","pedestrianPace"].includes(key)) {
          for(const field of attackNumberGroup(key==="pedestrianPace"?"pedestrianPace":key==="maneuver"?"move":key==="personalTarget"?"personalAttack":"attack"))this._attackInputErrors?.delete(field);
        } else return;
        this._controlValues??=new Map();this._controlValues.set(key,event.target.value);
        this._recordSelection=null;
        this._refreshAttackErrors();
      },options);
    }
    _validateAttackInputs(action,payload,{request}={}) {
      const group=attackNumberGroup(action);if(!group.length)return [];
      this._attackInputErrors??=new Map();
      this._attackBadInputs??=new Set();
      for(const key of group)this._attackInputErrors.delete(key);
      const hasAim=["personalAttack","fireTripod"].includes(action)||action==="attack"&&this._usesSceneTarget("attack",{...payload,targetType:"body"});
      const exitAutomatic=["disembark","jumpFromVehicle"].includes(action)&&group.every(key=>{const input=this.element?.querySelector(`[data-input="${key}"]`);return input&&!input.matches(":disabled")&&input.value.trim()===""&&!input.validity.badInput&&!this._attackBadInputs.has(key);});
      const keys=attackNumberKeys(action,{targetType:payload.targetType,hasAim,kind:payload.kind,pace:payload.pace,exitAutomatic,fuse:payload.fuse});
      let first;
      for(const key of keys) {
        const input=this.element?.querySelector(`[data-input="${key}"]`);
        if(input?.validity.badInput)this._attackBadInputs.add(key);
        const missing=["driver-input","hazard-input","injury-input"].includes(LOCAL_INPUT_CODES[action])&&(!input||input.matches(":disabled"));
        const message=(missing?`${ATTACK_NUMBERS[key].label}: this control is unavailable. Reopen the editable record before trying again.`:attackNumberError(input,key,{incomplete:this._attackBadInputs.has(key)}))||(action==="move"&&input&&!input.matches(":disabled")?movementValueError(payload.kind,key,Number(input.value)):null);
        if(message){this._attackInputErrors.set(key,message);first??={input,message,key};}
      }
      if(first&&["disembark","jumpFromVehicle"].includes(action))for(const key of group)if(!this._attackInputErrors.has(key))this._attackInputErrors.set(key,"Exit square: complete both coordinates, or clear both to use automatic placement.");
      this._refreshAttackErrors();
      if(first){const error=new Error(first.message);if(LOCAL_INPUT_CODES[action]){Object.assign(error,{code:LOCAL_INPUT_CODES[action],field:first.key});if(!request&&this.rendered&&!this._closing&&this._actionControlsWritable())error.fieldPresented=this._showAssociatedInputError(first.input,this.element.querySelector(`[data-attack-error="${first.key}"]`));}else first.input.focus();throw error;}
      return keys;
    }
    _focusErrorControl(target) {
      if(!target||target.isConnected===false||target.matches?.(":disabled"))return false;
      try {
        for(let node=target.parentElement;node&&node!==this.element;node=node.parentElement)if(node.tagName==="DETAILS"){node.open=true;const key=node.querySelector?.("summary")?.textContent;if(key){this._detailsState??=new Map();this._detailsState.set(key,true);}}
        const style=target.ownerDocument?.defaultView?.getComputedStyle(target),rects=target.getClientRects?.();
        if(target.hidden||style?.display==="none"||style?.visibility==="hidden"||style&&Number(style.opacity)===0||rects&&!rects.length)return false;
        target.focus({preventScroll:true});target.scrollIntoView?.({block:"nearest"});
        return this.element?.ownerDocument?.activeElement===target;
      }catch{return false;}
    }
    _presentActionError(request,action,error) {
      if(this._lastActionRequest!==request||!this.rendered||this._closing||!this.isEditable||this._rulesSupported===false||!this.element||this.element.isConnected===false||this.document?.testUserPermission?.(game.user,"OWNER")===false)return false;
      try{validateRulesContext(this.document?.system?.rules);}catch{return false;}
      let input,notice,target;
      if(this._usesSceneSource(action)&&["source-unavailable","source-changed"].includes(error.code)&&this._sourceErrorKind===error.code&&this._sourceError===error.message){
        input=this.element.querySelector("[data-scene-source]");notice=this.element.querySelector("[data-scene-source-status]");target=input?.matches?.(":disabled")||input?.disabled?notice:input;
        if(!notice?.textContent.includes(error.message))return false;
      }else if(LOCAL_INPUT_CODES[action]&&error.code===LOCAL_INPUT_CODES[action]&&attackNumberGroup(action).includes(error.field)&&this._attackInputErrors?.get(error.field)===error.message){
        input=this.element.querySelector(`[data-input="${error.field}"]`);notice=this.element.querySelector(`[data-attack-error="${error.field}"]`);target=input;
        if(notice?.textContent!==error.message)return false;
      }else if(action==="reloadPersonal"&&error.code==="spare-input"&&this._reloadInputErrors?.get(error.itemId)===error.message){
        ({input,notice}=this._reloadInputPair(error.itemId));target=input;
        if(notice?.textContent!==error.message)return false;
      }else return false;
      return this._showAssociatedInputError(input,notice,target);
    }
    _showAssociatedInputError(input,notice,target=input) {
      if(!input||!notice||input.isConnected===false||notice.isConnected===false||input.getAttribute?.("aria-invalid")!=="true"||!input.getAttribute?.("aria-describedby")?.split(/\s+/).includes(notice.id))return false;
      if(!this._focusErrorControl(target))return false;
      for(const node of [target,notice]){
        const style=node.ownerDocument?.defaultView?.getComputedStyle(node),rects=node.getClientRects?.();
        if(node.hidden||style?.display==="none"||style?.visibility==="hidden"||style&&Number(style.opacity)===0||rects&&!rects.length)return false;
      }
      // Reveal the explanation together with its field when they fit. A taller
      // notice remains scrollable, with the focused field taking priority.
      if(target!==notice)try{notice.scrollIntoView?.({block:"nearest"});target.scrollIntoView?.({block:"nearest"});}catch{return false;}
      return true;
    }

    _bindMovementInputs(options) {
      const select=this.element?.querySelector('[data-input="maneuver"]');if(!select)return;
      const refresh=()=>{
        const writable=this._actionControlsWritable(),view=movementInputView(select.value,{writable}),active=this.element.ownerDocument?.activeElement;
        let displaced=false;
        for(const key of Object.keys(MOVEMENT_NUMBERS)){
          const input=this.element.querySelector(`[data-input="${key}"]`);if(!input)continue;
          for(const attribute of ["min","max","step"]){const value=view.fields[key][attribute];if(value===undefined)input.removeAttribute(attribute);else input.setAttribute(attribute,String(value));}
          const reenabled=input.disabled&&!view.fields[key].disabled;input.disabled=view.fields[key].disabled;
          if(input===active&&input.matches(":disabled"))displaced=true;
          const cached=this._controlValues?.get(key);if(reenabled&&!input.matches(":disabled")&&cached!==undefined&&input.value!==String(cached))input.value=cached;
        }
        const hint=this.element.querySelector("[data-movement-input-help]");if(hint&&hint.textContent!==view.hint)hint.textContent=view.hint;
        const label=this.element.querySelector("[data-movement-angle-label]");if(label&&label.textContent!==view.angleLabel)label.textContent=view.angleLabel;
        this._refreshAttackErrors();
        if(displaced)this._focusErrorControl(writable&&!select.matches(":disabled")?select:hint);
      };
      refresh();select.addEventListener("input",refresh,options);
    }

    _refreshActionFeedback() {
      const status=this.element?.querySelector("[data-action-status]");if(!status)return;
      const view=this._actionFeedbackView(),button=this.element.querySelector('[data-action="viewActionReport"]');
      status.setAttribute("aria-live",view.text===this._actionFeedbackAnnounced?"off":"polite");
      if(status.textContent!==view.text)status.textContent=view.text;
      this._actionFeedbackAnnounced=view.text;
      if(button){const focused=this.element.ownerDocument?.activeElement===button;button.disabled=!view.canOpen;if(focused&&button.disabled)status.focus();}
    }
    // The assigned driver is a separate Actor. Its health and effects feed the
    // movement explanations, so re-render when an update changes them.
    // Malformed crew data yields no driver; the service reports it when a command is sent.
    _assignedDriver() {
      if(this.document?.system?.guidance?.senderId)return guidanceOperator(this.document,encounter());
      try{const id=controllerId(this.document?.system);return id?game.actors?.get(id)??null:null;}
      catch{return null;}
    }
    // Water Regions under this vehicle's counter, for the water-maneuver note.
    _waterNames() {
      try{const uuid=this._tokenUuid();return uuid?vehicleWaterNames(foundry.utils.fromUuidSync(uuid)):[];}
      catch{return [];}
    }
    _movementAvailabilityView(state=encounter()) {
      const document=this.document;
      const view=document?.documentName==="Actor"&&document.type==="vehicle"&&this._rulesSupported!==false&&state?.active&&state.participants?.includes(document.uuid)?movementAvailabilityContext({sheetId:this.id,vehicle:document.system,vehicleUuid:document.uuid,items:document.items.contents,driver:this._assignedDriver(),state,water:this._waterNames()}):{};
      this._movementAvailabilitySignature=JSON.stringify(view);
      return view;
    }
    // The "This phase" panel: who moves next, what is still due and what
    // blocks the phase. Other participants' records change without rendering
    // this sheet, so the panel's text is replaced in place when one of them
    // updates. View-only; no command is enabled, disabled or sent here.
    _phaseStatusView(state=encounter()) {
      const document=this.document;
      if(document?.documentName!=="Actor"||this._rulesSupported===false)return null;
      let phaseEndWaiting=false;try{phaseEndWaiting=Boolean(state?.active)&&phaseEndInProgress(state);}catch{phaseEndWaiting=true;}
      const gm=game.user.isGM,snapshot=gm?null:this._sceneTargetState();
      const view=phaseStatusContext({sheetId:this.id,state,record:document,resolve:uuid=>foundry.utils.fromUuidSync(uuid),gm,phaseEndWaiting,driverOf:actor=>actor.system.guidance?.senderId?guidanceOperator(actor,state):game.actors?.get(controllerId(actor.system)),...(gm?{}:{nameOf:actor=>participantLabel(actor,snapshot)})});
      this._phaseStatusSignature=phaseStatusSignature(view);
      return view;
    }
    _declaredPorts() {
      const items=this.document.items.contents;
      const revealDecoys=items.some(item=>item.system.kind==="fakeWeapon")&&
        (equipmentInspector(this.document,game.user)||seesDecoys(this.document,this._sceneTargetState(),tokenPose));
      return weaponDeclaration(items,{revealDecoys});
    }

    _refreshDeclaredPorts() {
      const list=this.element?.querySelector("[data-declared-ports]");
      if(!list||!this.document.items?.contents?.some(item=>item.system.kind==="fakeWeapon"))return;
      const lines=this._declaredPorts().map(port=>port.text);
      if(lines.length===list.children.length&&lines.every((line,i)=>list.children[i].textContent===line))return;
      list.replaceChildren(...lines.map(text=>{const li=list.ownerDocument.createElement("li");li.textContent=text;return li;}));
    }

    _refreshPhaseStatus() {
      const panel=this.element?.querySelector("[data-phase-status]");if(!panel)return;
      const before=this._phaseStatusSignature,view=this._phaseStatusView();
      if(!view||this._phaseStatusSignature===before)return;
      const set=(node,text)=>{if(node&&node.textContent!==text)node.textContent=text;};
      set(panel.querySelector("[data-phase-title]"),view.title);
      const own=panel.querySelector("[data-phase-own]");set(own,view.own);if(own)own.hidden=!view.own;
      const hold=panel.querySelector("[data-phase-hold]");if(hold)hold.hidden=!view.hold;
      const list=panel.querySelector("[data-phase-lines]");
      if(list)list.replaceChildren(...view.lines.map(text=>{const item=list.ownerDocument.createElement("li");item.textContent=text;return item;}));
    }
    _bindPhaseStatus() {
      if(this._phaseStatusHooks||this.document?.documentName!=="Actor"||!["vehicle","driver"].includes(this.document.type))return;
      const refresh=()=>{
        if(this._closing||!this.rendered||this._phaseStatusQueued)return;
        this._phaseStatusQueued=true;
        queueMicrotask(()=>{this._phaseStatusQueued=false;if(!this._closing&&this.rendered){this._refreshDeclaredPorts();if(encounter()?.active)this._refreshPhaseStatus();}});
      };
      // A participant, or whoever has a participating vehicle's controls: a driver knocked out loses the choice at equal
      // speeds, and a seated driver is not a participant.
      const concerns=actor=>{const uuids=encounter()?.participants??[];return uuids.includes(actor.uuid)||actor.type==="driver"&&uuids.some(uuid=>{const vehicle=foundry.utils.fromUuidSync(uuid);return vehicle?.type==="vehicle"&&controllerId(vehicle.system)===actor.id;});};
      this._phaseStatusHooks=[["updateActor",Hooks.on("updateActor",actor=>{if(actor&&concerns(actor))refresh();})]];
      // The names a player sees follow the tokens they can see.
      if(!game.user.isGM)for(const event of ["canvasReady","canvasTearDown","visibilityRefresh","sightRefresh","createToken","updateToken","deleteToken","controlToken"])this._phaseStatusHooks.push([event,Hooks.on(event,refresh)]);
    }
    _bindMovementAvailability() {
      if(this._movementAvailabilityHooks||this.document?.type!=="vehicle")return;
      const refresh=actor=>{
        if(this._closing||!this.rendered||!actor||actor.id!==this._assignedDriver()?.id||this._movementAvailabilityQueued)return;
        this._movementAvailabilityQueued=true;
        queueMicrotask(()=>{
          this._movementAvailabilityQueued=false;if(this._closing||!this.rendered)return;
          const before=this._movementAvailabilitySignature;
          if(JSON.stringify(this._movementAvailabilityView())!==before)this.render();
        });
      };
      this._movementAvailabilityHooks=[["updateActor",Hooks.on("updateActor",refresh)]];
    }
    // A character sheet's ignition explanations describe the vehicle the
    // character occupies; ignition commands update only that vehicle, so
    // re-render when one of its updates changes them.
    _utilityHelpView(state=encounter(),inspector=true) {
      const document=this.document;
      const view=document?.documentName==="Actor"?utilityCommandHelp({sheetId:this.id,document,state,actors:game.actors?.contents??[...(game.actors??[])],user:game.user,inspector}):utilityCommandHelp({});
      if(document?.type==="driver") {
        this._utilityHelpSignature=this._occupiedVehicleHelpSignature(view,state);
        this._utilityVehicleId=state?.active?occupiedVehicleId({person:document,state,actors:game.actors?.contents??[...(game.actors??[])]}):"";
        // Every vehicle that seated this character at the last check: removing
        // the character from one of several can make another the occupied one.
        this._utilityCandidateIds=new Set((game.actors?.contents??[...(game.actors??[])]).filter(actor=>this._namesCharacter(actor)).map(actor=>actor.id));
      }
      return view;
    }
    // The occupied vehicle's updates can change the character's command
    // explanations: ignition and extinguishers (the utility view), and every
    // personal equipment row's (personal weapon fire and reload, grenades,
    // gear positions). All of them are compared before re-rendering. A row
    // explanation is any `…Unavailable` field or the gear help list, so a new
    // one joins the comparison by following that naming.
    _occupiedVehicleHelpSignature(view,state=encounter()) {
      let rows=[];
      try{rows=personalEquipmentRows(this.document,{id:this.id,state,actors:game.actors}).map(row=>[row.id,Object.fromEntries(Object.entries(row).filter(([key])=>key.endsWith("Unavailable")||key==="gearHelp").sort(([x],[y])=>x<y?-1:x>y?1:0))]);}catch{rows=[];}
      let inside=[];try{inside=insideGrenadeRows({sheetId:this.id,person:this.document,state,actors:game.actors?.contents??[...(game.actors??[])]});}catch{inside=[];}
      return JSON.stringify({utility:view,rows,inside});
    }
    _namesCharacter(actor) {
      if(actor?.type!=="vehicle")return false;
      try{const person=this.document.id;return Boolean(actor.system?.crew?.some?.(member=>member?.actorId===person)||actor.system?.sidecar?.passengerId===person);}
      catch{return false;}
    }
    _bindUtilityHelp() {
      if(this._utilityHelpHooks||this.document?.documentName!=="Actor"||this.document.type!=="driver")return;
      // The occupied vehicle, or one that might become it by seating this character.
      const relevant=actor=>actor?.type==="vehicle"&&(actor.id===this._utilityVehicleId||this._utilityCandidateIds?.has(actor.id)||this._namesCharacter(actor));
      const refresh=actor=>{
        if(this._closing||!this.rendered||!relevant(actor)||this._utilityHelpQueued)return;
        this._utilityHelpQueued=true;
        queueMicrotask(()=>{
          this._utilityHelpQueued=false;if(this._closing||!this.rendered)return;
          const before=this._utilityHelpSignature;
          this._utilityHelpView();if(this._utilityHelpSignature!==before)this.render();
        });
      };
      const itemRefresh=item=>refresh(item?.parent);
      this._utilityHelpHooks=[["updateActor",Hooks.on("updateActor",refresh)],...["createItem","updateItem","deleteItem"].map(event=>[event,Hooks.on(event,itemRefresh)])];
    }
    _bindActionFeedback() {
      if(!this.element?.querySelector("[data-action-status]"))return;
      this._refreshActionFeedback();
      if(this._actionFeedbackHooks)return;
      const refresh=message=>{if(!this._closing&&this.rendered&&message.id===this._lastActionRequest?.messageId)this._refreshActionFeedback();};
      this._actionFeedbackHooks=[["updateChatMessage",Hooks.on("updateChatMessage",refresh)],["deleteChatMessage",Hooks.on("deleteChatMessage",message=>{if(message.id===this._lastActionRequest?.messageId)this._lastActionRequest.reportDeleted=true;refresh(message);})]];
      this._actionFeedbackHooks.push(["updateUser",Hooks.on("updateUser",()=>{if(!this._closing&&this.rendered)this._refreshActionFeedback();})]);
    }
    async _openActionReport() {
      const request=this._lastActionRequest,message=request?.messageId&&!request.reportDeleted?game.messages?.get(request.messageId):null;
      const attempt=this._actionReportOpenAttempt={};
      if(!actionReportView(message,request).canOpen){this._refreshActionFeedback();return;}
      let failed=false;try{await new CONFIG.ChatMessage.popoutClass({message}).render({force:true});}
      catch{failed=true;}
      if(this._lastActionRequest!==request||this._actionReportOpenAttempt!==attempt)return;
      this._actionReportOpenError=failed;
      if(!this._closing&&this.rendered)this._refreshActionFeedback();
    }

    async _onRender(context, options) {
      const generation=this._renderGeneration=(this._renderGeneration??0)+1;
      if(this._closing||!this.rendered)return;
      // Core has inserted the part. Project and capture real input before the
      // first asynchronous base-render boundary, then replace this early binding
      // with the normal lifecycle listeners after the base render completes.
      this._recordEarlyListeners?.abort();const early=this._recordEarlyListeners=new AbortController();
      // Both aiming menus share the same external targets. Populate them before
      // replaying a saved aim so a rerender can preserve the selection.
      for(const menu of this.element.querySelectorAll('select[data-input="targetType"],select[data-input="personalTarget"]')) {
        const point=menu.dataset?.input==="personalTarget"?"grenade X/Y":"ground X/Y";
        if(menu.options)for(const [value,label] of [["building","Building wall"],["lamppost","Lamppost"]]){
          if(![...menu.options].some(option=>option.value===value))menu.add(new Option(label+" (use "+point+" inside)",value));
        }
        if(menu.options)for(const [index,value] of FOIL_TARGETS.entries()) {
          if(![...menu.options].some(option=>option.value===value))menu.add(new Option("Airfoil "+(index+1)+" (-2)",value));
        }
        if(menu.options&&![...menu.options].some(option=>option.value==="chute"))menu.add(new Option("Drag chute (packed -2, open +2)","chute"));
      }
      const renderedActions=new WeakMap();this._projectActionControls(renderedActions);
      this._bindActionControlDrafts({signal:early.signal});
      this._recordDrafts??=new RecordDrafts();this._recordBaselines=new Map();this._renderedRecordValues=new Map();this._recordRenderedControls=new WeakSet();
      for(const input of this.element.querySelectorAll("input[name],select[name],textarea[name]")) {this._projectRecordInput(input);input.addEventListener("input",()=>this._onRecordInput(input),{signal:early.signal});}
      this._bindSceneTargets({signal:early.signal});
      this._bindSweepCandidates({signal:early.signal});
      this._bindSceneSources({signal:early.signal});
      this._bindCollisionPreview({signal:early.signal});
      this._bindMovementPreview({signal:early.signal});
      this._bindTripMass({signal:early.signal});
      this._bindActionFeedback();
      this._bindMovementAvailability();
      this._bindPhaseStatus();
      this._bindUtilityHelp();
      this._bindMovementInputs({signal:early.signal});
      this._bindAttackInputs({signal:early.signal});
      this._bindReloadInputs({signal:early.signal});
      this._restoreRecordSelection({deferIfInactive:true});
      await super._onRender(context, options);
      if(this._closing||!this.rendered||generation!==this._renderGeneration)return;
      early.abort();
      this._controlListeners?.abort();
      this._controlListeners=new AbortController();
      const listenerOptions={signal:this._controlListeners.signal};
      this._projectActionControls(renderedActions);
      this._bindSceneTargets(listenerOptions);
      this._bindSweepCandidates(listenerOptions);
      this._bindSceneSources(listenerOptions);
      this._bindCollisionPreview(listenerOptions);
      this._bindMovementPreview(listenerOptions);
      this._bindTripMass(listenerOptions);
      this._bindArmorPurchase(listenerOptions);
      this._bindActionFeedback();
      this._bindMovementAvailability();
      this._bindPhaseStatus();
      this._bindUtilityHelp();
      this._bindMovementInputs(listenerOptions);
      this._bindAttackInputs(listenerOptions);
      this._bindReloadInputs(listenerOptions);
      this._bindActionControlDrafts(listenerOptions);
      this._bindServiceAvailability(listenerOptions);
      this._bindFirstAidAvailability(listenerOptions);
      this._bindGmEncounterHelp(listenerOptions);
      bindBuyListSearches(this.element,{...listenerOptions,remember:()=>this._rememberControls(),announce:text=>announceLiveText(this.element,text)});
      this._recordDrafts??=new RecordDrafts();this._recordBaselines=new Map();this._renderedRecordValues=new Map();this._recordRenderedControls=new WeakSet();
      const conflicts=[];
      for(const input of this.element.querySelectorAll("input[name],select[name],textarea[name]")) {
        const {saved,draft}=this._projectRecordInput(input);
        if(draft.conflict){input.setCustomValidity(game.i18n.localize("BA.Drafts.Resolve"));conflicts.push({input,saved});}
        input.addEventListener("input",()=>this._onRecordInput(input),listenerOptions);
      }
      const notice=this.element.querySelector("[data-record-conflicts]");
      if(notice) {
        const dom=this.element.ownerDocument;notice.replaceChildren();
        for(const {input,saved}of conflicts) {
          const row=dom.createElement("div"),text=dom.createElement("p");
          text.id=`${this.id}-conflict-${input.name}`;input.setAttribute("aria-describedby",text.id);input.setAttribute("aria-invalid","true");
          const group=input.closest("fieldset")?.querySelector(":scope > legend")?.textContent.trim(),label=input.closest("label")?.textContent.trim()||input.name;
          text.textContent=game.i18n.format("BA.Drafts.Conflict",{field:group?`${group}: ${label}`:label,saved:String(saved),draft:String(input.type==="checkbox"?input.checked:input.value)});row.append(text);
          for(const [keep,key]of [[false,"UseSaved"],[true,"KeepEdit"]]){const button=dom.createElement("button");button.type="button";button.dataset.action="resolveRecordDraft";button.dataset.field=input.name;button.dataset.keep=String(keep);button.textContent=game.i18n.localize(`BA.Drafts.${key}`);button.setAttribute("aria-describedby",text.id);row.append(button);}
          notice.append(row);
        }
      }
      this._refreshRecordSaveRecovery();
      this._bindDesignTotals(listenerOptions);
      assignRecordFocusIds(this.element,this.id);
      // The tire type change's quote follows the GM's selection; the service checks it again.
      const tireQuote=this.element.querySelector("[data-tire-change-quote]");
      if(tireQuote) {
        const requote=()=>{tireQuote.textContent=tireChangeQuote(this.document.system.design,this.document.system.tires??[],this._tireChangeRequest());};
        const announce=()=>{requote();announceLiveText(this.element,tireQuote.textContent);};
        for(const input of this.element.querySelectorAll('[data-input^="tireChange"]'))input.addEventListener("change",announce,listenerOptions);
        requote();
      }
      const suspensionQuote=this.element.querySelector("[data-suspension-quote]");
      if(suspensionQuote) {
        const requote=()=>{suspensionQuote.textContent=suspensionQuoteText(this.document,this._suspensionRequest());};
        const announce=()=>{requote();announceLiveText(this.element,suspensionQuote.textContent);};
        for(const input of this.element.querySelectorAll('[data-input^="suspension"]'))input.addEventListener("change",announce,listenerOptions);
        requote();
      }
      const sidecarQuote=this.element.querySelector("[data-sidecar-frame-quote]");
      if(sidecarQuote) {
        const requote=()=>{sidecarQuote.textContent=sidecarFrameQuoteText(this.document,this._sidecarFrameRequest());};
        const announce=()=>{requote();announceLiveText(this.element,sidecarQuote.textContent);};
        for(const input of this.element.querySelectorAll('[data-input^="sidecarFrame"]'))input.addEventListener("change",announce,listenerOptions);
        requote();
      }
      const search=this.element.querySelector('[data-input="equipmentSearch"]');
      const type=this.element.querySelector('[data-input="equipmentType"]');
      const select=this.element.querySelector('[data-input="preset"]');
      if(!search||!type||!select){this._restoreRecordFocus();this._restoreRecordSelection();return;}
      if(!this._controlValues?.has("equipmentSearch"))search.value=this._equipmentQuery??"";
      if(!this._controlValues?.has("equipmentType"))type.value=this._equipmentType??"";
      const purchase=this.element.querySelector('[data-action="purchaseWeapon"]'),purchaseMount=this.element.querySelector('[data-input="purchaseMount"]'),quoteOutput=this.element.querySelector('[data-purchase-quote]');
      const purchaseAccessory=this.element.querySelector('[data-action="purchaseAccessory"]'),purchaseCorner=this.element.querySelector('[data-input="purchaseCorner"]');
      const dpLost=this.element.querySelector('[data-input="purchaseDpLost"]');
      // A damaged part's price, worked out from its list price (Classic p. 52).
      const usedText=price=>price.dpLost?`Salvage value with ${price.dpLost} DP lost: $${price.listPrice} list less $${price.repairCost} to repair. `:"";
      // The power unit's own price line covers new units; this one follows the damage entered.
      const usedPlant=this.element.querySelector('[data-used-plant]'),plantInputs=["purchasePlantType","purchasePlantMods"].map(key=>this.element.querySelector(`[data-input="${key}"]`)).filter(Boolean);
      const quotePlant=()=>{
        if(!usedPlant)return;
        let text="";
        if(Number(dpLost?.value)>0&&plantInputs.length)try {
          const [type,mods]=plantInputs,asked=plantPurchaseRequest(this.document,{plant:type.value,...(mods?{mods:[...mods.selectedOptions].map(option=>option.value)}:{})});
          const {quote:price}=usedPart(asked.part,asked.quote,{dpLost:dpLost.value});
          text=`Power unit: ${usedText(price)}$${price.total} with $${price.surcharge} retrofit.`;
        } catch(error) {text=`Power unit: ${error.message}`;}
        usedPlant.textContent=text;usedPlant.hidden=!text;
      };
      for(const input of plantInputs)input.addEventListener("change",quotePlant,listenerOptions);
      dpLost?.addEventListener("input",quotePlant,listenerOptions);quotePlant();
      const quote=()=>{
        if(!purchase)return;
        const preset=campaignPreset(select.value);purchase.disabled=preset?.type!=="weapon"||!this.isEditable;
        if(purchaseAccessory)purchaseAccessory.disabled=true;
        if(preset?.type==="component"&&purchaseAccessory) {
          // Quote accessories with the same rules the GM purchase uses; only
          // parts with a verified installation roll can be bought here.
          try {
            const asked=accessoryPurchasePart(this.document,{preset:select.value,corner:purchaseCorner?.value,sidecar:this._checked("purchaseSidecar")});
            const {quote:price}=usedPart(asked,accessoryPurchaseQuote(this.document,asked),{dpLost:dpLost?.value});
            purchaseAccessory.disabled=!price.installSupported||!this.isEditable;
            quoteOutput.textContent=price.installSupported?`${usedText(price)}$${price.total}: part $${price.base}, retrofit $${price.surcharge}; ${price.installDifficulty} installation. Failed installation leaves the purchased part in inventory.`:`$${price.total} quoted, but this accessory has no verified installation roll; the GM must adjudicate it.`;
          } catch(error) {quoteOutput.textContent=error.message;}
          return;
        }
        if(purchase.disabled){quoteOutput.textContent="Select a weapon or accessory preset for a campaign purchase.";return;}
        const part=foundry.utils.deepClone(preset);part.system.mount=fixedCraftMount(part.system.kind)??purchaseMount.value;
        if(this._checked("purchaseSidecar")) {
          if(this.document.system.sidecar?.attached===false){quoteOutput.textContent="The sidecar is detached; buy parts for it once it is attached again.";return;}
          part.system.onSidecar=true;
        }
        const plan=this.document.system.originalWeapons?.recorded?this.document.system.originalWeapons:weaponPlan(this.document.items.contents,{legacy:true});
        let price;
        try{price=usedPart(part,weaponPurchaseQuote(part,plan,this.document.items.contents),{dpLost:dpLost?.value}).quote;}
        catch(error){quoteOutput.textContent=error.message;return;}
        quoteOutput.textContent=`${usedText(price)}$${price.total}: weapon $${price.base}, ammunition $${price.ammunition}, retrofit $${price.surcharge}. Failed installation leaves the purchased part in inventory.`;
      };
      const filter=()=>{
        this._equipmentQuery=search.value;this._equipmentType=type.value;
        const choices=searchEquipment(search.value,type.value,{allowed:worldPublications(),design:this.document?.system?.design}),selected=select.value;
        select.replaceChildren(...choices.map(({value,label})=>new Option(label,value,false,value===selected)));
        this.element.querySelector('[data-equipment-count]').textContent=`${choices.length} equipment choices`;
        // Players get no Add to design button once the vehicle has been built.
        const install=this.element.querySelector('[data-action="install"]');if(install)install.disabled=!choices.length||!this.isEditable;
        quote();
      };
      const quoteLive=()=>{quote();announceLiveText(this.element,quoteOutput?.textContent);};
      const filterLive=()=>{const before=select.value;filter();const countText=this.element.querySelector('[data-equipment-count]')?.textContent??"";const quoteText=select.value!==before&&quoteOutput?.textContent?` ${quoteOutput.textContent}`:"";announceLiveText(this.element,`${countText}${quoteText}`);};
      select.addEventListener("change",quoteLive,listenerOptions);purchaseMount?.addEventListener("change",quoteLive,listenerOptions);this.element.querySelector('[data-input="purchaseSidecar"]')?.addEventListener("change",quoteLive,listenerOptions);purchaseCorner?.addEventListener("change",quoteLive,listenerOptions);dpLost?.addEventListener("input",quoteLive,listenerOptions);
      bindEquipmentKeys({search,select,clear:()=>{filterLive();this._rememberControls();}},listenerOptions);
      search.addEventListener("input",filterLive,listenerOptions);type.addEventListener("change",filterLive,listenerOptions);filter();
      this._bindPurchaseAvailability(listenerOptions);
      this._restoreRecordFocus();this._restoreRecordSelection();
    }

    // The designer's totals and problems follow its fields before they are saved (issue #38).
    _bindDesignTotals(listenerOptions) {
      const actor=this.document;
      if(actor?.documentName!=="Actor"||actor.type!=="vehicle"||!this.isEditable||this._rulesSupported===false)return;
      const merged=(saved,typed,faces=TRUCK_FACINGS)=>Object.fromEntries(faces.filter(face=>FACINGS.includes(face)||saved?.[face]||typed[face]).map(face=>[face,{max:0,metalMax:0,...saved?.[face],...typed[face]}]));
      bindDesignTotals(this.element,this.id,({design,armor,sidecarArmor,bedBoxArmor})=>designFor(actor,undefined,{design,armor:merged(actor.system.armor,armor),sidecarArmor:merged(actor.system.sidecarArmor,sidecarArmor,FACINGS),bedBoxArmor:merged(actor.system.bedBoxArmor,bedBoxArmor,FACINGS)}),
        {...listenerOptions,keepInvalid:input=>Boolean(input.validity?.customError)||this._recordInvalidFields?.has(input.name)===true});
    }

    // Sync the paid-armor facing select to the chosen section (e.g. 6 base facings for bedBox/sidecar vs 12 for a truck body).
    _syncArmorFacings() {
      const select=this.element?.querySelector('[data-input="armorFacing"]');
      if(!select||this.document?.type!=="vehicle")return;
      const section=this._input("armorSection")||"body";
      const choices=armorFacingChoices(this.document.system.design.body,section);
      const current=select.value;
      const doc=select.ownerDocument;
      select.replaceChildren(...choices.map(({value,label})=>{const opt=doc.createElement("option");opt.value=value;opt.textContent=label;return opt;}));
      select.value=choices.some(choice=>choice.value===current)?current:choices[0]?.value??"front";
    }

    // Quote paid armor with the same rules the GM purchase uses.
    _bindArmorPurchase(listenerOptions) {
      const output=this.element.querySelector('[data-armor-quote]');
      if(!output)return;
      const quote=()=>{
        try {
          const {quote:price}=armorPurchaseRequest(this.document,{section:this._input("armorSection"),facing:this._input("armorFacing"),layer:this._input("armorLayer"),points:this._input("armorPoints",true)},undefined,(armor,sidecarArmor,bedBoxArmor)=>designFor(this.document,undefined,{armor,sidecarArmor,bedBoxArmor}));
          const where=price.section==="sidecar"?"sidecar ":price.section==="bedBox"?"armored box ":"";
          output.textContent=`$${price.total}: ${where}armor $${price.base}, retrofit $${price.surcharge} (${price.retrofitPoints} of ${price.points} points beyond the original facing); ${price.weight} lb; ${price.difficulty} installation, ${price.batchSize} points per successful roll. Failed installation keeps the paid armor in stock.`;
        } catch(error) {output.textContent=error.message;}
      };
      const quoteLive=()=>{quote();announceLiveText(this.element,output.textContent);};
      this.element.querySelector('[data-input="armorSection"]')?.addEventListener("change",()=>{this._syncArmorFacings();quoteLive();},listenerOptions);
      for(const key of ["armorFacing","armorLayer","armorPoints"])this.element.querySelector(`[data-input="${key}"]`)?.addEventListener(key==="armorPoints"?"input":"change",quoteLive,listenerOptions);
      this._syncArmorFacings();
      quote();
    }

    _checked(key) {return this.element?.querySelector(`[data-input="${key}"]`)?.checked===true;}
    // The GM's suspension upgrade selection (issue #23).
    _suspensionRequest() {return {target:this._input("suspensionTarget"),suspension:this._input("suspensionChoice")};}
    // The GM's sidecar frame selection (issue #23).
    _sidecarFrameRequest() {return {frame:this._input("sidecarFrame"),suspension:this._input("sidecarFrameSuspension"),side:this._input("sidecarFrameSide"),armorType:this._input("sidecarFrameArmor")};}
    // The GM's tire type change selection (issue #236).
    _tireChangeRequest() {return {axle:this._input("tireChangeAxle")||"all",tire:this._input("tireChangeType"),...Object.fromEntries(["steelbelt","radial","offroad","tireFireproof","slick","snowTire"].map(key=>[key,this._checked(`tireChange-${key}`)]))};}

    // The vehicle chosen for a check on a vehicle skill (Classic p. 39); empty for the one being driven.
    _skillVehicle(skill,key="skillVehicle") {return VEHICLE_SKILLS.includes(skill)?this._input(key):"";}
    _input(key,numeric=false) {
      const input=this.element.querySelector(`[data-input="${key}"]`);
      return numeric?Number(input?.value??0):input?.value??"";
    }
    // The typed grenades, in load order, for a launcher or one of its clips.
    _launcherRounds(itemId) {return String(this._input(`launcherRounds-${itemId}`)??"").split(",").map(entry=>entry.trim()).filter(Boolean);}
    // A launcher's clip takes the grenades listed beside the launcher.
    _clipInput(target) {const itemId=target.dataset.itemId;return {itemId,clipType:this._input("personalClipType"),...(target.dataset.launcher==="true"?{rounds:this._launcherRounds(itemId)}:{})};}
    _tokenUuid() {return this.document?.type==="vehicle"?sceneSourceView(this._sceneSourceState()).uuid:this._characterCounter();}
    // A character acts through its own (unlinked) counter, its one selected
    // counter, or its only counter on the viewed scene. Otherwise (several and
    // not exactly one selected) no counter is named and the command asks for a
    // choice. Unlinked copies are other actors and never count.
    _characterCounter() {
      if(this.document.token?.uuid)return this.document.token.uuid;
      return this._counterOf(this.document);
    }
    // That counter's document, so what the sheet offers is worked out around
    // the counter the command will act through.
    _characterToken() {
      const uuid=this._characterCounter();
      if(!uuid)return null;
      return this.document.token?.uuid===uuid?this.document.token:(this.document.getActiveTokens?.(false,true)??[]).find(token=>token.uuid===uuid)??null;
    }
    // A seated character acts through its vehicle's counter, chosen by the
    // same rule. The vehicle is the one the services accept (an encounter
    // participant it crews or rides in an attached sidecar of); with no single
    // such vehicle none is named.
    _carrierChoice() {
      const state=encounter(),vehicles=state?.participants&&game.actors?personalFiringVehicles(this.document,state,game.actors):[];
      return vehicles.length===1?{vehicle:vehicles[0].uuid,counter:this._counterOf(vehicles[0])}:{vehicle:undefined,counter:undefined};
    }
    _carrierCounter() {return this._carrierChoice().counter;}
    _counterOf(actor) {
      const counters=(actor.getActiveTokens?.(false,true)??[]).filter(token=>token.actor?.uuid===actor.uuid);
      const selected=counters.filter(token=>token.object?.controlled);
      if(selected.length)return selected.length===1?selected[0].uuid:undefined;
      return counters.length===1?counters[0].uuid:undefined;
    }
    _sweepCasualtyViews(state=encounter()) {
      if(!["vehicle","driver"].includes(this.document?.type)||this._rulesSupported===false||!this.isEditable)return [];
      return sweepCasualtyViews({state,actorUuid:this.document.uuid,user:game.user,owns:uuid=>foundry.utils.fromUuidSync(uuid)?.testUserPermission?.(game.user,"OWNER")===true,nameOf:uuid=>foundry.utils.fromUuidSync(uuid)?.name,prefix:`${this.id}-sweep`});
    }
    _moveInput() {const kind=this._input("maneuver");return movementInputPayload(kind,Object.fromEntries(movementNumberKeys(kind).map(key=>[key,this._input(key,true)])));}
    _boardingInput() {return {targetUuid:game.user.targets.first()?.document.uuid,side:this._input("boardingSide"),harness:this.element.querySelector('[data-input="boardingHarness"]').checked};}
    _usesSceneTarget(action,payload) {
      if(action==="attack"&&payload.targetType==="ground")return Boolean(payload.burstReference);
      if(["personalAttack","fireTripod"].includes(action)&&payload.structure)return false;
      if(action==="sendIgnition")return true;
      if(action==="tipBed")return this.document?.type==="driver";
      if(["meleeAttack","personalAttack","fireTripod","usePortableExtinguisher","collision","cycleBladePass","door","jettisonWindShell","board","disembark","changeDriver","pickUpCycle","walkCycle","jumpFromVehicle","startVehicle","stopVehicle"].includes(action))return true;
      if(action!=="attack")return false;
      const selected=this.document.items?.get(payload.itemId);
      // A dropped weapon has no target, and neither has an illumination shell (Compendium 1990 p. 77).
      const aimedAt=item=>!DROPPED_KINDS.includes(item?.system.kind)&&item?.system.areaLight!==true;
      // A mixed link (Classic p. 57) is read with its mechanisms, as the service reads it;
      // only its weapons decide whether a map target is needed.
      if(LINK_KINDS.includes(selected?.system.kind))return linkedWeapons(this.document.items.contents,selected.id,{trike:vehicleFamily(this.document.system.design.body)==="trike",operational:true,aimedWeaponId:payload.aimedWeaponId,withMechanisms:isMixedLink(this.document.items.contents,selected.id)}).weapons.some(aimedAt);
      if(selected?.type==="weapon"&&selected.system.link&&!payload.single)return this.document.items.filter(item=>item.type==="weapon"&&item.system.link===selected.system.link).some(aimedAt);
      return aimedAt(selected);
    }
    // Why a pick-up has no obstacle: with none offered, the availability
    // explanation shown on the sheet; otherwise a neutral prompt, naming a
    // chosen obstacle only when it actually stopped being offered.
    _noObstacleChosen() {
      const select=this.element?.querySelector?.('[data-input="obstacleRegion"][data-clear-missing]');
      if([...(select?.options??[])].some(option=>option.value))return `Obstacle: choose an obstacle in reach first${this._obstacleLost?"; the one chosen is no longer offered":""}.`;
      const shown=this.element?.querySelector?.('[data-obstacle-unavailable="pickUp"]')?.textContent?.replace(/^Pick up obstacle unavailable now:\s*/,"").trim();
      return `Obstacle: ${shown||NO_OBSTACLE_IN_REACH}`;
    }
    async _orderFitting(job,payload) {
      const actor=this.document;
      const rangeOnly=job==="connectAtad"&&payload.connected&&atadConnected(actor.items.get(payload.itemId));
      const catalog=[...accessoryJobs,"configureAirfoils","repackChute","setRocketRange","mountSide","unmountSide","protectAmmo","unprotectAmmo","cabOne","cabTwo","cabStandard","fitCamper","raiseElevation","fitSuppressor","removeSuppressor","fitPortPatch","removePortPatch","fitExtraCells"].includes(job);
      if(catalog&&!actor.system.initialized)return this._command("refitGear",{...payload,job});
      if(!catalog&&(!actor.system.initialized||rangeOnly||(game.user.isGM&&this.element.querySelector("[data-gear-correction]")?.checked)))
        return this._command(job,payload);
      const order={...payload,job,person:this._input("mechanic"),tools:this._input("serviceTools")};
      let plan;
      try{plan=gearRefitPlan(actor.items.contents,actor.system,order,worldPublications(),(items,options)=>designFor(actor,items,options));}
      catch(error){ui.notifications.warn(error.message);return;}
      const confirmed=await foundry.applications.api.DialogV2.confirm({
        window:{title:"Order a refit"},
        content:`<p>Parts $${plan.base} plus retrofit charge $${plan.surcharge}. Pay $${plan.total} on success.</p><p>This ${plan.difficulty} job uses the mechanic and tools selected in Campaign service. A failed roll still takes time.</p>`
      });
      if(confirmed)return this._command("refitGear",{...order,quoted:plan.total});
    }

    async _command(action,payload={}) {
      const request={action,actorUuid:this.document.uuid,authorId:game.user?.id,stage:"checking"};
      this._lastActionRequest=request;this._actionReportOpenError=false;
      this._refreshActionFeedback();
      let creating=false;
      try {
        const numericKeys=this._validateAttackInputs(action,payload,{request});
        this._validateReloadInput(action,payload);
        if(action==="pickUpObstacle"&&!payload.regionId)throw new Error(this._noObstacleChosen());
        // Convert action numbers only after their current controls and retained
        // incomplete-entry intent have passed local admission, before any await.
        if(action==="pedestrianPace"){const {speed,...rest}=payload;payload={...rest,...(numericKeys.length?{speed:this._input("pedestrianSpeed",true)}:{})};}
        if(action==="disembark"||action==="jumpFromVehicle"){const {exitX,exitY,...rest}=payload;payload={...rest,...(numericKeys.length?{exitX:this._input("exitSquareX",true),exitY:this._input("exitSquareY",true)}:{})};}
        if(["throwGrenade","pickUpGrenade","throwOutGrenade"].includes(action)&&this._checked("windowThrow"))payload={...payload,windowThrow:true};
        if(action==="injurePerson"){const {amount,...rest}=payload;payload={...rest,amount:this._input("injuryAmount",true)};}
        const needsSource=this._usesSceneSource(action),source=needsSource?this._requireSourceCounter(undefined,{request}):undefined;
        const needsTarget=this._usesSceneTarget(action,payload),target=needsTarget?requireSceneTarget(this._sceneTargetState()):undefined;
        if(payload.salvoTargets)checkSalvoTargets(payload,this._sceneTargetState());
        if(needsTarget)payload={...payload,targetUuid:target};else if(action==="attack")payload={...payload,targetUuid:undefined};
        // A mechanic's job (they all name the tools) may open the item's next working hour (Classic p. 41).
        const newHour=Boolean(payload.person)&&"tools" in payload&&this._checked(SERVICE_NEW_HOUR);if(newHour)payload={...payload,newHour:true};
        this._rememberControls();this._rememberRecordDrafts();const permitted=this._permittedRecordNames();
        if(this._recordDrafts?.changes(path=>foundry.utils.getProperty(this.document,path),name=>permitted.has(name)).conflicts.length)throw new Error(game.i18n.localize("BA.Drafts.Resolve"));
        // The acting and carrier counters are chosen before the save, so a
        // selection change while it runs can't redirect the action.
        const counter=needsSource?undefined:this._tokenUuid(),carrier=this.document.type==="driver"?this._carrierChoice():null;
        request.stage="saving";if(this._lastActionRequest===request&&!this._closing&&this.rendered)this._refreshActionFeedback();
        await this.submit();
        if(needsSource)this._requireSourceCounter(source,{request});
        if(needsTarget)requireSceneTarget(this._sceneTargetState(),target);
        if(payload.salvoTargets)checkSalvoTargets(payload,this._sceneTargetState());
        requireCapturedCounter(counter,this.document.uuid);if(carrier?.counter)requireCapturedCounter(carrier.counter,carrier.vehicle);
        const commandPayload={...payload,tokenUuid:needsSource?source:counter,...(carrier?{carrierTokenUuid:carrier.counter}:{}),phase:phaseKey(encounter())};
        if(!game.users.activeGM)throw new Error("An active GM is required to resolve shared gameplay actions.");
        request.stage="submitting";creating=true;
        if(this._lastActionRequest===request&&!this._closing&&this.rendered)this._refreshActionFeedback();
        const message=await (usesGmQuery(action)?requestGmQueryReport:requestAction)(action,this.document.uuid,commandPayload);
        request.messageId=message?.id;request.stage="unconfirmed";
        // The tick is used once, by a job that was sent; a job stopped before that keeps it.
        const hourBox=newHour?this.element?.querySelector(`[data-input="${SERVICE_NEW_HOUR}"]`):null;
        if(hourBox){hourBox.checked=false;this._rememberControls();this._refreshServiceAvailability();}
        if(this._lastActionRequest===request&&!this._closing&&this.rendered)this._refreshActionFeedback();
      }
      catch(error){request.stage=creating?"unconfirmed":"not-sent";request.error=creating?undefined:error.message;if(this._lastActionRequest===request&&!this._closing&&this.rendered)this._refreshActionFeedback();if(creating||!this._presentActionError(request,action,error))ui.notifications.error(error.message);}
    }

    async _prepareContext(options) {
      const context = await super._prepareContext(options);
      const document = this.document;
      this._rulesSupported=true;try{validateRulesContext(document.system.rules);}catch{this._rulesSupported=false;}
      const vehicle=document.documentName==="Actor"&&document.type==="vehicle";
      // Whether a GM was connected when this render was prepared (the refit panel's notice; refreshRefitNotice).
      this._gmConnected=Boolean(game.users?.activeGM);
      const state=encounter();
      const injuryKind=personalInjuryKindView(this._actionControlsWritable()?this._controlValues?.get("personalInjuryKind"):undefined);
      const active=state.active&&state.participants.includes(document.uuid);
      const stat=vehicle&&this._rulesSupported?designFor(document):null;
      const source=document.getFlag?.("ballistic-asphalt","source");
      const personalItem=document.documentName==="Item"&&document.system.personal;
      const personalArmorItem=personalItem&&document.system.kind==="personalArmor",wornArmorItem=personalArmorItem&&document.parent?.system.wornArmor===document.id;
      const configurationRecord=document.documentName==="Item"&&STATUS_KINDS.includes(document.system.kind);
      const burst=document.type==="weapon"?burstSpecification(document.system):null;
      const bodyPriced=document.documentName==="Item"&&[...AERO_KINDS,"rollCage","heavyBrakes","heavyShocks","tireChains","lightTireChains","overdrive","heavyTransmission","ramplate","decoyRamplate","bumperSpikes","bodyBlades","wheelguard","radarCoat"].includes(document.system.kind);
      const pricedParent=bodyPriced&&document.parent?.type==="vehicle"?document.parent:null;
      const fullPrice=pricedParent?designFor(pricedParent):null;
      const withoutPrice=pricedParent?designFor(pricedParent,pricedParent.items.contents.filter(item=>item.id!==document.id).map(item=>item.toObject())):null;
      const choiceOptions=(values,selected)=>values.map(value=>({value,label:value.replace(/([a-z])([A-Z])/g,"$1 $2"),selected:value===selected}));
      // Combustion engines and tanks are offered only where the GM allows their publication (#27, #28).
      const gasAllowed=presetAllowed({flags:{"ballistic-asphalt":{source:GAS_SOURCE}}},worldPublications());
      const racingAllowed=presetAllowed({flags:{"ballistic-asphalt":{source:RACING_SOURCE}}},worldPublications());
      // Buses, ten-wheel trucks and car trailers are offered where the GM allows their publication (issue #28).
      const oversizedAllowed=presetAllowed({flags:{"ballistic-asphalt":{source:OVERSIZED_SOURCE}}},worldPublications());
      const trailersAllowed=presetAllowed({flags:{"ballistic-asphalt":{source:CAR_TRAILER_SOURCE}}},worldPublications());
      const busChoices=vehicle&&isBusBody(document.system.design.body)?busDesignerChoices(document.system.design):null;
      const truckChoices=vehicle&&isTruckCab(document.system.design.body)?truckDesignerChoices(document.system.design):null;
      const carTrailer=vehicle&&isCarTrailer(document.system.design.body);
      const waterChoices=vehicle&&isBoatHull(document.system.design.body)?boatDesignerChoices(document.system.design):vehicle&&isWatercraftFrame(document.system.design.body)?watercraftDesignerChoices(document.system.design):null;
      const hoverChoices=vehicle&&isHoverBody(document.system.design.body)?hoverDesignerChoices(document.system.design):null;
      const hoverStatus=vehicle&&isHoverBody(sailingBody(document.system))?hoverSheetStatus(document.system):null;
      const helicopterChoices=vehicle&&isHelicopterBody(document.system.design.body)?helicopterDesignerChoices(document.system.design):null;
      const helicopterStatus=vehicle&&isAirCapable(document.system.design)?helicopterSheetStatus(document.system):null;
      const oversizedChoices=busChoices??truckChoices;
      const boatStatus=vehicle&&isWaterBody(sailingBody(document.system))?(()=>{
        const b=document.system.turnState?.boat??{};
        const seaKey=state?.seaState??"calm";
        const draft=boatDraft(sailingBody(document.system),{hydrofoils:Boolean(document.system.design.hydrofoils),foilsRaised:Boolean(b.foilsRaised),externalKeel:Boolean(document.system.design.externalKeel),weightedKeel:Boolean(document.system.design.weightedKeel)});
        return {
          draft,
          foilsRaised:Boolean(b.foilsRaised),
          waterSpaces:b.waterSpaces??0,
          floodStage:b.floodStage??"dry",
          bilgePumpOn:Boolean(b.bilgePumpOn),
          anchorDeployed:Boolean(b.anchor?.deployed),
          anchorBottomed:Boolean(b.anchor?.bottomed),
          seaAnchorDeployed:Boolean(b.seaAnchor?.deployed),
          aground:Boolean(b.aground),
          capsized:Boolean(b.capsized),
          seaState:seaKey,
          seaLabel:SEA_STATES[seaKey]?.label??"Calm seas"
        };
      })():null;
      const hasBedBox=vehicle&&((isTruckCab(document.system.design.body)&&document.system.design.bed==="open")||isFlatbedTrailer(document.system.design.body))&&Boolean(document.system.design.bedBox);
      const armorSections=vehicle&&(document.system.design.sidecar||hasBedBox)?[{value:"body",label:"Vehicle body"},...(document.system.design.sidecar?[{value:"sidecar",label:"Sidecar"}]:[]),...(hasBedBox?[{value:"bedBox",label:carTrailer?"Flatbed armored box (6 base facings)":"Open-bed armored box (6 base facings)"}]:[])]:[];
      const tipper=vehicle&&active&&isTruckCab(document.system.design.body)&&document.system.design.bed==="tipper"?(()=>{
        const rec=document.system.turnState?.tipper??{position:0,mode:"idle",spilling:false};
        const percent=Math.round((rec.position??0)*100/TIPPER_MAX),turns=tipperTurnsLeft(rec);
        const status=rec.mode==="raising"?`Raising (${percent}%, ${turns} turn${turns===1?"":"s"} to full height)`:rec.mode==="lowering"?`Lowering (${percent}%, ${turns} turn${turns===1?"":"s"} to flat)`:percent>0?`Stopped at ${percent}% raised`:"Flat (lowered)";
        return {percent,mode:rec.mode??"idle",spilling:Boolean(rec.spilling),status:`${status}${rec.spilling?"; loose cargo spilling out":""}.`};
      })():null;
      const slickAllowed=presetAllowed({flags:{"ballistic-asphalt":{source:SLICK_SOURCE}}},worldPublications());
      const snowAllowed=presetAllowed({flags:{"ballistic-asphalt":{source:SNOW_TIRE_SOURCE}}},worldPublications());
      const plasticCoreAllowed=worldPublications().has(PLASTIC_CORE_SOURCE.publication);
      const shapeAllowed=worldPublications().has(BODY_OPTIONS_SOURCE.publication),boostersAllowed=worldPublications().has(PLANT_BOOSTER_SOURCE.publication);
      let trip=null,tripError="";
      if(vehicle&&this._rulesSupported)try{trip=readTripMass(document.system.tripMass,document.system.rules);}catch{tripError="Departure-mass data requires GM review. Preserve/export this record before conversion.";}
      if(vehicle&&!this._rulesSupported)tripError="Departure mass is unavailable for this unsupported record. Preserve/export it for GM review.";
      const tripPending=Boolean(document.system.turnState?.crash||document.system.turnState?.special);
      const tripDm=trip?damageModifier(trip.mass):null,tripDmLabel=tripDm===1/3?"1/3":tripDm===2/3?"2/3":String(tripDm);
      const tripStatus=tripError||(trip?`GM-recorded departure mass: ${trip.mass} lb; ordinary collision damage modifier ${tripDmLabel}.`:'No departure mass recorded. Ordinary collisions use the legacy design estimate with full magazines.');
      const equipmentLabels=itemActionLabels(document.items?.contents.filter(item=>item.type==="weapon")??[],{noun:"Weapon",fallback:"Unnamed weapon"});
      const linkLabelItems=document.items?.contents.filter(item=>item.type==="weapon"||LINK_KINDS.includes(item.system.kind)||deploymentMechanism(item))??[];
      const linkableItems=linkLabelItems.filter(item=>item.system.location!=="cargo"&&!item.system.pintle);
      const linkLabels=itemActionLabels(linkLabelItems,{noun:"Equipment",fallback:"Unnamed equipment"});
      // Classic p. 58: only the owner or GM can tell a decoy ram face from a real one.
      const inspector=equipmentInspector(document,game.user);
      const bombs=vehicle&&this._rulesSupported&&inspector?document.items.contents.filter(rammingBomb).map((item,i)=>({
        id:item.id,number:i+1,live:liveBomb(item),spent:item.system.bombSpent
      })):[];
      // Live grenades inside the vehicle this character occupies, for Throw grenade out.
      const insideGrenades=document.type==="driver"?insideGrenadeRows({sheetId:this.id,person:document,state,actors:game.actors?.contents??[...(game.actors??[])]}):[];
      // Live timed grenades in this pedestrian's reach, for Pick up and throw.
      const liveGrenades=document.type==="driver"&&state.active?(()=>{const token=this._characterToken();return token?liveGrenadeRows({sheetId:this.id,person:document,state,grenades:liveGrenadeChoices(token,state)}):[];})():[];
      return applyRigSheetContext({
        ...context,
        portableFireHelpId: `${this.id}-portable-fire-help`,
        grenadeTimerHelpId:`${this.id}-grenade-timer-help`,grenadeTargetHelpId:`${this.id}-grenade-target-help`,
        driverPaceHelpId:`${this.id}-driver-pace-help`,driverExitHelpId:`${this.id}-driver-exit-help`,
        boardingSeatHelpId:`${this.id}-boarding-seat-help`,boardingDoorHelpId:`${this.id}-boarding-door-help`,boardingJumpHelpId:`${this.id}-boarding-jump-help`,
        personalInjuryHelpId:`${this.id}-personal-injury-help`,
        personalInjuryKinds:injuryKind.options,personalInjuryKindSummary:injuryKind.summary,
        actionStatusHeadingId:`${this.id}-action-status-heading`,
        actionStatusText:this._actionFeedbackView().text,
        sweepCasualties:this._sweepCasualtyViews(state),maxFallInches:MAX_FALL_INCHES,attackErrorPrefix:`${this.id}-attack-error`,attackInputErrors:this._attackErrorView(),
        movementInputs:movementInputView(this._controlValues?.get("maneuver"),{writable:this._actionControlsWritable()}),
        ...this._movementAvailabilityView(state),
        sceneTargetHelpId: `${this.id}-scene-target-help`,sceneTargetStatusId: `${this.id}-scene-target-status`,
        salvoOptions:vehicle&&active&&inspector?sceneTokenCandidates(this._sceneTargetState()):[],
        sceneTargets:vehicle||document.type==="driver"?sceneTargetView(this._sceneTargetState()):null,
        sceneSourceHelpId:`${this.id}-scene-source-help`,sceneSourceStatusId:`${this.id}-scene-source-status`,sceneSources:vehicle?this._sourcePresentation():null,
        jumpMarkerAngle:vehicle&&game.user?.isGM?this._jumpMarkerAngle():"",
        // The Catalog From Hell jump controls (#37): for a jump saved under those rules, or with none saved while the world uses them.
        jumpCatalog:vehicle&&game.user?.isGM?(flight=>flight!=null?isCatalogFlight(flight):catalogJumpsOn())(document.system.turnState?.airborne):false,collisionPreviewId:`${this.id}-collision-preview`,fixedObstacles:vehicle&&game.user?.isGM&&active?this._fixedObstacleView():null,
        ditchFalls:vehicle&&game.user?.isGM&&active?this._ditchFallView():null,
        rubbleCollisions:vehicle&&game.user?.isGM&&active?this._rubbleCollisionView():null,
        tripHelpId:`${this.id}-trip-help`,tripStatusId:`${this.id}-trip-status`,tripErrorId:`${this.id}-trip-error`,tripInputError:this._tripMassError??"",tripStatus,tripUnsupported:Boolean(tripError),
        tripWritable:this.isEditable&&this._rulesSupported&&!tripError&&!state.active&&!tripPending,
        tripBlocked:state.active?"Record a new departure between encounters.":tripPending?"Resolve or review the pending maneuver/crash before recording a new departure.":"",
        editable: this.isEditable&&this._rulesSupported,
        movementPreviewStatusId:`${this.id}-movement-preview`,movementPreviewHelpId:`${this.id}-movement-preview-help`,movementPreviewText:this._movementPreviewText(),
        name: document.name,
        notes: document.system.notes,
        waterChoices,
        craft:vehicle&&inspector&&Object.hasOwn(BODIES,document.system.design.body)?craftView(document,state,worldPublications(),game.user.isGM):null,
        hull:vehicle?hullControl(document,state):null,
        boatStatus,
        hoverChoices,
        hoverStatus,
        helicopterChoices,
        helicopterStatus,
        hasBombBay:Boolean(helicopterStatus&&state.active&&document.items.some(i=>i.system.kind==="bombBay"&&i.system.location!=="cargo"&&i.system.durability?.value>0)),
        hasBombs:Boolean(helicopterStatus&&document.items.some(i=>["bomb","clusterBomb"].includes(i.system.kind)&&i.system.location!=="cargo")),
        reflexEvidence:vehicle?reflexEvidence(document.system):null,
        aerodynamicItem:document.documentName==="Item"&&AERO_KINDS.includes(document.system.kind),
        aeroMetal:document.system.aeroMetal,
        aeroMaterials:choiceOptions(armorTypeChoices(document.system.armorType),document.system.armorType),
        rulesReference:sourceLabel(source),
        burstReference:burst?.radius?`${burst.radius}″ pedestrian burst radius · ${burst.reference?"Compendium 2e (1990), p. 34":"entered weapon profile"}`:null,
        turretElevation:document.documentName==="Item"?turretElevationText(document.system):null,
        hardwareStatus:configurationRecord&&!personalItem?(document.system.durability.value>0?"Installed":"Disabled"):null,
        personalItem,
        personalFullLoad:personalItem&&document.system.fullLoad,
        bodyPriced,guardNeedsConfiguration:document.system.kind==="wheelguard"&&!document.system.guardConfigured,bodyPrice:fullPrice?{weight:fullPrice.weight-withoutPrice.weight,cost:fullPrice.cost-withoutPrice.cost}:null,
        wornArmorItem,
        groups: (personalItem?personalItemGroups(document):vehicle?vehicleGroups(document):groupsByType[document.type] ?? []).filter(group=>!configurationRecord||group.label!=="BA.Durability").map(group => ({
          label: game.i18n.localize(group.label),
          fields: group.rows.filter(([path])=>!bodyPriced||!["weight","cost"].includes(path)).map(([path, label, type, min, step]) => ({
            name: `system.${path}`, label: game.i18n.localize(label), type, min, step,
            value: foundry.utils.getProperty(document.system, path),locked:state.active&&!game.user.isGM||wornArmorItem&&path.startsWith("durability")||recordFieldLocked(document,path,game.user)
          }))
        })),
        hasEquipment: document.documentName === "Actor" && document.type === "vehicle",
        linkCommandHelp:vehicle&&inspector?linkCommandHelp({sheetId:this.id,items:document.items.contents,vehicle:document.system,vehicleUuid:document.uuid,state,labels:linkLabels}):{},
        timerAvailable:vehicle&&active&&inspector&&Boolean(freeTimer(operationalItems(document))),timerTurn:state.turn,timerPhase:state.phase,
        automaticGroundProfiles:vehicle&&inspector?document.items.filter(item=>item.system.kind==="projectedSpikes"&&item.system.location!=="cargo").map(item=>({name:item.name,distance:item.system.automaticGroundRange,configured:item.system.automaticGroundRange>=0.25,automatic:item.system.automatic})):[],
        // Component armor (Compendium 1990 p. 85): shown when the world allows the book, or when a part already carries some.
        // Only for a viewer who may inspect the vehicle: the rows name its weapons. A cycle shows only armor it already
        // carries, so it can be taken off.
        componentArmor:vehicle&&inspector?(rows=>vehicleFamily(document.system.design.body)==="cycle"?rows.filter(row=>row.fitted):rows.some(row=>row.fitted)||worldPublications().has(COMPONENT_ARMOR_SOURCE.publication)?rows:[])(document.items.filter(item=>item.system.location!=="cargo"&&!item.system.onSidecar&&componentArmorFits(item)).map(item=>({id:item.id,name:item.name,fitted:componentArmorFitted(item.system),left:componentArmorLeft(item.system),max:COMPONENT_ARMOR_MAX,set:(count=>count>1?count:0)(componentArmorSet(document.items.contents,item).length)}))):[],
        // Weapon pods (Compendium 1990 p. 83): the pair on the sides, and each weapon that can go in one.
        // A cargo box of grenades (Classic p. 34): the vehicle's boxes, and what someone aboard can take out.
        grenadeBoxes:vehicle&&inspector?boxPanel(document.items.contents):null,
        boxGrenades:document.type==="driver"?takeRows(vehiclesAboard(document,state,[...(game.actors??[])])):[],
        boxMagazines:document.type==="driver"?magazineBoxTakeRows(vehiclesAboard(document,state,[...(game.actors??[])])):[],
        cargoRack:vehicle&&inspector?rackPanel(document.items.contents):null,
        satelliteStation:vehicle&&inspector?stationPanel(document.items.contents,encounter()):null,
        ammoBoxes:vehicle&&inspector?ammoBoxView(document.items.contents,{publications:worldPublications()}):null,
        convertible:vehicle&&active&&inspector&&convertibleOf(document.items.contents)?convertibleStatus(document.items.contents,state):null,
        sunroof:vehicle&&active&&inspector&&sunroofOf(document.items.contents)?{
          ...sunroofStatus(document.items.contents,state),
          occupant:document.system.crew.map(member=>game.actors.get(member.actorId)).find(person=>person&&throughSunroof(document,person,state))?.name
        }:null,
        cargoDoors:vehicle&&active&&inspector?cargoDoorView(document.items.contents,document.system.design.body,state):[],
        detectorRange:game.user.isGM&&["vehicle","driver"].includes(document.type)?detectorRange(document):0,
        ejectors:vehicle&&inspector&&state.active?document.items.filter(ejectable).map(item=>({id:item.id,name:item.name,disarmed:disarmed(item.system,state)})):[],
        crewSeal:vehicle&&inspector?crewSealView(document.system,document.items.contents,encounter()):null,
        solarPanels:vehicle&&inspector?solarChargeView(solarPanelView(document.items.contents,encounter()),document.system.power):null,
        // The carrier's panel: on a vehicle that has one, or on a car in a world that allows its book.
        carTopCarrier:vehicle&&inspector?(panel=>panel.fitted||panel.carried.length||(panel.max&&worldPublications().has(CARRIER_SOURCE.publication))?{...panel,editable:mayAddEquipment(document,game.user)||!refitRefusal(document,game.user)}:null)(carrierPanel(document.items.contents,{body:document.system.design.body,spaces:BODIES[document.system.design.body]?.[3]??0})):null,
        weaponPods:vehicle&&inspector?(pods=>pods.length||(worldPublications().has(POD_SOURCE.publication)&&bodyPodCapacity(document.system.design.body))?{pods,max:bodyPodCapacity(document.system.design.body),armorMax:POD_ARMOR_MAX,...((pair,top)=>({size:pair[0]?.size??1,armor:pair[0]?.armorMax??0,rocketOnly:pair[0]?.rocketOnly??false,ejection:pair[0]?.ejector??false,hasPair:pair.length>0,ejectable:pair.some(pod=>pod.ejector&&!pod.gone),
            canEject:pair.some(pod=>pod.ejector&&!pod.gone)||Boolean(top?.ejector&&!top.gone),top:{fitted:Boolean(top),size:top?.size??1,armor:top?.armorMax??0,rocketOnly:top?.rocketOnly??false,ejection:top?.ejector??false,ejectable:Boolean(top?.ejector&&!top.gone),none:vehicleFamily(document.system.design.body)==="cycle",turret:document.items.some(occupiesTurretPosition)}}))(pods.filter(pod=>pod.side!=="top"),pods.find(pod=>pod.side==="top")),
          weapons:pods.length?document.items.filter(item=>item.type==="weapon"&&item.system.location!=="cargo"&&!item.system.onSidecar&&!item.system.personal&&!item.system.pintle&&!isTurretMount(item.system.mount)).map(item=>({id:item.id,name:item.name,side:podded(item)?item.system.podSide:"",sides:pods.filter(pod=>!pod.gone&&pod.side!==item.system.podSide).map(pod=>pod.side)})):[]}:null)(podRows(document.items.contents)):null,
        // Armored hubs (Compendium 1990 p. 85): one row for each outside wheel that faces a side, on the same terms.
        armoredHubs:vehicle&&inspector?(rows=>rows.some(row=>row.fitted)||worldPublications().has(HUB_SOURCE.publication)?rows:[])(hubRows(document.system.design,document.items.contents,ARMOR[document.system.design.armorType]?.[1]??1)):[],
        metalHubMax:vehicle&&inspector?metalHubMax(document.system.design):0,
        // Laser guidance (Compendium 1990 p. 83): the vehicle's lasers and rocket weapons, on the same terms.
        laserGuidance:vehicle&&inspector?(rows=>rows.some(row=>row.guided)||worldPublications().has(GUIDANCE_SOURCE.publication)?rows:[])(document.items.filter(item=>item.system.location!=="cargo"&&(canGuide(item)||canBeGuided(item))).map(item=>({id:item.id,name:item.name,laser:canGuide(item),guided:canGuide(item)?guidingLaser(item.system):guidedRocket(item.system)}))):[],
        // Radar-seeking rockets (p. 83): the vehicle's rocket weapons, on the same terms.
        radarSeekers:vehicle&&inspector?(rows=>rows.some(row=>row.seeking)||worldPublications().has(SEEKER_SOURCE.publication)?rows:[])(document.items.filter(item=>item.system.location!=="cargo"&&(seekingRocket(item)||canSeekRadar(item))).map(item=>({id:item.id,name:item.name,seeking:seekingRocket(item),armed:item.system.seekerArmed===true}))):[],
        // Leave the removal control available when a draft edit invalidates the fitting.
        pintles:vehicle&&inspector?document.items.filter(item=>item.type==="weapon"&&(item.system.pintle||
          !state.active&&!document.system.initialized&&mayAddEquipment(document,game.user)&&worldPublications().has(PINTLE_SOURCE.publication)&&
          (sunroofOf(document.items.contents)||convertibleOf(document.items.contents))&&!pintleOf(document.items.contents)&&pintleCandidate(item,document.items.contents)))
          .map(({id,name,system:d})=>({id,name,fitted:d.pintle,editable:!state.active&&!document.system.initialized&&mayAddEquipment(document,game.user),
            facing:d.mount,price:150*d.spaces,weight:20*d.spaces,shield:d.tripodShield,dp:d.durability.value})):[],
        weaponCovers:vehicle&&inspector?
          document.items.filter(item=>item.type==="weapon"&&(item.system.weaponCover
            ? coverCandidate(item)||(!state.active&&mayAddEquipment(document,game.user))
            : coverCandidate(item)&&!state.active&&coverFamily(vehicleFamily(document.system.design.body))&&mayAddEquipment(document,game.user)&&worldPublications().has(COVER_SOURCE.publication)))
            .map(item=>({id:item.id,name:item.name,fitted:Boolean(item.system.weaponCover),canSet:item.system.weaponCover&&coverCandidate(item),closed:coverClosed(item.system),...coverQuote(item.system)})):[],
        distanceRockets:vehicle&&inspector?document.items.contents.flatMap(distanceRows):[],
        rangeOrders:vehicle&&!state.active&&worldPublications().has("catalog-2036-1986"),
        catalogFittings:vehicle&&inspector?catalogFittings(document.system,document.items.contents,worldPublications()):[],
        // Fire insulation (Compendium 1990 p. 86), on the same terms as component armor.
        fireInsulation:vehicle&&inspector?(rows=>vehicleFamily(document.system.design.body)==="cycle"?rows.filter(row=>row.insulated):rows.some(row=>row.insulated)||worldPublications().has(FIRE_INSULATION_SOURCE.publication)?rows:[])(document.items.filter(item=>item.system.location!=="cargo"&&!item.system.onSidecar&&(fireInsulationFits(item)||item.system.pintle&&fireInsulated(item.system))).map(item=>({id:item.id,name:item.name,insulated:fireInsulated(item.system)}))):[],
        wheelguards:vehicle?concealWheelguardRows(document.items.filter(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo").map(item=>({id:item.id,name:item.name,decoy:item.system.guardFake===true,corner:item.system.guardCorner?`${item.system.guardCorner}${guardsAtPosition(document.system.design,item.system.guardCorner)>1?(guardPair(item)?", back pair":", front pair"):""}`:"Unassigned",plastic:item.system.guardArmor?.max??0,metal:item.system.guardMetal?.max??0,remaining:item.system.guardFake?(item.system.guardArmor?.value?"decoy, whole":"decoy, destroyed"):`${item.system.guardArmor?.value??0} armor + ${item.system.guardMetal?.value??0} metal remaining`,positions:[...new Set(wheelPositions(document.system.design,document.system.design.wheels))].map(value=>({value,label:value,selected:value===item.system.guardCorner}))})),document.items.contents,{inspector}):[],
        remoteMineFields:vehicle&&state.active?remoteMineFields(document,state):[],
        searchlights:vehicle?installedLights(document).map((item,index)=>({id:item.id,number:index+1,name:item.name,condition:`${item.system.durability.value} / ${item.system.durability.max} DP`,last:searchlightStatus(item.system.searchlightState,{active:state.active,turn:`${state.id}:${state.turn}`})})):[],
        knownWeapons:vehicle?knownWeapons(document.items.contents,state):[],
        weaponDeclaration:vehicle?this._declaredPorts():[],
        fakeTurret:document.type==="component"&&document.system.kind==="fakeTurret",
        fakePorts:document.type==="component"&&document.system.kind==="fakeWeapon"?PORT_CLASSES.map(value=>({value,label:DECLARATION_CLASSES[value],selected:value===document.system.portClass})):[],
        brushBlades:vehicle?document.items.filter(item=>item.system.kind==="brushcutter"&&item.system.retractableBlade&&item.system.location!=="cargo").map(item=>({id:item.id,name:item.name,raised:item.system.turretRaised,pending:Boolean(item.system.turretOperation?.encounter)})):[],
        popupTurrets:vehicle?document.items.filter(item=>item.system.kind==="turret"&&item.system.popUp&&item.system.location!=="cargo").map(item=>({id:item.id,name:item.name,raised:item.system.turretRaised,pending:Boolean(item.system.turretOperation?.encounter)})):[],
        guardActuators:vehicle?document.items.filter(item=>item.system.kind==="guardActuator"&&item.system.location!=="cargo").map(item=>({id:item.id,name:item.name,configured:item.system.guardMembers?.length===2,pending:Boolean(item.system.guardOperation?.encounter),raised:item.system.guardMembers?.length===2&&item.system.guardMembers.every(id=>document.items.get(id)?.system.guardRaised===true),members:document.items.filter(guard=>guard.system.kind==="wheelguard"&&guard.system.location!=="cargo").map(guard=>({value:guard.id,label:`${neutralizeDecoyName(guard,{inspector})} · ${guard.system.guardCorner||"unassigned"}`,checked:(item.system.guardMembers??[]).includes(guard.id)}))})):[],
        crewMechanismHelp:vehicle?crewMechanismHelp({sheetId:this.id,items:document.items.contents,vehicle:document.system,vehicleUuid:document.uuid,state}):{},
        utilityCommandHelp:this._utilityHelpView(state,inspector),
        ...(vehicle&&this._rulesSupported&&inspector?cycleControlsContext({sheetId:this.id,vehicle:document,items:document.items.contents,state,crew:document.system.crew.map(member=>game.actors.get(member.actorId)).filter(person=>person?.type==="driver")}):{}),
        areaSweep:vehicle&&this._rulesSupported&&inspector?areaSweepContext({sheetId:this.id,items:document.items.contents,system:document.system,state,inEncounter:active,labels:equipmentLabels}):null,
        vehicleLaunchers:vehicle&&inspector&&document.items.some(vehicleLauncherItem),
        rockets:vehicle&&this._rulesSupported&&inspector?document.items.contents.filter(booster).map(item=>{
          const {weight,rocketBurn,mount,podSide="",rocketSpent,durability}=item.system;
          return {id:item.id,weight,burn:rocketBurn,mount,podSide,left:remaining(item),
            available:!rocketSpent&&durability.value>0,edit:!document.system.initialized&&!state.active,
            mounts:boosterMounts.map(value=>({value,selected:value===mount})),
            pods:["","left","right","top"].map(value=>({value,label:value||"Body",selected:value===podSide}))};
        }):[],
        foils:vehicle&&this._rulesSupported&&inspector?foilPanel(document,worldPublications()):null,
        chutes:vehicle&&this._rulesSupported&&inspector?document.items.contents.filter(item=>isChute(item.system)&&item.system.durability.value>0)
          .map(({name,id,system})=>({name,id,status:system.chuteState,open:system.chuteState==="open",packed:system.chuteState==="packed"})):[],
        lossTriggers:vehicle&&this._rulesSupported&&inspector?triggerRows(document):[],
        bombs,hasLiveBomb:bombs.some(bomb=>bomb.live),
        bumpers:vehicle&&this._rulesSupported&&inspector?bumperRows(document):[],
        radarPanel:vehicle&&inspector&&this._rulesSupported?radarPanel(document):null,
        responseLinks:vehicle&&inspector?responseRows(document):[],
        guidance:vehicle&&inspector&&this._rulesSupported?guidanceView(document,state):null,
        autopilot:vehicle&&inspector?autopilotView(document,state):null,
        targeting:vehicle&&inspector?targetingView(document):null,softwareRows:vehicle&&inspector?softwareRows(document,state):[],surgeRows:vehicle&&inspector?document.items.contents.filter(surgeHeld).map(item=>({name:item.name,points:item.system.surgeHeld})):[],computerGunnerRows:vehicle&&inspector?computerGunnerRows(document,state):[],
        secondDriver:vehicle&&inspector?secondDriverPanel(document):null,
        bodyFreezer:vehicle&&inspector?bodyFreezerPanel(document):null,
        secondPlant:vehicle&&inspector?secondPlantPanel(document,{active:Boolean(state?.active)}):null,
        gunnerTurrets:vehicle&&inspector?document.items?.filter(item=>item.system.kind==="turret"&&item.system.manned===true&&item.system.location!=="cargo").map(item=>({id:item.id,name:item.name,gunner:game.actors.get((document.system.crew??[]).find(member=>member.role==="gunner"&&member.actorId===item.system.assignedCrew)?.actorId)?.name??"No gunner",people:[{value:"",label:"No gunner",selected:!item.system.assignedCrew},...(document.system.crew??[]).filter(member=>member.role==="gunner").map(member=>({value:member.actorId,label:game.actors.get(member.actorId)?.name??"Missing crew",selected:member.actorId===item.system.assignedCrew}))]}))??[]:[],
        safetySeats:document.items?.filter(item=>item.system.kind==="safetySeat"&&item.system.location!=="cargo").map(item=>({id:item.id,name:item.name,harness:item.system.seatHarness,occupant:game.actors.get(item.system.assignedCrew)?.name??"Unassigned",people:(document.system.crew??[]).map(member=>({value:member.actorId,label:game.actors.get(member.actorId)?.name??"Missing crew",selected:member.actorId===item.system.assignedCrew}))}))??[],
        ejectionSeats:vehicle&&inspector?document.items?.filter(ejectionSeatItem).map(item=>{
          const pending=ejectionSeatPending(item,state);
          const spent=item.system.ejectionState?.spent===true;
          const mode=ejectionSeatMode(item);
          const remaining=pending?Math.max(0,item.system.ejectionState.pending.due-phaseStamp(state)):0;
          return {id:item.id,name:item.name,mode,modeLabel:mode==="none"?"no glider or chute":mode==="parachute"?"parachute":"hang glider",occupant:game.actors.get(item.system.assignedCrew)?.name??"Unassigned",pending,remaining,spent,working:(item.system.durability?.value??0)>0,people:[{value:"",label:"Unassigned",selected:!item.system.assignedCrew},...(document.system.crew??[]).map(member=>({value:member.actorId,label:game.actors.get(member.actorId)?.name??"Missing crew",selected:member.actorId===item.system.assignedCrew}))]};
        })??[]:[],
        // Classic p. 55: a viewer who may not inspect the vehicle sees its weapons only as declared ports.
        equipment: concealEquipmentRows(document.items?.contents.map(item => {
          const weapon=item.type==="weapon",energy=item.system.kind==="laser",feeds=weapon&&!energy?magazineFeeds(item.system):[];
          const aimingAid=AIMING_KINDS.includes(item.system.kind);
          const explicitLink=LINK_KINDS.includes(item.system.kind);
          let pairFeed=null;
          if(explicitLink&&inspector){
            const fitted=fittedFeed(item);
            if(fitted)pairFeed={...item.system.sharedMagazine,fitted};
            else if(!state.active&&mayAddEquipment(document,game.user)&&worldPublications().has(SHARED_SOURCE.publication)){
              try{
                const {max}=newSharedMagazine(document.items.contents,item);
                const [gun]=magazinePair(document.items.contents,item);
                pairFeed={max,fitted,...sharedQuote(gun.system)};
              }catch{/* Only eligible pairs offer a fitting. */}
            }
          }
          const deployment=explicitLink?deploymentLinkContext({sheetId:this.id,link:item,items:document.items.contents,design:document.system.design,state,labels:linkLabels}):{};
          const member=document.system.crew?.find(member=>crewPosition(member)===item.system.aimingPosition);
          return {id:item.id,name:equipmentDisplayName(item,{inspector}),concealed:concealedRamFace(item,{inspector}),weaponOrdinal:equipmentLabels.get(item.id)?.ordinal,weaponDisplayName:equipmentLabels.get(item.id)?.name,weaponActionLabel:equipmentLabels.get(item.id)?.label,weapon,energy,mount:item.system.mount,ammo:feeds.reduce((total,feed)=>total+feed.ammunition.value,0),durability:item.system.durability.value,automatic:item.system.automatic,timerStatus:inspector&&item.system.timer?.device?timerText(item.system.timer):"",magazineSwitch:item.system.magazineSwitch,magazineCompatible:weapon&&!energy&&!item.system.disposable&&!item.system.rocketMagazine,
            ...(weapon&&vehicle?vehicleLauncherContext({sheetId:this.id,weapon:item,items:document.items.contents,system:document.system,state,inEncounter:active}):{}),
            paidHardware:weapon&&!energy&&!item.system.disposable&&!item.system.rocketMagazine&&vehicle&&refitRefusal(document,game.user)===null&&document.system.initialized&&!active?paidHardwareContext(document,item):null,
            ...(weapon&&vehicle&&active?weaponAvailabilityContext({sheetId:this.id,weapon:item,items:document.items.contents,vehicle:document.system,state}):{}),
            ...(weapon&&vehicle&&active&&item.system.link?legacyLinkAvailabilityContext({sheetId:this.id,weapon:item,items:document.items.contents,vehicle:document.system,vehicleUuid:document.uuid,state,labels:equipmentLabels}):{}),
            ...deployment,pairFeed,hasLinkControls:!deployment.deploymentLink||!state.active,linkActionLabel:explicitLink?linkLabels.get(item.id)?.label:undefined,linkDisplayName:explicitLink?linkLabels.get(item.id)?.name:undefined,explicitLink,legacyLink:weapon&&Boolean(item.system.link),statusComponent:STATUS_KINDS.includes(item.system.kind),
            linkSummary:(item.system.linkMembers??[]).map(id=>linkLabels.get(id)?.label??"Missing installed item").join(", ")||"Choose supported equipment or other links",
            linkAimChoices:explicitLink?document.items.filter(other=>other.type==="weapon"&&other.system.location!=="cargo"&&!DROPPED_KINDS.includes(other.system.kind)).map(other=>({value:other.id,label:`${other.name} · ${other.system.mount}`,selected:other.id===item.system.linkAimedWeapon})):[],
            linkChoices:explicitLink?linkableItems.filter(other=>other.id!==item.id).map(other=>({value:other.id,label:linkLabels.get(other.id).label,checked:(item.system.linkMembers??[]).includes(other.id)})):[],
            aimingAid,aimingNeedsWeapon:["singleComputer","neuralAim"].includes(item.system.kind),aimingSummary:member?`Assigned: ${game.actors.get(member.actorId)?.name??"Missing crew"}${item.system.aimingMount?`, ${aidPosition(document.items.contents,item.system)}`:""}`:"Choose an aiming assignment",
            aimingPeople:aimingAid?(document.system.crew??[]).filter(member=>crewPosition(member)).map(person=>({value:person.actorId,label:`${game.actors.get(person.actorId)?.name??"Missing crew"} · ${person.role}`,selected:person.actorId===(item.system.kind==="aimingComputer"||item.system.kind==="vehicleComputer"?member?.actorId:item.system.assignedCrew)})):[],
            aimingWeapons:aimingAid?document.items.filter(other=>other.type==="weapon").map(other=>({value:other.id,label:`${other.name} · ${weaponPosition(other.system)}`,selected:other.id===item.system.assignedWeapon})):[],
            variablePod:active&&inspector&&(explicitLink?guidedPodLink(document,item):item.system.variablePod&&!item.system.laserGuided),salvoRows,
            mixedLoad:mixedLoadContext(item,feeds,{sheetId:this.id,active,initialized:Boolean(document.system.initialized),vehicle,allowed:worldPublications()}),
            feeds:feeds.map((feed,index)=>({value:feed.id,label:`${index?`Extra ${index}`:"Built-in"} (${feed.ammunition.value}/${feed.ammunition.max})`,selected:feed.id===(item.system.selectedMagazine??"")}))};
        }) ?? [],document.items?.contents??[],{inspector}),
        weaponsConcealed:vehicle&&weaponsConcealed(document.items?.contents,{inspector}),
        // A race's line and lap count (issue #28): the GM starts one from a vehicle's or character's sheet (Classic p. 5).
        pursuit:vehicle&&game.user.isGM&&state.active?{ahead:PURSUIT_AHEAD,min:PURSUIT_CLEARANCE,max:PURSUIT_AHEAD_MAX}:null,
        luckRollHelpId:`${this.id}-luck-roll-help`,
        race:raceView(state,document.uuid),raceSetup:game.user.isGM&&state.active&&!state.race&&(vehicle||document.type==="driver")?{checkpoints:Array.from({length:MAX_CHECKPOINTS},(_,index)=>({index,label:index+1})),lines:raceLineChoices(game.scenes?.get?.(encounterSceneId(state))??canvas.scene)}:null,
        combatActor:vehicle||document.type==="driver",nightCombat:state.nightCombat,buildingScenario:state.buildingScenario===true,firingWeatherChoices:Object.entries(FIRING_WEATHER).map(([value,label])=>({value,label,selected:value===(state.firingWeather??"clear")})),personalVisionStatus:document.type==="driver"?personalVision(document,{night:state.nightCombat}):null,
        // A stopped hit's reason is read from the GM-only hit store (shown on the GM's sheet only).
        reconcileNotes:game.user.isGM&&Array.isArray(state.reconcile)?state.reconcile.filter(note=>typeof note?.id==="string"&&typeof note.text==="string").map(note=>{const detail=game.user?.isGM&&typeof note.hit==="string"&&note.stored!==false?stopDetails()[note.hit]:undefined;return typeof detail==="string"?{...note,text:`${note.text} ${detail}`}:note;}):[],
        vehicle, gm:game.user.isGM, active,carrierFitted:Boolean(vehicle&&fittedCarrier(document.items.contents)),removeAllowed:mayRemoveEquipment(document,game.user),addAllowed:mayAddEquipment(document,game.user),presetAllowed:mayAddEquipment(document,game.user)||game.user.isGM||refitRefusal(document,game.user)===null, encounterActive:state.active,gmEncounterHelp:vehicle||document.type==="driver"?this._gmEncounterHelp(state):{},phaseStatus:this._phaseStatusView(state),...this._phaseEndRecovery(state),initialized:vehicle&&document.system.initialized,
        profileLabel:this._rulesSupported?"BA.Profile.Legacy":"BA.Profile.Unsupported",
        conditionChoices:vehicle?[["surface","Surface",SURFACES],["weather","Weather",WEATHER],["bank","Bank direction",BANKS]].map(([key,label,values])=>({input:`condition${key[0].toUpperCase()+key.slice(1)}`,label,options:Object.entries(values).map(([value,label])=>({value,label,selected:value===roadConditions(document.system.conditions)[key]}))})):[],
        conditionLabel:vehicle?Object.entries(roadConditions(document.system.conditions)).map(([key,value])=>({surface:SURFACES,weather:WEATHER,bank:BANKS}[key][value])).concat(document.system.straddling?["straddling surfaces"]:[]).join(" · "):"",
        character:document.documentName==="Actor"&&document.type==="driver",
        escapeFlight:document.type==="driver"&&(flight=>flight?{...flight,isGlider:flight.mode==="glider",isClimb:flight.mode==="climb",isParachute:flight.mode==="parachute",parachuteLandings:document.system.parachuteLandings??0}:null)(activeEscapeFlight(document.system,state)),
        needleDrugStatus:document.type==="driver"&&document.system.needleDrug?.active&&document.system.needleDrug.encounter===state.id?`${document.system.needleDrug.drug} needle active (${document.system.needleDrug.remaining} DP remaining)`:null,
        canLaunchHangGlider:document.type==="driver"&&state.active&&document.system.onFoot!==false&&!activeEscapeFlight(document.system,state)&&document.items.some(item=>personalHangGliderItem(item)&&!item.system.storedIn&&(item.system.durability?.value??0)>0),
        parachuteLandings:document.type==="driver"?document.system.parachuteLandings??0:0,
        meleeWeapons:document.type==="driver"?document.items.filter(item=>item.type==="weapon"&&item.system.personal&&!item.system.storedIn).map(item=>({value:item.id,label:item.name})):[],
        hasPike:document.type==="driver"&&document.items.some(item=>isPike(item)&&!item.system.storedIn&&(item.system.durability?.value??0)>0),
        showMeleePanel:document.type==="driver"&&(document.system.onFoot!==false||document.items.some(item=>isPike(item)&&!item.system.storedIn&&(item.system.durability?.value??0)>0)),
        personalLoad:document.type==="driver"?carriedGE(document.items.contents,personalCarryLimit(document.system)):0,
        personalCapacity:document.type==="driver"?personalCarryLimit(document.system):0,
        ...(document.type==="driver"?tripodPurchaseContext({allowed:preset=>presetAllowed(preset,worldPublications()),labelOf:presetListLabel}):{}),
        pedestrianDischargerPresets:document.type==="driver"&&worldPublications().has(PEDESTRIAN_DISCHARGER_SOURCE.publication)?buyListOrder(eligiblePedestrianDischargers().filter(key=>presetAllowed(PRESETS[key],worldPublications())).map(key=>[key,PRESETS[key]]),(_,key)=>pedestrianDischargerSpec(key).totalCost).map(([key,preset])=>{const spec=pedestrianDischargerSpec(key);return {value:key,label:`${presetListLabel(preset)} · ${PEDESTRIAN_DISCHARGER_GE} GE · $${spec.totalCost}`};}):[],
        personalPresets:buyListOrder(Object.entries(PERSONAL_PRESETS).filter(([,item])=>presetAllowed(item,worldPublications())),personalLoadedPrice).map(([value,item])=>({value,label:`${presetListLabel(item)} · ${item.system.fullLoad?"full carrying load":`${item.system.ge} GE`} · $${personalLoadedPrice(item)}${personalPresetAmmoNote(item.system)}`})),
        personalPowerPacks:document.type==="driver"?document.items.filter(item=>item.system.kind==="personalPowerPack").map(item=>({value:item.id,label:`${item.name} · ${Math.floor(item.system.power.value/15)} laser / ${Math.floor(item.system.power.value/5)} rifle / ${Math.floor(item.system.power.value/3)} pistol shots of power` })):[],
        personalEquipment:document.type==="driver"?personalEquipmentRows(document,{reloadErrors:this._actionControlsWritable()?this._reloadInputErrors:undefined,id:this.id}):[],
        insideGrenades,liveGrenades,hasGrenades:document.type==="driver"&&(insideGrenades.length>0||liveGrenades.length>0||document.items.some(item=>["personalGrenade",LIMPET_MINE_KIND,"personalGrenadeLauncher"].includes(item.system.kind)||tripodLauncherItem(item)||Boolean(attachedRifleGrenade(item)))),
        hasExplosives:document.type==="driver"&&document.items.some(item=>([LIMPET_MINE_KIND,LIMPET_BEACON_KIND,PLASTIQUE_KIND].includes(item.system.kind)&&(item.system.charges?.value??0)>0)||item.system.kind===PEDESTRIAN_DISCHARGER_KIND),
        limpetBeacons:state.active?(state.limpetBeacons??[]).filter(entry=>vehicle?entry.vehicleUuid===document.uuid:true).map(entry=>({id:entry.id,label:`${entry.vehicleName} (${entry.side} facing) · ${entry.active?"active (+2 guided, 4\" 2-in-6)":"switched off"}`,active:entry.active})):[],
        radioChoices:document.type==="driver"&&state.active&&carriedRadio(document.items.contents,"radioSender")?radioChoices(document,state):[],
        radioGrenadeAllowed:document.type==="driver"&&worldPublications().has(GRENADE_RADIO_TRIGGER_SOURCE.publication)&&worldPublications().has(RADIO_SOURCE.publication),
        canFitRadio:document.type==="driver"&&Boolean(carriedRadio(document.items.contents,"radioDetonator")),
        wiredExplosives:document.type==="driver"&&state.active?(state.explosives??[]).filter(entry=>entry.trigger==="wired"&&entry.actor===document.uuid).map(entry=>({id:entry.id,label:`${entry.name} (${entry.wireLength}" wire)`})):[],
        explosivePending:(state.explosives??[]).filter(entry=>entry.actor===document.uuid).map(entry=>entry.trigger==="radio"?entry.name+" (radio)":entry.trigger==="wired"?`${entry.name}: wired (${entry.wireLength}" wire)`:`${entry.name}: ${entry.delay}-s timer (turn ${Math.floor(entry.detonatesAt/5)+1}, phase ${entry.detonatesAt%5+1})`).join("; "),
        grenadePending:(state.grenades??[]).filter(grenade=>(grenade.radioOwner??grenade.actor)===document.uuid).map(grenade=>{if(grenade.heldBy===document.uuid)return `${grenade.type}: in hand; goes off at the end of this phase`;const lands=grenade.fuse==="timer"?Math.min(grenade.landsAt,grenade.detonatesAt):grenade.landsAt;return `${grenade.type}: ${grenade.status}; lands turn ${Math.floor(lands/5)+1}, phase ${lands%5+1}; ${grenade.fuse==="impact"?"impact fuse":grenade.fuse==="radio"?"radio trigger":`timer ends turn ${Math.floor(grenade.detonatesAt/5)+1}, phase 5`}`;}).join("; "),
        hasPortableExtinguisher:document.type==="driver"&&document.items.some(item=>item.system.kind==="personalExtinguisher"),
        aquatic:document.type==="driver"?aquaticPanel(document,state):null,
        personalPending:document.system.personalOperation?.encounter?`${Math.max(0,document.system.personalOperation.at-phaseStamp(state))} phases of ${document.system.personalOperation.kind==="portableKit"?(document.items.get(document.system.personalOperation.item)?.system.kind==="personalFieldRadio"?"changing the field radio":"changing the medical kit"):document.system.personalOperation.kind===SWIM_FINS_KIND?"changing swim fins":document.system.personalOperation.kind===GYRO_RELOAD_KIND?"reloading a gyroslugger":document.system.personalOperation.kind==="backpackStorage"?"backpack access":document.system.personalOperation.kind==="grenadeSetting"?"setting a grenade timer":document.system.personalOperation.kind==="grenadeBox"?"taking a grenade from cargo":document.system.personalOperation.kind==="ammoBoxMagazine"?"taking a magazine from cargo":"reloading"} remain; ${document.system.personalOperation.kind==="grenadeSetting"&&document.system.onFoot===false?"driving stays available, other actions are unavailable":"other actions are unavailable"}.`:null,
        ...(document.system.personalOperation?.kind===PEDESTRIAN_DISCHARGER_SETUP_OP&&document.system.personalOperation?.encounter?{personalPending:`${Math.max(0,document.system.personalOperation.at-phaseStamp(state))} phases of setting up a pedestrian discharger remain; other actions are unavailable.`}:{}),
        personalEffectRows:document.type==="driver"?Object.entries(effectDurations(document.system.personalEffects)).filter(([,phases])=>phases>0).map(([key,phases])=>({label:({unconscious:"Unconsciousness",stunned:"Vehicle / weapon controls disabled",blind:"Blindness",gasSevere:"Severe irritant exposure",gasMild:"Mild irritant exposure"})[key],seconds:phases/5})):[],
        personalImpairment:document.type==="driver"?personalImpairment(document.system):null,
        medicalStatus:document.type==="driver"?medicalStatus(document.system.health.value,document.system.medical):null,
        medicalLog:document.system.medical?.log??[],
        medicalResponsive:document.system.medical?.responsive??false,
        pickingUpCycle:state.active&&document.system.boarding?.action==="pickUpCycle",
        boardingPending:document.system.boarding?.encounter?`${document.system.boarding.action==="changeDriver"?"Taking the driver's seat":document.system.boarding.action==="pickUpCycle"?"Picking up a cycle":document.system.boarding.motion?document.system.boarding.motion+" wind shell":document.system.boarding.shell?(document.system.boarding.open?"Raising body shell":"Lowering body shell"):document.system.boarding.action}: ${state.active?Math.max(0,document.system.boarding.at-phaseStamp(state))+" phases remaining":"unfinished; a new encounter cancels the action"}`:null,
        ignitionRows:this._rulesSupported?ignitionRows(document,game.actors,game.user,globalThis.canvas?.scene?.tokens?.contents):[],
        ignitionStatus:vehicle?(document.system.ignition.operation?.encounter?"Starting":document.system.ignition.running?"Running":"Switched off"):null,
        plantDrowned:vehicle?drownedText(document.items.find(item=>item.system.kind==="plant"&&item.system.location!=="cargo")?.system,game.time?.worldTime,secondsPerHour()):"",
        openDoors:vehicle&&!isFunnyCar(document.system.design.body)?["left","right"].filter(side=>document.system.doors[side]).join(", "):null,
        shellStatus:vehicle&&isFunnyCar(document.system.design.body)?(shell=>shell==="closed"?null:shell==="open"?"raised (front and side armor exposed)":`${shell} (front and side armor exposed)`)(shellState(document.system.doors)):null,
        ...(document.type==="driver"?meleeAvailabilityContext({sheetId:this.id,person:document,state,owner:document.testUserPermission(game.user,"OWNER")}):{}),
        firstAidHelpId:`${this.id}-first-aid-unavailable`,
        medicalHelpers:document.type==="driver"?game.actors.filter(actor=>actor.type==="driver"&&actor.id!==document.id&&conscious(actor.system)).map(actor=>({id:actor.id,name:actor.name})):[],
        pedestrian:document.type==="driver"?(()=>{const wpm=weightSpeedPenaltyMph(document),base=normalRunningSpeed(document.system,{weightPenaltyMph:wpm});return {onFoot:document.system.onFoot,prone:document.system.pedestrian.prone,standing:Boolean(document.system.pedestrian.standingUntil),speed:pedestrianSpeed(document.system,null,{weightPenaltyMph:wpm}),chosenSpeed:Math.min(document.system.pedestrian.speed??base,base),sprintSeconds:(document.system.pedestrian.sprintPhases??0)/5,restSeconds:Math.max(0,restRequired(document.system.pedestrian)-(document.system.pedestrian.restPhases??0))/5};})():null,
        pedestrianPaces:document.type==="driver"?offeredPaces(document.system).map(pace=>({...pace,selected:pace.value===(document.system.pedestrian.pace??"run")})):[],
        personalCoverChoices:document.type==="driver"?[["open","Open ground"],["rubble","Rubble / partial concealment"],["peeking","Peeking from solid cover"],["safe","Fully protected by solid cover"]].map(([value,label])=>({value,label,selected:value===(document.system.pedestrian.cover??"open")})):[],
        pedestrianDirections:[[-1,-1,"Northwest"],[0,-1,"North"],[1,-1,"Northeast"],[-1,0,"West"],[1,0,"East"],[-1,1,"Southwest"],[0,1,"South"],[1,1,"Southeast"]].map(([dx,dy,label])=>({dx,dy,label})),
        ...(document.type==="driver"?skillCheckAvailabilityContext({sheetId:this.id,person:document,state}):{}),
        openCover:document.type==="driver"?openCoverHere(this._characterToken()):null,
        ...(document.type==="driver"?(()=>{const token=this._characterToken();return pedestrianControlsContext({sheetId:this.id,person:document,state,paces:offeredPaces(document.system),rubbleOnScene:rubbleOnScene(token),terrainHere:token?pedestrianTerrainHere(token):null});})():{}),
        ...(document.type==="driver"?(()=>{const token=this._characterToken();return obstacleCarryContext({sheetId:this.id,person:document,state,choices:token?locatedChoices(obstacleChoices(token,{gm:game.user.isGM}),token.parent):null,...carriedStatus(document,{gm:game.user.isGM}),sceneId:token?.parent?.id,offScene:Boolean(token)&&offEncounterScene(token,state),corrections:game.user.isGM?locatedCorrections(obstacleCorrections(document,token?.parent??canvas.scene)):[],gm:game.user.isGM});})():{}),
        campaign:document.system.campaign,confirmedKills:document.type==="driver"?confirmedKills(document.system):0,fightReports:game.user.isGM&&!state.active?state.fight?.reports?.length??0:0,campaignFunds:document.type==="driver"?fundsDisplay(document.system.campaign):null,
        canInitializeCharacter:document.type==="driver"&&!state.active&&game.user.isGM&&!document.system.campaign.log.length&&!document.system.campaign.skills.length&&!document.system.campaign.skillPoints.length&&!document.system.campaign.general&&!document.system.campaign.months&&!document.system.campaign.prestige&&!document.system.lastFired,
        startingSkills:document.type==="driver"?offeredSkills(worldPublications()).map(key=>[key,skillLabel(key)]).map(([key,label])=>({key,label,min:["running","climbing","areaKnowledge"].includes(key)?0:-1,level:["driving","gunnery","running","climbing","areaKnowledge"].includes(key)?0:-1})):[],
        // The GM's Contest of skills control (Classic p. 39): the other side is
        // another conscious character, with plain skill names since its levels differ.
        ...(document.type==="driver"&&game.user.isGM?{contestOpponents:game.actors.filter(actor=>actor.type==="driver"&&actor.id!==document.id&&conscious(actor.system)).map(actor=>({id:actor.id,name:actor.name})),contestSkills:(publications=>Object.keys(SKILLS).filter(key=>!skillSource(key)||publications.has(skillSource(key).publication)||game.actors.some(actor=>actor.type==="driver"&&actor.id!==document.id&&conscious(actor.system)&&characterSkill(actor.system,key)>=0)))(worldPublications()).map(value=>({value,label:skillLabel(value)})),contestKinds:Object.entries(CONTEST_KINDS).map(([value,label])=>({value,label}))}:{}),
        ...(document.type==="driver"&&game.user.isGM?{contestVehicles:game.actors.filter(actor=>actor.type==="driver"&&actor.id!==document.id&&conscious(actor.system)).flatMap(actor=>skillVehicleOptions(actor,state).map(option=>({...option,driver:actor.name})))}:{}),
        skillVehicles:document.type==="driver"?skillVehicleOptions(document,state):[],
        climbingTasks:document.type==="driver"?Object.entries(CLIMBING_TASKS).map(([value,{label,modifier}])=>({value,label,modifier})):[],
        compendiumSkillsAllowed:document.type==="driver"&&worldPublications().has(COMPENDIUM_PUBLICATION),
        cloneServicePanel:document.type==="driver"?clonePanel(document):null,
        weightEncumbrance:document.type==="driver"&&worldPublications().has(COMPENDIUM_PUBLICATION)?(()=>{const active=characterUsesWeightEncumbrance(document.system),holsters=document.system.holsters??0,slings=document.system.slings??0;return active?{active,mode:document.system.encumbranceMode??"ge",...characterWeightLoadout(document)}:{active:false,mode:document.system.encumbranceMode??"ge",holsters,slings};})():null,
        movingBoardingAllowed:document.type==="driver"&&state.active&&worldPublications().has(COMPENDIUM_PUBLICATION)&&document.system.onFoot!==false,
        onVehicleRoof:document.type==="driver"&&Boolean(document.system.pedestrian?.climb?.roof&&document.system.pedestrian.climb.encounter===state.id),
        sundayDriversGmTools:document.type==="driver"&&game.user.isGM&&state.active&&worldPublications().has(SUNDAY_DRIVERS_PUBLICATION),
        hiddenFootRecord:document.type==="driver"&&state.active?(state.hiddenFoot??[]).find(entry=>entry.actorUuid===document.uuid)??null:null,
        hiddenFootZone:(()=>{const z=document.type==="driver"&&state.active?(state.hiddenFoot??[]).find(entry=>entry.actorUuid===document.uuid)?.zone??"open":"open";return {open:z==="open",building:z==="building",park:z==="park"};})(),
        stealthLightingChoices:Object.entries(STEALTH_LIGHTING).map(([value,{label,modifier}])=>({value,label:`${label} (${modifier})`})),
        stealthTerrainChoices:Object.entries(STEALTH_TERRAIN).map(([value,{label,modifier}])=>({value,label:`${label} (${modifier>=0?"+":""}${modifier})`})),
        canBladeParry:document.type==="driver"&&worldPublications().has(COMPENDIUM_PUBLICATION)&&characterSkill(document.system,"blade")>=0&&hasParryBlade(document.items.contents),
        pendingBladeParry:document.type==="driver"&&state.active&&worldPublications().has(COMPENDIUM_PUBLICATION)&&characterSkill(document.system,"blade")>=0&&hasParryBlade(document.items.contents)?(state.pending??[]).find(hit=>hit.actorUuid===document.uuid&&hit.bladeParry&&!hit.bladeParry.attempted)?.bladeParry??null:null,
        compendiumSkillSummary:document.type==="driver"&&worldPublications().has(COMPENDIUM_PUBLICATION)?(()=>{const parts=[],acro=characterSkill(document.system,"acrobatics"),bb=characterSkill(document.system,"bodybuilding");if(acro>=0)parts.push(`Acrobatics +${acro}: ${acrobaticsDefenseModifier(acro)} enemy to-hit, +${acrobaticsJumpBonus(acro)}" GM jump bonus`);if(bb>=0){const b=bodybuildingBenefits(bb);parts.push(`Bodybuilding +${bb}: ${b.maxDP} max DP, ${b.bodyWeightLbs} lb body weight, +${b.extraCarryLbs} lb alternate carry`);}return parts.join(" · ");})():"",
        characterSkills:document.type==="driver"?usableSkills(document.system,worldPublications()).map(value=>[value,skillLabel(value)]).map(([value,label])=>({value,label:`${label}: ${characterSkill(document.system,value)<0?"untrained":characterSkill(document.system,value)}`})):[],
        phaseLabel:active?`Turn ${state.turn} · Phase ${state.phase} · ${document.type==="driver"?pedestrianAllowance(document.system,state,{weightPenaltyMph:weightSpeedPenaltyMph(document)}):movementSchedule(document.system.speed)[state.phase-1]}″ allowance`:"Between encounters",
        spent:active?(document.type==="driver"?pedestrianSpent(document.system,state):document.system.turnState.phase===phaseKey(state)?document.system.turnState.spent??0:0):0,
        pending:state.pending?.length??0, crash:vehicle?document.system.turnState.crash?.kind:null,spinning:vehicle&&document.system.turnState.crash?.kind==="spin"&&document.system.turnState.crash.started===true,
        airborne:vehicle?airborneSummary(document.system.turnState.airborne,document.system.speed,document.system.turnState.airDifficulty):null,
        falling:vehicle?fallingSummary(document.system.turnState.falling):null,
        spinStop:vehicle&&document.system.turnState.special?.kind==="tStop"&&document.system.turnState.special.fromSpin===true,
        specialManeuver:vehicle?(document.system.turnState.special?.kind==="bootlegger"?"Bootlegger reversal":document.system.turnState.special?.kind==="tStop"?"Sideways stop":null):null,
        maneuverCommandHelp:vehicle&&this._rulesSupported!==false?maneuverCommandContext({sheetId:this.id,vehicle:document.system,vehicleUuid:document.uuid,state,gm:game.user.isGM}):null,
        // While another vehicle may push this one, its driver picks the corner it turns about (Classic pp. 19-20).
        pushPivots:vehicle&&active&&this.isEditable?pushesAgainst(state.collisionContacts,document.uuid,state).filter(entry=>entry.choices.length>1).map(entry=>({key:entry.key,rammer:foundry.utils.fromUuidSync(entry.rammer)?.name??"another vehicle",options:entry.choices.map(value=>({value,label:PIVOT_LABELS[value],selected:value===entry.pivot}))})):[],
        tiresBurning:vehicle&&burningTires(document.system).length>0,
        burning:document.system.burning, destroyed:document.system.destroyed, burnedOut:document.system.burnedOut, burnedWreck:BURNED_WRECK, burnedMark:document.system.destroyed===true||document.system.burnedOut===true,
        edgeCorner:vehicle?edgeCornerSummary(document.system.turnState.edgeCorner)??edgeWheelsSummary(document.system.turnState.edgeWheels):null,
        edgeLanding:vehicle?edgeLandingSummary(document.system.turnState):null,
        cycleFallMark:vehicle&&game.user.isGM&&cycleFallMarkOffered(vehicleFamily(document.system.design.body),document.system),
        stats:stat, tires:vehicle?document.system.tires.map((tire,index)=>{
          const spec=wheelSpec(document.system.design,index);
          const options=Object.entries(TIRE_OPTION_LABELS).filter(([key])=>spec[key]).map(([,label])=>label);
          return {index,label:tire.label,type:[tireLabel(spec.tire),...options].join(", "),value:tire.value,max:tire.max,
            burning:tire.burning===true,burningTitle:tire.burning?"Put out":"Set alight",fireButton:tire.burning===true||(!tire.missing&&!tire.wheelLost&&tire.value>0),missing:tire.missing,wheelLost:tire.wheelLost,stripped:spec.tire==="plasticCore"&&!tire.wheelLost&&tireStripped(tire)};
        }):[],
        takeControl:vehicle?takeControlView(document.system,id=>game.actors.get(id),{gm:game.user.isGM,uuid:document.uuid}):null,
        crew:vehicle?document.system.crew.map((member,index)=>({position:index+1,id:member.actorId,name:game.actors.get(member.actorId)?.name??"Missing crew record",role:member.role})):[],
        // Players run refit on their own cars (Sacha, 2026-12-24): the owner sees the service and purchase controls, with
        // their own characters as mechanics; the GM sees every character and the GM-only corrections.
        refitAllowed:vehicle&&refitRefusal(document,game.user)===null,gmConnected:this._gmConnected,
        mechanics:game.actors.filter(actor=>actor.type==="driver"&&mechanicRefusal(actor,game.user)===null).map(actor=>({id:actor.id,name:actor.name})),
        people:game.actors.filter(actor=>actor.type==="driver"&&actor.testUserPermission(game.user,"OBSERVER")).map(actor=>({id:actor.id,name:actor.name})),
        presets:searchEquipment("","",{allowed:worldPublications(),design:document.system.design}),
        ...((stockDesignAllowed=>({stockDesignAllowed,stockDesigns:stockDesignAllowed?stockDesignChoices({allowed:worldPublications()}):[]}))(vehicle&&!state.active&&!document.system.initialized&&!document.system.originalConstruction?.chassis&&mayAddEquipment(document,game.user))),
        service:vehicle?{...document.system.service,log:serviceLogRows(document),salvaged:inventoryRows(document,{sell:refitRefusal(document,game.user)===null&&document.system.initialized&&!state.active})}:null,serviceFunds:vehicle?fundsDisplay(document.system.service):null,
        laserReserves:vehicle&&inspector&&this._rulesSupported?reserveRows(document):[],
        powerSupply:vehicle&&document.system.initialized&&!powerSupplyRefusal(document.system,document.items.contents)?{full:document.system.power.value>=document.system.power.max,cost:rechargeCost({...document.system.power,cells:Boolean(document.system.design.extraCells)}),minutes:rechargeMinutes(Boolean(document.system.design.extraCells),Boolean(document.system.design.highOutputCells)),speed:document.system.topSpeed,sensors:workingSensors(document.items.contents).map(kind=>({kind,label:SENSORS[kind].label,drain:SENSORS[kind].drain})),truckStop:worldPublications().has(TRUCK_STOP_SOURCE.publication)?truckStopRechargeCost(document.system.design.body,{cells:Boolean(document.system.design.extraCells),highOutput:Boolean(document.system.design.highOutputCells)}):null}:null,
        luxuryBusSeating:vehicle&&(luxurySeatSources(document.system.design.body).some(source=>worldPublications().has(source.publication))||Number(document.system.design.luxuryPassengers??0)>0)?{locked:Boolean(document.system.initialized||document.system.originalConstruction?.chassis)}:null,
        fuelSupply:vehicle&&document.system.initialized?fuelSupplyView(document.system,document.items.contents):null,
        engineCare:vehicle&&document.system.initialized?engineCare(document):null,
        serviceHelpId:`${this.id}-service-unavailable`,
        purchaseHelpIds:{weapon:`${this.id}-purchase-weapon-unavailable`,accessory:`${this.id}-purchase-accessory-unavailable`},plantPurchaseHelpId:`${this.id}-purchase-plant-unavailable`,
        serviceDestinations:vehicle?game.actors.filter(actor=>actor.type==="vehicle"&&actor.uuid!==document.uuid&&actor.testUserPermission(game.user,"OWNER")).map(actor=>({value:actor.uuid,label:actor.name})):[],
        plantPurchase:vehicle&&document.system.initialized?plantPurchaseOffer(document):null,
        engineModChange:vehicle&&document.system.initialized&&gasAllowed&&refitRefusal(document,game.user)===null?engineModChangeOffer(document):null,
        enginePartPurchase:vehicle&&document.system.initialized&&gasAllowed?{gas:isGasEngine(document.system.design.plant),tanks:Object.keys(FUEL_TANKS).map(value=>({value,label:FUEL_TANK_NAMES[value]}))}:null,
        armorTypeChange:vehicle&&document.system.initialized&&refitRefusal(document,game.user)===null?armorTypeChangeOffer(document):null,
        armorReplacement:vehicle&&document.system.initialized&&refitRefusal(document,game.user)===null?armorReplacementOffer(document):null,
        metalFinishChange:vehicle&&document.system.initialized&&refitRefusal(document,game.user)===null?metalFinishChangeOffer(document):null,
        rearChoice:vehicle?rearTireOffer(document.system.design,{slickAllowed,plasticCoreAllowed,snowAllowed,labelOf:tireLabel}):null,
        tireChange:vehicle&&document.system.initialized?tireChangeOffer(document.system.design,document.system.tires??[],{slickAllowed,plasticCoreAllowed,snowAllowed,labelOf:tireLabel}):null,
        suspensionUpgrade:vehicle&&document.system.initialized&&String(document.system.design.body).startsWith("cycle")?suspensionUpgradeOffer(document):null,
        fusedLayers:vehicle&&document.system.initialized?fusedLayerChoices(document):[],fuseArmingLimits:FUSE_ARMING_LIMITS,
        sidecarRemoval:vehicle&&document.system.initialized?sidecarRemovalOffer(document):null,sidecarRemovalHelpId:`${this.id}-sidecar-removal-unavailable`,
        sidecarFrame:vehicle&&document.system.initialized&&sidecarAllowedForBody(document.system.design.body)&&!document.system.design.sidecar&&!(document.system.service?.salvaged??[]).some(entry=>entry?.removing)?sidecarFrameOffer(document):null,
        purchaseCorners:vehicle?[...new Set((document.system.tires??[]).map(tire=>tire.corner))]:[],
        serviceTargets:vehicle?[...bodyFacings(document.system.design.body).map(side=>({value:`armor:${side}`,label:`${placeLabel(side,document.system.design.body)} armor`})),...repairableArmorTargets(document.system),...repairablePartArmorTargets(document.items.contents),...document.items.contents.map(item=>({value:item.id,label:item.name})),...document.items.filter(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo").flatMap(item=>["plastic","metal"].filter(layer=>item.system[layer==="metal"?"guardMetal":"guardArmor"].max>0).map(layer=>({value:`guard:${item.id}:${layer}`,label:`${item.name} · ${item.system.guardCorner} ${layer} armor`}))),...document.system.tires.map((tire,index)=>({value:`tire:${index}`,label:`${tire.label}${tire.missing?" (removed)":""}`})),...(document.system.service?.salvaged??[]).map((part,index)=>({value:`stock:${part.inventoryId??`legacy-${index}`}`,label:`${part.purchaseCost?"Purchased":"Salvage"}: ${partLabel(part)}`}))]:[],
        armorSections,hasBedBox,tipper,tipperOutside:document.type==="driver"&&active&&Boolean(document.system.onFoot)&&tipperInWorld(),
        // A long vehicle's sheet lists its ten places, a truck its twelve (with cab/bed names), and any sheet in a
        // world that holds one also offers those places for aiming (issue #28).
        facings:vehicle?bodyFacings(document.system.design.body).map(value=>({value,label:placeLabel(value,document.system.design.body)})):FACINGS.map(value=>({value,label:value})),
        targetFacings:vehicle&&isTruckBody(document.system.design.body)?TRUCK_FACINGS.map(value=>({value,label:placeLabel(value,document.system.design.body)})):vehicle&&isLongBody(document.system.design.body)?[...LONG_FACINGS.map(value=>({value,label:facingLabel(value,true)})),...(truckInWorld()?[{value:"cabBack",label:"cab back (truck)"},{value:"bedFront",label:"bed front (truck)"}]:[])]:[...FACINGS.map(value=>({value,label:value})),...(longVehicleInWorld()?LONG_FACINGS.slice(FACINGS.length).map(value=>({value,label:`${facingLabel(value,true)} (long vehicle)`})):[]),...(truckInWorld()?[{value:"cabBack",label:"cab back (truck)"},{value:"bedFront",label:"bed front (truck)"}]:[])],
        // A person on foot names a long vehicle's side by its half, and a truck's cab back or bed front (issue #28).
        personalBackHalves:[...(longVehicleInWorld()?["leftBack","rightBack"].map(value=>({value,label:`${facingLabel(value,true)} (long vehicle)`})):[]),...(truckInWorld()?[{value:"cabBack",label:"cab back (truck)"},{value:"bedFront",label:"bed front (truck)"}]:[])],
        // A collision may strike the back half of a long vehicle's side (issue #22). On a long vehicle "left" and "right" are the front halves.
        collisionFacings:[...FACINGS.map(value=>({value,label:longVehicleInWorld()&&["left","right"].includes(value)?`${value} (front half on a long vehicle)`:value})),...(longVehicleInWorld()?["leftBack","rightBack"].map(value=>({value,label:`${facingLabel(value,true)} (long vehicle)`})):[]),...(truckInWorld()?[{value:"cabBack",label:"cab back (bare truck cab)"}]:[])],
        designChoices:vehicle?[
          {name:"body",label:"Body",locked:Boolean(document.system.originalConstruction?.chassis),options:choiceOptions(Object.keys(BODIES).filter(key=>key===document.system.design.body||(isBusBody(key)?oversizedAllowed:isTruckCab(key)?(TRUCKS_OFFERED&&oversizedAllowed):isCarTrailer(key)?(TRAILERS_OFFERED&&trailersAllowed):!isRacingBody(key)||racingAllowed)),document.system.design.body).map(option=>isRacingBody(option.value)?{...option,label:RACING_BODY_NAMES[option.value]}:isBusBody(option.value)?{...option,label:BUS_BODY_NAMES[option.value]}:isTruckCab(option.value)?{...option,label:TRUCK_CAB_NAMES[option.value]}:isCarTrailer(option.value)?{...option,label:TRAILER_BODY_NAMES[option.value]}:option)},
          ...(truckChoices?[{name:"bed",label:"Load bed",locked:Boolean(document.system.originalConstruction?.chassis||document.system.initialized),options:truckChoices.bed.map(value=>({value,label:value===""?"bare cab (no bed)":(TRUCK_BED_NAMES[value]??value),selected:value===(document.system.design.bed??"")}))}]:[]),
          ...(carTrailer&&isVanTrailer(document.system.design.body)?[{name:"trailerConversion",label:"Trailer conversion",locked:Boolean(document.system.initialized),options:Object.entries(TRAILER_CONVERSION_NAMES).map(([value,label])=>({value,label,selected:value===(document.system.design.trailerConversion??"")}))}]:[]),
          {name:"chassis",label:"Chassis",locked:Boolean(document.system.originalConstruction?.chassis),options:choiceOptions(oversizedChoices?oversizedChoices.chassis:["light","standard","heavy","extraHeavy"],document.system.design.chassis)},
          {name:"suspension",label:"Suspension",locked:Boolean(document.system.originalConstruction?.suspension),options:choiceOptions(oversizedChoices?oversizedChoices.suspension:["light","improved","heavy","offroad"],document.system.design.suspension).map(option=>oversizedChoices&&option.value==="heavy"?{...option,label:"included with the body"}:option)},
          ...(sidecarAllowedForBody(document.system.design.body)||document.system.design.sidecar?[
            {name:"sidecar",label:"Sidecar frame",locked:Boolean(document.system.initialized),options:[{value:"",label:"None",selected:!document.system.design.sidecar},...frameOptions(document.system.design.sidecar,document.system.design.body)]},
            {name:"sidecarSide",label:"Sidecar side",locked:Boolean(document.system.initialized),options:choiceOptions(["right","left"],document.system.design.sidecarSide||"right")}
          ]:[]),
          // Fixed once built; a design whose side differs from the built one can only be set back.
          ...(vehicleFamily(document.system.design.body)==="cycle"||carTrailer?[]:[{name:"driverSide",label:"Driver's seat",locked:Boolean(document.system.initialized||document.system.originalConstruction?.chassis)&&builtDriverSide(document.system.design)===fixedDriverSide(document.system.design,document.system.originalConstruction),options:choiceOptions(["left","right"],document.system.design.driverSide||"left")}]),
          ...(carTrailer?[]:[{name:"plant",label:"Power unit",locked:Boolean(document.system.initialized),options:(oversizedChoices?choiceOptions(oversizedChoices.plant.filter(key=>!isTruckEngine(key)||gasAllowed||key===document.system.design.plant),document.system.design.plant):[...choiceOptions([...Object.keys(PLANTS),...(isTruckPlant(document.system.design.plant)||isTruckEngine(document.system.design.plant)?[document.system.design.plant]:[])],document.system.design.plant),...Object.keys(GAS_ENGINES).filter(key=>gasAllowed||key===document.system.design.plant).map(key=>({value:key,label:gasEngineName(key),selected:key===document.system.design.plant}))]).map(option=>isTruckPlant(option.value)||isTruckEngine(option.value)?{...option,label:`${TRUCK_PLANT_NAMES[option.value]??gasEngineName(option.value)}${oversizedChoices?"":" (for a bus)"}`}:{...option,label:`${Object.hasOwn(PLANTS,option.value)?plantChoiceLabel(option.value):isGasEngine(option.value)?gasEngineName(option.value):option.label}${oversizedChoices?" (not for this vehicle)":""}`})}]),
          {name:"tire",label:oversizedChoices?"Truck tire":splitAxles(document.system.design)?"Front tire":"Tire",locked:Boolean(document.system.initialized),options:offeredTireTypes(document.system.design.tire,{plasticCoreAllowed}).map(value=>({value,label:tireLabel(value),selected:value===document.system.design.tire}))},
          ...(busChoices||(carTrailer&&isLongCarTrailer(document.system.design.body)&&isVanTrailer(document.system.design.body))?[{name:"higherTurret",label:"Higher turret (of two)",locked:false,options:[["turret","Front"],[BACK_TURRET,"Back"]].map(([value,label])=>({value,label,selected:value===higherTurret(document.system.design)}))}]:[]),
          ...(isDragster(document.system.design.body)?[{name:"enginePosition",label:"Engine position",locked:Boolean(document.system.initialized),options:[["rear","Rear (turret ahead of driver, rear arc blocked)"],["front","Front (turret behind driver, front arc blocked)"]].map(([value,label])=>({value,label,selected:value===dragsterEnginePosition(document.system.design)}))}]:[]),
          ...(!carTrailer&&((TRAILERS_OFFERED&&trailersAllowed)||document.system.design.hitch)?[{name:"hitch",label:"Trailer hitch",locked:Boolean(document.system.initialized),options:[{value:"",label:"None",selected:!(document.system.design.hitch??"")},...Object.entries(HITCH_NAMES).map(([value,label])=>({value,label,selected:value===(document.system.design.hitch??"")}))]},...(document.system.design.hitch?[{name:"hitchRelease",label:"Hitch release",locked:Boolean(document.system.initialized),options:Object.entries(HITCH_RELEASE_NAMES).map(([value,label])=>({value,label,selected:value===(document.system.design.hitchRelease??"")}))}]:[])]:[]),
          ...(interiorOrderOffered(document.system.design)?[{name:"interiorOrder",label:"Interior, front to back",locked:Boolean(document.system.initialized),options:INTERIOR_ORDERS.map(value=>({value,label:interiorOrderLabel(value),selected:value===interiorOrder(document.system.design).join("-")}))}]:[]),
          {name:"armorType",label:"Armor material",locked:Boolean(document.system.initialized),options:choiceOptions(armorTypeChoices(document.system.design.armorType),document.system.design.armorType)},
          {name:"metalFinish",label:"Metal armor finish",locked:Boolean(document.system.initialized),options:choiceOptions(["plain","reflective"],document.system.design.metalFinish||"plain")},
          ...(document.system.design.sidecar?[{name:"sidecarMetalFinish",label:"Sidecar metal armor finish",locked:Boolean(document.system.initialized),options:choiceOptions(["plain","reflective"],document.system.design.sidecarMetalFinish||"plain")}]:[])
        ]:[],
        raceAwards:worldPublications().has(PIT_SOURCE.publication),
        legacyConstruction:vehicle&&document.system.originalConstruction?.origin==="legacy-current",
        alarms:vehicle&&inspector?document.items.contents.filter(antiTheft).map(unit=>{
          const armed=unit.system.antiTheftArmed,members=unit.system.linkMembers??[];
          return {id:unit.id,name:unit.name,armed,disabled:unit.system.durability.value<=0,
            running:armed&&motorRunning(document.system,document.items.contents),
            edit:!state.active&&!armed,canSwitch:!state.active||active,canDisarm:armed&&!state.active&&document.system.initialized,
            charges:document.items.contents.filter(alarmCharge).map(item=>({id:item.id,name:item.name,
              mount:item.system.mount,selected:members.includes(item.id),live:item.system.durability.value>0&&item.system.ammunition.value>0})),
            connected:members.map(id=>document.items.get(id)?.name??"missing discharger").join(", ")};
        }):[],
        laserWebs:vehicle&&inspector?document.items.contents.filter(laserWeb).map(web=>{
          const members=web.system.linkMembers??[],mount=web.system.mount,orders=web.system.webDeployments??[];
          const mechanisms=document.items.contents.filter(item=>webMechanism(item,document.system,document.items.contents)).map(item=>{
            const raised=orders.find(order=>order.itemId===item.id)?.raised;
            const guard=item.system.kind==="guardActuator";
            const corner=guard?document.items.get(item.system.guardMembers[0])?.system.guardCorner:null;
            return {id:item.id,name:corner?item.name+" ("+corner.split("-")[0]+")":item.name,
              raise:raised===true,lower:raised===false,lowerLabel:guard?"Retract":"Conceal"};
          });
          const faces=[...armorFacingChoices(document.system.design.body),...externalWebLocations(document.system,document.items.contents)];
          const location=faces.find(face=>face.value===mount)?.label;
          if(!location)faces.unshift({value:mount,label:"Missing or destroyed attachment"});
          return {id:web.id,location:location??faces[0].label,working:web.system.durability.value>0&&webCovered(document.system,mount,document.items.contents),
            edit:!state.active&&mayAddEquipment(document,game.user),
            faces:faces.map(face=>({...face,selected:mount===face.value})),
            choices:document.items.contents.filter(item=>webChoice(item,document.system,document.items.contents)).map(item=>({id:item.id,name:item.name,selected:members.includes(item.id)})),
            mechanisms,unavailable:orders.some(order=>!mechanisms.some(item=>item.id===order.itemId)),
            names:[...members.map(id=>document.items.get(id)?.name??"removed item"),
              ...orders.map(({itemId,raised})=>{
                const mechanism=mechanisms.find(item=>item.id===itemId);
                return mechanism?(raised?"Raise":mechanism.lowerLabel)+" "+mechanism.name:"unavailable mechanism";
              })].join(", ")};
        }):[],
        canPushPlant:vehicle&&inspector&&state.active&&worldPublications().has(OVERSPEED_SOURCE.publication),
        pushingPlant:vehicle&&state.active&&document.system.turnState?.overwork?.encounter===state.id,
        stealth:vehicle&&inspector&&state.active&&stealthFitted(document)?stealthView(document,state):null,
        gasDesign:vehicle&&isGasEngine(document.system.design.plant)?{locked:Boolean(document.system.initialized),mods:engineModOptions(document.system.design.engineMods??[],document.system.design.plant),bottle:gasAllowed&&!isTruckEngine(document.system.design.plant)&&mayAddEquipment(document,game.user)}:null,boostBottles:vehicle&&document.system.initialized?boostBottleView(document,state):null,overdrive:vehicle&&document.system.initialized?overdriveView(document,state):null,guided:vehicle&&document.system.initialized?guidedView(document,state):null,capacitors:vehicle&&document.system.initialized?capacitorView(document,state):null,pit:vehicle&&document.system.initialized?pitView(document.system,document.items.contents,{allowed:worldPublications().has(PIT_SOURCE.publication),state}):null,
        fuelTankTypes:vehicle&&gasAllowed&&isGasEngine(document.system.design.plant)&&mayAddEquipment(document,game.user)?Object.keys(FUEL_TANKS).map(value=>({value,label:FUEL_TANK_NAMES[value]})):null,
        designStatus:stat?designStatus(stat.errors):"",
        windShell:vehicle&&(document.system.design.windShell||document.system.design.windShellArmor||(shapeAllowed&&document.system.design.body.startsWith("cycle")))?{
          fitted:windShellFitted(document.system.design),dp:windShellDP(document.system.design),
          position:document.system.design.windShellState?.motion||(document.system.design.windShellState?.open?"open":"latched"),
          locked:Boolean(document.system.initialized||document.system.originalConstruction?.chassis)
        }:null,
        designFlags:vehicle?["steelbelt","radial","offroad","tireFireproof",...(slickAllowed||document.system.design.slick?["slick"]:[]),...(snowAllowed||document.system.design.snowTire?["snowTire"]:[]),...(!carTrailer?["reversed"]:[]),...(["streamlined","sloped"].filter(name=>shapeAllowed||document.system.design[name])),...(["lightFrame"].filter(name=>worldPublications().has(LIGHT_FRAME_SOURCE.publication)||document.system.design[name])),...(!carTrailer?["platinumCatalysts","superconductors","extraCells"].filter(name=>(boostersAllowed&&!isGasEngine(document.system.design.plant))||document.system.design[name]):[]),...(!carTrailer?["highOutputCells"].filter(name=>(worldPublications().has(HIGH_OUTPUT_SOURCE.publication)&&/^(cycle|trike)/.test(document.system.design.body??"")&&!isGasEngine(document.system.design.plant))||document.system.design[name]):[]),...(truckChoices&&(document.system.design.bed||document.system.design.cabDoors)?["cabDoors"]:[]),...(truckChoices&&(document.system.design.bed==="open"||document.system.design.bedBox)?["bedBox"]:carTrailer&&isFlatbedTrailer(document.system.design.body)?["bedBox"]:[])].filter(name=>!oversizedChoices||oversizedChoices.flag(name)).map(name=>({name,label:name==="highOutputCells"?"high-output cells":name==="slick"?"racing slick":name==="snowTire"?"snow tires":name==="sloped"?"sloped armor":name==="lightFrame"?"lightweight frame":name==="platinumCatalysts"?"platinum catalysts":name==="extraCells"?"extra power cells":name==="cabDoors"?"cab back doors ($200)":name==="bedBox"?(carTrailer?"armored weapon box (flatbed, 4 spaces)":"armored weapon box (open bed, 6 spaces)"):name.replace(/([a-z])([A-Z])/g,"$1 $2"),checked:document.system.design[name],locked:name==="reversed"?Boolean(document.system.originalConstruction?.chassis):["cabDoors","bedBox"].includes(name)?Boolean(document.system.originalConstruction?.chassis||document.system.initialized):Boolean(document.system.initialized)})):[],bodyLocked:vehicle&&Boolean(document.system.originalConstruction?.chassis),wheelMax:carTrailer?trailerWheels(document.system.design.body):oversizedChoices?oversizedChoices.wheels:6,
        // A weapon bought for a long vehicle may go on the back half of a side (Compendium 1990 p. 64; issue #28).
        purchaseMounts:vehicle?vehiclePurchaseMounts(document.system.design.body,document.system.design.bed).map(value=>({value,label:value==="turret"?"Turret":value===BACK_TURRET?"Back turret":(text=>text[0].toUpperCase()+text.slice(1))(isCorner(value)?cornerLabel(value):placeLabel(value,document.system.design.body))})):[],
        design:vehicle?document.system.design:null,
        weapon:document.documentName==="Item"&&document.type==="weapon"&&!personalItem, resourcesLocked:state.active&&!game.user.isGM||partStatsLocked(document,game.user),partStatsLocked:partStatsLocked(document,game.user),
        itemFlags:document.documentName==="Item"&&document.type==="weapon"?["automatic","explosive","burst","disposable","infrared","rocketPod",...(!personalItem&&(document.system.onSidecar||document.parent?.system?.design?.sidecar)?["onSidecar"]:[])].map(name=>({name,label:name==="onSidecar"?"Mount on sidecar":name,checked:document.system[name]})):[]
      },document,{vehicle,gasAllowed,rigsAllowed:presetAllowed({flags:{"ballistic-asphalt":{source:BIG_RIG_SOURCE}}},worldPublications())});
    }
  };
}

// Adjusts vehicle sheet designer context for gated tractor & 40-foot trailer bodies (issue #28, Track B slice 3b).
function applyRigSheetContext(ctx,document,{vehicle,gasAllowed,rigsAllowed}) {
  if(!vehicle)return ctx;
  applyCraftDesigner(ctx,document.system,{gasAllowed,publications:worldPublications()});
  const design=document.system.design,body=design.body,init=Boolean(document.system.initialized),lockedStruct=Boolean(document.system.originalConstruction?.chassis||init);
  const bodyChoice=ctx.designChoices?.find(c=>c.name==="body");
  if(bodyChoice) {
    bodyChoice.options=bodyChoice.options
      .filter(opt=>opt.value===body||!isBigRigBody(opt.value)||(RIGS_OFFERED&&rigsAllowed))
      .map(opt=>isTractorBody(opt.value)?{...opt,label:TRACTOR_BODY_NAMES[opt.value]}:isSemiTrailer(opt.value)?{...opt,label:SEMI_TRAILER_NAMES[opt.value]}:opt);
  }
  const tractor=isTractorBody(body),semi=isSemiTrailer(body);
  if(!tractor&&!semi) {
    if(isBusBody(body)&&((RIGS_OFFERED&&rigsAllowed)||design.assaultRamp)) {
      ctx.designFlags=[...(ctx.designFlags??[]),{name:"assaultRamp",label:"assault ramp ($1,000, 100 lb, 1 sp)",checked:Boolean(design.assaultRamp),locked:lockedStruct}];
    }
    return ctx;
  }
  const choices=tractor?tractorDesignerChoices(design):semiTrailerDesignerChoices(design);
  ctx.wheelMax=choices.wheels;
  if(semi&&isSemiFlatbed(body)&&design.bedBox) {
    ctx.hasBedBox=true;
    if(!ctx.armorSections?.some(s=>s.value==="bedBox"))ctx.armorSections=[...(ctx.armorSections?.length?ctx.armorSections:[{value:"body",label:"Vehicle body"}]),{value:"bedBox",label:"Flatbed armored box (6 base facings)"}];
  }
  const list=(ctx.designChoices??[]).filter(c=>!(semi&&["driverSide","plant","hitch","hitchRelease"].includes(c.name))&&!(tractor&&["hitch","hitchRelease"].includes(c.name)));
  for(const c of list) {
    if(c.name==="chassis")c.options=choices.chassis.map(v=>({value:v,label:v.replace(/([a-z])([A-Z])/g,"$1 $2"),selected:v===design.chassis}));
    if(c.name==="suspension")c.options=choices.suspension.map(v=>({value:v,label:v==="heavy"?"included with the body":v,selected:v===design.suspension}));
    if(c.name==="tire")c.label="Truck tire";
    if(tractor&&c.name==="plant")c.options=choices.plant.filter(k=>!isTruckEngine(k)||gasAllowed||k===design.plant).map(k=>({value:k,label:TRUCK_PLANT_NAMES[k]??gasEngineName(k),selected:k===design.plant}));
  }
  if(semi) {
    list.splice(1,0,
      {name:"kingpin",label:"Kingpin",locked:init,options:choices.kingpin.map(v=>({value:v,label:KINGPIN_NAMES[v]??v,selected:v===(design.kingpin||"standard")}))},
      {name:"trailerFrontWheels",label:"Front axle wheels",locked:init,options:choices.frontWheels.map(v=>({value:String(v),label:v===0?"None (semi-trailer, 8 wheels)":`${v} front wheels (full trailer, ${semiTrailerWheels(v)} wheels)`,selected:v===Number(design.trailerFrontWheels??0)}))}
    );
    if(semiMaxTurrets(body)>1&&!list.some(c=>c.name==="higherTurret")) {
      list.push({name:"higherTurret",label:"Higher turret (of two)",locked:false,options:[["turret","Front"],[BACK_TURRET,"Back"]].map(([v,l])=>({value:v,label:l,selected:v===higherTurret(design)}))});
    }
  }
  ctx.designChoices=list;
  const extraFlags=tractor
    ?[["windjammer","windjammer fairing ($500, 70 lb)"],...(design.windjammer||design.windjammerRetract?[["windjammerRetract","windjammer retract mechanism ($200, 30 lb, 1 sp)"]]:[])]
    :[...(isSemiFlatbed(body)?[["bedBox","armored weapon box (40-foot flatbed, 6 spaces)"]]:[]),...(isSemiFlatbed(body)||isSemiVanLike(body)?[["wheelRamps","wheel ramps ($300, 200 lb)"]]:[]),...(isSemiVanLike(body)?[["assaultRamp","assault ramp ($1,000, 100 lb, 1 sp)"]]:[]),...(Number(design.trailerFrontWheels??0)===0||design.emergencyPlate?[["emergencyPlate","semi-trailer emergency plate ($1,500, 800 lb, 2 sp)"]]:[])];
  ctx.designFlags=[...(ctx.designFlags??[]).filter(f=>choices.flag(f.name)),...extraFlags.map(([name,label])=>({name,label,checked:Boolean(design[name]),locked:lockedStruct}))];
  if(tractor)ctx.rigDesigner={sleeper:isSleeperTractor(body),windjammer:Boolean(design.windjammer),windjammerLowered:design.windjammerState?.lowered===true,locked:lockedStruct};
  return ctx;
}

// A counter captured before a save must still exist and still represent the
// same record; otherwise the action is refused rather than sent elsewhere.
function requireCapturedCounter(uuid,actorUuid) {
  if(!uuid)return;
  let token=null;try{token=foundry.utils.fromUuidSync(uuid);}catch{token=null;}
  if(!token||token.actor?.uuid!==actorUuid)throw new Error("The counter chosen for this action is no longer available; select it again.");
}

// A cycle or sidecar suspension upgrade (issue #23, Sacha's house rule): the choices, and the quote for a selection.
function suspensionQuoteText(actor,request) {
  try {
    const {quote}=suspensionUpgradeRequest(actor,request);
    return `$${quote.total}: ${SUSPENSION_LABELS[quote.suspension]} suspension at its share of the $${quote.frameCost} frame cost, $${quote.base}, plus $${quote.surcharge} retrofit${quote.downgrade?" (a downgrade; nothing is refunded)":""}; Easy installation.`;
  } catch(error) {return error.message;}
}
function suspensionUpgradeOffer(actor) {
  const targets=[{value:"cycle",label:"Cycle"},...(actor.system.design.sidecar?[{value:"sidecar",label:"Sidecar"}]:[])];
  // The first suspension the cycle doesn't already have is selected, so the opening quote is a real one.
  const first=Object.keys(SIDECAR_SUSPENSIONS).find(value=>value!==(actor.system.design.suspension||"light"));
  return {targets,suspensions:Object.keys(SIDECAR_SUSPENSIONS).map(value=>({value,label:SUSPENSION_LABELS[value],selected:value===first})),quote:suspensionQuoteText(actor,{target:"cycle",suspension:first})};
}

// A sidecar frame purchase for a cycle with none (issue #23): the choices, and the quote for a selection (the service
// checks it again).
// The fitted mine layers that hold fused mines, with the arming time each is set to (Compendium 1990 p. 81).
function fusedLayerChoices(actor) {
  return actor.items.filter(item=>item.type==="weapon"&&item.system.location!=="cargo"&&holdsFusedMines(item.system,fusedRound)).map(item=>{const phases=fuseArmingPhases(item.system);return {id:item.id,label:`${item.name}: arms after ${phases} phase${phases===1?"":"s"}`};});
}
// Taking the sidecar off (issue #23), or finishing a removal whose parts are not yet off the cycle.
function sidecarRemovalOffer(actor) {
  if((actor.system.service?.salvaged??[]).some(entry=>entry?.removing))return {pending:true,refusal:""};
  if(!String(actor.system.design.body).startsWith("cycle")||!actor.system.design.sidecar)return null;
  return {pending:false,refusal:sidecarRemovalRefusal(actor.system,actor.items.contents)??""};
}
function sidecarFrameQuoteText(actor,request) {
  try {
    const {quote}=sidecarFrameRequest(actor,request);
    return `$${quote.total}: frame with its suspension and wheel $${quote.base}, retrofit $${quote.surcharge}${quote.originalMatch?" (it refills the cycle's original sidecar fitting)":""}; Easy installation. ${quote.framePrice?"Includes one armor point on each face except the top.":"It arrives with no armor or mounted parts."}`;
  } catch(error) {return error.message;}
}
function frameOptions(current,body) {
  const enabled=worldPublications().has(SIDECAR_TURRET_SOURCE.publication);
  return Object.keys(SIDECAR_FRAMES).filter(key=>key===current||sidecarAllowedForBody(body)&&(enabled||!turretFrame(key)))
    .map(value=>({value,label:sidecarName(value).replace(/^./,c=>c.toUpperCase()),selected:value===current}));
}
// The plastic armor types a list offers in this world.
const armorTypeChoices=current=>offeredArmorTypes(current,worldPublications().has(RADAR_PROOF_SOURCE.publication));
function sidecarFrameOffer(actor) {
  return {
    frames:frameOptions("",actor.system.design.body),
    suspensions:Object.keys(SIDECAR_SUSPENSIONS).map(value=>({value,label:value})),
    armorTypes:armorTypeChoices().map(value=>({value,label:value})),
    quote:sidecarFrameQuoteText(actor,{frame:Object.keys(SIDECAR_FRAMES)[0]})
  };
}

// The replacement power unit's price, or the reason it can't be bought now (the service checks again).
// The plastic armor types for a whole-layer change, each with the body's price for it (Classic p. 49).
// Slice B (issue #23): the metal finish change, on the armor type change's path.
function metalFinishChangeOffer(actor) {
  const design=actor.system.design,quote=finish=>{try{return armorTypeChangeRequest(actor,{section:"body",layer:"metal",armorType:finish}).plan;}catch{return null;}};
  const finishes=Object.keys(METAL_FINISHES).map(finish=>{const plan=quote(finish);return {value:finish,label:plan?`${finish}: $${plan.total} for the body ($${plan.surcharge} retrofit surcharge)`:finish};});
  const points=bodyFacings(design.body).reduce((sum,facing)=>sum+(actor.system.armor?.[facing]?.metalMax??0),0);
  return {finishes,text:`Replaces every metal armor point of the chosen section (the body has ${points} points with a ${design.metalFinish||"plain"} finish${design.sidecar?`; the sidecar's metal is ${design.sidecarMetalFinish||"plain"}`:""}) with metal of the new finish at its per-point price (a reflective finish costs a tenth more), plus the 10% retrofit charge on points beyond the original design's. The old metal goes to the parts inventory. The vehicle can't start an encounter until every new point is installed. After the first build the finish changes only this way.`};
}

// A shop's replacement of the whole armor (Classic p. 52, #575): its price, or why it isn't offered now.
function armorReplacementOffer(actor) {
  try{const plan=armorReplacementPlan(actor.system);return {price:plan.price,base:plan.base,stored:plan.stored.length};}
  catch(error){return {refusal:error.message};}
}

function armorTypeChangeOffer(actor) {
  const design=actor.system.design,section=type=>{try{return armorTypeChangeRequest(actor,{section:"body",armorType:type}).plan;}catch{return null;}};
  // Every type is listed: the sidecar's type may differ from the body's; the command refuses an unchanged type.
  const types=armorTypeChoices(design.armorType).map(type=>{const plan=section(type);return {value:type,label:plan?`${type}: $${plan.total} for the body ($${plan.surcharge} retrofit surcharge)`:type};});
  const points=bodyFacings(design.body).reduce((sum,facing)=>sum+(actor.system.armor?.[facing]?.max??0),0);
  return {types,text:`Replaces every plastic armor point of the chosen section (the body has ${points} ${design.armorType??"plastic"} points${design.sidecar?`; the sidecar's armor is ${design.sidecarArmorType??"plastic"}`:""}) with the new type at its per-point price, plus the 10% retrofit charge on points beyond the original design's. The old points go to the parts inventory, where they can be sold or transferred. The vehicle can't start an encounter until every new point is installed. After the first build the armor type changes only this way.`};
}

// An installed combustion engine's faults and upkeep, for Campaign service (issue #28).
function engineCare(actor) {
  const engine=gasEngineOf(actor.items.contents);
  if(!engine)return null;
  let enginePrice=0;try{enginePrice=plantPrice(actor.system.design.plant,actor.system.design.engineMods??[]);}catch{/* an unreadable design shows no prices */}
  return engineCareView(engine,{enginePrice,racing:isRacingBody(actor.system.design.body),dueltrack:worldPublications().has(DUELTRACK)});
}

// The same family's power unit types, each with its price; the design's own type is selected.
function plantPurchaseOffer(actor) {
  try{
    if(isCarTrailer(actor.system.design.body)||isSemiTrailer(actor.system.design.body))return {available:false,reason:"A trailer has no power unit."};
    installedPlantType(actor.system.design,actor.system.installedPlant);
    const small=/^(cycle|trike)/.test(actor.system.design.body);
    // The design's own type as fitted. It may be refused while another type is still sold (a hidden publication).
    let quote=null,refused=null;
    try{({quote}=plantPurchaseRequest(actor));}catch(error){refused=error;}
    // A combustion engine may also be bought, priced here without modifications: by a combustion-engined vehicle, or
    // by an electric one whose fuel tank is already fitted (the request refuses it otherwise).
    const own=actor.system.design.plant;
    const types=(isTractorBody(actor.system.design.body)?[...TRACTOR_PLANTS,...TRACTOR_GAS_ENGINES]:isOversizedBody(actor.system.design.body)?[...Object.keys(TRUCK_PLANT_NAMES),...Object.keys(TRUCK_GAS_ENGINES)]:[...Object.keys(PLANTS).filter(key=>key.startsWith("cycle")===small),...Object.keys(GAS_ENGINES)]).flatMap(key=>{
      try{const {quote:price}=plantPurchaseRequest(actor,{plant:key,...(isGasEngine(key)?{mods:[]}:{})}),name=isGasEngine(key)?gasEngineName(key):TRUCK_PLANT_NAMES[key]??plantLabel(key);return [{value:key,selected:key===own,label:`${name}${key===own?" (same type)":""}: $${isGasEngine(key)?`${price.base} before modifications and any retrofit surcharge`:`${price.total} ($${price.surcharge} retrofit surcharge)`}`}];}
      catch{return [];}
    });
    if(!types.length)throw refused??new Error("No power unit can be bought for this vehicle.");
    // Modifications are offered only while a combustion engine is: a hidden publication sells none.
    const gasType=types.find(type=>isGasEngine(type.value)),mods=gasType?engineModOptions(actor.system.design.engineMods??[],gasType.value):null;
    return {available:true,quoted:Boolean(quote),total:quote?.total,surcharge:quote?.surcharge,types,mods,ownGas:isGasEngine(own)};
  }
  catch(error){return {available:false,reason:error.message};}
}

// The single changes the installed engine can take now, each with its price and job: one to fit or take off.
function engineModChangeOffer(actor) {
  const allowed=worldPublications(),choices=[];
  for(const mod of Object.keys(ENGINE_MODS))for(const fit of [true,false]) {
    if(fit&&engineModSource(mod)&&!allowed.has(engineModSource(mod).publication))continue;
    try{const {plan}=engineModChangeRequest(actor,{mod,fit});choices.push({value:`${fit?"fit":"off"}:${mod}`,label:`${plan.label.replace(/^./,letter=>letter.toUpperCase())}: $${plan.total}${plan.surcharge?` ($${plan.surcharge} retrofit surcharge)`:""}, ${plan.difficulty} job`});}catch{/* not a change this engine can take */}
  }
  return choices.length?{choices}:null;
}
// The engine modifications on offer: one from another book only while that book is allowed, or already chosen.
// A truck engine is offered its own short list, and a car engine everything but the truck turbocharger.
function engineModOptions(chosen,engine) {
  const allowed=worldPublications();
  return Object.keys(ENGINE_MODS).filter(value=>chosen.includes(value)||(engineTakesMod(engine,value)&&(!engineModSource(value)||allowed.has(engineModSource(value).publication)))).map(value=>({value,label:ENGINE_MOD_NAMES[value],selected:chosen.includes(value)}));
}
export function secondDriverPanel(car) {
  const items=car.items.contents,unit=secondDriver(items);
  if(!unit)return null;
  const crew=car.system.crew??[],name=id=>game.actors.get(id)?.name??"Missing crew",station=secondDriverId(items,crew);
  const substitute=substituteOf(car.system),held=substitute?.seat==="backup",driver=crew.find(member=>member.role==="driver")?.actorId??"";
  return {id:unit.id,name:unit.name,working:unit.system.durability.value>0,gunner:station?name(station):"",held,other:substitute&&!held?name(substitute.person):"",
    person:held?driver:station,canSwitch:!driverSwitch(items,car.system,held?driver:station).refusal,
    people:crew.filter(member=>member.role==="gunner").map(member=>({value:member.actorId,label:name(member.actorId),selected:member.actorId===station}))};
}
export function radarPanel(car) {
  const items=car.items.contents,links=items.filter(radarLink);
  const miles=radarMiles(items);
  if(!miles&&!links.length)return null;
  const weapons=items.filter(item=>radarSeeker(item)||responseWeapon(item,car.system,items));
  const taken=new Set(links.map(radarWeaponId));
  return {miles,links:links.map(link=>{
    const id=radarWeaponId(link);
    return {id:link.id,name:link.name,broken:link.system.durability.value<=0,
      connected:weapons.find(item=>item.id===id)?.name||(id?"Weapon unavailable":"Disconnected"),
      choices:weapons.filter(item=>item.id===id||!taken.has(item.id)).map(item=>({id:item.id,name:item.name,selected:item.id===id}))};
  })};
}

function guidanceView(car,state) {
  const link=car.system.guidance,items=car.items.contents;
  const receiver=guidanceSet(items,"guidanceReceiver"),console=guidanceSet(items,"guidanceSender");
  if(!link?.senderId&&!receiver&&!console)return null;
  const choices=[];
  if(receiver&&!state.active)for(const sender of game.actors) {
    if(sender===car||sender.type!=="vehicle"||!sender.testUserPermission(game.user,"OWNER")||
      !guidanceSet(sender.items.contents,"guidanceSender"))continue;
    for(const seat of sender.system.crew) {
      const person=game.actors.get(seat.actorId);
      if(person&&["driver","gunner"].includes(seat.role))choices.push({id:sender.id,person:person.id,label:sender.name+" / "+person.name});
    }
  }
  const operator=link?.senderId&&guidanceOperator(car,state);
  return {console:Boolean(console),receiver:Boolean(receiver),choices,linked:Boolean(link?.senderId),
    operator:operator?.name,person:operator?.id,active:state.active};
}

function radioChoices(person,state) {
  const scene=operatorCounter(person,state,game.actors)?.getActiveTokens?.(false,true)?.find(t=>!state.scene||state.scene===t.parent.id)?.parent;
  if(!scene)return [];
  const choices=(state.explosives??[]).filter(c=>c.scene===scene.id&&c.trigger==="radio"&&c.actor===person.uuid)
    .map(c=>{
      const target=scene.tokens.contents.find(t=>t.actor?.uuid===c.targetVehicleUuid&&t.actor);
      const location=target?target.actor.name+" / "+c.side:
        Number.isFinite(c.position?.x)&&Number.isFinite(c.position?.y)?c.position.x.toFixed(2)+", "+c.position.y.toFixed(2):"check placement";
      return {chargeId:c.id,label:c.name+" at "+location};
    });
  if(worldPublications().has(GRENADE_RADIO_TRIGGER_SOURCE.publication)) {
    for(const g of (state.grenades??[]).filter(entry=>entry.scene===scene.id&&entry.fuse==="radio"&&entry.status==="landed"&&(entry.radioOwner??entry.actor)===person.uuid)) {
      const carrier=g.insideVehicle&&scene.tokens.contents.find(t=>t.actor?.uuid===g.insideVehicle&&t.actor);
      const location=carrier?`inside ${carrier.actor.name}`:Number.isFinite(g.position?.x)&&Number.isFinite(g.position?.y)?`${g.position.x.toFixed(2)}, ${g.position.y.toFixed(2)}`:"landed";
      choices.push({grenadeId:g.id,label:`${g.type} grenade at ${location}`});
    }
  }
  for(const token of scene.tokens.contents) {
    const car=token.actor;
    if(car?.type!=="vehicle"||!car.testUserPermission(game.user,"OWNER"))continue;
    const vehicleId=car.id;
    for(const field of remoteMineFields(car,state))if(!field.beacon)choices.push({vehicleId,vehicleToken:token.uuid,fieldId:field.id,label:car.name+" / "+field.label});
    for(const [index,item] of car.items.contents.filter(rammingBomb).entries())
      if(item.system.kind==="radioBomb"&&liveBomb(item))choices.push({vehicleId,vehicleToken:token.uuid,itemId:item.id,label:car.name+" / Ramming bomb "+(index+1)});
  }
  return choices;
}

function bumperRows(actor) {
  const items=actor.items.contents;
  return items.filter(bumperTrigger).map(({id,name,system})=>{
    const ids=system.linkMembers??[];
    return {id,name,side:system.mount,armed:system.triggerArmed,broken:system.durability.value<=0,
      connected:ids.map(key=>actor.items.get(key)?.name??"Missing weapon").join(", ")||"No weapons",
      sides:bumperSides(actor.system.design.body).map(value=>({value,selected:value===system.mount})),
      guns:items.filter(item=>bumperWeapon(item,actor.system,items)).map(item=>({id:item.id,name:item.name,
        mount:item.system.mount,checked:ids.includes(item.id)}))};
  });
}
function responseRows(actor) {
  const items=actor.items.contents;
  const links=items.filter(responseLink),taken=new Set(links.map(responseTarget));
  return links.map(link=>{
    const selected=responseTarget(link),gunners=items.filter(item=>isComputerGunner(item)&&item.system.location!=="cargo");
    return {id:link.id,name:link.name,broken:link.system.durability.value<=0,
      connected:gunners.find(gunner=>gunner.id===selected)?.name??(selected?"Missing gunner":"Disconnected"),
      choices:gunners.filter(gunner=>gunner.id===selected||(!taken.has(gunner.id)&&joinedWeapon(items,gunner)))
        .map(gunner=>({id:gunner.id,name:gunner.name,selected:gunner.id===selected}))};
  });
}
// A vehicle's computer gunners (Compendium 1990 p. 88): what each is joined to, the weapons it may be joined to, and
// the target it holds in this encounter.
function computerGunnerRows(actor,state) {
  const items=actor.items.contents,weapons=items.filter(gunnerWeapon);
  return items.filter(item=>isComputerGunner(item)&&item.system.location!=="cargo").map(item=>{
    const joined=joinedWeapon(items,item),order=state?.active?gunnerOrder(actor.system.turnState?.gunnerOrders,item.id,state.id):null,target=order?foundry.utils.fromUuidSync(order.target):null;
    const pack=softwareFor(items,item),software=softwareModifier(items,item);
    return {software:pack?`${pack.name}: ${software>0?"+":""}${software} to hit${pack.system.scrambled===true?" (scrambled)":""}`:"",id:item.id,name:item.name,working:item.system.durability.value>0,joined:joined?.name??(item.system.assignedWeapon?"a weapon that is no longer fitted; save \"No weapon\" to take its $50 off":"No weapon"),shared:sharedSetRefusal(items,item),fires:gunnerWeapons(items,item).map(weapon=>weapon.name).join(", "),
      target:order?(target?.name||target?.actor?.name||"a counter that is gone"):"",canFire:Boolean(order)&&!gunnerFireRefusal({order,turn:state.turn,phase:state.phase}),
      weapons:[{value:"",label:"No weapon",selected:!joined},...weapons.map(weapon=>({value:weapon.id,label:weapon.name,selected:weapon.id===joined?.id}))]};
  });
}
// Every computer gunner software package fitted (Compendium 1990 p. 88): the gunner it serves, a spare included, and
// whether it is scrambled, so the GM can restore any of them.
function autopilotView(actor,state) {
  const items=operationalItems(actor),program=actor.system.autopilot;
  if(!program?.engaged&&!items.some(item=>["autopilot",PILOT_SOFTWARE].includes(item.system.kind)&&item.system.location!=="cargo"))return null;
  const active=pilotPackage(items),refusal=autopilotRefusal(actor.system,items,{jamming:Boolean(state?.active&&radarDown(actor,state))});
  return {program,refusal,penalty:pilotPenalty(items),canProgram:actor.system.initialized&&!state?.active&&!refusal,
    software:items.filter(item=>item.system.kind===PILOT_SOFTWARE&&item.system.location!=="cargo").map(item=>({
      name:item.name,id:item.id,spare:item!==active,status:item.system.durability.value<=0?"destroyed":item.system.scrambled?"scrambled, −2 HC":"+1 HC",
      restore:item.system.scrambled&&game.user.isGM&&!state?.active
    }))};
}
function softwareRows(actor,state) {
  const items=actor.items.contents;
  return softwareFitted(items).map(pack=>{const gunner=softwareGunner(items,pack),scrambled=pack.system.scrambled===true;
    return {id:pack.id,name:pack.name,serves:gunner?.name??"no computer gunner (a spare)",status:pack.system.durability.value<=0?"destroyed":scrambled?"scrambled: -2 to hit":"+1 to hit",restore:scrambled&&game.user.isGM&&!state?.active};});
}
// The critical range typed beside a weapon; an empty box is not a range of 0.
const rangeEntered=target=>{const value=target.closest("li")?.querySelector("[data-atad-range]")?.value;return value===undefined||value.trim()===""?NaN:Number(value);};
// A vehicle's automatic targeting unit, with each weapon it can watch for, and its friend-or-foe identifiers
// (Compendium 1990 pp. 87, 89). Null when it has neither.
function targetingView(actor) {
  const items=actor.items.contents.filter(item=>item.system.location!=="cargo"),unit=items.find(item=>item.system.kind===ATAD_KIND&&item.system.durability.value>0)??items.find(item=>item.system.kind===ATAD_KIND),identifiers=items.filter(item=>item.system.kind===IFF_KIND);
  if(!unit&&!identifiers.length)return null;
  return {unit:unit?{name:unit.name,working:unit.system.durability.value>0,radar:unit.system.sensor==="radar",cost:atadCost(items),max:ATAD.maxRange,
    weapons:items.filter(atadWeapon).map(weapon=>({id:weapon.id,name:weapon.name,connected:atadConnected(weapon),range:atadConnected(weapon)?weapon.system.atadRange:0}))}:null,
    identifiers:identifiers.map(item=>({id:item.id,name:item.name,working:item.system.durability.value>0,code:item.system.passcode??""}))};
}
// A vehicle's radar jammer, its radio blocker and its guided missiles in flight, in an encounter (Compendium 1990 pp. 77, 90). Null when
// it has neither.
function guidedView(actor,state) {
  if(!state?.active)return null;
  const fitted=jammerFitted(actor.items.contents),missiles=(state.missiles??[]).filter(missile=>missile.actor===actor.uuid).map(missile=>{
    const target=foundry.utils.fromUuidSync(missile.target);
    return {name:missile.name,target:target?.name||target?.actor?.name||"a counter that is gone",x:Number(missile.pose.x.toFixed(2)),y:Number(missile.pose.y.toFixed(2)),left:MISSILE_PHASES-missile.flown};
  });
  const device=({meter,running,drain})=>{
    const use=actor.system.turnState?.[meter];
    return {on:running(actor,state),powered:jammerPowered(actor,{drain}),seconds:(use?.encounter===state.id?use.phases??0:0)/5};
  };
  const blocker=deviceFitted(actor.items.contents,BLOCKER_KIND);
  if(!fitted&&!blocker&&!missiles.length)return null;
  return {jammer:fitted?device(SWITCHED_DEVICES.radarJammer):null,blocker:blocker?device(SWITCHED_DEVICES.radioBlocker):null,missiles};
}
function stealthView(actor,state) {
  const {topSpeed,acceleration}=speedLimits(actor,state,{quiet:true});
  return {on:stealthOn(actor,state),topSpeed,acceleration,driveNoise};
}
// A vehicle's overdrive in an encounter: whether it is engaged, and this turn's figures either way. Null without one.
function overdriveView(actor,state) {
  if(!state?.active||!overdriveFitted(actor.items.contents))return null;
  const engaged=overdriveEngaged(actor.system.turnState?.overdrive,state.id),due=overdriveSlowingDue(actor.system.turnState?.overdrive,state.id);
  // This turn's figures without overdrive: a heavy-duty transmission and an open boost bottle are counted.
  const own=ownLimits(actor,state),with_=speedLimits(actor,state,{overdrive:true});
  // Braked back to its own top speed already, nothing more is due.
  const slowing=due&&overdriveSlowing({speed:actor.system.speed,topSpeed:own.topSpeed})!==null;
  return {engaged,slowing,topSpeed:with_.topSpeed,acceleration:with_.acceleration,ownTopSpeed:directionLimit(actor.system.speed,own.topSpeed),reverse:actor.system.speed<0};
}
function reserveRows(actor) {
  const items=actor.items.contents,working=workingReserves(actor.system,items);
  return items.filter(reserveItem).sort(reserveOrder).map((item,index)=>{
    const value=reserveCharge(item),online=working.includes(item);
    return {id:item.id,label:item.name+" "+(index+1),value,capacity:LASER_BATTERY.powerUnits,offline:!online,
      recharge:online&&actor.system.initialized&&value<LASER_BATTERY.powerUnits};
  });
}

// The solar panel view with what the between-encounters charge step needs: whether there is charge to add.
function solarChargeView(view,power) {
  if(!view)return null;
  const max=power?.max??0,value=power?.value??0;
  return {...view,chargeable:view.working>0&&max>0,full:max>0&&value>=max};
}
// A vehicle's surge capacitors: how many hold their charge, whether a surge is running, what triggering costs the
// plant and what a recharge costs. Null without one, or with a combustion engine.
function capacitorView(actor,state) {
  const items=actor.items.contents,total=capacitorsFitted(items);
  if(!total||gasEngineOf(items))return null;
  const charged=chargedCapacitors(items).length,spent=spentCapacitors(items).length,plant=items.find(item=>item.system.kind==="plant"&&item.system.location!=="cargo");
  const working=Boolean(plant)&&plant.system.durability.value>0;
  // A plant that has stopped working takes no surge.
  const record=actor.system.turnState?.capacitor,running=working&&state?.active&&surgePhase(record,{encounter:state.id,turn:state.turn})==="active"?surgeTurnsLeft(record,{turn:state.turn}):0;
  return {total,charged,spent,running,runningText:running===1?"1 more turn":`${running} more turns`,inPlay:Boolean(state?.active),canTrigger:Boolean(state?.active)&&charged>0&&!running&&working,
    plantDamage:plant?.system.durability.max>0?surgeDamage(plant.system.durability.max,1):0,plantLeft:plant?.system.durability.value??0,plantFull:plant?.system.durability.max??0,recharge:CAPACITOR.rechargeCost*spent,rechargeMinutes:CAPACITOR.rechargeMinutes*spent};
}
// A vehicle's boost bottles: how many are full, whether one is open, and the refill on offer. Null without one.
function boostBottleView(actor,state) {
  const bottles=actor.items.contents.filter(item=>boostBottleItem(item)&&item.system.location!=="cargo"&&!item.system.onSidecar);
  if(!bottles.length||!gasEngineOf(actor.items.contents))return null;
  const full=fullBottles(actor.items.contents).length,spent=bottles.filter(item=>item.system.durability.value>0&&bottleSpent(item)).length;
  const record=actor.system.turnState?.boost,open=state?.active&&boostPhase(record,{encounter:state.id,turn:state.turn})==="active"?boostTurnsLeft(record,{turn:state.turn}):0;
  return {total:bottles.length,full,spent,open,openText:open===1?"1 more turn":`${open} more turns`,inPlay:Boolean(state?.active),canOpen:Boolean(state?.active)&&full>0&&!open,refill:spent&&worldPublications().has(BOOST_REFILL.source.publication)?BOOST_REFILL.cost*spent:0};
}
// A skill's list label: its name, and its publication when that is not the base one.
const skillLabel=key=>presetListLabel({name:SKILLS[key],flags:{"ballistic-asphalt":{source:skillSource(key)}}});
export class BallisticActorSheet extends recordSheet(ActorSheetV2) {}
export class BallisticItemSheet extends recordSheet(ItemSheetV2) {}

// Losing inspection rights (a vehicle ownership change, including one inherited
// by unlinked token Actors, or losing the GM role) does not refresh open Item
// records, so close every open ram face or vehicle weapon record the viewer may
// no longer inspect.
export function closeConcealedRecords(user=game.user,apps=foundry.applications.instances?.values?.()??[]) {
  let closed=0;
  for(const app of apps)if(app instanceof BallisticItemSheet&&app.rendered&&concealmentNotice(app.document,user)){app.close();closed++;}
  return closed;
}
// Re-renders open vehicle sheets whose refit panel was prepared with the other answer to "is a GM connected?", when
// a user connects or disconnects or a role changes. Returns how many it re-rendered.
export function refreshRefitNotice(apps=foundry.applications.instances?.values?.()??[],connected=Boolean(game.users?.activeGM)) {
  let refreshed=0;
  for(const app of apps)if(app instanceof BallisticActorSheet&&app.rendered&&app.document?.type==="vehicle"&&app._gmConnected!==connected){app.render();refreshed++;}
  return refreshed;
}
export const inspectionRightsChanged={
  actor:(actor,changes)=>Boolean(changes&&"ownership" in changes),
  user:(user,changes,current=game.user)=>Boolean(changes&&"role" in changes&&user?.id===current?.id)
};
