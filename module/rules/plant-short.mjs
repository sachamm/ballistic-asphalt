// SPDX-License-Identifier: GPL-3.0-only
// Plant-shorting rocket (Compendium, second edition, 1990, pp. 34 and 77; issue #27): a single rocket whose hit,
// if it does even one point of damage to an electric power plant, empties the plant of all its power. A
// combustion engine is not affected. The plant can be recharged as usual. Our readings are in
// docs/rules-sources.md. Pure rules.
export const PLANT_SHORT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:77});
export const plantShorting=data=>data?.plantShort===true;
// Whether a hit shorts the plant. `changes`: the hit's item changes ({id,from,to} in damage points);
// `electricPlantId`: the vehicle's electric plant, or none when it runs on a combustion engine.
export const plantShorted=(hit,changes,electricPlantId)=>hit?.plantShort===true&&Boolean(electricPlantId)&&(changes??[]).some(entry=>entry.id===electricPlantId&&entry.to.durability<entry.from.durability);
