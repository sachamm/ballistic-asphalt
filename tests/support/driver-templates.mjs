// SPDX-License-Identifier: GPL-3.0-only
// The Driver Hub's templates as one text, in the order the window shows them, for tests of what a Driver's window offers.
import {readFileSync} from "node:fs";

export const DRIVER_HUB_PARTS=Object.freeze(["head","team","gear","health","notes"]);
export const driverTemplates=(parts=DRIVER_HUB_PARTS)=>parts.map(name=>readFileSync(new URL(`../../templates/driver-hub-${name}.hbs`,import.meta.url),"utf8")).join("\n");
/** The vehicle and item sheet's template with the Driver Hub's: everything the actor windows offer. */
export const actorTemplates=()=>`${readFileSync(new URL("../../templates/record-sheet.hbs",import.meta.url),"utf8")}\n${driverTemplates()}`;
