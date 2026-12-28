// SPDX-License-Identifier: GPL-3.0-only
export const REGULAR = [
  {
    key: "c-regular-veda-quill",
    name: "Veda Quill",
    handle: "Touchstone",
    role: "Assay Transport and Armored Escort",
    tier: "regular",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 1,
    gunnery: 1,
    mechanic: -1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-regular-veda-quill.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "improved",
    bodyArmor: { value: 6, max: 6 },
    campaign: {
      general: 3, funds: 3650, prestige: 6, months: 0,
      skillPoints: [{ key: "driving", points: 4 }],
      skills: [
        { key: "security", level: 1 },
        { key: "handgunner", level: 0 },
        { key: "science", level: 0 }
      ],
      log: [
        { month: 2, note: "Took over the east pit run for a share of the assay fee. Bought a camera out of the first check." },
        { month: 11, note: "Brought six ore trucks through the furnace district after the night shift walked out. The crew voted me onto the bond committee." },
        { month: 18, note: "Filed a protest over lot 81 and put down $400 for an independent melt. Kept the receipt." }
      ]
    },
    personalGear: [
      { preset: "improvedArmor" }, { preset: "heavyPistol" }, { preset: "portableCamera" },
      { preset: "radio" }, { preset: "smokeGrenade" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-carat", role: "driver", nickname: "Pin Money", condition: "Dust-sealed",
        notes: "Veda takes the Facet Carat through the old weigh house so both crews can watch her sign for each sample."
      },
      {
        vehicleKey: "cv-inlay", role: "driver", nickname: "Apron", condition: "Plate edges scarred",
        notes: "In the metal-armored Facet Inlay she rides beside the lead truck, leaving the median clear for a disabled hauler."
      }
    ],
    backstory: "Veda Quill made her copper earrings from the first pour she ever tested. Twenty years at the furnace taught her how much a stray fleck of gold in a sample can cost a buyer. Taking custody of the samples herself taught her what a buyer will pay to lose one.\n\nShe photographs every fresh seal against the palm of the person who pressed it. At a roadblock she asks her escort to keep talking on the open channel while she eases the Carat back to the last place she could turn around.\n\nThe east pit crew put up their homes to buy the tailings from the 2034 spring dig. According to the mill, the pile is worthless. Veda has a second sample and a booking at the public furnace at noon. The mill has hired her own relief driver to meet her at the scales. She knows exactly how long he'll talk."
  },
  {
    key: "c-regular-nico-aranda",
    name: "Nico Aranda",
    handle: "Hiccup",
    role: "Gas Sprint Racer and Traveling Mechanic",
    tier: "regular",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 1,
    gunnery: 0,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-regular-nico-aranda.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 2, funds: 2475, prestige: 7, months: 0,
      skillPoints: [{ key: "driving", points: 6 }],
      skills: [
        { key: "fastTalk", level: 1 },
        { key: "running", level: 0 },
        { key: "handgunner", level: 0 }
      ],
      log: [
        { month: 1, note: "Traded a winter of engine work for a share in the Mantle. My half has the sink." },
        { month: 7, note: "Stalled on the front row at Lime Kiln. Restarted, finished third and picked up six paying customers." },
        { month: 15, note: "Posted two entries for the 2034 pairs sprint and gave Luz the better set of tires." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "fireSuit" }, { preset: "miniTools" },
      { preset: "portableExtinguisher" }, { preset: "lightPistol" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-wick", role: "driver", nickname: "Soup Can", condition: "Race-tuned",
        notes: "The Arclight Wick still coughs once on a cold start. Nico can pick it out by ear in a paddock full of gas racers."
      },
      {
        vehicleKey: "cv-mantle", role: "driver", nickname: "House Call", condition: "Oil-stained",
        notes: "The Arclight Mantle doubles as a traveling workshop. Customers write their place in line in grease pencil on the camper door."
      }
    ],
    backstory: "Nico Aranda used to do impressions of sick engines on the pit radio. People started calling in for a diagnosis. Now he and his cousin Luz follow the sprint circuit in a camper, fixing other people's cars on Friday and trying to beat them on Saturday.\n\nNico likes to let a rival hear him lift off the gas just before a bend. When they cut across to close the door he swings wide for a clean run down the straight. Luz taught him that one. She still falls for it.\n\nIn the 2034 pairs sprint the purse goes to the team whose second car crosses first. Luz broke her wrist this morning starting a customer's generator. She can call the race from the pits, provided Nico finds a driver with a car by sundown. The fastest volunteer so far is the man who owes them three months' worth of repair bills."
  },
  {
    key: "c-regular-ellis-han",
    name: "Ellis Han",
    handle: "Postscript",
    role: "Night Mail Trucker and Rural Carrier",
    tier: "regular",
    ruleset: "classic-2014",
    primarySkill: "trucker",
    driving: 0,
    gunnery: 0,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-regular-ellis-han.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 4, funds: 4120, prestige: 5, months: 0,
      skillPoints: [{ key: "trucker", points: 3 }],
      skills: [
        { key: "trucker", level: 1 },
        { key: "areaKnowledge", level: 1 },
        { key: "handgunner", level: 0 }
      ],
      log: [
        { month: 3, note: "Talked the depot into letting us sort at the junction. Cut forty miles off the night run." },
        { month: 12, note: "Spent the winter bonus on a used Slip. First delivery up the stair road was a box of pears." },
        { month: 21, note: "Accepted 63 registered letters for the reservoir towns. Dispatch returned my request for a second carrier unsigned." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "shotgun" }, { preset: "radio" },
      { preset: "miniTools" }, { preset: "nightGoggles" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-tally", role: "driver", nickname: "Night Letter", condition: "Brakes overhauled",
        notes: "Ellis backs the Ledger Tally and its trailer into the junction yard in one sweep so the tractor faces the only exit."
      },
      {
        vehicleKey: "cv-folio", role: "driver", nickname: "Pigeon Loft", condition: "Dry and serviceable",
        notes: "Towed by the Tally, the Ledger Folio becomes a sorting office at each stop. Old brass pigeonholes still bear the names of drowned towns."
      },
      {
        vehicleKey: "cv-slip", role: "driver", nickname: "Doorbell", condition: "Sills dented",
        notes: "The Ledger Slip waits at the junction for the last stretch up the stair road. Two quick taps of the horn bring the dogs out."
      }
    ],
    backstory: "Give Ellis Han an envelope addressed to the blue house past the goats and he'll want to know what year you visited. He sorted mail for the reservoir valley until the water came up. These days he drives the night rig and spends his breakfast hour penciling new addresses into the old route book.\n\nHe'll wait out a running fight in a siding. Get between him and a carrier working on foot, though, and he'll swing the whole rig across the road to give them cover.\n\nThe 2034 resettlement checks arrived with a catch. Every household has to sign in person by Friday or the money goes back to the county. Sixty-three families share one official address, a post office under eighty feet of water. Ellis needs someone to guard the sorting trailer while he takes the Slip uphill. A county tow crew is already measuring the gate."
  },
  {
    key: "c-regular-orla-voss",
    name: "Orla Voss",
    handle: "Treeline",
    role: "Forest Survey Pilot",
    tier: "regular",
    ruleset: "classic-2014",
    primarySkill: "helicopterPilot",
    driving: 0,
    gunnery: 0,
    mechanic: -1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-regular-orla-voss.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 3, funds: 3860, prestige: 4, months: 0,
      skillPoints: [{ key: "helicopterPilot", points: 5 }],
      skills: [
        { key: "helicopterPilot", level: 1 },
        { key: "climbing", level: 1 },
        { key: "navigation", level: 0 },
        { key: "paramedic", level: 0 }
      ],
      log: [
        { month: 2, note: "Flew the county's first winter tree count. Had to do the north slope twice because I left the lens cap on." },
        { month: 10, note: "Marked three emergency landing sites along the fire road with Finn and the lookout crew." },
        { month: 17, note: "Recorded the first slide above the switchyard. Sent the footage to the rail office and got a busy signal on the follow-up call." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "portableCamera" }, { preset: "radio" },
      { preset: "hatchet" }, { preset: "tintedGoggles" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-samara", role: "driver", nickname: "Mayfly", condition: "Flight-ready",
        notes: "Orla flies the Canopy Samara along the same ridges each season. Matching shadows in the photographs help her spot new gaps in the canopy."
      },
      {
        vehicleKey: "cv-burr", role: "driver", nickname: "Stump Jumper", condition: "Brush-scratched",
        notes: "She takes the Canopy Burr up the fire road to check clearings on foot before sending a pilot in to land."
      }
    ],
    backstory: "Orla Voss spent six summers climbing seed trees. From the top of a fir she could see the survey helicopter go by every Thursday, and one day she climbed down early enough to catch the pilot at lunch. He offered to teach her to fly if she'd teach him how to get his camera out of a tree.\n\nShe still makes a little pencil sketch of every ridge before she takes a photograph. That's how she caught the whole west slope moving in the 2034 thaw. A stand of white pines had crept downhill past the lookout tower, roots and all.\n\nFinn is up there with a broken ankle and a radio that only receives. Fog is swallowing the landing sites from the bottom up. Orla can try for the highest clearing now or lead a crew up the fire road in the Burr. Either way, somebody has to get down to the switchyard and turn the morning train around."
  },
  {
    key: "c-regular-benjie-lazaro",
    name: "Benjie Lazaro",
    handle: "Mudlark",
    role: "Marsh Taxi Pilot and Reed Crew Tender",
    tier: "regular",
    ruleset: "classic-2014",
    primarySkill: "hoverPilot",
    driving: -1,
    gunnery: 0,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-regular-benjie-lazaro.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 2, funds: 2940, prestige: 6, months: 0,
      skillPoints: [{ key: "hoverPilot", points: 4 }],
      skills: [
        { key: "hoverPilot", level: 1 },
        { key: "swimming", level: 1 },
        { key: "areaKnowledge", level: 1 },
        { key: "handgunner", level: 0 }
      ],
      log: [
        { month: 1, note: "Bought out my uncle's half of the taxi route. He kept the bell." },
        { month: 8, note: "Patched the Shoe with a strip of yellow roofing and picked up the west bank cutting contract." },
        { month: 16, note: "Took a deposit for the lantern procession. Spent it on a new searchlight and enough ribbon to dress both fans." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "lifeJacket" }, { preset: "portableSearchlight" },
      { preset: "radio" }, { preset: "lightPistol" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-skim", role: "driver", nickname: "Good China", condition: "Freshly painted",
        notes: "Wear the life jacket before boarding either hovercraft. Benjie keeps a cup and saucer on the Fen Skim's dash. If they rattle on the approach to a dock, the passenger rides free."
      },
      {
        vehicleKey: "cv-shoe", role: "driver", nickname: "Yellow Hem", condition: "Skirt patched",
        notes: "The Fen Shoe carries blades and hot meals out to the reed cutters. A bright yellow patch makes it easy to spot among the rushes."
      }
    ],
    backstory: "Benjie Lazaro can tell which of the west bank families is getting married by the smell of the rice cooking on the dock. As a boy he rang the bell on his uncle's taxi whenever a bride stepped aboard. Now he keeps a spare bouquet in the taxi for couples who elope. On weekdays he tends the cutting crews who supply the roofers on both banks.\n\nHe starts his turns early and lets the hovercraft slide sideways into the narrow cuts. Anyone chasing him by the sound of the fan usually ends up a channel over.\n\nFor the 2034 lantern wedding, the brides hired Benjie to lead twenty little boats home in the dark. This afternoon a toll crew strung a boom across the bridal route. One bride wants to pay up. The other has a cousin on the cutters and a plan to open a fresh channel. Benjie has two craft, a roll of ribbon for marking turns and just enough daylight to show a second pilot the way."
  }
];
