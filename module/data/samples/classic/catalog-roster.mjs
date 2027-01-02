// SPDX-License-Identifier: GPL-3.0-only
// Classic inventory reservations (#934). Division targets are design briefs,
// never a price certification. The vehicle batches supply playable builds.
function assignment(primarySkill, ...vehicles) {
  return Object.freeze({ primarySkill, vehicles: Object.freeze(vehicles) });
}

function vehicle(key, name, family, role, division, ...skills) {
  return Object.freeze({
    key: "cv-" + key, name, family, role, division, ruleset: "classic-2014",
    requiredSkills: Object.freeze(skills.length ? skills : ["driving"])
  });
}

export const CLASSIC_ASSIGNMENTS = Object.freeze({
  rookie: Object.freeze([
    assignment("driving",
      vehicle("spool", "Reel Spool", "subcompact", "mill commuter", "div5"),
      vehicle("bobbin", "Reel Bobbin", "compact", "garment delivery", "div10")),
    assignment("driving",
      vehicle("chime", "Arclight Chime", "racing", "club sprint", "div15"),
      vehicle("metronome", "Arclight Metronome", "sedan", "pace car", "div10")),
    assignment("cyclist",
      vehicle("dab", "Kiln Dab", "cycle", "lab courier", "div5", "cyclist"),
      vehicle("glaze", "Kiln Glaze", "trike", "sample recovery", "div10", "cyclist")),
    assignment("boatPilot",
      vehicle("teal", "Sounding Teal", "pwc", "buoy inspection", "div10", "cyclist"),
      vehicle("plover", "Sounding Plover", "boat", "harbor launch", "div15", "boatPilot")),
    assignment("trucker",
      vehicle("breadline", "Rill Breadline", "truck", "bakery distribution", "div30", "trucker"),
      vehicle("proof", "Rill Proof", "van", "market sales", "div15"),
      vehicle("crumb", "Rill Crumb", "subcompact", "route scouting", "div5"))
  ]),
  regular: Object.freeze([
    assignment("driving",
      vehicle("carat", "Facet Carat", "car5", "assay transport", "div20"),
      vehicle("inlay", "Facet Inlay", "sedan", "metal-armored escort", "div25")),
    assignment("driving",
      vehicle("wick", "Arclight Wick", "racing", "gas sprint", "div20"),
      vehicle("mantle", "Arclight Mantle", "camper", "mobile workshop", "div25")),
    assignment("trucker",
      vehicle("tally", "Ledger Tally", "tractor", "mail haulage", "div40", "trucker"),
      vehicle("folio", "Ledger Folio", "trailer", "mail sorting", "div20", "trucker"),
      vehicle("slip", "Ledger Slip", "compact", "last mile courier", "div10")),
    assignment("helicopterPilot",
      vehicle("samara", "Canopy Samara", "helicopter", "forest survey", "div60", "helicopterPilot"),
      vehicle("burr", "Canopy Burr", "pickup", "ground support", "div15")),
    assignment("hoverPilot",
      vehicle("skim", "Fen Skim", "hovercraft", "marsh taxi", "div25", "hoverPilot"),
      vehicle("shoe", "Fen Shoe", "hovercraft", "reed cutter tender", "div30", "hoverPilot"))
  ]),
  pro: Object.freeze([
    assignment("driving",
      vehicle("ravel", "Reel Ravel", "sedan", "interceptor", "div30"),
      vehicle("seam", "Reel Seam", "car5", "road patrol", "div25")),
    assignment("trucker",
      vehicle("stave", "Orchard Stave", "bus", "harvest shuttle", "div60", "trucker"),
      vehicle("cask", "Orchard Cask", "truck", "cold chain", "div40", "trucker")),
    assignment("cyclist",
      vehicle("enamel", "Kiln Enamel", "cycle", "arena dueling", "div15", "cyclist"),
      vehicle("frit", "Kiln Frit", "trike", "convoy defense", "div20", "cyclist")),
    assignment("boatPilot",
      vehicle("awl", "Sounding Awl", "pwc", "surf rescue", "div15", "cyclist"),
      vehicle("gimbal", "Sounding Gimbal", "boat", "dive support", "div40", "boatPilot"),
      vehicle("cleat", "Sounding Cleat", "pickup", "slipway recovery", "div20")),
    assignment("driving",
      vehicle("arc", "Arclight Arc", "racing", "endurance racer", "div40"),
      vehicle("haze", "Arclight Haze", "luxury", "gas arena duel", "div30"))
  ]),
  veteran: Object.freeze([
    assignment("driving",
      vehicle("gorge", "Talus Gorge", "pickup", "military escort", "div40"),
      vehicle("scree", "Talus Scree", "camper", "field command", "div60")),
    assignment("boatPilot",
      vehicle("weir", "Fen Weir", "amphibian", "flood evacuation", "div40", "driving", "boatPilot"),
      vehicle("spill", "Fen Spill", "boat", "dam inspection", "div30", "boatPilot")),
    assignment("helicopterPilot",
      vehicle("crown", "Canopy Crown", "helicopter", "medevac", "div80", "helicopterPilot"),
      vehicle("larch", "Canopy Larch", "van", "ambulance", "div25")),
    assignment("trucker",
      vehicle("quire", "Ledger Quire", "tractor", "bridge crew", "div60", "trucker"),
      vehicle("leaf", "Ledger Leaf", "flatbed", "deck sections", "div25", "trucker"),
      vehicle("binding", "Ledger Binding", "flatbed", "pylon transport", "div25", "trucker")),
    assignment("hoverPilot",
      vehicle("firn", "Talus Firn", "hovercraft", "ice patrol", "div60", "hoverPilot"),
      vehicle("flake", "Talus Flake", "hovercraft", "weather station supply", "div40", "hoverPilot"))
  ]),
  ace: Object.freeze([
    assignment("driving",
      vehicle("flare", "Arclight Filament", "racing", "open circuit", "div80"),
      vehicle("umbra", "Arclight Umbra", "car5", "metal arena champion", "div60")),
    assignment("boatPilot",
      vehicle("oar", "Sounding Oar", "boat", "offshore escort", "div100", "boatPilot"),
      vehicle("skeg", "Sounding Skeg", "pwc", "slalom racing", "div20", "cyclist")),
    assignment("helicopterPilot",
      vehicle("snag", "Canopy Snag", "helicopter", "heavy interdiction", "unlimited", "helicopterPilot"),
      vehicle("ash", "Canopy Ash", "helicopter", "reconnaissance", "div80", "helicopterPilot")),
    assignment("trucker",
      vehicle("spine", "Ledger Spine", "tractor", "expedition convoy", "div100", "trucker"),
      vehicle("index", "Ledger Index", "flatbed", "drilling rig", "div40", "trucker"),
      vehicle("atlas", "Ledger Gazetteer", "flatbed", "survey equipment", "div30", "trucker")),
    assignment("hoverPilot",
      vehicle("surge", "Fen Surge", "hovercraft", "tidal pursuit", "div80", "hoverPilot"),
      vehicle("ebb", "Fen Ebb", "amphibian", "estuary patrol", "div60", "driving", "boatPilot"),
      vehicle("neap", "Fen Neap", "boat", "customs boarding", "div40", "boatPilot"))
  ])
});

export const CLASSIC_VEHICLE_ROSTER = Object.freeze(
  Object.values(CLASSIC_ASSIGNMENTS).flatMap(tier => tier.flatMap(entry => entry.vehicles))
);
