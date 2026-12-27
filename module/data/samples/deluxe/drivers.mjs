// SPDX-License-Identifier: GPL-3.0-only
// Round 1 (Original / Deluxe 1985) sample drivers — 25 original characters across 5 skill tiers (#858).
// Every name, handle, backstory, and portrait is 100% original to Ballistic Asphalt.

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

export const DELUXE_DRIVERS = deepFreeze([
  {
    "key": "d-rookie-nadia-okafor",
    "name": "Nadia Okafor",
    "handle": "Pinch",
    "role": "Subcompact Arena Novice",
    "tier": "rookie",
    "ruleset": "deluxe-1985",
    "primarySkill": "driving",
    "driving": 0,
    "gunnery": 0,
    "mechanic": -1,
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-rookie-nadia-okafor.jpg",
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 5,
      "funds": 1150,
      "prestige": 2,
      "months": 4,
      "skillPoints": [],
      "skills": [
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        "Month 1: Purchased a salvaged Foundry Rivet S at Steel Valley auction and passed basic arena licensing.",
        "Month 3: Survived a four-car Division 5 opener at Foundry Bowl, finishing second on clean cornering (+2 prestige).",
        "Month 4: Repaired front plastic armor and banked $1,150 toward upgraded tires."
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 2
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-sub-arena-d5",
        "role": "driver",
        "nickname": "Tin Beetle",
        "condition": "arena-ready",
        "notes": "Foundry Rivet S bought from a Steel Valley salvage auction; freshly patched front armor after her debut heat."
      },
      {
        "vehicleKey": "v-sub-commuter-d5",
        "role": "driver",
        "nickname": "Errand Box",
        "condition": "roadworn",
        "notes": "Daily Mesa Pocket 4 used to haul spare parts and groceries between her apartment and the Foundry Bowl paddock."
      }
    ],
    "backstory": "Raised beside the Steel Valley freight yards, Nadia Okafor worked four years of overnight dispatch shifts to buy a dented Foundry Rivet S and enter Division 5 amateur heats. Four months into her circuit license, a surprise second-place finish at Foundry Bowl earned her modest purse money and a reputation for squeezing past bigger frames along the inside wall.\n\nIn the arena she drives conservatively, hugging tight apexes and popping smoke rather than trading head-on volleys she cannot afford to repair. Now a paddock bookie who lost heavily on her debut heat has cornered her in the staging tunnel, demanding she throw Friday's qualifier—or watch her commuter Mesa Pocket 4 burn."
  },
  {
    "key": "d-rookie-tomas-herrera",
    "name": "Tomas Herrera",
    "handle": "Clip",
    "role": "Light Cycle Parcel Runner",
    "tier": "rookie",
    "ruleset": "deluxe-1985",
    "primarySkill": "cyclist",
    "driving": -1,
    "gunnery": 0,
    "mechanic": -1,
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-rookie-tomas-herrera.jpg",
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 0,
      "funds": 780,
      "prestige": 1,
      "months": 3,
      "skillPoints": [
        {
          "key": "cyclist",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "cyclist",
          "level": 0
        },
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        "Month 1: Signed a lease-to-own dispatch contract out of Iron Ridge with a Cairn Dispatch 1 and Crossroads Pod-3.",
        "Month 2: Outran two road scavengers near Suburban Strip Crossroads by cutting through a drainage alley (+1 prestige).",
        "Month 3: Cleared third monthly lease installment with $780 remaining in operating cash."
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "lightPistol"
      },
      {
        "preset": "paintGrenade"
      },
      {
        "preset": "smokeGrenade"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-cyc-courier-d5",
        "role": "driver",
        "nickname": "Redline Wasp",
        "condition": "maintained",
        "notes": "Leased Cairn Dispatch 1 light cycle rigged with a light rear hitch for priority suburban parcel runs."
      },
      {
        "vehicleKey": "v-trl-mini-d5",
        "role": "driver",
        "nickname": "Lockbox 7",
        "condition": "scuffed",
        "notes": "Towed Crossroads Pod-3 mini parcel trailer carrying sealed medical vials and municipal court filings."
      }
    ],
    "backstory": "Three months ago Tomas Herrera traded a warehouse stockroom badge in Iron Ridge for a leased Cairn Dispatch 1 and a towed Crossroads Pod-3. Running urgent clinic samples and legal filings across Suburban Strip Crossroads keeps his pockets thin, though dodging a pair of highway scavengers on wet pavement earned him quiet respect at the dispatch window.\n\nTomas knows a light cycle loses every slugging match, so he relies on alley shortcuts, quick braking, and tossed paint or smoke to blind pursuers. This morning a dispatcher handed him an unmanifested sealed canister for Lockbox 7, and two unmarked compacts have shadowed every relay stop since sunrise."
  },
  {
    "key": "d-rookie-devon-bates",
    "name": "Devon Bates",
    "handle": "Socket",
    "role": "Municipal Commuter & Volunteer Mechanic",
    "tier": "rookie",
    "ruleset": "deluxe-1985",
    "primarySkill": "driving",
    "driving": 0,
    "gunnery": 0,
    "mechanic": 1,
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-rookie-devon-bates.jpg",
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "legacy",
    "bodyArmor": {
      "value": 0,
      "max": 0
    },
    "campaign": {
      "general": 0,
      "funds": 1420,
      "prestige": 1,
      "months": 5,
      "skillPoints": [],
      "skills": [
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        "Month 1: Rebuilt a retired Redstone Basin Mesa City Post compact using salvage parts at the neighborhood co-op.",
        "Month 4: Repaired three stranded commuter sedans under roadside harassment near Suburban Strip Crossroads (+1 prestige).",
        "Month 5: Stocked spare shop supplies and maintained $1,420 in household savings."
      ]
    },
    "personalGear": [
      {
        "preset": "shotgun"
      },
      {
        "preset": "smokeGrenade"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-cmp-courier-d5",
        "role": "driver",
        "nickname": "Civic Wagon",
        "condition": "well-tuned",
        "notes": "Decommissioned Mesa City Post compact rebuilt by hand; its trunk carries his full mechanic tool kit."
      }
    ],
    "backstory": "A steady municipal water-works technician for five months on the road roster, Devon Bates never chased arena purses. He rebuilt a retired Mesa City Post from Redstone Basin surplus parts and spends weekends volunteering at a neighborhood co-op bay, patching bullet-scarred commuters and keeping his $1,420 emergency fund intact.\n\nUnarmored and practical, Devon drives defensively, keeps a pump shotgun beside the shifter, and uses smoke to break contact whenever road crews get hostile. Last night raiders stripped backup generator relays from a clinic van near Suburban Strip Crossroads, and the block council asked Devon to help track the salvage crew before power fails."
  },
  {
    "key": "d-rookie-mei-lin-zhou",
    "name": "Mei-Lin Zhou",
    "handle": "Waybill",
    "role": "Township Minibus Apprentice Driver",
    "tier": "rookie",
    "ruleset": "deluxe-1985",
    "primarySkill": "trucker",
    "driving": 0,
    "gunnery": 0,
    "mechanic": 0,
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-rookie-mei-lin-zhou.jpg",
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "legacy",
    "bodyArmor": {
      "value": 0,
      "max": 0
    },
    "campaign": {
      "general": 0,
      "funds": 1650,
      "prestige": 2,
      "months": 6,
      "skillPoints": [],
      "skills": [
        {
          "key": "trucker",
          "level": 0
        },
        {
          "key": "paramedic",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        "Month 1: Completed Highline Transit Corp. apprentice certification at Central Terminal and drew Route 14 minibus duty.",
        "Month 4: Steered a packed Highline Hopper clear of an overpass ambush and treated two grazed riders (+2 prestige).",
        "Month 6: Qualified for supervised relief shifts on Highline Express 30 coaches; $1,650 saved."
      ]
    },
    "personalGear": [
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "irritantGrenade"
      },
      {
        "preset": "smokeGrenade"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-bus-mini-d25",
        "role": "driver",
        "nickname": "Route 14",
        "condition": "fleet-maintained",
        "notes": "Assigned Highline Hopper township minibus serving outer factory shifts and weekly market loops."
      },
      {
        "vehicleKey": "v-bus-30-d40",
        "role": "driver",
        "nickname": "Relief Coach 9",
        "condition": "fleet-maintained",
        "notes": "Depot Highline Express 30 coach she covers on apprentice relief runs along the Central Terminal trunk line."
      }
    ],
    "backstory": "Six months into her Highline Transit Corp. apprenticeship at Central Terminal, Mei-Lin Zhou has earned two depot commendations for steering a crowded Highline Hopper through an overpass skirmish and bandaging grazed commuters on the shoulder. Steady paychecks and relief shifts on Highline Express 30 coaches have built a $1,650 cushion toward her full senior license.\n\nOn the road she puts passenger safety above ego, holding wide defensive lanes and relying on smoke or tear gas to deter boarders. Tonight's relief run carries an unlisted steel case escorted by a nervous Central Terminal auditor who insists she skip every scheduled security checkpoint."
  },
  {
    "key": "d-rookie-caleb-foster",
    "name": "Caleb Foster",
    "handle": "Harrow",
    "role": "Farm Pickup Hand & Trike Tinkerer",
    "tier": "rookie",
    "ruleset": "deluxe-1985",
    "primarySkill": "driving",
    "driving": 0,
    "gunnery": 0,
    "mechanic": 0,
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-rookie-caleb-foster.jpg",
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "legacy",
    "bodyArmor": {
      "value": 0,
      "max": 0
    },
    "campaign": {
      "general": 5,
      "funds": 640,
      "prestige": 0,
      "months": 2,
      "skillPoints": [],
      "skills": [
        {
          "key": "cyclist",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        "Month 1: Finished rebuilding a wrecked Cairn Tripod trike in the family machine shed outside Redstone Basin.",
        "Month 2: Completed his first two solo grain runs to Milepost Junction in the Mesa Workhand 6, netting $640."
      ]
    },
    "personalGear": [
      {
        "preset": "rifle"
      },
      {
        "preset": "blastGrenade"
      },
      {
        "preset": "smokeGrenade"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-pkp-farm-d15",
        "role": "driver",
        "nickname": "Red Clay",
        "condition": "dusty",
        "notes": "Family Mesa Workhand 6 pickup out of Redstone Basin; welded steel toolbox in the bed holds his tool kit."
      },
      {
        "vehicleKey": "v-trk-lt-d5",
        "role": "driver",
        "nickname": "Barn Cricket",
        "condition": "patched",
        "notes": "Salvaged Cairn Tripod light trike he rebuilt from scrap parts for scouting fence lines and dry washes."
      }
    ],
    "backstory": "Barely two months into running solo grain deliveries from Redstone Basin to Milepost Junction, Caleb Foster has no arena prestige and only $640 in a coffee tin. He learned wheel control on rutted irrigation tracks in his family's Mesa Workhand 6 and spent last winter rebuilding a wrecked Cairn Tripod out of barn scrap.\n\nCaleb avoids highway gunfights when he can, cutting onto gravel spurs and using a bolt-action rifle to keep hijackers at arm's length. At dawn he found the south pump-line fence cut near Dry Wash Badlands, with heavy mud-grip tracks leading straight up toward Quarry Rim Ridge Trail."
  },
  {
    "key": "d-regular-priya-nair",
    "name": "Priya Nair",
    "handle": "Apex",
    "tier": "regular",
    "ruleset": "deluxe-1985",
    "primarySkill": "driving",
    "role": "Division 10 compact arena circuit regular",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-regular-priya-nair.jpg",
    "driving": 1,
    "gunnery": 1,
    "mechanic": 0,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 4,
      "funds": 3400,
      "prestige": 6,
      "months": 14,
      "skillPoints": [
        {
          "key": "driving",
          "points": 3
        }
      ],
      "skills": [
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        },
        {
          "key": "martialArts",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 3,
          "note": "Placed second in Steel Valley spring compact qualifier driving a borrowed chassis."
        },
        {
          "month": 9,
          "note": "Financed a Foundry Quarryman outright after three consecutive Division 10 heat payouts."
        },
        {
          "month": 14,
          "note": "Retained six points of regional circuit prestige following a clean shutout at Foundry Bowl."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 2
      },
      {
        "preset": "blastGrenade"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-cmp-duel-d10",
        "role": "driver",
        "nickname": "Quarry Punch",
        "condition": "arena-ready",
        "notes": "Primary Division 10 Foundry Quarryman tuned for tight cornering inside Foundry Bowl and Split-Deck Oval."
      },
      {
        "vehicleKey": "v-mid-commuter-d10",
        "role": "driver",
        "nickname": "Quiet Mile",
        "condition": "roadworthy",
        "notes": "Foundry Ridgeway-4 road car used for inter-city travel between sanctioned heats; carries her full tool kit."
      }
    ],
    "backstory": "Priya Nair spent fourteen months grinding through Steel Valley's Division 10 bracket, earning a reputation for patient corner discipline and ice-cold target tracking. Unlike flashier arena regulars, she wrenches on her own Foundry Quarryman between heats and keeps a dependable Foundry Ridgeway-4 for highway transfers.\n\nIn combat she favors controlled drifts that keep her freshest armor facing the heaviest gun, saving smoke and footwork for sudden ejections. A Foundry Motor Works paddock sponsor just offered to bankroll her jump to Division 15—provided she enters an unsanctioned exhibition at Crossfire Pit against a rival factory driver who already sabotaged her last alignment."
  },
  {
    "key": "d-regular-hector-salazar",
    "name": "Hector Salazar",
    "handle": "Switchback",
    "tier": "regular",
    "ruleset": "deluxe-1985",
    "primarySkill": "cyclist",
    "role": "Heavy cycle & sidecar highway messenger",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-regular-hector-salazar.jpg",
    "driving": -1,
    "gunnery": 0,
    "mechanic": 0,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 3,
      "funds": 2850,
      "prestige": 4,
      "months": 16,
      "skillPoints": [
        {
          "key": "cyclist",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "cyclist",
          "level": 1
        },
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 4,
          "note": "Completed twelve consecutive Iron Ridge to Redstone Basin urgent parts dispatches."
        },
        {
          "month": 11,
          "note": "Outran a three-car toll ambush along Canyon Switchback Pass using paint and tear gas cover."
        },
        {
          "month": 16,
          "note": "Paid off a used Cairn Ridgeback scout bike to handle dry-wash bypasses."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "smg"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "irritantGrenade"
      },
      {
        "preset": "paintGrenade"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-cyc-sidecar-d10",
        "role": "driver",
        "nickname": "Double-Time",
        "condition": "road-worn",
        "notes": "Cairn Tandem Lt cycle-and-sidecar rig used for lockbox dispatch contracts and occasional passenger escorts."
      },
      {
        "vehicleKey": "v-cyc-scout-d10",
        "role": "driver",
        "nickname": "Redstone Goat",
        "condition": "well-kept",
        "notes": "Cairn Ridgeback medium scout cycle kept stripped and tuned for Dry Wash Badlands and Quarry Rim Ridge Trail shortcuts."
      }
    ],
    "backstory": "Hector Salazar has worked the Iron Ridge and Redstone Basin highway corridors for sixteen months, hauling high-priority circuit boards and signed manifests no freight convoy can deliver fast enough. He pairs a workhorse Cairn Tandem Lt sidecar rig for heavy lockboxes with a nimble Cairn Ridgeback when roadblocks force him onto dirt.\n\nHector hates trading shots with sedans; he threads narrow shoulders, blinds pursuers with paint or tear gas, and settles dismounted standoffs with his submachine gun. His regular dispatcher at Iron Mesa Fuel & Rig Plaza just vanished mid-shift, leaving a coded satchel in Hector's sidecar and two armed collectors asking for him by name."
  },
  {
    "key": "d-regular-claire-bennett",
    "name": "Claire Bennett",
    "handle": "Docket",
    "tier": "regular",
    "ruleset": "deluxe-1985",
    "primarySkill": "driving",
    "role": "Regional armored utility parcel runner",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-regular-claire-bennett.jpg",
    "driving": 1,
    "gunnery": 0,
    "mechanic": 1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 2,
      "funds": 4100,
      "prestige": 5,
      "months": 18,
      "skillPoints": [
        {
          "key": "gunnery",
          "points": 4
        }
      ],
      "skills": [
        {
          "key": "trucker",
          "level": 0
        },
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 5,
          "note": "Left Milepost Junction yard maintenance to run independent regional freight in a Foundry Homestead."
        },
        {
          "month": 12,
          "note": "Acquired a Crossroads Deck-10 flatbed trailer for oversized machine-tool deliveries."
        },
        {
          "month": 18,
          "note": "Delivered sealed medical refrigeration coils through Interstate Overpass Ambush with zero cargo loss."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "shotgun"
      },
      {
        "preset": "lightPistol"
      },
      {
        "preset": "smokeGrenade"
      },
      {
        "preset": "compactAntiTank"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-wgn-utility-d15",
        "role": "driver",
        "nickname": "Ironclad",
        "condition": "well-maintained",
        "notes": "Foundry Homestead armored wagon equipped for regional parcel runs; stows her full tool kit in the cargo bay."
      },
      {
        "vehicleKey": "v-trl-flat-d10",
        "role": "driver",
        "nickname": "Lowboy",
        "condition": "serviceable",
        "notes": "Crossroads Deck-10 ten-foot flatbed trailer hitched behind the Homestead for bulky industrial crates and salvage."
      }
    ],
    "backstory": "Before going independent eighteen months ago, Claire Bennett kept fleet hitches and brakes alive in the Milepost Junction yards. Now she hauls bonded regional parcels in her Foundry Homestead wagon, towing a Crossroads Deck-10 flatbed whenever a client pays extra for oversized crates. Her mechanical knack keeps repair bills low and her cash reserve healthy.\n\nOn the road Claire drives conservatively, using her trailer's mass to block passing lanes and reserving a compact anti-tank tube for anyone who corners her at a stop. A Harbor Point broker just hired her to haul an unlabeled crate past Fort Redoubt Checkpoint—and doubled her fee on the condition she never breaks the customs wire."
  },
  {
    "key": "d-regular-kenji-watanabe",
    "name": "Kenji Watanabe",
    "handle": "Kite",
    "tier": "regular",
    "ruleset": "deluxe-1985",
    "primarySkill": "driving",
    "role": "Reversed trike street racer",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-regular-kenji-watanabe.jpg",
    "driving": 1,
    "gunnery": 1,
    "mechanic": 0,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "legacy",
    "bodyArmor": {
      "value": 0,
      "max": 0
    },
    "campaign": {
      "general": 2,
      "funds": 2450,
      "prestige": 7,
      "months": 12,
      "skillPoints": [
        {
          "key": "driving",
          "points": 4
        }
      ],
      "skills": [
        {
          "key": "cyclist",
          "level": 0
        },
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 2,
          "note": "Won three straight midnight sprints at Suburban Strip Crossroads on his Cairn Sparrow."
        },
        {
          "month": 7,
          "note": "Traded purse winnings into a Cairn Wedge R reversed trike for Division 15 bracket entries."
        },
        {
          "month": 12,
          "note": "Climbed to seven prestige after upsetting a veteran midsize team at Split-Deck Oval."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "concussionGrenade"
      },
      {
        "preset": "smokeGrenade"
      },
      {
        "preset": "limpetMine"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-trk-rev-d15",
        "role": "driver",
        "nickname": "Paperweight",
        "condition": "tuned",
        "notes": "Cairn Wedge R reversed trike (driven with Driving skill) built for aggressive late-braking duels."
      },
      {
        "vehicleKey": "v-cyc-street-d5",
        "role": "driver",
        "nickname": "Nightjar",
        "condition": "scuffed",
        "notes": "Cairn Sparrow light street cycle (ridden with Cyclist skill) used for urban scouting and midnight side-bets."
      }
    ],
    "backstory": "Kenji Watanabe broke out of midnight street circuits a year ago and has been riding a hot streak ever since. Splitting seat time between his Cairn Wedge R reversed trike and the beaten Cairn Sparrow that started his career, he built seven points of prestige by humiliating heavier sedans in tight corners.\n\nKenji skips bulky body armor to stay light and fast, trusting sharp steering, rapid gunnery bursts, and a spare limpet mine if a duel turns into a foot chase. His brash streak finally caught up with him: a syndicate bookmaker at Crossroads Oasis Compound holds a $2,000 marker on his Wedge R's title and wants him to throw Friday's Division 15 main event—or clear the debt by sundown."
  },
  {
    "key": "d-regular-marcus-reed",
    "name": "Marcus Reed",
    "handle": "Triage",
    "tier": "regular",
    "ruleset": "deluxe-1985",
    "primarySkill": "paramedic",
    "role": "Field paramedic & ambulance van operator",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-regular-marcus-reed.jpg",
    "driving": 0,
    "gunnery": 0,
    "mechanic": -1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 2,
      "funds": 3150,
      "prestige": 5,
      "months": 15,
      "skillPoints": [
        {
          "key": "paramedic",
          "points": 3
        }
      ],
      "skills": [
        {
          "key": "paramedic",
          "level": 1
        },
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "running",
          "level": 1
        }
      ],
      "log": [
        {
          "month": 4,
          "note": "Completed Capital Depot trauma-extraction certification and leased a Sentinel Mercy Van."
        },
        {
          "month": 10,
          "note": "Pulled two pinned drivers from burning wrecks during a multi-car pileup at Scrapyard Gauntlet."
        },
        {
          "month": 15,
          "note": "Invested in improved body armor after taking shrapnel while clearing an Interstate Overpass Ambush."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 2
      },
      {
        "preset": "irritantGrenade"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-van-med-d20",
        "role": "driver",
        "nickname": "Lifeline Four",
        "condition": "clinic-clean",
        "notes": "Sentinel Mercy Van armored medical response vehicle outfitted for hot-zone arena and highway extractions."
      }
    ],
    "backstory": "Marcus Reed spent fifteen months answering trauma calls that other medics write off as dead-on-arrival. Operating his Sentinel Mercy Van on contract across Capital Depot's arenas and outer highways, he earns respect by parking his armored hull directly between pinned survivors and incoming fire, then sprinting through smoke in improved body armor to haul them aboard.\n\nHe shoots only to suppress, relying on smoke and tear gas to buy thirty seconds for a clean extraction. Last night a critically wounded passenger he pulled from Scrapyard Gauntlet pressed a sealed data canister into his palm before losing consciousness—and now an unmarked escort crew is shadowing Lifeline Four's depot."
  },
  {
    "key": "d-pro-elena-morales",
    "name": "Elena Morales",
    "handle": "Camber",
    "role": "Division 20 Arena Specialist",
    "ruleset": "deluxe-1985",
    "tier": "pro",
    "primarySkill": "driving",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-pro-elena-morales.jpg",
    "driving": 2,
    "gunnery": 1,
    "mechanic": 1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 5,
      "funds": 6400,
      "prestige": 12,
      "months": 28,
      "skillPoints": [
        {
          "key": "gunnery",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "running",
          "level": 1
        },
        {
          "key": "martialArts",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 7,
          "note": "Won her first sanctioned Division 15 bracket at Foundry Bowl in a stock Foundry Anvil GT."
        },
        {
          "month": 18,
          "note": "Placed second in the Split-Deck Oval autumn invitational, earning a Foundry Motor Works parts stipend."
        },
        {
          "month": 26,
          "note": "Completed a paid desert endurance trial across Dry Wash Badlands in her Mesa Dusthound XR."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "smg"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 1
      },
      {
        "preset": "concussionGrenade",
        "quantity": 1
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-mid-arena-d15",
        "role": "driver",
        "nickname": "Iron Ledger",
        "condition": "battle-ready",
        "notes": "Foundry Anvil GT tuned for tight banked turns at Foundry Bowl and Split-Deck Oval."
      },
      {
        "vehicleKey": "v-mid-recon-d25",
        "role": "driver",
        "nickname": "Arroyo Fox",
        "condition": "field-tested",
        "notes": "Mesa Dusthound XR rigged for off-season desert trials and sponsor dispatch contracts."
      }
    ],
    "backstory": "Elena treats every arena heat like an accounting problem measured in armor points and tire tread. Over twenty-eight months on the Steel Valley circuit she climbed to twelve prestige and $6,400 in reserve purse money by letting flashier rivals burn through ammo while she holds the inside line.\n\nIn her Foundry Anvil GT she favors late-braking drifts and clean flank volleys, switching to a Mesa Dusthound XR for off-season desert contracts. Last week a rival pit mechanic offered to buy her qualifying lane telemetry before the Steel Valley invitational; when she threw him out of the garage, he swore her brake lines would not survive the first corner."
  },
  {
    "key": "d-pro-darius-cole",
    "name": "Darius Cole",
    "handle": "Axle",
    "role": "Long-Haul Freight Captain",
    "ruleset": "deluxe-1985",
    "tier": "pro",
    "primarySkill": "trucker",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-pro-darius-cole.jpg",
    "driving": 0,
    "gunnery": 1,
    "mechanic": 2,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 5,
      "funds": 9800,
      "prestige": 11,
      "months": 42,
      "skillPoints": [
        {
          "key": "trucker",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "trucker",
          "level": 2
        },
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "paramedic",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 11,
          "note": "Brought a crippled Crossroads Flatline through Canyon Switchback Pass after a road-gang ambush."
        },
        {
          "month": 25,
          "note": "Earned bonded carrier certification out of Milepost Junction with Crossroads Heavy Industries."
        },
        {
          "month": 39,
          "note": "Delivered sealed medical freight to Crossroads Oasis Compound ahead of a winter storm."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "shotgun"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "lightAntiTank"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 1
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-10w-box-d40",
        "role": "driver",
        "nickname": "Milepost Queen",
        "condition": "battle-ready",
        "notes": "Crossroads Haulbox assigned to bonded freight between Milepost Junction and Crossroads Oasis Compound."
      },
      {
        "vehicleKey": "v-10w-open-d30",
        "role": "driver",
        "nickname": "Flatbed Six",
        "condition": "worn",
        "notes": "Crossroads Flatline used for heavy steel and salvage hauls through Canyon Switchback Pass."
      },
      {
        "vehicleKey": "v-trc-cab-d40",
        "role": "driver",
        "nickname": "Heavy Draft",
        "condition": "refitted",
        "notes": "Crossroads Draught Cab leased for forty-foot semi runs out of Iron Mesa Fuel & Rig Plaza."
      }
    ],
    "backstory": "Darius has spent forty-two months keeping Crossroads Heavy Industries freight rolling on time, building eleven prestige and $9,800 in repair reserves without losing a single manifest. Calm under fire and handy with a wrench, he patches blown wheel hubs on the shoulder before raiders can regroup.\n\nBehind the wheel of his Crossroads Haulbox or Draught Cab, he uses ten-wheel mass to block ambush lanes while letting escort crews clear the flanks. At Iron Mesa Fuel & Rig Plaza he just discovered his latest sealed crate is mislabeled—and two rival escort crews are already asking about his departure time."
  },
  {
    "key": "d-pro-hannah-lindholm",
    "name": "Hannah Lindholm",
    "handle": "Warden",
    "role": "County Sheriff Pursuit Officer",
    "ruleset": "deluxe-1985",
    "tier": "pro",
    "primarySkill": "driving",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-pro-hannah-lindholm.jpg",
    "driving": 2,
    "gunnery": 1,
    "mechanic": 0,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 0,
      "funds": 4200,
      "prestige": 13,
      "months": 36,
      "skillPoints": [
        {
          "key": "driving",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "cyclist",
          "level": 0
        },
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "paramedic",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 10,
          "note": "Completed county highway interceptor qualification in a Sentinel Warder C."
        },
        {
          "month": 23,
          "note": "Broke up a highway toll-gang blockade near Interstate Overpass Ambush with zero civilian casualties."
        },
        {
          "month": 34,
          "note": "Assigned lead pursuit car duty in a Sentinel Pursuer M covering Suburban Strip Crossroads."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "shotgun"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "irritantGrenade",
        "quantity": 1
      },
      {
        "preset": "paintGrenade",
        "quantity": 1
      },
      {
        "preset": "smokeGrenade",
        "quantity": 1
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-mid-pursuit-d20",
        "role": "driver",
        "nickname": "County Four",
        "condition": "battle-ready",
        "notes": "Sentinel Pursuer M primary highway interceptor stationed along the Interstate Overpass corridor."
      },
      {
        "vehicleKey": "v-cmp-patrol-d10",
        "role": "driver",
        "nickname": "Strip Runner",
        "condition": "serviceable",
        "notes": "Sentinel Warder C compact patrol cruiser kept for tight response around Suburban Strip Crossroads."
      }
    ],
    "backstory": "Three full years on the county highway patrol gave Hannah thirteen prestige, a modest $4,200 savings account, and an instinct for reading hostile drivers before they swerve. She hates reckless shootouts near civilians and prefers herding fugitives into clean tire-shot kill zones.\n\nHer Sentinel Pursuer M is tuned for high-speed lane changes, while her older Sentinel Warder C handles tight turns around Suburban Strip Crossroads. Tonight a stolen freight runner vanished toward the Interstate Overpass with a corrupt county dispatcher feeding them her patrol frequencies—she needs off-the-books allies to cut them off."
  },
  {
    "key": "d-pro-rajiv-desai",
    "name": "Rajiv Desai",
    "handle": "Updraft",
    "role": "Utility Helicopter Charter Pilot",
    "ruleset": "deluxe-1985",
    "tier": "pro",
    "primarySkill": "helicopterPilot",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-pro-rajiv-desai.jpg",
    "driving": 0,
    "gunnery": 1,
    "mechanic": 1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 5,
      "funds": 11500,
      "prestige": 10,
      "months": 32,
      "skillPoints": [
        {
          "key": "helicopterPilot",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "helicopterPilot",
          "level": 2
        },
        {
          "key": "handgunner",
          "level": 0
        },
        {
          "key": "paramedic",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 8,
          "note": "Logged first hundred solo charter hours in a Kestrel Pipit out of High Mesa Field."
        },
        {
          "month": 20,
          "note": "Extracted a stranded survey team from Quarry Rim Ridge Trail under small-arms fire."
        },
        {
          "month": 30,
          "note": "Signed a retainer with Heliport Supply Depot flying priority medevac hops in a Kestrel Goshawk."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "smg"
      },
      {
        "preset": "lightPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 2
      },
      {
        "preset": "compactAntiTank"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-hel-one-d40",
        "role": "driver",
        "nickname": "Thermals",
        "condition": "battle-ready",
        "notes": "Kestrel Pipit single-seat scout and urgent dispatch craft operating out of High Mesa Field."
      },
      {
        "vehicleKey": "v-hel-small-d60",
        "role": "driver",
        "nickname": "Redline Lift",
        "condition": "refitted",
        "notes": "Kestrel Goshawk utility and medevac charter ship contracted through Heliport Supply Depot."
      }
    ],
    "backstory": "Rajiv flies anything Kestrel Rotorcraft builds, as long as the client pays fuel upfront and never touches his preflight checklist. Thirty-two months of charter medevac and ridge-line dispatch work earned him ten prestige and $11,500 earmarked for rotor overhauls.\n\nIn his nimble Kestrel Pipit he hugs canyon walls below ground-gunner sightlines, while his Kestrel Goshawk hauls wounded crews out of hot landing zones. A distress beacon just triggered near Quarry Rim Ridge Trail on a private frequency belonging to his biggest depot client—Rajiv can provide air cover, but he needs a ground team to clear the landing pad."
  },
  {
    "key": "d-pro-samira-haddad",
    "name": "Samira Haddad",
    "handle": "Crosshair",
    "role": "Convoy Escort & Heavy Trike Marksman",
    "ruleset": "deluxe-1985",
    "tier": "pro",
    "primarySkill": "gunnery",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-pro-samira-haddad.jpg",
    "driving": 1,
    "gunnery": 2,
    "mechanic": 0,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 5,
      "funds": 7600,
      "prestige": 14,
      "months": 30,
      "skillPoints": [
        {
          "key": "gunnery",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "cyclist",
          "level": 1
        },
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "martialArts",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 9,
          "note": "Repelled three raider cycles from the roof turret of a Crossroads Vault-20 crossing Alkali Flats."
        },
        {
          "month": 21,
          "note": "Bought a Foundry Rampart Trike after a lucrative Sentinel Fleet Systems convoy escort season."
        },
        {
          "month": 29,
          "note": "Led flank security on a three-rig run into Fort Redoubt Checkpoint without a single hull breach."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "grenadeLauncher"
      },
      {
        "preset": "blastGrenade",
        "quantity": 1
      },
      {
        "preset": "smokeGrenade",
        "quantity": 1
      },
      {
        "preset": "heavyPistol"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-trk-hvy-d20",
        "role": "driver",
        "nickname": "Tripwire",
        "condition": "battle-ready",
        "notes": "Sentinel Three-Point heavy flank trike tuned for convoy outrider sweeps along Alkali Flats & Sinkholes."
      },
      {
        "vehicleKey": "v-trk-xl-d25",
        "role": "driver",
        "nickname": "Rampart Three",
        "condition": "refitted",
        "notes": "Foundry Rampart Trike reversed-layout gun platform used on heavy escort contracts."
      },
      {
        "vehicleKey": "v-trl-van-d20",
        "role": "gunner",
        "nickname": "Vault Watch",
        "condition": "serviceable",
        "notes": "Crossroads Vault-20 armored freight trailer where Samira mans the roof turret during high-value hauls."
      }
    ],
    "backstory": "Samira speaks little on the convoy net, preferring clean two-second bursts that shred incoming wheels before raiders close range. Thirty months guarding badlands freight built her fourteen prestige and $7,600 in escort pay, earned equally from trike handlebars and armored trailer turrets.\n\nShe rides a Sentinel Three-Point for fast outrider sweeps, switches to a reversed Foundry Rampart Trike for heavy firefights, and takes turret watches aboard a Crossroads Vault-20. A freight broker just hired her to escort a mystery trailer across Alkali Flats & Sinkholes—she suspects a trap and is recruiting drivers who can hold formation."
  },
  {
    "key": "d-vet-victor-kowalski",
    "name": "Victor Kowalski",
    "ruleset": "deluxe-1985",
    "tier": "veteran",
    "primarySkill": "trucker",
    "handle": "Iron-Axle",
    "role": "Armored semi-rig freight boss",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-vet-victor-kowalski.jpg",
    "driving": 0,
    "gunnery": 2,
    "mechanic": 2,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 5,
      "funds": 18400,
      "prestige": 19,
      "months": 68,
      "skillPoints": [
        {
          "key": "trucker",
          "points": 6
        },
        {
          "key": "gunnery",
          "points": 4
        }
      ],
      "skills": [
        {
          "key": "trucker",
          "level": 3
        },
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "martialArts",
          "level": 1
        },
        {
          "key": "paramedic",
          "level": 0
        },
        {
          "key": "running",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 14,
          "event": "Canyon Switchback convoy defense",
          "note": "Held a damaged ten-wheeler on the grade and broke a three-cycle ambush without losing chilled cargo."
        },
        {
          "month": 39,
          "event": "Owner-operator charter",
          "note": "Paid off his Crossroads Linehaul 60 sleeper tractor and founded a two-rig cold-chain syndicate out of Milepost Junction."
        },
        {
          "month": 63,
          "event": "Iron Mesa Plaza standoff",
          "note": "Anchored the fuel-plaza perimeter in his Citadel-40 van until escort relief arrived; earned 19th prestige point."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "shotgun"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 1
      },
      {
        "preset": "concussionGrenade",
        "quantity": 1
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-trc-long-d60",
        "role": "driver",
        "nickname": "Old Sledge",
        "condition": "Road-hardened",
        "notes": "Crossroads Linehaul 60 flagship sleeper tractor; meticulously maintained with Victor's own cab tool kit."
      },
      {
        "vehicleKey": "v-semi-van-d60",
        "role": "driver",
        "nickname": "Vaultbox Four",
        "condition": "Combat-ready",
        "notes": "Towed 40-foot Crossroads Citadel-40 armored semi-van paired with Old Sledge for high-value interstate manifests."
      },
      {
        "vehicleKey": "v-10w-chilled-d40",
        "role": "driver",
        "nickname": "Cold Snap",
        "condition": "Serviceable",
        "notes": "Crossroads Glacier refrigerated ten-wheeler used for urgent medical and perishable runs through narrow passes."
      },
      {
        "vehicleKey": "v-trl-reefer-d30",
        "role": "driver",
        "nickname": "Frostbox",
        "condition": "Serviceable",
        "notes": "Towed Crossroads Frost-25 reefer trailer hitched behind Cold Snap on double-manifest cold-chain contracts."
      }
    ],
    "backstory": "Victor Kowalski has spent nearly six years hauling armored freight out of Milepost Junction, turning one Crossroads Heavy Industries lease into a two-rig outfit with $18,400 in reserve and 19 prestige from Iron Mesa Fuel & Rig Plaza to Crossroads Oasis Compound.\n\nBlunt, methodical, and stubborn as a seized kingpin, Victor treats road fights like load balancing: hold the center lane, use forty tons of steel to deny flanking arcs, and let steady gunnery punish raiders who close in. He wrenches his own rigs between runs.\n\nA vaccine manifest vanished on Canyon Switchback Pass last week, and Victor is hiring escorts to run a decoy Frost-25 reefer while he hauls the real load tonight."
  },
  {
    "key": "d-vet-simone-laurent",
    "name": "Simone Laurent",
    "ruleset": "deluxe-1985",
    "tier": "veteran",
    "primarySkill": "driving",
    "handle": "Velvet-Brake",
    "role": "Executive close-protection chauffeur",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-vet-simone-laurent.jpg",
    "driving": 3,
    "gunnery": 1,
    "mechanic": 0,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 0,
      "funds": 24500,
      "prestige": 20,
      "months": 62,
      "skillPoints": [
        {
          "key": "driving",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "trucker",
          "level": 1
        },
        {
          "key": "handgunner",
          "level": 2
        },
        {
          "key": "martialArts",
          "level": 1
        },
        {
          "key": "paramedic",
          "level": 0
        },
        {
          "key": "running",
          "level": 1
        }
      ],
      "log": [
        {
          "month": 18,
          "event": "Suburban Strip extraction",
          "note": "Executed a reverse J-turn through crossfire in a Meridian Sovereign without a scratch on her principal."
        },
        {
          "month": 41,
          "event": "Harbor Point retainer",
          "note": "Signed an exclusive close-protection contract with Meridian Coachbuilders executives, expanding her fleet to a Consulate and Parlor Mini."
        },
        {
          "month": 59,
          "event": "Overpass ambush break",
          "note": "Screened a disabled convoy with smoke and drove a punctured Parlor Mini clear of an Interstate Overpass Ambush."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "smg"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 1
      },
      {
        "preset": "irritantGrenade",
        "quantity": 1
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-lux-exec-d20",
        "role": "driver",
        "nickname": "Diplomat One",
        "condition": "Pristine",
        "notes": "Meridian Sovereign executive sedan kept spotless for single-principal Harbor Point corridor transits."
      },
      {
        "vehicleKey": "v-lux-escort-d30",
        "role": "driver",
        "nickname": "Black Rook",
        "condition": "Combat-ready",
        "notes": "Meridian Consulate heavy escort sedan deployed when intelligence flags hostile interceptors along the route."
      },
      {
        "vehicleKey": "v-bus-mini-lux-d30",
        "role": "driver",
        "nickname": "Boardroom",
        "condition": "Pristine",
        "notes": "Meridian Parlor Mini armored executive minibus driven under Simone's trucker license for multi-VIP delegations."
      }
    ],
    "backstory": "Over five years guarding Harbor Point boardrooms on the move, Simone Laurent has built a $24,500 war chest and 20 prestige without ever losing a paying client. Trained in diplomatic motorcades before turning independent, she pairs icy composure with surgical car control.\n\nSimone refuses showy shootouts. She reads intersections three blocks ahead, times smoke and irritant grenades to blind pursuit teams, and uses smooth bootlegger reversals to keep armor between her passengers and incoming fire. On foot, she is equally dangerous with an SMG.\n\nA Meridian Coachbuilders whistleblower just booked Simone's Parlor Mini for an unscheduled midnight run past Fort Redoubt Checkpoint—and someone inside the client's own staff leaked the route."
  },
  {
    "key": "d-vet-garrett-shaw",
    "name": "Garrett Shaw",
    "ruleset": "deluxe-1985",
    "tier": "veteran",
    "primarySkill": "driving",
    "handle": "Spike-Line",
    "role": "Highway patrol tactical pursuer lead",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-vet-garrett-shaw.jpg",
    "driving": 3,
    "gunnery": 2,
    "mechanic": 1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 6,
      "funds": 11200,
      "prestige": 18,
      "months": 58,
      "skillPoints": [
        {
          "key": "gunnery",
          "points": 4
        }
      ],
      "skills": [
        {
          "key": "cyclist",
          "level": 1
        },
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "running",
          "level": 1
        },
        {
          "key": "martialArts",
          "level": 0
        },
        {
          "key": "paramedic",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 16,
          "event": "Trike interdiction cert",
          "note": "Qualified on the Sentinel Three-Point heavy trike for tight urban and strip-mall roadblock sweeps."
        },
        {
          "month": 37,
          "event": "Alkali Flats pursuit",
          "note": "Ran down a four-car salvage gang across Alkali Flats & Sinkholes, pinning the lead car without flipping his Pursuer M."
        },
        {
          "month": 54,
          "event": "Tactical lead promotion",
          "note": "Named regional pursuit lead out of Capital Depot after twelve consecutive bounty recoveries."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "grenadeLauncher"
      },
      {
        "preset": "irritantGrenade",
        "quantity": 1
      },
      {
        "preset": "concussionGrenade",
        "quantity": 1
      },
      {
        "preset": "heavyPistol"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-mid-pursuit-d20",
        "role": "driver",
        "nickname": "Unit Seven",
        "condition": "Patrol-ready",
        "notes": "Sentinel Pursuer M interceptor tuned for high-speed interstate closure and PIT-style herding maneuvers."
      },
      {
        "vehicleKey": "v-trk-hvy-d20",
        "role": "driver",
        "nickname": "Triad Four",
        "condition": "Patrol-ready",
        "notes": "Sentinel Three-Point heavy patrol trike used for shoulder-lane flanking and Suburban Strip Crossroads chokepoints."
      }
    ],
    "backstory": "Nearly five years on interstate pursuit detail out of Capital Depot have left Garrett Shaw with 18 prestige, $11,200 in saved hazard pay, and zero patience for road gangs. He speaks softly on the radio and never raises his voice until the sirens cut out.\n\nGarrett favors textbook box-in tactics: shadow the quarry in his Sentinel Pursuer M, strip rear armor with steady gunnery, and force surrender before collateral damage mounts. When a chase goes to foot or wreckage, his improved armor and grenade launcher end it fast.\n\nA stolen Sentinel Fleet Systems weapons manifest surfaced near Interstate Overpass Ambush, and Garrett needs deputized drivers before his own precinct leaks the sting."
  },
  {
    "key": "d-vet-amara-mensah",
    "name": "Amara Mensah",
    "ruleset": "deluxe-1985",
    "tier": "veteran",
    "primarySkill": "helicopterPilot",
    "handle": "Downdraft",
    "role": "Search-and-rescue rotorcraft commander",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-vet-amara-mensah.jpg",
    "driving": 0,
    "gunnery": 1,
    "mechanic": 1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 4,
      "funds": 16800,
      "prestige": 21,
      "months": 64,
      "skillPoints": [
        {
          "key": "helicopterPilot",
          "points": 5
        },
        {
          "key": "paramedic",
          "points": 3
        }
      ],
      "skills": [
        {
          "key": "helicopterPilot",
          "level": 3
        },
        {
          "key": "paramedic",
          "level": 1
        },
        {
          "key": "handgunner",
          "level": 1
        },
        {
          "key": "running",
          "level": 1
        }
      ],
      "log": [
        {
          "month": 19,
          "event": "Dry Wash hot extraction",
          "note": "Set a Kestrel Goshawk down under crossfire in Dry Wash Badlands and stabilized two wounded scouts before liftoff."
        },
        {
          "month": 44,
          "event": "Petrel command rating",
          "note": "Certified on the Kestrel Petrel heavy utility airframe out of High Mesa Field for multi-casualty corridor rescues."
        },
        {
          "month": 61,
          "event": "Timberline night hoist",
          "note": "Flew through canyon crosswinds at Timberline Creek Crossing to pull a stranded survey crew off a flooded embankment."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "smg"
      },
      {
        "preset": "lightPistol"
      },
      {
        "preset": "smokeGrenade",
        "quantity": 2
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-hel-small-d60",
        "role": "driver",
        "nickname": "Lifeline Two",
        "condition": "Flight-ready",
        "notes": "Kestrel Goshawk medical rotorcraft outfitted for rapid dust-off landings and hot-zone casualty evacuation."
      },
      {
        "vehicleKey": "v-hel-std-d100",
        "role": "driver",
        "nickname": "Skywarden",
        "condition": "Flight-ready",
        "notes": "Kestrel Petrel standard helicopter flown on armed search-and-rescue escorts and Heliport Supply Depot patrols."
      }
    ],
    "backstory": "Flying out of High Mesa Field for over five years, Amara Mensah has earned 21 prestige and $16,800 in rescue retainers by pulling crews from wrecks nobody else will approach. Calm under rotor buffet and ground fire alike, she doubles as a field paramedic once the skids touch dirt.\n\nAmara uses ridgelines and twin smoke grenades to mask her approach, dropping her Kestrel Goshawk into tight clearings for thirty-second pickups with an SMG beside the collective. When heavier deterrence is needed, she brings the Kestrel Petrel.\n\nA distress beacon just lit up near Quarry Rim Ridge Trail inside a raider no-fly zone, and Amara needs a ground convoy to suppress anti-air fire while she dives in."
  },
  {
    "key": "d-vet-owen-callahan",
    "name": "Owen Callahan",
    "ruleset": "deluxe-1985",
    "tier": "veteran",
    "primarySkill": "driving",
    "handle": "Redline",
    "role": "Division 30/40 veteran circuit duelist",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-vet-owen-callahan.jpg",
    "driving": 3,
    "gunnery": 2,
    "mechanic": 2,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 4,
      "funds": 21500,
      "prestige": 22,
      "months": 72,
      "skillPoints": [
        {
          "key": "driving",
          "points": 5
        },
        {
          "key": "gunnery",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "handgunner",
          "level": 2
        },
        {
          "key": "martialArts",
          "level": 1
        },
        {
          "key": "running",
          "level": 1
        }
      ],
      "log": [
        {
          "month": 22,
          "event": "Foundry Bowl Div 15 crown",
          "note": "Swept three weekend heats in his Foundry Anvil GT, earning his first major Steel Valley sponsor purse."
        },
        {
          "month": 47,
          "event": "Split-Deck Oval comeback",
          "note": "Survived a blown rear tire on the upper ramp and won on points after a last-turn side-slip."
        },
        {
          "month": 69,
          "event": "Crossfire Pit main event",
          "note": "Took first place in a brutal Division 30/40 feature with his Meridian Consulate, hitting 22 prestige."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "rifle"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "blastGrenade",
        "quantity": 1
      },
      {
        "preset": "smokeGrenade",
        "quantity": 1
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-lux-escort-d30",
        "role": "driver",
        "nickname": "Crownbreaker",
        "condition": "Arena-tuned",
        "notes": "Meridian Consulate converted into Owen's Division 30/40 headliner; balanced for sustained broadside duels."
      },
      {
        "vehicleKey": "v-mid-arena-d15",
        "role": "driver",
        "nickname": "Breaker Nine",
        "condition": "Battle-scarred",
        "notes": "Foundry Anvil GT kept in fighting trim for Division 15 exhibition heats and warm-up grudge matches."
      },
      {
        "vehicleKey": "v-trl-van-d20",
        "role": "driver",
        "nickname": "Paddock Box",
        "condition": "Serviceable",
        "notes": "Crossroads Vault-20 towed workshop trailer carrying spare tires, armor sheets, and Owen's full tool kit between arenas."
      }
    ],
    "backstory": "Six years on the sanctioned circuit from Foundry Bowl to Crossfire Pit have made Owen Callahan a household name in Steel Valley, banking 22 prestige and $21,500 in purse money. Dry-humored in the paddock and relentless once the green light drops, he builds and tunes his own iron.\n\nOwen fights by attrition and angle discipline: bait impatient rivals onto the outer apron of Split-Deck Oval, preserve front armor until the final turns, and finish crippled opponents with surgical gunnery. If forced to bail out, his improved body armor keeps him standing.\n\nA syndicate promoter just offered triple purse for an unsanctioned team bout at Scrapyard Gauntlet—and Owen suspects the other side rigged the arena barriers."
  },
  {
    "key": "d-ace-rafael-ortega",
    "name": "Rafael Ortega",
    "handle": "Torque",
    "tier": "ace",
    "ruleset": "deluxe-1985",
    "primarySkill": "driving",
    "role": "Championship Arena Ace & Chief Builder",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-ace-rafael-ortega.jpg",
    "driving": 5,
    "gunnery": 3,
    "mechanic": 3,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 15,
      "funds": 42500,
      "prestige": 38,
      "months": 68,
      "skillPoints": [
        {
          "key": "driving",
          "points": 5
        },
        {
          "key": "gunnery",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "helicopterPilot",
          "level": 0
        },
        {
          "key": "handgunner",
          "level": 2
        },
        {
          "key": "running",
          "level": 2
        },
        {
          "key": "martialArts",
          "level": 1
        },
        {
          "key": "paramedic",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 14,
          "summary": "Won Steel Valley regional qualifier in a custom-tuned chassis."
        },
        {
          "month": 36,
          "summary": "Claimed Foundry Bowl championship title and opened private fabrication bay."
        },
        {
          "month": 54,
          "summary": "Completed Harbor Point executive escort contract for Meridian Coachbuilders."
        },
        {
          "month": 66,
          "summary": "Earned basic rotorcraft checkride at High Mesa Field for Grasshopper transit."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "smg"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "concussionGrenade"
      },
      {
        "preset": "smokeGrenade"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-mid-recon-d25",
        "role": "driver",
        "nickname": "Redline Hound",
        "condition": "Track-tuned",
        "notes": "Mesa Dusthound XR rebuilt in Rafael's Steel Valley shop for desert endurance trials and high-speed recon."
      },
      {
        "vehicleKey": "v-lux-escort-d30",
        "role": "driver",
        "nickname": "Silver Docket",
        "condition": "Showroom-armored",
        "notes": "Meridian Consulate retained for high-stakes Harbor Point diplomatic and corporate escort work."
      },
      {
        "vehicleKey": "v-ghp-lux-d60",
        "role": "driver",
        "nickname": "Skyline Coupe",
        "condition": "Flight-certified",
        "notes": "Kestrel Nomad Air used to commute between championship circuits and lift clear of roadblocks."
      }
    ],
    "backstory": "Rafael Ortega rose from a Steel Valley weld shop to become a two-time Foundry Bowl champion who still torques every suspension bolt himself. Over five and a half years on the pro circuit, his calm wheel work and workshop mastery earned thirty-eight prestige and a funded stable of tuned machines.\n\nIn combat Rafael drives clean, economical lines, baiting aggressive rivals into oversteering through corners before punishing exposed flanks with disciplined bursts. He rarely wastes ammo and keeps a full tool kit stowed in whatever chassis he fields.\n\nA rival Harbor Point syndicate recently sabotaged one of his client escorts, and Rafael is hiring steady wingmen to settle the score at Crossfire Pit."
  },
  {
    "key": "d-ace-linnea-bergstrom",
    "name": "Linnea Bergstrom",
    "handle": "Iron-Haul",
    "tier": "ace",
    "ruleset": "deluxe-1985",
    "primarySkill": "trucker",
    "role": "High-Threat Convoy Tractor Commander",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-ace-linnea-bergstrom.jpg",
    "driving": 1,
    "gunnery": 3,
    "mechanic": 2,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 10,
      "funds": 58000,
      "prestige": 34,
      "months": 74,
      "skillPoints": [
        {
          "key": "trucker",
          "points": 10
        }
      ],
      "skills": [
        {
          "key": "trucker",
          "level": 5
        },
        {
          "key": "handgunner",
          "level": 2
        },
        {
          "key": "running",
          "level": 1
        },
        {
          "key": "martialArts",
          "level": 0
        },
        {
          "key": "paramedic",
          "level": 1
        }
      ],
      "log": [
        {
          "month": 18,
          "summary": "Earned Milepost Junction heavy-haul license with Crossroads Heavy Industries."
        },
        {
          "month": 41,
          "summary": "Brought an intact tanker convoy through a coordinated Canyon Switchback Pass ambush."
        },
        {
          "month": 60,
          "summary": "Took delivery of a Sentinel Garrison Tractor for priority hazardous-freight contracts."
        },
        {
          "month": 72,
          "summary": "Established permanent maintenance bay at Iron Mesa Fuel & Rig Plaza."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "shotgun"
      },
      {
        "preset": "heavyPistol"
      },
      {
        "preset": "blastGrenade"
      },
      {
        "preset": "irritantGrenade"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-trc-mil-d80",
        "role": "driver",
        "nickname": "North Star",
        "condition": "Battle-proven",
        "notes": "Sentinel Garrison Tractor serving as Linnea's flagship armored sleeper cabover on hostile highway corridors."
      },
      {
        "vehicleKey": "v-semi-tank-d80",
        "role": "driver",
        "nickname": "Fuel Vault",
        "condition": "Reinforced",
        "notes": "Crossroads Refinery-40 armored tanker semi-trailer used for priority fuel contracts."
      },
      {
        "vehicleKey": "v-semi-flat-d30",
        "role": "driver",
        "nickname": "Long Slab",
        "condition": "Field-ready",
        "notes": "Crossroads Deck-40 flatbed semi-trailer configured for heavy machinery and wrecked-hull recovery."
      },
      {
        "vehicleKey": "v-10w-tank-d60",
        "role": "driver",
        "nickname": "Solo Cask",
        "condition": "Well-maintained",
        "notes": "Crossroads Cistern ten-wheel tanker reserved for switchback passes too tight for a forty-foot trailer."
      }
    ],
    "backstory": "Linnea Bergstrom has spent over six years hauling volatile freight out of Milepost Junction without losing a single primary load. Brokers pay premium rates for her command discipline, funding a fleet anchored by her Sentinel Garrison Tractor and a rotating pair of Crossroads semi-trailers.\n\nOn the road she treats an eighteen-wheeler like a moving fortress, timing braking zones so raiders cannot box her cab while coordinating defensive fire across every arc. If forced out of the cab, she fights methodically from cover with shotgun and grenades.\n\nHer next fuel run past Iron Mesa Fuel & Rig Plaza carries sealed medical coolant that three highway gangs already know is rolling tonight."
  },
  {
    "key": "d-ace-malcolm-tate",
    "name": "Malcolm Tate",
    "handle": "Ceiling",
    "tier": "ace",
    "ruleset": "deluxe-1985",
    "primarySkill": "helicopterPilot",
    "role": "Special-Operations Transport Pilot",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-ace-malcolm-tate.jpg",
    "driving": 1,
    "gunnery": 3,
    "mechanic": 1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 10,
      "funds": 64000,
      "prestige": 40,
      "months": 82,
      "skillPoints": [
        {
          "key": "helicopterPilot",
          "points": 10
        }
      ],
      "skills": [
        {
          "key": "helicopterPilot",
          "level": 5
        },
        {
          "key": "handgunner",
          "level": 2
        },
        {
          "key": "running",
          "level": 2
        },
        {
          "key": "martialArts",
          "level": 1
        },
        {
          "key": "paramedic",
          "level": 2
        }
      ],
      "log": [
        {
          "month": 20,
          "summary": "Completed Kestrel Rotorcraft heavy-lift qualification at High Mesa Field."
        },
        {
          "month": 47,
          "summary": "Flew three consecutive dust-off sorties out of Heliport Supply Depot under heavy fire."
        },
        {
          "month": 65,
          "summary": "Executed zero-visibility night extraction near Fort Redoubt Checkpoint."
        },
        {
          "month": 80,
          "summary": "Acquired personal Kestrel Nomad Air for low-signature ground-to-air insertion."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "smg"
      },
      {
        "preset": "compactAntiTank"
      },
      {
        "preset": "smokeGrenade"
      },
      {
        "preset": "concussionGrenade"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-hel-trn-unl",
        "role": "driver",
        "nickname": "Heavy Lift Six",
        "condition": "Flight-ready",
        "notes": "Kestrel Albatross unlimited-class transport helicopter configured for hot-zone cargo and squad extraction."
      },
      {
        "vehicleKey": "v-hel-std-d100",
        "role": "driver",
        "nickname": "Overwatch Two",
        "condition": "Combat-ready",
        "notes": "Kestrel Petrel Division 100 patrol rotorcraft used for corridor interdiction and convoy air cover."
      },
      {
        "vehicleKey": "v-ghp-lux-d60",
        "role": "driver",
        "nickname": "Low-Profile",
        "condition": "Immaculate",
        "notes": "Kestrel Nomad Air used when a mission calls for a quiet highway approach and a vertical exit."
      }
    ],
    "backstory": "Malcolm Tate logged nearly seven years flying medical dust-offs and special-operations airlifts out of High Mesa Field before going independent. His steady nerve during sandstorm landings at Heliport Supply Depot built a reputation worth forty prestige and a reserve fund few ground aces ever match.\n\nIn the air he hugs ridge lines and power corridors to deny long-range locks, dropping into tight landing zones just long enough to load casualties or deploy strike teams. Trained as a field paramedic, he insists on bringing every passenger back alive.\n\nA distress beacon just pinged inside Alkali Flats & Sinkholes, and Malcolm needs gunners willing to ride Heavy Lift Six into an active ambush."
  },
  {
    "key": "d-ace-yvette-delgado",
    "name": "Yvette Delgado",
    "handle": "Hairpin",
    "tier": "ace",
    "ruleset": "deluxe-1985",
    "primarySkill": "cyclist",
    "role": "Elite Sidecar-and-Car Mercenary Lead",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-ace-yvette-delgado.jpg",
    "driving": 2,
    "gunnery": 3,
    "mechanic": 1,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "standard",
    "bodyArmor": {
      "value": 3,
      "max": 3
    },
    "campaign": {
      "general": 10,
      "funds": 31500,
      "prestige": 32,
      "months": 58,
      "skillPoints": [
        {
          "key": "cyclist",
          "points": 5
        }
      ],
      "skills": [
        {
          "key": "cyclist",
          "level": 5
        },
        {
          "key": "handgunner",
          "level": 3
        },
        {
          "key": "running",
          "level": 2
        },
        {
          "key": "martialArts",
          "level": 2
        }
      ],
      "log": [
        {
          "month": 12,
          "summary": "Topped Iron Ridge proving-course leaderboard on a Cairn heavy chassis."
        },
        {
          "month": 29,
          "summary": "Led a three-cycle mercenary picket that broke a highway blockade in Dry Wash Badlands."
        },
        {
          "month": 44,
          "summary": "Won back-to-back Division 10 contracts inside Split-Deck Oval."
        },
        {
          "month": 56,
          "summary": "Signed independent fast-response retainer covering Crossroads Oasis Compound."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "bodyArmor"
      },
      {
        "preset": "grenadeLauncher"
      },
      {
        "preset": "blastGrenade",
        "quantity": 2
      },
      {
        "preset": "paintGrenade"
      },
      {
        "preset": "heavyPistol"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-cyc-heavy-d15",
        "role": "driver",
        "nickname": "Iron Wasp",
        "condition": "Combat-tuned",
        "notes": "Cairn Breakwall heavy escort cycle tuned for razor-tight flanking maneuvers and high-speed pursuit."
      },
      {
        "vehicleKey": "v-trk-med-d10",
        "role": "driver",
        "nickname": "Sand Viper",
        "condition": "Dust-scarred",
        "notes": "Mesa Dune Dart medium trike kept ready for off-road badlands scouting and ambush screens."
      },
      {
        "vehicleKey": "v-cmp-duel-d10",
        "role": "driver",
        "nickname": "Pocket Mallet",
        "condition": "Arena-ready",
        "notes": "Foundry Quarryman compact dueling car fielded in enclosed arena heats where cycles are barred."
      }
    ],
    "backstory": "Yvette Delgado cut her teeth testing frames around Iron Ridge for Cairn Cycle & Trike before turning mercenary squad leader. Nearly five years of fast-attack contracts across Dry Wash Badlands and Split-Deck Oval earned her thirty-two prestige and a reputation for surviving fights that shred heavier cars.\n\nShe favors lighter standard body armor to keep full mobility on two and three wheels, using speed, blind spots, and paint or blast grenades to blind turret gunners before closing for the kill. When a job demands steel walls, she slips seamlessly into her compact Quarryman.\n\nA contractor at Crossroads Oasis Compound just skipped out on her squad's final payout, and Yvette is assembling a fast intercept pack."
  },
  {
    "key": "d-ace-gideon-kessler",
    "name": "Gideon Kessler",
    "handle": "Dead-Center",
    "tier": "ace",
    "ruleset": "deluxe-1985",
    "primarySkill": "gunnery",
    "role": "Unlimited-Class Defense Test Pilot & Master Gunner",
    "portrait": "systems/ballistic-asphalt/assets/samples/deluxe/drivers/d-ace-gideon-kessler.jpg",
    "driving": 2,
    "gunnery": 5,
    "mechanic": 2,
    "health": {
      "value": 3,
      "max": 3
    },
    "onFoot": true,
    "bodyArmorType": "improved",
    "bodyArmor": {
      "value": 6,
      "max": 6
    },
    "campaign": {
      "general": 15,
      "funds": 71000,
      "prestige": 41,
      "months": 88,
      "skillPoints": [
        {
          "key": "gunnery",
          "points": 10
        }
      ],
      "skills": [
        {
          "key": "trucker",
          "level": 2
        },
        {
          "key": "handgunner",
          "level": 3
        },
        {
          "key": "running",
          "level": 1
        },
        {
          "key": "martialArts",
          "level": 1
        },
        {
          "key": "paramedic",
          "level": 0
        }
      ],
      "log": [
        {
          "month": 22,
          "summary": "Certified as lead live-fire test gunner at Proving Grounds Motor Pool."
        },
        {
          "month": 49,
          "summary": "Completed Capital Depot acceptance trials for the Sentinel Bulwark-40 platform."
        },
        {
          "month": 71,
          "summary": "Repelled an Interstate Overpass Ambush from the turret of a Highline Flagship 40."
        },
        {
          "month": 86,
          "summary": "Retired from salaried test roster to consult on unlimited-class defense contracts."
        }
      ]
    },
    "personalGear": [
      {
        "preset": "improvedArmor"
      },
      {
        "preset": "lightAntiTank"
      },
      {
        "preset": "rifle"
      },
      {
        "preset": "limpetMine"
      },
      {
        "preset": "tools",
        "storedIn": "vehicle"
      }
    ],
    "carInventory": [
      {
        "vehicleKey": "v-semi-dump-d100",
        "role": "gunner",
        "nickname": "Ballast Four",
        "condition": "Proving-ground spec",
        "notes": "Sentinel Bulwark-40 Division 100 dumper semi-trailer used as Gideon's primary heavy weapons testbed."
      },
      {
        "vehicleKey": "v-10w-tipper-d60",
        "role": "gunner",
        "nickname": "Gravel Sledge",
        "condition": "Live-fire calibrated",
        "notes": "Crossroads Quarry Tipper ten-wheeler assigned to perimeter defense and range ballistics trials."
      },
      {
        "vehicleKey": "v-bus-40-d80",
        "role": "gunner",
        "nickname": "Range Coach 40",
        "condition": "Escort-certified",
        "notes": "Highline Flagship 40 luxury coach where Gideon mans the main defensive turret on executive transits."
      }
    ],
    "backstory": "Gideon Kessler spent more than seven years calibrating heavy ordnance for Sentinel Fleet Systems at Proving Grounds Motor Pool before taking private unlimited-class gunnery contracts. His icy ballistic discipline earned forty-one prestige and a healthy war chest that keeps his test rigs topped with live munitions.\n\nWhether sighting from a Bulwark-40 dumper or an executive Highline coach, Gideon reads range and deflection instinctively, disabling enemy tires and weapon ports before raiders close to ramming distance. On foot he carries an anti-tank tube and limpet mine to crack stalled armor.\n\nAn unauthorized convoy just lifted prototype targeting hardware from Capital Depot, and Gideon is recruiting a tractor crew to intercept it."
  }
]);

export const DELUXE_DRIVER_BY_KEY = Object.freeze(
  Object.fromEntries(DELUXE_DRIVERS.map(driver => [driver.key, driver]))
);

export const DELUXE_DRIVERS_BY_TIER = Object.freeze({
  rookie: Object.freeze(DELUXE_DRIVERS.filter(driver => driver.tier === "rookie")),
  regular: Object.freeze(DELUXE_DRIVERS.filter(driver => driver.tier === "regular")),
  pro: Object.freeze(DELUXE_DRIVERS.filter(driver => driver.tier === "pro")),
  veteran: Object.freeze(DELUXE_DRIVERS.filter(driver => driver.tier === "veteran")),
  ace: Object.freeze(DELUXE_DRIVERS.filter(driver => driver.tier === "ace"))
});
