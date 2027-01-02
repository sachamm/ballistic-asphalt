// SPDX-License-Identifier: GPL-3.0-only
export const PATROL = [
  {
    key: "cv-metronome",
    name: "Arclight Metronome",
    family: "sedan",
    division: "div10",
    role: "pace car",
    manufacturer: "arclight",
    ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-metronome.jpg",
    roleSummary: "A two-seat pace sedan with a searchlight for the inspection lap, anti-lock brakes and heavy suspension for a steady trip round the banking.",
    crew: 1, gunners: 0, passengers: 1,
    design: { body: "sedan", chassis: "standard", suspension: "heavy", plant: "car3", tire: "resistant", armorType: "plastic", wheels: 4 },
    armor: { front: 35, rear: 36, left: 30, right: 30, top: 12, underbody: 16 },
    items: [
      { preset: "searchlight" },
      { preset: "extinguisher" },
      { preset: "brakeControl" },
      { preset: "safetySeat" }
    ],
    marketing: {
      headline: "First car out of the pits",
      tagline: "Set a pace the last row can follow.",
      modelYear: "Series II",
      brochureCopy: "Take the passenger seat for the night inspection lap. While the driver sweeps the apron with the searchlight, call out any loose gravel where the old pavement joins the new on the high bank. Back in the pits, swap seats and show the field the line.\n\nArclight gives the Metronome a broad band of color that a rookie can pick out three rows back. There are no guns aboard. Your club gets anti-lock brakes, a fire extinguisher and enough armor at the tail to put a little distance between a nervous starter and a very expensive repair.",
      highlights: [
        "Room for a driver and a course observer in the quoted weight",
        "159 points of plastic armor, including 36 at the rear",
        "Four puncture-resistant tires and heavy suspension for HC 3",
        "Searchlight for course checks and a safety seat to assign before the run"
      ]
    }
  },
  {
    key: "cv-inlay",
    name: "Facet Inlay",
    family: "sedan",
    division: "div25",
    role: "metal-armored escort",
    manufacturer: "facet",
    ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-inlay.jpg",
    roleSummary: "A metal-plated convoy sedan that covers either side of a hauler with a turreted medium laser while the driver holds a parallel course.",
    crew: 1, gunners: 0, passengers: 0,
    design: { body: "sedan", chassis: "extraHeavy", suspension: "heavy", plant: "car4", tire: "solid", armorType: "plastic", wheels: 4 },
    armor: { front: 18, rear: 13, left: 22, right: 22, top: 7, underbody: 8 },
    metal: { front: 6, rear: 4, left: 7, right: 7, top: 2, underbody: 1 },
    items: [
      { preset: "turret2", mount: "turret" },
      { preset: "mediumLaser", mount: "turret" },
      { preset: "aimComputer", aimingPosition: "driver" },
      { preset: "brakeControl" },
      { preset: "improvedExtinguisher" },
      { preset: "safetySeat" }
    ],
    marketing: {
      headline: "Keep a lane open for the heavy trucks",
      tagline: "Ride at the cab door. Cover the whole turn.",
      modelYear: "Spec A",
      brochureCopy: "A loaded ore truck needs half the grade to get moving again. Give it a clear run. Put the Facet Inlay beside the cab on the climb and let the driver track the outside of the switchback with the roof laser while the sedan stays in its lane.\n\nEach flank carries seven points of metal over twenty-two of plastic. That balance lets you trade places with the lead truck when the road narrows and put the other side to work on the descent. Send the spare parts up in the hauler. The Inlay has just 70 lb left on its chassis.",
      highlights: [
        "Two-space turret with a medium laser drawing two power units per shot",
        "Driver's targeting computer for threats on either side",
        "27 points of metal over 90 points of plastic armor",
        "Solid tires, anti-lock brakes and an improved fire extinguisher"
      ]
    }
  },
  {
    key: "cv-ravel",
    name: "Reel Ravel",
    family: "sedan",
    division: "div30",
    role: "interceptor",
    manufacturer: "reel",
    ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-ravel.jpg",
    roleSummary: "A quick-turning interception sedan with active suspension and a single forward autocannon for catching a runner at the next junction.",
    crew: 1, gunners: 0, passengers: 0,
    design: { body: "sedan", chassis: "heavy", suspension: "heavy", plant: "car4", tire: "solid", radial: true, armorType: "plastic", wheels: 4 },
    armor: { front: 33, rear: 16, left: 22, right: 22, top: 9, underbody: 9 },
    items: [
      { preset: "cannon", mount: "front" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "activeSuspension" },
      { preset: "brakeControl" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "The short way through the mill",
      tagline: "Be waiting when the gate rolls up.",
      modelYear: "Mark III",
      brochureCopy: "Ask a mill driver how far it is to the west gate. Then ask how many corners. The Ravel takes the service road, slips between the sheds and comes out facing the one stretch of pavement every loaded van has to cross.\n\nReel pairs solid radial tires with active suspension for HC 5. Straighten up before you fire. The autocannon points where the nose points, and ten rounds go quickly. Travel light, too. Carry up to 41 lb extra at the quoted acceleration. The next pound cuts it in half.",
      highlights: [
        "Fixed front autocannon with ten rounds and a high-resolution targeting computer",
        "10 mph per turn up to a running weight of 5,200 lb",
        "33 points of front armor out of 111 points of plastic",
        "Anti-lock brakes for the turn off the straight and a fire extinguisher aboard"
      ]
    }
  },
  {
    key: "cv-carat",
    name: "Facet Carat",
    family: "car5",
    division: "div20",
    role: "assay transport",
    manufacturer: "facet",
    ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-carat.jpg",
    roleSummary: "A dust-sealed wagon with seven cargo spaces for assay cases, heavy rear armor and a rotary machine gun to discourage pursuit.",
    crew: 1, gunners: 0, passengers: 0,
    design: { body: "wagon", chassis: "extraHeavy", suspension: "heavy", plant: "car5", tire: "solid", armorType: "plastic", wheels: 4 },
    armor: { front: 30, rear: 40, left: 30, right: 30, top: 16, underbody: 14 },
    items: [
      { preset: "rotary", mount: "rear" },
      { preset: "aimComputer", aimingPosition: "driver" },
      { preset: "brakeControl" },
      { preset: "improvedExtinguisher" },
      { preset: "safetySeat" }
    ],
    marketing: {
      headline: "One wagon from scales to furnace",
      tagline: "Let the seal break at the lab.",
      modelYear: "Spec B",
      brochureCopy: "Put the first case against the back of the seat and the last one just inside the hatch. Both crews can count the seals from the scale deck. The Carat gives you seven cargo spaces, so even the witness samples can travel under the same roof.\n\nForty points of rear armor and a rotary machine gun cover the road you just left. If the weigh house looks wrong, back out early and find room to turn. The gun only fires aft. Keep added weight to 475 lb for full acceleration, or carry up to 1,075 lb at a slower start.",
      highlights: [
        "Extra-heavy wagon chassis with a 6,600 lb gross limit",
        "Seven open cargo spaces in addition to three unused interior spaces",
        "Rear rotary machine gun with twenty rounds and a driver's targeting computer",
        "160 points of plastic armor, solid tires and an improved fire extinguisher"
      ]
    }
  },
  {
    key: "cv-seam",
    name: "Reel Seam",
    family: "car5",
    division: "div25",
    role: "road patrol",
    manufacturer: "reel",
    ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-seam.jpg",
    roleSummary: "A midsize patrol car with an armored searchlight and a turreted machine gun for checking mill gates and watching the lanes between them.",
    crew: 1, gunners: 0, passengers: 0,
    design: { body: "midsize", chassis: "heavy", suspension: "heavy", plant: "car5", tire: "solid", armorType: "plastic", wheels: 4 },
    armor: { front: 46, rear: 32, left: 40, right: 40, top: 15, underbody: 14 },
    items: [
      { preset: "turret1", mount: "turret" },
      { preset: "gun", mount: "turret" },
      { preset: "armoredSearchlight" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "brakeControl" },
      { preset: "extinguisher" },
      { preset: "safetySeat" }
    ],
    marketing: {
      headline: "Every gate on the night shift",
      tagline: "See the latch from the driver's seat.",
      modelYear: "Mark I",
      brochureCopy: "On the midnight round the difference between a closed gate and a locked one can be a few inches of hanging chain. The Reel Seam brings an armored searchlight right up to the arch. Slow down, check the latch and let the gate crew get a good look at you, too.\n\nIf a call comes in from the yard behind you, the roof gun can cover the approach while you keep the exit clear. Forty points of plastic protect each side on the way through. The midsize body leaves two interior spaces free, with 134 lb to spare for the night's kit.",
      highlights: [
        "Armored searchlight for the gate round and four solid tires for the yards",
        "Twenty-round machine gun in a one-space roof turret",
        "High-resolution targeting computer at the driver's position",
        "187 points of plastic armor and an onboard fire extinguisher"
      ]
    }
  },
  {
    key: "cv-umbra",
    name: "Arclight Umbra",
    family: "car5",
    division: "div60",
    role: "metal arena champion",
    manufacturer: "arclight",
    ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-umbra.jpg",
    roleSummary: "A luxury-bodied arena car with reflective metal on both flanks, a nose autocannon and a turreted infrared light laser for the turn.",
    crew: 1, gunners: 0, passengers: 0,
    design: { body: "luxury", chassis: "extraHeavy", suspension: "heavy", plant: "car5", tire: "solid", radial: true, metalFinish: "reflective", armorType: "plastic", wheels: 4 },
    armor: { front: 18, rear: 12, left: 16, right: 16, top: 8, underbody: 8 },
    metal: { front: 6, rear: 3, left: 6, right: 6, top: 1, underbody: 1 },
    items: [
      { preset: "turret1", mount: "turret" },
      { preset: "infraredLightLaser", mount: "turret" },
      { preset: "cannon", mount: "front" },
      { preset: "precisionAimComputer", aimingPosition: "driver" },
      { preset: "activeSuspension" },
      { preset: "brakeControl" },
      { preset: "extinguisher" },
      { preset: "safetySeat" }
    ],
    marketing: {
      headline: "Give the stands a good look at the dents",
      tagline: "Show them the scar. Save the turn.",
      modelYear: "Series III",
      brochureCopy: "The first thing you see from the cheap seats at Tumbler Park is the flash of the Umbra's side plates. Watch the front wheels instead. A driver can hold a battered flank in view for half a lap, then turn the fresh metal into the next pass.\n\nArclight fits a ten-round autocannon low in the nose for the straight and a light infrared laser on the roof for the crossing shot. One driver chooses which to fire. With active suspension and four solid radials, the long luxury body can bring the nose back around for an encore.",
      highlights: [
        "23 points of laser-reflective metal over 78 points of plastic armor",
        "Six points of metal apiece on the front, left and right",
        "Fixed front autocannon and an independently aimed one-space laser turret",
        "Active suspension and solid radials for HC 5, plus a high-resolution targeting computer"
      ]
    }
  }
];
