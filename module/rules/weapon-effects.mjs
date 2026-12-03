// SPDX-License-Identifier: GPL-3.0-only
import {PRESETS} from "../data/equipment.mjs";
import {weaponType} from "./equipment.mjs";
import {finite} from "./validation.mjs";
export function burstSpecification(data) {
  if(!data.burst)return {radius:0,reference:null};
  const entered=finite(data.burstRadius??0,"Burst radius",{min:0});
  const preset=Object.values(PRESETS).find(preset=>preset.system.burstRadius>0&&weaponType(preset.system)===weaponType(data));
  const radius=entered||preset?.system.burstRadius||0;
  return {radius,reference:preset&&radius===preset.system.burstRadius?preset.flags["ballistic-asphalt"].supplementalSources[0]:null};
}
