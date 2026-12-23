// SPDX-License-Identifier: GPL-3.0-only
import {portableShopCases,portableShopNeedsSearch,portableShopSearch} from "../rules/portable-shop.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";

// Refuses the portable-shop tool choice before anything is rolled, paid or
// written when the serviced vehicle has no working case. The check reads the
// actor passed in, so an unlinked token's synthetic actor uses its own items.
export function assertPortableShop(actor,tools) {
  if(tools!=="portable")return null;
  const cases=portableShopCases(actor.items.contents);
  if(!cases.intact)throw new Error("This vehicle carries no working portable shop case.");
  return cases;
}

// Resolves the tools for one attempt immediately before its 2d6 roll. A
// partial shop rolls 1d100 for the needed part; if it is missing, the mechanic
// falls back to the tools they carry. The search result is derived here from
// an actual roll, never read from the request payload.
export async function resolvePortableShop(actor,person,tools,roll) {
  const cases=assertPortableShop(actor,tools);
  if(!cases)return {tools,portableShop:null};
  const die=portableShopNeedsSearch(cases.intact)?(await roll("1d100")).total:null;
  const search=portableShopSearch({intact:cases.intact,die});
  return {tools:search.available?"portable":mechanicToolChoice(person.items.contents,"improvised"),portableShop:search};
}
