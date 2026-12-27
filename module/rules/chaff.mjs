// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 79-80: the chaff dispensers. Issue #27, step 10. Numbers were read from the
// page images.
//
// A chaff dispenser is a dropped weapon. Its cloud of foil lies beside the vehicle for one second. Fire that is
// directed by radar loses 1 to hit for each half inch of chaff its line crosses. Driving through the cloud is a D1
// hazard. Chaff does nothing to sight or to fire aimed by eye.
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

export const CHAFF_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:79});
export const CHAFF_KIND="chaff";
// Inches of chaff that take one off the roll, the hazard of driving through it, and the phases it lasts (one second).
export const CHAFF_STEP=0.5;
export const CHAFF_HAZARD=1;
export const CHAFF_PHASES=5;
export const chaffPhases=({ruleset=CLASSIC_RULESET}={})=>phasesPerTurn(ruleset);
// What this many inches of chaff on the line take off radar-directed fire.
export const chaffModifier=inches=>0-Math.floor(finite(inches,"Chaff distance",{min:0})/CHAFF_STEP+1e-9);
