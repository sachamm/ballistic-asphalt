// SPDX-License-Identifier: GPL-3.0-only
export const ROAD = [
  {
    key: "cv-breadline", name: "Rill Breadline", family: "truck", division: "div30",
    role: "bakery distribution", manufacturer: "rill", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-breadline.jpg",
    roleSummary: "A one-driver wholesale truck with a passage into the bread box, a long-distance radio and a rear smokescreen.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "cabOverEngine", bed: "box", cabDoors: true, chassis: "standard", suspension: "heavy",
      plant: "truckSmall", tire: "reinforced", armorType: "plastic", wheels: 10
    },
    armor: {
      front: 24, left: 16, right: 16, top: 8, underbody: 10, cabBack: 6,
      bedFront: 6, leftBack: 16, rightBack: 16, topBack: 8, underbodyBack: 8, rear: 20
    },
    items: [
      { preset: "smoke", mount: "rear" },
      { preset: "longRangeRadio" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "The first tray off goes in last",
      tagline: "Unless the ferry calls early.",
      modelYear: "Series I",
      brochureCopy: "Four hundred rolls for the canteen went in at the flour dock. Now the ferry wants them before the mill takes its breakfast order, and every tray you need is up against the cab.\n\nPark the Breadline, slip through the doors behind your seat and count out the order from the front of the box. The rest can stay stacked. Call the boat on the long-distance radio as soon as you know which landing you can reach. If trouble follows you down to the river, the smoke dispenser covers the road behind.",
      highlights: [
        "29 cargo spaces free in the enclosed 15-foot box",
        "5,019 lb of payload with the driver aboard and all 10 smoke charges loaded",
        "Flat-front cab with internal doors and 24 points of frontal armor",
        "Ten reinforced tires, a long-distance radio and a fire extinguisher"
      ]
    }
  },
  {
    key: "cv-stave", name: "Orchard Stave", family: "bus", division: "div60",
    role: "harvest shuttle", manufacturer: "orchard", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-stave.jpg",
    roleSummary: "A forty-foot harvest shuttle with twenty passenger places, an armored searchlight for early stops and a gunner in charge of the forward roof turret.",
    crew: 1, gunners: 1, passengers: 20,
    design: {
      body: "bus40", chassis: "standard", suspension: "heavy", plant: "truckRegular",
      tire: "resistant", armorType: "fireproof", wheels: 10
    },
    armor: {
      front: 40, left: 30, right: 30, top: 22, underbody: 16,
      leftBack: 30, rightBack: 30, topBack: 16, underbodyBack: 16, rear: 36
    },
    items: [
      { preset: "turret1", mount: "turret" },
      { preset: "gun", mount: "turret" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "radar" },
      { preset: "improvedExtinguisher" },
      { preset: "longRangeRadio" }
    ],
    marketing: {
      headline: "Twenty lunches on the front bench",
      tagline: "Save a seat for the last stop.",
      modelYear: "Series I",
      brochureCopy: "At the first gate on Lark Ridge the pickers hand up their lunch tins and climb aboard. By the last gate there ought to be twenty tins. If the count comes up short, put the searchlight on the path between the trees. Somebody may still be running.\n\nOn the way down, the driver keeps an eye on the white line as the back wheels come around each switchback. A second crew member takes the roof gun. We carry the same thirty points of fireproof armor down both sides, right past the last row of seats.",
      highlights: [
        "20 standard passenger places plus a driver and a gunner, with three interior spaces free",
        "266 points of fireproof plastic armor and an improved fire extinguisher",
        "One machine gun with 20 rounds in a forward roof turret",
        "Front armored searchlight, radar and a long-distance radio"
      ]
    }
  },
  {
    key: "cv-cask", name: "Orchard Cask", family: "truck", division: "div40",
    role: "cold chain", manufacturer: "orchard", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-cask.jpg",
    roleSummary: "A long-hood refrigerated truck for the packing house run, with a fixed machine gun up front and paint spray at the rear.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "cabLongHood", bed: "chilled", chassis: "standard", suspension: "heavy",
      plant: "truckMedium", tire: "resistant", armorType: "plastic", wheels: 10
    },
    armor: {
      front: 24, left: 14, right: 14, top: 6, underbody: 10, cabBack: 4,
      bedFront: 8, leftBack: 16, rightBack: 16, topBack: 8, underbodyBack: 8, rear: 20
    },
    items: [
      { preset: "gun", mount: "front" },
      { preset: "paint", mount: "rear" },
      { preset: "longRangeRadio" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "Take one pear up front",
      tagline: "Let it teach you the turns.",
      modelYear: "Series II",
      brochureCopy: "Tie a pear by the stem and hang it where you can see it swing. If it taps the windshield on the first bend, ease up. The buyer at the foot of the grade pays by the crate and takes a little back for every bruise.\n\nThe Cask keeps the fruit chilled all the way down. Call ahead for a clear bay while you still have the ridge in sight. A machine gun looks straight down the hood, and a driver who picks up company on the descent can give the car behind a coat of paint.",
      highlights: [
        "24 of 25 refrigerated spaces available for fruit",
        "5,431 lb of payload with one driver and both weapons loaded",
        "Medium truck plant, ten puncture-resistant tires and a long-distance radio",
        "20 rounds in the front machine gun and 25 shots of rear paint spray"
      ]
    }
  }
];
