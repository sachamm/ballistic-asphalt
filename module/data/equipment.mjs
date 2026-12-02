// Original preset names. Bare mechanics verified against Classic pp. 55-58.
const weapon = (name, toHit, damage, cost, weight, spaces, dp, shots, ammoCost, ammoWeight, extras = {}) => ({
  name, type: "weapon", img: "systems/ballistic-asphalt/assets/weapon.svg",
  system: { kind: "projectile", toHit, damage, cost, weight, spaces, durability: {value: dp,max: dp}, ammunition: {value: shots,max: shots}, ammoCost, ammoWeight, ...extras }
});
export const PRESETS = {
  gun: weapon("Standard kinetic gun",7,"1d6",1000,150,1,3,20,25,2.5),
  rotary: weapon("Twin-die rotary gun",6,"2d6",2000,350,2,3,20,35,5),
  cannon: weapon("Heavy automatic cannon",6,"3d6",6500,500,3,4,10,75,10,{burst: true}),
  recoilless: weapon("Recoilless launcher",7,"2d6",1500,300,2,4,10,35,5,{burst: true}),
  rocket: weapon("Single heavy rocket",9,"3d6",200,100,1,2,1,0,0,{burst: true,explosive: true}),
  launcher: weapon("Twin-die rocket launcher",8,"2d6",1000,200,2,2,10,35,5,{burst: true,explosive: true}),
  laser: weapon("Three-die beam",6,"3d6",8000,500,2,2,0,0,0,{kind: "laser",energyCost: 2,fireModifier: 1}),
  lightLaser: weapon("One-die beam",6,"1d6",3000,200,1,2,0,0,0,{kind: "laser",energyCost: 1}),
  flame: weapon("Flame projector",6,"1d6",500,450,2,2,10,25,5,{kind: "flame",fireModifier: 4,burnDuration: 3,maxRange: 10,explosive: true}),
  mine: weapon("Underbody mine layer",7,"2d6",500,150,2,2,10,50,5,{kind: "mine",mount: "rear",explosive: true}),
  spikes: weapon("Tire spike layer",7,"1d6",100,25,1,4,10,20,5,{kind: "spikes",mount: "rear"}),
  oil: weapon("Oil dispenser",7,"0",250,25,2,3,25,10,2,{kind: "oil",mount: "rear"}),
  smoke: weapon("Smoke dispenser",7,"0",250,25,1,4,10,10,5,{kind: "smoke",mount: "rear"}),
  paint: weapon("Paint dispenser",7,"0",400,25,1,2,25,10,2,{kind: "paint",mount: "rear"}),
  extinguisher: {name: "Fire suppressant",type: "component",system: {kind: "extinguisher",cost: 300,weight: 150,spaces: 1,capacity: 3,durability: {value: 1,max: 1}}},
  turret1: {name: "One-space rotating mount",type: "component",system: {kind: "turret",cost: 1000,weight: 150,spaces: 1,capacity: 1,durability: {value: 1,max: 1}}},
  turret2: {name: "Two-space rotating mount",type: "component",system: {kind: "turret",cost: 1500,weight: 200,spaces: 2,capacity: 2,durability: {value: 1,max: 1}}},
  ramplate: {name: "Reinforced ram face",type: "component",system: {kind: "ramplate",mount: "front",durability: {value: 1,max: 1}}}
};
