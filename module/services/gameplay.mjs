// SPDX-License-Identifier: GPL-3.0-only
import {requireCraftFit} from "../rules/craft-equipment.mjs";
import {createPractice,restorePractice} from "./practice.mjs";
import {createOwnedDriverAsset,deployOwnedToken,registerPlayerCreation} from "./owned-assets.mjs";
import {installDriverPreset,reconcileDriverOperation} from "./driver-install.mjs";
import {startWithWorkshop,vehicleWorkshop,WORKSHOP_ACTIONS} from "./workshop.mjs";
import {blockingReceipt,clearForChange,operationBlocks} from "./operation-receipts.mjs";
import {seatRefusal,seatsOf} from "./seat-guard.mjs";
import {checkSeatPlan,recoverDeletedDriver,repairRoster,swapSeats} from "./driver-roster.mjs";
import {WORKSHOP_POLICY_CHOICES,WORKSHOP_POLICY_DEFAULT,WORKSHOP_POLICY_SETTING} from "./workshop-access.mjs";
import {electronicsPower,reserveItem} from "../rules/laser-reserve.mjs";
import {reflectiveMetal} from "../rules/metal-finish.mjs";
import {counterChoiceBlocker,encounterCandidates,encounterSceneBlocker,gmViewBlocker} from "../rules/counter-choice.mjs";
import { phaseAllowancePlan, speedChangeBlocker, nextPhase, changeSpeed } from "../rules/movement.mjs";
import {planBomb,rollBomb} from "./aerial-ordnance.mjs";
import {activeEscapeFlight} from "../rules/escape-gear.mjs";
import {isBomb,samThreshold} from "../rules/aerial-ordnance.mjs";
import {planVehicleMove} from "../rules/move-plan.mjs";
import {captureTokenPosition,verifyTokenPosition,readTokenGeometry,verifyTokenGeometry} from "./token-position.mjs";
import {verifyNativeTokenMovement} from "./native-token-movement.mjs";
import {gmNotice,amendError,failureText,reasonedError} from "./gm-notice.mjs";
// A collision interrupted by a failure that may be a rejected write: the card
// shows its recovery context, not the failure's own text (issue #190).
const COLLISION_STOPPED="The collision stopped (the GM has the reason).";
import {copyMovementData,copyMovementItemData,sameMovementData,MovementDataRejection} from "./movement-snapshot.mjs";
import {COMMAND_VERSION,validateRulesContext,encounterRules,validateEncounterRules,validateCommandVersion} from "../rules/profiles.mjs";
import {worldRuleset, activeRuleset, deluxeFireTableOn, registerRulesetSettings} from "./ruleset.mjs";
import {isDeluxeRuleset, phasesPerTurn, isLastPhase} from "../rules/ruleset.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import { controlRequirement,controlCheck, crashResult, LOST_DRIVER_DIFFICULTY,LOST_DRIVER_CRASH_MODIFIER, isPlainSkid, damageHazard, hazardRecord, hazardInPhase, recoverHandling, reflexResult, startingHandlingClass } from "../rules/handling.mjs";
import { movementPreview, counterCorners, counterPoint, overlaps, inArc, arcFacing, targetBearing, sweptPoses, rayIntersection, turnAtCorner } from "../rules/geometry.mjs";
import {MISSED_SHOT_MODIFIER} from "../rules/missed-shots.mjs";
import {openingHit,structureModifiers} from "../rules/structural-fire.mjs";
import {structureAim,openingCover,structureBeyond,resolveMiss,applyStructuralFire,sharedImpacts} from "./structural-fire.mjs";
import {levelWith,planNextTarget,requireBuildingScenario} from "./missed-shots.mjs";
import { flareRecord, flareBurning, flareCenter, FLARE_RADIUS, areaLightShell, areaLightRecord } from "../rules/flares.mjs";
import { flameSmoke, makesFlameSmoke } from "../rules/flame-smoke.mjs";
import {SIDECAR_TURRET_SOURCE,sidecarAim,turretFrame,fittedTurret} from "../rules/sidecar-turrets.mjs";
import {CORNERS,cornerDrop,cornerErrors,cornerStream,isCorner,rearCorner,weaponOnFace} from "../rules/corner-mounts.mjs";
import { smokeLine, smokeLineLength, smokeLineKind, cloudStreamer, SMOKE_COUNTER_LENGTH, SMOKE_COUNTER_WIDTH } from "../rules/smoke-rockets.mjs";
import { attackModifiers, effectiveTargetSpeed, attackResult, spendShot, penetrateArmor, fireproofLessFor, fireTakes, onFootDamage, trainingRound, sustainedLimit, nextSustained, damageLayers,interiorDamage, fireEndTurn, beamThroughCloud, cloudSteps, rocketPodSize, counterTargetSpeed } from "../rules/combat.mjs";
import {RECORD_FACINGS,TRUCK_CAB_SHARE,counterFace,counterLayout,contactPlace,isBedFacing,isEndFacing,isTruckBody,mountLayout,placeLabel,sectionOpposite,bodyFacings,facingHalf,facingLabel,isLongBody,isBackHalf,oppositeFacing,facingSurface,longAimModifier,longDefaultPlace,longPlaceVisible,longCounterOffset} from "../rules/armor-locations.mjs";
import {navalLauncher,NAVAL_LAUNCH_ONLY} from "../rules/naval-ordnance.mjs";
import {hoverStateOf,hoverPartDamage} from "./hovercraft.mjs";
import {advanceNaval,fireNaval,navalContact,steerWire} from "./naval-ordnance.mjs";
import {craftFitting,craftFitted,tuningLaser} from "./air-marine-fittings.mjs";
import {keelActive,keelHazard,keelPerformance} from "../rules/air-marine-fittings.mjs";
import { BODIES, construction, FACINGS,originalConstruction,installedPlantType,PLASTIC_CORE,PLASTIC_CORE_SOURCE,CYCLE_PILLION,weaponSpacesByFacing } from "../rules/construction.mjs";
import {builtArmorTypes,refitStock} from "../rules/armor-type-change.mjs";
import {carriedTires,wheelSpecs,wheelSpec,allTires,tireFact} from "../rules/tire-fit.mjs";
import {builtTires} from "../rules/tire-change.mjs";
import {builtArmor,installedArmorView} from "../rules/record-locks.mjs";
import {projectTokenPosition} from "../rules/token-position.mjs";
import {awayFrom,impactMovement,defaultPivot,pivotChoices,pushesAgainst,PIVOT_LABELS} from "../rules/vehicle-impact.mjs";
import {rememberVehicles,observePlacement,isNewBlow,meetingOrder} from "./vehicle-meetings.mjs";
import { collisionResult, ramDice, damageModifier } from "../rules/collision.mjs";
import {runOverChance,runOverRoll,runOverShares} from "../rules/run-over.mjs";
import {counterCollisionGeometry,selectCollision,findContact,recordContact,pruneContacts,readContacts,countersTouch,assertContactCapacity,contactAdmission,markContactApplied,contactKey,FIXED_OBSTACLE_CONTACT,regionReference} from "../rules/collision-contact.mjs";
import {assertBoundaryDecision,computeBoundaryGeometryRevision,createBoundaryDecision,readBoundaryDecision} from "../rules/boundary-collision.mjs";
import {analyzeParticipantConflicts,applyRepairRoster,buildRepairRosterPreview,physicalCollisionDocuments,reconcileOccupancyConflict as runOccupancyReconciliation} from "./occupancy-reconciliation.mjs";
import { finite, choice } from "../rules/validation.mjs";
import { PRESETS, INSTALLABLE_PRESETS } from "../data/equipment.mjs";
import { STOCK_DESIGNS, bodyDisplayName, requireAllowedStockDesign, stockDesignActorData, stockDesignItems } from "../data/stock-designs.mjs";
import {requireAllowedPreset,requireAllowedSource,requireAnySource} from "../rules/publications.mjs";
import {registerRamConcussion,rollRamConcussion,applyRamConcussion} from "./ram-concussion.mjs";
import {registerLowTechCampaign,lowTechCampaignOn,configureLowTechMount,rotateRingMount} from "./low-tech-campaign.mjs";
import {articulatedMountModifier,lowTechBodySkin,lowTechPassThrough,lowTechInteriorBurstCrew,mountedOnLowTechMount,ringMountBlocksOtherVehicular} from "../rules/low-tech-campaign.mjs";
import {TRUCK_STOP_SOURCE,luxurySeatSources,massiveCollisionOutcome,massiveCollisionNote} from "../rules/truck-stop.mjs";
import {fireArtillery} from "./truck-stop.mjs";
import {dropCarriedHazard,resolveStreetScenery} from "./sunday-drivers.mjs";
import {cloneService} from "./clones.mjs";
import {registerWeightEncumbrance,setEncumbranceMode} from "./weight-encumbrance.mjs";
import {boardMovingVehicle} from "./moving-boarding.mjs";
import {hiddenFootMovement,fastForwardOutOfContact} from "./sunday-drivers-gm.mjs";
import {registerPublicationSettings,worldPublications,worldAllowedFamilies} from "./publications.mjs";
import { MINE_KINDS, zoneContact, zoneEffect, layerSpared, laidClearRecord, LAID_FLUSH_INSET, spikePlate, zoneProximity, fieldLoad, phaseStamp, hazardTiming, hazardState, tirePoint, zoneDistance, mineFieldKey, matchesRemoteDeployment, mineGoneOff, SPENT_MINE_FLAG, fieldContacts, fieldContact, withFieldContact } from "../rules/hazards.mjs";
import { SAND_KIND, SAND_NEGATED_KINDS, trimFieldBySand, hotSmokeBlocksIr } from "../rules/sand-and-hot-smoke.mjs";
import { FOAM_KIND, isFoamRocket, isFakeDischarger, foamFieldSize, foamExtinguishRoll } from "../rules/foam-and-dischargers.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {performService} from "./maintenance.mjs";
import {garageToolsNote} from "../rules/refit-access.mjs";
import {pedestrianTerrainAt} from "../rules/pedestrian-water.mjs";
import {adjustServiceFunds,withFundsScope,assertCommandFresh} from "./funds.mjs";
import {recordingFight,noteAttack,noteStruck,noteQueued,noteDiscarded,vehicleSource,noteCrewDie,fightToReport} from "./fight-record.mjs";
import {recordFightAwards,dropFightReport,fightReports} from "./fight-awards.mjs";
import {sharedVolley,sharedExpenditure,fittedFeed,SHARED_SOURCE} from "../rules/shared-magazine.mjs";
import {configureShared,configureMagazines} from "./ammunition.mjs";
import {loadRounds} from "./mixed-loads.mjs";
import {ejectAmmunition} from "./combat-accessories.mjs";
import {detectHazard,disarmed,ejectorLoaded,emptyFeeds,communicationReport,firingManeuver} from "../rules/combat-accessories.mjs";
import {SIDE_POSITIONS,ventedLoad,volatileRound,ventRoof,ventDamage,ventsOn} from "../rules/vehicle-mounts.mjs";
import {ammunitionSupply,consumeAmmunition,declaredRounds,firingRound,podSalvo} from "../rules/ammunition.mjs";
import {firedData,firedRecord} from "../rules/mixed-loads.mjs";
import {damageFormula,cloudBonusLoss,shotPower} from "../rules/twin-laser.mjs";
import {weaponPower,powerShort,weaponDrain,drawRefusal} from "../rules/shot-draw.mjs";
import {characterAction} from "./characters.mjs";
import {tireLossEvents,tireCondition} from "../rules/tires.mjs";
import {readTripMass,createTripMass,collisionMass} from "../rules/trip-mass.mjs";
import {collisionPlanText,collisionOverlay,ramFormula} from "../rules/collision-preview.mjs";
import {burningTires,firesOut,settledTires,tireFireChanges,tireFireTurn,tiresAfterFire,tiresToCheck,vehicleAlight} from "../rules/tire-fire.mjs";
import {interiorGroups} from "../rules/interior-layout.mjs";
import {vehicleFamily,constructionFamily,drivingAbility,vehicleArc,salvoArcs,wheelPositions,isRacingBody,RACING_SOURCE,counterDimensions} from "../rules/vehicles.mjs";
import {dragsterEnginePosition,isDragster,isFunnyCar} from "../rules/drag-racing.mjs";
import {CAR_TRAILER_SOURCE,TRAILER_HITCHES,isCarTrailer,isFlatbedTrailer,trailerTongueDP} from "../rules/car-trailers.mjs";
import {BIG_RIG_SOURCE,SEMI_FLATBED_SPILL_DIFFICULTY,isBigRigBody,isFullTrailer,isSemiFlatbed,isSemiTrailer,isTractorBody} from "../rules/big-rigs.mjs";
import {TOWING_REVERSE_LIMIT,towingBrakingConsequence,towingCollisionWeight,trailerTireLoss} from "../rules/trailer-movement.mjs";
import {coupledTrailerActor,coupleTrailer,damageHitch,detachTrailerInPlay,followCoupledTrailer,looseTrailerEndTurn,releaseTrailer,towingActorOf} from "./trailers.mjs";
import {RIG_ACTIONS,carriedByActor,coupledFlatbedSpillCheck,finishRampOperations,finishWindjammerOperations,rigAction,semiFlatbedSpillCheck} from "./rigs.mjs";
import {rigTowInit} from "./rig-tow.mjs";
import {resizeVehicleCounters} from "./counters.mjs";
import {characterSkill,vehicleGunnery} from "../rules/characters.mjs";
import {COMPENDIUM_PUBLICATION,acrobaticsDefenseModifier} from "../rules/compendium-skills.mjs";
import {WATER_DROPPED_WEAPONS,waterDroppedWeaponEffect,deepWaterDropRefusal,waterPortFlooded,WATER_PORT_DAMAGE,offroadRollDamage} from "../rules/terrain.mjs";
import {SURFACES,BANKS,roadConditions,conditionDifficulty,terrainHandling,terrainCrashModifier,offroadWearChecks,offroadWearEffect,offroadTireWear,weatherDifficulty} from "../rules/conditions.mjs";
import {SLICK_SOURCE,slickDamage,slickFieldHazard,slickSlip} from "../rules/racing-slicks.mjs";
import {aimingBonus,volleyAimingBonuses,AERO_KINDS,CYCLE_AERO_REFUSAL,aeroCounts,CUTTER_RAMPLATE_REFUSAL,cutterWithRamplate,BLADE_KINDS,LINK_KINDS,DROPPED_KINDS,droppedFieldKind,droppedFieldSize,linkedWeapons,installedWorking,beamPowerWorking,beamPowerRefusal,ramplateAtContact,bumperSpikesAtContact,brushcutterClearsSmallTree,armorLossFlags,protectedCrew,equipmentHandling,STATUS_KINDS} from "../rules/equipment.mjs";
import {assignSecondDriver,assignTurretGunner,assignAiming,configureLink,settleDependents,configureSeat,refreshHandlingEquipment,settleAerodynamics,aerodynamicUpdates,configureWheelguard,configureComponentArmor,configureFireInsulation,configureWheelHub,configureLaserGuidance,operationalItems,handlingEquipmentFields} from "./equipment.mjs";
import {componentArmorShield,componentArmorSplit} from "../rules/component-armor.mjs";
import {workingHubs,hubFaces,hubIntercept,isMetalHub} from "../rules/armored-hubs.mjs";
import {attachedWebIds,beamContacts,cycleSideBeam,exposedWheel,laserWeb,lightChecks,struckLocation,webWeapons,wiredContact,screenedHits,hasWebResponse} from "../rules/laser-web.mjs";
import {antiTheft,checkAlarm} from "../rules/anti-theft.mjs";
import {bumperShots,bumperTrigger,checkBumper} from "../rules/bumper-trigger.mjs";
import {booster,volatileBooster} from "../rules/rocket-boosters.mjs";
import {configureRocket,fireRockets,continueRockets,exhaustRockets,checkRocketLanding} from "./rocket-boosters.mjs";
import {FOIL_TARGETS,foilTarget,workingFoils} from "../rules/oversized-foils.mjs";
import {damageFoil} from "./oversized-foils.mjs";
import {liveChute,openChute,targetChute} from "../rules/drag-chute.mjs";
import {areaEffectWeapon} from "../rules/area-sweeps.mjs";
import {turnChute,operateChute,interceptChute} from "./drag-chute.mjs";
import {watchLosses,wireTrigger} from "./loss-triggers.mjs";
import {rammingBomb} from "../rules/ramming-bomb.mjs";
import {detonateBomb} from "./ramming-bomb.mjs";
import {connectBumper,switchBumper} from "./bumper-trigger.mjs";
import {configureAntiTheft,switchAntiTheft,triggerAntiTheft} from "./anti-theft.mjs";
import {configureLaserWeb,settleExternalWebs,orderedLaserHits,startWebDeployments} from "./laser-web.mjs";
import {guidingLaser,guidedRocket,guidedAttack} from "../rules/laser-guidance.mjs";
import {throughWheelArmor,weakestFacing,FLAME_CLOUD,FLAME_CLOUD_DAMAGE,footBurnDue} from "../rules/flame-clouds.mjs";
import {isNapalmField,underFire,iceInBlast} from "../rules/napalm-mines.mjs";
import {fuseRecord,fusedLayer,fusedField,fuseArmed,FUSE_NEAR_INCHES} from "../rules/proximity-fuses.mjs";
import {isBeaconField,beaconDiverts,beaconsPassed,beaconTally,beaconLaidOff,beaconSwitchedOff,beaconLive} from "../rules/beacon-mines.mjs";
import {hubForTire,hubTireIndex} from "../rules/armored-hubs.mjs";
import {BODY_OPTIONS_SOURCE,slopeModifier,LIGHT_FRAME_SOURCE,frameDamage} from "../rules/body-options.mjs";
import {PLANT_BOOSTER_SOURCE,BOOSTER_NAMES,EXTRA_CELLS_NAME,HIGH_OUTPUT_NAME,HIGH_OUTPUT_SOURCE,HIGH_OUTPUT_FAMILY} from "../rules/plant-boosters.mjs";
import {POD_MOUNTS,POD_TOP,workingPodOn,podWeapons,podded,podIntercept,podDamage,podAimOutcome,podAimRefusal,podsTornOff} from "../rules/weapon-pods.mjs";
import {configureWeaponPods,podWeapon} from "./equipment.mjs";
import {fireInsulated,fireproofCase,flameHit,insulatedValue,insulatedDurability} from "../rules/fire-insulation.mjs";
import {workingWheelguards,wheelguardIntercept,guardForTire,guardPair,tirePair} from "../rules/wheelguards.mjs";
import {interceptWheelguard,interceptHub,burnWheelguards,configureGuardPair,deployGuardPair,finishGuardOperations,removeEquipment,mayRemoveEquipment,REMOVE_AFTER_BUILD,mayAddEquipment,ADD_AFTER_BUILD} from "./wheelguards.mjs";
import {prepareLinkedDeployment,startLinkedDeployment,recordCrewAction,saveVehicle,mechanismUnits} from "./linked-deployments.mjs";
import {MIXED_DIRECTION_MESSAGE,sameValue} from "../rules/linked-deployments.mjs";
import {isMixedLink} from "../rules/link-validation.mjs";
import {cloudLineDistance,firingHeight,targetHeight} from "../rules/cloud-lines.mjs";
import {counterElevation,sceneCloudVolumes,sceneHotSmokeVolumes,radarPath} from "./cloud-lines.mjs";
import {shotHeightModifier} from "./aim-height.mjs";
import {originalGear} from "../rules/gear-refit.mjs";
import {refitGear} from "./gear-refit.mjs";
import {changeArmorType,changeEngineMod,changeTireType,installArmor,purchaseAccessory,purchaseArmor,purchaseEnginePart,purchaseMagazine,purchasePlant,purchaseSidecar,purchaseSuspension,purchaseWeapon} from "./purchases.mjs";
import {carrySpare,clearStuckTransfer,sellInventory} from "./inventory-service.mjs";
import {settleDrowning,settleDrowningOutside,clearDrowned,dryOutPlants} from "./drowning.mjs";
import {plantDrowned} from "../rules/drowning.mjs";
import {gasEngineOf,fuelTankItem,motiveSupply,engineAccelerationRefusal,fuelTankPart,beamBatteryPart,isGasEngine,GAS_SOURCE,ENGINE_MOD_NAMES,engineModSource} from "../rules/gasoline.mjs";
import {gasEndTurn,gasHitPaths,settleGasoline,faultedPerformance} from "./gasoline.mjs";
import {isBusBody,isOversizedBody,TRUCK_BRAKING_CRASH_TABLE,SPILL_DIFFICULTY,spillChance,bedSpill} from "../rules/oversized.mjs";
import {stealthFitted,stealthOn,driveNoise,tireNoise} from "../rules/stealth.mjs";
import {speedLimits,turboUpdate,boostEndTurn,openBoostBottle,surgeEndTurn} from "./engine-boost.mjs";
import {triggerCapacitors} from "./capacitor.mjs";
import {capacitorsFitted,capacitorsCounted,plantDpChange} from "../rules/capacitor.mjs";
import {heavyBrakesFitted,HEAVY_BRAKES_SHIFT} from "../rules/heavy-brakes.mjs";
import {surgeProtectedAtHit} from "../rules/surge-protector.mjs";
import {softOnly,softReach,SOFT_NOTHING} from "../rules/soft-targets.mjs";
import {plantShorting,plantShorted} from "../rules/plant-short.mjs";
import {explosiveRound,halfBurstDamage,metalLossThreshold,EXPLOSIVE_ROUND_RADIUS} from "../rules/explosive-rounds.mjs";
import {paintWindshieldFitted} from "../rules/paint-proofing.mjs";
import {thrownMine,mineThrowRefusal,mineThrowRangeModifier,mineGoesOff,thrownAtVehicle,THROWN_MINE_SIZE} from "../rules/mine-thrower.mjs";
import {groundFieldOf,groundFieldSize,glowBag,FIELD_GUN_VEHICLE_PENALTY,GROUND_FIELD_SIZE,UNDER_FIELD,coatFor,underFieldKind,paintPenalty} from "../rules/field-guns.mjs";
import {CLOUD_BOMB_TO_HIT,cloudBombFuse,CLOUD_BOMB_DAMAGE,CLOUD_BOMB_BURST_RADIUS,isCloudBomb,cloudBombMixes,cloudBombRecord,cloudBombDue} from "../rules/cloud-bombs.mjs";
import {heavyShocksFitted,shockedHazard} from "../rules/heavy-shocks.mjs";
import {tireChainsFitted} from "../rules/tire-chains.mjs";
import {SNOW_TIRE_SOURCE,snowPatchHazard} from "../rules/snow-tires.mjs";
import {isHeavyRotary,heavyRotaryFireHazard} from "../rules/heavy-rotary.mjs";
import {switchOverdrive,overdriveEndTurn} from "./overdrive.mjs";
import {tipBed,tipperEndTurn,placeTipperObstacle} from "./tipping-bed.mjs";
import {BOAT_ACTIONS,boatAction,boatCrashFacts,boatCrashOutcome,boatEndTurn,recordBoatMove,preserveBoatState,boatAccelerationRefusal,seaStateFireModifier,seaStateManeuverModifier} from "./boats.mjs";
import {afloat,sailingBody,waterPerformance,waterSpeed} from "../rules/amphibious.mjs";
import {startHullChange,finishHullChange} from "./amphibious.mjs";
import {isWaterBody,isBoatHull,isWatercraftFrame} from "../rules/boats.mjs";
import {DECOY_KIND,launchDecoy} from "../rules/torpedo-decoy.mjs";
import {HOVER_ACTIONS,hoverAction,hoverEndTurn,preserveHoverState,hoverAccelerationRefusal,hoverManeuverModifier,hoverHandlingPenalty} from "./hovercraft.mjs";
import {isHoverBody} from "../rules/hovercraft.mjs";
import {HELICOPTER_ACTIONS,isAirCapable,helicopterAction,heliEndTurn,preserveHelicopterState,heliSpeedRefusal,heliRecomputeClimbForSpeed,heliHandlingBonus,heliManeuverModifier,heliHazardReduction,heliEffectiveTopSpeed,heliEffectivePerformance,heliRetractedWheelRefusal,heliResolveHazard,heliResolveManeuver,heliForcedCrash} from "./helicopters.mjs";
import {isHelicopterBody,helicopterClimbDeduction,helicopterDecelerateCheck} from "../rules/helicopters.mjs";
import {ejectPods,placeLostPod} from "./pod-ejection.mjs";
import {targetRack,damageRack,loadRack} from "./cargo-racks.mjs";
import {addGrenadeBox,struckBoxes,takeGrenadeFromBox,tellGm} from "./grenade-box.mjs";
import {boxesAboard,boxSentence,burningBoxText,reachableBoxes,struckBoxText} from "../rules/grenade-box.mjs";
import {targetStation,damageStation,deployStation} from "./earth-station.mjs";
import {cargoSideOpen} from "../rules/cargo-door.mjs";
import {sealFitted} from "../rules/crew-seal.mjs";
import {crewAir} from "./crew-seal.mjs";
import {sunroofStatus} from "../rules/sunroof.mjs";
import {sizeConvertible} from "../rules/construction.mjs";
import {roofPerson,targetRoofPerson} from "../rules/convertible-top.mjs";
import {moveConvertible} from "./convertible-top.mjs";
import {pintleOf,standingAtGun,requirePintleGunner,pintleContact,PINTLE_SOURCE} from "../rules/pintle.mjs";
import {damageFakeTurret} from "./fake-turret.mjs";
import {configurePintle,pintleHit} from "./pintle.mjs";
import {operateSunroof} from "./sunroof.mjs";
import {moveCargoDoor} from "./cargo-door.mjs";
import {escapeTargetModifier} from "../rules/escape-gear.mjs";
import {configureEjectionSeat,fireEjectionSeat,finishEjectionSeats,advanceEscapeFlights,clearEncounterEscapeState,launchHangGlider,maneuverHangGlider,gliderTurbulence} from "./escape-gear.mjs";
import {targetPanel,deployPanels} from "./solar-panel.mjs";
import {scatteredVolatile} from "../rules/ammo-box.mjs";
import {takeMagazineFromBox} from "./ammo-box.mjs";
import {targetCarrier,damageCarrier,configureCarrier} from "./car-top-carrier.mjs";
import {insideCargo,cargoSpacesOf} from "../rules/cargo-racks.mjs";
import {incomingFire,respondingGunners} from "../rules/gunner-response.mjs";
import {configureRadarSeeking,incomingMissiles,radarSource,seekerReady,stillSource,switchSeeker} from "./radar-seeking.mjs";
import {NO_RADAR_PENALTY,linkedSeekers,seekerBonus} from "../rules/radar-seeking.mjs";
import {connectRadar,scanRadar,radarHiding,radarSearch,settleRadarContacts} from "./radar.mjs";
import {RADIO_BLOCKED,blockedAt,blockedOn,counterBlocked} from "./radio-blocker.mjs";
import {BLOCKER_CONTROL_MILES} from "../rules/radio-blocker.mjs";
import {contactKey as radarContactKey,recordContact as recordRadarContact} from "../rules/radar-hiding.mjs";
import {detectorOnline,radarResponses} from "../rules/radar.mjs";
import {connectGunnerResponse,endGunnerOrder,linkComputerGunner,orderComputerGunner} from "./computer-gunner.mjs";
import {autopilotRefusal,checkProgramSpeed,pilotDriving,pilotPenalty,routeProgram,PILOT_SOFTWARE,PILOT_SOURCE} from "../rules/autopilot.mjs";
import {computerGunners,gunnerOrder,gunnerWeapons,gunnerFireRefusal,orderEnd,sharedSetRefusal,softwareModifier,softwarePackages,softwareScrambles,softwareSurgeDue,SOFTWARE_KIND} from "../rules/computer-gunner.mjs";
import {vehicleSensors,sensedNight,radarSight} from "../rules/vehicle-sensors.mjs";
import {guidedMissile,closePenalty,missileModifiers,missileStep,missileSpent,firerMoved,radarBearing,jammerBlocks,RADAR_GUIDED,WIRE_GUIDED,missileSpeed,wgmLaunchAllowed,wgmArmed} from "../rules/guided-missiles.mjs";
import {overworkChange,strainAtTurnEnd,plantBlast} from "./plant-overspeed.mjs";
import {switchJammer,jammerOn,radarDown,refreshPilots,settleJammer,SWITCHED_DEVICES} from "./radar-jammer.mjs";
import {burstCloud} from "../rules/distance-rockets.mjs";
import {chaffModifier} from "../rules/chaff.mjs";
import {idleTimer,programTimer,timerDue,timerText,timerExpenditure} from "../rules/weapon-timer.mjs";
import {atadUnit,atadConnected,atadEntered,atadSeen,atadSees,iffFriend} from "../rules/automatic-targeting.mjs";
import {connectAtad,setAtadRange,setIffCode,targetingObjects,hitTargetingObstacle} from "./automatic-targeting.mjs";
import {slopeSpeed,SLOPE_SOURCE} from "../rules/slope.mjs";
import {boostBottlePart,directionLimit} from "../rules/engine-boost.mjs";
import {pitCrewAction,pitStop,pitRefusal} from "./racing.mjs";
import {roadForkCommand,dropPursuitDebris} from "./pursuit-debris.mjs";
import {startRace,endRace,correctRace,raceAtPhaseEnd} from "./race-laps.mjs";
import {accessoryPlan,armorPlan,bedBoxArmorPlan,magazinePlan,sidecarArmorPlan,weaponPlan} from "../rules/purchases.mjs";
import {BACK_TURRET,TURRET_MOUNTS,turretFace,turretBlockedEnd,turretBlockedMessage,decoyContact,aimedTurretPlace,exposedTurret,gunnerTurret,installedTurret,isTurretMount,turretPlace,requireWeaponMount,turretGunnerBonus,turretGunnerId,turretGunnerRefusal} from "../rules/turrets.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {configureTurret,deployTurret,finishTurretOperations} from "./turrets.mjs";
import {configureWeaponCover,setWeaponCover,moveWeaponCover} from "./weapon-covers.mjs";
import {coverClosed,coverMoved,requireOpenCover,COVER_SOURCE} from "../rules/weapon-covers.mjs";
import {blownPatch,PORT_PATCH_SOURCE} from "../rules/port-patch.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {turnFireChance,componentFireMark,componentIgnites} from "../rules/component-fire.mjs";
import {EXPLOSION_DAMAGE,inExplosion,sideToward} from "../rules/explosion-blast.mjs";
import {FIRING_WEATHER,firingWeather} from "../rules/shot-conditions.mjs";
import {firingPoint,counterParts,justInside,lineLength,chooseLine,lineHeading,outOfArc,reachesCounter} from "../rules/line-of-fire.mjs";
import {firingSurface,requireOpenLine} from "./shot-conditions.mjs";
import {operateSearchlight,operatePortableSearchlight,rechargePortableSearchlight,searchlightConditions,targetSearchlight,damageSearchlight,crewBlinded} from "./searchlights.mjs";
import {pendingHitKey,isCount,isText,plain,stepDone,stepResult,keepResult,stepDice,stepUpdate,itemChange,settleHitNotes,reconciliationNotes,legacyHitCutoff,legacyStepCutoff,holdLegacyHit,noteForGM,legacyHeld,holdAcknowledged,stepBase,sameFacts,RECONCILE} from "./component-hits.mjs";
import {ensureHitStore,hitRecord,saveHitRecord,clearHitRecords,forgetMissingStore,hasHitRecord,saveStopDetail,isValidStore} from "./hit-store.mjs";
import {saveSecretSpeed,readSecretSpeeds,clearSecretSpeeds} from "./secret-speed-store.mjs";
import {outstandingRecovery} from "../rules/encounter-readiness.mjs";
import {blindedManeuverDifficulty} from "../rules/searchlights.mjs";
import {specialPreview,specialStep} from "../rules/special-movement.mjs";
import {injurePerson,medicalAction,expireMedical} from "./medical.mjs";
import {driverInjuryHazards} from "./driver-injury.mjs";
import {startPedestrian,advancePedestrian,pedestrianAction,footAllowance,footSpeed} from "./pedestrians.mjs";
import {pedestrianSpent,representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {activePortableFlamethrower,PFT_STRIKE_MAX,pftExplosionHeading} from "../rules/anti-aircraft-pft.mjs";
import {cycleBalance,cycleDown,fallenRecord,markFallenRefusal,FALLEN_REASON} from "../rules/fallen-cycle.mjs";
import {walkCycle} from "./walk-cycle.mjs";
import {gmFall,retryFall} from "./personal-falls.mjs";
import {followRoofs} from "./roof-landing.mjs";
import {climb,dropKnockedOut,noteKnockedOut} from "./climbing.mjs";
import {openCoverContext,registerOpenGroundCover} from "./open-cover.mjs";
import {bodyHeight,vehicleBodyHeight,climbedFeet,climbRange,fieldGround,fieldReachesClimber,inWayOfClimb,lowestPoint,reachTo} from "./climb-height.mjs";
import {pairIgnition,sendIgnition} from "./remote-ignition.mjs";
import {boardingAction,stopPickUp,finishBoarding,finishIgnition,jumpFromVehicle,linkedFoot} from "./boarding.mjs";
import {openDoorDamage} from "../rules/boarding.mjs";
import {burstSpecification} from "../rules/weapon-effects.mjs";
import {isTankGun} from "../rules/restricted-mounts.mjs";
import {MINE_BURST_RADIUS} from "../rules/area-sweeps.mjs";
import {areaSweep,selectSweepCasualties} from "./area-sweeps.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {CYCLE_PUSH_SPEED,cyclePushTarget,SIDECAR_FRAMES,isCycleBody,isTrikeBody,trikeTopTargetable,trikeExposedWheelHit,sidecarVisible,onSidecarSideStrictly,wholeCycleSidecarSplit} from "../rules/cycles-trikes.mjs";
import {advanceSidecars,removeSidecars} from "./loose-sidecar.mjs";
import {WIND_SHELL_SOURCE} from "../rules/wind-shell.mjs";
import {finishWindShell,interceptWindShell,slowAfterShellLoss} from "./wind-shell.mjs";
import {interceptCoat} from "./radar-coat.mjs";
import {emptyMagazine} from "../rules/rocket-magazine.mjs";
import {criticalText,handCriticalDamage,structuralCriticalDamage} from "../rules/critical-hits.mjs";
import {isCritical,registerCriticalHits,sideOpen,withCritical} from "./critical-hits.mjs";
import {coatOn,workingCoats} from "../rules/radar-hiding.mjs";
import {RADAR_PROOF_SOURCE,radarProofType} from "../rules/armor-types.mjs";
import {damageSidecar,sidecarAttached,damageCycleWeaponHit,rollCycleSide,targetRider,jettisonSidecarAction,cycleBladePassAction} from "./cycles-trikes.mjs";
import {personalEquipment} from "./personal-equipment.mjs";
import {personalAttack} from "./personal-combat.mjs";
import {personalFlare} from "./personal-flare.mjs";
import {beginPersonalReload,finishPersonalReload} from "./personal-reload.mjs";
import {meleeAttack} from "./melee.mjs";
import {wearPersonalArmor,wearFireSuit,wearFlakJacket} from "./personal-armor.mjs";
import {impactArmorActive,personalReflexPenalty} from "../rules/personal-armor.mjs";
import {wornFireSuit} from "../rules/fire-suits.mjs";
import {attachBayonet,addArmorSpikes} from "./personal-blades.mjs";
import {addFoldingStock,toggleFoldingStock} from "./folding-stock.mjs";
import {addLaserScope,configurePersonalGuidance,aimLaserScope} from "./laser-scope.mjs";
import {suppressedShot} from "../rules/catalog-refits.mjs";
import {addSilencer} from "./silencer.mjs";
import {addRifleGrenadeAdapter,attachRifleGrenade,removeRifleGrenade,finishRifleGrenadeOperation,fireRifleGrenade,applyNeedleHit,advanceNeedleDrugs,clearEncounterNeedleDrugs} from "./cfh-personal-weapons.mjs";
import {activeRiotShield,hitFromFront} from "../rules/riot-shield.mjs";
import {changeBackpack,changeVest,movePersonalStorage} from "./personal-storage.mjs";
import {breakReflexTies,canReclaimPriority,choiceRank,choosesBefore,driverReflexes,holdKey,movementHeld,movementOrderRefusal,movesBefore} from "../rules/movement-order.mjs";
import {waiveMovement} from "../rules/movement-readiness.mjs";
import {tripodEquipment,changeTripod,reloadTripod,finishTripodReload,fireTripod} from "./personal-tripods.mjs";
import {activeTripodShield} from "../rules/personal-tripods.mjs";
import {advanceWaterGear,waterGear} from "./aquatic-gear.mjs";
import {tankFacts} from "../rules/aquatic-gear.mjs";
import {changePortableKit,changeSwimFins,finishPersonalGear} from "./personal-gear.mjs";
import {adoptOperations,clearCopy,heldPeople,registerPersonalOperations,resetOperations,restoreCopies,restoreCopy,runOperation} from "./personal-operations.mjs";
import {availableTo,obstacleAction,pickUpChoices,finishRecordedObstacleOperations,dropFromHelpless,orphanedEntry,CARRIED_OBSTACLES} from "./obstacle-carrying.mjs";
import {phaseEndDebris,discardPhaseDebris,assertPhaseDebrisUsable,phaseEndInProgress,endTurnFireDone,endTurnRecovered,clearPhaseDebris,beginEndTurnFire,confirmPhaseEnd,recordEndTurnFire,PHASE_DEBRIS,damageBaselines,incompleteExplosionNote} from "./debris-production.mjs";
import {aboardUuids,cycleRiders,throwGrenade,throwOutGrenade,pickUpGrenade,levelRecord,setGrenadeTimer,resolveGrenades,detonateRadioGrenade,loadGrenadeLauncher,fireGrenadeLauncher,rollDeviation} from "./grenades.mjs";
import {guidanceModifier} from "../rules/radio-control.mjs";
import {authorizeGuidance,guidanceOperator,linkedSender,meterGuidance,pairGuidance} from "./remote-guidance.mjs";
import {radioSignal} from "./radio-signal.mjs";
import {cutPlastique,emplaceExplosive,triggerPlunger,resolveExplosives,damageDirectWeapon} from "./personal-explosives.mjs";
import {LIMPET_BEACON_BONUS,limpetBeaconDiverts,limpetBeaconsOnPath} from "../rules/limpet-beacon.mjs";
import {emplaceLimpetBeacon,toggleLimpetBeacon,limpetBonus,liveLimpetBeacons,guidedShotLimpet} from "./limpet-beacon.mjs";
import {pedestrianDischargerEquipment,changePedestrianDischarger,triggerPedestrianDischarger} from "./pedestrian-dischargers.mjs";
import {attachUnderRifle,gyroShellEquipment,loadGyroslugger,reloadGyroslugger,fireGyroslugger} from "./gyrosluggers.mjs";
import {loadPersonalGrenadeLauncher,firePersonalGrenadeLauncher} from "./personal-grenade-launcher.mjs";
import {assertMayUseWeapons,weaponUser,WEAPON_ACTIONS} from "../rules/weapon-use.mjs";
import {rollEnding,rolledReason,spinRecovery,spinFacing,spinTurn,reverseLimit,rolledSide,vaultQuarters,vaultTire,flipTire,flipsEndOverEnd} from "../rules/crash-endings.mjs";
import {controllerId,seatedControllerId,substituteOf,barredPassenger,barredSidecarRider,substituteManeuverRefusal,substituteSpeedRefusal,substituteWeaponRefusal,substituteDifficulty,substituteCoasts,controlsUsedMark,substituteSeat} from "../rules/substitute-driver.mjs";
import {driverSwitch} from "../rules/second-driver.mjs";
import {freezeBody,requireNotFrozen,thawBody} from "./body-freezer.mjs";
import {IDLE_PLANT,idlePlant,plantGroups,runningPlantType} from "../rules/second-plant.mjs";
import {feedElectronics,switchPlant} from "./second-plant.mjs";
import {grenadeFlightCounters,grenadePhaseStatus,grenadeLanding,groundShotDeviation} from "../rules/grenades.mjs";
import {interiorComponents,interiorComponentDamage} from "../rules/grenade-interior.mjs";
import {grenadePickupRefusal} from "../rules/grenade-pickup.mjs";
import {operationBlocksDriving} from "../rules/grenade-readiness.mjs";
import {conscious,controlsAvailable,personalImpairment,sightPenalty} from "../rules/personal-effects.mjs";
import {advanceWorldEffects,personalEffectAction,afflictionUpdate,tearGasUpdate} from "./personal-effects.mjs";
import {tearGasExposures} from "./tear-gas.mjs";
import {createCommandGate,withCommandLock,finishedCommands,recordFinished} from "./command-lock.mjs";
import {closeInterruptedCommands,interruptedNotice} from "./stranded-commands.mjs";
import {actionDisplayLabel} from "../sheets/action-feedback.mjs";
import {pendingCard,resultCard,refusalCard,refusalText,cardTiming,workshopChangesCard} from "./chat-cards.mjs";
import {showMovementOverlay,clearMovementOverlay,movementOverlayLabel} from "../sheets/movement-overlay.mjs";
import {runViewerSafePreview} from "../sheets/preview-core.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {BOOTLEGGER_IMPACT_SPEED,PEDESTRIAN_COLLISION_TYPES} from "../rules/pedestrian-collision.mjs";
import {pedestriansOnPath,planPedestrianHit,pedestrianPlanText,hitPedestrian} from "./pedestrian-collision.mjs";
import {moveOnGround,moveCounter,nearPose,poseText} from "./ground-move.mjs";
import {evenOut,maneuverRecord,sameManeuverRecord,poseSnapshot,tokenStamp,watchCounterEdits,confirmedWrite,levelOf} from "./evening-out.mjs";
import {fieldReachesLevel,fieldLevelData,levelsMeet} from "../rules/field-levels.mjs";
import {ICE_DIFFICULTY,meltedIce} from "../rules/ice.mjs";
import {isDischarger,dischargersLost,burstChargeOf,burstChargeOffset,chargeClearsOwnVehicle} from "../rules/dischargers.mjs";
import {blastPartDamage} from "../rules/grenade-payloads.mjs";
import {catalogDropFeet,catalogHeightFeet,fallHeightFeet,firstMeeting,heightMeetsRange,heightsMeet,splitTravel,jumpHeightFeet,jumpTravel,vaultTravel,vehicleMet,PERSON_HEIGHT_FT} from "../rules/fall-contact.mjs";
import {CLOUD_DEPTH_FT} from "../rules/cloud-lines.mjs";
import {SHOOT_OVER_MODIFIER,vaultQuartersFlown} from "../rules/vehicle-heights.mjs";
import {collisionDrop,saveCollisionDrop,edgeSupport,edgesBehind,landingEdges,settleEdges,settleLandingEdges,clearEdgeCorner,clearEdgeLanding,edgeHandlingCap} from "./edges.mjs";
import {dropLanding,readEdgeSlide,slideSpeed} from "../rules/edge-drops.mjs";
import {readEncounter,saveEncounter as saveSnapshot,mutateEncounter} from "./encounter-store.mjs";
import {recordedEncounterScene,encounterScene,encounterSceneId,encounterCounters,sceneById} from "./encounter-scene.mjs";
import {wallBlocksSight,wallsAt,arenaWallFireRefusal,lowWallShields} from "./scene-walls.mjs";
import {breachCount,breachedBuilding} from "../rules/buildings.mjs";
import {planCollapse,collapseHits,scatterCollapse} from "./building-collapse.mjs";
import {wallOpening} from "../rules/wall-breaches.mjs";
import {wallStance,arenaWallCrashNote,ARENA_WALL_LABELS} from "../rules/arena-walls.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {atlasTerrainAllowed,woodsCapAt,vegetationShotEffect,planAtlasMoveEvents,resolveAtlasMoveEvent,settleSteepSlopeSideways,shootCeiling} from "./atlas-terrain.mjs";
import {atlasRoadSection,reinforcementClockCommand,reinforcementClockOnNewTurn,bystanderDriverCommand,eventScoreboardCommand,tagOnHitApplied} from "./atlas-scenarios.mjs";
import {personalVisionAction,markPersonalPaint} from "./personal-vision.mjs";
import {wornArmoredVest,wornFlakJacket,personalInterception} from "../rules/personal-vests.mjs";
import {wornPortableKit,packBatteryItem,wornPackBattery,backUnitStrikeOn,batteryIgnites,batteryFireChecks,PACK_BATTERY} from "../rules/personal-gear.mjs";
import {usePortableExtinguisher,refillPortableExtinguisher} from "./portable-extinguishers.mjs";
import {angleEntered,moveInFlight,planJumpLanding,planJumpTakeoff,recordJumpTakeoff,resolveJumpLanding,settleFlightReach} from "./jumping.mjs";
import {catalogFlightOf,catalogJumpsOn,planCatalogFall,planCatalogLanding,planCatalogTakeoff,recordCatalogFall,recordCatalogTakeoff,registerCatalogJumps,resolveCatalogLanding} from "./catalog-jumps.mjs";
import {airDifficulty,catalogLandingDue,isCatalogFall,isCatalogFlight} from "../rules/catalog-airborne.mjs";
import {landedFeet,planFallImpact,planFallStart,recordFallStart,resolveFallImpact} from "./falls.mjs";
import {readFalling,requireStillFalling} from "../rules/falls.mjs";
import {airborneDropWasted,airborneFireModifier,airborneRemaining,airborneTravel,flightAtSpeed,flightComplete,flightEnd,offGround,readAirborne} from "../rules/airborne.mjs";
import {climbablesAt,vehicleSlope,climbGradeAt} from "./terrain-regions.mjs";
import {collisionRegionSources,pedestrianPosture,planTerrainRegions,solidRegions,rampUnder,resolveTerrainEvent,settleCountedTerrain,reportCountedTerrain,countTerrainUnder,surfaceReader,settleSurfaceRegion,sceneUnmarkedGround,clearStraddling,terrainRegionSources,droppedFieldWater,configureTerrainRegion,TERRAIN_GM_ONLY,TERRAIN_NOT_REGION,writeRoadConditions,conditionsRecord,CONDITIONS_CHANGED,CONDITIONS_UNCONFIRMED,CONDITIONS_INCONSISTENT,vehicleWater,settleWaterDeceleration,tireWaterTargeting,forcedRubbleStop} from "./terrain-regions.mjs";
import {rubbleChoices,selectRubbleCollision,rubbleCollision,NO_RUBBLE,CHOOSE_RUBBLE} from "../rules/rubble-vehicles.mjs";
import {longSideHalf,obstacleImpact,slideAlongFace,selectFixedObstacleCollision,fixedObstacleCollision,crashBarrierCollision,FIXED_OBSTACLE_KINDS,counterTouchesPolygon,savedPositionTolerance,fixedObstacleChoices,NO_FIXED_OBSTACLE,RAMPLATE_NOT_AUTOMATED,CHOOSE_OBSTACLE,ditchFallChoices,ditchFallCollision,assertDitchFall,NO_DITCH,CHOOSE_DITCH} from "../rules/fixed-obstacle-collision.mjs";
import {terrainRegionData,sampleMovementPath,firstContact,ZONE_TIE,orderByPosition,precedes,sceneTerrainRegions,waterManeuverRefusal,WATER_MANEUVER_CAP} from "../rules/terrain-scene.mjs";

const ID = "ballistic-asphalt";
const clone = value => foundry.utils.deepClone(value);
// ObjectField updates merge by default. Transient state and new crash outcomes
// must discard keys belonging to the previous encounter or crash type.
const replace = value => new foundry.data.operators.ForcedReplacement(value);
// Pure timing helpers read state.rules.ruleset directly. Give them the same
// clock as activeRuleset without freezing a guess about an older encounter.
function gameplayClock(state) {
  const raw=state.rules;
  if(raw!==undefined&&(!raw||typeof raw!=="object"||Array.isArray(raw)))return state;
  if(raw&&Object.hasOwn(raw,"toJSON"))return state; // Preserve unknown metadata for validation.
  if(raw?.ruleset!=null&&raw.ruleset!=="")return state;
  const ruleset=activeRuleset(state);
  const rules=raw===undefined?encounterRules([],{ruleset}):{...raw,ruleset};
  // The store takes JSON snapshots for both merging and persistence. Keep
  // the original profile (including an absent one) in those snapshots.
  Object.defineProperty(rules,"toJSON",{value:()=>raw});
  state.rules=rules;
  return state;
}
export const encounter = ()=>gameplayClock(readEncounter());
async function saveEncounter(state,options) {
  const saved=await saveSnapshot(state,options);
  // A rebase can replace the caller's nested objects with saved JSON.
  gameplayClock(state);
  return saved;
}
// Between encounters a new build uses the world choice. During play the
// encounter's saved edition wins, even if a settings update arrives late.
function edition(state=globalThis.game?.settings?.get?encounter():null) {
  return {ruleset:state?.active?activeRuleset(state):worldRuleset()};
}
const deluxe=state=>isDeluxeRuleset(edition(state).ruleset);
const turnLength=state=>phasesPerTurn(edition(state).ruleset);
const lastPhase=state=>isLastPhase(state,edition(state).ruleset);
const crashFormula=state=>deluxe(state)?"1d6":"2d6";
function automaticBlocked(actor,state) {
  const local=actor.system.turnState;
  return deluxe(state)&&(local?.blocksAutoFire===true||local?.crash?.blocksAutoFire===true||local?.firePenalty===null);
}
function vehicleAllowance(actor,state,speed=actor.system.speed) {
  const local=actor.system.turnState??{};
  return phaseAllowancePlan(speed,state,local,{...edition(state),climbDeduct:helicopterClimbDeduction(local.heli,state.phase,turnKey(state))}).allowance;
}
export const phaseKey = state => `${state.id}:${state.turn}:${state.phase}`;
const turnKey = fireTurnKey;
// `round`: the round this shot was aimed with (mixed loads, Compendium 1990 p. 84); "" takes the top one.
const ammoUpdate = (data,round="",count=1) => Object.fromEntries(Object.entries(consumeAmmunition(data,{round,count})).map(([key,value])=>[`system.${key}`,value]));
function requireWeaponPower(actor,data) {
  if(data.kind==="laser"&&!beamPowerWorking(actor.items.contents))throw new Error(beamPowerRefusal(actor.items.contents)[0]);
  // A weapon that draws power with every round (Compendium 1990 p. 76) needs a working supply with enough left.
  const refusal=drawRefusal(actor.items.contents,actor.system,data);
  if(refusal)throw new Error(refusal[0]);
}
const tireOptions=actor=>({family:vehicleFamily(actor.system.design.body),activeSuspension:installedWorking(actor.items.contents,"activeSuspension"),plasticCore:tireFact(actor.system.design,spec=>spec.tire===PLASTIC_CORE)});
const driverAbility=(actor,person,water=afloat(actor.system))=>drivingAbility(water?{body:"dinghy"}:actor.system.design,person.system,edition());
const wheelDisabled=actor=>actor.system.rocketFrameBent||!afloat(actor.system)&&!(isAirCapable(actor.system.design)&&actor.system.turnState?.heli?.airborne)&&tireCondition(actor.system.tires,tireOptions(actor)).immobilized;
const escape = value => foundry.utils.escapeHTML(String(value));
const primaryGM = () => game.users.activeGM?.id === game.user.id;
const ruleDocuments=actor=>{const seen=new Set((actor.system.crew??[]).map(member=>member.actorId));const scId=actor.system.design?.sidecar&&actor.system.sidecar?.attached!==false?actor.system.sidecar?.passengerId:"";const ids=[...seen,...(scId&&!seen.has(scId)?[scId]:[])];return [actor,...(actor.items?.contents??[]),...ids.flatMap(id=>{const person=game.actors.get(id);return person?[person,...person.items.contents]:[];})];};
let previewGeneration=0;
let previewFeedback=null;
export function movementPreviewFeedback(actorUuid,{tokenUuid,origin}={}) {
  return previewFeedback?.actorUuid===actorUuid&&(tokenUuid===undefined||previewFeedback.tokenUuid===tokenUuid)&&(origin===undefined||previewFeedback.origin===origin)?previewFeedback:null;
}
function setPreviewFeedback(value) {
  previewFeedback=Object.freeze(value);
  Hooks.callAll?.("ballisticAsphaltMovementPreview",previewFeedback.actorUuid);
}

// `plant` checks the design with another power unit type (a type change being
// bought); `design` overrides design fields for a proposed change (a tire type
// change, issue #236). `ruleset` works it out under a named edition, for the audit of an edition change (#828).
export function designFor(actor,items,{sidecarAttached,armor:armorOverride,sidecarArmor:sidecarArmorOverride,bedBoxArmor:bedBoxArmorOverride,plant,stock=actor.system.service?.salvaged,design:designOverride,ruleset}={}) {
  const crew = actor.system.crew;
  // A vehicle built before a rule changed keeps what it already carries.
  const built = actor.system.initialized || actor.items.some(item=>item.system.kind==="plant");
  // A design override that names a sidecar (a stored sidecar being refitted) checks it with its own armor.
  const effectiveDesign = {...actor.system.design, ...designOverride};
  const hasSidecar = Boolean(effectiveDesign.sidecar);
  const sc = hasSidecar ? (actor.system.sidecar ?? {}) : {};
  const scArmor = hasSidecar ? (sidecarArmorOverride ?? actor.system.sidecarArmor ?? {}) : {};
  const hasBox = Boolean(effectiveDesign.bedBox);
  const boxArmor = hasBox ? (bedBoxArmorOverride ?? actor.system.bedBoxArmor ?? {}) : {};
  const trailerBody = isCarTrailer(effectiveDesign.body) || isSemiTrailer(effectiveDesign.body);
  // Compendium 1990 pp. 16, 58, 62: a coupled trailer's weight counts in the towing vehicle's performance (not its chassis limit),
  // mismatched trailer tires subtract 1 from the towing vehicle's handling class, and a coupled tractor gains HC 1 (vs solo HC 0).
  const coupled = !trailerBody ? coupledTrailerActor(actor) : null;
  const coupledStats = coupled ? designFor(coupled,undefined,{ruleset}) : null;
  const carriedCargo = (actor.system.tow?.carriedVehicles ?? []).map((entry, idx) => ({ id: `carried-${idx}`, type: "component", system: { kind: "cargo", location: "cargo", weight: Number(entry.weight ?? 0), spaces: Number(entry.spaces ?? 0), cost: 0 } }));
  return construction({ ...actor.system.design,lowTech:lowTechCampaignOn(),camperShell:actor.system.originalConstruction?.camperShell,...designOverride,...(ruleset?{ruleset}:edition()),...(plant?{plant}:{}),secondPlantRunning:runningPlantType(items??actor.items.contents),...(coupledStats?{towedWeight:coupledStats.weight,towedTireMismatch:Boolean(coupledStats.trailerTireMismatch||coupledStats.tireMismatch)}:{}),coupledRig:isTractorBody(effectiveDesign.body)&&Boolean(coupled),conditions:actor.system.conditions,speed:actor.system.speed, crew: trailerBody ? crew.filter(member => member.role !== "passenger").length : (crew.filter(member => member.role !== "passenger").length || 1),
    gunners: crew.filter(member => ["gunner", "tripodGunner"].includes(member.role)).length,
    tripodOperators: crew.filter(member => member.role === "tripodGunner").length,
    passengers: isBusBody(effectiveDesign.body)
      ? Math.max(0, crew.filter(member => member.role === "passenger").length - Number(effectiveDesign.luxuryPassengers ?? 0))
      : crew.filter(member => member.role === "passenger").length,
    armor: Object.fromEntries(bodyFacings((designOverride?.body)??actor.system.design.body).map(face => [face,(armorOverride??actor.system.armor)[face]?.max??0])),
    metal: Object.fromEntries(bodyFacings((designOverride?.body)??actor.system.design.body).map(face => [face,(armorOverride??actor.system.armor)[face]?.metalMax??0])),
    sidecarArmor: hasSidecar ? Object.fromEntries(FACINGS.map(face => [face, scArmor[face]?.max ?? 0])) : {},
    sidecarMetal: hasSidecar ? Object.fromEntries(FACINGS.map(face => [face, scArmor[face]?.metalMax ?? 0])) : {},
    bedBoxArmor: hasBox ? Object.fromEntries(FACINGS.map(face => [face, boxArmor[face]?.max ?? 0])) : {},
    bedBoxMetal: hasBox ? Object.fromEntries(FACINGS.map(face => [face, boxArmor[face]?.metalMax ?? 0])) : {},
    sidecarPassenger: hasSidecar && Boolean(sc.passengerId),
    mountedSpaces: built ? weaponSpacesByFacing(actor.items.contents) : {},
    mountedWatercraftGear: built && isWatercraftFrame(actor.system.design.body)
      ? actor.items.contents.filter(item=>item.system.location!=="cargo").map(item=>({id:item.id,kind:item.system.kind,quantity:item.system.quantity??1})) : [],
    mountedAero: built ? aeroCounts(actor.items.contents) : {},
    mountedCutterRamplate: built && cutterWithRamplate(actor.items.contents),
    sidecarAttached: sidecarAttached ?? (hasSidecar && sc.attached !== false),
    // Construction already counts the plant. Include only its protective fittings here.
    items: [...(items??actor.items.contents.map(item=>item.toObject())).flatMap(item=>{
      const data=item.system;
      // The second plant is a part with its own price, weight and space, whether it runs or not; the vehicle's own, running or idle, is the design's.
      if(data.plantType)return [{...item,id:item.id??item._id,type:item.type,name:item.name,system:{...data,kind:IDLE_PLANT}}];
      if(!["plant",IDLE_PLANT].includes(data.kind))return [item];
      if(!data.componentArmor?.max&&!data.fireInsulated)return [];
      return [{id:item.id??item._id,type:item.type,system:{kind:"plant",location:data.location,gas:data.gas,componentArmor:data.componentArmor,fireInsulated:data.fireInsulated}}];
    }),...carriedTires(stock),...carriedCargo]
  });
}

function owned(actor, user) {
  if (!actor || !actor.testUserPermission(user,"OWNER")) throw new Error("You must own this vehicle.");
  if (actor.type !== "vehicle") throw new Error("This action requires a vehicle.");
}
function requireGM(user) { if (!user.isGM) throw new Error("Only the GM can perform this action."); }
function requireEncounter(actor, state) {
  if (!state.active || !state.participants.includes(actor.uuid)) throw new Error("Start an encounter including this vehicle first.");
  if (actor.system.destroyed) throw new Error("This vehicle is destroyed.");
}
// Conservative local checkpoints, not a transaction or a complete input read set.
// Keep the original encounter/source identity through preparation and refresh.
function liveActionAdmission(actor,payload,state,user) {
  // An unnamed source resolves like every other command: through the only
  // counter, never by picking one of several.
  const expected=JSON.stringify(state),named=payload.tokenUuid||singleCounter(actor),source=named?foundry.utils.fromUuidSync(named):undefined;
  const check=()=>{
    if(!primaryGM())throw new Error("Only the active GM resolves shared commands.");
    const requester=game.users.get(user.id);
    if(!requester)throw new Error("The authenticated requesting user is unavailable.");
    if(foundry.utils.fromUuidSync(actor.uuid)!==actor)throw new Error("The acting vehicle changed; refresh and try again.");
    owned(actor,requester);
    const current=encounter();validateEncounterRules(current.rules);
    if(JSON.stringify(current)!==expected)throw new Error("The encounter changed while preparing this action; refresh and try again.");
    requireEncounter(actor,current);assertSupportedRecord(actor);
    for(const uuid of current.participants){const participant=foundry.utils.fromUuidSync(uuid);if(participant)assertSupportedRecord(participant);}
    if(!source||foundry.utils.fromUuidSync(source.uuid)!==source||source.documentName!=="Token"||source.actor?.uuid!==actor.uuid||source.parent.tokens.get(source.id)!==source||!source.testUserPermission(requester,"OWNER"))throw new Error("Select this vehicle's owned scene token first.");
  };
  return {check,tokenUuid:source?.uuid};
}
const outsideCrew=(person,state)=>representedOnFoot(person.system,state.participants?.includes(person.uuid));
const sidecarRiderId=actor=>(sidecarAttached(actor)&&actor.system.sidecar?.passengerId)||"";
const occupants=(actor,state)=>[...new Set([...actor.system.crew.map(member=>member.actorId),sidecarRiderId(actor)].filter(Boolean))].map(id=>game.actors.get(id)).filter(person=>person&&!outsideCrew(person,state)&&(!person.system.seatedVehicle||person.system.seatedVehicle===actor.uuid));
// A blinded driver (Classic p. 59): a searchlight on the vehicle's occupants
// or the driver's own blindness, such as a flash (Sacha, 2026-12-24, Q3).
function driverBlind(actor,state,driver=vehicleDriver(actor,state)) {
  return Boolean(driver)&&(crewBlinded(state,actor.uuid,driver)||personalImpairment(driver.system,edition(state)).blind);
}
const drivingByComputer=(actor,state)=>actor.system.autopilot?.engaged===true&&pilotDriving(actor.system,operationalItems(actor),{jamming:radarDown(actor,state)});
// The person at the controls, if able (Classic p. 30).
function vehicleDriver(actor,state) {
  if(actor.system.autopilot?.engaged)return undefined;
  const sender=linkedSender(actor);
  const person=actor.system.guidance?.senderId?guidanceOperator(actor,state):game.actors.get(controllerId(actor.system));
  return person&&controlsAvailable(person.system,edition(state))&&!outsideCrew(person,state)&&!operationBlocksDriving(person.system)&&!resting(person.system.pedestrian??{})&&(!person.system.seatedVehicle||person.system.seatedVehicle===(sender??actor).uuid)?person:undefined;
}
const hasController=(actor,state)=>drivingByComputer(actor,state)||vehicleDriver(actor,state)?.system.health.value>=2;
// Drivers with a pending personal operation, once each by UUID.
const withOperations=actors=>[...new Map(actors.filter(actor=>actor?.type==="driver"&&actor.system.personalOperation?.encounter).map(actor=>[actor.uuid,actor])).values()];
// Obstacle mirrors are cleaned up even when their encounter field is missing or
// empty: only the GM's record authorises them, so any such mirror is checked.
const withObstacleMirrors=actors=>[...new Map(actors.filter(actor=>actor?.type==="driver"&&actor.system.personalOperation?.kind==="obstacleCarry").map(actor=>[actor.uuid,actor])).values()];

// driving: the speed command, which a driver setting a grenade timer may still give (operationBlocksDriving).
function crewActor(actor, id, role, {driving=false}={}) {
  if(actor.system.guidance?.senderId) {
    const operator=guidanceOperator(actor,encounter());
    if(!operator||id&&id!==operator.id)throw new Error("The remote operator or guidance link is unavailable.");
    return crewActor(linkedSender(actor),operator.id,role,{driving});
  }
  const member = actor.system.crew.find(member => id ? member.actorId === id : member.role === role);
  const scId = sidecarRiderId(actor);
  const person = member ? game.actors.get(member.actorId) : (id && id === scId ? game.actors.get(scId) : undefined);
  if (!person || person.type !== "driver") throw new Error("Assign an appropriate crew member first.");
  if (!controlsAvailable(person.system,edition())) throw new Error("This crew member cannot act.");
  if(outsideCrew(person,encounter()))throw new Error("This crew member is on foot.");
  if(person.system.seatedVehicle&&person.system.seatedVehicle!==actor.uuid)throw new Error("This crew member occupies another vehicle.");
  if(person.system.boarding?.encounter)throw new Error("This crew member is busy with a door or seat action.");
  if(driving?operationBlocksDriving(person.system):person.system.personalOperation?.encounter)throw new Error("This crew member is busy with personal equipment.");
  if(resting(person.system.pedestrian??{}))throw new Error("This crew member must finish resting.");
  const steering=driving?null:substituteWeaponRefusal(actor.system,person.id,encounter());if(steering)throw new Error(steering);
  return person;
}
// Classic Crash Table 1 (p. 17): a crashing vehicle carries on in the
// direction it was travelling, so a reversing counter's crash heading is its
// facing plus 180 degrees. The saved counter's facing is current (crash
// movement can turn it without a recorded move); `fallback` is used only
// when the vehicle has no active counter.
function headingOfTravel(actor,fallback,token=encounterCounters(actor,encounter())[0]) {
  if(isHoverBody(sailingBody(actor?.system))&&Number.isFinite(actor.system.turnState?.hover?.vectorHeading))return travelHeadingOf({rotation:actor.system.turnState.hover.vectorHeading},actor.system.speed);
  const rotation=token?.toObject?.(true)?.rotation??token?.rotation??fallback;
  return rotation===undefined?0:travelHeadingOf({rotation},actor.system.speed);
}
// A vehicle already in a crash (one under way, or pending from an earlier
// phase) keeps moving along that crash's heading, so a crash that replaces it
// keeps the recorded heading, and so does each later replacement
// (`ongoingHeading` marks an inherited heading). A crash first recorded this
// phase has not moved the vehicle yet, so its replacement uses its own heading.
function ongoingCrashHeading(crash,state) {
  return crash&&(crash.started||crash.ongoingHeading||!(crash.notBefore>phaseStamp(state)))?crash.travelHeading:undefined;
}
// The heading fields of a replacement crash record. `inherit` is false for a
// contact on the ordinary-travel part of a crash's own movement, whose
// direction is already known from the path.
function replacementHeading(old,state,heading,inherit=true) {
  const ongoing=inherit?ongoingCrashHeading(old,state):undefined;
  return ongoing===undefined?{travelHeading:heading(),ongoingHeading:false}:{travelHeading:ongoing,ongoingHeading:true};
}
const localState = (actor,state) => actor.system.turnState.phase === phaseKey(state) ? clone(actor.system.turnState) : {
  ...clone(actor.system.turnState),phase: phaseKey(state),spent: 0,maneuvered: false,maneuver: 0
};
function prepareSpeedChange(actor,payload,state) {
  if(deluxe(state)&&state.accStage?.revealedTurn===turnKey(state))throw new Error("Turn speeds have already been revealed for this turn.");
  const local=localState(actor,state);
  if(actor.system.rocketFrameBent)throw new Error("A bent frame prevents acceleration and braking.");
  if(local.special)throw new Error("Complete the special maneuver before changing speed.");
  if(local.crash?.kind==="roll")throw new Error("A rolling vehicle is out of the driver's control until it stops.");
  if(local.crash?.kind==="vault")throw new Error("A vaulting vehicle is out of the driver's control.");
  if(local.rolledTo&&!local.rolledTo.drivable)throw new Error(rolledReason(local.rolledTo));
  if(cycleDown(local))throw new Error(FALLEN_REASON);
  if(readAirborne(local.airborne,edition(state)))throw new Error("A vehicle in flight cannot accelerate or decelerate until it lands.");
  if(readFalling(local.falling,edition(state)))throw new Error("A falling vehicle cannot accelerate or decelerate until it lands.");
  // A cycle's only reverse is its rider pushing it at 2.5 mph (Classic p. 14).
  const pushing=vehicleFamily(actor.system.design.body)==="cycle"&&cyclePushTarget(payload.speed,edition(state))<0;
  if(wheelDisabled(actor))throw new Error("Missing wheels prevent acceleration and braking; this vehicle coasts at 30 mph less each turn.");
  const blocked=speedChangeBlocker({...edition(state),phase:state.phase,movementStarted:state.movementStarted});
  if(blocked)throw new Error(blocked);
  let controller=null;
  if(actor.system.autopilot?.engaged) {
    const refusal=autopilotRefusal(actor.system,operationalItems(actor),{jamming:radarDown(actor,state)});
    if(refusal)throw new Error(refusal);
    checkProgramSpeed(actor.system.autopilot,actor.system.speed,payload.speed);
  } else {
    controller=crewActor(actor,controllerId(actor.system)||null,"driver",{driving:true});
    const substitute=substituteSpeedRefusal(actor.system,controller.system,state);
    if(substitute)throw new Error(substitute);
  }
  if(!pushing&&Math.abs(payload.speed)>Math.abs(actor.system.speed)&&(!installedWorking(actor.items.contents,"plant")||motiveSupply(actor.system,actor.items.contents)<=0||actor.system.ignition?.running===false))throw new Error("Acceleration requires a running operational power unit with fuel remaining.");
  if(!pushing&&Math.abs(payload.speed)>Math.abs(actor.system.speed)&&engineAccelerationRefusal(actor.items.contents))throw new Error(engineAccelerationRefusal(actor.items.contents));
  if(!pushing&&Math.abs(payload.speed)>Math.abs(actor.system.speed)&&boatAccelerationRefusal(actor.system))throw new Error(boatAccelerationRefusal(actor.system));
  if(!pushing&&Math.abs(payload.speed)>Math.abs(actor.system.speed)&&!afloat(actor.system)&&hoverAccelerationRefusal(actor.system))throw new Error(hoverAccelerationRefusal(actor.system));
  const heliRefusal=heliSpeedRefusal(actor,controller,payload.speed);
  if(heliRefusal)throw new Error(heliRefusal);
  const climbDeductions=heliRecomputeClimbForSpeed(actor,payload.speed,state,{turnKey,spent:local.spent});
  // A push is limited by the 2.5 mph rule, not by the engine: reverse travel is
  // capped at one fifth of the top speed passed here.
  // A vehicle in the pit stays put until its crew has finished (Dueltrack p. 29; #28).
  if(payload.speed!==0){const waiting=pitRefusal(actor,state);if(waiting)throw new Error(waiting);}
  // Turbo lag, the boost bottle and the combined unit change what the engine allows this turn (#28).
  const limits=pushing?null:speedLimits(actor,state);
  const strain=pushing?{push:false,update:{}}:overworkChange(actor,state,payload.speed,payload.pushPlant,limits.topSpeed);
  // Optional Road Atlas 3 (p. 46) dense wet woods cap powered speed at 20 mph (#311), applied separately
  // from the vehicle's reverse-speed ratio so reverse travel is not capped to 20 / 5 = 4 mph.
  const woodsToken=!pushing?encounterCounter(actor):null,woodsCap=woodsToken?woodsCapAt(woodsToken,{tokenPose}):Infinity;
  if(coupledTrailerActor(actor)&&payload.speed<-TOWING_REVERSE_LIMIT) {
    throw new Error(`A vehicle towing a trailer cannot reverse faster than ${TOWING_REVERSE_LIMIT} mph.`);
  }
  // Heavy-duty brakes move every step of the braking table 5 mph later (Compendium 1990 p. 89).
  const speed=(afloat(actor.system)?waterSpeed:changeSpeed)({...edition(state),phase:state.phase,body:actor.system.design.body,towing:Boolean(coupledTrailerActor(actor)),speed:actor.system.speed,target:payload.speed,acceleration:pushing?CYCLE_PUSH_SPEED:limits.acceleration,topSpeed:pushing?CYCLE_PUSH_SPEED*5:strain.push?payload.speed:limits.topSpeed,changed:local.speedChangedTurn===turnKey(state),stoppedTurn:local.stoppedTurn,previousDirection:local.lastDirection??1,brakeShift:heavyBrakesFitted(actor.items.contents)?HEAVY_BRAKES_SHIFT:0});
  if(!pushing&&Number.isFinite(woodsCap)&&Math.abs(payload.speed)>woodsCap&&Math.abs(payload.speed)>Math.abs(actor.system.speed)) {
    throw new Error(`Dense wet woods cap vehicle speed at ${woodsCap} mph.`);
  }
  // Classic pp. 8, 24: braking over D3 is a maneuver over D3, refused in water.
  if(speed.difficulty>WATER_MANEUVER_CAP&&!isWaterBody(sailingBody(actor.system))) {
    const token=encounterCounter(actor),water=token?vehicleWater(token,{tokenPose}):[];
    if(water.length)throw new Error(waterManeuverRefusal(water.map(region=>region.name),"braking",speed.difficulty));
  }
  return {local,speed,limits,strain,climbDeductions};
}
const movementSpeed=actor=>actor.type==="driver"?footSpeed(actor):Math.abs(actor.system.speed);
const movementLeft=(actor,state)=>actor.type==="driver"?(pedestrianMovedOn(actor,state)?0:footAllowance(actor,state)-pedestrianSpent(actor.system,state)):(towingActorOf(actor)||carriedByActor(actor))?0:vehicleAllowance(actor,state)-localState(actor,state).spent;
// Car Wars dice are d6s. The one exception is the plain percentile roll for
// a rule stated as a percentage chance (the portable-shop part search, p. 59).
function validateRollFormula(formula) {
  if (formula !== "1d100" && !/^(?:\d{1,3}d6(?:[+-]\d{1,3})?|\d{1,4})$/.test(formula)) throw new Error("Use a whole number or an Nd6 formula with an optional integer modifier.");
}
// Mechanic rolls (2d6) made so far; a garage job's report names the tools only once its roll is made (execute).
let mechanicRolls=0;
async function roll(formula) {
  validateRollFormula(formula);
  if(formula==="2d6")mechanicRolls++;
  const result = await new Roll(formula).evaluate();
  return { total: Math.max(0,result.total), dice: result.dice.flatMap(term => term.results.filter(result => result.active).map(result => result.result)) };
}
// A pick among n (1dn), as randomIndex rolls it, in roll's shape.
async function pickRoll(formula) {
  if(!/^1d\d+$/.test(formula))return roll(formula);
  finite(Number(formula.slice(2)),"Location count",{min:2,max:100,integer:true});
  const result=await new Roll(formula).evaluate();
  return {total:result.total,dice:result.dice.flatMap(term=>term.results.filter(result=>result.active).map(result=>result.result))};
}
async function randomIndex(length) {
  if (length <= 1) return 0;
  const result = await new Roll(`1d${finite(length,"Location count",{min:2,max:100,integer:true})}`).evaluate();
  return result.total-1;
}
const facing = (source, target, dimensions) => arcFacing(source, target, dimensions);

// Live timed grenades on the ground within a character's reach, for the sheet (grenadePickupRefusal).
export function liveGrenadeChoices(token,state=encounter()) {
  try{const pose=tokenPose(token).pose,level=levelOf(token)??null;return (state.grenades??[]).filter(grenade=>!grenadePickupRefusal(grenade,{scene:token.parent.id,level,elevation:counterElevation(token),center:pose}));}catch{return [];}
}
// Looking for cover, for the sheet (#15); null while the optional rule is off.
export const openCoverHere=token=>openCoverContext(token,{tokenPose,posture:pedestrianPosture});
// The water and ditches under a pedestrian's square, with its pose, for the sheet (#278); null when they can't be
// read, so the sheet says nothing rather than guess.
export function pedestrianTerrainHere(token) {
  try{const shape=tokenPose(token),{regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);return {...pedestrianTerrainAt(regions,shape.pose),pose:shape.pose};}catch{return null;}
}
// Movable obstacles within reach of a character's counter, for the sheet.
export function obstacleChoices(token,{gm=false}={}) {
  // Regions a pick-up would refuse (unfinished transfers, data loss, no
  // valid put-down here) are not offered.
  try{return pickUpChoices(token,tokenPose,{gm}).map(region=>({id:region.id,name:region.name}));}catch{return [];}
}
// Writes that must not interleave (paid armor, its funds) go to the active GM as a user query
// (CONFIG.queries) instead of a chat command. The GM resolves them, and every chat command, one at
// a time on one queue; a GM requester runs the same handler locally through the same queue.
export const GM_QUERY=`${ID}.command`;
const GM_QUERY_ACTIONS=new Set([...WORKSHOP_ACTIONS,"scanRadar","lockSpeed","togglePhaseStop","purchaseArmor","installArmor","changeArmorType","purchasePlant","purchaseEnginePart","clearDrowned","carrySpare","sellInventory","changeTireType","changeEngineMod","refitGear","purchaseSidecar","purchaseSuspension","installCataloguePreset","reconcileInstall","createOwnedDriverAsset","deployOwnedToken","repairRoster","practice","restorePractice","crew","removeCrew","swapSeats"]);
export const usesGmQuery=action=>GM_QUERY_ACTIONS.has(action);
let gmQueue=null;
export const serialGM=task=>(gmQueue??=new foundry.utils.Semaphore(1)).add(task);
// The query handler: the requester is the authenticated user Foundry names, authorized by the
// same rules as a chat command. A reason kept from public reports goes to this GM's notice.
export async function resolveGmQuery(data,{user}={}) {
  const {action,actorUuid,payload}=data??{};
  if(!usesGmQuery(action))throw new Error("This action is not resolved by GM query.");
  const requester=game.users.get(user?.id);
  if(!requester)throw new Error("The authenticated requesting user is unavailable.");
  return serialGM(async()=>{
    try{return await execute({version:COMMAND_VERSION,action,actorUuid,payload:payload??{}},requester);}
    catch(error){
      if(typeof error?.publicMessage==="string"&&error.publicMessage!==error.message){gmNotice(error.message);throw new Error(error.publicMessage);}
      throw error;
    }
  });
}
// A query that times out, or whose answer is lost, may still be resolved by the GM afterwards: Foundry stops waiting,
// not the GM's handler. Such a failure says so instead of reading as "nothing happened".
const unanswered=error=>/operation has timed out|has disconnected/i.test(String(error?.message??""));
async function askGM(gm,name,data,uncertain) {
  try{return await gm.query(name,data,{timeout:120000});}
  catch(error){if(unanswered(error))throw Object.assign(new Error(uncertain,{cause:error}),{unanswered:true});throw error;}
}
export async function requestGmQuery(action,actorUuid,payload={}) {
  const gm=game.users.activeGM;
  if(!gm)throw new Error("A connected GM is required for this work: the GM's client checks the rules, makes the rolls and moves the money. Nothing was changed.");
  const data=JSON.parse(JSON.stringify({action,actorUuid,payload}));
  return gm.id===game.user.id?resolveGmQuery(data,{user:game.user}):askGM(gm,GM_QUERY,data,"The GM's client didn't answer in time, so this work may still be done. Check the vehicle's record and the chat log before asking again.");
}
// A terrain tag written from the GM terrain form or the API (#197). Every terrain Region write the system makes runs
// on the active GM's client, on the one queue: collisions and grenade blasts already resolve there as commands, and
// these join them, so a second GM's form edit waits its turn instead of using its own client's queue.
// configureTerrainRegion still takes its fresh read, makes one update and reads it back. The tag is plain data (or null
// to clear it); a revision function can't cross clients and stays with configureTerrainRegion on the GM. Edits made
// outside these services (Foundry's own Region sheet, a macro updating the Region) are not queued: Foundry has no
// conditional update, and the read-back and the form's overlap check report what they can.
export const TERRAIN_QUERY=`${ID}.terrain`;
const TERRAIN_TAG_REQUIRED="Send the terrain tag, or null to remove it.";
const TERRAIN_UNANSWERED="The active GM's client didn't answer in time, so the terrain save may still apply. Check the Region before trying again.";
// The only update option a terrain request may carry: the marker by which the GM terrain form recognises its own save
// in the updateRegion hook (Foundry keeps a custom operation key when it broadcasts the update). Anything else is refused.
function terrainOperation(operation) {
  if(operation===null||operation===undefined)return null;
  const marker=operation?.[ID]?.terrainWrite;
  const plain=value=>value&&typeof value==="object"&&!Array.isArray(value);
  if(!plain(operation)||Object.keys(operation).length!==1||!plain(operation[ID])||Object.keys(operation[ID]).length!==1||typeof marker!=="string"||!marker)
    throw new Error("A terrain save carries only the terrain form's own save marker as an update option.");
  return {[ID]:{terrainWrite:marker}};
}
// A snapshot is the text terrainTagRecord returns, or none. Anything else is refused, never read as "no check".
function terrainSnapshot(snapshot) {
  if(snapshot===null||snapshot===undefined)return null;
  if(typeof snapshot!=="string")throw new Error("A terrain snapshot is the text terrainTagRecord returns.");
  return snapshot;
}
export async function resolveTerrainQuery(data,{user}={}) {
  const requester=game.users.get(user?.id);
  if(!requester)throw new Error("The authenticated requesting user is unavailable.");
  if(!requester.isGM)throw new Error(TERRAIN_GM_ONLY);
  // Like a chat command, it is resolved only by the active GM, on that GM's queue.
  if(!primaryGM())throw new Error("Only the active GM saves terrain for other GMs; try again.");
  if(data?.terrain===undefined)throw new Error(TERRAIN_TAG_REQUIRED);
  const region=typeof data?.regionUuid==="string"?foundry.utils.fromUuidSync(data.regionUuid):null;
  if(region?.documentName!=="Region")throw new Error(TERRAIN_NOT_REGION);
  const operation=terrainOperation(data.operation);
  const snapshot=terrainSnapshot(data.snapshot);
  const saved=await serialGM(()=>configureTerrainRegion(region,data.terrain,requester,{snapshot,operation}));
  return saved?.uuid??region.uuid;
}
// Nothing already running inside serialGM may call this: on the active GM it queues behind the caller and would wait
// on itself. The system's own terrain writers (collisions, grenade blasts) call configureTerrainRegion directly.
export async function requestTerrainWrite(region,terrain,{snapshot=null,operation=null}={}) {
  if(!game.user?.isGM)throw new Error(TERRAIN_GM_ONLY);
  if(!region||region.documentName!=="Region")throw new Error(TERRAIN_NOT_REGION);
  if(typeof terrain==="function")throw new Error("A terrain revision runs only on the GM's own queue; send the tag itself.");
  if(terrain===undefined)throw new Error(TERRAIN_TAG_REQUIRED);
  snapshot=terrainSnapshot(snapshot);
  operation=terrainOperation(operation);
  const gm=game.users.activeGM;
  if(!gm)throw new Error("A connected GM is required to save terrain. Nothing was changed.");
  if(gm.id===game.user.id)return serialGM(()=>configureTerrainRegion(region,terrain,game.user,{snapshot,operation}));
  const data=JSON.parse(JSON.stringify({regionUuid:region.uuid,terrain,snapshot,operation}));
  const uuid=await askGM(gm,TERRAIN_QUERY,data,TERRAIN_UNANSWERED);
  return (uuid&&foundry.utils.fromUuidSync(uuid))||region;
}
// game.ballisticAsphalt.configureTerrainRegion(region, data, options?): the macro and console helper. Before #197 it
// also took the user and {snapshot, confirm, operation, also}. Across a query it forwards what still applies: a
// snapshot for the stale-view check and the form's save marker. The read-back always runs (confirm: true is accepted),
// and extra changes in the same update stay with the system's own services. A user, when still passed, must be the
// one calling. Anything else is refused rather than dropped.
export async function configureTerrainFromApi(region,data,...rest) {
  if(rest.length>2)throw new Error("configureTerrainRegion takes the Region, the terrain tag and an options object.");
  // The former (region, data, user, options) form: the user must be the one calling.
  if(rest.length===2||rest[0]?.documentName==="User") {
    const user=rest.shift();
    if(user!==null&&user!==undefined&&user?.id!==game.user?.id)throw new Error("configureTerrainRegion saves as the user running it; it can't save for another user.");
  }
  const options=rest[0]??{};
  if(typeof options!=="object"||Array.isArray(options))throw new Error("configureTerrainRegion's options must be an object.");
  const unsupported=Object.keys(options).filter(key=>!["snapshot","operation","confirm"].includes(key)||key==="confirm"&&options.confirm!==true&&options.confirm!==undefined);
  if(unsupported.length)throw new Error(`configureTerrainRegion no longer takes ${unsupported.join(", ")}: the save is written on the active GM's queue and always read back; pass only snapshot and the form's operation marker.`);
  return requestTerrainWrite(region,data,{snapshot:options.snapshot??null,operation:options.operation??null});
}
function gmQueryOutcome(result) {
  if(result&&typeof result==="object"&&!Array.isArray(result)) {
    const text=typeof result.text==="string"&&result.text.trim()?result.text:"";
    if(Object.hasOwn(result,"status")&&result.status!==undefined) {
      if(result.status==="failed"||result.status==="blocked") {
        const report=text||"The request stopped. Review the record with the GM before retrying.";
        return {status:result.status,refusal:true,report};
      }
      if(result.status==="partial") {
        const report=text||"Partial changes were saved. Review the record with the GM before retrying.";
        return {status:"partial",refusal:false,report};
      }
      if(result.status==="complete") {
        if(text)return {status:"complete",refusal:false,report:text};
        if(Object.hasOwn(result,"summary"))return {status:"complete",refusal:false,report:result};
        return {status:"complete",refusal:false,report:""};
      }
      return {status:"failed",refusal:true,report:"Unsupported query outcome. Check current records with the GM before retrying."};
    }
    if(text)return {status:"complete",refusal:false,report:text};
    if(Object.hasOwn(result,"summary"))return {status:"complete",refusal:false,report:result};
    if(typeof result.text==="string")return {status:"complete",refusal:false,report:""};
  }
  return {status:"complete",refusal:false,report:result};
}
// One GM query with its answer and its report card: {status, result, message, messageError}. `result` is the GM's own
// answer, so a caller reads what comes next (result.resultingActorVersion) from it, never from the card. status tells a
// refusal ("failed", "blocked": the GM's client answered, or nothing was sent) from "unconfirmed": no answer came, and the
// work may still have been done. A refusal is an answer here, not an exception. A change the GM's client already
// reported (result.messageId) gets no second card. `quiet` leaves the notice of a refusal to a caller that shows its own.
export async function requestGmQueryResult(action,actorUuid,payload={},{quiet=false}={}) {
  let result,failure;
  // The phase the request was sent in, for an attack card's footer.
  const timing=cardTiming(encounter());
  try{result=await requestGmQuery(action,actorUuid,payload);}catch(error){failure=error;}
  const outcome=failure?null:gmQueryOutcome(result);
  const refusalMessage=failure?refusalText(failure):outcome?.refusal?outcome.report:null;
  const text=failure?(failure?.message??String(failure)):String(outcome.report);
  const status=failure?failure.unanswered===true?"unconfirmed":"failed":outcome.status;
  if(failure)result={status,text:refusalMessage};
  if(refusalMessage===null&&result?.silent===true)return {status,result,message:{silent:true,status},messageError:undefined};
  if(refusalMessage!==null&&game.user?.isGM&&actorUuid&&["lockSpeed","togglePhaseStop"].includes(action)) {
    const target=foundry.utils?.fromUuidSync?.(actorUuid);
    if(isHiddenParticipant(target,encounter())) {
      if(!quiet)ui.notifications.error(text);
      return {status,result,message:{silent:true,status},messageError:undefined};
    }
  }
  if(refusalMessage===null&&result?.messageId)return {status,result,message:game.messages?.get?.(result.messageId)??null};
  const reportPayload=action==="lockSpeed"
    ?{phase:payload?.phase??"",tokenUuid:payload?.tokenUuid??""}
    :payload;
  let message=null,messageError;
  try{message=await ChatMessage.create({
    ...(action==="scanRadar"?{whisper:[game.user.id]}:{}),
    content:refusalMessage!==null?refusalCard(refusalMessage,{escape}):resultCard(outcome.report,{action,timing,escape}),
    flags:{[ID]:{command:{version:COMMAND_VERSION,action,actorUuid,payload:reportPayload},status:failure?"failed":outcome.status}}
  });}catch(error){messageError=error;console.error("Ballistic Asphalt query report",error);}
  if(refusalMessage!==null&&!quiet)ui.notifications.error(text);
  return {status,result,message,messageError};
}
// The requester's own report card, already resolved, so the GM's command hook leaves it alone.
export async function requestGmQueryReport(action,actorUuid,payload={}) {
  const {message,messageError}=await requestGmQueryResult(action,actorUuid,payload);
  if(messageError)throw messageError;
  return message;
}
// The public record of a change to a Driver or vehicle made between encounters, posted once by the GM's client that made
// it. The change is already saved, so a card that can't be posted is only logged; the requester then posts a report.
async function postWorkshopCard(entry) {
  try{return (await ChatMessage.create({content:workshopChangesCard(entry,{escape}),flags:{[ID]:{workshop:{action:entry.action},status:entry.status??"complete"}}}))?.id??"";}
  catch(error){console.error("Ballistic Asphalt Workshop card",error);return "";}
}

export async function requestAction(action, actorUuid, payload = {}) {
  if (!game.users.activeGM) throw new Error("An active GM is required to resolve shared gameplay actions.");
  if (action === "lockSpeed" || action === "togglePhaseStop") {
    if (game.users.activeGM.id === game.user?.id || typeof game.users.activeGM.query === "function") {
      return requestGmQueryReport(action, actorUuid, payload);
    }
    if (action === "lockSpeed") throw new Error("Secret speed lock requires the private GM query transport, which is unavailable.");
  }
  return ChatMessage.create({
    content: pendingCard(actionDisplayLabel(action),{escape}),
    flags: {[ID]: {command: {version:COMMAND_VERSION,action,actorUuid,payload},status: "pending"}}
  });
}

// Every write a collision makes carries its operation id. Any other create,
// update or delete of a document it watches (from any user or window) is
// counted, so an edit that lands inside one of the collision's own writes is
// told apart from that write. A watch ends with its collision.
const editWatches=new Set(),ENCOUNTER_WATCH="Setting.encounter";
function noteOutsideEdit(document,options) {
  for(const watch of editWatches)if(options?.[ID]?.collision!==watch.id)for(const target of [document,document?.parent])if(target?.uuid&&watch.counts.has(target.uuid)){
    watch.counts.set(target.uuid,watch.counts.get(target.uuid)+1);
    // An outside edit to the obstacle may be written over by the collision's
    // own Region save; its terrain is kept so the GM can restore it.
    if(target===document&&target.uuid===watch.region){try{watch.regionSeen=JSON.parse(JSON.stringify(target.toObject?.(true)?.flags?.[ID]?.terrain??null));}catch{watch.regionSeen=undefined;}}
  }
}
// A view of a document whose writes carry the operation id. Methods run on the
// document itself, except unsetFlag, which must reach update through the view.
function taggedDocument(document,id,overrides={}) {
  const tag=options=>({...options,[ID]:{...options?.[ID],collision:id}});
  const writes={
    update:(data,options)=>document.update(data,tag(options)),
    updateEmbeddedDocuments:(type,rows,options)=>document.updateEmbeddedDocuments(type,rows,tag(options)),
    ...overrides
  };
  const view=new Proxy(document,{get(target,key){
    if(Object.hasOwn(writes,key))return writes[key];
    if(key==="unsetFlag")return (...args)=>target.unsetFlag.apply(view,args);
    const value=Reflect.get(target,key,target);
    return typeof value==="function"&&key!=="constructor"?value.bind(target):value;
  }});
  return view;
}
export function registerGameplay() {
  watchCounterEdits();
  Hooks.on("canvasReady",()=>rememberVehicles(canvas.scene,tokenPose));
  Hooks.on("createToken",token=>rememberVehicles(token.parent,tokenPose));
  Hooks.on("updateToken",token=>{
    if(token.actor?.type==="vehicle"&&primaryGM())void followRoofs({tokenPose,updatePose,encounter});
  });
  let storage;try{storage=globalThis.localStorage;}catch{/* Retain single-client support when browser storage is disabled. */}
  if(CONFIG.queries){CONFIG.queries[GM_QUERY]=resolveGmQuery;CONFIG.queries[TERRAIN_QUERY]=resolveTerrainQuery;CONFIG.queries[BOUNDARY_COLLISION_QUERY]=resolveBoundaryCollisionQuery;CONFIG.queries[OCCUPANCY_RECONCILIATION_QUERY]=resolveOccupancyReconciliationQuery;}
  const commandGate=(messageId,task)=>createCommandGate({locks:globalThis.navigator?.locks,storage,world:game.world?.id??"world",user:game.user.id})(messageId,task);
  // When a GM's page loads, it closes the requests that GM user left half-resolved (#35); they are never resumed. The scan takes its turn on the
  // queue and holds the command lock, so no command of this browser runs during it.
  Hooks.on("ready",()=>{
    if(!game.user?.isGM)return;
    rememberVehicles(game.scenes?.get?.(encounter().scene),tokenPose);
    const browser={locks:globalThis.navigator?.locks,storage,world:game.world?.id??"world",user:game.user.id};
    serialGM(()=>withCommandLock(browser,async()=>{
      const report=await closeInterruptedCommands(game.messages?.contents??[],{me:game.user.id,finished:finishedCommands(browser),escape});
      // Another tab of this browser loading at the same moment scans next, perhaps before it receives these updates: it skips the cards closed here.
      recordFinished(browser,report.stopped);
      const notice=interruptedNotice(report);
      if(notice)ui.notifications.warn(notice,{permanent:true});
    })).catch(error=>{ui.notifications.error(error.message);console.error("Ballistic Asphalt interrupted requests",error);});
  });
  // Open sheets re-render when the encounter or its phase-end record changes
  // (the GM's recovery controls follow the record). Hook-managed Workbench
  // surfaces subscribe to the emitted hooks directly and skip redundant dual
  // `{ force: true }` re-renders.
  const hookManagedApp=app=>Boolean(app?._lifecycleHooks&&!app._lifecycleHooks.disposed);
  const renderLegacyApps=apps=>{
    for(const app of new Set(apps))if(app?.rendered&&!hookManagedApp(app))app.render({force:true});
  };
  const emitRefresh=(kind="encounter")=>{
    clearPreview();
    if(kind==="settings")Hooks.callAll?.("ballisticAsphaltSettingsChanged");
    else Hooks.callAll?.("ballisticAsphaltEncounterChanged",encounter());
    const actors=new Set([...game.actors,...(canvas.scene?.tokens.contents??[]).map(token=>token.actor).filter(Boolean)]);
    const records=[...actors,...(game.items??[]),...[...actors].flatMap(actor=>actor.items.contents)];
    renderLegacyApps(records.flatMap(record=>Object.values(record.apps??{})));
  };
  const refreshSheets=()=>emitRefresh("encounter");
  const refreshSettings=()=>emitRefresh("settings");
  game.settings.register(ID,"encounter",{scope: "world",config: false,type: Object,default: {active: false,id: "",turn: 1,phase: 1,participants: [],pending: []},onChange: refreshSheets});
  // Registered in Slice 0C; exposed in Configure Settings (config: true) once Slice 3 wires Workshop editing commands (#841).
  game.settings.register(ID,WORKSHOP_POLICY_SETTING,{name:"Workshop editing policy",hint:"Choose whether players can repair and refit owned vehicles between encounters, or whether built vehicles require GM unlock.",scope:"world",config:false,type:String,choices:WORKSHOP_POLICY_CHOICES,default:WORKSHOP_POLICY_DEFAULT,onChange:refreshSettings});
  // Open sheets list only the publications the world allows (#27).
  // The Catalog jump rules' switch is listed only while its book is allowed, so it is registered again on a change.
  registerRulesetSettings({encounter,onChange:refreshSettings});
  registerPlayerCreation(refreshSettings);
  registerPublicationSettings(()=>{try{registerCatalogJumps(refreshSettings);}catch(error){console.warn("ballistic-asphalt | the jump rules setting was not registered again",error);}try{registerLowTechCampaign(refreshSettings);}catch(error){console.warn("ballistic-asphalt | the low-tech campaign setting was not registered again",error);}try{registerWeightEncumbrance(refreshSettings);}catch(error){console.warn("ballistic-asphalt | the weight encumbrance setting was not registered again",error);}try{registerCriticalHits(refreshSettings);}catch(error){console.warn("ballistic-asphalt | the critical hits setting was not registered again",error);}refreshSettings();});
  registerRamConcussion();registerOpenGroundCover(refreshSettings);
  registerCatalogJumps(refreshSettings);registerLowTechCampaign(refreshSettings);registerWeightEncumbrance(refreshSettings);registerCriticalHits(refreshSettings);
  // Copies of carried obstacle Regions: GM-writable, player-readable.
  // Open character sheets show obstacle choices, carried state and the GM's
  // corrections. Every trigger goes through refreshObstacleSheets, which
  // rerenders only the sheets of the characters it can change, so an
  // unrelated counter's movement keeps another sheet's selection and drafts.
  const refreshObstacleSheets=people=>{
    const drivers=[...new Set(people)].filter(person=>person?.type==="driver");
    Hooks.callAll?.("ballisticAsphaltObstaclesChanged",drivers);
    renderLegacyApps(drivers.flatMap(person=>Object.values(person.apps??{})));
  };
  // Every world character and every token's character on every scene, so an
  // unlinked counter's open sheet on a scene nobody views is included.
  const everyone=()=>[...game.actors,...(game.scenes?.contents??[canvas.scene]).flatMap(scene=>scene?.tokens?.contents??[]).map(token=>token.actor)];
  const actorOf=uuid=>uuid?globalThis.foundry?.utils?.fromUuidSync?.(uuid)??null:null;
  // Records' carriers (or operation owners), characters whose record names
  // one, and, on the GM's client, everyone when an orphan's record changed
  // (orphanedEntry, a cleared carrier included): any character may be offered
  // a correction for it.
  // A record's source and destination scenes too: a reservation or placement
  // changing there changes what characters on those scenes may pick up.
  const sceneOf=id=>globalThis.game?.scenes?.get?.(id)??(canvas.scene?.id===id?canvas.scene:null);
  const onScenes=records=>records.flatMap(record=>[record.from?.scene,record.placing?.scene]).filter(Boolean).flatMap(id=>sceneOf(id)?.tokens?.contents??[]).map(token=>token.actor);
  // No records, no characters: nothing is scanned.
  const affected=records=>!records.length?[]:[...(game.user?.isGM&&records.some(orphanedEntry)?everyone():[]),...records.map(record=>actorOf(record.carrier??record.owner)),...everyone().filter(actor=>records.some(record=>record.id&&actor?.system?.carriedObstacle?.id===record.id)),...onScenes(records)];
  let lastStore=null;
  const storeChanged=value=>{
    const before=lastStore,after=structuredClone(value??{});lastStore=after;
    if(!before)return refreshObstacleSheets(everyone());
    const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(key=>JSON.stringify(before[key]??null)!==JSON.stringify(after[key]??null));
    refreshObstacleSheets(affected(keys.flatMap(key=>[before[key],after[key]]).filter(Boolean)));
  };
  // A Region changes what is in reach on its scene, and the state of a stored
  // copy picked up from it or placed from it.
  // Other terrain changes nothing the controls show: a Region that isn't an
  // obstacle, whose edit doesn't touch this system's flags, and that no stored
  // copy was picked up from or placed as, refreshes no sheet.
  const regionChanged=(region,changes)=>{
    const flags=region?.toObject?.(true)?.flags?.[ID],marker=flags?.placedFrom,store=Object.values(game.settings.get(ID,CARRIED_OBSTACLES)??{});
    const records=store.filter(entry=>entry?.id&&(entry.from?.region===region?.id&&entry.from.scene===region.parent?.id||entry.id===marker||entry.placing?.id===region?.id&&entry.placing.scene===region.parent?.id));
    // A flag edit includes removing the whole namespace ("-=" key).
    const flagged=Object.keys(changes?.flags??{}).some(key=>key===ID||key===`-=${ID}`);
    // Such an edit may remove or replace the marker: the copy it named, still
    // stored, is then no longer known, so every stored copy is refreshed.
    const ours=changes?.flags?.[ID],unmarked=flagged&&(ours===undefined||ours===null||typeof ours!=="object"||"placedFrom" in ours||"-=placedFrom" in ours);
    if(unmarked)for(const entry of store)if(entry?.id&&!records.includes(entry))records.push(entry);
    // A character whose record still names a consumed copy finds its recovery
    // through this placed Region, on whichever scene it is. A flag edit may
    // have removed or replaced an earlier marker, which is no longer known:
    // then every character naming a copy no longer stored is refreshed too.
    // The scan of every character runs only when a marker or flag edit asks for it.
    const mirrored=marker||flagged?everyone().filter(actor=>{const id=actor?.system?.carriedObstacle?.id;return Boolean(id)&&(id===marker||flagged&&!store.some(entry=>entry?.id===id));}):[];
    if(flags?.terrain?.kind!=="obstacle"&&!flagged&&!records.length&&!mirrored.length)return;
    refreshObstacleSheets([...(region?.parent?.tokens?.contents??[]).map(token=>token.actor),...affected(records),...mirrored]);
  };
  registerPersonalOperations();
  game.settings.register(ID,CARRIED_OBSTACLES,{scope:"world",config:false,type:Object,default:{},onChange:storeChanged});
  // A character's counter moving or being selected changes what is in reach.
  // Giving a counter another actor, or linking or unlinking it, may move it
  // away from a character whose sheet then can't be found from the token:
  // every sheet is refreshed.
  // A recreated carrier (an undone deletion) ends the GM's orphan corrections
  // on other sheets too.
  const carrierBack=uuid=>Boolean(game.user?.isGM&&uuid&&Object.values(game.settings.get(ID,CARRIED_OBSTACLES)??{}).some(record=>record?.carrier===uuid||record?.owner===uuid));
  for(const action of ["create","update","delete"])Hooks.on(`${action}Token`,(token,changes)=>refreshObstacleSheets("update"===action&&changes&&("actorId" in changes||"actorLink" in changes)||"create"===action&&carrierBack(token?.actor?.uuid)?everyone():[token?.actor]));
  Hooks.on("createActor",actor=>{if(carrierBack(actor?.uuid))refreshObstacleSheets(everyone());});
  Hooks.on("controlToken",token=>refreshObstacleSheets([(token?.document??token)?.actor]));
  // Deleting a carrier (its actor, an unlinked counter's token or its scene) orphans its
  // stored copy without touching the store or a Region: on the GM's client,
  // refresh every sheet that may now offer a correction for it.
  // A deleted scene also takes the Regions stored copies came from or were
  // being placed as: on every client, refresh the characters those records
  // (and pending operations on that scene) concern, even when they remain.
  // One refresh covers both.
  // Only carriers the deleted document took count: an orphan left from earlier
  // doesn't refresh every sheet on each unrelated deletion.
  const carrierLeft=(took,scene=null)=>{
    const records=Object.values(game.settings.get(ID,CARRIED_OBSTACLES)??{}).filter(Boolean);
    const gone=game.user?.isGM?records.filter(entry=>entry.carrier&&took(entry.carrier)&&!actorOf(entry.carrier)):[];
    const onScene=scene?records.filter(record=>record.from?.scene===scene.id||record.placing?.scene===scene.id||record.scene===scene.id):[];
    // Characters whose record names a copy placed on the deleted scene lose the
    // recovery its placed Region offered, even when no stored copy is left.
    const markers=new Set((scene?.regions?.contents??scene?.regions??[]).map(region=>region?.toObject?.(true)?.flags?.[ID]?.placedFrom).filter(Boolean));
    const placedHere=markers.size?everyone().filter(actor=>markers.has(actor?.system?.carriedObstacle?.id)):[];
    refreshObstacleSheets([...affected([...new Set([...gone,...onScene])]),...placedHere]);
  };
  Hooks.on("deleteActor",actor=>carrierLeft(uuid=>uuid===actor?.uuid));
  Hooks.on("deleteToken",token=>carrierLeft(uuid=>uuid===token?.actor?.uuid||Boolean(token?.uuid)&&uuid.startsWith(`${token.uuid}.`)));
  Hooks.on("deleteScene",scene=>carrierLeft(uuid=>Boolean(scene?.id)&&uuid.startsWith(`Scene.${scene.id}.`),scene?.id?scene:null));
  // A scene switch changes the counters and scene every sheet works from:
  // the departing scene's unlinked counters' sheets are refreshed too. On
  // the primary GM's client it also moves the encounter's scene (below).
  let departing=[];
  Hooks.on("canvasTearDown",()=>{departing=(canvas.scene?.tokens.contents??[]).map(token=>token.actor);});
  Hooks.on("canvasReady",()=>{try{lastStore=structuredClone(game.settings.get(ID,CARRIED_OBSTACLES)??{});}catch{lastStore=null;}shownScene=encounterSceneId(encounter());refreshObstacleSheets([...everyone(),...departing]);departing=[];});
  // For an encounter saved without a recorded scene (#158), its scene
  // (encounterSceneId) moves when the primary GM views another scene, which Foundry reports by rerendering the scene navigation,
  // or when another GM becomes primary: the characters on both scenes, and
  // every sheet's own character, are refreshed.
  let shownScene=null;
  const encounterMoved=()=>{
    const before=shownScene,now=encounterSceneId(encounter());if(now===before)return;shownScene=now;
    refreshObstacleSheets([...everyone(),...[before,now].flatMap(id=>id?sceneOf(id)?.tokens?.contents??[]:[]).map(token=>token.actor)]);
  };
  for(const event of ["renderSceneNavigation","userConnected","updateUser"])Hooks.on(event,encounterMoved);
  // The last phase end's debris records and reports, so a retried advance
  // does not count later damage against the phase that ended.
  game.settings.register(ID,PHASE_DEBRIS,{scope:"world",config:false,type:Object,default:{},onChange:refreshSheets});
  for(const type of ["Actor","Item","Token","Scene","Wall","Drawing"])Hooks.on(`update${type}`,(document,changes,options)=>{noteOutsideEdit(document,options);clearPreview();if(type==="Token"){
    drowningCounterMoved(document,changes);
    if(COUNTER_PLACE.some(key=>Object.hasOwn(changes??{},key))){
      const failed=error=>{if(primaryGM())ui.notifications.error("Vehicle contact order could not be recorded: "+error.message);};
      try{observePlacement(document,{shape:tokenPose,activeGM:primaryGM,queue:serialGM,aloft:inAir})?.catch(failed);}catch(error){failed(error);}
    }
  }});
  for(const type of ["Actor","Item","Token","Wall","Drawing"])for(const action of ["create","delete"])Hooks.on(`${action}${type}`,(document,options)=>{noteOutsideEdit(document,options);clearPreview();});
  // A deleted Driver's team and vehicles are released on the GM's queue, during an encounter too (spec §4.2, #965).
  Hooks.on("deleteActor",actor=>{
    if(actor?.type!=="driver"||actor.isToken||!primaryGM())return;
    serialGM(()=>recoverDeletedDriver(actor.id)).then(left=>{if(left.length)gmNotice(`${actor.name} was deleted, but these records still name them: ${left.join(", ")}. Use Repair Roster on their Driver or vehicle.`);})
      .catch(error=>console.error("Ballistic Asphalt deleted Driver recovery",error));
  });
  // The encounter setting is watched too; its own saves carry the same id.
  for(const change of ["create","update"])Hooks.on(`${change}Setting`,(setting,...rest)=>{if(setting?.key===`${ID}.encounter`)noteOutsideEdit({uuid:ENCOUNTER_WATCH},change==="update"?rest[1]:rest[0]);});
  // A Region's behaviors decide whether an obstacle can be carried: their
  // changes refresh through the same filter, so only an obstacle Region, or
  // one a stored copy was picked up from or placed as, refreshes sheets.
  for(const change of ["create","update","delete"])Hooks.on(`${change}RegionBehavior`,behavior=>{if(behavior?.parent)regionChanged(behavior.parent);});
  for(const change of ["create","update","delete"])Hooks.on(`${change}Region`,(document,...rest)=>{noteOutsideEdit(document,change==="update"?rest[1]:rest[0]);regionChanged(document,change==="update"?rest[0]:undefined);});
  for(const event of ["canvasReady","canvasTearDown","controlToken","updateUser"])Hooks.on(event,()=>clearPreview());
  // Drowned power units dry out when the world clock reaches their time (Classic p. 24).
  Hooks.on("updateWorldTime",worldTime=>{
    if(!primaryGM())return;
    serialGM(async()=>{const lines=await dryOutPlants(game.time?.worldTime??worldTime);if(lines.length)await ChatMessage.create({content:resultCard(lines,{variant:"service",escape})});})
      .catch(error=>{ui.notifications.error(error.message);console.error("Ballistic Asphalt drying out",error);});
  });
  Hooks.on("createChatMessage", (message,options,userId) => {
    if (!primaryGM() || message.getFlag(ID,"status") !== "pending" || !message.getFlag(ID,"command")) return;
    serialGM(()=>commandGate(message.id,async () => {
      if (message.getFlag(ID,"status") !== "pending") return;
      // The card names its resolver, so that user's next page load can close it if this page dies partway. A refused mark (no document returned, and
      // the card not running) starts nothing: an interruption would otherwise leave no trace.
      if(await message.update({[`flags.${ID}.status`]:"running",[`flags.${ID}.resolver`]:game.user.id})===undefined&&message.getFlag(ID,"status")!=="running")throw new Error("This request's card could not be marked as running (a hook or the server refused the update); the request was not started.");
      try {
        const requester=game.users.get(userId);
        if(!requester)throw new Error("The authenticated requesting user is unavailable.");
        if(message.getFlag(ID,"command").action==="scanRadar")throw new Error("Request a private sweep from the vehicle sheet.");
        if(message.getFlag(ID,"command").action==="lockSpeed")throw new Error("Submit secret speed locks through the private GM query.");
        // Funds transaction ids derive from this message (issue #141).
        const command=message.getFlag(ID,"command"),timing=cardTiming(encounter());
        const result = await withFundsScope(message.id,()=>execute(command,requester));
        await message.update({content: resultCard(result,{action:command.action,timing,escape}),[`flags.${ID}.status`]: "complete"});
      } catch (error) {
        // A stopped queued hit's detail stays with the GM (this client's notice).
        await message.update({content: refusalCard(refusalText(error),{escape}),[`flags.${ID}.status`]: "failed"});
        ui.notifications.error(error.message);
      }
    })).catch(error => {ui.notifications.error(error.message);console.error("Ballistic Asphalt command processing",error);});
  });
}

// Every counter that represents this actor itself, on any scene; the active
// tokens cover only the viewed one, and may include unlinked copies, which
// are other (synthetic) actors and can't act for this one.
function actorCounters(actor) {
  const all=[...(game.scenes?.contents??[]).flatMap(scene=>scene.tokens?.contents??[]),...actor.getActiveTokens(false,true)];
  return [...new Map(all.filter(token=>token?.actor?.uuid===actor.uuid).map(token=>[token.uuid,token])).values()];
}
// A request that names no counter acts through the actor's only one, which
// is then resolved as if it had been named; several are refused.
// While an encounter with a recorded scene runs, only counters on that scene are candidates when there are any (#158);
// with none there, the refusal is the scene's, not a choice among counters that would be refused anyway.
function singleCounter(actor) {
  const bound=recordedEncounterScene(encounter()),all=actorCounters(actor);
  if(bound&&all.length&&!all.some(token=>token.parent?.id===bound))return all[0].uuid;
  const counters=encounterCandidates(all.map(token=>({scene:token.parent?.id,token})),bound).map(entry=>entry.token),blocked=counterChoiceBlocker(counters.map(token=>({scene:token.parent?.id})));
  if(blocked)throw new Error(`${blocked.reason} ${blocked.remedy}`);
  return counters[0]?.uuid;
}
async function tokenFor(actor, uuid, user) {
  uuid ||= singleCounter(actor);
  return ownedToken(actor, uuid ? await fromUuid(uuid) : actor.getActiveTokens(false,true)[0], user);
}
function ownedToken(actor, token, user) {
  if (!token || token.documentName !== "Token" || token.actor?.uuid !== actor.uuid || !token.testUserPermission(user,"OWNER")) throw new Error(`Select this ${actor.type==="driver"?"character":"vehicle"}'s owned scene token first.`);
  // While an encounter runs, it acts only through counters on its recorded scene (#158).
  const bound=recordedEncounterScene(encounter()),blocked=encounterSceneBlocker({encounterScene:bound,counterScene:token.parent?.id,sceneName:sceneById(bound)?.name});
  if(blocked)throw new Error(`${blocked.reason} ${blocked.remedy}`);
  assertViewingEncounterScene(bound);
  return token;
}
// The resolving GM's client must view the recorded scene (gmViewBlocker).
function assertViewingEncounterScene(bound) {
  const blocked=gmViewBlocker({encounterScene:bound,viewedScene:canvas.scene?.id??null,sceneName:sceneById(bound)?.name});
  if(blocked)throw new Error(`${blocked.reason} ${blocked.remedy}`);
}
// An attack's Token and target, resolved before its synchronous checks (sceneDocs reads them with no await).
async function resolveDocs(actor,payload) {
  const uuid=payload.tokenUuid||singleCounter(actor);
  return {source:uuid?await fromUuid(uuid):actor.getActiveTokens(false,true)[0],target:(payload.targetType!=="ground"||payload.burstReference)&&payload.targetUuid?await fromUuid(payload.targetUuid):null};
}
function sceneDocs(actor,payload) {
  const uuid=payload.tokenUuid||singleCounter(actor),lookup=foundry.utils.fromUuidSync;
  return {source:uuid?lookup(uuid):actor.getActiveTokens(false,true)[0],target:(payload.targetType!=="ground"||payload.burstReference)&&payload.targetUuid?lookup(payload.targetUuid):null};
}
export function tokenPose(token,source=readTokenGeometry(token)) {
  // Foundry can interpolate live Token properties during animation. Rules use
  // persisted document geometry, independent of the client's display frame.
  const scale = source.gridSize * 15 / source.gridDistance;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("Use a scene grid with a positive distance measured in feet.");
  return { scale,offsetX:source.width*source.gridSize/2,offsetY:source.height*source.gridSize/2,length: source.height * source.gridSize / scale,width: source.width * source.gridSize / scale,
    pose: {x: (source.x + source.width * source.gridSize/2)/scale,y: (source.y + source.height * source.gridSize/2)/scale,rotation: source.rotation} };
}
function posePatch(token, pose, scale) {
  const source=token.toObject(true);
  return {x: pose.x * scale - source.width * token.parent.grid.size/2,y: pose.y * scale - source.height * token.parent.grid.size/2,rotation: pose.rotation};
}
async function updatePose(token, pose, scale,extra={}) {
  await token.update({...posePatch(token,pose,scale),...extra},{animate: false});
}
// The road fields on a scene. With `token`, only those reaching that counter's scene level (#204); `levels` is the field's own, empty for every level.
// `sees` (previewSight) leaves out fields one user may not see before sand is laid over the rest.
function roadZones(scene,scale,state=encounter(),{token,sees=null}={}) {
  const level=token?levelOf(token):undefined;
  const all=(scene.drawings?.contents??[]).filter(drawing=>!sees||sees.field(drawing)).flatMap(drawing=>{
    const raw=drawing.getFlag(ID,"hazard"),data=raw&&hazardState(raw,state),levels=Array.from(drawing.levels??[]);
    return data?[{drawing,data,levels,pose:{x:(drawing.x+drawing.shape.width/2)/scale,y:(drawing.y+drawing.shape.height/2)/scale,rotation:drawing.rotation},length:drawing.shape.height/scale,width:drawing.shape.width/scale}]:[];
  });
  const sandZones=all.filter(zone=>zone.data.kind===SAND_KIND);
  const sceneLevels=[...(scene.levels?.keys?.()??[])];
  const coversAllLevels=(sand,target)=>{
    if(!sand.levels.length)return true;
    const effective=target.levels.length?target.levels:sceneLevels;
    return effective.length>0&&effective.every(id=>sand.levels.includes(id));
  };
  return all.flatMap(zone=>{
    if(token&&!(fieldReachesLevel(zone.levels,level)&&fieldReachesClimber(token,zone.data.kind,zone.levels)))return [];
    if(SAND_NEGATED_KINDS.includes(zone.data.kind)&&sandZones.length) {
      const covering=sandZones.filter(sand=>token?fieldReachesLevel(sand.levels,level):coversAllLevels(sand,zone));
      if(covering.length) {
        const {changed,dry}=trimFieldBySand(zone,covering);
        if(changed) {
          if(!dry.length)return [];
          return [{...zone,dry,data:{...zone.data,dry}}];
        }
      }
    }
    if(Array.isArray(zone.data.dry)&&!zone.data.dry.length)return [];
    return [zone];
  });
}
const SPIKE_PLATE_NAME="spike plate";
const roadNames={chute:"detached chute",mine:"mines",improvedMine:"improved mines",heavyMine:"heavy mines",spikes:"tire spikes",oil:"oil",burningOil:"burning oil",smoke:"smoke",paint:"paint",irritant:"tear gas",ice:"ice",chaff:"chaff",sand:"sand",foam:"foam",flameCloud:"flame cloud",flameMist:"flame cloud (not yet alight)"};
const rollReport=(formula,result)=>`${formula}${result.dice.length?` [${result.dice.join(", ")}]`:""} = ${result.total}`;
const exposedPedestrians=(scene,state)=>scene.tokens.contents.filter(token=>token.actor?.type==="driver"&&token.actor.system.onFoot!==false&&state.participants.includes(token.actor.uuid));
// With `levels` (a road field burst, #204), only a vehicle on the pedestrian's own level covers them, whatever levels the field reaches.
function burstCovered(scene,point,target,state,pose,vehiclePoses,ignoreOriginVehicle=false,levels=null) {
  if(["safe","peeking"].includes(target.actor.system.pedestrian?.cover))return true;
  const shape=tokenPose(target);if(pose)shape.pose=pose;const distance=Math.hypot(shape.pose.x-point.x,shape.pose.y-point.y);if(distance<1e-8)return false;
  const path=sweptPoses({...point,rotation:0},shape.pose).slice(1,-1);
  for(const token of scene.tokens.contents)if(token.actor?.type==="vehicle"&&(!levels||levelOf(token)===levelOf(target))) {
    const body=tokenPose(token),override=vehiclePoses?.get?.(token.id)??vehiclePoses?.[token.id];
    if(override)body.pose=override;
    const polygon=counterCorners(body.pose,body.length-1e-8,body.width-1e-8);
    if(ignoreOriginVehicle&&overlaps(counterCorners({...point,rotation:0},1e-6,1e-6),polygon))continue;
    if(path.some(pose=>overlaps(counterCorners(pose,1e-6,1e-6),polygon)))return true;
  }
  const from={x:point.x*shape.scale,y:point.y*shape.scale},to={x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale};
  // A low arena wall between the blast and someone lying down is solid cover (#12, the coordinator's reading).
  if(lowWallShields(scene,null,point,shape.pose,target.actor.system,{where:wallsAt(target),scale:shape.scale}))return true;
  return wallBlocksSight(wallsAt(target),from,to);
}
// The exposed pedestrians a burst reaches, uncovered, from the scene as it is: one on the ground, or `feet` above it and `height` tall. With `levels` (a road field's), only counters on those levels (#204).
// `unchecked`, when given, collects the pedestrians whose cover could not be checked (their walls can't be read, #218)
// instead of throwing, so a burst resolved during phase end or movement carries on and leaves them to the GM.
function burstVictims(scene,point,radius,state,{primary,pose,vehiclePoses,ignoreOriginVehicle=false,levels=null,unchecked=null,feet=0,height=0,ground=levels?fieldGround(scene,levels):undefined}={}) {
  const victims=[],seen=new Set();
  for(const token of exposedPedestrians(scene,state)) {
    if(seen.has(token.actor.uuid)||levels&&!fieldReachesLevel(levels,levelOf(token)))continue;
    const shape=tokenPose(token);if(token.actor.uuid===primary&&pose)shape.pose=pose;
    if(reachTo(token,zoneDistance(point,{pose:shape.pose,length:0.25,width:0.25}),{feet,height,ground})>radius+1e-8)continue;
    let covered;
    try{covered=burstCovered(scene,point,token,state,shape.pose,vehiclePoses,ignoreOriginVehicle,levels);}
    catch(error){if(!unchecked||!error?.wallsUnreadable)throw error;unchecked.push({name:token.actor.name,reason:failureText(error)});seen.add(token.actor.uuid);continue;}
    if(covered)continue;
    seen.add(token.actor.uuid);victims.push({token,actor:token.actor.uuid,name:token.actor.name});
  }
  return victims;
}
// `victims`: those a shot's plan picked, so its key compares them.
async function burstHits(scene,point,radius,state,options={}) {
  const hits=[],reports=[],unchecked=[],formula=options.formula??"1d6";
  // A pedestrian whose cover can't be checked is not hit automatically: the burst still resolves for the others, the
  // public report says the GM decides, and the GM gets the reason. Cover is worked out before anything is written.
  const victims=options.victims??burstVictims(scene,point,radius,state,{...options,unchecked});
  for(const {name,reason} of unchecked){reports.push(`${name}: the burst's cover could not be checked; the GM decides whether it hits`);gmNotice(`${name}: the burst's cover could not be checked (${reason}).`);}
  for(const {actor,name} of victims) {
    const damage=await roll(formula),amount=options.half?halfBurstDamage(damage.total):damage.total;
    hits.push({actorUuid:actor,amount,dice:damage.dice,personalBurst:true});reports.push(`${name}: burst ${rollReport(formula,damage)}${options.half?`, halved and rounded up: ${amount}`:""}`);
  }
  // Anti-pedestrian mines (Catalog from Hell p. 34) also strike exposed cycle riders within the burst radius.
  if(options.riders) {
    const seen=new Set(victims.map(v=>v.actor));
    for(const token of scene.tokens.contents) {
      const target=token.actor;
      if(target?.type!=="vehicle"||target.system.destroyed||options.levels&&!fieldReachesLevel(options.levels,levelOf(token)))continue;
      const riders=cycleRiders(target,token,state).filter(rider=>!seen.has(rider.uuid));
      if(!riders.length)continue;
      const shape=tokenPose(token),override=options.vehiclePoses?.get?.(token.id)??options.vehiclePoses?.[token.id];
      const pose=override??shape.pose;
      if(zoneDistance(point,{pose,length:shape.length,width:shape.width})>radius+1e-8)continue;
      const riderPath=Math.hypot(pose.x-point.x,pose.y-point.y)<1e-8?[]:sweptPoses({...point,rotation:0},pose).slice(1,-1);
      let shielded=false;
      for(const other of scene.tokens.contents)if(other.id!==token.id&&other.actor?.type==="vehicle"&&(!options.levels||levelOf(other)===levelOf(token))) {
        const body=tokenPose(other),otherOverride=options.vehiclePoses?.get?.(other.id)??options.vehiclePoses?.[other.id];
        if(otherOverride)body.pose=otherOverride;
        const polygon=counterCorners(body.pose,body.length-1e-8,body.width-1e-8);
        if(options.ignoreOriginVehicle&&overlaps(counterCorners({...point,rotation:0},1e-6,1e-6),polygon))continue;
        if(riderPath.some(step=>overlaps(counterCorners(step,1e-6,1e-6),polygon))){shielded=true;break;}
      }
      if(!shielded) {
        try{shielded=wallBlocksSight(wallsAt(token),{x:point.x*shape.scale,y:point.y*shape.scale},{x:pose.x*shape.scale,y:pose.y*shape.scale});}
        catch(error){if(!error?.wallsUnreadable)throw error;for(const rider of riders){reports.push(`${rider.name}: the burst's cover could not be checked; the GM decides whether it hits`);gmNotice(`${rider.name}: the burst's cover could not be checked (${failureText(error)}).`);seen.add(rider.uuid);}continue;}
      }
      if(shielded)continue;
      for(const rider of riders) {
        seen.add(rider.uuid);
        const damage=await roll(formula),amount=options.half?halfBurstDamage(damage.total):damage.total;
        hits.push({actorUuid:rider.uuid,amount,dice:damage.dice,personalBurst:true,rider:target.uuid,cause:"mine"});
        reports.push(`${rider.name} (exposed rider, ${target.name}): burst ${rollReport(formula,damage)}${options.half?`, halved and rounded up: ${amount}`:""}`);
      }
    }
  }
  return {hits,reports};
}
// What an exploding vehicle does to those around it (Classic p. 31): one die each, as hits to queue. Nothing here is
// written, and whatever can't be read is left to the GM: the explosion itself has already happened.
async function explosionHits(actor,state) {
  const hits=[],reports=[],unread=[],cause="vehicle explosion";
  // A target whose place or walls can't be read is left to the GM, who gets the reason.
  const leave=(target,error)=>{seen.add(target.uuid);unread.push(`${target.name}: whether ${actor.name}'s explosion reaches it could not be checked; the GM decides, for 1d6`);gmNotice(`${target.name}: whether ${actor.name}'s explosion reaches it could not be checked (${failureText(error)}).`);};
  let wreck=null,shape=null;try{wreck=encounterCounter(actor);if(wreck)shape=tokenPose(wreck);}catch(error){gmNotice(`${actor.name}'s counter could not be read (${failureText(error)}).`);}
  if(!shape)return {hits,reports:[`${actor.name} exploded, but its counter could not be found: the GM applies 1d6 to every vehicle and pedestrian within 2 inches`]};
  const scene=wreck.parent,level=levelOf(wreck),seen=new Set([actor.uuid,...occupants(actor,state).map(person=>person.uuid)]),feet=new Set(exposedPedestrians(scene,state));
  for(const token of scene.tokens.contents) {
    const person=feet.has(token),target=token.actor;
    if(!target||!(person||target.type==="vehicle"&&!target.system.destroyed)||seen.has(target.uuid)||levelOf(token)!==level)continue;
    let counter;try{counter=tokenPose(token);}catch(error){leave(target,error);continue;}
    if(!inExplosion(shape,counter,gap=>reachTo(token,gap,{height:bodyHeight(wreck),ground:counterElevation(wreck)}))||person&&target.system.pedestrian?.cover==="safe")continue;
    let shielded;
    try{shielded=wallBlocksSight(wallsAt(wreck),{x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale},{x:counter.pose.x*shape.scale,y:counter.pose.y*shape.scale});}
    catch(error){leave(target,error);continue;}
    if(shielded)continue;
    seen.add(target.uuid);
    const damage=await roll(EXPLOSION_DAMAGE),side=person?null:sideToward(counter.pose,shape.pose);
    hits.push({actorUuid:target.uuid,amount:damage.total,dice:damage.dice,cause,explosionOf:actor.uuid,...(person?{personalBurst:true}:{side,burst:true,controlAmount:damage.total,travelHeading:travelHeadingOf(token,target.system.speed)})});
    reports.push(`${target.name}${person?"":`, ${side}`}: ${rollReport(EXPLOSION_DAMAGE,damage)}`);
  }
  return {hits,reports:[...(reports.length?[`${actor.name}'s explosion reaches ${reports.join("; ")}`]:[]),...unread]};
}
// Records an explosion whose wreck update landed and queues what it does to others, in one save: a retry finds either
// the pending note, and does both, or neither.
async function recordExplosion(actor,state,summaries) {
  const {[actor.uuid]:_done,...pending}=state.explosionPending??{},blast=await explosionHits(actor,state);
  state.pending.push(...blast.hits);
  Object.assign(state,{explosionPending:pending,exploded:{...(state.exploded??{}),[actor.uuid]:true},explosionReminders:{...(state.explosionReminders??{}),[actor.uuid]:actor.name}});
  await saveEncounter(state);
  summaries.push(...blast.reports);
}
function pedestrianRoadKinds(token,state) {
  const shape=tokenPose(token);
  // A spike plate is a hazard to tires only: the page gives it no effect on a person on foot.
  return new Set(roadZones(token.parent,shape.scale,state,{token}).filter(zone=>!spikePlate(zone.data.kind,zone.data.load)&&zoneContact([shape.pose],0.25-1e-8,0.25-1e-8,zone)).map(zone=>zone.data.kind));
}
// A person on foot in a burning flame cloud (Compendium 1990 p. 79; Sacha, 2026-12-25): one roll for each cloud, on
// walking into it or being found in it when it lights, and again once a turn while they stay. The cloud keeps the
// record. `path` is the move just made, or only where they stand.
async function burnOnFoot(actor,token,path,state) {
  // The dead are not burned again; a casualty at 0 DP who is still alive is.
  const dead=()=>actor.system.health?.value<0||actor.system.medical?.dead===true;
  if(dead())return [];
  const shape=tokenPose(token),stamp=phaseStamp(state),reports=[];
  for(const zone of roadZones(token.parent,shape.scale,state,{token})) {
    if(zone.data.kind!==FLAME_CLOUD)continue;
    // A list, not a map keyed by uuid: Foundry replaces a list whole, and would split a dotted key.
    const burned=zone.data.footBurns??[],prior=burned.find(entry=>entry.uuid===actor.uuid);
    const reach=0.25-1e-8,crossed=zoneContact(path,reach,reach,zone),inside=zoneContact([shape.pose],reach,reach,zone),due=crossed&&footBurnDue(prior,stamp,edition(state));
    // The die first, then the record, then the injury.
    const damage=due?await roll(FLAME_CLOUD_DAMAGE):null,recorded=Boolean(inside?due:prior);
    if(recorded)await zone.drawing.setFlag(ID,"hazard",{...zone.data,footBurns:[...burned.filter(entry=>entry!==prior),...(inside?[{uuid:actor.uuid,stamp}]:[])]});
    if(!due)continue;
    let injured;
    try{injured=await injurePerson(actor,Math.max(0,damage.total),state,{flamethrower:true,cause:"a flame cloud"});}
    catch(error) {
      // The injury was not saved: take this burn back off the cloud's record, so a retry applies it.
      try{if(recorded)await zone.drawing.setFlag(ID,"hazard",{...zone.data,footBurns:burned});}
      catch{gmNotice(`${actor.name}'s flame-cloud burn could not be saved, and the cloud's record of it could not be taken back; apply ${Math.max(0,damage.total)} flame injury by hand.`);}
      throw error;
    }
    reports.push(`${actor.name}, flame cloud: ${rollReport(FLAME_CLOUD_DAMAGE,damage)}`,injured);
    if(dead())break;
  }
  return reports;
}
async function processPedestrianZones(actor,token,path,state) {
  const kinds=pedestrianRoadKinds(token,state),reports=[];
  reports.push(...await burnOnFoot(actor,token,path,state));
  const shape=tokenPose(token);if(roadZones(token.parent,shape.scale,state,{token}).some(zone=>zone.data.kind==="paint"&&zoneContact(path,0.25-1e-8,0.25-1e-8,zone))){const report=await markPersonalPaint(actor);if(report)reports.push(report);}
  if(kinds.has("spikes")) {
    const trigger=await roll("2d6");reports.push(`${actor.name}, spikes: ${rollReport("2d6",trigger)}`);
    if(trigger.total<=3) {const damage=await roll("1d6-4");reports.push(rollReport("1d6-4",damage),await injurePerson(actor,damage.total,state,{cause:"road spikes"}));}
  }
  // Mines with an armed proximity fuse go off when anything touches their counter (Compendium 1990 p. 81).
  const touched=roadZones(token.parent,shape.scale,state,{token}).filter(zone=>fuseArmed(zone.data,state,edition(state))&&!remoteOnly(zone.data)&&!mineGoneOff(token.parent,zone.drawing,state)&&zoneContact(path,0.25-1e-8,0.25-1e-8,zone));
  if(touched.length)reports.push(...await minesGoOff(token.parent,touched,state,`touched by ${actor.name} (proximity fuse)`));
  // Anti-pedestrian mines (Catalog from Hell p. 34) trigger on anything weighing 50 lb or more, including pedestrians on foot.
  // Track per-pedestrian occupancy in `checked` so one crossing rolls only once, and skip climbed pedestrians above ground level.
  const touchedIds=new Set(touched.map(zone=>zone.drawing.id));
  if(!climbedFeet(token)) {
    const apmZones=roadZones(token.parent,shape.scale,state,{token}).filter(zone=>zone.data.kind==="mine"&&fieldLoad("mine",zone.data.load)==="antipersonnel"&&!touchedIds.has(zone.drawing.id)&&!remoteOnly(zone.data)&&!mineGoneOff(token.parent,zone.drawing,state)&&!(fusedField(zone.data)&&!fuseArmed(zone.data,state,edition(state))));
    for(const zone of apmZones) {
      const proximity=zoneProximity(zone.data.kind,zone.data.load);
      const direct=zoneContact(path,0.25-1e-8,0.25-1e-8,zone),near=!direct&&zoneContact(path,0.25-1e-8,0.25-1e-8,zone,proximity);
      const stillOn=zoneContact([shape.pose],0.25-1e-8,0.25-1e-8,zone,proximity);
      const checked=zone.data.checked??[],wasChecked=checked.includes(actor.uuid);
      if(!direct&&!near) {
        if(wasChecked)await zone.drawing.setFlag(ID,"hazard",{...zone.data,checked:checked.filter(id=>id!==actor.uuid)});
        continue;
      }
      if(wasChecked) {
        if(!stillOn)await zone.drawing.setFlag(ID,"hazard",{...zone.data,checked:checked.filter(id=>id!==actor.uuid)});
        continue;
      }
      const trigger=await roll("1d6"),effect=zoneEffect(zone.data.kind,{...edition(state),roll:trigger.total,adjacent:near,fused:fuseArmed(zone.data,state,edition(state)),load:zone.data.load});
      if(effect.consumed)reports.push(...await minesGoOff(token.parent,[zone],state,`triggered by ${actor.name} (${near?"adjacent":"direct"} contact, 1d6 = ${trigger.total})`));
      else {
        if(stillOn)await zone.drawing.setFlag(ID,"hazard",{...zone.data,checked:[...checked,actor.uuid]});
        reports.push(`${actor.name}, antipersonnel mines: ${near?"adjacent":"direct"} contact; trigger ${rollReport("1d6",trigger)}, no effect`);
      }
    }
  }
  const oil=!climbedFeet(token)&&(kinds.has("oil")||kinds.has("burningOil")),steps=oil?(actor.system.pedestrian.oilSteps??0)+1:0;
  await actor.update({"system.pedestrian.oilSteps":steps});
  if(oil&&!actor.system.pedestrian.prone&&conscious(actor.system)) {
    const check=await roll("2d6"),target=Math.min(11,5+2*(steps-1)),fell=check.total<target;
    reports.push(`${actor.name}, oil footing: ${rollReport("2d6",check)}, target ${target}; ${fell?"fell prone":"remained standing"}`);
    if(fell)await actor.update({"system.pedestrian.prone":true,"system.pedestrian.pace":"crawl","system.pedestrian.standingUntil":null});
  }
  return reports;
}
async function standOnOil(actor,state) {
  // Read from the encounter's scene itself (#158): getActiveTokens sees only the GM's canvas.
  const token=linkedFoot(actor,encounterScene(state));if(!token)return "";
  const kinds=pedestrianRoadKinds(token,state);if(climbedFeet(token)||!kinds.has("oil")&&!kinds.has("burningOil"))return `${actor.name}: standing`;
  const check=await roll("2d6"),success=check.total>=7;
  if(!success)await actor.update({"system.pedestrian.prone":true,"system.pedestrian.pace":"stationary"});
  return `${actor.name}, standing on oil: ${rollReport("2d6",check)}, target 7; ${success?"standing":"still prone"}`;
}
// `outcome`, when given, receives where the vehicle's move ends for zone
// purposes (`end`) and what stopped automation, if anything (`halted`).
// `headingAt(pose)` gives the direction of travel at a pose of a crash's
// movement; ordinary movement leaves it null and uses facing and speed.
// `speedAt(pose)` gives the speed a pedestrian is hit at, when it is not the vehicle's saved speed.
// waterLoss {difficulty, crashModifier}: a bootlegger or T-stop stage over D3 loses control on reaching water.
async function processZones(actor,token,path,state,outcome=null,{headingAt=null,arrival=false,waterLoss=null,speedAt=null,meets=null,walkedBy=null}={}) {
  // One chronological pass over every zone event of this move: terrain Region
  // entries (re-entries included) and road-field contacts, each at its exact
  // entry position (a fractional index into sampleMovementPath(path)), resolved
  // in path order through one loop; terrain state (debris once per phase,
  // repeat-entry notes) changes only for events actually reached. Ties at the
  // same position resolve terrain before road fields, then in scene order
  // (Regions, then Drawings). After a terrain stop, or once an event costs the
  // vehicle control, later events are reported and not applied.
  const geometry=tokenPose(token),summaries=[];
  const terrain=planTerrainRegions(actor,token,path,state,{tokenPose,arrival,waterLoss});
  // Hazards use the worst surface under the counter where they happen (Sacha's ruling, 2026-12-24, #245).
  const surfaceAt=surfaceReader(actor,token,{tokenPose});
  summaries.push(...terrain.reports);
  const samples=sampleMovementPath(path),stamp=phaseStamp(state);
  const fields=roadZones(token.parent,geometry.scale,state,{token}).map(zone=>{
    // Mines with a proximity fuse (Compendium 1990 p. 81) answer the whole counter, not only its tires, and are inert until armed.
    const mine=MINE_KINDS.includes(zone.data.kind),fused=mine&&fusedField(zone.data),proximity=fused?Math.max(FUSE_NEAR_INCHES,zoneProximity(zone.data.kind,zone.data.load)):zoneProximity(zone.data.kind,zone.data.load);
    // The vehicle that laid a field behind or beside itself lies flush against it and is not touched by it. That ends
    // the first time its counter is clear of the field or has moved into it; a move into it is a contact like any
    // other, and so is one made after getting clear in the same move. What a terrain stop keeps it from reaching
    // has not happened.
    // A field already checked this occupancy is a no-op unless burning oil repeats.
    const prior=fieldContact(zone.data.contacts,actor.uuid),repeat=["burningOil","flameCloud"].includes(zone.data.kind)&&(!prior||prior.kind!==zone.data.kind||stamp-prior.stamp>=turnLength(state));
    // Arrival ignores occupancy recorded before takeoff.
    const checkedBefore=!arrival&&(zone.data.checked??[]).includes(actor.uuid)&&!repeat;
    if(layerSpared(zone.data,actor.uuid)) {
      // Flush is within a fiftieth of an inch of the field's edge either way, so a counter running along that edge
      // is neither clear of the field nor in it.
      const beside=pose=>zoneContact([pose],geometry.length,geometry.width,zone,0),within=pose=>zoneContact([pose],geometry.length,geometry.width,zone,-LAID_FLUSH_INSET),clear=pose=>!zoneContact([pose],geometry.length,geometry.width,zone,LAID_FLUSH_INSET);
      // Where the release could not be saved, a contact already recorded for this stay is not made again.
      const change=firstContact(samples,pose=>clear(pose)||within(pose));
      if(!change||terrain.stop&&change.index>terrain.stop.index)return {zone,mine,proximity,ignored:true};
      if(within(change.pose))return {zone,mine,proximity,noop:checkedBefore,contact:change,adjacent:false,near:null,release:true};
      const from=Math.ceil(change.index),later=firstContact(samples.slice(from),beside);
      return later?{zone,mine,proximity,noop:checkedBefore,contact:{...later,index:later.index+from},adjacent:false,near:null,release:true}:{zone,mine,proximity,ignored:true,release:true};
    }
    if([...MINE_KINDS,"spikes"].includes(zone.data.kind)&&path.length<2)return {zone,mine,proximity,ignored:true};
    if(fused&&!fuseArmed(zone.data,state,edition(state)))return {zone,mine,proximity,ignored:true};
    // Remote-only mines go off only by remote control (Classic p. 32), and a field already gone off never goes off again.
    if(remoteOnly(zone.data)||mineGoneOff(token.parent,zone.drawing,state))return {zone,mine,proximity,ignored:true};
    const touches=padding=>pose=>mine&&!fused?actor.system.tires.some(tire=>!tire.missing&&zoneContact([tirePoint(pose,tire.corner,geometry.length,geometry.width)],0,0,zone,padding)):zoneContact([pose],geometry.length,geometry.width,zone,padding);
    // Direct contact is preferred; a proximity contact reached earlier is
    // `near`, the fallback when automation stops before the direct contact.
    const direct=firstContact(samples,touches(0)),close=proximity>0?firstContact(samples,touches(proximity)):null;
    // A near pass already rolled for is not rolled again: only the touch itself counts then.
    const near=!checkedBefore&&direct&&close&&close.index<direct.index?close:null;
    // A counter that waited beside armed fused mines and now touches them sets them off.
    const noop=checkedBefore&&!(fused&&direct);
    return {zone,mine,fused,proximity,noop,contact:direct??close,adjacent:!direct&&Boolean(close),near};
  });
  // A layer that has been clear of its own field, or has moved into it, loses its protection from it. If that
  // cannot be saved the GM is told; what this move met still happens, and the field spares it again afterwards.
  for(const {zone} of fields.filter(field=>field.release)) {
    const kept=await confirmedWrite(()=>zone.drawing.setFlag(ID,"hazard",{...zone.data,laidBy:""}),()=>!layerSpared(zone.drawing.getFlag(ID,"hazard"),actor.uuid));
    // Later writes of this field's record in the same move start from what is saved now.
    if(kept.saved)zone.data={...zone.data,laidBy:""};
    else gmNotice(`${actor.name} is no longer flush against the ${roadNames[zone.data.kind]??"field"} it laid, but that could not be recorded${kept.error?` (${rejectionText(kept.error)})`:""}; the field still spares it.`);
  }
  fields.forEach((field,order)=>{
    field.order=order;
    // Direct contact cut off by the first terrain stop (deterministic): the
    // proximity contact reached before it is the field's event, in path order.
    if(field.near&&terrain.stop&&field.near.index<terrain.stop.index-ZONE_TIE&&field.contact.index>=terrain.stop.index-ZONE_TIE){field.contact=field.near;field.adjacent=true;field.near=null;}
  });
  const people=pedestriansMet(actor,token,samples,state,arrival,meets,walkedBy);
  summaries.push(...people.notes);
  const atlasEvents=planAtlasMoveEvents(actor,token,samples,{tokenPose,arrival});
  const events=orderByPosition([...terrain.candidates.map(candidate=>({terrain:candidate,index:candidate.index,order:candidate.order})),...atlasEvents,...fields.filter(field=>field.contact&&!field.noop).map(field=>({field,index:field.contact.index,order:field.order})),...people.events.map(event=>({...event,order:fields.length+event.order}))]);
  let halted=null,haltedBy=null,stopPose=null,lostControl=false,struck=null;
  const onLoss=()=>{lostControl=true;};
  // Control is resolved where each event happened: oil at that pose and its heading.
  const headingOf=pose=>headingAt?.(pose)??travelHeadingOf(pose,actor.system.speed);
  // During crash movement, a contact after the slide is ordinary travel: a
  // crash there takes that heading, not the pending follow-up crash's.
  const inheritAt=pose=>!headingAt||headingAt(pose)!=null;
  // A hazard uses the surface under the counter where it happens (#245). When that surface gives better handling
  // than the recorded one (the road, after leaving a field), the record is moved to it first, by the same checked
  // write as at the end of a move, so the handling status never has to carry the difference past its -6 floor.
  // A worse surface is handled inside the check, as for a maneuver, and recorded when the move ends.
  const groundAt=async pose=>{
    const surface=surfaceAt(pose),design=actor.system.design??{},conditions=actor.system.conditions;
    if(!surface||terrainHandling(design,{...conditions,surface})<=terrainHandling(design,conditions))return {surface,note:""};
    const from=SURFACES[roadConditions(conditions).surface],result=await writeRoadConditions(actor,{surface});
    if(!result.saved)return {surface,note:`road surface not changed from ${from} to ${SURFACES[surface]} here, GM sets it; `};
    try{await refreshHandlingEquipment(actor);}catch(error){console.warn("ballistic-asphalt | equipment handling refresh failed",error);}
    return {surface,note:`road surface ${from} to ${SURFACES[surface]} here, handling class ${actor.system.handlingClass}; `};
  };
  const controlAt=pose=>async difficulty=>{const ground=await groundAt(pose);return `${ground.note}${await applyControl(actor,difficulty,2,state,headingOf(pose),{at:pose,onLoss,inherit:inheritAt(pose),surface:ground.surface})}`;};
  // The loss on reaching water: Crash Table 1 (control lost during a maneuver, p. 17) with the maneuver's own
  // difficulty and crash modifier, as its failed control roll would use, and no control die.
  // `before(pose)` sets what the vehicle has at that point first (a T-stop's speed there).
  const lossAt=waterLoss?async pose=>{await waterLoss.before?.(pose);return applyControl(actor,waterLoss.difficulty,1,state,headingOf(pose),{road:false,lost:true,crashModifier:waterLoss.crashModifier??0,at:pose,onLoss,inherit:inheritAt(pose),surface:surfaceAt(pose)});}:null;
  const deps={roll,rollReport,lossAt,hazardAt:(difficulty,pose)=>controlAt(pose)(difficulty),tiresAt:(tires,pose)=>updateTires(actor,tires,state,headingOf(pose),{control:controlAt(pose),onLoss,inherit:inheritAt(pose)})};
  const crashKey=()=>JSON.stringify(actor.system.turnState?.crash??null);
  // Resolves one road field, as a direct contact or (near) as the adjacent
  // contact at its proximity pose; true when it cost the vehicle control.
  const runField=async(field,near=false)=>{
    field.resolved=true;
    if(near){field.contact=field.near;field.adjacent=true;}
    lostControl=false;
    const before=crashKey();
    summaries.push(...await resolveRoadField(actor,token,field,state,path,controlAt,onLoss,headingOf,inheritAt));
    return lostControl||crashKey()!==before;
  };
  const loseControlAt=field=>{halted=`loss of control at ${roadNames[field.zone.data.kind]}`;haltedBy=null;stopPose=field.contact.pose;};
  // A loss of control can also cut off a direct contact. Spikes or mines
  // reached by proximity before it then resolve as adjacent contacts right
  // after the event that cost control, in path order (terrain-stop cases were
  // settled above, so this is the only deferred case).
  // Once one of them costs control the rest come after that loss: they stay
  // unresolved and are reported when the loop reaches their direct contact.
  // `at` is the event where automation stopped; a proximity contact counts as
  // reached only if it comes strictly before it under the tie rule.
  const resolvePending=async at=>{
    const pending=orderByPosition(fields.filter(field=>field.near&&!field.resolved&&!field.noop).map(field=>({field,index:field.near.index,order:field.order})).filter(item=>precedes(item,at)));
    for(const {field}of pending)if(await runField(field,true))break;
  };
  // If a ram breaks through, replace the provisional warnings about the
  // rest of the move with events measured on the new wall geometry.
  const afterStop=(...notes)=>{
    if(struck&&outcome)(outcome.afterObstacle??=[]).push(...notes);
    summaries.push(...notes);
  };
  // An error part-way leaves the end-of-move save of the Regions met unrun: save and report it before going on.
  try{
  for(const event of events) {
    if(event.terrain) {
      const resolved=terrain.resolver.next(event.terrain,halted,haltedBy);
      if(!resolved)continue;
      if(halted){afterStop(...await resolveTerrainEvent(actor,resolved,terrain.phase,deps));continue;}
      lostControl=false;
      const before=crashKey();
      summaries.push(...await resolveTerrainEvent(actor,resolved,terrain.phase,deps));
      if(resolved.halts){halted=resolved.name;haltedBy=resolved.id;stopPose=resolved.pose;if(resolved.steps.some(step=>step.code==="fixed-obstacle"))struck={regionId:resolved.id,name:resolved.name};await resolvePending(event);}
      else if(lostControl||crashKey()!==before){halted=`loss of control at ${resolved.name}`;haltedBy=resolved.id;stopPose=resolved.pose;await resolvePending(event);}
      continue;
    }
    if(event.atlas) {
      const result=await resolveAtlasMoveEvent(actor,event.atlas,halted,{
        roll,rollReport,
        hazardAt:async(difficulty,pose)=>{
          let lost=false;const before=crashKey();
          const summary=await applyControl(actor,difficulty,2,state,headingOf(pose),{at:pose,onLoss:()=>{lost=true;},inherit:inheritAt(pose),surface:surfaceAt(pose)});
          return {lost:lost||crashKey()!==before,summary};
        }
      });
      summaries.push(...result.reports);
      if(result.halted&&!halted){halted=result.name;haltedBy=null;stopPose=result.pose;await resolvePending(event);}
      continue;
    }
    if(event.pedestrian) {
      const name=event.pedestrian.name??event.pedestrian.actor.name,pose=event.pose;
      if(halted){afterStop(`${actor.name}, ${name}: hit after ${halted}; not applied. If the vehicle got this far, the GM resolves it with the collision control, with that counter targeted`);continue;}
      lostControl=false;
      const before=crashKey();
      summaries.push(...await strikePedestrian(actor,token,event,state,{speed:speedAt?.(pose)??actor.system.speed,heading:headingOf(pose),surface:surfaceAt(pose),inherit:inheritAt(pose),onLoss,down:arrival,before:async()=>(await groundAt(pose)).note.replace(/; $/,"")}));
      if(lostControl||crashKey()!==before){halted=`loss of control on hitting ${name}`;haltedBy=null;stopPose=pose;await resolvePending(event);}
      continue;
    }
    const field=event.field;
    if(field.resolved)continue;
    if(halted){field.skipped=true;afterStop(`${actor.name}, ${roadNames[field.zone.data.kind]}: touched after ${halted}; not applied, GM applies it only if the vehicle got this far`);continue;}
    if(await runField(field)){loseControlAt(field);await resolvePending(event);}
  }
  }catch(error){await reportCountedTerrain(actor,terrain);throw error;}
  // What the move began on and reached counts as met for the rest of the phase.
  summaries.push(...await settleCountedTerrain(actor,terrain));
  // Occupancy bookkeeping for fields not consumed or skipped: where the vehicle
  // ends, which is the stop or loss-of-control position when there is one.
  const end=stopPose??path.at(-1);
  // Optional steep-slope sideways check (Atlas 4, p. 48) at the actual ending pose, only when not halted earlier.
  summaries.push(...await settleSteepSlopeSideways(actor,token,end,halted,{
    tokenPose,
    controlCrash:pose=>applyControl(actor,3,1,state,headingOf(pose),{road:false,lost:true,at:pose,inherit:inheritAt(pose),surface:surfaceAt(pose)})
  }));
  // `obstacle`: the fixed obstacle or crash barrier the move stopped at, for the caller to resolve the crash.
  if(outcome)Object.assign(outcome,{end,halted,obstacle:struck});
  for(const field of fields) {
    if(field.ignored||field.skipped||field.consumed)continue;
    const {zone,mine,proximity}=field,data=zone.data;
    const current=mine&&!field.fused?actor.system.tires.some(tire=>!tire.missing&&zoneContact([tirePoint(end,tire.corner,geometry.length,geometry.width)],0,0,zone,proximity)):zoneContact([end],geometry.length,geometry.width,zone,proximity);
    const checked=data.checked??[],saved=field.contacts??fieldContacts(data.contacts),contacts=current?saved:withFieldContact(saved,actor.uuid);
    const next=checked.filter(uuid=>uuid!==actor.uuid);if(current)next.push(actor.uuid);
    await zone.drawing.setFlag(ID,"hazard",{...zone.data,checked:next,contacts});
  }
  return summaries;
}

// People on foot (Classic p. 45; #15): who a path hits, and one hit resolved at its place on the path.
const pedestrianDeps=()=>({roll,rollReport,prepareVehicleDamage,ensureHitStore,saveEncounter,encounter,resolveQueueHead,clearHitRecords,headStarted:(state,keyOf)=>Boolean(state.hitStarted||(state.pending.length&&hasHitRecord(keyOf(state))))});
// Never stops a move: what cannot be read is reported for the GM.
// `meets(person, fraction)` compares a falling vehicle's height with theirs. `walkedBy`: the person walking a
// cycle beside them is not in its way.
function pedestriansMet(actor,token,samples,state,arrival=false,meets=null,walkedBy=null) {
  // A vehicle in the air hits only those its height meets: a caller that gives no height check passes over them.
  if(!arrival&&!meets&&offGround(actor.system.turnState))return {events:[],notes:[]};
  try{return pedestriansOnPath(actor,token,samples,exposedPedestrians(token.parent,state).filter(person=>person.actor!==walkedBy),state,{tokenPose,arrival,meets});}
  catch(error){return {events:[],notes:[`${actor.name}: people on the path were not checked (${rejectionText(error)}); the GM resolves any that were hit`]};}
}
// `down`: the vehicle came down on them from the air, so no face of it met them first. Our reading (#37): it rams
// them with the face that leads, at its own speed.
const FACES=["front","right","rear","left"];
const leadingFace=(pose,heading)=>FACES[Math.round(((heading-pose.rotation)%360+360)%360/90)%4];
async function strikePedestrian(actor,token,{pedestrian,pose},state,{speed,heading,surface=null,inherit=true,hazard=true,onLoss=null,before=null,down=false,aloft=false}) {
  let plan;
  try{plan=planPedestrianHit(actor,token,pedestrian,state,{pose,heading,speed,...(down?{type:"t-bone",side:leadingFace(pose,heading)}:{})},{tokenPose,designFor});}
  catch(error){return [`${actor.name}, ${pedestrian.name??pedestrian.actor.name}: the vehicle hits them, but nothing was applied (${rejectionText(error)}); the GM resolves it`];}
  return hitPedestrian(actor,token,pedestrian,plan,state,{at:pose,heading,surface,inherit,hazard,onLoss,before,aloft},pedestrianDeps());
}
// Hitting things while falling or jumping (#37; Sacha's ruling of 2026-12-25). What a counter is above, in feet:
// `fall` is splitTravel's, `fraction` how far along its move.
// A vault's own move reads its height along the move (`fall.heightAt`); anything else reads it as the vehicle is now.
const fallBody=(token,fall,fraction)=>({elevation:counterElevation(token),height:fall.heightAt?.(fraction)??vehicleBodyHeight(token),dropFeet:fall.dropFeet,feet:fall.feetAt(fraction)});
// Where a move leaves the ground, if it does. `kind`: the crash that moves it; one tumbling records no drop.
function travelOf(actor,token,path,state,{spent,distance,kind=null}) {
  const {scale,length,width}=tokenPose(token);
  return splitTravel({...edition(state),path,falling:readFalling(actor.system.turnState?.falling,edition(state)),support:kind==="roll"?null:edgeSupport(actor,token,scale),stamp:phaseStamp(state),spent,allowance:vehicleAllowance(actor,state),distance,length,width});
}
// Who a divided move hits on foot, on the ground and then in the air.
function peopleHit(actor,token,travel,state) {
  const {ground,air,fall}=travel;
  return [...(ground?pedestriansMet(actor,token,sampleMovementPath(ground),state).events:[]),...(air?pedestriansMet(actor,token,sampleMovementPath(air),state,false,personMeets(token,fall)).events:[])];
}
const personMeets=(token,fall)=>(person,fraction)=>heightsMeet(fallBody(token,fall,fraction),{elevation:counterElevation(person),feet:climbedFeet(person)},PERSON_HEIGHT_FT);
const feetText=value=>`${Math.round(value*10)/10} ft`;
// The contacts of a divided move: what is on the ground as always, then only what the falling vehicle's height meets.
async function travelContacts(actor,token,travel,state,outcome={},options={}) {
  const reports=travel.ground?await processZones(actor,token,travel.ground,state,outcome,options):[];
  if(!travel.air||outcome.halted)return reports;
  const placed={};
  reports.push(...await fallContacts(actor,token,travel,state,{...options,placed}));
  outcome.end=placed.end??travel.air.at(-1);
  return reports;
}
// People are hit in path order, as on the ground. A fixed obstacle met at a known height is resolved by the game as
// on the ground (issue #22) when the command's user is given; otherwise, or when the game cannot, it is the GM's and
// whatever lies past it is only reported. One with no saved top has no known height: the GM decides.
async function fallContacts(actor,token,{air,fall},state,{headingAt=null,speedAt=null,hazard=true,what="falling",user=null,placed=null,tumbling=false,opened=new Set()}={}) {
  const samples=sampleMovementPath(air),{scale,length,width}=tokenPose(token),met=pedestriansMet(actor,token,samples,state,false,personMeets(token,fall));
  const reports=[...met.notes],{solids,unsupported}=solidRegions(token,scale);
  reports.push(...unsupported.map(entry=>`${entry.name}: not checked while ${actor.name} is in the air (${entry.reason}); the GM checks it`));
  const walls=[];
  for(const {region,range} of solids) {
    if(!opened.has(region.id)&&findContact(state.collisionContacts,actor.uuid,regionReference(token.parent.id,region.id)))continue;
    const at=wanted=>firstMeeting(samples,(pose,fraction)=>polygonsOverlapInterior(counterCorners(pose,length,width),region.points)&&heightMeetsRange(fallBody(token,fall,fraction),range)===wanted);
    const hit=at(true);
    if(hit){walls.push({...hit,region});continue;}
    const unknown=at(null);
    if(unknown)reports.push(`${actor.name}, ${region.name||region.id}: the ${what} vehicle passes over it ${feetText(fall.feetAt(unknown.fraction))} up, and it has no height saved (set the Region elevations or edit the obstacle tag); the GM decides whether it is hit`);
  }
  let stopped=null;
  for(const event of [...met.events,...walls].sort((first,second)=>first.index-second.index)) {
    const name=event.region?event.region.name||event.region.id:event.pedestrian.name??event.pedestrian.actor.name;
    if(stopped){reports.push(`${actor.name}, ${name}: reached after ${stopped}; not applied. If the vehicle got this far, the GM resolves it with the collision tools`);continue;}
    if(event.region) {
      // The same impact cannot charge damage twice. Its remaining wall
      // still blocks this flight wherever it reaches the vehicle's height.
      if(opened.has(event.region.id)) {
        if(placed)placed.end=event.pose;
        await updatePose(token,event.pose,scale);
        reports.push(`${actor.name} reaches the intact part of ${name} and stops at the opening`);
        break;
      }
      const high=`${actor.name}, ${name}: the ${what} vehicle hits it ${feetText(fall.feetAt(event.fraction))} above the ground below`;
      if(user) {
        // Where it first touches is where the counter stands at contact.
        const hold={obstacle:{regionId:event.region.id,name},end:event.pose};
        const crash=await strikeObstacle(actor,token,air,hold,state,user,{fall,fraction:event.fraction,tumbling,options:{speedAt,hazard,what,user,tumbling,opened}});
        reports.push(high,...crash.reports);
        // Where the counter was left, resolved or not, is where this move ended.
        if(placed)try{placed.end=crash.resolved?hold.end:tokenPose(token).pose;}catch{/* the planned end stands */}
        if(crash.resolved)break;
      } else reports.push(`${high}. The GM places the counter at contact and resolves it with the collision tools`);
      stopped=`hitting ${name}`;continue;
    }
    let lost=false;const before=JSON.stringify(actor.system.turnState?.crash??null);
    reports.push(...await strikePedestrian(actor,token,event,state,{speed:speedAt?.(event.pose)??actor.system.speed,heading:headingAt?.(event.pose)??travelHeadingOf(event.pose,actor.system.speed),hazard,down:true,aloft:true,onLoss:()=>{lost=true;}}));
    if(lost||JSON.stringify(actor.system.turnState?.crash??null)!==before)stopped=`loss of control on hitting ${name}`;
  }
  // How far down this move swept, for the landing's check of the straight descent after it. Bookkeeping only: if it
  // is not saved, the landing checks the whole drop.
  if(what==="falling")try{await actor.update({"system.turnState.fallSwept":{stamp:phaseStamp(state),feet:fall.feetAt(1)}});}catch{/* the landing checks the whole drop */}
  return reports;
}
// After a collision in the air (Sacha's ruling of 2026-12-25): each vehicle goes on at the speed it was left with. A
// fall lands when and as it would have; a jump covers less ground in proportion; one stopped comes down where it is.
function aloftNote(...actors) {
  return actors.map(entry=>{
    const turn=entry?.system?.turnState??{},speed=Math.abs(entry.system.speed),on=speed?`goes on at ${speed} mph`:"comes straight down where it is";
    try {
      const fall=readFalling(turn.falling,edition()),flight=readAirborne(turn.airborne,edition());
      if(fall)return ` ${entry.name} is still falling: it ${on} and lands in turn ${fall.landing.turn}, phase ${fall.landing.phase}, as before, with the same landing damage.`;
      if(isCatalogFlight(flight))return ` ${entry.name} is still in flight: it ${on} and comes down at the end of turn ${flight.expectedLanding.turn}, phase ${flight.expectedLanding.phase}, as before; the GM resolves the landing then.`;
      if(flight){const left=airborneRemaining(flightAtSpeed(flight,speed));return ` ${entry.name} is still in flight: it ${on}${left?`, with ${left}" of its jump left, in proportion to its speed`:""}; the GM resolves the landing when its distance is flown.`;}
    } catch {return ` ${entry.name}'s flight or fall record is unsupported; the GM reviews it.`;}
    if(turn.crash?.kind==="vault"&&turn.crash.started)return ` ${entry.name} is still vaulting: it ${on}. No rule or ruling says whether the rest of a vault is cut short, so the GM decides.`;
    return "";
  }).join("");
}
// A jump's or vault's path: the rules give its length and not its height, so what it crosses is named for the GM.
function crossingNotes(actor,token,path,state,what) {
  try {
    const samples=sampleMovementPath(path).slice(1),{scale,length,width}=tokenPose(token),start=counterCorners(path[0],length,width),names=[],hidden=[];
    const crosses=over=>!over(start)&&samples.some(pose=>over(counterCorners(pose,length,width)));
    const add=(document,name)=>(document.hidden?hidden:names).push(name);
    for(const other of vehiclesNear(token,state))if(!other.airborne&&crosses(corners=>overlaps(corners,counterCorners(other.pose,other.length,other.width))))add(other.document,other.name);
    for(const person of exposedPedestrians(token.parent,state)){const shape=tokenPose(person);if(crosses(corners=>overlaps(corners,counterCorners(shape.pose,shape.length,shape.width))))add(person,person.name??person.actor.name);}
    for(const {region} of solidRegions(token,scale).solids)if(crosses(corners=>polygonsOverlapInterior(corners,region.points)))names.push(region.name||region.id);
    const text=list=>`${actor.name}: the ${what} crosses ${list.join(", ")}. No height is known for it here, so the GM decides what is hit and resolves it with the collision tools, with the counter at contact`;
    if(hidden.length)gmNotice(`${text(hidden)}.`);
    return names.length?[text(names)]:[];
  } catch(error) {return [`${actor.name}: what the ${what} crosses was not checked (${rejectionText(error)}); the GM checks it`];}
}
// Vehicles under a counter that has just come down (saved position). The GM resolves those, as on the ground.
function vehiclesUnder(actor,token,state,mover={elevation:counterElevation(token),height:vehicleBodyHeight(token)}) {
  const shape=tokenPose(token),corners=counterCorners(shape.pose,shape.length,shape.width);
  return vehiclesNear(token,state).filter(other=>!other.airborne&&!findContact(state.collisionContacts,actor.uuid,other.document.actor.uuid)&&overlaps(corners,counterCorners(other.pose,other.length,other.width))&&heightsMeet(mover,{elevation:other.elevation??0,...other.fall},other.height))
    .map(other=>`${actor.name} comes down on ${other.name}; the GM resolves it with the collision control, with that counter targeted`);
}
// A fall's end: the ground, and everyone and everything under the counter, count from here. `fall` was the saved
// record; a landing that is not wheels down leaves the road and terrain under it to the GM, as a roll does.
async function fallLanding(actor,token,fall,state,speed) {
  const at=tokenPose(token).pose,path=[at,{...at}],body={dropFeet:fall.heightInches*15,feetAt:()=>0},outcome={},plain=!fall.drop||dropLanding(fall,fall.drop).plain;
  // What is under the counter as it comes straight down was swept by no move, so it is checked here at each foot of
  // the drop and at the ground itself: vehicles, people, and walls or obstacles.
  // Only the descent since its last move in the air, which swept its path down to the height it ended at
  // (`fallSwept`, saved by that move). With none saved for this fall, the whole drop.
  const swept=actor.system.turnState?.fallSwept,top=swept&&Number.isFinite(swept.feet)&&swept.stamp>=phaseStamp(fall.departure,activeRuleset(state))?Math.max(0,Math.min(body.dropFeet,swept.feet)):body.dropFeet;
  // The landing lowered the counter toward the ground it fell to (its mark names this fall and how far): the drop is
  // measured from where it was.
  const from=counterElevation(token)+landedFeet(token,fall);
  const descent=[...Array.from({length:Math.ceil(top)},(_,index)=>top-index),0],above=feet=>({...fallBody(token,body,1),elevation:from,feet});
  const reports=[...new Set(descent.flatMap(feet=>vehiclesUnder(actor,token,state,above(feet))))],meets=person=>descent.some(feet=>heightsMeet(above(feet),{elevation:counterElevation(person),feet:climbedFeet(person)},PERSON_HEIGHT_FT));
  // A wall or obstacle is left to the GM like any other. One at the elevation the counter landed at is met as
  // ground contact below, and the collision controls offer it.
  try {
    const shape=tokenPose(token),corners=counterCorners(shape.pose,shape.length,shape.width),{solids}=solidRegions(token,shape.scale),level=new Set(terrainRegionSources(token.parent,token).map(source=>source.id));
    for(const {region,range} of solids) {
      if(level.has(region.id)||findContact(state.collisionContacts,actor.uuid,regionReference(token.parent.id,region.id))||!polygonsOverlapInterior(corners,region.points))continue;
      let known=false,unknown=false;
      for(const feet of descent){const meet=heightMeetsRange(above(feet),range);if(meet===true)known=true;else if(meet===null)unknown=true;}
      // The collision controls offer Regions at the elevation the counter landed at, and this one is not.
      if(known)reports.push(`${actor.name}, ${region.name||region.id}: the vehicle came down onto it. It is not at the elevation the counter landed at, so the collision controls do not offer it: the GM applies the collision, or sets the counter's elevation within the Region's range and uses the controls`);
      else if(unknown)reports.push(`${actor.name}, ${region.name||region.id}: the vehicle came down over it, and it has no height saved; the GM decides whether it is hit`);
    }
  } catch(error){reports.push(`${actor.name}: what it came down onto was not checked (${rejectionText(error)}); the GM checks it`);}
  if(plain)reports.push(...await processZones(actor,token,path,state,outcome,{arrival:true,meets}));
  else {
    const met=pedestriansMet(actor,token,path,state,true,meets);reports.push(...met.notes);
    for(const event of met.events)reports.push(...await strikePedestrian(actor,token,event,state,{speed,heading:travelHeadingOf(at,speed),hazard:false,down:true}));
    const geometry=tokenPose(token),fields=roadZones(token.parent,geometry.scale,state,{token}).filter(zone=>zoneContact([at],geometry.length,geometry.width,zone)).map(zone=>roadNames[zone.data.kind]);
    const terrain=planTerrainRegions(actor,token,path,state,{tokenPose,arrival:true}).candidates.map(({contact})=>contact.region.name||contact.id);
    if(fields.length||terrain.length)reports.push(`${actor.name} did not land on its wheels; the GM resolves what is under it: ${[...new Set([...fields,...terrain])].join(", ")}`);
  }
  reports.push(...await settleSurfaceRegion(actor,token,{tokenPose,refresh:refreshHandlingEquipment,from:at,to:outcome.end??at,halted:outcome.halted??null}));
  return reports;
}
// Resolves one road-field contact at its entry pose. Marks the field consumed
// (a detonated mine) or records the contact for occupancy bookkeeping.
// A burning flame cloud around a vehicle (Compendium 1990 p. 79): one roll for each tire, which meets the wheel's
// shroud, then its hub, then the tire; then one roll for each armor facing, applied as a weapon hit there, so what a
// breached facing lets through goes inside. The cloud's fire modifier (p. 31) is applied once, on the weakest facing.
async function engulfVehicle(actor,effect,state,{control,heading,inherit,at,onLoss}) {
  const reports=[],tires=actor.system.tires.map(tire=>({...tire.toObject?.()??tire})),armorLeft=new Map(),changed=new Set();
  const layer=item=>{if(!armorLeft.has(item.id))armorLeft.set(item.id,{plastic:item.system.guardArmor?.value??0,metal:item.system.guardMetal?.value??0});return armorLeft.get(item.id);};
  for(const [index,tire] of tires.entries()) {
    if(tire.missing||!(tire.value>0))continue;
    const result=await roll(effect.engulf),amount=Math.max(0,result.total);
    const shroud=guardForTire(actor.items.contents,actor.system.tires,index),hub=hubForTire(actor.items.contents,actor.system.tires,index),fitted=[shroud,hub].filter(Boolean),covers=fitted.filter(item=>!item.system.guardFake);
    const through=throughWheelArmor(amount,covers.map(layer));
    // A decoy shroud or hub (Compendium 1990 p. 86) is lost to the flame that reaches it and stops none of it:
    // the shroud is outermost; a hub is reached only by what a real shroud let through.
    const reaches=item=>item===shroud?amount>0:hub===item&&(shroud&&!shroud.system.guardFake?through.tire>0:amount>0);
    const lost=fitted.filter(item=>item.system.guardFake&&layer(item).plastic>0&&reaches(item));
    lost.forEach(item=>{armorLeft.set(item.id,{plastic:0,metal:0});changed.add(item.id);});
    const stopped=[];
    covers.forEach((item,place)=>{const before=layer(item),after=through.layers[place];if(after.plastic!==before.plastic||after.metal!==before.metal){armorLeft.set(item.id,after);changed.add(item.id);stopped.push(item.system.kind==="wheelguard"?"shroud":"hub");}});
    const before=tire.value;tire.value=Math.max(0,before-through.tire);
    reports.push(`${actor.name}, tire ${index+1}: ${effect.label??"flame"} ${rollReport(effect.engulf,result)}${amount-through.tire?`, ${amount-through.tire} stopped by its ${stopped.join(" and ")}`:""}${lost.length?`, its decoy ${lost.map(item=>item.system.kind==="wheelguard"?"shroud":"hub").join(" and ")} destroyed`:""}; ${before-tire.value} damage`);
  }
  const scorched=tireFireChanges(actor.system,tires.flatMap((tire,index)=>tire.value<actor.system.tires[index].value?[index]:[]),{modifier:effect.fireModifier,expires:state.turn+(effect.burnDuration??0)},{bodyFire:false});
  const items=[...changed].map(id=>{const item=actor.items.get(id),left=armorLeft.get(id);return itemChange(id,{"system.guardArmor.value":left.plastic,...(item.system.kind==="wheelguard"||isMetalHub(item)?{"system.guardMetal.value":left.metal}:{}),"system.durability.value":left.plastic+left.metal>0?1:0});});
  reports.push(...await updateTires(actor,tires,state,heading,{control,onLoss,inherit,hit:{progress:null,items,value:{},effects:scorched}}));
  if(changed.size)await settleExternalWebs(actor);
  // Every facing is rolled first: the fire modifier goes on the weakest facing that takes damage.
  const burns=[];for(const side of bodyFacings(actor.system.design.body)){const result=await roll(effect.engulf);burns.push({side,result,amount:Math.max(0,result.total)});}
  const burned=burns.filter(burn=>burn.amount>0).map(burn=>burn.side),fireFace=burned.find(side=>cargoSideOpen(actor.items.contents,actor.system.design.body,side,state))??(burned.length?weakestFacing(actor.system.armor,burned):null);
  for(const {side,result,amount} of burns) {
    if(!amount){reports.push(`${side} ${effect.label??"flame"} ${rollReport(effect.engulf,result)}: no damage`);continue;}
    reports.push(`${side} ${effect.label??"flame"} ${rollReport(effect.engulf,result)}`,await damageVehicle(actor,{side,amount,weapon:true,flameCloud:true,controlAmount:0,...(side===fireFace?{fireModifier:effect.fireModifier,burnDuration:effect.burnDuration}:{}),travelHeading:heading,inherit,controlAt:at,onLoss},state));
  }
  return reports;
}
async function resolveRoadField(actor,token,field,state,path,controlAt,onLoss,headingOf=pose=>travelHeadingOf(pose,actor.system.speed),inheritAt=()=>true) {
  const {zone,mine,adjacent}=field,geometry=tokenPose(token),summaries=[],at=field.contact.pose;
  const checked=zone.data.checked??[];
  const stamp=phaseStamp(state);
  field.contacts=fieldContacts(zone.data.contacts);
  // An armed proximity fuse needs no die at a touch.
  const plate=spikePlate(zone.data.kind,zone.data.load);
  const fused=Boolean(field.fused),trigger=[...MINE_KINDS,"spikes"].includes(zone.data.kind)&&!plate&&!(fused&&!adjacent)?await roll("1d6"):null;
  const fieldEffect=spec=>zoneEffect(zone.data.kind,{...edition(state),roll:trigger?.total??6,adjacent,fused,solid:spec.tire==="solid",plasticCore:spec.tire===PLASTIC_CORE,truck:isOversizedBody(actor.system.design.body),load:zone.data.load});
  const wheelEffects=wheelSpecs(actor.system.design).map(fieldEffect),effect=wheelEffects[0];
  const tireStrike=wheelEffects.some((wheel,index)=>wheel.tireDamage!=="0"&&!actor.system.tires[index]?.missing);
  summaries.push(`${actor.name}, ${plate?SPIKE_PLATE_NAME:roadNames[zone.data.kind]}: ${adjacent?"adjacent":"direct"} contact${trigger?`; trigger ${rollReport("1d6",trigger)}${effect.consumed?", detonated":tireStrike?", tire strike":", no effect"}`:fused?`; proximity fuse${effect.consumed?", detonated":", no effect"}`:""}`);
  // The entry pose is the mine's detonation point and where own control, oil and heading are read.
  const detonation=mine&&effect.consumed?at:null,fieldControl=controlAt(at);
  // Whoever laid the field is credited with what it does (issue #590); a mine that goes off, with its queued hits below.
  if(!detonation&&(effect.consumed||effect.hazard||effect.engulf||tireStrike||effect.underbodyDamage!=="0"))noteStruck(zone.data.by,actor.uuid);
  // A detonating mine (p. 32) rolls all its damage first. One save then records the field as gone off, puts its vehicle hits at the head of the
  // queue and queues its burst; the hits then resolve at once, as recorded steps (resolveQueueHead). A failed save applies nothing and leaves
  // the field live; an interrupted hit, and those after it, resume at phase end, so nothing applies twice and the field never goes off again.
  if(detonation) {
    const key=mineFieldKey(token.parent,zone.drawing),hits=[];
    if(effect.tireDamage!=="0") {
      for(const {actor:other,tires,pose} of mineBlastTargets(token.parent,zone,{first:token,firstPose:detonation})) {
        const own=other.uuid===actor.uuid;
        for(const index of tires) {
          const tire=other.system.tires[index],damage=await roll(effect.tireDamage);
          summaries.push(`${other.name}, tire ${index+1}: ${rollReport(effect.tireDamage,damage)}; ${Math.min(damage.total,tire.value)} damage`);
          if(damage.total>0)hits.push({actorUuid:other.uuid,tire:index,wheelDamage:true,amount:damage.total,dice:damage.dice,controlAmount:0,mine:true,cause:"mine",travelHeading:own?headingOf(at):travelHeadingOf(pose,other.system.speed),...(own?{controlAt:at,inherit:inheritAt(at)}:{})});
        }
      }
    }
    if(effect.underbodyDamage!=="0") {
      const damage=await roll(effect.underbodyDamage);
      summaries.push(`underbody ${rollReport(effect.underbodyDamage,damage)}`);
      if(damage.total>0)hits.push({actorUuid:actor.uuid,side:"underbody",amount:damage.total,dice:damage.dice,fireModifier:effect.fireModifier,burnDuration:effect.burnDuration,...(effect.napalm?{napalm:true}:{}),travelHeading:headingOf(at),controlAt:at,inherit:inheritAt(at),mine:true,cause:"mine"});
    }
    const burst=effect.burst?await burstHits(token.parent,zone.pose,MINE_BURST_RADIUS,state,{vehiclePoses:{[token.id]:detonation},ignoreOriginVehicle:true,levels:zone.levels,formula:effect.burstDamage??"1d6",riders:Boolean(effect.burstRiders)}):{hits:[],reports:[]};
    // Whether the gone-off record persisted, read back from the stored encounter.
    // One recovery path for every write of the detonation, the first save included; each failure rethrows the same error with a sanitized
    // publicMessage. The counter is flagged spent before the save, and the save's outcome is three-state: confirmed or read back as landed
    // (the hits resolve at phase end and the counter is removed), read back as absent (nothing applied, the mark is cleared and the field
    // stays live), or unknown when the record cannot be read (the field stays inert until the GM reconciles; never taken as not saved).
    let saving=false,saved=false;
    try {
      if(hits.length) {
        // Only ahead of a queue head that has not started (no started mark or record), so no recorded hit changes key.
        if(state.hitStarted||(state.pending.length&&hasHitRecord(pendingHitKey(state)))){const text=`${actor.name}: the mines went off over a queued hit that has started; nothing was applied and the field stays live. Resolve that hit first.`;throw Object.assign(new Error(text),{publicMessage:text,mineStop:true});}
        await ensureHitStore();
      }
      if(!await markMineSpent(zone.drawing)){const text=`${actor.name}: the mines' counter could not be marked spent before their detonation was saved; nothing was applied and the field stays live.`;throw Object.assign(new Error(text),{publicMessage:text,mineStop:true});}
      noteQueued(zone.data.by,[...hits,...burst.hits]);
      state.pending.unshift(...hits);state.pending.push(...burst.hits);state.detonatedMines=[...(state.detonatedMines??[]),key];
      saving=true;await saveEncounter(state);saved=true;
      for(const _ of hits)await resolveQueueHead(state,summaries,hit=>hit.controlAt?{onLoss}:{});
    } catch(error) {
      const outcome=saved?"landed":saving?goneOffRecord(state,key):"absent";
      if(outcome==="absent") {
        const cleared=await clearMineSpent(zone.drawing);
        if(!error.mineStop)error.message=`${actor.name}: the mines' detonation could not be recorded (${error.message}); nothing was applied and the field stays live.`;
        if(!cleared)error.message+=` Its counter's spent mark could not be cleared, so it stays inert until the GM re-arms it (${REARM_MINE}).`;
        error.publicMessage??=`${actor.name}: the mines' detonation could not be recorded; nothing was applied${cleared?" and the field stays live":""}. The GM has the reason.`;
        throw error;
      }
      field.consumed=true;
      if(outcome==="unknown") {
        error.message=`${actor.name}: the mines' detonation save could not be read back (${error.message}). ${UNKNOWN_DETONATION}`;
        error.publicMessage=`${actor.name}: whether the mines went off could not be confirmed; the field stays inert until the GM checks it.`;
        throw error;
      }
      const removed=await removeMineCounter(token.parent,zone.drawing);
      error.publicMessage=`${actor.name}: the mine damage was interrupted; the rest of it resolves at phase end. ${error.publicMessage??"The GM has the reason."}`;
      error.message=`${actor.name}: the mine damage was interrupted (${error.message}); the rest of it resolves at phase end, without applying any part twice; ${removed}.`;
      throw error;
    }
    // The records of the hits just resolved are retired (no queued hit has started: checked above).
    if(hits.length)await clearHitRecords().catch(()=>{});
    summaries.push(...burst.reports);
  }
  if(tireStrike&&!detonation) {
    const prevTires=actor.system.tires.map(t=>t.value);
    summaries.push(...await damageTires(actor,effect.tireDamage,{wheelEffects,spikes:zone.data.kind==="spikes",control:fieldControl,heading:headingOf(at),inherit:inheritAt(at),onLoss}));
    // Burning oil can light the tires it scorched even where fireproof armor keeps its fire off the vehicle (Classic p. 31).
    if(!effect.tireFire&&effect.fireModifier){const lit=tireFireChanges(actor.system,actor.system.tires.flatMap((tire,index)=>tire.value<prevTires[index]?[index]:[]),{modifier:effect.fireModifier,expires:state.turn+(effect.burnDuration??0)},{bodyFire:false});if(Object.keys(lit).length)await actor.update(lit);}
    if(effect.tireFire) {
      const lit=tireFireChanges(actor.system,actor.system.tires.flatMap((tire,index)=>tire.value<prevTires[index]?[index]:[]),{modifier:effect.fireModifier,expires:state.turn+(effect.burnDuration??0)});
      if(Object.keys(lit).length) {
        await actor.update(lit);
        summaries.push(`${actor.name}: incendiary spikes fire modifier +${effect.fireModifier}${"system.turnState.tireFireEffects" in lit?" on the damaged tires":""} through turn ${state.turn+effect.burnDuration}`);
      } else if(actor.system.tires.some((tire,index)=>tire.value<prevTires[index])) {
        summaries.push(`${actor.name}: fireproof tires stop fire from incendiary spikes`);
      }
    }
  }
  if(effect.underbodyDamage!=="0"&&!detonation) {
    const damage=await roll(effect.underbodyDamage);
    summaries.push(`underbody ${rollReport(effect.underbodyDamage,damage)}`,await damageVehicle(actor,{side:"underbody",amount:damage.total,fireModifier:effect.fireModifier,burnDuration:effect.burnDuration,flamingOil:zone.data.kind==="burningOil",controlAmount:zone.data.kind==="burningOil"?0:undefined,travelHeading:headingOf(at),inherit:inheritAt(at),controlAt:at,onLoss},state));
  }
  if(effect.engulf&&!detonation)summaries.push(...await engulfVehicle(actor,effect,state,{control:fieldControl,heading:headingOf(at),inherit:inheritAt(at),at,onLoss}));
  // On snow tires a dropped ice patch is a D1 hazard (Catalog from Hell p. 85).
  const fieldHazard=snowPatchHazard(allTires(actor.system.design,"snowTire"),zone.data.kind,slickFieldHazard(wheelSpecs(actor.system.design).some(spec=>spec.slick),zone.data.kind,effect.hazard));
  if(fieldHazard&&!checked.includes(actor.uuid)&&path.length>1)summaries.push(await applyControl(actor,fieldHazard,2,state,headingOf(at),{road:false,onLoss,inherit:inheritAt(at)}));
  // A paint cloud does nothing to a vehicle with a paint-proof windshield (Compendium 1990 p. 90).
  if(effect.painted&&paintWindshieldFitted(actor.items.contents))summaries.push(`${actor.name}: paint-proof windshield; the paint cloud does nothing`);
  else if(effect.painted){await actor.update({"system.turnState.paintedUntil":Math.max(actor.system.turnState?.paintedUntil??0,state.turn+3),...(effect.glowing?{"system.turnState.glowing":true}:{})});summaries.push(`${actor.name}: ${effect.glowing?"glow paint":"paint"} coating recorded`);}
  if(effect.consumed){
    // Spikes that went off are recorded like a mine field, so a counter that cannot be removed stays spent.
    if(!mine)state.detonatedMines=[...(state.detonatedMines??[]),mineFieldKey(token.parent,zone.drawing)];
    summaries.push(await removeMineCounter(token.parent,zone.drawing,mine?"mine":"spike"));field.consumed=true;
    if(effect.cloud)summaries.push(...await placeChemicalMineCloud(token.parent,zone,effect.cloud,state));
    summaries.push(...await napalmMelt(token.parent,zone,state));
    // A spike counter left on the scene without its spent mark is held spent only by the encounter's record, so that
    // record is saved here and does not wait for the movement command's own save.
    if(!mine&&token.parent.drawings?.get?.(zone.drawing.id)&&zone.drawing.getFlag?.(ID,SPENT_MINE_FLAG)!==true) {
      try{await saveEncounter(state);}
      catch(error){gmNotice(`The spike counter [${zone.drawing.id}] went off but its record could not be saved (${rejectionText(error)}); remove the counter by hand.`);}
    }
    return summaries;
  }
  field.contacts=withFieldContact(field.contacts,actor.uuid,{kind:zone.data.kind,stamp});
  return summaries;
}

const HIDDEN_MOVER_MESSAGE="GM is resolving an action first.";
function participantHiddenFrom(other,state,user) {
  if(!other||!user||user.isGM||other.testUserPermission?.(user,"OWNER"))return false;
  const counters=encounterCounters(other,state);
  return counters.length>0&&counters.every(token=>token.hidden===true);
}
// Whether none of a participant's counters can be seen, for a preview planned from what its user sees.
function participantUnseen(other,state,user,sees) {
  if(!other||!sees||other.testUserPermission?.(user,"OWNER"))return false;
  const counters=encounterCounters(other,state);
  return counters.length>0&&!counters.some(sees.counter);
}
function redactHiddenOrderError(error,entries,mover) {
  if(!error||!["movement-order","movement-choice"].includes(error.code))return error;
  const [first]=entries.filter(other=>other.remaining>0&&movesBefore(other,mover))
    .sort((a,b)=>b.speed-a.speed||Number(Boolean(b.onFoot))-Number(Boolean(a.onFoot))||choiceRank(b)-choiceRank(a));
  if(!first?.hidden)return error;
  return Object.assign(new Error(HIDDEN_MOVER_MESSAGE),{code:error.code});
}
function movementOrderEntry(other,actor,state,user=null) {
  if(!other||other.uuid===actor.uuid||other.system.destroyed)return null;
  for(const record of ruleDocuments(other))validateRulesContext(record.system.rules);
  const hidden=participantHiddenFrom(other,state,user);
  const towedOrCarried=other.type==="vehicle"&&(Boolean(towingActorOf(other))||Boolean(carriedByActor(other)));
  const remaining=towedOrCarried?0:movementLeft(other,state);
  return {name:hidden?"":other.name,speed:towedOrCarried?0:movementSpeed(other),onFoot:other.type==="driver",remaining,...(other.type==="vehicle"?orderStanding(other,state):{}),...(hidden?{hidden:true}:{})};
}
// What decides who chooses when to move at equal speeds (Classic p. 8).
const orderStanding=(vehicle,state)=>({reflexes:driverReflexes(vehicle,vehicle.system.guidance?.senderId?guidanceOperator(vehicle,state):game.actors.get(controllerId(vehicle.system)),state),held:movementHeld(vehicle.system,state)});
const otherMovers=(actor,state,user=null)=>state.participants.map(uuid=>movementOrderEntry(foundry.utils.fromUuidSync(uuid),actor,state,user)).filter(Boolean);
// Refuses a vehicle's forced movement (a crash, a special maneuver's next stage) out of turn. Read at one moment.
function requireMovementOrder(actor,state,user=null) {
  const entries=otherMovers(actor,state,user),mover={speed:movementSpeed(actor),onFoot:false,...orderStanding(actor,state)};
  const early=movementOrderRefusal(entries,mover);
  if(early)throw redactHiddenOrderError(Object.assign(new Error(early.message),{code:early.code}),entries,mover);
}
// A driver with the better reflexes lets the others at the same speed go first, for the rest of this phase. The
// vehicle still owes its movement and may make it at any time.
async function holdMovement(actor,state) {
  if(actor.type!=="vehicle")throw new Error("Only a vehicle lets others at its speed go first.");
  const own={speed:movementSpeed(actor),onFoot:false,...orderStanding(actor,state)};
  if(own.held)return `${actor.name} has already let the others at its speed go first this phase.`;
  if(movementLeft(actor,state)<=0||!otherMovers(actor,state).some(other=>other.remaining>0&&choosesBefore(own,other)))throw new Error("No vehicle at this speed is waiting for this driver's choice.");
  await actor.update({"system.turnState.heldMove":holdKey(actor.system,state)});
  return `${actor.name} lets the others at ${own.speed} mph go first; its driver has the better reflexes. It still moves this phase, whenever it chooses.`;
}
// A driver holding priority at equal speed jumps back in before remaining lower-reflex vehicles at the same speed.
async function reclaimMovement(actor,state) {
  if(actor.type!=="vehicle")throw new Error("Only a vehicle can jump in on equal-speed movement priority.");
  const own={speed:movementSpeed(actor),onFoot:false,...orderStanding(actor,state)};
  if(!own.held)throw new Error("This vehicle is not currently holding its reflex priority.");
  if(movementLeft(actor,state)<=0||!canReclaimPriority(own,otherMovers(actor,state)))throw new Error("No lower-reflex vehicle at this speed can be pre-empted right now.");
  await actor.update({"system.turnState.heldMove":null});
  return `${actor.name} jumps in ahead of the other ${own.speed} mph vehicles (better reflexes).`;
}
// Deluxe 1985 p. 8: while secret speed choices are locked in Phase 1 before movement begins,
// movement and phase advancement wait for the GM to reveal them simultaneously.
function assertSpeedLocksRevealed(state) {
  if(deluxe(state)&&state?.active&&state.phase===1&&!state.movementStarted&&state.accStage?.turn===turnKey(state)&&Object.values(state.accStage?.locked??{}).some(Boolean)) {
    throw new Error("Reveal locked turn speeds before movement begins.");
  }
}
function isHiddenParticipant(actor,state) {
  if(!actor)return false;
  if(actor.hidden===true)return true;
  const counters=encounterCounters(actor,state);
  return counters.length>0&&counters.every(token=>token.hidden===true||token.isSecret===true);
}
function participantReport(actor,state,text) {
  if(!isHiddenParticipant(actor,state))return text;
  gmNotice(text);
  return {status:"complete",silent:true,text};
}
// Deluxe 1985 p. 8: start-of-turn secret speed selection and simultaneous reveal.
// Secret target speeds are kept in the GM-only store; shared state records only boolean locked markers.
async function lockSpeed(actor,payload,state,user) {
  if(!deluxe(state))throw new Error("Secret speed lock is used in Original (Deluxe 1985) encounters.");
  if(actor.type!=="vehicle")throw new Error("Only a vehicle can lock a turn speed.");
  if(state.phase!==1||state.movementStarted)throw new Error("Speed choices can only be locked in Phase 1 before movement begins.");
  const currentTurn=turnKey(state);
  if(state.accStage?.revealedTurn===currentTurn)throw new Error("Turn speeds have already been revealed.");
  const {speed}=prepareSpeedChange(actor,payload,state);
  await saveSecretSpeed(currentTurn,actor.uuid,{speed:speed.speed,pushPlant:Boolean(payload.pushPlant),byUserId:user?.id??""});
  await mutateEncounter(latest=>{
    if(!latest.active||latest.id!==state.id||latest.turn!==state.turn||latest.phase!==1||latest.movementStarted) {
      throw new Error("The speed-selection window has closed; refresh and try again.");
    }
    if(latest.accStage?.revealedTurn===currentTurn)throw new Error("Turn speeds have already been revealed.");
    const existing=latest.accStage?.turn===currentTurn&&latest.accStage.locked&&typeof latest.accStage.locked==="object"?latest.accStage.locked:{};
    latest.accStage={turn:currentTurn,open:true,locked:{...existing,[actor.uuid]:true}};
  });
  return participantReport(actor,state,`${actor.name} locked in a speed choice for Turn ${state.turn}.`);
}
async function revealSpeeds(user,payload) {
  requireGM(user);
  const state=encounter();
  if(!state.active||!deluxe(state))throw new Error("Simultaneous speed reveal is used in Original (Deluxe 1985) encounters.");
  if(payload.phase&&payload.phase!==phaseKey(state))throw new Error("The phase has changed; refresh before revealing speeds.");
  if(state.phase!==1||state.movementStarted)throw new Error("Speeds can only be revealed in Phase 1 before movement begins.");
  const currentTurn=turnKey(state);
  const lockedFlags=state.accStage?.turn===currentTurn&&state.accStage?.locked&&typeof state.accStage.locked==="object"?clone(state.accStage.locked):{};
  const lockedUuids=Object.keys(lockedFlags).filter(uuid=>Boolean(lockedFlags[uuid]));
  if(!lockedUuids.length) {
    await mutateEncounter(latest=>{
      if(!latest.active||latest.id!==state.id||latest.turn!==state.turn||latest.phase!==1||latest.movementStarted)return;
      latest.accStage={turn:currentTurn,open:false,revealedTurn:currentTurn,locked:{}};
    });
    await clearSecretSpeeds(currentTurn).catch(()=>{});
    return `Turn ${state.turn} speed selection closed with no speed changes.`;
  }
  const secretChoices=await readSecretSpeeds(currentTurn);
  const reports=[],hiddenReports=[],processed=[],failed=[];
  for(const uuid of lockedUuids) {
    const actor=await fromUuid(uuid);
    if(!actor||actor.type!=="vehicle"||actor.system.destroyed){processed.push(uuid);continue;}
    if(actor.system.turnState?.speedChangedTurn===currentTurn){processed.push(uuid);continue;}
    const hidden=isHiddenParticipant(actor,state);
    const choice=secretChoices[uuid];
    if(!choice||!Number.isFinite(choice.speed)) {
      (hidden?hiddenReports:failed).push(`${actor.name}: locked speed record is not in this GM browser's local store (lock cleared; vehicle keeps ${actor.system.speed} mph).`);
      processed.push(uuid);
      continue;
    }
    try {
      (hidden?hiddenReports:reports).push(await applyVehicleSpeedChange(actor,{speed:choice.speed,pushPlant:Boolean(choice.pushPlant)},state));
    } catch(error) {
      (hidden?hiddenReports:failed).push(`${actor.name}: ${rejectionText(error)} (lock cleared; vehicle keeps ${actor.system.speed} mph).`);
    }
    processed.push(uuid);
  }
  if(processed.length)await clearSecretSpeeds(currentTurn,processed).catch(()=>{});
  await mutateEncounter(latest=>{
    if(!latest.active||latest.id!==state.id||latest.turn!==state.turn||latest.phase!==1)return;
    const prev=latest.accStage?.turn===currentTurn&&latest.accStage.locked&&typeof latest.accStage.locked==="object"?{...latest.accStage.locked}:{};
    for(const uuid of processed)delete prev[uuid];
    const remaining=Object.keys(prev).filter(uuid=>Boolean(prev[uuid]));
    latest.accStage={
      turn:currentTurn,
      open:remaining.length>0,
      ...(remaining.length===0?{revealedTurn:currentTurn}:{}),
      locked:remaining.length?prev:{}
    };
  });
  if(hiddenReports.length)gmNotice(`Hidden simultaneous speed reveal (Turn ${state.turn}): ${hiddenReports.join(" ")}`);
  const combined=[...reports,...failed.map(msg=>`Failed to apply — ${msg}`)];
  return combined.length?`Simultaneous speed reveal (Turn ${state.turn}): ${combined.join(" ")}`:`Turn ${state.turn} speed selection closed with no speed changes.`;
}
async function togglePhaseStop(actor,payload,state,user) {
  if(!state.active)throw new Error("Phase stops can only be toggled during an active encounter.");
  if(!["driver","vehicle"].includes(actor?.type)||!state.participants.includes(actor.uuid))throw new Error("Choose an active encounter participant.");
  if(!user.isGM&&!actor.testUserPermission(user,"OWNER"))throw new Error("You must own this participant.");
  if(actor.system.destroyed)throw new Error("This vehicle is destroyed.");
  if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
  const phase=finite(payload.stopPhase,"Stop phase",{min:1,max:turnLength(state),integer:true});
  let pinned=false;
  await mutateEncounter(latest=>{
    if(!latest.active||phaseKey(latest)!==payload.phase||!latest.participants.includes(actor.uuid))throw new Error("The phase or participant changed; refresh and try again.");
    const stops=latest.phaseStops&&typeof latest.phaseStops==="object"?{...latest.phaseStops}:{};
    const key=String(phase),list=Array.isArray(stops[key])?[...stops[key]]:[];
    const idx=list.indexOf(actor.uuid);
    if(idx>=0){list.splice(idx,1);pinned=false;}
    else {list.push(actor.uuid);pinned=true;}
    if(list.length)stops[key]=list;else delete stops[key];
    latest.phaseStops=stops;
  });
  return participantReport(actor,state,pinned?`${actor.name} pinned a phase stop on Phase ${phase}.`:`${actor.name} cleared its phase stop on Phase ${phase}.`);
}
async function togglePriorityPause(user,payload) {
  requireGM(user);
  const state=encounter();
  if(!state.active)throw new Error("Priority pause can only be toggled during an active encounter.");
  if(payload.phase&&payload.phase!==phaseKey(state))throw new Error("The phase has changed; refresh before toggling priority pause.");
  let nextValue=false;
  await mutateEncounter(latest=>{
    if(!latest.active||latest.id!==state.id)throw new Error("The encounter changed; refresh and try again.");
    nextValue=typeof payload.enabled==="boolean"?payload.enabled:!Boolean(latest.priorityPause);
    latest.priorityPause=nextValue;
  });
  return nextValue?"GM enabled Priority Pause indicator (table pauses to confirm higher-reflex choices).":"GM switched to Auto-Flow.";
}
function assertAdvanceRecordsSupported(current) {
  const scenes=game.scenes?.contents??[canvas.scene].filter(Boolean),grenadeScenes=new Set((current.grenades??[]).map(grenade=>grenade.scene));
  const timed=person=>person.type==="driver"&&(person.system.health.value<=0||person.system.boarding?.encounter||person.system.personalOperation?.encounter||Object.values(person.system.personalEffects??{}).some(value=>value>0));
  for(const person of game.actors.filter(timed))assertSupportedRecord(person);
  // Refuse a malformed flight record before the phase applies any effect.
  for(const grenade of current.grenades??[])grenadeFlightCounters(grenade.flightCounters,grenade);
  for(const scene of scenes)for(const token of scene.tokens.contents)if(token.actor&&(scene.id===encounterSceneId(current)||grenadeScenes.has(scene.id)||timed(token.actor)))assertSupportedRecord(token.actor);
}
async function skipEmptyPhases(user,payload) {
  requireGM(user);
  let state=encounter();
  if(!state.active||(payload.phase&&payload.phase!==phaseKey(state)))throw new Error("The phase has changed; refresh before advancing.");
  const reports=[];
  const limit=turnLength(state);
  let steps=0;
  while(steps<limit) {
    state=encounter();
    if(!state.active)break;
    const beforePhase=state.phase,beforeTurn=state.turn;
    assertAdvanceRecordsSupported(state);
    const report=await advancePhase(user,{phase:phaseKey(state)});
    if(report)reports.push(report);
    steps++;
    const after=encounter();
    if(!after.active||after.turn!==beforeTurn||lastPhase(after))break;
    if(after.pendingSweeps?.length||after.pending?.length||after.grenades?.length||after.missiles?.length)break;
    if(Array.isArray(after.phaseStops?.[String(after.phase)])&&after.phaseStops[String(after.phase)].length)break;
    if(after.explosives?.some(e=>e&&e.trigger==="timer"&&e.detonatesAt===phaseStamp(after)))break;
    const participants=(await Promise.all(after.participants.map(uuid=>fromUuid(uuid)))).filter(Boolean);
    const hasMover=participants.some(actor=>actor&&!actor.system.destroyed&&movementLeft(actor,after)>0);
    if(hasMover)break;
    if(after.phase<=beforePhase)break;
  }
  const finalState=encounter();
  const prefix=steps>1?`Fast-forwarded ${steps} phases to Turn ${finalState.turn}, Phase ${finalState.phase}. `:"";
  return `${prefix}${reports.join(" ")}`.trim();
}
function verifyMoveParticipants(actor,readSet,user=readSet.user??null) {
  const current=encounter();
  if(phaseKey(current)!==phaseKey(readSet.state)||activeRuleset(current)!==activeRuleset(readSet.state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
  if(JSON.stringify(current.participants)!==JSON.stringify(readSet.state.participants))throw new Error("The encounter changed while checking movement order; preview again.");
  for(const read of readSet.records) {
    const other=foundry.utils.fromUuidSync(read.uuid)??null;
    if(other!==read.document)throw new Error(read.uuid===actor.uuid?"The acting vehicle changed; refresh and try again.":"Another participant changed while preparing movement; preview again.");
    const entry=movementOrderEntry(other,actor,current,user),same=entry===null?read.entry===null:read.entry!==null&&Object.keys(entry).length===Object.keys(read.entry).length&&Object.keys(entry).every(key=>Object.is(entry[key],read.entry[key]));
    if(!same)throw new Error("Another participant changed while preparing movement; preview again.");
  }
}
function ownMovementInputs(actor,state) {
  const savedLocal=copyMovementData(actor.system.turnState);
  if(!savedLocal||typeof savedLocal!=="object"||Array.isArray(savedLocal))throw new MovementDataRejection();
  const local=savedLocal.phase===phaseKey(state)?savedLocal:{...savedLocal,phase:phaseKey(state),spent:0,maneuvered:false,maneuver:0};
  const driver=vehicleDriver(actor,state),towingTrailer=coupledTrailerActor(actor);
  return copyMovementData({speed:actor.system.speed,body:sailingBody(actor.system),reversed:Boolean(actor.system.design.reversed),slick:!afloat(actor.system)&&wheelSpecs(actor.system.design).some(spec=>spec.slick),towing:Boolean(towingTrailer),trailerReady:Boolean(towingTrailer&&workingFoils(towingTrailer.system.design.body,towingTrailer.items.contents)),hitchArmor:towingTrailer?(actor.system.tow?.hitchArmor??actor.system.design?.hitchArmor??0):0,fifthWheelGuard:towingTrailer?(actor.system.tow?.fifthWheelGuard??actor.system.design?.fifthWheelGuard??0):0,local,conditions:chainedConditions(actor),items:actor.items.contents.map(item=>copyMovementItemData(item.toObject())),driverAvailable:drivingByComputer(actor,state)||Boolean(driver&&driver.system.health.value>=2),driverBusy:Boolean(driver?.system.boarding?.encounter),driverBlinded:driverBlind(actor,state,driver),substituteRefusal:driver?substituteManeuverRefusal(actor.system,driver.system,state):null,substituteDifficulty:substituteDifficulty(actor.system,true),wheelDisabled:wheelDisabled(actor),reflexes:orderStanding(actor,state).reflexes});
}
function verifyOwnMovement(actor,readSet) {
  for(const record of ruleDocuments(actor))validateRulesContext(record.system.rules);
  if(!sameMovementData(ownMovementInputs(actor,readSet.state),readSet.expected))throw new Error("This vehicle changed while preparing movement; preview again.");
}
// The vehicle's own counter for scene rules read outside a move command: a
// token actor's token, otherwise its one linked counter across all scenes
// (getActiveTokens would see only the viewed canvas). Unlinked copies of the
// base actor are never it. More than one linked counter, in any scenes, is
// ambiguous and refused when any of them is in water, so the viewed scene
// never decides which is real. When none is, the water rules have nothing to
// apply whichever is real, so there is no counter to choose (null).
export const AMBIGUOUS_COUNTER="This vehicle has more than one linked counter across the scenes; remove the extra counter so its position is unambiguous.";
// Every counter of a vehicle: an unlinked counter's own token, or each linked
// counter on every scene.
function vehicleCounters(actor) {
  if(actor.isToken)return actor.token?[actor.token]:[];
  const scenes=game.scenes?.contents??[canvas.scene].filter(Boolean);
  return scenes.flatMap(scene=>(scene?.tokens?.contents??[]).filter(token=>token.actorLink&&(token.actorId===actor.id||token.actor===actor)));
}
// Drowning out between encounters (Classic p. 24, applying Sacha's ruling of
// 2026-12-23 outside an encounter): when a drowned vehicle's counter is moved,
// the active GM settles it on the one queue (settleDrowningOutside). A vehicle
// in an active encounter is left to its end of turn. Only the active GM acts,
// and the state is read again when the task runs, so several clients seeing
// one move, or a counter moved back and forth, roll at most once per exit.
const COUNTER_PLACE=["x","y","elevation","level","width","height","rotation"];
function drowningCounterMoved(token,changes) {
  if(!primaryGM()||!COUNTER_PLACE.some(key=>Object.hasOwn(changes??{},key)))return;
  const actor=token?.actor;
  if(actor?.type!=="vehicle"||!actor.items?.some?.(item=>plantDrowned(item)))return;
  serialGM(async()=>{
    const state=encounter();
    if(state?.active&&state.participants?.includes(actor.uuid))return;
    const lines=await settleDrowningOutside(actor,{counters:()=>vehicleCounters(actor),water:counter=>vehicleWater(counter,{tokenPose}),stamp:`moved:${token.uuid}:${game.time?.worldTime??""}`,roll});
    if(lines.length)await ChatMessage.create({content:resultCard(lines,{variant:"service",escape})});
  }).catch(error=>{ui.notifications?.error(error.message);console.error("Ballistic Asphalt drowning after a move",error);});
}
// The end of the turn on a steep road (#28; Dueltrack 1986 p. 35): the vehicle's speed after every other end-of-turn
// change goes into the same update. A vehicle with no single readable counter is left alone.
function slopeEndTurn(actor,update) {
  const speed=update["system.speed"]??actor.system.speed;
  if(!speed)return [];
  let token,slope;
  try{token=encounterCounter(actor);slope=token?vehicleSlope(token,{tokenPose}):null;}catch{return [];}
  if(!slope)return [];
  const names=slope.regions.map(region=>region.name).join(", ");
  if(!worldPublications().has(SLOPE_SOURCE.publication))return [`${actor.name}: the steep road ${names} does not change speed, because this world does not allow its publication.`];
  if(slope.conflict)return [`${actor.name}: the steep roads ${names} disagree, so the GM settles the speed change.`];
  const result=slopeSpeed(speed,slope,tokenPose(token).pose.rotation);
  if(!result.change)return [];
  update["system.speed"]=result.speed;
  return [`${actor.name}: ${result.grade==="down"?"descending":"climbing"} the steep road ${names}, ${result.change>0?"gains":"loses"} ${Math.abs(result.change)} mph, to ${Math.abs(result.speed)} mph${result.speed<0?" in reverse":""}.`];
}
function encounterCounter(actor) {
  if(actor.isToken)return actor.token??null;
  const scenes=game.scenes?.contents??[canvas.scene].filter(Boolean);
  const linked=scenes.flatMap(scene=>(scene?.tokens?.contents??[]).filter(token=>token.actorLink&&(token.actorId===actor.id||token.actor===actor)));
  if(linked.length>1) {
    if(linked.every(token=>!vehicleWater(token,{tokenPose}).length))return null;
    throw new Error(AMBIGUOUS_COUNTER);
  }
  return linked[0]??null;
}
// Names of the water Regions the token's saved counter is in, for sheet notes;
// unreadable scenes give none (the services check again on each command).
export function vehicleWaterNames(token) {
  if(isWaterBody(sailingBody(token?.actor?.system)))return [];
  try{return token?vehicleWater(token,{tokenPose}).map(region=>region.name):[];}catch{return [];}
}
// The takeoff form's default angle: the ramp marker under the counter's
// centre, read as the takeoff reads it, or "" with none, markers of different
// angles, or an unreadable scene (Sacha, 2026-12-23, issue #207). The GM may
// edit it; the takeoff uses the value sent.
export function takeoffMarkerAngle(token) {
  try{const ramp=token?rampUnder(token,{tokenPose}):null;return ramp&&!ramp.conflict&&ramp.angle!=null?ramp.angle:"";}catch{return "";}
}
// Whether a participant has finished the movement it has in this phase (one with none has).
const movedThisPhase=(actor,state)=>{
  if(actor.type==="driver")return pedestrianMovedOn(actor,state)||movementLeft(actor,state)<=1e-8;
  if(towingActorOf(actor)||carriedByActor(actor))return true;
  const {turnState={},speed}=actor.system;
  const allowance=vehicleAllowance(actor,state,speed);
  return (turnState.phase===phaseKey(state)?turnState.spent??0:0)>=allowance-1e-8;
};
// The other vehicles' counters on the scene, for contact: saved shape and elevation, and how high one falling is now.
// A towing vehicle and its coupled trailer move as one linked rig and do not block each other as obstacles.
function vehiclesNear(token,state,sees=null) {
  const partnerUuid=(coupledTrailerActor(token.actor)??towingActorOf(token.actor))?.uuid??null;
  return token.parent.tokens.contents.filter(other=>other.id!==token.id&&other.actor?.type==="vehicle"&&other.actor.uuid!==partnerUuid&&!carriedByActor(other.actor)&&(!sees||sees.counter(other))).map(other=>{
    const elevation=counterElevation(other),{turnState={},speed}=other.actor.system;
    let falling;try{falling=readFalling(turnState.falling,edition(state));}catch{throw new Error(`${other.actor.name}'s saved fall record is unsupported; the GM reviews it before any counter moves past it.`);}
    const allowance=falling?vehicleAllowance(other.actor,state,speed):0,moved=falling&&allowance>0&&turnState.phase===phaseKey(state)?Math.min(1,(turnState.spent??0)/allowance):0;
    // One in a jump is as high as its arc puts it; where the arc is not known it is passed under, as before.
    // A Catalog jump is as high as its phases have left it, above the ground it will land on.
    let aloft=null,drop=0;if(counterInFlight(other)){try{const flight=readAirborne(turnState.airborne,edition(state));if(isCatalogFlight(flight)){aloft=catalogHeightFeet(flight,phaseStamp(state),movedThisPhase(other.actor,state));drop=catalogDropFeet(flight);}else aloft=flight?jumpHeightFeet(flight,flight.flownInches):null;}catch{aloft=null;}}
    return {document:other,...tokenPose(other),name:other.name??other.actor.name,height:vehicleBodyHeight(other),...(elevation?{elevation}:{}),...(counterInFlight(other)?(aloft===null?{airborne:true}:{fall:{dropFeet:drop,feet:aloft}}):!falling&&turnState.heli?.airborne?{fall:{dropFeet:0,feet:Math.max(0,Number(turnState.heli.altitude??0))*15}}:{}),
      ...(falling?{fall:{dropFeet:falling.heightInches*15,feet:fallHeightFeet(falling.heightInches,phaseStamp(state)-phaseStamp(falling.departure,activeRuleset(state))+moved,edition(state))}}:{})};
  });
}
// The first of them a divided move runs into, or null.
const vehicleInWay=(token,travel,state)=>{const {length,width}=tokenPose(token);return vehicleMet(travel,{length,width,elevation:counterElevation(token),height:vehicleBodyHeight(token)},vehiclesNear(token,state));};
function movementObstacles(token,geometry,state,sees=null) {
  const contacts=readContacts(encounter().collisionContacts);
  return vehiclesNear(token,state,sees).map(({document,...other})=>{
    const row=contacts.find(record=>record.tokens.includes(token.uuid)&&record.tokens.includes(document.uuid));
    if(!row?.impact||row.actors[row.tokens.indexOf(token.uuid)]!==token.actor.uuid||row.actors[row.tokens.indexOf(document.uuid)]!==document.actor.uuid||row.status!=="applied"||!countersTouch(geometry,other)||isNewBlow(row,token,geometry,other))return other;
    const a=row.tokens[0]===token.uuid,{mover,type,sideA,sideB,finish,push,over}=row.impact,side=a?sideB:sideA;
    const current=row.turn===state.turn&&row.phase===state.phase&&mover===(a?"A":"B");
    return {...other,episode:{token:document.uuid,type,side,finish:current&&finish,push:current&&push,...(current&&push?{pivot:row.impact.pivot??defaultPivot(geometry,other,type,side)}:{}),over:over===(a?"B":"A")}};
  });
}

// Both endpoints must be legal before either counter moves. Do not push
// through a third vehicle or a solid Region to make room for the rammer.
// `sees` (previewSight) plans a player's preview: only what they can see stops the push, and Foundry's own check waits for the move.
function planPushes(token,pushes,state,sees=null) {
  if(!pushes?.length)return [];
  if(pushes.length>1)throw new Error("Resolve one push at a time. Shorten the move to the next contact.");
  return pushes.map(({token:id,end,path=[]})=>{
    const other=token.parent.tokens.contents.find(t=>t.uuid===id);
    if(!other)throw new Error("The counter being pushed has left the scene.");
    const source=readTokenGeometry(other),shape=tokenPose(other,source),projection=captureTokenPosition(other,shape);
    const {patch,preview}=projectTokenPosition(end,projection);
    verifyTokenPosition(other,end,projection,patch);
    if(!sees)verifyNativeTokenMovement(other,patch);
    // Every stretch between two of its poses is swept as well, so nothing small is passed over.
    const ground=[...path,preview].flatMap((pose,index)=>sweptPoses(path[index-1]??shape.pose,pose));
    const met=vehicleMet({ground},shape,vehiclesNear(other,state,sees).filter(candidate=>candidate.document.uuid!==token.uuid));
    if(met)throw new Error("The push reaches "+met.name+". Position the counters there and resolve that pair first.");
    // A push starts clear of the obstacle. Sweep every surviving section
    // rather than selecting a section in contact at the starting pose.
    const entries=collisionRegionSources(other.parent,other).filter(entry=>FIXED_OBSTACLE_KINDS.includes(entry.terrain?.kind)&&(!sees||sees.region(other.parent.regions?.get(entry.id))));
    const {regions,unsupported:[problem]}=sceneTerrainRegions(entries,shape.scale);
    if(problem)throw new Error(`${problem.name}: ${problem.reason}`);
    for(const obstacle of regions) {
      // As in ordinary travel, a counter can fit exactly between the lips.
      const reaches=pose=>obstacle.section===undefined?counterTouchesPolygon({...shape,pose},obstacle.points):
        polygonsOverlapInterior(counterCorners(pose,shape.length,shape.width),obstacle.points);
      if(ground.some(reaches))throw new Error("The push reaches "+obstacle.name+". Resolve that contact before moving farther.");
    }
    return {other,source,patch,preview};
  });
}
// Players are not shown Walls, so of the edges only those this vehicle is already over are known to them.
function edgesSeen(support,sees) {
  if(!support||!sees)return support;
  const known=Object.values(support.off),edges=support.edges.filter(edge=>known.includes(edge.id));
  return edges.length?{...support,edges}:null;
}
// `sees` leaves out what one user may not see (previewSight); a move is always checked against everything.
function movementSceneInputs(token,geometry,state,sees=null) {
  // Terrain Regions (#13) are admitted as their saved shapes and terrain flags,
  // so a Region edited during preparation refuses the move like a Drawing edit.
  // The scene's unmarked-ground setting (#245) is admitted the same way.
  return copyMovementData({unmarkedGround:sceneUnmarkedGround(token.parent),atlasAllowed:atlasTerrainAllowed(),zones:roadZones(token.parent,geometry.scale,state,{token,sees}).map(zone=>({pose:zone.pose,length:zone.length,width:zone.width,kind:zone.data.kind,...(zone.data.dry?{dry:zone.data.dry}:{}),...(layerSpared(zone.data,token.actor?.uuid)?{flush:true}:{})})),terrainRegions:terrainRegionSources(token.parent,token).filter(source=>source.terrain!==undefined&&source.terrain!==null&&(!sees||sees.region(token.parent.regions?.get(source.id)))),obstacles:movementObstacles(token,geometry,state,sees),
    // The scene's edges (#37): from where this move goes over one, the vehicle is falling.
    ...(support=>support?{support}:{})(token.actor?.type==="vehicle"?edgesSeen(edgeSupport(token.actor,token,geometry.scale),sees):null),...(counterElevation(token)?{elevation:counterElevation(token)}:{}),...(token.actor?.type==="vehicle"?{height:vehicleBodyHeight(token)}:{})});
}
function verifyMovementScene(token,geometry,readSet) {
  if(!sameMovementData(movementSceneInputs(token,geometry,readSet.state),readSet.expected))throw new Error("Scene movement inputs changed during preparation; preview again.");
}
// Separate live admission/snapshot gathering from pure calculation. The context
// retains document references for the existing adapter; it is not a durable plan.
export async function gatherVehicleMove(actor,payload,user,state=encounter(),{sees=null}={}) {
  owned(actor,user);
  validateEncounterRules(state.rules);for(const record of ruleDocuments(actor))validateRulesContext(record.system.rules);
  requireEncounter(actor,state);
  if(towingActorOf(actor))throw new Error("A coupled trailer moves with its towing vehicle and cannot move independently.");
  if(carriedByActor(actor))throw new Error("A vehicle carried aboard a trailer cannot move until unloaded.");
  if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
  if(["controlledSkid","controlledSwerve"].includes(payload.kind)&&isWaterBody(sailingBody(actor.system)))throw new Error("A craft on water cannot perform a controlled skid or swerve.");
  const orderState={active:true,rules:{...state.rules,...edition(state)},id:state.id,turn:state.turn,phase:state.phase,participants:[...state.participants],nightCombat:state.nightCombat===true},participantReadSet={state:orderState,user,records:[]};
  const token=await tokenFor(actor,payload.tokenUuid,user),sourceGeometry=readTokenGeometry(token),geometry=tokenPose(token,sourceGeometry),positionProjection=captureTokenPosition(token,geometry),participants=[];
  for(const uuid of orderState.participants) {
    const other=await fromUuid(uuid),entry=movementOrderEntry(other,actor,orderState,user);
    participantReadSet.records.push({uuid,document:other??null,entry:entry?{...entry}:null});
    if(entry&&!participantUnseen(other,orderState,user,sees))participants.push(entry);
  }
  const own=ownMovementInputs(actor,orderState),local=own.local,ownInputReadSet={state:orderState,expected:copyMovementData(own)};
  const sceneInputs=movementSceneInputs(token,geometry,orderState,sees),sceneInputReadSet={state:orderState,expected:copyMovementData(sceneInputs)};
  const snapshot={...edition(orderState),speed:own.speed,body:own.body,reversed:own.reversed,slick:own.slick,towing:own.towing,trailerReady:own.trailerReady,hitchArmor:own.hitchArmor,fifthWheelGuard:own.fifthWheelGuard,phase:orderState.phase,stamp:phaseStamp(orderState),local,geometry,conditions:own.conditions,items:own.items,participants,driverAvailable:own.driverAvailable,driverBusy:own.driverBusy,driverBlinded:own.driverBlinded,substituteRefusal:own.substituteRefusal,substituteDifficulty:own.substituteDifficulty,wheelDisabled:own.wheelDisabled,reflexes:own.reflexes,...sceneInputs};
  snapshot.positionProjection=positionProjection;
  return {token,geometry,local,snapshot,sourceGeometry,participantReadSet,ownInputReadSet,sceneInputReadSet};
}
export async function prepareVehicleMove(actor,payload,user,state=encounter()) {
  assertSpeedLocksRevealed(state);
  const {token,geometry,local,snapshot,sourceGeometry,participantReadSet,ownInputReadSet,sceneInputReadSet}=await gatherVehicleMove(actor,payload,user,state);
  verifyTokenGeometry(token,sourceGeometry);
  verifyMoveParticipants(actor,participantReadSet);
  verifyOwnMovement(actor,ownInputReadSet);
  verifyMovementScene(token,geometry,sceneInputReadSet);
  let plan;
  try{plan=planVehicleMove(snapshot,payload);}
  catch(error){throw redactHiddenOrderError(error,snapshot.participants,{speed:Math.abs(snapshot.speed),onFoot:false,...orderStanding(actor,state)});}
  verifyTokenPosition(token,plan.continuousPreview,snapshot.positionProjection,plan.tokenPatch);
  verifyNativeTokenMovement(token,plan.tokenPatch);
  const pushing=planPushes(token,plan.pushes,state);
  return {token,geometry,local,sourceGeometry,participantReadSet,ownInputReadSet,sceneInputReadSet,...(pushing.length?{pushing}:{}),...plan};
}
export async function previewMove(actor, payload, user = game.user,{origin,isCurrent=()=>true}={}) {
  clearPreview();
  const generation=previewGeneration;
  const identity={actorUuid:actor.uuid,tokenUuid:payload.tokenUuid,sceneId:canvas.scene?.id,origin};
  setPreviewFeedback({...identity,status:"pending"});
  try {
    const prepared=await prepareVehicleMove(actor,payload,user);
    if(generation!==previewGeneration||!isCurrent())throw new Error("Movement preview was superseded or the scene changed; preview again.");
    // Admission can have changed during asynchronous UUID resolution.
    owned(actor,user);const state=encounter();requireEncounter(actor,state);validateEncounterRules(state.rules);
    for(const record of ruleDocuments(actor))validateRulesContext(record.system.rules);
    if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
    if(!prepared.token.testUserPermission(user,"OWNER"))throw new Error("Select this vehicle's owned scene token first.");
    verifyTokenGeometry(prepared.token,prepared.sourceGeometry);
    verifyMoveParticipants(actor,prepared.participantReadSet);
    verifyOwnMovement(actor,prepared.ownInputReadSet);
    verifyMovementScene(prepared.token,prepared.geometry,prepared.sceneInputReadSet);
    verifyNativeTokenMovement(prepared.token,prepared.tokenPatch);
    const {pedestrians,hazards}=previewHazards(actor,prepared,state,user);
    const result=drawVehicleMovePreview(prepared,{origin,hazards});
    setPreviewFeedback({...identity,sceneId:prepared.token.parent.id,tokenUuid:prepared.token.uuid,status:"ready",pose:Object.freeze({...result}),difficulty:prepared.difficulty,spent:prepared.spent.spent,allowance:prepared.spent.allowance,pedestrians,hazards});
    return result;
  } catch(error) {
    const message=error.message===HIDDEN_MOVER_MESSAGE?HIDDEN_MOVER_MESSAGE:error.code==="movement-order"?"Another participant must finish moving first.":error.code==="movement-choice"?"A vehicle at this speed whose driver has the better reflexes chooses first: it moves, or lets the others go first.":error.code==="movement-contact"?"Movement contacts another vehicle. Resolve the collision first.":error.message;
    if(generation===previewGeneration)setPreviewFeedback({...identity,status:"rejected",message});
    throw error;
  }
}
// Who the move would hit (#15) and the road fields under its path; a counter or field this user cannot see is named, and marked on the canvas, only for the GM.
function previewHazards(actor,prepared,state,user) {
  const sees=previewSight(user);
  const people=prepared.airborne&&!prepared.travel?.air?[]:peopleHit(actor,prepared.token,prepared.travel??{ground:prepared.path},state).filter(({pedestrian})=>!sees||sees.counter(pedestrian));
  const pedestrians=Object.freeze(people.map(({pedestrian})=>pedestrian.name??pedestrian.actor.name));
  const hazards=Object.freeze([...people.map(({pedestrian},index)=>{const {x,y}=tokenPose(pedestrian).pose;return Object.freeze({kind:"pedestrian",name:pedestrians[index],x,y});}),
    ...fieldsUnderPath(prepared.token,prepared.airborne&&!prepared.travel?.air?null:prepared.travel?prepared.travel.ground:prepared.path,state,user)]);
  return {pedestrians,hazards};
}
// What a player's preview may be planned from: counters (and so the movement order), road fields and Regions they can see.
const previewSight=user=>user.isGM?null:{
  counter:token=>!token.hidden&&token.object?.isVisible!==false,
  field:drawing=>!drawing?.hidden,
  region:region=>Boolean(region)&&availableTo(region,user,false)
};
/**
 * The Tactical Bar's preview (#950): the move planned from what this user can see and drawn for this client only.
 * It never refuses by throwing: the result carries `publicMessage`, which names nothing the user cannot see.
 * Returns null when a newer preview or an encounter change replaced it.
 */
export async function viewerMovePreview(actor,payload,user=game.user,{origin}={}) {
  clearPreview();
  const generation=previewGeneration,state=encounter(),sees=previewSight(user);
  const plan=(snapshot,planMove)=>runViewerSafePreview({snapshot,payload,viewer:user,exploratory:false,...(planMove?{planMove}:{})});
  let gathered;
  try{gathered=await gatherVehicleMove(actor,payload,user,state,{sees});}
  catch(error){return generation===previewGeneration?plan({},()=>{throw error;}):null;}
  if(generation!==previewGeneration)return null;
  const result=plan(gathered.snapshot,(snapshot,input)=>{
    try{return planVehicleMove(snapshot,input);}
    catch(error){
      // The planner's own reasons are safe to show unless they name a counter, whose name may be private.
      const names=[...snapshot.obstacles,...snapshot.participants].map(({name})=>name).filter(Boolean);
      if(!error.code&&!names.some(name=>error.message.includes(name)))error.publicMessage=error.message;
      throw error;
    }
  });
  if(!result.ok)return result;
  // The same admission as the move itself. Foundry's own endpoint check reads walls and Regions a player may not see, so
  // only the GM's preview reports it early; a player's move meets it on submission.
  try {
    verifyTokenPosition(gathered.token,result.plan.continuousPreview,gathered.snapshot.positionProjection,result.plan.tokenPatch);
    if(!sees)verifyNativeTokenMovement(gathered.token,result.plan.tokenPatch);
    planPushes(gathered.token,result.plan.pushes,state,sees);
  } catch(error) {
    return plan({},()=>{error.publicMessage=sees?"This move or its push cannot end there. Shorten it, or ask the GM to resolve the contact first.":error.message;throw error;});
  }
  const prepared={...gathered,...result.plan},{pedestrians,hazards}=previewHazards(actor,prepared,state,user);
  if(canvas.scene?.id===gathered.token.parent.id)drawVehicleMovePreview(prepared,{origin,hazards});
  return {...result,pose:result.plan.preview,difficulty:result.plan.difficulty,spent:result.plan.spent.spent,allowance:result.plan.spent.allowance,pedestrians,hazards};
}
// Synchronous canvas command submission, separate from snapshot/rule timing.
// This does not wait for GPU work or the next displayed browser frame.
// The drawing itself is sheets/movement-overlay.mjs, which also publishes the graphic as game.ballisticAsphalt.preview.
// `hazards` are the pins to mark: only what the previewing user may see.
export function drawVehicleMovePreview({token,geometry,preview:result,path=[],difficulty,spent},{origin,hazards=[]}={}) {
  const {scale,length,width}=geometry;
  if (canvas.scene?.id !== token.parent.id) throw new Error("View the token's scene to preview movement.");
  showMovementOverlay({sceneId:token.parent.id,scale,length,width,pose:{x:result.x,y:result.y,rotation:result.rotation},path:path.map(({x,y})=>({x,y})),
    hazards:hazards.map(({x,y})=>({x,y})),label:movementOverlayLabel({difficulty,spent:spent?.spent,allowance:spent?.allowance})},{origin});
  return result;
}
// The visible road fields the counter would overlap along `path` (poses in inches), for the preview's pins and
// readout. This marks what lies under the path; it does not decide what a field does, which the move itself
// resolves. A field the counter only touches (one it has just laid) is left out.
function fieldsUnderPath(token,path,state,user) {
  if(!path?.length)return [];
  try {
    const {scale,length,width}=tokenPose(token),samples=sampleMovementPath(path).map(pose=>counterCorners(pose,length-1e-6,width-1e-6));
    return roadZones(token.parent,scale,state,{token,sees:previewSight(user)}).filter(zone=>samples.some(corners=>overlaps(corners,counterCorners(zone.pose,zone.length,zone.width))))
      .map(zone=>Object.freeze({kind:"field",name:roadNames[zone.data.kind]??"road field",x:zone.pose.x,y:zone.pose.y}));
  } catch(error) {
    // The pins are advisory: a field that cannot be read is still met by the move itself.
    console.warn("Ballistic Asphalt movement preview: road fields were not marked",error);
    return [];
  }
}
export function clearPreview(reason="Scene, phase or record changed. Preview again.",{origin,status="invalidated"}={}) {
  if(origin!==undefined&&previewFeedback?.origin!==origin)return;
  previewGeneration++;clearMovementOverlay();
  if(previewFeedback)setPreviewFeedback({actorUuid:previewFeedback.actorUuid,tokenUuid:previewFeedback.tokenUuid,sceneId:previewFeedback.sceneId,origin:previewFeedback.origin,status,message:reason});
}

// `token` names the counter the control check is made for; without it the
// actor's first active counter is used.
// Another vehicle's flight, read for contact: only a valid flight record lets
// a counter pass over or under others. A malformed record fails closed: the
// move is refused until the GM reviews it.
function flightOf(actor) {
  const value=actor.system.turnState?.airborne;
  if(value===undefined||value===null)return null;
  try{return readAirborne(value,edition());}
  catch{throw new Error(`${actor.name}'s saved flight record is unsupported; the GM reviews it before any counter moves past it.`);}
}
// Whether this counter is in flight (an unbound record belongs to the first active counter).
// Flight-restricted actions only on the bound counter.
function requireFlightCounter(actor,token) {
  if(flightOf(actor)&&!counterInFlight(token))throw new Error("This flight belongs to another of this vehicle's counters; use that counter.");
}
function counterInFlight(token) {
  const actor=token?.actor;if(!actor)return false;
  const flight=flightOf(actor);if(!flight)return false;
  return flight.counter?flight.counter===token.uuid:encounterCounters(actor,encounter())[0]?.uuid===token.uuid;
}

// Field audit, inputs taken before the first roll: speed, handling, conditions, the crash it may replace, the driver (id, eligibility, skill),
// whether a sidecar is attached (a sidecar hazard is due only then) and the effective travel heading (given, else the counter's). applyControl adds oil at the event and working brake control.
const controlFacts=(state,heading,token)=>actor=>{const driver=vehicleDriver(actor,state),automatic=drivingByComputer(actor,state),able=automatic||driver?.system.health.value>=2;return {...boatCrashFacts(actor,state,designFor),...(isCycleBody(actor.system.design.body)?{cycle:true}:{}),...(stealthOn(actor,state)?{stealth:true}:{}),...(coupledTrailerActor(actor)?{towing:true}:{}),speed:actor.system.speed,handling:actor.system.handling,slick:wheelSpecs(actor.system.design).some(spec=>spec.slick),conditions:clone(chainedConditions(actor)),crash:clone(actor.system.turnState.crash??null),sidecar:sidecarAttached(actor),driver:automatic?"autopilot":driver?.id??null,able,skill:able&&!automatic?driverAbility(actor,driver).skill:0,heading:heading??headingOfTravel(actor,undefined,token)};};
// Whether the field lies under the counter at the pose. A field the counter's vehicle laid and has not been clear of
// counts only once the counter is in it, not while it lies flush against it.
const fieldUnder=(token,geometry,zone,pose)=>layerSpared(zone.data,token.actor?.uuid)?zoneContact([pose],geometry.length,geometry.width,zone,-LAID_FLUSH_INSET):zoneContact([pose],geometry.length,geometry.width,zone);
// Whether oil (or burning oil) lies under the counter, at `at` or its saved pose.
function oilAt(token,state,at=null) {
  if(!token)return false;
  const geometry=tokenPose(token);
  return roadZones(token.parent,geometry.scale,state,{token}).some(zone=>["oil","burningOil"].includes(zone.data.kind)&&fieldUnder(token,geometry,zone,at??geometry.pose));
}
// Whether an ice patch lies under the counter, at `at` or its saved pose (Compendium 1990, p. 79).
function iceAt(token,state,at=null) {
  if(!token)return false;
  const geometry=tokenPose(token);
  return roadZones(token.parent,geometry.scale,state,{token}).some(zone=>zone.data.kind==="ice"&&fieldUnder(token,geometry,zone,at??geometry.pose));
}
// The ice fact of a control check: recorded only when there is ice, so a check with none reads as it always did.
const iceFact=(token,state,at=null)=>iceAt(token,state,at)?{ice:true}:{};
// The flight's counter (bound, else the first active one); a missing bound counter stops the GM.
function flightCounter(actor) {
  const bound=actor.system.turnState?.airborne?.counter,tokens=encounterCounters(actor,encounter());
  if(!bound)return tokens[0];
  const token=tokens.find(entry=>entry.uuid===bound);
  if(!token)throw new Error(`${actor.name}'s flight belongs to a counter that is no longer on the scene; the GM reviews the flight.`);
  return token;
}
// The counter taking off: the one named, else the vehicle's only active
// counter. Without an entered angle, the ramp marker under it is read.
function takeoffRequest(actor,payload) {
  const tokens=encounterCounters(actor,encounter());
  let token=tokens[0]??null;
  if(payload.tokenUuid){token=tokens.find(entry=>entry.uuid===payload.tokenUuid);if(!token)throw new Error("Choose one of this vehicle's counters for the takeoff.");}
  else if(tokens.length>1)throw new Error("This vehicle has several counters; choose the one taking off.");
  return {counter:token?.uuid??null,ramp:token&&!angleEntered(payload)?rampUnder(token,{tokenPose}):null};
}
// Whether a landing request is a Catalog one: a Catalog flight is saved, or none is and the world uses those rules
// (which have no landing without a recorded takeoff).
const catalogLanding=actor=>actor.system.turnState?.airborne!=null?Boolean(catalogFlightOf(actor)):catalogJumpsOn();
// A fall saved under those rules (a flight with no climb), with no Classic fall recorded beside it.
const catalogFallSaved=actor=>{if(actor.system.turnState?.falling!=null)return false;try{return isCatalogFall(catalogFlightOf(actor));}catch{return false;}};
// The fall controls name the fall where the jump controls name the flight.
const landingOfFall=payload=>({...payload,flight:payload.fall??null});
// What a Catalog jump's landing reads and rolls with (catalog-jumps.mjs).
const catalogLandingDeps=(actor,counter,local,state)=>{
  const heading=headingOfTravel(actor,local.heading,counter??undefined);
  return {roll,pick:randomIndex,saveEncounter,encounter,counter,replace,refresh:refreshHandlingEquipment,travelHeading:heading,
    weight:()=>designFor(actor).weight,moved:()=>movedThisPhase(actor,state),
    water:()=>Boolean(counter&&vehicleWater(counter,{tokenPose}).length),
    // The edges it fell from that are still under the counter where it lands (Sacha's ruling of 2026-12-25).
    landed:record=>counter&&record.edges?landingEdges(actor,counter,record,{tokenPose}):{},
    // Askew: a crash is carrying it along a heading other than the one its counter points.
    askew:()=>{const travel=local.crash?.travelHeading;if(!Number.isFinite(travel))return false;const turn=Math.abs(((travel-heading)%360+540)%360-180);return turn>0.5;},
    facts:target=>clone({...controlFacts(state,heading,counter)(target),oil:counter?oilAt(counter,state):false,...(counter?iceFact(counter,state):{}),brakeControl:installedWorking(target.items.contents,"brakeControl"),...shockFact(target)}),
    control:(seen,difficulty,dice,{table,lost=false})=>controlOutcome(seen,difficulty,table,state,dice,{lost,design:actor.system.design}),
    detachTrailer:(target,crash,h)=>applyTable3Detach(target,crash,state,{reason:"Crash Table 3 jump landing",heading:h??heading}),
    spill:(met,dice)=>openBedSpill(actor,met,dice,false)};
};
// The landing of a jump under either rule set, or of a fall under the Catalog From Hell rules, and then the ground
// where the counter came down.
async function landCatalogFlight(actor,payload,local,state) {
  // The flight's counter, read before the landing; its ground is resolved after.
  const counter=flightOf(actor)?flightCounter(actor):null;
  await settleFlightReach(actor);
  // A Catalog flight's own edges, read before the landing removes it.
  let catalog=null;try{catalog=catalogFlightOf(actor);}catch{}
  const report=catalogLanding(actor)?await resolveCatalogLanding(actor,payload,state,catalogLandingDeps(actor,counter,local,state)):await resolveJumpLanding(actor,payload,state,landingRules(state,headingOfTravel(actor,local.heading)));
  if(!counter||flightOf(actor))return report;
  let ground;
  try {
    const at=tokenPose(counter).pose,zoneOutcome={};
    // Arriving from the air is a contact, as by movement.
    ground=[...vehiclesUnder(actor,counter,state),...await processZones(actor,counter,[at,{...at}],state,zoneOutcome,{arrival:true}),...await settleSurfaceRegion(actor,counter,{tokenPose,refresh:refreshHandlingEquipment,from:at,to:zoneOutcome.end??at,halted:zoneOutcome.halted??null})];
    const behind=edgesBehind(actor);
    if(behind.length)ground.push(`${actor.name}: part of it is still over the edge it fell from (Wall ${behind.join(", ")}). It stays where it landed, and that edge is ignored until it has driven clear of it`);
    // Another edge under it where it came down: under the Catalog rules it may go straight over that one.
    if(catalog)ground.push(...await settleLandingEdges(actor,counter,{tokenPose,state,ignore:catalog.edges??[]}));
  } catch(failure) {throw new Error(`${report}. The landing is saved, but resolving the ground where it landed failed (${failure?.message??failure}); the GM resolves the road fields and terrain under the counter.`);}
  return ground.length?`${report}; ${ground.join("; ")}`:report;
}
// What an overloaded open bed carries, for a recorded jump landing's fact check. Left out otherwise so saved
// landings for other vehicles keep the same shape.
const bedSpillFact=actor=>{
  const design=actor.system.design;
  if(!isTruckBody(design?.body)||design?.bed!=="open")return {};
  const over=designFor(actor).bedOverload??0;
  if(!spillChance(over))return {};
  return {openBed:{over,cargo:actor.items.contents.filter(insideCargo).map(item=>({id:item.id,spaces:cargoSpacesOf(item)}))}};
};
// What a jump landing reads before its write (jumping.mjs), deep-copied.
const landingRules=(state,heading)=>({
  roll,refresh:refreshHandlingEquipment,
  facts:actor=>{const token=flightCounter(actor);return clone({...controlFacts(state,heading,token)(actor),oil:oilAt(token,state),...iceFact(token,state),brakeControl:installedWorking(actor.items.contents,"brakeControl"),...shockFact(actor),...bedSpillFact(actor),tires:JSON.parse(JSON.stringify(actor.system.tires)),tire:tireFact(actor.system.design,spec=>spec.tire??null),handlingClass:actor.system.handlingClass,tireOptions:tireOptions(actor),participant:Boolean(state.active&&state.participants.includes(actor.uuid))});},
  // From the facts' tires.
  tireEvents:(actor,tires,facts)=>tireLossEvents(facts.tires,tires,tireOptions(actor)),
  control:(seen,difficulty,dice)=>controlOutcome(seen,difficulty,2,state,dice),
  spill:(actor,met,dice,dropped)=>openBedSpill(actor,met,dice,false,{dropped}),
  hazard:(actor,difficulty)=>state.active?hazardRecord(actor.system.turnState,phaseKey(state),difficulty):null,
  detachTrailer:(target,crash,h)=>applyTable3Detach(target,crash,state,{reason:"Crash Table 3 jump landing",heading:h}),
  wheelLoss:(seen,dice)=>wheelLossCrash(seen,state,dice)
});
// The road conditions a control check reads, with a mark when working tire chains are fitted (Catalog from Hell
// p. 89): the mark is read by the weather difficulty and never saved with the conditions.
// Snow tires (p. 85) are marked the same way.
const chainedConditions=actor=>{const chains=tireChainsFitted(actor.items.contents),snowTires=allTires(actor.system.design,"snowTire");
  return chains||snowTires?{...(actor.system.conditions?.toObject?.()??actor.system.conditions),...(chains?{chains:true}:{}),...(snowTires?{snowTires:true}:{})}:actor.system.conditions;};
// Working heavy-duty shock absorbers, as a control check's fact. Left out when there are none, so a check begun
// before they existed reads the same facts.
const shockFact=actor=>({
  ...(heavyShocksFitted(actor.items.contents)?{shocks:true}:{}),
  ...(keelActive(actor.system)?{externalKeel:true}:{})
});
// The end of a turn for a person's pack batteries (2035 Catalog p. 33). One worn and alight does its wearer 1 damage.
// Then each battery struck this turn has its 1 chance in 6 of catching fire, once for each hit that struck it.
async function packBatteryTurn(person,state) {
  const reports=[],batteries=person.items.filter(packBatteryItem);
  const burning=wornPackBattery(person);
  if(burning?.system.packBurning===true&&person.system.medical?.dead!==true)reports.push(`${burning.name}, worn and on fire: ${await injurePerson(person,PACK_BATTERY.burn,state,{cause:"burning tripod battery"})}`);
  for(const battery of batteries.filter(item=>(item.system.fireChecks??0)>0)) {
    // Checks left from another turn or encounter are cleared without a roll.
    const due=batteryFireChecks(battery,turnKey(state));
    if(!due){await confirmedWrite(()=>battery.update({"system.fireChecks":0,"system.fireTurn":""}),()=>(battery.system.fireChecks??0)===0);continue;}
    // One already alight has nothing to roll for.
    if(battery.system.packBurning===true){await confirmedWrite(()=>battery.update({"system.fireChecks":0,"system.fireTurn":""}),()=>(battery.system.fireChecks??0)===0);continue;}
    const dice=[];let alight=false;
    for(let check=0;check<due&&!alight;check++){const die=(await roll("1d6")).total;dice.push(die);alight=batteryIgnites(die);}
    const patch={"system.fireChecks":0,"system.fireTurn":"",...(alight?{"system.packBurning":true}:{})};
    const saved=await confirmedWrite(()=>battery.update(patch),()=>(battery.system.fireChecks??0)===0&&(!alight||battery.system.packBurning===true));
    reports.push(`${person.name}: ${battery.name} was struck this turn, 1d6 = ${dice.join(", ")}: ${alight?"it catches fire":"no fire"}${saved.saved?"":"; that could not be saved, and the GM records it"}.`);
  }
  return reports;
}
// An overloaded open bed at a hard maneuver or hazard (Compendium 1990 p. 61): the die, and the two dice of spaces
// that stay when the load goes. The dice are the step's own, so a retry replays them; what falls is marked dropped
// in the same write as the control check. Braking is not a maneuver for this. `met` is the difficulty the check was
// made at, with what the road, the weather and the equipment did to it.
async function openBedSpill(actor,met,dice,braking,{dropped=null}={}) {
  const design=actor.system.design;
  if(isSemiFlatbed(design.body))return semiFlatbedSpillCheck(actor,met,dice,braking,{dropped,designFor,insideCargo,cargoSpacesOf,itemChange});
  if(braking||met<SPILL_DIFFICULTY||!isTruckBody(design.body)||design.bed!=="open")return null;
  // When several hazards run before one write (a jump landing), exclude items already shed by an earlier one.
  const items=dropped?.size?actor.items.contents.map(item=>{const data=item.toObject();return dropped.has(item.id)?{...data,system:{...data.system,dropped:true}}:data;}):undefined;
  const over=designFor(actor,items).bedOverload??0,chance=spillChance(over);
  if(!chance)return null;
  const die=(await dice("1d6")).total;
  const loose=actor.items.contents.filter(item=>!dropped?.has(item.id)&&insideCargo(item)),rows=loose.map(item=>({id:item.id,spaces:cargoSpacesOf(item)}));
  const keep=die<=chance?(await dice("2d6")).total:0,result=bedSpill({over,die,keep,cargo:rows});
  const lead=`; open bed ${over} spaces over its safe load, 1d6 ${die} against ${chance}`;
  if(!result.falls)return {changes:[],summary:`${lead}: the load holds`};
  const fallen=loose.filter(item=>result.fallen.includes(item.id));
  if(dropped)for(const item of fallen)dropped.add(item.id);
  return {changes:fallen.map(item=>itemChange(item.id,{"system.dropped":true})),
    summary:`${lead}: the load falls, 2d6 ${keep} spaces may stay (${result.kept} do)${fallen.length?`; fallen: ${fallen.map(item=>item.name).join(", ")}. GM: place it on the road behind the truck as an obstacle`:""}`};
}
// Unified Crash Table 3 detachment helper (Compendium 1990 p. 11): rolls 1d6-2 hitch damage, detaches trailer
// (rolling it on 14-15/17/19+ and enabling fire-on-4-6 on 16+), refreshes performance, and applies the follow-up D2 hazard on hitchBreak.
async function applyTable3Detach(actor,crash,state,{reason,heading=0,now=false}={}) {
  if(!crash?.trailerLoose)return [];
  const looseTrailer=coupledTrailerActor(actor);
  if(!looseTrailer)return [];
  const notes=await detachTrailerInPlay(actor,looseTrailer,state,{
    reason,
    hitchDamageFormula:crash.hitchDamage??"1d6-2",
    trailerRoll:Boolean(crash.trailerRoll),
    ignition:Boolean(crash.ignition),
    travelHeading:heading,
    direction:crash.direction??1,
    roll,
    damageVehicle
  });
  await refreshInstalledPerformance(actor);
  if(crash.kind==="hitchBreak"&&crash.extraHazard) {
    notes.push(`extra D${crash.extraHazard} hazard after hitch break: ${await applyControl(actor,crash.extraHazard,2,state,heading,{road:false,now})}`);
  }
  return notes;
}

const trailerFollowDeps=state=>({
  encounterCounter,tokenPose,updatePose,phaseKey,roll,damageVehicle,refreshPerformance:refreshInstalledPerformance,
  vehicleContact:(trToken,path)=>vehicleInWay(trToken,{ground:path},state),
  travelContacts:(trailer,trToken,path,outcome)=>travelContacts(trailer,trToken,{ground:path},state,outcome,{})
});

async function applyControl(actor, difficulty, table, state, travelHeading, {impactSpeed=null,brakingSpeed=null,onSpill=null,onBoatCrash=null,crashTable=null,fishtailDirection=null,road=true,braking=false,crashModifier=0,forceCrash=false,lost=false,at=null,onLoss=null,token:counter=null,inherit=true,progress=null,step="hazard",driven=false,surface=null,flip=false,aloft=false,now=false,also=null,queued=Boolean(progress)}={}) {
  // The road under a vehicle in the air does nothing until it lands (#37): it adds nothing to the difficulty or to
  // the crash roll. `aloft` marks a hit on the move that takes it off the ground, before the fall is saved.
  if(actor.system.turnState?.falling!=null)aloft=true;
  if(aloft)road=false;
  // The step's dice: kept before the write and replayed on any retry.
  const dice=stepDice(progress,step,roll);
  // Under the Catalog From Hell rule set a hazard met in the air is not rolled when it happens (p. 152; #37): its
  // difficulty is kept with the flight and added to the landing's single hazard. Handling is not touched now. A
  // loss of control that is already decided, and a maneuver's check, are not hazards and are resolved as always.
  const flight=table===2&&difficulty>0&&!lost&&!forceCrash&&!braking?(()=>{try{const record=catalogFlightOf(actor);return typeof record?.id==="string"&&record.id?record:null;}catch{return null;}})():null;
  if(flight) {
    const taken=target=>({air:airDifficulty(target.system.turnState?.airDifficulty,flight),flight:target.system.turnState?.airborne?.id??null});
    const kept=progress?stepBase(actor,taken):null,total=(kept?.seen??taken(actor)).air+difficulty;
    const update={"system.turnState.airDifficulty":replace({flight:flight.id,total})};
    // It still counts against this phase's shots, as a hazard met before them does.
    if(!queued&&state.active)update["system.turnState.hazard"]=replace(hazardRecord(actor.system.turnState,phaseKey(state),difficulty));
    await dice.save();
    if(also)Object.assign(update,also());
    await stepUpdate(actor,progress,step,update,`${actor.name}: the hazard taken in the air`,undefined,kept);
    return `D${difficulty} hazard taken in the air: no control roll now; it is added to the landing's hazard (D${total} from the air so far)`;
  }
  await refreshHandlingEquipment(actor);
  // Worked out from these facts, read before its dice (stepBase, seen).
  // `at` reads oil where the event happened; otherwise the saved token pose.
  const token=counter??encounterCounters(actor,state)[0],oil=()=>road&&difficulty>0&&oilAt(token,state,at);
  const facts=target=>({...controlFacts(state,travelHeading,token)(target),...(impactSpeed===null?{}:{speed:impactSpeed}),oil:oil(),...(road&&difficulty>0?iceFact(token,state,at):{}),brakeControl:installedWorking(target.items.contents,"brakeControl"),...shockFact(target)}),base=progress?stepBase(actor,facts):null,seen=base?.seen??facts(actor);
  // driven: a hazard that needs an able driver, checked after the refresh's wait; one now unable skips it (recorded), unless the step already has dice, a plan or a base.
  if(driven&&!seen.able){if(progress&&["dice","plan","base"].some(kind=>stepResult(progress,`${kind}:${step}`)!==undefined))throw new Error(`${actor.name}: the control check this hit began is no longer due (its driver changed); nothing more was applied. ${RECONCILE}`);if(progress)await keepResult(progress,step,{skipped:true});return "";}
  const outcome=await controlOutcome(seen,difficulty,table,state,dice,{crashTable,fishtailDirection,road,braking,brakingSpeed,crashModifier,forceCrash,lost,onLoss,inherit,surface,flip,aloft,now,design:actor.system.design}),update=outcome.update;difficulty=outcome.difficulty;
  const spill=aloft?null:await openBedSpill(actor,difficulty,dice,braking);
  if(spill)onSpill?.(spill);
  if(spill?.changes.length)update.items=[...(update.items??[]),...spill.changes];
  if(braking&&!deluxe(state)) {
    // Rapid braking is this phase's maneuver, even when control is retained.
    // Persist the effective D once, including weather/oil and working ABS.
    const local=localState(actor,state);
    Object.assign(update,{"system.turnState.phase":phaseKey(state),"system.turnState.spent":local.spent,"system.turnState.maneuvered":true,"system.turnState.maneuver":Math.max(local.maneuver??0,difficulty)});
  }
  // A hazard met before the phase's shots counts against them (Classic pp. 27-28), with what the road added. A queued
  // hit's comes at the phase's end, after every shot, so it isn't recorded.
  if(table===2&&difficulty>0&&!queued&&state.active)update["system.turnState.hazard"]=replace(hazardRecord(actor.system.turnState,phaseKey(state),difficulty));
  // A queued hit's check (progress) writes its step's marker with it.
  await dice.save();
  // What the same write also saves, checked again now that the dice are in.
  // Item changes of both are kept: what fell from the bed and what the caller saves.
  if(also) {
    const more=also(),items=[...(update.items??[]),...(more.items??[])];
    // Table 5 has already reduced the new braking speed in this same write.
    if(braking&&outcome.boatCrash)Object.assign(update,{...more,...update});
    else Object.assign(update,more);
    if(items.length)update.items=items;
  }
  if(outcome.boatCrash)onBoatCrash?.(outcome.boatCrash);
  await stepUpdate(actor,progress,step,update,`${actor.name}: the control check`,undefined,base);
  const rigSpill=!braking&&!aloft&&difficulty>=SEMI_FLATBED_SPILL_DIFFICULTY?await coupledFlatbedSpillCheck(actor,difficulty,roll,{designFor,insideCargo,cargoSpacesOf,itemChange,refreshPerformance:refreshInstalledPerformance}):"";
  const trailerNotes=outcome.crash?.trailerLoose?await applyTable3Detach(actor,outcome.crash,state,{reason:"Crash Table 3 hitch break",heading:seen.heading,now}):[];
  return `${outcome.summary}${spill?.summary??""}${rigSpill}${trailerNotes.length?`; ${trailerNotes.join("; ")}`:""}`;
}

// A control check's outcome from its facts and dice, without writing.
// now: a speed change caused it, so a crash takes effect in this phase (Classic p. 8; Sacha's ruling of 2026-12-25).
// Any other waits for the next phase in which the vehicle moves (p. 17).
// lost: control is already lost (a bootlegger or T-stop reaching water, Sacha's
// ruling of 2026-12-24): no control die, handling unchanged, straight to the
// crash table at this difficulty.
// surface: the surface this check is made on when it differs from the recorded
// one (a move's worst ground along its path, #245). Its off-road handling
// difference (p. 23) and crash modifier apply to this check only; the handling
// status written stays relative to the recorded surface, which the move's
// settle then moves to the surface it ends on.
// crashTable: the crash table a loss of control goes to when it is not the check's own (a truck's braking, below).
async function controlOutcome(seen,difficulty,table,state,dice,{crashTable=null,fishtailDirection=null,road=true,braking=false,brakingSpeed=null,crashModifier=0,forceCrash=false,lost=false,onLoss=null,inherit=true,surface=null,flip=false,aloft=false,now=false,design=null}={}) {
  if(table===2&&seen.externalKeel&&!lost&&!forceCrash&&!braking&&difficulty>0) {
    difficulty=keelHazard(seen.externalKeel,difficulty);
    if(!difficulty)return {update:{"system.handling":seen.handling},summary:"External keel absorbs the hazard.",difficulty:0,crash:null,held:true};
  }
  // Heavy-duty shock absorbers (Compendium 1990 p. 86) take one off a hazard, before the road adds to it. Hazards are
  // the checks on crash table 2; maneuvers, on table 1, are not eased. A hazard brought to D0 has no control roll.
  const shocks=table===2&&!lost?shockedHazard(difficulty,Boolean(seen.shocks)):{difficulty,eased:false};
  if(shocks.eased&&shocks.difficulty===0&&!forceCrash)return {update:{"system.handling":seen.handling},summary:`handling ${seen.handling}; heavy-duty shock absorbers bring the D${difficulty} hazard to D0: no control roll`,difficulty:0,crash:null,held:true};
  const shockNote=shocks.eased?`; heavy-duty shock absorbers took D1 off the D${difficulty} hazard`:"";
  difficulty=shocks.difficulty;
  const conditions=surface?{...seen.conditions,surface}:seen.conditions;
  const shift=surface?terrainHandling(design,conditions)-terrainHandling(design,seen.conditions):0;
  const handling=Math.max(-6,seen.handling+shift);
  // The surface this check is made on (a hazard's own point, #245) sets the road-condition difficulty too.
  // Rapid braking is a maneuver (Classic p. 8), so maneuver-only surfaces (road shoulder, open country) add D1
  // beyond the slippery-condition pool that ABS can ease (Classic p. 59).
  const roadBase=road&&difficulty>0?conditionDifficulty(conditions):0;
  const maneuverSurface=road&&difficulty>0&&braking?conditionDifficulty(conditions,{kind:"brake"})-roadBase:0;
  let environment=roadBase;
  if(road&&difficulty>0&&seen.oil)environment+=2;
  // Ice under the vehicle adds D4 to a hazard met there (Compendium 1990, pp. 9 and 79).
  if(road&&difficulty>0&&seen.ice)environment+=ICE_DIFFICULTY;
  // Racing slicks on oil, rain, snow or ice (Compendium 1990 p. 54).
  if(road&&difficulty>0)environment+=slickSlip(Boolean(seen.slick),(seen.oil?2:0)+(seen.ice?ICE_DIFFICULTY:0)+weatherDifficulty(conditions));
  // For hearing, ABS takes one off the total even on a dry road (Compendium p. 92).
  // The control check below still eases only the part due to conditions.
  const noise=seen.stealth&&!aloft?tireNoise(difficulty+environment+maneuverSurface,braking&&seen.brakeControl):"";
  if(braking&&seen.brakeControl)environment=Math.max(0,environment-1);
  difficulty=Math.max(0,difficulty+environment+maneuverSurface);
  const requirement=lost?null:controlRequirement({...edition(state),speed:seen.speed,handling,difficulty});
  const controlRoll=!lost&&requirement.target>0&&requirement.target<7?(await dice("1d6")).total:undefined;
  const check = lost?{handling:seen.handling,success:false,target:null}:controlCheck({...edition(state),speed: seen.speed,handling,difficulty,roll:controlRoll});
  const update = {"system.handling": lost?seen.handling:shift?Math.max(-6,seen.handling-difficulty):check.handling};
  let saved=null;
  let summary = lost?`control lost; no control die; crash table ${seen.naval?5:table} at D${difficulty}, ${seen.speed} mph`:`handling ${check.handling}; ${check.target === 0 ? "no control roll required" : check.target===7?"unavoidable control loss; no control die":`1d6 ${controlRoll}, control target ${check.target}, ${check.success ? "retained" : "lost"}`}`;
  if (!check.success||forceCrash) {
    onLoss?.();
    if(forceCrash&&check.success)summary+=forceCrash==="chute"?"; the open chute forces a crash roll":"; tire loss requires a crash result";
    if(seen.naval) {
      const boat=await boatCrashOutcome(seen.naval,dice,{speed:seen.speed,brakingSpeed,difficulty,skill:seen.skill,modifier:crashModifier});
      return {update:{...update,...boat.update},boatCrash:boat,summary:`${summary}${shockNote}${noise}; ${boat.summary}`,difficulty,crash:null,held:false};
    }
    const skill=seen.skill,resolvedTable=crashTable??(seen.towing?3:table);
    let crash = crashResult({cycle:seen.cycle,...edition(state),table:resolvedTable,dice: (await dice(crashFormula(state))).total,speed: seen.speed,difficulty,skill,modifier:(aloft?0:terrainCrashModifier(conditions,edition(state)))+crashModifier});
    if (crash.followup === true) {
      const followup = crashResult({cycle:seen.cycle,...edition(state),table: 1,dice: (await dice(crashFormula(state))).total,speed: seen.speed,difficulty,skill,modifier:(aloft?0:terrainCrashModifier(conditions,edition(state)))+crashModifier});
      // Table two's no-aimed-fire restriction survives a mild table-one roll.
      crash = {...followup,...(crash.blocksAutoFire?{blocksAutoFire:true}:{}),fishtail: crash.angle,firePenalty:crash.firePenalty};
    }
    if(crash.blocksAutoFire)update["system.turnState.blocksAutoFire"]=true;
    const old = seen.crash;
    if (crash.kind === "hitchBreak") {
      saved = crash;
      update["system.turnState.firePenalty"] = crash.firePenalty;
    } else if (!old || crash.total >= old.total) {
      saved={...crash,notBefore:phaseStamp(state)+(now?0:1),...replacementHeading(old,state,()=>seen.heading,inherit),...(!isPlainSkid(crash)?{direction:(crash.kind==="fishtail"||crash.fishtail)&&fishtailDirection?fishtailDirection:(await dice("1d6")).total<=3?-1:1}:{}),remaining: crash.kind === "vault" ? (await dice("1d6")).total : 0,...(flip&&crash.kind==="vault"?{flip:true}:{})};
      update["system.turnState.crash"] = replace(saved);
      update["system.turnState.special"]=null;
      update["system.turnState.firePenalty"] = crash.firePenalty;
    }
    summary += `; next movement: ${crash.kind==="hitchBreak"?"hitch break":!old||crash.total>=old.total?crash.kind:`${old.kind} retained over ${crash.kind}`}`;
  }
  // `held`: control was kept (a lost roll whose crash is milder than one already under way saves no new crash).
  return {update,summary:summary+shockNote+noise,difficulty,crash:saved,held:check.success&&!forceCrash};
}

// A long body's back halves face each other too (module/rules/armor-locations.mjs).
const OPPOSITE_FACE=Object.fromEntries(RECORD_FACINGS.map(face=>[face,oppositeFacing(face)]));
// A hit's damage is a pure function of these plain inputs, the hit and its rolls (vehicleHitPlan), so a keyed record is checked by recomputing it.
// A crew member's protection as a hit reads it (kit, vest, armor, fire suit and their DP, health).
// kitOn is recorded only for a back unit struck on more than a 1 (a pack battery), so older records read the same.
// A worn flak jacket (2038 Catalog p. 31) is recorded only when there is one, for the same reason.
const personGear=person=>({...(wornFlakJacket(person)?{jacket:wornFlakJacket(person).system.durability.value,jacketId:wornFlakJacket(person).id}:{}),suit:wornFireSuit(person)?.id??null,kit:wornPortableKit(person)?.system.durability.value??null,...(wornPortableKit(person)&&backUnitStrikeOn(wornPortableKit(person))>1?{kitOn:backUnitStrikeOn(wornPortableKit(person))}:{}),vest:wornArmoredVest(person)?.system.durability.value??null,worn:[wornPortableKit(person)?.id,wornArmoredVest(person)?.id,person.system.wornArmor].map(id=>id??null),health:person.system.health.value,bodyArmor:person.system.bodyArmor.value,wornArmor:person.items?.get?.(person.system.wornArmor)?.system.durability.value??null});
// A queued injury outside crew layers (a pedestrian, a sidecar passenger): its protection and interception dice are kept in the GM-only record before it applies, so a retry uses the same dice and stops if the protection changed.
// The protection worn (tripod shield by item and DP) and its interception dice, in injurePerson's order.
// With the on-foot state and encounter injurePerson reads, taken before the protection roll.
const protectionGear=(person,pose,{fromFront=false}={})=>{const shield=activeTripodShield(person,pose??null,encounter(),edition()),riot=fromFront?activeRiotShield(person):null,pft=activePortableFlamethrower(person);return {...personGear(person),...tankFacts(person),shield:shield?{id:shield.id,value:shield.system.tripodShield.value}:null,...(riot?{riotShield:{id:riot.id,value:riot.system.durability.value}}:{}),...(pft?{pft:{id:pft.id,value:pft.system.durability.value,ammo:pft.system.ammunition?.value??0}}:{}),onFoot:person.system.onFoot??null,encounter:person.system.pedestrian?.encounter??null};};
async function injuryProtection(person,amount,options,dice=roll) {
  const gear=protectionGear(person,options.pose,{fromFront:options.fromFront===true}),rolls=options.weaponHit&&amount>0,kept={shield:null,kit:null,vest:null};
  if(rolls&&gear.shield!==null)kept.shield=(await dice("1d6")).total;
  if(rolls&&gear.riotShield!==undefined)kept.riotShield=(await dice("1d6")).total;
  if(rolls&&gear.kit!==null)kept.kit=(await dice("1d6")).total;
  if(rolls&&gear.pft!==undefined) {
    kept.pft=(await dice("1d6")).total;
    if(kept.pft<=PFT_STRIKE_MAX&&gear.pft.ammo>0) {
      kept.pftExplode=(await dice("1d6")).total;
      if(kept.pftExplode===1)kept.pftHeading=pftExplosionHeading((await dice("1d6")).total);
    }
  }
  if(rolls&&gear.jacket!==undefined)kept.jacket=(await dice("1d6")).total;
  if(rolls&&gear.vest!==null)kept.vest=(await dice("1d6")).total;
  if(gear.tank&&amount>0&&!options.environmentalFire&&!options.vehicleFire)kept.tank=(await dice("1d6")).total;
  return {gear,dice:kept};
}
// protection: one already kept with an earlier step (the sidecar's damage).
// recovery: what the GM applies by hand on a stop (a sidecar's names its hazard).
// aboard: whether a sidecar passenger is still in the seat (checked with the protection).
async function layDirectPftExplosionSmoke(person,heading,state) {
  const token=encounterCounters(person,state)[0]??game.scenes?.contents?.flatMap(s=>s.tokens?.contents??[]).find(t=>t.actor?.uuid===person.uuid);
  if(!token?.parent)return " Explosion smoke cloud could not be placed (no scene counter).";
  const field=flameSmokeField(token,{bearing:heading,center:tokenPose(token).pose},state);
  const {placed}=await placeField(field,state);
  return placed?` Random smoke cloud placed at ${heading}°.`:` Explosion smoke cloud could not be placed.`;
}
async function placePftExplosionSmoke(person,kept,state,progress) {
  const smokeStep=`pftSmoke-${person.id}`;
  if(progress&&stepResult(progress,smokeStep))return "";
  const exploded=Boolean(kept?.dice?.pftExplode===1&&person.items.get(kept.gear?.pft?.id)?.system?.durability?.value===0&&person.system.medical?.log?.at(-1)?.pftExploded===true);
  if(!exploded)return "";
  const token=encounterCounters(person,state)[0]??game.scenes?.contents?.flatMap(s=>s.tokens?.contents??[]).find(t=>t.actor?.uuid===person.uuid);
  if(!token?.parent)return "";
  const marker=`${progress?.id??`${state.id}:${state.turn}:${state.phase}`}:${person.id}`;
  const exists=[...(token.parent.drawings?.contents??token.parent.drawings??[])].some(d=>d.flags?.[ID]?.hazard?.pftExplosion===marker);
  if(exists) {
    if(progress)await keepResult(progress,smokeStep,true);
    return "";
  }
  const heading=kept.dice.pftHeading??0;
  const field=flameSmokeField(token,{bearing:heading,center:tokenPose(token).pose},state);
  field.data.flags[ID].hazard.pftExplosion=marker;
  const {placed}=await placeField(field,state);
  if(placed&&progress)await keepResult(progress,smokeStep,true);
  return placed?` Random smoke cloud placed at ${heading}°.`:` Explosion smoke cloud could not be placed.`;
}
async function protectedInjury(person,amount,state,{protection,recovery=RECONCILE,aboard=null,...options},progress) {
  const step=`injury-${person.id}`;
  if(!progress||stepDone(person,progress,step)!==undefined) {
    const report=await injurePerson(person,amount,state,{...options,progress,...(!progress?{onPftExplode:layDirectPftExplosionSmoke}:{})});
    const prior=progress?(protection??stepResult(progress,step)):null;
    const smoke=prior?await placePftExplosionSmoke(person,prior,state,progress):"";
    return `${report}${smoke}`;
  }
  let kept=protection??stepResult(progress,step);
  if(kept!==undefined) {
    const die=value=>value===null||(Number.isSafeInteger(value)&&value>=1&&value<=6);
    // A die is kept exactly for the protection worn that rolls one.
    const rolls=options.weaponHit&&amount>0;
    const tankOk=plain(kept)&&plain(kept.dice)&&plain(kept.gear)
      &&(kept.dice.tank!==undefined)===Boolean(kept.gear.tank&&amount>0&&!options.environmentalFire&&!options.vehicleFire)
      &&(kept.dice.tank===undefined||kept.dice.tank!==null&&die(kept.dice.tank));
    const pftOk=plain(kept)&&plain(kept.dice)&&plain(kept.gear)&&(kept.gear.pft===undefined||plain(kept.gear.pft))
      &&(kept.dice.pft!==undefined)===Boolean(rolls&&kept.gear.pft!==undefined)&&(kept.dice.pft===undefined||(die(kept.dice.pft)&&kept.dice.pft!==null))
      &&(kept.dice.pftExplode!==undefined)===Boolean(rolls&&kept.gear.pft!==undefined&&kept.dice.pft<=PFT_STRIKE_MAX&&kept.gear.pft.ammo>0)
      &&(kept.dice.pftExplode===undefined||(die(kept.dice.pftExplode)&&kept.dice.pftExplode!==null))
      &&(kept.dice.pftHeading!==undefined)===Boolean(kept.dice.pftExplode===1)
      &&(kept.dice.pftHeading===undefined||(Number.isSafeInteger(kept.dice.pftHeading)&&kept.dice.pftHeading>=0&&kept.dice.pftHeading<360));
    if(!plain(kept)||!plain(kept.dice)||!plain(kept.gear)||!["shield","kit","vest"].every(name=>die(kept.dice[name])&&(kept.dice[name]!==null)===Boolean(rolls&&kept.gear[name]!==null&&kept.gear[name]!==undefined))||(kept.dice.jacket!==undefined)!==Boolean(rolls&&kept.gear.jacket!==undefined)||(kept.dice.jacket!==undefined&&!(die(kept.dice.jacket)&&kept.dice.jacket!==null))||(kept.dice.riotShield!==undefined)!==Boolean(rolls&&kept.gear.riotShield!==undefined)||(kept.dice.riotShield!==undefined&&!(die(kept.dice.riotShield)&&kept.dice.riotShield!==null))||!tankOk||!pftOk)throw new Error(`The progress record for ${person.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
  } else {
    // The protection is saved with the injury's plan, so a plan without it is malformed.
    if(stepResult(progress,`plan:${step}`)!==undefined)throw new Error(`The progress record for ${person.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    // Staged: saved with the injury's token and plan in one store write.
    kept=await injuryProtection(person,amount,options);const results=plain(progress.record.results)?progress.record.results:{};progress.record={...progress.record,results:{...results,[step]:kept}};progress.staged=true;
  }
  // Live gear and pose (livePose) and a sidecar passenger's seat (aboard), read after the record saved, are the injury's inputs.
  const facts=target=>({gear:protectionGear(target,options.livePose?options.livePose():options.pose,{fromFront:options.fromFront===true}),aboard:aboard?.()??true}),now=facts(person);
  const stop=!now.aboard?`${person.name} left the sidecar seat before this hit's injury (${amount} damage) applied`:!sameFacts(now.gear,kept.gear)?`${person.name}: the protection of the person this hit injures (${amount} damage) changed since it struck`:null;
  // A change during the roll keeps the snapshot first (first plan wins), so a retry stops instead of rolling again.
  if(stop){if(progress.staged){delete progress.staged;await keepResult(progress,step,kept);}throw new Error(`${stop}; nothing more was applied. ${recovery}`);}
  const report=await injurePerson(person,amount,state,{...options,progress,inputs:facts,tripodShieldInterceptionDie:kept.dice.shield??undefined,riotShieldInterceptionDie:kept.dice.riotShield??undefined,kitInterceptionDie:kept.dice.kit??undefined,pftInterceptionDie:kept.dice.pft??undefined,pftExplodeDie:kept.dice.pftExplode??undefined,jacketInterceptionDie:kept.dice.jacket??undefined,tankDie:kept.dice.tank,vestInterceptionDie:kept.dice.vest??undefined});
  const smoke=await placePftExplosionSmoke(person,kept,state,progress);
  return `${report}${smoke}`;
}
// injurePerson's call shape, for the sidecar path.
const injureQueued=(person,amount,state,{progress=null,...options}={})=>protectedInjury(person,amount,state,options,progress);
function hitInputs(actor,hit,state) {
  // A truck's cab and bed are crossed apart (Compendium 1990 pp. 60-62): a hit on a place of one reaches only what
  // that section holds and leaves by that section's far place.
  const data=actor.system,truck=isTruckBody(data.design.body);
  const installed=actor.items.contents.filter(item=>item.system.location!=="cargo"&&!item.system.onSidecar),items={};
  // Component armor counts as more DP of the part it is around (Compendium 1990 p. 85); a part without any reads as it always did.
  // Against a flame weapon an insulated part takes half damage (p. 86): the hit works through twice its DP.
  const flame=flameHit(hit);
  const component=item=>{const insulated=flame&&fireInsulated(item.system),armor=insulated?0:componentArmorShield(item.system),engineOrTank=["plant",IDLE_PLANT,"fuelTank"].includes(item.system.kind);items[item.id]={pod:Boolean(item.system.rocketPod),rockets:item.system.rockets??0,...(armor?{armor}:{}),...(insulated?{insulated:true}:{}),...(engineOrTank?{engineOrTank:true}:{}),...(emptyMagazine(item.system)?{empty:true}:{})};return {id:`item:${item.id}`,value:insulated?insulatedValue(item.system.durability.value):item.system.durability.value+armor,...(fireproofCase(item.system)?{fireproofBox:true}:{})};};
  // An open bed's armored weapon box (Compendium 1990 p. 62) or a flatbed trailer's armored weapon box (p. 58)
  // has its own six armor locations and protects only its weapons.
  if(hit.bedBox===true) {
    const flatbed=isFlatbedTrailer(data.design.body)||isSemiFlatbed(data.design.body);
    if((!(truck&&data.design.bed==="open")&&!flatbed)||!data.design.bedBox)throw new Error(flatbed?"This flatbed trailer has no armored box.":"This vehicle has no armored box on an open bed.");
    const boxSide=choice(counterFace(hit.side??"rear"),FACINGS,"armored box facing"),boxOpp=OPPOSITE_FACE[boxSide];
    const boxWeapons=installed.filter(item=>item.type==="weapon"&&!isDischarger(item.system)&&!item.system.pintle&&!podded(item)&&(flatbed||isBedFacing(item.system.mount)||rearCorner(item.system.mount)));
    const onFace=(item,face)=>weaponOnFace(counterFace(item.system.mount),face);
    const onBox=face=>boxWeapons.filter(item=>onFace(item,face)).map(component);
    const middle=boxWeapons.filter(item=>!onFace(item,boxSide)&&!onFace(item,boxOpp)).map(component);
    const boxFace=f=>hit.ignoresArmor===true&&f===boxSide?{plastic:0,metal:0,metalMax:0}:({plastic:data.bedBoxArmor?.[f]?.value??0,metal:data.bedBoxArmor?.[f]?.metal??0,metalMax:data.bedBoxArmor?.[f]?.metalMax??0});
    return {side:boxSide,opposite:boxOpp,bedBox:true,open:false,armorType:data.design.armorType,tireFireproof:Boolean(data.design.tireFireproof),metalFinish:data.design.metalFinish,
      faces:{[boxSide]:boxFace(boxSide),[boxOpp]:boxFace(boxOpp)},
      ...(hit.ignoresArmor===true?{bypassed:[boxSide],critical:true}:{}),near:onBox(boxSide),center:[middle.length?middle:[{id:"empty:box",value:0}]],far:onBox(boxOpp),turret:[],
      cage:false,barrier:false,items,gear:{},turn:state.turn};
  }
  const side=choice(hit.side,bodyFacings(data.design.body),"damage facing"),bedHit=truck&&isBedFacing(side),opposite=truck?sectionOpposite(side,data.design.body):OPPOSITE_FACE[side];
  if(bedHit&&!data.design.bed)throw new Error("A bare cab has no bed to hit.");
  // Either half of a long body's top or underbody reaches what the top or underbody reaches: the turret and its gunner.
  const surface=facingSurface(side);
  // A discharger is outside the armor (Compendium 1990 p. 85): it is never a component a penetrating hit reaches.
  // A weapon in a pod is outside the armor too (p. 83): it is reached through its pod, never from inside.
  const weapons=mount=>installed.filter(item=>(item.type==="weapon"||booster(item))&&weaponOnFace(item.system.mount,mount,data.design.body)&&!isDischarger(item.system)&&!item.system.pintle&&!podded(item)).map(component);
  // Enemy fire on a side that carries a pod may strike the pod first: its armor, then its weapons, then the side.
  // A collision on that side, and a shot aimed at the pod that hits, always strike it: no die. A roll has already torn
  // off the pods on the side that lands.
  // A pod on top is struck only by a collision there or a shot aimed at it, as a turret is: other hits on the top go
  // to the top armor with no die.
  const podCertain=Boolean(hit.collision)||hit.pod===true;
  const sidePod=!hit.turret&&hit.cause!=="roll"&&POD_MOUNTS.includes(surface)&&(surface!==POD_TOP||podCertain)&&(hit.ignoresArmor!==true||podCertain)?workingPodOn(installed,surface):null;
  const pod=sidePod?{id:sidePod.id,capacity:sidePod.system.capacity,armor:hit.ignoresArmor===true?0:sidePod.system.guardArmor?.value??0,weapons:podWeapons(installed,surface).map(component),...(podCertain?{certain:true}:{}),...(hit.ignoresArmor===true?{passed:true}:{})}:null;
  const people=occupants(actor,state).filter(person=>person.id!==sidecarRiderId(actor)),gear={};
  const crew=people.map(person=>{gear[person.id]=personGear(person);return {id:`crew:${person.id}`,value:Math.max(0,person.system.health.value)+(!hit.collision||impactArmorActive(person.system)?person.system.bodyArmor.value:0),mortal:true,impactProtection:protectedCrew(installed,person.id),impactArmor:impactArmorActive(person.system),flameProtection:Boolean((hit.flamethrower||hit.flameCloud)&&wornFireSuit(person))};});
  const placed=plantGroups(installed),plants=placed.front.map(component),rearPlants=placed.rear.map(component);
  // An installed fuel tank is hit with the cargo: it is neither crew nor power unit (Compendium 1990 p. 30; #28).
  // Cargo hung on a cargo rack, or fallen off with it, is not inside the body (Catalog from Hell p. 79).
  // On a truck the cargo rides in the bed and the fuel tank sits in the cab, where it is hit as a car's cargo is.
  const cargo=actor.items.contents.filter(item=>truck?(bedHit?insideCargo(item):fuelTankItem(item)):insideCargo(item)||(fuelTankItem(item)&&!item.system.onSidecar)).map(component);
  cargo.push(...placed.cargo.map(component));
  // The seal is an interior fitting in the crew section, never in a truck bed.
  const seal=!bedHit&&installed.find(sealFitted);
  if(seal)cargo.push(component(seal));
  if(!cargo.length&&(bedHit||designFor(actor).usedSpaces<designFor(actor).spaces))cargo.push({id:"empty:cargo",value:0});
  // The gunner in a gunner's turret is struck before its weapons when fire breaks through the top armor (Compendium
  // 1990 p. 82): a layer of their own ahead of the turret, and not among the crew inside for that hit.
  // A bus with two turrets (p. 64): a shot aimed at a turret strikes the one named; a hit through the top of a
  // long bus reaches the turret on that half; any other top hit reaches the weapons of whatever turrets there are, as one group.
  const bothTurrets=TURRET_MOUNTS.every(place=>installedTurret(installed,place));
  // A truck's turrets stand one on the cab and one on the bed: a hit through a top reaches its own section's.
  const sideMount=hit.turret&&SIDE_POSITIONS.includes(hit.turretPlace)&&side===hit.turretPlace;
  const reached=sideMount?[]:hit.turret?[hit.turretPlace===BACK_TURRET?BACK_TURRET:"turret"]:truck?[bedHit?BACK_TURRET:"turret"]:bothTurrets&&isLongBody(data.design.body)?[isBackHalf(side)?BACK_TURRET:"turret"]:TURRET_MOUNTS;
  const mannedTurret=gunnerTurret(installed);
  const seated=!hit.collision&&(surface==="top"||hit.turret)&&mannedTurret&&reached.includes(turretPlace(mannedTurret))?turretGunnerId(installed,actor.system.crew):"",seatedIndex=seated?crew.findIndex(entry=>entry.id===`crew:${seated}`):-1;
  const cupola=seatedIndex<0?null:crew.splice(seatedIndex,1);
  // Nobody and no power unit is in a truck's bed.
  const internals=bedHit?[cargo].filter(group=>group.length):interiorGroups(data.design,{powerPlant:plants,crew,cargo,rearPlant:rearPlants});
  // Compendium 1990 p. 75: while a lift-body drag racer's hinged body shell is raising, open, or lowering,
  // it has no front or side armor; the armor stays intact on the lifted shell.
  // A cargo opening also bypasses the plate on exit. Its side can have
  // two armor locations, but neither loses points when the door is open.
  const sunroof=side==="top"&&hit.amount>0&&!hit.collision&&sunroofStatus(installed,state,edition(state)).open;
  const cargoOpen=cargoSideOpen(installed,data.design.body,side,state);
  // A critical hit goes past the first armor it meets: the pod's when the pod was aimed at, otherwise this side's.
  const critical=hit.ignoresArmor===true&&!pod;
  const bypassed=[side,opposite].filter(f=>critical&&f===side||sideOpen(data,installed,f,state,{top:f===side&&!hit.turret}));
  const face=f=>bypassed.includes(f)?{plastic:0,metal:0,metalMax:0}:{plastic:data.armor[f].value,metal:data.armor[f].metal,metalMax:data.armor[f].metalMax};
  const turret=sideMount?installed.filter(item=>item.type==="weapon"&&item.system.sponson&&item.system.mount===side).map(component):reached.flatMap(weapons);
  // Top and underbody hits normally see just the turret above the interior.
  // Body jets belong to their own facing and never join a direct turret hit.
  const facingLayer=face=>{
    const surface=facingSurface(face);
    if(surface!=="top"&&surface!=="underbody")return weapons(face);
    if(hit.turret)return surface==="top"?turret:[];
    const jets=installed.filter(item=>booster(item)&&!podded(item)&&item.system.mount===face).map(component);
    return surface==="top"?[...turret,...jets]:jets;
  };
  // Weapons on an open bed sit inside its armored box: an ordinary open-bed hit reaches exposed cargo, never the box's weapons.
  const boxShielded=bedHit&&data.design.bed==="open"&&Boolean(data.design.bedBox);
  const lowTech=lowTechCampaignOn();
  // A radar coat on the place struck takes the first point, whatever armor is under it (Compendium 1990 p. 87).
  // A cycle's lies over its wind shell and is met first (interceptCoat).
  // A critical hit passes the coat by, whether there is armor under it to ignore or not.
  const coat=isCycleBody(data.design.body)||bypassed.includes(side)||hit.critical&&hit.pod!==true?null:coatOn(installed,side);
  return {...(deluxe(state)?edition(state):{}),side,...(coat?{coat:coat.id}:{}),...(lowTech?{lowTech:true,cycle:isCycleBody(data.design.body)}:{}),...(seal?{crewSeal:seal.id}:{}),...(cargoOpen?{cargoOpen}:{}),...(sunroof?{sunroof}:{}),open:sunroof||!cargoOpen&&hit.amount>0&&!isFunnyCar(data.design.body)&&Boolean(data.doors?.[side])&&!hit.collision,...(bypassed.length?{bypassed}:{}),...(critical?{critical:true}:{}),armorType:data.design.armorType,tireFireproof:hit.tire==null?allTires(data.design,"tireFireproof"):Boolean(wheelSpec(data.design,hit.tire).tireFireproof),metalFinish:data.design.metalFinish,faces:{[side]:face(side),[opposite]:face(opposite)},
    near:sideMount?turret:boxShielded?[]:facingLayer(side),center:side==="rear"||side==="cabBack"?[...internals].reverse():internals,...(truck?{opposite}:{}),far:boxShielded?[]:facingLayer(opposite),turret,
    cage:installedWorking(installed,"rollCage"),barrier:false,items,gear,turn:state.turn,...(pod?{pod}:{}),...(cupola?{cupola}:{})};
}
// The damage those inputs and rolls (door die, layer and location picks, personal interception dice) give.
function vehicleHitPlan(inputs,hit,rolls) {
  // Facing and open-door eligibility come from the hit, never the inputs, so a record naming another facing never matches.
  const amount=finite(hit.amount,"Damage",{min:0,integer:true}),side=hit.bedBox===true?choice(counterFace(hit.side??"rear"),FACINGS,"armored box facing"):choice(hit.side,RECORD_FACINGS,"damage facing"),opposite=inputs.opposite??OPPOSITE_FACE[side];
  if(Boolean(inputs.bedBox)!==(hit.bedBox===true))throw new Error("The hit's inputs do not match the hit.");
  if(inputs.opposite!==undefined&&!inputs.faces[inputs.opposite])throw new Error("The hit's inputs do not match the hit.");
  if(inputs.side!==side||(inputs.open&&(amount===0||hit.collision)))throw new Error("The hit's inputs do not match the hit.");
  const rules={ruleset:inputs.ruleset,armorType:inputs.armorType,laser:hit.laser,reflective:inputs.armorType.startsWith("reflective"),metalReflective:reflectiveMetal(inputs.metalFinish),collision:hit.collision,dice:hit.dice??[],burst:hit.burst,metalLossFrom:hit.metalLossFrom??0};
  // The pod die (p. 83): on the pod's spaces or less the pod is struck first and only what it leaves goes on.
  const struck=inputs.pod?inputs.pod.certain===true||podIntercept(rolls.pod,inputs.pod.capacity):false,podHit=struck?podDamage(amount,inputs.pod):null,reached=podHit?podHit.remaining:amount;
  const coated=Boolean(inputs.coat)&&reached>0,onward=reached-(coated?1:0);
  const exposure=openDoorDamage(onward,{open:inputs.open,area:hit.burst,dice:rolls.door??6});
  // Dueltrack p. 17: bare 20th-century bodywork skin on non-cycle body facings against weapon fire.
  const skin=inputs.lowTech&&!inputs.cycle&&!hit.collision&&hit.weapon&&!hit.turret&&!hit.sidecar&&!hit.bedBox&&!inputs.bypassed?.includes(side)&&inputs.faces[side].plastic===0&&inputs.faces[side].metal===0&&!inputs.faces[side].metalMax?lowTechBodySkin({handWeapon:hit.handWeapon===true,antiVehicle:hit.antiVehicle===true}):0;
  const armorRaw=penetrateArmor({amount:exposure.armor,plastic:inputs.faces[side].plastic,metal:inputs.faces[side].metal+skin,...rules,fireproofLess:fireproofLessFor(hit,inputs.armorType)});
  const armor=skin?{...armorRaw,metal:0}:armorRaw;
  // Penetration, before any damage scaling or direct hits through an opening.
  const entryPenetrated=armor.remaining>0&&!inputs.bypassed?.includes(side);
  armor.remaining+=exposure.direct;
  // A blast that leaves only a share for the parts inside (`partScale`; the close-defense charge, Compendium 1990 p. 85).
  if(hit.partScale)armor.remaining=blastPartDamage(armor.remaining,hit.partScale);
  // Dueltrack p. 17: in a low-tech campaign, penetrating weapon fire on non-cycle vehicles rolls 1d6; on 1-2 it passes straight through, hitting nothing.
  const passedThrough=Boolean(inputs.lowTech&&!inputs.cycle&&!hit.collision&&hit.weapon&&armor.remaining>0&&lowTechPassThrough(rolls.passThrough).passedThrough);
  // A fireproof cooler or safe takes an incendiary round as fireproof armor does (Sacha, 2026-12-25): the round's
  // `fireproofLess` points are lost on reaching the box, unless fireproof armor already took them from this hit.
  const boxLess=fireproofLessFor(hit,inputs.armorType)>0&&inputs.faces[side].plastic>0&&exposure.armor>0?0:hit.fireproofLess??0;
  const interior=shields=>{
    if(passedThrough)return {changes:[],events:[],remaining:0};
    const shielded=layer=>layer.map(entry=>({...entry,...(shields[entry.id]?{personalShield:shields[entry.id]}:{})})),center=inputs.center.map(shielded);
    // A turret's gunner first, then what is left goes on as usual.
    const seat=inputs.cupola?.length&&!hit.collision?damageLayers(armor.remaining,[shielded(inputs.cupola)]):{changes:[],events:[],remaining:armor.remaining};
    const inside=interiorDamage(seat.remaining,hit.turret?{near:inputs.turret,locations:[],far:[]}:{near:inputs.near,locations:center,far:inputs.far,sideHit:!isEndFacing(side)},{collision:hit.collision,location:rolls.location,selections:rolls.selections,interiorProtection:{cage:inputs.cage,cause:hit.cause},fireproofLess:boxLess});
    const events=[...seat.events,...inside.events],changes=[...seat.changes,...inside.changes];
    // Dueltrack p. 17: a burst-effect weapon that reaches the crew compartment hits every remaining crew member for full burst damage.
    if(inputs.lowTech&&!hit.collision&&hit.weapon&&hit.burst&&!hit.turret) {
      const struckCrewIds=events.filter(event=>event.id.startsWith("crew:")&&event.received>0).map(event=>event.id.slice(5));
      const allCrewEntries=[...inputs.center.flat(),...(inputs.cupola??[])].filter(entry=>typeof entry?.id==="string"&&entry.id.startsWith("crew:"));
      const allCrewIds=allCrewEntries.map(entry=>entry.id.slice(5));
      for(const extraId of lowTechInteriorBurstCrew({burst:true,crewIds:allCrewIds,struckCrewIds,reachedCrewCompartment:struckCrewIds.length>0})) {
        const entry=allCrewEntries.find(e=>e.id===`crew:${extraId}`);
        if(!entry)continue;
        const splashed=damageLayers(amount,[shielded([entry])]);
        events.push(...splashed.events);
        changes.push(...splashed.changes);
      }
    }
    return {changes,events,remaining:inside.remaining};
  };
  let result=interior({});
  const personal=rolls.personal??{},shields={};
  for(const event of result.events)if(event.id.startsWith("crew:")&&event.received>0&&personal[event.id.slice(5)]){const gear=inputs.gear[event.id.slice(5)],dice=personal[event.id.slice(5)];shields[event.id]=personalInterception({amount:event.received,kitDP:gear.kit??0,kitDie:dice.kit,kitOn:gear.kitOn??1,jacketDP:gear.jacket??0,jacketDie:dice.jacket??6,vestDP:gear.vest??0,vestDie:dice.vest}).total;}
  if(Object.keys(shields).length)result=interior(shields);
  const far=!hit.turret&&result.remaining?penetrateArmor({amount:result.remaining,plastic:inputs.faces[opposite].plastic,metal:inputs.faces[opposite].metal,...rules}):null;
  // A shot entering through an opening may still pierce armor on its way out.
  const penetrations=[...(entryPenetrated?[side]:[]),...(far?.remaining>0&&!inputs.bypassed?.includes(opposite)?[opposite]:[])];
  const breached=inputs.crewSeal&&penetrations.length>0;
  const items=[],crew=[];
  // `value` is the part's DP with its component armor; the armor is lost first.
  const record=(id,value)=>{const info=inputs.items[id],rockets=info?.pod?{rockets:info.rockets}:{},insulated=info?.insulated===true,armor=!insulated&&Number.isSafeInteger(info?.armor)&&info.armor>0?Math.min(info.armor,value):0,from={durability:insulated?value/2:value-armor,...rockets,...(armor?{armor}:{})};return {id,from,to:{...from},insulated};};
  if(coated)items.push({id:inputs.coat,from:{durability:1},to:{durability:0}});
  if(podHit?.armorLost){const pod=inputs.pod;items.push({id:pod.id,from:{podArmor:pod.armor},to:{podArmor:pod.armor-podHit.armorLost}});}
  for(const change of [...(podHit?.changes??[]),...result.changes]) {
    const [kind,id]=change.id.split(":"),event=result.events.find(event=>event.id===change.id);
    if(kind==="item"){let entry=record(id,[...(inputs.pod?.weapons??[]),...inputs.near,...inputs.center.flat(),...inputs.far,...inputs.turret].find(entry=>entry.id===change.id).value);const {insulated,...rest}=entry,left=insulated?{durability:insulatedDurability(rest.from.durability,change.value),armor:0}:componentArmorSplit(entry.from.durability,entry.from.armor??0,change.value);entry=rest;entry.to.durability=left.durability;if(entry.from.armor!==undefined)entry.to.armor=left.armor;if(entry.from.rockets!==undefined)entry.to.rockets=Math.max(0,entry.from.rockets-2*Math.max(0,entry.from.durability-left.durability));items.push(entry);}
    if(kind==="crew")crew.push({id,received:event?.received??0,kit:personal[id]?.kit??null,vest:personal[id]?.vest??null,...(personal[id]?.jacket!==undefined?{jacket:personal[id].jacket}:{})});
  }
  // An empty rocket magazine is lost once the armor over it is breached (Compendium 1990 p. 84). Component armor still
  // on it is armor over it too.
  const bared=[...(penetrations.includes(side)?hit.turret?inputs.turret:inputs.near:[]),...(far&&penetrations.includes(opposite)?inputs.far:[]),...(podHit?.changes.length&&!inputs.pod.passed?inputs.pod.weapons:[])];
  for(const {id:key,value} of bared) {
    const id=key.startsWith("item:")?key.slice(5):"";
    if(!inputs.items[id]?.empty)continue;
    let entry=items.find(change=>change.id===id);
    if(!entry){const {insulated:_box,...fresh}=record(id,value);entry=fresh;if(!(entry.to.armor>0))items.push(entry);}
    // Component armor that stopped all of it, down to its last point, has not been breached.
    if(!(entry.to.armor>0)&&(!(entry.from.armor>0)||entry.to.durability<entry.from.durability))entry.to.durability=0;
  }
  const baseFire=fireTakes(hit,{ruleset:inputs.ruleset,plasticBefore:inputs.faces[side].plastic,armorType:inputs.armorType,tireFireproof:inputs.tireFireproof,breached:armor.remaining>0})?{modifier:hit.fireModifier??0,expires:inputs.turn+(hit.burnDuration??0)}:null;
  const engineTankDamaged=hit.engineTankFireModifier>0&&items.some(entry=>entry.to.durability<entry.from.durability&&inputs.items[entry.id]?.engineOrTank===true);
  const fire=engineTankDamaged?{modifier:(baseFire?.modifier??0)+hit.engineTankFireModifier,expires:Math.max(baseFire?.expires??inputs.turn,inputs.turn)}:baseFire;
  // Only damage from this turn counts toward the flat check, even when a
  // fire modifier lasts several turns. Keep it with the replayable hit.
  if(inputs.ruleset&&isDeluxeRuleset(inputs.ruleset)&&baseFire) {
    fire.thermalDamage=hit.laser&&rules.reflective&&inputs.faces[side].plastic>0?Math.floor(amount/2):amount;
    fire.thermalTurn=inputs.turn;
  }
  const faceRecord=face=>({plastic:inputs.faces[face].plastic,metal:inputs.faces[face].metal}),farRecord=far&&{side:opposite,from:faceRecord(opposite),to:{plastic:far.plastic,metal:far.metal}};
  return {exposure,armor,result,opposite,fire,items,crew,far:farRecord,breached,penetrations,passedThrough,
    record:{side,amount,absorbed:armor.absorbed,remaining:armor.remaining,from:faceRecord(side),to:{plastic:armor.plastic,metal:armor.metal},fire,far:farRecord,crew,...(passedThrough?{passedThrough:rolls.passThrough}:{}),...(coated?{coated}:{}),...(inputs.pod?{pod:{die:rolls.pod??null,struck,armor:podHit?.armorLost??0,onward:reached}}:{})}};
}
// Read the recorded hit, including on retries. Cargo doors can open on
// several facings. The other bypasses each expose a distinct surface.
function armorBypassText(inputs,side) {
  if(inputs.critical)return "; critical hit, armor ignored";
  if(inputs.cargoOpen)return "; open cargo door";
  if(!inputs.bypassed?.includes(side))return "";
  if(side==="underbody")return "; open bomb bay (no underbody armor)";
  if(facingSurface(side)==="top")return "; top armor lost to ejection";
  return `; lifted body shell (no ${side} armor)`;
}
const coatText=record=>record.coated?"the radar coat takes 1 and is gone; ":"";
// Read the original damage plan on retries too. The current load can no longer tell us what the hit destroyed.
function magazineLossText(inputs,plan) {
  const count=plan.items.filter(({id,from,to})=>inputs.items[id]?.empty&&from.durability>0&&to.durability===0).length;
  if(!count)return "";
  return count===1?"; an empty rocket magazine is lost":`; ${count} empty rocket magazines are lost`;
}
// What the pod die did, for the report.
const podText=record=>{if(!record.pod)return coatText(record);const podSide=facingSurface(record.side);return `${record.pod.die===null||record.pod.die===undefined?"":`pod die ${record.pod.die}: `}${record.pod.struck?`the ${podSide} pod is struck, its armor takes ${record.pod.armor}, ${record.pod.onward} goes on to the ${podSide===POD_TOP?"top":"side"}`:"the pod is missed"}; ${coatText(record)}`;};
async function prepareVehicleDamage(actor, hit, state) {
  finite(hit.amount,"Damage",{min:0,integer:true});
  // Read before any roll, so the rolls and the inputs they apply to match.
  const inputs=hitInputs(actor,hit,state),doorRoll=inputs.open&&!hit.burst?await roll("1d6"):null,rolls={door:doorRoll?.total??null,selections:[],location:0,personal:{}};
  if(inputs.pod&&!inputs.pod.certain)rolls.pod=(await roll("1d6")).total;
  if(!hit.collision){for(const layer of [inputs.near,...inputs.center,inputs.far])rolls.selections.push(await randomIndex(layer.length));rolls.location=await randomIndex(inputs.center.length);if(inputs.lowTech&&!inputs.cycle&&hit.weapon)rolls.passThrough=(await roll("1d6")).total;}
  let plan=vehicleHitPlan(inputs,hit,rolls);
  // Personal interception is rolled only for occupants actually struck.
  if(!hit.collision)for(const event of plan.result.events.filter(event=>event.id.startsWith("crew:")&&event.received>0)) {
    const id=event.id.slice(5),gear=inputs.gear[id],worn=gear.jacket!==undefined;if(gear.kit===null&&gear.vest===null&&!worn)continue;
    // Each layer's die is rolled only when damage is left for it: the back unit, the flak jacket, the armored vest.
    const kit=gear.kit!==null?(await roll("1d6")).total:6,past=personalInterception({amount:event.received,kitDP:gear.kit??0,kitDie:kit,kitOn:gear.kitOn??1}).kit;
    const jacket=worn&&event.received>past?(await roll("1d6")).total:6,stopped=personalInterception({amount:event.received,kitDP:gear.kit??0,kitDie:kit,kitOn:gear.kitOn??1,jacketDP:gear.jacket??0,jacketDie:jacket}).total;
    const vest=gear.vest!==null&&event.received>stopped?(await roll("1d6")).total:6;
    rolls.personal[id]={kit,vest,...(worn?{jacket}:{})};
  }
  if(Object.keys(rolls.personal).length)plan=vehicleHitPlan(inputs,hit,rolls);
  return {actor,side:inputs.side,amount:hit.amount,open:inputs.open,doorRoll,exposure:plan.exposure,armor:plan.armor,opposite:plan.opposite,result:plan.result,inputs,rolls,plan};
}

// progress: a queued hit's {key, hitId, record}, or null. A queued tire hit is one step (interception, tire and handling in one update); its interception and tire-loss events are kept in the record for the crash and hazards after it, each run once.
async function damageTireDetailed(actor, index, hit, state, progress=null) {
  const tireIndex=finite(index,"Tire index",{min:0,max:actor.system.tires.length-1,integer:true});
  const amount=finite(hit.amount,"Tire damage",{min:0,integer:true});
  // The interception and events come from the GM-only record, never the marker.
  const done=stepDone(actor,progress,"tire")!==undefined?stepResult(progress,"tire")??null:undefined;
  // With its saved inputs and die: a shroud change exactly when a working shroud at the tire's corner was rolled for and intercepted, and then that shroud.
  // An armored hub is the same: tried only for a side shot at its own tire, with a second die, when damage is left.
  const guardDue=done=>{const inputs=stepResult(progress,"plan:tire")?.inputs,dice=stepResult(progress,"dice:tire"),guard=Array.isArray(inputs?.guards)?inputs.guards.find(entry=>Array.isArray(entry)&&entry[1]===done.tire.corner&&(entry[5]??0)===tirePair(inputs.tires,done.tire.index)):undefined,rolled=Boolean(guard&&hit.wheelDamage&&!hit.mine&&amount>0);
    const hub=Array.isArray(inputs?.hubs)?inputs.hubs.find(entry=>Array.isArray(entry)&&entry[3]===done.tire.index&&hubFaces(entry[1],hit.side)):undefined,hubOpen=Boolean(hub&&hit.wheelDamage&&!hit.mine&&amount>0&&hubFaces(hub[1],hit.side)),first=rolled?1:0;
    // With no shroud to stop the damage first, an open hub is always rolled for.
    if(!plain(inputs)||!Array.isArray(dice)||dice.length<first||dice.length>first+(hubOpen?1:0)||(hubOpen&&!rolled&&dice.length!==1))return undefined;
    return {guard:rolled&&wheelguardIntercept(inputs.design,done.tire.corner,dice[0].total)?guard[0]:null,hub:dice.length>first&&hubIntercept(dice[first].total)?hub[0]:null};};
  const dueMatches=done=>{const due=guardDue(done);return due!==undefined&&(done.guard?.id??null)===due.guard&&(done.hub?.id??null)===due.hub;};
  if(done!==undefined&&!(plain(done)&&isCount(done.amount)&&isText(done.summary)&&isTireEvents(done.events)&&plain(done.tire)&&done.tire.index===tireIndex&&isText(done.tire.corner)&&(done.guard===null||plain(done.guard))&&(done.hub==null||plain(done.hub))&&dueMatches(done)))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
  let intercepted,tireReports,excess=0;
  if(done) {
    intercepted=done;tireReports=await updateTires(actor,null,state,hit.travelHeading,{events:done.events,hit:{progress},onLoss:hit.onLoss,at:hit.controlAt??null,inherit:hit.inherit!==false});
  } else {
    const tires=actor.system.tires.map(tire=>({...tire.toObject?.()??tire}));
    // Field audit, inputs read before the interception roll: tires, handling, HC, refresh fields, design, active suspension and working shrouds.
    const found=progress?stepBase(actor,a=>({tires:a.system.tires,hc:[a.system.handling,a.system.handlingClass],refresh:handlingEquipmentFields(a,operationalItems(a)),design:a.system.design,suspension:tireOptions(a).activeSuspension,guards:workingWheelguards(a.items.contents).map(item=>[item.id,item.system.guardCorner,item.system.guardArmor,item.system.guardMetal,item.system.armorType,guardPair(item)]),...(hubs=>hubs.length?{hubs}:{})(workingHubs(a.items.contents).filter(item=>!item.system.onSidecar).map(item=>[item.id,item.system.guardCorner,item.system.guardArmor,hubTireIndex(a.system.tires,item.system.guardCorner),item.system.armorType,...(isMetalHub(item)?[item.system.guardMetal]:[])]))})):null;
    const dice=stepDice(progress,"tire",roll);
    // A mine's tire damage is never intercepted by a wheelguard, as for contact mines (damageTires).
    intercepted=hit.mine?{amount,summary:""}:await interceptWheelguard(actor,tireIndex,{...hit,amount},dice);
    // What gets past the shroud meets the hub (Compendium 1990 p. 85); a mine is under the wheel, not beside it.
    const hubbed=hit.mine?{amount:intercepted.amount,summary:""}:await interceptHub(actor,tireIndex,{...hit,amount:intercepted.amount},dice);
    intercepted={...intercepted,amount:hubbed.amount,summary:[intercepted.summary,hubbed.summary].filter(Boolean).join("; "),...(hubbed.hub?{hub:hubbed.hub}:{})};
    await dice.save();
    const before=tires[tireIndex].value;
    tires[tireIndex].value=Math.max(0,before-intercepted.amount);
    excess=Math.max(0,intercepted.amount-before);
    if(hit.wheelDamage&&before>0&&!tires[tireIndex].value)Object.assign(tires[tireIndex],{wheelLost:true,missing:true});
    // A fire weapon that harmed the tire: the fire is saved with the damage (Classic pp. 31, 48-49). Napalm has its own rule (napalmTireFire).
    const effects=tireFireChanges(actor.system,!hit.napalm&&tires[tireIndex].value<before?[tireIndex]:[],{modifier:hit.fireModifier,expires:state.turn+(hit.burnDuration??0)});
    // The plan names the tire and shroud it changes, before and after, so a retry finding either changed stops.
    const shroud=intercepted.guard?actor.items.get(intercepted.guard._id):null,armorOf=system=>({plastic:system.guardArmor.value,metal:system.guardMetal.value});
    const hubItem=intercepted.hub?actor.items.get(intercepted.hub._id):null;
    const plan={tire:{index:tireIndex,corner:tires[tireIndex].corner,before,after:tires[tireIndex].value},guard:shroud?{id:shroud.id,before:armorOf(shroud.system),after:armorOf(intercepted.guard.system)}:null,...(hubItem?{hub:{id:hubItem.id,before:isMetalHub(hubItem)?armorOf(hubItem.system):{plastic:hubItem.system.guardArmor.value},after:isMetalHub(hubItem)?{plastic:intercepted.hub.system.guardArmor.value,metal:intercepted.hub.system.guardMetal?.value??hubItem.system.guardMetal.value}:{plastic:intercepted.hub.system.guardArmor.value}}}:{})};
    tireReports=await updateTires(actor,tires,state,hit.travelHeading,{onLoss:hit.onLoss,at:hit.controlAt??null,inherit:hit.inherit!==false,hit:{progress,found,effects,items:[intercepted.guard,intercepted.hub].filter(Boolean),value:{amount:intercepted.amount,summary:intercepted.summary,...plan}}});
  }
  if(intercepted.guard||intercepted.hub)await settleExternalWebs(actor);
  // A shot that harms only people and tires, stopped whole by a shroud or hub, did no damage: no hazard.
  const hazard=hit.wheelDamage&&!(hit.softOnly&&intercepted.amount===0)&&damageHazard(hit.controlAmount??amount,{oversized:isOversizedBody(actor.system.design.body)});
  const control=hazard?await controlOnce(actor,progress,"hazard","the damage hazard",()=>applyControl(actor,hazard,2,state,hit.travelHeading,{progress})):"";
  return {contact:intercepted,report:`${actor.name}: tire ${tireIndex+1} ${done?`damage was already recorded (${done.amount} damage)`:`took ${intercepted.amount} damage`}${intercepted.summary?`; ${intercepted.summary}`:""}${[...tireReports,control].filter(Boolean).length?`; ${[...tireReports,control].filter(Boolean).join("; ")}`:""}`,excess};
}
// Plain copies of items with nested item changes ({_id, system}) merged in.
const merged=(base,change)=>Object.fromEntries([...new Set([...Object.keys(base??{}),...Object.keys(change)])].map(key=>[key,key in change?(plain(change[key])&&plain(base?.[key])?merged(base[key],change[key]):change[key]):base[key]]));
const withChanges=(items,changes)=>items.map(item=>{const change=changes.find(entry=>entry._id===item.id);const system=JSON.parse(JSON.stringify(item.system));return change?{id:item.id,name:item.name,type:item.type,system:merged(system,change.system??{})}:item;});
// Tire-loss events kept in a tire step's marker.
const isTireEvents=value=>plain(value)&&Number.isSafeInteger(value.classChange)&&typeof value.handlingLost==="boolean"&&typeof value.forcedCrash==="boolean"&&Array.isArray(value.hazards)&&value.hazards.every(hazard=>plain(hazard)&&isText(hazard.corner)&&isCount(hazard.difficulty));
async function damageTireIndex(actor, index, hit, state, progress) {
  return (await damageTireDetailed(actor, index, hit, state, progress)).report;
}
// A queued hit's control check runs once: its write carries the step's marker, and a retry finding it skips the check.
async function controlOnce(actor,progress,step,label,run) {
  return stepDone(actor,progress,step)!==undefined?`${actor.name}: ${label} from this hit already applied`:await run();
}
// A hazard skipped for an unable driver is recorded, so a retry skips it too; one whose dice saved but is no longer due stops for the GM.
async function hazardOnce(actor,progress,due,run,hazard=false) {
  const open=progress&&stepDone(actor,progress,"hazard")===undefined;
  if(open&&stepResult(progress,"hazard")?.skipped===true)return "";
  if(due)return controlOnce(actor,progress,"hazard","the damage hazard",run);
  if(progress&&stepDone(actor,progress,"hazard")===undefined&&["dice:hazard","plan:hazard","base:hazard"].some(name=>stepResult(progress,name)!==undefined))throw new Error(`${actor.name}: the damage hazard this hit began is no longer due (its driver or the sidecar changed); nothing more was applied. ${RECONCILE}`);
  if(open&&hazard)await keepResult(progress,"hazard",{skipped:true});
  return "";
}

// A grenade gone off inside the vehicle (Sacha, 2026-12-23): every interior
// component takes the full roll in one step; armor is not involved, and the
// occupants take their own queued personal hits.
async function damageInterior(actor,hit,progress) {
  // A box of grenades inside has no DP to lose (Classic p. 34; #16): the GM decides what the blast does to it.
  const inside=reachableBoxes(actor.items.contents),boxNote=tellGm(actor,inside,boxSentence(struckBoxText(inside)));
  const amount=finite(hit.amount,"Damage",{min:1,max:6,integer:true});
  if(stepDone(actor,progress,"interior")!==undefined) {
    const kept=stepResult(progress,"interior");
    if(!plain(kept)||!Array.isArray(kept.items))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    return `${actor.name}: the interior blast damage was already recorded (${kept.items.length} component${kept.items.length===1?"":"s"}).${boxNote}`;
  }
  const plan=interiorComponentDamage(interiorComponents(actor.items.contents),amount);
  const current=encounter();
  const gasPaths=gasHitPaths(actor,plan.map(entry=>({id:entry.id,loss:entry.from.durability-entry.to.durability})),hit,current);
  const paths=entry=>({"system.durability.value":entry.to.durability,...(entry.to.rockets!==undefined?{"system.rockets":entry.to.rockets}:{}),...(entry.to.armor!==undefined?{"system.componentArmor.value":entry.to.armor}:{}),...gasPaths.get(entry.id)});
  // Its inputs are the components it reaches and their DP and rockets, read again before the write.
  const reached=target=>interiorComponents(target.items.contents).map(item=>[item.id,item.system.durability.value,item.system.rockets??0,...(componentArmorShield(item.system)?[componentArmorShield(item.system)]:[])]);
  const engineTankDamaged=hit.engineTankFireModifier>0&&plan.some(entry=>entry.to.durability<entry.from.durability&&["plant",IDLE_PLANT,"fuelTank"].includes(actor.items.get(entry.id)?.system.kind));
  const interiorUpdate={...(plan.length?{items:plan.map(entry=>itemChange(entry.id,paths(entry)))}:{}),...(engineTankDamaged?{"system.turnState.fireEffects":[...(actor.system.turnState?.fireEffects??[]),{modifier:hit.engineTankFireModifier,expires:current.turn}]}:{})};
  await stepUpdate(actor,progress,"interior",interiorUpdate,`${actor.name}: the interior blast damage`,{items:plan.map(({id,from,to})=>({id,from,to}))},progress?stepBase(actor,reached):null);
  await refreshHandlingEquipment(actor);
  const parts=plan.map(entry=>`${entry.name} ${entry.from.armor!==undefined?`component armor ${entry.from.armor} → ${entry.to.armor}, `:""}DP ${entry.from.durability} → ${entry.to.durability}${entry.to.durability?"":" (destroyed)"}`);
  return `${actor.name}: ${amount} interior blast damage to every interior component${parts.length?`; ${parts.join("; ")}`:"; no interior component with DP left"}.${boxNote}`;
}
const windShellDeps = {encounterCounter,tokenPose,applyControl,async refreshPerformance(actor) {
  await refreshHandlingEquipment(actor);
  await refreshCargoWeight(actor);
}};
async function damageVehicle(actor, hit, state, prepared, progress=null) {
  if(hit.skirt) {
    const hover=hoverStateOf(actor);
    if(stepDone(actor,progress,"damage")!==undefined)return actor.name+": skirt hit already applied.";
    if(hover.skirts[hit.skirt]?.value>0) {
      const plan=await hoverPartDamage(actor,{part:"skirt",position:hit.skirt,damage:hit.amount},
        {roll,crewActor:()=>vehicleDriver(actor,state),pilotSkill:(veh,person)=>driverAbility(veh,person).skill},hover,edition(state));
      await stepUpdate(actor,progress,"damage",plan.patch,actor.name+" skirt damage");
      return actor.name+": "+plan.detail+plan.ctrl.note+".";
    }
  }
  if(hit.foil) {
    const {report,damaged}=await damageFoil(actor,hit,progress);
    const hazard=damaged?damageHazard(hit.controlAmount??hit.amount,{oversized:isOversizedBody(actor.system.design.body)}):0;
    const control=await hazardOnce(actor,progress,hazard&&hasController(actor,state),
      ()=>applyControl(actor,hazard,2,state,hit.travelHeading,{progress,driven:true}),Boolean(hazard));
    return control?report+" "+control:report;
  }
  const chute=!prepared&&await interceptChute(actor,hit,progress,roll);
  if(chute) {
    const report=actor.name+": "+chute.report;
    if(hit.chute||chute.loss>=hit.amount)return report;
    const excess={...hit,amount:hit.amount-chute.loss,controlAmount:hit.controlAmount??hit.amount};
    return report+" "+await damagePastShell(actor,excess,state,prepared,progress);
  }
  // A cycle's radar coat lies over its wind shell (Compendium 1990 p. 87).
  const coat = !prepared && await interceptCoat(actor,hit,state,progress);
  if (coat) {
    await windShellDeps.refreshPerformance(actor);
    const onward = {...hit,amount:hit.amount-coat.loss,controlAmount:hit.controlAmount??hit.amount};
    if (onward.amount > 0) return `${coat.report} ${await damageShelled(actor,onward,state,prepared,progress)}`;
    return `${actor.name}: ${coat.report} ${await stoppedHitHazard(actor,hit,state,progress)}`.trimEnd();
  }
  return damageShelled(actor,hit,state,prepared,progress);
}
async function damageShelled(actor, hit, state, prepared, progress) {
  const shell = !prepared && await interceptWindShell(actor,hit,state,progress,windShellDeps);
  if (!shell) return damagePastShell(actor,hit,state,prepared,progress);
  if (shell.remaining) {
    const excess = {...hit,amount:shell.remaining,controlAmount:hit.controlAmount??hit.amount,
      ...(shell.spentFireproof?{fireproofLess:0}:{})};
    return `${shell.report} ${await damagePastShell(actor,excess,state,prepared,progress)}`;
  }
  const control = await stoppedHitHazard(actor,hit,state,progress);
  return `${actor.name}: ${shell.report}${control ? " "+control : ""}`;
}
// The control check for a hit that a cycle's outer covering stopped whole.
async function stoppedHitHazard(actor, hit, state, progress) {
  const hazard = hit.softOnly ? 0 : damageHazard(hit.controlAmount??hit.amount);
  return hazardOnce(actor,progress,hazard && hasController(actor,state),
    ()=>applyControl(actor,hazard,2,state,hit.travelHeading,{progress,driven:true,at:hit.controlAt??null,
      onLoss:hit.onLoss??null,inherit:hit.inherit!==false,surface:hit.surface??null,...(hit.aloft?{aloft:true}:{})}),Boolean(hazard));
}
// Napalm mines thrown at a tire (Compendium 1990 pp. 77, 81) set the vehicle alight as they do anywhere else on it. The
// fire is a step of its own after the tire's, so a retry never adds it twice.
async function napalmTireFire(actor,hit,state,progress) {
  const design=actor.system.design,step="tireFire";
  if(!hit.napalm||!fireTakes(hit,{...edition(state),armorType:design.armorType,tireFireproof:allTires(design,"tireFireproof")}))return "";
  const expires=state.turn+(hit.burnDuration??0),read=a=>a.system.turnState?.fireEffects??[];
  const effect={modifier:hit.fireModifier,expires,...(deluxe(state)?{thermalDamage:hit.amount,thermalTurn:state.turn}:{})};
  if(stepDone(actor,progress,step)===undefined)await stepUpdate(actor,progress,step,{"system.turnState.fireEffects":[...read(actor),effect]},`${actor.name}: the napalm's fire`,{},progress?stepBase(actor,read):null);
  return `napalm fire modifier +${hit.fireModifier} through turn ${expires}`;
}
async function damagePastShell(actor, hit, state, prepared, progress=null) {
  if (hit.interior === true) return damageInterior(actor, hit, progress);
  // A hit that harms only people and tires (Compendium 1990 p. 76) does nothing to anything but a tire or a cycle's own body.
  if (hit.softOnly && hit.tire === undefined && (hit.sidecar === true || hit.bedBox === true || hit.turret || hit.searchlight || hit.rack || hit.station || hit.carrier || hit.pod || !isCycleBody(actor.system.design.body) || !["front", "rear", "left", "right"].includes(hit.side ?? "front"))) return `${actor.name}: ${SOFT_NOTHING}; nothing is damaged.`;
  if (hit.tire !== undefined) {
    const report=await damageTireIndex(actor,hit.tire,hit,state,progress),fire=await napalmTireFire(actor,hit,state,progress);
    return fire?`${report}; ${fire}`:report;
  }
  if (hit.directItemId) {
    const report = await damageDirectWeapon(actor, hit, progress, state);
    await settleDependents(actor);
    await refreshHandlingEquipment(actor);
    const hazard = damageHazard(hit.controlAmount ?? hit.amount, {oversized: isOversizedBody(actor.system.design.body)});
    const control = await hazardOnce(actor, progress, hazard && hasController(actor,state), () => applyControl(actor, hazard, 2, state, hit.travelHeading, {progress, driven: true}), Boolean(hazard));
    return control ? `${report} ${control}` : report;
  }
  if(hit.pintle) {
    const {shieldDamage,loss}=await pintleHit(actor,hit,progress,roll);
    await settleDependents(actor);
    const hazard=damageHazard(hit.controlAmount??hit.amount,{oversized:isOversizedBody(actor.system.design.body)});
    const control=await hazardOnce(actor,progress,hazard&&hasController(actor,state),()=>applyControl(actor,hazard,2,state,hit.travelHeading,{progress,driven:true}),Boolean(hazard));
    return actor.name+": standing weapon lost "+loss+" DP, shield lost "+shieldDamage+"."+(control?" "+control:"");
  }
  const decoy=hit.turret&&hit.fakeTurret;
  if (decoy || hit.searchlight || hit.rack || hit.station || hit.carrier) {
    // The light's DP takes the hit, but Classic's hazard table (p. 15) rates
    // enemy fire by the damage the vehicle takes, so the control check applies.
    // A cargo rack (Catalog from Hell p. 79) and a car-top carrier (Compendium 1990 p. 88) are targets of their own in the same way.
    // A fake turret saves the roof, but the same enemy-fire hazard applies.
    let report;
    if(decoy) {
      const result=await damageFakeTurret(actor,hit,progress);
      if(result.missing)return result.report;
      report=result.report;
    } else {
      report = hit.carrier ? await damageCarrier(actor, hit, progress) : hit.rack ? await damageRack(actor, hit, progress, state, tokenPose) : hit.station ? await damageStation(actor, hit, progress) : await damageSearchlight(actor, hit, progress);
      await settleExternalWebs(actor);
    }
    const hazard = damageHazard(hit.controlAmount ?? hit.amount,{oversized:isOversizedBody(actor.system.design.body)});
    const control = await hazardOnce(actor, progress, hazard && hasController(actor,state), () => applyControl(actor, hazard, 2, state, hit.travelHeading, {progress, driven: true}), Boolean(hazard));
    return control ? `${report} ${control}` : report;
  }
  if (hit.sidecar === true) return damageSidecar(actor, hit, state, {roll: pickRoll, randomIndex, injuryProtection, protectionGear, occupants, hasController, injurePerson: injureQueued, damageHazard, applyControl, hazardOnce, settleDependents, refreshHandlingEquipment, progress});
  if (hit.weapon && !hit.collision && !hit.turret && !prepared) {
    const hitSide = hit.side ?? "front";
    const cycleRoute = isCycleBody(actor.system.design.body) && ["front", "rear", "left", "right"].includes(hitSide);
    const trikeRoute = !cycleRoute && isTrikeBody(actor.system.design.body) && hitSide === (actor.system.design.reversed ? "rear" : "front");
    // Every trike hit's route inputs (the design, reversal and, for its exposed-wheel side, the wheel below) stay inputs of each later step, reread right before each writes.
    if (progress && !cycleRoute && isTrikeBody(actor.system.design.body)) {const reversed = Boolean(actor.system.design.reversed); progress.route = {seen: {trike: true, reversed}, read: () => ({trike: isTrikeBody(actor.system.design.body), reversed: Boolean(actor.system.design.reversed)})};}
    // A retry checks the route the hit began on (a cycle hit, a trike's
    // location roll or the body's record) before any route by the current
    // design: a design changed meanwhile (body, reversal) stops for the GM.
    if (progress) {
      const began = stepDone(actor, progress, "cycle") !== undefined ? "cycle" : stepResult(progress, "trikeWheel") !== undefined ? "trike" : progress.record.inputs !== undefined || progress.record.rolls !== undefined || stepDone(actor, progress, "damage") !== undefined ? "body" : null;
      if (began && (began === "cycle" ? !cycleRoute : began === "trike" ? !trikeRoute : cycleRoute || trikeRoute)) throw new Error(`${actor.name}: the vehicle's design changed since this hit began; nothing more was applied. Check what it applied. ${RECONCILE}`);
    }
    if (cycleRoute) {
      // A cycle's hit is not yet split into steps: a queued one marks its
      // start, and a retry after that stops for the GM instead of repeating it.
      if (progress) {
        if (stepDone(actor, progress, "cycle") !== undefined) throw new Error(`${actor.name}: this cycle hit may be partly applied (its effects are not yet separate steps); check what it applied, apply the rest by hand, then discard the hit.`);
        await stepUpdate(actor, progress, "cycle", {}, `${actor.name}: the cycle hit's start`);
        // The design is read again after the marker's wait, before any damage.
        if (!(isCycleBody(actor.system.design.body) && ["front", "rear", "left", "right"].includes(hitSide))) throw new Error(`${actor.name}: the vehicle's design changed since this hit began; nothing more was applied. Check what it applied. ${RECONCILE}`);
      }
      const cycleReport = await damageCycleWeaponHit(actor, hit, state, {roll, randomIndex, damageTireDetailed,
        onDirectWheel:contact=>{if(progress)progress.directWheel=contact;}, occupants, hasController, injurePerson, damageHazard, applyControl: (target, difficulty, table, at, heading, options) => applyControl(target, difficulty, table, at, heading, {...options, queued: Boolean(progress)}), settleDependents, settleAerodynamics, refreshHandlingEquipment});
      // Dischargers on the cycle's facing struck (Compendium 1990 p. 85); a shot at the rider strikes no facing.
      const cycleLost = hit.rider ? null : await dischargerLoss(actor, hit, hitSide, progress);
      return cycleLost ? `${cycleReport}; ${cycleLost}` : cycleReport;
    }
    if (trikeRoute) {
      const wheelSide = actor.system.design.reversed ? "rear" : "front";
      {
        // A queued hit keeps its location roll and the route it chose (the
        // wheel at a corner, or the body) in the GM-only record, so a retry goes
        // the same way; a recorded wheel that is gone stops for the GM.
        const kept = stepResult(progress, "trikeWheel");
        // Without a route, or with one the later steps contradict (a wheel route
        // with body records, a body route with tire records), the record is
        // malformed: a fresh location roll could strike twice.
        const bodySeen = progress && (progress.record.inputs !== undefined || progress.record.rolls !== undefined || stepDone(actor, progress, "damage") !== undefined);
        const wheelSeen = progress && (stepDone(actor, progress, "tire") !== undefined || ["tire", "plan:tire", "dice:tire"].some(name => stepResult(progress, name) !== undefined));
        if (progress && (kept === undefined ? bodySeen || wheelSeen || stepDone(actor, progress, "hazard") !== undefined || stepResult(progress, "dice:hazard") !== undefined : kept?.wheel ? bodySeen : wheelSeen)) throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
        // A recorded route must be exactly the one its roll and recorded wheel presence give (wheel, corner and body alike).
        const expected = kept => {const check = trikeExposedWheelHit({reversed: Boolean(actor.system.design.reversed), side: hitSide, roll: kept.roll}), wheel = check.wheelHit && kept.present; return {roll: kept.roll, wheel, corner: wheel ? check.tireCorner : null, present: kept.present};};
        if (kept !== undefined && !(plain(kept) && Number.isSafeInteger(kept.roll) && kept.roll >= 2 && kept.roll <= 12 && typeof kept.present === "boolean" && Object.keys(kept).length === 4 && sameFacts(kept, expected(kept)))) throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
        let route = kept;
        if (!route) {
          // The route's inputs (the design and whether the exposed wheel is present) are read before the roll, so a change during it never alters the saved route.
          const reversed = Boolean(actor.system.design.reversed), present = actor.system.tires.some(t => t.corner === wheelSide), total = (await roll("2d6")).total, check = trikeExposedWheelHit({reversed, side: hitSide, roll: total});
          const wheel = check.wheelHit && present;
          route = {roll: total, wheel, corner: wheel ? check.tireCorner : null, present};
          if (progress) await keepResult(progress, "trikeWheel", route);
        }
        // The design is read again after the roll and the route's save, before any damage.
        if (progress && !(isTrikeBody(actor.system.design.body) && hitSide === (actor.system.design.reversed ? "rear" : "front"))) throw new Error(`${actor.name}: the vehicle's design changed since this hit began; nothing more was applied. Check what it applied. ${RECONCILE}`);
        // So is the exposed wheel: one added or removed since the route's inputs never sends the hit another way.
        if (progress && route.present !== actor.system.tires.some(t => t.corner === wheelSide)) throw new Error(`${actor.name}: the ${wheelSide} wheel this hit's route was worked out with was ${route.present ? "removed" : "added"}; nothing more was applied. ${RECONCILE}`);
        // The route's inputs stay inputs of every later step (the wheel or body damage, the hazard), reread right before each writes.
        if (progress) progress.route = {seen: {trike: true, reversed: wheelSide === "rear", present: route.present}, read: () => ({trike: isTrikeBody(actor.system.design.body), reversed: Boolean(actor.system.design.reversed), present: actor.system.tires.some(t => t.corner === wheelSide)})};
        if (route.wheel) {
          const idx = actor.system.tires.findIndex(t => t.corner === route.corner);
          if (idx < 0) throw new Error(`${actor.name}: the ${route.corner} wheel this hit struck is gone; nothing more was applied. ${RECONCILE}`);
          // A critical hit on the wheel, which has no armor, does double (Deluxe 1985 p. 18).
          const report = await damageTireIndex(actor, idx, {...hit, ...(hit.ignoresArmor === true ? {amount: hit.amount * 2} : {}), wheelDamage: true}, state, progress);
          return `${actor.name} trike (${wheelSide} 2d6=${route.roll}): exposed ${wheelSide} wheel hit; ${report}`;
        }
      }
    }
  }
  if(prepared&&prepared.actor!==actor)throw new Error("Prepared damage target differs.");
  const keyed=prepared?null:progress;
  // A saved damage step always works from the record (one that lost it is malformed).
  if(keyed&&(keyed.record.inputs!==undefined||keyed.record.rolls!==undefined||stepDone(actor,keyed,"damage")!==undefined)) {
    // A retry works the damage out again from the stored inputs and rolls, never the vehicle as it is now.
    const {inputs}=keyed.record,plan=storedPlan(actor,hit,keyed.record),record=plan.record,recorded=stepDone(actor,keyed,"damage")!==undefined;
    const {control,injuryReports,shorted}=await runHitSteps(state,actor,hit,keyed,plan,inputs);
    return `${actor.name}: ${record.amount} damage to ${inputs.bedBox?`armored box ${record.side}`:record.side}${recorded?" was already recorded":" (from this hit's record)"}; ${podText(record)}armor absorbed ${record.absorbed}; ${record.remaining} penetrated${magazineLossText(inputs,plan)}${armorBypassText(inputs,record.side)}${shorted?`; ${shorted}`:""}${control?`; ${control}`:""}${injuryReports.length?`; ${injuryReports.join("; ")}`:""}`;
  }
  const prep=prepared??await prepareVehicleDamage(actor,hit,state),{side,amount,open,doorRoll,exposure,armor,inputs,rolls,plan}=prep;
  // Saved before the first effect, so every retry applies the same damage.
  if(keyed){const record={...keyed.record,inputs,rolls};await saveHitRecord(keyed.key,record);keyed.record=record;}
  const {control,injuryReports,shorted}=await runHitSteps(state,actor,hit,keyed,plan,inputs);
  return `${actor.name}: ${amount} damage to ${inputs.bedBox?`armored box ${side}`:side}; ${podText(plan.record)}armor absorbed ${armor.absorbed}; ${armor.remaining} penetrated${plan.passedThrough?` (pass-through 1d6=${rolls.passThrough}: shot passed straight through)`:""}${magazineLossText(inputs,plan)}${armorBypassText(inputs,side)}${open?`; open ${inputs.sunroof?"sunroof":"door"}: ${doorRoll?rollReport("1d6",doorRoll):"area-effect split"}, ${exposure.direct} direct interior damage`:""}${shorted?`; ${shorted}`:""}${control?`; ${control}`:""}${injuryReports.length?`; ${injuryReports.join("; ")}`:""}`;
}
// Whether stored rolls hold every die the inputs call for: door die, one pick per layer, location, and interception dice for exactly the struck crew wearing a kit or vest.
function rollsComplete(inputs,hit,rolls) {
  const die=value=>Number.isSafeInteger(value)&&value>=1&&value<=6,pick=(value,length)=>Number.isSafeInteger(value)&&value>=0&&value<Math.max(1,length);
  if(inputs.open&&!hit.burst?!die(rolls.door):rolls.door!==null)return false;
  if(inputs.lowTech&&!inputs.cycle&&!hit.collision&&hit.weapon?!die(rolls.passThrough):rolls.passThrough!==undefined)return false;
  // A pod on the side struck has its die, and its facts; no pod, no die.
  if(inputs.pod===undefined?rolls.pod!==undefined:!(plain(inputs.pod)&&isText(inputs.pod.id)&&Number.isSafeInteger(inputs.pod.capacity)&&inputs.pod.capacity>=1&&inputs.pod.capacity<=4&&isCount(inputs.pod.armor)&&Array.isArray(inputs.pod.weapons)&&inputs.pod.weapons.every(entry=>plain(entry)&&isText(entry.id)&&entry.id.startsWith("item:")&&isCount(entry.value))&&(inputs.pod.certain===undefined?die(rolls.pod):inputs.pod.certain===true&&rolls.pod===undefined)))return false;
  if(!Array.isArray(rolls.selections)||!plain(rolls.personal)||!Array.isArray(inputs.center))return false;
  const layers=hit.collision?[]:[inputs.near,...inputs.center,inputs.far];
  if(rolls.selections.length!==layers.length||!layers.every((layer,index)=>Array.isArray(layer)&&pick(rolls.selections[index],layer.length)))return false;
  if(hit.collision?rolls.location!==0:!pick(rolls.location,inputs.center.length))return false;
  // Every recorded crew member needs gear facts, before their dice are checked.
  const count=value=>value===null||(Number.isSafeInteger(value)&&value>=0);
  // A turret's gunner, when the hit has one: a single crew entry.
  if(inputs.cupola!==undefined&&!(Array.isArray(inputs.cupola)&&inputs.cupola.length===1&&plain(inputs.cupola[0])&&isText(inputs.cupola[0].id)&&inputs.cupola[0].id.startsWith("crew:")&&isCount(inputs.cupola[0].value)))return false;
  if(!plain(inputs.gear)||![...inputs.center.flat(),...(inputs.cupola??[])].filter(entry=>isText(entry?.id)&&entry.id.startsWith("crew:")).every(entry=>{const gear=inputs.gear[entry.id.slice(5)];return plain(gear)&&count(gear.kit)&&count(gear.vest)&&(gear.jacket===undefined||(isCount(gear.jacket)&&isText(gear.jacketId)));}))return false;
  const struck=hit.collision?[]:vehicleHitPlan(inputs,hit,{...rolls,personal:{}}).result.events.filter(event=>event.id.startsWith("crew:")&&event.received>0).map(event=>event.id.slice(5)).filter(id=>plain(inputs.gear?.[id])&&(inputs.gear[id].kit!==null||inputs.gear[id].vest!==null||inputs.gear[id].jacket!==undefined));
  const ids=Object.keys(rolls.personal);
  return ids.length===struck.length&&struck.every(id=>plain(rolls.personal[id])&&die(rolls.personal[id].kit)&&die(rolls.personal[id].vest)&&(inputs.gear[id].jacket===undefined?rolls.personal[id].jacket===undefined:die(rolls.personal[id].jacket)));
}
// Whether stored inputs carry the item facts (pod, rockets) for every item their layers name, so a pod's rocket loss is never dropped.
function itemsComplete(inputs) {
  const layers=[inputs.near,inputs.far,inputs.turret,...(Array.isArray(inputs.center)?inputs.center:[])];
  if(!layers.every(Array.isArray))return false;
  return layers.flat().every(entry=>!plain(entry)||!isText(entry.id)||!entry.id.startsWith("item:")||(()=>{const info=inputs.items[entry.id.slice(5)];return plain(info)&&typeof info.pod==="boolean"&&isCount(info.rockets);})());
}
function storedPlan(actor,hit,record) {
  const face=value=>plain(value)&&isCount(value.plastic)&&isCount(value.metal);
  try{if(plain(record.inputs)&&plain(record.rolls)&&record.inputs.barrier===false&&Number.isSafeInteger(record.inputs.turn)&&plain(record.inputs.faces)&&Object.values(record.inputs.faces).every(face)&&plain(record.inputs.items)&&itemsComplete(record.inputs)&&rollsComplete(record.inputs,hit,record.rolls))return vehicleHitPlan(record.inputs,hit,record.rolls);}catch{}
  throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
}

// The fields an item write sets.
// What a hit's plan read: its inputs but the turn.
const hitFacts=({turn,...facts})=>facts;
const ITEM_PATHS={durability:"system.durability.value",rockets:"system.rockets",armor:"system.componentArmor.value",podArmor:"system.guardArmor.value"};
// A vehicle hit's steps, each once when queued: damage (armor, fire, items in one update), each crew injury, airfoils and hazard; dependents and handling equipment are worked out again from what is saved.
async function runHitSteps(state,actor,hit,progress,plan,inputs) {
  const record=plan.record,armorBlock=inputs.bedBox?actor.system.bedBoxArmor:actor.system.armor,armorPath=inputs.bedBox?"system.bedBoxArmor":"system.armor";
  // A plant-shorting rocket that damages an electric plant empties it (Compendium 1990 p. 77). Read from the hit's own plan, so a retry says the same.
  const electric=gasEngineOf(actor.items.contents)?null:actor.items.find(item=>item.system.kind==="plant"&&item.system.location!=="cargo"),shorted=plantShorted(hit,plan.items,electric?.id);
  // An idle second plant holds its own charge, and loses it in the same way.
  const idle=idlePlant(actor.items.contents),idleShorted=plantShorted(hit,plan.items,idle?.id),shortedCharge=id=>idleShorted&&id===idle.id?{"system.power.value":0}:{};
  if(stepDone(actor,progress,"damage")===undefined) {
    // Its absolute values apply only over the armor the hit found (bypassed facings are left untouched).
    if(progress)for(const entry of [record,record.far].filter(Boolean)){if(inputs.bypassed?.includes(entry.side))continue;const now=armorBlock?.[entry.side]??{value:0,metal:0};if(now.value!==entry.from.plastic||now.metal!==entry.from.metal)throw new Error(`${actor.name}: the ${inputs.bedBox?`armored box ${entry.side}`:entry.side} armor changed since this hit struck; nothing was applied. Restore it to retry. ${RECONCILE}`);}
    // Its penetration used the crew's protection, so a change to it (after a cancelled damage write) stops the hit before any write.
    const crewCheck=()=>{for(const {id,received} of record.crew??[]){const person=game.actors.get(id);if(person&&!sameFacts(personGear(person),inputs.gear[id]))throw new Error(`${actor.name}: the protection of ${person.name}, whom this hit injures (${received} damage), changed since it struck; nothing was applied. ${RECONCILE}`);}
    // Every person it injures must still exist, or none of it applies.
    for(const {id,received} of record.crew??[])if(!game.actors.get(id))throw new Error(`${actor.name}: crew member ${id} this hit injures (${received} damage) no longer exists; nothing was applied. ${RECONCILE}`);};
    if(progress)crewCheck();
    // So do its item values: a weapon destroyed or reloaded meanwhile is never restored.
    if(progress)for(const entry of plan.items){const item=actor.items.get(entry.id),now={durability:item?.system.durability.value,rockets:item?.system.rockets??0,armor:componentArmorShield(item?.system),podArmor:item?.system.guardArmor?.value??0};if(!item||Object.keys(entry.from).some(field=>now[field]!==entry.from[field]))throw new Error(`${actor.name}: ${item?.name??"an item"} this hit damages changed since it struck or is gone; nothing was applied. Restore it to retry. ${RECONCILE}`);}
    // Every other fact the plan read (each item's place, mount, pod and rockets, the cage, doors and crew) must be as it was read.
    if(progress&&!sameFacts(hitFacts(inputs),hitFacts(hitInputs(actor,hit,state))))throw new Error(`${actor.name}: an item or crew member this hit's damage was worked out from was moved, reconfigured, added or removed since it struck; nothing was applied. Restore it to retry. ${RECONCILE}`);
    const update={};
    for(const entry of [record,record.far].filter(Boolean)){if(inputs.bypassed?.includes(entry.side))continue;Object.assign(update,{[`${armorPath}.${entry.side}.value`]:entry.to.plastic,[`${armorPath}.${entry.side}.metal`]:entry.to.metal});}
    if(plan.breached)update["system.sealBreached"]=true;
    const receivers=hit.bedBox?[]:actor.items.filter(item=>item.system.kind==="laserReceiver"&&item.system.location!=="cargo"&&
      item.system.durability.value>0&&plan.penetrations.includes(item.system.mount));
    if(record.fire)update["system.turnState.fireEffects"]=[...(actor.system.turnState.fireEffects??[]),structuredClone(record.fire)];
    const ignitable=componentFireMark(hit,plan.items.filter(entry=>entry.to.durability<entry.from.durability).map(entry=>actor.items.get(entry.id)).filter(Boolean),{...edition(state),turn:turnKey(state),previous:actor.system.turnState.componentFire});
    if(ignitable)update["system.turnState.componentFire"]=replace(ignitable);
    // A hit on the power plant can scramble driving or gunnery software at the end of the turn (Compendium 1990 p. 88).
    if(plan.items.some(entry=>entry.to.durability<entry.from.durability&&actor.items.get(entry.id)?.system.kind==="plant")&&!surgeProtectedAtHit(actor.items.contents,plan.items.map(entry=>({id:entry.id,durability:entry.to.durability}))))update["system.turnState.plantHit"]=turnKey(state);
    if(shorted)update["system.power.value"]=0;
    // A combustion engine or fuel tank records the hit in the same write (#28).
    const gasPaths=gasHitPaths(actor,plan.items.map(entry=>({id:entry.id,loss:entry.from.durability-entry.to.durability})),hit,state);
    const items=plan.items.map(entry=>itemChange(entry.id,{...Object.fromEntries(Object.entries(entry.to).map(([field,value])=>[ITEM_PATHS[field],value])),...shortedCharge(entry.id),...gasPaths.get(entry.id)}));
    // An unkeyed hit writes its items after, as before (a collision watches each write).
    if(receivers.length)update.items=receivers.map(item=>itemChange(item.id,{"system.durability.value":0}));
    if(progress&&items.length)update.items=[...(update.items??[]),...items];
    // Its inputs: every fact the plan read (hitFacts), crew and gear included.
    await stepUpdate(actor,progress,"damage",update,`${actor.name}: this hit's damage`,undefined,progress?stepBase(actor,target=>hitFacts(hitInputs(target,hit,state))):null);
    if(!progress&&items.length)await actor.updateEmbeddedDocuments("Item",plan.items.map(entry=>({_id:entry.id,...Object.fromEntries(Object.entries(entry.to).map(([field,value])=>[ITEM_PATHS[field],value])),...shortedCharge(entry.id),...gasPaths.get(entry.id)})));
  }
  const injuryReports=[],boxes=struckBoxes(actor,plan.result.events);
  if(boxes.length)injuryReports.push(tellGm(actor,boxes,struckBoxText(boxes)));
  for(const {id,received,kit,vest,jacket} of record.crew??[]) {
    const person=game.actors.get(id);
    if(!person) {
      if(progress)throw new Error(`${actor.name}: crew member ${id} this hit injures (${received} damage) no longer exists; nothing more was applied. ${RECONCILE}`);
      injuryReports.push(`crew member ${id}, whom this hit injures (${received} damage), is gone: not applied; the GM applies it by hand if it still applies`);continue;
    }
    // An injury still to apply needs the protection the hit was worked out with (its inputs).
    if(progress&&stepDone(person,progress,`injury-${person.id}`)===undefined&&!sameFacts(personGear(person),inputs.gear[id]))throw new Error(`${actor.name}: the protection of ${person.name}, whom this hit injures (${received} damage), changed since it struck; nothing more was applied. ${RECONCILE}`);
    injuryReports.push(await injurePerson(person,received,state,{weaponHit:!hit.collision,kitInterceptionDie:kit??undefined,jacketInterceptionDie:jacket??undefined,vestInterceptionDie:vest??undefined,physicalImpact:Boolean(hit.collision),flamethrower:hit.flamethrower===true,cause:hit.cause??(hit.collision?"collision":"weapon penetration"),progress,inputs:personGear}));
  }
  if(inputs.bedBox)await settleExternalWebs(actor);
  else {
    await settleDependents(actor,armorLossFlags(actor.system.armor));
    // Front and rear airfoils take a body hit (never a turret hit), both faces in one update.
    const past=record.amount-(record.coated?1:0); // what a radar coat let through
    if(!hit.turret&&!progress) {
      await settleAerodynamics(actor,record.side,past);
      if(plan.result.remaining)await settleAerodynamics(actor,plan.opposite,plan.result.remaining);
    } else if(!hit.turret&&stepDone(actor,progress,"aero")===undefined) {
      // Its inputs are its changes, worked out again before the write.
      const aero=target=>{const changes=new Map();for(const [side,amount] of [[record.side,past],...(plan.result.remaining?[[plan.opposite,plan.result.remaining]]:[])])for(const {_id,...paths} of aerodynamicUpdates(target,side,amount))changes.set(_id,{...changes.get(_id),...paths});return [...changes];};
      const changes=aero(actor);
      await stepUpdate(actor,progress,"aero",changes.length?{items:changes.map(([id,paths])=>itemChange(id,paths))}:{},`${actor.name}: the airfoil damage`,undefined,stepBase(actor,aero));
    }
    // Dischargers on the facing struck (never a turret hit).
    if(!hit.turret){const lost=await dischargerLoss(actor,hit,record.side,progress);if(lost)injuryReports.push(lost);}
  }
  await refreshHandlingEquipment(actor);
  // A radar coat that is gone weighs nothing.
  if(record.coated)await refreshCargoWeight(actor);
  // A hit that carries its own hazard (a pedestrian struck, p. 15) is checked like any road hazard, whoever is at the wheel.
  const own=hit.hazard!==undefined,hazard=own?hit.hazard:hit.collision?0:damageHazard(hit.controlAmount??record.amount,{oversized:isOversizedBody(actor.system.design.body)});
  const control=await hazardOnce(actor,progress,hazard&&(own||hasController(actor,state)),()=>applyControl(actor,hazard,2,state,hit.travelHeading,{at:hit.controlAt??null,onLoss:hit.onLoss??null,inherit:hit.inherit!==false,surface:hit.surface??null,progress,driven:!own,...(hit.aloft?{aloft:true}:{})}),Boolean(hazard));
  const lost=[shorted&&"the power plant",idleShorted&&"the idle power plant"].filter(Boolean).map(name=>`${name} is shorted and loses all its power`).join("; ");
  return {control,injuryReports,shorted:lost};
}

// Compendium 1990 p. 85: a hit on a facing that carries dischargers knocks one off on a 1 on one die; a collision or
// roll destroys every one there. Once for a queued hit: its die is kept with the step and the loss is one marked update.
// Only a discharger still holding its charge counts: a fired one is an empty shell with nothing left to lose.
const workingDischargers=(target,side)=>target.items.contents.filter(item=>item.type==="weapon"&&isDischarger(item.system)&&item.system.mount===side&&item.system.location!=="cargo"&&!item.system.onSidecar&&item.system.durability.value>0&&(item.system.ammunition?.value??0)>0).map(item=>item.id);
async function dischargerLoss(actor,hit,side,progress=null) {
  if(progress&&stepDone(actor,progress,"dischargers")!==undefined)return "";
  const began=progress&&["dice:dischargers","plan:dischargers","base:dischargers"].some(name=>stepResult(progress,name)!==undefined);
  const ids=workingDischargers(actor,side);
  if(!ids.length&&!began)return "";
  const base=progress?stepBase(actor,target=>workingDischargers(target,side)):null,dice=stepDice(progress,"dischargers",roll);
  const die=hit.collision||!ids.length?null:await dice("1d6"),lost=dischargersLost(ids,{collision:Boolean(hit.collision),die:die?.total??null});
  await dice.save();
  const names=lost.map(id=>actor.items.get(id)?.name??"a discharger");
  if(progress)await stepUpdate(actor,progress,"dischargers",lost.length?{items:lost.map(id=>itemChange(id,{"system.durability.value":0}))}:{},`${actor.name}: the discharger loss`,undefined,base);
  else if(lost.length)await actor.updateEmbeddedDocuments("Item",lost.map(id=>({_id:id,"system.durability.value":0})));
  if(!ids.length)return "";
  if(hit.collision)return `${names.join(", ")} on the ${side} destroyed by the impact`;
  return `discharger check on the ${side} ${rollReport("1d6",die)}: ${lost.length?`${names[0]} destroyed`:"none lost"}`;
}

// A queued temporary-effect hit (a concussion's clocks, #19): its die was
// rolled when it was queued, and it is written in one marked update, so a
// retried phase end never applies it twice.
async function applyEffectHit(person,hit,progress,state) {
  if(person.type!=="driver")throw new Error(`${person.name} is not a person, so temporary effects cannot be applied; nothing was applied. ${RECONCILE}`);
  if(stepDone(person,progress,"effects")!==undefined)return `${person.name}: ${hit.cause} effects from this hit already applied`;
  // A tear gas roll is weighed against the clocks as they are when it is written.
  const {update,report}=hit.gas?tearGasUpdate(person,hit.effectRoll,{...hit.gas,...edition(state)}):afflictionUpdate(person,hit.personalEffects,{...edition(state),cause:hit.effectRoll==null?hit.cause:`${hit.cause}, effect 1d6 ${hit.effectRoll}${hit.effectBonus?` +${hit.effectBonus} for cover`:""}`,phaseOffset:hit.phaseOffset??0});
  await stepUpdate(person,progress,"effects",update,`${person.name}'s ${hit.cause} effects`);
  return report;
}
// A bag of oil or paint on a vehicle (Compendium 1990 p. 77), as one marked update: it spoils the aim of those inside
// as paint does, through the later of this coat and any it already has. A paint bag on the front doubles the penalty.
async function applyCoatHit(vehicle,hit,progress) {
  if(vehicle.type!=="vehicle")throw new Error(`${vehicle.name} is not a vehicle, so it cannot be coated; nothing was applied. ${RECONCILE}`);
  if(stepDone(vehicle,progress,"coat")!==undefined)return `${vehicle.name}: this bag's coat already applied`;
  const local=vehicle.system.turnState??{},until=hit.coat.until,longer=Number.isFinite(until)&&until>(local.paintedUntil??0),double=hit.coat.double===true&&Number.isFinite(until)&&until>(local.paintedDouble??0),glow=hit.coat.glow===true&&local.glowing!==true;
  await stepUpdate(vehicle,progress,"coat",{...(glow?{"system.turnState.glowing":true}:{}),...(longer?{"system.turnState.paintedUntil":until}:{}),...(double?{"system.turnState.paintedDouble":until}:{})},`${vehicle.name}'s coat`);
  return `${vehicle.name}: ${hit.cause??"bag"}; ${longer||double?`${hit.coat.double===true?"-4":"-2"} to hit through turn ${until}`:"already coated at least as long"}${hit.coat.glow===true?"; it glows for the rest of the encounter":""}.`;
}
// A foam grenade's effect on one vehicle (Classic pp. 33, 36), as one marked
// update: its fire put out, its windows foamed, or both. Foamed windows use
// the paint record; the later of the two ends it, so the -2 is never doubled.
const clearFoamHits=(state,uuid)=>{if(!state?.foamHits||!Object.hasOwn(state.foamHits,uuid))return false;const {[uuid]:_gone,...rest}=state.foamHits;state.foamHits=rest;return true;};
async function applyFoamHit(vehicle,hit,progress) {
  if(vehicle.type!=="vehicle")throw new Error(`${vehicle.name} is not a vehicle, so foam cannot be applied; nothing was applied. ${RECONCILE}`);
  if(stepDone(vehicle,progress,"foam")!==undefined)return `${vehicle.name}: foam from this grenade already applied`;
  const out=hit.foam.extinguish===true&&(hit.inside?vehicle.system.burning===true:vehicleAlight(vehicle.system)),until=hit.foam.foamedUntil,painted=vehicle.system.turnState?.paintedUntil??0;
  const foamed=Number.isFinite(until)&&until>painted;
  await stepUpdate(vehicle,progress,"foam",{...(out?hit.inside?{"system.burning":false}:firesOut(vehicle.system):{}),...(foamed?{"system.turnState.paintedUntil":until}:{})},`${vehicle.name}'s foam`);
  const parts=[hit.foam.extinguish===true?(out?"fire put out":"no longer burning"):null,Number.isFinite(until)?(foamed?`windows foamed, -2 to hit through turn ${until}`:"windows already coated at least as long"):null].filter(Boolean);
  return `${vehicle.name}: ${hit.cause??"foam grenade"}; ${parts.join("; ")}.`;
}
// Resolves the queue head as recorded steps, then shifts it in one save. `context` adds a contact mine's movement callbacks (never saved).
async function resolveQueueHead(state,summaries,context=()=>({}),{contact=false}={}) {
    const hit = state.pending[0], key = pendingHitKey(state);let target=null,webLocation=null;
    try {
      // One check at entry: the active GM resolves this encounter's queue head.
      const now=encounter();
      if(!primaryGM()||!now.active||now.id!==state.id||pendingHitKey(now)!==key)throw Object.assign(new Error("The encounter changed while this phase end was resolved; refresh before advancing."),{guard:true});
      target=await fromUuid(hit.actorUuid);
      // A gone target with a record, a hold or a started mark waits for the GM.
      if(!target&&(state.hitStarted===key||legacyHeld(state,key,hit,null)||hasHitRecord(key)))throw new Error(`its target is gone while the hit is recorded or held; check what it may have applied. ${RECONCILE}`);
      if(target){
      // The record first: one this version cannot use stops as malformed before a hold asks for acknowledgment.
      const record=await hitRecord(key,target.uuid,hitSteps(target),hit),progress={key,hitId:record.hitId,record};
      await holdLegacyHit(state,target,key,hit);
      // The non-secret started mark (the key), saved after the record and before any effect: a record lost after it stops the hit.
      if(state.hitStarted!==key){state.hitStarted=key;await saveEncounter(state);}
      const poseOf=()=>{const activeTokens=target.getActiveTokens(false,true),token=recordedEncounterScene(state)?linkedFoot(target,encounterScene(state)):activeTokens.find(t=>t.parent.id===canvas.scene?.id)??activeTokens[0];if(!token)return null;const shape=tokenPose(token);return {scene:token.parent.id,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};};
      const targetPose=target.type==="driver"?poseOf():null;
      const tagOrigin=state.fight?.now?.origins?.[0]??null,beforeHealth=target.type==="driver"?target.system.health.value:null;
      const shield=target.type==="driver"&&hit.gunshield&&hit.weapon&&!hit.coat&&!hit.foam&&!hit.needleDrug&&!hit.gas&&!hit.personalEffects?await pintleHit(await fromUuid(hit.shieldVehicle),hit,progress,roll):null;
      if(shield?.shieldDamage)summaries.push("Standing mount shield absorbed "+shield.shieldDamage+".");
      if(!hit.webLight&&(!shield||shield.overflow))summaries.push(hit.coat?await applyCoatHit(target,hit,progress):hit.foam?await applyFoamHit(target,hit,progress):hit.needleDrug?await applyNeedleHit(target,hit,state):hit.gas||hit.personalEffects?await applyEffectHit(target,hit,progress,state):target.type==="driver"?await protectedInjury(target,shield?.overflow??hit.amount,state,{...(hit.collision?{physicalImpact:true}:{weaponHit:true}),...(hit.ignoresArmor===true?{bypassArmor:true}:{}),fromFront:hit.fromFront===true,flamethrower:hit.flamethrower===true,vehicleEffect:hit.vehicleEffect??"full",pose:targetPose,livePose:poseOf,cause:hit.collision?hit.cause??"collision":"weapon hit"},progress):await damageVehicle(target,{...hit,...context(hit)},state,undefined,progress));
      if(target?.type==="vehicle"&&hit.foam&&!vehicleAlight(target.system))clearFoamHits(state,target.uuid);
      if(hit.laser===true&&target.type==="vehicle"&&target.items.contents.some(laserWeb))
        webLocation=struckLocation(target.system,target.items.contents,hit,progress.record,progress.directWheel??stepResult(progress,"tire"));
      // Optional Road Atlas 3 (p. 46) Tag scoreboard: damaging the marked target passes the mark (#311).
      if(!hit.coat&&!hit.foam&&!hit.gas&&!hit.personalEffects&&(hit.amount??0)>0) {
        const dealt=target.type==="driver"?Math.max(0,beforeHealth-target.system.health.value):hit.amount;
        if(dealt>0) {
          if(target.type==="vehicle"&&target.system.autopilot?.engaged)summaries.push(target.name+(drivingByComputer(target,state)?": autopilot reports damage":": autopilot offline after damage. Disengage for manual control"));
          const tagNote=await tagOnHitApplied(state,{attackerUuid:hit.attackerUuid??tagOrigin?.vehicle??tagOrigin?.person??null,targetUuid:target.uuid,damage:dealt,resolveName:async uuid=>(await fromUuid(uuid))?.name??uuid});
          if(tagNote)summaries.push(tagNote);
        }
      }
      }
    } catch(error) {
      // A stop leaves its note; an entry-guard failure or a GM no longer active leaves the queue to the active GM.
      if(error.guard||!primaryGM()){error.publicMessage??=handoffMessage(key);throw error;}
      // Public chat never gets a queued hit's own error text (set before the stop note, which refines it).
      error.publicMessage??=stopPublicMessage(key,false);
      if(!error.held)await stopNote(key,target?.name??"A removed actor",error);
      throw error;
    }
    // The count advances with the shift in one save, so the next hit gets a new key; its notes leave with it and its record is cleared after.
    // Check the actual roof after the queued hit (including metal armor
    // and earlier hits). Save the exit deadline with the queue advance.
    if(target?.type==="vehicle"&&hit.collapseTurns){
      const roof=target.system.armor?.top;
      if((roof?.value??0)+(roof?.metal??0)>0){
        state.collapseTraps??={};
        state.collapseTraps[target.uuid]=Math.max(state.collapseTraps[target.uuid]??0,phaseStamp(state)+turnLength(state)*hit.collapseTurns);
        summaries.push(`${target.name}: top armor held, occupants trapped for ${hit.collapseTurns} turns`);
      }
    }
    state.pending.shift(); state.resolvedHits=(state.resolvedHits===undefined?0:state.resolvedHits)+1;
    if(state.hitStarted===key)state.hitStarted=null;
    settleHitNotes(state,key);
    try{await saveEncounter(state);}
    catch(error){
      // A save that landed but could not be read back settled the hit: read again, nothing to discard.
      let head,known=false;try{const now=encounter();head=now.pending?.length?pendingHitKey(now):null;known=true;}catch{}
      if(known&&head!==key){error.message+=` Hit ${key} settled (its queue save landed); check the phase report, there is nothing to discard.`;error.publicMessage??=`Hit ${key} settled, but the phase end then failed; the GM has the reason. Advance again.`;await clearHitRecords().catch(()=>{});throw error;}
      error.publicMessage??=primaryGM()?stopPublicMessage(key,false):handoffMessage(key);
      await stopNote(key,target?.name??"A removed actor",error);throw error;
    }
    // The hit is settled and cannot be replayed by a queue retry. Fire from
    // surviving gear before advancing to any rocket following this beam.
    if(webLocation&&!target.system.destroyed)
      summaries.push(...await answerLaser(target,webLocation,hit,state,{contact}));
}

async function buildVehicle(actor,state) {
  if (state.active) throw new Error("Update the design between encounters.");
  // A first build with a combustion engine needs its publication allowed; a built vehicle keeps working (#27, #28).
  if(!actor.system.initialized) {
    const allowed=worldPublications();
    // Classic retains its individual source checks below, including Truck Stop.
    if(isDeluxeRuleset(worldRuleset())&&!worldAllowedFamilies().has(constructionFamily(actor.system.design.body)))throw new Error("This vehicle family requires an allowed publication.");
    for(const item of actor.items.contents)if(item.system.location!=="cargo")requireCraftFit(item,actor.system.design,allowed);
  }
  if(!actor.system.initialized&&isGasEngine(actor.system.design.plant)) {
    requireAllowedSource("A combustion engine",GAS_SOURCE,worldPublications());
    for(const mod of actor.system.design.engineMods??[])if(engineModSource(mod))requireAllowedSource(ENGINE_MOD_NAMES[mod],engineModSource(mod),worldPublications());
  }
  if(!actor.system.initialized&&turretFrame(actor.system.design.sidecar))requireAllowedSource("A turret sidecar",SIDECAR_TURRET_SOURCE,worldPublications());
  // Radar-proof armor on any part of a first build (Compendium 1990 p. 50).
  if(!actor.system.initialized&&[actor.system.design.armorType,...(actor.system.design.sidecar?[actor.system.design.sidecarArmorType]:[]),actor.system.design.fanArmorType,...actor.items.filter(item=>item.system.location!=="cargo").map(item=>item.system.armorType)].some(radarProofType))
    requireAllowedSource("Radar-proof armor",RADAR_PROOF_SOURCE,worldPublications());
  if(!actor.system.initialized&&isRacingBody(actor.system.design.body))requireAllowedSource("A racing body",RACING_SOURCE,worldPublications());
  if(!actor.system.initialized&&(isCarTrailer(actor.system.design.body)||actor.system.design.hitch))requireAllowedSource("Car trailers and hitches",CAR_TRAILER_SOURCE,worldPublications());
  if(!actor.system.initialized&&isBigRigBody(actor.system.design.body))requireAllowedSource("Tractors and 40-foot trailers",BIG_RIG_SOURCE,worldPublications());
  if(!actor.system.initialized&&wheelSpecs(actor.system.design).some(spec=>spec.slick))requireAllowedSource("A racing slick tire",SLICK_SOURCE,worldPublications());
  if(!actor.system.initialized&&wheelSpecs(actor.system.design).some(spec=>spec.snowTire))requireAllowedSource("A snow tire",SNOW_TIRE_SOURCE,worldPublications());
  if(!actor.system.initialized&&wheelSpecs(actor.system.design).some(spec=>spec.tire===PLASTIC_CORE))requireAllowedSource("A plastic-core tire",PLASTIC_CORE_SOURCE,worldPublications());
  if(!actor.system.initialized&&actor.items.some(fittedFeed))requireAllowedSource("A shared magazine",SHARED_SOURCE,worldPublications());
  if(!actor.system.initialized&&pintleOf(actor.items.contents))requireAllowedSource("Standing mount",PINTLE_SOURCE,worldPublications());
  if(!actor.system.initialized&&actor.items.some(item=>item.type==="weapon"&&item.system.weaponCover&&item.system.location!=="cargo"))requireAllowedSource("Weapon concealment",COVER_SOURCE,worldPublications());
  if(!actor.system.initialized&&actor.items.some(item=>item.type==="weapon"&&item.system.portPatch&&item.system.location!=="cargo"))requireAllowedSource("A firing-port cover",PORT_PATCH_SOURCE,worldPublications());
  if(!actor.system.initialized&&actor.system.design.windShell)requireAllowedSource("Cycle wind shell",WIND_SHELL_SOURCE,worldPublications());
  if(!actor.system.initialized&&actor.system.design.streamlined)requireAllowedSource("Streamlining",BODY_OPTIONS_SOURCE,worldPublications());
  if(!actor.system.initialized&&actor.system.design.sloped)requireAllowedSource("Sloped armor",BODY_OPTIONS_SOURCE,worldPublications());
  if(!actor.system.initialized&&actor.items.some(item=>item.system.ammoEjector||item.system.stabilized||item.system.sponson||item.system.protectedAmmo||item.system.kind==="sponson"||item.system.retractableBlade))
    requireAllowedSource("Vehicle fittings",{publication:"catalog-from-hell-1992",page:48},worldPublications());
  if(!actor.system.initialized&&actor.items.some(item=>item.system.naval?.type||item.system.naval?.blueGreen))
    requireAllowedSource("Naval equipment",{publication:"compendium-2e-1990",page:78},worldPublications());
  if(!actor.system.initialized&&craftFitted(actor))
    requireAllowedSource("Craft fittings",{publication:"catalog-from-hell-1992",page:isHelicopterBody(actor.system.design.body)?121:126},worldPublications());
  if(!actor.system.initialized&&actor.system.design.cabExtension)requireAllowedSource("Pickup cab extension",{publication:"catalog-from-hell-1992",page:71},worldPublications());
  if(!actor.system.initialized&&actor.system.design.lightFrame)requireAllowedSource("A lightweight frame",LIGHT_FRAME_SOURCE,worldPublications());
  for(const [key,name] of Object.entries({...BOOSTER_NAMES,extraCells:EXTRA_CELLS_NAME}))if(!actor.system.initialized&&actor.system.design[key])requireAllowedSource(name,PLANT_BOOSTER_SOURCE,worldPublications());
  // High-output cells are from the 2036 Catalog Update (p. 22).
  if(!actor.system.initialized&&actor.system.design.highOutputCells){requireAllowedSource(HIGH_OUTPUT_NAME,HIGH_OUTPUT_SOURCE,worldPublications());if(isGasEngine(actor.system.design.plant))throw new Error(HIGH_OUTPUT_FAMILY);}
  if(!actor.system.initialized&&Number(actor.system.design.luxuryPassengers??0)>0)requireAnySource("Luxury bus seating",luxurySeatSources(actor.system.design.body),TRUCK_STOP_SOURCE,worldPublications());
  const original=originalConstruction(actor.system.design,actor.system.originalConstruction,actor.system.initialized||actor.items.some(item=>item.system.kind==="plant"));
  // A built vehicle keeps its power unit type unless a paid purchase changes it.
  const installedPlant=actor.system.initialized?installedPlantType(actor.system.design,actor.system.installedPlant):actor.system.design.plant;
  // Likewise its plastic armor types (Classic p. 49; a paid type change only).
  const armorTypes=builtArmorTypes(actor.system.design,actor.system.initialized?actor.system.armorTypes:{});
  // And its tire type and options (issue #23; a paid tire type change only).
  const installedTires=builtTires(actor.system.design,actor.system.initialized?actor.system.installedTires:{});
  // And its armor points: no more than were built and paid for (issue #23; Sacha, 2026-12-24). A vehicle with no
  // sidecar has no sidecar armor (the build clears it).
  const installedArmor=builtArmor(installedArmorView(actor.system),actor.system.initialized?actor.system.installedArmor:{});
  for(const trigger of actor.items.contents.filter(bumperTrigger))
    checkBumper(actor.system,actor.items.contents,trigger,trigger.system.mount,trigger.system.linkMembers,{allowEmpty:!trigger.system.triggerArmed,saved:true});
  for(const unit of actor.items.contents.filter(antiTheft))checkAlarm(actor.items.contents,unit,unit.system.linkMembers);
  const stats = designFor(actor, undefined, {sidecarAttached: Boolean(actor.system.design.sidecar)});
  if (!stats.valid) throw new Error(stats.errors.join(" "));
  const plant = actor.items.find(item=>item.system.kind==="plant");
  const fresh=!actor.system.initialized&&!plant;
  // A built engine keeps its modifications: no paid service changes them yet (#28).
  if(!fresh&&stats.engine&&plant&&Array.isArray(plant.system.gas?.mods)&&JSON.stringify([...plant.system.gas.mods].sort())!==JSON.stringify([...stats.engine.mods].sort()))throw new Error("Engine modifications are fixed once the vehicle is built; set the design's modifications back to the installed ones.");
  const armor = clone(actor.system.armor);
  for (const face of bodyFacings(actor.system.design.body)) {armor[face]??={value:0,max:0,metal:0,metalMax:0};armor[face].value=fresh?armor[face].max:Math.min(armor[face].value,armor[face].max);armor[face].metal=fresh?armor[face].metalMax:Math.min(armor[face].metal,armor[face].metalMax);}
  const corners = wheelPositions(actor.system.design,stats.wheels);
  const tires=corners.map((corner,i)=>({label:`Tire ${i+1}`,corner,value:fresh?stats.wheelProfiles[i].dp:Math.min(actor.system.tires[i]?.value??0,stats.wheelProfiles[i].dp),max:stats.wheelProfiles[i].dp,missing:fresh?false:(actor.system.tires[i]?.missing??!actor.system.tires[i]),wheelLost:fresh?false:(actor.system.tires[i]?.wheelLost??false)}));
  const basePerf=faultedPerformance(actor,afloat(actor.system)?waterPerformance(stats):stats),heliPerf=fresh?{acceleration:basePerf.acceleration,topSpeed:basePerf.topSpeed,handlingClass:null}:heliEffectivePerformance(actor.system,stats,basePerf);
  const handlingClass=actor.system.rocketFrameBent?-6:afloat(actor.system)?1:heliPerf.handlingClass!==null?heliPerf.handlingClass:stats.handlingClass-tireCondition(tires,tireOptions(actor)).penalty-(fresh?0:hoverHandlingPenalty(actor.system))+(fresh?0:heliHandlingBonus(actor.system))+terrainHandling(actor.system.design,actor.system.conditions);
  await actor.update({"system.originalGear":originalGear(actor.items.contents,actor.system.originalGear),"system.originalConstruction":original,"system.originalWeapons":actor.system.originalWeapons?.recorded?clone(actor.system.originalWeapons):weaponPlan(actor.items.contents,{legacy:!fresh}),"system.originalMagazines":actor.system.originalMagazines?.recorded?clone(actor.system.originalMagazines):magazinePlan(actor.items.contents,{legacy:!fresh}),"system.originalAccessories":actor.system.originalAccessories?.recorded?clone(actor.system.originalAccessories):accessoryPlan(actor.items.contents,{legacy:!fresh,design:actor.system.design}),"system.equipmentHandling":equipmentHandling(actor.items.contents,actor.system.conditions,actor.system.speed,actor.system.design,edition(state)),"system.activeSuspension":installedWorking(actor.items.contents,"activeSuspension")});
  const sidecarFresh = fresh || !actor.system.sidecar?.frame;
  const builtSidecarArmor = Object.fromEntries(FACINGS.map(face => {
    const src = actor.system.sidecarArmor?.[face] ?? {value: 0, max: 0, metal: 0, metalMax: 0};
    const max = src.max ?? 0, metalMax = src.metalMax ?? 0;
    return [face, {value: sidecarFresh ? max : Math.min(src.value ?? 0, max), max, metal: sidecarFresh ? metalMax : Math.min(src.metal ?? 0, metalMax), metalMax}];
  }));
  const emptySidecarArmor = Object.fromEntries(FACINGS.map(face => [face, {value: 0, max: 0, metal: 0, metalMax: 0}]));
  const builtBoxArmor = actor.system.design.bedBox ? Object.fromEntries(FACINGS.map(face => {
    const src = actor.system.bedBoxArmor?.[face] ?? {value: 0, max: 0, metal: 0, metalMax: 0};
    const max = src.max ?? 0, metalMax = src.metalMax ?? 0;
    return [face, {value: fresh ? max : Math.min(src.value ?? 0, max), max, metal: fresh ? metalMax : Math.min(src.metal ?? 0, metalMax), metalMax}];
  })) : emptySidecarArmor;
  const sidecarUpdate = actor.system.design.sidecar ? {
    "system.sidecarArmor": builtSidecarArmor,
    "system.sidecar": {
      ...(actor.system.sidecar ?? {}),
      attached: true,
      detachedSpeed: 0,
      frame: actor.system.design.sidecar,
      side: actor.system.design.sidecarSide ?? "right",
      spaces: SIDECAR_FRAMES[actor.system.design.sidecar]?.spaces ?? 2
    }
  } : {
    "system.sidecarArmor": emptySidecarArmor,
    "system.sidecar": {attached: false}
  };
  // The original armor profile is saved with the initialization itself; a vehicle built before profiles existed records
  // its armor as it is, labelled legacy.
  const originalArmor=actor.system.initialized&&actor.system.originalArmor?.recorded?clone(actor.system.originalArmor):armorPlan(actor.system.design,actor.system.armor,{legacy:!fresh});
  // The sidecar's original armor is recorded the same way, once a sidecar is part of the build.
  const originalSidecar=actor.system.design.sidecar&&!(actor.system.initialized&&actor.system.originalSidecarArmor?.recorded)?{"system.originalSidecarArmor":sidecarArmorPlan(actor.system.design,builtSidecarArmor,{legacy:!fresh})}:{};
  // An open bed's or flatbed trailer's armored weapon box records its original armor the same way.
  const originalBedBox=((isTruckBody(actor.system.design.body)&&actor.system.design.bed==="open")||isFlatbedTrailer(actor.system.design.body)||isSemiFlatbed(actor.system.design.body))&&actor.system.design.bedBox&&!(actor.system.initialized&&actor.system.originalBedBoxArmor?.recorded)?{"system.originalBedBoxArmor":bedBoxArmorPlan(actor.system.design,builtBoxArmor,{legacy:!fresh})}:{};
  const wasInitialized=Boolean(actor.system.initialized);
  const body=actor.system.design.body,trailerBody=isCarTrailer(body),semiBody=isSemiTrailer(body);
  const towInit=fresh?(rigTowInit(actor.system.design)??(trailerBody?{"system.tow":{tongueDP:trailerTongueDP(body,actor.system.design.chassis),tongueMax:trailerTongueDP(body,actor.system.design.chassis)}}:actor.system.design.hitch?{"system.tow":{hitchDP:TRAILER_HITCHES[actor.system.design.hitch][3],hitchMax:TRAILER_HITCHES[actor.system.design.hitch][3],hitchArmor:actor.system.design.hitchArmor??0,hitchArmorMax:actor.system.design.hitchArmor??0}}:{})):{};
  await actor.update({"system.turnState.driverPenalty":0,...(fresh&&isHoverBody(actor.system.design.body)?{"system.turnState.hover":replace(null)}:{}),...(fresh&&isAirCapable(actor.system.design)?{"system.turnState.heli":replace(null)}:{}),"system.initialized":true,...(original.driverSide?{}:{"system.design.driverSide":""}),"system.installedPlant":installedPlant,"system.armorTypes":armorTypes,"system.installedTires":installedTires,"system.installedArmor":installedArmor,"system.originalPlant":actor.system.originalPlant||installedPlant,"system.originalArmor":originalArmor,"system.armor":armor,"system.bedBoxArmor":builtBoxArmor,"system.acceleration":heliPerf.acceleration,"system.topSpeed":heliPerf.topSpeed,"system.handlingClass":handlingClass,"system.handling":fresh?handlingClass:Math.max(-6,Math.min(actor.system.handling,handlingClass)),"system.power":{value:fresh?stats.powerCapacity:Math.min(actor.system.power.value,stats.powerCapacity),max:stats.powerCapacity},"system.tires":tires,...sidecarUpdate,...originalSidecar,...originalBedBox,...towInit});
  // Trailers have no power plant (Compendium 1990 pp. 58, 63).
  if(!trailerBody&&!semiBody) {
  // A combustion engine's item names its engine and modifications, which is how play recognises it (#28).
  const gasRecord=stats.engine?{engine:installedPlant,mods:[...stats.engine.mods]}:null;
  const plantLocation=(isWaterBody(actor.system.design.body)||isHoverBody(actor.system.design.body)||isHelicopterBody(actor.system.design.body)||(isDragster(actor.system.design.body)&&dragsterEnginePosition(actor.system.design)==="rear"))?"rearPlant":"frontPlant";
  const plantData = {name:gasRecord?"Engine":"Power unit",type:"component",system:{kind:"plant",location:plantLocation,weight:0,cost:0,spaces:0,durability:{value:stats.plantDP,max:stats.plantDP},...(gasRecord?{gas:gasRecord}:{capacitor:{fitted:stats.capacitors}})}};
  // A working plant gains a damage point with each surge capacitor added since it was last counted (p. 51).
  const plantDp=plant?plantDpChange(plant,gasRecord?0:stats.capacitors,stats.plantDP):null;
  if (plant) await plant.update({"system.durability.max":plantDp.max,"system.durability.value":plantDp.value,"system.capacitor.fitted":plantDp.fitted,...(gasRecord?{"system.gas.engine":gasRecord.engine,"system.gas.mods":gasRecord.mods}:{})});
  else {
    if(!fresh)plantData.system.durability.value=0;
    // Created under an id chosen here, so only that document is looked for: a cancelled creation (no such document
    // returned) leaves a first build uninitialized, to be built again.
    const plantId=foundry.utils.randomID();let created=null,failure=null;
    try{created=await actor.createEmbeddedDocuments("Item",[{...plantData,_id:plantId}],{keepId:true});}catch(error){failure=error;}
    if(!created?.some(item=>item?.id===plantId)) {
      if(!wasInitialized)await actor.update({"system.initialized":false});
      throw new Error(`The power unit was not created (${failure?failure.message.replace(/\.$/,""):"its creation was cancelled"})${wasInitialized?"":"; the vehicle was left uninitialized"}. Build it again.`);
    }
  }
  }
  await resizeVehicleCounters(actor);
  return `${fresh?"Initialized":"Recalculated"} ${actor.name}: ${stats.weight} lb, $${stats.cost}, acceleration ${stats.acceleration}, top speed ${stats.topSpeed} mph.`;
}

// Acceleration and top speed after cargo weight changes, during an encounter too.
async function refreshCargoWeight(actor) {
  if(!actor.system.initialized)return;
  const {acceleration,topSpeed}=faultedPerformance(actor,afloat(actor.system)?waterPerformance(designFor(actor)):keelPerformance(actor.system,designFor(actor)));
  await actor.update({"system.acceleration":acceleration,"system.topSpeed":topSpeed});
}
function installedPerformancePatch(actor,water=afloat(actor.system),driver=null) {
  const items=operationalItems(actor),driverPenalty=driver?driverAbility(actor,driver,water).penalty:actor.system.turnState?.driverPenalty??0;
  const stats=water?waterPerformance(designFor(actor)):keelPerformance(actor.system,designFor(actor)),basePerf=faultedPerformance(actor,stats),heliPerf=heliEffectivePerformance(actor.system,stats,basePerf);
  let handlingClass=actor.system.rocketFrameBent?-6:water?stats.handlingClass-driverPenalty:heliPerf.handlingClass!==null?heliPerf.handlingClass-driverPenalty:stats.handlingClass-driverPenalty-tireCondition(actor.system.tires,tireOptions(actor)).penalty-hoverHandlingPenalty(actor.system)+heliHandlingBonus(actor.system)+terrainHandling(actor.system.design,actor.system.conditions);
  // Compendium 1990 p. 17: a coupled trailer with all tires lost on one side keeps towing HC at -3 until detached.
  const coupled=coupledTrailerActor(actor);
  if(coupled) {
    const sideOf=t=>String(t?.corner??"").includes("left")?"left":"right";
    const intact=side=>(coupled.system.tires??[]).filter(t=>sideOf(t)===side&&t.value>0&&!t.missing&&!t.wheelLost).length;
    if(intact("left")===0||intact("right")===0)handlingClass=Math.min(handlingClass,-3);
  }
  return {"system.acceleration":heliPerf.acceleration,"system.topSpeed":heliPerf.topSpeed,"system.handlingClass":handlingClass,"system.handling":Math.max(-6,Math.min(actor.system.handling,handlingClass)),"system.turnState.driverPenalty":driverPenalty,"system.equipmentHandling":equipmentHandling(items,actor.system.conditions,actor.system.speed,actor.system.design,edition()),"system.activeSuspension":installedWorking(items,"activeSuspension")};
}
async function refreshInstalledPerformance(actor) {
  if(!actor.system.initialized)return;
  await actor.update(installedPerformancePatch(actor));
  // A surge capacitor put in or taken out moves the plant's damage points with it (Compendium 1990 p. 51).
  const plant=actor.items.find(item=>item.system.kind==="plant"&&item.system.location!=="cargo"),fitted=gasEngineOf(actor.items.contents)?0:capacitorsFitted(actor.items.contents);
  if(plant&&fitted!==capacitorsCounted(plant)){const change=plantDpChange(plant,fitted);await plant.update({"system.durability.max":change.max,"system.durability.value":change.value,"system.capacitor.fitted":change.fitted});}
}

// A flare's or an illumination shell's light ends with its encounter (Compendium 1990, pp. 77, 81), so its marker is
// taken off the encounter's scene when the encounter ends. The encounter has already ended when this runs: a marker
// that cannot be removed is reported, and the next encounter's first phase end removes it.
async function clearLightMarkers(state) {
  let scene=null,ids=[];
  try {
    scene=encounterScene(state);
    ids=scene?scene.drawings.filter(drawing=>drawing.getFlag(ID,"flare")).map(drawing=>drawing.id):[];
    if(ids.length)await scene.deleteEmbeddedDocuments("Drawing",ids);
  } catch(error){gmNotice(`The light markers of the ended encounter could not be removed (${failureText(error)}).`);}
  const left=scene?ids.filter(id=>scene.drawings.some(drawing=>drawing.id===id)).length:0;
  return left?`${left===1?"A light marker":`${left} light markers`} could not be removed from the scene; delete ${left===1?"it":"them"} by hand, or the next encounter's first phase end will.`:"";
}
function startCandidateActors(startScene=canvas.scene??null) {
  const candidates=startScene?startScene.tokens.contents.filter(token=>token.actor?.type==="vehicle"||(token.actor?.type==="driver"&&token.actor.system.onFoot!==false)).map(token=>token.actor):game.actors.filter(actor=>actor.type==="vehicle");
  return [...new Map(candidates.map(actor=>[actor.uuid,actor])).values()].filter(actor=>!actor.system.destroyed);
}

// A participant, or someone aboard one, whose last change was only partly saved keeps an encounter from starting (#965).
const driversOf=(actors,state)=>[...new Set([...actors,...actors.filter(actor=>actor.type==="vehicle").flatMap(actor=>occupants(actor,state))])].filter(person=>person.type==="driver");
function openOperation(actors,state) {
  for(const person of driversOf(actors,state)){const receipt=blockingReceipt(person);if(receipt)return operationBlocks(person.name,receipt.label);}
  return "";
}

/**
 * Shared proposed-participant encounter admission projection (Spec §3.1, R5-B1).
 * Evaluates physical occupancy and shared equipment strictly against proposed participants;
 * multi-car crew reservations remain legal and return non-blocking reservation notes.
 */
export function startEncounterAdmission({scene=canvas.scene??null,state=encounter(),choices={}}={}) {
  const candidates=startCandidateActors(scene);
  const proposedState={active:false,id:"",turn:1,phase:1,participants:candidates.map(actor=>actor.uuid),collisionContacts:[]};
  const diagnostic=analyzeParticipantConflicts({participants:candidates,state:proposedState,occupantsOf:occupants});
  const repairPreview=buildRepairRosterPreview({participants:candidates,state:proposedState,occupantsOf:occupants,choices,sceneId:scene?.id??null});
  const unfinishedOperation=openOperation(candidates,proposedState);
  return {
    ok:diagnostic.ok&&!unfinishedOperation,
    unfinishedOperation,
    active:Boolean(state?.active),
    sceneId:scene?.id??null,
    candidates,
    conflicts:diagnostic.conflicts,
    doubleOccupancy:diagnostic.doubleOccupancy,
    sharedEquipment:diagnostic.sharedEquipment,
    reservations:diagnostic.reservations,
    reservationNotes:diagnostic.reservationNotes,
    repairPreview
  };
}

/** GM-only conflict diagnostic for either an active encounter or inactive proposed participants. */
export function diagnoseEncounterConflicts({state=encounter(),scene=canvas.scene??null}={}) {
  if(state?.active) {
    const participants=(state.participants??[]).map(uuid=>foundry.utils.fromUuidSync(uuid)).filter(Boolean);
    return {active:true,...analyzeParticipantConflicts({participants,state,occupantsOf:occupants})};
  }
  const admission=startEncounterAdmission({scene,state});
  return {active:false,ok:admission.ok,conflicts:admission.conflicts,doubleOccupancy:admission.doubleOccupancy,sharedEquipment:admission.sharedEquipment,reservations:admission.reservations,reservationNotes:admission.reservationNotes,collisionContacts:[],repairPreview:admission.repairPreview};
}

export const OCCUPANCY_RECONCILIATION_QUERY=`${ID}.reconcileOccupancy`;
export async function repairEncounterRoster(payload={},user=game.user) {
  return serialGM(async()=>{
    if(!primaryGM())throw new Error("Only the active GM resolves roster repairs.");
    requireGM(user);
    const current=encounter();
    if(current.active)throw new Error("Repair Roster applies before an encounter starts; use active occupancy reconciliation during an encounter.");
    const scene=canvas.scene??null,sceneId=scene?.id??null,candidates=startCandidateActors(scene);
    const proposedState={active:false,id:"",turn:1,phase:1,participants:candidates.map(actor=>actor.uuid),collisionContacts:[]};
    if(payload?.confirm!==true)return {applied:false,preview:buildRepairRosterPreview({participants:candidates,state:proposedState,occupantsOf:occupants,choices:payload?.choices??{},sceneId})};
    return applyRepairRoster({participants:candidates,state:proposedState,occupantsOf:occupants,choices:payload?.choices??{},sceneId,expectedRevision:payload?.expectedRevision,user});
  });
}

export async function reconcileOccupancyConflict(payload={},user=game.user) {
  return serialGM(async()=>{
    if(!primaryGM())throw new Error("Only the active GM reconciles active occupancy conflicts.");
    requireGM(user);
    const current=encounter();
    const participants=(current.participants??[]).map(uuid=>foundry.utils.fromUuidSync(uuid)).filter(Boolean);
    return runOccupancyReconciliation(payload,current,user,{participants,occupantsOf:occupants});
  });
}

export async function resolveOccupancyReconciliationQuery(data,{user}={}) {
  const requester=game.users.get(user?.id);
  if(!requester)throw new Error("The authenticated requesting user is unavailable.");
  if(data?.mode==="repairRoster")return repairEncounterRoster(data?.payload??{},requester);
  return reconcileOccupancyConflict(data?.payload??{},requester);
}

async function startEncounter(user) {
  requireGM(user);
  const previous=encounter();
  if(previous.active) throw new Error("End the current encounter before starting another.");
  // The scene the participants come from is the encounter's scene (#158), read once so a scene switch during setup changes neither.
  const startScene=canvas.scene??null;
  const actors=startCandidateActors(startScene);
  if(!actors.length)throw new Error("Place at least one vehicle or pedestrian in the scene.");
  // Evaluate physical occupancy and shared equipment strictly against proposed participants (R5-B1).
  const proposedState={active:false,id:"",turn:1,phase:1,participants:actors.map(actor=>actor.uuid),collisionContacts:[]};
  const occupancyCheck=analyzeParticipantConflicts({participants:actors,state:proposedState,occupantsOf:occupants});
  if(occupancyCheck.sharedEquipment.length) {
    const first=occupancyCheck.sharedEquipment[0];
    throw new Error(`Proposed participants share equipment record ${first.itemName} across ${first.vehicleNames.join(" and ")}. Resolve that shared record before starting the encounter.`);
  }
  if(occupancyCheck.doubleOccupancy.length) {
    const first=occupancyCheck.doubleOccupancy[0];
    throw new Error(`${first.personName} resolves as a physical occupant of ${first.vehicleNames.join(" and ")}. Choose a starting vehicle in Repair Roster before starting the encounter.`);
  }
  const unfinished=openOperation(actors,proposedState);
  if(unfinished)throw new Error(unfinished);
  for(const person of driversOf(actors,proposedState))await clearForChange(person);
  // No phase end is in progress in a new encounter; cleared before anything
  // is reset, so a failure here changes nothing.
  await clearPhaseDebris();
  const resetPeople=game.actors.filter(actor=>actor.type==="driver"&&(actor.system.boarding?.encounter||actor.system.personalOperation?.encounter));
  const records=[...actors,...resetPeople].flatMap(actor=>ruleDocuments(actor));
  const rules=encounterRules(records.map(record=>record.system),{ruleset:worldRuleset()});
  const originals=new Map(actors.filter(actor=>actor.type==="vehicle"&&(actor.system.initialized||actor.system.originalConstruction?.chassis)).map(actor=>[actor.uuid,originalConstruction(actor.system.design,actor.system.originalConstruction,true)]));
  // A vehicle part-way through an armor type change, or whose armor type was edited, can't take part.
  for(const actor of actors.filter(actor=>actor.type==="vehicle"&&actor.system.initialized)) {
    builtArmorTypes(actor.system.design,actor.system.armorTypes);
    builtTires(actor.system.design,actor.system.installedTires);
    builtArmor(installedArmorView(actor.system),actor.system.installedArmor);
    const left=(actor.system.service?.armorStock??[]).filter(refitStock).reduce((sum,entry)=>sum+(entry.remainingPoints??0),0);
    if(left)throw new Error(`${actor.name} is part-way through an armor type change: install the remaining ${left} paid armor points before starting an encounter.`);
  }
  const installedPlants=new Map(actors.filter(actor=>actor.type==="vehicle"&&actor.system.initialized).map(actor=>[actor.uuid,installedPlantType(actor.system.design,actor.system.installedPlant)]));
  // hitRecords: hits use the GM-only store (a valid one is kept); stepHits: light and tire hits are steps (old flag markers unread).
  const prevStamp=previous.turn>=1&&previous.phase>=1?phaseStamp(previous):0;
  const carriedExplosives=(Array.isArray(previous.explosives)?previous.explosives:[])
    .map(entry=>{
      const copy=structuredClone(entry);
      const sameScene=!startScene?.id||copy.scene===startScene.id;
      if(copy.trigger!=="timer")return copy;
      const left=Number.isInteger(copy.remainingPhases)?copy.remainingPhases:Math.max(0,(copy.detonatesAt??0)-prevStamp);
      if(sameScene){delete copy.remainingPhases;return {...copy,detonatesAt:left,placedAt:0};}
      return {...copy,remainingPhases:left};
    });
  const state = {active:true,id:foundry.utils.randomID(),...(startScene?.id?{scene:startScene.id}:{}),rules,turn:1,phase:1,participants:actors.map(actor=>actor.uuid),pending:[],hitRecords:true,stepHits:true,...(isValidStore(previous.hitStore)?{hitStore:previous.hitStore}:{}),reconcile:Array.isArray(previous.reconcile)?previous.reconcile:[],pendingSweeps:[],movementStarted:false,grenades:[],grenadeHistory:[],explosives:carriedExplosives,explosiveHistory:Array.isArray(previous.explosiveHistory)?previous.explosiveHistory.slice(-50):[],nightCombat:previous.nightCombat??false,buildingScenario:previous.buildingScenario===true};
  const reflexReports=[],reflexRolls=[];
  // Setup resets actors before the encounter is saved. Authority and the saved
  // encounter are checked again before each actor, so a handoff or another
  // start stops setup at the next actor rather than after all of them.
  const stillStarting=()=>{if(!primaryGM())throw new Error("The active GM changed while the encounter was being set up; actors set up so far keep their reset. Start the encounter again.");const saved=encounter();if(saved.active||(saved.id??"")!==(previous.id??""))throw new Error("Another encounter started while this one was being set up; actors set up so far keep their reset. End it before starting another.");};
  for(const person of game.actors.filter(actor=>actor.type==="driver"&&actor.system.boarding?.encounter)){stillStarting();await finishBoarding(person,state,{tokenPose,updatePose},{reset:true});}
  await clearEncounterEscapeState([...game.actors,...actors]);
  await clearEncounterNeedleDrugs([...game.actors,...actors]);
  for(const person of withOperations([...game.actors,...actors])){stillStarting();await clearCopy(person);}
  // Unfinished obstacle handling is cancelled; its reports (cleanup failures included) join the start summary.
  stillStarting();
  const obstacleReports=await finishRecordedObstacleOperations(state,{reset:true,tokenPose,people:withObstacleMirrors([...game.actors,...actors])});
  for(const actor of actors) {
    stillStarting();
    if(actor.type==="driver"){await startPedestrian(actor,state);const token=startScene?linkedFoot(actor,startScene):undefined;if(token&&pedestrianRoadKinds(token,state).has("paint"))await markPersonalPaint(actor);continue;}
    if(originals.has(actor.uuid))await actor.update({"system.originalConstruction":originals.get(actor.uuid)});
    if(actor.type==="vehicle"&&actor.system.initialized&&(!actor.system.armorTypes?.body||!actor.system.armorTypes?.bodyMetal||(actor.system.design.sidecar&&(!actor.system.armorTypes?.sidecar||!actor.system.armorTypes?.sidecarMetal))))await actor.update({"system.armorTypes":builtArmorTypes(actor.system.design,actor.system.armorTypes)});
    if(actor.type==="vehicle"&&actor.system.initialized&&!actor.system.installedArmor?.recorded)await actor.update({"system.installedArmor":builtArmor(installedArmorView(actor.system),{})});
    if(actor.type==="vehicle"&&actor.system.initialized&&!actor.system.installedTires?.tire)await actor.update({"system.installedTires":builtTires(actor.system.design,{})});
    if(installedPlants.has(actor.uuid)&&(!actor.system.installedPlant||!actor.system.originalPlant))await actor.update({"system.installedPlant":installedPlants.get(actor.uuid),"system.originalPlant":actor.system.originalPlant||installedPlants.get(actor.uuid)});
    if(actor.system.initialized&&!actor.system.originalWeapons?.recorded)await actor.update({"system.originalWeapons":weaponPlan(actor.items.contents,{legacy:true})});
    if(actor.system.initialized&&!actor.system.originalMagazines?.recorded)await actor.update({"system.originalMagazines":magazinePlan(actor.items.contents,{legacy:true})});
    if(actor.system.initialized&&!actor.system.originalAccessories?.recorded)await actor.update({"system.originalAccessories":accessoryPlan(actor.items.contents,{legacy:true,design:actor.system.design})});
    if(actor.system.initialized&&!actor.system.originalArmor?.recorded)await actor.update({"system.originalArmor":armorPlan(actor.system.design,actor.system.armor,{legacy:true})});
    if(actor.system.initialized&&actor.system.design.sidecar&&!actor.system.originalSidecarArmor?.recorded)await actor.update({"system.originalSidecarArmor":sidecarArmorPlan(actor.system.design,actor.system.sidecarArmor,{legacy:true})});
    await refreshInstalledPerformance(actor);
    await settleDependents(actor);
    await finishGuardOperations(actor,state,{reset:true});
    await finishTurretOperations(actor,state,{reset:true});
    await finishWindjammerOperations(actor,state,{reset:true});
    await finishRampOperations(actor,state,{reset:true});
    await finishIgnition(actor,state,{reset:true});
    // Timers use the encounter clock. Ordinary automatic settings persist across encounters.
    for(const weapon of actor.items.filter(item=>item.type==="weapon"&&item.system.timer?.device)) {
      stillStarting();
      await weapon.update({"system.automatic":false,"system.timer":idleTimer()});
      if(weapon.system.automatic||weapon.system.timer?.device)throw new Error(weapon.name+": its timer could not be cleared. Start the encounter again.");
    }
    await refreshHandlingEquipment(actor);
    const driver=vehicleDriver(actor,state),awake=driver?.type==="driver"&&driver.system.health.value>=2;
    // The reset below clears the previous encounter's jammer switch.
    const pilotReady=actor.system.autopilot?.engaged&&pilotDriving(actor.system,operationalItems(actor),{jamming:false});
    const ability=awake?driverAbility(actor,driver):{skill:0,penalty:pilotReady?pilotPenalty(operationalItems(actor)):0};
    ability.penalty-=guidanceModifier(actor.system);
    const handlingClass=actor.system.rocketFrameBent?-6:actor.system.handlingClass+(actor.system.turnState.driverPenalty??0)-ability.penalty;
    if(actor.system.autopilot?.engaged)reflexReports.push(!pilotReady?`${actor.name}: autopilot offline, no control until disengaged or restored.`:`${actor.name}: autopilot driving, handling class ${handlingClass}.`);
    let reflex=0,reflexCheck={version:1,status:"not-rolled",encounterId:state.id,reason:"driver-unavailable"};
    if(awake) {
      const result=await roll("1d6"),personalPenalty=personalReflexPenalty(driver.system),check=reflexResult(result.total,ability.skill-personalPenalty,{...edition(state),stunned:personalImpairment(driver.system,edition(state)).stunned});
      reflexRolls.push({key:actor.uuid,actor,total:check.total,modifier:check.modifier});
      reflex=check.handlingBonus;reflexCheck={version:1,status:"rolled",encounterId:state.id,driverUuid:driver.uuid,formula:"1d6",dice:[...result.dice],...check,skillModifier:ability.skill,personalPenalty};
      reflexReports.push(`${actor.name}: reflex ${rollReport("1d6",result)}, modifier ${check.modifier}, total ${check.total}, handling bonus ${check.handlingBonus}`);
    }
    // The reflex roll and the resets above wait on other work, so authority and
    // the saved encounter are checked again before this encounter's phase key is written.
    stillStarting();
    await actor.update({"system.reflex":reflex,"system.handlingClass":handlingClass,"system.handling":actor.system.rocketFrameBent?-6:edgeHandlingCap(actor,Math.max(-6,startingHandlingClass(handlingClass,reflex,edition(state)))),"system.turnState":replace({phase:phaseKey(state),spent:0,maneuvered:false,lastDirection:Math.sign(actor.system.speed)||1,stoppedTurn:actor.system.speed===0,turnStartSpeed:actor.system.speed,fireEffects:[],driverPenalty:ability.penalty,reflexCheck,...(actor.system.turnState?.boat?{boat:preserveBoatState(actor.system.turnState.boat)}:{}),...(actor.system.turnState?.hover?{hover:preserveHoverState(actor.system.turnState.hover)}:{}),...(actor.system.turnState?.heli?{heli:preserveHelicopterState(actor.system.turnState.heli)}:{}),...Object.fromEntries(["edgeCorner","edgeWheels","upsideDown","edgeSlide","rolledTo","fallenCycle"].filter(key=>actor.system.turnState[key]!=null).map(key=>[key,clone(actor.system.turnState[key])]))})});
    // Read back (#35): an encounter never starts with a participant still carrying an earlier encounter's turn state.
    if(actor.system.turnState?.phase!==phaseKey(state))throw new Error(`${actor.name}: its record could not be reset for the new encounter (a hook or the server refused the update); the encounter was not started. Start it again.`);
  }
  // Tied reflexes are rolled again until one wins, so that equal speeds always have an order (Sacha, 2026-12-25). An
  // interrupted start leaves no encounter, and the next start rolls everything anew.
  const ties=await breakReflexTies(reflexRolls,async()=>(await roll("1d6")).total);
  for(const {key,actor}of reflexRolls) {
    const tie=ties.get(key);if(!tie)continue;
    stillStarting();
    await actor.update({"system.turnState.reflexCheck":replace({...clone(actor.system.turnState.reflexCheck),tie})});
    reflexReports.push(`${actor.name}: tied reflexes, rolled again: ${tie.rolls.join(", ")}`);
  }
  // Each vehicle's damage points as the first phase begins (debris production).
  state.damageBaseline=damageBaselines(actors,{counter:encounterCounter});
  // What each automatic targeting sensor has inside as the first phase begins: only what comes in later is fired on.
  try{state.atad=targetingSnapshot(state,actors);}catch{/* a sensor that could not look now looks at the first phase end */}
  stillStarting();await resetOperations(state);
  // The new encounter replaces whatever is saved when its turn in the queue
  // comes, so a save made during the setup above cannot leave it refused
  // after the vehicles were already reset. Night combat, the
  // weather for firing and the building scenario keep their latest values.
  const started=await mutateEncounter(latest=>{
    if(latest.active||(latest.id??"")!==(previous.id??""))throw new Error("Another encounter started while this one was set up; end it before starting another.");
    const weather=latest.firingWeather??"clear";
    return {...state,nightCombat:latest.nightCombat??false,buildingScenario:latest.buildingScenario===true,firingWeather:weather==="fog"&&!deluxe(state)?"heavyRain":weather};
  });
  Object.assign(state,started);
  if(previous.id)await clearSecretSpeeds(turnKey(previous)).catch(()=>{});
  rememberVehicles(startScene,tokenPose);
  // Off-road wear follows the save; each vehicle waits until this GM still
  // resolves and the saved encounter is still the one just started.
  const wear=[];for(const actor of actors.filter(actor=>actor.type==="vehicle")){
    const current=encounter();
    if(!primaryGM()||!current.active||current.id!==state.id)throw new Error(`The encounter started, but the active GM or the encounter changed before off-road wear was checked for ${actor.name}; check off-road wear for it and later vehicles by hand.`);
    const summary=await offroadWear(actor,state);if(summary)wear.push(summary);
  }
  const reservationReport=occupancyCheck.reservationNotes.length?` ${occupancyCheck.reservationNotes.join("; ")}.`:"";
  return `Encounter started with ${actors.filter(actor=>actor.type==="vehicle").length} vehicles and ${actors.filter(actor=>actor.type==="driver").length} pedestrians. Turn 1, phase 1.${reflexReports.length?` ${reflexReports.join("; ")}.`:""}${reservationReport}${obstacleReports.length?` ${obstacleReports.join(" ")}`:""}${wear.length?` ${wear.join("; ")}`:""}`;
}

// Once per turn: the speed is written with a mark naming this encounter and
// turn, so a phase end retried after a later step failed does not slow the
// vehicle again.
async function settleEdgeSlide(actor,state) {
  let slide;try{slide=readEdgeSlide(actor.system.turnState.edgeSlide);}catch(error){return `${actor.name}: ${error.message}`;}
  const mark=`${state.id}:${state.turn}`;
  if(actor.system.turnState.edgeSlideTurn===mark)return `${actor.name}: this turn's slide slowing was already applied (${actor.system.speed} mph)`;
  const speed=slideSpeed(actor.system.speed,slide),done=speed===0;
  const result=await confirmedWrite(()=>actor.update({"system.speed":speed,"system.turnState.edgeSlideTurn":mark,...(done?{"system.turnState.edgeSlide":null}:{})}),()=>actor.system.speed===speed&&actor.system.turnState.edgeSlideTurn===mark&&(!done||actor.system.turnState.edgeSlide==null));
  if(!result.saved){if(result.error)gmNotice(`${actor.name}: the slide's slowing was not saved (${rejectionText(result.error)}).`);return `${actor.name}: the slide's slowing was not saved (the GM has the reason); GM sets the speed`;}
  await refreshHandlingEquipment(actor);
  return `${actor.name}: slides${slide.roof?" on its roof":""}, ${speed} mph${done?"; stopped":""}`;
}
// Classic p. 40, by Sacha's ruling of 2026-12-26 (p. 9 says the end of the turn): handling recovers as a turn begins.
// The mark is written with it, so an advance retried after a later step failed never recovers twice.
function turnStartRecovery(actor,state) {
  if(actor.system.rocketFrameBent)return {"system.handling":-6,"system.handlingClass":-6,"system.turnState.recovered":turnKey(state)};
  const mark=turnKey(state);
  if(actor.system.turnState.recovered===mark)return {};
  const driver=vehicleDriver(actor,state),able=driver?.system.health.value>=2;
  return {"system.handling":edgeHandlingCap(actor,recoverHandling({stunned:Boolean(driver&&personalImpairment(driver.system,edition(state)).stunned),...edition(state),handling:actor.system.handling,handlingClass:actor.system.handlingClass,skill:drivingByComputer(actor,state)?actor.system.turnState.driverPenalty:able?driverAbility(actor,driver).skill:0,reflex:able&&!substituteOf(actor.system)?actor.system.reflex:0})),"system.turnState.recovered":mark};
}
async function offroadWear(actor,state) {
  const results=[];
  for(let check=0;check<offroadWearChecks(actor.system.design,actor.system.conditions,actor.system.speed,edition(state));check++) {
    const dice=(await roll("2d6")).total;
    const exposed=wheelSpecs(actor.system.design).find(spec=>!spec.offroad&&spec.tire!=="solid");
    const effect=offroadWearEffect({...actor.system.design,offroad:false,tire:exposed?.tire??"solid"},dice);
    let outcome="no damage";
    if(effect==="underbody"&&(actor.system.armor.underbody.value>0||actor.system.armor.underbody.metal>0))outcome=await damageVehicle(actor,{side:"underbody",amount:1,controlAmount:0},state);
    if(effect==="tire"&&actor.system.tires.length) {
      const index=await randomIndex(actor.system.tires.length);
      const spec=wheelSpec(actor.system.design,index);
      if(spec.offroad||spec.tire==="solid"){results.push("2d6 "+dice+": no damage");continue;}
      const consequences=await updateTires(actor,actor.system.tires.map((tire,i)=>({...tire.toObject?.()??tire,value:i===index?Math.max(0,tire.value-offroadTireWear(spec)):tire.value})),state);
      outcome=`${actor.system.tires[index].label}: ${offroadTireWear(spec)===1?"one point":"two points of"} wear, ${actor.system.tires[index].value} DP remaining${consequences.length?` (${consequences.join("; ")})`:""}`;
    }
    results.push(`2d6 ${dice}: ${outcome}`);
  }
  return results.length?`${actor.name}, off-road wear: ${results.join("; ")}.`:"";
}

// Before any hit, on the active GM: an encounter from before hit records gets
// its legacy cutoff (legacyHitCutoff), and one saved by the earlier record
// version loses its hit records, which every client could read (hitProgress).
// A queue head they name may be partly applied, so it is held for the GM like
// a legacy hit (legacyHold).
function migrateHitProgress(state) {
  if(state.hitProgress===undefined)return false;
  // Kept until the queue head can be named, so a hit they record is held.
  let key=null;
  if(state.pending?.length){try{key=pendingHitKey(state);}catch{return false;}}
  // An acknowledgment from before the records were dropped releases nothing.
  if(key&&(!plain(state.hitProgress)||Object.keys(state.hitProgress).some(id=>id.split("|")[1]===key))){state.legacyHold=key;if(Array.isArray(state.holdAcks))state.holdAcks=state.holdAcks.filter(id=>id!==`legacy:${key}`);}
  delete state.hitProgress;
  return true;
}
// An ended encounter loses its records too; only an active one takes a cutoff.
// steps: also record a pre-step encounter's queue head on load and before a head can settle (advance, discard), so it is the head the upgrade found.
async function migrateHitState(state,steps=false) {
  const probe=structuredClone(state),migrate=draft=>(draft.active?legacyHitCutoff(draft)|(steps&&legacyStepCutoff(draft)):false)|migrateHitProgress(draft);
  if(!migrate(probe))return;
  await mutateEncounter(draft=>{if(draft.id===state.id&&draft.active===state.active)migrate(draft);});
}
// On load, a GM's client migrates the encounter (migrateHitState).
export async function migrateLegacyHitCutoff() {
  if(!primaryGM())return;
  await migrateHitState(encounter(),true);
}

// The GM's way out for a held or stopped queue head: drops it unapplied, with its notes, in one write; any applied part stays.
async function discardPendingHit(user,payload={}) {
  requireGM(user);
  const state=encounter();
  if(!state.active||!state.pending?.length||payload.key!==pendingHitKey(state))throw new Error("That hit is no longer the queue head; refresh first.");
  const hit=state.pending.shift();noteDiscarded();
  if(state.hitStarted===payload.key)state.hitStarted=null;
  state.resolvedHits=(state.resolvedHits??0)+1;
  settleHitNotes(state,payload.key);
  // A store that is gone or no longer GM-only is replaced by the next hit's.
  forgetMissingStore(state);
  await saveEncounter(state);
  // Read only after the save, so no await falls between reading and saving.
  const target=await Promise.resolve().then(()=>fromUuid(hit.actorUuid)).catch(()=>null);
  await clearHitRecords().catch(()=>{});
  return `Discarded hit ${payload.key} on ${target?.name??"a removed actor"}; any part already applied stays as it is.`;
}
// The GM confirms a note was reconciled: removes it by id, or every note but the holds without one. It never blocks play.
async function acknowledgeReconciliation(user,payload={}) {
  requireGM(user);
  const state=encounter(),notes=Array.isArray(state.reconcile)?state.reconcile:[];
  if(payload.id!==undefined&&!notes.some(note=>note?.id===payload.id))throw new Error("That reconciliation note is no longer open.");
  // A hold is released only by its own note's id, never by a bulk acknowledgment.
  state.reconcile=notes.filter(note=>payload.id===undefined?/^legacy:/.test(note?.id??""):note?.id!==payload.id);
  // A hold is released by this recorded acknowledgment, never by a missing note.
  const held=notes.filter(note=>!state.reconcile.includes(note)&&/^legacy:/.test(note?.id??"")).map(note=>note.id);
  if(held.length)state.holdAcks=[...new Set([...(Array.isArray(state.holdAcks)?state.holdAcks:[]),...held])];
  await saveEncounter(state);
  return `Acknowledged ${notes.length-state.reconcile.length} reconciliation note${notes.length-state.reconcile.length===1?"":"s"}.`;
}

// Each stop of a queued hit still at the head leaves one generic note; its reason (which may name crew or concealed equipment) goes to the GM-only store and GM notice. stored: whether the store got it.
const handoffMessage=key=>`Hit ${key} stopped: the encounter or its active GM changed. The active GM refreshes and advances again.`;
const stopPublicMessage=(key,stored=true)=>`Hit ${key} stopped; the GM has the reason (${stored?"the GM-only hit store, shown on the record sheet":"in the GM's error notice; the hit store could not hold it"}). Fix the cause and advance again, or discard the hit.`;
const stopNote=async(key,name,error)=>{
  if(!primaryGM()){error.publicMessage??=handoffMessage(key);return;}
  const stored=await saveStopDetail(key,`${name}: ${error.message}`);
  error.publicMessage=stopPublicMessage(key,stored);
  await mutateEncounter(draft=>{
    if(!primaryGM()||!draft.pending?.length||pendingHitKey(draft)!==key)return;
    // The upgrade hold has its own note (warning and release label in it), released only by acknowledging it.
    const id=`${error.upgradeHold?"upgrade":"stop"}:${key}`;
    draft.reconcile=(draft.reconcile??[]).filter(note=>note?.id!==`stop:${key}`&&note?.id!==`upgrade:${key}`);noteForGM(draft,id,error.upgradeHold?`Hit ${key} was queued before an upgrade and may be partly applied: undo any part already applied, then release it to apply in full, or discard it.`:`Hit ${key} stopped; the reason is ${stored?"in the GM-only hit store, shown on the record sheet":"only in the GM's error notification (the GM-only hit store is missing or could not keep it)"}. Fix the cause and advance again, or discard the hit (any part already applied stays).`,key);
    if(error.upgradeHold)draft.reconcile.at(-1).upgrade=true;
    // Whether the reason shown with it on the GM's sheet is this stop's.
    draft.reconcile.at(-1).stored=stored;
  }).catch(noteError=>{error.message+=` (Its stop note could not be saved: ${noteError.message}.)`;});
};
// The steps a queued hit on this target can take, each tokened when the record is made (an unforeseen step gets one before it writes).
const hitSteps=target=>["damage","interior","aero","hazard","light","tire","tireCrash","sidecar","trikeWheel","cycle",...(target.system.tires??[]).map(tire=>`tireHazard-${tire.corner}`),...[target.id,...(target.system.crew??[]).map(member=>member.actorId)].map(id=>`injury-${id}`)];
// Phase ends run one at a time on the GM's client (Foundry's FIFO semaphore), so two advances never resolve one queue head; the later finds the phase changed.
let phaseEndLock,phaseLockDepth=0;
// Each checks the active GM again when its turn comes (a handoff meanwhile).
function runPhaseLocked(task) {
  phaseEndLock??=new foundry.utils.Semaphore(1);
  return phaseEndLock.add(async()=>{
    if(!primaryGM())throw new Error("Only the active GM resolves shared commands.");
    phaseLockDepth++;
    try{return await task();}
    finally{phaseLockDepth--;}
  });
}
// The vehicle counters on a race's scene, for the lap count.
function raceCounters(sceneId) {
  const scene=game.scenes?.get?.(sceneId)??(canvas.scene?.id===sceneId?canvas.scene:null);
  if(!scene)return [];
  const seen=new Set(),list=[];
  for(const token of scene.tokens.contents) {
    const actor=token.actor;
    if(actor?.type!=="vehicle"||seen.has(actor.uuid))continue;
    seen.add(actor.uuid);const {pose}=tokenPose(token);list.push({key:actor.uuid,name:actor.name,x:pose.x,y:pose.y});
  }
  return list;
}
const rocketDeps={weight:actor=>designFor(actor).weight,roll,replace,
  control:(actor,difficulty,state)=>applyControl(actor,difficulty,2,state,headingOfTravel(actor,actor.system.turnState.heading),{aloft:offGround(actor.system.turnState)})};

async function advancePhase(user,payload) {
  requireGM(user);
  let state = encounter();
  if(!state.active || payload.phase !== phaseKey(state)) throw new Error("The phase has changed; refresh before advancing.");
  if(deluxe(state)&&state.phase===1&&!state.movementStarted&&state.accStage?.turn===turnKey(state)&&Object.values(state.accStage?.locked??{}).some(Boolean)) {
    throw new Error("Reveal locked turn speeds before advancing Phase 1.");
  }
  if(state.pendingSweeps?.length) throw new Error("Resolve pending area-sweep casualty selection before advancing the phase.");
  // A damaged debris record stops the advance before any phase-end effect
  // (checked again at the debris step).
  assertPhaseDebrisUsable(state);
  // Validate and resolve contact references before any phase-end effect.
  const contactTokens=await resolveContactTokens(state.collisionContacts);
  // Flight records are read before any phase-end write.
  for(const uuid of state.participants){const actor=await fromUuid(uuid);if(actor?.type==="vehicle"&&!actor.system.destroyed)checkRocketLanding(actor,state,nextPhase(state,edition(state)),flightOf(actor));}
  await assertMovementComplete(state);
  let watched=watchLosses(state);
  const generated=JSON.stringify(state);
  // A grenade bursting at this phase end when the upgrade found the queue
  // empty may have had its hits applied before the earlier version's first
  // queue save (legacyGrenadeHold): the phase end waits on its note.
  if(state.legacyGrenadeHold){
    const id=`legacy:${state.legacyGrenadeHold}`;
    if(!holdAcknowledged(state,id)){
      if(!(state.reconcile??[]).some(note=>note?.id===id)){noteForGM(state,id,"A grenade bursting at this phase end was saved before an upgrade and may be partly applied: undo any part already applied, then release it to resolve in full.");state.reconcile.at(-1).upgrade=true;await saveEncounter(state);}
      throw Object.assign(new Error("A grenade bursting at this phase end was saved before an upgrade and may be partly applied; undo any part already applied, then release its note."),{publicMessage:"This phase end waits on a GM note (a grenade saved before an upgrade)."});
    }
    delete state.legacyGrenadeHold;
  }
  const summaries=await automaticFire(state);
  // Automatic targeting fires on what has come inside its critical range (Compendium 1990 p. 87).
  settleRadarContacts(state,{tokenPose});
  summaries.push(...await automaticTargeting(state));
  summaries.push(...await radarSeekers(state));
  // A computer gunner's order ends when its target leaves the map, the weapon's arc or its sight (Compendium 1990 p. 88).
  summaries.push(...await gunnerOrderWatch(state));
  // Guided missiles in flight move on, and those that arrive are rolled for (Compendium 1990 p. 77).
  const afterSave=[];
  summaries.push(...await missileFlight(state,afterSave));
  summaries.push(...await advanceNaval(state,{turnKey,phaseKey,scene:encounterScene(state),roll,randomIndex,facing,afterSave,summaries,resolve:uuid=>foundry.utils.fromUuidSync(uuid),tokenPose}));
  summaries.push(...await resolveGrenades(state,{tokenPose,roll,roadZones},{endPhase:true}));
  summaries.push(...await resolveExplosives(state,{tokenPose,roll,roadZones},{endPhase:true}));
  // Tear gas on the encounter's scene: each exposed person's one roll this turn, saved below with its queued hit.
  summaries.push(...await cloudBombBursts(state));
  // Napalm mines lying under a burning slick or flame cloud as the phase ends go off (Compendium 1990 p. 81).
  summaries.push(...await napalmCookOff(state));
  summaries.push(...await tearGasExposures(state,{roll,tokenPose,roadZones,scenes:()=>[encounterScene(state)].filter(Boolean)}));
  // What those resolved (grenade landings, detonations, queued hits) is saved before any hit's record or write: a stopped hit is discardable and a retry never rerolls the landing.
  if(JSON.stringify(state)!==generated)await saveEncounter(state);
  // What must wait for that save: a beacon field's counter goes only once its dispersal is recorded.
  for(const task of afterSave)await task();
  // Both passes run inside the same phase lock. Never enqueue the second
  // pass behind the advance that awaits it.
  const drainPendingHits=async()=>{
    // Queued hits need the GM-only store, made before any hit; one lost with hits queued stops the head with its note.
    if(state.pending.length) {
      let made;
      try{made=await ensureHitStore();}
      catch(error){let key=null;try{key=pendingHitKey(state);}catch{}if(key)await stopNote(key,"The hit store",error);throw error;}
      if(made){state=encounter();if(!state.active||payload.phase!==phaseKey(state))throw new Error("The phase has changed; refresh before advancing.");}
    }
    let settled=false;
    // Each hit that injures a driver is a hazard of its own; one left by an interrupted attempt comes first.
    summaries.push(...await injuredDrivers(state,true));
    const respond=async()=>{
      if(!watched.length)return;
      await answerLosses(watched,state,summaries);
      watched=watchLosses(state);
    };
    if(!state.hitStarted)await respond();
    while(state.pending.length) {
      await resolveQueueHead(state,summaries);settled=true;
      summaries.push(...await injuredDrivers(state,true));
      await respond();
    }
    if(settled)await clearHitRecords().catch(()=>{});
  };
  await drainPendingHits();
  await lostCycleDrivers(state,summaries);
  // Engine and fuel tank hits, and tanks left at 0 DP, are settled once the phase's hits are in (#28). A retry
  // after the end-of-turn fire step was saved skips this: that attempt already settled the phase's hits, and a tank
  // the fire then burned to 0 DP is breached at the next phase end, in the turn its fire check belongs to.
  if(!(lastPhase(state)&&endTurnFireDone(state)))for(const uuid of state.participants){const actor=await fromUuid(uuid);if(actor?.type==="vehicle")summaries.push(...await settleGasoline(actor,state,{roll}));}
  // End-of-turn fire is applied once per phase end: a retry after the fire
  // step was saved repeats its reports instead of rolling it again.
  const fireDone=lastPhase(state)?endTurnFireDone(state):null,fireFrom=summaries.length;
  // An end of turn an earlier version already applied included the recovery now made as the next turn begins.
  const recovered=Boolean(fireDone)&&endTurnRecovered(state);
  if(fireDone) {
    summaries.push(...fireDone);
    // An explosion whose wreck update landed (the vehicle carries this phase
    // end's mark) is recorded even though the effects are not run again.
    const stamp=`${state.id}:${state.turn}:${state.phase}`;
    for(const uuid of Object.keys(state.explosionPending??{})) {
      const actor=await fromUuid(uuid);
      if(actor?.system.destroyed!==true||actor.system.turnState?.explosion!==stamp)continue;
      await recordExplosion(actor,state,summaries);
    }
  }
  // Marked before any end-of-turn effect: an attempt stopped part-way is not
  // run again without the GM's choice.
  else if(lastPhase(state))await beginEndTurnFire(state);
  const useFireTable=deluxe(state)&&deluxeFireTableOn();
  if(lastPhase(state)&&!fireDone) for(const uuid of state.participants) {
    const actor = await fromUuid(uuid);if(!actor)continue;
    // Pack batteries (2035 Catalog p. 33), for a person on foot and for everyone aboard a vehicle.
    for(const person of actor.type==="driver"?[actor]:occupants(actor,state))summaries.push(...await packBatteryTurn(person,state));
    if(actor.type==="driver") {
      const token=encounterCounters(actor,state)[0];
      if(token&&pedestrianRoadKinds(token,state).has("burningOil"))summaries.push(await injurePerson(actor,1,state,{environmentalFire:true,cause:"burning oil"}));
      continue;
    }
    summaries.push(...await strainAtTurnEnd(actor,state,roll));
    await settleDependents(actor);
    const driver=vehicleDriver(actor,state);
    const effects=(actor.system.turnState.fireEffects??[]).filter(effect=>effect.expires>=state.turn);
    const extinguisher=actor.items.find(item=>item.system.kind==="extinguisher"&&item.system.location!=="cargo"&&item.system.durability.value>0);
    // Classic p. 30: one roll for a power plant, flamethrower or flaming oil jet damaged this turn.
    const flat=deluxe(state)&&!useFireTable;
    const thermalDamage=effects.reduce((sum,effect)=>sum+(effect.thermalTurn===state.turn?effect.thermalDamage??0:0),0);
    const fireChance=actor.system.burning?0:turnFireChance({...edition(state),mark:actor.system.turnState.componentFire,turn:turnKey(state),thermalDamage:flat?thermalDamage:0}),fireDie=fireChance?(await roll("1d6")).total:null,componentIgnited=fireChance>0&&componentIgnites(fireChance,fireDie);
    // A combustion engine adds its own fire checks, weakens the suppressant and can explode (Compendium 1990 p. 32; #28).
    // Only the second turn can eject automatically. On a successful
    // extinguisher roll there is neither an ejection nor an explosion.
    // A disarmed load still ejects if the first fire point disabled its gun.
    const ejectors=actor.items.filter(item=>ejectorLoaded(item)&&(item.system.durability.value>0||disarmed(item.system,state)));
    const due=ejectors.filter(item=>disarmed(item.system,state));
    const volatile=actor.items.filter(item=>!due.includes(item)&&item.type==="weapon"&&volatileRound(item.system)&&!fireInsulated(item.system)&&ammunitionSupply(item.system).ammunition.value>0);
    const protectedLoads=volatile.filter(item=>item.system.protectedAmmo&&item.system.location!=="cargo");
    const exposed=actor.items.some(volatileBooster)||volatile.length>protectedLoads.length||scatteredVolatile(actor.items.contents);
    const gasUpdate={},gas=await gasEndTurn(actor,state,{roll,extinguisher:extinguisher?.system.capacity??0,volatileWeapons:exposed,update:gasUpdate,airborne:offGround(actor.system.turnState),alight:componentIgnited});
    summaries.push(...gas.reports);
    const ignitionRoll=flat?undefined:(await roll("2d6")).total,extinguisherRoll=(await roll("1d6")).total,explosionRoll=(await roll("1d6")).total;
    const fire=fireEndTurn({deluxeFireTable:useFireTable,thermalDamage,flatFireRoll:fireDie,...edition(state),componentIgnited,burning:actor.system.burning,ignited:gas.ignited,ignition:effects.reduce((sum,effect)=>sum+effect.modifier,0),ignitionRoll,extinguisher:gas.extinguisher,extinguisherRoll,explosive:gas.explosive,explosionChance:gas.explosionChance,explosionRoll});
    // Tires alight on their own (Classic pp. 31, 48-49). The vehicle's one extinguisher die serves them as well.
    const tireChecks=[];for(const entry of fire.exploded?[]:tiresToCheck(actor.system,state.turn)){const die=await roll("2d6");tireChecks.push({...entry,total:die.total});summaries.push(`${actor.name}, tire ${entry.index+1}: fire check ${rollReport("2d6",die)} against ${entry.modifier}: ${die.total<=entry.modifier?"it catches fire":"no fire"}`);}
    const tiresAlight=tireFireTurn(actor.system,{rolls:tireChecks,exploded:fire.exploded,extinguisher:extinguisher?.system.capacity??0,extinguisherRoll}),tireFire=tiresAlight.burning.length>0||burningTires(actor.system).length>0;
    const tireNames=list=>`${list.length===1?"tire":"tires"} ${list.map(index=>index+1).join(", ")}`;
    if(tiresAlight.extinguished)summaries.push(`${actor.name}: the fire extinguisher, 1d6 = ${extinguisherRoll}, puts out burning ${tireNames(tiresAlight.out)}`);
    else if(tiresAlight.burning.length)summaries.push(`${actor.name}: ${tireNames(tiresAlight.burning)} burning${fire.damage?", with the vehicle's own fire":", 1 point each"}`);
    // Keep the vehicle's one explosion die. A gas engine can still wreck
    // the vehicle on a 1, and exposed loads retain their ordinary risk.
    const vents=ventsOn(fire,gas,exposed,explosionRoll)?
      protectedLoads.map(item=>({item,face:ventRoof(actor.system.design.body,item.system.mount),...ventedLoad(item.system)})):[];
    if(fireChance)summaries.push(`${actor.name}: ${flat?"thermal or component fire check":"fire check for a damaged power plant or flame weapon"}, 1d6 = ${fireDie}, fire on ${fireChance} or less: ${componentIgnited?fire.extinguished?"it catches fire, and the extinguisher puts it out":"it catches fire":"no fire"}.`);
    // Compendium 1990 p. 88: the power plant was hit this turn, so each working package has its 1 chance in 6.
    // With a surge protector working when the plant was hit there is no mark, and so no roll (p. 88).
    if(softwareSurgeDue(actor.system.turnState.plantHit,turnKey(state)))for(const pack of softwarePackages(actor.items.contents).filter(item=>item.system.scrambled!==true&&(item.system.kind!==PILOT_SOFTWARE||operationalItems(actor).includes(item)))) {
      const die=(await roll("1d6")).total,gone=softwareScrambles(die);
      const saved=gone?await confirmedWrite(()=>pack.update({"system.scrambled":true}),()=>pack.system.scrambled===true):{saved:true};
      summaries.push(`${actor.name}: the power plant was hit this turn; ${pack.name}, 1d6 = ${die}: ${gone?saved.saved?pack.system.kind===PILOT_SOFTWARE?"scrambled, and its +1 to handling is now -2":"scrambled, and its +1 to hit is now -2":"scrambled, but that could not be saved; the GM marks it":"it holds"}.`);
    }
    // A vehicle's first explosion in the encounter is recorded in steps.
    // Before its effects, a pending note is saved, so an attempt interrupted
    // part-way still tells the GM to check the vehicle. The update that
    // destroys it also marks the vehicle (turnState.explosion, this encounter,
    // turn and phase); the note then becomes the five-counter reminder and
    // `exploded` keeps a wreck that rolls another explosion from adding
    // more. A retry that finds a pending note and this phase end's mark
    // completes the record, so a lost save after the update loses nothing.
    // All are keyed by vehicle, so a retry never repeats one.
    const stamp=`${state.id}:${state.turn}:${state.phase}`,mark=String(actor.system.turnState?.explosion??"");
    const confirmExplosion=()=>recordExplosion(actor,state,summaries);
    if(state.explosionPending?.[actor.uuid]&&mark===stamp&&actor.system.destroyed===true)await confirmExplosion();
    const newExplosion=fire.exploded&&!state.exploded?.[actor.uuid]&&!mark.startsWith(`${state.id}:`);
    if(newExplosion){state.explosionPending={...(state.explosionPending??{}),[actor.uuid]:actor.name};await saveEncounter(state);}
    const wasAlight=vehicleAlight(actor.system);
    const update={"system.burning":fire.burning,"system.destroyed":actor.system.destroyed||fire.exploded,...(fire.exploded?{"system.burnedOut":true}:{}),"system.turnState.fireEffects":effects.filter(effect=>effect.expires>state.turn),...(actor.system.turnState.tireFireEffects?.length?{"system.turnState.tireFireEffects":actor.system.turnState.tireFireEffects.filter(effect=>effect.expires>state.turn)}:{}),"system.turnState.stoppedTurn":actor.system.speed===0&&(actor.system.turnState.stoppedTurn||(state.turn+1)*turnLength(state)-(actor.system.turnState.stopStamp??(state.turn+1)*turnLength(state))>=turnLength(state)),...(deluxe(state)?{"system.turnState.blocksAutoFire":false}:{}),"system.turnState.firePenalty":actor.system.turnState.crash?actor.system.turnState.firePenalty:0,...gasUpdate};
    if(newExplosion)update["system.turnState.explosion"]=stamp;
    const pendingEjectors=ejectors.filter(item=>!vents.some(vent=>vent.item===item));
    if(fire.burning&&pendingEjectors.length) {
      update.items=pendingEjectors.map(item=>itemChange(item.id,due.includes(item)?emptyFeeds(item.system):{"system.ejectorTurn":state.id+":"+(state.turn+1)}));
    }
    if (["spin","roll"].includes(actor.system.turnState.crash?.kind)) update["system.speed"]=Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-20);
    let burntCoats=new Set();
    if(fire.damage) {
      // The fire's point on every side is each radar coat's first hit, and goes no further there.
      const coats=workingCoats(actor.items.contents),coated=new Set(coats.map(item=>item.system.mount)),burnt=face=>coated.has(face)?0:1;
      burntCoats=coated;
      if(coats.length)update.items=[...(update.items??[]),...coats.map(item=>itemChange(item.id,{"system.durability.value":0}))];
      for(const face of bodyFacings(actor.system.design.body)) update[`system.armor.${face}.value`]=Math.max(0,actor.system.armor[face].value-burnt(face));
      if(vents.length) {
        for(const face of new Set(vents.map(vent=>vent.face))) {
          const roof=actor.system.armor[face];
          const after=ventDamage(roof,vents.filter(vent=>vent.face===face).length,burnt(face));
          update["system.armor."+face+".value"]=after.value;
          if(roof.metal)update["system.armor."+face+".metal"]=after.metal;
        }
        update.items=[...(update.items??[]),...vents.map(({item,patch})=>itemChange(item.id,patch))];
      }
      if(((isTruckBody(actor.system.design.body)&&actor.system.design.bed==="open")||isFlatbedTrailer(actor.system.design.body)||isSemiFlatbed(actor.system.design.body))&&actor.system.design.bedBox) {
        for(const face of FACINGS) update[`system.bedBoxArmor.${face}.value`]=Math.max(0,(actor.system.bedBoxArmor?.[face]?.value??0)-1);
      }
      // An insulated part or a fireproof box takes no damage from the fire (pp. 85-86); an explosion spares nothing.
      await actor.updateEmbeddedDocuments("Item",operationalItems(actor).filter(item=>fire.exploded||(!STATUS_KINDS.includes(item.system.kind)&&item.system.kind!=="fireproofChute"&&item.system.chuteState!=="detached"&&!fireInsulated(item.system)&&!fireproofCase(item.system))).map(item=>{
        // Component armor takes the fire's point before its part does (Compendium 1990 p. 85); an explosion leaves neither.
        const shell=fire.exploded?0:componentArmorShield(item.system);
        if(shell)return {_id:item.id,"system.componentArmor.value":shell-1};
        return {_id:item.id,"system.durability.value":fire.exploded?0:Math.max(0,item.system.durability.value-1),...(fire.exploded&&item.system.componentArmor?.value?{"system.componentArmor.value":0}:{}),...(item.system.rocketPod?{"system.rockets":fire.exploded?0:Math.max(0,item.system.rockets-(item.system.durability.value>0?2:0))}:{})};
      }));
      for(const person of occupants(actor,state))summaries.push(await injurePerson(person,1,state,{vehicleFire:!fire.exploded,cause:fire.exploded?"vehicle explosion":"vehicle fire",fatal:fire.exploded}));
      const boxes=boxesAboard(actor.items.contents);if(boxes.length)summaries.push(tellGm(actor,boxes,burningBoxText(actor.name,boxes)));
    }
    const plant=actor.items.find(item=>item.system.kind==="plant");
    // A rider's 2.5 mph push (Classic p. 14) is not engine-driven, so only a
    // missing or incapacitated rider stops it at the end of the turn.
    const riderPush=vehicleFamily(actor.system.design.body)==="cycle"&&actor.system.speed===-CYCLE_PUSH_SPEED;
    const isTrailer=isCarTrailer(actor.system.design.body)||isSemiTrailer(actor.system.design.body);
    const engineOut=!isTrailer&&(!plant || plant.system.durability.value<=0 || plantDrowned(plant) || motiveSupply(actor.system,actor.items.contents)<=0||actor.system.ignition?.running===false);
    const airborneCraft=isAirCapable(actor.system.design)&&Boolean(actor.system.turnState?.heli?.airborne);
    if(wheelDisabled(actor)&&!isTrailer&&!airborneCraft)update["system.speed"]=Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-30);
    // A spinning or rolling vehicle loses its 20 mph a turn instead, whoever is at the controls.
    else if(!isTrailer&&!isHoverBody(sailingBody(actor?.system))&&!isHelicopterBody(actor.system.design?.body)&&!airborneCraft&&!["spin","roll"].includes(actor.system.turnState.crash?.kind)&&((!drivingByComputer(actor,state)&&(!driver || driver.system.health.value<2 || substituteCoasts(actor.system,driver.system,state))) || (engineOut&&!riderPush) || reverseCoasts(actor))) update["system.speed"]=Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-5);
    // Classic pp. 15-16: a vehicle in flight cannot decelerate; it keeps its
    // takeoff speed until the GM resolves the landing. A falling one keeps its speed until the impact.
    // An engine fault's forced slowing, and its own item change, go into the same update (#28).
    if(gas.speed)update["system.speed"]=gas.speed(update["system.speed"]??actor.system.speed);
    if(gas.items.length)update.items=[...(update.items??[]),...gas.items];
    // With overdrive switched off, a vehicle above its own top speed loses 15 mph a turn (p. 90). It goes first: where
    // a spent boost bottle's slowing is due as well, the greater one is already planned and the bottle adds nothing.
    if(!offGround(actor.system.turnState))summaries.push(...overdriveEndTurn(actor,state,update));
    // Once a boost bottle's five turns are over, a vehicle above its top speed loses 10 mph a turn (p. 53).
    if(!offGround(actor.system.turnState))summaries.push(...boostEndTurn(actor,state,update));
    // Once a capacitor's three turns are over, a vehicle above its top speed loses 10 mph a turn (p. 52).
    if(!offGround(actor.system.turnState))summaries.push(...surgeEndTurn(actor,state,update));
    // A steep road under the counter takes speed from a climbing vehicle and gives it to a descending one (Dueltrack p. 35).
    if(!offGround(actor.system.turnState))summaries.push(...slopeEndTurn(actor,update));
    if(!offGround(actor.system.turnState))summaries.push(...slowAfterShellLoss(actor,state,update));
    // A ten-wheel truck's tipping bed raises, lowers and dumps its loose load at turn end (Compendium 1990 p. 61; #28).
    const tipper=tipperEndTurn(actor,state,update,{designFor});
    summaries.push(...tipper.reports);
    // Boats and personal watercraft turn-end flooding, bilge pumps, anchors, hydrofoils and weighted keel (#28 Track C).
    summaries.push(...await boatEndTurn(actor,state,update,{roll,designFor}));
    // Hovercraft turn-end plenum skid, fan loss, spinout and natural coasting deceleration (#28 Track C).
    if(!afloat(actor.system))summaries.push(...hoverEndTurn(actor,state,update,{turnKey,engineOut,driverOut:!driver||driver.system.health.value<2}));
    // Helicopters and grasshoppers turn-end takeoff, landing gear, bomb bay, autorotation, pontoon sink and rotor checks (#28 Track C).
    summaries.push(...await heliEndTurn(actor,state,update,{roll,engineOut,driverOut:!driver||driver.system.health.value<2,driver,designFor,faultedPerformance}));
    if(offGround(actor.system.turnState))delete update["system.speed"];
    await actor.update(update);
    if(!wasAlight||!fire.burning&&!tiresAlight.burning.length)clearFoamHits(state,actor.uuid);
    if(fire.burning&&!fire.exploded)for(const item of pendingEjectors) {
      const ejected=due.includes(item);
      if(ejected?ammunitionSupply(item.system).ammunition.value>0:item.system.ejectorTurn!==state.id+":"+(state.turn+1))
        throw new Error("Check the ammunition ejector before continuing.");
      summaries.push(actor.name+" · "+item.name+(ejected?" ejects all ammunition.":" disarmed next turn by the ammunition ejector."));
    }
    for(const {item,dice,face} of vents) {
      if(ammunitionSupply(item.system).ammunition.value>0||actor.system.armor[face].value!==update["system.armor."+face+".value"])
        throw new Error("Check the vented ammunition and roof armor before continuing.");
      summaries.push(actor.name+" vents "+item.name+" through the roof. GM resolves the overhead blast within 2 inches, 1d6 per 3 dice from "+dice+" dice of ammunition.");
      summaries.push(await applyControl(actor,4,2,state,headingOfTravel(actor,0)));
    }
    const coupledEnd=coupledTrailerActor(actor);
    if(coupledEnd&&update["system.speed"]!==undefined)await coupledEnd.update({"system.speed":update["system.speed"]});
    // Loose car trailers decelerate 15 mph/turn and take tongue-ground impact at turn end (Compendium 1990 p. 17).
    if(isTrailer&&actor.system.tow?.loose===true)summaries.push(...await looseTrailerEndTurn(actor,state,{roll,damageVehicle}));
    // An explosion whose wreck update did not land (refused without an error)
    // stops here; the begun mark leaves the GM to recover it.
    if(newExplosion&&(actor.system.destroyed!==true||actor.system.turnState?.explosion!==stamp))throw new Error(`${actor.name} exploded, but the update destroying it was not saved, so the phase was not advanced. Check the vehicle, then confirm the phase end applied or discard and re-run it.`);
    if(newExplosion)await confirmExplosion();
    // Dumped cargo from a tipping bed leaves an obstacle behind the truck and refreshes cargo-dependent performance once confirmed dropped (#28, #593).
    if(tipper.dropped.length) {
      summaries.push(...await placeTipperObstacle(actor,tipper.dropped,state,{counter:encounterCounter,tokenPose,sceneById}));
      if(tipper.dropped.every(item=>actor.items.get(item.id)?.system.dropped===true))await refreshCargoWeight(actor);
    }
    // An engine's oil slick or patch of burning fuel is laid behind it once its faults are saved (#28).
    if(gas.spills.length)summaries.push(...(gas.spillsSaved()?await placeEngineSpills(actor,gas.spills,state):[`${actor.name}: its engine's faults were not confirmed saved, so nothing was laid on the road; the GM checks the engine and places ${gas.spills.map(kind=>roadNames[kind]).join(" and ")} by hand if it is due`]));
    // A vehicle in flight (jump, fall or powered helicopter/grasshopper flight) is not in the water below it.
    const aloft=offGround(actor.system.turnState)||(isAirCapable(actor.system.design)&&Boolean(actor.system.turnState?.heli?.airborne));
    if(!aloft)summaries.push(...await settleWaterDeceleration(actor,{tokenPose,counter:()=>encounterCounter(actor),state}));
    // Drowning out (Classic p. 24): drowned in deep water, or the drying roll on leaving it.
    summaries.push(...await settleDrowning(actor,{water:()=>{if(aloft)return [];const token=encounterCounter(actor);return token?vehicleWater(token,{tokenPose}):null;},stamp:`${state.id}:${state.turn}`,roll}));
    await settleDependents(actor,fire.damage?armorLossFlags(actor.system.armor):{});
    if(fire.damage)for(const side of ["front","rear"])if(!burntCoats.has(side))await settleAerodynamics(actor,side,1);
    if(fire.damage&&!fire.exploded){await burnWheelguards(actor);await settleExternalWebs(actor);}
    await refreshHandlingEquipment(actor);
    if(burntCoats.size)await refreshCargoWeight(actor);
    if(fire.damage||tireFire)summaries.push(...await updateTires(actor,tiresAfterFire(actor.system.tires,{burning:tiresAlight.burning,vehicleFire:Boolean(fire.damage)}),state));
  }
  if(lastPhase(state)&&!fireDone)await recordEndTurnFire(state,summaries.slice(fireFrom));
  // Explosions hit those around them once every vehicle's fire is settled. A retry resolves what is left above.
  if(lastPhase(state)){await drainPendingHits();await lostCycleDrivers(state,summaries);}
  if(state.detachedSidecars?.length) {
    summaries.push(...await advanceSidecars(state,{roll,saveEncounter,injure:injurePerson,tokenPose,designFor,
      damage:(cycle,hit,state,passenger)=>damageSidecar(cycle,hit,state,{roll:pickRoll,randomIndex,injuryProtection,protectionGear,
        occupants:()=>passenger?[passenger]:[],injurePerson,suppressFire:true,suppressHazard:true})}));
  }
  // Debris and obstacles from this phase's damage (Classic pp. 22-23).
  // An explosion's five debris counters are scattered with the debris step.
  summaries.push(...Object.values(state.explosionPending??{}).map(incompleteExplosionNote));
  const closingActors=(await Promise.all(state.participants.map(uuid=>fromUuid(uuid)))).filter(Boolean);
  summaries.push(...await phaseEndDebris(state,{scenes:()=>game.scenes?.contents??[],counter:encounterCounter,tokenPose,participants:closingActors}));
  // Earlier phase effects have already landed. A failed meter write needs
  // reconciliation on this vehicle, not another pass through those effects.
  for(const actor of closingActors)if(actor.type==="vehicle") {
    if(actor.system.guidance?.senderId)try{await meterGuidance(actor,state);}
    catch(error){
      gmNotice(failureText(error));
      summaries.push(actor.name+": check remote equipment power use with the GM.");
    }
    for(const device of Object.values(SWITCHED_DEVICES))try{summaries.push(...await settleJammer(actor,state,device));}
    catch(error){
      gmNotice(actor.name+" ["+actor.uuid+"]: "+failureText(error)+".");
      summaries.push(actor.name+(device===SWITCHED_DEVICES.radarJammer?": check jammer use with the GM before continuing.":`: check ${device.label} use with the GM before continuing.`));
    }
  }
  await refreshPilots(state);
  if(watched.length) {
    await answerLosses(watched,state,summaries);
    watched=watchLosses(state);
  }
  const waterActors=new Map();
  for(const actor of closingActors) {
    const people=actor.type==="vehicle"?occupants(actor,state):[actor];
    for(const person of people)if(person.type==="driver")waterActors.set(person.uuid,person);
  }
  for(const person of waterActors.values()) {
    try{summaries.push(...await advanceWaterGear(person,state,roll));}
    catch(error){
      gmNotice(person.name+" ["+person.uuid+"]: "+failureText(error)+".");
      summaries.push(person.name+": reconcile this phase of water exposure with the GM.");
    }
  }
  const previousTurn=state.turn;
  const previousTurnKey=turnKey(state);
  const nextClock=nextPhase(state,edition(state));
  const newTurn=nextClock.turn!==previousTurn;
  if(newTurn)await clearSecretSpeeds(previousTurnKey).catch(()=>{});
  Object.assign(state,nextClock,{movementStarted:false,cycleBladePasses:[],explosionReminders:{},explosionPending:{},...(newTurn?{phaseStops:{},accStage:deluxe(state)?{turn:`${state.id}:${nextClock.turn}`,open:true,locked:{}}:null}:{})});
  for(const craft of closingActors) {
    if(craft.type!=="vehicle"||!(craft.system.amphibious?.pending||craft.system.amphibious?.water))continue;
    try {
      const message=await finishHullChange(craft,state,(actor,water)=>installedPerformancePatch(actor,water,vehicleDriver(actor,state)));
      if(message)summaries.push(message);
    } catch(error) {
      gmNotice(craft.name+" ["+craft.uuid+"]: "+failureText(error)+".");
      summaries.push(craft.name+" needs a GM check of its hull change.");
    }
  }
  for(const [vehicle,until] of Object.entries(state.collapseTraps??{})){
    if(until<=phaseStamp(state))delete state.collapseTraps[vehicle];
  }
  // A climber who comes round as the timers below run down still falls from where they were knocked out.
  await noteKnockedOut(state);
  summaries.push(...await advanceWorldEffects());
  summaries.push(...await resolveGrenades(state,{tokenPose,roll,roadZones}));
  summaries.push(...await expireMedical(state));
  // Participants include unlinked (token) pedestrians, which game.actors omits.
  const participants=(await Promise.all(state.participants.map(uuid=>fromUuid(uuid)))).filter(Boolean);
  // Timed personal actions run from the GM's records too (#15), so whoever has one is visited even if their copy is gone.
  const operating=(await Promise.all(heldPeople(state).map(uuid=>Promise.resolve().then(()=>fromUuid(uuid)).catch(()=>null)))).filter(actor=>actor?.type==="driver");
  for(const person of [...new Map([...operating,...withOperations([...game.actors,...participants])].map(actor=>[actor.uuid,actor])).values()]) {
    const report=await runOperation(person,state,operation=>operation.at<=phaseStamp(state),operation=>operation.kind==="tripodReload"?finishTripodReload(person,operation,state,{tokenPose}):["rifleGrenadeAttach","rifleGrenadeRemove"].includes(operation.kind)?finishRifleGrenadeOperation(person,operation,state):operation.kind?finishPersonalGear(person,operation,state,{tokenPose,refreshVehicle:refreshCargoWeight}):finishPersonalReload(person,operation,state,{tokenPose}));
    if(report)summaries.push(report);
  }
  // Obstacle operations run from the GM's record even if a mirror was edited.
  summaries.push(...await finishRecordedObstacleOperations(state,{tokenPose,people:withObstacleMirrors([...game.actors,...participants])}));
  // A landing and the field contacts it causes share one public report (#17).
  // Resolve hidden counters normally, but keep their contact and status lines with the GM.
  const reportField=(token,lines)=>{
    if(!lines.length)return;
    if(token.hidden)gmNotice(lines.join("; "));
    else summaries.push(...lines);
  };
  for(const uuid of state.participants) {
    const actor=await fromUuid(uuid),scheduled=actor?.system.turnState?.deceleration;
    if(actor?.type==="driver"){const report=await finishBoarding(actor,state,{tokenPose,updatePose,seatDriver,occupants,finishWindShell:(vehicle,operation)=>finishWindShell(vehicle,operation,state,windShellDeps),afterMove:processPedestrianZones});if(report)summaries.push(report);if(await advancePedestrian(actor,state))summaries.push(await standOnOil(actor,state));const token=(scene=>scene?linkedFoot(actor,scene):undefined)(encounterScene(state));if(token&&actor.system.onFoot!==false&&pedestrianRoadKinds(token,state).has("paint")){const paint=await markPersonalPaint(actor);if(paint)reportField(token,[paint]);}continue;}
    if(actor){const ignition=await finishIgnition(actor,state);if(ignition)summaries.push(ignition);}
    if(actor)summaries.push(...await finishGuardOperations(actor,state));
    if(actor)summaries.push(...await finishTurretOperations(actor,state));
    if(actor?.type==="vehicle")summaries.push(...await finishWindjammerOperations(actor,state),...await finishRampOperations(actor,state),...await finishEjectionSeats(actor,state,{tokenPose,scene:encounterScene(state),headingOf:headingOfTravel}));
    if(actor?.type==="vehicle")summaries.push(...await returnControl(actor,state));
    if(scheduled&&!offGround(actor.system.turnState)&&scheduled.at<=phaseStamp(state)){await actor.update({"system.speed":Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-scheduled.amount),"system.turnState.deceleration":null});await refreshHandlingEquipment(actor);}
    // After the scheduled loss, which can be what stops it.
    if(actor?.type==="vehicle")summaries.push(...await settleStoppedCrash(actor,state),...await settleCycleBalance(actor,state));
    if(actor?.type==="vehicle"&&!vehicleAlight(actor.system))clearFoamHits(state,actor.uuid);
  }
  if(state.phase===1)for(const uuid of state.participants) {
    const actor=await fromUuid(uuid);
    if(actor?.type==="vehicle")summaries.push(...await turnChute(actor,state));
    if(actor?.type==="vehicle")summaries.push(...await plantBlast(actor,state,{occupants,roll,injurePerson}));
    // An edge drop's slide (#209): 30 mph slower at each turn's end, until it stops.
    if(actor?.type==="vehicle"&&actor.system.turnState?.edgeSlide!=null&&actor.system.turnState?.airborne==null&&actor.system.turnState?.falling==null)summaries.push(await settleEdgeSlide(actor,state));
    if(actor?.type==="vehicle"&&!actor.system.destroyed){await actor.update({...(recovered?{}:turnStartRecovery(actor,state)),"system.turnState.turnStartSpeed":actor.system.speed,...(actor.system.speed===0?{"system.turnState.specialAimBlocked":false}:{})});const summary=actor.system.turnState?.airborne==null?await offroadWear(actor,state):"";if(summary)summaries.push(summary);}
  }
  summaries.push(...await advanceEscapeFlights(state,{roll,newTurn:state.phase===1,scene:encounterScene(state)}));
  if(state.phase===1)summaries.push(...await advanceNeedleDrugs(state,{roll}));
  // Repeat a fixed burn after scheduled losses and recovery, before new movement.
  for(const actor of participants)if(actor.type==="vehicle") {
    try {
      const report=await continueRockets(actor,state,rocketDeps);
      if(report)summaries.push(report);
    } catch(error) {
      // Phase-end effects are already saved. Do not replay them for one missed burn.
      gmNotice(actor.name+" ["+actor.uuid+"]: "+failureText(error)+". Check the charge, thrust and hazard before movement.");
      summaries.push(actor.name+": GM must verify this phase's rocket burn before movement.");
    }
  }
  // The encounter's scene: the one recorded at start, or the viewed scene for an encounter saved without one (#158).
  const phaseScene=encounterScene(state);
  if(phaseScene) {
    const expired=phaseScene.drawings.filter(drawing=>{const hazard=drawing.getFlag(ID,"hazard");return hazard&&!hazardState(hazard,state);});
    // A flare's marker goes with its light (Compendium 1990, p. 81); one left by an earlier encounter goes too.
    expired.push(...phaseScene.drawings.filter(drawing=>{const flare=drawing.getFlag(ID,"flare");return flare&&!flareBurning(flare,state,edition(state));}));
    if(expired.length)await phaseScene.deleteEmbeddedDocuments("Drawing",expired.map(drawing=>drawing.id));
    // Burning oil melts the ice it lies on, on the same scene level (Compendium 1990, p. 79); the water left has no
    // effect of its own.
    // A fire that burned through the phase just ended counts, though it goes out now (its saved kind is still burning).
    const zones=roadZones(phaseScene,phaseScene.grid.size*15/phaseScene.grid.distance,state).map(zone=>({...zone,kind:zone.drawing.getFlag(ID,"hazard")?.kind==="burningOil"?"burningOil":zone.data.kind,dry:zone.data.dry}));
    const melted=zones.filter(ice=>ice.kind==="ice"&&meltedIce([ice,...zones.filter(zone=>zone.kind!=="ice"&&levelsMeet(ice.levels,zone.levels))]).length);
    if(melted.length){await phaseScene.deleteEmbeddedDocuments("Drawing",melted.map(zone=>zone.drawing.id));summaries.push(`${melted.length===1?"An ice patch":`${melted.length} ice patches`} melted under burning oil.`);}
    for(const drawing of phaseScene.drawings) {
      const hazard=drawing.getFlag(ID,"hazard");if(!hazard)continue;
      const data=hazardState(hazard,state);
      if(data&&data.kind!==hazard.kind)await drawing.update({fillColor:["burningOil","flameCloud"].includes(data.kind)?"#d66b35":"#737b89",[`flags.${ID}.hazard`]:data});
    }
    for(const uuid of state.participants) {
      const actor=await fromUuid(uuid);
      // People on foot are checked where they stand: a cloud may have lit around them, or a turn may have passed.
      if(actor?.type==="driver"&&actor.system.onFoot!==false){const foot=linkedFoot(actor,phaseScene);if(foot)reportField(foot,await burnOnFoot(actor,foot,[tokenPose(foot).pose],state));continue;}
      if(actor?.type!=="vehicle"||actor.system.destroyed)continue;
      const token=linkedFoot(actor,phaseScene);
      // No ground contact in flight, falling, or part-way through a vault.
      const vaulting=actor.system.turnState?.crash?.kind==="vault"&&Boolean(actor.system.turnState.crash.started);
      if(token&&!counterInFlight(token)&&actor.system.turnState?.falling==null&&!vaulting)reportField(token,await processZones(actor,token,[tokenPose(token).pose],state));
    }
  }
  // Laps are counted from where each vehicle counter now stands, and saved with the phase (issue #28).
  if(state.race)summaries.push(...raceAtPhaseEnd(state,raceCounters(state.race.scene),{turn:state.turn,phase:state.phase}));
  // Optional Road Atlas 6 (p. 46) reinforcement clock checked automatically when a new turn begins (#311).
  if(state.turn!==previousTurn&&state.reinforcementClock?.active)summaries.push(...await reinforcementClockOnNewTurn(state,{roll,rollReport}));
  if(state.boundaryCollisions)delete state.boundaryCollisions;
  await settleContacts(state,contactTokens);
  await saveEncounter(state);
  // Plant explosions, drug effects and field contacts may cause fresh
  // losses after the phase changes. The new phase must be live before
  // automatic shots can commit against it.
  if(watched.length)await answerLosses(watched,state,summaries);
  summaries.push(...reconciliationNotes(state));
  return `${summaries.join("; ")}${summaries.length?". ":""}Turn ${state.turn}, phase ${state.phase}.`;
}

// Every resolved command's report; a garage job's says so, for players and the GM alike (Sacha, 2026-12-24). Only a
// job whose mechanic roll was made counts: finishing from a saved roll, or a purchase whose installation stopped
// before its roll, used no tools. Commands run one at a time on the GM's queue, so the rolls counted are this job's.
export async function execute(command,user) {return recordingFight(command,()=>carryOut(command,user));}
async function carryOut(command,user) {
  const rolled=mechanicRolls;
  const watched=command.action==="next"||!primaryGM()?[]:watchLosses(encounter());
  let result;
  try{result=await resolveCommand(command,user);}
  finally{if(primaryGM())await followRoofs({tokenPose,updatePose,encounter});}
  if(watched.length) {
    const current=encounter(),reports=[];
    if(current.active&&!current.hitStarted)await answerLosses(watched,current,reports);
    if(reports.length) {
      if(typeof result==="string")result+=" "+reports.join(" ");
      else for(const report of reports)gmNotice(report);
    }
  }
  const garage=typeof result==="string"&&mechanicRolls>rolled?garageToolsNote(command,user):null;
  const injured=await injuryHazards();
  const fallen=await climberFalls();
  const dropped=OBSTACLE_ACTIONS.includes(command.action)?"":await helplessDrops(command.action);
  if(typeof result==="string")return [result,garage,injured,fallen,dropped].filter(Boolean).join(" ");
  for(const report of [injured,fallen,dropped])if(report)gmNotice(report);
  return result;
}
// The D2 hazard of an injured driver (Classic pp. 15 and 30). `queued`: at a phase end, after the phase's shots.
// A queued hit stopped part-way finds the vehicle as it left it: the hazard waits until that hit is settled or discarded.
const injuredDrivers=async(state,queued=false,reports=[])=>state.hitStarted&&state.pending?.length?reports:driverInjuryHazards(state,{sidecarAttached,control:(vehicle,difficulty,also)=>applyControl(vehicle,difficulty,2,state,undefined,{also,queued,aloft:offGround(vehicle.system.turnState)})},reports);
// Whatever a command did to a driver, the hazard follows before the next command. The command itself is done, so a
// hazard that could not be saved is only reported, and rolled after the next command.
async function injuryHazards() {
  const reports=[];
  try{await injuredDrivers(encounter(),false,reports);}
  catch(error){gmNotice(`A driver's injury hazard was not applied: ${failureText(error)}.`);reports.push("A driver's injury hazard was not applied (the GM has the reason).");}
  return reports.join(" ");
}
// Whatever a command did to a climber, one it left knocked out part of the way up falls before the next command.
async function climberFalls() {
  try {
    const {reports,failures}=await dropKnockedOut(pedestrianDeps());
    for(const {name,error,text} of failures){gmNotice(`${name}'s fall from a climb: ${failureText(error)}.`);reports.push(`${text} (the GM has the reason).`);}
    return reports.join(" ");
  } catch(error){gmNotice(`Climbers were not checked for a fall: ${failureText(error)}.`);return "";}
}
const OBSTACLE_ACTIONS=["pickUpObstacle","putDownObstacle","cancelObstaclePickUp","adoptCarriedObstacle","reconcileObstaclePutDown"];
// Whatever a command did to a carrier, an obstacle they can no longer hold drops before the next command. The command
// itself is already done, so a drop that fails is only reported (once a phase in an encounter), and tried again after the next command.
async function helplessDrops(action) {
  try {
    const state=encounter(),{reports,failures}=await dropFromHelpless(state,{tokenPose});
    if(!state?.active||["next","start"].includes(action))for(const {name,error} of failures) {
      gmNotice(`${name}: the obstacle they can no longer carry was not set down: ${failureText(error)}.`);
      reports.push(`${name} can no longer carry their obstacle, but it could not be set down (the GM has the reason).`);
    }
    return reports.join(" ");
  } catch(error){gmNotice(`Obstacles held by unconscious carriers were not checked: ${failureText(error)}.`);return "";}
}
async function resolveCommand({version,action,actorUuid,payload={}},user) {
  if(!primaryGM()) throw new Error("Only the active GM resolves shared commands.");
  validateCommandVersion(version);
  const current=encounter();validateEncounterRules(current.rules);
  // An encounter from before hit records or the earlier record version is used only once migrated.
  const advancing=action==="next"||action==="skipEmptyPhases";
  await migrateHitState(current,advancing||action==="discardPendingHit");
  // The GM's recovery commands resolve no participant and run one at a time with phase ends.
  if(action==="acknowledgeReconciliation")return runPhaseLocked(()=>acknowledgeReconciliation(user,payload));
  if(action==="discardPendingHit")return runPhaseLocked(()=>discardPendingHit(user,payload));
  // A failed lookup of the queue head's own target on an advance leaves the head's stop note so the GM can discard it; any other failure only throws.
  const fallen=[];
  if(current.active)for(const uuid of current.participants) {
    let participant;
    try{participant=await fromUuid(uuid);}
    catch(error){const failed=new Error(`Participant ${uuid} cannot be read (${rejectionText(error)}).`);if(advancing&&user?.isGM&&current.pending?.length&&current.pending[0]?.actorUuid===uuid){let key=null;try{key=pendingHitKey(current);}catch{}if(key)await stopNote(key,"A participant",failed);}failed.publicMessage??=`Participant ${uuid} cannot be read; the GM has the reason.`;throw failed;}
    if(!participant)continue;
    for(const record of ruleDocuments(participant))validateRulesContext(record.system.rules);
    if(participant.type==="driver"&&participant.system.pedestrian?.fallDue)fallen.push(participant);
  }
  if(current.active)await adoptOperations(current,async()=>[...game.actors,...(await Promise.all(current.participants.map(uuid=>fromUuid(uuid)))).filter(Boolean)]);
  // Someone part-way through a timed action stays busy, whatever became of their own copy of it (#15).
  if(current.active)await restoreCopies(current);
  // Recover before a new landing can replace the roll, or an advance/end can retire the encounter.
  for(const person of fallen)await retryFall(person,current,pedestrianDeps());
  if(advancing)assertAdvanceRecordsSupported(current);
  // Classic p. 37: missed shots only carry on in a scenario with buildings, which the GM declares.
  if(action==="setBuildingScenario") {requireGM(user);const state=encounter();if(state.active&&payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");if(typeof payload.enabled!=="boolean")throw new Error("Choose whether this scenario has buildings.");await saveEncounter({...state,buildingScenario:payload.enabled});return payload.enabled?"Building scenario on: a vehicle gunner may let a miss carry on to the next vehicle or pedestrian in the line of fire.":"Building scenario off: missed shots are gone.";}
  // Classic p. 27: rain, heavy rain and fog make every shot harder.
  if(action==="setFiringWeather") {requireGM(user);const state=encounter();if(state.active&&payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");const weather=firingWeather(payload.weather,edition(state));await saveEncounter({...state,firingWeather:weather});return `Weather for firing: ${weather==="fog"?"Fog (-3)":FIRING_WEATHER[weather]}. Each vehicle's road conditions are set separately.`;}
  if(action==="setNightCombat") {requireGM(user);const state=encounter();if(state.active&&payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");if(typeof payload.enabled!=="boolean")throw new Error("Choose whether night combat applies.");await saveEncounter({...state,nightCombat:payload.enabled});return `Night combat ${payload.enabled?"enabled":"disabled"}; personal optics apply to their wearer, automatic weapons use normal visibility.`;}
  // A race over a line the GM draws; laps are counted at each phase end (issue #28).
  if(action==="startRace"||action==="endRace"||action==="correctRace") {
    requireGM(user);const state=encounter();
    if(!state.active)throw new Error("Run a race during an encounter.");
    if(payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    const scene=game.scenes?.get?.(encounterSceneId(state))??canvas.scene??null;
    const report=action==="startRace"?startRace(state,payload,{scene,scale:scene?scene.grid.size*15/scene.grid.distance:NaN,counters:scene?raceCounters(scene.id):[]}):action==="correctRace"?correctRace(state,payload):endRace(state);
    await saveEncounter(state);return report;
  }
  // Optional Road Atlas GM scenario tools (issue #311): endless road & oncoming traffic, reinforcement clock,
  // and optional Jousting/Tag event scoreboard. All inactive unless Road Atlases is allowed in world settings.
  if(action==="atlasRoadSection"||action==="reinforcementClock"||action==="eventScoreboard") {
    requireGM(user);const state=encounter();
    if(!state.active)throw new Error("Use road-atlas scenario tools during an active encounter.");
    if(payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    const report=action==="atlasRoadSection"
      ?await atlasRoadSection(state,payload,{roll,rollReport})
      :action==="reinforcementClock"
        ?await reinforcementClockCommand(state,payload,{roll,rollReport})
        :await eventScoreboardCommand(state,payload,{resolveName:async uuid=>(await fromUuid(uuid))?.name??uuid});
    await saveEncounter(state);return report;
  }
  // Optional Road Atlas 4 (p. 53) uncontrolled/bystander driver roll for a vehicle (GM-only, #311).
  if(action==="bystanderDriver") {
    requireGM(user);const state=encounter();
    if(!state.active)throw new Error("Roll for a bystander driver during an active encounter.");
    if(payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    const vehicle=await fromUuid(actorUuid);
    return bystanderDriverCommand(vehicle,payload,state,{roll,rollReport,topSpeedOf:v=>speedLimits(v,state).topSpeed});
  }
  // A highway chase (Classic pp. 5-6): the die for a road fork, and the debris a pursuer drops ahead of the lead car.
  if(action==="roadFork"||action==="pursuitDebris") {
    requireGM(user);const state=encounter();
    if(!state.active)throw new Error("Run a highway chase during an encounter.");
    if(payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    const lead=await fromUuid(actorUuid);
    if(action==="roadFork")return roadForkCommand(lead,payload,{roll});
    return dropPursuitDebris(lead,payload,state,{counter:record=>tokenFor(record,payload.tokenUuid,user),tokenPose});
  }
  if(action==="start") {
    requireGM(user);
    return startWithWorkshop(current.active?[]:startCandidateActors(),()=>startEncounter(user));
  }
  if(action==="practice"){requireGM(user);if(encounter().active)throw new Error("End the encounter before creating a practice scene.");return createPractice(payload,{build:actor=>buildVehicle(actor,encounter()),ruleset:worldRuleset()});}
  if(action==="restorePractice"){requireGM(user);return restorePractice(payload,encounter());}
  if(action==="createOwnedDriverAsset")return createOwnedDriverAsset(payload,user);
  if(action==="next") return runPhaseLocked(()=>advancePhase(user,payload));
  if(action==="skipEmptyPhases") return runPhaseLocked(()=>skipEmptyPhases(user,payload));
  if(action==="revealSpeeds") return revealSpeeds(user,payload);
  if(action==="togglePriorityPause") return togglePriorityPause(user,payload);
  if(action==="confirmPhaseEnd"){requireGM(user);const state=encounter();if(!state.active)throw new Error("Confirm a phase end during an encounter.");return confirmPhaseEnd(state);}
  if(action==="discardPhaseDebris"){requireGM(user);const state=encounter();if(!state.active)throw new Error("Discard a debris record during an encounter.");return discardPhaseDebris(state);}
  if(action==="end") {requireGM(user);const state=encounter();const recovery=outstandingRecovery(state),outstanding=recovery.find(entry=>entry.blocks!==false);if(outstanding)throw new Error(outstanding.reason);if(fightToReport(state))noteCrewDie((await roll("1d6")).total);await saveEncounter({...state,active:false,detachedSidecars:[],cycleBladePasses:[],boundaryCollisions:{}});if(state.id)await clearSecretSpeeds(turnKey(state)).catch(()=>{});const endedActors=[...game.actors,...(await Promise.all((state.participants??[]).map(uuid=>fromUuid(uuid).catch(()=>null)))).filter(Boolean)];await clearEncounterEscapeState(endedActors,{...state,active:false});await clearEncounterNeedleDrugs(endedActors,{...state,active:false});clearPreview();await removeSidecars(state);const markers=await clearLightMarkers(state);const report=state.active&&fightReports().some(entry=>entry.id===state.id);if(report)Hooks.callAll?.(`${ID}.fightEnded`,state.id);if(state.id)await exhaustRockets(endedActors,state);return ["Encounter ended.",...(report?["The GM can now check and record what the fight earned."]:[]),...recovery.map(entry=>entry.reason),...(markers?[markers]:[])].join(" ");}
  if(action==="recordFightAwards")return recordFightAwards(payload,user);
  if(action==="dropFightReport")return dropFightReport(payload,user);
  // While a saved phase-end step waits on the advance, the old phase is over:
  // play now could change what that step recorded.
  if(current.active&&phaseEndInProgress(current,action))throw new Error("Finish advancing the phase first: an earlier attempt at this phase end was saved part-way, or its debris record is damaged (discard it, then advance).");
  const actor=await fromUuid(actorUuid);
  // Nobody acts while their own copy of a timed action can't be put back.
  if(current.active)for(const person of [actor,payload.person?game.actors.get(payload.person):null])await restoreCopy(person,current);
  if(current.active&&pedestrianMovedOn(actor,current))throw new Error("Finish advancing the phase first: this pedestrian has already moved on to the next phase.");
  // A command message resolved again for this actor stops here (issue #141).
  assertCommandFresh(actor);
  if(actor)for(const record of ruleDocuments(actor))validateRulesContext(record.system.rules);
  if(payload.person)assertSupportedRecord(game.actors.get(payload.person));
  if(Array.isArray(payload.targetUuids)&&payload.targetUuids.length>32)throw new Error("Too many sweep targets specified.");
  for(const uuid of [payload.destinationUuid,payload.targetUuid,...(Array.isArray(payload.targetUuids)?payload.targetUuids:[])].filter(Boolean)){const target=await fromUuid(uuid);if(target)assertSupportedRecord(target.actor??target);}
  if(actor?.type==="vehicle"&&actor.system.guidance?.senderId) {
    if(["programAutopilot","takeControl","switchDriver"].includes(action))throw new Error("Disconnect remote guidance before changing controls.");
    if(current.active)authorizeGuidance(actor,user);
  }
  // Personal equipment, counters and rosters: a Driver's commands come before the vehicle-only owned() check below.
  if(WORKSHOP_ACTIONS.includes(action)||actor?.type==="vehicle"&&["installCataloguePreset","reconcileInstall"].includes(action))
    return vehicleWorkshop(actor,action,payload,current,user,{designFor});
  if(action==="installCataloguePreset")return installDriverPreset(actor,payload,current,user,{postCard:postWorkshopCard});
  if(action==="reconcileInstall")return reconcileDriverOperation(actor,payload,current,user,{postCard:postWorkshopCard});
  if(action==="deployOwnedToken")return deployOwnedToken(actor,payload,current,user);
  // A Driver with a partly saved change takes no other change until it is reconciled (#965).
  if(actor?.type==="driver"&&!current.active)await clearForChange(actor);
  if(["crew","swapSeats"].includes(action)&&!current.active)for(const id of [payload.person,payload.other]){const person=id?game.actors.get(id):null;if(person?.testUserPermission(user,"OWNER"))await clearForChange(person);}
  if(action==="repairRoster")return repairRoster(actor,payload,current,user);
  // One guard for every weapon command, before any of them runs.
  assertMayUseWeapons(actor,action,payload,{actors:game.actors});
  assertNotSteering(actor,action,payload,encounter());
  if(action==="selectSweepCasualties")return selectSweepCasualties(actor,payload,encounter(),user,{saveEncounter});
  if(["applyPersonalExposure","elapsePersonalEffects"].includes(action))return personalEffectAction(actor,action,payload,encounter(),user,roll);
  if(action==="throwGrenade")return throwGrenade(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter});
  if(action==="cutPlastique")return cutPlastique(actor,payload,encounter(),user);
  if(action==="emplaceExplosive")return emplaceExplosive(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,roll,saveEncounter});
  if(action==="radioSignal")return radioSignal(actor,payload,encounter(),user,{...bombDeps,tokenFor,assertMovementComplete,roadZones,saveEncounter,requireEncounter,bomb:detonateBomb,mines:detonateMines,grenade:(grenade,scene,st)=>detonateRadioGrenade(grenade,scene,st,{tokenPose,roll,roadZones})});
  if(action==="triggerPlunger")return triggerPlunger(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,roll,saveEncounter});
  if(action==="emplaceLimpetBeacon")return emplaceLimpetBeacon(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,saveEncounter});
  if(action==="toggleLimpetBeacon")return toggleLimpetBeacon(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,saveEncounter});
  if(["setupPedestrianDischarger","buyPedestrianDischarger"].includes(action))return pedestrianDischargerEquipment(actor,action,payload,encounter(),user,{tokenPose});
  if(action==="changePedestrianDischarger")return changePedestrianDischarger(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="triggerPedestrianDischarger")return triggerPedestrianDischarger(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roll,saveEncounter,settlePlacedField});
  if(action==="pickUpGrenade")return pickUpGrenade(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter});
  if(action==="throwOutGrenade")return throwOutGrenade(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,saveEncounter});
  if(action==="loadPersonalGrenadeLauncher")return loadPersonalGrenadeLauncher(actor,payload,encounter(),user,{readEncounter:encounter});
  if(action==="firePersonalGrenadeLauncher")return firePersonalGrenadeLauncher(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,saveEncounter,readEncounter:encounter});
  if(action==="attachUnderRifle")return attachUnderRifle(actor,payload,encounter(),user);
  if(["setupGyroShell","buyGyroShell"].includes(action))return gyroShellEquipment(actor,action,payload,encounter(),user);
  if(action==="loadGyroslugger")return loadGyroslugger(actor,payload,encounter(),user);
  if(action==="reloadGyroslugger")return reloadGyroslugger(actor,payload,encounter(),user,{assertMovementComplete});
  if(action==="fireGyroslugger")return fireGyroslugger(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter,burstHits});
  if(action==="setGrenadeTimer")return setGrenadeTimer(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(["wearPersonalVision","recordPersonalPaint","cleanPersonalVision"].includes(action))return personalVisionAction(actor,action,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="wearPersonalArmor")return wearPersonalArmor(actor,payload,encounter(),user);
  if(action==="wearFlakJacket")return wearFlakJacket(actor,payload,encounter(),user);
  if(action==="wearFireSuit")return wearFireSuit(actor,payload,encounter(),user);
  if(action==="attachBayonet")return attachBayonet(actor,payload,encounter(),user);
  if(["setupArmorSpikes","buyArmorSpikes"].includes(action))return addArmorSpikes(actor,payload,encounter(),user,{paid:action==="buyArmorSpikes"});
  if(["setupFoldingStock","buyFoldingStock"].includes(action))return addFoldingStock(actor,payload,encounter(),user,{paid:action==="buyFoldingStock"});
  if(action==="toggleFoldingStock")return toggleFoldingStock(actor,payload,encounter(),user,{assertMovementComplete});
  if(["setupLaserScope","buyLaserScope"].includes(action))return addLaserScope(actor,payload,encounter(),user,{paid:action==="buyLaserScope"});
  if(["setupSilencer","buySilencer"].includes(action))return addSilencer(actor,payload,encounter(),user,{paid:action==="buySilencer"});
  if(["setupRifleGrenadeAdapter","buyRifleGrenadeAdapter"].includes(action))return addRifleGrenadeAdapter(actor,payload,encounter(),user,{paid:action==="buyRifleGrenadeAdapter"});
  if(action==="attachRifleGrenade")return attachRifleGrenade(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="removeRifleGrenade")return removeRifleGrenade(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="fireRifleGrenade")return fireRifleGrenade(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter});
  if(action==="configurePersonalGuidance")return configurePersonalGuidance(actor,payload,encounter(),user,{paid:payload.paid===true});
  if(action==="aimLaserScope")return aimLaserScope(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter});
  if(action==="operatePortableSearchlight")return operatePortableSearchlight(actor,payload,encounter(),user,{assertMovementComplete,tokenFor,tokenPose,roadZones,localState,roll});
  if(action==="rechargePortableSearchlight")return rechargePortableSearchlight(actor,payload,encounter(),user);
  if(action==="changeVest")return changeVest(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="changeBackpack")return changeBackpack(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="movePersonalStorage")return movePersonalStorage(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roll});
  if(action==="takeGrenadeFromBox")return takeGrenadeFromBox(actor,payload,encounter(),user,{assertMovementComplete,refresh:refreshCargoWeight});
  if(action==="takeMagazineFromBox")return takeMagazineFromBox(actor,payload,encounter(),user,{assertMovementComplete,refresh:refreshCargoWeight});
  if(action==="changePortableKit")return changePortableKit(actor,payload,encounter(),user,{assertMovementComplete});
  if(action==="waterGear")return waterGear(actor,payload,encounter(),user,{roll,requireEncounter,phaseKey});
  if(action==="changeSwimFins")return changeSwimFins(actor,payload,encounter(),user,{assertMovementComplete});
  if(action==="usePortableExtinguisher") {
    const state=encounter(),report=await usePortableExtinguisher(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roll});
    const target=payload?.targetUuid?await fromUuid(payload.targetUuid):null;
    if(target?.actor?.type==="vehicle"&&!vehicleAlight(target.actor.system)&&clearFoamHits(state,target.actor.uuid))await saveEncounter(state);
    return report;
  }
  if(action==="refillPortableExtinguisher")return refillPortableExtinguisher(actor,payload,encounter(),user);
  if(["setupPersonal","buyPersonal","removePersonal","setupPersonalClip","buyPersonalClip","refillPersonal","recordPersonalCharge"].includes(action))return personalEquipment(actor,action,payload,encounter(),user);
  if(["setupTripod","buyTripod","setupTripodMagazine","buyTripodMagazine"].includes(action))return tripodEquipment(actor,action,payload,encounter(),user,{tokenPose});
  // A burning pack battery is put out by the GM (2035 Catalog p. 33 gives no way to put it out).
  if(action==="douseBattery") {
    requireGM(user);
    const battery=actor.items.get(payload.itemId);if(!packBatteryItem(battery))throw new Error("Choose a tripod battery.");
    if(battery.system.packBurning!==true)return `${battery.name}: not on fire.`;
    const saved=await confirmedWrite(()=>battery.update({"system.packBurning":false,"system.fireChecks":0}),()=>battery.system.packBurning===false);
    if(!saved.saved)throw new Error(`${battery.name}: the change was not saved.`);
    return `${battery.name}: the fire is out.`;
  }
  if(action==="changeTripod")return changeTripod(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="reloadTripod")return reloadTripod(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="fireTripod")return fireTripod(actor,payload,encounter(),user,{structuralDeps,tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter,burstHits,encounter,layFlameSmoke,occupants});
  if(action==="reloadPersonal")return beginPersonalReload(actor,payload,encounter(),user,{assertMovementComplete,tokenPose});
  if(action==="personalAttack")return personalAttack(actor,payload,encounter(),user,{structuralDeps,tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter,encounter,occupants,burstHits,layFlameSmoke});
  if(action==="personalFlare")return personalFlare(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,rejectionText});
  if(action==="meleeAttack")return meleeAttack(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roll,saveEncounter,occupants});
  if(action==="pairIgnition")return pairIgnition(actor,payload,current,user);
  if(action==="sendIgnition")return sendIgnition(actor,payload,user,{encounter,phaseKey,ownedToken,tokenPose,assertMovementSettled});
  if(["door","jettisonWindShell","board","disembark","changeDriver","pickUpCycle","startVehicle","stopVehicle"].includes(action))return boardingAction(actor,action,payload,encounter(),user,{tokenPose,updatePose,saveEncounter,occupants,answerIntrusion});
  if(action==="tipBed")return tipBed(actor,payload,encounter(),user,{owned,requireEncounter,phaseKey,turnKey,assertMovementComplete,crewActor,barredPassenger,tokenFor,tokenPose,linkedFoot,encounterCounters,rejectionText});
  if(action==="coupleTrailer")return coupleTrailer(actor,payload,encounter(),user,{owned,designFor,singleCounter,tokenPose,updatePose,refreshPerformance:refreshInstalledPerformance});
  if(action==="releaseTrailer")return releaseTrailer(actor,payload,encounter(),user,{owned,requireEncounter,crewActor,barredPassenger,turnKey,travelHeading:a=>headingOfTravel(a),roll,damageVehicle,refreshPerformance:refreshInstalledPerformance});
  if(action==="damageHitch"){requireGM(user);return damageHitch(actor,payload,encounter(),user,{requireGM,owned,travelHeading:a=>headingOfTravel(a),roll,damageVehicle,refreshPerformance:refreshInstalledPerformance});}
  if(RIG_ACTIONS.includes(action))return rigAction(actor,action,payload,encounter(),user,{owned,requireGM,requireEncounter,crewActor,barredPassenger,turnKey,travelHeading:a=>headingOfTravel(a),roll,damageVehicle,designFor,encounterCounter,tokenPose,updatePose,refreshPerformance:refreshInstalledPerformance});
  if(BOAT_ACTIONS.includes(action))return boatAction(actor,action,payload,encounter(),user,{owned,requireGM,requireEncounter,turnKey,crewActor,barredPassenger,roll,saveEncounter,rejectionText,designFor});
  if(action==="changeHull")return startHullChange(actor,encounter(),user,{owned,requireEncounter,hasController,installedPerformancePatch});
  if(HOVER_ACTIONS.includes(action)&&afloat(actor.system))throw new Error("Retract the amphibious hull first.");
  if(HOVER_ACTIONS.includes(action))return hoverAction(actor,action,payload,encounter(),user,{owned,requireGM,requireEncounter,turnKey,crewActor,roll,counter:veh=>encounterCounters(veh,encounter())[0]??encounterCounter(veh),pilotSkill:(veh,person)=>driverAbility(veh,person).skill,motiveCheck:veh=>{if(!installedWorking(veh.items.contents,"plant")||motiveSupply(veh.system,veh.items.contents)<=0||veh.system.ignition?.running===false)return "Acceleration requires a running operational power unit with fuel remaining.";return engineAccelerationRefusal(veh.items.contents)||"";}});
  if(HELICOPTER_ACTIONS.includes(action))return helicopterAction(actor,action,payload,encounter(),user,{owned,requireGM,requireEncounter,turnKey,crewActor,controllerId,substituteSpeedRefusal,barredPassenger,spent:(veh,st)=>localState(veh,st).spent,designFor,faultedPerformance,roll,motiveCheck:veh=>{if(!installedWorking(veh.items.contents,"plant")||motiveSupply(veh.system,veh.items.contents)<=0||veh.system.ignition?.running===false)return "This flight action requires a running operational power unit with fuel remaining.";return engineAccelerationRefusal(veh.items.contents)||"";}});
  if(action==="detectHazard"){requireGM(user);return detectHazard(actor,payload,encounter());}
  if(action==="fallPerson")return gmFall(actor,payload,encounter(),user,pedestrianDeps());
  if(action==="climb") {
    assertSpeedLocksRevealed(encounter());
    return climb(actor,payload,encounter(),user,{tokenPose,updatePose,footFor:person=>linkedFoot(person,encounterScene(encounter())),climbables:person=>climbablesAt(person,encounterScene(encounter()),{tokenPose}),blocker:(person,from,to)=>{const token=linkedFoot(person,encounterScene(encounter()));return token?inWayOfClimb(token,from,to,{tokenPose}):null;},...pedestrianDeps()});
  }
  if(action==="walkCycle"){assertSpeedLocksRevealed(encounter());return walkCycle(actor,payload,encounter(),user,{tokenFor,tokenPose,occupants,offGround,phaseKey,localState,saveEncounter,processZones,afterMove:processPedestrianZones,refresh:refreshHandlingEquipment,fallDeps:pedestrianDeps()});}
  if(action==="stopPickUp")return stopPickUp(actor,payload,encounter(),user);
  if(OBSTACLE_ACTIONS.includes(action))return obstacleAction(actor,action,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete});
  if(action==="jumpFromVehicle")return jumpFromVehicle(actor,payload,encounter(),user,{tokenPose,updatePose,saveEncounter,roll,afterMove:processPedestrianZones});
  if(["pedestrianPace","movePedestrian","finishPedestrianMove","dropProne","standUp","personalCover","climbDitch","lookForCover"].includes(action)){if(["movePedestrian","finishPedestrianMove"].includes(action))assertSpeedLocksRevealed(encounter());return pedestrianAction(actor,action,payload,encounter(),user,{tokenFor,tokenPose,updatePose,saveEncounter,afterMove:processPedestrianZones,collisionDeps:pedestrianDeps});}
  if(action==="launchHangGlider")return launchHangGlider(actor,payload,encounter(),user,{tokenFor});
  if(action==="maneuverHangGlider")return maneuverHangGlider(actor,payload,encounter(),user,{roll,scene:encounterScene(encounter())});
  if(action==="gliderTurbulence")return gliderTurbulence(actor,payload,encounter(),user,{roll});
  if(["injurePerson","firstAid","recoverPerson","adjudicateMedical","endResponsiveness"].includes(action))return medicalAction(actor,action,payload,encounter(),user,roll,{onPftExplode:layDirectPftExplosionSmoke});
  if(["startingSkills","recordCampaign","improveSkill","skillCheck","luckRoll","skillContest","bladeParry","campaignTransaction","raceAward"].includes(action))return characterAction(actor,action,payload,encounter(),user,roll,{gradeAt:person=>climbGradeAt(person,encounterScene(encounter()),{tokenPose}),saveEncounter,headStarted:(state,keyOf)=>Boolean(state.hitStarted||(state.pending.length&&hasHitRecord(keyOf(state))))});
  if(action==="dropCarriedHazard")return dropCarriedHazard(actor,payload,encounter(),user,{tokenFor,tokenPose,assertMovementComplete,roll,rollReport});
  if(action==="resolveStreetScenery")return resolveStreetScenery(actor,payload,encounter(),user,{roll,rollReport,saveEncounter,applyHazard:async(target,hazard)=>{const st=encounter(),tok=encounterCounters(target,st)[0]??null;const heading=tok?travelHeadingOf(tokenPose(tok).pose,target.system.speed):0;await applyControl(target,hazard,2,st,heading,{token:tok});}});
  if(action==="cloneService")return cloneService(actor,payload,encounter(),user);
  if(action==="setEncumbranceMode")return setEncumbranceMode(actor,payload,encounter(),user);
  if(action==="boardMovingVehicle")return boardMovingVehicle(actor,payload,encounter(),user,{tokenFor,tokenPose,updatePose,roll,saveEncounter,occupants});
  if(action==="hiddenFootMovement")return hiddenFootMovement(actor,payload,encounter(),user,{tokenFor,tokenPose,saveEncounter});
  if(action==="fastForwardOutOfContact") {
    assertSpeedLocksRevealed(encounter());
    return fastForwardOutOfContact(actor,payload,encounter(),user,{tokenPose,updatePose,saveEncounter});
  }
  if(action==="togglePhaseStop")return togglePhaseStop(actor,payload,encounter(),user);
  owned(actor,user);
  const state=encounter();
  if(action==="craftFitting"||action==="fireNaval"||action==="navalContact") {
    if(!Object.hasOwn(BODIES,actor.system.design.body))throw new Error("This craft family is unavailable.");
    if(action==="craftFitting")return craftFitting(actor,payload,state,worldPublications());
    if(!state.active||!state.participants.includes(actor.uuid)||payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    if(action==="navalContact"&&payload.steer===true)return steerWire(actor,payload,state,saveEncounter);
    if(action==="navalContact"){requireGM(user);return navalContact(actor,payload,state,{saveEncounter,roll});}
    requireEncounter(actor,state);
    await assertMovementComplete(state);
    return fireNaval(actor,payload,state,{crewActor,barredPassenger,turnKey,tokenPose,counter:()=>tokenFor(actor,payload.tokenUuid,user),
      roll,rollDeviation,saveEncounter,seaStateFireModifier,localState});
  }
  // A single write to the vehicle's own light; no shared handling refresh.
  if(action==="operateSearchlight")return operateSearchlight(actor,payload,state,user,{crewActor,requireEncounter,phaseKey,assertMovementComplete,tokenFor,tokenPose,roadZones,localState,roll});
  if(action==="recordTripMass") {
    requireGM(user);
    if(state.active)throw new Error("Record a new departure between encounters.");
    if(actor.system.turnState?.crash||actor.system.turnState?.special)throw new Error("Resolve or review the pending maneuver/crash before recording a new departure.");
    readTripMass(actor.system.tripMass,actor.system.rules);
    const trip=createTripMass({id:foundry.utils.randomID(),mass:payload.mass},actor.system.rules);
    const updated=await actor.update({"system.tripMass":replace(trip)}),saved=readTripMass(actor.system.tripMass,actor.system.rules);
    if(!updated||!saved||JSON.stringify(saved)!==JSON.stringify(trip))throw new Error("Departure mass was not confirmed saved. Review the vehicle's recorded mass before trying again.");
    const dm=damageModifier(trip.mass),label=dm===1/3?"1/3":dm===2/3?"2/3":String(dm);
    return `${actor.name}: GM recorded departure mass ${trip.mass} lb; ordinary collision DM ${label}. This record continues until a new departure is explicitly recorded.`;
  }
  if(action==="conditions") {
    requireGM(user);
    const snapshot=conditionsRecord(actor),conditions=roadConditions(payload);
    const result=await writeRoadConditions(actor,conditions,{snapshot});
    if(!result.saved)throw new Error({changed:CONDITIONS_CHANGED,inconsistent:CONDITIONS_INCONSISTENT}[result.reason]??CONDITIONS_UNCONFIRMED);
    // The GM's surface replaces the settled one, so a recorded straddle (#245) no longer applies.
    const straddleNotes=await clearStraddling(actor);
    await refreshHandlingEquipment(actor);
    return [`${actor.name}: ${conditions.surface}, ${conditions.weather}, ${conditions.bank}; handling class ${actor.system.handlingClass}.`,...straddleNotes].join(" ");
  }
  if(action==="build") {await clearForChange(actor);return buildVehicle(actor,state);}
  if(action==="assignAiming")return assignAiming(actor,payload,state);
  if(action==="configureSeat")return configureSeat(actor,payload,state);
  if(action==="feedElectronics")return feedElectronics(actor,payload,state);
  if(action==="switchPlant"&&!state.active)return switchPlant(actor,state,null,{refresh:refreshInstalledPerformance});
  if(action==="freezeBody")return freezeBody(actor,payload,state,user,{designFor});
  if(action==="thawBody")return thawBody(actor,payload,state);
  if(action==="configureEjectionSeat")return configureEjectionSeat(actor,payload,state);
  if(action==="assignTurretGunner")return assignTurretGunner(actor,payload,state);
  if(action==="assignSecondDriver")return assignSecondDriver(actor,payload,state);
  if(action==="configureRocket")return configureRocket(actor,payload,state);
  if(action==="operateChute") {
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase.");
    await assertMovementComplete(state);
    const token=await tokenFor(actor,payload.tokenUuid,user);
    return operateChute(actor,crewActor(actor,payload.person,"driver"),token,state,payload,{
      tokenPose,placeField,roll,levelData:fieldLevelData(levelOf(token)),
      blockers:(source,shape,space)=>{
        const vehicles=source.parent.tokens.contents.filter(other=>other!==source&&other.actor?.type==="vehicle"&&
          levelOf(other)===levelOf(source)&&counterElevation(other)===counterElevation(source)&&!counterInFlight(other)&&
          space.blockedBy(tokenPose(other))).map(other=>other.actor);
        const person=exposedPedestrians(source.parent,state).some(other=>levelOf(other)===levelOf(source)&&space.blockedBy(tokenPose(other)));
        const fixed=collisionRegionSources(source.parent,source).filter(entry=>FIXED_OBSTACLE_KINDS.includes(entry.terrain?.kind));
        const {regions,unsupported}=sceneTerrainRegions(fixed,shape.scale);
        if(unsupported.length)throw new Error("Check the fixed obstacles before deploying the chute.");
        const blocked=regions.some(region=>counterTouchesPolygon({pose:space.center,length:2,width:space.width},region.points));
        return person||blocked?[...vehicles,null]:vehicles;
      }
    });
  }
  if(action==="wireTrigger")return wireTrigger(actor,payload,state);
  if(action==="connectBumper")return connectBumper(actor,payload,state);
  if(action==="switchBumper") {
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase.");
    return switchBumper(actor,payload,state,crewActor(actor,payload.person,"driver"));
  }
  if(action==="scanRadar")return scanRadar(actor,payload,state,user,{tokenFor,tokenPose,requireEncounter,phaseKey,roll});
  if(action==="connectRadar")return connectRadar(actor,payload,state);
  if(action==="connectGunnerResponse")return connectGunnerResponse(actor,payload,state);
  if(action==="linkComputerGunner")return linkComputerGunner(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  // Automatic targeting and the friend-or-foe identifier are set up between encounters (Compendium 1990 pp. 87, 89; #27).
  if(action==="pairGuidance")return pairGuidance(actor,payload,state,user,
    (vehicle,person)=>controlsUpdate(vehicle,person,person?driverAbility(vehicle,person).penalty+3:0));
  if(action==="programAutopilot")return programAutopilot(actor,payload,state);
  // Scrambled gunner or driving software is put right by the GM between encounters (Compendium 1990 p. 88 gives no repair).
  if(action==="restoreSoftware") {
    requireGM(user);if(state.active)throw new Error("Restore the software between encounters.");
    const pack=actor.items.get(payload.itemId);if(![SOFTWARE_KIND,PILOT_SOFTWARE].includes(pack?.system.kind))throw new Error("Choose a computer gunner or autopilot software package.");
    if(pack.system.scrambled!==true)return `${pack.name}: not scrambled.`;
    const saved=await confirmedWrite(()=>pack.update({"system.scrambled":false}),()=>pack.system.scrambled===false);
    if(!saved.saved)throw new Error(`${pack.name}: the change was not saved.`);
    if(pack.system.kind===PILOT_SOFTWARE)await refreshHandlingEquipment(actor);
    return `${pack.name}: restored; it gives +1 to ${pack.system.kind===PILOT_SOFTWARE?"handling":"hit"} again.`;
  }
  if(action==="connectAtad")return connectAtad(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="setIffCode")return setIffCode(actor,payload,state);
  if(action==="configureWheelguard")return configureWheelguard(actor,payload,state);
  if(action==="configureComponentArmor")return configureComponentArmor(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="configureAntiTheft")return configureAntiTheft(actor,payload,state);
  if(action==="switchAntiTheft"||action==="intrusion") {
    if(state.active){
      requireEncounter(actor,state);
      if(payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    }
    if(action==="switchAntiTheft")return switchAntiTheft(actor,payload);
    requireGM(user);
    requireEncounter(actor,state);
    const event=choice(payload.event,["entry","pry","dismantle"],"intrusion");
    const tokens=encounterCounters(actor,state);
    if(tokens.length!==1)throw new Error("Use one vehicle counter on the encounter scene.");
    const report=await answerIntrusion(actor,tokens[0],state);
    return actor.name+" ("+event+"): "+(report||"no anti-theft response.");
  }
  if(action==="configureLaserWeb")return configureLaserWeb(actor,payload,state,mayAddEquipment(actor,user));
  if(action==="configureRadarSeeking")return configureRadarSeeking(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="switchSeeker") {
    if(state.active){requireEncounter(actor,state);if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase.");}
    return switchSeeker(actor,payload,state,state.active?crewActor(actor,payload.person,"driver"):null);
  }
  if(action==="configureLaserGuidance")return configureLaserGuidance(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="configureWheelHub")return configureWheelHub(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="configureWeaponPods")return configureWeaponPods(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="podWeapon")return podWeapon(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="addGrenadeBox")return addGrenadeBox(actor,payload,state,user,{allowed:mayAddEquipment(actor,user),designFor,refresh:refreshInstalledPerformance});
  if(action==="loadRack")return loadRack(actor,payload,state,{designFor,rejectionText});
  if(action==="configureCarrier"){const report=await configureCarrier(actor,payload,state,{allowed:mayAddEquipment(actor,user),designFor});let note="";try{await refreshInstalledPerformance(actor);}catch(error){note=` Its top speed was not refreshed (${rejectionText(error)}); the GM refreshes the vehicle.`;}return report+note;}
  if(action==="setWeaponCover")return setWeaponCover(actor,payload,state);
  if(action==="crewAir") {
    requireGM(user);
    if(actor.type!=="vehicle")throw new Error("Choose a vehicle.");
    const people=occupants(actor,state).filter(person=>person.system.health.value>0).length;
    return crewAir(actor,payload,state,people);
  }
  if(action==="configurePintle")return configurePintle(actor,payload,state,mayAddEquipment(actor,user));
  if(action==="configureLowTechMount")return configureLowTechMount(actor,payload,state,user,{allowed:mayAddEquipment(actor,user),designFor:items=>designFor(actor,items),refresh:()=>refreshCargoWeight(actor)});
  if(action==="rotateRingMount")return rotateRingMount(actor,payload,state,user);
  if(action==="fireArtillery")return fireArtillery(actor,payload,state,user,{roll,rollReport,saveEncounter});
  if(action==="configureWeaponCover")return configureWeaponCover(actor,payload,state,{allowed:mayAddEquipment(actor,user),designFor,refresh:refreshCargoWeight});
  if(action==="configureFireInsulation")return configureFireInsulation(actor,payload,state,{allowed:mayAddEquipment(actor,user)});
  if(action==="configureGuardPair")return configureGuardPair(actor,payload,state);
  if(action==="configureTurret")return configureTurret(actor,payload,state);
  if(action==="removeEquipment"){if(!mayRemoveEquipment(actor,user))throw new Error(REMOVE_AFTER_BUILD);return removeEquipment(actor,payload.itemId,state);}
  if(action==="configureLink")return configureLink(actor,payload,state);
  if(action==="deployEquipmentLink") {
    payload={itemId:payload.itemId,person:payload.person,phase:payload.phase,raised:payload.raised};
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
    const leader=game.users.activeGM,requester=game.users.get(user.id),requesterRole=requester?.role,requesterGM=requester?.isGM,person=crewActor(actor,payload.person,"driver");
    const encounterInputs=value=>JSON.stringify({id:value.id,active:value.active,turn:value.turn,phase:value.phase,participants:value.participants,rules:value.rules}),expectedEncounter=encounterInputs(state);
    const prepare=(stamped=false)=>{
      if(!primaryGM()||game.users.activeGM!==leader||game.user!==leader)throw new Error("The active GM changed while preparing this action.");
      if(!requester||game.users.get(user.id)!==requester||requester.role!==requesterRole||requester.isGM!==requesterGM)throw new Error("The requesting user changed while preparing this action.");
      if(foundry.utils.fromUuidSync(actor.uuid)!==actor)throw new Error("The acting vehicle changed; refresh and try again.");
      owned(actor,requester);const current=encounter();validateEncounterRules(current.rules);
      if(encounterInputs(current)!==expectedEncounter)throw new Error("The encounter changed while preparing this action; refresh and try again.");
      requireEncounter(actor,current);assertSupportedRecord(actor);assertSupportedRecord(person);
      if(crewActor(actor,payload.person,"driver")!==person)throw new Error("The selected crew member changed; refresh and try again.");
      if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot operate vehicle weapon controls.");
      const plan=prepareLinkedDeployment(actor,payload,current,person,{stamped});
      for(const dependency of plan.dependencies)assertSupportedRecord(actor.items.get(dependency.id));
      return plan;
    };
    const first=prepare(),signature=plan=>JSON.stringify({design:plan.design,dependencies:plan.dependencies}),expectedInputs=signature(first),references=first.dependencies.map(input=>actor.items.get(input.id));
    await refreshHandlingEquipment(actor);
    const plan=prepare();
    const revalidate=(stamped=false)=>{const again=prepare(stamped);if(signature(again)!==expectedInputs||!sameValue(again.updates,plan.updates)||references.some(item=>actor.items.get(item.id)!==item))throw new Error("Linked mechanism inputs changed while preparing this action; refresh and try again.");};
    revalidate();
    return startLinkedDeployment(actor,plan,person,state,()=>revalidate(true));
  }
  if(action==="adjustServiceFunds")return adjustServiceFunds(actor,payload,state,user);
  if(action==="service")return performService(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="purchaseWeapon")return purchaseWeapon(actor,payload,state,user,roll,items=>designFor(actor,items),()=>refreshInstalledPerformance(actor));
  if(action==="changeArmorType")return changeArmorType(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="refitGear")return refitGear(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="changeEngineMod")return changeEngineMod(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="changeTireType")return changeTireType(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="purchaseSidecar")return purchaseSidecar(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="purchaseSuspension")return purchaseSuspension(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="purchasePlant")return purchasePlant(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="purchaseEnginePart")return purchaseEnginePart(actor,payload,state,user,roll,(items,options)=>designFor(actor,items,options),()=>refreshInstalledPerformance(actor));
  if(action==="purchaseMagazine")return purchaseMagazine(actor,payload,state,user,roll,items=>designFor(actor,items),()=>refreshInstalledPerformance(actor));
  if(action==="purchaseAccessory")return purchaseAccessory(actor,payload,state,user,roll,items=>designFor(actor,items),()=>refreshInstalledPerformance(actor));
  if(action==="clearStuckTransfer")return clearStuckTransfer(actor,payload,user);
  if(action==="carrySpare")return carrySpare(actor,payload,state,user,designFor,refreshInstalledPerformance);
  if(action==="sellInventory")return sellInventory(actor,payload,state,user);
  // Drowning out (Classic p. 24): the GM may clear a drowned power unit at any time.
  if(action==="clearDrowned"){requireGM(user);if(actor.type!=="vehicle")throw new Error("Only a vehicle has a power unit to clear.");return clearDrowned(actor);}
  // In or out of an encounter: a stale record would otherwise hold its HC penalty (#209).
  if(action==="edgeCornerClear"){requireGM(user);return clearEdgeCorner(actor);}
  if(action==="edgeLandingClear"){requireGM(user);return clearEdgeLanding(actor);}
  if(action==="cycleFallMark"){requireGM(user);return markCycleFallen(actor,state);}
  if(action==="purchaseArmor")return purchaseArmor(actor,payload,state,user,roll,(armor,sidecarArmor,bedBoxArmor)=>designFor(actor,undefined,{armor,sidecarArmor,bedBoxArmor}),()=>refreshInstalledPerformance(actor));
  if(action==="installArmor")return installArmor(actor,payload,state,user,roll,(armor,sidecarArmor,bedBoxArmor)=>designFor(actor,undefined,{armor,sidecarArmor,bedBoxArmor}),()=>refreshInstalledPerformance(actor));
  if(action==="magazine") {
    if(state.active){requireEncounter(actor,state);if(payload.phase!==phaseKey(state))throw new Error("The phase has changed.");}
    if(["fitShared","removeShared","useShared","usePrivate"].includes(payload.operation))
      return configureShared(actor,payload,state,{allowed:mayAddEquipment(actor,user),designFor,refresh:refreshCargoWeight});
    return configureMagazines(actor,payload,state);
  }
  if(action==="loadRounds")return loadRounds(actor,payload,state,user,{designFor:items=>designFor(actor,items),recalculate:()=>refreshInstalledPerformance(actor)});
  if(action==="loadGrenadeLauncher")return loadGrenadeLauncher(actor,payload,state,user,{designFor:items=>designFor(actor,items),recalculate:()=>refreshInstalledPerformance(actor)});
  if(action==="fireGrenadeLauncher")return fireGrenadeLauncher(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,crewActor,vehicleArc,requireWeaponMount,aimingBonus,recalculate:async()=>{const stats=designFor(actor);await actor.update({"system.acceleration":faultedPerformance(actor,stats).acceleration,"system.topSpeed":faultedPerformance(actor,stats).topSpeed});},saveEncounter});
  if(action==="areaSweep")return areaSweep(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,crewActor,vehicleArc,requireWeaponMount,requireWeaponPower,aimingBonus,ammoUpdate,validateRollFormula,roll,saveEncounter,layFlameSmoke,recoilHazard:difficulty=>applyControl(actor,difficulty,2,state,headingOfTravel(actor,localState(actor,state).heading))});
  if(action==="jettisonSidecar")return jettisonSidecarAction(actor,payload,state,user,{crewActor,occupants,assertMovementComplete,applyControl,refreshInstalledPerformance,saveEncounter,tokenFor,tokenPose,designFor,travelHeading:(actor,state,token)=>ongoingCrashHeading(actor.system.turnState?.crash,state)??headingOfTravel(actor,0,token)});
  if(action==="cycleBladePass")return cycleBladePassAction(actor,payload,state,user,{tokenFor,tokenPose,localState,assertMovementComplete,roll,applyControl,saveEncounter});
  // Hiring or dismissing a pit crew for a racing event (Dueltrack p. 30; #28).
  if(action==="pitCrew")return pitCrewAction(actor,payload,state,user);
  // A combustion engine's fuel tank or beam battery, added to a design before its first build (#28).
  if(action==="fuelTank"||action==="beamBattery"||action==="boostBottle") {
    if(state.active)throw new Error("Install equipment between encounters.");
    if(!mayAddEquipment(actor,user))throw new Error(ADD_AFTER_BUILD);
    // Both belong to a combustion engine: an electric plant powers its own beam weapons and burns no fuel.
    if(!isGasEngine(actor.system.design.plant))throw new Error("Choose a combustion engine as the design's power unit first.");
    const part=action==="fuelTank"?fuelTankPart(payload.tank,payload.gallons):action==="boostBottle"?boostBottlePart():beamBatteryPart();
    requireAllowedSource(action==="fuelTank"?"A fuel tank":action==="boostBottle"?"A boost bottle":"A laser battery",part.flags["ballistic-asphalt"].source,worldPublications());
    await actor.createEmbeddedDocuments("Item",[part]);
    return `${part.name} installed on ${actor.name}${action==="fuelTank"?", full":""}.`;
  }
  if(action==="preset") {
    if(state.active)throw new Error("Install equipment between encounters.");
    if(!mayAddEquipment(actor,user))throw new Error(ADD_AFTER_BUILD);
    const preset=requireAllowedPreset(INSTALLABLE_PRESETS[choice(payload.preset,Object.keys(INSTALLABLE_PRESETS),"equipment preset")],worldPublications());
    requireCraftFit(preset,actor.system.design,worldPublications());
    if(reserveItem(preset)){
      const {body,plant}=actor.system.design;
      if(isCarTrailer(body)||isSemiTrailer(body))throw new Error("A trailer cannot fit an electric laser reserve.");
      if(isGasEngine(plant))throw new Error("Use the engine battery for a combustion vehicle.");
    }
    if(AERO_KINDS.includes(preset.system.kind)&&vehicleFamily(actor.system.design.body)==="cycle")throw new Error(CYCLE_AERO_REFUSAL);
    if(["brushcutter","ramplate"].includes(preset.system.kind)&&cutterWithRamplate([...actor.items.contents,preset]))throw new Error(CUTTER_RAMPLATE_REFUSAL);
    if(preset.system.kind==="rollCage"&&(actor.system.initialized||actor.items.some(item=>item.system.kind==="plant")))throw new Error("A roll cage must be fitted before the vehicle's first build.");
    await actor.createEmbeddedDocuments("Item",[sizeConvertible(clone(preset),actor.system.design)]);
    return `${preset.name} installed on ${actor.name}.`;
  }
  if(action==="stockDesign") {
    if(state.active)throw new Error("Load a ready-made design between encounters.");
    if(actor.system.initialized||actor.system.originalConstruction?.chassis||actor.items.some(item=>item.system.kind==="plant"))throw new Error("A ready-made design can only be loaded before the vehicle's first build.");
    if(!mayAddEquipment(actor,user))throw new Error(ADD_AFTER_BUILD);
    const key=choice(payload.design,Object.keys(STOCK_DESIGNS),"ready-made design"),entry=requireAllowedStockDesign(STOCK_DESIGNS[key],worldPublications(),{ruleset:worldRuleset()});
    const data=stockDesignActorData(entry),existing=actor.items.contents.map(item=>item.id);
    const budget=Number.isFinite(actor.system.design?.budget)?actor.system.design.budget:0;
    const clearUnused=Object.fromEntries(RECORD_FACINGS.filter(face=>!(face in data.armor)&&face in (actor.system.armor??{})).map(face=>[face,{value:0,max:0,metal:0,metalMax:0}]));
    const updated=await actor.update({"system.design":replace({...data.design,budget}),"system.armor":{...clearUnused,...data.armor},"system.sidecarArmor":data.sidecarArmor,"system.notes":data.notes,"system.sidecar":replace(data.sidecar)});
    if(!updated)throw new Error(`Could not load ready-made design ${entry.name} onto ${actor.name}.`);
    if(existing.length)await actor.deleteEmbeddedDocuments("Item",existing);
    const items=stockDesignItems(entry);
    if(items.length)await actor.createEmbeddedDocuments("Item",items);
    return `Loaded ready-made design ${entry.name} (${bodyDisplayName(entry.design.body)}) onto ${actor.name}.${entry.gunners?` Assign a driver and ${entry.gunners} gunner${entry.gunners===1?"":"s"} before building.`:" Assign a driver and initialize the design when ready."}`;
  }
  if(action==="crew") {
    if(state.active)throw new Error("Assign crew between encounters.");
    const person=game.actors.get(payload.person);if(!person||person.type!=="driver"||!person.testUserPermission(user,"OBSERVER"))throw new Error("Choose an accessible driver record.");
    requireNotFrozen(person);
    const rider=actor.system.sidecar?.passengerId??"",reserved=notes=>notes.length?` ${notes.join("; ")}.`:"";
    const role=choice(payload.role,["driver","gunner","tripodGunner","passenger","sidecarPassenger"],"crew role");
    const crew=actor.system.crew.filter(member=>member.actorId!==person.id&&!(role==="driver"&&member.role==="driver")).map(member=>({...member.toObject?.()??member}));
    if(role==="sidecarPassenger") {
      if(!actor.system.design.sidecar)throw new Error("Attach a sidecar before assigning a sidecar passenger.");
      if(fittedTurret(actor.system))throw new Error("A turret sidecar has no passenger seat.");
      const notes=checkSeatPlan(actor,{crew,passengerId:person.id},user);
      await actor.update({"system.crew":crew,"system.sidecar.passengerId":person.id});
      return `${person.name} assigned as sidecarPassenger.${reserved(notes)}`;
    }
    // Classic p. 51: a single passenger rides behind a cycle's driver.
    if(role==="passenger"&&vehicleFamily(actor.system.design.body)==="cycle"&&crew.filter(member=>member.role==="passenger").length>=CYCLE_PILLION)throw new Error("A cycle carries one passenger behind its driver.");
    crew.push({actorId:person.id,role});
    const notes=checkSeatPlan(actor,{crew,passengerId:rider===person.id?"":rider},user);
    const clearSidecar=actor.system.sidecar?.passengerId===person.id?{"system.sidecar.passengerId":""}:{};
    await actor.update({"system.crew":crew,...clearSidecar});return `${person.name} assigned as ${role}.${reserved(notes)}`;
  }
  if(action==="swapSeats")return swapSeats(actor,payload,state,user);
  if(action==="removeCrew") {
    if(state.active)throw new Error("Assign crew between encounters.");
    const seats=actor.system.crew.map(member=>({actorId:member.actorId,role:member.role})),rider=actor.system.sidecar?.passengerId??"";
    const refusal=seatRefusal(seatsOf(actor.system),seatsOf({crew:seats.filter(member=>member.actorId!==payload.person),sidecar:{passengerId:rider===payload.person?"":rider}}),user);
    if(refusal)throw new Error(refusal);
    const clearSidecar=actor.system.sidecar?.passengerId===payload.person?{"system.sidecar.passengerId":""}:{};await actor.update({"system.crew":actor.system.crew.filter(member=>member.actorId!==payload.person).map(member=>({...member.toObject?.()??member})),...clearSidecar});return "Crew assignment removed.";
  }
  if(action==="damage") {requireGM(user);return damageVehicle(actor,payload,state);}
  // The struck vehicle's driver picks the corner it turns about while it is pushed (Classic pp. 19-20).
  if(action==="conformPivot") {
    owned(actor,user);
    const state=encounter();requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
    const due=pushesAgainst(readContacts(state.collisionContacts),actor.uuid,state).find(entry=>entry.key===payload.contact);
    if(!due)throw new Error("No vehicle can push this one now.");
    const pivot=choice(payload.pivot,due.choices,"push pivot");
    state.collisionContacts=state.collisionContacts.map(row=>row.key===due.key?{...row,impact:{...row.impact,pivot}}:row);
    await saveEncounter(state);
    return `${actor.name}, if pushed: ${PIVOT_LABELS[pivot].toLowerCase()}.`;
  }
  if(action==="tireFire") {
    requireGM(user);if(actor?.type!=="vehicle")throw new Error("Mark a tire fire on a vehicle.");
    const index=finite(payload.tire,"Tire index",{min:0,max:actor.system.tires.length-1,integer:true}),burning=payload.burning===true,tire=actor.system.tires[index];
    if(burning&&(tire.missing||tire.wheelLost||!(tire.value>0)))throw new Error("There is no tire left there to burn.");
    if((tire.burning===true)===burning)throw new Error("This tire already has that recorded state.");
    if(await actor.update({"system.tires":actor.system.tires.map((entry,at)=>({...entry.toObject?.()??entry,...(at===index?{burning}:{})}))})===undefined)throw new Error("The tire's fire was not saved; nothing changed.");
    // With the last fire out, foam that struck earlier no longer helps the next roll.
    const state=encounter();if(state.active&&!vehicleAlight(actor.system)&&clearFoamHits(state,actor.uuid))await saveEncounter(state);
    return `${actor.name}: ${tire.label} ${burning?"set alight":"fire put out"} by the GM.`;
  }
  if(action==="wheel") {
    requireGM(user);
    const index=finite(payload.tire,"Wheel index",{min:0,max:actor.system.tires.length-1,integer:true});
    const tires=clone(actor.system.tires),present=payload.present===true;
    if(present&&state.active)throw new Error("Adjudicate wheel replacement between encounters.");
    if(Boolean(tires[index].wheelLost)===!present)throw new Error("This wheel already has that recorded state.");
    tires[index]={...tires[index],wheelLost:!present,missing:true,value:0};
    const consequences=await updateTires(actor,tires,state);
    return `${actor.name}: ${tires[index].label} wheel ${present?"replacement recorded by GM; fit a tire separately":"assembly destroyed"}.${consequences.length?` ${consequences.join("; ")}.`:""}`;
  }
  // Every earlier dispatcher branch returns. Unknown requests must not reach
  // the shared handling refresh used by the remaining encounter actions.
  if(!["collision","obstacleCollision","ditchFall","rubbleCollision","evenOut","detonateMines","crash","move","attack","shootCeiling","speed","lockSpeed","hazard","jumpTakeoff","jumpLanding","fallStart","fallImpact","automatic","skipMovement","holdMovement","reclaimMovement","continueSpecial","moveWeaponCover","deployGuardPair","deployTurret","deployStation","deployPanels","moveCargoDoor","sunroof","moveConvertible","switchPlant","fireEjectionSeat","takeControl","switchDriver","recoverSpin","openBoostBottle","switchStealth","detonateBomb","fireRockets","switchOverdrive","ejectAmmunition","ejectPods","orderComputerGunner","computerGunnerFire","switchJammer","setAtadRange","triggerCapacitors","pitStop"].includes(action))throw new Error(typeof action==="string"?`Unknown action: ${action}`:"Unknown action.");
  requireEncounter(actor,state);
  if(payload.phase!==phaseKey(state)) throw new Error("This action belongs to an earlier phase; refresh and try again.");
  // Collision eligibility (including the printed mass domain) must precede
  // even derived handling writes. The resolver refreshes after its preflight.
  if(action==="collision") return collide(actor,payload,state,user);
  if(action==="obstacleCollision") return collideFixedObstacle(actor,payload,state,user);
  if(action==="ditchFall") return collideFixedObstacle(actor,payload,state,user,"ditch");
  if(action==="rubbleCollision") return collideFixedObstacle(actor,payload,state,user,"rubble");
  if((action==="crash"||action==="recoverSpin")&&actor.system.turnState.crash&&isWaterBody(sailingBody(actor.system))) {
    throw new Error("A road crash cannot be resolved afloat. Have the GM check the saved result before using Boat Crash Table 5.");
  }
  if(action==="recoverSpin") return recoverSpin(actor,payload,state,user);
  if(action==="moveConvertible"&&!payload.down&&pintleOf(actor.items.contents)&&occupants(actor,state).some(person=>standingAtGun(actor,person,state)))
    throw new Error("Sit down before raising the top.");
  if(action==="switchPlant") {
    const person=crewActor(actor,payload.person,"driver");
    if(barredPassenger(actor.system,person.id)||barredSidecarRider(actor.system,person.id))throw new Error("The driver or a gunner switches the power plants.");
    return switchPlant(actor,state,person,{refresh:refreshInstalledPerformance});
  }
  if(action==="moveConvertible")return moveConvertible(actor,payload,state,crewActor(actor,payload.person,"driver"));
  if(action==="sunroof")return operateSunroof(actor,payload,state,crewActor(actor,payload.person,"driver"),occupants(actor,state));
  if(action==="fireEjectionSeat") {
    const person=crewActor(actor,payload.person,"driver");
    const counter=encounterCounters(actor,state)[0];
    const heading=counter?headingOfTravel(actor,tokenPose(counter).pose.rotation):0;
    const altitude=counter?Math.max(0,(counter.elevation??0)/15):0;
    return fireEjectionSeat(actor,payload,state,person,{turnKey,heading,altitude});
  }
  if(action==="holdMovement") return holdMovement(actor,state);
  if(action==="reclaimMovement") return reclaimMovement(actor,state);
  if(action==="lockSpeed") return lockSpeed(actor,payload,state,user);
  if(action==="takeControl") return takeControl(actor,payload,state,user);
  if(action==="switchDriver") return switchDriver(actor,payload,state);
  if(action==="detonateMines") return detonateMines(actor,payload,state,user);
  // A pit stop: fuel and tires for a stopped vehicle, timed by its crew (Dueltrack p. 29; #28).
  if(action==="pitStop"){await assertMovementComplete(state);return pitStop(actor,payload,state,user,{roll,designFor,refresh:refreshInstalledPerformance});}
  // Triggering surge capacitors is a firing action (Compendium 1990 p. 51; #27).
  if(action==="triggerCapacitors"){await assertMovementComplete(state);return triggerCapacitors(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText,speedLimits});}
  // Opening a boost bottle is a firing action (Compendium 1990 p. 53; #28).
  if(action==="openBoostBottle"){await assertMovementComplete(state);return openBoostBottle(actor,payload,state,{crewActor,barredPassenger,turnKey,roll,rejectionText});}
  // A computer gunner is given its target by word of mouth and fires for itself (Compendium 1990 p. 88; #27).
  if(action==="orderComputerGunner")return orderComputerGunner(actor,payload,state,{crewActor,rejectionText,
    sourceCounter:()=>ownedToken(actor,sceneDocs(actor,payload).source,user),targetEnd:gunnerTargetEnd});
  if(action==="computerGunnerFire"){await assertMovementComplete(state);return computerGunnerFire(actor,payload,state,user);}
  // Switching the radar jammer is a firing action (Compendium 1990 p. 90; #27).
  // Changing the distance automatic targeting watches is a firing action (Compendium 1990 p. 87; #27).
  if(action==="setAtadRange"){await assertMovementComplete(state);return setAtadRange(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText,forget:async weapon=>{const key=`${actor.uuid}|${weapon.id}`;if(state.atad?.[key]){delete state.atad[key];await saveEncounter(state);}}});}
  if(action==="switchJammer"){await assertMovementComplete(state);return switchJammer(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText},SWITCHED_DEVICES[choice(payload.device??"radarJammer",Object.keys(SWITCHED_DEVICES),"switched device")]);}
  // Compendium p. 92 assigns no firing action to the driver's stealth switch.
  if(action==="switchStealth") {
    if(actor.type!=="vehicle"||actor.system.destroyed||!vehicleDriver(actor,state))throw new Error("A driver at the controls is needed to switch stealth.");
    if(typeof payload.on!=="boolean")throw new Error("Choose whether to switch stealth on or off.");
    if(!stealthFitted(actor))throw new Error("This vehicle has no working stealth equipment.");
    if(payload.on===stealthOn(actor,state))throw new Error("Stealth is already in that state.");
    const limits=speedLimits(actor,state,{quiet:payload.on});
    if(payload.on&&Math.abs(actor.system.speed)>directionLimit(actor.system.speed,limits.topSpeed))throw new Error("Slow to the stealth speed limit before switching it on.");
    const mark=payload.on?state.id:null;
    const write=await confirmedWrite(()=>actor.update({"system.turnState.stealth":mark}),()=>actor.system.turnState.stealth===mark);
    if(!write.saved)throw new Error("The stealth setting was not saved.");
    return `${actor.name}: stealth ${payload.on?"on":"off"}. Top speed ${limits.topSpeed} mph, acceleration ${limits.acceleration} mph a turn.${payload.on?` ${driveNoise}`:""}`;
  }
  // Switching overdrive is a firing action too (Compendium 1990 p. 90; #27).
  if(action==="ejectAmmunition") {
    await assertMovementComplete(state);
    return ejectAmmunition(actor,payload,state,{crewActor,barredPassenger,turnKey});
  }
  if(action==="ejectPods"){await assertMovementComplete(state);const token=await tokenFor(actor,payload.tokenUuid,user);return ejectPods(actor,payload,state,{token,tokenPose,crewActor,barredPassenger,turnKey,rejectionText,refresh:refreshInstalledPerformance});}
  if(action==="detonateBomb") {
    await assertMovementComplete(state);
    const token=await tokenFor(actor,payload.tokenUuid,user);
    const person=crewActor(actor,payload.person,"driver");
    if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
    await ensureHitStore();
    const lines=await detonateBomb(actor,token,payload.ids,"front",state,person,bombDeps);
    return lines.join(" ");
  }
  if(action==="fireRockets") {
    const person=crewActor(actor,payload.person,"driver");
    if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
    if(coupledTrailerActor(actor)||towingActorOf(actor)||carriedByActor(actor))throw new Error("Unhitch or unload before firing rockets.");
    return fireRockets(actor,payload,state,person,rocketDeps);
  }
  if(action==="switchOverdrive"){await assertMovementComplete(state);return switchOverdrive(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText});}
  if(action==="evenOut") return evenOut(actor,payload,state,user,{tokenFor,tokenPose,localState,roadZones,phaseKey,refresh:refreshHandlingEquipment});
  // Legacy vaults consult design weight at landing. Admit that existing input
  // before even refreshing handling or starting a flight step; this does not
  // introduce a new mass/speed snapshot or certify the alpha landing formula.
  if(action==="crash"&&localState(actor,state).crash?.kind==="vault")return resolveCrash(actor,payload,state,user);
  // Reject these existing scalar/permission failures before derived handling
  // writes. The consumers below still check again after the refresh await.
  if(action==="hazard")hazardRequest(payload);
  if(["skipMovement","jumpTakeoff","jumpLanding","fallStart","fallImpact"].includes(action))requireGM(user);
  // A fall begins under the rules the world uses now (#37). One saved under the Catalog From Hell rules is a flight:
  // its impact is that flight's landing.
  if(action==="fallStart")(catalogJumpsOn()?planCatalogFall:planFallStart)(actor,payload,state);
  if(action==="fallImpact"){if(catalogFallSaved(actor))planCatalogLanding(actor,landingOfFall(payload),state,movedThisPhase(actor,state));else planFallImpact(actor,payload,state);}
  // A jump takes off under the rules the world uses now, and lands under the ones it took off with (#37).
  if(action==="jumpTakeoff")(catalogJumpsOn()?planCatalogTakeoff:planJumpTakeoff)(actor,payload,localState(actor,state),state,takeoffRequest(actor,payload).ramp);
  if(action==="jumpLanding"){if(catalogLanding(actor))planCatalogLanding(actor,payload,state,movedThisPhase(actor,state));else planJumpLanding(actor,payload);}
  const admission=["move","attack"].includes(action)?liveActionAdmission(actor,payload,state,user):null,readmit=admission?.check;
  // A legacy omitted source selects once. Later active-Token ordering must not
  // let preparation or effects silently switch away from the admitted Token.
  if(admission?.tokenUuid)payload={...payload,tokenUuid:admission.tokenUuid};
  // Preparation is read-only. Reject illegal movement before a stale equipment
  // bonus can cause even a derived handling update. Re-prepare after refresh:
  // its asynchronous document update can change movement inputs through hooks.
  const initialMove=action==="move"?await prepareVehicleMove(actor,payload,user,state):null;
  // Discard the early volley plan; its links, crew, aiming and fixed-line
  // solutions are all rebuilt after the asynchronous handling refresh below.
  // Its snapshot of the volley's inputs is compared again before the first write.
  const earlyVolley=action==="attack"?await prepareAttackVolley(actor,payload,state,user):null;
  // Existing speed admission is synchronous/read-only. Reject before derived
  // handling writes, then discard and rebuild after their asynchronous refresh.
  if(action==="speed")prepareSpeedChange(actor,payload,state);
  readmit?.();
  if(initialMove)verifyTokenGeometry(initialMove.token,initialMove.sourceGeometry);
  if(initialMove)verifyMoveParticipants(actor,initialMove.participantReadSet);
  if(initialMove)verifyOwnMovement(actor,initialMove.ownInputReadSet);
  if(initialMove)verifyMovementScene(initialMove.token,initialMove.geometry,initialMove.sceneInputReadSet);
  if(initialMove)verifyNativeTokenMovement(initialMove.token,initialMove.tokenPatch);
  await refreshHandlingEquipment(actor);
  readmit?.();
  const local=action==="move"?null:localState(actor,state);
  if(action==="moveWeaponCover")await assertMovementComplete(state);
  if(["deployGuardPair","deployTurret","deployStation","deployPanels","moveCargoDoor","moveWeaponCover"].includes(action)) {
    const person=crewActor(actor,payload.person,"driver");
    if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot operate vehicle weapon controls.");
    if(action==="moveWeaponCover") {
      const weapon=actor.items.get(payload.itemId);
      if(barredSidecarRider(actor.system,person.id)&&!weapon?.system.onSidecar)throw new Error("Choose a weapon on the sidecar.");
      if(weapon){
        const reason=turretGunnerRefusal(actor.items.contents,actor.system.crew,person.id,weapon,edition(state));
        if(reason)throw new Error(reason);
      }
      return moveWeaponCover(actor,payload,turnKey(state),person);
    }
    if(action==="moveCargoDoor")return moveCargoDoor(actor,payload,state,person);
    if(action==="deployStation")return deployStation(actor,payload,state,person,{rejectionText});
    if(action==="deployPanels")return deployPanels(actor,payload,state,person,{rejectionText});
    return action==="deployGuardPair"?deployGuardPair(actor,payload,state,person):deployTurret(actor,payload,state,person);
  }
  if(action==="speed") return applyVehicleSpeedChange(actor,payload,state);
  if(action==="hazard") {
    const {difficulty,smallTree}=hazardRequest(payload);
    // Read the blade after the handling refresh: a working front brush blade
    // mows the small tree down with no hazard roll and no document write. Only
    // forward travel meets the tree with the front; reversing takes the hazard.
    if(smallTree&&actor.system.speed>0&&brushcutterClearsSmallTree(actor.items.contents))return `${actor.name}: the brushcutter mows down the small tree; no D${difficulty} hazard.`;
    if(isAirCapable(actor.system.design)&&Boolean(actor.system.turnState?.heli?.airborne)) {
      return heliResolveHazard(actor,difficulty,state,{driver:vehicleDriver(actor,state),roll,phase:phaseKey(state),designFor,faultedPerformance});
    }
    const heliTail=heliHazardReduction(actor),effectiveHazard=Math.max(0,difficulty-heliTail);
    if(heliTail>0&&effectiveHazard===0)return `${actor.name}: improved tail assembly absorbs the D${difficulty} hazard at ${Math.abs(actor.system.speed)} mph.`;
    return applyControl(actor,effectiveHazard,2,state,headingOfTravel(actor,local.heading));
  }
  if(action==="jumpTakeoff"){const {counter,ramp}=takeoffRequest(actor,payload);
    if(!catalogJumpsOn())return recordJumpTakeoff(actor,payload,local,state,counter,ramp);
    // The ramp changes the speed: speed-dependent equipment is refreshed after.
    const report=await recordCatalogTakeoff(actor,payload,local,state,counter,ramp);
    try{await refreshHandlingEquipment(actor);}catch(caught){return `${report} The takeoff is saved, but refreshing handling equipment failed (${rejectionText(caught)}); refresh the vehicle before play.`;}
    return report;
  }
  if(action==="fallStart")return catalogJumpsOn()?recordCatalogFall(actor,payload,state,encounterCounters(actor,state)[0]?.uuid??null):recordFallStart(actor,payload,state);
  if(action==="fallImpact"&&catalogFallSaved(actor))return landCatalogFlight(actor,landingOfFall(payload),local,state);
  // A held landing check can stop the vehicle: speed-dependent equipment is refreshed after.
  if(action==="fallImpact"){
    let fall=null;try{fall=readFalling(actor.system.turnState?.falling,edition(state));}catch{}
    const {speed}=actor.system,counter=encounterCounters(actor,state)[0];
    const report=await resolveFallImpact(actor,payload,state,{roll,pick:randomIndex,saveEncounter,encounter,counter,travelHeading:headingOfTravel(actor,local.heading),landed:record=>counter?landingEdges(actor,counter,record,{tokenPose}):{}});await refreshHandlingEquipment(actor);
    if(!fall||!counter||actor.system.turnState?.falling!=null)return report;
    let ground;
    try {
      ground=await fallLanding(actor,counter,fall,state,speed);
      const behind=edgesBehind(actor);
      if(behind.length)ground.push(`${actor.name}: part of it is still over the edge it fell from (Wall ${behind.join(", ")}). It stays where it landed, and that edge is ignored until it has driven clear of it`);
    }
    catch(failure){throw amendError(failure,text=>`${report} The impact is saved, but resolving what is under the vehicle where it landed stopped: ${text.replace(/\.$/,"")}. The GM resolves the road, terrain and counters under it.`);}
    return ground.length?`${report} ${ground.join("; ")}.`:report;
  }
  if(action==="jumpLanding") {
    return landCatalogFlight(actor,payload,local,state);
  }
  if(action==="automatic") {
    const weapon=actor.items.get(payload.itemId);if(weapon?.type!=="weapon")throw new Error("Choose a weapon.");
    if(isBomb(weapon.system)&&!weapon.system.automatic)throw new Error("Release bombs by hand over a target.");
    if(navalLauncher(weapon.system)&&!weapon.system.automatic)throw new Error(NAVAL_LAUNCH_ONLY);
    if(weapon.system.pintle&&!weapon.system.automatic)throw new Error("Fire the standing mount by hand.");
    if((isTurretMount(weapon.system.mount)||weapon.system.sponson)&&!weapon.system.automatic)throw new Error("A turret cannot use automatic fire.");
    // Compendium 1990 pp. 33, 79. Check the immediate shot before spending the action.
    if(!weapon.system.automatic){requireOpenCover(weapon.system,state);requireLegalCorner(actor,weapon.system);}
    const stream=cloudStreamer(weapon.system)&&!weapon.system.automatic;
    if(stream&&!isCorner(weapon.system.mount))throw new Error("A gas streamer's automatic fire is not supported yet outside a corner. Fire it by hand.");
    if(stream&&payload.timer!==undefined)throw new Error("A gas streamer fires immediately and cannot use a timer.");
    const source=stream?await tokenFor(actor,payload.tokenUuid,user):null;
    if(stream)planAutomaticShot(actor,weapon,state,user,source);
    // Neither has an automatic shot: a shell has no line to fire along, and thrown mines need a chosen square (Compendium 1990, p. 77).
    if(areaLightShell(weapon.system)&&!weapon.system.automatic)throw new Error("An illumination launcher is fired by hand, not on automatic.");
    if(thrownMine(weapon.system)&&!weapon.system.automatic)throw new Error("A mine thrower is fired by hand at a chosen square, not on automatic.");
    let timer=idleTimer();
    if(payload.timer!==undefined) {
      const data=weapon.system;
      if(data.automatic)throw new Error("Stop automatic fire before setting a timer.");
      if(data.personal||data.location==="cargo"||(data.quantity??1)!==1||data.durability.value<=0||!operationalItems(actor).includes(weapon))
        throw new Error("Choose one working, installed vehicle weapon for the timer.");
      if(data.kind==="grenadeLauncher"||guidedMissile(data))throw new Error("This launcher cannot use timed automatic fire.");
      if(data.kind!=="laser"&&!ammunitionSupply(data).ammunition.value)throw new Error("Load the weapon before setting a timer.");
      timer=programTimer(operationalItems(actor),state,payload.timer,edition(state));
    }
    const groundRange=weapon.system.kind==="projectedSpikes"&&!weapon.system.automatic?finite(payload.groundRange,"Automatic ground distance",{min:0.25,max:weapon.system.maxRange??1000}):undefined;
    const person=crewActor(actor,payload.person,"driver");if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already acted this turn.");
    // The weapon (an Item of the vehicle) and the crew member's action are two documents: each is read back, the weapon first, and it is
    // switched back if the action cannot be recorded (#35), as for a turret or wheelguard operation.
    const before={timer:clone(weapon.system.timer??idleTimer()),automatic:weapon.system.automatic===true,sustained:weapon.system.sustained??0,lastTarget:weapon.system.lastTarget??"",range:weapon.system.automaticGroundRange,phase:weapon.system.streamerPhase??0},next=!before.automatic,key=turnKey(state);
    await startCrewOperation({name:`${weapon.name} (automatic fire)`,
      start:()=>weapon.update({"system.timer":timer,"system.automatic":next,...(stream?{"system.streamerPhase":state.phase}:{}),"system.sustained":0,"system.lastTarget":"",...(groundRange===undefined?{}:{"system.automaticGroundRange":groundRange})}),
      started:()=>weapon.system.automatic===next&&(!stream||weapon.system.streamerPhase===state.phase)&&sameValue(weapon.system.timer,timer)&&(groundRange===undefined||weapon.system.automaticGroundRange===groundRange),
      cancel:()=>weapon.update({"system.timer":before.timer,"system.automatic":before.automatic,...(stream?{"system.streamerPhase":before.phase}:{}),"system.sustained":before.sustained,"system.lastTarget":before.lastTarget,...(groundRange===undefined||before.range===undefined?{}:{"system.automaticGroundRange":before.range})}),
      idle:()=>weapon.system.automatic===before.automatic&&(!stream||weapon.system.streamerPhase===before.phase)&&sameValue(weapon.system.timer,before.timer),
      spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
    if(stream) {
      const plan=()=>{
        if(!weapon.system.automatic||!cloudStreamer(weapon.system)||!isCorner(weapon.system.mount)||weapon.system.streamerPhase!==state.phase||
           actor.items.get(weapon.id)!==weapon||foundry.utils.fromUuidSync(source.uuid)!==source)
          throw new Error("The streamer or its counter changed");
        return planAutomaticShot(actor,weapon,state,user,source);
      };
      const reports=await fireScheduled(actor,weapon,plan,plan,state,{scheduledAuto:true});
      return weapon.name+": automatic fire enabled in phase "+state.phase+". "+reports.join(" ");
    }
    if(timer.device)return `${weapon.name}: automatic fire programmed. ${timerText(timer,edition(state))}.`;
    return `${weapon.name}: automatic fire ${next?"enabled":"disabled"}.`;
  }
  if(action==="skipMovement") {requireGM(user);assertSpeedLocksRevealed(state);await actor.update({"system.turnState":replace({...local,...waiveMovement(local,state,vehicleAllowance(actor,state))})});return `${actor.name}: remaining movement waived by GM.`;}
  if(action==="continueSpecial"){assertSpeedLocksRevealed(state);return continueSpecial(actor,payload,state,user);}
  if(action==="move") {
    const {token,geometry,local:moveLocal,halfMovePhase,phaseAllowance,sourceGeometry,participantReadSet,ownInputReadSet,sceneInputReadSet,special,skid,difficulty,ground,bank,spent,tokenPatch,path,airborne,travel,pushing=[],sliding}=await prepareVehicleMove(actor,payload,user,state);
    // A vehicle turning into its skid is still travelling along it, not the way it faces.
    const travelling=skid?skid.travelHeading:isHoverBody(sailingBody(actor?.system))&&Number.isFinite(moveLocal.hover?.vectorHeading)?travelHeadingOf({rotation:moveLocal.hover.vectorHeading},actor.system.speed):travelHeadingOf(geometry.pose,actor.system.speed);
    // A banked-turn Region under the counter's centre as the maneuver began (#12).
    const names=bank?.regions.map(region=>region.name).join(", ");
    const bankNote=!bank?"":bank.conflict?`banked Regions ${names} under the vehicle are marked differently, so the bank set by hand (${BANKS[roadConditions(actor.system.conditions).bank]}) was used; the GM rules on it`:`banked turn ${names}: ${BANKS[bank.bank]}`;
    readmit();
    verifyTokenGeometry(token,sourceGeometry);
    verifyMoveParticipants(actor,participantReadSet);
    verifyOwnMovement(actor,ownInputReadSet);
    verifyMovementScene(token,geometry,sceneInputReadSet);
    verifyNativeTokenMovement(token,tokenPatch);
    // A flight is flown by the counter it took off with.
    requireFlightCounter(actor,token);
    const heliAirborne=isAirCapable(actor.system.design)&&Boolean(moveLocal.heli?.airborne);
    const seaDifficulty=difficulty>0&&!heliAirborne?seaStateManeuverModifier(actor,state):0,hoverMod=difficulty>0&&!afloat(actor.system)?hoverManeuverModifier(actor):0,heliMod=difficulty>0?heliManeuverModifier(actor):0,effectiveDifficulty=Math.max(0,difficulty+seaDifficulty+hoverMod+heliMod);
    const nextTurnState={...moveLocal,...spent,...(phaseAllowance!==undefined?{halfMovePhase,phaseAllowance}:{}),heading:skid?skid.travelHeading:geometry.pose.rotation,...(skid?{special:null,specialAimBlocked:false,lastDirection:1}:{}),maneuver:Math.max(moveLocal.maneuver??0,effectiveDifficulty),trace:[...(moveLocal.trace??[]),...path],...(airborne?{airborne}:{}),...(isWaterBody(sailingBody(actor.system))&&!heliAirborne?{boat:recordBoatMove(moveLocal.boat,{kind:payload.kind,distance:payload.kind==="pivot"?0:Number(payload.distance??1),reverse:actor.system.speed<0,angle:Number(payload.angle??0),drift:Number(payload.drift??0)})}:{}),...(substituteOf(actor.system)&&payload.kind!=="straight"?{controlsUsed:controlsUsedMark(actor.system,state)}:{})};
    if(airborne) {
      // Flight progress and the counter must agree: each write is confirmed,
      // and a counter that does not move restores the previous progress.
      const priorTurnState=clone(actor.system.turnState);
      // Expected values, copied before the write.
      const expectedProgress=JSON.parse(JSON.stringify({spent:nextTurnState.spent??null,phase:nextTurnState.phase??null}));
      try{await moveInFlight(actor,airborne,{saveProgress:()=>actor.update({"system.turnState":replace(clone(nextTurnState))}),restoreProgress:()=>actor.update({"system.turnState":replace(clone(priorTurnState))}),moveToken:()=>token.update(tokenPatch,{animate:false}),readToken:()=>poseSnapshot(token),original:poseSnapshot(token),intended:{...poseSnapshot(token),...tokenPatch},progressSaved:saved=>sameFacts({spent:saved?.spent??null,phase:saved?.phase??null},expectedProgress)});}
      catch(error) {
        if(!error.adjusted)throw error;
        // The counter moved, though not where planned, and the move's
        // allowance is spent: movement has begun this phase, and road effects
        // are resolved along the straight line to where the counter was saved.
        // Movement is recorded as begun first.
        state.movementStarted=true;await saveEncounter(state);clearPreview();
        // No ground contact in flight; resolved at the landing.
        throw error;
      }
    } else {
      // Each write is confirmed by reading it back (#98): a counter that does
      // not move puts the turn state back, and nothing below runs.
      const priorTurnState=clone(actor.system.turnState),original=poseSnapshot(token);
      try{await moveOnGround({name:actor.name,readTurn:()=>actor.system.turnState,turnState:nextTurnState,saveTurn:()=>actor.update({"system.turnState":replace(clone(nextTurnState))}),restoreTurn:()=>actor.update({"system.turnState":replace(clone(priorTurnState))}),moveToken:()=>token.update(tokenPatch,{animate:false}),readToken:()=>poseSnapshot(token),original,intended:{...original,...tokenPatch}});}
      catch(error) {
        clearPreview();
        // The counter moved, though not where planned: movement has begun this phase.
        if(error.adjusted){state.movementStarted=true;try{await saveEncounter(state);}catch{throw amendError(error,text=>`${text} The encounter's record that movement has begun was not saved either.`);}}
        throw error;
      }
    }
    // Each approved slide ends at an integer pixel. Compare the next
    // approach with that position so subpixel offsets do not accumulate.
    if(sliding){
      const row=state.collisionContacts.find(record=>record.tokens.includes(token.uuid)&&record.tokens.includes(sliding));
      row.impact.shapes[row.tokens.indexOf(token.uuid)]=tokenPose(token);
    }
    for(const {other,source,patch,preview} of pushing) {
      try {
        verifyTokenGeometry(other,source);
        verifyNativeTokenMovement(other,patch);
        await other.update(patch,{animate:false});
        const saved=tokenPose(other);
        if(!nearPose(1e-7)(saved.pose,preview))throw new Error("The pushed counter did not reach the intended position.");
        const row=state.collisionContacts.find(record=>record.tokens.includes(token.uuid)&&record.tokens.includes(other.uuid));
        row.impact.shapes=row.tokens.map(id=>id===token.uuid?tokenPose(token):saved);
      } catch(error) {
        state.movementStarted=true;await saveEncounter(state);
        throw amendError(error,text=>actor.name+" moved and spent its movement. Check the pushed counter and road effects before continuing. Do not repeat the move. "+text,"The GM has the reason.");
      }
    }
    // Evening-out eligibility needs the maneuver to have actually moved the
    // counter: an update a hook cancels leaves it where it was. The landing
    // pose and scene level are read together, before any later await.
    const landed=payload.kind!=="straight"?(()=>{const end=path.at(-1),saved=tokenPose(token);return Math.hypot(saved.pose.x-end.x,saved.pose.y-end.y)<=savedPositionTolerance(saved.scale)&&Math.abs(((saved.pose.rotation-end.rotation)%360+540)%360-180)<=1e-6?{snapshot:poseSnapshot(token),stamp:tokenStamp(token)}:null;})():null;
    // The crash state before anything along the move is resolved: a loss of control on the way to an obstacle, or in
    // the maneuver itself, leaves that obstacle to the GM.
    const crashAtMove=JSON.stringify(actor.system.turnState?.crash??null);
    // A flight move touches no ground; powered flight still checks height-aware obstacles and pedestrians at its altitude.
    const zoneOutcome={},road=airborne?(travel?.air?await fallContacts(actor,token,travel,state,{what:isCatalogFall(airborne)?"dropping":"jumping",user,placed:zoneOutcome}):crossingNotes(actor,token,path,state,"jump")):heliAirborne?(travel?.air?await fallContacts(actor,token,travel,state,{what:"flying",user,placed:zoneOutcome}):[]):await travelContacts(actor,token,travel??{ground:path},state,zoneOutcome,{user,...(special?.kind==="bootlegger"?{speedAt:()=>BOOTLEGGER_IMPACT_SPEED}:skid?{headingAt:()=>skid.travelHeading}:{})});
    // Coupled trailer counter follows the towing vehicle by the actual distance moved (Compendium 1990 pp. 16-17).
    const movedStart=path[0],movedEnd=zoneOutcome.end??path.at(-1);
    const movedDistance=payload.kind==="pivot"&&isTractorBody(actor.system.design.body)&&!zoneOutcome.halted?Number(payload.distance??0):movedStart&&movedEnd?Math.hypot(movedEnd.x-movedStart.x,movedEnd.y-movedStart.y):(payload.distance??1);
    const trailerNotes=!airborne?await followCoupledTrailer(actor,token,{...payload,distance:movedDistance},state,trailerFollowDeps(state)):[];
    if(trailerNotes.length)road.push(...trailerNotes);
    // The move itself is saved by now; the encounter save confirms its own write.
    state.movementStarted=true;
    try{await saveEncounter(state);}
    catch(error){clearPreview();throw amendError(error,text=>`${actor.name}: the move is saved (movement spent and counter moved), but the encounter's record of it was not: ${text.replace(/\.$/,"")}. Do not repeat the move: the GM checks this phase and the road effects along the move first.`,"the encounter save failed (the GM has the reason)");}
    clearPreview();
    const blindNote=ownInputReadSet.expected.driverBlinded&&payload.kind!=="straight"?"blinded driver, maneuver at +D3; ":"";
    let lostAfloat=false;
    const chuteCrash=payload.kind!=="straight"&&openChute(actor.items.contents);
    const control=effectiveDifficulty||chuteCrash?`${blindNote}${heliAirborne?await heliResolveManeuver(actor,effectiveDifficulty,state,{driver:vehicleDriver(actor,state),roll,designFor,faultedPerformance}):await applyControl(actor,effectiveDifficulty,1,state,travelling,{road:false,onLoss:()=>{lostAfloat=isWaterBody(sailingBody(actor.system));},forceCrash:chuteCrash?"chute":false,crashModifier:special?.crashModifier??0,surface:ground?.surface??null,flip:flipsEndOverEnd(skid?{kind:"bend",angle:Math.min(90,Math.abs(skid.angle))}:payload,edition(state))})}`:"";
    // A move that reached a fixed obstacle on the ground: the game resolves the crash (issue #22). The maneuver's own
    // control roll comes first, at the speed and heading of the maneuver. A vehicle that lost control in it, or on
    // the way, still has the crash resolved; it is only not turned along the face.
    let struck=null;
    if(!airborne&&zoneOutcome.obstacle&&!(travel&&!travel.ground)) {
      const crash=struck=await strikeObstacle(actor,token,travel?.ground??path,zoneOutcome,state,user,null,lostAfloat||JSON.stringify(actor.system.turnState?.crash??null)!==crashAtMove);
      obstacleReport(road,actor,zoneOutcome,crash);
      // A wall stopped the original pass over the path before the drop.
      // Only a breakthrough that actually reached the lip resumes flight.
      if(crash.reachedEnd&&travel?.air) {
        await updatePose(token,travel.air.at(-1),geometry.scale);
        road.push(...await travelContacts(actor,token,{...travel,ground:null},state,zoneOutcome,{user,opened:crash.opened}));
        if(zoneOutcome.end===travel.air.at(-1))crash.travelled.push(...travel.air.slice(1));
        else crash.travelled.push(zoneOutcome.end);
        zoneOutcome.departed=true;
        await saveEncounter(state);
      }
    }
    // The maneuver's own control difficulty is kept with it: a later loss of control on reaching water uses it.
    // (A move with a drop planned after its ground leg is a ground move once a crash ended it at an obstacle.)
    // A crash the game resolved at an obstacle ends the move there, and with it a special maneuver's first stage:
    // the maneuver is not begun.
    const specialReports=special?(struck?.resolved?[`${actor.name}: the crash at ${zoneOutcome.obstacle.name} ends the maneuver; it is not carried on`]:await beginSpecial(actor,{...special,controlDifficulty:difficulty},state,travelHeadingOf(geometry.pose,actor.system.speed))):[];
    // The surface is settled after this move's maneuver control check, which
    // used the worst surface along the move (#245); the recorded one changes here.
    // A move a hazard stopped on the ground, before its drop, is a ground move and settles its surface.
    const surfaceReports=airborne||heliAirborne||zoneOutcome.departed||(travel&&!(travel.ground&&(zoneOutcome.halted||struck?.resolved)))?[]:await settleSurfaceRegion(actor,token,{tokenPose,refresh:refreshHandlingEquipment,from:path[0],to:zoneOutcome.end,halted:zoneOutcome.halted});
    // Scene edges (#209), checked along the move's path once it is settled.
    if(!airborne&&!heliAirborne)surfaceReports.push(...await settleEdges(actor,token,{path:struck?.travelled??path,tokenPose,to:zoneOutcome.end,halted:zoneOutcome.halted,state,roll,hazard:difficulty=>applyControl(actor,difficulty,2,state,travelling)}));
    if(["controlledSkid","controlledSwerve"].includes(payload.kind)&&!actor.system.turnState.crash&&!struck?.resolved) {
      const index=payload.skid*4-1;
      const firePenalty=[-1,-3,-6,null][index];
      await actor.update({"system.turnState.firePenalty":firePenalty,"system.turnState.deceleration":{amount:[0,5,5,10][index],at:phaseStamp(state)+1},"system.turnState.crash":replace({kind:"skid",total:0,notBefore:phaseStamp(state)+1,distance:payload.skid,deceleration:0,tireDamage:["0","0","1","2"][index],firePenalty,followup:0,travelHeading:travelHeadingOf(geometry.pose,actor.system.speed),direction:Math.sign(payload.angle)||1,controlled:true})});
    }
    const flight=isCatalogFlight(airborne)?(done=>catalogLandingDue(airborne,{...edition(state),stamp:phaseStamp(state),moved:done})?`the ${isCatalogFall(airborne)?"fall":"jump"} comes down at the end of this phase; the GM resolves the landing`:`${isCatalogFall(airborne)?"falling":"in flight"}, ${feetText(catalogHeightFeet(airborne,phaseStamp(state),done))} above ${airborne.drop<0?"the height it took off at":"the ground it will land on"}${done?` after this phase's ${isCatalogFall(airborne)?"drop":"climb or fall"}`:""}; it comes down at the end of turn ${airborne.expectedLanding.turn}, phase ${airborne.expectedLanding.phase}`)(spent.spent>=spent.allowance-1e-8):airborne?(flightComplete(airborne)?`jump distance complete; the GM resolves the landing`:`in flight, ${airborne.flownInches}/${flightEnd(airborne)} inches flown`):"";
    const reports=[flight,bankNote,control,...road,...specialReports,...surfaceReports].filter(Boolean);
    // Recorded last, so a failed write cannot skip the move's road effects.
    // Without a count of the counter's changes the record could never be used (evening-out
    // fails closed), so it is not written and the result says so.
    if(landed&&landed.stamp===null)reports.push("evening-out is not available after this maneuver (changes to the counter are not being tracked)");
    else if(landed) {
      const record=maneuverRecord(phaseKey(state),token.uuid,landed.snapshot,landed.stamp);
      const result=await confirmedWrite(()=>actor.update(Object.fromEntries(Object.entries(record).map(([key,value])=>[`system.turnState.${key}`,value]))),()=>sameManeuverRecord(actor.system.turnState,record));
      if(!result.saved){console.warn("ballistic-asphalt | evening-out eligibility not saved",result.error);if(result.error)gmNotice(`${actor.name}: the evening-out record was not saved (${rejectionText(result.error)}).`);reports.push(`evening-out is not available after this maneuver (${result.error?"its record was not saved; the GM has the reason":"its record did not read back as written"})`);}
    }
    return `${actor.name}: ${skid?`turned ${Math.abs(skid.angle)} degrees into its skid (D${skid.difficulty}) and ended the sideways stop; `:""}moved ${skid?1:payload.distance} inches; ${spent.spent}/${spent.allowance} this phase.${reports.length?` ${reports.join("; ")}.`:""}`;
  }
  if(action==="crash") return resolveCrash(actor,payload,state,user);
  if(action==="shootCeiling")return shootCeiling(actor,payload,state,user,{owned,requireEncounter,phaseKey,assertMovementComplete,tokenFor,tokenPose,localState,crewActor,controllerId,requireWeaponPower,requireWeaponMount,operationalItems,exposedPedestrians,travelHeadingOf,roll,rollReport,saveEncounter,turnKey,recordCrewAction,wallsAt,arenaWallFireRefusal,wallBlocksSight,sceneClouds,sceneHotClouds,lowestPoint,counterElevation,radarDown,searchlightConditions});
  if(action==="attack") {
    const plan=await prepareAttackVolley(actor,payload,state,user);
    readmit();
    // A link mixed in either reading must read as first prepared: its inputs and every shot's key. An ordinary volley is rebuilt after the refresh.
    if((payload.salvoTargets!==undefined||[plan.snapshot.mode,earlyVolley.snapshot.mode].includes("mixed"))&&(!sameValue(plan.snapshot,earlyVolley.snapshot)||!sameValue(planKey(plan),planKey(earlyVolley))))throw new Error(VOLLEY_CHANGED);
    // Synchronous, one local state: admission holds and the same preparation reaches the same plan.
    let expected=plan.snapshot,stamped=false;
    const check=()=>{
      readmit();
      if(!sameValue(volleySnapshot(actor,payload),expected)||!sameValue(planKey(planVolley(actor,payload,state,user,{stamped})),planKey(plan)))throw new Error(VOLLEY_CHANGED);
    };
    // Every die is rolled before anything is written; each shot must match the plan before its dice.
    // A laser tuned to guide is rolled first: a guided rocket in the volley hits only if that beam is on the target
    // (Compendium 1990 p. 83). The entries keep the link's own order.
    const entries=[];let beam=false;const foamCounts=new Map(),searches=new Map();
    for(const weapon of [...plan.linked].sort((a,b)=>Number(guidingLaser(b.system))-Number(guidingLaser(a.system)))) {
      const planned=plan.shots.get(weapon.id);
      // Split lines must be chosen together. check() rebuilds the whole set synchronously.
      const shot=planned.salvoShots?planned:plan.unaimedIds.has(weapon.id)?await prepareAutomaticShot(actor,weapon,state,user,payload.tokenUuid):aimShot(actor,{...payload,itemId:weapon.id},state,user,{sharedCrew:true,feed:plan.feed,computerOverride:plan.computers.get(weapon.id)},await resolveDocs(actor,payload));
      check();if(!sameValue(shot.key,plan.shots.get(weapon.id).key))throw new Error(VOLLEY_CHANGED);
      const rolled=await rollShot(shot,state,{beam,foamCounts,searches});
      if(guidingLaser(weapon.system)&&!plan.unaimedIds.has(weapon.id)&&!shot.ground&&rolled.attacks?.some(attack=>attack.hit))beam=true;
      entries.push({shot,rolled});
    }
    entries.sort((a,b)=>plan.linked.indexOf(a.shot.weapon)-plan.linked.indexOf(b.shot.weapon));
    // The crew stamp is written first; once saved, a refused or failed commit leaves it used.
    check();
    try{await recordCrewAction(plan.gunner,state);}catch(error){throw amendError(error,text=>`${text.replace(/\.$/,"")}; nothing was fired.`);}
    stamped=true;expected={...expected,gunner:{...expected.gunner,lastFired:turnKey(state)}};
    const moving=plan.deployment?`${plan.deployment.updates.length} linked mechanism${plan.deployment.updates.length===1?"":"s"} started ${payload.raised?"raising":"lowering"}`:"";
    // No await from this check to the vehicle update.
    try{check();return (await commitShots(actor,entries,state,{feed:plan.feed,deployment:plan.deployment,note:moving&&`${actor.name}: ${moving} with this firing action; completes in ${deluxe(state)?"ten":"five"} phases.`})).join(" ");}
    catch(error){if(!error?.committed)throw amendError(error,text=>`${text.replace(/\.$/,"")}. Nothing was fired${moving?" and no mechanism was started":""}; this firing action is used.`);throw error;}
  }
  throw new Error(`Unknown action: ${action}`);
}

// Read-only admission of the complete existing alpha volley. Results prepared
// before handling refresh are discarded; effects use a new post-refresh plan.
// Snapshot before the document await, then plan synchronously: a change during it is refused.
async function prepareAttackVolley(actor,payload,state,user) {
  const snapshot=volleySnapshot(actor,payload);
  return {...planVolley(actor,payload,state,user,{docs:await resolveDocs(actor,payload)}),snapshot};
}
// `stamped`: this action's own crew stamp is allowed for.
function planVolley(actor,payload,state,user,{docs=sceneDocs(actor,payload),stamped=false}={}) {
  const selected=actor.items.get(payload.itemId),explicitLink=selected&&LINK_KINDS.includes(selected.system.kind);
  if(selected?.type!=="weapon"&&!explicitLink)throw new Error("Choose a weapon or configured link.");
  if(explicitLink&&selected.system.durability.value<=0)throw new Error("This weapon link is disabled.");
  // Classic p. 57: a mixed link fires its weapons and starts its mechanisms (p. 58) in one firing action.
  const mixed=explicitLink&&isMixedLink(actor.items.contents,selected.id);
  if(mixed&&typeof payload.raised!=="boolean")throw new Error(MIXED_DIRECTION_MESSAGE);
  // A request to move mechanisms is never fired as a plain volley.
  if(!mixed&&payload.raised!==undefined)throw new Error("This link no longer joins weapons with mechanisms; refresh and try again.");
  const legacyMembers=!explicitLink&&selected.system.link&&!payload.single?actor.items.filter(item=>item.type==="weapon"&&item.system.link===selected.system.link):null;
  const legacyRoot=legacyMembers?{id:"legacy-trigger",type:"component",system:{kind:"weaponLink",durability:{value:1},linkMembers:legacyMembers.map(item=>item.id)}}:null;
  const group=explicitLink||legacyRoot?linkedWeapons(legacyRoot?[...actor.items.contents,legacyRoot]:actor.items.contents,legacyRoot?.id??selected.id,{trike:vehicleFamily(actor.system.design.body)==="trike",operational:true,aimedWeaponId:payload.aimedWeaponId||(legacyRoot?selected.id:undefined),withMechanisms:mixed}):null;
  // Mechanisms planned from the same reading, no await between; their refusal waits for the weapon checks.
  let deployment=null,deploymentRefusal=null;
  if(mixed)try{deployment=prepareLinkedDeployment(actor,{itemId:selected.id,raised:payload.raised},state,crewActor(actor,payload.person,"driver"),{withWeapons:true});}catch(error){deploymentRefusal=error;}
  const linked=group?.weapons??[selected],aimed=group?.aimed??linked.filter(weapon=>!DROPPED_KINDS.includes(weapon.system.kind)),unaimedIds=new Set(group?.unaimed.map(weapon=>weapon.id)??[]);
  if(group&&linked.some(item=>item.system.pintle))throw new Error("Fire the standing mount separately by hand.");
  const feed=explicitLink?sharedVolley(actor.items.contents,selected):null;
  let salvo=null;
  if(payload.salvo!==undefined||payload.salvoTargets!==undefined) {
    const pods=linked.filter(weapon=>weapon.system.variablePod),lasers=aimed.filter(weapon=>guidingLaser(weapon.system));
    if(pods.length!==1||group&&(!guidedRocket(pods[0].system)||lasers.length!==1))throw new Error("Choose a single variable rocket pod or aim its linked guiding laser.");
    const pod=pods[0],declaration=podSalvo(pod.system,payload);
    if(declaration.total>1&&guidedRocket(pod.system)&&!lasers.length)throw new Error("Aim a linked guiding laser for a guided salvo.");
    if(declaration.groups.length>1||declaration.total>1&&lasers.length)salvo={...declaration,pod,laser:lasers[0]};
  }
  // Laser guidance (Compendium 1990 p. 83): when the weapon aimed is a laser tuned to guide, the link's guided rockets
  // go to its target, not along their fixed lines. Only the laser counts as aimed.
  if(aimed.some(weapon=>guidingLaser(weapon.system)))for(const weapon of linked)if(guidedRocket(weapon.system))unaimedIds.delete(weapon.id);
  const gunner=crewActor(actor,payload.person,"driver");
  let frontLinked=false;
  if(group?.trikeFront) {
    const source=ownedToken(actor,docs.source,user),target=docs.target,sourceDims=counterDimensions(actor.system.design.body);
    const points=payload.targetType==="ground"?[{x:finite(payload.groundX,"Ground X"),y:finite(payload.groundY,"Ground Y")}]:target?.documentName==="Token"&&target.parent.id===source.parent.id?counterParts(tokenPose(target)):[];
    frontLinked=points.some(point=>inArc(tokenPose(source).pose,point,"front",sourceDims))&&aimed.every(weapon=>["front","left","right"].includes(weapon.system.mount));
  }
  if(group?.trikeFront&&!frontLinked)throw new Error("This ordinary trike link requires a target in the common front arc.");
  if(linked.length>1&&linked.some(weapon=>mountedOnLowTechMount(actor.items.contents,weapon.id)?.kind==="ringMount"))throw new Error("A ring-mounted weapon cannot be fired together with another vehicular weapon.");
  for(const weapon of linked) {
    const data=weapon.system;
    requireWeaponPower(actor,data);
    requireWeaponMount(actor.items.contents,data,actor.system,state);
    spendShot({ammunition:feed?1:data.kind==="laser"?Math.floor(electronicsPower(actor.system,actor.items.contents)/Math.max(1,shotPower(data))):ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,crewLastFired:stamped?undefined:gunner.system.lastFired,turnKey:turnKey(state),durability:data.durability.value});
  }
  const energy=linked.reduce((sum,weapon)=>sum+weaponPower(weapon.system),0);
  if(powerShort(actor.system,energy,actor.items.contents))throw new Error("Insufficient power for the linked volley.");
  const computers=volleyAimingBonuses({weapons:linked.filter(weapon=>!unaimedIds.has(weapon.id)),aimed,items:operationalItems(actor),crew:actor.system.crew,personId:gunner.id,legacy:gunner.system.computer??0});
  // Each shot's aim, with a supported target record. The loop is synchronous, so the
  // volley's shared reads (settled movement, gunner, clouds) are taken once for all its shots.
  const shots=new Map(),shared={gunner};
  for(const weapon of linked) {
    if(salvo?.pod===weapon)continue;
    shots.set(weapon.id,supportedTarget(unaimedIds.has(weapon.id)?planAutomaticShot(actor,weapon,state,user,docs.source):aimShot(actor,{...payload,itemId:weapon.id},state,user,{sharedCrew:true,feed,computerOverride:computers.get(weapon.id),shared},docs)));
  }
  if(salvo)shots.set(salvo.pod.id,planPodSalvo(actor,payload,state,user,docs,shared,computers,salvo));
  // A mechanism that can't move refuses the whole action.
  if(deploymentRefusal)throw deploymentRefusal;
  return {linked,unaimedIds,gunner,computers,deployment,shots,feed};
}

// Compendium pp. 77, 83. Try complete sets of legal lines, including corners
// on arc boundaries. A turret's freedom to turn does not join adjacent arcs.
function planPodSalvo(actor,payload,state,user,docs,shared,computers,{pod,laser,groups,total}) {
  const source=ownedToken(actor,docs.source,user);
  const targets=groups.map(({targetUuid,count,offset})=>{
    const target=offset?foundry.utils.fromUuidSync(targetUuid):docs.target;
    const aim=offset?{...payload,targetUuid,targetType:"body",side:undefined,salvo:count}:payload;
    if(aim.targetType!=="ground"&&(!target||target.documentName!=="Token"||target.parent!==source.parent||
      source.parent.tokens.get(target.id)!==target||target.uuid!==aim.targetUuid||target.actor?.uuid===actor.uuid||target.hidden&&!user.isGM))
      throw new Error("Choose another visible target on this scene for every salvo group.");
    return {aim,target,offset};
  });
  const arcs=groups.length===1?[null]:salvoArcs(pod.system.mount,actor.system.design.body,pod.system);
  return chooseLine(arcs,salvoArc=>{
    const salvoShots=targets.map(({aim,target,offset})=>{
      const plan=(weapon,arc)=>supportedTarget(aimShot(actor,{...aim,itemId:weapon.id},state,user,
        {sharedCrew:true,computerOverride:computers.get(weapon.id),shared,salvoArc:arc},{source,target}));
      const shot=plan(pod,salvoArc),guide=laser?plan(laser,null):null;
      return {shot,guide,offset};
    });
    const first=salvoShots[0].shot;
    return {...first,shotCount:total,salvoShots,key:salvoShots.map(({shot,guide,offset})=>({shot:shot.key,guide:guide?.key,offset}))};
  });
}

// Every vehicle and crew input an attack's preparation reads, as plain data.
// An item's saved data, without the document metadata every write changes.
function itemRecord(item) {
  const {_stats,...record}=item.toObject();
  return record;
}
// A shot at a vehicle or pedestrian needs a supported target record.
// The target's record and every planned burst bystander's must be supported.
const supportedTarget=shot=>{if(shot.target?.actor&&!shot.ground)assertSupportedRecord(shot.target.actor);if(shot.carry?.type==="aimed")supportedTarget(shot.carry);for(const victim of shot.bystanders??[]){const record=foundry.utils.fromUuidSync(victim.actor);if(record)assertSupportedRecord(record);}return shot;};

const VOLLEY_CHANGED="This link, its weapons, mechanisms or targets changed while the action was prepared; refresh and try again.";

// What a plan commits to, as plain data.
function planKey(plan) {
  return {linked:plan.linked.map(weapon=>weapon.id),unaimed:[...plan.unaimedIds],gunner:plan.gunner.id,computers:[...plan.computers],deployment:plan.deployment?.updates??null,shots:[...plan.shots].map(([id,shot])=>[id,shot.key])};
}

function volleySnapshot(actor,payload) {
  const selected=actor.items.get(payload.itemId),explicitLink=Boolean(selected)&&LINK_KINDS.includes(selected.system.kind);
  let mode=!selected?"missing":explicitLink?"weapons":selected.system.link&&!payload.single?"legacy":"single";
  if(explicitLink)try{mode=isMixedLink(actor.items.contents,selected.id)?"mixed":"weapons";}catch{mode="invalid";}
  const {handling,handlingClass,equipmentHandling,activeSuspension,...vehicle}=actor.toObject().system;
  let gunner=null;try{gunner=crewActor(actor,payload.person,"driver").toObject().system;}catch{gunner="unavailable";}
  return {mode,items:actor.items.contents.map(itemRecord).sort((a,b)=>a._id<b._id?-1:a._id>b._id?1:0),vehicle,gunner};
}

async function damageTires(actor,baseFormula,{half:baseHalf=false,wheelEffects=null,spikes=false,select=()=>true,wheelDamage=false,control,heading,onLoss,inherit=true,now=false}={}) {
  const tires=[],summaries=[];
  for(const [index,tire]of actor.system.tires.entries()) {
    const effect=wheelEffects?.[index];
    const formula=effect?.tireDamage??baseFormula,half=effect?.tireHalf??baseHalf,double=spikes&&Boolean(wheelSpec(actor.system.design,index).slick);
    const result=formula!=="0"&&select(tire)&&!tire.missing?await roll(formula):null,rolled=Math.max(0,result?.total??0),damage=slickDamage(double,half?Math.floor(rolled/2):rolled),value=Math.max(0,tire.value-damage);
    tires.push({...tire.toObject?.()??tire,value,...(wheelDamage&&tire.value>0&&!value?{wheelLost:true,missing:true}:{})});
    if(result)summaries.push(`${actor.name}, tire ${index+1}: ${rollReport(formula,result)}${half?", halved down":""}${double?", doubled for a racing slick":""}; ${tire.value-value} damage`);
  }
  summaries.push(...await updateTires(actor,tires,encounter(),heading,{control,onLoss,inherit,now}));
  return summaries;
}

// options.events replays a saved tire step without writing; options.hit {progress, items, value} makes the write that step (shroud change in the same update), then the crash and each hazard run once; options.control resolves tire-loss hazards at a contact pose; options.onLoss is told of a control loss.
async function updateTires(actor,changed,state,heading,options) {
  // A tire burned or shot away is no longer on fire.
  const tires=changed&&settledTires(changed);
  const {control,onLoss,hit}=options??{},progress=hit?.progress??null;
  // Compendium 1990 p. 17: tire loss on a coupled car trailer routes hazards and Table 3 crashes to the towing vehicle.
  const towedBy=towingActorOf(actor);
  if(towedBy) {
    let trailerEvents=options?.events??null;
    if(!trailerEvents) {
      const oldTires=actor.system.tires??[];
      const sideOf=t=>String(t?.corner??"").includes("left")?"left":"right";
      const intact=(list,side)=>list.filter(t=>sideOf(t)===side&&t.value>0&&!t.missing&&!t.wheelLost).length;
      const oldLeft=intact(oldTires,"left"),oldRight=intact(oldTires,"right");
      const leftRemaining=intact(tires,"left"),rightRemaining=intact(tires,"right");
      const newlyBareSide=(oldLeft>0&&leftRemaining===0)||(oldRight>0&&rightRemaining===0);
      // Group per axle pair (each 2 adjacent wheels on the same side form a dual pair on 8-wheel trailers; on 4-wheel, each side has 1 pair of 2).
      const lostIndices=tires.map((t,i)=>oldTires[i]?.value>0&&t.value<=0?i:-1).filter(i=>i>=0);
      const lostFirstOfPair=lostIndices.some(i=>{
        const side=sideOf(tires[i]);
        const sameSide=tires.map((t,idx)=>({t,idx})).filter(({t})=>sideOf(t)===side).map(({idx})=>idx);
        const pos=sameSide.indexOf(i),pairStart=Math.floor(pos/2)*2,pairIdxs=sameSide.slice(pairStart,pairStart+2);
        return pairIdxs.length>1&&pairIdxs.every(idx=>oldTires[idx]?.value>0&&!oldTires[idx]?.missing&&!oldTires[idx]?.wheelLost);
      });
      const loss=newlyBareSide
        ?trailerTireLoss({...edition(state),leftRemaining,rightRemaining,lostFirstOfPair})
        :trailerTireLoss({...edition(state),leftRemaining:Math.max(1,leftRemaining),rightRemaining:Math.max(1,rightRemaining),lostFirstOfPair});
      trailerEvents={classChange:loss.crashTable===3?-3:0,handlingLost:false,forcedCrash:loss.crashTable===3,hazards:loss.hazard>0?[{corner:"trailer",difficulty:loss.hazard}]:[]};
      await stepUpdate(actor,progress,"tire",{"system.tires":tires,...hit?.effects,...(hit?.items?.length?{items:hit.items}:{})},`${actor.name}: the trailer tire damage`,{...hit?.value,events:trailerEvents},hit?.found);
    }
    const summaries=[];
    if(state.active&&state.participants.includes(towedBy.uuid)) {
      if(trailerEvents.forcedCrash) {
        if(stepDone(towedBy,progress,"tireCrash")!==undefined){summaries.push(`${towedBy.name}: the trailer tire-loss crash from this hit already applied`);return summaries;}
        onLoss?.();
        const facts=controlFacts(state,undefined),base=progress?stepBase(towedBy,facts):null,seen=base?.seen??facts(towedBy),dice=stepDice(progress,"tireCrash",roll);
        const {update,crashRoll,crash,saved,summary}=await directCrash(seen,state,dice,{difficulty:6,skill:seen.skill,inherit:options?.inherit!==false,now:options?.now===true});
        await dice.save();
        await stepUpdate(towedBy,progress,"tireCrash",{"system.handlingClass":Math.min(towedBy.system.handlingClass,-3),"system.handling":Math.min(towedBy.system.handling,-3),...update},`${towedBy.name}: the trailer tire-loss crash`,undefined,base);
        summaries.push(summary ? `${towedBy.name}: trailer tire loss; ${summary}` : `${towedBy.name}: trailer lost all tires on one side (HC -3), Crash Table 3 ${rollReport(crashFormula(state),crashRoll)}, modified ${crash.total}; next movement ${crash.kind==="hitchBreak"?"hitch break":saved?crash.kind:`${towedBy.system.turnState.crash?.kind??crash.kind} retained over ${crash.kind}`}`);
        summaries.push(...await applyTable3Detach(towedBy,crash,state,{reason:"Crash Table 3 trailer tire loss",heading:seen.heading,now:options?.now===true}));
      } else for(const hazard of trailerEvents.hazards) {
        summaries.push(`${towedBy.name} (trailer tire loss): ${await controlOnce(towedBy,progress,`tireHazard-${hazard.corner}`,"this trailer tire-loss hazard",()=>applyControl(towedBy,hazard.difficulty,2,state,heading,{crashTable:3,at:options?.at??null,onLoss,inherit:options?.inherit!==false,now:options?.now===true,progress,step:`tireHazard-${hazard.corner}`}))}`);
      }
    }
    return summaries;
  }
  const result=options?.events??tireLossEvents(actor.system.tires,tires,tireOptions(actor));
  const summaries=[];
  // A shroud change's handling refresh applies first, in the same update, so a wheel loss's -6 stands.
  const shroud=hit?.items?.length?handlingEquipmentFields(actor,withChanges(operationalItems(actor),hit.items)):null,handlingClass=shroud?.["system.handlingClass"]??actor.system.handlingClass;
  if(!options?.events)await stepUpdate(actor,progress,"tire",{...shroud,...hit?.effects,"system.tires":tires,"system.handlingClass":handlingClass+result.classChange,...(result.handlingLost?{"system.handling":-6}:{}),...(hit?.items?.length?{items:hit.items}:{})},`${actor.name}: the tire damage`,{...hit?.value,events:result},hit?.found);
  // A replay refreshes too: a write from before the refresh joined it may have destroyed the shroud.
  if(options?.events)await refreshHandlingEquipment(actor);
  if(result.stripped)summaries.push(`${actor.name}: a plastic-core tire is down to its core; handling class 1 lower until it is replaced`);
  if(result.classChange||result.handlingLost)summaries.push(`${actor.name}: HC ${actor.system.handlingClass}; handling ${actor.system.handling}`);
  if(state.active&&state.participants.includes(actor.uuid)&&result.forcedCrash) {
    if(stepDone(actor,progress,"tireCrash")!==undefined){summaries.push(`${actor.name}: the wheel-loss crash from this hit already applied`);return summaries;}
    onLoss?.();
    const facts=controlFacts(state,heading),base=progress?stepBase(actor,facts):null,seen=base?.seen??facts(actor),dice=stepDice(progress,"tireCrash",roll),{update,crashRoll,crash,summary}=await wheelLossCrash(seen,state,dice,options?.inherit!==false,options?.now===true);
    await dice.save();
    await stepUpdate(actor,progress,"tireCrash",update,`${actor.name}: the wheel-loss crash`,undefined,base);
    summaries.push(summary ? `${actor.name}: wheel loss; ${summary}` : `${actor.name}: wheel-loss crash ${rollReport(crashFormula(state),crashRoll)}, modified ${crash.total}; next movement ${crash.kind==="hitchBreak"?"hitch break":actor.system.turnState.crash?.kind??crash.kind}`);
    summaries.push(...await applyTable3Detach(actor,crash,state,{reason:"Crash Table 3 wheel loss",heading:seen.heading,now:options?.now===true}));
    return summaries;
  }
  if(state.active&&state.participants.includes(actor.uuid))for(const hazard of result.hazards)summaries.push(`${actor.name}, ${hazard.corner}: ${control?await control(hazard.difficulty):await controlOnce(actor,progress,`tireHazard-${hazard.corner}`,"this tire-loss hazard",()=>applyControl(actor,hazard.difficulty,2,state,heading,{at:options?.at??null,onLoss,inherit:options?.inherit!==false,now:options?.now===true,progress,step:`tireHazard-${hazard.corner}`}))}`);
  return summaries;
}

// A wheel loss's crash (Crash Table 1 at D6, or Table 3 while towing) from facts and dice, without writing.
async function wheelLossCrash(seen,state,dice,inherit=true,now=false) {
  return directCrash(seen,state,dice,{difficulty:6,skill:seen.skill,inherit,now});
}
// Straight to Crash Table 5 afloat, otherwise Table 1 (or Table 3 while towing) without a control die, from facts and dice, without writing.
async function directCrash(seen,state,dice,{difficulty,skill,modifier=0,inherit=true,now=false}) {
  if(seen.naval)return boatCrashOutcome(seen.naval,dice,{speed:seen.speed,difficulty,skill,modifier});
  const crashRoll=await dice(crashFormula(state)),crash=crashResult({cycle:seen.cycle,...edition(state),table:seen.towing?3:1,dice:crashRoll.total,speed:seen.speed,difficulty,skill,modifier:modifier+terrainCrashModifier(seen.conditions,edition(state))});
  if(crash.kind==="hitchBreak")return {update:{...(crash.blocksAutoFire?{"system.turnState.blocksAutoFire":true}:{}),"system.turnState.firePenalty":crash.firePenalty},crashRoll,crash,saved:null};
  if(seen.crash&&crash.total<seen.crash.total)return {update:{},crashRoll,crash,saved:null};
  const saved={...crash,notBefore:phaseStamp(state)+(now?0:1),...replacementHeading(seen.crash,state,()=>seen.heading,inherit),...(!isPlainSkid(crash)?{direction:(await dice("1d6")).total<=3?-1:1}:{}),remaining:crash.kind==="vault"?(await dice("1d6")).total:0};
  return {update:{...(crash.blocksAutoFire?{"system.turnState.blocksAutoFire":true}:{}),"system.turnState.special":null,"system.turnState.firePenalty":crash.firePenalty,"system.turnState.crash":replace(saved)},crashRoll,crash,saved};
}

// Classic p. 30: a moving cycle without a sidecar whose driver is killed or knocked unconscious goes to Crash Table 1 at +4.
// Checked once a phase end's hits are settled, so every cause of injury counts. turnState.driverLost names the driver
// it was rolled for, in the same write as the crash, so neither a retry nor a later phase rolls it again.
export async function lostCycleDrivers(state,summaries) {
  for(const uuid of state.participants) {
    const actor=await fromUuid(uuid);
    if(actor?.type!=="vehicle"||actor.system.destroyed||vehicleFamily(actor.system.design.body)!=="cycle")continue;
    // A second driver who has the controls is the one who counts, while aboard.
    const held=substituteOf(actor.system),backup=held?.seat==="backup"?game.actors.get(held.person):null;
    const driver=backup&&occupants(actor,state).includes(backup)?backup:game.actors.get(actor.system.crew.find(member=>member.role==="driver")?.actorId),mark=actor.system.turnState.driverLost??null;
    if(driver?.type!=="driver")continue;
    if(conscious(driver.system)){if(mark)await actor.update({"system.turnState.driverLost":null});continue;}
    // In flight, the check waits for the landing. A rider pushing the cycle (p. 14) isn't riding it: losing them only stops it.
    if(mark===driver.id||cycleDown(actor.system.turnState)||sidecarAttached(actor)||!actor.system.speed||actor.system.speed===-CYCLE_PUSH_SPEED||actor.system.turnState.airborne!=null||!occupants(actor,state).includes(driver))continue;
    const facts=controlFacts(state)(actor),{update,crashRoll,crash,saved}=await directCrash(facts,state,roll,{difficulty:LOST_DRIVER_DIFFICULTY,skill:0,modifier:LOST_DRIVER_CRASH_MODIFIER});
    await actor.update({...update,"system.turnState.driverLost":driver.id});
    summaries.push(`${actor.name}: its driver is out, so it goes to Crash Table ${facts.towing?3:1} at +${LOST_DRIVER_CRASH_MODIFIER}, ${rollReport(crashFormula(state),crashRoll)}, modified ${crash.total}; next movement ${crash.kind==="hitchBreak"?"hitch break":saved?crash.kind:`${actor.system.turnState.crash?.kind??crash.kind} retained over ${crash.kind}`}. Any passenger may jump first.`);
    summaries.push(...await applyTable3Detach(actor,crash,state,{reason:"Crash Table 3 lost driver",heading:facts.heading}));
  }
}

// Classic p. 18: a spinout or roll is over once the vehicle has stopped. A roll leaves it on one of its sides.
async function settleStoppedCrash(actor,state) {
  const turn=actor.system.turnState,crash=turn.crash;
  if(actor.system.speed!==0||!["spin","roll","vault"].includes(crash?.kind)||turn.airborne!=null)return [];
  const rolled=crash.kind==="roll"?rollEnding({family:vehicleFamily(actor.system.design.body),quarters:turn.rollSide??0,direction:crash.direction,tires:actor.system.tires}):null;
  await actor.update({"system.turnState.crash":null,"system.turnState.rollSide":0,"system.turnState.stopStamp":turn.stopStamp??phaseStamp(state)-1,...(rolled?{"system.turnState.rolledTo":replace(rolled)}:{})});
  return [`${actor.name} stops ${crash.kind==="vault"?"and its vault is over":crash.kind==="spin"?"spinning":rolled?rolled.side==="wheels"?`rolling, on its wheels${rolled.drivable?" and drivable":" but not drivable"}`:`rolling, on its ${rolled.side}`:"before it rolls"}`];
}
// The one write that puts a cycle down: the fall under its own id, the engine stopped.
function saveCycleFall(actor,state) {
  const id=foundry.utils.randomID();
  return confirmedWrite(()=>actor.update({"system.turnState.fallenCycle":replace(fallenRecord(state,id)),"system.turnState.riderJumped":null,"system.turnState.crash":null,"system.ignition.running":false,"system.ignition.operation":replace({})}),()=>actor.system.turnState?.fallenCycle?.id===id);
}
// Sacha's ruling (2026-12-25): the GM can mark any cycle as fallen. It saves what a fall saves, so the refusals, the
// pick-up and the GM's clear control treat it the same.
async function markCycleFallen(actor,state) {
  const refusal=markFallenRefusal({family:vehicleFamily(actor.system.design.body),vehicle:actor.system,offGround:offGround(actor.system.turnState)});
  if(refusal)throw new Error(refusal);
  const result=await saveCycleFall(actor,state);
  // GM-only, so the reason goes straight back.
  if(!result.saved)throw new Error(`The fall was not saved${result.error?` (${failureText(result.error)})`:": the cycle's record did not read back as fallen"}; try again.`);
  return `${actor.name}: marked as fallen by the GM; its engine is stopped, and it can be picked up and restarted.`;
}
// Classic p. 45: a cycle that stops with nobody able to hold it up falls over, and its engine stalls. One write, so a
// repeated phase end finds it already down.
async function settleCycleBalance(actor,state) {
  const turnState=actor.system.turnState,riders=occupants(actor,state).map(person=>conscious(person.system));
  const outcome=cycleBalance({family:vehicleFamily(actor.system.design.body),sidecar:sidecarAttached(actor),destroyed:actor.system.destroyed,offGround:offGround(turnState),speed:actor.system.speed,turnState,riders});
  if(!outcome)return [];
  if(outcome==="settled"){await actor.update({"system.turnState.fallenCycle":null,...(actor.system.speed===0?{"system.turnState.riderJumped":null}:{})});return [];}
  const result=await saveCycleFall(actor,state);
  return [result.saved?`${actor.name} has nobody able to hold it up and falls over; it can be picked up and restarted`:`${actor.name} has nobody able to hold it up, but its fall was not saved; it is checked again at the next phase end`];
}
// Facing backward after a recovered spin, faster than it can reverse: at least 5 mph slower each turn until under that.
const reverseCoasts=actor=>actor.system.turnState.spinReverse===true&&actor.system.speed<0&&Math.abs(actor.system.speed)>reverseLimit(vehicleFamily(actor.system.design.body),actor.system.topSpeed,{...edition(),body:actor.system.design.body})&&Math.abs(actor.system.turnState.turnStartSpeed??actor.system.speed)-Math.abs(actor.system.speed)<5;
// Classic p. 18: the driver tries to end a spinout, once in each phase the vehicle moves and before that movement.
async function recoverSpin(actor,payload,state,user) {
  const token=await tokenFor(actor,payload.tokenUuid,user);
  const ready=()=>{
    const local=localState(actor,state);
    if(local.crash?.kind!=="spin"||!local.crash.started)throw new Error("Only a spinout under way can be recovered.");
    if(local.airborne!=null)throw new Error("A vehicle in flight cannot recover from a spinout.");
    if(local.falling!=null)throw new Error("A falling vehicle cannot recover from a spinout.");
    // The same check as any other driving: conscious, not stunned, aboard and not busy.
    if(actor.system.autopilot?.engaged)throw new Error("Disengage the autopilot before a driver tries to recover from a spin.");
    const driver=crewActor(actor,controllerId(actor.system)||null,"driver",{driving:true});
    const steering=substituteManeuverRefusal(actor.system,driver.system,state);if(steering)throw new Error(steering);
    if(local.spinTry===phaseKey(state))throw new Error("The driver already tried to recover from the spinout this phase.");
    if(vehicleAllowance(actor,state)-local.spent<=0||local.spent>0)throw new Error("Try to recover in a phase with movement, before the vehicle moves.");
    return local;
  };
  const before=JSON.stringify([ready().crash,actor.system.speed,tokenPose(token).pose]),speed=Math.abs(actor.system.speed);
  const target=spinRecovery({...edition(state),speed,roll:6}).target,die=target>0&&target<7?(await roll("1d6")).total:null,check=spinRecovery({...edition(state),speed,roll:die??6});
  const said=`${actor.name}: spinout recovery at handling -6, ${target===0?"no roll needed":target===7?"impossible at this speed":`1d6 ${die}, target ${target}`}`;
  // The T-stop's own control dice come before the one write below.
  const {rotation}=tokenPose(token).pose,travel=ready().crash.travelHeading,facing=spinFacing(rotation,travel);
  let outcome=null,special=null,extra=0,spill=null;
  if(check.success&&facing==="sideways") {
    const difficulty=Math.ceil(speed/10),crashModifier=Math.ceil(speed/20);
    special={kind:"tStop",fromSpin:true,direction:spinTurn(rotation,travel),initialSpeed:speed,lost:0,difficulty,crashModifier,controlDifficulty:difficulty,travelHeading:travel,notBefore:phaseStamp(state)};
    // A blinded or substitute driver finds it harder, as with any maneuver.
    extra=blindedManeuverDifficulty({blinded:driverBlind(actor,state),maneuver:true})+substituteDifficulty(actor.system,true);
    outcome=await controlOutcome({...controlFacts(state,travel,token)(actor),crash:null},difficulty+extra,1,state,roll,{road:false,crashModifier});
    // The T-stop is a maneuver: an overloaded open bed is checked at it (Compendium 1990 p. 61).
    spill=await openBedSpill(actor,outcome.difficulty,roll,false);
  }
  if(JSON.stringify([ready().crash,actor.system.speed,tokenPose(token).pose])!==before)throw new Error("The vehicle changed while recovering from the spinout; try again.");
  const local=localState(actor,state),used=substituteOf(actor.system)?{controlsUsed:controlsUsedMark(actor.system,state)}:{};
  const turn={...local,spinTry:phaseKey(state),...used,...(check.success?{crash:null}:{})};
  let result="the spin goes on";
  if(check.success&&facing==="sideways") {
    Object.assign(turn,{special,specialAimBlocked:true,maneuvered:true});
    if(outcome.crash?.kind==="hitchBreak")Object.assign(turn,{crash:null,firePenalty:outcome.crash.firePenalty});
    else if(outcome.crash)Object.assign(turn,{special:null,crash:clone(outcome.crash),firePenalty:outcome.crash.firePenalty});
    result=`the spin stops with the vehicle sideways, so it goes into a T-stop at D${special.difficulty}${extra?`+${extra}`:""}: ${outcome.summary}${spill?.summary??""}`;
  } else if(check.success&&facing==="backward") {
    Object.assign(turn,{spinReverse:true,lastDirection:-1});result="the spin stops with the vehicle facing backward: it now moves in reverse";
  } else if(check.success){Object.assign(turn,{lastDirection:1});result="the spin stops and the vehicle drives on";}
  await actor.update({"system.turnState":replace(turn),...(check.success?{"system.speed":facing==="backward"?-speed:speed}:{}),...(outcome?{"system.handling":outcome.update["system.handling"]}:{}),...(spill?.changes.length?{items:spill.changes}:{})});
  if(check.success&&facing==="backward") {
    const coupled=coupledTrailerActor(actor);
    if(coupled&&coupled.system.speed!==actor.system.speed)await coupled.update({"system.speed":actor.system.speed});
  }
  if(outcome?.crash?.trailerLoose) {
    const detachNotes=await applyTable3Detach(actor,outcome.crash,state,{reason:"Crash Table 3 spin recovery",heading:travel});
    if(detachNotes.length)result+=`; ${detachNotes.join("; ")}`;
  }
  return `${said}: ${result}.`;
}
// Whether the assigned driver is out of it (killed, unconscious, stunned) or gone, not just busy.
const driverOut=(actor,state)=>unableToDrive(actor,actor.system.crew.find(member=>member.role==="driver")?.actorId,state);
function unableToDrive(actor,id,state) {
  const driver=game.actors.get(id);
  return !driver||driver.system.health.value<2||!controlsAvailable(driver.system,edition(state))||outsideCrew(driver,state)||Boolean(driver.system.seatedVehicle&&driver.system.seatedVehicle!==actor.uuid);
}
// Map access and roads are established at the table. Program before play. The owner can
// hand back control during play, including after losing positioning or a required part.
async function programAutopilot(actor,payload,state) {
  if(actor.type!=="vehicle"||!actor.system.initialized||actor.system.destroyed)throw new Error("Choose a built, intact vehicle.");
  const items=operationalItems(actor);
  if(state.active) {
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("The phase has changed.");
  }
  let fields,report;
  if(payload.engaged===false) {
    if(!actor.system.autopilot?.engaged)throw new Error("The autopilot is already off.");
    const person=state.active?game.actors.get(seatedControllerId(actor.system)):null;
    fields={"system.autopilot.engaged":false,...controlsUpdate(actor,person)};
    report="Autopilot disengaged.";
  } else {
    if(state.active)throw new Error("Program the autopilot between encounters.");
    const refusal=autopilotRefusal(actor.system,items,{jamming:false});
    if(refusal)throw new Error(refusal);
    requireAllowedSource("Autopilot",PILOT_SOURCE,worldPublications());
    const program=routeProgram(payload,actor.system.topSpeed);
    fields={"system.autopilot":program,...controlsUpdate(actor,null,pilotPenalty(items))};
    report="Autopilot engaged. Follow the plotted route using the movement controls.";
  }
  const saved=await confirmedWrite(()=>actor.update(fields),()=>Object.entries(fields).every(([key,value])=>{
    const actual=key.split(".").reduce((record,field)=>record?.[field],actor);
    return typeof value==="object"?Object.entries(value).every(([field,v])=>actual?.[field]===v):actual===value;
  }));
  if(!saved.saved)throw new Error("Autopilot change was not confirmed. Check the route and handling before proceeding.");
  return actor.name+": "+report;
}
// The handling change when someone else takes the controls: only the unskilled driver penalty moves; status keeps its distance from the class.
function controlsUpdate(actor,person,penalty=person?driverAbility(actor,person).penalty:0) {
  const change=(actor.system.turnState.driverPenalty??0)-penalty;
  return {"system.turnState.driverPenalty":penalty,...(change?{"system.handlingClass":actor.system.handlingClass+change,"system.handling":edgeHandlingCap(actor,Math.max(-6,actor.system.handling+change))}:{})};
}
// Classic p. 30: a sidecar passenger, or a gunner or passenger in the front seat, takes over from a driver who is out.
async function takeControl(actor,payload,state,user) {
  if(actor.type!=="vehicle")throw new Error("Choose a vehicle to take control of.");
  if(actor.system.autopilot?.engaged)throw new Error("Disengage the autopilot first.");
  if(!driverOut(actor,state))throw new Error("The driver can still drive.");
  const second=substituteOf(actor.system)?.seat==="backup"?substituteOf(actor.system).person:"";
  if(second&&!unableToDrive(actor,second,state))throw new Error(`${game.actors.get(second).name} is driving from the second position.`);
  if(actor.system.speed===0)throw new Error("The vehicle has stopped: a new driver must take the driver's seat before it can move again.");
  const person=crewActor(actor,payload.person||"none","driver",{driving:true}),held=substituteOf(actor.system);
  if(held?.person===person.id)throw new Error(`${person.name} already has the controls.`);
  // The GM may correct who sits in front.
  const {seat,refusal}=substituteSeat({vehicle:held&&user.isGM?{crew:actor.system.crew}:actor.system,family:vehicleFamily(actor.system.design.body),id:person.id,sidecarRider:sidecarRiderId(actor)});
  if(refusal)throw new Error(refusal);
  await actor.update({...controlsUpdate(actor,person),"system.turnState.substitute":replace({person:person.id,seat})});
  return `${person.name} takes control of ${actor.name}: ${seat==="sidecar"?"steering only, with no brakes or accelerator; weapons only in a turn without steering":"every maneuver at +D2; vehicle controls or weapons, not both in one turn"}.`;
}
// The controls pass between the driver's seat and a second driver position (Compendium 1990 p. 89), whichever of the two
// asks for them: that person's firing action.
async function switchDriver(actor,payload,state) {
  if(actor.type!=="vehicle"||actor.system.destroyed)throw new Error("Choose a vehicle with a second driver position.");
  if(actor.system.autopilot?.engaged)throw new Error("Disengage the autopilot first.");
  const {substitute,refusal}=driverSwitch(actor.items.contents,actor.system,payload.person);
  if(refusal)throw new Error(refusal);
  const person=crewActor(actor,payload.person,"driver",{driving:true}),turn=turnKey(state);
  if(unableToDrive(actor,person.id,state))throw new Error("This crew member cannot drive.");
  if(person.system.lastFired===turn)throw new Error("This crew member has already acted this turn.");
  const read=path=>path.split(".").reduce((value,field)=>value?.[field],actor);
  const after={...controlsUpdate(actor,person),"system.turnState.substitute":substitute};
  const before=Object.fromEntries(Object.keys(after).map(path=>{const value=read(path)??(path.endsWith("driverPenalty")?0:null);return [path,value&&typeof value==="object"?{...value}:value];}));
  const write=fields=>()=>actor.update({...fields,"system.turnState.substitute":fields["system.turnState.substitute"]?replace({...fields["system.turnState.substitute"]}):null});
  const holds=fields=>()=>Object.entries(fields).every(([path,value])=>path.endsWith("substitute")?(read(path)?.person??"")===(value?.person??"")&&(read(path)?.seat??"")===(value?.seat??""):(read(path)??0)===value);
  await startCrewOperation({name:"Driver switch",start:write(after),started:holds(after),cancel:write(before),idle:holds(before),
    spend:()=>person.update({"system.lastFired":turn}),spent:()=>person.system.lastFired===turn});
  return `${person.name} has the controls of ${actor.name}${substitute?", from the second driver position":""}. The switch was their firing action.`;
}
// The two swap places (Classic p. 30): the old driver keeps a reserved place aboard. Their reflex bonus goes with them.
async function seatDriver(actor,person) {
  const old=actor.system.crew.find(member=>member.role==="driver"),mine=actor.system.crew.find(member=>member.actorId===person.id),fromSidecar=!mine&&actor.system.sidecar?.passengerId===person.id;
  const crew=actor.system.crew.map(member=>({...member.toObject?.()??member})).filter(member=>member.actorId!==person.id&&member.actorId!==old?.actorId);
  if(old?.actorId&&mine)crew.push({actorId:old.actorId,role:mine.role});
  crew.push({actorId:person.id,role:"driver"});
  await actor.update({...(actor.system.autopilot?.engaged?{}:controlsUpdate(actor,person)),"system.crew":crew,...(fromSidecar?{"system.sidecar.passengerId":old?.actorId??""}:{}),"system.reflex":0,"system.turnState.substitute":null,"system.turnState.driverLost":null});
}
// A driver who is able again takes the controls back when the phase ends.
async function returnControl(actor,state) {
  // A record whose sidecar came off is cleared too, with its handling penalty, even while the driver is out.
  if(!actor.system.turnState.substitute)return [];
  // A second driver position keeps them until the driver takes them back, or the person there cannot drive.
  const held=substituteOf(actor.system);if(held?.seat==="backup"&&!unableToDrive(actor,held.person,state))return [];
  const out=driverOut(actor,state);if(out&&substituteOf(actor.system))return [];
  const driver=game.actors.get(actor.system.crew.find(member=>member.role==="driver")?.actorId);
  await actor.update({...controlsUpdate(actor,driver),"system.turnState.substitute":null});
  return out?[]:[`${driver.name} has the controls of ${actor.name} again`];
}
// One guard for every weapon command: a substitute who used the controls this turn fires nothing, hand weapons included.
function assertNotSteering(actor,action,payload,state) {
  if(!state.active||!WEAPON_ACTIONS.includes(action))return;
  const person=weaponUser(actor,payload,game.actors);if(!person)return;
  for(const uuid of state.participants) {
    const vehicle=foundry.utils.fromUuidSync(uuid),refusal=vehicle?.type==="vehicle"?substituteWeaponRefusal(vehicle.system,person.id,state):null;
    if(refusal)throw new Error(refusal);
  }
}

async function beginSpecial(actor,operation,state,heading) {
  const reports=[],tiresBefore=actor.system.tires.filter(tire=>tire.value>0).length;
  if(operation.kind==="bootlegger")reports.push(...await damageTires(actor,"1"));
  const tireLost=actor.system.tires.filter(tire=>tire.value>0).length<tiresBefore;
  if(operation.kind==="bootlegger"&&tireLost&&!actor.system.turnState.crash)reports.push(await applyControl(actor,operation.difficulty,1,state,heading,{road:false,forceCrash:true}));
  const step=operation.kind==="tStop"?specialStep(operation,actor.system.speed):null;
  if(step?.wear)reports.push(...await damageTires(actor,String(step.wear)));
  await actor.update({...(step?{"system.speed":step.speed}:{}),"system.turnState.specialAimBlocked":true,"system.turnState.special":actor.system.turnState.crash?null:replace({...operation,lost:step?.lost??0,travelHeading:heading,notBefore:phaseStamp(state)+1})});
  await refreshHandlingEquipment(actor);
  reports.push(`${operation.kind==="bootlegger"?"Reversal":"Sideways stop"}: ${actor.system.speed} mph; ${actor.system.turnState.crash?"resolve the pending crash":"continue next movement phase"}`);
  return reports;
}

async function continueSpecial(actor,payload,state,user) {
  const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token),local=localState(actor,state),operation=local.special;
  if(!operation)throw new Error("No special maneuver is pending.");
  if(local.crash)throw new Error("Resolve the pending crash instead.");
  // Classic p. 16: no maneuvers and no slowing while falling.
  if(local.falling!=null)throw new Error("A falling vehicle cannot continue a special maneuver until it lands; the GM waives its movement now and decides how the maneuver ends after the landing.");
  if(operation.notBefore>phaseStamp(state))throw new Error("Continue in the next phase with movement.");
  const allowance=vehicleAllowance(actor,state),remaining=allowance-local.spent;
  if(remaining<=0)throw new Error("Continue in the next phase with movement.");
  requireMovementOrder(actor,state,user);
  const distance=Math.min(remaining,1,operation.kind==="tStop"?actor.system.speed/20:1);
  let preview=specialPreview(geometry.pose,{...operation,length:geometry.length,width:geometry.width,continuing:true,distance});
  let path=sweptPoses(geometry.pose,preview);
  // Classic p. 37 (#13): a stage already under way is forced movement. It is
  // never refused for rubble: it stops at the rubble's edge, and the GM
  // resolves the collision.
  const flying=counterInFlight(token);let parts=flying?null:travelOf(actor,token,path,state,{spent:local.spent,distance});
  const rubbleHalt=parts?.ground?forcedRubbleStop(token,parts.ground,{tokenPose}):null;
  if(rubbleHalt){path=rubbleHalt.path;preview={...rubbleHalt.pose};parts={ground:path};}
  // Contact is symmetric: a counter in flight passes over grounded ones, as they pass under it.
  const met=parts?vehicleInWay(token,parts,state):null;
  if(met)throw new Error(`Movement contacts ${met.name}; resolve the collision instead.`);
  // Water on this stage's path was checked when the maneuver began (p. 24).
  // Water there now was added or moved since. Sacha's ruling of 2026-12-24:
  // the vehicle loses control when it reaches it, where the maneuver would
  // have been refused at the start (base difficulty over D3). The loss uses
  // the maneuver's own control difficulty (saved when it began; the base
  // difficulty for a record from before that) and crash modifier.
  const step=specialStep(operation,actor.system.speed,distance);
  // The speed the stage began at: a drop over an edge leaves with it.
  const dropSpeed=actor.system.speed;
  // A T-stop that reaches the water has slid only that far: the crash rolls,
  // and the vehicle keeps, the stage's starting speed less 20 mph per inch
  // slid, counted in whole quarter inches (the movement step) so the speed
  // stays a multiple of 5 mph, and never less than 5 mph: it has not finished
  // stopping. A stage that was to end stopped is then not stopped: its stop
  // record is put back.
  // (Tire wear needs no change: a T-stop begins at 35 mph at most, so no
  // later stage completes another 20 mph step.)
  const slideSpeed=pose=>Math.max(Math.min(5,dropSpeed),dropSpeed-5*Math.floor(Math.hypot(pose.x-path[0].x,pose.y-path[0].y)*4+1e-6));
  const waterLoss=operation.difficulty>WATER_MANEUVER_CAP&&!counterInFlight(token)?{difficulty:operation.controlDifficulty??operation.difficulty,crashModifier:operation.crashModifier??0,
    ...(operation.kind==="tStop"?{before:pose=>actor.update({"system.speed":slideSpeed(pose),...(step.complete?{"system.turnState.stopStamp":local.stopStamp??null,"system.turnState.stoppedTurn":local.stoppedTurn??false,"system.turnState.speedChangedTurn":local.speedChangedTurn??null}:{})})}:{})}:null;
  // A bootlegger's second stage keeps its speed until the stage is resolved
  // (Classic p. 13: a reversal that goes wrong loses speed only as the crash
  // dictates). A loss of control on the way, water or any other, rolls and
  // stays at the speed the stage began at; otherwise it stops as before.
  const deferred=operation.kind==="bootlegger";
  const stopped={"system.turnState.stopStamp":state.turn*turnLength(state)+state.phase-1,"system.turnState.stoppedTurn":false,"system.turnState.speedChangedTurn":turnKey(state)};
  const finish=async()=>{if(deferred&&!actor.system.turnState.crash)await actor.update({"system.speed":step.speed,...(step.complete?stopped:{})});};
  // The stage's speed and turn state (Actor) and its counter (Token) are two documents. Each write is confirmed by reading it back, as for an
  // ordinary move (#98, #35): the Actor first, so a counter that does not move puts it back and the stage can be continued again, with nothing spent.
  const priorSpeed=actor.system.speed,priorTurn=clone(actor.system.turnState),nextSpeed=deferred?priorSpeed:step.speed;
  const nextTurn=clone({...local,spent:local.spent+distance,maneuvered:true,trace:[...(local.trace??[]),...path],special:step.complete?null:{...operation,lost:step.lost,notBefore:phaseStamp(state)+1},specialAimBlocked:!step.complete,...(!deferred&&step.complete?{stopStamp:state.turn*turnLength(state)+state.phase-1,stoppedTurn:false,speedChangedTurn:turnKey(state)}:{})});
  try{await moveOnGround({name:actor.name,readTurn:()=>({speed:actor.system.speed,turnState:actor.system.turnState}),turnState:{speed:nextSpeed,turnState:nextTurn},saveTurn:()=>actor.update({"system.speed":nextSpeed,"system.turnState":replace(clone(nextTurn))}),restoreTurn:()=>actor.update({"system.speed":priorSpeed,"system.turnState":replace(clone(priorTurn))}),moveToken:()=>updatePose(token,preview,geometry.scale),readToken:()=>tokenPose(token).pose,original:geometry.pose,intended:preview,samePosition:nearPose(savedPositionTolerance(geometry.scale)),where:poseText});}
  catch(error) {
    clearPreview();
    if(!error.adjusted)throw error;
    // The counter moved, though not where planned: the stage is spent and movement has begun this phase. A reversal's deferred speed is still set.
    let failure=step.wear?amendError(error,text=>`${text} The stage's tire wear was not applied either.`):error;
    let ended=true;try{await finish();ended=!deferred||Boolean(actor.system.turnState.crash)||actor.system.speed===step.speed;}catch{ended=false;}
    if(!ended)failure=amendError(failure,text=>`${text} The speed the stage ends at was not saved either.`);
    state.movementStarted=true;
    try{await saveEncounter(state);}catch{failure=amendError(failure,text=>`${text} The encounter's record that movement has begun was not saved either.`);}
    throw failure;
  }
  const reports=step.wear?await damageTires(actor,String(step.wear)):[];
  // Contacts on the stage keep the maneuver's direction of travel.
  const zoneOutcome={},travel=operation.travelHeading??null;
  // A stage carried out in a jump flight touches no ground, and is not flight progress, so its height is not known:
  // what it crosses is named for the GM.
  try{reports.push(...flying?crossingNotes(actor,token,path,state,"jump"):await travelContacts(actor,token,parts??{ground:path},state,zoneOutcome,{user,tumbling:true,waterLoss,headingAt:()=>travel,speedAt:operation.kind==="bootlegger"?()=>BOOTLEGGER_IMPACT_SPEED:slideSpeed}));}
  catch(error){await finish();throw error;}
  await finish();
  if(rubbleHalt)reports.push(rubbleStopReport(actor,token,rubbleHalt,state,zoneOutcome.halted));
  if(actor.system.turnState.crash)await actor.update({"system.turnState.special":null});
  await refreshHandlingEquipment(actor);
  if(!parts?.air||(parts.ground&&zoneOutcome.halted))reports.push(...await settleSurfaceRegion(actor,token,{tokenPose,refresh:refreshHandlingEquipment,from:path[0],to:zoneOutcome.end,halted:zoneOutcome.halted}));
  reports.push(...await settleEdges(actor,token,{path,dropSpeed,tokenPose,to:zoneOutcome.end,halted:zoneOutcome.halted,state,roll,hazard:difficulty=>applyControl(actor,difficulty,2,state,operation.travelHeading??travelHeadingOf(preview,actor.system.speed))}));
  if(!flying) {
    const specEnd=zoneOutcome.end??preview;
    const specDist=Math.hypot(specEnd.x-geometry.pose.x,specEnd.y-geometry.pose.y);
    const trNotes=await followCoupledTrailer(actor,token,{distance:specDist},state,trailerFollowDeps(state));
    if(trNotes.length)reports.push(...trNotes);
  }
  state.movementStarted=true;await saveEncounter(state);clearPreview();
  return `${actor.name}: ${operation.kind==="bootlegger"?"reversal":"sideways stop"} ${actor.system.turnState.crash?"ends in a crash":step.complete?"complete":"continues"}; ${actor.system.speed} mph.${reports.length?` ${reports.join("; ")}.`:""}`;
}

// A forced move cut at rubble (#13): what the GM resolves next. A collision
// with that rubble already recorded for this counter is continued contact,
// not a new collision (Classic p. 20), so none is offered. `halted` names
// what stopped automation earlier in the move, if anything: the GM then
// decides whether the vehicle got as far as the rubble.
function rubbleStopReport(actor,token,halt,state,halted=null) {
  const where=`${actor.name}, ${halt.region.name} (rubble)`,stopped=halt.moved?"stops at its edge":"stays against its edge";
  let prior=null;try{prior=findContact(state.collisionContacts,actor.uuid,regionReference(token.parent.id,halt.region.id));}catch{prior=null;}
  if(halt.inside&&prior)return `${where}: the vehicle is in the rubble, and vehicles cannot move through rubble, so it stays where it is. It has stayed in contact since the collision recorded in turn ${prior.turn}, phase ${prior.phase}, so this is not a new collision; reposition the counter`;
  if(halt.inside)return `${where}: the vehicle is in the rubble, and vehicles cannot move through rubble, so it stays where it is. Resolve the collision with the rubble collision control in the GM adjudication panel, or reposition the counter`;
  if(prior)return `${where}: vehicles cannot enter rubble, so the vehicle ${stopped}. It has stayed in contact since the collision recorded in turn ${prior.turn}, phase ${prior.phase}, so this is not a new collision`;
  return `${where}: vehicles cannot enter rubble, so the vehicle ${stopped}. ${halted?`Automation stopped earlier at ${halted}, so the GM decides whether the vehicle got this far before resolving`:"Resolve"} the collision with the rubble collision control in the GM adjudication panel (Head-On or Sideswipe; the rubble does not break)`;
}
async function losePintle(actor) {
  const mount=pintleOf(actor.items.contents);
  if(!mount||!(mount.system.durability.value||mount.system.tripodShield?.value))return "";
  const lost=await confirmedWrite(()=>mount.update({"system.durability.value":0,"system.tripodShield.value":0}),
    ()=>mount.system.durability.value===0&&!mount.system.tripodShield?.value);
  if(!lost.saved)throw new Error("Check the standing weapon torn off in the roll.");
  await settleDependents(actor);
  return " The standing mount and weapon broke off.";
}

async function resolveCrash(actor,payload,state,user) {
  assertSpeedLocksRevealed(state);
  const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token),local=localState(actor,state),crash=local.crash;
  if(!crash)throw new Error("No crash is pending.");
  // Crash travel in flight counts toward the jump distance and ends with it.
  requireFlightCounter(actor,token);
  const flying=counterInFlight(token),flight=flying?flightAtSpeed(readAirborne(local.airborne,edition(state)),actor.system.speed):null;
  if(flight&&flightComplete(flight,phaseStamp(state)))throw new Error(isCatalogFlight(flight)?"The jump has come down; the GM resolves the landing before the crash moves on.":"The jump distance is complete; the GM resolves the landing before the crash moves on.");
  const falling=readFalling(local.falling,edition(state));if(falling)requireStillFalling(falling,phaseStamp(state),edition(state));
  if(crash.notBefore>phaseStamp(state))throw new Error("This crash takes effect in the next phase with movement; finish any remaining straight movement first.");
  if((crash.kind==="skid"||crash.kind==="skidFishtail")&&local.skidPhase===phaseKey(state))throw new Error("A vehicle may skid only once per phase.");
  const allowance=vehicleAllowance(actor,state),distance=Math.min(1,allowance-local.spent,...(flight?[airborneRemaining(flight)]:[]));
  if(distance<=0)throw new Error("The crash resolves in the next phase with movement.");
  requireMovementOrder(actor,state,user);
  // A vault keeps the speed it began at and the inches it will fly; one already in flight without them lands as it used to.
  const launch=crash.kind==="vault"&&!crash.started?{inches:crash.remaining,launchSpeed:Math.abs(actor.system.speed)}:{};
  const flownInches=launch.inches??crash.inches,quarters=crash.kind==="vault"?vaultQuarters(flownInches):null;let landed="",podReport="";
  const vault=crash.kind==="vault"?{dice:ramDice(launch.launchSpeed??crash.launchSpeed??Math.abs(actor.system.speed)),modifier:damageModifier(designFor(actor).weight)}:null;
  const travel={...geometry.pose,rotation:crash.travelHeading};
  let result=movementPreview(travel,{distance}),skidCorner;result.rotation=geometry.pose.rotation;
  if(crash.kind==="fishtail") result=turnAtCorner(geometry.pose,crash.angle*crash.direction,geometry.length,geometry.width,true);
  if(crash.kind==="skid"||crash.kind==="skidFishtail") {
    const skid=Math.min(crash.distance,distance,phaseAllowancePlan(actor.system.speed,state,local,edition(state)).skidCap??Infinity),first=movementPreview(travel,{distance:skid});
    // The rest of the move is ordinary travel: backwards when reversing.
    // No ordinary travel remains if the skid itself stops the vehicle. Flight and falls keep their speed.
    const stopped=!flight&&!falling&&(crash.deceleration??0)>=Math.abs(actor.system.speed);
    first.rotation=geometry.pose.rotation;skidCorner=first;result=stopped?{...first}:movementPreview(first,{distance:distance-skid,reverse:actor.system.speed<0});
  }
  if(crash.kind==="spin"||(crash.kind==="roll"&&!crash.started))result.rotation=(geometry.pose.rotation+90*crash.direction+360)%360;
  if(crash.fishtail&&!crash.started)result=turnAtCorner(result,crash.fishtail*crash.direction,geometry.length,geometry.width,true);
  let path=skidCorner?[...sweptPoses(geometry.pose,skidCorner),...sweptPoses(skidCorner,result).slice(1)]:sweptPoses(geometry.pose,result);
  // Classic p. 37 (#13): crash movement is never refused for rubble. It stops
  // at the rubble's edge, before anything is written, and the GM resolves the
  // collision. A vault passes over ground counters and is left to the GM.
  const flown=crash.kind==="fishtail"?0:distance,vaulting=crash.kind==="vault";
  // A vault's height along its inches (Sacha's ruling of 2026-12-25); one saved before the inches were kept has none.
  const arc=flying?(flown>0?jumpTravel(path,flight,flown,phaseStamp(state)):null):vaulting&&!falling&&flownInches!=null?vaultTravel(path,{inches:flownInches,before:flownInches-crash.remaining,distance,heightAt:flownTo=>vehicleBodyHeight(token,{quarters:vaultQuartersFlown(flownTo),endOverEnd:Boolean(crash.flip)})}):null;
  let parts=flying||(vaulting&&!falling)?arc:travelOf(actor,token,path,state,{spent:local.spent,distance:flown,kind:crash.kind});
  const rubbleHalt=parts?.ground?forcedRubbleStop(token,parts.ground,{tokenPose}):null;
  if(rubbleHalt){path=rubbleHalt.path;result={...rubbleHalt.pose};parts={ground:path};}
  // End the ground path at the first solid face before testing vehicles, pedestrians or a later drop.
  // A roll ignores road hazards but still meets solid objects. Use the same entry order as processZones.
  const groundHit=parts?.ground&&planTerrainRegions(actor,token,parts.ground,state,{tokenPose}).candidates.find(({contact})=>FIXED_OBSTACLE_KINDS.includes(contact.kind));
  if(groundHit) {
    const samples=sampleMovementPath(parts.ground);
    path=[...samples.slice(0,Math.max(1,Math.ceil(groundHit.index))),groundHit.pose];
    result={...groundHit.pose};parts={ground:path};
  }
  // Contact is symmetric: crash movement in flight passes over grounded counters.
  const met=parts?vehicleInWay(token,parts,state):null;
  if(met)throw new Error(`Crash movement contacts ${met.name}; resolve the collision instead.`);
  if(vault)await refreshHandlingEquipment(actor);
  if(flight) {
    // As a flight move: confirmed progress, then the counter, reconciled by its saved position.
    const patch=posePatch(token,result,geometry.scale),original=poseSnapshot(token),progress=clone({airborne:airborneTravel(flight,flown),spent:local.spent+flown,phase:phaseKey(state)});
    const prior=clone({airborne:actor.system.turnState.airborne,spent:actor.system.turnState.spent??0,phase:actor.system.turnState.phase??null});
    const write=values=>()=>actor.update({"system.turnState":replace({...clone(actor.system.turnState),...clone(values)})});
    try{await moveInFlight(actor,progress.airborne,{saveProgress:write(progress),restoreProgress:write(prior),moveToken:()=>token.update(patch,{animate:false}),readToken:()=>poseSnapshot(token),original,intended:{...original,...patch},progressSaved:saved=>sameFacts({spent:saved?.spent??null,phase:saved?.phase??null},{spent:progress.spent,phase:progress.phase})});}
    catch(error){if(error.adjusted){state.movementStarted=true;await saveEncounter(state);clearPreview();}throw error;}
  } else {
    // On the ground the counter moves before the crash's effects (#35): one that is not saved where intended applies none of them, and the crash stays pending.
    try{await moveCounter({name:actor.name,pending:`the ${crash.kind}`,moveToken:()=>updatePose(token,result,geometry.scale),readToken:()=>tokenPose(token).pose,original:geometry.pose,intended:result,samePosition:nearPose(savedPositionTolerance(geometry.scale)),where:poseText});}
    catch(error) {
      clearPreview();
      // The counter moved, though not where planned: movement has begun this phase.
      if(error.adjusted){state.movementStarted=true;try{await saveEncounter(state);}catch{throw amendError(error,text=>`${text} The encounter's record that movement has begun was not saved either.`);}}
      throw error;
    }
  }
  // The counter has moved (#35). The crash's effects are several documents' updates, so they cannot be one write. A failure from
  // here on is marked `committed` and says what is saved, so that the crash, still shown as pending, is not resolved a second time.
  const moved=flight?"moved the counter in flight":"moved the counter";
  let next=null;
  try {
  if(crash.controlled&&crash.kind==="skid"&&crash.distance>distance)next={...crash,distance:crash.distance-distance};
  // New outcomes record the followup's own slowdown. Missing historical metadata
  // preserves the serialized alpha behavior rather than reinterpreting a queue.
  if(crash.kind==="skid"&&crash.followup)next={...crash,distance:crash.followup,followup:0,deceleration:crash.followupDeceleration??0,tireDamage:"0"};
  if(crash.kind==="spin"||crash.kind==="roll")next={...crash};
  if(crash.kind==="vault"&&crash.remaining>distance)next={...crash,...launch,remaining:crash.remaining-distance};
  if(crash.tireDamage&&crash.tireDamage!=="0"&&(crash.controlled?!next:!crash.started))await damageTires(actor,crash.tireDamage,crash.kind==="vault"?{select:crash.flip?flipTire(actor.system.speed<0):vaultTire(crash.direction)}:{});
  if(crash.damage) {
    const side=(crash.direction>0?["right","top","left","underbody"]:["left","top","right","underbody"])[(local.rollSide??0)%4];
    // Classic p. 24: rolling off-road (the vehicle's road surface) does 1d-2.
    const sideDamage=offroadRollDamage(crash.damage,crash.kind==="roll"&&roadConditions(actor.system.conditions).surface==="offroad");
    // The pods on the side that lands are torn off, with the weapons in them (Compendium 1990 p. 83).
    if(side==="top"&&crash.kind==="roll")podReport+=await losePintle(actor);
    const torn=podsTornOff(actor.items.contents,side);
    if(torn.length) {
      torn.push(...attachedWebIds(actor.items.contents,torn));
      const lost=await confirmedWrite(()=>actor.updateEmbeddedDocuments("Item",torn.map(_id=>({_id,"system.durability.value":0}))),
        ()=>torn.every(id=>actor.items.get(id)?.system.durability.value===0));
      if(!lost.saved)throw new Error("The loss of the weapon pod and its weapons could not be confirmed. Check them and the obstacle before continuing.");
      podReport+=" "+await placeLostPod(actor,token,state,tokenPose,torn[0],side);
      await refreshInstalledPerformance(actor);
    }
    if(side==="underbody"&&actor.system.tires.some(tire=>tire.value>0))await damageTires(actor,sideDamage);
    else await damageVehicle(actor,{side,amount:frameDamage(Math.max(0,(await roll(sideDamage)).total),actor.system.design),collision:true,cause:"roll"},state);
  }
  if(crash.kind==="roll") {
    const bladeUpdates=actor.items.contents.filter(i=>BLADE_KINDS.includes(i.system.kind)&&i.system.location!=="cargo"&&i.system.durability.value>0).map(i=>({_id:i.id,"system.durability.value":0}));
    if(bladeUpdates.length)await actor.updateEmbeddedDocuments("Item",bladeUpdates);
  }
  if(crash.ignition&&!crash.started&&(await roll("1d6")).total>=4)await actor.update({"system.burning":true});
  if(crash.kind==="vault"&&!next) {
    const dice=vault.dice;
    const damage=(await roll(dice.count?`${dice.count}d6${dice.modifier<0?dice.modifier:""}`:"0")).total;
    const landing=Math.max(0,Math.floor(damage*vault.modifier)),side=quarters==null?"roof":rolledSide(quarters,crash.direction),onTires=side==="wheels"&&actor.system.tires.some(tire=>tire.value>0);
    // A lightweight frame doubles what the vehicle takes, not what its tires take (Compendium 1990 p. 50).
    const amount=onTires?landing:frameDamage(landing,actor.system.design);
    // On its wheels, each tire takes the damage, as after a roll over an edge (p. 16); without tires the underbody does.
    if(side==="roof")podReport+=await losePintle(actor);
    if(onTires)await damageTires(actor,String(amount));
    else await damageVehicle(actor,{side:side==="wheels"?"underbody":"top",amount,collision:true},state);
    landed=`, landing on its ${side} for ${amount} damage${onTires?" to each tire":side==="wheels"?" to the underbody":""}`;
    for(const person of occupants(actor,state))await injurePerson(person,1,state,{physicalImpact:true,cause:"vault landing"});
    next={kind:"roll",total:crash.total,direction:crash.direction,travelHeading:crash.travelHeading,deceleration:20,damage:"1d6",firePenalty:null};
  }
  await actor.update({"system.turnState.special":null});
  } catch(error) {
    throw Object.assign(amendError(error,text=>`${actor.name}: the ${crash.kind} ${moved}, but applying its effects stopped partway: ${text.replace(/\.$/,"")}. The crash is still shown as pending. Do not resolve it again: the GM reviews the vehicle's damage, then sets its pending crash and speed.`),{committed:true});
  }
  const intervening=actor.system.turnState.crash;
  const newCrash=intervening&&JSON.stringify(intervening)!==JSON.stringify(crash)&&intervening.total>=crash.total;
  if(newCrash)next=clone(intervening);
  if(next)next.notBefore=phaseStamp(state)+1;
  // Speed is fixed in flight and in a fall: no skid slowdown.
  const isSkid=crash.kind==="skid"||crash.kind==="skidFishtail";
  const speed=flight||falling?actor.system.speed:Math.sign(actor.system.speed)*Math.max(0,Math.abs(actor.system.speed)-(isSkid?(crash.deceleration??0):0));
  const followUp=next?{...next,...(newCrash?{}:{started:true})}:null;
  // The speed the crash move began at: a drop over an edge leaves with it.
  const dropSpeed=actor.system.speed;
  const finish=()=>actor.update({"system.speed":speed,"system.turnState":replace({...clone(actor.system.turnState),...(flight?{airborne:airborneTravel(flight,flown)}:{}),phase:phaseKey(state),spent:local.spent+flown,maneuvered:local.maneuvered||isSkid,crash:clone(followUp),rollSide:landed?quarters??2:(local.rollSide??0)+(crash.kind==="roll"?1:0),firePenalty:newCrash?next.firePenalty:crash.firePenalty,trace:[...(local.trace??[]),...path],...(isSkid?{skidPhase:phaseKey(state)}:{})})});
  // The follow-up is read back, on the ground as in flight; a lost write is reported for the GM.
  const expected=clone(followUp),done=await confirmedWrite(finish,()=>sameFacts(actor.system.turnState.crash??null,expected)&&actor.system.speed===speed);
  if(!done.saved) {
    if(flight)throw Object.assign(new Error(`${actor.name}: the crash moved the counter in flight and its flight progress is saved, but its follow-up crash state was not${done.error?` (${done.error.message??done.error})`:""}; the GM sets the pending crash and speed before anything moves again.`),{committed:true});
    const text=reason=>`${actor.name}: the ${crash.kind} moved the counter and its damage is applied, but its follow-up crash state and speed were not saved (${reason}). The crash is still shown as pending. Do not resolve it again: the GM sets the pending crash and speed before anything moves again.`;
    throw Object.assign(done.error?reasonedError(done.error,text):new Error(text("the update was refused")),{committed:true});
  }
  let road;
  try {
  await refreshHandlingEquipment(actor);
  // Contacts on the slide keep the crash's direction of travel; after a skid's
  // slide, the rest of the move is ordinary travel.
  const onSlide=pose=>!skidCorner||Math.hypot(pose.x-geometry.pose.x,pose.y-geometry.pose.y)+Math.hypot(skidCorner.x-pose.x,skidCorner.y-pose.y)<=Math.hypot(skidCorner.x-geometry.pose.x,skidCorner.y-geometry.pose.y)+1e-6;
  // Crash travel in flight touches no ground.
  const zoneOutcome={};road=flying?(arc?await fallContacts(actor,token,arc,state,{headingAt:()=>crash.travelHeading,speedAt:()=>dropSpeed,hazard:false,what:isCatalogFall(flight)?"dropping":"jumping",user,tumbling:true,placed:zoneOutcome}):crossingNotes(actor,token,path,state,"jump")):vaulting?(arc?await fallContacts(actor,token,arc,state,{headingAt:()=>crash.travelHeading,speedAt:()=>dropSpeed,hazard:false,what:"vaulting",user,tumbling:true,placed:zoneOutcome}):falling&&parts?.air?await fallContacts(actor,token,parts,state,{headingAt:()=>crash.travelHeading,speedAt:()=>dropSpeed,hazard:false,user,tumbling:true,placed:zoneOutcome}):crossingNotes(actor,token,path,state,"vault")):crash.kind==="roll"?[]:await travelContacts(actor,token,parts,state,zoneOutcome,{user,tumbling:true,headingAt:pose=>onSlide(pose)?crash.travelHeading:null,speedAt:pose=>onSlide(pose)?dropSpeed:speed});
  // A rolling vehicle hits people as it goes, and a vaulting one those it lands on, with no hazard: it is already
  // out of control.
  const people=flying?null:crash.kind==="roll"&&parts.ground?pedestriansMet(actor,token,sampleMovementPath(parts.ground),state):vaulting&&landed&&!arc&&!falling?pedestriansMet(actor,token,[path.at(-1)],state,true):null;
  if(people) {
    road.push(...people.notes);
    for(const event of people.events)road.push(...await strikePedestrian(actor,token,event,state,{speed:dropSpeed,heading:crash.travelHeading,hazard:false,down:vaulting}));
  }
  // The follow-up has been saved. The impact's hazard can now replace it under the ordinary crash
  // comparison, without the end of the crash command writing the old result back over the new one.
  if(groundHit&&!zoneOutcome.halted) {
    const {id,region}=groundHit.contact;
    Object.assign(zoneOutcome,{end:groundHit.pose,halted:region.name||id,obstacle:{regionId:id,name:region.name||id}});
  }
  if(zoneOutcome.obstacle) {
    state.movementStarted=true;await saveEncounter(state);
    const sliding=onSlide(zoneOutcome.end);
    const motion={speed:sliding?dropSpeed:speed,heading:sliding?crash.travelHeading:travelHeadingOf(zoneOutcome.end,speed)};
    const hit=await strikeObstacle(actor,token,parts.ground,zoneOutcome,state,user,null,true,motion);
    if(hit.resolved)road=road.map(text=>text.startsWith(actor.name+", "+zoneOutcome.obstacle.name)?text.replace("; resolve it with the collision tools",""):text);
    road.push(...hit.reports);
  }
  if(crash.kind==="roll"&&parts?.air)road.push(...await fallContacts(actor,token,parts,state,{headingAt:()=>crash.travelHeading,speedAt:()=>dropSpeed,hazard:false,user,tumbling:true,placed:zoneOutcome}));
  if(!flying&&!falling&&vaulting&&landed)road.push(...vehiclesUnder(actor,token,state));
  // A roll or vault resolves no zone events, but what it began on still counts as met this phase.
  if(!flying&&!falling&&["roll","vault"].includes(crash.kind))road.push(...await countTerrainUnder(actor,token,path[0],state,{tokenPose}));
  if(rubbleHalt&&!groundHit)road.push(rubbleStopReport(actor,token,rubbleHalt,state,zoneOutcome.halted));
  if(!flying&&!falling&&(vaulting?landed:!parts?.air||(parts.ground&&zoneOutcome.halted)))road.push(...await settleSurfaceRegion(actor,token,{tokenPose,refresh:refreshHandlingEquipment,from:path[0],to:zoneOutcome.end??result,halted:zoneOutcome.halted??null}));
  if(!flying)road.push(...await settleEdges(actor,token,{path,dropSpeed,tokenPose,to:zoneOutcome.end??result,halted:zoneOutcome.halted??null,state,roll,tumbling:["roll","vault"].includes(crash.kind),hazard:difficulty=>applyControl(actor,difficulty,2,state,crash.travelHeading)}));
  if(!flying&&!falling) {
    const crashEnd=zoneOutcome.end??result;
    const crashDist=Math.hypot(crashEnd.x-geometry.pose.x,crashEnd.y-geometry.pose.y);
    const trNotes=await followCoupledTrailer(actor,token,{distance:crashDist,trailerFishtail:crash.trailerFishtail??0,direction:crash.direction??1,cause:(crash.trailerFishtail??0)>0?"fishtail":"maneuver"},state,trailerFollowDeps(state));
    if(trNotes.length)road.push(...trNotes);
  }
  state.movementStarted=true;await saveEncounter(state);
  } catch(error) {
    clearPreview();
    throw Object.assign(amendError(error,text=>`${actor.name}: the ${crash.kind} is resolved and saved (counter, damage, pending crash and speed), but what followed it stopped: ${text.replace(/\.$/,"")}. Do not resolve the crash again; the GM checks the road and edge effects of this move.`),{committed:true});
  }
  clearPreview();
  return `${actor.name}: resolved ${crash.kind}${landed}.${podReport}${road.length?` ${road.join("; ")}.`:""}`;
}

// One shot's aim, read synchronously; `key` is compared before the dice and before the commit.
// `shared`: one synchronous volley plan's reads, the same for each of its shots: its gunner
// (already admitted by the plan), settled movement once confirmed, the scene's clouds and obstruction counters.
function requireLegalCorner(actor,data) {
  if(!isCorner(data.mount))return;
  const {body,bed}=actor.system.design;
  const [error]=cornerErrors(actor.items.contents.filter(item=>item.system.mount===data.mount),body,bed);
  if(error)throw new Error(error);
}
function shotVisibility(actor,gunner,source,target,state,sensors,automatic=false,irBlocked=false) {
  const vision=personalVision(gunner,{night:state.nightCombat,automatic,irBlocked});
  // The vehicle's infrared sight takes away the night entry unless hot smoke blocks infrared; its radar takes one off bad sight (Compendium 1990 pp. 89-90; Catalog from Hell p. 38).
  vision.night=sensedNight(vision.night,sensors,{irBlocked});
  // Classic p. 59: a searchlight-tracked target draws no darkness penalty; a blinded crew fires at -10.
  const lit=searchlightConditions(state,{night:vision.night,targetActorUuid:target?.actor.uuid??"",firerVehicleUuid:actor.uuid,automatic,targetToken:target,scene:source.parent,firer:automatic?null:gunner});
  lit.night=radarSight(lit.night,sensors);
  return (automatic?lit.blinded:sightPenalty(gunner.system,lit.blinded,edition(state)))+lit.night+vision.paint;
}
function aimShot(actor,payload,state,user,{automatic=false,sharedCrew=false,feed=null,computerOverride,automaticSolution,shared,passed=null,missile=null,radarDirected=false,object=null,salvoArc=null,seeker=false}={},docs=sceneDocs(actor,payload)) {
  // `radarDirected`: the shot is aimed by radar (a radar sensor's automatic targeting), so chaff on its line counts.
  // `missile`: a guided missile in flight, planned from where it is now; its launcher's own state no longer counts.
  const weapon=actor.items.get(payload.itemId);if(!weapon||weapon.type!=="weapon")throw new Error("Choose an installed weapon.");
  const mountedLowTech=mountedOnLowTechMount(actor.items.contents,weapon.id);
  if(weapon.system.personal&&!mountedLowTech)throw new Error("Fire hand weapons from their character's personal loadout.");
  if(weapon.system.location==="cargo")throw new Error("Install this weapon before firing it.");
  if(!shared?.settled){if(deluxe(state))assertDeluxeFiringWindow(state);else assertMovementSettled(state);if(shared)shared.settled=true;}
  const gunner=automatic?null:shared?.gunner??crewActor(actor,payload.person,"driver"),local=localState(actor,state);
  // The round this shot fires decides its numbers (mixed loads, Compendium 1990 p. 84). The firer's choice of
  // round is for the one weapon it names (`roundFor`); every other shot takes its magazine's top round. A
  // missile in flight has already left its launcher.
  const {data,round}=missile||feed?{data:weapon.system,round:""}:firingRound(weapon.system,!automatic&&payload.roundFor===weapon.id?String(payload.round??""):"",()=>weapon.system);
  if((data.quantity??1)!==1)throw new Error("Split grouped weapons into individual records before firing them.");
  validateRollFormula(data.damage);
  finite(data.toHit,"To hit",{min:2,integer:true});finite(data.maxRange??1000,"Maximum range",{min:0});
  if(!missile)requirePintleGunner(actor,weapon,gunner,state);
  if(gunner&&barredPassenger(actor.system,gunner.id))throw new Error("Passengers cannot fire vehicle weapons.");
  if(gunner&&barredSidecarRider(actor.system,gunner.id)&&!data.onSidecar)throw new Error("A sidecar passenger can only fire sidecar-mounted weapons.");
  // The gunner in a gunner's turret fires its weapons only (Compendium 1990 p. 82).
  if(gunner){const refusal=turretGunnerRefusal(actor.items.contents,actor.system.crew,gunner.id,weapon,edition(state));if(refusal)throw new Error(refusal);}
  if(navalLauncher(data))throw new Error(NAVAL_LAUNCH_ONLY);
  if(data.kind==="grenadeLauncher")throw new Error("Use the grenade launcher firing action to launch mixed grenade rounds.");
  if(!missile&&data.onSidecar&&(!actor.system.design?.sidecar||!actor.system.sidecar?.attached))throw new Error("A detached sidecar's weapons cannot fire.");
  if(!missile&&isSemiTrailer(actor.system.design?.body)&&!isFullTrailer(actor.system.design)&&actor.system.tow?.loose&&actor.system.speed!==0)throw new Error("A moving loose semi-trailer cannot fire weapons.");
  if(!missile&&carriedByActor(actor))throw new Error("A vehicle carried aboard a trailer cannot fire weapons until unloaded.");
  if(data.automatic&&!automatic)throw new Error("This weapon fires automatically at its scheduled time.");
  const energy=data.kind==="laser";
  if(!missile){requireWeaponPower(actor,data);requireWeaponMount(actor.items.contents,data,actor.system,state);requireLegalCorner(actor,data);}
  const guidance=missile?null:guidedMissile(data);
  if(guidance&&automatic)throw new Error("A guided missile is fired by a crew member, not on automatic.");
  if(guidance===WIRE_GUIDED&&!wgmLaunchAllowed({firerSpeed:Math.abs(actor.system.speed),...edition(state)}))throw new Error("Stop before launching a wire-guided missile.");
  if(guidance===RADAR_GUIDED&&jammerOn(actor,state))throw new Error("A radar-guided missile cannot be fired while this vehicle's radar jammer is on.");
  if(guidance===RADAR_GUIDED&&counterBlocked(state,docs.source,BLOCKER_CONTROL_MILES))throw new Error("A radio blocker is within a mile: a radar-guided missile would go out of control.");
  const rounds=declaredRounds(data,automatic?1:payload.salvo);
  const shotCount=data.rocketPod?rocketPodSize(data.durability.value,data.rockets):rounds;
  if(!shotCount)throw new Error("This pod has no live rockets; replace it.");
  if(!missile)spendShot({count:rounds,ammunition:feed?1:energy?Math.floor(electronicsPower(actor.system,actor.items.contents)/Math.max(1,shotPower(data))):ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,crewLastFired:gunner?.system.lastFired,turnKey:turnKey(state),automatic:automatic||sharedCrew,durability:data.durability.value});
  if(DROPPED_KINDS.includes(data.kind))return aimDrop(actor,weapon,payload,state,user,docs,feed,gunner);
  if(local.specialAimBlocked&&actor.system.speed!==0&&!automatic)throw new Error("This maneuver prevents aimed fire until the vehicle stops.");
  if(automatic&&!missile&&automaticBlocked(actor,state))throw new Error("The crash prevents automatic fire this turn.");
  if(local.firePenalty===null&&!automatic)throw new Error("The crash prevents aimed fire this turn.");
  // A sensor's object uses a ground point for geometry only. The dispatcher supplies it, never the client.
  const source=ownedToken(actor,docs.source,user),ground=Boolean(object)||payload.targetType==="ground";
  if(isBomb(data)) {
    if(automatic||feed||object||passed)throw new Error("Release bombs by hand over a target.");
    // The aircraft's radar helps as it does any shot: not under a radio blocker, nor at a target hidden from it.
    const from={...tokenPose(source).pose,z:lowestPoint(source)},hiding=!ground&&state.active?radarHiding(actor,docs.target,state,from,{tokenPose}):"";
    const sensors=vehicleSensors(actor.items.contents,{jamming:radarDown(actor,state)||Boolean(hiding)});
    const visibility=shotVisibility(actor,gunner,source,ground?null:docs.target,state,sensors);
    const drop=planBomb(actor,source,docs.target,payload,state,{tokenPose,visibility,skill:vehicleGunnery(gunner.system,edition(state)),
      computer:computerOverride??0,maneuver:local.maneuver??0,hazard:hazardInPhase(local),penalty:local.firePenalty??0});
    return keyed({...drop,weapon,round,payload,gunnerId:gunner.id});
  }
  // An illumination shell (Compendium 1990, p. 77) has no target and no to-hit roll: it goes up over the firer.
  if(areaLightShell(data)){const counter=tokenPose(source);return keyed({round,type:"flare",whole:true,weapon,payload,automatic,source,scale:counter.scale,point:{x:counter.pose.x,y:counter.pose.y}});}
  const lineCounters=data.burstCloud?1:smokeLineLength(data);
  // A flare round fired at a ground point lights the area around it (Compendium 1990, p. 81).
  // An automatic shot at a solid counter uses its point for aiming, but fires the flare at the object.
  const lightShot=ground&&!object&&data.flare===true;
  // Mines thrown at a vehicle strike its body or a tire (Compendium 1990 p. 77).
  const flungMine=Boolean(thrownMine(data))&&!ground;
  if(flungMine&&(docs.target?.actor?.type==="driver"||!["body","tire"].includes(payload.targetType??"body")))throw new Error("Aim the mine thrower at a ground square, or at a vehicle's body or tire.");
  // A burst weapon may be aimed at a ground square, to reach the people near it with its burst (Classic p. 27; #574).
  const pointEffect=data.kind==="projectedSpikes"||groundFieldOf(data)||thrownMine(data)||lineCounters||lightShot||isFoamRocket(data);
  if(payload.structure&&payload.targetType==="ground"&&!automatic) {
    if(pointEffect||guidance||guidedRocket(data)||softOnly(data)||trainingRound(data)||data.targetingLaser)throw new Error("Use a direct-fire weapon against a structure.");
    const at={x:finite(payload.groundX,"Aim X",{min:0}),y:finite(payload.groundY,"Aim Y",{min:0})};
    object=structureAim(source,weaponPoint(actor,source,data),at,choice(payload.structure,["building","lamppost"],"structure"),tokenPose(source).scale);
    payload={...payload,groundX:object.point.x,groundY:object.point.y};
  }
  const directObject=object&&!pointEffect;
  const groundBurst=ground&&!object&&!pointEffect&&Boolean(data.burst)&&!explosiveRound(data)&&!guidedRocket(data);
  if(ground&&payload.burstReference&&!groundBurst)throw new Error("Use a vehicle speed reference only for a ground burst.");
  const reference=groundBurst&&payload.burstReference?docs.target:null;
  if(groundBurst&&payload.burstReference) {
    if(reference?.documentName!=="Token"||reference.parent!==source.parent||reference.actor?.type!=="vehicle"||
       reference.actor.uuid===actor.uuid||reference.hidden&&!user.isGM||reference.uuid!==payload.targetUuid||
       source.parent.tokens.get(reference.id)!==reference||levelOf(reference)!==levelOf(source)||carriedByActor(reference.actor))
      throw new Error("Target another visible vehicle on this level to use its speed for a ground burst.");
    assertSupportedRecord(reference.actor);
  }
  if(groundBurst&&!burstSpecification(data).radius)throw new Error("Set this custom weapon's verified burst radius before aiming it at the ground.");
  if(ground&&!object&&!pointEffect&&!groundBurst)throw new Error("This weapon has no supported ground effect.");
  if(lineCounters&&!ground)throw new Error(`Choose a ground point: a ${cloudStreamer(data)?"gas streamer":"smoke rocket"} lays its line from the vehicle's side toward that point.`);
  // A spike counter must lie on the scene; a smoke line's point gives only a direction and may be any point.
  const point=!ground?null:lineCounters?{x:finite(payload.groundX,"Ground X"),y:finite(payload.groundY,"Ground Y"),rotation:0}:lightShot?{x:finite(payload.groundX,"Ground X",{min:0,max:source.parent.width?source.parent.width/tokenPose(source).scale:Infinity}),y:finite(payload.groundY,"Ground Y",{min:0,max:source.parent.height?source.parent.height/tokenPose(source).scale:Infinity}),rotation:0}:(([ex,ey])=>({x:finite(payload.groundX,"Ground X",{min:ex,max:source.parent.width?source.parent.width/tokenPose(source).scale-ex:Infinity}),y:finite(payload.groundY,"Ground Y",{min:ey,max:source.parent.height?source.parent.height/tokenPose(source).scale-ey:Infinity}),rotation:0}))(groundFieldOf(data)?[groundFieldSize(groundFieldOf(data))/2,groundFieldSize(groundFieldOf(data))/2]:isFoamRocket(data)?[foamFieldSize(data).width/2,foamFieldSize(data).length/2]:thrownMine(data)?[THROWN_MINE_SIZE/2,THROWN_MINE_SIZE/2]:groundBurst||directObject?[0,0]:[0.25,0.25]);
  if(lightShot) {
    // No target, no arc and no to-hit roll: the center lies within reach of the firer.
    const counter=tokenPose(source);flareCenter(counter.pose,point);
    return keyed({round,type:"flare",weapon,payload,automatic,source,scale:counter.scale,point:{x:point.x,y:point.y}});
  }
  if(lineCounters) {
    // No target and no to-hit roll: the direction must lie in the weapon's arc (Catalog from Hell 1992, p. 33).
    const counter=tokenPose(source),corner=isCorner(data.mount)?cornerStream(counter,data.mount,point,automatic):null;
    const laid=data.burstCloud?burstCloud(counter,corner?.point??point,weapon.system,{shared:Boolean(feed)}):smokeLine(counter,corner?.point??point,lineCounters,corner?.origin);
    if(!corner&&!vehicleArc(counter.pose,point,data.mount,actor.system.design.body,weaponArcOptions(actor,data)))throw new Error(!data.onSidecar&&isTurretMount(data.mount)?turretBlockedMessage(actor.system.design):"The chosen direction is outside the weapon's firing arc.");
    const fieldKind=data.burstCloud||smokeLineKind(data),lineLoad=fieldLoad(fieldKind,data.fieldLoad);
    return keyed({round,type:"line",weapon,payload,automatic,source,scale:counter.scale,laid,fieldKind,...(lineLoad?{fieldLoad:lineLoad}:{})});
  }
  const target=ground?{uuid:`ground:${source.parent.id}:${point.x}:${point.y}`,name:`ground (${Number(point.x.toFixed(3))}, ${Number(point.y.toFixed(3))})`,actor:{system:{speed:0}}}:docs.target;
  const pedestrian=!ground&&target?.actor?.type==="driver",posture=pedestrian?pedestrianPosture(target,{tokenPose}):{blocked:false,modifier:0};
  if(!ground&&(!target||target.documentName!=="Token"||!["vehicle","driver"].includes(target.actor?.type)||target.parent.id!==source.parent.id||target.id===source.id||(pedestrian&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid)))))throw new Error("Target another vehicle or participating pedestrian in the same scene.");
  const targetActor=ground?null:target.actor;
  if(!ground&&!pedestrian&&carriedByActor(targetActor))throw new Error("A vehicle carried aboard a trailer cannot be targeted directly.");
  if(pedestrian&&posture.blocked)throw new Error("The pedestrian is fully protected by cover.");
  if(pedestrian&&!["body","pedestrian"].includes(payload.targetType??"body"))throw new Error("Select the pedestrian rather than a vehicle part.");
  if(!pedestrian&&payload.targetType==="pedestrian")throw new Error("Select an on-foot pedestrian target.");
  // Explosive rounds burst half an inch around the point struck (Compendium 1990 p. 80); the gun itself is no burst weapon.
  const radius=flungMine?MINE_BURST_RADIUS:explosiveRound(data)?EXPLOSIVE_ROUND_RADIUS:burstSpecification(data).radius;
  if(data.burst&&!radius&&exposedPedestrians(source.parent,state).length)throw new Error("Set this custom weapon's verified burst radius before firing around pedestrians.");
  if(groundFieldOf(data)&&!ground&&(pedestrian||(payload.targetType??"body")!=="body"))throw new Error("Aim this weapon at a ground square or at a vehicle's body.");
  if(data.kind==="projectedSpikes"&&!ground&&!pedestrian&&payload.targetType!=="tire")throw new Error("Aim projected spikes at a tire, pedestrian or ground square.");
  if(guidance&&(ground||pedestrian||(payload.targetType??"body")!=="body"))throw new Error("A guided missile is fired at a vehicle, not at a part of it, a pedestrian or the ground.");
  const first=missile?{...tokenPose(source).pose,x:missile.pose.x,y:missile.pose.y}:tokenPose(source).pose,second=ground?point:automaticSolution?.pose??tokenPose(target).pose;
  // Classic p. 25: the line starts at the weapon's own side (a turret's at the middle) and may end at any part of the
  // target's counter. A missile in flight, a fixed line and a ground point have one line only.
  const muzzle=missile?{x:first.x,y:first.y}:weaponPoint(actor,source,data),outward=lineHeading(first,muzzle,first.rotation);
  // Issue #225: the line of fire is traced in 3D from the weapon's height to the target point's.
  const clouds=sceneClouds(source.parent,tokenPose(source).scale,shared);
  const hotClouds=sceneHotClouds(source.parent,tokenPose(source).scale,shared);
  const firerHeight=lowestPoint(source)+firingHeight({mount:data.pintle?"sunroof":data.mount,vehicle:source.actor});
  const aimedHeight=(ground?counterElevation(source):lowestPoint(target))+targetHeight({pedestrian,part:SIDE_POSITIONS.includes(payload.turretPlace)?"body":payload.targetType??"body",ground,vehicle:ground?null:target.actor});
  const scale=tokenPose(source).scale,poses=new Map(),poseOf=token=>{if(!poses.has(token))poses.set(token,obstructionPose(token,shared));return poses.get(token);};
  // What aims by radar needs a hold on the target (Compendium 1990 pp. 50, 87). One in flight has it already.
  const hiding=guidance===RADAR_GUIDED||!ground&&(radarDirected||state.active)?radarHiding(actor,target,state,{...muzzle,z:firerHeight},{tokenPose}):"",radarLock=guidance===RADAR_GUIDED||radarDirected&&!ground?hiding:"";
  if(radarLock==="coat")throw new Error("Radar finds nothing to lock on to: a radar coat covers every side of the target it can see.");
  if(radarLock==="hidden")throw new Error("The target's radar-proof armor hides it: this vehicle's radar may search for it again ten turns after its last search.");
  const sensors=vehicleSensors(actor.items.contents,{jamming:radarDown(actor,state)||Boolean(!ground&&state.active&&hiding)});
  const gunnerIr=!automatic&&gunner?wornVision(gunner).some(item=>visionFeatures(item.system.personalVision).infrared&&!item.system.painted):false;
  const line=chooseLine(ground||missile||automaticSolution?[automaticSolution?.point??second]:counterParts(tokenPose(target)),part=>{
    // Arc and range go by the part itself; the line ends a hair inside it.
    const impact=automaticSolution?part:justInside(part,second);
    // The range to someone up a climb is straight to their lowest point (#15); `range` stays the distance on the map.
    const range=automaticSolution?.range??lineLength(muzzle,part),distance=ground?range:climbRange(source,target,range);
    // A miss that carries on was already fired inside the arc. The arc comes first: only its refusal gives way to another part's.
    if(!missile&&passed===null&&!vehicleArc(first,part,data.mount,actor.system.design.body,{...weaponArcOptions(actor,data),salvoArc}))
      throw outOfArc(salvoArc?"Choose targets in one firing arc for the entire salvo.":!data.onSidecar&&isTurretMount(data.mount)?turretBlockedMessage(actor.system.design):"The target is outside the weapon's firing arc.");
    // A mine thrower reaches 2 inches (Compendium 1990 p. 77): a farther square is refused before any roll.
    if(thrownMine(data)){const refusal=mineThrowRefusal(range,ground?"square":"vehicle");if(refusal)throw new Error(refusal);}
    if(data.sponson&&!missile&&passed===null&&Math.abs(aimedHeight-firerHeight)>15*range+1e-8)throw outOfArc("A side or rear turret can aim up or down by at most 45 degrees.");
    const obscured=cloudLineDistance({...first,...muzzle,z:firerHeight},{...second,...impact,z:aimedHeight},clouds);
    const hotObscured=cloudLineDistance({...first,...muzzle,z:firerHeight},{...second,...impact,z:aimedHeight},hotClouds);
    if(energy&&beamThroughCloud({distance:obscured,infrared:data.infrared,hotSmokeDistance:hotObscured}).blocked)throw new Error(hotSmokeBlocksIr(hotObscured)&&data.infrared?"Hot smoke blocks this infrared laser.":"A smoke, paint or gas cloud blocks this laser.");
    if(energy&&data.targetingLaser&&worldPublications().has("compendium-2e-1990")&&!data.naval?.blueGreen&&["diving","underwater"].includes(target?.actor?.system.waterExposure?.mode)&&range>1)
      throw new Error("The untuned targeting beam cannot reach that far underwater.");
    const irBlocked=hotSmokeBlocksIr(hotObscured);
    // Optional road-atlas vegetation (Atlas 3 p. 46 dense wet woods, Atlas 6 p. 46 light brush; #311).
    const vegetation=vegetationShotEffect(source,muzzle,impact,{laser:energy,radarOrIr:sensors.radar||(!irBlocked&&(sensors.infrared||gunnerIr)),tokenPose});
    if(vegetation.blocked)throw new Error(vegetation.blocked);
    const opening=pedestrian&&!softOnly(data)&&!guidedRocket(data)&&!trainingRound(data)&&!data.targetingLaser?openingCover(source,target,muzzle,impact,scale):null;
    const end=opening?.point??impact;
    const origin={x:muzzle.x*scale,y:muzzle.y*scale},destination={x:end.x*scale,y:end.y*scale};
    // Arena walls (#12): a heavy wall blocks the line; across a low wall tires can't be aimed at and someone lying down can't be hit.
    const wallRefusal=arenaWallFireRefusal(wallsAt(source),origin,destination,{part:payload.targetType??"body",target:pedestrian?wallStance(targetActor.system):{}});
    if(wallRefusal)throw new Error(wallRefusal);
    if(wallBlocksSight(wallsAt(source),origin,destination))throw new Error("A wall blocks the line of fire.");
    const ray=automaticSolution?.ray??{...first,...muzzle,rotation:lineHeading(muzzle,impact,outward)};
    // A turret weapon may fire over a shorter vehicle at a taller target, at -2 (Catalog From Hell p. 154). A miss that
    // carries on does not, and neither does a guided missile already in flight.
    const {over}=requireOpenLine({source,target:ground?null:target,ray,range:automaticSolution?.range??lineLength(muzzle,impact),state,poseOf,except:new Set(passed===null?[]:[passed]),only:passed===null?undefined:levelWith(source),turret:!missile&&passed===null&&isTurretMount(data.mount)});
    // Firing over a vehicle costs 2; a part beyond the weapon's range can't be hit at all.
    return {opening,impact:{...second,...impact},obscured,hotObscured,range,distance,ray,over,vegetation,worse:distance>(data.maxRange??Infinity)?2:over?1:0};
  });
  const {impact,obscured,hotObscured,range,distance,ray:firingRay,over:shotOver,vegetation}=line;
  const irBlocked=hotSmokeBlocksIr(hotObscured);
  // Classic pp. 37, 58: a higher target is harder to hit, and a steep one is out of reach without a universal turret.
  // Judged once, on the line chosen: another corner a little farther off doesn't make a steep shot a level one.
  // A missile in flight is not held to its launcher's mount: no height entry and no steep-shot refusal.
  const height=ground||missile?0:shotHeightModifier(source,target,{range,mount:data.mount,items:actor.items.contents});
  const targetIsTrike=!ground&&!pedestrian&&isTrikeBody(target.actor.system.design.body);
  const targetIsCycle=!ground&&!pedestrian&&isCycleBody(target.actor.system.design.body);
  const turretSidecar=targetIsCycle&&payload.targetType==="turret"?sidecarAim(target.actor.system,second,first,payload.turretPlace):null;
  const targetingSidecar=Boolean(turretSidecar)||!ground&&!pedestrian&&payload.targetType==="sidecar";
  const targetingBedBox=!ground&&!pedestrian&&payload.targetType==="bedBox";
  if(targetingBedBox&&(!((isTruckBody(target.actor.system.design.body)&&target.actor.system.design.bed==="open")||isFlatbedTrailer(target.actor.system.design.body)||isSemiFlatbed(target.actor.system.design.body))||!target.actor.system.design.bedBox))throw new Error(isFlatbedTrailer(target.actor.system.design.body)||isSemiFlatbed(target.actor.system.design.body)?"The target flatbed trailer has no armored box.":"The target has no armored box on an open bed.");
  // Turrets and searchlights are separate target parts, not an armor facing.
  const partTarget=[...FOIL_TARGETS,"pintle","chute","turret","searchlight","rack","station","solarPanel","sunroof","convertible"].includes(payload.targetType);
  // A pickup's cargo rack is aimed at as a part of its own (Catalog from Hell p. 79).
  if(payload.targetType==="rack"&&(ground||pedestrian))throw new Error("Select a vehicle to target its cargo rack.");
  const aimedFoil=foilTarget(ground?null:target.actor,payload.targetType);
  const chuteTarget=payload.targetType==="chute"?targetChute(ground?null:target.actor):null;
  const rackTarget=payload.targetType==="rack"?targetRack(target.actor):null;
  // A satellite station set up on the roof is aimed at as a part of its own (Compendium 1990 p. 90).
  if(payload.targetType==="station"&&(ground||pedestrian))throw new Error("Select a vehicle to target its earth station.");
  // A solar panel that is out is aimed at the same way (p. 91); its hit is applied as the station's is.
  if(payload.targetType==="solarPanel"&&(ground||pedestrian))throw new Error("Select a vehicle to target its solar panel.");
  const stationTarget=payload.targetType==="station"?targetStation(target.actor,state):payload.targetType==="solarPanel"?targetPanel(target.actor,state):null;
  if(payload.targetType==="searchlight"&&(ground||pedestrian))throw new Error("Select a vehicle to target its searchlight.");
  const lightTarget=payload.targetType==="searchlight"?targetSearchlight(target.actor,{id:payload.searchlightId,index:payload.searchlight}):null;
  if(targetingSidecar&&!turretSidecar) {
    if(!targetIsCycle||!target.actor.system.design.sidecar||!target.actor.system.sidecar?.attached)throw new Error("Target a cycle with an attached sidecar.");
    if(!sidecarVisible(target.actor.system.sidecar.side,targetBearing(second,first)))throw new Error("The sidecar cannot be targeted from the opposite side of the cycle.");
  }
  // A long vehicle is aimed at by its ten places (Compendium 1990 pp. 59, 64): the firer names the half of a side, and
  // each half's arc comes from the counter's own length and width.
  const targetShape=ground||pedestrian?null:tokenPose(target),targetDims=ground||pedestrian?undefined:counterDimensions(target.actor.system.design.body);
  const longTarget=!ground&&!pedestrian&&!targetingBedBox&&isLongBody(target.actor.system.design.body)?{size:counterLayout(target.actor.system.design.body,targetShape.length,targetShape.width,target.actor.system.design.bed),point:longCounterOffset(second,first)}:null;
  const side=ground||pedestrian?"front":targetingBedBox?choice(counterFace(payload.side??facing(second,first,targetDims)),FACINGS,"target facing"):longTarget?choice(payload.side??longDefaultPlace(longTarget.point,longTarget.size),bodyFacings(target.actor.system.design.body),"target facing"):choice(payload.side??facing(second,first,targetDims),FACINGS,"target facing");
  const firerArc=facing(second,first,targetDims);
  const trikeTopShot=targetIsTrike&&side==="top"&&!partTarget;
  if(trikeTopShot&&!trikeTopTargetable({firerArc}))throw new Error("A trike's top cannot be targeted from behind.");
  if(["top","underbody"].includes(facingSurface(side))&&!partTarget&&!trikeTopShot)throw new Error("Use the GM damage tool for attacks from above, mines, or overturned targets.");
  const sideBearing=({front:0,right:90,rear:180,left:270})[side];
  const visible=trikeTopShot||(longTarget?longPlaceVisible(side,longTarget.point,longTarget.size):sideBearing!==undefined&&Math.abs(((targetBearing(second,first)-sideBearing+540)%360)-180)<=90);
  if(!ground&&!pedestrian&&!visible&&!partTarget)throw new Error("The requested armor facing is hidden from this attacker.");
  // A side pod is aimed at from its own side (Compendium 1990 p. 83).
  if(payload.targetType==="pod") {
    if(ground||pedestrian||targetingSidecar)throw new Error("Select a vehicle to aim at its weapon pod.");
    const refusal=podAimRefusal(target.actor.items.contents,side,firerArc);if(refusal)throw new Error(refusal);
  }
  // A car-top carrier is aimed at on the side the firer sees, as the body is (Compendium 1990 p. 88).
  if(payload.targetType==="carrier"&&(ground||pedestrian||targetingSidecar))throw new Error("Select a vehicle to aim at its car-top carrier.");
  const carrierTarget=payload.targetType==="carrier"?targetCarrier(target.actor,side):null;
  // A cycle's rider is aimed at from the cycle's side (Classic p. 27).
  if(payload.targetType==="rider"&&(ground||pedestrian))throw new Error("Select a cycle to aim at its rider.");
  if(roofPerson(payload.targetType)&&(ground||pedestrian))throw new Error("Choose a vehicle with exposed crew.");
  if(payload.targetType==="pintle"&&(ground||pedestrian))throw new Error("Select a vehicle with a standing mount.");
  const roofTarget=roofPerson(payload.targetType)?targetRoofPerson(payload.targetType,target.actor,occupants(target.actor,state),state,payload.crewPosition):null;
  const rider=payload.targetType==="rider"?targetRider(target.actor,side,occupants(target.actor,state),inArc(second,first,side,targetDims)):null;
  if(payload.targetType==="tire"){const gearRefusal=heliRetractedWheelRefusal(target.actor);if(gearRefusal)throw new Error(gearRefusal);}
  const tire=payload.targetType==="tire"?finite(payload.tire??0,"Target tire",{min:0,max:target.actor.system.tires.length-1,integer:true}):undefined;
  const waterTire=tire===undefined?0:tireWaterTargeting(target,{tokenPose},tire).modifier;
  // A pod on top is aimed at as a turret is (Compendium 1990 p. 83).
  // A shot that names one of a bus's turrets is at that turret or nothing; only an unnamed one falls to a top pod.
  const namedTurret=payload.targetType==="turret"&&!ground&&!pedestrian&&payload.turretPlace!==undefined?choice(payload.turretPlace,[...TURRET_MOUNTS,...SIDE_POSITIONS],"turret"):undefined;
  const sideAim=SIDE_POSITIONS.includes(namedTurret);
  if(sideAim&&(!target.actor.items.some(item=>item.system.kind==="sponson"&&item.system.mount===namedTurret&&item.system.location!=="cargo"&&item.system.durability.value>0)||
    !vehicleArc(second,first,namedTurret,target.actor.system.design.body,{sponson:true})))
    throw new Error("Aim at a working side or rear turret from its exposed half circle.");
  const topPod=!turretSidecar&&payload.targetType==="turret"&&namedTurret===undefined&&!ground&&!pedestrian&&!exposedTurret(target.actor.items.contents)?workingPodOn(target.actor.items.contents,POD_TOP):null;
  // Which of a bus's two turrets the shot is aimed at: the one named, or the first that can be seen.
  const turretAimed=sideAim?namedTurret:payload.targetType==="turret"&&!topPod&&!ground&&!pedestrian?turretSidecar??aimedTurretPlace(target.actor.items.contents,namedTurret):null;
  if(payload.targetType==="turret"&&!topPod&&!turretAimed)throw new Error(namedTurret===BACK_TURRET?"The target has no exposed turret toward the back of its top.":"The target has no exposed installed turret.");
  const trikeTopAutoTurret=trikeTopShot&&exposedTurret(target.actor.items.contents);
  const previousTurn=`${state.id}:${state.turn-1}`;
  // A miss that carries on wasn't aimed at this target, so it earns no sustained fire.
  const sustainedTarget=object?.aim?object.uuid:target.uuid;
  const sustained=passed===null&&data.lastTarget===sustainedTarget&&data.lastFired===previousTurn?data.sustained:0;
  const offFacing=!ground&&!pedestrian&&!trikeTopShot&&!partTarget?(longTarget?longAimModifier(side,longTarget.point,longTarget.size):inArc(second,first,side,targetDims)?0:-2):0;
  const targetSpeed=pedestrian?footSpeed(target.actor):Math.abs((reference??target).actor.system.speed);
  const relative=ground&&!reference?0:counterTargetSpeed(
    missile?{pose:first,length:0,width:0}:tokenPose(source),
    {...tokenPose(reference??target),pose:reference?tokenPose(reference).pose:second},
    Math.abs(actor.system.speed),targetSpeed,edition(state));
  const computer=computerOverride??aimingBonus({...edition(state),items:operationalItems(actor),crew:actor.system.crew,personId:gunner?.id,weapon,legacy:gunner?.system.computer??0,automatic});
  const visibility=shotVisibility(actor,gunner,source,ground?null:target,state,sensors,automatic,irBlocked);
  // Sloped armor (Compendium 1990 p. 51): -1 to hit the body or a turret, unless the facing aimed at has no armor left.
  const slopeSide=sideAim?namedTurret:payload.targetType==="turret"&&!ground&&!pedestrian&&!targetingSidecar&&!targetingBedBox?turretFace(target.actor.system.design.body,turretAimed):side;
  const slopeFace=ground||pedestrian||targetingSidecar||targetingBedBox||cargoSideOpen(target.actor.items.contents,target.actor.system.design.body,slopeSide,state)?null:target.actor.system.armor?.[slopeSide];
  const slope=slopeFace?slopeModifier({sloped:Boolean(target.actor.system.design.sloped),targetType:payload.targetType??"body",facingArmor:(slopeFace.value??0)+(slopeFace.metal??0)}):0;
  const sizeMod=ground||pedestrian||roofTarget||targetingBedBox?0:targetSizeModifier({...edition(state),body:target.actor.system.design.body,firerArc,side,targetType:payload.targetType??"body"});
  const modifiers=attackModifiers({...edition(state),range:distance,firerSpeed:Math.abs(actor.system.speed),targetSpeed,effectiveSpeed:relative,skill:automatic?0:vehicleGunnery(gunner.system,edition(state)),computer,maneuver:firingManeuver(data,local.maneuver),hazard:hazardInPhase(local),sustained:automatic?0:sustained,sustainedMax:sustainedLimit(data),target:pedestrian?"pedestrian":turretSidecar?"turret":targetingSidecar?"body":payload.targetType??"body",size:sizeMod,visibility:visibility-cloudSteps(obscured),other:finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+posture.modifier+guidanceModifier(actor.system)+(automatic?0:local.firePenalty??0)+airborneFireModifier(local)+offFacing+paintPenalty(local,state.turn)+(data.kind==="projectedSpikes"&&!ground?-4:0)+(groundFieldOf(data)&&!ground?FIELD_GUN_VEHICLE_PENALTY:0)+slope+seaStateFireModifier(actor,state)});
  structureModifiers(modifiers,object?.aim);
  if(turretSidecar)modifiers.location=-3;
  if(vegetation?.rangeModifier!==null&&vegetation?.rangeModifier!==undefined)modifiers.range=vegetation.rangeModifier;
  // Point-blank range gives a mine thrower no bonus at a ground square (Compendium 1990 p. 77).
  if(thrownMine(data)&&ground)modifiers.range=mineThrowRangeModifier(modifiers.range);
  if(vegetation?.brushModifier)modifiers.brush=vegetation.brushModifier;
  if(waterTire)modifiers.water=waterTire;
  // The gunner inside a gunner's turret aims its weapons at +1 (Compendium 1990 p. 82).
  const turretSeat=gunner?turretGunnerBonus(actor.items.contents,actor.system.crew,gunner.id,weapon):0;
  if(turretSeat)modifiers.gunnerTurret=turretSeat;
  // Dueltrack p. 14: articulated mount gives gunner 0 penalty and driver -2; ring mount precludes other vehicular weapons for that gunner.
  if(!automatic&&gunner) {
    const lowMount=mountedOnLowTechMount(actor.items.contents,weapon.id);
    const crewRole=actor.system.crew.find(member=>member.actorId===gunner.id)?.role;
    const key=turnKey(state);
    const ringIds=actor.system.turnState?.ringMountGunners?.turn===key?actor.system.turnState.ringMountGunners.ids??[]:[];
    const otherIds=actor.system.turnState?.otherVehicularGunners?.turn===key?actor.system.turnState.otherVehicularGunners.ids??[]:[];
    if(lowMount?.kind==="articulatedMount") {
      const mountMod=articulatedMountModifier(crewRole);
      if(mountMod)modifiers.articulatedMount=mountMod;
    }
    if(lowMount?.kind==="ringMount") {
      if(ringMountBlocksOtherVehicular(otherIds.includes(gunner.id))) {
        throw new Error("A gunner who fired another vehicular weapon this turn may not also fire a ring-mounted weapon.");
      }
    } else if(ringMountBlocksOtherVehicular(ringIds.includes(gunner.id))) {
      throw new Error("A gunner firing a ring-mounted weapon may fire no other vehicular weapon this turn.");
    }
  }
  if(height)modifiers.height=height;
  if(chuteTarget?.open)modifiers.location=2;
  const surface=missile?0:firingSurface(actor,source,{state,tokenPose,roadZones});
  if(surface)modifiers.surface=surface;
  if(passed!==null)modifiers.missedShot=MISSED_SHOT_MODIFIER;
  if(shotOver)modifiers.shootOver=SHOOT_OVER_MODIFIER;
  // Compendium p. 86: -6 to hit climbing ejection seat; -2 to hit descending parachutist.
  const escapeMod=pedestrian?escapeTargetModifier(targetActor?.system,state):0;
  if(escapeMod)modifiers.escapeFlight=escapeMod;
  // Compendium p. 40: subtract half of target's Acrobatics skill (round down) when fired on.
  const acroMod=pedestrian&&worldPublications().has(COMPENDIUM_PUBLICATION)&&conscious(targetActor?.system)?acrobaticsDefenseModifier(characterSkill(targetActor.system,"acrobatics",edition(state))):0;
  if(acroMod)modifiers.acrobatics=acroMod;
  // Everything the dice and damage routing read is taken here, so the key holds it.
  const sidecarSplit=!targetingSidecar&&!rider&&targetIsCycle&&Boolean(target.actor.system.design.sidecar&&target.actor.system.sidecar?.attached)&&tire===undefined&&!partTarget&&onSidecarSideStrictly(target.actor.system.sidecar.side,targetBearing(second,first));
  // A burst's point and the bystanders it reaches, as planned: the key compares them.
  let burstPoint=impact,bystanders=[];
  if(radius&&!ground) {
    // A miss that carries on bursts where its line meets the counter, which needn't be toward its center.
    if(!pedestrian&&passed===null){const distance=reachesCounter(firingRay,{...tokenPose(target),pose:second});if(Number.isFinite(distance))burstPoint=movementPreview(firingRay,{distance});}
    bystanders=burstVictims(source.parent,burstPoint,radius,state,{ground:counterElevation(target),...(pedestrian?{primary:targetActor?.uuid,pose:second,feet:climbedFeet(target)}:{})});
  } else if(groundBurst||(directObject&&radius)) {
    // The square aimed at: those its burst would reach there are planned with the shot, so its key holds them.
    burstPoint={x:point.x,y:point.y};
    bystanders=burstVictims(source.parent,burstPoint,radius,state,{ground:counterElevation(source)});
  }
  // A guided missile (Compendium 1990 p. 77). In flight, its roll is the one worked out here from where it is. At
  // firing, nothing is rolled: what its roll will need is noted for the flight.
  const rollModifiers=missile?missileModifiers(modifiers,{...edition(state),kind:missile.kind,penalty:missile.penalty,bonus:missile.bonus}):seeker?missileModifiers(modifiers,{...edition(state),kind:RADAR_GUIDED}):modifiers;
  // Radar-seeking rockets (Compendium 1990 p. 83): better with range at a radar source they fire at by themselves;
  // worse when fired by hand at anything that sends out none.
  if(seeker){delete rollModifiers.closeRange;rollModifiers.radarSource=seekerBonus(distance);}
  else if(data.radarSeeking&&!missile&&(ground||pedestrian||!radarSource(target.actor,state,phaseKey(state))))rollModifiers.noRadarSource=NO_RADAR_PENALTY;
  // Chaff (Compendium 1990 p. 79): radar-directed fire loses 1 for each half inch of chaff on its line. A radar-guided
  // missile counts the chaff it flew through on the way as well.
  if(radarDirected||missile?.kind===RADAR_GUIDED) {
    const path=radarPath(source.parent,scale,roadZones,state,{...first,...muzzle,z:firerHeight},{...impact,z:aimedHeight},missile);
    const chaff=chaffModifier(path.chaff)-2*path.chaffClouds.length;
    if(chaff)rollModifiers.chaff=chaff;
  }
  // Homing beacon (2036 Catalog p. 33): +2 to hit for radar-guided missiles targeting a vehicle carrying an active beacon.
  if(missile?.kind===RADAR_GUIDED&&!ground&&!pedestrian&&targetActor?.type==="vehicle") {
    const beaconBonus=limpetBonus(state,targetActor.uuid,{scene:source.parent.id,level:levelOf(source)});
    if(beaconBonus)rollModifiers.limpetBeacon=beaconBonus;
  }
  // A direct hit on a solid counter has neither an actor damage record nor the ground's +4 and scatter.
  if(directObject)return keyed({round,type:"aimed",sustained,gunnerId:automatic?null:gunner?.id??null,object,target:object,weapon,payload,automatic,energy,shotCount,source,
    first,muzzle,second,impact,range:distance,arc:true,radius,burstPoint,bystanders,obscured,hotObscured,modifiers:rollModifiers,
    ...(makesFlameSmoke(data)?{smoke:flameSmoke(tokenPose(source),impact,muzzle,firingRay.rotation)}:{})});
  const launch=guidance?{kind:guidance,penalty:closePenalty(distance,{...edition(state),kind:guidance}),bonus:guidance===WIRE_GUIDED?modifiers.skill+modifiers.computer+(modifiers.gunnerTurret??0):0,pose:{x:muzzle.x,y:muzzle.y},firer:{x:first.x,y:first.y,rotation:first.rotation},radius,jammed:guidance===RADAR_GUIDED&&jammerOn(target.actor,state),detector:guidance===RADAR_GUIDED&&detectorOnline(target.actor.items.contents)&&!radarDown(target.actor,state),search:radarLock==="search"}:null;
  let carry=payload.carryMiss&&!automatic&&!guidance&&passed===null?planCarriedMiss(actor,{payload,state,user,source,target,ground,data,first,range,firingRay,computerOverride,shared}):null;
  let missPlan=null;
  if(carry&&!ground&&!guidedRocket(data)&&!softOnly(data)&&!trainingRound(data)&&!data.targetingLaser) {
    missPlan=structureBeyond(source,{target,ray:firingRay,range},carry,data.maxRange??Infinity,scale,energy&&{data,z:firerHeight,clouds,hotClouds});
    if(missPlan)carry=null;
  }
  const beamPath=energy&&!ground&&guidingLaser(data)?{
    from:{x:muzzle.x,y:muzzle.y,z:firerHeight},to:{x:impact.x,y:impact.y,z:aimedHeight},infrared:!!data.infrared
  }:null;
  const sam=data.kind==="sam"?{samToHit:samThreshold(!ground&&Boolean(target.actor.system.turnState?.heli?.airborne||counterInFlight(target)||activeEscapeFlight(target.actor.system,state)))}:{};
  return keyed({...sam,round,...(radarLock==="search"?{radarSearch:true}:{}),gunnerId:automatic?null:gunner?.id??null,...(beamPath?{beamPath}:{}),...(makesFlameSmoke(data)&&passed===null?{smoke:flameSmoke(tokenPose(source),impact,muzzle,firingRay.rotation)}:{}),launch,missile:missile?{id:missile.id,kind:missile.kind,gunner:missile.gunner??null}:null,carry,...(line.opening?{opening:line.opening}:{}),...(missPlan?{missPlan}:{}),burstPoint,bystanders,...(groundBurst?{groundBurst:true}:{}),...(reference?{speedReference:reference.uuid}:{}),type:"aimed",...(guidedRocket(data)&&!ground?{beacons:beaconsOnPath(source.parent,muzzle,impact,state,levelOf(source))}:{}),weapon,payload,automatic,energy,shotCount,source,ground,point,target,mountHit:turretAimed||trikeTopAutoTurret?decoyContact(target.actor.items.contents,turretAimed||"turret"):pintleContact(target?.actor,payload.targetType,roofTarget&&occupants(target.actor,state).find(p=>p.uuid===roofTarget),state),targetActor:roofTarget??targetActor?.uuid??null,pedestrian:pedestrian||Boolean(roofTarget),targetingSidecar,sidecarSplit,partTarget,trikeTopAutoTurret,topPod:Boolean(topPod),...(sideAim?{turretPlace:namedTurret,aimedFace:namedTurret}:turretAimed===BACK_TURRET?{turretPlace:BACK_TURRET,aimedFace:turretFace(targetActor.system.design.body,BACK_TURRET)}:{}),lightTarget,aimedFoil,chuteTarget,rackTarget,stationTarget,carrierTarget,...(rider?{rider:rider.id}:{}),tire,side,first,muzzle,second,impact,range:distance,arc:true,radius,obscured,hotObscured,sustained,...(softOnly(data)?{cycleTarget:targetIsCycle}:{}),modifiers:rollModifiers,travelHeading:ground?null:travelHeadingOf(second,target.actor.system.speed)});
}

// Where a miss goes next (Classic p. 37), planned with the shot so its key holds it: a second shot, {none: why not},
// or null when the rule doesn't cover the weapon. Only one further target is tried.
function planCarriedMiss(actor,{payload,state,user,source,target,ground,data,first,range,firingRay,computerOverride,shared}) {
  requireBuildingScenario(state);
  // A bag that misses has burst on the way: it goes no further.
  if(ground||data.kind==="projectedSpikes"||groundFieldOf(data)||thrownMine(data))return null;
  const {carryMiss,tire,searchlight,searchlightId,...rest}=payload;
  return planNextTarget({source,target,ray:firingRay,range,maxRange:data.maxRange??Infinity,state,own:[actor.uuid],poseOf:token=>obstructionPose(token,shared)},({token,pose,range,point,ray})=>
    aimShot(actor,{...rest,targetUuid:token.uuid,targetType:"body",side:token.actor.type==="driver"?"front":facing(pose,first,counterDimensions(token.actor.system.design.body))},state,user,{sharedCrew:true,computerOverride,automaticSolution:{pose,range,point,ray},shared,passed:target.id},{source,target:token}));
}

// The smoke, paint and burning-oil clouds on a scene, on every level, as 3D volumes (#225); kept in `shared` for one
// synchronous plan. They no longer depend on the firer, so the scene and its scale are the whole key.
function sceneClouds(scene,scale,shared) {
  const kept=shared?.clouds;if(kept&&kept.scene===scene&&kept.scale===scale)return kept.volumes;
  const volumes=sceneCloudVolumes(scene,scale,roadZones);
  if(shared)shared.clouds={scene,scale,volumes};
  return volumes;
}
function sceneHotClouds(scene,scale,shared) {
  const kept=shared?.hotClouds;if(kept&&kept.scene===scene&&kept.scale===scale)return kept.volumes;
  const volumes=sceneHotSmokeVolumes(scene,scale,roadZones);
  if(shared)shared.hotClouds={scene,scale,volumes};
  return volumes;
}

// How a vehicle weapon's arc is judged: its sidecar, and a turret end its vehicle blocks. One helper, so an order's
// arc check (#597) and the shot's are the same.
const weaponArcOptions=(actor,data)=>({sponson:data.sponson,pintle:data.pintle,onSidecar:Boolean(data.onSidecar),sidecarSide:actor.system.sidecar?.side??actor.system.design.sidecarSide??"right",blockedEnd:turretBlockedEnd(actor.items.contents,actor.system.design,data.mount)});
// Where a vehicle weapon's line of fire starts (Classic p. 25).
export const weaponPoint=(vehicle,source,data)=>firingPoint(tokenPose(source),data.pintle?"sunroof":data.mount,mountLayout(vehicle.system.design.body));

// A possible obstruction's counter, read only; kept in `shared` for one synchronous plan.
function obstructionPose(token,shared) {
  if(!shared)return tokenPose(token);
  const poses=shared.poses??=new Map();
  if(!poses.has(token))poses.set(token,tokenPose(token));
  return poses.get(token);
}

// Every die a shot needs, rolled before anything is written.
async function rollShot(shot,state,{beam=false,offset=0,foamCounts=new Map(),searches=new Map()}={}) {
  if(shot.salvoShots) {
    const groups=[];
    for(const {shot:part,guide,offset:start} of shot.salvoShots) {
      if(!guide){groups.push({shot:part,rolled:await rollShot(part,state,{offset:start,foamCounts})});continue;}
      // The laser fires once. Its ordinary shot guides rocket one. Following
      // rockets test aim again, without more laser damage or power expenditure.
      for(let i=0;i<part.shotCount;i++) {
        const index=start+i;
        const sweep=index?await strike(guide,1,state,{sweep:true,offset:index}):null;
        const aim=sweep?.attacks[0];
        const rolled=await strike(part,1,state,{beam:aim?.hit??beam,foamCounts});
        groups.push({shot:part,aim,rolled,signal:sweep?.hits[0],sweepPath:index?guide.beamPath:null});
      }
    }
    return {groups};
  }
  if(shot.type==="bomb")return rollBomb(shot,roll,rollDeviation);
  if(["fixed","line","flare"].includes(shot.type))return {};
  // A guided missile is not rolled for at firing. A jammer on its target has its die now (Compendium 1990 p. 90).
  // Radar-proof armor has its die too, unless the jammer already hides the target (p. 50). It is one search a vehicle:
  // missiles linked to fire together at one target share it (`searches`: target to die).
  if(shot.launch) {
    const jam=shot.launch.jammed?(await roll("1d6")).total:null;
    if(!shot.launch.search||jam!==null&&jammerBlocks(jam))return {jam,search:null};
    const sought=shot.target.actor.uuid;if(!searches.has(sought))searches.set(sought,(await roll("1d6")).total);
    return {jam,search:searches.get(sought)};
  }
  if(shot.type==="drop") {
    // A bursting smoke bomb's roll decides whether its charge mixes (Compendium 1990 p. 79). Nothing is rolled for one that lays no cloud.
    const mix=isCloudBomb(shot.key.weapon.system)&&!shot.airborne&&!(shot.effect&&!shot.effect.effective)?(await roll("2d6")).total:null;
    if(mix!==null)return {port:"",portDamage:0,mix,...(shot.inWater?await (async()=>{const die=(await roll("1d6")).total;if(!waterPortFlooded(die))return {port:`; port roll ${die}: no water backs up`};const result=await roll(WATER_PORT_DAMAGE),portDamage=Math.max(0,result.total);return {port:`; port roll ${die}: water backs up, ${rollReport(WATER_PORT_DAMAGE,result)}, ${portDamage} damage to the weapon`,portDamage};})():{})};
    if(!shot.inWater)return {port:"",portDamage:0};
    const die=(await roll("1d6")).total;
    if(!waterPortFlooded(die))return {port:`; port roll ${die}: no water backs up`,portDamage:0};
    const result=await roll(WATER_PORT_DAMAGE),portDamage=Math.max(0,result.total);
    return {port:`; port roll ${die}: water backs up, ${rollReport(WATER_PORT_DAMAGE,result)}, ${portDamage} damage to the weapon`,portDamage};
  }
  const rolled=await strike(shot,shot.shotCount,state,{beam,offset,foamCounts});
  // Keep a rocket's place in the salvo if it passes the first target. A side hit stops it.
  const missed=rolled.attacks.flatMap((attack,index)=>!attack.hit&&attack.pod!=="side"?[offset+index]:[]);
  if(shot.missPlan)for(const index of missed){
    const effect=await resolveMiss(shot.missPlan,roll,damageFormula(shot.key.weapon.system),{
      scene:shot.source.parent,radius:shot.radius,state,burstHits,half:explosiveRound(shot.key.weapon.system),hits:rolled.hits,reports:rolled.burstReports});
    (rolled.structures??=[]).push(effect);
  }
  // A guided rocket that misses is lost: it is too inaccurate to hit anything else.
  return missed.length&&shot.carry?.type==="aimed"&&!guidedRocket(shot.key.weapon.system)&&shot.key.weapon.system.targetingLaser!==true?{...rolled,carried:await strike(shot.carry,missed.length,state,{indices:missed,foamCounts})}:rolled;
}

// `count` attacks on one target, with their damage.
async function strike(shot,count,state,{beam=false,indices,offset=0,sweep=false,foamCounts=new Map()}={}) {
  // The weapon as planned: its key's record, not the live item.
  const {key:{weapon:{system:fitted}},payload,energy,source,ground,targetActor,pedestrian,targetingSidecar,sidecarSplit,trikeTopAutoTurret,topPod,turretPlace:aimedPlace,aimedFace,lightTarget,rackTarget,stationTarget,carrierTarget,rider,tire,side,range,arc,radius,obscured,hotObscured=0,modifiers,travelHeading,burstPoint,bystanders,cycleTarget=false}=shot;
  const flungMine=Boolean(thrownMine(fitted))&&!ground,data=flungMine?thrownAtVehicle(fitted,{tire:tire!==undefined}):fitted;
  const structures=[],attacks=[];let damage=0,harmless=0;const hits=[],burstReports=[],soft=softOnly(data);
  // A guided rocket rolls two dice with no modifiers when the beam is on the target, and cannot hit without it.
  const guided=guidedRocket(data);
  const targetLimpetBonus=guided&&!ground&&!pedestrian?limpetBonus(state,targetActor,{scene:source.parent.id,level:levelOf(source)}):0;
  for(let i=0;i<count;i++) {
    const index=indices?.[i]??offset+i;
    const adjusted=(sweep||data.variablePod)&&index?{...modifiers,salvo:-index}:modifiers;
    attacks.push(guided?guidedAttack({beam,dice:beam?(await roll("2d6")).total:null,inArc:arc,range,maxRange:data.maxRange,bonus:targetLimpetBonus}):attackResult({dice:(await roll("2d6")).total,toHit:shot.samToHit??data.toHit,modifiers:adjusted,inArc:arc,range,maxRange:data.maxRange}));
  }
  // Mines that hit a vehicle go off on a 1 or 2; otherwise the shot counts as a miss (Compendium 1990 p. 77).
  if(flungMine)for(const attack of attacks)if(attack.hit){attack.mineDie=(await roll("1d6")).total;attack.hit=mineGoesOff(attack.mineDie);}
  // Beacon mines a guided rocket passes may draw it off (Compendium 1990 p. 80): one die for each field it passes, in
  // order; on a 1 or 2 it hits those mines, not its target. Rockets of one volley fly together: each is rolled against
  // every field that was live when the volley was aimed.
  const beaconHits=[];
  if(guided&&beam&&!ground)for(const attack of attacks)for(const beacon of shot.beacons??[]) {
    const drawn=(await roll("1d6")).total;if(!beaconDiverts(drawn))continue;
    const result=await roll(damageFormula(data));attack.hit=false;attack.diverted=true;beaconHits.push({...beacon,die:drawn,amount:Math.max(0,result.total),dice:result.dice});
    // A rocket with a burst bursts at the field it hit, on the people on foot the burst reaches there.
    if(radius){const burst=await burstHits(source.parent,{x:beacon.x,y:beacon.y},radius,state,{levels:beacon.levels});hits.push(...burst.hits);burstReports.push(...burst.reports.map(text=>`at the beacon mines, ${text}`));}
    break;
  }
  if(guided&&beam&&!ground)for(const attack of attacks) {
    if(attack.diverted)continue;
    const check=await guidedShotLimpet(state,{scene:source.parent,level:levelOf(source),tokenPose,beam:true,from:shot.muzzle,to:shot.impact,firingVehicleUuid:source.actor?.uuid??null,targetVehicleUuid:!pedestrian?targetActor:null,roll});
    if(!check.diverted)continue;
    const dRange=Math.hypot(check.diverted.pose.x-shot.muzzle.x,check.diverted.pose.y-shot.muzzle.y);
    Object.assign(attack,guidedAttack({beam:true,dice:attack.dice,inArc:true,range:dRange,maxRange:data.maxRange,bonus:LIMPET_BEACON_BONUS}),{limpetDiverted:{token:check.diverted.token,note:check.note}});
  }
  // A burst weapon aimed at the ground (Classic p. 27; issue #574). A hit bursts on the square, reaching those planned
  // with the shot. A miss strays by the grenade tables, as projected spikes do, and bursts where it comes down, or
  // against the first wall, vehicle or person on foot in its way. A shot past the weapon's range reaches nothing.
  if(ground&&shot.groundBurst) {
    const strays=[];
    for(const attack of attacks) {
      if(attack.hit){const burst=await burstHits(source.parent,burstPoint,radius,state,{victims:bystanders});hits.push(...burst.hits);burstReports.push(...burst.reports);continue;}
      if(range>(data.maxRange??Infinity))continue;
      const strayed=await rollDeviation(roll,groundShotDeviation({total:attack.total,required:attack.required})),landing=grenadeLanding(shot.muzzle,shot.point,strayed.offset);
      const stop=strayStop(shot,landing,state),at=stop?.point??{x:landing.x,y:landing.y};
      const burst=await burstHits(source.parent,at,radius,state,{ground:counterElevation(source)});
      hits.push(...burst.hits);
      strays.push({x:at.x,y:at.y,text:strayed.text,stop:stop?.what??"",off:offScene(source,at),reports:burst.reports});
    }
    return {attacks,hits,damage,burstReports,strays};
  }
  // Projected spikes that miss their square land astray, as a grenade does (Classic p. 27). Bags of oil or paint and
  // thrown mines have their own rule for a miss: nothing is laid. A shot past the weapon's range reaches nothing.
  if(ground&&data.kind==="projectedSpikes"&&range<=(data.maxRange??Infinity)&&attacks.length&&attacks.every(attack=>!attack.hit)) {
    const [{total,required}]=attacks,strayed=await rollDeviation(roll,groundShotDeviation({total,required}));
    return {attacks,hits,damage,burstReports,strayed:{...grenadeLanding(shot.muzzle,shot.point,strayed.offset),text:strayed.text}};
  }
  // Designators and damaging beams must agree on which part was aimed at.
  const contact=pod=>({...shot.mountHit,side:payload.targetType==="turret"||trikeTopAutoTurret?aimedFace??"top":side,tire,wheelDamage:tire!==undefined,turret:(payload.targetType==="turret"&&!topPod)||trikeTopAutoTurret,
    ...((aimedPlace===BACK_TURRET||SIDE_POSITIONS.includes(aimedPlace))&&payload.targetType==="turret"&&!topPod?{turretPlace:aimedPlace}:{}),
    ...(payload.targetType==="bedBox"?{bedBox:true}:{}),
    ...(lightTarget?{searchlight:lightTarget.id}:{}),
    ...(shot.aimedFoil?{foil:shot.aimedFoil.id}:{}),
    ...(shot.chuteTarget?{chute:shot.chuteTarget.id,chuteArea:areaEffectWeapon(data)}:{}),
    ...(rackTarget?{rack:rackTarget.id,rackToken:shot.target.uuid}:{}),
    ...(stationTarget?{station:stationTarget.id,...(payload.targetType==="solarPanel"?{panel:true}:{})}:{}),
    ...(carrierTarget?{carrier:carrierTarget.id}:{}),
    ...(rider?{rider:true}:{}),
    ...(pod||topPod?{pod:true}:{})});
  // A shot aimed at a pod: a hit strikes the pod, a miss by one or two strikes that side (Compendium 1990 p. 83).
  const podAim=payload.targetType==="pod"&&!ground;
  if(podAim)for(const attack of attacks)attack.pod=guided?(attack.hit?"pod":"miss"):podAimOutcome(attack,arc&&range<=(data.maxRange??Infinity));
  // Designators and later sweeps of a guiding laser only light the target.
  if((sweep||data.targetingLaser===true)&&!ground) {
    // A near miss can signal the side without granting a lock on the aimed pod.
    const direct=attacks.find(attack=>attack.hit);
    const lit=Boolean(direct)||attacks.some(attack=>attack.pod==="side"),vehicle=shot.target?.actor;
    // A designator has no damage packet. Queue its signal only when a sensor
    // can use it, without sending a zero-point attack through the damage rules.
    if(lit&&vehicle?.type==="vehicle"&&!pedestrian&&vehicle.items.contents.some(laserWeb)) {
      const items=vehicle.items.contents;
      let hit={...contact(direct?.pod==="pod"),laser:true,sidecar:targetingSidecar};
      if(wiredContact(vehicle.system,items,hit)&&
        (!sidecarSplit||wholeCycleSidecarSplit((await roll("1d6")).total)!=="sidecar")) {
        const wheel=exposedWheel(vehicle.system,hit);
        if(wheel&&wheel.struck((await roll("2d6")).total))hit=wheel.hit;
        if(cycleSideBeam(vehicle.system,hit)) {
          const {loc}=await rollCycleSide(vehicle,roll);
          if(loc.kind==="tire")hit={...hit,wheelDamage:true,tire:await randomIndex(vehicle.system.tires.length)};
        }
        const contacts=beamContacts(vehicle.system,items,hit);
        const checks=lightChecks(vehicle.system,items,hit,contacts);
        let i=0;
        while(checks[i]&&!checks[i]((await roll("1d6")).total))i++;
        const webLocation=contacts[i];
        if(webLocation&&hasWebResponse(vehicle.system,items,webLocation))
          hits.push({actorUuid:targetActor,side,laser:true,webLight:true,webLocation,amount:0});
      }
    }
    return {attacks,hits,damage,burstReports,lit};
  }
  // A training round's hit rolls and queues nothing.
  if(trainingRound(data)&&!ground)return {attacks,hits,damage,burstReports,training:attacks.some(attack=>attack.hit)};
  // A bag of oil or paint that hits a vehicle does no damage: it coats the facing it strikes (Compendium 1990 p. 77).
  if(groundFieldOf(data)&&!ground) {
    const struck=attacks.some(attack=>attack.hit),coat=struck?coatFor(groundFieldOf(data),side,state.turn):null;
    if(coat)hits.push({actorUuid:targetActor,amount:0,coat:{...coat,field:groundFieldOf(data),...(glowBag(data)?{glow:true}:{})},cause:groundFieldOf(data)==="paint"?"paint bag":"oil bag"});
    return {attacks,hits,damage,burstReports,bag:struck};
  }
  // Foam rockets (Catalog from Hell pp. 31-32): no damage; hit vehicles are blinded like a paint cloud and burning vehicles roll 1d6 (1, +1 per extra hit, max 1-5) to extinguish.
  if(isFoamRocket(data)) {
    const foamHits=attacks.filter(attack=>attack.hit).length;
    if(!ground&&foamHits>0&&!pedestrian&&shot.target?.actor?.type==="vehicle") {
      const targetVeh=shot.target.actor,paintProtected=paintWindshieldFitted(targetVeh.items.contents);
      const foam=paintProtected?{}:{foamedUntil:state.turn+3};
      const extRolls=[];
      let nextPrior=null;
      if(vehicleAlight(targetVeh.system)) {
        const tracked=foamCounts.get(targetVeh.uuid);
        if(tracked?.extinguished) {
          nextPrior=0;
        } else {
          let prior=tracked?tracked.prior:Number(state.foamHits?.[targetVeh.uuid]??0);
          for(let i=0;i<foamHits;i++) {
            const r=await roll("1d6"),check=foamExtinguishRoll({roll:r.total,priorHits:prior});
            extRolls.push({...check,dice:r.dice});
            if(check.extinguished){foam.extinguish=true;prior=0;break;}
            prior++;
          }
          nextPrior=prior;
          foamCounts.set(targetVeh.uuid,{prior,extinguished:Boolean(foam.extinguish)});
        }
      }
      if(foam.extinguish||foam.foamedUntil!==undefined)hits.push({actorUuid:targetActor,amount:0,foam,cause:"foam rocket"});
      return {attacks,hits,damage:0,burstReports,foamHits,paintProtected,extRolls,foamTargetUuid:targetVeh.uuid,foamNextPrior:nextPrior};
    }
    return {attacks,hits,damage:0,burstReports,foamHits};
  }
  for(const attack of attacks)if((attack.hit||attack.pod==="side")&&!ground) {
    if(attack.limpetDiverted) {
      const divTok=attack.limpetDiverted.token,divVeh=divTok.actor,divPose=tokenPose(divTok).pose;
      const result=await roll(damageFormula(data)),amount=result.total;
      damage+=amount;
      const divSide=facing(divPose,shot.muzzle,counterDimensions(divVeh.system.design.body));
      hits.push({actorUuid:divVeh.uuid,weapon:true,side:divSide,amount,dice:result.dice,burst:data.burst,...(plantShorting(data)?{plantShort:true}:{}),fireModifier:data.fireModifier,burnDuration:data.burnDuration,fireproofLess:data.fireproofLess??0,metalLossFrom:metalLossThreshold(data),travelHeading:travelHeadingOf(divPose,divVeh.system.speed)});
      if(radius){const burst=await burstHits(source.parent,divPose,radius,state,{half:explosiveRound(data)});hits.push(...burst.hits);burstReports.push(...burst.reports.map(text=>`at ${divVeh.name}, ${text}`));}
      continue;
    }
    const result=await roll(damageFormula(data));
    const beamDamage=energy?beamThroughCloud({distance:obscured,infrared:data.infrared,hotSmokeDistance:hotObscured,damage:result.total,dice:result.dice.length,bonusLoss:cloudBonusLoss(data)}).damage:result.total;
    const underwater=energy&&worldPublications().has("compendium-2e-1990")&&!data.naval?.blueGreen&&["diving","underwater"].includes(shot.target?.actor?.system.waterExposure?.mode);
    const rolledAmount=underwater?beamThroughCloud({distance:range,infrared:true,damage:beamDamage,
      dice:result.dice.length,bonusLoss:cloudBonusLoss(data)}).damage:beamDamage;
    let penetrating=rolledAmount;
    if(shot.opening){
      const split=openingHit(rolledAmount,shot.opening.dp,attack.total-attack.required);
      structures.push({wall:shot.opening,amount:split.wall,note:"Opening hit, "+split.person+" through to the pedestrian"});
      penetrating=split.person;
    }
    if(shot.object?.aim){
      const critical=!flungMine&&deluxe(state)&&isCritical(attack,data);
      if(critical)attack.critical="double";
      structures.push({wall:shot.object,amount:rolledAmount,critical});
    }
    const baseAmount=pedestrian?((shot.opening||underwater)&&!penetrating?0:onFootDamage(Math.max(1,penetrating),data)):rolledAmount;
    const amount=data.personal&&!pedestrian&&tire===undefined&&data.vehicleEffect==="half"?Math.floor(baseAmount/2):baseAmount;
    let hitSidecar=targetingSidecar;
    if(sidecarSplit) {
      hitSidecar=wholeCycleSidecarSplit((await roll("1d6")).total)==="sidecar";
    }
    // A weapon that harms only people and tires does nothing to armor or any other part (Compendium 1990 p. 76).
    if(soft&&softReach({pedestrian,tire:tire!==undefined,cycle:cycleTarget&&["front","rear","left","right"].includes(side),sidecar:hitSidecar,part:Boolean(shot.mountHit?.pintle)||Boolean(lightTarget)||Boolean(rackTarget)||Boolean(stationTarget)||Boolean(carrierTarget)||Boolean(topPod)||trikeTopAutoTurret||payload.targetType==="turret"||payload.targetType==="bedBox"||attack.pod==="pod"})==="none"){harmless++;continue;}
    // Critical hits (Deluxe 1985 p. 18, a world option): decided by the armor the target has there now.
    const critical=!shot.object&&attack.hit&&!flungMine&&!(soft&&!pedestrian&&!rider&&tire===undefined)&&isCritical(attack,data);
    if(shot.object?.aim&&attack.critical)damage+=structuralCriticalDamage(rolledAmount,{kind:shot.object.aim,critical:true,...edition(state)});
    else if(shot.object||shot.opening&&amount<=0)damage+=amount;
    else {
      const plainHit={actorUuid:targetActor,weapon:true,...(data.personal?{handWeapon:true,antiVehicle:data.vehicleEffect==="full"||data.vehicleEffect==="half"}:{}),...(soft?{softOnly:true}:{}),...(pedestrian&&!roofPerson(payload.targetType)&&hitFromFront(tokenPose(shot.target).pose,tokenPose(source).pose)?{fromFront:true}:{}),...contact(attack.pod==="pod"),sidecar:hitSidecar,amount,dice:result.dice,laser:energy,flamethrower:data.kind==="flame",burst:data.burst,...(plantShorting(data)?{plantShort:true}:{}),...(data.napalm?{napalm:true}:{}),fireModifier:data.fireModifier,burnDuration:data.burnDuration,fireproofLess:data.fireproofLess??0,metalLossFrom:metalLossThreshold(data),travelHeading};
      const hit=critical?await withCritical(plainHit,state,rider?game.actors.get(rider.id??rider)??null:null):plainHit;
      // A person's weapon fired from a vehicle follows the hand weapons' rule against another vehicle's body.
      if(hit.critical&&data.personal&&!pedestrian&&!rider&&tire===undefined)hit.amount=handCriticalDamage({rolled:rolledAmount,effect:hit.critical,vehicleEffect:data.vehicleEffect??"none"});
      if(hit.critical)attack.critical=hit.critical;
      damage+=hit.amount;hits.push(hit);
    }
    if(radius){const burst=await burstHits(source.parent,burstPoint,radius,state,{victims:bystanders,half:explosiveRound(data)});hits.push(...burst.hits);burstReports.push(...burst.reports);}
  }
  // Keep the burst with its rocket, including when a pod splits its targets.
  if(guided&&beam&&shot.target?.actor?.type==="vehicle"&&shot.target.actor.items.contents.some(laserWeb))
    for(const hit of hits)hit.guidedTarget=targetActor;
  if(data.rocketPod){const direct=hits.filter(hit=>!hit.personalBurst);direct.forEach((hit,index)=>{hit.controlAmount=index===direct.length-1?damage:0;});}
  return {attacks,hits,damage,burstReports,...(structures.length?{structures}:{}),...(harmless?{harmless}:{}),...(beaconHits.length?{beacons:beaconHits}:{})};
}

// What a shot writes and reports, from its aim and its dice.
function resolveShot(actor,shot,rolled,state,rounds=shot.shotCount) {
  if(shot.salvoShots) {
    // Plain pod rockets leave no fields or flights. Only the first part owns
    // the shared expenditure. Each part contributes its hits and beacon effects.
    const parts=rolled.groups.map(({shot:part,rolled:roll},i)=>resolveShot(actor,part,roll,state,i?0:rounds));
    const first=parts[0];
    if(shot.salvoShots.length>1)Object.assign(first.patch,{"system.lastTarget":"","system.sustained":0});
    // Keep the light separate from the damage report, including when the rocket misses.
    const hits=parts.flatMap((part,i)=>{
      const {signal,sweepPath}=rolled.groups[i];
      const group=signal?[signal,...part.hits]:part.hits;
      if(sweepPath)for(const hit of group)hit.sweepPath=sweepPath;
      return group;
    });
    return {...first,hits,beacons:parts.flatMap(part=>part.beacons??[]),
      report:status=>parts.map((part,i)=>{
        const {aim}=rolled.groups[i];
        return (aim?`Guiding laser: ${attackText([aim])}. `:"")+part.report(status);
      }).join(" ")};
  }
  const weapon=shot.weapon,data=firedData(weapon.system,shot.round,()=>weapon.system);
  if(shot.type==="drop")return resolveDrop(actor,shot,rolled,state);
  // A missile in flight left its launcher when it was fired: nothing is taken from the weapon when it arrives.
  const energy=data.kind==="laser",spent=shot.missile?{}:{...(energy||shot.sharedFeed||rounds===0?{}:ammoUpdate(weapon.system,shot.round,data.variablePod?rounds:1)),...(data.rocketPod?{"system.rockets":0}:{}),"system.lastFired":turnKey(state),...blownPatch(weapon.system)},cost=shot.missile?0:weaponPower(data);
  if(shot.launch) {
    const {target,launch}=shot,name=target.name??target.actor.name,blocked=rolled.jam!==null&&jammerBlocks(rolled.jam);
    const jam=rolled.jam===null?"":` ${name}'s radar jammer: 1d6 ${rolled.jam}, ${blocked?"the missile's radar finds nothing":"the radar holds"}.`;
    // Blocked, the missile stays on its launcher; the attempt is this turn's shot for the weapon and its firer.
    if(blocked)return {weapon,patch:{"system.lastFired":turnKey(state)},cost:0,hits:[],fields:[],report:()=>`${actor.name}, ${weapon.name} → ${name}:${jam} It is not fired; the firing action is used.`};
    const search=rolled.search==null?null:radarSearch(rolled.search,actor,target.actor,state),contact=search?{target:target.actor.uuid,found:search.found}:null,sought=search?` ${name}: ${search.text}.`:"";
    if(search&&!search.found)return {weapon,patch:{"system.lastFired":turnKey(state)},cost:0,hits:[],fields:[],contact,report:()=>`${actor.name}, ${weapon.name} → ${name}:${jam}${sought} The missile is not fired; the firing action is used.`};
    const flight={id:foundry.utils.randomID(),actor:actor.uuid,weapon:weapon.id,name:weapon.name,kind:launch.kind,target:target.uuid,source:shot.source.uuid,pose:launch.pose,firer:launch.firer,penalty:launch.penalty,bonus:launch.bonus,radius:launch.radius,flown:0,launched:{turn:state.turn,phase:state.phase}};
    const heard=launch.detector?" "+radarWarning(name,shot,"a missile's homing radar"):"";
    return {weapon,patch:{...spent,"system.lastTarget":"","system.sustained":0},cost:0,hits:[],fields:[],flight,contact,report:()=>`${actor.name}, ${weapon.name} → ${name}: the missile is away.${jam}${sought} It flies ${missileSpeed(edition(state))} inches at the end of each phase and is rolled for when it reaches its target${launch.penalty?` (${launch.penalty} for a target this near)`:""}.${heard}`};
  }
  if(shot.type==="bomb")return {weapon,patch:spent,cost,hits:rolled.hits,fields:[],report:()=>actor.name+", "+weapon.name+" "+rolled.report};
  if(shot.type==="fixed")return {weapon,patch:{...spent,"system.lastTarget":"","system.sustained":0},cost,hits:[],fields:shot.smoke?[flameSmokeField(shot.source,shot.smoke,state)]:[],report:({placed})=>`${actor.name}, ${weapon.name}: unaimed shot spent; ${shot.reason}.${shot.smoke?flameSmokeText(placed):""}`};
  if(shot.type==="flare"&&shot.whole) {
    // A small marker over the firer carries the shell's record; it goes when the encounter does.
    const {source,scale,point}=shot,size=scale;
    const fields=[{scene:source.parent,name:"illumination shell",at:point,data:{x:point.x*scale-size/2,y:point.y*scale-size/2,rotation:0,shape:{type:"e",width:size,height:size},fillType:1,fillColor:"#f5e7a1",fillAlpha:0.4,strokeWidth:2,strokeColor:"#f5e7a1",...fieldLevelData(levelOf(source)),flags:{[ID]:{flare:areaLightRecord(point,state)}}}}];
    return {weapon,patch:{...spent,"system.lastTarget":"","system.sustained":0},cost,hits:[],fields,report:({placed})=>`${actor.name}, ${weapon.name}: illumination shell fired; ${placed?`it lights the whole play area for the rest of the encounter${state.nightCombat===true?"":" (it is daylight: nothing changes)"}`:"its light could not be marked on the scene, so it lights nothing"}.`};
  }
  if(shot.type==="flare") {
    // A marker circle that carries the flare's record; it is removed when the flare goes out.
    const {source,scale,point}=shot,size=FLARE_RADIUS*2*scale;
    const fields=[{scene:source.parent,name:"flare light",at:point,data:{x:point.x*scale-size/2,y:point.y*scale-size/2,rotation:0,shape:{type:"e",width:size,height:size},fillType:1,fillColor:"#f5e7a1",fillAlpha:0.1,strokeWidth:2,strokeColor:"#f5e7a1",...fieldLevelData(levelOf(source)),flags:{[ID]:{flare:flareRecord(point,state,edition(state))}}}}];
    return {weapon,patch:{...spent,"system.lastTarget":"","system.sustained":0},cost,hits:[],fields,report:({placed})=>`${actor.name}, ${weapon.name}: flare fired for light at (${Number(point.x.toFixed(3))}, ${Number(point.y.toFixed(3))}); ${placed?`it lights ${FLARE_RADIUS} inches around that point for five turns`:"its light could not be marked on the scene, so it lights nothing"}.`};
  }
  if(shot.type==="line") {
    // One ordinary smoke, hot smoke, tear gas, paint or chaff field for each counter of the line, end to end from the vehicle's side.
    const {source,scale,laid,fieldKind,fieldLoad:lineLoad=""}=shot,name=lineLoad==="hotSmoke"?"hot smoke":roadNames[fieldKind],wide=(laid.width??SMOKE_COUNTER_WIDTH)*scale,long=SMOKE_COUNTER_LENGTH*scale;
    const fields=laid.counters.map(center=>({scene:source.parent,name:`${name} field`,at:center,data:{x:center.x*scale-wide/2,y:center.y*scale-long/2,rotation:laid.bearing,shape:{type:"r",width:wide,height:long},fillType:1,fillColor:{chaff:"#dfe3e8",irritant:"#9aa86b",paint:"#c9a34b",flameCloud:"#c9a34b"}[fieldKind]??"#737b89",fillAlpha:0.4,strokeWidth:2,...fieldLevelData(levelOf(source)),flags:{[ID]:{hazard:hazardState({kind:fieldKind,...(lineLoad?{load:lineLoad}:{}),...(laid.range?{distanceRocket:true}:{}),...hazardTiming(fieldKind,state),created:state.turn,checked:[]},state)}}}}));
    return {weapon,patch:{...spent,"system.lastTarget":"","system.sustained":0},cost,hits:[],fields,report:({placed})=>laid.range?`${actor.name}, ${weapon.name}: ${name} cloud at ${laid.range} inches${placed?" placed":" could not be placed"}.`:`${actor.name}, ${weapon.name}: ${name} line of ${fields.length} ${fields.length===1?"counter":"counters"} from its side${placed?" placed":"; not every counter could be placed"}.`};
  }
  const {attacks,damage,burstReports,training=false,lit,carried=null}=rolled,own=rolled.hits,hits=[...own,...(carried?.hits??[])],{automatic,ground,target,source,point,modifiers}=shot,scale=tokenPose(source).scale;
  if(tuningLaser(weapon)&&(lit||attacks.some(attack=>attack.hit))&&!ground&&target?.uuid)
    spent["system.naval.beam"]={turn:turnKey(state),target:target.uuid};
  let message=data.commLaser&&lit&&(shot.payload.targetType??"body")==="body"&&!shot.targetingSidecar?
    communicationReport(actor,target.actor,shot.side):"";
  const bagField=groundFieldOf(data),bagHit=attacks.some(attack=>attack.hit);
  if(isTankGun(data)&&shot.radius&&bagHit&&!training)message+=` ${shot.radius}-inch burst radius.`;
  if(shot.object) {
    const object=shot.object,fields=shot.smoke?[flameSmokeField(source,shot.smoke,state)]:[];
    const obstacle=object.kind==="fixedObstacle"&&damage>0?{scene:source.parent,object,damage}:null;
    // A radar-guided missile damaged in flight is gone.
    if(object.missile) {
      const struck=bagHit&&!training&&damage>0?object.missile:null;
      return {weapon,patch:{...spent,"system.lastTarget":"","system.sustained":0},cost,hits,fields,struck,
        report:({queued,immediate=false})=>`${actor.name}, ${weapon.name} → ${object.name}: ${attackText(attacks)}; modifiers ${JSON.stringify(modifiers)}; ${struck?"it is destroyed in flight":bagHit?training?"training round":"no damage":"miss"}${hits.length?`; ${burstReports.join("; ")}; ${queueStatus(hits,queued,immediate)}`:""}.`};
    }
    const beacons=object.beacon&&damage>0?[{...object.beacon,amount:damage}]:[];
    const effect=training?"training round":lit?"target lit":!bagHit?"miss":obstacle||object.aim||beacons.length?`${damage} damage`:"no damage to the counter";
    const aimed=!automatic&&object.aim;
    return {weapon,patch:{...spent,"system.lastTarget":aimed?object.uuid:"","system.sustained":aimed?nextSustained(shot.sustained,weapon.system):0},cost,hits,fields,obstacle,beacons,
      report:({queued,placed,immediate=false})=>`${actor.name}, ${weapon.name} → ${object.name}: ${attackText(attacks)}; modifiers ${JSON.stringify(modifiers)}; ${effect}${hits.length?`; ${burstReports.join("; ")}; ${queueStatus(hits,queued,immediate)}`:""}.${shot.smoke?flameSmokeText(placed):""}`};
  }
  // A burst weapon aimed at the ground leaves nothing on the scene: its burst's hits are queued (issue #574).
  if(shot.groundBurst) {
    const at=point=>`(${Number(point.x.toFixed(3))}, ${Number(point.y.toFixed(3))})`,bursts=reports=>reports.length?reports.join("; "):"nobody on foot is in reach";
    const parts=[];
    if(attacks.some(attack=>attack.hit))parts.push(`it bursts on the square: ${bursts(burstReports)}`);
    for(const stray of rolled.strays??[])parts.push(`${stray.text} quarter-inch squares; ${stray.stop?`it goes off against ${stray.stop} at ${at(stray)}`:`it comes down at ${at(stray)}${stray.off?", off the scene,":""}`} and bursts: ${bursts(stray.reports)}`);
    if(!parts.length)parts.push("it is out of range and reaches nothing");
    return {weapon,patch:{...spent,"system.lastTarget":"","system.sustained":0},cost,hits,fields:[],report:({queued,immediate=false})=>`${actor.name}, ${weapon.name} → ${target.name}: ${attackText(attacks)}; modifiers ${JSON.stringify(modifiers)}; ${parts.join("; ")}${hits.length?`; ${queueStatus(hits,queued,immediate)}`:""}.`};
  }
  if(isFoamRocket(data)) {
    const foamHits=rolled.foamHits??0,size=foamFieldSize(data),at=ground?point:{x:shot.second.x,y:shot.second.y};
    const wide=size.width*scale,long=size.length*scale,rotation=ground?0:shot.second.rotation;
    const fields=foamHits>0?[{scene:source.parent,name:"foam field",at,foamEffect:{cause:"foam rocket",count:foamHits,handledVehicle:rolled.foamTargetUuid??null},data:{x:at.x*scale-wide/2,y:at.y*scale-long/2,rotation,shape:{type:"r",width:wide,height:long},fillType:1,fillColor:"#e6eef2",fillAlpha:0.45,strokeWidth:2,...fieldLevelData(levelOf(ground?source:target)),flags:{[ID]:{hazard:hazardState({kind:FOAM_KIND,created:state.turn,checked:[]},state)}}}}]:[];
    const foamHitsUpdate=rolled.foamTargetUuid&&rolled.foamNextPrior!==null&&rolled.foamNextPrior!==undefined?{uuid:rolled.foamTargetUuid,count:rolled.foamNextPrior}:null;
    const extText=rolled.extRolls?.length?`; fire extinguish ${rolled.extRolls.map(e=>`1d6 [${e.dice.join(", ")}] = ${e.roll} vs 1–${e.threshold} (${e.extinguished?"out":"burns on"})`).join(", ")}`:"";
    return {weapon,patch:shot.missile?{"system.lastTarget":""}:{...spent,"system.lastTarget":automatic||ground?"":target.uuid,"system.sustained":automatic||ground?0:nextSustained(shot.sustained,weapon.system)},cost:shot.missile?0:cost,hits,fields,beacons:rolled.beacons??[],...(foamHitsUpdate?{foamHitsUpdate}:{}),report:({queued,placed,immediate=false})=>`${actor.name}, ${weapon.name} → ${target.name??target.actor.name}: ${attackText(attacks)}${attacks.length&&attacks.every(attack=>attack.guided)?"":`; modifiers ${JSON.stringify(modifiers)}`}; ${foamHits>0?`${size.width} by ${size.length} inch foam counter ${placed?"placed":"could not be placed"}${rolled.foamTargetUuid?(rolled.paintProtected?"; paint-proof windshield prevents blinding":`; windows foamed through turn ${state.turn+3} (${queueStatus(own,queued,immediate)})`):""}${extText}.`:"miss; no foam counter placed."}`};
  }
  if(bagField&&bagHit) {
    // On the ground: a square field centred on the point (1"x1", or 1/2"x1/2" for sand). On a vehicle: the usual counter under it, except sand which has no effect.
    const kind=ground?bagField:underFieldKind(bagField);
    if(!kind) {
      return {weapon,patch:{...spent,"system.lastTarget":automatic?"":target.uuid,"system.sustained":automatic?0:nextSustained(shot.sustained,weapon.system)},cost,hits,fields:[],report:()=>`${actor.name}, ${weapon.name} → ${target.name??target.actor.name}: ${attackText(attacks)}; modifiers ${JSON.stringify(modifiers)}; sand has no effect on a vehicle.`};
    }
    const size=groundFieldSize(kind),under=ground?null:shot.second,at=ground?point:{x:under.x,y:under.y},long=(ground?size:UNDER_FIELD.length)*scale,wide=(ground?size:UNDER_FIELD.width)*scale,name=roadNames[kind];
    const fields=[{scene:source.parent,name:`${name} field`,at,data:{x:at.x*scale-wide/2,y:at.y*scale-long/2,rotation:ground?0:under.rotation,shape:{type:"r",width:wide,height:long},fillType:1,fillColor:{paint:"#c9a34b",oil:"#292535",burningOil:"#292535",ice:"#bfe3f2",sand:"#d6c598"}[kind],fillAlpha:0.4,strokeWidth:2,...fieldLevelData(levelOf(ground?source:target)),flags:{[ID]:{hazard:hazardState({kind,...(glowBag(data)?{load:"glow"}:{}),...hazardTiming(kind,state),created:state.turn,checked:[]},state)}}}}];
    const coat=own.find(hit=>hit.coat)?.coat;
    return {weapon,patch:{...spent,"system.lastTarget":automatic||ground?"":target.uuid,"system.sustained":automatic||ground?0:nextSustained(shot.sustained,weapon.system)},cost,hits,fields,report:({queued,placed,immediate=false})=>`${actor.name}, ${weapon.name} → ${target.name??target.actor.name}: ${attackText(attacks)}; modifiers ${JSON.stringify(modifiers)}; ${ground?`a ${size} by ${size} inch ${name} field ${placed?"placed":"could not be placed"}.`:`${coat?`it is coated${coat.double?", heavily,":""} through turn ${coat.until} (${queueStatus(own,queued,immediate)}); `:""}a ${name} field ${placed?"is left":"could not be left"} under it.`}`};
  }
  // A thrown mine counter (Compendium 1990 p. 77) is laid like a projected spike counter: centred on the square, on a hit only.
  const thrown=thrownMine(data),counterSize=thrown?THROWN_MINE_SIZE:0.5,counterName=thrown==="improvedMine"?"improved mine counter":thrown?"mine counter":"spike counter";
  const strayed=rolled.strayed,stopped=strayed?strayRefusal(shot,strayed,state):"",at=strayed??point;
  const fields=ground&&!bagField&&!stopped&&(strayed||attacks.some(attack=>attack.hit))?[{scene:source.parent,name:counterName,at,data:{x:(at.x-counterSize/2)*scale,y:(at.y-counterSize/2)*scale,rotation:0,shape:{type:"r",width:scale*counterSize,height:scale*counterSize},fillType:1,fillColor:thrown?"#c34843":"#b9c0c7",fillAlpha:0.4,strokeWidth:2,...fieldLevelData(levelOf(source)),flags:{[ID]:{hazard:{kind:thrown||"spikes",...(thrown&&fieldLoad(thrown,data.fieldLoad)?{load:fieldLoad(thrown,data.fieldLoad)}:{}),created:state.turn,checked:[]}}}}}]:[];
  if(shot.smoke)fields.push(flameSmokeField(source,shot.smoke,state));
  // A missile reaching its target was paid for when it left: nothing more is spent and its launcher's turn is not used.
  return {weapon,patch:shot.missile?{"system.lastTarget":""}:{...spent,"system.lastTarget":automatic?"":target.uuid,"system.sustained":automatic?0:nextSustained(shot.sustained,weapon.system)},cost:shot.missile?0:cost,hits,fields,beacons:rolled.beacons??[],report:({queued,placed,immediate=false})=>`${actor.name}, ${weapon.name} → ${target.name??target.actor.name}: ${attackText(attacks)}${attacks.length&&attacks.every(attack=>attack.guided)?"":`; modifiers ${JSON.stringify(modifiers)}`}; ${strayed?`${strayed.text} quarter-inch squares; ${stopped?`no counter placed: ${stopped}`:`${counterName} ${placed?"placed":"not placed"} at (${Number(strayed.x.toFixed(3))}, ${Number(strayed.y.toFixed(3))})`}`:ground?(attacks.some(attack=>attack.hit)?(placed?`${counterName} placed`:`${counterName} not placed`):bagField?"the bag bursts on the way; nothing is laid":thrown?"the mines scatter too thinly to do anything; no counter placed":"no counter placed"):lit!==undefined?(lit?"the target is lit; no damage.":"no damage."):bagField?"the bag bursts on the way; nothing is laid.":damageText({damage,hits:own,burstReports,training,harmless:rolled.harmless??0},queued,immediate)}${message}${ground?".":""}${carriedText(shot,rolled,queued,immediate)}${beaconText(rolled.beacons)}${shot.smoke?flameSmokeText(placed):""}`};
}
// Why spikes that went astray leave no counter where they came down, or "": off the scene, or something solid is in the way.
function strayRefusal({source,muzzle},to,state) {
  const {scale,pose}=tokenPose(source),scene=source.parent,half=0.25,off=(value,size)=>value<half-1e-9||(size&&value>size/scale-half+1e-9);
  if(off(to.x,scene.width)||off(to.y,scene.height))return "it would lie off the scene";
  const range=Math.hypot(to.x-muzzle.x,to.y-muzzle.y);if(range<1e-6)return "";
  const from={x:muzzle.x*scale,y:muzzle.y*scale},end={x:to.x*scale,y:to.y*scale};
  if(arenaWallFireRefusal(wallsAt(source),from,end)||wallBlocksSight(wallsAt(source),from,end))return "a wall is in the way";
  try{requireOpenLine({source,ray:{...pose,...muzzle,rotation:lineHeading(muzzle,to)},range,state,poseOf:tokenPose});return "";}
  catch(error){if(!/blocks the firing line/.test(error.message))throw error;return "someone or something is in the way";}
}
// Whether a point lies off the counter's scene.
const offScene=(source,point)=>{const {scale}=tokenPose(source),scene=source.parent,off=(value,size)=>value<-1e-9||(size&&value>size/scale+1e-9);return Boolean(off(point.x,scene.width)||off(point.y,scene.height));};
// A burst that went astray is stopped by the first wall, vehicle or person on foot on its line from the weapon to
// where it would come down (issue #574). It goes off a hair short of that, on the firer's side: {point, what}. Null
// when nothing is in the way.
const STRAY_STOP_GAP=0.01;
function strayStop({source,muzzle},to,state) {
  const {scale,pose}=tokenPose(source),range=Math.hypot(to.x-muzzle.x,to.y-muzzle.y);
  if(range<1e-6)return null;
  const ray={...pose,x:muzzle.x,y:muzzle.y,rotation:lineHeading(muzzle,to)};
  let nearest=null;
  for(const other of source.parent.tokens.contents) {
    if(other.id===source.id)continue;
    const actor=other.actor,person=actor?.type==="driver"&&actor.system.onFoot!==false&&(state.participants??[]).includes(actor.uuid);
    if(actor?.type!=="vehicle"&&!person)continue;
    const distance=reachesCounter(ray,tokenPose(other));
    if(Number.isFinite(distance)&&distance<range&&(!nearest||distance<nearest.distance))nearest={distance,what:other.name||actor.name};
  }
  // The first wall along the line, found by halving: past it, every point is behind it too.
  const walls=wallsAt(source),at=distance=>({x:muzzle.x+(to.x-muzzle.x)*distance/range,y:muzzle.y+(to.y-muzzle.y)*distance/range}),px=point=>({x:point.x*scale,y:point.y*scale});
  const blocked=distance=>wallBlocksSight(walls,px(muzzle),px(at(distance)));
  const limit=nearest?.distance??range;
  if(limit>0&&blocked(limit)) {
    let low=0,high=limit;
    for(let step=0;step<32;step++){const middle=(low+high)/2;if(blocked(middle))high=middle;else low=middle;}
    nearest={distance:low,what:"a wall"};
  }
  return nearest?{point:at(Math.max(0,nearest.distance-STRAY_STOP_GAP)),what:nearest.what}:null;
}
const attackText=attacks=>attacks.map(attack=>(attack.critical?`${criticalText(attack.critical)}, `:"")+(attack.guided?(attack.beam?`${attack.limpetDiverted?`${attack.limpetDiverted.note}, `:""}guided, 2d6 ${attack.dice}${attack.modifiers?.limpetBeacon?` +${attack.modifiers.limpetBeacon} beacon`:""} vs ${attack.required}${attack.modifiers?.limpetBeacon?"":" with no modifiers"}: ${attack.diverted?"drawn off":attack.hit?"hit":"miss"}`:"guided, no guiding beam on the target: miss"):`2d6 ${attack.dice}, ${attack.modifiers?.salvo?`salvo ${attack.modifiers.salvo}, `:""}total ${attack.total} vs ${attack.required}: ${attack.pod==="pod"?"the pod is hit":attack.pod==="side"?"the pod is missed and the side is struck":attack.mineDie?`hit, mines 1d6 ${attack.mineDie}: ${attack.hit?"they go off":"they do not go off, a miss"}`:attack.hit?"hit":"miss"}`)).join("; ");
function damageText({damage,hits,burstReports,training,harmless=0},queued,immediate=false) {
  if(training)return "training round: the hit is marked and does nothing.";
  if(harmless&&!hits.length)return `no damage: ${SOFT_NOTHING}.`;
  const direct=hits.filter(hit=>!hit.personalBurst);
  const dice=direct.filter(hit=>hit.dice?.length).map(hit=>`[${hit.dice.join(", ")}]`);
  const rolls=dice.length?` Damage dice: ${dice.join("; ")}.`:"";
  const burst=burstReports.length?` ${burstReports.join("; ")}; ${queueStatus(hits.filter(hit=>hit.personalBurst),queued,immediate)}.`:"";
  return `${damage} damage ${queueStatus(direct,queued,immediate)}.${rolls}${burst}`;
}
// What became of the shot's misses, when the shooter let them carry on.
function carriedText({carry},{attacks,carried},queued,immediate=false) {
  if(!carry||attacks.every(attack=>attack.hit||attack.pod==="side"))return "";
  if(!carried)return ` The miss goes no further: ${carry.none}.`;
  return ` The miss carries on to ${carry.target.name??carry.target.actor.name}: ${attackText(carried.attacks)}; modifiers ${JSON.stringify(carry.modifiers)}; ${damageText(carried,queued,immediate)}`;
}

// An unaimed shot with nothing on its fixed line still spends its shot.
const fixedShot=(weapon,payload,reason,source,ray)=>keyed({type:"fixed",weapon,payload,reason,...(makesFlameSmoke(weapon.system)?{source,smoke:flameSmoke(tokenPose(source),movementPreview(ray,{distance:1}),{x:ray.x,y:ray.y},ray.rotation)}:{})});
// A shot's key: everything its dice, routing and writes read, documents by uuid.
// UUIDs before serialisation: JSON.stringify calls toJSON before any replacer.
export function keyData(value) {
  if(value?.documentName)return value.uuid;
  if(Array.isArray(value))return value.map(keyData);
  const proto=value&&typeof value==="object"?Object.getPrototypeOf(value):undefined;
  return proto===Object.prototype||proto===null?Object.fromEntries(Object.entries(value).map(([name,entry])=>[name,keyData(entry)])):value;
}
// The live beacon mine fields a guided weapon's straight flight passes within 3 inches of, the first reached first
// (Compendium 1990 p. 80). Read from the scene as it is; a shot's plan keeps the list in its key.
function beaconsOnPath(scene,from,to,state,level) {
  const scale=scene.grid.size*15/scene.grid.distance;
  return beaconsPassed(from,to,roadZones(scene,scale,state).filter(zone=>beaconLive(zone.data)&&!mineGoneOff(scene,zone.drawing,state)&&fieldReachesLevel(zone.levels,level))).map(zone=>({id:zone.drawing.id,scene:scene.id,key:mineFieldKey(scene,zone.drawing),x:zone.pose.x,y:zone.pose.y,levels:zone.levels}));
}
// What the rockets drawn off did. Whether a field is dispersed is said once its damage is recorded (followUps).
function beaconText(hits) {
  if(!hits?.length)return "";
  return ` ${hits.length===1?"One rocket is":`${hits.length} rockets are`} drawn off by beacon mines (${hits.map(hit=>`1d6 = ${hit.die}, ${hit.amount} damage to them`).join("; ")}).`;
}
// Records what drawn-off weapons did to beacon fields: the damage each has taken is kept in the encounter, and a
// field that has taken 5 points or more is recorded as gone. Returns the hits whose field this dispersed.
function recordBeaconHits(state,hits) {
  const {totals,dispersed}=beaconTally(state.beaconDamage,hits);
  state.beaconDamage=totals;
  if(dispersed.length)state.detonatedMines=[...(state.detonatedMines??[]),...dispersed];
  return dispersed.map(key=>hits.find(hit=>hit.key===key));
}
// Takes a dispersed beacon field's counter off its scene; one that cannot be found is already gone.
async function removeBeaconCounter(hit) {
  const scene=game.scenes?.get?.(hit.scene)??(canvas.scene?.id===hit.scene?canvas.scene:null),drawing=scene?.drawings?.get?.(hit.id);
  return drawing?removeMineCounter(scene,drawing,"beacon mine"):"";
}
function keyed(shot) {
  const {weapon,...rest}=shot;
  // The weapon's prepared values (toObject(false)), as admission read them: its dice roll from this record.
  const {_stats,...record}=weapon.toObject(false);
  // With a mixed load (Compendium 1990 p. 84) the dice are the fired round's, so the record carries its numbers.
  if(shot.round)record.system=firedRecord(record.system,shot.round);
  return {...shot,key:{weapon:record,...JSON.parse(JSON.stringify(keyData(rest)))}};
}

// Admission of an unaimed shot along its fixed line, from its resolved Token.
async function prepareAutomaticShot(actor,weapon,state,user,tokenUuid) {
  await assertMovementComplete(state);
  return planAutomaticShot(actor,weapon,state,user,await tokenFor(actor,tokenUuid,user));
}
function planAutomaticShot(actor,weapon,state,user,token,{contact=false}={}) {
  if(isBomb(weapon.system))throw new Error("Release bombs by hand over a target.");
  if(navalLauncher(weapon.system))throw new Error(NAVAL_LAUNCH_ONLY);
  // A contact switch can go off before the remaining counters move.
  if(!contact)assertMovementSettled(state);
  ownedToken(actor,token,user);
  const shared=contact?{settled:true}:undefined;
  if(weapon.system.pintle)throw new Error("Fire the standing mount by hand.");
  const data=weapon.system;
  if(data.kind==="grenadeLauncher")throw new Error("Use the grenade launcher firing action to launch mixed grenade rounds.");
  if(data.onSidecar&&(!actor.system.design?.sidecar||!actor.system.sidecar?.attached))throw new Error("A detached sidecar's weapons cannot fire.");
  if(cloudStreamer(data)&&isCorner(data.mount)) {
    const {point}=cornerStream(tokenPose(token),data.mount,null,true);
    return aimShot(actor,{itemId:weapon.id,tokenUuid:token.uuid,targetType:"ground",groundX:point.x,groundY:point.y},state,user,{automatic:true,shared},{source:token});
  }
  const mount={front:0,right:90,rear:180,left:270}[data.mount];
  if(mount===undefined)throw new Error("A turret cannot fire an unaimed fixed-line shot.");
  requireOpenCover(data,state);
  requireWeaponPower(actor,data);
  if(data.location==="cargo")throw new Error("Install this weapon before firing it.");
  if((data.quantity??1)!==1)throw new Error("Split grouped weapons into individual records before firing them.");
  validateRollFormula(data.damage);finite(data.toHit,"To hit",{min:2,integer:true});
  if(data.rocketPod&&!rocketPodSize(data.durability.value,data.rockets))throw new Error("This pod has no live rockets; replace it.");
  spendShot({ammunition:data.kind==="laser"?Math.floor(electronicsPower(actor.system,actor.items.contents)/Math.max(1,shotPower(data))):ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,turnKey:turnKey(state),automatic:true,durability:data.durability.value});
  // The fixed line starts at the weapon's own side (Classic p. 25).
  const source=tokenPose(token).pose,ray={...source,...weaponPoint(actor,token,data),rotation:source.rotation+mount},candidates=[];
  // Projected spikes land at their set distance; a smoke rocket's line runs straight out from its mount.
  // In a mixed launcher the next round determines whether there is a line.
  const next=firingRound(data).data,line=next.burstCloud||smokeLineLength(next);
  if(data.kind==="projectedSpikes"||line) {
    // The smoke line's point gives only its direction, so it is taken close to the center.
    const point=line?movementPreview({...ray,x:source.x,y:source.y},{distance:0.01}):movementPreview(ray,{distance:data.automaticGroundRange}),payload={itemId:weapon.id,tokenUuid:token.uuid,targetType:"ground",groundX:point.x,groundY:point.y};
    try{return aimShot(actor,payload,state,user,{automatic:true,shared},{source:token});}
    catch(error){if(!/Ground [XY]|wall blocks|blocks the firing line/.test(error.message))throw error;return fixedShot(weapon,payload,error.message,token,ray);}
  }
  for(const other of token.parent.tokens.contents) {
    if(other.id===token.id||!(other.actor?.type==="vehicle"||(other.actor?.type==="driver"&&other.actor.system.onFoot!==false&&state.participants.includes(other.actor.uuid))))continue;
    const shape=tokenPose(other);
    for(const pose of [shape.pose,...(other.actor.type==="driver"?other.actor.system.pedestrian.trace??[]:other.actor.system.turnState.trace??[])]) {
      const range=reachesCounter(ray,{...shape,pose});
      if(Number.isFinite(range))candidates.push({target:other,pose,range});
    }
  }
  candidates.sort((a,b)=>a.range-b.range);
  const candidate=candidates[0],payload={itemId:weapon.id,tokenUuid:token.uuid,targetType:"body"};
  if(!candidate)return fixedShot(weapon,payload,"no vehicle or pedestrian crossed the fixed firing line",token,ray);
  const angle=ray.rotation*Math.PI/180,solution={...candidate,ray,point:{x:ray.x+Math.sin(angle)*candidate.range,y:ray.y-Math.cos(angle)*candidate.range}};
  Object.assign(payload,{targetUuid:candidate.target.uuid,side:facing(candidate.pose,source,candidate.target.actor?.type==="driver"?undefined:counterDimensions(candidate.target.actor?.system.design?.body))});
  try {return aimShot(actor,payload,state,user,{automatic:true,automaticSolution:solution,shared},{source:token,target:candidate.target});}
  catch(error) {
    if(!/cloud blocks|wall blocks|blocks the firing line|fully protected by cover|elevation limit/.test(error.message))throw error;
    return fixedShot(weapon,payload,error.message,token,ray);
  }
}

// Remote-controlled mines (Classic p. 32; Catalog from Hell p. 15). A field laid by a remote or dual layer records its trigger and the vehicle that holds the control.
function remoteMineRecord(actor,weapon) {
  const trigger=weapon.system.mineTrigger??"contact";
  return MINE_KINDS.includes(weapon.system.kind)&&["remote","dual"].includes(trigger)?{trigger,layer:actor.uuid}:{};
}
// Beacon mines from a layer with remote control only are laid switched off (Compendium 1990 p. 80).
const beaconRecord=(weapon,load)=>weapon.system.kind==="mine"&&beaconLaidOff(load,weapon.system.mineTrigger??"contact")?{beaconOff:true}:{};
// Switching a beacon field on by radio: the field's own record, judged by read-back; true once it holds.
async function setBeaconOff(drawing,off) {
  const held=()=>(drawing.getFlag?.(ID,"hazard")?.beaconOff===true)===off;
  if(held())return true;
  return (await confirmedWrite(()=>drawing.setFlag(ID,"hazard",{...drawing.getFlag(ID,"hazard"),beaconOff:off}),held)).saved;
}
// Switching on a beacon field laid switched off is a firing action, as setting off a remote field is. No dice.
async function switchOnBeacons(actor,gunner,zone,state) {
  if(!beaconSwitchedOff(zone.data))throw new Error("These beacon mines are already working; there is nothing to switch on or set off.");
  if(!await setBeaconOff(zone.drawing,false))throw new Error("The beacon mines could not be switched on; the firing action is still available.");
  const fired=await confirmedWrite(()=>gunner.update({"system.lastFired":turnKey(state)}),()=>gunner.system.lastFired===turnKey(state));
  if(!fired.saved) {
    const back=await setBeaconOff(zone.drawing,true);
    throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; ${back?"the beacon mines stay switched off":"the beacon mines are switched on all the same, and the GM decides whether the action counts"}.`),{publicMessage:`The firing action was not recorded; ${back?"the beacon mines stay switched off":"the beacon mines are switched on all the same"}. The GM has the reason.`});
  }
  return `${actor.name}: ${gunner.name} switched on the beacon mine field by radio; it draws guided weapons from now on.`;
}
// A gone-off mine's counter, removed and judged by read-back; a removal cancelled or rejected is reported for the GM (the field stays gone off).
async function removeMineCounter(scene,drawing,noun="mine") {
  // Flagged spent first, so a counter whose removal fails stays spent in later encounters too.
  const spent=await markMineSpent(drawing);
  const removed=await confirmedWrite(()=>scene.deleteEmbeddedDocuments("Drawing",[drawing.id]),()=>!scene.drawings?.get?.(drawing.id));
  if(removed.saved)return `${noun} field removed`;
  // The report is public: the reason goes to the GM's notice only.
  gmNotice(`The ${noun} counter [${drawing.id}] could not be removed${removed.error?` (${rejectionText(removed.error)})`:" (the deletion did not read back)"}; remove it by hand.`);
  return `the ${noun} counter could not be removed; it is recorded as gone off${spent?"":" for this encounter only (its spent mark could not be saved)"}, and the GM removes it (the GM has the reason)`;
}
// A detonation save's outcome read back from the stored encounter: "landed", "absent", or "unknown" when it cannot be read.
function goneOffRecord(state,key) {
  try{const now=encounter();if(now.id!==state.id)return "unknown";return (now.detonatedMines??[]).includes(key)?"landed":"absent";}catch{return "unknown";}
}
const REARM_MINE="set the counter drawing's ballistic-asphalt spentMine flag to false";
const UNKNOWN_DETONATION=`The counter is marked spent, so it cannot go off again for now. Check the encounter: if this field is recorded as gone off with its mine hits queued, let them resolve at phase end and remove the counter; if not, ${REARM_MINE} to re-arm it.`;
// Clears a spent mark set for a detonation that did not save, judged by read-back; true once it is clear.
async function clearMineSpent(drawing) {
  if(drawing.getFlag?.(ID,SPENT_MINE_FLAG)!==true)return true;
  return (await confirmedWrite(()=>drawing.setFlag(ID,SPENT_MINE_FLAG,false),()=>drawing.getFlag?.(ID,SPENT_MINE_FLAG)!==true)).saved;
}
// The persistent spent flag on a gone-off counter, judged by read-back; true once it holds.
async function markMineSpent(drawing) {
  if(drawing.getFlag?.(ID,SPENT_MINE_FLAG)===true)return true;
  return (await confirmedWrite(()=>drawing.setFlag(ID,SPENT_MINE_FLAG,true),()=>drawing.getFlag?.(ID,SPENT_MINE_FLAG)===true)).saved;
}
const remoteOnly=data=>MINE_KINDS.includes(data?.kind)&&data.trigger==="remote";
// The vehicles a mine blast reaches (p. 32): each once, its tires within 1" across all its tokens, and whether a counter is over the mine; posed by its first token reached.
// For contact, the crossing token (first) leads, at its contact pose (firstPose). Only counters on the field's level are reached (#204).
function mineBlastTargets(scene,zone,{first=null,firstPose=null}={}) {
  const vehicles=new Map();
  for(const token of [...(first?[first]:[]),...[...scene.tokens].filter(token=>token!==first)]) {
    const other=token.actor;if(other?.type!=="vehicle"||other.system.destroyed||!fieldReachesLevel(zone.levels,levelOf(token)))continue;
    const shape=tokenPose(token),pose=token===first&&firstPose?firstPose:shape.pose,entry=vehicles.get(other.uuid)??{actor:other,tires:new Set(),over:false,pose:null};
    let reached=false;
    other.system.tires.forEach((tire,index)=>{if(!tire.missing&&zoneDistance(tirePoint(pose,tire.corner,shape.length,shape.width),zone)<=1+1e-9){entry.tires.add(index);reached=true;}});
    if(polygonsOverlapInterior(counterCorners(pose,shape.length,shape.width),counterCorners(zone.pose,zone.length,zone.width)))entry.over=reached=true;
    if(reached&&!entry.pose)entry.pose=pose;
    vehicles.set(other.uuid,entry);
  }
  return [...vehicles.values()].filter(entry=>entry.pose).map(entry=>({...entry,tires:[...entry.tires].sort((a,b)=>a-b)}));
}
// Chemical mines (Catalog from Hell p. 35) release a 1" x 1" cloud centered on the mine's counter when detonated.
async function placeChemicalMineCloud(scene,zone,cloud,state) {
  const scale=scene.grid.size*15/scene.grid.distance,size=scale;
  const name=cloud.load==="hotSmoke"?"hot smoke":roadNames[cloud.kind];
  const field={scene,name:`${name} cloud`,at:zone.pose,data:{x:zone.pose.x*scale-size/2,y:zone.pose.y*scale-size/2,rotation:zone.pose.rotation,shape:{type:"r",width:size,height:size},fillType:1,fillColor:{smoke:"#737b89",irritant:"#9aa86b",paint:"#c9a34b"}[cloud.kind]??"#737b89",fillAlpha:0.4,strokeWidth:2,...(zone.levels?.length?{levels:[...zone.levels]}:{}),flags:{[ID]:{hazard:hazardState({kind:cloud.kind,...(cloud.load?{load:cloud.load}:{}),...hazardTiming(cloud.kind,state),created:state.turn,checked:[],...(zone.data.by?{by:zone.data.by}:{})},state)}}}};
  const result=await placeField(field,state);
  return [result.placed?`1 by 1 inch ${name} cloud placed`:`1 by 1 inch ${name} cloud could not be placed`];
}
// The dice of a mine field going off where it lies (set off by remote control, or napalm mines under a fire): the
// tires within the blast, the underbody of a vehicle over the counter, and the burst. Fills `hits` and `summaries`.
async function mineBlast(scene,zone,effect,state,hits,summaries) {
  if(effect.tireDamage!=="0"||effect.underbodyDamage!=="0") {
    for(const {actor:other,tires,over,pose} of mineBlastTargets(scene,zone)) {
      const travelHeading=travelHeadingOf(pose,other.system.speed);
      if(effect.tireDamage!=="0")for(const index of tires) {
        const damage=await roll(effect.tireDamage);
        summaries.push(`${other.name}, tire ${index+1}: ${rollReport(effect.tireDamage,damage)}`);
        // As for contact mines: wheel damage, no wheelguard, only tire-loss hazards.
        if(damage.total>0)hits.push({actorUuid:other.uuid,tire:index,wheelDamage:true,amount:damage.total,dice:damage.dice,controlAmount:0,travelHeading,mine:true,cause:"mine"});
      }
      if(over&&effect.underbodyDamage!=="0") {
        const damage=await roll(effect.underbodyDamage);
        summaries.push(`${other.name}: underbody ${rollReport(effect.underbodyDamage,damage)}`);
        if(damage.total>0)hits.push({actorUuid:other.uuid,side:"underbody",amount:damage.total,dice:damage.dice,...(effect.fireModifier?{fireModifier:effect.fireModifier,burnDuration:effect.burnDuration}:{}),...(effect.napalm?{napalm:true}:{}),travelHeading,mine:true,cause:"mine"});
      }
    }
  }
  // As for contact detonation, a vehicle over the mine does not shield the burst.
  const burst=effect.burst?await burstHits(scene,zone.pose,MINE_BURST_RADIUS,state,{ignoreOriginVehicle:true,levels:zone.levels,formula:effect.burstDamage??"1d6",riders:Boolean(effect.burstRiders)}):{hits:[],reports:[]};
  summaries.push(...burst.reports);
  return burst;
}
// Setting off a remote or dual field is a firing action (p. 32); its damage is queued for phase end, where each hit resolves as recorded steps. See docs/rules-sources.md.
async function detonateMines(actor,payload,state,user,radio=null) {
  if(actor.type!=="vehicle")throw new Error("Set off mines from the vehicle that laid them.");
  if(!radio&&actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  await assertMovementComplete(state);
  const gunner=radio?.person??crewActor(actor,payload.person,"driver");
  if(!gunner)throw new Error("Choose a crew member to set off the mines.");
  if(!radio&&barredPassenger(actor.system,gunner.id))throw new Error("Passengers cannot use vehicle weapon controls.");
  if(!controlsAvailable(gunner.system,edition(state)))throw new Error("This crew member cannot operate weapon controls.");
  if(gunner.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  const source=radio?.source??await tokenFor(actor,payload.tokenUuid,user),scene=source.parent,{scale}=tokenPose(source);
  const zone=roadZones(scene,scale,state).find(entry=>entry.drawing.id===payload.fieldId);
  if(!zone||!MINE_KINDS.includes(zone.data.kind))throw new Error("Choose a mine field on this scene.");
  if(!["remote","dual"].includes(zone.data.trigger)||zone.data.layer!==actor.uuid)throw new Error("Only the vehicle that laid remote-controlled mines can set them off.");
  if(blockedAt(state,scene,zone.pose))throw new Error(RADIO_BLOCKED);
  const key=mineFieldKey(scene,zone.drawing);
  // The drawing's flags alone are not trusted: the field must match a deployment recorded in this encounter.
  if(!(state.remoteMines??[]).some(entry=>matchesRemoteDeployment(entry,{key,layer:actor.uuid,kind:zone.data.kind,trigger:zone.data.trigger})))throw new Error("These mines have no remote-control deployment recorded in this encounter for this vehicle.");
  if(mineGoneOff(scene,zone.drawing,state))throw new Error("These mines have already gone off.");
  if(radio&&isBeaconField(zone.data))throw new Error("Beacon fields have no explosive charge.");
  if(isBeaconField(zone.data))return switchOnBeacons(actor,gunner,zone,state);
  const attempt=radio?await radio.signal(key,zone.pose,fieldGround(scene,zone.levels)):null;
  if(attempt&&!attempt.hit)return attempt.report;
  // Every die is rolled before the firing action is spent.
  const effect=zoneEffect(zone.data.kind,{...edition(state),roll:1,load:zone.data.load}),hits=[],summaries=[`${actor.name}: ${gunner.name} set off the ${roadNames[zone.data.kind]} field by remote control`];
  const burst=await mineBlast(scene,zone,effect,state,hits,summaries);
  // The firing action (judged by read-back), then one save queuing the hits and recording the field as gone off; if that save does not land, the action is given back.
  // The counter is marked spent first, so a detonation save whose outcome cannot be read never leaves the field live.
  if(!await markMineSpent(zone.drawing))throw new Error("The mine counter could not be marked spent; the mines did not go off.");
  const prior=gunner.system.lastFired??null;
  const fired=await confirmedWrite(()=>gunner.update({"system.lastFired":turnKey(state)}),()=>gunner.system.lastFired===turnKey(state));
  if(!fired.saved){await clearMineSpent(zone.drawing);throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; the mines did not go off.`),{publicMessage:"The firing action was not recorded; the mines did not go off. The GM has the reason."});}
  state.pending.push(...hits,...burst.hits);
  state.detonatedMines=[...(state.detonatedMines??[]),key];
  let saveError=null;try{await saveEncounter(state);}catch(error){saveError=error;}
  const outcome=saveError?goneOffRecord(state,key):"landed",recorded={saved:outcome==="landed",error:saveError};
  if(outcome==="unknown")throw Object.assign(saveError,{message:`The detonation's save could not be read back (${saveError.message}); the firing action stays used. ${UNKNOWN_DETONATION}`,publicMessage:"Whether the mines went off could not be confirmed; the field stays inert until the GM checks it."});
  if(!recorded.saved) {
    const cleared=await clearMineSpent(zone.drawing);
    const back=await confirmedWrite(()=>gunner.update({"system.lastFired":prior}),()=>(gunner.system.lastFired??null)===prior);
    throw Object.assign(new Error(`The detonation could not be saved${recorded.error?` (${rejectionText(recorded.error)})`:""}; the mines did not go off${back.saved?" and the firing action is still available":", but the firing action may still show as used this turn; the GM checks it"}${cleared?"":`; its counter stays inert until the GM re-arms it (${REARM_MINE})`}.`),{publicMessage:"The detonation could not be saved; the mines did not go off. The GM has the reason."});
  }
  summaries.push("damage resolves at phase end");
  // Gone off whether or not its counter can be removed: a counter left behind is never crossed or set off again.
  summaries.push(await removeMineCounter(scene,zone.drawing));
  if(effect.cloud)summaries.push(...await placeChemicalMineCloud(scene,zone,effect.cloud,state));
  summaries.push(...await napalmMelt(scene,zone,state));
  return (attempt?.report??"")+`${summaries.filter(Boolean).join("; ")}.`;
}

// One vehicle update (Foundry v14: one database write, all or none); damage and fields follow it.
async function saveFiringAction(actor,entries,results,state,{deployment,note,scheduledAuto,feed}) {
  const items=new Map();
  const merge=(id,patch)=>{const item=items.get(id)??{_id:id};for(const [path,value] of Object.entries(patch))setPatch(item,path,value);items.set(id,item);};
  for(const result of results) {
    const data=result.weapon.system;
    if(data.automatic&&data.timer?.device&&(result.cost||result.patch["system.ammunition"]))
      Object.assign(result.patch,timerExpenditure(data,actor.system,scheduledAuto,actor.items.contents));
    merge(result.weapon.id,result.patch);
    if(data.mount==="rear"&&!DROPPED_KINDS.includes(data.kind)&&openChute(actor.items.contents)) {
      const chute=liveChute(actor.items.contents);
      if(items.has(chute.id))continue;
      merge(chute.id,{"system.durability.value":0,"system.chuteState":"packed"});
      note+=" Rear fire destroyed the open chute.";
    }
  }
  const feeds=sharedExpenditure(actor.items.contents,feed,results);
  for(const {_id,...patch} of feeds)merge(_id,patch);
  if(feed)note=items.get(feed.id).system.sharedMagazine.lost?"Shared magazine destroyed.":`Shared magazine: ${feed.left} rounds left.`;
  for(const {_id,...patch} of deployment?.updates??[])merge(_id,Object.fromEntries(Object.entries(patch).map(([path,value])=>[path,new foundry.data.operators.ForcedReplacement(value)])));
  const cost=results.reduce((sum,result)=>sum+result.cost,0),drain=weaponDrain(actor.system,actor.items.contents,cost);
  const update={...drain.fields,items:[...items.values(),...drain.updates]};
  // Track per-gunner ring-mount vs other vehicular fire this turn (Dueltrack p. 14).
  const key=turnKey(state);
  const ringSet=new Set(actor.system.turnState?.ringMountGunners?.turn===key?actor.system.turnState.ringMountGunners.ids??[]:[]);
  const otherSet=new Set(actor.system.turnState?.otherVehicularGunners?.turn===key?actor.system.turnState.otherVehicularGunners.ids??[]:[]);
  let ringChanged=false,otherChanged=false;
  for(const {shot} of entries) {
    if(shot.automatic||!shot.gunnerId)continue;
    const lowMount=mountedOnLowTechMount(actor.items.contents,shot.weapon?.id);
    if(lowMount?.kind==="ringMount"){ringSet.add(shot.gunnerId);ringChanged=true;}
    else{otherSet.add(shot.gunnerId);otherChanged=true;}
  }
  if(ringChanged)update["system.turnState.ringMountGunners"]={turn:key,ids:[...ringSet]};
  if(otherChanged)update["system.turnState.otherVehicularGunners"]={turn:key,ids:[...otherSet]};
  // A weapon fired once its expenditure landed: only then is its damage or field given to the GM.
  const units=[...results.map(result=>({id:result.weapon.id,rows:[...(result.cost?drain.rows:[]),...Object.entries(result.patch).map(([path,value])=>[result.weapon.id,path,value])],key:([id,path])=>id===null||path==="system.power.value"||/^system\.(ammunition|magazines|rockets)(\.|$)/.test(path),done:"fired",undone:"did not fire; do not deduct its ammunition",notes:[...(result.hits.length?[`apply its damage by hand: ${result.hits.map(damageNote).join(", ")}`]:[]),...result.fields.map(placeNote)]})),...mechanismUnits(actor,deployment?.updates??[])];
  // The common ammunition write determines whether both shots landed.
  for(const {_id,...patch} of feeds){
    const pair=actor.items.get(_id).system.sharedMagazine.pair;
    for(const unit of units.filter(unit=>pair.includes(unit.id))){
      unit.rows.push(...Object.entries(patch).map(([path,value])=>[_id,path,value]));
      if(feed?.id===_id)unit.key=([id,path])=>id===_id&&path==="system.sharedMagazine.value";
    }
  }
  await saveVehicle(actor,update,units);
  return note;
}
function structuralDeps(state,scene) {
  return {state,tokenPose,roll,aboard:aboardUuids(scene,state),riders:(vehicle,token)=>cycleRiders(vehicle,token,state)};
}
async function commitShots(actor,entries,state,{deployment=null,note="",scheduledAuto=false,response=false,contact=false,feed=null}={}) {
  const contacts=response?[]:incomingFire(entries).map(({defender,attacker})=>({defender,attacker,actor:defender.actor}));
  const results=entries.map(({shot,rolled})=>resolveShot(actor,feed?{...shot,sharedFeed:feed}:shot,rolled,state));
  const hits=orderedLaserHits(entries,results);
  // A missile arrives on its own. Launch already paid for it and cleared sustained fire.
  // Repeating that write can return undefined in Foundry or overwrite a later firing action.
  if(!(entries.length===1&&entries[0].shot.missile)) {
    note=await saveFiringAction(actor,entries,results,state,{deployment,note,scheduledAuto,feed});
  }
  // From here the vehicle update has landed: every failure keeps that status.
  // What this vehicle's shots were aimed at and hit is its own work, or its gunner's (issue #590).
  entries.forEach(({shot},index)=>{
    const by=vehicleSource(actor,shot.missile?shot.missile.gunner??null:undefined);
    for(const {shot:part} of shot.salvoShots??[{shot}])noteAttack(by,part.ground?null:part.target?.actor?.uuid??part.targetActor);
    noteQueued(by,results[index].hits);
    if(results[index].flight)results[index].flight.gunner=by.person;
    for(const field of results[index].fields)if(field.data.flags?.[ID]?.hazard)field.data.flags[ID].hazard.by=by;
  });
  try{
    const structures=entries.flatMap(({rolled})=>(rolled.groups??[{rolled}]).flatMap(({rolled:part})=>
      [...(part.structures??[]),...(part.carried?.structures??[])]));
    const outcomes=structures.length?await applyStructuralFire(entries[0].shot.source,structures,hits,structuralDeps(state,entries[0].shot.source.parent)):[];
    const immediateDeluxe=Boolean(deluxe(state)&&!scheduledAuto&&phaseLockDepth===0&&!entries.some(entry=>entry.shot?.missile));
    const reports=await followUps(actor,results,state,note,hits,{immediate:immediateDeluxe});
    reports.push(...outcomes);
    // Only a committed launch gives a homing lock. A jammed launch has no flight.
    for(const [index,{shot}] of entries.entries())if(results[index].flight&&shot.launch?.detector)
      reports.push(...await answerRadar(shot.target,state));
    // Heavy rotary machine gun firing recoil (Catalog from Hell p. 20): cumulative D1 hazard per weapon fired for non-oversized vehicles.
    const hvmgShots=new Set(results.filter(result=>isHeavyRotary(result.weapon.system)).map(result=>result.weapon.id)).size;
    const recoil=heavyRotaryFireHazard(actor.system.design?.body,hvmgShots);
    if(recoil>0) {
      const recoilSummary=await applyControl(actor,recoil,2,state,headingOfTravel(actor,localState(actor,state).heading));
      reports.push(`${actor.name}: heavy rotary machine gun recoil (D${recoil} hazard): ${recoilSummary}`);
    }
    // Only after the attack has landed. A reply cannot start a return-fire chain.
    if(contacts.length)await answerIncomingFire(actor,contacts,state,reports,contact);
    // Deluxe 1985 p. 14: direct attacks resolve and apply damage immediately and sequentially.
    // Phase-end calls (phaseLockDepth > 0, e.g. missile arrival or automatic fire) already drain pending hits inside advancePhase.
    if(immediateDeluxe&&state.pending.length&&encounterHolds(state)) {
      await runPhaseLocked(()=>settleImmediateHits(state,reports));
    }
    return reports;
  }catch(error){if(error?.committed)throw error;const failure=new Error(`${actor.name}: the vehicle update saved, but its follow-ups failed (${rejectionText(error)}); check the damage queue and the scene.`);failure.publicMessage=`${actor.name}: the vehicle update saved, but its follow-ups failed (the GM has the reason); check the damage queue and the scene.`;failure.committed=true;throw failure;}
}
async function followUps(actor,results,state,note,hits,{immediate=false}={}) {
  const missed=[],unplaced=new Set(),unqueued=new Set();
  // Queued only while the encounter holds. After any save, resolved or rejected, each hit's id found in the queue confirms it.
  if(hits.length&&!encounterHolds(state)){hits.forEach(hit=>unqueued.add(hit));missed.push(`the damage was not queued (the encounter moved on); apply it by hand: ${hits.map(damageNote).join(", ")}`);}
  else if(hits.length) {
    state.pending.push(...hits);
    const tag=`${state.id}:${Math.random().toString(36).slice(2)}`;hits.forEach((hit,index)=>{hit.queueId=`${tag}:${index}`;});
    let failure="the saved queue lacks them",reason=null,ids=new Set();try{await saveEncounter(state);}catch(error){failure="its save failed; the GM has the reason";reason=rejectionText(error);}
    try{ids=new Set(encounter().pending.map(hit=>hit.queueId));}catch{}
    const lost=hits.filter(hit=>!ids.has(hit.queueId));lost.forEach(hit=>unqueued.add(hit));state.pending.splice(0,Infinity,...state.pending.filter(hit=>!unqueued.has(hit)));
    if(lost.length&&reason)gmNotice(`${actor.name}: the damage queue save failed (${reason}).`);
    if(lost.length)missed.push(`the damage could not be confirmed queued (${failure}); check the queue for ${lost.map(damageNote).join(", ")} before applying it by hand`);
  }
  // What a radar's search for a radar-proof vehicle found is kept for ten turns (Compendium 1990 p. 50).
  const searched=[...new Map(results.map(result=>result.contact).filter(Boolean).map(contact=>[contact.target,contact])).values()];
  if(searched.length) {
    const prior=state.radarContacts,recorded=encounterHolds(state)?await confirmedWrite(()=>{for(const {target,found} of searched)state.radarContacts=recordRadarContact(state.radarContacts,actor.uuid,target,state.turn,found);return saveEncounter(state);},()=>{try{const now=encounter().radarContacts??{};return searched.every(({target,found})=>{const kept=now[radarContactKey(actor.uuid,target)];return kept?.turn===state.turn&&kept.found===found;});}catch{return false;}}):null;
    if(!recorded?.saved){state.radarContacts=prior;missed.push("the radar search could not be recorded, so its result is not kept for later turns");}
  }
  // A missile that has left is recorded in the encounter, read back; one that is not recorded is the GM's to fly.
  const flights=results.map(result=>result.flight).filter(Boolean);
  if(flights.length) {
    const prior=state.missiles,recorded=encounterHolds(state)?await confirmedWrite(()=>{state.missiles=[...(prior??[]),...flights];return saveEncounter(state);},()=>{try{const ids=new Set((encounter().missiles??[]).map(entry=>entry.id));return flights.every(flight=>ids.has(flight.id));}catch{return false;}}):null;
    if(!recorded?.saved) {
      state.missiles=prior;
      if(recorded?.error)gmNotice(`${actor.name}: a missile's flight could not be recorded (${rejectionText(recorded.error)}).`);
      missed.push("the missile's flight could not be recorded (the GM has the reason); the GM moves it and rolls for it by hand");
    }
  }
  const downed=results.map(result=>result.struck).filter(Boolean);
  if(downed.length) {
    const prior=state.missiles,recorded=encounterHolds(state)?await confirmedWrite(()=>{state.missiles=(prior??[]).filter(entry=>!downed.includes(entry.id));return saveEncounter(state);},()=>{try{return !(encounter().missiles??[]).some(entry=>downed.includes(entry.id));}catch{return false;}}):null;
    if(!recorded?.saved){state.missiles=prior;missed.push("the missile's destruction could not be recorded; the GM takes it out of play by hand");}
  }
  // What drawn-off rockets did to beacon mine fields is recorded in the encounter, read back, before a dispersed counter is removed.
  const beaconHits=results.flatMap(result=>result.beacons??[]),extra=[];
  for(const result of results)if(result.obstacle)extra.push(await hitTargetingObstacle(result.obstacle));
  if(beaconHits.length) {
    const before={damage:state.beaconDamage,gone:state.detonatedMines};let dispersed=[];
    const recorded=encounterHolds(state)?await confirmedWrite(()=>{dispersed=recordBeaconHits(state,beaconHits);return saveEncounter(state);},()=>{try{const now=encounter().beaconDamage??{};return beaconHits.every(hit=>(now[hit.key]??0)>=(state.beaconDamage?.[hit.key]??Infinity));}catch{return false;}}):null;
    if(!recorded?.saved) {
      state.beaconDamage=before.damage;state.detonatedMines=before.gone;
      if(recorded?.error)gmNotice(`${actor.name}: the damage to beacon mines could not be recorded (${rejectionText(recorded.error)}).`);
      missed.push(`the damage to the beacon mines could not be recorded (${recorded?"the GM has the reason":"the encounter moved on"}); the GM removes a field that has taken 5 points or more`);
    } else {
      for(const hit of dispersed)await removeBeaconCounter(hit);
      if(dispersed.length)extra.push(dispersed.length===1?"The beacon field is dispersed.":`${dispersed.length} beacon fields are dispersed.`);
    }
  }
  // A discharger's bursting charge is recorded with the encounter's grenades, read back; one that is not recorded is the GM's to resolve.
  const charges=results.map(result=>result.grenade).filter(Boolean).filter(charge=>!(state.grenades??[]).some(entry=>entry.id===charge.id));
  if(charges.length) {
    const prior=state.grenades,recorded=encounterHolds(state)?await confirmedWrite(()=>{state.grenades=[...(prior??[]),...charges];return saveEncounter(state);},()=>{try{const ids=new Set((encounter().grenades??[]).map(entry=>entry.id));return charges.every(charge=>ids.has(charge.id));}catch{return false;}}):null;
    if(!recorded?.saved) {
      state.grenades=prior;
      if(recorded?.error)gmNotice(`${actor.name}: a discharger charge's burst could not be recorded (${rejectionText(recorded.error)}).`);
      missed.push(`the charge's burst could not be recorded (${recorded?"the GM has the reason":"the encounter moved on"}); the GM resolves it by hand: one die to each person on foot and exposed cycle rider within 2 inches`);
    }
  }
  const foamUpdates=results.map(result=>result.foamHitsUpdate).filter(Boolean);
  if(foamUpdates.length&&encounterHolds(state)) {
    for(const entry of foamUpdates)state.foamHits={...(state.foamHits??{}),[entry.uuid]:entry.count};
    await saveEncounter(state);
  }
  for(const field of results.flatMap(result=>result.fields)) {
    const result=await placeField(field,state);if(!result.placed)unplaced.add(field);missed.push(...result.missed);if(result.notes?.length)extra.push(...result.notes);
  }
  const reports=[...results.map(result=>{
    // A partial follow-up throws before immediate settlement. Report only what reached the queue.
    const text=result.report({queued:hit=>!unqueued.has(hit),placed:!result.fields.some(field=>unplaced.has(field)),immediate:immediate&&!missed.length});
    const cover=result.patch?.["system.portPatch"]==="blown"?" The firing-port cover was blown away.":"";
    return text+cover+suppressedShot(result.weapon);
  }),...extra,...(note?[note]:[])];
  if(missed.length){const error=new Error(`${reports.join(" ")} Saved, but not completed: ${missed.join("; ")}.`);error.committed=true;throw error;}
  return reports;
}
// Creates one field a shot leaves, and says what the GM must do for any part of it that did not save (none: []).
async function placeField(field,state) {
  const missed=[];
  let placed,failure="its creation was cancelled",unsure=false;if(!encounterHolds(state))failure="the encounter moved on";else{const placement=field.data.flags[ID].placement=`${state.id}:${Math.random().toString(36).slice(2)}`;try{placed=await field.scene.createEmbeddedDocuments("Drawing",[field.data]);}catch(error){
    // A rejected creation may have saved: its placement id in the scene confirms it; none found is unconfirmed.
    const reason=rejectionText(error);failure="its creation failed; the GM has the reason";let found;try{found=field.scene.drawings.contents.some(drawing=>drawing.getFlag(ID,"placement")===placement);}catch{}if(found)placed=[found];else{unsure=true;gmNotice(`${fieldAt(field)} could not be created (${reason}).`);}}}
  // A remote or dual field's deployment is recorded in the encounter once placed; only a recorded one can be set off by remote control.
  const hazard=field.data.flags[ID].hazard;
  if(placed?.length&&["remote","dual"].includes(hazard?.trigger)) {
    const drawing=field.scene.drawings.contents.find(entry=>entry.getFlag(ID,"placement")===field.data.flags[ID].placement),entry=drawing&&{key:mineFieldKey(field.scene,drawing),layer:hazard.layer,kind:hazard.kind,trigger:hazard.trigger};
    // Kept in the working state only once confirmed, so a later save (another field of a volley) never persists a registration reported as failed.
    const prior=state.remoteMines,recorded=entry&&encounterHolds(state)?await confirmedWrite(()=>{state.remoteMines=[...(prior??[]),entry];return saveEncounter(state);},()=>{try{return (encounter().remoteMines??[]).some(saved=>matchesRemoteDeployment(saved,entry));}catch{return false;}}):null;
    if(!recorded?.saved)state.remoteMines=prior;
    // The reason goes to the GM's notice only; the report is public.
    if(!recorded?.saved&&recorded?.error)gmNotice(`The remote control of ${fieldAt(field)} could not be recorded (${rejectionText(recorded.error)}).`);
    if(!recorded?.saved)missed.push(`the remote control of ${fieldAt(field)} could not be recorded (the GM has the reason); it cannot be set off by remote control${hazard.trigger==="dual"?", only by contact":""}`);
  }
  const notes=placed?.length?await settlePlacedField(field.scene,field.data,field.at,state,field.foamEffect??null):[];
  if(!placed?.length){missed.push(unsure?`${fieldAt(field)} could not be confirmed placed (${failure}); check the scene for it before placing it by hand`:`${placeNote(field)} (${failure})`);}
  return {placed:Boolean(placed?.length),missed,notes};
}
// Post-placement effects shared by vehicle weapons and pedestrian dischargers (Catalog from Hell pp. 31-32, 38, 54, 141):
// sand extinguishes covered burning oil; foam rolls to extinguish overlapping burning oil, flame clouds and burning vehicles.
async function settlePlacedField(scene,data,at,state,foamEffect=null) {
  const hazard=data.flags?.[ID]?.hazard,notes=[];
  if(!hazard)return notes;
  const scale=scene.grid.size*15/scene.grid.distance,stamp=phaseStamp(state);
  if(hazard.kind===SAND_KIND) {
    const sandZone={pose:{x:at.x,y:at.y,rotation:data.rotation??0},length:data.shape.height/scale,width:data.shape.width/scale,levels:Array.from(data.levels??[])};
    for(const drawing of scene.drawings?.contents??[]) {
      const raw=drawing.getFlag?.(ID,"hazard");
      if(!raw||(raw.sourceKind??raw.kind)!=="burningOil")continue;
      if(raw.expiresPhase!==undefined&&stamp>=raw.expiresPhase)continue;
      if(raw.burnsOut!==undefined&&stamp>=raw.burnsOut)continue;
      const levels=Array.from(drawing.levels??[]);
      const sceneLevels=[...(scene.levels?.keys?.()??[])];
      const effective=levels.length?levels:sceneLevels;
      if(sandZone.levels.length&&(!effective.length||!effective.every(id=>sandZone.levels.includes(id))))continue;
      const oilZone={pose:{x:(drawing.x+drawing.shape.width/2)/scale,y:(drawing.y+drawing.shape.height/2)/scale,rotation:drawing.rotation},length:drawing.shape.height/scale,width:drawing.shape.width/scale,dry:raw.dry};
      const {changed,dry}=trimFieldBySand(oilZone,[sandZone]);
      if(changed&&!dry.length)await drawing.setFlag(ID,"hazard",{...raw,dry:[],expiresPhase:stamp});
      else if(changed)await drawing.setFlag(ID,"hazard",{...raw,dry});
    }
  }
  if(hazard.kind===FOAM_KIND) {
    const foamZone={pose:{x:at.x,y:at.y,rotation:data.rotation??0},length:data.shape.height/scale,width:data.shape.width/scale,levels:Array.from(data.levels??[])};
    const foamPoly=counterCorners(foamZone.pose,foamZone.length,foamZone.width);
    const cfg=foamEffect??{cause:"foam",count:1},hitsCount=Math.max(1,cfg.count??1);
    let encounterDirty=false;
    for(const drawing of scene.drawings?.contents??[]) {
      const raw=drawing.getFlag?.(ID,"hazard");
      if(!raw)continue;
      const baseKind=raw.sourceKind??raw.kind;
      const isBurnOil=baseKind==="burningOil"&&(raw.expiresPhase===undefined||stamp<raw.expiresPhase)&&(raw.burnsOut===undefined||stamp<raw.burnsOut);
      const isFlame=raw.kind===FLAME_CLOUD&&(raw.expiresPhase===undefined||stamp<raw.expiresPhase);
      if(!isBurnOil&&!isFlame)continue;
      if(!levelsMeet(Array.from(drawing.levels??[]),foamZone.levels))continue;
      const zPoly=counterCorners({x:(drawing.x+drawing.shape.width/2)/scale,y:(drawing.y+drawing.shape.height/2)/scale,rotation:drawing.rotation},drawing.shape.height/scale,drawing.shape.width/scale);
      if(!polygonsOverlapInterior(foamPoly,zPoly))continue;
      let prior=Number(raw.foamHits??0),out=false,lastRoll=null;
      for(let i=0;i<hitsCount;i++) {
        const r=await roll("1d6"),check=foamExtinguishRoll({roll:r.total,priorHits:prior});
        lastRoll={...check,dice:r.dice};
        if(check.extinguished){out=true;break;}
        prior++;
      }
      if(out) {
        if(isBurnOil)await drawing.update({fillColor:"#737b89","flags.ballistic-asphalt.hazard":{...raw,burnsOut:stamp,foamHits:0}});
        else await drawing.setFlag(ID,"hazard",{...raw,expiresPhase:stamp,foamHits:0});
        notes.push(`Foam extinguished ${isBurnOil?"burning oil":"flame cloud"} (1d6 [${lastRoll.dice.join(", ")}] = ${lastRoll.roll} vs 1–${lastRoll.threshold}).`);
      } else {
        await drawing.setFlag(ID,"hazard",{...raw,foamHits:prior});
        notes.push(`Foam on ${isBurnOil?"burning oil":"flame cloud"}: 1d6 [${lastRoll.dice.join(", ")}] = ${lastRoll.roll} vs 1–${lastRoll.threshold} (burns on).`);
      }
    }
    for(const tok of scene.tokens?.contents??[]) {
      const veh=tok.actor;
      if(veh?.type!=="vehicle"||veh.system.destroyed||!vehicleAlight(veh.system))continue;
      if(veh.uuid===cfg.handledVehicle||veh.uuid===cfg.skipSelf)continue;
      if(!fieldReachesLevel(foamZone.levels,levelOf(tok)))continue;
      const shape=tokenPose(tok);
      if(!polygonsOverlapInterior(foamPoly,counterCorners(shape.pose,shape.length,shape.width)))continue;
      let prior=Number(state.foamHits?.[veh.uuid]??0),out=false,lastRoll=null;
      for(let i=0;i<hitsCount;i++) {
        const r=await roll("1d6"),check=foamExtinguishRoll({roll:r.total,priorHits:prior});
        lastRoll={...check,dice:r.dice};
        if(check.extinguished){out=true;prior=0;break;}
        prior++;
      }
      state.foamHits={...(state.foamHits??{}),[veh.uuid]:prior};
      encounterDirty=true;
      if(out) {
        state.pending.push({actorUuid:veh.uuid,amount:0,foam:{extinguish:true},cause:cfg.cause??"foam"});
        notes.push(`Foam on ${veh.name}: 1d6 [${lastRoll.dice.join(", ")}] = ${lastRoll.roll} vs 1–${lastRoll.threshold} (fire put out, queued for phase end).`);
      } else {
        notes.push(`Foam on ${veh.name}: 1d6 [${lastRoll.dice.join(", ")}] = ${lastRoll.roll} vs 1–${lastRoll.threshold} (burns on).`);
      }
    }
    if(encounterDirty&&encounterHolds(state))await saveEncounter(state);
  }
  return notes;
}
// A flamethrower's cloud (Classic pp. 32, 56) as an ordinary smoke field.
function flameSmokeField(source,{bearing,center},state) {
  const {scale}=tokenPose(source),wide=SMOKE_COUNTER_WIDTH*scale,long=SMOKE_COUNTER_LENGTH*scale;
  return {scene:source.parent,name:"smoke field",at:center,data:{x:center.x*scale-wide/2,y:center.y*scale-long/2,rotation:bearing,shape:{type:"r",width:wide,height:long},fillType:1,fillColor:"#737b89",fillAlpha:0.4,strokeWidth:2,...fieldLevelData(levelOf(source)),flags:{[ID]:{hazard:hazardState({kind:"smoke",...hazardTiming("smoke",state),created:state.turn,checked:[]},state)}}}};
}
const flameSmokeText=placed=>placed?" Its smoke cloud lies along the line of fire.":" Its smoke cloud could not be placed.";
// The cloud of a flamethrower fired in an area sweep or from a tripod, laid once the shot is spent. Returns the report's text.
async function layFlameSmoke(source,toward,state,muzzle=null,heading=undefined) {
  const {placed,missed}=await placeField(flameSmokeField(source,flameSmoke(tokenPose(source),toward,muzzle,heading),state),state);
  return `${flameSmokeText(placed)}${missed.length?` The GM: ${missed.join("; ")}.`:""}`;
}
const fieldAt=field=>`the ${field.name} at (${Number(field.at.x.toFixed(3))}, ${Number(field.at.y.toFixed(3))})${field.data.rotation?`, rotated ${Number(field.data.rotation.toFixed(3))}°`:""}${field.data.hidden?", hidden":""}`,placeNote=field=>`place ${fieldAt(field)} by hand`;
// The encounter this action read is still the live one, resolved by this GM.
const encounterHolds=state=>{const live=encounter(),members=live.participants??[];return primaryGM()&&live.active&&live.id===state.id&&live.turn===state.turn&&live.phase===state.phase&&members.length===state.participants.length&&members.every(uuid=>state.participants.includes(uuid));};
// Hits by queue confirmation (`queued`, per hit): all, none, or the amounts of each.
function queueStatus(hits,queued,immediate=false) {
  const label=immediate?"applied immediately":"queued for phase end";
  const sum=list=>list.reduce((total,hit)=>total+hit.amount,0),done=hits.filter(queued);
  return done.length===hits.length?label:done.length?`(${sum(done)} ${label}, ${sum(hits)-sum(done)} not queued)`:"not queued";
}
// Any rejected value, as text.
const rejectionText=error=>String((error instanceof Error?error.message:error)??"unknown error").replace(/\.$/,"");
// A hit as the GM would apply it: amount, target (named, with its UUID so the right document is damaged), part and kind of damage.
function damageNote(hit) {
  if(hit.webLight)return "resolve the laser sensor on "+(hit.webLocation??hit.side)+" of "+hit.actorUuid+" before guided rockets";
  const struck=hit.personalBurst?"burst":hit.pintle?"standing weapon":hit.interior?"every interior component":hit.tire!==undefined?`tire ${hit.tire+1}`:hit.foil?"airfoil":hit.chute?"drag chute":hit.turret?"turret":hit.searchlight?`searchlight ${hit.searchlight}`:hit.rack?"cargo rack":hit.station?(hit.panel?"solar panel":"earth station"):hit.carrier?`car-top carrier ${hit.side}`:hit.rider?"the cycle's rider":hit.side,part=hit.sidecar?["sidecar",struck].filter(Boolean).join(" "):struck;
  const kind=[hit.laser&&"laser",hit.flamethrower&&"flamethrower",hit.burst&&"burst weapon"].filter(Boolean);
  if(hit.dice?.length)kind.push(`dice ${hit.dice.join(", ")}`);
  if(hit.fireModifier)kind.push(`fire modifier ${hit.fireModifier}`);
  if(hit.burnDuration)kind.push(`burn duration ${hit.burnDuration}`);
  if(hit.controlAmount!==undefined)kind.push(hit.controlAmount?`control hazard from ${hit.controlAmount} damage`:"no control hazard of its own");
  const name=foundry.utils.fromUuidSync(hit.actorUuid)?.name;
  return `${hit.amount} to ${name?`${name} [${hit.actorUuid}]`:hit.actorUuid}${part?` (${part}${kind.length?`, ${kind.join(", ")}`:""})`:""}`;
}
function setPatch(object,path,value) {
  const keys=path.split(".");let target=object;
  for(const key of keys.slice(0,-1))target=target[key]??={};
  target[keys.at(-1)]=value;
}

// Why a computer gunner's order at this target ends (Compendium 1990 p. 88; issue #597), or "" while it holds.
// "map": the target's counter is gone, on another scene, or its middle is off the scene. "arc": no part of the target
// is in the arc of any working weapon the gunner fires. "sight": a wall stands between each such weapon and every
// part of the target in its arc, or the target is a person who has got into a vehicle. With no working weapon, or
// no counter for its own vehicle, nothing is judged: the shot itself is refused then.
function gunnerTargetEnd(actor,source,gunner,targetUuid) {
  if(!source?.parent)return "";
  const target=typeof targetUuid==="string"&&targetUuid?foundry.utils.fromUuidSync(targetUuid):null;
  if(target?.documentName!=="Token"||!target.actor||target.parent?.id!==source.parent.id)return orderEnd({onMap:false});
  const counter=tokenPose(target),scene=source.parent,within=(value,size)=>value>=0&&(!size||value<=size/counter.scale);
  if(!within(counter.pose.x,scene.width)||!within(counter.pose.y,scene.height))return orderEnd({onMap:false});
  if(target.actor.type==="driver"&&target.actor.system.onFoot===false)return orderEnd({inSight:false});
  const weapons=gunnerWeapons(actor.items.contents,gunner).filter(weapon=>weapon.system.durability.value>0);
  if(!weapons.length)return "";
  const {pose:first,scale}=tokenPose(source),parts=counterParts(counter),walls=wallsAt(source);
  let inArc=false;
  for(const weapon of weapons) {
    const data=weapon.system,muzzle=weaponPoint(actor,source,data),from={x:muzzle.x*scale,y:muzzle.y*scale};
    for(const part of parts) {
      if(!vehicleArc(first,part,data.mount,actor.system.design.body,weaponArcOptions(actor,data)))continue;
      inArc=true;
      const end=justInside(part,counter.pose);
      if(!wallBlocksSight(walls,from,{x:end.x*scale,y:end.y*scale}))return "";
    }
  }
  return orderEnd({inArc,inSight:false});
}
// The end of a phase for computer gunners' orders (Compendium 1990 p. 88; issue #597): an order whose target has
// left the map, the weapon's arc or the gunner's sight since it was given is struck out, after the phase's movement.
// A lost write, or a scene that cannot be read, leaves the order and tells the GM; the phase end goes on.
async function gunnerOrderWatch(state) {
  const reports=[];
  for(const uuid of state.participants) {
    const actor=await fromUuid(uuid);if(actor?.type!=="vehicle"||actor.system.destroyed)continue;
    const orders=actor.system.turnState?.gunnerOrders??{},held=Object.keys(orders).filter(id=>gunnerOrder(orders,id,state.id));
    if(!held.length)continue;
    // Older orders didn't record a source. Only infer one when there's no choice on the encounter scene.
    let counters;try{counters=encounterCounters(actor,state);}catch(error){gmNotice(`${actor.name}: its counter could not be found to check its computer gunners' orders (${rejectionText(error)}).`);continue;}
    for(const id of held) {
      const gunner=actor.items.get(id);if(!gunner)continue;
      try {
        const order=orders[id],source=order.source?counters.find(token=>token.uuid===order.source):counters.length===1?counters[0]:null;
        if(!source)continue;
        const end=gunnerTargetEnd(actor,source,gunner,order.target);
        if(end)reports.push(await endGunnerOrder(actor,gunner,end,{rejectionText}));
      } catch(error) {
        gmNotice(`${actor.name}, ${gunner.name}: its order could not be checked or ended (${rejectionText(error)}).`);
        reports.push(typeof error?.publicMessage==="string"?error.publicMessage:`${actor.name}, ${gunner.name}: its order could not be checked; the GM has the reason`);
      }
    }
  }
  return reports;
}
// Compendium 1990 p. 87. An installed connection authorizes a single immediate
// response through the resolving GM. No client-provided order or target is used.
async function answerIncomingFire(shooter,contacts,state,reports,contact) {
  for(const {defender,attacker,actor} of contacts) {
    if(!actor?.system.autopilot?.engaged||actor.system.destroyed||!state.participants.includes(actor.uuid))continue;
    const items=operationalItems(actor);
    if(!drivingByComputer(actor,state)||iffFriend(items,shooter.items.contents))continue;
    for(const gunner of respondingGunners(items)) {
      const eligible=()=>{
        const live=operationalItems(actor);
        return encounterHolds(state)&&!actor.system.destroyed&&drivingByComputer(actor,state)&&
          foundry.utils.fromUuidSync(defender.uuid)===defender&&defender.actor===actor&&
          foundry.utils.fromUuidSync(attacker.uuid)===attacker&&attacker.actor===shooter&&
          respondingGunners(live).includes(gunner)&&!sharedSetRefusal(live,gunner)&&
          !iffFriend(live,shooter.items.contents);
      };
      try {
        if(!eligible()||gunnerTargetEnd(actor,defender,gunner,attacker.uuid))continue;
        if(!gunnerWeapons(items,gunner).some(weapon=>weapon.system.durability.value>0&&weapon.system.lastFired!==turnKey(state)))continue;
        assertSupportedRecord(actor);
        const report=await computerGunnerFire(actor,{itemId:gunner.id,tokenUuid:defender.uuid},state,game.user,
          {target:attacker.uuid,eligible,contact});
        if(report)reports.push(actor.name+" return fire. "+report);
      } catch(error) {
        // A missing arc, empty gun or second shot cannot undo the incoming fire.
        // Preserve the committed status of an incomplete response for the GM.
        if(error?.committed)throw amendError(error,text=>reports.join(" ")+" Return fire: "+text,"Check the response with the GM.");
        gmNotice(actor.name+": check return fire from "+gunner.name+" ("+failureText(error)+").");
      }
    }
  }
}

// A computer gunner's shot at the target it was given (Compendium 1990 p. 88): a gunner of skill 0 with no targeting
// computer. No crew member's firing action is used; each weapon still fires once a turn. Its weapons fire one after
// another, each planned, rolled and saved as an automatic weapon's shot is.
async function computerGunnerFire(actor,payload,state,user,response=null) {
  if(actor.type!=="vehicle")throw new Error("A computer gunner fires from its vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  const gunner=computerGunners(actor.items.contents).find(item=>item.id===payload.itemId);
  if(!gunner)throw new Error("Choose a working computer gunner.");
  const order=response??gunnerOrder(actor.system.turnState?.gunnerOrders,gunner.id,state.id),refusal=response?"":gunnerFireRefusal({order,turn:state.turn,phase:state.phase});
  if(refusal)throw new Error(refusal);
  const shared=sharedSetRefusal(actor.items.contents,gunner);if(shared)throw new Error(shared);
  // The order ends when its target leaves the map, the weapon's arc or the gunner's sight (p. 88): it is struck out
  // and nothing is fired.
  const source=ownedToken(actor,sceneDocs(actor,payload).source,user);
  if(order.source&&order.source!==source.uuid)throw new Error("Select the vehicle counter that received this order or give a new order.");
  const end=gunnerTargetEnd(actor,source,gunner,order.target);
  if(end&&response)throw new Error("The attacker is no longer in sight and in arc.");
  if(end)return `${await endGunnerOrder(actor,gunner,end,{rejectionText})} Nothing is fired.`;
  // A friend-or-foe identifier holds its fire on a vehicle that answers with the right password (Compendium 1990 p. 89).
  const ordered=foundry.utils.fromUuidSync(order.target);
  if(ordered?.actor?.type==="vehicle"&&iffFriend(actor.items.contents,ordered.actor.items.contents))throw new Error(`${gunner.name}: the target answers the friend-or-foe identifier with the right password; it is not fired on.`);
  const weapons=gunnerWeapons(actor.items.contents,gunner).filter(weapon=>weapon.system.durability.value>0&&weapon.system.lastFired!==turnKey(state));
  if(!weapons.length)throw new Error(`${gunner.name}: its ${gunnerWeapons(actor.items.contents,gunner).length?"weapons have fired this turn or are destroyed":"weapon is gone"}.`);
  // Its software, if it has a package: +1 to hit, or -2 once scrambled (Compendium 1990 p. 88).
  const software=softwareModifier(actor.items.contents,gunner);
  const aim=weapon=>{
    if(response&&(!response.eligible()||!gunnerWeapons(actor.items.contents,gunner).includes(weapon)||
      softwareModifier(actor.items.contents,gunner)!==software))throw new Error("The response connection or its firing conditions changed.");
    // Only the GM's immediate answer to contact fire can precede the end of
    // movement. Replanning after the roll must honor the same timing.
    const shared=response?.contact?{settled:true}:undefined;
    return aimShot(actor,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:order.target,targetType:"body",modifier:software},state,user,{automatic:true,computerOverride:0,shared});
  };
  // A weapon of the set that cannot fire at the target (empty, out of arc) is left out and the rest fire. When
  // none can, the first one's reason is the refusal and nothing is fired.
  let refusal0=null;const ready=weapons.filter(weapon=>{try{supportedTarget(aim(weapon));return true;}catch(error){refusal0??=error instanceof Error?error:new Error(rejectionText(error));return false;}});
  if(!ready.length)throw refusal0;
  const reports=[];
  for(const weapon of ready)reports.push(...(await fireScheduled(actor,weapon,async()=>aim(weapon),()=>aim(weapon),state,{response:Boolean(response)})).map(text=>text.replace("automatic fire not resolved","the computer gunner's shot was not resolved").replace("automatic fire stopped","the computer gunner's fire stopped")));
  if(response)return reports.join(" ");
  return `${gunner.name} fires${software?` (software ${software>0?"+":""}${software})`:""}. ${reports.join(" ")}`;
}
// After its dice a scheduled shot is planned again, with no await before its commit; a refused shot spends nothing.
async function fireScheduled(actor,weapon,first,plan,state,{scheduledAuto=false,response=false,contact=false}={}) {
  if(automaticBlocked(actor,state))return [];
  const fail=error=>error instanceof Error?error:new Error(rejectionText(error));let shot,again;try{shot=supportedTarget(await first());}catch(error){again=fail(error);}
  const rolled=again?null:await rollShot(shot,state);
  // Losing the encounter stops the whole phase's automatic fire.
  if(!again&&!encounterHolds(state))throw new Error(`${actor.name}, ${weapon.name}: automatic fire stopped; the encounter moved on; nothing was spent`);
  if(!again)try{assertSupportedRecord(actor);again=supportedTarget(plan());}catch(error){again=fail(error);}
  if(again instanceof Error||!sameValue(again.key,shot.key)) {
    const reason=again instanceof Error?again.message.replace(/\.$/,""):"its weapon or target changed while its dice were rolled";
    if(response) {
      gmNotice(actor.name+", "+weapon.name+": return fire cancelled ("+reason+"). Nothing was spent.");
      return [];
    }
    return [`${actor.name}, ${weapon.name}: automatic fire not resolved; ${reason}; nothing was spent`];
  }
  return commitShots(actor,[{shot,rolled}],state,{scheduledAuto,response,contact});
}
// Anti-theft charges use the same field, burst and expenditure paths as
// crew-fired dischargers. The system supplies the firing action.
async function answerIntrusion(actor,token,state) {
  return triggerAntiTheft(actor,token,state,{
    fire:(vehicle,weapon,source,current,check)=>{
      const plan=()=>{
        check();
        const data=weapon.system;
        if(data.automatic)throw new Error("The automatic schedule controls this discharger.");
        spendShot({ammunition:data.ammunition.value,lastFired:data.lastFired,turnKey:turnKey(current),durability:data.durability.value});
        return aimDrop(vehicle,weapon,{tokenUuid:source.uuid},current,game.user,{source});
      };
      return fireScheduled(vehicle,weapon,plan,plan,current);
    },
    notice:(weapon,error)=>gmNotice(actor.name+": "+weapon.name+" anti-theft response: "+failureText(error)+".")
  });
}

async function answerLaser(actor,location,hit,state,{contact=false}={}) {
  const responses=()=>webWeapons(actor.system,actor.items.contents,location);
  const reports=[];
  try{reports.push(...await startWebDeployments(actor,location,state));}
  catch(error){
    gmNotice(actor.name+": laser response mechanisms: "+failureText(error)+".");
    reports.push(actor.name+": GM to check the laser response mechanisms");
  }
  const ids=responses();
  if(!ids.length)return reports;
  const tokens=encounterCounters(actor,state);
  if(tokens.length!==1)return [...reports,actor.name+": GM to resolve the laser response with the correct counter"];
  const token=tokens[0],beam=hit.webBeam;
  const clouds=()=>sceneClouds(token.parent,tokenPose(token).scale);
  const following=beam?state.pending.filter(entry=>entry.followBeam===beam.id):[];
  const before=following.length?clouds():[];
  await fireSensorResponses(actor,token,state,ids,responses,reports,"Laser",contact,hit.sweepPath);
  const lost=following.length?screenedHits(following,beam,before,clouds()):new Set();
  if(lost.size) {
    state.pending=state.pending.filter(entry=>!lost.has(entry.queueId));
    const saved=await confirmedWrite(()=>saveEncounter(state),()=>{
      const current=encounter();
      return current.id===state.id&&!current.pending.some(entry=>lost.has(entry.queueId));
    });
    if(!saved.saved)throw new Error(actor.name+": a laser screen broke guidance but cancelling the following rocket hits was not confirmed. The GM must check the queue before continuing.");
    reports.push(actor.name+": the screen breaks guidance. Rockets on the screened lines miss.");
  }
  return reports;
}

async function answerRadar(token,state) {
  const actor=token.actor,reports=[];
  const responses=()=>radarDown(actor,state)?[]:radarResponses(actor.system,actor.items.contents);
  await fireSensorResponses(actor,token,state,responses(),responses,reports,"Radar",false,true);
  return reports;
}

async function fireSensorResponses(actor,token,state,ids,responses,reports,label,contact,skipSpent) {
  const shared=contact?{settled:true}:undefined;
  for(const id of ids) {
    const weapon=actor.items.get(id);
    // Repeated contact on a clear line is normal. A spent response stays spent.
    if(skipSpent&&weapon?.system.lastFired===turnKey(state))continue;
    const plan=()=>{
      if(actor.system.destroyed||!responses().includes(id)||actor.items.get(id)!==weapon||foundry.utils.fromUuidSync(token.uuid)!==token)
        throw new Error("the sensor, counter or response weapon is unavailable");
      const data=weapon.system;
      if(data.pintle)throw new Error("Fire the standing mount by hand.");
      if(data.automatic)throw new Error("the automatic schedule controls this weapon");
      requireWeaponMount(actor.items.contents,data,actor.system,state);
      if(areaLightShell(data))return aimShot(actor,{itemId:id,tokenUuid:token.uuid},state,game.user,{automatic:true,shared},{source:token});
      if(!DROPPED_KINDS.includes(data.kind))return planAutomaticShot(actor,weapon,state,game.user,token,{contact});
      spendShot({ammunition:ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,turnKey:turnKey(state),durability:data.durability.value});
      return aimDrop(actor,weapon,{tokenUuid:token.uuid},state,game.user,{source:token});
    };
    try{reports.push(...(await fireScheduled(actor,weapon,plan,plan,state,{contact})).map(line=>label+" response: "+line));}
    catch(error){
      gmNotice(actor.name+": "+weapon.name+" "+label.toLowerCase()+" response: "+failureText(error)+".");
      reports.push(actor.name+": GM to check the "+label.toLowerCase()+" response for "+weapon.name);
    }
  }
}

function radarWarning(name,shot,signal) {
  const bearing=radarBearing(shot.second,shot.muzzle);
  const direction=bearing===null?"same position":"bearing "+bearing+" degrees clockwise from north";
  return name+"'s radar detector sounds: "+signal+", "+Number(shot.range.toFixed(2))+" inches away, "+direction+".";
}
// The end of a phase for automatic targeting (Compendium 1990 p. 87). Each connected weapon's sensor looks at the
// counters inside its critical range and arc. One that was not there when it last looked has come in, and the weapon
// fires at the nearest such, as automatic fire, unless it has fired this turn. What the sensor saw is kept in the
// encounter, by weapon and distance: a weapon just connected, or given a new distance, has not looked yet.
// The weapons a vehicle's automatic targeting watches for now. One a working computer gunner fires is left to the
// gunner (Compendium 1990 p. 88): a link made later can put a connected weapon in a gunner's set.
const targetingWeapons=actor=>{const held=new Set(computerGunners(actor.items.contents).flatMap(gunner=>gunnerWeapons(actor.items.contents,gunner).map(weapon=>weapon.id)));return actor.items.contents.filter(item=>atadConnected(item)&&!held.has(item.id)&&item.system.durability.value>0&&!(item.system.onSidecar&&!actor.system.sidecar?.attached));};
// The encounter's actors and solid counters share one entry history and one nearest-first ordering.
function targetingInside(actor,source,weapon,state) {
  const {pose:first,scale}=tokenPose(source),inside=[],options=weaponArcOptions(actor,weapon.system);
  const watches=(point,range)=>range<=weapon.system.atadRange&&vehicleArc(first,point,weapon.system.mount,actor.system.design.body,options);
  for(const target of source.parent.tokens.contents) {
    if(target.id===source.id||!["vehicle","driver"].includes(target.actor?.type)||!state.participants.includes(target.actor.uuid)||(target.actor.type==="driver"&&target.actor.system.onFoot===false))continue;
    const second=tokenPose(target).pose,range=climbRange(source,target,Math.hypot(second.x-first.x,second.y-first.y));
    if(watches(second,range))inside.push({uuid:target.uuid,range,target});
  }
  for(const object of targetingObjects(source,scale,state,roadZones(source.parent,scale,state,{token:source}))) {
    const range=lineLength(first,object.point);
    if(watches(object.point,range))inside.push({uuid:object.uuid,range,object});
  }
  return inside;
}
// What every sensor has inside as an encounter starts.
function targetingSnapshot(state,actors) {
  const memory={};
  for(const actor of actors) {
    if(actor?.type!=="vehicle"||actor.system.destroyed||!atadUnit(actor.items.contents))continue;
    const source=encounterCounters(actor,state)[0];if(!source)continue;
    for(const weapon of targetingWeapons(actor))memory[`${actor.uuid}|${weapon.id}`]={range:weapon.system.atadRange,uuids:targetingInside(actor,source,weapon,state).map(entry=>entry.uuid)};
  }
  return memory;
}
// Where a weapon's radar looks from: its own place on the vehicle and its height.
const radarPlace=(source,weapon)=>({...weaponPoint(source.actor,source,weapon.system),z:lowestPoint(source)+firingHeight({mount:weapon.system.mount,vehicle:source.actor})});
async function automaticTargeting(state) {
  const reports=[],memory={...(state.atad??{})};
  for(const uuid of state.participants) {
    const actor=await fromUuid(uuid);if(actor?.type!=="vehicle"||actor.system.destroyed)continue;
    const unit=atadUnit(actor.items.contents),source=unit&&encounterCounters(actor,state)[0];if(!source)continue;
    const sensor=unit.system.sensor==="radar"?"radar":"laser";
    // Its own jammer stops its radar (p. 90), and so does a radio blocker near it (p. 87). What it saw is dropped:
    // it looks afresh when the jammer is off.
    if(sensor==="radar"&&radarDown(actor,state)){for(const weapon of targetingWeapons(actor))delete memory[`${actor.uuid}|${weapon.id}`];continue;}
    for(const weapon of targetingWeapons(actor)) {
      const key=`${actor.uuid}|${weapon.id}`,before=atadSeen(memory[key],weapon.system.atadRange),inside=targetingInside(actor,source,weapon,state);
      memory[key]={range:weapon.system.atadRange,uuids:inside.map(entry=>entry.uuid)};
      if(weapon.system.pintle||coverClosed(weapon.system)||coverMoved(weapon.system,state))continue;
      // One that radar cannot get hold of has not come in yet: it does when radar finds it.
      const unseen=id=>{memory[key].uuids=memory[key].uuids.filter(entry=>entry!==id);};
      const hides=({target})=>target&&["coat","hidden"].includes(radarHiding(actor,target,state,radarPlace(source,weapon),{tokenPose}));
      const hidden=sensor==="radar"?inside.filter(hides):[];
      for(const {uuid} of hidden)unseen(uuid);
      const entered=atadEntered(before,inside.filter(entry=>!hidden.includes(entry)));if(!entered.length)continue;
      if(weapon.system.lastFired===turnKey(state)){reports.push(`${actor.name}, ${weapon.name}: automatic targeting holds; the weapon has fired this turn`);continue;}
      for(const {target,object,uuid} of entered) {
        const name=object?.name||target?.name||target?.actor.name;
        if(target?.actor.type==="vehicle"&&iffFriend(actor.items.contents,target.actor.items.contents)){reports.push(`${actor.name}, ${weapon.name}: ${name} answers the friend-or-foe identifier; not fired on`);continue;}
        const aim=()=>{
          // Re-read the object from the scene on each plan, including the check after the dice.
          const current=object?targetingInside(actor,source,weapon,state).find(entry=>entry.uuid===uuid)?.object:null;
          if(object&&!current)throw new Error("the object is no longer in the sensor's range and arc");
          const destination=current?{groundX:current.point.x,groundY:current.point.y}:{targetUuid:uuid};
          const shot=aimShot(actor,{itemId:weapon.id,tokenUuid:source.uuid,...destination,targetType:"body",modifier:0},state,game.user,
            {automatic:true,computerOverride:0,radarDirected:sensor==="radar",object:current});
          if(!atadSees(sensor,shot.obscured))throw new Error("its laser sensor does not see through the cloud");
          return shot;
        };
        // One it cannot fire on (out of sight, behind a cloud) is passed over for the next nearest.
        let lock;
        try{lock=aim();}catch(error){reports.push(`${actor.name}, ${weapon.name}: automatic targeting does not fire on ${name} (${rejectionText(error)})`);continue;}
        if(target&&sensor==="radar"&&jammerOn(target.actor,state)){const die=(await roll("1d6")).total;if(jammerBlocks(die)){reports.push(`${actor.name}, ${weapon.name}: ${name}'s radar jammer (1d6 ${die}) hides it from automatic targeting`);continue;}}
        // Radar-proof armor has its die once the sensor looks, and hides the vehicle for ten turns (p. 50).
        if(lock.radarSearch) {
          const search=radarSearch((await roll("1d6")).total,actor,target.actor,state);
          state.radarContacts=search.contacts;
          reports.push(`${actor.name}, ${weapon.name}: ${name}, ${search.text}${search.found?"":"; not fired on"}`);
          if(!search.found){unseen(uuid);continue;}
        }
        if(sensor==="radar"&&target?.actor.type==="vehicle"&&detectorOnline(target.actor.items.contents)&&!radarDown(target.actor,state)) {
          reports.push(radarWarning(name,lock,"tracking radar"));
          // Re-plan the incoming shot through any newly placed chaff.
          reports.push(...await answerRadar(target,state));
        }
        reports.push(...(await fireScheduled(actor,weapon,async()=>aim(),aim,state)).map(text=>`Automatic targeting: ${text}`));
        break;
      }
    }
  }
  state.atad=memory;
  return reports;
}
// The end of a phase for radar-seeking rockets that are switched on (Compendium 1990 p. 83): each fires at the nearest
// radar source in its arc, once a turn, while it has a round. A launcher keeps to a vehicle it has fired at.
async function radarSeekers(state) {
  const reports=[],phase=phaseKey(state);
  for(const uuid of state.participants) {
    const actor=await fromUuid(uuid);
    if(actor?.type!=="vehicle"||actor.system.destroyed||!detectorOnline(actor.items.contents)||radarDown(actor,state))continue;
    const armed=linkedSeekers(actor.items.contents).filter(item=>item.system.seekerArmed===true),source=armed.length?encounterCounters(actor,state)[0]:null;
    if(!source)continue;
    const {pose:first}=tokenPose(source);
    for(const weapon of armed) {
      const data=weapon.system,held=`${actor.uuid}|${weapon.id}`;
      if(data.lastFired===turnKey(state)||data.automatic||data.onSidecar&&!actor.system.sidecar?.attached||coverClosed(data)||coverMoved(data,state)||(data.rocketPod?!(data.rockets>0):!(ammunitionSupply(data).ammunition.value>0)))continue;
      const vehicles=source.parent.tokens.contents.filter(target=>target.id!==source.id&&target.actor?.uuid!==actor.uuid&&state.participants.includes(target.actor?.uuid)&&
        (radarSource(target.actor,state,phase)||state.seekerTargets?.[held]===target.uuid&&stillSource(target.actor,state)));
      const sources=[...incomingMissiles(source,state).map(object=>({uuid:object.uuid,object,points:[object.point],name:object.name})),
        ...vehicles.map(target=>({uuid:target.uuid,points:counterParts(tokenPose(target)),name:target.name??target.actor.name}))]
        // Any part of a counter can be fired at, not only its middle. The nearest is measured to the middle.
        .map(entry=>({...entry,range:lineLength(first,entry.points[0])}))
        .filter(entry=>entry.points.some(point=>lineLength(first,point)<=(data.maxRange??Infinity)&&vehicleArc(first,point,data.mount,actor.system.design.body,weaponArcOptions(actor,data))))
        .sort((a,b)=>a.range-b.range||a.uuid.localeCompare(b.uuid));
      for(const {uuid:target,object,name} of sources) {
        const aim=()=>{
          const current=object?incomingMissiles(source,state).find(entry=>entry.uuid===object.uuid):null;
          if(object&&!current)throw new Error("the missile is gone");
          // Checked again once the dice are rolled, before the round is spent.
          if(!seekerReady(actor,weapon,state))throw new Error("its detector or link stopped working");
          return aimShot(actor,{itemId:weapon.id,tokenUuid:source.uuid,...(current?{groundX:current.point.x,groundY:current.point.y}:{targetUuid:target}),targetType:"body",modifier:0},state,game.user,
            {automatic:true,computerOverride:0,seeker:true,object:current});
        };
        // A source it cannot fire on is passed over for the next nearest.
        try{aim();}catch(error){reports.push(`${actor.name}, ${weapon.name}: radar-seeking fire holds on ${name} (${rejectionText(error)})`);continue;}
        reports.push(...(await fireScheduled(actor,weapon,async()=>aim(),aim,state)).map(text=>`Radar-seeking fire: ${text}`));
        if(!object)state.seekerTargets={...state.seekerTargets,[held]:target};
        break;
      }
    }
  }
  return reports;
}
// The end of a phase for the guided missiles in flight (Compendium 1990 p. 77): each flies on toward its target, and
// one that reaches it is rolled for. One that has lost its sight of the target, its fuel or (wire-guided) its firer
// comes down where it is and bursts. A missile is taken off the list before anything it does is written.
// Each completed flight phase covers the edition's full step. The last
// stretch can be shorter and counts only the distance to the target.
function missileArmed(missile,state,lastStretch=0) {
  if(missile.kind!==WIRE_GUIDED)return true;
  const options=edition(state);
  return wgmArmed((missile.flown??0)*missileSpeed(options)+lastStretch,options);
}
async function missileFlight(state,afterSave=[]) {
  const reports=[];
  for(const missile of [...(state.missiles??[])]) {
    const actor=await fromUuid(missile.actor),weapon=actor?.items?.get(missile.weapon),source=foundry.utils.fromUuidSync(missile.source),target=foundry.utils.fromUuidSync(missile.target);
    const label=`${actor?.name??"A vehicle"}'s ${missile.name}`,at=point=>`(${Number(point.x.toFixed(2))}, ${Number(point.y.toFixed(2))})`;
    const drop=()=>{state.missiles=(state.missiles??[]).filter(entry=>entry.id!==missile.id);};
    // The burst on the ground: the exposed pedestrians it reaches, queued with the phase's other hits.
    const burstAt=async(point,levels=null)=>{
      const ground=source?.parent??target?.parent??encounterScene(state);
      if(!missile.radius||!ground)return "";
      try{const burst=await burstHits(ground,point,missile.radius,state,levels?{levels}:{});noteQueued({vehicle:missile.actor,person:missile.gunner??null,skill:"gunnery",hand:false},burst.hits);state.pending.push(...burst.hits);return burst.reports.length?`. ${burst.reports.join("; ")}`:"";}
      catch(error){gmNotice(`${label}: its burst on the ground could not be worked out (${rejectionText(error)}).`);return ". Its burst could not be worked out; the GM decides who it reaches";}
    };
    const lost=async why=>{drop();if(!missileArmed(missile,state)){reports.push(label+" "+why+" before arming.");return;}reports.push(`${label} ${why}; it comes down at ${at(missile.pose)} and bursts${await burstAt(missile.pose)}`);};
    if(!actor||!weapon||!source||!target?.actor){await lost("has lost its launcher or its target");continue;}
    // Within a mile of a radio blocker radar guidance goes out of control (Compendium 1990 p. 87).
    if(missile.kind===RADAR_GUIDED&&blockedAt(state,source.parent,missile.pose,BLOCKER_CONTROL_MILES)){await lost("goes out of control near a radio blocker");continue;}
    // A wire-guided missile's firer must see it: checked where it starts the phase and again where its flight ends.
    const unseen=(point=missile.pose)=>{if(missile.kind!==WIRE_GUIDED)return false;const {pose:now,scale}=tokenPose(source);return wallBlocksSight(wallsAt(source),{x:now.x*scale,y:now.y*scale},{x:point.x*scale,y:point.y*scale});};
    if(missile.kind===WIRE_GUIDED&&firerMoved(missile.firer,tokenPose(source).pose)){await lost("is lost, because its firer moved");continue;}
    if(unseen()){await lost("is lost, because its firer can no longer see it");continue;}
    if(missile.personal) {
      reports.push(...await advancePersonalMissile(missile,state,{actor,weapon,source,target,label,drop,lost,burstAt,unseen}));
      continue;
    }
    const aim=()=>supportedTarget(aimShot(actor,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,targetType:"body",modifier:0},state,game.user,{automatic:true,computerOverride:0,missile}));
    let shot;try{assertSupportedRecord(actor);shot=aim();}catch(error){await lost(`loses its target (${rejectionText(error)})`);continue;}
    const name=target.name??target.actor.name,step=missileStep(missile.pose,shot.second,undefined,edition(state));
    // Beacon mines this stretch passes may draw a radar-guided missile off (Compendium 1990 p. 80): one die for each
    // field, once a missile; on a 1 or 2 it hits those mines and bursts there.
    if(missile.kind===RADAR_GUIDED) {
      const stretchEnd=step.arrived?shot.second:{x:step.x,y:step.y};
      // Flying on into a blocker's mile, it goes out of control where it enters.
      const entered=blockedOn(state,source.parent,missile.pose,stretchEnd,BLOCKER_CONTROL_MILES);
      if(entered){missile.pose=entered;await lost("goes out of control near a radio blocker");continue;}
      let drawn=null;
      for(const beacon of beaconsOnPath(source.parent,missile.pose,stretchEnd,state,levelOf(source)).filter(entry=>!(missile.beacons??[]).includes(entry.key))) {
        missile.beacons=[...(missile.beacons??[]),beacon.key];
        const die=(await roll("1d6")).total;if(beaconDiverts(die)){drawn={...beacon,die};break;}
      }
      if(drawn) {
        const result=await roll(weapon.system.damage),hit={...drawn,amount:Math.max(0,result.total)},dispersed=recordBeaconHits(state,[hit]);
        drop();
        if(dispersed.length)afterSave.push(()=>removeBeaconCounter(hit));
        reports.push(`${label} is drawn off by beacon mines (1d6 = ${drawn.die}) and hits them: ${rollReport(weapon.system.damage,result)}${dispersed.length?"; the beacon field is dispersed":""}. It bursts there${await burstAt({x:drawn.x,y:drawn.y},drawn.levels)}`);
        continue;
      }
      // Homing beacons within 4" (2036 p. 33): 2-in-6 diversion (self-fire immune, never returns, may chain).
      let lEnd=stretchEnd;
      if(step.arrived&&step.distance>1e-6){const r={x:missile.pose.x,y:missile.pose.y,rotation:lineHeading(missile.pose,shot.second,0)},h=reachesCounter(r,tokenPose(target));if(Number.isFinite(h))lEnd=movementPreview(r,{distance:Math.max(0,h-0.05)});}
      let lDrawn=null;
      for(const b of limpetBeaconsOnPath(missile.pose,lEnd,liveLimpetBeacons(state,source.parent,levelOf(source),tokenPose),{excludeVehicles:[missile.actor,target.actor.uuid,...(missile.divertedFrom??[])],testedIds:missile.limpetBeacons??[]})){missile.limpetBeacons=[...(missile.limpetBeacons??[]),b.id];const die=(await roll("1d6")).total;if(limpetBeaconDiverts(die)){lDrawn={...b,die};break;}}
      if(lDrawn){missile.divertedFrom=[...(missile.divertedFrom??[]),target.actor.uuid];missile.target=lDrawn.token.uuid;missile.pose={x:lDrawn.closest.x,y:lDrawn.closest.y};missile.flown+=1;if(missileSpent(missile.flown,edition(state))){await lost("is out of fuel");continue;}reports.push(`${label} is drawn off by the homing beacon on ${lDrawn.vehicleName} (1d6 = ${lDrawn.die}) and turns toward ${lDrawn.vehicleName}`);continue;}
    }
    if(!step.arrived) {
      // The chaff a radar-guided missile flies through counts against its roll when it arrives.
      if(missile.kind===RADAR_GUIDED){const {scale}=tokenPose(source),z=counterElevation(source)+firingHeight({mount:weapon.system.mount,vehicle:source.actor});Object.assign(missile,radarPath(source.parent,scale,roadZones,state,{x:missile.pose.x,y:missile.pose.y,z},{x:step.x,y:step.y,z},missile));}
      missile.pose={x:step.x,y:step.y};missile.flown+=1;
      if(missileSpent(missile.flown,edition(state))){await lost("is out of fuel");continue;}
      if(unseen()){await lost("is lost, because its firer can no longer see it");continue;}
      reports.push(`${label} flies on: ${Number((step.distance-missileSpeed(edition(state))).toFixed(2))} inches from ${name}`);
      continue;
    }
    // Its last stretch ends at the target: the firer must see it there too.
    if(unseen(shot.second)){await lost("is lost, because its firer can no longer see it");continue;}
    if(!missileArmed(missile,state,step.distance)){drop();reports.push(label+" reaches its target before arming.");continue;}
    const rolled=await rollShot(shot,state);
    if(!encounterHolds(state))throw new Error(`${label}: the encounter moved on as it arrived; nothing was written.`);
    let again;try{assertSupportedRecord(actor);again=aim();}catch(error){again=error instanceof Error?error:new Error(rejectionText(error));}
    if(again instanceof Error||!sameValue(again.key,shot.key)){await lost("could not be rolled for as it arrived, because its target changed while its dice were rolled");continue;}
    drop();
    const hit=rolled.attacks.some(attack=>attack.hit),ground=hit?"":` It hits the ground and bursts${await burstAt({x:shot.second.x,y:shot.second.y})}`;
    // The missile is off the list whatever happens to this write, so a phase end tried again never rolls it twice.
    let text;try{text=(await commitShots(actor,[{shot,rolled}],state)).join(" ");}
    catch(error){gmNotice(`${label}: its arrival was not written in full (${rejectionText(error)}).`);text=error?.publicMessage??`its arrival could not be written in full; the GM has the reason and applies it by hand`;}
    reports.push(`${label} reaches ${name}. ${text.replace(/\.$/,"")}${ground?`.${ground}`:""}`);
  }
  return reports;
}
async function advancePersonalMissile(missile,state,{actor,weapon,source,target,label,drop,lost,burstAt,unseen}) {
  if(!controlsAvailable(actor.system,edition(state))){await lost("is lost, because its operator is incapacitated");return [];}
  const src=tokenPose(source),second=tokenPose(target).pose,scale=src.scale,from=missile.pose,dist=Math.hypot(second.x-from.x,second.y-from.y);
  const oPx={x:from.x*scale,y:from.y*scale},dPx={x:second.x*scale,y:second.y*scale};
  if(arenaWallFireRefusal(wallsAt(source),oPx,dPx,{part:"body",target:{},firer:{}})||wallBlocksSight(wallsAt(source),oPx,dPx)){await lost("loses sight of its target behind a wall");return [];}
  if(dist>1e-6){try{requireOpenLine({source,target,ray:{...src.pose,x:from.x,y:from.y,rotation:lineHeading(from,second,src.pose.rotation)},range:dist,state,poseOf:tokenPose});}catch(error){await lost(`loses its target (${rejectionText(error)})`);return [];}}
  const name=target.name??target.actor.name,step=missileStep(from,second,undefined,edition(state));
  if(!step.arrived){missile.pose={x:step.x,y:step.y};missile.flown+=1;if(missileSpent(missile.flown,edition(state))){await lost("is out of fuel");return [];}if(unseen()){await lost("is lost, because its firer can no longer see it");return [];}return [`${label} flies on: ${Number((step.distance-missileSpeed(edition(state))).toFixed(2))} inches from ${name}`];}
  if(!missileArmed(missile,state,step.distance)){drop();return [label+" reaches its target before arming."];}
  if(unseen(second)){await lost("is lost, because its firer can no longer see it");return [];}
  const from3={x:from.x,y:from.y,z:lowestPoint(source)+firingHeight({pedestrian:!missile.carrier})},to3={x:second.x,y:second.y,z:lowestPoint(target)+targetHeight({pedestrian:false,part:"body",vehicle:target.actor})};
  const crossed=cloudLineDistance(from3,to3,sceneCloudVolumes(source.parent,scale,roadZones));
  const hotCrossed=cloudLineDistance(from3,to3,sceneHotSmokeVolumes(source.parent,scale,roadZones));
  const arc=facing(second,from,counterDimensions(target.actor.system.design.body)),moveAngle=targetBearing(second,from),moveArc=moveAngle<45||moveAngle>315?"front":moveAngle<135?"right":moveAngle<225?"rear":"left",tSpd=Math.abs(target.actor.system.speed),vis=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)}),lit=searchlightConditions(state,{night:vis.night,targetActorUuid:target.actor.uuid,firerVehicleUuid:missile.carrier??"",targetToken:target,firer:actor});
  const mods=missileModifiers(attackModifiers({...edition(state),range:step.distance,firerSpeed:0,targetSpeed:tSpd,effectiveSpeed:effectiveTargetSpeed({...edition(state),firerSpeed:0,targetSpeed:tSpd,firerInTargetArc:["left","right"].includes(moveArc)?"side":moveArc,targetInFirerArc:"front",approaching:false}),skill:0,target:"body",size:targetSizeModifier({...edition(state),body:target.actor.system.design.body,firerArc:arc,side:arc,targetType:"body"}),visibility:sightPenalty(actor.system,lit.blinded,edition(state))+lit.night+vis.paint-cloudSteps(crossed)}),{...edition(state),kind:WIRE_GUIDED,penalty:missile.penalty,bonus:missile.bonus});
  const attack=attackResult({dice:(await roll("2d6")).total,toHit:missile.toHit??weapon.system.toHit,modifiers:mods,inArc:true,range:step.distance,maxRange:weapon.system.maxRange??1000});
  drop();
  if(!attack.hit)return [`${label} reaches ${name}. 2d6 ${attack.dice}, total ${attack.total} vs ${attack.required}; modifiers ${JSON.stringify(mods)}: miss. It hits the ground and bursts${await burstAt({x:second.x,y:second.y})}`];
  const formula=missile.damage??weapon.system.damage,dmg=await roll(formula),amount=dmg.total;
  const queued=[{actorUuid:target.actor.uuid,weapon:true,side:arc,amount,dice:dmg.dice,burst:true,vehicleEffect:"full",metalLossFrom:metalLossThreshold(weapon.system),travelHeading:travelHeadingOf(second,target.actor.system.speed)}];
  let burstText="";
  if(missile.radius){const b=await burstHits(source.parent,second,missile.radius,state,{ground:counterElevation(target)});queued.push(...b.hits);if(b.reports.length)burstText=`; ${b.reports.join("; ")}`;}
  noteQueued({person:actor.uuid,skill:"gunnery",hand:false},queued);state.pending.push(...queued);
  return [`${label} reaches ${name}. 2d6 ${attack.dice}, total ${attack.total} vs ${attack.required}; modifiers ${JSON.stringify(mods)}: hit; ${rollReport(formula,dmg)}, ${amount} damage queued on ${arc} armor${burstText}.`];
}
async function automaticFire(state) {
  const reports=[];
  for(const uuid of state.participants) {
    const actor=await fromUuid(uuid);if(actor?.type!=="vehicle"||actor.system.destroyed)continue;
    const token=encounterCounters(actor,state)[0];if(!token)continue;
    // Drop timing uses scheduled movement, before any climb consumes it.
    const dropDue=()=>phaseAllowancePlan(actor.system.speed,state,actor.system.turnState,edition(state)).allowance||(actor.system.speed===0&&lastPhase(state));
    // Scheduling eligibility, also read again in each shot's commit check.
    const timerAllows=weapon=>!weapon.system.timer?.device||(
      weapon.system.location!=="cargo"&&(weapon.system.quantity??1)===1&&!weapon.system.personal&&
      !cloudStreamer(weapon.system)&&!areaLightShell(weapon.system)&&!thrownMine(weapon.system)&&!guidedMissile(weapon.system)&&
      timerDue(weapon.system.timer,operationalItems(actor),state,edition(state)));
    const eligible=weapon=>!automaticBlocked(actor,state)&&!navalLauncher(weapon.system)&&!disarmed(weapon.system,state)&&!weapon.system.pintle&&!coverClosed(weapon.system)&&!coverMoved(weapon.system,state)&&timerAllows(weapon)&&(!cloudStreamer(weapon.system)||isCorner(weapon.system.mount)&&weapon.system.streamerPhase===state.phase)&&!actor.system.destroyed&&actor.items.get(weapon.id)===weapon&&weapon.system.automatic&&weapon.system.durability.value>0&&!isTurretMount(weapon.system.mount)&&weapon.system.kind!=="grenadeLauncher"&&!(weapon.system.onSidecar&&!actor.system.sidecar?.attached);
    // Its ammunition, power or rockets, read again at the commit as well.
    const ready=weapon=>weapon.system.kind==="laser"?beamPowerWorking(actor.items.contents)&&electronicsPower(actor.system,actor.items.contents)>=shotPower(weapon.system):ammunitionSupply(weapon.system).ammunition.value>0&&!drawRefusal(actor.items.contents,actor.system,weapon.system)&&(!weapon.system.rocketPod||rocketPodSize(weapon.system.durability.value,weapon.system.rockets)>0);
    const dropped=weapon=>DROPPED_KINDS.includes(weapon.system.kind);
    // The phase (drop) or turn stamp, also read again at the commit.
    const current=weapon=>{if(!eligible(weapon)||!ready(weapon))throw new Error("it or its vehicle can no longer fire automatically");if(weapon.system.lastFired===(dropped(weapon)?phaseKey(state):turnKey(state)))throw new Error("it has already fired");if(foundry.utils.fromUuidSync(token.uuid)!==token||!token.parent?.tokens?.contents?.includes(token))throw new Error("its firing Token is no longer on the scene");return token;};
    for(const weapon of actor.items.filter(item=>item.type==="weapon")) {
      if(!eligible(weapon))continue;
      if(dropped(weapon)) {
        if(!dropDue())continue;
        if(ready(weapon)&&weapon.system.lastFired!==phaseKey(state)){const plan=()=>{if(!dropDue())throw new Error("the vehicle's speed no longer drops this phase");return aimDrop(actor,weapon,{tokenUuid:token.uuid},state,game.user,{source:current(weapon)});};reports.push(...await fireScheduled(actor,weapon,plan,plan,state,{scheduledAuto:true}));}
        continue;
      }
      if((!cloudStreamer(weapon.system)&&!lastPhase(state))||weapon.system.lastFired===turnKey(state))continue;
      if(weapon.system.kind==="projectedSpikes"&&(!Number.isFinite(weapon.system.automaticGroundRange)||weapon.system.automaticGroundRange<0.25||weapon.system.automaticGroundRange>(weapon.system.maxRange??1000))){reports.push(`${actor.name}, ${weapon.name}: automatic fire skipped; configure its fixed ground distance by disabling and enabling automatic mode`);continue;}
      if(weapon.system.burst&&!burstSpecification(weapon.system).radius&&exposedPedestrians(token.parent,state).length){reports.push(`${actor.name}, ${weapon.name}: automatic fire skipped; configure a verified burst radius`);continue;}
      if(!ready(weapon))continue;
      reports.push(...await fireScheduled(actor,weapon,()=>prepareAutomaticShot(actor,weapon,state,game.user,token.uuid),()=>planAutomaticShot(actor,weapon,state,game.user,current(weapon)),state,{scheduledAuto:true}));
    }
  }
  if(lastPhase(state))for(const uuid of state.participants){const actor=await fromUuid(uuid);if(!encounterHolds(state))throw new Error("Automatic fire: the encounter moved on; the remaining movement traces were left as they are.");
    if(!["vehicle","driver"].includes(actor?.type))continue;
    try{assertSupportedRecord(actor);}catch(error){reports.push(`${actor.name}: movement trace left for the GM (${rejectionText(error)})`);continue;}
    await actor.update(actor.type==="vehicle"?{"system.turnState.trace":[]}:{"system.pedestrian.trace":[]});}
  return reports;
}

// Only a record of this encounter counts: one left from an earlier
// encounter (at a later turn or phase) is not this phase's.
const pedestrianMovedOn=(actor,state)=>actor?.type==="driver"&&actor.system.pedestrian?.encounter===state.id&&(actor.system.pedestrian?.stamp??0)>phaseStamp(state);
async function assertMovementComplete(state) {
  for(const uuid of state.participants)movementDone(await fromUuid(uuid),state);
}
function assertMovementSettled(state) {
  for(const uuid of state.participants)movementDone(foundry.utils.fromUuidSync(uuid),state);
}
// Deluxe 1985 p. 14: attacks may be declared before or after movement in any phase,
// but a vehicle currently mid-move finishes its phase movement first.
function assertDeluxeFiringWindow(state) {
  for(const uuid of state.participants) {
    const actor=foundry.utils.fromUuidSync(uuid);
    if(!actor||actor.system.destroyed||pedestrianMovedOn(actor,state))continue;
    const spent=actor.type==="driver"?Number(actor.system.pedestrian?.spent??0):Number(localState(actor,state).spent??0);
    if(spent>0&&movementLeft(actor,state)>0) {
      throw new Error(`${actor.name} is mid-move; finish its movement for this phase before firing.`);
    }
  }
}
async function applyVehicleSpeedChange(actor,payload,state) {
  const {local,speed,limits,strain,climbDeductions}=prepareSpeedChange(actor,payload,state);
  const turbo=limits?turboUpdate(limits,{speed:actor.system.speed,target:speed.speed},state):{},boosted=limits?.notes.length&&Math.abs(speed.speed)-Math.abs(actor.system.speed)>actor.system.acceleration?" ("+limits.notes.join(", ")+")":"";
  let summary="";
  // Classic p. 59: a blinded driver's deceleration maneuver is at +D3.
  const blind=blindedManeuverDifficulty({blinded:driverBlind(actor,state),maneuver:speed.difficulty>0}),substitute=substituteDifficulty(actor.system,speed.difficulty>0);
  const changed={...strain.update,"system.speed":speed.speed,"system.turnState.speedChangedTurn":turnKey(state),"system.turnState.lastDirection":Math.sign(speed.speed)||local.lastDirection||1,"system.turnState.stopStamp":speed.speed===0?state.turn*turnLength(state)+state.phase-1:null,"system.turnState.stoppedTurn":false,...(climbDeductions?{"system.turnState.heli.climbDeductions":climbDeductions}:{}),...turbo,...(substituteOf(actor.system)?{"system.turnState.controlsUsed":replace(controlsUsedMark(actor.system,state))}:{})};
  const before=actor.system.speed,crashBefore=JSON.stringify(actor.system.turnState.crash??null);
  // The new speed is saved in the same write as the control check and any crash.
  const also=()=>{
    if(phaseKey(encounter())!==phaseKey(state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
    if(deluxe(state)&&encounter().accStage?.revealedTurn===turnKey(state))throw new Error("Turn speeds have already been revealed for this turn.");
    if(actor.system.speed!==before)throw new Error("The vehicle's speed changed while it was braking; try again.");
    prepareSpeedChange(actor,payload,state);
    return changed;
  };
  const towingTrailer=coupledTrailerActor(actor);
  // seen.speed supplies the pre-deceleration speed for Deluxe control and crash rolls.
  // boatCrashOutcome applies its speed loss to the post-braking speed.
  const braking={braking:true,brakingSpeed:speed.speed,now:true,also};
  const decel=Math.max(0,Math.abs(before)-Math.abs(speed.speed));
  const heliFlying=isAirCapable(actor.system.design)&&(isHelicopterBody(actor.system.design.body)||Boolean(actor.system.turnState?.heli?.airborne));
  const overbraked=towingTrailer&&!deluxe(state)?towingBrakingConsequence(decel):{overbraked:false};
  if(heliFlying) {
    const decelCheck=helicopterDecelerateCheck(decel);
    if(decelCheck.crashRollRequired) {
      const pilot=vehicleDriver(actor,state),pilotSkill=pilot?Math.max(0,characterSkill(pilot.system,"helicopterPilot",edition(state))):0;
      summary=`helicopter deceleration over 10 mph (Crash Table 4); ${await heliForcedCrash(actor,{...edition(state),speed:Math.abs(speed.speed),difficulty:3,skill:pilotSkill,extraPatch:changed,roll,designFor,faultedPerformance})}`;
    } else await actor.update(changed);
  } else if(speed.directCrash) {
    summary=await applyControl(actor,0,speed.crashTable,state,headingOfTravel(actor,local.heading),{...braking,lost:true,crashTable:speed.crashTable});
  } else if(overbraked.overbraked) {
    summary=`${blind?`blinded driver, D${speed.difficulty}+${blind}; `:""}${substitute?`substitute driver, +D${substitute}; `:""}towing braking over 30 mph (Crash Table 3); ${await applyControl(actor,Math.max(1,speed.difficulty+blind+substitute),3,state,headingOfTravel(actor,local.heading),{...braking,lost:true,crashTable:3})}`;
  } else if(speed.difficulty)summary=`${blind?`blinded driver, D${speed.difficulty}+${blind}; `:""}${substitute?`substitute driver, +D${substitute}; `:""}${await applyControl(actor,speed.difficulty+blind+substitute,1,state,headingOfTravel(actor,local.heading),{...braking,...(towingTrailer?{crashTable:3}:isTruckBody(actor.system.design.body)?{crashTable:TRUCK_BRAKING_CRASH_TABLE}:{})})}`;
  else await actor.update(changed);
  if(towingTrailer)await towingTrailer.update({"system.speed":speed.speed});
  await refreshHandlingEquipment(actor);
  const rigWear=overbraked.overbraked?overbraked.tireDamage:speed.directCrash&&towingTrailer?speed.tireDamage:null;
  const wear=heliFlying||isWaterBody(sailingBody(actor.system))?[]:rigWear
    ?[...await damageTires(actor,rigWear,{now:true}),...await damageTires(towingTrailer,rigWear,{now:true})]
    :speed.tireDamage!=="0"&&!installedWorking(actor.items.contents,"brakeControl")?await damageTires(actor,speed.tireDamage,{now:true}):[];
  // A crash caused by the speed change starts in this phase (p. 8); a vehicle that no longer moves in it waits for one where it does.
  const crash=actor.system.turnState.crash,due=crash&&JSON.stringify(crash)!==crashBefore&&crash.notBefore===phaseStamp(state);
  const timing=!due?"":movementLeft(actor,state)>0?` The ${crash.kind} takes effect in this phase: resolve it as this vehicle's movement.`:` This vehicle does not move again this phase, so the ${crash.kind} takes effect the next time it moves.`;
  return `${actor.name}: speed ${speed.speed} mph${boosted}.${strain.push?" Plant strain is checked each turn above the rating. Slow down to avoid the roll.":""} ${summary}${wear.length?`${summary?"; ":""}${wear.join("; ")}`:""}${timing?`.${timing}`:""}`;
}
async function settleImmediateHits(state,summaries) {
  // Always re-read fresh encounter state inside the phase lock so a preceding advance cannot cause double application.
  const fresh=encounter();
  if(!fresh.active||fresh.id!==state.id||phaseKey(fresh)!==phaseKey(state)||!fresh.pending?.length)return;
  Object.assign(state,fresh);
  let made;
  try{made=await ensureHitStore();}
  catch(error){let key=null;try{key=pendingHitKey(state);}catch{}if(key)await stopNote(key,"The hit store",error);throw error;}
  if(made){const latest=encounter();if(!latest.active||latest.id!==state.id||phaseKey(latest)!==phaseKey(state)||!latest.pending?.length)return;Object.assign(state,latest);}
  let watched=watchLosses(state),settled=false;
  summaries.push(...await injuredDrivers(state,true));
  const respond=async()=>{
    if(!watched.length)return;
    await answerLosses(watched,state,summaries);
    watched=watchLosses(state);
  };
  if(!state.hitStarted)await respond();
  while(state.pending.length) {
    await resolveQueueHead(state,summaries);settled=true;
    summaries.push(...await injuredDrivers(state,true));
    await respond();
  }
  await lostCycleDrivers(state,summaries);
  if(settled)await clearHitRecords().catch(()=>{});
}
function movementDone(actor,state) {
  if(!actor||actor.system.destroyed)return;
  // A failed advance may already have moved a pedestrian's record on: its movement is done.
  if(pedestrianMovedOn(actor,state))return;
  if(movementLeft(actor,state)>0)throw new Error(`${actor.name} still has movement to resolve. ${actor.type==="driver"?"Finish or decline its remaining steps.":"The GM may explicitly waive it."}`);
}

// Classic p. 23 rates a small tree as a D2 or D3 hazard; p. 57 lets a front
// brush blade clear one. Other difficulties are not small trees.
function hazardRequest(payload) {
  const difficulty=finite(payload.difficulty,"Hazard",{min:0,max:20,integer:true});
  if(payload.smallTree!==undefined&&typeof payload.smallTree!=="boolean")throw new Error("Small tree must be true or false.");
  if(payload.smallTree&&![2,3].includes(difficulty))throw new Error("A small tree is a D2 or D3 hazard.");
  return {difficulty,smallTree:payload.smallTree===true};
}

// The collision the command would resolve between two counters, read
// synchronously with no write: each refusal it makes before its dice, in order,
// then its plan. The sheet preview reads the same plan, so the two agree.
function planVehicleCollision(actor,source,target,payload,state) {
  if(!target?.actor||target.actor.type!=="vehicle"||target.parent.id!==source.parent.id||target.id===source.id)throw new Error("Choose another vehicle in this scene.");
  if(target.actor.uuid===actor.uuid)throw new Error("Collision participants must use distinct vehicle records, not two linked counters for one vehicle.");
  const sourceRecords=new Set(physicalCollisionDocuments(actor,state,occupants).map(document=>document.uuid));
  if(physicalCollisionDocuments(target.actor,state,occupants).some(document=>sourceRecords.has(document.uuid)))throw new Error("Collision participants share crew or equipment records. Resolve that assignment before rolling or applying damage.");
  const sourceShape=tokenPose(source),targetShape=tokenPose(target);
  if(!countersTouch(sourceShape,targetShape))throw new Error("Position the counters at actual contact before resolving a collision.");
  // Classic p. 20: later phases of the same contact are not new collisions.
  const prior=findContact(state.collisionContacts,actor.uuid,target.actor.uuid);
  const admission=isNewBlow(prior,source,sourceShape,targetShape)?"new":contactAdmission(prior);
  if(admission==="interrupted")throw new Error(`The collision between ${actor.name} and ${target.actor.name} in turn ${prior.turn}, phase ${prior.phase} was interrupted and may be partly applied. Repeating it would apply effects twice, so it is refused; the GM adjudicates the remaining effects with the damage tools. A phase end clears this record once the counters are apart.`);
  if(admission==="continued")throw new Error(`${actor.name} and ${target.actor.name} have remained in contact since their collision in turn ${prior.turn}, phase ${prior.phase}. Continued contact is not a new collision, so no damage or speed change applies. A new inward impact or separation starts another collision.`);
  const order=meetingOrder(state,source,target,tokenPose);
  // An older or already-positioned scene has no observed mover. Use the
  // phase order among vehicles that still owe movement, with A first on a tie.
  const mover=order?.mover??(movementLeft(target.actor,state)>0&&(movementLeft(actor,state)<=0||movementSpeed(target.actor)>movementSpeed(actor))?"B":"A");
  assertContactCapacity(state.collisionContacts,actor.uuid,target.actor.uuid);
  // A long vehicle is struck on one of ten places: the contact names the half of its side (Compendium 1990 pp. 19, 63).
  const bodyA=actor.system.design.body,bodyB=target.actor.system.design.body,layoutOf=(body,shape,bed)=>isLongBody(body)&&(isTruckBody(body)?counterLayout(body,shape.length,shape.width,bed):true),long={longA:layoutOf(bodyA,sourceShape,actor.system.design.bed),longB:layoutOf(bodyB,targetShape,target.actor.system.design.bed)};
  const geometry=counterCollisionGeometry(sourceShape,targetShape,{speedA:actor.system.speed,speedB:target.actor.system.speed,...long});
  const selected=selectCollision(payload,geometry,long),{sideA,sideB}=selected;
  if(selected.reversed)throw new Error(`Counter geometry shows ${target.actor.name} as the ramming vehicle. A ${selected.type} collision treats the vehicle whose record resolves it as the rammer, so resolve it from ${target.actor.name}'s record. On a border case the GM may confirm that ${actor.name} rammed.`);
  // Retain the existing configuration admission even when its design weight
  // is superseded by a recorded departure mass.
  const designA=designFor(actor),designB=designFor(target.actor);
  const massA=collisionMass(actor.system,()=>designA.weight),massB=collisionMass(target.actor.system,()=>designB.weight);
  const effectiveWeight=(veh,base)=>{
    const tr=coupledTrailerActor(veh);
    if(tr)return towingCollisionWeight({type:selected.type,towWeight:base,trailerWeight:collisionMass(tr.system,()=>designFor(tr).weight).mass,struck:"tow"});
    const tow=towingActorOf(veh);
    if(tow)return towingCollisionWeight({type:selected.type,towWeight:collisionMass(tow.system,()=>designFor(tow).weight).mass,trailerWeight:base,struck:"trailer"});
    return base;
  };
  const input={type:selected.type,speedA:Math.abs(actor.system.speed),speedB:Math.abs(target.actor.system.speed),weightA:effectiveWeight(actor,massA.mass),weightB:effectiveWeight(target.actor,massB.mass),opposite:selected.opposite,ramplateA:ramplateAtContact(actor.items.contents,sideA),ramplateB:ramplateAtContact(target.actor.items.contents,sideB)};
  // A bus may run a small vehicle over (Compendium 1990 p. 19). Not judged for a vehicle in the air.
  // Only a moving vehicle drives over another: a parked bus that is hit runs nothing over. Nor does a contact
  // with no impact speed, such as a rear-end between vehicles at one speed.
  const chance=[actor,target.actor].some(inAir)?null:runOverChance({type:selected.type,bodyA,bodyB});
  const runOver=chance&&(chance.over==="B"?input.speedA:input.speedB)>0&&collisionResult(input).speed>0?chance:null;
  return {mover,simultaneous:order?.simultaneous,sourceShape,targetShape,geometry,selected,sideA,sideB,massA,massB,input,runOver,...long,nameA:facingLabel(sideA,long.longA),nameB:facingLabel(sideB,long.longB)};
}
// Whether a vehicle is falling, in a jump or in a vault. An unreadable record counts as in the air.
function inAir(vehicle) {
  const turn=vehicle?.system?.turnState??{};
  try{return Boolean(readFalling(turn.falling,edition())||readAirborne(turn.airborne,edition())||(turn.crash?.kind==="vault"&&turn.crash.started));}catch{return true;}
}
// A person on foot as the collision's target (p. 45): the same hit a move resolves, at the counters' saved positions, for
// one the GM settles by hand. Head-on and rear-end do not exist against someone with no facing.
const pedestrianTarget=target=>target?.documentName==="Token"&&target.actor?.type==="driver";
function planPedestrianCollision(actor,source,target,payload,state) {
  if(target.parent.id!==source.parent.id||!exposedPedestrians(source.parent,state).some(token=>token.id===target.id))throw new Error("Choose a participating person on foot in this scene.");
  if(levelOf(target)!==levelOf(source))throw new Error("The pedestrian is on another level.");
  const geometry=tokenPose(source),prior=findContact(state.collisionContacts,actor.uuid,target.actor.uuid);
  if(prior)throw new Error(`${actor.name} already hit ${target.name??target.actor.name} in turn ${prior.turn}, phase ${prior.phase}, and staying in contact is not a new collision. A new one is possible after a phase end finds their counters apart.`);
  const chosen=value=>value===undefined||value===null||value==="auto"?null:value,type=chosen(payload.type);
  if(type!==null&&!PEDESTRIAN_COLLISION_TYPES.includes(type))throw new Error("A person on foot has no facing: choose T-bone or sideswipe, or take the type from counter contact.");
  const heading=travelHeadingOf(geometry.pose,actor.system.speed);
  return {heading,plan:planPedestrianHit(actor,source,target,state,{pose:geometry.pose,heading,speed:actor.system.speed,type,side:chosen(payload.sideA),exact:true},{tokenPose,designFor})};
}
// The sheet's read-only plan for a collision with the targeted counter: the
// refusal the command would give now, or its type, facings, impact speed, ram
// dice, each vehicle's damage factors, speeds after and control hazards. A plan
// also carries its canvas overlay (scene pixels) for the source counter's scene.
export function collisionPreview(actor,{tokenUuid,targetUuid,...selection}={}) {
  try {
    const state=encounter();
    if(!state.active)return {ready:false,text:"Start an encounter to resolve collisions."};
    const source=tokenUuid?foundry.utils.fromUuidSync(tokenUuid):null;
    if(!source||source.documentName!=="Token"||source.actor?.uuid!==actor.uuid)return {ready:false,text:"Choose your counter on this scene to preview a collision."};
    if(!targetUuid)return {ready:false,text:"Target the other vehicle's or pedestrian's counter to preview a collision."};
    const target=foundry.utils.fromUuidSync(targetUuid);
    if(pedestrianTarget(target))return {ready:true,text:pedestrianPlanText(actor,target,planPedestrianCollision(actor,source,target,selection,state).plan)};
    const {mover,simultaneous,sourceShape,targetShape,selected,sideA,sideB,input,runOver,longA,longB,nameA:placeA,nameB:placeB}=planVehicleCollision(actor,source,target,selection,state);
    const result=collisionResult(input);
    const massive=worldPublications().has(TRUCK_STOP_SOURCE.publication)?massiveCollisionOutcome({type:selected.type,mover,rammer:"A",weightA:input.weightA,weightB:input.weightB,speedA:input.speedA,speedB:input.speedB}):{applies:false};
    if(massive.applies){result.speedA=massive.speedA;result.speedB=massive.speedB;result.hazardA=massive.hazardA;result.hazardB=massive.hazardB;}
    const finalSpeedA=collisionFinalSpeed(actor.system.speed,result.speedA),finalSpeedB=collisionFinalSpeed(target.actor.system.speed,result.speedB);
    const movement=massive.applies?{finish:mover===massive.heavy?massive.heavyFinishes:false,push:mover===massive.heavy&&massive.push}:null;
    return {ready:true,text:collisionPlanText({nameA:actor.name,nameB:target.actor.name,selected,result,sideA:placeA,sideB:placeB,ramplateA:input.ramplateA,ramplateB:input.ramplateB,
      spikesA:Boolean(result.dice.count&&bumperSpikesAtContact(actor.items.contents,sideA)),spikesB:Boolean(result.dice.count&&bumperSpikesAtContact(target.actor.items.contents,sideB)),finalSpeedA,finalSpeedB,runOver})+(runOver?" If the smaller vehicle escapes the run-over roll, use this movement result.":"")+massiveCollisionNote(massive,actor.name,target.actor.name)+movementReport(actor,target.actor,mover,selected.type,result,null,simultaneous,movement),
      // The same plan for the canvas, on the source counter's scene.
      overlay:{sceneId:source.parent.id,...collisionOverlay({sourceShape,targetShape,scale:sourceShape.scale,sideA,sideB,selected,result,finalSpeedA,finalSpeedB,longA,longB})}};
  } catch(error) {return {ready:false,text:rejectionText(error)+"."};}
}
// A speed after a collision keeps the vehicle's direction sign.
// The optional concussion roll for one vehicle's people, from how much its speed changed.
const ramConcussionFor=async(vehicle,change,state)=>({...await rollRamConcussion({state,vehicle,people:occupants(vehicle,state),driverId:controllerId(vehicle.system),sidecarRider:sidecarRiderId(vehicle),change,phase:state.phase,roll}),state});
const collisionFinalSpeed=(speed,result)=>(Math.sign(speed||1)*result)||0;
// A collision may stop the craft or leave it slower than swamping alone.
const afterSwamping=(planned,saved)=>(Math.sign(planned)*Math.min(Math.abs(planned),Math.abs(saved)))||0;
function movementReport(a,b,mover,type,result,over,simultaneous,override=null) {
  const {finish,push}=override??impactMovement(type,result,mover,over);
  const who=mover==="A"?a:b;
  return (simultaneous?" Simultaneous contact. The GM chooses which pair goes first.":"")+
    " "+who.name+(finish?type==="sideswipe"?" may finish this move along the other vehicle.":push?" may finish this move, pushing the other vehicle ahead.":" may finish this move.":"'s move ends here.");
}
// Both sides fire on contact, before either takes damage. Only these new hits
// move ahead of the phase queue. Never change the key of a hit already started.
const bombDeps={tokenPose,roll,holds:encounterHolds,queue:followUps};
function bumperContact(actor,token,side,state) {
  const ready=()=>bumperShots(actor.system,operationalItems(actor),side,turnKey(state));
  const charges=ready().filter(rammingBomb);
  const shots=triggeredShots(actor,token,state,()=>ready().filter(item=>!rammingBomb(item)));
  if(charges.length)shots.push({actor,weapon:charges[0],bomb:()=>{
    if(!charges.every(item=>ready().includes(item)))throw new Error("Check the bumper wiring and charge.");
    return detonateBomb(actor,token,charges.map(item=>item.id),side,state,null,bombDeps);
  }});
  return shots;
}

async function answerLosses(watched,state,reports) {
  for(const {actor,trigger,ready} of watched) {
    const available=()=>ready(operationalItems(actor));
    if(!available().length)continue;
    try {
      const token=await tokenFor(actor,null,game.user);
      for(const {weapon,plan} of triggeredShots(actor,token,state,available)) {
        if(!available().includes(weapon))continue;
        const lines=await fireScheduled(actor,weapon,plan,plan,state,{contact:true});
        reports.push(...lines.map(line=>trigger.name+": "+line));
      }
    } catch(error) {
      if(error?.committed||!encounterHolds(state))
        throw Object.assign(new Error("The triggering change was saved. Do not repeat it. Check the automatic response with the GM. "+failureText(error)),{committed:true});
      gmNotice(actor.name+", "+trigger.name+": "+failureText(error));
      reports.push(actor.name+": check the sensor response with the GM.");
    }
  }
}

function triggeredShots(actor,token,state,ready) {
  const weapons=ready();
  return weapons.map(weapon=>({actor,weapon,plan:()=>{
    if(foundry.utils.fromUuidSync(token.uuid)!==token||token.actor!==actor||!ready().includes(weapon))
      throw new Error("The counter, trigger or its weapon changed.");
    const data=weapon.system;
    requireWeaponMount(actor.items.contents,data,actor.system,state);
    if(areaLightShell(data))
      return aimShot(actor,{itemId:weapon.id,tokenUuid:token.uuid},state,game.user,{automatic:true,shared:{settled:true}},{source:token});
    if(!DROPPED_KINDS.includes(data.kind))return planAutomaticShot(actor,weapon,state,game.user,token,{contact:true});
    spendShot({ammunition:ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,turnKey:turnKey(state),automatic:true,durability:data.durability.value});
    return aimDrop(actor,weapon,{tokenUuid:token.uuid},state,game.user,{source:token});
  }}));

}

async function prepareBumperFire(shots,state) {
  if(!shots.length)return;
  if(state.hitStarted||(state.pending.length&&hasHitRecord(pendingHitKey(state))))
    throw new Error("Resolve the started hit before firing bumper triggers.");
  await ensureHitStore();
}

async function fireBumpers(shots,state,reports) {
  const earlier=state.pending.length;
  for(const {actor,weapon,plan,bomb} of shots) {
    try {
      assertSupportedRecord(actor);
      const lines=bomb?await bomb():await fireScheduled(actor,weapon,plan,plan,state,{contact:true});
      reports.push(...lines.map(line=>"Bumper trigger: "+line));
    } catch(error) {
      if(error?.committed||!encounterHolds(state))throw error;
      gmNotice(actor.name+", "+weapon.name+": "+failureText(error));
      reports.push(actor.name+": check the bumper trigger with the GM.");
    }
  }
  const queue=state.pending.splice(earlier);
  if(!queue.length)return;
  state.pending.unshift(...queue);
  if(earlier)await saveEncounter(state);
  while(queue.length) {
    const hit=queue.shift();
    if(state.pending[0]?.queueId!==hit.queueId)throw new Error("Check the order of the bumper hits before applying collision damage.");
    const known=new Set(state.pending.map(entry=>entry.queueId).filter(Boolean));
    await resolveQueueHead(state,reports,undefined,{contact:true});
    const added=state.pending.filter(entry=>entry.queueId&&!known.has(entry.queueId));
    if(added.length) {
      const addedIds=new Set(added.map(entry=>entry.queueId));
      const rest=state.pending.filter(entry=>!addedIds.has(entry.queueId));
      const pendingIds=new Set(rest.map(entry=>entry.queueId));
      queue.splice(0,queue.length,...queue.filter(entry=>pendingIds.has(entry.queueId)),...added);
      const ahead=queue.length-added.length;
      state.pending.splice(0,Infinity,...rest.slice(0,ahead),...added,...rest.slice(ahead));
      if(rest.length>ahead)await saveEncounter(state);
    } else if(queue.length) {
      const pendingIds=new Set(state.pending.map(entry=>entry.queueId));
      queue.splice(0,queue.length,...queue.filter(entry=>pendingIds.has(entry.queueId)));
    }
  }
}

function isAuthorizedBoundaryDefender(user,{actorA,actorB,tokenA,tokenB,geometry}) {
  if(!user)return false;
  if(user.isGM)return true;
  const owns=(actor,token)=>Boolean(actor?.testUserPermission?.(user,"OWNER")&&(!token||token.testUserPermission?.(user,"OWNER")));
  if(geometry?.rammer==="A")return owns(actorB,tokenB);
  if(geometry?.rammer==="B")return owns(actorA,tokenA);
  return owns(actorB,tokenB)||owns(actorA,tokenA);
}

function boundaryLiveContext(actor,source,target,state,defenderId=null) {
  if(!actor||actor.type!=="vehicle"||actor.system?.destroyed)return null;
  if(!source||source.documentName!=="Token"||source.actor?.uuid!==actor.uuid)return null;
  if(!target||target.documentName!=="Token"||target.actor?.type!=="vehicle"||target.actor.system?.destroyed||target.parent?.id!==source.parent?.id||target.id===source.id)return null;
  if(source.parent?.tokens?.get&&(source.parent.tokens.get(source.id)!==source||source.parent.tokens.get(target.id)!==target))return null;
  if(state?.active&&(!state.participants?.includes(actor.uuid)||!state.participants?.includes(target.actor.uuid)))return null;
  const sourceShape=tokenPose(source),targetShape=tokenPose(target);
  const bodyA=actor.system.design.body,bodyB=target.actor.system.design.body;
  const layoutOf=(body,shape,bed)=>isLongBody(body)&&(isTruckBody(body)?counterLayout(body,shape.length,shape.width,bed):true);
  const longA=layoutOf(bodyA,sourceShape,actor.system.design.bed),longB=layoutOf(bodyB,targetShape,target.actor.system.design.bed);
  const geometry=counterCollisionGeometry(sourceShape,targetShape,{speedA:actor.system.speed,speedB:target.actor.system.speed,longA,longB});
  const geometryRevision=computeBoundaryGeometryRevision({
    tokenAUuid:source.uuid,tokenBUuid:target.uuid,
    shapeA:sourceShape,shapeB:targetShape,
    speedA:actor.system.speed,speedB:target.actor.system.speed,
    longA,longB,geometry
  });
  const defenderUser=defenderId?game.users.get(defenderId):null;
  return {
    encounterId:state?.id??"",
    phase:state?.active?phaseKey(state):"",
    contact:contactKey(actor.uuid,target.actor.uuid),
    tokenAUuid:source.uuid,
    tokenBUuid:target.uuid,
    geometry,
    geometryRevision,
    defenderAuthorized:defenderId?isAuthorizedBoundaryDefender(defenderUser,{actorA:actor,actorB:target.actor,tokenA:source,tokenB:target,geometry}):undefined,
    sourceShape,
    targetShape
  };
}

export function boundaryCollisionPreview(actor,{tokenUuid,targetUuid}={},state=encounter()) {
  if(!state?.active||!actor||actor.type!=="vehicle")return null;
  const source=tokenUuid?foundry.utils.fromUuidSync(tokenUuid):singleCounter(actor)?foundry.utils.fromUuidSync(singleCounter(actor)):null;
  const target=targetUuid?foundry.utils.fromUuidSync(targetUuid):null;
  const live=boundaryLiveContext(actor,source,target,state);
  if(!live)return null;
  const pending=state.boundaryCollisions?.[live.contact]??null;
  return {
    encounterId:live.encounterId,
    phase:live.phase,
    contact:live.contact,
    tokenAUuid:live.tokenAUuid,
    tokenBUuid:live.tokenBUuid,
    border:live.geometry?.border===true,
    geometry:live.geometry,
    geometryRevision:live.geometryRevision,
    defenderActorUuid:live.geometry?.rammer==="B"?actor.uuid:target.actor.uuid,
    pendingDecision:pending
  };
}

export const BOUNDARY_COLLISION_QUERY=`${ID}.boundaryCollision`;
export async function recordBoundaryCollision(actor,payload={},user=game.user) {
  return serialGM(async()=>{
    if(!primaryGM())throw new Error("Only the active GM records boundary collision decisions.");
    const state=encounter();
    if(!state.active||!actor||actor.type!=="vehicle"||!state.participants.includes(actor.uuid))throw new Error("Start an encounter including this vehicle first.");
    if(payload.phase&&payload.phase!==phaseKey(state))throw new Error("This boundary collision choice belongs to an earlier phase; refresh and try again.");
    const sourceUuid=payload.tokenAUuid??payload.tokenUuid??singleCounter(actor);
    const targetUuid=payload.tokenBUuid??payload.targetUuid;
    const source=sourceUuid?await fromUuid(sourceUuid):null,target=targetUuid?await fromUuid(targetUuid):null;
    if(!source||source.documentName!=="Token"||source.actor?.uuid!==actor.uuid)throw new Error("Select the first vehicle's scene counter.");
    if(!target||target.documentName!=="Token"||target.actor?.type!=="vehicle"||target.parent.id!==source.parent.id||target.id===source.id)throw new Error("Choose another vehicle in this scene.");
    if(target.actor.uuid===actor.uuid)throw new Error("Collision participants must use distinct vehicle records, not two linked counters for one vehicle.");
    const live=boundaryLiveContext(actor,source,target,state,user?.id);
    if(!live?.geometry)throw new Error("Position the counters at actual contact before classifying a boundary collision.");
    if(live.geometry.border!==true)throw new Error("The counters are not on a collision arc boundary.");
    if(!isAuthorizedBoundaryDefender(user,{actorA:actor,actorB:target.actor,tokenA:source,tokenB:target,geometry:live.geometry}))throw new Error("Only the struck defender (or GM) may classify a boundary collision.");
    const prior=findContact(state.collisionContacts,actor.uuid,target.actor.uuid);
    const admission=isNewBlow(prior,source,live.sourceShape,live.targetShape)?"new":contactAdmission(prior);
    if(admission!=="new")throw new Error("This contact is already recorded and cannot accept a new boundary classification.");
    if(payload.geometryRevision!==undefined&&payload.geometryRevision!==live.geometryRevision)throw new Error("Boundary collision decision invalidated (geometry-changed): the counter positions, headings, or speeds changed before recording.");
    const decision=createBoundaryDecision({
      encounterId:live.encounterId,
      phase:live.phase,
      contact:live.contact,
      tokenAUuid:live.tokenAUuid,
      tokenBUuid:live.tokenBUuid,
      defenderId:user.id,
      geometryRevision:live.geometryRevision,
      selectedType:payload.selectedType
    });
    state.boundaryCollisions={...(state.boundaryCollisions??{}),[decision.contact]:{...decision}};
    await saveEncounter(state);
    return {
      ...decision,
      report:`Boundary collision choice recorded by ${user.name??user.id}: ${decision.selectedType} for ${actor.name} and ${target.actor.name}.`
    };
  });
}

export async function resolveBoundaryCollisionQuery(data,{user}={}) {
  const requester=game.users.get(user?.id);
  if(!requester)throw new Error("The authenticated requesting user is unavailable.");
  const actor=typeof data?.actorUuid==="string"?await fromUuid(data.actorUuid):null;
  return recordBoundaryCollision(actor,data?.payload??{},requester);
}

export async function requestBoundaryCollision(actorUuid,payload={}) {
  const gm=game.users.activeGM;
  if(!gm)throw new Error("A connected GM is required to record a boundary collision choice.");
  const data=JSON.parse(JSON.stringify({actorUuid,payload}));
  return gm.id===game.user.id?resolveBoundaryCollisionQuery(data,{user:game.user}):askGM(gm,BOUNDARY_COLLISION_QUERY,data,"The GM's client didn't answer in time; check the encounter before retrying.");
}

function assertBoundaryDecisionCurrent(decision,state) {
  const savedDecision=state?.boundaryCollisions?.[decision.contact]??null;
  if(!savedDecision)throw new Error("Boundary collision decision invalidated (decision-missing): no authoritative saved boundary decision exists for this contact.");
  let current;
  try{current=readBoundaryDecision(savedDecision);}
  catch{throw new Error("Boundary collision decision invalidated (decision-superseded): the saved boundary decision record is no longer valid.");}
  if(JSON.stringify(current)!==JSON.stringify(decision)) {
    throw new Error("Boundary collision decision invalidated (decision-superseded): a newer defender choice was recorded for this contact.");
  }
}

async function collide(actor,payload,state,user) {
  requireGM(user);
  const source=await tokenFor(actor,payload.tokenUuid,user),target=await fromUuid(payload.targetUuid);
  if(pedestrianTarget(target)) {
    const {heading,plan}=planPedestrianCollision(actor,source,target,payload,state);
    return `${(await hitPedestrian(actor,source,target,plan,state,{heading},pedestrianDeps())).join("; ")}. Continued contact is recorded and will not count as a new collision.${aloftNote(actor)}`;
  }
  const hasBoundaryInput=payload.boundaryDecision!=null||payload.geometryRevision!=null||payload.useBoundaryDecision===true;
  let acceptedBoundary=null,effectivePayload=payload;
  if(hasBoundaryInput) {
    const pairKey=target?.actor?.uuid?contactKey(actor.uuid,target.actor.uuid):"";
    const candidate=payload.boundaryDecision??(pairKey?state.boundaryCollisions?.[pairKey]:null);
    const liveDequeue=boundaryLiveContext(actor,source,target,state,candidate?.defenderId);
    if(!liveDequeue)throw new Error("Boundary collision decision invalidated (token-mismatch): the collision counters are unavailable.");
    if(payload.geometryRevision!=null&&candidate&&payload.geometryRevision!==candidate.geometryRevision)throw new Error("Boundary collision decision invalidated (geometry-changed): payload geometry revision does not match the recorded decision.");
    acceptedBoundary=assertBoundaryDecision(candidate,liveDequeue);
    assertBoundaryDecisionCurrent(acceptedBoundary,state);
    if(payload.type!==undefined&&payload.type!=="auto"&&payload.type!==acceptedBoundary.selectedType)throw new Error("Boundary collision decision invalidated (type-mismatch): requested collision type does not match the defender's recorded choice.");
    effectivePayload={...payload,type:acceptedBoundary.selectedType,sideA:payload.sideA??"auto",sideB:payload.sideB??"auto"};
  }
  const {mover,simultaneous,sourceShape,targetShape,geometry,selected,sideA,sideB,massA,massB,input,runOver,nameA:placeA,nameB:placeB}=planVehicleCollision(actor,source,target,effectivePayload,state);
  // A crash after the collision travels the way each vehicle was moving:
  // backwards for a reversing vehicle.
  const headingA=travelHeadingOf(sourceShape.pose,actor.system.speed),headingB=travelHeadingOf(targetShape.pose,target.actor.system.speed);
  const initial=collisionResult(input);
  const formula=ramFormula(initial.dice),damage=await roll(formula);
  // Spikes at the contact facing add one die to the damage their vehicle gives;
  // an impact with no damage dice gives no damage to add to.
  const spikesA=initial.dice.count&&bumperSpikesAtContact(actor.items.contents,sideA)?await roll("1d6"):null;
  const spikesB=initial.dice.count&&bumperSpikesAtContact(target.actor.items.contents,sideB)?await roll("1d6"):null;
  // A vehicle on a lightweight frame takes double damage in a collision (Compendium 1990 p. 50).
  const result=(raw=>({...raw,damageA:frameDamage(raw.damageA,actor.system.design),damageB:frameDamage(raw.damageB,target.actor.system.design)}))(collisionResult({...input,damageRoll:damage.total,spikeA:spikesA?.total??0,spikeB:spikesB?.total??0}));
  // Run over (Compendium 1990 p. 19): one die. The small vehicle stops and takes twice its damage, shared over the
  // whole vehicle; the big one adds a hazard to its own and drives on over the counter.
  const overDie=runOver?await roll("1d6"):null,over=overDie&&runOverRoll(overDie.total)?runOver.over:null;
  const massive=!over&&worldPublications().has(TRUCK_STOP_SOURCE.publication)?massiveCollisionOutcome({type:selected.type,mover,rammer:"A",weightA:input.weightA,weightB:input.weightB,speedA:input.speedA,speedB:input.speedB}):{applies:false};
  if(massive.applies){result.speedA=massive.speedA;result.speedB=massive.speedB;result.hazardA=massive.hazardA;result.hazardB=massive.hazardB;}
  const massiveReport=massiveCollisionNote(massive,actor.name,target.actor.name);
  const flat=over==="A"?actor:over==="B"?target.actor:null,flatShares=flat?runOverShares(over==="A"?result.damageA:result.damageB,bodyFacings(flat.system.design.body)):[];
  // Being stopped never makes its hazard less than the ordinary collision's.
  if(over==="A"){result.speedA=0;result.hazardA=Math.max(result.hazardA,Math.ceil(input.speedA/10));result.hazardB+=runOver.hazard;}
  if(over==="B"){result.speedB=0;result.hazardB=Math.max(result.hazardB,Math.ceil(input.speedB/10));result.hazardA+=runOver.hazard;}
  const overReport=!overDie?"":over?` Run-over die ${overDie.total}: ${flat.name} is run over. It stops and takes twice its damage, ${flatShares.reduce((sum,share)=>sum+share.amount,0)}, shared over the whole vehicle (${flatShares.map(share=>`${share.place} ${share.amount}`).join(", ")||"none"}); ${(over==="A"?target.actor:actor).name} drives on over its counter with a D${runOver.hazard} hazard added.`:` Run-over die ${overDie.total}: not run over; an ordinary collision.`;
  // Optional concussion (pp. 21-22), rolled with the damage. In a T-bone both use the rammer's speed change; the plan
  // above makes that always vehicle A.
  // A vehicle run over in a T-bone is stopped, so its own speed change counts when it is the greater.
  const changeA=Math.abs(result.speedA-input.speedA),ownB=Math.abs(result.speedB-input.speedB),changeB=selected.type==="t-bone"?(over==="B"?Math.max(changeA,ownB):changeA):ownB;
  const stunA=await ramConcussionFor(actor,changeA,state),stunB=await ramConcussionFor(target.actor,changeB,state);
  result.hazardA+=stunA.hazard;result.hazardB+=stunB.hazard;
  const stunReport=[stunA.report,stunB.report].filter(Boolean).map(text=>` ${text}`).join("");
  const spikeReport=[spikesA&&`${actor.name} bumper spikes ${rollReport("1d6",spikesA)}`,spikesB&&`${target.actor.name} bumper spikes ${rollReport("1d6",spikesB)}`].filter(Boolean).join("; ");
  const hitA={side:sideA,amount:result.damageA,collision:true,cause:"ram"},hitB={side:sideB,amount:result.damageB,collision:true,cause:"ram"};
  // A vehicle run over takes its shares place by place instead of the one hit, each read as it is applied.
  const shareHits=flatShares.map(share=>({side:share.place,amount:share.amount,collision:true,cause:"ram"}));
  const shots=[...bumperContact(actor,source,sideA,state),...bumperContact(target.actor,target,sideB,state)];
  await prepareBumperFire(shots,state);
  const preparedA=over==="A"||shots.length?null:await prepareVehicleDamage(actor,hitA,state);
  const preparedB=over==="B"||shots.length?null:await prepareVehicleDamage(target.actor,hitB,state);
  if(!shots.length)for(const hit of shareHits)await prepareVehicleDamage(flat,hit,state);
  // Keep the direction sign for both the update and any recovery report.
  let finalSpeedA=collisionFinalSpeed(actor.system.speed,result.speedA),finalSpeedB=collisionFinalSpeed(target.actor.system.speed,result.speedB);
  // Final pre-write validation boundary for accepted boundary decisions (UX6-B3):
  // revalidate encounter, phase, ordered token identities, defender authority,
  // current boundary geometry, and revision after async rolls, immediately before
  // recording the "applying" contact. Any mismatch invalidates with zero damage
  // and zero contact mutation.
  if(acceptedBoundary) {
    const latestState=encounter();
    const latestSource=foundry.utils.fromUuidSync(source.uuid);
    const latestTarget=foundry.utils.fromUuidSync(target.uuid);
    const livePreWrite=boundaryLiveContext(actor,latestSource,latestTarget,latestState,acceptedBoundary.defenderId);
    if(!livePreWrite)throw new Error("Boundary collision decision invalidated (token-mismatch): the collision counters changed during resolution.");
    assertBoundaryDecision(acceptedBoundary,livePreWrite);
    assertBoundaryDecisionCurrent(acceptedBoundary,latestState);
    const latestPrior=findContact(latestState.collisionContacts,actor.uuid,target.actor.uuid);
    const latestAdmission=isNewBlow(latestPrior,latestSource,livePreWrite.sourceShape,livePreWrite.targetShape)?"new":contactAdmission(latestPrior);
    if(latestAdmission!=="new")throw new Error("Boundary collision decision invalidated (contact-changed): a contact record appeared during resolution.");
  }
  // Record the contact as "applying" before the first effect. If this save
  // fails nothing has been applied and an ordinary retry resolves it once.
  // Once it succeeds, a repeated command is refused until the record reads
  // "applied" (all effects saved) or a phase end, so an interrupted collision
  // never applies twice. Later saves of this encounter object carry the record.
  state.collisionContacts=recordContact(state.collisionContacts,{actors:[actor.uuid,target.actor.uuid],tokens:[source.uuid,target.uuid],scene:source.parent.id,turn:state.turn,phase:state.phase});
  const pairBoundaryKey=contactKey(actor.uuid,target.actor.uuid);
  if(state.boundaryCollisions?.[pairBoundaryKey])delete state.boundaryCollisions[pairBoundaryKey];
  if(acceptedBoundary&&acceptedBoundary.contact!==pairBoundaryKey&&state.boundaryCollisions?.[acceptedBoundary.contact])delete state.boundaryCollisions[acceptedBoundary.contact];
  await saveEncounter(state);
  const movement=massive.applies?{finish:mover===massive.heavy?massive.heavyFinishes:false,push:mover===massive.heavy&&massive.push}:impactMovement(selected.type,result,mover,over),flightReports=[];
  // Each vehicle is struck by the other (issue #590).
  for(const [from,to] of [[actor,target.actor],[target.actor,actor]])noteStruck({vehicle:from.uuid,person:null,skill:null,hand:false},to.uuid);
  try {
    await refreshHandlingEquipment(actor);
    // Use the armor and internals remaining after both triggers have fired.
    if(shots.length) {
      const reports=[];
      await fireBumpers(shots,state,reports);
      flightReports.push(" "+reports.join(" "));
    }
    // An earlier share may have reached the same internal parts. Read each again.
    const applyShares=async vehicle=>{for(const hit of shareHits)await damageVehicle(vehicle,hit,state);};
    if(over==="A")await applyShares(actor);
    else await damageVehicle(actor,hitA,state,preparedA);
    if(over==="B")await applyShares(target.actor);
    else await damageVehicle(target.actor,hitB,state,preparedB);
    await applyRamConcussion(stunA);await applyRamConcussion(stunB);
    const swipe=selected.type==="sideswipe";
    const controlSpeed=async(vehicle,hazard,heading,token,side,planned)=>{
      if(massive.applies&&hazard===0)return planned;
      let speed=planned;
      await applyControl(vehicle,hazard,2,state,heading,{token,fishtailDirection:swipe?awayFrom(side):null,
        onBoatCrash:({update,summary})=>{
          if(update["system.speed"]!==vehicle.system.speed)speed=afterSwamping(planned,update["system.speed"]);
          flightReports.push(` ${vehicle.name}: ${summary}`);
        }});
      return speed;
    };
    finalSpeedA=await controlSpeed(actor,result.hazardA,headingA,source,sideA,finalSpeedA);
    finalSpeedB=await controlSpeed(target.actor,result.hazardB,headingB,target,sideB,finalSpeedB);
    for(const [vehicle,speed,role,counter,shape] of [[actor,finalSpeedA,"A",source,sourceShape],[target.actor,finalSpeedB,"B",target,targetShape]]){
      const drop=collisionDrop(vehicle,counter,shape.scale,state,speed);
      // Foundry can return undefined for an empty diff as well as a
      // cancelled update. Only require a write if something must change.
      const patch=speed===vehicle.system.speed?{}:{"system.speed":speed};
      if(role===mover&&!movement.finish){
        const local=localState(vehicle,state),allowance=vehicleAllowance(vehicle,state,speed);
        if(local.spent<allowance) {
          const waived=waiveMovement(local,state,allowance);
          // A fall writes other fields of this same turn state. Name the movement
          // fields separately so the two updates do not replace one another.
          if(drop?.record) {
            for(const [key,value] of Object.entries({...local,...waived})) {
              if(!sameFacts(vehicle.system.turnState[key],value))patch["system.turnState."+key]=value;
            }
          }
          else patch["system.turnState"]=replace({...local,...waived});
        }
      }
      if(drop?.record)flightReports.push(await saveCollisionDrop(vehicle,counter,drop.record,patch));
      else {
        if(Object.keys(patch).length&&!await vehicle.update(patch))throw new Error("Collision speed and movement were not saved.");
        flightReports.push((drop?.report??"")+aloftNote(vehicle));
      }
      // Propagate collision speed change to the coupled partner while the coupling remains intact (Compendium p. 17).
      const partner=coupledTrailerActor(vehicle)??towingActorOf(vehicle);
      if(partner&&partner.uuid!==actor.uuid&&partner.uuid!==target.actor.uuid&&partner.system.speed!==speed) {
        if(!await partner.update({"system.speed":speed}))throw new Error("Coupled rig collision speed was not saved.");
      }
    }
    await refreshHandlingEquipment(actor);await refreshHandlingEquipment(target.actor);
  } catch(error) {
    throw amendError(error,text=>`${text} The collision (impact ${rollReport(formula,damage)}${spikeReport?`; ${spikeReport}`:""}; planned damage ${result.damageA}/${result.damageB}, final speeds ${finalSpeedA}/${finalSpeedB} mph) is recorded as interrupted and may be partly applied.${overReport}${stunReport} Repeating the command is refused so nothing applies twice; the GM adjudicates the remaining effects with the damage tools.`,COLLISION_STOPPED);
  }
  state.collisionContacts=markContactApplied(state.collisionContacts,actor.uuid,target.actor.uuid);
  const record=state.collisionContacts.find(row=>row.key===contactKey(actor.uuid,target.actor.uuid));
  record.impact={shapes:[sourceShape,targetShape],type:selected.type,sideA,sideB,mover,...movement,over};
  const pushed=movement.push&&!over?mover==="A"?{actor:target.actor,shapes:[sourceShape,targetShape],side:sideB}:{actor,shapes:[targetShape,sourceShape],side:sideA}:null;
  if(pushed)record.impact.pivot=defaultPivot(...pushed.shapes,selected.type,pushed.side);
  const pivotNote=pushed&&pivotChoices(pushed.side,selected.type).length>1?` If it is pushed, ${pushed.actor.name} does this: ${PIVOT_LABELS[record.impact.pivot].toLowerCase()}. Its driver may choose otherwise on its sheet before the push.`:"";
  if(state.vehicleMeetings)state.vehicleMeetings=state.vehicleMeetings.filter(row=>row.key!==record.key);
  try{await saveEncounter(state);}
  catch(error){throw amendError(error,text=>`${text} The collision was fully applied (final speeds ${finalSpeedA}/${finalSpeedB} mph), but its record still reads as interrupted; do not reapply any of its effects.`,COLLISION_STOPPED);}
  const massReport=mass=>`${mass.mass} lb (${mass.origin==="recorded-departure"?"recorded departure":"legacy design estimate with full magazines"})`;
  const sideswipe=selected.type==="sideswipe"?` (${selected.opposite?"opposite":"same"} direction)`:"";
  const derived=selected.derived.filter(field=>field!=="opposite"||selected.type==="sideswipe");
  const geometryReport=geometry?` Counter geometry: ${geometry.type}${geometry.type==="sideswipe"?` (${geometry.opposite?"opposite":"same"} direction)`:""}, facings ${placeLabel(geometry.faceA,actor.system.design.body)}/${placeLabel(geometry.faceB,target.actor.system.design.body)}.${derived.length?` Taken from geometry: ${derived.join(", ")}.`:""}${selected.differences.length?` GM selection differs on ${selected.differences.map(entry=>{const show=value=>entry.field==="opposite"?`${value?"opposite":"same"} direction`:entry.field==="rammer"?(value==="A"?actor.name:target.actor.name):value;return `${entry.field} (${show(entry.selected)}; geometry ${show(entry.geometry)})`;}).join(", ")}.`:""}`:"";
  return `${selected.type}${sideswipe}: ${result.speed} mph impact on facings ${placeA}/${placeB}; ${spikeReport?`${spikeReport}; `:""}${result.damageA}/${result.damageB} damage, final speeds ${finalSpeedA}/${finalSpeedB} mph.${overReport}${massiveReport}${stunReport} Mass inputs ${massReport(massA)} / ${massReport(massB)}.${geometryReport} Continued contact is recorded and will not count as a new collision. ${over?"The counters are left as they are: the larger vehicle passes over the smaller.":movementReport(actor,target.actor,mover,selected.type,result,over,false,massive.applies?movement:null).trim()}${pivotNote}${flightReports.join("")}`;
}
// The remaining sections of the fixed-obstacle Region on the token's scene,
// in tabletop inches. None when it is absent, untagged, out of the token's
// elevation range or not a fixed obstacle. An unsupported shape throws.
function fixedObstacleSections(token,regionId,kind,shape) {
  // The fixed-obstacle collision also resolves a crash barrier (#12).
  const kinds=kind==="fixedObstacle"?FIXED_OBSTACLE_KINDS:[kind];
  const entry=collisionRegionSources(token.parent,token).find(source=>source.id===regionId&&kinds.includes(source.terrain?.kind));
  if(!entry)return [];
  const {regions,unsupported:[problem]}=sceneTerrainRegions([entry],shape.scale);
  if(problem)throw new Error(`${problem.name}: ${problem.reason}`);
  return regions;
}
function fixedObstacleRegion(token,regionId,kind="fixedObstacle",shape=tokenPose(token)) {
  const regions=fixedObstacleSections(token,regionId,kind,shape);
  // A breached wall can have several separate pieces with the same document id.
  return regions.length<2?regions[0]??null:regions.find(part=>counterTouchesPolygon(shape,part.points,{tolerance:savedPositionTolerance(shape.scale)}))??null;
}

// Classic p. 22: a vehicle collides with a DP-rated fixed object. The GM
// classifies it as Head-On or Sideswipe and, for a Head-On, enters the
// obstacle's DM for the Temporary Speed Table. Writes follow the vehicle
// collision: the contact is recorded as "applying" before the first effect,
// the Region's remaining DP is read back after saving, and an interrupted
// collision is never repeated.
// Classic p. 24 with Sacha's ruling of 2026-12-24: a vehicle under 25 mph
// trying to cross a 2-4 ft ditch, or one over 4 ft without a ramp, falls in
// and hits the far wall at full speed. The "ditch" mode resolves that through
// the same path as a Head-On with a fixed object that does not break: the
// vehicle takes the full ram damage for its speed and stops; the ditch Region
// is not written.
// Classic p. 37 with Sacha's 2026-12-23 decision (#13): the "rubble" mode is
// a vehicle's collision with rubble its forced movement reached. Rubble is an
// immovable object that never breaks: Head-On or Sideswipe as usual, the
// vehicle takes all the ram damage it gives, and the Region is not written.
// The fixed-obstacle, ditch or rubble collision's refusals that come before any
// fingerprint, roll or write, in the command's order, from the source
// counter's saved state: the Region chosen, actual contact, earlier contact
// with it, the ditch-fall speed and width, the collision selection and a
// ramplate at the contact face. The command and the sheet's live preview
// (fixedObstaclePreview) both run it, so the two cannot drift apart.
function planFixedObstacleCollision(actor,source,payload,state,mode,impactSpeed=actor.system.speed) {
  const scene=source.parent,ditch=mode==="ditch",rubble=mode==="rubble";
  const choices=(ditch?ditchFallChoices:rubble?rubbleChoices:fixedObstacleChoices)(ditch?terrainRegionSources(scene,source):collisionRegionSources(scene,source));
  if(!choices.tagged)throw new Error(ditch?NO_DITCH:rubble?NO_RUBBLE:NO_FIXED_OBSTACLE);
  const obstacle=typeof payload.regionId==="string"?fixedObstacleRegion(source,payload.regionId,ditch?"ditch":rubble?"rubble":"fixedObstacle"):null;
  // Same availability text as the sheet when only unusable obstacles exist.
  if(!obstacle)throw new Error(choices.available?(ditch?CHOOSE_DITCH:rubble?CHOOSE_RUBBLE:CHOOSE_OBSTACLE):choices.status);
  const document=scene.regions.get(obstacle.id),reference=regionReference(scene.id,obstacle.id);
  const shape=tokenPose(source);
  if(!counterTouchesPolygon(shape,obstacle.points,{tolerance:savedPositionTolerance(shape.scale)}))throw new Error(`Position the counter at actual contact with ${obstacle.name} before resolving a collision.`);
  // Classic p. 20: sliding along an object is not a new collision.
  const prior=findContact(state.collisionContacts,actor.uuid,reference);
  const admission=contactAdmission(prior);
  if(admission==="interrupted")throw new Error(`The collision between ${actor.name} and ${obstacle.name} in turn ${prior.turn}, phase ${prior.phase} was interrupted and may be partly applied. Repeating it would apply effects twice, so it is refused; the GM adjudicates the remaining effects with the damage tools. A phase end clears this record once the counter is clear of the obstacle.`);
  if(admission==="continued")throw new Error(`${actor.name} has stayed in contact with ${obstacle.name} since their collision in turn ${prior.turn}, phase ${prior.phase}. Continued contact is not a new collision, so no damage or speed change applies. A new collision is possible after a phase end finds the counter clear of the obstacle.`);
  assertContactCapacity(state.collisionContacts,actor.uuid,reference);
  // A fall meets the far wall head-on with the leading face; nothing is chosen.
  // Whether this speed and ditch make a fall at all is settled first, so the
  // GM gets that reason rather than an equipment refusal.
  if(ditch)assertDitchFall({speed:Math.abs(actor.system.speed),widthFeet:obstacle.widthFeet,hasRamp:Boolean(obstacle.hasRamp)});
  const selected=ditch?{type:"head-on",side:actor.system.speed<0?"rear":"front",derived:["side"],obstacleDm:null,obstacleDmLabel:null}:rubble?selectRubbleCollision(payload,{speed:actor.system.speed}):selectFixedObstacleCollision(payload,{speed:impactSpeed,wall:obstacle.wall??null,unbreakable:obstacle.kind==="crashBarrier",dm:obstacle.dm??null});
  // A long vehicle's side is two armor places: the half nearer the obstacle is the one struck (Compendium 1990 p. 63).
  // A truck's side divides where its cab ends, and a bare cab has no bed to strike.
  if(isTruckBody(actor.system.design.body)&&!actor.system.design.bed)selected.side=contactPlace(selected.side,0,counterLayout(actor.system.design.body,shape.length,shape.width,""));
  else if(isLongBody(actor.system.design.body)&&["left","right"].includes(selected.side))selected.side=facingHalf(selected.side,longSideHalf(shape,selected.side,obstacle.points,isTruckBody(actor.system.design.body)?TRUCK_CAB_SHARE:0.5));
  // The place's name for reports: "back left" on a long vehicle, "bed left" on a truck.
  selected.sideName=placeLabel(selected.side,actor.system.design.body);
  // A working front ramplate at a front Head-On (Classic p. 57; Sacha's ruling of 2026-12-25) counts against a
  // fixed obstacle, an arena wall or a crash barrier. A ditch wall and rubble are not in the ruling: left to the GM.
  const ram=ramplateAtContact(actor.items.contents,selected.side);
  if(ram&&(ditch||rubble))throw new Error(RAMPLATE_NOT_AUTOMATED);
  const ramplate=Boolean(ram)&&selected.type==="head-on";
  return {scene,choices,obstacle,document,reference,shape,prior,selected,ramplate};
}
// The fixed-obstacle (mode "obstacle"), ditch-fall ("ditch") or rubble ("rubble") command's
// refusal for the counter, chosen Region and selection, or its plan before any
// dice: planFixedObstacleCollision and the impact the command would roll for.
// Contact is read from the counter's saved position, as the command reads it.
export function fixedObstaclePreview(actor,{tokenUuid,mode="obstacle",...selection}={}) {
  try {
    const state=encounter(),ditch=mode==="ditch",rubble=mode==="rubble";
    requireEncounter(actor,state);
    const source=tokenUuid?foundry.utils.fromUuidSync(tokenUuid):null;
    if(!source||source.documentName!=="Token"||source.actor?.uuid!==actor.uuid)return {ready:false,text:`Choose your counter on this scene to preview a ${ditch?"ditch fall":"collision"}.`};
    const {obstacle,selected,ramplate}=planFixedObstacleCollision(actor,source,selection,state,mode);
    const speed=Math.abs(actor.system.speed),design=designFor(actor),mass=collisionMass(actor.system,()=>design.weight);
    const initial=ditch?ditchFallCollision({speed,weight:mass.mass,widthFeet:obstacle.widthFeet,hasRamp:Boolean(obstacle.hasRamp)}):rubble?rubbleCollision({type:selected.type,speed,weight:mass.mass}):obstacle.kind==="crashBarrier"?crashBarrierCollision({type:selected.type,speed,weight:mass.mass,ramplate}):fixedObstacleCollision({type:selected.type,speed,weight:mass.mass,dp:obstacle.dp,obstacleDm:selected.obstacleDm,wall:obstacle.wall??null,ramplate});
    const dice=`impact damage ${ramFormula(initial.dice)}, rolled when resolved`,barrierRam=ramplate?"; the front ram plate halves the vehicle's damage again":"",ram=ramplate?"; the front ram plate doubles the damage to the obstacle and halves the vehicle's":"";
    return {ready:true,text:rubble?`Ready: ${selected.type} collision with ${obstacle.name} (rubble, does not break) on the ${selected.sideName} facing at ${speed} mph; ${dice}.`:ditch?`Ready: falls into ${obstacle.name} (${obstacle.widthFeet} ft) and hits the far wall head-on with the ${selected.sideName} facing at ${speed} mph; ${dice}.`:obstacle.kind==="crashBarrier"?`Ready: ${selected.type} collision with ${obstacle.name} (crash barrier, does not break) on the ${selected.sideName} facing at ${speed} mph; ${dice}, halved${barrierRam}.`:`Ready: ${selected.type} collision with ${obstacle.name}${obstacle.wall?` (${ARENA_WALL_LABELS[obstacle.wall]}, ${obstacle.dp} DP, which a crash doesn't lower)`:""} on the ${selected.sideName} facing at ${speed} mph${selected.obstacleDmLabel?`, obstacle DM ${selected.obstacleDmLabel}`:""}; ${dice}${ram}.`};
  } catch(error) {return {ready:false,text:rejectionText(error)+"."};}
}
// `automatic`: the game resolves it for a move that reached the obstacle, so the mover need not be the GM.
async function collideFixedObstacle(actor,payload,state,user,mode="obstacle",{automatic=false,heading=null,surface=null,crossing=null,impactSpeed=undefined,tumbling=false}={}) {
  const watch={id:foundry.utils.randomID(),counts:new Map()};editWatches.add(watch);
  const moving={heading,surface,crossing,impactSpeed,tumbling};
  try{return (await resolveFixedObstacle(actor,payload,state,user,watch,mode,automatic,moving))+(moving.dropReport??"")+(moving.dropped?"":aloftNote(actor));}
  finally{editWatches.delete(watch);}
}
// A move that drove into a fixed obstacle, wall or crash barrier (Classic p. 22; Sacha's rulings of 2026-12-25,
// issue #22). The counter is put where it met the object, and the crash is resolved by the collision rules the
// GM's control uses: head-on when it met the face at 45 degrees or steeper, a scrape when shallower. Head-on, or
// through a plain object that breaks, the move ends there. A double wall breach can continue the move.
// A scrape along a face that holds turns the vehicle along the
// face, and it finishes the move's distance along it. `outcome` is processZones's and is updated to where the
// vehicle ends. Anything the rules refuse is left with the GM, with the reason.
const OBSTACLE_SLIDE_CLEARANCE_PX=1;
// In the air (aloft: the fall and how far along it the contact came) the same applies, except that what the slide
// meets is judged by the vehicle's height, and a vehicle already tumbling out of control is not turned along a face.
function obstacleReport(road,actor,outcome,crash) {
  for(let i=road.length-1;i>=0;i--) {
    if(outcome.continued&&outcome.afterObstacle?.includes(road[i]))road.splice(i,1);
    else if(crash.resolved&&road[i].startsWith(`${actor.name}, ${outcome.obstacle.name}`))road[i]=road[i].replace("; resolve it with the collision tools","");
  }
  road.push(...crash.reports);
}
async function strikeObstacle(actor,token,path,outcome,state,user,aloft=null,tumbling=false,motion=null,visited=new Set()) {
  const {regionId,name}=outcome.obstacle,at=outcome.end,shape={...tokenPose(token),pose:at};
  // The way it travelled: the line from where the move began to where it met the object, which is not the way a
  // drifting counter faces. A move that had not left its place uses its facing.
  const dx=at.x-path[0].x,dy=at.y-path[0].y,heading=motion?.heading??(Math.hypot(dx,dy)>1e-6?((Math.atan2(dx,-dy)*180/Math.PI)%360+360)%360:travelHeadingOf(at,actor.system.speed));
  const left=reason=>`${actor.name}, ${name}: ${reason}; the GM resolves it with the collision tools`;
  let impact,region;
  try {
    region=fixedObstacleRegion(token,regionId,"fixedObstacle",shape);
    if(!region)return {resolved:false,reports:[left("the obstacle could not be read for this counter")]};
    impact=obstacleImpact(shape,heading,region.points);
    await updatePose(token,at,shape.scale);
  } catch(error) {return {resolved:false,reports:[left(`not resolved by the game (${rejectionText(error)})`)]};}
  // The counter stands at the object. The move counts as settled there (its surface taken from that place) only once
  // nothing is left for the GM to place: until then the halt stays recorded and the surface waits.
  const settled=()=>Object.assign(outcome,{halted:null,end:at});
  const speedBefore=actor.system.speed,crashBefore=JSON.stringify(actor.system.turnState?.crash??null),reports=[];
  // The ground the vehicle has actually covered, for the scene-edge check: up to the object, then any slide.
  const travelled=[path[0],at];
  // In the air the road below adds nothing to the check.
  let surface=null;if(!aloft)try{surface=surfaceReader(actor,token,{tokenPose})(at)??null;}catch{/* the recorded surface is used */}
  const crossing={at};
  try{reports.push((await collideFixedObstacle(actor,{tokenUuid:token.uuid,regionId,type:impact.type,side:impact.side??"auto"},state,user,"obstacle",{automatic:true,heading,surface,crossing,impactSpeed:motion?.speed,tumbling:tumbling||aloft?.tumbling})).replace(" The GM positions the counter.","").replace(/\.$/,""));}
  // A refusal for continued contact settles it: nothing is left for the GM's collision tools.
  catch(error){const text=rejectionText(error),continued=/Continued contact is not a new collision/.test(text);if(continued)settled();return {resolved:continued,reports:[`${actor.name}, ${name}: the counter is placed where it met the obstacle; ${text}`]};}
  const what=impact.type==="head-on"?`met at ${Math.round(impact.angle)} degrees to its face, head-on`:`met at ${Math.round(impact.angle)} degrees to its face, a scrape`;
  reports.unshift(`${actor.name}, ${name}: ${what}; the counter is placed where it met the obstacle`);
  // A scrape slides on only along a face still standing, at the speed kept, by a vehicle still under control.
  // A fresh opening may clear the touching corner while the rest of the
  // face still guides the slide.
  let holds;try{holds=fixedObstacleSections(token,regionId,"fixedObstacle",shape).length>0;}catch{holds=true;}
  const through=crossing.breakThrough&&actor.system.speed!==0&&!actor.system.destroyed;
  if((!aloft&&catalogFallSaved(actor))||(!through&&(impact.type!=="sideswipe"||!holds))){settled();return {resolved:true,reports,travelled};}
  if(tumbling||aloft&&(aloft.tumbling||crashBefore!=="null")){settled();reports.push(`${actor.name} is ${aloft?"tumbling ":""}out of control, so ${through?"it cannot continue through":"it is not turned along"} ${name}: its move ends there`);return {resolved:true,reports,travelled};}
  if((!through&&actor.system.speed!==speedBefore)||JSON.stringify(actor.system.turnState?.crash??null)!==crashBefore){settled();return {resolved:true,reports,travelled};}
  const rest=Math.hypot(path.at(-1).x-at.x,path.at(-1).y-at.y),[start,full]=through?[at,path.at(-1)]:slideAlongFace(shape,impact,rest,{clearance:OBSTACLE_SLIDE_CLEARANCE_PX/shape.scale,reversing:speedBefore<0});
  // Something in the way of the slide stops it short (Sacha, 2026-12-25: what the game can work out is not left to
  // the GM). With no room even to turn along the face, the counter stays where it met the object.
  const later=part=>aloft.fraction+(1-aloft.fraction)*part,block=slideBlock(token,[start,full],through?null:region,state,shape,aloft&&(part=>fallBody(token,aloft.fall,later(part))));
  if(block&&!block.upTo){settled();reports.push(through?`${actor.name} cannot continue through ${name} (${block.reason})`:block.unread?`${actor.name}: the way along ${name} could not be checked (${block.reason}), so the counter stays where it met it. The GM may move the counter`:`${actor.name}: ${block.reason}, so there is no room to turn along ${name}; the counter stays where it met it. The GM may move the counter`);return {resolved:true,reports,travelled};}
  const end=block?block.upTo:full;
  // The part of the planned slide actually made: the fall's heights run on only that far.
  const covered=rest>0?Math.hypot(end.x-start.x,end.y-start.y)/rest:1;
  try {
    await updatePose(token,end,shape.scale);
    // Read back: a slide the counter did not make touches nothing along it.
    const now=tokenPose(token).pose;
    if(Math.hypot(now.x-end.x,now.y-end.y)>savedPositionTolerance(shape.scale)||Math.abs(((now.rotation-end.rotation)%360+540)%360-180)>1e-6)throw new Error("the counter did not move to the end of the slide");
    const slid={};
    // The rest of the fall is spent on the slide: its heights run on from the height at contact.
    const rest0=aloft?{...aloft.fall,feetAt:part=>aloft.fall.feetAt(later(part*covered)),...(aloft.fall.heightAt?{heightAt:part=>aloft.fall.heightAt(later(part*covered))}:{})}:null,moved={};
    if(through&&aloft)aloft.options.opened.add(regionId);
    const along=rest>0?(aloft?await fallContacts(actor,token,{air:[start,end],fall:rest0},state,{...aloft.options,placed:moved}):await processZones(actor,token,[start,end],state,slid)):[];
    if(moved.end)slid.end=moved.end;
    const earlier=Boolean(slid.halted||slid.end&&(slid.end.x!==end.x||slid.end.y!==end.y));
    if(earlier)await updatePose(token,slid.end,shape.scale);
    Object.assign(outcome,{halted:slid.halted??null,end:slid.end??end});
    // What the slide met may have changed the encounter (a mine gone off, a field's record): keep it.
    if(rest>0)await saveEncounter(state);
    const stop=slid.end??end;travelled.push(start,stop);
    const went=rest>0?Math.hypot(stop.x-start.x,stop.y-start.y):0;
    if(through) {
      outcome.continued=true;
      outcome.reachedEnd=!block&&!earlier&&!slid.obstacle;
      visited.add(regionId);
      if(!aloft&&slid.obstacle&&visited.has(slid.obstacle.regionId)) {
        obstacleReport(along,actor,slid,{resolved:true,reports:[`${actor.name} still touches ${slid.obstacle.name} at the edge of the opening and stops there`]});
      } else if(!aloft&&slid.obstacle) {
        const next=await strikeObstacle(actor,token,[start,end],slid,state,user,null,false,null,visited);
        obstacleReport(along,actor,slid,next);
        if(next.travelled)travelled.push(...next.travelled.slice(1));
        Object.assign(outcome,{halted:slid.halted,end:slid.end,reachedEnd:Boolean(!block&&next.reachedEnd)});
      }
    }
    if(through)reports.push(`${actor.name} continues ${Math.round(went*100)/100} in. through the opening${block&&!earlier?`, stopping short (${block.reason})`:""}`,...along);
    else reports.push(`${actor.name} is turned along ${name} and slides ${Math.round(went*100)/100} in. along it${block&&!earlier?`, stopping short: ${block.reason}. The GM may move the counter`:""}`,...along);
  } catch(error){
    // Wherever the counter was left, the GM finishes the placement: the halt stays recorded.
    try{outcome.end=tokenPose(token).pose;}catch{}
    reports.push(`${actor.name}: the ${through?"move through":"slide along"} ${name} was not finished (${rejectionText(error)}); the GM places the counter`);
  }
  return {resolved:true,reports,travelled,reachedEnd:outcome.reachedEnd,opened:visited};
}
// What stops a slide: the obstacle itself or another vehicle in the way. Null when the whole slide is clear; else
// the reason and how far the counter gets (upTo, the last clear place; null when it cannot even turn along the face).
// In the air (bodyAt gives the falling body at each part of the slide) only a vehicle at its height is in the way.
const SLIDE_STEP_IN=0.02;
function slideBlock(token,[start,end],region,state,{length,width},bodyAt=null) {
  const steps=Math.max(1,Math.ceil(Math.hypot(end.x-start.x,end.y-start.y)/SLIDE_STEP_IN)),at=index=>({x:start.x+(end.x-start.x)*index/steps,y:start.y+(end.y-start.y)*index/steps,rotation:start.rotation});
  let others;try{others=vehiclesNear(token,state).filter(entry=>bodyAt||!entry.airborne);}catch(error){return {reason:rejectionText(error),upTo:null,unread:true};}
  for(let index=0;index<=steps;index++) {
    const corners=counterCorners(at(index),length,width);
    const other=others.find(entry=>overlaps(corners,counterCorners(entry.pose,entry.length,entry.width))&&(!bodyAt||heightsMeet(bodyAt(index/steps),{elevation:entry.elevation??0,...entry.fall},entry.height)));
    const reason=region&&polygonsOverlapInterior(corners,region.points)?"the obstacle is in the way":other?`${other.document.hidden?"another counter":other.name} is in the way`:null;
    if(reason)return {reason,upTo:index?at(index-1):null};
  }
  return null;
}
async function resolveFixedObstacle(actor,payload,state,user,watch,mode,automatic=false,moving={}) {
  if(!automatic)requireGM(user);
  const ditch=mode==="ditch",rubble=mode==="rubble";
  // The encounter this command was validated against; the live setting must
  // still match it when the collision starts writing.
  const loaded=JSON.parse(JSON.stringify(state));
  const source=await tokenFor(actor,payload.tokenUuid,user);
  const {scene,obstacle,document,reference,shape,prior,selected,ramplate}=planFixedObstacleCollision(actor,source,payload,state,mode,moving.impactSpeed);
  // Sacha's ruling of 2026-12-24 (#12): a crash barrier can't be broken. Like a ditch wall or rubble it takes no
  // damage and is not written; the vehicle takes half its crash damage.
  const barrier=!ditch&&!rubble&&obstacle.kind==="crashBarrier",immovable=ditch||rubble||barrier;
  // A crash the game resolves for a player's own move is written by the GM whose client runs the command, as its
  // other effects are. Checked before anything is written.
  const writer=automatic?game.user:user;
  if(!writer?.isGM)throw new Error(TERRAIN_GM_ONLY);
  watch.region=document?.uuid;
  // One guard for every write. The fingerprint covers every input the outcome
  // depends on, in parts: the token (identity, vehicle, pose, size, elevation,
  // level), the Region (identity, terrain, shape, elevation), the scene (grid
  // scale, level membership), the scene's Drawings (road hazards), the speed, the handling state (handling and
  // turn state) and the rest of the vehicle (system data and items). Before each write all
  // parts must match what this command last saw. Each write names the parts it
  // changes; every other part must be identical after it, and the Region
  // terrain and final speed must be exactly what was written. Handling refreshes
  // and the control roll can change handling. A spill at the control roll must match
  // the dropped cargo exactly. Only damage can otherwise change armor and items.
  // Canonical JSON (sorted keys) so a saved key order never reads as a change.
  const canonical=value=>JSON.stringify(value,(key,item)=>item&&typeof item==="object"&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(name=>[name,item[name]])):item);
  const HANDLING_FIELDS=["handling","handlingClass","equipmentHandling","activeSuspension","turnState"];
  const fingerprint=()=>{
    try {
      const token=scene.tokens.get(source.id),region=scene.regions.get(obstacle.id),pose=token?.toObject?.(true),area=region?.toObject?.(true);
      const {speed:current,...system}=actor.toObject().system;
      const handling=Object.fromEntries(HANDLING_FIELDS.map(name=>[name,system[name]??null]));
      for(const name of HANDLING_FIELDS)delete system[name];
      return {
        token:canonical([token===source,token?.actor?.uuid,pose&&[pose.x,pose.y,pose.rotation,pose.elevation,pose.width,pose.height,pose.level??null]]),
        region:canonical([region===document,area?.flags?.[ID]?.terrain??null,area?.shapes??null,area?.elevation??null]),
        // Contact and eligibility also depend on the grid scale and level membership.
        scene:canonical([scene.grid?.size??null,scene.grid?.distance??null,pose?.level==null||typeof region?.includedInLevel!=="function"?null:region.includedInLevel(pose.level)]),
        // Road hazards add to the control roll's difficulty only through oil,
        // burning oil or ice under the counter (applyControl): those zones, by id and
        // kind, read as applyControl reads them. Hazards elsewhere do not count.
        road:canonical(token?(()=>{const geometry=tokenPose(token);return roadZones(scene,geometry.scale,state,{token}).filter(zone=>["oil","burningOil","ice"].includes(zone.data.kind)&&fieldUnder(token,geometry,zone,geometry.pose)).map(zone=>[zone.drawing.id??null,zone.data.kind]);})():null),
        speed:canonical(current),
        handling:canonical(handling),
        vehicle:canonical([system,actor.items.contents.map(item=>[item.id,item.toObject?.().system??item.system])]),
        // Another user's edit counts even when it leaves the same values.
        remote:canonical([actor.uuid,source.uuid,document.uuid,ENCOUNTER_WATCH].map(uuid=>watch.counts.get(uuid)??0)),
        encounter:canonical(game.settings.get(ID,"encounter")??null)
      };
    } catch {return null;}
  };
  for(const uuid of [actor.uuid,source.uuid,document.uuid,ENCOUNTER_WATCH])if(uuid&&!watch.counts.has(uuid))watch.counts.set(uuid,0);
  const PARTS=["token","region","scene","road","speed","handling","vehicle","remote","encounter"];
  const sameParts=(a,b,skip=[])=>Boolean(a&&b)&&PARTS.every(part=>skip.includes(part)||a[part]===b[part]);
  const baseline=fingerprint();
  if(!baseline)throw new Error(`The counter, ${obstacle.name}, the vehicle or the encounter could not be read, so the collision was not resolved and no dice were rolled.`);
  // Another resolution of this pair may have saved its contact record while
  // this one rolled or waited. Its roll is then the one that counts: this
  // command's numbers are not offered for adjudication or a retry.
  const pairKey=contactKey(actor.uuid,reference),loadedRecord=canonical(readContacts(loaded.collisionContacts).find(record=>record.key===pairKey)??null);
  const rival=()=>{
    let record;try{record=readContacts(game.settings.get(ID,"encounter")?.collisionContacts).find(record=>record.key===pairKey);}catch{return null;}
    return record&&record.operation!==watch.id&&canonical(record)!==loadedRecord?record:null;
  };
  const refusal=fallback=>{
    const record=rival();
    return record?`Another resolution of the collision between ${actor.name} and ${obstacle.name} was recorded while this one was being resolved (turn ${record.turn}, phase ${record.phase}, ${record.status==="applied"?"applied":"in progress or interrupted"}). This command applied no effects and its roll is discarded: do not adjudicate or repeat it; the recorded collision stands.`:fallback;
  };
  const savedSpeed=actor.system.speed,initialSpeed=moving.impactSpeed??savedSpeed,design=designFor(actor),mass=collisionMass(actor.system,()=>design.weight),speed=Math.abs(initialSpeed);
  const input={type:selected.type,speed,weight:mass.mass,dp:obstacle.dp,obstacleDm:selected.obstacleDm,wall:obstacle.wall??null,ramplate};
  const fall={speed,weight:mass.mass,widthFeet:obstacle.widthFeet,hasRamp:Boolean(obstacle.hasRamp)};
  // A ditch that this speed does not fall into is refused here, before any dice.
  const initial=ditch?ditchFallCollision(fall):rubble?rubbleCollision(input):barrier?crashBarrierCollision(input):fixedObstacleCollision(input);
  const formula=ramFormula(initial.dice),damage=await roll(formula);
  // Far ditch walls, rubble and crash barriers take no spike damage.
  const spikes=!immovable&&initial.dice.count&&bumperSpikesAtContact(actor.items.contents,selected.side)?await roll("1d6"):null;
  const signedRoll=damage.dice.reduce((sum,value)=>sum+value,0)+(initial.dice.count?initial.dice.modifier:0);
  const result=(raw=>({...raw,vehicleDamage:frameDamage(raw.vehicleDamage,actor.system.design)}))(ditch?ditchFallCollision({...fall,damageRoll:signedRoll}):rubble?rubbleCollision({...input,damageRoll:signedRoll}):barrier?crashBarrierCollision({...input,damageRoll:signedRoll}):fixedObstacleCollision({...input,damageRoll:signedRoll,spike:spikes?.total??0})),combined=result.combinedRoll;
  const wall=result.breach?document.toObject(true).flags[ID].terrain:null;
  const falls=wall?.collapseAt&&breachCount(wall)+(result.breakThrough?2:1)>=wall.collapseAt;
  if(falls){result.finalSpeed=0;result.stopped=true;}
  // Optional concussion (pp. 21-22), rolled with the damage.
  const stun=await ramConcussionFor(actor,Math.abs(speed-result.finalSpeed),state);
  let hazardReport=stun.report?` ${stun.report}`:"";
  result.hazard+=stun.hazard;
  const objectState=ditch?"the far wall does not break":rubble?"the rubble does not break":barrier?"the barrier does not break":obstacle.wall?"an arena wall's DP is not lowered":result.destroyed?"destroyed":`${result.remainingDp} DP left`;
  // Report the signed modified roll, any spike die and the combined total used.
  const signedReport=`${formula}${damage.dice.length?` [${damage.dice.join(", ")}]`:""} = ${signedRoll}`;
  const impact=`impact ${signedReport}${spikes?`; bumper spikes ${rollReport("1d6",spikes)}`:""}${spikes||signedRoll<0?`; combined ${combined}`:""}${ramplate?"; front ram plate":""}`;
  const hit={side:selected.side,amount:result.vehicleDamage,collision:true,cause:"ram"};
  const prepared=await prepareVehicleDamage(actor,hit,state);
  // The skid slowdown has already been saved. Keep the lower of the two speeds.
  let finalSpeed=(Math.sign(initialSpeed)*Math.min(Math.abs(savedSpeed),result.finalSpeed))||0;
  const conflict=`${obstacle.name}, the counter's position, the vehicle's speed, armor or equipment, or the encounter changed while the collision was being resolved, so its roll (${impact}) is discarded: the damage, speed and hazard depend on what changed. No collision effects were applied; resolve the collision again.`;
  // Without the retry: used where a collision record may remain, and the
  // appended record status says whether a repeat is refused.
  const conflictKept=conflict.replace(/; resolve the collision again\.$/,".");
  if(!sameParts(fingerprint(),baseline)||baseline.encounter!==canonical(loaded))throw new Error(refusal(conflict));
  let expected=baseline,completed="none";
  const terrainLabel=terrain=>terrain?.kind==="crashBarrier"?"a crash barrier":terrain?.kind==="fixedObstacle"?`a fixed obstacle with ${terrain.dp} DP`:terrain?`terrain ${JSON.stringify(terrain)}`:"no terrain tag";
  const outsideRegionEdit=()=>watch.regionSeen===undefined?"":` Another user edited ${obstacle.name} during the collision, leaving it as ${terrainLabel(watch.regionSeen)}; the collision's own save may have written over that edit, so reconcile it.`;
  // The collision's own vehicle writes go through a guarded view of the actor;
  // other code keeps the plain actor. Before each write nothing may have
  // changed since the last one; after it, the write may have changed only the
  // fields it names, those fields must hold the values it sent, and no part
  // the step does not own may differ from the step's start.
  const isPlain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
  const vehicleSource=()=>({system:actor.toObject().system,items:Object.fromEntries(actor.items.contents.map(item=>[item.id,{system:item.toObject?.().system??item.system}]))});
  const changedPaths=(a,b,path,out=[])=>{
    if(isPlain(a)&&isPlain(b)){for(const key of new Set([...Object.keys(a),...Object.keys(b)]))changedPaths(a[key],b[key],path?`${path}.${key}`:key,out);}
    else if(canonical(a)!==canonical(b))out.push(path);
    return out;
  };
  // [path, value] for every field a write names; value is undefined for a deletion.
  // A ForcedReplacement (the crash record, for example) names its whole
  // payload; it is unwrapped so the saved value can be checked against it.
  const Replacement=foundry.data?.operators?.ForcedReplacement;
  const replaced=value=>Boolean(Replacement)&&value instanceof Replacement;
  const unwrap=value=>typeof Replacement.get==="function"?Replacement.get(value):value.value;
  const namedFields=(data,prefix="")=>Object.entries(data??{}).flatMap(([key,value])=>{
    if(!prefix&&key==="items"&&Array.isArray(value))return value.flatMap(({_id,...fields})=>namedFields(fields,"items."+_id+"."));
    const removed=/(^|\.)-=/.test(key),name=`${prefix}${key.replace(/(^|\.)-=/g,"$1")}`;
    if(!removed&&replaced(value)){const payload=unwrap(value);return [[name,payload===undefined?undefined:JSON.parse(JSON.stringify(payload)),"replace"]];}
    return isPlain(value)&&!removed?[[name,undefined,"branch"],...namedFields(value,`${name}.`)]:[[name,removed?undefined:Array.isArray(value)?JSON.parse(JSON.stringify(value)):value]];
  });
  const readPath=(source,path)=>path.split(".").reduce((value,key)=>value?.[key],source);
  const covered=(path,fields)=>fields.some(([name,,kind])=>kind!=="branch"&&(path===name||path.startsWith(`${name}.`)||name.startsWith(`${path}.`)));
  const persisted=(source,fields)=>fields.every(([name,value,kind])=>kind==="branch"||(kind!=="replace"&&value!==null&&typeof value==="object"&&!Array.isArray(value))||canonical(readPath(source,name))===canonical(value));
  const guardWrites=async(step,owns,write)=>{
    const changed=()=>new Error(`${obstacle.name}, the counter or the vehicle changed while ${step}; nothing more was written.`);
    const start=expected;let last=fingerprint(),wrote=false;
    const guarded=(method,fields)=>async(...args)=>{
      if(!sameParts(fingerprint(),last))throw changed();
      // What the write names is read before it runs, since an update may change its own argument.
      const named=fields(args),before=vehicleSource(),result=await tagged[method](...args),after=vehicleSource(),now=fingerprint();
      if(changedPaths(before,after,"").some(path=>!covered(path,named))||!sameParts(now,start,owns))throw changed();
      if(!persisted(after,named))throw new Error(`${actor.name}: a vehicle write while ${step} did not save.`);
      last=now;wrote=true;return result;
    };
    const tagged=taggedDocument(actor,watch.id);
    const writes={
      update:guarded("update",([data])=>namedFields(data)),
      updateEmbeddedDocuments:guarded("updateEmbeddedDocuments",([type,rows])=>type==="Item"?(rows??[]).flatMap(({_id,...data})=>namedFields(data,`items.${_id}.`)):[["documents"]])
    };
    const view=taggedDocument(actor,watch.id,writes);
    await write(view);
    if(wrote&&!sameParts(fingerprint(),last))throw changed();
  };
  // owns: parts the write may change; exact: the value an owned part must then have.
  const commit=async(step,owns,write,exact={})=>{
    if(!sameParts(fingerprint(),expected))throw new Error(`${obstacle.name}, the counter or the vehicle changed before ${step}; nothing more was written.`);
    await guardWrites(step,owns,write);
    const now=fingerprint();
    if(!sameParts(now,expected,owns)||Object.entries(exact).some(([part,value])=>now[part]!==value))throw new Error(`${obstacle.name}, the counter or the vehicle changed while ${step}; nothing more was written.`);
    expected=now;completed=step;
  };
  const regionAfter=()=>{const [identity,,shapes,elevation]=JSON.parse(expected.region);return canonical([identity,terrain,shapes,elevation]);};
  // Lowering DP preserves the object's DM, height and climbing data.
  let terrain=result.destroyed||immovable||obstacle.wall?null:terrainRegionData({...document.toObject(true).flags[ID].terrain,dp:result.remainingDp});
  const travelHeading=moving.heading??travelHeadingOf(shape.pose,initialSpeed);
  let sharedCuts=[];
  if(result.breach) {
    const impact=obstacleImpact(shape,travelHeading,obstacle.points);
    const opening=wallOpening(obstacle.points,impact.point,shape.scale,{outline:obstacle.wallOutline,through:result.breakThrough,heading:travelHeading,centre:moving.crossing?.at??shape.pose,normal:impact.normal});
    if(wall.collapseAt)sharedCuts=sharedImpacts(scene,source,shape.scale,obstacle.id,obstacle.run,impact.point)
      .map(wall=>({wall:{...wall,opening},shared:true,through:result.breakThrough}));
    terrain=wall.collapseAt?breachedBuilding(wall,{...opening,run:obstacle.run,double:result.breakThrough}):{...wall,breaches:[...(wall.breaches??[]),opening]};
  }
  const target=falls?{id:obstacle.id,name:obstacle.name,building:wall,shapes:document.toObject(true).shapes}:null;
  let collapse=null,fallen=[];
  if(falls)try{
    collapse=await planCollapse(scene,target,source.toObject(true),{tokenPose,roll,scale:shape.scale});
    fallen=collapseHits(scene,collapse,{tokenPose,aboard:aboardUuids(scene,state),riders:(vehicle,token)=>cycleRiders(vehicle,token,state)});
  }catch(error){
    gmNotice(`${obstacle.name}: could not plan collapse effects: ${failureText(error)}.`);
    collapse=null;
  }
  state.collisionContacts=recordContact(state.collisionContacts,{actors:[actor.uuid,reference],tokens:[source.uuid,reference],scene:scene.id,turn:state.turn,phase:state.phase,kind:FIXED_OBSTACLE_CONTACT,region:obstacle.id,operation:watch.id});
  // Every encounter write goes through the encounter store's queue, so no
  // other encounter save runs while it does. The admission and the applied
  // mark are made only if, inside that queue, the saved encounter is still the
  // one this collision last saw; a change someone else made is never saved over.
  const key=contactKey(actor.uuid,reference);
  const tag={[ID]:{collision:watch.id}},unchanged=new Error();
  const saveIfUnchanged=async(seen,change)=>{
    const saved=await mutateEncounter(latest=>{if(liveEncounter()!==seen)throw unchanged;return change(latest);},{options:tag});
    for(const name of Object.keys(state))delete state[name];
    Object.assign(state,saved);
    gameplayClock(state);
  };
  // A save that did not read back as written is judged by the checks after
  // it, which read the saved record and encounter themselves.
  const unconfirmed=error=>error?.code==="encounter-unconfirmed";
  // The saved record's status: "applying" or "applied" when it is this
  // resolution's record, "foreign" when another resolution's record for the
  // pair replaced it, null when absent, or undefined when unreadable.
  const savedStatus=()=>{try{const record=readContacts(game.settings.get(ID,"encounter")?.collisionContacts).find(record=>record.key===key);return !record?null:record.operation===watch.id?record.status:"foreign";}catch{return undefined;}};
  const liveEncounter=()=>{try{return canonical(game.settings.get(ID,"encounter")??null);}catch{return null;}};
  const recordState=()=>({applying:"its record reads as interrupted, so repeating the command is refused",applied:"its record reads as applied",foreign:"the saved record for this pair belongs to another resolution and was left as it is"}[savedStatus()]??(savedStatus()===null?"its record is missing, so repeating the command would not be refused; do not repeat it":"the saved collision records cannot be read, so repeating the command would not be refused; repair or remove the malformed contact record before resolving anything else, and do not repeat this collision"));
  // Withdraws this resolution's record from the live encounter, keeping
  // anything else in it, including another resolution's record for the pair.
  // Another writer's encounter save that overlaps one of these saves may have
  // been saved over; nothing more is written and the GM reconciles first.
  const outsideSaves=()=>watch.counts.get(ENCOUNTER_WATCH)??0;
  const overlapped=message=>{const state=recordState();return new Error(`${message} Another encounter save overlapped this collision's own and may have been lost; reconcile the encounter (recorded contacts, phase and pending actions) before resolving anything again. ${state[0].toUpperCase()}${state.slice(1)}.`);};
  // The retry offer is kept only once the record is confirmed withdrawn.
  const withdraw=async message=>{
    const kept=message===conflict?conflictKept:message;
    const before=outsideSaves();
    const unwithdrawn=()=>`${kept} The collision record could not be withdrawn: ${recordState()}; the GM adjudicates with the damage tools.`;
    try{await mutateEncounter(live=>{live.collisionContacts=readContacts(live.collisionContacts).filter(record=>record.key!==key||record.operation!==watch.id);},{options:tag});}
    catch(error){if(unconfirmed(error))throw new Error(unwithdrawn());throw amendError(error,text=>`${text} ${unwithdrawn()}`,COLLISION_STOPPED);}
    if(outsideSaves()!==before)throw overlapped(kept);
    const status=savedStatus();
    if(status==="foreign")throw new Error(refusal(`${kept} ${recordState()}.`));
    if(status!==null)throw new Error(unwithdrawn());
    throw new Error(message);
  };
  const collapseWarning=falls?` If the building became rubble, check the queue for ${fallen.length} collapse hits (${wall.dp}d6${collapse?`, rolled ${collapse.dice.join(", ")}`:""}) and check the twelve debris counters before applying missing effects.`:"";
  const beforeAdmission=outsideSaves();
  const admitting=JSON.parse(JSON.stringify(state));
  try{await saveIfUnchanged(baseline.encounter,()=>admitting);}
  catch(error){if(error===unchanged)throw new Error(refusal(conflict));if(!unconfirmed(error)){throw amendError(error,text=>`${text} No collision effects were applied, and ${recordState()}.`,COLLISION_STOPPED);}}
  if(outsideSaves()!==beforeAdmission)throw overlapped(conflictKept);
  // Effects start only once the applying record is durable, so a retry after
  // a partial failure is refused rather than repeated.
  if(savedStatus()==="foreign")throw new Error(refusal(`${conflictKept} ${recordState()}.`));
  if(savedStatus()===undefined)throw new Error(`No collision effects were applied, and ${recordState()}.`);
  if(savedStatus()!=="applying")throw new Error(`The collision record for ${actor.name} and ${obstacle.name} did not save, so no collision effects were applied. Try again.`);
  const written=canonical(state),admitted=fingerprint();
  // Someone else's encounter change during that save, or any other change,
  // is still before any effect: withdraw the record so a retry is not blocked.
  if(!admitted||admitted.encounter!==written)await withdraw(conflict);
  expected={...expected,encounter:written};
  if(!sameParts(admitted,expected))await withdraw(conflict);
  try {
    // A ditch or rubble is not written: its far wall or the rubble takes no damage.
    if(!immovable&&(!obstacle.wall||result.breach))await commit(result.breach?"the wall opening was saved":"the obstacle's remaining DP was saved",["region"],async()=>{
      await configureTerrainRegion(taggedDocument(document,watch.id),terrain,writer,{confirm:false,damage:true});
      const saved=document.toObject(true).flags?.[ID]?.terrain;
      if(result.breach&&canonical(saved?.breaches)!==canonical(terrain.breaches))throw new Error(`${obstacle.name}: the opening did not save.`);
      if(terrain?saved?.kind!==terrain.kind||saved?.dp!==terrain.dp:saved!==undefined&&saved!==null)throw new Error(`${obstacle.name}: the obstacle's remaining DP did not save.`);
    },{region:regionAfter()});
    await commit("handling was refreshed",["handling"],vehicle=>refreshHandlingEquipment(vehicle));
    // Damage's effect on armor and items is not known in advance; each of its
    // writes is held to the fields it names.
    await commit("vehicle damage was applied",["vehicle","handling"],vehicle=>damageVehicle(vehicle,hit,state,{...prepared,actor:vehicle}));
    if(stun.entries.some(entry=>entry.phases)){await applyRamConcussion(stun);completed="the concussion was applied";}
    // The control roll uses the speed before the collision (p. 20); the guard keeps it.
    // A crash travels the way the vehicle was moving: backwards when reversing.
    // A crash met in a move is checked on the way the vehicle was travelling and on the surface where it met the object.
    // An overloaded open bed may shed cargo on this very roll (#28). Permit only the
    // planned dropped flags, and verify them against the pre-roll fingerprint.
    const controls=["handling"],exact={};
    const onSpill=({changes,summary})=>{
      hazardReport+=" "+summary.replace(/^; /,"")+".";
      if(!changes.length)return;
      const [system,items]=JSON.parse(expected.vehicle);
      for(const {_id} of changes)items.find(([id])=>id===_id)[1].dropped=true;
      controls.push("vehicle");exact.vehicle=canonical([system,items]);
    };
    // Authorize exactly the Table 5 speed and any sinking, alongside the
    // planned spill. The per-write guard still verifies every named field.
    const onBoatCrash=({update,summary})=>{
      controls.push("speed");
      exact.speed=canonical(update["system.speed"]);
      if(update["system.destroyed"]) {
        const [system,items]=JSON.parse(exact.vehicle??expected.vehicle);
        system.destroyed=true;
        if(!controls.includes("vehicle"))controls.push("vehicle");
        exact.vehicle=canonical([system,items]);
      }
      hazardReport+=" "+summary;
    };
    await commit("the control roll",controls,vehicle=>applyControl(vehicle,result.hazard,2,state,travelHeading,{token:source,impactSpeed:moving.impactSpeed,onSpill,onBoatCrash,...(moving.surface?{surface:moving.surface}:{})}),exact);
    // Neither a sideswipe nor a breakthrough restores speed lost to swamping.
    const afterControl=JSON.parse(expected.speed);
    finalSpeed=afterSwamping(finalSpeed,afterControl);
    // A sideswipe keeps its speed but can still knock a vehicle off an edge.
    // A stop records its time, as other stops do, so a full stationary turn is
    // recognised later; it also ends any pending T-stop or bootlegger.
    const stopFields=vehicle=>finalSpeed!==0?{}:{"system.turnState.stopStamp":state.turn*turnLength(state)+state.phase-1,"system.turnState.stoppedTurn":false,...(vehicle.system.turnState?.special?{"system.turnState.special":null,"system.turnState.specialAimBlocked":false}:{})};
    const drop=collisionDrop(actor,source,shape.scale,state,finalSpeed);
    if(drop?.report)moving.dropReport=drop.report;
    const step=finalSpeed===afterControl?"the edge fall was saved":"the final speed was written";
    if(finalSpeed!==afterControl||drop?.record)await commit(step,["speed","handling"],async vehicle=>{
      const patch=finalSpeed===afterControl?{}:{"system.speed":finalSpeed,...stopFields(vehicle)};
      if(drop?.record){moving.dropReport=await saveCollisionDrop(vehicle,source,drop.record,patch);moving.dropped=true;}
      else await vehicle.update(patch);
    },{speed:canonical(finalSpeed)});
    await commit("handling was refreshed after the speed change",["handling"],vehicle=>refreshHandlingEquipment(vehicle));
  } catch(error) {
    throw amendError(error,text=>`${text} The ${selected.type} collision of ${actor.name} with ${obstacle.name} on the vehicle's ${selected.sideName} (${impact}; planned damage ${result.vehicleDamage} to the vehicle and ${result.objectDamage} to the obstacle, ${ditch?"the far wall, which does not break":rubble?"the rubble, which does not break":barrier?"the crash barrier, which does not break":`which had ${obstacle.dp} DP, ${result.destroyed?"obstacle destroyed":`${result.remainingDp} DP left`}`}, control hazard D${result.hazard} at ${initialSpeed} mph, final speed ${finalSpeed} mph; last completed step: ${completed}) may be partly applied, and ${recordState()}; the GM adjudicates the remaining effects with the damage tools.${hazardReport}${outsideRegionEdit()}${collapseWarning}`,COLLISION_STOPPED);
  }
  const stale=()=>`The collision was fully applied (final speed ${finalSpeed} mph), but ${recordState()}; do not reapply any of its effects.${collapseWarning}`;
  // Saving over an encounter someone else changed would discard their change.
  // Another writer's encounter save, even one that left the same values, counts.
  // Only encounter saves count here; the documents were last checked by the final step.
  const admittedSaves=JSON.parse(expected.remote).at(-1),encounterKept=()=>outsideSaves()===admittedSaves;
  if(liveEncounter()!==expected.encounter||!encounterKept())throw new Error(`The encounter changed while the collision was being applied, so its record was not updated. ${stale()}`);
  try{await saveIfUnchanged(expected.encounter,latest=>{
    latest.collisionContacts=markContactApplied(latest.collisionContacts,actor.uuid,reference);
    if(fallen.length)latest.pending.push(...fallen);
  });}
  catch(error){if(error===unchanged)throw new Error(`The encounter changed while the collision was being applied, so its record was not updated. ${stale()}`);if(!unconfirmed(error)){throw amendError(error,text=>`${text} ${stale()}`,COLLISION_STOPPED);}}
  if(savedStatus()!=="applied"||liveEncounter()!==canonical(state))throw new Error(stale());
  if(!encounterKept())throw new Error(`The encounter changed while the collision record was being saved, so another change may have been saved over. ${stale()}`);
  if(sharedCuts.length){
    const additional=[];
    const notes=await applyStructuralFire(source,sharedCuts,additional,structuralDeps(state,scene));
    if(additional.length){state.pending.push(...additional);await saveEncounter(state);}
    hazardReport+=" "+notes.join(". ");
  }
  const dropAtEdge=moving.dropped;
  if(collapse){
    const debris=await scatterCollapse(scene,target,collapse,watch.id);
    return `${actor.name} strikes ${obstacle.name} (${impact}) and stops at the rubble, taking ${result.vehicleDamage} damage. Building collapsed, ${rollReport(`${obstacle.dp}d6`,{dice:collapse.dice,total:collapse.dice.reduce((sum,d)=>sum+d,0)})} queued for ${fallen.length} inside, ${debris}.${hazardReport}`;
  }
  if(falls)return `${actor.name} stops at ${obstacle.name}, taking ${result.vehicleDamage} damage. Building collapsed into rubble. The GM resolves ${wall.dp}d6 against the occupants and scatters debris.${hazardReport}`;
  if(ditch)return `${actor.name} falls into ${obstacle.name} (${obstacle.widthFeet} ft) and hits the far wall head-on at ${result.collisionSpeed} mph on the ${selected.sideName}; ${impact}; ${result.vehicleDamage} damage taken, the full ram damage for its speed (the wall does not break). The vehicle stops in the ditch. Final speed 0 mph, D${result.hazard} hazard.${hazardReport} Mass input ${mass.mass} lb (${mass.origin==="recorded-departure"?"recorded departure":"legacy design estimate with full magazines"}). Continued contact is recorded and will not count as a new fall. The GM positions the counter and adjudicates getting out of the ditch.`;
  if(rubble)return `${actor.name}, ${selected.type} with ${obstacle.name} (rubble): ${result.collisionSpeed} mph impact on the ${selected.sideName}${selected.derived.length?" (leading face)":""}; ${impact}; ${result.vehicleDamage} damage taken, all the ram damage it gives (the rubble does not break). ${result.stopped?"The vehicle stops against the rubble":moving.tumbling||dropAtEdge?"The vehicle stays at contact":"The vehicle finishes the phase sliding along the rubble"}. Final speed ${finalSpeed} mph, D${result.hazard} hazard.${hazardReport} Mass input ${mass.mass} lb (${mass.origin==="recorded-departure"?"recorded departure":"legacy design estimate with full magazines"}). Continued contact is recorded and will not count as a new collision.`;
  if(barrier)return `${actor.name}, ${selected.type} with ${obstacle.name} (crash barrier): ${result.collisionSpeed} mph impact on the ${selected.sideName}${selected.derived.length?" (leading face)":""}; ${impact}; ${result.vehicleDamage} damage taken, ${ramplate?"a quarter of":"half"} the ${result.damageGiven} of its crash damage, rounded down${ramplate?": half for the barrier and half again for the front ram plate":""} (the barrier does not break). ${result.stopped?"The vehicle stops dead against the barrier":moving.tumbling||dropAtEdge?"The vehicle stays at contact":"The vehicle finishes the phase sliding along the barrier"}. Final speed ${finalSpeed} mph, D${result.hazard} hazard.${hazardReport} Mass input ${mass.mass} lb (${mass.origin==="recorded-departure"?"recorded departure":"legacy design estimate with full magazines"}). Continued contact is recorded and will not count as a new collision. The GM positions the counter.`;
  // An arena wall keeps its Region and DP. Report the saved opening.
  if(moving.crossing)moving.crossing.breakThrough=result.breakThrough;
  if(obstacle.wall)return `${actor.name}, ${selected.type} with ${obstacle.name} (${ARENA_WALL_LABELS[obstacle.wall]}): ${result.collisionSpeed} mph impact on the ${selected.sideName}${selected.derived.length?" (leading face)":""}; ${impact}; ${result.damageGiven} damage given${ramplate?` (doubled by the front ram plate before rounding down; ${result.normalDamage} without it)`:""}, ${result.vehicleDamage} taken by the vehicle${ramplate?" (half its share without the ram plate, rounded down)":""}. ${arenaWallCrashNote({name:obstacle.name,wall:obstacle.wall,dp:obstacle.dp,breach:result.breach,breakThrough:result.breakThrough})} ${result.stopped?"The vehicle stops":moving.tumbling||dropAtEdge?"The vehicle stays at contact":result.breakThrough?"The vehicle breaks through":"The vehicle finishes the phase sliding along it"}. Final speed ${finalSpeed} mph, D${result.hazard} hazard.${hazardReport} Mass input ${mass.mass} lb (${mass.origin==="recorded-departure"?"recorded departure":"legacy design estimate with full magazines"}). Continued contact is recorded and will not count as a new collision. The GM positions the counter.`;
  const outcome=result.destroyed
    ?`${obstacle.name} is destroyed and its fixed-obstacle tag is removed${selected.type==="head-on"?`; the vehicle continues at its Temporary Speed against obstacle DM ${selected.obstacleDmLabel}`:""}`
    :`${obstacle.name} has ${result.remainingDp} DP left; ${result.stopped?"the vehicle stops":moving.tumbling||dropAtEdge?"the vehicle stays at contact":"the vehicle finishes the phase sliding along it"}`;
  return `${actor.name}, ${selected.type} with ${obstacle.name}: ${result.collisionSpeed} mph impact on the ${selected.sideName}${selected.derived.length?" (leading face)":""}; ${impact}; ${ramplate?`${result.damageGiven} damage given (doubled by the front ram plate before rounding down; ${result.normalDamage} without it), ${result.objectDamage} taken by ${obstacle.name} and ${result.vehicleDamage} by the vehicle (half its share without the ram plate, rounded down)`:`${result.damageGiven} damage given, ${result.vehicleDamage} taken by each`}. ${outcome}. Final speed ${finalSpeed} mph, D${result.hazard} hazard.${hazardReport} Mass input ${mass.mass} lb (${mass.origin==="recorded-departure"?"recorded departure":"legacy design estimate with full magazines"}).${result.destroyed?"":" Continued contact is recorded and will not count as a new collision."} The GM positions the counter.`;
}
// Drop recorded contacts whose counters have separated or left the scene, so
// a later meeting of the same vehicles is resolved as a new collision.
// A reference that cannot be resolved counts as gone, never as an error.
async function resolveContactTokens(records) {
  const resolved=new Map();
  const resolve=async uuid=>{try{return await fromUuid(uuid)??null;}catch{return null;}};
  for(const record of readContacts(records)) {
    if(record.kind===FIXED_OBSTACLE_CONTACT) {
      // The Region is looked up on the vehicle counter's own scene.
      // A lookup that throws is not confirmed removal: keep the record.
      let token=null,region=null,failed=false;
      try{token=await fromUuid(record.tokens[0])??null;region=token?.parent?.regions?.get?.(record.region)??null;}catch{failed=true;}
      resolved.set(record.key,failed?"unknown":[token,region]);
    } else resolved.set(record.key,await Promise.all(record.tokens.map(resolve)));
  }
  return resolved;
}
async function settleContacts(state,contactTokens) {
  if(state.collisionContacts===undefined||state.collisionContacts===null)return;
  state.collisionContacts=await pruneContacts(state.collisionContacts,async record=>{
    const entry=contactTokens.get(record.key);
    if(entry==="unknown")return true;
    const [first,second]=entry??[];
    if(record.kind===FIXED_OBSTACLE_CONTACT) {
      if(!first||!second||first.parent?.id!==record.scene||first.actor?.uuid!==record.actors[0])return false;
      // Only confirmed separation, or a Region that is gone or no longer a
      // fixed obstacle, clears the record. Geometry that cannot be read now
      // (an unsupported shape) keeps it, so contact is never re-charged.
      let obstacle;
      try{obstacle=fixedObstacleRegion(first,record.region)??fixedObstacleRegion(first,record.region,"ditch")??fixedObstacleRegion(first,record.region,"rubble");}catch{return true;}
      if(!obstacle)return false;
      try{const pose=tokenPose(first);return counterTouchesPolygon(pose,obstacle.points,{tolerance:savedPositionTolerance(pose.scale)});}catch{return true;}
    }
    if(!first||!second||!first.parent?.id||first.parent.id!==second.parent?.id)return false;
    // The tokens must still represent the recorded vehicles.
    if(first.actor?.uuid!==record.actors[0]||second.actor?.uuid!==record.actors[1])return false;
    try{return countersTouch(tokenPose(first),tokenPose(second));}catch{return false;}
  });
}

// A dropped weapon's placement, read synchronously from its resolved Token.
function aimDrop(actor,weapon,payload,state,user,docs,feed=null,gunner=null) {
  requirePintleGunner(actor,weapon,gunner,state);
  requireOpenCover(weapon.system,state);
  requireLegalCorner(actor,weapon.system);
  // What it drops is its next round's (mixed loads, Compendium 1990 p. 84).
  const {data:fired,round}=feed?{data:weapon.system,round:""}:firingRound(weapon.system,!weapon.system.automatic&&payload?.roundFor===weapon.id?String(payload.round??""):"",()=>weapon.system);
  if(fired.onSidecar&&(!actor.system.design?.sidecar||!actor.system.sidecar?.attached))throw new Error("A detached sidecar's weapons cannot fire.");
  const token=ownedToken(actor,docs.source,user),{scale,pose,length,width}=tokenPose(token),kind=fired.kind;
  if(kind===DECOY_KIND) {
    if(!isBoatHull(actor.system.design.body))throw new Error("Only a boat can launch a floating decoy.");
    const decoy=launchDecoy({pose,length},weapon,state.id+":"+weapon.uuid+":"+phaseStamp(state));
    return keyed({round,type:"drop",weapon,token,scale,pose,kind,decoy,center:decoy.pose,zoneLength:decoy.length,zoneWidth:decoy.width,mount:"rear"});
  }
  // A discharger that bursts where it sits lays no field (Compendium 1990 p. 85): only its burst point is planned.
  const charge=burstChargeOf(fired);
  if(charge){const offset=burstChargeOffset(fired.mount,length,width),at=counterPoint(pose,offset.forward,offset.right);return keyed({round,type:"drop",weapon,token,scale,pose,center:{x:at.x,y:at.y},zoneLength:0,zoneWidth:0,kind,mount:fired.mount,effect:null,inWater:false,waterNames:"",charge});}
  if(isFakeDischarger(fired))return keyed({round,type:"drop",weapon,token,scale,pose,center:{x:pose.x,y:pose.y},zoneLength:0,zoneWidth:0,kind,mount:fired.mount,effect:null,inWater:false,waterNames:"",fakeDischarger:true});
  const {length:zoneLength,width:zoneWidth}=droppedFieldSize(fired);
  let mount=fired.automatic?"rear":fired.mount;
  if(isTurretMount(mount))mount=choice(payload.dropMount??"rear",["front","rear","left","right","top","underbody",...CORNERS],"drop direction");
  const corner=isCorner(fired.mount)?fired.mount:isCorner(mount)?mount:null;
  if(actor.system.speed<0)mount=mount==="front"?"rear":mount==="rear"?"front":mount;
  const stationary=actor.system.speed===0;
  const forward=mount==="rear"?-(length/2+zoneLength/2):mount==="front"?length/2+(stationary?zoneLength/2:-zoneLength/2):stationary?0:-zoneLength/2;
  const lateral=["left","right"].includes(mount)?(mount==="right"?1:-1)*(stationary?width/2+zoneWidth/2:0.25+zoneWidth/2):0;
  // A spike plate comes to rest directly under the vehicle that drops it (Compendium 1990 p. 80).
  const center=corner?cornerDrop({pose,length,width},corner,actor.system.speed,{length:zoneLength,width:zoneWidth},fired.automatic)
    :spikePlate(kind,fired.fieldLoad)?{x:pose.x,y:pose.y}
    :movementPreview(pose,{kind:"drift",distance:Math.abs(forward),reverse:forward<0,drift:lateral});
  // Dropped from a vehicle in flight: nothing lands, and the port is clear of the water below.
  if(airborneDropWasted(localState(actor,state)))return keyed({round,type:"drop",weapon,token,scale,pose,center,zoneLength,zoneWidth,kind,mount,effect:null,inWater:false,waterNames:"",airborne:true});
  // Classic p. 24, with Sacha's rulings of 2026-12-24: smoke and paint work in
  // water the vehicle can drive in, and are refused past its depth limit before
  // anything is spent. Every other effect follows the field's own area: oil
  // does nothing in water, mines and spikes lie hidden when wholly in water,
  // and only a field that touches water risks it backing up through the port.
  const carWater=vehicleWater(token,{tokenPose});
  if(carWater.length){const refusal=deepWaterDropRefusal(kind,Math.max(...carWater.map(region=>region.depthFeet)),actor.system.design?.suspension==="offroad"?"offroad":"standard",roadNames[droppedFieldKind(fired)]);if(refusal)throw new Error(refusal);}
  const field=droppedFieldWater(token,{tokenPose},{x:center.x,y:center.y,rotation:pose.rotation},{length:zoneLength,width:zoneWidth});
  const inWater=field.touches,waterNames=field.water.map(region=>region.name).join(", ");
  // Oil and burning oil work only on the field's dry cells: with none, the
  // field has no effect; with some, only they are kept (zonePolygons).
  // Mines and spikes are hidden only when every cell is wholly in water; every
  // other kind (and the report's "in water") keeps the no-dry-cell reading.
  const oily=["oil","burningOil"].includes(kind),dry=inWater&&oily?field.dry:null,covered=[...MINE_KINDS,"spikes"].includes(kind)?field.submerged:field.covered;
  const effect=inWater&&WATER_DROPPED_WEAPONS.includes(kind)?waterDroppedWeaponEffect(kind,{touches:field.touches,covered}):null;
  return keyed({round,type:"drop",weapon,token,scale,pose,center,zoneLength,zoneWidth,kind,mount,effect,inWater,covered,waterNames,dry});
}
// What a combustion engine leaves on the road (Compendium 1990 p. 53; #28): an oil slick when its oil pressure goes,
// a patch of burning fuel when a fuel fault catches fire. Each is a standard 1 by 1/2 inch field laid just behind
// the vehicle in its direction of travel, with a dropped field's own water and flight rules. Returns report lines.
async function placeEngineSpills(actor,spills,state) {
  const reports=[];
  for(const kind of spills) {
    const name=roadNames[kind],byHand=why=>`${actor.name}: its ${name} could not be placed (${why}); the GM places a 1 by 1/2 inch ${name} field behind it by hand`;
    if(offGround(actor.system.turnState)){reports.push(`${actor.name}: its ${name} falls from the vehicle in flight and has no effect`);continue;}
    let token=null;try{token=encounterCounter(actor);}catch{}
    if(!token?.parent){reports.push(byHand("it has no single counter on a scene"));continue;}
    const {scale,pose,length}=tokenPose(token),{length:zoneLength,width:zoneWidth}=droppedFieldSize({kind});
    const center=movementPreview(pose,{kind:"drift",distance:length/2+zoneLength/2,reverse:actor.system.speed>=0,drift:0});
    const field=droppedFieldWater(token,{tokenPose},{x:center.x,y:center.y,rotation:pose.rotation},{length:zoneLength,width:zoneWidth});
    const effect=field.touches?waterDroppedWeaponEffect(kind,{touches:true,covered:field.covered}):null,waterNames=field.water.map(region=>region.name).join(", ");
    if(effect&&!effect.effective){reports.push(`${actor.name}: its ${name} falls in water (${waterNames}) and has no effect`);continue;}
    const placement=`${state.id}:${Math.random().toString(36).slice(2)}`;
    const data={x:center.x*scale-zoneWidth*scale/2,y:center.y*scale-zoneLength*scale/2,rotation:pose.rotation,shape:{type:"r",width:zoneWidth*scale,height:zoneLength*scale},fillType:1,fillColor:"#292535",fillAlpha:0.4,strokeWidth:2,...fieldLevelData(levelOf(token)),
      flags:{[ID]:{placement,hazard:hazardState({kind,...hazardTiming(kind,state),...(effect?.partial&&field.dry?.length?{dry:field.dry}:{}),created:state.turn,checked:[]},state)}}};
    let placed=false,reason="its creation was cancelled";
    try{placed=Boolean((await token.parent.createEmbeddedDocuments("Drawing",[data]))?.length);}
    catch(error){
      // A rejected creation may have saved: its placement id on the scene confirms it.
      try{placed=token.parent.drawings.contents.some(drawing=>drawing.getFlag(ID,"placement")===placement);}catch{}
      if(!placed){reason="its creation failed; the GM has the reason";gmNotice(`${actor.name}: its ${name} field could not be created (${rejectionText(error)}).`);}
    }
    reports.push(placed?`${actor.name}: ${name} field placed behind it${effect?.partial?`, partly in water (${waterNames}); only its dry part works`:""}`:byHand(reason));
  }
  return reports;
}
function resolveDrop(actor,shot,{port,portDamage,mix=null},state) {
  // Only what the round decides is read from `fired`; the weapon's own state is read live.
  const fired=firedData(shot.weapon.system,shot.round,()=>shot.weapon.system);
  const fusePhases=cloudBombFuse(edition(state)),live=mix!==null&&cloudBombMixes(mix),mixText=mix===null?"":`; 2d6 ${mix} vs ${CLOUD_BOMB_TO_HIT}: ${live?`the charge mixes and the cloud bursts at the end of the ${fusePhases===2?"second":`${fusePhases}th`} phase from now`:"the charge does not mix; the cloud is plain smoke"}`;
  const {weapon,token,scale,pose,center,zoneLength,zoneWidth,kind,effect,inWater,covered,waterNames,dry}=shot,fieldKind=droppedFieldKind(fired),fieldName=spikePlate(fieldKind,fired.fieldLoad)?SPIKE_PLATE_NAME:fieldLoad(fieldKind,fired.fieldLoad)==="hotSmoke"?"hot smoke":roadNames[fieldKind];
  const ammoReport=()=>shot.sharedFeed?"shared feed":`ammunition ${weapon.system.ammunition.value}`;
  const patch={...(shot.sharedFeed?{}:ammoUpdate(shot.weapon.system,shot.round)),...blownPatch(shot.weapon.system),"system.lastFired":weapon.system.automatic?phaseKey(state):turnKey(state),...(portDamage?{"system.durability.value":Math.max(0,weapon.system.durability.value-portDamage)}:{})};
  if(shot.fakeDischarger)return {weapon,patch,cost:0,hits:[],fields:[],report:()=>`${actor.name}, ${weapon.name}: fake discharger has no effect.`};
  if(shot.decoy) {
    const size=shot.decoy.width*scale,field={scene:token.parent,name:weapon.name,at:center,data:{
      x:center.x*scale-size/2,y:center.y*scale-size/2,rotation:pose.rotation,shape:{type:"r",width:size,height:size},
      ...fieldLevelData(levelOf(token)),fillType:1,fillColor:"#edbd4c",fillAlpha:0.65,strokeWidth:2,
      flags:{[ID]:{decoy:{...shot.decoy,encounter:state.id}}}
    }};
    return {weapon,patch,cost:0,hits:[],fields:[field],report:({placed})=>actor.name+": floating decoy "+
      (placed?"active astern. Homing torpedoes entering 20 inches switch targets on 1–4 on one die.":"spent, counter placement failed.")};
  }
  // A bursting charge becomes a grenade of its payload lying at its burst point, due at the end of this phase, so
  // its blast is rolled and queued once with the other grenades. Its id holds no random part: a retry adds nothing.
  if(shot.charge) {
    const stamp=phaseStamp(state);
    const grenade={id:`${state.id}:${weapon.uuid}:${state.turn}:${state.phase}:charge`,actor:actor.uuid,scene:token.parent.id,...levelRecord(token),type:shot.charge,fuse:"timer",status:"landed",placed:true,activatedAt:stamp,landsAt:stamp,detonatesAt:stamp,position:{x:center.x,y:center.y},charge:weapon.id,mount:shot.mount,own:token.uuid,...(chargeClearsOwnVehicle(shot.mount)?{clearOf:token.uuid}:{})};
    return {weapon,patch,cost:0,hits:[],fields:[],grenade,report:()=>`${actor.name}, ${weapon.name}: the charge on the ${shot.mount} goes off; its burst resolves at the end of this phase; ${ammoReport()}.`};
  }
  if(shot.airborne)return {weapon,patch,cost:0,hits:[],fields:[],report:()=>`${actor.name}: ${fieldName} dropped from the airborne vehicle has no effect; no field placed, shot used; ${ammoReport()}.`};
  if(effect&&!effect.effective)return {weapon,patch,cost:0,hits:[],fields:[],report:()=>`${actor.name}: ${fieldName} dropped in water (${waterNames}) ${effect.dispersed?"ignites but disperses":"spreads"} and has no effect${port}; ${ammoReport()}.`};
  const foamEffect=fieldKind===FOAM_KIND?{cause:"foam discharger",count:1,skipSelf:["rear","left","right"].includes(shot.mount)||isCorner(shot.mount)?actor.uuid:null}:undefined;
  return {weapon,patch,cost:0,hits:[],fields:[{scene:token.parent,name:`${fieldName} field`,at:center,...(foamEffect?{foamEffect}:{}),data:{...(effect?.hidden?{hidden:true}:{}),x:center.x*scale-zoneWidth*scale/2,y:center.y*scale-zoneLength*scale/2,rotation:pose.rotation,shape:{type:"r",width:zoneWidth*scale,height:zoneLength*scale},fillType:1,fillColor:{smoke:"#737b89",irritant:"#9aa86b",paint:"#c9a34b",oil:"#292535",burningOil:"#292535",mine:"#c34843",improvedMine:"#c34843",heavyMine:"#c34843",spikes:"#b9c0c7",ice:"#bfe3f2",chaff:"#dfe3e8",sand:"#d6c598",foam:"#e6eef2",flameCloud:"#c9a34b"}[fieldKind],fillAlpha:0.4,strokeWidth:2,...fieldLevelData(levelOf(token)),flags:{[ID]:{hazard:hazardState({kind:fieldKind,...(fieldLoad(fieldKind,fired.fieldLoad)?{load:fieldLoad(fieldKind,fired.fieldLoad)}:{}),...laidClearRecord(fieldKind,isCorner(shot.mount)?"rear":shot.mount,actor.uuid),...hazardTiming(fieldKind,state,fired.fieldLoad),...fuseRecord(fired,state,edition(state)),...(effect?.partial&&dry?.length?{dry}:{}),created:state.turn,checked:[...MINE_KINDS,"spikes"].includes(kind)&&!fusedLayer(fired)?[actor.uuid]:[],...remoteMineRecord(actor,weapon),...beaconRecord(weapon,fired.fieldLoad),...(live?cloudBombRecord(state,edition(state)):{})},state)}}}}],report:({placed})=>`${actor.name}: ${placed?"placed":"could not place"} ${fieldName} field${effect?.hidden?`, hidden (dropped in water: ${waterNames})`:effect?.partial&&dry?.length?`, partly in water (${waterNames}); only its dry part works`:inWater?` ${covered?"in":"partly in"} water (${waterNames})`:""}${port}${placed?mixText:""}; ${ammoReport()}.`};
}

// The ice a napalm mine's blast melts (Compendium 1990 p. 79): patches within the mine burst's radius of the counter's centre, on a level it reaches.
async function napalmMelt(scene,zone,state) {
  if(!isNapalmField(zone.data))return [];
  const scale=scene.grid.size*15/scene.grid.distance;
  const ice=iceInBlast(zone,roadZones(scene,scale,state).filter(entry=>levelsMeet(entry.levels,zone.levels)).map(entry=>({...entry,kind:entry.data.kind})),MINE_BURST_RADIUS);
  if(!ice.length)return [];
  const ids=ice.map(entry=>entry.drawing.id),gone=await confirmedWrite(()=>scene.deleteEmbeddedDocuments("Drawing",ids),()=>ids.every(id=>!scene.drawings?.get?.(id)));
  if(gone.saved)return [`${ice.length===1?"an ice patch":`${ice.length} ice patches`} melted in the blast`];
  gmNotice(`Ice melted by napalm mines could not be removed${gone.error?` (${rejectionText(gone.error)})`:""}; remove ${ids.map(id=>`[${id}]`).join(", ")} by hand.`);
  return ["the ice melted in the blast could not be removed; the GM removes it"];
}
// Napalm mines that end a phase under burning oil or a burning flame cloud go off where they lie (Compendium 1990
// p. 81): the tires within the blast, the underbody of a vehicle over them, and the burst, as for mines set off by
// remote control. Each counter is marked spent, then one save records the fields as gone off with their hits queued
// for this phase end; a save that does not land clears the marks, so the phase end can be tried again.
async function napalmCookOff(state) {
  const scene=encounterScene(state);if(!scene)return [];
  const scale=scene.grid.size*15/scene.grid.distance,zones=roadZones(scene,scale,state).map(zone=>({...zone,kind:zone.data.kind,dry:zone.data.dry}));
  const due=zones.filter(zone=>isNapalmField(zone.data)&&!mineGoneOff(scene,zone.drawing,state)&&underFire(zone,zones.filter(fire=>fire.drawing!==zone.drawing&&levelsMeet(zone.levels,fire.levels))));
  return minesGoOff(scene,due,state,"under the fire");
}
// Mine fields going off where they lie, with no firing action: each counter is marked spent, then one save records
// the fields as gone off with their hits queued for the phase end; a save that does not land clears the marks.
async function minesGoOff(scene,due,state,why) {
  if(!due.length)return [];
  const reports=[],marked=[];
  for(const zone of due) {
    const effect=zoneEffect(zone.data.kind,{...edition(state),roll:1,load:zone.data.load}),hits=[],summaries=[];
    // Mines that never go off (dummies, beacons) stay where they are.
    if(!effect.consumed)continue;
    const burst=await mineBlast(scene,zone,effect,state,hits,summaries);
    if(!await markMineSpent(zone.drawing)){gmNotice(`A mine counter [${zone.drawing.id}] ${why} could not be marked spent; it did not go off.`);continue;}
    noteQueued(zone.data.by,[...hits,...burst.hits]);
    state.pending.push(...hits,...burst.hits);state.detonatedMines=[...(state.detonatedMines??[]),mineFieldKey(scene,zone.drawing)];
    marked.push(zone);reports.push(`The ${roadNames[zone.data.kind]} field ${why} goes off${summaries.length?`: ${summaries.join("; ")}`:""}`);
  }
  if(!marked.length)return [];
  try{await saveEncounter(state);}
  catch(error){for(const zone of marked)await clearMineSpent(zone.drawing);throw error;}
  for(const zone of marked) {
    const effect=zoneEffect(zone.data.kind,{...edition(state),roll:1,load:zone.data.load});
    reports.push(await removeMineCounter(scene,zone.drawing),...(effect.cloud?await placeChemicalMineCloud(scene,zone,effect.cloud,state):[]),...await napalmMelt(scene,zone,state));
  }
  return [`${reports.filter(Boolean).join("; ")}.`];
}
// Bursting smoke bombs whose time has come (Compendium 1990 p. 79). Each bursts once: its id is kept in the encounter
// with the people's queued hits, saved before any vehicle is damaged, so a retry never rolls or damages twice.
async function cloudBombBursts(state) {
  const scene=encounterScene(state);if(!scene)return [];
  const done=new Set(state.cloudBursts??[]),due=scene.drawings.filter(drawing=>!done.has(drawing.id)&&cloudBombDue(drawing.getFlag(ID,"hazard"),state,edition(state)));
  if(!due.length)return [];
  const scale=scene.grid.size*15/scene.grid.distance,zones=roadZones(scene,scale,state),reports=[],vehicles=[];let burst=0;
  for(const drawing of due) {
    // A cloud that is no longer a field on the scene is marked done and bursts nothing.
    const zone=zones.find(entry=>entry.drawing===drawing);if(!zone)continue;
    burst++;
    // People on foot: two dice in or touching the cloud, whatever stands between them and its centre; one die for
    // the others within the burst radius of its centre, unless something covers them as from any burst.
    const touching=token=>zoneDistance(tokenPose(token).pose,zone)<=0.125+1e-8;
    const inCloud=exposedPedestrians(scene,state).filter(token=>fieldReachesLevel(zone.levels,levelOf(token))&&fieldReachesClimber(token,zone.data.kind,zone.levels)&&touching(token)).map(token=>({token,actor:token.actor.uuid,name:token.actor.name}));
    const struck=new Set(inCloud.map(entry=>entry.actor)),nearby=burstVictims(scene,zone.pose,CLOUD_BOMB_BURST_RADIUS,state,{levels:zone.levels,height:CLOUD_DEPTH_FT}).filter(entry=>!struck.has(entry.actor)&&!(touching(entry.token)&&fieldReachesClimber(entry.token,zone.data.kind,zone.levels)));
    for(const {actor,name,inside} of [...inCloud.map(entry=>({...entry,inside:true})),...nearby.map(entry=>({...entry,inside:false}))]) {
      const formula=inside?CLOUD_BOMB_DAMAGE:"1d6",damage=await roll(formula);
      const hit={actorUuid:actor,amount:damage.total,dice:damage.dice,personalBurst:true,cause:"bursting smoke cloud"};
      noteQueued(zone.data.by,[hit]);state.pending.push(hit);
      reports.push(`${name}: ${inside?"in the cloud":"near it"}, ${rollReport(formula,damage)}`);
    }
    for(const token of scene.tokens?.contents??[]) {
      const actor=token.actor;if(actor?.type!=="vehicle"||actor.system.destroyed||!state.participants.includes(actor.uuid)||!fieldReachesLevel(zone.levels,levelOf(token)))continue;
      const shape=tokenPose(token);
      // The vehicle that laid the cloud behind or beside itself and still lies flush against it is spared.
      if(layerSpared(zone.data,actor.uuid)&&!zoneContact([shape.pose],shape.length,shape.width,zone,-LAID_FLUSH_INSET))continue;
      if(zoneContact([shape.pose],shape.length,shape.width,zone))vehicles.push({actor,pose:shape.pose,by:zone.data.by});
    }
  }
  state.cloudBursts=[...done,...due.map(drawing=>drawing.id)];
  await saveEncounter(state);
  for(const {actor,pose,by} of vehicles) {
    noteStruck(by,actor.uuid);
    try{reports.push(...await engulfVehicle(actor,{engulf:CLOUD_BOMB_DAMAGE,label:"burst"},state,{heading:travelHeadingOf(pose,actor.system.speed),inherit:true,at:pose}));}
    catch(error){noteForGM(state,`cloudBomb:${actor.uuid}:${phaseStamp(state)}`,`${actor.name}: the bursting smoke cloud's damage could not be applied in full (${rejectionText(error)}); check the vehicle and apply the rest by hand.`);reports.push(`${actor.name}: the burst's damage could not be applied in full; the GM has the reason`);}
    // What this burst did is credited before another burst or a queued hit strikes the same vehicle. A save that fails here
    // leaves the note for the phase's next one, which reports the failure.
    if(by)try{await saveEncounter(state);}catch{/* reported by the next save */}
  }
  return burst?[`${burst===1?"A smoke cloud bursts":`${burst} smoke clouds burst`}${reports.length?`: ${reports.join("; ")}`:"; nothing is in or near"}.`]:[];
}
