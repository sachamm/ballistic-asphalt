// SPDX-License-Identifier: GPL-3.0-only
import { VehicleData, DriverData, WeaponData, ComponentData } from "./module/data-models/records.mjs";
import { BallisticActorSheet, BallisticItemSheet, closeConcealedRecords, inspectionRightsChanged, refreshRefitNotice } from "./module/sheets/record-sheet.mjs";
import { configureTerrainFromApi, registerGameplay, requestAction, encounter, previewMove, clearPreview, designFor, migrateLegacyHitCutoff } from "./module/services/gameplay.mjs";
import {PracticeSetup} from "./module/sheets/practice-setup.mjs";
import {FightAwards} from "./module/sheets/fight-awards-window.mjs";
import {initializeActorCounter,normalizeCounter} from "./module/services/counters.mjs";
import {TerrainRegionConfig,addTerrainHeaderControl} from "./module/sheets/terrain-region-config.mjs";
import {drawWallOpenings} from "./module/sheets/wall-openings.mjs";
import {terrainTagRecord} from "./module/services/terrain-regions.mjs";
import {addEdgeWallFields,checkEdgeWallCreate,checkEdgeWallUpdate} from "./module/sheets/edge-wall-config.mjs";
import {checkItemPresence,checkItemUpdate,checkVehicleUpdate} from "./module/services/record-locks.mjs";
import {addUnmarkedGroundField} from "./module/sheets/scene-surface-config.mjs";

export const SYSTEM_ID = "ballistic-asphalt";

Hooks.once("init", () => {
  registerGameplay();
  game.settings.registerMenu(SYSTEM_ID,"practice",{name:"Practice duel",label:"Create practice scene",hint:"Create two original vehicles, drivers and an arena in this world.",icon:"fa-solid fa-car-burst",type:PracticeSetup,restricted:true});
  Object.assign(CONFIG.Actor.dataModels, { vehicle: VehicleData, driver: DriverData });
  Object.assign(CONFIG.Item.dataModels, { weapon: WeaponData, component: ComponentData });

  foundry.documents.collections.Actors.registerSheet(SYSTEM_ID, BallisticActorSheet, {
    types: ["vehicle", "driver"], makeDefault: true, label: "BA.Sheet"
  });
  foundry.documents.collections.Items.registerSheet(SYSTEM_ID, BallisticItemSheet, {
    types: ["weapon", "component"], makeDefault: true, label: "BA.Sheet"
  });
});

Hooks.once("ready",()=>{
  game.ballisticAsphalt={requestAction,encounter,previewMove,clearPreview,designFor,configureTerrainRegion:configureTerrainFromApi,terrainTagRecord,openTerrainRegion:region=>TerrainRegionConfig.open(region)};
  migrateLegacyHitCutoff().catch(error=>console.error("ballistic-asphalt | legacy hit migration failed",error));
});
// A finished fight's awards open for the GM whose client ended it (#590).
Hooks.on(`${SYSTEM_ID}.fightEnded`,fight=>{if(game.user?.isGM)FightAwards.open(fight);});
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
Hooks.on("preCreateToken",normalizeCounter);
Hooks.on("updateActor",(actor,changes)=>{if(inspectionRightsChanged.actor(actor,changes))closeConcealedRecords();});
Hooks.on("updateUser",(user,changes)=>{if(inspectionRightsChanged.user(user,changes))closeConcealedRecords();if(changes&&"role" in changes)refreshRefitNotice();});
// The refit panel's no-GM notice follows GMs connecting and leaving.
Hooks.on("userConnected",()=>refreshRefitNotice());
