// SPDX-License-Identifier: GPL-3.0-only
export const ACE = [
  {
    key: "c-ace-inez-baeza",
    name: "Inez Baeza",
    handle: "Encore",
    role: "Open Circuit Racer and Metal Arena Champion",
    tier: "ace",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 6,
    gunnery: 3,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-ace-inez-baeza.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "improved",
    bodyArmor: { value: 6, max: 6 },
    campaign: {
      general: 12, funds: 48700, prestige: 43, months: 0,
      skillPoints: [{ key: "driving", points: 9 }, { key: "gunnery", points: 4 }],
      skills: [
        { key: "handgunner", level: 1 },
        { key: "running", level: 2 },
        { key: "fastTalk", level: 2 },
        { key: "teaching", level: 1 }
      ],
      log: [
        { month: 9, note: "Drove all six takes of the viaduct chase and bought my first share in the stunt shop." },
        { month: 51, note: "Set the Quarry Loop lap record in Second Take. The crew got the bonus." },
        { month: 83, note: "Won the metal final at Tumbler Park with one good side left on the Umbra." },
        { month: 91, note: "Put up my title purse as the damage bond for a public qualifying session." }
      ]
    },
    personalGear: [
      { preset: "improvedArmor" }, { preset: "heavyPistol" }, { preset: "radio" },
      { preset: "portableExtinguisher" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-flare", role: "driver", nickname: "Second Take", condition: "Race-trimmed",
        notes: "The Arclight Filament still has a white dot on the hood where Inez lines up the Quarry Loop turn."
      },
      {
        vehicleKey: "cv-umbra", role: "driver", nickname: "Ovation", condition: "Replated",
        notes: "Her title-winning Arclight Umbra wears fresh metal on the left. The crew auctioned the old plates to pay entry fees for new drivers."
      }
    ],
    backstory: "Inez Baeza got her break in pictures because she could put a car through a breakaway wall six times and hit the same brick every time. By the time the studio sold its last camera truck, half the stunt shop had bought shares in her racing team. She still makes them vote on every job.\n\nWatch her run three identical laps in the Filament. On the fourth, when a rival finally commits to the inside pass, she gives them the whole corner and takes the lead back on the exit. In the Umbra she plays the same trick with a battered flank and a sudden turn.\n\nFor the 2034 opener, Inez bought an hour of track time for anyone who could bring a car. The owners just put a price on each lap. Her crew voted to run the session anyway. She needs a pace driver to get twelve amateurs round in one piece while she keeps the house team busy."
  },
  {
    key: "c-ace-oren-baptiste",
    name: "Oren Baptiste",
    handle: "Whistle",
    role: "Offshore Escort Skipper and Slalom Racer",
    tier: "ace",
    ruleset: "classic-2014",
    primarySkill: "boatPilot",
    driving: 0,
    gunnery: 3,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-ace-oren-baptiste.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 8, funds: 36250, prestige: 36, months: 0,
      skillPoints: [{ key: "boatPilot", points: 7 }, { key: "paramedic", points: 3 }],
      skills: [
        { key: "boatPilot", level: 5 }, { key: "cyclist", level: 4 },
        { key: "swimming", level: 3 },
        { key: "navigation", level: 2 },
        { key: "paramedic", level: 2 },
        { key: "handgunner", level: 1 },
        { key: "running", level: 0 }
      ],
      log: [
        { month: 14, note: "Took command of the first crew rotation out to the Far Sisters wind farm." },
        { month: 57, note: "Brought both repair barges home through a running fight at the cable crossing." },
        { month: 97, note: "Beat my own time at the Six Bells slalom. Spent the purse on a new set of gates." },
        { month: 104, note: "Moved the 2034 final inside the breakwater to clear a lane for the turbine tow." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "radio" }
    ],
    vehicleGear: [
      { preset: "portableMedikit", quantity: 1, notes: "Keep the rescue kit aboard the Oar under the yellow rail. Oren swims with only his armor and radio." }
    ],
    carInventory: [
      {
        vehicleKey: "cv-oar", role: "driver", nickname: "Choir Loft", condition: "Offshore-ready",
        notes: "The Sounding Oar escorts the slow repair barges. Oren paints a yellow handprint on the rail for every person hauled aboard."
      },
      {
        vehicleKey: "cv-skeg", role: "driver", nickname: "Pea Shooter", condition: "Freshly serviced",
        notes: "Oren lends the Sounding Skeg to challengers between timed runs so nobody can blame a loss on the machine."
      }
    ],
    backstory: "The Far Sisters deckhands know three of Oren Baptiste's whistles. One means cast off, one means duck, and the long descending trill means somebody owes him lunch. He started racing the supply crews around the turbine legs on idle Sundays. Now the Six Bells slalom pays a season's wages to the fastest pilot in the bay.\n\nOren likes to run the Oar close beside a barge, letting the high deck hide his turn until he can come round the bow across a pursuer's path. His first question after a fight is always the same. How many heads did you count?\n\nAt practice for the 2034 final he counted four people high on a floating turbine due to be towed out for scrap. The tug insists the tower is empty. Oren has twenty minutes to get alongside on the Skeg. He'll hand the wheel of the Oar to anyone who can keep the salvage boats off him that long."
  },
  {
    key: "c-ace-sumi-kanda",
    name: "Sumi Kanda",
    handle: "Cicada",
    role: "Helicopter Reconnaissance and Interdiction Pilot",
    tier: "ace",
    ruleset: "classic-2014",
    primarySkill: "helicopterPilot",
    driving: 1,
    gunnery: 4,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-ace-sumi-kanda.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "improved",
    bodyArmor: { value: 6, max: 6 },
    campaign: {
      general: 14, funds: 61700, prestige: 39, months: 0,
      skillPoints: [{ key: "helicopterPilot", points: 6 }, { key: "communications", points: 2 }],
      skills: [
        { key: "helicopterPilot", level: 5 },
        { key: "communications", level: 3 },
        { key: "navigation", level: 2 },
        { key: "handgunner", level: 2 },
        { key: "running", level: 1 },
        { key: "areaKnowledge", level: 2 }
      ],
      log: [
        { month: 18, note: "Flew the entire orchard belt with a relay technician and marked every gap in radio coverage." },
        { month: 46, note: "Turned a column of fuel thieves back at Pear Ridge. All three tankers recovered." },
        { month: 74, note: "The growers signed both helicopters for another two harvests and paid for a second ground crew." },
        { month: 86, note: "Delivered fresh signal cloths to every pump house except Upper Nine. The pad there was occupied." }
      ]
    },
    personalGear: [
      { preset: "improvedArmor" }, { preset: "smg" }, { preset: "nightGoggles" },
      { preset: "radio" }, { preset: "smokeGrenade" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-snag", role: "driver", nickname: "Thunder Plum", condition: "On alert",
        notes: "The heavy Canopy Snag waits at the packing sheds where a ground observer can flag Sumi down for a last change of orders."
      },
      {
        vehicleKey: "cv-ash", role: "driver", nickname: "Pollen Count", condition: "Survey-ready",
        notes: "Sumi flies the Canopy Ash on the dawn patrol. Grease-pencil circles on the side glass mark the sight lines for her observer."
      }
    ],
    backstory: "Sumi Kanda learned the orchard belt one broken radio at a time. For years she flew technicians to the ridge relays, listening to the dry insect rasp that earned her a handle. In the valleys where nobody could raise a signal, she taught the pump crews to lay out colored cloths on the roofs.\n\nShe scouts in the Ash at first light, when every truck throws a long shadow. If she has to bring out the Snag, she leaves a road open and tells the ground crew exactly where to wait for anyone who takes it.\n\nOn the first morning of the 2034 harvest, Upper Nine put out the red cloth for a hijacking. The dispatcher wants Sumi to stop a white tanker heading down the grade. Two identical tankers just came out of the fog, and her father drives one of them. She needs a crew at the weighbridge to separate the pair before they reach the crowded fruit market."
  },
  {
    key: "c-ace-levon-darak",
    name: "Levon Darak",
    handle: "Shims",
    role: "Drilling Expedition Convoy Boss",
    tier: "ace",
    ruleset: "classic-2014",
    primarySkill: "trucker",
    driving: 2,
    gunnery: 2,
    mechanic: 3,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-ace-levon-darak.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "improved",
    bodyArmor: { value: 6, max: 6 },
    campaign: {
      general: 11, funds: 52900, prestige: 35, months: 0,
      skillPoints: [{ key: "trucker", points: 12 }, { key: "engineering", points: 4 }],
      skills: [
        { key: "trucker", level: 6 },
        { key: "engineering", level: 2 },
        { key: "leadership", level: 2 },
        { key: "survival", level: 2 },
        { key: "handgunner", level: 1 },
        { key: "running", level: 0 }
      ],
      log: [
        { month: 32, note: "Rebuilt the expedition tractor in the yard at Red Pan. Kept the original brass bunk lamp." },
        { month: 79, note: "Backed the drill down the old quarry road after the last switchback gave way." },
        { month: 126, note: "Used my cut from the south basin wells to buy the survey flatbed outright." },
        { month: 138, note: "Took a deposit from the Red Pan kitchen committee for one well beside the school." }
      ]
    },
    personalGear: [
      { preset: "improvedArmor" }, { preset: "shotgun" }, { preset: "miniTools" },
      { preset: "gasMask" }, { preset: "radio" }
    ],
    vehicleGear: [{ preset: "tools", quantity: 1, notes: "In the drawer under the bunk in Breadwinner." }],
    carInventory: [
      {
        vehicleKey: "cv-spine", role: "driver", nickname: "Breadwinner", condition: "Overhauled",
        notes: "Levon takes the Ledger Spine out with one flatbed at a time. The driver's door carries a penciled list of bridges he trusts."
      },
      {
        vehicleKey: "cv-index", role: "driver", nickname: "Long Tooth", condition: "Rig secured",
        notes: "The Ledger Index carries the folded drilling rig. Levon walks the tight turns before towing it through."
      },
      {
        vehicleKey: "cv-atlas", role: "driver", nickname: "Tea Tray", condition: "Leveled",
        notes: "The Ledger Gazetteer hauls survey equipment in padded cases. A bubble level at each corner tells the crew when to unpack."
      }
    ],
    backstory: "Levon Darak keeps a tobacco tin of little brass shims in his pocket. He once spent a whole afternoon leveling a survey table while an armed escort billed him by the minute. The well they sank that night still supplies half the basin. The escort captain married him the next spring.\n\nOn a hard climb he puts the quickest escort behind the load, where the driver can see a chain work loose. When trouble starts he talks the convoy through the next bend in the same mild voice he uses to read a recipe.\n\nRed Pan has paid him in advance for its first public well. The survey array on Tea Tray has found a buried pipe beneath the schoolyard. Every night at two it warms up for nine minutes. The water board says the line was cut in 2034. Levon needs a crew to follow the heat uphill before the drill comes off Long Tooth in the morning. His husband recognizes the pipe markers from a field hospital he helped evacuate."
  },
  {
    key: "c-ace-tamsin-reed",
    name: "Tamsin Reed",
    handle: "Halfpenny",
    role: "Estuary Customs Pursuit Pilot",
    tier: "ace",
    ruleset: "classic-2014",
    primarySkill: "hoverPilot",
    driving: 2,
    gunnery: 2,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-ace-tamsin-reed.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 7, funds: 28750, prestige: 31, months: 0,
      skillPoints: [{ key: "hoverPilot", points: 8 }, { key: "boatPilot", points: 5 }],
      skills: [
        { key: "hoverPilot", level: 4 },
        { key: "boatPilot", level: 3 },
        { key: "swimming", level: 2 },
        { key: "law", level: 2 },
        { key: "streetwise", level: 1 },
        { key: "handgunner", level: 2 },
        { key: "running", level: 1 }
      ],
      log: [
        { month: 8, note: "Passed the amphibian road test on the old sea wall with a fish van coming the other way." },
        { month: 34, note: "Caught the bond thieves on the East Flats and returned the dockers' payroll before shift change." },
        { month: 59, note: "Won a refund for forty ferry families at the harbor tribunal. The clerk still owes me half a penny." },
        { month: 67, note: "Signed for the midnight boarding detail on the last tide of the 2034 customs amnesty." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "heavyPistol" }, { preset: "radio" },
      { preset: "nightGoggles" }, { preset: "flashGrenade" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-surge", role: "driver", nickname: "Quick Change", condition: "Skirt patched",
        notes: "The Fen Surge takes the short route over the East Flats. Tamsin marks new oyster beds on the chart after every run."
      },
      {
        vehicleKey: "cv-ebb", role: "driver", nickname: "Boot Money", condition: "Road and water tested",
        notes: "Tamsin drives the amphibious Fen Ebb down the sea wall and enters the estuary at the old ferry ramp."
      },
      {
        vehicleKey: "cv-neap", role: "driver", nickname: "Exact Fare", condition: "Boarding-ready",
        notes: "The Fen Neap has fresh rope fenders for coming alongside the painted hulls of the houseboats."
      }
    ],
    backstory: "Tamsin Reed spent her first season in customs unpicking a rounding error on the ferry tolls. The refund came to half a penny a trip over eleven years. The ferry families had a single halfpenny struck in silver and gave it to her at the tribunal. The name stuck.\n\nIn a chase she watches the birds. A line of waders will tell her where the mud begins long before the depth marks come into view. She cuts across in the Surge and waits at the next bend, rolling the coin over her knuckles.\n\nThe 2034 customs amnesty ends at midnight. The ferry families have until then to bring their savings club's houseboat to the customs pontoon and declare the cash aboard. Somebody has chained the swing bridge shut. Tamsin can run the Ebb up the bank to find the keeper or take the Neap alongside and count the money under way. Either way she wants witnesses. Her own name is on the first page of the book."
  }
];
