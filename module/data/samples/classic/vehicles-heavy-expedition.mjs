// SPDX-License-Identifier: GPL-3.0-only
export const EXPEDITION = [
  {
    key: "cv-spine", name: "Ledger Spine", family: "tractor", division: "div100",
    role: "expedition convoy", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-spine.jpg",
    roleSummary: "A solo sleeper tractor with long-range radar and a forward searchlight to lead the survey train or haul the drill.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "tractorSleeperLongnose", chassis: "heavy", suspension: "heavy", plant: "truckSuper",
      tire: "solid", armorType: "fireproof", wheels: 10, sleeperAreas: 1
    },
    armor: { front: 65, rear: 25, left: 45, right: 45, top: 20, underbody: 30 },
    items: [
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "longRadar" },
      { preset: "longRangeRadio" },
      { preset: "navigationUnit" },
      { preset: "mapCard" },
      { preset: "portableShopCase" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "Which bridges would you take twice?",
      tagline: "Take the Gazetteer out to find water. Go back with the Index to drill.",
      modelYear: "Series I",
      brochureCopy: "A map card will tell you where the bridge ought to be. At Red Pan the drivers keep a shorter list in pencil inside the cab door. Those are the crossings they'll trust with the drill. Swing the searchlight down the planks and give the last car a call before you start across.\n\nThe Spine pulls either Ledger flatbed, one at a time. We left the shooting to your escort and put the money into long-range radar and a Super truck plant. When the test crew asks for one more night, there's a bunk behind the wheel and a shop case for the morning rounds.",
      highlights: [
        "80,000 lb combined rating and 13,880 lb tractor weight with one driver",
        "Ten solid tires, 230 points of fireproof armor and an improved fire extinguisher",
        "Armored front searchlight, long-range radar, long-distance radio and navigation computer with one map card",
        "One sleeper area and a portable shop case leave two spaces and 970 lb to the chassis limit"
      ]
    }
  },
  {
    key: "cv-index", name: "Ledger Index", family: "flatbed", division: "div40",
    role: "drilling rig", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-index.jpg",
    roleSummary: "A single-deck drilling rig carrier with wheel ramps, an emergency plate and a quick-release kingpin for changing loads at the yard.",
    crew: 0, gunners: 0, passengers: 0,
    design: {
      body: "semiFlatbed", chassis: "standard", suspension: "heavy", tire: "solid", armorType: "fireproof",
      wheels: 8, kingpin: "quickRelease", trailerFrontWheels: 0, wheelRamps: true, emergencyPlate: true
    },
    armor: { underbody: 75, underbodyBack: 85 },
    items: [],
    marketing: {
      headline: "Walk the last bend before breakfast",
      tagline: "Leave a little room for the tail of the drill.",
      modelYear: "Series II",
      brochureCopy: "The quarry road looks plenty wide through the windshield. Walk it with a length of cord and you'll see where the back wheels have to go. The Index gives you forty feet of open deck to lay the mast down low and chain the drill where a driver in the chase car can watch it.\n\nWe fitted wheel ramps for the pump cart and tucked an emergency plate underneath. That plate takes two spaces. You get the other 48 for your own rig. Bring a Spine to the scales and you can put 59,040 lb of freight on the empty Index before you reach the plant rating.",
      highlights: [
        "7,080 lb empty with eight solid tires on two rear axles",
        "Fireproof underbody armor with 75 points forward and 85 aft",
        "Quick-release kingpin, emergency plate and wheel ramps",
        "Unarmed 40-foot semitrailer with 48 free spaces. Drilling equipment sold separately."
      ]
    }
  },
  {
    key: "cv-atlas", name: "Ledger Gazetteer", family: "flatbed", division: "div30",
    role: "survey equipment", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-atlas.jpg",
    roleSummary: "A dual-level survey flatbed that keeps long tripod bundles above the padded cases, with both decks open to the crew.",
    crew: 0, gunners: 0, passengers: 0,
    design: {
      body: "semiDualFlatbed", chassis: "standard", suspension: "heavy", tire: "solid", armorType: "fireproof",
      wheels: 8, kingpin: "quickRelease", trailerFrontWheels: 0
    },
    armor: { underbody: 30, underbodyBack: 35, top: 25, topBack: 30 },
    items: [],
    marketing: {
      headline: "The case you want is always on the bottom",
      tagline: "Reach it from the side.",
      modelYear: "Series III",
      brochureCopy: "At two in the morning a warm line shows up under the schoolyard. By the time a sleepy crew can untie a stack of tripods and dig out the right case, the ground is cold again. Pack the Gazetteer with the long gear upstairs and every latch on the lower deck facing out.\n\nCheck the bubbles at the corners, slip a shim under the survey table and you're ready for the next reading. You have 50 spaces on the lower deck and 20 on the upper deck. Once you've picked the well site, the Spine can leave the Gazetteer on its legs and go fetch the drill.",
      highlights: [
        "40-foot dual-level semitrailer with a quick-release kingpin and eight solid rear tires",
        "55 points of fireproof armor on the upper deck and 65 underneath",
        "6,360 lb empty, leaving 59,760 lb of payload with the standard Ledger Spine",
        "Two open decks without gun boxes. Survey gear and cases sold separately."
      ]
    }
  }
];
