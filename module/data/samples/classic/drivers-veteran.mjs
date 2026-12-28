// SPDX-License-Identifier: GPL-3.0-only
export const VETERAN = [
  {
    key: "c-veteran-pilar-varela",
    name: "Pilar Varela",
    handle: "Foldout",
    role: "Military convoy escort chief",
    tier: "veteran",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 3,
    gunnery: 2,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-veteran-pilar-varela.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "improved",
    bodyArmor: { value: 6, max: 6 },
    campaign: {
      general: 4, funds: 18950, prestige: 22, months: 0,
      skillPoints: [{ key: "driving", points: 8 }, { key: "gunnery", points: 3 }],
      skills: [
        { key: "areaKnowledge", level: 2 },
        { key: "leadership", level: 1 },
        { key: "handgunner", level: 1 },
        { key: "communications", level: 0 }
      ],
      log: [
        { month: 8, note: "Walked the old ore road with Dad. Added three turnouts to the county sheet in red pencil." },
        { month: 34, note: "Reversed the last fuel truck into the middle turnout under fire. Got a standing escort contract out of it." },
        { month: 66, note: "Ran a night exercise from the Scree. Lost radio contact below the lime kilns for eleven minutes." },
        { month: 71, note: "Marked a fresh crack across the middle turnout. The convoy routing service still shows it green." }
      ]
    },
    personalGear: [
      { preset: "improvedArmor" }, { preset: "smg" }, { preset: "radio" },
      { preset: "nightGoggles" }, { preset: "smokeGrenade" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-gorge", role: "driver", nickname: "Red Pencil", condition: "Escort-ready",
        notes: "Pilar takes the Talus Gorge pickup ahead to check each turnout. A strip of red tape on the mirror marks the width of a tanker."
      },
      {
        vehicleKey: "cv-scree", role: "driver", nickname: "County Seat", condition: "Field-tested",
        notes: "The Talus Scree camper serves as field headquarters. Each driver moves a magnet across the map table on arrival."
      }
    ],
    backstory: "Pilar Varela can fold a county map one-handed. Her father printed them for the mines and paid her a penny a sheet to crease the switchbacks on the outside. The army bought the last of his stock in 2028 and hired Pilar to show its fuel crews where a rig could turn around.\n\nShe puts the least experienced driver directly behind her pickup. When the shooting starts she gives that driver one job, usually to keep her left tail light in sight. She has a terrible habit of going back for anyone who loses it.\n\nOn the first downhill run of 2034 the convoy route locks onto a turnout that slid into the canyon overnight. The lead tanker is already below the last radio mast. Pilar needs a rider to carry her paper correction down the ore track while she holds six rigs on a grade. The only safe place to turn them is a schoolyard. The first bus is due in eleven minutes."
  },
  {
    key: "c-veteran-amos-dube",
    name: "Amos Dube",
    handle: "Chalkline",
    role: "Dam inspector and flood evacuation pilot",
    tier: "veteran",
    ruleset: "classic-2014",
    primarySkill: "boatPilot",
    driving: 2,
    gunnery: 0,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-veteran-amos-dube.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 6, funds: 12500, prestige: 18, months: 0,
      skillPoints: [{ key: "boatPilot", points: 7 }, { key: "driving", points: 2 }],
      skills: [
        { key: "boatPilot", level: 3 },
        { key: "swimming", level: 2 },
        { key: "engineering", level: 1 },
        { key: "paramedic", level: 1 },
        { key: "climbing", level: 1 }
      ],
      log: [
        { month: 12, note: "Finished the wet survey of all nine piers. Sent the west bank tenants a copy of the flood chart." },
        { month: 38, note: "Took the Weir up the library steps and brought the book club out in three trips. They still owe me a pie." },
        { month: 63, note: "Found a broken gate shoe on the Spill run. Filed for a drawdown and marked the low houses." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "radio" }
    ],
    vehicleGear: [
      { preset: "miniTools", quantity: 1, notes: "Stowed by the Weir hatch so Amos can swim a line ashore without the tool roll." },
      { preset: "portableExtinguisher", quantity: 1, notes: "Clipped beside the Weir controls." }
    ],
    carInventory: [
      {
        vehicleKey: "cv-weir", role: "driver", nickname: "Porch Light", condition: "Seals renewed",
        notes: "The Fen Weir amphibian goes from the flooded streets to the ridge shelter. Amos chalks cleared addresses inside the door."
      },
      {
        vehicleKey: "cv-spill", role: "driver", nickname: "Plumb Bob", condition: "Survey-ready",
        notes: "Amos uses the Fen Spill inspection boat to photograph each pier from the same angle every month. A dent in the rail frames the shot."
      }
    ],
    backstory: "For years Amos Dube drew a blue chalk line across every new crack in the dam. A broken line meant a second look. On his days off he began marking the predicted high water on doorposts downstream. The landlords took him to court. Their tenants bought him a lifetime supply of chalk.\n\nAmos likes to bring the Weir in against the current, let the water settle it alongside a porch and ask the oldest resident who still has a light on. He'll let a rival boat take the credit for a rescue if it means another trip before dark.\n\nThe spring release of 2034 starts at six. A floating salvage yard has slipped its moorings and is drifting toward the only ramp out of the west bank. Its armed owner refuses a tow until somebody finds his son. Amos saw a boy fishing off Pier Nine this morning. He can take the Spill there or start moving families in the Weir. Who gets the other set of keys?"
  },
  {
    key: "c-veteran-arun-bedi",
    name: "Arun Bedi",
    handle: "Matinee",
    role: "Medevac pilot and ambulance driver",
    tier: "veteran",
    ruleset: "classic-2014",
    primarySkill: "helicopterPilot",
    driving: 1,
    gunnery: 1,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-veteran-arun-bedi.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 3, funds: 16080, prestige: 21, months: 0,
      skillPoints: [{ key: "helicopterPilot", points: 5 }, { key: "paramedic", points: 6 }],
      skills: [
        { key: "helicopterPilot", level: 3 },
        { key: "paramedic", level: 2 },
        { key: "fastTalk", level: 1 },
        { key: "running", level: 1 },
        { key: "navigation", level: 0 }
      ],
      log: [
        { month: 5, note: "Talked the cinema into lending us the roof on weekday afternoons. First transfer took nine minutes." },
        { month: 29, note: "Flew the Crown through the blackout with the ushers lighting the roof edge from below." },
        { month: 56, note: "Drove a full dress rehearsal through the freight tunnel in the Larch. Lost four minutes at the toll." },
        { month: 60, note: "Paid the ushers for a second set of lamps. Left them with Rosa in the ticket booth." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "portableMedikit" }, { preset: "radio" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-crown", role: "driver", nickname: "House Lights", condition: "Cleared for flight",
        notes: "The Canopy Crown helicopter shuttles patients between the cinema roof and the hill hospital. Arun tapes a photo of the approach above his knee."
      },
      {
        vehicleKey: "cv-larch", role: "driver", nickname: "Aisle Seat", condition: "Fresh brakes",
        notes: "The Canopy Larch ambulance waits by the service lift. The ushers keep the alley clear in exchange for rides home after closing."
      }
    ],
    backstory: "Arun Bedi's first ambulance shift ended with a broken axle in a cinema alley. The projectionist let him use the freight lift to get his patient up to a waiting helicopter. Five years later Arun flies that route himself. He still owes the projectionist a replacement for a very expensive door.\n\nGive him a frightened passenger and he'll talk them through the plot of a film, changing the ending to suit their taste. Give him a landing site he can't see and he'll turn back, even with a supervisor shouting in his ear.\n\nTonight is the sold-out premiere of the 2034 duel season highlights. A crash at the tunnel mouth has filled the alley with smoke. From the Crown, Arun sees two sets of landing lights, a block apart. Rosa says she lit neither. He needs someone in the Larch to reach the wreck and get a clear report to him before the crowd pours into the street."
  },
  {
    key: "c-veteran-zofia-krol",
    name: "Zofia Król",
    handle: "Buttonhook",
    role: "Bridge crew heavy hauler",
    tier: "veteran",
    ruleset: "classic-2014",
    primarySkill: "trucker",
    driving: 1,
    gunnery: 1,
    mechanic: 2,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-veteran-zofia-krol.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 5, funds: 21750, prestige: 20, months: 0,
      skillPoints: [{ key: "trucker", points: 9 }, { key: "engineering", points: 4 }],
      skills: [
        { key: "trucker", level: 3 },
        { key: "engineering", level: 2 },
        { key: "handgunner", level: 0 },
        { key: "teaching", level: 1 },
        { key: "climbing", level: 1 }
      ],
      log: [
        { month: 17, note: "Bought the Quire from the insolvent works board. The crew took the flatbeds in lieu of back pay." },
        { month: 42, note: "Backed a pylon through the dogleg at Pearl Mill on the first try. Collected twelve pies and a new apprentice." },
        { month: 73, note: "Tested the east approach with an empty Leaf. The ferry company chained the west gate behind us." },
        { month: 78, note: "Won a single crossing in arbitration. The permit expires at noon on market day." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "miniTools" }, { preset: "heavyPistol" },
      { preset: "radio" }, { preset: "portableExtinguisher" }
    ],
    vehicleGear: [{ preset: "tools", quantity: 1, notes: "Under the passenger seat of Pie Money." }],
    carInventory: [
      {
        vehicleKey: "cv-quire", role: "driver", nickname: "Pie Money", condition: "Clutch rebuilt",
        notes: "The crew's Ledger Quire tractor takes one flatbed at a time. Zofia keeps scale models of both in the cab for planning turns."
      },
      {
        vehicleKey: "cv-leaf", role: "driver", nickname: "Dance Floor", condition: "Loaded",
        notes: "A Ledger Leaf flatbed towed by Pie Money. Its stack of bridge deck sections is due at the east abutment."
      },
      {
        vehicleKey: "cv-binding", role: "driver", nickname: "Long Division", condition: "Resecured",
        notes: "The Ledger Binding flatbed carries the replacement pylon. Zofia tows it behind Pie Money with a spotter watching the far end from the roadside."
      }
    ],
    backstory: "Zofia Król bets a pie that she can put the back corner of a flatbed on a chalk cross. She collects even from apprentices. Every Friday she sets the winnings out on the longest piece of decking in the yard and invites the whole shift to lunch.\n\nAfter the county folded its bridge department, Zofia and the crew bought what they could and set up shop at Pearl Mill. She teaches turns with toy trucks on the lunch table. Anyone can call a stop on a job, and once a spotter does, even gunfire won't get her moving until she knows why.\n\nFor the 2034 market opening the crew promised a free crossing at Pearl Mill. The ferry company has to admit one load through its gate. Both the pylon and the deck are still outside. Zofia needs a driver with a spare tractor to take the deck through the gate. She will back the heavier pylon along the old towpath herself. Her best spotter just took a job with the ferry."
  },
  {
    key: "c-veteran-nell-akiyama",
    name: "Nell Akiyama",
    handle: "Kettle",
    role: "Lake ice patrol and weather station pilot",
    tier: "veteran",
    ruleset: "classic-2014",
    primarySkill: "hoverPilot",
    driving: 0,
    gunnery: 2,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-veteran-nell-akiyama.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 7, funds: 14360, prestige: 19, months: 0,
      skillPoints: [{ key: "hoverPilot", points: 6 }, { key: "navigation", points: 3 }],
      skills: [
        { key: "hoverPilot", level: 3 },
        { key: "navigation", level: 2 },
        { key: "survival", level: 1 },
        { key: "handgunner", level: 1 },
        { key: "science", level: 0 }
      ],
      log: [
        { month: 11, note: "Brought twelve cases of batteries to the island in the Flake. Took the night watch so the observer could sleep." },
        { month: 32, note: "Closed the lake road after finding open water behind the curling shed. Paid for the ruined race out of pocket." },
        { month: 67, note: "Clocked the westward drift of the south ice sheet from the Firn. Moved the finish flags ashore." },
        { month: 68, note: "Heard my old kettle whistle over the island channel at breakfast. The station has been empty since Tuesday." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "lifeJacket" }, { preset: "nightGoggles" },
      { preset: "miniTools" }, { preset: "radio" }, { preset: "foamGrenade" }
    ],
    vehicleGear: [
      { preset: "rifle", quantity: 1, notes: "Secured in the dry locker beneath the Firn patrol seat." }
    ],
    carInventory: [
      {
        vehicleKey: "cv-firn", role: "driver", nickname: "Skate Key", condition: "Patrol-ready",
        notes: "Wear the life jacket before boarding either hovercraft. Nell runs the Talus Firn hovercraft along the race boundary. A wax pencil track on the side window records where the ice last split."
      },
      {
        vehicleKey: "cv-flake", role: "driver", nickname: "Milk Float", condition: "Skirt resewn",
        notes: "The Talus Flake supply hovercraft carries dry stores to the island weather station. Its crew trades fresh milk for the observer's shortwave recordings."
      }
    ],
    backstory: "The island weather station used to end its morning broadcast with the rising whistle of Nell Akiyama's dented kettle. When the county cut the night shift, Nell took a hovercraft job to keep the station supplied. She still wakes up at four and makes tea for two.\n\nOn patrol she marks a turn by picking two points on shore and watching them slide together. She'll let a pursuer have the straight run down the lake. In a crosswind she can often beat them to the next buoy sideways. She takes it personally when racers ignore her flags.\n\nAn hour before the 2034 ice derby, somebody on the evacuated island has broadcast the all-clear, complete with kettle. Nell can see the starting grid drifting away from its access ramp. As race marshal she holds the purse. She offers the lot to the first crew that can get the racers off the ice while she heads out to meet the new forecaster."
  }
];
