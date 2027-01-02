// SPDX-License-Identifier: GPL-3.0-only
export const AIR = [
  {
    key: "cv-samara", name: "Canopy Samara", family: "helicopter", division: "div60",
    role: "forest survey", manufacturer: "canopy", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-samara.jpg",
    roleSummary: "A forest survey helicopter with a ten-cube camera, a seat for a lookout and a rescue winch on the right.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "heliSmall", chassis: "standard", plant: "heliSmall", armorType: "fireproof", wheels: 0
    },
    armor: { front: 24, rear: 20, left: 24, right: 24, top: 12, underbody: 36 },
    items: [
      { preset: "largeVehicleCamera" },
      { preset: "longRangeRadio" },
      { preset: "radar" },
      { preset: "cargoDoorRight" },
      { preset: "winch", mount: "right" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "The tower stayed put",
      tagline: "Look where the pines went.",
      modelYear: "Mark II",
      brochureCopy: "Fly the ridge when the shadow of the lookout tower just touches the fire road. Lay this spring's pictures beside last year's and line up the tower roofs. See that stand of white pines a little closer to the tracks? Time to call the switchyard.\n\nThe Samara carries a ten-cube camera for the long survey and a long-distance radio for the short conversation that follows. Leave the passenger seat open on the way up and you can bring the lookout down with you. His kit can come up on the winch.",
      highlights: [
        "One pilot, one passenger and three open interior spaces",
        "1,675 lb of spare lift with both seats filled",
        "Ten-cube vehicle camera, radar and long-distance radio",
        "Right-side cargo door and rescue winch, improved extinguisher and 140 points of fireproof armor"
      ]
    }
  },
  {
    key: "cv-crown", name: "Canopy Crown", family: "helicopter", division: "div80",
    role: "medevac", manufacturer: "canopy", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-crown.jpg",
    roleSummary: "An unarmed rooftop ambulance with three cabin seats behind the pilot, a right-side cargo door and an armored nose searchlight.",
    crew: 1, gunners: 0, passengers: 3,
    design: {
      body: "heliStandard", chassis: "standard", plant: "heliStandard", armorType: "fireproof", wheels: 0
    },
    armor: { front: 26, rear: 22, left: 24, right: 24, top: 12, underbody: 42 },
    items: [
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "longRangeRadio" },
      { preset: "radar" },
      // Compendium p. 91 includes one side door on the standard airframe.
      { preset: "cargoDoorRight", system: { cost: 0, weight: 0 } },
      { preset: "improvedExtinguisher" },
      { preset: "armoredSmallCooler" }
    ],
    marketing: {
      headline: "Save a seat for the hand she holds",
      tagline: "All three ride up the hill together.",
      modelYear: "Mark III",
      brochureCopy: "The lift doors open on the cinema roof. Out comes a little girl with her arm in a sling, a medic carrying his bag and a father halfway through a story. The Crown has a seat for each of them. Dad can finish the story on the way to the hospital.\n\nPut the right-hand door toward the lift and the whole party has a short walk across the roof. On a wet night the pilot can call the Larch crew below for a check on the lamps and pick out the edge of the roof with the armored searchlight.",
      highlights: [
        "Three passenger seats leave three cargo spaces free",
        "Armored front searchlight, radar and long-distance radio",
        "Right-side cargo door and a small armored refrigerator for supplies",
        "150 points of fireproof armor and an improved extinguisher"
      ]
    }
  },
  {
    key: "cv-snag", name: "Canopy Snag", family: "helicopter", division: "unlimited",
    role: "heavy interdiction", manufacturer: "canopy", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-snag.jpg",
    roleSummary: "A two-crew military helicopter for heavy interdiction, with an autocannon under the cabin and armor on both four-bladed rotors.",
    crew: 1, gunners: 1, passengers: 0,
    design: {
      body: "heliStandard", chassis: "standard", plant: "heliStandard", armorType: "fireproof", wheels: 0,
      extraMainBlades: 2, extraTailBlades: 2, mainRotorArmor: 8, tailRotorArmor: 6
    },
    armor: { front: 66, rear: 42, left: 54, right: 54, top: 22, underbody: 82 },
    items: [
      { preset: "universalTurret3", mount: "turret" },
      { preset: "cannon", mount: "turret" },
      { preset: "longRadar" },
      { preset: "longRangeRadio" },
      { preset: "irSight" },
      { preset: "improvedExtinguisher" },
      { preset: "radarJammer" }
    ],
    marketing: {
      headline: "Leave the weighbridge road open",
      tagline: "Put the Snag over the other fork.",
      modelYear: "Mark I",
      brochureCopy: "The orchard patrol can spare one aircraft and the grade has two ways down. Send the ground crew to the scales. From the packing sheds the Snag climbs out over the fork, where a pilot can watch the road to market while a gunner follows the bend below.\n\nWe put one autocannon in a universal turret between the skids. The pilot can hold a steady course while the gunner turns with the truck. Ten rounds ride in the magazine. On a good morning the scale crew gets a signature and you bring all ten home.",
      highlights: [
        "One pilot and one gunner with a three-space universal belly turret",
        "Ten autocannon rounds and an infrared sight. Switch off the jammer to use long-range radar.",
        "Four blades on each rotor for handling class 3, with 8 armor points on the main rotor and 6 on the tail",
        "320 points of fireproof hull armor including 82 underneath"
      ]
    }
  },
  {
    key: "cv-ash", name: "Canopy Ash", family: "helicopter", division: "div80",
    role: "reconnaissance", manufacturer: "canopy", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-ash.jpg",
    roleSummary: "An unarmed reconnaissance helicopter for a pilot and observer, with coaxial rotors, a camera and long-range radar for dawn patrol.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "heliSmall", chassis: "standard", plant: "heliSmall", armorType: "fireproof", wheels: 0,
      cacr: true, mainRotorArmor: 4
    },
    armor: { front: 32, rear: 30, left: 30, right: 30, top: 18, underbody: 50 },
    items: [
      { preset: "longRadar" },
      { preset: "radarDetector" },
      { preset: "radarJammer" },
      { preset: "vehicleCamera" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "Count the trucks before the shadows shrink",
      tagline: "Two pairs of eyes over the orchard.",
      modelYear: "Mark II",
      brochureCopy: "A white tanker slips under the trees. Its shadow keeps going across the pale dirt between the rows. From the back seat of the Ash your observer can follow that shadow to the next gap and catch the truck on camera as it comes out.\n\nTake a grease pencil along. A circle on the side glass for each pump house gives the observer a place to look for a signal cloth on the return pass. The pilot has long-range radar and a radio to pass the count to the crew at the scales.",
      highlights: [
        "Two counter-rotating main rotors with 4 armor points apiece and no tail rotor",
        "Handling class 3 with a pilot and one passenger",
        "Radar detector, camera and long-distance radio. Switch off the jammer before scanning with long-range radar.",
        "190 points of fireproof hull armor and 1,235 lb of spare lift with both seats filled"
      ]
    }
  }
];
