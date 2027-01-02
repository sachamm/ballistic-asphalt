// SPDX-License-Identifier: GPL-3.0-only
export const PWC = [
  {
    key: "cv-teal", name: "Sounding Teal", family: "pwc", division: "div10",
    role: "buoy inspection", manufacturer: "sounding", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-teal.jpg",
    roleSummary: "A light inspection craft with a camera at each end so the bell shop can see both sides of a buoy on one pass.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "watercraftLight", plant: "gas10", engineMods: ["blueprinting"], armorType: "fireproof", wheels: 0
    },
    armor: { front: 2, rear: 1, underbody: 2 },
    items: [
      { preset: "fuelTank", tank: "reinforced", gallons: 1 },
      { preset: "vehicleCamera", mount: "front" },
      { preset: "vehicleCamera", mount: "rear" },
      { preset: "longRangeRadio" },
      { preset: "navigationUnit" },
      { preset: "mapCard" }
    ],
    marketing: {
      headline: "Red Six rings twice",
      tagline: "Give the bell shop a look at the far hinge.",
      modelYear: "Mark II",
      brochureCopy: "From the grain pier every bell in Gannet Harbor looks about the size of a shirt button. From the bow of a Teal you can count the threads on a hinge bolt. Ease past the buoy and ask the stern camera for the other end of that bolt. The shop can see the missing nut before you finish the call.\n\nFor the last test, cut the engine. Let the wake of the grain barge roll under the bell and listen for that second knock.",
      highlights: [
        "Two cameras, one facing forward and one aft, with a long-distance radio for live pictures",
        "Hand-balanced 10 cu in gas engine driving a stern waterjet",
        "333 lb with one rider and a full one-gallon reinforced tank",
        "Five points of fireproof armor, navigation computer and map card"
      ]
    }
  },
  {
    key: "cv-awl", name: "Sounding Awl", family: "pwc", division: "div15",
    role: "surf rescue", manufacturer: "sounding", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-awl.jpg",
    roleSummary: "A yellow electric rescue craft for one rider to find a swimmer and guide the pickup crew through the surf.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "watercraftHeavy", plant: "boatMini", armorType: "plastic", wheels: 0
    },
    armor: { front: 10, rear: 6, underbody: 12 },
    items: [
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "vehicleCamera", mount: "front" },
      { preset: "longRangeRadio" },
      { preset: "radar" },
      { preset: "irSight" }
    ],
    marketing: {
      headline: "Which side of the pier?",
      tagline: "Tell the launch to look for yellow.",
      modelYear: "Mark III",
      brochureCopy: "The last tram has stalled and somebody on the beach has heard a whistle out beyond the pilings. The launch is still waiting for a crane to clear the ramp. Take the Awl straight off the sand.\n\nUse infrared to pick your way out in the dark. Once you spot the swimmer, put the beam on the nearest piling and send a picture back to the launch. Stay alongside while the crew comes in. There's one saddle on the Awl, and the swimmer gets a ride home in the launch.",
      highlights: [
        "Mini electric boat plant with 200 power units and a built-in stern jet",
        "Forward camera, long-distance radio and a five-point armored searchlight",
        "Three-mile radar for vessel traffic and an infrared sight for night work",
        "Twelve points of underbody armor and 82 lb to spare with the rider aboard"
      ]
    }
  },
  {
    key: "cv-skeg", name: "Sounding Skeg", family: "pwc", division: "div20",
    role: "slalom racing", manufacturer: "sounding", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-skeg.jpg",
    roleSummary: "A single-rider slalom racer with automatic hydrofoils and cameras fore and aft for close calls at the gates.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "watercraftHeavy", plant: "gas150", engineMods: ["blueprinting", "headers", "supercharger"],
      hydrofoils: true, armorType: "fireproof", wheels: 0
    },
    armor: { front: 3, rear: 2, underbody: 4 },
    items: [
      { preset: "fuelTank", tank: "baffled", gallons: 3 },
      { preset: "vehicleCamera", mount: "front" },
      { preset: "vehicleCamera", mount: "rear" },
      { preset: "longRangeRadio" }
    ],
    marketing: {
      headline: "The bow cleared it",
      tagline: "Now show the judges the stern.",
      modelYear: "Mark I",
      brochureCopy: "Half the deckhands at the Far Sisters swear you brushed the last red buoy. The other half had a turbine leg in the way. Give the judges a live view off the tail of the Skeg and let them see daylight between the buoy and the hull.\n\nAt 35 mph the foils lift you clear of the chop. Hold that lift through the gates for the extra point of handling. Then bring her in, top up the three-gallon tank and hand the bars to the loudest man on the dock.",
      highlights: [
        "Hand-balanced, supercharged 150 cu in gas engine with tuned exhaust and a stern waterjet",
        "Heavy frame with a baffled fuel tank and nine points of fireproof armor",
        "142.5 mph top speed and handling class 3 on the foils, up from 122.5 mph and class 2 on the hull",
        "Two race cameras and a long-distance radio for the judges' boat"
      ]
    }
  }
];
