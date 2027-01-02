// SPDX-License-Identifier: GPL-3.0-only
export const RACING = [
  {
    key: "cv-chime", name: "Arclight Chime", family: "racing", division: "div15",
    role: "club sprint", manufacturer: "arclight", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-chime.jpg",
    roleSummary: "A single-seat electric rental for short club heats, with a clear view of the front slicks and 80 points of plastic armor.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "sprint", chassis: "standard", suspension: "heavy", plant: "car3",
      superconductors: true, tire: "resistant", slick: true, armorType: "plastic", wheels: 4
    },
    armor: { front: 24, rear: 16, left: 14, right: 14, top: 6, underbody: 6 },
    items: [
      { preset: "airdam" },
      { preset: "spoiler" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "How much track did you leave on the table?",
      tagline: "Rent the yellow one for another heat.",
      modelYear: "Series I",
      brochureCopy: "See that strip of daylight between your front tire and the curb? You paid for that bit of track, too. The Chime puts both front wheels in plain sight so you can spend the next six laps getting your money's worth.\n\nThere's room on the steering wheel for a strip of tape and three split times. Desmond Pike peels his off when he hands back the keys. The club keeps finding them stuck to the booking sheet beside his name for next Saturday.",
      highlights: [
        "Short-track body with an upright canopy and a single driving position",
        "Electric plant with superconductors and 250 power units on a full charge",
        "Four puncture-resistant racing slicks give the Chime HC 7 on the grid",
        "Front air dam, rear spoiler and a fire extinguisher in unarmed club trim"
      ]
    }
  },
  {
    key: "cv-wick", name: "Arclight Wick", family: "racing", division: "div20",
    role: "gas sprint", manufacturer: "arclight", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-wick.jpg",
    roleSummary: "An open-wheel gasoline sprinter with a 200 cu in turbo engine, a baffled tank and a single seat for the Saturday pairs race.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "formulaOne", chassis: "standard", suspension: "heavy", plant: "gas200",
      engineMods: ["turbo"], tire: "resistant", slick: true, armorType: "plastic", wheels: 4
    },
    armor: { front: 18, rear: 12, left: 10, right: 10, top: 4, underbody: 6 },
    items: [
      { preset: "fuelTank", tank: "baffled", gallons: 5 },
      { preset: "airdam" },
      { preset: "spoiler" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "Let them hear you lift",
      tagline: "Save the long way round for the Wick.",
      modelYear: "Series II",
      brochureCopy: "Nico Aranda knows his Wick by the one cough it gives on a cold morning. By the final heat half the paddock can pick out that exhaust note. Which is useful when you want the driver ahead to hear you back off.\n\nGive them the short line into the bend. Take the copper car out wide and get it pointed down the straight early. The turbo needs a full turn at maximum acceleration to wake up, and you'll want every yard of clear pavement you can get.",
      highlights: [
        "Turbocharged gasoline engine with 15 mph per turn of base acceleration",
        "Five gallons aboard in a full baffled tank at the listed weight",
        "HC 8 on four exposed racing slicks with an air dam and rear spoiler",
        "Unarmed sprint trim with 60 points of plastic armor and a fire extinguisher"
      ]
    }
  },
  {
    key: "cv-arc", name: "Arclight Arc", family: "racing", division: "div40",
    role: "endurance racer", manufacturer: "arclight", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-arc.jpg",
    roleSummary: "An electric sports racer built for overnight driver changes, with extra power cells, solid slicks and a long-distance pit radio.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "canAm", chassis: "standard", suspension: "heavy", plant: "car5",
      platinumCatalysts: true, superconductors: true, extraCells: true,
      tire: "solid", slick: true, armorType: "plastic", wheels: 4
    },
    armor: { front: 24, rear: 22, left: 18, right: 18, top: 6, underbody: 8 },
    items: [
      { preset: "airdam" },
      { preset: "spoiler" },
      { preset: "improvedExtinguisher" },
      { preset: "radar" },
      { preset: "longRangeRadio" }
    ],
    marketing: {
      headline: "Six gold lights in the small hours",
      tagline: "Give the night crew a car they can spot a mile away.",
      modelYear: "Series III",
      brochureCopy: "Stand at the far end of the Lantern Circuit pits after midnight. When those two stacks of gold lamps come off the banking, you've got just enough time to pull the right seat insert off the wall. Alden's out. Kit's in.\n\nWe gave the Arc a second bank of cells for the long stints and a radio that reaches the crew out on the service road. Ask them to watch the left rear on the next pass. There's time to compare temperatures before you call for tires.",
      highlights: [
        "Extra cells take the sport plant from 300 to 450 power units per charge",
        "Four 13-DP solid racing slicks under full fenders",
        "Radar and long-distance radio fitted for the overnight shift",
        "One driver aboard, 108 lb below the chassis limit in endurance trim"
      ]
    }
  },
  {
    key: "cv-flare", name: "Arclight Filament", family: "racing", division: "div80",
    role: "open circuit", manufacturer: "arclight", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-flare.jpg",
    roleSummary: "A single-seat open-wheel racer for armed circuits, carrying a forward pulse infrared laser and fireproof racing slicks.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "formulaOne", chassis: "extraHeavy", suspension: "heavy", plant: "car6",
      platinumCatalysts: true, superconductors: true, tire: "resistant", slick: true,
      tireFireproof: true, armorType: "plastic", wheels: 4
    },
    armor: { front: 20, rear: 16, left: 12, right: 12, top: 5, underbody: 5 },
    items: [
      { preset: "airdam" },
      { preset: "spoiler" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "pulseInfraredLaser", mount: "front" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "Hit the same mark three laps running",
      tagline: "On the fourth, let them have it.",
      modelYear: "Series I",
      brochureCopy: "Inez Baeza put a dab of white paint on the red nose of her Filament. When it touches the edge of the old stone ramp in her sightline, she turns in for Quarry Loop. Anyone watching from the stands can tell you exactly where she'll be on lap four. Almost.\n\nLet the other car take the apex and watch it come across the nose. The pulse infrared laser looks straight down that line. Each shot draws two units from the same electric plant that has to carry you up the quarry grade.",
      highlights: [
        "Top-output electric plant with platinum catalysts and superconductors",
        "Fixed front pulse infrared laser with a high-resolution targeting computer for the driver",
        "HC 8 on four fireproof puncture-resistant slicks",
        "Extra-heavy chassis with 100 lb to spare and two interior spaces free"
      ]
    }
  },
  {
    key: "cv-haze", name: "Arclight Haze", family: "luxury", division: "div30",
    role: "gas arena duel", manufacturer: "arclight", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-haze.jpg",
    roleSummary: "A gasoline luxury dueler with a forward machine gun and a left-side autocannon behind the thickest armor on the car.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "luxury", chassis: "extraHeavy", suspension: "heavy", plant: "gas300",
      tire: "solid", radial: true, armorType: "plastic", wheels: 4
    },
    armor: { front: 45, rear: 32, left: 54, right: 30, top: 10, underbody: 9 },
    items: [
      { preset: "fuelTank", tank: "armored", gallons: 5 },
      { preset: "improvedExtinguisher" },
      { preset: "cannon", mount: "left" },
      { preset: "gun", mount: "front" },
      { preset: "aimComputer", aimingPosition: "driver" }
    ],
    marketing: {
      headline: "A courtesy lane on the inside",
      tagline: "The rear door opens sideways.",
      modelYear: "Series II",
      brochureCopy: "Alden Rook likes to take the first left in a great, lazy sweep. From the next car back it looks as though he's still getting used to the length of that hood. From alongside, you get a much better look at what we've done with the left rear door.\n\nThe autocannon gets ten rounds and the best armor on the car. If the other driver shoots past, there's a machine gun in the grille. Win the Sunday luxury duel and you might just get the title back from the track cashier in time for the drive home.",
      highlights: [
        "300 cu in gasoline engine with five gallons in an armored tank",
        "54 points of plastic armor on the left flank out of 180 overall",
        "Left autocannon and a 20-round front machine gun share the driver's targeting computer",
        "Four solid radial tires, heavy suspension and an improved fire extinguisher"
      ]
    }
  }
];
