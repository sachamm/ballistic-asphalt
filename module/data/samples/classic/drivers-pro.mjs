// SPDX-License-Identifier: GPL-3.0-only
export const PRO = [
  {
    key: "c-pro-mireya-vela",
    name: "Mireya Vela",
    handle: "Shears",
    role: "Mill Road Pursuit Officer",
    tier: "pro",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 2,
    gunnery: 1,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-pro-mireya-vela.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 4, funds: 5350, prestige: 11, months: 0,
      skillPoints: [{ key: "security", points: 6 }],
      skills: [
        { key: "areaKnowledge", level: 1 },
        { key: "security", level: 1 },
        { key: "handgunner", level: 1 },
        { key: "fastTalk", level: 0 }
      ],
      log: [
        { month: 4, note: "Rode a full shift with every gate tender on the dye works loop. Got six different maps." },
        { month: 19, note: "Caught the bobtail that kept stripping parked vans. Took the Ravel through the drying sheds to get ahead of it." },
        { month: 34, note: "Pulled a strip of violet cloth off the west gate hinge. Found the same weave in my locker." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "heavyPistol" }, { preset: "radio" },
      { preset: "nightGoggles" }, { preset: "paintGrenade" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-ravel", role: "driver", nickname: "Ripcord", condition: "Pursuit-ready",
        notes: "Mireya parks the Reel Ravel nose out under the viaduct where she can reach either end of Mill Road."
      },
      {
        vehicleKey: "cv-seam", role: "driver", nickname: "Housecoat", condition: "Patched",
        notes: "The Reel Seam makes the gate rounds. A square of bright primer covers the scrape from the narrow south arch."
      }
    ],
    backstory: "Mireya Vela spent sixteen years cutting cloth on the night shift. She can still tell which mill made a bolt by the weave along its edge. The workers who pay for the Mill Road patrol call her Shears, and half of them still bring her trousers to hem.\n\nShe drives the Seam slowly enough to hear the gate tenders gossip. When a thief runs, she leaves the chase to whoever raised the alarm and takes the Ravel across the yards to meet them coming out.\n\nOn the first wet night of 2034 a van tore through the west gate carrying a load of violet cloth. Only one loom makes it. Mireya's sister runs that loom, and she left a swatch wrapped around a key in Mireya's locker. The key fits a freight lift at the dye works. Mireya needs someone to ride it down while she keeps the van from making a second trip."
  },
  {
    key: "c-pro-pavel-dima",
    name: "Pavel Dima",
    handle: "Windfall",
    role: "Harvest Shuttle and Refrigerated Freight Driver",
    tier: "pro",
    ruleset: "classic-2014",
    primarySkill: "trucker",
    driving: 0,
    gunnery: 0,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-pro-pavel-dima.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 7, funds: 8750, prestige: 10, months: 0,
      skillPoints: [{ key: "trucker", points: 4 }],
      skills: [
        { key: "trucker", level: 2 },
        { key: "areaKnowledge", level: 1 },
        { key: "paramedic", level: 0 },
        { key: "handgunner", level: 0 }
      ],
      log: [
        { month: 8, note: "Bought a share in the Stave with the proceeds from three hundred jars of pear butter." },
        { month: 31, note: "Rebuilt the Cask's cooling fan in a ditch. The fruit buyer docked me for two bruised pears." },
        { month: 48, note: "Took the last crew up to Lark Ridge. Counted nine fresh cracks across the road on the way back." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "miniTools" }, { preset: "radio" }, { preset: "shotgun" }
    ],
    vehicleGear: [
      { preset: "tools", quantity: 1, notes: "In the Orchard Cask beside a tin of spare fan bearings." },
      { preset: "medikit", quantity: 1, notes: "Under the front bench of the Orchard Stave." }
    ],
    carInventory: [
      {
        vehicleKey: "cv-stave", role: "driver", nickname: "Breakfast Club", condition: "In service",
        notes: "The Orchard Stave collects pickers before dawn. Pavel knows who boards at each stop by the sound of their boots."
      },
      {
        vehicleKey: "cv-cask", role: "driver", nickname: "Cold Snap", condition: "Fan rebuilt",
        notes: "Pavel uses the Orchard Cask for the downhill run to the packing house. A pear hangs from a string in the cab to show how hard he corners."
      }
    ],
    backstory: "Pavel Dima bought his first truck with fruit the packing house swept off the floor. He cooked the windfalls down in a borrowed kitchen, sold the jars at bus stops and eventually bought into the bus route too. A passenger who brings an empty jar still rides free.\n\nOn the hairpins below Lark Ridge he lets the back wheels of the Stave run right up to the white line. Anyone trying to pass on the drop side gets a long look at the valley floor.\n\nThe 2034 harvest is packed and chilled when the ridge starts to slide. The road crew will let one more pair of vehicles through before they cut a trench to divert the mud. Pavel can get the pickers down in the Stave. His entire year's income is sitting in the Cask, and the only other driver at the orchard has never taken a loaded truck down that grade."
  },
  {
    key: "c-pro-jori-bell",
    name: "Jori Bell",
    handle: "Chalkdust",
    role: "Arena Motorcyclist and Convoy Outrider",
    tier: "pro",
    ruleset: "classic-2014",
    primarySkill: "cyclist",
    driving: 0,
    gunnery: 1,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-pro-jori-bell.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "improved",
    bodyArmor: { value: 6, max: 6 },
    campaign: {
      general: 3, funds: 7150, prestige: 14, months: 0,
      skillPoints: [{ key: "cyclist", points: 7 }, { key: "gunnery", points: 2 }],
      skills: [
        { key: "cyclist", level: 2 },
        { key: "handgunner", level: 1 },
        { key: "running", level: 1 },
        { key: "streetwise", level: 0 }
      ],
      log: [
        { month: 5, note: "Put my first chalk map on the floor of the tire shed. Won the next heat by taking the drain side." },
        { month: 17, note: "Bought the Frit with my split of the Division 15 purse. Signed on to escort the tile trucks twice a week." },
        { month: 28, note: "Chased two red bikes off the highway. Spotted a tile company seal on one fairing. Lost them at the arena service tunnel." }
      ]
    },
    personalGear: [
      { preset: "improvedArmor" }, { preset: "machinePistol" }, { preset: "radio" },
      { preset: "smokeGrenade" }, { preset: "miniTools" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-enamel", role: "driver", nickname: "Blue Streak", condition: "Scrutineered",
        notes: "The Kiln Enamel carries a white scuff on the fairing from Jori's closest pass along the arena wall."
      },
      {
        vehicleKey: "cv-frit", role: "driver", nickname: "Wide Load", condition: "Road-ready",
        notes: "Jori rides the Kiln Frit behind the last tile truck, far enough back to see both shoulders of the road."
      }
    ],
    backstory: "Jori Bell draws every duel on the tire shed floor afterward. A blue chalk line for her bike, white for the other riders, a fat yellow X wherever she got scared. She lets rookies walk the lines in their socks and pays a dollar to anyone who finds her a cleaner way through.\n\nIn the Kiln Enamel she loves to squeeze past on the wall side. On escort duty she'll leave that same gap beside the Frit and wait for a raider to come up where the truckers can see them.\n\nTwo red bikes have been picking off stragglers from the tile convoy. Both just rolled into the pits for the 2034 pairs final. Jori has a spare entry, a box of chalk and forty minutes to teach a new partner how to herd both riders into the camera lane so the judges can read the serial numbers on those stolen fairings."
  },
  {
    key: "c-pro-anika-dey",
    name: "Anika Dey",
    handle: "Bobber",
    role: "Surf Rescue Pilot and Dive Tender",
    tier: "pro",
    ruleset: "classic-2014",
    primarySkill: "boatPilot",
    driving: 1,
    gunnery: 0,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-pro-anika-dey.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 5, funds: 6100, prestige: 12, months: 0,
      skillPoints: [{ key: "paramedic", points: 5 }],
      skills: [
        { key: "boatPilot", level: 2 }, { key: "cyclist", level: 2 },
        { key: "swimming", level: 1 },
        { key: "paramedic", level: 1 },
        { key: "areaKnowledge", level: 1 }
      ],
      log: [
        { month: 6, note: "Brought the Awl back through the reef gap with a sailmaker clinging to my collar." },
        { month: 23, note: "Held station over the old tram pier for six dives. Marked all four submerged rails on the chart." },
        { month: 39, note: "Found a fresh scrape on the third rail and yellow paint on the dive line. The missing cab is down there." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "radio" }
    ],
    vehicleGear: [
      { preset: "tools", quantity: 1, notes: "In a dry box behind the seat of the Sounding Cleat." },
      { preset: "portableMedikit", quantity: 1, notes: "Clip the kit to the Awl seat for pickup from the water. Leave it aboard when swimming." }
    ],
    carInventory: [
      {
        vehicleKey: "cv-awl", role: "driver", nickname: "Lemon Drop", condition: "Surf-ready",
        notes: "The yellow Sounding Awl can launch from the beach when the slipway is blocked."
      },
      {
        vehicleKey: "cv-gimbal", role: "driver", nickname: "Kettle Drum", condition: "Deck resealed",
        notes: "Anika runs the Sounding Gimbal for the pier divers. Their chart of the submerged tramway lives under the compass."
      },
      {
        vehicleKey: "cv-cleat", role: "driver", nickname: "Shore Leave", condition: "Salt-stained",
        notes: "The Sounding Cleat pickup works the lower slipway. Anika marks the highest tide of each winter inside its tailgate."
      }
    ],
    backstory: "Anika Dey's first job on the pier was selling paper cups of tea to the wreck divers. They taught her to hold a boat over a patch of seabed by lining up a rooftop with the end of a crane. She still does it when the spray blinds the cameras on the Gimbal.\n\nHer rescue crew calls her Bobber. Watch the yellow bow of the Awl disappear behind a breaker and she'll pop up beside the swimmer you lost sight of two waves ago.\n\nDuring the first king tide of 2034 a yellow harbor cab went off the tram pier. Its driver made the beach alone. Now a diver has heard knocking under the rails, and a salvage crew is backing a crane across the only ramp. Anika needs a driver to get the Cleat down there and hold the slipway open while she takes the Awl through the pilings."
  },
  {
    key: "c-pro-alden-rook",
    name: "Alden Rook",
    handle: "Lullaby",
    role: "Endurance Racer and Gasoline Arena Specialist",
    tier: "pro",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 2,
    gunnery: 1,
    mechanic: 1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-pro-alden-rook.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "improved",
    bodyArmor: { value: 6, max: 6 },
    campaign: {
      general: 6, funds: 9600, prestige: 13, months: 0,
      skillPoints: [{ key: "driving", points: 3 }, { key: "gunnery", points: 4 }],
      skills: [
        { key: "handgunner", level: 0 },
        { key: "running", level: 1 },
        { key: "fastTalk", level: 1 },
        { key: "paramedic", level: 0 }
      ],
      log: [
        { month: 11, note: "Drove the graveyard stint at Lantern Circuit. Nursed a single set of tires through to breakfast." },
        { month: 27, note: "Took second in the gas invitational. Paid the pit crew first and bought a proper bunk for the garage." },
        { month: 44, note: "Signed the Haze over as security for the Arc's entry fee. Kit caught a four-degree rise in left rear tire temperature on every long run." }
      ]
    },
    personalGear: [
      { preset: "improvedArmor" }, { preset: "fireSuit" }, { preset: "portableExtinguisher" },
      { preset: "radio" }, { preset: "miniTools" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-arc", role: "driver", nickname: "Small Hours", condition: "Qualified",
        notes: "The Arclight Arc is set up for the overnight race at Lantern Circuit. Two sets of seat inserts hang on the pit wall."
      },
      {
        vehicleKey: "cv-haze", role: "driver", nickname: "Room Service", condition: "Arena-ready",
        notes: "Alden's gas-powered Arclight Haze earns its keep in the luxury duels. The track cashier holds the title until Sunday."
      }
    ],
    backstory: "Alden Rook used to tune pianos in hotel bars. His old customers still recognize the four descending notes he hums over the radio when he has a corner just right. One night a tired mechanic fell asleep listening and the crew started calling him Lullaby.\n\nIn the Arc he can spend an hour shaving a breath off one bend. Put him in the Haze for a gas duel and he spends the opening lap making a show of how wide the big car turns. The first rival to cut inside gets a close look at his good flank.\n\nThe 2034 Lantern Twelve starts at sunset. Each time Kit brings the Arc in, the left rear tire is hotter than the pit display says. Alden hears a fifth note on the banking. He wants someone to ride the service road with a thermal scope and call the true reading before he commits to a double stint. A long stop to strip the hub could cost them the Haze. A short one could put Kit into the wall."
  }
];
