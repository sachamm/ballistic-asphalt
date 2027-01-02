// SPDX-License-Identifier: GPL-3.0-only
export const CYCLES = [
  {
    key: "cv-dab", name: "Kiln Dab", family: "cycle", division: "div5",
    role: "lab courier", manufacturer: "kiln", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-dab.jpg",
    roleSummary: "A lab courier bike with room behind the saddle for the morning batch and a rear smokescreen for the ride home.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "cycleMedium", chassis: "standard", suspension: "heavy", plant: "cycle2",
      tire: "resistant", armorType: "plastic", wheels: 2
    },
    armor: { front: 20, rear: 25 },
    items: [{ preset: "smoke", mount: "rear" }],
    marketing: {
      headline: "Still warm when it gets there",
      tagline: "Give the next batch a head start.",
      modelYear: "Spec A",
      brochureCopy: "The firing shed has a fresh set of test plates ready. The range office closes for lunch in six minutes. Pop the two catches on the orange case and slide the plates in flat. You can leave your gloves on.\n\nWe put a little extra armor behind the saddle because the most expensive thing on a Dab usually rides back there. If someone takes an interest in your delivery, lay smoke across the turn and take the short way through the sheds.",
      highlights: [
        "One open body space and 150 lb to spare with the rider aboard",
        "Ten charges in the rear smokescreen",
        "20 points of plastic armor up front and 25 at the back",
        "Puncture-resistant tires and heavy suspension"
      ]
    }
  },
  {
    key: "cv-glaze", name: "Kiln Glaze", family: "trike", division: "div10",
    role: "sample recovery", manufacturer: "kiln", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-glaze.jpg",
    roleSummary: "A three-wheel recovery rig with five open body spaces for sample trays, solid tires and a rear paint spray.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "trikeMedium", chassis: "heavy", suspension: "heavy", plant: "cycle4",
      tire: "solid", armorType: "plastic", wheels: 3, reversed: false
    },
    armor: { front: 26, rear: 34, left: 20, right: 20, top: 10, underbody: 14 },
    items: [{ preset: "paint", mount: "rear" }],
    marketing: {
      headline: "Bring home the little pieces",
      tagline: "One tray for every test.",
      modelYear: "Spec B",
      brochureCopy: "A broken tile can tell the lab exactly where a shot hit. A sack of broken tiles can keep three technicians busy till Tuesday. Pull a shallow drawer out of the Glaze, lay the pieces on felt where they fell and slide the whole pattern back in.\n\nThe chest sits low between two solid rear tires. Take the cattle grids slowly and listen for a rattle. If the noise turns out to be a bike on your tail, the paint nozzle under the bottom drawer gives you a way to spoil the view.",
      highlights: [
        "Five open body spaces with 528 lb of weight capacity left",
        "Three solid tires on a conventional trike with a single front wheel",
        "124 points of plastic armor including 14 underneath",
        "Rear paint spray with 25 charges"
      ]
    }
  },
  {
    key: "cv-enamel", name: "Kiln Enamel", family: "cycle", division: "div15",
    role: "arena dueling", manufacturer: "kiln", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-enamel.jpg",
    roleSummary: "A narrow Division 15 dueling bike on radials, built to slip up the wall side and put a medium laser on the next rider.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle4",
      tire: "resistant", radial: true, armorType: "plastic", wheels: 2
    },
    armor: { front: 20, rear: 9 },
    items: [
      { preset: "mediumLaser", mount: "front" },
      { preset: "precisionAimComputer", aimingPosition: "driver" }
    ],
    marketing: {
      headline: "How much blue will you leave on the wall?",
      tagline: "The outside line is open.",
      modelYear: "Spec C",
      brochureCopy: "Watch the rider ahead tip into the bend. See that strip of clean pavement between the rear tire and the wall? We tucked the laser into the nose of the Enamel so you can take the whole bike through there without leaving a gun pod behind.\n\nA high-resolution targeting computer helps you pick up the next rider as the track straightens out. Make the shot count. The laser draws from the same plant that drives the bike, and nine points of tail armor make a long chase an expensive proposition.",
      highlights: [
        "Forward medium laser draws two power units per shot",
        "High-resolution targeting computer for the rider",
        "Puncture-resistant radials and heavy suspension for HC 3",
        "20 points of front armor on a 1,284 lb bike with rider"
      ]
    }
  },
  {
    key: "cv-frit", name: "Kiln Frit", family: "trike", division: "div20",
    role: "convoy defense", manufacturer: "kiln", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-frit.jpg",
    roleSummary: "A wide convoy escort trike with a rear autocannon for pursuit and a machine gun on each flank to cover passing bikes.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "trikeHeavy", chassis: "extraHeavy", suspension: "heavy", plant: "cycle5",
      tire: "solid", armorType: "plastic", wheels: 3, reversed: false
    },
    armor: { front: 21, rear: 44, left: 26, right: 26, top: 12, underbody: 14 },
    items: [
      { preset: "cannon", mount: "rear" },
      { preset: "gun", mount: "left" },
      { preset: "gun", mount: "right" },
      { preset: "aimComputer", aimingPosition: "driver" }
    ],
    marketing: {
      headline: "The best seat in the convoy is ten lengths back",
      tagline: "Kiln takes the back shift.",
      modelYear: "Spec A",
      brochureCopy: "Drop back until you can see daylight down both sides of the last tile truck. From there the Frit can keep pace with the load and give anyone coming up the middle a long look down the bore of a rear autocannon.\n\nLeave a bike a little room on the shoulder and watch which way it breaks. Each side gun can follow a pass into the forward arc. With one rider and three independent weapons, you get to choose which shot is worth taking.",
      highlights: [
        "Rear autocannon with ten rounds behind 44 points of armor",
        "Two side machine guns with 20 rounds apiece",
        "Rider targeting computer and three independent fixed mounts",
        "Extra-heavy chassis, three solid tires and a 97.5 mph top speed"
      ]
    }
  }
];
