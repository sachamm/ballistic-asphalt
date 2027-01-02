// SPDX-License-Identifier: GPL-3.0-only
// Canonical Round 1 (Original / Deluxe 1985) sample-asset metadata & roster (#837).
// Every manufacturer, vehicle, driver, and map name is 100% original to Ballistic Asphalt.

export const DELUXE_MANUFACTURERS = Object.freeze({
  foundry: Object.freeze({ key: "foundry", name: "Foundry Motor Works", headquarters: "Steel Valley", tagline: "Built heavier than the road ahead." }),
  mesa: Object.freeze({ key: "mesa", name: "Mesa Fabrication", headquarters: "Redstone Basin", tagline: "Light steel for long dirt." }),
  meridian: Object.freeze({ key: "meridian", name: "Meridian Coachbuilders", headquarters: "Harbor Point", tagline: "Quiet steel for serious travel." }),
  cairn: Object.freeze({ key: "cairn", name: "Cairn Cycle & Trike", headquarters: "Iron Ridge", tagline: "Two wheels, three wheels, zero compromise." }),
  crossroads: Object.freeze({ key: "crossroads", name: "Crossroads Heavy Industries", headquarters: "Milepost Junction", tagline: "Cargo arrives intact." }),
  highline: Object.freeze({ key: "highline", name: "Highline Transit Corp.", headquarters: "Central Terminal", tagline: "Every passenger home on schedule." }),
  kestrel: Object.freeze({ key: "kestrel", name: "Kestrel Rotorcraft", headquarters: "High Mesa Field", tagline: "Own the sky above the highway." }),
  sentinel: Object.freeze({ key: "sentinel", name: "Sentinel Fleet Systems", headquarters: "Capital Depot", tagline: "Contract hardware for hostile corridors." })
});

export const DIVISIONS = Object.freeze({
  div5: Object.freeze({ key: "div5", label: "Division 5", maxCost: 5000 }),
  div10: Object.freeze({ key: "div10", label: "Division 10", maxCost: 10000 }),
  div15: Object.freeze({ key: "div15", label: "Division 15", maxCost: 15000 }),
  div20: Object.freeze({ key: "div20", label: "Division 20", maxCost: 20000 }),
  div25: Object.freeze({ key: "div25", label: "Division 25", maxCost: 25000 }),
  div30: Object.freeze({ key: "div30", label: "Division 30", maxCost: 30000 }),
  div40: Object.freeze({ key: "div40", label: "Division 40", maxCost: 40000 }),
  div60: Object.freeze({ key: "div60", label: "Division 60", maxCost: 60000 }),
  div80: Object.freeze({ key: "div80", label: "Division 80", maxCost: 80000 }),
  div100: Object.freeze({ key: "div100", label: "Division 100", maxCost: 100000 }),
  unlimited: Object.freeze({ key: "unlimited", label: "Unlimited (100+)", maxCost: Infinity })
});

export const DIVISION_ORDER = Object.freeze([
  "div5", "div10", "div15", "div20", "div25", "div30", "div40", "div60", "div80", "div100", "unlimited"
]);

export function divisionForCost(cost) {
  if (!Number.isFinite(cost) || cost < 0) throw new RangeError(`Vehicle cost must be a non-negative finite number; received ${String(cost)}.`);
  for (const key of DIVISION_ORDER) {
    if (cost <= DIVISIONS[key].maxCost) return key;
  }
  return "unlimited";
}

export const SKILL_TIERS = Object.freeze({
  rookie: Object.freeze({ key: "rookie", rank: 1, label: "Rookie", primaryLevel: 0, minPoints: 30, maxPoints: 40, minPrestige: 0, maxPrestige: 3 }),
  regular: Object.freeze({ key: "regular", rank: 2, label: "Regular", primaryLevel: 1, minPoints: 50, maxPoints: 70, minPrestige: 2, maxPrestige: 7 }),
  pro: Object.freeze({ key: "pro", rank: 3, label: "Pro", primaryLevel: 2, minPoints: 80, maxPoints: 110, minPrestige: 8, maxPrestige: 14 }),
  veteran: Object.freeze({ key: "veteran", rank: 4, label: "Veteran", primaryLevel: 3, minPoints: 120, maxPoints: 160, minPrestige: 15, maxPrestige: 22 }),
  ace: Object.freeze({ key: "ace", rank: 5, label: "Ace", primaryLevel: 4, maxPrimaryLevel: 6, minPoints: 170, maxPoints: 260, minPrestige: 25, maxPrestige: 42 })
});

export const SKILL_TIER_ORDER = Object.freeze(["rookie", "regular", "pro", "veteran", "ace"]);

export const DELUXE_VEHICLE_ROSTER = Object.freeze([
  // Wave R1-2A: Cars (14)
  Object.freeze({ key: "v-sub-commuter-d5", name: "Mesa Pocket 4", body: "subcompact", family: "car", division: "div5", role: "commuter", manufacturer: "mesa", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-sub-arena-d5", name: "Foundry Rivet S", body: "subcompact", family: "car", division: "div5", role: "arena", manufacturer: "foundry", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-cmp-courier-d5", name: "Mesa City Post", body: "compact", family: "car", division: "div5", role: "delivery", manufacturer: "mesa", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-cmp-duel-d10", name: "Foundry Quarryman", body: "compact", family: "car", division: "div10", role: "arena", manufacturer: "foundry", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-cmp-patrol-d10", name: "Sentinel Warder C", body: "compact", family: "car", division: "div10", role: "police", manufacturer: "sentinel", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-mid-commuter-d10", name: "Foundry Ridgeway-4", body: "midsize", family: "car", division: "div10", role: "commuter", manufacturer: "foundry", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-mid-arena-d15", name: "Foundry Anvil GT", body: "midsize", family: "car", division: "div15", role: "arena", manufacturer: "foundry", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-mid-pursuit-d20", name: "Sentinel Pursuer M", body: "midsize", family: "car", division: "div20", role: "police", manufacturer: "sentinel", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-mid-recon-d25", name: "Mesa Dusthound XR", body: "midsize", family: "car", division: "div25", role: "offroad", manufacturer: "mesa", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-lux-exec-d20", name: "Meridian Sovereign", body: "luxury", family: "car", division: "div20", role: "executive", manufacturer: "meridian", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-lux-escort-d30", name: "Meridian Consulate", body: "luxury", family: "car", division: "div30", role: "escort", manufacturer: "meridian", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-wgn-utility-d15", name: "Foundry Homestead", body: "wagon", family: "car", division: "div15", role: "commuter", manufacturer: "foundry", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-pkp-farm-d15", name: "Mesa Workhand 6", body: "pickup", family: "car", division: "div15", role: "offroad", manufacturer: "mesa", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-van-med-d20", name: "Sentinel Mercy Van", body: "van", family: "car", division: "div20", role: "medical", manufacturer: "sentinel", ruleset: "deluxe-1985" }),
  // Wave R1-2A: Cycles & Sidecars (5)
  Object.freeze({ key: "v-cyc-courier-d5", name: "Cairn Dispatch 1", body: "cycleLight", family: "cycle", division: "div5", role: "delivery", manufacturer: "cairn", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-cyc-street-d5", name: "Cairn Sparrow", body: "cycleLight", family: "cycle", division: "div5", role: "arena", manufacturer: "cairn", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-cyc-scout-d10", name: "Cairn Ridgeback", body: "cycleMedium", family: "cycle", division: "div10", role: "offroad", manufacturer: "cairn", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-cyc-sidecar-d10", name: "Cairn Tandem Lt", body: "cycleMedium", family: "cycle", division: "div10", role: "delivery", manufacturer: "cairn", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-cyc-heavy-d15", name: "Cairn Breakwall", body: "cycleHeavy", family: "cycle", division: "div15", role: "escort", manufacturer: "cairn", ruleset: "deluxe-1985" }),
  // Wave R1-2A: Trikes (5)
  Object.freeze({ key: "v-trk-lt-d5", name: "Cairn Tripod", body: "trikeLight", family: "trike", division: "div5", role: "commuter", manufacturer: "cairn", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trk-med-d10", name: "Mesa Dune Dart", body: "trikeMedium", family: "trike", division: "div10", role: "offroad", manufacturer: "mesa", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trk-rev-d15", name: "Cairn Wedge R", body: "trikeMedium", family: "trike", division: "div15", role: "arena", manufacturer: "cairn", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trk-hvy-d20", name: "Sentinel Three-Point", body: "trikeHeavy", family: "trike", division: "div20", role: "police", manufacturer: "sentinel", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trk-xl-d25", name: "Foundry Rampart Trike", body: "trikeXL", family: "trike", division: "div25", role: "escort", manufacturer: "foundry", ruleset: "deluxe-1985" }),
  // Wave R1-2B: Ten-Wheel Trucks (5)
  Object.freeze({ key: "v-10w-open-d30", name: "Crossroads Flatline", body: "cabOverEngine", family: "truck", division: "div30", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-10w-box-d40", name: "Crossroads Haulbox", body: "cabLongHood", family: "truck", division: "div40", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-10w-chilled-d40", name: "Crossroads Glacier", body: "cabOverEngine", family: "truck", division: "div40", role: "delivery", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-10w-tank-d60", name: "Crossroads Cistern", body: "cabLongHood", family: "truck", division: "div60", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-10w-tipper-d60", name: "Crossroads Quarry Tipper", body: "cabOverEngine", family: "truck", division: "div60", role: "military", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  // Wave R1-2B: Buses (4)
  Object.freeze({ key: "v-bus-mini-d25", name: "Highline Hopper", body: "minibus", family: "bus", division: "div25", role: "transit", manufacturer: "highline", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-bus-mini-lux-d30", name: "Meridian Parlor Mini", body: "minibus", family: "bus", division: "div30", role: "executive", manufacturer: "meridian", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-bus-30-d40", name: "Highline Crosstown 30", body: "bus30", family: "bus", division: "div40", role: "transit", manufacturer: "highline", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-bus-40-d80", name: "Highline Flagship 40", body: "bus40", family: "bus", division: "div80", role: "executive", manufacturer: "highline", ruleset: "deluxe-1985" }),
  // Wave R1-2B: Car Trailers (4)
  Object.freeze({ key: "v-trl-mini-d5", name: "Crossroads Pod-3", body: "trailerMini", family: "carTrailer", division: "div5", role: "delivery", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trl-flat-d10", name: "Crossroads Deck-10", body: "trailer10Flatbed", family: "carTrailer", division: "div10", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trl-van-d20", name: "Crossroads Vault-20", body: "trailer20Van", family: "carTrailer", division: "div20", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trl-reefer-d30", name: "Crossroads Frost-25", body: "trailer25Van", family: "carTrailer", division: "div30", role: "delivery", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  // Wave R1-2B: Tractors (3)
  Object.freeze({ key: "v-trc-cab-d40", name: "Crossroads Draught Cab", body: "tractorCabover", family: "tractor", division: "div40", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trc-long-d60", name: "Crossroads Linehaul 60", body: "tractorSleeperLongnose", family: "tractor", division: "div60", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-trc-mil-d80", name: "Sentinel Garrison Tractor", body: "tractorSleeperCabover", family: "tractor", division: "div80", role: "military", manufacturer: "sentinel", ruleset: "deluxe-1985" }),
  // Wave R1-2B: 40' Semis & Full Trailers (4)
  Object.freeze({ key: "v-semi-flat-d30", name: "Crossroads Deck-40", body: "semiFlatbed", family: "semiTrailer", division: "div30", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-semi-van-d60", name: "Crossroads Citadel-40", body: "semiVan", family: "semiTrailer", division: "div60", role: "escort", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-semi-tank-d80", name: "Crossroads Refinery-40", body: "semiTanker", family: "semiTrailer", division: "div80", role: "freight", manufacturer: "crossroads", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-semi-dump-d100", name: "Sentinel Bulwark-40", body: "semiDumper", family: "semiTrailer", division: "div100", role: "military", manufacturer: "sentinel", ruleset: "deluxe-1985" }),
  // Wave R1-2B: Helicopters and convertible vehicles (5)
  Object.freeze({ key: "v-hel-one-d40", name: "Kestrel Pipit", body: "heliOneMan", family: "helicopter", division: "div40", role: "offroad", manufacturer: "kestrel", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-hel-small-d60", name: "Kestrel Goshawk", body: "heliSmall", family: "helicopter", division: "div60", role: "medical", manufacturer: "kestrel", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-hel-std-d100", name: "Kestrel Petrel", body: "heliStandard", family: "helicopter", division: "div100", role: "police", manufacturer: "kestrel", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-hel-trn-unl", name: "Kestrel Albatross", body: "heliTransport", family: "helicopter", division: "unlimited", role: "military", manufacturer: "kestrel", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "v-ghp-lux-d60", name: "Kestrel Nomad Air", body: "luxury", family: "grasshopper", division: "div60", role: "executive", manufacturer: "kestrel", ruleset: "deluxe-1985" })
]);

export const DELUXE_DRIVER_ROSTER = Object.freeze([
  // Tier 1: Rookie (5)
  Object.freeze({ key: "d-rookie-nadia-okafor", name: "Nadia Okafor", tier: "rookie", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-rookie-tomas-herrera", name: "Tomas Herrera", tier: "rookie", primarySkill: "cyclist", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-rookie-devon-bates", name: "Devon Bates", tier: "rookie", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-rookie-mei-lin-zhou", name: "Mei-Lin Zhou", tier: "rookie", primarySkill: "trucker", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-rookie-caleb-foster", name: "Caleb Foster", tier: "rookie", primarySkill: "driving", ruleset: "deluxe-1985" }),
  // Tier 2: Regular (5)
  Object.freeze({ key: "d-regular-priya-nair", name: "Priya Nair", tier: "regular", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-regular-hector-salazar", name: "Hector Salazar", tier: "regular", primarySkill: "cyclist", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-regular-claire-bennett", name: "Claire Bennett", tier: "regular", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-regular-kenji-watanabe", name: "Kenji Watanabe", tier: "regular", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-regular-marcus-reed", name: "Marcus Reed", tier: "regular", primarySkill: "paramedic", ruleset: "deluxe-1985" }),
  // Tier 3: Pro (5)
  Object.freeze({ key: "d-pro-elena-morales", name: "Elena Morales", tier: "pro", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-pro-darius-cole", name: "Darius Cole", tier: "pro", primarySkill: "trucker", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-pro-hannah-lindholm", name: "Hannah Lindholm", tier: "pro", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-pro-rajiv-desai", name: "Rajiv Desai", tier: "pro", primarySkill: "helicopterPilot", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-pro-samira-haddad", name: "Samira Haddad", tier: "pro", primarySkill: "gunnery", ruleset: "deluxe-1985" }),
  // Tier 4: Veteran (5)
  Object.freeze({ key: "d-vet-victor-kowalski", name: "Victor Kowalski", tier: "veteran", primarySkill: "trucker", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-vet-simone-laurent", name: "Simone Laurent", tier: "veteran", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-vet-garrett-shaw", name: "Garrett Shaw", tier: "veteran", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-vet-amara-mensah", name: "Amara Mensah", tier: "veteran", primarySkill: "helicopterPilot", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-vet-owen-callahan", name: "Owen Callahan", tier: "veteran", primarySkill: "driving", ruleset: "deluxe-1985" }),
  // Tier 5: Ace (5)
  Object.freeze({ key: "d-ace-rafael-ortega", name: "Rafael Ortega", tier: "ace", primarySkill: "driving", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-ace-linnea-bergstrom", name: "Linnea Bergstrom", tier: "ace", primarySkill: "trucker", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-ace-malcolm-tate", name: "Malcolm Tate", tier: "ace", primarySkill: "helicopterPilot", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-ace-yvette-delgado", name: "Yvette Delgado", tier: "ace", primarySkill: "cyclist", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "d-ace-gideon-kessler", name: "Gideon Kessler", tier: "ace", primarySkill: "gunnery", ruleset: "deluxe-1985" })
]);

export const MAP_SIZE_TIERS = Object.freeze({
  standard: Object.freeze({ key: "standard", label: 'Standard (32"–64")', minWidth: 3200, maxWidth: 6400, minHeight: 2200, maxHeight: 4200 }),
  large: Object.freeze({ key: "large", label: 'Large (60"×44")', width: 6000, height: 4400, gridSize: 100, inchesWidth: 60, inchesHeight: 44 }),
  panoramic: Object.freeze({ key: "panoramic", label: 'Panoramic (80"×40")', width: 8000, height: 4000, gridSize: 100, inchesWidth: 80, inchesHeight: 40 }),
  grandSquare: Object.freeze({ key: "grandSquare", label: 'Grand Square (64"×64")', width: 6400, height: 6400, gridSize: 100, inchesWidth: 64, inchesHeight: 64 }),
  colossal: Object.freeze({ key: "colossal", label: 'Colossal (80"×64")', width: 8000, height: 6400, gridSize: 100, inchesWidth: 80, inchesHeight: 64 }),
  mega: Object.freeze({ key: "mega", label: 'Mega (100"×80")', width: 5000, height: 4000, gridSize: 50, inchesWidth: 100, inchesHeight: 80 }),
  grandCorridor: Object.freeze({ key: "grandCorridor", label: 'Grand Corridor (140"×70")', width: 7000, height: 3500, gridSize: 50, inchesWidth: 140, inchesHeight: 70 }),
  titan: Object.freeze({ key: "titan", label: 'Titan (128"×128")', width: 6400, height: 6400, gridSize: 50, inchesWidth: 128, inchesHeight: 128 })
});

export const MAP_SIZE_ORDER = Object.freeze(["standard", "large", "panoramic", "grandSquare", "colossal", "mega", "grandCorridor", "titan"]);

export const DELUXE_MAP_ROSTER = Object.freeze([
  // Arenas (4)
  Object.freeze({ key: "m-arena-foundry-bowl", name: "Foundry Bowl", category: "arena", sizeTier: "standard", wave: "R1-3A", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-crossfire-pit", name: "Crossfire Pit", category: "arena", sizeTier: "standard", wave: "R1-3A", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-split-oval", name: "Split-Deck Oval", category: "arena", sizeTier: "standard", wave: "R1-3A", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-scrapyard-gauntlet", name: "Scrapyard Gauntlet", category: "arena", sizeTier: "standard", wave: "R1-3A", ruleset: "deluxe-1985" }),
  // Road Encounters (3)
  Object.freeze({ key: "m-road-overpass-ambush", name: "Interstate Overpass Ambush", category: "road", sizeTier: "standard", wave: "R1-3A", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-road-canyon-switchback", name: "Canyon Switchback Pass", category: "road", sizeTier: "standard", wave: "R1-3A", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-road-strip-crossroads", name: "Suburban Strip Crossroads", category: "road", sizeTier: "standard", wave: "R1-3A", ruleset: "deluxe-1985" }),
  // Truck Stops (2)
  Object.freeze({ key: "m-stop-iron-mesa", name: "Iron Mesa Fuel & Rig Plaza", category: "truckStop", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-crossroads-oasis", name: "Crossroads Oasis Compound", category: "truckStop", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  // Military Bases (3)
  Object.freeze({ key: "m-mil-fort-redoubt", name: "Fort Redoubt Checkpoint", category: "military", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-mil-heliport-depot", name: "Heliport Supply Depot", category: "military", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-mil-proving-grounds", name: "Proving Grounds Motor Pool", category: "military", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  // Off-Road Scenes (4)
  Object.freeze({ key: "m-off-dry-wash", name: "Dry Wash Badlands", category: "offroad", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-timberline-creek", name: "Timberline Creek Crossing", category: "offroad", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-alkali-flats", name: "Alkali Flats & Sinkholes", category: "offroad", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-quarry-ridge", name: "Quarry Rim Ridge Trail", category: "offroad", sizeTier: "standard", wave: "R1-3B", ruleset: "deluxe-1985" }),
  // Wave R1-4: Large (60"×44", 6000×4400) (5)
  Object.freeze({ key: "m-city-market-grid", name: "Foundry Market Grid", category: "city", sizeTier: "large", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-twin-ring", name: "Twin-Ring Foundry Bowl", category: "arena", sizeTier: "large", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-redstone-depot", name: "Redstone Freight Depot", category: "truckStop", sizeTier: "large", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-pinewood-basin", name: "Pinewood Logging Basin", category: "offroad", sizeTier: "large", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-mil-ironclad-garrison", name: "Ironclad Motor Garrison", category: "military", sizeTier: "large", wave: "R1-4", ruleset: "deluxe-1985" }),
  // Wave R1-4: Panoramic (80"×40", 8000×4000) (5)
  Object.freeze({ key: "m-city-harborfront-ave", name: "Harborfront Avenue", category: "city", sizeTier: "panoramic", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-thunder-strip", name: "Mile-Long Thunder Strip", category: "arena", sizeTier: "panoramic", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-corridor-plaza", name: "Interstate Corridor Plaza", category: "truckStop", sizeTier: "panoramic", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-redrock-canyon", name: "Redrock Canyon Run", category: "offroad", sizeTier: "panoramic", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-road-twin-viaduct", name: "Twin-Span Viaduct", category: "road", sizeTier: "panoramic", wave: "R1-4", ruleset: "deluxe-1985" }),
  // Wave R1-4: Grand Square (64"×64", 6400×6400) (5)
  Object.freeze({ key: "m-city-civic-plaza", name: "Civic Plaza District", category: "city", sizeTier: "grandSquare", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-quad-vault", name: "Quad-Vault Megadome", category: "arena", sizeTier: "grandSquare", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-four-corners", name: "Four-Corners Rig Terminal", category: "truckStop", sizeTier: "grandSquare", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-marshwater-delta", name: "Marshwater Delta Flats", category: "offroad", sizeTier: "grandSquare", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-mil-starpoint-airfield", name: "Starpoint Airfield Base", category: "military", sizeTier: "grandSquare", wave: "R1-4", ruleset: "deluxe-1985" }),
  // Wave R1-4: Colossal (80"×64", 8000×6400) (5)
  Object.freeze({ key: "m-city-metro-midtown", name: "Metro Midtown Sector", category: "city", sizeTier: "colossal", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-grand-coliseum", name: "Grand Circuit Coliseum", category: "arena", sizeTier: "colossal", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-continental-hub", name: "Continental Freight Hub", category: "truckStop", sizeTier: "colossal", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-badlands-valley", name: "Highline Badlands Valley", category: "offroad", sizeTier: "colossal", wave: "R1-4", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-road-cloverleaf-exchange", name: "Crossroads Cloverleaf Exchange", category: "road", sizeTier: "colossal", wave: "R1-4", ruleset: "deluxe-1985" }),
  // Wave R1-5: Mega (100"×80", 5000×4000, grid.size 50) (6)
  Object.freeze({ key: "m-city-foundry-core", name: "Foundry Core District", category: "city", sizeTier: "mega", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-iron-circuit", name: "Ironworks Grand Circuit", category: "arena", sizeTier: "mega", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-milepost-depot", name: "Milepost Convoy Depot", category: "truckStop", sizeTier: "mega", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-timber-gorge", name: "Timberline Gorge Basin", category: "offroad", sizeTier: "mega", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-mil-blockhouse-proving", name: "Blockhouse Proving Complex", category: "military", sizeTier: "mega", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-road-triway-interchange", name: "Triway Skyway Interchange", category: "road", sizeTier: "mega", wave: "R1-5", ruleset: "deluxe-1985" }),
  // Wave R1-5: Grand Corridor (140"×70", 7000×3500, grid.size 50) (6)
  Object.freeze({ key: "m-city-canal-boulevard", name: "Canalfront Boulevard", category: "city", sizeTier: "grandCorridor", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-double-gauntlet", name: "Double-Length Gauntlet Bowl", category: "arena", sizeTier: "grandCorridor", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-interstate-strip", name: "Interstate Mile Strip", category: "truckStop", sizeTier: "grandCorridor", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-saltflat-run", name: "Alkali Saltflat Run", category: "offroad", sizeTier: "grandCorridor", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-mil-airstrip-corridor", name: "Longbow Airstrip Corridor", category: "military", sizeTier: "grandCorridor", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-road-canyon-causeway", name: "Redrock Canyon Causeway", category: "road", sizeTier: "grandCorridor", wave: "R1-5", ruleset: "deluxe-1985" }),
  // Wave R1-5: Titan (128"×128", 6400×6400, grid.size 50) (6)
  Object.freeze({ key: "m-city-metro-sector-nine", name: "Metro Sector Nine", category: "city", sizeTier: "titan", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-arena-championship-dome", name: "Championship Octadome", category: "arena", sizeTier: "titan", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-stop-crossroads-megahub", name: "Crossroads Megahub", category: "truckStop", sizeTier: "titan", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-off-riverlands-frontier", name: "Riverlands Frontier", category: "offroad", sizeTier: "titan", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-mil-starfort-citadel", name: "Starfort Proving Citadel", category: "military", sizeTier: "titan", wave: "R1-5", ruleset: "deluxe-1985" }),
  Object.freeze({ key: "m-road-ringway-exchange", name: "Metro Ringway Exchange", category: "road", sizeTier: "titan", wave: "R1-5", ruleset: "deluxe-1985" })
]);

export const DELUXE_VEHICLE_KEYS = Object.freeze(DELUXE_VEHICLE_ROSTER.map(entry => entry.key));
export const DELUXE_DRIVER_KEYS = Object.freeze(DELUXE_DRIVER_ROSTER.map(entry => entry.key));
export const DELUXE_MAP_KEYS = Object.freeze(DELUXE_MAP_ROSTER.map(entry => entry.key));
