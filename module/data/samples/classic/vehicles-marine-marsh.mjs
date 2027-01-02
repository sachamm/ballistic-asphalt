// SPDX-License-Identifier: GPL-3.0-only
export const MARSH = [
  {
    key: "cv-skim", name: "Fen Skim", family: "hovercraft", division: "div25",
    role: "marsh taxi", manufacturer: "fen", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-skim.jpg",
    roleSummary: "A two-passenger marsh taxi with twin thrust fans, an armored bow light and a sound system for calling the landings.",
    crew: 1, gunners: 0, passengers: 2,
    design: {
      body: "hoverSmall", chassis: "standard", plant: "boatMedium", armorType: "fireproof", wheels: 0,
      driverSide: "right", thrustFans: 2, turbofans: true, skirtType: "extraHeavy", skirtFireproof: true
    },
    armor: { front: 40, rear: 32, left: 34, right: 34, top: 16, underbody: 24 },
    items: [
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "soundSystem" },
      { preset: "radar" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "Two fares and twenty boats",
      tagline: "Give the last boat a verse of its own.",
      modelYear: "Spec B",
      brochureCopy: "The brides have a song for each turn on the way home. At the willow you play the waltz. At the fork you put the fiddler on again. By the time you reach the landing, half the west bank is singing along.\n\nTake the pair aboard the Skim and lead the procession from the right-hand seat. The sound system carries the tune down the line. Pick out the landing steps with the bow light and ease off early. One pilot keeps a teacup on the dash. If it rattles in the saucer, the ride is free.",
      highlights: [
        "One pilot and two passengers with 135 lb left for baggage",
        "Two thrust fans with the turbofan upgrade and four fireproof skirts rated at 24 DP each",
        "180 points of fireproof armor and an improved extinguisher",
        "Three-mile radar, long-distance radio and an armored front searchlight"
      ]
    }
  },
  {
    key: "cv-shoe", name: "Fen Shoe", family: "hovercraft", division: "div30",
    role: "reed cutter tender", manufacturer: "fen", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-shoe.jpg",
    roleSummary: "A single-pilot supply tender with three thrust fans and seven cargo spaces for the reed crews.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "hoverLarge", chassis: "standard", plant: "boatLarge", armorType: "fireproof", wheels: 0,
      thrustFans: 3, skirtType: "extraHeavy", skirtFireproof: true
    },
    armor: { front: 24, rear: 18, left: 20, right: 20, top: 12, underbody: 16 },
    items: [
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "radar" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "Sharp blades out, dull blades home",
      tagline: "Leave room for lunch.",
      modelYear: "Spec C",
      brochureCopy: "Put the blade cases under the aft hatches and the dinner tins up by the cab. That leaves the middle of the Shoe for the big enamel pots. Down at the cut, the crew can pass the empties back as fast as you hand out the full ones.\n\nOne west bank pilot mended the side skirt with a scrap of yellow roofing. Now the cutters can spot lunch coming through a gap in the reeds. For the run home, radio the tool shop and let them know how many blades need grinding before dawn.",
      highlights: [
        "Seven cargo spaces and 1,985 lb of payload with the pilot aboard",
        "Acceleration of 5 mph per turn through 1,485 lb of freight, then 2.5 mph per turn up to full load",
        "Four extra-heavy fireproof skirts with 36 DP apiece and 110 points of fireproof hull armor",
        "Armored bow searchlight, radar, long-distance radio and improved extinguisher"
      ]
    }
  },
  {
    key: "cv-surge", name: "Fen Surge", family: "hovercraft", division: "div80",
    role: "tidal pursuit", manufacturer: "fen", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-surge.jpg",
    roleSummary: "A four-fan customs interceptor with long-range radar, a vertical stabilizer and a fixed heavy infrared laser.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "hoverLarge", chassis: "standard", plant: "boatSuper", armorType: "fireproof", wheels: 0,
      thrustFans: 4, turbofans: true, verticalStabilizer: true, skirtType: "heavy", skirtFireproof: true
    },
    armor: { front: 24, rear: 14, left: 15, right: 15, top: 10, underbody: 12 },
    items: [
      { preset: "infraredHeavyLaser", mount: "front" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "irSight" },
      { preset: "longRadar" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" }
    ],
    marketing: {
      headline: "First to the far side of the bend",
      tagline: "Take your bearings from the birds.",
      modelYear: "Spec A",
      brochureCopy: "Watch the waders on the East Flats. Wherever they can stand, a loaded launch has to go the long way round. Mark the oyster beds on your chart and take the Surge across the mud. By the time the launch comes through the bridge, you can be waiting on the other side.\n\nAt speed the vertical fin helps you turn the whole craft to aim the heavy laser in the bow. For the midnight watch we fitted a separate infrared sight. Cross the flats in the dark, then switch on the searchlight when you're close enough to read the name on the stern.",
      highlights: [
        "Four thrust fans with the turbofan upgrade and a vertical stabilizer effective from 60 mph",
        "15-mile radar, long-distance radio and an armored front searchlight",
        "Fixed forward infrared heavy laser drawing three power units per shot, with a high-resolution targeting computer for the pilot",
        "Four heavy fireproof skirts with 30 DP each, 90 points of fireproof armor and an improved extinguisher"
      ]
    }
  }
];
