// SPDX-License-Identifier: GPL-3.0-only
export const ROOKIE = [
  {
    key: "c-rookie-jacinta-velez",
    name: "Jacinta Velez",
    handle: "Selvage",
    role: "Mill Shift and Garment Driver",
    tier: "rookie",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 0,
    gunnery: -1,
    mechanic: 0,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-rookie-jacinta-velez.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 2, funds: 645, prestige: 1, months: 0,
      skillPoints: [{ key: "driving", points: 3 }],
      skills: [{ key: "streetwise", level: 0 }],
      log: [
        { month: 1, note: "Bought the Spool with my last loom bonus. Replaced both door catches before taking a passenger." },
        { month: 2, note: "Kept the coat run going through the bridge closure. The cutters voted me a key to the Bobbin." },
        { month: 4, note: "Unpicked a gold hem on a returned coat. Found our missing pay slips folded into the lining." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "miniTools" }, { preset: "radio" }, { preset: "smokeGrenade" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-spool", role: "driver", nickname: "Shift Whistle", condition: "Patched",
        notes: "Jacinta parks her Reel Spool nose out in the gap between the mill fence and the old dye house."
      },
      {
        vehicleKey: "cv-bobbin", role: "driver", nickname: "Sunday Best", condition: "Clean",
        notes: "The cutting room shares this Reel Bobbin. A grease pencil tally on the side glass counts coats out and hangers back."
      }
    ],
    backstory: "Jacinta Velez spent twelve years coaxing another season out of the mill's looms. In March 2034 a new set of machines arrived with a service contract and she had a choice of jobs, sweeping up or driving. She still wears a length of gold thread in her braid so the night shift can pick her out in the crush at the gate. She'll tell you which watchman likes a joke and which one will sell your route for the price of lunch.\n\nSomebody in payroll has been sewing the real piece rates into the hems of returned coats. Tonight the last bundle goes up for auction at the freight depot. Jacinta can take the Bobbin through the front gate on a collection order, or squeeze the Spool down the dye house alley and meet the clerk in private. A pair of mill guards just offered to ride along."
  },
  {
    key: "c-rookie-desmond-pike",
    name: "Desmond Pike",
    handle: "Fermata",
    role: "Club Sprinter and Pace Driver",
    tier: "rookie",
    ruleset: "classic-2014",
    primarySkill: "driving",
    driving: 0,
    gunnery: 0,
    mechanic: -1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-rookie-desmond-pike.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 1, funds: 920, prestige: 2, months: 0,
      skillPoints: [{ key: "driving", points: 4 }],
      skills: [{ key: "paramedic", level: 0 }],
      log: [
        { month: 1, note: "Swapped four Saturdays on the aid crew for a sprint school place." },
        { month: 2, note: "Led my first rolling start. Got all eight cars over the stripe in pairs." },
        { month: 3, note: "Took third in the dusk sprint and paid the entry fee for the summer final." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "radio" }, { preset: "portableMedikit" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-chime", role: "driver", nickname: "Downbeat", condition: "Track-ready",
        notes: "The club rents Desmond this Arclight Chime by the heat. He tapes his split times to the rim of the wheel."
      },
      {
        vehicleKey: "cv-metronome", role: "driver", nickname: "Long Count", condition: "Freshly serviced",
        notes: "Two crews share the Arclight Metronome. Desmond always checks the course from the passenger seat before his pace lap."
      }
    ],
    backstory: "On the radio Desmond Pike can hold the word steady for an entire back straight. His old brass band gave him the name Fermata for how long he could stretch the last note of a hymn. The name stuck when he took the wheel of the club pace car in the spring of 2034. Give him a row of mirrors full of impatient duelists and he'll bring them round at a walk. Give him a clear track and he still brakes a little early.\n\nThe summer final starts in twelve minutes. His old partner on the aid crew just called from inside the banked turn. Their ambulance is stuck behind a jammed service gate and the starter has waved off her request for a delay. Desmond could borrow the pace car and lead a slow lap to buy her time. His alternate is already buckling into the Chime."
  },
  {
    key: "c-rookie-noor-daryan",
    name: "Noor Daryan",
    handle: "Slip",
    role: "Ceramics Lab Dispatch Rider",
    tier: "rookie",
    ruleset: "classic-2014",
    primarySkill: "cyclist",
    driving: -1,
    gunnery: -1,
    mechanic: -1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-rookie-noor-daryan.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 3, funds: 710, prestige: 0, months: 0,
      skillPoints: [{ key: "cyclist", points: 2 }],
      skills: [{ key: "cyclist", level: 0 }, { key: "science", level: 0 }, { key: "handgunner", level: 0 }],
      log: [
        { month: 1, note: "Passed the cycle test on my second try. Paid for the cone I took home on the first." },
        { month: 3, note: "Collected six boxes of broken tiles from the test range. Lost one afternoon matching chips to trays." },
        { month: 5, note: "Set aside the two halves of test disk fourteen. The fracture faces don't match." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "gasMask" }, { preset: "lightPistol" }, { preset: "paintGrenade" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-dab", role: "driver", nickname: "Thumbprint", condition: "Dusty",
        notes: "A white handprint marks the lab's Kiln Dab. Noor rides it between the firing shed and the range office."
      },
      {
        vehicleKey: "cv-glaze", role: "driver", nickname: "Egg Carton", condition: "Scuffed",
        notes: "Noor packs the Kiln Glaze with felt trays for the slow ride back over the cattle grids."
      }
    ],
    backstory: "Noor Daryan can tell which kiln fired a plate by the pitch it makes against a thumbnail. In 2034 the lab started paying a mileage bonus to anyone willing to fetch the pieces after a live fire trial. Noor took the money to keep a little pottery studio open on Sundays. They ride the long way home on the trike, standing up over the rough stretches to listen for the first rattle of loose china.\n\nTwo different disks came back in the same envelope after yesterday's trial of a new shoulder plate. The range sweeper saw a silver pickup leave with a tray of fragments. She'll point it out at the scrap exchange if Noor gets there before the noon crushers start. The lab wants every piece back intact. Noor wants a second opinion from the potters who'll be wearing the first batch."
  },
  {
    key: "c-rookie-etta-kwan",
    name: "Etta Kwan",
    handle: "Clapper",
    role: "Buoy Inspector and Harbor Pilot",
    tier: "rookie",
    ruleset: "classic-2014",
    primarySkill: "boatPilot",
    driving: -1,
    gunnery: -1,
    mechanic: -1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-rookie-etta-kwan.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 2, funds: 1280, prestige: 1, months: 0,
      skillPoints: [{ key: "boatPilot", points: 5 }],
      skills: [{ key: "boatPilot", level: 0 }, { key: "cyclist", level: 0 }, { key: "swimming", level: 0 }],
      log: [
        { month: 1, note: "Turned in the bench keys after twenty-eight years in the bell shop." },
        { month: 4, note: "Passed the launch trial. Bought the whole night watch breakfast, including the examiner." },
        { month: 6, note: "Changed the clapper on Red Six. Heard the old double knock again from across the channel." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "lifeJacket" }, { preset: "radio" }, { preset: "miniTools" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-teal", role: "driver", nickname: "Earwig", condition: "Salt-streaked",
        notes: "Wear the life jacket before leaving the dock on either craft. Etta takes the Sounding Teal right up to each buoy and shuts down to hear the swing of the bell."
      },
      {
        vehicleKey: "cv-plover", role: "driver", nickname: "Potluck", condition: "Deck resealed",
        notes: "The harbor office lends out the Sounding Plover for service calls. Each watch leaves a hot meal in the office galley."
      }
    ],
    backstory: "At fifty-six Etta Kwan is the oldest rookie on the launch roster. For years she repaired every bell that came ashore at Gannet Harbor without once going past the breakwater. Then the port put the bench shop up for sale and offered to train the staff for sea duty. On her first day afloat in January 2034 she laughed so hard at the roll of the deck that the pilot made her sit down. She still laughs when she's scared.\n\nFog has swallowed the grain pier. Two bells are answering to Red Six, one out by the shoal where a salvage tug is waiting with its lights off. A loaded barge will be in earshot in ten minutes. Etta can slip out alone on the Teal to silence the decoy or take the Plover and a crew to guide the barge in. The tug skipper is her son-in-law."
  },
  {
    key: "c-rookie-basil-nwosu",
    name: "Basil Nwosu",
    handle: "Heel",
    role: "Bakery Route Driver",
    tier: "rookie",
    ruleset: "classic-2014",
    primarySkill: "trucker",
    driving: 0,
    gunnery: -1,
    mechanic: -1,
    portrait: "systems/ballistic-asphalt/assets/samples/classic/drivers/c-rookie-basil-nwosu.jpg",
    health: { value: 3, max: 3 },
    onFoot: true,
    bodyArmorType: "standard",
    bodyArmor: { value: 3, max: 3 },
    campaign: {
      general: 1, funds: 865, prestige: 1, months: 0,
      skillPoints: [{ key: "trucker", points: 3 }],
      skills: [{ key: "trucker", level: 0 }, { key: "fastTalk", level: 0 }],
      log: [
        { month: 1, note: "Sold the last of the rye from the Proof in a downpour. Booked a standing order at the ferry canteen." },
        { month: 2, note: "Qualified on the Breadline. Had to get out twice to check the mirrors at the flour dock." },
        { month: 4, note: "Ran the ridge road in the Crumb before sunrise. The new toll crew takes bread at yesterday's prices." }
      ]
    },
    personalGear: [
      { preset: "bodyArmor" }, { preset: "portableExtinguisher" }, { preset: "radio" }, { preset: "nightGoggles" }
    ],
    carInventory: [
      {
        vehicleKey: "cv-breadline", role: "driver", nickname: "Upper Crust", condition: "Dock-scarred",
        notes: "The bakery trusts Basil with the Rill Breadline on wholesale runs. He keeps a flour sack over the seat until his apron comes off."
      },
      {
        vehicleKey: "cv-proof", role: "driver", nickname: "Small Change", condition: "Market-ready",
        notes: "On wet market days Basil sells through the side door of the Rill Proof under a striped canvas awning."
      },
      {
        vehicleKey: "cv-crumb", role: "driver", nickname: "Test Batch", condition: "Mud-spattered",
        notes: "Basil scouts the ridge in the Rill Crumb. A loop of cord in the glove box measures the width of a truck."
      }
    ],
    backstory: "Basil Nwosu always saves the heel of a loaf for the driver. When his sister bought a second oven in 2034 and put him on deliveries, the first thing he did was cut himself a thicker slice. He misses shaping dough at the bench. He likes knowing who eats it. On the early run he can usually talk a gate crew into lifting the bar before the first shift changes over. Backing the truck out of a bad bargain still takes him a while.\n\nThis morning a landslide cut the ferry road. The canteen has paid for four hundred rolls and the boat leaves at seven. The ridge crew wants half the load for passage. Basil knows a footbridge down by the spillway where the market van can meet a line of porters. He needs people willing to carry hot trays across, or someone who can make the toll crew a better offer."
  }
];
