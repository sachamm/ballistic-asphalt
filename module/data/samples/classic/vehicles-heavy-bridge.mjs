// SPDX-License-Identifier: GPL-3.0-only
export const BRIDGE = [
  {
    key: "cv-quire", name: "Ledger Quire", family: "tractor", division: "div60",
    role: "bridge crew", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-quire.jpg",
    roleSummary: "A longnose tractor with a seat for the spotter, a guarded fifth wheel and a choice of two bridge loads.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "tractorLongnose", chassis: "heavy", suspension: "heavy", plant: "truckLarge",
      tire: "resistant", armorType: "fireproof", wheels: 10, fifthWheelGuard: 10
    },
    armor: { front: 38, rear: 14, left: 25, right: 25, top: 12, underbody: 20 },
    items: [
      { preset: "gun", mount: "front" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "A pie says the corner lands on the cross",
      tagline: "Bring a spotter who likes apple.",
      modelYear: "Series I",
      brochureCopy: "At Pearl Mill the chalk comes out before the keys. Ride down with your spotter, pick a mark together and light it up with the armored searchlight. Once your partner steps out to walk the turn, keep the radio clear for the one word that counts. Stop.\n\nThe Quire takes either a Leaf full of decking or a Binding with a pylon aboard. Haul them one at a time. If the ferry only gives you one pass, put another tractor on the Leaf and keep the Quire for the towpath.",
      highlights: [
        "Large electric truck plant rated for 60,000 lb combined",
        "11,085 lb with driver and passenger aboard, leaving two spaces and 1,015 lb in the cab",
        "Ten puncture-resistant tires and a 10-point fifth wheel guard that caps base maneuver difficulty at D3 while towing",
        "Forward machine gun with 20 rounds, armored front searchlight, long-distance radio and improved fire extinguisher"
      ]
    }
  },
  {
    key: "cv-leaf", name: "Ledger Leaf", family: "flatbed", division: "div25",
    role: "deck sections", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-leaf.jpg",
    roleSummary: "A dual-level flatbed that keeps two stacks of bridge decking separate for the crew at the east abutment.",
    crew: 0, gunners: 0, passengers: 0,
    design: {
      body: "semiDualFlatbed", chassis: "standard", suspension: "heavy",
      tire: "solid", armorType: "fireproof", wheels: 8, kingpin: "quickRelease", trailerFrontWheels: 0
    },
    armor: { underbody: 22, underbodyBack: 28, top: 15, topBack: 15 },
    items: [],
    marketing: {
      headline: "Which panel goes down first?",
      tagline: "Give each crew its own stack.",
      modelYear: "Series II",
      brochureCopy: "The crew at the east abutment wants the short panels first. The gang out on the span wants the long ones before the wind gets up. With a Leaf you can reach either stack from the side and leave the other tied down.\n\nAt Pearl Mill the steel decking weighs 24,000 lb and takes up 40 spaces below and 20 above. That puts a Quire and Leaf at 40,725 lb with both seats occupied. Lower the landing legs beside the abutment and release the kingpin from the cab. Your tractor can go back to work while the crews sort out lunch.",
      highlights: [
        "40-foot dual-level flatbed with 50 spaces below, 20 above and a quick-release kingpin",
        "5,640 lb empty on eight solid rear tires",
        "50 points of fireproof armor underneath and 30 across the upper deck",
        "Unarmed trailer with no crew required. The pictured deck sections are a sample load."
      ]
    }
  },
  {
    key: "cv-binding", name: "Ledger Binding", family: "flatbed", division: "div25",
    role: "pylon transport", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-binding.jpg",
    roleSummary: "An open single-deck flatbed for a replacement bridge pylon, with extra armor under the tail for the old towpath.",
    crew: 0, gunners: 0, passengers: 0,
    design: {
      body: "semiFlatbed", chassis: "standard", suspension: "heavy",
      tire: "solid", armorType: "fireproof", wheels: 8, kingpin: "standard", trailerFrontWheels: 0
    },
    armor: { underbody: 48, underbodyBack: 56 },
    items: [],
    marketing: {
      headline: "Leave the sky clear for the hook",
      tagline: "One long bed for one long lift.",
      modelYear: "Series III",
      brochureCopy: "A crane gets one good place to stand on the Pearl Mill towpath. Back the Binding in until your spotter calls the stop. The operator can drop the slings straight down to the pylon and lift it clear without threading a beam through a rack.\n\nAllow 44 spaces and 36,000 lb for the replacement pylon and its blocking. With a Quire and both seats filled, the outfit weighs 52,157 lb. Send someone back to the coupling when the lift is over. The standard kingpin releases by hand.",
      highlights: [
        "40-foot single-level flatbed with 50 open spaces and a standard kingpin",
        "5,072 lb empty on eight solid rear tires",
        "Fireproof underbody armor with 48 points forward and 56 aft",
        "Unarmed and uncrewed. The pictured pylon is a sample load."
      ]
    }
  }
];
