// SPDX-License-Identifier: GPL-3.0-only
export const FEN = [
  {
    key: "cv-weir", name: "Fen Weir", family: "amphibian", division: "div40",
    role: "flood evacuation", manufacturer: "fen", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-weir.jpg",
    roleSummary: "A six-wheel rescue van that takes six evacuees from a flooded porch all the way up the ridge to shelter.",
    crew: 1, gunners: 0, passengers: 6,
    design: {
      body: "van", chassis: "extraHeavy", suspension: "offroad", plant: "car5",
      tire: "solid", offroad: true, armorType: "fireproof", wheels: 6
    },
    armor: { front: 26, left: 20, right: 20, rear: 20, top: 10, underbody: 18 },
    items: [
      { preset: "amphibiousConversion" },
      { preset: "activeSuspension" },
      { preset: "improvedExtinguisher" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "radar" },
      { preset: "longRangeRadio" },
      { preset: "navigationUnit" },
      { preset: "mapCard" }
    ],
    marketing: {
      headline: "Six at the red fence",
      tagline: "Tell the shelter to put the kettle on.",
      modelYear: "Spec A",
      brochureCopy: "Somewhere under that brown water is the corner of Poplar and Third. Pick out the red fence with the searchlight. The family on the porch will tell you where the curb used to be.\n\nBring the Weir alongside, count six aboard and chalk the address inside the door. The propeller and rudder fold away in one turn at the ramp. Six solid tires take over for the climb, and everybody keeps the same seat right up to the shelter. Call ahead on the long-distance radio. They like a little warning about the dog.",
      highlights: [
        "One driver, six passengers and 499 lb to spare with every seat filled",
        "Off-road suspension and solid off-road tires, with active suspension for the highway",
        "114 points of fireproof armor, an improved extinguisher and a front armored searchlight",
        "Radar, navigation computer with a local map card and a long-distance radio",
        "With seven aboard, 110 mph on the road at HC 2 and 72.5 mph afloat at HC 1"
      ]
    }
  },
  {
    key: "cv-spill", name: "Fen Spill", family: "boat", division: "div30",
    role: "dam inspection", manufacturer: "fen", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-spill.jpg",
    roleSummary: "A jet inspection launch with a starboard camera for the concrete above the waterline and sonar for the approach below it.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "speedboat", chassis: "standard", plant: "boatLarge", boatTop: "half",
      jetDrive: true, propellers: 0, armorType: "plastic", wheels: 0
    },
    armor: { front: 20, left: 16, right: 16, rear: 14, top: 10, underbody: 26 },
    items: [
      { preset: "sonar" },
      { preset: "bilgePump" },
      { preset: "vehicleCamera", mount: "right" },
      { preset: "longRangeRadio" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "lifeRaft" }
    ],
    marketing: {
      headline: "Keep the dent in the rail",
      tagline: "It puts Pier Nine in the picture.",
      modelYear: "Spec B",
      brochureCopy: "Line up the dent with the bottom rung of the ladder. Now the starboard camera has the same view it had last month. Send the picture up to the gate house. Ask the engineer how much daylight she remembers seeing through that joint.\n\nThe Spill gives her a place beside the pilot if she wants a closer look. Run the wall on your right, watch the sonar for submerged debris and keep the open stern clear for her gear. When the release horn sounds, the jet gives you fifteen miles an hour more speed each turn.",
      highlights: [
        "Large electric boat plant and jet drive, with no exposed propeller",
        "Pilot and one passenger under a half top, with 220 lb of load capacity left",
        "Starboard video camera, long-distance radio and armored bow searchlight",
        "26 points of underbody armor, sonar, a bilge pump and a four-person life raft"
      ]
    }
  },
  {
    key: "cv-ebb", name: "Fen Ebb", family: "amphibian", division: "div60",
    role: "estuary patrol", manufacturer: "fen", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-ebb.jpg",
    roleSummary: "An amphibious patrol car with long-range radar, a roof laser and a passenger place for the bridge keeper.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "luxury", chassis: "extraHeavy", suspension: "heavy", plant: "car5",
      platinumCatalysts: true, superconductors: true,
      tire: "solid", offroad: true, armorType: "fireproof", wheels: 4
    },
    armor: { front: 34, left: 25, right: 25, rear: 26, top: 16, underbody: 24 },
    items: [
      { preset: "amphibiousConversion" },
      { preset: "activeSuspension" },
      { preset: "improvedExtinguisher" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "longRadar" },
      { preset: "longRangeRadio" },
      { preset: "turret2", mount: "turret" },
      { preset: "mediumLaser", mount: "turret" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "vehicleCamera", mount: "front" }
    ],
    marketing: {
      headline: "The keeper lives on the far bank",
      tagline: "Leave the passenger seat free.",
      modelYear: "Spec C",
      brochureCopy: "The swing bridge has been shut since breakfast. Three blips on the long-range radar, right on time for the evening run. Take the Ebb down the old ferry slip and give the propeller and rudder one full turn to swing out. Cross upstream of the chain.\n\nSee that line of waders? That's the edge of the mud. Aim for the gravel beyond it. On shore the four solid off-road tires can take you right to the keeper's gate. If anyone objects to his coming back with you, the driver can turn the roof laser on the trouble and keep the nose pointed home.",
      highlights: [
        "Sport electric plant with platinum catalysts and superconductors for 3,450 power factors",
        "With two aboard, 127.5 mph on the road at HC 4 and 85 mph afloat at HC 1",
        "Turreted medium laser with a high-resolution targeting computer",
        "Front camera and armored searchlight, long-range radar and long-distance radio"
      ]
    }
  },
  {
    key: "cv-neap", name: "Fen Neap", family: "boat", division: "div40",
    role: "customs boarding", manufacturer: "fen", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-neap.jpg",
    roleSummary: "A twin-propeller customs cruiser with an open afterdeck for a boarding party of three and a fireproof safe for the receipts.",
    crew: 1, gunners: 0, passengers: 3,
    design: {
      body: "cruiser", chassis: "standard", plant: "boatSuper", boatTop: "half",
      boatDeck: true, propellers: 2, armorType: "plastic", wheels: 0
    },
    armor: { front: 30, left: 27, right: 27, rear: 22, top: 14, underbody: 24, deck: 16 },
    items: [
      { preset: "bilgePump" },
      { preset: "lifeRaft" },
      { preset: "depthFinder" },
      { preset: "longRangeRadio" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "vehicleCamera", mount: "left" },
      { preset: "improvedExtinguisher" },
      { preset: "smallSafe" }
    ],
    marketing: {
      headline: "Two copies and two witnesses",
      tagline: "Leave the pink one on the houseboat.",
      modelYear: "Spec A",
      brochureCopy: "The clerk goes over first with the book. Send both witnesses after her. From the helm you can turn the port camera toward the handover and send the pictures straight to the customs pontoon. The fresh rope fenders are a courtesy to the man who painted that hull last Sunday.\n\nBring the signed original back across the open afterdeck and lock it in the little safe. The Neap draws more water than a speedboat, so check the depth finder before you follow anybody home through the shallows.",
      highlights: [
        "One pilot and three passengers, with nine cargo spaces and 3,135 lb still available",
        "19 spaces above deck and 18 below, with the super electric plant aft below deck",
        "Twin propellers for HC 2 and a half top over the forward cabin",
        "Port camera, long-distance radio and a 30-DP fireproof safe",
        "Armored bow searchlight, depth finder, bilge pump and life raft for four"
      ]
    }
  }
];
