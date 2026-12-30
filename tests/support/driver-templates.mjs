// SPDX-License-Identifier: GPL-3.0-only
// The system's templates as text, for tests of what a window offers.
import {readFileSync,readdirSync} from "node:fs";

const folder=new URL("../../templates/",import.meta.url),read=name=>readFileSync(new URL(`${name}.hbs`,folder),"utf8");
export const DRIVER_HUB_PARTS=Object.freeze(["head","team","gear","health","notes"]);
/** The Driver Hub's templates as one text, in the order the window shows them. */
export const driverTemplates=(parts=DRIVER_HUB_PARTS)=>parts.map(name=>read(`driver-hub-${name}`)).join("\n");
/** Every template the system ships, as [name, text], for checks that hold within one file. */
export const shippedTemplates=()=>readdirSync(folder).filter(file=>file.endsWith(".hbs")).map(file=>file.slice(0,-4)).map(name=>[name,read(name)]);
