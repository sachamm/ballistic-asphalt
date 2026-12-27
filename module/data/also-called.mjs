// SPDX-License-Identifier: GPL-3.0-only
// The "also called" terms of catalogue entries: what the rulebooks call an item where our label differs, and its
// short form. They are for search only (the naming rule is in docs/licensing.md): no list shows them, no label uses
// them, and none is saved on an Item. Each was read on the printed page the entry cites.
const VEHICLE={
  gun:["MG"],rotary:["Vulcan machine gun","VMG"],heavyRotary:["Heavy Vulcan machine gun","HVMG"],cannon:["AC"],recoilless:["RR"],antiArmor:["ATG"],lightGun:["LMG"],heavyGun:["HMG"],heavyRecoilless:["HRR"],
  dartGun:["FG"],scatterGun:["Vehicular shotgun","VS"],heavyCannon:["Blast cannon","BC"],tankGun:["TG"],needleGun:["Gauss gun","GG"],spikeProjector:["SG"],grenadeLauncher:["GL"],autoGrenadeLauncher:["Auto-grenade launcher","AGL"],
  illuminationLauncher:["Starshell launcher","SL"],oilGun:["OG"],paintGun:["PG"],mineThrower:["Mine-flinger","MF"],mineThrowerImproved:["Mine-flinger","MF"],
  rocket:["HR"],lightRocket:["LtR"],mediumRocket:["MR"],miniRocket:["MNR"],superRocket:["SR"],rocketPod:["Six-Shooter","MFR"],variablePod:["Variable fire rocket pod","VFRP"],microLauncher:["Micromissile launcher","MML"],launcher:["RL"],
  radarMissile:["RGM"],wireMissile:["WGM"],plantShortRocket:["Anti-power-plant rocket","APPR"],
  lightLaser:["LL"],mediumLaser:["ML"],heavyLaser:["HL"],xrayLaser:["XL"],heavyXrayLaser:["HXL"],twinLaser:["TwL"],targetingLaser:["TL"],
  flame:["FT"],heavyFlame:["HDFT"],lightFlame:["LFT"],
  mine:["Minedropper","MD"],improvedMine:["Spear 1000 minedropper","SMD"],heavyMine:["Heavy minedropper","HMD"],spikes:["Spikedropper","SD"],spikePlate:["Drop-spike plate","DSP"],fakeSpikePlate:["Fake drop-spike plate","FDSP"],chaff:["CD"],heavyChaff:["HDCD"],
  oil:["OJ"],burningOil:["FOJ"],heavyOil:["HDOJ"],heavyBurningOil:["HFOJ"],iceDropper:["ID"],heavyIceDropper:["HDID"],
  smoke:["SS"],tearGasSmoke:["SS"],paint:["PS"],heavySmoke:["HDSS"],heavyPaint:["HDPS"],cloudBomb:["CBSS"],flameCloud:["FCE"],heavyFlameCloud:["HDFCE"],
  smokeStreamer:["GS"],tearGasStreamer:["GS"],paintStreamer:["GS"],flameStreamer:["Flame cloud gas streamer","FCGS"],
  oilDischarger:["OD"],burningOilDischarger:["FOD"],iceDischarger:["IcD"],paintDischarger:["PD"],glowPaintDischarger:["Glow-in-the-dark paint","PD"],
  smokeDischarger:["SkD"],tearGasDischarger:["TGD"],dartDischarger:["FD"],closeDefenseDischarger:["Point-defense grenade","PDG"],flameCloudDischarger:["FCD"],
  chaffDischarger:["ChD"],fakeDischarger:["FkD","Dummy discharger"],foamDischarger:["FmD"],hotSmokeDischarger:["HsD"],sandDischarger:["SaD"],
  brakeControl:["Antilock","ABS"],airdam:["Airdam"],wheelguard:["Wheelguard"],decoyWheelguard:["Fake wheelguard"],guardActuator:["Retractable wheelguards"],
  ...Object.fromEntries(["Front","Rear","Left","Right","Top","Underbody","LeftBack","RightBack","TopBack","UnderbodyBack"].map(side=>["radarCoat"+side,["StealthKote shield"]])),
  radioBlocker:["Bollix"],hazardDetector:["Hazard detector"],laserReceiver:["Communications target"],laserCodec:["LCA computer"],
  retractableBlade:["Retractable brushcutter"],
  ...Object.fromEntries([1,2,3,4].map(n=>["sponson"+n,["Sponson turret mounts"]])),
  ramplate:["Ramplate"],decoyRamplate:["Fake ramplate"],precisionAimComputer:["Hi-res targeting computer"],singleComputer:["SWC"],precisionSingleComputer:["Hi-res","SWC"],
  neuralAim:["Cyberlink"],vehicleComputer:["Vehicular computer"],atadLaser:["Automatic target acquisition device","ATAD"],atadRadar:["Automatic target acquisition device","ATAD"],
  secondDriver:["Extra driver controls"],bodyFreezer:["Cryo unit"],iff:["Identification friend or foe","IFF"],irSight:["Infrared sighting system","IRSS"],gunnerTurret3:["Cupola"],gunnerPopup3:["Pop-up cupola"],laserTurret:["Zero-space turret"],laserPopup:["Zero-space pop-up turret"],
  rocketPlatform1:["Mini rocket platform"],rocketPlatform2:["Small rocket platform"],rocketPlatform3:["Large rocket platform"],
  capacitor:["Improved supercharger capacitor","ISC"],heavyShocks:["HD shocks"],heavyBrakes:["HD brakes"],paintWindshield:["No-paint windshield"],
  earthStation:["PES"],navigationUnit:["Computer navigator"],longRangeRadio:["LD radio"],vehicleCamera:["Vehicular camera"],largeVehicleCamera:["Vehicular camera"],
  armoredCooler:["Armored beer refrigerator","ABR"],armoredSmallCooler:["Armored minifridge","AMF"],smallSafe:["Mini-safe"],largeSafe:["Mini-safe"],
  bunk:["Passenger accommodations"],cargoRack:["Pickup rack"],compactTelevision:["CTV"],
  ejectionSeat:["Escape seat"],ejectionSeatNoGlider:["Ejection seat option 1"],ejectionSeatParachute:["Ejection seat option 2","Parachute ejection seat"],hangGlider:["Glider"],
  // Single entries sold with a load of their own.
  paintGunGlow:["Glow-in-the-dark paint","PG"],oilGunFlaming:["OG"],oilGunIce:["OG"],oilGunSand:["OG"],paintGunSand:["PG"],smokeHotSmoke:["SS"],heavySmokeHotSmoke:["HDSS"],smokeStreamerHotSmoke:["GS"]
};
const PERSONAL={
  personalDetector:["Hazard detector"],
  smg:["SMG"],antiVehicleRifle:["Anti-vehicular rifle","AVR"],heavyAntiVehicleRifle:["Heavy anti-vehicular rifle","HAVR"],assaultRifle:["AR"],laserRifle:["LR"],
  gaussRifle:["GR"],gaussPistol:["GP"],shotgun:["StG"],doubleShotgun:["DStG"],heavyPistol:["HP"],lightPistol:["LP"],machinePistol:["MP"],
  lightAntiTank:["LAW"],compactAntiTank:["VLAW"],beamTube:["Laser LAW","LLAW"],lightBeamTube:["Laser VLAW","LVLAW"],
  grenadeLauncher:["GL"],portableRocketLauncher:["Man-portable rocket launcher","MPRL"],portableMicroLauncher:["Portable micromissile launcher","PMML"],
  gyroslugger1:["GS1"],gyroslugger2:["GS2"],underRifleGrenadeLauncher:["URGL"],underRifleGyroslugger:["URGS"],
  portableFlamethrower:["PFT"],
  hangGlider:["Glider"],
  medikit:["Medikit"],portableMedikit:["Portable medikit"],miniTools:["Mini-mechanic"],improvedArmor:["IBA"],blendedArmor:["Blended body armor"],blendedImprovedArmor:["Blended improved body armor","IBA"],
  nightGoggles:["LI goggles","LIG"],nightMask:["LI goggles","LIG"],fieldRadio:["Portable field radio","PFR"],
  machete:["Short sword"],spear:["Replica spear"],sword:["Replica sword"],tripodBattery:["Pedestrian laser battery"],flareLauncher:["Hand-held flare launcher"],
  thermiteLimpetMine:["Incendiary limpet mine"],heavyLimpetMine:["Heavy adhesive mine"],mirroredGoggles:["Mirrored shades"],
  needleGun:["NG","Needle rifle"],needlePistol:["NP"],stunGun:["StNG"],
  limpetBeacon:["Limpet beacon"],tripodWireMissile:["TWGM"],tripodWireMissileReload:["TWGM reload"],
  avCrossbow:["AV crossbow"]
};
const LOADS={
  highDensity:["HD ammo"],shapedCharge:["High-explosive anti-tank","HEAT"],sabot:["APFSDS"],squashHead:["HESH"],armorPiercing:["AP"],antipersonnel:["Anti-personnel","AP"],hollowPoint:["Hollow-point ammo","Expanding ammo"],antiVehicular:["AV ammo","Anti-vehicular ammo"],
  highTemperature:["HT ammo"],training:["Paint pellet ammunition"],glowPaint:["Glow-in-the-dark paint"],
  dummyMines:["Fake mines"],wideTriggerMines:["Spider mines"],flatChargeMines:["TDX mines"],antipersonnelMines:["Anti-pedestrian mines","APM"],incendiarySpikes:["Incendiary tire spikes"],foamRocket:["Foam rocket"]
};
// Classic pp. 40-42 skill headings where our display label differs.
const SKILLS={driving:["Driver"],gunnery:["Gunner"],handgunner:["Handgunner"]};
// An entry made from another (a turret made universal, a laser made infrared, a mine dropper with fuses) answers to
// that entry's terms too.
const MADE_FROM=[[/^pulse([A-Z].*)$/,[]],[/^infrared([A-Z].*)$/,["IR"]],[/^(?:universal|remote|dual)([A-Z].*)$/,[]],[/^(.+)ProximityFuse$/,[]],[/^(.+)Magazine[123]$/,[]],[/^(.+)PaintProof$/,["No-paint"]]];
function terms(table,key,preset) {
  const load=preset?.flags?.["ballistic-asphalt"]?.ammunition;
  if(load)return [...terms(table,load.weapon),...LOADS[load.variant]??[]];
  if(Object.hasOwn(table,key))return table[key];
  for(const [pattern,own] of MADE_FROM) {
    const base=pattern.exec(key)?.[1];
    if(!base)continue;
    const from=`${base[0].toLowerCase()}${base.slice(1)}`;
    // Made from a weapon sold with a load, it answers to the load's terms as well.
    const load=Object.hasOwn(table,from)?null:Object.keys(LOADS).find(name=>from.endsWith(name[0].toUpperCase()+name.slice(1)));
    return [...own,...(load?[...terms(table,from.slice(0,-load.length)),...LOADS[load]]:terms(table,from))];
  }
  return [];
}
export const vehicleTerms=(key,preset)=>terms(VEHICLE,key,preset);
export const personalTerms=(key,preset)=>terms(PERSONAL,key,preset);
export const skillTerms=key=>Object.hasOwn(SKILLS,key)?SKILLS[key]:[];
// The keys named above, for the check that each is still in its catalogue.
export const TERM_KEYS=Object.freeze({vehicle:Object.keys(VEHICLE),personal:Object.keys(PERSONAL),loads:Object.keys(LOADS),skills:Object.keys(SKILLS)});
