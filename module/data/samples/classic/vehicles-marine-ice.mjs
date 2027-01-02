// SPDX-License-Identifier: GPL-3.0-only
export const ICE = [
  {
    key: "cv-firn", name: "Talus Firn", family: "hovercraft", division: "div60",
    role: "ice patrol", manufacturer: "talus", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-firn.jpg",
    roleSummary: "An ice patrol hovercraft with two passenger seats and a roof laser that can cover the trip back to shore.",
    crew: 1, gunners: 0, passengers: 2,
    design: {
      body: "hoverLarge", chassis: "standard", plant: "boatSuper", armorType: "fireproof", wheels: 0,
      thrustFans: 2, turbofans: true, skirtType: "heavy", skirtFireproof: true
    },
    armor: { front: 30, rear: 26, left: 24, right: 24, top: 14, underbody: 12 },
    items: [
      { preset: "turret2", mount: "turret" },
      { preset: "laser", mount: "turret" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "radar" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "The finish line moved overnight",
      tagline: "Count the flags. Then count the flag crew.",
      modelYear: "Mark III",
      brochureCopy: "Yesterday the last amber flag lined up with the boathouse door. This morning it lines up with the church. Get the starter on the radio and take the Firn out for the two marshals assigned to the finish. Sweep the gap between the floes with the bow light. One of them may be waving from water level.\n\nOnce they're aboard, keep the bow pointed home. We left a gap between the two thrust fans so you can bring the roof laser to bear astern. That layout costs one point of handling class. Allow room to turn at the ramp.",
      highlights: [
        "Two turbofans for thrust, four heavy fireproof skirts and 130 points of fireproof hull armor",
        "835 lb of spare lift and five cargo spaces free with the pilot and both passengers aboard",
        "Two-space laser turret and a high-resolution targeting computer at the pilot's seat",
        "Armored bow searchlight, radar, long-distance radio and improved fire extinguisher"
      ]
    }
  },
  {
    key: "cv-flake", name: "Talus Flake", family: "hovercraft", division: "div40",
    role: "weather station supply", manufacturer: "talus", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-flake.jpg",
    roleSummary: "An unarmed, single-pilot supply hovercraft with fourteen cargo spaces and heavy skirts at both ends for the island run.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "hoverSmallCargo", chassis: "standard", plant: "boatSuper", armorType: "plastic", wheels: 0,
      thrustFans: 3, skirtType: "standard", skirts: { front: "heavy", rear: "heavy" }
    },
    armor: {
      front: 22, rear: 16, left: 14, right: 14, top: 10, underbody: 10,
      leftBack: 12, rightBack: 12, topBack: 10, underbodyBack: 10
    },
    items: [
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "radar" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "The milk goes on last",
      tagline: "It's the first thing the night watch asks for.",
      modelYear: "Mark I",
      brochureCopy: "Twelve cases of batteries go out to the weather station. Twelve cases of spent cells come back. The observer keeps a crate of empties by the steps and a pot of coffee on the stove. Call from the point and both will be waiting.\n\nWe put heavy skirts on the bow and stern of the Flake. You'll appreciate the second one when you back off the island's gravel spit. Check the scale before you leave the mainland. The last 500 pounds of carrying capacity are handy on battery day. Use any of them and you'll need twice as long to reach 40 mph from rest.",
      highlights: [
        "14 dedicated cargo spaces and 5,275 lb of payload with the pilot aboard",
        "5 mph per turn with up to 4,775 lb of freight, then 2.5 mph per turn through full load",
        "Three thrust fans, two heavy end skirts and four standard side skirts",
        "Armored bow searchlight, radar, 25-mile radio and improved fire extinguisher"
      ]
    }
  }
];
