// SPDX-License-Identifier: GPL-3.0-only
import {turretElevationLimit} from "../rules/turrets.mjs";

// Read-only elevation summary for turret records (Classic pp. 37, 58).
export function turretElevationText(item) {
  const data=item?.system??item;
  if(data?.kind!=="turret")return null;
  return turretElevationLimit(data)===90
    ?"Universal turret: fires at any elevation, up to straight overhead, so it can reach high targets that ordinary vehicle weapons cannot."
    :"Elevation: up to 45°. Targets 30 ft or more above the street are out of reach unless the vehicle is farther away than the target is high.";
}
