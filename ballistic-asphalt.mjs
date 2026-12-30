// SPDX-License-Identifier: GPL-3.0-only
import { VehicleData, DriverData, WeaponData, ComponentData } from "./module/data-models/records.mjs";
import { BallisticActorSheet, BallisticItemSheet, closeConcealedRecords, inspectionRightsChanged, refreshRefitNotice } from "./module/sheets/record-sheet.mjs";
import { configureTerrainFromApi, registerGameplay, requestAction, encounter, previewMove, clearPreview, designFor, migrateLegacyHitCutoff } from "./module/services/gameplay.mjs";
import {PracticeSetup} from "./module/sheets/practice-setup.mjs";
import {RulesetSetup,maybeOpenRulesetSetup,refreshRulesetSettings,syncRulesetSettings} from "./module/sheets/ruleset-setup.mjs";
import {FightAwards} from "./module/sheets/fight-awards-window.mjs";
import {fightSummaryCard} from "./module/services/chat-cards.mjs";
import {currentReport} from "./module/services/fight-awards.mjs";
import {initializeActorCounter,normalizeCounter} from "./module/services/counters.mjs";
import {TerrainRegionConfig,addTerrainHeaderControl} from "./module/sheets/terrain-region-config.mjs";
import {drawWallOpenings} from "./module/sheets/wall-openings.mjs";
import {terrainTagRecord} from "./module/services/terrain-regions.mjs";
import {addEdgeWallFields,checkEdgeWallCreate,checkEdgeWallUpdate} from "./module/sheets/edge-wall-config.mjs";
import {checkItemPresence,checkItemUpdate,checkVehicleUpdate} from "./module/services/record-locks.mjs";
import {addUnmarkedGroundField} from "./module/sheets/scene-surface-config.mjs";
import {registerTacticalBar} from "./module/sheets/tactical-bar-register.mjs";
import {registerCanvasGizmoSetting} from "./module/sheets/canvas-gizmo.mjs";
import {WeaponSheet,ComponentSheet} from "./module/sheets/item-sheets.mjs";
import {DriverHubSheet} from "./module/sheets/driver-hub.mjs";
import {VehicleBlueprintSheet} from "./module/sheets/vehicle-blueprint.mjs";
import {registerDriverIndexHooks} from "./module/services/driver-index.mjs";
import {workshopCoordinator} from "./module/sheets/workshop-coordinator.mjs";
import {isRulesetConfigured} from "./module/services/ruleset.mjs";
import {SAMPLES_SEEDED_SETTING,registerSampleWorldSettings,runSampleLibraryMenu,seedWorldSamples} from "./module/services/world-samples.mjs";
import {applyDefaultSceneGrid,registerQuarterInchGridStyle} from "./module/services/quarter-inch-grid.mjs";

export const SYSTEM_ID = "ballistic-asphalt";
let tacticalBar;

const seedSamples=()=>seedWorldSamples({getEncounter:encounter}).catch(error=>console.error("ballistic-asphalt | world sample seeding failed",error));
// A GM can dismiss the first prompt and finish the same choice from the settings menu.
const deferredSeed=()=>!isRulesetConfigured()&&!game.settings.get(SYSTEM_ID,SAMPLES_SEEDED_SETTING)?seedSamples:null;

Hooks.once("init", () => {
  registerGameplay();
  registerSampleWorldSettings();
  registerCanvasGizmoSetting();
  registerQuarterInchGridStyle();
  tacticalBar=registerTacticalBar();
  // Before any window registers its own hooks, so a window that redraws on a change reads a fresh index (#965).
  registerDriverIndexHooks();
  workshopCoordinator.registerHooks();
  class FightAwardsMenu extends foundry.applications.api.ApplicationV2 {
    async render(){FightAwards.open();return this;}
  }
  class SampleLibraryMenu extends foundry.applications.api.ApplicationV2 {
    async render(){await runSampleLibraryMenu({getEncounter:encounter});return this;}
  }
  class RulesetMenu extends foundry.applications.api.ApplicationV2 {
    async render(){RulesetSetup.open({onConfigured:deferredSeed()});return this;}
  }
  game.settings.registerMenu(SYSTEM_ID,"rulesetManager",{name:"BA.Ruleset.MenuName",label:"BA.Ruleset.MenuLabel",hint:"BA.Ruleset.MenuHint",icon:"fa-solid fa-scale-balanced",type:RulesetMenu,restricted:true});
  game.settings.registerMenu(SYSTEM_ID,"practice",{name:"Practice duel",label:"Create practice scene",hint:"Create two original vehicles, drivers and an arena in this world.",icon:"fa-solid fa-car-burst",type:PracticeSetup,restricted:true});
  game.settings.registerMenu(SYSTEM_ID,"fightAwards",{name:"View fight awards (GM)",label:"View fight awards (GM)",hint:"Review and record awards for finished fights on demand.",icon:"fa-solid fa-trophy",type:FightAwardsMenu,restricted:true});
  game.settings.registerMenu(SYSTEM_ID,"sampleLibrary",{name:"Sample library",label:"Add sample folders to world",hint:"Populate Sample Characters, Sample Cars (by division), and Sample Maps for the current ruleset.",icon:"fa-solid fa-folder-tree",type:SampleLibraryMenu,restricted:true});
  Object.assign(CONFIG.Actor.dataModels, { vehicle: VehicleData, driver: DriverData });
  Object.assign(CONFIG.Item.dataModels, { weapon: WeaponData, component: ComponentData });

  foundry.documents.collections.Actors.registerSheet(SYSTEM_ID, BallisticActorSheet, {
    types: ["vehicle"], makeDefault: false, label: "BA.Sheet"
  });
  foundry.documents.collections.Actors.registerSheet(SYSTEM_ID, VehicleBlueprintSheet, {
    types: ["vehicle"], makeDefault: true, label: "BA.Blueprint.Title"
  });
  foundry.documents.collections.Actors.registerSheet(SYSTEM_ID, DriverHubSheet, {
    types: ["driver"], makeDefault: true, label: "BA.Hub.Title"
  });
  foundry.documents.collections.Items.registerSheet(SYSTEM_ID, BallisticItemSheet, {
    types: ["weapon", "component"], makeDefault: false, label: "BA.Sheet"
  });
  foundry.documents.collections.Items.registerSheet(SYSTEM_ID, WeaponSheet, {
    types: ["weapon"], makeDefault: true, label: "BA.Item.WeaponSheet"
  });
  foundry.documents.collections.Items.registerSheet(SYSTEM_ID, ComponentSheet, {
    types: ["component"], makeDefault: true, label: "BA.Item.ComponentSheet"
  });
});

Hooks.once("ready",()=>{
  game.ballisticAsphalt={requestAction,encounter,previewMove,clearPreview,designFor,configureTerrainRegion:configureTerrainFromApi,terrainTagRecord,openTerrainRegion:region=>TerrainRegionConfig.open(region),openTacticalBar:()=>tacticalBar.showBar(),seedWorldSamples:options=>seedWorldSamples({...options,getEncounter:encounter})};
  migrateLegacyHitCutoff().catch(error=>console.error("ballistic-asphalt | legacy hit migration failed",error));
  const onConfigured=deferredSeed();
  if(!onConfigured)void seedSamples();
  maybeOpenRulesetSetup({onConfigured});
});
// The edition's fields on the settings form follow the encounter and a choice made in its own window.
Hooks.on("renderSettingsConfig",(app,element)=>syncRulesetSettings(element));
for(const event of ["ballisticAsphaltSettingsChanged","ballisticAsphaltEncounterChanged"])Hooks.on(event,refreshRulesetSettings);
// A finished fight never auto-opens FightAwards under either Workshop policy; instead post a non-intrusive GM Chat summary link (#841).
Hooks.on(`${SYSTEM_ID}.fightEnded`,fight=>{
  if(!game.user?.isGM)return;
  const report=currentReport(fight);
  const gmIds=game.users?.filter?.(user=>user.isGM).map(user=>user.id)??[];
  const whisper=gmIds.length?gmIds:[game.user.id];
  const content=fightSummaryCard({fightId:fight,scene:report?.scene??""},{escape:foundry.utils?.escapeHTML});
  ChatMessage.create({whisper,content,flags:{[SYSTEM_ID]:{fightSummary:{fightId:fight}}}}).catch(error=>console.error("ballistic-asphalt | fight summary card failed",error));
});
Hooks.on("renderChatMessageHTML",(message,html)=>{
  const form=html?.querySelector?.("[data-fight-awards-form]");
  if(!form)return;
  const fightSummary=message?.getFlag?.(SYSTEM_ID,"fightSummary");
  const fightId=typeof fightSummary?.fightId==="string"?fightSummary.fightId:"";
  if(!fightId||!message?.author?.isGM)return;
  if(!game.user?.isGM){form.remove();return;}
  form.addEventListener("submit",event=>{event?.preventDefault?.();FightAwards.open(fightId);});
});
Hooks.on("preCreateActor",initializeActorCounter);
Hooks.on("drawRegion",drawWallOpenings);
Hooks.on("updateRegion",region=>drawWallOpenings(region.object));
Hooks.on("getHeaderControlsRegionConfig",addTerrainHeaderControl);
// Scene edges (#209): edge fields on the Wall form, checked before each save.
Hooks.on("renderWallConfig",addEdgeWallFields);
Hooks.on("preCreateWall",checkEdgeWallCreate);
Hooks.on("preUpdateWall",checkEdgeWallUpdate);
// After a vehicle's first build, a player cannot type in armor, movement, power or part stats, nor add or remove parts outright (#23).
Hooks.on("preUpdateActor",checkVehicleUpdate);
Hooks.on("preUpdateItem",checkItemUpdate);
Hooks.on("preCreateItem",checkItemPresence);
Hooks.on("preDeleteItem",checkItemPresence);
// Road surfaces (#245): the unmarked-ground setting on the Scene form.
Hooks.on("renderSceneConfig",addUnmarkedGroundField);
Hooks.on("preCreateScene",applyDefaultSceneGrid);
Hooks.on("preCreateToken",normalizeCounter);
Hooks.on("updateActor",(actor,changes)=>{if(inspectionRightsChanged.actor(actor,changes))closeConcealedRecords();});
Hooks.on("updateUser",(user,changes)=>{if(inspectionRightsChanged.user(user,changes))closeConcealedRecords();if(changes&&"role" in changes)refreshRefitNotice();});
// The refit panel's no-GM notice follows GMs connecting and leaving.
Hooks.on("userConnected",()=>refreshRefitNotice());
