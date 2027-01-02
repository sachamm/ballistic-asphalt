// SPDX-License-Identifier: GPL-3.0-only
export const FIELD = [
  {
    key: "cv-mantle", name: "Arclight Mantle", family: "camper", division: "div25",
    role: "mobile workshop", manufacturer: "arclight", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-mantle.jpg",
    roleSummary: "A two-person pit shop with four portable tool cases, a galley and a standard hitch for a small parts trailer.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "camper", chassis: "heavy", suspension: "heavy", plant: "car4",
      tire: "solid", armorType: "plastic", wheels: 4, hitch: "standard"
    },
    armor: { front: 26, rear: 26, left: 21, right: 21, top: 10, underbody: 10 },
    items: [
      { preset: "portableShopCase", location: "cargo" },
      { preset: "portableShopCase", location: "cargo" },
      { preset: "portableShopCase", location: "cargo" },
      { preset: "portableShopCase", location: "cargo" },
      { preset: "galley" },
      { preset: "improvedExtinguisher" },
      { preset: "longRangeRadio" },
      { preset: "smoke", mount: "rear" },
      { preset: "activeSuspension" }
    ],
    marketing: {
      headline: "First in line gets the good light",
      tagline: "Hang your shingle on the camper door.",
      modelYear: "Series I",
      brochureCopy: "Pull into the paddock on Friday and leave the broad side of the Mantle facing the pits. The door takes grease pencil beautifully. By the time you get the fourth case out, you may have enough work on the books to cover both entry fees.\n\nCarry the whole shop to the car that threw a belt on the warm-up lap. Your partner can stay in the camper, take calls on the long-distance radio and put the kettle on. The galley even has a sink for the one job nobody ever volunteers for at the track.",
      highlights: [
        "Four separate 2-DP cases make up the portable shop",
        "Two cargo spaces and 709 lb free with a passenger aboard and no trailer attached",
        "Active suspension, solid tires and a standard hitch. Tow up to 1,359 lb before adding onboard cargo.",
        "Improved fire extinguisher and a ten-shot rear smokescreen"
      ]
    }
  },
  {
    key: "cv-scree", name: "Talus Scree", family: "camper", division: "div60",
    role: "field command", manufacturer: "talus", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-scree.jpg",
    roleSummary: "An armored command camper for a driver, gunner and dispatcher, with long-range radar and a roof laser to cover the rally point.",
    crew: 1, gunners: 1, passengers: 1,
    design: {
      body: "camper", chassis: "extraHeavy", suspension: "heavy", plant: "car5",
      tire: "solid", armorType: "plastic", wheels: 4
    },
    armor: { front: 32, rear: 27, left: 26, right: 26, top: 19, underbody: 14 },
    items: [
      { preset: "longRangeRadio" },
      { preset: "longRadar" },
      { preset: "navigationUnit" },
      { preset: "mapCard" },
      { preset: "turret2", mount: "turret" },
      { preset: "laser", mount: "turret" },
      { preset: "improvedExtinguisher" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "chaff", mount: "rear" },
      { preset: "activeSuspension" }
    ],
    marketing: {
      headline: "Which truck is still on the hill?",
      tagline: "Give every call sign a place at the table.",
      modelYear: "Mark I",
      brochureCopy: "One magnet per truck. Slide each one across the map table as its driver checks in. When the last engine falls quiet, a single magnet on the wrong side of the pass tells the dispatcher exactly whom to call.\n\nPark the Scree where the long-range radar has a view down the grade. The dispatcher plots check-ins at the map table as they come over the long-distance radio. The gunner covers the road with the roof laser. If the column has to move again, the map folds away with the last known positions still pinned.",
      highlights: [
        "Long-range radar, navigation computer and map card",
        "Two-space turret with a 3d6 laser and a separate gunner position in the cabin",
        "The driver gets the targeting bonus. Between encounters, reassign the computer to the gunner for turret duty. The ten-shot chaff dispenser gets no bonus.",
        "Six cargo spaces and 589 lb available with all three people aboard"
      ]
    }
  },
  {
    key: "cv-burr", name: "Canopy Burr", family: "pickup", division: "div15",
    role: "ground support", manufacturer: "canopy", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-burr.jpg",
    roleSummary: "A forest survey pickup with off-road suspension, a front brushcutter and a searchlight for checking clearings before the aircraft arrives.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "pickup", chassis: "heavy", suspension: "offroad", plant: "car4",
      tire: "resistant", offroad: true, armorType: "plastic", wheels: 4
    },
    armor: { front: 21, rear: 17, left: 16, right: 16, top: 10, underbody: 16 },
    items: [
      { preset: "brushcutter", mount: "front" },
      { preset: "searchlight" },
      { preset: "longRangeRadio" },
      { preset: "navigationUnit" },
      { preset: "mapCard" },
      { preset: "extinguisher" },
      { preset: "smoke", mount: "rear" }
    ],
    marketing: {
      headline: "It looked flat from the air",
      tagline: "Walk the clearing before you call the pilot.",
      modelYear: "Mark I",
      brochureCopy: "An old logging deck makes a fine landing site until the first thaw lifts a row of stumps through the gravel. Take the Burr up the fire road with a survey partner and a bed full of stakes. The brushcutter gets first crack at the alder growing down the middle.\n\nAt the last switchback, swing the searchlight low across the clearing. Even a short stump throws a long shadow. Leave the pickup at the tree line, walk the site and call the result in on the long-distance radio.",
      highlights: [
        "Off-road suspension and four puncture-resistant off-road tires",
        "Front brushcutter and 16 points of underbody armor",
        "Searchlight, navigation computer, map card and rear smoke dispenser",
        "Ten cargo spaces and 2,079 lb available with a survey partner aboard"
      ]
    }
  },
  {
    key: "cv-cleat", name: "Sounding Cleat", family: "pickup", division: "div20",
    role: "slipway recovery", manufacturer: "sounding", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-cleat.jpg",
    roleSummary: "A harbor recovery pickup with an armored searchlight, heavy quick-release hitch and stowed tow bar for the slipway crew.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "pickup", chassis: "heavy", suspension: "heavy", plant: "car5",
      tire: "solid", armorType: "plastic", wheels: 4,
      hitch: "heavy", hitchRelease: "quickRelease", hitchArmor: 6
    },
    armor: { front: 26, rear: 23, left: 21, right: 21, top: 11, underbody: 14 },
    items: [
      { preset: "towBar", location: "cargo" },
      { preset: "armoredSearchlight" },
      { preset: "longRangeRadio" },
      { preset: "improvedExtinguisher" },
      { preset: "vehicleCamera" },
      { preset: "heavyBrakes" }
    ],
    marketing: {
      headline: "The tide has the next booking",
      tagline: "Keep the lower ramp open.",
      modelYear: "Mark I",
      brochureCopy: "A dead launch trailer can put an entire rescue crew in a queue. Bring the Cleat down from the pier with a spotter aboard. The armored searchlight picks out the drawbar in the spray, and the heavy hitch has a quick release for the next changeover.\n\nA tow bar rides in the bed with room left for wet lines and a diver's kit. Keep your own tools dry behind the seat. Inside the tailgate there's a clean strip of paint for marking how far the winter tides came up.",
      highlights: [
        "Heavy hitch with six points of armor and a quick release. Tow up to 3,645 lb before adding onboard cargo.",
        "Solid tires, heavy-duty brakes and an improved fire extinguisher",
        "Armored searchlight, vehicle camera and long-distance radio",
        "Nine cargo spaces and 1,795 lb free with a passenger and tow bar aboard, before towing"
      ]
    }
  },
  {
    key: "cv-gorge", name: "Talus Gorge", family: "pickup", division: "div40",
    role: "military escort", manufacturer: "talus", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-gorge.jpg",
    roleSummary: "A two-crew escort pickup with a turreted pulse laser and radar for scouting tanker turnouts along exposed mountain roads.",
    crew: 1, gunners: 1, passengers: 0,
    design: {
      body: "pickup", chassis: "heavy", suspension: "heavy", plant: "car5",
      platinumCatalysts: true, tire: "solid", armorType: "plastic", wheels: 4
    },
    armor: { front: 39, rear: 28, left: 28, right: 28, top: 12, underbody: 17 },
    items: [
      { preset: "turret2", mount: "turret" },
      { preset: "pulseMediumLaser", mount: "turret" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "longRangeRadio" },
      { preset: "navigationUnit" },
      { preset: "mapCard" },
      { preset: "smoke", mount: "rear" },
      { preset: "activeSuspension" },
      { preset: "radar" }
    ],
    marketing: {
      headline: "Measure the bend in tankers",
      tagline: "Go ahead for the driver behind you.",
      modelYear: "Mark II",
      brochureCopy: "Every pass has a turnout that looks generous through the windshield of a pickup. Mark the width of the biggest rig in the column on your mirror in red tape. Then take the Gorge ahead of the tankers and see how much shoulder the spring runoff left you.\n\nA gunner can keep the pulse laser trained back along the road while the driver noses into a turnout. Call the all-clear over the radio or send the column to the next wide spot. All eleven bed spaces are free for cones, lamps and folding barricades.",
      highlights: [
        "Turreted medium pulse laser and a ten-shot rear smokescreen",
        "Radar, navigation computer, map card and long-distance radio",
        "39 points of front armor. Switch the targeting computer from driver to gunner between encounters. Rear smoke gets no bonus.",
        "Active suspension and 1,053 lb of payload with both crew aboard"
      ]
    }
  }
];
